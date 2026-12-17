// Stage N9: V2 prices its library modules as Nucleus does (PD, 6 Nov 2026: "Nucleus price", over the margin floor;
// "use each item's defaults, build the Nucleus pricing"). From the stage, N0's decisions, N1's crosswalk and N2's rates:
// the price version's Nucleus layer (markups by module and product in Bengaluru, and the nx.price.* rules' data), the
// rates New lacks for it, and each of V2's library items' construction rows, hardware kit and product. Writes
// pricing-*.csv/json and n9.md beside the stage. Writes to a store only when asked, and to V2's own only with --real:
//   npm run nucleus:pricing                  the layer, rates, kits and products, from the stage and V2's items (reads :4192)
//   npm run nucleus:pricing -- --propose     and on a copy (V2_API, default :4199): the rates and the layer into New
//                                            (each item's rows, kit, drawer systems and product come with N10's rebase)
//   npm run nucleus:pricing -- --measure     every item priced on New at its defaults and under each of its products,
//                                            against its price on Latest (pricing-v2.csv; reads only, any server)
//   --real                                   on V2's own store, once PD has reviewed the copy
import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { baseRates, constructionRows, draftSpecs, nucleusPricing, openStage, PRICING_RULES } from '@v2/nucleus';
import { ROOT, stageDir } from './lib.ts';

const arg = (a: string) => process.argv.includes(a);
const propose = arg('--propose'), measure = arg('--measure'), real = arg('--real');
const API = process.env.V2_API ?? (propose ? 'http://127.0.0.1:4199' : 'http://127.0.0.1:4192');
if (propose && /:4192\b/.test(API) && !real) throw new Error("this writes V2's own store: run it on a copy (V2_API), or say --real once PD has reviewed the copy");
const TOKEN = fs.readFileSync(process.env.V2_TOKEN_FILE ?? path.join(ROOT, '.data/token'), 'utf8').trim();
const BY = 'Nucleus ingest (Claude)';
async function call<T>(p: string, body?: object, by = BY): Promise<T> {
  const r = await fetch(API + p, { method: body ? 'POST' : 'GET', headers: { 'content-type': 'application/json', authorization: `Bearer ${TOKEN}` }, body: body ? JSON.stringify({ by, ...body }) : undefined });
  const j = await r.json() as T & { error?: string };
  if (!r.ok) throw new Error(`${p}: ${j.error ?? r.status}`);
  return j;
}

const dir = stageDir();
const { db: stage, manifest } = openStage(dir);
const crosswalk = new DatabaseSync(path.join(dir, 'crosswalk.sqlite'), { readOnly: true });
const decisions = new DatabaseSync(path.join(dir, 'decisions.sqlite'), { readOnly: true });
const source = `Nucleus ${manifest.id}, price version ${manifest.latest.pvid} (${manifest.latest.name})`;
const t0 = performance.now();

// N3's families: each module's V2 category
const fams = fs.readFileSync(path.join(dir, 'families.csv'), 'utf8').trim().split('\n').slice(1).map((l) => l.match(/"((?:[^"]|"")*)"/g)!.map((c) => c.slice(1, -1).replace(/""/g, '"')))
  .map(([id, , state, , category]) => ({ id: Number(id), state, category })).filter((f) => f.state === 'known' || f.state === 'new');
const categories = new Map(fams.map((f) => [f.id, f.category]));
const combos = new Map([...draftSpecs(stage, new Set(fams.map((f) => f.id)), manifest.id)].map(([id, s]) => [id, s.front_combo]));

// V2's library items: their module, category, front combination and hinge
type Item = { sku_id: string; version_id: string; code: string; category: string; module: { id: number; front_combo: string }; hardware: { component: string; hardware_code: string; part_no?: string | null }[] };
const listed = (await call<{ rows: { sku_id: string; kind: string | null }[] }>('/api/items')).rows.filter((r) => r.kind === 'nucleus.module@1');
const items: Item[] = [];
for (const r of listed) items.push((await call<{ item: Item }>(`/api/items/${r.sku_id}`)).item);
for (const it of items) combos.set(it.module.id, it.module.front_combo ?? combos.get(it.module.id));
const named = items.flatMap((it) => it.hardware.filter((h) => h.component === 'hinge' && h.part_no).map((h) => ({ make: h.hardware_code, part_no: h.part_no! })));

const base = baseRates(stage, crosswalk, { source });
const out = nucleusPricing(stage, crosswalk, decisions, { source, base, categories, named, combos, modules: items.map((it) => it.module.id) });

