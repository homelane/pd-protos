// SKU Creator V3, loop K12: a tall unit configuration turned into what the builder reads (pure: the loop and the page share
// it). c = { layout, opening, maker, H, W, hand, shelves }.
import { TALL, TALL_RULES } from './rules/kitchen-tall.mjs';

export const PANTRY = ['S', '(S|S)', 'A', '(A|A)'];
export const isHousing = (key) => !PANTRY.includes(key);
export const widthsOf = (L) => (L.widths.min === L.widths.max ? { kind: 'standard', list: [L.widths.min], min: L.widths.min, max: L.widths.max, step: 1, usual: [L.widths.min] } : { kind: 'range', min: L.widths.min, max: L.widths.max, step: 1, usual: L.widths.usual });
export const heightsOf = (L) => (L.key === 'S' ? [...TALL.mid, ...TALL.heights] : TALL.heights);
export const rulesOf = (L) => { const w = widthsOf(L); return { ...TALL_RULES, box: { ...TALL_RULES.box, heights: heightsOf(L) }, widths: { ...TALL_RULES.widths, shutter: { ...TALL_RULES.widths.shutter, [L.key]: [w.min, w.max] } } }; };
/** a single shutter's G-profile on the side away from its hinge: Nucleus's Left as read, its Right moved over 36 mm */
export function shaped(L, c) {
  const o = L.openings[c.opening] ?? Object.values(L.openings)[0];
  if (c.opening !== 'G-profile' || !['S', 'A'].includes(L.key) || (c.hand ?? 'L') === 'L') return { ...L, openings: { [c.opening]: o } };
  return { ...L, openings: { [c.opening]: { ...o, code: o.code.replace('Left', 'Right'), fronts: o.fronts.map((f) => ({ ...f, x: '1+36' })) } } };
}
export const cfgOf = (c) => ({ W: c.W, H: c.H, opening: c.opening, maker: c.maker, top: 'full', hand: c.hand ?? 'L', shelves: c.shelves ?? 0, tall: { fixedMid: PANTRY.includes(c.layout) } });
