// Downloads a site end to end: robots.txt, every sitemap, and every page reachable from the
// sitemaps and from links, on the site's own hosts only. Obeys robots.txt (which is where both
// sites rule out their landing and paid pages) and paces itself.
//
//   node crawl.mjs                      both sites; resumes, refetching pages older than 24 h
//   node crawl.mjs --site homelane      one site
//   node crawl.mjs --refresh            refetch everything (conditional requests, so unchanged pages are cheap)
//   node crawl.mjs --max 50             stop after 50 pages a site (a quick trial)
//
// Writes data/<site>/: robots.txt, sitemaps/*.xml, sitemap.jsonl, fetch.jsonl, discovered.jsonl,
// crawl.json and raw/ (each page's HTML, gzipped).
import fs from 'node:fs';
import path from 'node:path';
import * as cheerio from 'cheerio';
import { SITES, UA, dir, args, siteIds, normalize, skipReason, Robots, parseSitemap, readJsonl, writeJsonl, writeJson, writeRaw, rawFile, readRaw, sleep } from './lib.mjs';

const o = args();
const MAX = Number(o.max ?? 25000);
const WORKERS = Number(o.workers ?? 3);
const GAP = Number(o.gap ?? 250); // ms each worker waits between requests
const MAX_AGE = o.refresh ? 0 : Number(o['max-age-hours'] ?? 24) * 3600e3;

