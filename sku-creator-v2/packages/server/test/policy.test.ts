// The approval policy (6 Nov 2026, "build 5"), offline: every rule starts off, so a person approves everything. A rule
// switched on lets the work it covers go live under the policy's name, saying which rule and who switched it on; work it
// does not cover waits, with why. What waits now is taken on a preview of its count. A rule change is undone like any
// change, and so is what the policy did.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { after, before, test } from 'node:test';
import { MARKET_RATES, type VersionFull } from '@v2/geometry';
import type { ItemRef, Vocab } from '@v2/engine';
import { Store, policyVerdict, requestMaster, master, seedFromCard, seedMasters } from '@v2/store';
import { createServer } from '../src/server.ts';

const fx = JSON.parse(fs.readFileSync(new URL('../../engine/fixtures/v1-items.json', import.meta.url), 'utf8')) as { items: Record<string, ItemRef>; vocab: Vocab };
const items = Object.values(fx.items).map((it) => ({ ...it, sku_id: (it.version as VersionFull).sku_id, version_id: (it.version as VersionFull).id, live: true }));
const sku = (code: string) => items.find((x) => x.code === code)!.sku_id;
let store: Store, app: ReturnType<typeof createServer>, url = '';
type Res = { status: number; body: Record<string, any> & { error?: string } };
const call = async (p: string, body?: unknown): Promise<Res> => {
  const r = await fetch(url + p, { method: body === undefined ? 'GET' : 'POST', headers: { 'content-type': 'application/json', authorization: 'Bearer t' }, body: body === undefined ? undefined : JSON.stringify({ by: 'PD (test)', ...(body as object) }) });
  return { status: r.status, body: await r.json() as Res['body'] };
};
const edit = async (e: Record<string, unknown>) => {
  const r = await call(`/api/items/${sku('B2S')}/edit`, { edit: e, reason: 'a test' });
  assert.equal(r.status, 201, r.body.error);
  return r.body.proposal as number;
};

before(async () => {
  store = await Store.open();
  await seedFromCard(store, { card: MARKET_RATES, vocab: fx.vocab, items, id: 'pv-market', reason: 'x', source: 'fixture' }, { by: 'test' });
  await seedMasters(store, fx.vocab.shades.map((m) => ({ kind: 'shade' as const, code: m.code, data: { name: m.name, finish_code: m.finish_code }, state: 'live' as const, source: 'fixture' }))
    .concat(fx.vocab.finishes.map((m) => ({ kind: 'finish' as const, code: m.code, data: { name: m.name }, state: 'live' as const, source: 'fixture' })) as never[])
    .concat(fx.vocab.materials.map((m) => ({ kind: 'material' as const, code: m.code, data: { name: m.name }, state: 'live' as const, source: 'fixture' })) as never[]), { by: 'test' });
  app = createServer({ store, token: 't' });
  url = `http://127.0.0.1:${await app.listen()}`;
});
after(async () => { await app.close(); await store.close(); });

test('every rule starts off: a checked edit waits for a person, and says why', async () => {
  const r = await call('/api/approval-policy');
  assert.equal(r.body.rules.length, 7);
  assert.ok(r.body.rules.every((x: { on: boolean }) => !x.on));
  const id = await edit({ name: 'Base Cabinet 2 Shutter (B2S), renamed once' });
  const ck = await call(`/api/proposals/${id}/check`, {});
  assert.equal(ck.body.policy, null, 'no rule on: the policy is not asked');
  assert.equal((await store.changes({ action: 'item.approve' })).length, 0);
  assert.match((await policyVerdict(store, { kind: 'proposal', id })).why, /An item edit that moves no price: off/);
  await call(`/api/proposals/${id}/refuse`, { why: 'test over' });
});

test('a rule switched on lets what it covers go live under the policy, and nothing else', async () => {
  assert.equal((await call('/api/approval-policy/rule', { key: 'item.same-price', on: true })).status, 200);
  const id = await edit({ name: 'Base Cabinet 2 Shutter (B2S), renamed' });
  const ck = await call(`/api/proposals/${id}/check`, {});
  assert.equal(ck.body.policy.rule, 'item.same-price');
  assert.match(ck.body.policy.done, /B2S approved and published/);
  const pub = (await store.changes({ action: 'item.publish' }))[0];
  assert.equal(pub.who, 'policy');
  assert.match(pub.reason!, /under the approval policy: An item edit that moves no price, switched on by PD \(test\)/);
  // a wider range at its own setting moves no price; a wider default does: that waits
  const wider = await edit({ params: { width_mm: { default_value: 900 } } });
  const ck2 = await call(`/api/proposals/${wider}/check`, {});
  assert.equal(ck2.body.policy.done, null);
  assert.match(ck2.body.policy.why, /its price moves [\d.]+%; An item edit within a price band: off/);
  // a band wide enough takes it, on a preview of what waits
  await call('/api/approval-policy/rule', { key: 'item.price-within', on: true, values: { max_pct: 50 } });
  const dry = await call('/api/approval-policy/apply', {});
  assert.equal(dry.body.would, 1);
  assert.match((await call('/api/approval-policy/apply', { expect: 2 })).body.error!, /1 would go now, not 2/);
  const done = await call('/api/approval-policy/apply', { expect: 1 });
  assert.match(done.body.done[0].done, /B2S approved and published/);
  // what the policy did is undone like any change
  const last = (await store.changes({ action: 'item.publish' }))[0];
  assert.equal((await call(`/api/changes/${last.id}/undo`, {})).status, 200);
});

