// How the two sites are organised: site-structure.html, next to this file. Reads data/content.db and data/<site>/.
//   node structure.mjs
import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { ROOT, dir } from './lib.mjs';

const db = new DatabaseSync(dir('content.db'), { readOnly: true });
const all = (sql, ...a) => db.prepare(sql).all(...a);
const SITE = { homelane: 'HomeLane', designcafe: 'DesignCafe' };
const IDS = Object.keys(SITE);
const S = Object.fromEntries(IDS.map((id) => [id, JSON.parse(fs.readFileSync(dir(id, 'summary.json'), 'utf8'))]));
const ST = Object.fromEntries(IDS.map((id) => [id, JSON.parse(fs.readFileSync(dir(id, 'structure.json'), 'utf8'))]));
const TAX = JSON.parse(fs.readFileSync(path.join(ROOT, 'taxonomy.json'), 'utf8'));
const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const num = (n) => Number(n ?? 0).toLocaleString('en-IN');
const pct = (a, b) => (b ? Math.round((100 * a) / b) + '%' : '');
const median = (xs) => { const s = xs.filter((x) => x != null).sort((a, b) => a - b); return s.length ? s[Math.floor(s.length / 2)] : 0; };
const crawled = new Date(S.homelane.crawl.finishedAt).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
const pages = Object.fromEntries(IDS.map((id) => [id, all(`SELECT * FROM pages WHERE site = ? AND status = 'in scope'`, id)]));

// A URL pattern for a set of pages: fixed segments stay, varying ones get a name
function patterns(urls, type) {
  const byLen = {};
  for (const u of urls) { const segs = new URL(u).pathname.split('/').filter(Boolean); (byLen[segs.length] ??= []).push(segs); }
  return Object.entries(byLen).sort((a, b) => b[1].length - a[1].length).map(([len, rows]) => {
    const out = [];
    for (let i = 0; i < Number(len); i++) {
      const vals = new Set(rows.map((r) => r[i]));
      const v = [...vals];
      if (vals.size === 1) out.push(v[0]);
      else if (v.every((x) => x.startsWith('interior-designers-'))) out.push('interior-designers-{city}');
      else if (v.every((x) => /-cid-/i.test(x))) out.push('{design}-cid-{id}');
      else if (i === Number(len) - 1 && /locality/.test(type)) out.push('{locality}');
      else if (i === Number(len) - 1 && /city/.test(type)) out.push('{city}');
      else if (i < Number(len) - 1 && vals.size <= 25) out.push('{category}');
      else out.push(/article|guide|story/.test(type) ? '{article}' : /design/.test(type) ? '{design}' : '{name}');
    }
    return { pattern: '/' + out.join('/') + (urls[0].endsWith('/') && len > 0 ? '/' : ''), n: rows.length };
  });
}

