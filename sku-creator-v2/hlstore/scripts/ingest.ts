// The HomeLane Store's catalogue into V2 (PD, 7 Nov 2026: retire the store; "bring in all the data" first, the 3D a second
// step; Bangalore only). From hlstore:build: every SKU V2 doesn't hold yet as a new item, in change sets by V2 category
// (at most 500 items a set), each checked; its Bangalore selling price as a rate row store.<code> in New, with its MRP
// beside it. Prices first (New checked and published), then the items: an item is checked against Latest. An item with a size the store gives is a box at that size until the 3D step draws it; one without has no
// model yet. Its family, group, options, unit of sale and what the store shows are kept on it (geometry.store). No cost.
//   npm run hlstore:ingest -- --prices          the new SKUs' prices into New, checked, on a copy (V2_API, default :4199)
//   npm run hlstore:ingest -- --items           once New is published: the new SKUs as change sets, each checked
//   npm run hlstore:ingest -- --trial           both, New and each set approved and published by a test approver: a copy only
//   npm run hlstore:ingest -- --only furniture  only that room, or category (services.painting), comma separated
//   --real --as "<name>"                        on V2's own store, approved and published under that name (New too, when
//                                               all it changes is the store's prices): only when PD has said to
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import type { VersionFull } from '@v2/geometry';
import { readSize, RULES, type Family, type Sku } from './build.ts';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const BUILD = path.join(ROOT, '.data/hlstore/catalogue/build');
const arg = (a: string) => process.argv.includes(a), opt = (a: string) => { const i = process.argv.indexOf(a); return i >= 0 ? process.argv[i + 1] : null; };
const trial = arg('--trial'), real = arg('--real'), AS = opt('--as'), only = opt('--only')?.split(',');
const doPrices = (trial || arg('--prices')) && !arg('--no-prices'), doItems = trial || arg('--items');
if (!doPrices && !doItems) throw new Error('say --prices, --items or --trial');
const API = process.env.V2_API ?? 'http://127.0.0.1:4199';
if (/:4192\b/.test(API) && !real) throw new Error("this writes V2's own store: run it on a copy (V2_API), or say --real once PD has reviewed the copy");
if (trial && /:4192\b/.test(API)) throw new Error('a trial approves and publishes as a test approver: only on a copy');
if (AS && !real) throw new Error('--as approves on V2\'s own store: it goes with --real');
const APPROVER = trial ? 'Test approver (copy)' : AS;
const TOKEN = fs.readFileSync(process.env.V2_TOKEN_FILE ?? path.join(ROOT, '.data/token'), 'utf8').trim();
const BY = 'HomeLane Store ingest (Claude)', SAID = trial ? 'trial on a copy' : 'PD, 7 Nov 2026: bring the HomeLane Store into V2';
async function call<T>(p: string, body?: object, by = BY): Promise<T> {
  for (let t = 1; ; t++) {
    try {
      const r = await fetch(API + p, { method: body ? 'POST' : 'GET', headers: { 'content-type': 'application/json', authorization: `Bearer ${TOKEN}` }, body: body ? JSON.stringify({ by, ...body }) : undefined });
      const j = await r.json() as T & { error?: string };
      if (!r.ok) throw Object.assign(new Error(`${p}: ${j.error ?? r.status}`), { final: true });
      return j;
    } catch (e) { if ((e as { final?: boolean }).final || t >= 3) throw e; await new Promise((res) => setTimeout(res, 5000 * t)); }
  }
}
type Check = { pass: number; no_worse: number; fail: { code: string; stops: string[]; no_worse: boolean }[]; ms: number };
async function check(id: number): Promise<Check> {
  try { return await call<Check>(`/api/sets/${id}/check`, {}); } catch (e) {
    if (!/fetch failed|timeout|terminated/i.test(String((e as Error).message) + String((e as { cause?: unknown }).cause ?? ''))) throw e;
    for (;;) { await new Promise((r) => setTimeout(r, 15000)); const s = await call<{ state: string; check_result: Check | null }>(`/api/sets/${id}`); if (s.state === 'checked' && s.check_result) return s.check_result; }
  }
}

const skus = JSON.parse(fs.readFileSync(path.join(BUILD, 'skus.json'), 'utf8')) as Sku[];
const families = new Map((JSON.parse(fs.readFileSync(path.join(BUILD, 'families.json'), 'utf8')) as Family[]).map((f) => [f.code, f]));
const live = new Set((await call<{ rows: { code: string }[] }>('/api/items')).rows.map((r) => r.code));
const today = new Date().toISOString().slice(0, 10);

