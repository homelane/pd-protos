// Project Atom: catalogue A, B and C on the year's R2P quotes, at lines a person sets (PD, 30 Nov 2026: "based on last
// year's consumption, set thresholds on what can go into A, B and C. I want to be able to enter numbers like the number of
// projects, the number of units used ... or a percentage ... for each kind of material, I should be able to cap ... not
// just a percentage, but also the number of projects per se").
// Every list (boards, prelam, laminates, fronts, edge bands, hardware, handles, glass, cabinets, parts cut to the site)
// carries its own lines for A and for B. A line is any of: a number of homes, a number of units, a share of the list's
// units (an item inside that share of the running total, most used first), a share of homes; met all together or any one;
// and a cap on how many items the tier holds (most homes first; the rest fall to the next tier). Homes count both brands
// together, or in either brand on its own. B is drawn from what A leaves; C is the rest. Reads .data/year.json and
// .data/year-coverage.json (npm run year); keeps nothing.
import { coverage } from './coverage.mjs';

export const YEAR_LISTS = [
  ['boards', 'Boards'], ['prelam', 'Prelam boards'], ['laminates', 'Laminates and finishes'], ['fronts', 'Acrylic, membrane, PU and other fronts'],
  ['edgebands', 'Edge bands'], ['hardware', 'Hardware and accessories'], ['handles', 'Handles'], ['glass', 'Glass and legs'],
  ['cabinets', 'Cabinets'], ['parts', 'Parts cut to the site'],
];
/** the lists in the homes check unless a person picks others: what a home is built from, custom work left out */
export const HOMES_CHECK = ['boards', 'prelam', 'laminates', 'cabinets'];
const T0 = { homes: null, units: null, unitsPct: null, homesPct: null, cap: null, mode: 'any' };
/** the platform's lines, as Utilisation's: A inside 90% of the units or in 10% of homes; B inside 97% or in 1% of homes */
export const PLATFORM = { A: { ...T0, unitsPct: 90, homesPct: 10 }, B: { ...T0, unitsPct: 97, homesPct: 1 }, brand: 'both' };
export const platformLines = () => Object.fromEntries(YEAR_LISTS.map(([id]) => [id, structuredClone(PLATFORM)]));

const NUMS = ['homes', 'units', 'unitsPct', 'homesPct', 'cap'];
/** one tier's line, checked: each number blank or 0 and over (shares 0 to 100, the cap a whole number), all or any */
function checkTier(t, at) {
  const o = { ...T0 };
  for (const k of NUMS) { const v = t?.[k]; if (v == null || v === '') continue; const n = Number(v); if (!Number.isFinite(n) || n < 0 || (/Pct$/.test(k) && n > 100) || (k === 'cap' && !Number.isInteger(n))) throw new Error(`${at}.${k}: a number, 0 or more${/Pct$/.test(k) ? ', at most 100' : ''}${k === 'cap' ? ', whole' : ''}`); o[k] = n; }
  if (t?.mode != null) { if (!['any', 'all'].includes(t.mode)) throw new Error(`${at}.mode: any or all`); o.mode = t.mode; }
  return o;
}
/** every list's lines, checked; a list not given takes the platform's */
export function checkLines(x = {}) {
  if (x == null || typeof x !== 'object') throw new Error('lines: an object by list');
  for (const k of Object.keys(x)) if (!YEAR_LISTS.some(([id]) => id === k)) throw new Error(`lines: no list ${k}`);
  return Object.fromEntries(YEAR_LISTS.map(([id]) => {
    const l = x[id]; if (l == null) return [id, structuredClone(PLATFORM)];
    const brand = l.brand ?? 'both'; if (!['both', 'either'].includes(brand)) throw new Error(`${id}.brand: both or either`);
    return [id, { A: checkTier(l.A, `${id}.A`), B: checkTier(l.B, `${id}.B`), brand }];
  }));
}

/** a list's items from the year: key, name, homes by brand, units in the list's unit, value */
export function listItems(Y, id) {
  if (id === 'cabinets' || id === 'parts') return Y.modules.filter((m) => !!m.part === (id === 'parts')).map((m) => ({ key: String(m.id), name: m.code, sub: [m.name, m.cat, m.sub].filter(Boolean).join(' · '), homes: m.homes, units: m.pieces, unit: 'pieces', value: m.value, module: m.id, has3d: m.has3d }));
  return Y.materials.filter((x) => x.cat === id).map((x) => ({ key: x.key, name: x.name, sub: x.sub, homes: x.homes, units: x.qty, unit: x.unit, value: x.value, pic: x.pic, hex: x.hex, top: x.mods?.[0]?.[0] ?? null }));
}

