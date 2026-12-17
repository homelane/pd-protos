// Cities and brands (PD, 9 Nov 2026: "a different sheet to manage the price versions of the different cities we run the
// business in, separately for Homelane and separately for DesignCafe ... Even if it's the same SKU, if I select DesignCafe
// from my dropdown somewhere, it should show me the price version for DesignCafe"; and "go inside specific categories and
// modify price universally as a percentage for that category ... all you have to tell teams to do is maintain a standard
// Bangalore price"). One price is the standard: the version's own, Bangalore's, the one teams keep. Every other price is
// the standard times a multiplier at each of four levels, which multiply (lists.ts): every brand everywhere, one brand in
// every city, every brand in one city, one brand in one city; each for everything, by room or category, by SKU, from a
// day. Here: every brand, every city, the list at each level in Latest and in New, and Nucleus's own factors for its 32
// other cities (N7, worked out on 6 Nov, not live) to bring in as lists for a brand; and any items priced by the engine
// for a brand in a city. A list changes only in New, is checked for every price it moves and published, as any cost is.
import fs from 'node:fs';
import path from 'node:path';
import { configure, listsFor, stackFactor, type PriceList, type PriceVersion } from '@v2/engine';
import type { VersionFull } from '@v2/geometry';
import { catalogue, type Store, type StoredItem } from '@v2/store';

const ROOT = path.resolve(import.meta.dirname, '../../..');
const STAGES = process.env.V2_NUCLEUS_STAGES ?? path.join(ROOT, '.data/nucleus');
export const BRAND_NAMES: Record<string, string> = { homelane: 'HomeLane', designcafe: 'DesignCafe' };
/** the standard: the version's own prices are Bengaluru's (Nucleus's own reference city), HomeLane's the default brand.
 *  Bengaluru has no city list: it is the standard, moved only by the levels for every city. */
export const BASE = { brand: 'homelane', city: 'Bengaluru' };
export const slug = (x: string) => x.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
/** a level's list id: 'all-everywhere', 'designcafe-everywhere', 'all-hyderabad', 'designcafe-hyderabad' */
export const listId = (brand: string | undefined, city: string | undefined) => `${brand ?? 'all'}-${city ? slug(city) : 'everywhere'}`;

export interface NucleusCity { id: number; name: string; rows: number; factor: number | null; follows: number; exceptions: { module: number; product: number; markup: number; factor_of: number }[]; not_sold: number }
/** Nucleus's other cities against Bengaluru, from the newest staged dump (nucleus/scripts/cities.ts): read only. */
export function nucleusCities(): { stage: string | null; cities: NucleusCity[] } {
  if (!fs.existsSync(STAGES)) return { stage: null, cities: [] };
  const stage = fs.readdirSync(STAGES).filter((d) => fs.existsSync(path.join(STAGES, d, 'city-factors.json'))).sort().at(-1);
  if (!stage) return { stage: null, cities: [] };
  return { stage, cities: (JSON.parse(fs.readFileSync(path.join(STAGES, stage, 'city-factors.json'), 'utf8')) as { cities: NucleusCity[] }).cities };
}

/** The lists Nucleus's markups give a brand's cities: each city's one factor for everything, and each module whose markup
 *  there is further than 1% off it as that module's own multiplier (for the product it is placed as by default). A city's
 *  "not sold there" can't be a multiplier: counted, not brought in. */
export function nucleusLists(brand: string, live: StoredItem[], only?: string[]): { lists: Record<string, PriceList>; exceptions: number; unmatched: number; not_sold: number; stage: string | null } {
  const { stage, cities } = nucleusCities();
  const byModule = new Map<number, { code: string; product: number | null }[]>();
  for (const it of live) {
    const m = (it.version.geometry as { module?: { id?: number; product?: number | null } } | null)?.module;
    if (it.version.generator_key !== 'nucleus.module@1' || m?.id == null) continue;
    byModule.set(Number(m.id), [...(byModule.get(Number(m.id)) ?? []), { code: it.code, product: m.product ?? null }]);
  }
  const lists: Record<string, PriceList> = {};
  let exceptions = 0, unmatched = 0, not_sold = 0;
  for (const c of cities) {
    if (only?.length && !only.includes(c.name)) continue;
    if (c.factor == null) continue;
    const items: Record<string, number> = {};
    for (const e of c.exceptions) {
      const hits = (byModule.get(e.module) ?? []).filter((h) => h.product == null || h.product === e.product);
      if (!hits.length) { unmatched++; continue; }
      for (const h of hits) { items[h.code] = Math.round(e.factor_of * 1000) / 1000; exceptions++; }
    }
    not_sold += c.not_sold;
    lists[listId(brand, c.name)] = {
      name: `${BRAND_NAMES[brand] ?? brand}, ${c.name}`, city: c.name, brand, all: c.factor, ...(Object.keys(items).length ? { items } : {}),
      decided: `from Nucleus's markups (${stage}, N7): ${c.follows} of ${c.rows} follow ${c.factor}; ${Object.keys(items).length} modules their own`,
    };
  }
  return { lists, exceptions, unmatched, not_sold, stage };
}

