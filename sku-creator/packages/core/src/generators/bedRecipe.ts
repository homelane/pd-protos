// A bed described as a recipe, so a new design is data, not code (PD, 17 Oct 2026: "create as strong as this chat").
// The Create chat reads a store page and its photos, fills the recipe in (the headboard's outline and how its face is
// stitched or carved, wings, a frame, trim; the base, its storage, the footboard and the legs; the fabrics it is sold
// in) and looks at the model against the photos until they agree. It draws with the same kit as the 17 HomeLane beds
// drawn by hand (hlbed/*, hlsofa/kit.ts): padded panels and tiles, covered buttons, channels, pleats fanning out, carved
// blocks, parquet, legs, and the mattress and bedding the beds are shown in.
// Millimetres; x centred across the bed, y up from the floor, z from the wall (the back of the headboard) to the foot.
// Built to the SKU's stated width, length and height (the headboard's top) when they are stated, else the recipe's.
import { boxFrom, cylinder, extrude, lathe, measure, tube, type FabricKind, type Part } from '../ir.js';
import { choice, flag, b, s, type GeneratorDef } from './types.js';
import { profiled, rounded, shade, split, taperedLeg, turnedFoot, type Look } from './hlsofa/kit.js';
import { board, dressing, padded, plinth, type BedCtx } from './hlbed/kit.js';
import { sunburst } from './hlbed/shapedBeds.js';
import { cut, herringbone, pyramids } from './hlbed/woodBeds.js';

export const BED_RECIPE_KEY = 'furniture.bedRecipe@1';

export const HEAD_OUTLINES = ['rect', 'rounded', 'arch', 'wingback', 'framed', 'wrap', 'profile'] as const;
export const HEAD_PATTERNS = ['plain', 'vertical_channels', 'horizontal_channels', 'scalloped_channels', 'shell', 'blocks', 'square_tufted',
  'diamond_tufted', 'sunburst', 'buttons_row', 'vertical_slats', 'horizontal_slats', 'carved_diamonds', 'herringbone', 'shelves', 'cane'] as const;
export const BASE_KINDS = ['storage_box', 'drawers', 'rails_on_legs', 'platform'] as const;
export const LEG_KINDS = ['none', 'plinth', 'block_feet', 'bun_feet', 'round_metal', 'square_metal', 'tapered_wood', 'turned_wood'] as const;
export type HeadOutline = typeof HEAD_OUTLINES[number];
export type HeadPattern = typeof HEAD_PATTERNS[number];
export type BaseKind = typeof BASE_KINDS[number];
export type LegKind = typeof LEG_KINDS[number];

export interface RecipeFinish { id: string; name: string; hex: string; kind?: FabricKind }
export interface BedRecipe {
  /** what the headboard and base are made in: upholstered (the fabric) or wood (laminate or solid) */
  material: 'upholstered' | 'wood';
  fabric_kind?: FabricKind;
  /** the size the recipe was read at (overall, the headboard and wings included); the SKU's stated size wins */
  size?: { w: number; d: number };
  /** the top of the deck or rails the mattress lies on, mm off the floor */
  bed_height?: number;
  headboard: {
    /** floor to top, mm (the SKU's stated height wins) */
    height?: number;
    /** wall to the face, mm */
    thickness?: number;
    outline: HeadOutline;
    /** rounded and profile: the top corners' radius; arch: how far the curved top rises above its sides */
    corner_radius?: number; arch_rise?: number;
    /** profile: the top edge's height at evenly spaced points from left to right, as shares of the highest; a smooth
     *  curve is drawn through them (a wave, a cloud, a top higher on one side) */
    top_profile?: number[];
    pattern: HeadPattern;
    /** the pattern's step, mm: a channel's width, a block's size, a slat's width, a pleat's spread */
    pattern_size?: number;
    /** horizontal channels, carved blocks, shelves: how many rows */
    pattern_rows?: number;
    /** a plain band along the bottom up to this height, the pattern above it (as on a bed whose channels stand on a band) */
    band?: number;
    /** wingback: the posts either side */
    wings?: { width: number; depth?: number };
    /** framed: the outer frame round the panel, its width and its colour (a darker tone when not given) */
    frame?: { width: number; color?: string };
    /** a line round the headboard's face: metal (a brass or black rod), wood, or piping in the fabric */
    trim?: { kind: 'metal' | 'wood' | 'piping'; color?: string };
    /** buttons_row: how many covered buttons across */
    buttons?: number;
  };
  base: {
    kind: BaseKind;
    /** what it holds: hydraulic, box, drawers or none (told, not drawn, except drawers) */
    storage?: 'hydraulic' | 'box' | 'drawers' | 'none';
    /** rails_on_legs: the rails' depth (top to bottom) and thickness, mm */
    rail?: number; rail_thickness?: number;
    /** upholstered: rounds every edge of the box (up to half its height, a soft bolster-like base); wood: its corners */
    corner_radius?: number;
    /** a pattern on the foot of the base (the same fan as the headboard, say) */
    foot_pattern?: HeadPattern;
  };
  /** a footboard standing above the deck: its top off the floor, mm */
  footboard?: { height: number; pattern?: HeadPattern };
  legs?: { kind: LegKind; height?: number; color?: string };
  /** the wood of a wooden bed and of wood trim and legs */
  wood?: string;
  /** the fabrics or finishes it is sold in, the first by default */
  finishes?: RecipeFinish[];
}

type P2 = [number, number];
const HEX = /^#[0-9a-f]{6}$/i;
const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

// ------------------------------------------------------------------------------------------------ geometry --

