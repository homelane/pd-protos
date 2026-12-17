// Construction rules as a layer (phase 4): the rulebook stays in code until phase 6 moves its numbers into rows, but
// each rule's tier is a row in the price version. A rule made a must-have blocks any item that breaks it, a
// good-to-have warns, and one turned off is not run. A tier changes only in New, like a cost: the version check then
// runs the rules over every live item and stops the publish if an item that passed now breaks a must-have.
import {
  CATALOGUE_RULES, evaluatePresetRules, evaluateRules, factsFor, presetFacts, PRESET_KEY, PRESET_RULES, RULE_PARAMS, RULEBOOK, ruleIssues, withRuleParams,
  type RuleOutcome, type RuleSource,
} from '@v2/geometry';
import type { Catalogue } from './check.ts';
import type { StoredItem } from './store.ts';

export type Tier = 'must' | 'good' | 'off';
export type Tiers = Record<string, { tier: Tier }>;
export interface RuleEntry {
  id: string; set: 'construction' | 'catalogue' | 'preset'; kind: string; basis: string;
  /** the rulebook's own tier (none: graded by its basis, a convention advises) */
  tier: 'must' | 'good' | null;
  title: string; why: string; source: RuleSource;
  /** a derive rule works a value out: it has no tier to change */
  changeable: boolean;
}

/** Every rule the item check runs, with what the rulebook says of it. */
export function register(): RuleEntry[] {
  const of = (set: RuleEntry['set'], rs: { id: string; kind: string; basis: string; tier?: 'must' | 'good'; title: string; why: string; source: RuleSource }[]) =>
    rs.map((r) => ({ id: r.id, set, kind: r.kind, basis: r.basis, tier: r.tier ?? null, title: r.title, why: r.why, source: r.source, changeable: r.kind !== 'derive' }));
  return [...of('construction', RULEBOOK), ...of('catalogue', CATALOGUE_RULES), ...of('preset', PRESET_RULES)];
}

/** The rulebook as a version grades it: a finding of a must-have is an error, of a good-to-have a warning, and a rule
 *  turned off says nothing. A convention advises whatever its tier, and an override's note stays a warning. */
export function retier(o: RuleOutcome, tiers: Tiers = {}): RuleOutcome {
  if (!Object.keys(tiers).length) return o;
  return {
    ...o,
    results: o.results.flatMap((r) => {
      const t = tiers[r.rule.id]?.tier;
      if (!t) return [r];
      if (t === 'off') return [];
      const advice = t === 'good' || r.rule.basis === 'convention';
      return [{ ...r, rule: { ...r.rule, tier: t }, findings: r.findings.map((f) => (f.message.startsWith('Overrides "') ? f : { ...f, level: advice ? 'warning' as const : 'error' as const })) }];
    }),
  };
}

/** A library module built from Nucleus's own construction rows, while the rule number nucleus.as_built is on: it is
 *  built as Nucleus builds it (PD, 6 Nov 2026, "build as Nucleus does"). */
export function asBuilt(it: StoredItem, params?: Record<string, number>): boolean {
  const m = (it.version.geometry as { module?: { panels?: unknown[]; build_rows?: boolean } } | null)?.module;
  return it.version.generator_key === 'nucleus.module@1' && !!m?.panels?.length && m.build_rows !== false && (params?.['nucleus.as_built'] ?? RULE_PARAMS['nucleus.as_built'].value) === 1;
}
// how a module is built, not the catalogue's policies (one code per family, nothing closed)
const CONSTRUCTION = new Set(RULEBOOK.map((r) => r.id).filter((id) => !id.startsWith('policy.')));
export const AS_BUILT = "As Nucleus builds it (for the Category team): ";

/** The rulebook's findings on one item, with a version's numbers, graded by its tiers. A module built as Nucleus builds
 *  it is warned of a construction standard's finding, never stopped by it. */
export function rulesOn(it: StoredItem, tiers: Tiers = {}, params?: Record<string, number>) {
  const preset = it.version.generator_key === PRESET_KEY;
  const sku = { code: it.code, kind: 'parametric' as const, category_code: it.category_code };
  const body = { ...it.version, evidence: it.version.evidence ?? [] };
  const outcome = withRuleParams(params, () => (preset ? evaluatePresetRules(presetFacts(sku, body)) : evaluateRules(factsFor(sku, body), [...RULEBOOK, ...CATALOGUE_RULES])));
  const nx = asBuilt(it, params);
  const grade = (o: RuleOutcome) => (nx ? { ...o, results: o.results.map((r) => (CONSTRUCTION.has(r.rule.id) ? { ...r, findings: r.findings.map((f) => (f.level === 'error' ? { ...f, level: 'warning' as const, message: AS_BUILT + f.message } : f)) } : r)) } : o);
  return { outcome, issues: (t: Tiers) => ruleIssues(grade(retier(outcome, t))).map(({ level, code, message }) => ({ level, code, message })), all: ruleIssues(grade(retier(outcome, tiers))) };
}

/** Every live item under two versions' rules (their tiers and their numbers): the must-have findings the new ones bring
 *  that the old ones did not. */
export function rulesSweep(cat: Catalogue, before: Tiers, after: Tiers, params?: { before?: Record<string, number>; after?: Record<string, number> }) {
  const sameNumbers = JSON.stringify(params?.before ?? {}) === JSON.stringify(params?.after ?? {});
  const t0 = performance.now();
  const broken: { code: string; rule: string; message: string }[] = [];
  let items = 0;
  for (const it of cat.live) {
    items++;
    let a: ReturnType<typeof rulesOn>, b: ReturnType<typeof rulesOn>;
    try { a = rulesOn(it, {}, params?.before); b = sameNumbers ? a : rulesOn(it, {}, params?.after); } catch { continue; }
    // a finding the old rules had, said the same or in other numbers, is not new
    const was = new Set(a.issues(before).filter((x) => x.level === 'error').map((x) => x.code));
    for (const x of b.issues(after)) if (x.level === 'error' && !was.has(x.code)) broken.push({ code: it.code, rule: x.code.replace(/^R:/, ''), message: x.message });
  }
  return { items, broken, ms: Math.round(performance.now() - t0) };
}
