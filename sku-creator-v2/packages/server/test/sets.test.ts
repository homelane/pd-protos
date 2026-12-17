// Change sets (6 Nov 2026), offline: the server over a store in memory with v1's fixture items and every master. One
// change over many items is previewed (nothing written), proposed as one set, checked item by item, approved once (a
// creator's set by someone else) and published once: one snapshot, one event, one change, undone as one. A shade or
// finish in use is retired with a replacement: every item using it swaps in the same set, and it closes when the set is
// published; a finish whose shade is a default needs the replacement's shade in its place. An item that fails today
// goes live when the change makes it no worse (PD, 6 Nov 2026).
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import { after, before, test } from 'node:test';
import { MARKET_RATES, type VersionFull } from '@v2/geometry';
import type { ItemRef, Vocab } from '@v2/engine';
import { Store, checkItem, master, proposeItem, publishProposal, seedFromCard, seedMasters, snapshotOf, usesOfMaster } from '@v2/store';
import { createServer } from '../src/server.ts';

const fx = JSON.parse(fs.readFileSync(new URL('../../engine/fixtures/v1-items.json', import.meta.url), 'utf8')) as { items: Record<string, ItemRef>; vocab: Vocab };
const items = Object.values(fx.items).map((it) => ({ ...it, sku_id: (it.version as VersionFull).sku_id, version_id: (it.version as VersionFull).id, live: true }));
const sku = (code: string) => items.find((x) => x.code === code)!.sku_id;
const TOKEN = 'test-token';
const SCREENS = `v2s=${crypto.createHash('sha256').update(`${TOKEN}:screens`).digest('hex')}`;
let store: Store, app: ReturnType<typeof createServer>, url = '';
type Res = { status: number; body: Record<string, any> & { error?: string } };
const call = async (p: string, body?: unknown, cookie?: string): Promise<Res & { setCookie: string | null }> => {
  const r = await fetch(url + p, {
    method: body === undefined ? 'GET' : 'POST',
    headers: { 'content-type': 'application/json', ...(cookie ? { cookie: `${SCREENS}; ${cookie}` } : { authorization: `Bearer ${TOKEN}` }) },
    body: body === undefined ? undefined : JSON.stringify(cookie ? body : { by: 'PD (test)', ...(body as object) }),
  });
  return { status: r.status, body: await r.json() as Res['body'], setCookie: r.headers.get('set-cookie') };
};
const live = async (code: string) => (await store.live()).find((l) => l.code === code)!.version_id;
const slotsOf = async (code: string) => (await store.items()).get(`${sku(code)}|${await live(code)}`)!.version.slots;

before(async () => {
  store = await Store.open();
  assert.ok((await seedFromCard(store, { card: MARKET_RATES, vocab: fx.vocab, items, id: 'pv-market', reason: 'x', source: 'fixture' }, { by: 'test' })).published);
  await seedMasters(store, fx.vocab.shades.map((m) => ({ kind: 'shade' as const, code: m.code, data: { name: m.name, finish_code: m.finish_code }, state: 'live' as const, source: 'fixture' }))
    .concat(fx.vocab.finishes.map((m) => ({ kind: 'finish' as const, code: m.code, data: { name: m.name }, state: 'live' as const, source: 'fixture' })) as never[])
    .concat(fx.vocab.materials.map((m) => ({ kind: 'material' as const, code: m.code, data: { name: m.name }, state: 'live' as const, source: 'fixture' })) as never[]), { by: 'test' });
  app = createServer({ store, token: TOKEN });
  url = `http://127.0.0.1:${await app.listen()}`;
});
after(async () => { await app.close(); await store.close(); });

const bulk = { skus: [sku('B2S'), sku('WP-BEADED-PANEL-COVE'), sku('LGT-WALL-WIPRO-BW02001')], edit: { slots: { shutter: { add: [{ finish_code: 'veneer' }] }, bead: { remove: ['membrane'] } } } };

