// SKU Creator V3, loop K7: the kitchen wall unit (Atom: "Wall box: full top, back"): one or two shutters, glass shutters
// in an aluminium frame, open with removable shelves, the open microwave unit; Handle or G-profile. Nucleus's fronts
// (data/wall-layouts.json); the box's rules src/rules/kitchen-wall.mjs; its checks src/checks-wall.mjs on top of the base
// box's. PD, 10 Dec 2026: "Start the next loop ... till all the loops are completed".
import fs from 'node:fs';
import path from 'node:path';
import { K7_RULES_VERSION } from '../rules/kitchen-wall.mjs';
import { MAKERS } from '../makers.mjs';
import { buildUnit } from '../unit.mjs';
import { checkUnit } from '../checks.mjs';
import { checkWall } from '../checks-wall.mjs';
import { widthsOf, heightsOf, rulesOf, cfgOf, isOpen } from '../wallcfg.mjs';
export { widthsOf, cfgOf };

const ROOT = path.resolve(import.meta.dirname, '../..');
const DATA = () => JSON.parse(fs.readFileSync(path.join(ROOT, 'data/wall-layouts.json'), 'utf8')).loops;
export const id = 'K7';
export const title = 'Kitchen wall unit';
export const construct = 'Wall box';
export const box = 'Wall box: full top, back';
export const rulesVersion = K7_RULES_VERSION;
export const options = { top: 'full', back: 'back', bottom: true, stands_on: 'wall', corner: false };
export const layouts = () => DATA().K7.map((l) => ({ ...l, box: 'wall' }));
const layoutOf = (key) => layouts().find((l) => l.key === key);
export const configKey = (c) => `${construct}|${JSON.stringify({ ...options, open: isOpen(c.layout), gola: c.opening === 'Gola' })}|${c.layout}|${c.opening}`;

export function build(c) { const L = layoutOf(c.layout); return buildUnit(L, cfgOf(c), rulesOf(L)); }
// the base box's checks less its counter (a wall unit has none), then the wall box's
export const check = (u) => { const L = layoutOf(u.layout); return [...checkUnit(u, rulesOf(L)).filter((r) => r.id !== 'K1.height.counter'), ...checkWall(u, heightsOf(L))]; };

export function configs() {
  const out = [];
  for (const L of layouts()) for (const opening of Object.keys(L.openings)) {
    const w = widthsOf(L), widths = w.kind === 'standard' ? w.list : [...new Set([w.min, w.min + 137, Math.round((w.min + w.max) / 2), w.max, ...w.usual])].filter((x) => x <= w.max).sort((a, b) => a - b);
    for (const maker of Object.keys(MAKERS)) for (const H of heightsOf(L)) for (const W of widths) for (const shelves of [0, 1, 2]) {
      const base = { layout: L.key, opening, maker, H, W, shelves };
      if (L.key === 'S' || L.key === 'A') { for (const hand of ['L', 'R']) out.push({ ...base, hand }); continue; }
      out.push(base);
    }
  }
  return out;
}

/** a wall module's layout and opening from its code (Nucleus's naming) */
export function lookOf(code) {
  const c = code.replace(/^(GP-)?(DW-)?/, ''), opening = /^GP-/.test(code) ? 'G-profile' : /^OW/.test(c) ? 'None' : 'Handle';
  if (/^W1TL|^WDL|^W1LFTM|^WTMB/.test(c)) return { later: /^WTMB/.test(c) ? 'K11 (the tambour unit)' : 'K11 (lift-ups)' };
  if (/^WBC/.test(c)) return { later: 'K10 (the blind corner)' };
  if (/^OW-\dV/.test(c)) return { later: 'an open shelf with vertical partitions, a later loop' };
  if (/^OW-Microwave/.test(c)) return { layout: 'OM', opening };
  if (/^OW/.test(c)) return { layout: 'O', opening, shelves: Number((c.match(/^OW-(\d)RS/) ?? [])[1] ?? 0) };
  if (/^W1AGS|^W1GS/.test(c)) return { layout: 'A', opening, glass: /GS$|GS-/.test(c) && !/AGS/.test(c) };
  if (/^W2AGS|^W2GS/.test(c)) return { layout: '(A|A)', opening, glass: !/AGS/.test(c) };
  if (/^W1S/.test(c)) return { layout: 'S', opening };
  if (/^W2S/.test(c)) return { layout: '(S|S)', opening };
  return { later: 'not a layout K7 builds' };
}
/** each in-scope module mapped to the wall box, against what K7 builds */
export function coverage() {
  const rows = JSON.parse(fs.readFileSync(path.join(ROOT, '.data/module-map.json'), 'utf8')).rows.filter((r) => r.call === 'built' && r.box === box);
  return rows.map((r) => {
    const k = lookOf(r.code);
    if (k.later) return { ...pick(r), status: 'not covered', why: `its own loop: ${k.later}` };
    const L = layoutOf(k.layout), diffs = [];
    if (!L?.openings[k.opening]) return { ...pick(r), layout: k.layout, opening: k.opening, status: 'not covered', why: `opening ${k.opening} isn't one K7 builds for ${k.layout}` };
    diffs.push("its height on the 32 mm grid (592 for 600, 720 for 700, 912 for 900)");
    if (/430/.test(r.code)) diffs.push('430 mm deep today, 330 in V3 (the run\'s wall depth)');
    if (/19mm Alu/.test(r.code)) diffs.push("a 19 mm aluminium profile frame: the same front, the frame's profile the maker's");
    if (k.glass) diffs.push('a plain glass shutter today, V3 glass in an aluminium frame');
    if (k.layout === 'O' && k.shelves) diffs.push(`${k.shelves} removable shel${k.shelves > 1 ? 'ves' : 'f'}: V3 0 to 3 on pins`);
    if (/-DC$|DC-|-DC/.test(r.code)) diffs.push("DesignCafe's, on the same box and fronts");
    if (/(^|-)DW-/.test(r.code)) diffs.push('the Doowup line, on the same box and fronts');
    return { ...pick(r), layout: k.layout, opening: k.opening, key: configKey(k), status: diffs.length > 1 ? 'covered with a difference' : 'covered', diffs };
  });
}
const pick = (r) => ({ id: r.id, code: r.code, name: r.name, brand: r.brand, homes: r.homes_last_year, pieces: r.pieces_last_year });
