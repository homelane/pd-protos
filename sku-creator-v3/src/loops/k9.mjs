// SKU Creator V3, loop K9: the wall unit open underneath (Nucleus's "aqua" unit, over a water purifier or around a chimney
// duct; Atom: "Wall box: full top, back rails, no back panel, no bottom", with or without Gola): K7's wall box with no back
// and no bottom, a 200 mm flat rail at the rear for one, two upright rails at the rear; one or two shutters, Handle,
// G-profile or Gola. PD, 10 Dec 2026: "Start the next loop ... till all the loops are completed".
import fs from 'node:fs';
import path from 'node:path';
import { K9_RULES_VERSION } from '../rules/kitchen-wall.mjs';
import { MAKERS } from '../makers.mjs';
import { buildUnit } from '../unit.mjs';
import { checkUnit } from '../checks.mjs';
import { checkWall } from '../checks-wall.mjs';
import { widthsOf, heightsOf, rulesOf, cfgOf } from '../wallcfg.mjs';
export { widthsOf };

const ROOT = path.resolve(import.meta.dirname, '../..');
const DATA = () => JSON.parse(fs.readFileSync(path.join(ROOT, 'data/wall-layouts.json'), 'utf8')).loops;
export const id = 'K9';
export const title = 'Kitchen wall unit, open underneath';
export const construct = 'Wall box';
export const box = 'Wall box: full top, back rails, no back panel, no bottom';
export const rulesVersion = K9_RULES_VERSION;
export const options = { top: 'full', back: 'back rails', bottom: false, stands_on: 'wall', corner: false };
export const layouts = () => DATA().K9.map((l) => ({ ...l, box: 'wall' }));
const layoutOf = (key) => layouts().find((l) => l.key === key);
export const configKey = (c) => `${construct}|${JSON.stringify({ ...options, gola: c.opening === 'Gola' })}|${c.layout}|${c.opening}`;
export const cfg = (c) => cfgOf({ ...c, aqua: true });
export function build(c) { const L = layoutOf(c.layout); return buildUnit(L, cfg(c), rulesOf(L)); }
export const check = (u) => { const L = layoutOf(u.layout); return [...checkUnit(u, rulesOf(L)).filter((r) => !['K1.height.counter', 'K2.top'].includes(r.id)), ...checkWall(u, heightsOf(L))]; };
export function configs() {
  const out = [];
  for (const L of layouts()) for (const opening of Object.keys(L.openings)) {
    const w = widthsOf(L), widths = [...new Set([w.min, w.min + 73, Math.round((w.min + w.max) / 2), w.max, ...w.usual])].filter((x) => x <= w.max).sort((a, b) => a - b);
    for (const maker of Object.keys(MAKERS)) for (const H of heightsOf(L)) for (const W of widths) {
      const base = { layout: L.key, opening, maker, H, W };
      if (L.key === 'S') { for (const hand of ['L', 'R']) out.push({ ...base, hand }); continue; }
      out.push(base);
    }
  }
  return out;
}
export function coverage() {
  const rows = JSON.parse(fs.readFileSync(path.join(ROOT, '.data/module-map.json'), 'utf8')).rows.filter((r) => r.call === 'built' && (r.box === box || r.box === `${box}, Gola channel`));
  return rows.map((r) => {
    const c = r.code.replace(/^(GP-|Gola-)?(DW-)?/, ''), opening = /^GP-/.test(r.code) ? 'G-profile' : /^Gola-/.test(r.code) ? 'Gola' : 'Handle';
    const layout = /^WAQ2/.test(c) ? '(S|S)' : 'S', diffs = ['its height on the 32 mm grid (592 for 600, 720 for 700, 912 for 900)'];
    if (/AGS/.test(c)) diffs.push("a glass shutter today: V3 builds this unit's plain shutter (glass on it a later option)");
    if (/430/.test(r.code)) diffs.push("430 mm deep today, 330 in V3 (the run's wall depth)");
    if (/-DC/.test(r.code)) diffs.push("DesignCafe's, on the same box and fronts");
    if (/(^|-)DW-/.test(r.code)) diffs.push('the Doowup line, on the same box and fronts');
    return { ...pick(r), layout, opening, key: configKey({ layout, opening }), status: diffs.length > 1 ? 'covered with a difference' : 'covered', diffs };
  });
}
const pick = (r) => ({ id: r.id, code: r.code, name: r.name, brand: r.brand, homes: r.homes_last_year, pieces: r.pieces_last_year });
