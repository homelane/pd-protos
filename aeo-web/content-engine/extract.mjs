// Turns a crawl into content and structure files. Reads only what crawl.mjs saved; fetches nothing.
//
//   node extract.mjs                 both sites
//   node extract.mjs --site homelane
//   node extract.mjs --partial       while a crawl is still running
//
// Writes data/<site>/:
//   pages.jsonl, pages.csv   one row per page: type, template, scope, title, H1, words, FAQs, schema, depth, links, dates
//   md/<path>.md             each page's main content as Markdown (header, menus, footer and pop-ups removed)
//   faqs.jsonl               every question and answer (from FAQ schema, and from headings that end in "?")
//   claims.jsonl             sentences stating a count, a duration, a warranty or a price
//   places.jsonl, studios.csv studios and offices from LocalBusiness schema (studios.csv: one row each)
//   jsonld.jsonl             every page's structured data, as published
//   links.csv                links inside page content (from, to, anchor text)
//   sitewide-links.csv       links in the header, menus and footer, with how many pages carry them
//   images.csv               content images with alt text
//   sitemap-audit.csv        every sitemap entry and what it actually led to
//   shared-blocks.md         paragraphs repeated across many pages
//   structure.json, tree.md  the URL tree, page types, templates, header and footer menus
//   summary.json             the counts report.mjs shows
import fs from 'node:fs';
import path from 'node:path';
import * as cheerio from 'cheerio';
import TurndownService from 'turndown';
import gfmPkg from 'turndown-plugin-gfm';
import { SITES, dir, args, siteIds, normalize, pageType, skipReason, Robots, readJsonl, writeJsonl, writeJson, writeCsv, readRaw, sha1 } from './lib.mjs';

const o = args();
const td = new TurndownService({ headingStyle: 'atx', bulletListMarker: '-', codeBlockStyle: 'fenced', emDelimiter: '_' });
td.use(gfmPkg.gfm);
td.addRule('emptyLinks', { filter: (n) => n.nodeName === 'A' && !n.textContent.trim() && !n.querySelector('img'), replacement: () => '' });

const FACTS = [
  ['studios', /(?<![\w-])(\d[\d,]*)\s*\+?\s*(?:design\s+|experience\s+)?(?:studios|experience\s+cent(?:re|er)s|showrooms)\b/i],
  ['cities', /(?<![\w-])(\d[\d,]*)\s*\+?\s*cities\b/i],
  ['homes delivered', /(?<![\w-])(\d[\d,]*)\s*\+?\s*(?:happy\s+|dream\s+)?(?:homes|families|customers)\b/i],
  ['designers', /(?<![\w-])(\d[\d,]*)\s*\+?\s*(?:in-house\s+|expert\s+|interior\s+)?designers\b/i],
  ['warranty years', /(\d+)\s*[- ]?\s*(?:year|yr)s?\s*(?:of\s+)?(?:warranty|guarantee)|warranty\s+(?:of\s+|up\s*to\s+|for\s+)?(\d+)\s*years?/i],
  ['delivery days', /(\d+)\s*[- ]?\s*days?\s*(?:delivery|installation|move[- ]in|guarantee)|(?:deliver(?:y|ed)?|install(?:ation|ed)?|move[- ]in|handover)\s+(?:in|within)\s+(\d+)\s*days/i],
  ['price', /(?:₹|\brs\.?|\binr)\s*\d[\d,.]*\s*(?:lakhs?|lacs?|l|k|cr(?:ores?)?)?\b|\b\d[\d.]*\s*(?:lakhs?|lacs?)\b/i],
];

