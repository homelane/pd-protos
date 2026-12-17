// Reading a sofa's real colour off its photos with Haiku (PD, 9 Nov 2026: "The most important thing is to translate real
// colours to this"): the photo's own colours measured from its pixels, Haiku's reading of the upholstery among them, and
// the pooling of several readings into one colour. Shared by sofa-fabrics.ts (the store's other makers) and
// hl-colours.ts (V1's HomeLane sofas). On V2's own key, inside its $20 cap; a run at most $1.
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import type Anthropic from '@anthropic-ai/sdk';
import { claude, record, spent, usageOf, type Model } from '@v2/agents';
import type { FabricKind } from '@v2/geometry';

export const ROOT = path.resolve(import.meta.dirname, '../../..'), API = process.env.V2_URL ?? 'http://127.0.0.1:4192';
const TOKEN = fs.readFileSync(path.join(ROOT, '.data/token'), 'utf8').trim();
const MODEL: Model = 'claude-haiku-5-5';
export const CAP_TOTAL = 20, CAP_RUN = 1;
const KINDS: FabricKind[] = ['linen', 'velvet', 'chenille', 'boucle', 'leather'];
const port = claude();
if (!port) throw new Error("V2's key is not on this Mac: ~/.protos/sku-creator-v2.env");
let runCost = 0;
/** what this run has spent on Haiku */
export const runSpent = () => runCost;

export const get = async (p: string) => { const r = await fetch(API + p, { headers: { authorization: `Bearer ${TOKEN}` } }); return r.ok ? r : null; };
export const slug = (t: string) => t.toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '');
export const titled = (t: string) => t.replace(/\b[a-z]/g, (c) => c.toUpperCase());

/** the photo's colours by how much of it each covers, with where it sits: the sofa's own among the room's */
export function swatchesOf(jpg: Buffer): { hex: string; share: number; where: string }[] {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'v2-sw-'));
  try {
    fs.writeFileSync(path.join(dir, 'a.jpg'), jpg);
    execFileSync('sips', ['-Z', '96', '-s', 'format', 'bmp', path.join(dir, 'a.jpg'), '--out', path.join(dir, 'a.bmp')], { stdio: 'ignore' });
    const b = fs.readFileSync(path.join(dir, 'a.bmp'));
    const off = b.readUInt32LE(10), w = b.readInt32LE(18), hRaw = b.readInt32LE(22), h = Math.abs(hRaw), bpp = b.readUInt16LE(28) / 8, stride = Math.ceil((w * bpp) / 4) * 4;
    const bins = new Map<string, { n: number; r: number; g: number; b: number; x: number; y: number }>();
    let total = 0;
    for (let row = 0; row < h; row++) for (let x = 0; x < w; x++) {
      const i = off + row * stride + x * bpp, B = b[i], G = b[i + 1], R = b[i + 2], y = hRaw > 0 ? h - 1 - row : row;
      total++;
      const k = `${R >> 4},${G >> 4},${B >> 4}`, c = bins.get(k) ?? { n: 0, r: 0, g: 0, b: 0, x: 0, y: 0 };
      c.n++; c.r += R; c.g += G; c.b += B; c.x += x / w; c.y += y / h; bins.set(k, c);
    }
    // merge near bins into clusters, biggest first
    const ranked = [...bins.values()].sort((a, c) => c.n - a.n), clusters: typeof ranked = [];
    for (const c of ranked) {
      const m = clusters.find((k) => Math.hypot(k.r / k.n - c.r / c.n, k.g / k.n - c.g / c.n, k.b / k.n - c.b / c.n) < 26);
      if (m) { m.n += c.n; m.r += c.r; m.g += c.g; m.b += c.b; m.x += c.x; m.y += c.y; } else clusters.push({ ...c });
    }
    const where = (x: number, y: number) => `${y < 0.38 ? 'top' : y > 0.68 ? 'bottom' : 'middle'} ${x < 0.33 ? 'left' : x > 0.67 ? 'right' : 'centre'}`;
    return clusters.sort((a, c) => c.n - a.n).slice(0, 10).map((c) => ({
      hex: `#${[c.r, c.g, c.b].map((v) => Math.round(v / c.n).toString(16).padStart(2, '0')).join('')}`, share: Math.round((c.n / total) * 1000) / 10, where: where(c.x / c.n, c.y / c.n),
    }));
  } catch { return []; } finally { fs.rmSync(dir, { recursive: true, force: true }); }
}

export const SYSTEM = `You read the upholstery of a sofa in a product photo so a 3D model of it can be coloured to match the photo exactly.
The photo is a styled room: walls, floor, rugs, plants, lamps and cushions that are props. Look only at the sofa itself.
You are given the store's colour name for this variant, every colour name the product is sold in, and the photo's own
colours measured from its pixels (each with how much of the photo it covers and where it sits).
Answer with one JSON object and nothing else:
{"shows": one of the product's colour names, the one the photo really shows (the store's name for the variant is sometimes wrong),
 "hex": "#rrggbb", the upholstery's own colour as it would look under even, neutral light: start from the measured colour that
   sits on the sofa's body and correct it only for shadow or a highlight; never a wall, floor, rug or prop colour,
 "kind": "linen" | "velvet" | "chenille" | "boucle" | "leather" (a woven or textured cloth is linen; a short soft pile with a sheen is
   velvet; a soft ribbed or tufty weave is chenille; looped is boucle; leather or leatherette is leather),
 "accent": null, or {"hex": "#rrggbb", "kind": ..., "where": "..."} only when the product itself has a second fabric (a dual-tone
   body, contrast panels, contrast piping, or scatter cushions sold with it in another fabric); props don't count,
 "legs": "#rrggbb" or null, the legs' colour if they show,
 "confidence": 0 to 1,
 "note": one short sentence on anything uncertain}`;

