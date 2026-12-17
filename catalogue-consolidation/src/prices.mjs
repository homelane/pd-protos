// Project Atom, tools: what every structure sells for, part by part, at every size step (PD, 29 Nov 2026: "a pricing
// section of modules. Only modules ... Within a structure, I should be able to select the inners that are possible for
// that structure and the finishes that are possible for that structure, and be able to see the price dynamically ... the
// price for the entire range, the price at the smallest size, the price at the largest size ... what the step jumps
// available are for that particular module. This is to build out the NSD programme").
// For every live cabinet (a module with a box), grouped by its structure (the box, src/kit.mjs partsOf):
//   - Nucleus's own bill (SKU Creator V2's boq.ts, read-only on V2's staged copy, the October 2026 version, Bengaluru,
//     under the module's product, the reference configuration src/modules.mjs prices in) at every width step of the
//     structure (each module's listed widths, and every 50 mm across the structure's range) at the structure's height and
//     depth (the size homes chose most on its most chosen module, held inside each module's own range), and at the
//     module's smallest and largest size (every axis at its least, every axis at its most);
//   - each bill split by layer (box, inner set, accessories, drawer box, drawer fronts, fronts, fillers), so a structure
//     can be priced with an inner set and a facade that no one module carries today (box and inner set from one module,
//     fronts from another), said so on the page;
//   - the square feet of its fronts and its markup, so a finish prices as Nucleus prices a front: (core + face finish +
//     balancer) x markup x area; a finish is any finish series Nucleus allows on the module (cabinetfinishseriestypes),
//     at its Nucleus base rate. Glass, aluminium and membrane fronts are priced the same way here, which Nucleus does not
//     do for all of them: the page says the finish price is the laminate way of pricing it.
// Sizes, steps and the sizes homes chose (the R2P quotes of the 12 months, each module's most chosen) come with it.
// Cost (PD, 29 Nov 2026: "we should put the cost price for all the modules, including the structures, internals, and
// facades"): every bill line at HomeLane's buying price, the one loop 2.3 measured (.data/modules-use/buying.json): SAP's
// valuation price for the line's own item where its RM code gives it cleanly, else its type's measured ratio of buying
// price to Nucleus base rate (boards, laminates, hardware; edge bands every line's). A front's three parts (core, face
// finish, balancer) each at their own. The cost is of the materials in the bill, not the factory's conversion, logistics
// or installation, and Nucleus's base rate is never used as cost. DesignCafe modules carry no markup, so no list price,
// but their bill still has quantities, so they have a cost.
// Run with V2's tsx: npm run prices (after npm run modules and npm run pricing's buying table). Writes .data/prices.json.
// Reads only.
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { createRequire } from 'node:module';
import { panelLayer, hardwareLayer } from './layers.mjs';
import { partsOf, shutterNames } from './kit.mjs';
import { lineItem } from './pricing.mjs';

const ROOT = path.resolve(import.meta.dirname, '..');
const DATA = path.join(ROOT, '.data');
const V2 = path.resolve(ROOT, '../SKU Creator V2');
const STAGE = path.join(V2, '.data/nucleus/preprod-2026-11-06');
const read = (f, d) => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch { return d; } };
const r0 = (n) => Math.round(n), r2 = (n) => Math.round(n * 100) / 100;
const BENGALURU = 10001;
export const SETS = ['kitchen', 'wardrobes', 'other'];
/** the layers a price splits into, in the order a row keeps them */
export const PL = ['box', 'inner', 'accessory', 'drawer', 'drawer front', 'front', 'filler'];
/** the layers a module's box and inner set come from, and those its fronts come from (a composed configuration) */
export const SIDE_INNER = ['box', 'inner', 'accessory'], SIDE_FRONT = ['drawer', 'drawer front', 'front', 'filler'];
/** a price row: size, price by layer, cost by layer, the fronts' square feet, the cost from items' own buying prices
 *  on each side */
export const ROW = ['W', 'H', 'D', ...PL, ...PL.map((k) => `${k} cost`), 'frontSqft', 'known inner', 'known front'];
const clamp = (v, [a, z]) => Math.min(Math.max(v, a), z);

