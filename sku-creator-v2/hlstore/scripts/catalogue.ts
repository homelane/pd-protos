// The HomeLane Store's whole catalogue, read for V2 (PD, 7 Nov 2026: "bring all of the SKUs from this Magento store into
// our system so that we can retire the Magento system completely"; Valence is the master of traded goods, Magento only
// its interface; Bangalore only for now). Every product the store lists, read from its public GraphQL as the Bangalore
// store view answers it: what a customer sees, nothing else. Its attributes are asked with is_visible_on_front, so the
// vendor and transfer prices the store's API also answers are never asked for, and any field named like a cost is
// dropped before it is written. A configurable product comes with its variants. Staged raw under
// .data/hlstore/catalogue/ (git ignores .data), page by page, then summed up in summary.md.
//   npm run hlstore:catalogue              read every page (skips pages already read; --again reads them all again)
//   npm run hlstore:catalogue -- --sum     only sum up what is staged
//   npm run hlstore:catalogue -- --units   each product's unit of sale, stock unit and GST class (units.json)
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const OUT = path.join(ROOT, '.data/hlstore/catalogue'), PAGES = path.join(OUT, 'pages');
const arg = (a: string) => process.argv.includes(a);
const STORE = 'https://www.homelanestore.com/graphql';
const HEADERS = { 'content-type': 'application/json', store: 'bangalore_store_view', 'user-agent': 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/129.0 Safari/537.36' };
const SIZE = 100;
// what a customer sees: the attributes shown on the store's pages, prices as the Bangalore store view sells them
const ATTRS = 'custom_attributesV2(filters: { is_visible_on_front: true }) { items { code ... on AttributeValue { value } ... on AttributeSelectedOptions { selected_options { label } } } }';
const PRICE = 'price_range { minimum_price { regular_price { value } final_price { value } } maximum_price { regular_price { value } final_price { value } } }';
const ITEM = `__typename uid sku name url_key stock_status categories { uid name level url_path } ${PRICE} small_image { url } media_gallery { url } short_description { html } description { html } ${ATTRS}
  ... on ConfigurableProduct { configurable_options { attribute_code label values { label } } variants { attributes { code label } product { sku name stock_status ${PRICE} small_image { url } ${ATTRS} } } }
  ... on BundleProduct { items { title required options { quantity product { sku name } } } }
  ... on GroupedProduct { items { qty product { sku name } } }`;
// the same product without its description and its variants' attributes and pictures, for one the store can't answer in full
const ITEM_LIGHT = `__typename uid sku name url_key stock_status categories { uid name level url_path } ${PRICE} small_image { url } media_gallery { url } short_description { html } ${ATTRS}
  ... on ConfigurableProduct { configurable_options { attribute_code label values { label } } variants { attributes { code label } product { sku name stock_status ${PRICE} } } }`;
const queryLight = (page: number, sort: string) => `{ products(filter: { price: { from: "0" } }, pageSize: 1, currentPage: ${page}, sort: { ${sort} }) { total_count page_info { total_pages } items { ${ITEM_LIGHT} } } }`;
const query = (page: number, sort: string, size = SIZE) => `{ products(filter: { price: { from: "0" } }, pageSize: ${size}, currentPage: ${page}, sort: { ${sort} }) { total_count page_info { total_pages } items { ${ITEM} } } }`;
// a field named like a cost is never kept, whatever the store marks visible
const COST = /vendor_mapping|transfer|buying|purchase|cost|margin|wastage|pir\b/i;
const clean = (attrs?: { items: { code: string }[] }) => attrs && { items: attrs.items.filter((a) => !COST.test(a.code)) };

async function ask(q: string, tries = 2): Promise<{ data?: { products: { total_count: number; page_info: { total_pages: number }; items: Record<string, unknown>[] } }; errors?: { message: string }[] }> {
  for (let t = 1; ; t++) {
    try {
      const r = await fetch(STORE, { method: 'POST', headers: HEADERS, body: JSON.stringify({ query: q }), signal: AbortSignal.timeout(130_000) });
      if (r.ok) { const j = await r.json() as never; return j; }
      if (t >= tries) throw new Error(`the store answered ${r.status}`);
    } catch (e) { if (t >= tries) throw e; }
    await new Promise((res) => setTimeout(res, 2000 * t));
  }
}

// --dates: when each product was made in the store and last changed there, and its stock, its variants with it (PD, 7 Nov
// 2026: are they all live, or are some from years ago and most likely deprecated): dates.json
if (arg('--dates')) {
  const FILE = path.join(OUT, 'dates.json');
  // and what maps it to HomeLane's systems (its SAP and Automat codes, where it is served, how it is sourced): these
  // attributes only, never any other the listing carries
  const KEEP = ['sap_sku', 'automat_sku', 'serving_area', 'sourcing_type', 'procurement_type', 'item_type', 'bom_type', 'special_from_date'];
  type A = { code: string; value?: string; selected_options?: { label: string }[] };
  type P = { created_at?: string | null; updated_at?: string | null; stock_status?: string | null; custom_attributesV2?: { items: A[] } };
  const out: Record<string, { made: string | null; changed: string | null; stock: string | null; maps: Record<string, string>; parent?: string }> = {};
  const one = (x: P) => ({ made: x.created_at ?? null, changed: x.updated_at ?? null, stock: x.stock_status ?? null,
    maps: Object.fromEntries((x.custom_attributesV2?.items ?? []).filter((a) => KEEP.includes(a.code)).map((a) => [a.code, a.value ?? (a.selected_options ?? []).map((o) => o.label).join(', ')])) });
  const LIST = 'custom_attributesV2(filters: { used_in_product_listing: true }) { items { code ... on AttributeValue { value } ... on AttributeSelectedOptions { selected_options { label } } } }';
  const ITEM_DATES = `sku created_at updated_at stock_status ${LIST} ... on ConfigurableProduct { variants { product { sku created_at updated_at stock_status ${LIST} } } }`;
  // small pages, four at a time, each kept as it is read so a run that stops goes on from where it was: a page of
  // products with many variants, each with its attributes, is slow for the store to answer
  const DIR = path.join(OUT, 'dates-pages'), N = 25;
  let pages0 = 0;
  fs.mkdirSync(DIR, { recursive: true });
  const page = async (p: number) => {
    const file = path.join(DIR, `${String(p).padStart(4, '0')}.json`);
    if (fs.existsSync(file)) return JSON.parse(fs.readFileSync(file, 'utf8')) as { pages: number; items: ({ sku: string; variants?: { product: { sku: string } & P }[] } & P)[] };
    type D = { page_info: { total_pages: number }; items: ({ sku: string; variants?: { product: { sku: string } & P }[] } & P)[] };
    const at = (n: number, size: number) => ask(`{ products(filter: { price: { from: "0" } }, pageSize: ${size}, currentPage: ${n}, sort: { name: ASC }) { total_count page_info { total_pages } items { ${ITEM_DATES} } } }`, 3);
    let j = await at(p, N).catch(() => null);
    // a page the store's gateway times out on is read one product at a time; one that still times out is left unread
    if (!j) {
      const items: D['items'] = [];
      for (let k = 1; k <= N; k++) {
        const one = await at((p - 1) * N + k, 1).catch(() => null);
        if (!one) { console.log(`dates: unread, position ${(p - 1) * N + k}`); continue; }
        items.push(...(one.data!.products as unknown as D).items);
      }
      j = { data: { products: { total_count: 0, page_info: { total_pages: pages0 }, items } } } as never;
    }
    if (j!.errors?.length) throw new Error(`the store, page ${p}: ${j!.errors[0].message}`);
    const d = j!.data!.products as unknown as D;
    const kept = { pages: d.page_info.total_pages, items: d.items };
    fs.writeFileSync(file, JSON.stringify(kept));
    return kept;
  };
  const pages = (pages0 = (await page(1)).pages);
  let next = 1, done = 0;
  await Promise.all(Array.from({ length: 4 }, async () => {
    for (let p = next++; p <= pages; p = next++) {
      const d = await page(p);
      for (const it of d.items) { out[it.sku] = one(it); for (const v of it.variants ?? []) out[v.product.sku] = { ...one(v.product), parent: it.sku }; }
      if (++done % 50 === 0) console.log(`dates: ${done} of ${pages} pages`);
    }
  }));
  fs.writeFileSync(FILE, JSON.stringify(out));
  console.log(`${Object.keys(out).length} SKUs' dates in ${FILE}`);
  process.exit(0);
}

// --units: each product's unit of sale (selling_uom), stock unit (uom) and GST class, the labels the store prints beside a
// price, asked by SKU for every product read (its variants with it): units.json
if (arg('--units')) {
  const meta = await fetch(STORE, { method: 'POST', headers: HEADERS, body: JSON.stringify({ query: '{ customAttributeMetadataV2(attributes: [{attribute_code: "selling_uom", entity_type: "catalog_product"}, {attribute_code: "uom", entity_type: "catalog_product"}, {attribute_code: "tax_class_id", entity_type: "catalog_product"}]) { items { code options { label value } } } }' }) }).then((r) => r.json()) as { data: { customAttributeMetadataV2: { items: { code: string; options: { label: string; value: string }[] }[] } } };
  const label = Object.fromEntries(meta.data.customAttributeMetadataV2.items.map((a) => [a.code, Object.fromEntries(a.options.map((o) => [o.value, o.label]))]));
  const skus: string[] = [];
  for (const f of fs.readdirSync(PAGES).filter((x) => x.startsWith('a-'))) for (const it of JSON.parse(fs.readFileSync(path.join(PAGES, f), 'utf8')).items) skus.push(it.sku);
  const FILE = path.join(OUT, 'units.json');
  const out: Record<string, { sell: string | null; uom: string | null; gst: string | null }> = fs.existsSync(FILE) ? JSON.parse(fs.readFileSync(FILE, 'utf8')) : {};
  const row = (x: { selling_uom?: number | null; uom?: number | null }, gst: string | null) => ({ sell: x.selling_uom != null ? label.selling_uom[String(x.selling_uom)] ?? null : null, uom: x.uom != null ? label.uom[String(x.uom)] ?? null : null, gst });
  // the GST class is no field of its own on the store's GraphQL: it comes as an attribute the store lists products with
  const GST = 'custom_attributesV2(filters: { used_in_product_listing: true }) { items { code ... on AttributeSelectedOptions { selected_options { label } } } }';
  const gstOf = (x: { custom_attributesV2?: { items: { code: string; selected_options?: { label: string }[] }[] } }) => x.custom_attributesV2?.items.find((a) => a.code === 'tax_class_id')?.selected_options?.[0]?.label ?? null;
  for (let i = 0; i < skus.length; i += 50) {
    if (skus.slice(i, i + 50).every((x) => out[x])) continue;
    const q = `{ products(filter: { sku: { in: ${JSON.stringify(skus.slice(i, i + 50))} } }, pageSize: 50) { items { sku selling_uom uom ${GST} ... on ConfigurableProduct { variants { product { sku selling_uom uom } } } } } }`;
    type U = { sku: string; selling_uom?: number; uom?: number; custom_attributesV2?: { items: { code: string; selected_options?: { label: string }[] }[] } };
    const j = await ask(q) as unknown as { data?: { products: { items: (U & { variants?: { product: U }[] })[] } }; errors?: { message: string }[] };
    if (j.errors?.length) throw new Error(`the store: ${j.errors[0].message}`);
    for (const it of j.data?.products.items ?? []) { out[it.sku] = row(it, gstOf(it)); for (const v of it.variants ?? []) out[v.product.sku] = row(v.product, gstOf(it)); }
    if (i % 1000 === 0) { console.log(`units: ${i} of ${skus.length}`); fs.writeFileSync(FILE, JSON.stringify(out)); }
    await new Promise((res) => setTimeout(res, 200));
  }
  fs.writeFileSync(FILE, JSON.stringify(out));
  console.log(`units for ${Object.keys(out).length} SKUs`);
  process.exit(0);
}
const unread: { page: string; at: number; sort: string }[] = [];
if (!arg('--sum')) {
  fs.mkdirSync(PAGES, { recursive: true });
  // two passes, sorted two ways: a page boundary that moves while the store sorts ties differently loses nothing
  for (const [pass, sort] of [['a', 'name: ASC'], ['b', 'price: DESC']] as const) {
    let pages = 1;
    for (let p = 1; p <= pages; p++) {
      const file = path.join(PAGES, `${pass}-${String(p).padStart(3, '0')}.json`);
      if (fs.existsSync(file) && !arg('--again')) { if (p === 1) pages = JSON.parse(fs.readFileSync(file, 'utf8')).total_pages; continue; }
      // a page the store's gateway times out on (524: one product in it the store can't answer in time) is read again one
      // product at a time; a product that still times out is read without its variants' and description's detail, and
      // one that times out even so is written to unread.json (rule hl.read.timeout) and read again next run
      let j = await ask(query(p, sort)).catch(() => null);
      if (!j) {
        const items: Record<string, unknown>[] = [];
        let total = 0;
        for (let k = 1; k <= SIZE; k++) {
          const at = (p - 1) * SIZE + k;
          let one = await ask(query(at, sort, 1), 1).catch(() => null);
          if (!one) one = await ask(queryLight(at, sort), 1).catch(() => null);
          if (!one) { unread.push({ page: `${pass}${p}`, at, sort }); console.log(`unread: ${pass}${p} position ${at}`); continue; }
          if (one.errors?.length) throw new Error(`the store, position ${at}: ${one.errors[0].message}`);
          total = one.data!.products.total_count; items.push(...one.data!.products.items);
          if (at >= total) break;
          await new Promise((res) => setTimeout(res, 150));
        }
        j = { data: { products: { total_count: total, page_info: { total_pages: Math.ceil(total / SIZE) }, items } } };
      }
      if (j.errors?.length) throw new Error(`the store, page ${pass}${p}: ${j.errors[0].message}`);
      const d = j.data!.products;
      pages = d.page_info.total_pages;
      for (const it of d.items) {
        it.custom_attributesV2 = clean(it.custom_attributesV2 as never);
        for (const v of (it.variants as { product: Record<string, unknown> }[] | undefined) ?? []) v.product.custom_attributesV2 = clean(v.product.custom_attributesV2 as never);
      }
      fs.writeFileSync(file, JSON.stringify({ read: new Date().toISOString(), store: 'bangalore_store_view', total: d.total_count, total_pages: pages, items: d.items }));
      if (p % 10 === 0) console.log(`pass ${pass}: page ${p} of ${pages}`);
      await new Promise((res) => setTimeout(res, 400));
    }
    // the second pass only to catch what the first missed
    const seen = new Set<string>();
    for (const f of fs.readdirSync(PAGES).filter((x) => x.startsWith('a-'))) for (const it of JSON.parse(fs.readFileSync(path.join(PAGES, f), 'utf8')).items) seen.add(it.sku);
    const total = JSON.parse(fs.readFileSync(path.join(PAGES, 'a-001.json'), 'utf8')).total;
    if (pass === 'a' && seen.size >= total) break;
  }
}

fs.writeFileSync(path.join(OUT, 'unread.json'), JSON.stringify(unread, null, 1));
// the summary: products, kinds, variants, categories, prices, what a family is made of
type It = { __typename: string; sku: string; name: string; stock_status: string; categories: { name: string; url_path: string; level: number }[]; price_range: { minimum_price: { regular_price: { value: number }; final_price: { value: number } } }; media_gallery: unknown[]; variants?: unknown[]; custom_attributesV2?: { items: { code: string }[] } };
const all = new Map<string, It>();
for (const f of fs.readdirSync(PAGES).sort()) for (const it of JSON.parse(fs.readFileSync(path.join(PAGES, f), 'utf8')).items as It[]) all.set(it.sku, it);
const items = [...all.values()];
const count = <T,>(xs: T[], key: (x: T) => string) => [...xs.reduce((m, x) => m.set(key(x), (m.get(key(x)) ?? 0) + 1), new Map<string, number>())].sort((a, b) => b[1] - a[1]);
const top = (it: It) => { const sc = it.categories.filter((c) => c.url_path.startsWith('spacecraft/')).sort((a, b) => b.level - a.level)[0]; return sc ? sc.url_path.split('/').slice(1, 3).join('/') : `(not in spacecraft) ${it.categories.map((c) => c.url_path.split('/')[0]).filter((x, i, a) => a.indexOf(x) === i).join(',')}`; };
const total = JSON.parse(fs.readFileSync(path.join(PAGES, 'a-001.json'), 'utf8')).total;
const variants = items.reduce((n, it) => n + (it.variants?.length ?? 0), 0);
const lines = [
  `# The HomeLane Store's catalogue, as the Bangalore store view lists it`, '',
  `${items.length} products read of the ${total} the store lists; ${variants} variants under ${items.filter((x) => x.variants).length} configurable products. Priced: ${items.filter((x) => x.price_range.minimum_price.final_price.value > 0).length}; under MRP: ${items.filter((x) => x.price_range.minimum_price.final_price.value < x.price_range.minimum_price.regular_price.value).length}; out of stock: ${items.filter((x) => x.stock_status !== 'IN_STOCK').length}; with a picture: ${items.filter((x) => x.media_gallery.length).length}.`, '',
  '## Kinds', ...count(items, (x) => x.__typename).map(([k, n]) => `- ${k}: ${n}`), '',
  '## Where they sit in the store\'s Spacecraft tree (two levels)', ...count(items, top).map(([k, n]) => `- ${k}: ${n}`), '',
  '## Attributes shown on the store (how often)', ...count(items.flatMap((x) => (x.custom_attributesV2?.items ?? []).map((a) => a.code)), (c) => c).map(([k, n]) => `- ${k}: ${n}`),
];
fs.writeFileSync(path.join(OUT, 'summary.md'), lines.join('\n') + '\n');
console.log(lines.slice(0, 4).join('\n'));
