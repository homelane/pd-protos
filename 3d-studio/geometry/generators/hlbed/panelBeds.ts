// The Savannah range's panel headboards: upright headboards on a plain upholstered hydraulic storage box, 1560 or
// 1865 wide and 2065 long, the headboard 810 to 1210 high as sold: the vertical channel bed, and three wingbacks
// (Bruno, Gemma, Stella) that share one frame and differ in how the panel is stitched. Each is drawn to its store photos.
import { lathe, type Part } from '../../ir.js';
import { profiled, rounded, shade, split, type Look } from '../hlsofa/kit.js';
import { dressing, padded, plinth, type BedCtx, type BedDesignFn } from './kit.js';

type P2 = [number, number];

/** the storage box every panel bed stands on: 350 high, square and plain, a dark plinth set back under it */
export function storageBox(x0: number, x1: number, z0: number, z1: number, h: number, look: Parameters<typeof padded>[6]): Part[] {
  return [plinth(x0, x1, z0, z1, 14, 24), padded(x0, 14, z0, x1 - x0, h - 14, z1 - z0, look, { r: 22, crown: 2 })];
}

/** Vertical Channel: a flat headboard the full width, in tall vertical channels about 150 wide, on the storage box */
const channel: BedDesignFn = (c) => {
  const { w: W, d: D, h: H, look } = c, back = 30, deep = 60, hb = back + deep, base = c.spec.bed_h ?? 350;
  const n = Math.max(6, Math.round((W - 40) / 150));
  return [
    padded(-W / 2, 0, 0, W, H, back, look, { r: 12, crown: 0 }),
    // the channels stand on the backing from just under the box top to the headboard's top, seamed apart
    ...split(-W / 2 + 6, W / 2 - 6, n, 5).map(([a, b]) => padded(a, base - 60, back, b - a, H - (base - 60), deep, look, { r: 26, crown: 9 })),
    ...storageBox(-W / 2, W / 2, hb, D, base, look),
    ...dressing(c, -W / 2 + 18, W / 2 - 18, hb, D - 18, base - 20),
  ];
};

// ---------------------------------------------------------------- the wingback frame (Bruno, Gemma, Stella)

// Read off the three-quarter studio shots and the lifestyle photos, which show the 1865 bed with the 1200 headboard
// (the headboard stands about 2.4 times the box's height above it); estimates: the wings are slim upholstered posts
// about 60 across, floor to top, a touch taller than the panel, their edges and tops rounded over; they stand outside
// the box (its sides meet their inner faces), so the headboard is the bed's full width and the box 120 narrower, and
// they come forward about 115 from the wall, some 35 proud of the padded panel, wrapping the head of the box.
const WING = 60, WING_D = 115, BACK = 30, FACE = 80, DROP = 8;

interface Frame { parts: Part[]; x0: number; x1: number; top: number; base: number }

/** the wings, the board the panel's padding is laid on (a darker tone where it shows in the seams), the storage box
 *  between the wings, and the mattress and bedding; the panel's padding goes from x0 to x1, up to `top` */
function wingback(c: BedCtx, board: number): Frame {
  const { w: W, d: D, h: H, look } = c, base = c.spec.bed_h ?? 350, x0 = -W / 2 + WING, x1 = W / 2 - WING;
  return {
    parts: [
      ...[-1, 1].map((sd) => padded(sd < 0 ? -W / 2 : x1, 0, 0, WING, H, WING_D, look, { r: 14 })),
      padded(x0 - 2, 0, 0, x1 - x0 + 4, H - DROP - 6, BACK, look, { r: 6, color: shade(look.fabric, board) }),
      ...storageBox(x0, x1, FACE, D, base, look),
      ...dressing(c, x0 + 18, x1 - 18, FACE, D - 18, base - 20),
    ],
    x0: x0 + 3, x1: x1 - 3, top: H - DROP, base,
  };
}

/** rows of a panel from its top down, `pitch` high and seamed `gap` apart; the bottom row takes up what is left (it
 *  runs down behind the box), or is dropped into the row above it when less than half a row is left */
function rowsDown(top: number, bottom: number, pitch: number, gap: number): P2[] {
  const edges = [top];
  while (edges[edges.length - 1] - pitch > bottom + pitch / 2) edges.push(edges[edges.length - 1] - pitch);
  edges.push(bottom);
  return edges.slice(0, -1).map((hi, i) => [edges[i + 1] + (i < edges.length - 2 ? gap / 2 : 0), hi - (i ? gap / 2 : 0)] as P2);
}