const fmt = (n) => Math.round(n).toLocaleString('en-IN');
/** A, B or C for each item of one list at its lines, and why */
export function categoriseYear(items, L, homes) {
  const byUnits = [...items].sort((a, b) => b.units - a.units || (b.homes.HL + b.homes.DC) - (a.homes.HL + a.homes.DC));
  const tot = byUnits.reduce((a, x) => a + x.units, 0), startsAt = new Map(); let run = 0;
  for (const x of byUnits) { startsAt.set(x.key, tot ? run / tot : 1); run += x.units; }
  const h = (x) => x.homes.HL + x.homes.DC;
  const meets = (x, T) => {
    const met = [], tests = [];
    if (T.homes != null) { const ok = L.brand === 'either' ? Math.max(x.homes.HL, x.homes.DC) >= T.homes : h(x) >= T.homes; tests.push(ok); if (ok) met.push(`${L.brand === 'either' ? 'in one brand, ' : ''}${fmt(L.brand === 'either' ? Math.max(x.homes.HL, x.homes.DC) : h(x))} homes, at least ${fmt(T.homes)}`); }
    if (T.homesPct != null) { const p = T.homesPct / 100, ok = L.brand === 'either' ? x.homes.HL / (homes.HL || 1) >= p || x.homes.DC / (homes.DC || 1) >= p : h(x) / (homes.all || 1) >= p; tests.push(ok); if (ok) met.push(`in ${T.homesPct}% of ${L.brand === 'either' ? 'a brand\'s' : ''} homes or more`.replace('  ', ' ')); }
    if (T.units != null) { const ok = x.units >= T.units; tests.push(ok); if (ok) met.push(`${fmt(x.units)} units, at least ${fmt(T.units)}`); }
    if (T.unitsPct != null) { const ok = x.units > 0 && startsAt.get(x.key) < T.unitsPct / 100 - 1e-9; tests.push(ok); if (ok) met.push(`inside the first ${T.unitsPct}% of the list's units`); }
    return { ok: tests.length > 0 && (T.mode === 'all' ? tests.every(Boolean) : tests.some(Boolean)), met };
  };
  const out = new Map(), over = new Map(); let left = [...items];
  for (const tier of ['A', 'B']) {
    const T = L[tier], q = []; const rest = [];
    for (const x of left) { const m = meets(x, T); if (m.ok) q.push([x, m.met]); else rest.push(x); }
    q.sort((a, b) => h(b[0]) - h(a[0]) || b[0].units - a[0].units);
    const keep = T.cap != null ? q.slice(0, T.cap) : q, overflow = T.cap != null ? q.slice(T.cap) : [];
    for (const [x, met] of keep) out.set(x.key, { c: tier, why: met });
    for (const [x] of overflow) { rest.push(x); over.set(x.key, `past ${tier}'s cap of ${fmt(T.cap)}`); }
    left = rest;
  }
  for (const x of left) out.set(x.key, { c: 'C', why: over.has(x.key) ? [over.get(x.key)] : [] });
  return { cats: out, startsAt, total: tot };
}

/** every list at its lines, and the homes the catalogue serves in full over the lists a person picks */
export function yearLines(Y, cov, lines, include = HOMES_CHECK) {
  const L = checkLines(lines), homes = Y.overview.homes, cats = {}, lists = [];
  for (const [id, label] of YEAR_LISTS) {
    const items = listItems(Y, id), r = categoriseYear(items, L[id], homes); cats[id] = r.cats;
    const t = { A: { n: 0, units: 0, value: 0 }, B: { n: 0, units: 0, value: 0 }, C: { n: 0, units: 0, value: 0 } };
    for (const x of items) { const c = r.cats.get(x.key).c; t[c].n++; t[c].units += x.units; t[c].value += x.value; }
    const units = r.total || 1, value = items.reduce((a, x) => a + x.value, 0) || 1, unit = items.find((x) => x.unit)?.unit ?? null;
    lists.push({ id, label, unit, items: items.length, A: t.A.n, B: t.B.n, C: t.C.n, unitsA: t.A.units / units, unitsAB: (t.A.units + t.B.units) / units, valueA: t.A.value / value, valueAB: (t.A.value + t.B.value) / value, inCheck: include.includes(id) });
  }
  // the homes check, both brands and each brand, over the lists picked
  const pick = cov.lists.map((l, i) => [l, i]).filter(([l]) => include.includes(l));
  const sub = (br) => ({ lists: pick.map(([l]) => l), keys: Object.fromEntries(pick.map(([l]) => [l, cov.keys[l]])), projects: cov.projects.filter((p) => !br || p[0] === br).map((p) => [p[0], ...pick.map(([, i]) => p[i + 1])]) });
  const check = pick.length ? { both: coverage(sub(null), cats), HL: coverage(sub('HL'), cats), DC: coverage(sub('DC'), cats) } : null;
  return { lines: L, lists, check, include, cats };
}
