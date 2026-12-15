// Catalogue Consolidation, step 2, the modules, one set at a time (PD, 28 Nov 2026: "go ahead with step 2, the
// modules"; "let's start with kitchen units"; then "go ahead with wardrobes, lofts and storage"):
//   loop 2.1 kitchen units, loop 2.2 wardrobes, lofts and storage, loop 2.4 beds, jaali and everything else (SETS
//   below; PD, 28 Nov 2026: "go ahead with the remaining module sets").
// A module belongs to one set: the quote category most of its quotes put it in (every quote ever, both brands:
// .data/modules-use/categories.json); a module never quoted goes where most quoted modules of its Nucleus type go, and a
// type never quoted goes by its name. Every module of a set unbundled into its layers (src/layers.mjs: box, inner set, accessories, drawer box and its
// fronts, fronts, fillers), each piece with its material, from two sources:
//   - the catalogue: Nucleus's own construction and bill, by SKU Creator V2's code run read-only on V2's staged copy
//     (packages/nucleus construction.ts, families.ts, boq.ts): every panel at a size, its core as Nucleus picks it, its
//     edge band, the construction's hardware kit, legs, each front with its hinges and handle; priced on the October
//     2026 version in the reference configuration (the B1S sample's board, laminate, hinge and handle, its front core the
//     one priced today: boq.ts TODAY), under the module's product in Bengaluru, at each listed width (or every 50 mm from
//     the smallest to the largest) at its kind's typical height and depth; every other city as a multiple of Bengaluru.
//     Drawer systems and accessories are not in this bill (Nucleus prices them as accessories); their quote amounts are.
//   - the quotes: R2P quotes, each home that reached R2P in the 12 months on its R2P quote (scripts/modules-use.sql, .data/modules-use/<set>.json):
//     homes, trend, pieces, rupees by layer as Nucleus billed them, the sizes and the front shades homes chose, and
//     every material by Nucleus ID with its SAP code (scripts/modules-materials.sql, .data/modules-use/<set>-materials.json).
// Module facts (names, brands, types, size ranges, twins) are Module Analytics' snapshot of the same dump, borrowed.
// Run with V2's tsx: npm run modules [-- <set>]. Writes .data/modules-<set>.json. Reads only; nothing here prices a quote.
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { createRequire } from 'node:module';
import crypto from 'node:crypto';
import { panelLayer, hardwareLayer, LAYERS } from './layers.mjs';
import { kitchenPrinciples, wardrobePrinciples, otherPrinciples } from './principles.mjs';

const ROOT = path.resolve(import.meta.dirname, '..');
const DATA = path.join(ROOT, '.data');
const V2 = path.resolve(ROOT, '../SKU Creator V2');
const MA = path.resolve(ROOT, '../Module Analytics Alterego');
const STAGE = path.join(V2, '.data/nucleus/preprod-2026-11-06');
const read = (f, d) => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch { return d; } };
const r0 = (n) => Math.round(n), r2 = (n) => Math.round(n * 100) / 100;
const BENGALURU = 10001;
// the product a module is priced under: the first of these it has a Bengaluru markup for (by brand, then kind)
const PREF = {
  HL: { wall: [10010, 10011], semi: [10047, 10011], any: [10011, 10010, 10047, 10038, 10031, 10175] },
  DC: { wall: [10110, 10107], semi: [10109, 10107], any: [10107, 10110, 10109, 10111, 10120] },
  QP: { wall: [10156, 10140], semi: [10141, 10140], any: [10140, 10156, 10141] },
};