// each item's rows (with the core a row names), kit and product
const rows = constructionRows(stage);
const cct = new Map((stage.prepare('select CSubTID, CCTID from cabinetsubtypes').all() as { CSubTID: number; CCTID: number }[]).map((r) => [Number(r.CSubTID), Number(r.CCTID)]));
const panelsOf = (id: number) => (rows.get(cct.get(id)!) ?? []).map(({ section: _s, exposed: _e, glass: _g, core, ...r }) => ({ ...r, ...(core ? { core } : {}) }));
const plan = items.map((it) => {
  const p = out.product(it.module.id, it.category), panels = panelsOf(it.module.id), kit = out.kits.get(it.module.id) ?? null;
  const drawers = out.drawers.get(it.module.id) ?? null;
  return { it, product: p, panels, kit, drawers };
});

// beside the stage
const q = (s: unknown) => `"${String(s ?? '').replace(/"/g, '""')}"`;
fs.writeFileSync(path.join(dir, 'pricing-layer.json'), JSON.stringify(out.layer));
fs.writeFileSync(path.join(dir, 'pricing-rates.csv'), ['key,value,unit,label,source', ...out.rates.map((r) => [r.key, r.value, r.unit, r.label, r.source].map(q).join(','))].join('\n') + '\n');
fs.writeFileSync(path.join(dir, 'pricing-cases.csv'), ['rule,kind,id,name,decision,detail', ...out.cases.map((c) => [c.rule, c.kind, c.id, c.name, c.decision, c.detail].map(q).join(','))].join('\n') + '\n');
fs.writeFileSync(path.join(dir, 'pricing-items.csv'), ['code,module,category,product,why,rows,kit', ...plan.map((x) => [x.it.code, x.it.module.id, x.it.category, x.product.product ?? '', x.product.detail, x.panels.length, x.kit?.length ?? 0].map(q).join(','))].join('\n') + '\n');
const L = out.layer, count = (o: object) => Object.keys(o).length;
const byProduct = new Map<string, number>();
for (const x of plan) { const k = x.product.product == null ? 'none' : L.products[x.product.product]?.name ?? String(x.product.product); byProduct.set(k, (byProduct.get(k) ?? 0) + 1); }
const lines = [
  `# Nucleus ingest N9: Nucleus's pricing in V2, on ${manifest.id}`, '',
  `${source}; ${L.city}. ${Math.round(performance.now() - t0)} ms.`, '',
  "**The price version's Nucleus layer** (policy rows of layer `nucleus`, changed in New as a cost is):", '',
  '| | Rows |', '|---|---|',
  `| Markups, by module and product | ${count(L.markups)} |`, `| HomeLane products | ${count(L.products)} |`, `| Panel core selection | ${count(L.select)} |`,
  `| Boards by colour and thickness | ${count(L.boards)} (${count(L.lowest)} lowest colours) |`, `| Edge bands, parts, handles, legs | ${count(L.bands)}, ${count(L.parts)}, ${count(L.handles)}, ${count(L.legs)} |`,
  `| Carcass boards | ${count(L.carcass)} |`, `| Front cores (finish type and board) | ${count(L.fronts)} |`, `| V2 shades with a Nucleus face | ${count(L.shades)} |`,
  `| Common faces, inside laminates, named parts | ${count(L.finishes)}, ${count(L.backs)}, ${count(L.models)} |`, `| Drawer systems | ${count(L.accessories)} |`, `| All rows | ${out.rows.length} |`, '',
  `**Rates New lacks:** ${out.rates.length} (${[...new Set(out.rates.map((r) => r.key.split('.')[1]))].map((k) => `${out.rates.filter((r) => r.key.split('.')[1] === k).length} ${k}`).join(', ')}).`, '',
  `**V2's library items:** ${plan.length}; ${plan.filter((x) => x.panels.length).length} with Nucleus's construction rows, ${plan.filter((x) => x.kit?.length).length} with a kit, ${plan.filter((x) => x.drawers?.length).length} offering drawer systems (N10's rebase gives them these). Products: ${[...byProduct].sort((a, b) => b[1] - a[1]).map(([k, n]) => `${k} ${n}`).join(', ')}.`, '',
  '**Rules:**', '', ...PRICING_RULES.map((r) => `- \`${r.code}\` ${r.title}: ${r.decides}.`), '',
  '**Cases:**', '', ...out.cases.filter((c) => c.id !== '*' || c.rule !== 'nx.price.markup').slice(0, 60).map((c) => `- \`${c.rule}\` ${c.name}: ${c.decision}, ${c.detail}`),
];

