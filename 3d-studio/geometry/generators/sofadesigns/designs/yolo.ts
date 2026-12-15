// Yolo by Sleepyhead (HomeLane Store HLS-FUR-0101-000103), modelled to the store's photos the way HomeLane's own sofas
// are (generators/hlsofa).
//
// What the photos show (fronts of the 1, 2 and 3 seater -000-0 / -002-0 / -004-0 / -006-0 / -012-0; the sets' side and
// three-quarter views -008-0 / -016-0 / -020-0; the L shapes -028-0 / -030-0 / -032-0 / -036-0; the ottoman -044-0 /
// -046-0): a compact, tailored sofa. Arms the full depth with a padded top rounded over (more on the outside) that
// overhangs the seat a little, a narrower flat front below it, the outer face tucking in toward the foot. A fixed back
// of tall cushions, one a seat, leaning back on a slim back frame that rises behind them, above the arms (seen from the
// side). Each back cushion is buttonless-tufted: a soft crease across it about half way down, pressed in at two points a
// third apart, with a short pleat up from each. One bench seat between the arms, its front a tall tight face down to the
// base, sewn across into one panel a seat (seams down the front and over the top), its top a soft crest falling a little
// toward the back. Short tapered round legs in a wooden finish, under the arms. The L shape: four equal back cushions;
// the lounger a long backless seat the width of one seat and its arm, the arm on that side sitting on it at the back,
// with its own legs at its front. The ottoman: a soft square pouf, welted round its top and down its corners, on four
// slightly splayed tapered legs.
//
// Measured off the photos rather than stated: the legs (72 showing), the arm height (615), the arm's width over its top
// and at its front (194 and 160 from the side, read off the four 1 seater fronts and the 2 and 3 seater fronts), the
// back frame's top (790 at the rear), the back cushions' lean (9 degrees), where they meet the seat (300 from the wall),
// the seat's fall toward the back (30), the tuft line, the lounger's width (one seat and its arm, 689) and the
// ottoman's legs (95).
import { tube, type Part, type Tufting } from '../../../ir.js';
import { block, profiled, rounded, shade, split, taperedLeg, type Look } from '../../hlsofa/kit.js';
import { slantLeg } from '../../hlsofa/newRange.js';
import type { DesignInput, SofaDesign } from '../types.js';

type P3 = [number, number, number];

/** the sofa body's depth (a lounger runs further forward on its side) */
const BODY_D = 890;
/** heights, mm: the legs (the body's underside), the arm top, the back frame's top at the rear */
const LEG_H = 72, ARM_TOP = 615, FRAME_TOP = 790;
/** the arm: its width over the rounded top, and lower down (its front face below the top, where the seat meets it);
 *  how far its outer face tucks in at the foot; the back frame's depth at the seat */
const ARM_W = 194, ARM_IN = 160, TUCK = 24, FRAME_D = 125;
/** the seat front is set back this far behind the arm fronts; the back cushions' lean (degrees) and thickness, and
 *  where their bottom front edge meets the seat (from the wall) */
const SEAT_IN = 30, LEAN = 12, BACK_T = 170, BACK_FRONT = 300;
/** gap between cushions */
const GAP = 8;
/** how the filled parts puff (PD, 9 Nov 2026: the photos show puff): each seat panel crowns across its width on its top
 *  and tall front, pinched at its seams, its foot flat on the base; the back cushions are full with the tufts sunk in; the arms are padded along their length and their
 *  fronts rounded over deeply (a dome on the arm front creased against its rounding, so it is left out) */
const SEAT_CROWN = 15, LOUNGER_CROWN = 12, BACK_CROWN = 18, ARM_CROWN = 12;

/** a seat's side outline (z toward the room, y up): its front a tall tight face from the base up, rounded over at the top
 *  into a soft crest just behind the edge (the stated seat height), the top falling a little toward the back cushions
 *  (`rake` mm at the back, none on the lounger) */
