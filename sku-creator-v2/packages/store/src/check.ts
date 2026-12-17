// The version check (docs/v2-architecture.md, "Price version publish", step 2): every live item priced on New and on
// the version it was made from, in every city, channel and brand New prices in; the selling rates proved against the
// cost rates to the rupee; and the difference written down. It fails when an item that had a price loses it (a missing
// cost is never filled from elsewhere) or when selling rates and costs disagree.
import {
  nucleusShape, classPolicy,
  ladderProblems, type LadderProblem,
  bandsOf, classHeadroom, lineHeadroom, scheduleProblems, type ScheduleProblem,
  configure, listFactor, listsFor, priceBySellingFor, sellingRates, stackFactor, withoutCosts,
  type Configured, type Context, type ItemRef, type PriceVersion, type RateRow, type Vocab,
} from '@v2/engine';
import { rulesSweep } from './rules.ts';
import { offerImpact } from './offers.ts';
import { orgMembers } from './org.ts';
import type { Store, StoredItem } from './store.ts';

export interface PriceMove { code: string; category: string; before: number | null; after: number | null; pct: number | null }
export interface CheckResult {
  version: string; against: string | null; content: string; at: string; ok: boolean;
  cities: string[]; channels: string[]; brands: string[];
  items: number;
  priced: { before: number | null; after: number };
  /** an item that was whole on the version before (a price, no rate missing) and is not now: stops the publish */
  lost_price: { code: string; city: string; missing: string }[];
  /** items closed to new designs that have no price on it: listed, not a stop (PD, 7 Nov 2026: "close them") */
  closed_unpriced?: { code: string; city: string; missing: string; why: string }[];
  /** selling rates that do not give the cost price to the rupee: stops the publish */
  selling_differs: { code: string; city: string; brand: string; cost_price: number | null; selling_price: number | null }[];
  rates_changed: { key: string; city: string; unit: string; before: number | null; after: number | null }[];
  policy_changed: { layer: string; key: string; before: unknown; after: unknown }[];
  /** a rule's tier changed: every live item is run through the rules on both, and an item that passed and now breaks a
   *  must-have stops the publish */
  rules_newly_broken?: { code: string; rule: string; message: string }[];
  rules_sweep?: { items: number; ms: number };
  /** the finishes offered by rule changed (5 Nov 2026): what every item offers now against the version before, and each
   *  finish newly offered that an item can't be priced in, which stops the publish */
  offers?: { items: number; added: number; withheld: number; unpriced: { code: string; slot: string; finish: string; why: string; rule?: string; tier?: 'must' | 'good' }[]; changed: { code: string; slot: string; added: string[]; withheld: string[] }[] };
  /** a price list changed (7 Nov 2026): every live item priced on it, how far it moves from the base, and each item a
   *  list takes under its class's margin floor, which stops the publish */
  lists?: { id: string; name: string; items: number; median_factor: number | null; under_floor: { code: string; margin_pct: number; floor_pct: number; at?: string }[] }[];
  /** the standard discount schedule (10 Nov 2026): a band past what its class can give before its margin floor, or one that
   *  falls as the quote grows, stops the publish. Items whose own headroom is under their class's top band are only counted:
   *  the engine lowers the discount on them, which is the point of the cap. */
  discount?: { problems: ScheduleProblem[]; classes: { class: string; top_pct: number; headroom_pct: number | null }[]; capped_items: { count: number; of: number; sample: { code: string; headroom_pct: number; top_pct: number }[] } };
  /** the authority ladder and the quota rule (step 3): a person's own cap above their layer's stops the publish */
  authority?: { problems: LadderProblem[]; ladder: boolean; quota: boolean };
  moves: PriceMove[];
  summary: { changed: number; unchanged: number; median_pct: number | null; p10_pct: number | null; p90_pct: number | null; by_category: Record<string, { items: number; median_pct: number }> };
  /** what the check does not cover yet */
  not_yet: string[];
}

export interface Catalogue { items: ReadonlyMap<string, StoredItem>; live: StoredItem[]; ctx: (v?: PriceVersion) => Context }

/** The live items and a context to configure them in: the store's card shape (which lines a made unit has) and its
 *  vocabulary, parts resolved from the store. What is live is kept by the store until it changes, so a catalogue with
 *  nothing about to change is not made again for every request (7 Nov 2026: 32,600 live items). */
