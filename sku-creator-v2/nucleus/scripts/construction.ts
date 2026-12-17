// Stage N4: construction parity, module by module (PD, 6 Nov 2026). Each HomeLane family's panels as Nucleus's
// construction rows give them, against what V2's generator builds, at the module's least, largest and a typical size.
// Reads the stage, its decisions, N3's families and drafted specs, and V2's own families through a server's API;
// writes parity.csv and n4.md beside the stage. With --propose, V2's own families take their construction's rows as one
// change set, each item its own edit, on a copy only unless told (V2_API, default :4199 then).
//   npm run nucleus:construction                 parity only, read from V2's own server
//   npm run nucleus:construction -- --propose    and the rows proposed and checked on the copy
//   npm run nucleus:construction -- --trial      and approved by a test person, published and undone
import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { getGenerator } from '@v2/geometry';
import { compare, constructionRows, evaluate, openStage, type DraftSpec, type ModuleSizing } from '@v2/nucleus';
import { ROOT, stageDir } from './lib.ts';

const propose = process.argv.includes('--propose') || process.argv.includes('--trial'), trial = process.argv.includes('--trial');
const API = process.env.V2_API ?? (propose ? 'http://127.0.0.1:4199' : 'http://127.0.0.1:4192');
if (propose && /:4192\b/.test(API) && !process.argv.includes('--real')) throw new Error("this proposes on V2's own store: run it on a copy (V2_API), or say --real once PD has reviewed the copy");
const BY = 'Nucleus ingest (Claude)';
async function post<T>(p: string, body: object, by = BY): Promise<T> {
  const r = await fetch(API + p, { method: 'POST', headers: { 'content-type': 'application/json', authorization: `Bearer ${TOKEN}` }, body: JSON.stringify({ by, ...body }) });
  const j = await r.json() as T & { error?: string };
  if (!r.ok) throw new Error(`${p}: ${j.error ?? r.status}`);
  return j;
}
const TOKEN = fs.readFileSync(process.env.V2_TOKEN_FILE ?? path.join(ROOT, '.data/token'), 'utf8').trim();
const get = async <T>(p: string): Promise<T> => { const r = await fetch(API + p, { headers: { authorization: `Bearer ${TOKEN}` } }); if (!r.ok) throw new Error(`${p}: ${r.status}`); return r.json() as Promise<T>; };

const dir = stageDir();
const { db: stage, manifest } = openStage(dir);
const decisions = new DatabaseSync(path.join(dir, 'decisions.sqlite'), { readOnly: true });
const sizing = new Map((decisions.prepare('select id, sizing from module where sizing is not null').all() as { id: number; sizing: string }[]).map((r) => [Number(r.id), JSON.parse(r.sizing) as ModuleSizing]));
const cctOf = new Map((stage.prepare('select CSubTID, CCTID from cabinetsubtypes').all() as { CSubTID: number; CCTID: number }[]).map((r) => [Number(r.CSubTID), Number(r.CCTID)]));
const rows = constructionRows(stage);
const gen = getGenerator('nucleus.module@1')!;
const KEEP = new Set(['carcass', 'back', 'shelf', 'drawer']);

/** a dimension's least, typical and largest size */
const three = (d: ModuleSizing['W'] | undefined, fallback: number): number[] => {
  if (!d || d.kind === 'none') return [fallback, fallback, fallback];
  if (d.kind === 'list') return [d.values[0], d.values[Math.floor(d.values.length / 2)], d.values[d.values.length - 1]];
  const mid = d.min + Math.round((d.max - d.min) / d.step / 2) * d.step;
  return [d.min, mid, d.max];
};

