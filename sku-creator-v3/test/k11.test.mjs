// Loop K11: the wall lift-ups
import test from 'node:test';
import assert from 'node:assert/strict';
import { configs, build, check } from '../src/loops/k11.mjs';

test('every K11 configuration holds every must', () => {
  for (const c of configs()) assert.deepEqual(check(build(c)).filter((r) => !r.ok && r.severity === 'must').map((r) => r.id), [], JSON.stringify(c));
});
test('a lift is picked by its power factor; a heavier front takes a stronger one', () => {
  const a = build({ layout: 'T', opening: 'Handle', maker: 'hettich', H: 336, W: 450 }), b = build({ layout: 'T', opening: 'Handle', maker: 'hettich', H: 400, W: 900 });
  assert.equal(a.lift.type, 'stay'); assert.ok(b.lift.pf > a.lift.pf); assert.ok(b.lift.range[0] >= a.lift.range[0]);
});
test('a bi-fold: two fronts joined by middle hinges, 3 over 800 mm', () => {
  const u = build({ layout: 'TT', opening: 'Handle', maker: 'hettich', H: 720, W: 900 });
  assert.equal(u.lift.type, 'bifold'); assert.equal(u.lift.fold, 3);
});