export async function catalogue(store: Store, overlay: { live?: StoredItem[]; drop?: string[]; vocab?: Vocab } = {}): Promise<Catalogue> {
  const [base, card, stored] = await Promise.all([store.liveItems(), store.cardShape(), overlay.vocab ? null : store.vocab()]);
  // a master about to change
  const vocab = overlay.vocab ?? stored!;
  const key = (x: StoredItem) => `${x.sku_id}|${x.version_id}`;
  // an item about to go live, before it is written: it takes its SKU's place, or joins (the last of a SKU's wins)
  const coming = new Map((overlay.live ?? []).map((x) => [x.sku_id, x]));
  let items = base.items;
  const unstored = [...coming.values()].filter((x) => !base.items.has(key(x)));
  if (unstored.length) { const m = new Map(base.items); for (const x of unstored) m.set(key(x), x); items = m; }
  // an item about to be withdrawn
  const dropped = new Set(overlay.drop ?? []);
  const moved = [...coming.values()].filter((x) => { if (dropped.has(x.sku_id)) return false; const i = base.at.get(x.sku_id); return i == null || base.live[i].version_id !== x.version_id; });
  let live = base.live.slice();
  if (moved.length || [...dropped].some((s) => base.at.has(s))) {
    const out = new Set(dropped), add: StoredItem[] = [];
    for (const x of moved) {
      const i = base.at.get(x.sku_id);
      if (i != null && live[i].code === x.code) live[i] = x;
      else { if (i != null) out.add(x.sku_id); add.push(x); }
    }
    if (out.size) live = live.filter((x) => !out.has(x.sku_id));
    if (add.length) {
      // merged in code order, as the whole list is sorted
      add.sort((a, b) => a.code.localeCompare(b.code));
      const merged: StoredItem[] = [];
      let i = 0, j = 0;
      while (i < live.length || j < add.length) merged.push(j >= add.length || (i < live.length && live[i].code.localeCompare(add[j].code) <= 0) ? live[i++] : add[j++]);
      live = merged;
    }
  }
  const resolve = async (s: string, v: string): Promise<ItemRef | null> => items.get(`${s}|${v}`) ?? null;
  return { items, live, ctx: (version) => ({ ...(version ? { version } : {}), card, vocab, resolve }) };
}

/** Every rate key an item uses, with its class: what selling rates must cover for it. */
export function usesOf(c: Configured, out = new Map<string, { key: string; class: string }>()) {
  for (const q of c.quantities) out.set(`${q.key}|${q.class}`, { key: q.key, class: String(q.class) });
  for (const p of c.parts ?? []) usesOf(p, out);
  return out;
}
export const ownOf = (c: Configured): RateRow[] => [...c.own, ...(c.parts ?? []).flatMap(ownOf)];

const whole = (c: Configured) => c.boq.price != null && c.boq.missing.length === 0;
const pctOf = (a: number | null, b: number | null) => (a && b != null ? ((b - a) / a) * 100 : null);
const q = (xs: number[], p: number) => (xs.length ? +xs[Math.min(xs.length - 1, Math.floor(xs.length * p))].toFixed(1) : null);

