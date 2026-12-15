// Eden by Duroflex (HomeLane Store HLS-FUR-0101-000156: the 2 and 3 seater with a lounger, the chaise on either side),
// modelled the way HomeLane's own sofas are (generators/hlsofa).
import { boxFrom, rotatePoint, tube, type Part } from '../../../ir.js';
import { block, piping, profiled, rounded, shade, split, type Look } from '../../hlsofa/kit.js';
import { extrudeY, slantLeg } from '../../hlsofa/newRange.js';
import type { DesignInput, SofaDesign } from '../types.js';

type P2 = [number, number];
type P3 = [number, number, number];

/**
 * Eden. The store's studio photos of one seat module (front, three-quarter, side and a dimension sheet: 105 x 92 x 95 cm,
 * seat 48 cm) and its room photos of the 2 and 3 seater with a lounger in Jade Green, Quartz Brown and Sapphire Blue
 * show a tailored velvet sofa: square box arms about 225 wide, flat on top with a welt round the top, their outer and
 * front faces stitched in a diamond quilt (diamonds about 80 across); a fixed seat cushion per seat, welted along its
 * top front edge, over a plain base panel set a little up from the arms; a fixed box back cushion per seat, welted round
 * its front and back, leaning back about 15 degrees on a plain back frame; a diamond quilted lumbar pillow leaning on
 * each back, welted round its face, the same in every photo and colour; dark metal legs, slim and tapered, each on a
 * small plate under a corner and splayed out toward it. The lounger: the chaise is one seat wide and runs out in front
 * of one end under one long flat cushion, welted along its open edges, flush with the arm on that side, which stays at
 * the back as on the sofa; it has its own back cushion and pillow.
 *
 * The store states no usable size ("67x89x37", no units). Measured off the photos: the module's dimension sheet gives
 * 1050 wide (two 225 arms and a 600 seat), 920 deep and 950 high, seat 480; arms 645 high, legs 122 under the arms, the
 * base panel from 140 to 280 (studio front and side, against the stated seat height); the back frame 150 deep at its
 * foot and 118 at its top, to 826; the back cushion 950 at its top, 160 thick there and 255 at the seat; the pillow
 * about 480 x 310 x 160 (studio front and side); the legs splayed about 36 out and 45 to 50 back or forward from their
 * tops (studio front and side); the seats in the room photos are each as wide as the module's seat and the arms as on
 * the module, so the 2 seater with lounger is 2250 and the 3 seater 2850 wide; the chaise runs about 760 in front of
 * the sofa (the room photos' perspective, against the seat's own depth), 1680 from the wall in all.
 */

const LEG_H = 122, ARM_W = 225, ARM_TOP = 645, BASE_BOT = 140, BASE_TOP = 280, D0 = 920;
const SEAT_Z = 395, FRAME_TOP = 826;

/** the back cushion's side profile (z from the wall, y up): a slab leaning back, thicker at the seat than at its top */
const BACK: P2[] = [[150, BASE_TOP], [432, BASE_TOP], [406, 480], [280, 953], [121, 925], [140, 480]];
/** where the back cushion's front face is at a height (it leans back about 15 degrees) */
const backFront = (y: number) => 406 - ((y - 480) * (406 - 280)) / (950 - 480);

/** points along a straight run, every `step` mm (so a welt's tube keeps to it) */
function run(a: P3, b: P3, step = 60): P3[] {
  const L = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]), n = Math.max(1, Math.ceil(L / step));
  return Array.from({ length: n + 1 }, (_, i) => [a[0] + ((b[0] - a[0]) * i) / n, a[1] + ((b[1] - a[1]) * i) / n, a[2] + ((b[2] - a[2]) * i) / n] as P3);
}
/** a welt along a path of corners, each run broken into short steps so the tube turns the corners tight */
function welt(corners: P3[], look: Look, dia = 8): Part {
  const pts: P3[] = [];
  for (let i = 0; i + 1 < corners.length; i++) pts.push(...run(corners[i], corners[i + 1], 40).slice(i ? 1 : 0));
  return piping(pts, look, dia, shade(look.fabric, 0.9));
}

/**
 * diamond quilting stitched on a flat face: two families of lines at 45 degrees, `s` apart across the face (a diamond's
 * width), each family drawn as one fine tube that runs along every line just proud of the face and dives into the
 * upholstery between lines. The face is o + u U + v V for u in [0, w] and v in [0, h]; N is its outward normal.
 */
