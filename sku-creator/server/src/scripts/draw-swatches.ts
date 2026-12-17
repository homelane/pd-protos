// Draws a swatch for every material a design can show that has no picture (PD, 7 Nov 2026: "proper rectangular
// swatch-like images of all the materials, even if it's a placeholder ... even just the certain shape and form, helps"):
// a square close-up in the material's own form (wood grain, granite's flecks, marble's veins, a gloss's sheen, suede, a
// weave, brushed metal, glass, mirror, flutes, a board's core) in its colour (the shade's own, else the colour its name
// says, else a plain tone of its kind, and the title says which). Each goes into the image library as a placeholder
// (source drawn); the library never lets one over a real picture, and the first real one added replaces it. A shade with
// a Core Finish Sheet picture (its texture) has one, so it gets none. The same ref draws the same swatch every time.
//   npm run draw:swatches -w server [-- --dry] [--only <ref prefix>,...] [--out <dir>] [--again]
//     --dry     draw only, add nothing          --out   keep the drawings there to look at
//     --again   draw again the ones drawn before (a real picture is never touched)
//     --all     with --dry: draw those with a real picture too, to look at
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import zlib from 'node:zlib';
import { call } from './lib/api.js';

const args = process.argv.slice(2), flag = (f: string) => args.includes(f), opt = (f: string) => { const i = args.indexOf(f); return i >= 0 ? args[i + 1] : undefined; };
const dry = flag('--dry'), again = flag('--again'), all = dry && flag('--all'), only = opt('--only')?.split(',').filter(Boolean), outDir = opt('--out');
const N = 480;

interface Input { ref: string; label: string; state: string }
interface Shade { code: string; finish_code: string; name: string; hl_code: string | null; preview_hex: string | null; vendor: string | null; shade_no: string | null; family: string | null; surface: string | null; texture_url: string | null; status: string; sheet_code: string | null }
interface Image { ref: string; source: string }

// ---- colour -------------------------------------------------------------------------------------------------------
type RGB = [number, number, number];
const hexRgb = (h: string): RGB => { const s = h.replace('#', ''); return [0, 2, 4].map((i) => parseInt(s.slice(i, i + 2), 16)) as RGB; };
const rgbHex = (c: RGB) => '#' + c.map((v) => Math.round(Math.max(0, Math.min(255, v))).toString(16).padStart(2, '0')).join('');
const mix = (a: RGB, b: RGB, t: number): RGB => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
const scale = (c: RGB, k: number): RGB => [c[0] * k, c[1] * k, c[2] * k];
const lum = (c: RGB) => (0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]) / 255;
const WHITE: RGB = [255, 255, 255], BLACK: RGB = [0, 0, 0];

// the colour a name says, longest phrase first; light / dark / deep / pale shift it
const COLOUR_WORDS: [string, string][] = Object.entries({
  'off white': '#ebe7dc', 'light grey': '#c3c5c6', 'dark grey': '#55585b', 'light gray': '#c3c5c6', 'sky blue': '#9cc3e0',
  'powder blue': '#b8cbe0', 'navy blue': '#22304d', 'bottle green': '#24493a', 'olive green': '#6b6a3a', 'sea green': '#3f8f7a',
  'light oak': '#c9a777', 'dark walnut': '#4f3626', 'smoked oak': '#7d6450',
  black: '#1f1f21', charcoal: '#36383a', graphite: '#3f4246', anthracite: '#3a3d40', slate: '#5b6168', grey: '#8d8f91', gray: '#8d8f91',
  silver: '#b9bcbf', white: '#f1f0eb', ivory: '#ece4d2', cream: '#eadfc6', beige: '#d6c6a8', sand: '#cdb894', taupe: '#8f8073',
  greige: '#a99f92', mocha: '#6f5544', coffee: '#5a4232', chocolate: '#4a3326', brown: '#6e4e36', tan: '#b08a5f', caramel: '#a8713f',
  honey: '#c08b48', camel: '#b88b5a', khaki: '#a69a6e', olive: '#6b6a3a', sage: '#9caa8c', mint: '#b7d8c2', green: '#4f7a4c',
  emerald: '#1f6b4f', teal: '#2f6f73', turquoise: '#3aa3a3', aqua: '#7cc6c4', blue: '#3d5f8f', navy: '#22304d', indigo: '#33366b',
  purple: '#6a4c7c', violet: '#7a5b9a', lilac: '#b9a5cc', lavender: '#bdb0d6', plum: '#6b3b55', wine: '#6a2633', maroon: '#6a1f2a',
  burgundy: '#6b2132', red: '#a83232', ruby: '#8f1d2c', coral: '#e07a63', peach: '#f0b895', pink: '#e3a9b5', rose: '#c97d8a',
  blush: '#e8c2c0', orange: '#d9792f', rust: '#9c4a26', terracotta: '#b5603f', copper: '#b87333', bronze: '#8c6a3f', gold: '#c9a14a',
  brass: '#b59a55', champagne: '#d9c7a0', mustard: '#c9a227', yellow: '#e6c53d', lemon: '#ecd85c', lime: '#a8c34a', ochre: '#c18f2e',
  pistachio: '#b6c99a', stone: '#b4aa9a', pebble: '#a8a49c', concrete: '#9a9893', cement: '#9a9893', steel: '#9ea3a8', chrome: '#c4c8cc',
  aluminium: '#b8bcc0', walnut: '#6b4a32', oak: '#b98d5e', teak: '#9a6a3c', wenge: '#3e2e24', maple: '#d6b88c', ash: '#cdb894',
  elm: '#a98260', pine: '#d8b98a', birch: '#dcc7a1', cherry: '#9b5a3c', mahogany: '#7a3b28', rosewood: '#5e2f24', ebony: '#2b211c',
  acacia: '#a8774a', chestnut: '#7b4b2e', beech: '#d2a777', cedar: '#a0613d', sheesham: '#7a4a2c', sapele: '#8a4d2e', zebrano: '#b89a6a',
  hickory: '#a57c52', larch: '#c49a68', nut: '#7a5a3e', noce: '#6f4e37', rovere: '#b08a5e', tabacco: '#6a4a30', smoke: '#6e6a66',
}).sort((a, b) => b[0].length - a[0].length);
function colourOfName(name: string): RGB | null {
  const n = ` ${name.toLowerCase().replace(/[^a-z ]+/g, ' ')} `;
  for (const [w, h] of COLOUR_WORDS) if (n.includes(` ${w} `) || n.includes(` ${w}s `)) {
    let c = hexRgb(h);
    if (/ (light|pale|soft|pastel) /.test(n) && !/light|dark/.test(w)) c = mix(c, WHITE, 0.35);
    if (/ (dark|deep) /.test(n) && !/light|dark/.test(w)) c = scale(c, 0.68);
    return c;
  }
  return null;
}

