// The hardware rules (PD's list, 20 Oct 2026: hardware by make and model): a unit's drawer systems, lift-ups, hinges and
// runners, each by make and model, picked from what the module library fits it (hardware.ts). They set values (written
// into the draft as its hardware, with the make), and offer the other makes the library fits as choices.

import { drilling } from '../drilling.js';
import { drawerSystemFor, hingeFor, hingeOf, liftUpFor, makeName, modelOf, runnerFor, type HardwarePick, type HingeKind, type LibAccessory } from '../hardware.js';
import { hingesNeeded } from '../standards.js';
import { drawerLoads, LOAD_SPEC } from '../loads.js';
import { HEAT_UNIT, WET_UNIT } from '../boards.js';
import type { Allowed, Derived, Rule, RuleFacts, RuleSource } from './engine.js';

const ALL = ['kitchen-base', 'library-module'] as RuleFacts['family'][];
const LIBRARY: RuleSource = { title: 'Module library (Nucleus export)', locator: "the module's accessories, by make; the hardware list, by make and part number" };
const CID_V4: RuleSource = { title: 'Floor Standing Handle & Gola Kitchen CID V4', doc: 'catalogue-docs/spacecraft-pro/kitchen/floor-standing-handle-gola-kitchen.md', locator: 'Hardware used; p27 (InnoTech) and p68 (lift-ups)' };

/** a pick as the value the draft records: its make, model, part number and how many */
const derived = (p: HardwarePick): Derived => ({
  field: `hardware.${p.component}`, label: p.component[0].toUpperCase() + p.component.slice(1),
  value: { make: p.make, model: p.model, part_no: p.part_no, qty: p.qty, unit: p.unit },
  display: `${p.make} ${p.model}${p.qty ? `, ${p.qty} ${p.unit}${p.qty === 1 || p.unit.endsWith('s') ? '' : 's'}` : ''}`,
});