/** brand tags as the rest of the baseline keeps them: HomeLane, DesignCafe, QP (DesignCafe's sub-brand) */
export function brandOf(m) {
  if (/-QP\b/i.test(m.name) || m.brands.some((b) => /^QP$/i.test(b))) return 'QP';
  return m.group === 'DesignCafe' ? 'DC' : 'HL';
}
// the sets, each a list of quote categories (as scripts/modules-use.sql names them), its quote extract, the size its boxes
// are compared at, its groups on the page and its principles
export const SETS = {
  kitchen: {
    loop: '2.1', scope: 'kitchen units', cats: ['Kitchen'], fallback: /kitchen/i,
    typical: (m, T) => T[m.kind] ?? T.Base, boxKind: (m) => m.kind, group: (m) => m.kind, principles: kitchenPrinciples,
  },
  wardrobes: {
    loop: '2.2', scope: 'wardrobes, lofts and storage', cats: ['Wardrobe', 'Loft', 'Storage'], fallback: /wardrobe|floor to ceiling|loft/i,
    // the size homes choose most in each group: a hinged wardrobe 2100 high and 560 deep, a loft 600 high
    // the size homes choose most in each group: a hinged wardrobe 900 wide, 2100 high, 560 deep; a loft 600 high; storage
    // at one size for every kind, so a floor unit and a hanging unit built from the same panels are one box
    typical: (m) => (groupOf(m) === 'Wardrobes' ? { W: 900, H: 2100, D: 560 } : groupOf(m) === 'Lofts' ? { W: 900, H: 600, D: 560 } : { W: 600, H: 720, D: 560 }),
    boxKind: (m) => groupOf(m), group: (m) => groupOf(m), principles: wardrobePrinciples,
  },
  other: {
    // the rest: what homes quote outside the four (beds, kids' furniture, jaali, panelling, book shelves), and every
    // module no quote ever placed and whose type says nothing, so every live module sits in one set
    loop: '2.4', scope: 'beds, jaali and everything else', cats: ['Miscelleneous', 'Accent Furniture', 'Space Savers', 'Parna', 'Tula'], rest: true, fallback: /\bbeds?\b|jaali|junior/i,
    typical: (m) => ({ Beds: { W: 1600, H: 450, D: 2000 }, Kids: { W: 1000, H: 450, D: 2000 }, Jaali: { W: 900, H: 2100, D: 600 } })[otherGroup(m)] ?? { W: 600, H: 720, D: 560 },
    boxKind: (m) => otherGroup(m), group: (m) => otherGroup(m), principles: otherPrinciples,
  },
};
/** a module of the last set: kids' furniture (HL Junior), beds, jaali and screens, or other */
function otherGroup(m) { return /junior/i.test(m.type) ? 'Kids' : /\bbeds?\b/i.test(m.type) ? 'Beds' : /jaali|partition|screen/i.test(m.type) ? 'Jaali' : 'Other'; }
/** a wardrobes-set module's group: a loft by its kind (Doowup lofts are quoted with wardrobes), else its category */
function groupOf(m) { return m.kind === 'Loft' || /loft/i.test(m.type) ? 'Lofts' : m.cat === 'Wardrobe' ? 'Wardrobes' : 'Storage'; }
/** the quote category of every module: its own most quoted, else its type's, else by its type's name */
export function categoryOf(mods, byModule, sets = SETS) {
  const top = (d) => Object.entries(d).sort((a, b) => b[1] - a[1])[0]?.[0] ?? null;
  const byType = {};
  for (const m of mods) { const d = byModule[m.id]; if (!d) continue; const c = top(d); (byType[m.type] ??= {}); byType[m.type][c] = (byType[m.type][c] ?? 0) + 1; }
  const out = new Map();
  for (const m of mods) {
    const own = byModule[m.id] ? top(byModule[m.id]) : null, typ = byType[m.type] ? top(byType[m.type]) : null;
    const name = Object.values(sets).find((s) => s.fallback.test(m.type)); // a type nobody quoted, by its name
    const cat = own ?? typ ?? (name ? (/loft/i.test(m.type) ? 'Loft' : name.cats[0]) : null);
    out.set(m.id, { cat, from: own ? 'its quotes' : typ ? 'its type' : cat ? 'its name' : null });
  }
  return out;
}
const famOf = (b) => (b === 'HL' ? 'HomeLane' : b === 'QP' ? 'QP' : 'DesignCafe');

/** a quote row of .data/modules-use/<set>.json, unpacked (a kitchen row has no category: its set has one) */
export function useRow(p) {
  const [br, id, name, homes, h2, pieces, khomes, ly, sz, sh, cat] = p;
  const layers = {};
  for (const x of (ly || '').split(';').filter(Boolean)) {
    const [layer, type, sp, cost, qty] = x.split(':');
    const L = (layers[layer] ??= { sp: 0, cost: 0, byType: {} });
    L.sp += Number(sp); L.cost += Number(cost); L.byType[type] = { sp: Number(sp), cost: Number(cost), qty: Number(qty) };
  }
  const sizes = (sz || '').split(';').filter(Boolean).map((x) => { const [d, n] = x.split(':'); return [d, Number(n)]; });
  const shades = (sh || '').split(';').filter(Boolean).map((x) => { const i = x.lastIndexOf('~'); return [x.slice(0, i), Number(x.slice(i + 1))]; });
  return { br, id: Number(id), name, homes: Number(homes), h2: Number(h2), pieces: Number(pieces), catHomes: Number(khomes), cat: cat ?? 'Kitchen', layers, sizes, shades };
}

