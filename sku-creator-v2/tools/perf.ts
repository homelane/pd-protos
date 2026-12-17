// How fast V2 answers at the size it holds (PD, 7 Nov 2026: "we'll determine based on actual performance in the local
// itself" whether to move from PGlite to Postgres sooner). Reads only, against any running V2 (V2_API, its token
// V2_TOKEN_FILE): every item listed, the Module Platform's listing, one item configured at a time (median and 95th
// percentile over a sample of each kind), SpaceCraft's patch built and its size, and the store's size on disk. Written
// to tools/.perf/<date>.json and printed.
//   npx tsx tools/perf.ts                     against :4192
//   V2_API=http://127.0.0.1:4199 V2_TOKEN_FILE=<copy>/token V2_STORE=<copy>/store npx tsx tools/perf.ts
import fs from 'node:fs';
import path from 'node:path';
import { execSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const API = process.env.V2_API ?? 'http://127.0.0.1:4192';
const TOKEN = fs.readFileSync(process.env.V2_TOKEN_FILE ?? path.join(ROOT, '.data/token'), 'utf8').trim();
const STORE = process.env.V2_STORE ?? path.join(ROOT, '.data/store');
const SAMPLE = Number(process.env.PERF_SAMPLE ?? 20);
const H = { authorization: `Bearer ${TOKEN}` };

async function timed<T>(what: string, f: () => Promise<T>): Promise<{ ms: number; out: T }> { const t = performance.now(); const out = await f(); return { ms: Math.round(performance.now() - t), out }; }
const get = async (p: string) => { const r = await fetch(API + p, { headers: H, signal: AbortSignal.timeout(1_800_000) }); const b = Buffer.from(await r.arrayBuffer()); if (!r.ok) throw new Error(`${p}: ${r.status}`); return b; };
const pct = (xs: number[], q: number) => { const s = [...xs].sort((a, b) => a - b); return s[Math.min(s.length - 1, Math.floor(q * s.length))] ?? null; };

const at = new Date().toISOString();
const res: Record<string, unknown> = { at, api: API };
const items = await timed('items', () => get('/api/items'));
const rows = (JSON.parse(items.out.toString()) as { rows: { sku_id: string; code: string; kind: string | null }[] }).rows;
res.items = { count: rows.length, ms: items.ms, kb: Math.round(items.out.length / 1024) };
const plat = await timed('platform', () => get('/api/platform'));
res.platform = { ms: plat.ms, kb: Math.round(plat.out.length / 1024) };
// one item at a time, a sample of each kind (a Nucleus module, a store item, the rest)
const kinds = new Map<string, typeof rows>();
for (const r of rows) { const k = r.kind === 'nucleus.module@1' ? 'nucleus module' : /^HLS-/.test(r.code) ? 'store item' : 'other'; kinds.set(k, [...(kinds.get(k) ?? []), r]); }
const configure: Record<string, unknown> = {};
for (const [k, xs] of kinds) {
  const ms: number[] = [];
  for (let i = 0; i < Math.min(SAMPLE, xs.length); i++) { const r = xs[Math.floor((i * xs.length) / Math.min(SAMPLE, xs.length))]; ms.push((await timed('c', () => get(`/api/items/${encodeURIComponent(r.sku_id)}/configure`))).ms); }
  configure[k] = { of: xs.length, sampled: ms.length, p50_ms: pct(ms, 0.5), p95_ms: pct(ms, 0.95), max_ms: Math.max(...ms) };
}
res.configure = configure;
const status = await timed('spacecraft', () => get('/spacecraft/status'));
const patch = await timed('patch', () => get('/spacecraft/patch.js'));
res.spacecraft = { build_ms: status.ms, patch_mb: +(patch.out.length / 1e6).toFixed(1), entries: (JSON.parse(status.out.toString()).entries ?? []).length };
try { res.store_mb = Math.round(Number(execSync(`du -sk "${STORE}"`).toString().split('\t')[0]) / 1024); } catch { res.store_mb = null; }
fs.mkdirSync(path.join(ROOT, 'tools/.perf'), { recursive: true });
fs.writeFileSync(path.join(ROOT, 'tools/.perf', `${at.slice(0, 16).replace(/[:T]/g, '-')}.json`), JSON.stringify(res, null, 1));
console.log(JSON.stringify(res, null, 1));
