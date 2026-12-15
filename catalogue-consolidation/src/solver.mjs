// Project Atom, the scenario solver (PD, 30 Nov 2026: "the simulation should be doable from first principles, so that I can
// actually change the rules, but the thresholds or the numbers for the rules ... should automatically change ... one rule
// set for both brands, but you can define if this rule is applicable to only HomeLane, only DesignCafe, or both").
// A ruleset is a list of rules; each rule has a kind, a list (one list, every list, or the lists outside the homes check),
// a brand (both, HomeLane or DesignCafe) and its numbers. Kinds:
//   check         the lists a home must be built from in full (the homes check)
//   goal          A (or A and B) lets at least this share of the brand's homes be built in full
//   volume        A (or A and B) carries at least this share of the list's units
//   threshold     an item goes in A (or B) when it meets any (or all) of: homes, units, share of homes, share of units
//   cap           A (or B) holds at most this many of the list's items
//   substitution  what stands in for an item: a lookalike within a closeness (laminates, prelam), a cabinet of the same
//                 family that fits the home's size (cabinets, across brands or not)
//   structure     boards: one board per grade and job (or thickness, or grade); the others in its group stand in
//   tail          an item past a volume line and under a homes line never holds a home back
//   depth         what a brand uses thinly (in its last share of units, or little in each home it is in) stays out of A
//                 and never holds that brand's homes back in A; it may still be in B (PD, 30 Nov 2026: "if something was
//                 used for just one tiny piece in 1,000 homes, that also should be a conscious call to drop for a
//                 catalogue A"). Both brands: each brand by its own use; an item stays out of A when every brand that
//                 uses it uses it thinly
//   gate          items of a stocking type (MSL, JIT, DRP, unknown, any) in fewer homes than a line stay out of A (or A
//                 and B); unlike depth, they still hold homes back (PD, 30 Nov 2026: "check for MSL and JIT and add that
//                 as a factor here")
//   size          what a brand's homes chose mostly in its larger orders (at least a share of the homes that chose it ordered
//                 so much or more, after discount, the category team's order buckets) stays out of A; it may be in B, and
//                 like a stock gate it still holds homes back (PD, 1 Dec 2026: order size per item as a factor)
// A threshold may also be held to a stocking type. The stocking type is SAP's purchasing group for the codes on the
// item's quote lines (HomeLane's SAP), else the category team's, else the catalogue's; for DesignCafe's own solve,
// DesignCafe's JIT and MSL tagging first (PD, 1 Dec 2026); unknown otherwise, never guessed.
// Order: pins, depth and gates (they keep items out), thresholds and volume (they put items in), the tail, the goals (the
// solver finds the fewest items that reach them, never taking out what the steps before put in), then caps. B is drawn
// from what A leaves. Reads .data/sim-base.json (src/simbase.mjs); keeps nothing. Every placement carries its reasons.
// The result also says how the catalogue sits on stock: A items bought just in time (to move to MSL), and the MSL stock
// held today for items outside A, counted code by code (a code an A item also uses is not released).
//   kits          what the room kits need (src/rooms.mjs: the constructions that hold most of a brand's kitchens, bedrooms
//                 and living rooms, their modules, front palettes, boards and handles) goes in A for that brand
//   ethos         a principle from the brands' Brand Key (src/ethos.mjs): one spec for the parts nobody sees, one make per
//                 function, A held, DesignCafe's Signature looks and space-saving pieces never below B
// Separate A, B and C for each brand (PD, 1 Dec 2026): solveBrands runs the ruleset once for each brand on that brand's
// own homes and use (a rule for both brands applies to each by its own numbers), then, with one spec on, puts the parts
// nobody sees in one shared catalogue and runs each brand again holding it, so every number is the brand's own.
import { PRINCIPLE_IDS, principle, isInvisible, isSignature, isSpace, makeOf, ONE_MAKE_FUNCTIONS } from './ethos.mjs';
export const KINDS = ['check', 'goal', 'volume', 'threshold', 'cap', 'substitution', 'structure', 'tail', 'depth', 'gate', 'kits', 'ethos', 'size'];
/** the order sizes an order-size rule may start at, in lakh (the category team's buckets: 4, 8, 12 and 16 lakh) */
export const SIZE_FROM = [4, 8, 12, 16];
export const BRANDS = ['both', 'HL', 'DC'];
export const STOCKS = ['any', 'MSL', 'JIT', 'DRP', 'unknown'];
const BRN = { HL: 'HomeLane', DC: 'DesignCafe' };
const fmt = (n) => Math.round(n).toLocaleString('en-IN');
const pct = (x) => `${Math.round(x * 1000) / 10}%`;

/** the platform's starting ruleset: homes first, as the simulations of 30 Nov 2026 ran it */
export function defaultRules() {
  let i = 0; const r = (o) => ({ id: `r${++i}`, on: true, brand: 'both', list: 'all', ...o });
  return [
    r({ kind: 'check', lists: ['boards', 'prelam', 'laminates', 'cabinets'] }),
    r({ kind: 'goal', tier: 'A', pct: 70, brand: 'HL' }), r({ kind: 'goal', tier: 'A', pct: 70, brand: 'DC' }),
    r({ kind: 'goal', tier: 'AB', pct: 90, brand: 'HL' }), r({ kind: 'goal', tier: 'AB', pct: 90, brand: 'DC' }),
    r({ kind: 'substitution', list: 'laminates', closeness: 8 }), r({ kind: 'substitution', list: 'prelam', closeness: 8 }),
    r({ kind: 'substitution', list: 'cabinets', crossBrand: true }),
    r({ kind: 'structure', list: 'boards', by: 'grade-job' }),
    r({ kind: 'tail', list: 'all', unitsPct: 3, homesPct: 1 }),
    r({ kind: 'threshold', tier: 'A', list: 'unchecked', unitsPct: 90, homesPct: 10, mode: 'any' }),
    r({ kind: 'threshold', tier: 'B', list: 'unchecked', unitsPct: 97, homesPct: 1, mode: 'any' }),
    r({ kind: 'depth', list: 'all', unitsPct: 10, perHome: null, mode: 'any', on: false }),
    r({ kind: 'gate', tier: 'A', list: 'all', stock: 'JIT', homes: 100, on: false }),
    // the Brand Key (PD, 1 Dec 2026): ethos and running with the minimum
    // the room kits (PD, 1 Dec 2026: "fabricating complete setups and then determining what goes into catalogue A from there")
    r({ kind: 'kits' }),
    r({ kind: 'ethos', principle: 'one-spec' }), r({ kind: 'ethos', principle: 'one-make', brand: 'HL' }), r({ kind: 'ethos', principle: 'held' }),
    r({ kind: 'ethos', principle: 'signature', brand: 'DC' }), r({ kind: 'ethos', principle: 'space', brand: 'DC' }),
    // order size (PD, 1 Dec 2026): what larger orders choose, kept to B; last so the ids before it keep theirs
    r({ kind: 'size', list: 'all', from: 12, pct: 60, homes: 20, on: false }),
  ];
}

