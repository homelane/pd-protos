// Project Atom: what a home like this one spends, room by room (PD, 6 Dec 2026: "the scope of work is 2 BHK, 3 BHK, and so
// on, because that's super critical to further band at the correct levels ... a city mix ... homes in Bangalore would be
// bigger than homes in Bombay ... A general budget in Calcutta is much lower, and homes are also smaller ... The factors
// are: budget, scope of work ... the dimensions of the house ... put in some intelligence around this so that that's how
// it gets plugged into the system").
// Built from last year's R2P homes (scripts/budget-split.mjs homesSplit): each home's city, BHK, floor plan size, scope
// (the rooms it did), order value, its split by room, and its kitchen and wardrobe runs. A question is answered from the
// most specific group of homes like it that has at least MIN homes, dropping the least telling factor first; every answer
// says which homes it came from and how many. No imports, so another app (SpaceCraft) can carry this file as it is with
// the model it builds (aggregates only: no home, customer or quote is in it).
//   buildModel(homes) -> model          allocate(model, { city, bhk, sqft, scope, budget }) -> the answer

/** the fewest homes a group needs before it answers (an assumption: about the size where a median stops moving much) */
export const MIN = 30;
/** the scopes of work: which rooms a home did. "Full home" did every bedroom its BHK has (bedrooms counted by room name) */
export const SCOPES = [
  ['full', 'Full home', 'kitchen, living and every bedroom'],
  ['klb', 'Kitchen, living, some bedrooms', 'kitchen and living, fewer bedrooms than the BHK'],
  ['kb', 'Kitchen and bedrooms', 'no living room'],
  ['kl', 'Kitchen and living', 'no bedroom'],
  ['lb', 'Living and bedrooms', 'no kitchen'],
  ['k', 'Kitchen only', ''],
  ['b', 'Bedrooms only', ''],
  ['l', 'Living only', ''],
  ['o', 'Other rooms only', 'bathroom vanities and the like'],
];
const SCOPE = Object.fromEntries(SCOPES.map(([id, label]) => [id, label]));
const ROOMS = { full: 'klb', klb: 'klb', kb: 'kb', kl: 'kl', lb: 'lb', k: 'k', b: 'b', l: 'l', o: '' };
export const hasKitchen = (s) => ROOMS[s]?.includes('k') ?? false;
export const hasBedrooms = (s) => ROOMS[s]?.includes('b') ?? false;
/** a home's scope from what it spent in each room, the bedrooms it did and its BHK's bedrooms (null when not recorded) */
export function scopeOf({ K, L, B, beds, bhkN }) {
  const k = K > 0, l = L > 0, b = B > 0;
  if (k && l && b) return bhkN == null || beds >= bhkN ? 'full' : 'klb';
  return k && b ? 'kb' : k && l ? 'kl' : l && b ? 'lb' : k ? 'k' : b ? 'b' : l ? 'l' : 'o';
}
export const BHKS = ['1 BHK', '2 BHK', '3 BHK', '4 BHK or more'];
/** "2.5 BHK" is 2 bedrooms and a study; a villa and 5 BHK go with 4 or more */
export function bhkOf(raw) {
  const x = String(raw ?? '').trim().toLowerCase();
  if (/villa|> ?5/.test(x)) return { label: '4 BHK or more', n: 4 };
  const m = x.match(/^(\d)(\.5)?\s*(bhk)?$/); if (!m) return { label: null, n: null };
  const n = Math.max(1, Number(m[1])); return { label: BHKS[Math.min(n, 4) - 1], n };
}
export const BANDS = [[0, 4e5], [4e5, 6e5], [6e5, 7e5], [7e5, 9e5], [9e5, 10e5], [10e5, 12e5], [12e5, 15e5], [15e5, 20e5], [20e5, Infinity]];
export const SIZES = [[300, 700], [700, 1000], [1000, 1300], [1300, 1700], [1700, 2500], [2500, 6000]];
/** a kitchen's own spend (after discount) and a bedroom's, the bands its runs are read by */
export const KBANDS = [[0, 1.5e5], [1.5e5, 2.5e5], [2.5e5, 3.5e5], [3.5e5, 5e5], [5e5, 7e5], [7e5, Infinity]];
export const WBANDS = [[0, 0.75e5], [0.75e5, 1.25e5], [1.25e5, 1.75e5], [1.75e5, 2.5e5], [2.5e5, Infinity]];
const lakh = (v) => `₹${+(v / 1e5).toFixed(2)}L`;
export const bandLabel = ([a, b]) => (b === Infinity ? `${lakh(a)} and over` : a === 0 ? `under ${lakh(b)}` : `${lakh(a)} to ${lakh(b)}`);
export const sizeLabel = ([a, b]) => `${a.toLocaleString('en-IN')} to ${b.toLocaleString('en-IN')} sq ft`;
const inBand = (bands, v) => (v == null || !Number.isFinite(v) ? null : bands.findIndex(([a, b]) => v >= a && v < b));
const pick = (bands, v) => { const i = inBand(bands, v); return i == null || i < 0 ? null : i; };
const CITY_ALIAS = { bangalore: 'Bengaluru', bengaluru: 'Bengaluru', bombay: 'Mumbai', calcutta: 'Kolkata', 'new delhi': 'Delhi', gurgaon: 'Delhi', gurugram: 'Delhi', noida: 'Delhi', madras: 'Chennai', vizag: 'Visakhapatnam', mysuru: 'Mysore', cochin: 'Kochi', trivandrum: 'Trivandrum', thiruvananthapuram: 'Trivandrum' };
export function cityOf(raw) {
  const x = String(raw ?? '').trim(); if (!x) return null;
  return CITY_ALIAS[x.toLowerCase()] ?? x.toLowerCase().replace(/\b\w/g, (m) => m.toUpperCase());
}

