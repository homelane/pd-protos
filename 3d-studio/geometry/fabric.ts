// How each upholstery fabric (and a wood's grain) catches light, shared by the 3D view and the GLB export: a tiling
// normal map drawn in code (no image files) at its true scale, and its roughness, sheen and coat. The colour stays the shade's.
import type { FabricKind } from './ir.js';

export interface FabricLook {
  /** the texture's size in pixels (square, tiling) and the patch of fabric it covers, metres */
  px: number; tile_m: number;
  /** how strongly the weave shows, and the surface */
  normalScale: number; roughness: number;
  /** velvet's soft glow at grazing angles (0 to 1), and leather's thin coat */
  sheen: number; sheenRoughness: number; clearcoat: number;
}

export const FABRIC_LOOK: Record<FabricKind, FabricLook> = {
  linen:    { px: 128, tile_m: 0.02, normalScale: 0.55, roughness: 0.92, sheen: 0.15, sheenRoughness: 0.6, clearcoat: 0 },
  velvet:   { px: 128, tile_m: 0.03, normalScale: 0.12, roughness: 0.82, sheen: 1, sheenRoughness: 0.32, clearcoat: 0 },
  boucle:   { px: 128, tile_m: 0.05, normalScale: 1.1, roughness: 1, sheen: 0.25, sheenRoughness: 0.7, clearcoat: 0 },
  leather:  { px: 128, tile_m: 0.06, normalScale: 0.35, roughness: 0.48, sheen: 0, sheenRoughness: 0.5, clearcoat: 0.18 },
  chenille: { px: 128, tile_m: 0.03, normalScale: 0.5, roughness: 0.9, sheen: 0.55, sheenRoughness: 0.45, clearcoat: 0 },
  // solid wood or a wood-grain laminate under a satin polish: open grain lines along the board, a thin coat
  wood:     { px: 128, tile_m: 0.3, normalScale: 0.3, roughness: 0.55, sheen: 0, sheenRoughness: 0.5, clearcoat: 0.12 },
};

// tiling value noise: a hash on a lattice that wraps at `period`, smoothed between lattice points
const hash = (x: number, y: number, seed: number) => {
  let h = (x * 374761393 + y * 668265263 + seed * 2147483647) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967295;
};
function noise(u: number, v: number, period: number, seed: number) {
  const x = u * period, y = v * period, x0 = Math.floor(x), y0 = Math.floor(y), fx = x - x0, fy = y - y0;
  const s = (t: number) => t * t * (3 - 2 * t), w = (a: number) => ((a % period) + period) % period;
  const a = hash(w(x0), w(y0), seed), b = hash(w(x0 + 1), w(y0), seed), c = hash(w(x0), w(y0 + 1), seed), d = hash(w(x0 + 1), w(y0 + 1), seed);
  return a + (b - a) * s(fx) + (c - a) * s(fy) + (a - b - c + d) * s(fx) * s(fy);
}
const fbm = (u: number, v: number, period: number, seed: number) => noise(u, v, period, seed) * 0.6 + noise(u, v, period * 2, seed + 1) * 0.3 + noise(u, v, period * 4, seed + 2) * 0.1;

/** the fabric's surface height across one tile (u, v in 0..1), 0 to 1 */
function height(kind: FabricKind, u: number, v: number): number {
  const TAU = Math.PI * 2;
  if (kind === 'linen') {
    // a plain weave: warp and weft threads passing over and under each other, with slubs in the yarn
    const n = 14, wu = u * n, wv = v * n, over = (Math.floor(wu) + Math.floor(wv)) % 2 === 0;
    const warp = Math.abs(Math.sin(Math.PI * wu)), weft = Math.abs(Math.sin(Math.PI * wv));
    return (over ? 0.55 * weft + 0.45 * warp * weft : 0.55 * warp + 0.45 * warp * weft) * 0.8 + fbm(u, v, 8, 3) * 0.2;
  }
  if (kind === 'velvet') return fbm(u, v, 32, 5);   // a short dense pile: fine, soft grain only
  if (kind === 'boucle') {
    // loops of yarn: clusters of little curls, in a tiling scatter
    let h = 0;
    const cells = 7;
    for (let i = -1; i <= cells; i++) for (let j = -1; j <= cells; j++) {
      for (let k = 0; k < 2; k++) {
        const cx = (i + hash(((i % cells) + cells) % cells, ((j % cells) + cells) % cells, 11 + k)) / cells;
        const cy = (j + hash(((i % cells) + cells) % cells, ((j % cells) + cells) % cells, 23 + k)) / cells;
        const d = Math.hypot(u - cx, v - cy) * cells, ring = Math.exp(-((d - 0.32) ** 2) / 0.012);
        h = Math.max(h, ring * (0.7 + 0.3 * hash(i, j, 31 + k)));
      }
    }
    return h * 0.85 + fbm(u, v, 16, 9) * 0.15;
  }
  if (kind === 'leather') {
    // grain: soft creases between small cells
    const a = fbm(u, v, 6, 13), b = fbm(u + 0.37, v + 0.71, 12, 17);
    return 1 - Math.abs(a - b) * 2.2 + noise(u, v, 48, 19) * 0.08;
  }
  if (kind === 'wood') {
    // grain: lines running along u, wandering a little, with pores; integer frequencies so the tile wraps
    const grain = 0.5 + 0.5 * Math.sin(TAU * (v * 9 + fbm(u, v, 3, 41) * 1.6 + fbm(u, v, 2, 47) * 0.6));
    return grain * grain * 0.8 + noise(u, v, 64, 43) * 0.12 + fbm(u, v, 16, 45) * 0.08;
  }
  // chenille: soft raised ribs with a velvety tuft along them
  return 0.6 * (0.5 + 0.5 * Math.sin(TAU * v * 10 + fbm(u, v, 4, 21) * 3)) + 0.4 * fbm(u, v, 24, 23);
}