type Listed = PriceList & { id: string; state: 'live' | 'new' | 'changed' | 'removed' };
/** Every brand and city, the list each has in Latest and in New, and Nucleus's cities. */
export function pricebookOf(latest: PriceVersion, nv: PriceVersion | null) {
  const a = latest.policy.lists ?? {}, b = nv ? nv.policy.lists ?? {} : null;
  const ids = [...new Set([...Object.keys(a), ...Object.keys(b ?? {})])].sort();
  const lists: Listed[] = ids.map((id) => {
    const was = a[id], now = b ? b[id] : was;
    const state: Listed['state'] = !b ? 'live' : !was ? 'new' : !now ? 'removed' : JSON.stringify(was) === JSON.stringify(now) ? 'live' : 'changed';
    return { id, ...(now ?? was)!, state };
  });
  // HomeLane and DesignCafe always; a brand with no layer yet can't be priced until one is set (the engine refuses)
  const brandKeys = [...new Set([...Object.keys(BRAND_NAMES), ...Object.keys(latest.policy.brands ?? {}), ...Object.keys(nv?.policy.brands ?? {})])];
  const brands = brandKeys.map((key) => ({ key, name: BRAND_NAMES[key] ?? key, factor: latest.policy.brands?.[key] ?? null, factor_new: nv ? nv.policy.brands?.[key] ?? null : null }));
  const nx = nucleusCities();
  const cities = [...new Set([BASE.city, ...nx.cities.map((c) => c.name), ...lists.map((l) => l.city).filter((x): x is string => !!x)])];
  return {
    base: BASE, latest: latest.id, new: nv?.id ?? null, brands, cities, lists,
    // what is live, for the screens to show a brand's prices in a city: Latest's lists, its rounding and GST
    live_lists: latest.policy.lists ?? {}, round_to: latest.policy.round_to || 1, gst_pct: latest.policy.gst_pct,
    nucleus: { stage: nx.stage, cities: nx.cities.map((c) => ({ name: c.name, factor: c.factor, follows: c.follows, rows: c.rows, exceptions: c.exceptions.length, not_sold: c.not_sold })) },
  };
}

/** Items priced by the engine for a brand in a city at their own setting, on a version: each one's standard price (no
 *  list), its price there, the lists it priced on and their multiplier with the brand's layer; what it costs us and its
 *  margin only for a role that sees costs. At most 400. */
export async function pricesAt(store: Store, v: PriceVersion, skus: string[], at: { brand?: string; city?: string }, costs: boolean) {
  const { live } = await store.liveItems();
  const by = new Map(live.map((it) => [it.sku_id, it]));
  const cat = await catalogue(store), ctx = cat.ctx(v);
  const city = at.city && at.city !== BASE.city ? at.city : undefined;
  const stack = listsFor(v.policy.lists, { city, brand: at.brand });
  const layer = at.brand ? v.policy.brands?.[at.brand] ?? 1 : 1, net = (p: number) => p / (1 + v.policy.gst_pct / 100);
  const out: Record<string, { standard: number | null; price: number | null; factor: number; lists: string[]; cost?: number | null; margin_pct?: number | null }> = {};
  for (const sku of skus.slice(0, 400)) {
    const it = by.get(sku);
    if (!it) continue;
    const ref = { code: it.code, category_code: it.category_code }, ids = stack.filter((x) => stackFactor([x], ref) !== 1).map((x) => x.id);
    try {
      const std = await configure(it, { factor: 1 }, ctx);
      const c = await configure(it, { ...(city ? { city } : {}), ...(at.brand ? { brand: at.brand } : {}) }, ctx);
      const price = c.boq.price, cost = c.boq.cost;
      out[sku] = { standard: std.boq.price, price, factor: layer * stackFactor(stack, ref), lists: ids,
        ...(costs ? { cost: cost ?? null, margin_pct: price && cost != null ? Math.round(((net(price) - cost) / net(price)) * 1000) / 10 : null } : {}) };
    } catch { out[sku] = { standard: null, price: null, factor: 1, lists: ids }; }
  }
  return { version: v.id, brand: at.brand ?? BASE.brand, city: at.city ?? BASE.city, lists: stack.map((x) => ({ id: x.id, level: x.level })), prices: out };
}
export type { VersionFull };
