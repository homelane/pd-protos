// The discount request flow (discount system step 4, 10 Nov 2026), offline: a store in memory with a clock the test moves.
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

test('nothing can be asked until a ladder is published; the flow starts on placeholders and says so', async () => {
  await assert.rejects(() => askRequest(store, { quote: 'Q0', requester: 'kit-champ', lines: L, rs: 1000, reason_code: 'Other' }, who), /no authority ladder is published/);
  await publishRules(FLOW);
  const r = await call('/api/discount/requests');
  assert.equal(r.status, 200);
  assert.deepEqual(r.body.flow.reasons, FLOW.reasons);
  assert.equal(r.body.flow_published, true);
});

test('inside their own quota a champ is granted at once, with no approval, and the quota is drawn', async () => {
  const r = await ask('Q1', 'kit-champ', 6000);
  assert.equal(r.status, 200, r.body.error);
  assert.deepEqual([r.body.state, r.body.auto], ['granted', true]);
  assert.equal(r.body.grant.amount, 6000);
  assert.equal(r.body.grant.expires_at, new Date(T0 + 7 * 86400_000).toISOString());
  ids.Q1 = r.body.id;
  const b = await quotaBalance(store, 'kit-champ');
  assert.deepEqual([b.used, b.left], [6000, 4000]);
  assert.deepEqual((await eventsOf(store, r.body.id)).map((e) => e.kind), ['asked', 'granted']);
});

test('what no one may give is refused, and the refusal is a row; a bad ask is an error', async () => {
  assert.match(String((await ask('Q9', 'kit-champ', 1000, { reason_code: 'Because' })).body.error), /pick a reason/);
  assert.match(String((await ask('Q9', 'kit-champ', V + 1)).body.error), /more than the quote itself/);
  assert.match(String((await ask('Q9', 'nobody', 1000)).body.error), /no active member/);
  const floor = await ask('Q9', 'kit-champ', 900000);
  assert.equal(floor.body.state, 'refused');
  assert.match(floor.body.refused, /past the margin floor/);
  const tall = await ask('Q9', 'kit-champ', 90000);
  assert.equal(tall.body.state, 'refused');
  assert.match(tall.body.refused, /more than anyone in their chain may give on this quote \(the most is ₹60,000\)/);
  assert.equal(tall.body.ceiling_rs, 60000, 'the SVP covers it but cannot sign in, so the ceiling is the head\'s');
  // a quote with a line of no known cost cannot hold its floor
  const un = await call('/api/discount/requests', { quote: 'Q9', requester: 'kit-champ', lines: [{ class: 'modular', mrp: 400000 }], rs: 5000, reason_code: 'Other' });
  assert.equal(un.body.state, 'refused');
  assert.match(un.body.refused, /no known cost/);
  const rows = await requestsList(store, { state: ['refused'] });
  assert.equal(rows.length, 3);
  assert.equal((await quotaBalance(store, 'kit-champ')).used, 6000, 'a refusal draws nothing');
});

test('over their own quota it goes to the lowest manager who can sign in and may give it; Dev cannot sign in, so Lee\'s goes to the head', async () => {
  const a = await ask('Q2', 'kit-champ', 20000);
  assert.deepEqual([a.body.state, a.body.approver.id, a.body.approver.level], ['pending', 'chitra-mgr', 2]);
  assert.equal(a.body.due_at, new Date(T0 + 24 * 3600_000).toISOString());
  ids.Q2 = a.body.id;
  const b = await ask('Q3', 'kit-champ', 50000);
  assert.equal(b.body.approver.id, 'bala-head', 'Chitra\'s 25,000 is not enough, so the head');
  ids.Q3 = b.body.id;
  const c = await ask('Q4', 'lee-champ', 20000);
  assert.equal(c.body.approver.id, 'bala-head', 'Dev Mgr has no sign-in');
  ids.Q4 = c.body.id;
  assert.match(String((await ask('Q2', 'kit-champ', 1000)).body.error), /already waiting/);
});

