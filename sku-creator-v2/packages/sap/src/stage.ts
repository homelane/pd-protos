// Stage S0 (PD, 8 Nov 2026): an SAP extract, every file in its drop folder, into a staging store beside V2's store and
// never inside it, read only from then on. It is the evidence every proposal cites. Only the fields V2 reads are kept,
// as SAP wrote them (the rules parse them); a column named like a bank detail, a tax or identity number or a secret is
// never loaded. Files are read in name order and each one's rows hashed, so staging the same extract again gives the
// same store and says so.
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { fieldOf, kindOf, parseDelimited, type Kind } from './read.ts';

/** A column never loaded, whatever it is called (rule sap.private). */
export const PRIVATE_COLUMN = /bank|iban|ifsc|swift|acct|account no|account number|\bpan\b|aadhaar|passport|password|token|secret/i;
export const COLUMNS: Record<Kind, string[]> = {
  materials: ['MATNR', 'MAKTX', 'MTART', 'MATKL', 'MEINS', 'LVORM', 'MSTAE', 'WERKS', 'STEUC', 'BISMT'],
  prices: ['MATNR', 'MAKTX', 'MEINS', 'INFNR', 'LIFNR', 'EKORG', 'WERKS', 'NETPR', 'PEINH', 'BPRME', 'WAERS', 'DATAB', 'DATBI'],
  valuation: ['MATNR', 'WERKS', 'VPRSV', 'VERPR', 'STPRS', 'PEINH'],
  units: ['MATNR', 'MEINS', 'MEINH', 'UMREZ', 'UMREN'],
  vendors: ['LIFNR', 'NAME1'],
};

export interface StagedFile { file: string; sha256: string; kind: Kind | null; rows: number; fields: string[]; dropped: string[]; ignored: string[] }
export interface Manifest { id: string; as_of: string; source: string; staged_at: string; files: StagedFile[]; tables: Record<Kind, number>; sha256: string }

const EXT = /\.(csv|tsv|txt)$/i;
/** Every file of an extract, staged into <out>/<id>/stage.sqlite with its manifest. */
export function stage(o: { drop: string; out: string; as_of: string; source?: string; now?: () => string }): Manifest {
  if (!fs.existsSync(o.drop)) throw new Error(`no SAP extract at ${o.drop}`);
  const files = fs.readdirSync(o.drop).filter((f) => EXT.test(f) && !f.startsWith('.')).sort();
  if (!files.length) throw new Error(`no .csv, .tsv or .txt file in ${o.drop} (an Excel file is saved as CSV first)`);
  const id = `sap-${o.as_of}`, dir = path.join(o.out, id);
  fs.mkdirSync(dir, { recursive: true });
  const file = path.join(dir, 'stage.sqlite');
  for (const f of [file, `${file}-wal`, `${file}-shm`]) fs.rmSync(f, { force: true });
  const db = new DatabaseSync(file);
  db.exec('create table files (file text primary key, sha256 text, kind text, rows int)');
  for (const [k, cols] of Object.entries(COLUMNS)) db.exec(`create table ${k} (file text, line int, ${cols.map((c) => `${c} text`).join(', ')})`);
  const staged: StagedFile[] = [], tables = { materials: 0, prices: 0, valuation: 0, units: 0, vendors: 0 } as Record<Kind, number>;
  const all = crypto.createHash('sha256');
  for (const f of files) {
    const text = fs.readFileSync(path.join(o.drop, f), 'utf8');
    const rows = parseDelimited(text);
    const head = rows[0] ?? [];
    const at = new Map<string, number>(), dropped: string[] = [], ignored: string[] = [];
    head.forEach((h, i) => {
      if (PRIVATE_COLUMN.test(h)) { dropped.push(h); return; }
      const fld = fieldOf(h);
      if (fld && !at.has(fld)) at.set(fld, i); else ignored.push(h);
    });
    const kind = kindOf(new Set(at.keys()));
    const h = crypto.createHash('sha256');
    let n = 0;
    if (kind) {
      const cols = COLUMNS[kind];
      db.exec('begin');
      const ins = db.prepare(`insert into ${kind} (file, line, ${cols.join(', ')}) values (?, ?, ${cols.map(() => '?').join(', ')})`);
      rows.slice(1).forEach((r, i) => {
        const vals = cols.map((c) => (at.has(c) ? String(r[at.get(c)!] ?? '').trim() : ''));
        ins.run(f, i + 2, ...vals);
        h.update(JSON.stringify(vals));
        n++;
      });
      db.exec('commit');
      tables[kind] += n;
    }
    const sha = h.digest('hex');
    db.prepare('insert into files values (?, ?, ?, ?)').run(f, sha, kind, n);
    all.update(`${f}:${kind}:${sha}`);
    staged.push({ file: f, sha256: sha, kind, rows: n, fields: [...at.keys()], dropped, ignored });
  }
  db.close();
  const m: Manifest = { id, as_of: o.as_of, source: o.source ?? o.drop, staged_at: (o.now ?? (() => new Date().toISOString()))(), files: staged, tables, sha256: all.digest('hex') };
  fs.writeFileSync(path.join(dir, 'manifest.json'), JSON.stringify(m, null, 2) + '\n');
  return m;
}

/** A stage, read only. */
export function openStage(dir: string): { db: DatabaseSync; manifest: Manifest } {
  return { db: new DatabaseSync(path.join(dir, 'stage.sqlite'), { readOnly: true }), manifest: JSON.parse(fs.readFileSync(path.join(dir, 'manifest.json'), 'utf8')) };
}
