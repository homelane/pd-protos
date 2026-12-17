// City report (PD, 16 Dec 2026: "a city-wise distribution of what the typical room sizes were, what the average budget
// was ... for full homes done ... for just kitchens done ... HomeLane first ... the most common modules ... up to the top
// 50 ... give me that entire data as a separate interface that I want to deploy and share with our team").
// Last year's R2P homes (the 12 months to 28 Nov 2026, each read on its R2P quote: src/quotes.mjs), with the same home
// facts, order value, scope and kitchen runs as scripts/budget-split.mjs. For each brand and city: full homes and
// kitchen-only homes, their budget (order value after discount, modular woodwork and accessories), home size, kitchen
// size (base run, wall run, tall units) and wardrobe run per bedroom, and the 50 modules most homes chose, room by room.
// Writes .data/export/city-report.json: counts, medians and module names only; no home, customer, quote, cost or margin.
//   node scripts/city-report.mjs
import fs from 'node:fs';
import path from 'node:path';
import * as Q from '../src/quotes.mjs';
import { orderOf, readFacts, catNorm } from '../src/year.mjs';
import { scopeOf, bhkOf, cityOf } from '../src/allocation.mjs';
import { keyIndex, catOf } from '../src/r2p.mjs';
import { unitOf } from '../src/consumption.mjs';

const DATA = path.resolve(import.meta.dirname, '../.data'), OUT = path.join(DATA, 'export/city-report.json');
/** a city with fewer of a brand's homes than this is read with the brand's other cities */
const CITY_MIN = 100;
const TOP = 50;
const at = (s, p) => s[Math.min(s.length - 1, Math.max(0, Math.round(p * (s.length - 1))))];
const r = (x, d = 0) => (x == null ? null : Math.round(x * 10 ** d) / 10 ** d);
function stats(xs, d = 0) {
  const s = xs.filter((x) => x != null && Number.isFinite(x) && x > 0).sort((a, b) => a - b); if (!s.length) return null;
  return { n: s.length, mean: r(s.reduce((a, x) => a + x, 0) / s.length, d), median: r(at(s, 0.5), d), p25: r(at(s, 0.25), d), p75: r(at(s, 0.75), d) };
}
function kinds() {
  const m = new Map();
  for (const set of ['kitchen', 'wardrobes', 'other']) { try { for (const x of JSON.parse(fs.readFileSync(path.join(DATA, `modules-${set}.json`), 'utf8')).modules) if (x.carcass) m.set(x.id, x.kind); } catch { /* a set not built */ } }
  return m;
}
const bedName = (n) => String(n ?? '').toLowerCase().replace(/copy of|final|\bd\s?\d\b|\bd\d/g, ' ').replace(/[^a-z0-9]+/g, ' ').trim() || 'bedroom';
const ROOM = { Kitchen: 'Kitchen', Livingroom: 'Living', Bedroom: 'Bedroom' };

const H = Q.homes(), I = Q.instances(), facts = readFacts(), MODS = Q.modules(), KIND = kinds(), home = new Map();
// ---------- the materials and fittings on each quote, named as Utilisation names them (src/year.mjs does the same);
// names, kinds and swatch colours only: Utilisation's cost column is never copied
const readJ = (f, d) => { try { return JSON.parse(fs.readFileSync(path.join(DATA, f), 'utf8')); } catch { return d; } };
const K = Q.keys(), E = Q.homeElements(), U = readJ('consumption.json', { rows: {} });
const idx = keyIndex(readJ('inputs.json', { categories: {} }), readJ('atom.json', { items: {} }));
const rk = new Map(readJ('modules-use/r2p-keys.json', { keys: [] }).keys.map((k) => [`${k.br}|${k.mk}`, k]));
const rowOf = new Map(); for (const rows of Object.values(U.rows ?? {})) for (const r of rows) rowOf.set(r.key, r);
/** which tab an input goes on: finishes (laminates, acrylic, membrane, PU and other fronts, glass), carcass (boards,
 *  prelam, carcass and liner laminates), handles, accessories (hardware, fittings and accessory parts, legs) */