test('a change over many items: previewed writing nothing, each item that has the slot changes, the rest are passed over', async () => {
  const p = await call('/api/sets/preview', { kind: 'bulk', spec: bulk });
  assert.equal(p.status, 200, p.body.error);
  assert.deepEqual(p.body.items.map((i: { code: string }) => i.code), ['B2S', 'WP-BEADED-PANEL-COVE']);
  assert.deepEqual(p.body.items[0].changes, ['Shutters & drawer fronts: offers veneer']);
  assert.match(p.body.items[1].changes[0], /no longer membrane/);
  assert.deepEqual(p.body.skipped.map((s: { code: string }) => s.code), ['LGT-WALL-WIPRO-BW02001']);
  assert.equal(p.body.prices.moved, 0, 'what an item offers moves no price at its own setting');
  assert.equal((await store.db.query(`select 1 from change_set`)).rows.length, 0, 'nothing written');
  assert.match((await call('/api/sets/preview', { kind: 'bulk', spec: { ...bulk, edit: { slots: { shutter: { add: [{ finish_code: 'teak' }] } } } } })).body.error!, /no finish teak/);
});

test('a creator proposes the set; it is checked item by item, approved by someone else, published once and undone as one', async () => {
  // a creator, signed in on the screens
  const asha = await call('/api/admin/people', { name: 'Asha (test)', role: 'creator' });
  assert.equal(asha.status, 200, asha.body.error);
  const cookie = (await call('/api/session', { id: asha.body.id }, 'x=1')).setCookie!.split(';')[0];
  const made = await call('/api/sets', { kind: 'bulk', spec: bulk, reason: 'veneer on kitchen shutters, no membrane beads' }, cookie);
  assert.equal(made.status, 201, made.body.error);
  const id = made.body.set as number;
  assert.equal(made.body.items, 2);
  assert.equal((await store.changes({ action: 'set.propose' })).length, 1, 'one change, however many items');
  assert.equal((await store.changes({ action: 'item.propose' })).length, 0);
  // its items are decided with the set, never one by one
  const member = (await store.db.query<{ id: number }>(`select id from proposal where set_id = $1 limit 1`, [id])).rows[0].id;
  assert.match((await call(`/api/proposals/${member}/approve`, {})).body.error!, /one item of change set/);
  const ck = await call(`/api/sets/${id}/check`, {}, cookie);
  assert.equal(ck.status, 200, ck.body.error);
  assert.deepEqual([ck.body.items, ck.body.pass, ck.body.fail.length], [2, 2, 0]);
  // four eyes: a creator neither approves nor publishes
  assert.equal((await call(`/api/sets/${id}/approve`, {}, cookie)).status, 403);
  const ap = await call('/api/approvals');
  const row = ap.body.sets.find((x: { id: number }) => x.id === id);
  assert.ok(row && row.may_approve && !ap.body.items.length, 'one row on Approvals, not one per item');
  assert.equal((await call(`/api/sets/${id}/approve`, { reason: 'fine' })).status, 200);
  const was = { b2s: await live('B2S'), wp: await live('WP-BEADED-PANEL-COVE') };
  const events = (await store.db.query<{ n: number }>(`select count(*)::int as n from outbox`)).rows[0].n;
  const pub = await call(`/api/sets/${id}/publish`, {});
  assert.equal(pub.status, 200, pub.body.error);
  assert.equal(pub.body.items, 2);
  assert.equal((await store.db.query<{ n: number }>(`select count(*)::int as n from outbox`)).rows[0].n, events + 1, 'one event on the feed');
  assert.ok((await slotsOf('B2S')).find((s) => s.slot_key === 'shutter')!.options.some((o) => o.finish_code === 'veneer'));
  assert.ok(!(await slotsOf('WP-BEADED-PANEL-COVE')).find((s) => s.slot_key === 'bead')!.options.some((o) => o.finish_code === 'membrane'));
  const snap = await snapshotOf(store, (await store.record((await store.latestId())!)).snapshot!);
  assert.ok(Object.values(snap.items).find((x) => x.code === 'B2S')!.version.slots.find((s) => s.slot_key === 'shutter')!.options.some((o) => o.finish_code === 'veneer'), 'consumers offer it');
  // undone from Activity as one change: both items' versions before are live again
  const ch = (await store.changes({ action: 'set.publish' }))[0];
  const un = await call(`/api/changes/${ch.id}/undo`, {});
  assert.equal(un.status, 200, un.body.error);
  assert.deepEqual([await live('B2S'), await live('WP-BEADED-PANEL-COVE')], [was.b2s, was.wp]);
  assert.equal((await call(`/api/sets/${id}`)).body.state, 'undone');
});