const typeOrder = ['home', 'gallery', 'gallery category', 'gallery by city', 'design', 'accessory', 'city index', 'city', 'locality', 'calculator', 'blog home', 'blog category', 'blog archive', 'article', 'guide index', 'guide', 'web story', 'author', 'page', 'legal'];
function schemaRows(id) {
  const byType = {};
  for (const p of pages[id]) (byType[p.type] ??= []).push(p);
  return Object.entries(byType).sort((a, b) => (typeOrder.indexOf(a[0]) + 1 || 99) - (typeOrder.indexOf(b[0]) + 1 || 99)).map(([type, ps]) => {
    const pats = patterns(ps.map((p) => p.url), type);
    const tmpl = Object.entries(ps.reduce((m, p) => ((m[p.template ?? '?'] = (m[p.template ?? '?'] ?? 0) + 1), m), {})).sort((a, b) => b[1] - a[1]);
    const schema = Object.entries(ps.flatMap((p) => (p.schema ? p.schema.split(' ') : [])).reduce((m, t) => ((m[t] = (m[t] ?? 0) + 1), m), {})).sort((a, b) => b[1] - a[1]).slice(0, 4);
    return {
      type, n: ps.length, pats, tmpl: tmpl.slice(0, 2).map(([t]) => t.replace(/^\//, '')).join(', '),
      inSitemap: ps.filter((p) => p.in_sitemap).length, words: median(ps.map((p) => p.words)), own: median(ps.map((p) => p.unique_words)),
      faq: ps.filter((p) => p.faq_schema).length, schema: schema.map(([t, n]) => `${t} ${pct(n, ps.length)}`).join(', '),
      example: ps.slice().sort((a, b) => (b.inlinks ?? 0) - (a.inlinks ?? 0))[0].url,
    };
  });
}

// Bars
const COL = { homelane: 'var(--hl)', designcafe: 'var(--dc)' };
function pairBars(rows, { label = (r) => r.k } = {}) {
  const max = Math.max(1, ...rows.flatMap((r) => IDS.map((id) => r[id] ?? 0)));
  return `<div class="bars">${rows.map((r) => `<div class="row"><div class="lbl">${esc(label(r))}</div><div class="val">${IDS.map((id) => `<div class="b"><span style="width:${((100 * (r[id] ?? 0)) / max).toFixed(1)}%;background:${COL[id]}"></span><em>${num(r[id] ?? 0)}</em></div>`).join('')}</div></div>`).join('')}</div>`;
}
const legend = `<p class="legend"><i style="background:var(--hl)"></i>HomeLane <i style="background:var(--dc)"></i>DesignCafe</p>`;
const countBy = (id, fn) => { const m = {}; for (const p of pages[id]) for (const k of [].concat(fn(p) ?? [])) if (k != null && k !== '') m[k] = (m[k] ?? 0) + 1; return m; };
const merge = (fn, keys) => { const per = Object.fromEntries(IDS.map((id) => [id, countBy(id, fn)])); const ks = keys ?? [...new Set(IDS.flatMap((id) => Object.keys(per[id])))]; return ks.map((k) => ({ k, ...Object.fromEntries(IDS.map((id) => [id, per[id][k] ?? 0])) })); };
const tags = (s) => (s ?? '').trim().split(/\s+/).filter(Boolean);

const byType = merge((p) => p.type).sort((a, b) => b.homelane + b.designcafe - (a.homelane + a.designcafe));
// Topics for distribution come from the page's sections, so a page counts for a room if a section is about it
const chunkTags = (col) => { const out = {}; for (const id of IDS) { out[id] = {}; for (const r of all(`SELECT url, group_concat(${col}, ' ') t FROM chunks WHERE site = ? AND status = 'in scope' GROUP BY url`, id)) for (const k of new Set(tags(r.t))) out[id][k] = (out[id][k] ?? 0) + 1; } return out; };
const roomT = chunkTags('rooms'), intentT = chunkTags('intents'), homeT = chunkTags('homes');
const toRows = (t, keys) => keys.map((k) => ({ k, ...Object.fromEntries(IDS.map((id) => [id, t[id][k] ?? 0])) })).sort((a, b) => b.homelane + b.designcafe - (a.homelane + a.designcafe));
const cityNames = Object.fromEntries(all('SELECT slug, name FROM cities').map((c) => [c.slug, c.name]));
const byCity = merge((p) => p.city || null).sort((a, b) => b.homelane + b.designcafe - (a.homelane + a.designcafe)).slice(0, 24);
const months = [];
for (let d = new Date(Date.UTC(2024, 9, 1)); d <= new Date(Date.UTC(2026, 9, 1)); d.setUTCMonth(d.getUTCMonth() + 1)) months.push(d.toISOString().slice(0, 7));
const pubBy = Object.fromEntries(IDS.map((id) => [id, countBy(id, (p) => (/article|guide/.test(p.type) ? (p.published ?? '').slice(0, 7) : null))]));
const before = Object.fromEntries(IDS.map((id) => [id, Object.entries(pubBy[id]).filter(([m]) => m && m < months[0]).reduce((n, [, v]) => n + v, 0)]));
const pubMax = Math.max(1, ...months.flatMap((m) => IDS.map((id) => pubBy[id][m] ?? 0)));
const monthChart = `<div class="months">${months.map((m) => `<div class="m" title="${m}: ${IDS.map((id) => SITE[id] + ' ' + (pubBy[id][m] ?? 0)).join(', ')}">${IDS.map((id) => `<span style="height:${((100 * (pubBy[id][m] ?? 0)) / pubMax).toFixed(1)}%;background:${COL[id]}"></span>`).join('')}<b>${m.slice(5) === '01' || m === months[0] ? m.slice(2, 4) + '/' + m.slice(5) : m.slice(5)}</b></div>`).join('')}</div>`;
const bucket = (w) => (w < 300 ? 'under 300' : w < 800 ? '300 to 800' : w < 1500 ? '800 to 1,500' : w < 3000 ? '1,500 to 3,000' : '3,000 and over');
const byWords = merge((p) => bucket(p.unique_words), ['under 300', '300 to 800', '800 to 1,500', '1,500 to 3,000', '3,000 and over']);
const byDepth = merge((p) => (p.depth == null ? 'not linked' : p.depth >= 4 ? '4 or more' : String(p.depth)), ['0', '1', '2', '3', '4 or more', 'not linked']);

const smFiles = (id) => (S[id].crawl.sitemaps ?? []).map((f) => {
  const name = f.file.replace('sitemaps/', '');
  const rows = all(`SELECT count(*) n, sum(images) im, sum(videos) vi, min(lastmod) lo, max(lastmod) hi, count(DISTINCT substr(lastmod,1,10)) days FROM sitemap WHERE site = ? AND (' ' || sitemap || ' ') LIKE ?`, id, `% ${name} %`)[0];
  return { name, loc: f.loc, entries: f.urls, children: f.children, ...rows };
});

const tree = (id) => {
  const t = ST[id].tree;
  const kids = (node) => Object.entries(node).filter(([k]) => k !== '_n').sort((a, b) => b[1]._n - a[1]._n);
  const li = (k, v, depth, prefix) => {
    const ch = kids(v);
    const label = `<code>${esc(prefix + '/' + k)}</code> <span class="ct">${num(v._n)}</span>`;
    if (!ch.length || depth >= 2) return `<li>${label}${ch.length ? ` <span class="more">+${num(ch.length)} below</span>` : ''}</li>`;
    const shown = ch.filter(([, x]) => x._n > 1).slice(0, 18);
    if (!shown.length) return `<li>${label} <span class="more">${num(ch.length)} pages below</span></li>`;
    const rest = ch.length - shown.length;
    return `<li><details${depth === 0 ? ' open' : ''}><summary>${label}</summary><ul>${shown.map(([k2, v2]) => li(k2, v2, depth + 1, prefix + '/' + k)).join('')}${rest > 0 ? `<li class="more">and ${num(rest)} more pages or folders</li>` : ''}</ul></details></li>`;
  };
  const top = kids(t);
  const big = top.filter(([, v]) => v._n > 1), single = top.filter(([, v]) => v._n === 1);
  return `<ul class="tree">${big.map(([k, v]) => li(k, v, 0, '')).join('')}${single.length ? `<li><details><summary><span class="ct">${single.length}</span> single pages at the top level</summary><p class="ev">${single.map(([k]) => `<code>/${esc(k)}</code>`).join(' ')}</p></details></li>` : ''}</ul>`;
};

const menus = (id) => {
  const h = ST[id].menus.header ?? [], f = ST[id].menus.footer ?? [];
  return `<p class="ev"><b>Header and menus (${h.length} links):</b> ${h.slice(0, 60).map((l) => esc(l.text)).join(' · ')}${h.length > 60 ? ' …' : ''}</p>` + (f.length ? `<p class="ev"><b>Footer:</b></p><ul class="foot">${f.slice(0, 12).map((g) => `<li><b>${esc(g.heading || 'Links')}</b> (${g.links.length}): ${g.links.slice(0, 14).map((l) => esc(l.text)).join(' · ')}${g.links.length > 14 ? ' …' : ''}</li>`).join('')}</ul>` : '');
};

const dbTables = all(`SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE '%fts%' ORDER BY name`).map((t) => ({ t: t.name, n: all(`SELECT count(*) n FROM "${t.name}"`)[0].n }));
const tableAbout = { pages: 'one row a page: type, template, title, words, dates, depth, links in, city, room and intent tags', chunks: 'every page cut at its H2 headings, tagged; searchable (chunks_fts)', faqs: 'every question and answer; q_folded groups the same question across places and brands; searchable (faqs_fts)', claims: 'sentences stating counts, warranty, delivery days or prices', studios: 'studio and office entries from structured data', sitemap: 'every sitemap entry and what it led to', links: 'links inside page content', external_links: 'links to other sites', images: 'content images and alt text', cities: 'cities either site has pages for' };
const packs = fs.existsSync(path.join(ROOT, 'packs')) ? fs.readdirSync(path.join(ROOT, 'packs')).filter((f) => f.endsWith('.md') && f !== 'README.md') : [];

const schemaTable = (id) => `<div class="table-wrap"><table>
<thead><tr><th>Page type</th><th>URL pattern</th><th class="num">Pages</th><th class="num">In sitemap</th><th class="num">Words (own)</th><th class="num">FAQ schema</th><th>Structured data</th><th>Template</th></tr></thead>
<tbody>${schemaRows(id).map((r) => `<tr><td class="k">${esc(r.type)}</td><td><code>${esc(r.pats[0].pattern)}</code>${r.pats.length > 1 ? `<div class="ev">${r.pats.slice(1, 3).map((p) => `<code>${esc(p.pattern)}</code> (${num(p.n)})`).join('<br>')}${r.pats.length > 3 ? '<br>…' : ''}</div>` : ''}<div class="ev"><a href="${esc(r.example)}">${esc(r.example.replace(/^https:\/\/www\./, ''))}</a></div></td><td class="num">${num(r.n)}</td><td class="num">${pct(r.inSitemap, r.n)}</td><td class="num">${num(r.words)} (${num(r.own)})</td><td class="num">${pct(r.faq, r.n)}</td><td class="ev">${esc(r.schema) || 'none'}</td><td class="ev">${esc(r.tmpl)}</td></tr>`).join('')}</tbody></table></div>`;

const html = `<!doctype html>
<html lang="en-IN">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex">
<title>Site structure</title>
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Lato:wght@400;700;900&display=swap" rel="stylesheet">
<style>
  :root { --crimson: #E71C24; --royal: #284180; --curious: #3777B6; --grey: #646363; --warm: #FAF9F5; --tint: #EAF4FB; --line: #E5E5E5; --hl: #284180; --dc: #E0892B; }
  * { box-sizing: border-box; }
  body { margin: 0; background: #fff; color: #000; font: 400 16px/1.55 'Lato', Arial, Helvetica, sans-serif; -webkit-font-smoothing: antialiased; }
  .page { max-width: 1040px; margin: 0 auto; padding: 40px 16px 64px; }
  h1 { font-weight: 900; color: var(--crimson); font-size: clamp(1.8rem, 4.5vw, 2.5rem); line-height: 1.15; margin: 8px 0 8px; }
  .sub { font-size: 1.125rem; color: var(--grey); margin: 0 0 6px; }
  .meta { font-size: .8125rem; color: var(--grey); margin: 0 0 18px; }
  .rule { border: 0; border-top: 2px solid var(--crimson); margin: 0 0 28px; }
  h2 { font-weight: 700; color: var(--royal); font-size: 1.375rem; line-height: 1.25; margin: 44px 0 6px; }
  h3 { font-weight: 700; color: var(--royal); font-size: 1.0625rem; margin: 22px 0 6px; }
  p { margin: 0 0 12px; } .lead { color: var(--grey); margin: 0 0 14px; }
  .apex { background: var(--tint); border-left: 4px solid var(--royal); border-radius: 0 10px 10px 0; padding: 16px 20px; font-size: 1.0625rem; margin: 0 0 8px; }
  .apex b { color: var(--royal); }
  .table-wrap { overflow-x: auto; margin: 10px 0 8px; }
  table { border-collapse: collapse; width: 100%; min-width: 760px; font-size: .875rem; }
  th { background: var(--royal); color: #fff; font-weight: 700; text-align: left; padding: 8px 10px; font-size: .78rem; }
  td { padding: 8px 10px; border-bottom: 1px solid var(--line); vertical-align: top; }
  td.k { font-weight: 700; color: var(--royal); white-space: nowrap; }
  td.num, th.num { text-align: right; white-space: nowrap; }
  code { font-size: .8rem; background: var(--warm); padding: 1px 4px; border-radius: 3px; overflow-wrap: anywhere; }
  .ev { font-size: .78rem; color: var(--grey); }
  a { color: var(--curious); text-decoration: none; overflow-wrap: anywhere; } a:hover { text-decoration: underline; }
  .two { display: grid; grid-template-columns: 1fr 1fr; gap: 0 28px; } @media (max-width: 820px) { .two { grid-template-columns: 1fr; } }
  .legend { font-size: .8rem; color: var(--grey); margin: 4px 0 8px; } .legend i { display: inline-block; width: 10px; height: 10px; border-radius: 2px; margin: 0 4px 0 12px; vertical-align: -1px; } .legend i:first-child { margin-left: 0; }
  .bars .row { display: grid; grid-template-columns: 160px 1fr; gap: 10px; align-items: center; padding: 3px 0; border-bottom: 1px solid #f3f3f3; }
  .bars .lbl { font-size: .82rem; font-weight: 700; color: #222; overflow-wrap: anywhere; }
  .bars .b { display: flex; align-items: center; gap: 6px; height: 13px; margin: 2px 0; }
  .bars .b span { display: block; height: 10px; border-radius: 2px; min-width: 1px; }
  .bars .b em { font-style: normal; font-size: .72rem; color: var(--grey); }
  .months { display: grid; grid-template-columns: repeat(25, 1fr); gap: 3px; height: 170px; align-items: end; margin: 8px 0 4px; padding-bottom: 18px; position: relative; }
  .months .m { display: flex; gap: 1px; align-items: end; height: 100%; position: relative; }
  .months .m span { flex: 1; min-height: 1px; border-radius: 2px 2px 0 0; }
  .months .m b { position: absolute; bottom: -18px; left: 0; right: 0; text-align: center; font-size: .62rem; font-weight: 400; color: var(--grey); }
  ul.tree, ul.tree ul { list-style: none; padding-left: 16px; margin: 4px 0; } ul.tree { padding-left: 0; }
  ul.tree li { margin: 2px 0; font-size: .85rem; } summary { cursor: pointer; }
  .ct { display: inline-block; font-size: .72rem; font-weight: 700; color: #fff; background: var(--royal); border-radius: 999px; padding: 0 7px; margin-left: 4px; }
  .more { font-size: .75rem; color: var(--grey); }
  ul.foot { padding-left: 18px; font-size: .78rem; color: var(--grey); } ul.foot li { margin-bottom: 4px; }
  .card { background: var(--warm); border-radius: 12px; padding: 14px 18px; margin: 8px 0; }
  footer { margin-top: 40px; font-size: .75rem; color: var(--grey); display: flex; justify-content: space-between; gap: 12px; border-top: 1px solid var(--line); padding-top: 12px; }
  @media print { .page { padding: 0; max-width: none; } h2 { break-after: avoid; } table, .bars, .months { break-inside: avoid; } details { display: block; } }
</style>
</head>
<body>
<main class="page">
  <h1>How homelane.com and designcafe.com are organised</h1>
  <p class="sub">The sitemap schema, how pages are spread, and the data we now hold, from the full crawl</p>
  <p class="meta">PD · built from the ${crawled} crawl · Internal · Companion to <a href="../website-issues.html">Issues on homelane.com and designcafe.com</a></p>
  <hr class="rule">

  <p class="apex"><b>HomeLane</b> has ${num(S.homelane.inScope)} pages: ${pct(S.homelane.types.article, S.homelane.inScope)} of them blog articles, the rest a design gallery, ${num(S.homelane.types.city ?? 0)} city and ${num(S.homelane.types.locality ?? 0)} locality pages. <b>DesignCafe</b> has ${num(S.designcafe.inScope)}: ${pct(S.designcafe.types.article, S.designcafe.inScope)} blog articles, ${num(S.designcafe.types.design ?? 0)} design pages and ${num((S.designcafe.types.city ?? 0) + (S.designcafe.types.locality ?? 0))} city and locality pages. Both are mostly blog by count; the pages that sell (cost, city, process) are a few hundred on each. Every page, section and question is now in one database, and organised into ${packs.length} context packs for writing new pages.</p>

  <h2>At a glance</h2>
  <div class="table-wrap"><table style="min-width:520px">
    <thead><tr><th></th><th class="num">homelane.com</th><th class="num">designcafe.com</th></tr></thead>
    <tbody>
      ${[
        ['Pages in scope', (id) => num(S[id].inScope)],
        ['Sitemap files', (id) => num(S[id].crawl.sitemaps.length)],
        ['Sitemap entries (pages, images, videos)', (id) => { const f = smFiles(id); return `${num(all(`SELECT count(DISTINCT loc) n FROM sitemap WHERE site = ?`, id)[0].n)} pages · ${num(f.reduce((n, x) => n + (x.im ?? 0), 0))} images · ${num(f.reduce((n, x) => n + (x.vi ?? 0), 0))} videos`; }],
        ['Page types', (id) => num(Object.keys(S[id].types).length)],
        ['Templates', (id) => num(Object.keys(S[id].templates).length)],
        ['Cities with pages', (id) => num(all(`SELECT count(DISTINCT city) n FROM pages WHERE site = ? AND status = 'in scope' AND city != ''`, id)[0].n)],
        ['Words (own words, not repeated)', (id) => `${(S[id].words / 1e6).toFixed(1)} M (${(S[id].uniqueWords / 1e6).toFixed(1)} M)`],
        ['Questions answered', (id) => num(S[id].faqs.total)],
        ['Median words a page', (id) => num(median(pages[id].map((p) => p.words)))],
        ['Median clicks from home', (id) => num(median(pages[id].map((p) => p.depth)))],
      ].map(([k, f]) => `<tr><td class="k">${k}</td>${IDS.map((id) => `<td class="num">${f(id)}</td>`).join('')}</tr>`).join('')}
    </tbody>
  </table></div>

  ${IDS.map((id) => `<h2>Sitemap schema: ${S[id].origin.replace('https://www.', '')}</h2>
  <p class="lead">Every page type, its URL pattern, how much of it the sitemap lists, how long pages are (words not repeated elsewhere in brackets), FAQ schema coverage and the structured data it carries. The example is the most linked page of the type.</p>
  ${schemaTable(id)}
  <h3>Sitemap files</h3>
  <div class="table-wrap"><table style="min-width:600px"><thead><tr><th>File</th><th class="num">Entries</th><th class="num">Images</th><th class="num">Videos</th><th>Last-modified dates</th></tr></thead><tbody>${smFiles(id).map((f) => `<tr><td><a href="${esc(f.loc)}">${esc(f.name)}</a>${f.children ? ` <span class="ev">(index of ${f.children})</span>` : ''}</td><td class="num">${f.children ? '' : num(f.entries)}</td><td class="num">${f.children ? '' : num(f.im)}</td><td class="num">${f.children ? '' : num(f.vi)}</td><td class="ev">${f.children ? '' : f.lo ? `${num(f.days)} distinct day${f.days > 1 ? 's' : ''}, ${esc((f.lo ?? '').slice(0, 10))} to ${esc((f.hi ?? '').slice(0, 10))}` : 'none given'}</td></tr>`).join('')}</tbody></table></div>
  <div class="two"><div><h3>URL tree</h3>${tree(id)}</div><div><h3>Navigation</h3>${menus(id)}</div></div>`).join('\n')}

  <h2>How pages are spread</h2>
  ${legend}
  <div class="two">
    <div><h3>By page type</h3>${pairBars(byType)}</div>
    <div><h3>By clicks from the homepage</h3>${pairBars(byDepth)}
      <h3>By words of their own</h3>${pairBars(byWords)}</div>
  </div>
  <div class="two">
    <div><h3>By room</h3><p class="ev">Pages with at least one section about the room.</p>${pairBars(toRows(roomT, Object.keys(TAX.rooms)))}</div>
    <div><h3>By what the page answers</h3><p class="ev">Pages with at least one section on the subject.</p>${pairBars(toRows(intentT, Object.keys(TAX.intents)))}
      <h3>By home size</h3>${pairBars(toRows(homeT, Object.keys(TAX.homes)))}</div>
  </div>
  <h3>By city</h3><p class="ev">City, locality and city gallery pages, top ${byCity.length}.</p>
  ${pairBars(byCity, { label: (r) => cityNames[r.k] ?? r.k })}
  <h3>Articles and guides by publish month</h3>
  <p class="ev">Oct 2024 to Oct 2026. Earlier: HomeLane ${num(before.homelane)}, DesignCafe ${num(before.designcafe)}. The spikes are bulk re-dating, not new writing.</p>
  ${monthChart}

  <h2>What we hold, and how to use it</h2>
  <div class="two">
    <div class="card"><h3 style="margin-top:0">The database</h3><p class="ev"><code>content-engine/data/content.db</code> (SQLite). Open it with any SQLite tool, or search from the terminal:</p>
      <p class="ev"><code>node query.mjs "mumbai society rules"</code><br><code>node query.mjs "warranty" --faq</code><br><code>node query.mjs --sql "SELECT …"</code></p>
      <div class="table-wrap"><table style="min-width:0"><tbody>${dbTables.map((t) => `<tr><td><code>${esc(t.t)}</code></td><td class="num">${num(t.n)}</td><td class="ev">${esc(tableAbout[t.t] ?? '')}</td></tr>`).join('')}</tbody></table></div></div>
    <div class="card"><h3 style="margin-top:0">Context packs (${packs.length})</h3><p class="ev">In <code>content-engine/packs/</code>, one Markdown file per topic or city: the questions people ask with each brand's answer, the numbers each site states and where they disagree, how pages on the topic are organised, the passages worth reusing, and the source pages. Paste one into Claude with a brief to draft a page. Start with <code>packs/README.md</code>.</p>
      <p class="ev">${packs.map((f) => `<a href="packs/${esc(f)}">${esc(f.replace(/\.md$/, ''))}</a>`).join(' · ')}</p>
      <p class="ev">Also in <code>data/&lt;site&gt;/</code>: every page as Markdown (<code>md/</code>), its raw HTML (<code>raw/</code>), and CSV and JSON files for pages, questions, claims, studios, links, images and the sitemap audit.</p></div>
  </div>

  <footer><span>How homelane.com and designcafe.com are organised</span><span>Built by content-engine/structure.mjs</span></footer>
</main>
</body>
</html>
`;
fs.writeFileSync(path.join(ROOT, 'site-structure.html'), html);
console.log('Wrote', path.join(ROOT, 'site-structure.html'));
