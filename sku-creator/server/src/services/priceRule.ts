// The price rule on a version (core priceRule.ts; PD, 21 Oct 2026: a price is what it costs us times its markup, split
// by what each part of it is). What the system check measures a price against, what the costing view shows and what
// "Apply costing" sets.

import {
  boughtCost, buildGeometry, computePrice, costSku, cutList, cutListContext, defaultInputs, drilling, hasCutList, inputsCost, madeCost, partsPrice,
  PRESET_KEY, priceClassOf, priceIssues, rulePrice, withBoardDefaults, type CostInput, type ParamValue, type PresetSpec, type RuleLine, type RulePrice, type VersionFull,
} from '@sku/core';
import { one } from '../db.js';
import { vocab } from './costing.js';
import { rateCard } from './rates.js';
import { loadVersion } from './repo.js';

/** Panels fixed to a wall, travelling flat: fixed on site by the sq ft, not fitted as a cabinet. */
const PANEL = /^(wall\.|furnishing\.pelmet)/;

/** Its price at its defaults (or the given settings), as its pricing model works it out. */
export function statedPrice(v: VersionFull, overrides: Record<string, ParamValue> = {}): number {
  try { return computePrice(v.pricing_model, v.pricing ?? {}, buildGeometry(v, overrides)?.metrics ?? {}).total; } catch { return 0; }
}

/** The rule's price for a version, at its defaults or the given settings. */
export async function ruleFor(v0: VersionFull, sku: { code: string; name: string; category_code: string }, overrides: Record<string, ParamValue> = {}, depth = 0): Promise<RulePrice> {
  const card = rateCard();
  // a preset: its parts, each by the rule at the size it is made at here
  if (v0.generator_key === PRESET_KEY) {
    const spec = (v0.geometry as { preset?: PresetSpec } | null)?.preset;
    const parts = [];
    for (const c of spec?.components ?? []) {
      const pv = depth < 2 ? await loadVersion(c.version_id).catch(() => null) : null;
      const ps = await one<{ category_code: string; name: string }>(`select c.code as category_code, s.name from sku s join category c on c.id = s.category_id where s.id = $1`, [c.sku_id]);
      const rule = pv && ps ? await ruleFor(pv, { code: c.code, name: ps.name, category_code: ps.category_code }, c.params ?? {}, depth + 1)
        : { class: 'modular' as const, basis: 'parts' as const, full: null, price: null, window: null, by_class: [], lines: [], gaps: [], missing: 'its version is not found' };
      parts.push({ code: c.code, rule, own: c.price ?? (pv ? statedPrice(pv, c.params ?? {}) : 0) });
    }
    return partsPrice('modular', parts);
  }
  const voc = await vocab();
  const v = withBoardDefaults(v0, Object.fromEntries(voc.shades.map((s) => [s.code, s.finish_code])));
  const ir = buildGeometry(v, overrides);
  const made = !!ir && hasCutList(ir);
  const cls = priceClassOf({ category_code: sku.category_code, generator_key: v.generator_key, made });
  const metrics = ir?.metrics ?? {};
  const pricing = (v.pricing ?? {}) as { inputs?: CostInput[]; buy?: number; bought?: boolean };
  if (made) {
    const cl = cutList(ir!, cutListContext(voc, v.slots, {}, v.hardware));
    const costing = costSku(ir!, cl, drilling(ir!), card, { mount: v.mount, install: PANEL.test(v.generator_key ?? '') ? 'panel' : 'unit' });
    // what else it holds that is not woodwork: a cove's LED light, supplied and fixed, is a service
    const extra: RuleLine[] = [];
    const led = card.site?.led_strip_roll;
    if (metrics.led_rolls > 0 && led) { const rate = led.typical / (led.gst_included ? 1 + card.gst_pct / 100 : 1); extra.push({ label: led.label, qty: metrics.led_rolls, unit: 'roll', rate: Math.round(rate * 100) / 100, amount: metrics.led_rolls * rate, class: 'services', source: 'site.led_strip_roll' }); }
    return rulePrice(madeCost(cls, costing, extra), card);
  }
  // a buying price from procurement first; else its cost inputs (an assumed buying price among them); else by what it is
  if (Number(pricing.buy) > 0) return rulePrice(boughtCost(card, cls, pricing.buy, { category_code: sku.category_code, name: sku.name, built_in: v.mount === 'hosted' || /built-in|hob|chimney|dishwasher/i.test(`${sku.category_code} ${sku.name}`) }), card);
  if (pricing.inputs?.length) return rulePrice(inputsCost(cls, pricing.inputs, metrics), card);
  if (pricing.bought || cls === 'furniture' || cls === 'appliances') return rulePrice(boughtCost(card, cls, pricing.buy, { category_code: sku.category_code, name: sku.name, built_in: v.mount === 'hosted' || /built-in|hob|chimney|dishwasher/i.test(`${sku.category_code} ${sku.name}`) }), card);
  const d = defaultInputs(card, { category_code: sku.category_code, generator_key: v.generator_key, name: sku.name, params: Object.fromEntries(v.parameters.map((p) => [p.key, p.default_value])) });
  if (!d.inputs.length) return rulePrice({ class: cls, basis: 'inputs', lines: [], gaps: d.gaps, missing: d.gaps[0] ?? 'it states no cost inputs, and the rate card has no recipe for what it is' }, card);
  const c = inputsCost(cls, d.inputs, metrics);
  return rulePrice({ ...c, gaps: [...d.gaps, ...c.gaps] }, card);
}

/** The system check's word on its price (core priceIssues): under the floor is an error, which stops it being sent for
 *  check or approved. */
export async function priceRuleCheck(sku: { code: string; name: string; category_code: string }, v: VersionFull) {
  const rule = await ruleFor(v, sku);
  return { rule, issues: priceIssues(statedPrice(v), rule) };
}
