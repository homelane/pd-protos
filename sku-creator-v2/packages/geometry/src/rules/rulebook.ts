// The construction rulebook, phase 1: kitchen base units (handle, Gola and G-profile lines) and the rules
// every library module shares. Each rule cites where it comes from. Sources:
//   CID V4      Floor Standing Handle & Gola Kitchen, construction and installation document V4
//   Blind 2026  Blind Corner fixed shutter width 2026 (CID/PID)
//   Library     the module's own definition in the Nucleus export (ranges, formulas, fronts)
//   Indian 2024 Indian Household kitchen modules CID 2024 (base modules drawn 560 deep, 580 with the shutter)
//   Quotes      HomeLane quote samples, Apr 2026 price version (the price only)
//   Conventions HomeLane practice inferred from quotes and SpaceCraft; advice until Category approves them

import { CUT_TO_SITE, PLINTH_MM, sizedBy } from '../sizes.js';
import { ruleParam } from './params.js';
import { drilling } from '../drilling.js';
import type { Rule, RuleFacts, RuleSource } from './engine.js';
import { HARDWARE_RULES } from './hardware.js';
import { MODEL_RULES } from './model.js';
import { STANDARD_RULES } from './standards.js';

const KB = 'catalogue-docs/spacecraft-pro/kitchen';
const CID_V4: RuleSource = { title: 'Floor Standing Handle & Gola Kitchen CID V4', doc: `${KB}/floor-standing-handle-gola-kitchen.md`, locator: "How it's built & installed" };
const CID_V4_VAR: RuleSource = { ...CID_V4, locator: 'Variants & dimensions' };
const BLIND_2026: RuleSource = { title: 'Blind Corner fixed shutter width 2026 (CID/PID)', doc: `${KB}/blind-corner-fixed-shutter-width-2026.md`, locator: "How it's built & installed" };
const LIBRARY: RuleSource = { title: 'Module library (Nucleus export)', locator: "the module's own definition" };
const INDIAN_2024: RuleSource = { title: 'Indian Household kitchen modules CID 2024', doc: `${KB}/indian-household-kitchen-modules-cid.md`, locator: 'Grinder pullout p7, sink drawer unit p11 (plans)', quote: 'carcass 560, 580 with the shutter' };
const PRICE: RuleSource = { title: 'The price rule (PD, 21 Oct 2026) on the market rate card (Oct 2026); HomeLane quote samples (Apr 2026) to compare', doc: 'catalogues/quote-prices-2026-04.csv' };

const near = (a: number, b: number, tol = 2) => Math.abs(a - b) <= tol;
const hinged = (f: RuleFacts) => f.fronts.filter((x) => x.kind === 'shutter');
const hasParam = (f: RuleFacts, key: string) => key in f.params;

