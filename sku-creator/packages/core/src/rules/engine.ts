// The construction rulebook's engine. A rule says what HomeLane's construction documents (or the module
// library, or a HomeLane convention) settle about a SKU, so a person doesn't have to:
//   derive  works a value out           (board 18 mm, 4 legs, back panel 8 mm ...)
//   allow   limits a choice to what can be built
//   check   blocks or warns, with the reason and the document
//   fit     how the SKU sits with the rest of the catalogue
// Rules from a current construction document are enforced; library rules restate the module's own
// definition; conventions are HomeLane practice we inferred, so they advise (warnings) until Category
// approves them. Every rule carries the sentence a maker sees and the source it came from.
// Standards rules (rules/standards.ts, 19 Oct 2026) come from a standard on record (standards.ts): a must-have
// blocks approval, a good-to-have warns.

import { makeCode, type LibAccessory, type LibFitting } from '../hardware.js';
import { buildGeometry, resolveParams } from '../generators/index.js';
import { classifyFront, frontSize, standsOnPlinth, type ModuleSpec } from '../generators/nucleus.js';
import type { GeometryIR } from '../ir.js';
import type { Evidence, MaterialSlot, Parameter, ParamValue, SkuKind, VersionBody } from '../types.js';

export type RuleKind = 'derive' | 'allow' | 'check' | 'fit';
export type RuleBasis = 'cid' | 'library' | 'convention' | 'standard' | 'policy';
/** must: an error that blocks approval; good: a warning the checker sees */
export type RuleTier = 'must' | 'good';
export interface RuleSource { title: string; doc?: string; locator?: string; quote?: string }

export type Family = 'kitchen-base' | 'library-module' | 'preset';
export type KitchenLine = 'handle' | 'gola' | 'gprofile';

/** What the rules know about a SKU */
export interface RuleFacts {
  family: Family;
  code: string;
  kind: SkuKind;
  category: string;
  /** floor, wall or ceiling, as the SKU states */
  mount: string | null;
  spec: ModuleSpec;
  line: KitchenLine | null;
  /** board thickness T, base / plinth F, base gap S and the size, as the SKU states them */
  W: number; H: number; D: number; T: number; F: number; S: number;
  params: Record<string, ParamValue>;
  /** the parameter definitions, with the library's ranges */
  paramDefs: Parameter[];
  /** each front the module's formulas give, sized */
  fronts: { name: string; kind: string; w: number; h: number; hinge: string | null; glass: boolean; lacquered: boolean }[];
  blindCorner: boolean;
  lCorner: boolean;
  open: boolean;
  drawers: boolean;
  slots: MaterialSlot[];
  evidence: Evidence[];
  ir: GeometryIR | null;
  /** from the live catalogue and the price sources (the server fills these in) */
  context: RuleContext;
}
export interface RuleContext {
  /** the height bases of this line use in the live catalogue, and how many do */
  lineHeight?: { mm: number; count: number } | null;
  /** HomeLane's quoted unit price for this module at this size, if a quote has it */
  quote?: { price: number; locator: string; reference_id: string | null } | null;
  /** the market-rate estimate, the quote/estimate gap and where they come from */
  estimate?: { mrp: number; gap: number; locator: string; reference_id: string | null } | null;
  /** finish code of each shade (for the glass check) */
  finishOf?: Record<string, string>;
  /** presets: each part's SKU as it is live now (null when it is not live) */
  preset?: Record<string, PresetLive | null>;
  /** library modules: the accessories the module library fits it (drawer systems, lift-ups, baskets, corner fittings),
   *  each by make, and the library's hinges and runners by make and part number (hardware.ts) */
  accessories?: LibAccessory[];
  fittings?: LibFitting[];
  /** its price against the policy's margin window (costing.ts priceCheck), when it has a price and a cost */
  price?: { mrp: number; at_max: number | null; window: { low: number; target: number; high: number }; status: 'under' | 'in' | 'over' } | null;
}
export interface PresetLive { version_id: string; version_no: number; price: number | null; status: string }

/** A value a rule sets. field: param.<key> | slot.<key>.substrate | spec.<name> | pricing | width_mm ... */
export interface Derived { field: string; label: string; value: unknown; display: string; reference_id?: string | null; locator?: string }
export interface Allowed { field: string; label: string; options: { value: ParamValue; label: string }[]; display: string }
export interface Finding { level: 'error' | 'warning'; field?: string; message: string }

