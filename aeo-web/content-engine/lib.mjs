// Shared helpers for crawl.mjs, extract.mjs and report.mjs.
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

export const ROOT = path.dirname(fileURLToPath(import.meta.url));
export const SITES = JSON.parse(fs.readFileSync(path.join(ROOT, 'sites.json'), 'utf8'));
// An honest name, so the sites' own logs show what this is. Never dressed up as a browser.
export const UA = 'HL-Content-Inventory/1.0 (internal content inventory of HomeLane group sites)';

export const dir = (id, ...p) => path.join(ROOT, 'data', id, ...p);

export function args() {
  const a = process.argv.slice(2), o = { _: [] };
  for (let i = 0; i < a.length; i++) {
    if (a[i].startsWith('--')) {
      const [k, v] = a[i].slice(2).split('=');
      o[k] = v ?? (a[i + 1] && !a[i + 1].startsWith('--') ? a[++i] : true);
    } else o._.push(a[i]);
  }
  return o;
}

export function siteIds(o) {
  const want = o.site && o.site !== 'all' ? String(o.site).split(',') : Object.keys(SITES);
  for (const id of want) if (!SITES[id]) throw new Error(`Unknown site ${id}. Known: ${Object.keys(SITES).join(', ')}`);
  return want;
}

export const sha1 = (s) => crypto.createHash('sha1').update(s).digest('hex');

export function rawFile(id, url) {
  const h = sha1(url);
  return dir(id, 'raw', h.slice(0, 2), h + '.html.gz');
}
export function writeRaw(id, url, html) {
  const f = rawFile(id, url);
  fs.mkdirSync(path.dirname(f), { recursive: true });
  fs.writeFileSync(f, zlib.gzipSync(html));
  return path.relative(dir(id), f);
}
export function readRaw(id, url) {
  const f = rawFile(id, url);
  return fs.existsSync(f) ? zlib.gunzipSync(fs.readFileSync(f)).toString('utf8') : null;
}

