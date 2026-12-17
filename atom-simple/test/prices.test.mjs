// Each module's prices (src/prices.mjs): from Atom's module pricing, totals only, split into structure and facade and
// internals; a module with no markup (DesignCafe's) has a cost but no list price.
import test from 'node:test';
import assert from 'node:assert/strict';
import { buildPrices } from '../src/prices.mjs';

const row = ['W', 'H', 'D', 'box', 'inner', 'accessory', 'drawer', 'drawer front', 'front', 'filler', 'box cost', 'inner cost', 'accessory cost', 'drawer cost', 'drawer front cost', 'front cost', 'filler cost', 'frontSqft', 'known inner', 'known front'];
const r = (w) => [w, 700, 560, 100, 10, 20, 30, 40, 50, 5, 11, 2, 3, 4, 5, 6, 1, 2.5, 9, 9];
test('totals by size, split the way the Modules pages split a module', () => {
  const out = buildPrices({ made: 'x', version: 'v', city: 'c', config: 'ref, V2 boq.ts TODAY', row, structures: [{ modules: [
    { id: 1, brand: 'HL', priced: true, markup: 9.9, ladder: [r(300), r(600)], small: r(300), large: r(600) },
    { id: 2, brand: 'DC', priced: false, markup: null, ladder: [r(400)] },
  ] }] });
  // structure and facade: box 100 + drawer 30 + drawer front 40 + front 50 + filler 5 (a drawer whole, its box with its
  // front: PD, 3 Dec 2026); internals: inner 10 + accessory 20
  assert.deepEqual(out.modules[1].steps[0], [300, 700, 560, 225, 30, 27, 5]);
  assert.equal(out.modules[2].steps[0][3], null, 'no markup, no list price'); assert.equal(out.modules[2].steps[0][5], 27, 'but a cost');
  assert.equal(out.config, 'ref'); assert.ok(!JSON.stringify(out).includes('9.9'), 'no markup goes into the file');
  assert.deepEqual(Object.keys(out.modules[1]).sort(), ['b', 'l', 'large', 'small', 'steps']);
});