// ---------- the groups each answer is read from, most specific first (the factor dropped first is the least telling one)
const CHAINS = {
  size: [['city', 'bhk'], ['bhk'], ['city'], []],
  budget: [['scope', 'bhk', 'city', 'size'], ['scope', 'bhk', 'city'], ['scope', 'bhk', 'size'], ['scope', 'bhk'], ['scope', 'city'], ['scope']],
  split: [['scope', 'bhk', 'band', 'city'], ['scope', 'bhk', 'band'], ['scope', 'band', 'city'], ['scope', 'band'], ['scope', 'bhk'], ['scope']],
  kitchen: [['city', 'size', 'kband'], ['size', 'kband'], ['city', 'kband'], ['kband'], ['size'], []],
  wardrobe: [['city', 'size', 'wband'], ['size', 'wband'], ['city', 'wband'], ['wband'], []],
};
const DIMS = ['scope', 'bhk', 'city', 'size', 'band', 'kband', 'wband'];
const keyOf = (dims, f) => { const parts = []; for (const d of DIMS) if (dims.includes(d)) { if (f[d] == null) return null; parts.push(`${d}=${f[d]}`); } return parts.join('|') || '*'; };
const at = (s, p) => s[Math.min(s.length - 1, Math.max(0, Math.round(p * (s.length - 1))))];
const r = (x, d = 0) => (x == null || !Number.isFinite(x) ? null : Math.round(x * 10 ** d) / 10 ** d);
const dist = (xs, d = 0) => { const s = xs.filter((x) => x != null && Number.isFinite(x)).sort((a, b) => a - b); return s.length ? { median: r(at(s, 0.5), d), p25: r(at(s, 0.25), d), p75: r(at(s, 0.75), d) } : null; };
const mean = (xs) => (xs.length ? xs.reduce((a, x) => a + x, 0) / xs.length : null);

