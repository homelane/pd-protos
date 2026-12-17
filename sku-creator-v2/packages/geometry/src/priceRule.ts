// One price rule for the whole catalogue (PD, 21 Oct 2026: "How can we operate with the system that's at a [large] negative
// margin? ... We need to frame a rule where we take the input material costs, then put the markup on top of it, and then
// get to the pricing ... If it contains modular plus other elements, we should split that ... the general rule applies
// across the board").
//
// A piece's price is what it costs us times its markup.
//   Its cost: what it takes to make or buy it, bring it to the home and fit it, ex GST, line by line.
//     made     from its cut list at the rate card's market rates (costing.ts costSku)
//     inputs   anything else made or done for us: its cost inputs (Pricing.inputs), a contractor's rate for work on site,
//              a curtain's fabric, stitching, rod and fitting, each by the sq ft, running foot or piece; when it states
//              none, the rate card's recipe for what it is (defaultInputs)
//     bought   a bought piece: its buying price (Pricing.buy), with its delivery and fitting
//     parts    a preset: its parts, each priced by this rule
//   Its markup: by the class of each line (PRICE_CLASSES), what keeps the class's target margin at the deepest discount
//     SpaceCraft gives that class: (1 + GST) / ((1 - deepest discount) x (1 - margin)). A piece with lines of more than
//     one class (a ceiling's gypsum and its downlights, a preset's cabinets and its hob) is marked up line by line.
// Its window is the same at each class's floor and ceiling. A price under the floor fails the system check (priceIssues);
// a bought piece with no buying price has no cost, and says so.

import { markupFor, type CostLine, type PricingPolicy, type Rate, type RateCard } from './costing.js';
import type { CostInput, ParamValue, PriceClass, ValidationIssue } from './types.js';

export const PRICE_CLASSES: Record<PriceClass, { label: string; what: string }> = {
  modular: { label: 'Woodwork', what: 'made-to-measure cabinets, wardrobes, lofts, panelling, curtain boxes and presets of them' },
  services: { label: 'Site services', what: 'false ceilings, paint, wallpaper, glass and fluted panelling, partitions and wiring, done on site' },
  furnishings: { label: 'Curtains and blinds', what: 'made to the window' },
  furniture: { label: 'Loose furniture and decor', what: 'sofas, beds, tables, chairs, lights and decor, bought in' },
  appliances: { label: 'Appliances', what: 'kitchen and home appliances, ACs and fans, bought in' },
};

/** The class a piece is marked up in, by what it is. Made from a cut list, panelling and partitions are woodwork; done
 *  on site, a service. */
export function priceClassOf(x: { category_code?: string | null; generator_key?: string | null; made?: boolean }): PriceClass {
  const c = x.category_code ?? '', g = x.generator_key ?? '';
  if (/^appliances(\.|$)/.test(c)) return 'appliances';
  if (g.startsWith('furnishing.curtain')) return 'furnishings';
  if (g.startsWith('ceiling.falseCeiling') || g.startsWith('surface.') || /^site-work\.(electrical|partitions)/.test(c)) return 'services';
  if (g.startsWith('wall.') && !x.made) return 'services';
  if (/^furniture(\.|$)/.test(c)) return 'furniture';
  return 'modular';
}

/** A class's policy on the card: its discount band and the margin to hold at the deepest of it. */
export function classPolicy(card: RateCard, c: PriceClass): (PricingPolicy & { decided: string }) | null {
  return card.pricing.classes?.[c] ?? (c === 'modular' && card.pricing.policy ? { ...card.pricing.policy, decided: 'PD, 13 Oct 2026' } : null);
}

export interface RuleLine { label: string; qty: number; unit: string; rate: number; amount: number; class: PriceClass; source: string; /** its input's place among the item's inputs */ index?: number }
export type CostBasis = 'made' | 'inputs' | 'bought' | 'parts';
export interface RuleCost { class: PriceClass; basis: CostBasis; lines: RuleLine[]; gaps: string[]; missing?: string | null }

export interface RulePrice {
  class: PriceClass; basis: CostBasis;
  /** what it costs us, made or bought, delivered and fitted, ex GST */
  full: number | null;
  /** the rule's list price, incl GST, at each class's target margin; null when it has no cost */
  price: number | null;
  /** the prices that hold each class's floor, target and ceiling at its deepest discount */
  window: { low: number; target: number; high: number } | null;
  by_class: { class: PriceClass; cost: number; markup: number; price: number }[];
  lines: RuleLine[]; gaps: string[];
  /** why it has no rule price */
  missing: string | null;
}