const num = (v, at, { max, int } = {}) => { if (v == null || v === '') return null; const n = Number(v); if (!Number.isFinite(n) || n < 0 || (max != null && n > max) || (int && !Number.isInteger(n))) throw new Error(`${at}: a number, 0 or more${max != null ? `, at most ${max}` : ''}${int ? ', whole' : ''}`); return n; };
/** a ruleset, checked: known kinds, lists, brands and numbers in range */
export function checkRules(rules, lists) {
  if (!Array.isArray(rules) || rules.length > 200) throw new Error('rules: a list of at most 200');
  const L = new Set(lists), ids = new Set();
  return rules.map((x, i) => {
    const at = `rule ${i + 1}`; if (!x || !KINDS.includes(x.kind)) throw new Error(`${at}: kind one of ${KINDS.join(', ')}`);
    const id = String(x.id ?? `r${i + 1}`).slice(0, 40); if (ids.has(id)) throw new Error(`${at}: id ${id} twice`); ids.add(id);
    const brand = x.brand ?? 'both'; if (!BRANDS.includes(brand)) throw new Error(`${at}: brand both, HL or DC`);
    const list = x.list ?? 'all'; if (!(list === 'all' || list === 'unchecked' || L.has(list))) throw new Error(`${at}: list ${list} unknown`);
    const r = { id, kind: x.kind, on: x.on !== false, brand, list, note: x.note ? String(x.note).slice(0, 300) : undefined };
    if (x.kind === 'check') { if (!Array.isArray(x.lists) || x.lists.some((l) => !L.has(l))) throw new Error(`${at}: lists`); r.lists = [...new Set(x.lists)]; }
    if (['goal', 'volume'].includes(x.kind)) { if (!['A', 'AB'].includes(x.tier)) throw new Error(`${at}: tier A or AB`); r.tier = x.tier; r.pct = num(x.pct, `${at}.pct`, { max: 100 }) ?? 0; }
    if (['threshold', 'cap'].includes(x.kind)) { if (!['A', 'B'].includes(x.tier)) throw new Error(`${at}: tier A or B`); r.tier = x.tier; }
    if (x.kind === 'threshold') { for (const k of ['homes', 'units']) r[k] = num(x[k], `${at}.${k}`); for (const k of ['homesPct', 'unitsPct']) r[k] = num(x[k], `${at}.${k}`, { max: 100 }); r.mode = x.mode === 'all' ? 'all' : 'any'; }
    if (x.kind === 'cap') r.max = num(x.max, `${at}.max`, { int: true });
    if (x.kind === 'substitution') { r.closeness = num(x.closeness, `${at}.closeness`, { max: 15 }); r.crossBrand = x.crossBrand !== false; }
    if (x.kind === 'structure') { if (!['grade-job', 'grade-thickness', 'grade'].includes(x.by ?? 'grade-job')) throw new Error(`${at}: by grade-job, grade-thickness or grade`); r.by = x.by ?? 'grade-job'; }
    if (x.kind === 'threshold') { if (x.stock != null && !STOCKS.includes(x.stock)) throw new Error(`${at}: stock ${STOCKS.join(', ')}`); r.stock = x.stock ?? 'any'; }
    if (x.kind === 'depth') { r.unitsPct = num(x.unitsPct, `${at}.unitsPct`, { max: 100 }); r.perHome = num(x.perHome, `${at}.perHome`); r.mode = x.mode === 'all' ? 'all' : 'any'; }
    if (x.kind === 'gate') { if (!['A', 'AB'].includes(x.tier ?? 'A')) throw new Error(`${at}: tier A or AB`); r.tier = x.tier ?? 'A'; if (!STOCKS.includes(x.stock ?? 'JIT')) throw new Error(`${at}: stock ${STOCKS.join(', ')}`); r.stock = x.stock ?? 'JIT'; r.homes = num(x.homes, `${at}.homes`); r.homesPct = num(x.homesPct, `${at}.homesPct`, { max: 100 }); }
    if (x.kind === 'ethos') { if (!PRINCIPLE_IDS.includes(x.principle)) throw new Error(`${at}: principle one of ${PRINCIPLE_IDS.join(', ')}`); r.principle = x.principle; if (x.brand == null) r.brand = principle(x.principle).brand; }
    if (x.kind === 'size') { const f = Number(x.from ?? 16); if (!SIZE_FROM.includes(f)) throw new Error(`${at}: from one of ${SIZE_FROM.join(', ')} lakh`); r.from = f; r.pct = num(x.pct, `${at}.pct`, { max: 100 }) ?? 60; r.homes = num(x.homes, `${at}.homes`); }
    if (x.kind === 'tail') { r.unitsPct = num(x.unitsPct, `${at}.unitsPct`, { max: 100 }); r.homesPct = num(x.homesPct, `${at}.homesPct`, { max: 100 }); r.homes = num(x.homes, `${at}.homes`); }
    return r;
  });
}

