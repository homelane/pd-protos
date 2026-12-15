// The shared mesh builder (packages/core/src/mesh.ts): every shape stays inside the size it states (so a product
// keeps its sourced W x H x D), faces point outward, a turned part's box turns with it, and upholstery reaches
// SpaceCraft with its fabric's weave.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { box, cushion, extrude, lathe, measure, partExtent, partMesh, tube, type Part } from '@sku/core';
import { glbIO, irToGlb } from '../glb.js';

/** the mesh's own box, mm, in the SKU's frame */
function meshBox(p: Part) {
  const m = partMesh(p), lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < m.pos.length; i += 3) for (let k = 0; k < 3; k++) { const v = m.pos[i + k] * 1000 + p.at[k]; lo[k] = Math.min(lo[k], v); hi[k] = Math.max(hi[k], v); }
  return { lo, hi, size: hi.map((v, k) => v - lo[k]) };
}
/** share of triangles whose winding faces away from the part's centre (closed, roughly convex shapes) */
function outward(p: Part) {
  const m = partMesh(p);
  let good = 0, n = 0;
  for (let t = 0; t < m.idx.length; t += 3) {
    const P = [0, 1, 2].map((j) => [m.pos[m.idx[t + j] * 3], m.pos[m.idx[t + j] * 3 + 1], m.pos[m.idx[t + j] * 3 + 2]]);
    const e1 = P[1].map((x, k) => x - P[0][k]), e2 = P[2].map((x, k) => x - P[0][k]);
    const g = [e1[1] * e2[2] - e1[2] * e2[1], e1[2] * e2[0] - e1[0] * e2[2], e1[0] * e2[1] - e1[1] * e2[0]];
    const c = [0, 1, 2].map((k) => (P[0][k] + P[1][k] + P[2][k]) / 3);
    n++; if (g[0] * c[0] + g[1] * c[1] + g[2] * c[2] >= 0) good++;
  }
  return good / n;
}
const near = (a: number, b: number, tol = 1) => Math.abs(a - b) <= tol;

test('a cushion swells up to its stated size, never past it, and tufting presses in', () => {
  const plain = cushion([600, 180, 560], [0, 300, 280], { crown: 25, radius: 50 });
  const b = meshBox(plain);
  assert.ok(near(b.size[0], 600, 2) && near(b.size[1], 180, 2) && near(b.size[2], 560, 2), `cushion is ${b.size.map(Math.round)}`);
  assert.ok(outward(plain) > 0.99, 'faces point outward');
  const tufted = cushion([600, 600, 120], [0, 600, 60], { crown: 15, radius: 30, tufts: [{ face: 'front', at: [[0, 0], [150, 150], [-150, -150]], depth: 18, radius: 40 }] });
  const m = partMesh(tufted), front = Math.max(...Array.from({ length: m.pos.length / 3 }, (_, i) => m.pos[i * 3 + 2])) * 1000;
  // the vertex nearest the centre of the front face sits about the tuft's depth back from the swell
  let best = Infinity, z = 0;
  for (let i = 0; i < m.pos.length; i += 3) { const d = Math.hypot(m.pos[i], m.pos[i + 1]); if (m.pos[i + 2] > 0 && d < best) { best = d; z = m.pos[i + 2] * 1000; } }
  assert.ok(front - z > 12, `the centre tuft is pressed in ${(front - z).toFixed(1)} mm`);
});

test('a turned part turns its box; tubes and lathes are boxed round what they draw', () => {
  const back = box([1800, 600, 200], [0, 700, 150], { rot: [-12, 0, 0] });
  const e = partExtent(back), b = meshBox(back);
  for (let k = 0; k < 3; k++) assert.ok(near(e.min[k], b.lo[k], 1) && near(e.max[k], b.hi[k], 1), `axis ${k}: extent ${e.min[k]}..${e.max[k]}, mesh ${b.lo[k]}..${b.hi[k]}`);
  const quarter = box([2000, 800, 900], [0, 400, 450], { rot: [0, 90, 0] }), q = partExtent(quarter);
  assert.ok(near(q.max[0] - q.min[0], 900) && near(q.max[2] - q.min[2], 2000), 'a quarter turn swaps width and depth');
  const leg = lathe([[0, 0], [22, 0], [18, 60], [26, 120], [0, 120]], [300, 0, 100]);
  const lb = meshBox(leg), le = partExtent(leg);
  assert.ok(near(lb.size[0], 52, 1) && near(lb.size[1], 120, 1) && near(lb.lo[1], 0, 0.5), `leg ${lb.size.map(Math.round)}`);
  assert.ok(near(le.min[1], 0, 0.5) && near(le.max[1], 120, 0.5));
  const piping = tube([[-900, 400, 600], [0, 420, 640], [900, 400, 600]], 10);
  const tb = meshBox(piping), te = partExtent(piping);
  for (let k = 0; k < 3; k++) assert.ok(tb.lo[k] >= te.min[k] - 1 && tb.hi[k] <= te.max[k] + 1, `tube axis ${k} inside its box`);
  assert.ok(near(tb.size[0], 1800, 3), `tube spans ${tb.size[0]} (it ends flat at its end points)`);
});

