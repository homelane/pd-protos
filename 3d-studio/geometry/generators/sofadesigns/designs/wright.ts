/**
 * Wright by HomesToLife (HomeLane Store HLS-FUR-0101-000226), in half leather. The store's photos are room shots from
 * the front, the camera about 0.9 m up: the 3 seater (Brandy) and the 2 seater (Brandy); the sofa-cum-bed photos
 * (Brandy, Camel) show the same arm from three-quarter, its top front corner rounded over. They show:
 * - slim panel arms, about 8 cm, the full depth, level at about 60 cm, rounded over on top and at the front top
 *   corner, a seam down the front face a little in from the outer edge that runs on over the top
 * - two loose back cushions on both sizes, tall, soft and full across their width, pinched toward their seams, leaning
 *   back a little against a frame, a seam round their front face; on the 3 seater's wide cushions a seam down the
 *   middle where two hides meet
 * - two thick seat cushions on both sizes with a deep rounded (bullnose) front: a short upright front to a seam at
 *   about 30 cm, then rounding up and back to the seat height, crowned across their width; on a leather base band
 *   about 8 cm tall
 * - thin dark metal legs under the arms, angled out to the side and down to small feet, about 13.5 cm
 * Measured off the 3 seater (5.28 mm a pixel at the front) and checked on the 2 seater (3.91 mm): legs 135, base band to
 * 224, seat front seam 304, arm top 600 (its front corner rounded over 45), arm 80 wide, the legs' feet 40 in from the
 * arm's face and their tops 90 in. The room photos cannot show the back's depth or lean: drawn as a sofa of this kind
 * is built, inside the stated depth.
 */
import type { Part } from '../../../ir.js';
import { block, piping, profiled, rounded, shade, split, type Look } from '../../hlsofa/kit.js';
import type { DesignInput, SofaDesign } from '../types.js';

type P2 = [number, number];
type P3 = [number, number, number];

/** a welt's centre line with each long run broken into steps that grow from both ends, so the tube smoothed through
 *  its points never overshoots a tight corner next to a long straight */
function graded(pts: P3[]): P3[] {
  const L = (a: P3, b: P3) => Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]), out: P3[] = [pts[0]];
  for (let i = 0; i + 1 < pts.length; i++) {
    const a = pts[i], b = pts[i + 1], len = L(a, b);
    const la = i > 0 ? L(pts[i - 1], a) : len, lb = i + 2 < pts.length ? L(b, pts[i + 2]) : len, ts: number[] = [];
    for (let d = Math.max(4, la) * 3; d < len * 0.4; d *= 3) ts.push(d / len);
    for (let d = Math.max(4, lb) * 3; d < len * 0.4; d *= 3) ts.push(1 - d / len);
    for (const t of ts.sort((x, y) => x - y)) out.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]);
    out.push(b);
  }
  return out;
}

/** where a point (z, y) of a side profile lies, at x, on a cushion cut to that profile from x a to b, rounded over `bev`
 *  at its ends and crowned `crown` (the kit's soft crown): the profile is its fullest at the middle of the width and is
 *  drawn in toward its box's middle at both ends, by 1 - t^2 between the end roundings (as mesh.ts builds it) */
function crownedAt(outline: P2[], a: number, b: number, bev: number, crown: number) {
  const zs = outline.map((q) => q[0]), ys = outline.map((q) => q[1]);
  const z0 = Math.min(...zs), z1 = Math.max(...zs), y0 = Math.min(...ys), y1 = Math.max(...ys), cz = (z0 + z1) / 2, cy = (y0 + y1) / 2;
  let area = 0, per = 0;
  outline.forEach((p, i) => { const q = outline[(i + 1) % outline.length]; area += p[0] * q[1] - q[0] * p[1]; per += Math.hypot(q[0] - p[0], q[1] - p[1]); });
  const cw = Math.min(crown, (Math.abs(area / 2) / per) * 0.3), sz = (z1 - z0 - 2 * cw) / (z1 - z0), sy = (y1 - y0 - 2 * cw) / (y1 - y0);
  const half = (b - a) / 2, L = half - Math.min(bev, half - 1), mid = (a + b) / 2;
  return (z: number, y: number, x: number): P2 => {
    const t = Math.max(-1, Math.min(1, (x - mid) / L)), g = 1 - t * t, zi = cz + (z - cz) * sz, yi = cy + (y - cy) * sy;
    return [zi + (z - zi) * g, yi + (y - yi) * g];
  };
}

/** a seam round the front of a cushion cut to a side profile and crowned: along one side, round its rounded vertical
 *  edge (radius r, the cushion's end rounding), across the front following the crown (the profile point (z, y) at the
 *  fullest), round the other edge and back along the other side */
