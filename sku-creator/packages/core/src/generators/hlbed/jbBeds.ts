// The JB range's upholstered beds (Alora, Aurora, Liora): one frame in neem plywood, upholstered in the JB, Magic and
// Napoli polyester fabrics, on a hydraulic storage box. The queen is stated: 83 (L) x 62.5 (B) x 45 (H) in, so 2108 x
// 1588 x 1143; headboard 45 x 62.5 in, footboard 15 in, storage inside 78 x 60 x 8 in. The king is the same frame 305
// wider (data.ts). Each headboard is drawn to the store's front-on photos (JB purple, 16 Oct 2026); the box is the same
// on all three.
import { boxFrom, extrude, tube, type Part } from '../../ir.js';
import { profiled, rounded, shade, type Look } from '../hlsofa/kit.js';
import { dressing, padded, type BedCtx, type BedDesignFn } from './kit.js';

const IN = 25.4;
/** side and foot rails: (62.5 - 60) / 2 in, as the storage inside is the mattress's 60 in */
const RAIL = 32;
/** small dark feet under the box, as photographed */
const FEET = 15;
/** the lid the mattress lies on: the feet, an 18 base, the 8 in storage and an 18 lid */
const PLATFORM = FEET + 18 + 8 * IN + 18;
/** the dressing's mattress is 190 thick, so its top sits about 60 over the 15 in rail, as photographed */
const MATTRESS_TOP = PLATFORM + 190;
/** the plain band the Alora and Aurora headboards stand on: its top read off both photos at about 535 */
const BAND = 535;
type P2 = [number, number];

/** the headboard's depth: what the stated 83 in length leaves after the 78 in storage and the foot rail (95) */
const headDepth = (c: BedCtx) => c.d - RAIL - 78 * IN;

/** an upholstered shape cut to a plan outline (x, z in mm) between two heights, its top and bottom edges rounded */
function extrudeY(outline: P2[], y0: number, y1: number, look: Look, bevel: number): Part {
  const xs = outline.map((p) => p[0]), zs = outline.map((p) => p[1]), cx = (Math.min(...xs) + Math.max(...xs)) / 2, cz = (Math.min(...zs) + Math.max(...zs)) / 2;
  return extrude({ outer: outline.map(([x, z]) => [x - cx, z - cz] as P2) }, [Math.max(...xs) - Math.min(...xs), y1 - y0, Math.max(...zs) - Math.min(...zs)], [cx, (y0 + y1) / 2, cz],
    { axis: 'y', bevel: Math.min(bevel, (y1 - y0) / 2 - 1), color: look.fabric, finish: 'fabric', fabric: look.kind });
}

/** an outline cut off below a height (the band a headboard stands on) */
function above(pts: P2[], y0: number): P2[] {
  const out: P2[] = [];
  for (let i = 0; i < pts.length; i++) {
    const p = pts[i], q = pts[(i + 1) % pts.length], pin = p[1] >= y0, qin = q[1] >= y0;
    if (pin) out.push(p);
    if (pin !== qin) { const t = (y0 - p[1]) / (q[1] - p[1]); out.push([p[0] + t * (q[0] - p[0]), y0]); }
  }
  return out;
}
/** an outline with its points closer than 0.5 mm dropped (a doubled point would spike the rounding) */
const clean = (pts: P2[]) => pts.filter((p, i) => Math.hypot(p[0] - pts[(i + 1) % pts.length][0], p[1] - pts[(i + 1) % pts.length][1]) > 0.5);

/**
 * The storage box all three stand on, as photographed: one upholstered rim round the mattress, the 15 in footboard at
 * the foot and 32 rails down the sides, its top edges rounded and its foot corners soft, tucked into the headboard; the
 * lid inside at the platform; small dark feet; the black lift handle peeping over the foot rail at the middle. Dressed.
 */