/** solve a ruleset on the base: every item placed A, B or C (or the tail, or retired by a pin), with its reasons */
export function solve(base, rulesIn, pins = {}, opt = {}) {
  const LISTS = base.lists.map((l) => l.id), rules = checkRules(rulesIn, LISTS).filter((r) => r.on);
  const EL = base.elements, NE = EL.length, NB = { HL: base.homes.HL, DC: base.homes.DC };
  const check = new Set(rules.find((r) => r.kind === 'check')?.lists ?? []);
  const inList = (r, l) => r.list === 'all' || r.list === l || (r.list === 'unchecked' && !check.has(l));
  const H = (e, b) => (b === 'both' ? EL[e].homes.HL + EL[e].homes.DC : EL[e].homes[b]);
  const Uu = (e, b) => (b === 'both' ? EL[e].units.HL + EL[e].units.DC : EL[e].units[b]);
  const homesOf = (b) => (b === 'both' ? NB.HL + NB.DC : NB[b]);
  const why = Array.from({ length: NE }, () => []), tier = new Array(NE).fill(null), byList = new Map(LISTS.map((l) => [l, []]));
  EL.forEach((el, e) => byList.get(el.list).push(e));
  const share = new Map(); // a list's running total by brand: where each item starts
  const startsAt = (l, b) => { const k = `${l}|${b}`; if (!share.has(k)) { const es = [...byList.get(l)].sort((a, c) => Uu(c, b) - Uu(a, b)), tot = es.reduce((s, e) => s + Uu(e, b), 0); let run = 0; const m = new Map(); for (const e of es) { m.set(e, tot ? run / tot : 1); run += Uu(e, b); } share.set(k, { m, tot, order: es }); } return share.get(k); };
  // ---------- pins
  const pinOf = new Map(); for (const [k, p] of Object.entries(pins ?? {})) { const i = k.indexOf('|'), e = EL.findIndex((x) => x.list === k.slice(0, i) && x.key === k.slice(i + 1)); if (e >= 0) pinOf.set(e, p); }
  for (const [e, p] of pinOf) { tier[e] = p.tier === 'retire' ? 'X' : p.tier; why[e].push(p.label ? `${p.label}: ${p.reason}` : p.ethos ? `ethos (${p.ethos}): ${p.reason}` : `pinned ${p.tier === 'retire' ? 'to retire' : `to ${p.tier}`}${p.by ? ` by ${p.by}` : ''}${p.reason ? `: ${p.reason}` : ''}`); }
  const free = (e) => !pinOf.has(e);
  // ---------- stocking: SAP's purchasing group (or the team's, or the catalogue's); cabinets and parts are made, not stocked
  const stockOf = (e) => (EL[e].stock ? EL[e].stock.t ?? 'unknown' : 'made');
  const stockOk = (r, e) => !r.stock || r.stock === 'any' || r.stock === stockOf(e);
  // ---------- depth: what a brand uses thinly never holds its homes back in A; out of A when every brand using it does
  const thin = { HL: new Uint8Array(NE), DC: new Uint8Array(NE) };
  const qn = (x) => (x >= 10 ? fmt(x) : String(Math.round(x * 100) / 100));
  for (const r of rules.filter((x) => x.kind === 'depth')) for (const l of LISTS) if (inList(r, l)) for (const b of r.brand === 'both' ? ['HL', 'DC'] : [r.brand]) {
    const s = startsAt(l, b);
    for (const e of byList.get(l)) {
      const h = EL[e].homes[b]; if (!h || thin[b][e] || !free(e)) continue; const t = [], m = [];
      if (r.unitsPct != null) { const ok = s.m.get(e) >= 1 - r.unitsPct / 100 - 1e-9; t.push(ok); if (ok) m.push(`in its last ${r.unitsPct}% of units`); }
      if (r.perHome != null) { const per = EL[e].units[b] / h, ok = per < r.perHome; t.push(ok); if (ok) m.push(`${qn(per)} ${EL[e].unit ?? 'units'} a home, under ${r.perHome}`); }
      if (t.length && (r.mode === 'all' ? t.every(Boolean) : t.some(Boolean))) { thin[b][e] = 1; why[e].push(`depth (${r.id}): ${BRN[b]} uses it thinly (${m.join(' and ')}), so its ${BRN[b]} homes do not need it in A`); }
    }
  }
  const noA = new Uint8Array(NE);
  for (let e = 0; e < NE; e++) { const used = ['HL', 'DC'].filter((b) => EL[e].homes[b] > 0); if (free(e) && used.length && used.every((b) => thin[b][e])) { noA[e] = 1; why[e].push('so it stays out of A; it may be in B'); } }
  // ---------- gates: a stocking type in fewer homes than a line stays out of A (or A and B), and still holds homes back
  const gate = { A: new Uint8Array(NE), AB: new Uint8Array(NE) };
  for (const r of rules.filter((x) => x.kind === 'gate')) for (const l of LISTS) if (inList(r, l)) for (const e of byList.get(l)) {
    if (!free(e) || gate[r.tier][e] || !stockOk(r, e) || (r.brand !== 'both' && !EL[e].homes[r.brand])) continue;
    const h = H(e, r.brand), lo = r.homes != null && h < r.homes, lop = r.homesPct != null && h / (homesOf(r.brand) || 1) < r.homesPct / 100;
    if (lo || lop) { gate[r.tier][e] = 1; why[e].push(`gate (${r.id}): ${stockOf(e)}, in ${fmt(h)} ${r.brand === 'both' ? '' : `${BRN[r.brand]} `}homes, under ${lo ? fmt(r.homes) : `${r.homesPct}% of homes`}: kept out of ${r.tier === 'A' ? 'A' : 'A and B'}`); }
  }
  // ---------- order size: what a brand's homes chose mostly in larger orders stays out of A, and still holds homes back
  const big = new Uint8Array(NE);
  for (const r of rules.filter((x) => x.kind === 'size')) for (const l of LISTS) if (inList(r, l)) for (const e of byList.get(l)) {
    if (!free(e) || big[e] || !EL[e].ob) continue;
    const from = SIZE_FROM.indexOf(r.from) + 1; let n = 0, at = 0;
    for (const b of r.brand === 'both' ? ['HL', 'DC'] : [r.brand]) { if (!EL[e].homes[b]) continue; const v = EL[e].ob[b] ?? []; n += v.reduce((a, x) => a + x, 0); at += v.slice(from).reduce((a, x) => a + x, 0); }
    if (!n || (r.homes != null && n < r.homes) || at / n < r.pct / 100) continue;
    big[e] = 1; why[e].push(`order size (${r.id}): ${pct(at / n)} of the ${r.brand === 'both' ? '' : `${BRN[r.brand]} `}homes that chose it ordered ₹${r.from}L or more after discount, at least ${r.pct}%: kept out of A, it may be in B`);
  }
  const blockA = (e) => noA[e] || gate.A[e] || gate.AB[e] || big[e], blockB = (e) => gate.AB[e];
  const blocked = (T, e) => (T === 'A' ? blockA(e) : blockB(e));
  // ---------- thresholds and volume put items in (A, then B for what A leaves)
  const meets = (r, e) => { const t = [], m = [];
    if (r.homes != null) { const ok = H(e, r.brand) >= r.homes; t.push(ok); if (ok) m.push(`${fmt(H(e, r.brand))} ${r.brand === 'both' ? '' : `${r.brand} `}homes ≥ ${fmt(r.homes)}`); }
    if (r.homesPct != null) { const ok = H(e, r.brand) / (homesOf(r.brand) || 1) >= r.homesPct / 100; t.push(ok); if (ok) m.push(`in ${pct(H(e, r.brand) / (homesOf(r.brand) || 1))} of ${r.brand === 'both' ? '' : `${r.brand} `}homes ≥ ${r.homesPct}%`); }
    if (r.units != null) { const ok = Uu(e, r.brand) >= r.units; t.push(ok); if (ok) m.push(`${fmt(Uu(e, r.brand))} units ≥ ${fmt(r.units)}`); }
    if (r.unitsPct != null) { const s = startsAt(EL[e].list, r.brand), ok = Uu(e, r.brand) > 0 && s.m.get(e) < r.unitsPct / 100 - 1e-9; t.push(ok); if (ok) m.push(`inside the first ${r.unitsPct}% of units`); }
    return { ok: t.length > 0 && (r.mode === 'all' ? t.every(Boolean) : t.some(Boolean)), m }; };
  const putIn = (T, tierRules) => {
    for (const r of tierRules.filter((x) => x.kind === 'threshold' && x.tier === T)) for (const l of LISTS) if (inList(r, l)) for (const e of byList.get(l)) if (free(e) && !tier[e] && stockOk(r, e)) { const x = meets(r, e); if (x.ok) { if (blocked(T, e)) { why[e].push(`meets threshold ${r.id} for ${T}, kept out by the rules above`); continue; } tier[e] = T; why[e].push(`threshold (${r.id}): ${x.m.join('; ')}${r.stock && r.stock !== 'any' ? `; stocked ${r.stock}` : ''}`); } }
    for (const r of tierRules.filter((x) => x.kind === 'volume' && (x.tier === T || (T === 'B' && x.tier === 'AB')))) for (const l of LISTS) if (inList(r, l)) {
      const s = startsAt(l, r.brand); let run = 0; for (const e of s.order) { if (tier[e] === 'A' || (T === 'B' && tier[e] === 'B')) run += Uu(e, r.brand); }
      for (const e of s.order) { if (run / (s.tot || 1) >= r.pct / 100) break; if (free(e) && !tier[e] && !blocked(T, e)) { tier[e] = T; run += Uu(e, r.brand); why[e].push(`volume (${r.id}): ${T === 'A' ? 'A' : 'A and B'} carries ${r.pct}% of ${r.brand === 'both' ? '' : `${r.brand} `}units`); } }
    } };
  putIn('A', rules);
  // ---------- the tail: never holds a home back, placed C (tail) unless something above put it in
  const isTail = new Uint8Array(NE);
  for (const r of rules.filter((x) => x.kind === 'tail')) for (const l of LISTS) if (inList(r, l)) {
    const s = startsAt(l, r.brand);
    for (const e of byList.get(l)) { if (tier[e]) continue; const past = r.unitsPct == null || s.m.get(e) >= 1 - r.unitsPct / 100, few = (r.homesPct == null || H(e, r.brand) / (homesOf(r.brand) || 1) < r.homesPct / 100) && (r.homes == null || H(e, r.brand) < r.homes); if (past && few && (r.unitsPct != null || r.homesPct != null || r.homes != null)) { isTail[e] = 1; why[e].push(`tail (${r.id}): ${r.unitsPct != null ? `in the last ${r.unitsPct}% of units` : ''}${r.unitsPct != null && (r.homesPct != null || r.homes != null) ? ' and ' : ''}${r.homesPct != null ? `under ${r.homesPct}% of homes` : r.homes != null ? `under ${fmt(r.homes)} homes` : ''}`); } }
  }
  // ---------- what stands in for what
  const sub = (l) => rules.find((r) => r.kind === 'substitution' && r.list === l);
  const struct = rules.find((r) => r.kind === 'structure' && (r.list === 'boards' || r.list === 'all'));
  const cfgOf = (e) => { const el = EL[e]; return struct.by === 'grade' ? el.grade : struct.by === 'grade-thickness' ? `${el.grade} ${el.thickness} mm` : `${el.grade}, ${el.job}`; };
  const groups = new Map(); if (struct) for (const e of byList.get('boards') ?? []) (groups.get(cfgOf(e)) ?? groups.set(cfgOf(e), []).get(cfgOf(e))).push(e);
  const out = (e) => isTail[e] || tier[e] === 'X' || tier[e] === 'C';
  const candsOf = (need) => {
    const own = need[0], el = EL[own], c = out(own) ? [] : [own];
    if (need.length > 1) { const s = sub('cabinets'); if (s) for (const a of need[1]) if (!out(a) && (s.crossBrand || EL[a].brand === el.brand)) c.push(a); return c; }
    const s = sub(el.list); if (s && s.closeness != null && base.looks[own]) for (const [a, d] of base.looks[own]) { if (d > s.closeness) break; if (!out(a)) c.push(a); }
    if (el.list === 'boards' && struct) for (const a of groups.get(cfgOf(own)) ?? []) if (a !== own && !out(a)) c.push(a);
    return c;
  };
  // the homes check: each home's needs in the check lists; a tail need never holds a home back
  const NN = base.needs.length, inCheck = new Uint8Array(NN), cand = new Array(NN), tailNeed = new Uint8Array(NN);
  base.needs.forEach((n, i) => { if (!check.has(EL[n[0]].list)) return; inCheck[i] = 1; if (isTail[n[0]]) { tailNeed[i] = 1; return; } cand[i] = candsOf(n); });
  const homes = base.homeNeeds.map(([br, ns]) => ({ br, ns: ns.filter((n) => inCheck[n] && !tailNeed[n]), tails: ns.filter((n) => tailNeed[n]) }));
  // for A, what a home's brand uses thinly is like the tail: it never holds the home back
  const thinNeed = (n, br) => thin[br][base.needs[n][0]] === 1;
  const homesA = rules.some((r) => r.kind === 'depth') ? homes.map((h) => ({ br: h.br, ns: h.ns.filter((n) => !thinNeed(n, h.br)), tails: [...h.tails, ...h.ns.filter((n) => thinNeed(n, h.br))] })) : homes;
  const brIx = (b) => (b === 'HL' ? 0 : 1), TOT = [NB.HL, NB.DC];
  // ---------- the peel: from every item that may be in the tier, take out the one whose loss unserves fewest homes, while
  // every goal still holds; never what is locked in
  function peel(goals, mayHave, locked, hs) {
    const alive = new Uint8Array(NE); for (let e = 0; e < NE; e++) if (mayHave(e)) alive[e] = 1;
    const needsOf = Array.from({ length: NE }, () => []), aliveN = new Int32Array(NN), sole = new Int32Array(NN).fill(-1), needHomes = Array.from({ length: NN }, () => []);
    hs.forEach((h, hi) => { for (const n of h.ns) needHomes[n].push(hi); });
    for (let n = 0; n < NN; n++) { if (!cand[n] || !needHomes[n].length) continue; let c = 0, s = -1; for (const e of cand[n]) { needsOf[e].push(n); if (alive[e]) { c++; s = e; } } aliveN[n] = c; if (c === 1) sole[n] = s; }
    const served = new Uint8Array(hs.length), srv = [0, 0], dead = new Uint16Array(hs.length);
    hs.forEach((h, hi) => { for (const n of h.ns) if (aliveN[n] === 0) dead[hi]++; if (!dead[hi]) { served[hi] = 1; srv[brIx(h.br)]++; } });
    const pair = new Map(), loss = [new Int32Array(NE), new Int32Array(NE)];
    const inc = (hi, c) => { const k = hi * 8192 + c, v = (pair.get(k) ?? 0) + 1; pair.set(k, v); if (v === 1) loss[brIx(hs[hi].br)][c]++; };
    const dec = (hi, c) => { const k = hi * 8192 + c, v = pair.get(k) - 1; if (v) pair.set(k, v); else { pair.delete(k); loss[brIx(hs[hi].br)][c]--; } };
    for (let n = 0; n < NN; n++) if (aliveN[n] === 1) for (const hi of needHomes[n]) if (served[hi]) inc(hi, sole[n]);
    const shareAfter = (g, e) => { const l0 = e >= 0 ? loss[0][e] : 0, l1 = e >= 0 ? loss[1][e] : 0; return g.brand === 'HL' ? (srv[0] - l0) / (TOT[0] || 1) : g.brand === 'DC' ? (srv[1] - l1) / (TOT[1] || 1) : (srv[0] + srv[1] - l0 - l1) / ((TOT[0] + TOT[1]) || 1); };
    const ok = (e) => goals.every((g) => shareAfter(g, e) >= g.pct / 100);
    const order = [];
    if (goals.length) for (;;) {
      let best = -1, bl = Infinity; for (let e = 0; e < NE; e++) if (alive[e] && !locked(e) && check.has(EL[e].list)) { const l = loss[0][e] + loss[1][e]; if (l < bl || (l === bl && Uu(e, 'both') < Uu(best, 'both'))) { bl = l; best = e; } }
      if (best < 0 || !ok(best)) break;
      alive[best] = 0; order.push(best);
      for (const n of needsOf[best]) { aliveN[n]--;
        if (aliveN[n] === 0) { for (const hi of needHomes[n]) { if (served[hi]) { dec(hi, best); served[hi] = 0; srv[brIx(hs[hi].br)]--; for (const n2 of hs[hi].ns) if (n2 !== n && aliveN[n2] === 1) dec(hi, sole[n2]); } dead[hi]++; } }
        else if (aliveN[n] === 1) { let s = -1; for (const c of cand[n]) if (alive[c]) { s = c; break; } sole[n] = s; for (const hi of needHomes[n]) if (served[hi]) inc(hi, s); } }
    }
    // what each kept item holds up: the homes that would go if it alone went
    const holds = new Map(); for (let e = 0; e < NE; e++) if (alive[e] && check.has(EL[e].list)) holds.set(e, loss[0][e] + loss[1][e]);
    return { alive, holds, reached: goals.map((g) => ({ ...g, share: shareAfter(g, -1) })) };
  }
  const goals = (T) => rules.filter((r) => r.kind === 'goal' && r.tier === T).map((r) => ({ id: r.id, brand: r.brand, pct: r.pct }));
  // A: what may be in A is everything not pinned elsewhere, not the tail; locked are the pins and what thresholds and volume put in
  const gA = goals('A');
  if (gA.length) {
    const pA = peel(gA, (e) => !out(e) && tier[e] !== 'B' && !blockA(e), (e) => tier[e] === 'A', homesA);
    for (let e = 0; e < NE; e++) if (check.has(EL[e].list) && pA.alive[e] && !tier[e]) { tier[e] = 'A'; why[e].push(`goal: needed for ${gA.map((g) => `${g.pct}% of ${g.brand === 'both' ? 'all' : g.brand} homes`).join(', ')} in full${pA.holds.get(e) ? `; alone it holds up ${fmt(pA.holds.get(e))} homes` : ''}`); }
  }
  const caps = (T) => { for (const r of rules.filter((x) => x.kind === 'cap' && x.tier === T && x.max != null)) for (const l of LISTS) if (inList(r, l)) {
    const inT = byList.get(l).filter((e) => tier[e] === T && free(e) && (r.brand === 'both' || EL[e].homes[r.brand] > 0)).sort((a, c) => H(c, r.brand) - H(a, r.brand));
    for (const e of inT.slice(r.max)) { tier[e] = T === 'A' ? null : null; why[e].push(`past ${T}'s cap of ${fmt(r.max)} (${r.id})`); } } };
  caps('A');
  // ---------- ethos, one make per function: in each hardware function the brand's main make in A stays, the others go to B
  for (const r of rules.filter((x) => x.kind === 'ethos' && x.principle === 'one-make')) for (const b of opt.brand ? [opt.brand] : r.brand === 'both' ? ['HL', 'DC'] : [r.brand]) for (const f of ONE_MAKE_FUNCTIONS) {
    const es = (byList.get('hardware') ?? []).filter((e) => EL[e].sub === f && tier[e] === 'A' && free(e) && EL[e].homes[b] > 0), by = new Map();
    for (const e of es) { const m = makeOf(EL[e], b); if (m) by.set(m, (by.get(m) ?? 0) + EL[e].homes[b]); }
    if (by.size < 2) continue; const main = [...by].sort((x, y) => y[1] - x[1])[0][0];
    for (const e of es) { const m = makeOf(EL[e], b); if (m && m !== main) { tier[e] = 'B'; why[e].push(`ethos (${r.id}, one make per function): ${main} is ${BRN[b]}'s make for ${f.toLowerCase()} in A, so this ${m} item moves to B`); } }
  }
  putIn('B', rules);
  const gB = goals('AB');
  if (gB.length) {
    const pB = peel(gB, (e) => !out(e) && (tier[e] === 'A' || tier[e] === 'B' || (!tier[e] && !blockB(e))), (e) => tier[e] === 'A' || tier[e] === 'B', homes);
    for (let e = 0; e < NE; e++) if (check.has(EL[e].list) && pB.alive[e] && !tier[e]) { tier[e] = 'B'; why[e].push(`goal: needed for ${gB.map((g) => `${g.pct}% of ${g.brand === 'both' ? 'all' : g.brand} homes`).join(', ')} in full with A and B`); }
  }
  caps('B');
  // ---------- ethos, what a brand protects: never below B (DesignCafe's Signature looks, its space-saving pieces)
  for (const r of rules.filter((x) => x.kind === 'ethos' && (x.principle === 'signature' || x.principle === 'space'))) {
    const test = r.principle === 'signature' ? isSignature : isSpace, bs = opt.brand ? [opt.brand] : r.brand === 'both' ? ['HL', 'DC'] : [r.brand];
    for (let e = 0; e < NE; e++) { if (!free(e) || tier[e] === 'A' || tier[e] === 'B' || !bs.some((b) => EL[e].homes[b] > 0) || !inList(r, EL[e].list) || !test(EL[e])) continue; tier[e] = 'B'; isTail[e] = 0; why[e].push(`ethos (${r.id}): ${principle(r.principle).line} Kept in B`); }
  }
  for (let e = 0; e < NE; e++) if (!tier[e]) tier[e] = isTail[e] ? 'T' : 'C';
  // in a brand's own run, what that brand never used and nothing placed is not in its catalogue at all
  if (opt.brand) for (let e = 0; e < NE; e++) if ((tier[e] === 'C' || tier[e] === 'T') && !(EL[e].homes.HL + EL[e].homes.DC) && free(e)) tier[e] = '-';
  // ---------- the homes check at the result, and what stands in for each item not in the catalogue
  const has = (T) => (e) => (T === 'A' ? tier[e] === 'A' : tier[e] === 'A' || tier[e] === 'B');
  // judgement: a served home with a tail (or, for A, a thin) item that nothing in the tier stands in for
  const served = (T, hs) => { const r = { HL: 0, DC: 0, judge: { HL: 0, DC: 0 } }; for (const h of hs) { if (h.ns.every((n) => cand[n]?.some(has(T)))) { r[h.br]++; if (h.tails.some((n) => !(cand[n] ?? candsOf([base.needs[n][0], ...(base.needs[n].length > 1 ? [base.needs[n][1]] : [])])).some(has(T)))) r.judge[h.br]++; } } return r; };
  const SA = served('A', homesA), SAB = served('AB', homes);
  const coveredBy = new Map();
  base.needs.forEach((n, i) => { if (!cand[i]) return; const own = n[0]; if (tier[own] === 'A' || tier[own] === 'B' || coveredBy.has(own)) return; const c = cand[i].find((x) => x !== own && (tier[x] === 'A' || tier[x] === 'B')); if (c != null) coveredBy.set(own, c); });
  for (const [e, c] of coveredBy) why[e].push(`stood in for by ${EL[c].name} (${tier[c]})`);
  // ---------- each list: counts, shares, and the numbers the rules came to
  const lists = base.lists.map((L) => {
    const es = byList.get(L.id).filter((e) => tier[e] !== '-'), t = { A: [], B: [], C: [], T: [], X: [] }; for (const e of es) t[tier[e]].push(e);
    const u = (xs, b = 'both') => xs.reduce((s, e) => s + Uu(e, b), 0), tot = u(es) || 1, v = (xs) => xs.reduce((s, e) => s + EL[e].value, 0), vt = v(es) || 1;
    const min = (xs, f) => (xs.length ? Math.min(...xs.map(f)) : null);
    return { id: L.id, label: L.label, unit: L.unit, inCheck: check.has(L.id), items: es.length, A: t.A.length, B: t.B.length, C: t.C.length, tail: t.T.length, retired: t.X.length,
      held: { depth: es.filter((e) => noA[e] && !isTail[e]).length, gate: es.filter((e) => (gate.A[e] || gate.AB[e]) && !isTail[e]).length, size: es.filter((e) => big[e] && !isTail[e]).length },
      unitsA: u(t.A) / tot, unitsAB: (u(t.A) + u(t.B)) / tot, valueA: v(t.A) / vt, valueAB: (v(t.A) + v(t.B)) / vt,
      derived: { A: { minHomes: min(t.A, (e) => H(e, 'both')), minHomesHL: min(t.A.filter((e) => EL[e].homes.HL), (e) => EL[e].homes.HL), minHomesDC: min(t.A.filter((e) => EL[e].homes.DC), (e) => EL[e].homes.DC), minUnits: min(t.A, (e) => Uu(e, 'both')) }, B: { minHomes: min(t.B, (e) => H(e, 'both')), minUnits: min(t.B, (e) => Uu(e, 'both')) } },
      configs: L.id === 'boards' && struct ? [...groups.entries()].map(([g, xs]) => ({ group: g, items: xs.length, A: xs.filter((e) => tier[e] === 'A').length, homes: xs.reduce((s, e) => s + H(e, 'both'), 0) })).sort((a, b) => b.homes - a.homes) : undefined };
  });
  const stocking = stockingOf(base, (e) => tier[e]);
  const goalsOut = rules.filter((r) => r.kind === 'goal').map((r) => { const S = r.tier === 'A' ? SA : SAB, got = r.brand === 'both' ? (S.HL + S.DC) / ((NB.HL + NB.DC) || 1) : S[r.brand] / (NB[r.brand] || 1); return { id: r.id, tier: r.tier, brand: r.brand, pct: r.pct, got, met: got >= r.pct / 100 - 1e-9 }; });
  return {
    rules, check: [...check], homes: NB,
    served: { A: { HL: SA.HL, DC: SA.DC, judge: SA.judge }, AB: { HL: SAB.HL, DC: SAB.DC, judge: SAB.judge } }, goals: goalsOut, lists, stocking,
    placements: EL.map((el, e) => ({ e, t: tier[e], why: why[e] })),
    totals: { A: tier.filter((t) => t === 'A').length, B: tier.filter((t) => t === 'B').length, C: tier.filter((t) => t === 'C').length, tail: tier.filter((t) => t === 'T').length, retired: tier.filter((t) => t === 'X').length },
  };
}