/** the subject cut to a convex clipper (Sutherland-Hodgman), points closer than 1 mm and in-line ones dropped */
function clipConvex(subject: P2[], clip: P2[]): P2[] {
  const area = clip.reduce((a, p, i) => a + p[0] * clip[(i + 1) % clip.length][1] - clip[(i + 1) % clip.length][0] * p[1], 0), ccw = area > 0;
  let out = subject;
  for (let i = 0; i < clip.length && out.length; i++) {
    const a = clip[i], c = clip[(i + 1) % clip.length];
    const side = (p: P2) => { const v = (c[0] - a[0]) * (p[1] - a[1]) - (c[1] - a[1]) * (p[0] - a[0]); return ccw ? v : -v; };
    const src = out; out = [];
    for (let k = 0; k < src.length; k++) {
      const p = src[k], q = src[(k + 1) % src.length], fp = side(p), fq = side(q);
      if (fp >= 0) out.push(p);
      if ((fp >= 0) !== (fq >= 0)) { const t = fp / (fp - fq); out.push([p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t]); }
    }
  }
  const tidy: P2[] = [];
  for (const p of out) if (!tidy.length || Math.hypot(p[0] - tidy[tidy.length - 1][0], p[1] - tidy[tidy.length - 1][1]) > 1) tidy.push(p);
  if (tidy.length > 1 && Math.hypot(tidy[0][0] - tidy[tidy.length - 1][0], tidy[0][1] - tidy[tidy.length - 1][1]) <= 1) tidy.pop();
  return tidy.filter((q, i) => { const p = tidy[(i - 1 + tidy.length) % tidy.length], r = tidy[(i + 1) % tidy.length];
    return Math.abs((q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0])) > 1; });
}
const polyArea = (p: P2[]) => Math.abs(p.reduce((a, q, i) => a + q[0] * p[(i + 1) % p.length][1] - p[(i + 1) % p.length][0] * q[1], 0)) / 2;
const rect = (x0: number, y0: number, x1: number, y1: number): P2[] => [[x0, y0], [x1, y0], [x1, y1], [x0, y1]];

/** the headboard's front outline across x0..x1, floor to h */
function outlineOf(kind: HeadOutline, x0: number, x1: number, h: number, r: number, rise: number, profile?: number[]): P2[] {
  if (kind === 'rounded') return rounded(rect(x0, 0, x1, h), [0, 0, r, r], 8);
  if (kind === 'profile' && profile && profile.length >= 2) {
    // a smooth curve (Catmull-Rom) through the heights, its highest at h, the top corners rounded into the sides
    const m = Math.max(...profile), ys = profile.map((v) => clamp(v / m, 0.3, 1)), n = ys.length, span = x1 - x0;
    const at = (t: number) => {
      const f = clamp(t, 0, 1) * (n - 1), i = Math.min(n - 2, Math.floor(f)), u = f - i;
      const p0 = ys[Math.max(0, i - 1)], p1 = ys[i], p2 = ys[i + 1], p3 = ys[Math.min(n - 1, i + 2)];
      return h * clamp(0.5 * (2 * p1 + (p2 - p0) * u + (2 * p0 - 5 * p1 + 4 * p2 - p3) * u * u + (3 * p1 - p0 - 3 * p2 + p3) * u * u * u), 0.3, 1);
    };
    const rr = clamp(r || 90, 10, span / 4), N = Math.max(24, Math.round((span - 2 * rr) / 30));
    const yl = at(rr / span), yr = at(1 - rr / span), arc = (cx: number, cy: number, a0: number, a1: number): P2[] =>
      Array.from({ length: 9 }, (_, k) => { const a = a0 + ((a1 - a0) * k) / 8; return [cx + rr * Math.cos(a), cy + rr * Math.sin(a)] as P2; });
    const topLine = Array.from({ length: N + 1 }, (_, k) => { const x = x1 - rr - ((span - 2 * rr) * k) / N; return [x, at((x - x0) / span)] as P2; });
    return [[x0, 0], [x1, 0], ...arc(x1 - rr, yr - rr, 0, Math.PI / 2).slice(0, -1), ...topLine, ...arc(x0 + rr, yl - rr, Math.PI / 2, Math.PI).slice(1)];
  }
  if (kind === 'arch') {
    const a = (x1 - x0) / 2, cx = (x0 + x1) / 2, ry = clamp(rise, 40, h * 0.9), pts: P2[] = [[x0, 0], [x1, 0]];
    for (let k = 0; k <= 24; k++) { const t = (k / 24) * Math.PI; pts.push([cx + a * Math.cos(t), h - ry + ry * Math.sin(t)]); }
    return pts;
  }
  return rect(x0, 0, x1, h);
}
/** whether a polygon is convex (its turns all one way) */
function isConvex(poly: P2[]): boolean {
  let sign = 0;
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i], b2 = poly[(i + 1) % poly.length], c = poly[(i + 2) % poly.length];
    const z = (b2[0] - a[0]) * (c[1] - b2[1]) - (b2[1] - a[1]) * (c[0] - b2[0]);
    if (Math.abs(z) < 1e-6) continue;
    if (sign && Math.sign(z) !== sign) return false;
    sign = Math.sign(z);
  }
  return true;
}
/** what of a convex shape lies inside an outline whose top is a curve over a flat bottom (a shaped headboard): cut to
 *  the outline's box, its edges walked in short steps, each point brought down under the top */
function underTop(subject: P2[], clip: P2[]): P2[] {
  const xs = clip.map((p) => p[0]), ys = clip.map((p) => p[1]);
  const box = clipConvex(subject, rect(Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)));
  if (box.length < 3) return [];
  // the top's lowest point: an edge below it stays as it is (a slat or a row low down), only those reaching the curve are walked
  const xa = Math.min(...xs), xb = Math.max(...xs), low = Math.min(...Array.from({ length: 41 }, (_, k) => topAt(clip, xa + ((xb - xa) * k) / 40)));
  const out: P2[] = [];
  for (let i = 0; i < box.length; i++) {
    const p = box[i], q = box[(i + 1) % box.length];
    if (Math.max(p[1], q[1]) <= low) { out.push(p); continue; }
    const n = Math.max(1, Math.ceil(Math.abs(q[0] - p[0]) / 30));
    for (let k = 0; k < n; k++) { const x = p[0] + ((q[0] - p[0]) * k) / n, y = p[1] + ((q[1] - p[1]) * k) / n; out.push([x, Math.min(y, topAt(clip, x))]); }
  }
  return out.filter((p, i) => { const q = out[(i + out.length - 1) % out.length]; return Math.abs(p[0] - q[0]) + Math.abs(p[1] - q[1]) > 0.5; });
}
/** the top of an outline at x (its highest point over x) */
function topAt(poly: P2[], x: number): number {
  let best = -Infinity;
  for (let i = 0; i < poly.length; i++) {
    const p = poly[i], q = poly[(i + 1) % poly.length];
    if ((p[0] - x) * (q[0] - x) > 0 || p[0] === q[0]) continue;
    best = Math.max(best, p[1] + ((x - p[0]) / (q[0] - p[0])) * (q[1] - p[1]));
  }
  return best === -Infinity ? Math.max(...poly.map((p) => p[1])) : best;
}