/** a convex outline cut to a rectangle (Sutherland-Hodgman), with repeated and in-line points taken out */
function clipRect(poly: P2[], xa: number, xb: number, ya: number, yb: number): P2[] {
  let out = poly;
  for (const f of [(p: P2) => p[0] - xa, (p: P2) => xb - p[0], (p: P2) => p[1] - ya, (p: P2) => yb - p[1]]) {
    const src = out; out = [];
    for (let i = 0; i < src.length; i++) {
      const p = src[i], q = src[(i + 1) % src.length], fp = f(p), fq = f(q);
      if (fp >= 0) out.push(p);
      if ((fp >= 0) !== (fq >= 0)) { const t = fp / (fp - fq); out.push([p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t]); }
    }
  }
  const tidy: P2[] = [];
  for (const p of out) if (!tidy.length || Math.hypot(p[0] - tidy[tidy.length - 1][0], p[1] - tidy[tidy.length - 1][1]) > 1) tidy.push(p);
  if (tidy.length > 1 && Math.hypot(tidy[0][0] - tidy[tidy.length - 1][0], tidy[0][1] - tidy[tidy.length - 1][1]) <= 1) tidy.pop();
  return tidy.filter((q, i) => {
    const p = tidy[(i - 1 + tidy.length) % tidy.length], s = tidy[(i + 1) % tidy.length];
    return Math.abs((q[0] - p[0]) * (s[1] - p[1]) - (q[1] - p[1]) * (s[0] - p[0])) > 1;
  });
}

/** a convex outline moved `g` in along every side, and the radius of the circle it holds (after the move, 2 area / perimeter) */
function shrink(poly: P2[], g: number): { pts: P2[]; inr: number } {
  const n = poly.length, cx = poly.reduce((a, p) => a + p[0], 0) / n, cy = poly.reduce((a, p) => a + p[1], 0) / n;
  const lines = poly.map((p, i) => {
    const q = poly[(i + 1) % n], L = Math.hypot(q[0] - p[0], q[1] - p[1]), nx = -(q[1] - p[1]) / L, ny = (q[0] - p[0]) / L;
    const s = (cx - p[0]) * nx + (cy - p[1]) * ny > 0 ? 1 : -1;   // the normal pointing in
    return { px: p[0] + s * nx * g, py: p[1] + s * ny * g, dx: (q[0] - p[0]) / L, dy: (q[1] - p[1]) / L };
  });
  const pts = lines.map((b, i) => {
    const a = lines[(i - 1 + n) % n], det = a.dx * -b.dy + b.dx * a.dy;
    const t = Math.abs(det) < 1e-9 ? 0 : ((b.px - a.px) * -b.dy + b.dx * (b.py - a.py)) / det;
    return [a.px + a.dx * t, a.py + a.dy * t] as P2;
  });
  const area = Math.abs(pts.reduce((a, p, i) => a + p[0] * pts[(i + 1) % n][1] - pts[(i + 1) % n][0] * p[1], 0)) / 2;
  const perim = pts.reduce((a, p, i) => a + Math.hypot(pts[(i + 1) % n][0] - p[0], pts[(i + 1) % n][1] - p[1]), 0);
  return { pts, inr: (2 * area) / perim };
}

/** a padded tile of the panel: an outline in (x, y), corners rounded, its front rounded over `bevel`; a deep tile (from
 *  z0 inside the board) can be rounded over further, so it reads as stuffed rather than flat */
function tile(pts: P2[], look: Look, bevel: number, corner: number, z0 = BACK): Part {
  return profiled(rounded(pts, corner, 2), 'z', [z0, FACE], look, bevel);
}

/** a covered button: a low dome facing the room, its foot sunk at depth z */
function button(x: number, y: number, z: number, look: Look, dia = 24): Part {
  const r = dia / 2, h = r * 0.8;
  const p = lathe([[r, 0], [r * 0.82, h * 0.6], [0, h]], [0, 0, 0], { color: shade(look.fabric, 0.58), finish: 'fabric', fabric: look.kind });
  return { ...p, at: [x, y, z + h / 2], rot: [90, 0, 0] };
}

/**
 * Bruno ("Square Design"). The studio shot and the lifestyle photo show a wingback headboard whose panel is a grid of
 * separately padded blocks, nine across on the bed as photographed (about 195 wide each, a little taller than wide),
 * square edged with rounded corners, set apart by deep dark seams; the top row meets the top edge.
 */
