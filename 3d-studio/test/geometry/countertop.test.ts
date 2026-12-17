// The store's small countertop appliances (PD, 16 Nov 2026: "Fix the pending items"): each shape builds to its stated
// size, every part a real box (no negative side), within 8% or 30 mm of the size as the 3D platform's size check holds.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { countertopDesign } from '../../geometry/generators/store/countertop.ts';

const at = (shape: string, dims: { w: number; d: number; h: number }, more: Record<string, unknown> = {}) => {
  const params = Object.fromEntries(countertopDesign.params.map((p) => [p.key, p.default_value]));
  return countertopDesign.build({ params: { ...params, shape, ...more }, dims } as never);
};
const near = (a: number, b: number) => Math.abs(a - b) <= Math.max(30, b * 0.08);
for (const [shape, dims, more] of [
  ['box', { w: 300, d: 380, h: 330 }, { drawer: true, window: true }],
  ['jar', { w: 420, d: 260, h: 420 }, { jars: 2 }],
  ['kettle', { w: 230, d: 200, h: 260 }, {}],
  ['stick', { w: 80, d: 80, h: 400 }, { controls: 'buttons' }],
] as [string, { w: number; d: number; h: number }, Record<string, unknown>][]) {
  test(`a ${shape} builds to its stated size`, () => {
    const out = at(shape, dims, more);
    assert.ok(out.parts.length >= 3, `${out.parts.length} parts`);
    assert.ok(out.parts.every((p) => p.size.every((v) => v >= 0)), 'no part with a negative side');
    for (const k of ['w', 'd', 'h'] as const) assert.ok(near(out.bounds[k], dims[k]), `${shape} ${k}: ${Math.round(out.bounds[k])} against ${dims[k]}`);
  });
}
