// Roles and people (5 Nov 2026), offline: the server over a store in memory with v1's fixture items. A person signs in
// on the screens and acts under their role; a viewer is sent no costs and changes nothing; a creator's master change
// waits for an approver; four eyes hold; a role held to some categories stays in them; nobody can lock everyone out;
// an agent never holds a person's capability; role and person changes are undone like any change.
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import { after, before, test } from 'node:test';
import { MARKET_RATES, type VersionFull } from '@v2/geometry';
import type { ItemRef, Vocab } from '@v2/engine';
import { Store, seedFromCard, seedMasters, master } from '@v2/store';
import { createServer } from '../src/server.ts';

const fx = JSON.parse(fs.readFileSync(new URL('../../engine/fixtures/v1-items.json', import.meta.url), 'utf8')) as { items: Record<string, ItemRef>; vocab: Vocab };
const items = Object.values(fx.items).map((it) => ({ ...it, sku_id: (it.version as VersionFull).sku_id, version_id: (it.version as VersionFull).id, live: true }));
const B2S = items.find((x) => x.code === 'B2S')!;
const TOKEN = 'test-token';
const SCREENS = `v2s=${crypto.createHash('sha256').update(`${TOKEN}:screens`).digest('hex')}`;

let store: Store, app: ReturnType<typeof createServer>, url = '';
type Res = { status: number; body: Record<string, unknown> & { error?: string } };
const call = async (p: string, o: { cookie?: string; body?: unknown; token?: boolean } = {}): Promise<Res & { setCookie: string | null }> => {
  const r = await fetch(url + p, {
    method: o.body === undefined ? 'GET' : 'POST',
    headers: { 'content-type': 'application/json', ...(o.token ? { authorization: `Bearer ${TOKEN}` } : { cookie: [SCREENS, o.cookie].filter(Boolean).join('; ') }) },
    body: o.body === undefined ? undefined : JSON.stringify(o.body),
  });
  return { status: r.status, body: await r.json() as Res['body'], setCookie: r.headers.get('set-cookie') };
};
/** sign in as a person: the cookie their session is */
const signIn = async (id: string, passcode?: string) => {
  const r = await call('/api/session', { body: { id, passcode } });
  assert.equal(r.status, 200, r.body.error);
  return r.setCookie!.split(';')[0];
};
const as = (cookie: string) => ({
  get: (p: string) => call(p, { cookie }),
  post: (p: string, body: unknown) => call(p, { cookie, body }),
});

before(async () => {
  store = await Store.open();
  assert.ok((await seedFromCard(store, { card: MARKET_RATES, vocab: fx.vocab, items, id: 'pv-market', reason: 'x', source: 'fixture' }, { by: 'test' })).published);
  await seedMasters(store, [{ kind: 'finish', code: 'laminate', data: { name: 'Laminate' }, state: 'live', source: 'fixture' }], { by: 'test' });
  app = createServer({ store, token: TOKEN });
  url = `http://127.0.0.1:${await app.listen()}`;
});
after(async () => { await app.close(); await store.close(); });

let pd = '', asha = '', ravi = '', vee = '';

test('a store starts with the built-in roles, PD as Admin and the agents; nothing is read before signing in', async () => {
  const me = await call('/api/me');
  assert.equal(me.body.me, null);
  assert.deepEqual((me.body.people as { name: string; role: string }[]).map((p) => [p.name, p.role]), [['PD', 'Admin']], 'agents never sign in');
  assert.equal((await call('/api/items')).status, 401);
  assert.equal((await call('/api/items', { cookie: 'v2p=pd.0.' + '0'.repeat(64) })).status, 401, 'a forged sign-in is no sign-in');
  pd = await signIn('pd');
  const r = await as(pd).get('/api/admin/access');
  // the teams' roles (PD, 8 Nov 2026) after the first six
  assert.deepEqual((r.body.roles as { key: string }[]).map((x) => x.key), ['admin', 'approver', 'core-design', 'creator', 'viewer', 'agent', 'bu-head', 'category', 'd2m', 'pricing', 'procurement', 'sales-manager', 'svp-business']);
  // and the discount ladder's three manager roles (10 Nov 2026); there is no role for a Sales Champ, who never signs in
  assert.deepEqual((r.body.people as { name: string }[]).filter((p) => p.name.startsWith('agent:')).length, 7, 'the five agents, the Offers conversation and Create');
  assert.ok((await as(pd).get('/api/me')).body.me && ((await as(pd).get('/api/me')).body.me as { caps: string[] }).caps.includes('roles.manage'));
});