const mountOf = (s: Sku) => { const m = (s.attrs.mount_type ?? '').toLowerCase(); return /wall/.test(m) ? 'wall' : /ceiling|recessed/.test(m) ? 'ceiling' : /table|counter|top ?mount|undermount|inset/.test(m) ? 'countertop' : s.size ? 'floor' : 'none'; };
const classOf = (s: Sku) => (/^services|^custom/.test(s.category) ? 'services' : /^appliances/.test(s.category) ? 'appliances' : /^decor\.(curtains|wallpapers|rugs)/.test(s.category) ? 'furnishings' : 'furniture');
function versionOf(s: Sku): VersionFull {
  const f = families.get(s.family)!, size = s.size, read = readSize(s.size_quote);
  const how = 'how' in read ? read.how : '';
  const ev = (field_path: string, value: unknown) => ({ field_path, value, quote: s.size_quote, method: 'heuristic' as const, locator: `the store's product details: dimensions, read ${how}`, confidence: /labels/.test(how) ? 'high' as const : 'medium' as const });
  return {
    label: null, generator_key: size ? 'proxy.box@1' : null, mount: mountOf(s) as VersionFull['mount'],
    width_mm: size?.w ?? null, depth_mm: size?.d ?? null, height_mm: size?.h ?? null, placement: {} as VersionFull['placement'],
    geometry: { store: { store_sku: s.store_sku, family: s.family, family_name: f.name, family_kind: f.kind, group: s.group, options: s.options, unit: s.unit, unit_per: s.unit_per, brand: s.brand, url: s.url, images: [s.image, ...f.images].filter((x, i, a): x is string => !!x && a.indexOf(x) === i).slice(0, 6), attrs: s.attrs } },
    pricing_model: 'fixed',
    // its cost for margins only (decision 21): its price less its HDS line's margin (rule hl.cost.hds-line), per its unit
    pricing: { mrp: s.mrp ?? undefined, inputs: s.cost != null ? [{ rate: s.cost, class: classOf(s), metric: 'units', label: `Its cost: its price less HomeLane's ${s.cost_line} margin on order value (the HDS line's average, FY26-27 Apr-Sep), until Valence gives its buying price`, source: 'HDS Margin Monitor (Install) FY 26-27, PD (7 Nov 2026)' }] : [] } as unknown as VersionFull['pricing'],
    notes: `From the HomeLane Store (Bangalore, read ${today}): ${s.name}. Sold by the ${s.unit}${s.unit_per ? ` (${s.unit_per})` : ''}${s.gst ? `, ${s.gst}` : ''}.${size ? '' : ' No size on the store: no model until the 3D step.'}`,
    // sold by measure: how many of its unit (a sq ft of paint, a running ft of gypsum, a box), one by default
    parameters: s.unit === 'piece' ? [] : [{ key: 'qty', label: `Quantity (${s.unit})`, type: 'number', unit: s.unit, scope: 'sku', default_value: 1, min_value: 0, max_value: 100000, step: 1, options: null, sort_order: 0 }],
    slots: [], hardware: [], interfaces: [],
    evidence: size ? [ev('width_mm', size.w), ev('depth_mm', size.d), ev('height_mm', size.h)] : [],
  } as unknown as VersionFull;
}

