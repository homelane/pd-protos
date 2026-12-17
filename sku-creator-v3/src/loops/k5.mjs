// SKU Creator V3, loop K5: the kitchen base box with no bottom panel (Atom's boxes "..., no bottom": with or without a
// back, on legs or a skirting, flat or upright top rails, with or without a Gola channel), in Nucleus's six families: no
// bottom no back, the cylinder unit, the sink unit with rails for a bottom or none, and the 300 mm frame and shutter (on
// a skirting or not). Nucleus's fronts (data/k5-layouts.json); the box's rules src/rules/kitchen-nobottom.mjs; its checks
// src/checks-nobottom.mjs on top of the base box's, K4's with upright rails and K3's with Gola. PD, 10 Dec 2026: "Start
// the next loop".
import { limitHeights } from '../heights.mjs';
import fs from 'node:fs';
import path from 'node:path';
import { RULES } from '../rules/kitchen-base.mjs';
import { K5_RULES_VERSION } from '../rules/kitchen-nobottom.mjs';
import { MAKERS } from '../makers.mjs';
import { buildUnit } from '../unit.mjs';
import { checkUnit } from '../checks.mjs';
import { checkGola } from '../checks-gola.mjs';
import { checkSink } from '../checks-sink.mjs';
import { checkNoBottom } from '../checks-nobottom.mjs';
import { FAMILIES, widthsOf, cfgOf, shapeOf, rulesOf } from '../k5cfg.mjs';
export { widthsOf, cfgOf };

const ROOT = path.resolve(import.meta.dirname, '../..');
const ATOM = process.env.V3_ATOM ?? path.resolve(ROOT, '../Catalogue Consolidation Alterego/.data');
const DATA = () => JSON.parse(fs.readFileSync(path.join(ROOT, 'data/k5-layouts.json'), 'utf8'));
export const id = 'K5';
export const title = 'Kitchen base unit, no bottom';
export const construct = 'Base box';
export const box = 'Base box: no bottom (no back, a cylinder unit, a sink unit, a 300 mm frame), on legs or a skirting, with or without a Gola channel';
export const rulesVersion = K5_RULES_VERSION;
export const options = { top: 'rails', back: 'none', bottom: false, stands_on: 'floor', corner: false };

/** the layouts, each marked with its family */
export const layouts = () => Object.entries(DATA().families).flatMap(([fam, Ls]) => Ls.map((l) => ({ ...l, box: fam })));
const layoutOf = (c) => layouts().find((l) => l.box === c.box && l.key === c.layout);
export const configKey = (c) => { const F = FAMILIES[c.box]; return `${construct}|${JSON.stringify({ top: F.top, back: F.back, bottom: F.bottom, backRails: !!F.backRails, depth: F.D ?? RULES.box.D, skirting: c.box === 'frameSkirt' || c.box === 'cylinder', gola: c.opening === 'Gola' })}|${c.layout}|${c.opening}`; };

export function build(c) {
  const L0 = layoutOf(c), L = shapeOf(L0, c);
  const u = buildUnit(L, cfgOf(c));
  u.family = c.box; u.golaChanged = L0.openings[c.opening]?.changed ?? null;
  return u;
}
const rulesFor = (u) => rulesOf(layouts().find((l) => l.box === u.family && l.key === u.layout));
export const check = (u) => [...checkUnit(u, rulesFor(u)), ...(u.opening === 'Gola' ? checkGola(u) : []), ...(u.top === 'upright' ? checkSink(u).filter((r) => r.id === 'K4.rails') : []), ...checkNoBottom(u)];

export function allConfigs() {
  const out = [];
  for (const L of layouts()) for (const opening of Object.keys(L.openings)) {
    const w = widthsOf(L), widths = w.kind === 'standard' ? w.list : [...new Set([w.min, w.min + 137, Math.round((w.min + w.max) / 2), w.max, ...w.usual])].filter((x) => x <= w.max).sort((a, b) => a - b);
    for (const maker of Object.keys(MAKERS)) for (const H of RULES.box.heights) for (const W of widths) {
      const base = { box: L.box, layout: L.key, opening, maker, H, W };
      if (L.key === 'S' || L.key === 'B:S') { for (const hand of ['L', 'R']) out.push({ ...base, hand }); continue; }
      out.push(base);
    }
  }
  return out;
}
/** every configuration, less those a low box can't make (src/heights.mjs) */
export const configs = () => limitHeights('K5', allConfigs(), build, check);

/** each in-scope module mapped to a base box with no bottom, against what K5 builds */
export function coverage() {
  const { later } = DATA(), famOf = (code) => (/BF&/.test(code) ? (/-(100|150)\b/.test(code) ? 'frameSkirt' : 'frame') : /BBCG|(^|-)G\dS/.test(code) ? 'cylinder' : /(^|-)S\dS|SBBC/.test(code) ? (/NBB/.test(code) ? 'sinkNbb' : 'sink') : 'nbb');
  const rows = JSON.parse(fs.readFileSync(path.join(ROOT, '.data/module-map.json'), 'utf8')).rows.filter((r) => r.call === 'built' && /^Base box/.test(r.box) && /no bottom/.test(r.box));
  const units = new Map(JSON.parse(fs.readFileSync(path.join(ATOM, 'base-units.json'), 'utf8')).units.map((u) => [u.id, u]));
  return rows.map((r) => {
    if (later.includes(r.code)) return { ...pick(r), status: 'not covered', why: 'its own loop: a breakfast table, the built-in oven and hob unit or the grain trolley' };
    const u = units.get(r.id), fam = famOf(r.code), look = u?.look === 'S' && u?.pullout ? 'P' : u?.look, diffs = [];
    if (!u) return { ...pick(r), status: 'not covered', why: "no base-unit record in Atom (its layout isn't known)" };
    const L = layouts().find((l) => l.box === fam && l.key === look);
    if (!L) return { ...pick(r), layout: look, status: 'not covered', why: `layout ${look} isn't one K5 builds as ${FAMILIES[fam].label.toLowerCase()}` };
    if (!L.openings[u.grip]) return { ...pick(r), layout: look, opening: u.grip, status: 'not covered', why: `opening ${u.grip} isn't one K5 builds for ${look}` };
    diffs.push(`height ${heightOf(u)} mm today; in V3 the base box above the run's plinth, its sides on to the floor`);
    const w = widthsOf(L), off = (u.widths ?? []).filter(([W]) => (w.kind === 'standard' ? !w.list.includes(W) : W < w.min || W > w.max));
    if (off.length) diffs.push(`made outside its range (${off.map(([W]) => W).join(', ')} mm): the run takes the rest`);
    if (/-150\b/.test(r.code)) diffs.push('a 150 mm skirting today, the run\'s 100 mm plinth in V3 (assumed)');
    if (/-0$/.test(r.code)) diffs.push('no skirting today: the frame\'s fronts to the floor');
    if (u.semi || /Regular/.test(r.code)) diffs.push('a semi-modular grade (materials), on the same box and fronts');
    if (/(^|-)DW-/.test(r.code ?? '')) diffs.push('the Doowup line, on the same box and fronts');
    const c = { box: fam, layout: look, opening: u.grip };
    return { ...pick(r), layout: look, opening: u.grip, key: configKey(c), status: diffs.length > 1 ? 'covered with a difference' : 'covered', diffs };
  });
}
const pick = (r) => ({ id: r.id, code: r.code, name: r.name, brand: r.brand, homes: r.homes_last_year, pieces: r.pieces_last_year });
const heightOf = (u) => { const h = u.use?.heights ?? u.heights; return Array.isArray(h) && h.length ? h[0][0] : 720; };
