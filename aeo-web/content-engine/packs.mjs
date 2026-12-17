// Context packs: one Markdown file per topic or city we would write pages for, built from data/content.db.
// Each holds the questions people ask (with each brand's answer), the numbers the sites state, how pages on
// the topic are organised, the passages worth reusing and the source pages. Paste a pack, with a brief, into
// Claude to draft a page, or read it before writing one.
//
//   node packs.mjs          writes packs/ (topics from packs.json, cities with enough pages, regions)
import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { ROOT, dir } from './lib.mjs';

const P = JSON.parse(fs.readFileSync(path.join(ROOT, 'packs.json'), 'utf8'));
const TAX = JSON.parse(fs.readFileSync(path.join(ROOT, 'taxonomy.json'), 'utf8'));
const db = new DatabaseSync(dir('content.db'), { readOnly: true });
const all = (sql, ...a) => db.prepare(sql).all(...a);
const OUT = path.join(ROOT, 'packs');
fs.rmSync(OUT, { recursive: true, force: true });
fs.mkdirSync(OUT, { recursive: true });

const SITE = { homelane: 'HomeLane', designcafe: 'DesignCafe' };
const SITES = Object.keys(SITE);
const summary = Object.fromEntries(SITES.map((id) => [id, JSON.parse(fs.readFileSync(dir(id, 'summary.json'), 'utf8'))]));
const crawled = new Date(summary.homelane.crawl.finishedAt).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
const built = new Date().toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });

const clean = (s = '') => String(s).replace(/\s+/g, ' ').trim();
const num = (n) => Number(n).toLocaleString('en-IN');
const cities = all('SELECT slug, name, homelane_pages h, designcafe_pages d FROM cities');
const namesOf = (slug) => TAX.cityAliases[slug] ?? [slug.replace(/-/g, ' ')];
const allNames = cities.flatMap((c) => namesOf(c.slug)).sort((a, b) => b.length - a.length);
const placeRe = new RegExp('\\b(' + allNames.map((n) => n.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|') + ')\\b', 'gi');
const fold = (s) => s.replace(placeRe, '{place}').replace(/\b(home ?lane|design ?cafe)('s)?\b/gi, (m, b, poss) => '{brand}' + (poss ?? ''));
const key = (s) => fold(s).toLowerCase().replace(/^\s*(\d+[.):]|#\d+)\s*/, '').replace(/[^\p{L}\p{N}{}]+/gu, ' ').trim();

// The first n words of a section, keeping its lines (lists stay lists)
function excerpt(text, n) {
  const out = [];
  let used = 0;
  for (const line0 of text.split('\n')) {
    const line = line0.replace(/^#{1,6}\s+(.*)$/, '**$1**');
    const w = line.split(/\s+/).filter(Boolean);
    if (used + w.length <= n) { out.push(line); used += w.length; continue; }
    if (n - used > 12) out.push(w.slice(0, n - used).join(' ') + ' …');
    else if (out.length) out[out.length - 1] += ' …';
    used = n;
    break;
  }
  return out.join('\n').replace(/\n{3,}/g, '\n\n').trim();
}
// The price stated next to a home size: "a 2 BHK costs 6 - 8 lakh, and a 3 BHK…" gives "6 - 8 lakh"
const PRICE = /(?:₹|\brs\.?|\binr)?\s*\d[\d,.]*\s*(?:lakhs?|lacs?|l|k)?\s*(?:-|–|to)\s*(?:₹|rs\.?|inr)?\s*\d[\d,.]*\s*(?:lakhs?|lacs?|l|k|cr(?:ores?)?)\b|(?:₹|\brs\.?|\binr)\s*\d[\d,.]*\s*(?:lakhs?|lacs?|l|k|cr(?:ores?)?)?\b|\b\d[\d.]*\s*(?:lakhs?|lacs?)\b/gi;
function priceNear(text, re) {
  const m = re.exec(text);
  re.lastIndex = 0;
  if (!m) return null;
  let tail = text.slice(m.index + m[0].length, m.index + m[0].length + 110);
  const next = tail.search(/\b\d\s*-?\s*bhk\b|\bvillas?\b/i);
  if (next > 0) tail = tail.slice(0, next);
  const after = tail.match(PRICE);
  if (after) return clean(after[0]);
  const before = text.slice(Math.max(0, m.index - 60), m.index).match(PRICE);
  return before ? clean(before.at(-1)) : null;
}
const quote = (text) => text.split('\n').map((l) => '> ' + l).join('\n');

// Ranked sections for a search, one per page, both brands taking turns, no repeated template text
function passages(match, { limit = 20, prefer, where = '' } = {}) {
  const rows = all(`SELECT c.site, c.url, c.type, c.page_title, c.heading, c.text, c.words, bm25(chunks_fts, 4.0, 1.0) score
    FROM chunks_fts JOIN chunks c ON c.id = chunks_fts.rowid
    WHERE chunks_fts MATCH ? AND c.status = 'in scope' AND c.words >= 40 ${where} ORDER BY score LIMIT 1500`, match);
  for (const r of rows) if (prefer && prefer.test(r.heading)) r.score *= 1.6;
  rows.sort((a, b) => a.score - b.score);
  const seenText = new Set(), seenPage = new Set(), per = { homelane: [], designcafe: [] };
  for (const r of rows) {
    const t = key(r.text.slice(0, 240));
    if (seenText.has(t) || seenPage.has(r.url)) continue;
    seenText.add(t); seenPage.add(r.url);
    per[r.site].push(r);
  }
  const out = [];
  for (let i = 0; out.length < limit && (per.homelane[i] || per.designcafe[i]); i++) for (const s of SITES) if (per[s][i] && out.length < limit) out.push(per[s][i]);
  return { rows, out };
}

// Questions, grouped when they differ only by place or brand; each brand's best answer
function questions(rows, { limit = 40 } = {}) {
  const g = new Map();
  rows.forEach((r, i) => {
    const x = g.get(r.q_key) ?? { q: r.q_folded, rank: i, sites: {} };
    const s = (x.sites[r.site] ??= { pages: new Set(), answers: [] });
    s.pages.add(r.url);
    s.answers.push(r);
    g.set(r.q_key, x);
  });
  const list = [...g.values()].map((x) => ({ ...x, total: Object.values(x.sites).reduce((n, s) => n + s.pages.size, 0) }));
  const byFreq = [...list].sort((a, b) => b.total - a.total || a.rank - b.rank).slice(0, Math.ceil(limit * 0.4));
  const byRank = [...list].sort((a, b) => a.rank - b.rank).filter((x) => !byFreq.includes(x)).slice(0, limit - byFreq.length);
  return [...byFreq, ...byRank].map((x) => ({
    q: x.q, total: x.total,
    sites: Object.fromEntries(Object.entries(x.sites).map(([s, v]) => {
      const pick = v.answers.find((a) => a.visible && a.words >= 15 && a.words <= 160) ?? v.answers.find((a) => a.words >= 8) ?? v.answers[0];
      return [s, { pages: v.pages.size, answer: excerpt(clean(pick.a), 90), url: pick.url, hidden: !pick.visible }];
    })),
  }));
}
const faqRows = (match, extraWhere = '', ...params) => all(`SELECT f.site, f.url, f.q, f.a, f.q_key, f.q_folded, f.visible,
    (length(f.a) - length(replace(f.a, ' ', '')) + 1) AS words FROM faqs_fts JOIN faqs f ON f.id = faqs_fts.rowid
  WHERE faqs_fts MATCH ? AND f.banner = 0 AND f.status = 'in scope' ${extraWhere} ORDER BY bm25(faqs_fts, 3.0, 0.5) LIMIT 4000`, match, ...params);

// Stated numbers, grouped by value, per brand
function numbers(rows, { limit = 8 } = {}) {
  const out = {};
  for (const r of rows) {
    const f = (out[r.fact] ??= {});
    const s = (f[r.site] ??= new Map());
    const k = r.value.toLowerCase().replace(/\s+/g, ' ');
    const v = s.get(k) ?? { value: r.value, pages: new Set(), example: r.text, url: r.url };
    v.pages.add(r.url);
    s.set(k, v);
  }
  return Object.fromEntries(Object.entries(out).map(([fact, bySite]) => [fact, Object.fromEntries(Object.entries(bySite).map(([s, m]) => [s, { distinct: m.size, top: [...m.values()].sort((a, b) => b.pages.size - a.pages.size).slice(0, limit) }]))]));
}

// Headings pages use for this topic, counted by distinct pages per brand
function outline(rows, re, limit = 20) {
  const g = new Map();
  for (const r of rows) {
    const h = r.heading.split(' › ')[0].replace(/\s*\(part \d+\)$/, '');
    if (re && !re.test(h)) continue;
    const k = key(h);
    if (!k || k.split(' ').length > 14) continue;
    const x = g.get(k) ?? { h: fold(h).replace(/^\s*(\d+[.):]|#\d+)\s*/, ''), pages: { homelane: new Set(), designcafe: new Set() } };
    x.pages[r.site].add(r.url);
    g.set(k, x);
  }
  return [...g.values()].map((x) => ({ h: x.h, hl: x.pages.homelane.size, dc: x.pages.designcafe.size })).filter((x) => x.hl + x.dc >= 2).sort((a, b) => b.hl + b.dc - (a.hl + a.dc)).slice(0, limit);
}

function pagesOf(rows, limit = 25) {
  const g = new Map();
  for (const r of rows) {
    const x = g.get(r.url) ?? { site: r.site, url: r.url, type: r.type, title: r.page_title, n: 0 };
    x.n++;
    g.set(r.url, x);
  }
  const list = [...g.values()].sort((a, b) => b.n - a.n);
  return { total: { homelane: list.filter((x) => x.site === 'homelane').length, designcafe: list.filter((x) => x.site === 'designcafe').length }, top: Object.fromEntries(SITES.map((s) => [s, list.filter((x) => x.site === s).slice(0, limit)])) };
}

// ---- Markdown pieces
const factName = { price: 'Prices', 'delivery days': 'Delivery (days)', 'warranty years': 'Warranty (years)', studios: 'Studios', cities: 'Cities', 'homes delivered': 'Homes delivered', designers: 'Designers' };
const header = (title, use, extra = '') => `# ${title}\n\n_Context pack · built ${built} from the ${crawled} crawl of homelane.com and designcafe.com · for: ${use}_\n\n> **How to use:** read it before writing, or paste it into Claude with a brief ("write the 2BHK cost page for Mumbai, answer first"). Answers are the brands' own words: rewrite, don't copy.\n> **Numbers are as the sites state them,** often in several versions. They are not approved facts: check each against the facts layer (\`web/src/content/data/facts.json\`) before a page uses it.${extra ? '\n> ' + extra : ''}\n`;
const mdQuestions = (qs) => qs.length ? `\n## Questions people ask (${qs.length})\n\nGrouped when only the place or brand differs. The count is how many pages ask it.\n\n` + qs.map((x, i) => `### ${i + 1}. ${x.q}\n` + SITES.filter((s) => x.sites[s]).map((s) => `**${SITE[s]}** (${x.sites[s].pages} page${x.sites[s].pages > 1 ? 's' : ''}${x.sites[s].hidden ? ', in schema only' : ''}): ${x.sites[s].answer.replace(/\n+/g, ' ')}  \n<${x.sites[s].url}>`).join('\n\n')).join('\n\n') + '\n' : '';
const mdNumbers = (nums) => {
  const facts = Object.entries(nums);
  if (!facts.length) return '';
  return `\n## What the sites state\n\nThe most repeated version first. More than one version means the site contradicts itself.\n\n` + facts.map(([fact, bySite]) => `### ${factName[fact] ?? fact}\n\n` + SITES.filter((s) => bySite[s]).map((s) => `**${SITE[s]}**, ${bySite[s].distinct} version${bySite[s].distinct > 1 ? 's' : ''}:\n\n| Stated | Pages | Example |\n|---|---|---|\n` + bySite[s].top.map((v) => `| ${v.value} | ${v.pages.size} | "${clean(v.example).slice(0, 170).replace(/\|/g, '/')}" <${v.url}> |`).join('\n')).join('\n\n')).join('\n\n') + '\n';
};
const mdOutline = (o) => o.length ? `\n## How pages on this topic are organised\n\nSection headings used across pages, by how many pages use them.\n\n| Heading | HomeLane | DesignCafe |\n|---|---|---|\n` + o.map((x) => `| ${x.h.replace(/\|/g, '/')} | ${x.hl || ''} | ${x.dc || ''} |`).join('\n') + '\n' : '';
const mdPassages = (ps, title = 'Passages worth reusing') => ps.length ? `\n## ${title} (${ps.length})\n\nThe best-matching section from each page, the two brands in turn.\n\n` + ps.map((p, i) => `### ${i + 1}. ${p.heading}\n_${SITE[p.site]} · ${p.type} · ${p.page_title}_\n\n${quote(excerpt(p.text, 150))}\n\n<${p.url}>`).join('\n\n') + '\n' : '';
const mdPages = (pg) => `\n## Pages on this topic\n\n${num(pg.total.homelane)} HomeLane and ${num(pg.total.designcafe)} DesignCafe pages have at least one matching section. The most relevant:\n\n` + SITES.map((s) => `**${SITE[s]}**\n\n` + (pg.top[s].map((x) => `- ${x.title} · ${x.type} · ${x.n} section${x.n > 1 ? 's' : ''} · <${x.url}>`).join('\n') || '- none')).join('\n\n') + '\n';

const index = [];
function write(slug, kind, title, use, md, counts) {
  fs.writeFileSync(path.join(OUT, slug + '.md'), md);
  index.push({ slug, kind, title, use, ...counts, kb: Math.round(Buffer.byteLength(md) / 1024) });
}

// ---- Topic packs
for (const t of P.topics) {
  const re = t.re ? new RegExp(t.re, 'i') : null;
  const { rows, out } = passages(t.query, { limit: 20, prefer: re });
  const qs = questions(faqRows(`q : (${t.query})`), { limit: 40 });
  const claimRows = t.claims ? all(`SELECT site, url, fact, value, text FROM claims WHERE status = 'in scope' AND fact IN (${t.claims.map(() => '?').join(',')})`, ...t.claims).filter((c) => !re || re.test(c.text)) : [];
  const nums = numbers(claimRows.map((c) => (c.fact === 'price' && re && /bhk|villa/i.test(t.re) ? { ...c, value: priceNear(c.text, new RegExp(t.re, 'i')) ?? c.value } : c)));
  const pg = pagesOf(rows);
  const md = header(t.title, t.use, t.note) + `\n**In this pack:** ${qs.length} questions · ${Object.values(nums).reduce((n, f) => n + Object.values(f).reduce((m, s) => m + s.distinct, 0), 0)} stated numbers · ${out.length} passages · ${num(pg.total.homelane)} HomeLane and ${num(pg.total.designcafe)} DesignCafe pages\n`
    + mdQuestions(qs) + mdNumbers(nums) + mdOutline(outline(rows, re)) + mdPassages(out) + mdPages(pg);
  write(t.slug, 'topic', t.title, t.use, md, { questions: qs.length, passages: out.length, pages: pg.total.homelane + pg.total.designcafe });
}

// ---- City and region packs
const regionOf = Object.fromEntries(Object.entries(P.regions).flatMap(([r, x]) => x.cities.map((c) => [c, r])));
const groupsList = [
  ...Object.entries(P.regions).map(([slug, x]) => ({ slug, title: x.title, cities: x.cities })),
  ...cities.filter((c) => !regionOf[c.slug] && c.h + c.d >= P.cityMinPages).map((c) => ({ slug: c.slug, title: c.name, cities: [c.slug] })),
];
// A real studio entry has a street address; locality and gallery pages often declare a studio's details, or just a city name, as their own business
const isStudio = (s) => /\d/.test(s.address) && !/^interior designers in /i.test(s.name) && !/^homelane$/i.test(s.name.trim());
const hoursText = (h) => {
  if (!h) return '';
  try {
    return h.split(' | ').map((one) => [].concat(JSON.parse(one)).map((x) => {
      const d = [].concat(x.dayOfWeek ?? []).map((s) => String(s).replace(/^https?:\/\/schema.org\//, '').slice(0, 3));
      const days = d.length === 7 ? 'daily' : d.join(' ');
      return `${days} ${x.opens ?? ''} to ${x.closes ?? ''}`.trim();
    }).join(', ')).join(' / ');
  } catch { return h; }
};
for (const g of groupsList) {
  const names = g.cities.flatMap(namesOf);
  const nameRe = new RegExp('\\b(' + names.join('|') + ')\\b', 'i');
  const ftsNames = '(' + names.map((n) => `"${n}"`).join(' OR ') + ')';
  const inList = g.cities.map(() => '?').join(',');
  const cityPages = all(`SELECT site, url, type, title, words FROM pages WHERE status = 'in scope' AND city IN (${inList}) ORDER BY site, type, url`, ...g.cities);
  const articles = all(`SELECT site, url, type, title FROM pages WHERE status = 'in scope' AND type IN ('article','guide') AND (${names.map(() => 'title LIKE ?').join(' OR ')}) ORDER BY site, title`, ...names.map((n) => `%${n}%`));
  if (!cityPages.length && !articles.length) continue;
  const studioAll = all(`SELECT site, name, type, address, telephone, hours, pages FROM studios WHERE city IN (${inList}) AND type NOT LIKE 'Organization%' ORDER BY site, name`, ...g.cities);
  const studios = studioAll.filter(isStudio);
  const borrowed = studioAll.length - studios.length;
  const cityFaq = all(`SELECT f.site, f.url, f.q, f.a, f.q_key, f.q_folded, f.visible, (length(f.a) - length(replace(f.a, ' ', '')) + 1) AS words
    FROM faqs f WHERE f.banner = 0 AND f.status = 'in scope' AND f.city IN (${inList}) ORDER BY f.id`, ...g.cities);
  const qs = questions([...cityFaq, ...faqRows(`q : ${ftsNames}`)], { limit: 40 });
  const priceRows = all(`SELECT c.site, c.url, c.fact, c.value, c.text FROM claims c JOIN pages p ON p.url = c.url WHERE c.status = 'in scope' AND c.fact = 'price' AND (p.city IN (${inList}) OR ${names.map(() => 'c.text LIKE ?').join(' OR ')})`, ...g.cities, ...names.map((n) => `%${n}%`));
  const byBhk = {};
  for (const r of priceRows) for (const b of new Set([...r.text.matchAll(/\b([1-5])\s*-?\s*bhk\b/gi)].map((m) => m[1]))) {
    const v = priceNear(r.text, new RegExp(`\\b${b}\\s*-?\\s*bhk\\b`, 'i'));
    if (v) (byBhk[b + 'BHK'] ??= []).push({ ...r, fact: b + 'BHK', value: v });
  }
  const nums = numbers(Object.values(byBhk).flat(), { limit: 6 });
  const local = passages(`${ftsNames} AND (society OR societies OR monsoon OR humidity OR humid OR compact OR builder OR possession OR lift OR redevelopment OR "small homes" OR "space saving" OR rain OR coastal)`, { limit: 14 });
  const money = passages(`${ftsNames} AND (cost OR costs OR price OR budget OR lakh OR lakhs OR timeline OR days OR weeks)`, { limit: 10 });
  const localities = {};
  for (const p of cityPages.filter((p) => p.type === 'locality')) (localities[p.site] ??= []).push(new URL(p.url).pathname.split('/').filter(Boolean).pop().replace(/-/g, ' '));
  const studioMd = studios.length ? `\n## Studios (${studios.length} entries in the sites' schema)\n\nAs each site's structured data gives them. The same studio listed twice with different details is a conflict to settle.${borrowed ? ` Not listed: ${borrowed} locality or gallery pages that declare a studio's details as their own business.` : ''}\n\n| Brand | Studio | Address | Hours | Phone |\n|---|---|---|---|---|\n` + studios.map((s) => `| ${SITE[s.site]} | ${s.name.replace(/\|/g, '/')} | ${s.address.replace(/\|/g, '/')} | ${hoursText(s.hours)} | ${s.telephone.replace(/ \| /g, ', ')} |`).join('\n') + '\n' : '';
  const pagesMd = `\n## Pages about ${g.title}\n\n` + SITES.map((s) => {
    const mine = cityPages.filter((p) => p.site === s);
    const byType = mine.reduce((m, p) => ((m[p.type] = (m[p.type] ?? 0) + 1), m), {});
    const main = mine.filter((p) => p.type !== 'locality').slice(0, 15);
    return `**${SITE[s]}:** ${mine.length} pages (${Object.entries(byType).map(([k, v]) => `${v} ${k}`).join(', ') || 'none'})` + (localities[s] ? `\n\nLocalities: ${localities[s].sort().join(', ')}.` : '') + (main.length ? '\n\n' + main.map((p) => `- ${p.title} · ${p.type} · <${p.url}>`).join('\n') : '');
  }).join('\n\n') + (articles.length ? `\n\n**Articles and guides naming ${g.title}** (${articles.length}):\n\n` + articles.slice(0, 30).map((a) => `- ${SITE[a.site]}: ${a.title} · <${a.url}>`).join('\n') : '') + '\n';
  const md = header(g.title, `pages and answers for ${g.title}`) + `\n**In this pack:** ${studios.length} studio entries · ${qs.length} questions · ${Object.keys(byBhk).length} home sizes with stated prices · ${local.out.length + money.out.length} passages · ${cityPages.length} city and locality pages\n`
    + studioMd + mdNumbers(nums).replace('## What the sites state', '## Prices stated, by home size') + mdQuestions(qs)
    + mdPassages(local.out, `Living here: societies, small homes, weather`) + mdPassages(money.out, `Costs and timelines here`) + pagesMd;
  write('city-' + g.slug, 'city', g.title, `pages and answers for ${g.title}`, md, { questions: qs.length, passages: local.out.length + money.out.length, pages: cityPages.length });
}

// ---- Cross-cutting files
// Brand facts: every count each site states, with how many pages state each version
{
  const md = header('Brand facts as stated', 'the facts layer: what to settle before any page states it') + '\n' + SITES.map((s) => {
    const f = summary[s].facts;
    const studioRows = all(`SELECT telephone, hours FROM studios WHERE site = ? AND type NOT LIKE 'Organization%'`, s);
    const phones = {}, hours = {};
    for (const r of studioRows) { for (const t of r.telephone.split(' | ').filter(Boolean)) phones[t] = (phones[t] ?? 0) + 1; const h = hoursText(r.hours); if (h) hours[h] = (hours[h] ?? 0) + 1; }
    return `\n## ${SITE[s]}\n\n` + Object.entries(f).map(([k, vals]) => `### ${factName[k] ?? k}${vals.length > 1 ? ` (${vals.length} versions)` : ''}\n\n| Stated | Pages | Example |\n|---|---|---|\n` + vals.map((v) => `| ${num(v.value)} | ${v.pages} | "${clean(v.example).slice(0, 150).replace(/\|/g, '/')}" <${v.url}> |`).join('\n')).join('\n\n')
      + `\n\n### Studio phone numbers in schema\n\n` + Object.entries(phones).sort((a, b) => b[1] - a[1]).map(([k, v]) => `- ${k}: ${v} studio entries`).join('\n')
      + `\n\n### Studio hours in schema\n\n` + Object.entries(hours).sort((a, b) => b[1] - a[1]).map(([k, v]) => `- ${k}: ${v} studio entries`).join('\n')
      + `\n\n### Prices by home size (most repeated versions)\n\n` + Object.entries(summary[s].prices).map(([b, x]) => `**${b}**, ${x.distinct} ways stated:\n\n` + x.top.slice(0, 5).map((p) => `- ${p.value} (${p.pages} pages): "${clean(p.example).slice(0, 150)}" <${p.url}>`).join('\n')).join('\n\n');
  }).join('\n') + '\n';
  write('_brand-facts', 'facts', 'Brand facts as stated', 'the facts layer', md, {});
}
// Every studio, by city
{
  const rowsAll = all(`SELECT s.site, s.name, s.address, s.telephone, s.hours, s.city, c.name AS cityname FROM studios s LEFT JOIN cities c ON c.slug = s.city WHERE s.type NOT LIKE 'Organization%' ORDER BY coalesce(c.name, 'zz'), s.site, s.name`);
  const rows = rowsAll.filter(isStudio);
  const by = {};
  for (const r of rows) (by[r.cityname ?? 'City not recognised'] ??= []).push(r);
  const md = header('Studios and experience centres', 'studio pages, visit booking, LocalBusiness schema') + `\n${rows.length} studio entries in the two sites' structured data, by city. Repeats with different details are conflicts. Left out: ${rowsAll.length - rows.length} entries where a locality or gallery page declares a studio's details, or only a city name, as its own business.\n` + Object.entries(by).map(([c, rs]) => `\n## ${c} (${rs.length})\n\n| Brand | Studio | Address | Hours | Phone |\n|---|---|---|---|---|\n` + rs.map((s) => `| ${SITE[s.site]} | ${s.name.replace(/\|/g, '/')} | ${s.address.replace(/\|/g, '/')} | ${hoursText(s.hours)} | ${s.telephone.replace(/ \| /g, ', ')} |`).join('\n')).join('\n') + '\n';
  write('_studios', 'studios', 'Studios and experience centres', 'studio pages', md, {});
}
// The most asked questions across both sites, tagged by topic
{
  const rows = all(`SELECT q_key, q_folded, site, count(DISTINCT url) n FROM faqs WHERE banner = 0 AND status = 'in scope' GROUP BY q_key, site`);
  const g = new Map();
  for (const r of rows) { const x = g.get(r.q_key) ?? { q: r.q_folded, homelane: 0, designcafe: 0 }; x[r.site] = r.n; g.set(r.q_key, x); }
  const tagRx = ['rooms', 'intents', 'homes'].flatMap((grp) => Object.entries(TAX[grp]).map(([k, v]) => [k, new RegExp(v, 'i')]));
  const list = [...g.values()].map((x) => ({ ...x, total: x.homelane + x.designcafe, tags: tagRx.filter(([, re]) => re.test(x.q)).map(([k]) => k) })).sort((a, b) => b.total - a.total);
  const md = header('Question bank', 'planning which questions our pages answer') + `\n${num(list.length)} different questions across both sites (place and brand folded). The 300 asked on the most pages (HomeLane's city templates lead, since each sits on about 215 city and locality pages), then the questions both brands answer. Every one is in \`data/content.db\` (table \`faqs\`).\n\n| # | Question | Topics | HomeLane | DesignCafe |\n|---|---|---|---|---|\n` + list.slice(0, 300).map((x, i) => `| ${i + 1} | ${x.q.replace(/\|/g, '/')} | ${x.tags.join(', ')} | ${x.homelane || ''} | ${x.designcafe || ''} |`).join('\n') + '\n'
    + (() => { const both = list.filter((x) => x.homelane && x.designcafe); return `\n## Asked by both brands (${num(both.length)})\n\nThe same question on both sites: the ground any page has to cover.\n\n| # | Question | Topics | HomeLane | DesignCafe |\n|---|---|---|---|---|\n` + both.slice(0, 150).map((x, i) => `| ${i + 1} | ${x.q.replace(/\|/g, '/')} | ${x.tags.join(', ')} | ${x.homelane} | ${x.designcafe} |`).join('\n') + '\n'; })();
  write('_question-bank', 'questions', 'Question bank', 'planning', md, { questions: list.length });
}

// ---- Index
const row = (x) => `| [${x.title}](${x.slug}.md) | ${x.use} | ${x.questions ?? ''} | ${x.passages ?? ''} | ${x.pages ?? ''} | ${x.kb} KB |`;
const head = '| Pack | For | Questions | Passages | Pages | Size |\n|---|---|---|---|---|---|\n';
fs.writeFileSync(path.join(OUT, 'README.md'), `# Context packs\n\nBuilt ${built} by \`node packs.mjs\` from the ${crawled} crawl of homelane.com (${num(summary.homelane.inScope)} pages) and designcafe.com (${num(summary.designcafe.inScope)} pages). Rebuilt on every \`npm run all\`; don't edit by hand.\n\nEach pack gathers what both brands already say about one topic or city: the questions people ask with each brand's answer, the numbers the sites state (with their contradictions), how pages on the topic are organised, the passages worth reusing and the source pages. Use one to write a new page: read it, or paste it into Claude with a brief.\n\nTwo rules carry over from the website: **numbers here are stated, not approved** (settle them in the facts layer first), and **customers never pick materials by name** (the materials pack is for explaining outcomes).\n\nFor anything a pack doesn't cover, search everything: \`node query.mjs "words"\` (sections), \`--faq\` (questions), \`--sql\` (any query on \`data/content.db\`).\n\n## Start here\n\n${head}${index.filter((x) => x.kind !== 'topic' && x.kind !== 'city').map(row).join('\n')}\n\n## Topics\n\n${head}${index.filter((x) => x.kind === 'topic').map(row).join('\n')}\n\n## Cities and regions\n\n${head}${index.filter((x) => x.kind === 'city').map(row).join('\n')}\n`);
console.log(`packs/: ${index.filter((x) => x.kind === 'topic').length} topics, ${index.filter((x) => x.kind === 'city').length} cities and regions, 3 cross-cutting files; ${Math.round(index.reduce((n, x) => n + x.kb, 0) / 1024 * 10) / 10} MB`);