test('a shade in use is retired with its replacement: every item using it swaps, and it closes in the same publish', async () => {
  const spec = { kind: 'shade', code: 'cfs-ls-su-s-1159sd', replacement: 'cfs-ls-su-s-1717sd' };
  const pv = await call('/api/sets/preview', { kind: 'retire', spec });
  assert.equal(pv.status, 200, pv.body.error);
  assert.deepEqual(pv.body.items.map((i: { code: string }) => i.code), ['WP-BEADED-PANEL-COVE']);
  assert.deepEqual([pv.body.master.state, pv.body.master.to], ['live', 'closed']);
  assert.ok(pv.body.items[0].changes.some((c: string) => /default:/.test(c)));
  const made = await call('/api/sets', { kind: 'retire', spec, reason: 'the vendor dropped it' });
  assert.equal(made.status, 201, made.body.error);
  const id = made.body.set as number;
  assert.equal((await call(`/api/sets/${id}/check`, {})).body.pass, 1);
  assert.equal((await call(`/api/sets/${id}/approve`, {})).status, 200);
  const pub = await call(`/api/sets/${id}/publish`, {});
  assert.equal(pub.status, 200, pub.body.error);
  assert.equal((await master(store, 'shade', 'cfs-ls-su-s-1159sd'))!.state, 'closed');
  assert.deepEqual(await usesOfMaster(store, 'shade', 'cfs-ls-su-s-1159sd'), [], 'nothing live uses it');
  const panel = (await slotsOf('WP-BEADED-PANEL-COVE')).find((s) => s.slot_key === 'panel')!;
  assert.equal(panel.default_shade_code, 'cfs-ls-su-s-1717sd');
  assert.equal(panel.options.filter((o) => o.shade_code === 'cfs-ls-su-s-1717sd').length, 1, 'the replacement it already offered is offered once');
  assert.equal((await store.changes({ action: 'master.close' }))[0].subject, 'shade cfs-ls-su-s-1159sd', "the master's own history has its close");
  // undone as one: the item back, the shade live again
  const ch = (await store.changes({ action: 'set.publish' }))[0];
  assert.equal((await call(`/api/changes/${ch.id}/undo`, {})).status, 200);
  assert.equal((await master(store, 'shade', 'cfs-ls-su-s-1159sd'))!.state, 'live');
  assert.equal((await slotsOf('WP-BEADED-PANEL-COVE')).find((s) => s.slot_key === 'panel')!.default_shade_code, 'cfs-ls-su-s-1159sd');
});

test('a finish whose shade is a default needs the replacement shade in its place; a set of nothing is refused', async () => {
  const spec = { kind: 'finish', code: 'membrane', replacement: 'pu' };
  const pv = await call('/api/sets/preview', { kind: 'retire', spec });
  assert.equal(pv.status, 200, pv.body.error);
  assert.equal(pv.body.master.needs_default, 0, 'no slot defaults to a membrane shade');
  const lam = await call('/api/sets/preview', { kind: 'retire', spec: { kind: 'finish', code: 'laminate', replacement: 'pu' } });
  assert.ok(lam.body.master.needs_default > 0);
  assert.ok(lam.body.master.suggest_default, 'a pu shade is offered in its place');
  assert.match((await call('/api/sets', { kind: 'retire', spec: { kind: 'finish', code: 'laminate', replacement: 'pu' } })).body.error!, /say which pu shade/);
  assert.match((await call('/api/sets/preview', { kind: 'retire', spec: { kind: 'shade', code: 'cfs-ls-su-s-1159sd', replacement: 'no-such-shade' } })).body.error!, /must be a live shade/);
  assert.match((await call('/api/sets', { kind: 'bulk', spec: { skus: [sku('LGT-WALL-WIPRO-BW02001')], edit: bulk.edit } })).body.error!, /nothing would change/);
});

