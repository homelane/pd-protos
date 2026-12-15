// Loop K3: the kitchen base unit with a Gola channel, on K1's box and K2's full-top box
import test from 'node:test';
import assert from 'node:assert/strict';
import { configs, build, check, layouts } from '../src/loops/k3.mjs';
import { GOLA } from '../src/rules/kitchen-gola.mjs';
import * as K1 from '../src/loops/k1.mjs';

const musts = (u) => check(u).filter((r) => !r.ok && r.severity === 'must');
const L = (k) => layouts().find((l) => l.key === k);

test('every K3 configuration holds every must', () => {
  const cs = configs(); assert.ok(cs.length > 5000);
  for (const c of cs) assert.deepEqual(musts(build(c)).map((r) => r.id), [], JSON.stringify(c));
});
test('the 3-drawer stack: an L channel at the top and a C channel under each of the top two drawers (PD: add a C channel)', () => {
  for (const H of [752, 848]) {
    const u = build({ layout: '[D/D/D]g', opening: 'Gola', maker: 'hettich', H, W: 600 });
    assert.deepEqual(u.channels.map((c) => c.kind).sort(), ['C', 'C', 'L']);
    for (const c of u.channels) assert.ok(c.y1 - c.y0 >= GOLA.grip.min, `${c.kind} ${c.y0}-${c.y1}`);
    assert.ok(L('[D/D/D]g').openings.Gola.changed);
  }
});
test('the sides are notched at every channel, the rail and the top stand back behind the L channel', () => {
  const u = build({ layout: '[D/D]e', opening: 'Gola', maker: 'hettich', H: 784, W: 600 });
  for (const s of ['L', 'R']) assert.equal(u.side[s].notches.length, u.channels.length);
  assert.equal(u.parts.find((p) => p.id === 'railF').box[5], u.D - GOLA.top.depth);
  const f = build({ layout: 'P', opening: 'Gola', maker: 'hettich', H: 752, W: 300 });
  assert.equal(f.parts.find((p) => p.id === 'top').box[5], f.D - GOLA.top.depth);
  assert.equal(f.fronts[0].kind, 'pullout');
});
test('the Gola box changes nothing on K1: the same unit with handles is as it was', () => {
  const a = K1.build({ layout: 'S', opening: 'Handle', maker: 'hettich', H: 752, W: 450, shelves: 1 });
  assert.equal(a.channels.length, 0); assert.equal(a.golaBack, 0);
  assert.equal(a.parts.find((p) => p.id === 'railF').box[5], a.D);
});