if (propose) {
  const v = await call<{ version: string; set: number; same: number }>('/api/costs/bulk', { rows: out.rates, reason: `Nucleus ingest N9: the rates Nucleus's pricing needs that New lacks (${manifest.id})`, subject: `${out.rates.length} Nucleus base prices for pricing`, evidence: source });
  const p = await call<{ version: string; set: number; removed: number; same: number }>('/api/policy/bulk', { layer: 'nucleus', rows: out.rows, replace: true, reason: `Nucleus ingest N9: Nucleus's markups and pricing rules (${manifest.id}; PD, 6 Nov 2026: price is Nucleus's selling price)`, subject: `Nucleus's pricing, ${count(L.markups)} markups`, evidence: source });
  lines.push('', `**Into ${p.version}:** ${v.set} rates (${v.same} already so); ${p.set} Nucleus rows (${p.same} already so, ${p.removed} taken out).`);
}

if (measure) {
  const FLOOR_PCT = 0; /* confidential: set in the price version, not in this public copy */
  // every library item at its defaults on New, by Nucleus's bill (or why not), against its V2 price on Latest, and under
  // each other product its module is sold under
  type Priced = { price: number | null; cost: number; margin_pct: number | null; basis: string; missing: string[]; nucleus?: { product: number | null; product_name: string | null; markup: number | null; assumed: string[]; why: string | null } };
  const now = await call<{ rows: { sku_id: string; code: string; kind: string | null; category: string }[] }>('/api/items');
  const csv = ['code,category,product,markup,nucleus_price,v2_price,gap_pct,homelane_cost,margin_pct,basis,why_or_assumed,other_products'];
  const gaps: number[] = [], why = new Map<string, number>(), under: string[] = [];
  let byNucleus = 0;
  for (const r of now.rows.filter((x) => x.kind === 'nucleus.module@1')) {
    const n = await call<Priced>(`/api/items/${r.sku_id}/price?on=new`), l = await call<Priced>(`/api/items/${r.sku_id}/price`);
    const nx = n.nucleus;
    let others = '';
    if (n.basis === 'nucleus' && nx?.product != null) {
      byNucleus++;
      if (l.price) gaps.push((n.price! - l.price) / l.price * 100);
      if (n.margin_pct != null && n.margin_pct < FLOOR_PCT) under.push(`${r.code} ${n.margin_pct.toFixed(0)}%`);
      const ps = (out.productsOf.get(Number((plan.find((x) => x.it.sku_id === r.sku_id)?.it.module.id))) ?? []).filter((p) => p !== nx.product);
      const each: string[] = [];
      for (const p of ps.slice(0, 6)) { const x = await call<Priced>(`/api/items/${r.sku_id}/price?on=new&product=${p}`); if (x.basis === 'nucleus') each.push(`${L.products[p]?.name}: ${x.price}`); }
      others = each.join('; ');
    } else { const k = (nx?.why ?? n.missing.join('; ')).replace(/\d[\d.,]*/g, '#').slice(0, 90); why.set(k, (why.get(k) ?? 0) + 1); }
    csv.push([r.code, r.category, nx?.product_name ?? '', nx?.markup ?? '', n.basis === 'nucleus' ? n.price : '', l.price, l.price && n.basis === 'nucleus' ? ((n.price! - l.price) / l.price * 100).toFixed(1) : '', n.cost, n.margin_pct ?? '', n.basis, nx?.why ?? nx?.assumed.join('; ') ?? '', others].map(q).join(','));
  }
  fs.writeFileSync(path.join(dir, 'pricing-v2.csv'), csv.join('\n') + '\n');
  const med = (xs: number[]) => { const s = [...xs].sort((a, b) => a - b); return s.length ? s[Math.floor(s.length / 2)] : 0; };
  lines.push('', `**Priced on New at each item's defaults:** ${byNucleus} of ${csv.length - 1} by Nucleus's bill; Nucleus's price against V2's own on Latest, median ${med(gaps).toFixed(0)}% (from ${Math.min(...gaps).toFixed(0)}% to ${Math.max(...gaps).toFixed(0)}%). ${under.length} under V2's margin floor on HomeLane's own costs, priced at Nucleus's all the same (nx.price.floor)${under.length ? `: ${under.slice(0, 6).join(', ')}${under.length > 6 ? '...' : ''}` : ''}.`);
  if (why.size) lines.push('', `**V2's own price, and why:** ${[...why].sort((a, b) => b[1] - a[1]).map(([k, n]) => `${n} ${k}`).join('; ')}.`);
}

fs.writeFileSync(path.join(dir, 'n9.md'), lines.join('\n') + '\n');
console.log(lines.join('\n'));
