// SKU Creator V3, loop K4: the kitchen base box with upright top rails (Atom: "upright top rails, no back, on legs" and
// "upright top rails, back, on legs", each with or without a Gola channel): the sink unit (no back, a rear rail on the
// bottom; one shutter, two shutters or a blind corner) and the hob unit (a back, 3 drawers under the front rail), Handle,
// G-profile or Gola. Nucleus's fronts (data/k4-layouts.json); the box's rules src/rules/kitchen-sink.mjs; its checks
// src/checks-sink.mjs on top of the base box's, and K3's with a Gola channel. PD, 10 Dec 2026: "Start the next loop".
import { limitHeights } from '../heights.mjs';
import fs from 'node:fs';
import path from 'node:path';
import { RULES } from '../rules/kitchen-base.mjs';
import { K4_RULES_VERSION } from '../rules/kitchen-sink.mjs';
import { MAKERS } from '../makers.mjs';
import { buildUnit } from '../unit.mjs';
import { checkUnit } from '../checks.mjs';
import { checkGola } from '../checks-gola.mjs';
import { checkSink, SINK_RULES } from '../checks-sink.mjs';
import { boxOf, widthsOf, cfgOf, shapeOf } from '../k4cfg.mjs';
export { widthsOf, cfgOf };

const ROOT = path.resolve(import.meta.dirname, '../..');
const ATOM = process.env.V3_ATOM ?? path.resolve(ROOT, '../Catalogue Consolidation Alterego/.data');
const DATA = () => JSON.parse(fs.readFileSync(path.join(ROOT, 'data/k4-layouts.json'), 'utf8'));
export const id = 'K4';
export const title = 'Kitchen base unit, upright rails: sink and hob';
export const construct = 'Base box';
export const box = 'Base box: upright top rails, no back (sink) or back (hob), on legs, with or without a Gola channel';
export const rulesVersion = K4_RULES_VERSION;
const OPTIONS = { sink: { top: 'upright rails', back: 'none', bottom: true, stands_on: 'legs', corner: false }, hob: { top: 'upright rails', back: 'back', bottom: true, stands_on: 'legs', corner: false } };
export const options = OPTIONS.sink;

/** the layouts, each marked with its box (sink or hob) */
export const layouts = () => { const d = DATA(); return [...d.sink.map((l) => ({ ...l, box: 'sink' })), ...d.hob.map((l) => ({ ...l, box: 'hob' }))]; };
export const configKey = (c) => `${construct}|${JSON.stringify({ ...OPTIONS[boxOf(c.layout)], gola: c.opening === 'Gola' })}|${c.layout}|${c.opening}`;

export function build(c) {
  const L0 = layouts().find((l) => l.key === c.layout), L = shapeOf(L0, c);
  const u = buildUnit(L, cfgOf(c));
  u.golaChanged = L0.openings[c.opening]?.changed ?? null;
  return u;
}
export const check = (u) => [...checkUnit(u, SINK_RULES), ...(u.opening === 'Gola' ? checkGola(u) : []), ...checkSink(u)];

