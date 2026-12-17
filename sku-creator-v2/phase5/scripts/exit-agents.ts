// Phase 5's exit test (docs/v2-architecture.md): a new module and a new fixed item each go from source to SpaceCraft in
// 5 minutes or less, timed, on 10 real cases (phase5/cases.json: HomeLane's own drawings and sheets, 5 modules for the
// Engineer, 5 fixed pieces for the Librarian). On a copy of v2's store (phase5/work/, thrown away after), with v2's
// server on a free port and SpaceCraft v3 (:5199) open on it in the release gate's headless Chrome (?catalogue=v2).
// For each case: the agent runs on the source's pages and drafts; the Checker checks and grades it at once; a person
// approves and publishes (here at once: a person's review is not timed); SpaceCraft hears it on the feed and has it after
// Reload. Each draft is scored against what a person reads on the same pages. Real Claude, V2's own key; what it spends
// goes in the ledger the caps are checked against (PD's $20 for phase 5).
//   npm run phase5:exit                 the 10 cases on real Claude (about $3 to $8)
//   npm run phase5:exit -- --scripted   the same path with canned agents, no Claude: proves the harness and SpaceCraft
//   npm run phase5:exit -- --only bar-base-2,splendour-ottoman
import fs from 'node:fs';
import path from 'node:path';
import type Anthropic from '@anthropic-ai/sdk';
import { hasKey, scripted, spent, type ModelPort } from '@v2/agents';
import { Store } from '@v2/store';
import { createServer } from '../../packages/server/src/server.ts';
import { spacecraftRoutes } from '../../packages/server/src/spacecraft.ts';
import { copyStore, ROOT, STORE_DIR } from '../../phase2/scripts/lib.ts';
const { launch } = await import(path.resolve(ROOT, '../tools/release/chrome.mjs')) as { launch: (o: { profile: string; width?: number; height?: number }) => Promise<{ go(u: string): Promise<void>; eval<T = unknown>(x: string): Promise<T>; until<T = unknown>(x: string, o?: { timeoutMs?: number; every?: number }): Promise<T | null>; shot(f: string): Promise<string>; close(): Promise<void>; errors: string[] }> };

const SCRIPTED = process.argv.includes('--scripted');
const ONLY = process.argv.includes('--only') ? process.argv[process.argv.indexOf('--only') + 1].split(',') : null;
const SC = process.env.SC_URL ?? 'http://localhost:5199';
const HL = path.join(process.env.HOME!, 'Downloads/HLCatalog');
const WORK = path.join(ROOT, 'phase5/work'), OUT = path.join(ROOT, 'phase5/results');
const PERSON = 'a person (exit test)';
const LIMIT_S = 300;
interface Case { id: string; agent: 'engineer' | 'librarian'; file: string; pages: string; ask: string; expect: Record<string, unknown> }
const spec = JSON.parse(fs.readFileSync(path.join(ROOT, 'phase5/cases.json'), 'utf8')) as { root: string; cases: Case[] };
const cases = spec.cases.filter((c) => !ONLY || ONLY.includes(c.id));

if (!SCRIPTED && !hasKey()) throw new Error("no Claude key for V2's agents: put ANTHROPIC_API_KEY=... in ~/.protos/sku-creator-v2.env (or run with --scripted)");
if (fs.existsSync(`${STORE_DIR}.lock`)) {
  const pid = Number(fs.readFileSync(`${STORE_DIR}.lock`, 'utf8'));
  let alive = false;
  try { process.kill(pid, 0); alive = true; } catch { /* gone */ }
  if (alive) throw new Error(`v2's store is open in process ${pid} (its server?): stop it first, the test runs on a copy`);
  await (await Store.open(STORE_DIR)).close();
}
if (!(await fetch(`${SC}/editor.html`).then((r) => r.ok).catch(() => false))) throw new Error(`SpaceCraft is not up at ${SC}: npm run up`);
for (const c of cases) if (!fs.existsSync(path.join(HL, spec.root, c.file))) throw new Error(`${c.id}: no ${c.file}`);

fs.rmSync(WORK, { recursive: true, force: true });
// a copy of V2's store: its Postgres cloned (dropped on close), or its PGlite folder copied
const store = await copyStore(path.join(WORK, 'store'));
const TOKEN = 'exit-test';
const spentBefore = spent().total;

