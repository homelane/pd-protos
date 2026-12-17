// Cities and brands (PD, 9 Nov 2026: "if I select DesignCafe from my dropdown somewhere, it should show me the price
// version for DesignCafe. If I select Homelane, it should show for Homelane"; and "go inside specific categories and
// modify price universally as a percentage for that category ... maintain a standard Bangalore price"), offline on a
// throwaway store: the sheet lists every brand and city with the list each prices on; a list goes into New and prices as
// the engine prices it there, never in Latest until it is published; once published the catalogue shows that brand's
// prices in that city and the standard is untouched; Nucleus's cities come in for a brand as lists in New, a city with no
// factor left out; the four levels multiply, Bengaluru has no city list, and a reach under the margin floor stops it.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { after, before, test } from 'node:test';
import { MARKET_RATES, type VersionFull } from '@v2/geometry';
import type { ItemRef, Vocab } from '@v2/engine';

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'v2-pb-'));
process.env.V2_INBOX = tmp;
process.env.V2_SPEND = path.join(tmp, 'spend.jsonl');
// a staged Nucleus dump's city factors, as nucleus/scripts/cities.ts writes them
process.env.V2_NUCLEUS_STAGES = path.join(tmp, 'nucleus');
fs.mkdirSync(path.join(tmp, 'nucleus/preprod-test'), { recursive: true });
fs.writeFileSync(path.join(tmp, 'nucleus/preprod-test/city-factors.json'), JSON.stringify({ cities: [
  { id: 2, name: 'Hyderabad', rows: 100, factor: 1.05, follows: 96, exceptions: [{ module: 999999, product: 1, markup: 2.2, factor_of: 1.1 }], not_sold: 3 },
  { id: 3, name: 'Chennai', rows: 0, factor: null, follows: 0, exceptions: [], not_sold: 0 },
  { id: 4, name: 'Mysuru', rows: 80, factor: 0.97, follows: 80, exceptions: [], not_sold: 0 },
] }));
const { Store, seedFromCard } = await import('@v2/store');
const { createServer } = await import('../src/server.ts');

const fx = JSON.parse(fs.readFileSync(new URL('../../engine/fixtures/v1-items.json', import.meta.url), 'utf8')) as { items: Record<string, ItemRef>; vocab: Vocab };
const items = Object.values(fx.items).map((it) => ({ ...it, sku_id: (it.version as VersionFull).sku_id, version_id: (it.version as VersionFull).id, live: true }));
const sku = (code: string) => items.find((x) => x.code === code)!.sku_id;
const B2S = 'B2S', OTHER = 'WP-BEADED-PANEL-COVE';
let store: Awaited<ReturnType<typeof Store.open>>, app: ReturnType<typeof createServer>, url = '';
type Res = { status: number; body: Record<string, any> & { error?: string } };
const call = async (p: string, body?: unknown, by = 'Pricebook (test)'): Promise<Res> => {
  const r = await fetch(url + p, { method: body === undefined ? 'GET' : 'POST', headers: { 'content-type': 'application/json', authorization: 'Bearer t' }, body: body === undefined ? undefined : JSON.stringify({ by, ...(body as object) }) });
  return { status: r.status, body: await r.json() as Res['body'] };
};
const ok = async (p: string, body?: unknown, by?: string) => { const r = await call(p, body, by); assert.equal(r.status, 200, `${p}: ${r.body.error}`); return r.body; };
const prices = (q: Record<string, string>) => ok(`/api/prices?${new URLSearchParams({ skus: [sku(B2S), sku(OTHER)].join(','), ...q })}`);
/** the engine multiplies each line before it rounds: within half a percent of the base times the multiplier */
const near = (a: number, b: number) => assert.ok(Math.abs(a - b) <= Math.max(5, b * 0.005), `${a} is not about ${b}`);
let base: Record<string, number> = {};

before(async () => {
  store = await Store.open();
  const seeded = await seedFromCard(store, { card: MARKET_RATES, vocab: fx.vocab, items, id: 'pv-market', reason: 'x', source: 'fixture' }, { by: 'test' });
  assert.ok(seeded.published, JSON.stringify(seeded.check).slice(0, 600));
  app = createServer({ store, token: 't' });
  url = `http://127.0.0.1:${await app.listen()}`;
  const rows = (await ok('/api/items')).rows as { code: string; price: number }[];
  base = Object.fromEntries(rows.filter((r) => [B2S, OTHER].includes(r.code)).map((r) => [r.code, r.price]));
});
after(async () => { await app.close(); await store.close(); fs.rmSync(tmp, { recursive: true, force: true }); });

