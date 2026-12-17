// A unit's own top priced (PD, 15 Nov 2026: "the wooden tops are mostly calibrated and produced separately ... We need to
// keep that in mind"; rule nx.price.own-top): a unit that carries its top in its shutter finish (a TV unit over its
// rippers, an HL Junior side table built as an open box: geometry's ownTopOf) has that top priced as Nucleus prices a
// front. This turns the rule on in New (the Nucleus layer's general:own_top_priced), prices every such item on Latest
// and on New, and publishes New with what moved.
//   npm run nucleus:own-top                  what it would do, on a copy (V2_API, default :4199)
//   npm run nucleus:own-top -- --publish     and publish there (as PD via Claude, his decision of 15 Nov 2026)
//   --real                                   on V2's own store (:4192)
import fs from 'node:fs';
import path from 'node:path';
import { ownTopOf, type ModuleSpec } from '@v2/geometry';
import { ROOT } from './lib.ts';

const arg = (a: string) => process.argv.includes(a);
const publish = arg('--publish'), real = arg('--real');
const API = process.env.V2_API ?? (real ? 'http://127.0.0.1:4192' : 'http://127.0.0.1:4199');
if (publish && /:4192\b/.test(API) && !real) throw new Error("this writes V2's own store: run it on a copy (V2_API), or say --real");
const TOKEN = fs.readFileSync(process.env.V2_TOKEN_FILE ?? path.join(ROOT, '.data/token'), 'utf8').trim();
const BY = 'Nucleus own top (Claude)', APPROVER = 'PD via Claude';
const DECIDED = 'PD, 15 Nov 2026: "the wooden tops are mostly calibrated and produced separately ... We need to keep that in mind" (a unit\'s own top priced as a front; nx.price.own-top)';
async function call<T>(p: string, body?: object, by = BY): Promise<T> {
  const r = await fetch(API + p, { method: body ? 'POST' : 'GET', headers: { 'content-type': 'application/json', authorization: `Bearer ${TOKEN}` }, body: body ? JSON.stringify({ by, ...body }) : undefined });
  const j = await r.json() as T & { error?: string };
  if (!r.ok) throw new Error(`${p}: ${j.error ?? r.status}`);
  return j;
}
type Row = { sku_id: string; code: string; name: string; closed: unknown };

// the live items that carry their own board top
const rows = (await call<{ rows: Row[] }>('/api/items')).rows.filter((r) => !r.closed && !/^HLS-/.test(r.code));
const tops: Row[] = [];
for (let i = 0; i < rows.length; i += 24)
  tops.push(...(await Promise.all(rows.slice(i, i + 24).map(async (r) => {
    const m = (await call<{ version: { geometry?: { module?: ModuleSpec } | null } }>(`/api/items/${encodeURIComponent(r.sku_id)}/version`)).version.geometry?.module;
    return m && ownTopOf(m)?.top === 'board' ? r : null;
  }))).filter((r): r is Row => !!r));
console.log(`${tops.length} live items carry their own top in their shutter finish`);

const ov = await call<{ new: { id: string; changes: number; made_by: string } | null }>('/api/overview');
const nxRows = async (v?: string) => (await call<{ nucleus_rows: number }>(`/api/policy${v ? `?version=${encodeURIComponent(v)}` : ''}`)).nucleus_rows;
const ours = !!ov.new && ov.new.changes === 1 && (await nxRows(ov.new.id)) === (await nxRows()) + 1;
if (ov.new && ov.new.changes && !ours) throw new Error(`New (${ov.new.id}, opened by ${ov.new.made_by}) has ${ov.new.changes} changes: publish or drop it first`);
const nv = ours ? { version: ov.new!.id } : await call<{ version: string }>('/api/policy/bulk', { layer: 'nucleus', rows: [{ key: 'general:own_top_priced', value: true, source: DECIDED }], reason: "A unit's own top priced as a front (nx.price.own-top)", subject: 'nx.price.own-top', evidence: DECIDED });
console.log(`the rule on in New (${nv.version}${ours ? ', from the last run' : ''})`);

// each on Latest and on New
const lines = ['code,name,latest,new,change_pct'], moves: number[] = [];
for (let i = 0; i < tops.length; i += 12)
  await Promise.all(tops.slice(i, i + 12).map(async (r) => {
    const [a, b] = await Promise.all(['latest', 'new'].map((on) => call<{ price: number | null }>(`/api/items/${encodeURIComponent(r.sku_id)}/price?on=${on}`)));
    const pct = a.price && b.price ? Math.round((b.price / a.price - 1) * 1000) / 10 : null;
    if (pct != null) moves.push(pct);
    lines.push([r.code, `"${r.name.replace(/"/g, '""')}"`, a.price ?? '', b.price ?? '', pct ?? ''].join(','));
  }));
fs.writeFileSync(path.join(ROOT, 'nucleus/own-top.csv'), lines.join('\n') + '\n');
moves.sort((x, y) => x - y);
const q = (f: number) => moves[Math.min(moves.length - 1, Math.floor(f * moves.length))];
console.log(`priced on both: ${moves.length}; their price moves by ${q(0.1)}% to ${q(0.9)}% (10th to 90th), median ${q(0.5)}% (nucleus/own-top.csv)`);
if (!publish) { console.log('(New holds the rule; say --publish to publish it)'); process.exit(0); }
const vc = await call<{ ok?: boolean; summary: unknown }>(`/api/versions/${encodeURIComponent(nv.version)}/check`, {});
console.log(`${nv.version}'s check:`, JSON.stringify(vc.summary).slice(0, 300), 'ok', vc.ok);
await call(`/api/versions/${encodeURIComponent(nv.version)}/publish`, { reason: "A unit's own top priced as a front", note: DECIDED }, APPROVER);
console.log('published', nv.version);
