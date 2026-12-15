// A model's bytes depend only on its geometry: the same unit exported twice is the same file. SpaceCraft addresses a
// model by a hash of its bytes (data/models/<id>.glb?h=...), so a file that changed on every export gave every model
// a new address on every release and made two exports impossible to compare. The names inside a GLB were each part's
// id, which comes from a counter that runs on across the whole process; they are now the part's place in the model.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { getGenerator, resolveParams, type GeometryIR } from '@sku/core';
import { irToGlb } from '../glb.js';

const colour = (p: { color?: string }) => p.color ?? '#9c8162';
const make = (key: string, over: Record<string, string | number | boolean> = {}): GeometryIR => {
  const g = getGenerator(key)!;
  return g.build({ dims: { w: 0, d: 0, h: 0 }, params: resolveParams(g.params, over) });
};

test('the same geometry built again, later in the process, exports the same bytes', async () => {
  for (const [key, over] of [['fixture.electric@1', { fixture: 'ceiling_fan', blades: 5 }], ['living.roundedConsole@1', {}], ['wall.beadedPanel@1', {}]] as const) {
    const first = Buffer.from(await irToGlb(make(key, over), colour, 'a', { originAtBottom: true, quantize: true }));
    make('fixture.electric@1', { fixture: 'wall_light', heads: 2 });   // other parts built in between: the id counter moves on
    const second = Buffer.from(await irToGlb(make(key, over), colour, 'a', { originAtBottom: true, quantize: true }));
    assert.ok(first.equals(second), `${key}: ${first.length} bytes, then ${second.length}, not the same file`);
  }
});

test('different geometry is still a different file', async () => {
  const a = Buffer.from(await irToGlb(make('fixture.electric@1', { fixture: 'ceiling_fan', blades: 3 }), colour, 'a'));
  const b = Buffer.from(await irToGlb(make('fixture.electric@1', { fixture: 'ceiling_fan', blades: 5 }), colour, 'a'));
  assert.ok(!a.equals(b));
});