test('who sees which requests: the master all, a manager their team\'s, a viewer none; a request is made by a script only', async () => {
  const asMgr = await asPerson(chitraPerson);
  const mine = await asMgr('/api/discount/requests');
  assert.equal(mine.status, 200);
  assert.deepEqual((mine.body.requests as { quote: string }[]).map((r) => r.quote).sort(), ['Q1', 'Q2', 'Q3', 'Q9', 'Q9', 'Q9'].sort());
  assert.ok(!('quote_snap' in mine.body.requests[0]) && !('lines' in mine.body.requests[0]), 'the quote as priced, with its costs, is never sent');
  assert.equal((await asMgr(`/api/discount/requests/${ids.Q4}`)).status, 403, 'Lee is not on Chitra\'s team');
  assert.equal((await asMgr(`/api/discount/requests/${ids.Q2}`)).status, 200);
  assert.equal((await asMgr('/api/discount/requests?approver=me&state=pending')).body.requests.length, 1);
  assert.ok((await call('/api/discount/requests')).body.requests.length >= 7, 'the master sees everyone\'s');
  const v = await call('/api/admin/people', { name: 'Vera Viewer', role: 'viewer' });
  assert.equal((await (await asPerson(v.body.id))('/api/discount/requests')).status, 403);
  // asking is Homebook's, under the write token: a person signed in is refused
  assert.equal((await asMgr('/api/discount/requests', { quote: 'Q9', requester: 'kit-champ', lines: L, rs: 1000, reason_code: 'Other' })).status, 403);
});

test('decide: only who it is with (or above); a decline needs a reason; a counter is lower; an approval is a grant drawn from the approver\'s quota', async () => {
  const asMgr = await asPerson(chitraPerson), asHead = await asPerson(balaPerson);
  assert.match(String((await asMgr(`/api/discount/requests/${ids.Q3}/decide`, { action: 'approve' })).body.error), /with Bala Head, above you/);
  assert.match(String((await asHead(`/api/discount/requests/${ids.Q4}/decide`, { action: 'decline' })).body.error), /needs a reason/);
  assert.match(String((await asMgr(`/api/discount/requests/${ids.Q2}/decide`, { action: 'counter', amount: 25000 })).body.error), /lower than ₹20,000/);
  assert.match(String((await asMgr(`/api/discount/requests/${ids.Q2}/decide`, { action: 'nope' })).body.error), /approve, counter or decline/);
  // a script cannot decide, whatever name it gives
  assert.equal((await call(`/api/discount/requests/${ids.Q2}/decide`, { action: 'approve' })).status, 403);
  const counter = await asMgr(`/api/discount/requests/${ids.Q2}/decide`, { action: 'counter', amount: 12000 });
  assert.equal(counter.status, 200, counter.body.error);
  assert.deepEqual([counter.body.request.state, counter.body.request.decision, counter.body.request.decided_amount], ['granted', 'countered', 12000]);
  assert.equal(counter.body.grant.amount, 12000);
  assert.equal((await quotaBalance(store, 'chitra-mgr')).used, 12000, 'drawn from the approver\'s quota');
  assert.equal((await quotaBalance(store, 'kit-champ')).used, 6000, 'not from the champ\'s');
  const approved = await asHead(`/api/discount/requests/${ids.Q3}/decide`, { action: 'approve' });
  assert.equal(approved.body.grant.amount, 50000);
  assert.equal((await quotaBalance(store, 'bala-head')).used, 50000);
  const declined = await asHead(`/api/discount/requests/${ids.Q4}/decide`, { action: 'decline', decline_reason: 'the margin on this one is thin' });
  assert.deepEqual([declined.body.request.state, declined.body.request.decline_reason], ['declined', 'the margin on this one is thin']);
  assert.equal((await grantsFor(store, { request: ids.Q4 })).length, 0);
  assert.match(String((await asHead(`/api/discount/requests/${ids.Q4}/decide`, { action: 'approve' })).body.error), /is declined/);
  assert.deepEqual((await eventsOf(store, ids.Q2)).map((e) => e.kind), ['asked', 'routed', 'countered', 'granted']);
  assert.equal((await store.changes({ action: 'discount.decide' })).length, 3, 'in Activity too');
});