const cache = new Map<FabricKind, Uint8Array<ArrayBuffer>>();
/** The fabric's tiling normal map, RGBA, `FABRIC_LOOK[kind].px` square (tangent space, +z up). */
export function fabricNormalMap(kind: FabricKind): Uint8Array<ArrayBuffer> {
  const hit = cache.get(kind);
  if (hit) return hit;
  const n = FABRIC_LOOK[kind].px, hgt = new Float32Array(n * n);
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) hgt[y * n + x] = height(kind, x / n, y / n);
  const out = new Uint8Array(n * n * 4), at = (x: number, y: number) => hgt[(((y + n) % n) * n) + ((x + n) % n)], k = 2.2;
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const dx = (at(x + 1, y) - at(x - 1, y)) * k, dy = (at(x, y + 1) - at(x, y - 1)) * k, len = Math.hypot(dx, dy, 1), i = (y * n + x) * 4;
    out[i] = Math.round(((-dx / len) * 0.5 + 0.5) * 255); out[i + 1] = Math.round(((-dy / len) * 0.5 + 0.5) * 255);
    out[i + 2] = Math.round(((1 / len) * 0.5 + 0.5) * 255); out[i + 3] = 255;
  }
  cache.set(kind, out);
  return out;
}

// How much a fabric's colour moves across its weave (PD, 9 Nov 2026: "keep the view as close to photoreal as possible
// when it is put in the 3D canvas of spacecraft"): yarn darker in the gaps between threads, a boucle's loops lighter than
// the ground, a wood's grain lines darker than its board. Multiplied into the colour; the GLB divides its colour by the
// map's mean so the fabric still averages to the colour read off its photo.
const TONE: Record<FabricKind, number> = { linen: 0.2, velvet: 0.07, boucle: 0.3, leather: 0.1, chenille: 0.16, wood: 0.26 };
const toneCache = new Map<FabricKind, { rgba: Uint8Array<ArrayBuffer>; mean: number }>();
const toLinear = (c: number) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
/** The fabric's tiling tone map, RGBA grey (sRGB), the same tile as its normal map, and its mean in linear light. */
export function fabricToneMap(kind: FabricKind): { rgba: Uint8Array<ArrayBuffer>; mean: number } {
  const hit = toneCache.get(kind);
  if (hit) return hit;
  const n = FABRIC_LOOK[kind].px, out = new Uint8Array(n * n * 4), a = TONE[kind];
  let sum = 0;
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const v = Math.max(0, Math.min(1, 1 - a + a * height(kind, x / n, y / n))), g = Math.round(v * 255), i = (y * n + x) * 4;
    out[i] = out[i + 1] = out[i + 2] = g; out[i + 3] = 255;
    sum += toLinear(g / 255);
  }
  const res = { rgba: out, mean: sum / (n * n) };
  toneCache.set(kind, res);
  return res;
}

/** A shade that is a wood (a wood-grain laminate, a veneer): its parts are drawn with the wood's grain, at true scale,
 *  in the 3D view and the GLB, so a unit in a wood laminate reads as wood rather than a flat colour (17 Oct 2026). */
export const isWoodShade = (name: string | null | undefined) =>
  !!name && /\b(wood|woods|oak|walnut|teak|pine|maple|cherry|acacia|wenge|mahogany|elm|birch|sheesham|pearwood|rosewood|veneer)\b/i.test(name);
