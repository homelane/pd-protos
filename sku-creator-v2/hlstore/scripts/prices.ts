// The HomeLane Store's own prices for V2's store items (PD, 6 Nov 2026: "for everything else, we pick up the pricing from
// homelanestore.com"; every pricing element from HomeLane's catalogue). Each live item V2 holds under a store code
// (HLS-<the store's SKU>) is looked up on the store's public GraphQL, the one its own pages use, for what a customer sees:
// its selling price and its MRP. Never anything else (the store's API also answers vendor prices: they are not asked for).
// The selling price is the item's price in V2, as a rate row store.<code> in New (the engine prices an HLS item by it, to
// the rupee); the MRP is kept in the row's source. An item the store doesn't list is written to missing.json, which N10's
// --withdraw takes as not on the store. Reads V2 through its API; writes .data/hlstore/ (git ignores it).
//   npm run hlstore:prices                  read the store, write prices.json, missing.json and report.md
//   npm run hlstore:prices -- --propose     and the prices into New on a copy (V2_API, default :4199); --real for V2's own
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const OUT = path.join(ROOT, '.data/hlstore');
const arg = (a: string) => process.argv.includes(a);
const propose = arg('--propose'), real = arg('--real');
const API = process.env.V2_API ?? (propose ? 'http://127.0.0.1:4199' : 'http://127.0.0.1:4192');
if (propose && /:4192\b/.test(API) && !real) throw new Error("this writes New on V2's own store: run it on a copy (V2_API), or say --real once PD has reviewed the copy");
const TOKEN = fs.readFileSync(process.env.V2_TOKEN_FILE ?? path.join(ROOT, '.data/token'), 'utf8').trim();
async function call<T>(p: string, body?: object): Promise<T> {
  const r = await fetch(API + p, { method: body ? 'POST' : 'GET', headers: { 'content-type': 'application/json', authorization: `Bearer ${TOKEN}` }, body: body ? JSON.stringify({ by: 'HomeLane Store prices (Claude)', ...body }) : undefined });
  const j = await r.json() as T & { error?: string };
  if (!r.ok) throw new Error(`${p}: ${j.error ?? r.status}`);
  return j;
}

const STORE = 'https://www.homelanestore.com';
const HEADERS = { 'content-type': 'application/json', 'user-agent': 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/129.0 Safari/537.36' };
// what a customer sees, and nothing else
const FIELDS = 'sku name url_key stock_status price_range { minimum_price { final_price { value } regular_price { value } } }';
const QUERY = `query($s: [String]) { products(filter: { sku: { in: $s } }, pageSize: 50) { items { ${FIELDS} } } }`;
// a size of a product the catalogue lookup doesn't return on its own (a bed's sizes): the store's search finds it
const SEARCH = `query($q: String) { products(search: $q, pageSize: 10) { items { ${FIELDS} } } }`;
type Product = { sku: string; name: string; url_key?: string; stock_status: string; price_range: { minimum_price: { final_price: { value: number }; regular_price: { value: number } } } };
const norm = (s: string) => s.toUpperCase().replace(/[^A-Z0-9-]+/g, '-').replace(/-+/g, '-').replace(/^-|-$/g, '');

const live = (await call<{ rows: { sku_id: string; code: string; name: string; kind: string | null }[] }>('/api/items')).rows.filter((r) => /^HLS-/.test(r.code));
const today = new Date().toISOString().slice(0, 10);
const found = new Map<string, Product>();
for (let i = 0; i < live.length; i += 40) {
  const batch = live.slice(i, i + 40).map((r) => r.code.slice(4));
  const r = await fetch(`${STORE}/graphql`, { method: 'POST', headers: HEADERS, body: JSON.stringify({ query: QUERY, variables: { s: batch } }) });
  if (!r.ok) throw new Error(`the store answered ${r.status}`);
  const j = await r.json() as { data?: { products: { items: Product[] } }; errors?: { message: string }[] };
  if (j.errors?.length) throw new Error(`the store: ${j.errors[0].message}`);
  for (const p of j.data!.products.items) found.set(`HLS-${norm(p.sku)}`.slice(0, 40), p);
}
let searched = 0;
for (const r of live.filter((x) => !found.has(x.code))) {
  const q = await fetch(`${STORE}/graphql`, { method: 'POST', headers: HEADERS, body: JSON.stringify({ query: SEARCH, variables: { q: r.code.slice(4) } }) });
  if (!q.ok) throw new Error(`the store answered ${q.status}`);
  const j = await q.json() as { data?: { products: { items: Product[] } } };
  const hit = (j.data?.products.items ?? []).find((p) => `HLS-${norm(p.sku)}`.slice(0, 40) === r.code);
  if (hit) { found.set(r.code, hit); searched++; }
  await new Promise((res) => setTimeout(res, 150));
}
const rows: { key: string; value: number; unit: string; source: string; label: string }[] = [], missing: string[] = [], lines: string[] = [];
let out = 0, below = 0;
for (const r of live) {
  const p = found.get(r.code);
  const sell = p?.price_range.minimum_price.final_price.value, mrp = p?.price_range.minimum_price.regular_price.value;
  if (!p || !(Number(sell) > 0)) { missing.push(r.code); continue; }
  if (p.stock_status !== 'IN_STOCK') out++;
  if (mrp && sell! < mrp) below++;
  rows.push({ key: `store.${r.code}`, value: sell!, unit: 'piece', label: `${p.name}: the HomeLane Store's selling price`,
    source: `homelanestore.com ${STORE}/${p.url_key ?? ''}.html, read ${today}: selling price ₹${sell}${mrp ? `, MRP ₹${mrp}` : ''}${p.stock_status !== 'IN_STOCK' ? ', out of stock' : ''}` });
}
fs.mkdirSync(OUT, { recursive: true });
fs.writeFileSync(path.join(OUT, 'prices.json'), JSON.stringify({ read: today, rows }, null, 1));
fs.writeFileSync(path.join(OUT, 'missing.json'), JSON.stringify({ read: today, codes: missing }, null, 1));
lines.push(`# The HomeLane Store's prices for V2's store items, read ${today}`, '',
  `${live.length} live items under a store code; ${rows.length} on the store (${searched} found by the store's search, a size its catalogue lookup doesn't return; ${below} sold under their MRP, ${out} out of stock); ${missing.length} not on it (missing.json: N10's --withdraw takes them as not on the store).`);
if (propose) {
  const put = await call<{ version: string; set: number; same: number }>('/api/costs/bulk', { rows, reason: `The HomeLane Store's own prices for V2's store items, read ${today} (PD, 6 Nov 2026)`, subject: `${rows.length} HomeLane Store prices`, evidence: 'homelanestore.com' });
  lines.push('', `**Into ${put.version}:** ${put.set} prices (${put.same} already so).`);
}
fs.writeFileSync(path.join(OUT, 'report.md'), lines.join('\n') + '\n');
console.log(lines.join('\n'));