function seatOutline(zF: number, seatTop: number, rake: number): [number, number][] {
  const pts: [number, number][] = [[FRAME_D, LEG_H], [zF - 14, LEG_H], [zF, LEG_H + 140], [zF, seatTop - 14], [zF - 150, seatTop], [zF - 320, seatTop - rake * 0.25],
    [BACK_FRONT + 30, seatTop - rake * 0.75], [FRAME_D, seatTop - rake]];
  return rounded(pts, [0, 30, 300, 58, 260, 260, 200, 0]);
}
/** the arm's front-view outline: a padded top rounded over (more on the outside), wider than the front lower down (its
 *  inner face leaning out over the seat toward the top), the outer face tucking in toward the foot; kept convex so its
 *  front can dome like a padded arm's; `side` +1 for the right arm */
function armOutline(side: 1 | -1, W: number): [number, number][] {
  const xo = side * (W / 2), x = (u: number) => xo - side * u, flareTop = ARM_TOP - 100;
  const pts: [number, number][] = [[x(ARM_IN), LEG_H], [x(TUCK), LEG_H]];
  for (let k = 1; k <= 5; k++) { const t = k / 5; pts.push([x(TUCK * (1 - t) ** 1.7), LEG_H + t * (flareTop - LEG_H)]); }
  pts.push([xo, ARM_TOP], [x(ARM_W), ARM_TOP]);
  // the inner face, leaning out over the seat toward the top: straight up past the seat, then easing out under the top
  for (let k = 1; k <= 6; k++) { const t = k / 6; pts.push([x(ARM_W - (ARM_W - ARM_IN) * t ** 1.6), ARM_TOP - 60 - t * (ARM_TOP - 60 - 420)]); }
  const r = pts.map((_, i) => (i === 0 ? 30 : i === 1 ? 50 : i === 7 ? 72 : i === 8 ? 50 : 0));
  return rounded(pts, r);
}
function arm(side: 1 | -1, W: number, z1: number, look: Look): Part {
  return profiled(armOutline(side, W), 'z', [0, z1], look, 50, undefined, { crown: ARM_CROWN });
}

/** the slim back frame the cushions lean on, between the arms: its front leaning back with the cushions, its top rounded */
function backFrame(xa: number, xb: number, look: Look): Part {
  return profiled(rounded([[0, LEG_H], [FRAME_D, LEG_H], [FRAME_D, 440], [48, FRAME_TOP], [0, FRAME_TOP]], [0, 0, 0, 26, 22]), 'x', [xa, xb], look, 26);
}

/** a fixed back cushion between x a and b, leaning back on the frame from the seat to the top H: buttonless tufting, a
 *  soft crease across it about half way down with two dimples a third apart, and a short pleat up from each dimple */
function backCushion(a: number, b: number, seatTop: number, H: number, look: Look): Part {
  const th = (LEAN * Math.PI) / 180, w = b - a, d = BACK_T, bottom = seatTop - 70;
  const h = ((H - bottom) - d * Math.sin(th)) / Math.cos(th);
  const cy = (H + bottom) / 2, cz = BACK_FRONT - (h / 2) * Math.sin(th) - (d / 2) * Math.cos(th);
  // the tuft line on the face, mm up from the cushion's centre (44% down from its top)
  const ty = h / 2 - 0.48 * h, at: [number, number][] = [];
  const tufts: Tufting[] = [{ face: 'front', at: [[-w / 6, ty], [w / 6, ty]], depth: 24, radius: 42 }];
  for (let x = -w * 0.46; x <= w * 0.46 + 1; x += 12) at.push([x, ty]);
  tufts.push({ face: 'front', at, depth: 6, radius: 18 });
  const pleat: [number, number][] = [];
  for (const sx of [-1, 1]) for (let k = 1; k <= 9; k++) pleat.push([(sx * w) / 6, ty + k * 11]);
  tufts.push({ face: 'front', at: pleat, depth: 3.2, radius: 22 });
  return block(a, cy - h / 2, cz - d / 2, w, h, d, look, { r: 34, crown: BACK_CROWN, rot: [-LEAN, 0, 0], tufts });
}

