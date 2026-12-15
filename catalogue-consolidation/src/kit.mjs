// Project Atom: the module kit (PD, 28 Nov 2026: "We separated the structures, inners, and the facade separately. You can
// basically construct modules using a certain set of structures, a certain set of inners, and a variety of facades ... a
// separate recommendation ... today's models actually become like fabrications of presets"). Every live cabinet is one
// structure (its box: sides, top, back, base), one inner set (shelves, panels) and one facade (the complete front
// construction: shutters, and drawers with their fronts and boxes, as one). Finishes are not part of it: every facade takes
// the finishes allowed for its type (PD: "we can do it later").
// Per room set, structures, inner sets and facades are each ranked by what the cabinets on them carried on the R2P quotes
// of the 12 months (cost, quantity or projects): those inside the line, or chosen by enough of either brand's homes, are
// the kit. Then every module today is one of:
//   Preset     its three parts are in the kit and its fabrication is one of its structure's most chosen, by the pieces
//              homes chose, until they carry presetShare of the structure's pieces, with no cap on how many (PD, 28 Nov
//              2026: "Can be as many"; presetMax caps them only when a page sets it); it keeps its code (a HomeLane
//              code where the fabrication has one)
//   Same       the same fabrication as a preset (a twin in the other brand, a copy in another room): it folds into it
//   Buildable  its three parts are in the kit, but it is not a preset: it can still be put together from the kit
//   Out        one of its parts is not in the kit: it goes, and the nearest preset is named
// A structure, inner set or facade kept in one room set is in the kit for every room. One kit for both brands.
// Reads only: the module lists (npm run modules), the module calls file (calls.json, for each module's pieces on R2P
// quotes and when it was created) and the simulation cube (.data/cube, for cost and projects), and Nucleus's shutter types for the front names (read-only, from
// the dump SKU Creator V2 staged). Every result is a proposal: the catalogue leaders decide.
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { pathToFileURL } from 'node:url';

const ROOT = path.resolve(import.meta.dirname, '..'), DATA = path.join(ROOT, '.data');
const STAGE = path.resolve(ROOT, '../SKU Creator V2/.data/nucleus/preprod-2026-11-06/staging.sqlite');
const read = (f) => JSON.parse(fs.readFileSync(path.join(DATA, f), 'utf8'));
export const SETS = ['kitchen', 'wardrobes', 'other'];
const LETTER = { k: 'kitchen', w: 'wardrobes', o: 'other' };
// the platform's lines for the kit: the same 99% and 1% as the cost line; presets the most chosen fabrications until they
// carry 99% of a structure's pieces (PD, 28 Nov 2026: the same 99% as every other line), as many as that takes (presetMax 0: no cap)
export const KIT_DEFAULTS = { basis: 'cost', structureLine: 0.99, innerLine: 0.99, facadeLine: 0.99, breadth: 0.01, presetShare: 0.99, presetMax: 0 };
export const BASES = ['cost', 'pieces', 'homes'];

let CACHE = null;
export function resetKit() { CACHE = null; }

/** a front code's name, from Nucleus's shutter types */
export function shutterNames() {
  const out = new Map();
  if (!fs.existsSync(STAGE)) return out;
  const { DatabaseSync } = createRequire(import.meta.url)('node:sqlite');
  const db = new DatabaseSync(STAGE, { readOnly: true });
  for (const r of db.prepare('select Code, Name, IsDF, IsGlass, IsAluminium, IsPTO, IsGProfile, IsJaali from shuttertypes').all()) if (r.Code) out.set(String(r.Code).trim(), { name: String(r.Name ?? r.Code).trim(), drawer: !!r.IsDF, glass: !!r.IsGlass, alu: !!r.IsAluminium, pto: !!r.IsPTO, gprofile: !!r.IsGProfile, jaali: !!r.IsJaali });
  db.close();
  return out;
}

/** a cabinet's three parts, as keys and in words: its structure (the box), its inner set and its facade (fronts and
 * drawer boxes as one). Also read by src/consumption.mjs, so the evidence groups cabinets the same way as the kit. */
