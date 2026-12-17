// The store's sofas drawn by their own designs (PD, 9 Nov 2026: "Let's build 10 more sofa modules using the same system
// that V1 used for the original construction. Setting the colours to it, or the fabric options, can be done by Haiku"):
// every variant of every family a design in furniture.sofaDesign@1 draws, at the configuration the store sells it as
// (its seating: a 3 seater, a 3+2+1 set, a 3 seater with the lounger on the left and an ottoman) and in the fabric its
// photo shows (sofadesigns/fabrics.ts, read by Haiku). Its stated size becomes the size drawn. One change set; a store
// item keeps the store's price.
//   npx tsx designs/scripts/sofas.ts                 the plan (designs/sofas-plan.csv)
//   npx tsx designs/scripts/sofas.ts --propose       the change set, on a copy (V2_API, default :4199)
//   npx tsx designs/scripts/sofas.ts --publish       checked, approved and published (as PD via Claude, PD's ask of 9 Nov 2026)
//   --real                                           on V2's own store (:4192)
import fs from 'node:fs';
import path from 'node:path';
import { SOFA_DESIGNS, SOFA_FABRICS, SOFA_SET_PIECES, getGenerator, sofaConfigOf, type SofaDesignConfig } from '@v2/geometry';

const ROOT = path.resolve(import.meta.dirname, '../..');
const arg = (a: string) => process.argv.includes(a);
const publish = arg('--publish'), propose = arg('--propose') || publish, real = arg('--real');
const API = process.env.V2_API ?? (real ? 'http://127.0.0.1:4192' : 'http://127.0.0.1:4199');
if (propose && /:4192\b/.test(API) && !real) throw new Error("this writes V2's own store: run it on a copy (V2_API), or say --real");
const TOKEN = fs.readFileSync(process.env.V2_TOKEN_FILE ?? path.join(ROOT, '.data/token'), 'utf8').trim();
const BY = 'Sofa designs (Claude)', APPROVER = 'PD via Claude', KEY = 'furniture.sofaDesign@1';
const DECIDED = 'PD, 9 Nov 2026: "Let\'s build 10 more sofa modules using the same system that V1 used for the original construction. Setting the colours to it, or the fabric options, can be done by Haiku. The photorealism needs to be baked in the code when you are creating the design."';
async function call<T>(p: string, body?: object, by = BY): Promise<T> {
  const r = await fetch(API + p, { method: body ? 'POST' : 'GET', headers: { 'content-type': 'application/json', authorization: `Bearer ${TOKEN}` }, body: body ? JSON.stringify({ by, ...body }) : undefined });
  const j = await r.json() as T & { error?: string };
  if (!r.ok) throw new Error(`${p}: ${j.error ?? r.status}`);
  return j;
}

interface Variant { sku_id: string; code: string; name: string; cells: Record<string, string> }

const gen = getGenerator(KEY)!;
type Plan = { v: Variant; design: string; config: SofaDesignConfig; fabric: string; dims: { width_mm: number; depth_mm: number; height_mm: number } };
const plans: Plan[] = [], left: { code: string; name: string; why: string }[] = [];
for (const d of SOFA_DESIGNS) {
  const fabricOf = new Map((SOFA_FABRICS[d.spec.id] ?? []).flatMap((f) => f.skus.map((c) => [c, f.id] as const)));
  for (const fam of d.spec.families) {
    const j = await call<{ variants: { rows: Variant[] } }>(`/api/catalogue/family/${encodeURIComponent(`s:${fam}`)}`);
    for (const v of j.variants.rows) {
      const config = sofaConfigOf(v.cells.seating_capacity ?? '', v.name, d.spec.sizes);
      const sold = config && ((SOFA_SET_PIECES as Record<string, string[]>)[config] ?? [config]).every((p) => (d.spec.sizes as Record<string, unknown>)[p]);
      const fabric = fabricOf.get(v.code);
      if (!config || !sold) { left.push({ code: v.code, name: v.name, why: config ? `${d.spec.name} is not drawn as ${config}` : `its seating "${v.cells.seating_capacity ?? ''}" says nothing drawn` }); continue; }
      if (!fabric) { left.push({ code: v.code, name: v.name, why: 'no fabric read off its photo' }); continue; }
      const ir = gen.build({ params: { design: d.spec.id, config, fabric }, dims: { w: 0, d: 0, h: 0 } } as never);
      plans.push({ v, design: d.spec.id, config, fabric, dims: { width_mm: Math.round(ir.bounds.w), depth_mm: Math.round(ir.bounds.d), height_mm: Math.round(ir.bounds.h) } });
    }
  }
}

const by = new Map<string, number>();
for (const p of plans) by.set(p.design, (by.get(p.design) ?? 0) + 1);
console.log(`${plans.length} sofas to draw: ${[...by].map(([k, n]) => `${k} ${n}`).join(', ')}`);
console.log(`${left.length} left as they are${left.length ? `: ${left.map((l) => `${l.code} (${l.why})`).join('; ')}` : ''}`);
const csv = (x: unknown) => `"${String(x ?? '').replace(/"/g, '""')}"`;
fs.writeFileSync(path.join(ROOT, 'designs/sofas-plan.csv'), ['code,name,design,config,fabric,w,d,h,why', ...plans.map((p) => [p.v.code, p.v.name, p.design, p.config, p.fabric, p.dims.width_mm, p.dims.depth_mm, p.dims.height_mm, ''].map(csv).join(',')),
  ...left.map((l) => [l.code, l.name, '', '', '', '', '', '', l.why].map(csv).join(','))].join('\n'));
console.log('plan: designs/sofas-plan.csv');

if (propose) {
  const source = (p: Plan) => `${SOFA_DESIGNS.find((d) => d.spec.id === p.design)!.spec.name} modelled to the store's photos the way V1 modelled HomeLane's own sofas (furniture.sofaDesign@1); its fabric read off its photo by Haiku`;
  const edits = Object.fromEntries(plans.map((p) => [p.v.sku_id, { design: { generator: KEY, params: { design: p.design, config: p.config, fabric: p.fabric }, dims: p.dims, source: source(p) } }]));
  const title = `3D for ${plans.length} store sofas: ${by.size} designs modelled to their photos, in the fabric each photo shows`;
  const made = await call<{ set: number; items: number; skipped: { code: string; why: string }[] }>('/api/sets', { kind: 'bulk', spec: { skus: Object.keys(edits), edit: {}, edits, title }, reason: title, evidence: DECIDED });
  console.log(`change set #${made.set}: ${made.items} items${made.skipped.length ? `, ${made.skipped.length} passed over: ${made.skipped.map((s) => `${s.code} ${s.why}`).join('; ')}` : ''}`);
  if (publish) {
    const ck = await call<{ pass: number; fail: { code: string; stops: string[] }[]; items: number }>(`/api/sets/${made.set}/check`, {});
    console.log(`checked: ${ck.pass} pass, ${ck.fail.length} fail`);
    if (ck.fail.length) { for (const f of ck.fail.slice(0, 10)) console.log(`  ${f.code}: ${f.stops.join('; ').slice(0, 240)}`); throw new Error(`change set #${made.set} is not approved: ${ck.fail.length} items fail their check`); }
    await call(`/api/sets/${made.set}/approve`, { reason: DECIDED }, APPROVER);
    await call(`/api/sets/${made.set}/publish`, { reason: DECIDED }, APPROVER);
    console.log(`published as ${APPROVER}`);
  }
}
