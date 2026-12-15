// Project Atom: the room check (PD, 1 Dec 2026: "Specifically point out what the long-tail items are in that particular room
// ... Tell what we can do as alternates, or whether it is not possible to build a kitchen without those alternates. That's
// what we really use to justify why they should be in the kitchen list in category catalogue A, or why they shouldn't be").
// One sampled real room (src/rooms.mjs samples) against one scenario's catalogue for its brand: every cabinet, part and
// material it was built from, its tier, and for each one outside A what in A could stand in for it:
//   same      a cabinet of the same family (the same box, fronts, drawers and inner parts) whose Nucleus range covers the
//             size: the solver already counts this one as built from A
//   close     a cabinet that does the same job (a sink unit for a sink unit, drawers for drawers, a lift-up for a lift-up)
//             in the same group, handleless or not as the original, whose range covers the width; what differs is said
//   split     two cabinets of that job, each in its range, filling the same width
//   filler    a cabinet of that job at its widest, with a filler for the rest (150 mm at most)
//   look      a laminate or prelam: the closest lookalike in A (the comparator, closeness 8 or less)
//   same type a handle, board, hardware fitting, glass or edge band: the most used one in A of the same kind
//   none      nothing in A does its job at its size: the room cannot be built from A without it
// No cost, price or margin is read or sent: sizes, kinds and how many homes used each item.
import fs from 'node:fs';
import path from 'node:path';
import { listedSizes } from './year.mjs';

const ROOT = path.resolve(import.meta.dirname, '..'), DATA = path.join(ROOT, '.data');
const LOOK_CLOSE = 8, FILLER_MAX = 150;
let MI = null, LS = null;
/** each Nucleus module's kind and range (no cost): the three module sets Atom reads */
function modules() {
  if (MI) return MI;
  MI = new Map();
  for (const set of ['kitchen', 'wardrobes', 'other']) {
    let ms = []; try { ms = JSON.parse(fs.readFileSync(path.join(DATA, `modules-${set}.json`), 'utf8')).modules ?? []; } catch {}
    for (const m of ms) MI.set(m.id, { id: m.id, code: m.code, name: m.name, group: m.group, kind: m.kind, construction: m.construction ?? '', frontSet: m.frontSet ?? [], drawers: m.drawers ?? 0, gola: !!m.flags?.gola, size: m.size ?? null });
  }
  return MI;
}
const sizes = () => (LS ??= listedSizes() ?? new Map());

/** the job a cabinet does, from its name and construction: what a stand-in must also do */
export function jobOf(m) {
  const t = `${m.code} ${m.name} ${m.construction}`;
  if (/corner|carousel|magic|le ?mans/i.test(t)) return 'corner';
  if (/sink/i.test(t)) return 'sink';
  if (/\bhob\b/i.test(t)) return 'hob';
  if (/oven|micro|\bmw\b|fridge|refrigerator|dish ?washer|appliance|built-?in/i.test(t)) return 'appliance';
  if (/pull ?out|bottle|cylinder|tandem/i.test(t)) return 'pull-out';
  if (/aqua|purifier/i.test(t)) return 'purifier';
  if (/lift ?up|flap|bi-?fold/i.test(t)) return 'lift-up';
  if (/filler/i.test(t)) return 'filler';
  if (/frame and shutter|frame & shutter|F&S/i.test(t)) return 'frame';
  if (/\bopen\b|^OW|niche/i.test(t)) return 'open';
  if (m.drawers > 0 || /drawer|\dDR\b/i.test(t)) return 'drawers';
  if (/glass/i.test(t)) return 'glass';
  return 'shutters';
}
const JOB_SPLIT = new Set(['shutters', 'drawers', 'glass', 'open', 'frame', 'lift-up']);
/** the widths a module is made at: Nucleus's listed sizes, else its configured range */
function widthRange(m) {
  const L = sizes().get(m.id); if (L) return [L.wlo, L.whi];
  const w = m.size?.w; return Array.isArray(w) ? w : null;
}
const covers = (m, w) => { const r = widthRange(m); return !!r && w >= r[0] && w <= r[1]; };
// a blind corner of the other hand stands in only when the corner is planned the other way round
const handOf = (m) => (/\bleft\b|-left/i.test(m.code) ? 'left' : /\bright\b|-right/i.test(m.code) ? 'right' : null);
const hand = (a, b) => (handOf(a) && handOf(b) && handOf(a) !== handOf(b) ? `the ${handOf(b)} hand for the ${handOf(a)}: the corner planned the other way round` : null);
const fronts = (m) => (m.drawers ? `${m.drawers} drawer${m.drawers === 1 ? '' : 's'}` : (m.frontSet ?? []).join(' + ') || 'no front');

