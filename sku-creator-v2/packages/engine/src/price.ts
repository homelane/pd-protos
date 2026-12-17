// Quantities x rates x markup. Each class's markup holds its target margin at its deepest discount (v1's price rule,
// costing.ts markupFor), or is stated outright (Nucleus's way); a channel layer goes on top.
import type { Boq, BoqLine, ClassPolicy, Policy, PriceVersion, Quantity, RateRow, SellingRates } from './types.ts';
import { classPolicy, NX_FLAT, STORE_CLASS } from './nucleusPrice.ts';
import { rateIndex } from './version.ts';

/** (1 + GST) / ((1 - deepest discount) x (1 - margin)): v1's markupFor, so the list price earns the margin there. */
export function markupOf(p: ClassPolicy, gstPct: number, at: 'floor' | 'target' | 'ceiling' = 'target'): number {
  if ('markup' in p) return p.markup;
  return (1 + gstPct / 100) / ((1 - p.discount.max) * (1 - p.margin[at]));
}

const roundTo = (x: number, step: number) => (step > 0 ? Math.round(x / step) * step : x);

/** The layer on top of every class markup: the channel's, times the brand's (1 when no brand is asked for). */
export function layerOf(version: PriceVersion, channel = 'customer', brand?: string): number {
  const c = version.policy.channels[channel];
  if (!(c > 0)) throw new Error(`no ${channel} layer in price version ${version.id}`);
  if (brand == null) return c;
  const b = version.policy.brands?.[brand] ?? 0;
  if (!(b > 0)) throw new Error(`no ${brand} layer in price version ${version.id}`);
  return c * b;
}

/** The rates in force: the version's rows for the city, then an item's own rows (its buying price, its cost inputs) for
 *  keys the version has none of. Once a version holds an item's rows, a change to them is a cost change, not a new
 *  version of the item. */
function ratesFor(version: PriceVersion, city: string, extra: RateRow[] = []): { get(key: string): RateRow | undefined } {
  const idx = indexOf(version.rates, city);
  if (!extra.length) return idx;
  const own = rateIndex(extra, city);
  return { get: (k) => idx.get(k) ?? own.get(k) };
}
/** A version's rates by key, for a city, made once for its rows: no row of a version read from the store changes in
 *  place (a published version's rows are frozen; New is read afresh each time). With the HomeLane Store's prices in a
 *  version (33,000 rows, 7 Nov 2026) remaking it for every item priced was most of the time an item took. */
const indexed = new WeakMap<RateRow[], Map<string, Map<string, RateRow>>>();
function indexOf(rows: RateRow[], city: string) {
  let byCity = indexed.get(rows);
  if (!byCity) indexed.set(rows, (byCity = new Map()));
  let m = byCity.get(city);
  if (!m) byCity.set(city, (m = rateIndex(rows, city)));
  return m;
}

/** One rate row of a version by its key, in a city (else the row for every city). */
export const rateOf = (version: PriceVersion, key: string, city = '*'): RateRow | undefined => indexOf(version.rates, city).get(key);

export interface PriceOptions {
  city?: string; channel?: string; brand?: string;
  /** an item's own cost rows (its buying price, its cost inputs) */
  extra?: RateRow[];
  /** round each line's cost to this before it is marked up: v1's costing rounds a made unit's lines to the rupee. Only
   *  for proving parity with v1; v2 prices exactly, so selling rates (which never see a cost) give the same price */
  roundLineCost?: number;
  /** round as these say, not as the version does: a module priced by Nucleus's bill rounds as Nucleus does */
  round?: { parts?: number; to: number };
  /** a price list's multiplier on the base for this item (lists.ts), on top of the channel's and brand's */
  factor?: number;
}

/** quantities priced by Nucleus's bill (a module's markup class, or Nucleus's unmarked lines) */
// (a Nucleus bill may carry the HomeLane Store's lines for what Nucleus doesn't price, a vanity's granite top: nx.price.vanity-top)
const nxLine = (q: Quantity) => q.class === NX_FLAT || /^nx\.m\d+\.p\d+$/.test(String(q.class));
export const isNucleusBill = (qs: Quantity[]) => qs.some(nxLine) && qs.every((q) => nxLine(q) || q.class === STORE_CLASS);
/** quantities priced at the HomeLane Store's own price: whole rupees, as the store sells */
export const isStoreBill = (qs: Quantity[]) => qs.length > 0 && qs.every((q) => q.class === STORE_CLASS);

/** The BOQ of a configuration's quantities in a version, a city and a channel. A quantity with no rate is listed as
 *  missing and priced at nothing: the item check turns that into a stop, never a guess. */
