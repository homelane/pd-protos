// The rule register from the standards on record (standards.ts; PD, 19 Oct 2026). A must-have blocks approval; a
// good-to-have warns the maker and the Category checker. Each rule names the standards it comes from, so the checklist
// can say why. Two rules are HomeLane policy rather than a standard: a unit is closed unless it is open by design, and
// its price sits inside the permissible margin window.

import { ruleParam } from './params.js';
import { boardName, boardOptions, BOARD_ZONES, WET_UNIT } from '../boards.js';
import { closureOf } from '../closure.js';
import { familyCode } from '../families.js';
import { cutList } from '../cutlist.js';
import { drilling, DRILL_RULES } from '../drilling.js';
import { fixingsOf, unitKind } from '../costing.js';
import { drawerSystemFor, liftUpFor, runnerFor } from '../hardware.js';
import { drawerAtWidth, drawerLoads, frontKg, hingesForWeight, hungLoad, LOAD_SPEC, partKg, ratedKg, railSpans, type BoardOf } from '../loads.js';
import { HL_SPEC, hingesNeeded, maxShelfSpan, shelfSag, shelfUse } from '../standards.js';
import { plinthFor } from '../sizes.js';
import type { Rule, RuleFacts, RuleSource } from './engine.js';

const REGISTER: RuleSource = { title: 'HomeLane standards on record (19 Oct 2026)', doc: 'packages/core/src/standards.ts' };
const src = (locator: string): RuleSource => ({ ...REGISTER, locator });
const ALL = ['kitchen-base', 'library-module'] as RuleFacts['family'][];

const isWall = (f: RuleFacts) => f.mount === 'wall' || !!f.spec.flags?.wall || /wall|loft/i.test(f.spec.module_class ?? '');
const isTall = (f: RuleFacts) => f.H >= HL_SPEC.tallFrom;
const NO_CTX = { materialFor: () => null, finishFor: () => null, hardware: [] };
const drill = (f: RuleFacts) => { try { return f.ir ? drilling(f.ir) : null; } catch { return null; } };
/** a unit that is open by design: an open shelf unit, a partition, a ladder, a jaali, a panel or filler; one with no
 *  shutter; an appliance niche (a built-in oven or microwave closes it); a Mondrian unit's open boxes; a Ventana unit,
 *  whose one sliding shutter covers part of it by design (PD, 19 Oct 2026; the range has two only at 2000 wide) */
const OPEN_BY_DESIGN = /\bopen\b|partition|ladder|jaali|panel|filler|table|desk|dresser|mirror|no shutter|built[- ]?in oven|microwave|\botg\b|mondrian|ventana/i;

/** the boards a unit may take, from its class, its fronts' finish (the shutter slot's default shade) and its carcass */
export function boardsOf(f: Pick<RuleFacts, 'spec' | 'slots' | 'context'>) {
  const sh = f.slots.find((s) => s.slot_key === 'shutter');
  const finishOf = (code?: string | null) => (code ? sh?.options.find((o) => o.shade_code === code)?.finish_code ?? f.context.finishOf?.[code] : undefined);
  const finish = finishOf(sh?.default_shade_code) ?? sh?.options[0]?.finish_code ?? null;
  return boardOptions({ moduleClass: f.spec.module_class ?? '', name: f.spec.name ?? '', construction: f.spec.construction ?? '', finish,
    finishes: [...new Set((sh?.options ?? []).map((o) => o.finish_code))], carcass: f.slots.find((s) => s.slot_key === 'carcass')?.substrate_code });
}

/** a unit whose fronts open by a push */
const PUSH_OPEN = /push(ed)?\s*(to\s*)?open|tip[- ]?on/i;

/** the widest the SKU's family is made at: its width parameter's top, else its own width */
const widestOf = (f: RuleFacts) => Math.max(f.W, Number(f.paramDefs.find((p) => p.key === 'width_mm')?.max_value) || 0);

/** what a slot is made of, for a unit's weight: the board it states, else the board the rules give it */
function boardOfFacts(f: RuleFacts): BoardOf {
  let o: ReturnType<typeof boardsOf> | null = null;
  return (slot) => {
    const key = slot === 'shutter' ? 'shutter' : 'carcass', s = f.slots.find((x) => x.slot_key === key);
    if (s?.substrate_code) return s.substrate_code;
    o ??= boardsOf(f);
    return (key === 'shutter' ? o.shutter.default : o.carcass.default) ?? null;
  };
}

/** every shelf's span (between its supports, across x), its board and what it sags under the load for the unit's use */
function shelfLoads(f: RuleFacts) {
  const carcass = f.slots.find((s) => s.slot_key === 'carcass')?.substrate_code ?? 'bwr-plywood';
  const use = shelfUse(f.spec.module_class ?? '', f.spec.name ?? '');
  return f.ir!.parts.filter((p) => p.cut?.group === 'shelf' && !p.context).map((p) => {
    const glass = /glass/i.test(`${p.finish ?? ''} ${p.cut?.name ?? ''}`);
    const e = glass ? 70000 : HL_SPEC.boards[carcass]?.e_mpa ?? 5000, span = p.size[0], t = p.size[1];
    return { span, t, use, board: glass ? 'glass' : HL_SPEC.boards[carcass]?.name ?? carcass, max: maxShelfSpan(t, e, use), ...shelfSag(span, t, e, use) };
  });
}

