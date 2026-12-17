// Catalogue Consolidation: which maker a laminate is from, and how that maker's website finds its picture by code.
// A laminate's maker comes from Nucleus's Make field; where Nucleus records none, from the shape of its code. Each
// maker's resolve(p, fetch) returns { image, alt, page, closeness } or null, reading public pages only, after the site's
// robots.txt allows the path (checked once per site). From research on 28 Nov 2026:
//   Stylam: search by the bare number returns the décor's page; its picture is the page's hi-res link
//   Airolam: the picture's address is built from the bare number (the site shows no names: check by eye)
//   Heritage: its media library, searched by number; the sheet picture ends "-<code>-L"
//   Archidply: its sitemap lists /laminate-designs/<code>-<name>; the page links its picture
//   Merino: not fetched. Its site blocks automated access and its robots.txt asks AI crawlers not to
//   VIR / Rushil (PDF catalogues only), Design Tree and Olivia (no official site): not fetched

/** a code without its finish suffix: "21091 MR+" -> "21091", "55793SF" -> "55793", "1017 SD" -> "1017" */
export const baseCode = (code) => String(code ?? '').toUpperCase().replace(/\s+/g, ' ').trim().replace(/[\s-]*(MR\+|SF|SD|HGL|HG|VL|SMT|PHG|SM|MR|PU|LM|RH|NT|TX|GL|SU|MT|DH|HGP|SMR)$/i, '').trim();
const num = (code) => baseCode(code).replace(/\D/g, '');
const words = (s) => new Set(String(s ?? '').toLowerCase().split(/[^a-z]+/).filter((w) => w.length > 2 && !['the', 'and', 'high', 'gloss', 'suede', 'matt'].includes(w)));
const nameMatches = (a, b) => { const A = words(a), B = words(b); return [...A].some((w) => B.has(w)); };
const abs = (base, u) => new URL(u.replace(/&amp;/g, '&'), base).href;

// ---------- robots.txt, once per site: the paths disallowed for every client
const robots = new Map();
export async function allowed(url, fetch) {
  const u = new URL(url);
  if (!robots.has(u.host)) {
    let rules = [];
    try {
      const r = await fetch(`${u.protocol}//${u.host}/robots.txt`, { accept: 'text/plain' });
      if (r.ok) { let on = false; for (const line of (await r.text()).split(/\r?\n/)) { const [k, ...v] = line.split(':'); const key = k.trim().toLowerCase(), val = v.join(':').trim(); if (key === 'user-agent') on = val === '*'; else if (on && key === 'disallow' && val) rules.push(val); } }
    } catch {}
    robots.set(u.host, rules);
  }
  return !robots.get(u.host).some((rule) => u.pathname.startsWith(rule));
}

const sitemaps = new Map();
async function sitemapUrls(url, fetch) {
  if (!sitemaps.has(url)) { const r = await fetch(url, { accept: 'application/xml' }); sitemaps.set(url, r.ok ? [...(await r.text()).matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1]) : []); }
  return sitemaps.get(url);
}