export interface Rule {
  id: string;
  kind: RuleKind;
  basis: RuleBasis;
  /** standards and policy rules: must-have or good-to-have (the others are graded by basis) */
  tier?: RuleTier;
  /** the standards on record it comes from (standards.ts ids) */
  standards?: string[];
  title: string;
  /** the sentence a maker reads: what the rule does and why */
  why: string;
  source: RuleSource;
  families: Family[];
  applies?: (f: RuleFacts) => boolean;
  derive?: (f: RuleFacts) => Derived[];
  allow?: (f: RuleFacts) => Allowed[];
  check?: (f: RuleFacts) => Finding[];
}
export type RuleRef = Pick<Rule, 'id' | 'kind' | 'basis' | 'tier' | 'standards' | 'title' | 'why' | 'source'>;
export interface RuleResult { rule: RuleRef; derived: Derived[]; allowed: Allowed[]; findings: Finding[]; overridden: { field: string; reason: string }[] }
export interface RuleOutcome { family: Family | null; line: KitchenLine | null; results: RuleResult[] }

const n = (v: unknown, d: number) => (typeof v === 'number' && Number.isFinite(v) ? v : d);
const KITCHEN_BASE = /^kitchen( gola| gprofile| gola glass)? base modules$/i;

/** The kitchen line of a library module class, or null when it isn't a kitchen base module. */
export function kitchenLine(moduleClass: string): KitchenLine | null {
  const cls = moduleClass.trim();
  if (!KITCHEN_BASE.test(cls)) return null;
  return /gola/i.test(cls) ? 'gola' : /gprofile|g profile/i.test(cls) ? 'gprofile' : 'handle';
}

/** The facts the rules read, or null when no rule family covers this SKU. */
export function factsFor(sku: { code: string; kind: SkuKind; category_code: string }, body: VersionBody, context: RuleContext = {}): RuleFacts | null {
  const spec = (body.geometry as { module?: ModuleSpec } | undefined)?.module;
  if (body.generator_key !== 'nucleus.module@1' || !spec?.fronts) return null;
  const params = resolveParams(body.parameters, {});
  const W = n(params.width_mm, 600), H = n(params.height_mm, 720), D = n(params.depth_mm, 560);
  const T = n(params.board_mm, 18), F = n(params.base_mm, 100), S = n(params.base_gap_mm, 0);
  // F in the front formulas is the plinth; a wall-hung, suspended or legged unit has none (as the generator draws it)
  const vars = { W, H, D, T, F: standsOnPlinth(spec) ? F : 0, S };
  const fronts = spec.fronts.map((fr) => {
    const c = classifyFront(fr);
    const [w, h] = frontSize(fr, vars);
    return { name: fr.name, kind: c.kind, w, h, hinge: c.hinge, glass: c.glass, lacquered: c.lacquered };
  }).filter((fr) => Number.isFinite(fr.w) && Number.isFinite(fr.h) && fr.w > 0 && fr.h > 0);
  const cls = spec.module_class ?? '', c = `${spec.construction ?? ''} ${spec.name ?? ''}`.toLowerCase();
  const line = kitchenLine(cls);
  // a filler panel in a base-module class is not a cabinet: no legs, board or skirting to work out
  const panelOnly = fronts.length > 0 && fronts.every((x) => x.kind === 'filler' || x.kind === 'panel');
  const family: Family = line && !panelOnly ? 'kitchen-base' : 'library-module';
  let ir: GeometryIR | null = null;
  try { ir = buildGeometry(body); } catch { ir = null; }
  return {
    family, code: sku.code, kind: sku.kind, category: sku.category_code, mount: (body as { mount?: string | null }).mount ?? null, spec, line, W, H, D, T, F, S, params, paramDefs: body.parameters, fronts,
    blindCorner: /blind corner/i.test(c), lCorner: /l corner/i.test(c) || !!spec.flags?.corner,
    open: fronts.every((f) => f.kind === 'filler' || f.kind === 'panel'), drawers: fronts.some((f) => f.kind === 'drawer'),
    slots: body.slots, evidence: body.evidence, ir, context,
  };
}

