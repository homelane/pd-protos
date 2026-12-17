// Loop W4: the storage unit
import test from 'node:test';
import assert from 'node:assert/strict';
import { configs, build, check, coverage, makersFor, layouts } from '../src/loops/w4.mjs';

test('every W4 configuration holds every must', () => {
  for (const c of configs()) assert.deepEqual(check(build(c)).filter((r) => !r.ok && r.severity === 'must').map((r) => r.id), [], JSON.stringify(c));
});
test("a storage unit stands on W2's plinth with K1's flat top rails and a back", () => {
  const u = build({ layout: '(S|S)', opening: 'Handle', maker: 'hettich', H: 400, W: 900, D: 430 });
  assert.ok(u.parts.filter((p) => p.role === 'side').every((p) => p.box[1] === -100));
  assert.ok(u.parts.some((p) => p.role === 'plinth')); assert.equal(u.legs.length, 0);
  assert.ok(['railF', 'railR', 'bottom', 'back'].every((id) => u.parts.some((p) => p.id === id)));
  assert.equal(u.top, 'rails');
});
test('an open unit, and open over drawers, takes a full top; a fixed shelf closes the drawer in', () => {
  const o = build({ layout: 'O', opening: 'None', maker: 'hettich', H: 784, W: 600, D: 430, shelves: 2 });
  assert.equal(o.top, 'full'); assert.equal(o.shelves.filter((s) => s.fit).length, 2);
  const d = build({ layout: '[D]O', opening: 'Handle', maker: 'hettich', H: 400, W: 600, D: 430 });
  assert.equal(d.top, 'full'); assert.ok(d.shelfOver);
});
test('a drawer unit is made only with a maker whose runner fits its depth', () => {
  const D = layouts().find((l) => l.key === 'D');
  assert.deepEqual(makersFor(D, 430), ['hettich', 'hettich-avantech', 'hafele']);
  assert.ok(makersFor(D, 560).includes('tyrox'));
  const u = build({ layout: 'D', opening: 'Handle', maker: 'hettich', H: 208, W: 600, D: 430 });
  assert.equal(u.runnerLength, 350);
});
test('push to open: a latch behind each door, no handles', () => {
  const u = build({ layout: '[D/S]', opening: 'Push', maker: 'hettich', H: 816, W: 600, D: 430, hand: 'R' });
  assert.equal(u.latches.length, 1); assert.ok(!u.holes.some((h) => h.purpose === 'handle'));
  assert.ok(check(u).find((r) => r.id === 'W4.open').ok);
});
test("every module sent to the storage box has a call, the Gola ones not covered", () => {
  const cov = coverage();
  assert.ok(cov.every((c) => c.status));
  assert.ok(cov.filter((c) => /^Gola-/.test(c.code)).every((c) => c.status === 'not covered'));
  assert.equal(cov.find((c) => c.code === 'B2S-S').layout, '(S|S)');
});