/** a padded tile: an outline in (x, y), corners rounded, from z0 to z1, its front rounded over (an extruded profile) */
const tile = (pts: P2[], z0: number, z1: number, look: Look, bevel: number, corner: number, color?: string) => profiled(rounded(pts, corner, 2), 'z', [z0, z1], look, bevel, color);
/** a covered button: a low dome facing the room, its foot at depth z */
function button(x: number, y: number, z: number, look: Look, dia = 26): Part {
  const r = dia / 2, h = r * 0.8;
  const p = lathe([[r, 0], [r * 0.82, h * 0.6], [0, h]], [0, 0, 0], { color: shade(look.fabric, 0.58), finish: 'fabric', fabric: look.kind });
  return { ...p, at: [x, y, z + h / 2], rot: [90, 0, 0] };
}
/** rows of a panel from its top down, `pitch` high and `gap` apart; the last takes what is left, or joins the row above */
function rowsDown(top: number, bottom: number, pitch: number, gap: number): P2[] {
  const edges = [top];
  while (edges[edges.length - 1] - pitch > bottom + pitch / 2) edges.push(edges[edges.length - 1] - pitch);
  edges.push(bottom);
  return edges.slice(0, -1).map((hi, i) => [edges[i + 1] + (i < edges.length - 2 ? gap / 2 : 0), hi - (i ? gap / 2 : 0)] as P2);
}

// --------------------------------------------------------------------------------------------- the patterns --

/** a panel's face to fill: x0..x1 from y0 up to the outline, its face between z0 (on the backing) and z1 (the front) */
interface Region { x0: number; x1: number; y0: number; clip: P2[]; z0: number; z1: number }

/**
 * One face of a headboard, a footboard or the foot of a base, filled with a pattern. `size` is the pattern's step.
 * Upholstered patterns are padded tiles in the fabric; wood patterns are boards and carving in the wood.
 */