/** The unit's hardware by make and model, from the library's accessories and hardware list (empty without them). */
export function hardwareOf(f: RuleFacts): HardwarePick[] {
  const acc = f.context.accessories ?? [], fit = f.context.fittings ?? [];
  const out: HardwarePick[] = [];
  // drawers: the system each fascia takes, grouped (regular and pot-and-pan come as two systems)
  const drawers = f.fronts.filter((x) => x.kind === 'drawer');
  const bySystem = new Map<string, { pick: ReturnType<typeof drawerSystemFor>; n: number; h: number }>();
  const loose: { h: number; w: number }[] = [];
  for (const d of drawers) {
    const s = drawerSystemFor(acc, f.D, d.h, d.w);
    if (!s) { loose.push({ h: d.h, w: d.w }); continue; }
    const k = String(s.pick.id);
    bySystem.set(k, { pick: s, n: (bySystem.get(k)?.n ?? 0) + 1, h: d.h });
  }
  // the choices for a drawer: the systems the library fits at its fascia height and the module's depth
  const fitsAt = (h: number) => (a: LibAccessory) => within(h, a.minH, a.maxH) && within(f.D, a.minD, a.maxD);
  const drawerOptions = acc.filter((a) => /drawer|slimbox|antaro|tandem|atira|innotech|avantech/i.test(a.name) && !/basket/i.test(a.name));
  for (const { pick, n, h } of bySystem.values()) {
    out.push({ component: 'drawer system', make: makeName(pick!.pick.make), model: modelOf(pick!.pick.name, pick!.pick.make), part_no: null, qty: n, unit: 'set',
      basis: pick!.cid ? 'cid' : 'library', why: pick!.pick.id < 0 ? 'a drawer over 600 mm wide runs on the 50 kg class (Hettich, Blum): Hettich InnoTech Atira 50 kg' : pick!.cid ? 'CID V4: drawers run on Hettich InnoTech' : 'the first drawer system the library fits this module',
      options: [...new Map(drawerOptions.filter(fitsAt(h)).map((a) => [a.name, { make: makeName(a.make), model: modelOf(a.name, a.make) }])).values()] });
  }
  // two systems (a regular drawer and a pot-and-pan) are two lines
  out.forEach((p, k) => { if (k && p.component === 'drawer system') p.component = /pot/i.test(p.model) ? 'drawer system, pot and pan' : 'drawer system, second'; });
  // drawers the library fits no system: Hettich's runner at their depth, the 50 kg class for those over 600 mm wide
  for (const wide of [false, true]) {
    const set = loose.filter((d) => (d.w > 600.5) === wide);
    const r = set.length ? runnerFor(fit, f.D, Math.max(...set.map((d) => d.w))) : null;
    if (r) out.push({ component: wide ? 'runner, wide drawers' : 'runner', make: makeName(r.make), model: r.name.replace(/^[A-Z0-9+ ]+ - /, ''), part_no: r.part_no, qty: set.length, unit: 'pair', basis: 'library',
      why: wide ? 'a drawer over 600 mm wide runs on the 50 kg class (Hettich, Blum)' : "the library fits no drawer system: Hettich's soft-close telescopic runner at the drawer's depth", options: [] });
  }
  // lift-ups
  const flaps = f.fronts.filter((x) => x.kind === 'flap');
  if (flaps.length) {
    const folding = flaps.length > 1 || /dual|fold/i.test(`${f.spec.construction ?? ''} ${f.spec.name ?? ''}`);
    const l = liftUpFor(acc, f.H, folding);
    if (l) out.push({ component: 'lift-up', make: makeName(l.make), model: modelOf(l.name, l.make), part_no: null, qty: 1, unit: 'set', basis: 'cid',
      why: folding ? 'CID V4 p68: a fold-up on Free Fold, sized to the cabinet' : 'CID V4 p68: a top lift-up on a gas lift (Hepo, since HomeLane moved from Tyrox)',
      options: [...new Map(acc.filter((a) => /lift|flap|fold|aventos/i.test(a.name) && !/shelf/i.test(a.name)).map((a) => [a.name, { make: makeName(a.make), model: modelOf(a.name, a.make) }])).values()] });
  }
  // hinges: the drilling's count, each door's hinge by how it hangs (the crank by its overlay, a wide angle in front of
  // drawers inside, a blind corner's own set); else each door's by its size, all full overlay
  const doors = f.fronts.filter((x) => x.kind === 'shutter' && x.hinge);
  if (doors.length) {
    const byKind = new Map<HingeKind, number>();
    try {
      const d = f.ir ? drilling(f.ir) : null;
      const blind = /blind corner/i.test(`${f.spec.name ?? ''} ${f.spec.construction ?? ''}`);
      for (const door of d?.doors ?? []) {
        const n = d!.hinge_marks.filter((m) => m.door === door.ref && m.at[1] >= door.y0 - 1 && m.at[1] <= door.y1 + 1 && m.at[0] >= door.x0 - 60 && m.at[0] <= door.x1 + 60).length;
        const kind: HingeKind = door.push ? 'push' : blind && door.overlay === 'inset' ? 'blind' : door.wide ? 'wide' : door.overlay ?? 'full';
        byKind.set(kind, (byKind.get(kind) ?? 0) + n);
      }
    } catch { byKind.clear(); }
    if (!byKind.size) byKind.set('full', doors.reduce((a, d) => a + hingesNeeded(d.h, d.w), 0));
    const h = hingeFor(fit);
    const WHY: Record<HingeKind, string> = {
      full: "HomeLane's listed hinge (its ERP hardware list): Hettich Onsys soft-close, 0-crank for a full-overlay door",
      half: 'a door sharing its partition with another covers half of it: the half-overlay crank (Hettich, Blum)',
      inset: 'a door inside the carcass: the inset crank (Hettich, Blum)',
      wide: 'a door in front of drawers inside opens wide enough to clear them (Blum, Hettich)',
      blind: "a blind corner's door on its own hinge set",
      push: 'a push-to-open door hangs on unsprung hinges: the push unit opens it (Blum, Hettich)',
    };
    for (const [kind, n] of byKind) {
      if (!n) continue;
      const k = hingeOf(fit, kind);
      // a wet unit's hinge in a coastal city: stainless, 96 h of salt spray (ISO 9227; Hettich Veosys 120 h), offered as a choice
      const wet = WET_UNIT.test(`${f.spec.name ?? ''} ${f.spec.module_class ?? ''} ${f.spec.construction ?? ''}`);
      const coastal = wet ? [{ make: 'Hettich', model: 'Veosys stainless hinge, 120 h salt spray (for a coastal city)' }] : [];
      out.push({ component: kind === 'full' ? 'hinge' : `hinge, ${kind === 'half' ? 'half overlay' : kind === 'wide' ? 'wide angle' : kind === 'blind' ? 'blind corner' : kind === 'push' ? 'unsprung' : 'inset'}`,
        make: k.make, model: k.model, part_no: k.part_no, qty: n, unit: 'piece', basis: 'library', why: WHY[kind], options: [...(kind === 'full' ? h.options : []), ...coastal] });
    }
  }
  // the edge band's glue on a unit at water, steam or heat (PD, 28 Oct 2026; Henkel, Jowat, Egger): PUR, or a laser edge
  if (WET_UNIT.test(`${f.spec.name ?? ''} ${f.spec.module_class ?? ''} ${f.spec.construction ?? ''}`) || HEAT_UNIT.test(`${f.spec.name ?? ''} ${f.spec.construction ?? ''}`))
    out.push({ component: 'edge band glue', make: 'Henkel or Jowat', model: 'PUR hot melt, holding 120 C or more (or an adhesive-free laser edge), on every edge', part_no: null, qty: 1, unit: 'unit', basis: 'library',
      why: 'a unit at water, steam or heat: PUR holds where EVA (80 to 90 C) gives way (Henkel, Jowat, Egger)', options: [] });
  // push to open (PD, 28 Oct 2026: the makers' limits): a push unit a door leaf, the long stroke past 1300 mm (Blum TIP-ON),
  // a push unit a drawer by its load (Hettich Push to open Silent 10, 20, 30, 50 kg), a synchronisation bar past 600 mm wide
  if ((f.ir?.metrics.push_open ?? 0) > 0 || /push(ed)?\s*(to\s*)?open/i.test(`${f.spec.name ?? ''} ${f.spec.construction ?? ''}`)) {
    const leaves = f.fronts.filter((x) => x.kind === 'shutter'), long = leaves.filter((x) => x.h > LOAD_SPEC.push.long_from).length;
    if (leaves.length - long) out.push({ component: 'push to open, doors', make: 'Blum', model: 'TIP-ON for doors, short stroke (doors to about 1300 mm), with unsprung hinges', part_no: '956.1004', qty: leaves.length - long, unit: 'piece', basis: 'library', why: 'one push unit a leaf, where the handle would be (Blum TIP-ON)', options: [] });
    if (long) out.push({ component: 'push to open, tall doors', make: 'Blum', model: 'TIP-ON for doors, long stroke (doors past about 1300 mm)', part_no: '956A1004', qty: long, unit: 'piece', basis: 'library', why: 'a tall door takes the long stroke (Blum TIP-ON)', options: [] });
    const dr = f.ir ? drawerLoads(f.ir, f.fronts.filter((x) => x.kind === 'drawer'), () => 'hdhmr') : [];
    // each drawer on the smallest unit that carries it
    const classOf = (kg: number) => [10, 20, 30, 50].find((c) => kg <= c + 0.05) ?? 50;
    for (const kg of [10, 20, 30, 50]) {
      const n = dr.filter((d) => classOf(d.total) === kg).length;
      if (n) out.push({ component: `push to open, drawers ${kg} kg`, make: 'Hettich', model: `Push to open Silent, ${kg} kg`, part_no: null, qty: n, unit: 'set', basis: 'library', why: "a drawer's push unit by its load, drawer and contents (Hettich)", options: [] });
    }
    const sync = dr.filter((d) => d.w > LOAD_SPEC.push.sync_from).length;
    if (sync) out.push({ component: 'push to open, synchronisation bars', make: 'Hettich', model: 'Push to open Silent synchronisation bar', part_no: null, qty: sync, unit: 'piece', basis: 'library', why: 'a drawer over 600 mm wide takes a synchronisation bar (Hettich)', options: [] });
  }
  return out;
}

