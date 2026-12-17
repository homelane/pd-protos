// The catalogue (PD, 8 Nov 2026: "like how Amazon catalogues ... by families, by groups"), offline on a throwaway store:
// departments come from the data file (an unmapped category lands in Other); a module is a family of its own, its
// widths its variants; a store family holds its variants and never a closed one; filters narrow, and each filter's
// counts are over the result without it; nothing in any answer is a cost, a margin, a rate or a vendor's.
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { after, before, test } from 'node:test';
import { MARKET_RATES, type VersionFull } from '@v2/geometry';
import type { ItemRef, Vocab } from '@v2/engine';

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'v2-cat-'));
process.env.V2_INBOX = tmp;
process.env.V2_SPEND = path.join(tmp, 'spend.jsonl');
// the store's photos as V2's media holds them, so a gallery is served without reaching the store
process.env.V2_PHOTOS = path.join(tmp, 'photos');
const { Store, seedFromCard, seedMasters } = await import('@v2/store');
const { createServer } = await import('../src/server.ts');
const { departments, deptOf, wordsOf } = await import('../src/catalogue.ts');

const fx = JSON.parse(fs.readFileSync(new URL('../../engine/fixtures/v1-items.json', import.meta.url), 'utf8')) as { items: Record<string, ItemRef>; vocab: Vocab };
const fixture = Object.values(fx.items).map((it) => ({ ...it, sku_id: (it.version as VersionFull).sku_id, version_id: (it.version as VersionFull).id, live: true }));
const lgt = fixture.find((x) => x.code === 'LGT-WALL-WIPRO-BW02001')!;

// HomeLane Store items as hlstore:ingest makes them: no model, the store's family on the version, priced by an input
const PHOTO = (name: string) => `https://www.homelanestore.com/media/catalog/product/t/e/${name}.jpg?store=bangalore_store_view`;
const SECRET = 'VEND-SECRET-1', INPUT_LABEL = 'a buying price (test)';
function storeItem(code: string, name: string, category: string, family: { code: string; name: string; brand: string | null }, options: Record<string, string>, buy: number,
  more: { w?: number; d?: number; h?: number; images?: string[]; closed?: boolean } = {}) {
  const id = crypto.randomUUID(), sku = crypto.randomUUID();
  const v = {
    ...structuredClone(lgt.version), id, sku_id: sku, generator_key: null, parameters: [], slots: [], hardware: [], interfaces: [], evidence: [],
    width_mm: more.w ?? null, depth_mm: more.d ?? null, height_mm: more.h ?? null,
    geometry: { store: { store_sku: code.slice(4), family: family.code, family_name: family.name, family_kind: 'configurable', group: 'spacecraft/test', options, unit: 'piece', unit_per: null, brand: family.brand,
      url: `https://www.homelanestore.com/${family.code.toLowerCase()}.html`, images: more.images ?? [],
      attrs: { brand: family.brand ?? '', primary_material: 'Fabric', vendor_sku_code: SECRET, e_catalogues: '<a href="https://drive.google.com/x">x</a>', care_instructions: '<p>Wipe with a <b>dry</b> cloth.</p>', ...options } } },
    pricing: { mrp: buy * 3, inputs: [{ rate: buy, class: 'furniture', metric: 'units', label: INPUT_LABEL, source: 'test' }] },
    ...(more.closed ? { closed: { why: 'closed for the test', rule: 'test.closed', at: '2026-11-08T00:00:00.000Z', by: 'test' } } : {}),
  } as unknown as VersionFull;
  return { code, name, category_code: category, version: v, sku_id: sku, version_id: id, live: true };
}
const SOFA = { code: 'HLS-TEST-SOFA', name: 'Test sofa, three seats', brand: 'Durian' };
const items = [
  ...fixture,
  storeItem('HLS-TEST-SOFA-000', 'Test sofa | Teal', 'furniture.sofas', SOFA, { color: 'Teal', seating_capacity: '3 seater' }, 30000, { w: 2100, d: 900, h: 850, images: [PHOTO('sofa-teal'), PHOTO('sofa-side')] }),
  storeItem('HLS-TEST-SOFA-001', 'Test sofa | Rust', 'furniture.sofas', SOFA, { color: 'Rust', seating_capacity: '3 seater' }, 32000, { w: 2100, d: 900, h: 850, images: [PHOTO('sofa-rust'), PHOTO('sofa-side')] }),
  storeItem('HLS-TEST-SOFA-002', 'Test sofa | Olive', 'furniture.sofas', SOFA, { color: 'Olive', seating_capacity: '2 seater' }, 26000, { w: 1800, d: 900, h: 850, images: [PHOTO('sofa-olive')] }),
  storeItem('HLS-TEST-SOFA-003', 'Test sofa | Closed', 'furniture.sofas', SOFA, { color: 'Grey', seating_capacity: '3 seater' }, 31000, { w: 2100, closed: true }),
  storeItem('HLS-TEST-LOVESEAT-1', 'Test loveseat', 'furniture.sofas', { code: 'HLS-TEST-LOVESEAT-1', name: 'Test loveseat', brand: 'Wakefit' }, {}, 12000, { w: 1400 }),
  storeItem('HLS-TEST-WALLPAPER-1', 'Test wallpaper roll', 'decor.wallpapers', { code: 'HLS-TEST-WALLPAPER-1', name: 'Test wallpaper roll', brand: 'Life n Colors' }, {}, 1500),
  storeItem('HLS-TEST-ODD-1', 'A thing in no department', 'zzz-test.odd-things', { code: 'HLS-TEST-ODD-1', name: 'A thing in no department', brand: null }, {}, 800),
];
const sku = (code: string) => items.find((x) => x.code === code)!.sku_id;

