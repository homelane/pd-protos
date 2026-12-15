// Builds the wall finishes, wall panelling, window furnishings and made-to-order site items in a manifest through
// the API (default catalogues/surfaces.json: wallpapers, interior paint, E3 fluted, beaded and trim panelling,
// lacquered glass, curtains, blinds and the curtain box; catalogues/partitions-store-2026-10.json: HomeLane Store
// room dividers laid out as concepts). Each SKU gets its finish options, its sources and, where a source states
// one, its price (per sq ft, per running ft, per piece, or per fabric panel); priced SKUs are submitted and published.
// Re-running skips SKUs that are no longer drafts and refreshes drafts.
//
// A design whose own shade is not in the finish list yet (a new wallpaper: shades come in by migration) carries
// `shade_def`; until that shade exists the SKU offers its finish family and shows the design's ground colour,
// and the run says which shades to add. Re-run after the migration to pin each design to its shade.
//
// Usage: npm run build:surfaces -w server [-- <manifest.json>]   (API must be running; ACTOR defaults to "PD via Claude")
//   HOLD=1 prices drafts and keeps them drafts (thumbnails first), for submit-drafts to send later.

import fs from 'node:fs';
import path from 'node:path';
import { toDraft, upsertEv, type Pricing, type PricingModel, type Sku, type VersionBody, type VersionFull } from '@sku/core';
import { ACTOR, call } from './lib/api.js';

// maker-checker: a Category checker (CHECKER, never the maker) approves; without one, versions wait for Category check
const CHECKER = process.env.CHECKER;
const root = path.resolve(import.meta.dirname, '../../..');

/** A source: a file in the catalogue folder (source_path) or a web page (url), read on the date in its title or notes. */
interface Src { ref_type?: string; title: string; source_path?: string; url?: string; notes?: string }
type Price = Src & { locator: string; quote: string; confidence?: 'high' | 'medium' | 'low' } & (
  | { model?: 'per_area'; rate_per_sqft: number }
  | { model: 'per_length'; rate_per_rft: number }
  | { model: 'fixed'; mrp: number }
  | { model: 'composite'; terms: { label: string; metric: string; rate: number }[] });
interface Item {
  code: string; name: string; kind: string; category_code: string; generator_key: string; params: Record<string, string | number | boolean>;
  brand?: string; role: string;
  /** the one finish slot this SKU offers its own shades in */
  slot?: string; finish?: string; shades?: string[]; default_shade?: string;
  /** a design's own shade, not yet in the finish list (see above) */
  shade_def?: { code: string; name: string; preview_hex: string };
  /** default shades for a generator's own slots, keeping their options */
  slot_defaults?: Record<string, string>;
  /** the stated size of a made-to-order item (site work), cited to its price source; `assumed`: a size chosen for
   *  the design (made to measure, priced by area), cited to nothing */
  dims?: { w: number; h: number; d: number; locator: string; quote: string | null; assumed?: boolean };
  /** a concept's laid-out parts and the like */
  geometry?: Record<string, unknown>;
  /** what is assumed, said on the version */
  notes?: string;
  pricing: Price | null;
  /** the item's own source when it is not the price's (a PID) */
  reference?: Src;
  /** further sources a value leans on (the quote file an install rate comes from) */
  also?: Src[];
}
interface Bundle { sku: Sku; version: VersionFull; references: { id: string; source_path: string | null; url: string | null }[]; validation: { level: string; code: string; message: string }[] }

const modelOf = (p: Price): PricingModel => p.model ?? 'per_area';
function pricingOf(p: Price): Pricing {
  if ('rate_per_sqft' in p) return { rate_per_sqft: p.rate_per_sqft };
  if ('rate_per_rft' in p) return { rate_per_rft: p.rate_per_rft };
  if ('mrp' in p) return { mrp: p.mrp };
  return { terms: p.terms };
}
function rateText(p: Price): string {
  if ('rate_per_sqft' in p) return `Rs ${p.rate_per_sqft.toLocaleString('en-IN')}/sq ft`;
  if ('rate_per_rft' in p) return `Rs ${p.rate_per_rft.toLocaleString('en-IN')}/rft`;
  if ('mrp' in p) return `Rs ${p.mrp.toLocaleString('en-IN')} each`;
  return p.terms.map((t) => `Rs ${t.rate.toLocaleString('en-IN')} per ${t.metric.replace(/s$/, '')}`).join(' + ');
}
const sameSrc = (r: { source_path: string | null; url: string | null }, s: Src) => (s.url ? r.url === s.url : r.source_path === s.source_path);
function setParam(body: VersionBody, key: string, value: string | number | boolean) {
  body.parameters = body.parameters.map((p) => (p.key === key ? { ...p, default_value: value } : p));
}

const manifestPath = path.resolve(process.argv[2] ?? path.join(root, 'catalogues/surfaces.json'));
const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8')) as { items: (Item & { sku_id?: string })[] };
const existing = new Map((await call<{ id: string; code: string }[]>('GET', '/api/skus')).map((r) => [r.code, r.id]));
const shadeCodes = new Set((await call<{ shades: { code: string }[] }>('GET', '/api/meta')).shades.map((s) => s.code));
const pending: Item['shade_def'][] = [];

