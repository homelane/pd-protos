// Extended like for like: what makes one structure, and how facades are listed.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { structures } from '../src/structures.mjs';

const mod = (id, group, w = [300, 900]) => ({ id, name: `M${id}`, group, status: 'live', kind: 'Base', remarks: '', size: { w, h: [720, 720], d: [560, 560] } });
// [name, type, board, w, h, d, x, y, z, inside]
const box = (extra = []) => [
  ['Left Side', 'Left Side', 18, 18, 720, 560, 0, 0, 0, 0], ['Right Side', 'Right Side', 18, 18, 720, 560, 582, 0, 0, 0],
  ['Bottom', 'Bottom', 18, 564, 18, 560, 18, 0, 0, 0], ['Back Panel', 'Back Panel', 8, 564, 702, 8, 18, 0, 18, 0], ...extra,
];
const built = (std, fronts = []) => ({ std, frontSizes: fronts, construction: 'Base' });

test('the same box in both brands is one structure, whatever is inside, the skirting or the sizes', () => {
  const mods = [mod(1, 'HomeLane'), mod(2, 'DesignCafe', [600, 1200]), mod(3, 'DesignCafe')];
  const b = {
    1: built(box([['Shelf', 'Shelf', 18, 564, 18, 540, 18, 0, 300, 1]])),
    2: built(box([['Skirting', 'Other', 18, 600, 100, 18, 0, 0, -100, 0]])),
    3: built(box().map((p, i) => (i === 0 ? [...p.slice(0, 3), 30, ...p.slice(4)] : p))), // a side 12 mm thicker: near-identical
  };
  const r = structures(mods, b);
  assert.equal(r.counts.structures, 1);
  assert.equal(r.structures[0].brand, 'both');
  assert.equal(r.structures[0].DesignCafe.length, 2);
});
test('a box with a top is a different structure', () => {
  const r = structures([mod(1, 'HomeLane'), mod(2, 'DesignCafe')], { 1: built(box()), 2: built(box([['Top', 'Top', 18, 564, 18, 560, 18, 0, 702, 0]])) });
  assert.equal(r.counts.structures, 2);
  assert.deepEqual([r.counts.HomeLane, r.counts.DesignCafe, r.counts.both], [1, 1, 0]);
});
test('a facade is listed once per front type, with its brands and the sizes it comes in', () => {
  const r = structures([mod(1, 'HomeLane'), mod(2, 'DesignCafe')], {
    1: built(box(), [['Plain Shutter Left', 'PS', 148, 448, 700, 700], ['Filler', 'FL', 30, 75, 700, 700]]),
    2: built(box(), [['Plain Shutter', 'PS', 298, 598, 700, 700]]),
  });
  const ps = r.facades.find((f) => f.type === 'PS'), fl = r.facades.find((f) => f.type === 'FL');
  assert.equal(ps.brand, 'both');
  assert.deepEqual(ps.w, [148, 598]);
  assert.equal(fl.role, 'filler');
  assert.equal(fl.brand, 'HomeLane');
});
