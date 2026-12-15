// SKU Creator V3, loop K10: the kitchen wall corner units (Atom: "Wall box: full top, back, corner"): the wall L corner
// (Nucleus WLC2S: K6's L at the wall's depth, its folding door; the leaves Nucleus's W - D - 2 and W - D - 22) and the wall
// blind corner (Nucleus WBC: K7's box with a 70 mm return, a 50 mm filler and one door), left or right; Handle, G-profile
// (and Gola for the L). PD, 10 Dec 2026: "Start the next loop ... till all the loops are completed".
import fs from 'node:fs';
import path from 'node:path';
import { K10_RULES_VERSION, WALL_RULES } from '../rules/kitchen-wall.mjs';
import { MAKERS } from '../makers.mjs';
import { LW, cornerLayouts, blindShaped, buildWallCorner, checkWallCornerUnit } from '../wallcorner.mjs';

const ROOT = path.resolve(import.meta.dirname, '../..');
const DATA = () => JSON.parse(fs.readFileSync(path.join(ROOT, 'data/wall-layouts.json'), 'utf8')).loops;
export const id = 'K10';
export const title = 'Kitchen wall corner unit';
export const construct = 'Wall box';
export const box = 'Wall box: full top, back, corner';
export const rulesVersion = K10_RULES_VERSION;
export const options = { top: 'full', back: 'back', bottom: true, stands_on: 'wall', corner: true };
export const layouts = () => cornerLayouts(DATA().K10);
const layoutOf = (key) => layouts().find((l) => l.key === key);
export const configKey = (c) => `${construct}|${JSON.stringify({ ...options, corner: c.layout === 'L' ? 'L' : 'blind' })}|${c.layout}|${c.opening}`;
export { LW, blindShaped };
export const build = (c) => buildWallCorner(layoutOf(c.layout), c);
export const check = (u) => checkWallCornerUnit(u, layoutOf(u.layout));
export function configs() {
  const out = [];
  for (const L of layouts()) for (const opening of Object.keys(L.openings)) {
    const w = L.widths, widths = [...new Set([w.min, w.min + 37, ...w.usual, w.max])].filter((x) => x >= w.min && x <= w.max).sort((a, b) => a - b);
    for (const maker of Object.keys(MAKERS)) for (const H of WALL_RULES.box.heights) for (const W of widths) {
      if (L.key === 'L') { for (const shelves of [0, 1, 2]) out.push({ layout: 'L', opening, maker, H, W, shelves }); continue; }
      for (const hand of ['L', 'R']) for (const shelves of [0, 1, 2]) out.push({ layout: L.key, opening, maker, H, W, hand, shelves });
    }
  }
  return out;
}
export function coverage() {
  const rows = JSON.parse(fs.readFileSync(path.join(ROOT, '.data/module-map.json'), 'utf8')).rows.filter((r) => r.call === 'built' && /^Wall box/.test(r.box) && /WLC|WBC/.test(r.code));
  return rows.map((r) => {
    const layout = /WLC/.test(r.code) ? 'L' : 'B:S', opening = /^GP-/.test(r.code) ? 'G-profile' : /Gola/.test(r.code) ? 'Gola' : 'Handle', diffs = ['its height on the 32 mm grid (592 for 600, 720 for 700, 912 for 900)'];
    if (/-PO/.test(r.code)) return { ...pick(r), status: 'not covered', why: 'a blind corner with a pull-out on the Gola box: a later loop' };
    if (layout === 'B:S' && opening === 'Gola') return { ...pick(r), status: 'not covered', why: 'a Gola blind corner: Nucleus has no Gola WBC front set to read' };
    if (/300W-S/.test(r.code)) diffs.push('a 300 mm set-width door today: V3 makes the door Nucleus\'s W - D - 72');
    if (/WBC1S/.test(r.code)) diffs.push("Doowup's WBC1S, on the same box and fronts");
    if (/-DC/.test(r.code)) diffs.push("DesignCafe's, on the same box and fronts");
    return { ...pick(r), layout, opening, key: configKey({ layout, opening }), status: diffs.length > 1 ? 'covered with a difference' : 'covered', diffs };
  });
}
const pick = (r) => ({ id: r.id, code: r.code, name: r.name, brand: r.brand, homes: r.homes_last_year, pieces: r.pieces_last_year });
