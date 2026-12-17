// SKU Creator V3, loop W1: the loft (Atom: "Lofts box: full top, no back"), over a wardrobe or over the kitchen's wall row;
// one or two shutters, plain or glass in an aluminium frame; Handle, G-profile or push to open; a top filler as a frame
// loft has (none, or 100 to 300). Nucleus's fronts (data/loft-layouts.json), its rules src/rules/loft.mjs, its checks
// src/checks-loft.mjs on top of the base box's. PD, 10 Dec 2026: "Start the next loop ... till all the loops are completed".
import fs from 'node:fs';
import path from 'node:path';
import { W1_RULES_VERSION, LOFT } from '../rules/loft.mjs';
import { MAKERS } from '../makers.mjs';
import { buildUnit } from '../unit.mjs';
import { checkUnit } from '../checks.mjs';
import { checkLoft } from '../checks-loft.mjs';
import { widthsOf, heightsOf, rulesOf, cfgOf, shaped } from '../loftcfg.mjs';
export { widthsOf, cfgOf };

const ROOT = path.resolve(import.meta.dirname, '../..');
const DATA = () => JSON.parse(fs.readFileSync(path.join(ROOT, 'data/loft-layouts.json'), 'utf8'));
export const id = 'W1';
export const title = 'Loft';
export const construct = 'Loft box';
export const box = 'Lofts box: full top, no back';
export const rulesVersion = W1_RULES_VERSION;
export const options = { top: 'full', back: 'none', bottom: true, stands_on: 'unit or wall', corner: false };
export const layouts = () => DATA().loops.W1.map((l) => ({ ...l, box: 'loft' }));
const layoutOf = (key) => layouts().find((l) => l.key === key);
export const configKey = (c) => `${construct}|${JSON.stringify(options)}|${c.layout}|${c.opening}`;
export function build(c) { const L = layoutOf(c.layout); return buildUnit(shaped(L, c), cfgOf(c), rulesOf(L)); }
// the base box's checks that don't speak to a loft: its counter height and its back
const NOT_LOFT = new Set(['K1.height.counter', 'K1.height']);
export const check = (u) => [...checkUnit(u, rulesOf(layoutOf(u.layout))).filter((r) => !NOT_LOFT.has(r.id)), ...checkLoft(u)];
export function configs() {
  const out = [];
  for (const L of layouts()) for (const opening of Object.keys(L.openings)) {
    const w = widthsOf(L), widths = [...new Set([w.min, w.min + 137, ...w.usual, w.max])].filter((x) => x >= w.min && x <= w.max).sort((a, b) => a - b);
    for (const maker of Object.keys(MAKERS)) for (const H of [400, 592, 720, 912, 1296]) for (const W of widths) for (const on of ['wardrobe', 'wall']) for (const D of LOFT.depths[on]) for (const top of L.key.includes('A') ? [0] : [0, 100, 300]) {
      if (top && H - top < 300) continue; // a shutter at least 300 high
      for (const hand of ['S', 'A'].includes(L.key) ? ['L', 'R'] : ['L']) out.push({ layout: L.key, opening, maker, H, W, D, on, top, hand, shelves: H >= 592 ? 1 : 0 });
    }
  }
  return out;
}
export function coverage() {
  const rows = JSON.parse(fs.readFileSync(path.join(ROOT, '.data/module-map.json'), 'utf8')).rows.filter((r) => r.call === 'built' && r.construct === 'Loft box');
  return rows.map((r) => {
    const c = r.code, opening = /^GP-/.test(c) ? 'G-profile' : /PO/.test(c) ? 'Push' : 'Handle';
    if (/-LU-/.test(c)) return { ...pick(r), status: 'not covered', why: "a loft's lift-up flap (up to 900 wide): its own pass with the wall lift-ups' power factor" };
    if (/LBL(PO)?-\dS-v1-DC/.test(c)) return { ...pick(r), status: 'not covered', why: "DesignCafe's wooden frame shutter with glass infill: a front of its own, a later pass" };
    const layout = /2AGS/.test(c) ? '(A|A)' : /1AGS/.test(c) ? 'A' : /-2S/.test(c) ? '(S|S)' : 'S', L = layoutOf(layout), diffs = ['its height on the 32 mm grid (Nucleus: any height 400 to 1,300)'];
    if (!L.openings[opening]) return { ...pick(r), layout, opening, status: 'not covered', why: `Nucleus has no ${opening} front set for ${L.label} to read` };
    if (/LF&S/.test(c)) diffs.push("a frame loft (Nucleus: a 100 mm frame and shutters): V3 builds the loft box, with the frame's 100 mm top as its top filler");
    if (/100 To 300|Top Filler 300/.test(c)) diffs.push('its top filler 100 to 300, an option of the loft box');
    if (/-DC/.test(c)) diffs.push("DesignCafe's, on the same box and fronts");
    if (/(^|-)DW-/.test(c)) diffs.push('the Doowup line, on the same box and fronts');
    return { ...pick(r), layout, opening, key: configKey({ layout, opening }), status: diffs.length > 1 ? 'covered with a difference' : 'covered', diffs };
  });
}
const pick = (r) => ({ id: r.id, code: r.code, name: r.name, brand: r.brand, homes: r.homes_last_year, pieces: r.pieces_last_year });
