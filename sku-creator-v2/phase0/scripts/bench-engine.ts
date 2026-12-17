// Phase 0: how fast v1's engine is, step by step, and what v2's item check would cost on it.
// Reads the catalogue from the clone (scripts/clone-up.sh, :4191) and runs v1's own core (packages/core) read-only:
// no database is opened here and nothing in v1 is written.
//   "<v1>/node_modules/.bin/tsx" phase0/scripts/bench-engine.ts [--only <code prefix>]
// For each live SKU it times, on v1's code:
//   build      the generator at a size (parts, metrics), at its defaults and across a spread of its size grid
//   cut list, drilling, costing   at up to 8 sizes, for a unit with a cut list
// and counts what v2's item check covers: every size step (the full grid of width x height x depth steps), every
// front finish the unit offers, every city. From those it estimates v2's item check two ways:
//   upper      every size x finish x city costed by v1's costSku (no reuse)
//   v2 plan    quantities once per size (build + cut list + drilling + costing), then finish x city as rate lookups
// Estimates say so; the step times are measured.
import fs from 'node:fs';
import path from 'node:path';
import {
  buildGeometry, costSku, cutList, cutListContext, drilling, hasCutList, HL_CITIES, MARKET_RATES, withBoardDefaults,
  type ParamValue, type Parameter, type VersionFull,
} from '../../../SKU Creator Alterego/packages/core/src/index.ts';

const API = process.env.CLONE_API ?? 'http://127.0.0.1:4191';
const ONLY = (() => { const i = process.argv.indexOf('--only'); return i > 0 ? process.argv[i + 1] : ''; })();
const OUT = path.resolve(import.meta.dirname, '../work/bench-engine.json');
const get = async <T>(u: string): Promise<T> => { const r = await fetch(API + u); if (!r.ok) throw new Error(`${u}: ${r.status}`); return r.json() as Promise<T>; };
const now = () => performance.now();
const SIZE = ['width_mm', 'height_mm', 'depth_mm'];
const SAMPLE_BUILDS = 24, SAMPLE_COSTS = 8;

interface Row { id: string; code: string; kind: string; status: string; category_code: string; current_version_id: string | null }
interface Meta { materials: { code: string; name: string }[]; shades: { code: string; name: string; finish_code: string }[]; finishes: { code: string; name: string }[]; hardware?: { code: string; name: string }[] }

/** every value a sized parameter steps through (v1's rule: 50 mm steps where none is stated) */
function steps(p: Parameter): number[] {
  if (p.type !== 'number' || p.min_value == null || p.max_value == null) return [Number(p.default_value)];
  const st = p.step && p.step > 0 ? p.step : 50, out: number[] = [];
  for (let x = p.min_value; x <= p.max_value + 1e-9; x += st) out.push(Math.round(x * 100) / 100);
  if (out[out.length - 1] !== p.max_value) out.push(p.max_value);
  return out;
}
/** an even spread of n points from the full grid, always with both corners */
function spread(axes: { key: string; vals: number[] }[], n: number): Record<string, number>[] {
  const total = axes.reduce((a, x) => a * x.vals.length, 1);
  const pick = new Set<number>([0, total - 1]);
  for (let i = 1; pick.size < Math.min(n, total); i++) pick.add(Math.floor((i * total) / (n + 1)) % total);
  return [...pick].map((idx) => {
    const o: Record<string, number> = {};
    for (const a of axes) { o[a.key] = a.vals[idx % a.vals.length]; idx = Math.floor(idx / a.vals.length); }
    return o;
  });
}
const median = (xs: number[]) => { if (!xs.length) return 0; const s = [...xs].sort((a, b) => a - b); return s[Math.floor(s.length / 2)]; };
const p95 = (xs: number[]) => { if (!xs.length) return 0; const s = [...xs].sort((a, b) => a - b); return s[Math.min(s.length - 1, Math.floor(s.length * 0.95))]; };

const t0 = now();
const [library, meta] = await Promise.all([get<Row[]>('/api/skus'), get<Meta>('/api/meta')]);
const live = library.filter((r) => r.status === 'current' && r.current_version_id && (!ONLY || r.code.startsWith(ONLY)));
const finishOf = Object.fromEntries(meta.shades.map((s) => [s.code, s.finish_code]));
const rows: Record<string, unknown>[] = [];
const allBuild: number[] = [], allCost: number[] = [];
let fetchMs = 0;