export function partsOf(m, names = new Map()) {
  const label = (code) => { const c = code.replace(/^(\d+) x /, ''), n = Number((code.match(/^(\d+) x /) ?? [])[1] ?? 1), nm = names.get(c)?.name ?? c; return `${n > 1 ? `${n} x ` : ''}${nm}`; };
  return {
    parts: {
      structure: m.sig ?? null,
      inner: JSON.stringify([...(m.innerSet ?? [])].sort()),
      facade: `${[...(m.frontSet ?? [])].sort().join(' + ') || 'open'}|${m.drawers ?? 0}`,
    },
    labels: {
      structure: `${m.group ?? m.kind ?? ''} box: ${m.boxDesc ?? 'not read'}`.trim(),
      inner: (m.innerSet ?? []).length ? m.innerSet.join(' + ') : 'no inner set',
      facade: `${(m.frontSet ?? []).length ? m.frontSet.map(label).join(' + ') : 'open, no front'}${m.drawers ? ` · ${m.drawers} drawer box${m.drawers > 1 ? 'es' : ''}` : ''}`,
    },
  };
}

/** everything the kit reads, joined once */
export function loadKit() {
  if (CACHE) return CACHE;
  const calls = read('calls.json'), names = shutterNames();
  const rowOf = new Map(); for (const set of SETS) for (const r of Object.values(calls.sets?.[set]?.modules ?? {})) rowOf.set(r.id, r);
  const mods = []; const setOf = new Map();
  for (const set of SETS) for (const m of read(`modules-${set}.json`).modules) { if (!m.live) continue; setOf.set(m.id, set); mods.push({ m, set, row: rowOf.get(m.id) ?? null }); }
  // cost and projects per module, from the cube (every R2P quote of the 12 months)
  const cost = new Map(), homes = new Map(), setHomes = { HL: {}, DC: {} };
  for (const r of read('cube/module-input.json')) if (r.m != null) cost.set(r.m, (cost.get(r.m) ?? 0) + r.pairs.reduce((a, p) => a + p[1], 0));
  const hm = read('cube/home-module.json');
  hm.forEach((h, i) => {
    const seen = new Set();
    for (const x of h.mods) {
      const id = Number(x.slice(1)); if (!Number.isFinite(id)) continue;
      const s = homes.get(id) ?? { HL: [], DC: [] }; if (s[h.br].at(-1) !== i) s[h.br].push(i); homes.set(id, s);
      const set = setOf.get(id); if (set && !seen.has(set)) { seen.add(set); setHomes[h.br][set] = (setHomes[h.br][set] ?? 0) + 1; }
    }
  });
  // the three parts of every cabinet
  for (const x of mods) {
    const m = x.m;
    x.cab = !!m.carcass;
    Object.assign(x, partsOf(m, names));
    x.cost = cost.get(m.id) ?? 0; x.pieces = x.row?.pieces ?? 0;
    x.homes = homes.get(m.id) ?? { HL: [], DC: [] };
    x.brand = m.brand === 'HL' ? 'HL' : 'DC';
  }
  CACHE = { mods, setHomes, cubeMade: read('cube/meta.json').made };
  return CACHE;
}

const union = (lists) => { const s = new Set(); for (const l of lists) for (const i of l) s.add(i); return s.size; };

