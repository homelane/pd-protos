// configure: one item at one setting -> its geometry, cut list, drilling, quantities and BOQ in a price version.
// The quantities follow v1's price rule (server services/priceRule.ts ruleFor) path for path, so v2 prices what v1 does:
//   a preset        its parts, each configured and priced on its own, summed (v1's partsPrice)
//   made            its cut list's boards, faces, edge band, hardware, fabrication and delivery (costSku), plus a cove's
//                   LED light as a service
//   bought          its buying price and getting it home (v1's boughtCost); none without a buying price
//   its own inputs  the cost inputs it states (v1's inputsCost)
//   by what it is   the rate card's recipe for it (v1's defaultInputs)
// Phase 1 still reads the rate card to decide which cost lines a made unit has (as v1's costing does); the prices come
// only from the price version.
import {
  buildGeometry, computePrice, costSku, cutList, cutListContext, defaultInputs, drilling, hasCutList, inputsCost, PRESET_KEY,
  ownTopOf, priceClassOf, resolveParams, withBoardDefaults,
  type CostInput, type CutList, type Drilling, type GeneratorOutput, type ParamValue, type PresetSpec, type PriceClass, type RateCard, type VersionFull,
} from '@v2/geometry';
import { nucleusBill, nucleusChoice, STORE_CLASS, storeKey, type NucleusBill, type NucleusModuleIn, type NucleusPricing } from './nucleusPrice.ts';
import { priceBySelling, priceQuantities, rateOf } from './price.ts';
import { hdsCost, hdsOf, isAssumedCost, type HdsLine } from './hds.ts';
import { listsFor, stackFactor, type PriceLists } from './lists.ts';
import type { Boq, PriceVersion, Quantity, RateRow, SellingRates } from './types.ts';

export interface ItemRef { code: string; name: string; category_code: string; version: VersionFull }
export interface Vocab {
  materials: { code: string; name: string }[];
  shades: { code: string; name: string; finish_code: string; closed?: boolean }[];
  finishes: { code: string; name: string }[];
  hardware?: { code: string; name: string }[];
}
export interface Settings {
  params?: Record<string, ParamValue>; city?: string; channel?: string; brand?: string;
  /** a shade for a material slot ('front' -> a shade code): the finish it is made in, when not the slot's default */
  picks?: Record<string, string>;
  /** a size's steps tried on the Configurator ('width_mm' -> 50), when not its own: only what the sizes are checked against */
  steps?: Record<string, number>;
  /** price a made unit's lines rounded to the rupee first, as v1 does (parity checks only) */
  v1Rounding?: boolean;
  /** the Nucleus product a library module is placed as (a kitchen base unit, a utility one), when not its own */
  product?: number;
  /** a drawer system (Nucleus's accessory id) behind the drawer fronts it fits, when not the rule's (nx.price.drawer) */
  drawer?: number;
  /** the price list it is priced on, by id; none: the one in force for its city and brand on its day, else the base */
  list?: string;
  /** the day it is priced on (YYYY-MM-DD), for which list is in force; none: today */
  on?: string;
  /** the list's multiplier for the item (worked out from the above; a preset's parts take the preset's) */
  factor?: number;
}
export interface Context {
  /** the price version to price in; without one (a consumer with no costs) configure works out quantities only, and
   *  priceBySellingFor prices them from selling rates */
  version?: PriceVersion;
  /** the recipes v1's costing reads to decide which lines a unit has (phase 1; rules move out of it later) */
  card: RateCard;
  vocab: Vocab;
  /** a preset's part, by its SKU and version */
  resolve?: (skuId: string, versionId: string) => Promise<ItemRef | null>;
  /** keep the geometry, cut list and drilling on the result (off for sweeps) */
  geometry?: boolean;
  /** with no version (quantities only), the Nucleus layer's rules without its markups (nucleusShape), so a library
   *  module's quantities are Nucleus's bill's, priced from selling rates */
  nucleus?: NucleusPricing;
  /** with no version (quantities only), the store prices a version holds, by rate key (never their values) */
  store?: Set<string>;
  /** with no version, the price lists (a snapshot's), so the list's multiplier is known */
  lists?: PriceLists;
}
export type Basis = 'made' | 'bought' | 'inputs' | 'recipe' | 'parts' | 'nucleus' | 'store';
export interface Configured {
  code: string;
  basis: Basis;
  class: PriceClass;
  quantities: Quantity[];
  /** the item's own cost rows: its buying price or cost inputs, as phase 2 keeps them in the price version */
  own: RateRow[];
  boq: Boq;
  parts?: Configured[];
  /** a preset part's own price (its MRP at this setting), taken when the rule cannot cost it, as v1 does */
  stated?: number;
  gaps: string[];
  /** why it has no price */
  missing: string | null;
  ir?: GeneratorOutput | null;
  cutList?: CutList;
  drilling?: Drilling;
  /** priced at the HomeLane Store's own price: the code it is sold under, or why it has no price */
  store?: { code: string; why: string | null; /** the HDS line its assumed cost is from (8 Nov 2026) */ cost_line?: HdsLine };
  /** priced by Nucleus's bill: the product, its markup and what a rule assumed; or why it has no price */
  nucleus?: { product: number | null; product_name: string | null; markup: number | null; assumed: string[]; why: string | null; drawers?: NucleusBill['drawers']; cuts?: NucleusBill['cuts'] };
  /** a module priced by Nucleus's bill keeps V2's own costing here: its cost is HomeLane's, its margin shown on it */
  costed?: Configured;
  /** priced on price lists: their multipliers on the base, multiplied (selling rates are the base's; a consumer multiplies) */
  factor?: number;
  /** the most particular list it priced on, and every one (everywhere, its brand's, its city's) */
  list?: string;
  lists?: string[];
}

