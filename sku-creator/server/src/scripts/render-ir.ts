// Renders a generator's model to a PNG from a product photo's angles, with no browser: for checking a model against
// its reference photos (a sofa against the store's renders). A small software rasteriser over the same meshes the 3D
// view and the GLB use (@sku/core partMesh), smooth-shaded under a key light, a fill and a soft floor shadow.
//
// Usage: npx tsx src/scripts/render-ir.ts <generator_key> '<params json>' <out.png> [views] [width]
//   views: comma list of 3q (front three-quarter, from the left), 3qr (from the right), front, side, top; default 3q,front,side
//   e.g.  npx tsx src/scripts/render-ir.ts furniture.hlSofa@1 '{"design":"siena","config":"2s"}' /tmp/siena.png
import fs from 'node:fs';
import { getGenerator, partMesh, type GeometryIR, type Part } from '@sku/core';
import { encodePng } from '../services/png.js';

type V3 = [number, number, number];
const VIEWS: Record<string, { az: number; el: number }> = {
  '3q': { az: -32, el: 10 }, '3qr': { az: 32, el: 10 }, front: { az: 0, el: 4 }, side: { az: -90, el: 4 }, top: { az: 0, el: 80 },
};
const lin = (c: number) => { const s = c / 255; return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4; };
const srgb = (l: number) => Math.round(255 * Math.min(1, Math.max(0, l <= 0.0031308 ? l * 12.92 : 1.055 * l ** (1 / 2.4) - 0.055)));
const hex = (h: string): V3 => { const x = h.replace('#', ''); return [lin(parseInt(x.slice(0, 2), 16)), lin(parseInt(x.slice(2, 4), 16)), lin(parseInt(x.slice(4, 6), 16))]; };

