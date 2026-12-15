// Create at the strength of the chat that modelled HomeLane's beds (PD, 17 Oct 2026): any bed as a recipe
// (furniture.bedRecipe@1) that builds to its stated size in every outline, face, base and leg, light enough for
// SpaceCraft and never white by default; the server's picture of a model, which the chat looks at; and the store page's
// product data (sizes, colours with their swatches, a price per variant, a photo per colour), read without a browser.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { BASE_KINDS, getGenerator, HEAD_OUTLINES, HEAD_PATTERNS, LEG_KINDS, partMesh, type BedRecipe } from '@sku/core';
import { renderModel } from '../render.js';
import { magento, pickPhotos, productText } from './linkPage.js';

const gen = getGenerator('furniture.bedRecipe@1')!;
const recipe = (over: Partial<BedRecipe['headboard']> = {}, base: Partial<BedRecipe['base']> = {}, rest: Partial<BedRecipe> = {}): BedRecipe => ({
  material: 'upholstered', fabric_kind: 'velvet', bed_height: 350,
  headboard: { height: 1200, outline: 'rect', pattern: 'plain', ...over },
  base: { kind: 'storage_box', storage: 'hydraulic', ...base },
  legs: { kind: 'plinth' },
  finishes: [{ id: 'f1', name: 'Plum', hex: '#7e4751' }, { id: 'f2', name: 'Persian', hex: '#354a65' }],
  ...rest,
});
const build = (rc: BedRecipe | undefined, dims = { w: 1860, d: 2160, h: 1200 }, finish = 'f1', dressing = true) =>
  gen.build({ dims, params: { finish, dressing }, spec: rc });
const tris = (out: ReturnType<typeof build>) => out.parts.reduce((a, p) => a + partMesh(p).idx.length / 3, 0);
const white = (hex: string) => { const n = parseInt(hex.slice(1), 16); return [n >> 16, (n >> 8) & 255, n & 255].every((c) => c > 232); };

test('every headboard outline and face builds to the stated size, under 70k triangles', () => {
  for (const outline of HEAD_OUTLINES) for (const pattern of HEAD_PATTERNS) {
    const rc = recipe({ outline, pattern, ...(outline === 'wingback' ? { wings: { width: 160 } } : {}), ...(outline === 'framed' ? { frame: { width: 90 } } : {}),
      ...(outline === 'profile' ? { top_profile: [0.86, 0.97, 1, 0.94, 0.84, 0.86, 0.93, 0.95, 0.9, 0.84] } : {}) },
      {}, pattern.endsWith('slats') || pattern === 'carved_diamonds' || pattern === 'herringbone' ? { material: 'wood', finishes: [{ id: 'f1', name: 'Walnut', hex: '#6b4a32', kind: 'wood' }] } : {});
    const out = build(rc);
    const got = [out.bounds.w, out.bounds.d, out.bounds.h].map(Math.round);
    assert.ok(Math.abs(got[0] - 1860) <= 2 && Math.abs(got[1] - 2160) <= 2 && Math.abs(got[2] - 1200) <= 2, `${outline} ${pattern}: ${got.join(' x ')}`);
    assert.ok(tris(out) <= 70000, `${outline} ${pattern}: ${Math.round(tris(out) / 1000)}k triangles`);
  }
});

test('every base and leg builds, with a footboard and a patterned foot', () => {
  for (const kind of BASE_KINDS) for (const legs of LEG_KINDS) {
    const out = build(recipe({ pattern: 'vertical_channels' }, { kind, foot_pattern: 'vertical_channels' }, { legs: { kind: legs, height: 150 }, footboard: { height: 520 } }));
    assert.ok(out.parts.length > 5, `${kind} on ${legs}: ${out.parts.length} parts`);
    assert.ok(Math.abs(out.bounds.h - 1200) <= 2, `${kind} on ${legs}: ${Math.round(out.bounds.h)} high (a leg below the floor?)`);
    assert.ok(tris(out) <= 70000, `${kind} on ${legs}: ${Math.round(tris(out) / 1000)}k triangles`);
  }
});

test('a recipe bed is drawn in the fabric chosen, the bedding never changes its size, and nothing is white by default', () => {
  const plum = build(recipe()).parts.map((p) => p.color), persian = build(recipe(), undefined, 'f2').parts.map((p) => p.color);
  assert.ok(plum.includes('#7e4751') && !plum.includes('#354a65'), 'drawn in Plum');
  assert.ok(persian.includes('#354a65') && !persian.includes('#7e4751'), 'drawn in Persian');
  const dressed = build(recipe()).bounds, bare = build(recipe(), undefined, 'f1', false).bounds;
  for (const k of ['w', 'd', 'h'] as const) assert.ok(Math.abs(dressed[k] - bare[k]) <= 2, `bedding changes the ${k}`);
  for (const p of build(undefined, { w: undefined, d: undefined, h: undefined } as never).parts) if (p.color) assert.ok(!white(p.color), `default recipe: a white part (${p.color})`);
});