type Line = { id: number; code: string; known: boolean; exact: number; sizes: number; matched: number; nucleus_only: string[]; v2_only: string[]; note: string; rows: boolean };
const lines: Line[] = [];
/** a module's spec with its construction's rows, as V2 keeps them */
const withRows = (id: number, spec: object) => ({ ...spec, panels: (rows.get(cctOf.get(id)!) ?? []).map(({ section: _s, core: _c, exposed: _e, glass: _g, ...r }) => r) });
function measure(id: number, code: string, spec0: unknown, known: boolean, useRows = false) {
  const spec = useRows ? withRows(id, spec0 as object) : spec0;
  const s = sizing.get(id), cr = rows.get(cctOf.get(id)!) ?? [];
  const [ws, hs, ds] = [three(s?.W, 600), three(s?.H, 720), three(s?.D, 560)];
  const line: Line = { id, code, known, exact: 0, sizes: 0, matched: 0, nucleus_only: [], v2_only: [], note: cr.length ? '' : 'no construction rows in Nucleus', rows: useRows };
  for (let k = 0; k < 3; k++) {
    const W = ws[k], H = hs[k], D = ds[k];
    let parts: { name: string; size: number[]; group?: string }[] = [];
    try { parts = (gen.build({ dims: {}, params: { width_mm: W, height_mm: H, depth_mm: D }, spec }).parts as { cut?: { name: string; group: string }; size: number[] }[]).filter((p) => p.cut && KEEP.has(p.cut.group)).map((p) => ({ name: p.cut!.name, size: p.size })); }
    catch (e) { line.note = `V2 cannot build it: ${(e as Error).message.slice(0, 80)}`; continue; }
    const n = evaluate(cr, { W, H, D });
    // a drawer box is its drawer system's where Nucleus's rows have no drawer panels (nx.construction.drawer-box)
    const drawerRows = n.panels.some((p) => /drawer/i.test(`${p.name} ${p.type}`));
    const c = compare(n.panels, drawerRows ? parts : parts.filter((p) => !/^drawer (back|bottom)/i.test(p.name)));
    line.sizes++; line.matched += c.matched;
    if (c.exact) line.exact++;
    for (const x of c.nucleus_only) if (!line.nucleus_only.includes(x.replace(/[\d. x]+$/, ''))) line.nucleus_only.push(x.replace(/[\d. x]+$/, ''));
    for (const x of c.v2_only) if (!line.v2_only.includes(x.replace(/[\d. x]+$/, ''))) line.v2_only.push(x.replace(/[\d. x]+$/, ''));
  }
  lines.push(line);
}

// V2's own Nucleus families, with their own specs
type Listed = { sku_id: string; code: string; kind: string | null };
const listed = (await get<{ rows: Listed[] }>('/api/items')).rows.filter((r) => r.kind === 'nucleus.module@1');
const seen = new Set<number>(), v2Items: { sku_id: string; code: string; id: number }[] = [];
for (const r of listed) {
  const it = (await get<{ item: { module: { id: number } } }>(`/api/items/${r.sku_id}`)).item;
  v2Items.push({ sku_id: r.sku_id, code: r.code, id: Number(it.module.id) });
  if (seen.has(it.module.id)) continue;
  seen.add(it.module.id);
  measure(Number(it.module.id), r.code, it.module, true);
  measure(Number(it.module.id), r.code, it.module, true, true);
}
// the new families, from N3's drafted specs
const drafts = JSON.parse(fs.readFileSync(path.join(dir, 'specs.json'), 'utf8')) as DraftSpec[];
for (const d of drafts) if (!seen.has(d.id)) { measure(d.id, d.code, d, false); measure(d.id, d.code, d, false, true); }

