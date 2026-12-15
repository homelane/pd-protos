// Hardware by make and model (PD's list, 20 Oct 2026: hardware wasn't recorded by make and model, one drawer system was
// hard-coded). The module library (Nucleus) lists the fittings each module takes as its accessories, each by make and
// model (B3DR: Hettich InnoTech, Atira and AvanTech, Blum Antaro and Tandem, Spitze and Tyrox Slimbox, ...), and every
// fitting HomeLane buys by make and part number (its hardware list: hinges, runners). A unit's hardware is picked from
// those, by what the construction documents and HomeLane's own lists make the default:
//   drawers   the module's InnoTech drawer at its depth and fascia height (CID V4: drawers run on Hettich InnoTech)
//   lift-ups  a top lift-up on the Hepo gas lift (HomeLane moved its gas lift from Tyrox to Hepo); a fold-up (two doors)
//             on Hafele Free Fold at the cabinet's height (CID V4 p68 lists gas lift, Free Flap and Free Fold)
//   hinges    HomeLane's listed hinge, Hettich Onsys 25 mm soft-close (its ERP hardware list), at the drilling's count
//   runners   a drawer the library gives no system: Hettich's soft-close telescopic runner at the drawer's depth
// The other makes the library fits the module stay as choices. Each pick names its make, so switching a brand off
// knows the modules it reaches.

import { ratedKg } from './loads.js';

export interface LibAccessory {
  id: number; name: string; make: string | null;
  /** the accessory's own height and depth range in this module (mm), from the library's fit */
  minH?: number | null; maxH?: number | null; minD?: number | null; maxD?: number | null;
}
export interface LibFitting { id: number; name: string; make: string | null; part_no: string | null; category: string | null; motion: string | null }
/** drawer system (a second: 'drawer system, pot and pan'), lift-up, hinge, runner */
export type HardwareComponent = string;
export interface HardwarePick {
  component: HardwareComponent; make: string; model: string; part_no: string | null; qty: number; unit: string;
  /** where the pick comes from: the construction document's default, or HomeLane's list where no document says */
  basis: 'cid' | 'library'; why: string;
  /** the other makes and models the library fits this module for it */
  options: { make: string; model: string }[];
}

/** a make as the catalogue's hardware brands know it: Black Hettich is Hettich's black range, AvanTech Hettich's */
export function makeCode(make: string | null | undefined): string | null {
  const m = (make ?? '').trim().toLowerCase().split('/')[0].trim();
  if (!m || /^(na|-|local|dummy|hl|\d+)$/.test(m)) return null;
  if (/hettich|avantech/.test(m)) return 'hettich';
  if (/^ever[a-z]*day$|^everday$/.test(m)) return 'everyday';
  return m.replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
}
export const MAKE_NAMES: Record<string, string> = { hettich: 'Hettich', blum: 'Blum', hafele: 'Hafele', tyrox: 'Tyrox', hepo: 'Hepo', ebco: 'Ebco', spitze: 'Spitze', everyday: 'Everyday' };
const makeName = (m: string | null) => (m ? MAKE_NAMES[makeCode(m) ?? ''] ?? m : 'Unstated');
/** an accessory's model, without its make at the front ("Hepo -Gas Lift-up 1 pair" is Hepo's "Gas Lift-up 1 pair") */
export const modelOf = (name: string, make: string | null) => (make ? name.replace(new RegExp(`^${make.replace(/[^a-z0-9]/gi, '.')}\\s*-?\\s*`, 'i'), '') : name).trim();

const DRAWER = /drawer|slimbox|antaro|tandem|atira|innotech|avantech/i;
const LIFT = /lift|flap|fold|aventos/i;
const within = (v: number, lo?: number | null, hi?: number | null) => (lo == null || lo <= 0 || v >= lo - 0.5) && (hi == null || hi <= 0 || v <= hi + 0.5);