export function priceQuantities(qs: Quantity[], version: PriceVersion, o: PriceOptions = {}): Boq {
  const city = o.city ?? '*';
  const pol = version.policy;
  const layer = layerOf(version, o.channel, o.brand) * (o.factor ?? 1);
  const idx = ratesFor(version, city, o.extra);
  const lines: BoqLine[] = [], missing: string[] = [];
  const sums = new Map<string, { cost: number; price: number; low: number; high: number; markup: number }>();
  for (const q of qs) {
    const r = idx.get(q.key);
    const p = classPolicy(pol, String(q.class));
    if (!p) throw new Error(`no policy for class ${q.class} in price version ${version.id}`);
    if (!r) { missing.push(`${q.item} (${q.key})`); continue; }
    const m = markupOf(p, pol.gst_pct) * layer;
    const cost = o.roundLineCost && !q.unrounded_in_v1 ? roundTo(q.qty * r.value, o.roundLineCost) : q.qty * r.value;
    lines.push({ ...q, rate: r.value, cost, markup: m, price: cost * m, source: r.source });
    const s = sums.get(String(q.class)) ?? { cost: 0, price: 0, low: 0, high: 0, markup: m };
    s.cost += cost; s.price += cost * m;
    s.low += cost * markupOf(p, pol.gst_pct, 'floor') * layer; s.high += cost * markupOf(p, pol.gst_pct, 'ceiling') * layer;
    sums.set(String(q.class), s);
  }
  // a version that rounds each part first (Nucleus) adds up the rounded parts
  const byPart = new Map<string, number>();
  for (const l of lines) byPart.set(l.part ?? l.item, (byPart.get(l.part ?? l.item) ?? 0) + l.price);
  const roundParts = o.round ? o.round.parts : pol.round_parts, round = o.round ? o.round.to : pol.round_to;
  const price_exact = roundParts ? [...byPart.values()].reduce((a, x) => a + roundTo(x, roundParts), 0) : [...sums.values()].reduce((a, s) => a + s.price, 0);
  const cost = [...sums.values()].reduce((a, s) => a + s.cost, 0);
  const has = lines.length > 0;
  return {
    lines, missing, cost, price_exact,
    by_class: [...sums].map(([c, s]) => ({ class: c, cost: s.cost, markup: s.markup, price: s.price })),
    price: has ? roundTo(price_exact, round) : null,
    window: has ? {
      low: roundTo(roundParts && o.round ? price_exact : [...sums.values()].reduce((a, s) => a + s.low, 0), round),
      target: roundTo(price_exact, round),
      high: roundTo(roundParts && o.round ? price_exact : [...sums.values()].reduce((a, s) => a + s.high, 0), round),
    } : null,
  };
}

/** Selling rates for a city and channel: each rate x its class's markup x the layer. Only rate keys and units leave:
 *  no cost, no margin. A key used in more than one class gets a rate per class ('key|class'). */
export function sellingRates(version: PriceVersion, uses: { key: string; class: string }[], o: { city?: string; channel?: string; brand?: string; extra?: RateRow[] } = {}): SellingRates {
  const city = o.city ?? '*', channel = o.channel ?? 'customer';
  const pol = version.policy, layer = layerOf(version, channel, o.brand);
  const idx = ratesFor(version, city, o.extra);
  const rates: SellingRates['rates'] = {};
  for (const u of uses) {
    const r = idx.get(u.key), p = classPolicy(pol, u.class);
    if (!r || !p) continue;
    rates[`${u.key}|${u.class}`] = { unit: r.unit, sell: r.value * markupOf(p, pol.gst_pct) * layer };
  }
  return { version: version.id, city, channel, ...(o.brand ? { brand: o.brand } : {}), round_to: pol.round_to, ...(pol.round_parts ? { round_parts: pol.round_parts } : {}),
    ...(pol.nucleus ? { nucleus_round: { parts: pol.nucleus.round_parts, to: pol.nucleus.round_to } } : {}), rates };
}

/** The price from selling rates alone: what SpaceCraft and the deployed build work out, with no cost in hand. */
export function priceBySelling(qs: Quantity[], s: SellingRates, factor = 1): { price: number | null; price_exact: number; missing: string[] } {
  let any = false;
  const missing: string[] = [], byPart = new Map<string, number>();
  for (const q of qs) {
    const r = s.rates[`${q.key}|${q.class}`];
    if (!r) { missing.push(`${q.item} (${q.key})`); continue; }
    byPart.set(q.part ?? q.item, (byPart.get(q.part ?? q.item) ?? 0) + q.qty * r.sell * factor); any = true;
  }
  // a module priced by Nucleus's bill rounds as Nucleus does
  const r = s.nucleus_round && isNucleusBill(qs) ? { parts: s.nucleus_round.parts, to: s.nucleus_round.to } : isStoreBill(qs) ? { parts: undefined, to: 1 } : { parts: s.round_parts, to: s.round_to };
  const total = [...byPart.values()].reduce((a, x) => a + (r.parts ? roundTo(x, r.parts) : x), 0);
  return { price: any ? roundTo(total, r.to) : null, price_exact: total, missing };
}

export type { Policy };
