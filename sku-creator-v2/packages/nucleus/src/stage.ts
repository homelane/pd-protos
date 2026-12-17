// The staging store (ingest stage N0, PD 6 Nov 2026): Nucleus's two dumps, config and prices, loaded into one SQLite
// file beside V2's store and never inside it, read only from then on. It is the evidence every proposal cites and the
// oracle the rules and shadow prices are checked against.
//   - Credentials are never loaded (rule nx.secrets): the tables that hold logins, passwords, tokens and connection
//     details are not parsed past their columns, and any other column named like a secret is dropped.
//   - Prices: only the Latest price version is loaded. Every version's row count is still counted, for the measure.
//   - Each table's loaded rows are hashed in file order, so a second stage of the same dump can be shown identical.
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync, type StatementSync } from 'node:sqlite';
import { readDump, type Cell } from './dump.ts';

/** Tables never read past their columns, and why. In this public copy the dump's own credential table names are not
 *  listed: a table is skipped when its name looks like one that holds logins, tokens or connection settings, or when it
 *  is named in V2_NUCLEUS_SECRET_TABLES (comma separated). */
export const SECRET_TABLE = /user|login|token|vars|publish|cred|secret|passw|auth/i;
const SECRET_LISTED = new Set((process.env.V2_NUCLEUS_SECRET_TABLES ?? '').split(',').map((s) => s.trim()).filter(Boolean));
export const secretTable = (table: string): string | undefined =>
  SECRET_LISTED.has(table) || SECRET_TABLE.test(table) ? 'credentials (a table named like one)' : undefined;
/** A column named like a secret, in any other table, is dropped. */
export const SECRET_COLUMN = /password|passwd|pwd$|pass$|secret|token|cookie/i;

export interface StagedTable {
  database: string; table: string; file: string; columns: number;
  /** rows loaded, or null for a table never read */
  loaded: number | null;
  dropped: string[]; skipped?: string; filter?: string;
  /** rows in the dump for each price version (tables with PVID) */
  byVersion?: Record<string, number>;
  sha1?: string;
}
export interface Manifest {
  id: string; env: string; completed: string;
  latest: { pvid: number; name: string };
  tables: StagedTable[];
  /** not part of what makes two stages the same */
  staged: { at: string; seconds: number; bytes: number };
}

const INDEXES: [string, string[]][] = [
  ['cabinetsubtypes', ['CSubTID']], ['cabinetsubtypesizes', ['CSubTID']], ['productmodules', ['CSubTID']], ['products', ['PRID']],
  ['variantmarkups', ['CSubTID', 'CityID']], ['corematerialmarkups', ['CSubTID', 'CityID']],
  ['cabinetconstructiontypeassemblies', ['CCTID']], ['cabinetconstructiontypehardwares', ['CCTID']], ['cabinetconstructiontypehardwareassemblies', ['CCTID']],
  ['cabinetfinishtypes', ['CSubTID']], ['cabinetfinishseriestypes', ['CSubTID']], ['finishtypeseriesshades', ['FTSID']], ['cityshades', ['FTSSID']],
  ['modulecores', ['CSubTID']], ['corematerialrates', ['CMID']],
];

const q = (s: string) => `"${s.replace(/"/g, '""')}"`;
const sqlFiles = (dir: string) => fs.readdirSync(dir).filter((f) => f.endsWith('.sql')).sort().map((f) => path.join(dir, f));