const PANEL = /^(wall\.|furnishing\.pelmet)/;           // v1: fixed on site by the sq ft, not fitted as a cabinet
const BUILT_IN = /built-in|hob|chimney|dishwasher/i;
const LARGE = /sofa|bed|dining|wardrobe|almirah|sideboard|storage|book ?shel|mattress/i;
const r10 = (x: number) => Math.round(x / 10) * 10;

const ownRow = (key: string, unit: string, value: number, source: string, label: string): RateRow => ({ key, unit, value, city: '*', from: 'item', source, label });

// a recipe's inputs are the card's own rates (their source is the card path), so they are priced by the version's row
// for it and follow a change to it; v1 copied each rate, rounded to the paisa, into the item (kept for parity checks)
const CARD_PATH = /^[a-z_]+\.[a-z0-9_-]+$/;
const UNIT_OF = (metric: string) => (inputsCost('modular', [{ label: '', metric, rate: 1 }], { [metric]: 1 }).lines[0]?.unit ?? metric);
function inputQuantities(code: string, cls: PriceClass, inputs: CostInput[], metrics: Record<string, number>, prefix: string, byCard = false) {
  const c = inputsCost(cls, inputs, metrics);
  const qs: Quantity[] = [], own: RateRow[] = [];
  c.lines.forEach((l, i) => {
    if (byCard && CARD_PATH.test(l.source)) {
      qs.push({ key: l.source, qty: l.rate > 0 ? l.amount / l.rate : l.qty, unit: l.unit, group: 'Input', item: l.label, class: l.class });
      return;
    }
    // keyed by its input's place, not its place among the lines a setting has (a line that is nothing is left out)
    const key = `item.${code}.${prefix}.${l.index ?? i}`;
    qs.push({ key, qty: l.rate > 0 ? l.amount / l.rate : l.qty, unit: l.unit, group: 'Input', item: l.label, class: l.class });
  });
  // every input's own row, whether or not this setting uses it, so a setting that does finds its row in the version
  inputs.forEach((x, i) => {
    if (byCard && CARD_PATH.test(x.source ?? '')) return;
    if (!(x.rate > 0)) return;
    own.push(ownRow(`item.${code}.${prefix}.${i}`, UNIT_OF(x.metric), x.rate, x.source || `${code}'s own cost input`, x.label));
  });
  return { qs, own, gaps: c.gaps };
}

/** The store's prices a version holds (rate keys store.<code>), by version. */
const storeKeys = new WeakMap<PriceVersion, Set<string>>();
const storeOf = (v: PriceVersion) => { let k = storeKeys.get(v); if (!k) { k = new Set(v.rates.filter((r) => r.key.startsWith('store.')).map((r) => r.key)); storeKeys.set(v, k); } return k; };

