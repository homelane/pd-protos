// Locks: a saved design keeps the prices it was quoted at (PD, 22 Oct 2026; SpaceCraft's kept prices). Each line records
// the price version and the snapshot it was priced on. A requote keeps every line that has not changed and prices only
// changed or added lines on Latest; a release never reprices a saved line. Old snapshots stay readable, so a saved line
// priced again on its own snapshot comes to what it saved. All of it runs on snapshots: no cost is needed.
import type { ParamValue, RateCard } from '@v2/geometry';
import { configure, priceBySellingFor, type ItemRef, type Vocab } from './configure.ts';
import type { SellingRates } from './types.ts';
import type { PriceLists } from './lists.ts';

/** What a consumer is sent when a price version is published: no cost and no margin. */
export interface Snapshot {
  /** its content's hash ('sha256:...') */
  id: string;
  version: string;
  engine: string;
  /** the card's shape, every value 1: which lines a made unit has */
  card: RateCard;
  vocab: Vocab;
  gst_pct: number;
  /** each class's discount band (what every client gets, the deepest a budget fit goes) */
  discounts: Record<string, { min: number; max: number } | null>;
  /** the order's terms: the offer and the design fee */
  order: Record<string, unknown>;
  /** every item version a live item reaches, without its costs, by 'sku_id|version_id' */
  items: Record<string, ItemRef>;
  /** by 'city|channel|brand' */
  selling: Record<string, SellingRates>;
  /** the price lists, when the version has any: a line on a list multiplies its base price by the list's multiplier */
  lists?: PriceLists;
}

/** What is placed: an item version at a setting, in a city, channel and brand. */
export interface LineSpec {
  id: string;
  sku_id: string;
  item_version: string;
  params?: Record<string, ParamValue>;
  /** the shade chosen for each material slot, when not its default */
  picks?: Record<string, string>;
  city?: string; channel?: string; brand?: string;
  /** the price list it is on (none: the one in force for its city and brand on its day) and that day */
  list?: string; on?: string;
}
/** A saved line: what it was quoted at, and on what. */
export interface QuoteLine extends LineSpec {
  code: string;
  price: number | null;
  priced: { version: string; snapshot: string };
}

const sellKeyOf = (l: LineSpec) => `${l.city ?? '*'}|${l.channel ?? 'customer'}|${l.brand ?? 'homelane'}`;
const stable = (x: Record<string, unknown> = {}) => JSON.stringify(Object.keys(x).sort().map((k) => [k, x[k]]));
const sameSpec = (a: LineSpec, b: LineSpec) =>
  a.sku_id === b.sku_id && a.item_version === b.item_version && stable(a.params) === stable(b.params) && stable(a.picks) === stable(b.picks) && sellKeyOf(a) === sellKeyOf(b) && (a.list ?? null) === (b.list ?? null);

/** A line priced on a snapshot, as a consumer prices it: quantities from the item, money from the selling rates. */
export async function priceOnSnapshot(snap: Snapshot, l: LineSpec): Promise<QuoteLine> {
  const it = snap.items[`${l.sku_id}|${l.item_version}`];
  if (!it) throw new Error(`${l.sku_id} version ${l.item_version} is not in snapshot ${snap.id} (${snap.version})`);
  // a city the version has no rows of its own for prices on the all-India rates (its list, if any, on top)
  const sell = snap.selling[sellKeyOf(l)] ?? snap.selling[sellKeyOf({ ...l, city: '*' })];
  if (!sell) throw new Error(`snapshot ${snap.version} has no selling rates for ${sellKeyOf(l)}`);
  const c = await configure(it, { params: l.params ?? {}, picks: l.picks, city: l.city, brand: l.brand, list: l.list, on: l.on }, { card: snap.card, vocab: snap.vocab, lists: snap.lists, resolve: async (s, v) => snap.items[`${s}|${v}`] ?? null });
  return { ...l, code: it.code, price: priceBySellingFor(c, sell), priced: { version: snap.version, snapshot: snap.id } };
}

/** The design as it is wanted now, against the lines it saved: a line whose item, setting, city, channel and brand are
 *  unchanged keeps its price and its version; a changed or added line is priced on Latest; a line not wanted is dropped. */
export async function requote(saved: QuoteLine[], wanted: LineSpec[], latest: Snapshot) {
  const byId = new Map(saved.map((l) => [l.id, l]));
  const lines: QuoteLine[] = [], kept: string[] = [], priced: string[] = [];
  for (const w of wanted) {
    const s = byId.get(w.id);
    if (s && sameSpec(s, w)) { lines.push(s); kept.push(w.id); continue; }
    lines.push(await priceOnSnapshot(latest, w)); priced.push(w.id);
  }
  const dropped = saved.filter((s) => !wanted.some((w) => w.id === s.id)).map((s) => s.id);
  return { lines, kept, priced, dropped, total: lines.reduce((a, l) => a + (l.price ?? 0), 0) };
}

