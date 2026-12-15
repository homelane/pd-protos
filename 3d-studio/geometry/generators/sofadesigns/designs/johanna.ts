/**
 * Johanna by Durian (HomeLane Store HLS-FUR-0101-000162), in leather. The store has only straight front photos (the 1,
 * 2 and 3 seater in Blue and in Brown), taken from about 5 m off and about 1.3 m up, so the parts further back read a
 * little smaller and higher; heights are read against renders from the same camera (10 degrees up on the 3 seater).
 * They show:
 * - arms that are tall wedges: thin (about 4 cm) at the floor, their outer face bellying out in a curve to the full
 *   width at about 55 cm and rounding over at about 60 cm; a flat front panel, its outer edge seamed
 * - on the inside of each arm a plump leather pad the depth of the arm, lying on a diagonal of the arm's top, its top a
 *   little above the arm's, its inner face bulging about 7 cm over the seat and its foot sunk into the seat cushion
 * - fixed back cushions, one per seat, the full height: a full lower back bulging well forward under the crease (lit
 *   down to about 53 cm) and tucked in where it meets the seat, crowned full across its width; a soft pinch at about
 *   68 cm; above it a plump headrest pillow, every face swelling (its top crowning up and rolling over, its front
 *   domed), the end cushions' reaching a little past the back on their outer shoulders, its top at the stated height
 * - thick seat cushions, one per seat, their front about 23 cm tall to a seam at about 40 cm, rounded over and crowned
 *   behind it to the seat height, swelling across their width on top and on the front roll, deep seams between them;
 *   under them a recessed leather base band about 8 cm tall
 * - short angled solid-wood legs under the arms, about 9.5 cm, wide at the top (about 8.5 cm) and tapering on the
 *   inner faces to a small foot (4 cm), in a warm reddish brown; a small metal maker's badge on the base band near
 *   the right arm, in every photo
 * Measured off the 3 seater (6.42 mm a pixel at the front) and checked on the 1 and 2 seater: legs 95, base band to
 * 173, seat seam 406, arm widest 555 and top about 600, arm 168 wide (seat span W - 336), pad top about 620, crease
 * 682. The back's depth and lean are not shown by any photo: drawn as a sofa of this kind is built, inside the stated
 * 880.
 */
import { cushion, type Part } from '../../../ir.js';
import { block, legSurface, piping, profiled, rounded, shade, split, type Look } from '../../hlsofa/kit.js';
import type { DesignInput, SofaDesign } from '../types.js';

type P2 = [number, number];
type P3 = [number, number, number];
const seatsOf = (c: string) => (c === '1s' ? 1 : c === '2s' ? 2 : 3);

/** an outline moved `d` inward along each corner's bisector: where a seam runs on a profiled part's face */
function insetRing(ring: P2[], d: number): P2[] {
  const n = ring.length;
  let area = 0;
  for (let i = 0; i < n; i++) { const p = ring[i], q = ring[(i + 1) % n]; area += p[0] * q[1] - q[0] * p[1]; }
  const sgn = area > 0 ? 1 : -1, unit = (v: P2): P2 => { const l = Math.hypot(v[0], v[1]) || 1; return [v[0] / l, v[1] / l]; };
  return ring.map((q, i) => {
    const p = ring[(i - 1 + n) % n], s = ring[(i + 1) % n], e1 = unit([q[0] - p[0], q[1] - p[1]]), e2 = unit([s[0] - q[0], s[1] - q[1]]);
    const n1: P2 = [-e1[1] * sgn, e1[0] * sgn], n2: P2 = [-e2[1] * sgn, e2[0] * sgn], b = unit([n1[0] + n2[0], n1[1] + n2[1]]);
    const k = Math.max(0.35, b[0] * n1[0] + b[1] * n1[1]);
    return [q[0] + (b[0] * d) / k, q[1] + (b[1] * d) / k];
  });
}

/** an angled wooden leg tapered on its inner faces: from the front a trapezoid whose outer face drops almost plumb and
 *  whose inner face slants in to a small foot, the same from the side. Drawn as the two tapered slabs that meet at its
 *  outer corner (xo, zo); `ix` and `iz` point inward. The hidden inner corner is never seen. */