for (const it of manifest.items) {
  let b: Bundle;
  if (existing.has(it.code)) {
    b = await call<Bundle>('GET', `/api/skus/${existing.get(it.code)}`);
    it.sku_id = b.sku.id;
    if (b.version.state !== 'draft') { console.log(`${it.code.padEnd(30)} already ${b.version.state}`); continue; }
  } else {
    b = await call<Bundle>('POST', '/api/skus', { code: it.code, name: it.name, kind: it.kind, category_code: it.category_code, generator_key: it.generator_key,
      param_defaults: it.params, ...(it.brand ? { brand: it.brand } : {}) });
    it.sku_id = b.sku.id;
  }
  // every source the item cites, attached once
  let refs = b.references;
  for (const s of [it.pricing, it.reference, ...(it.also ?? [])].filter((x): x is Src => !!x)) {
    if (refs.some((r) => sameSrc(r, s))) continue;
    refs = (await call<Bundle>('POST', `/api/skus/${b.sku.id}/references`, { ref_type: s.ref_type ?? (s.url ? 'url' : 'other'), title: s.title,
      ...(s.url ? { url: s.url } : { source_path: s.source_path }), ...(s.notes ? { notes: s.notes } : {}) })).references;
  }
  const refId = (s: Src) => refs.find((r) => sameSrc(r, s))!.id;
  const d = toDraft(b.sku, b.version);
  d.sku.name = it.name;
  d.sku.category_code = it.category_code;
  if (it.brand) d.sku.brand = it.brand;
  for (const [k, v] of Object.entries(it.params)) setParam(d.body, k, v);
  // the finish slot offers this SKU's own shades, defaulting to the design itself; a design whose shade is not in yet
  // offers its finish family and shows its ground colour
  if (it.slot) {
    const waiting = it.shade_def && !shadeCodes.has(it.shade_def.code);
    if (waiting) pending.push(it.shade_def);
    d.body.slots = d.body.slots.map((sl) => sl.slot_key !== it.slot ? sl : waiting
      ? { ...sl, default_shade_code: null, options: [{ finish_code: it.finish!, shade_code: null }] }
      : { ...sl, default_shade_code: it.default_shade ?? null, options: it.shades!.map((shade_code) => ({ finish_code: it.finish!, shade_code })) });
    if (it.shade_def) setParam(d.body, 'ground', waiting ? it.shade_def.preview_hex : '');
  }
  for (const [slot, shade] of Object.entries(it.slot_defaults ?? {}))
    d.body.slots = d.body.slots.map((sl) => (sl.slot_key === slot ? { ...sl, default_shade_code: shade } : sl));
  if (it.geometry) d.body.geometry = { ...d.body.geometry, ...it.geometry };
  if (it.notes) d.body.notes = it.notes;
  const now = new Date().toISOString();
  if (it.dims && it.pricing) {
    d.body.width_mm = it.dims.w; d.body.height_mm = it.dims.h; d.body.depth_mm = it.dims.d;
    for (const [f, v] of [['width_mm', it.dims.w], ['height_mm', it.dims.h], ['depth_mm', it.dims.d]] as const)
      upsertEv(d.body, { field_path: f, value: v, reference_id: it.dims.assumed ? null : refId(it.pricing), locator: it.dims.locator, quote: it.dims.quote,
        method: 'manual', confidence: it.dims.assumed ? 'low' : 'high', confirmed_by: ACTOR, confirmed_at: now });
  }
  if (it.pricing) {
    d.body.pricing_model = modelOf(it.pricing);
    d.body.pricing = pricingOf(it.pricing);
    upsertEv(d.body, { field_path: 'pricing', value: d.body.pricing, reference_id: refId(it.pricing),
      locator: it.pricing.locator, quote: it.pricing.quote, method: 'manual', confidence: it.pricing.confidence ?? 'high', confirmed_by: ACTOR, confirmed_at: now });
  }
  const saved = await call<Bundle>('PUT', `/api/versions/${b.version.id}`, { sku: d.sku, version: d.body });
  const errors = saved.validation.filter((v) => v.level === 'error').map((v) => v.code);
  if (!it.pricing) { console.log(`${it.code.padEnd(30)} draft (no sourced price yet)`); continue; }
  if (process.env.HOLD === '1') { console.log(`${it.code.padEnd(30)} priced, held ${rateText(it.pricing)}${errors.length ? `  (errors: ${errors.join(', ')})` : ''}`); continue; }
  try {
    await call('POST', `/api/versions/${b.version.id}/submit`, { comment: `${rateText(it.pricing)} (${it.pricing.title})` });
    if (CHECKER) await call('POST', `/api/versions/${b.version.id}/publish`, { comment: 'Published for the design canvas' }, CHECKER);
    console.log(`${it.code.padEnd(30)} ${CHECKER ? 'live ' : 'to check'} ${rateText(it.pricing)}`);
  } catch (e) { console.log(`${it.code.padEnd(30)} NOT published: ${(e as Error).message}`); }
}
fs.writeFileSync(manifestPath, JSON.stringify(manifest, null, 1));
if (pending.length) {
  console.log(`\n${pending.length} design shade(s) not in the finish list yet; add them by migration, then run this again:`);
  for (const s of pending) console.log(`  ('${s!.code}', '${s!.code.split('-')[0]}', '${s!.name.replace(/'/g, "''")}', '${s!.preview_hex}'),`);
}
