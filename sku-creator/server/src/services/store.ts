// The HomeLane Store as a source (PD, 20 Oct 2026: "go to homelanestore.com and start adding modules and SKUs in bulk
// from that into our catalogue"). Two jobs, one at a time, in the background:
//   read  mirrors the store's Spacecraft collection (its public catalogue, the GraphQL the store's own pages use) into
//         store_product: each product, and each size option of one sold in sizes, with its brand, selling price and MRP,
//         stated size and what the store shows its customers. Never anything it doesn't (vendor or buying prices).
//   make  makes a ready-made SKU of each row that has a stated size and no SKU yet: in our category for its store type,
//         drawn at the store's size by the generator for its kind (a bed recipe, the sofa, table or appliance proxy, else
//         a block), priced at the store's selling price, its page cited for the size and the price, its brand recorded.
//         A row another SKU already covers (it cites the page, or has the name, category and size) is skipped, saying
//         which. With send, each goes for Category check; the Category team approves.
//   restyle (PD, 21 Oct 2026: "check if the SKUs ... are all showcasing the right colours, images, and more details
//         accurately"): each SKU made from a row drawn as what it is (a chair as a chair, storage with its doors and
//         drawers, a light, a sink), in the store's colours (shades of their own, store-<finish>-<colour>), its photo as
//         its picture, the store's details in its notes; a new version, sent for check (its size fix folded in); the
//         picture shows once it is approved (an approved version's pictures are frozen with it)
//   resize reads every row's size again as the store states it (PD, 21 Oct 2026: a size given with no unit had been read
//         as millimetres, a coffee table's "48x20x16" inches made 48 mm), keeps it, and gives each SKU made from a row
//         whose size it changes a new version at that size, citing the page and how the unit was read, sent for check.
// Wallpapers, curtains, mattresses and headboards (sold by the metre or in thousands of fabric options), services and
// custom work are not read: they are surfaces, fabrics and site work, made another way.

import { SOURCE_CHECK, toDraft, upsertEv, type Sku, type VersionBody } from '@sku/core';
import { categoryFor, detailsOf, drawingFor, lookFor, nameOf, orderFor, parseDims, STORE_SECTIONS, storeShadeCode } from './storeMap.js';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { getGenerator, type BedRecipe, type MaterialSlot, type Parameter } from '@sku/core';
import { storeBuffer } from './storage.js';

export { categoryFor, drawingFor, nameOf, orderFor, parseDims, STORE_SECTIONS };
import { one, rows } from '../db.js';
import { createSku, getBundle, getSku, HttpError, runWorkflow, saveDraft, startNewVersion } from './repo.js';

