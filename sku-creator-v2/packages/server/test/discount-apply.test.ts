// Step 5 (10 Nov 2026): what Homebook and SpaceCraft call. Entitlement, and a grant used once on its own quote. Offline: a store in memory with a clock the test moves.
// A champ asks (Homebook, under the write token); inside their own quota it is granted at once, else it goes to the lowest
// manager above them who can sign in and may give it; the approver approves, declines (with a reason) or counters; an
// approval is a grant drawn from the approver's quota; a request not decided in time goes up and is flagged; a grant not
// used before it expires gives its quota back; every step is in the ledger.
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import { after, before, test } from 'node:test';
import { MARKET_RATES, type VersionFull } from '@v2/geometry';
import type { ItemRef, Vocab } from '@v2/engine';
import { Store, askRequest, checkGrant, decideRequest, escalateRequest, eventsOf, expireGrants, grantsFor, orgMember, quotaBalance, requestOf, requestsList, runSla, seedFromCard, simulate, transferQuota, useQuota, voidGrant } from '@v2/store';
import { createServer } from '../src/server.ts';

const fx = JSON.parse(fs.readFileSync(new URL('../../engine/fixtures/v1-items.json', import.meta.url), 'utf8')) as { items: Record<string, ItemRef>; vocab: Vocab };
const items = Object.values(fx.items).map((it) => ({ ...it, sku_id: (it.version as VersionFull).sku_id, version_id: (it.version as VersionFull).id, live: true }));
const TOKEN = 'test-token';
const T0 = Date.parse('2026-11-10T09:00:00Z');
let t = T0;
let store: Store, app: ReturnType<typeof createServer>, url = '';
type Res = { status: number; body: Record<string, any> & { error?: string } };
const call = async (p: string, body?: unknown): Promise<Res> => {
  const r = await fetch(url + p, { method: body === undefined ? 'GET' : 'POST', headers: { 'content-type': 'application/json', authorization: `Bearer ${TOKEN}` }, body: body === undefined ? undefined : JSON.stringify({ by: 'homebook (test)', reason: 'test', ...(body as object) }) });
  return { status: r.status, body: await r.json() as Res['body'] };
};
const SCREENS = `v2s=${crypto.createHash('sha256').update(`${TOKEN}:screens`).digest('hex')}`;
const asPerson = async (id: string) => {
  const r = await fetch(url + '/api/session', { method: 'POST', headers: { 'content-type': 'application/json', cookie: SCREENS }, body: JSON.stringify({ id }) });
  assert.equal(r.status, 200);
  const cookie = r.headers.get('set-cookie')!.split(';')[0];
  return (p: string, body?: unknown): Promise<Res> => fetch(url + p, { method: body === undefined ? 'GET' : 'POST', headers: { 'content-type': 'application/json', cookie: [SCREENS, cookie].join('; ') }, body: body === undefined ? undefined : JSON.stringify({ reason: 'test', ...(body as object) }) }).then(async (x) => ({ status: x.status, body: await x.json() as Res['body'] }));
};
const org = async (b: Record<string, unknown>) => { const r = await call('/api/admin/org', b); assert.equal(r.status, 200, `${JSON.stringify(b)}: ${r.body.error}`); return r.body; };
const L = [{ code: 'B2S', qty: 40 }];
const who = { by: 'homebook (test)' };
const member = async (id: string) => (await orgMember(store, id))!;
let chitraPerson = '', balaPerson = '', V = 0;
const ids: Record<string, number> = {};

before(async () => {
  store = await Store.open(undefined, { clock: () => new Date(t).toISOString() });
  assert.ok((await seedFromCard(store, { card: MARKET_RATES, vocab: fx.vocab, items, id: 'pv-market', reason: 'x', source: 'fixture' }, { by: 'test' })).published);
  app = createServer({ store, token: TOKEN, model: () => null });
  url = `http://127.0.0.1:${await app.listen()}`;
  // Asha (SVP, no sign-in) > Bala (head, signs in) > Chitra (manager, signs in) and Dev (manager, no sign-in) > Kit under Chitra, Lee under Dev
  await org({ name: 'Asha SVP', level: 4 });
  await org({ name: 'Bala Head', level: 3, reports_to: 'asha-svp' });
  await org({ name: 'Chitra Mgr', level: 2, reports_to: 'bala-head' });
  await org({ name: 'Dev Mgr', level: 2, reports_to: 'bala-head' });
  await org({ name: 'Kit Champ', level: 1, reports_to: 'chitra-mgr' });
  await org({ name: 'Lee Champ', level: 1, reports_to: 'dev-mgr' });
  chitraPerson = (await call('/api/admin/people', { name: 'Chitra Signer', role: 'sales-manager' })).body.id;
  await org({ id: 'chitra-mgr', person_id: chitraPerson });
  balaPerson = (await call('/api/admin/people', { name: 'Bala Signer', role: 'bu-head' })).body.id;
  await org({ id: 'bala-head', person_id: balaPerson });
  V = (await simulate(store, L, { version: 'pv-market' })).value;
});
after(async () => { await app.close(); await store.close(); });