const KIND_LABEL = { laminates: 'Laminate', fronts: 'Acrylic, membrane, PU or other front', glass: 'Glass or mirror', boards: 'Board', prelam: 'Prelam board', handles: 'Handle', hardware: 'Hardware or accessory' };
/** screws, joinery, brackets and other small fixing parts every box carries: shown apart from the fittings that matter */
const SMALL = /^Fitting: (Screw|Joinery|Bracket|Straightener|Shelf|Add-on)|Adhesive|Consumables|Brush Strip|Air Vent/i;
const itemOfKid = new Map(), ITEMS = new Map();
for (const k of K) {
  const r = rk.get(`${k.br}|${k.mk}`) ?? { br: k.br, cls: k.cls, mk: k.mk, nn: null, u: null };
  const m = idx.get(k.mk) ?? null, cat = catOf(r, m); if (cat === 'services' || cat === 'edgebands') continue;
  const id = m ? m.item : `${cat}|${k.mk}`, row = rowOf.get(id);
  let it = ITEMS.get(id);
  if (!it) {
    const name = row?.name ?? m?.name ?? r.nn ?? k.mk.replace(/^[a-z]+:/, ''), sub = row?.sub ?? m?.type ?? null;
    const legs = cat === 'glass' && /^id:Hardware\|27/.test(k.mk);
    const tab = cat === 'handles' ? 'handles' : cat === 'hardware' || legs ? 'accessories' : cat === 'boards' || cat === 'prelam' || (cat === 'laminates' && /^carcass/i.test(sub ?? '')) ? 'carcass' : 'finishes';
    it = { id, tab, small: tab === 'accessories' && SMALL.test(sub ?? ''), name, sub, kind: legs ? 'Legs' : cat === 'laminates' && tab === 'carcass' ? 'Carcass or liner laminate' : KIND_LABEL[cat] ?? cat, hex: row?.hex ?? null, unit: unitOf(cat, r.u) };
    ITEMS.set(id, it);
  }
  itemOfKid.set(k.kid, it);
}
const TABS = ['finishes', 'carcass', 'handles', 'accessories'];
for (const h of H) {
  const f = facts.get(`${h.br}|${h.id}`) ?? [], fps = Number(f[8]), bhk = bhkOf(f[7]);
  home.set(h.hid, { br: h.br, city: cityOf(f[5]), bhk: bhk.label, bhkN: bhk.n, sqft: fps >= 300 && fps <= 6000 ? fps : null, order: orderOf(h, f).order, sp: 0, K: 0, L: 0, B: 0, beds: new Set(), base: 0, wall: 0, tall: 0, wr: new Map(), mods: new Map(), inRoom: new Map(), qty: new Map() });
}
for (let i = 0; i < I.n; i++) {
  const h = home.get(I.hid[i]); if (!h) continue;
  const v = I.sp[i], t = I.roomType[i]; h.sp += v;
  if (t === 'Kitchen') { h.K += v; const kd = KIND.get(I.module[i]); if (kd === 'Base') h.base += I.w[i]; else if (kd === 'Wall') h.wall += I.w[i]; else if (kd === 'Tall') h.tall++; }
  else if (t === 'Livingroom') h.L += v;
  else if (t === 'Bedroom') { h.B += v; const bn = bedName(I.room[i]); h.beds.add(bn); if (catNorm(I.category[i]) === 'Wardrobe' && KIND.get(I.module[i]) === 'Base') h.wr.set(bn, (h.wr.get(bn) ?? 0) + I.w[i]); }
  const room = ROOM[t] ?? 'Other', id = I.module[i];
  if (id > 0) { const k = `${room}|${id}`, x = h.mods.get(k) ?? { n: 0, w: [] }; x.n++; if (I.w[i] > 0) x.w.push(I.w[i]); h.mods.set(k, x); }
  // the inputs this module carries, so each is placed in the room it was used in
  for (const kid of I.kids[i]) { const it = itemOfKid.get(kid); if (it) h.inRoom.set(`${room}|${it.id}`, it); }
}
// each home's quantity of every input (the quote's own unit: sq ft, m, pieces), for the whole home
for (let i = 0; i < E.n; i++) { const h = home.get(E.hid[i]), it = itemOfKid.get(E.kid[i]); if (h && it) h.qty.set(it.id, (h.qty.get(it.id) ?? 0) + E.qty[i]); }
const homes = [...home.values()].filter((h) => h.order != null && h.sp > 0 && h.city).map((h) => {
  const wr = [...h.wr.values()].filter((w) => w > 0);
  return { ...h, scope: scopeOf({ K: h.K, L: h.L, B: h.B, beds: h.beds.size, bhkN: h.bhkN }), baseM: h.base ? h.base / 1000 : null, wallM: h.K ? h.wall / 1000 : null, talls: h.K ? h.tall : null, wardrobeM: wr.length ? wr.reduce((a, w) => a + w, 0) / wr.length / 1000 : null };
});

