// Puts everything extract.mjs wrote into one SQLite file you can query: data/content.db.
//
//   node db.mjs
//
// Tables (site is 'homelane' or 'designcafe'; status 'in scope' or 'excluded'):
//   pages      one row a page: type, template, title, H1, words, dates, depth, links in, city, tags
//   chunks     each page cut at its H2 headings (long sections cut again): the unit to quote or reuse,
//              tagged with rooms, intents, home sizes and cities; chunks_fts searches heading and text
//   faqs       every question and answer, q_folded groups questions that differ only by place or brand;
//              faqs_fts searches them
//   claims     sentences stating studios, cities, homes, designers, warranty, delivery days or a price
//   studios    one row a studio or office from LocalBusiness schema
//   sitemap    every sitemap entry and what it led to
//   links, external_links, images
//   cities     every city either site has pages for, with page counts
// Tags come from taxonomy.json. Read with any SQLite tool, or `node query.mjs`.
import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { SITES, ROOT, dir, readJsonl } from './lib.mjs';

const TAX = JSON.parse(fs.readFileSync(path.join(ROOT, 'taxonomy.json'), 'utf8'));
const groups = ['rooms', 'intents', 'homes'];
const RX = Object.fromEntries(groups.map((g) => [g, Object.entries(TAX[g]).map(([k, v]) => [k, new RegExp(v, 'gi')])]));
const ids = Object.keys(SITES).filter((id) => fs.existsSync(dir(id, 'pages.jsonl')));