test('an admin adds people; each signs in and acts under their role, whatever name a request says', async () => {
  for (const [name, roleKey] of [['Asha (test)', 'creator'], ['Ravi (test)', 'approver'], ['Vee (test)', 'viewer']]) {
    const r = await as(pd).post('/api/admin/people', { name, role: roleKey });
    assert.equal(r.status, 200, r.body.error);
  }
  [asha, ravi, vee] = [await signIn('asha-test'), await signIn('ravi-test'), await signIn('vee-test')];
  // a viewer's write is refused, even saying it is PD
  const w = await as(vee).post('/api/masters', { kind: 'finish', code: 'veneer', data: { name: 'Veneer' }, source: 'x', by: 'PD' });
  assert.equal(w.status, 403);
  assert.match(w.body.error!, /Vee \(test\) \(Viewer\) may not add a master/);
});

test('a viewer sees the catalogue and its prices, never a cost, a margin or a markup', async () => {
  const list = await as(vee).get('/api/items');
  const row = (list.body.rows as Record<string, unknown>[]).find((x) => x.code === 'B2S')!;
  assert.ok(Number(row.price) > 0);
  assert.equal(row.cost, undefined); assert.equal(row.margin_pct, undefined);
  const one = await as(vee).get(`/api/items/${B2S.sku_id}`);
  const price = one.body.price as { price: number; lines: Record<string, unknown>[] };
  assert.ok(price.price > 0 && price.lines.length);
  assert.ok(price.lines.every((l) => l.cost === undefined && l.rate === undefined && l.markup === undefined));
  assert.equal(JSON.stringify(one.body).includes('"cost"'), false);
  for (const p of ['/api/costs', '/api/policy', '/api/activity', '/api/agents', `/api/items/${B2S.sku_id}/factory.json`, `/api/items/${B2S.sku_id}/factory.homag.zip`, '/api/admin/access']) assert.equal((await as(vee).get(p)).status, 403, p);
  // the machine programs go to a role that sees factory outputs (a script with the token), zipped
  for (const m of ['homag', 'biesse']) {
    const z = await fetch(`${url}/api/items/${B2S.sku_id}/factory.${m}.zip`, { headers: { authorization: `Bearer ${TOKEN}` } });
    assert.equal(z.status, 200, m);
    assert.equal(z.headers.get('content-type'), 'application/zip');
    assert.ok((await z.text()).includes(m === 'homag' ? '-A.mpr' : '-A.cix'), m);
  }
  // a creator sees costs
  const c = await as(asha).get('/api/items');
  assert.ok(Number((c.body.rows as Record<string, unknown>[]).find((x) => x.code === 'B2S')!.cost) > 0);
});

test("a creator's new finish waits for an approver; the approver can't pass their own; the change keeps its maker", async () => {
  const r = await as(asha).post('/api/masters', { kind: 'finish', code: 'veneer', data: { name: 'Veneer' }, source: 'a vendor sheet', reason: 'new range' });
  assert.equal(r.status, 202, r.body.error);
  assert.equal(await master(store, 'finish', 'veneer'), null, 'nothing changes until it is approved');
  const ap = await as(ravi).get('/api/approvals');
  const req = (ap.body.masters as { id: number; may_decide: boolean; yours: boolean }[])[0];
  assert.ok(req.may_decide && !req.yours);
  assert.equal((await as(asha).post(`/api/masters/requests/${req.id}/approve`, {})).status, 403, 'a creator does not approve');
  const ok = await as(ravi).post(`/api/masters/requests/${req.id}/approve`, {});
  assert.equal(ok.status, 200, ok.body.error);
  const m = await master(store, 'finish', 'veneer');
  assert.equal(m?.data.name, 'Veneer');
  const log = await store.changes({ limit: 5 });
  assert.equal(log.find((c) => c.action === 'master.add')?.who, 'Asha (test)');
  assert.equal(log.find((c) => c.action === 'master.approve')?.who, 'Ravi (test)');
  // the admin approves their own work: their change lands at once
  assert.equal((await as(pd).post('/api/masters', { kind: 'finish', code: 'glass', data: { name: 'Glass' }, source: 'x' })).status, 200);
});