function pattern(kind: HeadPattern, R: Region, look: Look, o: { size?: number; rows?: number; buttons?: number; wood: boolean; seed?: number }): Part[] {
  const { x0, x1, y0, clip, z0, z1 } = R, span = x1 - x0, ytop = Math.max(...clip.map((p) => p[1])), depth = z1 - z0;
  const convex = isConvex(clip), cutTo = (pts: P2[]) => (convex ? clipConvex(pts, clip) : underTop(pts, clip));
  const fill = (pts: P2[], bevel: number, corner: number, color?: string): Part[] => {
    const c = cutTo(pts); if (c.length < 3 || polyArea(c) < 400) return [];
    return [o.wood ? cut(rounded(c, Math.min(corner, 6), 2), z0, z1, color ?? look.fabric, { bevel: Math.min(bevel, 4) }) : tile(c, z0, z1, look, bevel, corner, color)];
  };
  const panelPts = rect(x0, y0, x1, ytop + 10);
  switch (kind) {
    case 'plain': return fill(panelPts, o.wood ? 3 : 32, 20);
    case 'vertical_channels': {
      const n = Math.max(3, Math.round(span / (o.size ?? 150)));
      return split(x0, x1, n, 5).flatMap(([a, b]) => fill(rect(a, y0, b, ytop + 10), o.wood ? 3 : Math.min(30, (b - a) / 3), 22));
    }
    case 'horizontal_channels': {
      const rows = o.rows ?? Math.max(2, Math.round((ytop - y0) / (o.size ?? 170)));
      const pitch = (ytop - y0) / rows;
      return Array.from({ length: rows }, (_, k) => fill(rect(x0, y0 + k * pitch + (k ? 2 : 0), x1, k === rows - 1 ? ytop + 10 : y0 + (k + 1) * pitch - 2), o.wood ? 3 : Math.min(42, pitch / 2.5), 24)).flat();
    }
    case 'scalloped_channels': {
      // upright channels with round tops, the tops falling away from the middle in a gentle arch (a bed's band below)
      const n = Math.max(3, 2 * Math.round(((span / (o.size ?? 175)) - 1) / 2) + 1), m = (n - 1) / 2, gap = 4;
      const f = Array.from({ length: n }, (_, i) => 1 - 0.25 * (Math.abs(i - m) / (m + 0.5)) ** 2.5), sum = f.reduce((a, b2) => a + b2, 0);
      const out: Part[] = [], shoulders: { a: number; b: number; sh: number }[] = [];
      let x = x0;
      for (let i = 0; i < n; i++) {
        const w = ((span - gap * (n - 1)) * f[i]) / sum, a = x, b2 = x + w, cx = (a + b2) / 2, r = w / 2;
        const top = convex ? Math.min(topAt(clip, cx), ytop - 0.16 * (ytop - y0) * (Math.abs(cx - (x0 + x1) / 2) / (span / 2)) ** 1.1) : topAt(clip, cx);
        const pts: P2[] = [[a, y0], [b2, y0]];
        for (let k = 0; k <= 14; k++) { const t = (k / 14) * Math.PI; pts.push([cx + r * Math.cos(t), top - r + r * Math.sin(t)]); }
        out.push(o.wood ? cut(pts, z0, z1, look.fabric, { bevel: 3 }) : profiled(pts, 'z', [z0, z1], look, Math.min(40, depth / 2 - 1)));
        shoulders.push({ a, b: b2, sh: top - r });
        x = b2 + gap;
      }
      // a darker backing in the seams, below every channel's shoulder
      const back: P2[] = [[shoulders[0].a + 2, y0], [shoulders[0].a + 2, shoulders[0].sh - 12]];
      for (let i = 1; i < n; i++) back.push([(shoulders[i - 1].b + shoulders[i].a) / 2, Math.min(shoulders[i - 1].sh, shoulders[i].sh) - 12]);
      back.push([shoulders[n - 1].b - 2, shoulders[n - 1].sh - 12], [shoulders[n - 1].b - 2, y0]);
      out.push(o.wood ? cut(back, Math.max(0, z0 - 20), z0 + 4, shade(look.fabric, 0.75)) : profiled(back, 'z', [Math.max(0, z0 - 20), z0 + 10], look, 8, shade(look.fabric, 0.72)));
      return out;
    }
    case 'shell': {
      // channels fanning out from a point low in the middle, their round ends making a half oval (a shell)
      const n = 12, hub: P2 = [(x0 + x1) / 2, y0 - (ytop - y0) * 0.1], step = Math.PI / n, out: Part[] = [];
      // no channel stands straight up (an even count), so the two in the middle reach the top: the shell is as tall as the headboard
      const rx = span / 2, ry = (ytop - hub[1]) / Math.cos(step / 2);
      const rim: P2[] = [hub, ...Array.from({ length: 25 }, (_, q) => { const a = -Math.PI / 2 + (Math.PI * q) / 24; return [hub[0] + rx * 0.93 * Math.sin(a), hub[1] + ry * 0.93 * Math.cos(a)] as P2; })];
      const rc = cutTo(rim);
      if (rc.length >= 3) out.push(o.wood ? cut(rc, Math.max(0, z0 - 20), z0 + 4, shade(look.fabric, 0.8)) : profiled(rc, 'z', [Math.max(0, z0 - 20), z0 + 8], look, 8, shade(look.fabric, 0.85)));
      for (let k = 0; k < n; k++) {
        const a0 = -Math.PI / 2 + k * step + 0.006, a1 = a0 + step - 0.012, mid = (a0 + a1) / 2, pts: P2[] = [hub];
        for (let q = 0; q <= 10; q++) { const a = a0 + ((a1 - a0) * q) / 10, bump = 1 - 0.07 * (1 - Math.cos(((a - mid) / (step / 2)) * (Math.PI / 2))); pts.push([hub[0] + rx * bump * Math.sin(a), hub[1] + ry * bump * Math.cos(a)]); }
        const c = cutTo(pts);
        if (c.length >= 3 && polyArea(c) > 400) out.push(o.wood ? cut(c, z0, z1, look.fabric, { bevel: 3 }) : profiled(c, 'z', [z0, z1], look, Math.min(22, depth / 2 - 1)));
      }
      return out;
    }
    case 'blocks': {
      // separately padded blocks, square edged with rounded corners, deep seams (an odd number across)
      const gap = 9, n = Math.max(3, 2 * Math.round(((span / (o.size ?? 195)) - 1) / 2) + 1), cols = split(x0, x1, n, gap), cw = cols[0][1] - cols[0][0];
      const rows = rowsDown(ytop, y0, cw * 1.1 + gap, gap);
      return cols.flatMap(([a, b2]) => rows.flatMap(([lo, hi]) => fill(rect(a, lo, b2, hi), o.wood ? 3 : 16, 9)));
    }
    case 'square_tufted': {
      const gap = 1, n = Math.max(3, Math.round(span / (o.size ?? 218))), cols = split(x0, x1, n, gap), cw = cols[0][1] - cols[0][0];
      const rows = rowsDown(ytop, y0, cw + gap, gap);
      const tiles = cols.flatMap(([a, b2]) => rows.flatMap(([lo, hi]) => fill(rect(a, lo, b2, hi), 26, 30)));
      const studs = cols.slice(1).flatMap(([a]) => rows.slice(0, -1).map(([lo]) => [a - gap / 2, lo - gap / 2] as P2))
        .filter(([x, y]) => y > y0 + 20 && y < topAt(clip, x) - 30);
      return [...tiles, ...studs.map(([x, y]) => button(x, y, z1 - 19, look, 30))];
    }
    case 'diamond_tufted': {
      const n = Math.max(3, Math.round(span / (o.size ?? 290))), P = span / n, Rr = (0.95 * P) / 2, y00 = ytop - 1.28 * Rr;
      const shapes: P2[][] = [], studs: P2[] = [];
      for (let k = 0; k < n; k++) { const a = x0 + k * P, b2 = a + P; shapes.push([[a, ytop + 10], [a, y00], [a + P / 2, y00 - Rr], [b2, y00], [b2, ytop + 10]]); }
      for (let j = 0; y00 - j * Rr > y0; j++) {
        const off = j % 2 ? 0.5 : 0, y = y00 - j * Rr;
        for (let k = 0; (k + off) * P <= span + 1; k++) {
          const x = x0 + (k + off) * P, inner = x > x0 + 1 && x < x1 - 1;
          shapes.push([[x, y], [x - P / 2, y - Rr], [x, y - 2 * Rr], [x + P / 2, y - Rr]]);
          if (inner && y > y0 + 10 && y < topAt(clip, x) - 30) studs.push([x, y]);
        }
      }
      const tiles = shapes.flatMap((sh) => { const c = clipConvex(clipConvex(sh, rect(x0, y0, x1, ytop + 10)), clip);
        return c.length >= 3 && polyArea(c) > 900 ? [tile(c, z0, z1, look, Math.min(30, Math.sqrt(polyArea(c)) * 0.18), 14)] : []; });
      return [...tiles, ...studs.map(([x, y]) => button(x, y, z1 - 15, look, 30))];
    }
    case 'sunburst': {
      const a = span / 2, cx = (x0 + x1) / 2;
      return sunburst(a, y0, ytop, [0.09, 0.22, 0.32], [0.117, 0.372, 0.69], z0, z1, look).map((p) => ({ ...p, at: [p.at[0] + cx, p.at[1], p.at[2]] as [number, number, number] }));
    }
    case 'buttons_row': {
      const n = clamp(o.buttons ?? 3, 1, 9), y = ytop - Math.min(160, (ytop - y0) * 0.22);
      const xs = Array.from({ length: n }, (_, i) => x0 + ((i + 1) / (n + 1)) * span);
      return [...fill(panelPts, 34, 24), ...xs.filter((x) => y < topAt(clip, x) - 40).map((x) => button(x, y, z1 - 2, look, 30))];
    }
    case 'vertical_slats': case 'horizontal_slats': {
      const vertical = kind === 'vertical_slats', w = o.size ?? 70, gap = Math.max(8, w * 0.22), out: Part[] = [];
      const len = vertical ? span : ytop - y0, n = Math.max(2, Math.floor((len + gap) / (w + gap))), step = (len - n * w) / (n - 1 || 1);
      for (let i = 0; i < n; i++) {
        const a = (vertical ? x0 : y0) + i * (w + step);
        out.push(...fill(vertical ? rect(a, y0, a + w, ytop + 10) : rect(x0, a, x1, a + w), o.wood ? 3 : 18, o.wood ? 3 : 14));
      }
      return out;
    }
    case 'carved_diamonds': {
      const rows = o.rows ?? Math.max(2, Math.round((ytop - y0) / (o.size ?? 120)));
      return pyramids(x0, y0, x1, Math.min(ytop, ...[x0 + 5, x1 - 5].map((x) => topAt(clip, x))), Math.max(4, Math.round(span / (o.size ?? 122))), rows, z0, Math.min(24, depth), look.fabric, o.seed ?? 0);
    }
    case 'herringbone': {
      const y1 = Math.min(ytop, ...[x0 + 5, x1 - 5].map((x) => topAt(clip, x)));
      return herringbone(x0, y0, x1, y1, z0, z1, o.size ? o.size * 3 : 260, o.size ?? 70, look.fabric);
    }
    case 'shelves': {
      // open shelves across the top: rows of cubbies divided as a bookcase headboard is
      const rows = clamp(o.rows ?? 2, 1, 4), T = 24, out: Part[] = [], y1 = Math.min(ytop, ...[x0 + 5, x1 - 5].map((x) => topAt(clip, x))) - T;
      const h = Math.min(260, (y1 - y0) / (rows + 0.6)), wood = look.fabric;
      for (let r = 0; r <= rows; r++) out.push(board(x0, y1 - r * (h + T), z0, span, T, depth, shade(wood, 1.02)));
      for (let r = 0; r < rows; r++) for (const f of [1 / 3, 2 / 3]) out.push(board(x0 + f * span - T / 2, y1 - (r + 1) * (h + T) + T, z0, T, h, depth, shade(wood, 0.96)));
      return out;
    }
    case 'cane': {
      // a cane (rattan) panel in a wooden frame: the weave light and open, the frame in the wood
      const fw = 50, wood = look.kind === 'wood' ? look.fabric : '#6b4a33', inner = rect(x0 + fw, y0 + fw, x1 - fw, ytop - fw);
      const c = cutTo(inner);
      return [
        ...fill(panelPts, 3, 10, wood).map((p) => ({ ...p, fabric: 'wood' as const, finish: 'satin' as const, color: wood })),
        ...(c.length >= 3 ? [profiled(rounded(c, 6, 2), 'z', [z1 - 2, z1 + 3], { ...look, kind: 'linen' }, 1, '#cfae7a')] : []),
      ];
    }
  }
  return [];
}

