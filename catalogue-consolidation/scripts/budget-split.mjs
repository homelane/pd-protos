// Project Atom: how last year's R2P homes split their budget between the kitchen, the bedrooms and the living room (PD,
// 6 Dec 2026: "if there was an ₹8 lakh budget, how much on average was spent in the kitchen, how much on the bedrooms,
// and how much in the living room? ... the mean, median, max ... how much allocation should happen to which room").
// From the stored quotes (src/quotes.mjs): each module's room type as the designer filed it (Kitchen, Livingroom,
// Bedroom, Bathroom) and its Nucleus selling price, so each home's quote splits by room; that split is put on the home's
// order value (src/year.mjs orderOf: the brand's own record after discount, modular woodwork and accessories, no HDS
// services), so the discount is taken to fall evenly across rooms. Bedrooms are counted by the quote's room names (D1,
// D2 marks dropped), so per-bedroom figures are approximate. "Whole homes" did a kitchen, a bedroom and a living room.
// Then (PD, 6 Dec 2026: "Once you have the sizes, send the details"): each home's size (the floor plan size on its quote
// record, in sq ft, carpet or built-up not said; under 300 or over 6,000 left out as not a size) and its kitchen's size
// (the widths of the Base box units filed in the kitchen added up as the base run, the Wall box units as the wall run, the
// tall units counted; a corner unit adds its own width, so a run is close, not exact), by budget and by home size.
// Then (PD, 6 Dec 2026: "the scope of work is 2 BHK, 3 BHK ... a city mix ... budget, scope of work ... the dimensions of
// the house ... put in some intelligence around this so that that's how it gets plugged into the system"): each home's
// scope (the rooms it did, and for a full home every bedroom its BHK has: src/allocation.mjs scopeOf), its BHK and city,
// and each bedroom's wardrobe run (the widths of its Wardrobe box units, lofts apart); the order bands read within each
// scope, full homes by BHK, and each city's sizes and budgets; and the model homes like a new one are read from
// (src/allocation.mjs buildModel, allocate).
// Writes .data/budget-split.json (shares and rupees by order band, by brand, by bedrooms, by home size; kitchen sizes; by
// scope, BHK and city), .data/allocation.json (the model) and its copy for other apps, .data/export/room-budget-model.json
// (aggregates only: no home, customer or quote); reads every source only.
//   npm run budget-split
import fs from 'node:fs';
import path from 'node:path';
import * as Q from '../src/quotes.mjs';
import { orderOf, readFacts, catNorm } from '../src/year.mjs';
import { SCOPES, BHKS, BANDS, SIZES, scopeOf, bhkOf, cityOf, buildModel } from '../src/allocation.mjs';

const DATA = path.resolve(import.meta.dirname, '../.data'), OUT = path.join(DATA, 'budget-split.json'), MODEL = path.join(DATA, 'allocation.json'), EXPORT = path.join(DATA, 'export/room-budget-model.json');
export { SIZES, BANDS };
/** a city with fewer homes than this is read with the other cities in the city tables (the model still keeps it) */
export const CITY_MIN = 250;
const sizeLabel = ([a, b]) => `${a.toLocaleString('en-IN')} to ${b.toLocaleString('en-IN')} sq ft`;
/** each box module's kind (Base, Wall, Tall ...) from the three sets Atom holds */
function kinds() {
  const m = new Map();
  for (const set of ['kitchen', 'wardrobes', 'other']) { try { for (const x of JSON.parse(fs.readFileSync(path.join(DATA, `modules-${set}.json`), 'utf8')).modules) if (x.carcass) m.set(x.id, x.kind); } catch { /* a set not built */ } }
  return m;
}
const label = ([a, b]) => (b === Infinity ? `₹${a / 1e5}L and over` : a === 0 ? `under ₹${b / 1e5}L` : `₹${a / 1e5}L to ₹${b / 1e5}L`);
const bhkNorm = (b) => { const x = String(b ?? '').trim(); return /^\d(\.5)? BHK$/.test(x) || x === 'Villa' || x === '> 5 BHK' ? x : 'Not recorded'; };
/** a bedroom by its name, without the design marks (D1, D2), "copy of" and "final" */
const bedName = (n) => String(n ?? '').toLowerCase().replace(/copy of|final|\bd\s?\d\b|\bd\d/g, ' ').replace(/[^a-z0-9]+/g, ' ').trim() || 'bedroom';
const at = (s, p) => s[Math.min(s.length - 1, Math.max(0, Math.round(p * (s.length - 1))))];
const r = (x, d = 0) => (x == null ? null : Math.round(x * 10 ** d) / 10 ** d);
function stats(xs, d = 0) {
  const s = xs.filter((x) => x != null && Number.isFinite(x)).sort((a, b) => a - b); if (!s.length) return null;
  return { n: s.length, mean: r(s.reduce((a, x) => a + x, 0) / s.length, d), median: r(at(s, 0.5), d), p25: r(at(s, 0.25), d), p75: r(at(s, 0.75), d), min: r(s[0], d), max: r(s.at(-1), d) };
}

