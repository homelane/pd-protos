// SKU Creator V3, loop K5: a configuration turned into what the builder reads (pure: the loop and the page share it).
// A K5 configuration names its family (c.box) as well as its layout:
//   nbb        no bottom, no back: sides to the floor, flat top rails, two upright rails at the rear
//   cylinder   the gas cylinder unit: no bottom, a back with the two rear rails in front of it, on a skirting; the blind
//              corner one with upright top rails
//   sink       K4's sink unit with two flat rails in place of the bottom, on legs
//   sinkNbb    the sink unit with no bottom: sides to the floor, the two rear rails in place of K4's bottom rail
//   frame      the semi-modular frame, 300 mm deep: sides and a full top, no back, no bottom, fronts to the floor
//   frameSkirt the same frame on a skirting, its fronts the legged unit's
import { RULES, widthsFor, isDrawerLayout } from './rules/kitchen-base.mjs';
import { K5 } from './rules/kitchen-nobottom.mjs';
import { shaped } from './k2shape.mjs';

export const FAMILIES = {
  nbb: { label: 'No bottom, no back', top: 'rails', back: 'none', bottom: 'none', backRails: true },
  cylinder: { label: 'Cylinder unit', top: 'rails', back: 'back', bottom: 'none', backRails: true },
  sink: { label: 'Sink unit, rails for a bottom', top: 'upright', back: 'none', bottom: 'rails' },
  sinkNbb: { label: 'Sink unit, no bottom', top: 'upright', back: 'none', bottom: 'none', backRails: true },
  frame: { label: 'Frame and shutter', top: 'full', back: 'none', bottom: 'none', D: K5.frame.D },
  frameSkirt: { label: 'Frame and shutter, on a skirting', top: 'full', back: 'none', bottom: 'none', D: K5.frame.D },
};
/** the widths a layout of a family is made at: drawers and pull-outs at the base box's standard sizes, the rest as sold */
export const widthsOf = (L) => (L.key === 'P' || isDrawerLayout(L.key) ? widthsFor(L.key) : { kind: 'range', min: L.widths.min, max: L.widths.max, step: 1, usual: L.widths.usual });
export function cfgOf(c) {
  const F = FAMILIES[c.box], corner = c.layout === 'B:S';
  return { W: c.W, H: c.H, opening: c.opening, maker: c.maker, top: corner && c.box === 'cylinder' ? 'upright' : F.top, back: F.back, bottom: F.bottom, backRails: !!F.backRails,
    ...(F.D ? { D: F.D } : {}), shelves: 0, noShelves: true, fitout: c.fitout ?? [],
    hand: corner ? ((c.hand ?? 'L') === 'L' ? 'R' : 'L') : c.hand ?? 'L', ...(corner ? { corner: true } : {}) };
}
export const shapeOf = (L, c) => (L.key === 'B:S' ? shaped(L, { ...c, door: 'run' }) : L);
/** the base box's rules with a layout's own width range (as sold), for the base box's width check */
export const rulesOf = (L) => { const w = L && widthsOf(L);
  return !w || w.kind !== 'range' ? RULES : { ...RULES, widths: { ...RULES.widths, shutter: { ...RULES.widths.shutter, [L.key]: [w.min, w.max] } }, corner: { ...RULES.corner, widths: L.key === 'B:S' ? [w.min, w.max] : RULES.corner.widths } }; };
