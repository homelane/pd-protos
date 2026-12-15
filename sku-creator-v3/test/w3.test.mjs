// Loop W3: the sliding wardrobe, bare boxes bolted together with tracks and doors
import test from 'node:test';
import assert from 'node:assert/strict';
import { configs, build, check } from '../src/loops/w3.mjs';
import { layInternals, plansFor } from '../src/internals.mjs';

test('every W3 configuration holds every must', () => {
  for (const c of configs()) assert.deepEqual(check(build(c)).filter((r) => !r.ok && r.severity === 'must').map((r) => r.id), [], JSON.stringify(c));
});
test("inset doors are Nucleus's: inside the outer sides, 25 overlap, the inside height less 30, in two lanes", () => {
  const s = build({ layout: '2', opening: 'Inset', maker: 'hettich', H: 2000, W: 1800, D: 600 });
  const [a, b] = s.slides; assert.equal(a.x0, 16); assert.equal(b.x0 + b.w, 1800 - 16);
  assert.equal(Math.round((a.x0 + a.w - b.x0) * 10) / 10, 25); assert.equal(a.h, 2000 - 32 - 30); assert.notEqual(a.lane, b.lane);
});
test('one box a door, bolted through on matching holes, the tracks screwed into each', () => {
  const s = build({ layout: '3', opening: 'Inset', maker: 'hafele', H: 2128, W: 3000, D: 600 });
  assert.deepEqual(s.boxes.map((b) => b.w), [1000, 1000, 1000]);
  assert.equal(s.boxes[0].u.side.R.holes.filter((h) => h.purpose === 'box connector').length, 4);
  assert.ok(s.boxes.every((b) => b.u.holes.filter((h) => h.purpose === 'track screw').length >= 4));
});
test("the internals keep behind the doors' lanes", () => {
  const s = build({ layout: '2', opening: 'Inset', maker: 'hettich', H: 2000, W: 1800, D: 600 }), u = s.boxes[0].u;
  assert.ok(plansFor(u).includes('hang'));
  const int = layInternals(u, ['hang']); assert.ok(int.parts.filter((p) => p.role === 'shelf' || p.role === 'adjustable shelf').every((p) => p.box[5] <= s.lanes.back + 0.5));
});