async function get(url, headers = {}, tries = 4) {
  for (let i = 0; ; i++) {
    try {
      const res = await fetch(url, { redirect: 'manual', headers: { 'user-agent': UA, accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.5', ...headers }, signal: AbortSignal.timeout(45000) });
      if ((res.status === 429 || res.status >= 500) && i < tries - 1) {
        const wait = Math.min(60, Number(res.headers.get('retry-after')) || [2, 8, 20][i] || 20);
        await res.arrayBuffer().catch(() => {});
        await sleep(wait * 1000);
        continue;
      }
      return res;
    } catch (e) {
      if (i >= tries - 1) throw e;
      await sleep([2, 8, 20][i] * 1000);
    }
  }
}

async function crawlSite(id) {
  const site = SITES[id];
  const t0 = Date.now();
  fs.mkdirSync(dir(id, 'sitemaps'), { recursive: true });
  const log = (...a) => console.log(`[${id}]`, ...a);

  // robots.txt
  const robotsRes = await get(site.origin + '/robots.txt');
  const robotsTxt = robotsRes.ok ? await robotsRes.text() : '';
  fs.writeFileSync(dir(id, 'robots.txt'), robotsTxt);
  const robots = new Robots(robotsTxt);
  const gap = Math.max(GAP, robots.delay * 1000);

  // sitemaps, following indexes
  const smQueue = [...new Set([...robots.sitemaps, ...(site.sitemaps ?? [])])];
  const smSeen = new Set(), smRows = [], smFiles = [];
  while (smQueue.length) {
    const loc = smQueue.shift();
    if (smSeen.has(loc)) continue;
    smSeen.add(loc);
    const res = await get(loc);
    let body = Buffer.from(await res.arrayBuffer());
    if (loc.endsWith('.gz') && body[0] === 0x1f) body = (await import('node:zlib')).gunzipSync(body);
    const xml = body.toString('utf8');
    const name = new URL(loc).pathname.replace(/^\/+/, '').replace(/[^\w.-]+/g, '_') || 'sitemap.xml';
    fs.writeFileSync(dir(id, 'sitemaps', name), xml);
    const parsed = parseSitemap(xml);
    smFiles.push({ loc, status: res.status, bytes: body.length, file: 'sitemaps/' + name, children: parsed.index?.length ?? 0, urls: parsed.urls?.length ?? 0 });
    if (parsed.index) smQueue.push(...parsed.index.map((x) => x.loc).filter(Boolean));
    else for (const u of parsed.urls) smRows.push({ ...u, sitemap: name });
  }
  writeJsonl(dir(id, 'sitemap.jsonl'), smRows);
  log(`sitemaps: ${smFiles.length} files, ${smRows.length} entries`);

  // what we fetched before, for resuming and for conditional requests
  const prev = new Map(readJsonl(dir(id, 'fetch.jsonl')).map((r) => [r.url, r]));
  const out = fs.createWriteStream(dir(id, 'fetch.jsonl.new'));
  const found = new Map(); // url -> {url, via, from, refs, reason, query}
  const offsite = new Map(); // host -> count
  const queue = [];
  const done = new Set(); // final URLs already stored
  let fetched = 0, cached = 0, capped = 0, queued = 0;

  const consider = (href, base, via, from) => {
    const n = normalize(site, href, base);
    if (!n) return null;
    if (n.offsite) { offsite.set(n.offsite, (offsite.get(n.offsite) ?? 0) + 1); return null; }
    const hit = found.get(n.url);
    if (hit) { hit.refs++; if (n.hadQuery) hit.queries = (hit.queries ?? 0) + 1; return n.url; }
    const p = new URL(n.url).pathname;
    let reason = skipReason(site, p);
    if (!reason && !robots.allowed(p)) reason = 'robots.txt: ' + robots.rule(p);
    const rec = { url: n.url, via, from, refs: 1, reason, queries: n.hadQuery ? 1 : 0 };
    found.set(n.url, rec);
    if (!reason) {
      if (queued >= MAX) { rec.reason = 'over the page cap'; capped++; }
      else { queued++; queue.push(n.url); }
    }
    return n.url;
  };

  for (const s of site.start) consider(s, site.origin, 'start', null);
  for (const r of smRows) if (r.loc) consider(r.loc, site.origin, 'sitemap', r.sitemap);

  const linksOf = (html, base) => {
    const $ = cheerio.load(html);
    const robotsMeta = ($('meta[name="robots"]').attr('content') ?? '').toLowerCase();
    if (robotsMeta.includes('nofollow')) return;
    $('a[href]').each((_, a) => { consider($(a).attr('href'), base, 'link', base); });
    const canon = $('link[rel="canonical"]').attr('href');
    if (canon) consider(canon, base, 'canonical', base);
  };

  async function fetchOne(url) {
    const old = prev.get(url);
    const fresh = old && Date.now() - Date.parse(old.at) < MAX_AGE;
    if (fresh && (old.status !== 200 || fs.existsSync(rawFile(id, old.final)))) {
      cached++;
      out.write(JSON.stringify(old) + '\n');
      if (old.final) done.add(old.final);
      if (old.status === 200 && old.html) linksOf(readRaw(id, old.final), old.final);
      if (old.final && old.final !== url) consider(old.final, site.origin, 'redirect', url);
      return;
    }
    const rec = { url, at: new Date().toISOString(), redirects: [] };
    let cur = url;
    try {
      for (let hop = 0; ; hop++) {
        const cond = {};
        const prior = prev.get(cur);
        if (prior?.status === 200 && fs.existsSync(rawFile(id, cur))) {
          if (prior.etag) cond['if-none-match'] = prior.etag;
          if (prior.lastModified) cond['if-modified-since'] = prior.lastModified;
        }
        const t = Date.now();
        const res = await get(cur, cond);
        rec.ms = Date.now() - t;
        if ([301, 302, 303, 307, 308].includes(res.status) && hop < 6) {
          await res.arrayBuffer().catch(() => {});
          const to = new URL(res.headers.get('location') ?? '/', cur).href;
          rec.redirects.push({ from: cur, status: res.status, to });
          const n = normalize(site, to, cur);
          if (!n || n.offsite) { rec.status = res.status; rec.final = to; rec.offsite = true; break; }
          const p = new URL(n.url).pathname;
          if (!robots.allowed(p)) { rec.status = res.status; rec.final = n.url; rec.reason = 'redirects to a robots.txt-blocked page'; break; }
          if (n.url === cur) { rec.status = res.status; rec.final = n.url; rec.reason = 'redirect loop'; break; }
          cur = n.url;
          if (done.has(cur)) { rec.status = 200; rec.final = cur; rec.alias = true; break; }
          continue;
        }
        rec.status = res.status;
        rec.final = cur;
        rec.type = res.headers.get('content-type') ?? '';
        rec.etag = res.headers.get('etag') ?? undefined;
        rec.lastModified = res.headers.get('last-modified') ?? undefined;
        if (res.status === 304) {
          rec.status = 200; rec.notModified = true; rec.html = true;
          await res.arrayBuffer().catch(() => {});
          done.add(cur);
          linksOf(readRaw(id, cur), cur);
          break;
        }
        if (res.status === 200 && /html/i.test(rec.type)) {
          const html = await res.text();
          rec.bytes = Buffer.byteLength(html);
          rec.html = true;
          rec.file = writeRaw(id, cur, html);
          done.add(cur);
          linksOf(html, cur);
        } else {
          await res.arrayBuffer().catch(() => {});
        }
        break;
      }
    } catch (e) {
      rec.error = String(e.message ?? e).slice(0, 200);
    }
    if (rec.final && rec.final !== url) consider(rec.final, site.origin, 'redirect', url);
    fetched++;
    out.write(JSON.stringify(rec) + '\n');
  }

  let active = 0;
  const report = setInterval(() => log(`${fetched} fetched, ${cached} reused, ${queue.length} queued, ${found.size} URLs seen, ${Math.round((Date.now() - t0) / 1000)} s`), 15000);
  await Promise.all(Array.from({ length: WORKERS }, async () => {
    for (;;) {
      const url = queue.shift();
      if (!url) {
        if (!active) return;
        await sleep(300);
        continue;
      }
      if (done.has(url)) continue;
      active++;
      try { await fetchOne(url); } finally { active--; }
      await sleep(gap);
    }
  }));
  clearInterval(report);
  out.end();
  await new Promise((r) => out.on('close', r));
  fs.renameSync(dir(id, 'fetch.jsonl.new'), dir(id, 'fetch.jsonl'));

  writeJsonl(dir(id, 'discovered.jsonl'), [...found.values()]);
  const summary = {
    site: id, origin: site.origin, startedAt: new Date(t0).toISOString(), finishedAt: new Date().toISOString(),
    seconds: Math.round((Date.now() - t0) / 1000), fetched, reused: cached, urlsSeen: found.size, capped,
    sitemaps: smFiles, sitemapEntries: smRows.length,
    offsiteHosts: Object.fromEntries([...offsite].sort((a, b) => b[1] - a[1])),
    robots: { delay: robots.delay, rules: robots.group.rules.map((r) => (r.allow ? 'Allow ' : 'Disallow ') + r.re.source) },
  };
  writeJson(dir(id, 'crawl.json'), summary);
  log(`done: ${fetched} fetched, ${cached} reused, ${found.size} URLs seen in ${summary.seconds} s`);
}

const ids = siteIds(o);
await Promise.all(ids.map((id) => crawlSite(id).catch((e) => { console.error(`[${id}] failed:`, e); process.exitCode = 1; })));