/** the kit at a set of lines */
export function kit(opts = {}) {
  const o = { ...KIT_DEFAULTS, ...opts }, D = loadKit();
  const val = (x) => (o.basis === 'pieces' ? x.pieces : o.basis === 'homes' ? x.h : x.cost);
  const sets = {}, kept = { structure: new Set(), inner: new Set(), facade: new Set() }, partRows = {};
  // 1. each room set ranks its own structures, inner sets and facades; what any room keeps is in the kit
  for (const set of SETS) {
    const cabs = D.mods.filter((x) => x.set === set && x.cab), sh = D.setHomes;
    partRows[set] = {};
    for (const type of ['structure', 'inner', 'facade']) {
      const g = new Map();
      for (const x of cabs) { const k = x.parts[type]; const p = g.get(k) ?? { key: k, label: x.labels[type], mods: [], cost: 0, pieces: 0 }; p.mods.push(x); p.cost += x.cost; p.pieces += x.pieces; g.set(k, p); }
      const rows = [...g.values()].map((p) => { const hl = union(p.mods.map((x) => x.homes.HL)), dc = union(p.mods.map((x) => x.homes.DC)); return { ...p, h: hl + dc, homes: { HL: hl, DC: dc }, share: { HL: sh.HL[set] ? hl / sh.HL[set] : 0, DC: sh.DC[set] ? dc / sh.DC[set] : 0 } }; });
      const line = o[`${type}Line`], tot = rows.reduce((a, p) => a + val(p), 0); let run = 0;
      for (const p of rows.sort((a, b) => val(b) - val(a) || b.pieces - a.pieces)) {
        p.at = tot ? run / tot : 0; p.of = tot ? val(p) / tot : 0; run += val(p);
        p.status = val(p) > 0 && p.at < line - 1e-9 ? 'line' : p.share.HL >= o.breadth || p.share.DC >= o.breadth ? (val(p) > 0 ? 'breadth' : 'out') : 'out';
        if (p.status !== 'out' && (p.pieces > 0 || p.h > 0)) kept[type].add(p.key); else if (p.status !== 'out') p.status = 'out';
      }
      partRows[set][type] = rows;
    }
  }
  // 2. on each structure, its fabrications (inner set + facade) whose parts are all in the kit; the most chosen are presets
  const fabs = new Map(); // structure|inner|facade -> fabrication
  for (const x of D.mods.filter((y) => y.cab)) {
    const ok = kept.structure.has(x.parts.structure) && kept.inner.has(x.parts.inner) && kept.facade.has(x.parts.facade);
    x.missing = ['structure', 'inner', 'facade'].filter((t) => !kept[t].has(x.parts[t]));
    if (!ok) continue;
    const k = `${x.parts.structure}|${x.parts.inner}|${x.parts.facade}`, f = fabs.get(k) ?? { key: k, structure: x.parts.structure, inner: x.parts.inner, facade: x.parts.facade, mods: [], cost: 0, pieces: 0 };
    f.mods.push(x); f.cost += x.cost; f.pieces += x.pieces; fabs.set(k, f);
  }
  // a fabrication's code: its most chosen HomeLane module where it has one homes chose (one catalogue, plain codes), else its
  // most chosen module
  const byUse = (a, b) => b.pieces - a.pieces || (a.set === 'kitchen' ? -1 : 1) || a.m.id - b.m.id;
  for (const f of fabs.values()) { f.h = union(f.mods.map((x) => x.homes.HL)) + union(f.mods.map((x) => x.homes.DC)); const hl = f.mods.filter((x) => x.brand === 'HL' && x.pieces > 0).sort(byUse); f.lead = hl[0] ?? [...f.mods].sort(byUse)[0]; }
  const byStructure = new Map(); for (const f of fabs.values()) byStructure.set(f.structure, [...(byStructure.get(f.structure) ?? []), f]);
  for (const list of byStructure.values()) {
    const tot = list.reduce((a, f) => a + f.pieces, 0); let run = 0, n = 0;
    for (const f of list.sort((a, b) => b.pieces - a.pieces || val(b) - val(a))) { f.preset = f.pieces > 0 && (!o.presetMax || n < o.presetMax) && run < o.presetShare * tot - 1e-9; if (f.preset) n++; run += f.pieces; }
  }
  // 3. every module's outcome, and the nearest preset for one that goes
  const presets = [...fabs.values()].filter((f) => f.preset);
  const ov = (a, b) => a && b && a[0] <= b[1] && b[0] <= a[1];
  const nearest = (x) => {
    const same = presets.filter((f) => f.structure === x.parts.structure);
    const pick = (fs) => fs.sort((a, b) => (b.facade === x.parts.facade) - (a.facade === x.parts.facade) || val(b) - val(a))[0];
    const f = (same.length ? pick(same) : null) ?? pick(presets.filter((f2) => f2.lead.m.group === x.m.group && f2.lead.m.kind === x.m.kind && ov(f2.lead.m.size?.w, x.m.size?.w) && f2.lead.set === x.set));
    return f ? { id: f.lead.m.id, code: f.lead.m.code, set: f.lead.set, how: f.structure === x.parts.structure ? 'same structure' : 'same kind and widths' } : null;
  };
  for (const x of D.mods) {
    if (!x.cab) { x.outcome = 'follows'; continue; }
    const k = `${x.parts.structure}|${x.parts.inner}|${x.parts.facade}`, f = fabs.get(k);
    if (!f) { x.outcome = 'out'; x.to = nearest(x); continue; }
    x.outcome = f.preset ? (f.lead === x ? 'preset' : 'same') : 'buildable';
    x.to = x.outcome === 'same' ? { id: f.lead.m.id, code: f.lead.m.code, set: f.lead.set, how: 'the same fabrication' } : null;
  }
  // 4. the numbers, room set by room set
  for (const set of SETS) {
    const all = D.mods.filter((x) => x.set === set), cabs = all.filter((x) => x.cab);
    const count = (k) => cabs.filter((x) => x.outcome === k).length;
    const outHomes = (b) => union(cabs.filter((x) => x.outcome === 'out').map((x) => x.homes[b]));
    const parts = Object.fromEntries(['structure', 'inner', 'facade'].map((t) => { const rows = partRows[set][t]; return [t, { today: rows.length, used: rows.filter((p) => p.pieces > 0 || p.h > 0).length, kit: rows.filter((p) => p.status !== 'out').length, byBreadth: rows.filter((p) => p.status === 'breadth').length }]; }));
    sets[set] = { modules: all.length, cabinets: cabs.length, follows: all.length - cabs.length, used: cabs.filter((x) => x.pieces > 0).length, parts,
      outcome: { preset: count('preset'), same: count('same'), buildable: count('buildable'), out: count('out') },
      usedOut: cabs.filter((x) => x.outcome === 'out' && x.pieces > 0).length,
      homes: { HL: D.setHomes.HL[set] ?? 0, DC: D.setHomes.DC[set] ?? 0 }, outHomes: { HL: outHomes('HL'), DC: outHomes('DC') },
      piecesKept: cabs.filter((x) => x.outcome !== 'out').reduce((a, x) => a + x.pieces, 0), pieces: cabs.reduce((a, x) => a + x.pieces, 0) };
  }
  const kitSize = Object.fromEntries(['structure', 'inner', 'facade'].map((t) => [t, kept[t].size]));
  return { settings: o, made: new Date().toISOString(), cube: D.cubeMade, kit: kitSize, presets: presets.length, sets, partRows, mods: D.mods, byStructure, kept };
}

