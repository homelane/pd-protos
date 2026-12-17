// SKU Creator V3, loop K12: the kitchen tall unit (Atom: "Tall box: full top, back, on legs"): the pantry with one or two
// shutters (plain, or glass in an aluminium frame; the mid-tall pantry), the oven housing and the oven and microwave housing;
// Handle or G-profile. Nucleus's fronts (data/tall-layouts.json); the box's rules src/rules/kitchen-tall.mjs; its checks
// src/checks-tall.mjs on top of the base box's. PD, 10 Dec 2026: "Start the next loop ... till all the loops are completed".
import fs from 'node:fs';
import path from 'node:path';
import { K12_RULES_VERSION } from '../rules/kitchen-tall.mjs';
import { MAKERS } from '../makers.mjs';
import { buildUnit } from '../unit.mjs';
import { checkUnit } from '../checks.mjs';
import { checkTall } from '../checks-tall.mjs';
import { widthsOf, heightsOf, rulesOf, cfgOf, shaped, PANTRY } from '../tallcfg.mjs';
export { widthsOf, cfgOf };

const ROOT = path.resolve(import.meta.dirname, '../..');
const DATA = () => JSON.parse(fs.readFileSync(path.join(ROOT, 'data/tall-layouts.json'), 'utf8'));
export const id = 'K12';
export const title = 'Kitchen tall unit';
export const construct = 'Tall box';
export const box = 'Tall box: full top, back, on legs';
export const rulesVersion = K12_RULES_VERSION;
export const options = { top: 'full', back: 'back', bottom: true, stands_on: 'legs', corner: false };
export const layouts = () => DATA().loops.K12.map((l) => ({ ...l, box: 'tall' }));
const layoutOf = (key) => layouts().find((l) => l.key === key);
export const configKey = (c) => `${construct}|${JSON.stringify(options)}|${c.layout}|${c.opening}`;
export function build(c) { const L = layoutOf(c.layout); return buildUnit(shaped(L, c), cfgOf(c), rulesOf(L)); }
export const check = (u) => { const L = layoutOf(u.layout), code = (L.openings[u.opening] ?? {}).code; u = { ...u, code }; return [...checkUnit(u, rulesOf(L)).filter((r) => r.id !== 'K1.height.counter'), ...checkTall(u, heightsOf(L)), ...(DATA().changed.some((x) => x.startsWith(`${u.code}:`)) ? [{ id: 'K12.changed', severity: 'should', ok: false, what: `read from Nucleus with a change: ${DATA().changed.filter((x) => x.startsWith(`${u.code}:`)).map((x) => x.slice(u.code.length + 2)).join('; ')}` }] : [])]; };
export function configs() {
  const out = [];
  for (const L of layouts()) for (const opening of Object.keys(L.openings)) {
    const w = widthsOf(L), widths = w.kind === 'standard' ? w.list : [...new Set([w.min, w.min + 137, ...w.usual, w.max])].filter((x) => x <= w.max).sort((a, b) => a - b);
    for (const maker of Object.keys(MAKERS)) for (const H of heightsOf(L)) for (const W of widths) {
      const base = { layout: L.key, opening, maker, H, W };
      const hands = ['S', 'A'].includes(L.key) ? ['L', 'R'] : ['L'];
      for (const hand of hands) for (let shelves = 0; shelves <= (PANTRY.includes(L.key) ? 4 : 2); shelves++) out.push({ ...base, hand, shelves });
    }
  }
  return out;
}
export function coverage() {
  const rows = JSON.parse(fs.readFileSync(path.join(ROOT, '.data/module-map.json'), 'utf8')).rows.filter((r) => r.call === 'built' && /^Tall box/.test(r.box));
  return rows.map((r) => {
    const c = r.code.replace(/^(GP-|Gola-)?(DW-)?/, ''), opening = /^GP-/.test(r.code) ? 'G-profile' : /^Gola-/.test(r.code) ? 'Gola' : 'Handle';
    const later = /^TF&S/.test(c) ? 'the fridge housing, a frame with no back or bottom: its own pass' : /T1SPOJC/.test(c) ? "the janitor's closet, a 150 mm pull-out: its own pass" : opening === 'Gola' ? 'the tall Gola, its channel up the side: its own pass' : /BDR1TSTWO|TJA|TBOBM|T3DRM/.test(c) ? 'a drawer stack under an oven or a basket pantry: its own pass' : null;
    if (later) return { ...pick(r), status: 'not covered', why: later };
    const layout = /^T1BS1TSO/.test(c) ? 'OV' : /^T1DR1SBOBM|^T2DR1SBO|^T2DR&1SBO|^T2DR1S1FS/.test(c) ? 'OVM' : /^T2AGS/.test(c) ? '(A|A)' : /^T1AGS/.test(c) ? 'A' : /^T2S/.test(c) ? '(S|S)' : 'S';
    const L = layoutOf(layout), diffs = ["its height on the 32 mm grid (1,920 and 1,940 as 1,936, 2,040 as 2,032)"];
    if (!L.openings[opening]) return { ...pick(r), layout, opening, status: 'not covered', why: `Nucleus has no ${opening} front set for ${L.label} to read` };
    if (/^MT/.test(c)) diffs.push('the mid-tall pantry, 1,300 as 1,296');
    if (/1FS/.test(c)) diffs.push('its fixed shelf at the middle, as the pantry\'s');
    if (/T2DR/.test(c)) diffs.push('two drawers under the oven today: V3 builds the one drawer of T1DR1SBOBM (two a later option)');
    if (/-WS$/.test(c)) diffs.push("Doowup's, with a wicker basket inside (V3: shelves)");
    if (/19mm Alu/.test(c)) diffs.push("a 19 mm aluminium profile frame: the same front, the frame's profile the maker's");
    if (/Coloured/.test(c)) diffs.push('a coloured G-profile: the finish, not the build');
    if (/-DC/.test(r.code)) diffs.push("DesignCafe's, on the same box and fronts");
    if (/(^|-)DW-/.test(r.code)) diffs.push('the Doowup line, on the same box and fronts');
    return { ...pick(r), layout, opening, key: configKey({ layout, opening }), status: diffs.length > 1 ? 'covered with a difference' : 'covered', diffs };
  });
}
const pick = (r) => ({ id: r.id, code: r.code, name: r.name, brand: r.brand, homes: r.homes_last_year, pieces: r.pieces_last_year });
