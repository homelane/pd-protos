// Adds the standard wardrobe internals to a running creator through its API
// (create, reference, save, submit, publish), and publishes a new version of
// the sample wardrobe so it states its bay size. Safe to re-run: existing
// codes are skipped. Usage: npx tsx src/scripts/add-internals.ts
import { toDraft, type VersionBody } from '@sku/core';
import { INTERNALS_CATEGORY, STANDARD_INTERNALS } from '../db/internals.js';
import { authHeaders } from './lib/api.js';

const API = process.env.SKU_API ?? 'http://127.0.0.1:4100';
const ACTOR = 'seed';
// maker-checker: a Category checker (CHECKER, never the maker) approves; without one, versions wait for Category check
const CHECKER = process.env.CHECKER;

async function call<T = any>(method: string, path: string, body?: unknown, actor = ACTOR): Promise<T> {
  const res = await fetch(`${API}${path}`, {
    method, headers: { 'content-type': 'application/json', 'x-actor': actor, ...authHeaders() }, body: body === undefined ? undefined : JSON.stringify(body),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(`${method} ${path}: ${(data as { error?: string }).error ?? res.status}`);
  return data as T;
}

const save = (b: any, patch: (v: VersionBody) => void) => {
  const d = toDraft(b.sku, b.version);
  patch(d.body);
  return call('PUT', `/api/versions/${b.version.id}`, { sku: d.sku, version: d.body });
};

const library: { code: string; id: string }[] = await call('GET', '/api/skus');

for (const spec of STANDARD_INTERNALS) {
  if (library.some((r) => r.code === spec.code)) { console.log(`${spec.code}: already there, skipped`); continue; }
  let b = await call('POST', '/api/skus', {
    code: spec.code, name: spec.name, kind: 'hosted', category_code: INTERNALS_CATEGORY, generator_key: spec.generator_key, param_defaults: spec.params,
  });
  b = await call('POST', `/api/skus/${b.sku.id}/references`, {
    ref_type: 'sample', title: 'Sample data: illustrative values, not from a real spec sheet', source_path: 'seed/sample-data',
  });
  const ref = b.references[0].id;
  b = await save(b, (v) => {
    v.pricing_model = 'composite';
    v.pricing = spec.pricing;
    v.hardware = spec.hardware;
    v.placement = { host: 'bay.wardrobe' };
    v.evidence.push({ field_path: 'pricing', value: spec.pricing, reference_id: ref, locator: 'Sample data', method: 'manual', confidence: 'high', confirmed_by: ACTOR });
  });
  await call('POST', `/api/versions/${b.version.id}/submit`, { comment: 'Standard wardrobe internal' });
  if (CHECKER) await call('POST', `/api/versions/${b.version.id}/publish`, { comment: 'Standard wardrobe internal' }, CHECKER);
  console.log(`${spec.code}: ${CHECKER ? 'published' : 'waiting for Category check'}`);
}

// The sample wardrobe states its bay size from v2 on.
const wr = library.find((r) => r.code === 'MOD-WRD-HL18');
if (wr) {
  let b = await call('GET', `/api/skus/${wr.id}`);
  const hasBay = b.version.interfaces.some((i: { interface_code: string }) => i.interface_code === 'bay.wardrobe');
  if (hasBay) console.log('MOD-WRD-HL18: already states its bay size');
  else if (b.version.state !== 'published') console.log(`MOD-WRD-HL18: v${b.version.version_no} is ${b.version.state}; save it to add the bay size`);
  else {
    b = await call('POST', `/api/skus/${wr.id}/new-version`, {});
    b = await save(b, () => undefined);  // saving re-derives the bay interface from the geometry
    await call('POST', `/api/versions/${b.version.id}/submit`, { comment: 'Adds bay size so internals can be matched' });
    if (CHECKER) await call('POST', `/api/versions/${b.version.id}/publish`, { comment: 'Adds bay size so internals can be matched' }, CHECKER);
    console.log(`MOD-WRD-HL18: v${b.version.version_no} ${CHECKER ? 'published' : 'sent for Category check'} with bay ${JSON.stringify(b.version.interfaces.find((i: { interface_code: string }) => i.interface_code === 'bay.wardrobe')?.spec)}`);
  }
}
