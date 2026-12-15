// Scanned fabrics for the real look (assets/ from real/fetch-assets.ts, Poly Haven, CC0). Each scan becomes three
// textures for a glTF material:
//   albedo  the scan's weave and pile in grey, its mean lifted to about 0.8, so the item's own colour (the material's
//           base colour factor) gives the shade: one scan serves every colour a fabric comes in
//   normal  the scan's own normal map (OpenGL, as glTF reads it)
//   orm     ambient occlusion in red, roughness in green, no metal in blue (glTF's occlusion and metallic-roughness
//           textures read one image)
// Kept processed in assets/processed/<fabric>-<size>/ as JPEGs, so a model is made in seconds after the first.
// Images are read and written with macOS's sips; the pixels decoded here.
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import zlib from 'node:zlib';
import { png } from './beds/tex.ts';

export const ASSETS = path.resolve(import.meta.dirname, '../assets');
/** each scan's real width in mm (Poly Haven's measure), so the weave is drawn at its own size */
export const SCAN_MM: Record<string, number> = {
  velour_velvet: 284, wool_boucle: 315, ribbed_corduroy: 266, rough_linen: 271, stretch_poplin: 291, terlenka: 266,
  cotton_jersey: 264, knitted_fleece: 266, crepe_satin: 263, curly_teddy_natural: 336,
};
export interface Tex { png: Uint8Array; size: number; mime?: 'image/png' | 'image/jpeg' }
export interface Fabric { id: string; albedo: Tex; normal: Tex; orm: Tex; mm: number }

/** a PNG's pixels (8-bit grey, RGB or RGBA, not interlaced), as RGB */
function decodePng(buf: Buffer): { w: number; h: number; rgb: Uint8Array } {
  let o = 8, w = 0, h = 0, ct = 0; const idat: Buffer[] = [];
  while (o < buf.length) {
    const len = buf.readUInt32BE(o), type = buf.toString('ascii', o + 4, o + 8), data = buf.subarray(o + 8, o + 8 + len);
    if (type === 'IHDR') { w = data.readUInt32BE(0); h = data.readUInt32BE(4); if (data[8] !== 8 || data[12] !== 0) throw new Error('8-bit, not interlaced PNGs only'); ct = data[9]; }
    else if (type === 'IDAT') idat.push(data);
    else if (type === 'IEND') break;
    o += 12 + len;
  }
  const ch = ct === 0 ? 1 : ct === 2 ? 3 : ct === 6 ? 4 : ct === 4 ? 2 : 0;
  if (!ch) throw new Error(`PNG colour type ${ct} not read`);
  const raw = zlib.inflateSync(Buffer.concat(idat)), stride = w * ch, cur = new Uint8Array(stride), prev = new Uint8Array(stride), rgb = new Uint8Array(w * h * 3);
  for (let y = 0; y < h; y++) {
    const f = raw[y * (stride + 1)], line = raw.subarray(y * (stride + 1) + 1, (y + 1) * (stride + 1));
    for (let i = 0; i < stride; i++) {
      const a = i >= ch ? cur[i - ch] : 0, b = prev[i], c = i >= ch ? prev[i - ch] : 0;
      let v = line[i];
      if (f === 1) v += a; else if (f === 2) v += b; else if (f === 3) v += (a + b) >> 1;
      else if (f === 4) { const p = a + b - c, pa = Math.abs(p - a), pb = Math.abs(p - b), pc = Math.abs(p - c); v += pa <= pb && pa <= pc ? a : pb <= pc ? b : c; }
      cur[i] = v & 255;
    }
    for (let x = 0; x < w; x++) for (let k = 0; k < 3; k++) rgb[(y * w + x) * 3 + k] = cur[x * ch + (ch >= 3 ? k : 0)];
    prev.set(cur);
  }
  return { w, h, rgb };
}
const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'studio-fabric-'));
/** an image file's pixels at size x size */
function read(file: string, size: number) {
  if (size <= 0) throw new Error('a size');
  const d = tmp(), out = path.join(d, 'x.png');
  try { execFileSync('sips', ['-s', 'format', 'png', '-z', String(size), String(size), file, '--out', out], { stdio: 'ignore' }); return decodePng(fs.readFileSync(out)); }
  finally { fs.rmSync(d, { recursive: true, force: true }); }
}
/** pixels to a JPEG file */
function writeJpeg(file: string, size: number, ch: 1 | 3, px: Uint8Array, quality = 88) {
  const d = tmp(), p = path.join(d, 'x.png');
  try { fs.writeFileSync(p, png(size, size, ch, px)); execFileSync('sips', ['-s', 'format', 'jpeg', '-s', 'formatOptions', String(quality), p, '--out', file], { stdio: 'ignore' }); }
  finally { fs.rmSync(d, { recursive: true, force: true }); }
}