// the sets: by V2 category, at most 500 items each
// --only: a room (furniture) or a category (services.painting), comma separated
const inOnly = (c: string) => !only || only.some((o) => c === o || c.split('.')[0] === o);
const todo = skus.filter((s) => !live.has(s.code) && inOnly(s.category));
const byCat = new Map<string, Sku[]>();
for (const s of todo) byCat.set(s.category, [...(byCat.get(s.category) ?? []), s]);
const lines = [`# The HomeLane Store into V2, ${today}${trial ? ' (trial on a copy)' : ''}`, '', `On ${API}. ${skus.length} SKUs built; ${skus.length - todo.length - skus.filter((s) => !inOnly(s.category)).length} already in V2; ${todo.length} to add in ${byCat.size} categories.`, ''];
const t0 = performance.now();
let added = 0, passed = 0, failed = 0;
const faults = new Map<string, number>();
// the prices first: Bangalore's selling price per new SKU into New, its MRP in the source (an item is checked against Latest)
if (doPrices) {
  const rows = todo.filter((s) => s.price != null).map((s) => ({ key: `store.${s.code}`, value: s.price!, unit: s.unit, label: `${s.name.slice(0, 120)}: the HomeLane Store's selling price`,
    source: `homelanestore.com ${s.url ?? ''}, Bangalore, read ${today}: selling price ₹${s.price}${s.mrp ? `, MRP ₹${s.mrp}` : ''}${s.unit !== 'piece' ? `, per ${s.unit}${s.unit_per ? ` (${s.unit_per})` : ''}` : ''}${s.stock !== 'IN_STOCK' ? ', out of stock' : ''}` }));
  // in batches: one request with 30,000 rows outlasts a request (7 Nov 2026); each batch joins the same New
  let put: { version: string; set: number; same: number } | null = null;
  for (let i = 0; i < rows.length; i += 2000) {
    const b = await call<{ version: string; set: number; same: number }>('/api/costs/bulk', { rows: rows.slice(i, i + 2000), reason: `The HomeLane Store's Bangalore prices for its SKUs new in V2, read ${today} (${SAID})`, subject: `${Math.min(2000, rows.length - i)} HomeLane Store prices (${i / 2000 + 1} of ${Math.ceil(rows.length / 2000)})`, evidence: 'homelanestore.com' });
    put = put ? { version: b.version, set: put.set + b.set, same: put.same + b.same } : b;
  }
  lines.push(put ? `**${put.set} prices into ${put.version}** (${put.same} already so).` : 'No prices to add.');
  if (put && put.set > 0) {
    const c = await call<{ ok: boolean; items: number; rates_changed: { key: string }[]; policy_changed: unknown[] }>(`/api/versions/${put.version}/check`, {});
    // New is published under --as only when all it changes is the store's prices: never someone else's change with them
    const others = c.rates_changed.filter((r) => !r.key.startsWith('store.')).length + c.policy_changed.length;
    lines.push(`New's check: ${c.ok ? 'passes' : 'does not pass'} (${c.items} items).${others ? ` New holds ${others} other changes: not published here.` : ''}${APPROVER ? '' : ' The items go in once it is published (--items).'}`);
    if (APPROVER && c.ok && !others) { await call(`/api/versions/${put.version}/publish`, { reason: SAID }, APPROVER); lines.push(`${put.version} published by ${APPROVER}.`); }
  }
  console.log(lines.slice(-3).join('\n'));
}
// then the items, in change sets by V2 category
for (const [cat, xs] of doItems ? [...byCat].sort((a, b) => a[0].localeCompare(b[0])) : []) {
  for (let i = 0; i < xs.length; i += 500) {
    const part = xs.slice(i, i + 500), n = Math.floor(i / 500) + 1, of = Math.ceil(xs.length / 500);
    const s = await call<{ set: number; items: number; skipped: { code: string; why: string }[] }>('/api/sets', { kind: 'items', reason: `${SAID}; rules ${RULES.map((r) => r.code).join(', ')}`,
      spec: { source: `homelanestore.com, the Bangalore store view, read ${today}`, title: `From the HomeLane Store: ${cat}${of > 1 ? ` (${n} of ${of})` : ''}`, add: part.map((x) => ({ code: x.code, name: x.name.slice(0, 200), category_code: x.category, version: versionOf(x) })) } });
    const c = await check(s.set);
    added += s.items; passed += c.pass + c.no_worse; failed += c.fail.filter((x) => !x.no_worse).length;
    for (const f of c.fail.filter((x) => !x.no_worse)) for (const st of f.stops) { const k = st.replace(/[A-Z0-9][A-Z0-9-]{3,}/g, 'X').replace(/\d[\d,.]*/g, 'n').slice(0, 120); faults.set(k, (faults.get(k) ?? 0) + 1); }
    lines.push(`- ${cat}${of > 1 ? ` (${n}/${of})` : ''}: set #${s.set}, ${s.items} items${s.skipped.length ? ` (${s.skipped.length} passed over: ${s.skipped[0].why})` : ''}; check ${c.pass} pass, ${c.no_worse} no worse, ${c.fail.filter((x) => !x.no_worse).length} stop (${Math.round(c.ms / 1000)} s)`);
    if (APPROVER && !c.fail.some((x) => !x.no_worse)) {
      await call(`/api/sets/${s.set}/approve`, { reason: SAID }, APPROVER);
      await call(`/api/sets/${s.set}/publish`, { reason: SAID }, APPROVER);
    }
    console.log(lines.at(-1));
  }
}
if (doItems) lines.push('', `**${added} items proposed** in ${lines.filter((l) => l.startsWith('- ')).length} sets: ${passed} pass their check, ${failed} stop. ${Math.round((performance.now() - t0) / 1000)} s.`);
if (faults.size) lines.push('', '**What stops them:**', ...[...faults].sort((a, b) => b[1] - a[1]).slice(0, 15).map(([k, n]) => `- ${n}: ${k}`));
fs.writeFileSync(path.join(BUILD, `ingest-${trial ? 'trial' : real ? 'real' : 'copy'}.md`), lines.join('\n') + '\n');
console.log(lines.slice(-4).join('\n'));
