// Puts a curtain's fabric designs on it (PD, 17 Oct 2026: "I want to be able to change the curtain colours and patterns
// from the option"): the designs a curtain SKU can be made up in, each with its colour (a pattern: its ground and its
// print), its pattern kind, its own price per panel and its swatch, from a manifest (catalogues/curtain-fabrics-*.json).
// Each swatch is saved as a photo reference on the SKU, cited by the design; the designs go in the version's geometry
// (geometry.fabrics), the first one the SKU's own (its fabric colour follows it). SpaceCraft offers them on a curtain it
// places (export-spacecraft: furnishings[].fabrics). A live SKU gets a new version; nothing goes live from here.
//
// Usage: npm run add:fabrics -w server -- <file.json>          creates or updates the drafts
//        npm run add:fabrics -w server -- <file.json> --send   sends them for Category check
//   (API must be running; ACTOR defaults to "PD via Claude")

import fs from 'node:fs';
import path from 'node:path';
import { toDraft, upsertEv, type Sku, type VersionFull } from '@sku/core';
import { API, ACTOR, authHeaders, call } from './lib/api.js';

const file = process.argv[2];
const send = process.argv.includes('--send');
if (!file) { console.error('Usage: npm run add:fabrics -w server -- <file.json> [--send]'); process.exit(1); }

/** a design: photo is its swatch's path beside the manifest */
export interface Fabric { id: string; name: string; colour: string; accent?: string; pattern: string; panel_price: number; store_sku: string; url: string; photo: string }
interface Manifest { read: string; listing: { title: string; url: string }; items: { sku_code: string; designs: Fabric[] }[] }
interface Bundle { sku: Sku; version: VersionFull; references: { id: string; url: string | null; title: string }[]; validation: { level: string; code: string }[] }

async function upload(skuId: string, fileAt: string, title: string, notes: string): Promise<Bundle> {
  const fd = new FormData();
  fd.append('ref_type', 'photo'); fd.append('title', title); fd.append('notes', notes);   // fields before the file
  fd.append('file', new Blob([fs.readFileSync(fileAt)], { type: 'image/jpeg' }), path.basename(fileAt));
  const r = await fetch(`${API}/api/skus/${skuId}/references/upload`, { method: 'POST', headers: { 'x-actor': ACTOR, ...authHeaders() }, body: fd });
  const data = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(`upload ${title}: ${(data as { error?: string }).error ?? r.status}`);
  return data as Bundle;
}
const inr = (n: number) => `Rs ${n.toLocaleString('en-IN')}`;

const mPath = path.resolve(file), dir = path.dirname(mPath);
const manifest = JSON.parse(fs.readFileSync(mPath, 'utf8')) as Manifest;
const codes = new Map((await call<{ id: string; code: string }[]>('GET', '/api/skus')).map((r) => [r.code, r.id]));

for (const it of manifest.items) {
  const id = codes.get(it.sku_code);
  if (!id) { console.log(`${it.sku_code.padEnd(26)} no such SKU`); continue; }
  let b = await call<Bundle>('GET', `/api/skus/${id}`);
  if (send) {
    if (b.version.state !== 'draft') { console.log(`${it.sku_code.padEnd(26)} ${b.version.state}`); continue; }
    await call('POST', `/api/versions/${b.version.id}/submit`, { comment: `${it.designs.length} fabric designs from the HomeLane Store, each its own price per panel` });
    console.log(`${it.sku_code.padEnd(26)} v${b.version.version_no} sent for Category check`);
    continue;
  }
  if (b.version.state === 'in_review') { console.log(`${it.sku_code.padEnd(26)} v${b.version.version_no} is in Category check, left as it is`); continue; }
  if (b.version.state !== 'draft') b = await call<Bundle>('POST', `/api/skus/${id}/new-version`);
  // the listing the designs were chosen from, and each design's swatch as a photo reference
  if (!b.references.some((r) => r.url === manifest.listing.url))
    b = await call<Bundle>('POST', `/api/skus/${id}/references`, { ref_type: 'url', title: manifest.listing.title, url: manifest.listing.url, notes: `read ${manifest.read}` });
  for (const d of it.designs) {
    const title = `Swatch: ${d.name} (TYD, ${d.store_sku})`;
    if (b.references.some((r) => r.title === title)) continue;
    b = await upload(id, path.join(dir, d.photo), title, `Cut from the HomeLane Store product photo, ${d.url}, read ${manifest.read}`);
  }
  const refOf = (d: Fabric) => b.references.find((r) => r.title === `Swatch: ${d.name} (TYD, ${d.store_sku})`)!.id;
  const listingRef = b.references.find((r) => r.url === manifest.listing.url)!.id;

  const dr = toDraft(b.sku, b.version);
  const fabrics = it.designs.map((d) => ({ id: d.id, name: d.name, colour: d.colour, ...(d.accent ? { accent: d.accent } : {}), pattern: d.pattern,
    panel_price: d.panel_price, store_sku: d.store_sku, url: d.url, photo_ref: refOf(d) }));
  dr.body.geometry = { ...dr.body.geometry, fabrics };
  // the SKU's own colour is its first design's
  dr.body.parameters = dr.body.parameters.map((p) => (p.key === 'fabric_color' ? { ...p, default_value: it.designs[0].colour } : p));
  const now = new Date().toISOString();
  const prices = [...new Set(it.designs.map((d) => d.panel_price))].sort((a, c) => a - c);
  upsertEv(dr.body, {
    field_path: 'geometry.fabrics', value: fabrics.map((f) => ({ id: f.id, panel_price: f.panel_price })), reference_id: listingRef,
    locator: `Each design's own page: As low as (price per panel), read ${manifest.read}`,
    quote: `${it.designs.length} TYD readymade eyelet designs, ${prices.map(inr).join(' or ')} a 30 in panel, inclusive of all taxes; each design's page cited on it, its swatch cut from the page's photo`,
    method: 'manual', confidence: 'high', agent_run_id: null, confirmed_by: ACTOR, confirmed_at: now,
  });
  const saved = await call<Bundle>('PUT', `/api/versions/${b.version.id}`, { sku: dr.sku, version: dr.body });
  const errs = saved.validation.filter((v) => v.level === 'error').map((v) => v.code);
  console.log(`${it.sku_code.padEnd(26)} v${b.version.version_no} draft, ${fabrics.length} designs (${prices.map(inr).join(', ')} a panel)  ${errs.length ? `checks: ${errs.join(', ')}` : 'passes the system check'}`);
}
