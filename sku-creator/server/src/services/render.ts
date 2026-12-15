// A picture of a SKU's model, drawn on the server so the Create chat can look at what it built and compare it with the
// product's photos (PD, 17 Oct 2026: the chat should be as strong as the one that modelled the beds, which looked at
// its models against the store's photos and corrected them). The same meshes the GLB export and the 3D preview use,
// drawn by a small software rasteriser: a depth buffer, smooth shading from a key light, a fill and the sky, a
// little shine on metal and gloss, glass let through, and lines where the depth or the surface turns, so seams,
// channels and tufting read. Views side by side in one PNG: from the front, three-quarters and the side.

import { partMesh, type GeometryIR, type Part } from '@sku/core';
import { encodePng } from './png.js';

export type ViewName = 'front' | 'three_quarter' | 'side' | 'top' | 'back_three_quarter';
const VIEWS: Record<ViewName, { yaw: number; pitch: number; label: string }> = {
  front: { yaw: 0, pitch: 8, label: 'front' },
  three_quarter: { yaw: 38, pitch: 20, label: 'three-quarter' },
  side: { yaw: 90, pitch: 6, label: 'side' },
  top: { yaw: 0, pitch: 80, label: 'top' },
  back_three_quarter: { yaw: 145, pitch: 20, label: 'back' },
};