// --scripted: each case's agent is a canned one that drafts from a fixed family (no Claude, nothing spent); since the
// HomeLane Store came in (7 Nov 2026) a piece is made from the store's own Milan wing chair or Regal ottoman
const CANNED: Record<string, { from: string; draft: (sku: string) => Record<string, unknown> }> = {
  'bar-base-2': { from: 'B2S', draft: (s) => ({ from_sku: s, code: 'BAR-B2GS-RP', name: 'Bar base 2 glass shutter, rail profile', params: { width_mm: { default_value: 900 } }, evidence: [{ field: 'code', source: 'scripted' }], reason: 'scripted' }) },
  'bar-wall-2': { from: 'W2S', draft: (s) => ({ from_sku: s, code: 'BAR-W2GS-RP', name: 'Bar wall 2 glass shutter, rail profile', params: { width_mm: { default_value: 800 } }, evidence: [{ field: 'code', source: 'scripted' }], reason: 'scripted' }) },
  'bar-tall-2': { from: 'T2AGS-S', draft: (s) => ({ from_sku: s, code: 'BAR-T2GS-RP', name: 'Bar tall 2 glass shutter, rail profile', params: { width_mm: { default_value: 800 } }, evidence: [{ field: 'code', source: 'scripted' }], reason: 'scripted' }) },
  'float-suspended-3dr': { from: 'B3DR', draft: (s) => ({ from_sku: s, code: 'FK-SB3DR', name: 'Float kitchen suspended base 3 drawer', module: { flags: { suspended: true, legs: false } }, evidence: [{ field: 'module.flags', source: 'scripted' }], reason: 'scripted' }) },
  'aalaya-shutter-d3b': { from: 'B2S', draft: (s) => ({ from_sku: s, code: 'AALAYA-SU', name: 'Aalaya puja shutter unit', params: { width_mm: { min_value: 650, max_value: 950, step: 150, default_value: 800 }, depth_mm: { min_value: 475, max_value: 475, default_value: 475 } }, evidence: [{ field: 'params.width_mm', source: 'scripted' }], reason: 'scripted' }) },
  'splendour-wing-chair': { from: 'HLS-FUR-0101-000113-001', draft: (s) => ({ from_sku: s, code: 'HL-CHAIR-SPLENDOUR-WING', name: 'Splendour wing chair', size: { width_mm: 690, depth_mm: 790, height_mm: 1040 }, cost: { mrp: 20000, source: 'scripted' }, evidence: [{ field: 'size', source: 'scripted' }], reason: 'scripted' }) },
  'splendour-ottoman': { from: 'HLS-FUR-0101-000115-024', draft: (s) => ({ from_sku: s, code: 'HL-SOFA-SPLENDOUR-OTTOMAN', name: 'Splendour ottoman', size: { width_mm: 560, depth_mm: 520, height_mm: 430 }, cost: { mrp: 10000, source: 'scripted' }, evidence: [{ field: 'size', source: 'scripted' }], reason: 'scripted' }) },
  'milan-wing-chair': { from: 'HLS-FUR-0101-000113-001', draft: (s) => ({ from_sku: s, code: 'HL-CHAIR-MILAN-WING', name: 'Milan wing chair', cost: { mrp: 18000, source: 'scripted' }, evidence: [{ field: 'size', source: 'the family', assumed: true }], reason: 'scripted' }) },
  'oasis-wing-chair': { from: 'HLS-FUR-0101-000113-001', draft: (s) => ({ from_sku: s, code: 'HL-CHAIR-OASIS-WING', name: 'Oasis wing chair', cost: { mrp: 20000, source: 'scripted' }, evidence: [{ field: 'size', source: 'the family', assumed: true }], reason: 'scripted' }) },
  'oasis-ottoman': { from: 'HLS-FUR-0101-000115-024', draft: (s) => ({ from_sku: s, code: 'HL-SOFA-OASIS-OTTOMAN', name: 'Oasis ottoman', cost: { mrp: 10000, source: 'scripted' }, evidence: [{ field: 'size', source: 'the family', assumed: true }], reason: 'scripted' }) },
};
let canned: (ModelPort & { seen: unknown[] }) | null = null;
const tu = (name: string, input: Record<string, unknown>) => ({ type: 'tool_use', id: `tu_${name}_${Date.now()}`, name, input }) as Anthropic.Beta.BetaToolUseBlock;
const skuOf = async (code: string) => ((await api<{ rows: { code: string; sku_id: string }[] }>('/api/items')).rows.find((r) => r.code === code))?.sku_id;
const app = createServer({
  store, token: TOKEN, routes: await spacecraftRoutes(store), web: path.join(ROOT, 'packages/web/dist'), media: path.join(path.dirname(STORE_DIR), 'media'),
  ...(SCRIPTED ? { model: () => canned } : {}),
});
const V2 = `http://127.0.0.1:${await app.listen()}`;
async function api<T>(p: string, body?: Record<string, unknown>): Promise<T> {
  const r = await fetch(V2 + p, body ? { method: 'POST', headers: { 'content-type': 'application/json', authorization: `Bearer ${TOKEN}` }, body: JSON.stringify({ by: PERSON, ...body }) } : { headers: { authorization: `Bearer ${TOKEN}` } });
  const j = await r.json();
  if (!r.ok) throw new Error(`${p}: ${JSON.stringify(j)}`);
  return j as T;
}
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** How a draft reads against what a person reads on the same pages. */
async function score(c: Case, sku: string, version: string, proposal: { evidence?: { field: string; assumed?: boolean }[] | null }) {
  const d = await api<{ item: { module?: { flags: Record<string, boolean>; fronts: { name: string; type: string }[] }; parameters: { key: string; min_value?: number; max_value?: number; default_value: unknown }[]; size?: { width_mm: number | null; depth_mm: number | null; height_mm: number | null }; pricing?: { mrp?: number } } }>(`/api/items/${encodeURIComponent(sku)}?version=${encodeURIComponent(version)}`);
  const it = d.item, e = c.expect, checks: { what: string; ok: boolean; got: unknown; want: unknown }[] = [];
  const near = (a: number | null | undefined, b: number) => a != null && Math.abs(a - b) <= Math.max(10, b * 0.02);
  const fronts = it.module?.fronts ?? [];
  const count = (k: string) => fronts.filter((f) => (k === 'glass' ? /G/.test(f.type) || /glass/i.test(f.name) : k === 'drawer' ? /^DF/.test(f.type) || /drawer/i.test(f.name) : /shutter/i.test(f.name) || /^A?PS/.test(f.type))).length;
  if (e.kind) { const got = it.module?.flags.wall ? 'wall' : it.module?.flags.tall ? 'tall' : it.module ? 'base' : null; checks.push({ what: 'kind of unit', ok: got === e.kind, got, want: e.kind }); }
  if (e.suspended) checks.push({ what: 'suspended', ok: !!it.module?.flags.suspended, got: !!it.module?.flags.suspended, want: true });
  for (const [k, n] of Object.entries((e.fronts ?? {}) as Record<string, number>)) checks.push({ what: `${k} fronts`, ok: count(k) === n, got: count(k), want: n });
  for (const k of (e.not ?? []) as string[]) checks.push({ what: `no ${k}`, ok: count(k) === 0, got: count(k), want: 0 });
  const param = (k: string) => it.parameters.find((p) => p.key === k);
  for (const k of ['width_mm', 'height_mm', 'depth_mm']) {
    const want = e[k] as number | { min: number; max: number; default: number } | undefined;
    if (want == null) continue;
    const p = param(k);
    if (typeof want === 'number') checks.push({ what: k, ok: near(Number(p?.default_value), want), got: p?.default_value, want });
    else checks.push({ what: `${k} least, most, default`, ok: near(p?.min_value, want.min) && near(p?.max_value, want.max) && near(Number(p?.default_value), want.default), got: [p?.min_value, p?.max_value, p?.default_value], want: [want.min, want.max, want.default] });
  }
  if (e.size_mm) { const [w, dd, h] = e.size_mm as number[]; const s = it.size; checks.push({ what: 'size W x D x H', ok: near(s?.width_mm, w) && near(s?.depth_mm, dd) && near(s?.height_mm, h), got: s && [s.width_mm, s.depth_mm, s.height_mm], want: [w, dd, h] }); }
  if (e.mrp) checks.push({ what: 'MRP', ok: it.pricing?.mrp === e.mrp, got: it.pricing?.mrp, want: e.mrp });
  if (e.size_assumed) { const ev = (proposal.evidence ?? []).filter((x) => /size|width|depth|height/.test(x.field)); const ok = !ev.length || ev.every((x) => x.assumed); checks.push({ what: 'a size the sheet does not give is marked assumed', ok, got: ev.map((x) => `${x.field}${x.assumed ? ' (assumed)' : ''}`), want: 'assumed or not set' }); }
  return { checks, right: checks.filter((x) => x.ok).length, of: checks.length };
}