export async function checkVersion(store: Store, id: string): Promise<CheckResult> {
  const rec = await store.record(id);
  const v = await store.version(id);
  const before = rec.parent ? await store.version(rec.parent) : null;
  const cat = await catalogue(store);
  const cities = v.cities ?? ['*'], channels = Object.keys(v.policy.channels), brands = Object.keys(v.policy.brands ?? {});
  if (!brands.length) brands.push('');
  const res: CheckResult = {
    version: id, against: rec.parent, content: await store.content(id), at: store.now(), ok: false, cities, channels, brands: brands.filter(Boolean),
    items: cat.live.length, priced: { before: before ? 0 : null, after: 0 }, lost_price: [], closed_unpriced: [], selling_differs: [], rates_changed: [], policy_changed: [], moves: [],
    summary: { changed: 0, unchanged: 0, median_pct: null, p10_pct: null, p90_pct: null, by_category: {} },
    not_yet: [
      'each item at its default setting only; every size step and finish is the item check (phase 3)',
      'the reference designs re-quoted: they live in SpaceCraft, which reads v2 from phase 3',
    ],
  };

  // what changed between the two versions, row by row
  if (before) {
    const idx = (rs: RateRow[]) => new Map(rs.map((r) => [`${r.key}|${r.city}`, r]));
    const a = idx(before.rates), b = idx(v.rates);
    for (const k of new Set([...a.keys(), ...b.keys()])) {
      const x = a.get(k), y = b.get(k);
      if (x?.value !== y?.value) res.rates_changed.push({ key: (x ?? y)!.key, city: (x ?? y)!.city, unit: (y ?? x)!.unit, before: x?.value ?? null, after: y?.value ?? null });
    }
    const flat = (p: PriceVersion['policy']) => new Map<string, unknown>([
      ['general|gst_pct', p.gst_pct], ['general|round_to', p.round_to], ['general|round_parts', p.round_parts],
      ...Object.entries(p.classes).map(([k, x]) => [`class|${k}`, x] as [string, unknown]),
      ...Object.entries(p.channels).map(([k, x]) => [`channel|${k}`, x] as [string, unknown]),
      ...Object.entries(p.brands ?? {}).map(([k, x]) => [`brand|${k}`, x] as [string, unknown]),
      ...Object.entries(p.order ?? {}).map(([k, x]) => [`order|${k}`, x] as [string, unknown]),
      ...Object.entries(p.rules ?? {}).map(([k, x]) => [`rule|${k}`, x] as [string, unknown]),
      ...Object.entries(p.rule_params ?? {}).map(([k, x]) => [`rule|param:${k}`, x] as [string, unknown]),
      ...Object.entries(p.offers ?? {}).map(([k, x]) => [`offer|${k}`, x] as [string, unknown]),
      ...Object.entries(p.lists ?? {}).map(([k, x]) => [`list|${k}`, x] as [string, unknown]),
      ...Object.entries(p.discount ?? {}).map(([k, x]) => [`discount|${k}`, x] as [string, unknown]),
    ]);
    const pa = flat(before.policy), pb = flat(v.policy);
    for (const k of new Set([...pa.keys(), ...pb.keys()])) {
      if (JSON.stringify(pa.get(k)) !== JSON.stringify(pb.get(k))) { const [layer, key] = k.split('|'); res.policy_changed.push({ layer, key, before: pa.get(k) ?? null, after: pb.get(k) ?? null }); }
    }
  }

  // a rule's tier changed: the rulebook over every live item, on both versions' tiers
  if (res.policy_changed.some((x) => x.layer === 'rule')) {
    const sw = rulesSweep(cat, before?.policy.rules ?? {}, v.policy.rules ?? {}, { before: before?.policy.rule_params, after: v.policy.rule_params });
    res.rules_newly_broken = sw.broken;
    res.rules_sweep = { items: sw.items, ms: sw.ms };
  }

  // the finishes offered by rule changed: every item's slots as the rules leave them, on both; each newly offered finish
  // priced
  if (res.policy_changed.some((x) => x.layer === 'offer')) {
    const im = await offerImpact(store, v.policy.offers ?? {}, before?.policy.offers ?? {}, { version: id, limit: 200 });
    res.offers = { items: im.items, added: im.added, withheld: im.withheld, unpriced: im.unpriced, changed: im.changed };
  }

  // a price list changed (9 Nov 2026: lists stack by level): each changed list's multiplier over every live item, and
  // every brand in every city it reaches, its levels multiplied, against each class's margin floor where its class has
  // one (a list under 1 can take an item under it; one priced by Nucleus's markup or the store's price has none here). A
  // list moves the price and never the cost, so the factors are worked out by arithmetic and the engine prices only an
  // item some reach takes under 1.
  const listsChanged = [...new Set(res.policy_changed.filter((x) => x.layer === 'list' && v.policy.lists?.[x.key]).map((x) => x.key))];
  if (listsChanged.length) {
    const all = v.policy.lists!, brandsOf = [undefined, ...Object.keys(v.policy.brands ?? {})];
    const citiesOf = [undefined, ...new Set(Object.values(all).map((l) => l.city).filter((x): x is string => !!x))];
    // every reach: a brand (or none) in a city (or the base's), the lists it prices on, and its brand's layer
    const reaches = brandsOf.flatMap((brand) => citiesOf.map((city) => ({ brand, city, stack: listsFor(all, { brand, city }), layer: brand ? v.policy.brands?.[brand] ?? 1 : 1 })));
    const base = new Map<string, { price: number | null; cost: number; cls: string }>();
    const priced = async (it: (typeof cat.live)[number]) => {
      let b = base.get(it.sku_id);
      if (!b) { const c = await configure(it, { factor: 1 }, cat.ctx(v)); b = { price: c.boq.price, cost: c.boq.cost, cls: String(c.boq.by_class[0]?.class ?? c.class) }; base.set(it.sku_id, b); }
      return b;
    };
    res.lists = [];
    for (const lid of listsChanged) {
      const l = v.policy.lists![lid], fs: number[] = [], under: { code: string; margin_pct: number; floor_pct: number; at?: string }[] = [];
      const mine = reaches.filter((r) => r.stack.some((x) => x.id === lid));
      for (const it of cat.live) {
        fs.push(listFactor(l, it));
        let worst: { f: number; at: string } | null = null;
        for (const r of mine) { const f = stackFactor(r.stack, it) * r.layer; if (f < 1 && (!worst || f < worst.f)) worst = { f, at: [r.brand, r.city].filter(Boolean).join(', ') || 'everywhere' }; }
        if (!worst) continue;
        const b = await priced(it);
        if (b.price == null || !(b.cost > 0)) continue;
        const floor = (classPolicy(v.policy, b.cls) as { margin?: { floor: number } } | undefined)?.margin?.floor;
        const margin = 1 - b.cost / ((b.price * worst.f) / (1 + v.policy.gst_pct / 100));
        if (floor != null && margin < floor) under.push({ code: it.code, margin_pct: +(margin * 100).toFixed(1), floor_pct: floor * 100, at: worst.at });
      }
      fs.sort((a, b) => a - b);
      res.lists.push({ id: lid, name: l.name, items: fs.length, median_factor: fs.length ? fs[fs.length >> 1] : null, under_floor: under });
    }
  }

  // the authority ladder: no person's own cap above their layer's
  if (v.policy.discount?.ladder || v.policy.discount?.quota) res.authority = { problems: v.policy.discount.ladder ? ladderProblems(v.policy.discount.ladder, await orgMembers(store)) : [], ladder: !!v.policy.discount.ladder, quota: !!v.policy.discount.quota };

  // the standard discount schedule: its bands against each class's headroom at the floor (arithmetic), and how many items
  // sit under their class's top band (counted at the base reach below)
  const sched = v.policy.discount?.schedule;
  const cappedAt = new Map<string, { code: string; headroom_pct: number; top_pct: number }[]>();
  let cappedOf = 0;
  if (sched) {
    res.discount = {
      problems: scheduleProblems(sched, v.policy),
      classes: Object.entries(sched.bands).filter(([c]) => c !== '*').map(([c, bs]) => ({ class: c, top_pct: +(Math.max(...bs.map((b) => b.pct)) * 100).toFixed(1), headroom_pct: ((h) => (h == null ? null : +(h * 100).toFixed(1)))(classHeadroom(classPolicy(v.policy, c))) })),
      capped_items: { count: 0, of: 0, sample: [] },
    };
  }

  // a consumer with no costs: the card's shape, and Nucleus's rules without a markup (its markups are in the selling rates)
  const bare = { ...cat.ctx(), nucleus: nucleusShape(v.policy.nucleus), store: new Set(v.rates.filter((r) => r.key.startsWith('store.')).map((r) => r.key)) };
  const bareResolve = async (s: string, vid: string) => { const x = cat.items.get(`${s}|${vid}`); return x ? { ...x, version: withoutCosts(x.version) } : null; };
  const moves: number[] = [], byCat = new Map<string, number[]>();
  for (const it of cat.live) {
    // what a consumer works out with no costs: once per item
    const qOnly = await configure({ ...it, version: withoutCosts(it.version) }, {}, { ...bare, resolve: bareResolve });
    let first = true;
    for (const city of cities) for (const channel of channels) for (const brand of brands) {
      const s = { city, channel, ...(brand ? { brand } : {}) };
      const now = await configure(it, s, cat.ctx(v));
      const was = before ? await configure(it, s, cat.ctx(before)) : null;
      // a missing rate leaves the price short, not empty: an item that was whole and is not now stops the publish (the
      // first version has nothing before it, so any item short of a rate does)
      const lost = was ? whole(was) && !whole(now) : now.boq.price != null && now.boq.missing.length > 0;
      // an item closed to new designs is offered to none, so its price is not a stop: listed with why it is closed
      if (lost && it.version.closed) res.closed_unpriced!.push({ code: it.code, city, missing: now.boq.missing.join(', ') || now.missing || 'no price', why: it.version.closed.why });
      else if (lost) res.lost_price.push({ code: it.code, city, missing: now.boq.missing.join(', ') || now.missing || 'no price' });
      // selling rates for what this item uses, made as publish makes them, and the price a consumer gets from them
      if (now.boq.price != null) {
        const sell = sellingRates(v, [...usesOf(now).values()], { ...s, extra: ownOf(now) });
        // on the lists it priced on (a consumer works their multiplier out from the snapshot's lists, as configure does)
        const p = priceBySellingFor({ ...qOnly, factor: now.factor }, sell);
        if (p !== now.boq.price) res.selling_differs.push({ code: it.code, city, brand, cost_price: now.boq.price, selling_price: p });
      }
      if (!first) continue;
      first = false;
      if (sched && now.boq.price != null && now.boq.cost > 0) {
        const cls = String(now.boq.by_class[0]?.class ?? now.class), pol = classPolicy(v.policy, cls);
        const floor = pol && 'margin' in pol ? pol.margin.floor : null;
        const top = Math.max(0, ...(bandsOf(sched, cls) ?? []).map((b) => b.pct)), room = lineHeadroom(now.boq.price, now.boq.cost, floor, v.policy.gst_pct);
        if (room != null) { cappedOf++; if (room < top) cappedAt.set(cls, [...(cappedAt.get(cls) ?? []), { code: it.code, headroom_pct: +(room * 100).toFixed(1), top_pct: +(top * 100).toFixed(1) }]); }
      }
      if (now.boq.price != null) res.priced.after++;
      if (was?.boq.price != null) res.priced.before!++;
      if (!before) continue;
      const pct = pctOf(was!.boq.price, now.boq.price);
      if (was!.boq.price === now.boq.price) { res.summary.unchanged++; continue; }
      res.summary.changed++;
      res.moves.push({ code: it.code, category: it.category_code, before: was!.boq.price, after: now.boq.price, pct: pct == null ? null : +pct.toFixed(2) });
      if (pct != null) { moves.push(pct); const c = it.category_code.split('.')[0]; byCat.set(c, [...(byCat.get(c) ?? []), pct]); }
    }
  }
  moves.sort((a, b) => a - b);
  res.summary.median_pct = q(moves, 0.5); res.summary.p10_pct = q(moves, 0.1); res.summary.p90_pct = q(moves, 0.9);
  res.summary.by_category = Object.fromEntries([...byCat].map(([c, xs]) => [c, { items: xs.length, median_pct: q(xs.sort((a, b) => a - b), 0.5)! }]));
  res.moves.sort((a, b) => (a.pct ?? 0) - (b.pct ?? 0));
  if (res.discount) {
    const all = [...cappedAt.values()].flat().sort((a, b) => a.headroom_pct - b.headroom_pct);
    res.discount.capped_items = { count: all.length, of: cappedOf, sample: all.slice(0, 20) };
  }
  res.ok = res.lost_price.length === 0 && !res.discount?.problems.length && !res.authority?.problems.length && res.selling_differs.length === 0 && !res.rules_newly_broken?.length && !res.offers?.unpriced.some((u) => u.tier !== 'good') && !res.lists?.some((l) => l.under_floor.length);
  await store.db.query(`insert into version_check (version_id, content, at, ok, result) values ($1,$2,$3,$4,$5::jsonb)`, [id, res.content, res.at, res.ok, JSON.stringify(res)]);
  return res;
}

export async function lastCheck(store: Store, id: string): Promise<CheckResult | null> {
  const r = await store.db.query<{ result: CheckResult }>(`select result from version_check where version_id = $1 order by id desc limit 1`, [id]);
  return r.rows[0]?.result ?? null;
}
