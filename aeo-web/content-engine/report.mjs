// One internal page comparing the crawled sites: report.html, next to this file. Reads data/*/summary.json.
import fs from 'node:fs';
import path from 'node:path';
import { SITES, ROOT, dir, readJsonl, writeCsv } from './lib.mjs';

const ids = Object.keys(SITES).filter((id) => fs.existsSync(dir(id, 'summary.json')));
if (!ids.length) { console.error('Nothing to report: run crawl.mjs and extract.mjs first.'); process.exit(1); }
const S = Object.fromEntries(ids.map((id) => [id, JSON.parse(fs.readFileSync(dir(id, 'summary.json'), 'utf8'))]));
const tree = Object.fromEntries(ids.map((id) => [id, fs.existsSync(dir(id, 'tree.md')) ? fs.readFileSync(dir(id, 'tree.md'), 'utf8').split('\n').filter((l) => l.startsWith('-') || l.startsWith('  ')) : []]));
const struct = Object.fromEntries(ids.map((id) => [id, JSON.parse(fs.readFileSync(dir(id, 'structure.json'), 'utf8'))]));

// Every question either site answers, grouped when only the place differs ("… in Delhi?" and "… in Pune?")
const places = new Set(['bengaluru', 'bangalore', 'mumbai', 'delhi', 'india']);
const pageRows = Object.fromEntries(ids.map((id) => [id, readJsonl(dir(id, 'pages.jsonl'))]));
for (const id of ids) for (const r of pageRows[id]) {
  const m = new URL(r.url).pathname.match(/^\/(?:cities\/interior-designers-|interior-design\/[^/]+\/)([a-z-]+)(?:\/([a-z0-9-]+))?\/?$/i);
  if (m && !/-cid-|design$|calculator/.test(m[1])) { places.add(m[1].replace(/-/g, ' ').toLowerCase()); if (m[2] && !/-cid-/.test(m[2])) places.add(m[2].replace(/-/g, ' ').toLowerCase()); }
}
const placeRe = new RegExp('\\b(' + [...places].filter((n) => n.length > 3).sort((a, b) => b.length - a.length).map((n) => n.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|') + ')\\b', 'gi');
const brandRe = /\b(home ?lane|design ?cafe)('s)?\b/gi;
const fold = (q) => q.replace(placeRe, '{place}').replace(brandRe, (m, b, poss) => '{brand}' + (poss ?? ''));
const qnorm = (q) => fold(q).toLowerCase().replace(/[^\p{L}\p{N}{}]+/gu, ' ').trim();
const Q = new Map();
for (const id of ids) {
  const inScope = new Set(pageRows[id].filter((r) => r.status === 'in scope').map((r) => r.url));
  for (const f of readJsonl(dir(id, 'faqs.jsonl'))) {
    if (!inScope.has(f.url) || !f.a || f.template) continue;
    const k = qnorm(f.q);
    const x = Q.get(k) ?? { question: fold(f.q), sites: {} };
    const y = (x.sites[id] ??= { pages: new Set(), url: f.url, answer: f.a });
    y.pages.add(f.url);
    Q.set(k, x);
  }
}
const qRows = [...Q.values()].map((x) => ({ question: x.question, ...Object.fromEntries(ids.flatMap((id) => [[id + '_pages', x.sites[id]?.pages.size ?? 0], [id + '_example', x.sites[id]?.url ?? ''], [id + '_answer', (x.sites[id]?.answer ?? '').slice(0, 400)]])), total: ids.reduce((n, id) => n + (x.sites[id]?.pages.size ?? 0), 0) })).sort((a, b) => b.total - a.total);
writeCsv(path.join(ROOT, 'data', 'questions.csv'), qRows, ['question', ...ids.flatMap((id) => [id + '_pages', id + '_example', id + '_answer'])]);
const qStats = { total: qRows.length, both: qRows.filter((r) => ids.every((id) => r[id + '_pages'])).length, ...Object.fromEntries(ids.map((id) => [id, qRows.filter((r) => r[id + '_pages']).length])) };

const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const num = (n) => (n == null ? '' : Number(n).toLocaleString('en-IN'));
const day = (iso) => (iso ? new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }) : 'not yet');
const short = (u) => esc(String(u).replace(/^https?:\/\/(www\.)?/, ''));
const link = (u) => `<a href="${esc(u)}">${short(u)}</a>`;
const cols = (fn) => `<div class="cols">${ids.map((id) => `<section><h3>${esc(S[id].site)}</h3>${fn(S[id], id)}</section>`).join('')}</div>`;
const table = (head, rows) => `<table><thead><tr>${head.map((h, i) => `<th${i ? ' class="n"' : ''}>${h}</th>`).join('')}</tr></thead><tbody>${rows.map((r) => `<tr>${r.map((c, i) => `<td${i ? ' class="n"' : ''}>${c}</td>`).join('')}</tr>`).join('')}</tbody></table>`;

