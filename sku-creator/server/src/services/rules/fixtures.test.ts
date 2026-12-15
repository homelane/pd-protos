// Electrical fixtures from the HomeLane Store (PD, 17 Oct 2026: "add one air conditioner ... 1-2 ceiling fans ... some
// fancy lights along with wiring"): fixture.electric@1 draws a split AC's indoor unit, a ceiling fan, a wall light and a
// wiring point at the size their SKU states, each light enough for SpaceCraft, mounted where it belongs.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { getGenerator, partMesh, resolveParams } from '@sku/core';

const gen = getGenerator('fixture.electric@1')!;
const build = (params: Record<string, string | number | boolean>, dims: { w: number; d: number; h: number }) =>
  gen.build({ dims, params: resolveParams(gen.params.map((p) => ({ ...p, default_value: params[p.key] ?? p.default_value }))) });
const tris = (out: ReturnType<typeof build>) => out.parts.reduce((a, p) => a + partMesh(p).idx.length / 3, 0);
const near = (a: number, b: number, tol = 3) => Math.abs(a - b) <= tol;

test('a split AC builds to its stated size, on the wall', () => {
  const out = build({ fixture: 'split_ac', body: 'white' }, { w: 889, d: 215, h: 299 });
  assert.ok(near(out.bounds.w, 889) && near(out.bounds.h, 299) && out.bounds.d <= 215 + 3, `${out.bounds.w} x ${out.bounds.d} x ${out.bounds.h}`);
  assert.equal(gen.mountFor!({ fixture: 'split_ac' }), 'wall');
  assert.ok(tris(out) < 20000);
});

test('a ceiling fan is its sweep across whatever its blade count, and hangs from the ceiling', () => {
  for (const blades of [3, 5]) {
    const out = build({ fixture: 'ceiling_fan', blades, blade_finish: 'teak', body: 'bronze' }, { w: 1200, d: 1200, h: 400 });
    assert.ok(near(out.bounds.w, 1200) && near(out.bounds.d, 1200), `${blades} blades: ${out.bounds.w} x ${out.bounds.d}`);
    assert.ok(out.bounds.h <= 400 + 3, `${blades} blades: ${out.bounds.h} high`);
    assert.ok(tris(out) < 30000, `${blades} blades: ${Math.round(tris(out) / 1000)}k triangles`);
  }
  assert.equal(gen.mountFor!({ fixture: 'ceiling_fan' }), 'ceiling');
});

test('a wall light spans its stated width with one head or two, in every shade', () => {
  for (const [heads, w] of [[1, 135], [2, 350]] as const) for (const shade of ['globe', 'bell', 'cone', 'fabric', 'metal']) {
    const out = build({ fixture: 'wall_light', heads, shade, body: 'gold' }, { w, d: 200, h: 235 });
    assert.ok(near(out.bounds.w, w, 6), `${heads} head ${shade}: ${Math.round(out.bounds.w)} wide, not ${w}`);
    assert.ok(out.parts.some((p) => p.finish === 'emissive'), `${heads} head ${shade}: no glow`);
    assert.ok(tris(out) < 20000);
  }
});

test('a wiring point is its plain cover plate, flush on the wall', () => {
  const out = build({ fixture: 'point' }, { w: 90, d: 10, h: 90 });
  assert.ok(near(out.bounds.w, 90) && near(out.bounds.h, 90) && out.bounds.d <= 14, `${out.bounds.w} x ${out.bounds.d} x ${out.bounds.h}`);
  assert.ok(gen.kinds.includes('site'), 'a wiring point is a site service');
});