test('two approvals at once: one stands, the quota is drawn once', async () => {
  const kit = await askRequest(store, { quote: 'Q10', requester: 'kit-champ', lines: L, rs: 10000, reason_code: 'Other' }, who);
  assert.equal(kit.approver?.id, 'chitra-mgr');
  const chitra = await member('chitra-mgr'), before = (await quotaBalance(store, 'chitra-mgr')).used;
  const both = await Promise.allSettled([decideRequest(store, kit.id, chitra, { action: 'approve' }, { by: 'a' }), decideRequest(store, kit.id, chitra, { action: 'approve' }, { by: 'b' })]);
  assert.equal(both.filter((x) => x.status === 'fulfilled').length, 1);
  assert.equal((await quotaBalance(store, 'chitra-mgr')).used, before + 10000);
  assert.equal((await grantsFor(store, { request: kit.id })).length, 1);
});

test('a decision is limited by what the approver may give alone on that quote, at the time of the decision', async () => {
  const k = await askRequest(store, { quote: 'Q5', requester: 'kit-champ', lines: L, rs: 15000, reason_code: 'Other' }, who);
  assert.equal(k.approver?.id, 'chitra-mgr');
  const chitra = await member('chitra-mgr');
  await useQuota(store, 'chitra-mgr', 23000, { ref: 'drained for the test', who: 'test' });
  assert.equal((await quotaBalance(store, 'chitra-mgr')).left, 5000);
  await assert.rejects(() => decideRequest(store, k.id, chitra, { action: 'approve' }, { by: 'a' }), /more than you may give on this quote \(₹5,000, set by your quota left\)/);
  assert.equal((await requestOf(store, k.id)).state, 'pending', 'nothing was drawn or granted');
  assert.equal((await quotaBalance(store, 'chitra-mgr')).left, 5000);
  const c = await decideRequest(store, k.id, chitra, { action: 'counter', amount: 5000 }, { by: 'a' });
  assert.equal(c.grant?.amount, 5000);
  assert.equal((await quotaBalance(store, 'chitra-mgr')).left, 0);
});

test('with direct_first the direct manager gets it and may pass it up; only who has it passes it up; none above can sign in: refused', async () => {
  await publishRules({ ...FLOW, routing: 'direct_first' });
  const k = await ask('Q6', 'kit-champ', 50000);
  assert.deepEqual([k.body.approver.id, k.body.needs_pass_up], ['chitra-mgr', true], 'Chitra first, though she cannot cover it');
  const head = await member('bala-head'), chitra = await member('chitra-mgr');
  await assert.rejects(() => escalateRequest(store, k.body.id, { by: 'Bala', member: head }), /only who it is with/);
  const up = await escalateRequest(store, k.body.id, { by: 'Chitra', member: chitra });
  assert.deepEqual([up.approver, up.escalations, up.flagged], ['bala-head', 1, false]);
  await assert.rejects(() => escalateRequest(store, k.body.id, { by: 'Bala', member: head }), /no one above can sign in/);
  assert.deepEqual((await eventsOf(store, k.body.id)).map((e) => e.kind), ['asked', 'routed', 'escalated']);
  ids.Q6 = k.body.id;
});

