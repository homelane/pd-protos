// SKU Creator V3, loop K3: the kitchen base unit with a Gola channel (Atom: "..., Gola channel"), on the two boxes K1 and
// K2 build: K1's flat top rails and K2's full top, each with the channel. Every layout, fit-out, shelf, partition, corner
// shape and fitting K1 and K2 build is built here with Nucleus's Gola fronts (data/k3-layouts.json); the channel's rules are
// src/rules/kitchen-gola.mjs, its checks src/checks-gola.mjs on top of the base box's. PD, 10 Dec 2026: "Start the next
// loop"; the 3-drawer stack gets a C channel under its top drawer too ("Add a C channel").
import { limitHeights } from '../heights.mjs';
import fs from 'node:fs';
import path from 'node:path';
import { RULES, widthsFor } from '../rules/kitchen-base.mjs';
import { K3_RULES_VERSION } from '../rules/kitchen-gola.mjs';
import { buildUnit } from '../unit.mjs';
import { checkUnit } from '../checks.mjs';
import { checkGola } from '../checks-gola.mjs';
import { shaped, cfgOf } from '../k2shape.mjs';
import * as K1 from './k1.mjs';
import * as K2 from './k2.mjs';

const ROOT = path.resolve(import.meta.dirname, '../..');
const ATOM = process.env.V3_ATOM ?? path.resolve(ROOT, '../Catalogue Consolidation Alterego/.data');
const DATA = () => JSON.parse(fs.readFileSync(path.join(ROOT, 'data/k3-layouts.json'), 'utf8'));
export const id = 'K3';
export const title = 'Kitchen base unit, Gola';
export const construct = 'Base box';
export const box = 'Base box: flat top rails or full top, back, on legs, Gola channel';
export const BOXES = { rails: 'Base box: flat top rails, back, on legs, Gola channel', full: 'Base box: full top, back, on legs, Gola channel' };
export const OPENINGS = ['Gola'];
export const rulesVersion = K3_RULES_VERSION;
const OPTIONS = { rails: { top: 'flat rails', back: 'back', bottom: true, stands_on: 'legs', gola: true, corner: false }, full: { top: 'full', back: 'back', bottom: true, stands_on: 'legs', gola: true, corner: false } };
export const options = OPTIONS.rails;

/** the layouts, each marked with the box it goes on */
export const layouts = () => { const d = DATA(); return [...d.rails.map((l) => ({ ...l, box: 'rails' })), ...d.full.map((l) => ({ ...l, box: 'full' }))]; };
const boxOf = (key) => (['P', 'B:S'].includes(key) ? 'full' : 'rails');
export const configKey = (c) => `${construct}|${JSON.stringify(OPTIONS[boxOf(c.layout)])}|${c.layout}|${c.opening}${boxOf(c.layout) === 'full' && K2.variantOf(c) ? `|${K2.variantOf(c)}` : ''}`;

export function build(c) {
  const L = layouts().find((l) => l.key === c.layout);
  const u = L.box === 'full' ? buildUnit(shaped(L, c), cfgOf(c)) : buildUnit(L, c);
  u.golaChanged = L.openings.Gola?.changed ?? null;
  return u;
}
export const check = (u) => [...checkUnit(u), ...checkGola(u)];

/** every configuration: K1's for its layouts on the rails box, K2's for its layouts on the full-top box, all with Gola */
export function configs() {
  const Ls = layouts();
  return limitHeights('K3', [...K1.allConfigs(Ls.filter((l) => l.box === 'rails'), OPENINGS), ...K2.configs(Ls.filter((l) => l.box === 'full'))], build, check);
}

/** each in-scope module mapped to the two Gola boxes, against what K3 builds */
export function coverage() {
  const rows = JSON.parse(fs.readFileSync(path.join(ROOT, '.data/module-map.json'), 'utf8')).rows.filter((r) => r.call === 'built' && Object.values(BOXES).includes(r.box));
  const units = new Map(JSON.parse(fs.readFileSync(path.join(ATOM, 'base-units.json'), 'utf8')).units.map((u) => [u.id, u]));
  const Ls = new Map(layouts().map((l) => [l.key, l]));
  return rows.map((r) => {
    const u = units.get(r.id), diffs = [];
    if (!u) return { ...pick(r), status: 'not covered', why: "no base-unit record in Atom (its layout isn't known)" };
    const key = u.look === 'S' && u.pullout ? 'P' : u.look, L = Ls.get(key);
    if (!L || BOXES[L.box] !== r.box) return { ...pick(r), layout: key, status: 'not covered', why: `layout ${key} on this box isn't one K3 builds` };
    if (u.grip !== 'Gola') return { ...pick(r), layout: key, opening: u.grip, status: 'not covered', why: `opening ${u.grip} on a Gola box` };
    diffs.push(`height ${heightOf(u)} mm today, ${RULES.box.H} mm in V3 (the 32 mm grid)`);
    const w = widthsFor(key);
    if (w.kind === 'standard') { const off = (u.widths ?? []).filter(([W]) => !w.list.includes(W)); if (off.length) diffs.push(`made at ${off.map(([W]) => W).join(', ')} mm: moves to the nearest of ${w.list.join(', ')} mm`); }
    else { const off = (u.widths ?? []).filter(([W]) => W < w.min || W > w.max); if (off.length) diffs.push(`made outside its range (${off.map(([W]) => W).join(', ')} mm): the run takes the rest`); }
    if (L.openings.Gola.changed) diffs.push(`its fronts: ${L.openings.Gola.changed}`);
    if (/H\dDR/.test(r.code)) diffs.push('a hob unit today, the same drawer stack on this box');
    if (/450W-S/.test(r.code)) diffs.push('the 450 mm door with a blind corner panel (no fitting today)');
    if (u.semi) diffs.push('a semi-modular grade (materials), on the same box and fronts');
    const c = { layout: key, opening: 'Gola', ...(key === 'B:S' ? { hand: u.hand || (/Right/.test(r.code) ? 'R' : 'L'), door: /450W-S/.test(r.code) ? 450 : 'run' } : {}) };
    return { ...pick(r), layout: key, opening: 'Gola', key: configKey(c), status: diffs.length > 1 ? 'covered with a difference' : 'covered', diffs };
  });
}
const pick = (r) => ({ id: r.id, code: r.code, name: r.name, brand: r.brand, homes: r.homes_last_year, pieces: r.pieces_last_year });
const heightOf = (u) => { const h = u.use?.heights ?? u.heights; return Array.isArray(h) && h.length ? h[0][0] : 700; };
