// Project Atom, the scenario simulator's base (PD, 30 Nov 2026: "simulation software that's running on top of a certain
// type of data ... the simulation should be doable from first principles, so that I can actually change the rules, but the
// thresholds or the numbers for the rules ... should automatically change"). Built once per data refresh from the year's
// R2P quotes (.data/quotes, .data/year.json), the Nucleus module list and listed sizes, and the comparator; the solver
// (src/solver.mjs) reads only this. Writes .data/sim-base.json:
//   elements   every item of every list: list, key, name, homes, units and value by brand (vb), the make and range each
//              brand's category team lists it under, and what a rule may need
//              (a board's grade, thickness and job; a cabinet's family; whether a module is a part cut to the site)
//   looks      for laminates and prelam: each item's lookalikes with their closeness (the comparator, up to 15)
//   needs      what a home has to be built from: one per material item, one per cabinet at the size the home built
//              (with every cabinet of the same family whose Nucleus range covers that size), one per part
//   homeNeeds  each home's brand and its needs (homes: the count by brand)
//   codes      the SAP codes the year's quote lines carry that SAP's inventory view has: code, purchasing group, today's
//              stock and its value, open purchase orders, the last 90 days' consumption (.data/quotes/sap-stock.txt)
// Each material element also carries its stocking (stock: type MSL, JIT or DRP, where it comes from, its codes) and the
// codes it is bought as (sap: indices into codes). The type is SAP's purchasing group for the codes on its quote lines
// (MSL when any of them is MSL); where SAP has none of them, the category team's stock type (their artifact), then the
// catalogue's (Nucleus's SAP mapping); else unknown, never guessed. The stock is HomeLane's SAP: DesignCafe's lines carry
// codes SAP's inventory view mostly does not have, so each element also carries DesignCafe's own stocking (stockDC: MSL or
// JIT and its stock health, from DesignCafe's JIT and MSL tagging through src/designcafe.mjs; PD, 1 Dec 2026), which a
// DesignCafe solve uses. Each element also counts its homes by order size (ob: the category team's buckets, 0 to 4L up to
// 16L and over, on each home's order value after discount), and base.orders checks HomeLane's against the category team's
// SKU wise Monthly Bucket file (customers by dispatch month and bucket, by HomeLane's SAP code).
// No cost, price list or margin: values are Nucleus selling price on the quotes, before discount.
//   npm run simbase (after npm run year)
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import * as Q from './quotes.mjs';
import { keyIndex, catOf, CATS } from './r2p.mjs';
import { featuresOf, distance } from './tools.mjs';
import { listedSizes, readFacts, orderOf, ORDER_BANDS, bandOf } from './year.mjs';

const ROOT = path.resolve(import.meta.dirname, '..'), DATA = path.join(ROOT, '.data');
const read = (f, d = null) => { try { return JSON.parse(fs.readFileSync(path.join(DATA, f), 'utf8')); } catch { return d; } };
export const STOCK_TYPES = ['MSL', 'JIT', 'DRP'];
/** SAP stock by quote key and by code (scripts/stock-pull.sql, scripts/stock-save.mjs); empty when not pulled */
export function readStock() {
  const f = path.join(DATA, 'quotes/sap-stock.txt'), keys = new Map(), codes = new Map();
  if (!fs.existsSync(f)) return { keys, codes, meta: null };
  for (const l of fs.readFileSync(f, 'utf8').split('\n')) {
    const p = l.split('^');
    if (p[0] === 'k') keys.set(`${p[1]}|${p.slice(2, -1).join('^')}`, p.at(-1).split(',').filter(Boolean));
    else if (p[0] === 'c') codes.set(p[1], { grp: p[2] || null, qty: +p[3] || 0, val: +p[4] || 0, po: +p[5] || 0, c90: +p[6] || 0 });
  }
  return { keys, codes, meta: read('quotes/sap-stock.json') };
}
export const SIM_LISTS = [...CATS.filter((c) => !c.service).map((c) => c.id), 'cabinets', 'parts'];
export const LOOK_LISTS = ['laminates', 'prelam'];
export const LOOK_MAX = 15;
/** a board's grade as the category team names them (BWP ply takes BWP, BWP RT and Pro Max) */
export const GRADE = (g) => (/HDHMR|HDF/i.test(g) ? 'HDHMR' : /^BWP/i.test(g) ? 'BWP ply' : /^MDF/i.test(g) ? 'MDF' : /Commercial/i.test(g) ? 'Commercial ply' : /BWR/i.test(g) ? 'BWR ply' : g || 'Other');
/** a board's job by its thickness (PD, 30 Nov 2026: 16 mm core, 6 mm back, 23.5 or 25 mm tops and fillers) */
export const JOB = (t) => (t == null ? 'unknown' : t <= 9 ? 'back' : t <= 20 ? 'core' : t <= 32 ? 'top' : 'special');
const SHELF = /shel/i;
/** a cabinet's family: what a replacement must share (set, group, kind, fronts, drawers, special inner parts, corner, top) */
const family = (m) => [m.set, m.group, m.kind, [...(m.frontSet ?? [])].sort().join('+'), m.drawers ?? 0, [...new Set((m.innerSet ?? []).map((x) => String(x).replace(/^\d+ x /, '')).filter((x) => !SHELF.test(x)))].sort().join('+'), m.flags?.corner ? 'corner' : '', m.flags?.countertop ? 'top' : '', m.flags?.suspended ? 'suspended' : ''].join('|');