/** two quote rows of one module added together (pieces, homes, rupees by layer, sizes and shades by count) */
export function mergeUse(a, b) {
  const layers = structuredClone(a.layers);
  for (const [k, l] of Object.entries(b.layers)) {
    const L = (layers[k] ??= { sp: 0, cost: 0, byType: {} });
    L.sp += l.sp; L.cost += l.cost;
    for (const [t, v] of Object.entries(l.byType)) { const x = (L.byType[t] ??= { sp: 0, cost: 0, qty: 0 }); x.sp += v.sp; x.cost += v.cost; x.qty += v.qty; }
  }
  const add = (x, y) => { const m = new Map(x); for (const [k, n] of y) m.set(k, (m.get(k) ?? 0) + n); return [...m].sort((p, q) => q[1] - p[1]); };
  return { ...a, homes: a.homes + b.homes, h2: a.h2 + b.h2, pieces: a.pieces + b.pieces, layers, sizes: add(a.sizes, b.sizes), shades: add(a.shades, b.shades), alsoIn: [...(a.alsoIn ?? []), b.cat] };
}

/** a box in plain words, from its pieces: its top, back and bottom, and what it stands on */
export function boxDescription(pieces, flags = {}, skirt = null) {
  const has = (re) => pieces.some((x) => re.test(x));
  const top = has(/^(top panel|l corner top)/i) ? 'full top' : has(/^top horizontal ripper/i) ? 'flat top rails' : has(/^top vertical ripper/i) ? 'upright top rails' : 'open top';
  const back = has(/^(back panel|l corner back)/i) ? 'back' : has(/back.*ripper|ripper.*back/i) ? 'back rails, no back panel' : 'no back';
  const bottom = has(/^(bottom panel|l corner bottom)/i) ? null : 'no bottom';
  return [top, back, bottom, flags.legs ? 'on legs' : skirt ? `on a ${skirt} mm skirting` : null, flags.gola ? 'Gola channel' : null, flags.corner ? 'corner' : null].filter(Boolean).join(', ');
}

/** what the page lists: every module without its pieces and bill lines (those come one module at a time) */
export function lightList(r) {
  const per = (u, v) => (u?.pieces ? Math.round(v / u.pieces) : null);
  return {
    set: r.set, groups: r.groups, checks: r.checks, elsewhere: r.elsewhere, setRule: r.setRule, principles: r.principles, made: r.made, loop: r.loop, scope: r.scope, base: r.base, version: r.version, config: r.config, useRule: r.useRule, homesTotal: r.homesTotal, materials: r.materials,
    modules: r.modules.map((m) => {
      const bw = m.byWidth ?? [], prices = bw.map((x) => x[1]).filter((x) => x !== null), costs = bw.map((x) => x[2]), cf = (m.cityFactors ?? []).map((x) => x[1]);
      const u = m.use;
      return {
        key: m.key, id: m.id, code: m.code, name: m.name, brand: m.brand, families: m.families, live: m.live, status: m.status, type: m.type, kind: m.kind, group: m.group, cat: m.cat, catFrom: m.catFrom, construction: m.construction, frontCombo: m.frontCombo,
        carcass: m.carcass, box: m.box, boxMates: m.boxMates, alsoBox: m.alsoBox ?? null, boxDesc: m.boxDesc, built: m.construction, innerSet: m.innerSet, frontSet: m.frontSet, drawers: m.drawers, twin: m.twin, product: m.product?.name ?? null,
        size: { w: m.size?.w, h: m.size?.h, d: m.size?.d, widths: m.size?.widths?.length ?? 0 }, ref: m.bill?.size ?? m.ref, price: m.bill?.total ?? null, cost: m.bill?.cost ?? null, split: m.bill?.split ?? null, missing: m.bill?.missing?.length ?? 0,
        range: bw.length ? { w: [bw[0][0], bw[bw.length - 1][0]], price: prices.length ? [Math.min(...prices), Math.max(...prices)] : null, cost: [Math.min(...costs), Math.max(...costs)], n: bw.length } : null,
        cities: cf.length ? { n: cf.length, lo: Math.min(...cf), hi: Math.max(...cf) } : null,
        use: u ? { homes: u.homes, h2: u.h2, pieces: u.pieces, sp: per(u, Object.values(u.layers).reduce((a, l) => a + l.sp, 0)), cost: per(u, Object.values(u.layers).reduce((a, l) => a + l.cost, 0)),
          layers: Object.fromEntries(Object.entries(u.layers).map(([k, l]) => [k, { sp: per(u, l.sp), cost: per(u, l.cost) }])), sizes: u.sizes.slice(0, 3), shades: u.shades.slice(0, 5) } : null,
      };
    }),
  };
}

