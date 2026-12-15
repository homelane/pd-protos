// Search both sites' content, or run SQL on data/content.db.
//
//   node query.mjs "mumbai 2bhk cost"                   best-matching sections from both sites
//   node query.mjs "warranty" --faq                     questions and answers instead
//   node query.mjs "society rules" --city mumbai        only sections that mention Mumbai
//   node query.mjs "kitchen" --site designcafe --type article --limit 20
//   node query.mjs --sql "SELECT type, count(*) FROM pages WHERE status='in scope' GROUP BY 1"
//
// Words are matched with stemming ("kitchens" finds "kitchen"); quote a phrase inside the
// search ('"false ceiling" bedroom'); OR, AND, NOT and brackets work as in SQLite FTS5.
import { DatabaseSync } from 'node:sqlite';
import { dir, args } from './lib.mjs';

const o = args();
const db = new DatabaseSync(dir('content.db'), { readOnly: true });
const limit = Number(o.limit ?? 10);
const wrap = (s, n = 110) => s.replace(/\s+/g, ' ').replace(new RegExp(`(.{1,${n}})(\\s|$)`, 'g'), '      $1\n').trimEnd();

if (o.sql) {
  const rows = db.prepare(String(o.sql)).all();
  console.table(rows.slice(0, Number(o.limit ?? 200)));
  process.exit(0);
}

const text = o._.join(' ').trim();
if (!text) { console.log('Usage: node query.mjs "words to find" [--faq] [--site homelane|designcafe] [--type article] [--city mumbai] [--limit 10] | --sql "SELECT …"'); process.exit(0); }
// Plain words become an AND search; anything with quotes or operators is passed through as written
const match = /["()]|\b(AND|OR|NOT)\b/.test(text) ? text : text.split(/\s+/).map((w) => `"${w.replace(/"/g, '')}"`).join(' AND ');
const where = [`status = 'in scope'`];
const params = [match];
if (o.site) { where.push('site = ?'); params.push(String(o.site)); }
if (o.type) { where.push('type = ?'); params.push(String(o.type)); }
if (o.city) { where.push(o.faq ? 'city = ?' : `cities LIKE ?`); params.push(o.faq ? String(o.city) : `% ${o.city} %`); }

if (o.faq) {
  const rows = db.prepare(`SELECT f.site, f.url, f.q, f.a, f.source, f.visible FROM faqs_fts JOIN faqs f ON f.id = faqs_fts.rowid
    WHERE faqs_fts MATCH ? AND banner = 0 AND ${where.join(' AND ')} ORDER BY bm25(faqs_fts, 3.0, 1.0) LIMIT ?`).all(...params, limit * 3);
  const seen = new Set();
  let n = 0;
  for (const r of rows) {
    const k = r.site + r.q.toLowerCase();
    if (seen.has(k) || n >= limit) continue;
    seen.add(k); n++;
    console.log(`\n${n}. [${r.site}] ${r.q}${r.visible ? '' : '   (in schema only, not on the page)'}\n${wrap(r.a.slice(0, 500))}\n      ${r.url}`);
  }
  if (!n) console.log('No questions found.');
} else {
  const rows = db.prepare(`SELECT c.site, c.url, c.type, c.page_title, c.heading, c.words,
      snippet(chunks_fts, 1, '«', '»', ' … ', 40) AS snip FROM chunks_fts JOIN chunks c ON c.id = chunks_fts.rowid
    WHERE chunks_fts MATCH ? AND ${where.map((w) => 'c.' + w).join(' AND ')} ORDER BY bm25(chunks_fts, 4.0, 1.0) LIMIT ?`).all(...params, limit);
  rows.forEach((r, i) => console.log(`\n${i + 1}. [${r.site} · ${r.type}] ${r.page_title}\n   § ${r.heading} (${r.words} words)\n${wrap(r.snip)}\n      ${r.url}`));
  if (!rows.length) console.log('No sections found.');
}