const r10 = (x: number) => Math.round(x / 10) * 10;
const r2 = (x: number) => Math.round(x * 100) / 100;

/** The rule on a cost: each class's lines times its markup. */
export function rulePrice(c: RuleCost, card: RateCard): RulePrice {
  const g = card.gst_pct;
  const empty = (missing: string): RulePrice => ({ class: c.class, basis: c.basis, full: null, price: null, window: null, by_class: [], lines: c.lines, gaps: c.gaps, missing });
  if (c.missing) return empty(c.missing);
  if (!c.lines.length) return empty('nothing to cost it from');
  const sums = new Map<PriceClass, number>();
  for (const l of c.lines) sums.set(l.class, (sums.get(l.class) ?? 0) + l.amount);
  const by_class: RulePrice['by_class'] = [];
  const win = { low: 0, target: 0, high: 0 };
  for (const [cls, cost] of sums) {
    const p = classPolicy(card, cls);
    if (!p) return empty(`no pricing policy for ${PRICE_CLASSES[cls].label.toLowerCase()} on the rate card`);
    const m = markupFor(p, g);
    by_class.push({ class: cls, cost: Math.round(cost), markup: r2(m), price: cost * m });
    win.low += cost * markupFor(p, g, p.margin.floor); win.target += cost * m; win.high += cost * markupFor(p, g, p.margin.ceiling);
  }
  const full = Math.round([...sums.values()].reduce((a, x) => a + x, 0));
  return {
    class: c.class, basis: c.basis, full, price: r10(win.target), lines: c.lines, gaps: c.gaps, missing: null,
    by_class: by_class.map((b) => ({ ...b, price: Math.round(b.price) })),
    window: { low: r10(win.low), target: r10(win.target), high: r10(win.high) },
  };
}

/** A made piece's cost from its costing (costSku): its lines in its class, a line with a class of its own in that one. */
export function madeCost(cls: PriceClass, costing: { lines: CostLine[]; gaps: string[] }, extra: RuleLine[] = []): RuleCost {
  return {
    class: cls, basis: 'made', gaps: costing.gaps,
    lines: [...costing.lines.map((l) => ({ label: l.item, qty: l.qty, unit: l.unit, rate: l.rate, amount: l.amount, class: l.class ?? cls, source: l.rate_key })), ...extra],
  };
}

/** A piece's cost from its cost inputs, each by a measure of the piece at the size it is built. */
export function inputsCost(cls: PriceClass, inputs: CostInput[], metrics: Record<string, number>): RuleCost {
  const gaps: string[] = [];
  // each line keeps the place of its input (index), so its own cost row is the same row whichever lines are nothing at a
  // setting (12 Nov 2026: a 150 mm skirting priced on the 100 mm row, the line before it being nothing)
  const lines = inputs.map((i, index): RuleLine | null => {
    const qty = i.metric === 'units' ? 1 : metrics[i.metric];
    if (!(Number.isFinite(qty))) { gaps.push(`${i.label}: it has no ${i.metric} to count.`); return null; }
    return { label: i.label, qty: r2(qty), unit: UNIT[i.metric] ?? i.metric, rate: i.rate, amount: qty * i.rate, class: i.class ?? cls, source: i.source ?? '', index };
  }).filter((l): l is RuleLine => !!l && l.amount > 0);
  return { class: cls, basis: 'inputs', lines, gaps };
}
const UNIT: Record<string, string> = { units: 'piece', area_sqft: 'sq ft', length_rft: 'rft', grid_sqft: 'sq ft', paint_sqft: 'sq ft', cove_q: 'rft', fascia_q: 'rft',
  lights: 'piece', cove_rolls: 'roll', panels: 'panel', fabric_m: 'm', rod_rft: 'rft', fixtures: 'point', led_rolls: 'roll', cove_m: 'm' };

/** A bought piece's cost: its buying price and getting it to the home; none without a buying price. */
export function boughtCost(card: RateCard, cls: PriceClass, buy: number | null | undefined, o: { category_code?: string | null; name?: string; built_in?: boolean } = {}): RuleCost {
  if (!(Number(buy) > 0)) return { class: cls, basis: 'bought', lines: [], gaps: [], missing: 'no buying price: its margin cannot be checked until procurement gives one (Pricing.buy, ex GST)' };
  const lines: RuleLine[] = [{ label: 'Buying price', qty: 1, unit: 'piece', rate: Number(buy), amount: Number(buy), class: cls, source: 'its buying price' }];
  const key = cls === 'appliances' ? (o.built_in ? 'install_builtin' : 'deliver_appliance') : /sofa|bed|dining|wardrobe|almirah|sideboard|storage|book ?shel|mattress/i.test(`${o.category_code ?? ''} ${o.name ?? ''}`) ? 'deliver_large' : 'deliver_small';
  const r = card.bought?.[key];
  if (r) lines.push({ label: r.label, qty: 1, unit: 'piece', rate: r2(exGst(r, card.gst_pct)), amount: exGst(r, card.gst_pct), class: cls, source: `bought.${key}` });
  return { class: cls, basis: 'bought', lines, gaps: [] };
}

