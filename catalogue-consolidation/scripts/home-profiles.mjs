// Project Atom: what real homes of each kind spend and contain, from the cheapest to the most expensive (PD, 6 Dec 2026, to
// SpaceCraft: "build the outlier rules based on these numbers ... where 1 BHK rarely goes to 10.5, like in the actual
// thing ... see the min and the max: the smallest project, the cheapest project, and the most expensive project, and
// generally what they contain. If you're moving the budget ... bring that intelligence into the flow").
// Written by SpaceCraft's session beside budget-split.mjs (which it leaves as it is), on the same sources read-only: the
// year's R2P quotes (src/quotes.mjs), each home's order value, BHK, city and size (src/year.mjs), its scope
// (src/allocation.mjs), and each module's kind and fronts from Atom's module sets (.data/modules-*.json).
// For each kind of home (scope and BHK, then with its city where at least MIN homes): the spread of what they ordered
// (min, 5th, 10th, 25th, median, 75th, 90th, 95th percentile, max) and their size; and, in five budget tiers (the
// cheapest tenth, the next 15%, the middle half, the next 15%, the dearest tenth), what homes in each usually contain:
// the kitchen's runs, lofts, tall units, drawers, handleless and glass; wardrobes per bedroom and their run, sliding
// doors, lofts; the TV unit, crockery, foyer, puja, study, beds, bedside tables; a bathroom vanity; how many units.
// Plus the cheapest and the dearest full home of each BHK as they were (numbers only: no customer, quote or ID).
// Writes .data/export/home-profiles.json (aggregates; SpaceCraft's engine/room-budgets.mjs carries it). Read-only.
//   node --max-old-space-size=8000 scripts/home-profiles.mjs
import fs from 'node:fs';
import path from 'node:path';
import * as Q from '../src/quotes.mjs';
import { orderOf, readFacts, catNorm, subNorm } from '../src/year.mjs';
import { scopeOf, bhkOf, cityOf, BHKS, SCOPES, MIN } from '../src/allocation.mjs';

const DATA = path.resolve(import.meta.dirname, '../.data'), OUT = path.join(DATA, 'export/home-profiles.json');

// each module's kind (Base, Wall, Tall, Loft ...), its fronts and flags, from Atom's three module sets
const MOD = new Map();
for (const set of ['kitchen', 'wardrobes', 'other']) {
  try { for (const m of JSON.parse(fs.readFileSync(path.join(DATA, `modules-${set}.json`), 'utf8')).modules) MOD.set(m.id, { carcass: !!m.carcass, kind: m.kind, group: m.group, front: String(m.frontCombo ?? ''), name: String(m.name ?? ''), flags: m.flags ?? {} }); } catch { /* a set not built */ }
}
const drawerFront = (f, n) => /\d\.\d+\s*\+|\b\d\s*D\b|\d+D\+|drawer/i.test(f) || /drawer/i.test(n);
const golaFront = (m) => !!m.flags.gola || /gola|GLG|\bGP-|g[- ]?profile/i.test(m.front + ' ' + m.name);
const glassFront = (m) => !!m.flags.alu_frame || /alu|glass/i.test(m.front + ' ' + m.name);
const bedName = (n) => String(n ?? '').toLowerCase().replace(/copy of|final|\bd\s?\d\b|\bd\d/g, ' ').replace(/[^a-z0-9]+/g, ' ').trim() || 'bedroom';

const H = Q.homes(), I = Q.instances(), facts = readFacts(), home = new Map();
for (const h of H) {
  const f = facts.get(`${h.br}|${h.id}`) ?? [], fps = Number(f[8]), bhk = bhkOf(f[7]);
  home.set(h.hid, { br: h.br, bhk: bhk.label, bhkN: bhk.n, city: cityOf(f[5]), sqft: fps >= 300 && fps <= 6000 ? fps : null, order: orderOf(h, f).order,
    sp: 0, K: 0, L: 0, B: 0, O: 0, units: 0, beds: new Set(), base: 0, wall: 0, tall: 0, kLoft: 0, baseUnits: 0, drawerUnits: 0, gola: 0, kUnits: 0, glass: 0,
    wr: new Map(), sliding: 0, bedLoft: new Set(), has: new Set() });
}
const HAS = [['TV unit', /^Entertainment Unit$/], ['Crockery unit', /^Crockery Unit$/], ['Foyer unit', /Foyer Unit$/], ['Puja unit', /^Pooja Unit$/], ['Study unit', /Study Unit$/],
  ['Modular bed', /^Modular Beds$/], ['Bedside table', /^Bedside Table$/], ['Bar unit', /^Bar Unit$/], ['Room divider', /^Room Divider$/], ['Bathroom vanity', /Vanity Unit$/]];
