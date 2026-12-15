// Loop K8: the Gola kitchen wall unit
import test from 'node:test';
import assert from 'node:assert/strict';
import { configs, build, check } from '../src/loops/k8.mjs';
import { WALL } from '../src/rules/kitchen-wall.mjs';

test('every K8 configuration holds every must', () => {
  for (const c of configs()) assert.deepEqual(check(build(c)).filter((r) => !r.ok && r.severity === 'must').map((r) => r.id), [], JSON.stringify(c));
});
test('a Gola wall unit: no channel, no handle, the bottom short of the front', () => {
  const u = build({ layout: '(S|S)', opening: 'Gola', maker: 'hettich', H: 720, W: 800 });
  assert.equal(u.side.L.notches.length, 0); assert.ok(!u.holes.some((h) => h.purpose === 'handle'));
  assert.equal(u.D - u.parts.find((p) => p.id === 'bottom').box[5], WALL.gola.bottomBack);
});
