// Extended like for like (PD, 26 Nov 2026): every module split in two. The structure (the sides, back, bottom and top,
// and the rails between them) is compared across HomeLane and DesignCafe; the facade (each shutter, drawer front, flap
// or other piece outside the box) is a module of its own, listed, not compared. No Claude: all from Nucleus's own
// construction (npm run construct).
//
//   A structure: the box panels at the kind's typical size, without what is inside (shelves, partitions, drawer boxes:
//   those go with the facade) and without the plinth or skirting. Two modules share a structure when they are the same
//   kind and their box panels match panel for panel within TOL mm in size and place at that size. Their own size ranges
//   need not match: a 600 and a 900 unit built the same way are one structure.
//   A facade: one Nucleus front type (PS, DF, FL, GPRPS ...), with the modules that carry it, by brand, and the widths
//   and heights it comes in over those modules' size ranges.
import crypto from 'node:crypto';
import { TOL, sameBox } from './families.mjs';
import { role } from './sameness.mjs';
import { TYPICAL } from './construct.mjs';

const BRANDS = ['HomeLane', 'DesignCafe'];
const hash = (x) => crypto.createHash('sha1').update(JSON.stringify(x)).digest('hex').slice(0, 12);
/** a plinth or skirting panel: not part of the structure */
export const plinth = (p) => /skirting|plinth/i.test(`${p[0]} ${p[1]}`);
export const panelKind = (p) => { const s = `${p[0]} ${p[1]}`; return /side|frame left|frame right/i.test(s) ? 'side' : /back/i.test(s) ? 'back' : /bottom/i.test(s) ? 'bottom' : /top/i.test(s) && !/ripper/i.test(s) ? 'top' : /ripper|rail/i.test(s) ? 'rail' : 'other panel'; };
const tally = (xs) => { const m = new Map(); for (const x of xs) m.set(x, (m.get(x) ?? 0) + 1); return [...m.entries()].sort((a, b) => b[1] - a[1]); };
const words = (ps) => tally(ps.map(panelKind)).map(([k, n]) => `${n} ${k}${n > 1 ? (k.endsWith('s') ? 'es' : 's') : ''}`).join(', ');
const widen = (r, a) => { r[0] = Math.min(r[0], a[0]); r[1] = Math.max(r[1], a[1]); };
const brief = (m) => ({ id: m.id, name: m.name, group: m.group, remarks: m.remarks });

/**
 * @param mods every module (snapshot); built construction.json's modules
 * @param status 'live' (default) or 'all'
 */