function storageBox(c: BedCtx, hb: number): Part[] {
  const { w: W, d: D, look } = c, top = c.spec.bed_h ?? 15 * IN, x0 = -W / 2, x1 = W / 2, zb = hb - 12;
  const rim = rounded([[x0, zb], [x0, D], [x1, D], [x1, zb], [x1 - RAIL, zb], [x1 - RAIL, D - RAIL], [x0 + RAIL, D - RAIL], [x0 + RAIL, zb]], [0, 28, 28, 0, 0, 6, 6, 0]);
  const dark = { color: '#1f1c1a', finish: 'matte' as const };
  const feet = [hb + 60, (hb + D) / 2, D - 75].flatMap((z) => [-1, 1].map((s) => boxFrom(s * (W / 2 - 105) - 60, 0, z - 30, 120, FEET + 1, 60, dark)));
  const lift = tube([[-95, top - 45, D - RAIL + 6], [-95, top + 10, D - RAIL + 6], [-82, top + 20, D - RAIL + 6], [82, top + 20, D - RAIL + 6], [95, top + 10, D - RAIL + 6], [95, top - 45, D - RAIL + 6]],
    12, { color: look.leg, finish: look.legFinish });
  return [
    extrudeY(rim, FEET, top, look, 12),
    padded(x0 + RAIL, PLATFORM - 18, hb, W - 2 * RAIL, 18, D - RAIL - hb, look, { r: 6, crown: 0, color: shade(look.fabric, 0.78) }),
    ...feet, lift,
    ...dressing(c, x0 + RAIL, x1 - RAIL, hb, D - RAIL, PLATFORM),
  ];
}

/**
 * Alora: a headboard of upright channels with round tops, standing on a plain band the full width. Read off the photo
 * (1588 wide = 289 px): nine channels on the queen, the middle ones about 189 wide and narrowing to about 150 at the
 * ends; the tops step down about 60, 126, 192 and 258 from the middle one, a gentle arch, nearly straight. The channels
 * stand about 14 in from the band's ends. On the king, more channels at the same widths (eleven) and the same fall.
 */
const alora: BedDesignFn = (c) => {
  const { w: W, h: H, look } = c, hb = headDepth(c), inset = 14, gap = 4, span = W - 2 * inset;
  const n = 2 * Math.round((span / 174 - 1) / 2) + 1, m = (n - 1) / 2;
  const f = Array.from({ length: n }, (_, i) => 1 - 0.25 * (Math.abs(i - m) / (m + 0.5)) ** 2.5), sum = f.reduce((a, b) => a + b, 0);
  const fall = (x: number) => 258 * (Math.abs(x) / 711) ** 1.1;
  const parts: Part[] = [padded(-W / 2, 0, 0, W, BAND, hb, look, { r: 14, crown: 2 })];
  const ch: { a: number; b: number; sh: number }[] = [];
  let x = -W / 2 + inset;
  for (let i = 0; i < n; i++) {
    const w = ((span - gap * (n - 1)) * f[i]) / sum, a = x, b = x + w, cx = (a + b) / 2, r = w / 2, top = H - fall(cx);
    // a channel: straight sides from the band up to a half-round top, rounded over front and back
    const pts: P2[] = [[a, BAND - 10], [b, BAND - 10]];
    for (let k = 0; k <= 16; k++) { const t = (k / 16) * Math.PI; pts.push([cx + r * Math.cos(t), top - r + r * Math.sin(t)]); }
    parts.push(profiled(pts, 'z', [0, hb], look, 40));
    ch.push({ a, b, sh: top - r });
    x = b + gap;
  }
  // a backing behind the seams, below every channel's shoulder, so the wall shows only between the round tops
  const back: P2[] = [[ch[0].a + 2, BAND - 10], [ch[0].a + 2, ch[0].sh - 12]];
  for (let i = 1; i < n; i++) back.push([(ch[i - 1].b + ch[i].a) / 2, Math.min(ch[i - 1].sh, ch[i].sh) - 12]);
  back.push([ch[n - 1].b - 2, ch[n - 1].sh - 12], [ch[n - 1].b - 2, BAND - 10]);
  parts.push(profiled(back, 'z', [0, 40], look, 8, shade(look.fabric, 0.72)));
  return [...parts, ...storageBox(c, hb)];
};

/**
 * Aurora: a shell headboard, twelve scalloped channels fanning from the bottom middle, on the same plain band. Read off
 * the photo (1588 wide = 288 px): the seams meet at a point about 394 up, hidden behind the band and the mattress; each
 * channel spans about 13.25 degrees, six a side, the lowest sitting on the band; their round ends make a half oval about
 * 750 high over that point and as wide as the band. On the king the same twelve, the oval wider.
 */
