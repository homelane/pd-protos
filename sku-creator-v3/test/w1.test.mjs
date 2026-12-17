// Loop W1: the loft
import test from 'node:test';
import assert from 'node:assert/strict';
import { configs, build, check } from '../src/loops/w1.mjs';

test('every W1 configuration holds every must', () => {
  for (const c of configs()) assert.deepEqual(check(build(c)).filter((r) => !r.ok && r.severity === 'must').map((r) => r.id), [], JSON.stringify(c));
});
test('a loft on a wardrobe sits on it: no hangers, 4 screws down; over the kitchen it hangs', () => {
  const on = build({ layout: '(S|S)', opening: 'Handle', maker: 'hettich', H: 720, W: 900, D: 560, on: 'wardrobe', top: 0, shelves: 1 });
  assert.equal(on.hangers.length, 0); assert.equal(on.holes.filter((h) => h.purpose === 'seat screw').length, 4);
  const hung = build({ layout: 'S', opening: 'Handle', maker: 'hettich', H: 400, W: 600, D: 330, on: 'wall', top: 0, hand: 'L', shelves: 0 });
  assert.equal(hung.hangers.length, 2); assert.ok(!hung.parts.some((p) => p.role === 'back'));
});
test("a top filler shortens the shutters and spans the top; push to open puts a latch at each door's free edge", () => {
  const u = build({ layout: '(S|S)', opening: 'Push', maker: 'hettich', H: 912, W: 900, D: 560, on: 'wardrobe', top: 100, shelves: 1 });
  const fill = u.fronts.find((f) => f.kind === 'filler'), doors = u.fronts.filter((f) => f.kind === 'door');
  assert.ok(fill.y0 + fill.h >= u.H - 1 && doors.every((d) => d.y0 + d.h <= fill.y0));
  assert.equal(u.latches.length, 2); assert.ok(!u.holes.some((h) => h.purpose === 'handle'));
});