function crownedSeam(at: (z: number, y: number, x: number) => P2, a: number, b: number, z: number, y: number, r: number, back: number, look: Look, dia: number, color: string): Part {
  const [ze, ye] = at(z, y, a), pts: P3[] = [[a, ye, ze - back]];
  for (let k = 0; k <= 4; k++) { const t = ((180 - (k / 4) * 90) * Math.PI) / 180; pts.push([a + r + r * Math.cos(t), ye, ze - r + r * Math.sin(t)]); }
  for (let k = 1; k < 12; k++) { const x = a + r + (k / 12) * (b - a - 2 * r), [zz, yy] = at(z, y, x); pts.push([x, yy, zz]); }
  for (let k = 0; k <= 4; k++) { const t = ((90 - (k / 4) * 90) * Math.PI) / 180; pts.push([b - r + r * Math.cos(t), ye, ze - r + r * Math.sin(t)]); }
  pts.push([b, ye, ze - back]);
  return piping(pts, look, dia, color);
}

/** a loose back cushion cut to a side profile and leaned back: an upright rounded block `t` thick and `h` tall whose
 *  front swells `bulge` in the middle, turned `lean` degrees back about its bottom back corner (at depth zb) and set so
 *  its top is at `top`; its side edges rounded over `bev`, and crowned `crown` across its width (full in the middle,
 *  pinched toward its seams at both ends, as filled leather is). With it, the seam round its front face (up one side,
 *  across the top front edge following the crown, down the other; the bottom is hidden in the seat) and, when `mid`,
 *  one down the middle where two hides meet. */
function backCushion(a: number, b: number, zb: number, top: number, t: number, h: number, lean: number, bulge: number, crown: number, look: Look, mid: boolean): Part[] {
  const R = 58, bev = 40, th = (lean * Math.PI) / 180, n = 8;
  // the upright profile (u forward from the back face, v up from the bottom), its front swelling
  const front = (v: number) => t + bulge * (1 - ((2 * v) / h - 1) ** 2);
  const up: P2[] = [[0, 0], [t, 0]];
  for (let i = 1; i < n; i++) up.push([front((i / n) * h), (i / n) * h]);
  up.push([t, h], [0, h]);
  for (let i = n - 1; i >= 1; i--) up.push([-0.4 * bulge * (1 - ((2 * i) / n - 1) ** 2), (i / n) * h]);
  const turn = ([u, v]: P2): P2 => [zb + u * Math.cos(th) - v * Math.sin(th), u * Math.sin(th) + v * Math.cos(th)];
  const radii = up.map((_, i) => (i === 0 || i === 1 || i === n + 1 || i === n + 2 ? R : 0));
  const outline = rounded(up.map(turn), radii), lift = top - Math.max(...outline.map((q) => q[1]));
  const at = (q: P2): P2 => { const [z, y] = turn(q); return [z, y + lift]; };
  const placed = outline.map(([z, y]) => [z, y + lift] as P2), full = crownedAt(placed, a, b, bev, crown);
  const parts: Part[] = [profiled(placed, 'x', [a, b], look, bev, undefined, { crown })];
  // the seam: on the face, where its rounded side edges and top edge turn (0.29 of the rounding in from each)
  const k = 0.29 * bev, kr = 0.29 * R, xs = [a + k, b - k];
  const side = (x: number, down: boolean) => {
    const pts: P3[] = [];
    // at the ends the face is drawn in to the seam
    for (let i = 0; i <= n; i++) { const v = h * 0.14 + (i / n) * (h - R - h * 0.14); const [z, y] = full(...at([front(v) - k + 1, v]), x); pts.push([x, y, z]); }
    const [z, y] = full(...at([t - kr, h - kr]), x);
    pts.push([x + (x < (a + b) / 2 ? k : -k) * 0.6, y, z]);
    return down ? pts.reverse() : pts;
  };
  const [tz, ty] = at([t - kr, h - kr]), across: P3[] = [];
  for (let i = 0; i <= 12; i++) { const x = a + bev + (i / 12) * (b - a - 2 * bev), [z, y] = full(tz, ty, x); across.push([x, y, z]); }
  const ring: P3[] = [...side(xs[0], false), ...across, ...side(xs[1], true)];
  parts.push(piping(graded(ring), look, 5, shade(look.fabric, 0.8)));
  if (mid) {
    const line: P3[] = [];
    for (let i = 0; i <= 10; i++) { const v = h * 0.14 + (i / 10) * (h - R - h * 0.14); const [z, y] = at([front(v) + 0.8, v]); line.push([(a + b) / 2, y, z]); }
    const [mz, my] = at([t - kr + 1, h - kr + 1]);
    line.push([(a + b) / 2, my, mz]);
    parts.push(piping(line, look, 4, shade(look.fabric, 0.84)));
  }
  return parts;
}

/** a slim dark metal leg: a flat bar from under the frame, angled out to the side, then nearly plumb to a small foot
 *  (front view), 36 deep; `out` is the direction to the outside (x) */