/** the model from last year's homes (each: city, bhk, bhkN, sqft, scope, order, kitchen, bedrooms, living, other shares,
 *  kitchenRs, perBedroomRs, beds, baseRunM, wallRunM, talls, kitchenPerBaseM, wardrobePerBedM) */
export function buildModel(homes, { made = new Date().toISOString(), min = MIN } = {}) {
  const groups = Object.fromEntries(Object.keys(CHAINS).map((k) => [k, new Map()]));
  const add = (what, f, h) => { for (const dims of CHAINS[what]) { const k = keyOf(dims, f); if (k == null) continue; let g = groups[what].get(k); if (!g) groups[what].set(k, (g = [])); g.push(h); } };
  const cities = new Map();
  for (const h of homes) {
    const f = { scope: h.scope, bhk: h.bhk, city: h.city, size: pick(SIZES, h.sqft), band: pick(BANDS, h.order), kband: pick(KBANDS, h.kitchenRs), wband: pick(WBANDS, h.perBedroomRs) };
    if (h.city) cities.set(h.city, (cities.get(h.city) ?? 0) + 1);
    if (h.sqft) add('size', f, h);
    if (h.order) { add('budget', f, h); add('split', f, h); }
    if (h.baseRunM && h.kitchenRs) add('kitchen', f, h);
    if (h.wardrobePerBedM && h.perBedroomRs) add('wardrobe', f, h);
  }
  const STAT = {
    size: (G) => ({ sqft: dist(G.map((h) => h.sqft)) }),
    budget: (G) => ({ order: dist(G.map((h) => h.order)) }),
    split: (G) => ({ share: Object.fromEntries(['kitchen', 'bedrooms', 'living', 'other'].map((k) => [k, r(mean(G.map((h) => h[k])), 4)])), beds: dist(G.map((h) => h.beds)).median }),
    kitchen: (G) => ({ baseRunM: dist(G.map((h) => h.baseRunM), 2), wallRunM: dist(G.map((h) => h.wallRunM), 2), talls: dist(G.map((h) => h.talls)).median, rsPerBaseM: dist(G.map((h) => h.kitchenPerBaseM)) }),
    wardrobe: (G) => ({ perBedroomM: dist(G.map((h) => h.wardrobePerBedM), 2) }),
  };
  const cells = {};
  for (const [what, m] of Object.entries(groups)) { cells[what] = {}; for (const [k, G] of m) if (G.length >= min) cells[what][k] = { n: G.length, ...STAT[what](G) }; }
  return {
    made, min, version: 1,
    rule: 'last year\'s R2P homes (12 months to 28 Nov 2026, HomeLane and DesignCafe) with a usable order value; budget is the order value after discount (modular woodwork and accessories, no HDS services); each home\'s quote split by the room its modules were filed under and put on its order value; a group answers only with at least ' + min + ' homes',
    scopes: SCOPES, bhks: BHKS, bands: BANDS.map((b) => [b[0], b[1] === Infinity ? null : b[1]]), sizes: SIZES, kbands: KBANDS.map((b) => [b[0], b[1] === Infinity ? null : b[1]]), wbands: WBANDS.map((b) => [b[0], b[1] === Infinity ? null : b[1]]),
    cities: [...cities].sort((a, b) => b[1] - a[1]).map(([c, n]) => ({ city: c, homes: n })), chains: CHAINS, cells,
  };
}

const unInf = (bands) => bands.map(([a, b]) => [a, b == null ? Infinity : b]);
/** the plain words for a group: "3 BHK, full home, Bengaluru, 1,000 to 1,300 sq ft" */
function words(model, dims, f) {
  const say = { scope: () => SCOPE[f.scope], bhk: () => f.bhk, city: () => f.city, size: () => sizeLabel(model.sizes[f.size]), band: () => `budget ${bandLabel(unInf(model.bands)[f.band])}`, kband: () => `kitchen spend ${bandLabel(unInf(model.kbands)[f.kband])}`, wband: () => `spend per bedroom ${bandLabel(unInf(model.wbands)[f.wband])}` };
  return dims.length ? dims.map((d) => say[d]()).join(', ') : 'every home';
}
function lookup(model, what, f) {
  const chain = model.chains[what];
  for (let i = 0; i < chain.length; i++) { const k = keyOf(chain[i], f); if (k == null) continue; const c = model.cells[what][k]; if (c) return { ...c, basis: { homes: c.n, group: words(model, chain[i], f), dropped: chain[0].filter((d) => !chain[i].includes(d) && f[d] != null), exact: i === 0 } }; }
  return null;
}

