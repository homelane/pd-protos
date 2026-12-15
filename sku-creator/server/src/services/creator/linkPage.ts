// Reading a link: fetch a public web page and turn it into the text a person would read, with the product data
// shops put in the page (JSON-LD) and its main photo. No database here (links.ts keeps what is read in the chat).
// Only public web pages: never this machine or the local network.

import crypto from 'node:crypto';

const URL_RE = /\bhttps?:\/\/[^\s<>"'`)\]]+/gi;
export const MAX_PAGE = 4 * 1024 * 1024, MAX_IMAGE = 5 * 1024 * 1024;
const MAX_TEXT = 45_000;
const HEADERS = {
  'user-agent': 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/129.0 Safari/537.36',
  'accept-language': 'en-IN,en;q=0.9',
};

/** The links in a message (at most four), without trailing punctuation. */
export const linksIn = (text: string) =>
  [...new Set((text.match(URL_RE) ?? []).map((u) => u.replace(/[.,;:!?]+$/, '')))].slice(0, 4);

export function isPublic(u: URL) {
  const h = u.hostname.toLowerCase().replace(/^\[|\]$/g, '');
  return /^https?:$/.test(u.protocol) && !/^(localhost|0\.0\.0\.0|::1?|.*\.local|.*\.localhost)$/.test(h)
    && !/^(127|10)\.|^192\.168\.|^169\.254\.|^172\.(1[6-9]|2\d|3[01])\.|^f[cd][0-9a-f]{2}:|^fe80:/.test(h);
}

const decode = (s: string) => s
  .replace(/&nbsp;/g, ' ').replace(/&quot;/g, '"').replace(/&#39;|&apos;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>')
  .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n))).replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCodePoint(parseInt(n, 16)))
  .replace(/&amp;/g, '&');

function metaOf(html: string, key: string): string | null {
  for (const tag of html.match(/<meta\b[^>]*>/gi) ?? []) {
    const name = /\b(?:property|name)\s*=\s*["']([^"']+)["']/i.exec(tag)?.[1];
    if (name?.toLowerCase() === key) return decode(/\bcontent\s*=\s*["']([^"']*)["']/i.exec(tag)?.[1] ?? '').trim() || null;
  }
  return null;
}

/** The page as text a person would read, and the product data shops put in it (sizes and prices are often there). */
function readable(html: string) {
  const ld = [...html.matchAll(/<script[^>]*application\/ld\+json[^>]*>([\s\S]*?)<\/script>/gi)].map((m) => m[1].trim()).filter(Boolean);
  const text = decode(html
    .replace(/<(script|style|noscript|svg|template)\b[\s\S]*?<\/\1>/gi, ' ')
    .replace(/<(br|\/p|\/div|\/li|\/tr|\/h\d|\/td|\/th|\/dt|\/dd|\/section)\b[^>]*>/gi, '\n')
    .replace(/<[^>]+>/g, ' '))
    .replace(/[ \t\r]+/g, ' ').replace(/ *\n */g, '\n').replace(/\n{2,}/g, '\n').trim();
  return { text, ld };
}

export async function get(url: string, max: number) {
  const r = await fetch(url, { headers: HEADERS, redirect: 'follow', signal: AbortSignal.timeout(15_000) });
  if (!r.ok) throw new Error(`the site answered ${r.status}`);
  if (!isPublic(new URL(r.url))) throw new Error('it redirects off the public web');
  const len = Number(r.headers.get('content-length') ?? 0);
  if (len > max) throw new Error('it is too large');
  const buf = Buffer.from(await r.arrayBuffer());
  if (buf.length > max) throw new Error('it is too large');
  return { buf, type: (r.headers.get('content-type') ?? '').split(';')[0].trim().toLowerCase(), finalUrl: r.url };
}

export const slug = (u: URL) => `${u.hostname.replace(/^www\./, '')}${u.pathname}`.replace(/[^a-z0-9]+/gi, '-').replace(/^-|-$/g, '').slice(0, 70);
export const tag = (url: string) => crypto.createHash('sha1').update(url).digest('hex').slice(0, 6);

// ---- the product data shops put in a page: its options (sizes, colours with their swatch), which variant is
// which and its price, and its photos. Magento (the HomeLane Store) keeps it in the page's scripts; Shopify serves it at
// the product's address with .js; anywhere else, schema.org Product data. A page that lists products gives their links.

export interface ProductOption { code: string; label: string; values: { label: string; hex?: string; image?: string }[] }
export interface Product {
  source: 'magento' | 'shopify' | 'json-ld';
  name: string | null;
  options: ProductOption[];
  variants: { options: Record<string, string>; price: number | null; mrp: number | null; images: string[] }[];
  /** the gallery, in the page's order */
  images: string[];
}