export const MAKERS = [
  { key: 'stylam', name: 'Stylam', makes: [/stylam/i], codes: [],
    async resolve(p, fetch) {
      const n = num(p.code); if (!n) return null;
      const url = `https://stylam.com/product/searching?search=${n}`;
      if (!(await allowed(url, fetch))) return null;
      const r = await fetch(url, { accept: 'text/html' }); if (!r.ok) return null;
      const html = await r.text();
      if (/<title>[^<]*Search Products/i.test(html) || html.length < 9000) return null;
      const hi = html.match(/<a[^>]*class="[^"]*btnHiResDec[^"]*"[^>]*href="([^"]+)"/i) ?? html.match(/<a[^>]*href="([^"]+)"[^>]*class="[^"]*btnHiResDec/i);
      const png = html.match(/["'](\/public\/uploads\/[^"']+\.png)["']/i);
      if (!hi && !png) return null;
      const title = html.match(/<title>([^<]+)<\/title>/i)?.[1] ?? '';
      return { image: abs(r.url, png ? png[1] : hi[1]), alt: hi && png ? abs(r.url, hi[1]) : null, page: r.url,
        closeness: nameMatches(p.name, title) ? "this shade: its number and name on Stylam's site" : `by its number on Stylam's site, where it is "${title.split('|')[0].trim()}": check by eye` };
    } },
  { key: 'airolam', name: 'Airolam', makes: [/airolam/i], codes: [],
    async resolve(p, fetch) {
      const n = num(p.code); if (!n) return null;
      const url = `https://www.airolam.com/assets/images/productdetail/${n}.jpg`;
      if (!(await allowed(url, fetch))) return null;
      return { image: url, page: `https://www.airolam.com/product-details/${n}`, closeness: "by its number on Airolam's site, which shows no names: check by eye" };
    } },
  { key: 'heritage', name: 'Heritage', makes: [/heritage/i], codes: [],
    async resolve(p, fetch) {
      const n = num(p.code); if (!n) return null;
      const url = `https://heritagesurfaces.com/wp-json/wp/v2/media?search=${n}&_fields=source_url&per_page=50`;
      if (!(await allowed(url, fetch))) return null;
      const r = await fetch(url, { accept: 'application/json' }); if (!r.ok) return null;
      let list = []; try { list = (await r.json()).map((x) => x.source_url).filter(Boolean); } catch { return null; }
      const sheets = list.filter((u) => new RegExp(`-${n}-L\\.(jpe?g|png)$`, 'i').test(u));
      const gloss = /HG/i.test(p.code), pick = sheets.filter((u) => /\/HG-/i.test(u) === gloss);
      const named = (pick.length ? pick : sheets).filter((u) => nameMatches(p.name, u));
      const img = named[0] ?? (pick.length === 1 ? pick[0] : sheets.length === 1 ? sheets[0] : null);
      return img ? { image: img, page: null, closeness: named[0] ? "this shade: its number and name on Heritage's site" : "by its number on Heritage's site: check by eye" } : null;
    } },
  { key: 'archid', name: 'Archidply', makes: [/archid/i], codes: [],
    async resolve(p, fetch) {
      const n = num(p.code); if (!n) return null;
      const sm = 'https://www.archidply.com/sitemap.xml';
      if (!(await allowed(sm, fetch))) return null;
      const page = (await sitemapUrls(sm, fetch)).find((u) => new RegExp(`/laminate-designs/${n}-[a-z0-9-]+/?$`, 'i').test(u));
      if (!page || !(await allowed(page, fetch))) return null;
      const r = await fetch(page, { accept: 'text/html' }); if (!r.ok) return null;
      const dl = (await r.text()).match(/["'](\/laminate-designs\/download\/\d+)["']/i);
      return dl ? { image: abs(page, dl[1]), page, closeness: nameMatches(p.name, page) ? "this shade: its number and name on Archidply's site" : "by its number on Archidply's site: check by eye" } : null;
    } },
];

/** the maker a laminate belongs to, if we know how to look it up there */
export function makerFor(p) {
  if (!['Laminate', 'Prelam', 'Floor to ceiling', 'Membrane', 'Acrylic'].includes(p.family)) return null;
  return MAKERS.find((m) => m.makes.some((re) => re.test(p.make ?? ''))) ?? null;
}

/** RAL Classic colours from RAL's own overview page (allowed by its robots.txt; on-screen approximations) */
export async function ralColours(fetch) {
  const url = 'https://www.ral-farben.de/en/all-ral-colours';
  if (!(await allowed(url, fetch))) return {};
  const r = await fetch(url, { accept: 'text/html' }); if (!r.ok) return {};
  const html = await r.text(), out = {};
  for (const m of html.matchAll(/background-color:\s*(#[0-9a-f]{6})[^>]*>[\s\S]{0,400}?class="number"[^>]*>\s*(?:RAL\s*)?(\d{4})\s*<[\s\S]{0,400}?class="subtext"[^>]*>([\s\S]*?)<\/div>/gi)) {
    const name = m[3].replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
    out[m[2]] ??= { hex: m[1].toLowerCase(), name };
  }
  return out;
}

// ---------- handles: each maker's lookup, from research on the makers' own sites (28 Nov 2026)
//   Tunes: its WordPress media library, searched by the code's number; one picture covers every finish and size
//   Ebco: its sitemap names each design's page; the page's og:image is the picture (one per design)
//   CNR: the picture's address is the code with spaces as underscores (a missing one returns the home page: type checked)
//   Nimmi: its search (code without spaces) leads to the product page, which has a picture per finish
//   Häfele: not fetched (its robots.txt shuts automated access out); Tyrox (HomeLane's own brand) shows no handles;
//   Spitze's handle codes are not on its site (its accessories are: PART_MAKERS below)
const ogImage = (html) => html.match(/<meta[^>]+property=["']og:image["'][^>]+content=["']([^"']+)["']/i)?.[1] ?? html.match(/<meta[^>]+content=["']([^"']+)["'][^>]+property=["']og:image["']/i)?.[1] ?? null;
export const HANDLE_MAKERS = [
  { key: 'tunes', name: 'Tunes', makes: [/tunes/i],
    async resolve(p, fetch) {
      const m = String(p.code ?? '').match(/([A-Z]{2,3})[\s-]*(\d{4,6})/i); if (!m) return null;
      const pre = m[1].toLowerCase(), n = m[2], url = `https://tunesinterior.com/wp-json/wp/v2/media?search=${n}&_fields=source_url&per_page=50`;
      if (!(await allowed(url, fetch))) return null;
      const r = await fetch(url, { accept: 'application/json' }); if (!r.ok) return null;
      let list = []; try { list = (await r.json()).map((x) => x.source_url).filter(Boolean); } catch { return null; }
      const hits = list.filter((u) => new RegExp(`/${pre}-${n}(-rev)?(-\\d+x\\d+)?\\.(jpe?g|png|webp)$`, 'i').test(u));
      const img = hits.find((u) => !/-\d+x\d+\./.test(u)) ?? hits[0];
      return img ? { image: img, page: null, closeness: "its design on Tunes's site (one picture for every finish and size)" } : null;
    } },
  { key: 'ebco', name: 'Ebco', makes: [/ebco/i],
    async resolve(p, fetch) {
      const code = String(p.code ?? '').toUpperCase(), sm = 'https://www.ebco.in/sitemap.xml';
      if (!(await allowed(sm, fetch))) return null;
      const urls = await sitemapUrls(sm, fetch);
      let cands = [];
      const sh = code.match(/\bSH[\s_-]*(\d{4})/);
      if (sh) { const square = new RegExp(`${sh[1]}[\\s_-]*\\d*Q`).test(code); cands = urls.filter((u) => new RegExp(`shutter-handle[^/]*-${sh[1]}(?:-|$|/)`, 'i').test(u) && /square/i.test(u) === square); }
      else if (/\bCAH\b/.test(code)) cands = urls.filter((u) => /\/aluminium-handle-c\/?$/i.test(u));
      if (cands.length !== 1 || !(await allowed(cands[0], fetch))) return null;
      const r = await fetch(cands[0], { accept: 'text/html' }); if (!r.ok) return null;
      const img = ogImage(await r.text());
      return img ? { image: abs(cands[0], img), page: cands[0], closeness: "its design on Ebco's site (one picture for every size and finish)" } : null;
    } },
  { key: 'cnr', name: 'CNR', makes: [/\bcnr\b/i],
    async resolve(p, fetch) {
      const c = String(p.code ?? '').trim().toUpperCase().replace(/\s+/g, '_'); if (c.length < 3) return null;
      const url = `https://cnr.net.in/productImg/${encodeURIComponent(c)}.jpg`;
      if (!(await allowed(url, fetch))) return null;
      return { image: url, page: null, closeness: "by its code on CNR's site" };
    } },
  { key: 'nimmi', name: 'Nimmi', makes: [/nimmi/i],
    async resolve(p, fetch) {
      const c = String(p.code ?? '').replace(/\s+/g, ''); if (c.length < 3) return null;
      const url = `https://www.nimmihardware.com/search/?s_key=${encodeURIComponent(c)}`;
      if (!(await allowed(url, fetch))) return null;
      const r = await fetch(url, { accept: 'text/html' }); if (!r.ok) return null;
      const link = (await r.text()).match(/href=["']([^"']*product-details\/\?id=\d+)["']/i)?.[1]; if (!link) return null;
      const page = abs(url, link); if (!(await allowed(page, fetch))) return null;
      const r2 = await fetch(page, { accept: 'text/html' }); if (!r2.ok) return null;
      const html = await r2.text(), fin = String(p.name ?? '').split('_')[2]?.trim().toUpperCase();
      const imgs = [...html.matchAll(/["'](https?:\/\/api\.nimmihardware\.com\/assets\/images\/products\/[^"']+\.(?:png|jpe?g|webp))["']/gi)].map((m) => m[1]);
      const mine = imgs.filter((u) => fin && new RegExp(`_${fin}\\.`, 'i').test(u)), thumbs = (mine.length ? mine : imgs).filter((u) => /\/thumb\//i.test(u));
      const img = thumbs[0] ?? mine[0] ?? imgs[0];
      return img ? { image: img, alt: mine[0] && mine[0] !== img ? mine[0] : null, page, closeness: mine.length ? `this handle in its finish (${fin}) on Nimmi's site` : "its design on Nimmi's site" } : null;
    } },
];
/** the handle maker a handle belongs to, if we know how to look it up there */
export function handleMakerFor(p) {
  return HANDLE_MAKERS.find((m) => m.makes.some((re) => re.test(p.make ?? '')) && typeof m.resolve === 'function') ?? null;
}

// ---------- accessories and fittings (PD, 29 Nov 2026: "start with Ebco and Hettich"; "Tyrox is an internal product.
// You can just go to the website and get everything"). From research on the makers' sites the same day:
//   Hettich (and its Hepo and Black Hettich lines): the India eShop's search by article number redirects to that
//     article's own page when it sells it; the page's first 400 px product shot is the picture. Its robots.txt allows
//     search and product pages. Häfele numbers (xxx.xx.xxx, "Hettich or equivalent") are not Hettich articles: skipped.
//   Ebco: its pages carry no item codes (they load them in the browser), so an item is matched by name to the page names
//     in its sitemap, the best few read, and a page whose description names the item's code wins; otherwise the
//     picture is said to be matched by name, to check by eye. Its robots.txt allows everything.
//   Tyrox: HomeLane's own brand. Its site (tyrox.in) is a brochure of 8 ranges with no item codes, and its robots.txt
//     shuts automated clients out; PD, who speaks for the brand, said to take everything. Each Tyrox item takes its
//     range's own picture (the page's main picture), said to be the range's, not the item's. One request a second still.
const partWords = (s) => String(s ?? '').toLowerCase().replace(/aluminum/g, 'aluminium').replace(/\bg[\s-]?profile\b/g, 'gola profile').split(/[^a-z0-9]+/).filter((w) => w.length > 1 && !/\d/.test(w) && !['ebco', 'for', 'with', 'and', 'the', 'dc', 'mm', 'ltr', 'set', 'of', 'in', 'to', 'kit', 'series', 'type', 'hl', 'cabinet'].includes(w)).map((w) => w.replace(/(es|s)$/, ''));
// words that name what a part is: one in an item's name must be in the page's too (a Gola profile is not an edge profile)
const KIND_WORDS = ['gola', 'hinge', 'slide', 'drawer', 'bin', 'tray', 'lift', 'lock', 'rod', 'bracket', 'screw', 'nut', 'leg', 'basket', 'mat'];
const pageCache = new Map();
async function page(url, fetch) { if (!pageCache.has(url)) { const r = await fetch(url, { accept: 'text/html' }); pageCache.set(url, r.ok ? { url: r.url, html: await r.text() } : null); } return pageCache.get(url); }
/** an article number as Hettich's eShop knows it: digits only, a nine-digit code with a colour suffix 00 cut to seven */
export const hettichCode = (code) => { const c = String(code ?? '').trim().replace(/\s+/g, ''); if (!/^\d{4,9}$/.test(c)) return null; return c.length === 9 && c.endsWith('00') ? c.slice(0, 7) : c; };
/** the Tyrox range an item belongs to, by the words in its name */
export const TYROX_RANGES = [['tambour-door-units', 'tambour door units', /rolling shutter|tambour/i], ['cup-saucer', 'cup and saucer baskets', /\bcup\b|saucer/i], ['bottle-pull-out', 'bottle pull-outs', /\bbpo\b|bottle/i],
  ['gas-springs', 'gas springs', /gas spring|flap up/i], ['hinge', 'hinges', /hinge/i], ['wire-basket', 'wire baskets', /wire basket|inner basket|thali|basket/i], ['drawers', 'drawers', /drawer|pot and pan|tandem|slim ?box|\bnormal\b.*soft close/i], ['telescopic', 'telescopic channels', /\btele\b|telescopic|runner|channel/i]];
export function tyroxRange(name) { const n = String(name ?? ''); if (/wicker|glass panel|organi[sz]er|cutlery/i.test(n)) return null; return TYROX_RANGES.find(([, , re]) => re.test(n)) ?? null; }
/** the main picture on a page of tyrox.in: its range's product shot ("products-...", "Tyrox-Gas-Spring") where it has
 * one, else the upload it shows most; never its logo or the section banners the pages share */
export function tyroxMainImage(html) {
  const count = new Map();
  for (const m of html.matchAll(/https:\/\/www\.tyrox\.in\/wp-content\/uploads\/[^"' ),]+?\.(?:jpe?g|png|webp)/gi)) { const u = m[0]; if (/logo|icon|arrow|banner|section|channel1_/i.test(u)) continue; const base = u.replace(/-\d+x\d+(\.[a-z]+)$/i, '$1'); const c = count.get(base) ?? { n: 0, sizes: new Set() }; c.n++; c.sizes.add(u); count.set(base, c); }
  const shot = (u) => (/\/products-|tyrox-gas-spring/i.test(u) ? 1 : 0);
  const best = [...count.entries()].sort((a, b) => shot(b[0]) - shot(a[0]) || b[1].n - a[1].n)[0]; if (!best) return null;
  const [base, { sizes }] = best, s = [...sizes];
  return s.find((u) => /-1024x\d+\./.test(u)) ?? (sizes.has(base) ? base : s.sort((a, b) => Number(b.match(/-(\d+)x\d+\./)?.[1] ?? 0) - Number(a.match(/-(\d+)x\d+\./)?.[1] ?? 0))[0]);
}
export const PART_MAKERS = [
  { key: 'hettich', name: 'Hettich', makes: [/hettich|hepo/i], skip: [/equivalent/i],
    async resolve(p, fetch) {
      const c = hettichCode(p.code); if (!c) return null;
      const url = `https://shop.hettich.com/in_EN/search?text=${c}`;
      if (!(await allowed(url, fetch))) return null;
      const pg = await page(url, fetch); if (!pg || !new RegExp(`/p/${c}(\\?|$)`).test(pg.url)) return null;
      const img = [...pg.html.matchAll(/medias\/400Wx400H-[^"'\s]+/g)].map((m) => m[0]).find((u) => !/logo/i.test(u));
      return img ? { image: abs('https://shop.hettich.com/', img), page: pg.url.replace(/\?text=.*$/, ''), closeness: `this part, by its article number (${c}) on Hettich's India eShop` } : null;
    } },
  { key: 'ebco', name: 'Ebco', makes: [/ebco/i],
    async resolve(p, fetch) {
      const sm = 'https://www.ebco.in/sitemap.xml'; if (!(await allowed(sm, fetch))) return null;
      const want = [...new Set(partWords(p.name))]; if (want.length < 2) return null;
      const scored = (await sitemapUrls(sm, fetch)).map((u) => { const have = new Set(partWords(u.split('/').pop())); const hit = want.filter((w) => have.has(w)).length; return { u, s: hit / want.length, hit, extra: have.size - hit }; })
        .filter((x) => x.hit >= 2 && x.s >= 0.6 && KIND_WORDS.every((k) => !want.includes(k) || partWords(x.u.split('/').pop()).includes(k))).sort((a, b) => b.s - a.s || a.extra - b.extra);
      if (!scored.length) return null;
      // the pages that fit the name best (up to 8 when they tie: Ebco has 11 Pro-Lift pages), read for the item's code
      const tied = scored.filter((x) => x.s === scored[0].s); scored.splice(0, scored.length, ...(tied.length > 3 ? tied.slice(0, 8) : scored.slice(0, 3)));
      const code = String(p.code ?? '').toUpperCase().replace(/[^A-Z0-9]/g, '');
      let first = null;
      for (const x of scored) {
        const u = x.u.replace('https://ebco.in/', 'https://www.ebco.in/'); const pg = await page(u, fetch); if (!pg) continue; const img = ogImage(pg.html); if (!img) continue;
        const desc = (pg.html.match(/<meta[^>]+name=["']description["'][^>]+content=["']([^"']*)/i)?.[1] ?? '').toUpperCase().replace(/[^A-Z0-9]/g, ' ');
        if (code.length >= 4 && desc.replace(/\s+/g, '').includes(code)) return { image: abs(u, img), page: u, closeness: "this part: its code is on Ebco's page for it" };
        first ??= { image: abs(u, img), page: u, closeness: `its design on Ebco's site, matched by name (${u.split('/').pop().replace(/-/g, ' ')}): check by eye` };
      }
      return first;
    } },
  { key: 'tyrox', name: 'Tyrox', makes: [/tyrox/i],
    async resolve(p, fetch) {
      const r = tyroxRange(p.name); if (!r) return null;
      // no robots.txt check here: Tyrox is HomeLane's own brand and PD said to take everything (29 Nov 2026)
      const u = `https://www.tyrox.in/products/${r[0]}/`, pg = await page(u, fetch); if (!pg) return null;
      const img = tyroxMainImage(pg.html);
      return img ? { image: img, page: u, closeness: `Tyrox's own picture of its ${r[1]} range (HomeLane's own brand), not this exact item` } : null;
    } },
];
// ---------- Spitze and Everyday (PD, 29 Nov 2026: "do Spitze and Everyday next"): one company (Maruti Interior
// Products, Rajkot) with a site per brand, spitzebyeveryday.com and everyday-india.com. Both are WordPress sites whose
// product sitemap lists every product with its main picture, and robots.txt allows everything. Each site is read whole
// once (the sitemap, then each product page, one request a second): the codes a page names, and the code in its
// picture's file name ("ELPOWB1250450.png"). An item matches a page that names its code (Nucleus writes 0 where the site
// writes O, and puts WB or SB in another place: ELPO1250450WB is ELPOWB1250450); else by name, said to be checked by eye.
/** a code as both sides are compared: letters and digits only, O as 0 */
export const canonCode = (c) => String(c ?? '').toUpperCase().replace(/[^A-Z0-9]/g, '').replace(/O/g, '0');
/** the same code with its wire-base or solid-base mark moved to the end */
export const looseCode = (c) => { const k = canonCode(c), m = k.match(/WB|SB/); return m ? `${k.replace(m[0], '')}|${m[0]}` : k; };
/** the codes an item might be listed under: its whole code, then the same without its first words ("DBP TBP 82017" -> TBP82017) */
export const codeCandidates = (code) => { const toks = String(code ?? '').toUpperCase().split(/[\s/]+/).filter(Boolean), out = new Set([canonCode(code)]); for (let i = 1; i < toks.length; i++) out.add(canonCode(toks.slice(i).join(''))); return [...out].filter((c) => c.length >= 4 && /\d/.test(c) && /[A-Z]/.test(c)); }; // a run always keeps the last word, its size
const wpSites = new Map();
async function wpCatalogue(base, fetch) {
  if (!wpSites.has(base)) wpSites.set(base, (async () => {
    const sm = `${base}/product-sitemap.xml`; if (!(await allowed(sm, fetch))) return [];
    const r = await fetch(sm, { accept: 'application/xml' }); if (!r.ok) return [];
    const out = [];
    for (const u of (await r.text()).matchAll(/<url>([\s\S]*?)<\/url>/g)) {
      const loc = u[1].match(/<loc>([^<]+)/)?.[1], img = u[1].match(/<image:loc>([^<]+)/)?.[1];
      if (!loc || !img || !/\/product\/[^/]+\/?$/.test(loc)) continue;
      const pg = await page(loc, fetch), text = pg ? pg.html.replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>/g, ' ').replace(/<[^>]+>/g, ' ') : '';
      const codes = new Set([...text.matchAll(/\b[A-Z]{2,8}[A-Z0-9/-]*\d{2,}[A-Z0-9/-]*\b/g)].map((m) => canonCode(m[0])));
      for (const part of img.split('/').pop().replace(/\.[a-z]+$/i, '').replace(/-\d+x\d+$/, '').split(/[-_ ]/)) if (/^[A-Z0-9]{5,}$/.test(part) && /\d/.test(part) && /[A-Z]{2}/.test(part)) codes.add(canonCode(part));
      const title = (pg?.html.match(/<h1[^>]*>([\s\S]*?)<\/h1>/)?.[1] ?? '').replace(/<[^>]+>/g, ' ').replace(/&amp;/g, '&').replace(/\s+/g, ' ').trim() || loc.split('/product/')[1].replace(/[-/]+/g, ' ').trim();
      out.push({ url: loc, image: img, title, codes, loose: new Set([...codes].map(looseCode)) });
    }
    return out;
  })());
  return wpSites.get(base);
}
function wpMaker(key, name, base, makes) {
  return { key, name, makes,
    async resolve(p, fetch) {
      const cat = await wpCatalogue(base, fetch); if (!cat.length) return null;
      const cands = codeCandidates(p.code);
      for (const c of cands) { const hit = cat.find((x) => x.codes.has(c)) ?? cat.find((x) => x.loose.has(looseCode(c))); if (hit) return { image: hit.image, page: hit.url, closeness: `this part: its code (${p.code}) is on ${name}'s page for it (${hit.title})` }; }
      const want = [...new Set(partWords(p.name))].filter((w) => !['spitze', 'everyday'].includes(w)); if (want.length < 2) return null;
      const best = cat.map((x) => { const have = new Set(partWords(`${x.title} ${x.url.split('/product/')[1]}`)); const hit = want.filter((w) => have.has(w)).length; return { x, s: hit / want.length, hit, extra: have.size - hit }; })
        .filter((y) => y.hit >= 2 && y.s >= 0.6).sort((a, b) => b.s - a.s || a.extra - b.extra)[0];
      return best ? { image: best.x.image, page: best.x.url, closeness: `its design on ${name}'s site, matched by name (${best.x.title}): check by eye` } : null;
    } };
}
PART_MAKERS.push(wpMaker('spitze', 'Spitze', 'https://spitzebyeveryday.com', [/spitze/i]), wpMaker('everyday', 'Everyday', 'https://everyday-india.com', [/everyday/i]));

// ---------- Blum and Kesseböhmer (PD, 29 Nov 2026: "do Blum and Kessebohmer next"): neither site shows article numbers
// (and Nucleus carries Häfele's numbers for Blum, which Häfele sells in India), so each item takes the picture of its
// range's page (the page's og:image), said to be the range's, not the item's. Blum: its India pages (/in/en/, on its
// robots.txt allow list). Kesseböhmer: kesseboehmer.com, one page per range. An item whose name names no range is left.
/** the range an item belongs to among a maker's ranges, by the words in its name */
export const rangeOf = (ranges, name) => ranges.find(([, , re]) => re.test(String(name ?? ''))) ?? null;
export const BLUM_RANGES = [ // inserts and organisers first: their names carry ANTARO, the drawer they go in
  ['products/innerdividingsystems/ambia-line/overview/', 'AMBIA-LINE drawer organisers', /ambia|drawer org/i],
  ['products/innerdividingsystems/orga-line/overview/', 'ORGA-LINE inner dividing (cutlery and plate inserts)', /orga-line|cutlery|cutley|plate ?organi|plates organi|\binsert\b/i],
  ['products/motion-technologies/tip-on-blumotion/tandembox/programme/', 'TANDEMBOX drawers', /tandembox|antaro|tandem drawer|syncromotion|innerdrawer|inner drawer/i],
  ['products/runnersystems/tandem/overview/', 'TANDEM runners', /tandem runner|movento/i],
];
export const KESSE_RANGES = [
  ['kueche/haengeschraenke/freelift-familie/freeswing', 'FREEswing lift', /free ?swing/i], ['kueche/haengeschraenke/freelift-familie/freefold', 'FREEfold lift', /free ?fold/i],
  ['kueche/haengeschraenke/freelift-familie/freeslide', 'FREEslide lift', /free ?slide|parallel lift/i], ['kueche/haengeschraenke/freelift-familie/freeflap', 'FREEflap lift', /free ?flap/i],
  ['kueche/eckschraenke/lemans', 'LeMans corner', /le ?mans/i], ['kueche/eckschraenke/magic-corner', 'Magic Corner', /magic corner/i], ['kueche/eckschraenke/revo-90', 'Revo 90 corner', /revo/i],
  ['kueche/hochschraenke/dispensa', 'Dispensa pull-out', /dispensa/i], ['kueche/hochschraenke/turnmotion-iii', 'TurnMotion', /turn ?motion/i], ['kueche/haengeschraenke/imove', 'iMove wall unit pull-down', /imove/i],
  ['kueche/tische/topflex', 'TopFlex table', /top ?flex/i], ['design-linien/arena-style', 'Arena Style baskets and trays', /arena style/i],
];
function rangeMaker(key, name, base, makes, ranges) {
  return { key, name, makes,
    async resolve(p, fetch) {
      const r = rangeOf(ranges, p.name); if (!r) return null;
      const u = `${base}${r[0]}`; if (!(await allowed(u, fetch))) return null;
      const pg = await page(u, fetch); const img = pg && ogImage(pg.html);
      return img ? { image: abs(u, img), page: u, closeness: `${name}'s own picture of its ${r[1]} range, not this exact item` } : null;
    } };
}
PART_MAKERS.push(rangeMaker('blum', 'Blum', 'https://www.blum.com/in/en/', [/blum/i], BLUM_RANGES), rangeMaker('kessebohmer', 'Kesseböhmer', 'https://www.kesseboehmer.com/stauraumloesungen/', [/kesse/i], KESSE_RANGES));

/** the maker an accessory or fitting belongs to, if we know how to look it up there */
export function partMakerFor(p) {
  return PART_MAKERS.find((m) => m.makes.some((re) => re.test(p.make ?? '')) && !(m.skip ?? []).some((re) => re.test(p.make ?? ''))) ?? null;
}