let store: Awaited<ReturnType<typeof Store.open>>, app: ReturnType<typeof createServer>, url = '';
type Res = { status: number; body: Record<string, any> & { error?: string }; type: string | null; raw: string };
const SCREENS = `v2s=${crypto.createHash('sha256').update('t:screens').digest('hex')}`;
/** every answer this test reads, to look through for costs at the end */
const seen: { path: string; raw: string }[] = [];
const call = async (p: string, o: { cookie?: string; body?: unknown } = {}): Promise<Res> => {
  const r = await fetch(url + p, {
    method: o.body === undefined ? 'GET' : 'POST',
    headers: { 'content-type': 'application/json', ...(o.cookie ? { cookie: [SCREENS, o.cookie].join('; ') } : { authorization: 'Bearer t' }) },
    body: o.body === undefined ? undefined : JSON.stringify({ by: 'Catalogue (test)', ...(o.body as object) }),
  });
  const type = r.headers.get('content-type');
  if (!/json/.test(type ?? '')) return { status: r.status, body: {}, type, raw: '' };
  const raw = await r.text();
  if (p.startsWith('/api/catalogue')) seen.push({ path: p, raw });
  return { status: r.status, body: JSON.parse(raw), type, raw };
};
const families = (q: Record<string, string | number> = {}) => call(`/api/catalogue/families?${new URLSearchParams(Object.entries(q).map(([k, v]) => [k, String(v)]))}`);

before(async () => {
  // the photos already in V2's media, by the name copyPhoto keeps them under
  fs.mkdirSync(process.env.V2_PHOTOS!, { recursive: true });
  for (const n of ['sofa-teal', 'sofa-side', 'sofa-rust', 'sofa-olive']) fs.writeFileSync(path.join(process.env.V2_PHOTOS!, `${crypto.createHash('sha1').update(PHOTO(n).replace(/\?.*$/, '')).digest('hex')}.jpg`), `jpeg:${n}`);
  store = await Store.open();
  const seeded = await seedFromCard(store, { card: MARKET_RATES, vocab: fx.vocab, items, id: 'pv-market', reason: 'x', source: 'fixture' }, { by: 'test' });
  assert.ok(seeded.published, JSON.stringify(seeded.check).slice(0, 600));
  await seedMasters(store, fx.vocab.shades.map((m) => ({ kind: 'shade' as const, code: m.code, data: { name: m.name, finish_code: m.finish_code }, state: 'live' as const, source: 'fixture' }))
    .concat(fx.vocab.finishes.map((m) => ({ kind: 'finish' as const, code: m.code, data: { name: m.name }, state: 'live' as const, source: 'fixture' })) as never[]), { by: 'test' });
  app = createServer({ store, token: 't' });
  url = `http://127.0.0.1:${await app.listen()}`;
});
after(async () => { await app.close(); await store.close(); fs.rmSync(tmp, { recursive: true, force: true }); });

