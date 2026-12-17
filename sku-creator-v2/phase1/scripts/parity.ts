// Phase 1's exit test on the whole catalogue: every live SKU configured by the v2 engine against v1's own rule price
// (v1's ruleFor, as v1's API returns it on each SKU's bundle), and priced again from selling rates alone.
// Reads v1 only through the copy (phase0 clone on :4191); nothing in v1 is opened or written.
//   npm run phase1:parity [-- --only <code prefix>]
import fs from 'node:fs';
import path from 'node:path';
import { MARKET_RATES, type VersionFull } from '@v2/geometry';
import { configure, priceBySelling, sellingRates, skeletonCard, versionFromCard, withoutCosts, type Configured, type ItemRef, type Vocab } from '@v2/engine';

const API = process.env.CLONE_API ?? 'http://127.0.0.1:4191';
const ONLY = (() => { const i = process.argv.indexOf('--only'); return i > 0 ? process.argv[i + 1] : ''; })();
const OUT = path.resolve(import.meta.dirname, '../results');
const get = async <T>(u: string): Promise<T> => { const r = await fetch(API + u); if (!r.ok) throw new Error(`${u}: ${r.status}`); return r.json() as Promise<T>; };

interface Row { id: string; code: string; name: string; kind: string; status: string; category_code: string; current_version_id: string | null }
interface RulePrice { full: number | null; price: number | null; window: { low: number; target: number; high: number } | null; basis: string; class: string; missing: string | null }
interface Bundle { sku: { id: string; code: string; name: string; category_code: string }; version: VersionFull; price_rule: RulePrice | null }

const [library, meta] = await Promise.all([get<Row[]>('/api/skus'), get<Vocab & Record<string, unknown>>('/api/meta')]);
const vocab: Vocab = { materials: meta.materials, shades: meta.shades, finishes: meta.finishes, hardware: meta.hardware };
const version = versionFromCard(MARKET_RATES, { id: 'pv-phase1-market' });
const cache = new Map<string, Bundle>();
const bundle = async (skuId: string, versionId: string) => {
  const k = `${skuId}|${versionId}`;
  if (!cache.has(k)) cache.set(k, await get<Bundle>(`/api/skus/${skuId}?version=${versionId}`));
  return cache.get(k)!;
};
const ref = (b: Bundle): ItemRef => ({ code: b.sku.code, name: b.sku.name, category_code: b.sku.category_code, version: b.version });
const ctx = { version, card: MARKET_RATES, vocab, resolve: async (s: string, v: string) => ref(await bundle(s, v)) };
// what a consumer with no costs has: the card's shape and items without buying prices or input rates
const bare = { version, card: skeletonCard(MARKET_RATES), vocab, resolve: async (s: string, v: string) => { const x = ref(await bundle(s, v)); return { ...x, version: withoutCosts(x.version) }; } };

