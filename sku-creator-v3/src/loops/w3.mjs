// SKU Creator V3, loop W3: the sliding wardrobe (Atom: "Wardrobes box: full top, back", Nucleus's INSW and OLSW), composed
// of two or three bare wardrobe boxes bolted side by side, the tracks across them and the doors in their lanes, inset
// (HomeLane's) or overlay (DesignCafe's). Its internals are loop WI's, per box. Rules src/rules/sliding.mjs, builder
// src/sliding.mjs, checks src/checks-sliding.mjs on top of each box's own.
import fs from 'node:fs';
import path from 'node:path';
import { W3_RULES_VERSION, SLIDE, SLIDE_LAYOUTS } from '../rules/sliding.mjs';
import { MAKERS } from '../makers.mjs';
import { buildSliding } from '../sliding.mjs';
import { checkSlidingAll } from '../checks-sliding.mjs';

const ROOT = path.resolve(import.meta.dirname, '../..');
export const id = 'W3';
export const title = 'Sliding wardrobe';
export const construct = 'Wardrobe box';
export const box = 'Wardrobes box: full top, back (two or three, bolted)';
export const rulesVersion = W3_RULES_VERSION;
export const options = { top: 'full', back: 'back', stands_on: 'plinth', fronts: 'sliding' };
export const layouts = () => SLIDE_LAYOUTS;
export const configKey = (c) => `${construct}|${JSON.stringify(options)}|${c.layout}|${c.opening}`;
export const build = (c) => ({ ...buildSliding({ ...c, doors: Number(c.layout) }), layout: c.layout });
export const check = (s) => checkSlidingAll(s);
export function configs() {
  const out = [];
  for (const L of layouts()) for (const opening of Object.keys(L.openings)) for (const maker of Object.keys(MAKERS)) for (const H of [1712, 2000, 2128]) for (const D of SLIDE.depths)
    for (const W of [...new Set([L.widths.min, L.widths.min + 137, ...L.widths.usual, L.widths.max])]) out.push({ layout: L.key, opening, maker, H, W, D });
  return out;
}
export function coverage() {
  const rows = JSON.parse(fs.readFileSync(path.join(ROOT, '.data/module-map.json'), 'utf8')).rows.filter((r) => r.call === 'built' && r.construct === 'Wardrobe box' && /SW-|ISL2D|INSW/.test(r.code));
  return rows.map((r) => {
    const pick = { id: r.id, code: r.code, name: r.name, brand: r.brand, homes: r.homes_last_year, pieces: r.pieces_last_year };
    const layout = /3DR/.test(r.code) ? '3' : '2', opening = /^OLSW/.test(r.code) ? 'Overlay' : 'Inset', diffs = ['two or three bare boxes bolted together, one a door (Nucleus draws one carcass)', 'its height on the 32 mm grid; 16 mm sides where Nucleus says 18'];
    if (/-DC/.test(r.code)) diffs.push("DesignCafe's, on the same boxes and doors"); if (/^DW-/.test(r.code)) diffs.push('the Doowup line, on the same boxes and doors'); if (/^FINSW/.test(r.code)) diffs.push('the Fusion line, on the same boxes and doors');
    if (/LSE/.test(r.code)) diffs.push('its left side extended: an end panel, the run\'s part (K13)');
    return { ...pick, layout, opening, key: configKey({ layout, opening }), status: 'covered with a difference', diffs };
  });
}
