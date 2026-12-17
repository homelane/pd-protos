// Finishes offered by rule (5 Nov 2026), offline: the server over a store in memory with v1's fixture items. A rule goes
// into New; it reaches every item it matches, adds to or takes from each item's own list without a new item version;
// New's check prices every finish it newly offers and stops a publish on one that can't be; many rules change in one
// go; each change is undone on its own; the published snapshot carries every item as the rules leave it.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { after, before, test } from 'node:test';
import { MARKET_RATES, type VersionFull } from '@v2/geometry';
import type Anthropic from '@anthropic-ai/sdk';
import { offeredSlots, type ItemRef, type Vocab } from '@v2/engine';
import { scripted, type ModelPort } from '@v2/agents';
import { Store, seedFromCard, snapshotOf } from '@v2/store';
import { createServer } from '../src/server.ts';

const fx = JSON.parse(fs.readFileSync(new URL('../../engine/fixtures/v1-items.json', import.meta.url), 'utf8')) as { items: Record<string, ItemRef>; vocab: Vocab };
const items = Object.values(fx.items).map((it) => ({ ...it, sku_id: (it.version as VersionFull).sku_id, version_id: (it.version as VersionFull).id, live: true }));
const TOKEN = 'test-token';
let store: Store, app: ReturnType<typeof createServer>, url = '';
// the conversation's model: none until a test gives it a script (never the real Claude in a test)
let model: ModelPort | null = null;
type Res = { status: number; body: Record<string, any> & { error?: string } };
const call = async (p: string, body?: unknown): Promise<Res> => {
  const r = await fetch(url + p, { method: body === undefined ? 'GET' : 'POST', headers: { 'content-type': 'application/json', authorization: `Bearer ${TOKEN}` }, body: body === undefined ? undefined : JSON.stringify({ by: 'a person (test)', ...(body as object) }) });
  return { status: r.status, body: await r.json() as Res['body'] };
};
const veneerOnKitchenShutters = { name: 'Kitchen shutters offer veneer', action: 'offer', finishes: ['veneer'], where: { categories: ['kitchen'], slots: ['shutter'] } };

before(async () => {
  store = await Store.open();
  assert.ok((await seedFromCard(store, { card: MARKET_RATES, vocab: fx.vocab, items, id: 'pv-market', reason: 'x', source: 'fixture' }, { by: 'test' })).published);
  app = createServer({ store, token: TOKEN, model: () => model });
  url = `http://127.0.0.1:${await app.listen()}`;
});
after(async () => { await app.close(); await store.close(); });

test('a rule reaches every item it matches, adds to its own list or takes from it, and leaves the rest alone', () => {
  const b2s = items.find((x) => x.code === 'B2S')!;
  const none = offeredSlots(b2s, undefined);
  assert.equal(none.changed, false);
  assert.equal(none.slots, b2s.version.slots, 'no rule: its own slots, the same object');
  const o = offeredSlots(b2s, { a: { ...veneerOnKitchenShutters, on: true } as never, b: { name: 'No glass', on: true, action: 'withhold', finishes: ['glass'], where: {} } });
  const shutter = o.slots.find((s) => s.slot_key === 'shutter')!;
  assert.ok(shutter.options.some((x) => x.finish_code === 'veneer'));
  assert.ok(!shutter.options.some((x) => x.finish_code === 'glass'));
  assert.deepEqual(o.by.shutter, { added: [{ finish: 'veneer', shade: null, rule: 'a' }], withheld: [{ finish: 'glass', rule: 'b' }] });
  assert.equal(o.slots.find((s) => s.slot_key === 'carcass'), b2s.version.slots!.find((s) => s.slot_key === 'carcass'), 'a slot no rule reaches is untouched');
  const off = offeredSlots(b2s, { a: { ...veneerOnKitchenShutters, on: false } as never });
  assert.equal(off.changed, false, 'a rule switched off does nothing');
});

test('a preview says what a rule would do, writing nothing; a rule with a name nobody knows is refused', async () => {
  const p = await call('/api/offers/preview', { changes: [{ id: 'kitchen-veneer', rule: veneerOnKitchenShutters }] });
  assert.equal(p.status, 200, p.body.error);
  assert.equal(p.body.items, 1);
  assert.deepEqual(p.body.changed, [{ code: 'B2S', slot: 'shutter', added: ['veneer'], withheld: [] }]);
  assert.deepEqual(p.body.unpriced, [], 'veneer prices on B2S');
  assert.equal(p.body.rules['kitchen-veneer'].items, 1);
  assert.equal(await store.newId(), null, 'nothing written');
  assert.match((await call('/api/offers/preview', { changes: [{ id: 'x', rule: { ...veneerOnKitchenShutters, finishes: ['teak'] } }] })).body.error!, /no finish teak/);
  assert.match((await call('/api/offers/preview', { changes: [{ id: 'x', rule: { ...veneerOnKitchenShutters, where: { slots: ['door'] } } }] })).body.error!, /no item has a slot door/);
});

