// Outlines for boards cut to a shape: arch tops, openings through a board, and jaali patterns. Pure maths in mm,
// centred on the board (u across, v up), so the 3D view, the GLB and the drawings all cut the same shape.
// Outer outlines run anticlockwise and holes clockwise, which every renderer here expects.

import type { Profile } from './ir.js';

export type Pt = [number, number];
export type ArchStyle = 'flat' | 'round' | 'segmental' | 'pointed' | 'scalloped';
export type OutlineStyle = ArchStyle | 'rect' | 'rounded' | 'circle';
export type JaaliMotif = 'circles' | 'diamond' | 'quatrefoil' | 'lattice' | 'slots' | 'sun';

export const OUTLINE_STYLES: OutlineStyle[] = ['rect', 'rounded', 'circle', 'flat', 'round', 'segmental', 'pointed', 'scalloped'];
export const JAALI_MOTIFS: JaaliMotif[] = ['circles', 'diamond', 'quatrefoil', 'lattice', 'slots', 'sun'];

/** Holes in one board at most: a jaali finer than this is drawn coarser, to keep the model light for SpaceCraft. */
export const MAX_HOLES = 140;

export interface OutlineOpts {
  /** arch styles: how far the arch rises above its springing, mm (default: half the width, less for segmental) */
  rise?: number;
  /** scalloped: how many lobes (default 5) */
  lobes?: number;
  /** rounded: corner radius, mm */
  radius?: number;
}

export function signedArea(p: Pt[]): number {
  let a = 0;
  for (let i = 0; i < p.length; i++) { const [x1, y1] = p[i], [x2, y2] = p[(i + 1) % p.length]; a += x1 * y2 - x2 * y1; }
  return a / 2;
}
const ccw = (p: Pt[]) => (signedArea(p) < 0 ? [...p].reverse() : p);
const cw = (p: Pt[]) => (signedArea(p) > 0 ? [...p].reverse() : p);

function dedupe(p: Pt[]): Pt[] {
  const out: Pt[] = [];
  for (const q of p) {
    const last = out[out.length - 1];
    if (!last || Math.hypot(q[0] - last[0], q[1] - last[1]) > 0.05) out.push([Math.round(q[0] * 100) / 100, Math.round(q[1] * 100) / 100]);
  }
  if (out.length > 2 && Math.hypot(out[0][0] - out[out.length - 1][0], out[0][1] - out[out.length - 1][1]) <= 0.05) out.pop();
  return out;
}

/** The top of an arch over [-w/2, w/2], springing at y0 and rising `rise`: points from right to left. */
function archTop(w: number, y0: number, rise: number, style: ArchStyle, lobes: number): Pt[] {
  const c = w / 2;
  if (style === 'flat' || rise <= 0.5) return [[c, y0], [-c, y0]];
  const out: Pt[] = [];
  if (style === 'round' || style === 'scalloped') {
    const seg = style === 'scalloped' ? 16 * lobes : 32;
    for (let i = 0; i <= seg; i++) {
      const t = (i / seg) * Math.PI;
      // scalloped: cusps between the lobes point inward; the springings stay on the sides
      const k = style === 'scalloped' ? 1 - 0.16 * (1 - Math.abs(Math.sin(lobes * t))) * Math.sqrt(Math.sin(t)) : 1;
      out.push([c * k * Math.cos(t), y0 + rise * k * Math.sin(t)]);
    }
    return out;
  }
  if (style === 'segmental') {
    const r = Math.min(rise, c), R = (c * c + r * r) / (2 * r), cy = y0 + r - R, a0 = Math.atan2(y0 - cy, c);
    for (let i = 0; i <= 24; i++) { const a = a0 + (i / 24) * (Math.PI - 2 * a0); out.push([R * Math.cos(a), cy + R * Math.sin(a)]); }
    return out;
  }
  // pointed: two arcs meeting at the apex, each centred on the springing line
  const R = (c * c + rise * rise) / (2 * c), xc = c - R, top = Math.atan2(rise, -xc);
  const right: Pt[] = [];
  for (let i = 0; i <= 16; i++) { const a = (i / 16) * top; right.push([xc + R * Math.cos(a), y0 + R * Math.sin(a)]); }
  return [...right, ...right.slice(0, -1).reverse().map(([x, y]) => [-x, y] as Pt)];
}

