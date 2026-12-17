// Stage N1: the masters HomeLane's modules use, crosswalked to V2 through its API, and the new ones proposed as one
// change set of masters (PD, 6 Nov 2026). Writes crosswalk.sqlite, n1.md and shade-merges.csv beside the stage.
// Proposes only on a copy unless told otherwise: a server on a copy of the store, by V2_API (default :4199).
//   npm run nucleus:masters                     the crosswalk only
//   npm run nucleus:masters -- --propose        and the set proposed and checked on the copy
//   npm run nucleus:masters -- --trial          and on the copy: approved by a test person, published, undone
import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { crosswalk, openStage, type ShadeMatch, type ShadeRow, type V2Master, type XRow } from '@v2/nucleus';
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
const source = `Nucleus ${manifest.id}`;
const t0 = performance.now();
const v2 = await call<V2Master[]>('/api/masters');
const match = async (rows: ShadeRow[]): Promise<ShadeMatch[]> => {
  if (!rows.length) return [];
  const plan = await call<{ card: (ShadeRow & ShadeMatch)[] }>('/api/sets/preview', { kind: 'shades', spec: { source, rows } });
  return plan.card.map((c) => ({ row: c.row, state: c.state, code: c.code, why: c.why, data: c.data }));
};
const x = await crosswalk(stage, decisions, v2, match, { source });

// write it beside the stage
const out = path.join(dir, 'crosswalk.tmp.sqlite');
fs.rmSync(out, { force: true });
const w = new DatabaseSync(out);
w.exec('pragma journal_mode = off; create table xwalk (kind, nucleus, name, state, v2, rule, detail); create table proposed (kind, code, name, why, data);');
w.exec('begin');
const ins = w.prepare('insert into xwalk values (?, ?, ?, ?, ?, ?, ?)');
for (const r of x.rows) ins.run(r.kind, r.nucleus, r.name, r.state, r.v2, r.rule, r.detail);
const insP = w.prepare('insert into proposed values (?, ?, ?, ?, ?)');
for (const a of x.add) insP.run(a.kind, a.code, String(a.data.name), a.why, JSON.stringify(a.data));
w.exec('commit');
w.close();
fs.renameSync(out, path.join(dir, 'crosswalk.sqlite'));

// the shade merges, for PD's review: every V2 shade that more than one Nucleus row crosses to
const byCode = new Map<string, XRow[]>();
for (const r of x.rows) if (r.kind === 'shade' && r.v2) byCode.set(r.v2, [...(byCode.get(r.v2) ?? []), r]);
const shadeRow = new Map((stage.prepare('select s.FTSSID, s.Make, s.MfgCode, f.Name as ft from finishtypeseriesshades s left join finishtypeseries fs on fs.FTSID = s.FTSID left join finishtypes f on f.FTID = fs.FTID').all() as Record<string, any>[]).map((s) => [String(s.FTSSID), s]));
const csv = ['v2_shade,state,nucleus_shade,name,maker,maker_code,nucleus_finish_type,why'];
const q = (s: unknown) => `"${String(s ?? '').replace(/"/g, '""')}"`;
let merged = 0;
for (const [code, rs] of [...byCode].sort()) {
  if (rs.length < 2) continue;
  merged++;
  for (const r of rs) { const s = shadeRow.get(r.nucleus); csv.push([code, r.state, r.nucleus, r.name, s?.Make, s?.MfgCode, s?.ft, r.detail].map(q).join(',')); }
}
fs.writeFileSync(path.join(dir, 'shade-merges.csv'), csv.join('\n') + '\n');

// the tally
const tally = new Map<string, Map<string, number>>();
for (const r of x.rows) { const k = tally.get(r.kind) ?? new Map(); k.set(r.state, (k.get(r.state) ?? 0) + 1); tally.set(r.kind, k); }
const byRule = new Map<string, number>();
for (const r of x.rows) byRule.set(`${r.kind} ${r.state} ${r.rule}`, (byRule.get(`${r.kind} ${r.state} ${r.rule}`) ?? 0) + 1);
const newBy = new Map<string, number>();
for (const a of x.add) newBy.set(a.kind, (newBy.get(a.kind) ?? 0) + 1);
const lines = [
  `# Nucleus ingest N1: the masters on ${manifest.id}`, '',
  `HomeLane's ${x.used.modules} modules use ${x.used.finishes} finish types, ${x.used.boards} boards, ${x.used.kits} hardware kits of ${x.used.parts} parts, and ${x.used.shades} shade rows. ${Math.round(performance.now() - t0)} ms against ${API}.`, '',
  '| Kind | ' + ['known', 'new', 'later', 'left-out', 'held', 'agent'].join(' | ') + ' |', '|---|---|---|---|---|---|---|',
  ...[...tally].map(([k, m]) => `| ${k} | ${['known', 'new', 'later', 'left-out', 'held', 'agent'].map((s) => m.get(s) ?? 0).join(' | ')} |`), '',
  `To propose: ${x.add.length} new masters (${[...newBy].map(([k, v]) => `${v} ${k}`).join(', ')}). ${merged} V2 shades stand for more than one Nucleus row (shade-merges.csv).`, '',
  '| Kind, state, rule | Rows |', '|---|---|', ...[...byRule].sort().map(([k, v]) => `| ${k} | ${v} |`),
];
fs.writeFileSync(path.join(dir, 'n1.md'), lines.join('\n') + '\n');
console.log(lines.slice(0, 14).join('\n'));

if (propose) {
  const set = await call<{ set: number; items: number; title: string }>('/api/sets', { kind: 'masters', spec: { source, add: x.add }, reason: `Nucleus ingest N1: the masters HomeLane's modules use (${manifest.id})`, evidence: source });
  const check = await call<{ pass: number; fail: { code: string; stops: string[] }[] }>(`/api/sets/${set.set}/check`, {});
  console.log(`\nchange set #${set.set}: ${set.title}; check ${check.pass} pass, ${check.fail.length} fail${check.fail.length ? `: ${check.fail.slice(0, 5).map((f) => `${f.code} ${f.stops[0]}`).join('; ')}` : ''}`);
  if (trial) {
    const before = v2.length;
    await call(`/api/sets/${set.set}/approve`, { reason: 'trial on a copy' }, 'Test approver (copy)');
    const pub = await call<{ change: number; items: number }>(`/api/sets/${set.set}/publish`, {}, 'Test approver (copy)');
    const after = (await call<V2Master[]>('/api/masters')).length;
    await call(`/api/changes/${pub.change}/undo`, { reason: 'trial on a copy' }, 'Test approver (copy)');
    const back = (await call<V2Master[]>('/api/masters')).length;
    console.log(`trial on the copy: ${before} masters, ${after} published (+${after - before}), ${back} after undo`);
  }
}
