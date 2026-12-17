// The rule set's version (PD, 20 Oct 2026: version the rules). Every rule has the date its definition took effect (the
// change log below), and the set has a version: the date of its latest change and a fingerprint of everything the
// rules decide with (each rule's definition and its code, the HomeLane specification, the board rule, the drilling
// rules and the checks they call). A SKU version records the rule set it passed; a change to any of it shows as a new
// version, so a check from before can be told from one after. Add a line to RULE_LOG with every rule change.

import { boardOptions, boardZone, BOARD_ZONES, FINISH_BOARDS } from '../boards.js';
import { closureOf } from '../closure.js';
import { drilling, DRILL_RULES, hingesFor } from '../drilling.js';
import { fixingsOf } from '../costing.js';
import { drawerSystemFor, hingeFor, hingeOf, liftUpFor, runnerFor } from '../hardware.js';
import { drawerAtWidth, drawerLoads, frontKg, hingesForWeight, hungLoad, LOAD_SPEC, partKg, railSpans } from '../loads.js';
import { HL_SPEC, maxShelfSpan, shelfSag, STANDARDS } from '../standards.js';
import type { Rule } from './engine.js';
import { PRESET_RULES } from './preset.js';
import { RULEBOOK } from './rulebook.js';
import { SPACECRAFT_REGISTER, SPACECRAFT_RULES } from './spacecraft.js';
import { CATALOGUE_RULES } from './standards.js';

/** What changed in the rules, when: the newest line naming a rule is the date its definition took effect. A rule taken
 *  out is named under retired, so the lines before it still read. */