test('an item that fails today goes live when the change makes it no worse, and not when it makes it worse (PD, 6 Nov 2026)', async () => {
  // B2S as it might have gone live before today's door rule: its range goes to 1500 mm, where a hinged door is too wide
  const b2s = (await store.items()).get(`${sku('B2S')}|${await live('B2S')}`)!;
  const v = structuredClone(b2s.version) as VersionFull;
  v.id = `ver-${crypto.randomUUID()}`; v.version_no = 90;
  v.parameters.find((x) => x.key === 'width_mm')!.max_value = 1500;
  const pid = await proposeItem(store, { sku_id: b2s.sku_id, version_id: v.id, code: 'B2S', name: b2s.name, category_code: b2s.category_code, version: v }, { by: 'test' });
  await store.db.query(`update proposal set state = 'approved', check_result = $2::jsonb where id = $1`, [pid, JSON.stringify({ ok: true, against: await store.latestId(), stops: [] })]);
  await publishProposal(store, pid, { by: 'test' });
  assert.equal((await checkItem(store, (await store.items()).get(`${b2s.sku_id}|${v.id}`)!)).ok, false, 'it fails today: its door too wide at 1500 mm');

  // veneer adds nothing new to what fails: it goes in
  const veneer = await call('/api/sets', { kind: 'bulk', spec: { skus: [b2s.sku_id], edit: { slots: { shutter: { add: [{ finish_code: 'veneer' }] } } } } });
  const ck = (await call(`/api/sets/${veneer.body.set}/check`, {})).body;
  assert.deepEqual([ck.pass, ck.no_worse, ck.fail[0].before, ck.fail[0].new], [0, 1, true, []]);
  assert.equal((await call(`/api/sets/${veneer.body.set}/approve`, {})).status, 200);
  assert.equal((await call(`/api/sets/${veneer.body.set}/publish`, {})).status, 200);
  assert.ok((await slotsOf('B2S')).find((x) => x.slot_key === 'shutter')!.options.some((o) => o.finish_code === 'veneer'));
  // its undo brings back a version that fails the same way: no worse than the one live, so it goes
  const ch = (await store.changes({ action: 'set.publish' }))[0];
  assert.equal((await call(`/api/changes/${ch.id}/undo`, {})).status, 200);
  assert.equal(await live('B2S'), v.id);

  // a height range whose steps never reach its top breaks a second rule: worse, so it stays out
  const steps = await call('/api/sets', { kind: 'bulk', spec: { skus: [b2s.sku_id], edit: { params: { height_mm: { min_value: 300 } } } } });
  const ck2 = (await call(`/api/sets/${steps.body.set}/check`, {})).body;
  assert.equal(ck2.no_worse, 0);
  assert.deepEqual(ck2.fail[0].new, ['rule R:lib.steps']);
  assert.match((await call(`/api/sets/${steps.body.set}/approve`, {})).body.error!, /no item of change set \d+ passes its check or is no worse/);

  // a single edit follows the same rule
  const ed = await call(`/api/items/${b2s.sku_id}/edit`, { edit: { name: 'Base Cabinet 2 Shutter (B2S), renamed' }, reason: 'a test' });
  assert.equal(ed.status, 201, ed.body.error);
  const pc = (await call(`/api/proposals/${ed.body.proposal}/check`, {})).body;
  assert.deepEqual([pc.ok, pc.no_worse.ok], [false, true]);
  assert.equal((await call(`/api/proposals/${ed.body.proposal}/approve`, {})).status, 200);
});

test('the schema opens again on a store that holds a finish rule (6 Nov 2026: it did not)', async () => {
  const dir = fs.mkdtempSync('/tmp/v2-schema-');
  try {
    let s = await Store.open(`${dir}/store`);
    await s.db.query(`insert into policy_row (layer, key, value, source, made_by, made_at) values ('offer', 'x', '{}'::jsonb, 'test', 'test', 'now')`);
    await s.close();
    s = await Store.open(`${dir}/store`);
    assert.equal((await s.db.query(`select 1 from policy_row where layer = 'offer'`)).rows.length, 1);
    await s.close();
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});
