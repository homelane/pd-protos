// The rules' numbers as data (phase 6, "rules out of code"): each number a rule checks against has a name, a unit, the
// rule it belongs to, its source and the value code gives it. A price version can set its own (a 'rule' row keyed
// param:<name>), and the rules read the version's while they run (withRuleParams); everywhere else they read code's.
import { SIZE_STEPS } from '../sizes.js';
import { HL_SPEC } from '../standards.js';

export interface RuleParam { label: string; unit: string; rule: string; value: number; source: string }
export const RULE_PARAMS: Record<string, RuleParam> = {
  'filler.least_mm': { label: 'Least filler width', unit: 'mm', rule: 'kb.filler-50', value: 50, source: 'Floor Standing Kitchen CID V4, p24' },
  'blind.door_mm': { label: 'Blind-corner door width', unit: 'mm', rule: 'kb.blind-door-450', value: 450, source: 'Blind Corner with fixed shutter width, 2026' },
  'corner.accessory_min_mm': { label: 'Corner accessory: least cabinet width', unit: 'mm', rule: 'kb.corner-accessory', value: 1100, source: 'Floor Standing Kitchen CID V4, variants' },
  'corner.accessory_max_mm': { label: 'Corner accessory: most cabinet width', unit: 'mm', rule: 'kb.corner-accessory', value: 1250, source: 'Floor Standing Kitchen CID V4, variants' },
  'size.step_width_mm': { label: 'Width step', unit: 'mm', rule: 'lib.steps', value: SIZE_STEPS.width_mm, source: 'PD, 28 Oct 2026: "not 1 mm"' },
  'size.step_height_mm': { label: 'Height step', unit: 'mm', rule: 'lib.steps', value: SIZE_STEPS.height_mm, source: 'PD, 28 Oct 2026' },
  'size.step_depth_mm': { label: 'Depth step', unit: 'mm', rule: 'lib.steps', value: SIZE_STEPS.depth_mm, source: 'PD, 28 Oct 2026' },
  'size.own_steps': { label: "A library module keeps its own steps (1 on, 0 off)", unit: '', rule: 'lib.steps', value: 1, source: 'PD, 6 Nov 2026: steps "based on the module", non-standard sizes as standard; off, the 50 mm grid of 28 Oct applies' },
  'nucleus.as_built': { label: "A module built from Nucleus's rows is as Nucleus builds it (1 on, 0 off)", unit: '', rule: 'nx.construction.rows', value: 1, source: 'PD, 6 Nov 2026: "build as Nucleus does": a standard\'s finding on it warns and is listed for the Category team; off, the standards stop it as any item' },
  'worktop.min_mm': { label: 'Worktop height: least', unit: 'mm', rule: 'std.worktop-height', value: HL_SPEC.worktop.min, source: 'EN 1116; PD, 28 Oct 2026: "Let\'s do 850"' },
  'worktop.max_mm': { label: 'Worktop height: most', unit: 'mm', rule: 'std.worktop-height', value: HL_SPEC.worktop.max, source: 'EN 1116' },
  'worktop.counter_mm': { label: 'Counter top thickness', unit: 'mm', rule: 'std.worktop-height', value: HL_SPEC.worktop.counter_mm, source: 'HomeLane kitchen standard' },
  // run items (PD, 12 Nov 2026): skirting, the counter top and fillers are items of their own, bought by the run and cut on site
  'run.skirting_length_mm': { label: 'Skirting: the length it is bought in', unit: 'mm', rule: 'run.skirting', value: 3000, source: 'PVC kitchen skirting is sold in 3 m lengths (Peglar, Kyzo; the market card); Nucleus cuts a plinth cover up to 3,600 mm' },
  'run.skirting_apart': { label: "Skirting is a run item, not in a module's own cost (1 on, 0 off)", unit: '', rule: 'run.skirting', value: 0, source: 'PD, 12 Nov 2026: skirting bought by the run for the home and cut on site; off until a price version switches it on, since on it takes the skirting out of every made module\'s cost and price' },
  'run.counter_overhang_mm': { label: 'Counter top: overhang past the units', unit: 'mm', rule: 'run.countertop', value: 20, source: "V2's floor-standing base: the worktop 20 mm deeper than the carcass" },
};
let active: Record<string, number> = {};
/** A rule's number: the version's while it is being checked, else code's. */
export function ruleParam(key: keyof typeof RULE_PARAMS | string): number {
  const v = active[key];
  if (v != null && Number.isFinite(v)) return v;
  const d = RULE_PARAMS[key];
  if (!d) throw new Error(`no rule number ${key}`);
  return d.value;
}
/** Run the rules with a version's numbers (synchronous, so nothing else runs between). */
export function withRuleParams<T>(params: Record<string, number> | undefined, f: () => T): T {
  const prev = active;
  active = { ...(params ?? {}) };
  try { return f(); } finally { active = prev; }
}