function quilt(o: P3, U: P3, V: P3, N: P3, w: number, h: number, s: number, look: Look, phase = 0): Part[] {
  const dia = 6, k = dia / 2 - 1.4, at = (u: number, v: number, d: number): P3 => [0, 1, 2].map((i) => o[i] + u * U[i] + v * V[i] - d * N[i]) as P3;
  const out: Part[] = [];
  for (const fam of [1, -1] as const) {
    const pts: P3[] = [];
    // lines u - fam * v = c, c on one grid for both families so they cross in diamonds
    const cMin = fam > 0 ? -h : 0, cMax = fam > 0 ? w : w + h;
    let flip = false;
    for (let c = phase + Math.ceil((cMin - phase) / s) * s; c <= cMax; c += s) {
      const ua = Math.max(0, fam > 0 ? c : c - h), ub = Math.min(w, fam > 0 ? c + h : c);
      if (ub - ua < 12) continue;
      const v = (u: number) => fam * (u - c);
      let [p, q] = [ua, ub];
      if (flip) [p, q] = [q, p];
      flip = !flip;
      const dir = Math.sign(q - p), e = 4 / Math.SQRT2;
      pts.push(at(p - dir * e, v(p - dir * e), 16), at(p, v(p), k + 1.6), at(p + dir * 3 * e, v(p + dir * 3 * e), k),
        at(q - dir * 3 * e, v(q - dir * 3 * e), k), at(q, v(q), k + 1.6), at(q + dir * e, v(q + dir * e), 16));
    }
    if (pts.length > 3) out.push(tube(pts, dia, { color: shade(look.fabric, 1.22), finish: 'fabric', fabric: look.kind }));
  }
  return out;
}

/** a box arm against side `side` of a piece W wide, from the wall to z1: square, its edges softly rounded, a welt round
 *  its top, its outer and front faces quilted in diamonds */
function arm(side: -1 | 1, W: number, z1: number, look: Look): Part[] {
  // the outer face set in a hair so the stitching stands proud of it and no further than the stated width
  const xo = (side * W) / 2, xi = xo - side * ARM_W, x = (u: number) => xo - side * u, xs = x(1.5);
  const ring: P2[] = [[xi, LEG_H], [xs, LEG_H], [xs, ARM_TOP], [xi, ARM_TOP]];
  // corners rounded no tighter than the bevel, so rounding the front over never folds the outline back on itself
  const parts: Part[] = [profiled(rounded(ring, [0, 18, 20, 20]), 'z', [0, z1], look, 18)];
  // the welt round the top panel: along the outer edge, across the front, back along the inner edge
  const yw = ARM_TOP - 5, e = 5;
  parts.push(welt([[x(e), yw, 30], [x(e), yw, z1 - e], [x(ARM_W - e), yw, z1 - e], [x(ARM_W - e), yw, 260]], look));
  // diamond quilting on the outer face and the front face, inside their rounded edges
  const m = 22, hgt = ARM_TOP - LEG_H - 2 * m - 4;
  parts.push(...quilt([xs, LEG_H + m, z1 - m], [0, 0, -1], [0, 1, 0], [side, 0, 0], z1 - 2 * m, hgt, 80, look, 20));
  parts.push(...quilt([xi + side * m, LEG_H + m, z1], [side, 0, 0], [0, 1, 0], [0, 0, 1], ARM_W - 2 * m, hgt, 76, look, 0));
  return parts;
}

/** how far a crowned outline-cut part (mesh.ts) pulls its seams in: the crown, held to 0.3 of twice the outline's area
 *  over its perimeter */
function crownOf(outline: P2[], crown: number): number {
  let a = 0, per = 0;
  for (let i = 0; i < outline.length; i++) { const p = outline[i], q = outline[(i + 1) % outline.length]; a += p[0] * q[1] - q[0] * p[1]; per += Math.hypot(q[0] - p[0], q[1] - p[1]); }
  return Math.min(crown, (0.3 * Math.abs(a)) / per);
}
/** a point of a crowned side or front outline (u across, v up) where its face has swollen by g (0 at the seams by its
 *  cut ends, 1 at the middle of its run): as mesh.ts draws it, the seam is the outline drawn in by the crown across and
 *  down from the top, its underside staying where it sits, then pushed back out by g; `sink` more toward the middle, so
 *  a welt laid there sits in its seam */
