// Phase 2, offline: the store in memory with v1's three fixture items (B2S, a beaded panel with a cove, a wall light).
// A cost change makes a new price version with its difference, and no item is re-versioned; rows are never edited;
// only New changes; publish needs a passing check of New as it is; city and brand layers; locks on saved lines.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { after, before, test } from 'node:test';
import { MARKET_RATES, type VersionFull } from '@v2/geometry';
import { configure, rebuild, requote, priceOnSnapshot, type ItemRef, type LineSpec, type Vocab } from '@v2/engine';
import { Store, checkVersion, publishVersion, seedFromCard, snapshotOf } from '../src/index.ts';

const fx = JSON.parse(fs.readFileSync(new URL('../../engine/fixtures/v1-items.json', import.meta.url), 'utf8')) as { items: Record<string, ItemRef>; vocab: Vocab };
const items = Object.values(fx.items).map((it) => ({ ...it, sku_id: (it.version as VersionFull).sku_id, version_id: (it.version as VersionFull).id, live: true }));
const B2S = items.find((x) => x.code === 'B2S')!, LIGHT = items.find((x) => x.code === 'LGT-WALL-WIPRO-BW02001')!;
const who = { by: 'test' };
let store: Store;
let tick = 0;

before(async () => {
  store = await Store.open(undefined, { clock: () => new Date(Date.UTC(2026, 10, 4, 0, 0, tick++)).toISOString() });
  const r = await seedFromCard(store, { card: MARKET_RATES, vocab: fx.vocab, items, id: 'pv-market', reason: 'the market card', source: 'fixture' }, who);
  assert.ok(r.published, JSON.stringify(r.check.lost_price.concat(r.check.selling_differs as never[])));
});
// a store on Postgres is a database of its own, dropped when it closes
after(() => store.close());

test('seeded: the first version is Latest, every fixture item is live from it, with a snapshot', async () => {
  assert.equal(await store.latestId(), 'pv-market');
  assert.equal((await store.live()).length, 3);
  const rec = await store.record('pv-market');
  assert.match(rec.snapshot!, /^sha256:[0-9a-f]{64}$/);
  // the light's own costs are rows of the version, not only fields of the item
  assert.ok((await store.costRows('pv-market')).some((r) => r.key.startsWith(`item.${LIGHT.code}.`)));
});

test('rows are never edited, and only New changes', async () => {
  await assert.rejects(store.db.query(`update cost_rate set value = 1 where key = 'finishes.laminate'`), /never edited/);
  await assert.rejects(store.db.query(`delete from policy_row`), /never edited/);
  const any = (await store.costRows('pv-market'))[0];
  await assert.rejects(store.db.query(`delete from version_cost where version_id = 'pv-market' and rate_id = $1`, [any.id]), /only New changes/);
  await assert.rejects(store.setCost('pv-market', { key: 'finishes.laminate', value: 60, from: '2026-11', source: 'x' }, who), /only New changes/);
});

test('a laminate cost change makes a new version with its difference, and no item is re-versioned', async () => {
  const itemsBefore = await store.db.query(`select sku_id, version_id, hash from item order by 1, 2`);
  const pubsBefore = await store.db.query(`select * from publication order by 1`);
  await store.newFromLatest('pv-laminate', { ...who, reason: 'laminate up' });
  await assert.rejects(store.newFromLatest('pv-other', { ...who, reason: 'x' }), /already New/);
  await store.setCost('pv-laminate', { key: 'finishes.laminate', value: 60, from: '2026-11', source: 'a supplier quote' }, who);

  const c = await checkVersion(store, 'pv-laminate');
  assert.ok(c.ok);
  assert.deepEqual(c.rates_changed.map((r) => [r.key, r.before, r.after]), [['finishes.laminate', 50, 60]]);
  const b2s = c.moves.find((m) => m.code === 'B2S')!;
  assert.ok(b2s.after! > b2s.before!, 'B2S is laminate, so it costs more');
  assert.ok(!c.moves.some((m) => m.code === LIGHT.code), 'a bought light has no laminate');

  const p = await publishVersion(store, 'pv-laminate', { ...who, reason: 'laminate up' });
  assert.equal(await store.latestId(), 'pv-laminate');
  assert.equal((await store.record('pv-market')).state, 'old');
  assert.equal(p.snapshot.items[`${B2S.sku_id}|${B2S.version_id}`].code, 'B2S');
  assert.deepEqual((await store.db.query(`select sku_id, version_id, hash from item order by 1, 2`)).rows, itemsBefore.rows);
  assert.deepEqual((await store.db.query(`select * from publication order by 1`)).rows, pubsBefore.rows);
  await assert.rejects(publishVersion(store, 'pv-laminate', { ...who, reason: 'again' }), /only New is published/);
});

