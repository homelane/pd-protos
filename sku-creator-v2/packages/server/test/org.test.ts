// The sales organisation (discount system step 1, 10 Nov 2026), offline: a store in memory. A tree of levels with one
// SVP at the top; a Sales Champ is a record that never signs in (no role, never linked to a person, never a member of
// the sign-in list); a linked manager holds the level's role; each change is logged and undone from Activity.
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import { after, before, test } from 'node:test';
import { MARKET_RATES, type VersionFull } from '@v2/geometry';
import type { ItemRef, Vocab } from '@v2/engine';
import { Store, orgCheck, orgMembers, people, seedFromCard } from '@v2/store';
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

before(async () => {
  store = await Store.open();
  assert.ok((await seedFromCard(store, { card: MARKET_RATES, vocab: fx.vocab, items, id: 'pv-market', reason: 'x', source: 'fixture' }, { by: 'test' })).published);
  app = createServer({ store, token: TOKEN, model: () => null });
  url = `http://127.0.0.1:${await app.listen()}`;
});
after(async () => { await app.close(); await store.close(); });

test('there is a role for each manager level and none for a Sales Champ, and no role can be made for one', async () => {
  const r = await call('/api/admin/access');
  const keys = (r.body.roles as { key: string }[]).map((x) => x.key);
  for (const k of ['sales-manager', 'bu-head', 'svp-business']) assert.ok(keys.includes(k), k);
  assert.ok(!keys.some((k) => /champ/.test(k)));
  const bad = await call('/api/admin/roles', { name: 'Sales Champ', caps: [] });
  assert.equal(bad.status, 400);
  assert.match(String(bad.body.error), /never signs in/);
});

test('a tree is built top down: the SVP, a unit head, a manager, a champ; each a level below their manager', async () => {
  const svp = await call('/api/admin/org', { name: 'Asha SVP (test)', level: 4 });
  assert.equal(svp.status, 200, svp.body.error);
  const head = await call('/api/admin/org', { name: 'Bala Head (test)', level: 3, reports_to: 'asha-svp-test' });
  assert.equal(head.status, 200, head.body.error);
  const mgr = await call('/api/admin/org', { name: 'Chitra Manager (test)', level: 2, reports_to: 'bala-head-test', scope: { cities: ['Bengaluru'] } });
  assert.equal(mgr.status, 200, mgr.body.error);
  const champ = await call('/api/admin/org', { name: 'Dev Champ (test)', level: 1, reports_to: 'chitra-manager-test', external_ref: 'EMP-1' });
  assert.equal(champ.status, 200, champ.body.error);
  assert.equal(champ.body.check.ok, true, JSON.stringify(champ.body.check.problems));
  assert.equal((await orgMembers(store)).length, 4);
});

test('a member reports to someone above their level, never themselves, and the SVP reports to no one', async () => {
  for (const [body, re] of [
    [{ name: 'Eka (test)', level: 2, reports_to: 'dev-champ-test' }, /above their level/],
    [{ name: 'Fay (test)', level: 2 }, /reports to someone/],
    [{ name: 'Gus (test)', level: 4, reports_to: 'asha-svp-test' }, /the top/],
    [{ name: 'Hal (test)', level: 2, reports_to: 'nobody' }, /no manager/],
    [{ name: 'Ira (test)', level: 7, reports_to: 'asha-svp-test' }, /level is 1/],
  ] as [Record<string, unknown>, RegExp][]) {
    const r = await call('/api/admin/org', body);
    assert.equal(r.status, 400, JSON.stringify(body));
    assert.match(String(r.body.error), re);
  }
});

test('a Sales Champ never signs in: not linked to a person, not on the sign-in list, and a person of that name is refused', async () => {
  const pr = await call('/api/admin/people', { name: 'Jo Signer (test)', role: 'viewer' });
  assert.equal(pr.status, 200, pr.body.error);
  const linked = await call('/api/admin/org', { name: 'Kit Champ (test)', level: 1, reports_to: 'chitra-manager-test', person_id: pr.body.id });
  assert.equal(linked.status, 400);
  assert.match(String(linked.body.error), /never signs in/);
  const sameName = await call('/api/admin/org', { name: 'Jo Signer (test)', level: 1, reports_to: 'chitra-manager-test' });
  assert.equal(sameName.status, 400);
  // the other way round: a person cannot be added under a champ's name
  const asPerson = await call('/api/admin/people', { name: 'Dev Champ (test)', role: 'viewer' });
  assert.equal(asPerson.status, 400);
  assert.match(String(asPerson.body.error), /Sales Champ/);
  assert.ok(!(await people(store)).some((p) => p.name === 'Dev Champ (test)'));
  // a champ has no cap: they approve nothing
  const cap = await call('/api/admin/org', { id: 'dev-champ-test', cap_pct: 5 });
  assert.equal(cap.status, 400);
});