function swollen(outline: P2[], cw: number, pt: P2, g: number, sink = 0): P2 {
  const us = outline.map((q) => q[0]), vs = outline.map((q) => q[1]);
  const u0 = Math.min(...us), u1 = Math.max(...us), v0 = Math.min(...vs), v1 = Math.max(...vs), cu = (u0 + u1) / 2;
  const su = (u1 - u0 - 2 * cw) / (u1 - u0), sv = (v1 - v0 - cw) / (v1 - v0);
  const seam: P2 = [cu + (pt[0] - cu) * su, v0 + (pt[1] - v0) * sv], q: P2 = [seam[0] + (pt[0] - seam[0]) * g, seam[1] + (pt[1] - seam[1]) * g];
  const mid: P2 = [cu, (v0 + v1) / 2], d = Math.hypot(mid[0] - q[0], mid[1] - q[1]) || 1;
  return [q[0] + ((mid[0] - q[0]) * sink) / d, q[1] + ((mid[1] - q[1]) * sink) / d];
}

/** the fixed back over one seat: the leaning box cushion, full across its middle and drawn in toward its welted ends
 *  (crowned), welted round its front and back; the welts follow its swell */
function back(a: number, b: number, look: Look): Part[] {
  const outline = rounded(BACK, [0, 0, 0, 24, 24, 0]), bevel = 20, cw = crownOf(outline, 26);
  const parts: Part[] = [profiled(outline, 'x', [a, b], look, bevel, undefined, { crown: 26 })];
  const e = 6, mid = (a + b) / 2, run = (b - a) / 2 - bevel;
  const g = (x: number) => Math.max(0, 1 - ((x - mid) / run) ** 2);
  const along = (zy: P2, x: number, sink: number): P3 => { const [z, y] = swollen(outline, cw, zy, g(x), sink); return [x, y, z]; };
  for (const [lo, hi] of [[[backFront(500), 500], [282, 940]], [[139, 500], [123, 915]]] as [P2, P2][]) {
    // up one end, across the top following the swell, down the other end
    const pts: P3[] = [];
    for (let k = 0; k <= 8; k++) { const y = lo[1] + ((hi[1] - lo[1]) * k) / 8, z = lo[0] + ((hi[0] - lo[0]) * k) / 8; pts.push(along([z, y], a + e, 3)); }
    for (let k = 1; k < 14; k++) pts.push(along(hi, a + e + ((b - a - 2 * e) * k) / 14, 3));
    for (let k = 8; k >= 0; k--) { const y = lo[1] + ((hi[1] - lo[1]) * k) / 8, z = lo[0] + ((hi[0] - lo[0]) * k) / 8; pts.push(along([z, y], b - e, 3)); }
    parts.push(piping(pts, look, 8, shade(look.fabric, 0.9)));
  }
  return parts;
}

/** parts leaned back about x round a pivot by `deg` (negative tips the top toward the wall), tubes and all */
function lean(parts: Part[], pivot: P3, deg: number): Part[] {
  const rot: P3 = [deg, 0, 0];
  return parts.map((p) => {
    const q = rotatePoint([p.at[0] - pivot[0], p.at[1] - pivot[1], p.at[2] - pivot[2]], rot), at: P3 = [pivot[0] + q[0], pivot[1] + q[1], pivot[2] + q[2]];
    return p.shape === 'tube' && p.path ? { ...p, at, path: p.path.map((v) => rotatePoint(v, rot)) } : { ...p, at, rot };
  });
}

/** the lumbar pillow over one seat, centred at cx: a plump knife-edge pillow cut from its front outline, both faces
 *  domed (puff) and its edge swelling to a piped rim (crown), its front stitched in diamonds that follow the dome; it
 *  stands on the seat and leans back on the back cushion */
