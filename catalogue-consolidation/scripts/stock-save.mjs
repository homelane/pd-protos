// Project Atom: SAP stock beside every element of the year's quotes, from its saved pages into .data/quotes/sap-stock.txt
// (scripts/stock-pull.sql; PD, 30 Nov 2026: "check for MSL and JIT and add that as a factor here ... with the SAP stock
// pull").
//   node scripts/stock-save.mjs <saved result> [<saved result> …]
// Each saved result is the connector's JSON (or the same wrapped as [{ text }]) with rows [tag, len, txt]: the head
// 'st:head' and pages 'st:1@<start>'. The pages must join to the length they carry and decode (base64, ZSTD) to the
// head's counts, or nothing is written. Rows: k^br^mk^code,code,… (a key's SAP codes) and
// c^code^group^stock_qty^stock_value^open_po^c90 (a code SAP's inventory view has: its purchasing group, MSL when any
// location holds it to a minimum stock level; today's stock and value, summed over every location).
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';

const ROOT = path.resolve(import.meta.dirname, '..'), OUT = path.join(ROOT, '.data/quotes');
const files = process.argv.slice(2); if (!files.length) { console.error('usage: node scripts/stock-save.mjs <saved result> …'); process.exit(2); }
function rowsOf(file) {
  let j = JSON.parse(fs.readFileSync(file, 'utf8'));
  if (Array.isArray(j)) j = JSON.parse(j[0].text);
  return j.result_set?.data ?? [];
}
let head = null; const pages = new Map();
for (const f of files) for (const r of rowsOf(f)) {
  if (r[0] === 'st:head') head = JSON.parse(r[2]);
  const m = /^st:1@(\d+)$/.exec(r[0] ?? ''); if (m) pages.set(Number(m[1]), { s: r[2] ?? '', len: Number(r[1]) });
}
if (!head) throw new Error('no st:head row');
const ps = [...pages.entries()].sort((a, b) => a[0] - b[0]);
if (!ps.length || new Set(ps.map(([, p]) => p.len)).size !== 1) throw new Error(ps.length ? 'pages disagree on their length' : 'no pages');
let t = '';
for (const [start, p] of ps) { if (start - 1 > t.length) throw new Error(`a gap before ${start}`); t = t.slice(0, start - 1) + p.s; }
if (t.length !== head.len) throw new Error(`${t.length} characters of ${head.len}`);
const raw = zlib.zstdDecompressSync(Buffer.from(t, 'base64')).toString('utf8');
const rows = raw.split('\n'), nk = rows.filter((r) => r.startsWith('k^')).length, nc = rows.filter((r) => r.startsWith('c^')).length;
if (nk !== head.n || nc !== head.found || raw.length !== head.raw) throw new Error(`${nk} keys (head ${head.n}), ${nc} codes (head ${head.found}), ${raw.length} characters (head ${head.raw})`);
const codes = new Map(rows.filter((r) => r.startsWith('c^')).map((r) => r.split('^')).map((c) => [c[1], c]));
const found = rows.filter((r) => r.startsWith('k^') && r.split('^').at(-1).split(',').some((c) => codes.has(c))).length;
fs.mkdirSync(OUT, { recursive: true });
fs.writeFileSync(path.join(OUT, 'sap-stock.txt'), raw);
fs.writeFileSync(path.join(OUT, 'sap-stock.json'), JSON.stringify({ made: new Date().toISOString(), source: 'HDW.UTILS.INVENTORY_VIEW, by the SAP codes (erp_sku_id) on the year\'s R2P quote lines', keys: head.n, codes: head.found, found, value: head.value, note: 'stock and value are today\'s, summed over every location; keys found: keys with at least one code in SAP\'s inventory view' }, null, 1));
console.log(`sap-stock: ${nk} keys, ${found} with a code in SAP's inventory view; ${nc} codes, ₹${(head.value / 1e7).toFixed(2)}Cr in stock today`);
