// Price lists (PD, 7 Nov 2026: every other price "as a variation or a multiplier" of one): a list is a row of New's
// 'list' layer, checked and published as a cost is. On a list an item's price is the base's times its multiplier (its
// own, its category's, the list's), on the cost side and from selling rates alike; a list that takes an item under its
// class's margin floor stops the publish; the snapshot carries the lists so a consumer prices on them too.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { after, before, test } from 'node:test';
import { MARKET_RATES, type VersionFull } from '@v2/geometry';
import { configure, listFactor, listFor, listsFor, priceOnSnapshot, stackFactor, type ItemRef, type PriceList, type Vocab } from '@v2/engine';
import { Store, catalogue, checkVersion, publishVersion, seedFromCard, snapshotOf } from '../src/index.ts';

const fx = JSON.parse(fs.readFileSync(new URL('../../engine/fixtures/v1-items.json', import.meta.url), 'utf8')) as { items: Record<string, ItemRef>; vocab: Vocab };
const items = Object.values(fx.items).map((it) => ({ ...it, sku_id: (it.version as VersionFull).sku_id, version_id: (it.version as VersionFull).id, live: true }));
const B2S = items.find((x) => x.code === 'B2S')!;
const who = { by: 'a person (test)' };
let store: Store, tick = 0;

before(async () => {
  store = await Store.open(undefined, { clock: () => new Date(Date.UTC(2026, 10, 7, 2, 0, tick++)).toISOString() });
  assert.ok((await seedFromCard(store, { card: MARKET_RATES, vocab: fx.vocab, items, id: 'pv-market', reason: 'the market card', source: 'fixture' }, who)).published);
});
after(() => store.close());

test('the lists a setting prices on, one per level, multiplied; an item\'s multiplier on each', () => {
  // four levels (9 Nov 2026): every brand everywhere, a brand in every city, every brand in a city, a brand in a city
  const lists: Record<string, PriceList> = {
    'all-everywhere': { name: 'Every brand, every city', categories: { kitchen: 1.03 } },
    'designcafe-everywhere': { name: 'DesignCafe, every city', brand: 'designcafe', all: 1.04 },
    hyd: { name: 'Hyderabad', city: 'Hyderabad', all: 1.05, categories: { decor: 1.1, 'decor.wallpapers': 1.2 }, items: { B2S: 1.02 } },
    'hyd-dc': { name: 'Hyderabad, DesignCafe', city: 'Hyderabad', brand: 'designcafe', all: 1.08 },
    'hyd-later': { name: 'Hyderabad from next year', city: 'Hyderabad', from: '2027-01-01', all: 1.3 },
  };
  const ids = (o: Parameters<typeof listsFor>[1]) => listsFor(lists, o).map((x) => `${x.level}:${x.id}`);
  assert.deepEqual(ids({}), ['everywhere:all-everywhere'], 'every brand everywhere reaches the standard city too');
  assert.deepEqual(ids({ city: 'Hyderabad', on: '2026-11-07' }), ['everywhere:all-everywhere', 'city:hyd']);
  assert.deepEqual(ids({ city: 'Hyderabad', on: '2027-02-01' }), ['everywhere:all-everywhere', 'city:hyd-later'], 'the latest in force at its level');
  assert.deepEqual(ids({ city: 'Hyderabad', brand: 'designcafe', on: '2026-11-07' }), ['everywhere:all-everywhere', 'brand:designcafe-everywhere', 'city:hyd', 'brand-city:hyd-dc'], 'every level, broadest first');
  assert.equal(listFor(lists, { city: 'Hyderabad', brand: 'designcafe', on: '2026-11-07' })?.id, 'hyd-dc', 'the most particular');
  assert.deepEqual(ids({ list: 'hyd' }), ['city:hyd'], 'a list named prices alone');
  const l = lists.hyd;
  assert.equal(listFactor(l, { code: 'B2S', category_code: 'kitchen.base' }), 1.02, 'its own first');
  assert.equal(listFactor(l, { code: 'X', category_code: 'decor.wallpapers' }), 1.2, 'the longest category');
  assert.equal(listFactor(l, { code: 'X', category_code: 'decor.rugs' }), 1.1, 'its room');
  assert.equal(listFactor(l, { code: 'X', category_code: 'kitchen.base' }), 1.05, 'the list for everything');
  // the levels multiply: a kitchen unit for DesignCafe in Hyderabad is 1.03 x 1.04 x 1.05 x 1.08
  const st = listsFor(lists, { city: 'Hyderabad', brand: 'designcafe', on: '2026-11-07' });
  assert.equal(+stackFactor(st, { code: 'X', category_code: 'kitchen.base' }).toFixed(6), +(1.03 * 1.04 * 1.05 * 1.08).toFixed(6));
  assert.equal(+stackFactor(st, { code: 'B2S', category_code: 'kitchen.base' }).toFixed(6), +(1.03 * 1.04 * 1.02 * 1.08).toFixed(6), "a SKU's own replaces its list's everything, at that level only");
});

