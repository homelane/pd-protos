// Adds ready-made appliances (Nucleus) from a source file: one fixed SKU per product, drawn by the appliance
// proxy at the size the source states, priced at the source's selling price, each value citing its page.
// Skips codes that exist and are no longer drafts.
//
// An item is a refrigerator unless it says otherwise (catalogues/fridges-*.json): its category_code, appliance type
// and generator params (burners, hob_style, chimney_style, install ...), mount, the locator of its size on the page,
// the cut-out it needs (an interface the niche or the worktop provides), and any size no source states (saved as an
// unconfirmed rule-of-thumb value, low confidence, that the Category checker sees as not checked against a source and
// confirms; never as fact). See catalogues/kitchen-appliances-*.json.
//
// Usage: npm run add:appliances -w server -- <file.json>          creates or updates the drafts (capture thumbnails next)
//        npm run add:appliances -w server -- <file.json> --send   sends them for Category check
//   Maker-checker: CHECKER=<name on the Category team, not ACTOR> also approves them. ACTOR defaults to "PD via Claude".

import fs from 'node:fs';
import path from 'node:path';
import { getGenerator, resolveParams, toDraft, upsertEv, type MountType, type Placement, type Sku, type VersionFull } from '@sku/core';
import { ACTOR, call } from './lib/api.js';

const CHECKER = process.env.CHECKER;
const file = process.argv[2];
const send = process.argv.includes('--send');
if (!file) { console.error('Usage: npm run add:appliances -w server -- <file.json> [--send]'); process.exit(1); }

/** read: the day the page was read (YYYY-MM-DD); today when absent */
interface Ref { title: string; url: string; quote: string; read?: string }
type Dim = 'width_mm' | 'depth_mm' | 'height_mm';
interface Item {
  code: string; name: string; brand: string; type: string; role?: string;
  /** the generator that draws it: the appliance proxy by default; fixture.electric@1 for an AC, a fan or a wall light */
  generator_key?: string;
  /** defaults: a refrigerator (appliances.refrigerators, appliance 'refrigerator', on the floor, no niche) */
  category_code?: string; appliance?: string; layout?: string; colorway?: string;
  params?: Record<string, string | number | boolean>;
  mount?: MountType; placement?: Placement;
  w: number; h: number; d: number; price: number; mrp: number | null; price_ref: Ref; dims_ref?: Ref;
  /** where the size is on the page (default: the fridge pages' "Dimensions (depth with the door handle)") */
  size_locator?: string;
  /** sizes no source states: why the value was taken; saved unconfirmed, for the Category checker to confirm */
  assumed?: Partial<Record<Dim, string>>;
  /** the opening it needs: a built-in oven or microwave's niche, a hob's worktop cut-out (cited like the size) */
  cutout?: { interface_code: string; w_mm: number; d_mm: number; h_mm?: number; locator: string; quote?: string };
  note?: string;
}
interface Bundle { sku: Sku; version: VersionFull; references: { id: string; url: string | null }[] }
const inr = (n: number) => `Rs ${n.toLocaleString('en-IN')}`;

const items = (JSON.parse(fs.readFileSync(path.resolve(file), 'utf8')) as { items: Item[] }).items;
const codes = new Map((await call<{ id: string; code: string }[]>('GET', '/api/skus')).map((r) => [r.code, r.id]));
const now = new Date().toISOString();
const pad = Math.max(18, ...items.map((it) => it.code.length + 1));