for (const r of live) {
  const f0 = now();
  const b = await get<{ version: VersionFull }>(`/api/skus/${r.id}?version=${r.current_version_id}`);
  fetchMs += now() - f0;
  const v = b.version;
  const defs = (v.parameters ?? []) as Parameter[];
  const axes = defs.filter((p) => SIZE.includes(p.key) && p.type === 'number' && p.min_value != null && p.max_value != null && p.max_value > p.min_value)
    .map((p) => ({ key: p.key, vals: steps(p) }));
  const grid = axes.reduce((a, x) => a * x.vals.length, 1);
  const options = defs.filter((p) => p.type === 'enum' || p.type === 'boolean').reduce((a, p) => a + (p.type === 'boolean' ? 2 : (p.options ?? []).length), 0);
  const finishes = Math.max(1, ...((v.slots ?? []).map((s) => (s.options ?? []).length)));
  const row: Record<string, unknown> = { code: r.code, kind: r.kind, category: r.category_code, axes: axes.map((a) => `${a.key}:${a.vals.length}`).join(' '), grid, options, finishes, cities: HL_CITIES.length };

  // build: defaults, then a spread of the grid
  const builds: number[] = [];
  let ir: ReturnType<typeof buildGeometry> = null;
  try { const s = now(); ir = buildGeometry(v); builds.push(now() - s); } catch (e) { row.error = `build: ${(e as Error).message.slice(0, 80)}`; }
  if (ir && axes.length) for (const o of spread(axes, SAMPLE_BUILDS)) {
    try { const s = now(); buildGeometry(v, o as Record<string, ParamValue>); builds.push(now() - s); } catch { /* counted by v1's own check */ }
  }
  // cut list, drilling, costing at up to 8 sizes
  const costs: number[] = [], parts: number[] = [];
  if (ir && hasCutList(ir)) {
    const vb = withBoardDefaults(v, finishOf);
    const ctx = cutListContext(meta, vb.slots, {}, vb.hardware);
    const pts = axes.length ? spread(axes, SAMPLE_COSTS) : [{}];
    for (const o of pts) {
      try {
        const s = now();
        const cir = buildGeometry(vb, o as Record<string, ParamValue>);
        if (!cir) continue;
        const cl = cutList(cir, ctx);
        const d = drilling(cir);
        costSku(cir, cl, d, MARKET_RATES, { mount: vb.mount });
        costs.push(now() - s);
        parts.push(cl.panels.length);
      } catch { /* counted by v1's own check */ }
    }
  }
  const build = median(builds), cost = median(costs);
  allBuild.push(...builds); allCost.push(...costs);
  // v2's item check, estimated from the measured steps
  const perSize = cost || build;                       // quantities once per size: the full chain where there is a cut list
  const combos = grid * finishes * HL_CITIES.length;
  Object.assign(row, {
    build_ms: +build.toFixed(3), build_p95_ms: +p95(builds).toFixed(3), cost_chain_ms: +cost.toFixed(3), panels: median(parts),
    est_item_check_v2_ms: Math.round(grid * perSize + combos * 0.002),          // a rate lookup per finish x city, taken as 2 µs
    est_item_check_upper_ms: Math.round(combos * perSize),                       // every combination re-costed
  });
  rows.push(row);
}

const sum = (k: string) => rows.reduce((a, r) => a + (Number(r[k]) || 0), 0);
const byKind = new Map<string, Record<string, unknown>[]>();
for (const r of rows) byKind.set(String(r.kind), [...(byKind.get(String(r.kind)) ?? []), r]);
const summary = {
  at: new Date().toISOString(), skus: rows.length, cities: HL_CITIES.length, fetch_s: +(fetchMs / 1000).toFixed(1), total_s: +((now() - t0) / 1000).toFixed(1),
  build_ms: { median: +median(allBuild).toFixed(3), p95: +p95(allBuild).toFixed(3), samples: allBuild.length },
  cost_chain_ms: { median: +median(allCost).toFixed(3), p95: +p95(allCost).toFixed(3), samples: allCost.length },
  grid: { total_sizes: sum('grid'), max: Math.max(...rows.map((r) => Number(r.grid))), combos_with_finish_and_city: rows.reduce((a, r) => a + Number(r.grid) * Number(r.finishes) * HL_CITIES.length, 0) },
  est_catalogue_check_v2_s: +(sum('est_item_check_v2_ms') / 1000).toFixed(1),
  est_catalogue_check_upper_s: +(sum('est_item_check_upper_ms') / 1000).toFixed(1),
  by_kind: Object.fromEntries([...byKind].map(([k, rs]) => [k, {
    skus: rs.length, median_grid: median(rs.map((r) => Number(r.grid))), max_grid: Math.max(...rs.map((r) => Number(r.grid))),
    median_build_ms: +median(rs.map((r) => Number(r.build_ms))).toFixed(3), median_cost_chain_ms: +median(rs.map((r) => Number(r.cost_chain_ms))).toFixed(3),
    median_item_check_v2_ms: median(rs.map((r) => Number(r.est_item_check_v2_ms))), max_item_check_v2_ms: Math.max(...rs.map((r) => Number(r.est_item_check_v2_ms))),
  }])),
  slowest_item_checks_v2: [...rows].sort((a, b) => Number(b.est_item_check_v2_ms) - Number(a.est_item_check_v2_ms)).slice(0, 10)
    .map((r) => ({ code: r.code, grid: r.grid, finishes: r.finishes, est_ms: r.est_item_check_v2_ms })),
};
fs.writeFileSync(OUT, JSON.stringify({ summary, rows }, null, 1));
console.log(JSON.stringify(summary, null, 1));