/** stocking at a result: the A items bought just in time, and the MSL stock held today for items outside A, code by code
 *  (a code any A item uses is not released). tierAt(e) is the item's best tier across the brands, or '-'. With tierOf(e, b),
 *  each brand by its own A and its own stocking (DesignCafe's tagging first): an item moves to MSL for the brand whose A
 *  it is in and which buys it just in time; DesignCafe's MSL items outside its A are counted (its file carries no value) */
export function stockingOf(base, tierAt, tierOf = null) {
  const EL = base.elements, tier = EL.map((_, e) => tierAt(e)), H = (e, b) => (b === 'both' ? EL[e].homes.HL + EL[e].homes.DC : EL[e].homes[b]);
  if (!base.codes) return null;
  const by = {}; for (const t of 'ABCTX') by[t] = { MSL: 0, JIT: 0, DRP: 0, unknown: 0 };
  const best = new Map(), RK = 'ABCTX';
  EL.forEach((el, e) => { if (!el.stock || !by[tier[e]]) return; const k0 = el.stock.t ?? 'unknown'; by[tier[e]][k0] = (by[tier[e]][k0] ?? 0) + 1; for (const c of el.sap ?? []) { const k = RK.indexOf(tier[e]); if (!best.has(c) || k < best.get(c)) best.set(c, k); } });
  const rel = { B: 0, C: 0, sharedA: 0 }; for (const [c, k] of best) { const x = base.codes[c]; if (x[1] !== 'MSL') continue; if (k === 0) continue; rel[k === 1 ? 'B' : 'C'] += x[3]; }
  const item = (e) => ({ list: EL[e].list, key: EL[e].key, name: EL[e].name, sub: EL[e].sub ?? null, t: tier[e], homes: EL[e].homes, units: EL[e].units, unit: EL[e].unit ?? null, src: EL[e].stock.src, stockValue: EL[e].stock.value, held: Math.round((EL[e].sap ?? []).reduce((a, c) => a + (base.codes[c][1] === 'MSL' && best.get(c) !== 0 ? base.codes[c][3] : 0), 0)) });
  const es = EL.map((_, e) => e).filter((e) => EL[e].stock && tier[e] !== '-');
  if (!tierOf) {
    const toMSL = es.filter((e) => tier[e] === 'A' && EL[e].stock.t === 'JIT').sort((a, c) => H(c, 'HL') - H(a, 'HL') || H(c, 'both') - H(a, 'both'));
    const release = es.filter((e) => tier[e] !== 'A' && EL[e].stock.t === 'MSL').map(item).sort((a, c) => c.held - a.held || (c.homes.HL - a.homes.HL));
    const unknownA = es.filter((e) => tier[e] === 'A' && !EL[e].stock.t);
    return { source: base.stock, by, toMSL: { n: toMSL.length, items: toMSL.slice(0, 300).map(item) }, release: { n: release.length, valueB: Math.round(rel.B), valueC: Math.round(rel.C), items: release.slice(0, 300) }, unknownA: { n: unknownA.length, hl: unknownA.filter((e) => EL[e].homes.HL > 0).length } };
  }
  const typeOf = (e, b) => (b === 'DC' ? EL[e].stockDC?.t ?? EL[e].stock.t : EL[e].stock.t), inA = (e, b) => EL[e].homes[b] > 0 && tierOf(e, b) === 'A';
  const moveFor = (e) => ['HL', 'DC'].filter((b) => inA(e, b) && typeOf(e, b) === 'JIT');
  const toMSL = es.filter((e) => moveFor(e).length).sort((a, c) => H(c, 'HL') - H(a, 'HL') || H(c, 'both') - H(a, 'both'));
  const release = es.filter((e) => tier[e] !== 'A' && EL[e].stock.t === 'MSL').map(item).sort((a, c) => c.held - a.held || (c.homes.HL - a.homes.HL));
  const dcRelease = es.filter((e) => EL[e].homes.DC > 0 && EL[e].stockDC?.t === 'MSL' && tierOf(e, 'DC') !== 'A');
  const unknownA = { HL: es.filter((e) => inA(e, 'HL') && !typeOf(e, 'HL')), DC: es.filter((e) => inA(e, 'DC') && !typeOf(e, 'DC')) };
  const itemB = (e) => ({ ...item(e), for: moveFor(e), stockDC: EL[e].stockDC ?? null });
  return { source: base.stock, sourceDC: base.stockDC ?? null, by, toMSL: { n: toMSL.length, hl: toMSL.filter((e) => moveFor(e).includes('HL')).length, dc: toMSL.filter((e) => moveFor(e).includes('DC')).length, both: toMSL.filter((e) => moveFor(e).length === 2).length, items: toMSL.slice(0, 300).map(itemB) },
    release: { n: release.length, valueB: Math.round(rel.B), valueC: Math.round(rel.C), items: release.slice(0, 300), dc: { n: dcRelease.length, noMovement: dcRelease.filter((e) => /no movement|very high/i.test(EL[e].stockDC?.health ?? '')).length, items: dcRelease.sort((a, c) => H(c, 'DC') - H(a, 'DC')).slice(0, 300).map(itemB) } },
    unknownA: { n: new Set([...unknownA.HL, ...unknownA.DC]).size, hl: unknownA.HL.length, dc: unknownA.DC.length } };
}