test('the server draws a model the chat can look at: three views side by side, the bed on a light ground', () => {
  const out = build(recipe({ outline: 'arch', pattern: 'scalloped_channels', arch_rise: 200 }));
  const pic = renderModel(out, (p) => p.color ?? '#8a7a6a');
  assert.deepEqual(pic.views, ['front', 'three-quarter', 'side']);
  assert.ok(pic.width >= 3 * 560 && pic.width < 3 * 560 + 40, `${pic.width} wide`);
  assert.equal(pic.height, 440);
  assert.deepEqual([...pic.png.slice(0, 8)], [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a], 'a PNG');
  assert.ok(pic.png.length > 20_000, 'with a model in it');
});

const PAGE = `<html><body class="catalog-product-view">
<script type="text/x-magento-init">{"[data-gallery-role=gallery-placeholder]":{"mage/gallery/gallery":{"data":[{"img":"https://cdn.example.gumlet.io/media/catalog/product/a/b/bed-plum_1.jpg?width=855","type":"image"},{"img":"https://cdn.example.gumlet.io/media/catalog/product/a/b/bed-plum_2.jpg","type":"image"}]}}}</script>
<script type="text/x-magento-init">{"#product_addtocart_form":{"configurable":{"spConfig":{"attributes":{"93":{"id":"93","code":"color","label":"Color","options":[{"id":"11","label":"Plum","products":["1","2"]},{"id":"12","label":"Persian","products":["3","4"]}]},"164":{"id":"164","code":"size","label":"Size","options":[{"id":"44","label":"Queen","products":["1","3"]},{"id":"45","label":"King","products":["2","4"]}]}},
"optionPrices":{"1":{"oldPrice":{"amount":55429},"finalPrice":{"amount":49886}},"2":{"oldPrice":{"amount":59470},"finalPrice":{"amount":53520}},"3":{"oldPrice":{"amount":55429},"finalPrice":{"amount":49886}},"4":{"oldPrice":{"amount":59470},"finalPrice":{"amount":53520}}},
"images":{"1":[{"img":"https://cdn.example.gumlet.io/media/catalog/product/p/l/plum.jpg"}],"3":[{"img":"https://cdn.example.gumlet.io/media/catalog/product/p/e/persian.jpg"}]}},"jsonConfig":{"attributes":{"93":{"id":"93","code":"color","label":"Color","options":[{"id":"11","label":"Plum","products":["1","2"]},{"id":"12","label":"Persian","products":["3","4"]}]},"164":{"id":"164","code":"size","label":"Size","options":[{"id":"44","label":"Queen","products":["1","3"]},{"id":"45","label":"King","products":["2","4"]}]}},"optionPrices":{"1":{"oldPrice":{"amount":55429},"finalPrice":{"amount":49886}},"2":{"oldPrice":{"amount":59470},"finalPrice":{"amount":53520}},"3":{"oldPrice":{"amount":55429},"finalPrice":{"amount":49886}},"4":{"oldPrice":{"amount":59470},"finalPrice":{"amount":53520}}},"images":{"1":[{"img":"https://cdn.example.gumlet.io/media/catalog/product/p/l/plum.jpg"}],"3":[{"img":"https://cdn.example.gumlet.io/media/catalog/product/p/e/persian.jpg"}]},"productName":"Test bed"},
"jsonSwatchConfig":{"93":{"11":{"type":"1","value":"#7E4751","label":"Plum"},"12":{"type":"2","value":"https://shop.example/swatch/persian.png","label":"Persian"}}}}}}</script>
</body></html>`;

test('a store page gives every size and colour, the swatch colours, a price per size and a photo per colour', () => {
  const p = magento(PAGE, 'https://shop.example/test-bed')!;
  assert.ok(p, 'read');
  assert.deepEqual(p.options.map((o) => o.label), ['Color', 'Size']);
  assert.deepEqual(p.options[0].values, [{ label: 'Plum', hex: '#7e4751' }, { label: 'Persian', image: 'https://shop.example/swatch/persian.png' }]);
  assert.equal(p.variants.length, 4);
  assert.equal(p.variants.find((v) => v.options.Color === 'Persian' && v.options.Size === 'King')!.price, 53520);
  // the image CDN's paths are the store's own media paths
  assert.ok(p.images.every((u) => u.startsWith('https://shop.example/media/catalog/product/')), p.images.join(' '));
  const text = productText(p);
  assert.match(text, /Prices \(the same in every color\): Size Queen: Rs 49,886 \(MRP Rs 55,429\); Size King: Rs 53,520 \(MRP Rs 59,470\)/);
  assert.match(text, /Plum: https:\/\/shop\.example\/media\/catalog\/product\/p\/l\/plum\.jpg/);
  // a category page carries a product's configuration too, but it is not the page's own
  assert.equal(magento(PAGE.replace('catalog-product-view', 'catalog-category-view'), 'https://shop.example/beds'), null);
});

test('photos: the main colour\'s angles first, then other colours, each once', () => {
  const u = (n: string) => `https://shop.example/media/catalog/product/${n}.jpg`;
  const got = pickPhotos([u('plum_1'), u('plum_2'), u('plum_3'), u('plum_1'), u('persian'), u('rust'), u('oak')], 5);
  assert.deepEqual(got, [u('plum_1'), u('plum_2'), u('plum_3'), u('persian'), u('rust')]);
});