test('the sheet: Bengaluru is the standard, both brands always, every city Nucleus prices, no list yet', async () => {
  const pb = await ok('/api/pricebook');
  assert.deepEqual(pb.base, { brand: 'homelane', city: 'Bengaluru' });
  assert.deepEqual(pb.brands.map((b: { key: string }) => b.key).slice(0, 2), ['homelane', 'designcafe']);
  assert.deepEqual(pb.cities, ['Bengaluru', 'Hyderabad', 'Chennai', 'Mysuru']);
  assert.deepEqual(pb.lists, []);
  assert.equal(pb.new, null);
  assert.equal(pb.nucleus.stage, 'preprod-test');
  assert.deepEqual(pb.nucleus.cities.map((c: { name: string; factor: number | null; exceptions: number }) => [c.name, c.factor, c.exceptions]), [['Hyderabad', 1.05, 1], ['Chennai', null, 0], ['Mysuru', 0.97, 0]]);
  // with no list, a brand in a city prices as the base
  const p = await prices({ brand: 'homelane', city: 'Hyderabad' });
  assert.deepEqual(p.lists, []);
  assert.equal(p.prices[sku(B2S)].price, base[B2S]);
  assert.equal(p.prices[sku(B2S)].standard, base[B2S], 'the standard: Bengaluru, no list');
  assert.equal(p.prices[sku(B2S)].factor, 1);
});

test("DesignCafe's Hyderabad list prices in New only, by SKU over everything; published, the catalogue shows it and the base stays", async () => {
  // DesignCafe's layer, if the card has none, and its Hyderabad list: everything 1.1, B2S its own 1.25
  if ((await ok('/api/pricebook')).brands.find((b: { key: string }) => b.key === 'designcafe').factor == null) await ok('/api/policy', { layer: 'brand', key: 'designcafe', value: 1, reason: 'a test', source: 'a test' });
  await ok('/api/policy', { layer: 'list', key: 'designcafe-hyderabad', value: { name: 'DesignCafe, Hyderabad', city: 'Hyderabad', brand: 'designcafe', all: 1.1, items: { [B2S]: 1.25 } }, reason: 'a test', source: 'a test' });
  const pb = await ok('/api/pricebook');
  const l = pb.lists.find((x: { id: string }) => x.id === 'designcafe-hyderabad');
  assert.equal(l.state, 'new');
  assert.ok(pb.new);
  assert.deepEqual(pb.live_lists, {}, 'nothing live until it is published');

  const inNew = await prices({ brand: 'designcafe', city: 'Hyderabad', on: 'new' });
  assert.deepEqual(inNew.lists, [{ id: 'designcafe-hyderabad', level: 'brand-city' }]);
  assert.equal(inNew.prices[sku(B2S)].factor, 1.25, 'its own multiplier wins');
  assert.equal(inNew.prices[sku(OTHER)].factor, 1.1, 'everything else at the list\'s');
  near(inNew.prices[sku(B2S)].price, base[B2S] * 1.25);
  near(inNew.prices[sku(OTHER)].price, base[OTHER] * 1.1);
  // HomeLane in Hyderabad has no list of its own: DesignCafe's is not HomeLane's
  assert.equal((await prices({ brand: 'homelane', city: 'Hyderabad', on: 'new' })).prices[sku(B2S)].price, base[B2S]);

  await ok(`/api/versions/${pb.new}/check`, {});
  await ok(`/api/versions/${pb.new}/publish`, { reason: 'a test' }, 'Test approver');
  const live = await ok('/api/pricebook');
  assert.equal(live.lists.find((x: { id: string }) => x.id === 'designcafe-hyderabad').state, 'live');
  assert.ok(live.live_lists['designcafe-hyderabad']);

  // the catalogue, as DesignCafe in Hyderabad and as the base
  const group = items.find((x) => x.code === B2S)!.category_code;
  const fam = async (q: Record<string, string> = {}) => ((await ok(`/api/catalogue/families?${new URLSearchParams({ group, ...q })}`)).rows as { code: string; price_from: number }[]).find((r) => r.code === B2S)!.price_from;
  const now = (await ok('/api/items')).rows.find((r: { code: string }) => r.code === B2S).price as number;
  assert.equal(await fam(), now, 'the base: the version\'s own price');
  near(await fam({ price_brand: 'designcafe', price_city: 'Hyderabad' }), now * 1.25);
  assert.equal(await fam({ price_brand: 'homelane', price_city: 'Hyderabad' }), now, 'HomeLane in Hyderabad: no list, the base');
});

