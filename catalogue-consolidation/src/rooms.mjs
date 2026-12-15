// Project Atom: the room library (PD, 1 Dec 2026: "if we did, whatever, 10, 8,000 kitchens last year, I want to be able to
// say that these were our most prominent kitchen constructions. That includes the module, the colour finish, material,
// everything, for, say, this size of this particular region or city ... we are able to basically construct a visual 3D of
// a kitchen ... We're essentially fabricating complete setups and then determining what goes into catalogue A from there").
// Every kitchen, bedroom and living room on last year's R2P quotes (.data/quotes) as a construction:
//   kitchen   its base run (the widths of its base cabinets added up), its shape from its corner cabinets (none: straight
//             or parallel, one: L, two or more: U), wall units, tall units
//   bedroom   its wardrobe: hinged or sliding, its width added up, a loft or not
//   living    its TV unit's width, wall units or not
// For each brand, room type and scope (every city together; each region; each city where the brand had 400 homes or more)
// the constructions most rooms share, each with what it is built from: the modules (in how many of its rooms), the main
// front finishes (decorative laminates, acrylic, membrane and PU: never carcass or liner), two-tone pairs, the carcass board,
// the handle, and the real room closest to its core, which the page draws in 3D. A kit is the construction's modules in
// 5% of its rooms or more and its five main fronts; its fit is how many of the construction's rooms the kit builds exactly
// (every cabinet in the kit), near (every cabinet in the kit or a cabinet of its family in the kit), one or two cabinets
// short, or more, and with a front in its palette (or a lookalike within closeness 8). Utility rooms are kept apart. Kitchen shape is read from corner cabinets: a parallel kitchen has
// none and reads as straight. The example of an L or U kitchen carries the wall each cabinet is on (wallsOf), for the 3D.
// No customer is named: a room is its modules. Values and costs are not read.
//   npm run rooms   (after npm run simbase)   writes .data/rooms.json
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import * as Q from './quotes.mjs';
import { keyIndex, catOf } from './r2p.mjs';

const ROOT = path.resolve(import.meta.dirname, '..'), DATA = path.join(ROOT, '.data');
const read = (f, d = null) => { try { return JSON.parse(fs.readFileSync(path.join(DATA, f), 'utf8')); } catch { return d; } };
const catNorm = (c) => { const x = String(c ?? '').replace(/^D-/, '').replace(/-(DC|QP)$/, '').trim(); return x === 'Storio' ? 'Wardrobe' : x || 'Other'; };
const subNorm = (s) => String(s ?? '').replace(/-(DC|QP)$/, '').replace(/\s*\[Do not use\]\s*/i, '').trim() || 'Other';
const cityNorm = (c) => { const x = String(c ?? '').trim(); if (!x) return null; const t = x.toLowerCase(); return t === 'delhi' || t === 'new delhi' ? 'Delhi' : t === 'bangalore' ? 'Bengaluru' : x.replace(/\b\w/g, (m) => m.toUpperCase()); };
/** cities to regions (where a city has too few homes of a brand to stand alone) */
export const REGIONS = {
  South: ['Bengaluru', 'Hyderabad', 'Chennai', 'Coimbatore', 'Visakhapatnam', 'Kochi', 'Mysore', 'Madurai', 'Trichy', 'Salem', 'Trivandrum', 'Mangalore', 'Shimoga', 'Nagercoil', 'Thrissur', 'Belagavi', 'Warangal', 'Tirupati'],
  West: ['Pune', 'Mumbai', 'Ahmedabad', 'Nagpur', 'Nashik', 'Indore', 'Surat', 'Panaji', 'Vadodara', 'Raipur', 'Chhattisgarh', 'Bhilai'],
  North: ['Delhi', 'Lucknow', 'Jaipur', 'Chandigarh', 'Srinagar'],
  East: ['Kolkata', 'Ranchi', 'Bhubaneswar', 'Patna', 'Guwahati', 'Dimapur', 'Siliguri'],
};
const REGION_OF = new Map(Object.entries(REGIONS).flatMap(([r, cs]) => cs.map((c) => [c, r])));
export const CITY_MIN = 400, KIT_MIN = 0.05, CORE_MIN = 0.4, PALETTE = 5, LOOK_CLOSE = 8, TYPES_MAX = 8;
export const ROOM_TYPES = [['Kitchen', 'Kitchen'], ['Bedroom', 'Bedroom'], ['Livingroom', 'Living']];
const BANDS = { Kitchen: [[1200, 'under 1.2 m'], [3000, '1.2 to 3 m'], [4500, '3 to 4.5 m'], [6000, '4.5 to 6 m'], [8000, '6 to 8 m'], [Infinity, '8 m and over']], Bedroom: [[1200, 'under 1.2 m'], [1800, '1.2 to 1.8 m'], [2400, '1.8 to 2.4 m'], [Infinity, '2.4 m and over']], Living: [[1500, 'under 1.5 m'], [2400, '1.5 to 2.4 m'], [Infinity, '2.4 m and over']] };
const bandOf = (rt, w) => BANDS[rt].find(([lim]) => w < lim)[1];
const median = (xs) => { if (!xs.length) return null; const s = [...xs].sort((a, b) => a - b); return s[s.length >> 1]; };
const top = (m, n) => [...m.entries()].sort((a, b) => b[1] - a[1]).slice(0, n);

