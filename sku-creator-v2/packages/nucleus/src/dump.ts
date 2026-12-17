// Nucleus's database dumps (mysqldump, one file a table) read as a stream, for the ingest's staging store (PD, 6 Nov
// 2026). A file gives its table's columns from its CREATE TABLE, then its rows from its INSERTs, one tuple at a time, so
// a 1.3 GB markup table never sits in memory. Values come back as MySQL wrote them: numbers as numbers, NULL as null,
// strings unescaped. Nothing here decides what is kept: the caller says, table by table, whether rows are read at all.
import fs from 'node:fs';
import readline from 'node:readline';

export type Cell = string | number | null;
export interface DumpHead { table: string; database: string | null; columns: string[] }
export interface DumpRead { head: DumpHead; rows: number | null; completed: string | null }

const ESC: Record<string, string> = { n: '\n', r: '\r', t: '\t', '0': '\0', Z: '\x1a', b: '\b' };
const NUM = /^-?\d+(\.\d+)?(e[-+]?\d+)?$/i;

/** The rows of one INSERT's VALUES list, read from position i: (..),(..),...; each handed to `row`. Returns the count. */
export function tuples(s: string, i: number, row: (r: Cell[]) => void): number {
  const n = s.length;
  let count = 0;
  while (i < n) {
    let c = s.charCodeAt(i);
    while (i < n && (c === 32 || c === 44 || c === 10 || c === 13)) c = s.charCodeAt(++i);
    if (i >= n || c === 59) break;
    if (c !== 40) throw new Error(`expected ( at ${i}: ${s.slice(Math.max(0, i - 20), i + 20)}`);
    i++;
    const r: Cell[] = [];
    for (;;) {
      if (s.startsWith("_binary '", i)) i += 8;
      if (s.charCodeAt(i) === 39) {
        // a quoted string: backslash escapes and doubled quotes, as mysqldump writes them
        let buf = '', from = ++i;
        for (;;) {
          const d = s.charCodeAt(i);
          if (d === 92) { buf += s.slice(from, i); const x = s[i + 1]; buf += ESC[x] ?? x; i += 2; from = i; }
          else if (d === 39 && s.charCodeAt(i + 1) === 39) { buf += s.slice(from, i) + "'"; i += 2; from = i; }
          else if (d === 39) { buf += s.slice(from, i); i++; break; }
          else if (i >= n) throw new Error('a string runs past the end of its line');
          else i++;
        }
        r.push(buf);
      } else {
        let j = i;
        while (j < n) { const d = s.charCodeAt(j); if (d === 44 || d === 41) break; j++; }
        const tok = s.slice(i, j).trim();
        i = j;
        r.push(tok === 'NULL' ? null : NUM.test(tok) ? Number(tok) : tok);
      }
      while (s.charCodeAt(i) === 32) i++;
      const d = s.charCodeAt(i);
      if (d === 44) { i++; continue; }
      if (d === 41) { i++; break; }
      throw new Error(`expected , or ) at ${i}: ${s.slice(Math.max(0, i - 20), i + 20)}`);
    }
    row(r);
    count++;
  }
  return count;
}

/** One dump file: `head` is told the table and its columns once its CREATE TABLE is read, and gives back what to do
 *  with each row, or null to leave the rows unread (a table holding credentials is never parsed past its columns). */
export async function readDump(file: string, head: (h: DumpHead) => ((r: Cell[]) => void) | null): Promise<DumpRead> {
  const lines = readline.createInterface({ input: fs.createReadStream(file, { encoding: 'utf8', highWaterMark: 1 << 20 }), crlfDelay: Infinity });
  let database: string | null = null, completed: string | null = null, table = '';
  let columns: string[] | null = null, creating = false, onRow: ((r: Cell[]) => void) | null = null, told = false, rows: number | null = null;
  for await (const line of lines) {
    if (line.startsWith('-- Host:')) { database = /Database: (\S+)/.exec(line)?.[1] ?? null; continue; }
    if (line.startsWith('-- Dump completed on')) { completed = line.slice(20).trim().replace(/\s+/, ' '); continue; }
    if (line.startsWith('CREATE TABLE')) { table = /`([^`]+)`/.exec(line)![1]; columns = []; creating = true; continue; }
    if (creating) {
      const m = /^\s+`([^`]+)`\s/.exec(line);
      if (m) columns!.push(m[1]);
      else if (line.startsWith(')')) {
        creating = false; told = true;
        onRow = head({ table, database, columns: columns! });
        if (onRow) rows = 0;
      }
      continue;
    }
    if (onRow && line.startsWith('INSERT INTO')) rows! += tuples(line, line.indexOf(' VALUES ') + 8, onRow);
  }
  if (!told) throw new Error(`${file}: no CREATE TABLE`);
  return { head: { table, database, columns: columns ?? [] }, rows, completed };
}