test("Nucleus's cities come in for HomeLane as lists in New: each with a factor, none for a city without one", async () => {
  assert.match((await call('/api/pricebook/nucleus', { brand: 'nobody' })).body.error!, /no brand nobody/);
  const r = await ok('/api/pricebook/nucleus', { brand: 'homelane' });
  assert.equal(r.lists, 2, 'Hyderabad and Mysuru; Chennai has no factor');
  assert.equal(r.unmatched, 1, 'a module V2 does not hold is counted, not brought in');
  assert.equal(r.not_sold, 3);
  const pb = await ok('/api/pricebook');
  const by = Object.fromEntries(pb.lists.map((l: { id: string }) => [l.id, l])) as Record<string, { state: string; all: number; city: string; brand: string }>;
  assert.deepEqual([by['homelane-hyderabad'].state, by['homelane-hyderabad'].all, by['homelane-mysuru'].all], ['new', 1.05, 0.97]);
  assert.equal(by['designcafe-hyderabad'].state, 'live', "DesignCafe's own list is untouched");
  near((await prices({ brand: 'homelane', city: 'Mysuru', on: 'new' })).prices[sku(B2S)].price, base[B2S] * 0.97);
  assert.equal((await prices({ brand: 'homelane', city: 'Mysuru' })).prices[sku(B2S)].price, base[B2S], 'Latest: not yet');
  await ok(`/api/versions/${r.version}/drop`, { reason: 'test over' });
});

test("the levels multiply: every brand's kitchens everywhere, DesignCafe in every city, its Hyderabad list; Bengaluru is the standard", async () => {
  const no = await call('/api/policy', { layer: 'list', key: 'homelane-bengaluru', value: { name: 'HomeLane, Bengaluru', city: 'Bengaluru', brand: 'homelane', all: 1.1 }, reason: 'a test', source: 'a test' });
  assert.match(no.body.error!, /Bengaluru is the standard price/);
  await ok('/api/policy', { layer: 'list', key: 'all-everywhere', value: { name: 'Every brand, every city', categories: { kitchen: 1.05 } }, reason: 'a test', source: 'a test' });
  await ok('/api/policy', { layer: 'list', key: 'designcafe-everywhere', value: { name: 'DesignCafe, every city', brand: 'designcafe', all: 1.1 }, reason: 'a test', source: 'a test' });
  const v = (await ok('/api/pricebook')).new;
  await ok(`/api/versions/${v}/check`, {});
  await ok(`/api/versions/${v}/publish`, { reason: 'a test' }, 'Test approver');

  // every brand's kitchens everywhere reach the listed price itself; the wall panelling is no kitchen
  const listed = Object.fromEntries(((await ok('/api/items')).rows as { code: string; price: number }[]).filter((r) => [B2S, OTHER].includes(r.code)).map((r) => [r.code, r.price]));
  near(listed[B2S], base[B2S] * 1.05);
  assert.equal(listed[OTHER], base[OTHER]);
  const hl = await prices({ brand: 'homelane', city: 'Bengaluru' });
  assert.equal(hl.prices[sku(B2S)].standard, base[B2S], 'the standard stays what teams keep');
  near(hl.prices[sku(B2S)].price, base[B2S] * 1.05);
  const dc = await prices({ brand: 'designcafe', city: 'Hyderabad' });
  assert.deepEqual(dc.lists.map((x: { id: string }) => x.id), ['all-everywhere', 'designcafe-everywhere', 'designcafe-hyderabad']);
  near(dc.prices[sku(B2S)].price, base[B2S] * 1.05 * 1.1 * 1.25);
  near(dc.prices[sku(OTHER)].price, base[OTHER] * 1.1 * 1.1);

  // the catalogue: a brand always, a city only away from Bengaluru
  const group = items.find((x) => x.code === B2S)!.category_code;
  const fam = async (q: Record<string, string>) => ((await ok(`/api/catalogue/families?${new URLSearchParams({ group, ...q })}`)).rows as { code: string; price_from: number }[]).find((r) => r.code === B2S)!.price_from;
  assert.equal(await fam({ price_brand: 'homelane' }), listed[B2S], 'HomeLane in Bengaluru: the listed price');
  near(await fam({ price_brand: 'designcafe' }), listed[B2S] * 1.1);
  assert.equal(await fam({ price_brand: 'designcafe', price_city: 'Bengaluru' }), await fam({ price_brand: 'designcafe' }), 'Bengaluru is no city list');
  near(await fam({ price_brand: 'designcafe', price_city: 'Hyderabad' }), base[B2S] * 1.05 * 1.1 * 1.25);

  // a list that takes a reach under its margin floor stops the publish, saying where
  await ok('/api/policy', { layer: 'list', key: 'all-mysuru', value: { name: 'Every brand, Mysuru', city: 'Mysuru', all: 0.4 }, reason: 'a test', source: 'a test' });
  const n = (await ok('/api/pricebook')).new;
  const ck = await ok(`/api/versions/${n}/check`, {});
  assert.equal(ck.ok, false);
  const under = ck.lists.find((x: { id: string }) => x.id === 'all-mysuru').under_floor as { code: string; at: string }[];
  assert.ok(under.length > 0 && under.every((x) => /Mysuru/.test(x.at)), JSON.stringify(under.slice(0, 3)));
  await ok(`/api/versions/${n}/drop`, { reason: 'test over' });
});