// ---- noise (seeded improved Perlin) ---------------------------------------------------------------------------------
function rngOf(s: string) { let h = 2166136261; for (const ch of s) h = Math.imul(h ^ ch.charCodeAt(0), 16777619); return () => { h += 0x6d2b79f5; let t = h; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
function perlinOf(rnd: () => number) {
  const p = new Uint8Array(512), q = [...Array(256).keys()];
  for (let i = 255; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [q[i], q[j]] = [q[j], q[i]]; }
  for (let i = 0; i < 512; i++) p[i] = q[i & 255];
  const fade = (t: number) => t * t * t * (t * (t * 6 - 15) + 10), lerp = (a: number, b: number, t: number) => a + (b - a) * t;
  const grad = (h: number, x: number, y: number) => { switch (h & 7) { case 0: return x + y; case 1: return -x + y; case 2: return x - y; case 3: return -x - y; case 4: return x; case 5: return -x; case 6: return y; default: return -y; } };
  return (x: number, y: number) => {
    const X = Math.floor(x) & 255, Y = Math.floor(y) & 255, xf = x - Math.floor(x), yf = y - Math.floor(y), u = fade(xf), v = fade(yf);
    const aa = p[p[X] + Y], ab = p[p[X] + Y + 1], ba = p[p[X + 1] + Y], bb = p[p[X + 1] + Y + 1];
    return lerp(lerp(grad(aa, xf, yf), grad(ba, xf - 1, yf), u), lerp(grad(ab, xf, yf - 1), grad(bb, xf - 1, yf - 1), u), v) * 0.7071;
  };
}
type Noise = (x: number, y: number) => number;
// cells round jittered points: the nearest one's id and value, and how near the next is (for a cell's edge)
function cellsOf(seed: number, size: number, sx = 1, sy = 1) {
  const h = (i: number, j: number, k: number) => { let t = Math.imul(i, 374761393) ^ Math.imul(j, 668265263) ^ Math.imul(seed + k, 2147483647); t = Math.imul(t ^ (t >>> 13), 1274126177); return ((t ^ (t >>> 16)) >>> 0) / 4294967296; };
  return (x: number, y: number) => {
    const fx = x / (size * sx), fy = y / (size * sy), ix = Math.floor(fx), iy = Math.floor(fy);
    let d1 = 9, d2 = 9, v = 0;
    for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) {
      const cx = ix + i + h(ix + i, iy + j, 1), cy = iy + j + h(ix + i, iy + j, 2), d = (cx - fx) ** 2 + (cy - fy) ** 2;
      if (d < d1) { d2 = d1; d1 = d; v = h(ix + i, iy + j, 3); } else if (d < d2) d2 = d;
    }
    return { v, edge: Math.sqrt(d2) - Math.sqrt(d1) };
  };
}
const fbm = (n: Noise, x: number, y: number, oct = 4) => { let s = 0, a = 1, f = 1, t = 0; for (let i = 0; i < oct; i++) { s += a * n(x * f, y * f); t += a; a *= 0.5; f *= 2; } return s / t; };

// ---- forms ------------------------------------------------------------------------------------------------------------
type Form = 'matt' | 'suede' | 'textured' | 'gloss' | 'metallic' | 'stardust' | 'brushed' | 'wood' | 'wood-gloss' | 'veneer'
  | 'granite' | 'marble' | 'terrazzo' | 'quartz' | 'concrete' | 'fabric' | 'paint' | 'wallpaper' | 'fluted' | 'fluted-wood'
  | 'mirror' | 'glass-clear' | 'glass-frosted' | 'glass-lacquered' | 'board-plywood' | 'board-mdf' | 'board-hdhmr' | 'board-particle';
const FORM_WORDS: Record<Form, string> = {
  matt: 'a matt solid', suede: 'a suede solid', textured: 'a textured solid', gloss: 'a gloss solid', metallic: 'a metallic',
  stardust: 'a sparkle (star dust)', brushed: 'brushed metal', wood: 'a wood grain', 'wood-gloss': 'a gloss wood grain', veneer: 'a wood veneer',
  granite: 'granite', marble: 'marble', terrazzo: 'terrazzo', quartz: 'quartz', concrete: 'a concrete look', fabric: 'a fabric weave',
  paint: 'a painted wall', wallpaper: 'a wallpaper (its print not drawn)', fluted: 'a fluted panel', 'fluted-wood': 'a fluted wood panel',
  mirror: 'a mirror', 'glass-clear': 'clear glass', 'glass-frosted': 'frosted glass', 'glass-lacquered': 'lacquered glass',
  'board-plywood': 'a plywood board, its face and edge', 'board-mdf': 'an MDF board, its face and edge', 'board-hdhmr': 'an HDHMR board, its face and edge',
  'board-particle': 'a pre-laminated particle board, its face and edge',
};
// a board is drawn as a cut sample (PD, 7 Nov 2026: "draw the boards as swatches too"): its face, and along the bottom its
// edge at its thickness; plywood's plies one per 2 mm or so, always odd
const pliesOf = (mm: number) => Math.max(3, Math.round(mm / 2) | 1);
const BOARD: Record<string, { form: Form; hex: string }> = { 'bwr-plywood': { form: 'board-plywood', hex: '#d9b98e' }, 'bwp-plywood': { form: 'board-plywood', hex: '#c79868' },
  mdf: { form: 'board-mdf', hex: '#c49d72' }, hdhmr: { form: 'board-hdhmr', hex: '#8c7b5c' }, 'particle-board': { form: 'board-particle', hex: '#c9a77c' } };
// a plain tone of the kind, where neither the shade nor its name gives a colour
const KIND_TONE: Partial<Record<Form, string>> = { wood: '#a87f55', 'wood-gloss': '#a87f55', veneer: '#a87f55', 'fluted-wood': '#a87f55', granite: '#5d5b59',
  marble: '#e6e1d9', terrazzo: '#d9d3c8', quartz: '#cfcac2', concrete: '#9a9893', brushed: '#a9adb1', metallic: '#a9adb1', mirror: '#c9d0d4',
  'glass-clear': '#dfe9e6', 'glass-frosted': '#e4e8e8', fabric: '#9a948a', 'board-particle': '#c9a77c' };

const WOOD = /\b(oak|teak|walnut|wenge|maple|ash|elm|pine|birch|cherry|mahogany|rosewood|sapele|zebrano|ebony|acacia|chestnut|hickory|larch|beech|cedar|sheesham|wood|woods|wooden|timber|veneer|plank|grain|noce|rovere|olmo|tabacco|nut|decussate)\b/;
function formOf(finish: string, family: string, surface: string, name: string): Form {
  const n = name.toLowerCase(), fam = family.toLowerCase(), surf = surface.toLowerCase();
  if (finish === 'mirror' || /\bmirror\b/.test(n)) return 'mirror';
  if (finish === 'glass' || finish === 'saint-gobain-lg' || /\bglass\b/.test(n)) {
    if (/frost|etch|satin|acid/.test(n + fam)) return 'glass-frosted';
    if (/clear|textured|fluted|reeded/.test(fam + ' ' + n) && !/lacquer/.test(fam + n)) return 'glass-clear';
    return /tint/.test(fam + n) ? 'glass-clear' : 'glass-lacquered';
  }
  if (finish === 'fabric') return 'fabric';
  if (finish === 'paint') return 'paint';
  if (finish === 'wallpaper') return 'wallpaper';
  if (finish === 'stone' || /granite|marble|quartz|terrazzo|onyx|slate|travertine|concrete|cement|statuario|carrara|calacatta|marquina/.test(n)) {
    if (/terrazzo/.test(n)) return 'terrazzo';
    if (/marble|onyx|statuario|carrara|calacatta|marquina|travertine/.test(n)) return 'marble';
    if (/quartz/.test(n)) return 'quartz';
    if (/concrete|cement|slate/.test(n)) return 'concrete';
    return 'granite';
  }
  if (finish === 'veneer' && /chrome|steel|silver|gold|bronze|copper|brass|metal/.test(n) && !WOOD.test(n)) return 'metallic';
  const woody = fam.includes('wood') || finish === 'veneer' || WOOD.test(n);
  if (finish === 'e3-fluted' || fam === 'fluted' || /flute|flutera|ribbed|groove/.test(n)) return woody ? 'fluted-wood' : 'fluted';
  if (finish === 'metal' || surf.includes('brushed') || /brushed|stainless/.test(n)) return 'brushed';
  if (finish === 'metallic' || surf.includes('metallic') || /metallic|aluminium/.test(n)) return 'metallic';
  if (woody) return finish === 'veneer' ? 'veneer' : /gloss/.test(surf) || finish === 'high-gloss' ? 'wood-gloss' : 'wood';
  if (surf.includes('star dust') || /sparkle|glitter|stardust/.test(n)) return 'stardust';
  if (/gloss|lacquer|glass|luster/.test(surf) || ['high-gloss', 'acrylic', 'ral'].includes(finish)) return 'gloss';
  if (/textur|feature touch|linen/.test(surf) || ['printed', 'sampada'].includes(fam)) return 'textured';
  if (surf.includes('suede') || finish === 'suede') return 'suede';
  return 'matt';
}

// ---- drawing ----------------------------------------------------------------------------------------------------------
function draw(form: Form, base: RGB, seed: string, mm = 18): Uint8Array {
  const rnd = rngOf(seed), n1 = perlinOf(rnd), n2 = perlinOf(rnd), n3 = perlinOf(rnd), px = new Uint8Array(N * N * 3);
  const L = lum(base);
  const fine = cellsOf(Math.floor(rnd() * 1e9), 3.2), coarse = cellsOf(Math.floor(rnd() * 1e9), 7.5), chip = cellsOf(Math.floor(rnd() * 1e9), 5.5, 1.5, 0.6);
  // reflection of a window across a gloss face: a broad soft band and a thin bright one, on the diagonal
  const sheen = (x: number, y: number, k = 1) => { const t = (x * 0.8 + y * 0.45) / N; return k * (0.20 * Math.exp(-(((t - 0.36) / 0.09) ** 2)) + 0.12 * Math.exp(-(((t - 0.62) / 0.022) ** 2))); };
  const shade = (c: RGB, v: number): RGB => (v >= 1 ? mix(c, WHITE, Math.min(1, v - 1)) : scale(c, Math.max(0, v)));
  const smooth = (a: number, b: number, t: number) => { const u = Math.min(1, Math.max(0, (t - a) / (b - a))); return u * u * (3 - 2 * u); };
  const period = N / (11 + 6 * rnd()), archX = N * (0.35 + 0.3 * rnd());
  const edgeH = Math.round(Math.min(110, Math.max(30, mm * 5.5))), top = N - edgeH, plies = pliesOf(mm), LAM: RGB = [226, 221, 211];
  // a rotary-cut face veneer (PD: "make the plywood face more figured"): peeled round the log, so its growth rings come
  // out as wide wandering contours, broad light and dark patches, fine streaks along the grain
  const plyFaceAt = (x: number, y: number): RGB => {
    // the rings as contours of a slow field stretched along the grain: loops, tongues and bands of every width, each a
    // gradual darkening to a sharp latewood line
    const f = x / (N / 2.2) + 4.4 * fbm(n1, x / 230, y / 640, 4) + 0.55 * fbm(n2, x / 60, y / 170, 3);
    const ring = (f * 1.7) - Math.floor(f * 1.7);
    const line = smooth(0.8, 0.92, ring) * (1 - smooth(0.94, 1, ring));
    const streak = fbm(n3, (x + 14 * n1(x / 150, y / 150)) / 1.4, y / 85, 4), drift = 0.1 * fbm(n2, x / 140, y / 220, 3);
    const early = mix(base, WHITE, 0.08), latewood = scale(base, 0.68);
    return scale(mix(early, latewood, Math.min(1, 0.3 * ring * ring + 0.55 * line + 0.26 * (streak + 0.5))), 1 + drift);
  };
  const woodAt = (x: number, y: number, cathedral: number): RGB => {
    // the grain runs down the board: a slow sideways drift, growth rings of uneven spacing as soft dark latewood lines
    // (bent into arches on a crown-cut veneer), fine streaks along the grain, short pores, the timber's own colour drift
    const u = x + 34 * fbm(n1, x / 300, y / 1100, 4);
    const arch = cathedral ? cathedral * ((u - archX - 40 * n2(y / 300, 0.5)) ** 2) / (N * 0.7) - cathedral * y * 0.45 : 0;
    const ph = (u + arch + 30 * fbm(n2, u / 240, y / 800, 3)) / (period * (0.75 + 0.55 * (fbm(n1, u / 380, 3.7, 2) + 0.5)));
    const ring = ph - Math.floor(ph), late = smooth(0.62, 0.86, ring) * (1 - smooth(0.88, 1, ring)) * (0.55 + 0.45 * (n3(x / 60, y / 220) + 0.5));
    const streak = fbm(n3, u / 1.3, y / 110, 4), pore = n3(u / 0.7, y / 11) > 0.6 ? 0.88 : 1;
    const drift = 0.09 * fbm(n1, u / 90, y / 420, 3);
    const early = mix(base, WHITE, 0.05 + 0.06 * (1 - L)), latewood = scale(base, 0.7);
    return scale(mix(early, latewood, Math.min(1, 0.6 * late + 0.38 * (streak + 0.5))), (1 + drift) * pore);
  };
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    let c: RGB;
    switch (form) {
      case 'matt': c = shade(base, 1 + 0.035 * n1(x / 1.3, y / 1.3) + 0.03 * fbm(n2, x / 110, y / 110, 3)); break;
      case 'suede': c = shade(base, 1 + 0.07 * n1(x / 1.2, y / 1.2) + 0.035 * n2(x / 5, y / 5) + 0.03 * fbm(n3, x / 120, y / 120, 3)); break;
      case 'textured': c = shade(base, 1 + 0.05 * n1(x / 1.5, y / 1.5) + 0.09 * Math.abs(fbm(n2, x / 7, y / 7, 3)) - 0.03 + 0.03 * fbm(n3, x / 120, y / 120, 2)); break;
      case 'gloss': c = shade(base, 1 + 0.008 * n1(x / 2, y / 2) - 0.05 * (y / N) + sheen(x, y, L > 0.75 ? 0.6 : 1)); break;
      case 'metallic': {
        const glint = n3(x / 0.8, y / 0.8) > 0.62 ? 0.25 : 0;
        c = shade(base, 0.92 + 0.05 * n1(x / 30, y / 0.9) + 0.18 * (1 - Math.abs((x + y) / N - 0.8)) + glint); break;
      }
      case 'stardust': { const g = fine(x, y), glint = g.v > 0.9 && g.edge > 0.25 ? 0.25 + 0.5 * n2(x, y) : 0; c = shade(base, 1 + 0.03 * n1(x / 1.3, y / 1.3) + glint); break; }
      case 'brushed': c = shade(base, 0.86 + 0.07 * fbm(n1, x / 90, y / 0.7, 3) + 0.03 * n2(x / 4, y / 0.5) + 0.26 * Math.exp(-(((x - 0.35 * N) / (0.35 * N)) ** 2))); break;
      case 'wood': c = woodAt(x, y, 0); break;
      case 'veneer': c = woodAt(x, y, 0.9); break;
      case 'wood-gloss': c = shade(woodAt(x, y, 0), 1 + sheen(x, y, 0.8)); break;
      case 'granite': {
        const a = fine(x, y), b = coarse(x, y), pick = b.v < 0.32 ? b : a, r = pick.v;
        // a dark stone shows grey and white grains on its own colour; a lighter one black mica and white quartz on its own
        // (a pale stone's black mica only in the fine grains, and few)
        const pal: RGB[] = L < 0.3 ? [base, base, base, mix(base, [150, 150, 150], 0.55), mix(base, [205, 205, 205], 0.8), scale(base, 0.55)]
          : L > 0.7 ? [base, base, scale(base, 0.86), mix(base, [120, 118, 114], 0.55), mix(base, [236, 233, 226], 0.6), pick === a && r > 0.93 ? [58, 57, 55] : scale(base, 0.93)]
          : [base, base, scale(base, 0.82), [40, 39, 38], mix(base, [236, 233, 226], 0.75), mix(base, [236, 233, 226], 0.4)];
        const col = pal[Math.floor(r * 6.999 * 997) % 6];
        c = shade(col, (1 + 0.08 * n1(x / 1.2, y / 1.2)) * (pick.edge < 0.06 ? 0.9 : 1) * (1 + 0.05 * fbm(n2, x / 90, y / 90, 3)) + sheen(x, y, 0.35)); break;
      }
      case 'marble': {
        const warp = 2.4 * fbm(n1, x / 300, y / 300, 3);
        const m = Math.abs(Math.sin(((x * 0.55 + y * 0.85) / N) * Math.PI * 1.6 + warp));
        const m2 = Math.abs(Math.sin(((x * 0.9 - y * 0.35) / N) * Math.PI * 2.4 + 2.2 * fbm(n2, x / 160, y / 160, 4)));
        const vein = (L > 0.5 ? 0.28 : 0.1) * Math.exp(-((m / 0.10) ** 2)) + (L > 0.5 ? 0.38 : 0.5) * Math.exp(-((m / 0.018) ** 2)) + 0.25 * Math.exp(-((m2 / 0.01) ** 2));
        const cloud = 0.06 * fbm(n3, x / 110, y / 110, 4);
        const veinC: RGB = L > 0.5 ? mix(base, [120, 116, 110], 0.55) : mix(base, [196, 190, 180], 0.5);
        c = mix(shade(base, 1 + cloud), veinC, Math.min(1, vein * (0.7 + 0.3 * fbm(n2, x / 40, y / 40, 2) + 0.3))); c = shade(c, 1 + sheen(x, y, 0.45)); break;
      }
      case 'quartz': { const g = n2(x / 1.4, y / 1.4) > 0.5 ? 0.85 : n1(x / 1.1, y / 1.1) > 0.58 ? 1.25 : 1; c = shade(base, g + 0.03 * fbm(n3, x / 50, y / 50, 3) + sheen(x, y, 0.3)); break; }
      case 'concrete': c = shade(base, 1 + 0.10 * fbm(n1, x / 70, y / 70, 5) + 0.05 * n2(x / 2, y / 2) - (n3(x / 3, y / 3) > 0.55 ? 0.25 : 0)); break;
      case 'terrazzo': c = shade(base, 1 + 0.03 * n1(x / 1.5, y / 1.5)); break;   // its chips are laid below
      case 'fabric': {
        // a plain weave: warp and weft threads crossing every 4 px, with slubs along the threads
        const over = ((Math.floor(x / 4) + Math.floor(y / 4)) & 1) === 0;
        const thread = over ? 0.5 + 0.5 * Math.cos(((y % 4) / 4) * Math.PI * 2) : 0.5 + 0.5 * Math.cos(((x % 4) / 4) * Math.PI * 2);
        c = shade(base, 0.9 + 0.12 * thread + 0.06 * (over ? n1(x / 30, y / 2) : n1(x / 2, y / 30)) + 0.04 * fbm(n2, x / 90, y / 90, 3)); break;
      }
      case 'paint': c = shade(base, 1 + 0.04 * fbm(n1, x / 9, y / 9, 3) + 0.02 * n2(x / 1.5, y / 1.5)); break;
      case 'wallpaper': c = shade(base, 1 + 0.035 * n1(x / 1.2, y / 25) + 0.03 * n2(x / 1.4, y / 1.4) + 0.025 * fbm(n3, x / 80, y / 80, 3)); break;
      case 'fluted': case 'fluted-wood': {
        const P = N / 9, ph = (x % P) / P, round = Math.sin(ph * Math.PI);
        const groove = ph < 0.05 || ph > 0.95 ? 0.62 : 1, lightside = 0.82 + 0.28 * Math.pow(round, 0.7) + 0.08 * (0.5 - ph);
        const under = form === 'fluted-wood' ? woodAt(x, y, 0) : shade(base, 1 + 0.03 * n1(x / 1.3, y / 1.3));
        c = scale(under, lightside * groove); break;
      }
      case 'mirror': {
        const t = y / N, d = (x * 0.9 + y * 0.4) / N, refl = 0.10 * Math.exp(-(((d - 0.45) / 0.12) ** 2)) + 0.07 * Math.exp(-(((d - 0.78) / 0.03) ** 2));
        c = shade(mix(scale(base, 1.06), scale(base, 0.72), t), 1 + refl + 0.005 * n1(x, y)); break;
      }
      case 'glass-clear': case 'glass-frosted': {
        const frost = form === 'glass-frosted';
        let v = 1 - 0.06 * (y / N) + (frost ? 0.035 * n1(x / 1.1, y / 1.1) + 0.02 * fbm(n2, x / 40, y / 40, 3) : sheen(x, y, 0.55));
        if (x > N - 22) v *= 0.82;                                     // the glass's edge, its body colour
        c = shade(x > N - 22 ? mix(base, [80, 140, 120], 0.35) : base, v); break;
      }
      case 'glass-lacquered': { c = shade(base, 1 + 0.004 * n1(x, y) - 0.04 * (y / N) + sheen(x, y, 1.1)); if (x > N - 16) c = mix(c, [120, 170, 150], 0.4); break; }
      case 'board-plywood': case 'board-mdf': case 'board-hdhmr': case 'board-particle': {
        const e = y - top;                                            // into the edge strip, from its top
        if (e < 0) {                                                  // the face
          if (form === 'board-plywood') c = plyFaceAt(x, y);
          else if (form === 'board-particle') c = shade(LAM, 1 + 0.025 * n1(x / 1.2, y / 1.2) + 0.02 * fbm(n2, x / 90, y / 90, 2));
          else c = shade(base, 1 + 0.05 * n1(x / 0.9, y / 0.9) + 0.035 * fbm(n2, x / 30, y / 30, 3) - (form === 'board-hdhmr' && n3(x / 0.7, y / 0.7) > 0.62 ? 0.22 : 0));
          if (e > -3) c = mix(c, WHITE, 0.3);                         // the arris catching the light
        } else if (form === 'board-plywood') {
          // veneers glued crosswise: long grain (streaks along) and end grain (pores) by turns, a glue line between
          const k = Math.floor((e / edgeH) * plies), at = (e / edgeH) * plies - k, glue = at < 0.06 || at > 0.94;
          c = k % 2 === 0 ? shade(mix(base, WHITE, 0.06), 1 + 0.09 * n1(x / 40, y / 0.8) + 0.04 * n2(x / 2, y / 2))
            : shade(scale(base, 0.8), 1 + 0.12 * n1(x / 1.1, y / 1.1) - (n3(x / 0.9, y / 0.9) > 0.55 ? 0.15 : 0));
          if (glue) c = scale(c, 0.62);
        } else if (form === 'board-particle') {
          // the chips of its core between two thin laminate faces
          if (e < 3 || e > edgeH - 4) c = shade(LAM, 0.97);
          else {
            const a = chip(x + 9 * n1(x / 20, y / 20), y * 1.6), b = fine(x, y), tones: RGB[] = [base, mix(base, [222, 196, 150], 0.6), scale(base, 0.8), mix(base, [150, 112, 70], 0.5), mix(base, [236, 214, 170], 0.5)];
            const t = a.v < 0.12 ? tones[Math.floor(b.v * 4.99)] : tones[Math.floor(a.v * 4.99)];
            c = shade(t, (a.edge < 0.09 ? 0.66 : 1) * (1 + 0.08 * n2(x / 1.1, y / 1.1)));
          }
        } else {
          // a fibre board's edge: denser, so darker, near its two faces
          const dense = 1 - 0.14 * Math.exp(-e / 5) - 0.14 * Math.exp(-(edgeH - 1 - e) / 5);
          c = shade(scale(base, 0.88), (1 + 0.08 * n1(x / 0.8, y / 0.8)) * dense - (form === 'board-hdhmr' && n3(x / 0.7, y / 0.7) > 0.6 ? 0.2 : 0));
        }
        if (e >= 0 && e < 3) c = scale(c, 0.8);                      // the shadow under the arris
        break;
      }
    }
    const i = (y * N + x) * 3; px[i] = Math.max(0, Math.min(255, c[0])); px[i + 1] = Math.max(0, Math.min(255, c[1])); px[i + 2] = Math.max(0, Math.min(255, c[2]));
  }
  if (form === 'terrazzo') {
    // chips of marble and stone, of every size, in a few colours
    const chips: RGB[] = [[240, 237, 230], [120, 118, 114], scale(base, 0.62), [196, 170, 140], [70, 70, 72], mix(base, WHITE, 0.6)];
    for (let k = 0; k < 520; k++) {
      const cx = rnd() * N, cy = rnd() * N, r = 2 + Math.pow(rnd(), 3) * 22, col = chips[Math.floor(rnd() * chips.length)], rot = rnd() * Math.PI, sq = 0.5 + rnd() * 0.5;
      for (let y = Math.max(0, Math.floor(cy - r)); y < Math.min(N, cy + r); y++) for (let x = Math.max(0, Math.floor(cx - r)); x < Math.min(N, cx + r); x++) {
        const dx = x - cx, dy = y - cy, u = dx * Math.cos(rot) + dy * Math.sin(rot), v = (-dx * Math.sin(rot) + dy * Math.cos(rot)) / sq;
        const edge = r * (0.75 + 0.25 * n1(x / 3, y / 3) + 0.15 * Math.cos(Math.atan2(v, u) * 5 + k));
        if (u * u + v * v < edge * edge) { const i = (y * N + x) * 3, s = 1 + 0.06 * n2(x / 1.3, y / 1.3); px[i] = Math.min(255, col[0] * s); px[i + 1] = Math.min(255, col[1] * s); px[i + 2] = Math.min(255, col[2] * s); }
      }
    }
  }
  return px;
}