// ------------------------------------------------------------------------------------------------- the bed --

export interface RecipeBuild { parts: Part[]; notes: string[] }

/** The bed, at W wide, D long and H high (the headboard's top). */
export function buildBed(rc: BedRecipe, W: number, D: number, H: number, look: Look, dress: boolean): RecipeBuild {
  const wood = rc.material === 'wood', hb = rc.headboard, base = rc.base ?? { kind: 'storage_box' }, notes: string[] = [];
  const top = clamp(rc.bed_height ?? (base.kind === 'rails_on_legs' ? 330 : 350), 180, Math.min(700, H - 150));
  const T = clamp(hb.thickness ?? (wood ? 40 : 90), 18, 400);
  const wing = hb.outline === 'wingback' ? { w: clamp(hb.wings?.width ?? 60, 30, 300), d: clamp(hb.wings?.depth ?? T + 30, T, 500) } : null;
  const px0 = -W / 2 + (wing?.w ?? 0), px1 = W / 2 - (wing?.w ?? 0);
  const frame = hb.outline === 'framed' ? { w: clamp(hb.frame?.width ?? 50, 15, 300), color: hb.frame?.color && HEX.test(hb.frame.color) ? hb.frame.color : shade(look.fabric, 0.62) } : null;
  const outline = outlineOf(hb.outline, px0, px1, H, clamp(hb.corner_radius ?? (hb.outline === 'rounded' ? 140 : 0), 0, (px1 - px0) / 2), hb.arch_rise ?? (H - top) * 0.6, hb.top_profile);
  const parts: Part[] = [];
  const legs = rc.legs ?? { kind: (base.kind === 'rails_on_legs' ? 'round_metal' : 'plinth') as LegKind };
  const legH = legs.kind === 'none' || legs.kind === 'plinth' ? 0 : clamp(legs.height ?? (base.kind === 'rails_on_legs' ? 180 : 80), 20, 450);
  const woody = /wood|bun/.test(legs.kind), legSet = !!(legs.color && HEX.test(legs.color));
  const lookLeg: Look & { legSet?: boolean } = { ...look, leg: legSet ? legs.color! : woody ? (rc.wood && HEX.test(rc.wood) ? rc.wood : '#5a3d2b') : '#1e1e20',
    legFinish: woody || (legSet && legs.kind === 'block_feet') ? 'satin' : 'metal', legSet };

  // ---- the headboard: a backing cut to its outline, the pattern on its face (above a band, if any), wings, a frame, trim
  const faceKind = hb.pattern ?? 'plain';
  const back = wood ? (faceKind === 'plain' ? T : Math.min(T, 24)) : Math.max(22, T * 0.35), seamTone = shade(look.fabric, wood ? 0.7 : 0.8);
  const patBottom = hb.band ? clamp(hb.band, 0, H - 100) : wood ? 0 : Math.max(0, top - 70);
  if (frame) {
    // an outer frame in its own tone, its top corners rounded, the panel (and its pattern) set inside it
    parts.push(profiled(rounded(rect(px0, 0, px1, H), [0, 0, 55, 55]), 'z', [0, back + 20], look, 16, frame.color));
    const inner = rect(px0 + frame.w, patBottom, px1 - frame.w, H - frame.w);
    parts.push(...pattern(faceKind, { x0: px0 + frame.w, x1: px1 - frame.w, y0: patBottom, clip: inner, z0: back + 20, z1: T }, look,
      { size: hb.pattern_size, rows: hb.pattern_rows, buttons: hb.buttons, wood }));
  } else if (hb.outline === 'wrap') {
    // a low back panel the full width, leaning back a little, with wings sloping forward over the rails
    const bt = Math.max(T, 100), wt = 55, zw = 350;
    parts.push(profiled(rounded([[0, top - 150], [bt, top - 150], [bt * 0.55, H], [0, H]], [0, 0, 22, 12]), 'x', [-W / 2 + wt - 5, W / 2 - wt + 5], look, 28));
    for (const sx of [-1, 1]) parts.push(profiled(rounded([[0, top - 20], [zw, top - 20], [bt * 0.85, H], [0, H]], [0, 30, 26, 10]), 'x', sx < 0 ? [-W / 2, -W / 2 + wt] : [W / 2 - wt, W / 2], look, 24));
    if (faceKind !== 'plain') parts.push(...pattern(faceKind, { x0: -W / 2 + wt, x1: W / 2 - wt, y0: top, clip: rect(-W / 2 + wt, top, W / 2 - wt, H - 30), z0: bt * 0.7, z1: bt * 0.7 + 30 }, look, { size: hb.pattern_size, rows: hb.pattern_rows, buttons: hb.buttons, wood }));
  } else {
    // scalloped channels and a shell bring their own backing, shaped to them, so the wall shows round their tops; on a
    // shaped top the outline is the shape, so the backing follows it and they sit on its face
    // (a shell on an arch too: its fan would stop just under the arch's top)
    const ownBack = (faceKind === 'scalloped_channels' || faceKind === 'shell') && hb.outline !== 'profile' && !(faceKind === 'shell' && hb.outline === 'arch');
    const backing = ownBack ? rect(px0, 0, px1, Math.max(hb.band ?? 0, patBottom) + 4) : outline;
    parts.push(wood ? cut(backing, 0, back, faceKind === 'plain' ? look.fabric : seamTone, { bevel: 3 }) : profiled(backing, 'z', [0, back], look, 10, faceKind === 'plain' ? undefined : seamTone));
    if (hb.band) parts.push(wood ? cut(rect(px0, 0, px1, hb.band), back, T, look.fabric, { bevel: 3 }) : padded(px0, 0, back, px1 - px0, hb.band, T - back, look, { r: 14, crown: 2 }));
    const region: Region = { x0: px0 + (hb.band ? 14 : 4), x1: px1 - (hb.band ? 14 : 4), y0: patBottom, clip: clipConvex(outline, rect(px0 - 1, patBottom - 1, px1 + 1, H + 1)), z0: back, z1: T };
    if (faceKind === 'plain' && !wood) parts.push(...pattern('plain', region, look, { wood }));
    else if (faceKind !== 'plain') parts.push(...pattern(faceKind, region, look, { size: hb.pattern_size, rows: hb.pattern_rows, buttons: hb.buttons, wood }));
  }
  if (wing) for (const sx of [-1, 1]) parts.push(wood ? board(sx < 0 ? -W / 2 : px1, 0, 0, wing.w, H, wing.d, look.fabric) : padded(sx < 0 ? -W / 2 : px1, 0, 0, wing.w, H, wing.d, look, { r: 14 }));
  if (hb.trim) {
    const color = hb.trim.color && HEX.test(hb.trim.color) ? hb.trim.color : hb.trim.kind === 'metal' ? '#b08d57' : hb.trim.kind === 'wood' ? (rc.wood ?? '#5a3d2b') : shade(look.fabric, 0.8);
    const ring = clipConvex(outline, rect(px0 - 1, top - 10, px1 + 1, H + 1)).filter((p) => p[1] > top - 5);
    const path = ring.map(([x, y]) => [x * 0.997, Math.min(y, H - 4), T + 3] as [number, number, number]);
    if (path.length > 2) parts.push(tube(path, hb.trim.kind === 'piping' ? 10 : 8, hb.trim.kind === 'piping'
      ? { color, finish: 'fabric', fabric: look.kind } : { color, finish: hb.trim.kind === 'metal' ? 'metal' : 'satin', ...(hb.trim.kind === 'wood' ? { fabric: 'wood' as const } : {}) }));
  }

  // ---- the base, from the headboard's face (or the wings') to the foot
  const zb = hb.outline === 'wrap' ? Math.max(T, 100) : T;
  const bx0 = wing ? px0 : -W / 2, bx1 = wing ? px1 : W / 2, bw = bx1 - bx0, br = clamp(base.corner_radius ?? 22, 0, wood ? 120 : 260);
  const zFoot = rc.footboard && rc.footboard.height > top + 40 ? D - (wood ? 30 : 60) : D;
  let deck = top - 20, mx0 = bx0 + 18, mx1 = bx1 - 18, mz1 = zFoot - 18;
  const y0 = legs.kind === 'plinth' ? 14 : legH;
  if (base.kind === 'rails_on_legs') {
    const rail = clamp(base.rail ?? 150, 40, 400), rt = clamp(base.rail_thickness ?? 50, 20, 150), ry0 = top - rail;
    const ring = (x0: number, z0: number, x1: number, z1: number, r: number) => rounded(rect(x0, z0, x1, z1), r);
    parts.push(extrude({ outer: ring(bx0, -(zFoot - zb) / 2, bx1, (zFoot - zb) / 2, 26), holes: [ring(bx0 + rt, -(zFoot - zb) / 2 + rt, bx1 - rt, (zFoot - zb) / 2 - rt, 8)] },
      [bw, rail, zFoot - zb], [(bx0 + bx1) / 2, ry0 + rail / 2, (zb + zFoot) / 2],
      wood ? { axis: 'y', bevel: 4, color: look.fabric, finish: 'satin', fabric: 'wood' } : { axis: 'y', bevel: Math.min(16, rail / 2 - 1), color: look.fabric, finish: 'fabric', fabric: look.kind }));
    parts.push(wood ? board(bx0 + rt, top - 40, zb, bw - 2 * rt, 18, zFoot - zb - rt, shade(look.fabric, 0.85)) : padded(bx0 + rt - 2, top - 40, zb, bw - 2 * rt + 4, 20, zFoot - zb - rt + 2, look, { r: 4, crown: 0, color: shade(look.fabric, 0.7) }));
    mx0 = bx0 + rt + 3; mx1 = bx1 - rt - 3; mz1 = zFoot - rt - 3; deck = top - 20;
    if (legs.kind === 'none' || legs.kind === 'plinth') notes.push('Rails on legs needs legs: drawn on round metal legs.');
    const lk: LegKind = legs.kind === 'none' || legs.kind === 'plinth' ? 'round_metal' : legs.kind, lh = legs.kind === 'none' || legs.kind === 'plinth' ? ry0 : Math.min(legH, ry0);
    parts.push(...legParts(lk, [[bx0 + 80, zb + 110], [bx1 - 80, zb + 110], [bx0 + 80, zFoot - 110], [bx1 - 80, zFoot - 110]], ry0, lh, lookLeg));
  } else {
    // a box: storage, drawers or a platform, on a plinth set back under it, on legs, or on the floor
    if (legs.kind === 'plinth') parts.push(plinth(bx0, bx1, zb, zFoot, 14, 24));
    else if (legs.kind !== 'none') parts.push(...legParts(legs.kind, [[bx0 + 70, zb + 70], [bx1 - 70, zb + 70], [bx0 + 70, zFoot - 70], [bx1 - 70, zFoot - 70]], legH, legH, lookLeg));
    const boxTop = base.kind === 'platform' ? top - 30 : top;
    // upholstered, the radius rounds every edge: up to half the box's height, a soft bolster-like base
    parts.push(wood ? board(bx0, y0, zb, bw, boxTop - y0, zFoot - zb, look.fabric, { radius: Math.min(br, 8) }) : padded(bx0, y0, zb, bw, boxTop - y0, zFoot - zb, look, { r: Math.min(br, (boxTop - y0) / 2 - 2), crown: 2 }));
    if (base.kind === 'platform') {
      // a platform: the deck overhangs the box a little all round
      parts.push(wood ? board(bx0 - 20, boxTop, zb, bw + 40, 30, zFoot - zb + 20, shade(look.fabric, 1.05)) : padded(bx0 - 20, boxTop, zb, bw + 40, 30, zFoot - zb + 20, look, { r: 12, crown: 0 }));
      deck = top;
    }
    if (base.kind === 'drawers' || base.storage === 'drawers') {
      // two drawers each side, their fronts a hair proud, each with a slim pull
      const dz0 = zb + 120, dz1 = zFoot - 120, dw = (dz1 - dz0 - 20) / 2, dh = boxTop - y0 - 70;
      for (const sx of [-1, 1]) for (let i = 0; i < 2; i++) {
        const z = dz0 + i * (dw + 20), x = sx < 0 ? bx0 - 4 : bx1;
        parts.push(wood ? board(x, y0 + 35, z, 4, dh, dw, shade(look.fabric, 1.08)) : padded(x, y0 + 35, z, 4, dh, dw, look, { r: 2, crown: 0, color: shade(look.fabric, 0.92) }));
        parts.push(boxFrom(sx < 0 ? bx0 - 14 : bx1 + 4, y0 + 35 + dh * 0.62, z + dw / 2 - 80, 10, 14, 160, { color: '#2a2a2c', finish: 'metal' }));
      }
    }
  }
  if (base.foot_pattern && base.foot_pattern !== 'plain' && zFoot === D) {
    const fy1 = (base.kind === 'platform' ? top - 30 : top);
    parts.push(...pattern(base.foot_pattern, { x0: bx0 + 10, x1: bx1 - 10, y0: y0 + 4, clip: rect(bx0 + 10, y0 + 4, bx1 - 10, fy1 - 4), z0: D - 2, z1: D + 22 }, look, { wood, size: hb.pattern_size }));
  }
  // ---- a footboard standing above the deck
  if (zFoot < D && rc.footboard) {
    const fh = clamp(rc.footboard.height, top + 40, H), ft = D - zFoot;
    const fo = rect(bx0, 0, bx1, fh);
    parts.push(wood ? cut(fo, zFoot, D, look.fabric, { bevel: 3 }) : profiled(rounded(fo, [0, 0, 20, 20], 4), 'z', [zFoot, zFoot + ft * 0.45], look, 10, rc.footboard.pattern && rc.footboard.pattern !== 'plain' ? seamTone : undefined));
    if (rc.footboard.pattern && rc.footboard.pattern !== 'plain') parts.push(...pattern(rc.footboard.pattern, { x0: bx0 + 6, x1: bx1 - 6, y0: y0 + 10, clip: rect(bx0 + 6, y0 + 10, bx1 - 6, fh), z0: zFoot + ft * 0.45, z1: D }, look, { wood, size: hb.pattern_size, rows: 1 }));
    else if (!wood) parts.push(padded(bx0, 0, zFoot + ft * 0.4, bw, fh, ft * 0.6, look, { r: 18, crown: 3 }));
  }
  // ---- dressed as photographed (the mattress and bedding, sold separately)
  const c: BedCtx = { spec: {} as BedCtx['spec'], size: W - (wing ? 2 * wing.w : 0) >= 1750 ? 'king' : 'queen', w: W, d: D, h: H, look, dress };
  parts.push(...dressing(c, mx0, mx1, zb, mz1, deck));
  return { parts, notes };
}