export function homesSplit() {
  const H = Q.homes(), I = Q.instances(), facts = readFacts(), home = new Map(), KIND = kinds();
  for (const h of H) {
    const f = facts.get(`${h.br}|${h.id}`) ?? [], fps = Number(f[8]), bhk = bhkOf(f[7]);
    home.set(h.hid, { br: h.br, bhk: bhkNorm(f[7]), bhkG: bhk.label, bhkN: bhk.n, city: cityOf(f[5]), sqft: fps >= 300 && fps <= 6000 ? fps : null, order: orderOf(h, f).order, sp: 0, K: 0, L: 0, B: 0, O: 0, beds: new Set(), base: 0, wall: 0, tall: 0, wr: new Map() });
  }
  for (let i = 0; i < I.n; i++) {
    const h = home.get(I.hid[i]), v = I.sp[i], t = I.roomType[i]; h.sp += v;
    if (t === 'Kitchen') { h.K += v; const kd = KIND.get(I.module[i]); if (kd === 'Base') h.base += I.w[i]; else if (kd === 'Wall') h.wall += I.w[i]; else if (kd === 'Tall') h.tall++; }
    else if (t === 'Livingroom') h.L += v;
    else if (t === 'Bedroom') {
      h.B += v; const bn = bedName(I.room[i]); h.beds.add(bn);
      // a bedroom's wardrobe run: the widths of its Wardrobe box units standing on the floor (lofts, panels and fillers apart)
      if (catNorm(I.category[i]) === 'Wardrobe' && KIND.get(I.module[i]) === 'Base') h.wr.set(bn, (h.wr.get(bn) ?? 0) + I.w[i]);
    } else h.O += v;
  }
  return [...home.values()].filter((h) => h.order != null && h.sp > 0).map((h) => {
    const k = h.order / h.sp, beds = h.beds.size, wr = [...h.wr.values()].filter((w) => w > 0);
    return { br: h.br, bhk: h.bhk, bhkG: h.bhkG, bhkN: h.bhkN, city: h.city, sqft: h.sqft, orderPerSqft: h.sqft ? h.order / h.sqft : null, scope: scopeOf({ K: h.K, L: h.L, B: h.B, beds, bhkN: h.bhkN }),
      baseRunM: h.base ? h.base / 1000 : null, wallRunM: h.K ? h.wall / 1000 : null, talls: h.K ? h.tall : null, kitchenPerBaseM: h.base ? (h.K * k) / (h.base / 1000) : null,
      wardrobePerBedM: wr.length ? wr.reduce((a, w) => a + w, 0) / wr.length / 1000 : null,
      order: h.order, beds, whole: h.K > 0 && h.L > 0 && h.B > 0, kitchen: h.K / h.sp, bedrooms: h.B / h.sp, living: h.L / h.sp, other: h.O / h.sp, kitchenRs: h.K * k, bedroomsRs: h.B * k, livingRs: h.L * k, otherRs: h.O * k, perBedroomRs: beds ? (h.B * k) / beds : null, discount: 1 - k };
  });
}
const summary = (hs) => ({
  homes: hs.length, order: stats(hs.map((h) => h.order)),
  share: Object.fromEntries(['kitchen', 'bedrooms', 'living', 'other'].map((k) => [k, stats(hs.map((h) => h[k]), 3)])),
  rupees: Object.fromEntries(['kitchen', 'bedrooms', 'living', 'other', 'perBedroom'].map((k) => [k, stats(hs.map((h) => h[`${k}Rs`]))])),
  sqft: stats(hs.map((h) => h.sqft)), orderPerSqft: stats(hs.map((h) => h.orderPerSqft)),
  kitchenSize: { baseRunM: stats(hs.map((h) => h.baseRunM), 2), wallRunM: stats(hs.map((h) => h.wallRunM), 2), talls: stats(hs.map((h) => h.talls), 1), kitchenRsPerBaseM: stats(hs.map((h) => h.kitchenPerBaseM)) },
  wardrobePerBedM: stats(hs.map((h) => h.wardrobePerBedM), 2),
  bedrooms: stats(hs.map((h) => h.beds)), bhk: Object.entries(hs.reduce((m, h) => ((m[h.bhk] = (m[h.bhk] ?? 0) + 1), m), {})).sort((a, b) => b[1] - a[1]),
  kitchenOver40: hs.length ? r(hs.filter((h) => h.kitchen > 0.4).length / hs.length, 3) : null, kitchenOver45: hs.length ? r(hs.filter((h) => h.kitchen > 0.45).length / hs.length, 3) : null,
});