test('departments come from the data file: the longest code wins, an unmapped category lands in Other, groups named by the file or by their words', async () => {
  // the file as it is configured: decor.wallpapers to Walls and ceilings, the rest of decor to Decor
  assert.equal(deptOf('decor.wallpapers').key, 'walls');
  assert.equal(deptOf('decor.rugs').key, 'decor');
  assert.equal(deptOf('decor.curtains-blinds').key, 'curtains');
  assert.equal(deptOf('loft').key, 'wardrobes');
  assert.equal(deptOf('storage-other-modules.pooja-units').key, 'storage');
  assert.equal(deptOf('services.ceiling-wall-panels').key, 'walls');
  assert.equal(deptOf('zzz-test.odd-things').key, 'other');
  assert.equal(deptOf('kitchenette.thing').key, 'other', 'a prefix takes whole words of the code only');
  assert.deepEqual(['appliances.small-appliances-x', 'services.ww-installation-2', 'miscellaneous-hardware.hl-beds', 'decor.starry-sky-lights'].map(wordsOf), ['Small appliances x', 'WW installation 2', 'HL beds', 'Starry sky lights']);
  // another file: what it says is what the server does, and a fallback is made when it names none
  const f = path.join(tmp, 'departments.json');
  fs.writeFileSync(f, JSON.stringify({ departments: [{ key: 'k', name: 'Kitchens', order: 2, takes: ['kitchen', 'decor.wallpapers'], groups: { 'kitchen.x': 'The X' } }, { key: 'd', name: 'Decor', order: 1, takes: ['decor'] }] }));
  const d = departments(f);
  assert.deepEqual(d.depts.map((x) => x.key), ['d', 'k', 'other']);
  assert.deepEqual([deptOf('decor.wallpapers', d).key, deptOf('decor.rugs', d).key, deptOf('furniture.beds', d).key], ['k', 'd', 'other']);
  assert.equal(d.names.get('kitchen.x'), 'The X');

  const home = (await call('/api/catalogue')).body;
  assert.deepEqual(home.totals, { departments: 4, groups: 6, families: 7, items: 9 }, JSON.stringify(home.totals));
  assert.deepEqual(home.departments.map((x: { key: string }) => x.key), ['kitchen', 'walls', 'furniture', 'other'], 'in the file\'s order, only those holding something');
  const by = Object.fromEntries(home.departments.map((x: { key: string }) => [x.key, x])) as Record<string, { families: number; items: number; groups: { code: string; name: string; families: number; items: number; pic: string | null }[] }>;
  assert.deepEqual(by.kitchen.groups.map((g) => [g.code, g.name, g.families, g.items]), [['kitchen.floor-standing-handles-kitchen', 'Kitchen units, floor standing, with handles', 1, 1]]);
  assert.deepEqual(by.walls.groups.map((g) => g.code), ['decor.wallpapers']);
  assert.deepEqual(Object.fromEntries(by.furniture.groups.map((g) => [g.code, [g.families, g.items]])), { 'furniture.sofas': [2, 4], 'furniture.lighting': [1, 1] });
  assert.deepEqual(by.other.groups.map((g) => [g.code, g.name]).sort(), [['site-work.wall-panelling', 'Wall panelling'], ['zzz-test.odd-things', 'Odd things']]);
  // a group's picture: a store photo where one of its families has one
  assert.equal(by.furniture.groups.find((g) => g.code === 'furniture.sofas')!.pic, `/api/platform/${sku('HLS-TEST-SOFA-000')}.jpg`);
});