test('four eyes: whoever made a change to the prices does not publish it unless their role approves its own', async () => {
  const ro = await as(pd).post('/api/admin/roles', { name: 'Price owner (test)', caps: ['see.costs', 'prices.edit', 'prices.publish', 'checks.run'] });
  assert.equal(ro.status, 200, ro.body.error);
  await as(pd).post('/api/admin/people', { name: 'Omi (test)', role: 'price-owner-test' });
  const omi = await signIn('omi-test');
  const key = (await store.costRows('pv-market'))[0];
  const set = await as(omi).post('/api/costs', { key: key.key, city: key.city, value: key.value + 1, source: 'a test' });
  assert.equal(set.status, 200, set.body.error);
  const v = String(set.body.version);
  await as(omi).post(`/api/versions/${v}/check`, {});
  const pub = await as(omi).post(`/api/versions/${v}/publish`, { reason: 'mine' });
  assert.equal(pub.status, 403);
  assert.match(pub.body.error!, /someone else publishes it/);
  assert.equal((await as(asha).post(`/api/versions/${v}/publish`, { reason: 'x' })).status, 403, 'a creator does not publish prices');
  assert.equal((await as(pd).post(`/api/versions/${v}/drop`, { reason: 'test over' })).status, 200);
});

test('a role held to some categories works on those items only; an item is approved by someone other than its maker', async () => {
  const ro = await as(pd).post('/api/admin/roles', { name: 'Wall panels (test)', caps: ['items.draft', 'items.approve', 'checks.run'], scope: ['site-work'] });
  assert.equal(ro.status, 200, ro.body.error);
  await as(pd).post('/api/admin/people', { name: 'Wally (test)', role: 'wall-panels-test' });
  const wally = await signIn('wally-test');
  const v = structuredClone(B2S.version) as VersionFull;
  v.sku_id = 'sku-B2SY'; v.id = 'ver-B2SY';
  (v.geometry as { module: { code: string } }).module.code = 'B2SY';
  const item = { sku_id: v.sku_id, version_id: v.id, code: 'B2SY', name: 'Base 2 shutter, scope test', category_code: B2S.category_code, version: v };
  const out = await as(wally).post('/api/items', { item, from: 'B2S', reason: 'outside my categories' });
  assert.equal(out.status, 403);
  assert.match(out.body.error!, /works on site-work only/);
  const p = await as(asha).post('/api/items', { item, from: 'B2S', reason: 'a test family' });
  assert.equal(p.status, 201, p.body.error);
  const id = Number(p.body.proposal);
  assert.equal((await as(asha).post(`/api/proposals/${id}/check`, {})).status, 200);
  assert.equal((await as(wally).post(`/api/proposals/${id}/approve`, {})).status, 403, 'a kitchen item is out of a wall-panel role');
  assert.equal((await as(asha).post(`/api/proposals/${id}/approve`, {})).status, 403, 'a creator does not approve');
  // a new module is checked in by the core design team first (PD, 7 Nov 2026)
  assert.equal((await as(ravi).post(`/api/proposals/${id}/approve`, {})).status, 400, 'not before its check-in');
  assert.equal((await as(pd).post(`/api/proposals/${id}/checkin`, {})).status, 200);
  assert.equal((await as(ravi).post(`/api/proposals/${id}/approve`, {})).status, 200);
  assert.equal((await as(ravi).post(`/api/proposals/${id}/refuse`, { why: 'test over' })).status, 200);
});

