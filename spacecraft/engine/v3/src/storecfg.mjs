// SKU Creator V3, loop W4: a storage unit configuration turned into what the builder reads (pure: the loop and the page share
// it). c = { layout, opening, maker, H, W, D, hand, shelves }. The layout says its top (K1's flat rails, or K2's full top for
// the open units); the box stands on W2's plinth.
import { STORE, storeRules } from './rules/storage.mjs';
import { MAKERS, runnerFor } from './makers.mjs';

export const hasDrawers = (L) => Object.values(L.openings).some((o) => o.fronts.some((f) => f.kind === 'drawer'));
export const hasDoors = (L) => Object.values(L.openings).some((o) => o.fronts.some((f) => f.kind === 'door'));
export const widthsOf = (L) => ({ kind: 'range', min: L.widths.min, max: L.widths.max, step: 1, usual: L.widths.usual.filter((w) => w >= L.widths.min && w <= L.widths.max) });
/** the carcass heights a layout is made at: those homes bought it at, on the grid (any grid height on the page) */
export const heightsOf = (L) => (L ? L.widths.heights.filter((h) => STORE.heights.includes(h)) : STORE.heights);
export const depthsOf = (L) => L.widths.depths.filter((d) => STORE.depths.includes(d));
/** the makers a layout is made with at a depth: any, unless it has drawers, then those whose runner fits the inside depth */
export const makersFor = (L, D) => Object.keys(MAKERS).filter((m) => !hasDrawers(L) || runnerFor(m, STORE.inside(D)) != null);
export function rulesOf(L, D = 430) {
  const R = storeRules(D), w = widthsOf(L), r = [w.min, w.max];
  return { ...R, widths: { ...R.widths, shutter: { ...R.widths.shutter, [L.key]: r }, ...(/D/.test(L.key) ? { drawerRange: r, drawer: w.usual } : {}) }, open: { ...R.open, widths: L.key === 'O' ? r : R.open.widths } };
}
export const shaped = (L, c) => ({ ...L, openings: { [c.opening]: L.openings[c.opening] ?? Object.values(L.openings)[0] } });
export const cfgOf = (c, L) => ({ W: c.W, H: c.H, D: c.D, opening: c.opening, maker: c.maker, ...(L?.top === 'full' ? { top: 'full' } : {}), plinth: STORE.plinth.h, hand: c.hand ?? 'L', shelves: c.shelves ?? 0 });
