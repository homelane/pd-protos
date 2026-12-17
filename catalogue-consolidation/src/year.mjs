// Project Atom: last year's R2P, from the stored quotes (PD, 30 Nov 2026: "the overarching: the number of homes that were
// R2P, HomeLane, DesignCafe ... city-wise ... order value ... the universe of the modules used: for kitchen, living, and
// bedrooms ... a distribution between how much of it was standard sizes and how much of it was nonstandard sizes ...
// input materials: what type of boards ... finishes, edge band ... the full picture of the entire utilisation funnel ...
// a tighter correlation between modules, systems, and projects ... if in a kitchen I know that this kind of laminate was
// more used").
// Reads .data/quotes (src/quotes.mjs: every home, every module in it, each home's elements; homes-facts.txt: city, BHK,
// order value), the Nucleus module list and its listed sizes (V2's staged dump: cabinetsubtypesizes only, read-only),
// and the element names Utilisation uses (.data/consumption.json, src/r2p.mjs keyIndex). Writes .data/year.json.
//   npm run year
// A module is standard when its width, depth and height on the quote are one of the sizes Nucleus lists for it; a module
// Nucleus lists no size for is counted apart. Spaces are the quote's own room type. Values are Nucleus selling price on the
// quote, before the quote's discount, unless said otherwise; the order value is the brand's own record after discount.
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { pathToFileURL } from 'node:url';
import * as Q from './quotes.mjs';
import { keyIndex, catOf, CATS } from './r2p.mjs';
import { unitOf } from './consumption.mjs';

const ROOT = path.resolve(import.meta.dirname, '..'), DATA = path.join(ROOT, '.data');
const read = (f, d = null) => { try { return JSON.parse(fs.readFileSync(path.join(DATA, f), 'utf8')); } catch { return d; } };
export const STAGE = process.env.ATOM_NUCLEUS ?? path.resolve(ROOT, '../SKU Creator V2/.data/nucleus/preprod-2026-11-06/staging.sqlite');
export const MA_PARTS = path.resolve(ROOT, '../Module Analytics Alterego/.data/deconstruct');
export const SPACES = [['Kitchen', 'Kitchen'], ['Livingroom', 'Living'], ['Bedroom', 'Bedroom'], ['Bathroom', 'Bathroom']];
const SPACE = Object.fromEntries(SPACES);
/** the quote's category without its brand marks: D-, -DC, -QP; Storio is a wardrobe */
export const catNorm = (c) => { const x = String(c ?? '').replace(/^D-/, '').replace(/-(DC|QP)$/, '').trim(); return x === 'Storio' ? 'Wardrobe' : x || 'Other'; };
export const subNorm = (s) => String(s ?? '').replace(/-(DC|QP)$/, '').replace(/\s*\[Do not use\]\s*/i, '').trim() || 'Other';
const cityNorm = (c) => { const x = String(c ?? '').trim(); if (!x) return 'Not recorded'; const t = x.toLowerCase(); return t === 'delhi' || t === 'new delhi' ? 'Delhi' : t === 'bangalore' ? 'Bengaluru' : x.replace(/\b\w/g, (m) => m.toUpperCase()); };
const bhkNorm = (b) => { const x = String(b ?? '').trim(); return /^\d(\.5)? BHK$/.test(x) || x === 'Villa' || x === '> 5 BHK' ? x : 'Not recorded'; };
const BUCKETS = [0, 2e5, 4e5, 6e5, 8e5, 10e5, 15e5, 20e5, 30e5, 50e5, Infinity];
const bucketOf = (v) => BUCKETS.findIndex((b, i) => v >= b && v < BUCKETS[i + 1]);
const bucketLabel = (i) => { const l = (v) => `₹${v / 1e5}L`; return BUCKETS[i + 1] === Infinity ? `${l(BUCKETS[i])} and over` : `${l(BUCKETS[i])} to ${l(BUCKETS[i + 1])}`; };
const pct = (xs, p) => xs[Math.min(xs.length - 1, Math.max(0, Math.floor(p * (xs.length - 1))))];
function stats(xs) {
  const s = xs.filter((x) => Number.isFinite(x)).sort((a, b) => a - b); if (!s.length) return null;
  return { n: s.length, min: s[0], p10: pct(s, 0.1), p25: pct(s, 0.25), median: pct(s, 0.5), mean: s.reduce((a, x) => a + x, 0) / s.length, p75: pct(s, 0.75), p90: pct(s, 0.9), max: s[s.length - 1], sum: s.reduce((a, x) => a + x, 0) };
}
const r0 = (x) => Math.round(x), r2 = (x) => Math.round(x * 100) / 100;

