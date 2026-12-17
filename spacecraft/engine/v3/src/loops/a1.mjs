// SKU Creator V3, loop A1: the kitchen's appliances, built from rules (PD, 12 Dec 2026: V3 models only, appliances first;
// built from rules, a gap shown where V3 has nothing). Each form at every width the rules make it, checked against the V3
// unit, bay or gap that takes it (src/appliance.mjs); an under-counter kind with the base run's lines (700 or 750 on 100 or
// 150 legs) it fits under.
//
// Coverage is of the store's products, not Nucleus's modules: every appliance SKU Creator V2 sells (as SpaceCraft's V2
// export carries it, read only) is mapped to the form that stands for it, by its kind and size; a chimney's shape from its
// name or, where the props pass read it, its store photo (.data/props/shapes.json, Claude's reading, kept as such). Homes
// per product aren't known yet (the quotes carry appliances as store lines, not mapped): counted as 0, said so.
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { KINDS, FORMS, NOT_YET, A1_RULES_VERSION } from '../rules/appliances.mjs';
import { buildAppliance, checkAppliance } from '../appliance.mjs';

const ROOT = path.resolve(import.meta.dirname, '../..');
const SC = path.resolve(ROOT, '../SpaceCraft Alterego/prototype-3');
export const id = 'A1';
export const title = 'Kitchen appliances';
export const construct = 'Appliance';
export const box = 'No box: the appliance as a form, in the unit, bay or gap V3 makes for it';
export const rulesVersion = A1_RULES_VERSION;
export const options = { kind: 'appliance', layer: false };
export const layouts = () => FORMS.map((f) => ({ key: `${f.kind}/${f.form}`, label: `${f.label} ${KINDS[f.kind].label.toLowerCase()}`, kind: f.kind, form: f.form }));
export const configKey = (c) => `${construct}|${c.kind}/${c.form}`;
export const build = (c) => buildAppliance(c);
export const check = (a) => checkAppliance(a);

export function configs() {
  const out = [];
  for (const f of FORMS) for (const W of f.widths) {
    const base = { kind: f.kind, form: f.form, W, layout: `${f.kind}/${f.form}`, opening: '-', maker: '-', H: f.std[2] };
    if (f.kind === 'chimney') for (const hobW of [600, 700, 860, 900]) out.push({ ...base, hobW });
    else out.push(base);
  }
  return out;
}

/** a configuration in words, for a failure line */
export const describe = (c) => `${c.kind}/${c.form} W${c.W}${c.hobW ? ` over a ${c.hobW} hob` : ''}`;