export const RULEBOOK: Rule[] = [
  // ------------------------------------------------------------- construction (derive)
  { id: 'kb.board-18', kind: 'derive', basis: 'cid', families: ['kitchen-base'], source: CID_V4,
    title: 'Board 18 mm', why: 'Sides, top reaper, bottom and shutters are 18 mm board.',
    derive: (f) => [
      ...(hasParam(f, 'board_mm') ? [{ field: 'param.board_mm', label: 'Board thickness (T)', value: 18, display: '18 mm' }] : []),
      { field: 'spec.board_mm', label: 'Board', value: 18, display: '18 mm' },
    ] },
  { id: 'kb.back-8', kind: 'derive', basis: 'cid', families: ['kitchen-base'], source: CID_V4,
    title: 'Back panel 8 mm', why: 'The back panel is 8 mm, 18 mm on open units.',
    derive: (f) => [{ field: 'spec.back_panel_mm', label: 'Back panel', value: f.open ? 18 : 8, display: `${f.open ? 18 : 8} mm` }] },
  { id: 'kb.legs', kind: 'derive', basis: 'cid', families: ['kitchen-base'], source: { ...CID_V4, quote: 'minimum 4 legs (6 for blind-corner units)' },
    title: 'Legs', why: 'Each cabinet stands on at least 4 legs screwed to the bottom panel, 6 on blind-corner units.',
    derive: (f) => [{ field: 'spec.legs', label: 'Legs', value: f.blindCorner ? 6 : 4, display: `${f.blindCorner ? 6 : 4} PVC legs` }] },
  { id: 'kb.assembly', kind: 'derive', basis: 'cid', families: ['kitchen-base'], source: CID_V4,
    title: 'Assembly', why: 'Carcasses assemble with minifix sets; neighbouring cabinets join with cabinet connectors.',
    derive: () => [{ field: 'spec.assembly', label: 'Assembly', value: 'Minifix sets, cabinet connectors', display: 'Minifix sets, cabinet connectors' }] },
  { id: 'kb.skirting', kind: 'derive', basis: 'cid', families: ['kitchen-base'], source: CID_V4,
    title: 'Skirting', why: 'PVC skirting clips onto the PVC legs; it is cut in the factory, never on site.',
    derive: () => [{ field: 'spec.skirting', label: 'Skirting', value: 'PVC on PVC legs, factory cut', display: 'PVC on PVC legs, factory cut' }] },
  { id: 'kb.plinth', kind: 'derive', basis: 'library', families: ['kitchen-base'], source: LIBRARY, applies: (f) => hasParam(f, 'base_mm'),
    title: 'Plinth height', why: "The plinth (F in the module's formulas) puts a 20 mm counter at 850 mm (EN 1116; PD, 28 Oct 2026): 110 mm under a handle-line unit, 130 under a Gola unit.",
    derive: (f) => { const v = f.line === 'gola' ? PLINTH_MM.gola : PLINTH_MM.handle; return [{ field: 'param.base_mm', label: 'Base / plinth (F)', value: v, display: `${v} mm` }]; } },
  { id: 'kb.depth-560', kind: 'derive', basis: 'cid', families: ['kitchen-base'], source: INDIAN_2024,
    applies: (f) => hasParam(f, 'depth_mm') && !f.lCorner,
    title: 'Depth 560', why: 'Kitchen base units are 560 deep in the carcass, 580 with the shutter, as the construction documents draw them (all 27 base lines HomeLane quoted in Apr 2026 are 560 too).',
    derive: () => [{ field: 'param.depth_mm', label: 'Depth', value: 560, display: '560 mm' }] },
  { id: 'kb.handle', kind: 'derive', basis: 'library', families: ['kitchen-base'], source: LIBRARY,
    title: 'Handle', why: 'Handle-line fronts take a bar handle; Gola and G-profile fronts open on the profile, with no handle.',
    derive: (f) => f.line === 'handle'
      ? (hasParam(f, 'handle') ? [{ field: 'param.handle', label: 'Handle', value: 'bar', display: 'Bar handle' }] : [])
      : [{ field: 'spec.handle', label: 'Handle', value: f.line === 'gola' ? 'Gola profile' : 'G profile', display: `${f.line === 'gola' ? 'Gola' : 'G'} profile, no handle` }] },
  { id: 'kb.price', kind: 'derive', basis: 'convention', families: ['kitchen-base'], source: PRICE,
    applies: (f) => !!f.context.estimate,
    title: 'Price', why: "Priced by the price rule (PD, 21 Oct 2026): what it costs made, delivered and fitted at the rate card's market rates, times the woodwork's markup, which holds its target margin at the deepest discount. HomeLane's quoted price for the module, where a quote has it, is shown beside it to compare, not used.",
    derive: (f) => {
      const e = f.context.estimate, q = f.context.quote;
      if (!e) return [];
      const mrp = Math.round(e.mrp * e.gap / 10) * 10;
      return [{ field: 'pricing', label: 'Price', value: mrp, display: `₹${mrp.toLocaleString('en-IN')} (the price rule${q && !f.spec.own_top ? `; HomeLane quoted ₹${q.price.toLocaleString('en-IN')}` : ''})`, reference_id: e.reference_id, locator: e.locator }];
    } },

  // ------------------------------------------------------------- what can be built (check)
  { id: 'kb.filler-50', kind: 'check', basis: 'cid', tier: 'must', families: ['kitchen-base'], source: CID_V4,
    title: 'Fillers 50 mm or more', why: 'Fillers are at least 50 mm wide.',
    check: (f) => f.fronts.filter((x) => x.kind === 'filler' && x.w < ruleParam('filler.least_mm') - 0.5)
      .map((x) => ({ level: 'error' as const, message: `${x.name} is ${Math.round(x.w)} mm wide; fillers are at least ${ruleParam('filler.least_mm')} mm.` })) },
  { id: 'kb.blind-door-450', kind: 'check', basis: 'cid', tier: 'must', families: ['kitchen-base'], source: { ...BLIND_2026, quote: 'Shutter width stays 450mm across all overall widths' },
    applies: (f) => f.blindCorner,
    title: 'Blind-corner door 450', why: 'A blind-corner door is always 450 mm wide; the blind panel takes up the rest of the width.',
    check: (f) => hinged(f).filter((x) => !near(x.w, ruleParam('blind.door_mm')))
      .map((x) => ({ level: 'error' as const, message: `The door is ${Math.round(x.w)} mm wide; blind-corner doors are fixed at ${ruleParam('blind.door_mm')} mm (Blind Corner 2026). Use the module's 450W-S version.` })) },
  { id: 'kb.corner-accessory', kind: 'check', basis: 'cid', tier: 'good', families: ['kitchen-base'], source: CID_V4_VAR, applies: (f) => f.blindCorner,
    title: 'Corner accessory width', why: 'Corner accessories (Magic Corner, carousels) fit cabinets 1100 to 1250 mm wide.',
    check: (f) => { const lo = ruleParam('corner.accessory_min_mm'), hi = ruleParam('corner.accessory_max_mm'); return f.W < lo || f.W > hi ? [{ level: 'warning' as const, field: 'param.width_mm', message: `At ${f.W} mm this corner can't take a corner accessory (they need ${lo} to ${hi} mm).` }] : []; } },
  { id: 'kb.drawer-fascia', kind: 'check', basis: 'cid', tier: 'good', families: ['kitchen-base'], source: CID_V4_VAR, applies: (f) => f.drawers,
    title: 'Drawer fronts', why: 'Innotech drawer fronts are 130 to 187.5 mm (regular) or 307 to 750 mm (pot and pan).',
    check: (f) => f.fronts.filter((x) => x.kind === 'drawer' && !((x.h >= 128 && x.h <= 189.5) || (x.h >= 305 && x.h <= 752)))
      .map((x) => ({ level: 'warning' as const, message: `${x.name} is ${Math.round(x.h)} mm high: outside Innotech's 130-187.5 (regular) and 307-750 (pot and pan).` })) },
  { id: 'kb.max-colours', kind: 'check', basis: 'cid', tier: 'must', families: ['kitchen-base'], source: CID_V4,
    title: 'At most 3 colours', why: 'A product takes at most 3 colours: shutter, visible side and filler.',
    check: (f) => {
      const shades = new Set(f.slots.filter((s) => s.slot_key !== 'carcass').map((s) => s.default_shade_code).filter(Boolean));
      return shades.size > 3 ? [{ level: 'error' as const, message: `${shades.size} colours on show; a product takes at most 3 (shutter, visible side, filler).` }] : [];
    } },
  { id: 'kb.no-glass-filler', kind: 'check', basis: 'cid', tier: 'must', families: ['kitchen-base'], source: CID_V4,
    applies: (f) => f.fronts.some((x) => x.kind === 'filler'),
    title: 'No glass fillers', why: 'Fillers and visible sides cannot be lacquered glass; they are laminate or acrylic.',
    check: (f) => {
      const shade = f.slots.find((s) => s.slot_key === 'shutter')?.default_shade_code;
      const fin = shade ? f.context.finishOf?.[shade] : undefined;
      return fin === 'glass' ? [{ level: 'error' as const, field: 'slot.shutter', message: 'The fillers would take the lacquered-glass shutter colour; fillers are laminate or acrylic.' }] : [];
    } },
  { id: 'kb.drilling', kind: 'check', basis: 'library', tier: 'good', families: ['kitchen-base'], source: LIBRARY, applies: (f) => !!f.ir,
    title: 'Drilling', why: 'Hinge plates, dowels and connectors must not land on each other or on the wrong panel.',
    check: (f) => { try { return drilling(f.ir!).issues.slice(0, 4).map((x) => ({ level: 'warning' as const, message: x.message })); } catch { return []; } } },

  // ------------------------------------------------------------- with the rest of the catalogue (fit)
  { id: 'kb.line-height', kind: 'fit', basis: 'cid', tier: 'good', families: ['kitchen-base'],
    source: { ...CID_V4, locator: 'Generic principles p13 and p16', quote: 'end panel aligned from the bottom panel of shutter module till countertop level' },
    applies: (f) => !!f.context.lineHeight,
    title: 'Same height as the line', why: "Bases in one kitchen line share one height: the counter lies on them at one level and end panels run up to it (CID V4). The line's height is the live catalogue's.",
    // the height follows the line wherever the module's own range reaches it
    derive: (f) => {
      const L = f.context.lineHeight!, p = f.paramDefs.find((x) => x.key === 'height_mm');
      const reach = p && (p.min_value == null || L.mm >= p.min_value) && (p.max_value == null || L.mm <= p.max_value);
      return reach ? [{ field: 'param.height_mm', label: 'Height', value: L.mm, display: `${L.mm} mm, as the ${f.line} line` }] : [];
    },
    check: (f) => {
      const L = f.context.lineHeight!, p = f.paramDefs.find((x) => x.key === 'height_mm');
      const reach = p && (p.min_value == null || L.mm >= p.min_value) && (p.max_value == null || L.mm <= p.max_value);
      if (near(f.H, L.mm, 0.5) || reach) return [];
      const d = Math.round(L.mm - f.H);
      return [{ level: 'warning', field: 'param.height_mm', message: `${f.line} bases are ${L.mm} mm high in the live catalogue (${L.count} SKUs); this one is ${f.H}, so it sits ${Math.abs(d)} mm ${d > 0 ? 'under' : 'above'} the counter${d > 0 ? `: it needs a ${d} mm packer` : ''}.` }];
    } },

  // ------------------------------------------------------------- every library module
  { id: 'lib.size', kind: 'allow', basis: 'library', families: ['kitchen-base', 'library-module'], source: LIBRARY,
    title: 'Size range', why: "Each size stays inside the module's own range and steps.",
    allow: (f) => (['width_mm', 'height_mm', 'depth_mm'] as const).map((k) => {
      const p = f.paramDefs.find((x) => x.key === k), lo = p?.min_value ?? null, hi = p?.max_value ?? null;
      return { field: `param.${k}`, label: k === 'width_mm' ? 'Width' : k === 'height_mm' ? 'Height' : 'Depth', options: [],
        display: lo != null && hi != null ? (lo === hi ? `${lo} mm (fixed)` : `${lo} to ${hi} mm${p?.step && p.step > 1 ? `, in ${p.step} mm steps` : ''}`) : 'as stated' };
    }) },
  { id: 'lib.steps', kind: 'check', basis: 'library', tier: 'must', families: ['kitchen-base', 'library-module'], source: LIBRARY,
    title: 'Sizes it is made at',
    why: "A unit is made at its standard size (its default) and at its range's other sizes, in steps from the least: the default lies inside the range, and the steps reach the range's top.",
    check: (f) => (['width_mm', 'height_mm', 'depth_mm'] as const).flatMap((k) => {
      const p = f.paramDefs.find((x) => x.key === k);
      if (!p || p.min_value == null || p.max_value == null) return [];
      const word = k.replace('_mm', ''), d = Number(p.default_value), lo = p.min_value, hi = p.max_value;
      if (lo > hi) return [{ level: 'error' as const, field: `param.${k}`, message: `Its ${word} range runs backwards: ${lo} to ${hi} mm.` }];
      if (d < lo || d > hi) return [{ level: 'error' as const, field: `param.${k}`, message: `Its standard ${word}, ${d} mm, is outside its range of ${lo} to ${hi} mm.` }];
      if (p.step && p.step > 1 && (hi - lo) % p.step !== 0) return [{ level: 'error' as const, field: `param.${k}`, message: `Its ${word} steps of ${p.step} mm from ${lo} never reach ${hi} mm: the range's top cannot be made.` }];
      // the standard steps (core sizes.ts; PD, 28 Oct 2026: "not 1 mm"): a library unit made in widths of 50 mm on the grid,
      // heights of 50 and depths of 10 round its standard size; a filler or panel cut to the site keeps its own. Since
      // 6 Nov 2026 a library module keeps its own steps, module by module from Nucleus (PD), while size.own_steps is on
      // since 8 Nov 2026 a unit whose sizes follow another part's (sliding doors, a basket, a pull-out, a corner fitting,
      // an appliance it houses: sizes.ts SIZED_BY_PART) keeps its own too (PD: "we can't do them in steps of 5")
      const said = `${f.spec.name ?? ''} ${f.spec.module_class ?? ''} ${f.spec.construction ?? ''} ${f.category ?? ''}`;
      if (f.family === 'library-module' && hi > lo && !ruleParam('size.own_steps') && !CUT_TO_SITE.test(said) && !sizedBy(said, k)) {
        const s = ruleParam(`size.step_${k.replace('_mm', '')}_mm`), on = k === 'width_mm' ? (x: number) => x % s === 0 : (x: number) => (x - d) % s === 0;
        // a coarser step on the grid is a family made in a few sizes by design (1800 or 2100), and stands
        if (!p.step || p.step % s !== 0 || !on(lo) || !on(hi) || (k === 'width_mm' && !on(d))) return [{ level: 'error' as const, field: `param.${k}`, message: `Its ${word} is made in ${p.step ?? 1} mm steps from ${lo} to ${hi}: the standard is ${s} mm${k === 'width_mm' ? ' on the grid' : ` round its standard ${d} mm`}.` }];
      }
      return [];
    }) },
  { id: 'lib.fronts', kind: 'derive', basis: 'library', families: ['kitchen-base', 'library-module'], source: LIBRARY,
    title: 'Fronts', why: "Door, drawer and filler sizes come from the module's own formulas, so they follow the size.",
    derive: (f) => [{ field: 'info.fronts', label: 'Fronts', value: f.fronts.length,
      display: f.fronts.map((x) => `${x.name} ${Math.round(x.w)} x ${Math.round(x.h)}`).join(' · ') || 'Open unit, no fronts' }] },

  // ------------------------------------------------------------- the model itself (rules/model.ts)
  ...MODEL_RULES,

  // ------------------------------------------------------------- the standards on record (rules/standards.ts, 19 Oct 2026)
  ...STANDARD_RULES,
  ...HARDWARE_RULES,
];
