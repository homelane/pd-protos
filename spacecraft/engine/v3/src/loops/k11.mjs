// SKU Creator V3, loop K11: the kitchen wall lift-ups (Nucleus W1TL, W1TLAG, WDLAG-v1; Atom: "Wall box: full top, back"
// with a lift front): K7's wall box with one front on a stay lift (plain or glass in an aluminium frame), or two glass fronts
// on a bi-fold lift; the lift picked by its power factor. PD, 10 Dec 2026: "Start the next loop ... till all the loops are
// completed".
import fs from 'node:fs';
import path from 'node:path';
import { K11_RULES_VERSION } from '../rules/kitchen-wall.mjs';
import { MAKERS } from '../makers.mjs';
import { buildUnit } from '../unit.mjs';
import { checkUnit } from '../checks.mjs';
import { checkWall, checkLift, checkGolaWall } from '../checks-wall.mjs';
import { widthsOf, heightsOf, rulesOf, cfgOf } from '../wallcfg.mjs';

const ROOT = path.resolve(import.meta.dirname, '../..');
const DATA = () => JSON.parse(fs.readFileSync(path.join(ROOT, 'data/wall-layouts.json'), 'utf8')).loops;
export const id = 'K11';
export const title = 'Kitchen wall lift-up';
export const construct = 'Wall box';
export const box = 'Wall box: full top, back';
export const rulesVersion = K11_RULES_VERSION;
export const options = { top: 'full', back: 'back', bottom: true, stands_on: 'wall', corner: false, lift: true };
// a Gola lift-up takes the plain fronts (Nucleus's Gola wall fronts are its plain ones; K8), its bottom short of the front
export const layouts = () => DATA().K11.map((l) => ({ ...l, box: 'wall', openings: { ...l.openings, Gola: { ...l.openings.Handle, code: `Gola-${l.openings.Handle.code}` } } }));
const layoutOf = (key) => layouts().find((l) => l.key === key);
export const configKey = (c) => `${construct}|${JSON.stringify(options)}|${c.layout}|${c.opening}`;
export function build(c) { const L = layoutOf(c.layout); return buildUnit(L, cfgOf({ ...c, shelves: 0 }), rulesOf(L)); }
export const check = (u) => { const L = layoutOf(u.layout); return [...checkUnit(u, rulesOf(L)).filter((r) => r.id !== 'K1.height.counter'), ...checkWall(u, heightsOf(L)), ...checkLift(u), ...(u.opening === 'Gola' ? checkGolaWall(u) : [])].filter((r) => !(u.opening === 'Gola' && r.id === 'K2.top')); };
export function configs() {
  const out = [];
  for (const L of layouts()) for (const opening of Object.keys(L.openings)) {
    const w = widthsOf(L), widths = [...new Set([w.min, w.min + 73, Math.round((w.min + w.max) / 2), w.max, ...w.usual])].filter((x) => x <= w.max).sort((a, b) => a - b);
    for (const maker of Object.keys(MAKERS)) for (const H of heightsOf(L)) for (const W of widths) out.push({ layout: L.key, opening, maker, H, W });
  }
  return out;
}
export function coverage() {
  const rows = JSON.parse(fs.readFileSync(path.join(ROOT, '.data/module-map.json'), 'utf8')).rows.filter((r) => r.call === 'built' && /^Wall box/.test(r.box) && /W1TL|WDL|W1LFTM/.test(r.code));
  return rows.map((r) => {
    const c = r.code.replace(/^(GP-|Gola-|Non[- ]Gola-)?(DW-)?/, ''), opening = /^GP-/.test(r.code) ? 'G-profile' : /^Gola/.test(r.code) ? 'Gola' : 'Handle';
    const layout = /^WDL/.test(c) ? 'TT' : /^W1TLAG/.test(c) ? 'TA' : 'T', L = layoutOf(layout), diffs = ['its height on the 32 mm grid (300 as 304, 350 as 336 or 368, 400; a bi-fold 600 as 592, 700 as 720)'];
    if (!L.openings[opening]) return { ...pick(r), layout, opening, status: 'not covered', why: `Nucleus has no ${opening} front set for ${L.label} to read` };
    if (/PO/.test(c)) diffs.push('a lift with a pull-out today ("PO"): V3 builds the lift front; the pull-out a later option');
    if (/W1LFTM/.test(c)) diffs.push("DesignCafe's lift module, built as V3's stay lift");
    if (/QP/.test(c)) diffs.push("QP's (DesignCafe's sub-brand), on the same box and fronts");
    if (/430/.test(r.code)) diffs.push("430 mm deep today, 330 in V3 (the run's wall depth)");
    if (/-DC/.test(r.code)) diffs.push("DesignCafe's, on the same box and fronts");
    if (/(^|-)DW-/.test(r.code)) diffs.push('the Doowup line, on the same box and fronts');
    return { ...pick(r), layout, opening, key: configKey({ layout, opening }), status: diffs.length > 1 ? 'covered with a difference' : 'covered', diffs };
  });
}
const pick = (r) => ({ id: r.id, code: r.code, name: r.name, brand: r.brand, homes: r.homes_last_year, pieces: r.pieces_last_year });