function bladeLeg(xTop: number, z: number, h: number, out: 1 | -1, look: Look): Part {
  const bar = 16, kink = 0.32 * h, dx = (u: number) => xTop + out * u;
  const front: P2[] = [[dx(-bar / 2 + 48), 0], [dx(bar / 2 + 46), 0], [dx(bar / 2 + 40), kink], [dx(bar / 2), h], [dx(-bar / 2), h], [dx(-bar / 2 + 38), kink]];
  const ring = out > 0 ? front : front.slice().reverse();
  return { ...profiled(rounded(ring, [2, 2, 6, 2, 2, 6]), 'z', [z - 18, z + 18], look, 3), color: look.leg, finish: look.legFinish, fabric: undefined };
}

function wrightPiece({ size, look }: DesignInput): Part[] {
  const { w: W, d: D, h: H } = size, parts: Part[] = [];
  // measured off the photos (see the header)
  const legH = 135, bandTop = 224, armW = 80, armTop = 600, armR = 45, seam = 304, seatTop = 460;
  const seatZ = 330, F = D - 8, xi = W / 2 - armW;
  // ---- slim panel arms the full depth, cut to a side profile (the top front corner rounded over), their edges rounded
  const armSide = rounded([[0, legH], [D, legH], [D, armTop - armR], [D - 4, armTop], [0, armTop]], [8, 8, 0, armR, 16]);
  for (const side of [-1, 1] as const) {
    const xo = side * (W / 2), [a, b] = [xo, xo - side * armW].sort((p, q) => p - q);
    parts.push(profiled(armSide, 'x', [a, b], look, 26));
    // the seam down the front face a little in from the outer edge, round the top front corner and back along the top
    const sx = xo - side * 17, line: P3[] = [[sx, legH + 12, D - 2.5]];
    for (let k = 0; k <= 6; k++) { const t = (k / 6) * (Math.PI / 2); line.push([sx, armTop - armR + (armR - 2.5) * Math.sin(t), D - armR + (armR - 2.5) * Math.cos(t)]); }
    line.push([sx, armTop - 2.5, 24]);
    parts.push(piping(line, look, 5, shade(look.fabric, 0.8)));
  }
  // ---- the back frame the cushions lean on, between the arms
  parts.push(profiled(rounded([[0, legH], [170, legH], [170, 700], [130, 790], [0, 790]], [8, 8, 30, 30, 10]), 'x', [-xi - 2, xi + 2], look, 24));
  // ---- the base band under the seats, a little behind the seat cushions' fronts
  parts.push(block(-xi, legH, 160, 2 * xi, bandTop - legH + 6, D - 20 - 160, look, { r: 14, crown: 2 }));
  // ---- two thick seat cushions with a bullnose front: upright to the seam at 30 cm, then rounding up and back to the seat
  const seatSide = rounded([[seatZ, bandTop - 10], [F - 4, bandTop - 10], [F, 262], [F + 1, seam], [F - 6, 345], [F - 30, 400], [F - 76, 440], [F - 140, seatTop - 6],
    [F - 300, seatTop], [F - 480, seatTop - 7], [seatZ + 20, seatTop - 18], [seatZ, seatTop - 38]], [10, 8, 0, 6, 0, 0, 0, 0, 0, 0, 20, 10]);
  for (const [a, b] of split(-xi + 2, xi - 2, 2, 8)) {
    // crowned across its width on top and on its bullnose, tucking in toward its seams (its foot set into the band so
    // the crown's lift at its ends meets the band's top)
    parts.push(profiled(seatSide, 'x', [a, b], look, 40, undefined, { crown: 16 }));
    parts.push(crownedSeam(crownedAt(seatSide, a, b, 40, 16), a, b, F + 0.5, seam + 2, 40, 180, look, 5, shade(look.fabric, 0.76)));
  }
  // ---- two loose back cushions leaning back on the frame, soft and full, a seam round the front; the 3 seater's split
  // down the middle
  for (const [a, b] of split(-xi + 4, xi - 4, 2, 8)) parts.push(...backCushion(a, b, 175, H, 190, 520, 10, 22, 18, look, b - a > 750));
  // ---- thin dark metal legs under the arms, angled out to the side
  for (const side of [-1, 1] as const) for (const z of [D - 70, 70]) parts.push(bladeLeg(side * (W / 2 - 90), z, legH, side, look));
  return parts;
}

export const wright: SofaDesign = {
  spec: {
    id: 'wright', name: 'Wright', maker: 'HomesToLife', families: ['HLS-FUR-0101-000226'],
    legs: { leg: '#2a2a2c', legFinish: 'metal' }, seat_h: 460,
    sizes: { '2s': { w: 1448, d: 965, h: 864 }, '3s': { w: 2032, d: 965, h: 864 } },
    source: 'store page: 80 x 38 x 34 in (202 x 97 x 86 cm) for the 3 seater, seat 46 cm, the 2 seater 1448 wide at the same depth and height; measured off the front photos: arms 80 wide and 60 high, legs 135, base band to 224, seat front seam at 304; the back\'s depth and lean drawn to the stated depth',
    fallback: { hex: '#9a5428', kind: 'leather' },
  },
  build: wrightPiece,
};
