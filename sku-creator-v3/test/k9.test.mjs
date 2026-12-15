// Loop K9: the wall unit open underneath
import test from 'node:test';
import assert from 'node:assert/strict';
import { configs, build, check } from '../src/loops/k9.mjs';

test('every K9 configuration holds every must', () => {
  for (const c of configs()) assert.deepEqual(check(build(c)).filter((r) => !r.ok && r.severity === 'must').map((r) => r.id), [], JSON.stringify(c));
});
test('open underneath: no back, no bottom panel, a rear rail for one, two upright rails, no shelf', () => {
  const u = build({ layout: 'S', opening: 'Handle', maker: 'hettich', H: 720, W: 600, hand: 'L' });
  assert.ok(!u.parts.some((p) => p.id === 'bottom' || p.role === 'back'));
  assert.ok(['bottomR', 'backRailT', 'backRailB'].every((id) => u.parts.some((p) => p.id === id)));
  assert.equal(u.shelves.length, 0);
});
