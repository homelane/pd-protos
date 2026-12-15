// Zivo Plus by Duroflex (HomeLane Store HLS-FUR-0118-000165: 1, 2 and 3 seater; HLS-FUR-0101-000065: the 2 and 3
// seater with a lounger chaise), modelled the way HomeLane's own sofas are (generators/hlsofa).
import { boxFrom, extrude, type Part } from '../../../ir.js';
import { block, legSurface, profiled, rounded, split, type Look } from '../../hlsofa/kit.js';
import { extrudeY } from '../../hlsofa/newRange.js';
import type { DesignInput, SofaDesign } from '../types.js';

type P2 = [number, number];

/**
 * Zivo Plus. The store's studio photos (the 1-seater front, three-quarter, side and back in Twilight Blue; the 2-seater
 * with lounger front, three-quarter, side and back) and its room photos (2- and 3-seater, both loungers, in all three
 * colours) show a tailored box sofa in a plain linen weave: square track arms about 160 mm wide, flat on top, their
 * outer top edge rounded over a big radius and their front edge a small one, full depth and flush with the seat front;
 * a fixed seat cushion per seat (about 180 mm thick) over a plain base panel, flush at the front with a seam between
 * them; a tall fixed back between the arms: a pillowed back cushion per seat bulging forward at the lumbar, and above it
 * a round headrest roll (about 225 mm through) with a seam where they meet, standing on a plain back frame that rises
 * about 125 mm above the arms; small black tapered square legs, set in at the corners. The lounger sets add a chaise in
 * front of one end: a full arm at the back as on the sofa, the chaise box flush with its outer face and running out to
 * 1600 mm under one long flat cushion, with its own plain back and headrest; the sofa part's back and headrest are
 * channelled two to a seat, as the lounger's studio photos show (its room photos draw one to a seat). The teal and grey
 * scatter cushions are props (they change colour from photo to photo and are not in the studio shots), so they are not
 * drawn.
 *
 * Measured off the photos (the store states only W x D x H and the seat): arm 160 wide and 645 high (1-seater front
 * and side); legs 93 high, 66 square under the frame tapering to 40 at the floor, about 95 in from the sides, 20 from
 * the back and 30 from the front (1-seater front and side, lounger front); base panel to 300, seat 480 (1-seater front:
 * the seam and the cushion's top edge); back frame 140 deep to 770; headrest 225 through, its centre 140 from the wall
 * and 120 below the top; the back cushion's front 375 from the wall at its fullest, about 590 up (1-seater side, the
 * silhouette above the arm); seats 570 wide on the 1-seater and 530 on the others, the chaise 640 (lounger front:
 * the sofa part's two seats against the chaise end).
 */

const LEG_H = 93, ARM_W = 160, ARM_TOP = 645, BASE_TOP = 300, FRAME_T = 140, FRAME_TOP = 770;
const SEAT_Z = 330, D0 = 840, CHAISE_W = 640;

/** a square leg tapering from `top` under the frame to `foot` at the floor, its four faces flat (the moulded block legs):
 *  four thin tapered plates leaning in round the leg's axis, and its sole */
function blockLeg(x: number, z: number, h: number, top: number, foot: number, look: Look): Part[] {
  const t = 4, lean = (top - foot) / 2, L = Math.hypot(h, lean), a = (Math.atan2(lean, h) * 180) / Math.PI, m = (top + foot) / 4 - t / 2;
  const face: P2[] = [[-foot / 2, -L / 2], [foot / 2, -L / 2], [top / 2, L / 2], [-top / 2, L / 2]];
  const surf = legSurface(look);
  const plate = (axis: 'x' | 'z', at: [number, number, number], rot: [number, number, number]): Part =>
    extrude({ outer: face }, axis === 'z' ? [top, L, t] : [t, L, top], at, { axis, rot, ...surf });
  return [
    plate('z', [x, h / 2, z + m], [a, 0, 0]), plate('z', [x, h / 2, z - m], [-a, 0, 0]),
    plate('x', [x + m, h / 2, z], [0, 0, -a]), plate('x', [x - m, h / 2, z], [0, 0, a]),
    boxFrom(x - foot / 2 + 2, 0, z - foot / 2 + 2, foot - 4, 3, foot - 4, surf),
  ];
}

/** a track arm from z0 to z1 against the side `side` of a piece W wide: its front outline (flat outer face, the outer top
 *  edge rounded over a big radius, the inner one a small one), cut through and rounded over front and back */
