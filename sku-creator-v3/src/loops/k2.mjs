// SKU Creator V3, loop K2: the kitchen base unit with a full top (Atom: full top, back, on legs). What it builds, what it is
// built against, and how its coverage of the existing modules is judged. Plugged into src/loop.mjs like K1.
// Its four families, from the 51 modules homes chose on this box last year (PD, 10 Dec 2026: "Start K2"):
//   P      bottle pull-out, at 150, 200 and 300 mm only (PD: pull-outs at standard widths)
//   B:S    blind corner, one shutter, left or right: Nucleus's door (W - D - 92), or a door of a set width (450, 500) with a
//          blind corner panel, bare or with Hettich's Magic Corner or CargoMan (PD: "keep the fitting with a longer blind
//          panel")
//   O      open: 0 to 3 shelves, or 1 to 3 wicker baskets at 450 and 600 mm
//   [O/D]  open over a bottom drawer, a fixed shelf over the drawer, wicker baskets above at 450 and 600 mm
import fs from 'node:fs';
import path from 'node:path';
import { RULES, K2_RULES_VERSION, widthsFor } from '../rules/kitchen-base.mjs';
import { MAKERS } from '../makers.mjs';
import { buildUnit } from '../unit.mjs';
import { checkUnit } from '../checks.mjs';
import { shaped, cfgOf } from '../k2shape.mjs';

const ROOT = path.resolve(import.meta.dirname, '../..');
const ATOM = process.env.V3_ATOM ?? path.resolve(ROOT, '../Catalogue Consolidation Alterego/.data');
export const id = 'K2';
export const title = 'Kitchen base unit, full top';
export const construct = 'Base box';
export const box = 'Base box: full top, back, on legs';
export const options = { top: 'full', back: 'back', bottom: true, stands_on: 'legs', gola: false, corner: false };
export const OPENINGS = ['Handle', 'G-profile'];
export const rulesVersion = K2_RULES_VERSION;
export const HANDS = { L: 'blind on the left', R: 'blind on the right' };
export const FITTINGS = Object.keys(RULES.corner.fittings);

export const layouts = () => JSON.parse(fs.readFileSync(path.join(ROOT, 'data/k2-layouts.json'), 'utf8')).layouts;

/** the variant a configuration is in the catalogue: a blind corner's set-width door or fitting, an open unit's baskets */
export const variantOf = (c) => (c.layout === 'B:S' ? (c.fitting ?? (c.door === 'run' || c.door == null ? '' : 'panel')) : c.baskets ? 'basket' : '');
export const configKey = (c) => `${construct}|${JSON.stringify(options)}|${c.layout}|${c.opening}${variantOf(c) ? `|${variantOf(c)}` : ''}`;

export { shaped, cfgOf };
export function build(c) { const L = layouts().find((l) => l.key === c.layout); return buildUnit(shaped(L, c), cfgOf(c)); }
export function check(u) { return checkUnit(u); }

/** every configuration the loop builds and checks: each layout, opening, hand, door shape and fitting, each maker and
 *  height, the widths it is made at, and every shelf or basket count it holds */
export function configs(Ls = layouts()) {
  const out = [], C = RULES.corner;
  const probe = (c) => buildUnit(shaped(Ls.find((l) => l.key === c.layout), c), cfgOf(c));
  for (const L of Ls) for (const opening of Object.keys(L.openings)) {
    const w = widthsFor(L.key);
    const widths = w.kind === 'standard' ? w.list : L.key === 'B:S' ? [...new Set([w.min, 950, 1037, 1100, 1102, 1152, 1200, w.max])] : [...new Set([w.min, w.min + 137, ...w.usual, w.max])].sort((a, b) => a - b);
    for (const maker of Object.keys(MAKERS)) for (const H of RULES.box.heights) for (const W of widths) {
      const base = { layout: L.key, opening, maker, H, W };
      if (L.key === 'P') { out.push(base); continue; }
      if (L.key === 'B:S') {
        for (const hand of ['L', 'R']) {
          const shapes = [];
          if (W - RULES.box.D - 92 >= C.runDoorMin) shapes.push({ door: 'run' });
          for (const E of C.doors) {
            shapes.push({ door: E });
            for (const f of FITTINGS) if (C.fittings[f].doors.includes(E) && W >= C.fittings[f].minCarcass) shapes.push({ door: E, fitting: f });
          }
          for (const s of shapes) {
            const c = { ...base, hand, ...s };
            if (s.fitting) { out.push(c); continue; }
            const most = probe(c).shelvesMax;
            for (let shelves = 0; shelves <= most; shelves++) out.push({ ...c, shelves });
          }
        }
        continue;
      }
      // open, and open over a drawer: shelves (open units), or baskets at the basket's widths
      const p = probe(base);
      if (L.key === 'O') for (let shelves = 0; shelves <= p.shelvesMax; shelves++) out.push({ ...base, shelves });
      if (RULES.basket.widths.includes(W)) for (let baskets = 1; baskets <= p.basketsMax; baskets++) out.push({ ...base, baskets });
      if (L.key === '[O/D]') out.push({ ...base, baskets: 0 });
    }
  }
  return out;
}