const live = library.filter((r) => r.status === 'current' && r.current_version_id && (!ONLY || r.code.startsWith(ONLY)));
const rows: Record<string, unknown>[] = [];
const times: number[] = [];
for (const r of live) {
  const b = await bundle(r.id, r.current_version_id!);
  const v1 = b.price_rule;
  const t0 = performance.now();
  let c: Configured | null = null, cv1: Configured | null = null, err: string | null = null;
  try { c = await configure(ref(b), {}, ctx); } catch (e) { err = (e as Error).message; }
  times.push(performance.now() - t0);
  // the same quantities and rates with v1's rounding (each made line to the rupee first): shows what differs is rounding only
  try { cv1 = await configure(ref(b), { v1Rounding: true }, ctx); } catch { /* reported above */ }
  // selling rates: the same quantities priced with no cost in hand
  // and priced again from the quantities a consumer works out on its own (no costs), with the selling rates it is sent
  let sell: number | null = null, sellExact = NaN, sameQuantities: boolean | null = null;
  if (c && c.basis !== 'parts' && c.quantities.length) {
    const s = sellingRates(version, c.quantities.map((q) => ({ key: q.key, class: String(q.class) })), { extra: c.own });
    const cb = await configure({ ...ref(b), version: withoutCosts(b.version) }, {}, bare);
    sameQuantities = cb.quantities.length === c.quantities.length && cb.quantities.every((q, i) => q.key === c!.quantities[i].key && Math.abs(q.qty - c!.quantities[i].qty) < 1e-9);
    const p = priceBySelling(cb.quantities, s); sell = p.price; sellExact = p.price_exact;
  }
  const v2 = c?.boq;
  const same = (a: number | null | undefined, b2: number | null | undefined) => (a == null && b2 == null) || (a != null && b2 != null && Math.abs(a - b2) < 0.5);
  rows.push({
    code: r.code, kind: r.kind, category: r.category_code, basis: c?.basis ?? null, v1_basis: v1?.basis ?? null,
    v1_price: v1?.price ?? null, v2_price: v2?.price ?? null, price_same: same(v1?.price, v2?.price),
    v1_rounding_price: cv1?.boq.price ?? null, v1_rounding_same: same(v1?.price, cv1?.boq.price) && (!v1?.window || (!!cv1?.boq.window && (['low', 'target', 'high'] as const).every((k) => same(v1.window![k], cv1.boq.window![k])))) && (v1?.full == null || (cv1 != null && Math.abs(Math.round(cv1.boq.cost) - v1.full) <= 0)),
    v1_window: v1?.window ?? null, v2_window: v2?.window ?? null, window_same: !v1?.window || (!!v2?.window && (['low', 'target', 'high'] as const).every((k) => same(v1.window![k], v2.window![k]))),
    v1_full: v1?.full ?? null, v2_full: v2 ? Math.round(v2.cost) : null, full_same: v1?.full == null || (v2 != null && Math.abs(Math.round(v2.cost) - v1.full) <= 1),
    selling_same: c?.basis === 'parts' || !c?.quantities.length ? null : sameQuantities === true && sell === v2?.price && Math.abs(sellExact - (v2?.price_exact ?? 0)) < 1e-6,
    quantities_without_costs_same: sameQuantities,
    v1_missing: v1?.missing ?? null, v2_missing: c?.missing ?? err, v2_rates_missing: v2?.missing.length ?? 0,
    ms: +(times[times.length - 1]).toFixed(2),
  });
}

const n = rows.length, count = (f: (x: Record<string, unknown>) => boolean) => rows.filter(f).length;
const priced = rows.filter((x) => x.v1_price != null);
const sorted = [...times].sort((a, b) => a - b);
const summary = {
  at: new Date().toISOString(), version: version.id, engine: version.policy && 'v2-engine 0.1.0', live_skus: n,
  v1_priced: priced.length, v1_unpriced: n - priced.length,
  price_same: count((x) => x.price_same === true), price_differs: count((x) => x.price_same === false),
  same_with_v1_rounding: count((x) => x.v1_rounding_same === true), differs_with_v1_rounding: count((x) => x.v1_rounding_same === false),
  price_diff_rupees: (() => { const d = rows.filter((x) => x.price_same === false && x.v1_price != null && x.v2_price != null).map((x) => Math.abs(Number(x.v2_price) - Number(x.v1_price))).sort((a, b) => a - b); return d.length ? { n: d.length, median: d[Math.floor(d.length / 2)], max: d[d.length - 1] } : null; })(),
  window_same: count((x) => x.window_same === true), full_same: count((x) => x.full_same === true),
  selling_checked: count((x) => x.selling_same !== null), selling_same: count((x) => x.selling_same === true),
  rates_missing_items: count((x) => Number(x.v2_rates_missing) > 0),
  configure_ms: { median: +sorted[Math.floor(n / 2)].toFixed(2), p95: +sorted[Math.floor(n * 0.95)].toFixed(2), max: +sorted[n - 1].toFixed(2), total_s: +(times.reduce((a, x) => a + x, 0) / 1000).toFixed(1) },
  by_basis: Object.fromEntries([...new Set(rows.map((x) => String(x.basis)))].map((bs) => [bs, { items: count((x) => String(x.basis) === bs), price_same: count((x) => String(x.basis) === bs && x.price_same === true) }])),
  differs: rows.filter((x) => x.v1_rounding_same === false).slice(0, 40)
    .map((x) => ({ code: x.code, basis: x.basis, v1: x.v1_price, v2: x.v2_price, v1_full: x.v1_full, v2_full: x.v2_full, v1_missing: x.v1_missing, v2_missing: x.v2_missing })),
};
fs.mkdirSync(OUT, { recursive: true });
fs.writeFileSync(path.join(OUT, `parity${ONLY ? `-${ONLY}` : ''}.json`), JSON.stringify({ summary, rows }, null, 1));
console.log(JSON.stringify(summary, null, 1));
