// Phase 1: the engine as one file a consumer loads (SpaceCraft's pages and its headless runs), and the snapshot it
// prices from: the card's shape with no costs, the vocabulary, every live item without buying prices or input rates,
// and the selling rates those items use. Then the bundle runs in a bare sandbox (no require, no process, no network)
// on every live item, and must quote what the engine quotes with costs in hand.
//   npm run phase1:bundle
import { build } from 'esbuild';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { MARKET_RATES, type VersionFull } from '@v2/geometry';
import { configure, sellingRates, skeletonCard, versionFromCard, withoutCosts, type Configured, type ItemRef, type RateRow, type Vocab } from '@v2/engine';

const ROOT = path.resolve(import.meta.dirname, '../..');
const DIST = path.join(ROOT, 'dist'), OUT = path.join(ROOT, 'phase1/results');
const API = process.env.CLONE_API ?? 'http://127.0.0.1:4191';
const get = async <T>(u: string): Promise<T> => { const r = await fetch(API + u); if (!r.ok) throw new Error(`${u}: ${r.status}`); return r.json() as Promise<T>; };
const mb = (f: string) => +(fs.statSync(f).size / 1e6).toFixed(2);

// 1. the bundle
fs.mkdirSync(DIST, { recursive: true });
const t0 = performance.now();
const res = await build({ entryPoints: [path.join(ROOT, 'packages/engine/src/index.ts')], bundle: true, format: 'iife', globalName: 'V2Engine', platform: 'browser', target: 'es2020', minify: true, outfile: path.join(DIST, 'v2-engine.js'), metafile: true, logLevel: 'silent' });
const buildMs = performance.now() - t0;
const inputs = Object.entries(res.metafile.inputs).map(([f, x]) => ({ f, kb: x.bytes / 1000 }));
const threeKb = inputs.filter((x) => x.f.includes('node_modules/three')).reduce((a, x) => a + x.kb, 0);

// 2. the snapshot, from the copy of v1 (phase0 clone)
interface Row { id: string; code: string; status: string; current_version_id: string | null }
interface Bundle { sku: { id: string; code: string; name: string; category_code: string }; version: VersionFull }
const [library, meta] = await Promise.all([get<Row[]>('/api/skus'), get<Vocab & Record<string, unknown>>('/api/meta')]);
const vocab: Vocab = { materials: meta.materials.map(({ code, name }) => ({ code, name })), shades: meta.shades.map(({ code, name, finish_code }) => ({ code, name, finish_code })), finishes: meta.finishes.map(({ code, name }) => ({ code, name })), hardware: (meta.hardware ?? []).map(({ code, name }) => ({ code, name })) };
const version = versionFromCard(MARKET_RATES, { id: 'pv-phase1-market' });
const bundles = new Map<string, Bundle>();
const load = async (s: string, v: string) => { const k = `${s}|${v}`; if (!bundles.has(k)) bundles.set(k, await get<Bundle>(`/api/skus/${s}?version=${v}`)); return bundles.get(k)!; };
const ref = (b: Bundle): ItemRef => ({ code: b.sku.code, name: b.sku.name, category_code: b.sku.category_code, version: b.version });
const full = { version, card: MARKET_RATES, vocab, resolve: async (s: string, v: string) => ref(await load(s, v)) };
const KEEP = ['id', 'sku_id', 'version_no', 'generator_key', 'mount', 'geometry', 'parameters', 'slots', 'hardware', 'pricing_model', 'pricing'] as const;
const slim = (v: VersionFull) => Object.fromEntries(KEEP.map((k) => [k, (withoutCosts(v) as unknown as Record<string, unknown>)[k]])) as unknown as VersionFull;