const STORE = 'https://www.homelanestore.com';
const GRAPHQL = `${STORE}/graphql`;
const HEADERS = { 'content-type': 'application/json', 'user-agent': 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/129.0 Safari/537.36' };

// ------------------------------------------------------------------ the jobs
type Job = { kind: 'read' | 'make' | 'resize' | 'restyle' | null; running: boolean; started_at: string | null; finished_at: string | null; by: string | null;
  total: number; done: number; made: number; sent: number; skipped: Record<string, number>; errors: string[]; note: string | null };
const job: Job = { kind: null, running: false, started_at: null, finished_at: null, by: null, total: 0, done: 0, made: 0, sent: 0, skipped: {}, errors: [], note: null };
export const storeJob = () => ({ ...job, errors: job.errors.slice(-12) });
function begin(kind: 'read' | 'make' | 'resize' | 'restyle', by: string) {
  if (job.running) throw new HttpError(409, `The store ${job.kind === 'read' ? 'read' : 'import'} is already running (${job.done} of ${job.total}).`);
  Object.assign(job, { kind, running: true, started_at: new Date().toISOString(), finished_at: null, by, total: 0, done: 0, made: 0, sent: 0, skipped: {}, errors: [], note: null });
}
const end = (note: string | null = null) => Object.assign(job, { running: false, finished_at: new Date().toISOString(), note });
const skip = (why: string) => { job.skipped[why] = (job.skipped[why] ?? 0) + 1; };

const ATTRS = `custom_attributesV2(filters: { is_visible_on_front: true }) { items { code ... on AttributeValue { value } ... on AttributeSelectedOptions { selected_options { label } } } }`;
const PRICE = 'price_range { minimum_price { final_price { value } regular_price { value } } }';
const QUERY = `query($path: String!, $page: Int!) { products(filter: { category_url_path: { eq: $path } }, pageSize: 40, currentPage: $page) {
  total_count page_info { total_pages }
  items { __typename sku name url_key stock_status ${PRICE} small_image { url } categories { url_path } ${ATTRS}
    ... on ConfigurableProduct { variants { attributes { code label } product { sku name stock_status ${PRICE} small_image { url } ${ATTRS} } } } } } }`;
interface GqlAttr { code: string; value?: string; selected_options?: { label: string }[] }
interface GqlProduct { __typename?: string; sku: string; name: string; url_key?: string; stock_status: string; price_range: { minimum_price: { final_price: { value: number }; regular_price: { value: number } } };
  small_image?: { url: string } | null; categories?: { url_path: string }[]; custom_attributesV2?: { items: GqlAttr[] } | null;
  variants?: { attributes: { code: string; label: string }[]; product: GqlProduct }[] }

const SKIP_ATTRS = new Set(['name', 'description', 'short_description', 'url_key', 'image', 'small_image', 'thumbnail', 'swatch_image', 'care_instructions', 'warranty_terms', 'additional_information', 'meta_title', 'meta_description', 'meta_keyword']);
const attrsOf = (p: GqlProduct) => Object.fromEntries((p.custom_attributesV2?.items ?? [])
  .map((a) => [a.code, (a.value ?? (a.selected_options ?? []).map((o) => o.label).join(', ')).trim()] as [string, string])
  .filter(([k, v]) => v && !SKIP_ATTRS.has(k) && v.length <= 200));
// the store's image CDN no longer answers; the same file is under the store's own /media
const imageOf = (p: GqlProduct) => { const u = p.small_image?.url ?? ''; const m = /\/media\/catalog\/product(\/[^?]+)/.exec(u); return m && !/placeholder/.test(m[1]) ? `${STORE}/media/catalog/product${m[1]}` : null; };

async function gql<T>(query: string, variables: Record<string, unknown>): Promise<T> {
  for (let attempt = 0; ; attempt++) {
    try {
      const r = await fetch(GRAPHQL, { method: 'POST', headers: HEADERS, body: JSON.stringify({ query, variables }), signal: AbortSignal.timeout(60_000) });
      const d = await r.json() as { data?: T; errors?: { message: string }[] };
      if (!r.ok || d.errors?.length) throw new Error(d.errors?.[0]?.message ?? `the store answered ${r.status}`);
      return d.data!;
    } catch (e) { if (attempt >= 2) throw e; await new Promise((res) => setTimeout(res, 2000 * (attempt + 1))); }
  }
}

/** Read the store's sections into store_product (all, or the ones named). A row a SKU was made from keeps its link. */
export function readStore(sections: string[] | null, by: string) {
  begin('read', by);
  const list = STORE_SECTIONS.filter((s) => !sections?.length || sections.includes(s.path));
  void (async () => {
    try {
      for (const sec of list) {
        let page = 1, pages = 1;
        while (page <= pages) {
          const d = await gql<{ products: { total_count: number; page_info: { total_pages: number }; items: GqlProduct[] } }>(QUERY, { path: sec.path, page });
          pages = d.products.page_info.total_pages;
          if (page === 1) job.total += d.products.total_count;
          for (const p of d.products.items) {
            const url = `${STORE}/${p.url_key ?? ''}`;
            const path = (p.categories ?? []).map((c) => c.url_path).filter((x) => x.startsWith(`${sec.path}/`) || x === sec.path).sort((a, b) => b.length - a.length)[0] ?? sec.path;
            const parentAttrs = attrsOf(p);
            const rowsOf: { prod: GqlProduct; parent: string | null; options: Record<string, string> }[] = p.variants?.length
              ? p.variants.map((v) => ({ prod: v.product, parent: p.sku, options: Object.fromEntries(v.attributes.map((a) => [a.code, a.label])) }))
              : [{ prod: p, parent: null, options: {} }];
            for (const r of rowsOf) {
              const attrs = { ...parentAttrs, ...attrsOf(r.prod) };
              const category = categoryFor(sec.path, path, r.prod.name, attrs);
              const dims = orderFor(category, parseDims(attrs.dimensions, category));
              const price = r.prod.price_range.minimum_price.final_price.value, mrp = r.prod.price_range.minimum_price.regular_price.value;
              await one(`insert into store_product (sku, parent_sku, name, url, section, store_path, category_code, brand, price, mrp, stock, dims_text, w_mm, d_mm, h_mm, dims_labelled, options, attrs, image, read_at)
                  values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19, now())
                  on conflict (sku) do update set parent_sku = excluded.parent_sku, name = excluded.name, url = excluded.url, section = excluded.section, store_path = excluded.store_path,
                    category_code = excluded.category_code, brand = excluded.brand, price = excluded.price, mrp = excluded.mrp, stock = excluded.stock, dims_text = excluded.dims_text,
                    w_mm = excluded.w_mm, d_mm = excluded.d_mm, h_mm = excluded.h_mm, dims_labelled = excluded.dims_labelled, options = excluded.options, attrs = excluded.attrs,
                    image = excluded.image, read_at = now()
                  returning sku`,
                [r.prod.sku, r.parent, nameOf(r.prod.name, r.options), url, sec.path, path, category, attrs.brand ?? null,
                  price || null, mrp || null, r.prod.stock_status, attrs.dimensions ?? null, dims?.w ?? null, dims?.d ?? null, dims?.h ?? null, dims?.labelled ?? null,
                  JSON.stringify(r.options), JSON.stringify(attrs), imageOf(r.prod) ?? imageOf(p)]);
              job.made++;
            }
            job.done++;
          }
          page++;
          await new Promise((res) => setTimeout(res, 300));   // gently: one page at a time
        }
      }
      end(`${job.made} products and size options read from ${list.length} sections`);
    } catch (e) { job.errors.push((e as Error).message); end(`stopped: ${(e as Error).message}`); }
  })();
  return storeJob();
}

const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
const codeOf = (storeSku: string) => `HLS-${storeSku.toUpperCase().replace(/[^A-Z0-9-]+/g, '-').replace(/-+/g, '-').replace(/^-|-$/g, '')}`.slice(0, 40);
const inr = (n: number) => `Rs ${Math.round(n).toLocaleString('en-IN')}`;

interface Row { sku: string; parent_sku: string | null; name: string; url: string; section: string; store_path: string | null; category_code: string; brand: string | null;
  price: number | null; mrp: number | null; stock: string; dims_text: string | null; w_mm: number | null; d_mm: number | null; h_mm: number | null; dims_labelled: boolean | null;
  options: Record<string, string>; attrs: Record<string, string>; image: string | null }

/** Make a SKU of each store row with a stated size and a price, and no SKU yet (all, the sections named, at most limit). */
export function makeFromStore(o: { sections?: string[] | null; limit?: number | null; send?: boolean }, by: string) {
  begin('make', by);
  void (async () => {
    try {
      const list = await rows<Row>(`select sku, parent_sku, name, url, section, store_path, category_code, brand, price::float as price, mrp::float as mrp, stock, dims_text,
          w_mm::float as w_mm, d_mm::float as d_mm, h_mm::float as h_mm, dims_labelled, options, attrs, image
        from store_product where sku_id is null and skipped is null ${o.sections?.length ? 'and section = any($1)' : ''} order by section, name limit ${Math.max(1, Math.min(o.limit ?? 100000, 100000))}`,
        o.sections?.length ? [o.sections] : []);
      job.total = list.length;
      // what the catalogue has: the store pages its SKUs cite, and each SKU's name, category and size
      const cites = await rows<{ url: string; sku_id: string; code: string; name: string; w: number | null; d: number | null; h: number | null }>(
        `select r.url, s.id as sku_id, s.code, s.name, v.width_mm::float as w, v.depth_mm::float as d, v.height_mm::float as h
           from reference_doc r join sku s on s.id = r.sku_id left join sku_version v on v.id = coalesce(s.current_version_id, (select id from sku_version x where x.sku_id = s.id order by version_no desc limit 1))
          where r.url like '${STORE}/%' and s.status <> 'discontinued'`);
      const named = await rows<{ id: string; code: string; name: string; category: string; w: number | null; d: number | null; h: number | null }>(
        `select s.id, s.code, s.name, c.code as category, v.width_mm::float as w, v.depth_mm::float as d, v.height_mm::float as h
           from sku s join category c on c.id = s.category_id left join sku_version v on v.id = coalesce(s.current_version_id, (select id from sku_version x where x.sku_id = s.id order by version_no desc limit 1))
          where s.status <> 'discontinued' and s.kind = 'fixed'`);
      const near = (a: number | null, b: number | null) => a != null && b != null && Math.abs(a - b) <= 50;
      for (const r of list) {
        job.done++;
        const why = (w: string) => one(`update store_product set skipped = $2 where sku = $1 returning sku`, [r.sku, w]).then(() => skip(w.replace(/:.*$/, '')));
        if (!(r.price && r.price > 0)) { await why('no price'); continue; }
        if (r.w_mm == null || r.d_mm == null || r.h_mm == null) { await why('no size stated'); continue; }
        if (r.stock !== 'IN_STOCK') { await why('out of stock'); continue; }
        const opt = Object.values(r.options).join(' ').toLowerCase();
        const cited = cites.filter((c) => c.url === r.url && (!r.parent_sku || !opt || norm(c.name).includes(norm(opt)) || (near(c.w, r.w_mm) && near(c.d, r.d_mm))));
        if (cited.length) { await one(`update store_product set sku_id = $2, skipped = $3 where sku = $1 returning sku`, [r.sku, cited[0].sku_id, `already made: ${cited[0].code}`]); skip('already made'); continue; }
        const twin = named.find((x) => x.category === r.category_code && norm(x.name) === norm(r.name) && near(x.w, r.w_mm) && near(x.d, r.d_mm) && near(x.h, r.h_mm));
        if (twin) { await why(`duplicate: ${twin.code}`); continue; }
        try {
          const code = codeOf(r.sku);
          if (await one(`select 1 as x where sku_by_code($1) is not null`, [code])) { await why(`code taken: ${code}`); continue; }
          const draw = drawingFor(r.category_code, r.name);
          const id = await createSku({ code, name: r.name.slice(0, 160), kind: 'fixed', category_code: r.category_code, generator_key: draw.generator, brand: r.brand?.slice(0, 80) ?? null, param_defaults: draw.params }, by,
            `From the HomeLane Store (${r.url})`);
          const read = new Date().toISOString();
          const note = [`${r.name}${Object.keys(r.options).length ? ` (${Object.entries(r.options).map(([k, v]) => `${k}: ${v}`).join(', ')})` : ''}`, `${inr(r.price)}${r.mrp && r.mrp > r.price ? ` (MRP ${inr(r.mrp)})` : ''}`,
            r.dims_text ? `size as stated: ${r.dims_text}` : null, ...['primary_material', 'secondary_material', 'color', 'finish', 'warranty'].filter((k) => r.attrs[k]).map((k) => `${k.replace(/_/g, ' ')}: ${r.attrs[k]}`),
            r.image ? `photo: ${r.image}` : null, `store SKU ${r.sku}`, `read ${read.slice(0, 10)}`].filter(Boolean).join('; ');
          const ref = await one<{ id: string }>(`insert into reference_doc (sku_id, ref_type, title, url, notes, added_by) values ($1, 'url', $2, $3, $4, $5) returning id`,
            [id, `HomeLane Store: ${r.name}`.slice(0, 200), r.url, note.slice(0, 900), by]);
          const b = await getBundle(id);
          const d = toDraft(b.sku as Sku, b.version);
          d.body.mount = draw.mount;
          // the size the store states: confirmed against the page where it labels width, depth and height; where it gives
          // three numbers unlabelled, read in that order and left for the Category checker to confirm
          for (const [k, v, label] of [['width_mm', r.w_mm, 'width'], ['depth_mm', r.d_mm, 'depth'], ['height_mm', r.h_mm, 'height']] as const) {
            (d.body as VersionBody & Record<string, number>)[k] = v;
            upsertEv(d.body, { field_path: k, value: v, reference_id: ref!.id,
              locator: r.dims_labelled ? `the store's product details: Dimensions (${label})`
                : /beds$/.test(r.category_code) ? `the store's product details: Dimensions, unlabelled; a bed's length is its longest side and its height its shortest`
                : `the store's product details: Dimensions, read as width x depth x height (the store doesn't label them)`,
              quote: `Dimensions: ${r.dims_text}`.slice(0, 500), method: 'heuristic', confidence: r.dims_labelled ? 'high' : 'medium',
              confirmed_by: r.dims_labelled ? SOURCE_CHECK : null, confirmed_at: r.dims_labelled ? read : null });
          }
          d.body.pricing_model = 'fixed';
          d.body.pricing = { mrp: Math.round(r.price) };
          upsertEv(d.body, { field_path: 'pricing', value: d.body.pricing, reference_id: ref!.id,
            locator: `HomeLane Store selling price, Bangalore store view, ${read.slice(0, 10)}`, quote: `${inr(r.price)}${r.mrp && r.mrp > r.price ? ` (MRP ${inr(r.mrp)})` : ''}`,
            method: 'heuristic', confidence: 'high', confirmed_by: SOURCE_CHECK, confirmed_at: read });
          await saveDraft(b.version.id, d.sku, d.body, by);
          await one(`update store_product set sku_id = $2, skipped = null where sku = $1 returning sku`, [r.sku, id]);
          job.made++;
          named.push({ id, code, name: r.name, category: r.category_code, w: r.w_mm, d: r.d_mm, h: r.h_mm });
          if (o.send) {
            try { await runWorkflow('submit', b.version.id, by, `From the HomeLane Store: its page, size and selling price (${r.url})`); job.sent++; }
            catch (e) { job.errors.push(`${code}: kept as a draft, ${(e as Error).message}`.slice(0, 300)); }
          }
        } catch (e) { job.errors.push(`${r.sku}: ${(e as Error).message}`.slice(0, 300)); skip('failed'); }
      }
      end(`${job.made} SKUs made${o.send ? `, ${job.sent} sent for Category check` : ''}`);
    } catch (e) { job.errors.push((e as Error).message); end(`stopped: ${(e as Error).message}`); }
  })();
  return storeJob();
}

/** The store's photo as a picture: fetched, made a 360 px PNG on this Mac (sips), kept as an asset; null without one. */
async function pictureOf(url: string | null): Promise<{ id: string } | null> {
  if (!url) return null;
  const r = await fetch(url, { headers: HEADERS }).catch(() => null);
  if (!r?.ok) return null;
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'store-photo-'));
  try {
    const src = path.join(dir, 'photo'), out = path.join(dir, 'thumb.png');
    fs.writeFileSync(src, Buffer.from(await r.arrayBuffer()));
    execFileSync('sips', ['-Z', '360', '-s', 'format', 'png', src, '--out', out], { stdio: 'ignore', timeout: 20000 });
    return await storeBuffer(fs.readFileSync(out), 'thumbnail.png', 'image/png');
  } catch { return null; } finally { fs.rmSync(dir, { recursive: true, force: true }); }
}