export function buildRooms() {
  const base = read('sim-base.json'); if (!base) throw new Error('no simulator base: npm run simbase first');
  const H = Q.homes(), I = Q.instances(), K = Q.keys(), MODS = Q.modules();
  const EL = base.elements, elIx = new Map(EL.map((e, i) => [`${e.list}|${e.key}`, i]));
  // each home: brand and city
  const factsF = path.join(DATA, 'quotes/homes-facts.txt');
  const facts = new Map(fs.existsSync(factsF) ? fs.readFileSync(factsF, 'utf8').split('\n').map((l) => { const f = l.split('^'); return [`${f[0]}|${f[1]}`, f]; }) : []);
  const home = new Map(H.map((h) => [h.hid, { br: h.br, city: cityNorm(facts.get(`${h.br}|${h.id}`)?.[5]) }]));
  // the modules: carcass or a part, from the three sets Atom reads; the quote's own name and description
  const info = new Map(); for (const set of ['kitchen', 'wardrobes', 'other']) for (const m of read(`modules-${set}.json`, { modules: [] }).modules) info.set(m.id, m);
  const ym = new Map((read('year.json', { modules: [] }).modules ?? []).map((m) => [m.id, m]));
  const isPart = (id) => { const m = info.get(id); return m ? !m.carcass : !!ym.get(id)?.part; };
  // each quote key to its element in the simulator's base, as src/simbase.mjs folds them
  const inputs = read('inputs.json'), atom = read('atom.json', { items: {} }), idx = keyIndex(inputs, atom);
  const rk = new Map((read('modules-use/r2p-keys.json', { keys: [] }).keys).map((k) => [`${k.br}|${k.mk}`, k]));
  const elOfKid = new Int32Array(K.length + 2).fill(-1);
  for (const k of K) { const r = rk.get(`${k.br}|${k.mk}`) ?? { cls: k.cls, mk: k.mk }; const m = idx.get(k.mk) ?? null, cat = catOf(r, m); if (cat === 'services') continue; const e = elIx.get(`${cat}|${m ? m.item : `${cat}|${k.mk}`}`); if (e != null) elOfKid[k.kid] = e; }
  const isFront = (el) => el.list === 'fronts' || (el.list === 'laminates' && (/^team:dec:/.test(el.key) || /^(Decorative|dec\b)/i.test(el.sub ?? '')));
  const isCarLam = (el) => el.list === 'laminates' && (/^team:car:/.test(el.key) || /^(Carcass and liner|car\b)/i.test(el.sub ?? ''));
  // ---------- every room
  const rooms = new Map(), RT = new Map(ROOM_TYPES);
  for (let i = 0; i < I.n; i++) {
    const rt = RT.get(I.roomType[i]); if (!rt) continue; const h = home.get(I.hid[i]); if (!h) continue;
    const k = `${I.hid[i]}|${I.room[i]}`; let r = rooms.get(k);
    if (!r) rooms.set(k, (r = { br: h.br, rt, room: I.room[i], city: h.city, cab: [], part: new Set(), fronts: new Map(), boards: new Map(), handles: new Map(), car: new Map(), ins: [] }));
    const mod = I.module[i]; if (mod < 0) continue; r.ins.push(i);
    if (isPart(mod)) r.part.add(mod); else r.cab.push({ mod, w: Math.round(I.w[i]), d: Math.round(I.d[i]), h: Math.round(I.h[i]), v: I.verticality[i], cat: catNorm(I.category[i]), sub: subNorm(I.subcategory[i]), pos: I.position[i], iid: I.iid[i], ki: i });
    for (const kid of I.kids[i]) { const e = elOfKid[kid]; if (e < 0) continue; const el = EL[e], m = isFront(el) ? r.fronts : el.list === 'boards' ? r.boards : el.list === 'handles' ? r.handles : isCarLam(el) ? r.car : null; if (m) m.set(e, (m.get(e) ?? 0) + 1); }
  }
  const corner = (mod) => /corner/i.test(`${MODS.get(mod)?.name ?? ''} ${MODS.get(mod)?.description ?? ''}`);
  // what a quote line is made of, as element keys (list|key), for the room check
  const keyOf = (e) => `${EL[e].list}|${EL[e].key}`;
  const elsOf = (ins) => [...new Set(ins.flatMap((i) => [...I.kids[i]].map((k) => elOfKid[k]).filter((e) => e >= 0)))];
  // a kitchen on its walls (PD, 1 Dec 2026: "Draw the kitchens as L and U shapes in 3D"), in quote order: each corner cabinet
  // on the floor turns the run onto the next wall, once for an L and twice for a U. A blind corner whose blind side is on its
  // right ends its wall; any other corner cabinet starts the next one. Wall units and lofts follow their own corner units
  // when they have one fewer than the walls; otherwise they fill each wall in order, up to its floor run
  const orderOf = (r) => [...r.cab].sort((a, b) => String(a.pos).localeCompare(String(b.pos), 'en', { numeric: true }) || a.iid - b.iid);
  const WANT = { 'L-shaped': 2, 'U-shaped': 3 };
  const wallsOf = (r, cabs) => {
    const want = WANT[r.shape] ?? 1, leg = new Map(), at = new Map();
    if (want === 1) return { n: 1, want, leg, at };
    const split = (xs, max) => {
      const ws = [[]];
      for (const c of xs) {
        const cn = corner(c.mod), end = cn && /right/i.test(MODS.get(c.mod)?.name ?? '');
        if (cn && !end && ws.at(-1).length && ws.length < max) ws.push([]);
        ws.at(-1).push(c); if (cn) at.set(c, end ? 'end' : 'start');
        if (end && ws.length < max) ws.push([]);
      }
      if (!ws.at(-1).length) ws.pop();
      return ws;
    };
    const floor = split(cabs.filter((c) => c.v !== 'Wall'), want), n = floor.length, runs = floor.map((ws) => ws.reduce((s, c) => s + c.w, 0));
    floor.forEach((ws, k) => ws.forEach((c) => leg.set(c, k)));
    const hang = (xs) => {
      if (n > 1 && xs.filter((c) => corner(c.mod)).length === n - 1) { split(xs, n).forEach((ws, k) => ws.forEach((c) => leg.set(c, k))); return; }
      let k = 0, run = 0;
      for (const c of xs) { if (k < n - 1 && run + c.w > runs[k] + 150) { k++; run = 0; } leg.set(c, k); run += c.w; }
    };
    hang(cabs.filter((c) => c.v === 'Wall' && c.cat !== 'Loft')); hang(cabs.filter((c) => c.v === 'Wall' && c.cat === 'Loft'));
    return { n, want, leg, at };
  };
  // ---------- each room's construction
  for (const r of rooms.values()) {
    const sum = (f) => r.cab.filter(f).reduce((s, c) => s + c.w, 0);
    if (r.rt === 'Kitchen') {
      const base = r.cab.filter((c) => c.v === 'Base'), n = base.filter((c) => corner(c.mod)).length;
      r.size = sum((c) => c.v === 'Base'); r.shape = /utility|wash|dry/i.test(r.room) ? 'Utility' : n === 0 ? 'Straight or parallel' : n === 1 ? 'L-shaped' : 'U-shaped';
      r.type = r.cab.length ? `${r.shape}, base run ${bandOf('Kitchen', r.size)}` : null; r.wall = r.cab.some((c) => c.v === 'Wall'); r.tall = r.cab.some((c) => c.v === 'Tall');
    } else if (r.rt === 'Bedroom') {
      const w = r.cab.filter((c) => c.cat === 'Wardrobe'); r.size = w.reduce((s, c) => s + c.w, 0); r.sliding = w.some((c) => /sliding/i.test(c.sub)); r.loft = r.cab.some((c) => c.cat === 'Loft');
      r.type = w.length ? `${r.sliding ? 'Sliding' : 'Hinged'} wardrobe, ${bandOf('Bedroom', r.size)}` : null;
    } else {
      const tv = r.cab.filter((c) => c.cat === 'Storage' && /entertainment/i.test(c.sub)); r.size = tv.reduce((s, c) => s + c.w, 0); r.wall = r.cab.some((c) => c.v === 'Wall');
      r.type = tv.length ? `TV unit, ${bandOf('Living', r.size)}` : null;
    }
    const f = top(r.fronts, 2); r.front = f[0]?.[0] ?? null; r.front2 = f[1] && f[1][1] >= 2 ? f[1][0] : null;
    r.board = top(r.boards, 1)[0]?.[0] ?? null; r.handle = top(r.handles, 1)[0]?.[0] ?? null; r.carLam = top(r.car, 1)[0]?.[0] ?? null;
  }
  // ---------- scopes: every city together, each region, each city with enough of the brand's homes
  const homesIn = new Map(); for (const h of home.values()) if (h.city) homesIn.set(`${h.br}|${h.city}`, (homesIn.get(`${h.br}|${h.city}`) ?? 0) + 1);
  const scopesOf = (r) => { const s = ['All']; const reg = REGION_OF.get(r.city); if (reg) s.push(`Region: ${reg}`); if (r.city && (homesIn.get(`${r.br}|${r.city}`) ?? 0) >= CITY_MIN) s.push(`City: ${r.city}`); return s; };
  const elInfo = (e) => (e == null ? null : { list: EL[e].list, key: EL[e].key, name: EL[e].name, sub: EL[e].sub ?? null, hex: EL[e].hex ?? null, pic: EL[e].pic ?? null });
  const famOf = (mod) => EL[elIx.get(`cabinets|${mod}`)]?.family ?? null;
  const modInfo = (mod) => ({ id: mod, code: MODS.get(mod)?.name ?? String(mod), name: MODS.get(mod)?.description ?? '', part: isPart(mod), has3d: fs.existsSync(path.resolve(ROOT, '../Module Analytics Alterego/.data/deconstruct', `${mod}.json`)) });
  const looks = base.looks ?? {}, near = (a, b) => a === b || (looks[a] ?? []).some(([x, d]) => x === b && d <= LOOK_CLOSE);
  const groups = new Map();
  for (const r of rooms.values()) for (const s of scopesOf(r)) { const g = `${r.br}|${r.rt}|${s}`; (groups.get(g) ?? groups.set(g, []).get(g)).push(r); }
  const out = { made: new Date().toISOString(), window: Q.quotesMeta()?.made ?? null, rule: { cityMin: CITY_MIN, kitMin: KIT_MIN, coreMin: CORE_MIN, palette: PALETTE, lookClose: LOOK_CLOSE, typesMax: TYPES_MAX }, regions: REGIONS, scopes: {}, library: {} };
  for (const [g, rs] of groups) {
    const [br, rt, scope] = g.split('|'); (out.scopes[`${br}|${rt}`] ??= []).push({ scope, rooms: rs.length });
    const typed = rs.filter((r) => r.type), byType = new Map(); for (const r of typed) (byType.get(r.type) ?? byType.set(r.type, []).get(r.type)).push(r);
    const kinds = [...byType.entries()].sort((a, b) => b[1].length - a[1].length).slice(0, TYPES_MAX).filter(([, xs]) => xs.length >= Math.max(5, 0.02 * typed.length));
    // the room type's own palette in this scope: each room's main front, two-tone pairs
    const fr = new Map(), pr = new Map(); let wf = 0, two = 0; for (const r of rs) { if (r.front == null) continue; wf++; fr.set(r.front, (fr.get(r.front) ?? 0) + 1); if (r.front2 != null) { two++; const k = [r.front, r.front2].sort((a, b) => a - b).join(','); pr.set(k, (pr.get(k) ?? 0) + 1); } }
    const palette = { withFront: wf, twoTone: two / (wf || 1), fronts: top(fr, 12).map(([e, c]) => ({ ...elInfo(e), rooms: c, share: c / (wf || 1) })), pairs: top(pr, 6).map(([k, c]) => ({ fronts: k.split(',').map((e) => elInfo(Number(e))), rooms: c, share: c / (wf || 1) })) };
    out.library[g] = { br, rt, scope, rooms: rs.length, typed: typed.length, shown: kinds.reduce((s, [, xs]) => s + xs.length, 0), palette, constructions: kinds.map(([type, xs]) => construction(type, xs, rt === 'Kitchen' && scope === 'All')) };
  }
  function construction(type, xs, withSamples) {
    const n = xs.length, pres = new Map(), widths = new Map();
    for (const r of xs) { const seen = new Set([...r.cab.map((c) => c.mod), ...r.part]); for (const m of seen) pres.set(m, (pres.get(m) ?? 0) + 1); for (const c of r.cab) (widths.get(c.mod) ?? widths.set(c.mod, []).get(c.mod)).push(c.w); }
    const kitMods = [...pres.entries()].filter(([, c]) => c >= Math.max(2, KIT_MIN * n)).sort((a, b) => b[1] - a[1]).slice(0, 60);
    const kitSet = new Set(kitMods.map(([m]) => m)), core = new Set(kitMods.filter(([, c]) => c >= CORE_MIN * n).map(([m]) => m)), kitFam = new Set([...kitSet].map(famOf).filter(Boolean));
    const fr = new Map(), pairs = new Map(), bo = new Map(), ha = new Map(), cl = new Map(); let two = 0, withF = 0;
    for (const r of xs) { if (r.front != null) { withF++; fr.set(r.front, (fr.get(r.front) ?? 0) + 1); if (r.front2 != null) { two++; const k = [r.front, r.front2].sort((a, b) => a - b).join(','); pairs.set(k, (pairs.get(k) ?? 0) + 1); } } if (r.board != null) bo.set(r.board, (bo.get(r.board) ?? 0) + 1); if (r.handle != null) ha.set(r.handle, (ha.get(r.handle) ?? 0) + 1); if (r.carLam != null) cl.set(r.carLam, (cl.get(r.carLam) ?? 0) + 1); }
    const palette = top(fr, PALETTE).map(([e]) => e);
    // the fit: the kit builds a room exactly, near (a cabinet of the same family stands in) or not; its front in the palette
    const fit = { exact: 0, near: 0, short2: 0, none: 0, palette: 0, withFront: withF };
    for (const r of xs) { const cs = [...new Set(r.cab.map((c) => c.mod))], off = cs.filter((m) => !kitSet.has(m) && !(famOf(m) && kitFam.has(famOf(m)))).length; if (cs.every((m) => kitSet.has(m))) fit.exact++; else if (!off) fit.near++; else if (off <= 2) fit.short2++; else fit.none++; if (r.front != null && palette.some((p) => near(r.front, p))) fit.palette++; }
    // the real room closest to the core: most of the core, fewest cabinets outside it; an L or U kitchen from the rooms whose
    // quote order turns at their corners, where there are any
    let best = null, bs = -Infinity; for (const r of xs) { const s = new Set(r.cab.map((c) => c.mod)); let inC = 0; for (const m of s) if (core.has(m)) inC++; const W = WANT[r.shape] ? wallsOf(r, orderOf(r)) : null; const sc = inC / (core.size || 1) - 0.02 * (s.size - inC) + (W && W.n === W.want ? 1 : 0); if (sc > bs) { bs = sc; best = r; } }
    const ordered = best ? orderOf(best) : [], walls = best && best.rt === 'Kitchen' ? wallsOf(best, ordered) : null;
    const share = (m, d = withF) => ({ ...elInfo(m[0]), rooms: m[1], share: m[1] / (d || 1) });
    // diverse real kitchens for the room check (PD, 1 Dec 2026: "Pick some diverse quotes and fit those to the models"):
    // the room closest to the kit, one that is one or two cabinets short of it and one further off, each from another city
    // where there is one, every one laid out on its walls where its shape turns
    let samples = null;
    if (withSamples && best && !/^Utility|under 1\.2/.test(type)) {
      const offOf = (r) => [...new Set(r.cab.map((c) => c.mod))].filter((m) => !kitSet.has(m) && !(famOf(m) && kitFam.has(famOf(m)))).length;
      const coreOf = (r) => { const s = new Set(r.cab.map((c) => c.mod)); let k = 0; for (const m of s) if (core.has(m)) k++; return k; };
      const lays = (r) => { if (!WANT[r.shape]) return true; const W = wallsOf(r, orderOf(r)); return W.n === W.want; };
      const pool = xs.filter((r) => r.cab.length >= 3 && r !== best && lays(r)).sort((a, b) => a.cab[0].iid - b.cab[0].iid), used = new Set([best.city]);
      const pickOf = (ok, rank) => { const c = pool.filter((r) => ok(offOf(r))).sort(rank); return c.find((r) => !used.has(r.city)) ?? c[0] ?? null; };
      const mid = median(xs.map((r) => r.cab.length));
      const short = pickOf((o) => o >= 1 && o <= 2, (a, b) => coreOf(b) - coreOf(a) || a.cab.length - b.cab.length); if (short) used.add(short.city);
      const far = pickOf((o) => o >= 3, (a, b) => Math.abs(a.cab.length - mid) - Math.abs(b.cab.length - mid) || coreOf(b) - coreOf(a));
      samples = [['closest', best], ['short', short], ['far', far]].filter(([, r]) => r).map(([pick, r]) => sampleOf(r, pick, offOf(r), kitSet, core));
    }
    return {
      type, rooms: n, size: median(xs.map((r) => r.size)), wall: xs.filter((r) => r.wall).length / n, tall: xs.filter((r) => r.tall).length / n, loft: xs.filter((r) => r.loft).length / n, sliding: xs.filter((r) => r.sliding).length / n,
      cabinets: median(xs.map((r) => r.cab.length)),
      modules: kitMods.map(([m, c]) => ({ ...modInfo(m), rooms: c, share: c / n, width: median(widths.get(m) ?? []), core: core.has(m) })),
      fronts: top(fr, PALETTE).map((x) => share(x)), twoTone: two / (withF || 1), pairs: top(pairs, 3).map(([k, c]) => ({ fronts: k.split(',').map((e) => elInfo(Number(e))), rooms: c, share: c / (withF || 1) })),
      noFront: (n - withF) / n, boards: top(bo, 3).map((x) => share(x, n)), handles: top(ha, 3).map((x) => share(x, n)), carcass: top(cl, 2).map((x) => share(x, n)),
      fit: { ...fit, rooms: n }, walls: walls ? { n: walls.n, want: walls.want } : null,
      example: ordered.map((c) => ({ mod: c.mod, code: MODS.get(c.mod)?.name ?? String(c.mod), w: c.w, d: c.d, h: c.h, v: c.v, has3d: fs.existsSync(path.resolve(ROOT, '../Module Analytics Alterego/.data/deconstruct', `${c.mod}.json`)), ...(walls && walls.n > 1 ? { leg: walls.leg.get(c) ?? 0, corner: walls.at.get(c) ?? null } : {}) })),
      ...(samples ? { samples } : {}),
    };
  }
  // one sampled room: its cabinets in quote order on their walls, each with what it is made of (element keys), its parts
  function sampleOf(r, pick, off, kitSet, core) {
    const cabs = orderOf(r), W = wallsOf(r, cabs);
    return {
      pick, city: r.city, region: REGION_OF.get(r.city) ?? null, shape: r.shape, size: r.size, off, walls: { n: W.n, want: W.want },
      front: elInfo(r.front), handle: elInfo(r.handle),
      cabinets: cabs.map((c) => ({ mod: c.mod, code: MODS.get(c.mod)?.name ?? String(c.mod), name: MODS.get(c.mod)?.description ?? '', w: c.w, d: c.d, h: c.h, v: c.v, cat: c.cat, has3d: fs.existsSync(path.resolve(ROOT, '../Module Analytics Alterego/.data/deconstruct', `${c.mod}.json`)), kit: kitSet.has(c.mod), core: core.has(c.mod), leg: W.leg.get(c) ?? 0, corner: W.at.get(c) ?? null, els: elsOf([c.ki]).map(keyOf) })),
      parts: [...r.part].map((m) => ({ mod: m, code: MODS.get(m)?.name ?? String(m), name: MODS.get(m)?.description ?? '' })),
      els: elsOf(r.ins).map(keyOf),
    };
  }
  // what the kits ask of each brand's catalogue: the modules, palettes, boards, handles and carcass laminates of the
  // constructions that hold 80% of the brand's typed rooms in every room type (every city together)
  const kitNeeds = { HL: new Map(), DC: new Map() };
  for (const L of Object.values(out.library)) {
    if (L.scope !== 'All') continue; let run = 0;
    for (const c of L.constructions) {
      if (run >= 0.8 * L.typed) break; run += c.rooms; const tag = `${ROOM_TYPES.find(([k]) => k === L.rt)?.[1] ?? L.rt}: ${c.type}`, put = (k) => { const s = kitNeeds[L.br].get(k) ?? kitNeeds[L.br].set(k, new Set()).get(k); s.add(tag); };
      for (const m of c.modules) put(`${m.part ? 'parts' : 'cabinets'}|${m.id}`);
      for (const x of [...c.fronts, ...c.boards.slice(0, 1), ...c.handles.slice(0, 2), ...c.carcass.slice(0, 1)]) if (x?.list) put(`${x.list}|${x.key}`);
    }
  }
  out.kitNeeds = Object.fromEntries(Object.entries(kitNeeds).map(([b, m]) => [b, Object.fromEntries([...m].map(([k, s]) => [k, [...s].slice(0, 4)]))]));
  fs.writeFileSync(path.join(DATA, 'rooms.json'), JSON.stringify(out));
  return out;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const t = Date.now(), r = buildRooms(), L = Object.values(r.library);
  const all = (br, rt) => L.find((x) => x.br === br && x.rt === rt && x.scope === 'All');
  console.log(JSON.stringify({ s: (Date.now() - t) / 1000, groups: L.length, kitNeeds: { HL: Object.keys(r.kitNeeds.HL).length, DC: Object.keys(r.kitNeeds.DC).length },
    all: ['HL', 'DC'].flatMap((br) => ROOM_TYPES.map(([, rt]) => { const x = all(br, rt); return `${br} ${rt}: ${x?.rooms} rooms, ${x?.typed} typed; ${x?.constructions.slice(0, 3).map((c) => `${c.type} ${c.rooms} (exact ${c.fit.exact}, near ${c.fit.near}, 1-2 off ${c.fit.short2}, palette ${c.fit.palette}/${c.fit.withFront})`).join(' | ')}`; })) }, null, 1));
}