test('a request not decided in time goes up a level and is flagged; at the top it stays and is flagged', async () => {
  // top Chitra up so that she covers ₹10,000 again: a recorded transfer from the head's pool
  await transferQuota(store, { from: 'bala-head', to: 'chitra-mgr', amount: 20000 }, { by: 'a person (test)', reason: 'a busy week' });
  const k = await ask('Q7', 'kit-champ', 10000);
  assert.deepEqual([k.body.state, k.body.approver.id], ['pending', 'chitra-mgr']);
  t = T0 + 20 * 3600_000;
  assert.deepEqual(await runSla(store), { escalated: [], flagged: [] }, 'not due yet');
  t = T0 + 26 * 3600_000;
  const r = await runSla(store);
  assert.ok(r.escalated.includes(k.body.id), 'Q7 went up to the head');
  const q7 = await requestOf(store, k.body.id);
  assert.deepEqual([q7.approver, q7.flagged, q7.escalations], ['bala-head', true, 1]);
  assert.ok(r.flagged.includes(ids.Q6), 'Q6 was with the head, the top who signs in: flagged, kept');
  const q6 = await requestOf(store, ids.Q6);
  assert.deepEqual([q6.approver, q6.flagged], ['bala-head', true]);
  assert.ok((await eventsOf(store, ids.Q6)).some((e) => e.kind === 'late'));
  assert.ok(Date.parse(q6.due_at!) > t, 'its time starts again');
  assert.deepEqual(await runSla(store), { escalated: [], flagged: [] });
  // the requester takes one back
  assert.equal((await call(`/api/discount/requests/${ids.Q6}/cancel`, {})).body.request.state, 'cancelled');
  assert.match(String((await call(`/api/discount/requests/${ids.Q6}/cancel`, {})).body.error), /is cancelled/);
});

test('a grant that changes by more than the tolerance is checked again; the master ends a grant and the quota goes back', async () => {
  const g = (await grantsFor(store, { quote: 'Q1' }))[0];
  const near = await checkGrant(store, g.id, V * 1.03);
  assert.deepEqual([near.holds, near.check_again], [true, false]);
  const far = await checkGrant(store, g.id, V * 1.2);
  assert.deepEqual([far.holds, far.check_again, far.moved_pct], [false, true, 20]);
  const k = await ask('Q8', 'kit-champ', 3000);
  assert.equal(k.body.auto, true);
  const used = (await quotaBalance(store, 'kit-champ')).used;
  const asMgr = await asPerson(chitraPerson);
  assert.equal((await asMgr(`/api/discount/grants/${k.body.grant.id}/void`, { reason: 'x' })).status, 403, 'a manager does not end a grant');
  await assert.rejects(() => voidGrant(store, k.body.grant.id, { by: 'a person (test)' }), /say why/);
  const v = await call(`/api/discount/grants/${k.body.grant.id}/void`, { reason: 'the quote fell through' });
  assert.equal(v.body.grant.state, 'void');
  assert.equal((await quotaBalance(store, 'kit-champ')).used, used - 3000);
  assert.match(String((await call(`/api/discount/grants/${k.body.grant.id}/void`, { reason: 'again' })).body.error), /is void/);
});

test('a grant not used before it expires ends and gives its quota back to the period it was drawn from', async () => {
  const before = { kit: (await quotaBalance(store, 'kit-champ')).used, chitra: (await quotaBalance(store, 'chitra-mgr')).used };
  t = T0 + 8 * 86400_000;
  const done = await expireGrants(store);
  const gone = (await grantsFor(store, { state: ['expired'] }));
  assert.equal(gone.length, done.length);
  assert.ok(gone.some((g) => g.quote === 'Q1'));
  assert.equal((await quotaBalance(store, 'kit-champ')).used, before.kit - 6000, 'Q1\'s auto grant gave the champ\'s own quota back');
  assert.ok((await quotaBalance(store, 'chitra-mgr')).used < before.chitra);
  assert.deepEqual(await expireGrants(store), [], 'once');
  assert.ok((await eventsOf(store, ids.Q1)).some((e) => e.kind === 'expired'));
  assert.equal((await checkGrant(store, gone[0].id, V)).holds, false);
});

test('the ledger is complete and the master can read it', async () => {
  const l = await call('/api/discount/ledger');
  assert.equal(l.status, 200);
  const kinds = new Set((l.body.events as { kind: string }[]).map((e) => e.kind));
  for (const k of ['asked', 'routed', 'refused', 'granted', 'countered', 'approved', 'declined', 'escalated', 'late', 'cancelled', 'void', 'expired']) assert.ok(kinds.has(k), `${k} is in the ledger`);
  const one = await call(`/api/discount/requests/${ids.Q2}`);
  assert.equal(one.body.grants.length, 1);
});