const keyRows = [
  ['Pages in scope', (s) => num(s.inScope)],
  ['Words on them', (s) => num(s.words)],
  ['Words not repeated across pages', (s) => num(s.uniqueWords)],
  ['Questions answered', (s) => num(s.faqs.total)],
  ['…of them in FAQ schema', (s) => num(s.faqs.schema)],
  ['Sitemap entries', (s) => num(s.crawl.sitemaps?.reduce((n, x) => n + x.urls, 0))],
  ['URLs found in all', (s) => num(s.crawl.urlsSeen)],
  ['Crawled', (s) => `${day(s.crawl.finishedAt)}, ${Math.round((s.crawl.seconds ?? 0) / 60)} min`],
];

const factLabel = { studios: 'Studios', cities: 'Cities', 'homes delivered': 'Homes delivered', designers: 'Designers', 'warranty years': 'Warranty (years)', 'delivery days': 'Delivery (days)' };

const html = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex">
<title>Content inventory</title>
<style>
:root { --bg: #fafaf8; --fg: #1d1d1b; --muted: #6b6b66; --line: #e3e2dc; --card: #fff; --accent: #c2410c; --warn: #fff4e5; --warnfg: #8a4b00; }
@media (prefers-color-scheme: dark) { :root:not([data-theme="light"]) { --bg: #161615; --fg: #ecebe6; --muted: #a3a29b; --line: #34332f; --card: #1f1f1d; --accent: #fb923c; --warn: #3a2a12; --warnfg: #f5c27a; } }
:root[data-theme="dark"] { --bg: #161615; --fg: #ecebe6; --muted: #a3a29b; --line: #34332f; --card: #1f1f1d; --accent: #fb923c; --warn: #3a2a12; --warnfg: #f5c27a; }
* { box-sizing: border-box; }
body { margin: 0; background: var(--bg); color: var(--fg); font: 15px/1.5 -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; }
main { max-width: 1180px; margin: 0 auto; padding: 32px 16px 80px; }
h1 { font-size: 28px; margin: 0 0 4px; } h2 { font-size: 20px; margin: 40px 0 8px; } h3 { font-size: 15px; margin: 0 0 8px; color: var(--muted); text-transform: uppercase; letter-spacing: .04em; }
p.lede { color: var(--muted); margin: 0 0 24px; max-width: 760px; }
.cols { display: grid; grid-template-columns: repeat(auto-fit, minmax(320px, 1fr)); gap: 16px; }
section, .card { background: var(--card); border: 1px solid var(--line); border-radius: 10px; padding: 16px; min-width: 0; }
table { width: 100%; border-collapse: collapse; font-size: 14px; }
th, td { text-align: left; padding: 6px 8px; border-bottom: 1px solid var(--line); vertical-align: top; overflow-wrap: anywhere; }
th { color: var(--muted); font-weight: 600; } .n { text-align: right; white-space: nowrap; }
a { color: var(--accent); text-decoration: none; } a:hover { text-decoration: underline; }
.conflict { background: var(--warn); color: var(--warnfg); border-radius: 4px; padding: 0 6px; font-size: 12px; margin-left: 6px; }
.ex { color: var(--muted); font-size: 13px; }
pre { white-space: pre-wrap; font-size: 13px; margin: 0; max-height: 420px; overflow: auto; }
ul.files { columns: 2; font-size: 14px; } @media (max-width: 700px) { ul.files { columns: 1; } }
code { font-size: 13px; }
details summary { cursor: pointer; color: var(--muted); margin-top: 8px; }
</style>
</head>
<body><main>
<h1>Content inventory</h1>
<p class="lede">Every page on ${ids.map((id) => esc(S[id].origin.replace('https://', ''))).join(' and ')} that the sites themselves want found: from their sitemaps and links, obeying robots.txt (which is where both rule out landing and paid pages), dropping pages marked noindex or pointing their canonical elsewhere. Internal; built by <code>content-engine/</code>.</p>

<h2>At a glance</h2>
<div class="card">${table(['', ...ids.map((id) => esc(S[id].site))], keyRows.map(([k, f]) => [k, ...ids.map((id) => f(S[id]))]))}</div>

<h2>Facts the sites state</h2>
<p class="ex">Sentences on in-scope pages that state a number. More than one value means the site says different things in different places.</p>
${cols((s) => Object.entries(factLabel).filter(([k]) => s.facts[k]).map(([k, label]) => {
  const v = s.facts[k];
  return `<p><b>${label}</b>${v.length > 1 ? '<span class="conflict">' + v.length + ' values</span>' : ''}</p>` + table(['Value', 'Pages'], v.slice(0, 10).map((x) => [`${num(x.value)} <div class="ex">“${esc(x.example.slice(0, 140))}” ${link(x.url)}</div>`, num(x.pages)]));
}).join('') || '<p class="ex">None found.</p>')}

<h2>Prices by home size</h2>
<p class="ex">Sentences on in-scope pages that give a price and name a home size. "Ways stated" counts the distinct figures; the table shows the most repeated.</p>
${cols((s) => Object.entries(s.prices ?? {}).map(([bhk, x]) => `<p><b>${esc(bhk)}</b><span class="conflict">${num(x.distinct)} ways stated</span></p>` + table(['Stated as', 'Pages'], x.top.slice(0, 5).map((p) => [`${esc(p.value)} <div class="ex">“${esc(p.example.slice(0, 160))}” ${link(p.url)}</div>`, num(p.pages)]))).join('') || '<p class="ex">None found.</p>')}

<h2>Questions answered</h2>
<p class="ex">${num(qStats.total)} different questions across both sites once place and brand names are folded together (${ids.map((id) => esc(S[id].site) + ' ' + num(qStats[id])).join(', ')}; ${num(qStats.both)} on both). The most repeated, below; all of them in <code>data/questions.csv</code>.</p>
<div class="card">${table(['Question', ...ids.map((id) => esc(S[id].site) + ' pages')], qRows.slice(0, 25).map((r) => [esc(r.question), ...ids.map((id) => r[id + '_pages'] ? `<a href="${esc(r[id + '_example'])}">${num(r[id + '_pages'])}</a>` : '')]))}</div>

<h2>Pages by type</h2>
${cols((s) => table(['Type', 'Pages', 'Words a page', 'Own words a page'], Object.entries(s.wordsByType).map(([t, x]) => [esc(t), num(x.pages), num(Math.round(x.words / x.pages)), num(Math.round(x.unique / x.pages))])))}

<h2>Answer-engine health</h2>
${cols((s) => table(['Check', 'Pages'], Object.entries(s.issues).map(([k, v]) => [esc(k), num(v)])) + `<details><summary>Structured data types in use</summary>${table(['Type', 'Pages'], Object.entries(s.schema).map(([k, v]) => [esc(k), num(v)]))}</details>`)}

<h2>What was left out, and why</h2>
${cols((s) => table(['Reason', 'URLs'], [...Object.entries(s.notFetched).map(([k, v]) => [esc(k) + ' <span class="ex">(not fetched)</span>', num(v)]), ...Object.entries(s.excludedPages).map(([k, v]) => [esc(k) + ' <span class="ex">(fetched, then dropped)</span>', num(v)]), ...Object.entries(s.fetchProblems).map(([k, v]) => [esc(k), num(v)])]) + (s.examples.excludedPages.length ? `<details><summary>Dropped pages</summary>${table(['Page', 'Why'], s.examples.excludedPages.map((x) => [link(x.url), esc(x.reason)]))}</details>` : ''))}

<h2>Sitemap problems</h2>
${cols((s) => s.examples.sitemapProblems.length ? table(['Problem', 'Entries'], s.examples.sitemapProblems.map((x) => [esc(x.problem) + `<div class="ex">${x.examples.map((e) => short(e)).join('<br>')}</div>`, num(x.count)])) + (s.examples.notInSitemap.length ? `<details><summary>In scope but missing from the sitemap (${num(s.issues['not in the sitemap'])})</summary><p class="ex">${s.examples.notInSitemap.map(link).join('<br>')}</p></details>` : '') : '<p class="ex">None.</p>')}

<h2>Structure</h2>
${cols((s, id) => `<pre>${esc(tree[id].slice(0, 60).join('\n'))}</pre>
<details><summary>Header menu (${struct[id].menus.header?.length ?? 0} links)</summary><p class="ex">${(struct[id].menus.header ?? []).slice(0, 120).map((l) => esc(l.text)).join(' · ')}</p></details>
<details><summary>Footer (${struct[id].menus.footer?.length ?? 0} groups)</summary>${(struct[id].menus.footer ?? []).map((g) => `<p><b>${esc(g.heading || '(no heading)')}</b><br><span class="ex">${g.links.map((l) => esc(l.text)).join(' · ')}</span></p>`).join('')}</details>
<details><summary>Templates</summary>${table(['Template', 'Pages'], Object.entries(s.templates).map(([k, v]) => [esc(k), num(v)]))}</details>
${s.examples.unclassified.length ? `<details><summary>Pages with no type yet (${s.examples.unclassified.length})</summary><p class="ex">${s.examples.unclassified.map(link).join('<br>')}</p></details>` : ''}`)}

<h2>Links to fix</h2>
${cols((s) => ((s.examples.testServers ?? []).length ? `<p><b>Test servers linked from live pages</b></p>` + table(['Host', 'Pages'], s.examples.testServers.map((x) => [esc(x.host) + `<div class="ex">e.g. ${link(x.example)}</div>`, num(x.pages)])) : '<p class="ex">No links to test servers.</p>') + ((s.examples.spam ?? []).length ? `<p><b>Links that look like spam, inside page content</b></p>` + table(['On page', 'Links to'], s.examples.spam.slice(0, 15).map((x) => [link(x.from), esc(x.to)])) : '<p class="ex">No spam-looking links.</p>') + ((s.examples.canonicalIssues ?? []).length ? `<p><b>Canonical points to a missing page</b> (${num(s.issues['canonical points to a missing page'])} pages)</p>` + table(['Page', 'Its canonical'], s.examples.canonicalIssues.slice(0, 5).map((x) => [link(x.url), esc(x.canonical) + `<div class="ex">${esc(x.issue)}</div>`])) : ''))}

<h2>Where links go off the site</h2>
${cols((s) => table(['Host', 'Links'], Object.entries(s.crawl.offsiteHosts ?? {}).slice(0, 15).map(([k, v]) => [esc(k) + (/stage|preprod|staging|dev\./.test(k) ? '<span class="conflict">test server</span>' : ''), num(v)])))}

<h2>Files</h2>
<div class="card"><p class="ex">In <code>AEO Web Alterego/content-engine/data/&lt;site&gt;/</code>. Rebuild with <code>npm run all</code> there.</p>
<ul class="files">
<li><code>md/</code> each page's content as Markdown</li>
<li><code>pages.csv</code>, <code>pages.jsonl</code> one row a page</li>
<li><code>faqs.jsonl</code> every question and answer</li>
<li><code>claims.jsonl</code> numbers the site states</li>
<li><code>places.jsonl</code> studios from schema</li>
<li><code>jsonld.jsonl</code> structured data as published</li>
<li><code>links.csv</code>, <code>sitewide-links.csv</code>, <code>external-links.csv</code></li>
<li><code>images.csv</code> content images and alt text</li>
<li><code>structure.json</code>, <code>tree.md</code> URL tree and menus</li>
<li><code>sitemaps/</code>, <code>sitemap-audit.csv</code></li>
<li><code>excluded.csv</code> what was left out</li>
<li><code>shared-blocks.md</code> paragraphs repeated on many pages</li>
<li><code>raw/</code> every page's HTML, gzipped</li>
</ul></div>
</main></body></html>
`;
fs.writeFileSync(path.join(ROOT, 'report.html'), html);
console.log('Wrote', path.join(ROOT, 'report.html'));
