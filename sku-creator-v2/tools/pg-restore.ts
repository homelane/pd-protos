// A backup put back (npm run pg:backup made it): into a database of V2's Postgres, made if new, emptied first. V2's own
// store only with --real, and only with its server stopped.
//   npm run pg:restore -- --from .data/backups/v2-<when> --db v2check        a database to look at it in
//   npm run pg:restore -- --from .data/backups/v2-<when> --db v2 --real      V2's own store back as it was then
import path from 'node:path';
import pg from 'pg';
import { realUrl, restoreDb, ROOT, urlFor } from './pg-lib.ts';

const opt = (a: string) => { const i = process.argv.indexOf(a); return i >= 0 ? process.argv[i + 1] : null; };
const from = opt('--from'), db = opt('--db'), real = realUrl();
if (!from || !db || !/^[a-z_][a-z0-9_]*$/.test(db)) throw new Error('say --from <backup folder> --db <database>');
if (!real) throw new Error('V2 has no Postgres here (.data/pg.url): npm run pg first');
if (db === 'v2' && !process.argv.includes('--real')) throw new Error("v2 is V2's own store: say --real, with its server stopped");
if (db === 'v2') {
  const c = new pg.Client({ connectionString: urlFor(real, 'postgres') });
  await c.connect();
  const n = Number((await c.query(`select count(*) as n from pg_stat_activity where datname = 'v2'`)).rows[0].n);
  await c.end();
  if (n) throw new Error(`${n} connections hold v2: stop its server first`);
}
const t0 = performance.now();
const out = await restoreDb(path.resolve(ROOT, from), urlFor(real, db));
console.log(JSON.stringify({ restored: from, into: db, ...out, s: Math.round((performance.now() - t0) / 1000) }));