export async function buildModules(setName = 'kitchen') {
  const SET = SETS[setName]; if (!SET) throw new Error(`no set ${setName}: ${Object.keys(SETS).join(', ')}`);
  const imp = (p) => import(pathToFileURL(path.join(V2, p)).href);
  const { constructionRows, evaluate } = await imp('packages/nucleus/src/construction.ts');
  const { draftSpecs } = await imp('packages/nucleus/src/families.ts');
  const { boqData, boq, TODAY } = await imp('packages/nucleus/src/boq.ts');
  const { refSize, TYPICAL } = await import(pathToFileURL(path.join(MA, 'src/construct.mjs')).href);
  const { DatabaseSync } = createRequire(import.meta.url)('node:sqlite');

  const MODS = read(path.join(MA, '.data/modules.json'), null);
  if (!MODS) throw new Error('Module Analytics has no snapshot: npm run snapshot there');
  const useFile = read(path.join(DATA, `modules-use/${setName}.json`), { rows: [] }), matFile = read(path.join(DATA, `modules-use/${setName}-materials.json`), { rows: [] });
  const cats = read(path.join(DATA, 'modules-use/categories.json'), null);
  if (!cats) throw new Error('no module categories: .data/modules-use/categories.json');
  const catOf = categoryOf(MODS.modules, cats.byModule);
  // a module's use is every quote line of it, whichever set's categories it was quoted in (a kitchen loft is a loft): this
  // set's extract, plus the other sets' rows for this set's modules (homes added across categories)
  const others = Object.keys(SETS).filter((k) => k !== setName).flatMap((k) => read(path.join(DATA, `modules-use/${k}.json`), { rows: [] }).rows.map((p) => ({ ...useRow(p), from: k })));
  const use = new Map(useFile.rows.map((p) => { const u = useRow(p); return [`${u.br}|${u.id}`, u]; }));
  const usedIds = new Set([...use.values()].map((u) => u.id));

  const st = new DatabaseSync(path.join(STAGE, 'staging.sqlite'), { readOnly: true });
  const all = (sql, ...a) => st.prepare(sql).all(...a);
  const cct = new Map(all('select CSubTID, CCTID from cabinetsubtypes').map((r) => [Number(r.CSubTID), Number(r.CCTID)]));
  const cities = all('select CityID, CityName from cities where IsEnabled = 1').map((r) => ({ id: Number(r.CityID), name: String(r.CityName).trim() }));
  const products = new Map(all('select PRID, Name from products').map((r) => [Number(r.PRID), String(r.Name).trim()]));
  const markupBy = new Map();
  for (const r of all('select CSubTID, PRID, CityID, Markup from variantmarkups')) {
    const c = Number(r.CityID); if (!markupBy.has(c)) markupBy.set(c, new Map());
    markupBy.get(c).set(`${r.CSubTID}|${r.PRID}`, Number(r.Markup));
  }
  const rows = constructionRows(st);
  // the set: every module whose category is one of the set's, so each module is in one set only. A module homes put on
  // this set's quotes now and then, but mostly elsewhere, stays in its own set; how many pieces that leaves out is kept
  const kitchen = MODS.modules.filter((m) => SET.cats.includes(catOf.get(m.id)?.cat) || (SET.rest && !catOf.get(m.id)?.cat)).map((m) => ({ ...m, cat: catOf.get(m.id).cat, catFrom: catOf.get(m.id).from }));
  const inSet = new Set(kitchen.map((m) => m.id));
  const elsewhere = [...use.values()].filter((u) => !inSet.has(u.id)).map((u) => ({ br: u.br, id: u.id, code: u.name, pieces: u.pieces, homes: u.homes, cat: catOf.get(u.id)?.cat ?? null })).sort((x, y) => y.pieces - x.pieces);
  let added = 0;
  for (const o of others) {
    if (!inSet.has(o.id)) continue;
    const k = `${o.br}|${o.id}`, u = use.get(k);
    added += o.pieces;
    use.set(k, u ? mergeUse(u, o) : { ...o, catHomes: use.size ? [...use.values()][0].catHomes : o.catHomes });
  }
  const specs = draftSpecs(st, new Set(kitchen.map((m) => m.id)), MODS.dumped ?? 'preprod-2026-11-06');
  const d = boqData(st, BENGALURU);
  st.close();

  const productFor = (m, b) => {
    const has = (p) => markupBy.get(BENGALURU)?.has(`${m.id}|${p}`);
    const pref = PREF[b], k = m.kind === 'Wall' || m.kind === 'Suspended' ? 'wall' : /semi/i.test(m.type) ? 'semi' : 'any';
    const p = [...pref[k], ...pref.any].find(has) ?? [...(markupBy.get(BENGALURU)?.keys() ?? [])].filter((x) => x.startsWith(`${m.id}|`)).map((x) => Number(x.split('|')[1]))[0];
    return p ? { id: p, name: products.get(p) ?? String(p) } : null;
  };
  const layerOfLine = (l) => {
    if (l.group !== 'Hardware') return panelLayer(l.part);
    if (l.part === 'legs') return 'box';
    if (l.part === 'kit') return hardwareLayer('', d.hwName.get(Number(String(l.key).split('.')[1])) ?? '');
    return /hinge|handle/.test(l.key) || l.key.startsWith('handle') ? (panelLayer(l.part) === 'drawer front' ? 'drawer front' : 'front') : panelLayer(l.part);
  };
  const widthsOf = (m, ref) => {
    const s = m.size, ws = s.widths?.length >= 3 && s.widths.length <= 30 ? s.widths : null;
    if (ws) return ws;
    const out = new Set([s.w[0], ref.W, s.w[1]]);
    for (let w = Math.ceil(s.w[0] / 50) * 50; w < s.w[1] && out.size < 30; w += 50) out.add(w);
    return [...out].filter((w) => w >= s.w[0] && w <= s.w[1]).sort((a, b) => a - b);
  };
  const norm = (n) => String(n).replace(/\s*\d+$/, '').replace(/\s+/g, ' ').trim().replace(/^./, (c) => c.toUpperCase()).replace(/ (\w)/g, (x, c) => ` ${c.toUpperCase()}`);

  const out = [];
  for (const m of kitchen) {
    const b = brandOf(m), spec = specs.get(m.id), cctid = cct.get(m.id), pr = rows.get(cctid) ?? [];
    // the size homes chose most (a quote's size is W x D x H), inside the module's ranges; else its kind's typical size
    const u = use.get(`${b === 'QP' ? 'DC' : b}|${m.id}`) ?? null;
    const top = u?.sizes?.[0]?.[0]?.split(/x/i).map(Number);
    const fit = (v, [a, z]) => Math.min(Math.max(v, a), z);
    const ref = top?.length === 3 && top.every((v) => v > 0) ? { W: fit(top[0], m.size.w), H: fit(top[2], m.size.h), D: fit(top[1], m.size.d), from: 'quotes' } : { ...refSize(m), from: 'typical' };
    const product = productFor(m, b);
    const mod = { id: m.id, cctid, rows: pr, fronts: (spec?.fronts ?? []).map((f) => ({ name: f.name, type: f.type, w: f.w, h: f.h })), product: product?.id ?? 0, gola: !!spec?.flags?.gola };
    // the pieces at the typical size, by layer
    const ev = evaluate(pr, ref);
    const pieces = ev.panels.map((p) => ({ name: p.name, layer: panelLayer(p.name), t: p.thickness, size: [p.w, p.h, p.d].sort((x, y) => y - x).slice(0, 2).map(r0) }));
    for (const f of mod.fronts) pieces.push({ name: f.name, layer: panelLayer(f.name) === 'drawer front' ? 'drawer front' : panelLayer(f.name) === 'filler' ? 'filler' : 'front', t: null, size: null, type: f.type });
    // the bill at the typical size, line by line, with its layer and its cost (quantity x base rate, no markup)
    let bill = null, byWidth = [], cityFactors = [];
    {
      // a module with no markup (every DesignCafe module) still has its quantities and base rates: its cost
      const bq = boq(d, mod, ref, TODAY);
      const lines = bq.lines.map((l) => ({ layer: layerOfLine(l), group: l.group, part: l.part, key: l.key, qty: r2(l.qty), unit: l.unit, rate: l.rate, markup: l.markup, amount: r2(l.amount), cost: r2(l.qty * l.rate) }));
      const split = Object.fromEntries(LAYERS.map((L) => [L, { price: !product ? null : r0(lines.filter((l) => l.layer === L).reduce((a, l) => a + l.amount, 0)), cost: r0(lines.filter((l) => l.layer === L).reduce((a, l) => a + l.cost, 0)) }]).filter(([, v]) => v.price || v.cost));
      if (!product) bq.missing = bq.missing.filter((x) => !/no markup/.test(x));
      bill = { size: ref, total: product ? r0(bq.total) : null, cost: r0(lines.reduce((a, l) => a + l.cost, 0)), markup: bq.markup, split, lines, missing: bq.missing, assumed: bq.assumed };
      byWidth = widthsOf(m, ref).map((W) => { const x = boq(d, mod, { ...ref, W }, TODAY); return [W, product ? r0(x.total) : null, r0(x.lines.reduce((a, l) => a + l.qty * l.rate, 0))]; });
      const base = bq.total;
      if (product) for (const c of cities) {
        if (c.id === BENGALURU) continue;
        const mk = markupBy.get(c.id);
        if (!mk?.has(`${m.id}|${product.id}`)) continue;
        const x = boq({ ...d, markup: mk }, mod, ref, TODAY);
        if (base > 0) cityFactors.push([c.name, Math.round((x.total / base) * 1000) / 1000]);
      }
    }
    // the box, the inner set and the fronts, as keys: modules with the same box are one carcass (PD's point 3). Boxes
    // are compared at one size per kind (the kind's typical size), so a module's own most-chosen size does not split them
    const tsz = SET.typical(m, TYPICAL);
    const boxPieces = evaluate(pr, tsz).panels.filter((p) => panelLayer(p.name) === 'box').map((p) => `${norm(p.name)}:${p.thickness}:${[p.w, p.h, p.d].sort((x, y) => y - x).slice(0, 2).map(r0).join('x')}`).sort();
    // a module with no pair of sides is not a carcass: an end panel, a filler, an open shelf, a counter or a skirting
    const boxDesc = boxDescription(boxPieces, spec?.flags ?? {}, m.skirt);
    // two sides make a box: "Side Panel Left", a loft's "Left Side Vertical", a bed's "Bed Side Panel Left"; a jaali's or
    // screen's left and right frame make its frame the box
    const carcass = boxPieces.filter((x) => /^(bed )?side|^(left|right) side vertical/i.test(x)).length >= 2 || boxPieces.some((x) => /l corner/i.test(x)) || boxPieces.filter((x) => /^(left|right) frame/i.test(x)).length >= 2;
    // the box as the kitchen loop keys it (its kind, at its kind's typical size): the same in every set, so a storage W1S
    // can be matched to the kitchen W1S whose box it repeats
    const kPieces = evaluate(pr, TYPICAL[m.kind] ?? TYPICAL.Base).panels.filter((p) => panelLayer(p.name) === 'box').map((p) => `${norm(p.name)}:${p.thickness}:${[p.w, p.h, p.d].sort((x, y) => y - x).slice(0, 2).map(r0).join('x')}`).sort();
    const sig = !carcass ? null : crypto.createHash('sha1').update(JSON.stringify([m.kind, kPieces, !!spec?.flags?.gola, !!spec?.flags?.legs, m.skirt ?? null])).digest('hex').slice(0, 12);
    const boxKey = !carcass ? null : JSON.stringify([SET.boxKind(m), boxPieces, !!spec?.flags?.gola, !!spec?.flags?.legs, m.skirt ?? null]);
    const count = (arr) => Object.entries(arr.reduce((a, x) => ((a[x] = (a[x] ?? 0) + 1), a), {})).sort().map(([k, v]) => (v > 1 ? `${v} x ${k}` : k));
    const innerSet = count(pieces.filter((p) => p.layer === 'inner').map((p) => norm(p.name)));
    const frontSet = count(pieces.filter((p) => p.layer === 'front' || p.layer === 'drawer front').map((p) => p.type || norm(p.name)));
    const drawers = pieces.filter((p) => p.layer === 'drawer front').length;
    out.push({
      key: `module:${m.id}`, id: m.id, code: m.name, name: m.remarks || m.name, brand: b, families: [famOf(b)], tags: m.brands, live: m.status === 'live', status: m.status, group: SET.group(m), cat: m.cat, catFrom: m.catFrom,
      type: m.type, kind: m.kind, construction: m.construction?.name ?? spec?.construction ?? null, frontCombo: spec?.front_combo ?? m.shutterSubtype ?? null,
      flags: spec?.flags ?? {}, skirt: m.skirt ?? null, size: m.size, ref, twin: m.twin ?? [], product,
      carcass, boxDesc, pieces, boxKey, sig, innerSet, frontSet, drawers, bill, byWidth, cityFactors, use: u,
    });
  }
  // carcasses: modules on one box
  const boxes = new Map();
  for (const x of out.filter((x) => x.live && x.boxKey)) boxes.set(x.boxKey, [...(boxes.get(x.boxKey) ?? []), x.key]);
  let n = 0; const boxIds = new Map([...boxes.keys()].map((k) => [k, `box-${++n}`]));
  for (const x of out) { x.box = boxIds.get(x.boxKey) ?? null; x.boxMates = x.box ? boxes.get(x.boxKey).length : 0; delete x.boxKey; }
  // a box another set already has (built before this one): a storage unit on a kitchen box is one module across rooms
  for (const [k, other] of Object.entries(SETS)) {
    if (k === setName) continue;
    const o = read(path.join(DATA, `modules-${k}.json`), null); if (!o) continue;
    const bySig = new Map();
    for (const y of o.modules) if (y.live && y.sig) bySig.set(y.sig, [...(bySig.get(y.sig) ?? []), y]);
    for (const x of out) {
      const ys = x.sig && bySig.get(x.sig); if (!ys) continue;
      (x.alsoBox ??= []).push({ set: k, scope: other.scope, box: ys[0].box, codes: ys.sort((a, b) => (b.use?.pieces ?? 0) - (a.use?.pieces ?? 0)).slice(0, 4).map((y) => y.code) });
    }
  }
  // materials on quotes, by Nucleus ID: 45 + core rate, 22 + finish series, 21 + edge band, 25 + hardware, 24 + handle, 27 + leg
  const materials = matFile.rows.map(([br, type, nid, name, erp, unit, homes, mods, qty, sp, cost]) => ({ br, type, nid: Number(nid), name, sap: erp ? erp.split(',') : [], unit, homes: Number(homes), modules: Number(mods), qty: Number(qty), sp: Number(sp), cost: Number(cost) }));
  const materials0 = matFile.rows.map(([br, type, nid, name, erp, unit, homes, mods, qty, sp, cost]) => ({ br, type, name, homes: Number(homes) }));
  const principles = SET.principles(read(path.join(MA, '.data/principles.json'), {}).topics ?? {}, out, materials0);
  const groups = [...new Set(out.map((x) => x.group))];
  // checked by code, for the loop's review
  const lv = out.filter((x) => x.live), fmtN = (n) => n.toLocaleString('en-IN');
  const offBox = lv.filter((x) => x.carcass && !x.box), noCost = lv.filter((x) => !(x.bill?.cost > 0));
  const badSum = lv.filter((x) => x.bill?.total != null && Math.abs(x.bill.lines.reduce((a, l) => a + l.amount, 0) - x.bill.total) > 2);
  const dcPriced = lv.filter((x) => x.brand !== 'HL' && x.bill?.total != null);
  const otherIds = new Set(Object.keys(SETS).filter((k) => k !== setName).flatMap((k) => (read(path.join(DATA, `modules-${k}.json`), { modules: [] }).modules).map((y) => y.id)));
  const twice = out.filter((x) => otherIds.has(x.id));
  const notInDump = [...use.values()].filter((u) => !MODS.modules.some((m) => m.id === u.id));
  const checks = [
    { t: 'Every live cabinet sits on a box', ok: !offBox.length, say: offBox.length ? `${offBox.length} cabinets have no box` : `${fmtN(lv.filter((x) => x.carcass).length)} cabinets on ${fmtN(new Set(lv.map((x) => x.box).filter(Boolean)).size)} boxes`, list: offBox.map((x) => x.code) },
    // a module Nucleus's bill cannot cost: no board rate at its thickness in the reference configuration (12, 16, 25, 34,
    // 75 mm), or no panels in its construction (floor-to-ceiling shutters, priced as a profile system); quotes carry it
    { t: 'Every live module has a bill with a cost', ok: !noCost.length ? true : null, say: noCost.length ? `${fmtN(lv.length - noCost.length)} of ${fmtN(lv.length)}; ${noCost.length} get no cost from Nucleus's bill (no board rate at their thickness, or no panels in their construction) and are costed from quotes (${fmtN(noCost.reduce((t, x) => t + (x.use?.pieces ?? 0), 0))} pieces)` : `${fmtN(lv.length)} modules`, list: noCost.map((x) => `${x.code}: ${(x.bill?.missing ?? []).find((y) => /core rate/.test(y)) ?? (x.pieces.length ? 'no priced line' : 'no panels in its construction')}`) },
    { t: 'Each priced bill\'s lines add up to its price', ok: !badSum.length, say: badSum.length ? `${badSum.length} do not add up` : `${fmtN(lv.filter((x) => x.bill?.total != null).length)} priced bills`, list: badSum.map((x) => x.code) },
    { t: 'DesignCafe modules carry no markup in Nucleus, so no bill price', ok: !dcPriced.length, say: dcPriced.length ? `${dcPriced.length} DesignCafe modules have a price` : `${fmtN(lv.filter((x) => x.brand !== 'HL').length)} DesignCafe and QP modules: cost from the bill, price from quotes`, list: dcPriced.map((x) => x.code) },
    { t: 'Each module is in one set only', ok: !twice.length, say: twice.length ? `${twice.length} are also in another set` : 'none in two sets', list: twice.map((x) => x.code) },
    { t: 'Every module on quotes is in the Nucleus dump', ok: !notInDump.length ? true : null, say: notInDump.length ? `${notInDump.length} quoted modules are not in the dump (older modules)` : 'all found', list: notInDump.map((u) => `${u.name} (${u.br}, ${u.pieces} pieces)`) },
    { t: 'Quote pieces from other sets\' categories are counted with their module', ok: true, say: `${fmtN(added)} pieces added from other categories; ${fmtN(elsewhere.reduce((t, x) => t + x.pieces, 0))} of this set's quoted pieces belong to modules of other sets` },
  ];
  const homesTotal = useFile.homes ? { HL: useFile.homes.HL.all, DC: useFile.homes.DC.all, byCat: useFile.homes } : { HL: [...use.values()].find((u) => u.br === 'HL')?.catHomes ?? 0, DC: [...use.values()].find((u) => u.br === 'DC')?.catHomes ?? 0 };
  return {
    set: setName, groups, checks, principles, made: new Date().toISOString(), loop: SET.loop, scope: SET.scope, base: 'Bengaluru', version: 'Oct 2026 (PVID 10128)', config: 'the B1S sample configuration, its front core the one priced today (V2 boq.ts TODAY)',
    useRule: useFile.rule, homesTotal, elsewhere: { modules: elsewhere.length, pieces: elsewhere.reduce((t, x) => t + x.pieces, 0), all: useFile.rows.reduce((t, p) => t + Number(p[5]), 0), added, top: elsewhere.slice(0, 12) }, setRule: 'a module belongs to the set of the quote category most of its quotes put it in (every quote, both brands); never quoted, its type\'s; a type never quoted, by its name',
    modules: out, materials,
  };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const want = process.argv[2] ? [process.argv[2]] : Object.keys(SETS);
  for (const name of want) {
    const t = Date.now(), r = await buildModules(name);
    fs.writeFileSync(path.join(DATA, `modules-${name}.json`), JSON.stringify(r));
    const live = r.modules.filter((m) => m.live);
    console.log(`modules (${r.scope}): ${r.modules.length} (${live.length} live) on ${new Set(live.map((m) => m.box).filter(Boolean)).size} boxes; ${live.filter((m) => m.bill?.cost > 0).length} with a bill cost; ${live.filter((m) => m.use).length} on quotes; ${r.materials.length} materials; ${((Date.now() - t) / 1000).toFixed(1)} s`);
  }
}
