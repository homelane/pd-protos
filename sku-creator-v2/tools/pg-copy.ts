// A PGlite store copied into V2's Postgres (PD, 7 Nov 2026: move the backend to Postgres). The store's own schema is
// made there, then every table copied row for row, its triggers held off while it is (a published price version's rows
// are frozen against change, and these are no change), each table's id counter set past its rows, and every table's
// count checked against the source. The source must be closed (its server stopped); the target must be empty, unless
// --replace.
//   npx tsx tools/pg-copy.ts                              .data/store into the Postgres in .data/pg.url
//   npx tsx tools/pg-copy.ts --from <dir> --to <url> --replace
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { PGlite } from '@electric-sql/pglite';
import pg from 'pg';
import { SCHEMA } from '../packages/store/src/schema.ts';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const opt = (a: string) => { const i = process.argv.indexOf(a); return i >= 0 ? process.argv[i + 1] : null; };
const FROM = opt('--from') ?? path.join(ROOT, '.data/store');
const TO = opt('--to') ?? fs.readFileSync(path.join(ROOT, '.data/pg.url'), 'utf8').trim();
const replace = process.argv.includes('--replace');
const lock = `${FROM.replace(/\/$/, '')}.lock`;
if (fs.existsSync(lock)) { const pid = Number(fs.readFileSync(lock, 'utf8')); let alive = false; try { process.kill(pid, 0); alive = true; } catch { /* gone */ } if (alive) throw new Error(`the store at ${FROM} is open in process ${pid}: stop its server first`); }

const t0 = performance.now();
const src = await PGlite.create(FROM);
const dst = new pg.Client({ connectionString: TO });
await dst.connect();
await dst.query(SCHEMA);
const tables = (await src.query<{ table_name: string }>(`select table_name from information_schema.tables where table_schema = 'public' and table_type = 'BASE TABLE' order by table_name`)).rows.map((r) => r.table_name);
const counts: Record<string, { from: number; to: number; ms: number }> = {};
if (!replace) for (const t of tables) { const n = Number((await dst.query(`select count(*) as n from "${t}"`)).rows[0].n); if (n) throw new Error(`the target's ${t} holds ${n} rows: say --replace to copy over them`); }
await dst.query('begin');
await dst.query('set local session_replication_role = replica');
if (replace) await dst.query(`truncate ${tables.map((t) => `"${t}"`).join(', ')}`);
for (const t of tables) {
  const t1 = performance.now();
  const cols = (await src.query<{ column_name: string; data_type: string }>(`select column_name, data_type from information_schema.columns where table_schema = 'public' and table_name = $1 order by ordinal_position`, [t])).rows;
  const json = new Set(cols.filter((c) => c.data_type === 'jsonb' || c.data_type === 'json').map((c) => c.column_name));
  // a page of about 20 MB, by the table's own row size: a row can be a whole module's definition, or a snapshot of the
  // whole catalogue (7 Nov 2026: 200 snapshots in a page ran out of memory)
  const avg = Number((await src.query<{ b: number | null }>(`select avg(pg_column_size(x.*))::float8 as b from "${t}" x`)).rows[0].b ?? 1);
  const per = Math.max(1, Math.min(5000, Math.floor(30000 / cols.length), Math.floor(20e6 / Math.max(1, avg))));
  let n = 0, after: string | null = null;
  for (;;) {
    // in pages by row position (ctid), so a big table (every version of every item) is never all in memory at once
    const page: (Record<string, unknown> & { _ctid: string })[] = (await src.query<Record<string, unknown> & { _ctid: string }>(`select ctid::text as _ctid, * from "${t}" ${after ? `where ctid > $1::tid` : ''} order by ctid limit ${per}`, after ? [after] : [])).rows;
    if (!page.length) break;
    const vals: unknown[] = [], rows: string[] = [];
    for (const r of page) {
      rows.push(`(${cols.map((c) => { vals.push(json.has(c.column_name) && r[c.column_name] != null ? JSON.stringify(r[c.column_name]) : r[c.column_name]); return `$${vals.length}`; }).join(', ')})`);
    }
    await dst.query(`insert into "${t}" (${cols.map((c) => `"${c.column_name}"`).join(', ')}) values ${rows.join(', ')}`, vals);
    n += page.length; after = page[page.length - 1]._ctid;
    if (process.env.PG_COPY_TRACE) console.error(t, n, after, Math.round(process.memoryUsage().heapUsed / 1e6), 'MB');
  }
  // each id counter past its rows
  for (const c of cols) {
    const seq = (await dst.query(`select pg_get_serial_sequence($1, $2) as s`, [`"${t}"`, c.column_name])).rows[0].s;
    if (seq) await dst.query(`select setval($1, coalesce((select max("${c.column_name}") from "${t}"), 0) + 1, false)`, [seq]);
  }
  counts[t] = { from: Number((await src.query<{ n: number }>(`select count(*)::int as n from "${t}"`)).rows[0].n), to: n, ms: Math.round(performance.now() - t1) };
}
await dst.query('commit');
for (const t of tables) counts[t].to = Number((await dst.query(`select count(*) as n from "${t}"`)).rows[0].n);
const bad = Object.entries(counts).filter(([, c]) => c.from !== c.to);
await src.close(); await dst.end();
console.log(JSON.stringify({ tables: tables.length, rows: Object.values(counts).reduce((s, c) => s + c.to, 0), ms: Math.round(performance.now() - t0), differ: bad.map(([t, c]) => `${t} ${c.from} -> ${c.to}`), big: Object.entries(counts).sort((a, b) => b[1].to - a[1].to).slice(0, 6).map(([t, c]) => `${t} ${c.to} (${c.ms} ms)`) }, null, 1));
if (bad.length) process.exit(1);
