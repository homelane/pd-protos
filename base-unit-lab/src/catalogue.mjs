// Base Unit Lab: what the business uses of the standard kitchen base unit, read once from Project Atom (Catalogue
// Consolidation) and the Nucleus catalogue as SKU Creator V2 staged it, read-only, into .data/catalogue.json:
//   - the sizes the box is sold at: each height and depth, by the pieces on last year's R2P quotes (the box is drawn at
//     the most sold, 700 mm high and 560 deep, never at a size nobody buys);
//   - each front layout homes chose on the standard box (Atom's carcass type C1, src/carcass.mjs there), and for each way
//     of opening it (handle, G-profile, Gola) its most used unit's fronts as Nucleus writes them: each front's kind and its
//     width, height and place as formulas in W and H (src/formula.mjs works them out at any size); the homes that reached
//     R2P last year with it (a home counted once), its pieces and the heights they were made at;
//   - the box's place among every kitchen base unit: each of Atom's carcass types, its homes and pieces, and what would
//     change to make it the standard box; how many homes the standard box serves in full alone, and with those changes.
// Homes, pieces and codes only: no cost or price is read.
// It runs on SKU Creator V2's tsx, to read Nucleus's front formulas with V2's own reader (packages/nucleus families.ts).
//   npm run catalogue      (after npm run baseunits and npm run carcass in Catalogue Consolidation Alterego)
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { createRequire } from 'node:module';
import { evalFormula } from './formula.mjs';

const ROOT = path.resolve(import.meta.dirname, '..');
export const ATOM = process.env.LAB_ATOM ?? path.resolve(ROOT, '../Catalogue Consolidation Alterego/.data');
export const V2 = process.env.LAB_V2 ?? path.resolve(ROOT, '../SKU Creator V2');
export const STAGE = process.env.LAB_STAGE ?? path.join(V2, '.data/nucleus/preprod-2026-11-06');
export const OUT = path.join(ROOT, '.data', 'catalogue.json');
export const STANDARD = 'box|panel|flat rails|panel|panel';
const OPENINGS = ['Handle', 'G-profile', 'Gola'];

/** a front's kind from its Nucleus name and type */
export function frontKind(name, type) {
  const n = `${name ?? ''} ${type ?? ''}`;
  if (/drawer|facia|fascia|\bDF\b|DF$|SMDF/i.test(n)) return 'drawer';
  if (/filler|\bFL\b/i.test(n)) return 'fixed';
  return 'door';
}

/** what would change to make a carcass type the standard box, in words ([] when it is the standard box) */
export function changes(recipe) {
  const out = [];
  if (recipe.joined) out.push('two or more boxes joined at a shared panel');
  if (recipe.side === 'frame') out.push('side frames, not a closed box');
  if (recipe.top !== 'flat rails') out.push({ 'upright rails': 'upright top rails in place of flat ones', 'flat and upright rails': 'one upright top rail', panel: 'a full top in place of the rails', 'L panel': 'an L-shaped top', none: 'no top' }[recipe.top] ?? recipe.top);
  if (recipe.bottom !== 'panel') out.push({ none: 'no bottom', rails: 'bottom rails in place of a bottom panel', 'L panel': 'an L-shaped bottom' }[recipe.bottom] ?? recipe.bottom);
  if (recipe.back !== 'panel') out.push({ none: 'an open back', rails: 'rails in place of a back panel', frame: 'a back frame' }[recipe.back] ?? recipe.back);
  for (const e of recipe.extra ?? []) out.push(`with ${e}`);
  return out;
}

/** the most sold heights first: [[H, pieces]] from a set of codes' R2P sizes ('WxDxH') */
function sizesOf(ids, dimsOf) {
  const H = new Map(), D = new Map(); let n = 0;
  for (const id of ids) for (const [d, p] of dimsOf(id) ?? []) { const [, dd, hh] = String(d).split('x').map(Number); if (!Number.isFinite(hh)) continue; n += p; H.set(hh, (H.get(hh) ?? 0) + p); D.set(dd, (D.get(dd) ?? 0) + p); }
  const sort = (m) => [...m].sort((a, b) => b[1] - a[1]);
  return { pieces: n, heights: sort(H), depths: sort(D) };
}

