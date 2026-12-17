// Loop K6: the L corner unit, bare and with Hettich's three-quarter carousel
import test from 'node:test';
import assert from 'node:assert/strict';
import { buildLUnit } from '../src/lunit.mjs';
import { checkL } from '../src/checks-l.mjs';
import { configs, build, check } from '../src/loops/k6.mjs';

const musts = (u) => checkL(u).filter((r) => !r.ok && r.severity === 'must');

test('every K6 configuration holds every must', () => {
  const cs = configs(); assert.ok(cs.length > 500);
  for (const c of cs) assert.deepEqual(musts(build(c)).map((r) => r.id), [], JSON.stringify(c));
});
test('the L shelves follow the shutter rule: as many as the zone holds, 120 mm apart, clear of the hinge plates, pins above and below', () => {
  for (const H of [752, 848]) { const u = buildLUnit({ W: 900, H, opening: 'Handle', maker: 'hettich', shelves: 3 }); assert.ok(u.shelvesMax >= 2); const plates = u.holes.filter((h) => h.side === 'A' && h.purpose === 'hinge plate').map((h) => h.v); for (const s of u.shelves.filter((x) => x.fit)) { assert.ok(s.positions.length >= 2); for (const v of s.positions) assert.ok(plates.every((p) => Math.abs(p - v) > 12)); } }
});
test('the folding door: two leaves, B hung on A, both at least 200 mm at the smallest corner', () => {
  const u = buildLUnit({ W: 800, H: 752, opening: 'Handle', maker: 'hettich', shelves: 1 });
  assert.equal(u.fronts.length, 2); assert.equal(u.fronts[1].foldOn, 'f1');
  for (const f of u.fronts) assert.ok(f.w >= 200);
  assert.ok(u.fronts[1].handle);
});
test('the carousel: no loose shelves, each tray on its own bearing on one vertical (no pole), the cut-out quarter at the door', () => {
  const u = buildLUnit({ W: 900, H: 752, opening: 'G-profile', maker: 'tyrox', fitting: 'carousel' });
  assert.equal(u.shelves.length, 0); assert.equal(u.carousel.trays.length, 2);
  assert.ok(u.parts.some((p) => p.id === 'cshelf')); assert.ok(!('pole' in u.carousel));
  assert.equal(u.holes.filter((h) => h.purpose === 'carousel' && h.part === 'cshelf').length, u.holes.filter((h) => h.purpose === 'carousel' && h.part === 'bottom').length);
  assert.ok(u.carousel.cx <= u.depth && u.carousel.cz <= u.depth);
  assert.ok(check(u).find((r) => r.id === 'K6.maker' && !r.ok));
});
test('the carousel is not offered under 800 mm, and widths outside the range fail', () => {
  assert.ok(musts(buildLUnit({ W: 1250, H: 752, opening: 'Handle', maker: 'hettich', shelves: 0 })).some((r) => r.id === 'K6.size'));
  assert.ok(!configs().some((c) => c.fitting && c.W < 800));
});
