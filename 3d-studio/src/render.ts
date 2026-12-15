// A software renderer with no browser: a generator's model drawn to a PNG from a product photo's angles (three-quarter,
// front, side, top). Smooth-shaded under a key light, a fill and a soft floor shadow, over the same meshes the 3D view and
// the GLB use (partMesh). Since 14 Nov 2026 (PD: the cards looked "very patchy", "sharpened further with more
// accentuation") it draws like a product shot: a studio reflection on glass, gloss and metal, shading where parts meet
// (from the depth), and a fine line where one part meets another, along creases and round the outline (a light one on a
// dark part, so a black TV still shows its bezel, screen and stand). Moved here from designs/scripts/render.ts (14 Nov 2026) for the 3D platform's thumbnails
// (docs/3d-platform.md); the script keeps its command line and draws with this.
import { partMesh, type GeometryIR, type Part } from '../geometry/index.ts';
import { encodePng } from './png.ts';

export type View = { az: number; el: number };
type V3 = [number, number, number];
export const VIEWS: Record<string, View> = {
  '3q': { az: -32, el: 10 }, '3qr': { az: 32, el: 10 }, front: { az: 0, el: 4 }, side: { az: -90, el: 4 }, top: { az: 0, el: 80 },
};
const lin = (c: number) => { const s = c / 255; return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4; };
const srgb = (l: number) => Math.round(255 * Math.min(1, Math.max(0, l <= 0.0031308 ? l * 12.92 : 1.055 * l ** (1 / 2.4) - 0.055)));
const hex = (h: string): V3 => { const x = h.replace('#', ''); return [lin(parseInt(x.slice(0, 2), 16)), lin(parseInt(x.slice(2, 4), 16)), lin(parseInt(x.slice(4, 6), 16))]; };