/** a brand's view of the base: the other brand's homes, use and value taken out */
export function brandView(base, b) {
  const z = (o) => ({ HL: b === 'HL' ? o.HL : 0, DC: b === 'DC' ? o.DC : 0 });
  // DesignCafe's solve stocks an item by DesignCafe's own tagging where it has one, else as before
  const stockFor = (el) => (b === 'DC' && el.stock && el.stockDC?.t ? { ...el.stock, t: el.stockDC.t, src: 'dc', health: el.stockDC.health } : el.stock);
  return { ...base, homes: z(base.homes), elements: base.elements.map((el) => ({ ...el, homes: z(el.homes), units: z(el.units), value: el.vb ? el.vb[b] : el.value, stock: stockFor(el) })), homeNeeds: base.homeNeeds.filter(([br]) => br === b) };
}
const RANK = 'ABCTX';
/** separate A, B and C for each brand (PD, 1 Dec 2026), the parts nobody sees one catalogue for both when one spec is on */
export function solveBrands(base, rulesIn, pins = {}) {
  const LISTS = base.lists.map((l) => l.id), all = checkRules(rulesIn, LISTS), on = all.filter((r) => r.on), EL = base.elements;
  const oneSpec = on.find((r) => r.kind === 'ethos' && r.principle === 'one-spec'), held = on.find((r) => r.kind === 'ethos' && r.principle === 'held');
  const rulesFor = (b) => all.filter((r) => r.brand === 'both' || r.brand === b);
  // a pin is for one brand ("HL:list|key", or a brand on the pin) or both ("list|key"); a person's pin wins over one spec
  const pinsFor = (b, extra = {}) => { const o = { ...extra }; for (const [k, p] of Object.entries(pins ?? {})) { const m = /^(HL|DC):(.*)$/.exec(k); if (m) { if (m[1] === b) o[m[2]] = p; } else if (!p.brand || p.brand === 'both' || p.brand === b) o[k] = p; } return o; };
  const V = { HL: brandView(base, 'HL'), DC: brandView(base, 'DC') }, uses = (e, b) => EL[e].homes[b] > 0;
  // the room kits: what the brand's most common rooms are built from goes in A (base.kitNeeds, from src/rooms.mjs)
  const kitRule = on.find((r) => r.kind === 'kits'), keyIx = new Map(EL.map((el, e) => [`${el.list}|${el.key}`, e]));
  const kitPins = (b) => { const o = {}; if (!kitRule || (kitRule.brand !== 'both' && kitRule.brand !== b)) return o; for (const [k, tags] of Object.entries(base.kitNeeds?.[b] ?? {})) if (keyIx.has(k)) o[k] = { tier: 'A', label: `room kits (${kitRule.id})`, reason: `${BRN[b]}'s ${tags.join('; ')} kit needs it` }; return o; };
  let R = { HL: solve(V.HL, rulesFor('HL'), pinsFor('HL', kitPins('HL')), { brand: 'HL' }), DC: solve(V.DC, rulesFor('DC'), pinsFor('DC', kitPins('DC')), { brand: 'DC' }) };
  // one spec: the parts nobody sees take the best tier either brand gives them, and each brand runs again holding it
  const shared = new Map();
  if (oneSpec) {
    EL.forEach((el, e) => { if (!isInvisible(el)) return; const ts = ['HL', 'DC'].map((b) => R[b].placements[e].t).filter((t) => RANK.includes(t)); if (ts.length) shared.set(e, ts.sort((x, y) => RANK.indexOf(x) - RANK.indexOf(y))[0]); });
    const extra = (b) => { const o = {}; for (const [e, t] of shared) { if ((t !== 'A' && t !== 'B') || !uses(e, b) || R[b].placements[e].t === t) continue; const other = b === 'HL' ? 'DesignCafe' : 'HomeLane'; o[`${EL[e].list}|${EL[e].key}`] = { tier: t, ethos: oneSpec.id, reason: `one spec for both brands (Brand Key: invisible parts); ${other}'s catalogue needs it in ${t}` }; } return o; };
    R = { HL: solve(V.HL, rulesFor('HL'), pinsFor('HL', { ...extra('HL'), ...kitPins('HL') }), { brand: 'HL' }), DC: solve(V.DC, rulesFor('DC'), pinsFor('DC', { ...extra('DC'), ...kitPins('DC') }), { brand: 'DC' }) };
    for (const e of shared.keys()) { const ts = ['HL', 'DC'].map((b) => R[b].placements[e].t).filter((t) => RANK.includes(t)); if (ts.length) shared.set(e, ts.sort((x, y) => RANK.indexOf(x) - RANK.indexOf(y))[0]); }
  }
  // the shared core is in both brands' catalogues, whichever brand used it
  const tierOf = (e, b) => { if (shared.has(e)) return shared.get(e); const t = R[b].placements[e].t; return t === '-' ? null : t; };
  const whyOf = (e, b) => { const t = R[b].placements[e].t; if (shared.has(e) && (t === '-' || !uses(e, b))) return [`ethos (${oneSpec.id}): one spec for both brands (Brand Key: invisible parts); ${b === 'HL' ? 'DesignCafe' : 'HomeLane'} uses it, so it is in ${shared.get(e)} for both`]; return tierOf(e, b) ? R[b].placements[e].why : []; };
  // each brand's lists and totals counted again with the shared core in them (units, shares and homes stay the brand's own)
  for (const b of ['HL', 'DC']) {
    const tot = { A: 0, B: 0, C: 0, tail: 0, retired: 0 }, K = { A: 'A', B: 'B', C: 'C', T: 'tail', X: 'retired' };
    R[b].lists = R[b].lists.map((L) => { const c = { A: 0, B: 0, C: 0, T: 0, X: 0 }; let items = 0; EL.forEach((el, e) => { if (el.list !== L.id) return; const t = tierOf(e, b); if (!t) return; items++; c[t]++; tot[K[t]]++; }); return { ...L, items, A: c.A, B: c.B, C: c.C, tail: c.T, retired: c.X }; });
    R[b].totals = tot;
  }
  const best = (e) => { const ts = ['HL', 'DC'].map((b) => tierOf(e, b)).filter(Boolean); return shared.get(e) ?? (ts.length ? ts.sort((x, y) => RANK.indexOf(x) - RANK.indexOf(y))[0] : '-'); };
  const stocking = stockingOf(base, best, tierOf);
  if (stocking) { const tag = (x) => { const e = EL.findIndex((el) => el.list === x.list && el.key === x.key); return { ...x, HL: e >= 0 ? tierOf(e, 'HL') : null, DC: e >= 0 ? tierOf(e, 'DC') : null }; }; stocking.toMSL.items = stocking.toMSL.items.map(tag); stocking.release.items = stocking.release.items.map(tag); if (stocking.release.dc) stocking.release.dc.items = stocking.release.dc.items.map(tag); stocking.held = !!held; }
  // the shared catalogue, list by list
  const sharedLists = oneSpec ? LISTS.map((l) => { const es = [...shared.keys()].filter((e) => EL[e].list === l); if (!es.length) return null; const c = { A: 0, B: 0, C: 0, T: 0, X: 0 }; for (const e of es) c[shared.get(e)]++; return { id: l, label: base.lists.find((x) => x.id === l).label, items: es.length, ...c }; }).filter(Boolean) : [];
  const brand = (b) => ({ served: R[b].served.A[b] != null ? { A: { n: R[b].served.A[b], judge: R[b].served.A.judge[b] }, AB: { n: R[b].served.AB[b], judge: R[b].served.AB.judge[b] } } : null, goals: R[b].goals.map((g) => ({ ...g, brand: b })), lists: R[b].lists, totals: R[b].totals, homes: base.homes[b] });
  return {
    rules: all, check: R.HL.check, homes: base.homes,
    brands: { HL: brand('HL'), DC: brand('DC') },
    shared: { on: !!oneSpec, items: shared.size, lists: sharedLists },
    stocking,
    placements: EL.map((el, e) => ({ e, HL: tierOf(e, 'HL'), DC: tierOf(e, 'DC'), shared: shared.get(e) ?? null, why: { HL: whyOf(e, 'HL'), DC: whyOf(e, 'DC') } })),
  };
}
