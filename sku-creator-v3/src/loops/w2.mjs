// SKU Creator V3, loop W2: the hinged wardrobe (Atom: "Wardrobes box: full top, back"), on its 100 mm plinth: one or two
// shutters, the shallow side shutter, 1 to 4 external drawers under one or two shutters, open, or open with 3 drawers under.
// The box and its fronts only: its internals are the internals layer's (loop WI; PD, 11 Dec 2026). Nucleus's fronts (data/wardrobe-layouts.json), the
// rules src/rules/wardrobe.mjs, its checks src/checks-wardrobe.mjs on top of the base box's.
// PD, 10 Dec 2026: "Start the next loop ... till all the loops are completed".
import fs from 'node:fs';
import path from 'node:path';
import { W2_RULES_VERSION } from '../rules/wardrobe.mjs';
import { MAKERS } from '../makers.mjs';
import { buildUnit } from '../unit.mjs';
import { checkUnit } from '../checks.mjs';
import { checkWardrobe } from '../checks-wardrobe.mjs';
import { widthsOf, heightsOf, depthsOf, rulesOf, cfgOf, shaped } from '../wardcfg.mjs';
export { widthsOf, cfgOf };

const ROOT = path.resolve(import.meta.dirname, '../..');
const DATA = () => JSON.parse(fs.readFileSync(path.join(ROOT, 'data/wardrobe-layouts.json'), 'utf8'));
export const id = 'W2';
export const title = 'Hinged wardrobe';
export const construct = 'Wardrobe box';
export const box = 'Wardrobes box: full top, back';
export const rulesVersion = W2_RULES_VERSION;
export const options = { top: 'full', back: 'back', bottom: true, stands_on: 'plinth', corner: false };
export const layouts = () => DATA().loops.W2.map((l) => ({ ...l, box: 'wardrobe' }));
const layoutOf = (key) => layouts().find((l) => l.key === key);
export const configKey = (c) => `${construct}|${JSON.stringify(options)}|${c.layout}|${c.opening}`;
export function build(c) { const L = layoutOf(c.layout); return buildUnit(shaped(L, c), cfgOf(c), rulesOf(L)); }
const NOT_WARD = new Set(['K1.height.counter', 'K1.height']);
export const check = (u) => [...checkUnit(u, rulesOf(layoutOf(u.layout))).filter((r) => !NOT_WARD.has(r.id)), ...checkWardrobe(u)];
export function configs() {
  const out = [];
  for (const L of layouts()) for (const opening of Object.keys(L.openings)) {
    const w = widthsOf(L), widths = [...new Set([w.min, w.min + 137, ...w.usual, w.max])].filter((x) => x >= w.min && x <= w.max).sort((a, b) => a - b);
    for (const maker of Object.keys(MAKERS)) for (const H of [1712, 2000, 2128]) for (const W of widths) for (const D of depthsOf(L))
      for (const hand of ['S', 'SS', 'O'].includes(L.key) || /\]S$/.test(L.key) ? ['L', 'R'] : ['L']) out.push({ layout: L.key, opening, maker, H, W, D, hand });
  }
  return out;
}
export function coverage() {
  const rows = JSON.parse(fs.readFileSync(path.join(ROOT, '.data/module-map.json'), 'utf8')).rows.filter((r) => r.call === 'built' && r.construct === 'Wardrobe box');
  return rows.map((r) => {
    const c = r.code.replace(/^DW-/, '');
    const later = /SW-|ISL2D|INSW/.test(c) ? 'a sliding wardrobe: loop W3' : /^FTC|^F2C|^VS-FTC|Flex-AS/.test(c) ? 'a floor-to-ceiling shell: its own pass' : /HWD|HWDBS|HWDLS|HWDRS/.test(c) ? 'a wardrobe dresser (a mirror and a dresser over drawers): its own pass'
      : /F&S|HWFS-SM/.test(c) ? 'a frame and shutter (no box): its own pass' : /^FHW|-3S-|HW4S|HW-T-4WS/.test(c) ? 'three or four shutters on one box: a later pass' : /HWMP/.test(c) ? 'a mirror pull-out: a later pass' : /SED|SOP|1SE-DC|VS\d/.test(c) ? 'a split drawer, open-with-shutter or end module: a later pass' : null;
    if (later) return { ...pick(r), status: 'not covered', why: later };
    const n = Number((c.match(/HW(\d)ED/) ?? [])[1] ?? 0), two = /-2S/.test(c);
    const layout = /HWSS/.test(c) ? 'SS' : /OT3ED/.test(c) ? '[D/D/D]O' : /NS-S/.test(c) ? 'O' : n ? `[${Array(n).fill('D').join('/')}]${two ? '(S|S)' : 'S'}` : two ? '(S|S)' : 'S';
    const L = layoutOf(layout); if (!L) return { ...pick(r), status: 'not covered', why: `no ${layout} layout read` };
    const opening = Object.keys(L.openings)[0], diffs = ['its height on the 32 mm grid (2,100 overall as Nucleus, 1,800 as 1,812, 2,250 as 2,228)', "Nucleus's 100 mm base as a plinth board between the sides"];
    if (/-DC/.test(r.code)) diffs.push("DesignCafe's, on the same box and fronts");
    if (/^DW-/.test(r.code)) diffs.push('the Doowup line, on the same box and fronts');
    if (/OT4ED/.test(c)) diffs.push('4 drawers under: V3 builds the 3 of HW-OT3ED');
    return { ...pick(r), layout, opening, key: configKey({ layout, opening }), status: 'covered with a difference', diffs };
  });
}
const pick = (r) => ({ id: r.id, code: r.code, name: r.name, brand: r.brand, homes: r.homes_last_year, pieces: r.pieces_last_year });