function arm(side: -1 | 1, W: number, z0: number, z1: number, look: Look): Part {
  const xo = (side * W) / 2, x = (u: number) => xo - side * u;
  const ring: P2[] = [[x(ARM_W), LEG_H], [x(0), LEG_H], [x(0), ARM_TOP], [x(ARM_W), ARM_TOP]];
  // corners rounded no tighter than the bevel, so rounding the front over never folds the outline back on itself
  return profiled(rounded(ring, [0, 30, 78, 38]), 'z', [z0, z1], look, 30);
}

/** the back cushion's side profile (z from the wall, y up), as the 1-seater's side photo shows it above the arm */
const BACK: P2[] = [[FRAME_T - 10, BASE_TOP], [350, BASE_TOP], [360, 460], [370, 530], [376, 585], [376, 625], [370, 657], [362, 677],
  [350, 697], [334, 717], [312, 737], [290, 752], [266, 766], [244, 782], [215, 798], [FRAME_T - 10, 806]];

/** the headrest roll's side outline: an oval 226 through and 240 high, its top leaned a little toward the wall */
function headrestRing(H: number): P2[] {
  const zc = 140, yc = H - 120, a = 113, b = 120, k = (5 * Math.PI) / 180;
  return Array.from({ length: 32 }, (_, i) => {
    const t = (i / 32) * 2 * Math.PI, u = a * Math.cos(t), v = b * Math.sin(t);
    return [zc + u * Math.cos(k) - v * Math.sin(k), yc + u * Math.sin(k) + v * Math.cos(k)] as P2;
  });
}

/** the fixed back over one span of the seat: the back cushion and the headrest roll above it, each in `cols` channels.
 *  `soft` per part: its ends rounded over a bevel, its faces full across the middle by a crown and pinched toward its
 *  ends, the headrest's ends domed by a puff: a lone back fully, channels each puffed a little on their own */
interface BackSoft { bevel: [number, number]; crown: [number, number]; puff: number }
function back(a: number, b: number, cols: number, H: number, look: Look, o: BackSoft): Part[] {
  const parts: Part[] = [];
  for (const [p, q] of split(a, b, cols, 4)) {
    parts.push(profiled(rounded(BACK, BACK.map(() => 0)), 'x', [p, q], look, o.bevel[0], undefined, { crown: o.crown[0] }));
    parts.push(profiled(headrestRing(H), 'x', [p, q], look, o.bevel[1], undefined, { crown: o.crown[1], puff: o.puff }));
  }
  return parts;
}
/** a lone back (the 1-seater's, the chaise's), a back cushion per seat (2 and 3 seater), channels (the lounger's sofa) */
const LONE: BackSoft = { bevel: [58, 62], crown: [30, 22], puff: 16 };
const PER_SEAT: BackSoft = { bevel: [46, 34], crown: [28, 20], puff: 8 };
const CHANNEL: BackSoft = { bevel: [16, 12], crown: [16, 12], puff: 0 };

/** the plain back frame the back stands on, between two x */
const frame = (a: number, b: number, look: Look) =>
  profiled(rounded([[0, LEG_H], [FRAME_T, LEG_H], [FRAME_T, FRAME_TOP], [0, FRAME_TOP]], [22, 22, 24, 30]), 'x', [a, b], look, 22);

/** a fixed seat cushion over its span, to the front at zf: full on top and at the front, as filled foam is */
const seat = (a: number, b: number, zf: number, top: number, look: Look) =>
  block(a, BASE_TOP - 3, SEAT_Z, b - a, top - BASE_TOP + 3, zf - SEAT_Z - 2, look, { r: 28, crown: 18 });

/** the plain base panel under the seats, between two x, to the front at zf */
const base = (a: number, b: number, zf: number, look: Look) =>
  block(a, LEG_H, FRAME_T - 20, b - a, BASE_TOP - LEG_H, zf - FRAME_T + 20 - 3, look, { r: 16, crown: 2 });

/** a mirror image across x = 0 (a right-hand lounger from the left-hand one) */
function mirrorX(parts: Part[]): Part[] {
  return parts.map((p) => {
    const q: Part = { ...p, at: [-p.at[0], p.at[1], p.at[2]] };
    if (p.rot) q.rot = [p.rot[0], -p.rot[1], -p.rot[2]];
    if (p.path) q.path = p.path.map(([x, y, z]) => [-x, y, z] as [number, number, number]);
    if (p.profile && p.axis !== 'x') q.profile = { outer: p.profile.outer.map(([u, v]) => [-u, v] as P2).reverse() };
    return q;
  });
}

