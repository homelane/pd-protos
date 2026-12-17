// Stage N3: HomeLane's modules as V2 families with their one sizing, and DesignCafe's twins (PD, 6 Nov 2026). Reads the
// stage, its decisions and V2's own Nucleus families through a server's API; drafts each new family's spec and builds
// it with V2's generator at its default size; writes n3.md, families.csv, size-edits.json, specs.json and dc-fold.csv
// beside the stage. The size edits go to V2 as one change set, each family its own edit, on a copy only unless told.
//   npm run nucleus:families                  the families only
//   npm run nucleus:families -- --propose     and the size edits proposed and checked on the copy
//   npm run nucleus:families -- --trial       and approved by a test person, published and undone
import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { getGenerator } from '@v2/geometry';
import { families, openStage, type ModuleSizing, type V2Module } from '@v2/nucleus';
import { ROOT, stageDir } from './lib.ts';

const API = process.env.V2_API ?? 'http://127.0.0.1:4199';
const TOKEN = fs.readFileSync(process.env.V2_TOKEN_FILE ?? path.join(ROOT, '.data/token'), 'utf8').trim();
const BY = 'Nucleus ingest (Claude)';
const propose = process.argv.includes('--propose') || process.argv.includes('--trial'), trial = process.argv.includes('--trial');
if (propose && /:4192\b/.test(API) && !process.argv.includes('--real')) throw new Error("this proposes on V2's own store: run it on a copy (V2_API), or say --real once PD has reviewed the copy");

async function call<T>(p: string, body?: unknown, by = BY): Promise<T> {
  const r = await fetch(API + p, { method: body === undefined ? 'GET' : 'POST', headers: { 'content-type': 'application/json', authorization: `Bearer ${TOKEN}` }, body: body === undefined ? undefined : JSON.stringify({ by, ...(body as object) }) });
  const j = await r.json() as T & { error?: string };
  if (!r.ok) throw new Error(`${p}: ${j.error ?? r.status}`);
  return j;
}

const dir = stageDir();
const { db: stage, manifest } = openStage(dir);
const decisions = new DatabaseSync(path.join(dir, 'decisions.sqlite'), { readOnly: true });
const t0 = performance.now();
// V2's own Nucleus families, with their sizes and specs
type Listed = { sku_id: string; code: string; category: string; kind: string | null };
type Detail = { item: { module: { id: number } & Record<string, unknown>; parameters: { key: string; min_value: number | null; max_value: number | null; step: number | null; default_value: number | null }[] } };
const listed = (await call<{ rows: Listed[] }>('/api/items')).rows.filter((r) => r.kind === 'nucleus.module@1');
const v2: V2Module[] = [];
for (const r of listed) {
  const it = (await call<Detail>(`/api/items/${r.sku_id}`)).item;
  v2.push({ sku_id: r.sku_id, code: r.code, category: r.category, csubtid: Number(it.module.id), module: it.module as never,
    params: Object.fromEntries(it.parameters.filter((p) => /^(width|height|depth)_mm$/.test(p.key)).map((p) => [p.key, { min_value: p.min_value, max_value: p.max_value, step: p.step, default_value: p.default_value as number | null }])) });
}
const f = families(stage, decisions, v2, manifest.id);

// each new family built by V2's generator at its default size: what it can draw today, before construction parity (N4)
const gen = getGenerator('nucleus.module@1')!;
const sizing = new Map((decisions.prepare('select id, sizing from module where sizing is not null').all() as { id: number; sizing: string }[]).map((r) => [Number(r.id), JSON.parse(r.sizing) as ModuleSizing]));
const first = (d: ModuleSizing['W']) => (d.kind === 'grid' ? d.min + Math.round((d.max - d.min) / d.step / 2) * d.step : d.kind === 'list' ? d.values[0] : 600);
const builds = { ok: 0, failed: [] as { code: string; why: string }[], empty: [] as string[] };
for (const d of f.drafts) {
  const s = sizing.get(d.id);
  try {
    const out = gen.build({ dims: {}, params: { width_mm: s ? first(s.W) : 600, height_mm: s ? first(s.H) : 720, depth_mm: s ? first(s.D) : 560 }, spec: d });
    if (!out.parts.length) builds.empty.push(d.code); else builds.ok++;
  } catch (e) { builds.failed.push({ code: d.code, why: (e as Error).message.slice(0, 120) }); }
}