/** One item at one setting, in a price version. A HomeLane Store item (its code HLS-…) is priced at the store's own
 *  selling price, once a version holds the store's prices: one it doesn't hold has no price (it is not on the store). */
export async function configure(item: ItemRef, s: Settings, ctx: Context, depth = 0): Promise<Configured> {
  // the price lists it is priced on (everywhere, its brand's, its city's): their multipliers multiplied, worked out once
  // for the item (its parts take it)
  const lists = ctx.version?.policy.lists ?? ctx.lists;
  if (depth === 0 && s.factor == null && lists) {
    const st = listsFor(lists, s), f = stackFactor(st, item);
    if (st.length) { const c = await configureAt(item, { ...s, factor: f }, ctx, depth); return { ...c, factor: f, list: st.at(-1)!.id, lists: st.map((x) => x.id) }; }
  }
  return configureAt(item, s, ctx, depth);
}
async function configureAt(item: ItemRef, s: Settings, ctx: Context, depth = 0): Promise<Configured> {
  const own = await configureOwn(item, s, ctx, depth);
  if (!/^HLS-/.test(item.code) || (!ctx.version && !ctx.store)) return own;
  const keys = ctx.version ? storeOf(ctx.version) : ctx.store!;
  if (!keys.size) return own;
  const key = storeKey(item.code);
  if (!keys.has(key)) return { ...own, boq: { ...own.boq, lines: [], by_class: [], price: null, price_exact: 0, window: null, missing: [`not on the HomeLane Store when it was last read (${key})`] }, store: { code: item.code, why: 'not on the HomeLane Store when it was last read' }, missing: 'not on the HomeLane Store when it was last read' };
  // sold by its own unit (a sq ft of paint, a running ft of gypsum, a box of panels, a roll): as many as the setting qty
  // says, one by default, so its price is the store's rate for one (PD, 7 Nov 2026: HDS items priced by measure)
  const unit = (item.version.geometry as { store?: { unit?: string } } | null)?.store?.unit ?? 'piece';
  const qtyDefault = item.version.parameters?.find((p) => p.key === 'qty')?.default_value;
  const qty = Math.max(0, Number(s.params?.qty ?? qtyDefault ?? 1) || 1);
  const qs: Quantity[] = [{ key, qty, unit, group: 'Bought', item: unit === 'piece' ? 'The HomeLane Store\'s price' : `The HomeLane Store's rate per ${unit}`, class: STORE_CLASS }];
  if (!ctx.version) return { ...own, basis: 'store', quantities: qs, store: { code: item.code, why: null } };
  const boq = priceQuantities(qs, ctx.version, { city: s.city, channel: s.channel, brand: s.brand, round: { to: 1 }, factor: s.factor });
  // its cost, for one of its unit too: as many as are priced. Where its own is assumed (not a buying price) and the
  // version holds HomeLane's HDS lines, the store's price for it (Bangalore's, without GST) times its line's cost to MRP
  // (hds.ts; 8 Nov 2026); else its own
  const hds = ctx.version.policy.hds, inputs = (item.version.pricing as { inputs?: { source?: string }[] } | undefined)?.inputs ?? [];
  const line = hds && inputs.length && inputs.every((i) => isAssumedCost(i.source)) ? hdsOf(item.category_code, hds) : null;
  const row = line ? rateOf(ctx.version, key) : undefined;
  if (line && row) {
    const cost = Math.round(hdsCost(row.value / (1 + ctx.version.policy.gst_pct / 100), line) * qty * 100) / 100;
    return { ...own, basis: 'store', quantities: qs, boq: { ...boq, cost }, costed: own, store: { code: item.code, why: null, cost_line: line } };
  }
  return { ...own, basis: 'store', quantities: qs, boq: { ...boq, cost: own.boq.cost * qty }, costed: own, store: { code: item.code, why: null } };
}