export function renderIr(ir: GeometryIR, colorOf: (p: Part) => string, view: { az: number; el: number }, W = 560, H = 420): Uint8Array {
  const SS = 3, w = W * SS, h = H * SS;
  // triangles in world metres
  const tris: { a: V3; b: V3; c: V3; na: V3; nb: V3; nc: V3; col: V3; gloss: number; part: number }[] = [];
  let partNo = 0;
  const lo: V3 = [Infinity, Infinity, Infinity], hi: V3 = [-Infinity, -Infinity, -Infinity];
  for (const p of ir.parts) {
    if (p.hidden || p.context) continue;
    const part = partNo++;
    const m = partMesh(p), at = p.at.map((v) => v / 1000) as V3, col = hex(colorOf(p));
    const gloss = p.finish === 'metal' ? 0.6 : p.finish === 'gloss' ? 0.5 : p.finish === 'fabric' ? 0.03 : 0.12;
    // a piece seen from below (a ceiling light) is drawn turned over, top to bottom, so its face is up toward the camera
    const fy = ir.viewFrom === 'below' ? -1 : 1;
    const P = (i: number): V3 => [m.pos[i * 3] + at[0], fy * (m.pos[i * 3 + 1] + at[1]), m.pos[i * 3 + 2] + at[2]];
    const N = (i: number): V3 => [m.nor[i * 3], fy * m.nor[i * 3 + 1], m.nor[i * 3 + 2]];
    for (let i = 0; i < m.pos.length / 3; i++) { const q = P(i); for (let k = 0; k < 3; k++) { lo[k] = Math.min(lo[k], q[k]); hi[k] = Math.max(hi[k], q[k]); } }
    for (let t = 0; t < m.idx.length; t += 3) { const [i1, i2] = fy < 0 ? [m.idx[t + 2], m.idx[t + 1]] : [m.idx[t + 1], m.idx[t + 2]];
      tris.push({ a: P(m.idx[t]), b: P(i1), c: P(i2), na: N(m.idx[t]), nb: N(i1), nc: N(i2), col, gloss, part }); }
  }
  // camera round the piece's centre, far enough to frame it at a 28 degree lens
  const centre: V3 = [(lo[0] + hi[0]) / 2, (lo[1] + hi[1]) / 2, (lo[2] + hi[2]) / 2];
  const radius = Math.hypot(hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2]) / 2, fov = (28 * Math.PI) / 180;
  // a piece pictured from below is looked at more steeply, so its face (a downlight's ring and lens) shows
  const elDeg = ir.viewFrom === 'below' && view.el < 35 ? 35 : view.el;
  const az = (view.az * Math.PI) / 180, el = (elDeg * Math.PI) / 180, dist = (radius / Math.sin(fov / 2)) * 1.02;
  const eye: V3 = [centre[0] + dist * Math.sin(az) * Math.cos(el), centre[1] + dist * Math.sin(el), centre[2] + dist * Math.cos(az) * Math.cos(el)];
  const f = norm([centre[0] - eye[0], centre[1] - eye[1], centre[2] - eye[2]]), r = norm(cross(f, [0, 1, 0])), u = cross(r, f);
  const focal = h / 2 / Math.tan(fov / 2);
  const toCam = (q: V3): V3 => { const d: V3 = [q[0] - eye[0], q[1] - eye[1], q[2] - eye[2]]; return [dot(d, r), dot(d, u), dot(d, f)]; };
  const light = norm([-0.45, 0.8, 0.55]), fill = norm([0.6, 0.3, 0.5]);
  const zb = new Float32Array(w * h).fill(Infinity), img = new Float32Array(w * h * 3);
  // what each pixel shows, for the lines and the contact shading drawn after: its part, its normal
  const pid = new Int32Array(w * h).fill(-1), nb = new Float32Array(w * h * 3);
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
    // a face turned away is not seen (meshes are closed and wound to face out), as in the 3D view and SpaceCraft: drawing
    // it with its normal flipped painted dark slivers along a leaning, swelling cushion's top
    const gn = cross([T.b[0] - T.a[0], T.b[1] - T.a[1], T.b[2] - T.a[2]], [T.c[0] - T.a[0], T.c[1] - T.a[1], T.c[2] - T.a[2]]);
    if (dot(gn, [eye[0] - T.a[0], eye[1] - T.a[1], eye[2] - T.a[2]]) <= 0) continue;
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
      // a smooth normal past the silhouette is laid flat to the eye, not flipped (flipped, it lit as the back)
      const nv = dot(n, view);
      if (nv < 0) n = norm([n[0] - view[0] * nv, n[1] - view[1] * nv, n[2] - view[2] * nv]);
      const diff = 0.66 * Math.max(0, dot(n, light)) + 0.2 * Math.max(0, dot(n, fill)) + 0.18 * (0.5 + 0.5 * n[1]);
      const half = norm([light[0] + view[0], light[1] + view[1], light[2] + view[2]]), spec = T.gloss * Math.max(0, dot(n, half)) ** 60;
      const ao = 0.75 + 0.25 * Math.min(1, (wp[1] - lo[1]) / 0.12 + 0.3);   // a touch darker right by the floor
      // a studio's reflection on glass, gloss and metal: a soft box above, the floor below, stronger at a glancing angle
      const nv2 = Math.max(0, dot(n, view)), rf: V3 = [2 * nv2 * n[0] - view[0], 2 * nv2 * n[1] - view[1], 2 * nv2 * n[2] - view[2]];
      // (a near studio: where the point sits on the piece moves the reflection, so a flat pane shows a diagonal sweep
      // from its upper left, as glass does in a product photo, not one flat tone)
      const ry = rf[1] + 0.9 * (wp[1] - centre[1]) / radius, rx = rf[0] + 0.9 * (wp[0] - centre[0]) / radius;
      const env = 0.04 + 0.6 * smooth(-0.1, 0.8, ry - 0.55 * rx);
      const fres = 0.04 + 0.96 * (1 - nv2) ** 5;
      const refl = (T.gloss >= 0.3 ? (0.1 + 0.5 * fres) * env * (T.gloss / 0.6) * 0.55 : 0) + 0.05 * env;   // a faint sheen on every surface
      for (let j = 0; j < 3; j++) img[k * 3 + j] = T.col[j] * diff * ao * 1.35 + spec + refl;
      pid[k] = T.part; nb[k * 3] = n[0]; nb[k * 3 + 1] = n[1]; nb[k * 3 + 2] = n[2];
    }
  }
  accent(img, zb, pid, nb, w, h, SS);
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
function smooth(a: number, b: number, x: number) { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); }

