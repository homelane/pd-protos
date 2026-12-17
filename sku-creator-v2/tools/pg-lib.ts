// V2's Postgres copied whole, while its server runs (PD, 7 Nov 2026: production-ready; the Postgres V2 runs on has no
// pg_dump of its own). Every table read in one consistent snapshot (a repeatable-read transaction), page by page, and
// written into a new database (a clone a test or a check runs on, dropped after) or into a folder of gzipped lines (a
// backup), and a backup put back into a database. The target gets the store's own schema; its triggers are held off
// while rows go in (a published price version's rows are frozen against change, and these are no change), each id
// counter set past its rows, and every count checked against the source's in the same snapshot.
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import readline from 'node:readline';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';
import pg from 'pg';
import { SCHEMA } from '../packages/store/src/schema.ts';

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const PG_URL = path.join(ROOT, '.data/pg.url');
/** V2's own store's URL (its Postgres), if it has one. Never print it: it holds the password. */
export const realUrl = () => (fs.existsSync(PG_URL) ? fs.readFileSync(PG_URL, 'utf8').trim() : null);
export const urlFor = (base: string, db: string) => { const u = new URL(base); u.pathname = `/${db}`; return u.toString(); };
export const dbOf = (url: string) => new URL(url).pathname.slice(1);
const ident = (x: string) => { if (!/^[a-z_][a-z0-9_]*$/.test(x)) throw new Error(`not a plain name: ${x}`); return x; };

type Col = { column_name: string; data_type: string };
type Page = { table: string; cols: Col[]; rows: unknown[][] };
async function tablesOf(c: pg.Client) {
  return (await c.query<{ table_name: string }>(`select table_name from information_schema.tables where table_schema = 'public' and table_type = 'BASE TABLE' order by table_name`)).rows.map((r) => r.table_name);
}

/** Every table of a database, read in one snapshot, a page at a time (about 20 MB a page, by the table's own row size). */
async function* read(src: pg.Client): AsyncGenerator<Page | { table: string; cols: Col[]; count: number }> {
  await src.query('begin isolation level repeatable read read only');
  try {
    for (const t of await tablesOf(src)) {
      const cols = (await src.query<Col>(`select column_name, data_type from information_schema.columns where table_schema = 'public' and table_name = $1 order by ordinal_position`, [t])).rows;
      const avg = Number((await src.query<{ b: number | null }>(`select avg(pg_column_size(x.*))::float8 as b from "${t}" x`)).rows[0].b ?? 1);
      const per = Math.max(1, Math.min(5000, Math.floor(30000 / cols.length), Math.floor(20e6 / Math.max(1, avg))));
      let after: string | null = null, n = 0;
      for (;;) {
        const r = await src.query({ text: `select ctid::text as _ctid, ${cols.map((c) => `"${c.column_name}"`).join(', ')} from "${t}" ${after ? 'where ctid > $1::tid' : ''} order by ctid limit ${per}`, values: after ? [after] : [], rowMode: 'array' });
        if (!r.rows.length) break;
        after = r.rows[r.rows.length - 1][0] as string;
        n += r.rows.length;
        yield { table: t, cols, rows: r.rows.map((x) => (x as unknown[]).slice(1)) };
      }
      yield { table: t, cols, count: n };
    }
  } finally { await src.query('commit'); }
}

/** Rows into a table: JSON columns as JSON, many rows a statement. */
async function write(dst: pg.Client, table: string, cols: Col[], rows: unknown[][]) {
  const json = cols.map((c) => c.data_type === 'json' || c.data_type === 'jsonb');
  const per = Math.max(1, Math.floor(30000 / cols.length));
  for (let i = 0; i < rows.length; i += per) {
    const vals: unknown[] = [], lines: string[] = [];
    for (const r of rows.slice(i, i + per)) lines.push(`(${r.map((v, k) => { vals.push(json[k] && v != null ? JSON.stringify(v) : v); return `$${vals.length}`; }).join(', ')})`);
    await dst.query(`insert into "${table}" (${cols.map((c) => `"${c.column_name}"`).join(', ')}) values ${lines.join(', ')}`, vals);
  }
}

/** A target ready for rows: the store's schema, every table emptied, triggers held off (in the open transaction). */
async function ready(dst: pg.Client) {
  await dst.query(SCHEMA);
  await dst.query('begin');
  await dst.query('set local session_replication_role = replica');
  await dst.query(`truncate ${(await tablesOf(dst)).map((t) => `"${t}"`).join(', ')}`);
}
/** Each id counter past its rows, then the transaction kept. */
async function finish(dst: pg.Client) {
  for (const t of await tablesOf(dst)) for (const c of (await dst.query<Col>(`select column_name, data_type from information_schema.columns where table_schema = 'public' and table_name = $1`, [t])).rows) {
    const seq = (await dst.query<{ s: string | null }>(`select pg_get_serial_sequence($1, $2) as s`, [`"${t}"`, c.column_name])).rows[0].s;
    if (seq) await dst.query(`select setval($1, coalesce((select max("${c.column_name}") from "${t}"), 0) + 1, false)`, [seq]);
  }
  await dst.query('commit');
}
async function counts(c: pg.Client) {
  const out: Record<string, number> = {};
  for (const t of await tablesOf(c)) out[t] = Number((await c.query(`select count(*) as n from "${t}"`)).rows[0].n);
  return out;
}

