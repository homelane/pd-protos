// Project Atom: saved Snowflake result pages back into the files the build reads (PD, 28 Nov 2026: everything on R2P
// quotes). A big LISTAGG cell is read in SUBSTR pages over RESULT_SCAN; the connector saves each page to a file.
//   node scripts/pages.mjs <kind> --len <characters> --head '<json of the query's small columns>' <file>@<start> …
// Each page is a file and the 1-based character it starts at; pages may overlap. The text must come out at --len exactly.
// Kinds:
//   modules    scripts/modules-use.sql (all three sets): .data/modules-use/<set>.json   head: {n, homes, cats}
//   materials  scripts/modules-materials.sql (all sets): .data/modules-use/<set>-materials.json   head: {n}
//   margins    scripts/modules-margins.sql (main and other): margins.json, margins-other.json   head: {n, query}
//   depth      scripts/depth.sql: depth.json   head: {n, totals, query}
//   items      scripts/quotes.sql query 2: the items list in quotes.json   head: {n, query}
import fs from 'node:fs';
import path from 'node:path';

const ROOT = path.resolve(import.meta.dirname, '..'), OUT = path.join(ROOT, '.data/modules-use');
const RULE = 'R2P quotes: every home that reached R2P (production_start) in the 12 months to 28 Nov 2026, on its R2P quote (the latest production_start quote on or before its R2P date)';
const SETCATS = { kitchen: 'kitchen category', wardrobes: 'Wardrobe, Loft and Storage categories (D- and -DC/-QP marks dropped, Storio as Wardrobe)', other: 'Miscelleneous, Accent Furniture, Space Savers, Parna and Tula categories' };

/** a page's text: the connector's JSON (data[0], last column) or plain text */
function pageText(file) {
  const raw = fs.readFileSync(file, 'utf8');
  try { let j = JSON.parse(raw); if (Array.isArray(j)) j = JSON.parse(j[0].text); const row = j.result_set.data[0]; return row[row.length - 1] ?? ''; } catch { return raw; }
}
export function join(specs, len) {
  const parts = specs.map((s) => { const i = s.lastIndexOf('@'); return { file: s.slice(0, i), start: Number(s.slice(i + 1)) }; }).sort((a, b) => a.start - b.start);
  let t = '';
  for (const p of parts) {
    const x = pageText(p.file);
    if (p.start - 1 > t.length) throw new Error(`a gap before character ${p.start}`);
    t = t.slice(0, p.start - 1) + x; // a later page overwrites any overlap with the same characters
  }
  if (len != null && t.length !== len) throw new Error(`${t.length} characters joined, ${len} expected: a page is missing or out of order`);
  return t;
}
const write = (f, o) => { fs.writeFileSync(path.join(OUT, f), JSON.stringify(o)); console.log(`${f}: ${(o.rows ?? o.items ?? []).length ?? ''} rows`); };

const a = process.argv.slice(2), kind = a[0], opt = (k) => { const i = a.indexOf(`--${k}`); return i < 0 ? null : a[i + 1]; };
const head = JSON.parse(opt('head') ?? '{}'), len = opt('len') == null ? null : Number(opt('len'));
const files = a.slice(1).filter((x, i, arr) => !x.startsWith('--') && !['--len', '--head'].includes(arr[i - 1]));
const t = join(files, len), lines = t.split('\n').filter(Boolean), made = new Date().toISOString().slice(0, 10);
if (head.n != null && lines.length !== Number(head.n)) throw new Error(`${lines.length} rows read, ${head.n} in the query`);

if (kind === 'modules') {
  // st^br^id^name^homes^h2^pieces^catHomes^layers^sizes^shades^cat: each set's file keeps the row without its set
  const homes = {}; for (const x of String(head.homes).split(',')) { const [k, v] = x.split('='); const [st, br] = k.split(':'); ((homes[st] ??= {})[br] ??= {}).all = Number(v); }
  for (const x of String(head.cats).split(',')) { const [k, v] = x.split('='); const [st, br, cat] = k.split(':'); ((homes[st] ??= {})[br] ??= {})[cat] = Number(v); }
  for (const st of ['kitchen', 'wardrobes', 'other']) {
    const rows = lines.map((l) => l.split('^')).filter((r) => r[0] === st).map((r) => r.slice(1));
    if (rows.some((r) => r.length !== 11)) throw new Error(`${st}: a row without its 11 fields`);
    write(`${st}.json`, { rule: `${RULE}; ${SETCATS[st]}; scripts/modules-use.sql`, made, query: head.query ?? null, rows, homes: homes[st] });
  }
} else if (kind === 'materials') {
  for (const st of ['kitchen', 'wardrobes', 'other']) {
    const rows = lines.map((l) => l.split('^')).filter((r) => r[0] === st).map((r) => r.slice(1));
    if (rows.some((r) => r.length !== 11)) throw new Error(`${st}: a material row without its 11 fields`);
    write(`${st}-materials.json`, { rule: `${SETCATS[st]}, R2P quotes; every quote line by Nucleus ID`, made, rows });
  }
} else if (kind === 'margins') {
  // set^br^module^homes^sp^net^base^cost^known^own_sp^layers
  for (const [set, f, what] of [['main', 'margins.json', 'every line of a module in the kitchen, wardrobe, loft and storage categories'], ['other', 'margins-other.json', 'every line of a module in the Miscelleneous, Accent Furniture, Space Savers, Parna and Tula categories']]) {
    const rows = lines.map((l) => l.split('^')).filter((r) => r[0] === set).map((r) => r.slice(1));
    if (rows.some((r) => r.length !== 10)) throw new Error(`${set}: a margin row without its 10 fields`);
    write(f, { rule: `${RULE}; ${what}; list, net of the home's own discount, base, buying cost; scripts/modules-margins.sql`, made, query: head.query ?? null, rows });
  }
} else if (kind === 'depth') {
  const rows = { HL: {}, DC: {} };
  for (const l of lines) { const [br, lvl, k, h, q, u, sp, net, cost] = l.split('^'); ((rows[br] ??= {})[lvl] ??= {})[k] = [Number(h), q === '' ? null : Number(q), u || null, sp === '' ? null : Number(sp), net === '' ? null : Number(net), cost === '' ? null : Number(cost)]; }
  const projectNet = Object.fromEntries(String(head.totals).split(',').map((x) => x.split('=')).map(([b, v]) => [b, Number(v)]));
  fs.writeFileSync(path.join(OUT, 'depth.json'), JSON.stringify({ rule: `${RULE}; every line of every R2P quote at the keys each input loop counts homes by; scripts/depth.sql`, made, query: head.query ?? null, projectNet, rows }));
  console.log(`depth.json: ${lines.length} keys; project net ${JSON.stringify(projectNet)}`);
} else if (kind === 'items') {
  const f = path.join(OUT, 'quotes.json'), q = JSON.parse(fs.readFileSync(f, 'utf8'));
  q.items = lines.map((l) => { const [br, type, nid, name, homes, value] = l.split('^'); return { br, type, nid: Number(nid), name, homes: Number(homes), value: Number(value) }; });
  q.itemsQuery = head.query ?? null;
  fs.writeFileSync(f, JSON.stringify(q)); console.log(`quotes.json items: ${q.items.length}`);
} else throw new Error('kind: modules, materials, margins, depth or items');
