// Stage N2: Nucleus's base prices for what HomeLane's modules use, as rate rows in V2's New, as one change (PD,
// 6 Nov 2026). Reads the stage and N1's crosswalk; writes base-rates.csv and n2.md beside the stage. Puts the rows in
// New only on a copy unless told otherwise: a server on a copy of the store, by V2_API (default :4199).
//   npm run nucleus:costs                   the rates only
//   npm run nucleus:costs -- --propose      and into New on the copy, then New's check (what moves against Latest)
//   npm run nucleus:costs -- --trial        and the change undone again
import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { baseRates, openStage } from '@v2/nucleus';
import { ROOT, stageDir } from './lib.ts';

const API = process.env.V2_API ?? 'http://127.0.0.1:4199';
const TOKEN = fs.readFileSync(process.env.V2_TOKEN_FILE ?? path.join(ROOT, '.data/token'), 'utf8').trim();
const BY = 'Nucleus ingest (Claude)';
const propose = process.argv.includes('--propose') || process.argv.includes('--trial'), trial = process.argv.includes('--trial');
if (propose && /:4192\b/.test(API) && !process.argv.includes('--real')) throw new Error("this writes New on V2's own store: run it on a copy (V2_API), or say --real once PD has reviewed the copy");

async function call<T>(p: string, body?: unknown, by = BY): Promise<T> {
  const r = await fetch(API + p, { method: body === undefined ? 'GET' : 'POST', headers: { 'content-type': 'application/json', authorization: `Bearer ${TOKEN}` }, body: body === undefined ? undefined : JSON.stringify({ by, ...(body as object) }) });
  const j = await r.json() as T & { error?: string };
  if (!r.ok) throw new Error(`${p}: ${j.error ?? r.status}`);
  return j;
}

const dir = stageDir();
const { db: stage, manifest } = openStage(dir);
if (!fs.existsSync(path.join(dir, 'crosswalk.sqlite'))) throw new Error('no crosswalk beside the stage: run npm run nucleus:masters first');
const crosswalk = new DatabaseSync(path.join(dir, 'crosswalk.sqlite'), { readOnly: true });
const source = `Nucleus ${manifest.id}, price version ${manifest.latest.pvid} (${manifest.latest.name})`;
const { rows, cases } = baseRates(stage, crosswalk, { source });

const q = (s: unknown) => `"${String(s ?? '').replace(/"/g, '""')}"`;
fs.writeFileSync(path.join(dir, 'base-rates.csv'), ['key,value,unit,city,label,source', ...rows.map((r) => [r.key, r.value, r.unit, r.city, r.label, r.source].map(q).join(','))].join('\n') + '\n');
fs.writeFileSync(path.join(dir, 'base-cases.csv'), ['kind,nucleus,name,state,key,rule,detail', ...cases.map((c) => [c.kind, c.nucleus, c.name, c.state, c.key, c.rule, c.detail].map(q).join(','))].join('\n') + '\n');
const tally = new Map<string, Map<string, number>>();
for (const c of cases) { const m = tally.get(c.kind) ?? new Map(); m.set(c.state, (m.get(c.state) ?? 0) + 1); tally.set(c.kind, m); }
const keys = new Map<string, number>();
for (const r of rows) { const k = r.key.split('.')[1]; keys.set(k, (keys.get(k) ?? 0) + 1); }
const lines = [
  `# Nucleus ingest N2: base prices on ${manifest.id}`, '',
  `${source}. Every rate is for every city: Nucleus's base prices carry none.`, '',
  '| Kind | Priced by a shared rate | Its own row | No usable price |', '|---|---|---|---|',
  ...[...tally].map(([k, m]) => `| ${k} | ${m.get('rate') ?? 0} | ${m.get('exception') ?? 0} | ${m.get('none') ?? 0} |`), '',
  `${cases.filter((c) => c.state !== 'none').length} priced things, ${rows.length} rate rows (${[...keys].map(([k, v]) => `${v} ${k}`).join(', ')}).`,
];
fs.writeFileSync(path.join(dir, 'n2.md'), lines.join('\n') + '\n');
console.log(lines.join('\n'));

if (propose) {
  const put = await call<{ version: string; set: number; same: number }>('/api/costs/bulk', { rows, reason: `Nucleus ingest N2: base prices for what HomeLane's modules use (${manifest.id})`, subject: `${rows.length} Nucleus base prices`, evidence: source });
  const check = await call<{ ok: boolean; summary: { changed: number; items: number; [k: string]: unknown } }>(`/api/versions/${encodeURIComponent(put.version)}/check`, {});
  console.log(`\n${put.version}: ${put.set} rows set (${put.same} already so); its check ${check.ok ? 'passes' : 'stops'}, ${check.summary.changed} item prices move against Latest`);
  if (trial) {
    const ch = (await call<{ id: number; action: string }[]>(`/api/activity?action=cost.bulk&limit=1`))[0];
    const un = await call<{ note?: string }>(`/api/changes/${ch.id}/undo`, { reason: 'trial on a copy' }, 'Test approver (copy)');
    console.log(`trial on the copy: undone, ${un.note ?? JSON.stringify(un)}`);
  }
}
