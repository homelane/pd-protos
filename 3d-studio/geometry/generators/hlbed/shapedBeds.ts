// The Savannah range's shaped headboards: Halo (an arch), Maximus (strapped cushions in a dark frame), Yang (a
// sunburst of pleats, head and foot) and Apex (a low winged shell on metal legs). Sarom Savannah velvet over 18 mm MR
// ply, 1600 x 2100 as the queen. Each design is drawn to its store photos; proportions the page does not state
// (thicknesses, seam lines, button and strap positions) are measured off those photos.
import { cylinder, extrude, type Part } from '../../ir.js';
import { profiled, rounded, shade, split, type Look } from '../hlsofa/kit.js';
import { dressing, padded, plinth, type BedDesignFn } from './kit.js';

/** covered buttons pressed into a flat upright face at depth z, each in a faint dimple ring */
function faceButtons(points: [number, number][], z: number, look: Look): Part[] {
  const soft = { finish: 'fabric' as const, fabric: look.kind };
  return points.flatMap(([x, y]) => [
    cylinder(22, 10, [x, y, z], { axis: 'z', color: shade(look.fabric, 0.7), ...soft }),
    cylinder(64, 4, [x, y, z - 1], { axis: 'z', top: 30, color: shade(look.fabric, 0.86), ...soft }),
  ]);
}

/**
 * Halo. Store page: 2100 x 1600 x 350, headboard 900, storage 2070 x 1590 x 225. From the photos: a headboard the
 * full width, its top flat across the middle and rounded down each side in a large elliptical corner (about 440 across
 * and nearly the whole height above the mattress), about 110 thick with fully rounded edges, three covered buttons in a
 * row just above the pillows (on the queen the outer two about 420 off the centre); a soft storage box with large
 * rounded corners, its faces filled out and its corners standing a little proud as if stuffed, the mattress sunk into
 * its rim.
 */
const halo: BedDesignFn = (c) => {
  const { w: W, d: D, h: H, look } = c, base = c.spec.bed_h ?? 350, t = 110, a = W / 2, rx = 440, ry = 360;
  // the outline: straight sides, a quarter ellipse at each top corner, flat between
  const corner = (sx: 1 | -1) => Array.from({ length: 19 }, (_, k): [number, number] => {
    const f = ((sx > 0 ? k : 18 - k) / 18) * (Math.PI / 2);
    return [sx * (a - rx + rx * Math.cos(f)), H - ry + ry * Math.sin(f)];
  });
  const outline: [number, number][] = [[-a, 0], [a, 0], ...corner(1), ...corner(-1)];
  const by = H - 130, bx = W * 0.2625, post = 150, bulge = 7, deck = base - 40;
  return [
    profiled(outline, 'z', [0, t], look, 48),
    ...faceButtons([[-bx, by], [0, by], [bx, by]], t, look),
    // the box set in a little all round, so the corner posts can stand proud of its faces
    plinth(-a, a, t, D, 10, 24),
    padded(-a + bulge, 10, t, W - 2 * bulge, base - 10, D - t - bulge, look, { r: 60, crown: 9 }),
    ...[-1, 1].flatMap((sx) => [t, D - post].map((z) => padded(sx < 0 ? -a : a - post, 10, z, post, base - 10, post, look, { r: 68, crown: 0 }))),
    // the pillows lie low, as photographed, so the arch and its buttons show above them
    ...dressing({ ...c, h: deck + 190 + 12 + 230 }, -a + 35, a - 35, t, D - 35, deck),
  ];
};

/** the frame's dark charcoal, the same in every photo whatever the cushions' fabric; darker still under a dark fabric */
const CHARCOAL = '#4a4745', STRAP = '#383533';
const lum = (hex: string) => [1, 3, 5].reduce((s, i, k) => s + parseInt(hex.slice(i, i + 2), 16) * [0.3, 0.59, 0.11][k], 0);

/**
 * Maximus. Store page: 2100 x 1600 x 350; inner headboard 1600 x 1010, outer headboard 1700 x 1110. From the photos:
 * the outer headboard is two dark charcoal panels side by side, their top corners rounded; on them hang two plump
 * cushions in the chosen fabric, 1600 across together and 100 below the frame's top, each held by two dark straps
 * looped over the frame's top edge (at 0.18 and 0.69 of the half width from the centre); a plain upholstered storage
 * box in the chosen fabric, 1600 wide, with well rounded corners.
 */