test('a manager is linked to the person who signs in as them, and that person holds the level\'s role', async () => {
  const p = await call('/api/admin/people', { name: 'Chitra Signer (test)', role: 'sales-manager' });
  assert.equal(p.status, 200, p.body.error);
  const wrong = await call('/api/admin/org', { id: 'bala-head-test', person_id: p.body.id });
  assert.equal(wrong.status, 400);
  assert.match(String(wrong.body.error), /bu-head/);
  const ok = await call('/api/admin/org', { id: 'chitra-manager-test', person_id: p.body.id, cap_pct: 3, cap_rs: 25000 });
  assert.equal(ok.status, 200, ok.body.error);
  const again = await call('/api/admin/org', { name: 'Someone Else (test)', level: 2, reports_to: 'bala-head-test', person_id: p.body.id });
  assert.equal(again.status, 400);
  assert.match(String(again.body.error), /already linked/);
  // a cap is a percent from 0 to 100 and a rupee amount of 0 or more
  assert.equal((await call('/api/admin/org', { id: 'chitra-manager-test', cap_pct: 120 })).status, 400);
  assert.equal((await call('/api/admin/org', { id: 'chitra-manager-test', cap_rs: -1 })).status, 400);
});

test('a manager with reports cannot be switched off or moved below them; the check finds a tree with two tops', async () => {
  const off = await call('/api/admin/org', { id: 'chitra-manager-test', state: 'off' });
  assert.equal(off.status, 400);
  assert.match(String(off.body.error), /active report/);
  const lvl = await call('/api/admin/org', { id: 'chitra-manager-test', level: 1 });
  assert.equal(lvl.status, 400);
  const second = await call('/api/admin/org', { name: 'Lee Head (test)', level: 3, reports_to: 'asha-svp-test' });
  assert.equal(second.status, 200, second.body.error);
  // a unit head with no manager cannot be saved, but a tree that has lost its manager is found by the check
  await store.db.query(`update org_member set reports_to = null where id = 'lee-head-test'`);
  const ck = await orgCheck(store);
  assert.equal(ck.ok, false);
  assert.match(ck.problems[0].problem, /one top/);
  await store.db.query(`update org_member set reports_to = 'asha-svp-test' where id = 'lee-head-test'`);
  assert.equal((await orgCheck(store)).ok, true);
});

test('each change is logged and undone from Activity', async () => {
  const before = (await orgMembers(store)).find((m) => m.id === 'chitra-manager-test')!;
  const r = await call('/api/admin/org', { id: 'chitra-manager-test', cap_pct: 4 });
  assert.equal(r.status, 200, r.body.error);
  const ch = (await store.changes({ action: 'org.set' }))[0];
  assert.equal((await call(`/api/changes/${ch.id}/undo`, {})).status, 200);
  assert.equal((await orgMembers(store)).find((m) => m.id === 'chitra-manager-test')!.cap_pct, before.cap_pct);
  // a member added is switched off by its undo
  const add = (await store.changes({ action: 'org.add' }))[0];
  assert.equal((await call(`/api/changes/${add.id}/undo`, {})).status, 200);
  assert.equal((await orgMembers(store)).find((m) => m.id === 'lee-head-test')!.state, 'off');
});

test('the org is read for people who manage people, and the sign-in list never holds a champ', async () => {
  const r = await call('/api/admin/org');
  assert.equal(r.status, 200);
  assert.deepEqual((r.body.levels as { level: number }[]).map((l) => l.level), [1, 2, 3, 4]);
  const champs = (r.body.members as { level: number; name: string }[]).filter((m) => m.level === 1).map((m) => m.name);
  assert.ok(champs.length);
  const names = (r.body.people as { name: string }[]).map((x) => x.name);
  for (const c of champs) assert.ok(!names.includes(c), c);
});