/** the sizes Nucleus lists for each module (width x depth x height, as the quote writes them); null without the dump */
export function listedSizes(file = STAGE) {
  if (!fs.existsSync(file)) return null;
  const { DatabaseSync } = createRequire(import.meta.url)('node:sqlite');
  const db = new DatabaseSync(file, { readOnly: true }), out = new Map();
  for (const r of db.prepare('select CSubTID, Width, Height, Depth from cabinetsubtypesizes').iterate()) {
    const k = Number(r.CSubTID); let s = out.get(k); if (!s) out.set(k, (s = { all: new Set(), w: new Set(), d: new Set(), h: new Set() }));
    const w = Math.round(r.Width), d = Math.round(r.Depth), h = Math.round(r.Height);
    s.all.add(`${w}x${d}x${h}`); s.w.add(w); s.d.add(d); s.h.add(h);
  }
  for (const s of out.values()) for (const k of ['w', 'd', 'h']) { const xs = [...s[k]]; s[`${k}lo`] = Math.min(...xs); s[`${k}hi`] = Math.max(...xs); }
  db.close(); return out;
}

/** each home's facts (homes-facts.txt): brand|customer -> its fields */
export function readFacts() {
  const f = path.join(DATA, 'quotes/homes-facts.txt');
  return new Map(fs.existsSync(f) ? fs.readFileSync(f, 'utf8').split('\n').map((l) => { const x = l.split('^'); return [`${x[0]}|${x[1]}`, x]; }) : []);
}
/** a home's order value: the brand's own record after discount (HomeLane's woodwork and accessories, DesignCafe's modular
 *  amount); a record under a tenth of the home's own quote before discount is not the full order (no discount goes that
 *  deep): odd, and no order */
export function orderOf(h, f = []) {
  const v = h.br === 'HL' ? f[13] : f[17], order = v === '' || v == null ? null : Number(v), odd = order > 0 && order < 0.1 * h.sp;
  return { order: order > 0 && !odd ? order : null, odd };
}
/** the order sizes the category team buckets homes by (their SKU wise Monthly Bucket file), in rupees */
export const ORDER_BANDS = [[0, 4e5, '0 to 4L'], [4e5, 8e5, '4 to 8L'], [8e5, 12e5, '8 to 12L'], [12e5, 16e5, '12 to 16L'], [16e5, Infinity, '16L and over']];
export const bandOf = (order) => (order == null ? -1 : ORDER_BANDS.findIndex(([a, b]) => order >= a && order < b));