test('a module is a family of its own: its sizes are its range, its variants its widths, each priced as the item is', async () => {
  const b2s = items.find((x) => x.code === 'B2S')!;
  const list = (await families({ group: 'kitchen.floor-standing-handles-kitchen' })).body;
  assert.equal(list.total, 1);
  const c = list.rows[0];
  assert.deepEqual([c.id, c.kind, c.source, c.name, c.code, c.items, c.sizes_n, c.step, c.w], [`m:${b2s.sku_id}`, 'module', 'nucleus', b2s.name, 'B2S', 1, 7, 50, [600, 900]]);
  assert.equal(c.pic, `/api/platform/${b2s.sku_id}.svg`, 'its model drawn');
  const listed = ((await call('/api/items')).body.rows as { code: string; price: number; family?: string }[]).find((r) => r.code === 'B2S')!;
  assert.equal(c.price_from, listed.price);
  assert.equal(listed.family, c.id, "the Items list's family id is the catalogue's");

  const f = await call(`/api/catalogue/family/${encodeURIComponent(c.id)}`);
  assert.equal(f.status, 200, f.body.error);
  const fam = f.body;
  assert.equal(fam.variants.kind, 'widths');
  assert.deepEqual(fam.variants.rows.map((r: { cells: { width: string } }) => r.cells.width), ['600 mm', '650 mm', '700 mm', '750 mm', '800 mm', '850 mm', '900 mm']);
  assert.ok(fam.variants.rows.every((r: { price: number | null }) => r.price! > 0));
  assert.equal(fam.variants.rows.find((r: { cells: { width: string } }) => r.cells.width === '800 mm').price, listed.price, 'at its own width, its own price');
  const w600 = (await call(`/api/items/${b2s.sku_id}/price?params=${encodeURIComponent(JSON.stringify({ width_mm: 600 }))}`)).body.price;
  assert.equal(fam.variants.rows[0].price, w600, 'each width as the item panel prices it');
  assert.match(fam.variants.note, /from 600 to 900 mm on 50 mm steps/);
  assert.deepEqual(fam.family.sizes.map((s: { key: string; min: number; max: number; step: number | null }) => [s.key, s.min, s.max, s.step]), [['width_mm', 600, 900, 50], ['depth_mm', 330, 560, 10], ['height_mm', 570, 720, 50]]);
  assert.ok(fam.family.slots.some((s: { finishes: string[] }) => s.finishes.includes('Laminate')));
  assert.deepEqual(fam.links, { configure: `#/configure/${b2s.sku_id}`, drawings: `#/drawings/${b2s.sku_id}`, store: null });
  assert.equal(fam.model, `/api/platform/${b2s.sku_id}.glb`);
  assert.equal((await fetch(url + fam.model, { headers: { authorization: 'Bearer t' } })).headers.get('content-type'), 'model/gltf-binary');
  assert.deepEqual([fam.dept, fam.group], [{ key: 'kitchen', name: 'Kitchen' }, { code: 'kitchen.floor-standing-handles-kitchen', name: 'Kitchen units, floor standing, with handles' }]);
});

