// Copied from SKU Creator v1 (server/src/services/xlsx.ts, 6 Nov 2026), unchanged but for this note and the CSV reader
// at the end: V2 reads a vendor's shade card with it, and never changes v1.
// Reads an .xlsx workbook with Node alone (no spreadsheet library): the zip's central directory, each sheet's cells as
// text by row and column, shared strings resolved. Enough for the Core Finish Sheet; formulas come back as their
// cached value, and formatting is ignored.
import fs from 'node:fs';
import { inflateRawSync } from 'node:zlib';

/** a sheet as rows of cells: rows[r][c] is the text in row r + 1, column c (A = 0); missing cells are '' */
export type SheetRows = string[][];

function unzip(buf: Buffer): Map<string, Buffer> {
  // the end-of-central-directory record sits in the last 64 KB
  let eocd = -1;
  for (let i = buf.length - 22; i >= Math.max(0, buf.length - 65557); i--) if (buf.readUInt32LE(i) === 0x06054b50) { eocd = i; break; }
  if (eocd < 0) throw new Error('not a zip file');
  const count = buf.readUInt16LE(eocd + 10);
  let p = buf.readUInt32LE(eocd + 16);
  const out = new Map<string, Buffer>();
  for (let n = 0; n < count; n++) {
    if (buf.readUInt32LE(p) !== 0x02014b50) throw new Error('bad zip directory');
    const method = buf.readUInt16LE(p + 10), size = buf.readUInt32LE(p + 20);
    const nameLen = buf.readUInt16LE(p + 28), extraLen = buf.readUInt16LE(p + 30), commentLen = buf.readUInt16LE(p + 32);
    const local = buf.readUInt32LE(p + 42), name = buf.toString('utf8', p + 46, p + 46 + nameLen);
    const start = local + 30 + buf.readUInt16LE(local + 26) + buf.readUInt16LE(local + 28);
    const raw = buf.subarray(start, start + size);
    out.set(name, method === 8 ? inflateRawSync(raw) : Buffer.from(raw));
    p += 46 + nameLen + extraLen + commentLen;
  }
  return out;
}

const unescape = (s: string) => s.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'")
  .replace(/&#(\d+);/g, (_, d) => String.fromCodePoint(Number(d))).replace(/&#x([0-9a-f]+);/gi, (_, h) => String.fromCodePoint(parseInt(h, 16))).replace(/&amp;/g, '&');
const texts = (xml: string) => unescape([...xml.matchAll(/<t[^>]*>([\s\S]*?)<\/t>/g)].map((m) => m[1]).join(''));
const column = (ref: string) => [...ref].reduce((n, ch) => n * 26 + ch.charCodeAt(0) - 64, 0) - 1;

/** every sheet of the workbook by its name */
export function readXlsx(file: string): Record<string, SheetRows> {
  const zip = unzip(fs.readFileSync(file));
  const str = (name: string) => zip.get(name)?.toString('utf8') ?? '';
  const shared = [...str('xl/sharedStrings.xml').matchAll(/<si>([\s\S]*?)<\/si>/g)].map((m) => texts(m[1]));
  const rels = new Map([...str('xl/_rels/workbook.xml.rels').matchAll(/<Relationship\b[^>]*>/g)].map((m) => {
    const id = /Id="([^"]+)"/.exec(m[0])![1], target = /Target="([^"]+)"/.exec(m[0])![1];
    return [id, target.startsWith('/') ? target.slice(1) : `xl/${target}`] as const;
  }));
  const out: Record<string, SheetRows> = {};
  for (const m of str('xl/workbook.xml').matchAll(/<sheet\b[^>]*>/g)) {
    const name = unescape(/name="([^"]+)"/.exec(m[0])![1]), rid = /r:id="([^"]+)"/.exec(m[0])![1];
    const xml = str(rels.get(rid) ?? ''), rows: SheetRows = [];
    for (const c of xml.matchAll(/<c r="([A-Z]+)(\d+)"([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g)) {
      const [, col, row, attrs, inner = ''] = c;
      const type = /t="(\w+)"/.exec(attrs)?.[1], v = /<v>([\s\S]*?)<\/v>/.exec(inner)?.[1];
      const val = type === 's' && v != null ? shared[Number(v)] ?? '' : type === 'inlineStr' ? texts(inner) : v != null ? unescape(v) : '';
      if (!val) continue;
      const r = Number(row) - 1;
      (rows[r] ??= [])[column(col)] = val;
    }
    for (let r = 0; r < rows.length; r++) rows[r] = Array.from(rows[r] ?? [], (x) => x ?? '');
    out[name] = rows;
  }
  return out;
}

/** A CSV file as one sheet's rows (quoted cells, doubled quotes inside them). */
export function readCsv(file: string): SheetRows {
  const text = fs.readFileSync(file, 'utf8').replace(/^﻿/, '');
  const rows: SheetRows = [];
  let row: string[] = [], cell = '', quoted = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (quoted) { if (ch === '"' && text[i + 1] === '"') { cell += '"'; i++; } else if (ch === '"') quoted = false; else cell += ch; continue; }
    if (ch === '"') quoted = true;
    else if (ch === ',') { row.push(cell); cell = ''; }
    else if (ch === '\n' || ch === '\r') { if (ch === '\r' && text[i + 1] === '\n') i++; row.push(cell); rows.push(row); row = []; cell = ''; }
    else cell += ch;
  }
  if (cell || row.length) { row.push(cell); rows.push(row); }
  return rows;
}
