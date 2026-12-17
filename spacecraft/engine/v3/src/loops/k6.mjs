// SKU Creator V3, loop K6: the kitchen base L corner unit (Nucleus BLC2S; Atom: full top, back, on legs, corner). Built
// ahead of its turn because PD asked for the third corner fitting HomeLane sells, Hettich's Cargo three-quarter carousel
// (10 Dec 2026: "It doesn't have all the styles that I gave you"); it needs the L corner's carcass, which is K6's.
// What it builds: the L corner with its folding door, Handle or G-profile, bare with 0 to 3 L-shaped shelves (as many as the door zone holds, K1's shutter rule) or with the
// carousel, at every maker and height and the widths homes bought. Plugged into src/loop.mjs like K1 and K2.
import fs from 'node:fs';
import path from 'node:path';
import { RULES } from '../rules/kitchen-base.mjs';
import { LRULES, K6_RULES_VERSION } from '../rules/kitchen-lcorner.mjs';
import { MAKERS } from '../makers.mjs';
import { buildLUnit } from '../lunit.mjs';
import { checkL } from '../checks-l.mjs';

const ROOT = path.resolve(import.meta.dirname, '../..');
const ATOM = process.env.V3_ATOM ?? path.resolve(ROOT, '../Catalogue Consolidation Alterego/.data');
export const id = 'K6';
export const title = 'Kitchen base L corner unit';
export const construct = 'Base box';
export const box = 'Base box: full top, back, on legs, corner';
export const options = { top: 'full', back: 'back', bottom: true, stands_on: 'legs', gola: false, corner: 'L' };
export const OPENINGS = ['Handle', 'G-profile'];
export const FITTINGS = ['carousel'];
export const rulesVersion = K6_RULES_VERSION;
export const layouts = () => [{ key: 'L', label: 'L corner, 2 shutters', openings: { Handle: {}, 'G-profile': {} } }];

export const configKey = (c) => `${construct}|${JSON.stringify(options)}|${c.layout}|${c.opening}${c.fitting ? `|${c.fitting}` : ''}`;
export const build = (c) => buildLUnit(c);
export const check = (u) => checkL(u);

/** every configuration: each opening, maker and height; the range's ends, the usual sizes and an odd width; bare with
 *  0 to as many shelves as each holds, or the carousel from its least carcass */
export function configs() {
  const out = [], [lo, hi] = LRULES.widths, widths = [...new Set([lo, lo + 137, ...LRULES.usual, Math.round((lo + hi) / 2), hi])].sort((a, b) => a - b);
  for (const opening of OPENINGS) for (const maker of Object.keys(MAKERS)) for (const H of RULES.box.heights) for (const W of widths) {
    const base = { layout: 'L', opening, maker, H, W };
    const most = buildLUnit({ ...base, shelves: 0 }).shelvesMax;
    for (let shelves = 0; shelves <= most; shelves++) out.push({ ...base, shelves });
    if (W >= LRULES.carousel.minCarcass) out.push({ ...base, fitting: 'carousel', shelves: 0 });
  }
  return out;
}

/** each in-scope module mapped to K6's box, against what K6 builds */
export function coverage() {
  const rows = JSON.parse(fs.readFileSync(path.join(ROOT, '.data/module-map.json'), 'utf8')).rows.filter((r) => r.call === 'built' && r.box === box);
  const units = new Map(JSON.parse(fs.readFileSync(path.join(ATOM, 'base-units.json'), 'utf8')).units.map((u) => [u.id, u]));
  return rows.map((r) => {
    const u = units.get(r.id), diffs = [];
    if (!u) return { ...pick(r), status: 'not covered', why: "no base-unit record in Atom (its layout isn't known)" };
    if (u.look !== 'L:S1') return { ...pick(r), layout: u.look, status: 'not covered', why: `layout ${u.look} isn't one K6 builds` };
    const opening = u.grip;
    if (!OPENINGS.includes(opening)) return { ...pick(r), layout: 'L', opening, status: 'not covered', why: `opening ${opening} isn't one K6 builds` };
    diffs.push(`height ${heightOf(u)} mm today, ${RULES.box.H} mm in V3 (the 32 mm grid)`);
    const off = (u.widths ?? []).filter(([W]) => W < LRULES.widths[0] || W > LRULES.widths[1]);
    if (off.length) diffs.push(`made outside its range (${off.map(([W]) => W).join(', ')} mm): moves into ${LRULES.widths.join(' to ')} mm`);
    diffs.push('its one shelf is one of 0 to 3 adjustable L-shaped shelves; the carousel is offered on the same box');
    if (u.semi) diffs.push('a semi-modular grade (materials), on the same box and fronts');
    return { ...pick(r), layout: 'L', opening, key: configKey({ layout: 'L', opening }), status: 'covered with a difference', diffs };
  });
}
const pick = (r) => ({ id: r.id, code: r.code, name: r.name, brand: r.brand, homes: r.homes_last_year, pieces: r.pieces_last_year });
const heightOf = (u) => { const h = u.use?.heights ?? u.heights; return Array.isArray(h) && h.length ? h[0][0] : 700; };