test('publish needs a check of New as it is now, and a passing one', async () => {
  await store.newFromLatest('pv-hinge', { ...who, reason: 'x' });
  await assert.rejects(publishVersion(store, 'pv-hinge', { ...who, reason: 'x' }), /not been checked/);
  assert.ok((await checkVersion(store, 'pv-hinge')).ok);
  await store.setCost('pv-hinge', { key: 'hardware.hinge', value: 120, from: '2026-11', source: 'x' }, who);
  await assert.rejects(publishVersion(store, 'pv-hinge', { ...who, reason: 'x' }), /changed after its check/);
  // a cost taken out that a live item needs: it loses its price, nothing fills it in, the check fails
  await store.removeCost('pv-hinge', 'hardware.hinge', '*', who);
  const c = await checkVersion(store, 'pv-hinge');
  assert.ok(!c.ok);
  assert.ok(c.lost_price.some((x) => x.code === 'B2S' && /hardware\.hinge/.test(x.missing)));
  await assert.rejects(publishVersion(store, 'pv-hinge', { ...who, reason: 'x' }), /fails its check/);
  await store.dropNew('pv-hinge', who);
  assert.equal(await store.newId(), null);
});

test('a city row beats the all-India one in that city only; a brand layer prices that brand only', async () => {
  await store.newFromLatest('pv-layers', { ...who, reason: 'x' });
  await store.setCities('pv-layers', ['*', 'bengaluru'], who);
  await store.setCost('pv-layers', { key: 'finishes.laminate', city: 'bengaluru', value: 70, from: '2026-11', source: 'x' }, who);
  await store.setPolicy('pv-layers', 'brand', 'designcafe', 1.1, { ...who, source: 'a test of the layer, not a decision' });
  const c = await checkVersion(store, 'pv-layers');
  assert.ok(c.ok, JSON.stringify(c.selling_differs));
  assert.deepEqual(c.policy_changed.map((x) => [x.layer, x.key, x.after]), [['brand', 'designcafe', 1.1]]);
  const v = await store.version('pv-layers');
  const card = await store.cardShape();
  const price = async (s: { city?: string; brand?: string }) => (await configure(B2S, s, { version: v, card, vocab: fx.vocab })).boq.price!;
  const all = await price({ brand: 'homelane' }), blr = await price({ city: 'bengaluru', brand: 'homelane' }), dc = await price({ brand: 'designcafe' });
  assert.ok(blr > all);
  assert.ok(Math.abs(dc - all * 1.1) <= 10);
  assert.equal(await price({ city: 'pune', brand: 'homelane' }), all, "a city with no rows of its own prices at the all-India rows");
  await store.dropNew('pv-layers', who);
});

test('locks: a saved line keeps its price through a release; changed and added lines take Latest; old snapshots rebuild', async () => {
  // a design saved on the first version
  const old = await snapshotOf(store, (await store.record('pv-market')).snapshot!);
  const spec: LineSpec[] = [
    { id: 'kitchen-1', sku_id: B2S.sku_id, item_version: B2S.version_id },
    { id: 'kitchen-2', sku_id: B2S.sku_id, item_version: B2S.version_id, params: { width: 900 } },
    { id: 'light-1', sku_id: LIGHT.sku_id, item_version: LIGHT.version_id },
  ];
  const saved = await Promise.all(spec.map((l) => priceOnSnapshot(old, l)));
  assert.ok(saved.every((l) => l.price! > 0 && l.priced.version === 'pv-market'));

  // Latest is now pv-laminate: the unchanged lines keep their prices, the resized one and a new one take Latest's
  const latest = await snapshotOf(store, (await store.record('pv-laminate')).snapshot!);
  const r = await requote(saved, [spec[0], { ...spec[1], params: { width: 1000 } }, spec[2], { id: 'kitchen-3', sku_id: B2S.sku_id, item_version: B2S.version_id }], latest);
  assert.deepEqual(r.kept, ['kitchen-1', 'light-1']);
  assert.deepEqual(r.priced, ['kitchen-2', 'kitchen-3']);
  assert.equal(r.lines[0].price, saved[0].price);
  assert.equal(r.lines[0].priced.version, 'pv-market');
  assert.equal(r.lines[3].priced.version, 'pv-laminate');
  assert.ok(r.lines[3].price! > saved[0].price!, 'the same B2S, added after the laminate release, is priced on it');
  // every saved line priced again on its own snapshot comes to what it saved
  for (const l of r.lines) assert.ok((await rebuild(l, (id) => snapshotOf(store, id))).same, l.id);
});

test('the change log has every step, with who', async () => {
  const log = await store.changes({ limit: 500 });
  const actions = new Set(log.map((c) => c.action));
  for (const a of ['version.create', 'cost.add', 'item.publish', 'version.publish', 'version.new', 'cost.set', 'cost.remove', 'policy.set', 'version.cities', 'version.drop']) assert.ok(actions.has(a), a);
  const lam = log.find((c) => c.action === 'cost.set' && c.version_id === 'pv-laminate')!;
  assert.deepEqual([lam.who, (lam.before as { value: number }).value, (lam.after as { value: number }).value], ['test', 50, 60]);
});