/** the room check for one sample, one brand, one solved scenario (src/solver.mjs solveBrands) */
export function fitRoom(base, run, sample, B) {
  const MOD = modules(), EL = base.elements, ix = new Map(EL.map((el, e) => [`${el.list}|${el.key}`, e]));
  const tierOf = (e) => (e == null ? null : run.placements[e]?.[B] ?? null);
  const whyOf = (e) => (e == null ? [] : run.placements[e]?.why?.[B] ?? []);
  const homes = (e) => EL[e].homes[B];
  // the brand's A cabinets, by job and group, the most used first
  const aCab = [];
  EL.forEach((el, e) => { if (el.list === 'cabinets' && tierOf(e) === 'A') { const m = MOD.get(el.module); if (m) aCab.push({ e, m, job: jobOf(m) }); } });
  aCab.sort((a, b) => homes(b.e) - homes(a.e));
  const brief = (x, extra = {}) => ({ mod: x.m.id, code: x.m.code, name: x.m.name, homes: homes(x.e), ...extra });
  const famOf = (e) => EL[e]?.family ?? null;
  function cabinetAlt(c, e) {
    const m = MOD.get(c.mod); if (!m) return { kind: 'none', note: 'not in the module list' };
    const job = jobOf(m), fam = famOf(e);
    const same = aCab.find((x) => fam && famOf(x.e) === fam && x.job === job && x.m.id !== m.id && covers(x.m, c.w));
    if (same) return { kind: 'same', job, use: [brief(same, { w: c.w })], note: hand(m, same.m) ?? 'the same build in A at this size' };
    const pool = aCab.filter((x) => x.job === job && x.m.group === m.group && x.m.id !== m.id);
    const pref = [...pool.filter((x) => x.m.gola === m.gola), ...pool.filter((x) => x.m.gola !== m.gola)];
    const close = pref.find((x) => covers(x.m, c.w));
    if (close) { const diff = [fronts(close.m) !== fronts(m) ? `${fronts(close.m)} for ${fronts(m)}` : null, close.m.gola !== m.gola ? (m.gola ? 'with handles, not handleless' : 'handleless') : null, hand(m, close.m)].filter(Boolean); return { kind: 'close', job, use: [brief(close, { w: c.w })], note: diff.length ? diff.join('; ') : 'another build doing the same job' }; }
    if (JOB_SPLIT.has(job)) {
      const half = Math.round(c.w / 10) * 5, two = pref.find((x) => covers(x.m, half) && covers(x.m, c.w - half));
      if (two) return { kind: 'split', job, use: [brief(two, { w: half }), brief(two, { w: c.w - half })], note: `two of them, ${half} and ${c.w - half} mm` };
      for (const a of pref) { const r = widthRange(a.m); if (!r || r[1] >= c.w) continue; const rest = c.w - r[1], b = pref.find((x) => covers(x.m, rest)); if (b) return { kind: 'split', job, use: [brief(a, { w: r[1] }), brief(b, { w: rest })], note: `${r[1]} and ${rest} mm` }; }
    }
    const wide = pref.map((x) => ({ x, r: widthRange(x.m) })).filter(({ r }) => r && r[1] < c.w && c.w - r[1] <= FILLER_MAX).sort((a, b) => b.r[1] - a.r[1])[0];
    if (wide) return { kind: 'filler', job, use: [brief(wide.x, { w: wide.r[1] })], note: `at ${wide.r[1]} mm with a ${c.w - wide.r[1]} mm filler` };
    return { kind: 'none', job, note: pool.length ? `A has ${pool.length} ${job} cabinet${pool.length === 1 ? '' : 's'} in this group, none made at ${c.w} mm` : `A has no ${job} cabinet in this group` };
  }
  function materialAlt(e) {
    const el = EL[e];
    if (el.list === 'laminates' || el.list === 'prelam') {
      const l = (base.looks?.[e] ?? []).find(([x]) => tierOf(x) === 'A');
      if (l && l[1] <= LOOK_CLOSE) return { kind: 'look', use: [{ name: EL[l[0]].name, hex: EL[l[0]].hex ?? null, pic: EL[l[0]].pic ?? null, homes: homes(l[0]) }], note: `closeness ${l[1]}` };
      return { kind: 'none', note: l ? `the closest in A is ${EL[l[0]].name}, closeness ${l[1]}: not a lookalike` : 'no lookalike in A' };
    }
    const make = (x) => String(x.sub ?? '').split(':')[0];
    const kin = (x) => (el.list === 'boards' ? x.grade === el.grade && x.thickness === el.thickness : el.list === 'handles' ? make(x) === make(el) : (x.sub ?? null) === (el.sub ?? null));
    const top = (ok) => { let b = null; EL.forEach((x, k) => { if (k !== e && x.list === el.list && tierOf(k) === 'A' && ok(x) && (b == null || homes(k) > homes(b))) b = k; }); return b; };
    let best = top(kin), note = el.list === 'boards' ? `${el.grade}, ${el.thickness} mm` : (el.sub ?? '');
    if (best == null && el.list === 'handles') { best = top(() => true); note = 'another make'; }
    if (best == null && el.list === 'boards') { best = top((x) => x.thickness === el.thickness && x.job === el.job); note = best != null ? `${EL[best].grade} for ${el.grade}, ${el.thickness} mm` : note; }
    if (best != null) return { kind: 'same type', use: [{ name: EL[best].name, sub: EL[best].sub ?? null, hex: EL[best].hex ?? null, pic: EL[best].pic ?? null, homes: homes(best) }], note };
    return { kind: 'none', note: `no ${el.list === 'hardware' ? 'fitting' : el.list.replace(/s$/, '')} of this kind in A` };
  }
  const tierInfo = (e) => ({ t: tierOf(e), why: whyOf(e).slice(0, 2), homes: e == null ? 0 : homes(e) });
  const cabinets = sample.cabinets.map((c, i) => {
    const e = ix.get(`cabinets|${c.mod}`) ?? null, T = tierInfo(e), m = MOD.get(c.mod);
    return { i, ...c, els: undefined, job: m ? jobOf(m) : null, gola: m?.gola ?? false, ...T, alt: T.t === 'A' ? null : cabinetAlt(c, e) };
  });
  const parts = sample.parts.map((p) => { const e = ix.get(`parts|${p.mod}`) ?? null; return { ...p, ...tierInfo(e) }; });
  const LISTS = ['fronts', 'laminates', 'prelam', 'handles', 'boards', 'edgebands', 'hardware', 'glass'];
  const materials = [...new Set(sample.els)].map((k) => ix.get(k)).filter((e) => e != null && LISTS.includes(EL[e].list)).map((e) => {
    const el = EL[e], T = tierInfo(e), on = sample.cabinets.map((c, i) => (c.els.includes(`${el.list}|${el.key}`) ? i : -1)).filter((i) => i >= 0);
    return { list: el.list, key: el.key, name: el.name, sub: el.sub ?? null, hex: el.hex ?? null, pic: el.pic ?? null, on, ...T, alt: T.t === 'A' ? null : materialAlt(e) };
  }).sort((a, b) => LISTS.indexOf(a.list) - LISTS.indexOf(b.list) || b.homes - a.homes);
  // the verdict: built from A as it is, with stand-ins, or not without some items
  const tail = [...cabinets.filter((c) => c.t !== 'A'), ...materials.filter((x) => x.t !== 'A')];
  const blockers = tail.filter((x) => x.alt?.kind === 'none');
  return {
    brand: B, pick: sample.pick, city: sample.city, region: sample.region, shape: sample.shape, size: sample.size, walls: sample.walls, front: sample.front, handle: sample.handle,
    cabinets, parts, materials,
    verdict: { tail: tail.length, cabinets: cabinets.filter((c) => c.t !== 'A').length, materials: materials.filter((x) => x.t !== 'A').length, standIn: tail.length - blockers.length, blockers: blockers.length, asIs: !tail.length },
  };
}