test('a list in New: priced on it as the base times its multiplier, checked, published, and priced so from the snapshot', async () => {
  await store.newFromLatest('pv-lists', { ...who, reason: 'a Hyderabad list' });
  const hyd: PriceList = { name: 'Hyderabad', city: 'Hyderabad', all: 1.06, decided: 'a test' };
  await store.setPolicy('pv-lists', 'list', 'hyd', hyd, { ...who, source: 'a test' });
  const v = await store.version('pv-lists'), cat = await catalogue(store);
  const base = await configure(B2S, {}, cat.ctx(v)), on = await configure(B2S, { city: 'Hyderabad' }, cat.ctx(v));
  assert.equal(on.list, 'hyd');
  assert.equal(on.factor, 1.06);
  assert.ok(Math.abs(on.boq.price! - Math.round((base.boq.price_exact * 1.06) / 10) * 10) <= 10, `${on.boq.price} is about ${base.boq.price} x 1.06`);
  assert.equal(on.boq.cost, base.boq.cost, 'a list moves the price, never the cost');

  const c = await checkVersion(store, 'pv-lists');
  assert.ok(c.ok, JSON.stringify(c.lists));
  assert.deepEqual(c.policy_changed.map((x) => `${x.layer} ${x.key}`), ['list hyd']);
  assert.equal(c.lists![0].median_factor, 1.06);
  await publishVersion(store, 'pv-lists', { ...who, reason: 'a Hyderabad list' });

  // a consumer with the snapshot prices on the list as V2 does
  const snap = await snapshotOf(store, (await store.record('pv-lists')).snapshot!);
  assert.deepEqual(snap.lists, { hyd });
  const line = await priceOnSnapshot(snap, { id: 'l1', sku_id: B2S.sku_id, item_version: B2S.version_id, city: 'Hyderabad' });
  assert.equal(line.price, on.boq.price, 'from selling rates and the list, the same rupee');
  const plain = await priceOnSnapshot(snap, { id: 'l2', sku_id: B2S.sku_id, item_version: B2S.version_id });
  assert.equal(plain.price, base.boq.price);
});

test('a list that takes an item under its class\'s margin floor stops the publish', async () => {
  await store.newFromLatest('pv-cut', { ...who, reason: 'a list too low' });
  await store.setPolicy('pv-cut', 'list', 'clearance', { name: 'Clearance', brand: 'designcafe', all: 0.5 }, { ...who, source: 'a test' });
  const c = await checkVersion(store, 'pv-cut');
  assert.equal(c.ok, false);
  const l = c.lists!.find((x) => x.id === 'clearance')!;
  assert.ok(l.under_floor.length > 0 && l.under_floor.every((x) => x.margin_pct < x.floor_pct), JSON.stringify(l.under_floor.slice(0, 3)));
  await assert.rejects(publishVersion(store, 'pv-cut', { ...who, reason: 'x' }), /fails its check/);
  // taken out again, New passes
  await store.removePolicy('pv-cut', 'list', 'clearance', { ...who, source: 'a test' });
  assert.ok((await checkVersion(store, 'pv-cut')).ok);
});