/** The accents, on the supersampled image: shading where one surface meets another close behind it (from the depth),
 *  then a fine line where parts meet, along a crease and round the outline. A line darkens a light part and lightens a
 *  dark one, so a black appliance's door, panel and handle still read apart. */
function accent(img: Float32Array, zb: Float32Array, pid: Int32Array, nb: Float32Array, w: number, h: number, SS: number) {
  const ao = new Float32Array(w * h).fill(1), R = 5 * SS;
  const dirs = [[1, 0], [-1, 0], [0, 1], [0, -1], [0.7, 0.7], [-0.7, 0.7], [0.7, -0.7], [-0.7, -0.7]];
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const k = y * w + x; if (pid[k] < 0) continue;
    const z = zb[k]; let occ = 0;
    for (const [dx, dy] of dirs) for (const s of [0.35, 1]) {
      const xx = Math.round(x + dx * R * s), yy = Math.round(y + dy * R * s);
      if (xx < 0 || yy < 0 || xx >= w || yy >= h) continue;
      const d = z - zb[xx + yy * w];     // a neighbour nearer the eye, but not far nearer (not the piece in front)
      if (d > z * 0.004 && d < z * 0.06) occ += 1;
    }
    ao[k] = 1 - 0.32 * Math.min(1, occ / 9);
  }
  const line = new Float32Array(w * h), T = Math.max(1, Math.round(SS * 0.7));
  for (let y = T; y < h - T; y++) for (let x = T; x < w - T; x++) {
    const k = y * w + x; if (pid[k] < 0) continue;
    let e = 0;
    for (const o of [T, -T, T * w, -T * w]) {
      const q = k + o;
      if (pid[q] < 0) { e = Math.max(e, 1); continue; }                                   // the outline
      if (zb[q] - zb[k] > zb[k] * 0.012) { e = Math.max(e, 1); continue; }                // a part standing in front of another
      if (pid[q] !== pid[k]) e = Math.max(e, zb[q] < zb[k] ? 0 : 0.75);                    // where two parts meet (drawn once, on the farther)
      const c = nb[k * 3] * nb[q * 3] + nb[k * 3 + 1] * nb[q * 3 + 1] + nb[k * 3 + 2] * nb[q * 3 + 2];
      if (c < 0.85) e = Math.max(e, 0.6 * Math.min(1, (0.85 - c) / 0.35));                 // a crease or a sharp edge
    }
    line[k] = e;
  }
  for (let k = 0; k < w * h; k++) {
    if (pid[k] < 0) continue;
    const i = k * 3, L = 0.2126 * img[i] + 0.7152 * img[i + 1] + 0.0722 * img[i + 2];
    for (let j = 0; j < 3; j++) img[i + j] *= ao[k];
    if (!line[k]) continue;
    if (L < 0.035) for (let j = 0; j < 3; j++) img[i + j] += 0.07 * line[k];              // a dark part: a light line
    else for (let j = 0; j < 3; j++) img[i + j] *= 1 - 0.5 * line[k];                    // a light part: a dark line
  }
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


/** one view, as a PNG */
export function renderPng(ir: GeometryIR, colorOf: (p: Part) => string, view: string, W = 560, H = 420): Uint8Array {
  return encodePng(renderIr(ir, colorOf, VIEWS[view] ?? VIEWS['3q'], W, H), W, H);
}
