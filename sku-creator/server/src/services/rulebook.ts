// Runs the construction rulebook for a SKU on the server: gathers what the rules need from the live
// catalogue and the price sources, evaluates, and writes the derived values into a draft on save.

import fs from 'node:fs';
import path from 'node:path';
import {
  applyDerived, evaluatePresetRules, evaluateRules, factsFor, kitchenLine, PRESET_KEY, presetFacts, RULEBOOK, ruleIssues, upsertEv,
  type LibAccessory, type LibFitting, type RuleContext, type RuleOutcome, type Sku, type VersionBody, type VersionFull,
} from '@sku/core';
import { one, rows } from '../db.js';
import { rateCard, rateCardPath } from './rates.js';

/** median gap between HomeLane's quoted prices and the market-rate estimate (36 quoted modules, export of 9 Oct 2026) */
export const QUOTE_GAP = 1.7;
const QUOTES = 'catalogues/quote-prices-2026-04.csv';
const root = path.resolve(import.meta.dirname, '../../..');

interface QuoteLine { quote: string; name: string; w: number; h: number; price: number }
let quoteCache: QuoteLine[] | null = null;
function quoteLines(): QuoteLine[] {
  if (quoteCache) return quoteCache;
  const file = path.join(root, QUOTES);
  if (!fs.existsSync(file)) return (quoteCache = []);
  quoteCache = fs.readFileSync(file, 'utf8').split('\n').slice(2).filter(Boolean).map((l) => {
    const c = l.match(/("([^"]|"")*"|[^,]*)(,|$)/g)!.map((x) => x.replace(/,$/, '').replace(/^"|"$/g, '').replace(/""/g, '"'));
    return { quote: c[0], name: c[2], w: Number(c[4]), h: Number(c[6]), price: Number(c[8]) };
  });
  return quoteCache;
}
// the quote PDFs drop ligatures (tt, ti, ft, fi, fl), so names are compared with those letters removed
const norm = (s: string) => s.toLowerCase().replace(/[tfil]/g, '').replace(/[^a-z0-9]+/g, '');
const median = (xs: number[]) => { const s = [...xs].sort((a, b) => a - b); return s.length % 2 ? s[(s.length - 1) / 2] : (s[s.length / 2 - 1] + s[s.length / 2]) / 2; };

/** the reference a derived value cites; created on save when the SKU doesn't have it yet */
async function referenceId(skuId: string, match: { source_path?: string; titlePrefix?: string }, create: null | (() => Promise<string>)): Promise<string | null> {
  const r = match.source_path
    ? await one<{ id: string }>(`select id from reference_doc where sku_id = $1 and source_path = $2 limit 1`, [skuId, match.source_path])
    : await one<{ id: string }>(`select id from reference_doc where sku_id = $1 and title like $2 limit 1`, [skuId, `${match.titlePrefix}%`]);
  if (r) return r.id;
  return create ? create() : null;
}

/** The market rate card as a SKU's reference (created when saving, `actor` set). */
const rateCardReference = (skuId: string, actor: string | null) => { const card = rateCard(); return referenceId(skuId, { titlePrefix: card.id === 'market-2026-10' ? 'Market rate card' : `Rate card: ${card.title}` }, actor ? async () => (await one<{ id: string }>(
  `insert into reference_doc (sku_id, ref_type, title, source_path, notes, added_by) values ($1, 'other', $2, $3, $4, $5) returning id`,
  [skuId, card.id === 'market-2026-10' ? `Market rate card: ${card.title}` : `Rate card: ${card.title}`, rateCardPath(card), `Compiled ${card.compiled}.${card.id === 'market-2026-10' ? ' Market estimates, not HomeLane procurement prices.' : ''}`, actor]))!.id : null); };

/**
 * A made-to-measure SKU outside the module library (the older template generators: hinged wardrobe, base, wall and
 * tall units) has no rules of its own. Its size already comes from its generator on save; without a price it gets
 * one the way the library's do when no quote has them: the market-rate estimate of what it is built from, times the
 * gap between HomeLane's quotes and those estimates, citing the rate card. It is an estimate, so a person confirms
 * it (or states a price). A price someone stated or confirmed is never replaced.
 */