test("a store family holds its variants with the store's options, never a closed one; its photos are its gallery", async () => {
  const f = await call(`/api/catalogue/family/${encodeURIComponent('s:HLS-TEST-SOFA')}`);
  assert.equal(f.status, 200, f.body.error);
  const fam = f.body;
  assert.deepEqual([fam.family.kind, fam.family.name, fam.family.brand, fam.family.source, fam.family.items, fam.family.w], ['store', SOFA.name, 'Durian', 'store', 3, [1800, 2100]]);
  assert.deepEqual(fam.variants.columns, [{ key: 'color', label: 'Color' }, { key: 'seating_capacity', label: 'Seating capacity' }]);
  assert.deepEqual(fam.variants.rows.map((r: { code: string; cells: Record<string, string> }) => [r.code, r.cells.color]), [['HLS-TEST-SOFA-000', 'Teal'], ['HLS-TEST-SOFA-001', 'Rust'], ['HLS-TEST-SOFA-002', 'Olive']]);
  const prices = fam.variants.rows.map((r: { price: number }) => r.price);
  assert.ok(prices.every((p: number) => p > 0));
  assert.deepEqual([fam.family.price_from, fam.family.price_to], [Math.min(...prices), Math.max(...prices)]);
  assert.ok(!f.raw.includes('HLS-TEST-SOFA-003'), 'the closed variant is nowhere');
  // what the store says, in plain words; never its vendor's code or an internal link
  assert.deepEqual(fam.details, [{ label: 'Primary material', value: 'Fabric' }, { label: 'Care instructions', value: 'Wipe with a dry cloth.' }]);
  assert.deepEqual(fam.links, { configure: `#/configure/${sku('HLS-TEST-SOFA-000')}`, drawings: null, store: 'https://www.homelanestore.com/hls-test-sofa.html' });
  assert.equal(fam.model, null);
  // each variant's own photo once, then the first's others; served from V2's media
  assert.deepEqual(fam.pictures.map((x: { src: string; caption: string | null }) => [x.src, x.caption]), [
    [`/api/platform/${sku('HLS-TEST-SOFA-000')}.jpg`, 'Teal · 3 seater'], [`/api/platform/${sku('HLS-TEST-SOFA-001')}.jpg`, 'Rust · 3 seater'],
    [`/api/platform/${sku('HLS-TEST-SOFA-002')}.jpg`, 'Olive · 2 seater'], [`/api/catalogue/photo/${sku('HLS-TEST-SOFA-000')}/1.jpg`, null]]);
  const side = await fetch(`${url}/api/catalogue/photo/${sku('HLS-TEST-SOFA-000')}/1.jpg`, { headers: { authorization: 'Bearer t' } });
  assert.deepEqual([side.status, side.headers.get('content-type'), await side.text()], [200, 'image/jpeg', 'jpeg:sofa-side']);
  assert.equal((await call(`/api/catalogue/photo/${sku('HLS-TEST-SOFA-002')}/3.jpg`)).status, 404);
  assert.equal((await call(`/api/catalogue/photo/${sku('HLS-TEST-SOFA-003')}/0.jpg`)).status, 404, 'a closed item shows nothing');
  // the closed one's own family does not exist; nor does one never made
  assert.equal((await call(`/api/catalogue/family/${encodeURIComponent('s:HLS-NOPE')}`)).status, 404);
  // its group's other families
  assert.deepEqual(fam.related.map((x: { id: string }) => x.id), ['s:HLS-TEST-LOVESEAT-1']);
  const lit = (await call(`/api/catalogue/family/${encodeURIComponent(`m:${lgt.sku_id}`)}`)).body;
  assert.deepEqual([lit.family.kind, lit.related.length], ['module', 0], 'lighting is a group of its own');
});

