// Snapshots written whole before 7 Nov 2026 kept as their difference from the one before (PD, 7 Nov 2026: "go ahead";
// 174 whole snapshots of the HomeLane Store's catalogue were 2.2 GB of a 2.5 GB store). Each version's snapshots in the
// order they were made: the first stays whole, each after it becomes its difference from the one before, at most 40
// steps from a whole one, as new ones are written (publish.ts, putSnapshot). Each is checked before it is rewritten: the
// one before with the difference applied must have the same content, part for part. Nothing else in the store changes,
// and every snapshot still reads whole (snapshotOf). On Postgres only, one database of V2's server by name; V2's own
// store (v2) only with --real. Then the table is packed (vacuum full) so the space goes back.
//   npx tsx tools/snapshots-compact.ts --db v2copy
//   npx tsx tools/snapshots-compact.ts --db v2 --real          V2's own store (its server stopped)
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { diffSnapshots, type Snapshot } from '@v2/engine';
import { Store, forgetSnapshots, snapshotId, snapshotOf } from '../packages/store/src/index.ts';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const opt = (a: string) => { const i = process.argv.indexOf(a); return i >= 0 ? process.argv[i + 1] : null; };
const db = opt('--db');
if (!db || !/^[a-z0-9_]+$/.test(db)) throw new Error('say which database of V2\'s Postgres: --db v2copy');
if (db === 'v2' && !process.argv.includes('--real')) throw new Error('v2 is V2\'s own store: say --real (and stop its server first)');
const CHAIN = 40;
const url = fs.readFileSync(path.join(ROOT, '.data/pg.url'), 'utf8').trim().replace(/\/[^/]+$/, `/${db}`);
const store = await Store.open(url);
const t0 = performance.now();
const before = (await store.db.query<{ mb: number }>(`select pg_total_relation_size('snapshot') / 1e6 as mb`)).rows[0].mb;
type Row = { id: string; version_id: string; base: string | null; depth: number; bytes: number };
const rows = (await store.db.query<Row>(`select id, version_id, base, depth, bytes from snapshot order by version_id, at, id`)).rows;
const out = { snapshots: rows.length, rewritten: 0, kept_whole: 0, already: 0, refused: [] as string[] };
const depth = new Map(rows.map((r) => [r.id, r.depth]));
let prev: { row: Row; snap: Snapshot } | null = null;
// each snapshot's content, by its parts: what it must read back as
const content = new Map<string, string>();
const contentOf = (s: Snapshot) => { const { id: _id, ...body } = s; return snapshotId(body); };
for (const r of rows) {
  if (prev && prev.row.version_id !== r.version_id) prev = null;
  if (r.base) { out.already++; prev = { row: r, snap: await snapshotOf(store, r.id) }; content.set(r.id, contentOf(prev.snap)); continue; }
  const snap = await snapshotOf(store, r.id);
  content.set(r.id, contentOf(snap));
  const d0 = prev ? depth.get(prev.row.id)! : CHAIN;
  if (prev && d0 + 1 < CHAIN) {
    try {
      const diff = { ...diffSnapshots(prev.snap, snap), from: prev.row.id, to: r.id };
      // the one before with the difference applied is this one, part for part (its id may be made the old way)
      const items = { ...prev.snap.items, ...diff.items.add };
      for (const k of diff.items.remove) delete items[k];
      const selling = Object.fromEntries(Object.entries(prev.snap.selling).map(([k, s]) => { const rates = { ...s.rates, ...(diff.selling[k]?.set ?? {}) }; for (const x of diff.selling[k]?.remove ?? []) delete rates[x]; return [k, { ...s, rates }]; }));
      const { id: _b, ...got } = { ...prev.snap, items, selling, ...(diff.vocab ? { vocab: diff.vocab } : {}) };
      if (snapshotId(got) !== content.get(r.id)) throw new Error('its difference does not make it again');
      const text = JSON.stringify(diff);
      await store.db.query(`update snapshot set data = $2::jsonb, base = $3, depth = $4, bytes = $5 where id = $1 and base is null`, [r.id, text, prev.row.id, d0 + 1, Buffer.byteLength(text)]);
      depth.set(r.id, d0 + 1);
      out.rewritten++;
    } catch (e) { out.refused.push(`${r.id.slice(0, 19)} (${r.version_id}): ${(e as Error).message}`); out.kept_whole++; depth.set(r.id, 0); }
  } else { out.kept_whole++; depth.set(r.id, 0); }
  prev = { row: r, snap };
  if ((out.rewritten + out.kept_whole) % 20 === 0) console.log(`${out.rewritten + out.kept_whole + out.already} of ${rows.length}`);
}
// every snapshot reads back whole with the content it had
forgetSnapshots(store);
let checked = 0;
for (const r of rows) {
  const s = await snapshotOf(store, r.id);
  if (s.id !== r.id || contentOf(s) !== content.get(r.id)) throw new Error(`${r.id} does not read back as it was`);
  checked++;
}
await store.db.exec('vacuum full snapshot');
const after = (await store.db.query<{ mb: number }>(`select pg_total_relation_size('snapshot') / 1e6 as mb`)).rows[0].mb;
await store.close();
console.log(JSON.stringify({ db, ...out, read_back: checked, mb_before: Math.round(before), mb_after: Math.round(after), s: Math.round((performance.now() - t0) / 1000) }, null, 1));
