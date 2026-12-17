// Kiki by Sleepyhead (HomeLane Store HLS-FUR-0101-000101), modelled to the store's photos the way HomeLane's own sofas
// are (generators/hlsofa).
//
// What the photos show (fronts of the 2 seater -000-0 to -003-0 and of the 3 seater -005-0 to -007-0 and
// 2-seater-...-000-5; the 3 + 2 set at three-quarter -008-0 to -011-0; a leg close up in -003-0 and -008-0): a low,
// mid-century tub sofa, channel-tufted all round the inside. Thick arms the full depth, level with the back, their tops
// rolled over (more on the outside), their fronts flat, their outer faces flaring a little toward the top and rounding
// under at the foot; vertical channels up their inner faces. A fixed back of puffy vertical channels (six across the
// 2 seater, nine across the 3 seater), leaning back a little, its top rounded over. One bench seat of channels lined up
// with the back's, each running from the back over a rounded front edge and down the tall front to the base. Tall,
// slim, square tapered legs, dark, splayed out to the sides and to the front and back, set in under the seat.
//
// Measured off the photos rather than stated: the arm width (215), the channel width (about 180: six and nine across),
// the legs (150 to the body, splayed about 17 degrees out and 13 to the front or back), where the back meets the seat
// (240 from the wall), the back's lean and the seat's front edge.
import { partExtent, type Part } from '../../../ir.js';
import { profiled, rounded, shade, split, type Look } from '../../hlsofa/kit.js';
import type { DesignInput, SofaDesign } from '../types.js';

/** heights, mm: the body's underside (the legs), the arm tops */
const LEG_H = 150, ARM_DROP = 8;
/** the arm's width, how far its outer face tucks in at the foot; the back's depth behind its channels; where the back
 *  channels meet the seat and how far they lean back at the top; the seat front's set back from the arm fronts */
const ARM_W = 215, TUCK = 36, SHELL_D = 95, BACK_Z = 242, BACK_LEAN = 30, SEAT_IN = 14;
/** about how wide a channel is */
const CHANNEL = 180;
/** how the filled parts puff (PD, 9 Nov 2026: the photos show puff): every channel, on the seat, the back and up the
 *  arms' inner faces, swells across its width and is pinched at its seams; the arms are padded along their length */
const SEAT_CROWN = 16, BACK_CROWN = 12, RIB_CROWN = 9, ARM_CROWN = 0;
/** the channels up each arm's inner face: how many, and how far they stand off it */
const RIBS = 4, RIB_T = 15;

/** the arm's front-view outline: the inner face straight up, the top rolled over (more on the outside), the outer face
 *  flaring a little toward the top and rounding under at the foot; `side` +1 for the right arm */
function armOutline(side: 1 | -1, W: number, top: number): [number, number][] {
  const xo = side * (W / 2), x = (u: number) => xo - side * u, flareTop = top - 170;
  const pts: [number, number][] = [[x(ARM_W), LEG_H], [x(TUCK), LEG_H]];
  for (let k = 1; k <= 5; k++) { const t = k / 5; pts.push([x(TUCK * (1 - t) ** 1.6), LEG_H + t * (flareTop - LEG_H)]); }
  pts.push([xo, top], [x(ARM_W), top]);
  return rounded(pts, pts.map((_, i) => (i === 0 ? 10 : i === 1 ? 110 : i === 7 ? 105 : i === 8 ? 80 : 0)));
}

/** the back's channels in side view (z toward the room, y up): from the seat up, leaning back a little, the top rounded
 *  over toward the wall */
function backFlute(seatTop: number, H: number): [number, number][] {
  const pts: [number, number][] = [[SHELL_D - 25, seatTop - 40], [BACK_Z, seatTop - 40], [BACK_Z - BACK_LEAN, H - 60], [BACK_Z - BACK_LEAN - 42, H], [SHELL_D - 25, H]];
  return rounded(pts, [0, 0, 70, 50, 22]);
}
/** a seat channel in side view: from the back over a rounded front edge (the stated seat height at its crest) and down
 *  the tall front to the base */
function seatFlute(zF: number, seatTop: number): [number, number][] {
  const pts: [number, number][] = [[BACK_Z - 10, LEG_H], [zF, LEG_H], [zF, seatTop - 50], [zF - 120, seatTop], [BACK_Z + 60, seatTop - 8], [BACK_Z - 10, seatTop - 14]];
  return rounded(pts, [0, 24, 70, 160, 120, 0]);
}

/** a slim square tapered leg (ABS plastic, as the store page says), its top at (x, z) under the body, its foot `dx`
 *  out to the side and `dz` to the front or back: a trapezoid in front view, its thickness the taper's mean, tilted
 *  toward the front or back, lifted to stand on the floor */
