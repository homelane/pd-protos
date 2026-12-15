// Brings the HomeLane Store pieces modelled to their photos forward, and takes the rest of their categories back
// (PD, 25 Oct 2026: "discontinue across all the categories that we added. Just bring forward 3-5 diverse ones per
// category. Make sure that there is sufficient detail that's visible ... Go ahead with it").
//
// Usage: npm run store:pieces -w server                     says what it would do
//        npm run store:pieces -w server -- --forward        each piece in catalogues/store-pieces-2026-10-25.json: a new
//                                                          version drawn by its store generator at its size, its colours
//                                                          from its photo, the photo kept as its picture; sent for check
//                                                          as ACTOR and approved as CHECKER
//        npm run store:pieces -w server -- --takeback       every other store SKU (HLS-) in those categories discontinued
//                                                          as CHECKER, the list kept first in catalogues/removed/
//   ACTOR (default "PD via Claude") makes; CHECKER (a name on the Category team) approves and switches off. Run with
//   CHECKER=PD only on PD's own instruction (category-approvals-are-pd). The API must be running.
import fs from 'node:fs';
import path from 'node:path';
import { getGenerator, resolveParams, toDraft, upsertEv, type Parameter, type Sku, type VersionFull } from '@sku/core';
import { API, authHeaders, call } from './lib/api.js';

const CHECKER = process.env.CHECKER;
const FORWARD = process.argv.includes('--forward'), TAKEBACK = process.argv.includes('--takeback');
const CATALOGUES = path.resolve(import.meta.dirname, '../../../catalogues');
const FILE = path.join(CATALOGUES, 'store-pieces-2026-10-25.json'), REMOVED = path.join(CATALOGUES, 'removed', 'store-takeback-2026-10-25.json');
const WHY = 'PD, 25 Oct 2026: the store\'s bulk import had drawn these as boxes; three to five a category brought forward, modelled to their photos, the rest taken back';
const BY = 'made by Claude on PD\'s instruction';

interface Fix { locator: string; quote: string; url?: string; confidence: 'high' | 'medium' }
interface Item { code: string; store_name: string; category: string; store_url: string; generator_key: string; params: Record<string, string | number | boolean>; dims: { w: number; d: number; h: number }; dims_fix?: Fix }
interface Bundle { sku: Sku; version: VersionFull & { assets?: { role: string; storage_key: string }[] }; references: { id: string; url: string | null; title: string }[] }
interface Row { id: string; code: string; name: string; status: string; category_code: string; latest_state: string }

const doc = JSON.parse(fs.readFileSync(FILE, 'utf8')) as { items: Item[] };
const rows = await call<Row[]>('GET', '/api/skus');
const byCode = new Map(rows.map((r) => [r.code, r]));
const forwardCodes = new Set(doc.items.map((i) => i.code));
const categories = new Set(doc.items.map((i) => i.category));
const takeback = rows.filter((r) => r.code.startsWith('HLS-') && categories.has(r.category_code) && r.status === 'current' && !forwardCodes.has(r.code));

console.log(`${doc.items.length} pieces to bring forward in ${categories.size} categories; ${takeback.length} store SKUs in them to take back`);
if (!FORWARD && !TAKEBACK) { console.log('Nothing done: --forward and --takeback do it.'); process.exit(0); }
if (!CHECKER) { console.error('CHECKER is needed to approve and switch off (a name on the Category team).'); process.exit(1); }

/** its generator's settings at the piece's values, its design the only one it offers (one SKU, one design) */
function parametersOf(it: Item): Parameter[] {
  const g = getGenerator(it.generator_key)!;
  return g.params.map((p) => {
    const v = it.params[p.key];
    if (p.key === 'design') return { ...p, default_value: String(v), options: (p.options ?? []).filter((o) => o.value === v) };
    return v === undefined ? p : { ...p, default_value: v };
  });
}

