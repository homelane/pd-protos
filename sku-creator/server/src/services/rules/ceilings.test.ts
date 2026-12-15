// More false ceilings (PD, 17 Oct 2026: "two to three other styles of false ceiling, like a central false ceiling with
// lights and all"): a central island, a two-step peripheral and a round central cove, each measured the way the HomeLane
// Store quotes it (faces by the running foot, scaled by height; a custom shape by its rectangle; the LED strip in 5 m
// rolls), and the peripheral band the live ceiling uses measured as before.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { getGenerator, partMesh, resolveParams } from '@sku/core';

const g = getGenerator('ceiling.falseCeiling@1')!;
const build = (over: Record<string, string | number | boolean>) =>
  g.build({ dims: { w: 0, d: 0, h: 0 }, params: resolveParams(g.params, { room_w_mm: 3600, room_d_mm: 3000, band_mm: 600, drop_mm: 300, ...over }) });
const FT = 304.8, SQFT = FT * FT;
const near = (a: number, b: number, tol = 0.2) => Math.abs(a - b) <= tol;
const tris = (out: ReturnType<typeof build>) => out.parts.reduce((a, p) => a + partMesh(p).idx.length / 3, 0);

test('the peripheral band: its inner edge a cove face, quoted and painted (PD, 26 Oct 2026: its cove had gone unpriced)', () => {
  const m = build({ layout: 'peripheral' }).metrics, edge = 2 * (2400 + 1800);
  assert.ok(near(m.area_sqft, (3600 * 3000 - 2400 * 1800) / SQFT), `${m.area_sqft} sq ft`);
  assert.ok(near(m.cove_rft, edge / FT), `${m.cove_rft} rft`);
  assert.ok(near(m.cove_q, edge / FT), `${m.cove_q} rft of cove face`);
  assert.equal(m.fascia_q, 0);
  assert.ok(near(m.paint_sqft, (3600 * 3000 - 2400 * 1800 + edge * 300) / SQFT), `${m.paint_sqft} sq ft painted, the edge with it`);
  // a deeper drop is quoted at more than its length, as the store says
  assert.ok(near(build({ layout: 'peripheral', drop_mm: 450 }).metrics.cove_q, (edge / FT) * 1.25), 'a 450 mm drop at 1.25x');
});

test('with the cove off, every layout\'s edge is still quoted, as a plain face, and painted', () => {
  const m = build({ layout: 'peripheral', cove: false }).metrics, edge = 2 * (2400 + 1800);
  assert.equal(m.cove_q, 0);
  assert.equal(m.cove_rolls, 0);
  assert.ok(near(m.fascia_q, edge / FT), `${m.fascia_q} rft of face`);
  assert.ok(m.paint_sqft > m.area_sqft);
  for (const layout of ['island', 'stepped', 'round']) {
    const off = build({ layout, cove: false }).metrics, on = build({ layout }).metrics;
    assert.ok(off.fascia_q > on.fascia_q, `${layout}: its edge is a face once the cove is off`);
    assert.ok(near(off.paint_sqft, on.paint_sqft), `${layout}: painted the same`);
  }
});

test('a central island: the raft by the sq ft, its edge as a cove face, the strip in rolls, downlights on it', () => {
  const out = build({ layout: 'island' }), m = out.metrics;
  assert.ok(near(m.area_sqft, (2400 * 1800) / SQFT), `${m.area_sqft} sq ft`);
  assert.ok(near(m.cove_q, (2 * (2400 + 1800)) / FT), `${m.cove_q} rft`);
  assert.equal(m.cove_rolls, 2);
  assert.ok(m.lights >= 4);
  assert.ok(out.parts.some((p) => p.finish === 'emissive' && (p.opacity ?? 1) < 1), 'its light on the slab');
  assert.ok(tris(out) < 20000);
});

test('a two-step peripheral: both bands, the step as a face, the inner edge as a cove face', () => {
  const m = build({ layout: 'stepped', step_mm: 300, step_drop_mm: 150 }).metrics;
  const w2 = 2400 - 600, d2 = 1800 - 600;
  assert.ok(near(m.area_sqft, (3600 * 3000 - w2 * d2) / SQFT), `${m.area_sqft} sq ft`);
  assert.ok(near(m.fascia_q, (2 * (2400 + 1800)) / FT), `${m.fascia_q} rft of step`);
  assert.ok(near(m.cove_q, (2 * (w2 + d2)) / FT), `${m.cove_q} rft of cove`);
  // a taller face is quoted at more than its length, as the store says
  const deep = build({ layout: 'stepped', drop_mm: 600, step_drop_mm: 150 }).metrics;
  assert.ok(near(deep.cove_q, ((2 * (w2 + d2)) / FT) * 1.25), `${deep.cove_q} rft at 450 mm`);
});

test('a round central cove: its rectangle by the sq ft, the circle as a cove face, lights round it and in the corners', () => {
  const out = build({ layout: 'round' }), m = out.metrics, r = 3000 / 2 - 600;
  assert.ok(near(m.grid_sqft, (3600 * 3000) / SQFT), `${m.grid_sqft} sq ft`);
  assert.ok(near(m.cove_q, (2 * Math.PI * r) / FT, 0.5), `${m.cove_q} rft`);
  assert.ok(m.paint_sqft > m.area_sqft && m.area_sqft < m.grid_sqft);
  assert.ok(m.lights >= 6, `${m.lights} lights`);
  const small = build({ layout: 'round', round_d_mm: 1200 }).metrics;
  assert.ok(near(small.cove_q, (Math.PI * 1200) / FT, 0.5), 'a stated diameter is kept');
  assert.ok(tris(out) < 20000);
});
