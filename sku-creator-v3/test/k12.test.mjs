// Loop K12: the kitchen tall unit
import test from 'node:test';
import assert from 'node:assert/strict';
import { configs, build, check } from '../src/loops/k12.mjs';
import { TALL } from '../src/rules/kitchen-tall.mjs';

test('every K12 configuration holds every must', () => {
  for (const c of configs()) assert.deepEqual(check(build(c)).filter((r) => !r.ok && r.severity === 'must').map((r) => r.id), [], JSON.stringify(c));
});
test('a pantry: a fixed shelf near the middle, clear of the hinges; 5 hinges at 2,032', () => {
  const u = build({ layout: 'S', opening: 'Handle', maker: 'hettich', H: 2032, W: 600, hand: 'L', shelves: 4 });
  assert.equal(u.tall.fixed.length, 1); assert.ok(Math.abs(u.tall.fixed[0].g - u.H / 2) < 160); assert.equal(u.doors[0].hinges.length, 5);
});
test('an oven and microwave housing: niches big enough, open at the back, the back in two', () => {
  const u = build({ layout: 'OVM', opening: 'Handle', maker: 'hettich', H: 1936, W: 600, shelves: 1 });
  const [o, m] = u.tall.appliances;
  assert.ok(o.h >= TALL.bays.oven.min && m.h >= TALL.bays.microwave.min);
  assert.deepEqual(u.parts.filter((p) => p.role === 'back').map((p) => p.id), ['backLow', 'backHigh']);
  assert.ok(u.parts.filter((p) => p.role === 'back').every((p) => p.box[4] <= o.y0 + 0.01 || p.box[1] >= m.y0 + m.h - 0.01));
});
test('a full-height door has its handle where a hand reaches it', () => {
  const u = build({ layout: 'S', opening: 'Handle', maker: 'hettich', H: 2032, W: 450, hand: 'R', shelves: 0 });
  assert.ok(Math.max(...u.holes.filter((h) => h.purpose === 'handle').map((h) => h.at[1])) + 100 <= TALL.reach);
});
