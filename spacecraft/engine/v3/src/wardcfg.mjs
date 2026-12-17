// SKU Creator V3, loop W2: a hinged wardrobe configuration turned into what the builder reads (pure: the loop and the page
// share it). c = { layout, opening, maker, H, W, D, hand }. The box and its
// fronts only: what goes inside is the internals layer's (src/internals.mjs; PD, 11 Dec 2026: "internal separately through a
// new logic").
import { WARD, WARD_RULES } from './rules/wardrobe.mjs';

export const isOpenL = (key) => key.endsWith('O');
export const widthsOf = (L) => ({ kind: 'range', min: L.widths.min, max: L.widths.max, step: 1, usual: L.widths.usual });
export const heightsOf = () => WARD.heights;
export const depthsOf = (L) => (L.key === 'SS' ? WARD.depths.shallow : WARD.depths.standard);
export const rulesOf = (L) => { const w = widthsOf(L); return { ...WARD_RULES, widths: { ...WARD_RULES.widths, shutter: { ...WARD_RULES.widths.shutter, [L.key]: [w.min, w.max] } }, open: { ...WARD_RULES.open, widths: isOpenL(L.key) ? [w.min, w.max] : WARD_RULES.open.widths } }; };
export const shaped = (L, c) => ({ ...L, openings: { [c.opening]: L.openings[c.opening] ?? Object.values(L.openings)[0] } });
export const cfgOf = (c) => ({ W: c.W, H: c.H, D: c.D, opening: c.opening, maker: c.maker, top: 'full', plinth: WARD.plinth.h, hand: c.hand ?? 'L', noShelves: true, tall: { fixedMid: false }, wardrobe: { internals: 'separate' } });