/** legs under a frame at (x, z) points, their tops at `topY`, `h` long */
function legParts(kind: LegKind, at: P2[], topY: number, h: number, look: Look & { legSet?: boolean }): Part[] {
  return at.map(([x, z]) => {
    switch (kind) {
      case 'round_metal': return cylinder(30, h, [x, topY - h / 2, z], { top: 36, color: look.leg, finish: 'metal' });
      case 'square_metal': return boxFrom(x - 15, topY - h, z - 15, 30, h, 30, { color: look.leg, finish: 'metal' });
      case 'tapered_wood': return { ...taperedLeg(x, z, h, 50, 30, look), at: [x, topY - h / 2, z] as [number, number, number] };
      case 'turned_wood': return { ...turnedFoot(x, z, h, 60, look, 'cone'), at: [x, topY - h / 2, z] as [number, number, number] };   // a lathe is centred on its height
      case 'bun_feet': return { ...turnedFoot(x, z, h, Math.max(70, h * 1.6), look, 'bun'), at: [x, topY - h / 2, z] as [number, number, number] };
      case 'block_feet': return boxFrom(x - 55, topY - h, z - 30, 110, h, 60, { color: look.legSet ? look.leg : '#1f1c1a', finish: look.legSet ? look.legFinish : 'matte' });
      default: return boxFrom(x - 15, topY - h, z - 15, 30, h, 30, { color: look.leg, finish: 'metal' });
    }
  });
}