/** the modules most of these homes chose in a room: homes with it, share of homes, pieces, the usual width */
function topModules(hs, room) {
  const m = new Map();
  for (const h of hs) for (const [k, x] of h.mods) {
    const [rm, id] = k.split('|'); if (rm !== room) continue;
    const y = m.get(id) ?? { homes: 0, pieces: 0, w: [] }; y.homes++; y.pieces += x.n; y.w.push(...x.w); m.set(id, y);
  }
  const sorted = [...m.entries()].sort((a, b) => b[1].homes - a[1].homes || b[1].pieces - a[1].pieces);
  return [...sorted.filter(([id]) => KIND.has(Number(id))).slice(0, TOP), ...sorted.filter(([id]) => !KIND.has(Number(id))).slice(0, TOP)].map(([id, y]) => {
    const md = MODS.get(Number(id)) ?? {}, w = y.w.sort((a, b) => a - b);
    return { code: md.name ?? `#${id}`, name: md.description ?? '', box: KIND.has(Number(id)), homes: y.homes, share: r(y.homes / hs.length, 3), pieces: y.pieces, perHome: r(y.pieces / y.homes, 1), width: w.length ? at(w, 0.5) : null };
  });
}
/** the inputs most of these homes used in a room, one tab's worth: homes with it, share, quantity a home */
function topItems(hs, room, tab) {
  const m = new Map();
  // hardware and accessory parts sit on the quote for the home, not on a module: read them for the whole home
  const pairs = (h) => (room === 'Whole home' ? [...h.qty.keys()].map((id) => [`${room}|${id}`, ITEMS.get(id)]) : h.inRoom);
  for (const h of hs) for (const [k, it] of pairs(h)) {
    if (!it || it.tab !== tab || !k.startsWith(room + '|')) continue;
    const y = m.get(it.id) ?? { it, homes: 0, q: [] }; y.homes++; const q = h.qty.get(it.id); if (q > 0) y.q.push(q); m.set(it.id, y);
  }
  const sorted = [...m.values()].sort((a, b) => b.homes - a.homes);
  return [...sorted.filter((y) => !y.it.small).slice(0, TOP), ...sorted.filter((y) => y.it.small).slice(0, TOP)].map(({ it, homes, q }) => {
    const s2 = q.sort((a, b) => a - b);
    return { code: it.name, name: it.sub ?? '', kind: it.kind, box: !it.small, hex: it.hex, homes, share: r(homes / hs.length, 3), qty: s2.length ? r(at(s2, 0.5), 1) : null, unit: it.unit };
  });
}
function block(hs, rooms) {
  const bhk = {};
  for (const h of hs) { const k = h.bhk ?? 'Not recorded'; (bhk[k] ??= []).push(h); }
  return {
    homes: hs.length,
    budget: stats(hs.map((h) => h.order)), sqft: stats(hs.map((h) => h.sqft)),
    kitchen: { baseM: stats(hs.map((h) => h.baseM), 2), wallM: stats(hs.map((h) => h.wallM), 2), talls: stats(hs.map((h) => h.talls), 1), withTall: (() => { const k = hs.filter((h) => h.talls != null); return k.length ? { homes: k.filter((h) => h.talls > 0).length, of: k.length, share: r(k.filter((h) => h.talls > 0).length / k.length, 3) } : null; })() },
    wardrobeM: stats(hs.map((h) => h.wardrobeM), 2),
    byBhk: Object.entries(bhk).sort().map(([k, list]) => ({ bhk: k, homes: list.length, budget: stats(list.map((h) => h.order)), sqft: stats(list.map((h) => h.sqft)) })),
    modules: Object.fromEntries(rooms.map((rm) => [rm, topModules(hs, rm)])),
    ...Object.fromEntries(TABS.map((t) => [t, Object.fromEntries((t === 'accessories' ? ['Whole home'] : rooms).map((rm) => [rm, topItems(hs, rm, t)]))])),
  };
}
const SCOPES = { full: ['Kitchen', 'Bedroom', 'Living'], k: ['Kitchen'] };
const out = { made: new Date().toISOString(), window: Q.quotesMeta()?.made ?? null, rule: {
  homes: "Every home that reached R2P in the 12 months to 28 Nov 2026, read on its R2P quote, with a usable order value and a recorded city.",
  budget: "Order value after discount: HomeLane's woodwork and accessories, DesignCafe's modular amount; no HDS services.",
  scopes: 'Full home: kitchen, living and every bedroom its BHK has (bedrooms counted by room name). Kitchen only: no module in any other room.',
  sizes: "Home size is the floor plan size on the quote record, in sq ft (carpet or built-up not said). Room sizes in sq ft are not on the quote: a kitchen's size is its base run (the widths of its Base units added up), wall run and tall units; a bedroom's is its wardrobe run.",
  inputs: `Finishes (laminates; acrylic, membrane, PU and other fronts; glass and mirror), carcass (boards, prelam boards, carcass and liner laminates), handles and accessories (hardware, fittings, accessory parts and legs) are named as Catalogue Consolidation's Utilisation names them. Each is placed in the room of the module that carries it, except accessories and hardware, which the quote holds for the whole home; its quantity is the median a home used across the whole home, in the quote's unit. Edge bands and services are left out.`,
  modules: `The ${TOP} Nucleus modules the most homes had in that room, with the share of homes, pieces per home and the usual width.`,
  cities: `A city with fewer than ${CITY_MIN} of a brand's homes is read with that brand's other cities.` }, brands: {} };
