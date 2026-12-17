// every module in words, and finding one by asking (src/describe.mjs, src/search.mjs)
import test from 'node:test';
import assert from 'node:assert/strict';
import { describe, frontsOf, openingOf } from '../src/describe.mjs';
import { buildIndex, readQuestion, search } from '../src/search.mjs';

const mod = (o) => ({ id: 1, name: 'B2DR', remarks: 'Base Cabinet 2 Drawer', more: '', group: 'HomeLane', brands: ['HomeLane'], status: 'live', type: 'Kitchen Base Modules', kind: 'Base', shutters: '2 Drawers', size: { w: [300, 900], h: [550, 750], d: [330, 560], free: { w: true }, step: { w: 1 } }, uses: ['DRAWER UNIT'], features: [], twin: [], ...o });
const built = (fronts, panels = [['Side Panel Left', 'Left Side'], ['Side Panel Right', 'Right Side'], ['Bottom Panel', 'Bottom'], ['Back Panel', 'Back Panel']]) => ({ fronts, panels, legs: 4, construction: 'Base Cabinet' });

test('a description says only what the data says, and reads no price', () => {
  const m = mod({ pricedCities: 12 });
  const d = describe(m, { 1: built([['1st Drawer Facia', 'DF'], ['2nd Drawer Facia', 'DF']]) }, null, null);
  assert.match(d, /two drawer fronts, opened by handle/);
  assert.match(d, /Space: Kitchen, on the floor, under the counter\./);
  assert.match(d, /Carcass: a base box[^.]*, on legs/);
  assert.match(d, /Sizes: Width 300 to 900 mm: made to measure in 1 mm steps\. Height 550 to 750 mm, standard sizes only/);
  assert.doesNotMatch(d, /₹|price|markup|cost/i);
  assert.doesNotMatch(d, /Last year/); // no quote counts, so nothing said about them
});

test('standard widths are given with the step between them; a fixed size is said to be fixed', () => {
  const d = describe(mod({ size: { w: [300, 600], h: [720, 720], d: [560, 560], free: { w: true }, step: { w: 25 }, widths: [300, 400, 500, 600], widthCount: 4 } }), {});
  assert.match(d, /Width 300 to 600 mm: 4 standard widths, 300 to 600 mm every 100 mm; made to measure in 25 mm steps\. Height 720 mm, fixed\. Depth 560 mm, fixed/);
});

test('fronts and openings are read from Nucleus\'s front names', () => {
  assert.deepEqual(openingOf([['Gola Plain Shutter Left', 'GPS']]), ['Gola (handleless channel)']);
  assert.deepEqual(openingOf([['G Profile Plain Shutter', 'GPRPS']]), ['G-profile (handleless grip on the front)']);
  assert.equal(frontsOf([['Gola Lacquered Glass Shutter', 'GLGS']]).made[0], 'lacquered glass');
});

test('a question is read for brand, status, sizes and counts', () => {
  const a = readQuestion('old handleless 2 drawer DC 600 wide');
  assert.equal(a.brand, 'DesignCafe'); assert.equal(a.status, 'notlive');
  assert.deepEqual(a.sizes, [{ k: 'w', v: 600 }]); assert.ok(a.words.includes('2drawer'));
});

test('the module asked for comes first; a size it is not made at rules it out', () => {
  const mods = [mod({}), mod({ id: 2, name: 'W2S', remarks: 'Wall Cabinet 2 Shutter', type: 'Kitchen Wall Modules', kind: 'Wall', shutters: '2 shutter', uses: ['SHUTTER UNIT'] }), mod({ id: 3, name: 'B2DR-DC', group: 'DesignCafe', brands: ['DesignCafe'] })];
  const d = new Map([[1, describe(mods[0], { 1: built([['Drawer Facia', 'DF'], ['Drawer Facia', 'DF']]) })], [2, describe(mods[1], { 2: built([['Plain Shutter Left', 'PS'], ['Plain Shutter Right', 'PS']]) })], [3, describe(mods[2], { 3: built([['Drawer Facia', 'DF'], ['Drawer Facia', 'DF']]) })]]);
  const ix = buildIndex(mods, d);
  assert.equal(search(ix, '2 drawer base unit HomeLane').rows[0].m.name, 'B2DR');
  assert.equal(search(ix, 'two door wall unit').rows[0].m.name, 'W2S');
  assert.equal(search(ix, '2 drawer DC').rows[0].m.name, 'B2DR-DC');
  assert.equal(search(ix, '2 drawer 1200 wide').total, 0);
});