async function configureOwn(item: ItemRef, s: Settings, ctx: Context, depth = 0): Promise<Configured> {
  const v0 = item.version;
  const price = (qs: Quantity[], own: RateRow[], made = false): Boq => ctx.version
    ? priceQuantities(qs, ctx.version, { city: s.city, channel: s.channel, brand: s.brand, extra: own, factor: s.factor, ...(made && s.v1Rounding ? { roundLineCost: 1 } : {}) })
    : { lines: [], by_class: [], cost: 0, price: null, price_exact: 0, window: null, missing: [] };
  const none = (cls: PriceClass, basis: Basis, missing: string, gaps: string[] = []): Configured =>
    ({ code: item.code, basis, class: cls, quantities: [], own: [], boq: price([], []), gaps, missing });

  // a preset: each part on its own at the size it is made at here, then summed as v1 sums them
  if (v0.generator_key === PRESET_KEY) {
    const spec = (v0.geometry as { preset?: PresetSpec } | null)?.preset;
    const parts: Configured[] = [];
    let low = 0, target = 0, high = 0, cost = 0, own = 0;
    const gaps: string[] = [];
    for (const c of spec?.components ?? []) {
      const ref = depth < 2 && ctx.resolve ? await ctx.resolve(c.sku_id, c.version_id).catch(() => null) : null;
      const p = ref ? await configure(ref, { ...s, params: c.params ?? {} }, ctx, depth + 1) : null;
      const stated = c.price ?? (ref ? statedPrice(ref.version, c.params ?? {}) : 0);
      if (p) parts.push({ ...p, stated });
      else parts.push({ ...none('modular', 'parts', 'its version is not found'), code: c.code, stated });
      if (!ctx.version) continue;                                   // quantities only: priced later from selling rates
      if (!p || p.boq.price == null || !p.boq.window) {
        if (!(stated > 0)) return { ...none('modular', 'parts', `${c.code} has no cost and no price`), parts };
        gaps.push(`${c.code} at its own price, ₹${Math.round(stated).toLocaleString('en-IN')}: ${p?.missing ?? 'its version is not found'}.`);
        const at = stated * (s.factor ?? 1);                        // on a price list, its own price is the base's
        low += at; target += at; high += at; own += at;
        continue;
      }
      cost += s.v1Rounding ? Math.round(p.boq.cost) : p.boq.cost;   // v1 rounds each part's full cost before adding
      low += p.boq.window.low; target += p.boq.window.target; high += p.boq.window.high;
    }
    if (!spec?.components?.length) return none('modular', 'parts', 'no parts');
    if (!ctx.version) return { code: item.code, basis: 'parts', class: 'modular', parts, own: parts.flatMap((p) => p.own), quantities: parts.flatMap((p) => p.quantities.map((q) => ({ ...q, part: p.code }))), boq: price([], []), gaps: [], missing: null };
    const lines = parts.flatMap((p) => p.boq.lines.map((l) => ({ ...l, part: p.code })));
    return {
      code: item.code, basis: 'parts', class: 'modular', parts, own: parts.flatMap((p) => p.own),
      quantities: parts.flatMap((p) => p.quantities.map((q) => ({ ...q, part: p.code }))),
      boq: { lines, missing: parts.flatMap((p) => p.boq.missing), cost, price_exact: target, price: r10(target), window: { low: r10(low), target: r10(target), high: r10(high) },
        by_class: mergeClasses(parts.flatMap((p) => p.boq.by_class)) },
      gaps: [...gaps, ...parts.flatMap((p) => p.gaps)], missing: null,
    };
  }

  const finishOf = Object.fromEntries(ctx.vocab.shades.map((x) => [x.code, x.finish_code]));
  const v = withBoardDefaults(v0, finishOf);
  // a Nucleus module is drawn as Nucleus's bill cuts it, where the version prices by Nucleus's layer
  const nx = ctx.version?.policy.nucleus ?? ctx.nucleus;
  const ir = buildGeometry(nx && v.generator_key === 'nucleus.module@1' ? nucleusDrawn(v, s, ctx.vocab, nx) : v, s.params ?? {});
  const made = !!ir && hasCutList(ir);
  const cls = priceClassOf({ category_code: item.category_code, generator_key: v.generator_key, made });
  const metrics = ir?.metrics ?? {};
  const pricing = (v.pricing ?? {}) as { inputs?: CostInput[]; buy?: number; bought?: boolean };
  const keep = ctx.geometry ? { ir } : {};

  if (made) {
    const cl = cutList(ir!, cutListContext(ctx.vocab, v.slots, s.picks ?? {}, v.hardware));
    const d = drilling(ir!);
    const costing = costSku(ir!, cl, d, ctx.card, { mount: v.mount, install: PANEL.test(v.generator_key ?? '') ? 'panel' : 'unit', skirting: ctx.version?.policy.rule_params?.['run.skirting_apart'] === 1 ? 'run' : 'module' });
    const qs: Quantity[] = costing.lines.map((l) => ({ key: l.rate_key, qty: l.qty_exact ?? l.qty, unit: l.unit, group: l.group, item: l.item, class: l.class ?? cls }));
    // a cove's LED light, supplied and fixed, is a service (v1 adds it beside the woodwork)
    if (metrics.led_rolls > 0 && ctx.card.site?.led_strip_roll) qs.push({ key: 'site.led_strip_roll', qty: metrics.led_rolls, unit: 'roll', group: 'Service', item: ctx.card.site.led_strip_roll.label, class: 'services', unrounded_in_v1: true });
    const own: Configured = { code: item.code, basis: 'made', class: cls, quantities: qs, own: [], boq: price(qs, [], true), gaps: costing.gaps, missing: null,
      ...keep, ...(ctx.geometry ? { cutList: cl, drilling: d } : {}) };
    return nx && v.generator_key === 'nucleus.module@1' ? byNucleus(own, v, s, ctx, nx) : own;
  }

  const builtIn = v.mount === 'hosted' || BUILT_IN.test(`${item.category_code} ${item.name}`);
  const bought = (buy: number | undefined): Configured => {
    if (!(Number(buy) > 0)) return none(cls, 'bought', 'no buying price: its margin cannot be checked until procurement gives one (Pricing.buy, ex GST)');
    const key = `item.${item.code}.buy`;
    const dk = cls === 'appliances' ? (builtIn ? 'install_builtin' : 'deliver_appliance') : LARGE.test(`${item.category_code} ${item.name}`) ? 'deliver_large' : 'deliver_small';
    const qs: Quantity[] = [{ key, qty: 1, unit: 'piece', group: 'Bought', item: 'Buying price', class: cls }];
    if (ctx.card.bought?.[dk]) qs.push({ key: `bought.${dk}`, qty: 1, unit: 'piece', group: 'Delivery', item: ctx.card.bought[dk].label, class: cls });
    const own = [ownRow(key, 'piece', Number(buy), 'its buying price', 'Buying price')];
    return { code: item.code, basis: 'bought', class: cls, quantities: qs, own, boq: price(qs, own), gaps: [], missing: null, ...keep };
  };
  if (Number(pricing.buy) > 0) return bought(pricing.buy);
  if (pricing.inputs?.length) {
    const x = inputQuantities(item.code, cls, pricing.inputs, metrics, 'input');
    return { code: item.code, basis: 'inputs', class: cls, quantities: x.qs, own: x.own, boq: price(x.qs, x.own), gaps: x.gaps, missing: x.qs.length ? null : 'nothing to cost it from', ...keep };
  }
  if (pricing.bought || cls === 'furniture' || cls === 'appliances') return bought(pricing.buy);
  const d = defaultInputs(ctx.card, { category_code: item.category_code, generator_key: v.generator_key, name: item.name, params: Object.fromEntries(v.parameters.map((p) => [p.key, p.default_value])) });
  if (!d.inputs.length) return none(cls, 'recipe', d.gaps[0] ?? 'it states no cost inputs, and the rate card has no recipe for what it is', d.gaps);
  const x = inputQuantities(item.code, cls, d.inputs, metrics, 'recipe', !s.v1Rounding);
  return { code: item.code, basis: 'recipe', class: cls, quantities: x.qs, own: x.own, boq: price(x.qs, x.own), gaps: [...d.gaps, ...x.gaps], missing: x.qs.length ? null : 'nothing to cost it from', ...keep };
}

