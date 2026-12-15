// HomeLane against DesignCafe (PD, 26 Nov 2026): the same unit, partly similar, standalone; made on construction, not names.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { familiesOf } from '../src/families.mjs';
import { opening, role, sameness } from '../src/sameness.mjs';

const box = [['L', 'Left Side', 18, 18, 720, 560, 0, 0, 0, 0], ['R', 'Right Side', 18, 18, 720, 560, 582, 0, 0, 0], ['B', 'Bottom', 18, 564, 18, 560, 18, 0, 0, 0], ['K', 'Back Panel', 9, 564, 702, 9, 18, -551, 18, 0]];
const two = [['S1', 'PS', 298, 716, 1, 2], ['S2', 'PS', 298, 716, 301, 2]];
const drawers = [['D1', 'DF', 596, 356, 2, 2], ['D2', 'DF', 596, 356, 2, 360]];
const b = (key, fronts, o = {}) => ({ carcassKey: key, frontKey: JSON.stringify(fronts), std: box, panels: box, stdFronts: fronts, fronts, flags: { legs: true }, legs: 4, skirt: null, construction: 'Base', size: { W: 600, H: 720, D: 560 }, ...o });
const m = (id, name, group, kind = 'Base') => ({ id, name, group, status: 'live', kind, remarks: '', size: { w: [300, 900], h: [720, 720], d: [560, 560] } });

test('a front type is read as the kind of front, and the handle system as how it opens', () => {
  assert.equal(role('GPRDF'), 'drawer'); assert.equal(role('GLGS'), 'glass shutter'); assert.equal(role('POPS'), 'shutter');
  assert.equal(opening({ stdFronts: [['x', 'GPRPS']] }), 'G-profile handle'); assert.equal(opening({ stdFronts: [['x', 'POPS']] }), 'push to open');
});
test('the same carcass and fronts in both brands is the same unit, whatever the names', () => {
  const mods = [m(1, 'B2S', 'HomeLane'), m(2, 'XYZ-DC', 'DesignCafe'), m(3, 'B2DR', 'HomeLane'), m(4, 'WALL', 'DesignCafe', 'Wall')];
  const built = { 1: b('a', two), 2: b('a', two), 3: b('a', drawers), 4: b('w', two) };
  const r = sameness(mods, built, familiesOf(mods, built));
  assert.equal(r.same.length, 1);
  assert.deepEqual(r.same[0].pair, [1, 2]);
  assert.match(r.same[0].why.at(-1), /Named differently/);
  assert.equal(r.partial.length, 1, 'the drawer unit shares the carcass: partly similar');
  assert.match(r.partial[0].differ.join(' '), /Fronts: 2 drawers against 2 shutters/);
  assert.deepEqual(r.standalone.map((x) => x.id), [4], 'a wall unit with nothing on the other side is standalone');
});