/** what a recipe draws, in a line */
export function describeRecipe(rc: BedRecipe): string {
  const hb = rc.headboard, words = (s2: string) => s2.replace(/_/g, ' ');
  return [`${rc.material === 'wood' ? 'Wooden' : 'Upholstered'} bed`, `${hb.outline === 'profile' ? 'shaped' : words(hb.outline)} headboard`, hb.pattern !== 'plain' ? `in ${words(hb.pattern)}` : 'plain',
    hb.wings ? 'with wings' : '', hb.trim ? `${hb.trim.kind} trim` : '', `on a ${words(rc.base?.kind ?? 'storage_box')}`,
    rc.base?.storage && rc.base.storage !== 'none' ? `(${rc.base.storage} storage)` : '', rc.footboard ? `footboard ${rc.footboard.height} mm` : '',
    rc.legs && rc.legs.kind !== 'plinth' && rc.legs.kind !== 'none' ? `${words(rc.legs.kind)} legs` : ''].filter(Boolean).join(', ');
}

const DEFAULT: BedRecipe = {
  material: 'upholstered', fabric_kind: 'velvet', size: { w: 1700, d: 2150 }, bed_height: 350,
  headboard: { height: 1100, outline: 'rect', pattern: 'vertical_channels' }, base: { kind: 'storage_box', storage: 'hydraulic' }, legs: { kind: 'plinth' },
  finishes: [{ id: 'f1', name: 'Taupe', hex: '#8a7a6a' }],
};

