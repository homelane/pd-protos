// The item check (docs/v2-architecture.md, "Item publish", step 2): one item version, checked on its own against
// Latest, so it can join Latest without a catalogue-wide release. It builds the item at every setting it is offered
// (each number at its least and most, each option, its sizes together at their least and most: the build check's
// settings), in each finish its slots offer and in every city, channel and brand Latest prices in; runs the rulebook;
// and prices each setting from costs and again from selling rates alone. It fails on a build fault, a must-have rule
// broken, a setting with no price or a rate missing, or a selling price that differs from the cost price.
import { configure, nucleusShape, priceBySellingFor, sellingRates, withoutCosts, type Configured } from '@v2/engine';
import { buildIssues, PRESET_KEY, settingsToTry, getGenerator, type ParamValue, type ValidationIssue } from '@v2/geometry';
import { catalogue, ownOf, usesOf } from './check.ts';
import { offerLive, withOffers } from './offers.ts';
import { rulesOn } from './rules.ts';
import type { Store, StoredItem } from './store.ts';

export interface ItemSetting { label: string; params: Record<string, ParamValue>; picks?: Record<string, string> }
export interface ItemCheckResult {
  code: string; sku_id: string; version_id: string; against: string; at: string; ok: boolean; ms: number;
  settings: number; finishes: number; cities: string[]; priced: number;
  build: ValidationIssue[];
  rules: { level: string; code: string; message: string }[];
  unpriced: { setting: string; city: string; missing: string }[];
  selling_differs: { setting: string; city: string; brand: string; cost_price: number | null; selling_price: number | null }[];
  /** the price at each setting, in all-India (or the first city) for the first brand */
  prices: { setting: string; price: number | null }[];
  stops: string[];
  /** a version that fails, against its live version's check: what it finds that the live one does not. None, and the
   *  change makes the item no worse, so it may go live (PD, 6 Nov 2026) */
  no_worse?: { ok: boolean; new: string[]; live_stops: string[] };
}

/** Each problem a check finds, named so the same problem matches across versions: a rule or build fault by its code,
 *  a setting with no price by the rate it misses, a selling price off by where, a twin. Sizes in a setting's label
 *  are left out, so a range edit does not make an old problem look new. */
const problems = (r: ItemCheckResult) => {
  const norm = (s: string) => s.replace(/-?\d+(\.\d+)?( mm)?/g, '#');
  return new Set([
    ...r.rules.filter((x) => x.level === 'error').map((x) => `rule ${x.code}`),
    ...r.build.filter((x) => x.level === 'error').map((x) => `build fault ${x.code}`),
    ...r.unpriced.map((x) => `no price at ${norm(x.setting)} (${x.missing})`),
    ...r.selling_differs.map((x) => `selling price off at ${norm(x.setting)}, ${x.city}${x.brand ? `, ${x.brand}` : ''}`),
    ...r.stops.filter((s) => s.startsWith('policy.one-product')).map(() => 'a twin is live'),
  ]);
};

/** A failing version against its live version's check, on the Latest of now: the problems only it has. */
export async function againstLive(store: Store, res: ItemCheckResult, live: StoredItem | null | undefined) {
  if (res.ok || !live || live.version_id === res.version_id) return res;
  const was = await checkItem(store, live), had = problems(was);
  const fresh = [...problems(res)].filter((p) => !had.has(p));
  return { ...res, no_worse: { ok: !fresh.length, new: fresh, live_stops: was.stops } };
}
/** May this check put its version live: it passes, or it is no worse than the live version. */
export const goesLive = (r: ItemCheckResult | null | undefined) => !!r && (r.ok || !!r.no_worse?.ok);

/** The settings an item is checked at: its own, then the build check's, then each finish its slots offer at its own size. */
export function itemSettings(it: StoredItem, vocab: { shades: { code: string; finish_code: string }[] }): ItemSetting[] {
  const v = it.version;
  const defs = v.parameters.length ? v.parameters : getGenerator(v.generator_key ?? '')?.params ?? [];
  const out: ItemSetting[] = [{ label: 'its own settings', params: {} }, ...settingsToTry(defs).map((s) => ({ label: s.label, params: s.o }))];
  const shadeOf = new Map<string, string>();
  for (const sh of vocab.shades) if (!shadeOf.has(sh.finish_code)) shadeOf.set(sh.finish_code, sh.code);
  let finishes = 0;
  for (const slot of v.slots ?? []) {
    const seen = new Set<string>();
    for (const o of slot.options ?? []) {
      if (seen.has(o.finish_code)) continue;
      seen.add(o.finish_code);
      const shade = o.shade_code ?? shadeOf.get(o.finish_code);
      if (!shade || shade === slot.default_shade_code) continue;
      out.push({ label: `${slot.label || slot.slot_key} in ${o.finish_code}`, params: {}, picks: { [slot.slot_key]: shade } });
      finishes++;
    }
  }
  return out;
}

