// Guardrails for the staircase prop (PD, 2 Nov 2026: "add a staircase as a prop so that we can do two-level floor plans
// seamlessly, along with cutouts on the above floor"). Run: npm test -w server
// At every floor-to-floor height a home's stair is made for, each shape keeps to its numbers (risers, treads, flights),
// its steps don't overlap and climb one riser at a time, and the floor above is cut out wherever the headroom over a step
// would be short, with one edge to step off and the rest open (a guard rail) or against the wall.

import assert from 'node:assert/strict';
import { test } from 'node:test';
import { buildGeometry, STAIR_FLOORS_MM, STAIR_SPEC, stairPlan, stairVariants, type StairShape } from '@sku/core';

const SHAPES: StairShape[] = ['straight', 'L', 'U'];
const overlap = (a: { x0: number; x1: number; z0: number; z1: number }, b: typeof a) => Math.min(a.x1, b.x1) - Math.max(a.x0, b.x0) > 1 && Math.min(a.z1, b.z1) - Math.max(a.z0, b.z0) > 1;
const inside = (x: number, z: number, rects: { x0: number; x1: number; z0: number; z1: number }[]) => rects.some((q) => x > q.x0 && x < q.x1 && z > q.z0 && z < q.z1);

test('every shape at every floor height keeps to its numbers: risers, treads, flights, width', () => {
  for (const shape of SHAPES) for (const p of stairVariants({ shape })) {
    const at = `${shape} at ${p.floor_mm}`;
    assert.ok(p.riser_mm <= STAIR_SPEC.riserMaxMm, `${at}: riser ${p.riser_mm}`);
    assert.ok(Math.abs(p.risers * p.riser_mm - p.floor_mm) <= p.risers * 0.05 + 0.5, `${at}: the risers make the floor height (the riser kept to 0.1 mm)`);
    assert.ok(p.flights.every((f) => f <= STAIR_SPEC.risersPerFlightMax), `${at}: flights ${p.flights}`);
    assert.equal(p.flights.reduce((a, b) => a + b, 0), p.risers);
    assert.deepEqual(p.problems, [], at);
    // one step per riser but the last (the floor above is the last), landings counted as steps
    assert.equal(p.steps.length, p.risers - 1, `${at}: ${p.steps.length} steps for ${p.risers} risers`);
    const ys = p.steps.map((s) => s.y).sort((a, b) => a - b);
    ys.forEach((y, i) => assert.ok(Math.abs(y - (i + 1) * p.riser_mm) < 1, `${at}: step ${i + 1} at ${y}`));
    for (const s of p.steps.filter((x) => !x.landing)) {
      const run = s.dir === 'z' ? s.z1 - s.z0 : s.x1 - s.x0, across = s.dir === 'z' ? s.x1 - s.x0 : s.z1 - s.z0;
      assert.ok(run >= STAIR_SPEC.treadMinMm - 0.5, `${at}: tread ${run}`);
      assert.ok(across >= STAIR_SPEC.widthMinMm - 0.5, `${at}: width ${across}`);
    }
    for (let i = 0; i < p.steps.length; i++) for (let j = i + 1; j < p.steps.length; j++) assert.ok(!overlap(p.steps[i], p.steps[j]), `${at}: steps ${i} and ${j} overlap`);
  }
  assert.deepEqual(STAIR_FLOORS_MM.slice(0, 3), [2700, 2750, 2800]);
  assert.equal(STAIR_FLOORS_MM.at(-1), 3600);
});

test('the floor above is cut out wherever the headroom over a step would be short, and kept where it is not', () => {
  for (const shape of SHAPES) for (const p of stairVariants({ shape })) {
    const underside = p.floor_mm - STAIR_SPEC.slabMm;
    for (const s of p.steps) {
      const cx = (s.x0 + s.x1) / 2, cz = (s.z0 + s.z1) / 2;
      const cut = inside(cx, cz, p.cutout);
      if (underside - s.y < STAIR_SPEC.headroomMm) assert.ok(cut, `${shape} at ${p.floor_mm}: step at ${s.y} has ${underside - s.y} mm headroom and no cutout over it`);
    }
    // the slab stays over the first steps that have the headroom (a stair well no bigger than it needs)
    const first = p.steps.reduce((a, s) => (s.y < a.y ? s : a));
    if (underside - first.y >= STAIR_SPEC.headroomMm) assert.ok(!inside((first.x0 + first.x1) / 2, (first.z0 + first.z1) / 2, p.cutout), `${shape} at ${p.floor_mm}: the first step keeps the slab over it`);
  }
});

