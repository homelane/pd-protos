// Near-identical carcasses merge into one family (PD, 26 Nov 2026); what is inside the box does not split a family; a
// different plinth, kind or size range does.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { familiesOf, sameBox } from '../src/families.mjs';

// a 600 x 720 x 560 box: two sides, a bottom, a back; [name, type, board, w, h, d, x, y, z, inside]
const box = (o = 0) => [['L', 'Left Side', 18, 18, 720, 560, 0, 0, 0, 0], ['R', 'Right Side', 18, 18, 720, 560, 582, 0, 0, 0], ['B', 'Bottom', 18, 564, 18, 560 + o, 18, 0, 0, 0], ['K', 'Back Panel', 9, 564, 702, 9, 18, -551, 18, 0]];
const shelf = ['S', 'Horizontal Fixed Shelf', 18, 564, 18, 540, 18, 0, 360, 1];
const b = (key, std, o = {}) => ({ carcassKey: key, frontKey: 'f', std, panels: std, flags: { legs: true }, legs: 4, skirt: null, construction: `C${key}`, size: { W: 600, H: 720, D: 560 }, ...o });
const m = (id, kind = 'Base', d = [560, 560]) => ({ id, name: `M${id}`, kind, size: { w: [300, 900], h: [720, 720], d } });

test('two boxes a few millimetres apart are the same box; one a panel short is not', () => {
  assert.equal(sameBox(box(), box(12)), true);
  assert.equal(sameBox(box(), box(40)), false);
  assert.equal(sameBox(box(), box().slice(1)), false);
});
test('near-identical carcasses, and ones that differ only inside, are one family', () => {
  const { list, of } = familiesOf([m(1), m(2), m(3)], { 1: b('a', box()), 2: b('b', box(10)), 3: b('c', [...box(), shelf]) });
  assert.equal(list.length, 1);
  assert.equal(list[0].carcasses, 3);
  assert.equal(of.get(1), of.get(3));
});
test('a different plinth, kind or depth range keeps a family of its own', () => {
  const { list } = familiesOf([m(1), m(2), m(3, 'Wall'), m(4, 'Base', [430, 430])], {
    1: b('a', box()), 2: b('b', box(), { flags: {}, legs: 0, skirt: 100 }), 3: b('c', box()), 4: b('d', box()) });
  assert.equal(list.length, 4);
});