if (FORWARD) {
  let done = 0;
  for (const it of doc.items) {
    const row = byCode.get(it.code);
    if (!row) { console.log(`${it.code.padEnd(26)} no such SKU`); continue; }
    const g = getGenerator(it.generator_key);
    if (!g) { console.log(`${it.code.padEnd(26)} no generator ${it.generator_key}`); continue; }
    const live = await call<Bundle>('GET', `/api/skus/${row.id}`);
    // the version to draw it in: one waiting for check back to draft, a draft as it is, else a new one
    let b = live;
    if (live.version.state === 'in_review') b = await call<Bundle>('POST', `/api/versions/${live.version.id}/recall`, { comment: 'Back to draft: redrawn to its photo' });
    else if (live.version.state !== 'draft') b = await call<Bundle>('POST', `/api/skus/${row.id}/new-version`);
    const vid = b.version.id;
    const parameters = parametersOf(it), design = g.params.find((p) => p.key === 'design')!.options!.find((o) => o.value === it.params.design)!.label;
    const d = toDraft(b.sku, b.version);
    d.body.generator_key = g.key;
    d.body.parameters = parameters;
    d.body.width_mm = it.dims.w; d.body.depth_mm = it.dims.d; d.body.height_mm = it.dims.h;
    d.body.mount = g.mountFor ? g.mountFor(resolveParams(parameters)) : 'floor';
    d.body.slots = [];
    d.body.geometry = {};
    d.body.evidence = d.body.evidence.filter((e) => !e.field_path.startsWith('slot.'));
    d.body.notes = `From the HomeLane Store: ${it.store_name}. Modelled to its photo: ${design}; its colours read off the photo. Brought forward when the store's bulk import was taken back (PD, 25 Oct 2026; ${BY}).`.slice(0, 1900);
    if (it.dims_fix) {
      // the size put right: the store's own label, or the maker's listing for the size without its stand
      let ref = b.references.find((r) => r.url === (it.dims_fix!.url ?? it.store_url));
      if (!ref && it.dims_fix.url) {
        const nb = await call<Bundle>('POST', `/api/skus/${row.id}/references`, { ref_type: 'url', title: `Size without its stand: ${it.store_name}`.slice(0, 200), url: it.dims_fix.url, notes: `${it.dims_fix.quote} (read 25 Oct 2026)`.slice(0, 900) });
        ref = nb.references.find((r) => r.url === it.dims_fix!.url);
      }
      for (const [k, v] of [['width_mm', it.dims.w], ['depth_mm', it.dims.d], ['height_mm', it.dims.h]] as const)
        upsertEv(d.body, { field_path: k, value: v, reference_id: ref?.id ?? null, locator: it.dims_fix.locator, quote: it.dims_fix.quote.slice(0, 500), method: 'heuristic', confidence: it.dims_fix.confidence, confirmed_by: null, confirmed_at: null });
    }
    await call('PUT', `/api/versions/${vid}`, { sku: d.sku, version: d.body });
    // its picture: the store's photo it had, carried onto the new version
    const now = await call<Bundle>('GET', `/api/skus/${row.id}`);
    const pic = live.version.assets?.find((a) => a.role === 'thumbnail');
    if (pic && !now.version.assets?.some((a) => a.role === 'thumbnail')) {
      const r = await fetch(`${API}/files/${pic.storage_key}`, { headers: authHeaders() });
      if (r.ok) await call('POST', `/api/versions/${vid}/thumbnail`, { data_url: `data:image/png;base64,${Buffer.from(await r.arrayBuffer()).toString('base64')}` });
    }
    try {
      await call('POST', `/api/versions/${vid}/submit`, { comment: `Modelled to its photo (${WHY}; ${BY})`.slice(0, 480) });
      await call('POST', `/api/versions/${vid}/publish`, { comment: `Approved on PD's instruction of 25 Oct 2026 ("Go ahead with it. You don't need to check anything with me"); ${BY}` }, CHECKER);
      done++;
      console.log(`${it.code.padEnd(26)} live v${b.version.version_no}  ${it.generator_key} ${it.params.design}  ${it.dims.w} x ${it.dims.d} x ${it.dims.h}`);
    } catch (e) { console.log(`${it.code.padEnd(26)} NOT live: ${(e as Error).message}`); }
  }
  console.log(`\n${done} of ${doc.items.length} brought forward.`);
}

if (TAKEBACK) {
  // the list first, so the switch can be undone code by code
  fs.mkdirSync(path.dirname(REMOVED), { recursive: true });
  if (!fs.existsSync(REMOVED)) fs.writeFileSync(REMOVED, JSON.stringify({ basis: `${WHY}. Discontinued as ${CHECKER} (${BY}); undo one with POST /api/skus/<id>/discontinue {"discontinued": false}.`, at: new Date().toISOString(),
    kept: [...forwardCodes], codes: takeback.map((r) => ({ code: r.code, name: r.name, category: r.category_code })) }, null, 1));
  let n = 0, failed = 0;
  const t0 = Date.now();
  for (const r of takeback) {
    try { await call('POST', `/api/skus/${r.id}/discontinue`, { discontinued: true, comment: `Taken back: ${WHY}; ${BY}`.slice(0, 480) }, CHECKER); n++; }
    catch (e) { failed++; console.log(`${r.code.padEnd(26)} NOT discontinued: ${(e as Error).message}`); }
    if ((n + failed) % 100 === 0) console.log(`  ${n + failed} of ${takeback.length} (${Math.round((Date.now() - t0) / 1000)} s)`);
  }
  console.log(`\n${n} discontinued, ${failed} not; list in ${path.relative(process.cwd(), REMOVED)}.`);
}
