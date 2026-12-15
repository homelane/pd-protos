// SKU Creator V3: the wardrobe's layer model (PD, 13 Dec 2026: "add the wardrobes with their internals next. Structure has
// to be done very well, but wardrobes are very different from kitchen units or living room units").
//
// A kitchen unit is one box with its front. A wardrobe is a run: boxes side by side on a plinth (hinged, loop W2) or two or
// three boxes bolted behind sliding doors (W3), a loft over each box (W1, on the wardrobe), its fronts' type (WF), and the
// internals of each box laid by purpose (WI). So its layers, in the order they get decided:
//   the run       hinged or sliding; its width, height and depth; how many shutters (hinged) or doors (sliding); the loft
//   1 material    the box board and the back (the same six boards as the kitchen, src/rules/materials.mjs)
//   2 facade      each box's fronts (shutters, external drawers, open) and style; a sliding wardrobe's doors inset or overlay
//   3 front type  laminate, acrylic, PU, membrane, mirror, glass in an aluminium frame (WF), then the shade
//   4 internals   each box's purpose (src/rules/internals.mjs PURPOSES), then any bay changed by hand (top, drop, drawers,
//                 what goes under), each refused with why where it won't go (src/internals.mjs specFits)
// SpaceCraft's composer (engine/layers.mjs composeWardrobe, from engine/v3) puts it together; this file says what each layer
// offers and how a run is split into boxes, so V3's page and SpaceCraft never disagree.
import { LOOPS } from './loop.mjs';
import { WARD } from './rules/wardrobe.mjs';
import { LOFT } from './rules/loft.mjs';
import { SLIDE } from './rules/sliding.mjs';
import { PURPOSES, TOPS, DROPS, UNDERS, SPLITS, LIFT_MAKERS, INT } from './rules/internals.mjs';
export { PURPOSES, TOPS, DROPS, UNDERS, SPLITS, LIFT_MAKERS };

export const WARDROBE_MODEL_VERSION = 'WM.2026-12-13.1';
export const WARDROBES = [
  { id: 'hinged', label: 'Hinged wardrobe', about: 'Boxes side by side on a 100 mm plinth, hinged shutters, a loft over each if wanted', loops: ['W2', 'WF', 'WI', 'W1'] },
  { id: 'sliding', label: 'Sliding wardrobe', about: 'Two or three boxes bolted together behind sliding doors, a loft over each if wanted', loops: ['W3', 'WF', 'WI', 'W1'] },
];
export const WARDROBE_BY_ID = new Map(WARDROBES.map((w) => [w.id, w]));

// ---- the run of a hinged wardrobe, in boxes. Rule (assumed, the way HomeLane's wardrobes are drawn: every shutter of a run
// the same width): the run's width shared equally among its shutters; the boxes take two shutters each, and one box takes
// one where the count is odd, at the end the person picks (the right by default). Each box must be within what its layout
// is made at (data/wardrobe-layouts.json: one shutter 300 to 600, two 700 to 1,200), so a run's shutter count is offered only
// where every box holds.
export const RUN = { equalShutters: true, oddAt: 'R', src: 'assumed' };
const W2L = () => LOOPS.W2.layouts();
const range = (key) => { const L = W2L().find((l) => l.key === key); return [L.widths.min, L.widths.max]; };
/** the boxes a hinged run of width W with n shutters is split into: [{ x, w, doors }] or { why } */
export function hingedBoxes(W, n, oddAt = RUN.oddAt) {
  if (!(n >= 1)) return { why: 'at least one shutter' };
  const pairs = Math.floor(n / 2), odd = n % 2, s = W / n;
  const [s0, s1] = range('S'), [d0, d1] = range('(S|S)');
  if (odd && (s < s0 || s > s1)) return { why: `a shutter of ${Math.round(s)} mm: one shutter is made ${s0} to ${s1} mm wide` };
  if (pairs && (2 * s < d0 || 2 * s > d1)) return { why: `a two-shutter box of ${Math.round(2 * s)} mm: made ${d0} to ${d1} mm wide` };
  const doors = [...Array(pairs).fill(2)];
  if (odd) oddAt === 'L' ? doors.unshift(1) : doors.push(1);
  // widths to the millimetre, the odd millimetres on the first boxes
  const ws = doors.map((d) => Math.floor(s * d)); let left = W - ws.reduce((a, b) => a + b, 0);
  for (let i = 0; left > 0; i = (i + 1) % ws.length, left--) ws[i]++;
  let x = 0; return doors.map((d, i) => { const b = { x, w: ws[i], doors: d }; x += ws[i]; return b; });
}
/** the shutter counts a hinged run of width W can have, each with its boxes or why not */
export function shutterCounts(W) {
  const out = [];
  for (let n = 1; n <= 8; n++) { const b = hingedBoxes(W, n); out.push({ value: n, label: `${n} shutter${n > 1 ? 's' : ''}`, ok: !b.why, why: b.why ? [b.why] : [], boxes: b.why ? null : b }); }
  return out;
}
/** the run widths a hinged wardrobe is offered at: from one shutter's least to eight shutters' most */
export const hingedRange = () => [range('S')[0], range('S')[1] * 8];