/** each in-scope module mapped to K2's box, against what K2 builds: covered, covered with a difference (said what), or not */
export function coverage() {
  const rows = JSON.parse(fs.readFileSync(path.join(ROOT, '.data/module-map.json'), 'utf8')).rows.filter((r) => r.call === 'built' && r.box === box);
  const units = new Map(JSON.parse(fs.readFileSync(path.join(ATOM, 'base-units.json'), 'utf8')).units.map((u) => [u.id, u]));
  const Ls = new Map(layouts().map((l) => [l.key, l]));
  return rows.map((r) => {
    const u = units.get(r.id), diffs = [];
    if (!u) return { ...pick(r), status: 'not covered', why: "no base-unit record in Atom (its layout isn't known)" };
    const key = u.look === 'S' && u.pullout ? 'P' : u.look, L = Ls.get(key);
    if (!L) return { ...pick(r), layout: key, status: 'not covered', why: `layout ${key} isn't one K2 builds` };
    const opening = key === 'O' ? 'None' : u.grip;
    if (!L.openings[opening]) return { ...pick(r), layout: key, opening, status: 'not covered', why: `opening ${opening} isn't one K2 builds` };
    diffs.push(`height ${heightOf(u)} mm today, ${RULES.box.H} mm in V3 (the 32 mm grid)`);
    const w = key === 'O' && /WB/.test(r.code) ? { kind: 'standard', list: RULES.basket.widths } : widthsFor(key), all = (u.widths ?? []).reduce((a, [, n]) => a + n, 0);
    if (w.kind === 'standard') {
      const off = (u.widths ?? []).filter(([W]) => !w.list.includes(W)), n = off.reduce((a, [, k]) => a + k, 0);
      if (off.length) diffs.push(`made at ${off.map(([W]) => W).join(', ')} mm: moves to the nearest of ${w.list.join(', ')} mm (${Math.round((100 * n) / Math.max(1, all))}% of its pieces)`);
    } else {
      const off = (u.widths ?? []).filter(([W]) => W < w.min || W > w.max);
      if (off.length) diffs.push(`made outside its range (${off.map(([W]) => W).join(', ')} mm): the run takes the rest`);
    }
    const c = { layout: key, opening, ...(key === 'B:S' ? { hand: u.hand || (/Right/.test(r.code) ? 'R' : 'L'), door: /450W-S/.test(r.code) ? 450 : 'run' } : {}), ...(/WB/.test(r.code) ? { baskets: 1 } : {}) };
    if (/450W-S/.test(r.code)) diffs.push('the 450 mm door with a blind corner panel (no fitting today)');
    if (/1RS/.test(r.code)) diffs.push('its removable shelf is one of 0 to 3 adjustable shelves');
    if (u.semi) diffs.push('a semi-modular grade (materials), on the same box and fronts');
    if (/^(GP-)?DW-/.test(r.code ?? '')) diffs.push('the Doowup line, on the same box and fronts');
    return { ...pick(r), layout: key, opening, key: configKey(c), status: diffs.length > 1 ? 'covered with a difference' : 'covered', diffs };
  });
}
const pick = (r) => ({ id: r.id, code: r.code, name: r.name, brand: r.brand, homes: r.homes_last_year, pieces: r.pieces_last_year });
const heightOf = (u) => { const h = u.use?.heights ?? u.heights; return Array.isArray(h) && h.length ? h[0][0] : 700; };