/** An outline w x h centred on 0, anticlockwise. Arch styles have straight sides and the arch on top. */
export function outline(style: OutlineStyle, w: number, h: number, o: OutlineOpts = {}): Pt[] {
  const c = w / 2, t = h / 2;
  if (style === 'rect') return [[-c, -t], [c, -t], [c, t], [-c, t]];
  if (style === 'circle') {
    const seg = 40;
    return Array.from({ length: seg }, (_, i) => [c * Math.cos((i / seg) * 2 * Math.PI), t * Math.sin((i / seg) * 2 * Math.PI)] as Pt);
  }
  if (style === 'rounded') {
    const r = Math.max(0, Math.min(o.radius ?? Math.min(w, h) * 0.12, c, t));
    const pts: Pt[] = [];
    for (const [cx, cy, a0] of [[c - r, -t + r, -90], [c - r, t - r, 0], [-c + r, t - r, 90], [-c + r, -t + r, 180]] as const)
      for (let i = 0; i <= 6; i++) { const a = ((a0 + i * 15) * Math.PI) / 180; pts.push([cx + r * Math.cos(a), cy + r * Math.sin(a)]); }
    return ccw(dedupe(pts));
  }
  const rise = Math.max(0, Math.min(o.rise ?? (style === 'segmental' ? w * 0.18 : style === 'pointed' ? w * 0.7 : c), h * 0.95));
  const y0 = t - rise;
  return ccw(dedupe([[-c, -t], [c, -t], ...archTop(w, y0, rise, style, Math.max(2, Math.round(o.lobes ?? 5)))]));
}

const moved = (p: Pt[], dx: number, dy: number): Pt[] => p.map(([x, y]) => [x + dx, y + dy]);

/** Is a point inside the polygon? (even-odd) */
export function insidePoly([x, y]: Pt, poly: Pt[]): boolean {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, yi] = poly[i], [xj, yj] = poly[j];
    if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

function distToEdges([x, y]: Pt, poly: Pt[]): number {
  let d = Infinity;
  for (let i = 0; i < poly.length; i++) {
    const [x1, y1] = poly[i], [x2, y2] = poly[(i + 1) % poly.length];
    const dx = x2 - x1, dy = y2 - y1, L = dx * dx + dy * dy;
    const k = L ? Math.max(0, Math.min(1, ((x - x1) * dx + (y - y1) * dy) / L)) : 0;
    d = Math.min(d, Math.hypot(x - (x1 + k * dx), y - (y1 + k * dy)));
  }
  return d;
}

/** A hole fits when every point of it is inside the region and at least `m` from its edge. */
const fits = (hole: Pt[], region: Pt[], m: number) => hole.every((p) => insidePoly(p, region) && distToEdges(p, region) >= m);

const bbox = (p: Pt[]) => ({ x0: Math.min(...p.map((q) => q[0])), x1: Math.max(...p.map((q) => q[0])), y0: Math.min(...p.map((q) => q[1])), y1: Math.max(...p.map((q) => q[1])) });

function ring(cx: number, cy: number, r: (t: number) => number, seg: number): Pt[] {
  return Array.from({ length: seg }, (_, i) => { const t = (i / seg) * 2 * Math.PI; return [cx + r(t) * Math.cos(t), cy + r(t) * Math.sin(t)] as Pt; });
}

/** The vertical extent of the region at x (between its lowest and highest crossing). */
function spanAt(poly: Pt[], x: number): [number, number] | null {
  const ys: number[] = [];
  for (let i = 0; i < poly.length; i++) {
    const [x1, y1] = poly[i], [x2, y2] = poly[(i + 1) % poly.length];
    if ((x1 <= x && x < x2) || (x2 <= x && x < x1)) ys.push(y1 + ((x - x1) * (y2 - y1)) / (x2 - x1));
  }
  return ys.length >= 2 ? [Math.min(...ys), Math.max(...ys)] : null;
}