const q = (s: unknown) => `"${String(s ?? '').replace(/"/g, '""')}"`;
fs.writeFileSync(path.join(dir, 'parity.csv'), ['nucleus,code,in_v2,with_rows,exact_sizes,sizes,matched,nucleus_only,v2_only,note', ...lines.map((l) => [l.id, l.code, l.known, l.rows, l.exact, l.sizes, l.matched, l.nucleus_only.join('; '), l.v2_only.join('; '), l.note].map(q).join(','))].join('\n') + '\n');
const tally = (ls: Line[]) => {
  const exact = ls.filter((l) => l.sizes && l.exact === l.sizes).length;
  const no = new Map<string, number>(), vo = new Map<string, number>();
  for (const l of ls) { for (const x of l.nucleus_only) no.set(x, (no.get(x) ?? 0) + 1); for (const x of l.v2_only) vo.set(x, (vo.get(x) ?? 0) + 1); }
  const top = (m: Map<string, number>) => [...m].sort((a, b) => b[1] - a[1]).slice(0, 6).map(([k, v]) => `${k.trim()} (${v})`).join(', ');
  return { n: ls.length, exact, built: ls.filter((l) => l.sizes).length, no: top(no), vo: top(vo), none: ls.filter((l) => l.note.startsWith('no construction')).length };
};
const a = tally(lines.filter((l) => l.known && !l.rows)), b2 = tally(lines.filter((l) => !l.known && !l.rows));
const ar = tally(lines.filter((l) => l.known && l.rows)), br = tally(lines.filter((l) => !l.known && l.rows));
const out = [
  `# Nucleus ingest N4: construction parity on ${manifest.id}`, '',
  "Each family's panels from Nucleus's construction rows against V2's generator, at its least, typical and largest size, by their cuts within 1 mm (carcass, back, shelves, drawer boxes; fronts and hardware apart).", '',
  '| | Families | Exact at all three sizes | Built by V2 | No rows in Nucleus |', '|---|---|---|---|---|',
  `| In V2 already | ${a.n} | ${a.exact} | ${a.built} | ${a.none} |`,
  `| New | ${b2.n} | ${b2.exact} | ${b2.built} | ${b2.none} |`,
  `| In V2 already, built from Nucleus's rows | ${ar.n} | ${ar.exact} | ${ar.built} | ${ar.none} |`,
  `| New, built from Nucleus's rows | ${br.n} | ${br.exact} | ${br.built} | ${br.none} |`, '',
  `**With the rows, still only in Nucleus:** ${ar.no || 'none'} (in V2's); ${br.no || 'none'} (new). **Still only in V2:** ${ar.vo || 'none'}; ${br.vo || 'none'}.`, '',
  `**Most often only in Nucleus:** ${a.no || 'none'} (in V2's); ${b2.no || 'none'} (new).`, '',
  `**Most often only in V2:** ${a.vo || 'none'} (in V2's); ${b2.vo || 'none'} (new).`,
];
fs.writeFileSync(path.join(dir, 'n4.md'), out.join('\n') + '\n');
console.log(out.join('\n'));

if (propose) {
  // each of V2's Nucleus items takes its construction's rows (one with none keeps its construction type's build)
  const edits = Object.fromEntries(v2Items.filter((x) => (rows.get(cctOf.get(x.id)!) ?? []).length).map((x) => [x.sku_id, { module: { panels: withRows(x.id, {}).panels } }]));
  const set = await post<{ set: number; items: number; skipped: unknown[] }>('/api/sets', { kind: 'bulk', spec: { skus: Object.keys(edits), edit: {}, edits, title: `Carcass from Nucleus's construction rows (${manifest.id})` }, reason: "Nucleus ingest N4: each library module's carcass, back and shelves from Nucleus's own construction rows (PD, 6 Nov 2026: match Nucleus)" });
  const check = await post<{ pass: number; no_worse: number; fail: { code: string; stops: string[]; no_worse: boolean }[] }>(`/api/sets/${set.set}/check`, {});
  const worse = check.fail.filter((x) => !x.no_worse);
  const detail = await get<{ spec: { plan: { code: string; price_before: number | null; price_after: number | null }[] } }>(`/api/sets/${set.set}`);
  const moves = detail.spec.plan.filter((p) => p.price_before != null && p.price_after != null && p.price_before !== p.price_after).map((p) => (p.price_after! - p.price_before!) / p.price_before! * 100).sort((a, b) => a - b);
  const med = moves.length ? moves[Math.floor(moves.length / 2)] : 0;
  console.log(`\nchange set #${set.set}: ${set.items} items; check ${check.pass} pass, ${check.no_worse} no worse, ${worse.length} made worse${worse.length ? `: ${worse.slice(0, 5).map((x) => `${x.code} ${x.stops[0]}`).join('; ')}` : ''}`);
  console.log(`prices at their own setting: ${moves.length} move, median ${med.toFixed(1)}%, from ${moves[0]?.toFixed(1) ?? 0}% to ${moves.at(-1)?.toFixed(1) ?? 0}%`);
  if (trial) {
    await post(`/api/sets/${set.set}/approve`, { reason: 'trial on a copy' }, 'Test approver (copy)');
    const pub = await post<{ change: number; items: number }>(`/api/sets/${set.set}/publish`, {}, 'Test approver (copy)');
    const un = await post<{ note?: string }>(`/api/changes/${pub.change}/undo`, { reason: 'trial on a copy' }, 'Test approver (copy)');
    console.log(`trial on the copy: ${pub.items} published, then ${un.note ?? 'undone'}`);
  }
}
