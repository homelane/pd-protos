// The mesh builder's output, pinned (PD, 12 Nov 2026: a refactor of the upholstery code must change no shape). Each case
// is a part the rest of V2 draws: plain and bevelled boards, holes, crowned and puffed upholstery, a tall arm, and real
// pieces of the store sofas. Its positions, normals, texture coordinates and triangles are hashed and compared with
// mesh-fingerprints.json. A deliberate change regenerates the file: MESH_FINGERPRINTS=write npm test (say why, in the change)
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { test } from 'node:test';
import { boxFrom, cushion, extrude, getGenerator, partMesh, type MeshData, type Part } from '../../geometry/index.ts';

const FILE = path.join(import.meta.dirname, 'mesh-fingerprints.json');
/** two hashes: the geometry (positions, texture coordinates, triangles) and the normals, so a change to shading alone is
 *  seen as a change to the normals and nothing else */
export const hash = (m: MeshData) => {
  const of = (...arrs: ArrayLike<number>[]) => {
    const h = createHash('sha256');
    for (const arr of arrs) h.update(Buffer.from(Float64Array.from(arr, (x) => Math.round(x * 1e9) / 1e9).buffer));
    return h;
  };
  const g = of(m.pos, m.uv);
  g.update(Buffer.from(Int32Array.from(m.idx).buffer));
  return { geometry: g.digest('hex').slice(0, 16), normals: of(m.nor).digest('hex').slice(0, 16) };
};

const board: [number, number][] = [[-300, 0], [300, 0], [300, 400], [-300, 400]];
const arm: [number, number][] = [[-85, 0], [85, 0], [85, 470], [60, 535], [-85, 535]];
export function cases(): [string, Part][] {
  const out: [string, Part][] = [
    ['box', boxFrom(0, 0, 0, 300, 200, 100)],
    ['cushion crown', cushion([600, 180, 500], [0, 0, 0], { crown: 12 })],
    ['extrude plain', extrude({ outer: board }, [600, 400, 200], [0, 0, 0], { axis: 'z' })],
    ['extrude bevel', extrude({ outer: board }, [600, 400, 200], [0, 0, 0], { axis: 'z', bevel: 40 })],
    ['extrude hole', extrude({ outer: board, holes: [[[-50, 50], [50, 50], [50, 150], [-50, 150]]] }, [600, 400, 200], [0, 0, 0], { axis: 'z', bevel: 20 })],
    ['extrude x crown', extrude({ outer: board }, [600, 400, 200], [0, 0, 0], { axis: 'x', bevel: 40, crown: 30 })],
    ['extrude y crown', extrude({ outer: board }, [600, 400, 200], [0, 0, 0], { axis: 'y', bevel: 40, crown: 30 })],
    ['extrude puff', extrude({ outer: board }, [600, 400, 200], [0, 0, 0], { axis: 'z', bevel: 40, puff: 25 })],
    ['extrude crown+puff', extrude({ outer: board }, [600, 400, 200], [0, 0, 0], { axis: 'z', bevel: 40, crown: 28, puff: 26 })],
    ['arm tall crown', extrude({ outer: arm }, [170, 535, 900], [0, 0, 0], { axis: 'z', bevel: 34, crown: 12 })],
    ['arm tall puff', extrude({ outer: arm }, [170, 535, 900], [0, 0, 0], { axis: 'z', bevel: 34, puff: 20 })],
    ['extrude z crown', extrude({ outer: board }, [600, 400, 200], [0, 0, 0], { axis: 'z', bevel: 40, crown: 30 })],
  ];
  const g = getGenerator('furniture.sofaDesign@1')!;
  for (const [design, config] of [['yolo', '3s'], ['bae', '1s'], ['johanna', '3s'], ['tilt', '2s'], ['wright', '2s'], ['eden', '2s_lounger_l']] as const) {
    const ir = g.build({ params: { design, config }, dims: { w: 0, d: 0, h: 0 } } as never);
    ir.parts.forEach((p, i) => out.push([`${design} ${config} #${i}`, p]));
  }
  return out;
}

test('every case builds the same mesh it did when fingerprinted', () => {
  const now = Object.fromEntries(cases().map(([name, p]) => [name, hash(partMesh(p))]));
  if (process.env.MESH_FINGERPRINTS === 'write') { fs.writeFileSync(FILE, `${JSON.stringify(now, null, 1)}\n`); return; }
  const want = JSON.parse(fs.readFileSync(FILE, 'utf8')) as Record<string, { geometry: string; normals: string }>;
  assert.deepEqual(Object.keys(now), Object.keys(want), 'the same cases');
  const moved = Object.keys(want).filter((k) => now[k].geometry !== want[k].geometry);
  assert.deepEqual(moved, [], `shapes that moved: ${moved.join(', ')}`);
  const shaded = Object.keys(want).filter((k) => now[k].normals !== want[k].normals);
  assert.deepEqual(shaded, [], `shading that changed: ${shaded.join(', ')}`);
});

// the parts whose stated size is their box in the part's own frame (a board's size, through its axis, is as stated)
const SIZED = ['box', 'cushion crown', 'extrude plain', 'extrude bevel', 'extrude hole', 'extrude z crown', 'extrude puff', 'extrude crown+puff', 'arm tall crown', 'arm tall puff'];