const cache = new Map<string, Fabric>();
/** A scanned fabric at a texture size (2048 for close-ups, 1024 for a room). */
export function fabric(id: string, size = 2048): Fabric {
  const key = `${id}-${size}`;
  if (cache.has(key)) return cache.get(key)!;
  const src = path.join(ASSETS, 'fabrics', id), dir = path.join(ASSETS, 'processed', key);
  if (!fs.existsSync(path.join(src, 'diff.jpg'))) throw new Error(`no scan ${id}: npm run real:fetch`);
  const files = { albedo: path.join(dir, 'albedo.jpg'), normal: path.join(dir, 'normal.jpg'), orm: path.join(dir, 'orm.jpg') };
  if (!Object.values(files).every((f) => fs.existsSync(f))) {
    fs.mkdirSync(dir, { recursive: true });
    const n = size * size;
    // albedo: luminance, its mean lifted to 0.8 and its contrast kept (a pale scan and a dark one tint alike)
    const diff = read(path.join(src, 'diff.jpg'), size), lum = new Float32Array(n);
    let mean = 0;
    for (let i = 0; i < n; i++) { const r = diff.rgb[i * 3], g = diff.rgb[i * 3 + 1], b = diff.rgb[i * 3 + 2]; lum[i] = 0.2126 * r + 0.7152 * g + 0.0722 * b; mean += lum[i]; }
    mean /= n;
    const alb = new Uint8Array(n);
    for (let i = 0; i < n; i++) alb[i] = Math.max(0, Math.min(255, Math.round(204 + (lum[i] - mean) * 1.15)));
    writeJpeg(files.albedo, size, 1, alb, 84);
    // normal: as scanned
    const nor = read(path.join(src, 'nor_gl.jpg'), size);
    writeJpeg(files.normal, size, 3, nor.rgb, 86);
    // occlusion and roughness in one
    // (at half the size: shading and shine vary more slowly than the weave's relief)
    const hs = size / 2, hn = hs * hs, ao = read(path.join(src, 'ao.jpg'), hs), ro = read(path.join(src, 'rough.jpg'), hs), orm = new Uint8Array(hn * 3);
    for (let i = 0; i < hn; i++) { orm[i * 3] = ao.rgb[i * 3]; orm[i * 3 + 1] = ro.rgb[i * 3]; orm[i * 3 + 2] = 0; }
    writeJpeg(files.orm, hs, 3, orm, 84);
  }
  const t = (f: string, sz = size): Tex => ({ png: new Uint8Array(fs.readFileSync(f)), size: sz, mime: 'image/jpeg' });
  const f: Fabric = { id, albedo: t(files.albedo), normal: t(files.normal), orm: t(files.orm, size / 2), mm: SCAN_MM[id] ?? 270 };
  cache.set(key, f);
  return f;
}
export const hasScans = () => fs.existsSync(path.join(ASSETS, 'manifest.json'));

/** A quilted cover: the scanned fabric with a quilt's seams stitched in, one quilt cell to a repeat of `cellMm`
 *  (the comforter's geometry puffs between the seams; the seams' groove, its stitches and the shade in it are here). */