/** a short tapered round leg in the wooden finish */
const leg = (x: number, z: number, look: Look) => taperedLeg(x, z, LEG_H, 54, 40, look);
const legLook = (look: Look) => ({ leg: look.leg, legFinish: look.legFinish, legWood: look.legWood });

/** the sofa: 1, 2 or 3 seats, with a lounger on the left (-x) or right (+x) when the config says so */
function sofa({ config, size, look, spec }: DesignInput): Part[] {
  const { w: W, d: D, h: H } = size, parts: Part[] = [], seatTop = spec.seat_h;
  const lounger = config.includes('lounger') ? (config.endsWith('_l') ? -1 : 1) : 0, D0 = lounger ? BODY_D : D;
  const n = config.startsWith('1s') ? 1 : config.startsWith('2s') ? 2 : 3;
  const x0 = -W / 2, x1 = W / 2;
  // back cushions: one a seat, and one more over the lounger, equal across between the arms
  const backs = split(x0 + ARM_IN + 2, x1 - ARM_IN - 2, n + (lounger ? 1 : 0), GAP);
  // the lounger: one seat and its arm wide, out to the cushion seam
  const Lw = lounger ? ARM_IN + (backs[0][1] - backs[0][0]) + GAP / 2 + 2 : 0;
  // the arms: the full arm on a plain side; on the lounger's side the arm stays at the back, sitting on the lounger
  for (const side of [-1, 1] as const) parts.push(arm(side, W, side === lounger ? D0 - 25 : D0, look));
  parts.push(backFrame(x0 + ARM_IN + 1, x1 - ARM_IN - 1, look));
  // the bench seat between the arms (or between the arm and the lounger), sewn across into one panel a seat: each panel
  // from the base up, crowned across its width on its top and tall front and pinched at its seams
  const sa = lounger < 0 ? x0 + Lw + 2 : x0 + ARM_IN + 2, sb = lounger > 0 ? x1 - Lw - 2 : x1 - ARM_IN - 2;
  const bench = seatOutline(D0 - SEAT_IN, seatTop, 30);
  for (const [a, b] of split(sa, sb, n, 1)) parts.push(profiled(bench, 'x', [a, b], look, 34, undefined, { crown: SEAT_CROWN }));
  // the lounger: one long backless seat from the back to its front, crowned across, the arm on its side sitting on it
  if (lounger) {
    const la = lounger < 0 ? x0 : x1 - Lw + 2;
    parts.push(profiled(seatOutline(D, seatTop, 8), 'x', [la, la + Lw - 2], look, 40, undefined, { crown: LOUNGER_CROWN }));
  }
  for (const [a, b] of backs) parts.push(backCushion(a, b, seatTop, H, look));
  // legs under the arms, set in from the corners; on an L shape also at the lounger's front and where the seat meets it
  const ix = 100, iz = 70, legs: [number, number][] = [[x0 + ix, iz], [x1 - ix, iz]];
  if (!lounger) legs.push([x0 + ix, D0 - iz], [x1 - ix, D0 - iz]);
  else {
    const out = lounger < 0 ? x0 : x1, inner = lounger < 0 ? x0 + Lw : x1 - Lw, s = -lounger;
    legs.push([lounger < 0 ? x1 - ix : x0 + ix, D0 - iz], [inner + s * 70, D0 - iz], [out + s * ix, D - iz], [inner - s * ix, D - iz]);
  }
  for (const [x, z] of legs) parts.push(leg(x, z, look));
  return parts;
}

/** the ottoman: a soft square pouf welted round its top and down its four corners, on slightly splayed tapered legs.
 *  The welts run on the block's rounded edges at 45 degrees, where block() draws them (mesh.ts softBoxMesh: each face
 *  sits `crown` in at its edges and swells to the full size in the middle, its edges rounded over `r`). */
