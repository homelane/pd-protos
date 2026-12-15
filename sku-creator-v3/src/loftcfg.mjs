// SKU Creator V3, loop W1: a loft configuration turned into what the builder reads (pure: the loop and the page share it).
// c = { layout, opening, maker, H, W, D, on: 'wardrobe' | 'wall', top: 0 | 100..300, hand, shelves }.
import { LOFT, LOFT_RULES } from './rules/loft.mjs';

export const widthsOf = (L) => ({ kind: 'range', min: L.widths.min, max: L.widths.max, step: 1, usual: L.widths.usual });
export const heightsOf = () => LOFT.heights;
export const rulesOf = (L) => { const w = widthsOf(L); return { ...LOFT_RULES, widths: { ...LOFT_RULES.widths, shutter: { ...LOFT_RULES.widths.shutter, [L.key]: [w.min, w.max] } } }; };
/** the fronts at this loft's top filler: each shutter that much shorter, the filler over them across the whole width */
export function shaped(L, c) {
  const o = L.openings[c.opening] ?? Object.values(L.openings)[0], tf = c.top ?? 0;
  const fronts = o.fronts.map((f) => (tf ? { ...f, h: `${f.h}-${tf}` } : f));
  if (tf) fronts.push({ name: 'Top filler', type: 'F', kind: 'filler', w: 'W-2', h: `${tf}-1`, x: '1', z: `H-${tf}` });
  return { ...L, openings: { [c.opening]: { ...o, fronts } } };
}
export const cfgOf = (c) => ({ W: c.W, H: c.H, D: c.D, opening: c.opening, maker: c.maker, top: 'full', wall: true, back: 'none', backRails: true, loft: { on: c.on, top: c.top ?? 0 }, hand: c.hand ?? 'L', shelves: c.shelves ?? 0 });