export function quilted(id: string, cellMm: number, size = 2048): Fabric {
  const key = `${id}-quilted-${size}`;
  if (cache.has(key)) return { ...cache.get(key)!, mm: cellMm };
  fabric(id, size); // its processed maps first (the shading map is read from them)
  const src = path.join(ASSETS, 'fabrics', id), dir = path.join(ASSETS, 'processed', key);
  const files = { albedo: path.join(dir, 'albedo.jpg'), normal: path.join(dir, 'normal.jpg'), orm: path.join(dir, 'orm.jpg') };
  if (!Object.values(files).every((f) => fs.existsSync(f))) {
    fs.mkdirSync(dir, { recursive: true });
    const N = size, n = N * N;
    // the seam: a groove along the cell's edges, a stitch every 4 mm or so along it
    const edgeOf = (u: number, v: number) => Math.min(u, 1 - u, v, 1 - v);
    const along = (u: number, v: number) => (Math.min(u, 1 - u) < Math.min(v, 1 - v) ? v : u);
    const groove = (u: number, v: number) => {
      const e = edgeOf(u, v) * cellMm, a = along(u, v) * cellMm;
      const g = -Math.exp(-((e / 7) ** 2)) * 0.6;                               // the seam pulled in, softly, about 7 mm each side
      const st = e < 0.9 ? -0.18 * Math.max(0, Math.sin((a / 4) * Math.PI * 2)) : 0; // stitches on the line
      return g + st;
    };
    const H = new Float32Array(n);
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) H[y * N + x] = groove(x / N, y / N);
    const at = (x: number, y: number) => H[((y + N) % N) * N + ((x + N) % N)];
    const nor = read(path.join(src, 'nor_gl.jpg'), N), diff = read(path.join(src, 'diff.jpg'), N);
    const out = new Uint8Array(n * 3), alb = new Uint8Array(n);
    let mean = 0; const lum = new Float32Array(n);
    for (let i = 0; i < n; i++) { lum[i] = 0.2126 * diff.rgb[i * 3] + 0.7152 * diff.rgb[i * 3 + 1] + 0.0722 * diff.rgb[i * 3 + 2]; mean += lum[i]; }
    mean /= n;
    const k = 0.9 * (N / cellMm);                                               // the groove's slope per pixel, steep enough to read
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
      const i = y * N + x;
      const sx = -(at(x + 1, y) - at(x - 1, y)) * k, sy = (at(x, y + 1) - at(x, y - 1)) * k;
      const fx = nor.rgb[i * 3] / 127.5 - 1, fy = nor.rgb[i * 3 + 1] / 127.5 - 1, fz = nor.rgb[i * 3 + 2] / 127.5 - 1;
      let ox = fx + sx, oy = fy + sy, oz = fz; const l = Math.hypot(ox, oy, oz) || 1; ox /= l; oy /= l; oz /= l;
      out[i * 3] = Math.round((ox * 0.5 + 0.5) * 255); out[i * 3 + 1] = Math.round((oy * 0.5 + 0.5) * 255); out[i * 3 + 2] = Math.round((oz * 0.5 + 0.5) * 255);
      alb[i] = Math.max(0, Math.min(255, Math.round((204 + (lum[i] - mean) * 1.15) * (1 + 0.04 * H[i]))));
    }
    writeJpeg(files.albedo, N, 1, alb, 84);
    writeJpeg(files.normal, N, 3, out, 86);
    // the shade in the seam on top of the fabric's own
    const hs = N / 2, orm0 = (read(path.join(ASSETS, 'processed', `${id}-${size}`, 'orm.jpg'), hs)), orm = new Uint8Array(hs * hs * 3);
    for (let y = 0; y < hs; y++) for (let x = 0; x < hs; x++) {
      const i = y * hs + x, h = H[(y * 2) * N + x * 2];
      orm[i * 3] = Math.round(orm0.rgb[i * 3] * (1 + 0.25 * h)); orm[i * 3 + 1] = orm0.rgb[i * 3 + 1]; orm[i * 3 + 2] = 0;
    }
    writeJpeg(files.orm, hs, 3, orm, 84);
  }
  const t = (f: string, sz = size): Tex => ({ png: new Uint8Array(fs.readFileSync(f)), size: sz, mime: 'image/jpeg' });
  const f: Fabric = { id: `${id} quilted`, albedo: t(files.albedo), normal: t(files.normal), orm: t(files.orm, size / 2), mm: cellMm };
  cache.set(key, f);
  return f;
}