/** The drawer system for a drawer of this fascia height in a module this deep: the library's InnoTech one that takes it
 *  (CID V4), regular or pot-and-pan by its height; else the first the library fits; null when the library fits none. A
 *  drawer wider than 600 mm runs on the 50 kg class (Hettich, Blum; PD, 28 Oct 2026: load-bearing to the makers'
 *  standards): the library's own where it fits one, else Hettich InnoTech Atira at 50 kg (EN 15338 level 3). */
export function drawerSystemFor(acc: LibAccessory[], depth: number, fascia: number, width = 0): { pick: LibAccessory; cid: boolean } | null {
  const drawers = acc.filter((a) => DRAWER.test(a.name) && !/basket/i.test(a.name));
  const fits = drawers.filter((a) => within(fascia, a.minH, a.maxH) && within(depth, a.minD, a.maxD));
  const inno = fits.filter((a) => /innotech/i.test(a.name) && !/-dc\b|silver-dc/i.test(a.name));
  const pick = inno.sort((a, b) => (b.maxD ?? 0) - (a.maxD ?? 0))[0] ?? fits[0] ?? null;
  if (!pick || width <= HEAVY_FROM + 0.5) return pick ? { pick, cid: /innotech/i.test(pick.name) } : null;
  const heavy = fits.filter((a) => (ratedKg(a.name) ?? 0) >= HEAVY_KG).sort((a, b) => Number(/innotech/i.test(b.name)) - Number(/innotech/i.test(a.name)))[0];
  if (heavy) return { pick: heavy, cid: /innotech/i.test(heavy.name) };
  const pan = /pot|pan/i.test(pick.name), len = /(\d{3})\s*mm/i.exec(pick.name)?.[1] ?? '470';
  return { pick: { id: -HEAVY_KG, name: `Innotech Atira ${pan ? 'Pot and Pan ' : ''}Drawer - ${len} mm - ${HEAVY_KG} kgs`, make: 'Hettich', minH: pick.minH, maxH: pick.maxH, minD: pick.minD, maxD: pick.maxD }, cid: true };
}
const HEAVY_FROM = 600, HEAVY_KG = 50;

/** The lift-up for a flap: a fold-up (two doors) on Free Fold at the cabinet's height; a top lift-up on the Hepo gas lift. */
export function liftUpFor(acc: LibAccessory[], cabinetH: number, folding: boolean): LibAccessory | null {
  const lifts = acc.filter((a) => LIFT.test(a.name) && !/shelf/i.test(a.name));
  if (folding) {
    const range = (a: LibAccessory) => /(\d{3})-(\d{3})MM/i.exec(a.name)?.slice(1).map(Number) ?? null;
    return lifts.find((a) => /free fold/i.test(a.name) && (() => { const r = range(a); return r ? cabinetH >= r[0] && cabinetH <= r[1] : false; })())
      ?? lifts.find((a) => /free fold/i.test(a.name) && !/-dc/i.test(a.name)) ?? lifts[0] ?? null;
  }
  return lifts.find((a) => /hepo/i.test(a.name) && /1 pair/i.test(a.name)) ?? lifts.find((a) => /hepo/i.test(a.name)) ?? lifts[0] ?? null;
}

/** How a door hangs, and so which hinge it takes (Hettich, Blum): the crank follows the overlay, a door in front of
 *  drawers inside opens wide, a blind corner door takes its own set. */