export const STANDARD_RULES: Rule[] = [
  // ============================================================== must-haves
  { id: 'std.board', kind: 'check', basis: 'standard', tier: 'must', standards: ['is-303', 'is-12823', 'is-14587'], families: ALL, source: src('Boards'),
    title: 'Boards to a BIS standard, E1',
    why: 'Every board is a grade on the HomeLane specification: plywood to IS 303 (BWR at the least), particle board to IS 12823, MDF and HDHMR to IS 14587, all formaldehyde class E1.',
    check: (f) => f.slots.filter((s) => s.slot_key === 'carcass' || s.substrate_code).flatMap((s) => {
      if (!s.substrate_code) return [{ level: 'error' as const, field: `slot.${s.slot_key}.substrate`, message: `The ${s.slot_key} board is not stated: name its grade (BWR plywood to IS 303, or another board on the specification).` }];
      const spec = HL_SPEC.boards[s.substrate_code];
      return spec ? [] : [{ level: 'error' as const, field: `slot.${s.slot_key}.substrate`, message: `${s.substrate_code} is not a board on the HomeLane specification (${Object.values(HL_SPEC.boards).map((b) => b.name).join(', ')}).` }];
    }) },

  { id: 'std.hinges', kind: 'check', basis: 'standard', tier: 'must', standards: ['hinge-count'], families: ALL, source: src('Hinges'),
    applies: (f) => !!f.ir && f.fronts.some((x) => x.kind === 'shutter'),
    title: 'Enough hinges on every door',
    why: 'A door has the hinges its height and width need: 2 up to 900 mm, 3 up to 1600, 4 up to 2000, 5 up to 2400, one more past 600 mm wide (Hettich, Blum).',
    check: (f) => {
      const d = drill(f); if (!d) return [];
      return d.doors.flatMap((door) => {
        const h = door.y1 - door.y0, w = door.x1 - door.x0, need = hingesNeeded(h, w);
        const have = d.hinge_marks.filter((m) => m.door === door.ref).length;
        return have >= need ? [] : [{ level: 'error' as const, message: `${door.ref} (${Math.round(w)} x ${Math.round(h)} mm) has ${have} hinge${have === 1 ? '' : 's'}; it needs ${need}.` }];
      });
    } },

  { id: 'std.system32', kind: 'check', basis: 'standard', tier: 'must', standards: ['system-32'], families: ALL, source: src('Drilling'),
    applies: (f) => !!f.ir,
    title: 'System 32 drilling, no clashes',
    why: 'Line holes are 5 mm at 32 mm centres, 37 mm from the front, hinge cups 35 mm; no two holes collide and no hinge lands on a shelf.',
    check: (f) => {
      const s = DRILL_RULES.system32, out: { level: 'error'; message: string }[] = [];
      if (s.pitch !== HL_SPEC.system32.pitch || s.fromFront !== HL_SPEC.system32.setback || s.dia !== HL_SPEC.system32.hole_mm || DRILL_RULES.hinge.cupDia !== HL_SPEC.system32.cup_mm)
        out.push({ level: 'error', message: `The drilling rules are off System 32: ${s.dia} mm holes at ${s.pitch} mm, ${s.fromFront} mm from the front, ${DRILL_RULES.hinge.cupDia} mm cups.` });
      const d = drill(f);
      for (const x of (d?.issues ?? []).filter((i) => i.level === 'error').slice(0, 4)) out.push({ level: 'error', message: x.message });
      return out;
    } },

  { id: 'std.glass', kind: 'check', basis: 'standard', tier: 'must', standards: ['is-2553', 'en-14749'], families: ALL, source: src('Glass'),
    applies: (f) => f.fronts.some((x) => x.glass || x.lacquered),
    title: 'Safety glass in doors',
    why: 'Glass in a door or shelf is toughened safety glass to IS 2553-1 (ISI marked), 5 mm at the least, as EN 14749 asks of vertical glass.',
    check: () => (HL_SPEC.glass.toughened ? [] : [{ level: 'error' as const, message: 'The glass on the specification is not toughened safety glass.' }]) },

  { id: 'std.fixing', kind: 'check', basis: 'standard', tier: 'must', standards: ['en-14749', 'astm-f2057'], families: ALL, source: src('Fixing'),
    applies: (f) => !!f.ir && (isWall(f) || isTall(f)),
    title: 'Held to the wall',
    why: 'A wall-hung cabinet hangs on a pair of hanging brackets; a tall unit or wardrobe (1500 mm or more) is fixed to the wall against tipping (EN 14749 stability and fixings).',
    check: (f) => {
      // what costing gives it, from its own mount and size: a loose piece (a filler, a panel) goes with its run
      let held: { wall_hanger: number; anti_tip: number }, piece = false;
      try {
        const cl = cutList(f.ir!, NO_CTX), d = drill(f);
        held = fixingsOf(f.ir!, cl, d, { mount: f.mount ?? (isWall(f) ? 'wall' : null) });
        piece = unitKind(f.ir!, cl, d) === 'piece';
      } catch { return []; }
      if (piece) return [];
      if (isWall(f) && !held.wall_hanger) return [{ level: 'error' as const, message: 'A wall-hung unit with no hanging brackets in its bill of materials.' }];
      if (!isWall(f) && isTall(f) && !held.anti_tip) return [{ level: 'error' as const, message: `A ${Math.round(f.H)} mm tall unit with no wall fixing against tipping.` }];
      return [];
    } },

  // ============================================================== good-to-haves
  { id: 'std.board-choice', kind: 'check', basis: 'standard', tier: 'must', standards: ['is-303', 'is-12823', 'is-14587'], families: ALL, source: src('Board options'),
    applies: (f) => f.slots.some((s) => s.slot_key === 'carcass' || s.slot_key === 'shutter'),
    title: 'Boards the zone and finish allow',
    why: 'A carcass and its fronts are made of a board the unit\'s zone allows (a wet zone BWP, a kitchen plywood, a dry room any board on the specification), and the front board takes the finish on it (a sprayed or membrane finish only HDHMR or MDF; pre-lam its own board).',
    check: (f) => {
      const o = boardsOf(f), out: { level: 'error'; field: string; message: string }[] = [];
      const Z = BOARD_ZONES[o.zone];
      const c = f.slots.find((s) => s.slot_key === 'carcass')?.substrate_code;
      // a wet zone's carcass is std.wet-zone's to say
      if (c && o.zone !== 'wet' && !Z.carcass.includes(c)) out.push({ level: 'error', field: 'slot.carcass.substrate', message: `A ${boardName(c)} carcass in the ${Z.label.toLowerCase()} zone: ${Z.carcass.map(boardName).join(', ')} only.` });
      const sh = f.slots.find((s) => s.slot_key === 'shutter');
      if (sh?.substrate_code && o.shutter.finish && o.shutter.options.length && !o.shutter.options.includes(sh.substrate_code))
        out.push({ level: 'error', field: 'slot.shutter.substrate', message: `${boardName(sh.substrate_code)} fronts in ${o.shutter.finish} (${Z.label.toLowerCase()}): ${o.shutter.options.map(boardName).join(', ')} only.` });
      if (sh && o.shutter.finish && !o.shutter.options.length && o.shutter.by_finish[o.shutter.finish] !== null)
        out.push({ level: 'error', field: 'slot.shutter.default_shade', message: `A ${o.shutter.finish} front has no board the ${Z.label.toLowerCase()} zone allows: choose another finish.` });
      return out;
    } },

  { id: 'std.board-default', kind: 'derive', basis: 'standard', tier: 'good', standards: ['is-303', 'is-14587'], families: ALL, source: src('Board options'),
    applies: (f) => f.slots.some((s) => (s.slot_key === 'shutter' || s.slot_key === 'carcass') && !s.substrate_code),
    title: 'Boards by rule where none is chosen',
    why: 'A carcass takes BWR plywood (BWP in a wet zone); fronts with a sprayed or membrane finish HDHMR, pre-lam its own board, any other the carcass board where the finish and zone allow, else HDHMR.',
    derive: (f) => {
      const o = boardsOf(f), out: { field: string; label: string; value: string; display: string }[] = [];
      if (f.slots.some((s) => s.slot_key === 'carcass' && !s.substrate_code)) out.push({ field: 'slot.carcass.substrate', label: 'Carcass board', value: o.carcass.default, display: boardName(o.carcass.default) });
      if (f.slots.some((s) => s.slot_key === 'shutter' && !s.substrate_code) && o.shutter.default) out.push({ field: 'slot.shutter.substrate', label: 'Front board', value: o.shutter.default, display: `${boardName(o.shutter.default)} (${o.shutter.finish ?? 'its finish'})` });
      return out;
    } },

  { id: 'std.wet-zone', kind: 'check', basis: 'standard', tier: 'must', standards: ['is-710', 'is-303'], families: ALL, source: src('Wet zones'),
    applies: (f) => WET_UNIT.test(`${f.spec.name ?? ''} ${f.spec.module_class ?? ''} ${f.spec.construction ?? ''}`),
    title: 'BWP carcass in a wet zone',
    why: 'Sink, vanity, hob, dishwasher and utility units stand in water, steam or heat: their carcass is BWP plywood (IS 303 BWP or IS 710 marine), a must-have (PD, 19 Oct 2026; the hob, dishwasher and utility units since 28 Oct), as plywood makers advise round the sink and hob.',
    check: (f) => {
      const c = f.slots.find((s) => s.slot_key === 'carcass')?.substrate_code;
      // BWP only: HDHMR resists moisture but is a wet zone's front board, not its carcass (boards.ts BOARD_ZONES.wet)
      const t = `${f.spec.name ?? ''} ${f.spec.module_class ?? ''}`, what = /vanity|basin|bathroom/i.test(t) ? 'vanity' : /\bhob\b/i.test(t) ? 'hob' : /dish ?washer/i.test(t) ? 'dishwasher' : /utility|washing/i.test(t) ? 'utility' : 'sink';
      return c && BOARD_ZONES.wet.carcass.includes(c) ? [] : [{ level: 'error' as const, field: 'slot.carcass.substrate', message: `A ${what} unit with a ${c ? HL_SPEC.boards[c]?.name ?? c : 'unstated'} carcass: it must be BWP plywood (IS 303 BWP or IS 710).` }];
    } },

  { id: 'std.shelf-span', kind: 'check', basis: 'standard', tier: 'must', standards: ['en-16121', 'kcma-a161'], families: ALL, source: src('Shelves'),
    applies: (f) => !!f.ir && f.ir.parts.some((p) => p.cut?.group === 'shelf'),
    title: 'Shelves within their span',
    why: 'A shelf sags no more than L/200 of its span under the load for its use: 1.5 kg/dm2 kitchen and bathroom, 1.0 wardrobe and storage, 2.0 books and crockery (EN 16121, UNI 11663, ISO 7170 loads). A wider unit takes a support partition.',
    check: (f) => {
      const worst = shelfLoads(f).filter((x) => x.sag > x.allowed).sort((a, b) => b.sag / b.allowed - a.sag / a.allowed)[0];
      return worst ? [{ level: 'error' as const, message: `A ${Math.round(worst.span)} mm shelf of ${Math.round(worst.t)} mm ${worst.board} sags ${worst.sag} mm under ${HL_SPEC.shelf.load_kg_dm2[worst.use]} kg/dm2; L/200 allows ${worst.allowed} mm. Add a support partition (${worst.max} mm is the most this board spans).` }] : [];
    } },
  { id: 'std.shelf-creep', kind: 'check', basis: 'standard', tier: 'good', standards: ['en-16121'], families: ALL, source: src('Shelves'),
    // wardrobes and storage carry their load for years; kitchen, bathroom and TV units are held to the limit (PD, 19 Oct 2026)
    applies: (f) => !!f.ir && f.ir.parts.some((p) => p.cut?.group === 'shelf') && shelfUse(f.spec.module_class ?? '', f.spec.name ?? '') !== 'kitchen',
    title: 'Shelves that stay flat over the years',
    why: 'Loaded for years a board creeps, sagging up to half again: a wardrobe or storage shelf that stays inside L/200 with that allowance will not bow (CATAS, CPA). Kitchen, bathroom and TV units are held to the limit itself (PD, 19 Oct 2026).',
    check: (f) => {
      const worst = shelfLoads(f).filter((x) => x.sag <= x.allowed && x.creep > x.allowed).sort((a, b) => b.creep - a.creep)[0];
      return worst ? [{ level: 'warning' as const, message: `A ${Math.round(worst.span)} mm shelf of ${Math.round(worst.t)} mm ${worst.board} may creep to ${worst.creep} mm over the years (${worst.allowed} mm allowed): a support partition or a stiffer board keeps it flat.` }] : [];
    } },

  { id: 'std.worktop-height', kind: 'check', basis: 'standard', tier: 'must', standards: ['en-1116', 'hl-kitchen'], families: ALL, source: src('Sizes'),
    applies: (f) => f.family === 'kitchen-base' || (plinthFor(f.spec) != null && !isTall(f) && /base/i.test(f.spec.module_class ?? '')),
    title: 'Worktop height',
    why: `A base unit, its plinth and a ${HL_SPEC.worktop.counter_mm} mm counter make a worktop of ${HL_SPEC.worktop.min} to ${HL_SPEC.worktop.max} mm (EN 1116; PD, 28 Oct 2026: "Let's do 850"): 110 mm of plinth under a handle-line unit, 130 under a Gola unit.`,
    check: (f) => {
      // a library unit stands on its module's plinth (its legs); the kitchen base generator on its base parameter
      const F = f.spec.source === 'nucleus' ? f.spec.skirt_mm ?? 100 : f.F;
      const counter = ruleParam('worktop.counter_mm'), lo = ruleParam('worktop.min_mm'), hi = ruleParam('worktop.max_mm');
      const top = f.H + F + counter;
      return top >= lo && top <= hi ? [] : [{ level: 'warning' as const, field: 'param.height_mm', message: `Worktop at ${Math.round(top)} mm (${f.H} high, ${F} plinth, ${counter} counter); ${lo} to ${hi} mm is the range.` }];
    } },

  { id: 'std.wall-depth', kind: 'check', basis: 'standard', tier: 'good', standards: ['en-1116', 'hl-kitchen'], families: ALL, source: src('Sizes'),
    applies: (f) => isWall(f) && !/vanity|loft|panel|filler|mirror/i.test(`${f.spec.module_class ?? ''} ${f.spec.name ?? ''}`) && f.D > 60,
    title: 'Wall unit depth',
    why: `Kitchen wall units are ${HL_SPEC.wallDepth.min} to ${HL_SPEC.wallDepth.max} mm deep (EN 1116 310 to 400; HomeLane 12 in).`,
    check: (f) => (f.D >= HL_SPEC.wallDepth.min && f.D <= HL_SPEC.wallDepth.max ? [] : [{ level: 'warning' as const, field: 'param.depth_mm', message: `${f.D} mm deep; wall units are ${HL_SPEC.wallDepth.min} to ${HL_SPEC.wallDepth.max}.` }]) },

  { id: 'std.plinth', kind: 'check', basis: 'standard', tier: 'good', standards: ['en-1116'], families: ['kitchen-base'], source: src('Sizes'),
    applies: (f) => !f.spec.flags?.suspended && f.mount !== 'wall',
    title: 'Plinth height',
    why: `A floor unit's plinth is at least ${HL_SPEC.plinthMin} mm (EN 1116).`,
    check: (f) => {
      const F = 'base_mm' in f.params ? f.F : (f.spec.skirt_mm ?? f.F);
      return F >= HL_SPEC.plinthMin ? [] : [{ level: 'warning' as const, field: 'param.base_mm', message: `Plinth ${F} mm; at least ${HL_SPEC.plinthMin}.` }];
    } },

  // ============================================================== loads (PD, 28 Oct 2026: "add the five load rules")
  // a drawer on its runners, a flap on its lift-up, a door on its hinges, clothes on a rail, a wall unit on its hangers:
  // the standard's load (EN 14749 Table 1) and the unit's own weight (loads.ts) against what the fitting is rated for
  { id: 'std.drawer-load', kind: 'check', basis: 'standard', tier: 'must', standards: ['en-14749', 'en-15570'], families: ALL, source: src('Loads'),
    applies: (f) => !!f.ir && f.drawers && !!(f.context.accessories || f.context.fittings),
    title: 'Drawers within their runners\' rating',
    why: `A drawer carries ${LOAD_SPEC.drawer_kg_dm3} kg a dm3 of its inside (EN 14749) and its own box and front, as the makers rate a drawer: the system under it is rated for that at least (the rating its name states in the module library, Hettich InnoTech 30 kg). Wider than ${LOAD_SPEC.drawer.max_w} mm, no stabiliser holds it square.`,
    check: (f) => {
      const acc = f.context.accessories ?? [], fit = f.context.fittings ?? [], boardOf = boardOfFacts(f);
      const widest = widestOf(f);
      return drawerLoads(f.ir!, f.fronts.filter((x) => x.kind === 'drawer'), boardOf).flatMap((now) => {
        // the family is one SKU across its widths: the drawer as made, and at the widest its range allows
        const d = widest > f.W ? drawerAtWidth(now, f.W - 2 * f.T, widest - 2 * f.T) : now, at = widest > f.W ? ` at the family's widest, ${widest} mm,` : '';
        if (d.w > LOAD_SPEC.drawer.max_w) return [{ level: 'error' as const, message: `${d.name} is ${d.w} mm wide${at}: no drawer system holds a drawer wider than ${LOAD_SPEC.drawer.max_w} mm square. Split it in two, or narrow the range.` }];
        const sys = drawerSystemFor(acc, f.D, d.h, d.w)?.pick.name ?? runnerFor(fit, f.D, d.w)?.name ?? null, rated = ratedKg(sys);
        return rated == null || d.total <= rated ? [] : [{ level: 'error' as const, message: `${d.name} (${d.w} x ${d.h} mm)${at} carries ${d.total} kg: ${d.content} kg in its ${d.inner_dm3} dm3 at ${LOAD_SPEC.drawer_kg_dm3} kg/dm3 and ${d.self} kg of its own; ${sys} is rated ${rated} kg. A system of a higher class, or a narrower range or lower drawer.` }];
      });
    } },
  { id: 'std.drawer-wide', kind: 'check', basis: 'standard', tier: 'must', standards: ['en-15570'], families: ALL, source: src('Loads'),
    applies: (f) => !!f.ir && f.drawers && !!(f.context.accessories || f.context.fittings),
    title: 'Wide drawers on the heavy class',
    why: `A drawer wider than ${LOAD_SPEC.drawer.wide} mm runs on a system of ${LOAD_SPEC.drawer.wide_kg} kg or more, as Hettich advises for its 70 kg class (Blum: 65 and 70 kg for wide pull-outs).`,
    check: (f) => {
      const acc = f.context.accessories ?? [], fit = f.context.fittings ?? [];
      const widest = widestOf(f);
      return drawerLoads(f.ir!, f.fronts.filter((x) => x.kind === 'drawer'), boardOfFacts(f)).flatMap((now) => {
        const d = widest > f.W ? drawerAtWidth(now, f.W - 2 * f.T, widest - 2 * f.T) : now;
        const sys = drawerSystemFor(acc, f.D, d.h, d.w)?.pick.name ?? runnerFor(fit, f.D, d.w)?.name ?? null, rated = ratedKg(sys);
        return d.w > LOAD_SPEC.drawer.wide && d.w <= LOAD_SPEC.drawer.max_w && rated != null && rated < LOAD_SPEC.drawer.wide_kg
          ? [{ level: 'warning' as const, message: `${d.name} is ${d.w} mm wide${widest > f.W ? ' at the family\'s widest' : ''} on ${sys} (${rated} kg): a drawer this wide runs on the ${LOAD_SPEC.drawer.wide_kg} kg class or more.` }] : [];
      });
    } },
  { id: 'std.lift-up-load', kind: 'check', basis: 'standard', tier: 'must', standards: ['lift-up-sizing'], families: ALL, source: src('Loads'),
    applies: (f) => !!f.ir && f.fronts.some((x) => x.kind === 'flap') && !!f.context.accessories,
    title: 'Lift-ups sized to the flap',
    why: 'A lift-up is chosen by the cabinet\'s height and the flap\'s weight with its handle (Hafele Free Fold by its table; a gas lift by its spring, Hepo 3.2 to 35 kg). A flap outside its fitting\'s range drops or will not stay up.',
    check: (f) => {
      const flaps = f.fronts.filter((x) => x.kind === 'flap'), names = new Set(flaps.map((x) => x.name));
      const folding = flaps.length > 1 || /dual|fold/i.test(`${f.spec.construction ?? ''} ${f.spec.name ?? ''}`);
      const l = liftUpFor(f.context.accessories ?? [], f.H, folding);
      if (!l) return [];
      const boardOf = boardOfFacts(f), kg = Math.round(f.ir!.parts.filter((p) => !p.context && p.of && names.has(p.of)).reduce((s, p) => s + partKg(p, boardOf), 0) * 10) / 10;
      // a flap whose parts cannot be found (a composite's) is not weighed: nothing is said rather than a guess
      if (kg <= 0) return [];
      if (/free fold/i.test(l.name)) {
        const band = LOAD_SPEC.free_fold.find(([lo, hi]) => f.H >= lo && f.H <= hi);
        if (!band) return [{ level: 'warning' as const, message: `${l.name} on a ${Math.round(f.H)} mm cabinet: its table has no row for that height (${LOAD_SPEC.free_fold.map(([lo, hi]) => `${lo} to ${hi}`).join(', ')} mm).` }];
        return kg < band[2] || kg > band[3] ? [{ level: 'warning' as const, message: `The flaps weigh ${kg} kg without a handle; ${l.name} takes ${band[2]} to ${band[3]} kg on a ${band[0]} to ${band[1]} mm cabinet.` }] : [];
      }
      return /gas|hepo/i.test(l.name) && (kg < LOAD_SPEC.gas_lift.min || kg > LOAD_SPEC.gas_lift.max)
        ? [{ level: 'warning' as const, message: `The flap weighs ${kg} kg without a handle; ${l.name} takes ${LOAD_SPEC.gas_lift.min} to ${LOAD_SPEC.gas_lift.max} kg.` }] : [];
    } },
  { id: 'std.hinge-weight', kind: 'check', basis: 'standard', tier: 'must', standards: ['hinge-count'], families: ALL, source: src('Loads'),
    applies: (f) => !!f.ir && f.fronts.some((x) => x.kind === 'shutter'),
    title: 'Hinges for the door\'s weight',
    why: `A door has the hinges its weight needs as well as its height: 2 up to ${LOAD_SPEC.hinge_kg[0][0]} kg, 3 up to ${LOAD_SPEC.hinge_kg[1][0]}, 4 up to ${LOAD_SPEC.hinge_kg[2][0]}, 5 up to ${LOAD_SPEC.hinge_kg[3][0]} (Hettich, doors up to 600 mm wide), 6 up to ${LOAD_SPEC.hinge_kg[4][0]} and 7 up to ${LOAD_SPEC.hinge_kg[5][0]} (Blum), one more past 600 wide. The drilling gives the higher of the counts by height and by weight.`,
    check: (f) => {
      const d = drill(f); if (!d) return [];
      const boardOf = boardOfFacts(f);
      return d.doors.flatMap((door) => {
        const w = door.x1 - door.x0, kg = frontKg(f.ir!, door.ref, door, boardOf), need = hingesForWeight(kg, w);
        const have = d.hinge_marks.filter((m) => m.door === door.ref && m.at[1] >= door.y0 - 1 && m.at[1] <= door.y1 + 1 && m.at[0] >= door.x0 - 60 && m.at[0] <= door.x1 + 60).length;
        if (need == null) return [{ level: 'warning' as const, message: `${door.ref} (${Math.round(w)} x ${Math.round(door.y1 - door.y0)} mm) weighs ${kg} kg, past the ${LOAD_SPEC.hinge_kg[3][0]} kg the hinge chart covers: heavier hinges, or a trial fitting with the maker.` }];
        return have >= need ? [] : [{ level: 'warning' as const, message: `${door.ref} (${Math.round(w)} x ${Math.round(door.y1 - door.y0)} mm) weighs ${kg} kg and has ${have} hinge${have === 1 ? '' : 's'}; its weight needs ${need}.` }];
      });
    } },
  { id: 'std.door-width', kind: 'check', basis: 'standard', tier: 'must', standards: ['hinge-count'], families: ALL, source: src('Loads'),
    applies: (f) => !!f.ir && f.fronts.some((x) => x.kind === 'shutter' && !!x.hinge),
    title: 'Hinged doors no wider than the hinge charts',
    why: `The hinge makers chart doors up to 600 mm wide (Hettich), ${LOAD_SPEC.hinge_wide} with one more hinge (Blum): a wider door sags off its hinges. A wider opening takes two doors, checked at the size made and at the family's widest.`,
    check: (f) => {
      const d = drill(f); if (!d) return [];
      const widest = widestOf(f), inside = f.W - 2 * f.T;
      return d.doors.flatMap((door) => {
        const now = door.x1 - door.x0, w = Math.round(widest > f.W ? now + (widest - f.W) * Math.min(1, now / Math.max(1, inside)) : now);
        return w > LOAD_SPEC.hinge_wide + 0.5 ? [{ level: 'error' as const, message: `${door.ref} is ${w} mm wide${widest > f.W && w > now + 1 ? ` at the family's widest, ${widest} mm,` : ''}: hinged doors go to ${LOAD_SPEC.hinge_wide} mm at the most (Hettich, Blum). Two doors, or a narrower range.` }] : [];
      });
    } },
  { id: 'std.push-open', kind: 'check', basis: 'standard', tier: 'must', standards: ['push-to-open'], families: ALL, source: src('Loads'),
    applies: (f) => !!f.ir && ((f.ir.metrics.push_open ?? 0) > 0 || PUSH_OPEN.test(`${f.spec.name ?? ''} ${f.spec.construction ?? ''}`)),
    title: 'Push to open within the makers\' limits',
    why: `A push-to-open door is up to ${LOAD_SPEC.push.door_w} mm wide, ${LOAD_SPEC.push.door_kg} kg and ${LOAD_SPEC.push.door_h} mm high, on unsprung hinges with one push unit a leaf (Hafele, Blum TIP-ON); a drawer carries ${LOAD_SPEC.push.drawer_kg} kg in all at the most (Hettich Push to open Silent); a flap's cabinet is ${LOAD_SPEC.push.flap_h[0]} to ${LOAD_SPEC.push.flap_h[1]} mm high and up to ${LOAD_SPEC.push.flap_w} mm wide (Blum AVENTOS HK top TIP-ON). At the size made and at the family's widest.`,
    check: (f) => {
      const P = LOAD_SPEC.push, out: { level: 'error'; message: string }[] = [], widest = widestOf(f), inside = f.W - 2 * f.T, at = widest > f.W ? ` at the family's widest, ${widest} mm` : '';
      const d = drill(f);
      for (const door of d?.doors ?? []) {
        const now = door.x1 - door.x0, w = Math.round(widest > f.W ? now + (widest - f.W) * Math.min(1, now / Math.max(1, inside)) : now), h = door.y1 - door.y0, kg = door.kg ?? 0;
        if (w > P.door_w + 0.5) out.push({ level: 'error', message: `${door.ref} is ${w} mm wide${at}: a push-to-open door goes to ${P.door_w} mm.` });
        if (kg > P.door_kg) out.push({ level: 'error', message: `${door.ref} weighs ${kg} kg: a push-to-open door goes to ${P.door_kg} kg.` });
        if (h > P.door_h) out.push({ level: 'error', message: `${door.ref} is ${Math.round(h)} mm high: a push-to-open door goes to ${P.door_h} mm.` });
      }
      for (const now of drawerLoads(f.ir!, f.fronts.filter((x) => x.kind === 'drawer'), boardOfFacts(f))) {
        const dl = widest > f.W ? drawerAtWidth(now, inside, widest - 2 * f.T) : now;
        if (dl.total > P.drawer_kg) out.push({ level: 'error', message: `${dl.name} carries ${dl.total} kg${at}: a push-to-open drawer goes to ${P.drawer_kg} kg in all.` });
      }
      if (f.fronts.some((x) => x.kind === 'flap') && (f.H < P.flap_h[0] || f.H > P.flap_h[1] || widest > P.flap_w))
        out.push({ level: 'error', message: `A push-to-open flap on a ${Math.round(f.H)} mm high, ${widest} mm wide cabinet: ${P.flap_h[0]} to ${P.flap_h[1]} mm high and up to ${P.flap_w} mm wide.` });
      return out.slice(0, 4);
    } },
  { id: 'std.rail-span', kind: 'check', basis: 'standard', tier: 'must', standards: ['en-14749', 'din-68890'], families: ALL, source: src('Loads'),
    applies: (f) => !!f.ir && railSpans(f.ir).length > 0,
    title: 'Hanging rails within their span',
    why: `A clothes rail carries ${LOAD_SPEC.rail_kg_m} kg a metre (EN 14749); a 30 x 15 mm oval steel rail spans ${LOAD_SPEC.rail.max_free} mm free at the most (Hettich, DIN 68890).`,
    check: (f) => railSpans(f.ir!).filter((r) => r.span > LOAD_SPEC.rail.max_free)
      .map((r) => ({ level: 'error' as const, message: `A ${r.length} mm hanging rail carries ${r.kg} kg of clothes and spans ${r.span} mm free: ${LOAD_SPEC.rail.max_free} mm at the most. A partition, or a centre support.` })) },
  { id: 'std.rail-support', kind: 'check', basis: 'standard', tier: 'must', standards: ['din-68890'], families: ALL, source: src('Loads'),
    applies: (f) => !!f.ir && railSpans(f.ir).length > 0,
    title: 'A centre support on a long rail',
    why: `A hanging rail longer than ${LOAD_SPEC.rail.support_from} mm takes a centre support (Hettich), so a full rail does not bow.`,
    check: (f) => railSpans(f.ir!).filter((r) => r.span > LOAD_SPEC.rail.support_from && r.span <= LOAD_SPEC.rail.max_free)
      .map((r) => ({ level: 'warning' as const, message: `A ${r.length} mm hanging rail (${r.kg} kg of clothes) spans ${r.span} mm free: a centre support from ${LOAD_SPEC.rail.support_from} mm.` })) },
  { id: 'std.wall-hangers', kind: 'check', basis: 'standard', tier: 'must', standards: ['en-14749', 'en-15939'], families: ALL, source: src('Loads'),
    applies: (f) => !!f.ir && isWall(f),
    title: 'Wall units within their hangers\' rating',
    why: `A wall unit's hangers hold its own weight and ${LOAD_SPEC.storage_kg_dm2} kg a dm2 on its bottom and every shelf (EN 14749), at the rating for its shape (EN 15939: a unit lower than it is deep holds less). The bill of materials names no hanger, so a pair is taken at ${LOAD_SPEC.hanger_pair_kg} kg (Hettich SAH 215, 45 kg each), to confirm.`,
    check: (f) => {
      let pairs = 0;
      try {
        const cl = cutList(f.ir!, NO_CTX), d = drill(f);
        if (unitKind(f.ir!, cl, d) === 'piece') return [];
        pairs = fixingsOf(f.ir!, cl, d, { mount: f.mount ?? 'wall' }).wall_hanger;
      } catch { return []; }
      if (!pairs) return [];
      const low = f.H < f.D, cap = Math.round(pairs * LOAD_SPEC.hanger_pair_kg * (low ? LOAD_SPEC.hanger_frame_c : 1));
      const l = hungLoad(f.ir!, boardOfFacts(f));
      return l.total <= cap ? [] : [{ level: 'warning' as const, message: `${l.total} kg on its hangers (${l.self} kg of its own, ${l.stored} kg on ${l.surface_dm2} dm2 of shelf and bottom); ${pairs} pair${pairs === 1 ? '' : 's'} hold${pairs === 1 ? 's' : ''} ${cap} kg${low ? ', lower than it is deep' : ''}. Another pair, or a stronger hanger.` }];
    } },

  { id: 'policy.closed', kind: 'check', basis: 'policy', tier: 'good', families: ALL, source: { title: 'HomeLane policy: closed units (PD, 18 Oct 2026)', locator: 'core/closure.ts' },
    applies: (f) => !!f.ir && !OPEN_BY_DESIGN.test(`${f.spec.name ?? ''} ${f.spec.module_class ?? ''} ${f.spec.construction ?? ''}`),
    title: 'A closed unit',
    why: 'Wardrobes, lofts, TV units and cabinets have a side panel each end, a top and fronts over the opening, unless they are open by design. An L corner has an end side on each arm and none at the inner corner; a frame loft is closed in place, by the walls, ceiling and unit round it, with loft side panels, a top filler and a loft base where they are not (Frame and Shutter Loft CID V3, AWS 10).',
    check: (f) => { const c = closureOf(f.ir!); return c.applies && !c.closed && !c.inPlace ? [{ level: 'warning' as const, message: `Open: ${c.open.join('; ')}.` }] : []; } },

  { id: 'policy.family-code', kind: 'check', basis: 'policy', tier: 'must', families: ALL, source: { title: 'One code per family (PD, 19 Oct 2026)', locator: 'core/families.ts' },
    title: 'One code per family',
    why: 'A library unit is coded by its module, never a width: one SKU carries the family and is made at any size its ranges and steps allow. A second SKU in a family goes back.',
    check: (f) => {
      const frameLoft = /frame and shutter|frame & shutter/i.test(f.spec.construction ?? '') && /loft/i.test(`${f.spec.module_class ?? ''} ${f.spec.construction ?? ''}`);
      const fam = familyCode({ code: f.spec.code, own_top: (f.spec as { own_top?: boolean }).own_top }, { frameLoft, bay_mm: Number(f.params.bay_mm) || null });
      return f.code === fam ? [] : [{ level: 'error' as const, message: `${f.code} is not its family's code, ${fam}: one SKU carries the family. Make that one at the size wanted, or close this one.` }];
    } },
];

/** Rules over the catalogue as a whole rather than one SKU: the server checks them (the register and the system check),
 *  as they need the other SKUs; they are here so the register lists them and the rule set's fingerprint takes them in. */
export const CATALOGUE_RULES: Rule[] = [
  { id: 'policy.price-rule', kind: 'check', basis: 'policy', tier: 'must', families: [], source: { title: 'The price rule (PD, 21 Oct 2026: "take the input material costs, then put the markup on top of it")', locator: 'core priceRule.ts, server services/priceRule.ts' },
    title: 'Priced by the rule',
    why: "A price is what the piece costs us, made or bought, delivered and fitted, times its markup: the woodwork's, a service's, curtains', loose furniture's or an appliance's, each holding its margin at the deepest discount SpaceCraft gives it, line by line where a piece holds more than one kind. A price under the floor at the deepest discount fails the system check; a bought piece with no buying price is shown as not checked." },
  { id: 'policy.one-product', kind: 'check', basis: 'policy', tier: 'must', families: [], source: { title: 'One SKU per product (PD, 19 Oct 2026: whatever is duplicate goes back)', locator: 'server services/families.ts productTwins' },
    title: 'One SKU per product',
    why: 'A bought-in piece (a bed, a sofa, an appliance) is one SKU for each of its sizes: two live SKUs with the same name, category and size are one product twice. Keep one, close the other.' },
];