test('a rounded-over board is as big as the sharp one, with its edges softened', () => {
  const arm = { outer: [[-300, -350], [300, -350], [300, 250], [150, 350], [-300, 350]] as [number, number][] };
  const sharp = extrude(arm, [140, 700, 600], [0, 350, 300], { axis: 'x' }), soft = extrude(arm, [140, 700, 600], [0, 350, 300], { axis: 'x', bevel: 30 });
  const a = meshBox(sharp), b = meshBox(soft);
  for (let k = 0; k < 3; k++) assert.ok(near(a.size[k], b.size[k], 1.5), `axis ${k}: ${a.size[k]} vs ${b.size[k]}`);
  assert.ok(partMesh(soft).pos.length > partMesh(sharp).pos.length * 3, 'the rounding adds rings');
  assert.ok(outward(soft) > 0.97);
});

test('the sizes of a whole piece are its parts, turned or not', () => {
  const parts = [cushion([2000, 200, 600], [0, 450, 400]), box([2000, 600, 180], [0, 700, 120], { rot: [-10, 0, 0] }), lathe([[0, 0], [20, 0], [15, 150], [0, 150]], [-950, 0, 550])];
  const m = measure(parts);
  assert.ok(m.w >= 2000 && m.w < 2050 && m.h > 950 && m.d > 600, `measured ${m.w} x ${m.h} x ${m.d}`);
});

test('upholstery reaches SpaceCraft with its fabric: a normal map and UVs at true scale', async () => {
  const ir = { parts: [cushion([600, 180, 560], [0, 300, 280], { slot: 'fabric', fabric: 'boucle' }), box([600, 40, 560], [0, 190, 280], { color: '#6b4a2f', finish: 'satin' })], bounds: { w: 600, h: 390, d: 560 }, metrics: {} };
  const glb = await irToGlb(ir, (p) => p.color ?? '#8a7f72', 'pouf');
  const doc = await glbIO().readBinary(glb);
  const tex = doc.getRoot().listTextures();
  assert.equal(tex.length, 1, 'one fabric texture');
  assert.equal(tex[0].getMimeType(), 'image/png');
  const fabricMat = doc.getRoot().listMaterials().find((m) => m.getNormalTexture());
  assert.ok(fabricMat, 'the fabric material carries the normal map');
  const prims = doc.getRoot().listMeshes().flatMap((m) => m.listPrimitives());
  assert.equal(prims.filter((p) => p.getAttribute('TEXCOORD_0')).length, 1, 'only the upholstered part has UVs');
});

test('bought pieces are stored compact (KHR_mesh_quantization) at their true size; modules keep float positions', async () => {
  const { getGenerator } = await import('@sku/core');
  const { inspectGlb } = await import('../glb.js');
  const ir = getGenerator('furniture.hlSofa@1')!.build({ params: { design: 'mavaro', config: '3s', fabric: 'napoli_persian' } } as never);
  const glb = await irToGlb(ir, (p) => p.color ?? '#888', 'sofa', { originAtBottom: true });
  // the GLB's own JSON (a reader that doesn't know the extension drops it from its list)
  const json = (b: Uint8Array) => JSON.parse(Buffer.from(b.buffer, b.byteOffset + 20, new DataView(b.buffer, b.byteOffset).getUint32(12, true)).toString('utf8'));
  const head = json(glb);
  assert.ok(head.extensionsUsed?.includes('KHR_mesh_quantization') && head.extensionsRequired?.includes('KHR_mesh_quantization'), 'declared and required');
  assert.ok(head.accessors.some((a: { componentType: number; normalized?: boolean }) => a.componentType === 5122 && a.normalized), 'positions as normalized 16-bit');
  // the same model stored compact and at full precision measures the same, to a fraction of a millimetre
  const info = await inspectGlb(Buffer.from(glb)), full = await inspectGlb(Buffer.from(await irToGlb(ir, (p) => p.color ?? '#888', 'sofa', { originAtBottom: true, quantize: false })));
  for (const k of ['x', 'y', 'z'] as const) assert.ok(Math.abs(info.bbox_m[k] - full.bbox_m[k]) * 1000 < 0.5, `${k}: ${info.bbox_m[k] * 1000} vs ${full.bbox_m[k] * 1000}`);
  assert.ok(glb.length < (await irToGlb(ir, (p) => p.color ?? '#888', 'sofa', { quantize: false })).length * 0.8, 'and smaller');
  const unit = { parts: [box([600, 720, 560], [0, 360, 280], { cut: { name: 'Side', group: 'carcass' } })], bounds: { w: 600, h: 720, d: 560 }, metrics: {} };
  assert.ok(!json(await irToGlb(unit, () => '#cccccc', 'unit')).extensionsUsed, 'a module stays float, for SpaceCraft to reshape');
});