/** Each SKU made from a row: drawn as what it is, in the store's colours, its photo its picture, its details noted. */
export function restyleFromStore(o: { send?: boolean; limit?: number | null; only?: string | null }, by: string) {
  begin('restyle', by);
  void (async () => {
    try {
      const list = await rows<{ sku: string; url: string; name: string; category_code: string; dims_text: string | null; attrs: Record<string, string>; options: Record<string, string>; image: string | null; sku_id: string }>(
        `select p.sku, p.url, p.name, p.category_code, p.dims_text, p.attrs, p.options, p.image, p.sku_id from store_product p join sku s on s.id = p.sku_id
          where s.status = 'current' and p.skipped is null ${o.only ? 'and s.code like $1' : ''} order by p.section, p.name limit ${Math.max(1, Math.min(o.limit ?? 100000, 100000))}`, o.only ? [`${o.only}%`] : []);
      job.total = list.length;
      const done = new Set<string>();
      for (const r of list) {
        job.done++;
        if (done.has(r.sku_id)) continue;   // a SKU two rows point at (a size option read twice) once
        done.add(r.sku_id);
        try {
          const look = lookFor(r.category_code, r.name, r.attrs ?? {}, r.options ?? {}, { h: (await one<{ h: number }>(`select height_mm::float as h from sku_version where id = (select coalesce((select id from sku_version x where x.sku_id = $1 and x.state in ('draft', 'in_review') order by version_no desc limit 1), current_version_id) from sku where id = $1)`, [r.sku_id]))?.h });
          const g = getGenerator(look.generator)!;
          // its colours as shades of their own, citing the store
          for (const sl of look.slots) await one(`insert into shade (code, finish_code, name, preview_hex, status, source, source_url) values ($1, $2, $3, $4, 'current', 'HomeLane Store', $5)
              on conflict (code) do nothing returning code`, [storeShadeCode(sl.finish, sl.name), sl.finish, sl.name.slice(0, 80), sl.hex, r.url]);
          const pic = await pictureOf(r.image);
          // (an approved version's pictures are frozen with it: the picture goes on the new version)
          const b0 = await getBundle(r.sku_id);
          // the version it goes into: the one waiting for check (its size fix) back to draft, else a new one
          let vid = b0.version.state === 'draft' ? b0.version.id : null;
          if (b0.version.state === 'in_review') { await runWorkflow('recall', b0.version.id, by, 'Back to draft to bring in its colours, picture and shape from the store'); vid = b0.version.id; }
          if (!vid) vid = await startNewVersion(r.sku_id, by);
          const b = await getBundle(r.sku_id, vid);
          const d = toDraft(b.sku as Sku, b.version);
          const keep = Object.fromEntries((d.body.parameters ?? []).map((p) => [p.key, p.default_value]));
          const same = d.body.generator_key === g.key;
          d.body.generator_key = g.key;
          d.body.mount = look.mount;
          d.body.parameters = g.params.map((p): Parameter => {
            const v = look.params[p.key] ?? (same ? keep[p.key] : undefined);
            return v === undefined ? p : { ...p, default_value: v };
          });
          const oldSlots = new Map((d.body.slots ?? []).map((x) => [x.slot_key, x]));
          d.body.slots = g.slots.map((t, i): MaterialSlot => {
            const sl = look.slots.find((x) => x.slot_key === t.slot_key), old = oldSlots.get(t.slot_key);
            const finishes = sl ? [sl.finish] : old?.options?.map((x) => x.finish_code) ?? ['laminate'];
            return { slot_key: t.slot_key, label: sl?.label ?? t.label, substrate_code: old?.substrate_code ?? null, sort_order: i,
              default_shade_code: sl ? storeShadeCode(sl.finish, sl.name) : old?.default_shade_code ?? null, options: finishes.map((f) => ({ finish_code: f, shade_code: null })) };
          });
          if (look.recipe) d.body.geometry = { ...(d.body.geometry ?? {}), recipe: look.recipe as unknown as BedRecipe };
          const ref = await one<{ id: string }>(`select id from reference_doc where sku_id = $1 and url = $2 order by created_at limit 1`, [r.sku_id, r.url]);
          for (const sl of look.slots) upsertEv(d.body, { field_path: `slot.${sl.slot_key}`, value: storeShadeCode(sl.finish, sl.name), reference_id: ref?.id ?? null,
            locator: `the store's product details: ${sl.from === 'its colour' ? 'Colour' : sl.from === 'its second colour' ? 'Colour (its second)' : sl.from === 'its leg material' ? 'Leg material' : sl.from}`, quote: `${sl.name} (shown ${sl.hex})`.slice(0, 200),
            method: ref ? 'heuristic' : 'manual', confidence: 'medium', confirmed_by: null, confirmed_at: null });
          const details = detailsOf(r.attrs ?? {}, r.options ?? {});
          d.body.notes = [`From the HomeLane Store: ${r.name}.`, details ? `${details}.` : null, look.generator !== 'proxy.box@1' ? `Drawn as ${g.label.replace(/ \(template\)/, '').toLowerCase()}${look.params.style ? `, ${String(look.params.style).replace(/_/g, ' ')}` : ''}${look.params.appliance ? `, ${look.params.appliance}` : ''}.` : null].filter(Boolean).join(' ').slice(0, 1900);
          await saveDraft(vid, d.sku, d.body, by);
          if (pic) await one(`insert into sku_version_asset (version_id, role, asset_id) values ($1, 'thumbnail', $2) on conflict (version_id, role) do update set asset_id = excluded.asset_id returning version_id`, [vid, pic.id]);
          job.made++;
          if (o.send) {
            try { await runWorkflow('submit', vid, by, `From the HomeLane Store: its colours (${look.slots.map((x) => `${x.slot_key} ${x.name}`).join(', ') || 'as stated'}), picture and shape (${g.label})${b0.version.state === 'in_review' ? ', with its size read again' : ''}`.slice(0, 480)); job.sent++; }
            catch (e) { job.errors.push(`${b.sku.code}: kept as a draft, ${(e as Error).message}`.slice(0, 300)); }
          }
        } catch (e) { job.errors.push(`${r.sku}: ${(e as Error).message}`.slice(0, 300)); skip('failed'); }
      }
      // a store colour nothing uses any more (one an earlier run named) goes
      await one(`with gone as (delete from shade s where s.code like 'store-%' and not exists (select 1 from sku_material_slot m where m.default_shade_code = s.code)
                   and not exists (select 1 from sku_slot_option o where o.shade_code = s.code) returning 1) select count(*)::int as n from gone`);
      end(`${job.made} SKUs restyled from the store${o.send ? `, ${job.sent} sent for Category check` : ''}`);
    } catch (e) { job.errors.push((e as Error).message); end(`stopped: ${(e as Error).message}`); }
  })();
  return storeJob();
}