/** A preset's price: its parts', each by the rule; a part the rule cannot cost (a bought appliance with no buying price)
 *  at its own price, which the preset's window then takes as it is. */
export function partsPrice(cls: PriceClass, parts: { code: string; rule: RulePrice; own: number }[]): RulePrice {
  const lines = parts.flatMap((p) => p.rule.lines), gaps = parts.flatMap((p) => p.rule.gaps);
  if (!parts.length) return { class: cls, basis: 'parts', full: null, price: null, window: null, by_class: [], lines, gaps, missing: 'no parts' };
  const by = new Map<PriceClass, { cost: number; price: number; markup: number }>();
  const win = { low: 0, target: 0, high: 0 };
  let full = 0;
  for (const p of parts) {
    if (p.rule.price == null || !p.rule.window) {
      if (!(p.own > 0)) return { class: cls, basis: 'parts', full: null, price: null, window: null, by_class: [], lines, gaps, missing: `${p.code} has no cost and no price` };
      gaps.push(`${p.code} at its own price, ₹${Math.round(p.own).toLocaleString('en-IN')}: ${p.rule.missing}.`);
      win.low += p.own; win.target += p.own; win.high += p.own;
      continue;
    }
    full += p.rule.full!;
    for (const k of ['low', 'target', 'high'] as const) win[k] += p.rule.window[k];
    for (const b of p.rule.by_class) {
      const x = by.get(b.class) ?? { cost: 0, price: 0, markup: b.markup };
      x.cost += b.cost; x.price += b.price; by.set(b.class, x);
    }
  }
  return {
    class: cls, basis: 'parts', full, price: r10(win.target), lines, gaps, missing: null,
    by_class: [...by].map(([c, x]) => ({ class: c, cost: x.cost, markup: x.markup, price: x.price })),
    window: { low: r10(win.low), target: r10(win.target), high: r10(win.high) },
  };
}

const exGst = (r: Rate, gst: number) => (r.typical ?? 0) / (r.gst_included ? 1 + gst / 100 : 1);
/** a rate card line as a cost input: rate ex GST per one of the metric */
function input(card: RateCard, path: string, metric: string, o: { label?: string; class?: PriceClass; k?: number } = {}): CostInput | null {
  const [sec, key] = path.split('.');
  const r = ((card as unknown as Record<string, Record<string, Rate> | undefined>)[sec] ?? {})[key];
  if (!r || !(r.typical > 0)) return null;
  return { label: o.label ?? r.label, metric, rate: r2(exGst(r, card.gst_pct) * (o.k ?? 1)), ...(o.class ? { class: o.class } : {}), source: path };
}

/** What a piece not made from a cut list costs, by what it is, from the rate card's market rates: work on site (a false
 *  ceiling's gypsum, cove, paint and lights; paint; glass and fluted panelling; partitions; wiring), and curtains and
 *  blinds (fabric, stitching, rod or track, fitting). None for a bought piece: that is its buying price. */