test('filters narrow the families, and each filter counts over the result without it; a filter the data holds no value for is not offered', async () => {
  const furn = (await families({ dept: 'furniture' })).body;
  assert.deepEqual([furn.total, furn.items], [3, 5]);
  assert.deepEqual(furn.facets.source.map((x: { key: string; n: number }) => [x.key, x.n]).sort(), [['store', 2], ['v2', 1]]);
  assert.deepEqual(furn.facets.brand, [{ key: 'Durian', label: 'Durian', n: 1 }, { key: 'Wakefit', label: 'Wakefit', n: 1 }]);
  assert.deepEqual(furn.facets.group.map((x: { key: string; label: string }) => [x.key, x.label]).sort(), [['furniture.lighting', 'Lighting'], ['furniture.sofas', 'Sofas']]);
  // a filter narrows; its own counts stay over the result without it
  const st = (await families({ dept: 'furniture', source: 'store', brand: 'durian' })).body;
  assert.deepEqual(st.rows.map((x: { id: string }) => x.id), ['s:HLS-TEST-SOFA']);
  assert.deepEqual(st.facets.source.map((x: { key: string; n: number }) => [x.key, x.n]).sort(), [['store', 1]], 'sources of the Durian furniture');
  assert.deepEqual(st.facets.brand.map((x: { key: string; n: number }) => [x.key, x.n]), [['Durian', 1], ['Wakefit', 1]], 'brands of the store furniture');
  assert.deepEqual((await families({ source: 'store' })).body.facets.dept.map((x: { key: string; n: number }) => [x.key, x.n]), [['walls', 1], ['furniture', 2], ['other', 1]], 'departments counted over the store items, in order');
  // words: in a name, a code (any variant's), a group or a brand
  assert.deepEqual((await families({ q: 'durian' })).body.rows.map((x: { id: string }) => x.id), ['s:HLS-TEST-SOFA']);
  assert.deepEqual((await families({ q: 'hls-test-sofa-001' })).body.rows.map((x: { id: string }) => x.id), ['s:HLS-TEST-SOFA']);
  assert.deepEqual((await families({ q: 'b2s' })).body.rows.map((x: { code: string }) => x.code), ['B2S']);
  assert.deepEqual((await families({ q: 'wallpapers' })).body.rows.map((x: { code: string }) => x.code), ['HLS-TEST-WALLPAPER-1'], 'by its group');
  assert.equal((await families({ q: 'durian zebra' })).body.total, 0, 'every word must be there');
  // price: a family any of whose items is in the range (from inclusive, to exclusive)
  const sofa = (await call(`/api/catalogue/family/${encodeURIComponent('s:HLS-TEST-SOFA')}`)).body.family;
  assert.deepEqual((await families({ price_min: sofa.price_to, price_max: sofa.price_to + 1 })).body.rows.map((x: { id: string }) => x.id), ['s:HLS-TEST-SOFA']);
  assert.equal((await families({ price_min: sofa.price_to + 1, dept: 'furniture', source: 'store' })).body.total, 0);
  assert.deepEqual((await families({ price_max: sofa.price_from, dept: 'furniture', source: 'store' })).body.rows.map((x: { id: string }) => x.id), ['s:HLS-TEST-LOVESEAT-1']);
  const bands = furn.facets.price as { key: string; min: number; max: number | null; n: number; label: string }[];
  assert.ok(bands.every((x) => x.n > 0 && !/[–—]/.test(x.label)), 'only bands holding something, in plain words');
  // width: a module made at it, or a store item of it (within 25 mm)
  assert.deepEqual((await families({ width: 700 })).body.rows.map((x: { code: string }) => x.code), ['B2S']);
  assert.deepEqual((await families({ width: 2110 })).body.rows.map((x: { code: string }) => x.code).sort(), ['HLS-TEST-SOFA', 'WP-BEADED-PANEL-COVE'], 'the panel is made at 2,110; the sofa is 2,100');
  assert.deepEqual((await families({ width: 2110, source: 'store' })).body.rows.map((x: { code: string }) => x.code), ['HLS-TEST-SOFA']);
  assert.equal((await families({ width: 1300, source: 'store' })).body.total, 0, 'the loveseat is 1,400');
  assert.ok(furn.facets.width.some((x: { key: string; n: number }) => x.key === '2100' && x.n === 1));
  // finish: one a module offers, by its code, called by its name
  const lam = (await families({ finish: 'laminate' })).body;
  assert.deepEqual([lam.rows.map((x: { code: string }) => x.code).sort(), lam.said.finish], [['B2S', 'WP-BEADED-PANEL-COVE'], 'Laminate']);
  assert.deepEqual((await families({ finish: 'laminate', dept: 'kitchen' })).body.rows.map((x: { code: string }) => x.code), ['B2S']);
  const fin = (await families({})).body.facets.finish as { key: string; label: string; n: number }[];
  assert.deepEqual(fin.find((x) => x.key === 'laminate'), { key: 'laminate', label: 'Laminate', n: 2 });
  assert.deepEqual(fin.find((x) => x.key === 'prelam'), { key: 'prelam', label: 'Prelam', n: 1 });
  // the walls hold a store item with no finish and no Nucleus product: neither is offered
  const walls = (await families({ dept: 'walls' })).body;
  assert.equal(walls.total, 1);
  assert.equal(walls.facets.finish, undefined);
  assert.equal(walls.facets.product, undefined);
  assert.equal(walls.facets.width, undefined, 'it has no size');
  // sorted by price, by name; paged
  const all = (await families({ sort: 'price_up', limit: 50 })).body;
  const froms = all.rows.map((x: { price_from: number | null }) => x.price_from).filter((x: number | null) => x != null);
  assert.deepEqual(froms, [...froms].sort((a: number, b: number) => a - b));
  assert.equal(all.total, 7);
  const named = (await families({ sort: 'name' })).body.rows.map((x: { name: string }) => x.name);
  assert.deepEqual(named, [...named].sort((a: string, b: string) => a.localeCompare(b)));
  const p1 = (await families({ limit: 4 })).body, p2 = (await families({ limit: 4, offset: 4 })).body;
  assert.deepEqual([p1.rows.length, p2.rows.length, p1.total], [4, 3, 7]);
  assert.equal(new Set([...p1.rows, ...p2.rows].map((x: { id: string }) => x.id)).size, 7);
});

