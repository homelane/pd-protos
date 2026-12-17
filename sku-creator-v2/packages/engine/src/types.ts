// The engine's shapes. A configuration's quantities carry no money; a price version's rates carry no quantities; the
// BOQ is the two multiplied, line by line, with each line's source. (docs/v2-architecture.md, "The engine")
import type { PriceClass } from '@v2/geometry';

/** What one configuration uses: an amount of something priced by a rate, with no money in it. */
export interface Quantity {
  /** the rate it is priced by: a rate card path ('boards.BWR.18', 'hardware.hinge', 'delivery.transport_m3') or an
   *  item's own cost row ('item.<code>.buy', 'item.<code>.input.0') */
  key: string;
  qty: number;
  unit: string;
  group: string;
  item: string;
  /** the class its markup comes from */
  class: PriceClass | string;
  /** the part it belongs to, when known (a panel, a preset's part) */
  part?: string;
  /** outside v1's costing (a cove's LED light): v1's line rounding never touched it (parity checks only) */
  unrounded_in_v1?: boolean;
}

/** One cost: what a unit of something costs us, ex GST, in a city from a date. */
export interface RateRow {
  key: string;
  unit: string;
  /** ex GST, per unit */
  value: number;
  /** a city's own row beats the all-India one ('*'); there is no fallback across versions */
  city: string;
  from: string;
  source: string;
  label?: string;
  assumed?: boolean;
}

/** A class's markup: worked out from the margin policy (v2's way), or stated outright (Nucleus's way). */
export type ClassPolicy =
  | { discount: { min: number; max: number }; margin: { floor: number; target: number; ceiling: number }; decided?: string }
  | { markup: number; decided?: string };

export interface Policy {
  gst_pct: number;
  classes: Record<string, ClassPolicy>;
  /** a layer on top of the class markup, by channel; only 'customer' until PD decides the others */
  channels: Record<string, number>;
  /** a layer by brand, on top of the channel's; today every brand is 1 (one canvas, only the logo changes: PD, 26 Oct 2026) */
  brands?: Record<string, number>;
  /** the order's terms every consumer applies on a quote: the offer and the design fee (v1's card pricing) */
  order?: { offer?: { min_order: number; below: number; decided?: string }; design_fee?: Record<string, unknown> };
  /** list prices are rounded to this many rupees (v1's price rule: 10) */
  round_to: number;
  /** round each part's price to this before adding them up (Nucleus rounds each panel and hardware line to the paisa: 0.01) */
  round_parts?: number;
  /** construction rules whose tier this version changes from the rulebook's (phase 4): a must-have blocks an item, a
   *  good-to-have warns, off is not run. The rules themselves stay in code until phase 6 */
  rules?: Record<string, { tier: 'must' | 'good' | 'off' }>;
  /** the rules' numbers this version sets (phase 6): a filler's least width, the worktop band... by name; code's elsewhere */
  rule_params?: Record<string, number>;
  /** the finishes each kind of item offers, by rule (5 Nov 2026): rule id to rule, applied over every item's own list */
  offers?: Record<string, import('./offers.ts').OfferRule>;
  /** Nucleus's way of pricing its modules (N9, 6 Nov 2026): markups by module and product in a city, the rules that turn a
   *  setting into its cores, laminates and parts; a library module with its rows is priced by it */
  nucleus?: import('./nucleusPrice.ts').NucleusPricing;
  /** price lists (7 Nov 2026): every other price as a multiplier on this version's own, for a city, a brand or both, by
   *  category or SKU (lists.ts) */
  lists?: import('./lists.ts').PriceLists;
  /** HomeLane's HDS lines (8 Nov 2026): each line's discount and margins over a period, by name; an assumed cost (a
   *  store item's until Valence gives its buying price, a service V2 can't cost) is its list price times the line's cost
   *  to MRP. A version without it costs them as before (hds.ts) */
  hds?: import('./hds.ts').HdsTable;
  /** the standard discount (10 Nov 2026): value bands by class, given with no approval (discount.ts); the authority
   *  ladder and quota amounts join it as further rows of this layer */
  discount?: import('./discount.ts').DiscountRows;
}

export interface PriceVersion {
  id: string;
  state: 'new' | 'latest' | 'old';
  /** the cities it prices in ('*' is all-India); a city's own row beats the all-India one */
  cities?: string[];
  created: string;
  /** the engine that priced with it, so a saved design can be priced again exactly */
  engine: string;
  rates: RateRow[];
  policy: Policy;
  source: string;
}

export interface BoqLine extends Quantity {
  rate: number;
  cost: number;
  markup: number;
  price: number;
  source: string;
}

export interface Boq {
  lines: BoqLine[];
  by_class: { class: string; cost: number; markup: number; price: number }[];
  /** what it costs us, made or bought, delivered and fitted, ex GST */
  cost: number;
  /** the list price, incl GST, rounded */
  price: number | null;
  price_exact: number;
  /** the prices that hold each class's floor, target and ceiling margins at its deepest discount */
  window: { low: number; target: number; high: number } | null;
  /** quantities with no rate in this version and city: never filled from elsewhere */
  missing: string[];
}

/** Selling rates: cost x class markup x channel layer, per rate key and class, for consumers that never see a cost. */
export interface SellingRates {
  version: string;
  city: string;
  channel: string;
  brand?: string;
  round_to: number;
  round_parts?: number;
  /** how a module priced by Nucleus's bill rounds (each part, then the whole) */
  nucleus_round?: { parts: number; to: number };
  rates: Record<string, { unit: string; sell: number }>;
}