test('the cutout has one edge to step off, as wide as the stair; the back against the wall; the rest open for a guard rail', () => {
  for (const shape of SHAPES) for (const turn of ['right', 'left'] as const) {
    const p = stairPlan({ shape, floor_mm: 3000, turn });
    const arrive = p.edges.filter((e) => e.kind === 'arrive');
    assert.equal(arrive.length, 1, `${shape} ${turn}`);
    assert.equal(Math.round(Math.hypot(arrive[0].b[0] - arrive[0].a[0], arrive[0].b[1] - arrive[0].a[1])), p.width_mm, `${shape} ${turn}: step off across the stair's width`);
    for (const e of p.edges.filter((x) => x.kind === 'wall')) assert.ok(Math.abs(e.a[1]) < 1 && Math.abs(e.b[1]) < 1, 'only the back is against the wall');
    assert.ok(p.edges.some((e) => e.kind === 'open'), 'a guard rail somewhere');
    // a balustrade on its open sides, never along the wall at the back, each panel standing on a step
    assert.ok(p.rails.length > 0, `${shape} ${turn}: a balustrade`);
    for (const q of p.rails) {
      assert.ok(!(Math.abs(q.z0) < 1 && Math.abs(q.z1) < 1), `${shape} ${turn}: no rail along the wall`);
      assert.ok(p.steps.some((s) => Math.abs(s.y - q.y) < 1), `${shape} ${turn}: a rail at ${q.y} stands on a step`);
    }
  }
  // a dog-leg's well end is open (a rail), not where you step off
  const u = stairPlan({ shape: 'U', floor_mm: 3000 });
  assert.ok(u.edges.some((e) => e.kind === 'open' && Math.abs(e.a[0] - e.b[0]) < 1 && Math.round(Math.abs(e.b[1] - e.a[1])) === STAIR_SPEC.wellMm));
});

test('a stair that climbs to the left is the one that climbs to the right, mirrored', () => {
  for (const shape of SHAPES) {
    const r = stairPlan({ shape, floor_mm: 3150 }), l = stairPlan({ shape, floor_mm: 3150, turn: 'left' });
    const key = (s: { x0: number; x1: number; z0: number; z1: number; y?: number }) => `${Math.round(s.x0)},${Math.round(s.x1)},${Math.round(s.z0)},${Math.round(s.z1)},${Math.round(s.y ?? 0)}`;
    const mirrored = r.steps.map((s) => ({ ...s, x0: -s.x1, x1: -s.x0 })).map(key).sort();
    assert.deepEqual(l.steps.map(key).sort(), mirrored, shape);
  }
});

test('at 3000 mm floor to floor: 16 risers of 187.5 mm in two flights of 8; the dog-leg 2650 x 1900 mm, the straight 4400 long', () => {
  const u = stairPlan({ shape: 'U', floor_mm: 3000 }), s = stairPlan({ shape: 'straight', floor_mm: 3000 }), l = stairPlan({ shape: 'L', floor_mm: 3000 });
  assert.deepEqual([u.risers, u.riser_mm, u.flights], [16, 187.5, [8, 8]]);
  assert.deepEqual([u.w_mm, u.d_mm], [2650, 1900]);
  assert.deepEqual([s.w_mm, s.d_mm], [4400, 900]);
  assert.deepEqual([l.w_mm, l.d_mm], [2650, 2650]);
  // and a model that stands on the floor, as wide and deep as its plan (its balustrade rail set just outside)
  const ir = buildGeometry({ generator_key: 'stair.prop@1', parameters: [], geometry: null, width_mm: null, depth_mm: null, height_mm: null } as never, { shape: 'U', floor_mm: 3000, width_mm: 900, tread_mm: 250, turn: 'right' })!;
  assert.ok(Math.abs(ir.bounds.w - 2650) <= 40 && Math.abs(ir.bounds.d - 1900) <= 40, `${ir.bounds.w} x ${ir.bounds.d}`);
  assert.ok(ir.parts.length > 30);
});