async function generatorPrice(sku: Sku, body: VersionBody, actor: string): Promise<VersionBody> {
  if (sku.kind !== 'parametric' || !body.generator_key || body.generator_key === PRESET_KEY) return body;
  const ev = body.evidence.find((e) => e.field_path === 'pricing');
  if (ev && (ev.method !== 'heuristic' || ev.confirmed_at)) return body;
  if (!ev && Object.values(body.pricing ?? {}).some((x) => typeof x === 'number' && x > 0)) return body;
  try {
    // the price rule (services/priceRule.ts): what it costs made, delivered and fitted, times its class's markup
    const { ruleFor } = await import('./priceRule.js');
    const rule = await ruleFor(body as VersionFull, sku);
    if (!(Number(rule.price) > 0)) return body;
    const mrp = rule.price!;
    const next: VersionBody = { ...body, pricing_model: 'fixed', pricing: { mrp } };
    upsertEv(next, {
      field_path: 'pricing', value: { mrp }, reference_id: await rateCardReference(sku.id, actor),
      locator: `price rule: full cost ₹${rule.full!.toLocaleString('en-IN')} x ${rule.by_class.map((b) => b.markup).join(' / ')}`,
      quote: null, method: 'heuristic', confidence: 'low', agent_run_id: null, confirmed_by: null, confirmed_at: null,
    });
    return next;
  } catch { return body; }  // nothing to cost it from
}

/** What the rules need beyond the SKU itself. `actor` set: missing references are created (saving). */
export async function ruleContext(sku: Sku, body: VersionBody, actor: string | null = null): Promise<RuleContext> {
  const spec = (body.geometry as { module?: { name: string; module_class: string } } | undefined)?.module;
  const ctx: RuleContext = {};
  if (!spec) return ctx;
  const line = kitchenLine(spec.module_class ?? '');
  const param = (k: string) => Number(body.parameters.find((p) => p.key === k)?.default_value);

  // the height bases of the same line use in the live catalogue (the most common one)
  if (line) {
    const live = await rows<{ id: string; cls: string | null; h: number | null }>(
      `select s.id, v.geometry -> 'module' ->> 'module_class' as cls,
              (select (p.default_value #>> '{}')::numeric from sku_parameter p where p.version_id = v.id and p.key = 'height_mm') as h
         from sku s join sku_version v on v.id = s.current_version_id
        where s.status = 'current' and v.generator_key = 'nucleus.module@1' and s.id <> $1`, [sku.id]);
    const hs = live.filter((r) => r.cls && kitchenLine(r.cls) === line && r.h != null).map((r) => Number(r.h));
    if (hs.length >= 3) {
      const count = new Map<number, number>();
      for (const h of hs) count.set(h, (count.get(h) ?? 0) + 1);
      const [mm, c] = [...count.entries()].sort((a, b) => b[1] - a[1])[0];
      ctx.lineHeight = { mm, count: c };
    }
  }

  // HomeLane's quote for this module at this size, where one has it: what the price rule is compared with
  const W = param('width_mm'), H = param('height_mm');
  const lines = quoteLines().filter((q) => norm(q.name) === norm(spec.name ?? '') && q.w === W && q.h === H);
  if (lines.length) {
    const ref = await referenceId(sku.id, { source_path: QUOTES }, actor ? async () => (await one<{ id: string }>(
      `insert into reference_doc (sku_id, ref_type, title, source_path, notes, added_by) values ($1, 'other', $2, $3, $4, $5) returning id`,
      [sku.id, 'HomeLane quote samples, Apr 2026 price version', QUOTES, 'Module lines from three sample quotes (customer details removed). Unit price = line price / qty, GST-inclusive list before discount.', actor]))!.id : null);
    ctx.quote = { price: Math.round(median(lines.map((l) => l.price))), reference_id: ref,
      locator: `${lines.map((l) => l.quote).join(', ')}: ${lines[0].name}, ${W} x ${H}` };
  }
  // the price rule (services/priceRule.ts; PD, 21 Oct 2026): what it costs made, delivered and fitted, times the
  // woodwork's markup. HomeLane's quote for it, where one has it, is what the rule is compared with, not its price.
  try {
    const { ruleFor } = await import('./priceRule.js');
    const rule = await ruleFor(body as VersionFull, sku);
    if (Number(rule.price) > 0) {
      const ref = await rateCardReference(sku.id, actor);
      ctx.estimate = { mrp: rule.price!, gap: 1, reference_id: ref,
        locator: `price rule: full cost ₹${rule.full!.toLocaleString('en-IN')} x ${rule.by_class.map((b) => b.markup).join(' / ')}${ctx.quote ? `; HomeLane quoted ₹${ctx.quote.price.toLocaleString('en-IN')}` : ''}` };
    }
  } catch { /* nothing to cost it from */ }

  ctx.finishOf = Object.fromEntries((await rows<{ code: string; finish_code: string }>(`select code, finish_code from shade`)).map((s) => [s.code, s.finish_code]));
  // hardware by make and model (rules/hardware.ts): the accessories the library fits this module, and its fittings list
  const moduleId = Number((spec as { id?: number }).id);
  if (moduleId) Object.assign(ctx, await libraryHardware(moduleId));
  return ctx;
}

