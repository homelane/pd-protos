// Creates HomeLane's own beds as drafts (catalogues/hl-beds-*.json): one SKU per design, size and headboard height,
// drawn by furniture.hlBed@1. Each cites its store page, takes its size from its model (drawn to the size the page
// states; the other size derived and marked so; Engwood frames estimated from the photos, which the Category checker
// confirms), offers only the fabrics or finishes its design is sold in, and is priced at the store's selling price.
// Drafts stay drafts: capture thumbnails, then `npm run submit:drafts -w server -- <file>`.
//
// Usage: npm run add:hl-beds -w server -- ../catalogues/hl-beds-2026-10-16.json   (API must be running)
import fs from 'node:fs';
import path from 'node:path';
import { buildGeometry, toDraft, upsertEv, type Sku, type VersionFull } from '@sku/core';
import { BEDS, bedFinish, SIZE_LABEL, type BedSize } from '../../../packages/core/src/generators/hlbed/data.js';
import { ACTOR, call } from './lib/api.js';

const file = process.argv[2];
if (!file) { console.error('Usage: npm run add:hl-beds -w server -- <hl-beds.json>'); process.exit(1); }

interface Item {
  code: string; name: string; design: string; size: BedSize; headboard: number | null; store_url: string; store_name: string;
  vendor_sku: string | null; dimensions_as_stated: string | null; price: number; mrp: number; reference_images: string[];
}
interface Bundle { sku: Sku; version: VersionFull; references: { id: string; url: string | null; title: string }[] }
const inr = (n: number) => `Rs ${n.toLocaleString('en-IN')}`;

