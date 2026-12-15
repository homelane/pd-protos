// SKU Creator V3, loop FX: a front type laid over any unit V3 builds, and the offer a person sees on it (pure: the loop,
// the server and the page share it). The unit is built by its own loop, asked only for the hinges each door's weight needs
// under the type (unit.mjs's withHingeHook); then WF's layer finishes every front (src/finish.mjs): thickness, edge,
// weight, hinge type, the handle the type takes for the unit's opening, whether its cup is drilled. A lift-up's fitting is
// re-picked by its power factor at the new weight. A type the unit can't take is refused, with why, in plain words.
import { finishOf, frontKg, FINISHES, GLASSES, TINTS, LACQUER } from './rules/finishes.mjs';
import { LIFT } from './rules/kitchen-wall.mjs';
import { finishFor, CLASSES, classOf, classAllows, TYPES, typeKey, isGlassLayout, FX_RULES_VERSION } from './rules/fronts-offer.mjs';
import { withHingeHook } from './unit.mjs';
import { hingeHook, finishUnit, finishSliding } from './finish.mjs';
import { hingesForKg } from './rules/finishes.mjs';

const r1 = (x) => Math.round(x * 10) / 10;

/** a lift-up's fitting for its front's weight: the lightest of its kind whose power factor range holds height x kg */
export function liftFor(type, H, kg) {
  const pf = Math.round(H * kg), list = LIFT[type] ?? [];
  const m = list.find((x) => pf >= x.pf[0] && pf <= x.pf[1]);
  return m ? { name: m.name, pf, range: m.pf } : { name: null, pf, range: null };
}

/** the doors whose hinges the unit can't add to (a loop that builds its own hinges: K6's folding door, K10's corner) */
function shortHinges(u, F) {
  const why = [];
  for (const d of u.doors ?? []) {
    const want = hingesForKg(frontKg(F, d.w, d.h)), has = (d.hinges ?? []).length;
    if (has && want > has) why.push(`${d.name ?? 'a door'} is hung on ${has} hinges; ${F.label.toLowerCase()} this size needs ${want}`);
  }
  return why;
}

/** the unit `L.build(c)` with front type t = { finish, glass } laid on; refused lists why it can't take it */
export const applyFront = (loopId, L, c, t) => frontOver(loopId, (x = {}) => L.build({ ...c, ...x }), c, t);
/** the same with the unit built by any function (the page builds through its own controls): build(extra) is called once,
 *  with each door asked for the hinges its weight needs under the type, and extra the build the type needs (an aluminium
 *  glass L corner as two doors) */
export function frontOver(loopId, build, c, t) {
  const cls = classOf(loopId), allow = classAllows(cls, t, c.layout);
  const F = finishFor(cls, t.finish, t.glass);
  if (!F) return { refused: [`no front type ${typeKey(t)}`], c, t };
  // an aluminium glass L corner is two doors, one closed after the other (PD, 11 Dec 2026), not a fold
  const extra = F.kind === 'frame' && c.layout === 'L' && ['K6', 'K10'].includes(loopId) ? { doors: 'split' } : {};
  const u0 = withHingeHook(hingeHook(F), () => build(extra));
  const u = u0.kind === 'sliding' ? finishSliding(u0, F) : finishUnit(u0, F);
  const refused = [...(allow.ok ? [] : [allow.why]), ...u.refused];
  if (u0.kind !== 'sliding' && ['K6', 'K10'].includes(loopId)) refused.push(...shortHinges(u0, F));
  // a bi-fold lift-up in an aluminium frame folds on the frame's own fold accessory, clamped in the profiles (PD, 11 Dec
  // 2026: "it's there in the catalogue"): nothing drilled for the fold
  if (F.kind === 'frame' && u.holes.some((h) => h.purpose === 'fold hinge')) {
    u.holes = u.holes.filter((h) => h.purpose !== 'fold hinge');
    u.fold = { fitting: 'the aluminium profile fold accessory', src: 'PD, 11 Dec 2026 (in the catalogue)', drilled: false };
  }
  // a lift-up: its fitting at the front's own weight
  if (u0.lift && u.fronts.some((f) => f.kind === 'lift')) {
    const kg = r1(u.fronts.filter((f) => f.kind === 'lift').reduce((a, f) => a + f.kg, 0)), pick = liftFor(u0.lift.type, c.H ?? u0.H, kg);
    u.lift = { ...u0.lift, kg, pf: pick.pf, mech: pick.name ?? u0.lift.mech, range: pick.range ?? u0.lift.range, picked: pick.name ? 'for this front type' : null };
    if (!pick.name) refused.push(`no ${u0.lift.type === 'bifold' ? 'bi-fold' : 'stay'} lift carries a ${kg} kg ${F.label.toLowerCase()} front on a ${c.H ?? u0.H} mm unit (power factor ${pick.pf})`);
  }
  return { ...u, refused: [...new Set(refused)], loop: loopId, fx: { cls, type: typeKey(t), allowed: allow.ok }, c };
}

/** the offer on one unit: every front type, offered or refused with why, and what it changes (thickness, the heaviest
 *  front, hinges, the lift) */
export function offerFor(loopId, L, c) {
  const cls = classOf(loopId);
  return {
    loop: loopId, cls, label: CLASSES[cls]?.label ?? null, rules: FX_RULES_VERSION, layout: c.layout,
    types: TYPES.map((t) => {
      const F = FINISHES[t.finish], G = t.glass ? GLASSES[t.glass] : null;
      const allow = classAllows(cls, t, c.layout);
      // a type the class doesn't take is not built at all: the person never sees it
      if (!allow.ok) return { id: typeKey(t), finish: t.finish, glass: t.glass, label: G ? `${F.label}, ${G.label.toLowerCase()}` : F.label, family: F.family, offered: false, hidden: true, why: [allow.why] };
      const u = applyFront(loopId, L, c, t), fr = (u.kind === 'sliding' ? u.slides : u.fronts ?? []).filter((x) => x.kg != null);
      return {
        id: typeKey(t), finish: t.finish, glass: t.glass, label: G ? `${F.label}, ${G.label.toLowerCase()}` : F.label, family: F.family,
        offered: !u.refused.length, hidden: false, why: u.refused,
        shades: G?.shades ? G.shades.map((s) => ({ id: `${t.glass}:${s}`, label: (t.glass === 'lacquered' ? LACQUER[s] : TINTS[s]).label })) : null,
        effect: u.refused.length ? null : { t: F.t, heaviestKg: fr.length ? Math.max(...fr.map((x) => x.kg)) : 0, hinges: (u.doors ?? []).reduce((a, d) => a + (d.hinges?.length ?? 0), 0), hinge: u.finish?.hinge ?? null, handle: u.finish?.handle ?? null, lift: u.lift?.mech ?? null, mixed: !!u.finish?.mixed },
      };
    }),
  };
}

export { TYPES, typeKey, isGlassLayout };
