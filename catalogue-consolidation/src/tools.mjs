// Project Atom, the tools: kept apart from the analysis (PD, 29 Nov 2026: "These are all tools and need to be outside of the
// core analysis that we have done in the tools section").
//   Module pricing  every structure with the inner sets, facades and finishes it can take, priced (src/prices.mjs)
//   Comparator      for a laminate, prelam, board or module, the closest ones to it (PD: "If I select a particular
//                   material, let's say a laminate, I should be able to get the closest comparable laminates to it
//                   visually. If I select a module, I should be able to select what's closest available to it")
//   Swaps           for what sits low in a list, the closest one in the higher part of A (PD: "if I take something in
//                   category A (lower sort of category A), I want to see if there is something in the higher sort of
//                   category A. If I can just swap one with the other")
// Everything here reads and proposes; nothing is saved. Categories are the Utilisation lists' at the lines in force.
import { lab, dE, normName } from './equiv.mjs';
import { lookOf } from './describe.mjs';

// ---------- module pricing

/** the structures, each with its modules counted, its widths and its price range, and its utilisation and category */
export function structureList(P, use, cats) {
  const rows = new Map((use?.rows?.structures ?? []).map((r) => [r.key, r])), C = cats?.structures;
  return P.structures.map((s) => {
    const priced = s.modules.filter((m) => m.priced), tot = (row) => P.layers.reduce((a, _, i) => a + row[3 + i], 0);
    const prices = priced.flatMap((m) => m.ladder.map(tot)), r = rows.get(s.sig), c = C?.get(s.sig);
    // buying cost of the materials, every module's (a DesignCafe module has a cost without a list price)
    const ci = P.layers.map((k) => P.row.indexOf(`${k} cost`)), costs = ci.every((i) => i >= 0) ? s.modules.flatMap((m) => m.ladder.map((row) => ci.reduce((a, i) => a + row[i], 0))) : [];
    const w = [Math.min(...s.modules.map((m) => m.size.w[0])), Math.max(...s.modules.map((m) => m.size.w[1]))];
    return {
      sig: s.sig, code: s.code, name: s.name, label: s.label, set: s.set, sets: s.sets, kind: s.kind, group: s.group, lead: s.lead,
      modules: s.modules.length, priced: priced.length, brands: [...new Set(s.modules.map((m) => m.brand))], widths: w, steps: s.grid.length,
      price: prices.length ? [Math.min(...prices), Math.max(...prices)] : null,
      cost: costs.length ? [Math.min(...costs), Math.max(...costs)] : null,
      inners: new Set(s.modules.map((m) => m.parts.inner)).size, facades: new Set(s.modules.map((m) => m.parts.facade)).size,
      units: r?.units ?? 0, projects: r?.projects ?? 0, c: c?.c ?? null,
    };
  });
}

/** one structure in full: its modules with their bills at every step, the finishes they allow, and the utilisation and
 *  category of the structure, its inner sets, its facades and the combinations homes chose on it */
export function structureDetail(P, sig, use, cats) {
  const s = P.structures.find((x) => x.sig === sig); if (!s) return null;
  const pick = (list, keys) => { const C = cats?.[list], want = new Set(keys); return Object.fromEntries((use?.rows?.[list] ?? []).filter((r) => want.has(r.key)).map((r) => [r.key, { units: r.units, projects: r.projects, c: C?.get(r.key)?.c ?? null }])); };
  const lists = new Set(s.modules.map((m) => m.finishes).filter((x) => x != null));
  const finishLists = Object.fromEntries([...lists].map((i) => [i, P.finishLists[i]]));
  const ids = new Set([...lists].flatMap((i) => P.finishLists[i]));
  const combos = (use?.rows?.combinations ?? []).filter((r) => r.parts?.structure === sig).map((r) => ({ key: r.key, inner: r.parts.inner, facade: r.parts.facade, name: r.name, units: r.units, projects: r.projects, c: cats?.combinations?.get(r.key)?.c ?? null }));
  return {
    ...s, row: P.row, layers: P.layers, version: P.version, city: P.city, config: P.config, refFace: P.refFace, cost: P.cost ?? null,
    finishes: Object.fromEntries([...ids].map((i) => [i, P.finishes[i]])), finishLists,
    use: { structure: pick('structures', [sig])[sig] ?? null, inners: pick('inners', s.modules.map((m) => m.parts.inner)), facades: pick('facades', s.modules.map((m) => m.parts.facade)), combos },
  };
}

// ---------- the comparator and the swaps