const within = (v: number, lo?: number | null, hi?: number | null) => (lo == null || lo <= 0 || v >= lo - 0.5) && (hi == null || hi <= 0 || v <= hi + 0.5);
const hasLibrary = (f: RuleFacts) => !!(f.context.accessories || f.context.fittings);

export const HARDWARE_RULES: Rule[] = [
  { id: 'hw.drawers', kind: 'derive', basis: 'cid', families: ALL, source: CID_V4, applies: (f) => hasLibrary(f) && f.fronts.some((x) => x.kind === 'drawer'),
    title: 'Drawer system by make and model',
    why: "Each drawer on the system its module takes in the library at its depth and fascia height: Hettich InnoTech by default (CID V4), regular or pot-and-pan; where the library fits none, Hettich's soft-close runner.",
    derive: (f) => {
      const picks = hardwareOf(f).filter((p) => p.component.startsWith('drawer system') || p.component === 'runner');
      const first = picks[0];
      return [...picks.map(derived), ...(first ? [{ field: 'spec.drawer_system', label: 'Drawer system', value: `${first.make} ${first.model}`, display: `${first.make} ${first.model}` }] : [])];
    } },
  { id: 'hw.lift-ups', kind: 'derive', basis: 'cid', families: ALL, source: CID_V4, applies: (f) => hasLibrary(f) && f.fronts.some((x) => x.kind === 'flap'),
    title: 'Lift-up by make and model',
    why: 'A top lift-up on the Hepo gas lift; a fold-up (two doors) on Hafele Free Fold at the cabinet\'s height (CID V4 p68). Blum Aventos and Hettich Lift Advanced are the choices the library fits.',
    derive: (f) => hardwareOf(f).filter((p) => p.component === 'lift-up').map(derived) },
  { id: 'hw.hinges', kind: 'derive', basis: 'library', families: ALL, source: LIBRARY, applies: (f) => hasLibrary(f) && f.fronts.some((x) => x.kind === 'shutter' && !!x.hinge),
    title: 'Hinges by make and model',
    why: "HomeLane's listed hinge, Hettich Onsys 25 mm soft-close (its ERP hardware list), at the count the drilling gives; Hettich Sensys, Tyrox and Hafele are the other soft-close hinges listed.",
    derive: (f) => hardwareOf(f).filter((p) => p.component === 'hinge').map(derived) },
  { id: 'hw.choices', kind: 'allow', basis: 'library', families: ALL, source: LIBRARY, applies: (f) => hasLibrary(f) && f.fronts.some((x) => x.kind === 'drawer' || x.kind === 'flap' || (x.kind === 'shutter' && !!x.hinge)),
    title: 'Other makes the library fits',
    why: 'Each fitting can be another make and model the module library fits this module: the choice is recorded on the unit with its make.',
    allow: (f) => hardwareOf(f).filter((p) => p.options.length > 1).map((p): Allowed => ({
      field: `hardware.${p.component}`, label: p.component[0].toUpperCase() + p.component.slice(1),
      options: p.options.map((o) => ({ value: `${o.make}|${o.model}`, label: `${o.make} ${o.model}` })),
      display: `${p.options.length} by ${new Set(p.options.map((o) => o.make)).size} makes`,
    })) },
];