const items = (JSON.parse(fs.readFileSync(path.resolve(file), 'utf8')) as { items: Item[] }).items;
const codes = new Map((await call<{ id: string; code: string }[]>('GET', '/api/skus')).map((r) => [r.code, r.id]));
const now = new Date().toISOString();
for (const it of items) {
  const spec = BEDS.find((d) => d.id === it.design);
  if (!spec) { console.log(`${it.code.padEnd(26)} no design ${it.design}, skipped`); continue; }
  const hb = it.headboard ?? spec.heights[0];
  let id = codes.get(it.code);
  if (!id) {
    id = (await call<Bundle>('POST', '/api/skus', {
      code: it.code, name: it.name, kind: 'fixed', category_code: 'furniture.beds', generator_key: 'furniture.hlBed@1',
      param_defaults: { design: it.design, size: it.size, headboard: String(hb), finish: spec.finishes[0], dressing: true },
    })).sku.id;
    codes.set(it.code, id);
  }
  let b = await call<Bundle>('GET', `/api/skus/${id}`);
  if (b.version.state !== 'draft') { console.log(`${it.code.padEnd(26)} ${b.version.state}, left as it is`); continue; }
  const pageNote = `${it.store_name}: ${SIZE_LABEL[it.size]}${spec.heights.length > 1 ? `; headboard ${hb} mm` : ''}; ${inr(it.price)} (MRP ${inr(it.mrp)})${it.vendor_sku ? `; vendor code ${it.vendor_sku}` : ''}${it.dimensions_as_stated ? `; dimensions as stated: ${it.dimensions_as_stated}` : ''}; read ${now.slice(0, 10)}`;
  if (!b.references.some((r) => r.url === it.store_url))
    b = await call<Bundle>('POST', `/api/skus/${id}/references`, { ref_type: 'url', title: `HomeLane Store: ${it.store_name}`.slice(0, 200), url: it.store_url, notes: pageNote.slice(0, 900) });
  const page = b.references.find((r) => r.url === it.store_url)!.id;
  const d = toDraft(b.sku, b.version);
  d.sku.brand = 'HomeLane';
  // the SKU is one design, size and headboard; it offers only its design's fabrics or finishes on sale
  d.body.parameters = d.body.parameters.map((p) => {
    if (p.key === 'design') return { ...p, default_value: it.design, options: (p.options ?? []).filter((o) => o.value === it.design) };
    if (p.key === 'size') return { ...p, default_value: it.size, options: (p.options ?? []).filter((o) => o.value === it.size) };
    if (p.key === 'headboard') return { ...p, default_value: String(hb), options: [{ value: String(hb), label: `${hb} mm` }] };
    if (p.key === 'finish') return { ...p, default_value: spec.finishes[0], options: spec.finishes.map((f) => ({ value: f, label: `${bedFinish(f)!.name} (${bedFinish(f)!.collection})` })) };
    return p;
  });
  // overall size from its own model, which is drawn to the page's stated size; the size the page doesn't state is
  // derived (its width only), and the Engwood frames are estimates read off the photos
  const ir = buildGeometry({ ...b.version, parameters: d.body.parameters } as VersionFull)!;
  const source = spec.source[it.size] ?? '';
  const derivedWidth = /^derived/.test(source), estimated = spec.range === 'engwood';
  // where the page gives the base alone, the headboard behind it (and wings beside it) is drawn from the photos: an estimate
  const headAdds = (k: string) => (k === 'depth_mm' ? spec.head?.back ?? 0 : k === 'width_mm' ? 2 * (spec.head?.sides ?? 0) : 0);
  const base = spec.sizes[it.size]!;
  const stated = Object.values(spec.source).find((x) => !/^derived/.test(x ?? '')) ?? source;
  for (const [k, v] of [['width_mm', ir.bounds.w], ['depth_mm', ir.bounds.d], ['height_mm', ir.bounds.h]] as const) {
    d.body[k] = Math.round(v);
    const head = headAdds(k), guessed = estimated || head > 0 || (derivedWidth && k === 'width_mm');
    const pageMm = k === 'depth_mm' ? base.d : base.w;
    upsertEv(d.body, { field_path: k, value: Math.round(v), reference_id: page,
      locator: head > 0 ? `the page's base, ${pageMm} mm${derivedWidth && k === 'width_mm' ? ' (derived for this size)' : ''}, plus the headboard's ${head} mm ${k === 'depth_mm' ? 'behind it' : 'of wings beside it'}, drawn from the store's photos (furniture.hlBed@1)`
        : estimated ? `estimated from the store's photos against the stated 1830 x 1980 mm mattress (the furniture.hlBed@1 model): ${source}`
        : guessed ? `the furniture.hlBed@1 model; width ${source}` : `the furniture.hlBed@1 model, drawn to the page's stated size (${stated})`,
      quote: head > 0 ? `headboard measured off the store's photos against the page's base (${it.dimensions_as_stated ?? `${base.w} x ${base.d}`})`.slice(0, 500)
        : estimated ? `measured against the mattress the page states (${it.dimensions_as_stated ?? '1980 x 1830 mm'}), in the store's front and side photos`
        : it.dimensions_as_stated ? `page: ${it.dimensions_as_stated}`.slice(0, 500) : null,
      method: estimated || head > 0 ? 'estimated' : 'derived', confidence: guessed ? 'medium' : 'high', confirmed_by: null, confirmed_at: null });
  }
  d.body.pricing_model = 'fixed';
  d.body.pricing = { mrp: it.price };
  upsertEv(d.body, { field_path: 'pricing', value: d.body.pricing, reference_id: page,
    locator: `HomeLane Store selling price (the page's product data), Bangalore, ${now.slice(0, 10)}: ${SIZE_LABEL[it.size]}${spec.heights.length > 1 ? `, ${hb} mm headboard` : ''}, the same in every colour`,
    quote: `${inr(it.price)} (MRP ${inr(it.mrp)})`, method: 'manual', confidence: 'high', confirmed_by: ACTOR, confirmed_at: now });
  await call('PUT', `/api/versions/${b.version.id}`, { sku: d.sku, version: d.body });
  console.log(`${it.code.padEnd(26)} draft  ${inr(it.price).padStart(12)}  ${Math.round(ir.bounds.w)} x ${Math.round(ir.bounds.d)} x ${Math.round(ir.bounds.h)} mm${derivedWidth ? '  (width derived)' : ''}${spec.head ? '  (base + headboard)' : ''}${estimated ? '  (estimated)' : ''}`);
}