function build({ config, size, look, spec }: DesignInput): Part[] {
  const { w: W, d: D, h: H } = size, parts: Part[] = [];
  const lounger = config.includes('lounger'), n = config === '1s' ? 1 : config.startsWith('2s') ? 2 : 3;
  const seatTop = spec.seat_h, xl = -W / 2 + ARM_W, xr = W / 2 - ARM_W, legs: [number, number][] = [];
  if (!lounger) {
    // arms, back frame, base, seats and back, all to the stated depth
    parts.push(arm(-1, W, 0, D, look), arm(1, W, 0, D, look), frame(xl - 8, xr + 8, look), base(xl - 6, xr + 6, D, look));
    for (const [a, b] of split(xl, xr, n, 6)) parts.push(seat(a, b, D, seatTop, look));
    for (const [a, b] of split(xl + 4, xr - 4, n, 6)) parts.push(...back(a, b, 1, H, look, n === 1 ? LONE : PER_SEAT));
    for (const sx of [-1, 1]) legs.push([sx * (W / 2 - 97), 50], [sx * (W / 2 - 97), D - 62]);
  } else {
    // drawn with the chaise on the left (-x), then mirrored for the right
    const xo = -W / 2, xj = xl + CHAISE_W, xi = xo + 10;
    parts.push(arm(-1, W, 0, D0, look), arm(1, W, 0, D0, look));
    parts.push(frame(xl - 8, xj - 2, look), frame(xj + 2, xr + 8, look));
    // the sofa part: base, seats, and its back quilted two channels a seat
    parts.push(base(xj + 3, xr + 6, D0, look));
    for (const [a, b] of split(xj + 3, xr, n, 6)) parts.push(seat(a, b, D0, seatTop, look));
    parts.push(...back(xj + 3, xr - 4, 2 * n, H, look, CHANNEL));
    // the chaise: an L in plan, the seat's width back to the frame and the arm's width too in front of the arm, its base
    // and one long cushion with their front corners rounded, the cushion domed on top and full at its front; its own back
    const L = (z0: number, zb: number, zf: number): P2[] => [[xl - 6, z0], [xj, z0], [xj, zf], [xi, zf], [xi, zb], [xl - 6, zb]];
    parts.push(extrudeY(rounded(L(FRAME_T - 20, D0 - 20, D - 1), [0, 14, 40, 40, 14, 0]), LEG_H, BASE_TOP, look, 14));
    parts.push({ ...extrudeY(rounded(L(SEAT_Z + 12, D0 - 6, D), [0, 30, 40, 40, 30, 0]), BASE_TOP - 3, seatTop, look, 30), crown: 9, puff: 14 });
    parts.push(...back(xl + 4, xj - 3, 1, H, look, LONE));
    legs.push([xo + 97, 50], [xo + 97, D0 - 62], [xi + 95, D - 75], [xj - 120, D - 75], [xj + 70, 50], [xj + 70, D0 - 62], [W / 2 - 97, 50], [W / 2 - 97, D0 - 62]);
  }
  for (const [x, z] of legs) parts.push(...blockLeg(x, z, LEG_H, 66, 40, look));
  return lounger && config.endsWith('_r') ? mirrorX(parts) : parts;
}

export const zivo_plus: SofaDesign = {
  spec: {
    id: 'zivo_plus', name: 'Zivo Plus', maker: 'Duroflex', families: ['HLS-FUR-0118-000165', 'HLS-FUR-0101-000065'],
    legs: { leg: '#1d1c1b', legFinish: 'satin' }, seat_h: 480,
    sizes: {
      '1s': { w: 890, d: 840, h: 940 }, '2s': { w: 1380, d: 840, h: 940 }, '3s': { w: 1910, d: 840, h: 940 },
      '2s_lounger_l': { w: 2020, d: 1600, h: 940 }, '2s_lounger_r': { w: 2020, d: 1600, h: 940 },
      '3s_lounger_l': { w: 2550, d: 1600, h: 940 }, '3s_lounger_r': { w: 2550, d: 1600, h: 940 },
    },
    source: 'store pages: 89 x 84 x 94 cm for the 1 seater (its 2 and 3 seater pages put 138 and 191 cm in the depth, read as the width), seat 48 cm; the lounger sets 160 x 202 and 160 x 255 cm, read off the photos as 202 and 255 cm wide (the 2 or 3 seater plus a 64 cm chaise) and 160 cm deep; arm, leg, cushion and back proportions measured off the studio photos',
    fallback: { hex: '#476583', kind: 'linen' },
  },
  build,
};