export const COMPARE_LISTS = ['laminates', 'prelam', 'boards', 'combinations'];
const FAMILY = [[/hdhmr|hdmr|hydmr|hd hmr/, 'HDHMR'], [/\bhdf\b|hydroguard/, 'HDF'], [/mdf/, 'MDF'], [/particle|\bpb\b/, 'particle board'], [/acrylic/, 'acrylic'], [/solid wood|rubber ?wood|teak wood/, 'solid wood'], [/ply/, 'plywood']];
const familyOf = (t) => FAMILY.find(([re]) => re.test(t))?.[1] ?? null;
const thickOf = (t) => { const m = String(t).match(/(\d+(?:\.\d+)?)\s*mm/i); return m ? Number(m[1]) : null; };
const words = (s) => new Set(normName(s).split(' ').filter(Boolean));
const jac = (a, b) => { const x = words(a), y = words(b); if (!x.size || !y.size) return 0; let k = 0; for (const t of x) if (y.has(t)) k++; return k / (x.size + y.size - k); };
/** a front set's shutters and their kinds: "2 x PS + 1 x GS" is 3 shutters, plain and glass */
const frontsOf = (fs) => { let n = 0; const kinds = new Set(); for (const f of fs ?? []) { const m = String(f).match(/^(\d+) x (.+)$/); n += m ? Number(m[1]) : 1; kinds.add(m ? m[2] : f); } return { n, kinds }; };

/** what a list's elements are compared by: a material's photo colour, pattern, surface, board and thickness; a module's
 *  structure, facade, inner set, kind and widths (from its most chosen module) */
export function featuresOf(list, rows, modules = new Map()) {
  return rows.map((r, i) => {
    const t = `${r.name} ${r.sub ?? ''}`.toLowerCase(), base = { r, rank: i + 1 };
    if (list === 'combinations') {
      const m = modules.get(r.lead) ?? {}, f = frontsOf(m.frontSet);
      const [, innerLabel, facadeLabel] = String(r.sub ?? '').split('; ');
      // a drawer front is a drawer, not a shutter: "2 x Alu Profile Drawer Facia" is two drawers
      let dfronts = 0; for (const p of String(facadeLabel ?? '').split(' · ')[0].split(' + ')) { const x = p.match(/^(\d+) x (.+)$/); if (/drawer|fascia|facia/i.test(x ? x[2] : p)) dfronts += x ? Number(x[1]) : 1; }
      f.n = Math.max(0, f.n - dfronts);
      return { ...base, structure: r.parts?.structure, facade: r.parts?.facade, inner: r.parts?.inner, facadeLabel: facadeLabel ?? null, innerLabel: innerLabel ?? null, kind: m.kind ?? null, group: m.group ?? null, boxDesc: m.boxDesc ?? null, w: m.size?.w ?? null, fronts: f.n, frontKinds: f.kinds, drawers: Math.max(m.drawers ?? 0, dfronts), inners: (m.innerSet ?? []).length };
    }
    const look = lookOf(r.name, r.sub);
    return { ...base, lab: r.hex ? lab(r.hex) : null, pattern: look.pattern, surface: look.surface, group: String(r.sub ?? '').split(' · ')[0] || null, family: familyOf(t), thick: thickOf(t), raw: /\braw\b/.test(t) };
  });
}

/** how far apart two elements of a list are (lower is closer), and why, in words */
export function distance(list, a, b) {
  const why = [];
  if (list === 'combinations') {
    let d = 0;
    if (a.structure === b.structure) why.push('same structure');
    else if (a.kind === b.kind && a.group === b.group) { d += 12; if (a.boxDesc !== b.boxDesc) { d += 4; why.push(`another box (${b.boxDesc ?? 'not read'})`); } else why.push('a twin box'); }
    else { d += 40; why.push(`another kind of cabinet (${b.group ?? ''} ${b.kind ?? ''})`.replace(/\s+\)/, ')')); }
    if (a.facade === b.facade) why.push('same facade');
    else { const fd = Math.abs(a.fronts - b.fronts) * 8 + Math.abs(a.drawers - b.drawers) * 8 + ([...a.frontKinds].some((k) => b.frontKinds.has(k)) || (!a.frontKinds.size && !b.frontKinds.size) ? 0 : 4); d += fd || 2; why.push(`facade: ${b.facadeLabel ?? 'another'}`); }
    if (a.inner === b.inner) why.push('same inner set'); else { d += 3 + Math.abs(a.inners - b.inners) * 2; why.push(`inner set: ${b.innerLabel ?? 'another'}`); }
    const ov = a.w && b.w && a.w[0] <= b.w[1] && b.w[0] <= a.w[1];
    if (!ov) { d += 10; why.push('no width in common'); }
    return { d, why };
  }
  let d;
  if (list === 'boards') {
    d = (a.family && b.family && a.family !== b.family ? 30 : 0) + (a.thick != null && b.thick != null ? Math.abs(a.thick - b.thick) * 4 : 8) + (a.raw !== b.raw ? 10 : 0) + (1 - jac(a.r.name, b.r.name)) * 6;
    why.push(b.family ? (a.family === b.family ? `also ${b.family}` : b.family) : 'board not read', b.thick != null ? (a.thick === b.thick ? `also ${b.thick} mm` : `${b.thick} mm`) : null);
    return { d, why: why.filter(Boolean) };
  }
  const e = dE(a.lab, b.lab);
  d = e ?? (normName(a.r.name) && normName(a.r.name) === normName(b.r.name) ? 4 : 25 + (1 - jac(a.r.name, b.r.name)) * 10);
  why.push(e != null ? `photo colours ${e.toFixed(1)} apart` : 'no photo colour on one side');
  if (a.pattern && b.pattern) { if (a.pattern !== b.pattern) { d += 25; why.push(b.pattern); } else why.push(`both ${b.pattern}`); }
  // one names a grain, stone, fabric, metal or flutes, the other no pattern at all: most likely not alike
  else if ((a.pattern && a.pattern !== 'solid colour') !== (b.pattern && b.pattern !== 'solid colour') && (a.pattern || b.pattern)) { d += 12; why.push(b.pattern ? `${b.pattern}, the other names no pattern` : 'names no pattern'); }
  if (a.surface && b.surface) { if (a.surface !== b.surface) { d += 6; why.push(b.surface); } else why.push(`both ${b.surface}`); }
  if (list === 'prelam') { if (a.family && b.family && a.family !== b.family) { d += 15; why.push(b.family); } if (a.thick != null && b.thick != null && a.thick !== b.thick) { d += Math.abs(a.thick - b.thick) * 3; why.push(`${b.thick} mm`); } }
  else if (a.group && b.group && a.group !== b.group) { d += 4; why.push(b.group); }
  return { d, why };
}