type V3 = [number, number, number];
const sub = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const dot = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const norm = (a: V3): V3 => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
const lin = (c: number) => { const v = c / 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; };
const srgb = (v: number) => Math.round(255 * Math.min(1, Math.max(0, v <= 0.0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055)));
const hexLin = (hex: string): V3 => { const h = /^#?([0-9a-f]{6})$/i.exec(hex)?.[1] ?? 'c8ccd1'; return [lin(parseInt(h.slice(0, 2), 16)), lin(parseInt(h.slice(2, 4), 16)), lin(parseInt(h.slice(4, 6), 16))]; };

interface Mat { color: V3; spec: number; shin: number; metal: boolean; glass: boolean; emissive: boolean; sheen: number }
function matOf(p: Part, hex: string): Mat {
  const f = p.finish ?? 'satin', color = hexLin(hex);
  return {
    color, metal: f === 'metal', glass: f === 'glass' || (p.opacity ?? 1) < 0.6, emissive: f === 'emissive',
    spec: f === 'metal' ? 0.55 : f === 'gloss' ? 0.45 : f === 'glass' ? 0.6 : f === 'satin' ? 0.12 : f === 'fabric' || p.fabric ? 0.02 : 0.06,
    shin: f === 'metal' ? 40 : f === 'gloss' || f === 'glass' ? 80 : 18,
    sheen: p.fabric && p.fabric !== 'wood' ? 0.18 : 0,
  };
}

interface Mesh { pos: Float32Array; nor: Float32Array; idx: Uint32Array; mat: Mat }

/** every part's mesh in metres, where it stands */
function meshesOf(ir: GeometryIR, colorFor: (p: Part) => string): Mesh[] {
  const out: Mesh[] = [];
  for (const p of ir.parts) {
    if (p.hidden || p.context) continue;
    const m = partMesh(p), at = p.at.map((v) => v / 1000);
    const pos = new Float32Array(m.pos.length);
    for (let i = 0; i < m.pos.length; i += 3) { pos[i] = m.pos[i] + at[0]; pos[i + 1] = m.pos[i + 1] + at[1]; pos[i + 2] = m.pos[i + 2] + at[2]; }
    out.push({ pos, nor: Float32Array.from(m.nor), idx: Uint32Array.from(m.idx), mat: matOf(p, colorFor(p)) });
  }
  return out;
}

const KEY = norm([0.45, 0.85, 0.65]), FILL = norm([-0.7, 0.35, 0.45]), RIM = norm([0.1, 0.4, -0.9]);
const BG_TOP: V3 = hexLin('#f6f4f0'), BG_BOT: V3 = hexLin('#e6e1d8');

/** one view: RGBA pixels, w x h */
function renderView(meshes: Mesh[], bounds: { min: V3; max: V3 }, view: { yaw: number; pitch: number }, w: number, h: number): Uint8Array {
  const S = 2, W = w * S, H = h * S;
  const c: V3 = [(bounds.min[0] + bounds.max[0]) / 2, (bounds.min[1] + bounds.max[1]) / 2, (bounds.min[2] + bounds.max[2]) / 2];
  const ext = sub(bounds.max, bounds.min), radius = Math.max(0.05, Math.hypot(ext[0], ext[1], ext[2]) / 2);
  const fov = (30 * Math.PI) / 180, focal = (Math.min(W, H) / 2) / Math.tan(fov / 2);
  const yaw = (view.yaw * Math.PI) / 180, pitch = (view.pitch * Math.PI) / 180;
  const toEye: V3 = [Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch)];
  const fwd: V3 = [-toEye[0], -toEye[1], -toEye[2]], right = norm(cross(fwd, Math.abs(fwd[1]) > 0.98 ? [0, 0, -1] : [0, 1, 0])), up = cross(right, fwd);
  // as close as the model's box allows: every corner inside the frame, a margin round it (a wide, low bed fills its view)
  let dist = 0.3;
  for (const x of [bounds.min[0], bounds.max[0]]) for (const y of [bounds.min[1], bounds.max[1]]) for (const z of [bounds.min[2], bounds.max[2]]) {
    const o = sub([x, y, z], c), along = dot(o, fwd);
    dist = Math.max(dist, (Math.abs(dot(o, right)) * focal) / (0.45 * W) - along, (Math.abs(dot(o, up)) * focal) / (0.4 * H) - along);
  }
  const eye: V3 = [c[0] + dist * toEye[0], c[1] + dist * toEye[1], c[2] + dist * toEye[2]];
  const depth = new Float32Array(W * H).fill(Infinity), col = new Float32Array(W * H * 3), nbuf = new Float32Array(W * H * 3);
  const glassBuf: { i: number; c: V3; a: number }[] = [];
  const viewDir = (p: V3) => norm(sub(eye, p));

  const proj = (x: number, y: number, z: number): [number, number, number] => {
    const d: V3 = [x - eye[0], y - eye[1], z - eye[2]];
    const cz = dot(d, fwd);
    return [W / 2 + (dot(d, right) / cz) * focal, H / 2 - (dot(d, up) / cz) * focal, cz];
  };
  const shade = (n: V3, p: V3, m: Mat): V3 => {
    const v = viewDir(p);
    if (dot(n, v) < 0) n = [-n[0], -n[1], -n[2]];
    if (m.emissive) return [m.color[0] * 1.2, m.color[1] * 1.2, m.color[2] * 1.2];
    const kd = Math.max(0, dot(n, KEY)) * 0.95, fd = Math.max(0, dot(n, FILL)) * 0.32, rd = Math.max(0, dot(n, RIM)) * 0.12;
    const sky = 0.32 + 0.18 * n[1];
    const diff = m.metal ? 0.35 : 1;
    const hv = norm([KEY[0] + v[0], KEY[1] + v[1], KEY[2] + v[2]]);
    const sp = m.spec * Math.max(0, dot(n, hv)) ** m.shin * (kd > 0 ? 1 : 0);
    const sheen = m.sheen * (1 - Math.max(0, dot(n, v))) ** 3;
    const env = m.metal ? 0.25 + 0.35 * Math.max(0, n[1]) : 0;
    return [0, 1, 2].map((k) => m.color[k] * diff * (kd + fd + rd + sky) + sp + sheen * m.color[k] + env * m.color[k]) as V3;
  };

  for (const m of meshes) {
    const { pos, nor, idx } = m;
    const sp = new Float32Array((pos.length / 3) * 3);
    for (let i = 0; i < pos.length; i += 3) { const q = proj(pos[i], pos[i + 1], pos[i + 2]); sp[i] = q[0]; sp[i + 1] = q[1]; sp[i + 2] = q[2]; }
    for (let t = 0; t < idx.length; t += 3) {
      const a = idx[t] * 3, b = idx[t + 1] * 3, d = idx[t + 2] * 3;
      if (sp[a + 2] <= 0.01 || sp[b + 2] <= 0.01 || sp[d + 2] <= 0.01) continue;
      const x0 = sp[a], y0 = sp[a + 1], x1 = sp[b], y1 = sp[b + 1], x2 = sp[d], y2 = sp[d + 1];
      const area = (x1 - x0) * (y2 - y0) - (x2 - x0) * (y1 - y0);
      if (Math.abs(area) < 1e-6) continue;
      const minX = Math.max(0, Math.floor(Math.min(x0, x1, x2))), maxX = Math.min(W - 1, Math.ceil(Math.max(x0, x1, x2)));
      const minY = Math.max(0, Math.floor(Math.min(y0, y1, y2))), maxY = Math.min(H - 1, Math.ceil(Math.max(y0, y1, y2)));
      if (minX > maxX || minY > maxY) continue;
      const iz0 = 1 / sp[a + 2], iz1 = 1 / sp[b + 2], iz2 = 1 / sp[d + 2];
      for (let py = minY; py <= maxY; py++) {
        const yy = py + 0.5;
        for (let px = minX; px <= maxX; px++) {
          const xx = px + 0.5;
          let w0 = (x1 - xx) * (y2 - yy) - (x2 - xx) * (y1 - yy), w1 = (x2 - xx) * (y0 - yy) - (x0 - xx) * (y2 - yy), w2 = (x0 - xx) * (y1 - yy) - (x1 - xx) * (y0 - yy);
          if (area < 0) { w0 = -w0; w1 = -w1; w2 = -w2; }
          if (w0 < 0 || w1 < 0 || w2 < 0) continue;
          const s2 = Math.abs(area); w0 /= s2; w1 /= s2; w2 /= s2;
          const iz = w0 * iz0 + w1 * iz1 + w2 * iz2, z = 1 / iz, pi = py * W + px;
          if (z >= depth[pi]) continue;
          // perspective-correct position and normal
          const k0 = (w0 * iz0) / iz, k1 = (w1 * iz1) / iz, k2 = (w2 * iz2) / iz;
          const P: V3 = [pos[a] * k0 + pos[b] * k1 + pos[d] * k2, pos[a + 1] * k0 + pos[b + 1] * k1 + pos[d + 1] * k2, pos[a + 2] * k0 + pos[b + 2] * k1 + pos[d + 2] * k2];
          const N = norm([nor[a] * k0 + nor[b] * k1 + nor[d] * k2, nor[a + 1] * k0 + nor[b + 1] * k1 + nor[d + 1] * k2, nor[a + 2] * k0 + nor[b + 2] * k1 + nor[d + 2] * k2]);
          if (m.mat.glass) { glassBuf.push({ i: pi, c: shade(N, P, m.mat), a: 0.3 }); continue; }
          depth[pi] = z;
          const rgb = shade(N, P, m.mat);
          col[pi * 3] = rgb[0]; col[pi * 3 + 1] = rgb[1]; col[pi * 3 + 2] = rgb[2];
          nbuf[pi * 3] = N[0]; nbuf[pi * 3 + 1] = N[1]; nbuf[pi * 3 + 2] = N[2];
        }
      }
    }
  }
  // the background, a soft shadow on the floor under the item, then lines where the depth or the surface turns
  const floorY = bounds.min[1];
  for (let py = 0; py < H; py++) for (let px = 0; px < W; px++) {
    const pi = py * W + px;
    if (depth[pi] !== Infinity) continue;
    const t = py / H, bg = [0, 1, 2].map((k) => BG_TOP[k] * (1 - t) + BG_BOT[k] * t);
    // where the ray meets the floor: darker the nearer it is to under the item
    const dx = (px + 0.5 - W / 2) / focal, dy = -(py + 0.5 - H / 2) / focal;
    const ray = norm([fwd[0] + right[0] * dx + up[0] * dy, fwd[1] + right[1] * dx + up[1] * dy, fwd[2] + right[2] * dx + up[2] * dy]);
    let k = 1;
    if (ray[1] < -1e-3) {
      const s = (floorY - eye[1]) / ray[1], fx = eye[0] + ray[0] * s, fz = eye[2] + ray[2] * s;
      const ox = Math.max(0, Math.abs(fx - c[0]) - ext[0] / 2), oz = Math.max(0, Math.abs(fz - c[2]) - ext[2] / 2), o = Math.hypot(ox, oz);
      k = 1 - 0.28 * Math.exp(-o / (radius * 0.12));
    }
    col[pi * 3] = bg[0] * k; col[pi * 3 + 1] = bg[1] * k; col[pi * 3 + 2] = bg[2] * k;
  }
  for (const g of glassBuf) { if (depth[g.i] !== Infinity && 0) continue; for (let k = 0; k < 3; k++) col[g.i * 3 + k] = col[g.i * 3 + k] * (1 - g.a) + g.c[k] * g.a; }
  const edge = new Float32Array(W * H);
  for (let py = 1; py < H - 1; py++) for (let px = 1; px < W - 1; px++) {
    const pi = py * W + px, z = depth[pi];
    let e = 0;
    for (const qi of [pi - 1, pi + 1, pi - W, pi + W]) {
      const zq = depth[qi];
      if ((z === Infinity) !== (zq === Infinity)) { e = Math.max(e, z === Infinity ? 0 : 1); continue; }
      if (z === Infinity) continue;
      if (Math.abs(zq - z) / z > 0.012) e = Math.max(e, zq > z ? 0.85 : 0.2);
      const nd = nbuf[pi * 3] * nbuf[qi * 3] + nbuf[pi * 3 + 1] * nbuf[qi * 3 + 1] + nbuf[pi * 3 + 2] * nbuf[qi * 3 + 2];
      if (nd < 0.82) e = Math.max(e, 0.35);
    }
    edge[pi] = e;
  }
  const out = new Uint8Array(w * h * 4);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    let r = 0, g = 0, bl = 0;
    for (let sy = 0; sy < S; sy++) for (let sx = 0; sx < S; sx++) {
      const pi = (y * S + sy) * W + (x * S + sx), k = 1 - 0.55 * edge[pi];
      r += col[pi * 3] * k; g += col[pi * 3 + 1] * k; bl += col[pi * 3 + 2] * k;
    }
    const n = S * S, o = (y * w + x) * 4;
    // a gentle roll-off so whites keep their shape
    const tone = (v: number) => v / (1 + v * 0.18);
    out[o] = srgb(tone(r / n)); out[o + 1] = srgb(tone(g / n)); out[o + 2] = srgb(tone(bl / n)); out[o + 3] = 255;
  }
  return out;
}