export function structures(mods, built, status = 'live') {
  const units = mods.filter((m) => BRANDS.includes(m.group) && (status === 'all' || m.status === status));

  // ---- structures: exact geometry first, then near-identical joins the largest it matches (never drifting from its lead)
  const exact = new Map(), none = { HomeLane: 0, DesignCafe: 0 };
  for (const m of units) {
    const b = built[m.id];
    const box = (b?.std ?? []).filter((p) => !p[9] && !plinth(p));
    if (!box.length) { none[m.group]++; continue; }
    const key = `${m.kind}|${hash(box.map((p) => p.slice(3, 9).map(Math.round).join(',')).sort())}`;
    let e = exact.get(key);
    if (!e) { e = { kind: m.kind, box, members: [] }; exact.set(key, e); }
    e.members.push(m);
  }
  const groups = [];
  for (const e of [...exact.values()].sort((a, b) => b.members.length - a.members.length)) {
    const g = groups.find((x) => x.kind === e.kind && sameBox(x.box, e.box, TOL));
    if (g) { g.members.push(...e.members); g.exact++; } else groups.push({ kind: e.kind, box: e.box, members: [...e.members], exact: 1 });
  }
  const list = groups.map((g) => {
    const by = { HomeLane: g.members.filter((m) => m.group === 'HomeLane'), DesignCafe: g.members.filter((m) => m.group === 'DesignCafe') };
    const w = [Infinity, -Infinity], h = [Infinity, -Infinity], d = [Infinity, -Infinity];
    for (const m of g.members) { widen(w, m.size.w); widen(h, m.size.h); widen(d, m.size.d); }
    const cons = tally(g.members.map((m) => built[m.id]?.construction || '(unnamed construction)'));
    const facades = tally(g.members.flatMap((m) => [...new Set((built[m.id]?.frontSizes ?? []).map((f) => f[1]))]));
    const lead = (ms) => (ms[0] ? ms[0].id : null);
    return {
      kind: g.kind, name: cons[0][0], constructions: cons.map(([c]) => c), panels: words(g.box), count: g.box.length, merged: g.exact,
      brand: by.HomeLane.length && by.DesignCafe.length ? 'both' : by.HomeLane.length ? 'HomeLane' : 'DesignCafe',
      HomeLane: by.HomeLane.map(brief), DesignCafe: by.DesignCafe.map(brief), lead: [lead(by.HomeLane), lead(by.DesignCafe)],
      w, h, d, facades: facades.map(([t, n]) => ({ type: t, n })), noFacade: g.members.filter((m) => !(built[m.id]?.frontSizes ?? []).length).length,
      // the box at the typical size, for its picture: [name, type, board, w, h, d, x, y, z]
      draw: { size: { ...(TYPICAL[g.kind] ?? TYPICAL.Base) }, panels: g.box.map((p) => p.slice(0, 9)), fronts: [] },
    };
  }).sort((a, b) => (b.HomeLane.length + b.DesignCafe.length) - (a.HomeLane.length + a.DesignCafe.length) || a.kind.localeCompare(b.kind));
  list.forEach((s, i) => { s.id = i + 1; });

  // ---- facades: one per Nucleus front type, with its modules by brand and the sizes it comes in
  const fac = new Map();
  for (const m of units) for (const [name, type, w0, w1, h0, h1] of built[m.id]?.frontSizes ?? []) {
    let f = fac.get(type);
    if (!f) { f = { type, role: role(type), names: [], kinds: [], w: [w0, w1], h: [h0, h1], pieces: 0, mods: { HomeLane: new Map(), DesignCafe: new Map() } }; fac.set(type, f); }
    f.names.push(name.replace(/\s*(left|right|top|bottom|\d+)$/i, '').trim()); f.kinds.push(m.kind); f.pieces++;
    widen(f.w, [w0, w1]); widen(f.h, [h0, h1]);
    f.mods[m.group].set(m.id, brief(m));
  }
  const facades = [...fac.values()].map((f) => ({
    type: f.type, role: f.role, names: tally(f.names).slice(0, 4).map(([n]) => n), kinds: tally(f.kinds).map(([k, n]) => `${k} ${n}`),
    w: f.w, h: f.h, pieces: f.pieces, HomeLane: [...f.mods.HomeLane.values()], DesignCafe: [...f.mods.DesignCafe.values()],
    brand: f.mods.HomeLane.size && f.mods.DesignCafe.size ? 'both' : f.mods.HomeLane.size ? 'HomeLane' : 'DesignCafe',
  })).sort((a, b) => (b.HomeLane.length + b.DesignCafe.length) - (a.HomeLane.length + a.DesignCafe.length));

  const n = (xs, k) => xs.filter((x) => x.brand === k).length;
  const mods2 = (xs, g) => xs.reduce((s, x) => s + x[g].length, 0);
  return {
    structures: list, facades, none,
    counts: {
      structures: list.length, both: n(list, 'both'), HomeLane: n(list, 'HomeLane'), DesignCafe: n(list, 'DesignCafe'),
      modules: { HomeLane: mods2(list, 'HomeLane'), DesignCafe: mods2(list, 'DesignCafe') },
      sharedModules: { HomeLane: mods2(list.filter((s) => s.brand === 'both'), 'HomeLane'), DesignCafe: mods2(list.filter((s) => s.brand === 'both'), 'DesignCafe') },
      facades: facades.length, facadeBoth: n(facades, 'both'), facadeHomeLane: n(facades, 'HomeLane'), facadeDesignCafe: n(facades, 'DesignCafe'),
      roles: tally(facades.map((f) => f.role)),
    },
  };
}