export function readJsonl(f) {
  if (!fs.existsSync(f)) return [];
  return fs.readFileSync(f, 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l));
}
export function writeJsonl(f, rows) {
  fs.mkdirSync(path.dirname(f), { recursive: true });
  fs.writeFileSync(f, rows.map((r) => JSON.stringify(r)).join('\n') + (rows.length ? '\n' : ''));
}
export function writeJson(f, v) {
  fs.mkdirSync(path.dirname(f), { recursive: true });
  fs.writeFileSync(f, JSON.stringify(v, null, 2) + '\n');
}
const cell = (v) => {
  const s = v == null ? '' : Array.isArray(v) ? v.join(' | ') : String(v);
  return /[",\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
};
export function writeCsv(f, rows, cols) {
  cols ??= rows.length ? Object.keys(rows[0]) : [];
  fs.mkdirSync(path.dirname(f), { recursive: true });
  fs.writeFileSync(f, [cols.join(','), ...rows.map((r) => cols.map((c) => cell(r[c])).join(','))].join('\n') + '\n');
}

// One spelling per page: https, the site's main host, no #fragment and no ?query.
// Returns null for mailto:, tel:, javascript: and the like.
export function normalize(site, href, base) {
  let u;
  try { u = new URL(String(href).trim(), base); } catch { return null; }
  if (!/^https?:$/.test(u.protocol)) return null;
  const host = u.host.toLowerCase();
  if (!site.hosts.includes(host)) return { offsite: host, href: u.href };
  const main = new URL(site.origin);
  const hadQuery = u.search.length > 1;
  const pathname = u.pathname.replace(/\/{2,}/g, '/') || '/';
  return { url: main.origin + pathname, hadQuery, query: hadQuery ? u.search : '' };
}

export function skipReason(site, pathname) {
  for (const s of site._skip ??= site.skip.map((x) => ({ re: new RegExp(x.re, 'i'), reason: x.reason }))) {
    if (s.re.test(pathname)) return s.reason;
  }
  return null;
}

export function pageType(site, pathname) {
  for (const t of site._types ??= site.types.map((x) => ({ re: new RegExp(x.re, 'i'), type: x.type }))) {
    if (t.re.test(pathname)) return t.type;
  }
  return 'page';
}

// robots.txt: the group for our agent, else "*". Longest matching rule wins; on a tie, Allow wins.
export class Robots {
  constructor(txt = '', agent = 'hl-content-inventory') {
    this.sitemaps = [];
    const groups = [];
    let cur = null, lastWasAgent = false;
    for (const raw of txt.split(/\r?\n/)) {
      const line = raw.replace(/#.*/, '').trim();
      const m = line.match(/^([A-Za-z-]+)\s*:\s*(.*)$/);
      if (!m) continue;
      const key = m[1].toLowerCase(), val = m[2].trim();
      if (key === 'sitemap') { this.sitemaps.push(val); continue; }
      if (key === 'user-agent') {
        if (!lastWasAgent) groups.push(cur = { agents: [], rules: [] });
        cur.agents.push(val.toLowerCase());
        lastWasAgent = true;
        continue;
      }
      lastWasAgent = false;
      if (!cur) continue;
      if (key === 'allow' || key === 'disallow') {
        if (!val) continue;
        cur.rules.push({ allow: key === 'allow', len: val.length, re: new RegExp('^' + val.replace(/[.+?^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*').replace(/\\\$$/, '$')) });
      }
      if (key === 'crawl-delay') cur.delay = Number(val);
    }
    this.group = groups.find((g) => g.agents.some((a) => a !== '*' && agent.includes(a))) ?? groups.find((g) => g.agents.includes('*')) ?? { rules: [] };
    this.delay = this.group.delay || 0;
  }
  allowed(pathAndQuery) {
    let best = null;
    for (const r of this.group.rules) {
      if (r.re.test(pathAndQuery) && (!best || r.len > best.len || (r.len === best.len && r.allow))) best = r;
    }
    return !best || best.allow;
  }
  rule(pathAndQuery) {
    let best = null;
    for (const r of this.group.rules) if (r.re.test(pathAndQuery) && (!best || r.len > best.len)) best = r;
    return best && !best.allow ? best.re.source : null;
  }
}

const ENT = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" };
export const unxml = (s = '') => s.replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1').replace(/&(#x?[0-9a-f]+|\w+);/gi, (m, e) => e[0] === '#' ? String.fromCodePoint(e[1].toLowerCase() === 'x' ? parseInt(e.slice(2), 16) : Number(e.slice(1))) : ENT[e] ?? m).trim();

// Minimal sitemap parser: an index lists child sitemaps; a urlset lists pages, with optional images and videos.
export function parseSitemap(xml) {
  const tag = (s, t) => { const m = s.match(new RegExp(`<${t}[^>]*>([\\s\\S]*?)</${t}>`, 'i')); return m ? unxml(m[1]) : undefined; };
  if (/<sitemapindex/i.test(xml)) {
    return { index: [...xml.matchAll(/<sitemap>([\s\S]*?)<\/sitemap>/gi)].map((m) => ({ loc: tag(m[1], 'loc'), lastmod: tag(m[1], 'lastmod') })) };
  }
  const urls = [...xml.matchAll(/<url>([\s\S]*?)<\/url>/gi)].map((m) => {
    const b = m[1];
    return {
      loc: tag(b, 'loc'),
      lastmod: tag(b, 'lastmod'),
      changefreq: tag(b, 'changefreq'),
      priority: tag(b, 'priority'),
      images: [...b.matchAll(/<image:image>([\s\S]*?)<\/image:image>/gi)].map((i) => ({ loc: tag(i[1], 'image:loc'), title: tag(i[1], 'image:title'), caption: tag(i[1], 'image:caption') })),
      videos: [...b.matchAll(/<video:video>([\s\S]*?)<\/video:video>/gi)].map((v) => ({ title: tag(v[1], 'video:title'), description: tag(v[1], 'video:description'), content: tag(v[1], 'video:content_loc'), player: tag(v[1], 'video:player_loc'), thumbnail: tag(v[1], 'video:thumbnail_loc') })),
    };
  });
  return { urls };
}

export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
