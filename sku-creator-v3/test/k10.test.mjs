// Loop K10: the wall corner units
import test from 'node:test';
import assert from 'node:assert/strict';
import { configs, build, check } from '../src/loops/k10.mjs';

test('every K10 configuration holds every must', () => {
  for (const c of configs()) assert.deepEqual(check(build(c)).filter((r) => !r.ok && r.severity === 'must').map((r) => r.id), [], JSON.stringify(c));
});
test("the wall L: Nucleus's leaves (W - D - 2 and W - D - 22), hung, no legs", () => {
  const u = build({ layout: 'L', opening: 'Handle', maker: 'hettich', H: 592, W: 700, shelves: 1 });
  assert.deepEqual(u.fronts.map((f) => f.w), [368, 348]); assert.equal(u.legs.length, 0);
  assert.equal(u.holes.filter((h) => h.purpose === 'hanger screw').length, 4);
});
test('the wall blind corner mirrors: the door hinged away from the blind part', () => {
  const l = build({ layout: 'B:S', opening: 'Handle', maker: 'hettich', H: 592, W: 750, hand: 'L' }), r = build({ layout: 'B:S', opening: 'Handle', maker: 'hettich', H: 592, W: 750, hand: 'R' });
  assert.equal(l.doors[0].hinge, 'R'); assert.equal(r.doors[0].hinge, 'L'); assert.equal(l.doors[0].w, r.doors[0].w);
});