const q = (s: unknown) => `"${String(s ?? '').replace(/"/g, '""')}"`;
fs.writeFileSync(path.join(dir, 'families.csv'), ['nucleus,name,state,family,category,rule,detail', ...f.rows.map((r) => [r.id, r.name, r.state, r.family, r.category, r.rule, r.detail].map(q).join(','))].join('\n') + '\n');
fs.writeFileSync(path.join(dir, 'size-edits.json'), JSON.stringify({ edits: f.edits, held: f.held }, null, 1));
fs.writeFileSync(path.join(dir, 'specs.json'), JSON.stringify(f.drafts));
fs.writeFileSync(path.join(dir, 'spec-checks.json'), JSON.stringify(f.checks.filter((c) => c.diff.length), null, 1));
fs.writeFileSync(path.join(dir, 'builds.json'), JSON.stringify(builds, null, 1));
fs.writeFileSync(path.join(dir, 'dc-fold.csv'), ['nucleus,name,hl_family,same_construction', ...f.dc.map((x) => [x.id, x.name, x.twin, x.same_construction].map(q).join(','))].join('\n') + '\n');
const by = (k: string) => f.rows.filter((r) => r.state === k).length;
const agree = f.checks.filter((c) => !c.diff.length).length;
const diffKinds = new Map<string, number>();
for (const c of f.checks) for (const d of c.diff) { const k = d.split(':')[0].replace(/^front \d+$/, 'a front'); diffKinds.set(k, (diffKinds.get(k) ?? 0) + 1); }
const cats = new Map<string, number>();
for (const r of f.rows) if (r.state === 'new' && r.category) cats.set(r.category, (cats.get(r.category) ?? 0) + 1);
const lines = [
  `# Nucleus ingest N3: families on ${manifest.id}`, '',
  `${f.rows.length} HomeLane modules in or held; V2 holds ${v2.length} Nucleus families on ${new Set(v2.map((v) => v.csubtid)).size} of them. ${Math.round(performance.now() - t0)} ms against ${API}.`, '',
  '| | Families |', '|---|---|',
  `| In V2 already | ${by('known')} |`, `| New | ${by('new')} |`, `| Held | ${by('held')} |`, '',
  `New families by V2 category: ${[...cats].sort((a, b) => b[1] - a[1]).map(([c, n]) => `${c} ${n}`).join(', ')}.`, '',
  `**The drafting checked on V2's own families:** ${agree} of ${f.checks.length} drafted specs say what V2's say${diffKinds.size ? `; where not: ${[...diffKinds].map(([k, n]) => `${k} ${n}`).join(', ')}` : ''}.`, '',
  `**Built by V2's generator at their default size:** ${builds.ok} of ${f.drafts.length} new families${builds.failed.length ? `; ${builds.failed.length} fail (${builds.failed.slice(0, 3).map((x) => `${x.code}: ${x.why}`).join('; ')})` : ''}${builds.empty.length ? `; ${builds.empty.length} build nothing` : ''}.`, '',
  `**Sizes:** ${f.edits.length} of V2's families take Nucleus's sizing (${f.edits.slice(0, 3).map((e) => `${e.code}: ${e.words.join(', ')}`).join('; ')}); ${f.held.length} settings kept as they are (${[...new Set(f.held.map((h) => h.why.split(' (')[1]?.replace(')', '') ?? h.why))].join(', ')}).`, '',
  `**DesignCafe:** ${f.dc.length} modules; ${f.dc.filter((x) => x.twin).length} have a HomeLane twin by name (${f.dc.filter((x) => x.same_construction).length} on the same construction), ${f.dc.filter((x) => !x.twin).length} have none.`,
];
fs.writeFileSync(path.join(dir, 'n3.md'), lines.join('\n') + '\n');
console.log(lines.join('\n'));

if (propose && f.edits.length) {
  const set = await call<{ set: number; items: number; skipped: { code: string; why: string }[]; title: string }>('/api/sets', { kind: 'bulk', spec: { skus: f.edits.map((e) => e.sku_id), edit: {}, edits: Object.fromEntries(f.edits.map((e) => [e.sku_id, { params: e.params }])), title: `Nucleus's sizing (${manifest.id})` }, reason: "Nucleus ingest N3: each family takes Nucleus's sizing, non-standard sizes as standard (PD, 6 Nov 2026)" });
  const check = await call<{ pass: number; no_worse: number; fail: { code: string; stops: string[]; no_worse: boolean }[] }>(`/api/sets/${set.set}/check`, {});
  const worse = check.fail.filter((x) => !x.no_worse);
  console.log(`\nchange set #${set.set}: ${set.items} families (${set.skipped.length} passed over); check ${check.pass} pass, ${check.no_worse} fail today too and no worse, ${worse.length} made worse${worse.length ? `: ${worse.slice(0, 6).map((x) => `${x.code} ${x.stops[0]}`).join('; ')}` : ''}`);
  if (trial) {
    await call(`/api/sets/${set.set}/approve`, { reason: 'trial on a copy' }, 'Test approver (copy)');
    const pub = await call<{ change: number; items: number }>(`/api/sets/${set.set}/publish`, {}, 'Test approver (copy)');
    const un = await call<{ note?: string }>(`/api/changes/${pub.change}/undo`, { reason: 'trial on a copy' }, 'Test approver (copy)');
    console.log(`trial on the copy: ${pub.items} published, then ${un.note ?? 'undone'}`);
  }
}
