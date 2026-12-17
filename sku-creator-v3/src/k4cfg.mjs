// SKU Creator V3, loop K4: a configuration turned into what the builder reads (pure: the loop and the page share it).
//   boxOf(key)   'hob' for the 3-drawer hob unit, else 'sink'
//   widthsOf(k)  the sink unit's Nucleus ranges, the hob unit's as any drawer unit's
//   cfgOf(c)     the build settings: upright rails; a sink unit with no back and no shelves; a blind corner's door hinged
//                away from its blind part
//   shapeOf(L,c) the fronts it takes: a blind corner sink's hand picked from Nucleus's formulas
import { widthsFor } from './rules/kitchen-base.mjs';
import { SINK } from './rules/kitchen-sink.mjs';
import { shaped } from './k2shape.mjs';

export const boxOf = (key) => (key === '[D/D/D]g' ? 'hob' : 'sink');
export const widthsOf = (key) => (boxOf(key) === 'hob' ? widthsFor(key) : { kind: 'range', min: SINK.widths[key][0], max: SINK.widths[key][1], step: 1, usual: SINK.usual[key] });
export function cfgOf(c) {
  const sink = boxOf(c.layout) === 'sink', corner = c.layout === 'B:S';
  return { W: c.W, H: c.H, opening: c.opening, maker: c.maker, top: 'upright', back: sink ? 'none' : 'back', shelves: 0, noShelves: sink, fitout: c.fitout ?? [],
    hand: corner ? ((c.hand ?? 'L') === 'L' ? 'R' : 'L') : c.hand ?? 'L', ...(corner ? { corner: true } : {}) };
}
export const shapeOf = (L, c) => (L.key === 'B:S' ? shaped(L, { ...c, door: 'run' }) : L);