// who may set a manager's own cap (PD, 10 Nov 2026: "keep the manager cap as a variable ... the master to be able to edit")
const SCREENS = `v2s=${crypto.createHash('sha256').update(`${TOKEN}:screens`).digest('hex')}`;
const asPerson = async (id: string) => {
  const r = await fetch(url + '/api/session', { method: 'POST', headers: { 'content-type': 'application/json', cookie: SCREENS }, body: JSON.stringify({ id }) });
  assert.equal(r.status, 200);
  const cookie = r.headers.get('set-cookie')!.split(';')[0];
  return (p: string, body?: unknown) => fetch(url + p, { method: body === undefined ? 'GET' : 'POST', headers: { 'content-type': 'application/json', cookie: [SCREENS, cookie].join('; ') }, body: body === undefined ? undefined : JSON.stringify(body) }).then(async (x) => ({ status: x.status, body: await x.json() as Record<string, any> }));
};

test('the discount master edits a manager\'s cap but not the tree; the tree\'s owner edits the tree but not a cap; nobody edits their own cap', async () => {
  const roleRes = await call('/api/admin/roles', { name: 'Discount master (test)', caps: ['discount.manage'] });
  assert.equal(roleRes.status, 200, roleRes.body.error);
  const master = await call('/api/admin/people', { name: 'Mira Master (test)', role: 'discount-master-test' });
  assert.equal(master.status, 200, master.body.error);
  const treeRole = await call('/api/admin/roles', { name: 'Tree owner (test)', caps: ['people.manage'] });
  assert.equal(treeRole.status, 200, treeRole.body.error);
  const owner = await call('/api/admin/people', { name: 'Tess Tree (test)', role: 'tree-owner-test' });
  assert.equal(owner.status, 200, owner.body.error);
  const mgrPerson = await call('/api/admin/people', { name: 'Chitra Two (test)', role: 'sales-manager' });
  const link = await call('/api/admin/org', { name: 'Uma Manager (test)', level: 2, reports_to: 'bala-head-test', person_id: mgrPerson.body.id });
  assert.equal(link.status, 200, link.body.error);
  const asMaster = await asPerson(master.body.id), asOwner = await asPerson(owner.body.id), asMgr = await asPerson(mgrPerson.body.id);
  // the master sets a cap; the same call that moves the tree is refused
  assert.equal((await asMaster('/api/admin/org', { id: 'uma-manager-test', cap_pct: 2.5, cap_rs: 10000 })).status, 200);
  assert.equal((await orgMembers(store)).find((m) => m.id === 'uma-manager-test')!.cap_pct, 2.5);
  assert.equal((await asMaster('/api/admin/org', { id: 'uma-manager-test', reports_to: 'asha-svp-test' })).status, 403);
  assert.equal((await asMaster('/api/admin/org', { name: 'New (test)', level: 1, reports_to: 'uma-manager-test' })).status, 403);
  // the tree's owner moves people but cannot set a cap
  assert.equal((await asOwner('/api/admin/org', { id: 'uma-manager-test', cap_pct: 9 })).status, 403);
  assert.equal((await asOwner('/api/admin/org', { id: 'dev-champ-test', external_ref: 'EMP-9' })).status, 200);
  // a manager holding the master cannot change their own cap: give Uma the master role's power through a role of her own
  await call('/api/admin/roles', { name: 'Manager and master (test)', caps: ['discount.manage', 'discount.approve'] });
  await call('/api/admin/people', { id: mgrPerson.body.id, role: 'manager-and-master-test' });
  const self = await asMgr('/api/admin/org', { id: 'uma-manager-test', cap_pct: 50 });
  assert.equal(self.status, 403);
  assert.match(String(self.body.error), /your own cap/);
  assert.equal((await orgMembers(store)).find((m) => m.id === 'uma-manager-test')!.cap_pct, 2.5);
  // every manager has their own variable
  await asMaster('/api/admin/org', { id: 'chitra-manager-test', cap_pct: 4 });
  const caps = (await orgMembers(store)).filter((m) => m.level === 2).map((m) => m.cap_pct);
  assert.ok(new Set(caps).size >= 2, 'two managers, two caps');
});

test('the capability to approve a discount is the managers\' and no role for a champ holds it', async () => {
  const r = await call('/api/admin/access');
  const roles = r.body.roles as { key: string; caps: string[] }[];
  for (const k of ['sales-manager', 'bu-head', 'svp-business']) assert.ok(roles.find((x) => x.key === k)!.caps.includes('discount.approve'), k);
  assert.ok(!roles.some((x) => /champ/.test(x.key)));
  assert.ok(roles.find((x) => x.key === 'admin')!.caps.includes('discount.manage'));
});