test('a viewer reads the catalogue as anyone at HomeLane does; nothing in any answer is a cost, a margin, a rate or a vendor\'s', async () => {
  const pd = (await fetch(`${url}/api/session`, { method: 'POST', headers: { 'content-type': 'application/json', cookie: SCREENS }, body: JSON.stringify({ id: 'pd' }) })).headers.get('set-cookie')!.split(';')[0];
  assert.equal((await call('/api/admin/people', { cookie: pd, body: { name: 'Cat Viewer (test)', role: 'viewer' } })).status, 200);
  const vee = (await fetch(`${url}/api/session`, { method: 'POST', headers: { 'content-type': 'application/json', cookie: SCREENS }, body: JSON.stringify({ id: 'cat-viewer-test' }) })).headers.get('set-cookie')!.split(';')[0];
  const h = await call('/api/catalogue', { cookie: vee });
  assert.equal(h.status, 200, h.body.error);
  assert.equal((await call(`/api/catalogue/family/${encodeURIComponent('s:HLS-TEST-SOFA')}`, { cookie: vee })).status, 200);
  assert.equal((await call('/api/catalogue/families?q=sofa', { cookie: vee })).status, 200);
  // every family's page too, read with the write token (a role that sees costs: the catalogue sends none anyway)
  for (const r of (await families({ limit: 200 })).body.rows as { id: string }[]) assert.equal((await call(`/api/catalogue/family/${encodeURIComponent(r.id)}`)).status, 200);
  assert.ok(seen.length >= 20);
  const COSTLY = /^(cost|costs|cost_price|margin|margin_pct|markup|rate|rates|buy|inputs|window|pricing|mrp)$/i;
  const walk = (x: unknown, at: string): void => {
    if (Array.isArray(x)) { x.forEach((y, i) => walk(y, `${at}[${i}]`)); return; }
    if (!x || typeof x !== 'object') return;
    for (const [k, v] of Object.entries(x)) { assert.ok(!COSTLY.test(k), `${at}.${k} is a cost`); walk(v, `${at}.${k}`); }
  };
  for (const s of seen) {
    walk(JSON.parse(s.raw), s.path);
    for (const bad of [SECRET, INPUT_LABEL, 'drive.google.com']) assert.ok(!s.raw.includes(bad), `${s.path} carries ${bad}`);
    assert.ok(!/[–—]/.test(s.raw), `${s.path} has a dash`);
  }
});