test("nobody locks everyone out, nobody gives more than they hold, and an agent never holds a person's capability", async () => {
  assert.match((await as(pd).post('/api/admin/people', { id: 'pd', role: 'viewer' })).body.error!, /nobody able to manage people and roles/);
  assert.match((await as(pd).post('/api/admin/people', { id: 'pd', state: 'off' })).body.error!, /switch yourself off/);
  assert.match((await as(pd).post('/api/admin/roles', { key: 'admin', name: 'Admin', caps: ['see.costs'] })).body.error!, /every capability/);
  assert.match((await as(pd).post('/api/admin/roles', { key: 'agent', name: 'Agent', caps: ['items.draft', 'items.approve'] })).body.error!, /an agent never holds approve or refuse items/);
  await as(pd).post('/api/admin/roles', { name: 'People desk (test)', caps: ['people.manage'] });
  await as(pd).post('/api/admin/people', { name: 'Desk (test)', role: 'people-desk-test' });
  const desk = await signIn('desk-test');
  const up = await as(desk).post('/api/admin/people', { name: 'Someone (test)', role: 'admin' });
  assert.equal(up.status, 403);
  assert.match(up.body.error!, /does more than your role/);
  assert.equal((await as(desk).post('/api/admin/people', { name: 'Someone (test)', role: 'people-desk-test' })).status, 200);
  assert.equal((await as(desk).post('/api/admin/roles', { name: 'Mine', caps: [] })).status, 403);
});

test('a passcode: set by its person, needed to sign in, and setting it ends their other sessions', async () => {
  assert.equal((await as(vee).post('/api/me/passcode', { passcode: '4321-test' })).status, 200);
  assert.equal((await as(vee).get('/api/items')).status, 401, 'the old session ended');
  assert.equal((await call('/api/session', { body: { id: 'vee-test' } })).status, 403);
  assert.equal((await call('/api/session', { body: { id: 'vee-test', passcode: 'wrong' } })).status, 403);
  vee = await signIn('vee-test', '4321-test');
  assert.equal((await as(vee).get('/api/items')).status, 200);
  const st = (await store.db.query<{ passcode: string }>(`select passcode from person where id = 'vee-test'`)).rows[0].passcode;
  assert.ok(!st.includes('4321'), 'kept as a hash');
  assert.equal(JSON.stringify(await store.changes({ action: 'person.passcode' })).includes('4321'), false, 'never logged');
  // an admin clears it
  assert.equal((await as(pd).post('/api/admin/people/passcode', { id: 'vee-test' })).status, 200);
  vee = await signIn('vee-test');
});

test('a change to a role or a person is undone like any change; undoing it is an admin\'s', async () => {
  const before = (await as(pd).get('/api/admin/access')).body.roles as { key: string; caps: string[] }[];
  const viewerCaps = before.find((r) => r.key === 'viewer')!.caps;
  const set = await as(pd).post('/api/admin/roles', { key: 'viewer', name: 'Viewer', caps: ['see.activity'] });
  assert.equal(set.status, 200, set.body.error);
  assert.equal((await as(vee).get('/api/activity')).status, 200, 'the viewer sees Activity now');
  const change = Number(set.body.change);
  assert.equal((await as(asha).post(`/api/changes/${change}/undo`, {})).status, 403);
  const un = await as(pd).post(`/api/changes/${change}/undo`, {});
  assert.equal(un.status, 200, un.body.error);
  assert.deepEqual(((await as(pd).get('/api/admin/access')).body.roles as { key: string; caps: string[] }[]).find((r) => r.key === 'viewer')!.caps, viewerCaps);
  assert.equal((await as(vee).get('/api/activity')).status, 403);
  // a person added, undone: switched off, so their sign-in ends
  const add = (await store.changes({ action: 'person.add' })).find((c) => c.subject === 'person someone-test')!;
  const un2 = await as(pd).post(`/api/changes/${add.id}/undo`, {});
  assert.equal(un2.status, 200, un2.body.error);
  assert.equal((await call('/api/session', { body: { id: 'someone-test' } })).status, 403);
});

test('a script with the write token still acts under the name it gives; an agent\'s name gets the Agent role', async () => {
  const r = await call('/api/masters', { token: true, body: { by: 'a script (test)', kind: 'finish', code: 'acrylic', data: { name: 'Acrylic' }, source: 'x' } });
  assert.equal(r.status, 200, r.body.error);
  const ag = await call('/api/proposals/1/approve', { token: true, body: { by: 'agent:engineer' } });
  assert.equal(ag.status, 403);
  assert.match(ag.body.error!, /agent:engineer \(Agent\) may not approve an item/);
});
