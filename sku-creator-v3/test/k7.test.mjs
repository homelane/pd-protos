// Loop K7: the kitchen wall unit
import test from 'node:test';
import assert from 'node:assert/strict';
import { configs, build, check } from '../src/loops/k7.mjs';
import { WALL } from '../src/rules/kitchen-wall.mjs';
import * as K1 from '../src/loops/k1.mjs';

const musts = (u) => check(u).filter((r) => !r.ok && r.severity === 'must');
test('every K7 configuration holds every must', () => {
  const cs = configs(); assert.ok(cs.length > 2000);
  for (const c of cs) assert.deepEqual(musts(build(c)).map((r) => r.id), [], JSON.stringify(c));
});
test('a wall unit hangs: no legs, two hangers, a full top and bottom, the handle low', () => {
  const u = build({ layout: 'S', opening: 'Handle', maker: 'hettich', H: 592, W: 500, hand: 'L', shelves: 1 });
  assert.equal(u.legs.length, 0); assert.equal(u.hangers.length, 2); assert.equal(u.D, WALL.D);
  assert.ok(u.parts.some((p) => p.id === 'top') && u.parts.some((p) => p.id === 'bottom'));
  const hy = u.holes.filter((h) => h.purpose === 'handle').map((h) => h.at[1]);
  assert.ok(Math.min(...hy) - u.fronts[0].y0 <= WALL.handleFromBottom + 0.5);
});
test('a G-profile runs under a wall shutter; glass shutters are flagged; an open unit has its back on rails', () => {
  const g = build({ layout: 'S', opening: 'G-profile', maker: 'hettich', H: 720, W: 500, hand: 'L' });
  assert.ok(g.gprofiles.every((p) => p.under && p.y1 <= g.fronts[0].y0 + 0.01));
  const a = build({ layout: '(A|A)', opening: 'Handle', maker: 'hafele', H: 592, W: 800 });
  assert.ok(a.fronts.every((f) => f.glass));
  const o = build({ layout: 'O', opening: 'None', maker: 'hettich', H: 592, W: 600, shelves: 2 });
  assert.ok(['backRailT', 'backRailB', 'backPanel'].every((id) => o.parts.some((p) => p.id === id))); assert.equal(o.shelves.length, 2);
});
test('the wall box changes nothing on K1', () => {
  const a = K1.build({ layout: 'S', opening: 'Handle', maker: 'hettich', H: 752, W: 500, hand: 'L', shelves: 1 });
  assert.ok(!a.wall && a.legs.length > 0 && !(a.hangers ?? []).length);
});