/** Stage both dumps into `<out>/<id>/staging.sqlite` (the id is the environment and the day the dump completed). */
export async function stage(opts: { config: string; prices: string; out: string; log?: (s: string) => void }): Promise<Manifest> {
  const log = opts.log ?? (() => {});
  const t0 = performance.now();
  const files = [...sqlFiles(opts.config), ...sqlFiles(opts.prices)];
  if (!files.length) throw new Error('no .sql files in the dump folders');
  // the Latest price version first: every price table keeps only its rows
  const pvFile = files.find((f) => /priceversions\.sql$/.test(f));
  if (!pvFile) throw new Error('the prices dump has no priceversions table');
  const versions: Record<string, Cell>[] = [];
  await readDump(pvFile, (h) => (r) => versions.push(Object.fromEntries(h.columns.map((c, i) => [c, r[i]]))));
  const latest = versions.filter((v) => v.PVState === 'Latest');
  if (latest.length !== 1) throw new Error(`expected one Latest price version, found ${latest.length}`);
  const pvid = Number(latest[0].PVID);

  const tmpDir = path.join(opts.out, '.staging');
  fs.mkdirSync(tmpDir, { recursive: true });
  const tmp = path.join(tmpDir, 'staging.sqlite');
  fs.rmSync(tmp, { force: true });
  const db = new DatabaseSync(tmp);
  db.exec('pragma journal_mode = off; pragma synchronous = off; pragma page_size = 8192;');
  const tables: StagedTable[] = [];
  let env = '', completed = '';
  for (const file of files) {
    const t = { file: path.basename(file) } as StagedTable;
    const open: { insert?: StatementSync } = {};
    let keep: number[] = [], pvAt = -1;
    const hash = crypto.createHash('sha1');
    const byVersion: Record<string, number> = {};
    const read = await readDump(file, (h) => {
      Object.assign(t, { database: h.database ?? '', table: h.table, columns: h.columns.length, dropped: [] });
      const secret = secretTable(h.table);
      if (secret) { t.skipped = secret; return null; }
      keep = h.columns.map((_, i) => i).filter((i) => !SECRET_COLUMN.test(h.columns[i]));
      t.dropped = h.columns.filter((c) => SECRET_COLUMN.test(c));
      const cols = keep.map((i) => h.columns[i]);
      if (h.table !== 'priceversions') pvAt = h.columns.indexOf('PVID');
      if (pvAt >= 0) t.filter = `PVID = ${pvid}`;
      db.exec(`create table ${q(h.table)} (${cols.map(q).join(', ')})`);
      open.insert = db.prepare(`insert into ${q(h.table)} values (${cols.map(() => '?').join(', ')})`);
      db.exec('begin');
      return (r) => {
        if (pvAt >= 0) {
          const v = String(r[pvAt]);
          byVersion[v] = (byVersion[v] ?? 0) + 1;
          if (r[pvAt] !== pvid) return;
        }
        const row = keep.map((i) => r[i]);
        hash.update(JSON.stringify(row) + '\n');
        open.insert!.run(...row);
      };
    });
    if (open.insert) db.exec('commit');
    if (read.head.database) env ||= /_(preprod|prod|production|uat|staging|dev)_/.exec(read.head.database)?.[1] ?? 'unknown';
    if (read.completed && read.completed > completed) completed = read.completed;
    if (read.rows !== null) {
      t.loaded = pvAt >= 0 ? byVersion[String(pvid)] ?? 0 : read.rows;
      t.sha1 = hash.digest('hex');
      if (pvAt >= 0) t.byVersion = byVersion;
    } else t.loaded = null;
    tables.push(t);
    log(`${t.table.padEnd(44)} ${t.skipped ? `not read: ${t.skipped}` : `${t.loaded} rows${t.filter ? ` of ${read.rows} (${t.filter})` : ''}${t.dropped.length ? `, dropped ${t.dropped.join(', ')}` : ''}`}`);
  }
  for (const [table, cols] of INDEXES) {
    if (tables.some((t) => t.table === table && t.loaded !== null)) db.exec(`create index ${q(`ix_${table}_${cols.join('_')}`)} on ${q(table)} (${cols.map(q).join(', ')})`);
  }
  const id = `${env}-${completed.slice(0, 10)}`;
  const manifest: Manifest = {
    id, env, completed, latest: { pvid, name: String(latest[0].PVName ?? '') }, tables,
    staged: { at: new Date().toISOString(), seconds: 0, bytes: 0 },
  };
  db.exec('create table _manifest (body)');
  db.prepare('insert into _manifest values (?)').run(JSON.stringify({ ...manifest, staged: undefined }));
  db.close();
  const dir = path.join(opts.out, id);
  fs.mkdirSync(dir, { recursive: true });
  fs.renameSync(tmp, path.join(dir, 'staging.sqlite'));
  fs.rmSync(tmpDir, { recursive: true, force: true });
  manifest.staged = { at: manifest.staged.at, seconds: Math.round((performance.now() - t0) / 100) / 10, bytes: fs.statSync(path.join(dir, 'staging.sqlite')).size };
  fs.writeFileSync(path.join(dir, 'manifest.json'), JSON.stringify(manifest, null, 2));
  return manifest;
}

/** What makes two stages of a dump the same: every table's columns, rows loaded and their hash. */
export function sameStage(a: Manifest, b: Manifest): string[] {
  const key = (m: Manifest) => new Map(m.tables.map((t) => [t.table, `${t.columns}|${t.loaded}|${t.sha1 ?? ''}|${t.dropped.join(',')}`]));
  const ka = key(a), kb = key(b), out: string[] = [];
  for (const [t, v] of ka) if (kb.get(t) !== v) out.push(t);
  for (const t of kb.keys()) if (!ka.has(t)) out.push(t);
  if (a.latest.pvid !== b.latest.pvid) out.push('latest price version');
  return out;
}

/** Open a stage read only. */
export function openStage(dir: string): { db: DatabaseSync; manifest: Manifest } {
  const manifest = JSON.parse(fs.readFileSync(path.join(dir, 'manifest.json'), 'utf8')) as Manifest;
  return { db: new DatabaseSync(path.join(dir, 'staging.sqlite'), { readOnly: true }), manifest };
}