test('every normal has unit length, so shading is never a dark spot', () => {
  for (const [name, p] of cases()) {
    const m = partMesh(p);
    for (let i = 0; i < m.nor.length; i += 3) {
      const l = Math.hypot(m.nor[i], m.nor[i + 1], m.nor[i + 2]);
      assert.ok(Math.abs(l - 1) < 1e-6, `${name}: vertex ${i / 3} has a normal of length ${l}`);
    }
  }
});

test('every sized part fills its stated size, to a millimetre', () => {
  const byName = new Map(cases());
  for (const name of SIZED) {
    const p = byName.get(name)!, m = partMesh(p);
    const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
    for (let i = 0; i < m.pos.length; i += 3) for (let k = 0; k < 3; k++) { lo[k] = Math.min(lo[k], m.pos[i + k] * 1000); hi[k] = Math.max(hi[k], m.pos[i + k] * 1000); }
    p.size.forEach((want, k) => assert.ok(Math.abs(hi[k] - lo[k] - want) < 1, `${name}: axis ${k} is ${(hi[k] - lo[k]).toFixed(2)} mm against ${want}`));
  }
});

test('a crowned edge swells in the middle and tucks in toward its seams', () => {
  // a back cushion's side profile (200 deep, 500 high) cut across 600 (along x): its front (largest z) at each x. The 40 mm
  // bevel rounds the last 40 mm at each end, so the tuck is read inside it, where the front is the outline's own
  const outline: [number, number][] = [[-100, -250], [100, -250], [100, 250], [-100, 250]];
  const frontAt = (crown: number) => {
    const m = partMesh(extrude({ outer: outline }, [600, 500, 200], [0, 0, 0], { axis: 'x', bevel: 40, crown }));
    const top = new Map<number, number>();
    for (let i = 0; i < m.pos.length; i += 3) { const x = Math.round(m.pos[i] * 1000), z = m.pos[i + 2] * 1000; if (z > (top.get(x) ?? -Infinity)) top.set(x, z); }
    const xs = [...top.keys()];
    return (x: number) => top.get(xs.reduce((best, v) => (Math.abs(v - x) < Math.abs(best - x) ? v : best)))!;
  };
  const soft = frontAt(30), flat = frontAt(0);
  assert.ok(Math.abs(soft(0) - 100) < 1, `full at the middle: ${soft(0).toFixed(1)}`);
  assert.ok(soft(100) < soft(0) && soft(200) < soft(100), `falls away from the middle: ${soft(0).toFixed(1)}, ${soft(100).toFixed(1)}, ${soft(200).toFixed(1)}`);
  assert.ok(soft(200) < 100 - 15, `tucked in at 200 mm: ${soft(200).toFixed(1)}`);
  assert.ok(Math.abs(flat(200) - 100) < 1, `a flat cut stays at the outline at 200 mm: ${flat(200).toFixed(1)}`);
});

test('an outline-cut cushion domes on its faces, and still fills its size', () => {
  // a back cushion's side profile, 200 deep and 500 high, cut 600 across (along x)
  const outline: [number, number][] = [[-100, -250], [100, -250], [100, 250], [-100, 250]];
  const cut = (soft: Partial<Part>) => extrude({ outer: outline }, [600, 500, 200], [0, 0, 0], { axis: 'x', bevel: 40, ...soft });
  const box = (m: { pos: number[] }) => { const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity]; for (let i = 0; i < m.pos.length; i += 3) for (let k = 0; k < 3; k++) { lo[k] = Math.min(lo[k], m.pos[i + k] * 1000); hi[k] = Math.max(hi[k], m.pos[i + k] * 1000); } return { lo, hi }; };
  const flat = partMesh(cut({})), soft = partMesh(cut({ crown: 30, puff: 25 }));
  for (const m of [flat, soft]) {
    const { lo, hi } = box(m);
    [600, 500, 200].forEach((want, k) => assert.ok(Math.abs(hi[k] - lo[k] - want) < 0.6, `fills its size on axis ${k}: ${(hi[k] - lo[k]).toFixed(1)} against ${want}`));
    for (const x of [...m.pos, ...m.nor]) assert.ok(Number.isFinite(x));
  }
  // the front (z) at the middle of the run is the outline's; near the ends it tucks in
  // (a straight side has points only at its corners, so the front is read off the wall's rows)
  const front = (m: { pos: number[] }, near: (x: number) => boolean) => Math.max(...m.pos.flatMap((v, i) => (i % 3 === 2 && near(m.pos[i - 2] * 1000) ? [v * 1000] : [])));
  assert.ok(Math.abs(front(soft, (x) => Math.abs(x) < 40) - 100) < 1, 'full at the middle of its run');
  assert.ok(front(soft, (x) => Math.abs(Math.abs(x) - 255) < 15) < 100 - 10, 'tucked in toward the seams');
  assert.ok(Math.abs(front(flat, (x) => Math.abs(Math.abs(x) - 255) < 15) - 100) < 1, 'a flat cut stays flat');
  // its cut faces (the ends, along x) dome: the middle reaches the end, the rim sits in from it
  const end = (m: { pos: number[] }, rim: boolean) => Math.max(...m.pos.flatMap((v, i) => (i % 3 === 0 && (rim ? Math.abs(m.pos[i + 1] * 1000) > 245 : Math.abs(m.pos[i + 1] * 1000) < 40 && Math.abs(m.pos[i + 2] * 1000) < 40) ? [v * 1000] : [])));
  assert.ok(Math.abs(end(soft, false) - 300) < 1, 'the dome reaches the end');
  assert.ok(end(soft, true) < 300 - 15, 'its rim sits in');
});