const num = (v: unknown) => (v == null || v === '' ? null : Number(v));
let fittingsCache: LibFitting[] | null = null;
/** The module library's accessories for a module (enabled, HomeLane's) with their height and depth in it, and the
 *  library's hinges and runners enabled for HomeLane, by make and part number. */
export async function libraryHardware(moduleId: number): Promise<{ accessories: LibAccessory[]; fittings: LibFitting[] }> {
  const acc = await rows<{ id: number; name: string; make: string | null; fit: Record<string, string>; own: Record<string, string> }>(
    `select a.id, a.name, a.make, f.data as fit, a.data as own from nucleus_accessory_fit f join nucleus_accessory a on a.id = f.accessory_id where f.module_id = $1 order by a.name`, [moduleId]);
  fittingsCache ??= (await rows<{ id: number; name: string; make: string | null; mfg_code: string | null; category: string | null; data: Record<string, string> }>(
    `select id, name, make, mfg_code, category, data from nucleus_hardware where enabled and (category ilike 'hinge%' or category ilike 'channel%')`))
    .filter((h) => /HOMELANE/.test(h.data.Brands ?? '')).map((h) => ({ id: h.id, name: h.name, make: h.make, part_no: h.mfg_code, category: h.category, motion: h.data.Motion ?? null }));
  return {
    accessories: acc.filter((a) => a.own.IsEnabled !== 'false' && /HOMELANE/.test(a.fit.Brands ?? a.own.Brands ?? 'HOMELANE')).map((a) => ({
      id: a.id, name: a.name, make: a.make, minH: num(a.fit.AccMinHeight), maxH: num(a.fit.AccMaxHeight), minD: num(a.fit.AccMinDepth), maxD: num(a.fit.AccMaxDepth) })),
    fittings: fittingsCache,
  };
}

/** The outcome for a saved version, and the context it used (the editor re-runs the rules live with it). */
export async function rulesFor(sku: Sku, body: VersionBody): Promise<{ outcome: RuleOutcome; context: RuleContext | null }> {
  // a preset: its parts as they are live now
  if (body.generator_key === PRESET_KEY) {
    const { presetLive } = await import('./presets.js');
    const context: RuleContext = { preset: await presetLive(body.geometry?.preset) };
    return { outcome: evaluatePresetRules(presetFacts(sku, body, context)), context };
  }
  const facts = factsFor(sku, body, {});
  if (!facts) return { outcome: evaluateRules(null, RULEBOOK), context: null };
  facts.context = await ruleContext(sku, body);
  return { outcome: evaluateRules(facts, RULEBOOK), context: { ...facts.context, finishOf: undefined } };
}

/** On save: the rules' values go into the draft, citing the rule (a person's own statement or override stays). */
export async function withRules(sku: Sku, body: VersionBody, actor: string): Promise<VersionBody> {
  // a preset: each part again from its pinned version, then its price from theirs
  if (body.generator_key === PRESET_KEY) {
    const { presetLive, rehydratePreset } = await import('./presets.js');
    const b = await rehydratePreset(body);
    return applyDerived(b, evaluatePresetRules(presetFacts(sku, b, { preset: await presetLive(b.geometry?.preset) })));
  }
  // twice: a value one rule sets (the height) changes what another works out (the price)
  for (let pass = 0; pass < 2; pass++) {
    const facts = factsFor(sku, body, {});
    if (!facts) return generatorPrice(sku, body, actor);
    facts.context = await ruleContext(sku, body, actor);
    body = applyDerived(body, evaluateRules(facts, RULEBOOK));
  }
  return body;
}

/** The rule findings that stop a version going on (system check). */
export async function ruleErrors(sku: Sku, body: VersionBody): Promise<string[]> {
  return ruleIssues((await rulesFor(sku, body)).outcome).filter((i) => i.level === 'error').map((i) => i.message);
}
