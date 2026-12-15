// Loop K5: the base units with no bottom panel
import test from 'node:test';
import assert from 'node:assert/strict';
import { configs, build, check } from '../src/loops/k5.mjs';
import { K5 } from '../src/rules/kitchen-nobottom.mjs';
import { RULES } from '../src/rules/kitchen-base.mjs';
import * as K1 from '../src/loops/k1.mjs';

const musts = (u) => check(u).filter((r) => !r.ok && r.severity === 'must');

test('every K5 configuration holds every must', () => {
  const cs = configs(); assert.ok(cs.length > 5000);
  for (const c of cs) assert.deepEqual(musts(build(c)).map((r) => r.id), [], JSON.stringify(c));
});
test('no bottom, no back: sides to 10 mm off the floor, no legs, two upright rails at the rear', () => {
  const u = build({ box: 'nbb', layout: '(S|S)', opening: 'Handle', maker: 'hettich', H: 784, W: 900 });
  assert.ok(!u.parts.some((p) => p.id === 'bottom' || p.role === 'back'));
  assert.equal(u.sideFrom, -RULES.box.legs + K5.floorGap); assert.equal(u.legs.length, 0);
  for (const id of ['backRailT', 'backRailB']) { const p = u.parts.find((x) => x.id === id); assert.ok(p.upright); assert.equal(p.box[4] - p.box[1], K5.backRail.h); }
  assert.equal(u.shelves.length, 0);
});
test('the cylinder unit keeps its back to the floor and its fronts over the plinth', () => {
  const u = build({ box: 'cylinder', layout: 'S', opening: 'Handle', maker: 'hettich', H: 700, W: 500, hand: 'L' });
  const back = u.parts.find((p) => p.role === 'back');
  assert.ok(back); assert.equal(back.box[1], u.sideFrom); assert.ok(u.fronts.every((f) => f.y0 >= 0));
});
test('the sink unit with rails for a bottom stands on legs; the frame is 300 mm deep', () => {
  const s = build({ box: 'sink', layout: '(S|S)', opening: 'Handle', maker: 'hettich', H: 784, W: 900 });
  assert.ok(s.parts.some((p) => p.id === 'bottomF') && s.parts.some((p) => p.id === 'bottomR') && s.legs.length > 0);
  const f = build({ box: 'frame', layout: 'S', opening: 'Handle', maker: 'hettich', H: 784, W: 500, hand: 'L' });
  assert.equal(f.D, K5.frame.D); assert.ok(f.parts.some((p) => p.id === 'top'));
});
test('a bottom drawer front to the floor hangs below its box, the box on the lowest grid line', () => {
  const u = build({ box: 'nbb', layout: '[D/D/D]g', opening: 'Handle', maker: 'hettich-actro', H: 700, W: 600 });
  const low = [...u.drawers].sort((a, b) => a.y0 - b.y0)[0];
  assert.ok(low.y0 < 0 && low.box.y0 >= u.sideFrom);
});
test('no bottom changes nothing on K1', () => {
  const a = K1.build({ layout: '(S|S)', opening: 'Handle', maker: 'hettich', H: 700, W: 800, shelves: 1 });
  assert.equal(a.bottom, 'panel'); assert.equal(a.sideFrom, 0); assert.ok(a.parts.some((p) => p.id === 'bottom'));
});
