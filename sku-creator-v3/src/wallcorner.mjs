// SKU Creator V3, loop K10: the wall corner units built and checked (pure: the loop and the page share it).
import { WALL_RULES, WALL_L, WALL_BLIND } from './rules/kitchen-wall.mjs';
import { LRULES } from './rules/kitchen-lcorner.mjs';
import { buildUnit } from './unit.mjs';
import { buildLUnit } from './lunit.mjs';
import { checkUnit } from './checks.mjs';
import { checkL } from './checks-l.mjs';
import { checkWall, checkWallCorner } from './checks-wall.mjs';
import { cfgOf, rulesOf } from './wallcfg.mjs';

export const LW = { ...LRULES, widths: WALL_L.widths, usual: WALL_L.usual, D: WALL_L.D };
/** the layouts as read, with the widths V3 makes them at */
export const cornerLayouts = (Ls) => Ls.map((l) => ({ ...l, box: 'wall', widths: l.key === 'L' ? { ...l.widths, min: WALL_L.widths[0], max: WALL_L.widths[1] } : { ...l.widths, min: WALL_BLIND.widths[0], max: WALL_BLIND.widths[1] } }));
/** the wall blind corner's fronts for a hand: Nucleus's WBC-Left as read, its mirror for the right */
export function blindShaped(L, c) {
  const o = L.openings[c.opening] ?? L.openings.Handle;
  if ((c.hand ?? 'L') === 'L') return { ...L, openings: { [c.opening]: o } };
  const m = { return: 'W-D', filler: 'W-D-50', door: '1' };
  return { ...L, openings: { [c.opening]: { code: o.code.replace('Left', 'Right'), fronts: o.fronts.map((f) => ({ ...f, name: f.name.replace('Left', 'Right'), x: m[f.kind] })) } } };
}
export const blindRules = (L) => ({ ...rulesOf(L), corner: { ...WALL_RULES.corner, runDoorMin: WALL_BLIND.doorMin, widths: WALL_BLIND.widths, usual: WALL_BLIND.usual } });
export function buildWallCorner(L, c) {
  if (L.key === 'L') return { ...buildLUnit({ ...c, wall: true, fitting: null }, { ...WALL_RULES, box: { ...WALL_RULES.box, H: c.H } }, LW), layout: 'L' };
  return buildUnit(blindShaped(L, c), cfgOf(c, { corner: true, hand: (c.hand ?? 'L') === 'L' ? 'R' : 'L' }), blindRules(L));
}
export function checkWallCornerUnit(u, L) {
  if (u.kind === 'L') return [...checkL(u, WALL_RULES, LW).filter((r) => r.id !== 'K6.size'), ...checkWall(u), ...checkWallCorner(u)];
  return [...checkUnit(u, blindRules(L)).filter((r) => !['K1.height.counter', 'K2.corner', 'K2.corner.clear'].includes(r.id)), ...checkWall(u), ...checkWallCorner(u)];
}
