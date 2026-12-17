// The store's sofas modelled the way V1 modelled HomeLane's own (PD, 9 Nov 2026: "Let's build 10 more sofa modules using
// the same system that V1 used"): every design builds every piece it is sold as at its stated size, with no number that
// is not one; a set's side pieces face in and stand clear of the main one; turning a piece moves every point of every
// part as the turn says; every fabric read off the photos is a choice of the design's generator; a variant's seating
// names the configuration it is drawn as. (The mesh of an outline-cut cushion, which puffs, is tested in
// packages/geometry/test/mesh.test.ts.)
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { SOFA_DESIGNS, SOFA_FABRICS, SOFA_SET_PIECES, getGenerator, partExtent, partMesh, rotatePoint, sofaConfigOf, turnParts, type Part } from '@v2/geometry';

const g = getGenerator('furniture.sofaDesign@1')!;
const numbers = (p: Part): number[] => [...p.size, ...p.at, ...(p.rot ?? []), ...(p.path ?? []).flat(), ...(p.lathe ?? []).flat(),
  ...(p.profile ? p.profile.outer.flat() : []), ...(p.radius != null ? [p.radius] : [])];
const build = (design: string, config: string, fabric?: string) => g.build({ params: { design, config, ...(fabric ? { fabric } : {}) }, dims: { w: 0, d: 0, h: 0 } } as never);

test('every design builds every piece it is sold as, at its size', () => {
  assert.equal(SOFA_DESIGNS.length, 10);
  for (const d of SOFA_DESIGNS) for (const [config, size] of Object.entries(d.spec.sizes)) {
    const out = build(d.spec.id, config);
    assert.ok(out.parts.length >= 4, `${d.spec.id} ${config}: ${out.parts.length} parts`);
    for (const p of out.parts) for (const x of numbers(p)) assert.ok(Number.isFinite(x), `${d.spec.id} ${config}: part ${p.id} has a number that is not one`);
    for (const k of ['w', 'd', 'h'] as const) {
      const off = Math.abs(out.bounds[k] - size![k]) / size![k];
      assert.ok(off <= 0.03, `${d.spec.id} ${config}: ${k} ${Math.round(out.bounds[k])} against ${size![k]} (${(off * 100).toFixed(1)}% off)`);
    }
    assert.ok(!(out.notes ?? []).some((n) => /is not drawn as/.test(n)), `${d.spec.id} ${config} drawn as asked`);
  }
});

test("a set's side pieces face in, beside the main piece and clear of it", () => {
  for (const d of SOFA_DESIGNS) for (const [set, pieces] of Object.entries(SOFA_SET_PIECES)) {
    if (!pieces.every((p) => (d.spec.sizes as Record<string, unknown>)[p]) || pieces.includes('ottoman')) continue;
    const main = build(d.spec.id, pieces[0]), all = build(d.spec.id, set);
    assert.ok(all.parts.length > main.parts.length, `${d.spec.id} ${set}: more than the main piece`);
    // the main piece is drawn first, as it is alone; the rest stand outside its width
    const n = main.parts.length, half = main.bounds.w / 2;
    for (const p of all.parts.slice(n)) {
      const e = partExtent(p);
      assert.ok(e.max[0] <= -half + 1 || e.min[0] >= half - 1, `${d.spec.id} ${set}: a side piece's part ${p.id} reaches into the main piece (${Math.round(e.min[0])}..${Math.round(e.max[0])} against ${Math.round(half)})`);
    }
    assert.ok(all.bounds.w > main.bounds.w, `${d.spec.id} ${set}: wider than its main piece`);
  }
});