export function buildCatalogue({ carcass, fronts, homes, dimsOf }) {
  const units = carcass.units, std = carcass.types.find((t) => t.key === STANDARD);
  if (!std) throw new Error('no standard box among Atom\'s carcass types');
  const idx = new Map(units.map((u, i) => [u.id, i]));
  // each home's units, as indexes; a home counted once in each set
  const homesWith = (set) => { let HL = 0, DC = 0; for (const [br, us] of homes) if (us.some((i) => set.has(i))) br === 'HL' ? HL++ : DC++; return { HL, DC, all: HL + DC }; };
  // the box is drawn at the size it is sold at most
  const sold = sizesOf(units.filter((u) => u.type === std.id).map((u) => u.id), dimsOf);
  const H = sold.heights[0]?.[0] ?? 700, D = sold.depths[0]?.[0] ?? 560;
  const at = (f, W = 600) => { const v = { W, H, D, T: 18, F: 100, S: 0 }; return ['w', 'h', 'x', 'z'].map((k) => (String(f[k] ?? '').trim() === '' ? 0 : evalFormula(f[k], v))); };
  const inBox = (fs) => fs.length && fs.every((f) => { const [w, h, , z] = at(f); return w > 0 && h > 0 && z >= 0 && z + h <= H + 1; });
  // the layouts: Atom's rules on the standard box, a glass front folded into the same layout, kept at 720 mm high
  const byLabel = new Map();
  for (const r of carcass.rules.filter((x) => x.type === std.id)) {
    const label = r.label.replace(/\bglass /g, '').replace(/\s+/g, ' ').trim();
    if (!byLabel.has(label)) byLabel.set(label, { label, look: r.look, rules: [], codes: [] });
    const L = byLabel.get(label); L.rules.push(r.id); L.codes.push(...r.codes);
  }
  const layouts = [];
  for (const L of byLabel.values()) {
    const us = L.codes.map((id) => units[idx.get(id)]);
    const openings = {};
    for (const op of OPENINGS) {
      const mine = us.filter((u) => u.opening === op);
      // every front inside the box at the sold height (one Nucleus unit draws a front at 1,081 mm: left out)
      const ok = mine.filter((u) => inBox(fronts(u.id)));
      if (!ok.length) continue;
      const lead = [...ok].sort((a, b) => (b.homes.HL + b.homes.DC) - (a.homes.HL + a.homes.DC) || b.pieces - a.pieces)[0];
      const set = new Set(mine.map((u) => idx.get(u.id))), sz = sizesOf(mine.map((u) => u.id), dimsOf);
      openings[op] = {
        code: lead.code, refW: 600, codes: mine.length, heights: sz.heights.slice(0, 8), depths: sz.depths.slice(0, 4), w: (() => { const a = mine.map((u) => u.w?.[0]).filter(Number.isFinite), b = mine.map((u) => u.w?.[1]).filter(Number.isFinite); return a.length ? [Math.min(...a), Math.max(...b)] : null; })(), used: mine.filter((u) => u.homes.HL + u.homes.DC).length, pieces: mine.reduce((t, u) => t + u.pieces, 0), homes: homesWith(set),
        // each front: its kind, and its width, height, left edge and bottom edge as Nucleus's formulas in W and H
        fronts: fronts(lead.id).map((f) => ({ name: f.name, type: f.type, kind: frontKind(f.name, f.type), w: f.w, h: f.h, x: f.x || '0', z: f.z || '0' })),
      };
    }
    if (!Object.keys(openings).length) continue;
    const set = new Set(L.codes.map((id) => idx.get(id)));
    layouts.push({ key: L.look, label: L.label, rules: L.rules, codes: L.codes.length, homes: homesWith(set), pieces: us.reduce((t, u) => t + u.pieces, 0), openings });
  }
  layouts.sort((a, b) => b.homes.all - a.homes.all);
  // the standard box among every kitchen base unit
  const types = carcass.types.map((t) => ({ id: t.id, name: t.name, codes: t.codes.length, used: t.used, homes: t.homes, pieces: t.pieces, standard: t.key === STANDARD, changes: changes(t.recipe) }));
  const ofTypes = (ids) => new Set(units.map((u, i) => [u, i]).filter(([u]) => ids.has(u.type)).map(([, i]) => i));
  const servedBy = (ids) => { const ok = ofTypes(ids); let n = 0; for (const [, us] of homes) if (us.every((i) => ok.has(i))) n++; return n; };
  // the family: the same two side panels, with a choice of top (flat rails, upright rails, a full top), bottom (a panel,
  // rails, none) and back (a panel, rails, open); not an L corner, a frame, boxes joined or a unit with extra panels
  const R = new Map(carcass.types.map((t) => [t.id, t.recipe]));
  const inFamily = (id) => { const r = R.get(id); return r.side === 'panel' && !r.joined && r.top !== 'L panel' && r.bottom !== 'L panel' && !(r.extra ?? []).length; };
  for (const t of types) t.family = inFamily(t.id);
  const fam = new Set(types.filter((t) => t.family).map((t) => t.id));
  return {
    made: new Date().toISOString(), H, D, standard: std.id, sold,
    rule: 'Atom\'s carcass types (Catalogue Consolidation src/carcass.mjs) and the fronts of each layout\'s most used unit as Nucleus writes them (formulas in W and H, read with SKU Creator V2\'s reader); homes are those that reached R2P in the last year, a home counted once; sizes are the pieces on their R2P quotes',
    layouts,
    coverage: {
      homes: homes.length, pieces: carcass.types.reduce((t, x) => t + x.pieces, 0), types,
      standardAlone: servedBy(new Set([std.id])), family: servedBy(fam), familyTypes: [...fam], all: servedBy(new Set(types.map((t) => t.id))),
      familyPieces: types.filter((t) => t.family).reduce((a, t) => a + t.pieces, 0), standardPieces: std.pieces,
    },
    steps: carcass.steps,
  };
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const read = (f) => { if (!fs.existsSync(f)) throw new Error(`missing ${f}: build it first (npm run baseunits and npm run carcass in Catalogue Consolidation Alterego)`); return JSON.parse(fs.readFileSync(f, 'utf8')); };
  const carcass = read(path.join(ATOM, 'base-units-carcass.json')), year = read(path.join(ATOM, 'year.json'));
  const Y = new Map(year.modules.map((m) => [m.id, m.dims]));
  // the fronts as Nucleus writes them, read with V2's reader from its staged copy (read-only)
  const { draftSpecs } = await import(pathToFileURL(path.join(V2, 'packages/nucleus/src/families.ts')).href);
  const { DatabaseSync } = createRequire(import.meta.url)('node:sqlite');
  const st = new DatabaseSync(path.join(STAGE, 'staging.sqlite'), { readOnly: true });
  const specs = draftSpecs(st, new Set(carcass.units.map((u) => Number(u.id))), path.basename(STAGE));
  st.close();
  const fronts = (id) => (specs.get(Number(id))?.fronts ?? []).filter((f) => !/^ns$/i.test(f.type) && !/no shutter/i.test(f.name));
  const r = buildCatalogue({ carcass, fronts, homes: read(path.join(ATOM, 'base-units-homes.json')).homes, dimsOf: (id) => Y.get(id) });
  fs.mkdirSync(path.dirname(OUT), { recursive: true });
  fs.writeFileSync(OUT, JSON.stringify(r, null, 1));
  console.log(JSON.stringify({ msg: 'the standard base unit as the business uses it', H: r.H, D: r.D, heights: r.sold.heights.slice(0, 6).map(([h, n]) => `${h}: ${n} (${Math.round((100 * n) / r.sold.pieces)}%)`), layouts: r.layouts.map((l) => `${l.label}: ${l.homes.all} homes, ${Object.keys(l.openings).join('/')}`), coverage: { homes: r.coverage.homes, standardAlone: r.coverage.standardAlone, family: r.coverage.family } }, null, 1));
}