// the module rules the kit applies, in the recommendation's words (PD, 28 Nov 2026: "You can replace all module calls
// with the kit")
export const KIT_RULES = [
  { id: 'K1', key: 'kit', t: 'The kit: structures, inner sets and facades that carry what homes chose', say: 'Per room set, structures (the box), inner sets and facades (the whole front, drawers included) are ranked by what their cabinets carried on R2P quotes in the 12 months; those inside the 99% line, or chosen by 1% or more of either brand\'s homes in the room, are the kit. A part kept for one room is in the kit for all; one kit for both brands; no finish.' },
  { id: 'K2', key: 'preset', t: 'A configuration: keep', say: 'A cabinet whose structure, inner set and facade are in the kit, and which is among its structure\'s most chosen fabrications (until they carry 99% of the structure\'s pieces, as many as that takes), keeps its code as a configuration.' },
  { id: 'K3', key: 'same', t: 'The same as a configuration: merge into it', say: 'A cabinet with the same structure, inner set and facade as a configuration (a twin in the other brand, a copy in another room, another width range) folds into the configuration.' },
  { id: 'K4', key: 'buildable', t: 'Buildable from the kit: merge into the kit', say: 'A cabinet whose parts are all in the kit but which is not a configuration can still be built from the kit: its code goes.' },
  { id: 'K5', key: 'out', t: 'A part not in the kit: take out', say: 'A cabinet that needs a structure, inner set or facade outside the kit is taken out, with its nearest configuration named: closed to new designs while homes chose it (gone once they are installed), discontinued if no home chose it in 12 months, reviewed if it is too new to judge.' },
  { id: 'K6', key: 'follows', t: 'Fillers, end panels and shelves follow their use', say: 'A module that is not a cabinet stays while homes choose it; one no home chose in 12 months goes, unless it is too new to judge.' },
];
const NEW_SINCE = '2026-05-28';
/** every live module's call from the kit, in the recommendation's words: id -> { call, rule, reason, into, intoIds } */
export function kitCalls(r) {
  const out = new Map(), part = (t) => ({ structure: 'structure', inner: 'inner set', facade: 'facade' })[t];
  for (const x of r.mods) {
    const m = x.m, recent = String(x.row?.created ?? m.created ?? '') > NEW_SINCE, used = x.pieces > 0;
    let c;
    if (!x.cab) c = used ? { call: 'Keep', rule: 'K6', reason: `Not a cabinet (a filler, end panel or shelf) and homes chose it on R2P quotes: it stays.` } : recent ? { call: 'Keep', rule: 'K6', reason: 'Not a cabinet, no home has chosen it yet, and it is too new to judge: it stays for now.' } : { call: 'Discontinue', rule: 'K6', reason: 'Not a cabinet, and no home chose it in the 12 months to R2P: it goes.' };
    else if (x.outcome === 'preset') c = { call: 'Keep', rule: 'K2', reason: 'A configuration of the kit: its structure, inner set and facade are in the kit, and it is among its structure\'s most chosen. It keeps its code.' };
    else if (x.outcome === 'same') c = { call: 'Merge', rule: 'K3', into: x.to.code, intoIds: [{ id: x.to.id, set: x.to.set, code: x.to.code }], reason: `The same structure, inner set and facade as ${x.to.code}, a configuration: it folds into it.` };
    else if (x.outcome === 'buildable') c = { call: 'Merge', rule: 'K4', into: 'the kit, buildable', reason: 'Its structure, inner set and facade are all in the kit, so it can still be built; it is not a configuration, so its code goes.' };
    else {
      const miss = (x.missing ?? []).map(part).join(' and ') || 'part', near = x.to ? ` Nearest configuration: ${x.to.code} (${x.to.how}).` : ' No configuration near it.';
      c = used ? { call: 'Close to new designs', rule: 'K5', reason: `Its ${miss} is not in the kit. Homes chose it, so it closes to new designs and goes once the homes in flight are installed.${near}` }
        : recent ? { call: 'Review', rule: 'K5', reason: `Its ${miss} is not in the kit, but it is too new to judge.${near}` }
        : { call: 'Discontinue', rule: 'K5', reason: `Its ${miss} is not in the kit and no home chose it in the 12 months to R2P: it goes.${near}` };
      if (x.to) c.near = { id: x.to.id, set: x.to.set, code: x.to.code };
    }
    out.set(m.id, { ...c, outcome: x.outcome ?? 'follows' });
  }
  return out;
}