/** homes by order size, and HomeLane's against the category team's bucket file: the share of each element's customers in
 *  the largest bucket (16L and over) there against here, for elements both count 50 or more homes in */
function orderCheck(elements, elCodes, H, hb) {
  const homes = { HL: [0, 0, 0, 0, 0], DC: [0, 0, 0, 0, 0] }, none = { HL: 0, DC: 0 };
  H.forEach((h, i) => { if (hb[i] < 0) none[h.br]++; else homes[h.br][hb[i]]++; });
  const out = { bands: ORDER_BANDS.map((b) => b[2]), homes, none, team: null };
  const T = read('workbooks/hlorders.json'); if (!T) return out;
  const ix = (b) => ({ '0L-4L': 0, '4L-8L': 1, '8L-12L': 2, '12L-16L': 3, '16L+': 4 })[b] ?? -1;
  const byCode = new Map(); for (const r of T.rows) { const v = [0, 0, 0, 0, 0]; for (const m of Object.values(r.m)) for (const [b, n] of Object.entries(m)) if (ix(b) >= 0) v[ix(b)] += n; byCode.set(r.code, v); }
  const pairs = { team: [0, 0, 0, 0, 0], here: [0, 0, 0, 0, 0] }; for (const v of byCode.values()) v.forEach((n, i) => { pairs.team[i] += n; });
  const xs = [];
  elements.forEach((el, e) => {
    if (el.ob) el.ob.HL.forEach((n, i) => { pairs.here[i] += n; });
    const cs = [...(elCodes.get(e) ?? [])].filter((c) => /^RM1/.test(c) && byCode.has(c)); if (!cs.length || !el.ob) return;
    const t = [0, 0, 0, 0, 0]; for (const c of cs) byCode.get(c).forEach((n, i) => { t[i] += n; });
    const tn = t.reduce((a, n) => a + n, 0), hn = el.ob.HL.reduce((a, n) => a + n, 0);
    if (tn >= 50 && hn >= 50) xs.push([t[4] / tn, el.ob.HL[4] / hn]);
  });
  const mean = (a) => a.reduce((s, x) => s + x, 0) / (a.length || 1), mx = mean(xs.map((x) => x[0])), my = mean(xs.map((x) => x[1]));
  const cov = xs.reduce((a, [x, y]) => a + (x - mx) * (y - my), 0), sx = Math.sqrt(xs.reduce((a, [x]) => a + (x - mx) ** 2, 0)), sy = Math.sqrt(xs.reduce((a, [, y]) => a + (y - my) ** 2, 0));
  const r3 = (n) => Math.round(n * 1000) / 1000;
  out.team = { file: T.file, months: T.months, codes: byCode.size, matched: xs.length, corr: sx && sy ? r3(cov / (sx * sy)) : null, teamBig: r3(mx), hereBig: r3(my), within10: xs.filter(([x, y]) => Math.abs(x - y) <= 0.1).length, pairs };
  return out;
}