const clean = (s = '') => String(s).replace(/\s+/g, ' ').trim();
const unescape = (s = '') => String(s).replace(/\\([\\.\-*_#\[\]()!+`>|~])/g, '$1');
const cleanQ = (q) => clean(unescape(q)).replace(/^(q\s*)?\d+[.):]\s*/i, '');
const words = (s) => (s.match(/[\p{L}\p{N}][\p{L}\p{N}'’-]*/gu) ?? []).length;
const plainHeading = (s) => clean(unescape(s).replace(/!\[[^\]]*\]\([^)]*\)/g, '').replace(/\[([^\]]*)\]\([^)]*\)/g, '$1').replace(/[*_`#]+/g, ''));
const count = (re, s) => { re.lastIndex = 0; return (s.match(re) ?? []).length; };

// Cities: every /cities/interior-designers-<slug> on either site, plus aliases
const cityPages = {};
for (const id of ids) for (const p of readJsonl(dir(id, 'pages.jsonl'))) {
  const m = new URL(p.url).pathname.match(/^\/cities\/interior-designers-([a-z-]+?)\/?(?:$|\/)/i);
  if (m) { const slug = m[1].toLowerCase(); (cityPages[slug] ??= {})[id] = ((cityPages[slug] ??= {})[id] ?? 0) + 1; }
}
const cityNames = Object.fromEntries(Object.keys(cityPages).map((slug) => [slug, TAX.cityAliases[slug] ?? [slug.replace(/-/g, ' ')]]));
const cityRx = Object.entries(cityNames).map(([slug, names]) => [slug, new RegExp('\\b(' + names.map((n) => n.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|') + ')\\b', 'i')]);
// Localities too, for folding questions that differ only by place
const places = new Set(Object.values(cityNames).flat());
for (const id of ids) for (const p of readJsonl(dir(id, 'pages.jsonl'))) {
  const m = new URL(p.url).pathname.match(/^\/cities\/interior-designers-[a-z-]+\/([a-z0-9-]+)\/?$/i);
  if (m) places.add(m[1].replace(/-/g, ' ').toLowerCase());
}
const placeRe = new RegExp('\\b(' + [...places].filter((n) => n.length > 3).sort((a, b) => b.length - a.length).map((n) => n.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|') + ')\\b', 'gi');
const brandRe = /\b(home ?lane|design ?cafe)('s)?\b/gi;
const fold = (q) => q.replace(placeRe, '{place}').replace(brandRe, (m, b, poss) => '{brand}' + (poss ?? ''));
const foldKey = (q) => fold(q).toLowerCase().replace(/[^\p{L}\p{N}{}]+/gu, ' ').trim();

function tagsOf(heading, text) {
  const out = {};
  for (const g of groups) out[g] = RX[g].filter(([, re]) => count(re, heading) > 0 || count(re, text) >= (g === 'homes' ? 1 : 2)).map(([k]) => k);
  out.cities = cityRx.filter(([, re]) => re.test(heading) || re.test(text)).map(([k]) => k);
  return out;
}

// Cut a page's Markdown into sections at H2, then H3, then paragraphs, keeping each under about 700 words
function chunksOf(body) {
  const tidy = (s) => unescape(s)
    // homelane.com's "AI Summary" widget at the top of every article
    .replace(/^#{3,6}\s*(AI Summary|Key Insights:?)\s*$/gim, '')
    .replace(/^\s*\d+ key insights? · \d+ expert tips?\s*$/gim, '')
    .replace(/^\s*(\* \* \*|What You'll Read Here:)\s*$/gim, '')
    .replace(/^\s*!\[[^\]]*\]\([^)]*\)\s*$/gm, '')
    .replace(/!\[[^\]]*\]\([^)]*\)/g, '')
    .replace(/\[([^\]]*)\]\((?:[^()]|\([^)]*\))*\)/g, '$1')
    .replace(/^\s*[-*]\s*$/gm, '')
    .replace(/\n{3,}/g, '\n\n').trim();
  const out = [];
  let cur = { heading: '', lines: [] };
  const push = () => { const t = tidy(cur.lines.join('\n')); if (words(t) >= 25) out.push({ heading: cur.heading, text: t }); };
  for (const l of body.split('\n')) {
    const m = l.match(/^(#{1,2})\s+(.*)$/);
    if (m) { push(); cur = { heading: plainHeading(m[2]), lines: [] }; continue; }
    cur.lines.push(l);
  }
  push();
  const split = [];
  for (const c of out) {
    if (words(c.text) <= 700) { split.push(c); continue; }
    const parts = c.text.split(/\n(?=#{3,4}\s)/);
    const bits = parts.length > 1 ? parts.map((p) => { const h = p.match(/^#{3,4}\s+(.*)/); return { heading: c.heading + (h ? ' › ' + plainHeading(h[1]) : ''), text: p.trim() }; }) : [c];
    for (const b of bits) {
      if (words(b.text) <= 900) { split.push(b); continue; }
      let acc = [], n = 0, k = 1;
      for (const para of b.text.split(/\n\n/)) {
        acc.push(para); n += words(para);
        if (n >= 500) { split.push({ heading: b.heading + ` (part ${k++})`, text: acc.join('\n\n') }); acc = []; n = 0; }
      }
      if (acc.length) split.push({ heading: b.heading + (k > 1 ? ` (part ${k})` : ''), text: acc.join('\n\n') });
    }
  }
  return split.filter((c) => words(c.text) >= 25);
}

const file = dir('content.db');
fs.mkdirSync(path.dirname(file), { recursive: true });
fs.rmSync(file, { force: true });
const db = new DatabaseSync(file);
db.exec(`
PRAGMA journal_mode = OFF; PRAGMA synchronous = OFF;
CREATE TABLE pages (site TEXT, url TEXT PRIMARY KEY, type TEXT, template TEXT, status TEXT, reason TEXT, title TEXT, description TEXT, h1 TEXT,
  words INT, unique_words INT, headings INT, faqs INT, faq_schema INT, faq_schema_hidden INT, schema TEXT, breadcrumb TEXT,
  published TEXT, modified TEXT, author TEXT, depth INT, inlinks INT, inlinks_content INT, links_content INT, links_external INT,
  images INT, images_no_alt INT, in_sitemap INT, lastmod TEXT, canonical TEXT, canonical_issue TEXT, robots TEXT, bytes INT, ms INT,
  city TEXT, rooms TEXT, intents TEXT, homes TEXT, md TEXT);
CREATE TABLE chunks (id INTEGER PRIMARY KEY, site TEXT, url TEXT, type TEXT, status TEXT, page_title TEXT, city TEXT, heading TEXT, position INT, text TEXT, words INT,
  rooms TEXT, intents TEXT, homes TEXT, cities TEXT);
CREATE VIRTUAL TABLE chunks_fts USING fts5(heading, text, content='chunks', content_rowid='id', tokenize='porter unicode61');
CREATE TABLE faqs (id INTEGER PRIMARY KEY, site TEXT, url TEXT, type TEXT, status TEXT, city TEXT, q TEXT, a TEXT, source TEXT, visible INT, banner INT, q_folded TEXT, q_key TEXT);
CREATE VIRTUAL TABLE faqs_fts USING fts5(q, a, content='faqs', content_rowid='id', tokenize='porter unicode61');
CREATE TABLE claims (site TEXT, url TEXT, type TEXT, status TEXT, fact TEXT, value TEXT, text TEXT);
CREATE TABLE studios (site TEXT, name TEXT, type TEXT, address TEXT, telephone TEXT, hours TEXT, geo TEXT, pages INT, example TEXT, city TEXT);
CREATE TABLE sitemap (site TEXT, sitemap TEXT, loc TEXT, lastmod TEXT, images INT, videos INT, led_to TEXT, problem TEXT);
CREATE TABLE links (site TEXT, from_url TEXT, to_url TEXT, text TEXT);
CREATE TABLE external_links (site TEXT, from_url TEXT, host TEXT, to_url TEXT, text TEXT);
CREATE TABLE images (site TEXT, page TEXT, src TEXT, alt TEXT);
CREATE TABLE cities (slug TEXT PRIMARY KEY, name TEXT, homelane_pages INT, designcafe_pages INT);
`);

const csv = (f) => {
  const t = fs.readFileSync(f, 'utf8'), rows = [];
  let row = [], cell = '', q = false;
  for (let i = 0; i < t.length; i++) {
    const c = t[i];
    if (q) { if (c === '"' && t[i + 1] === '"') { cell += '"'; i++; } else if (c === '"') q = false; else cell += c; }
    else if (c === '"') q = true;
    else if (c === ',') { row.push(cell); cell = ''; }
    else if (c === '\n') { row.push(cell); rows.push(row); row = []; cell = ''; }
    else cell += c;
  }
  const [head, ...rest] = rows;
  return rest.filter((r) => r.length === head.length).map((r) => Object.fromEntries(head.map((h, i) => [h, r[i]])));
};
const tagStr = (a) => (a.length ? ' ' + a.join(' ') + ' ' : '');
const cityOfUrl = (u) => (new URL(u).pathname.match(/interior-designers-([a-z-]+?)(?:\/|$)/i)?.[1] ?? new URL(u).pathname.match(/^\/interior-design\/[^/]+\/(?:city\/)?([a-z-]+)\/?$/i)?.[1] ?? '').toLowerCase();

db.exec('BEGIN');
const insPage = db.prepare(`INSERT INTO pages VALUES (${Array(39).fill('?').join(',')})`);
const insChunk = db.prepare('INSERT INTO chunks (site,url,type,status,page_title,city,heading,position,text,words,rooms,intents,homes,cities) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?)');
const insFaq = db.prepare('INSERT INTO faqs (site,url,type,status,city,q,a,source,visible,banner,q_folded,q_key) VALUES (?,?,?,?,?,?,?,?,?,?,?,?)');
let nChunks = 0;
for (const id of ids) {
  const pages = readJsonl(dir(id, 'pages.jsonl'));
  const byUrl = new Map(pages.map((p) => [p.url, p]));
  for (const p of pages) {
    const city = cityPages[cityOfUrl(p.url)] ? cityOfUrl(p.url) : '';
    const headText = [p.url.replace(/[-/]/g, ' '), p.title, p.h1s?.[0]].join(' ');
    const t = tagsOf(headText, '');
    insPage.run(id, p.url, p.type, p.template ?? null, p.status, p.reason ?? null, p.title, p.description ?? null, p.h1s?.[0] ?? null,
      p.words, p.uniqueWords, p.headings?.length ?? 0, p.faqs, p.faqSchema, p.faqSchemaHidden, (p.schema ?? []).join(' '), (p.breadcrumb ?? []).join(' › '),
      p.published ?? null, p.modified ?? null, p.author ?? null, p.depth ?? null, p.inlinks ?? 0, p.inlinksContent ?? 0, p.linksContent ?? 0, p.linksExternal ?? 0,
      p.images ?? 0, p.imagesNoAlt ?? 0, p.inSitemap ? 1 : 0, p.lastmod ?? null, p.canonicalUrl ?? null, p.canonicalIssue ?? null, p.robots ?? null, p.bytes ?? null, p.ms ?? null,
      city, tagStr(t.rooms), tagStr(t.intents), tagStr(t.homes), p.md);
    const mdFile = dir(id, p.md);
    if (!fs.existsSync(mdFile)) continue;
    const body = fs.readFileSync(mdFile, 'utf8').replace(/^---\n[\s\S]*?\n---\n/, '');
    chunksOf(body).forEach((c, i) => {
      const heading = c.heading || p.h1s?.[0] || p.title;
      const tg = tagsOf(heading, c.text);
      if (city && !tg.cities.includes(city)) tg.cities.push(city);
      insChunk.run(id, p.url, p.type, p.status, p.title, city, heading, i, c.text, words(c.text), tagStr(tg.rooms), tagStr(tg.intents), tagStr(tg.homes), tagStr(tg.cities));
      nChunks++;
    });
  }
  for (const f of readJsonl(dir(id, 'faqs.jsonl'))) {
    const p = byUrl.get(f.url);
    const q = cleanQ(f.q);
    insFaq.run(id, f.url, f.type ?? p?.type ?? null, p?.status ?? null, cityPages[cityOfUrl(f.url)] ? cityOfUrl(f.url) : '', q, unescape(f.a ?? ''), f.source, f.visible === false ? 0 : 1, f.template ? 1 : 0, fold(q), foldKey(q));
  }
  const insClaim = db.prepare('INSERT INTO claims VALUES (?,?,?,?,?,?,?)');
  for (const c of readJsonl(dir(id, 'claims.jsonl'))) insClaim.run(id, c.url, c.type, c.status, c.fact, String(c.value), c.text);
  const insStudio = db.prepare('INSERT INTO studios VALUES (?,?,?,?,?,?,?,?,?,?)');
  for (const s of csv(dir(id, 'studios.csv'))) {
    const fromPage = cityOfUrl(s.example);
    const c = cityPages[fromPage] ? fromPage : cityRx.find(([, re]) => re.test(s.address) || re.test(s.name))?.[0] ?? '';
    insStudio.run(id, s.name, s.type, s.address, s.telephone, s.hours, s.geo, Number(s.pages), s.example, c);
  }
  const insSm = db.prepare('INSERT INTO sitemap VALUES (?,?,?,?,?,?,?,?)');
  for (const s of csv(dir(id, 'sitemap-audit.csv'))) insSm.run(id, s.sitemap, s.loc, s.lastmod, Number(s.images || 0), Number(s.videos || 0), s.led_to, s.problem);
  const insLink = db.prepare('INSERT INTO links VALUES (?,?,?,?)');
  for (const l of csv(dir(id, 'links.csv'))) insLink.run(id, l.from, l.to, l.text);
  const insExt = db.prepare('INSERT INTO external_links VALUES (?,?,?,?,?)');
  for (const l of csv(dir(id, 'external-links.csv'))) insExt.run(id, l.from, l.host, l.to, l.text);
  const insImg = db.prepare('INSERT INTO images VALUES (?,?,?,?)');
  for (const l of csv(dir(id, 'images.csv'))) insImg.run(id, l.page, l.src, l.alt);
}
const insCity = db.prepare('INSERT INTO cities VALUES (?,?,?,?)');
for (const [slug, c] of Object.entries(cityPages)) insCity.run(slug, cityNames[slug][0].replace(/\b\w/g, (m) => m.toUpperCase()), c.homelane ?? 0, c.designcafe ?? 0);
db.exec('COMMIT');
db.exec(`INSERT INTO chunks_fts(chunks_fts) VALUES('rebuild'); INSERT INTO faqs_fts(faqs_fts) VALUES('rebuild');
CREATE INDEX i_chunks_url ON chunks(url); CREATE INDEX i_faqs_key ON faqs(q_key); CREATE INDEX i_claims ON claims(fact, site);
CREATE INDEX i_links_to ON links(to_url); CREATE INDEX i_pages_type ON pages(site, type);`);
const n = (t) => db.prepare(`SELECT count(*) n FROM ${t}`).get().n;
console.log(`content.db: ${n('pages')} pages, ${nChunks} chunks, ${n('faqs')} questions, ${n('claims')} claims, ${n('studios')} studios, ${n('links')} links, ${n('cities')} cities; ${(fs.statSync(file).size / 1e6).toFixed(0)} MB`);
