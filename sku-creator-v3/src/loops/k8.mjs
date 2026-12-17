// SKU Creator V3, loop K8: the Gola kitchen wall unit (Atom: "Wall box: full top, back, Gola channel"): K7's wall box with
// Nucleus's Gola shutters, one or two, plain or glass in an aluminium frame. No channel: its bottom stops 23 mm short of the
// front so the fingers reach under the shutter. PD, 10 Dec 2026: "Start the next loop ... till all the loops are completed".
import fs from 'node:fs';
import path from 'node:path';
import { K8_RULES_VERSION } from '../rules/kitchen-wall.mjs';
import { MAKERS } from '../makers.mjs';
import { buildUnit } from '../unit.mjs';
import { checkUnit } from '../checks.mjs';
import { checkWall, checkGolaWall } from '../checks-wall.mjs';
import { widthsOf, heightsOf, rulesOf, cfgOf } from '../wallcfg.mjs';
import { lookOf } from './k7.mjs';
export { widthsOf, cfgOf };

const ROOT = path.resolve(import.meta.dirname, '../..');
const DATA = () => JSON.parse(fs.readFileSync(path.join(ROOT, 'data/wall-layouts.json'), 'utf8')).loops;
export const id = 'K8';
export const title = 'Kitchen wall unit, Gola';
export const construct = 'Wall box';
export const box = 'Wall box: full top, back, Gola channel';
export const rulesVersion = K8_RULES_VERSION;
export const options = { top: 'full', back: 'back', bottom: true, stands_on: 'wall', corner: false, gola: true };
export const layouts = () => DATA().K8.map((l) => ({ ...l, box: 'wall' }));
const layoutOf = (key) => layouts().find((l) => l.key === key);
export const configKey = (c) => `${construct}|${JSON.stringify(options)}|${c.layout}|${c.opening}`;
export function build(c) { const L = layoutOf(c.layout); return buildUnit(L, cfgOf(c), rulesOf(L)); }
export const check = (u) => { const L = layoutOf(u.layout); return [...checkUnit(u, rulesOf(L)).filter((r) => !['K1.height.counter', 'K2.top'].includes(r.id)), ...checkWall(u, heightsOf(L)), ...checkGolaWall(u)]; };
export function configs() {
  const out = [];
  for (const L of layouts()) for (const opening of Object.keys(L.openings)) {
    const w = widthsOf(L), widths = [...new Set([w.min, w.min + 137, Math.round((w.min + w.max) / 2), w.max, ...w.usual])].filter((x) => x <= w.max).sort((a, b) => a - b);
    for (const maker of Object.keys(MAKERS)) for (const H of heightsOf(L)) for (const W of widths) for (const shelves of [0, 1, 2]) {
      const base = { layout: L.key, opening, maker, H, W, shelves };
      if (L.key === 'S' || L.key === 'A') { for (const hand of ['L', 'R']) out.push({ ...base, hand }); continue; }
      out.push(base);
    }
  }
  return out;
}
export function coverage() {
  const rows = JSON.parse(fs.readFileSync(path.join(ROOT, '.data/module-map.json'), 'utf8')).rows.filter((r) => r.call === 'built' && r.box === box);
  return rows.map((r) => {
    const k = /Glass W2S/.test(r.code) ? { layout: '(A|A)' } : lookOf(r.code.replace(/^(Non[- ])?Gola-/, ''));
    if (k.later) return { ...pick(r), status: 'not covered', why: `its own loop: ${k.later}` };
    if (/^Non-Gola|^WBC/.test(r.code)) return { ...pick(r), status: 'not covered', why: 'a lift-up or blind corner on the Gola box: K10 or K11' };
    const L = layoutOf(k.layout);
    if (!L) return { ...pick(r), layout: k.layout, status: 'not covered', why: `layout ${k.layout} isn't one K8 builds` };
    const diffs = ['its height on the 32 mm grid (592 for 600, 720 for 700, 912 for 900)'];
    if (/430/.test(r.code)) diffs.push("430 mm deep today, 330 in V3 (the run's wall depth)");
    if (/-DC/.test(r.code)) diffs.push("DesignCafe's, on the same box and fronts");
    return { ...pick(r), layout: k.layout, opening: 'Gola', key: configKey({ layout: k.layout, opening: 'Gola' }), status: diffs.length > 1 ? 'covered with a difference' : 'covered', diffs };
  });
}
const pick = (r) => ({ id: r.id, code: r.code, name: r.name, brand: r.brand, homes: r.homes_last_year, pieces: r.pieces_last_year });
