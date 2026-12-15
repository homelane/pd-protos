// Prices ready-made pieces (Nucleus) from the HomeLane Store and publishes them.
// catalogues/store-prices-2026-10.json lists, per SKU code, the closest comparable store product(s)
// with their selling price; the SKU's price is their sum. Each store page becomes a URL reference,
// the price cites it, and the overall size is taken from the SKU's own generator.
// SKUs not in the file (no comparable product on the store) are left as they are.
//
// Usage: npm run price:store -w server [-- <prices.json>]   (API must be running; SKU_API overrides)
//   ACTOR (default "PD via Claude") is recorded on the confirmations and review events.
//   Maker-checker: versions are sent for Category check; CHECKER=<name on the Category team, not ACTOR> approves them too.

import fs from 'node:fs';
import path from 'node:path';
import { buildGeometry, toDraft, upsertEv, type Sku, type VersionFull } from '@sku/core';
import { ACTOR, call } from './lib/api.js';

// maker-checker: a Category checker (CHECKER, never the maker) approves; without one, versions wait for Category check
const CHECKER = process.env.CHECKER;
const root = path.resolve(import.meta.dirname, '../../..');
const pricesPath = path.resolve(process.argv[2] ?? path.join(root, 'catalogues/store-prices-2026-10.json'));

interface Line { product: string; url: string; price: number; mrp: number | null; brand: string | null; dimensions: string | null }
interface Item { code: string; price: number; lines: Line[]; match: string }
interface Bundle { sku: Sku; version: VersionFull; references: { id: string; url: string | null }[] }

const inr = (n: number) => `Rs ${n.toLocaleString('en-IN')}`;

const file = JSON.parse(fs.readFileSync(pricesPath, 'utf8')) as { source: string; items: Item[] };
const skus = new Map((await call<{ id: string; code: string }[]>('GET', '/api/skus')).map((r) => [r.code, r.id]));
const now = new Date().toISOString();

for (const it of file.items) {
  const id = skus.get(it.code);
  if (!id) { console.log(`${it.code.padEnd(20)} not in the library`); continue; }
  let b = await call<Bundle>('GET', `/api/skus/${id}`);
  if (b.version.state !== 'draft') { console.log(`${it.code.padEnd(20)} already ${b.version.state}`); continue; }

  // one URL reference per store page
  for (const l of it.lines) {
    if (b.references.some((r) => r.url === l.url)) continue;
    b = await call<Bundle>('POST', `/api/skus/${id}/references`, {
      ref_type: 'url', title: `HomeLane Store: ${l.product}`.slice(0, 200), url: l.url,
      notes: `${inr(l.price)}${l.mrp ? ` (MRP ${inr(l.mrp)})` : ''}${l.dimensions ? `; ${l.dimensions.replace(/\s+/g, ' ').slice(0, 120)}` : ''}; read ${now.slice(0, 10)}`,
    });
  }
  const refFor = (l: Line) => b.references.find((r) => r.url === l.url)!.id;

  const d = toDraft(b.sku, b.version);
  // overall size from the SKU's own model (what the canvas places)
  const ir = buildGeometry(b.version)!;
  for (const [k, v] of [['width_mm', ir.bounds.w], ['depth_mm', ir.bounds.d], ['height_mm', ir.bounds.h]] as const) {
    d.body[k] = Math.round(v);
    upsertEv(d.body, { field_path: k, value: Math.round(v), reference_id: null, locator: `overall size of the ${b.version.generator_key} model`, quote: null,
      method: 'derived', confidence: 'high', confirmed_by: null, confirmed_at: null });
  }
  d.body.pricing_model = 'fixed';
  d.body.pricing = { mrp: it.price };
  const quote = it.lines.map((l) => `${l.product} ${inr(l.price)}${l.mrp ? ` (MRP ${inr(l.mrp)})` : ''}`).join(' + ');
  upsertEv(d.body, { field_path: 'pricing', value: d.body.pricing, reference_id: refFor(it.lines[0]),
    locator: `HomeLane Store selling price, Bangalore, ${now.slice(0, 10)}; comparable: ${it.match}`, quote,
    method: 'manual', confidence: 'medium', confirmed_by: ACTOR, confirmed_at: now });
  await call('PUT', `/api/versions/${b.version.id}`, { sku: d.sku, version: d.body });

  // HOLD=1 prices the draft and keeps it a draft (thumbnails first), for submit-drafts to send later
  if (process.env.HOLD === '1') { console.log(`${it.code.padEnd(20)} priced, held ${inr(it.price).padStart(12)}  ${it.lines.map((l) => l.product).join(' + ')}`); continue; }
  try {
    await call('POST', `/api/versions/${b.version.id}/submit`, { comment: `Priced from the HomeLane Store: ${quote}` });
    if (CHECKER) await call('POST', `/api/versions/${b.version.id}/publish`, { comment: 'Published for the design canvas' }, CHECKER);
    console.log(`${it.code.padEnd(20)} ${CHECKER ? 'live ' : 'to check'} ${inr(it.price).padStart(12)}  ${it.lines.map((l) => l.product).join(' + ')}`);
  } catch (e) { console.log(`${it.code.padEnd(20)} NOT published: ${(e as Error).message}`); }
}