export function renderIr(ir: GeometryIR, colorOf: (p: Part) => string, view: { az: number; el: number }, W = 560, H = 420): Uint8Array {
  const SS = 2, w = W * SS, h = H * SS;
  // triangles in world metres
  const tris: { a: V3; b: V3; c: V3; na: V3; nb: V3; nc: V3; col: V3; gloss: number }[] = [];
  const lo: V3 = [Infinity, Infinity, Infinity], hi: V3 = [-Infinity, -Infinity, -Infinity];
  for (const p of ir.parts) {
    if (p.hidden || p.context) continue;
    const m = partMesh(p), at = p.at.map((v) => v / 1000) as V3, col = hex(colorOf(p));
    const gloss = p.finish === 'metal' ? 0.6 : p.finish === 'gloss' ? 0.5 : p.finish === 'fabric' ? 0.03 : 0.12;
    const P = (i: number): V3 => [m.pos[i * 3] + at[0], m.pos[i * 3 + 1] + at[1], m.pos[i * 3 + 2] + at[2]];
    const N = (i: number): V3 => [m.nor[i * 3], m.nor[i * 3 + 1], m.nor[i * 3 + 2]];
    for (let i = 0; i < m.pos.length / 3; i++) { const q = P(i); for (let k = 0; k < 3; k++) { lo[k] = Math.min(lo[k], q[k]); hi[k] = Math.max(hi[k], q[k]); } }
    for (let t = 0; t < m.idx.length; t += 3) tris.push({ a: P(m.idx[t]), b: P(m.idx[t + 1]), c: P(m.idx[t + 2]), na: N(m.idx[t]), nb: N(m.idx[t + 1]), nc: N(m.idx[t + 2]), col, gloss });
  }
  // camera round the piece's centre, far enough to frame it at a 28 degree lens
  const centre: V3 = [(lo[0] + hi[0]) / 2, (lo[1] + hi[1]) / 2, (lo[2] + hi[2]) / 2];
  const radius = Math.hypot(hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2]) / 2, fov = (28 * Math.PI) / 180;
  const az = (view.az * Math.PI) / 180, el = (view.el * Math.PI) / 180, dist = (radius / Math.sin(fov / 2)) * 1.02;
  const eye: V3 = [centre[0] + dist * Math.sin(az) * Math.cos(el), centre[1] + dist * Math.sin(el), centre[2] + dist * Math.cos(az) * Math.cos(el)];
  const f = norm([centre[0] - eye[0], centre[1] - eye[1], centre[2] - eye[2]]), r = norm(cross(f, [0, 1, 0])), u = cross(r, f);
  const focal = h / 2 / Math.tan(fov / 2);
  const toCam = (q: V3): V3 => { const d: V3 = [q[0] - eye[0], q[1] - eye[1], q[2] - eye[2]]; return [dot(d, r), dot(d, u), dot(d, f)]; };
  const light = norm([-0.45, 0.8, 0.55]), fill = norm([0.6, 0.3, 0.5]);
  const zb = new Float32Array(w * h).fill(Infinity), img = new Float32Array(w * h * 3);
  // a warm studio floor, darker under the piece (a contact shadow)
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const i = (y * w + x) * 3, g = 0.82 - (y / h) * 0.06; img[i] = g; img[i + 1] = g * 0.985; img[i + 2] = g * 0.96; }
  const shadow = (sx: number, sz: number) => {   // soft shadow under the footprint, drawn on the floor plane
    const dx = Math.max(0, Math.abs(sx - centre[0]) - (hi[0] - lo[0]) / 2), dz = Math.max(0, Math.abs(sz - centre[2]) - (hi[2] - lo[2]) / 2);
    return 1 - 0.45 * Math.exp(-(dx * dx + dz * dz) / 0.004);
  };
  // the floor (y = lo[1]) under the piece, shaded by the shadow
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const ray = norm([((x - w / 2) / focal) * r[0] + (-(y - h / 2) / focal) * u[0] + f[0], ((x - w / 2) / focal) * r[1] + (-(y - h / 2) / focal) * u[1] + f[1], ((x - w / 2) / focal) * r[2] + (-(y - h / 2) / focal) * u[2] + f[2]]);
    if (ray[1] >= -1e-6) continue;
    const t = (lo[1] - eye[1]) / ray[1], sx = eye[0] + ray[0] * t, sz = eye[2] + ray[2] * t, s = shadow(sx, sz), i = (y * w + x) * 3;
    img[i] *= s; img[i + 1] *= s; img[i + 2] *= s;
  }
  for (const T of tris) {
    const A = toCam(T.a), B = toCam(T.b), C = toCam(T.c);
    if (A[2] < 0.01 || B[2] < 0.01 || C[2] < 0.01) continue;
    const pj = (q: V3) => [w / 2 + (q[0] / q[2]) * focal, h / 2 - (q[1] / q[2]) * focal, q[2]];
    const a = pj(A), b = pj(B), c = pj(C);
    const area = (b[0] - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (b[1] - a[1]);
    if (Math.abs(area) < 1e-9) continue;
    const x0 = Math.max(0, Math.floor(Math.min(a[0], b[0], c[0]))), x1 = Math.min(w - 1, Math.ceil(Math.max(a[0], b[0], c[0])));
    const y0 = Math.max(0, Math.floor(Math.min(a[1], b[1], c[1]))), y1 = Math.min(h - 1, Math.ceil(Math.max(a[1], b[1], c[1])));
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
      const px = x + 0.5, py = y + 0.5;
      const w0 = ((b[0] - px) * (c[1] - py) - (c[0] - px) * (b[1] - py)) / area, w1 = ((c[0] - px) * (a[1] - py) - (a[0] - px) * (c[1] - py)) / area, w2 = 1 - w0 - w1;
      if (w0 < 0 || w1 < 0 || w2 < 0) continue;
      const iz = w0 / a[2] + w1 / b[2] + w2 / c[2], z = 1 / iz, k = y * w + x;
      if (z >= zb[k]) continue;
      zb[k] = z;
      // perspective-correct normal, flipped to face the camera (open shapes, inner faces)
      let n = norm([0, 1, 2].map((j) => (w0 * T.na[j]) / a[2] + (w1 * T.nb[j]) / b[2] + (w2 * T.nc[j]) / c[2]) as V3);
      const wp: V3 = [0, 1, 2].map((j) => ((w0 * T.a[j]) / a[2] + (w1 * T.b[j]) / b[2] + (w2 * T.c[j]) / c[2]) * z) as V3;
      const view = norm([eye[0] - wp[0], eye[1] - wp[1], eye[2] - wp[2]]);
      if (dot(n, view) < 0) n = n.map((v) => -v) as V3;
      const diff = 0.62 * Math.max(0, dot(n, light)) + 0.22 * Math.max(0, dot(n, fill)) + 0.2 * (0.5 + 0.5 * n[1]);
      const half = norm([light[0] + view[0], light[1] + view[1], light[2] + view[2]]), spec = T.gloss * Math.max(0, dot(n, half)) ** 40;
      const ao = 0.75 + 0.25 * Math.min(1, (wp[1] - lo[1]) / 0.12 + 0.3);   // a touch darker right by the floor
      for (let j = 0; j < 3; j++) img[k * 3 + j] = T.col[j] * diff * ao * 1.35 + spec;
    }
  }
  // downsample (supersampled edges) to sRGB RGBA
  const out = new Uint8Array(W * H * 4);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    let rr = 0, gg = 0, bb = 0;
    for (let dy = 0; dy < SS; dy++) for (let dx = 0; dx < SS; dx++) { const i = ((y * SS + dy) * w + x * SS + dx) * 3; rr += img[i]; gg += img[i + 1]; bb += img[i + 2]; }
    const o = (y * W + x) * 4, n = SS * SS;
    out[o] = srgb(rr / n); out[o + 1] = srgb(gg / n); out[o + 2] = srgb(bb / n); out[o + 3] = 255;
  }
  return out;
}
function norm(v: V3): V3 { const l = Math.hypot(v[0], v[1], v[2]) || 1; return [v[0] / l, v[1] / l, v[2] / l]; }
function cross(a: V3, b: V3): V3 { return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]; }
function dot(a: V3, b: V3) { return a[0] * b[0] + a[1] * b[1] + a[2] * b[2]; }