for (let i = 0; i < I.n; i++) {
  const h = home.get(I.hid[i]); if (!h) continue;
  const v = I.sp[i], t = I.roomType[i], m = MOD.get(I.module[i]) ?? { kind: null, front: '', name: '', flags: {} }, cat = catNorm(I.category[i]), sub = subNorm(I.subcategory[i]).replace(/^Decko /, '');
  h.sp += v; h.units++;
  for (const [k, re] of HAS) if (re.test(sub)) h.has.add(k);
  if (t === 'Kitchen') {
    h.K += v; h.kUnits++;
    if (golaFront(m)) h.gola++;
    if (cat === 'Loft' || m.kind === 'Loft') h.kLoft++;
    else if (m.kind === 'Base' && m.carcass) { h.base += I.w[i]; h.baseUnits++; if (drawerFront(m.front, m.name)) h.drawerUnits++; }
    else if (m.kind === 'Wall' && m.carcass) { h.wall += I.w[i]; if (glassFront(m)) h.glass++; }
    else if (m.kind === 'Tall' && m.carcass) h.tall++;
  } else if (t === 'Livingroom') h.L += v;
  else if (t === 'Bedroom') {
    h.B += v; const bn = bedName(I.room[i]); h.beds.add(bn);
    if (cat === 'Loft') h.bedLoft.add(bn);
    if (cat === 'Wardrobe' && m.kind !== 'Loft') { if (m.kind === 'Base' && m.carcass) h.wr.set(bn, (h.wr.get(bn) ?? 0) + I.w[i]); if (/sliding/i.test(sub)) h.sliding++; }
  } else h.O += v;
}
const homes = [...home.values()].filter((h) => h.order != null && h.sp > 0).map((h) => {
  const beds = h.beds.size, wr = [...h.wr.values()].filter((w) => w > 0);
  return { bhk: h.bhk, city: h.city, sqft: h.sqft, order: h.order, scope: scopeOf({ K: h.K, L: h.L, B: h.B, beds, bhkN: h.bhkN }), units: h.units, beds,
    kitchen: h.K ? { baseRunM: h.base / 1000, wallRunM: h.wall / 1000, talls: h.tall, lofts: h.kLoft > 0, drawerShare: h.baseUnits ? h.drawerUnits / h.baseUnits : 0, handleless: h.gola > h.kUnits / 3, glass: h.glass > 0 } : null,
    bedrooms: beds ? { withWardrobe: wr.length / beds, wardrobeM: wr.length ? wr.reduce((a, w) => a + w, 0) / wr.length / 1000 : null, sliding: h.sliding > 0, lofts: h.bedLoft.size / beds } : null,
    has: [...h.has] };
});

// ---------- the numbers
const at = (s, p) => s[Math.min(s.length - 1, Math.max(0, Math.round(p * (s.length - 1))))];
const r = (x, d = 0) => (x == null || !Number.isFinite(x) ? null : Math.round(x * 10 ** d) / 10 ** d);
const sorted = (xs) => xs.filter((x) => x != null && Number.isFinite(x)).sort((a, b) => a - b);
const spread = (xs, d = 0) => { const s = sorted(xs); return s.length ? { n: s.length, min: r(s[0], d), p5: r(at(s, 0.05), d), p10: r(at(s, 0.1), d), p25: r(at(s, 0.25), d), median: r(at(s, 0.5), d), p75: r(at(s, 0.75), d), p90: r(at(s, 0.9), d), p95: r(at(s, 0.95), d), max: r(s.at(-1), d) } : null; };
const med = (xs, d = 0) => { const s = sorted(xs); return s.length ? r(at(s, 0.5), d) : null; };
const share = (G, f) => (G.length ? r(G.filter(f).length / G.length, 2) : null);
/** what a group of homes usually contains */
function contains(G) {
  const K = G.filter((h) => h.kitchen), B = G.filter((h) => h.bedrooms);
  return { homes: G.length, order: med(G.map((h) => h.order)), units: med(G.map((h) => h.units)), sqft: med(G.map((h) => h.sqft)),
    kitchen: K.length ? { baseRunM: med(K.map((h) => h.kitchen.baseRunM), 1), wallRunM: med(K.map((h) => h.kitchen.wallRunM), 1), talls: med(K.map((h) => h.kitchen.talls)), withTall: share(K, (h) => h.kitchen.talls > 0),
      withLofts: share(K, (h) => h.kitchen.lofts), drawerShare: med(K.map((h) => h.kitchen.drawerShare), 2), handleless: share(K, (h) => h.kitchen.handleless), glass: share(K, (h) => h.kitchen.glass) } : null,
    bedrooms: B.length ? { withWardrobe: med(B.map((h) => h.bedrooms.withWardrobe), 2), wardrobeM: med(B.map((h) => h.bedrooms.wardrobeM), 1), sliding: share(B, (h) => h.bedrooms.sliding), lofts: med(B.map((h) => h.bedrooms.lofts), 2) } : null,
    has: Object.fromEntries(HAS.map(([k]) => [k, share(G, (h) => h.has.includes(k))])) };
}
const one = (h) => h && ({ order: Math.round(h.order), sqft: h.sqft, city: h.city, units: h.units, beds: h.beds, kitchen: h.kitchen && { baseRunM: r(h.kitchen.baseRunM, 1), wallRunM: r(h.kitchen.wallRunM, 1), talls: h.kitchen.talls, lofts: h.kitchen.lofts, drawerShare: r(h.kitchen.drawerShare, 2), handleless: h.kitchen.handleless, glass: h.kitchen.glass },
  bedrooms: h.bedrooms && { withWardrobe: r(h.bedrooms.withWardrobe, 2), wardrobeM: r(h.bedrooms.wardrobeM, 1), sliding: h.bedrooms.sliding }, has: h.has });