/** A library module priced by Nucleus's bill in the version's Nucleus layer (N9; PD, 6 Nov 2026: price is Nucleus's
 *  selling price, and it wins over the margin floor), its cost V2's own; or V2's own price, saying why not. The bill,
 *  the model and V2's cost are all at one size: the size asked, held to its range (asAsked, 8 Nov 2026). */
function byNucleus(own: Configured, v: VersionFull, s: Settings, ctx: Context, nx: NucleusPricing): Configured {
  const mod = (v.geometry as { module?: NucleusModuleIn & { flags?: { gola?: boolean }; product?: number | null } } | null)?.module;
  // nothing falls back to V2's own price: a setting the dump can't price has no price (PD, 6 Nov 2026: "only use that")
  const not = (why: string, product: number | null = null): Configured => ({
    ...own, basis: 'nucleus', costed: own, missing: `no Nucleus price: ${why}`,
    boq: { ...own.boq, lines: [], by_class: [], price: null, price_exact: 0, window: null, missing: [`no Nucleus price: ${why}`] },
    nucleus: { product, product_name: product == null ? null : nx.products[product]?.name ?? null, markup: null, assumed: [], why },
  });
  if (!mod?.panels?.length) return not("it has no Nucleus construction rows yet");
  const { it, size } = nucleusSetting(v, s)!;
  const r = nucleusChoice(it, s.product, nx, ctx.vocab);
  if (!r.choice) return not(r.why!, s.product ?? mod.product ?? null);
  const b = nucleusBill({ ...mod, gola: !!mod.flags?.gola, own_top_board: ownTopOf(mod as never)?.top === 'board', own_top_vanity: ownTopOf(mod as never)?.top === 'vanity' }, size, s.drawer != null ? { ...r.choice, drawer: s.drawer } : r.choice, nx);
  const info = { product: r.choice.product, product_name: nx.products[r.choice.product]?.name ?? null, assumed: [...r.assumed, ...b.assumed], why: null, drawers: b.drawers, cuts: b.cuts };
  // quantities only: Nucleus's bill's, to be priced from selling rates (each line's class carries its markup there)
  if (!ctx.version) return b.missing.length ? { ...not(`Nucleus's bill misses ${b.missing.slice(0, 3).join('; ')}`, r.choice.product), quantities: [] }
    : { ...own, basis: 'nucleus', quantities: b.quantities, costed: own, gaps: [...own.gaps, ...info.assumed], nucleus: { ...info, markup: null } };
  const boq = priceQuantities(b.quantities, ctx.version!, { city: s.city, channel: s.channel, brand: s.brand, round: { parts: nx.round_parts, to: nx.round_to }, factor: s.factor });
  const missing = [...b.missing, ...boq.missing];
  if (missing.length || boq.price == null) return not(`Nucleus's bill misses ${missing.slice(0, 3).join('; ')}${missing.length > 3 ? ` and ${missing.length - 3} more` : ''}`, r.choice.product);
  return {
    ...own, basis: 'nucleus', quantities: b.quantities, boq: { ...boq, cost: own.boq.cost }, costed: own,
    gaps: [...own.gaps, ...r.assumed, ...b.assumed],
    nucleus: { product: r.choice.product, product_name: nx.products[r.choice.product]?.name ?? null, markup: b.markup, assumed: [...r.assumed, ...b.assumed], why: null, drawers: b.drawers, cuts: b.cuts },
  };
}