/** An override: a person set the field against the rule, with a reason (evidence locator "override: <rule id>"). */
export const OVERRIDE = 'override:';
export function overrideOf(evidence: Evidence[], field: string): Evidence | undefined {
  return evidence.find((e) => e.field_path === field && e.method === 'manual' && (e.locator ?? '').startsWith(OVERRIDE));
}

export function evaluateRules(f: RuleFacts | null, rules: Rule[]): RuleOutcome {
  if (!f) return { family: null, line: null, results: [] };
  const results: RuleResult[] = [];
  for (const r of rules) {
    if (!r.families.includes(f.family) || (r.applies && !r.applies(f))) continue;
    const ref: RuleRef = { id: r.id, kind: r.kind, basis: r.basis, ...(r.tier ? { tier: r.tier } : {}), ...(r.standards ? { standards: r.standards } : {}), title: r.title, why: r.why, source: r.source };
    const derived = r.derive?.(f) ?? [];
    const overridden = derived.map((d) => ({ d, e: overrideOf(f.evidence, d.field) })).filter((x) => x.e)
      .map((x) => ({ field: x.d.field, reason: x.e!.quote ?? '' }));
    // advice until Category approves the rule: a convention never blocks
    // a good-to-have warns, a must-have blocks
    const advice = r.basis === 'convention' || r.tier === 'good';
    const findings = (r.check?.(f) ?? []).map((x) => (advice ? { ...x, level: 'warning' as const } : r.tier === 'must' ? { ...x, level: 'error' as const } : x));
    for (const o of overridden) findings.push({ level: 'warning', field: o.field, message: `Overrides "${r.title}": ${o.reason || 'no reason given'}` });
    results.push({ rule: ref, derived, allowed: r.allow?.(f) ?? [], findings, overridden });
  }
  return { family: f.family, line: f.line, results };
}

/** Writes each derived value into the draft, with evidence naming the rule. A value a person stated
 *  (manual evidence: typed, confirmed against a source, or an override) stays as they set it. */
export function applyDerived(body: VersionBody, outcome: RuleOutcome, now = new Date().toISOString()): VersionBody {
  const b: VersionBody = structuredClone(body);
  for (const res of outcome.results) {
    for (const d of res.derived) {
      if (res.overridden.some((o) => o.field === d.field)) continue;
      if (b.evidence.some((e) => e.field_path === d.field && e.method === 'manual')) continue;
      const ev: Evidence = { field_path: d.field, value: d.value, reference_id: d.reference_id ?? null, locator: d.locator ?? `rule ${res.rule.id}`,
        quote: `${res.rule.why} (${res.rule.source.title}${res.rule.source.locator ? `, ${res.rule.source.locator}` : ''})`, method: 'derived', confidence: 'high', confirmed_by: null, confirmed_at: null };
      const [head, key, sub] = d.field.split('.');
      if (head === 'param') {
        const p = b.parameters.find((x) => x.key === key);
        if (!p) continue;
        p.default_value = d.value as ParamValue;
      } else if (head === 'slot' && sub === 'substrate') {
        const s = b.slots.find((x) => x.slot_key === key);
        if (!s) continue;
        s.substrate_code = String(d.value);
      } else if (head === 'pricing') {
        b.pricing_model = 'fixed';
        b.pricing = { mrp: Number(d.value) };
        ev.value = b.pricing;
      } else if (head === 'hardware') {
        // a fitting by make and model (rules/hardware.ts): one line a component, its make the hardware brand
        const v = d.value as { make: string; model: string; part_no: string | null; qty: number; unit: string };
        const code = makeCode(v.make);
        if (!code) continue;
        b.hardware = [...(b.hardware ?? []).filter((h) => h.component !== key), { hardware_code: code, component: key, qty_rule: v.qty ? `${v.qty} ${v.unit}` : null, model: v.model, part_no: v.part_no }];
      } else if (head !== 'spec') continue;
      b.evidence = [...b.evidence.filter((e) => e.field_path !== d.field), ev];
    }
  }
  return b;
}

/** Every finding as a checklist issue: code R:<rule id>, so the editor's checklist and the system check show it. */
export function ruleIssues(outcome: RuleOutcome) {
  return outcome.results.flatMap((r) => r.findings.map((x) => ({ level: x.level, code: `R:${r.rule.id}`, field: x.field ?? null, message: x.message })));
}