const bruno: BedDesignFn = (c) => {
  const f = wingback(c, 0.62), gap = 9;
  const n = 2 * Math.round(((f.x1 - f.x0) / 195 - 1) / 2) + 1;   // odd, so a block sits on the centre line as photographed
  const cols = split(f.x0, f.x1, n, gap), cw = cols[0][1] - cols[0][0];
  const rows = rowsDown(f.top, f.base - 50, cw * 1.1 + gap, gap);
  return [...f.parts, ...cols.flatMap(([a, b]) => rows.map(([lo, hi]) => tile([[a, lo], [b, lo], [b, hi], [a, hi]], c.look, 16, 9)))];
};

/**
 * Gemma ("Square Button Tufted"). The photos show the same wingback frame with the panel stitched in squares, eight
 * across as photographed (about 218), softer and fuller than Bruno's blocks, on fine seams, a covered button where
 * the seams cross; the vertical seams run up to the top edge, with no button there.
 */
const gemma: BedDesignFn = (c) => {
  const f = wingback(c, 0.85), gap = 1;
  const n = Math.max(4, Math.round((f.x1 - f.x0) / 218));
  const cols = split(f.x0, f.x1, n, gap), cw = cols[0][1] - cols[0][0];
  const rows = rowsDown(f.top, f.base - 50, cw + gap, gap);
  const seamsX = cols.slice(1).map(([a]) => a - gap / 2), seamsY = rows.slice(0, -1).map(([lo]) => lo - gap / 2).filter((y) => y > f.base + 20);
  return [
    ...f.parts,
    ...cols.flatMap(([a, b]) => rows.map(([lo, hi]) => tile([[a, lo], [b, lo], [b, hi], [a, hi]], c.look, 26, 30, 1))),
    ...seamsX.flatMap((x) => seamsY.map((y) => button(x, y, FACE - 19, c.look, 30))),
  ];
};

/**
 * Stella ("Diamond Design"). The photos show the same wingback frame with the panel diamond tufted: six diamonds across
 * as photographed (about 290 wide, a little less tall), each puffed between pleats, a covered button where four meet;
 * the top row of buttons sits about 175 under the top edge, with pleats straight up from them to the edge; at the
 * sides the diamonds are cut in half, with a pleat straight out from each outer button to the side.
 */
const stella: BedDesignFn = (c) => {
  const f = wingback(c, 0.66), look = c.look;
  const span = f.x1 - f.x0, n = Math.max(3, Math.round(span / 290)), P = span / n, R = (0.95 * P) / 2;
  const y0 = f.top - 1.28 * R, yb = f.base - 40, edge = (x: number) => x < f.x0 + 1 || x > f.x1 - 1;
  const shapes: P2[][] = [], studs: P2[] = [];
  // the band along the top: from each pleat to the next, down to a point at the second row's button (at the sides,
  // down to the pleat that runs out from that button)
  for (let k = 0; k < n; k++) {
    const a = f.x0 + k * P, b = a + P;
    shapes.push([[a, f.top], [a, k === 0 ? y0 - R : y0], [a + P / 2, y0 - R], [b, k === n - 1 ? y0 - R : y0], [b, f.top]]);
  }
  // the diamonds, each hanging from a button; rows alternate half a step. Where one would hang from the side (no
  // button there) it is a half diamond, split across by the pleats out from the outer buttons
  for (let j = 0; y0 - j * R > f.base; j++) {
    const off = j % 2 ? 0.5 : 0, y = y0 - j * R;
    for (let k = 0; (k + off) * P <= span + 1; k++) {
      const x = f.x0 + (k + off) * P, l: P2 = [x - P / 2, y - R], r: P2 = [x + P / 2, y - R];
      if (!edge(x)) shapes.push([[x, y], l, [x, y - 2 * R], r]);
      else { if (j) shapes.push([[x, y], r, l]); shapes.push([l, r, [x, y - 2 * R]]); }
      if (!edge(x) && y > f.base + 10) studs.push([x, y]);
    }
  }
  const tiles = shapes.flatMap((s) => {
    const cut = clipRect(s, f.x0, f.x1, yb, f.top);
    if (cut.length < 3 || Math.max(...cut.map((p) => p[1])) < f.base) return [];
    const { pts, inr } = shrink(cut, 1.5);
    return inr < 16 ? [] : [tile(pts, look, Math.min(38, 0.5 * inr), Math.min(28, 0.3 * inr), 1)];
  });
  return [...f.parts, ...tiles, ...studs.map(([x, y]) => button(x, y, FACE - 15, look, 30))];
};

export const PANEL_BEDS: Record<string, BedDesignFn> = { channel, bruno, gemma, stella };