const TIERS = [['cheapest', 0, 0.1, 'the cheapest tenth'], ['lean', 0.1, 0.25, 'the next 15%'], ['usual', 0.25, 0.75, 'the middle half'], ['rich', 0.75, 0.9, 'the next 15%'], ['dearest', 0.9, 1.0001, 'the dearest tenth']];
function kind(G) {
  const s = sorted(G.map((h) => h.order)), q = (p) => at(s, p);
  const tiers = TIERS.map(([id, a, b, says]) => { const lo = a ? q(a) : -Infinity, hi = b > 1 ? Infinity : q(b); return { id, says, from: a ? Math.round(lo) : null, to: b > 1 ? null : Math.round(hi), ...contains(G.filter((h) => h.order >= lo && h.order < hi)) }; });
  const byOrder = G.slice().sort((a, b) => a.order - b.order);
  return { homes: G.length, order: spread(G.map((h) => h.order)), sqft: spread(G.map((h) => h.sqft)), tiers, cheapest: one(byOrder[0]), dearest: one(byOrder.at(-1)) };
}
const kinds = {};
for (const [scope] of SCOPES) for (const bhk of BHKS) {
  const G = homes.filter((h) => h.scope === scope && h.bhk === bhk); if (G.length < MIN) continue;
  kinds[`scope=${scope}|bhk=${bhk}`] = kind(G);
  const cities = new Map(); for (const h of G) if (h.city) cities.set(h.city, (cities.get(h.city) ?? 0) + 1);
  for (const [c, n] of cities) if (n >= MIN) { const C = G.filter((h) => h.city === c); kinds[`scope=${scope}|bhk=${bhk}|city=${c}`] = { homes: C.length, order: spread(C.map((h) => h.order)), sqft: spread(C.map((h) => h.sqft)) }; }
}
for (const [scope] of SCOPES) { const G = homes.filter((h) => h.scope === scope); if (G.length >= MIN) kinds[`scope=${scope}`] = kind(G); }
const out = { made: new Date().toISOString(), min: MIN, homes: homes.length,
  rule: "last year's R2P homes (12 months to 28 Nov 2026) with a usable order value (after discount, modular woodwork and accessories, no services); a kind of home is its scope and BHK (and city where at least " + MIN + ' homes); tiers by the order value within that kind; "contains" is the median home of the tier, or the share of its homes with it; a kitchen is handleless when over a third of its units are Gola or G profile; drawers are the base units whose fronts carry drawers',
  tiers: TIERS.map(([id, a, b, says]) => ({ id, from: a, to: Math.min(b, 1), says })), kinds };
fs.mkdirSync(path.dirname(OUT), { recursive: true }); fs.writeFileSync(OUT, JSON.stringify(out));
console.log(`home profiles: ${homes.length} homes, ${Object.keys(kinds).length} kinds of home -> ${path.relative(process.cwd(), OUT)}`);
for (const bhk of BHKS) { const k = kinds[`scope=full|bhk=${bhk}`]; if (k) console.log(`  full ${bhk}: ${k.homes} homes, ₹${(k.order.min / 1e5).toFixed(1)}L / p5 ${(k.order.p5 / 1e5).toFixed(1)} / p25 ${(k.order.p25 / 1e5).toFixed(1)} / med ${(k.order.median / 1e5).toFixed(1)} / p75 ${(k.order.p75 / 1e5).toFixed(1)} / p95 ${(k.order.p95 / 1e5).toFixed(1)} / max ${(k.order.max / 1e5).toFixed(1)}L`); }
