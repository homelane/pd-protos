// Concepts from outside photos: boards cut to an outline (packages/core/src/profiles.ts), the parts laid out to a
// design size and built to the stated one (generators/composed.ts), their GLB (services/glb.ts) and drawings, and
// sizes read from a link in inches. No database.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  boardProfile, buildGeometry, COMPOSED_KEY, cylinder, elevationSvg, getGenerator, insidePoly, jaali, MAX_HOLES, outline, partExtent, signedArea,
  type ComposedSpec, type Pt,
} from '@sku/core';
import { glbIO, inspectGlb, irToGlb } from '../glb.js';
import { numberStated } from './verify.js';

const top = (p: Pt[]) => Math.max(...p.map((q) => q[1]));

test('arch outlines keep their straight sides and reach the top, anticlockwise', () => {
  for (const style of ['round', 'segmental', 'pointed', 'scalloped'] as const) {
    const o = outline(style, 900, 1200);
    assert.ok(signedArea(o) > 0, `${style} runs anticlockwise`);
    assert.ok(o.some(([x, y]) => x === -450 && y === -600) && o.some(([x, y]) => x === 450 && y === -600), `${style} keeps its bottom corners`);
    assert.ok(Math.abs(top(o) - 600) < 1, `${style} reaches the top (${top(o)})`);
    assert.ok(o.every(([x]) => Math.abs(x) <= 450.01), `${style} stays within its width`);
  }
  const pointed = outline('pointed', 900, 1200);
  assert.ok(pointed.some(([x, y]) => Math.abs(x) < 1 && Math.abs(y - 600) < 1), 'a pointed arch has its apex on the centre line');
});

test('an opening is one clockwise hole inside the board', () => {
  const p = boardProfile(900, 1800, { outline: { style: 'round' }, opening: { style: 'round', border: 80, bottom: 120 } });
  assert.equal(p.holes?.length, 1);
  assert.ok(signedArea(p.holes![0]) < 0);
  assert.ok(p.holes![0].every((q) => insidePoly(q, p.outer)));
});

test('a jaali stays inside its board with a margin, and a fine one is drawn coarser', () => {
  const board = outline('round', 600, 900);
  const holes = jaali(board, 'quatrefoil', 70, 30);
  assert.ok(holes.length > 10 && holes.length <= MAX_HOLES, `${holes.length} holes`);
  assert.ok(holes.every((h) => h.every((q) => insidePoly(q, board))));
  assert.ok(holes.every((h) => signedArea(h) < 0), 'holes run clockwise');
  const fine = jaali(outline('rect', 2400, 2400), 'circles', 20, 10);
  assert.ok(fine.length <= MAX_HOLES && fine.length > MAX_HOLES / 3, `${fine.length} holes`);
  for (const motif of ['circles', 'diamond', 'lattice', 'slots', 'sun'] as const) assert.ok(jaali(board, motif, 60, 25).length > 0, motif);
});

const mandir: ComposedSpec = {
  design: { w: 600, h: 900, d: 300 },
  parts: [
    { name: 'back', shape: 'box', x: 0, y: 0, z: 0, w: 600, h: 900, d: 18 },
    { name: 'base', shape: 'box', x: 0, y: 0, z: 0, w: 600, h: 80, d: 300, look: 'accent' },
    { name: 'arch frame', shape: 'board', x: 0, y: 80, z: 282, w: 600, h: 820, d: 18, cut: { outline: { style: 'scalloped', lobes: 5 }, opening: { style: 'scalloped', border: 60, bottom: 40 } } },
    { name: 'jaali back', shape: 'board', x: 60, y: 120, z: 18, w: 480, h: 700, d: 12, look: 'light', cut: { outline: { style: 'round' }, pattern: { motif: 'circles', cell: 60 } } },
    { name: 'bell', shape: 'cylinder', x: 40, y: 700, z: 200, w: 60, h: 90, d: 60, taper: 0.4, look: 'metal' },
    { name: 'side', shape: 'board', facing: 'side', x: 0, y: 80, z: 18, w: 18, h: 820, d: 260, cut: { outline: { style: 'pointed' } } },
    { name: 'shelf', shape: 'board', facing: 'up', x: 18, y: 450, z: 18, w: 564, h: 18, d: 260, cut: { outline: { style: 'rounded', radius: 40 }, pattern: { motif: 'lattice', cell: 50 } } },
  ],
};

