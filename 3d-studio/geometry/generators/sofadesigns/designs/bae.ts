// Bae by Sleepyhead (HomeLane Store HLS-FUR-0101-000120), modelled to the store's photos the way HomeLane's own sofas
// are (generators/hlsofa).
import type { Part } from '../../../ir.js';
import { block, legSurface, profiled, rounded, split, type Look } from '../../hlsofa/kit.js';
import type { DesignInput, SofaDesign } from '../types.js';

/** the sofa body's depth on every piece (the L's ottoman is added in front of it) */
const BODY_D = 889;
/** heights, mm: legs, the deck the seat cushions sit on, the arm top, the back frame's top (all measured off the photos) */
const LEG_H = 100, DECK = 295, ARM_TOP = 645, FRAME_TOP = 815;
/** the track arm's width, how far its outer face tucks in at the foot, the back frame's depth at the deck and at its top */
const ARM_W = 152, TUCK = 22, FRAME_D0 = 165, FRAME_D1 = 95;

/** the loose back cushion's side profile (z toward the room, y up): its back leaning on the frame, its front leaning
 *  back and bellied out like a filled cushion, its top rounded over (side photo 2, close-up photo 5). Returns the
 *  outline and the front's depth at a height. */
function backCushion(H: number) {
  const zF0 = 398, zF1 = 322, yF = H - 72;
  const front = (y: number) => { const t = Math.max(0, Math.min(1, (y - DECK) / (yF - DECK))); return zF0 - (zF0 - zF1) * t + 26 * Math.sin(Math.PI * t) ** 0.9; };
  const pts: [number, number][] = [[FRAME_D0 - 3, DECK]];
  for (let k = 0; k <= 8; k++) { const y = DECK + (k / 8) * (yF - DECK); pts.push([front(y), y]); }
  // the top, rounded over front to back
  for (let k = 1; k < 8; k++) { const a = (k / 8) * Math.PI; pts.push([217 + 105 * Math.cos(a), H - 72 + 72 * Math.sin(a) ** 0.8]); }
  pts.push([112, H - 72], [104, H - 120], [FRAME_D1 + 3, FRAME_TOP - 28], [FRAME_D0 - 3, DECK + 12]);
  return { outline: rounded(pts, pts.map((_, i) => (i === 0 ? 10 : i === 1 ? 10 : 0))), front };
}

/** a slim tapered square leg (ABS plastic, as the store page says): a trapezoid in front view, `top` wide at the frame and
 *  `foot` at the floor, its depth their mean */
function squareLeg(x: number, z: number, h: number, top: number, foot: number, look: Look): Part {
  const d = (top + foot) / 2;
  const p = profiled(rounded([[x - foot / 2, 0], [x + foot / 2, 0], [x + top / 2, h], [x - top / 2, h]], [3, 3, 2, 2]), 'z', [z - d / 2, z + d / 2], look, 5);
  return { ...p, ...legSurface(look), fabric: look.legWood ? 'wood' : undefined };
}

/** soft upholstered panels across a face, each its own pillow with a seam between (the apron's and the ottoman's
 *  stitched panels): along x on a front face at z = face (outward +z), or along z on a side face at x = face */
function panels(axis: 'x' | 'z', a0: number, a1: number, n: number, y0: number, y1: number, face: number, out: 1 | -1, look: Look, t = 40): Part[] {
  return split(a0, a1, n, 3).map(([a, b]) => axis === 'x'
    ? block(a, y0, out > 0 ? face - t : face, b - a, y1 - y0, t, look, { r: 8, crown: 6 })
    : block(out > 0 ? face - t : face, y0, a, t, y1 - y0, b - a, look, { r: 8, crown: 6 }));
}

