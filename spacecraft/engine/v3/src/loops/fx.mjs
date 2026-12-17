// SKU Creator V3, loop FX: front types on every unit WF doesn't cover (PD, 11 Dec 2026: "for all the models that we build,
// the fascia change will be enabled on the Spacecraft frontend ... based on which units allow for it. For example,
// kitchen base units will not allow anything with glass, but all the others are possible").
// A layer, as WF is over the wardrobes: every kitchen unit (K1 to K12) and the storage unit (W4) built by its own loop,
// then each front type laid on (src/fronts.mjs): WF's finishes, the hinges a door's weight needs, the handle the type takes
// for the unit's opening (a Gola channel any board front, handleless), a lift-up's fitting re-picked for the front's
// weight. Each configuration is built and checked, or refused with why: that refusal is what the page and SpaceCraft
// leave out, so a person is offered only what can be made. Which classes take which types: src/rules/fronts-offer.mjs.
import { FX_RULES_VERSION, FX_ASSUMED, TYPES, typeKey, classOf, classAllows } from '../rules/fronts-offer.mjs';
import { applyFront } from '../fronts.mjs';
import { checkFinish } from '../checks-finish.mjs';
import { LIFT } from '../rules/kitchen-wall.mjs';
import * as K1 from './k1.mjs'; import * as K2 from './k2.mjs'; import * as K3 from './k3.mjs'; import * as K4 from './k4.mjs';
import * as K5 from './k5.mjs'; import * as K6 from './k6.mjs'; import * as K7 from './k7.mjs'; import * as K8 from './k8.mjs';
import * as K9 from './k9.mjs'; import * as K10 from './k10.mjs'; import * as K11 from './k11.mjs'; import * as K12 from './k12.mjs';
import * as W4 from './w4.mjs';

export const id = 'FX';
export const title = 'Front types on every unit';
export const construct = 'Front type';
export const box = 'The fronts of every kitchen unit (K1 to K12) and the storage unit (W4); the wardrobes and lofts are WF';
export const rulesVersion = FX_RULES_VERSION;
export const BASES = { K1, K2, K3, K4, K5, K6, K7, K8, K9, K10, K11, K12, W4 };
export const options = { layer: 'front type', over: Object.keys(BASES) };
export const configKey = (c) => `${construct}|${c.base}|${c.layout}|${c.opening}|${typeKey(c)}`;

export const FX_CHECKS = [
  { id: 'FX.offer', severity: 'must', rule: "The front type is one the unit's class takes (a kitchen base unit nothing with glass, PD 11 Dec 2026); a glass shutter unit takes the aluminium frame only." },
  { id: 'FX.lift', severity: 'must', rule: "A lift-up's fitting carries its front at the front type's weight: the cabinet's height times the front's kg inside the fitting's power factor range." },
  { id: 'FX.data', severity: 'should', rule: 'Every number is Nucleus\'s, homes\', a maker\'s, physics or assumed and said.' },
];
function checkFx(u) {
  const out = [], put = (id, ok, what) => out.push({ id, severity: FX_CHECKS.find((c) => c.id === id).severity, ok, what });
  const a = classAllows(classOf(u.loop), u.c, u.c.layout);
  put('FX.offer', a.ok, a.ok ? `${u.finish.label} on a ${u.fx.cls}` : a.why);
  if (u.lift && u.fronts.some((f) => f.kind === 'lift')) {
    const R = u.lift.range ?? [0, 0];
    put('FX.lift', u.lift.pf >= R[0] && u.lift.pf <= R[1], `${u.lift.mech}: ${u.lift.kg} kg x ${u.c.H} mm = ${u.lift.pf}, its range ${R.join(' to ')}`);
  } else put('FX.lift', true, 'no lift-up');
  put('FX.data', false, FX_ASSUMED.join('; '));
  return out;
}

/** c = { base, finish, glass, ...the base loop's configuration } */
export const build = (c) => applyFront(c.base, BASES[c.base], c, { finish: c.finish, glass: c.glass });
/** the unit's own loop's checks on it as built (but the size rule's hinge count, which WF.hinges takes over), then WF's
 *  front checks, then FX's */
export function check(u) {
  const own = BASES[u.loop].check(u.pre).filter((r) => r.id !== 'K1.hinges');
  return [...own, ...checkFinish(u), ...checkFx(u)];
}

/** each base loop's configurations FX lays the front types on: per layout, opening and height, the narrowest and widest
 *  (a front's size and weight are at their extremes there), on the base loop's first maker */
function baseConfigs() {
  const out = [];
  for (const [b, L] of Object.entries(BASES)) {
    const groups = new Map();
    for (const c of L.configs()) {
      const k = JSON.stringify({ ...c, W: null, maker: null }), g = groups.get(k);
      if (!g) groups.set(k, { min: c, max: c, maker: c.maker });
      else { if (c.maker !== g.maker) continue; if ((c.W ?? 0) < (g.min.W ?? 0)) g.min = c; if ((c.W ?? 0) > (g.max.W ?? 0)) g.max = c; }
    }
    for (const g of groups.values()) { out.push({ ...g.min, base: b }); if (g.max !== g.min) out.push({ ...g.max, base: b }); }
  }
  return out;
}
let cache = null;
function sweep() {
  if (cache) return cache;
  const built = [], refused = [];
  for (const b of baseConfigs()) for (const t of TYPES) {
    const c = { ...b, ...t };
    if (!classAllows(classOf(b.base), t, b.layout).ok) continue; // never offered: not built
    const u = build(c); (u.refused.length ? refused : built).push(u.refused.length ? { c, why: u.refused } : c);
  }
  return (cache = { built, refused });
}
export const configs = () => sweep().built;
/** what is built and what is refused with why (scripts/fronts-offer.mjs writes SpaceCraft's offer from it) */
export const sweepAll = () => sweep();
/** what the rules refuse, grouped by why (the page and docs say this to the person) */
export function refusals() {
  const by = {};
  for (const r of sweep().refused) for (const w of r.why) { const k = w.replace(/\b(1st|2nd|3rd|\d+th) /g, '').replace(/\d+(\.\d+)?/g, 'n'); (by[k] ??= { why: w, n: 0, bases: new Set() }); by[k].n++; by[k].bases.add(r.c.base); }
  return Object.values(by).map((x) => ({ ...x, bases: [...x.bases] })).sort((a, b) => b.n - a.n);
}
/** FX is a layer: it claims no module of its own (each is its base loop's) */
export const coverage = () => [];
export const layouts = () => Object.entries(BASES).flatMap(([b, L]) => (L.layouts?.() ?? []).map((l) => ({ ...l, base: b })));
export { LIFT };