function splayedLeg(x: number, z: number, h: number, dx: number, dz: number, top: number, foot: number, look: Look): Part {
  const t = (top + foot) / 2, a = (Math.atan2(dz, h) * 180) / Math.PI;
  const p = profiled([[x + dx - foot / 2, 0], [x + dx + foot / 2, 0], [x + top / 2, h], [x - top / 2, h]], 'z', [z - t / 2, z + t / 2], look, 3);
  const leg: Part = { ...p, at: [p.at[0], p.at[1], z + dz / 2], rot: [-a, 0, 0], color: look.leg, finish: look.legFinish, fabric: undefined };
  const lo = partExtent(leg).min[1];
  return { ...leg, at: [leg.at[0], leg.at[1] - lo, leg.at[2]] };
}

/** the 2 or 3 seater: the same build, its channel count from its width */
function sofa({ size, look, spec }: DesignInput): Part[] {
  const { w: W, d: D, h: H } = size, parts: Part[] = [], seatTop = spec.seat_h, top = H - ARM_DROP;
  const x0 = -W / 2, x1 = W / 2, inner = W - 2 * ARM_W, n = Math.max(3, Math.round(inner / CHANNEL));
  // the arms, the full depth, padded along their length, their front and back edges rounded over; channels up their
  // inner faces, each a rib cut to a front-view strip standing off the face, run front to back over its channel's width,
  // swelling across it and pinched at its seams, its top tucking under the arm's roll
  for (const side of [-1, 1] as const) {
    parts.push(profiled(armOutline(side, W, top), 'z', [0, D], look, 52, undefined, { crown: ARM_CROWN }));
    const face = side * (W / 2 - ARM_W), x = (u: number) => face - side * u;
    const rib = rounded([[x(-8), seatTop - 30], [x(RIB_T), seatTop - 30], [x(RIB_T), top - 110], [x(-8), top - 70]], [0, 8, 30, 0]);
    for (const [a, b] of split(BACK_Z + 6, D - 45, RIBS, 0)) parts.push(profiled(rib, 'z', [a, b], look, 14, undefined, { crown: RIB_CROWN }));
  }
  // the smooth back shell behind the channels, between the arms
  parts.push(profiled(rounded([[0, LEG_H], [SHELL_D, LEG_H], [SHELL_D, H - 70], [SHELL_D - 30, H - 12], [0, H - 12]], [0, 0, 0, 40, 30]), 'x', [x0 + ARM_W - 30, x1 - ARM_W + 30], look, 20));
  // the back's channels, a seat's worth of them each, tucked a little into the arms at the ends
  for (const [a, b] of split(x0 + ARM_W - 8, x1 - ARM_W + 8, n, 2)) parts.push(profiled(backFlute(seatTop, H), 'x', [a, b], look, 30, undefined, { crown: BACK_CROWN }));
  // the seat's channels, lined up with the back's, from the back over the front edge and down to the base
  const seatF = seatFlute(D - SEAT_IN, seatTop);
  for (const [a, b] of split(x0 + ARM_W + 1, x1 - ARM_W - 1, n, 2)) parts.push(profiled(seatF, 'x', [a, b], look, 30, undefined, { crown: SEAT_CROWN }));
  // the body's underside between the arms, set well back and in shadow (closes the seat's channels below)
  parts.push(profiled([[0, LEG_H], [D - 90, LEG_H], [D - 90, LEG_H + 40], [0, LEG_H + 40]], 'x', [x0 + ARM_W - 10, x1 - ARM_W + 10], look, 10, shade(look.fabric, 0.55)));
  // four slim dark legs, set in under the seat, splayed out to the sides and to the front or back
  for (const sx of [-1, 1] as const) for (const sz of [-1, 1] as const)
    parts.push(splayedLeg(sx * (W / 2 - 290), sz > 0 ? D - 115 : 115, LEG_H, sx * 46, sz * 34, 46, 26, look));
  return parts;
}

export const kiki: SofaDesign = {
  spec: {
    id: 'kiki', name: 'Kiki', maker: 'Sleepyhead', families: ['HLS-FUR-0101-000101'],
    legs: { leg: '#2a2421', legFinish: 'satin' }, seat_h: 460,
    sizes: { '2s': { w: 1520, d: 760, h: 760 }, '3s': { w: 2030, d: 760, h: 760 } },
    source: "store page: seat 46 cm, and 88.9 x 137.2 x 92 cm, which the photos do not bear out (a 92 cm back would put the seat near 55 cm); so a retailer's 152 x 76 x 76 cm (2 seater) and 203 x 76 x 76 cm (3 seater), which fit the photos' proportions, the six and nine channels across their backs and the stated seat height; arm, leg and channel sizes measured off the photos",
    fallback: { hex: '#473830', kind: 'linen' },
  },
  build: sofa,
};
