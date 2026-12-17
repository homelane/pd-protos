// Authority and quota (discount system step 3, 10 Nov 2026), offline: a store in memory. The ladder and the quota rule are
// rows of the price version's discount layer, changed in New and published; a person's own cap is never above their
// layer's; the quota ledger never goes below zero, and a top-up is a recorded transfer down a manager's own team.
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import { after, before, test } from 'node:test';
import { MARKET_RATES, type VersionFull } from '@v2/geometry';
import type { ItemRef, Vocab } from '@v2/engine';
import { Store, limitOf, quotaBalance, quotaEntries, releaseQuota, seedFromCard, transferQuota, useQuota } from '@v2/store';
import { createServer } from '../src/server.ts';

const fx = JSON.parse(fs.readFileSync(new URL('../../engine/fixtures/v1-items.json', import.meta.url), 'utf8')) as { items: Record<string, ItemRef>; vocab: Vocab };
const items = Object.values(fx.items).map((it) => ({ ...it, sku_id: (it.version as VersionFull).sku_id, version_id: (it.version as VersionFull).id, live: true }));
const TOKEN = 'test-token';
let store: Store, app: ReturnType<typeof createServer>, url = '';
type Res = { status: number; body: Record<string, any> & { error?: string } };
const call = async (p: string, body?: unknown): Promise<Res> => {
  const r = await fetch(url + p, { method: body === undefined ? 'GET' : 'POST', headers: { 'content-type': 'application/json', authorization: `Bearer ${TOKEN}` }, body: body === undefined ? undefined : JSON.stringify({ by: 'a person (test)', reason: 'test', ...(body as object) }) });
  return { status: r.status, body: await r.json() as Res['body'] };
};
const SCREENS = `v2s=${crypto.createHash('sha256').update(`${TOKEN}:screens`).digest('hex')}`;
const asPerson = async (id: string) => {
  const r = await fetch(url + '/api/session', { method: 'POST', headers: { 'content-type': 'application/json', cookie: SCREENS }, body: JSON.stringify({ id }) });
  assert.equal(r.status, 200);
  const cookie = r.headers.get('set-cookie')!.split(';')[0];
  return (p: string, body?: unknown) => fetch(url + p, { method: body === undefined ? 'GET' : 'POST', headers: { 'content-type': 'application/json', cookie: [SCREENS, cookie].join('; ') }, body: body === undefined ? undefined : JSON.stringify({ reason: 'test', ...(body as object) }) }).then(async (x) => ({ status: x.status, body: await x.json() as Record<string, any> }));
};
const org = async (b: Record<string, unknown>) => { const r = await call('/api/admin/org', b); assert.equal(r.status, 200, `${JSON.stringify(b)}: ${r.body.error}`); return r.body; };
let managerPerson = '', headPerson = '';

before(async () => {
  store = await Store.open();
  assert.ok((await seedFromCard(store, { card: MARKET_RATES, vocab: fx.vocab, items, id: 'pv-market', reason: 'x', source: 'fixture' }, { by: 'test' })).published);
  app = createServer({ store, token: TOKEN, model: () => null });
  url = `http://127.0.0.1:${await app.listen()}`;
  // the tree: Asha (SVP) > Bala (head) > Chitra and Dev (managers) > Kit and Lee (champs under Chitra)
  await org({ name: 'Asha SVP', level: 4 });
  await org({ name: 'Bala Head', level: 3, reports_to: 'asha-svp' });
  await org({ name: 'Chitra Mgr', level: 2, reports_to: 'bala-head' });
  await org({ name: 'Dev Mgr', level: 2, reports_to: 'bala-head' });
  await org({ name: 'Kit Champ', level: 1, reports_to: 'chitra-mgr' });
  await org({ name: 'Lee Champ', level: 1, reports_to: 'dev-mgr' });
  const mp = await call('/api/admin/people', { name: 'Chitra Signer', role: 'sales-manager' });
  managerPerson = mp.body.id;
  await org({ id: 'chitra-mgr', person_id: managerPerson });
  const hp = await call('/api/admin/people', { name: 'Bala Signer', role: 'bu-head' });
  headPerson = hp.body.id;
  await org({ id: 'bala-head', person_id: headPerson });
});
after(async () => { await app.close(); await store.close(); });

test('nothing is in force until a ladder and a quota rule are published; a quota can\'t be used before', async () => {
  const r = await call('/api/discount/authority');
  assert.equal(r.status, 200, r.body.error);
  assert.equal(r.body.ladder, null);
  assert.equal(r.body.start.ladder.levels['2'].pct, 0.02);
  await assert.rejects(() => useQuota(store, 'kit-champ', 100, { ref: 'q1', who: 'test' }), /no quota rule is published/);
  assert.equal((await call('/api/discount/quota')).body.rows.length, 0);
});

