// Seamless procedural textures for the realistic beds (PD, 16 Nov 2026: "the texture and the material need to look as real
// as possible"): each a tile that repeats without a seam, as a height field turned into a normal map, and a grey
// albedo the material's own colour multiplies (glTF baseColorFactor x texture), so one texture serves every colour.
import zlib from 'node:zlib';

// ---- PNG ----
const CRC = (() => { const t = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
const crc32 = (b: Uint8Array) => { let c = 0xffffffff; for (const x of b) c = CRC[(c ^ x) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
const chunk = (type: string, data: Uint8Array) => {
  const out = new Uint8Array(12 + data.length), dv = new DataView(out.buffer);
  dv.setUint32(0, data.length); out.set(Buffer.from(type, 'ascii'), 4); out.set(data, 8);
  dv.setUint32(8 + data.length, crc32(out.subarray(4, 8 + data.length))); return out;
};
/** A PNG of w x h pixels, 1 (grey) or 3 (RGB) channels a pixel. */
export function png(w: number, h: number, ch: 1 | 3, px: Uint8Array): Uint8Array {
  const raw = new Uint8Array(h * (w * ch + 1));
  for (let y = 0; y < h; y++) { raw[y * (w * ch + 1)] = 0; raw.set(px.subarray(y * w * ch, (y + 1) * w * ch), y * (w * ch + 1) + 1); }
  const ihdr = new Uint8Array(13), dv = new DataView(ihdr.buffer);
  dv.setUint32(0, w); dv.setUint32(4, h); ihdr[8] = 8; ihdr[9] = ch === 1 ? 0 : 2; ihdr[10] = 0; ihdr[11] = 0; ihdr[12] = 0;
  const parts = [new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ihdr), chunk('IDAT', zlib.deflateSync(raw, { level: 9 })), chunk('IEND', new Uint8Array(0))];
  const out = new Uint8Array(parts.reduce((a, p) => a + p.length, 0)); let o = 0; for (const p of parts) { out.set(p, o); o += p.length; } return out;
}

// ---- tileable noise ----
const hash = (x: number, y: number, s: number) => { let h = (x * 374761393 + y * 668265263 + s * 2147483647) | 0; h = (h ^ (h >>> 13)) * 1274126177; return ((h ^ (h >>> 16)) >>> 0) / 4294967295; };
const fade = (t: number) => t * t * (3 - 2 * t);
/** value noise, periodic with period p (cells) across the tile */
export function vnoise(u: number, v: number, p: number, seed = 1) {
  const x = u * p, y = v * p, x0 = Math.floor(x), y0 = Math.floor(y), fx = fade(x - x0), fy = fade(y - y0);
  const m = (a: number) => ((a % p) + p) % p, g = (i: number, j: number) => hash(m(i), m(j), seed);
  const a = g(x0, y0), b = g(x0 + 1, y0), c = g(x0, y0 + 1), d = g(x0 + 1, y0 + 1);
  return a + (b - a) * fx + (c - a) * fy + (a - b - c + d) * fx * fy;
}
export function fbm(u: number, v: number, p: number, oct: number, seed = 1) { let s = 0, a = 1, t = 0; for (let o = 0; o < oct; o++) { s += a * vnoise(u, v, p << o, seed + o * 17); t += a; a *= 0.5; } return s / t; }

export interface Tex { png: Uint8Array; size: number }
export interface MapSet { albedo: Tex; normal: Tex; rough?: Tex }

/** a grey albedo (mean near 235, so the colour factor keeps its tone) and a normal map from one height field */
function mapsFrom(N: number, height: (u: number, v: number) => number, shade: (u: number, v: number, h: number) => number, strength: number): MapSet {
  const H = new Float32Array(N * N);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) H[y * N + x] = height(x / N, y / N);
  const alb = new Uint8Array(N * N), nrm = new Uint8Array(N * N * 3);
  const at = (x: number, y: number) => H[((y + N) % N) * N + ((x + N) % N)];
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const h = at(x, y), dx = (at(x + 1, y) - at(x - 1, y)) * strength, dy = (at(x, y + 1) - at(x, y - 1)) * strength;
    let nx = -dx, ny = -dy, nz = 1; const l = Math.hypot(nx, ny, nz); nx /= l; ny /= l; nz /= l;
    const i = (y * N + x) * 3; nrm[i] = Math.round((nx * 0.5 + 0.5) * 255); nrm[i + 1] = Math.round((-ny * 0.5 + 0.5) * 255); nrm[i + 2] = Math.round((nz * 0.5 + 0.5) * 255);
    alb[y * N + x] = Math.max(0, Math.min(255, Math.round(shade(x / N, y / N, h) * 255)));
  }
  return { albedo: { png: png(N, N, 1, alb), size: N }, normal: { png: png(N, N, 3, nrm), size: N } };
}

/** velvet: a fine pile, its nap crushed a little here and there (the light catches it unevenly) */
export const velvet = (N = 1024) => mapsFrom(N,
  (u, v) => 0.55 * fbm(u, v, 64, 3, 3) + 0.25 * vnoise(u, v, 256, 9) + 0.2 * fbm(u, v, 6, 2, 21),
  (u, v, h) => 0.86 + 0.1 * fbm(u, v, 5, 3, 31) + 0.05 * (h - 0.5), 26);

/** cotton or linen: a plain weave, warp and weft, slubs in the thread */
export const weave = (N = 1024, threads = 96, linen = true) => mapsFrom(N,
  (u, v) => {
    const wu = u * threads, wv = v * threads, iu = Math.floor(wu), iv = Math.floor(wv), over = (iu + iv) & 1;
    const fu = wu - iu, fv = wv - iv, warp = Math.sin(Math.PI * fu), weft = Math.sin(Math.PI * fv);
    const slub = linen ? 0.3 * vnoise(u, v * 0.15, 48, 5) : 0;
    return 0.5 * (over ? warp : weft) + 0.25 * (over ? weft : warp) * 0.6 + slub * 0.4 + 0.1 * vnoise(u, v, 256, 7);
  },
  (u, v, h) => 0.88 + (linen ? 0.07 : 0.04) * fbm(u, v, 8, 3, 41) + 0.05 * (h - 0.5), linen ? 9 : 6);

/** a comforter's quilting: baffle boxes (2 x 2 to the tile) puffed between stitch lines, over a fine cotton weave */
export const quilt = (N = 1024) => mapsFrom(N,
  (u, v) => {
    const cu = (u * 2) % 1, cv = (v * 2) % 1;
    const puff = Math.pow(Math.sin(Math.PI * cu) * Math.sin(Math.PI * cv), 0.35);
    const seam = Math.min(cu, 1 - cu, cv, 1 - cv) < 0.008 ? -0.25 : 0;
    const stitch = Math.min(cu, 1 - cu, cv, 1 - cv) < 0.004 && ((Math.floor((cu + cv) * 180) & 1) === 0) ? -0.15 : 0;
    const wu = u * 220, wv = v * 220, w = 0.05 * Math.sin(Math.PI * (wu % 1)) * Math.sin(Math.PI * (wv % 1));
    return puff * 0.9 + seam + stitch + w + 0.06 * fbm(u, v, 24, 3, 51);
  },
  (u, v, h) => { const cu = (u * 2) % 1, cv = (v * 2) % 1, e = Math.min(cu, 1 - cu, cv, 1 - cv); return 0.83 + 0.12 * Math.min(1, e * 14) + 0.04 * fbm(u, v, 8, 3, 61); }, 14);

/** a chunky knit: stocking stitch, the Vs in columns, each stitch a plump loop */
export const knit = (N = 1024, cols = 16, rows = 22) => mapsFrom(N,
  (u, v) => {
    const cu = u * cols, cv = v * rows, iu = Math.floor(cu), fu = cu - iu, fv = cv - Math.floor(cv);
    // each column two leaning loops (the V), each a rounded ridge
    const side = fu < 0.5 ? fu * 2 : (1 - fu) * 2, lean = fu < 0.5 ? fv - fu * 0.6 : fv - (1 - fu) * 0.6;
    const loop = Math.sin(Math.PI * side) * (0.6 + 0.4 * Math.cos(2 * Math.PI * lean));
    const gap = fu < 0.03 || fu > 0.97 ? -0.4 : 0;
    return Math.max(0, loop) + gap + 0.08 * fbm(u, v, 64, 2, 71);
  },
  (u, v, h) => 0.7 + 0.28 * Math.max(0, Math.min(1, h)) + 0.03 * fbm(u, v, 6, 2, 81), 22);

/** a child's comforter print: small stars scattered on its own colour (RGB: the colour factor stays white) */
export function starPrint(N: number, ground: [number, number, number], star: [number, number, number]): Tex {
  const px = new Uint8Array(N * N * 3), stars: { x: number; y: number; r: number; a: number }[] = [];
  for (let i = 0; i < 14; i++) stars.push({ x: hash(i, 1, 91), y: hash(i, 2, 91), r: 0.022 + 0.018 * hash(i, 3, 91), a: hash(i, 4, 91) * Math.PI });
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const u = x / N, v = y / N; let inStar = false;
    for (const s of stars) for (const ox of [-1, 0, 1]) for (const oy of [-1, 0, 1]) {
      const dx = u - s.x - ox, dy = v - s.y - oy, d = Math.hypot(dx, dy); if (d > s.r) continue;
      const t = Math.atan2(dy, dx) + s.a, k = Math.cos(5 * t) * 0.5 + 0.5, rr = s.r * (0.45 + 0.55 * k);
      if (d < rr) inStar = true;
    }
    const n = 0.95 + 0.05 * fbm(u, v, 16, 2, 99), c = inStar ? star : ground, i = (y * N + x) * 3;
    px[i] = Math.round(c[0] * n); px[i + 1] = Math.round(c[1] * n); px[i + 2] = Math.round(c[2] * n);
  }
  return { png: png(N, N, 3, px), size: N };
}