/** A new database made as a copy of another, while that one is in use. */
export async function cloneDb(srcUrl: string, name: string) {
  ident(name);
  const admin = new pg.Client({ connectionString: urlFor(srcUrl, 'postgres') });
  await admin.connect();
  await admin.query(`create database ${name}`);
  await admin.end();
  const src = new pg.Client({ connectionString: srcUrl }), dst = new pg.Client({ connectionString: urlFor(srcUrl, name) });
  await src.connect(); await dst.connect();
  try {
    await ready(dst);
    const want: Record<string, number> = {};
    for await (const x of read(src)) { if ('count' in x) want[x.table] = x.count; else await write(dst, x.table, x.cols, x.rows); }
    await finish(dst);
    const got = await counts(dst), bad = Object.keys(want).filter((t) => got[t] !== want[t]);
    if (bad.length) throw new Error(`the clone differs in ${bad.map((t) => `${t} (${want[t]} -> ${got[t]})`).join(', ')}`);
    return { url: urlFor(srcUrl, name), rows: Object.values(want).reduce((a, n) => a + n, 0), tables: Object.keys(want).length };
  } finally { await src.end(); await dst.end(); }
}

/** A database dropped (a clone, a scratch copy); never V2's own. */
export async function dropDb(baseUrl: string, name: string) {
  if (name === dbOf(realUrl() ?? '') || name === 'postgres') throw new Error(`${name} is not dropped from here`);
  const admin = new pg.Client({ connectionString: urlFor(baseUrl, 'postgres') });
  await admin.connect();
  await admin.query(`drop database if exists ${ident(name)} with (force)`);
  await admin.end();
}

/** A backup: one gzipped file of rows per table and a manifest of what is in it, read in one snapshot. */
export async function dumpDb(srcUrl: string, dir: string) {
  fs.mkdirSync(dir, { recursive: true });
  const src = new pg.Client({ connectionString: srcUrl });
  await src.connect();
  const manifest: { at: string; db: string; schema: string; tables: Record<string, { cols: Col[]; rows: number }> } = { at: new Date().toISOString(), db: dbOf(srcUrl), schema: crypto.createHash('sha256').update(SCHEMA).digest('hex').slice(0, 16), tables: {} };
  let out: zlib.Gzip | null = null, cur = '';
  const close = () => new Promise<void>((ok) => { if (!out) return ok(); out.end(ok); out = null; });
  try {
    for await (const x of read(src)) {
      if (x.table !== cur) { await close(); cur = x.table; const f = fs.createWriteStream(path.join(dir, `${x.table}.jsonl.gz`)); out = zlib.createGzip({ level: 6 }); out.pipe(f); }
      if ('count' in x) { manifest.tables[x.table] = { cols: x.cols, rows: x.count }; continue; }
      for (const r of x.rows) if (!out!.write(JSON.stringify(r) + '\n')) await new Promise((ok) => out!.once('drain', ok));
    }
    await close();
  } finally { await src.end(); }
  fs.writeFileSync(path.join(dir, 'manifest.json'), JSON.stringify(manifest, null, 1));
  return { dir, tables: Object.keys(manifest.tables).length, rows: Object.values(manifest.tables).reduce((a, t) => a + t.rows, 0) };
}

/** A backup put back into a database (made if new): every table emptied first, so it is the backup's and nothing else. */
export async function restoreDb(dir: string, dstUrl: string) {
  const manifest = JSON.parse(fs.readFileSync(path.join(dir, 'manifest.json'), 'utf8')) as { tables: Record<string, { cols: Col[]; rows: number }> };
  const admin = new pg.Client({ connectionString: urlFor(dstUrl, 'postgres') });
  await admin.connect();
  if (!(await admin.query(`select 1 from pg_database where datname = $1`, [dbOf(dstUrl)])).rows.length) await admin.query(`create database ${ident(dbOf(dstUrl))}`);
  await admin.end();
  const dst = new pg.Client({ connectionString: dstUrl });
  await dst.connect();
  try {
    await ready(dst);
    for (const [t, m] of Object.entries(manifest.tables)) {
      const lines = readline.createInterface({ input: fs.createReadStream(path.join(dir, `${t}.jsonl.gz`)).pipe(zlib.createGunzip()), crlfDelay: Infinity });
      let rows: unknown[][] = [];
      for await (const l of lines) { if (!l) continue; rows.push(JSON.parse(l)); if (rows.length >= 2000) { await write(dst, t, m.cols, rows); rows = []; } }
      if (rows.length) await write(dst, t, m.cols, rows);
    }
    await finish(dst);
    const got = await counts(dst), bad = Object.entries(manifest.tables).filter(([t, m]) => got[t] !== m.rows);
    if (bad.length) throw new Error(`the restore differs in ${bad.map(([t, m]) => `${t} (${m.rows} -> ${got[t]})`).join(', ')}`);
    return { tables: Object.keys(manifest.tables).length, rows: Object.values(manifest.tables).reduce((a, x) => a + x.rows, 0) };
  } finally { await dst.end(); }
}
