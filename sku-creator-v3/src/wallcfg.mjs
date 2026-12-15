// SKU Creator V3, loops K7 to K11: a wall unit configuration turned into what the builder reads (pure: the loops and the
// page share it). c = { layout, opening, maker, H, W, hand, shelves }.
import { WALL, WALL_RULES, LIFT } from './rules/kitchen-wall.mjs';
import { widthsFor } from './rules/kitchen-base.mjs';

const OPEN = ['O', 'OM'];
export const isOpen = (key) => OPEN.includes(key);
/** the widths a wall layout is made at: its range as sold, 1 mm steps; the microwave's unit at 600 only */
export const widthsOf = (L) => (L.key === 'OM' ? { kind: 'standard', list: [WALL.microwave.W], min: WALL.microwave.W, max: WALL.microwave.W, step: 1, usual: [WALL.microwave.W] }
  : L.widths ? { kind: 'range', min: L.widths.min, max: L.widths.max, step: 1, usual: L.widths.usual } : widthsFor(L.key, WALL_RULES));
export const heightsOf = (L) => (L.key === 'OM' ? WALL.microwave.heights : L.key === 'TT' ? LIFT.heights.bifold : ['T', 'TA'].includes(L.key) ? LIFT.heights.stay.filter((h) => h <= (L.key === 'TA' ? 368 : 400)) : WALL.heights);
/** the base box's rules with the wall box's sizes and this layout's own width range */
export const rulesOf = (L) => { const w = widthsOf(L), key = L.key;
  return { ...WALL_RULES, box: { ...WALL_RULES.box, heights: heightsOf(L) }, widths: { ...WALL_RULES.widths, shutter: { ...WALL_RULES.widths.shutter, [key]: [w.min, w.max] } }, open: { ...WALL_RULES.open, widths: key === 'O' ? [w.min, w.max] : WALL_RULES.open.widths } }; };
export function cfgOf(c, extra = {}) {
  const open = isOpen(c.layout);
  return { W: c.W, H: c.H, opening: c.opening, maker: c.maker, top: 'full', wall: true, D: WALL.D, hand: c.hand ?? 'L', shelves: c.shelves ?? 0,
    ...(open ? { back: 'none', backRails: true, openBack: true } : {}), ...(c.aqua ? { back: 'none', backRails: true, bottom: 'rear', noShelves: true, shelves: 0 } : {}), ...extra };
}
