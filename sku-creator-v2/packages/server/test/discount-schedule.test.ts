// The standard discount schedule (discount system step 2, 10 Nov 2026), offline: a store in memory. The schedule is a row
// of the price version's `discount` layer set in New by the master; New's check stops a band past what its class can give
// before its margin floor; a sample quote gets the schedule's discount, lowered where a line's headroom is smaller; the
// headroom behind a cap is shown only to who sees costs.
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import { after, before, test } from 'node:test';
import { MARKET_RATES, type VersionFull } from '@v2/geometry';
import type { ItemRef, Vocab } from '@v2/engine';
import { Store, seedFromCard } from '@v2/store';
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

before(async () => {
  store = await Store.open();
  assert.ok((await seedFromCard(store, { card: MARKET_RATES, vocab: fx.vocab, items, id: 'pv-market', reason: 'x', source: 'fixture' }, { by: 'test' })).published);
  app = createServer({ store, token: TOKEN, model: () => null });
  url = `http://127.0.0.1:${await app.listen()}`;
});
after(async () => { await app.close(); await store.close(); });

test('a version has no schedule until one is set; the offer\'s own bands are offered as the start', async () => {
  const r = await call('/api/discount/schedule');
  assert.equal(r.status, 200, r.body.error);
  assert.equal(r.body.schedule, null);
  // the offer's own bands, as the price version holds them (its figures are not in this public copy)
  const offer = (await store.version(await store.latestId())).policy.order?.offer, least = ((await store.version(await store.latestId())).policy.classes.modular as { discount: { min: number } }).discount.min;
  if (offer) assert.deepEqual(r.body.from_offer.bands.modular, [{ from: 0, pct: +(least * offer.below).toFixed(4) }, { from: offer.min_order, pct: +least.toFixed(4) }]);
  assert.ok((r.body.classes as string[]).includes('modular'));
  // with no schedule a quote has no standard discount
  const sim = await call('/api/discount/simulate', { lines: [{ class: 'modular', mrp: 450000 }] });
  assert.equal(sim.status, 200, sim.body.error);
  assert.equal(sim.body.overall, 0);
  assert.equal(sim.body.scheduled, false);
});

test('a band past what its class can give stops New\'s publish; a band for a class the version lacks is refused at once', async () => {
  // made-up bands in this public copy
  const bad = { bands: { modular: [{ from: 0, pct: 0.1 }, { from: 300000, pct: 0.59 }] } };
  const r = await call('/api/discount/schedule', { schedule: bad });
  assert.equal(r.status, 200, r.body.error);
  const v = String(r.body.version);
  assert.match(r.body.problems[0].why, /59% is past the [\d.]+%/);
  const ck = await call(`/api/versions/${v}/check`, {});
  assert.equal(ck.status, 200, ck.body.error);
  assert.equal(ck.body.ok, false);
  assert.equal(ck.body.discount.problems.length, 1);
  assert.equal((await call(`/api/versions/${v}/publish`, { reason: 'x' })).status, 400);
  assert.equal((await call('/api/discount/schedule', { schedule: { bands: { flooring: [{ from: 0, pct: 0.1 }] } } })).status, 400);
  // fixed in the same New: it checks and publishes
  const good = await call('/api/discount/schedule', { schedule: { bands: { modular: [{ from: 0, pct: 0.1 }, { from: 300000, pct: 0.2 }, { from: 1000000, pct: 0.3 }], '*': [{ from: 0, pct: 0.03 }, { from: 300000, pct: 0.06 }] }, decided: 'a test' } });
  assert.equal(good.status, 200, good.body.error);
  assert.deepEqual(good.body.problems, []);
  const ck2 = await call(`/api/versions/${v}/check`, {});
  assert.ok(ck2.body.ok, JSON.stringify(ck2.body.discount));
  assert.equal(ck2.body.discount.problems.length, 0);
  assert.deepEqual(ck2.body.discount.classes.map((c: { class: string; top_pct: number; headroom_pct: number }) => [c.class, c.top_pct, c.headroom_pct]), [['modular', 30, ck2.body.discount.classes[0].headroom_pct]]);
  assert.ok(ck2.body.discount.capped_items.of >= 1, 'the fixture\'s items were counted');
  const pub = await call(`/api/versions/${v}/publish`, { reason: 'a test' });
  assert.equal(pub.status, 200, pub.body.error);
  const now = await call('/api/discount/schedule');
  assert.equal(now.body.schedule.bands.modular.length, 3);
  assert.equal(now.body.latest.bands.modular.length, 3);
  assert.equal((await store.changes({ action: 'policy.set' })).filter((c) => c.subject === 'discount schedule').length, 2, 'each set is a change of its own in Activity (the refused one is none)');
});

test('a sample quote gets the band for its value; priced items are costed, so a line can be capped at its own headroom', async () => {
  const under = await call('/api/discount/simulate', { lines: [{ class: 'modular', mrp: 250000 }] });
  assert.equal(under.body.overall, 0.1);
  const over = await call('/api/discount/simulate', { lines: [{ class: 'modular', mrp: 200000 }, { class: 'modular', mrp: 150000 }] });
  assert.equal(over.body.overall, 0.2, '₹3.5L of MRP earns the ₹3L band on both lines');
  assert.equal(over.body.off, 70000);
  const kit = await call('/api/discount/simulate', { lines: [{ code: 'B2S', qty: 40 }] });
  assert.equal(kit.status, 200, kit.body.error);
  assert.equal(kit.body.lines[0].class, 'modular');
  assert.equal(typeof kit.body.lines[0].headroom, 'number', 'a costed line has a headroom');
  assert.ok(kit.body.lines[0].applied <= kit.body.lines[0].scheduled);
  assert.match(String((await call('/api/discount/simulate', { lines: [{ code: 'NOPE' }] })).body.error), /nothing could be priced/);
  assert.equal((await call('/api/discount/simulate', { lines: [] })).status, 400);
});

test('a manager may read and try the schedule but not change it, and is never sent the headroom behind a cap', async () => {
  const p = await call('/api/admin/people', { name: 'Chitra Reader (test)', role: 'sales-manager' });
  assert.equal(p.status, 200, p.body.error);
  const asMgr = await asPerson(p.body.id);
  const s = await asMgr('/api/discount/schedule');
  assert.equal(s.status, 200);
  assert.equal(s.body.may_edit, false);
  assert.equal((await asMgr('/api/discount/schedule', { schedule: { bands: { modular: [{ from: 0, pct: 0.1 }] } } })).status, 403);
  const sim = await asMgr('/api/discount/simulate', { lines: [{ code: 'B2S', qty: 40 }] });
  assert.equal(sim.status, 200);
  assert.ok(!('headroom' in sim.body.lines[0]), 'no headroom, which is a cost in other words');
  assert.ok(sim.body.lines[0].applied >= 0);
  // a viewer reads nothing of it
  const v = await call('/api/admin/people', { name: 'Vera Viewer (test)', role: 'viewer' });
  const asViewer = await asPerson(v.body.id);
  assert.equal((await asViewer('/api/discount/schedule')).status, 403);
});
