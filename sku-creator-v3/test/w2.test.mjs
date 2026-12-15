// Loop W2: the hinged wardrobe
import test from 'node:test';
import assert from 'node:assert/strict';
import { configs, build, check } from '../src/loops/w2.mjs';

test('every W2 configuration holds every must', () => {
  for (const c of configs()) assert.deepEqual(check(build(c)).filter((r) => !r.ok && r.severity === 'must').map((r) => r.id), [], JSON.stringify(c));
});
test('a wardrobe stands on its plinth: sides to the floor, a plinth board screwed up, no legs', () => {
  const u = build({ layout: '(S|S)', opening: 'Handle', maker: 'hettich', H: 2000, W: 900, D: 560 });
  assert.ok(u.parts.filter((p) => p.role === 'side').every((p) => p.box[1] === -100));
  assert.ok(u.parts.some((p) => p.role === 'plinth')); assert.equal(u.legs.length, 0);
  assert.equal(u.holes.filter((h) => h.purpose === 'plinth screw').length, 3);
});
test("the wardrobe box is bare: no shelves, no rail (its internals are loop WI's)", () => {
  const u = build({ layout: '(S|S)', opening: 'Handle', maker: 'hettich', H: 2000, W: 900, D: 560 });
  assert.ok(!u.parts.some((p) => p.role === 'adjustable shelf' || p.role === 'fitting' || p.role === 'shelf'));
  assert.ok(!u.side.L.holes.some((h) => h.purpose === 'shelf pin' || h.purpose === 'rail bracket'));
});
test('drawers under the doors are closed over by a fixed shelf; the door handle stays in reach', () => {
  const u = build({ layout: '[D/D]S', opening: 'Handle', maker: 'hettich', H: 2000, W: 500, D: 560, hand: 'L' });
  assert.ok(u.tall.fixed.some((f) => f.why === 'over the drawers'));
  const r = check(u).find((x) => x.id === 'W2.reach'); assert.ok(r.ok, r.what);
});
