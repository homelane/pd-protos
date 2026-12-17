// The database a store runs on (PD, 7 Nov 2026: "let's move the backend to Postgres"): PGlite in a folder or in memory, as
// since phase 2, or a Postgres server (V2_DATABASE_URL, postgres://...), which more than one process may hold at once.
// The store asks only what both answer the same way: a query with its parameters, a transaction, a script, a close.
import type { PGlite } from '@electric-sql/pglite';

export interface Tx { query<T = Record<string, unknown>>(sql: string, params?: unknown[]): Promise<{ rows: T[] }> }
export interface Db extends Tx {
  transaction<T>(fn: (tx: Tx) => Promise<T>): Promise<T>;
  exec(sql: string): Promise<unknown>;
  close(): Promise<void>;
  /** 'pglite' or 'postgres', for what reports where a store is */
  readonly kind: 'pglite' | 'postgres';
}

export const isPostgres = (where?: string | null) => !!where && /^postgres(ql)?:\/\//.test(where);

export function pgliteDb(db: PGlite): Db {
  return { kind: 'pglite', query: (sql, params) => db.query(sql, params) as never, transaction: (fn) => db.transaction((tx) => fn({ query: (s, p) => tx.query(s, p) as never })), exec: (sql) => db.exec(sql), close: () => db.close() };
}

/** A Postgres server, by its URL. Numbers come back as numbers, as PGlite gives them (Postgres's int8 and numeric are
 *  strings by default in pg). */
export async function postgresDb(url: string): Promise<Db> {
  const { default: pg } = await import('pg');
  pg.types.setTypeParser(20, (v: string) => Number(v));     // int8 (count(*), bigint)
  pg.types.setTypeParser(1700, (v: string) => Number(v));   // numeric
  const pool = new pg.Pool({ connectionString: url, max: Number(process.env.V2_DB_POOL ?? 10) });
  // an idle connection Postgres drops (a restart) is said in the log and replaced, never a crash of the process
  pool.on('error', (e) => console.error(JSON.stringify({ fault: 'postgres connection', error: e.message })));
  await pool.query('select 1');
  return {
    kind: 'postgres',
    query: async (sql, params) => (await pool.query(sql, params as unknown[])) as never,
    async transaction(fn) {
      const c = await pool.connect();
      try {
        await c.query('begin');
        const out = await fn({ query: async (s, p) => (await c.query(s, p as unknown[])) as never });
        await c.query('commit');
        return out;
      } catch (e) { await c.query('rollback').catch(() => {}); throw e; } finally { c.release(); }
    },
    exec: (sql) => pool.query(sql),
    close: () => pool.end(),
  };
}