// Hosts that look like a test server, and words that mark a spam link
const TEST_HOST = /(^|[.-])(preprod|pre-prod|stage|staging|stg|uat|dev|test|qa)([.-]|$)/i;
const SPAM = /viagra|cialis|pharmacy|casino|betting|\bloans?\b|payday|escort|porn|\breplicas?\b|crypto-?bonus/i;
const spammy = (e) => { try { const u = new URL(e.to); return SPAM.test(u.host + u.pathname); } catch { return false; } };
const COUNTS = new Set(['studios', 'cities', 'homes delivered', 'designers']);
const clean = (s = '') => String(s).replace(/\s+/g, ' ').trim();
const stripHtml = (s = '') => clean(cheerio.load(`<div>${s}</div>`)('div').text());
const plain = (md) => md
  .replace(/<[^>]+>/g, ' ')
  .replace(/!\[[^\]]*\]\([^)]*\)/g, ' ')
  .replace(/\[([^\]]*)\]\([^)]*\)/g, '$1')
  .replace(/^#{1,6}\s+/gm, '')
  .replace(/^\s*[-*>]\s+/gm, '')
  .replace(/\|/g, ' ')
  .replace(/[*_`]+/g, '');
const words = (s) => (s.match(/[\p{L}\p{N}][\p{L}\p{N}'’-]*/gu) ?? []).length;
const norm = (s) => s.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();

function mdPath(url) {
  let p = decodeURIComponent(new URL(url).pathname);
  if (p.endsWith('/')) p += 'index';
  p = p.replace(/^\/+/, '').split('/').map((s) => s.replace(/[^\w.()+-]+/g, '_').slice(0, 150)).join('/');
  return 'md/' + (p || 'index') + '.md';
}

function ldItems(ld) {
  const out = [];
  const walk = (x) => {
    if (!x || typeof x !== 'object') return;
    if (Array.isArray(x)) return x.forEach(walk);
    if (x['@graph']) walk(x['@graph']);
    if (x['@type']) out.push(x);
  };
  walk(ld);
  return out;
}
const typesOf = (x) => [].concat(x['@type'] ?? []);
const has = (x, t) => typesOf(x).some((y) => String(y).toLowerCase() === t.toLowerCase());

function page(site, url, html) {
  const $ = cheerio.load(html);
  const chromeSel = site.chrome.join(',');
  const meta = (sel) => clean($(sel).attr('content') ?? '') || undefined;
  const r = {
    url,
    title: clean($('title').first().text()),
    description: meta('meta[name="description"]'),
    robots: meta('meta[name="robots"]'),
    canonical: $('link[rel="canonical"]').attr('href')?.trim(),
    lang: $('html').attr('lang'),
    ogTitle: meta('meta[property="og:title"]'),
    ogImage: meta('meta[property="og:image"]'),
    hreflang: $('link[rel="alternate"][hreflang]').map((_, e) => $(e).attr('hreflang')).get(),
    published: meta('meta[property="article:published_time"]'),
    modified: meta('meta[property="article:modified_time"]'),
    author: meta('meta[name="author"]'),
    h1s: $('h1').map((_, e) => clean($(e).text())).get().filter(Boolean),
  };

  // Template: the Next.js page on homelane.com, the WordPress template elsewhere.
  const nd = $('#__NEXT_DATA__').html();
  if (nd) {
    try {
      const j = JSON.parse(nd);
      r.template = j.page;
      if (j.props?.pageProps?.blockPageFromCrawling) r.blockedBySite = true;
    } catch {}
  } else {
    const bc = ($('body').attr('class') ?? '').split(/\s+/);
    r.template = bc.find((c) => c.startsWith('page-template-')) ?? bc.find((c) => /^(single|archive|category|tag|home|blog|page|search|error404)(-|$)/.test(c)) ?? undefined;
  }

  // Structured data
  const ld = [];
  r.ldErrors = 0;
  $('script[type="application/ld+json"]').each((_, e) => {
    const t = $(e).html() ?? '';
    try { ld.push(JSON.parse(t)); } catch { try { ld.push(JSON.parse(t.replace(/[\u0000-\u001f]+/g, ' '))); } catch { r.ldErrors++; } }
  });
  const items = ldItems(ld);
  r.schema = [...new Set(items.flatMap(typesOf))];
  const faqs = [];
  for (const x of items.filter((x) => has(x, 'FAQPage'))) {
    for (const q of [].concat(x.mainEntity ?? [])) {
      const a = [].concat(q.acceptedAnswer ?? [])[0];
      if (q.name) faqs.push({ q: stripHtml(q.name), a: stripHtml(a?.text ?? ''), source: 'schema' });
    }
  }
  const bl = items.find((x) => has(x, 'BreadcrumbList'));
  if (bl) r.breadcrumb = [].concat(bl.itemListElement ?? []).sort((a, b) => (a.position ?? 0) - (b.position ?? 0)).map((e) => clean(e.name ?? e.item?.name ?? ''));
  else {
    const b = $('[class*=breadcrumb] a, [class*=Breadcrumb] a').map((_, a) => clean($(a).text())).get().filter(Boolean);
    if (b.length) r.breadcrumb = b;
  }
  const art = items.find((x) => ['Article', 'BlogPosting', 'NewsArticle'].some((t) => has(x, t)));
  if (art) {
    r.published ??= art.datePublished;
    r.modified ??= art.dateModified;
    const au = [].concat(art.author ?? []).map((a) => (typeof a === 'string' ? a : a.name)).filter(Boolean);
    if (au.length) r.author = au.join(', ');
  }
  const rated = items.find((x) => x.aggregateRating);
  if (rated) r.rating = { value: Number(rated.aggregateRating.ratingValue), count: Number(rated.aggregateRating.reviewCount ?? rated.aggregateRating.ratingCount) };
  const places = items.filter((x) => x.address && typesOf(x).some((t) => /LocalBusiness|Store|Business|Organization|Place/i.test(t))).map((x) => {
    const a = x.address;
    return {
      name: clean(x.name ?? ''), type: typesOf(x).join('+'),
      address: typeof a === 'string' ? clean(a) : clean([a.streetAddress, a.addressLocality, a.addressRegion, a.postalCode].filter(Boolean).join(', ')),
      telephone: x.telephone, hours: x.openingHours ?? x.openingHoursSpecification, geo: x.geo ? [x.geo.latitude, x.geo.longitude] : undefined,
    };
  });

  // Links, split into the site's chrome (header, menus, footer, pop-ups) and the page's own content
  const links = [], external = [], offHosts = new Set();
  $('a[href]').each((_, a) => {
    const el = $(a);
    const area = el.closest(chromeSel).length ? 'chrome' : 'content';
    const n = normalize(site, el.attr('href'), url);
    if (!n) return;
    const text = clean(el.text() || el.attr('aria-label') || el.find('img').attr('alt') || '').slice(0, 120);
    if (n.offsite) { offHosts.add(n.offsite); if (area === 'content') external.push({ host: n.offsite, url: n.href, text }); return; }
    links.push({ to: n.url, text, area, query: n.query || undefined });
  });

  // Main content
  $('iframe').each((_, e) => {
    const src = $(e).attr('src') ?? $(e).attr('data-src') ?? '';
    if (/youtube|youtu\.be|vimeo/.test(src)) $(e).replaceWith(`<p><a href="${src.startsWith('//') ? 'https:' + src : src}">Video${$(e).attr('title') ? ': ' + $(e).attr('title') : ''}</a></p>`);
    else $(e).remove();
  });
  $(chromeSel).remove();
  $('script,style,noscript,template,link,meta,svg,canvas,form,button,input,select,textarea,dialog,object,embed').remove();
  $('[hidden],[aria-hidden="true"]').filter((_, e) => !$(e).find('h2,h3,p').length).remove();
  const images = [];
  $('img').each((_, e) => {
    const el = $(e);
    const set = (el.attr('data-srcset') || el.attr('srcset') || '').split(',').map((s) => s.trim().split(/\s+/)[0]).filter(Boolean);
    let src = [el.attr('data-src'), el.attr('data-lazy-src'), el.attr('data-original'), set.at(-1), el.attr('src')].find((s) => s && !s.startsWith('data:'));
    if (!src) return el.remove();
    try {
      let u = new URL(src, url);
      if (u.pathname.startsWith('/_next/image') && u.searchParams.get('url')) u = new URL(u.searchParams.get('url'), url);
      src = u.href;
    } catch { return el.remove(); }
    el.attr('src', src).removeAttr('srcset').removeAttr('data-srcset');
    images.push({ src, alt: clean(el.attr('alt') ?? '') });
  });
  // The page's own content: the first of the site's content selectors holding a fair share of the text, else the body
  const body = $('body');
  const bodyLen = clean(body.text()).length;
  let root = body;
  for (const sel of site.content ?? ['main']) {
    const el = $(sel).first();
    if (el.length && clean(el.text()).length >= 0.25 * bodyLen) { root = el; break; }
  }
  r.headings = root.find('h1,h2,h3,h4').map((_, e) => ({ l: Number(e.tagName[1]), t: clean($(e).text()) })).get().filter((h) => h.t);
  let md = td.turndown(root.html() ?? '');
  md = md.replace(/^(\s*)([-*]|\d+\.)\s{2,}/gm, '$1$2 ').replace(/\n{3,}/g, '\n\n').replace(/[ \t]+$/gm, '').trim();

  // Questions answered under headings that end in "?"
  const lines = md.split('\n');
  for (let i = 0; i < lines.length; i++) {
    const m = lines[i].match(/^#{2,4}\s+(.+\?)\s*$/);
    if (!m) continue;
    const ans = [];
    for (let j = i + 1; j < lines.length && !/^#{1,6}\s/.test(lines[j]); j++) ans.push(lines[j]);
    const a = clean(plain(ans.join('\n')));
    const q = clean(plain(m[1]));
    if (a && !faqs.some((f) => norm(f.q) === norm(q))) faqs.push({ q, a: a.slice(0, 1500), source: 'heading' });
  }
  const text = plain(md);
  const visible = norm(clean(text));
  for (const f of faqs) if (f.source === 'schema') f.visible = visible.includes(norm(f.q));

  const blocks = md.split(/\n{2,}/).map((b) => clean(plain(b))).filter((b) => b.length >= 60).map((b) => ({ h: sha1(norm(b)), w: words(b), t: b }));

  const claims = [];
  // Sentences, not split after "Rs." or "No."
  for (const s of text.split(/\n{2,}/).flatMap((b) => clean(b).split(/(?<=[.!?])(?<!\b(?:Rs|No|Sq|vs|approx|Dr|Mr|Mrs|Ms|St)\.)\s+/i)).filter((s) => s.length > 8 && /\d/.test(s))) {
    for (const [fact, re] of FACTS) {
      const m = s.match(re);
      if (!m) continue;
      const v = fact === 'price' ? s.match(new RegExp(re.source, 'gi')).map(clean).join(' – ') : Number((m[1] ?? m[2]).replace(/,/g, ''));
      if (COUNTS.has(fact) && v >= 1990 && v <= 2035) continue; // a year, not a count
      if ((fact === 'homes delivered' && v < 1000) || (fact === 'designers' && v < 50)) continue;
      const at = Math.max(0, m.index - 120);
      claims.push({ fact, value: v, text: (at ? '…' : '') + s.slice(at, at + 300) + (s.length > at + 300 ? '…' : '') });
    }
  }

  r.words = words(text);
  r.images = images.length;
  r.imagesNoAlt = images.filter((i) => !i.alt).length;
  r.testServers = [...offHosts].filter((h) => TEST_HOST.test(h));
  return { r, md, links, external, images, faqs, ld, places, claims, blocks };
}

function extractSite(id) {
  const site = SITES[id];
  const t0 = Date.now();
  const log = (...a) => console.log(`[${id}]`, ...a);
  const robots = new Robots(fs.existsSync(dir(id, 'robots.txt')) ? fs.readFileSync(dir(id, 'robots.txt'), 'utf8') : '');
  // --partial reads a crawl that is still running
  const fetches = readJsonl(dir(id, o.partial && fs.existsSync(dir(id, 'fetch.jsonl.new')) ? 'fetch.jsonl.new' : 'fetch.jsonl'));
  const found = new Map(readJsonl(dir(id, 'discovered.jsonl')).map((d) => [d.url, d]));
  const sm = readJsonl(dir(id, 'sitemap.jsonl'));
  const crawl = fs.existsSync(dir(id, 'crawl.json')) ? JSON.parse(fs.readFileSync(dir(id, 'crawl.json'), 'utf8')) : {};

  // Where each requested URL ended up
  const finalOf = new Map();
  for (const f of fetches) if (f.final) finalOf.set(f.url, f.final);
  const resolve = (u) => { let x = u; for (let i = 0; i < 8 && finalOf.has(x) && finalOf.get(x) !== x; i++) x = finalOf.get(x); return x; };
  const fetchOf = new Map(fetches.map((f) => [f.url, f]));
  const byFinal = new Map(fetches.filter((f) => f.status === 200 && f.html && f.final).map((f) => [f.final, f.final]));

  // Sitemap entries by page
  const smBy = new Map();
  const smAudit = [];
  for (const e of sm) {
    if (!e.loc) { smAudit.push({ sitemap: e.sitemap, loc: '', problem: 'empty <loc>' }); continue; }
    const n = normalize(site, e.loc, site.origin);
    if (!n || n.offsite) { smAudit.push({ sitemap: e.sitemap, loc: e.loc, problem: 'another host' }); continue; }
    const x = smBy.get(n.url) ?? { lastmod: e.lastmod, sitemaps: new Set(), images: [], videos: [], spellings: new Set() };
    x.sitemaps.add(e.sitemap);
    x.images.push(...(e.images ?? []));
    x.videos.push(...(e.videos ?? []));
    if (e.loc !== n.url) x.spellings.add(e.loc);
    smBy.set(n.url, x);
  }

  // Pages: every URL that returned HTML, once each
  const seen = new Set();
  const pages = fetches.filter((f) => f.status === 200 && f.html && !f.alias && f.final && !seen.has(f.final) && seen.add(f.final));
  fs.rmSync(dir(id, 'md'), { recursive: true, force: true });

  const rows = [], linkRows = [], extRows = [], imageRows = [], faqRows = [], ldRows = [], placeRows = [], claimRows = [], chromeCount = new Map(), blockCount = new Map(), pageBlocks = new Map();
  let home = null, i = 0;
  for (const f of pages) {
    const url = f.final;
    const html = readRaw(id, url);
    if (!html) continue;
    const p = page(site, url, html);
    const { r } = p;
    const pathname = new URL(url).pathname;
    r.type = pageType(site, pathname);
    r.status = 'in scope';
    const canon = r.canonical ? normalize(site, r.canonical, url) : null;
    r.canonicalUrl = canon?.url ?? (canon?.offsite ? canon.href : undefined);
    const sameish = (a, b) => a && b && a.replace(/\/$/, '') === b.replace(/\/$/, '');
    if (/noindex/i.test(r.robots ?? '')) { r.status = 'excluded'; r.reason = 'noindex'; }
    else if (r.canonical && !sameish(r.canonicalUrl, url)) {
      // A canonical that names a working page marks this one a duplicate. One that names a missing
      // page (homelane.com's city pages capitalise theirs, which 404s) is the site's bug, not a duplicate.
      const cf = fetchOf.get(r.canonicalUrl);
      const target = cf && byFinal.get(resolve(r.canonicalUrl));
      if (target && target !== url) { r.status = 'excluded'; r.reason = 'canonical points to another page'; }
      else r.canonicalIssue = cf ? `canonical points to a page that returns ${cf.status ?? 'an error'}` : 'canonical points to a page not crawled';
    }
    else if (r.blockedBySite) { r.status = 'excluded'; r.reason = 'site flags it blockPageFromCrawling'; }
    const s = smBy.get(url) ?? smBy.get(url.endsWith('/') ? url.slice(0, -1) : url + '/');
    r.inSitemap = !!s;
    r.lastmod = s?.lastmod;
    r.sitemapImages = s?.images.length ?? 0;
    r.discoveredVia = found.get(url)?.via ?? (s ? 'sitemap' : 'redirect');
    r.bytes = f.bytes;
    r.ms = f.ms;
    r.faqs = p.faqs.length;
    r.faqSchema = p.faqs.filter((x) => x.source === 'schema').length;
    r.faqSchemaHidden = p.faqs.filter((x) => x.source === 'schema' && !x.visible).length;
    r.md = mdPath(url);

    const fm = { url, title: r.title, description: r.description, type: r.type, h1: r.h1s[0], breadcrumb: r.breadcrumb, published: r.published, modified: r.modified, author: r.author, words: r.words, scope: r.status, reason: r.reason };
    const front = Object.entries(fm).filter(([, v]) => v != null && v !== '').map(([k, v]) => `${k}: ${JSON.stringify(v)}`).join('\n');
    const file = dir(id, r.md);
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, `---\n${front}\n---\n\n${p.md}\n`);

    const outs = new Set();
    for (const l of p.links) {
      const to = resolve(l.to);
      if (to === url) continue;
      if (l.area === 'chrome') {
        const k = to + '\u0000' + l.text;
        const c = chromeCount.get(k) ?? { to, text: l.text, pages: 0, last: '' };
        if (c.last !== url) { c.pages++; c.last = url; }
        chromeCount.set(k, c);
      } else linkRows.push({ from: url, to, text: l.text });
      outs.add(to + '\u0000' + l.area);
    }
    r._outs = outs;
    r.linksContent = p.links.filter((l) => l.area === 'content').length;
    r.linksExternal = p.external.length;
    for (const e of p.external) extRows.push({ from: url, host: e.host, to: e.url, text: e.text });
    for (const im of p.images) imageRows.push({ page: url, src: im.src, alt: im.alt });
    for (const q of p.faqs) faqRows.push({ url, type: r.type, ...q });
    if (p.ld.length) ldRows.push({ url, ld: p.ld });
    for (const pl of p.places) placeRows.push({ url, ...pl });
    for (const c of p.claims) claimRows.push({ url, type: r.type, status: r.status, ...c });
    const hs = new Set();
    for (const b of p.blocks) {
      if (hs.has(b.h)) continue;
      hs.add(b.h);
      const c = blockCount.get(b.h) ?? { n: 0, t: b.t, w: b.w };
      c.n++;
      blockCount.set(b.h, c);
    }
    pageBlocks.set(url, p.blocks);
    if (pathname === '/') home = { url, html };
    rows.push(r);
    if (++i % 250 === 0) log(`${i}/${pages.length} pages`);
  }

  // Paragraphs repeated on many pages, and each page's words outside them
  const sharedMin = Math.max(8, Math.round(rows.length * 0.03));
  const shared = new Set([...blockCount].filter(([, c]) => c.n >= sharedMin).map(([h]) => h));
  for (const r of rows) {
    const bs = pageBlocks.get(r.url) ?? [];
    const own = new Set();
    r.uniqueWords = bs.filter((b) => !shared.has(b.h) && !own.has(b.h) && own.add(b.h)).reduce((n, b) => n + b.w, 0);
    r.sharedBlocks = bs.filter((b) => shared.has(b.h)).length;
  }
  // A heading question with the same answer on many pages is a banner ("Confused between styles?"), not an answer
  const qa = new Map();
  for (const f of faqRows.filter((f) => f.source === 'heading')) { const k = norm(f.q) + '|' + norm(f.a).slice(0, 300); qa.set(k, (qa.get(k) ?? 0) + 1); }
  for (const f of faqRows.filter((f) => f.source === 'heading')) if (qa.get(norm(f.q) + '|' + norm(f.a).slice(0, 300)) >= sharedMin) f.template = true;
  const sharedList = [...blockCount].filter(([h]) => shared.has(h)).sort((a, b) => b[1].n - a[1].n);
  fs.writeFileSync(dir(id, 'shared-blocks.md'), `# Paragraphs repeated across ${site.name} pages\n\nOn ${sharedMin} or more of ${rows.length} pages. Each page's "unique words" leave these out.\n\n` + sharedList.map(([, c]) => `- **${c.n} pages**, ${c.w} words: ${c.t.slice(0, 400)}`).join('\n') + '\n');

  // Inlinks and click depth from the homepage
  const byUrl = new Map(rows.map((r) => [r.url, r]));
  for (const r of rows) { r.inlinks = 0; r.inlinksContent = 0; }
  for (const r of rows) {
    const from = new Set();
    for (const k of r._outs) {
      const [to, area] = k.split('\u0000');
      const t = byUrl.get(to);
      if (!t) continue;
      if (!from.has(to)) { t.inlinks++; from.add(to); }
      if (area === 'content') t.inlinksContent++;
    }
  }
  if (home) {
    const q = [home.url];
    byUrl.get(home.url).depth = 0;
    while (q.length) {
      const u = q.shift(), d = byUrl.get(u).depth;
      for (const k of byUrl.get(u)._outs) {
        const t = byUrl.get(k.split('\u0000')[0]);
        if (t && t.depth == null) { t.depth = d + 1; q.push(t.url); }
      }
    }
  }
  for (const r of rows) delete r._outs;

  // Sitemap audit: what each entry led to
  for (const [u, x] of smBy) {
    const f = fetchOf.get(u);
    const fin = resolve(u);
    const r = byUrl.get(fin);
    const d = found.get(u);
    const problems = [];
    if (x.spellings.size) problems.push('listed as ' + [...x.spellings].join(' '));
    if (d?.reason) problems.push('not fetched: ' + d.reason);
    else if (!f) problems.push('not fetched');
    else if (f.error) problems.push('error: ' + f.error);
    else if (f.status !== 200) problems.push('HTTP ' + f.status);
    else if (fin !== u) problems.push('redirects to ' + fin);
    if (r?.status === 'excluded') problems.push(r.reason);
    smAudit.push({ sitemap: [...x.sitemaps].join(' '), loc: u, lastmod: x.lastmod, images: x.images.length, videos: x.videos.length, led_to: fin, problem: problems.join('; ') });
  }
  writeCsv(dir(id, 'sitemap-audit.csv'), smAudit, ['sitemap', 'loc', 'lastmod', 'images', 'videos', 'led_to', 'problem']);

  // Excluded URLs (never fetched) by reason
  const excluded = [...found.values()].filter((d) => d.reason);
  writeCsv(dir(id, 'excluded.csv'), excluded.map((d) => ({ url: d.url, reason: d.reason, via: d.via, first_seen_on: d.from, references: d.refs })), ['url', 'reason', 'via', 'first_seen_on', 'references']);

  // Structure: URL tree, types, templates, menus
  const tree = {};
  for (const r of rows.filter((r) => r.status === 'in scope')) {
    let node = tree;
    for (const seg of new URL(r.url).pathname.split('/').filter(Boolean)) { node[seg] ??= { _n: 0 }; node[seg]._n++; node = node[seg]; }
  }
  const treeLines = [];
  const walk = (node, depth, prefix) => {
    for (const [k, v] of Object.entries(node).filter(([k]) => k !== '_n').sort((a, b) => b[1]._n - a[1]._n)) {
      const kids = Object.keys(v).filter((x) => x !== '_n').length;
      if (depth < 3 && (v._n > 1 || depth === 0)) treeLines.push(`${'  '.repeat(depth)}- ${prefix}/${k}  (${v._n} page${v._n > 1 ? 's' : ''}${kids ? `, ${kids} below` : ''})`);
      if (depth < 2 && v._n > 1) walk(v, depth + 1, prefix + '/' + k);
    }
  };
  walk(tree, 0, '');
  fs.writeFileSync(dir(id, 'tree.md'), `# ${site.name}: URL tree of in-scope pages\n\nThree levels; single pages below the top level are left out. Full list: pages.csv.\n\n${treeLines.join('\n')}\n`);

  const count = (arr, k) => Object.fromEntries(Object.entries(arr.reduce((m, x) => ((m[x[k] ?? '(none)'] = (m[x[k] ?? '(none)'] ?? 0) + 1), m), {})).sort((a, b) => b[1] - a[1]));
  const menus = {};
  if (home) {
    const $ = cheerio.load(home.html);
    const linkOf = (a) => ({ text: clean($(a).text() || $(a).attr('aria-label') || ''), href: normalize(site, $(a).attr('href'), home.url)?.url ?? $(a).attr('href') });
    const uniq = (xs) => { const s = new Set(); return xs.filter((x) => x.text && !s.has(x.text + x.href) && s.add(x.text + x.href)); };
    menus.header = uniq($('header a[href], nav a[href]').filter((_, a) => !$(a).closest('footer').length).map((_, a) => linkOf(a)).get());
    const groups = [];
    let g = { heading: '', links: [] };
    $('footer').find('*').each((_, e) => {
      const el = $(e);
      if (/^h[2-6]$/.test(e.tagName) || (/title|heading|head/i.test(el.attr('class') ?? '') && !el.find('a').length && clean(el.text()).length < 60 && clean(el.text()))) {
        if (g.links.length) groups.push(g);
        g = { heading: clean(el.text()), links: [] };
      } else if (e.tagName === 'a' && el.attr('href')) g.links.push(linkOf(e));
    });
    if (g.links.length) groups.push(g);
    menus.footer = groups.map((x) => ({ heading: x.heading, links: uniq(x.links) }));
  }
  const sitewide = [...chromeCount.values()].filter((c) => c.pages >= Math.max(3, rows.length * 0.05)).sort((a, b) => b.pages - a.pages);
  writeCsv(dir(id, 'sitewide-links.csv'), sitewide.map((c) => ({ to: c.to, text: c.text, pages: c.pages })), ['to', 'text', 'pages']);

  const inScope = rows.filter((r) => r.status === 'in scope');
  writeJson(dir(id, 'structure.json'), { site: site.name, origin: site.origin, types: count(inScope, 'type'), templates: count(inScope, 'template'), tree, menus });

  // Pages
  writeJsonl(dir(id, 'pages.jsonl'), rows);
  writeCsv(dir(id, 'pages.csv'), rows.map((r) => ({ ...r, h1: r.h1s[0], h1_count: r.h1s.length, headings: r.headings.length, h2s: r.headings.filter((h) => h.l === 2).map((h) => h.t).slice(0, 12), schema: r.schema, breadcrumb: r.breadcrumb, rating: r.rating ? `${r.rating.value} (${r.rating.count})` : '' })),
    ['url', 'type', 'template', 'status', 'reason', 'title', 'description', 'h1', 'h1_count', 'headings', 'h2s', 'words', 'uniqueWords', 'sharedBlocks', 'faqs', 'faqSchema', 'faqSchemaHidden', 'schema', 'ldErrors', 'breadcrumb', 'rating', 'published', 'modified', 'author', 'depth', 'inlinks', 'inlinksContent', 'linksContent', 'linksExternal', 'images', 'imagesNoAlt', 'inSitemap', 'lastmod', 'discoveredVia', 'canonicalUrl', 'canonicalIssue', 'robots', 'bytes', 'ms', 'md']);
  writeCsv(dir(id, 'links.csv'), linkRows, ['from', 'to', 'text']);
  writeCsv(dir(id, 'external-links.csv'), extRows, ['from', 'host', 'to', 'text']);
  writeCsv(dir(id, 'images.csv'), imageRows, ['page', 'src', 'alt']);
  writeJsonl(dir(id, 'faqs.jsonl'), faqRows);
  writeJsonl(dir(id, 'jsonld.jsonl'), ldRows);
  writeJsonl(dir(id, 'places.jsonl'), placeRows);
  // One row a studio or office, however many pages carry it, with every version of its details
  const studios = new Map();
  for (const p of placeRows) {
    const k = (p.name + '|' + p.address).toLowerCase().replace(/[^a-z0-9|]+/g, '');
    const x = studios.get(k) ?? { name: p.name, type: p.type, address: p.address, telephone: new Set(), hours: new Set(), geo: new Set(), pages: new Set() };
    if (p.telephone) x.telephone.add(String(p.telephone));
    if (p.hours) x.hours.add(JSON.stringify(p.hours).replace(/"@type":"OpeningHoursSpecification",?/g, ''));
    if (p.geo) x.geo.add(p.geo.join(','));
    x.pages.add(p.url);
    studios.set(k, x);
  }
  writeCsv(dir(id, 'studios.csv'), [...studios.values()].sort((a, b) => a.name.localeCompare(b.name)).map((x) => ({ name: x.name, type: x.type, address: x.address, telephone: [...x.telephone], hours: [...x.hours], geo: [...x.geo], pages: x.pages.size, example: [...x.pages][0] })), ['name', 'type', 'address', 'telephone', 'hours', 'geo', 'pages', 'example']);
  writeJsonl(dir(id, 'claims.jsonl'), claimRows);

  // Summary for report.mjs
  const notInSitemap = inScope.filter((r) => !r.inSitemap);
  const orphans = inScope.filter((r) => !r.inlinks && new URL(r.url).pathname !== '/');
  const factValues = {};
  for (const c of claimRows.filter((c) => c.status === 'in scope' && c.fact !== 'price')) {
    const m = (factValues[c.fact] ??= {});
    const v = (m[c.value] ??= { pages: new Set(), example: c.text, url: c.url });
    v.pages.add(c.url);
  }
  // Prices by home size: each distinct way a price is stated, and on how many pages
  const prices = {};
  for (const c of claimRows.filter((c) => c.status === 'in scope' && c.fact === 'price')) {
    const b = c.text.match(/\b([1-5])\s*-?\s*bhk\b/i);
    if (!b) continue;
    const m = (prices[b[1] + 'BHK'] ??= {});
    const k = c.value.toLowerCase().replace(/\s+/g, ' ');
    const v = (m[k] ??= { value: c.value, pages: new Set(), example: c.text, url: c.url });
    v.pages.add(c.url);
  }
  const summary = {
    site: site.name, id, origin: site.origin, extractedAt: new Date().toISOString(), crawl: { finishedAt: crawl.finishedAt, seconds: crawl.seconds, urlsSeen: crawl.urlsSeen, sitemaps: crawl.sitemaps, offsiteHosts: crawl.offsiteHosts, robots: crawl.robots },
    pages: rows.length, inScope: inScope.length,
    excludedPages: count(rows.filter((r) => r.status === 'excluded'), 'reason'),
    notFetched: count(excluded, 'reason'),
    fetchProblems: count(fetches.filter((f) => f.error || (f.status && f.status !== 200 && !(f.status >= 300 && f.status < 400))).map((f) => ({ k: (f.error ? 'error' : 'HTTP ' + f.status) + ({ canonical: ', a canonical target', link: ', a linked page', sitemap: ', a sitemap entry', redirect: ', a redirect target' }[found.get(f.url)?.via] ?? '') })), 'k'),
    redirects: fetches.filter((f) => f.redirects?.length).length,
    // should always be 0: every URL fetched, including redirect hops, was allowed by robots.txt
    robotsViolations: fetches.flatMap((f) => { const hops = (f.redirects ?? []).map((r) => r.to); if (/robots|offsite/.test(f.reason ?? '') || f.offsite) hops.pop(); return [f.url, ...hops]; }).filter((u) => { const n = normalize(site, u, site.origin); return n?.url && !robots.allowed(new URL(n.url).pathname); }).length,
    types: count(inScope, 'type'), templates: count(inScope, 'template'),
    wordsByType: Object.fromEntries(Object.keys(count(inScope, 'type')).map((t) => { const xs = inScope.filter((r) => r.type === t); return [t, { pages: xs.length, words: xs.reduce((n, r) => n + r.words, 0), unique: xs.reduce((n, r) => n + r.uniqueWords, 0) }]; })),
    words: inScope.reduce((n, r) => n + r.words, 0), uniqueWords: inScope.reduce((n, r) => n + r.uniqueWords, 0),
    faqs: { banners: faqRows.filter((f) => f.template).length, total: faqRows.filter((f) => !f.template && byUrl.get(f.url)?.status === 'in scope').length, schema: faqRows.filter((f) => f.source === 'schema' && byUrl.get(f.url)?.status === 'in scope').length, pagesWithSchema: inScope.filter((r) => r.faqSchema).length, hiddenSchema: inScope.reduce((n, r) => n + r.faqSchemaHidden, 0) },
    schema: Object.fromEntries(Object.entries(inScope.flatMap((r) => r.schema).reduce((m, t) => ((m[t] = (m[t] ?? 0) + 1), m), {})).sort((a, b) => b[1] - a[1]).slice(0, 25)),
    issues: {
      'no meta description': inScope.filter((r) => !r.description).length,
      'no H1': inScope.filter((r) => !r.h1s.length).length,
      'more than one H1': inScope.filter((r) => r.h1s.length > 1).length,
      'duplicate titles': Object.values(inScope.reduce((m, r) => ((m[r.title] = (m[r.title] ?? 0) + 1), m), {})).filter((n) => n > 1).reduce((a, b) => a + b, 0),
      'thin (under 300 own words)': inScope.filter((r) => r.uniqueWords < 300 && !['gallery', 'gallery category', 'blog home', 'blog category', 'blog archive', 'city index', 'calculator', 'legal'].includes(r.type)).length,
      'no structured data': inScope.filter((r) => !r.schema.length).length,
      'broken structured data': inScope.filter((r) => r.ldErrors).length,
      'canonical points to a missing page': inScope.filter((r) => r.canonicalIssue).length,
      'FAQ schema not on the page': inScope.filter((r) => r.faqSchemaHidden).length,
      'images without alt text': inScope.reduce((n, r) => n + r.imagesNoAlt, 0),
      'links to a test server': inScope.filter((r) => r.testServers?.length).length,
      'links that look like spam': new Set(extRows.filter(spammy).map((e) => e.from)).size,
      'not in the sitemap': notInSitemap.length,
      'no internal links to it': orphans.length,
      'more than 3 clicks from home': inScope.filter((r) => (r.depth ?? 99) > 3).length,
      'sitemap entries with a problem': smAudit.filter((x) => x.problem).length,
    },
    examples: {
      notInSitemap: notInSitemap.slice(0, 15).map((r) => r.url),
      orphans: orphans.slice(0, 15).map((r) => r.url),
      sitemapProblems: Object.entries(smAudit.filter((x) => x.problem).reduce((m, x) => { const k = x.problem.replace(/https?:\/\/\S+/g, '…').slice(0, 80); (m[k] ??= []).push(x.loc || x.sitemap); return m; }, {})).map(([k, v]) => ({ problem: k, count: v.length, examples: v.slice(0, 3) })).sort((a, b) => b.count - a.count).slice(0, 12),
      unclassified: inScope.filter((r) => r.type === 'page').map((r) => r.url).slice(0, 80),
      excludedPages: rows.filter((r) => r.status === 'excluded').slice(0, 25).map((r) => ({ url: r.url, reason: r.reason })),
      canonicalIssues: inScope.filter((r) => r.canonicalIssue).slice(0, 10).map((r) => ({ url: r.url, canonical: r.canonical, issue: r.canonicalIssue })),
      testServers: Object.entries(inScope.reduce((m, r) => { for (const h of r.testServers ?? []) m[h] = (m[h] ?? 0) + 1; return m; }, {})).map(([host, pages]) => ({ host, pages, example: inScope.find((r) => r.testServers?.includes(host)).url })),
      spam: extRows.filter(spammy).map((e) => ({ from: e.from, to: e.to, text: e.text })),
      hiddenFaqs: faqRows.filter((f) => f.source === 'schema' && !f.visible && byUrl.get(f.url)?.status === 'in scope').slice(0, 10).map((f) => ({ url: f.url, q: f.q })),
    },
    facts: Object.fromEntries(Object.entries(factValues).map(([k, m]) => [k, Object.entries(m).map(([v, x]) => ({ value: Number(v), pages: x.pages.size, example: x.example, url: x.url })).sort((a, b) => b.pages - a.pages).slice(0, 12)])),
    prices: Object.fromEntries(Object.entries(prices).sort().map(([k, m]) => [k, { distinct: Object.keys(m).length, top: Object.values(m).map((x) => ({ value: x.value, pages: x.pages.size, example: x.example, url: x.url })).sort((a, b) => b.pages - a.pages).slice(0, 8) }])),
    places: placeRows.length, studios: studios.size, menus: { header: menus.header?.length ?? 0, footerGroups: menus.footer?.length ?? 0 },
    sharedBlocks: sharedList.length, mdFiles: rows.length,
    externalHosts: Object.fromEntries(Object.entries(extRows.reduce((m, e) => ((m[e.host] = (m[e.host] ?? 0) + 1), m), {})).sort((a, b) => b[1] - a[1]).slice(0, 20)),
  };
  writeJson(dir(id, 'summary.json'), summary);
  log(`${rows.length} pages (${inScope.length} in scope), ${faqRows.length} Q&As, ${claimRows.length} claims, ${imageRows.length} images in ${Math.round((Date.now() - t0) / 1000)} s`);
}

for (const id of siteIds(o)) extractSite(id);