const UNIT = { cm: 'centimetres', in: 'inches' } as const;

/** Read every row's size again and keep it; a SKU made from a row whose size that changes gets a new version at it. */
export function resizeFromStore(o: { send?: boolean }, by: string) {
  begin('resize', by);
  void (async () => {
    try {
      const list = await rows<{ sku: string; url: string; name: string; category_code: string; dims_text: string | null; w_mm: number | null; d_mm: number | null; h_mm: number | null; sku_id: string | null; skipped: string | null }>(
        `select sku, url, name, category_code, dims_text, w_mm::float as w_mm, d_mm::float as d_mm, h_mm::float as h_mm, sku_id, skipped from store_product order by section, name`);
      // (only SKUs the import made from a row: one it found already made, a curated piece citing the page, is not its to change)
      job.total = list.length;
      for (const r of list) {
        job.done++;
        const d = orderFor(r.category_code, parseDims(r.dims_text, r.category_code));
        if (d ? d.w === r.w_mm && d.d === r.d_mm && d.h === r.h_mm : r.w_mm == null) continue;
        await one(`update store_product set w_mm = $2, d_mm = $3, h_mm = $4, dims_labelled = $5,
                     skipped = case when skipped = 'no size stated' and $2::numeric is not null then null else skipped end where sku = $1 returning sku`,
          [r.sku, d?.w ?? null, d?.d ?? null, d?.h ?? null, d?.labelled ?? null]);
        skip('size read again');
        if (!r.sku_id || !d || r.skipped) continue;
        try {
          const sku = await getSku(r.sku_id);
          if (sku.status !== 'current') { skip(`its SKU is ${sku.status}`); continue; }
          const open = (await getBundle(r.sku_id)).version;
          if (open.state === 'in_review') { job.errors.push(`${sku.code}: waiting for Category check, left as it is (size now read ${d.w} x ${d.d} x ${d.h} mm)`); continue; }
          if (open.width_mm === d.w && open.depth_mm === d.d && open.height_mm === d.h) continue;
          const vid = open.state === 'draft' ? open.id : await startNewVersion(r.sku_id, by);
          const b = await getBundle(r.sku_id, vid);
          const draft = toDraft(b.sku as Sku, b.version);
          const ref = await one<{ id: string }>(`select id from reference_doc where sku_id = $1 and url = $2 order by created_at limit 1`, [r.sku_id, r.url]);
          const how = d.unit ? `no unit stated: read in ${UNIT[d.unit]}, the unit its sizes fit as a ${r.category_code.replace(/^.*\./, '').replace(/-/g, ' ').replace(/s$/, '')}` : null;
          const order = d.labelled ? null : /beds$/.test(r.category_code) ? "a bed's length its longest side and its height its shortest"
            : /coffee-tables$/.test(r.category_code) ? "a coffee table's width its longest side and its height its shortest"
            : /sofas$/.test(r.category_code) && d.w === Math.max(d.w, d.d, d.h) ? "a sofa's width its longest side, the other two as listed"
            : 'read as width x depth x height (the store does not label them)';
          const read = new Date().toISOString(), sure = d.labelled && !d.unit;
          for (const [k, v, label] of [['width_mm', d.w, 'width'], ['depth_mm', d.d, 'depth'], ['height_mm', d.h, 'height']] as const) {
            (draft.body as VersionBody & Record<string, number>)[k] = v;
            upsertEv(draft.body, { field_path: k, value: v, reference_id: ref?.id ?? null,
              locator: [`the store's product details: Dimensions${d.labelled ? ` (${label})` : ', unlabelled'}`, order, how].filter(Boolean).join('; '),
              quote: `Dimensions: ${r.dims_text}`.slice(0, 500), method: 'heuristic', confidence: sure ? 'high' : 'medium',
              confirmed_by: sure ? SOURCE_CHECK : null, confirmed_at: sure ? read : null });
          }
          await saveDraft(vid, draft.sku, draft.body, by);
          job.made++;
          if (o.send) {
            try {
              await runWorkflow('submit', vid, by, `Its size read again from the HomeLane Store: "${r.dims_text}" is ${d.w} x ${d.d} x ${d.h} mm (was ${open.width_mm} x ${open.depth_mm} x ${open.height_mm})${how ? `; ${how}` : ''}`.slice(0, 480));
              job.sent++;
            } catch (e) { job.errors.push(`${sku.code}: kept as a draft, ${(e as Error).message}`.slice(0, 300)); }
          }
        } catch (e) { job.errors.push(`${r.sku}: ${(e as Error).message}`.slice(0, 300)); skip('failed'); }
      }
      end(`${job.made} SKUs at the size read again${o.send ? `, ${job.sent} sent for Category check` : ''}`);
    } catch (e) { job.errors.push((e as Error).message); end(`stopped: ${(e as Error).message}`); }
  })();
  return storeJob();
}