for (const it of items) {
  let id = codes.get(it.code);
  const gen = getGenerator(it.generator_key ?? 'proxy.appliance@1');
  if (!gen) { console.log(`${it.code.padEnd(pad)} no generator ${it.generator_key}`); continue; }
  const proxy = gen.key === 'proxy.appliance@1';
  const appliance = it.appliance ?? (proxy ? 'refrigerator' : '');
  const fridge = appliance === 'refrigerator';
  if (send) {
    if (!id) { console.log(`${it.code.padEnd(pad)} not created yet`); continue; }
    const b = await call<Bundle>('GET', `/api/skus/${id}`);
    if (b.version.state !== 'draft') { console.log(`${it.code.padEnd(pad)} ${b.version.state}`); continue; }
    try {
      await call('POST', `/api/versions/${b.version.id}/submit`, { comment: `${it.type}: ${inr(it.price)} from ${it.price_ref.title}` });
      if (CHECKER) await call('POST', `/api/versions/${b.version.id}/publish`, { comment: 'Approved for the live catalogue' }, CHECKER);
      console.log(`${it.code.padEnd(pad)} ${CHECKER ? 'live' : 'sent for Category check'}`);
    } catch (e) { console.log(`${it.code.padEnd(pad)} NOT sent: ${(e as Error).message}`); }
    continue;
  }

  const defaults: Record<string, string | number | boolean> = {
    ...(proxy ? { appliance } : {}), ...(it.colorway ? { colorway: it.colorway } : {}), ...(it.layout ? { fridge_layout: it.layout } : {}), ...(it.params ?? {}),
  };
  if (!id) {
    id = (await call<Bundle>('POST', '/api/skus', {
      code: it.code, name: it.name, kind: 'fixed', category_code: it.category_code ?? 'appliances.refrigerators', generator_key: gen.key,
      param_defaults: defaults,
    })).sku.id;
    codes.set(it.code, id);
  }
  let b = await call<Bundle>('GET', `/api/skus/${id}`);
  if (b.version.state !== 'draft') { console.log(`${it.code.padEnd(pad)} ${b.version.state}, left as it is`); continue; }
  // one URL reference per source page
  for (const ref of [it.price_ref, it.dims_ref].filter(Boolean) as Ref[]) {
    if (b.references.some((r) => r.url === ref.url)) continue;
    b = await call<Bundle>('POST', `/api/skus/${id}/references`, { ref_type: 'url', title: ref.title.slice(0, 200), url: ref.url, notes: `${ref.quote}; read ${ref.read ?? now.slice(0, 10)}` });
  }
  const refId = (ref: Ref) => b.references.find((r) => r.url === ref.url)!.id;
  const sizeRef = it.dims_ref ?? it.price_ref;

  const d = toDraft(b.sku, b.version);
  d.sku.name = it.name;
  d.sku.brand = it.brand;
  // the item's settings, on the parameters the SKU was made with (a draft from before a parameter existed gets it)
  for (const [k, v] of Object.entries(defaults)) {
    const at = d.body.parameters.findIndex((p) => p.key === k);
    if (at >= 0) d.body.parameters[at] = { ...d.body.parameters[at], default_value: v };
    else { const def = gen.params.find((p) => p.key === k); if (def) d.body.parameters.push({ ...def, default_value: v }); }
  }
  d.body.mount = it.mount ?? (fridge ? 'floor' : gen.mountFor!(resolveParams(d.body.parameters)));   // a fridge is free-standing
  d.body.interfaces = d.body.interfaces.filter((i) => i.role !== 'requires');                        // needs no niche ...
  if (it.cutout) {                                                                                    // ... unless the source gives its cut-out
    const { interface_code, w_mm, d_mm, h_mm, locator, quote } = it.cutout;
    const spec: Record<string, number> = { w_mm, d_mm, ...(h_mm ? { h_mm } : {}) };
    d.body.interfaces.push({ interface_code, role: 'requires', spec });
    upsertEv(d.body, { field_path: `interface.${interface_code}.requires`, value: spec, reference_id: refId(sizeRef), locator, quote: quote ?? sizeRef.quote,
      method: 'manual', confidence: 'high', confirmed_by: ACTOR, confirmed_at: now });
  }
  if (it.placement) d.body.placement = it.placement;
  for (const [k, v] of [['width_mm', it.w], ['height_mm', it.h], ['depth_mm', it.d]] as const) {
    d.body[k] = v;
    const why = it.assumed?.[k];
    upsertEv(d.body, why
      ? { field_path: k, value: v, reference_id: refId(sizeRef), locator: 'Assumed: the source does not state it', quote: `ASSUMED, not stated by the source: ${why}`,
          method: 'heuristic', confidence: 'low', confirmed_by: null, confirmed_at: null }
      : { field_path: k, value: v, reference_id: refId(sizeRef), locator: it.size_locator ?? 'Dimensions (depth with the door handle)', quote: sizeRef.quote,
          method: 'manual', confidence: 'high', confirmed_by: ACTOR, confirmed_at: now });
  }
  upsertEv(d.body, { field_path: 'brand', value: it.brand, reference_id: refId(it.price_ref), locator: 'Product title', quote: it.name, method: 'manual', confidence: 'high', confirmed_by: ACTOR, confirmed_at: now });
  d.body.pricing_model = 'fixed';
  d.body.pricing = { mrp: it.price };
  upsertEv(d.body, { field_path: 'pricing', value: d.body.pricing, reference_id: refId(it.price_ref), locator: `Selling price, read ${it.price_ref.read ?? now.slice(0, 10)}`, quote: it.price_ref.quote,
    method: 'manual', confidence: 'high', confirmed_by: ACTOR, confirmed_at: now });
  if (it.note) d.body.notes = it.note;
  b = await call<Bundle>('PUT', `/api/versions/${b.version.id}`, { sku: d.sku, version: d.body });
  const issues = (b as unknown as { validation: { level: string; code: string }[] }).validation;
  const errs = issues.filter((v) => v.level === 'error').map((v) => v.code);
  const warns = [...new Set(issues.filter((v) => v.level === 'warning').map((v) => v.code))];
  console.log(`${it.code.padEnd(pad)} draft  ${inr(it.price).padStart(11)}  ${it.w} x ${it.h} x ${it.d}  ${errs.length ? `checks: ${errs.join(', ')}` : 'passes the system check'}${warns.length ? `  (notes: ${warns.join(', ')})` : ''}`);
}