/** a room set's modules as the page lists them, and the names of their parts: the same at every line, sent once */
/** each kit part's category for each brand (PD, 29 Nov 2026: "showcase the module's new system with structure, inner
 * and facade separately ... which ones go in A, B, and C for HomeLane DesignCafe"): per room and part type, parts are
 * ranked by the pieces each brand's cabinets on them carried on R2P quotes; a part outside the kit is C; inside it, A
 * to the A line of the brand's pieces, B past it (the kit's own lines decide what is in it). A part the brand did not
 * use is not on its list (it may be the other brand's). */
export function kitBrandTiers(r, { aLine = 0.95 } = {}) {
  const out = {};
  for (const [set, types] of Object.entries(r.partRows)) {
    out[set] = {};
    for (const [t, rows] of Object.entries(types)) {
      const parts = rows.map((p) => {
        const pcs = { HL: 0, DC: 0 }, lead = { HL: null, DC: null }, top = { HL: -1, DC: -1 };
        for (const x of p.mods) { const b = x.brand === 'DC' ? 'DC' : 'HL'; pcs[b] += x.pieces ?? 0; if ((x.pieces ?? 0) > top[b]) { top[b] = x.pieces ?? 0; lead[b] = x.m.id; } }
        const fab = t === 'structure' ? (r.byStructure.get(p.key) ?? []).filter((f) => f.preset).map((f) => ({ code: f.lead.m.code, brand: f.lead.brand, pieces: f.pieces, inner: f.inner, facade: f.facade })) : [];
        // in the kit if kept for any room (one kit: a part kept for one room is in the kit for all)
        return { key: p.key, label: p.label, status: p.status, inKit: r.kept ? r.kept[t].has(p.key) : p.status !== 'out', pieces: pcs, lead, share: p.share ?? null, presets: fab, c: { HL: null, DC: null }, sh: { HL: 0, DC: 0 } };
      });
      for (const b of ['HL', 'DC']) {
        const used = parts.filter((x) => x.pieces[b] > 0).sort((x, y) => y.pieces[b] - x.pieces[b]), tot = used.reduce((a, x) => a + x.pieces[b], 0); let run = 0;
        for (const x of used) { const at = tot ? run / tot : 0; run += x.pieces[b]; x.sh[b] = tot ? x.pieces[b] / tot : 0; x.c[b] = !x.inKit ? 'C' : at < aLine ? 'A' : 'B'; }
      }
      for (const x of parts) x.cat = ['A', 'B', 'C'].find((c) => x.c.HL === c || x.c.DC === c) ?? (x.inKit ? 'B' : 'C');
      out[set][t] = parts.sort((x, y) => (y.pieces.HL + y.pieces.DC) - (x.pieces.HL + x.pieces.DC));
    }
  }
  return out;
}