/** an item's buying price a unit: its own SAP price if it has one, else its Nucleus base rate times its type's ratio */
export function buyingOf(buying) {
  const own = new Map((buying?.items ?? []).map((b) => [b.nid, b])), R = buying?.ratios ?? {};
  return (nid, type, rate) => { const b = nid != null ? own.get(nid) : null; return b ? { buy: b.buy, own: true } : { buy: rate * (R[type] ?? R.all), own: false }; };
}

/** one bill line's buying cost and the part of it from items' own prices: a front by its three parts (core, face finish,
 *  balancer), each at its own; anything else by its item (src/pricing.mjs lineItem) */
export function lineCost(l, d, unit) {
  if (String(l.key).startsWith('front.')) {
    const [cm, face, back] = String(l.key).slice(6).split('+').map(Number);
    const parts = [unit(Number(`45${cm}`), 'Core Material', d.core.get(cm) ?? 0), unit(face, 'Family & Variant', d.series.get(face) ?? 0), unit(back, 'Family & Variant', d.series.get(back) ?? 0)];
    return { cost: l.qty * parts.reduce((a, p) => a + p.buy, 0), own: l.qty * parts.filter((p) => p.own).reduce((a, p) => a + p.buy, 0) };
  }
  const { nid, type } = lineItem(l.key), u = unit(nid, type ?? 'all', l.rate);
  return { cost: l.qty * u.buy, own: u.own ? l.qty * u.buy : 0 };
}

/** a structure's width steps: every listed width of its modules, and every 50 mm (100 mm on a long range) across it */
export function gridOf(mods) {
  const lo = Math.min(...mods.map((m) => m.size.w[0])), hi = Math.max(...mods.map((m) => m.size.w[1]));
  const out = new Set([lo, hi]);
  for (const m of mods) for (const w of m.size.widths?.length <= 40 ? m.size.widths : []) out.add(w);
  const step = (hi - lo) / 50 > 40 ? 100 : 50;
  for (let w = Math.ceil(lo / step) * step; w < hi; w += step) out.add(w);
  return [...out].filter((w) => w >= lo && w <= hi).sort((a, b) => a - b);
}