/** the JSON object or array that starts at `start`, by matching brackets outside strings */
function jsonAt(text: string, start: number): unknown | null {
  const open = text[start], close = open === '{' ? '}' : open === '[' ? ']' : '';
  if (!close) return null;
  let depth = 0, inStr = false;
  for (let i = start; i < text.length && i < start + 3_000_000; i++) {
    const c = text[i];
    if (inStr) { if (c === '\\') i++; else if (c === '"') inStr = false; continue; }
    if (c === '"') inStr = true;
    else if (c === '{' || c === '[') depth++;
    else if (c === '}' || c === ']') { depth--; if (depth === 0) { try { return JSON.parse(text.slice(start, i + 1)); } catch { return null; } } }
  }
  return null;
}
/** the JSON after `"key":` (the first one) */
function jsonAfter(text: string, key: string): unknown | null {
  const i = text.indexOf(`"${key}"`);
  if (i < 0) return null;
  const j = text.slice(i + key.length + 2, i + key.length + 40).search(/[{[]/);
  return j < 0 ? null : jsonAt(text, i + key.length + 2 + j);
}
const amount = (v: unknown) => { const n = Number((v as { amount?: unknown } | undefined)?.amount); return Number.isFinite(n) && n > 0 ? n : null; };

export function magento(html: string, pageUrl: string): Product | null {
  // a category page carries a product's configuration too (its first tile's); only a product page's is the page's own
  if (/<body[^>]*class="[^"]*catalog-category-view/.test(html) || !/catalog-product-view|mage\/gallery\/gallery/.test(html)) return null;
  const cfg = jsonAfter(html, 'jsonConfig') as { attributes?: Record<string, { id: string; code: string; label: string; options: { id: string; label: string; products: string[] }[] }>;
    optionPrices?: Record<string, { finalPrice?: unknown; oldPrice?: unknown }>; images?: Record<string, { img?: string; full?: string }[]>; productName?: string } | null;
  const sw = jsonAfter(html, 'jsonSwatchConfig') as Record<string, Record<string, { type?: string; value?: string; label?: string }>> | null;
  const gi = html.indexOf('mage/gallery/gallery');
  const gallery = gi >= 0 ? (jsonAfter(html.slice(gi), 'data') as { img?: string; full?: string; type?: string }[] | null) : null;
  if (!cfg?.attributes && !gallery) return null;
  const options: ProductOption[] = Object.values(cfg?.attributes ?? {}).map((a) => ({
    code: a.code, label: a.label,
    values: a.options.map((o) => {
      const s = sw?.[a.id]?.[o.id];
      return { label: o.label, ...(s?.type === '1' && /^#[0-9a-f]{6}$/i.test(s.value ?? '') ? { hex: s.value!.toLowerCase() } : {}), ...(s?.type === '2' && s.value ? { image: s.value } : {}) };
    }),
  }));
  const pids = new Set(Object.values(cfg?.attributes ?? {}).flatMap((a) => a.options.flatMap((o) => o.products)));
  const variants = [...pids].map((pid) => ({
    options: Object.fromEntries(Object.values(cfg!.attributes!).map((a) => [a.label, a.options.find((o) => o.products.includes(pid))?.label ?? ''])),
    price: amount(cfg?.optionPrices?.[pid]?.finalPrice), mrp: amount(cfg?.optionPrices?.[pid]?.oldPrice),
    images: (cfg?.images?.[pid] ?? []).map((x) => x.img ?? x.full ?? '').filter(Boolean),
  }));
  // the gallery (the page's main colour, often several angles), then each other colour's photos
  const images = [...(gallery ?? []).filter((g) => (g.type ?? 'image') === 'image').map((g) => g.img ?? g.full ?? ''), ...variants.flatMap((v) => v.images)].filter(Boolean);
  // a store's image CDN can stop serving (the HomeLane Store's answers "Payment pending"); its paths are the store's own
  // media paths, so the photos are read from the store itself, full size
  const own = (u: string) => { try { const x = new URL(u, pageUrl); return /\/media\/catalog\//.test(x.pathname) ? `${new URL(pageUrl).origin}${x.pathname}` : x.href; } catch { return u; } };
  for (const v of variants) v.images = v.images.map(own);
  return { source: 'magento', name: cfg?.productName ?? null, options, variants, images: images.map(own) };
}

async function shopify(url: string, html: string): Promise<Product | null> {
  if (!/cdn\.shopify\.com|Shopify\.theme/.test(html) || !/\/products\//.test(url)) return null;
  try {
    const u = new URL(url), r = await get(`${u.origin}${u.pathname.replace(/\/$/, '')}.js`, MAX_PAGE);
    const p = JSON.parse(r.buf.toString('utf8')) as { title?: string; options?: { name: string; values: string[] }[]; images?: string[]; variants?: { option1?: string; option2?: string; option3?: string; price?: number; compare_at_price?: number | null; featured_image?: { src?: string } | null }[] };
    const opts = p.options ?? [];
    const abs = (s: string) => (s.startsWith('//') ? `https:${s}` : s);
    return {
      source: 'shopify', name: p.title ?? null,
      options: opts.map((o) => ({ code: o.name.toLowerCase(), label: o.name, values: o.values.map((v) => ({ label: v })) })),
      variants: (p.variants ?? []).map((v) => ({
        options: Object.fromEntries(opts.map((o, i) => [o.name, String((v as Record<string, unknown>)[`option${i + 1}`] ?? '')])),
        price: v.price ? v.price / 100 : null, mrp: v.compare_at_price ? v.compare_at_price / 100 : null, images: v.featured_image?.src ? [abs(v.featured_image.src)] : [],
      })),
      images: (p.images ?? []).map(abs),
    };
  } catch { return null; }
}

function jsonLdProduct(ld: string[]): Product | null {
  for (const raw of ld) {
    let data: unknown; try { data = JSON.parse(raw); } catch { continue; }
    const items = (Array.isArray(data) ? data : [data, ...(((data as { '@graph'?: unknown[] })['@graph']) ?? [])]) as Record<string, unknown>[];
    const p = items.find((x) => x && (x['@type'] === 'Product' || (Array.isArray(x['@type']) && (x['@type'] as string[]).includes('Product'))));
    if (!p) continue;
    const img = p.image, images = (Array.isArray(img) ? img : img ? [img] : []).map((x) => (typeof x === 'string' ? x : (x as { url?: string })?.url ?? '')).filter(Boolean);
    const offers = (Array.isArray(p.offers) ? p.offers : p.offers ? [p.offers] : []) as { price?: unknown; lowPrice?: unknown }[];
    const price = offers.map((o) => Number(o.price ?? o.lowPrice)).find((n) => Number.isFinite(n) && n > 0) ?? null;
    return { source: 'json-ld', name: typeof p.name === 'string' ? p.name : null, options: [], variants: price ? [{ options: {}, price, mrp: null, images: [] }] : [], images };
  }
  return null;
}

const inr = (n: number) => `Rs ${Math.round(n).toLocaleString('en-IN')}`;
/** the product data as lines a person can read: the options, the prices by variant (a colour that doesn't change the price is said once) */
export function productText(p: Product): string {
  const lines: string[] = [`Product data (${p.source === 'magento' ? "the page's Magento product configuration" : p.source === 'shopify' ? "the shop's product data (Shopify, .js)" : 'schema.org Product data in the page'}):`];
  for (const o of p.options) lines.push(`${o.label} (${o.values.length}): ${o.values.map((v) => `${v.label}${v.hex ? ` ${v.hex}` : ''}${v.image ? ` [swatch image ${v.image}]` : ''}`).join('; ')}`);
  if (p.variants.length) {
    // prices grouped by every option but the one that changes nothing (often the colour)
    const keys = p.options.map((o) => o.label);
    const free = keys.filter((k) => { const by = new Map<string, Set<string>>(); for (const v of p.variants) { const rest = keys.filter((x) => x !== k).map((x) => v.options[x]).join('|'); by.set(rest, (by.get(rest) ?? new Set()).add(`${v.price}/${v.mrp}`)); } return [...by.values()].every((s) => s.size === 1); });
    const shown = new Map<string, string>();
    for (const v of p.variants) {
      const k = keys.filter((x) => !free.includes(x)).map((x) => `${x} ${v.options[x]}`).join(', ') || 'Every variant';
      if (!shown.has(k)) shown.set(k, `${v.price ? inr(v.price) : 'no price'}${v.mrp && v.mrp !== v.price ? ` (MRP ${inr(v.mrp)})` : ''}`);
    }
    lines.push(`Prices${free.length ? ` (the same in every ${free.join(' and ').toLowerCase()})` : ''}: ${[...shown].map(([k, v]) => `${k}: ${v}`).join('; ')}`);
  }
  // a photo for each colour (or finish), so one can be looked at with read_page
  const colour = p.options.find((o) => /colou?r|finish|fabric|shade/i.test(o.label));
  if (colour) {
    const by = colour.values.map((c) => [c.label, p.variants.find((v) => v.options[colour.label] === c.label && v.images.length)?.images[0]] as const).filter(([, u]) => u);
    if (by.length) lines.push(`Photo of each ${colour.label.toLowerCase()}:\n${by.map(([l, u]) => `  ${l}: ${u}`).join('\n')}`);
  }
  if (p.images.length) lines.push(`Photos on the page: ${new Set(p.images.map((u) => u.split('?')[0])).size}`);
  return lines.join('\n');
}

/** links to products on a page that lists them (a category or a collection) */
function productLinks(html: string, base: string): string[] {
  const out = new Set<string>();
  for (const m of html.matchAll(/<a\b[^>]*class=["'][^"']*product-item-link[^"']*["'][^>]*href=["']([^"']+)["']|<a\b[^>]*href=["']([^"']+)["'][^>]*class=["'][^"']*product-item-link/gi)) out.add(m[1] ?? m[2]);
  for (const m of html.matchAll(/href=["']([^"'#?]*\/products\/[a-z0-9-]+)["']/gi)) out.add(m[1]);
  return [...out].map((h) => { try { return new URL(decode(h), base).href; } catch { return ''; } }).filter((h) => h && h !== base).slice(0, 60);
}

/** up to n photos to look at: the main colour's angles first, then other colours */
export function pickPhotos(images: string[], n = 6): string[] {
  const stem = (u: string) => { try { return decodeURIComponent(new URL(u).pathname.split('/').pop() ?? '').replace(/\.[a-z0-9]+$/i, '').replace(/[_-]\d+$/, ''); } catch { return u; } };
  const seen = new Set<string>(), uniq = images.filter((u) => { let k = u; try { k = new URL(u).pathname; } catch { /* as it is */ } if (seen.has(k)) return false; seen.add(k); return true; });
  if (!uniq.length) return [];
  const first = stem(uniq[0]), same = uniq.filter((u) => stem(u) === first), rest = uniq.filter((u) => stem(u) !== first);
  return [...same.slice(0, n - Math.min(2, rest.length)), ...rest].slice(0, n);
}

export type Page =
  | { kind: 'file'; buf: Buffer; type: string }
  | { kind: 'html'; title: string; snapshot: string; image: string | null; photos: string[]; product: Product | null; products: string[] };

/** Fetch a link: a photo or PDF as it is, a web page as a text snapshot (with its photo's address). */
export async function fetchPage(url: string): Promise<Page> {
  const u = new URL(url);
  if (!isPublic(u)) throw new Error('only public web pages can be read');
  const page = await get(url, MAX_PAGE);
  if (/^image\/(jpeg|png|webp|gif)$/.test(page.type) || page.type === 'application/pdf') {
    if (page.type.startsWith('image/') && page.buf.length > MAX_IMAGE) throw new Error('the photo is over 5 MB');
    return { kind: 'file', buf: page.buf, type: page.type };
  }
  const html = page.buf.toString('utf8');
  const title = metaOf(html, 'og:title') ?? decode(/<title[^>]*>([\s\S]*?)<\/title>/i.exec(html)?.[1] ?? '').trim();
  const desc = metaOf(html, 'og:description') ?? metaOf(html, 'description');
  const { text, ld } = readable(html);
  if (text.length < 200 && !ld.length) throw new Error('the page has almost no text without a browser (it is built by scripts); paste its sizes and price instead');
  const snapshot = [
    `Link: ${url}`, `Read: ${new Date().toISOString().slice(0, 10)}`, title ? `Title: ${title}` : '', desc ? `Description: ${desc}` : '',
    ld.length ? `\nProduct data in the page (JSON-LD):\n${ld.join('\n').slice(0, 8000)}` : '',
    `\nPage text:\n${text.slice(0, MAX_TEXT)}${text.length > MAX_TEXT ? '\n...' : ''}`,
  ].filter(Boolean).join('\n');
  const img = metaOf(html, 'og:image') ?? metaOf(html, 'twitter:image');
  let image: string | null = null;
  try { image = img ? new URL(img, page.finalUrl).href : null; } catch { image = null; }
  const product = magento(html, page.finalUrl) ?? (await shopify(page.finalUrl, html)) ?? jsonLdProduct(ld);
  const products = productLinks(html, page.finalUrl);
  // a few more than are kept: stores list the same photo under several names
  const photos = pickPhotos([...(product?.images ?? []), ...(image ? [image] : [])], 10);
  const extra = [product ? `\n${productText(product)}` : '', products.length > 1 ? `\nProducts listed on this page (${products.length}):\n${products.join('\n')}` : ''].filter(Boolean).join('\n');
  return { kind: 'html', title, snapshot: snapshot.replace('\nPage text:', `${extra}\n\nPage text:`), image, photos, product, products };
}