/**
 * The model from several sides, side by side in one PNG (w x h each, a gap between), and which views they are.
 * Draws in a second or two for a bed with its bedding.
 */
export function renderModel(ir: GeometryIR, colorFor: (p: Part) => string, views: ViewName[] = ['front', 'three_quarter', 'side'], w = 560, h = 440,
  /** a photo to set first, at the same height, so the model is compared with it in one picture */
  beside?: { rgba: Uint8Array; w: number; h: number }): { png: Uint8Array; views: string[]; width: number; height: number } {
  const meshes = meshesOf(ir, colorFor);
  const min: V3 = [Infinity, Infinity, Infinity], max: V3 = [-Infinity, -Infinity, -Infinity];
  for (const m of meshes) for (let i = 0; i < m.pos.length; i += 3) for (let k = 0; k < 3; k++) { min[k] = Math.min(min[k], m.pos[i + k]); max[k] = Math.max(max[k], m.pos[i + k]); }
  if (!meshes.length) { min[0] = min[1] = min[2] = -0.5; max[0] = max[1] = max[2] = 0.5; }
  // the floor is y = 0 in every model: an item that hangs or floats (a suspended console, a wall unit) is drawn off it
  else min[1] = Math.min(min[1], 0);
  const gap = 6, pw = beside ? Math.min(beside.w, 2 * w) + gap : 0, W = pw + views.length * w + (views.length - 1) * gap, out = new Uint8Array(W * h * 4).fill(255);
  if (beside) for (let y = 0; y < Math.min(h, beside.h); y++) out.set(beside.rgba.subarray(y * beside.w * 4, y * beside.w * 4 + (pw - gap) * 4), y * W * 4);
  views.forEach((vn, i) => {
    const px = renderView(meshes, { min, max }, VIEWS[vn], w, h), x0 = pw + i * (w + gap);
    for (let y = 0; y < h; y++) out.set(px.subarray(y * w * 4, (y + 1) * w * 4), (y * W + x0) * 4);
  });
  return { png: encodePng(out, W, h), views: [...(beside ? ['the photo'] : []), ...views.map((v) => VIEWS[v].label)], width: W, height: h };
}