export function buildSimBase() {
  const H = Q.homes(), I = Q.instances(), E = Q.homeElements(), K = Q.keys(), Y = read('year.json');
  if (!Y) throw new Error('no year: npm run year first');
  const hidIx = new Map(H.map((h, i) => [h.hid, i]));
  const inputs = read('inputs.json'), atom = read('atom.json', { items: {} }), U = read('consumption.json');
  const idx = keyIndex(inputs, atom), rk = new Map((read('modules-use/r2p-keys.json', { keys: [] }).keys).map((k) => [`${k.br}|${k.mk}`, k]));
  const BI = new Map((inputs.categories.boards?.items ?? []).map((i) => [i.key, i]));
  const elements = [], elOf = new Map();
  const add = (list, key, base) => { const k = `${list}|${key}`; let e = elOf.get(k); if (e == null) { e = elements.length; elements.push({ list, key, homes: { HL: 0, DC: 0 }, units: { HL: 0, DC: 0 }, value: 0, vb: { HL: 0, DC: 0 }, ...base }); elOf.set(k, e); } return e; };
  // materials, named as the year names them
  const mat = new Map(Y.materials.map((x) => [x.key, x]));
  const itemOfKid = new Array(K.length + 1);
  for (const k of K) { const r = rk.get(`${k.br}|${k.mk}`) ?? { cls: k.cls, mk: k.mk }; const m = idx.get(k.mk) ?? null, cat = catOf(r, m); if (cat === 'services') continue; itemOfKid[k.kid] = { cat, id: m ? m.item : `${cat}|${k.mk}` }; }
  const homeNeeds = H.map(() => new Set()), seen = new Map();
  // each home's order size (the category team's buckets), and an element's homes counted by it
  const facts = readFacts(), hb = H.map((h) => bandOf(orderOf(h, facts.get(`${h.br}|${h.id}`) ?? []).order));
  const countBand = (el, hi, br) => { if (hb[hi] < 0) return; (el.ob ??= { HL: [0, 0, 0, 0, 0], DC: [0, 0, 0, 0, 0] })[br][hb[hi]]++; };
  for (let i = 0; i < E.n; i++) {
    const x = itemOfKid[E.kid[i]]; if (!x) continue;
    const y = mat.get(x.id), hi = hidIx.get(E.hid[i]), br = H[hi].br;
    const e = add(x.cat, x.id, { name: y?.name ?? x.id, sub: y?.sub ?? null, pic: y?.pic ?? null, hex: y?.hex ?? null, unit: y?.unit ?? null });
    const el = elements[e]; el.units[br] += E.qty[i]; el.value += E.sp[i]; el.vb[br] += E.sp[i];
    const sk = `${hi}|${e}`; if (!seen.has(sk)) { seen.set(sk, 1); el.homes[br]++; countBand(el, hi, br); }
    homeNeeds[hi].add(`m${e}`);
  }
  // stocking: SAP's purchasing group and stock by the codes on each element's quote lines, else the team's, else the catalogue's
  const ST = readStock(), team = read('artifact.json', { items: [] }).items, codeIx = new Map(), codes = [], elCodes = new Map();
  const inputItem = new Map(); for (const c of Object.values(inputs.categories ?? {})) for (const it of c.items ?? []) if (it?.key) inputItem.set(it.key, it);
  for (const k of K) { const x = itemOfKid[k.kid]; if (!x) continue; const e = elOf.get(`${x.cat}|${x.id}`); if (e == null) continue; for (const c of ST.keys.get(`${k.br}|${k.mk}`) ?? []) (elCodes.get(e) ?? elCodes.set(e, new Set()).get(e)).add(c); }
  elements.forEach((el, e) => {
    const cs = [...(elCodes.get(e) ?? [])], found = cs.filter((c) => ST.codes.has(c)), grps = new Set(found.map((c) => ST.codes.get(c).grp).filter(Boolean));
    const ci = found.map((c) => { if (!codeIx.has(c)) { const r = ST.codes.get(c); codeIx.set(c, codes.length); codes.push([c, r.grp, r.qty, r.val, r.po, r.c90]); } return codeIx.get(c); });
    let t = grps.has('MSL') ? 'MSL' : grps.has('JIT') ? 'JIT' : grps.size ? [...grps][0] : null, src = t ? 'sap' : null;
    const tm = /^team:[a-z]+:(\d+)$/.exec(el.key), hj = tm ? team[Number(tm[1])]?.hj : null;
    if (!t && STOCK_TYPES.includes(hj)) { t = hj; src = 'team'; }
    const pg = inputItem.get(el.key)?.sap?.pg;
    if (!t && STOCK_TYPES.includes(pg)) { t = pg; src = 'catalogue'; }
    // the make and range each brand's team lists it under (hardware makes for one make per function; DesignCafe's
    // Signature range), from the category team's own lists
    const tmk = inputItem.get(el.key)?.team; if (tmk) { for (const b of ['HL', 'DC']) { if (tmk[b]?.make) (el.make ??= {})[b] = String(tmk[b].make); if (tmk[b]?.sub) (el.range ??= {})[b] = String(tmk[b].sub); } }
    el.stock = { t, src, codes: cs.length, found: found.length, mixed: grps.size > 1, value: Math.round(found.reduce((a, c) => a + ST.codes.get(c).val, 0)) };
    if (ci.length) el.sap = ci;
  });
  // DesignCafe's own stocking: its JIT and MSL tag for the codes each of its keys was matched to (src/designcafe.mjs), MSL
  // when any key's is; its stock health the most common across them
  const DCB = read('designcafe.json'), dcTag = new Map();
  for (const k of K) { if (k.br !== 'DC') continue; const tg = DCB?.keys?.[k.mk]?.stock, x = itemOfKid[k.kid]; if (!tg || !x) continue; const e = elOf.get(`${x.cat}|${x.id}`); if (e == null) continue; const a = dcTag.get(e) ?? { MSL: 0, JIT: 0, health: new Map() }; a[tg.t]++; if (tg.health) a.health.set(tg.health, (a.health.get(tg.health) ?? 0) + 1); dcTag.set(e, a); }
  for (const [e, a] of dcTag) elements[e].stockDC = { t: a.MSL ? 'MSL' : 'JIT', keys: a.MSL + a.JIT, health: [...a.health].sort((p, q) => q[1] - p[1])[0]?.[0] ?? null };
  // HomeLane's order sizes against the category team's (SKU wise Monthly Bucket: customers by bucket, by SAP code)
  const orders = orderCheck(elements, elCodes, H, hb);
  // boards: grade, thickness and job
  for (const el of elements) if (el.list === 'boards') { const b = BI.get(el.key); el.grade = GRADE(b?.grade ?? ''); el.thickness = b?.thickness != null ? Number(b.thickness) : null; el.job = JOB(el.thickness); }
  // modules: cabinets at the size each home built, parts cut to the site
  const info = new Map(); for (const set of ['kitchen', 'wardrobes', 'other']) for (const m of read(`modules-${set}.json`, { modules: [] }).modules) info.set(m.id, { ...m, set });
  const ym = new Map(Y.modules.map((m) => [m.id, m]));
  const sizes = listedSizes(), cabNeed = new Map(), needs = [];
  for (let i = 0; i < I.n; i++) {
    const id = I.module[i], m = info.get(id), y = ym.get(id), part = m ? !m.carcass : !!y?.part, hi = hidIx.get(I.hid[i]), br = H[hi].br;
    const e = add(part ? 'parts' : 'cabinets', String(id), { name: y?.code ?? m?.code ?? String(id), sub: [y?.name, y?.cat, y?.sub].filter(Boolean).join(' · ') || null, module: id, unit: 'pieces', brand: m?.brand ?? null, family: m && !part ? family(m) : null, has3d: !!y?.has3d });
    const el = elements[e]; el.units[br]++; el.value += I.sp[i]; el.vb[br] += I.sp[i];
    const sk = `${hi}|${e}`; if (!seen.has(sk)) { seen.set(sk, 1); el.homes[br]++; countBand(el, hi, br); }
    if (part) { homeNeeds[hi].add(`m${e}`); continue; }
    const w = Math.round(I.w[i]), d = Math.round(I.d[i]), h = Math.round(I.h[i]), nk = `${e}|${w}|${d}|${h}`;
    let n = cabNeed.get(nk); if (n == null) { n = needs.length; needs.push({ own: e, w, d, h, pieces: { HL: 0, DC: 0 } }); cabNeed.set(nk, n); }
    needs[n].pieces[br]++; homeNeeds[hi].add(`c${n}`);
  }
  // a cabinet need's replacements: the same family, a Nucleus range covering the size
  const byFam = new Map(); elements.forEach((el, e) => { if (el.list === 'cabinets' && el.family) (byFam.get(el.family) ?? byFam.set(el.family, []).get(el.family)).push(e); });
  const fits = (mod, n) => { const L = sizes?.get(mod); return !!L && n.w >= L.wlo && n.w <= L.whi && n.d >= L.dlo && n.d <= L.dhi && n.h >= L.hlo && n.h <= L.hhi; };
  for (const n of needs) n.alt = (byFam.get(elements[n.own].family) ?? []).filter((e) => e !== n.own && fits(elements[e].module, n));
  // material needs: one per material element
  const matNeedOf = new Map();
  elements.forEach((el, e) => { if (el.list !== 'cabinets') { matNeedOf.set(e, needs.length); needs.push({ own: e, alt: [] }); } });
  // lookalikes for laminates and prelam, with their closeness
  const looks = {};
  for (const list of LOOK_LISTS) {
    const rows = (U?.rows?.[list] ?? []).filter((r) => elOf.has(`${list}|${r.key}`)), F = featuresOf(list, rows);
    for (let a = 0; a < rows.length; a++) { const ea = elOf.get(`${list}|${rows[a].key}`), l = []; for (let b = 0; b < rows.length; b++) { if (a === b) continue; const dd = distance(list, F[a], F[b]).d; if (dd <= LOOK_MAX) l.push([elOf.get(`${list}|${rows[b].key}`), Math.round(dd * 10) / 10]); } l.sort((p, q) => p[1] - q[1]); looks[ea] = l; }
  }
  const homeList = H.map((h, i) => [h.br, [...homeNeeds[i]].map((s) => (s[0] === 'm' ? matNeedOf.get(Number(s.slice(1))) : Number(s.slice(1))))]);
  const out = {
    made: new Date().toISOString(), rule: Y.rule, window: Y.quotes?.made ?? null, homes: { HL: H.filter((h) => h.br === 'HL').length, DC: H.filter((h) => h.br === 'DC').length },
    lists: SIM_LISTS.map((id) => ({ id, label: id === 'cabinets' ? 'Cabinets' : id === 'parts' ? 'Parts cut to the site' : CATS.find((c) => c.id === id)?.label ?? id, unit: id === 'cabinets' || id === 'parts' ? 'pieces' : CATS.find((c) => c.id === id)?.unit ?? null })),
    elements: elements.map((el) => ({ ...el, units: { HL: Math.round(el.units.HL * 100) / 100, DC: Math.round(el.units.DC * 100) / 100 }, value: Math.round(el.value), vb: { HL: Math.round(el.vb.HL), DC: Math.round(el.vb.DC) } })),
    needs: needs.map((n) => (n.w != null ? [n.own, n.alt, n.w, n.d, n.h, n.pieces.HL, n.pieces.DC] : [n.own])),
    looks, homeNeeds: homeList,
    codes, stock: ST.meta ? { made: ST.meta.made, source: ST.meta.source, codes: codes.length, value: Math.round(codes.reduce((a, c) => a + c[3], 0)) } : null,
    stockDC: DCB ? { made: DCB.made, source: DCB.source?.stock ?? null, elements: dcTag.size } : null,
    orders,
  };
  fs.writeFileSync(path.join(DATA, 'sim-base.json'), JSON.stringify(out));
  return out;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const t = Date.now(), b = buildSimBase();
  const per = Object.fromEntries(SIM_LISTS.map((l) => [l, b.elements.filter((e) => e.list === l).length]));
  console.log(JSON.stringify({ s: (Date.now() - t) / 1000, homes: b.homes, elements: b.elements.length, per, needs: b.needs.length, cabinetNeeds: b.needs.filter((n) => n.length > 1).length, withAlt: b.needs.filter((n) => n[1]?.length).length, looks: Object.keys(b.looks).length, stock: b.stock, typed: Object.fromEntries(SIM_LISTS.map((l) => [l, b.elements.filter((e) => e.list === l && e.stock?.t).length])), mb: (fs.statSync(path.join(DATA, 'sim-base.json')).size / 1e6).toFixed(1) }));
}
