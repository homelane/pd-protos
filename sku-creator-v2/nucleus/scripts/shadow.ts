// Stage N5: shadow prices (PD, 6 Nov 2026: price is Nucleus's selling price; Bengaluru first). For every HomeLane family,
// under each HomeLane product it is sold under, in Bengaluru: Nucleus's own bill, rebuilt from the stage, at its typical
// size and in the reference configuration (the B1S sample's, on the Latest version's prices). For V2's own families, the
// same at V2's default size, against V2's price and cost there. Writes shadow.csv, shadow-v2.csv and n5.md beside the
// stage; reads V2 through its server's API and writes nothing to it.
//   npm run nucleus:shadow
import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { boq, boqData, constructionRows, draftSpecs, openStage, TODAY, type ModuleSizing } from '@v2/nucleus';
import { ROOT, stageDir } from './lib.ts';

const API = process.env.V2_API ?? 'http://127.0.0.1:4192';
const TOKEN = fs.readFileSync(process.env.V2_TOKEN_FILE ?? path.join(ROOT, '.data/token'), 'utf8').trim();
const get = async <T>(p: string): Promise<T> => { const r = await fetch(API + p, { headers: { authorization: `Bearer ${TOKEN}` } }); if (!r.ok) throw new Error(`${p}: ${r.status}`); return r.json() as Promise<T>; };

const dir = stageDir();
const { db: stage, manifest } = openStage(dir);
const decisions = new DatabaseSync(path.join(dir, 'decisions.sqlite'), { readOnly: true });
const city = Number((stage.prepare("select CityID from cities where CityName = 'Bengaluru'").get() as { CityID: number }).CityID);
const d = boqData(stage, city);
const rows = constructionRows(stage);
const mods = new Map((stage.prepare('select CSubTID, CCTID from cabinetsubtypes').all() as { CSubTID: number; CCTID: number }[]).map((r) => [Number(r.CSubTID), Number(r.CCTID)]));
const sizing = new Map((decisions.prepare('select id, sizing from module where sizing is not null').all() as { id: number; sizing: string }[]).map((r) => [Number(r.id), JSON.parse(r.sizing) as ModuleSizing]));
const fams = fs.readFileSync(path.join(dir, 'families.csv'), 'utf8').trim().split('\n').slice(1).map((l) => l.match(/"((?:[^"]|"")*)"/g)!.map((c) => c.slice(1, -1).replace(/""/g, '"')))
  .map(([id, name, state, family, category]) => ({ id: Number(id), name, state, family, category })).filter((f) => f.state === 'known' || f.state === 'new');
const specs = draftSpecs(stage, new Set(fams.map((f) => f.id)), manifest.id);
const hlProducts = new Set((stage.prepare("select PRID from products where IsEnabled = 1 and Brands like '%HOMELANE%'").all() as { PRID: number }[]).map((r) => Number(r.PRID)));
const prodName = new Map((stage.prepare('select PRID, Name from products').all() as { PRID: number; Name: string }[]).map((r) => [Number(r.PRID), r.Name]));
const productsOf = new Map<number, number[]>();
for (const r of stage.prepare('select PRID, CSubTID from productmodules').all() as { PRID: number; CSubTID: number }[]) if (hlProducts.has(Number(r.PRID))) productsOf.set(Number(r.CSubTID), [...(productsOf.get(Number(r.CSubTID)) ?? []), Number(r.PRID)]);
const mid = (x: ModuleSizing['W'] | undefined, f: number) => (!x || x.kind === 'none' ? f : x.kind === 'list' ? x.values[Math.floor(x.values.length / 2)] : x.min + Math.round((x.max - x.min) / x.step / 2) * x.step);

const t0 = performance.now();
const out: string[] = ['nucleus,code,category,product,W,H,D,total,panels,edge_band,hardware,markup,missing'];
const q = (s: unknown) => `"${String(s ?? '').replace(/"/g, '""')}"`;
let priced = 0, partial = 0, unpriced = 0;
const byCat = new Map<string, number[]>();
const bill = (id: number, product: number, size: { W: number; H: number; D: number }) => {
  const sp = specs.get(id)!;
  return boq(d, { id, cctid: mods.get(id)!, rows: rows.get(mods.get(id)!) ?? [], fronts: sp.fronts, product, gola: sp.flags.gola }, size, TODAY);
};
for (const f of fams) {
  const s = sizing.get(f.id), size = { W: mid(s?.W, 600), H: mid(s?.H, 720), D: mid(s?.D, 560) };
  for (const p of productsOf.get(f.id) ?? []) {
    const b = bill(f.id, p, size);
    if (b.markup === null) continue;
    if (!b.missing.length) priced++; else if (b.total > 0) partial++; else unpriced++;
    if (!b.missing.length) byCat.set(f.category, [...(byCat.get(f.category) ?? []), b.total]);
    out.push([f.id, f.family, f.category, prodName.get(p), size.W, size.H, size.D, b.total, b.panels, b.edge_band, b.hardware, b.markup, b.missing.join('; ')].map(q).join(','));
  }
}
fs.writeFileSync(path.join(dir, 'shadow.csv'), out.join('\n') + '\n');