/**
 * Bae (Sleepyhead). A plain, boxy modern sofa in a woven linen-look fabric, drawn to the store's photos (no drawings):
 * slim square track arms (about 152 wide) the full depth, about 645 high, flat on top with softly rounded edges and a
 * flat front face, their outer face tucking in toward the foot (front photos HLS-FUR-0101-000120-000-0, -010-0, -012-0,
 * -030-0, -033-0 and the 1 seater's photo 3, three quarter photo 4, the sets' photos); seats about 534 wide on every
 * piece (838 = 2 arms + 1 seat, 1372 = 2 + 2, 1905 = 2 + 3, which is how the stated widths add up); a tight back frame
 * between the arms, about 100 lower than the back cushions (side photo 2, three quarter photo 4); one loose box back
 * cushion per seat, plump and leaning back about 10 degrees, with
 * three vertical stitch lines making four channels (front photos, close-up photo 5); one loose box seat cushion per
 * seat; a front apron under the seats in stitched panels, three to a seat (front photos); four short tapered square legs
 * in dark ABS plastic set in under the arms (photos 2, 3, 4). The L shape ("4 Seater Interchangeable L Shape",
 * HLS-FUR-0101-000120-035 to -039) is the 3 seater with a loose ottoman pushed against the front of one end seat and
 * its arm, the seat's cushion running on over it as one long chaise cushion, its base stitched in panels on its front
 * and both sides, on its own four legs; the photos show it on the left, and it moves to either side.
 */