/** what a home like this spends, room by room. Any input may be left out: the size and the budget are then read from homes
 *  like it. scope is one of SCOPES' ids or labels (default the full home); budget in rupees after discount; sqft the floor
 *  plan size. Every part of the answer says which homes it came from. */
export function allocate(model, q = {}) {
  const scope = SCOPES.find(([id, label]) => id === q.scope || label.toLowerCase() === String(q.scope ?? '').toLowerCase())?.[0] ?? 'full';
  const bhk = bhkOf(q.bhk), city = cityOf(q.city);
  const f = { scope, bhk: bhk.label, city: city && model.cities.some((c) => c.city === city) ? city : null };
  const out = { input: { scope, scopeLabel: SCOPE[scope], bhk: bhk.label, city, cityKnown: !!f.city, sqft: Number(q.sqft) > 0 ? Number(q.sqft) : null, budget: Number(q.budget) > 0 ? Number(q.budget) : null } };
  // the size: as given, else the median for homes like it
  const sz = lookup(model, 'size', f);
  out.size = out.input.sqft ? { sqft: out.input.sqft, given: true } : sz ? { sqft: sz.sqft.median, range: [sz.sqft.p25, sz.sqft.p75], given: false, basis: sz.basis } : null;
  f.size = pick(model.sizes, out.size?.sqft);
  // the budget: as given, else what homes like it ordered
  const bu = lookup(model, 'budget', f);
  out.budget = out.input.budget ? { rs: out.input.budget, given: true, usual: bu ? { median: bu.order.median, range: [bu.order.p25, bu.order.p75], basis: bu.basis } : null } : bu ? { rs: bu.order.median, range: [bu.order.p25, bu.order.p75], given: false, basis: bu.basis } : null;
  if (!out.budget) return { ...out, error: 'no homes like this one to read a budget from' };
  f.band = pick(unInf(model.bands), out.budget.rs);
  // the split, put on the budget
  const sp = lookup(model, 'split', f);
  if (!sp) return { ...out, error: 'no homes like this one to read a split from' };
  const beds = scope === 'full' && bhk.n ? bhk.n : hasBedrooms(scope) ? Math.max(1, sp.beds ?? 1) : 0;
  out.split = { basis: sp.basis, beds, rooms: Object.fromEntries(['kitchen', 'bedrooms', 'living', 'other'].map((k) => [k, { share: sp.share[k], rs: Math.round(out.budget.rs * sp.share[k]) }])) };
  out.split.perBedroomRs = beds ? Math.round(out.split.rooms.bedrooms.rs / beds) : null;
  // the kitchen's runs for that kitchen spend, and the wardrobe per bedroom for that bedroom spend
  if (hasKitchen(scope)) { f.kband = pick(unInf(model.kbands), out.split.rooms.kitchen.rs); const k = lookup(model, 'kitchen', f); out.kitchen = k ? { baseRunM: k.baseRunM, wallRunM: k.wallRunM, talls: k.talls, rsPerBaseM: k.rsPerBaseM, basis: k.basis } : null; }
  if (hasBedrooms(scope) && out.split.perBedroomRs) { f.wband = pick(unInf(model.wbands), out.split.perBedroomRs); const w = lookup(model, 'wardrobe', f); out.wardrobe = w ? { perBedroomM: w.perBedroomM, basis: w.basis } : null; }
  return out;
}