const publishRules = async (flow?: unknown) => {
  const s = await call('/api/discount/schedule', { schedule: { bands: { modular: [{ from: 0, pct: 0.05 }] } } });
  assert.equal(s.status, 200, s.body.error);
  const a = await call('/api/discount/authority', {
    ladder: { levels: { '2': { pct: 0.02, rs: 25000 }, '3': { pct: 0.04, rs: 60000 }, '4': { pct: 0.06, rs: 150000 } } },
    quota: { period: 'month', per_level: { '1': 10000, '2': 50000, '3': 150000, '4': 400000 }, rollover: false },
    ...(flow ? { flow } : {}),
  });
  assert.equal(a.status, 200, a.body.error);
  const v = String(a.body.version);
  const ck = await call(`/api/versions/${v}/check`, {});
  assert.ok(ck.body.ok, JSON.stringify(ck.body.authority));
  assert.equal((await call(`/api/versions/${v}/publish`, { reason: 'a test' })).status, 200);
};
const FLOW = { routing: 'lowest_able', sla_hours: 24, grant_days: 7, tolerance_pct: 5, reasons: ['Competing quote', 'Large order', 'Other'] };
const ask = (quote: string, requester: string, rs: number, o: Record<string, unknown> = {}) => call('/api/discount/requests', { quote, requester, lines: L, rs, reason_code: 'Competing quote', ...o });


test('the entitlement: standard discount, what a champ may give alone, quota left; scripts only; no cost', async () => {
  await publishRules(FLOW);
  const e = await call('/api/discount/entitlement', { member: 'kit-champ', quote: 'E1', lines: L });
  assert.equal(e.status, 200, e.body.error);
  assert.equal(e.body.value, V);
  assert.equal(e.body.standard.pct, 0.05);
  assert.equal(e.body.quota_left, 10000);
  assert.ok(e.body.may_give_alone.rs > 0 && e.body.may_give_alone.rs <= 10000);
  assert.ok(!/"(cost|headroom|margin|floor)[a-z_]*"/.test(JSON.stringify(e.body)), 'no cost, headroom or margin in the answer');
  // a person's sign-in can't ask it, an unknown member is refused
  const chitra = await asPerson(chitraPerson);
  assert.equal((await chitra('/api/discount/entitlement', { member: 'kit-champ', lines: L })).status, 403);
  assert.equal((await call('/api/discount/entitlement', { member: 'nobody', lines: L })).status, 400);
});

test('a grant is used once, on its own quote, while it holds', async () => {
  const r = await ask('G1', 'kit-champ', 8000);
  assert.equal(r.body.state, 'granted', JSON.stringify(r.body));
  const gid = r.body.grant.id as number;
  const held = await call('/api/discount/entitlement', { member: 'kit-champ', quote: 'G1', lines: L });
  assert.equal(held.body.grants.length, 1);
  assert.equal(held.body.quota_left, 2000);
  // the wrong quote is refused; a quote that moved past the tolerance is not applied and the grant stays active
  assert.equal((await call(`/api/discount/grants/${gid}/apply`, { quote: 'OTHER', value: V, ref: 'x' })).status, 400);
  const moved = await call(`/api/discount/grants/${gid}/apply`, { quote: 'G1', value: V * 1.5, ref: 'sc-1' });
  assert.equal(moved.body.applied, false); assert.match(moved.body.why, /moved/);
  assert.equal((await call(`/api/discount/grants/${gid}/check`, { value: V * 1.02 })).body.holds, true);
  // applied once; the same reference again is the same answer; another reference is refused
  const ok = await call(`/api/discount/grants/${gid}/apply`, { quote: 'G1', value: V * 1.02, ref: 'sc-1' });
  assert.equal(ok.body.applied, true); assert.equal(ok.body.grant.state, 'applied'); assert.equal(ok.body.grant.applied_ref, 'sc-1');
  assert.equal((await call(`/api/discount/grants/${gid}/apply`, { quote: 'G1', value: V, ref: 'sc-1' })).body.applied, true);
  const again = await call(`/api/discount/grants/${gid}/apply`, { quote: 'G1', value: V, ref: 'sc-2' });
  assert.equal(again.body.applied, false); assert.match(again.body.why, /applied/);
  assert.ok((await eventsOf(store, r.body.id)).some((e) => e.kind === 'applied'));
  // a person's sign-in can't use one
  assert.equal(((await (await asPerson(chitraPerson))(`/api/discount/grants/${gid}/apply`, { quote: 'G1', value: V, ref: 'z' })).status), 403);
});

test('a grant past its expiry is not applied', async () => {
  const r = await ask('G2', 'lee-champ', 5000);
  assert.equal(r.body.state, 'granted');
  t += 8 * 24 * 3600 * 1000;
  const x = await call(`/api/discount/grants/${r.body.grant.id}/apply`, { quote: 'G2', value: V, ref: 'late' });
  assert.equal(x.body.applied, false); assert.match(x.body.why, /expired/);
});