test("a shade's look by request, a shade card's new shades: each its own rule; a retire and a person's new item never", async () => {
  await requestMaster(store, 'shade', 'cfs-ls-su-s-1159sd', { data: { hex: '#5b2a6e' } }, { by: 'Asha (test)', source: 'a test' });
  const w = (await call('/api/approval-policy')).body.waiting.find((x: { label: string }) => /cfs-ls-su-s-1159sd/.test(x.label));
  assert.match(w.why, /A shade's look: off/);
  await call('/api/approval-policy/rule', { key: 'master.look', on: true });
  const took = await call('/api/approval-policy/apply', { expect: 1 });
  assert.match(took.body.done[0].done, /approved/);
  assert.equal((await master(store, 'shade', 'cfs-ls-su-s-1159sd'))!.data.hex, '#5b2a6e');
  // a retire always waits, whatever is on
  const ret = await call('/api/sets', { kind: 'retire', spec: { kind: 'shade', code: 'cfs-ls-su-s-1159sd', replacement: 'cfs-ls-su-s-1717sd' } });
  const ck = await call(`/api/sets/${ret.body.set}/check`, {});
  assert.match(ck.body.policy.why, /a retire is always a person's/);
  await call(`/api/sets/${ret.body.set}/refuse`, { why: 'test over' });
  // a new item a person drafts always waits, even with the item rules on
  const d = await call('/api/items/draft', { draft: { from_sku: sku('B2S'), code: 'B2SPT', name: 'Base Cabinet 2 Shutter, policy test', params: { width_mm: { min_value: 450 } }, evidence: [{ field: 'width_mm', value: 450, source: 'a test' }], reason: 'a test' } });
  assert.equal(d.status, 201, d.body.error);
  assert.match(d.body.policy.why, /a new item a person makes is always a person's/);
  // a shade card's new shades go in under their rule
  await call('/api/approval-policy/rule', { key: 'shades.new', on: true });
  const card = await call('/api/sets', { kind: 'shades', spec: { source: 'a test card', rows: [{ sheet: 'Sheet1', row: 2, name: 'Fog Blue', shade_no: 'LG 1099', vendor: 'Asian Prelam', finish: 'prelam' }] } });
  const ck2 = await call(`/api/sets/${card.body.set}/check`, {});
  assert.equal(ck2.body.policy.rule, 'shades.new');
  assert.equal((await master(store, 'shade', 'prelam-asian-lg-1099'))!.state, 'live');
});

test('a rule change is undone like any change; only a role that sets the policy changes it', async () => {
  const c = (await store.changes({ action: 'policy.rule' })).find((x) => x.subject === 'approval rule shades.new')!;
  assert.equal((await call(`/api/changes/${c.id}/undo`, {})).status, 200);
  assert.equal((await call('/api/approval-policy')).body.rules.find((r: { key: string }) => r.key === 'shades.new').on, false);
  // a viewer, signed in, sees the rules but changes none
  const vee = await call('/api/admin/people', { name: 'Vee (test)', role: 'viewer' });
  const crypto = await import('node:crypto');
  const screens = `v2s=${crypto.createHash('sha256').update('t:screens').digest('hex')}`;
  const s = await fetch(`${url}/api/session`, { method: 'POST', headers: { 'content-type': 'application/json', cookie: screens }, body: JSON.stringify({ id: vee.body.id }) });
  const cookie = `${screens}; ${s.headers.get('set-cookie')!.split(';')[0]}`;
  const look = await fetch(`${url}/api/approval-policy`, { headers: { cookie } });
  assert.equal(look.status, 200);
  const change = await fetch(`${url}/api/approval-policy/rule`, { method: 'POST', headers: { 'content-type': 'application/json', cookie }, body: JSON.stringify({ key: 'shades.new', on: true }) });
  assert.equal(change.status, 403);
});