/** The store as read: by section and our category, how many rows, with a size, made into SKUs, skipped and why. */
export async function storeSummary() {
  const by = await rows<{ section: string; category_code: string; n: number; sized: number; made: number; live: number; skipped: number; read_at: string | null }>(
    `select p.section, p.category_code, count(*)::int as n, count(*) filter (where p.w_mm is not null)::int as sized, count(p.sku_id)::int as made,
            count(*) filter (where s.status = 'current')::int as live, count(*) filter (where p.skipped is not null and p.sku_id is null)::int as skipped, max(p.read_at)::text as read_at
       from store_product p left join sku s on s.id = p.sku_id group by 1, 2 order by 1, 2`);
  const why = await rows<{ why: string; n: number }>(`select regexp_replace(skipped, ':.*$', '') as why, count(*)::int as n from store_product where skipped is not null group by 1 order by 2 desc`);
  return { sections: STORE_SECTIONS, by, why, job: storeJob() };
}

/** Store rows, to browse: a search, a section or category, and whether a SKU is made. */
export async function storeRows(f: { q?: string; section?: string; category?: string; state?: 'made' | 'new' | 'skipped'; limit?: number; offset?: number }) {
  const w: string[] = [], p: unknown[] = [];
  if (f.q) { p.push(`%${f.q.toLowerCase()}%`); w.push(`(lower(p.name) like $${p.length} or lower(p.sku) like $${p.length} or lower(coalesce(p.brand, '')) like $${p.length})`); }
  if (f.section) { p.push(f.section); w.push(`p.section = $${p.length}`); }
  if (f.category) { p.push(f.category); w.push(`p.category_code = $${p.length}`); }
  if (f.state === 'made') w.push('p.sku_id is not null'); else if (f.state === 'new') w.push('p.sku_id is null and p.skipped is null'); else if (f.state === 'skipped') w.push('p.skipped is not null and p.sku_id is null');
  p.push(Math.min(f.limit ?? 100, 500), f.offset ?? 0);
  return rows(`select p.sku, p.name, p.url, p.section, p.category_code, p.brand, p.price::float as price, p.mrp::float as mrp, p.dims_text, p.w_mm::float as w_mm, p.d_mm::float as d_mm, p.h_mm::float as h_mm,
      p.options, p.attrs, p.image, p.skipped, p.sku_id, s.code as sku_code, s.status::text as sku_status
    from store_product p left join sku s on s.id = p.sku_id ${w.length ? `where ${w.join(' and ')}` : ''} order by p.section, p.name limit $${p.length - 1} offset $${p.length}`, p);
}