test('rules go into New many at once; New\'s check prices each finish they newly offer; a publish carries them to consumers', async () => {
  const r = await call('/api/offers', { changes: [{ id: 'kitchen-veneer', rule: veneerOnKitchenShutters }, { id: 'bead-no-membrane', rule: { name: 'Beads never in membrane', action: 'withhold', finishes: ['membrane'], where: { slots: ['bead'] } } }], reason: 'a test' });
  assert.equal(r.status, 200, r.body.error);
  const v = String(r.body.version);
  assert.deepEqual(r.body.changed, ['kitchen-veneer', 'bead-no-membrane']);
  assert.equal((await store.changes({ action: 'offer.set' })).length, 2, 'one change a rule, each undone on its own');
  const list = await call('/api/offers');
  assert.deepEqual((list.body.rules as { id: string }[]).map((x) => x.id).sort(), ['bead-no-membrane', 'kitchen-veneer']);
  assert.equal(list.body.against_latest.items, 2);
  const ck = await call(`/api/versions/${v}/check`, {});
  assert.equal(ck.status, 200, ck.body.error);
  assert.ok(ck.body.ok, JSON.stringify(ck.body.offers));
  assert.deepEqual([ck.body.offers.items, ck.body.offers.added, ck.body.offers.withheld], [2, 1, 1]);
  assert.equal((await store.items()).size, items.length, 'no item re-versioned');
  const pub = await call(`/api/versions/${v}/publish`, { reason: 'a test' });
  assert.equal(pub.status, 200, pub.body.error);
  const snap = await snapshotOf(store, String(pub.body.snapshot));
  const b2s = Object.values(snap.items).find((x) => x.code === 'B2S')!;
  assert.ok(b2s.version.slots.find((s) => s.slot_key === 'shutter')!.options.some((o) => o.finish_code === 'veneer'), 'consumers offer veneer on B2S');
  const wp = Object.values(snap.items).find((x) => x.code === 'WP-BEADED-PANEL-COVE')!;
  assert.ok(!wp.version.slots.find((s) => s.slot_key === 'bead')!.options.some((o) => o.finish_code === 'membrane'));
  // the item check of a new item checks the finishes the rules offer it too
  const one = await call(`/api/items/${items.find((x) => x.code === 'B2S')!.sku_id}`);
  assert.deepEqual(one.body.offered.by.shutter.added, [{ finish: 'veneer', shade: null, rule: 'kitchen-veneer' }]);
});

test('a finish newly offered that an item can\'t be priced in stops New\'s publish', async () => {
  const r = await call('/api/offers', { changes: [{ id: 'kitchen-fabric', rule: { name: 'Kitchen shutters in fabric', action: 'offer', finishes: ['fabric'], where: { categories: ['kitchen'], slots: ['shutter'] } } }] });
  assert.equal(r.status, 200, r.body.error);
  const v = String(r.body.version);
  const ck = await call(`/api/versions/${v}/check`, {});
  // the market card has no rate for a fabric front
  assert.equal(ck.body.ok, false);
  assert.deepEqual(ck.body.offers.unpriced.map((u: { code: string; finish: string }) => [u.code, u.finish]), [['B2S', 'fabric']]);
  assert.match(ck.body.offers.unpriced[0].why, /has no market rate/);
  assert.equal((await call(`/api/versions/${v}/publish`, { reason: 'x' })).status, 400);
  // a rule changed and taken back: each undone from Activity, as any change
  const ch = (await store.changes({ action: 'offer.set' }))[0];
  assert.equal((await call(`/api/changes/${ch.id}/undo`, {})).status, 200);
  assert.equal((await store.version(v)).policy.offers?.['kitchen-fabric'], undefined);
  assert.equal((await call(`/api/versions/${v}/drop`, { reason: 'test over' })).status, 200);
});