test("turning a piece moves every point of every part as the turn says", () => {
  const p: Part = { id: 'leg', shape: 'cushion', size: [80, 300, 50], at: [400, 150, 120], rot: [12, 0, -8], radius: 10 };
  const [q] = turnParts([p], 90, -1000, 500);
  const m0 = partMesh(p), m1 = partMesh(q);
  for (let i = 0; i < m0.pos.length; i += 3 * 17) {
    // a point of the part in the world, turned about the vertical and moved, is where the turned part puts it
    const w = [m0.pos[i] + p.at[0] / 1000, m0.pos[i + 1] + p.at[1] / 1000, m0.pos[i + 2] + p.at[2] / 1000] as [number, number, number];
    const t = rotatePoint(w, [0, 90, 0]), want = [t[0] - 1, t[1], t[2] + 0.5];
    const got = [m1.pos[i] + q.at[0] / 1000, m1.pos[i + 1] + q.at[1] / 1000, m1.pos[i + 2] + q.at[2] / 1000];
    for (let k = 0; k < 3; k++) assert.ok(Math.abs(got[k] - want[k]) < 1e-6, `point ${i / 3} axis ${k}: ${got[k]} against ${want[k]}`);
  }
  assert.deepEqual(turnParts([p], 0)[0], p, 'no turn, no change');
});

test('every fabric read off the photos is a choice, in its own colour and weave', () => {
  const options = new Set((g.params.find((p) => p.key === 'fabric')!.options ?? []).map((o) => o.value));
  for (const d of SOFA_DESIGNS) {
    const fabrics = SOFA_FABRICS[d.spec.id] ?? [];
    assert.ok(fabrics.length >= 2, `${d.spec.id}: ${fabrics.length} fabrics`);
    for (const f of fabrics) {
      assert.ok(options.has(f.id), `${f.id} is a choice`);
      assert.match(f.hex, /^#[0-9a-f]{6}$/);
      assert.ok(f.skus.length > 0, `${f.id} is on a variant`);
      const parts = build(d.spec.id, Object.keys(d.spec.sizes)[0], f.id).parts;
      assert.ok(parts.some((p) => p.color === f.hex && p.fabric === f.kind), `${f.id}: drawn in ${f.hex}, ${f.kind}`);
    }
  }
});

test("a variant's seating names the configuration it is drawn as", () => {
  const sizes = { '1s': 1, '2s': 1, '3s': 1, '3s_lounger_l': 1, '3s_lounger_r': 1, '2s_lounger_l': 1, '2s_lounger_r': 1, ottoman: 1 };
  const cases: [string, string, string | null][] = [
    ['1 Seater', 'Yolo - 1 Seater Sofa (Avocado Green)', '1s'],
    ['2 Seater', 'Yolo - 2 Person Sofa (Berry Blue)', '2s'],
    ['3+2+1 Seater', 'Yolo - 3+2+1 Seater Sofa Set', 'set_321'],
    ['2+1+1 Seater', 'Mojo - 2+1+1 Seater Dual Tone Luxury Sofa Set (Funky Blue)', 'set_211'],
    ['3+2 Seater', 'Tilt - 3+2 Seater Sofa Set', 'set_32'],
    ['3+RHS Lounger', 'Yolo - 3 Seater RHS L Shape Sofa Set (Berry Blue)', '3s_lounger_r'],
    ['3+LHS Lounger + Ottoman', 'Yolo - 3 Seater LHS L Shape Sofa Set with Ottoman', '3s_lounger_l_ottoman'],
    ['NA', 'Yolo Ottoman (Avocado Green)', 'ottoman'],
    ['2 Seater + 1 Lounger', 'Eden Jade Green - 2 Seater Premium Fabric Sofa, Interchangeable LHS or RHS L Shape Sectional Sofa Set with Lounger (Chaise)', '2s_lounger_l'],
    ['3 Seater', 'Zivo Plus Fabric 3 Seater Sofa Set with Lounger Chaise (Twilight Blue)', '3s_lounger_l'],
    ['Something', 'A sofa', null],
  ];
  for (const [seat, name, want] of cases) assert.equal(sofaConfigOf(seat, name, sizes), want, `${seat} | ${name}`);
});