export function buildSplit(hs = homesSplit()) {
  const out = {
    made: new Date().toISOString(),
    rule: 'every home that reached R2P in the 12 months to 28 Nov 2026 with a usable order value; budget is the order value after discount (modular woodwork and accessories, no HDS services); each home\'s quote split by the room its modules were filed under, put on its order value; whole homes did a kitchen, a bedroom and a living room',
    notes: ['Home size is the floor plan size on the quote record, in sq ft (carpet or built-up not said); under 300 or over 6,000 is left out.', 'A kitchen\'s base run adds up the widths of its Base box units, the wall run its Wall box units; a corner unit adds its own width, so a run is close, not exact.', 'The discount is taken to fall evenly across rooms.', 'Rooms are the designers\' own room types on the quote; the living room is whatever they filed under it.', 'Bedrooms are counted by room names, so per-bedroom figures are approximate.', 'A max is one home and says little about allocation.', 'Scope is the rooms a home did: a room with any module in it counts. A full home did the kitchen, the living room and every bedroom its BHK has (bedrooms counted by room name); with fewer bedrooms it is kitchen, living, some bedrooms.', 'BHK as recorded on the quote: 2.5 BHK goes with 2 BHK, 5 BHK and villas with 4 BHK or more.', 'A bedroom\'s wardrobe run adds up the widths of its Wardrobe box units on the floor; lofts, panels and fillers are left out.', `Cities with fewer than ${CITY_MIN} homes are read together as other cities.`],
    homes: hs.length, whole: hs.filter((h) => h.whole).length, scopes: SCOPES.map(([id, label, says]) => ({ id, label, says })), bhks: BHKS, groups: {},
  };
  // the cities read on their own (enough homes), the rest together
  const byCity = new Map(); for (const h of hs) if (h.city) byCity.set(h.city, (byCity.get(h.city) ?? 0) + 1);
  const CITIES = [...byCity].filter(([, n]) => n >= CITY_MIN).sort((a, b) => b[1] - a[1]).map(([c]) => c), cityGroup = (c) => (CITIES.includes(c) ? c : 'Other cities');
  out.cities = [...CITIES, 'Other cities'];
  for (const g of ['both', 'HL', 'DC']) {
    const G = hs.filter((h) => g === 'both' || h.br === g), W = G.filter((h) => h.whole), inBand = (b) => (h) => h.order >= b[0] && h.order < b[1];
    out.groups[g] = {
      all: summary(G), whole: summary(W),
      bands: BANDS.map((b) => ({ band: label(b), from: b[0], to: b[1] === Infinity ? null : b[1], whole: summary(W.filter(inBand(b))), all: { homes: G.filter(inBand(b)).length, noKitchen: G.filter(inBand(b)).filter((h) => !h.kitchen).length, noLiving: G.filter(inBand(b)).filter((h) => !h.living).length, noBedroom: G.filter(inBand(b)).filter((h) => !h.bedrooms).length },
        byBedrooms: [1, 2, 3, 4].map((n) => ({ beds: n === 4 ? '4 or more' : n, ...summary(W.filter(inBand(b)).filter((h) => Math.min(h.beds, 4) === n)) })).filter((x) => x.homes) })),
      // by home size, and each size by budget (the size a simulation is run at, against the budget it has)
      sizes: SIZES.map((z) => { const Z = W.filter((h) => h.sqft >= z[0] && h.sqft < z[1]); return { size: sizeLabel(z), from: z[0], to: z[1], whole: summary(Z), byBudget: BANDS.map((b) => ({ band: label(b), from: b[0], to: b[1] === Infinity ? null : b[1], ...summary(Z.filter(inBand(b))) })).filter((x) => x.homes) }; }),
      noSize: W.filter((h) => h.sqft == null).length,
      // by scope of work: each scope's budget and split, and the scope mix inside each order band (an order under ₹4L is
      // most often a kitchen alone, so the band is read within its scope)
      scopes: SCOPES.map(([id, label]) => { const S = G.filter((h) => h.scope === id); return { id, label, ...summary(S), bands: BANDS.map((b) => S.filter(inBand(b)).length) }; }),
      bandScope: BANDS.map((b) => { const B = G.filter(inBand(b)); return { band: label(b), from: b[0], to: b[1] === Infinity ? null : b[1], homes: B.length, scopes: Object.fromEntries(SCOPES.map(([id]) => [id, B.filter((h) => h.scope === id).length])) }; }),
      // full homes by BHK (PD: "the scope of work is 2 BHK, 3 BHK, and so on"), each by budget
      full: BHKS.map((bk) => { const A = G.filter((h) => h.bhkG === bk), F = A.filter((h) => h.scope === 'full'); return { bhk: bk, homes: A.length, scopeMix: Object.fromEntries(SCOPES.map(([id]) => [id, A.filter((h) => h.scope === id).length])), fullHome: summary(F), byBudget: BANDS.map((b) => ({ band: label(b), from: b[0], to: b[1] === Infinity ? null : b[1], ...summary(F.filter(inBand(b))) })).filter((x) => x.homes) }; }),
      // each city: its homes' sizes and full homes' budgets by BHK, its scope mix
      cities: out.cities.map((c) => { const C = G.filter((h) => cityGroup(h.city) === c); return { city: c, homes: C.length, order: stats(C.map((h) => h.order)), sqft: stats(C.map((h) => h.sqft)), scopeMix: Object.fromEntries(SCOPES.map(([id]) => [id, C.filter((h) => h.scope === id).length])),
        byBhk: BHKS.map((bk) => { const A = C.filter((h) => h.bhkG === bk); return { bhk: bk, homes: A.length, sqft: stats(A.map((h) => h.sqft)), full: summary(A.filter((h) => h.scope === 'full')) }; }) }; }),
    };
  }
  return out;
}

if (import.meta.url === `file://${process.argv[1]}` || process.argv[1]?.endsWith('budget-split.mjs')) {
  const hs = homesSplit(), out = buildSplit(hs);
  fs.writeFileSync(OUT, JSON.stringify(out, null, 1));
  // the model homes like a new one are read from (src/allocation.mjs), and its copy for other apps (aggregates only)
  const model = buildModel(hs.map((h) => ({ ...h, bhk: h.bhkG })), { made: out.made });
  fs.writeFileSync(MODEL, JSON.stringify(model));
  fs.mkdirSync(path.dirname(EXPORT), { recursive: true }); fs.writeFileSync(EXPORT, JSON.stringify(model, null, 1));
  const b = out.groups.both.bands.find((x) => x.from === 7e5).whole;
  console.log(JSON.stringify({ msg: 'budget split', file: path.relative(process.cwd(), OUT), homes: out.homes, whole: out.whole, at8L: { homes: b.homes, kitchen: b.share.kitchen.mean, bedrooms: b.share.bedrooms.mean, living: b.share.living.mean }, model: path.relative(process.cwd(), MODEL), cells: Object.fromEntries(Object.entries(model.cells).map(([k, v]) => [k, Object.keys(v).length])) }));
}