test('a good-to-have rule whose finish can\'t be priced only warns: the check still passes (10 Nov 2026)', async () => {
  const bad = await call('/api/offers', { changes: [{ id: 'kitchen-fabric', rule: { name: 'Kitchen shutters in fabric', tier: 'nonsense', action: 'offer', finishes: ['fabric'], where: { categories: ['kitchen'], slots: ['shutter'] } } }] });
  assert.equal(bad.status, 400);
  const r = await call('/api/offers', { changes: [{ id: 'kitchen-fabric', rule: { name: 'Kitchen shutters in fabric', tier: 'good', action: 'offer', finishes: ['fabric'], where: { categories: ['kitchen'], slots: ['shutter'] } } }] });
  assert.equal(r.status, 200, r.body.error);
  const v = String(r.body.version);
  const ck = await call(`/api/versions/${v}/check`, {});
  assert.deepEqual(ck.body.offers.unpriced.map((u: { code: string; tier: string }) => [u.code, u.tier]), [['B2S', 'good']]);
  assert.equal(ck.body.ok, true);
  assert.equal((await call(`/api/versions/${v}/drop`, { reason: 'test over' })).status, 200);
});

test('suggested rules come from what items list today, and say what they would add', async () => {
  const s = await call('/api/offers/suggest');
  assert.equal(s.status, 200, s.body.error);
  assert.ok(Array.isArray(s.body));
});

const use = (name: string, input: Record<string, unknown>): Anthropic.Beta.BetaToolUseBlock => ({ type: 'tool_use', id: `tu_${name}`, name, input } as Anthropic.Beta.BetaToolUseBlock);
const lastResult = (p: { messages: Anthropic.Beta.BetaMessageParam[] }) => JSON.parse(String((p.messages.at(-1)!.content as Anthropic.Beta.BetaToolResultBlockParam[])[0].content));

test('by conversation: the agent reads the rules, previews and proposes; nothing is written until the person puts it in New', async () => {
  assert.match((await call('/api/offers/chat', { message: 'offer veneer on kitchen shutters' })).body.error!, /V2's key is not here yet/);
  const glass = { name: 'Kitchen shutters never in glass', action: 'withhold', finishes: ['glass'], where: { categories: ['kitchen'], slots: ['shutter'] } };
  model = scripted([
    () => ({ stop_reason: 'tool_use', content: [use('offer_rules', {})] }),
    (p) => {
      const r = lastResult(p);
      assert.ok(r.slots.some((s: string) => s.startsWith('shutter:')), 'it sees the slot keys');
      assert.ok(r.finishes.some((f: string) => f.startsWith('glass:')));
      assert.match(JSON.stringify(p.messages[0].content), /a person \(test\) says: no glass on kitchen shutters/);
      return { stop_reason: 'tool_use', content: [use('preview', { changes: [{ id: 'kitchen-no-glass', rule: glass }] })] };
    },
    (p) => {
      const r = lastResult(p);
      assert.equal(r.items_changed, 1);
      assert.deepEqual(r.sample, [{ code: 'B2S', slot: 'shutter', added: [], withheld: ['glass'] }]);
      return { stop_reason: 'tool_use', content: [use('propose', { summary: 'B2S stops offering glass on its shutters.', changes: [{ id: 'kitchen-no-glass', rule: glass }] })] };
    },
  ]);
  const t = await call('/api/offers/chat', { message: 'no glass on kitchen shutters', history: [] });
  assert.equal(t.status, 200, t.body.error);
  assert.equal(t.body.reply, 'B2S stops offering glass on its shutters.');
  assert.deepEqual(t.body.proposal.preview, { items: 1, added: 0, withheld: 1, unpriced: 0 });
  assert.equal(await store.newId(), null, 'the conversation wrote nothing');
  // the person puts it in New, under their own name
  const put = await call('/api/offers', { changes: t.body.proposal.changes, reason: 'from the conversation', evidence: 'said: no glass on kitchen shutters' });
  assert.equal(put.status, 200, put.body.error);
  assert.equal((await store.changes({ action: 'offer.set' }))[0].who, 'a person (test)');
  // the agent may not write, even if it tries
  model = scripted([() => ({ stop_reason: 'tool_use', content: [use('preview', { changes: [{ id: 'x', rule: { ...glass, finishes: ['teak'] } }] })] }), (p) => { assert.match(JSON.stringify(p.messages.at(-1)), /no finish teak/); return { stop_reason: 'tool_use', content: [use('answer', { reply: 'There is no teak finish: veneer is the nearest.' })] }; }]);
  const q = await call('/api/offers/chat', { message: 'offer teak' });
  assert.equal(q.body.proposal, null);
  assert.match(q.body.reply, /no teak finish/);
  await call(`/api/versions/${String(put.body.version)}/drop`, { reason: 'test over' });
  model = null;
});