export function defaultInputs(card: RateCard, o: { category_code?: string | null; generator_key?: string | null; name?: string; params?: Record<string, ParamValue> }): { inputs: CostInput[]; gaps: string[] } {
  const c = o.category_code ?? '', g = o.generator_key ?? '', n = `${o.name ?? ''}`.toLowerCase(), p = o.params ?? {};
  const out: (CostInput | null)[] = [], gaps: string[] = [];
  const need = (path: string, metric: string, opt: { label?: string; class?: PriceClass; k?: number } = {}) => {
    const x = input(card, path, metric, opt);
    if (!x) gaps.push(`${opt.label ?? path}: no market rate on the card (${path}).`);
    out.push(x);
  };
  if (g.startsWith('ceiling.falseCeiling')) {
    // gypsum on its frame by the sq ft it covers, its cove and fascia bands by the running foot, painted, its downlights
    // and cove light supplied and fixed
    need('site.ceiling_gypsum_sqft', 'grid_sqft');
    need('site.ceiling_cove_rft', 'cove_q', { label: 'Cove band (extra over flat)' });
    need('site.ceiling_cove_rft', 'fascia_q', { label: 'Fascia band (extra over flat)' });
    need('site.paint_sqft', 'paint_sqft', { label: 'Painting the ceiling' });
    need('site.downlight', 'lights');
    need('site.led_strip_roll', 'cove_rolls');
  } else if (g.startsWith('surface.')) {
    if (/paint/.test(c)) need('site.paint_sqft', 'area_sqft');
    else if (/wallpaper/.test(c)) { need('site.wallpaper_sqft', 'area_sqft'); need('site.wallpaper_fix_sqft', 'area_sqft'); }
    else if (/lacquer|glass/.test(n)) { need('site.lacquered_glass_sqft', 'area_sqft'); need('site.panel_fix_sqft', 'area_sqft', { label: 'Fixing the glass on site' }); }
    else gaps.push('A surface of an unknown kind: state its cost inputs.');
  } else if (g.startsWith('wall.')) {
    if (/flut/.test(n) || g.startsWith('wall.fluted')) need('site.fluted_panel_sqft', 'area_sqft');
    else need('site.trim_panelling_sqft', 'area_sqft');
  } else if (/^site-work\.partitions/.test(c)) {
    need(/flut/.test(n) ? 'site.glass_partition_fluted_sqft' : 'site.glass_partition_sqft', 'area_sqft');
  } else if (/^site-work\.electrical/.test(c)) {
    need(/heavy|\bac\b|16 ?a/.test(n) ? 'site.elec_point_heavy' : 'site.elec_point', 'units');
  } else if (g.startsWith('furnishing.curtain')) {
    const style = String(p.style ?? 'pleated'), fabric = String(p.fabric ?? 'regular');
    if (style === 'roller' || style === 'roman') {
      need(style === 'roller' ? (fabric === 'blackout' ? 'soft.blind_roller_blackout_sqft' : 'soft.blind_roller_sqft') : 'soft.blind_roman_sqft', 'area_sqft');
    } else {
      need(`soft.fabric_${fabric === 'sheer' ? 'sheer' : fabric === 'blackout' ? 'blackout' : 'regular'}_m`, 'fabric_m');
      need(style === 'eyelet' ? 'soft.stitch_eyelet_panel' : 'soft.stitch_pleat_panel', 'panels');
      need(String(p.header ?? 'rod') === 'rod' ? 'soft.rod_rft' : 'soft.track_rft', 'rod_rft');
    }
    need('soft.fit_window', 'units');
  }
  return { inputs: out.filter((x): x is CostInput => !!x), gaps };
}

/** What the system check says of a price against the rule: under the window's floor fails it; over its ceiling, and a
 *  piece with no cost to measure against, are warnings. */
export function priceIssues(price: number | null, r: RulePrice): ValidationIssue[] {
  const inr = (x: number) => `₹${Math.round(x).toLocaleString('en-IN')}`;
  if (r.price == null || !r.window) return r.basis === 'bought' ? [{ level: 'warning', code: 'W_PRICE_NO_COST', field: 'pricing', message: `No buying price, so its margin is not checked: ${r.missing}.` }]
    : [{ level: 'warning', code: 'W_PRICE_NO_COST', field: 'pricing', message: `The price rule cannot cost it: ${r.missing}.` }];
  if (!(Number(price) > 0)) return [];
  const w = r.window, cls = r.by_class.map((b) => `${PRICE_CLASSES[b.class].label.toLowerCase()} x${b.markup}`).join(', ');
  const why = `it costs ${inr(r.full!)} made or bought, delivered and fitted; the rule (${cls}) prices it at ${inr(w.target)}, its window ${inr(w.low)} to ${inr(w.high)}`;
  // a preset is priced as the sum of its parts' approved prices (preset rule ps.price): under the rule, it is its parts
  // that are, each failing on its own; it follows them once their prices are approved and it is refreshed
  if (price! < w.low - 10 && r.basis === 'parts') return [{ level: 'warning', code: 'W_PRICE_PARTS', field: 'pricing', message: `${inr(price!)}, the sum of its parts' approved prices, is under the rule's ${inr(w.target)}: some parts are priced under theirs. Refresh it once their new prices are approved.` }];
  if (price! < w.low - 10) return [{ level: 'error', code: 'E_PRICE_UNDER', field: 'pricing', message: `${inr(price!)} is under the margin floor at the deepest discount: ${why}.` }];
  if (price! > w.high + 10) return [{ level: 'warning', code: 'W_PRICE_OVER', field: 'pricing', message: `${inr(price!)} is over the margin ceiling: ${why}.` }];
  return [];
}