const maximus: BedDesignFn = (c) => {
  const { w: W, d: D, h: H, look } = c, base = c.spec.bed_h ?? 350, a = W / 2;
  const s = 5, F = 60, b = 18, yT = H - s, cz = s + F + s, ct = 110, hb = cz + ct, bw = W - 100, inH = H - 100;
  const dark = lum(look.fabric) < lum(CHARCOAL) * 1.25 ? shade(look.fabric, 0.7) : CHARCOAL;
  const strapTone = dark === CHARCOAL ? STRAP : shade(dark, 0.8);
  // a strap's side profile: a band s thick laid over the frame's rounded top edge, down its front behind the cushion
  const arc = (cu: number, cv: number, r: number, f0: number, f1: number): [number, number][] =>
    Array.from({ length: 7 }, (_, k) => { const f = ((f0 + ((f1 - f0) * k) / 6) * Math.PI) / 180; return [cu + r * Math.cos(f), cv + r * Math.sin(f)]; });
  const yLo = inH - 60, yBack = yT - 70;
  const strap: [number, number][] = [
    [s + F + s, yLo], ...arc(s + F - b, yT - b, b + s, 0, 90), ...arc(s + b, yT - b, b + s, 90, 180), [0, yBack],
    [s, yBack], ...arc(s + b, yT - b, b, 180, 90), ...arc(s + F - b, yT - b, b, 90, 0), [s + F, yLo],
  ];
  return [
    // the two dark panels of the outer headboard, a hairline apart at the centre
    ...[[-a, -3], [3, a]].map(([x0, x1]) => profiled(rounded([[x0, 0], [x1, 0], [x1, yT], [x0, yT]], [0, 0, 55, 55]), 'z', [s, s + F], look, b, dark)),
    // the two cushions, from behind the box up to 1010
    ...split(-bw / 2, bw / 2, 2, 12).map(([x0, x1]) => padded(x0, base - 80, cz, x1 - x0, inH - (base - 80), ct, look, { r: 45, crown: 16 })),
    ...[-0.69, -0.18, 0.18, 0.69].map((f) => profiled(strap, 'x', [f * a - 21, f * a + 21], look, 1.5, strapTone)),
    plinth(-bw / 2, bw / 2, hb, D, 14, 24),
    padded(-bw / 2, 14, hb, bw, base - 14, D - hb, look, { r: 45, crown: 4 }),
    ...dressing(c, -bw / 2 + 35, bw / 2 - 35, hb, D - 35, base - 20),
  ];
};

/**
 * A sunburst of pleats across a flat upright face (Yang's headboard and the foot of its box): seven pleats parted by
 * six seams, each seam a straight line from `bot` (fractions of the half width, at y0) out to `top` (at y1), so the
 * pleats fan up and out from the bottom centre, the outer two running off the sides. Each pleat is cut to its own
 * outline and rounded over, so the seams read as soft grooves.
 */
export function sunburst(a: number, y0: number, y1: number, bot: number[], top: number[], z0: number, z1: number, look: Look): Part[] {
  const xb = [...bot].reverse().map((f) => -f * a).concat(bot.map((f) => f * a)), xt = [...top].reverse().map((f) => -f * a).concat(top.map((f) => f * a));
  const g = 3;
  return Array.from({ length: 7 }, (_, i) => {
    const lb = i === 0 ? -a : xb[i - 1] + g, lt = i === 0 ? -a : xt[i - 1] + g;
    const rb = i === 6 ? a : xb[i] - g, rt = i === 6 ? a : xt[i] - g;
    return profiled(rounded([[lb, y0], [rb, y0], [rt, y1], [lt, y1]], 12), 'z', [z0, z1], look, 20);
  });
}

/**
 * Yang. Store page: 2100 x 1600 x 350, headboard 1010, storage 2070 x 1590 x 225. From the photos: a rectangular
 * headboard the full width, its face a sunburst of seven pleats (the seams meet the top edge at 0.12, 0.37 and 0.69
 * of the half width each side of the centre and lean in toward the bottom), on a storage box whose foot carries the
 * same fan, steeper as the box is low.
 */
