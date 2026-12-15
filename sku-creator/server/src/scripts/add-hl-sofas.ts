// Creates HomeLane's own sofas as drafts (catalogues/hl-sofas-*.json): one SKU per design and configuration, drawn by
// furniture.hlSofa@1. Each cites its store page (and drawing), takes its size from its model, offers only the fabrics
// its range is sold in, and is priced as the store sells it: one price (newer range), or by fabric grade (older range:
// the Gold price, plus the Diamond or Ruby premium when the fabric is in that grade; a composite price on the grade the
// model reports). Drafts stay drafts: capture thumbnails, then `npm run submit:drafts -w server -- <file>`.
//
// Usage: npm run add:hl-sofas -w server -- ../catalogues/hl-sofas-2026-10-16.json   (API must be running)
import fs from 'node:fs';
import path from 'node:path';
import { buildGeometry, toDraft, upsertEv, type Sku, type VersionFull } from '@sku/core';
import { NEW_RANGE_FABRICS, OLD_RANGE_FABRICS } from '../../../packages/core/src/generators/hlsofa/data.js';
import { ACTOR, call } from './lib/api.js';

const file = process.argv[2];
if (!file) { console.error('Usage: npm run add:hl-sofas -w server -- <hl-sofas.json>'); process.exit(1); }

interface Price { price: number; mrp: number }
interface Item {
  code: string; name: string; design: string; config: string; fabric: string; range: 'new' | 'old'; store_url: string; store_name: string;
  configuration_on_store: string; vendor_sku: string | null; dimensions_as_stated: string | null; size_source: string; reference_images: string[];
  prices: Record<string, Price>;
}
interface Bundle { sku: Sku; version: VersionFull; references: { id: string; url: string | null; title: string }[] }
const inr = (n: number) => `Rs ${n.toLocaleString('en-IN')}`;
const drawingOf = (it: Item) => (it.range === 'new' ? it.reference_images.find((u) => !/(jb|napoli|magic)-/.test(u)) ?? it.reference_images[0] : null);

const items = (JSON.parse(fs.readFileSync(path.resolve(file), 'utf8')) as { items: Item[] }).items;
const codes = new Map((await call<{ id: string; code: string }[]>('GET', '/api/skus')).map((r) => [r.code, r.id]));
const now = new Date().toISOString();
for (const it of items) {
  let id = codes.get(it.code);
  if (!id) {
    id = (await call<Bundle>('POST', '/api/skus', {
      code: it.code, name: it.name, kind: 'fixed', category_code: 'furniture.sofas', generator_key: 'furniture.hlSofa@1',
      param_defaults: { design: it.design, config: it.config, fabric: it.fabric },
    })).sku.id;
    codes.set(it.code, id);
  }
  let b = await call<Bundle>('GET', `/api/skus/${id}`);
  if (b.version.state !== 'draft') { console.log(`${it.code.padEnd(30)} ${b.version.state}, left as it is`); continue; }
  const pageNote = `${it.store_name}: ${it.configuration_on_store}; ${Object.entries(it.prices).map(([g, p]) => `${g === 'single' ? '' : `${g} `}${inr(p.price)} (MRP ${inr(p.mrp)})`).join(', ')}${it.dimensions_as_stated ? `; dimensions ${it.dimensions_as_stated}` : ''}; read ${now.slice(0, 10)}`;
  for (const [title, url, notes] of [[`HomeLane Store: ${it.store_name} sofa`, it.store_url, pageNote], ...(drawingOf(it) ? [[`HomeLane Store: ${it.store_name} dimension drawing`, drawingOf(it)!, 'the store\'s own front and side dimension drawing (inches)']] : [])] as [string, string, string][]) {
    if (b.references.some((r) => r.url === url)) continue;
    b = await call<Bundle>('POST', `/api/skus/${id}/references`, { ref_type: 'url', title: title.slice(0, 200), url, notes: notes.slice(0, 900) });
  }
  const page = b.references.find((r) => r.url === it.store_url)!.id, drawing = drawingOf(it) ? b.references.find((r) => r.url === drawingOf(it))!.id : null;
  const d = toDraft(b.sku, b.version);
  d.sku.brand = 'HomeLane';
  // the SKU is one design in one configuration; it offers only its range's fabrics on sale
  const fabrics = (it.range === 'new' ? NEW_RANGE_FABRICS : OLD_RANGE_FABRICS).filter((f) => f.sold);
  d.body.parameters = d.body.parameters.map((p) => {
    if (p.key === 'design') return { ...p, default_value: it.design, options: (p.options ?? []).filter((o) => o.value === it.design) };
    if (p.key === 'config') return { ...p, default_value: it.config, options: (p.options ?? []).filter((o) => o.value === it.config) };
    if (p.key === 'fabric') return { ...p, default_value: it.fabric, options: fabrics.map((f) => ({ value: f.id, label: `${f.name} (${f.collection})` })) };
    return p;
  });
  // overall size from its own model, which is drawn to the store's drawing or the page's stated size
  const ir = buildGeometry({ ...b.version, parameters: d.body.parameters } as VersionFull)!;
  for (const [k, v] of [['width_mm', ir.bounds.w], ['depth_mm', ir.bounds.d], ['height_mm', ir.bounds.h]] as const) {
    d.body[k] = Math.round(v);
    upsertEv(d.body, { field_path: k, value: Math.round(v), reference_id: drawing ?? page, locator: `the furniture.hlSofa@1 model, drawn to ${it.size_source}`,
      quote: it.dimensions_as_stated ? `page: ${it.dimensions_as_stated}` : null, method: 'derived', confidence: 'high', confirmed_by: null, confirmed_at: null });
  }
  if (it.prices.single) {
    d.body.pricing_model = 'fixed';
    d.body.pricing = { mrp: it.prices.single.price };
  } else {
    const g = it.prices.gold, dm = it.prices.diamond, rb = it.prices.ruby;
    d.body.pricing_model = 'composite';
    d.body.pricing = { base: g.price, terms: [
      { metric: 'grade_diamond', label: 'Diamond grade fabric', rate: dm.price - g.price },
      { metric: 'grade_ruby', label: 'Ruby grade fabric', rate: rb.price - g.price },
    ] };
  }
  upsertEv(d.body, { field_path: 'pricing', value: d.body.pricing, reference_id: page,
    locator: `HomeLane Store selling price (the page's product data), Bangalore, ${now.slice(0, 10)}: ${it.configuration_on_store}${it.prices.single ? '' : ', by fabric grade'}`,
    quote: Object.entries(it.prices).map(([gr, p]) => `${gr === 'single' ? '' : `${gr}: `}${inr(p.price)} (MRP ${inr(p.mrp)})`).join('; '),
    method: 'manual', confidence: 'high', confirmed_by: ACTOR, confirmed_at: now });
  await call('PUT', `/api/versions/${b.version.id}`, { sku: d.sku, version: d.body });
  const shown = it.prices.single ? inr(it.prices.single.price) : `${inr(it.prices.gold.price)} to ${inr(it.prices.ruby.price)}`;
  console.log(`${it.code.padEnd(30)} draft  ${shown.padStart(22)}  ${Math.round(ir.bounds.w)} x ${Math.round(ir.bounds.d)} x ${Math.round(ir.bounds.h)} mm`);
}
