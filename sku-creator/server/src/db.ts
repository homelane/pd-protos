import { PGlite, type Transaction } from '@electric-sql/pglite';
import fs from 'node:fs';
import path from 'node:path';
import { config } from './config.js';

// PGlite is real Postgres compiled to WASM, running in this process and
// persisting to server/.data. The same SQL runs unchanged on RDS/Postgres.
// Look only (lookOnly.ts) opens a snapshot the master dumped, in memory: it never touches a data folder.
if (!config.lookOnly) fs.mkdirSync(config.dataDir, { recursive: true });

// One process at a time. PGlite has no lock between processes, and two that open the same data folder write over each
// other's write-ahead log (20 Oct 2026: a one-off script that imported a service opened it while the server had it, and
// the database would not start again until its log was repaired). So the process that opens it holds a lock file beside
// it; another live process holding that lock stops this one before it opens anything. A server restarting under
// tsx watch lets go within moments, so a new one waits a few seconds for it.
const LOCK = `${config.dataDir}.lock`;
const holder = () => { try { return Number(fs.readFileSync(LOCK, 'utf8').trim()) || 0; } catch { return 0; } };
const alive = (pid: number) => { try { process.kill(pid, 0); return true; } catch (e) { return (e as NodeJS.ErrnoException).code === 'EPERM'; } };
for (let i = 0; !config.lookOnly; i++) {
  const pid = holder();
  if (!pid || pid === process.pid || !alive(pid)) { fs.writeFileSync(LOCK, String(process.pid)); break; }
  if (i >= 50) throw new Error(`The SKU Creator database (${config.dataDir}) is open in another process (pid ${pid}). Stop it first, or point this one at a copy with SKU_DATA_DIR.`);
  Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 100);
}
if (!config.lookOnly) process.on('exit', () => { if (holder() === process.pid) try { fs.unlinkSync(LOCK); } catch { /* gone already */ } });

const NUMERIC_OID = 1700; // dimensions and prices are numeric(8,1): return JS numbers, not strings
const parsers = { [NUMERIC_OID]: (v: string) => Number(v) };
export const db = config.lookOnly
  ? new PGlite({ loadDataDir: new Blob([fs.readFileSync(config.lookSnapshot ?? '')]), parsers })
  : new PGlite(config.dataDir, { parsers });

export type Queryable = Pick<PGlite, 'query'> | Transaction;

export async function rows<T = Record<string, unknown>>(sql: string, params: unknown[] = [], on: Queryable = db): Promise<T[]> {
  return (await on.query<T>(sql, params)).rows;
}

export async function one<T = Record<string, unknown>>(sql: string, params: unknown[] = [], on: Queryable = db): Promise<T | undefined> {
  return (await on.query<T>(sql, params)).rows[0];
}

export function tx<T>(fn: (t: Transaction) => Promise<T>): Promise<T> {
  return db.transaction(fn);
}

export async function schemaExists(): Promise<boolean> {
  const r = await one<{ t: string | null }>(`select to_regclass('public.sku')::text as t`);
  return Boolean(r?.t);
}

export async function applySchema(): Promise<void> {
  await db.exec(fs.readFileSync(config.schemaFile, 'utf8'));
}

/** Postgres raise/constraint errors carry a sqlstate `code`; surface them as 4xx. */
export function pgErrorStatus(err: unknown): number | null {
  const code = (err as { code?: string })?.code;
  if (!code) return null;
  if (code === 'P0001') return 422;                 // raise exception from our functions/triggers
  if (code === '23505') return 409;                 // unique violation
  if (code.startsWith('23') || code.startsWith('22')) return 400; // constraint / data errors
  return null;
}

/** Apply db/migrations/*.sql not yet recorded. Runs after the base schema, every start. */
export async function migrate(): Promise<string[]> {
  await db.exec(`create table if not exists schema_migration (name text primary key, applied_at timestamptz not null default now())`);
  const done = new Set((await rows<{ name: string }>(`select name from schema_migration`)).map((r) => r.name));
  const files = fs.existsSync(config.migrationsDir) ? fs.readdirSync(config.migrationsDir).filter((f) => f.endsWith('.sql')).sort() : [];
  const applied: string[] = [];
  for (const f of files) {
    if (done.has(f)) continue;
    await db.exec(fs.readFileSync(path.join(config.migrationsDir, f), 'utf8'));
    await db.query(`insert into schema_migration (name) values ($1)`, [f]);
    applied.push(f);
  }
  return applied;
}