/** a box's own fronts: the W2 layouts with its shutter count, and the open ones (no shutter) in its place; the side shutter
 *  (SS, a shallow piece screwed to the wardrobe beside it) is not a box of the run */
export function boxLayouts(doors) {
  const one = (k) => /^(\[[D/]+\])?S$/.test(k), two = (k) => /^(\[[D/]+\])?\(S\|S\)$/.test(k), open = (k) => /O$/.test(k);
  return W2L().filter((l) => (doors === 1 ? one(l.key) : two(l.key)) || open(l.key)).map((l) => ({ key: l.key, label: l.label, widths: [l.widths.min, l.widths.max], depths: l.widths.d, openings: Object.keys(l.openings) }));
}
/** the sliding wardrobe's layouts (two or three doors), each with its width range */
export const slidingLayouts = () => LOOPS.W3.layouts().map((l) => ({ key: l.key, label: l.label, widths: [l.widths.min, l.widths.max], openings: Object.keys(l.openings) }));

// ---- the sizes
export const HEIGHTS = WARD.heights;               // the box on the 32 mm grid, on its 100 mm plinth
export const HEIGHT_STD = 2000;                    // 2,100 overall: what nearly every home bought (src/rules/wardrobe.mjs)
export const PLINTH = WARD.plinth.h;
export const DEPTHS = { hinged: WARD.depths.standard, sliding: SLIDE.depths };
export const LOFT_HEIGHTS = LOFT.heights.filter((h) => h <= 912);   // a loft over a wardrobe, up to 912 (the room's height decides)
export const LOFT_STD = 400;
/** a loft over a box: the W1 layout of the box's width (one shutter to 600, two above), on the wardrobe */
export function loftLayout(w) {
  const L = LOOPS.W1.layouts().filter((l) => !l.key.includes('A')), fit = L.filter((l) => w >= l.widths.min && w <= l.widths.max);
  return (fit.find((l) => l.key === (w > 600 ? '(S|S)' : 'S')) ?? fit[0])?.key ?? null;
}

// ---- the internals' choices by hand, per bay (on top of the purpose's composition)
export const BAY_KEYS = ['top', 'drop', 'drawers', 'lock', 'under'];
export const BAY_LABELS = { top: 'Top half', drop: 'Hanging drop', drawers: 'Drawers in the middle', lock: 'Top drawer locked', under: 'Bottom half', lift: 'Lift' };
export const BAY_VALUES = { top: TOPS, drop: DROPS, drawers: Object.fromEntries(Array.from({ length: INT.drawer.max + 1 }, (_, i) => [i, i ? `${i}` : 'None'])), lock: { false: 'No', true: 'Yes' }, under: UNDERS, lift: LIFT_MAKERS };
export const WLABELS = { kind: 'Kind', W: 'Width', H: 'Height', D: 'Depth', doors: 'Shutters', slide: 'Doors', opening: 'Doors sit', oddAt: 'The one-shutter box', loft: 'Loft', loftH: 'Loft height', purpose: 'Purpose' };