function motifHoles(region: Pt[], motif: JaaliMotif, s: number, m: number): Pt[][] {
  const b = bbox(region), out: Pt[][] = [];
  const W = b.x1 - b.x0, H = b.y1 - b.y0, mx = (b.x0 + b.x1) / 2, my = (b.y0 + b.y1) / 2;
  const grid = (pitchX: number, pitchY: number, stagger: boolean, make: (x: number, y: number) => Pt[]) => {
    const nx = Math.ceil(W / pitchX) + 2, ny = Math.ceil(H / pitchY) + 2;
    for (let j = -ny; j <= ny; j++) for (let i = -nx; i <= nx; i++) {
      const x = mx + i * pitchX + (stagger && j % 2 ? pitchX / 2 : 0), y = my + j * pitchY;
      if (x < b.x0 - s || x > b.x1 + s || y < b.y0 - s || y > b.y1 + s) continue;
      const h = make(x, y);
      if (fits(h, region, m)) out.push(h);
    }
  };
  switch (motif) {
    case 'circles': grid(s, s * 0.87, true, (x, y) => ring(x, y, () => s * 0.31, 12)); break;
    case 'diamond': grid(s, s / 2, true, (x, y) => [[x, y - s * 0.38], [x + s * 0.38, y], [x, y + s * 0.38], [x - s * 0.38, y]]); break;
    case 'quatrefoil': grid(s, s, false, (x, y) => ring(x, y, (t) => s * 0.42 * (0.62 + 0.38 * Math.abs(Math.cos(2 * t))), 20)); break;
    case 'lattice': grid(s, s, false, (x, y) => [[x - s * 0.36, y - s * 0.36], [x + s * 0.36, y - s * 0.36], [x + s * 0.36, y + s * 0.36], [x - s * 0.36, y + s * 0.36]]); break;
    case 'slots': {
      const n = Math.max(1, Math.floor((W - 2 * m) / s));
      for (let i = 0; i < n; i++) {
        const xc = mx + (i - (n - 1) / 2) * s, hw = s * 0.18;
        const a = spanAt(region, xc - hw), c = spanAt(region, xc + hw);
        if (!a || !c) continue;
        const y0 = Math.max(a[0], c[0]) + m * 1.5, y1 = Math.min(a[1], c[1]) - m * 1.5;
        if (y1 - y0 < s) continue;
        const h: Pt[] = [[xc - hw, y0], [xc + hw, y0], [xc + hw, y1], [xc - hw, y1]];
        if (fits(h, region, m * 0.5)) out.push(h);
      }
      break;
    }
    case 'sun': {
      const cx = mx, cy = my;
      const centre = ring(cx, cy, () => s * 0.4, 16);
      if (fits(centre, region, m)) out.push(centre);
      for (let k = 1; k * s * 0.9 < Math.max(W, H); k++) {
        const r = k * s * 0.9, n = Math.max(6, Math.round((2 * Math.PI * r) / s));
        for (let i = 0; i < n; i++) {
          const a = (i / n) * 2 * Math.PI + (k % 2 ? Math.PI / n : 0);
          const h = ring(cx + r * Math.cos(a), cy + r * Math.sin(a), () => s * 0.26, 10);
          if (fits(h, region, m)) out.push(h);
        }
      }
      break;
    }
  }
  return out;
}

/** Jaali holes inside a region (an outline, or an opening), `border` mm clear of its edge, about `cell` mm apart.
 *  A pattern that would need more than MAX_HOLES holes is drawn coarser. */
export function jaali(region: Pt[], motif: JaaliMotif, cell: number, border: number): Pt[][] {
  let s = Math.max(20, cell);
  for (let tries = 0; tries < 6; tries++) {
    const holes = motifHoles(region, motif, s, Math.max(4, border));
    if (holes.length <= MAX_HOLES) return holes.map(cw);
    s *= Math.sqrt(holes.length / MAX_HOLES) * 1.05;
  }
  return motifHoles(region, motif, s, Math.max(4, border)).slice(0, MAX_HOLES).map(cw);
}

export interface BoardCut {
  outline?: { style: OutlineStyle } & OutlineOpts;
  /** a cut-out through the board: `border` mm in from the sides and top, `bottom` mm up from the bottom */
  opening?: { style: OutlineStyle; border: number; bottom?: number } & OutlineOpts;
  /** a jaali cut through the board (or through the opening's panel, when there is no opening) */
  pattern?: { motif: JaaliMotif; cell: number; border?: number };
}

/** The profile of a board w x h (as seen across its axis): its outline, then an opening or a jaali. */
export function boardProfile(w: number, h: number, cut: BoardCut): Profile {
  const outer = outline(cut.outline?.style ?? 'rect', w, h, cut.outline ?? {});
  const holes: Pt[][] = [];
  if (cut.opening) {
    const o = cut.opening, bd = Math.max(5, o.border), bot = Math.max(5, o.bottom ?? o.border);
    const ow = w - 2 * bd, oh = h - bd - bot;
    if (ow > 10 && oh > 10) {
      const hole = moved(outline(o.style, ow, oh, o), 0, (bot - bd) / 2);
      if (fits(hole, outer, 3)) holes.push(cw(hole));
    }
  } else if (cut.pattern) {
    holes.push(...jaali(outer, cut.pattern.motif, cut.pattern.cell, cut.pattern.border ?? Math.max(15, cut.pattern.cell * 0.4)));
  }
  return { outer, ...(holes.length ? { holes } : {}) };
}