function pillow(cx: number, seatTop: number, look: Look): Part[] {
  const w = 480, h = 300, t = 170, puff = 36, crown = 12, bevel = 42, y0 = seatTop - 8, z0 = 403;
  const outline = rounded([[cx - w / 2, y0], [cx + w / 2, y0], [cx + w / 2, y0 + h], [cx - w / 2, y0 + h]], 70);
  const body = profiled(outline, 'z', [z0, z0 + t], look, bevel, undefined, { crown, puff });
  // the piping round its edge, on the rim where the edge is fullest, half way through
  const rim = rounded([[cx - w / 2 - 1.5, y0 - 1.5], [cx + w / 2 + 1.5, y0 - 1.5], [cx + w / 2 + 1.5, y0 + h + 1.5], [cx - w / 2 - 1.5, y0 + h + 1.5]], 71.5);
  const welt = piping([...rim, rim[0], rim[1]].map(([x, y]) => [x, y, z0 + t / 2] as P3), look, 9, shade(look.fabric, 0.9));
  // the diamond stitching on the front, following its surface: the face is the outline drawn in by the crown and the
  // bevel, domed up to the stated depth as mesh.ts domes it ((1 - s^2)^0.6 each way); round it, the bevel's quarter round
  const cw = crownOf(outline, crown), hx = w / 2 - cw - bevel, hy = (h - cw) / 2 - bevel, fy = y0 + (h - cw) / 2, zf = z0 + t - puff;
  const fall = (q: number) => Math.max(0, 1 - q * q) ** 0.6;
  const surface = (x: number, y: number) => {
    const dr = Math.hypot(Math.max(0, Math.abs(x - cx) - hx), Math.max(0, Math.abs(y - fy) - hy));
    return dr > 0 ? zf - bevel + Math.sqrt(Math.max(0, bevel * bevel - dr * dr)) : zf + puff * fall((x - cx) / hx) * fall((y - fy) / hy);
  };
  const stitches: Part[] = [], s = 64, dia = 5, k = dia / 2 - 1.3, ux = hx + 0.6 * bevel, uy = hy + 0.55 * bevel;
  for (const fam of [1, -1]) {
    const pts: P3[] = [];
    let flip = false;
    for (let c = -ux - uy - s / 2; c <= ux + uy + s; c += s) {
      // the line x - fam * y = c (from the face's middle), inside the stitched field
      const xa = Math.max(-ux, c - uy), xb = Math.min(ux, c + uy);
      if (xb - xa < 14) continue;
      const line: P3[] = [];
      for (let i = 0; i <= 16; i++) { const x = cx + xa + ((xb - xa) * i) / 16, y = fy + fam * (xa + ((xb - xa) * i) / 16 - c); line.push([x, y, surface(x, y) - k]); }
      if (flip) line.reverse();
      flip = !flip;
      const [p0, p1] = [line[0], line[line.length - 1]];
      pts.push([p0[0], p0[1], p0[2] - 14], ...line, [p1[0], p1[1], p1[2] - 14]);
    }
    stitches.push(tube(pts, dia, { color: shade(look.fabric, 1.18), finish: 'fabric', fabric: look.kind }));
  }
  // leaned back about the middle of its bottom edge, which stays on the seat
  return lean([body, welt, ...stitches], [cx, y0, z0 + t / 2], -18);
}

/** a seat cushion over its span, from under the back to zf: full on top and at the front, welted in the seam along its
 *  top front edge */
function seat(a: number, b: number, zf: number, top: number, look: Look): Part[] {
  const r = 24, crown = 18, c = crown + 0.293 * r - 3;
  return [block(a, BASE_TOP - 3, SEAT_Z, b - a, top - BASE_TOP + 3, zf - SEAT_Z, look, { r, crown }),
    piping([[a + 28, top - c, zf - c], [b - 28, top - c, zf - c]], look, 8, shade(look.fabric, 0.9))];
}

/** a metal leg on its plate under a corner: its top at (x, z), splayed toward the corner by (dx, dz) */
function leg(x: number, z: number, dx: number, dz: number, look: Look): Part[] {
  const metal = { leg: look.leg, legFinish: look.legFinish };
  return [slantLeg(x, z, LEG_H - 4, dx, dz, 40, 15, metal),
    boxFrom(x - 45, LEG_H - 5, z - 30, 90, 5, 60, { color: look.leg, finish: look.legFinish, radius: 2 })];
}

/** a mirror image across x = 0 (a right-hand lounger from the left-hand one) */
function mirrorX(parts: Part[]): Part[] {
  return parts.map((p) => {
    const q: Part = { ...p, at: [-p.at[0], p.at[1], p.at[2]] };
    if (p.rot) q.rot = [p.rot[0], -p.rot[1], -p.rot[2]];
    if (p.path) q.path = p.path.map(([x, y, z]) => [-x, y, z] as P3);
    if (p.profile && p.axis !== 'x') q.profile = { outer: p.profile.outer.map(([u, v]) => [-u, v] as P2).reverse() };
    if (p.tufts) q.tufts = p.tufts.map((t) => ({ ...t, at: t.face === 'left' || t.face === 'right' ? t.at : t.at.map(([u, v]) => [-u, v] as P2) }));
    return q;
  });
}