const aurora: BedDesignFn = (c) => {
  const { w: W, h: H, look } = c, hb = headDepth(c), hub = 394, step = (13.25 * Math.PI) / 180, g = 3 / (H - hub);
  // drawn in a unit frame (the hub at 0, the rim at 1) and then stretched to the headboard
  const pol = (a: number, r: number): P2 => [r * Math.sin(a), r * Math.cos(a)];
  const lobe = (a0: number, a1: number, r0: number): P2[] => {
    const mid = (a0 + a1) / 2, half = (a1 - a0) / 2, cap = 0.6 * Math.sin(half), rc = 1 - cap, h2 = half - g / rc;
    const side = (a: number, r: number, s: 1 | -1): P2 => { const [x, y] = pol(a, r); return [x + s * g * Math.cos(a), y - s * g * Math.sin(a)]; };
    const pts: P2[] = [side(a0, r0, 1)];
    // the round end: an elliptical cap from one seam to the other, reaching the rim on the channel's middle
    for (let k = 0; k <= 14; k++) { const t = -1 + (2 * k) / 14; pts.push(pol(mid + t * h2, rc + cap * Math.sqrt(Math.max(0, 1 - t * t)))); }
    pts.push(side(a1, r0, -1));
    return pts;
  };
  const r0 = 285 / (H - hub);
  const lobes: P2[][] = [];
  for (const s of [-1, 1]) for (let k = 0; k < 6; k++) {
    // the lowest runs on down behind the band; it starts further out, where it clears the band
    const a0 = k * step, a1 = k === 5 ? (84 * Math.PI) / 180 : (k + 1) * step, pts = lobe(a0, a1, k === 5 ? 0.6 : r0);
    lobes.push(s > 0 ? pts : pts.map(([x, y]) => [-x, y] as P2).reverse());
  }
  const disc = (r: number, a: number): P2[] => Array.from({ length: 25 }, (_, k) => pol(-a + (2 * a * k) / 24, r));
  const sy = (H - hub) / Math.max(...lobes.flat().map((p) => p[1])), cut = (BAND - 12 - hub) / sy;
  const shapes = { lobes: lobes.map((p) => above(p, cut)), hubCap: above(disc(r0 + 0.02, Math.PI / 2), cut),
    back: above([[0, 0], ...disc(1 - 0.6 * Math.sin(step / 2) - 0.03, (84 * Math.PI) / 180)], cut) };
  const sx = (W / 2 - 3) / Math.max(...shapes.lobes.flat().map((p) => Math.abs(p[0])));
  const fit = (pts: P2[]) => clean(pts.map(([x, y]) => [x * sx, hub + y * sy] as P2));
  return [
    padded(-W / 2, 0, 0, W, BAND, hb, look, { r: 14, crown: 2 }),
    // a darker backing in the seams, and a soft half round where the channels meet behind the pillows
    profiled(fit(shapes.back), 'z', [0, 40], look, 8, shade(look.fabric, 0.85)),
    profiled(fit(shapes.hubCap), 'z', [0, hb - 8], look, 20),
    ...shapes.lobes.map((p) => profiled(fit(p), 'z', [0, hb], look, 20)),
    ...storageBox(c, hb),
  ];
};

/**
 * Liora: a rectangular headboard the full width in deep horizontal channels, tight seams between them. Read off the
 * photo (1588 wide = 285 px): the channels about 172 apart, three whole ones over the mattress and the top of a fourth
 * behind the pillows; drawn as four equal channels from the mattress's top to the headboard's, on a plain panel below.
 */
const liora: BedDesignFn = (c) => {
  const { w: W, h: H, look } = c, hb = headDepth(c), n = 4, gap = 4, yb = MATTRESS_TOP, pitch = (H - yb) / n;
  // a darker backing that shows in the seams, and the plain panel under the channels, behind the mattress
  const parts: Part[] = [
    padded(-W / 2 + 6, 0, 0, W - 12, H - 24, 34, look, { r: 8, crown: 0, color: shade(look.fabric, 0.72) }),
    padded(-W / 2, 0, 0, W, yb - 2, hb, look, { r: 14, crown: 2 }),
  ];
  for (let k = 0; k < n; k++) {
    const y0 = yb + k * pitch + (k ? gap / 2 : 0), y1 = k === n - 1 ? H : yb + (k + 1) * pitch - gap / 2;
    parts.push(padded(-W / 2, y0, 0, W, y1 - y0, hb, look, { r: 42, crown: 0 }));
  }
  return [...parts, ...storageBox(c, hb)];
};

export const JB_BEDS: Record<string, BedDesignFn> = { alora, aurora, liora };