const live = library.filter((r) => r.status === 'current' && r.current_version_id);
const items: Record<string, { code: string; name: string; category_code: string; version: VersionFull }> = {};
const expected: { code: string; id: string; vid: string; price: number | null }[] = [];
const uses = new Map<string, { key: string; class: string }>(), own: RateRow[] = [];
const collect = (c: Configured) => {
  for (const q of c.quantities) uses.set(`${q.key}|${q.class}`, { key: q.key, class: String(q.class) });
  own.push(...c.own);
  for (const p of c.parts ?? []) collect(p);
};
for (const r of live) {
  const b = await load(r.id, r.current_version_id!);
  const c = await configure(ref(b), {}, full);
  collect(c);
  expected.push({ code: r.code, id: r.id, vid: r.current_version_id!, price: c.boq.price });
}
for (const b of bundles.values()) items[`${b.sku.id}|${b.version.id}`] = { code: b.sku.code, name: b.sku.name, category_code: b.sku.category_code, version: slim(b.version) };
const sell = sellingRates(version, [...uses.values()], { extra: own });
const snapshot = { version: version.id, engine: version.engine, made: new Date().toISOString(), card: skeletonCard(MARKET_RATES), vocab, items, selling: sell };
const snapFile = path.join(DIST, `snapshot-${version.id}.json`);
fs.writeFileSync(snapFile, JSON.stringify(snapshot));
// no cost may be in it. A cost can only sit in three places: a rate card value (must be 1), an item's buying price
// (must be 1) or a cost input's rate (0 or 1). An item's list price terms and bay swaps are selling prices, as v1 sends.
const text = fs.readFileSync(snapFile, 'utf8');
let leaks = 0;
const walkCard = (x: unknown) => { if (x && typeof x === 'object') { const r = x as Record<string, unknown>; if (typeof r.typical === 'number' && ['typical', 'low', 'high'].some((k) => r[k] !== 1)) leaks++; for (const v of Object.values(r)) walkCard(v); } };
walkCard(snapshot.card);
for (const it of Object.values(items)) {
  const pr = (it.version.pricing ?? {}) as { buy?: number; inputs?: { rate: number }[] };
  if (pr.buy != null && ![0, 1].includes(Number(pr.buy))) leaks++;
  for (const i of pr.inputs ?? []) if (![0, 1].includes(i.rate)) leaks++;
}

// 3. the bundle in a bare sandbox: no require, no process, no fetch; only the snapshot
const sandbox: Record<string, unknown> = { console };
vm.createContext(sandbox);
vm.runInContext(fs.readFileSync(path.join(DIST, 'v2-engine.js'), 'utf8'), sandbox);
const E = sandbox.V2Engine as typeof import('@v2/engine');
const snap = JSON.parse(text) as typeof snapshot;
const ctx = { card: snap.card, vocab: snap.vocab, resolve: async (s: string, v: string) => snap.items[`${s}|${v}`] ?? null };
let same = 0, differs: { code: string; engine: number | null; bundle: number | null }[] = [];
const times: number[] = [];
for (const x of expected) {
  const it = snap.items[`${x.id}|${x.vid}`];
  const s0 = performance.now();
  const c = await E.configure(it, {}, ctx);
  const p = E.priceBySellingFor(c, snap.selling);
  times.push(performance.now() - s0);
  if (p === x.price) same++; else differs.push({ code: x.code, engine: x.price, bundle: p });
}
times.sort((a, b) => a - b);
const summary = {
  at: new Date().toISOString(),
  bundle: { file: 'dist/v2-engine.js', mb: mb(path.join(DIST, 'v2-engine.js')), build_ms: Math.round(buildMs), three_js_kb_in: Math.round(threeKb) },
  snapshot: { file: path.relative(ROOT, snapFile), mb: mb(snapFile), items: Object.keys(items).length, selling_rates: Object.keys(sell.rates).length, cost_values_found: leaks },
  v1_export_mb: 17.9,
  sandbox: { items: expected.length, same, differs: differs.length, examples: differs.slice(0, 10), ms_median: +times[Math.floor(times.length / 2)].toFixed(2), ms_p95: +times[Math.floor(times.length * 0.95)].toFixed(2) },
};
fs.mkdirSync(OUT, { recursive: true });
fs.writeFileSync(path.join(OUT, 'bundle.json'), JSON.stringify(summary, null, 1));
console.log(JSON.stringify(summary, null, 1));