function build({ config, size, look, spec }: DesignInput): Part[] {
  const { w: W, d: D } = size, parts: Part[] = [], n = config.startsWith('2s') ? 2 : 3, seatTop = spec.seat_h;
  // drawn with the chaise on the left (-x), then mirrored for the right
  const xo = -W / 2, xl = xo + ARM_W, xr = W / 2 - ARM_W, xj = xl + (xr - xl) / (n + 1), xi = xo + 10;
  parts.push(...arm(-1, W, D0, look), ...arm(1, W, D0, look));
  // the back frame and the base panel between the arms
  parts.push(profiled(rounded([[0, BASE_BOT], [150, BASE_BOT], [140, 480], [118, FRAME_TOP], [0, FRAME_TOP]], [16, 16, 0, 18, 18]), 'x', [xl - 8, xr + 8], look, 16));
  parts.push(block(xj + 3, BASE_BOT, 120, xr - xj + 3, BASE_TOP - BASE_BOT, D0 - 8 - 120, look, { r: 12, crown: 2 }));
  // the sofa's seats; a back cushion and a pillow over every seat, the chaise's too
  for (const [a, b] of split(xj + 3, xr, n, 6)) parts.push(...seat(a, b, D0 - 8, seatTop, look));
  for (const [a, b] of split(xl + 3, xr - 3, n + 1, 6)) parts.push(...back(a, b, look), ...pillow((a + b) / 2, seatTop, look));
  // the chaise: an L in plan, the seat's width back to the frame and the arm's width too in front of the arm: its base
  // and one long cushion, their front corners rounded, welted along the cushion's open top edges
  const L = (z0: number, zb: number, zf: number): P2[] => [[xl - 6, z0], [xj, z0], [xj, zf], [xi, zf], [xi, zb], [xl - 6, zb]];
  parts.push(extrudeY(rounded(L(120, D0 - 20, D - 2), [0, 12, 30, 30, 12, 0]), BASE_BOT, BASE_TOP, look, 12));
  // the cushion domed on top (puff) and full at its front and sides (crown): its welt runs in the seam, drawn in and down
  const cushion = rounded(L(SEAT_Z + 5, D0 - 6, D), [0, 26, 30, 30, 22, 0]), cPuff = 14, cCrown = 9;
  parts.push({ ...extrudeY(cushion, BASE_TOP - 3, seatTop, look, 22), crown: cCrown, puff: cPuff });
  const yw = seatTop - cPuff - 6, e = crownOf(cushion, cCrown) + 6;
  parts.push(welt([[xi + e, yw, D0 + 2], [xi + e, yw, D - e], [xj - e, yw, D - e], [xj - e, yw, D0 - 20]], look));
  // legs: under each arm's back corner, the arms' and the sofa's front corners, the chaise's front corners
  const legs: [number, number, number, number][] = [
    [xo + 83, 71, -36, -44], [W / 2 - 83, 71, 36, -44], [W / 2 - 83, D0 - 93, 36, 49], [xo + 83, D0 - 93, -36, 30],
    [xj + 70, 71, 20, -44], [xj + 70, D0 - 93, 20, 49], [xi + 80, D - 90, -36, 49], [xj - 80, D - 90, 36, 49],
  ];
  for (const [x, z, dx, dz] of legs) parts.push(...leg(x, z, dx, dz, look));
  return config.endsWith('_r') ? mirrorX(parts) : parts;
}

export const eden: SofaDesign = {
  spec: {
    id: 'eden', name: 'Eden', maker: 'Duroflex', families: ['HLS-FUR-0101-000156'],
    legs: { leg: '#2b2b2d', legFinish: 'metal' }, seat_h: 480,
    sizes: {
      '2s_lounger_l': { w: 2250, d: 1680, h: 950 }, '2s_lounger_r': { w: 2250, d: 1680, h: 950 },
      '3s_lounger_l': { w: 2850, d: 1680, h: 950 }, '3s_lounger_r': { w: 2850, d: 1680, h: 950 },
    },
    source: 'store page: 67 x 89 x 37 with no units, not used; measured off the photos: the seat module\'s dimension sheet (105 x 92 x 95 cm, seat 48 cm: arms 22.5 cm, seat 60 cm) and the room photos (two or three seats, the chaise one seat wide), so 225 and 285 cm wide; the chaise about 168 cm from the wall, read off the room photos\' perspective',
    fallback: { hex: '#737d61', kind: 'velvet' },
  },
  build,
};