const yang: BedDesignFn = (c) => {
  const { w: W, d: D, h: H, look } = c, base = c.spec.bed_h ?? 350, a = W / 2, back = 30, hb = 100, foot = 60;
  return [
    padded(-a, 0, 0, W, H, back, look, { r: 10, crown: 0, color: shade(look.fabric, 0.82) }),
    ...sunburst(a, base - 60, H, [0.09, 0.22, 0.32], [0.117, 0.372, 0.69], back, hb, look),
    plinth(-a, a, hb, D, 14, 24),
    padded(-a, 14, hb, W, base - 14, D - foot - hb + 10, look, { r: 22, crown: 2 }),
    padded(-a + 20, 14, D - foot - 2, W - 40, base - 34, 20, look, { r: 6, crown: 0, color: shade(look.fabric, 0.82) }),
    ...sunburst(a, 14, base, [0.08, 0.235, 0.35], [0.12, 0.375, 0.695], D - foot + 18, D, look),
    // the pillows reach about halfway up the headboard above the mattress, as photographed, so the fan shows
    ...dressing({ ...c, h: base - 20 + 190 + 12 + 260 }, -a + 35, a - 35, hb, D - 35, base - 20),
  ];
};

/**
 * Apex. Store page: 2100 x 1600 x 350, headboard 1010, bottom panel 150, bed height 350, no storage. From the photo:
 * a low back panel the full width whose face leans back a little; at each end a slim wing, flush with the side rail,
 * its front edge sloping from the top (just in front of the panel) down and forward to meet the rail's top about 350
 * from the wall, so the headboard wraps round the pillows; slim upholstered rails 150 deep all round the mattress,
 * standing 200 off the floor on four round black metal legs set in from the corners.
 */
const apex: BedDesignFn = (c) => {
  const { w: W, d: D, h: H, look } = c, top = c.spec.bed_h ?? 350, rail = 150, y0 = top - rail, a = W / 2;
  const rt = 50, wt = 55, bt = 110, btt = 60, zw = 350, zt = 95;
  const ring = (x0: number, z0: number, x1: number, z1: number, r: number) => rounded([[x0, z0], [x1, z0], [x1, z1], [x0, z1]], r);
  return [
    // the back panel: side profile, thicker at the bottom so its face leans back
    profiled(rounded([[0, y0], [bt, y0], [btt, H], [0, H]], [0, 0, 22, 12]), 'x', [-a + wt - 5, a - wt + 5], look, 28),
    // the wings, sitting on the rails
    ...[-1, 1].map((sx) => profiled(rounded([[0, top - 20], [zw, top - 20], [zt, H], [0, H]], [0, 30, 26, 10]), 'x', sx < 0 ? [-a, -a + wt] : [a - wt, a], look, 24)),
    // the rails all round, one upholstered frame cut to a ring in plan, its top and bottom edges rounded
    extrude({ outer: ring(-a, -D / 2, a, D / 2, 26), holes: [ring(-a + rt, -D / 2 + rt, a - rt, D / 2 - rt, 8)] }, [W, rail, D], [0, y0 + rail / 2, D / 2],
      { axis: 'y', bevel: 16, color: look.fabric, finish: 'fabric', fabric: look.kind }),
    // the deck the mattress lies on, upholstered, set into the rails
    padded(-a + rt - 2, top - 40, bt - 10, W - 2 * rt + 4, 20, D - bt - rt + 12, look, { r: 4, crown: 0, color: shade(look.fabric, 0.7) }),
    ...[[-1, 110], [1, 110], [-1, D - 110], [1, D - 110]].map(([sx, z]) => cylinder(30, y0, [sx * (a - 80), y0 / 2, z], { top: 36, color: look.leg, finish: 'metal' })),
    ...dressing(c, -a + wt + 3, a - wt - 3, bt + 4, D - rt - 3, top - 20),
  ];
};

export const SHAPED_BEDS: Record<string, BedDesignFn> = { halo, maximus, yang, apex };
