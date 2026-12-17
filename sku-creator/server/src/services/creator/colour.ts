// Reading pictures with macOS's sips: the colour of a region of a product photo or a fabric swatch, as #rrggbb, for a
// fabric or finish whose swatch carries no colour code (the picture cropped and shrunk to a 16 x 16 BMP, its pixels
// averaged in linear light, as the Core Finish import does in coreFinish.ts); and a photo's pixels, to set beside a
// drawing of the model so the two can be compared in one picture (look_at_model).

import { execFile } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { promisify } from 'node:util';
import { bmpAverage } from '../coreFinish.js';

const run = promisify(execFile);

/** A region of the picture as shares of its width and height, from its top-left corner. */
export interface Region { x: number; y: number; w: number; h: number }

export async function sampleColour(buf: Buffer, region?: Region): Promise<{ hex: string; width: number; height: number; pixels: { x: number; y: number; w: number; h: number } }> {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'sku-colour-'));
  try {
    const src = path.join(dir, 'in'), crop = path.join(dir, 'crop.png'), bmp = path.join(dir, 'out.bmp');
    fs.writeFileSync(src, buf);
    const info = (await run('sips', ['-g', 'pixelWidth', '-g', 'pixelHeight', src])).stdout;
    const W = Number(/pixelWidth:\s*(\d+)/.exec(info)?.[1]), H = Number(/pixelHeight:\s*(\d+)/.exec(info)?.[1]);
    if (!W || !H) throw new Error('that file is not a picture sips can read');
    const r = region ?? { x: 0, y: 0, w: 1, h: 1 };
    const clamp = (v: number) => Math.min(1, Math.max(0, v));
    const x = Math.round(clamp(r.x) * W), y = Math.round(clamp(r.y) * H);
    const w = Math.max(1, Math.min(W - x, Math.round(clamp(r.w) * W))), h = Math.max(1, Math.min(H - y, Math.round(clamp(r.h) * H)));
    await run('sips', ['-c', String(h), String(w), '--cropOffset', String(y), String(x), '-s', 'format', 'png', src, '--out', crop]);
    await run('sips', ['-s', 'format', 'bmp', '-z', '16', '16', crop, '--out', bmp]);
    return { hex: bmpAverage(fs.readFileSync(bmp)), width: W, height: H, pixels: { x, y, w, h } };
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
}

/** A photo's pixels, `height` high (RGBA, top row first), its plain white or light margins trimmed so the product fills it. */
export async function pictureRgba(buf: Buffer, height: number): Promise<{ rgba: Uint8Array; w: number; h: number }> {
  const full = await decode(buf, Math.max(height, 900));
  // the product's box: rows and columns with a pixel clearly off the margin's colour (the corner's)
  const at = (x: number, y: number) => (y * full.w + x) * 4, bg = [0, 1, 2].map((c) => full.rgba[c]);
  const off = (x: number, y: number) => { const o = at(x, y); return Math.abs(full.rgba[o] - bg[0]) + Math.abs(full.rgba[o + 1] - bg[1]) + Math.abs(full.rgba[o + 2] - bg[2]) > 36; };
  let x0 = full.w, x1 = -1, y0 = full.h, y1 = -1;
  for (let y = 0; y < full.h; y += 2) for (let x = 0; x < full.w; x += 2) if (off(x, y)) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
  if (x1 < 0 || (x1 - x0) * (y1 - y0) > 0.85 * full.w * full.h) return scale(full, 0, 0, full.w, full.h, height);   // a room photo: as it is
  const m = Math.round(0.04 * Math.max(x1 - x0, y1 - y0));
  return scale(full, Math.max(0, x0 - m), Math.max(0, y0 - m), Math.min(full.w, x1 + m), Math.min(full.h, y1 + m), height);
}

/** a region of a picture, scaled (bilinear) to `height` high */
function scale(p: { rgba: Uint8Array; w: number; h: number }, x0: number, y0: number, x1: number, y1: number, height: number) {
  const sw = x1 - x0, sh = y1 - y0, h = height, w = Math.max(1, Math.round((sw * h) / sh)), rgba = new Uint8Array(w * h * 4);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const fx = x0 + ((x + 0.5) * sw) / w - 0.5, fy = y0 + ((y + 0.5) * sh) / h - 0.5;
    const ax = Math.max(0, Math.min(p.w - 1, Math.floor(fx))), ay = Math.max(0, Math.min(p.h - 1, Math.floor(fy)));
    const bx = Math.min(p.w - 1, ax + 1), by = Math.min(p.h - 1, ay + 1), tx = Math.min(1, Math.max(0, fx - ax)), ty = Math.min(1, Math.max(0, fy - ay));
    for (let c = 0; c < 4; c++) {
      const v = (p.rgba[(ay * p.w + ax) * 4 + c] * (1 - tx) + p.rgba[(ay * p.w + bx) * 4 + c] * tx) * (1 - ty)
        + (p.rgba[(by * p.w + ax) * 4 + c] * (1 - tx) + p.rgba[(by * p.w + bx) * 4 + c] * tx) * ty;
      rgba[(y * w + x) * 4 + c] = Math.round(v);
    }
  }
  return { rgba, w, h };
}

async function decode(buf: Buffer, height: number): Promise<{ rgba: Uint8Array; w: number; h: number }> {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'sku-photo-'));
  try {
    const src = path.join(dir, 'in'), bmp = path.join(dir, 'out.bmp');
    fs.writeFileSync(src, buf);
    await run('sips', ['-s', 'format', 'bmp', '--resampleHeight', String(height), src, '--out', bmp]);
    const b = fs.readFileSync(bmp), off = b.readUInt32LE(10), w = b.readInt32LE(18), hh = b.readInt32LE(22), h = Math.abs(hh), bpp = b.readUInt16LE(28) / 8;
    if (bpp < 3) throw new Error('an unexpected picture format');
    const stride = Math.ceil((w * bpp) / 4) * 4, rgba = new Uint8Array(w * h * 4);
    for (let y = 0; y < h; y++) {
      const row = off + (hh > 0 ? h - 1 - y : y) * stride;
      for (let x = 0; x < w; x++) {
        const p = row + x * bpp, o = (y * w + x) * 4;
        rgba[o] = b[p + 2]; rgba[o + 1] = b[p + 1]; rgba[o + 2] = b[p]; rgba[o + 3] = 255;
      }
    }
    return { rgba, w, h };
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
}