test('the master puts a ladder and a quota rule in New; a bad ladder is refused; a person\'s cap above the layer\'s stops the publish', async () => {
  assert.match(String((await call('/api/discount/authority', { ladder: { levels: { '2': { pct: 0.05 }, '3': { pct: 0.03 }, '4': { pct: 0.06 } } } })).body.error), /authority never falls/);
  // a cap is set while no ladder is in force: fine; then a ladder under it is written and the check names the person
  await org({ id: 'chitra-mgr', cap_pct: 3 });
  const low = await call('/api/discount/authority', { ladder: { levels: { '2': { pct: 0.02, rs: 25000 }, '3': { pct: 0.04, rs: 60000 }, '4': { pct: 0.06, rs: 150000 } } }, quota: { period: 'month', per_level: { '1': 10000, '2': 50000, '3': 150000, '4': 400000 }, rollover: false } });
  assert.equal(low.status, 200, low.body.error);
  assert.match(low.body.problems[0].why, /Chitra Mgr's cap of 3% is above their level's 2%/);
  const v = String(low.body.version);
  const ck = await call(`/api/versions/${v}/check`, {});
  assert.equal(ck.body.ok, false);
  assert.equal(ck.body.authority.problems.length, 1);
  assert.equal((await call(`/api/versions/${v}/publish`, { reason: 'x' })).status, 400);
  // a cap above the layer's in New is now refused at the person
  assert.match(String((await call('/api/admin/org', { id: 'dev-mgr', cap_pct: 2.5 })).body.error), /above the Sales or Business Manager layer's 2%/);
  // fix the cap, check, publish
  await org({ id: 'chitra-mgr', cap_pct: 1.5 });
  const ck2 = await call(`/api/versions/${v}/check`, {});
  assert.ok(ck2.body.ok, JSON.stringify(ck2.body.authority));
  assert.equal((await call(`/api/versions/${v}/publish`, { reason: 'a test' })).status, 200);
  const now = await call('/api/discount/authority');
  assert.equal(now.body.ladder.levels['3'].rs, 60000);
  assert.equal(now.body.quota.per_level['1'], 10000);
});

test('quota is held per level from the rule, used under a lock, and never goes below zero', async () => {
  const b = await quotaBalance(store, 'kit-champ');
  assert.deepEqual([b.allocated, b.used, b.left, b.virtual], [10000, 0, 10000, true]);
  const u = await useQuota(store, 'kit-champ', 4000, { ref: 'quote Ben-P-1', who: 'homebook for Kit Champ' });
  assert.deepEqual([u.used, u.left, u.virtual], [4000, 6000, false]);
  await assert.rejects(() => useQuota(store, 'kit-champ', 6001, { ref: 'quote Ben-P-2', who: 'test' }), /₹6000 of quota left/);
  // two asks at once for the last of it: one is refused
  const both = await Promise.allSettled([useQuota(store, 'kit-champ', 4000, { ref: 'a', who: 't' }), useQuota(store, 'kit-champ', 4000, { ref: 'b', who: 't' })]);
  assert.equal(both.filter((x) => x.status === 'fulfilled').length, 1, 'only one of two asks for ₹4000 of the ₹6000 and the last ₹2000 can stand');
  assert.equal((await quotaBalance(store, 'kit-champ')).left, 2000);
  await assert.rejects(() => useQuota(store, 'kit-champ', 0, { ref: 'x', who: 't' }), /more than 0/);
  await assert.rejects(() => useQuota(store, 'kit-champ', 10, { ref: ' ', who: 't' }), /say what/);
  // given back, never more than was used
  await assert.rejects(() => releaseQuota(store, 'kit-champ', 9000, { ref: 'x', who: 't' }), /cannot be given back/);
  assert.equal((await releaseQuota(store, 'kit-champ', 4000, { ref: 'quote Ben-P-1 lapsed', who: 'system' })).left, 6000);
  const kinds = (await quotaEntries(store, 'kit-champ')).map((e) => e.kind).reverse();
  assert.deepEqual(kinds, ['allocate', 'use', 'use', 'release']);
  await assert.rejects(() => useQuota(store, 'nobody', 1, { ref: 'x', who: 't' }), /no one in the organisation/);
});

test('a top-up is a recorded transfer from a manager\'s own pool, down their own team, never more than they have', async () => {
  const before = await quotaBalance(store, 'chitra-mgr');
  assert.equal(before.allocated, 50000);
  const t = await transferQuota(store, { from: 'chitra-mgr', to: 'kit-champ', amount: 20000 }, { by: 'a person (test)', reason: 'a big quarter-end deal' });
  assert.equal(t.amount, 20000);
  assert.equal((await quotaBalance(store, 'chitra-mgr')).allocated, 30000);
  assert.equal((await quotaBalance(store, 'kit-champ')).allocated, 30000);
  const outs = (await quotaEntries(store, 'chitra-mgr')).filter((e) => e.kind === 'transfer_out');
  assert.deepEqual([outs.length, outs[0].counterpart, outs[0].amount], [1, 'kit-champ', 20000]);
  assert.ok((await store.changes({ action: 'quota.transfer' })).length === 1, 'in Activity too');
  await assert.rejects(() => transferQuota(store, { from: 'chitra-mgr', to: 'lee-champ', amount: 1 }, { by: 't' }), /not below Chitra Mgr/);
  await assert.rejects(() => transferQuota(store, { from: 'kit-champ', to: 'chitra-mgr', amount: 1 }, { by: 't' }), /no pool/);
  await assert.rejects(() => transferQuota(store, { from: 'chitra-mgr', to: 'chitra-mgr', amount: 1 }, { by: 't' }), /someone else/);
  await assert.rejects(() => transferQuota(store, { from: 'chitra-mgr', to: 'kit-champ', amount: 30001 }, { by: 't' }), /has ₹30000 left/);
  // a head's pool reaches a manager two levels down the tree
  await transferQuota(store, { from: 'bala-head', to: 'dev-mgr', amount: 5000 }, { by: 't' });
  assert.equal((await quotaBalance(store, 'dev-mgr')).allocated, 55000);
  // used quota can't be given away
  await useQuota(store, 'chitra-mgr', 25000, { ref: 'quote X', who: 'test' });
  await assert.rejects(() => transferQuota(store, { from: 'chitra-mgr', to: 'kit-champ', amount: 6000 }, { by: 't' }), /has ₹5000 left/);
});

test('who may top up and who sees which quota: the master any, a manager their own pool and team, a viewer none', async () => {
  const asMgr = await asPerson(managerPerson);
  const view = await asMgr('/api/discount/quota');
  assert.equal(view.status, 200);
  assert.deepEqual((view.body.rows as { member: string }[]).map((r) => r.member).sort(), ['chitra-mgr', 'kit-champ']);
  assert.equal(view.body.me, 'chitra-mgr');
  assert.equal((await asMgr('/api/discount/quota/entries?member=kit-champ')).status, 200);
  assert.equal((await asMgr('/api/discount/quota/entries?member=lee-champ')).status, 403);
  // their own pool, down their team
  assert.equal((await asMgr('/api/discount/quota/transfer', { from: 'chitra-mgr', to: 'kit-champ', amount: 1000 })).status, 200);
  // not someone else's pool, and not as the master
  assert.equal((await asMgr('/api/discount/quota/transfer', { from: 'dev-mgr', to: 'lee-champ', amount: 1000 })).status, 403);
  assert.equal((await asMgr('/api/discount/authority', { ladder: {} })).status, 403);
  const all = await call('/api/discount/quota');
  assert.ok((all.body.rows as unknown[]).length >= 6, 'the master sees everyone');
  assert.equal((await call('/api/discount/quota/transfer', { from: 'dev-mgr', to: 'lee-champ', amount: 1000 })).status, 200);
  const v = await call('/api/admin/people', { name: 'Vera Viewer', role: 'viewer' });
  assert.equal((await (await asPerson(v.body.id))('/api/discount/quota')).status, 403);
});

test('what a person may give alone on a quote: the lowest of their level, their own cap, the room before the floor and their quota', async () => {
  // Published schedule for the test: the fixture's B2S is modular
  const s = await call('/api/discount/schedule', { schedule: { bands: { modular: [{ from: 0, pct: 0.1 }, { from: 300000, pct: 0.2 }] } } });
  const v = String(s.body.version);
  assert.ok((await call(`/api/versions/${v}/check`, {})).body.ok);
  assert.equal((await call(`/api/versions/${v}/publish`, { reason: 'x' })).status, 200);
  const lines = [{ class: 'modular', mrp: 500000 }];
  const mgr = await limitOf(store, 'chitra-mgr', lines);
  assert.equal(mgr.parts.level_pct, 10000);
  assert.equal(mgr.parts.person_pct, 7500, "Chitra's own 1.5%");
  // Chitra has used most of her pool by now (₹25,000 of ₹30,000, then ₹1,000 given down): her quota left is the lowest
  assert.equal(mgr.quota_left, 4000);
  assert.equal(mgr.binding, 'quota');
  assert.equal(mgr.rs, 4000);
  assert.equal(mgr.unchecked, true, 'a line with no cost is not checked against its floor');
  const head = await limitOf(store, 'bala-head', lines);
  assert.equal(head.rs, 20000, '4% of ₹5L, under the ₹60,000 and the quota left');
  const champ = await limitOf(store, 'kit-champ', lines);
  assert.equal(champ.binding, 'quota');
  assert.equal(champ.rs, champ.quota_left);
});