export function allConfigs() {
  const out = [];
  for (const L of layouts()) for (const opening of Object.keys(L.openings)) {
    const w = widthsOf(L.key), widths = [...new Set([w.min, w.min + 137, Math.round((w.min + w.max) / 2), w.max, ...w.usual])].filter((x) => x <= w.max).sort((a, b) => a - b);
    for (const maker of Object.keys(MAKERS)) for (const H of RULES.box.heights) for (const W of widths) {
      if (L.key === 'B:S') { for (const hand of ['L', 'R']) out.push({ layout: L.key, opening, maker, H, W, hand }); continue; }
      if (L.key === 'S') { for (const hand of ['L', 'R']) out.push({ layout: L.key, opening, maker, H, W, hand }); continue; }
      out.push({ layout: L.key, opening, maker, H, W });
    }
    // the hob unit's drawers fitted out, as K1's are: each fit-out alone, then the two whole stacks
    if (L.key !== '[D/D/D]g') continue;
    for (const maker of Object.keys(MAKERS)) for (const H of RULES.box.heights) for (const W of [600, 900]) {
      const base = { layout: L.key, opening, maker, H, W }, top = [...build(base).drawers].sort((a, b) => b.y0 - a.y0);
      top.forEach((d, i) => { for (const k of d.fitOptions) { const f = top.map(() => null); f[i] = k; out.push({ ...base, fitout: f }); } });
      const pick = (d, list) => list.find((k) => d.fitOptions.includes(k)) ?? null;
      out.push({ ...base, fitout: top.map((d, i) => (i === 0 ? pick(d, ['cutlery']) : pick(d, i % 2 ? ['plate', 'thali', 'cupsaucer'] : ['cupsaucer', 'thali', 'plate']))) });
      out.push({ ...base, fitout: top.map((d, i) => (i === 0 ? pick(d, ['cutlery']) : pick(d, i === top.length - 1 ? ['basket:thali', 'basket:plain'] : ['basket:cupsaucer', 'basket:plain']))) });
    }
  }
  return out;
}
/** every configuration, less those a low box can't make (src/heights.mjs) */
export const configs = () => limitHeights('K4', allConfigs(), build, check);

const BOXES = ['Base box: upright top rails, no back, on legs', 'Base box: upright top rails, no back, on legs, Gola channel', 'Base box: upright top rails, back, on legs', 'Base box: upright top rails, back, on legs, Gola channel'];
/** each in-scope module mapped to the four upright-rail boxes on legs, against what K4 builds */
export function coverage() {
  const rows = JSON.parse(fs.readFileSync(path.join(ROOT, '.data/module-map.json'), 'utf8')).rows.filter((r) => r.call === 'built' && BOXES.includes(r.box));
  const units = new Map(JSON.parse(fs.readFileSync(path.join(ATOM, 'base-units.json'), 'utf8')).units.map((u) => [u.id, u]));
  const Ls = new Map(layouts().map((l) => [l.key, l]));
  return rows.map((r) => {
    const u = units.get(r.id), diffs = [];
    if (!u) return { ...pick(r), status: 'not covered', why: "no base-unit record in Atom (its layout isn't known)" };
    const L = Ls.get(u.look);
    if (!L) return { ...pick(r), layout: u.look, status: 'not covered', why: `layout ${u.look} isn't one K4 builds` };
    if (!L.openings[u.grip]) return { ...pick(r), layout: u.look, opening: u.grip, status: 'not covered', why: `opening ${u.grip} isn't one K4 builds for ${u.look}` };
    diffs.push(`height ${heightOf(u)} mm today, ${RULES.box.H} mm in V3 (the 32 mm grid)`);
    const w = widthsOf(u.look), off = (u.widths ?? []).filter(([W]) => W < w.min || W > w.max);
    if (off.length) diffs.push(`made outside its range (${off.map(([W]) => W).join(', ')} mm): the run takes the rest`);
    if (L.openings[u.grip].changed) diffs.push(`its fronts: ${L.openings[u.grip].changed}`);
    if (u.semi || /Regular/.test(r.code)) diffs.push('a semi-modular grade (materials), on the same box and fronts');
    if (/^(GP-)?DW-/.test(r.code ?? '')) diffs.push('the Doowup line, on the same box and fronts');
    const c = { layout: u.look, opening: u.grip };
    return { ...pick(r), layout: u.look, opening: u.grip, key: configKey(c), status: diffs.length > 1 ? 'covered with a difference' : 'covered', diffs };
  });
}
const pick = (r) => ({ id: r.id, code: r.code, name: r.name, brand: r.brand, homes: r.homes_last_year, pieces: r.pieces_last_year });
const heightOf = (u) => { const h = u.use?.heights ?? u.heights; return Array.isArray(h) && h.length ? h[0][0] : 700; };
