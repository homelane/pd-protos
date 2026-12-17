// SKU Creator V3, loop W6: the back panel (PD, 16 Dec 2026: "Let's get the full ply back panels as part of the modular
// furniture"). One full ply board faced and edged in the shade on ply battens: the smallest unit, made once at any size in
// its range (Nucleus sells it twice, vertical and horizontal: the same panel turned). A wall wider than one panel is a run
// of panels side by side (runOf in the rules), never a bigger SKU. The rules src/rules/panel.mjs, the builder
// src/panel.mjs, the checks src/checks-panel.mjs.
import fs from 'node:fs';
import path from 'node:path';
import { W6_RULES_VERSION, PANEL } from '../rules/panel.mjs';
import { buildPanel } from '../panel.mjs';
import { checkPanel } from '../checks-panel.mjs';

const ROOT = path.resolve(import.meta.dirname, '../..');
export const id = 'W6';
export const title = 'Back panel';
export const construct = 'Panel';
export const box = 'Back panel: one full ply board, faced and edged, on ply battens';
export const rulesVersion = W6_RULES_VERSION;
export const options = { board: 'full ply', fixing: 'battens', room: 'living', run: 'side by side' };
export const layouts = () => [{ key: 'plain', label: 'Plain panel' }];
export const configKey = (c) => `${construct}|${JSON.stringify(options)}|${c.layout}`;
export const build = (c) => buildPanel(c);
export const check = (u) => checkPanel(u);

// a representative sample of the range: each side at its least, the usual widths and heights and its most, every pair the
// range allows (the shorter side at most 1,200), and the odd millimetre
export function configs() {
  const S = PANEL.size, xs = [S.min, 201, 450, 600, 899, 900, 1200, 1500, 1800, S.max], out = [];
  for (const W of xs) for (const H of xs) if (Math.min(W, H) <= S.short) out.push({ layout: 'plain', W, H });
  return out;
}

// the modules the map sends to panelling, each against W6's panel
const COVER = [
  [/^WP-\s?[VH]P-SQ/, 'covered with a difference', ['vertical and horizontal are one panel, turned (Nucleus sells it twice)', 'on ply battens (assumed until the installation sheet is read)']],
  [/^WPF-?\s?[VH]P/, 'covered with a difference', ['the panel: the frame round it is beading, non-modular and apart (PD, 16 Dec 2026: "All the beads and flutes are non-modular")', 'on ply battens (assumed)']],
  [/^Linea-/, 'covered with a difference', ['the panel: its Linea grooves are non-modular and apart (PD, 16 Dec 2026)']],
];
const LATER = [
  [/^MSO/, 'a mirror stuck on the panel: the mirror a finish on W6\'s panel, a later pass'],
  [/Head ?Board|HB-/i, "a bed's headboard: the beds' loop"],
  [/^DW-DMP/, "a dresser's mirror panel: the dresser's pass"],
  [/^MCB/, 'a cover over the MCB box (a door on a frame): its own pass'],
];
export function coverage() {
  const rows = JSON.parse(fs.readFileSync(path.join(ROOT, '.data/module-map.json'), 'utf8')).rows.filter((r) => r.call === 'panel');
  return rows.map((r) => {
    const base = { id: r.id, code: r.code, name: r.name, brand: r.brand, homes: r.homes_last_year, pieces: r.pieces_last_year };
    const later = LATER.find(([re]) => re.test(r.code) || re.test(r.name ?? ''));
    if (later) return { ...base, status: 'not covered', why: later[1] };
    const c = COVER.find(([re]) => re.test(r.code));
    if (!c) return { ...base, status: 'not covered', why: 'not read against the panel yet' };
    return { ...base, layout: 'plain', key: configKey({ layout: 'plain' }), status: c[1], diffs: c[2] };
  });
}