/** The rule's price as the pricing a version carries, by its model: an MRP, a rate by the running foot or sq ft at its
 *  size, or a composite's base with its terms scaled to it (its swaps kept). */
export function pricingAtRule(model: string | null | undefined, pricing: Record<string, unknown>, rulePriceAtDefaults: number, metrics: Record<string, number>, current: number): Record<string, unknown> {
  if (model === 'per_length' && metrics.length_rft > 0) return { ...pricing, rate_per_rft: Math.round(rulePriceAtDefaults / metrics.length_rft) };
  if (model === 'per_area' && metrics.area_sqft > 0) return { ...pricing, rate_per_sqft: Math.round(rulePriceAtDefaults / metrics.area_sqft) };
  if (model === 'composite' && current > 0) {
    const k = rulePriceAtDefaults / current;
    const t = (pricing.terms as { label: string; metric: string; rate: number }[] | undefined) ?? [];
    return { ...pricing, ...(pricing.base != null ? { base: Math.round(Number(pricing.base) * k) } : {}), terms: t.map((x) => ({ ...x, rate: Math.round(x.rate * k * 100) / 100 })) };
  }
  return { ...pricing, mrp: rulePriceAtDefaults };
}

/** The rule's price as a pricing that works it out at any size: each cost input times its class's markup, by the same
 *  measure. One input by the sq ft or running foot stays a rate (per_area, per_length); more, a composite whose base is
 *  what is counted once. */
export function pricingFromInputs(inputs: CostInput[], cls: PriceClass, card: RateCard): { pricing_model: 'fixed' | 'per_area' | 'per_length' | 'composite'; pricing: Record<string, unknown> } {
  const k = (i: CostInput) => { const p = classPolicy(card, i.class ?? cls); return p ? markupFor(p, card.gst_pct) : 1; };
  const by = new Map<string, { rate: number; labels: string[] }>();
  for (const i of inputs) { const x = by.get(i.metric) ?? { rate: 0, labels: [] }; x.rate += i.rate * k(i); x.labels.push(i.label); by.set(i.metric, x); }
  const keep = { inputs };
  if (by.size === 1 && by.has('area_sqft')) return { pricing_model: 'per_area', pricing: { rate_per_sqft: Math.round(by.get('area_sqft')!.rate), ...keep } };
  if (by.size === 1 && by.has('length_rft')) return { pricing_model: 'per_length', pricing: { rate_per_rft: Math.round(by.get('length_rft')!.rate), ...keep } };
  if (by.size === 1 && by.has('units')) return { pricing_model: 'fixed', pricing: { mrp: Math.round(by.get('units')!.rate / 10) * 10, ...keep } };
  const base = by.get('units');
  const terms = [...by].filter(([m]) => m !== 'units').map(([metric, x]) => ({ label: x.labels.join(', '), metric, rate: Math.round(x.rate * 100) / 100 }));
  return { pricing_model: 'composite', pricing: { ...(base ? { base: Math.round(base.rate) } : {}), terms, ...keep } };
}

/** A bought piece's assumed buying price, delivered and fitted, until procurement gives one (PD, 21 Oct 2026: "determine
 *  the buying price of all the bought pieces based on the margins we have applied. Keep it on the lower side"): what
 *  its price leaves at its class's deepest discount, GST out, at its class's margin floor, the lower side of the band, so
 *  it is the most it could cost and still hold the floor. Rounded down. One input by the measure its price is by. */
export function assumedBuying(card: RateCard, cls: PriceClass, price: number, metric: string, qty: number): CostInput | null {
  const p = classPolicy(card, cls);
  if (!p || !(price > 0) || !(qty > 0)) return null;
  const landed = (price * (1 - p.discount.max)) / (1 + card.gst_pct / 100) * (1 - p.margin.floor);
  const rate = Math.floor((landed / qty) * 100) / 100;
  return { label: `Assumed buying price, delivered and fitted: what its price leaves at ${Math.round(p.discount.max * 100)}% off, GST out, at the ${PRICE_CLASSES[cls].label.toLowerCase()} floor of ${Math.round(p.margin.floor * 100)}% (until procurement gives one)`,
    metric, rate, class: cls, source: 'assumed from its price and its class margin (PD, 21 Oct 2026)' };
}