// ---------------------------------------------------------------- coverage: the store's products
export function storeAppliances() {
  const f = path.join(SC, 'data/v2/hl_catalogue.js'); if (!fs.existsSync(f)) return [];
  const ctx = { window: {} }; ctx.window.window = ctx.window; vm.createContext(ctx);
  vm.runInContext(fs.readFileSync(f, 'utf8'), ctx);
  return Object.values(ctx.window.HL_CATALOGUE?.appliances ?? {}).filter((a) => a.live !== false);
}
const shapes = () => { const f = path.join(ROOT, '.data/props/shapes.json'); return fs.existsSync(f) ? JSON.parse(fs.readFileSync(f, 'utf8')) : {}; };
const TALL = new Set(['fridge', 'dishwasher', 'washer']), FLAT = new Set(['hob', 'sink']);
/** a store product's sizes as W, D, H (the store's data mixes the axes) */
export function dimsOf(kind, a) {
  const d = [a.w_mm, a.d_mm, a.h_mm].map(Number);
  if (TALL.has(kind)) { const i = d.indexOf(Math.max(...d)), r = d.filter((_, j) => j !== i); return [r[0], r[1], d[i]]; }
  if (FLAT.has(kind)) { const i = d.indexOf(Math.min(...d)), r = d.filter((_, j) => j !== i).sort((x, y) => y - x); return [r[0], r[1], d[i]]; }
  return d;
}
/** the form a store product stands as, or the reason none does */
export function formFor(a, sh = {}) {
  const r = a.role ?? '', n = String(a.name ?? '').toLowerCase();
  const m = {
    hob2: ['hob', 'gas-2'], hob3: ['hob', 'gas-3'], hob4: ['hob', 'gas-4'], hob5: ['hob', 'gas-5'], inductionHob: ['hob', 'induction-4'],
    chimneyCurved90: ['chimney', 'curved'], chimneyIsland: ['chimney', 'island'], chimneyFilterless: ['chimney', 'filterless'],
    ovenBuiltIn: ['oven', 'oven-60'], ovenBuiltIn2: ['oven', 'oven-60'], ovenBuiltInPremium: ['oven', 'oven-60'],
    microwaveBuiltIn: ['microwave', 'built-in'], microwaveConvection: ['microwave', 'countertop'], waterPurifier: ['purifier', 'wall-ro'],
    fridge1D: ['fridge', 'single'], fridge2D: ['fridge', 'double'], fridge2DLarge: ['fridge', 'double'], fridgeSxS: ['fridge', 'side-by-side'], fridge4D: ['fridge', 'four-door'], fridge4DPremium: ['fridge', 'four-door'],
    dishwasherFree: ['dishwasher', 'free'], washerFrontLoad: ['washer', 'front-load'], washerTopLoad: ['washer', 'top-load'],
    otg: ['otg', 'otg-35'], otg45: ['otg', 'otg-45'], otg60: ['otg', 'otg-60'],
  }[r];
  if (m) return m;
  if (r === 'chimneyStraight60') { const s = sh[a.code]?.shape ?? (/pyramid/.test(n) ? 'pyramid' : /inclin|slant|angled/.test(n) ? 'inclined' : /curv/.test(n) ? 'curved' : 'straight');
    return ['chimney', { box: 'straight', 'T-shape': 'straight', straight: 'straight', pyramid: 'pyramid', inclined: 'inclined', curved: 'curved' }[s] ?? 'straight']; }
  if (r === 'sinkSingle') return ['sink', /drain/.test(n) ? 'single-drain' : 'single'];
  if (r === 'sinkDouble') return ['sink', /drain/.test(n) ? 'double-drain' : 'double'];
  if (r === 'dishwasherBuiltIn') return ['dishwasher', Number(a.w_mm) < 500 ? 'built-in-45' : 'built-in-60'];
  if (r === 'geyser') return { why: NOT_YET[0] };
  if (r === 'tvWall') return { why: NOT_YET[0] };
  if (r === 'smallAppliance') return { why: NOT_YET[1] };
  if (r === 'tap') return { why: NOT_YET[2] };
  if (r === 'hotPlate' || r === 'induction') return { why: 'a cooker that stands on the counter: a later pass with the counter-top kinds' };
  return { why: `no form for its role ${r || '(none)'}` };
}
export function coverage() {
  const sh = shapes();
  return storeAppliances().map((a) => {
    const row = { id: a.code, code: a.code, name: a.name, brand: 'HL', homes: 0, pieces: 0, role: a.role };
    const m = formFor(a, sh); if (!Array.isArray(m)) return { ...row, status: 'not covered', why: m.why };
    const [kind, form] = m, F = KINDS[kind].forms[form], [W, D, H] = dimsOf(kind, a), out = [];
    ['W', 'D', 'H'].forEach((ax, i) => { const v = [W, D, H][i], [lo, hi] = F.range[i]; if (!(v >= lo && v <= hi)) out.push(`its ${ax} ${v} outside the form's ${lo} to ${hi}`); });
    return { ...row, kind, form, size: [W, D, H], key: configKey({ kind, form }), status: out.length ? 'covered with a difference' : 'covered', diffs: out };
  });
}

if (process.argv[1] && path.resolve(process.argv[1]) === path.resolve(import.meta.filename)) {
  const cov = coverage(), by = {};
  for (const c of cov) { const k = c.status === 'not covered' ? `not covered: ${c.why}` : `${c.kind}/${c.form} ${c.status}`; by[k] = (by[k] ?? 0) + 1; }
  console.log(`${cov.length} store appliances`); for (const [k, v] of Object.entries(by).sort((a, b) => b[1] - a[1])) console.log(String(v).padStart(5), k);
}