export const RULE_LOG: { date: string; rules: string[] | 'all'; retired?: string[]; what: string }[] = [
  { date: '2026-10-10', rules: 'all', what: 'The construction rulebook as of the Protos baseline: kitchen base units, library modules, model checks and presets (earlier changes are in git, not dated by rule).' },
  { date: '2026-10-19', rules: ['std.board', 'std.hinges', 'std.system32', 'std.glass', 'std.fixing', 'std.worktop-height', 'std.wall-depth', 'std.plinth', 'policy.price-window'],
    what: 'Standards on record and the rule register: must-haves block approval, good-to-haves warn (PD).' },
  { date: '2026-10-19', rules: ['std.wet-zone', 'kb.carcass-bwr'], what: 'Sink and vanity carcasses in BWP plywood, a must-have (PD).' },
  { date: '2026-10-19', rules: ['std.shelf-span'], what: 'Shelves held to L/200 at the load for their use (EN 16121, ISO 7170), a must-have (PD).' },
  { date: '2026-10-19', rules: ['std.board-choice', 'std.board-default'], what: 'Board options by zone and front finish, defaults by rule (PD).' },
  { date: '2026-10-19', rules: ['policy.closed'], what: 'Closure as built: L corners arm by arm, frame lofts closed in place (PD).' },
  { date: '2026-10-20', rules: ['std.shelf-creep'], what: 'Creep held for wardrobes and storage; kitchen, bathroom and TV units at the limit (PD).' },
  { date: '2026-10-20', rules: ['policy.closed'], what: 'Ventana units open by design (PD).' },
  { date: '2026-10-20', rules: ['std.wet-zone'], what: 'BWP only for a wet-zone carcass: HDHMR is a front board there, never the carcass.' },
  { date: '2026-10-20', rules: ['policy.family-code', 'policy.one-product'], what: 'One code per family and one SKU per product, must-haves (PD, 19 Oct: duplicates go back).' },
  { date: '2026-10-20', rules: ['lib.steps'], what: "A unit's sizes: its standard size inside its range, its steps reaching the range's top." },
  { date: '2026-10-20', rules: ['kb.depth-560', 'kb.line-height', 'ps.faces', 'ps.gaps'], what: 'Conventions moved onto the construction documents, with the page cited: base depth (Indian Household CID 2024), one counter level (CID V4), faces aligned to the shutter (CID V4), gaps by filler width (CID V4, Semi modular CID).' },
  { date: '2026-10-20', rules: [], retired: ['kb.carcass-bwr'], what: 'Retired: the carcass board is std.board-default and std.wet-zone (boards by zone), the one rule for it.' },
  { date: '2026-10-20', rules: ['sc.space.compact', 'sc.space.living', 'sc.space.walkways', 'sc.space.tv', 'sc.space.dining', 'sc.space.small-rooms', 'sc.kitchen.run', 'sc.kitchen.fridge', 'sc.kitchen.fillers', 'sc.material.kitchen-base', 'sc.material.bathroom'],
    what: "SpaceCraft's space, kitchen and material rules on the one register, sent in the catalogue, at the values it plans with today. The fillers are one set of numbers with the preset rules (50, 100 beside a tall unit, the library's 200 and 300); SpaceCraft's runs close a gap with a filler up to 150." },
  { date: '2026-10-20', rules: ['hw.drawers', 'hw.lift-ups', 'hw.hinges', 'hw.choices'], retired: ['kb.drawer-system'],
    what: "Hardware by make and model, from the module library's accessories and hardware list: drawers on Hettich InnoTech (CID V4), lift-ups on the Hepo gas lift or Hafele Free Fold, hinges Hettich Onsys soft-close; the other makes the library fits as choices. Replaces the one hard-coded drawer system." },
  { date: '2026-10-21', rules: ['std.board-choice', 'std.board-default'], what: 'Metallic laminate (stainless and the like) on the boards laminate goes on (PD: "Stainless laminates also").' },
  { date: '2026-10-21', rules: ['policy.price-rule', 'kb.price'], retired: ['policy.price-window'],
    what: "One price rule (PD): cost times markup by price class, line by line, a price under the floor a must-have; library units priced by it, HomeLane's quotes kept to compare. Replaces the woodwork-only margin window." },
  { date: '2026-10-28', rules: ['std.drawer-load', 'std.drawer-wide', 'std.lift-up-load', 'std.hinge-weight', 'std.rail-span', 'std.rail-support', 'std.wall-hangers'],
    what: 'Five loads against what holds them (PD: "add the five load rules"): a drawer within its system\'s stated rating at 0.2 kg/dm3 and no wider than 1200 (must), wide drawers on the 50 kg class; lift-ups by the fitting\'s table; hinges by the door\'s weight; hanging rails within 1130 mm free (must), a centre support past 800; wall units within their hangers. EN 14749 loads, makers\' ratings, typical board densities (to confirm by weighing).' },
  { date: '2026-10-22', rules: ['sc.space.small-rooms'], what: 'Two feet of floor round every bed and a clear way to it from the door (PD: "2 ft is fine"); entered on 28 Oct, when the rule log was found without it.' },
  { date: '2026-10-28', rules: ['sc.space.doors', 'sc.space.beds', 'sc.wardrobe.run', 'sc.kitchen.kit', 'sc.budget.fit', 'sc.space.compact'],
    what: 'SpaceCraft\'s own planning numbers sent from the one register at the values it plans with (PD: "go ahead with the list A items"): the main door and the way in, a king bed\'s room, wardrobe runs, the handleless kit\'s budget, and the budget fit; the compact home keeps its TV unit, as SpaceCraft has since 21 Oct.' },
  { date: '2026-10-28', rules: ['lib.steps', 'kb.plinth', 'std.worktop-height'],
    what: 'Sizes to the standard (PD, 28 Oct: "not 1 mm", "Let\'s do 850"): a library unit made in widths of 50 mm on the grid, heights of 50 and depths of 10 round its standard size (a filler or panel cut to the site keeps its own); a kitchen floor unit on a 110 mm plinth (130 under Gola) so its 20 mm counter is at 850 mm (EN 1116), a must-have; a kitchen tall unit\'s standard carcass 2000 mm.' },
  { date: '2026-10-28', rules: ['std.push-open', 'std.board-choice', 'std.board-default', 'hw.hinges', 'hw.choices', 'hw.drawers'],
    what: 'From the makers, as PD asked (28 Oct): push to open within its units\' limits (a door to 600 mm, 25 kg, 2700 mm; a drawer to 50 kg; a flap 205 to 600 mm), a must-have, with its push units and unsprung hinges; no membrane front on a hob, oven, microwave or dishwasher unit; PUR edge glue on a unit at water, steam or heat; a stainless hinge offered for a coastal city\'s wet units.' },
  { date: '2026-10-28', rules: ['std.drawer-wide', 'std.lift-up-load', 'std.hinge-weight', 'std.rail-support', 'std.wall-hangers', 'std.door-width', 'std.wet-zone', 'std.board-choice', 'std.board-default', 'hw.drawers', 'hw.hinges'],
    what: 'Load-bearing, drilling and construction to the industry\'s standards (PD): the load rules are must-haves; drawers over 600 mm on the 50 kg class; hinges counted by height, width and weight, the crank by the overlay, a wide angle in front of inner drawers; hinged doors to 650 mm; hangers paired by load; a centre support on rails past 800 mm; BWP for the hob, dishwasher and utility units too.' },
  { date: '2026-10-28', rules: ['ps.no-tv'], what: 'A TV wall preset carries no TV: the TV is added on its own, over the unit, so the preset is priced as the unit alone (PD: "in the TV unit presets, detach the TV"), a must-have.' },
  { date: '2026-10-20', rules: ['ps.tall-filler'], what: 'Fillers at least 50 mm, 100 mm beside a tall unit with baskets or tandem drawers (CID V4 p25 to p26, Float CID), a must-have.' },
  { date: '2026-11-06', rules: 'all', what: 'A library module built from Nucleus\'s own construction rows is built as Nucleus builds it (PD: "build as Nucleus does"), while the rule number nucleus.as_built is on: a construction standard\'s finding on it warns instead of stopping it, and is listed for the Category team, so its cut list matches what the factory makes. Off, the standards stop it as any item.' },
  { date: '2026-11-06', rules: ['lib.steps'], what: 'A library module keeps its own steps, module by module from Nucleus (PD: "based on the module, we should see whether a 1 mm step or a different mm step is allowed"; "integrate all non-standard sizes as part of standard sizing"), while the rule number size.own_steps is on; off, the 50 mm grid of 28 Oct applies. Its standard size inside its range and its steps reaching the top still hold.' },
  { date: '2026-11-08', rules: ['lib.steps'], what: 'Sizes in 5 mm steps (PD: "step jumps of 5mm where applicable"; the rule numbers 5 mm each way, a module\'s own steps off), except a unit whose sizes follow another part\'s: sliding or folding doors, a basket, a pull-out fitting, a corner fitting, an appliance it houses (PD: "certain models where there\'s a dependency, like sliding door groups. We can\'t do them in steps of 5"); those keep their own, as a filler cut to the site does.' },
  { date: '2026-11-02', rules: ['ps.wall-fit'], what: 'A preset made to fit a wall (the foyer presets) repeats one fixed-width box along it and must fit the narrowest and widest walls it is for, leaving no more than its widest filler to close (PD: "we fit the number of boxes based on the space available"), a must-have.' },
  { date: '2026-12-06', rules: ['sc.kitchen.v3'], what: 'SpaceCraft v3\'s kitchen rules (PD): standard sizes except shutter units, which vary in 10 mm steps within their own range (kitchen only; lib.steps stays 5 mm elsewhere); a kitchen filler at most 50 mm; the work triangle; what goes under and beside the hob, the gas cylinder unit, the sink unit, one corner unit per corner; a base box with six changeable fronts; shutters to drawers and glass by budget; one handle, channel and hinge type across a kitchen.' },
];