/** A library module's setting as Nucleus's rules read it (its shades and boards, hinge, runner make, handle, plinth) and
 *  its size, the item's own defaults where the setting names none; null for an item that is not a Nucleus module. The
 *  configurator asks the same rules why an option has no price. */
export function nucleusSetting(v: VersionFull, s: Settings = {}) {
  const mod = (v.geometry as { module?: NucleusModuleIn & { flags?: { gola?: boolean }; product?: number | null } } | null)?.module;
  if (!mod || v.generator_key !== 'nucleus.module@1') return null;
  // its sizes held to their ranges as its model is (settingAt): one outside is priced at the range's edge, never past it;
  // a choice is read as given, so a handle Nucleus has no price for still has none
  const p = { ...Object.fromEntries(v.parameters.map((x) => [x.key, x.default_value])), ...(s.params ?? {}),
    ...resolveParams(v.parameters.filter((x) => x.type === 'number'), s.params ?? {}, { steps: false }) } as Record<string, unknown>;
  const slot = (k: string) => { const x = v.slots.find((y) => y.slot_key === k); return x ? { shade: s.picks?.[k] ?? x.default_shade_code ?? null, board: x.substrate_code ?? null } : null; };
  const h = v.hardware.find((x) => x.component === 'hinge' && x.part_no), runner = v.hardware.find((x) => /runner|drawer/i.test(x.component));
  const num = (k: string, f: number) => (Number.isFinite(Number(p[k])) && p[k] !== null && p[k] !== '' ? Number(p[k]) : f);
  return {
    module: mod,
    it: {
      module: { id: mod.id, gola: !!mod.flags?.gola, product: mod.product ?? null },
      shutter: slot('shutter'), carcass: slot('carcass'), hinge: h ? { make: h.hardware_code, part_no: h.part_no! } : null, runner: runner ? { make: runner.hardware_code } : null,
      handle: String(p.handle ?? 'bar'), base_mm: num('base_mm', 100),
    },
    size: { W: num('width_mm', 600), H: num('height_mm', 720), D: num('depth_mm', 560), T: num('board_mm', 18), F: num('base_mm', 100), S: num('base_gap_mm', 0) },
  };
}

