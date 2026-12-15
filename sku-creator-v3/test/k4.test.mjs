// Loop K4: the sink and hob units, on the base box with upright top rails
import test from 'node:test';
import assert from 'node:assert/strict';
import { configs, build, check } from '../src/loops/k4.mjs';
import { UPRIGHT } from '../src/rules/kitchen-sink.mjs';
import * as K1 from '../src/loops/k1.mjs';

const musts = (u) => check(u).filter((r) => !r.ok && r.severity === 'must');

test('every K4 configuration holds every must', () => {
  const cs = configs(); assert.ok(cs.length > 2000);
  for (const c of cs) assert.deepEqual(musts(build(c)).map((r) => r.id), [], JSON.stringify(c));
});
test('a sink unit: upright rails, no back, a rear rail on the bottom, no groove, no shelves', () => {
  for (const opening of ['Handle', 'G-profile', 'Gola']) {
    const u = build({ layout: '(S|S)', opening, maker: 'hettich', H: 784, W: 1200 });
    assert.equal(u.back, 'none'); assert.ok(!u.parts.some((p) => p.role === 'back'));
    for (const id of ['railF', 'railR', 'railB']) { const p = u.parts.find((x) => x.id === id); assert.ok(p.upright); assert.equal(p.box[4] - p.box[1], UPRIGHT.rail.h); }
    assert.equal(u.side.L.groove.depth, 0); assert.equal(u.shelvesMax, 0); assert.equal(u.shelves.length, 0);
  }
});
test("a hob unit: a back, a 50 mm front rail, every drawer box under it", () => {
  for (const opening of ['Handle', 'Gola']) for (const H of [752, 848]) {
    const u = build({ layout: '[D/D/D]g', opening, maker: 'hettich-actro', H, W: 900 }), f = u.parts.find((p) => p.id === 'railF');
    assert.equal(u.back, 'back'); assert.equal(f.box[4] - f.box[1], UPRIGHT.hobFront.h);
    for (const d of u.drawers) { assert.ok(d.box.y0 + d.box.h <= f.box[1] - 3); assert.ok(Math.abs(d.shift) <= 32); }
  }
});
test('the upright rails change nothing on K1', () => {
  const a = K1.build({ layout: '(S|S)', opening: 'Handle', maker: 'hettich', H: 700, W: 800, shelves: 1 });
  assert.equal(a.top, 'rails'); assert.equal(a.back, 'back'); assert.ok(!a.parts.some((p) => p.upright));
});
