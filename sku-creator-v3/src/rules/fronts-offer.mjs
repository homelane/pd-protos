// SKU Creator V3, loop FX: which front types each unit offers (PD, 11 Dec 2026: "for all the models that we build, the
// fascia change will be enabled on the Spacecraft frontend ... you can change the laminate, or you can make it acrylic PU
// membrane or aluminium shutter with different kinds of glass options. All of those become optionalities on the front,
// based on which units allow for it. For example, kitchen base units will not allow anything with glass, but all the
// others are possible.")
//
// Two rules decide what a person is offered on a unit, so a non-designer never sees a choice that can't be made:
//   1 the unit's class (this file): which front types its kind of unit takes at all (PD's call, by class)
//   2 the unit itself (src/fronts.mjs): each type laid over the unit as built, refused with why where a front is bigger
//     than the type is made in, the opening takes no handle of that type, or a lift-up has no lift that carries it
// Every type's own numbers (thickness, edge, weight, largest size, handles) are WF's: src/rules/finishes.mjs.
import { FINISHES, GLASSES, finishOf } from './finishes.mjs';
export const FX_RULES_VERSION = 'FX.2026-12-11.2';
// PD's calls (11 Dec 2026): an aluminium glass L corner is two doors, one closed after the other and opened before it;
// a bi-fold lift-up is made in the aluminium frame, folding on the frame's fold accessory; membrane stays at Nucleus's
// 600 mm widest

// the unit classes, by the loop that builds the unit
export const CLASSES = {
  'kitchen-base': { label: 'Kitchen base unit', loops: ['K1', 'K2', 'K3', 'K4', 'K5', 'K6'] },
  'kitchen-wall': { label: 'Kitchen wall unit', loops: ['K7', 'K8', 'K9', 'K10', 'K11'] },
  'kitchen-tall': { label: 'Kitchen tall unit', loops: ['K12'] },
  loft: { label: 'Loft', loops: ['W1'] },
  wardrobe: { label: 'Wardrobe', loops: ['W2', 'W3'] },
  storage: { label: 'Storage unit (TV units, chests of drawers, sideboards)', loops: ['W4'] },
};
export const classOf = (loop) => Object.keys(CLASSES).find((k) => CLASSES[k].loops.includes(loop)) ?? null;

// glass on a front: the aluminium frame (its glass) and the mirror (glass on board)
const GLASSY = (id) => FINISHES[id]?.kind === 'frame' || id === 'mirror';
// what each class takes: PD's rule, kitchen base units nothing with glass, every other unit every type
export const OFFER = {
  'kitchen-base': { types: Object.keys(FINISHES).filter((k) => !GLASSY(k)), src: 'PD', why: "a kitchen base unit takes nothing with glass (PD, 11 Dec 2026)" },
  'kitchen-wall': { types: Object.keys(FINISHES), src: 'PD' },
  'kitchen-tall': { types: Object.keys(FINISHES), src: 'PD' },
  loft: { types: Object.keys(FINISHES), src: 'PD' },
  wardrobe: { types: Object.keys(FINISHES), src: 'PD' },
  storage: { types: Object.keys(FINISHES), src: 'PD' },
};

// a layout whose front is the aluminium glass shutter by its layout (A and (A|A) on K7, K8, K12 and W4; K11's TA): the same unit as its
// board layout with the aluminium frame laid on, so it offers the frame and its glasses only
export const isGlassLayout = (key) => /(^|[^a-z])A([^a-z]|$)/.test(String(key ?? ''));

/** every front type a person can be offered: each board finish, and the aluminium frame with each glass kind (a shade is
 *  picked after the glass, and changes only the colour) */
export const TYPES = Object.entries(FINISHES).flatMap(([k, F]) => (F.kind === 'frame' ? Object.keys(GLASSES).map((g) => ({ finish: k, glass: g })) : [{ finish: k, glass: null }]));
export const typeKey = (t) => `${t.finish}${t.glass ? `:${t.glass}` : ''}`;

/** whether a class offers a type at all, and if not why (in words for the person) */
export function classAllows(cls, t, layoutKey) {
  const O = OFFER[cls]; if (!O) return { ok: false, why: 'this unit has no fronts to change' };
  if (!O.types.includes(t.finish)) return { ok: false, why: O.why ?? `a ${CLASSES[cls].label.toLowerCase()} doesn't take ${FINISHES[t.finish].label.toLowerCase()}` };
  if (isGlassLayout(layoutKey) && FINISHES[t.finish].kind !== 'frame') return { ok: false, why: 'a glass shutter unit: its front is the aluminium frame, the glass is the choice' };
  return { ok: true };
}

export const FX_ASSUMED = [
  "a lift-up's fitting re-picked by its power factor at the front type's own weight (WF's weights; K11's ranges, assumed)",
];

/** a front type's rules on a class of unit: WF's, but Nucleus's G-profile shutters on the wall box take Membrane where
 *  those on the base and loft boxes don't (finishes.mjs's note on membrane) */
export function finishFor(cls, finish, glass) {
  const F = finishOf(finish, glass);
  return F && cls === 'kitchen-wall' && finish === 'membrane' && !F.handles.includes('gprofile') ? { ...F, handles: [...F.handles, 'gprofile'] } : F;
}
