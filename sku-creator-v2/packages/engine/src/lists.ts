// Price lists (PD, 7 Nov 2026: "add the different other price versions as a configuration so that, based on one price,
// we can configure all the other prices as a variation or a multiplier of it"; v1 had them as city and date lists with
// surcharges). One price is the base: the version's own, Bangalore's, the one price teams keep (PD, 9 Nov 2026: "all you
// have to tell teams to do is maintain a standard Bangalore price"). Every other price is the base times a multiplier at
// each of four levels, and the levels multiply (9 Nov 2026: "go inside specific categories and modify price universally
// as a percentage for that category"): every brand everywhere, one brand in every city, every brand in one city, and one
// brand in one city. A list is one level's: for neither a city nor a brand, a brand, a city, or both. Its multiplier for
// an item is the item's own SKU's, else its category's (or its room's: 'decor' reaches every decor category, the
// narrowest winning), else the list's for everything. At each level the latest list in force on the day is the one.
// Lists are rows of the price version's 'list' layer: changed in New, checked and published as a cost is.

export interface PriceList {
  name: string;
  /** the city it prices ('Hyderabad'); none: every city */
  city?: string;
  /** the brand it prices ('designcafe'); none: every brand */
  brand?: string;
  /** in force from this day (YYYY-MM-DD); none: always */
  from?: string;
  /** the multiplier on the base for everything it doesn't name more narrowly (1: the base) */
  all?: number;
  /** a category ('decor.wallpapers') or a room ('decor') and its multiplier */
  categories?: Record<string, number>;
  /** one SKU's code and its multiplier */
  items?: Record<string, number>;
  /** who set it, and when */
  decided?: string;
}
export type PriceLists = Record<string, PriceList>;

const today = () => new Date().toISOString().slice(0, 10);

export type ListLevel = 'everywhere' | 'brand' | 'city' | 'brand-city';
const LEVELS: ListLevel[] = ['everywhere', 'brand', 'city', 'brand-city'];
/** a list's level: every brand everywhere, one brand in every city, every brand in one city, one brand in one city */
export const levelOf = (l: PriceList): ListLevel => LEVELS[(l.city ? 2 : 0) + (l.brand ? 1 : 0)];
export type ListAt = { id: string; list: PriceList; level: ListLevel };

/** The lists a setting prices on, broadest first, one per level (every brand everywhere, its brand in every city, every
 *  brand in its city, its brand in its city), at each the latest in force on its day. A list named prices alone. */
export function listsFor(lists: PriceLists | undefined, o: { list?: string; city?: string; brand?: string; on?: string } = {}): ListAt[] {
  if (!lists) return [];
  if (o.list) { const l = lists[o.list]; if (!l) throw new Error(`no price list ${o.list}`); return [{ id: o.list, list: l, level: levelOf(l) }]; }
  const on = o.on ?? today();
  const best = new Map<ListLevel, { id: string; list: PriceList }>();
  for (const [id, l] of Object.entries(lists)) {
    if (l.city && l.city !== o.city) continue;
    if (l.brand && l.brand !== o.brand) continue;
    if (l.from && l.from > on) continue;
    const level = levelOf(l), was = best.get(level);
    if (!was || (l.from ?? '') > (was.list.from ?? '')) best.set(level, { id, list: l });
  }
  return LEVELS.filter((k) => best.has(k)).map((level) => ({ ...best.get(level)!, level }));
}

/** The most particular list a setting prices on (its city's, else its brand's, else everywhere's), or none: the base. */
export function listFor(lists: PriceLists | undefined, o: { list?: string; city?: string; brand?: string; on?: string } = {}): { id: string; list: PriceList } | null {
  const st = listsFor(lists, o).at(-1);
  return st ? { id: st.id, list: st.list } : null;
}

/** An item's multiplier on the lists it prices on: each level's, multiplied. */
export function stackFactor(stack: ListAt[], item: { code: string; category_code?: string | null }): number {
  let f = 1;
  for (const x of stack) f *= listFactor(x.list, item);
  return f;
}

/** An item's multiplier on a list: its own, else its category's (the longest that reaches it), else the list's for
 *  everything, else 1. */
export function listFactor(list: PriceList | null | undefined, item: { code: string; category_code?: string | null }): number {
  if (!list) return 1;
  const own = list.items?.[item.code];
  if (own != null) return own;
  const c = item.category_code ?? '';
  let best: string | null = null;
  for (const k of Object.keys(list.categories ?? {})) if ((c === k || c.startsWith(`${k}.`)) && (!best || k.length > best.length)) best = k;
  return best ? list.categories![best] : list.all ?? 1;
}

/** What is wrong with a list as written: a multiplier that is not a positive number, a day that is not a day. */
export function listProblems(id: string, l: PriceList): string[] {
  const out: string[] = [];
  if (!/^[a-z0-9][a-z0-9-]{0,59}$/.test(id)) out.push(`a list's id is lower case letters, digits and dashes: ${id}`);
  if (!l.name?.trim()) out.push(`${id}: give it a name`);
  if (l.from && !/^\d{4}-\d{2}-\d{2}$/.test(l.from)) out.push(`${id}: from is a day, YYYY-MM-DD`);
  const m = (k: string, x: unknown) => { if (!(typeof x === 'number' && x > 0 && x < 10)) out.push(`${id}: ${k} is a multiplier above 0 (1.05 is 5% over the base)`); };
  if (l.all != null) m('all', l.all);
  for (const [k, x] of Object.entries(l.categories ?? {})) m(k, x);
  for (const [k, x] of Object.entries(l.items ?? {})) m(k, x);
  return out;
}