/** A Nucleus module drawn as its bill cuts it (PD, 7 Nov 2026: "draw at Nucleus thicknesses"): each of its rows and
 *  each section's internal set at the thickness of the board Nucleus cuts it from at this setting, and its fronts at
 *  their core's. As it is where Nucleus's rules can't price the setting (nothing to cut it by). Only the drawing: the
 *  bill is always made from the module's own rows. */
export function nucleusDrawn(v: VersionFull, s: Settings, vocab: Vocab, nx: NucleusPricing): VersionFull {
  const ns = nucleusSetting(v, s);
  if (!ns?.module.panels?.length) return v;
  const r = nucleusChoice(ns.it, s.product, nx, vocab);
  if (!r.choice) return v;
  const mod = ns.module as NucleusModuleIn & { front_mm?: number };
  const b = nucleusBill({ ...mod, gola: !!(mod as { flags?: { gola?: boolean } }).flags?.gola }, ns.size, s.drawer != null ? { ...r.choice, drawer: s.drawer } : r.choice, nx);
  const thk = new Map(b.cuts.filter((c) => c.thickness != null && c.group !== 'front').map((c) => [c.part, c.thickness!]));
  const at = <T extends { name: string; thickness: number }>(row: T, name = row.name): T => (thk.has(name) && thk.get(name) !== row.thickness ? { ...row, thickness: thk.get(name)! } : row);
  const front = r.choice.front?.thk;
  const drawn = {
    ...mod,
    panels: mod.panels.map((x) => at(x)),
    ...(mod.internals ? { internals: mod.internals.map((ins) => ({ ...ins, rows: ins.rows.map((x) => at(x, `${ins.section} internals (${ins.name}): ${x.name}`)) })) } : {}),
    ...(front && front > 0 ? { front_mm: front } : {}),
  };
  return { ...v, geometry: { ...(v.geometry as object), module: drawn } } as VersionFull;
}

/** v1's statedPrice: a version's own price at a setting (a preset part with no cost is taken at it). */
export function statedPrice(v: VersionFull, params: Record<string, ParamValue> = {}): number {
  try { return computePrice(v.pricing_model, v.pricing ?? {}, buildGeometry(v, params)?.metrics ?? {}).total; } catch { return 0; }
}

function mergeClasses(xs: Boq['by_class']): Boq['by_class'] {
  const m = new Map<string, Boq['by_class'][number]>();
  for (const x of xs) { const c = m.get(x.class) ?? { class: x.class, cost: 0, markup: x.markup, price: 0 }; c.cost += x.cost; c.price += x.price; m.set(x.class, c); }
  return [...m.values()];
}

/** A configured item's list price from selling rates alone: what a consumer with no costs quotes. A preset sums its
 *  parts as v1 does, each rounded first, a part with no cost at its own price. */
export function priceBySellingFor(c: Configured, sell: SellingRates): number | null {
  const f = c.factor ?? 1;
  if (c.basis !== 'parts') return priceBySelling(c.quantities, sell, f).price;
  let total = 0;
  for (const p of c.parts ?? []) {
    const own = p.quantities.length && !p.missing ? priceBySelling(p.quantities, sell, f) : null;
    if (own && own.price != null && !own.missing.length) total += r10(own.price_exact);
    else if ((p.stated ?? 0) > 0) total += p.stated! * f;
    else return null;
  }
  return (c.parts ?? []).length ? r10(total) : null;
}