function ottoman({ size, look }: DesignInput): Part[] {
  const { w: W, d: D, h: H } = size, legH = 95, R = 80, CROWN = 24, parts: Part[] = [], welt = shade(look.fabric, 0.84);
  const bh = H - legH, cy = legH + bh / 2, cz = D / 2;
  parts.push(block(-W / 2, legH, 0, W, bh, D, look, { r: R, crown: CROWN }));
  const c = Math.min(CROWN, W / 4, bh / 4, D / 4), half = [W / 2 - c, bh / 2 - c, D / 2 - c];
  const r = Math.min(R, ...half.map((v) => v - 0.1)), inner = half.map((v) => v - r), k = 0.707 * r;
  // round the top, its corners round the block's own
  const ring: P3[] = [], yTop = cy + inner[1] + k;
  for (const [sx, sz, a0] of [[1, 1, 0], [-1, 1, 90], [-1, -1, 180], [1, -1, 270]] as const)
    for (let j = 0; j <= 4; j++) { const a = ((a0 + (j / 4) * 90) * Math.PI) / 180; ring.push([sx * inner[0] + k * Math.cos(a), yTop, cz + sz * inner[2] + k * Math.sin(a)]); }
  ring.push(ring[0]);
  parts.push(tube(ring, 7, { color: welt, finish: 'fabric', fabric: look.kind }));
  // down each corner: from the top welt over the rounded corner, straight down the corner's edge, and a little way
  // round under it at the foot
  for (const [sx, sz] of [[1, 1], [-1, 1], [-1, -1], [1, -1]] as const) {
    const at = (rh: number, y: number): P3 => [sx * (inner[0] + rh * 0.707), y, cz + sz * (inner[2] + rh * 0.707)], path: P3[] = [];
    for (let j = 4; j >= 0; j--) { const f = ((j / 4) * Math.PI) / 4; path.push(at(r * Math.cos(f), cy + inner[1] + r * Math.sin(f))); }
    for (let j = 1; j <= 6; j++) path.push(at(r, cy + inner[1] - (j / 6) * 2 * inner[1]));
    for (let j = 1; j <= 2; j++) { const f = ((j / 4) * Math.PI) / 4; path.push(at(r * Math.cos(f), cy - inner[1] - r * Math.sin(f))); }
    parts.push(tube(path.map(([x, y, z]) => [x - sx * 1.2, y, z - sz * 1.2] as P3), 6, { color: welt, finish: 'fabric', fabric: look.kind }));
  }
  // tapered legs splayed out along the diagonal, near the corners
  for (const [sx, sz] of [[1, 1], [-1, 1], [-1, -1], [1, -1]] as const)
    parts.push(slantLeg(sx * (W / 2 - 78), cz + sz * (D / 2 - 78), legH, sx * 7, sz * 7, 58, 44, legLook(look)));
  return parts;
}

export const yolo: SofaDesign = {
  spec: {
    id: 'yolo', name: 'Yolo', maker: 'Sleepyhead', families: ['HLS-FUR-0101-000103'],
    legs: { leg: '#8c5a2b', legFinish: 'satin', wood: true }, seat_h: 480,
    sizes: {
      '1s': { w: 840, d: 890, h: 890 }, '2s': { w: 1370, d: 890, h: 890 }, '3s': { w: 1905, d: 890, h: 890 },
      '3s_lounger_l': { w: 2440, d: 1600, h: 890 }, '3s_lounger_r': { w: 2440, d: 1600, h: 890 },
      ottoman: { w: 530, d: 530, h: 460 },
    },
    source: "store page: 89 x 84 x 89 cm for the 1 seater (read as 84 wide, 89 deep, 89 high, as the maker gives 83.5 wide), seat 48 cm; the maker's 190.5 x 90.5 x 89 cm for the 3 seater and 137 cm wide for the 2 seater, 89 cm deep as the store states; the L shape 244 x 160 x 89 cm (a 175 cm three seat part and a 69 cm lounger, as a retailer breaks it down, which keeps its four back cushions equal as the photos show, where the maker's own 262.5 cm would not); the ottoman 53 x 53 x 46 cm as a retailer states, which its corner photo bears out; arm, leg and back heights measured off the photos",
    fallback: { hex: '#485533', kind: 'linen' },
  },
  build: (o) => (o.config === 'ottoman' ? ottoman(o) : sofa(o)),
};