export const bedRecipe: GeneratorDef = {
  key: BED_RECIPE_KEY,
  label: 'Bed from a recipe',
  kinds: ['fixed'],
  description: "A bed of any design, described as a recipe the Create chat fills in from the store's page and photos: the headboard's outline (straight, rounded, arch, wingback, framed, wrap, or a shaped top drawn through heights: a wave, a cloud) and its face (channels, scalloped channels, a shell, blocks, square or diamond button tufting, a sunburst, a row of buttons, slats, carved diamonds, herringbone, shelves, cane), trim; the base (a storage box, drawers, rails on legs, a platform), a footboard, the legs; upholstered in a fabric or made in wood; every fabric or finish it is sold in. Built to the stated size, shown dressed (mattress and bedding, sold separately).",
  params: [
    choice('finish', 'Fabric or finish', 'f1', [['f1', 'As in the photo']]),
    flag('dressing', 'Mattress and bedding (styling, not sold with the bed)', true),
  ],
  slots: [],
  usesStatedDims: true,
  defaultDims: { w: 1700, d: 2150, h: 1100 },
  mountFor: () => 'floor',
  build({ dims, params, spec }) {
    const rc = (spec && typeof spec === 'object' && 'headboard' in (spec as object) ? spec : DEFAULT) as BedRecipe;
    const W = clamp(dims.w ?? rc.size?.w ?? 1700, 900, 2600), D = clamp(dims.d ?? rc.size?.d ?? 2150, 1700, 2700), H = clamp(dims.h ?? rc.headboard.height ?? 1100, 400, 2000);
    const fin = (rc.finishes ?? []).find((f) => f.id === s(params.finish, '')) ?? rc.finishes?.[0] ?? DEFAULT.finishes![0];
    const wood = rc.material === 'wood';
    const hex = HEX.test(fin.hex) ? fin.hex : '#8a7a6a';
    const look: Look = { fabric: hex, kind: wood ? 'wood' : fin.kind ?? rc.fabric_kind ?? 'velvet', leg: '#1e1e20', legFinish: 'metal' };
    const { parts, notes } = buildBed(rc, W, D, H, look, b(params.dressing, true));
    return {
      parts, bounds: measure(parts), metrics: { units: 1 },
      notes: [`${describeRecipe(rc)}; in ${fin.name}.`, ...notes, 'Mattress and bedding are drawn for styling; the bed is sold without them.', 'Bought, not manufactured: no cut list.'],
    };
  },
};