export type HingeKind = 'full' | 'half' | 'inset' | 'wide' | 'blind' | 'push';
const HINGE_KIND: Record<Exclude<HingeKind, 'full'>, { find: RegExp; model: string }> = {
  half: { find: /onsys.*\b9 crank/i, model: 'soft-close half-overlay hinge (9 crank) with mounting plate' },
  inset: { find: /\binset\b(?!.*blind)/i, model: 'soft-close inset hinge (18 crank) with mounting plate' },
  wide: { find: /\b16[05]\b/i, model: 'soft-close wide-angle hinge (165) with mounting plate' },
  blind: { find: /blind corner/i, model: 'blind-corner hinge set' },
  // a push-to-open door hangs on unsprung hinges: the push unit opens it, a soft-close spring would fight it (Blum, Hettich)
  push: { find: /\bregular\b.*\b0 crank\b/i, model: 'unsprung hinge (no soft close), 0 crank, for push to open' },
};
/** The hinge a door of this kind takes: HomeLane's listed one where its list has it, else the maker's, named as such. */
export function hingeOf(fittings: LibFitting[], kind: HingeKind): { make: string; model: string; part_no: string | null; listed: boolean } {
  if (kind === 'full') { const h = hingeFor(fittings); return { make: h.make, model: h.model, part_no: h.part_no, listed: true }; }
  const k = HINGE_KIND[kind], hit = fittings.filter((h) => /hinge/i.test(`${h.category} ${h.name}`) && !/dummy/i.test(`${h.make} ${h.category}`) && k.find.test(h.name)).sort((a, b) => Number(/soft/i.test(`${b.category} ${b.motion}`)) - Number(/soft/i.test(`${a.category} ${a.motion}`)))[0];
  return hit ? { make: makeName(hit.make), model: hit.name.replace(/^[A-Z ]+ - /, ''), part_no: hit.part_no, listed: true }
    : { make: 'Hettich', model: `${k.model} (not on HomeLane's hardware list yet)`, part_no: null, listed: false };
}

/** HomeLane's listed hinge (its ERP hardware list): Hettich Onsys 25 mm soft-close, the 0-crank for a full-overlay door. */
export const LISTED_HINGE = { make: 'Hettich', model: 'Onsys 25 mm soft-close 0-crank hinge with mounting plate', part_no: '9281433+9281438' };
export function hingeFor(fittings: LibFitting[]): { make: string; model: string; part_no: string | null; options: { make: string; model: string }[] } {
  const soft = fittings.filter((h) => /hinge/i.test(h.category ?? '') && /soft/i.test(`${h.category} ${h.motion}`));
  const listed = soft.find((h) => (h.part_no ?? '').replace(/\s/g, '') === LISTED_HINGE.part_no);
  const opts = [...new Map(soft.map((h) => [h.name, { make: makeName(h.make), model: h.name.replace(/^[A-Z ]+ - /, '') }])).values()];
  return listed ? { make: 'Hettich', model: listed.name.replace(/^HETTICH - /, ''), part_no: listed.part_no, options: opts } : { ...LISTED_HINGE, options: opts };
}

/** A drawer the library gives no system: Hettich's soft-close telescopic runner, the longest that fits the drawer's depth.
 *  A drawer over 600 mm wide on the 50 kg class (Hettich, Blum): a listed runner rated that much, else Hettich Quadro V6+
 *  at 50 kg, named as the maker's. */
export function runnerFor(fittings: LibFitting[], depth: number, width = 0): LibFitting | null {
  const len = (h: LibFitting) => Number(/(\d{3})\s*MM/i.exec(h.name)?.[1] ?? 0);
  const pick = fittings.filter((h) => /channel/i.test(h.category ?? '') && /soft/i.test(`${h.category} ${h.motion}`) && makeCode(h.make) === 'hettich' && !/black/i.test(`${h.make} ${h.name}`) && len(h) && len(h) <= depth - 40)
    .sort((a, b) => len(b) - len(a))[0] ?? null;
  if (!pick || width <= HEAVY_FROM + 0.5 || (ratedKg(pick.name) ?? 0) >= HEAVY_KG) return pick;
  const heavy = fittings.filter((h) => /channel|runner/i.test(`${h.category} ${h.name}`) && !/dummy/i.test(`${h.make} ${h.category}`) && (ratedKg(h.name) ?? 0) >= HEAVY_KG && len(h) && len(h) <= depth - 40)
    .sort((a, b) => len(b) - len(a))[0];
  return heavy ?? { ...pick, id: -HEAVY_KG, name: `HETTICH - QUADRO V6+ ${/push to open/i.test(pick.name) ? 'PUSH TO OPEN ' : ''}RUNNER ${len(pick)} MM ${HEAVY_KG} KG`, part_no: null };
}

export { makeName };