/** several views side by side, as one PNG */
export function renderStrip(ir: GeometryIR, colorOf: (p: Part) => string, views: string[], W = 560, H = 420): Uint8Array {
  const shots = views.map((v) => renderIr(ir, colorOf, VIEWS[v] ?? VIEWS['3q'], W, H)), out = new Uint8Array(W * views.length * H * 4);
  shots.forEach((s, n) => { for (let y = 0; y < H; y++) out.set(s.subarray(y * W * 4, (y + 1) * W * 4), (y * W * views.length + n * W) * 4); });
  return encodePng(out, W * views.length, H);
}

if (process.argv[1]?.endsWith('render-ir.ts')) {
  const [key, paramsJson, outPath, viewList, width] = process.argv.slice(2);
  if (!key || !outPath) { console.error("Usage: npx tsx src/scripts/render-ir.ts <generator_key> '<params json>' <out.png> [views] [width]"); process.exit(1); }
  const gen = getGenerator(key);
  if (!gen) { console.error(`No generator ${key}`); process.exit(1); }
  const params = { ...Object.fromEntries(gen.params.map((p) => [p.key, p.default_value])), ...JSON.parse(paramsJson || '{}') };
  const ir = gen.build({ params, spec: undefined } as never) as GeometryIR;
  const W = Number(width) || 560;
  fs.writeFileSync(outPath, renderStrip(ir, (p) => p.color ?? '#9a9087', (viewList || '3q,front,side').split(','), W, Math.round(W * 0.75)));
  console.log(`${outPath}: ${ir.parts.length} parts, ${Math.round(ir.bounds.w)} x ${Math.round(ir.bounds.h)} x ${Math.round(ir.bounds.d)} mm`);
}