/** The date a rule's definition took effect. */
export function ruleSince(id: string): string {
  const named = RULE_LOG.filter((l) => l.rules !== 'all' && l.rules.includes(id)).map((l) => l.date).sort();
  return named.length ? named[named.length - 1] : RULE_LOG.find((l) => l.rules === 'all')!.date;
}

/** FNV-1a, 32 bits, as hex: a short fingerprint that runs the same in the server and the browser. */
function fnv(s: string): string {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; }
  return h.toString(16).padStart(8, '0');
}

type AnyRule = Pick<Rule, 'id' | 'kind' | 'basis' | 'tier' | 'standards' | 'title' | 'why'> & Partial<Record<'applies' | 'derive' | 'allow' | 'check' | 'fit', unknown>>;

export interface RuleSetVersion {
  /** "2026-10-20.3f9a1c2e": the date of the latest change and the fingerprint */
  version: string;
  since: string;
  fingerprint: string;
  rules: number;
}

/** The version of a set of rules: what each says and does, and the specification, board rule and checks they use. */
export function ruleSetVersion(rules: AnyRule[]): RuleSetVersion {
  // code as written, without comments or spacing, so a build that lays it out differently gives the same fingerprint
  const fn = (x: unknown) => (typeof x === 'function' ? x.toString().replace(/\/\*[\s\S]*?\*\/|\/\/[^\n]*/g, '').replace(/\s+/g, '') : '');
  const body = JSON.stringify({
    rules: rules.map((r) => [r.id, r.kind, r.basis, r.tier ?? null, r.standards ?? [], r.title, r.why, fn(r.applies), fn(r.derive), fn(r.allow), fn(r.check), fn(r.fit)]),
    spec: HL_SPEC, loads: LOAD_SPEC, boards: { BOARD_ZONES, FINISH_BOARDS }, drill: DRILL_RULES, standards: STANDARDS.map((s) => [s.id, s.status, s.takes]),
    // SpaceCraft's space, kitchen and material rules (rules/spacecraft.ts): the one register
    spacecraft: SPACECRAFT_RULES,
    // the checks the rules call: change one and the rules decide differently
    uses: [drilling, closureOf, boardOptions, shelfSag, maxShelfSpan, drawerSystemFor, liftUpFor, hingeFor, runnerFor, partKg, frontKg, drawerLoads, drawerAtWidth, hingesForWeight, railSpans, hungLoad, hingesFor, hingeOf, fixingsOf, boardZone].map(fn),
  });
  const since = [...rules.map((r) => r.id), ...SPACECRAFT_REGISTER.map((r) => r.id)].map(ruleSince).sort().pop() ?? RULE_LOG[0].date;
  const fingerprint = fnv(body);
  return { version: `${since}.${fingerprint}`, since, fingerprint, rules: rules.length };
}

let current: RuleSetVersion | null = null;
/** The rule set in force: the rulebook and the preset rules (worked out once; the code does not change while it runs). */
export function currentRuleSet(): RuleSetVersion {
  return (current ??= ruleSetVersion([...RULEBOOK, ...CATALOGUE_RULES, ...(PRESET_RULES as unknown as AnyRule[])]));
}