/** the higher part of A: A's elements that rank in its first half by units */
export function higherA(feats, C) {
  const A = feats.filter((f) => C.get(f.r.key)?.c === 'A');
  return new Set(A.slice(0, Math.ceil(A.length / 2)).map((f) => f.r.key));
}
/** where an element sits: higher A, lower A, B or C */
export const placeOf = (f, C, hi) => { const c = C.get(f.r.key)?.c ?? 'C'; return c === 'A' ? (hi.has(f.r.key) ? 'higher A' : 'lower A') : c; };

const out = (f, C, hi) => ({ key: f.r.key, name: f.r.name, sub: f.r.sub ?? null, pic: f.r.pic ?? null, hex: f.r.hex ?? null, lead: f.r.lead ?? null, rank: f.rank, units: f.r.units, unit: f.r.unit, projects: f.r.projects, c: C.get(f.r.key)?.c ?? 'C', place: placeOf(f, C, hi) });

/** the closest elements of a list to one of them, closest first */
export function compare(list, rows, C, key, { n = 12, only = 'all', modules } = {}) {
  const F = featuresOf(list, rows, modules), me = F.find((f) => f.r.key === key); if (!me) return null;
  const hi = higherA(F, C);
  const near = F.filter((f) => f !== me && (only === 'all' || (only === 'higherA' ? hi.has(f.r.key) : C.get(f.r.key)?.c === 'A'))).map((f) => ({ f, ...distance(list, me, f) })).sort((a, b) => a.d - b.d || a.f.rank - b.f.rank).slice(0, n);
  return { list, item: out(me, C, hi), near: near.map((x) => ({ ...out(x.f, C, hi), d: Math.round(x.d * 10) / 10, why: x.why, higher: x.f.rank < me.rank && hi.has(x.f.r.key) })) };
}

/** for every element in a part of a list (lower A, B or C), the closest one in the higher part of A, if it is close enough */
export const SWAP_MAX = { laminates: 8, prelam: 8, boards: 6, combinations: 8 };
export function swaps(list, rows, C, { from = 'lower A', max = SWAP_MAX[list], modules } = {}) {
  const F = featuresOf(list, rows, modules), hi = higherA(F, C), to = F.filter((f) => hi.has(f.r.key));
  const scope = F.filter((f) => (from === 'all' ? placeOf(f, C, hi) !== 'higher A' : placeOf(f, C, hi) === from));
  const pairs = [];
  for (const f of scope) {
    let best = null;
    for (const g of to) { const x = distance(list, f, g); if (!best || x.d < best.d || (x.d === best.d && g.rank < best.g.rank)) best = { g, ...x }; }
    if (best && best.d <= max) pairs.push({ from: out(f, C, hi), to: out(best.g, C, hi), d: Math.round(best.d * 10) / 10, why: best.why });
  }
  const tot = rows.reduce((a, r) => a + (r.q ?? 0), 0), moved = pairs.reduce((a, p) => a + (rows[p.from.rank - 1]?.q ?? 0), 0);
  return { list, from, max, scope: scope.length, higherA: hi.size, pairs: pairs.sort((a, b) => a.d - b.d || b.from.units - a.from.units), moved, share: tot ? moved / tot : 0, into: new Set(pairs.map((p) => p.to.key)).size };
}