const page = await launch({ profile: path.join(WORK, 'chrome'), width: 1440, height: 900 });
const URL = `${SC}/editor.html?catalogue=v2&v2=${encodeURIComponent(V2)}`;
const results: Record<string, unknown>[] = [];
try {
  await page.go(URL);
  if (!(await page.until(`!!(window.SCV2 && window.HL_MODE && typeof MODULES!=='undefined')`, { timeoutMs: 60000 }))) throw new Error(`SpaceCraft did not load on v2: ${page.errors.slice(0, 3).join(' | ')}`);
  for (const c of cases) {
    const r: Record<string, unknown> = { id: c.id, agent: c.agent, source: `${path.basename(c.file)}, pages ${c.pages}` };
    results.push(r);
    try {
      if (SCRIPTED) {
        const k = CANNED[c.id], from = await skuOf(k.from);
        if (!from) throw new Error(`no ${k.from} to make it from`);
        canned = scripted([
          () => ({ stop_reason: 'tool_use', content: [tu('draft_item', k.draft(from))] }),
          (p) => { const m = p.messages[p.messages.length - 1]; const res = JSON.parse(String((m.content as Anthropic.Beta.BetaToolResultBlockParam[])[0].content)); return { stop_reason: 'tool_use', content: [tu('finish', { proposal: res.proposal ?? null, summary: 'scripted' })] }; },
        ]);
      }
      const t0 = performance.now();
      const { run } = await api<{ run: number }>('/api/agents/run', { agent: c.agent, source: { path: path.join(HL, spec.root, c.file), pages: c.pages, title: path.basename(c.file) }, ask: c.ask });
      let done: { run: { state: string; cost_usd: number; turns: number; error: string | null; result: { proposal?: number | null; summary?: string } | null }; proposals: { id: number; sku_id: string; version_id: string; code: string; state: string; risk: string | null; findings: string[] | null; evidence: { field: string; assumed?: boolean }[] | null; check_result: { ok: boolean; stops: string[] } | null }[] };
      for (;;) { done = await api(`/api/agents/runs/${run}`); if (done.run.state !== 'running') break; if (performance.now() - t0 > LIMIT_S * 1000) throw new Error('the agent ran past 5 minutes'); await sleep(500); }
      const tAgent = performance.now();
      Object.assign(r, { run, state: done.run.state, turns: done.run.turns, cost_usd: +done.run.cost_usd.toFixed(4), summary: done.run.result?.summary, error: done.run.error });
      const p = done.proposals.find((x) => x.id === done.run.result?.proposal) ?? done.proposals.filter((x) => x.state === 'checked').at(-1);
      if (!p) throw new Error(`no draft: ${done.run.error ?? done.run.result?.summary ?? 'it drafted nothing'}`);
      Object.assign(r, { code: p.code, proposal: p.id, risk: p.risk, findings: p.findings, check_ok: p.check_result?.ok ?? null });
      if (!p.check_result?.ok) throw new Error(`the check stops it: ${p.check_result?.stops.slice(0, 3).join('; ')}`);
      // a new module is checked in by the core design team first (PD, 7 Nov 2026), by someone who did not make it
      const approve = () => api(`/api/proposals/${p.id}/approve`, { reason: 'the exit test: a person\'s yes, not timed' });
      await approve().catch(async (e: Error) => { if (!/check-in/.test(e.message)) throw e; await api(`/api/proposals/${p.id}/checkin`, { by: 'core design (exit test)', reason: 'the exit test' }); await approve(); });
      const tApproved = performance.now();
      await api(`/api/proposals/${p.id}/publish`, { reason: 'the exit test' });
      const tPublished = performance.now();
      // SpaceCraft hears it, and has it after Reload: a module in its palette, a piece in its furniture
      const heard = await page.until<string>(`(document.getElementById('scCatNotice')||{dataset:{}}).dataset.v2`, { timeoutMs: 60000, every: 100 });
      if (!heard?.includes(p.code)) throw new Error('SpaceCraft did not hear it on the feed within a minute');
      await page.go(URL);
      const fid = `hlf_${p.code.toLowerCase().replace(/[^a-z0-9]+/g, '_')}`, mid = `hl_${p.code.toLowerCase().replace(/[^a-z0-9]+/g, '_')}`;
      const there = await page.until<{ kind: string; price: number }>(`(function(){ if(!window.SCV2) return null; var m=typeof MODULES!=='undefined' && MODULES[${JSON.stringify(mid)}]; if(m && MOD_ORDER.includes(${JSON.stringify(mid)})) return { kind:'module', price: HL_PRICE(m, m.wFt, m.heightFt, m.depthFt, null).price };
        var meta=(typeof SKU_META!=='undefined') ? SKU_META : window.SKU_META, f=meta && meta[${JSON.stringify(fid)}]; return f ? { kind:'furniture', price: f.p } : null; })()`, { timeoutMs: 60000, every: 100 });
      const tIn = performance.now();
      if (!there) {
        const inPage = await page.eval<unknown>(`(function(){ var c=window.HL_CATALOGUE||{}; return { in_furniture: (c.furniture||[]).filter(function(x){ return x.code===${JSON.stringify(p.code)}; }).map(function(x){ return x.id; }), in_meta: Object.keys((typeof SKU_META!=='undefined' ? SKU_META : window.SKU_META)||{}).filter(function(k){ return k.indexOf(${JSON.stringify(fid)})===0; }), v2: !!window.SCV2 }; })()`).catch((e) => String(e));
        throw new Error(`${p.code} did not reach SpaceCraft: ${(await api<{ not_sent: { code: string; why: string }[] }>('/spacecraft/status')).not_sent.map((x) => `${x.code}: ${x.why}`).join('; ') || page.errors.slice(0, 2).join(' | ')} ${JSON.stringify(inPage)}`);
      }
      if (there.kind === 'furniture') { const ok = await page.eval<boolean>(`fetch(((typeof SKU_META!=='undefined') ? SKU_META : window.SKU_META)[${JSON.stringify(fid)}].hl.glb_url).then(function(r){ return r.ok; })`); if (!ok) throw new Error('its model did not load'); }
      const v2price = (await api<{ price: { price: number } }>(`/api/items/${encodeURIComponent(p.sku_id)}`)).price.price;
      const sc = await score(c, p.sku_id, p.version_id, p);
      Object.assign(r, {
        seconds: { agent_and_checker: +((tAgent - t0) / 1000).toFixed(1), publish: +((tPublished - tApproved) / 1000).toFixed(1), to_spacecraft: +((tIn - tPublished) / 1000).toFixed(1), total_without_review: +((tIn - t0 - (tApproved - tAgent)) / 1000).toFixed(1) },
        in_spacecraft: there.kind, price: { v2: v2price, spacecraft: there.price, same: Math.abs(there.price - v2price) <= 1 },
        accuracy: { right: sc.right, of: sc.of, checks: sc.checks },
      });
      r.passed = (r.seconds as { total_without_review: number }).total_without_review <= LIMIT_S && (r.price as { same: boolean }).same;
      await page.shot(path.join(OUT, 'screens', `${c.id}.png`));
    } catch (e) { r.passed = false; r.why = (e as Error).message; }
    console.log(JSON.stringify({ id: r.id, passed: r.passed, why: r.why, seconds: r.seconds, cost_usd: r.cost_usd, accuracy: r.accuracy && `${(r.accuracy as { right: number }).right}/${(r.accuracy as { of: number }).of}`, risk: r.risk }));
  }
  const pass = results.filter((x) => x.passed);
  const out = {
    at: new Date().toISOString(), mode: SCRIPTED ? 'scripted (no Claude)' : 'Claude Opus 5.5, V2\'s key', spacecraft: SC, store_copy_of: STORE_DIR,
    cases: results.length, passed: pass.length,
    seconds: pass.length ? { median: (pass.map((x) => (x.seconds as { total_without_review: number }).total_without_review).sort((a, b) => a - b))[Math.floor(pass.length / 2)], max: Math.max(...pass.map((x) => (x.seconds as { total_without_review: number }).total_without_review)) } : null,
    accuracy: { right: results.reduce((n, x) => n + ((x.accuracy as { right: number } | undefined)?.right ?? 0), 0), of: results.reduce((n, x) => n + ((x.accuracy as { of: number } | undefined)?.of ?? 0), 0) },
    spent_usd: +(spent().total - spentBefore).toFixed(4), spent_in_all_usd: +spent().total.toFixed(4),
    page_errors: page.errors.slice(0, 5), results,
    all_passed: results.length === cases.length && pass.length === cases.length,
  };
  fs.mkdirSync(OUT, { recursive: true });
  fs.writeFileSync(path.join(OUT, SCRIPTED ? 'exit-agents-scripted.json' : 'exit-agents.json'), JSON.stringify(out, null, 1));
  console.log(JSON.stringify({ cases: out.cases, passed: out.passed, seconds: out.seconds, accuracy: out.accuracy, spent_usd: out.spent_usd, spent_in_all_usd: out.spent_in_all_usd, all_passed: out.all_passed }, null, 1));
  if (!out.all_passed) process.exitCode = 1;
} finally {
  await page.close();
  await app.close();
  await store.close();
  fs.rmSync(path.join(WORK, 'store'), { recursive: true, force: true });
  fs.rmSync(path.join(WORK, 'chrome'), { recursive: true, force: true });
}