// V2's own families at V2's default size: Nucleus's price there against V2's
type Listed = { sku_id: string; code: string; category: string; kind: string | null; price: number | null; cost: number | null; margin_pct: number | null };
const listed = (await get<{ rows: Listed[] }>('/api/items')).rows.filter((r) => r.kind === 'nucleus.module@1');
const cmp: string[] = ['code,category,product,W,H,D,v2_price,v2_cost,nucleus_price,gap_pct,nucleus_margin_on_v2_cost,missing'];
const gaps: number[] = [], under: string[] = [];
const FLOOR_PCT = 0; /* confidential: set in the price version, not in this public copy */
for (const r of listed) {
  const it = (await get<{ item: { module: { id: number }; parameters: { key: string; default_value: number | null }[] } }>(`/api/items/${r.sku_id}`)).item;
  const id = Number(it.module.id), dv = (k: string, f: number) => Number(it.parameters.find((p) => p.key === k)?.default_value ?? f);
  if (!specs.has(id) || !mods.has(id)) continue;
  const size = { W: dv('width_mm', 600), H: dv('height_mm', 720), D: dv('depth_mm', 560) };
  // the product it is most often sold under: the first HomeLane product with a markup in Bengaluru
  const p = (productsOf.get(id) ?? []).find((x) => d.markup.has(`${id}|${x}`));
  if (!p || r.price == null) continue;
  const b = bill(id, p, size);
  if (b.missing.length) { cmp.push([r.code, r.category, prodName.get(p), size.W, size.H, size.D, r.price, r.cost, b.total, '', '', b.missing.join('; ')].map(q).join(',')); continue; }
  const gap = (b.total - r.price) / r.price * 100, margin = r.cost ? (1 - r.cost / b.total) * 100 : null;
  gaps.push(gap);
  if (margin !== null && margin < FLOOR_PCT) under.push(`${r.code} ${margin.toFixed(0)}%`);
  cmp.push([r.code, r.category, prodName.get(p), size.W, size.H, size.D, r.price, r.cost, b.total, gap.toFixed(1), margin?.toFixed(1) ?? '', ''].map(q).join(','));
}
fs.writeFileSync(path.join(dir, 'shadow-v2.csv'), cmp.join('\n') + '\n');
const med = (xs: number[]) => { const s = [...xs].sort((a, b) => a - b); return s.length ? s[Math.floor(s.length / 2)] : 0; };
const lines = [
  `# Nucleus ingest N5: shadow prices on ${manifest.id}`, '',
  `Nucleus's own bill for each HomeLane family under each HomeLane product, in Bengaluru, at its typical size, in the B1S sample's configuration on the Latest version's prices (its front core the BWP 16 one priced now). ${Math.round(performance.now() - t0)} ms.`, '',
  `| | Family and product pairs |`, '|---|---|', `| Every line priced | ${priced} |`, `| Some line with no price | ${partial} |`, `| None priced | ${unpriced} |`, '',
  `Median price by V2 category (whole bills): ${[...byCat].sort((a, b) => b[1].length - a[1].length).slice(0, 8).map(([c, xs]) => `${c} ₹${Math.round(med(xs)).toLocaleString('en-IN')} (${xs.length})`).join('; ')}.`, '',
  `**V2's own families at V2's default size:** ${gaps.length} compared; Nucleus's price against V2's, median ${med(gaps).toFixed(0)}%, from ${Math.min(...gaps).toFixed(0)}% to ${Math.max(...gaps).toFixed(0)}%.`,
  `On V2's own (HomeLane's) costs, ${under.length} of them would sell under the margin floor at Nucleus's price${under.length ? ` (${under.slice(0, 6).join(', ')})` : ''}.`,
];
fs.writeFileSync(path.join(dir, 'n5.md'), lines.join('\n') + '\n');
console.log(lines.join('\n'));