// a PNG of the pixels (no dependency), then a JPEG by sips, as the export makes its own
const CRC = new Int32Array(256).map((_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c; });
const crc32 = (b: Buffer) => { let c = -1; for (const v of b) c = CRC[(c ^ v) & 255] ^ (c >>> 8); return (c ^ -1) >>> 0; };
function png(px: Uint8Array): Buffer {
  const raw = Buffer.alloc((N * 3 + 1) * N);
  for (let y = 0; y < N; y++) Buffer.from(px.buffer, px.byteOffset + y * N * 3, N * 3).copy(raw, y * (N * 3 + 1) + 1);
  const chunk = (t: string, d: Buffer) => { const len = Buffer.alloc(4), td = Buffer.concat([Buffer.from(t), d]), crc = Buffer.alloc(4); len.writeUInt32BE(d.length); crc.writeUInt32BE(crc32(td)); return Buffer.concat([len, td, crc]); };
  const ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(N, 0); ihdr.writeUInt32BE(N, 4); ihdr[8] = 8; ihdr[9] = 2;
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ihdr), chunk('IDAT', zlib.deflateSync(raw)), chunk('IEND', Buffer.alloc(0))]);
}
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'swatch-'));
function jpeg(px: Uint8Array, name: string): Buffer {
  const p = path.join(TMP, `${name}.png`), j = path.join(TMP, `${name}.jpg`);
  fs.writeFileSync(p, png(px));
  execFileSync('sips', ['-s', 'format', 'jpeg', '-s', 'formatOptions', '84', p, '--out', j], { stdio: 'ignore' });
  const b = fs.readFileSync(j); fs.rmSync(p); fs.rmSync(j); return b;
}

