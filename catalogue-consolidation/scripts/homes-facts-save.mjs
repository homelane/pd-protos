// Project Atom: each R2P home's facts from their saved pages into .data/quotes/homes-facts.txt (scripts/homes-facts.sql;
// PD, 30 Nov 2026: city, order value, the smallest and largest order). Pages tagged 'hf:1@<start>' and the head 'hf:head'
// are found in the files given, in any order; the text must come out at its exact length, decode to the head's raw
// length and row count, and every home must be one of the quote store's homes, or nothing is written.
//   node scripts/homes-facts-save.mjs <saved page file> …
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
const ROOT = path.resolve(import.meta.dirname, '..'), OUT = path.join(ROOT, '.data/quotes');
const rowsOf = (f) => { let j = JSON.parse(fs.readFileSync(f, 'utf8')); if (Array.isArray(j)) j = JSON.parse(j[0].text); return j.result_set?.data ?? []; };
let head = null; const pages = new Map(); let len = null;
for (const f of process.argv.slice(2)) for (const r of rowsOf(f)) {
  if (r[0] === 'hf:head') head = JSON.parse(r[2]);
  const m = /^hf:1@(\d+)$/.exec(r[0] ?? ''); if (m) { pages.set(Number(m[1]), r[2]); len = Number(r[1]); }
}
if (!head) throw new Error('no hf:head row');
let t = ''; for (const [s, x] of [...pages].sort((a, b) => a[0] - b[0])) { if (s - 1 > t.length) throw new Error(`a gap before ${s}`); t = t.slice(0, s - 1) + x; }
if (t.length !== head.len || t.length !== len) throw new Error(`${t.length} characters, ${head.len} expected`);
const raw = zlib.zstdDecompressSync(Buffer.from(t, 'base64')).toString('utf8');
if (raw.length !== head.raw) throw new Error(`decoded to ${raw.length}, ${head.raw} expected`);
const rows = raw.split('\n'); if (rows.length !== head.n) throw new Error(`${rows.length} rows, ${head.n} expected`);
// matched to the store's homes by brand and customer: a home with two R2P quotes on the same day may show the other one
// here (the store's first run left that tie open); its city, BHK and order are the home's, so they hold either way
const store = new Map(fs.readFileSync(path.join(OUT, 'homes.txt'), 'utf8').split('\n').map((l) => { const f = l.split('^'); return [`${f[1]}|${f[2]}`, f[3]]; }));
const miss = rows.filter((l) => { const f = l.split('^'); return !store.has(`${f[0]}|${f[1]}`); });
if (miss.length || store.size !== rows.length) throw new Error(`${miss.length} homes not in the quote store; ${store.size} there, ${rows.length} here`);
const otherQuote = rows.filter((l) => { const f = l.split('^'); return store.get(`${f[0]}|${f[1]}`) !== f[2]; }).length;
fs.writeFileSync(path.join(OUT, 'homes-facts.txt'), raw);
const meta = JSON.parse(fs.readFileSync(path.join(OUT, 'meta.json'), 'utf8'));
meta.files['homes-facts.txt'] = 'br^customer_id^quote_id^showroom^price version^city^city source (quote, customer)^bhk^floor plan^project price^core quote^HDS quote^woodwork+accessories before discount^after discount^woodwork after^accessories after^DC order value^DC modular^DC site^DC region (scripts/homes-facts.sql: SC_PRO_CATEGORY_DATA and _DC, CATEGORY_WW_AND_ACC, DC_LEAD_CATEGORY_HANDOVER_DATA)';
meta.facts = { made: new Date().toISOString(), ...head, otherQuote };
fs.writeFileSync(path.join(OUT, 'meta.json'), JSON.stringify(meta, null, 2));
console.log(JSON.stringify({ ...head, otherQuote }));