export function buildYear() {
  if (!Q.hasQuotes()) throw new Error('no stored quotes: scripts/quotes-store.sql, then scripts/quotes-save.mjs');
  const meta = Q.quotesMeta(), H = Q.homes(), I = Q.instances(), E = Q.homeElements(), K = Q.keys(), MODS = Q.modules();
  const facts = readFacts();
  const num = (x) => (x === '' || x == null ? null : Number(x));
  // each home: brand, city, BHK, order value (the brand's own record, after discount), the quote at selling price
  const home = new Map();
  for (const h of H) {
    const f = facts.get(`${h.br}|${h.id}`) ?? [];
    // an order record under a tenth of the home's own quote before discount is not the full order: kept apart (orderOf)
    const { order, odd } = orderOf(h, f);
    home.set(h.hid, { hid: h.hid, br: h.br, id: h.id, city: cityNorm(f[5]), bhk: bhkNorm(f[7]), order, odd, project: num(f[9]), sp: h.sp, modules: 0, value: 0, spaces: new Set() });
  }
  // the modules' Nucleus records (code, group, kind) from the three sets, and whether Module Analytics drew their parts
  const info = new Map();
  for (const set of ['kitchen', 'wardrobes', 'other']) for (const m of read(`modules-${set}.json`, { modules: [] }).modules) info.set(m.id, { code: m.code, name: m.name, group: m.group, kind: m.kind, type: m.type, set, brand: m.brand, live: m.live !== false, carcass: !!m.carcass });
  const has3d = (id) => fs.existsSync(path.join(MA_PARTS, `${id}.json`));
  const sizes = listedSizes();

  // ---------- the elements: each key named and placed as Utilisation places it
  const inputs = read('inputs.json'), atom = read('atom.json', { items: {} }), U = read('consumption.json');
  const idx = keyIndex(inputs, atom), rk = new Map((read('modules-use/r2p-keys.json', { keys: [] }).keys).map((k) => [`${k.br}|${k.mk}`, k]));
  const rowOf = new Map(); for (const c of CATS) for (const r of U?.rows?.[c.id] ?? []) rowOf.set(r.key, r);
  const itemOfKid = new Array(K.length + 1), items = new Map();
  for (const k of K) {
    const r = rk.get(`${k.br}|${k.mk}`) ?? { br: k.br, cls: k.cls, mk: k.mk, nn: null, u: null };
    const m = idx.get(k.mk) ?? null, cat = catOf(r, m), id = cat === 'services' ? `services|${k.mk}` : m ? m.item : `${cat}|${k.mk}`;
    let it = items.get(id);
    if (!it) { const row = rowOf.get(id); it = { key: id, cat, name: row?.name ?? m?.name ?? r.nn ?? k.mk.replace(/^[a-z]+:/, ''), sub: row?.sub ?? null, pic: row?.pic ?? null, hex: row?.hex ?? null, units: {}, homes: { HL: 0, DC: 0 }, value: 0, base: 0, kids: 0, spaces: {}, mods: new Map() }; items.set(id, it); }
    itemOfKid[k.kid] = { it, unit: unitOf(cat, r.u) };
  }
  // each home's quantity and value of every element (a home counted once per item)
  let lastHid = -1, seen = new Set();
  for (let i = 0; i < E.n; i++) {
    const hid = E.hid[i], x = itemOfKid[E.kid[i]]; if (!x) continue;
    if (hid !== lastHid) { lastHid = hid; seen = new Set(); }
    const it = x.it, h = home.get(hid);
    if (!seen.has(it)) { seen.add(it); it.homes[h.br]++; }
    it.value += E.sp[i]; it.base += E.base[i];
    const u = it.units[x.unit ?? '-'] ?? (it.units[x.unit ?? '-'] = { q: 0, v: 0 }); u.q += E.qty[i]; u.v += E.sp[i];
  }

  // ---------- the modules: every one in every home, by space; standard or not; what each carries
  const mod = new Map(), space = {}, sizeBy = { space: {}, brand: {}, cat: {} }, offDim = { w: 0, d: 0, h: 0 };
  const sp0 = () => ({ pieces: 0, homes: 0, value: 0, std: 0, range: 0, nonstd: 0, unlisted: 0, part: 0, last: -1, mods: new Set(), subs: {} });
  const tally = (o, k) => (o[k] ??= { std: 0, range: 0, nonstd: 0, unlisted: 0, part: 0 });
  for (let i = 0; i < I.n; i++) {
    const hid = I.hid[i], h = home.get(hid), id = I.module[i], sName = SPACE[I.roomType[i]] ?? 'Other', cat = catNorm(I.category[i]), sub = subNorm(I.subcategory[i]);
    h.modules++; h.value += I.sp[i]; h.spaces.add(sName);
    let m = mod.get(id);
    if (!m) { const inf = info.get(id), n = MODS.get(id); m = { id, code: inf?.code ?? n?.name ?? String(id), name: n?.description || inf?.name || n?.name || '', group: inf?.group ?? null, kind: inf?.kind ?? null, set: inf?.set ?? null, live: inf?.live ?? null, part: inf ? !inf.carcass : null, cat, pieces: 0, homes: { HL: 0, DC: 0 }, value: 0, spaces: {}, subs: {}, cats: {}, dims: new Map(), std: 0, range: 0, nonstd: 0, unlisted: 0, part_: 0, listed: sizes?.get(id)?.all.size ?? 0, has3d: has3d(id), last: -1, items: new Map() }; mod.set(id, m); }
    m.pieces++; m.value += I.sp[i]; m.spaces[sName] = (m.spaces[sName] ?? 0) + 1; m.subs[sub] = (m.subs[sub] ?? 0) + 1; m.cats[cat] = (m.cats[cat] ?? 0) + 1;
    if (m.last !== hid) { m.last = hid; m.homes[h.br]++; }
    // standard: the quote's size is one Nucleus lists for the module
    const dim = I.dimension[i], L = sizes?.get(id);
    // a part with no box (a loft frame, filler, skirting, end panel, countertop) is cut to the site's size: not a size question
    // a cabinet: a size Nucleus lists for it, else made to measure inside the range its listed sizes span, else outside it
    const qw = Math.round(I.w[i]), qd = Math.round(I.d[i]), qh = Math.round(I.h[i]);
    const out = L ? { w: qw < L.wlo || qw > L.whi, d: qd < L.dlo || qd > L.dhi, h: qh < L.hlo || qh > L.hhi } : null;
    const kind = m.part ? 'part' : !L ? 'unlisted' : L.all.has(`${qw}x${qd}x${qh}`) ? 'std' : !out.w && !out.d && !out.h ? 'range' : 'nonstd';
    m[kind === 'part' ? 'part_' : kind]++; const dd = m.dims.get(dim) ?? { n: 0, kind }; dd.n++; m.dims.set(dim, dd);
    if (kind === 'nonstd') { if (out.w) offDim.w++; if (out.d) offDim.d++; if (out.h) offDim.h++; }
    tally(sizeBy.space, sName)[kind]++; tally(sizeBy.brand, h.br)[kind]++; tally(sizeBy.cat, cat)[kind]++;
    const S = (space[sName] ??= sp0()); S.pieces++; S.value += I.sp[i]; S[kind]++; S.mods.add(id); if (S.last !== hid) { S.last = hid; S.homes++; }
    const sb = (S.subs[sub] ??= { pieces: 0, homes: 0, last: -1, mods: new Map(), std: 0 }); sb.pieces++; if (kind === 'std') sb.std++; if (sb.last !== hid) { sb.last = hid; sb.homes++; } sb.mods.set(id, (sb.mods.get(id) ?? 0) + 1);
    // what it carries: the elements on the module (boards, finishes, handle, accessories, glass, legs, profiles)
    for (const kid of I.kids[i]) {
      const x = itemOfKid[kid]; if (!x) continue; const it = x.it;
      it.kids++; const s = (it.spaces[sName] ??= { pieces: 0, homes: 0, last: -1 }); s.pieces++; if (s.last !== hid) { s.last = hid; s.homes++; }
      it.mods.set(id, (it.mods.get(id) ?? 0) + 1); m.items.set(it, (m.items.get(it) ?? 0) + 1);
    }
  }

  // ---------- the overview
  const hs = [...home.values()], brands = ['HL', 'DC'];
  const byBrand = (f) => Object.fromEntries([...brands, 'all'].map((b) => [b, f(b === 'all' ? hs : hs.filter((h) => h.br === b))]));
  const hist = (xs) => { const c = BUCKETS.slice(0, -1).map(() => 0); for (const x of xs) if (x != null) c[bucketOf(x)]++; return c; };
  const pick = (h) => ({ id: h.id, br: h.br, city: h.city, bhk: h.bhk, order: h.order, sp: r0(h.sp), modules: h.modules });
  const ordered = hs.filter((h) => h.order != null).sort((a, b) => a.order - b.order);
  const cities = {}; for (const h of hs) { const c = (cities[h.city] ??= { city: h.city, HL: 0, DC: 0, orders: [] }); c[h.br]++; if (h.order != null) c.orders.push(h.order); }
  const cityRows = Object.values(cities).map((c) => ({ city: c.city, HL: c.HL, DC: c.DC, all: c.HL + c.DC, median: stats(c.orders)?.median ?? null, value: r0(c.orders.reduce((a, x) => a + x, 0)) })).sort((a, b) => b.all - a.all);
  const bhks = {}; for (const h of hs) { const b = (bhks[h.bhk] ??= { bhk: h.bhk, HL: 0, DC: 0, orders: [] }); b[h.br]++; if (h.order != null) b.orders.push(h.order); }
  const overview = {
    homes: byBrand((xs) => xs.length),
    order: byBrand((xs) => stats(xs.map((h) => h.order).filter((x) => x != null))),
    orderHist: { labels: BUCKETS.slice(0, -1).map((_, i) => bucketLabel(i)), ...byBrand((xs) => hist(xs.map((h) => h.order))) },
    quote: byBrand((xs) => stats(xs.map((h) => h.sp))),
    modulesPerHome: byBrand((xs) => stats(xs.map((h) => h.modules))),
    smallest: ordered.slice(0, 8).map(pick), largest: ordered.slice(-8).reverse().map(pick),
    cities: cityRows, bhk: Object.values(bhks).map((b) => ({ bhk: b.bhk, HL: b.HL, DC: b.DC, all: b.HL + b.DC, median: stats(b.orders)?.median ?? null })).sort((a, b) => b.all - a.all),
    spacesInHomes: Object.fromEntries(SPACES.map(([, s]) => [s, byBrand((xs) => xs.filter((h) => h.spaces.has(s)).length)])),
    withOrder: byBrand((xs) => xs.filter((h) => h.order != null).length),
    oddOrder: byBrand((xs) => xs.filter((h) => h.odd).length),
  };

  // ---------- the modules and the sizes
  const itemRef = (it) => ({ key: it.key, cat: it.cat, name: it.name, sub: it.sub, pic: it.pic, hex: it.hex });
  const modules = [...mod.values()].map((m) => {
    const dims = [...m.dims.entries()].sort((a, b) => b[1].n - a[1].n);
    const carries = {}; for (const [it, n] of [...m.items.entries()].sort((a, b) => b[1] - a[1])) { const c = (carries[it.cat] ??= []); if (c.length < 6) c.push({ ...itemRef(it), pieces: n }); }
    const top = (o) => Object.entries(o).sort((a, b) => b[1] - a[1]);
    return { id: m.id, code: m.code, name: m.name, group: m.group, kind: m.kind, set: m.set, live: m.live, cat: top(m.cats)[0]?.[0] ?? m.cat, sub: top(m.subs)[0]?.[0] ?? null, subs: top(m.subs).slice(0, 4), pieces: m.pieces, homes: m.homes, value: r0(m.value), spaces: m.spaces,
      part: m.part, std: m.std, range: m.range, nonstd: m.nonstd, unlisted: m.unlisted, cut: m.part_, listed: m.listed, span: sizes?.get(m.id) ? ['w', 'd', 'h'].map((k) => [sizes.get(m.id)[`${k}lo`], sizes.get(m.id)[`${k}hi`]]) : null, sizes: dims.length, dims: dims.slice(0, 12).map(([d, x]) => [d, x.n, x.kind]), has3d: m.has3d, carries };
  }).sort((a, b) => b.pieces - a.pieces);
  const spaces = SPACES.map(([, s]) => s).concat(space.Other ? ['Other'] : []).filter((s) => space[s]).map((s) => {
    const S = space[s];
    return { space: s, pieces: S.pieces, homes: S.homes, value: r0(S.value), modules: S.mods.size, std: S.std, range: S.range, nonstd: S.nonstd, unlisted: S.unlisted, part: S.part,
      subs: Object.entries(S.subs).map(([sub, x]) => {
        // the cabinets first, most chosen; the parts cut to the site (end panels, fillers, frames) apart
        const all = [...x.mods.entries()].sort((a, b) => b[1] - a[1]), isPart = ([id]) => !!mod.get(id)?.part;
        const cabs = all.filter((e) => !isPart(e)), parts = all.filter(isPart);
        return { sub, pieces: x.pieces, homes: x.homes, std: x.std, modules: x.mods.size, cabinets: cabs.length, cabPieces: cabs.reduce((a, e) => a + e[1], 0), partPieces: parts.reduce((a, e) => a + e[1], 0), top: cabs.slice(0, 14), parts: parts.slice(0, 8) };
      }).sort((a, b) => b.cabPieces - a.cabPieces || b.pieces - a.pieces) };
  });

  // ---------- the materials
  const materials = [...items.values()].filter((it) => it.cat !== 'services').map((it) => {
    const us = Object.entries(it.units).sort((a, b) => b[1].v - a[1].v);
    return { ...itemRef(it), unit: us[0]?.[0] === '-' ? null : us[0]?.[0] ?? null, qty: r2(us[0]?.[1].q ?? 0), mixed: us.length > 1 || undefined, homes: it.homes, value: r0(it.value), base: r0(it.base),
      onModules: it.kids, spaces: Object.fromEntries(Object.entries(it.spaces).map(([s, x]) => [s, { pieces: x.pieces, homes: x.homes }])), ...(() => { const all = [...it.mods.entries()].sort((a, b) => b[1] - a[1]), part = ([id]) => !!mod.get(id)?.part; return { mods: all.filter((e) => !part(e)).slice(0, 12), partMods: all.filter(part).slice(0, 8) }; })() };
  }).sort((a, b) => b.value - a.value);
  const services = [...items.values()].filter((it) => it.cat === 'services').map((it) => ({ name: it.name, homes: it.homes, value: r0(it.value) }));
  const catTotals = CATS.filter((c) => !c.service).map((c) => { const xs = materials.filter((x) => x.cat === c.id); return { id: c.id, label: c.label, unit: c.unit, items: xs.length, value: xs.reduce((a, x) => a + x.value, 0), tracked: xs.some((x) => x.onModules > 0) }; });

  const out = {
    made: new Date().toISOString(), rule: meta.rule, quotes: { made: meta.made, totals: meta.totals }, facts: meta.facts ?? null,
    nucleus: sizes ? { file: path.relative(ROOT, STAGE), modules: sizes.size } : null,
    notes: {
      order: 'Order value: HomeLane, its woodwork and accessories after discount on the R2P quote (CATEGORY_WW_AND_ACC); DesignCafe, its current modular amount (its handover data). Homes without one are left out of the order figures, never counted as zero; so is a record under a tenth of the home\'s own quote before discount, which no discount explains (a part of the order, or a placeholder).',
      value: 'Module and element value: Nucleus selling price on the R2P quote, before the quote\'s discount.',
      standard: 'A cabinet is at a listed size when its width, depth and height on the quote are one of the sizes Nucleus lists for it (cabinetsubtypesizes); made to measure in range when each of the three sits inside the span its listed sizes cover (Nucleus often lists only a range\'s two ends); outside its range when any one of the three is beyond that span. Parts cut to the site (loft frames, fillers, skirting, end panels, countertops, shelves and panels with no box) are counted apart: they have no standard size to keep to. Unlisted: a cabinet Nucleus lists no size for.',
      spaces: 'Space: the quote\'s own room type for the module (Kitchen, Livingroom, Bedroom, Bathroom).',
      carries: 'What a module carries: its boards, finishes, handle, accessories, glass, legs and profiles on the quote. Edge bands and hardware are counted per home, not per module.',
    },
    overview, spaces, sizes: { ...sizeBy, offDim }, modules, materials, catTotals, services,
  };
  fs.writeFileSync(path.join(DATA, 'year.json'), JSON.stringify(out));
  // each home's items in every list, for the homes check at any lines (src/lines.mjs; the dashboard's format, src/coverage.mjs)
  const LISTS = [...CATS.filter((c) => !c.service).map((c) => c.id), 'cabinets', 'parts'];
  const keys = Object.fromEntries(LISTS.map((l) => [l, []])), posOf = Object.fromEntries(LISTS.map((l) => [l, new Map()]));
  const at = (l, k) => { let i = posOf[l].get(k); if (i == null) { i = keys[l].length; keys[l].push(k); posOf[l].set(k, i); } return i; };
  const per = new Map(H.map((h) => [h.hid, LISTS.map(() => new Set())]));
  for (let i = 0; i < E.n; i++) { const x = itemOfKid[E.kid[i]]; if (!x || x.it.cat === 'services') continue; const li = LISTS.indexOf(x.it.cat); if (li >= 0) per.get(E.hid[i])[li].add(at(x.it.cat, x.it.key)); }
  for (let i = 0; i < I.n; i++) { const m = mod.get(I.module[i]); const l = m.part ? 'parts' : 'cabinets'; per.get(I.hid[i])[LISTS.indexOf(l)].add(at(l, String(m.id))); }
  const cov = { made: out.made, lists: LISTS, keys, projects: H.map((h) => [h.br, ...per.get(h.hid).map((x) => [...x].sort((a, b) => a - b))]) };
  fs.writeFileSync(path.join(DATA, 'year-coverage.json'), JSON.stringify(cov));
  return out;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const t = Date.now(), y = buildYear();
  console.log(JSON.stringify({ ms: Date.now() - t, homes: y.overview.homes, withOrder: y.overview.withOrder, order: y.overview.order.all && { median: y.overview.order.all.median, min: y.overview.order.all.min, max: y.overview.order.all.max }, spaces: y.spaces.map((s) => [s.space, s.pieces, s.homes, s.std, s.nonstd, s.unlisted]), modules: y.modules.length, materials: y.materials.length, cats: y.catTotals.map((c) => [c.id, c.items, c.tracked]), offDim: y.sizes.offDim, nucleus: y.nucleus }, null, 1));
}