function cornerLeg(xo: number, zo: number, ix: 1 | -1, iz: 1 | -1, h: number, top: number, foot: number, look: Look): Part[] {
  const wood = legSurface(look), set = 6;   // the foot's outer face sits a little in from the top's
  const front: P2[] = [[xo + ix * set, 0], [xo + ix * (set + foot), 0], [xo + ix * top, h], [xo, h]];
  const side: P2[] = [[zo + iz * set, 0], [zo + iz * (set + foot), 0], [zo + iz * top, h], [zo, h]];
  const span = (a: number, b: number): [number, number] => [Math.min(a, b), Math.max(a, b)];
  const ccw = (r: P2[]) => (ix * iz > 0 ? r : r.slice().reverse());
  return [
    { ...profiled(ccw(front), 'z', span(zo, zo + iz * foot), look, 3), ...wood, fabric: wood.fabric },
    { ...profiled(ccw(side), 'x', span(xo, xo + ix * foot), look, 3), ...wood, fabric: wood.fabric },
  ];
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

/** a headrest pillow on a back cushion from x a to b: a filled leather pillow whose every face swells, fullest in the
 *  middle (its top crowning up, its front domed, its ends rounded down), rounded over all round so it rolls over at the
 *  top and pinches in at its foot where it meets the lower back; an end cushion's pillow reaching a little past the
 *  back below it on its outer side, as the photos' outer shoulders flare. Upright on the leaning lower back (the
 *  photos' headrests tip forward to hold the head), its top at `top`, its front at depth `zFront` */
function headrest(a: number, b: number, outerL: boolean, outerR: boolean, top: number, zFront: number, look: Look): Part {
  const hh = 216, t = 200, flare = 20;
  const xl = a - (outerL ? flare : 0), xr = b + (outerR ? flare : 0);
  return block(xl, top - hh, zFront - t, xr - xl, hh, t, look, { r: 44, crown: 20 });
}

function johannaPiece({ config, size, look }: DesignInput): Part[] {
  const { w: W, d: D, h: H } = size, parts: Part[] = [], n = seatsOf(config);
  // measured off the photos (see the header)
  const legH = 95, bandTop = 178, seatBot = 173, armW = 168, armWide = 555;
  const flareIn = 125;                       // the arm's outer face at the floor, in from its widest
  const seatZ = 292, F = D - 10, bandFront = D - 42;
  const xi = W / 2 - armW;                   // the arms' inner faces, either side
  for (const side of [-1, 1] as const) {
    const X = (u: number) => side * (W / 2 - u);   // u: mm in from the arm's outer face at its widest
    const ccw = (r: P2[]) => (side > 0 ? r : r.slice().reverse());
    // ---- the arm's wedge shell, cut to its front outline and run the full depth: the outer face bellying out from
    // the floor to its widest, rounded over at the top, then down a diagonal (the inside pad's seat) to the seat
    const out: P2[] = [[armW, legH], [flareIn, legH]];
    for (let k = 1; k <= 8; k++) { const y = legH + (k / 8) * (armWide - legH); out.push([flareIn * ((armWide - y) / (armWide - legH)) ** 1.6, y]); }
    out.push([0, armWide + 6], [18, 596], [64, 600], [150, 412], [armW, 400]);
    const radii = out.map((_, i) => (i < 2 ? 6 : i >= out.length - 5 ? [22, 24, 24, 14, 8][i - out.length + 5] : 0));
    const ring = ccw(rounded(out.map(([u, y]) => [X(u), y] as P2), radii)), bev = 26;
    parts.push(profiled(ring, 'z', [0, D], look, bev));
    // the seam where the front panel turns onto the outer face: up from the floor and over the top's outer corner
    const seam = insetRing(ring, 0.32 * bev).filter(([x, y]) => y > legH + 8 && Math.abs(x) > W / 2 - 60 && y < 600).sort((a, b) => a[1] - b[1]);
    parts.push(piping(seam.map(([x, y]) => [x, y, D - 0.32 * bev] as P3), look, 6, shade(look.fabric, 0.8)));
    // ---- the inside pad: a plump leather pad the depth of the arm, lying on the shell's diagonal, its top level a
    // little above the shell's, its inner face bulging over the seat and its foot sunk into the seat cushion
    const pad: P2[] = [[50, 615], [140, 624], [208, 618], [230, 580], [235, 520], [226, 466], [202, 425], [166, 404], [144, 409]];
    // plump: its front face domes out and its top and inner face swell along the arm, tucking in at both ends
    parts.push(profiled(ccw(rounded(pad.map(([u, y]) => [X(u), y] as P2), [34, 0, 44, 0, 0, 0, 30, 24, 14])), 'z', [30, D - 18], look, 44, undefined, { puff: 18, crown: 10 }));
  }
  // ---- the back frame behind the cushions, between the arms (seen from behind)
  parts.push(profiled(rounded([[0, legH], [150, legH], [150, 740], [120, 800], [0, 800]], [8, 8, 30, 30, 6]), 'x', [-xi - 4, xi + 4], look, 30));
  // ---- the base band under the seats, set back from the cushions' fronts
  parts.push(block(-xi, legH, 150, 2 * xi, bandTop - legH, bandFront - 150, look, { r: 14, crown: 2 }));
  // ---- seat cushions, one per seat, cut to a side profile: the front about 23 cm tall to a seam at 40 cm, rounded
  // over and crowned behind it to the seat height, falling a little toward the back; deep seams between them
  const seatSide = rounded([[seatZ, seatBot - 12], [F - 4, seatBot - 12], [F, 235], [F + 2, 320], [F - 2, 404], [F - 38, 462], [F - 110, 481],
    [F - 260, 486], [F - 420, 478], [seatZ + 20, 462], [seatZ, 444]], [10, 8, 0, 0, 16, 40, 0, 0, 0, 20, 10]);
  // each crowned across its width on top and on its front roll, tucking in toward its seams (its foot set into the
  // band so the crown's lift at its ends meets the band's top)
  for (const [a, b] of split(-xi + 2, xi - 2, n, 6)) {
    parts.push(profiled(seatSide, 'x', [a, b], look, 32, undefined, { crown: 18 }));
    parts.push(crownedSeam(crownedAt(seatSide, a, b, 32, 18), a, b, F - 1.5, 406, 32, 160, look, 5, shade(look.fabric, 0.72)));
  }
  // ---- back cushions, one per seat: a lower back cut to a side profile, bulging well forward under the crease and
  // tucked in where it meets the seat, its back rising behind the headrest; in front of that a plump headrest pillow
  // (see `headrest`), the two pinched together at 682
  const lowerSide = rounded([[4, 300], [300, 300], [318, 420], [346, 452], [366, 486], [376, 525], [372, 566], [360, 608], [340, 646],
    [314, 671], [286, 687], [220, 700], [176, 708], [176, H - 60], [150, H - 24], [60, H - 22], [4, H - 56]], [6, 10, 0, 0, 0, 0, 0, 0, 0, 16, 24, 20, 10, 20, 26, 30, 24]);
  split(-xi - 30, xi + 30, n, 7).forEach(([a, b], i) => {
    parts.push(profiled(lowerSide, 'x', [a, b], look, 42, undefined, { crown: 26 }));   // full across its width
    parts.push(headrest(a, b, i === 0, i === n - 1, H, 300, look));
  });
  // ---- legs under the arms, and the maker's badge on the base band near the right arm
  for (const side of [-1, 1] as const) for (const front of [true, false]) {
    const xo = side * (W / 2 - 120), zo = front ? D - 40 : 40;
    parts.push(...cornerLeg(xo, zo, side > 0 ? -1 : 1, front ? -1 : 1, legH + 4, 84, 40, look));
  }
  parts.push(cushion([24, 13, 5], [xi - 95, (legH + bandTop) / 2, bandFront + 1.5], { radius: 2.5, crown: 0, color: '#c9c9c6', finish: 'metal' }));
  return parts;
}

export const johanna: SofaDesign = {
  spec: {
    id: 'johanna', name: 'Johanna', maker: 'Durian', families: ['HLS-FUR-0101-000162'],
    legs: { leg: '#7e472c', legFinish: 'satin', wood: true }, seat_h: 485,
    sizes: { '1s': { w: 1050, d: 880, h: 880 }, '2s': { w: 1600, d: 880, h: 880 }, '3s': { w: 2030, d: 880, h: 880 } },
    source: 'store page: W 1050 x D 880 x H 880 mm for the 1 seater, 1600 and 2030 wide for the 2 and 3 seater, seat 485; measured off the front photos: arms 168 wide, legs 95, base band to 173, seat front seam at 406, back crease at 682; the back\'s depth and lean drawn to the stated depth',
    fallback: { hex: '#353945', kind: 'leather' },
  },
  build: johannaPiece,
};