/** A saved line priced again on the snapshot it was priced on: it must come to what it saved. */
export async function rebuild(line: QuoteLine, snapshotOf: (id: string) => Promise<Snapshot>) {
  const again = await priceOnSnapshot(await snapshotOf(line.priced.snapshot), line);
  return { id: line.id, saved: line.price, again: again.price, same: again.price === line.price };
}

/** What changes in Latest's snapshot when an item joins it (an item publish adds no other change): the feed sends this,
 *  so a consumer holding the snapshot before needn't fetch the one after whole. */
export interface SnapshotDiff {
  version: string;
  from: string;
  to: string;
  items: { add: Record<string, ItemRef>; remove: string[] };
  selling: Record<string, { set: SellingRates['rates']; remove: string[] }>;
  /** the vocabulary whole, when a master changed it (a shade added, renamed or discontinued) */
  vocab?: Snapshot['vocab'];
}

// keys in order: a snapshot read back from the store has its keys in the database's order
const canon = (x: unknown) => JSON.stringify(x, (_k, v) => (v && typeof v === 'object' && !Array.isArray(v) ? Object.fromEntries(Object.keys(v).sort().map((k) => [k, v[k]])) : v));
const same = (a: unknown, b: unknown) => a === b || canon(a) === canon(b);
// a selling rate (its unit and selling rate): compared field by field, not made canonical, as there are 330,000 of them
// in a snapshot of the whole HomeLane Store (7 Nov 2026)
const sameRate = (a: unknown, b: unknown) => {
  if (a === b) return true;
  if (!a || !b || typeof a !== 'object' || typeof b !== 'object') return false;
  const x = a as Record<string, unknown>, y = b as Record<string, unknown>, ks = Object.keys(x);
  if (ks.length !== Object.keys(y).length) return false;
  for (const k of ks) if (x[k] !== y[k] && ((typeof x[k] !== 'object' && typeof y[k] !== 'object') || !same(x[k], y[k]))) return false;
  return true;
};

/** The difference between two snapshots of one version that differ only in items, selling rates and the vocabulary. */
export function diffSnapshots(a: Snapshot, b: Snapshot): SnapshotDiff {
  if (a.version !== b.version) throw new Error(`${a.version} and ${b.version} are different versions: send the snapshot whole`);
  for (const k of ['engine', 'card', 'gst_pct', 'discounts', 'order'] as const) if (!same(a[k], b[k])) throw new Error(`the snapshots differ in ${k}: send it whole`);
  if (!same(Object.keys(a.selling).sort(), Object.keys(b.selling).sort())) throw new Error('the snapshots price different cities, channels or brands: send it whole');
  const add: Record<string, ItemRef> = {};
  for (const [k, x] of Object.entries(b.items)) if (!same(a.items[k], x)) add[k] = x;
  const remove = Object.keys(a.items).filter((k) => !(k in b.items));
  const selling: SnapshotDiff['selling'] = {};
  for (const [sk, s] of Object.entries(b.selling)) {
    if (!same({ ...a.selling[sk], rates: null }, { ...s, rates: null })) throw new Error(`the selling rates for ${sk} differ beyond their rates: send it whole`);
    const set: SellingRates['rates'] = {};
    for (const [k, r] of Object.entries(s.rates)) if (!sameRate(a.selling[sk].rates[k], r)) set[k] = r;
    selling[sk] = { set, remove: Object.keys(a.selling[sk].rates).filter((k) => !(k in s.rates)) };
  }
  return { version: b.version, from: a.id, to: b.id, items: { add, remove }, selling, ...(same(a.vocab, b.vocab) ? {} : { vocab: b.vocab }) };
}

/** A snapshot with a diff applied: the snapshot the diff was made to. */
export function applySnapshotDiff(snap: Snapshot, d: SnapshotDiff): Snapshot {
  if (snap.id !== d.from) throw new Error(`the diff is from ${d.from}, this snapshot is ${snap.id}: fetch ${d.to} whole`);
  const items = { ...snap.items, ...d.items.add };
  for (const k of d.items.remove) delete items[k];
  const selling: Snapshot['selling'] = {};
  for (const [sk, s] of Object.entries(snap.selling)) {
    const rates = { ...s.rates, ...(d.selling[sk]?.set ?? {}) };
    for (const k of d.selling[sk]?.remove ?? []) delete rates[k];
    selling[sk] = { ...s, rates };
  }
  return { ...snap, id: d.to, items, selling, ...(d.vocab ? { vocab: d.vocab } : {}) };
}