test('a concept is built to its stated size; boards keep their thickness', () => {
  const g = getGenerator(COMPOSED_KEY)!;
  assert.deepEqual(g.kinds, ['fixed', 'site']);
  const ir = buildGeometry({ generator_key: COMPOSED_KEY, width_mm: 1200, height_mm: 900, depth_mm: 300, parameters: [], geometry: { composed: mandir } })!;
  assert.equal(Math.round(ir.bounds.w), 1200);
  assert.equal(Math.round(ir.bounds.h), 900);
  const back = ir.parts.find((p) => p.id === 'cp0')!, frame = ir.parts.find((p) => p.id === 'cp2')!;
  assert.equal(back.size[0], 1200, 'a wide part scales');
  assert.equal(back.size[2], 18, 'a board keeps its thickness');
  assert.equal(frame.shape, 'extrude');
  assert.equal(frame.profile!.holes!.length, 1, 'the arch frame has its opening');
  assert.ok(Math.abs(partExtent(frame).max[2] - 300) < 0.01, 'the front board stays at the front');
  assert.equal(ir.metrics.count, 1);
  // with no size stated it draws at the design size
  const plain = buildGeometry({ generator_key: COMPOSED_KEY, parameters: [], geometry: { composed: mandir } })!;
  assert.equal(Math.round(plain.bounds.w), 600);
});

test('a concept bakes into a GLB of its size and draws its arch in the elevation', async () => {
  const ir = buildGeometry({ generator_key: COMPOSED_KEY, width_mm: 600, height_mm: 900, depth_mm: 300, parameters: [], geometry: { composed: mandir } })!;
  const glb = await irToGlb(ir, (p) => p.color ?? '#d9cbb5', 'mandir', { originAtBottom: true });
  const info = await inspectGlb(Buffer.from(glb));
  assert.ok(Math.abs(info.bbox_m.x * 1000 - 600) < 1 && Math.abs(info.bbox_m.y * 1000 - 900) < 1 && Math.abs(info.bbox_m.z * 1000 - 300) < 1, JSON.stringify(info.bbox_m));
  assert.ok(glb.length < 600_000, `${Math.round(glb.length / 1024)} KB`);
  // every triangle faces the way its normals say (SpaceCraft culls back faces, so a flipped one would vanish)
  const doc = await glbIO().readBinary(glb);
  let tris = 0, flipped = 0;
  for (const mesh of doc.getRoot().listMeshes()) for (const prim of mesh.listPrimitives()) {
    const pos = prim.getAttribute('POSITION')!.getArray()!, nor = prim.getAttribute('NORMAL')!.getArray()!, idx = prim.getIndices()!.getArray()!;
    for (let t = 0; t < idx.length; t += 3) {
      const [a, b, c] = [idx[t], idx[t + 1], idx[t + 2]];
      const P = (i: number) => [pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2]];
      const [pa, pb, pc] = [P(a), P(b), P(c)];
      const e1 = pb.map((v, k) => v - pa[k]), e2 = pc.map((v, k) => v - pa[k]);
      const n = [e1[1] * e2[2] - e1[2] * e2[1], e1[2] * e2[0] - e1[0] * e2[2], e1[0] * e2[1] - e1[1] * e2[0]];
      if (Math.hypot(...n) < 1e-12) continue;
      const vn = [0, 1, 2].map((k) => nor[a * 3 + k] + nor[b * 3 + k] + nor[c * 3 + k]);
      tris++; if (n[0] * vn[0] + n[1] * vn[1] + n[2] * vn[2] < 0) flipped++;
    }
  }
  assert.ok(tris > 1000);
  assert.equal(flipped, 0, `${flipped} of ${tris} triangles face backwards`);
  const svg = elevationSvg(ir, { colorFor: () => '#ccc' });
  assert.match(svg, /<path d="M[^"]+Z(M[^"]+Z)+" fill-rule="evenodd"/);
});

test('a size a shop gives in inches or feet is found in its page', () => {
  const page = { pages: ['Dimensions: H 36 x W 24 x D 12 inches. Height 3 ft. Price ₹12,999'] };
  assert.ok(numberStated(page, 914));     // 36 in
  assert.ok(numberStated(page, 610));     // 24 in
  assert.ok(numberStated(page, 305));     // 12 in or 1 ft
  assert.ok(numberStated(page, 12999));
  assert.ok(!numberStated(page, 800));
});

test('a flared cylinder (a bowl, a lamp shade) measures as wide as its wider end', () => {
  const bowl = cylinder(140, 80, [0, 40, 0], { top: 280 });
  const e = partExtent(bowl);
  assert.equal(e.max[0] - e.min[0], 280);
  assert.equal(e.max[2] - e.min[2], 280);
  assert.equal(e.max[1] - e.min[1], 80);
  const lying = partExtent(cylinder(100, 600, [0, 50, 0], { axis: 'x', top: 160 }));
  assert.deepEqual([lying.max[0] - lying.min[0], lying.max[1] - lying.min[1]], [600, 160]);
});