function build({ config, size, look, spec }: DesignInput): Part[] {
  const { w: W, d: D, h: H } = size, parts: Part[] = [];
  const lounger = config.includes('lounger') ? (config.endsWith('_l') ? -1 : 1) : 0, D0 = lounger ? BODY_D : D;
  const n = config.startsWith('1s') ? 1 : config.startsWith('2s') ? 2 : 3, seatTop = spec.seat_h;
  const x0 = -W / 2, x1 = W / 2;

  // the back frame between the arms: its front leans back with the cushions, its top rounded over
  parts.push(profiled(rounded([[0, LEG_H], [FRAME_D0, LEG_H], [FRAME_D0, DECK + 10], [FRAME_D1, FRAME_TOP - 28], [FRAME_D1 - 32, FRAME_TOP], [0, FRAME_TOP - 12]],
    [6, 6, 10, 30, 40, 26]), 'x', [x0 + ARM_W - 10, x1 - ARM_W + 10], look, 24));

  // track arms, full depth: the outer face plumb, tucking in toward the foot; a flat top crowned a little, edges rounded
  for (const side of [-1, 1] as const) {
    const sx = (u: number) => side * (W / 2 - u), arm: [number, number][] = [[sx(ARM_W), LEG_H], [sx(TUCK), LEG_H]];
    for (let k = 1; k <= 5; k++) { const t = k / 5; arm.push([sx(TUCK * (1 - t) ** 2), LEG_H + t * 130]); }
    arm.push([sx(0), ARM_TOP - 6], [sx(ARM_W * 0.5), ARM_TOP], [sx(ARM_W), ARM_TOP - 6]);
    const r = arm.map((_, i) => (i === 0 ? 8 : i === 1 ? 14 : i === arm.length - 3 ? 40 : i === arm.length - 1 ? 22 : 0));
    parts.push(profiled(rounded(arm, r), 'z', [0, D0], look, 30));
  }

  // the deck under the seats, hidden, and the apron in front of it: stitched panels, three to a seat
  const ia = x0 + ARM_W, ib = x1 - ARM_W;
  parts.push(block(ia - 10, LEG_H, FRAME_D0 - 10, ib - ia + 20, DECK - LEG_H, D0 - 50 - FRAME_D0, look, { r: 10, crown: 0 }));
  parts.push(...panels('x', ia + 2, ib - 2, 3 * n, LEG_H + 2, DECK + 24, D0 - 16, 1, look));

  // seat cushions, one a seat, filled and crowned on top and front. With a lounger the chaise top is L-shaped in plan,
  // one cushion in the photos: the end seat's cushion runs on from the back to the ottoman's front, and beside it over
  // the ottoman a piece the arm's width, each crowned, overlapping so the seam between them stays soft
  const seatZ = 385, seats = split(ia + 1, ib - 1, n, 4);
  seats.forEach(([a, b], i) => {
    const chaise = lounger && (lounger < 0 ? i === 0 : i === n - 1);
    parts.push(block(a, DECK, seatZ, b - a, seatTop - DECK, (chaise ? D : D0 - 6) - seatZ, look, { r: 30, crown: 20 }));
    if (!chaise) return;
    const out = lounger < 0 ? x0 + 4 : x1 - 4, armIn = lounger < 0 ? a : b, lap = 40;
    const [pa, pb] = lounger < 0 ? [out, armIn + lap] : [armIn - lap, out];
    parts.push(block(pa, DECK, D0 + 4, pb - pa, seatTop - DECK, D - D0 - 4, look, { r: 30, crown: 16 }));
  });

  // the loose back cushions, one a seat, leaning on the frame: each a filled cushion swelling across its middle, its
  // sides and top corners tucking in; on its face four full channels, each its own filled piece standing a little proud
  // and tucking in to the three stitch lines between them, which end under the top boxing as the photos show
  const bc = backCushion(H), SW = 16, BV = 36, y0 = seatTop - 30, y1 = H - 74;
  const channel = (dz: number) => {
    const pts: [number, number][] = [];
    for (let j = 0; j <= 8; j++) { const y = y0 + (j / 8) * (y1 - y0); pts.push([bc.front(y) + 7 + dz, y]); }
    for (let j = 8; j >= 0; j--) { const y = y0 + (j / 8) * (y1 - y0); pts.push([bc.front(y) - 45 + dz, y]); }
    return rounded(pts, pts.map((_, i) => (i === 0 || i === 17 ? 8 : i === 8 || i === 9 ? 22 : 0)));
  };
  for (const [a, b] of split(ia + 3, ib - 3, n, 8)) {
    parts.push(profiled(bc.outline, 'x', [a, b], look, BV, undefined, { crown: SW }));
    // where the cushion's face sits across its width: the swell falls away (1 - t^2) toward its sides
    const L = (b - a) / 2 - BV, cw = (b - a) / 4;
    for (let k = 0; k < 4; k++) {
      const t = Math.min(1, Math.abs(a + (k + 0.5) * cw - (a + b) / 2) / L);
      parts.push(profiled(channel(-SW * t * t), 'x', [a + k * cw + 0.3, a + (k + 1) * cw - 0.3], look, 12, undefined, { crown: 10 }));
    }
  }

  // the ottoman under the chaise cushion: arm and seat wide, pushed against the sofa's front, stitched in panels
  if (lounger) {
    const [a, b] = lounger < 0 ? [x0 + 4, seats[0][1]] : [seats[n - 1][0], x1 - 4], f = D - 16, z0 = D0 + 2;
    parts.push(block(a + 30, LEG_H, z0, b - a - 60, DECK - LEG_H, f - z0 - 30, look, { r: 10, crown: 0 }));
    parts.push(...panels('x', a, b, 3, LEG_H + 2, DECK + 24, f, 1, look));
    parts.push(...panels('z', z0, f - 40, 3, LEG_H + 2, DECK + 24, a, -1, look), ...panels('z', z0, f - 40, 3, LEG_H + 2, DECK + 24, b, 1, look));
    for (const x of [a + 55, b - 55]) for (const z of [z0 + 55, f - 55]) parts.push(squareLeg(x, z, LEG_H + 4, 64, 46, look));
  }

  // short tapered square legs, set in under the arms
  for (const side of [-1, 1]) for (const z of [75, D0 - 85]) parts.push(squareLeg(side * (W / 2 - 110), z, LEG_H + 4, 64, 46, look));
  return parts;
}

export const bae: SofaDesign = {
  spec: {
    id: 'bae', name: 'Bae', maker: 'Sleepyhead', families: ['HLS-FUR-0101-000120'],
    legs: { leg: '#221c19', legFinish: 'satin' }, seat_h: 440,
    sizes: {
      '1s': { w: 838, d: 889, h: 914 }, '2s': { w: 1372, d: 889, h: 914 }, '3s': { w: 1905, d: 889, h: 914 },
      '3s_lounger_l': { w: 1905, d: 1524, h: 914 }, '3s_lounger_r': { w: 1905, d: 1524, h: 914 },
    },
    source: 'store page: 35 x 33 x 36 in for the 1 seater, 1372 and 1905 wide for the 2 and 3 seater, 889 deep and 914 high; the 1 seater read as 838 wide and 889 deep and every piece 889 deep, as the photos show; seat about 440 high (to the cushion crown), and the L shape\'s ottoman about 635 deep (1524 overall), measured off the photos',
    fallback: { hex: '#485362', kind: 'linen' },
  },
  build,
};