// ---- what to draw -------------------------------------------------------------------------------------------------------
const [{ inputs }, { shades }, { images }] = await Promise.all([
  call<{ inputs: Input[] }>('GET', '/api/control'), call<{ shades: Shade[] }>('GET', '/api/shades'), call<{ images: Image[] }>('GET', '/api/images'),
]);
const shadeBy = new Map(shades.map((s) => [s.code, s])), has = new Map(images.map((i) => [i.ref, i.source]));
const MATERIAL = /^(shade|finish|glass|board|edge):/;
// a finish type or a glass is drawn as its kind, a board as a cut sample of its kind at its thickness
const KIND_OF: Record<string, { form: Form; hex: string }> = {
  'finish:laminate': { form: 'suede', hex: '#b9ab98' }, 'finish:suede': { form: 'suede', hex: '#a99c8c' }, 'finish:liner': { form: 'matt', hex: '#ece8df' },
  'finish:high-gloss': { form: 'gloss', hex: '#7b8e9c' }, 'finish:acrylic': { form: 'gloss', hex: '#8d5b4c' }, 'finish:pu': { form: 'gloss', hex: '#6f8571' },
  'finish:ral': { form: 'gloss', hex: '#b6a78f' }, 'finish:membrane': { form: 'matt', hex: '#c7beb1' }, 'finish:thermo-laminate': { form: 'textured', hex: '#b7ad9f' },
  'finish:prelam': { form: 'matt', hex: '#d8d2c6' }, 'finish:metallic': { form: 'brushed', hex: '#a9adb1' }, 'finish:metal': { form: 'brushed', hex: '#8e9296' },
  'finish:veneer': { form: 'veneer', hex: '#a7764a' }, 'finish:paint': { form: 'paint', hex: '#cdbfae' }, 'finish:fabric': { form: 'fabric', hex: '#8f8a80' },
  'finish:stone': { form: 'granite', hex: '#5d5b59' }, 'finish:wallpaper': { form: 'wallpaper', hex: '#c9bba6' }, 'finish:e3-fluted': { form: 'fluted', hex: '#b3a795' },
  'glass:glass': { form: 'glass-clear', hex: '#dfe9e6' }, 'glass:glass-frosted': { form: 'glass-frosted', hex: '#e4e8e8' },
  'glass:glass-lacquered': { form: 'glass-lacquered', hex: '#3d5f8f' }, 'glass:saint-gobain-lg': { form: 'glass-lacquered', hex: '#7a3b3b' },
  'glass:mirror': { form: 'mirror', hex: '#c9d0d4' },
};
interface Job { ref: string; form: Form; base: RGB; title: string; source_ref: string; code: string | null; make: string | null; mm?: number }
const jobs: Job[] = [], skipped: string[] = [];
for (const x of inputs) {
  if (x.state === 'discontinued' || !MATERIAL.test(x.ref) || (only && !only.some((o) => x.ref.startsWith(o)))) continue;
  const was = has.get(x.ref);
  if (was && !all && (was !== 'drawn' || !again)) continue;
  if (x.ref.startsWith('shade:')) {
    const s = shadeBy.get(x.ref.slice(6));
    if (!s) { skipped.push(`${x.ref}: not in the shade library`); continue; }
    if (s.texture_url) continue;                      // its Core Finish Sheet picture
    // a style's colour mapped to a sheet shade shows that shade's picture, where it has a real one
    const sheet = s.sheet_code ? shadeBy.get(s.sheet_code) : undefined, sheetPic = sheet && has.get(`shade:${sheet.code}`);
    if (sheet && (sheet.texture_url || (sheetPic && sheetPic !== 'drawn'))) continue;
    const form = formOf(s.finish_code, s.family ?? '', s.surface ?? '', s.name);
    const named = colourOfName(s.name);
    const base = s.preview_hex ? hexRgb(s.preview_hex) : named ?? hexRgb(KIND_TONE[form] ?? '#b9b5ad');
    const from = s.preview_hex ? `its colour ${s.preview_hex}` : named ? `the colour its name says (${rgbHex(named)})` : 'a plain tone of its kind (its colour not known)';
    const who = [s.vendor, s.shade_no].filter(Boolean).join(' ');
    jobs.push({ ref: x.ref, form, base, code: s.hl_code ?? s.shade_no ?? null, make: s.vendor,
      title: `Drawn: ${s.name}${who ? ` (${who})` : ''}, as ${FORM_WORDS[form]}`.slice(0, 300),
      source_ref: `Drawn by SKU Creator (scripts/draw-swatches.ts) as ${FORM_WORDS[form]} in ${from}; ${[s.finish_code, s.family, s.surface].filter(Boolean).join(', ')}` });
  } else {
    const bm = /^board:([a-z-]+)\.(\d+)$/.exec(x.ref), k = bm ? BOARD[bm[1]] : KIND_OF[x.ref], mm = bm ? Number(bm[2]) : undefined;
    if (!k) { skipped.push(`${x.ref}: no form for it`); continue; }
    const more = k.form === 'board-plywood' && mm ? ` (${pliesOf(mm)} plies)` : '';
    jobs.push({ ref: x.ref, form: k.form, base: hexRgb(k.hex), code: null, make: null, mm, title: `Drawn: ${x.label}, as ${FORM_WORDS[k.form]}${more}`.slice(0, 300),
      source_ref: `Drawn by SKU Creator (scripts/draw-swatches.ts) as ${FORM_WORDS[k.form]}${more}, a typical tone of the kind (${k.hex})` });
  }
}
if (outDir) fs.mkdirSync(outDir, { recursive: true });
const byForm: Record<string, number> = {}, refused: string[] = [];
let added = 0, t0 = Date.now();
for (const j of jobs) {
  byForm[j.form] = (byForm[j.form] ?? 0) + 1;
  const name = j.ref.replace(/[^a-z0-9_.-]+/gi, '_'), img = jpeg(draw(j.form, j.base, j.ref, j.mm), name);
  if (outDir) fs.writeFileSync(path.join(outDir, `${name}.jpg`), img);
  if (dry) continue;
  try {
    await call('POST', '/api/images', { ref: j.ref, file_name: `${name}.jpg`, data: img.toString('base64'), source: 'drawn', source_ref: j.source_ref.slice(0, 600),
      title: j.title, match: 'placeholder', make: j.make, code: j.code, kind: j.form });
    added++;
  } catch (e) { refused.push(`${j.ref}: ${(e as Error).message}`); }
}
fs.rmSync(TMP, { recursive: true, force: true });
if (outDir) fs.writeFileSync(path.join(outDir, 'index.json'), JSON.stringify(jobs.map((j) => ({ file: `${j.ref.replace(/[^a-z0-9_.-]+/gi, '_')}.jpg`, ref: j.ref, form: j.form, title: j.title })), null, 1));
console.log(`${dry ? 'drew' : 'added'} ${dry ? jobs.length : added} drawn swatches in ${((Date.now() - t0) / 1000).toFixed(1)} s`, byForm);
if (skipped.length) console.log(`skipped ${skipped.length}:\n  ${skipped.slice(0, 20).join('\n  ')}`);
if (refused.length) console.log(`refused ${refused.length}:\n  ${refused.slice(0, 20).join('\n  ')}`);