export async function buildPrices() {
  const t = Date.now();
  const imp = (p) => import(pathToFileURL(path.join(V2, p)).href);
  const { constructionRows } = await imp('packages/nucleus/src/construction.ts');
  const { draftSpecs } = await imp('packages/nucleus/src/families.ts');
  const { boqData, boq, TODAY } = await imp('packages/nucleus/src/boq.ts');
  const { DatabaseSync } = createRequire(import.meta.url)('node:sqlite');

  // the live cabinets of every set, each once (a module is in one set)
  const all = [];
  for (const set of SETS) {
    const f = read(path.join(DATA, `modules-${set}.json`), null);
    if (!f) throw new Error(`no module list for ${set}: npm run modules`);
    for (const m of f.modules) if (m.live && m.carcass && m.sig && m.size?.w) all.push({ ...m, set });
  }
  const names = shutterNames();

  const st = new DatabaseSync(path.join(STAGE, 'staging.sqlite'), { readOnly: true });
  const q = (sql, ...a) => st.prepare(sql).all(...a);
  const cct = new Map(q('select CSubTID, CCTID from cabinetsubtypes').map((r) => [Number(r.CSubTID), Number(r.CCTID)]));
  const rows = constructionRows(st);
  const specs = draftSpecs(st, new Set(all.map((m) => m.id)), 'preprod-2026-11-06');
  const d = boqData(st, BENGALURU);
  // the finishes: every enabled finish series with a price, and the series Nucleus allows on each module
  const ftName = new Map(q('select FTID, Name, DisplayName from finishtypes').map((r) => [Number(r.FTID), String(r.DisplayName || r.Name).trim()]));
  const series = new Map();
  for (const r of q('select FTSID, Name, FTID, Brands, FinishCategory, IsEnabled, IsGlass from finishtypeseries')) {
    const rate = d.series.get(Number(r.FTSID));
    // a series with no base rate (every DesignCafe series in this dump) is listed with no price
    if (!r.IsEnabled) continue;
    series.set(Number(r.FTSID), { id: Number(r.FTSID), name: String(r.Name).trim(), ft: Number(r.FTID), type: ftName.get(Number(r.FTID)) ?? 'Other', rate: rate > 0 ? r2(rate) : null, brands: String(r.Brands ?? '').split('|').map((s) => s.trim()).filter(Boolean), glass: !!r.IsGlass });
  }
  const want = new Set(all.map((m) => m.id)), allowed = new Map(), allowedFrom = new Map();
  for (const r of q('select CSubTID, FTSID from cabinetfinishseriestypes')) {
    const id = Number(r.CSubTID), s = Number(r.FTSID);
    if (!want.has(id) || !series.has(s)) continue;
    if (!allowed.has(id)) { allowed.set(id, new Set()); allowedFrom.set(id, 'series'); }
    allowed.get(id).add(s);
  }
  // a module with no series listed (every DesignCafe module) takes the series of the finish types it allows
  // (cabinetfinishtypes) that are offered to its brand
  const brandsOf = new Map(q('select CSubTID, Brands from cabinetsubtypes').map((r) => [Number(r.CSubTID), String(r.Brands ?? '').split('|').map((x) => x.trim()).filter(Boolean)]));
  const types = new Map();
  for (const r of q('select CSubTID, FTID from cabinetfinishtypes')) { const id = Number(r.CSubTID); if (!want.has(id) || allowed.has(id)) continue; if (!types.has(id)) types.set(id, new Set()); types.get(id).add(Number(r.FTID)); }
  for (const [id, fts] of types) {
    const bs = new Set(brandsOf.get(id) ?? []), ok = [...series.values()].filter((x) => fts.has(x.ft) && x.brands.some((b) => bs.has(b))).map((x) => x.id);
    if (ok.length) { allowed.set(id, new Set(ok)); allowedFrom.set(id, 'types'); }
  }
  st.close();
  const refFace = d.series.get(TODAY.front.face_series);
  const buying = read(path.join(DATA, 'modules-use/buying.json'), null);
  if (!buying) throw new Error('no buying table in .data/modules-use (scripts/modules-margins.sql, loop 2.3)');
  const unit = buyingOf(buying);
  // a finish's buying price a square foot: its own SAP price, else its base rate at the laminates' measured ratio
  for (const s of series.values()) { const u = s.rate == null ? null : unit(s.id, 'Family & Variant', s.rate); s.cost = u ? r2(u.buy) : null; s.costOwn = !!u?.own; }
  const refUnit = unit(TODAY.front.face_series, 'Family & Variant', refFace);

  const layerOfLine = (l) => {
    if (l.group !== 'Hardware') return panelLayer(l.part);
    if (l.part === 'legs') return 'box';
    if (l.part === 'kit') return hardwareLayer('', d.hwName.get(Number(String(l.key).split('.')[1])) ?? '');
    return /hinge|handle/.test(l.key) || l.key.startsWith('handle') ? (panelLayer(l.part) === 'drawer front' ? 'drawer front' : 'front') : panelLayer(l.part);
  };
  /** one bill, kept small (ROW): size, price by layer, buying cost by layer, front sq ft, cost from own prices a side */
  const price = (mod, size) => {
    const b = boq(d, mod, size, TODAY), by = Object.fromEntries(PL.map((k) => [k, 0])), cost = Object.fromEntries(PL.map((k) => [k, 0]));
    let sqft = 0, ownIn = 0, ownFr = 0;
    for (const l of b.lines) {
      const k = layerOfLine(l); if (!(k in by)) continue;
      const c = lineCost(l, d, unit);
      by[k] += l.amount; cost[k] += c.cost; if (SIDE_INNER.includes(k)) ownIn += c.own; else ownFr += c.own;
      if (String(l.key).startsWith('front.')) sqft += l.qty;
    }
    return { row: [size.W, size.H, size.D, ...PL.map((k) => r0(by[k])), ...PL.map((k) => r0(cost[k])), r2(sqft), r0(ownIn), r0(ownFr)], markup: b.markup, missing: b.missing };
  };

  // the finish lists, each list once (many modules allow the same series)
  const lists = new Map(), listId = (set) => { const k = [...set].sort((a, b) => a - b).join(','); if (!lists.has(k)) lists.set(k, lists.size); return lists.get(k); };

  const bySig = new Map();
  for (const m of all) { if (!bySig.has(m.sig)) bySig.set(m.sig, []); bySig.get(m.sig).push(m); }
  const structures = [];
  let bills = 0;
  for (const [sig, mods] of bySig) {
    mods.sort((a, b) => (b.use?.pieces ?? 0) - (a.use?.pieces ?? 0) || String(a.code).localeCompare(String(b.code)));
    const lead = mods[0], grid = gridOf(mods);
    const H = lead.ref?.H ?? lead.size.h[0], D = lead.ref?.D ?? lead.size.d[0];
    const out = [];
    for (const m of mods) {
      const mod = { id: m.id, cctid: cct.get(m.id), rows: rows.get(cct.get(m.id)) ?? [], fronts: (specs.get(m.id)?.fronts ?? []).map((f) => ({ name: f.name, type: f.type, w: f.w, h: f.h })), product: m.product?.id ?? 0, gola: !!specs.get(m.id)?.flags?.gola };
      const h = clamp(H, m.size.h), dd = clamp(D, m.size.d);
      let markup = null, missing = [];
      const ladder = grid.filter((w) => w >= m.size.w[0] && w <= m.size.w[1]).map((W) => { const x = price(mod, { W, H: h, D: dd }); markup ??= x.markup; if (x.missing.length) missing = x.missing; return x.row; });
      const small = price(mod, { W: m.size.w[0], H: m.size.h[0], D: m.size.d[0] }).row, large = price(mod, { W: m.size.w[1], H: m.size.h[1], D: m.size.d[1] }).row;
      bills += ladder.length + 2;
      const { parts, labels } = partsOf(m, names);
      out.push({
        id: m.id, code: m.code, name: m.name, brand: m.brand, set: m.set, kind: m.kind, group: m.group, type: m.type, product: m.product?.name ?? null,
        size: { w: m.size.w, h: m.size.h, d: m.size.d, step: m.size.step, free: m.size.free, widths: m.size.widths ?? [] },
        parts, labels, markup, priced: markup != null, missing: missing.slice(0, 4), finishes: allowed.has(m.id) ? listId(allowed.get(m.id)) : null, finishFrom: allowedFrom.get(m.id) ?? null,
        ladder, small, large,
        use: m.use ? { pieces: m.use.pieces, homes: m.use.homes, sizes: m.use.sizes ?? [] } : null,
      });
    }
    structures.push({ sig, label: partsOf(lead, names).labels.structure, lead: lead.id, code: lead.code, name: lead.name, set: lead.set, sets: [...new Set(mods.map((m) => m.set))], kind: lead.kind, group: lead.group, H, D, grid, modules: out });
  }
  const finishList = [...lists.keys()].map((k) => (k ? k.split(',').map(Number) : []));
  const r = {
    made: new Date().toISOString(), version: 'Oct 2026 (PVID 10128)', city: 'Bengaluru',
    config: 'the reference configuration (the B1S sample: Prelam BWR Ply 18 Frosty White carcass; BWP 16 front in Solid Hi Gloss on a suede balancer; its hinge, handle and leg), V2 boq.ts TODAY',
    layers: PL, row: ROW,
    refFace: { id: TODAY.front.face_series, name: series.get(TODAY.front.face_series)?.name ?? 'Solid Hi Gloss', rate: r2(refFace), cost: r2(refUnit.buy), costOwn: refUnit.own },
    cost: { rule: buying.rule, made: buying.made, ratios: buying.ratios, discount: buying.discountMedian, items: buying.items.length },
    finishes: Object.fromEntries([...series.values()].filter((s) => finishList.some((l) => l.includes(s.id))).map((s) => [s.id, s])), finishLists: finishList,
    structures, counts: { structures: structures.length, modules: all.length, bills },
  };
  return r;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const t = Date.now();
  const r = await buildPrices();
  fs.writeFileSync(path.join(DATA, 'prices.json'), JSON.stringify(r));
  const noFin = r.structures.flatMap((s) => s.modules).filter((m) => m.finishes == null).length;
  console.log(`prices: ${r.counts.structures} structures, ${r.counts.modules} live cabinets, ${r.counts.bills} bills; ${Object.keys(r.finishes).length} finish series in ${r.finishLists.length} lists (${noFin} cabinets with none listed); ${((Date.now() - t) / 1000).toFixed(1)} s`);
}