export interface Reading { /** the colour Haiku named, before settle() */ haiku?: string; sku: string; code: string; name: string; store_colour: string; seat: string; photo: boolean; shows: string; hex: string; kind: FabricKind; accent: { hex: string; kind: FabricKind; where?: string } | null; legs: string | null; confidence: number; note: string; cost: number }

export async function read(design: string, v: { sku_id: string; code: string; name: string; cells: Record<string, string> }, colours: string[], agent = 'sofa-fabrics'): Promise<Reading | null> {
  const store_colour = v.cells.color ?? v.cells.colour ?? '', seat = v.cells.seating_capacity ?? '';
  const ph = await get(`/api/catalogue/photo/${encodeURIComponent(v.sku_id)}/0.jpg`);
  if (!ph) return null;
  const jpg = Buffer.from(await ph.arrayBuffer()), sw = swatchesOf(jpg);
  const s = spent();
  if (s.total + 0.05 > CAP_TOTAL) throw new Error(`V2's agents have spent $${s.total.toFixed(2)} of the $${CAP_TOTAL} cap`);
  if (runCost + 0.05 > CAP_RUN) throw new Error(`this run has spent $${runCost.toFixed(2)} of its $${CAP_RUN}`);
  const content: Anthropic.Beta.BetaContentBlockParam[] = [
    { type: 'text', text: `Product: ${v.name}\nThe store's colour for this variant: ${store_colour}\nIt is sold in: ${colours.join(', ')}\nThe photo's colours, most of it first:\n${sw.map((x) => `${x.hex} ${x.share}% ${x.where}`).join('\n')}` },
    { type: 'image', source: { type: 'base64', media_type: 'image/jpeg', data: jpg.toString('base64') } },
  ];
  const msg = await port!.create({ model: MODEL, max_tokens: 4000, system: SYSTEM, messages: [{ role: 'user', content }] } as Parameters<NonNullable<typeof port>['create']>[0]);
  const u = usageOf(MODEL, msg.usage);
  runCost += u.cost;
  record({ at: new Date().toISOString(), run: 0, agent: `${agent}:${design}`, model: MODEL, cost: u.cost, store: 'sofa fabrics (no store)' });
  const text = msg.content.map((c) => (c.type === 'text' ? c.text : '')).join('');
  if (process.env.SHOW_RAW) console.error(v.code, msg.stop_reason, JSON.stringify(text).slice(0, 400));
  const j = JSON.parse(text.slice(text.indexOf('{'), text.lastIndexOf('}') + 1)) as Partial<Reading> & { accent?: Reading['accent'] };
  const hex = (x: unknown) => (typeof x === 'string' && /^#[0-9a-f]{6}$/i.test(x) ? x.toLowerCase() : null);
  const kind = (x: unknown) => (KINDS.includes(x as FabricKind) ? (x as FabricKind) : 'linen');
  const shows = colours.find((c) => c.toLowerCase() === String(j.shows ?? '').toLowerCase()) ?? store_colour;
  return {
    sku: v.sku_id, code: v.code, name: v.name, store_colour, seat, photo: true, shows, hex: hex(j.hex) ?? sw[0]?.hex ?? '#888888', kind: kind(j.kind),
    accent: j.accent && hex(j.accent.hex) ? { hex: hex(j.accent.hex)!, kind: kind(j.accent.kind), where: j.accent.where } : null,
    legs: hex(j.legs), confidence: Number(j.confidence) || 0, note: String(j.note ?? ''), cost: u.cost,
  };
}

/** the middle of several readings of one colour, channel by channel in linear light */
export function medianHex(hexes: string[]): string {
  const lin = (c: number) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4), srgb = (l: number) => Math.round(255 * (l <= 0.0031308 ? l * 12.92 : 1.055 * l ** (1 / 2.4) - 0.055));
  const ch = [0, 1, 2].map((k) => hexes.map((h) => lin(parseInt(h.slice(1 + k * 2, 3 + k * 2), 16) / 255)).sort((a, b) => a - b));
  const mid = (xs: number[]) => (xs.length % 2 ? xs[(xs.length - 1) / 2] : (xs[xs.length / 2 - 1] + xs[xs.length / 2]) / 2);
  return `#${ch.map((xs) => srgb(mid(xs)).toString(16).padStart(2, '0')).join('')}`;
}
export const most = <T,>(xs: T[]) => [...xs.reduce((m, x) => m.set(x, (m.get(x) ?? 0) + 1), new Map<T, number>())].sort((a, b) => b[1] - a[1])[0]?.[0];

export async function pool<T, R>(xs: T[], n: number, f: (x: T) => Promise<R>): Promise<R[]> {
  const out: R[] = []; let i = 0;
  await Promise.all(Array.from({ length: n }, async () => { while (i < xs.length) { const k = i++; out[k] = await f(xs[k]); } }));
  return out;
}

/** how far apart two colours look (CIE76 in Lab) */
export function apart(a: string, b: string): number {
  const lab = (h: string) => {
    const lin = (c: number) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
    const [r, g, bl] = [0, 1, 2].map((k) => lin(parseInt(h.slice(1 + k * 2, 3 + k * 2), 16) / 255));
    const X = (0.4124 * r + 0.3576 * g + 0.1805 * bl) / 0.9505, Y = 0.2126 * r + 0.7152 * g + 0.0722 * bl, Z = (0.0193 * r + 0.1192 * g + 0.9505 * bl) / 1.089;
    const f = (t: number) => (t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116);
    return [116 * f(Y) - 16, 500 * (f(X) - f(Y)), 200 * (f(Y) - f(Z))];
  };
  const [p, q] = [lab(a), lab(b)];
  return Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]);
}