export function kitModules(set) {
  const D = loadKit(), names = {};
  const modules = D.mods.filter((x) => x.set === set && x.cab).map((x) => { for (const t of ['structure', 'inner', 'facade']) names[x.parts[t]] = x.labels[t]; return { id: x.m.id, code: x.m.code, name: x.m.name, brand: x.brand, group: x.m.group, pieces: x.pieces, cost: Math.round(x.cost), homes: x.homes.HL.length + x.homes.DC.length, s: x.parts.structure, i: x.parts.inner, f: x.parts.facade }; }).sort((a, b) => b.pieces - a.pieces);
  for (const x of D.mods) if (x.cab) for (const t of ['structure', 'inner', 'facade']) names[x.parts[t]] ??= x.labels[t];
  return { set, modules, names, follows: D.mods.filter((x) => x.set === set && !x.cab).length };
}

/** what the page shows of one room set at a set of lines: the numbers, the kit's parts, each structure's fabrications and
 * every module's outcome (by id) */
export function kitView(r, set) {
  const part = (p) => ({ key: p.key, label: p.label, cost: Math.round(p.cost), pieces: p.pieces, homes: p.homes, share: p.share, of: p.of, at: p.at, status: p.status, modules: p.mods.length, lead: [...p.mods].sort((a, b) => b.pieces - a.pieces)[0]?.m.id ?? null,
    widths: p.mods.reduce((w, x) => (x.m.size?.w ? [Math.min(w[0], x.m.size.w[0]), Math.max(w[1], x.m.size.w[1])] : w), [Infinity, -Infinity]).map((v) => (Number.isFinite(v) ? v : null)),
    presets: (r.byStructure.get(p.key) ?? []).filter((f) => f.preset).length });
  // outcome, the parts missing from the kit, and where it goes: [outcome, missing, to id, to code, how]
  const outcomes = Object.fromEntries(r.mods.filter((x) => x.set === set && x.cab).map((x) => [x.m.id, [x.outcome, (x.missing ?? []).join(','), x.to?.id ?? null, x.to?.code ?? null, x.to?.how ?? null]]));
  // each of this room's structures with its fabrications in the kit, presets first (parts by key; the page names them)
  const fab = {}; for (const p of r.partRows[set].structure) { const list = r.byStructure.get(p.key); if (list) fab[p.key] = list.map((f) => ({ i: f.inner, f: f.facade, preset: f.preset, lead: { id: f.lead.m.id, code: f.lead.m.code, brand: f.lead.brand, set: f.lead.set }, pieces: f.pieces, cost: Math.round(f.cost), homes: f.h, modules: f.mods.length })).sort((a, b) => b.preset - a.preset || b.pieces - a.pieces); }

  return { settings: r.settings, made: r.made, cube: r.cube, kit: r.kit, presets: r.presets, sets: r.sets, set,
    parts: Object.fromEntries(Object.entries(r.partRows[set]).map(([t, rows]) => [t, rows.map(part)])), fabrications: fab, outcomes };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const t0 = Date.now(), r = kit();
  console.log(`the module kit (${Date.now() - t0} ms): ${r.kit.structure} structures, ${r.kit.inner} inner sets, ${r.kit.facade} facades; ${r.presets} configurations`);
  for (const [set, s] of Object.entries(r.sets)) console.log(`  ${set.padEnd(10)} cabinets ${s.cabinets} (${s.used} used): structures ${s.parts.structure.used}->${s.parts.structure.kit}, inner sets ${s.parts.inner.used}->${s.parts.inner.kit}, facades ${s.parts.facade.used}->${s.parts.facade.kit} | configuration ${s.outcome.preset}, same ${s.outcome.same}, buildable ${s.outcome.buildable}, out ${s.outcome.out} (${s.usedOut} used) | pieces kept ${(100 * s.piecesKept / s.pieces).toFixed(1)}% | homes with an out module HL ${s.outHomes.HL}/${s.homes.HL}, DC ${s.outHomes.DC}/${s.homes.DC}`);
}