export async function checkItem(store: Store, it: StoredItem): Promise<ItemCheckResult> {
  const t0 = performance.now();
  const latest = await store.latestId();
  if (!latest) throw new Error('no Latest to check against');
  const v = await store.version(latest);
  const cat = await catalogue(store, { live: [it] });
  const vocab = await store.vocab();
  // the item as Latest's finish rules leave it: each finish they offer it is checked too
  if (v.policy.offers) it = withOffers(it, v.policy.offers, await offerLive(store));
  const cities = v.cities ?? ['*'], brands = Object.keys(v.policy.brands ?? {}).length ? Object.keys(v.policy.brands!) : [''];
  const res: ItemCheckResult = {
    code: it.code, sku_id: it.sku_id, version_id: it.version_id, against: latest, at: store.now(), ok: false, ms: 0,
    settings: 0, finishes: 0, cities, priced: 0, build: [], rules: [], unpriced: [], selling_differs: [], prices: [], stops: [],
  };

  // the build check and the rulebook, as v1's system check runs them, graded by Latest's tiers
  if (it.version.generator_key !== PRESET_KEY) res.build = buildIssues(it.version);
  res.rules = rulesOn(it, {}, v.policy.rule_params).issues(v.policy.rules ?? {});

  // every setting, finish, city and brand: priced from costs, and again from selling rates with no cost in hand
  const settings = itemSettings(it, vocab);
  res.settings = settings.length; res.finishes = settings.filter((s) => s.picks).length;
  const bareCtx = { ...cat.ctx(), nucleus: nucleusShape(v.policy.nucleus), store: new Set(v.rates.filter((r) => r.key.startsWith('store.')).map((r) => r.key)), resolve: async (s: string, vid: string) => { const x = cat.items.get(`${s}|${vid}`); return x ? { ...x, version: withoutCosts(x.version) } : null; } };
  for (const st of settings) {
    const qOnly = await configure({ ...it, version: withoutCosts(it.version) }, { params: st.params, picks: st.picks }, bareCtx);
    for (const city of cities) for (const brand of brands) {
      const s = { params: st.params, picks: st.picks, city, ...(brand ? { brand } : {}) };
      const c: Configured = await configure(it, s, cat.ctx(v));
      if (city === cities[0] && brand === brands[0]) res.prices.push({ setting: st.label, price: c.boq.price });
      if (c.boq.price == null || c.boq.missing.length) { res.unpriced.push({ setting: st.label, city, missing: c.boq.missing.join(', ') || c.missing || 'no price' }); continue; }
      res.priced++;
      const sell = sellingRates(v, [...usesOf(c).values()], { city, ...(brand ? { brand } : {}), extra: ownOf(c) });
      const p = priceBySellingFor(qOnly, sell);
      if (p !== c.boq.price) res.selling_differs.push({ setting: st.label, city, brand, cost_price: c.boq.price, selling_price: p });
    }
  }

  // the catalogue's half of one code per family: no other live SKU carries this code
  const twin = cat.live.find((x) => x.code === it.code && x.sku_id !== it.sku_id);
  if (twin) res.stops.push(`policy.one-product: ${twin.code} is already live as another SKU (${twin.sku_id}): change that one, or close it first.`);
  if (res.build.some((x) => x.level === 'error')) res.stops.push(...res.build.filter((x) => x.level === 'error').map((x) => x.message));
  for (const r of res.rules.filter((x) => x.level === 'error')) res.stops.push(`${r.code}: ${r.message}`);
  if (res.unpriced.length) res.stops.push(`${res.unpriced.length} settings have no price or a rate missing (the first: ${res.unpriced[0].setting}, ${res.unpriced[0].missing})`);
  if (res.selling_differs.length) res.stops.push(`${res.selling_differs.length} selling prices differ from the cost price`);
  res.ok = res.stops.length === 0;
  res.ms = Math.round(performance.now() - t0);
  return res;
}
