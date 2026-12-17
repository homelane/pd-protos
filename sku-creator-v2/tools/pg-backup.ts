// V2's store backed up while its server runs (PD, 7 Nov 2026: production-ready): every table in one consistent snapshot,
// into .data/backups/v2-<when>/ (git ignores .data), the last 14 kept. Put one back with npm run pg:restore.
//   npm run pg:backup                     V2's own store
//   npm run pg:backup -- --db v2copy      another database of V2's Postgres
import fs from 'node:fs';
import path from 'node:path';
import { dumpDb, realUrl, ROOT, urlFor } from './pg-lib.ts';

const opt = (a: string) => { const i = process.argv.indexOf(a); return i >= 0 ? process.argv[i + 1] : null; };
const real = realUrl();
if (!real) throw new Error('V2 has no Postgres here (.data/pg.url): npm run pg first');
const db = opt('--db') ?? 'v2', DIR = path.join(ROOT, '.data/backups');
const t0 = performance.now();
const out = await dumpDb(urlFor(real, db), path.join(DIR, `${db}-${new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19)}`));
// the last 14 of this database kept
const mine = fs.readdirSync(DIR).filter((d) => d.startsWith(`${db}-`) && fs.existsSync(path.join(DIR, d, 'manifest.json'))).sort();
for (const d of mine.slice(0, Math.max(0, mine.length - 14))) fs.rmSync(path.join(DIR, d), { recursive: true, force: true });
const mb = fs.readdirSync(out.dir).reduce((a, f) => a + fs.statSync(path.join(out.dir, f)).size, 0) / 1e6;
console.log(JSON.stringify({ backup: path.relative(ROOT, out.dir), tables: out.tables, rows: out.rows, mb: +mb.toFixed(1), s: Math.round((performance.now() - t0) / 1000), kept: Math.min(mine.length, 14) }));