for (const [br, label] of [['HL', 'HomeLane'], ['DC', 'DesignCafe']]) {
  const hs = homes.filter((h) => h.br === br), n = new Map();
  for (const h of hs) n.set(h.city, (n.get(h.city) ?? 0) + 1);
  const big = new Set([...n].filter(([, c]) => c >= CITY_MIN).map(([c]) => c));
  const cityOfH = (h) => (big.has(h.city) ? h.city : 'Other cities');
  const cities = [...big].sort((a, b) => n.get(b) - n.get(a)); if (hs.some((h) => !big.has(h.city))) cities.push('Other cities');
  const B = { label, homes: hs.length, cities: {} };
  for (const c of ['All cities', ...cities]) {
    const ch = c === 'All cities' ? hs : hs.filter((h) => cityOfH(h) === c);
    const scope = {}; for (const h of ch) scope[h.scope] = (scope[h.scope] ?? 0) + 1;
    B.cities[c] = { homes: ch.length, scopes: scope, otherCities: c === 'Other cities' ? [...new Set(ch.map((h) => h.city))].sort() : undefined,
      full: block(ch.filter((h) => h.scope === 'full'), SCOPES.full), kitchenOnly: block(ch.filter((h) => h.scope === 'k'), SCOPES.k) };
  }
  out.brands[br] = B;
}
fs.mkdirSync(path.dirname(OUT), { recursive: true }); fs.writeFileSync(OUT, JSON.stringify(out));
const hl = out.brands.HL.cities;
console.log(JSON.stringify({ file: path.relative(process.cwd(), OUT), kb: Math.round(fs.statSync(OUT).size / 1024), HL: Object.fromEntries(Object.entries(hl).map(([c, x]) => [c, { homes: x.homes, full: x.full.homes, fullMedian: x.full.budget?.median, kitchen: x.kitchenOnly.homes, kitchenMedian: x.kitchenOnly.budget?.median }])), DC: Object.keys(out.brands.DC.cities) }, null, 1));
