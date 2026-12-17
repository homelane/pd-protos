// SKU Creator V3, loop WF: the wardrobe's front type (its finish) as its own layer over the loft (W1), the hinged wardrobe
// (W2) and the sliding wardrobe (W3). PD, 11 Dec 2026: "an aluminium shutter base with a glass front (frosted, tinted, or
// plain glass). It can be sliding, hinged, laminate, acrylic, or membrane ... for our wardrobe runs, we're able to cover
// all these types." Pre-laminated board, HPL laminate, acrylic, membrane, PU, mirror on board (kept, PD) and an aluminium
// frame with plain, frosted, grey or bronze tinted, fluted or lacquered glass, its drawer fronts board (a mixed front); each changing the door's thickness and
// edge, its weight (the hinges and their type, a sliding track), its largest size, its handles and its cup. Rules
// src/rules/finishes.mjs, the layer src/finish.mjs, its checks src/checks-finish.mjs on top of each unit's own loop's.
import fs from 'node:fs';
import path from 'node:path';
import { WF_RULES_VERSION, FINISHES, GLASSES, NOT_BUILT, finishOf, shadesOf } from '../rules/finishes.mjs';
import { MAKERS } from '../makers.mjs';
import { buildUnit } from '../unit.mjs';
import { buildSliding } from '../sliding.mjs';
import { hingeHook, finishUnit, finishSliding } from '../finish.mjs';
import { checkFinish } from '../checks-finish.mjs';
import * as W1 from './w1.mjs';
import * as W2 from './w2.mjs';
import * as W3 from './w3.mjs';
import { shaped as loftShaped, cfgOf as loftCfg, rulesOf as loftRules } from '../loftcfg.mjs';
import { shaped as wardShaped, cfgOf as wardCfg, rulesOf as wardRules, depthsOf } from '../wardcfg.mjs';

const ROOT = path.resolve(import.meta.dirname, '../..');
export const id = 'WF';
export const title = 'Wardrobe front types';
export const construct = 'Wardrobe front type';
export const box = 'The fronts of the loft (W1), the hinged wardrobe (W2) and the sliding wardrobe (W3)';
export const rulesVersion = WF_RULES_VERSION;
export const options = { layer: 'front type', over: ['W1', 'W2', 'W3'] };
export const BASES = { W1, W2, W3 };
/** every front type: a board finish, or the aluminium frame with each glass */
export const TYPES = Object.entries(FINISHES).flatMap(([k, F]) => (F.kind === 'frame' ? Object.keys(GLASSES).map((g) => ({ finish: k, glass: g })) : [{ finish: k, glass: null }]));
export const typeKey = (c) => `${c.finish}${c.glass ? `:${c.glass}` : ''}`;
// W1's A and (A|A) are its aluminium-glass shutters by layout: here that is the alu finish on S and (S|S)
const BASE_LAYOUTS = { W1: () => W1.layouts().filter((l) => !l.key.includes('A')), W2: () => W2.layouts().filter((l) => l.key !== 'O'), W3: () => W3.layouts() };
export const layouts = () => Object.entries(BASE_LAYOUTS).flatMap(([b, f]) => f().map((l) => ({ ...l, base: b })));
export const configKey = (c) => `${construct}|${c.base}|${c.layout}|${c.opening}|${typeKey(c)}`;

/** c = { base: 'W1' | 'W2' | 'W3', finish, glass, ...the base loop's configuration } */
export function build(c) {
  const F = finishOf(c.finish, c.glass);
  if (c.base === 'W3') return { ...finishSliding(W3.build(c), F), base: 'W3', layout: c.layout };
  const L = BASE_LAYOUTS[c.base]().find((l) => l.key === c.layout);
  const u = c.base === 'W1' ? buildUnit(loftShaped(L, c), { ...loftCfg(c), hingesAtLeast: hingeHook(F) }, loftRules(L)) : buildUnit(wardShaped(L, c), { ...wardCfg(c), hingesAtLeast: hingeHook(F) }, wardRules(L));
  return { ...finishUnit(u, F), base: c.base };
}
/** the unit's own loop's checks on it as built (but the size rule's hinge count, which WF.hinges takes over), then WF's */
export function check(u) {
  const own = BASES[u.base].check(u.pre).filter((r) => r.id !== 'K1.hinges');
  return [...own, ...checkFinish(u)];
}
/** the base loops' configurations WF runs each front type on: every layout and opening, each maker, the heights, the
 *  smallest and largest widths */
function baseConfigs() {
  const out = [];
  for (const L of BASE_LAYOUTS.W1()) for (const opening of Object.keys(L.openings)) for (const maker of Object.keys(MAKERS)) for (const H of [400, 720, 1296]) for (const W of [L.widths.min, L.widths.max]) for (const top of [0, 100]) {
    if (top && H - top < 300) continue;
    out.push({ base: 'W1', layout: L.key, opening, maker, H, W, D: 560, on: 'wardrobe', top, hand: 'L', shelves: H >= 592 ? 1 : 0 });
  }
  for (const L of BASE_LAYOUTS.W2()) for (const opening of Object.keys(L.openings)) for (const maker of Object.keys(MAKERS)) for (const H of [1712, 2000, 2128]) for (const W of [L.widths.min, L.widths.max])
    out.push({ base: 'W2', layout: L.key, opening, maker, H, W, D: depthsOf(L)[0], hand: 'L' });
  for (const L of BASE_LAYOUTS.W3()) for (const opening of Object.keys(L.openings)) for (const maker of Object.keys(MAKERS)) for (const H of [1712, 2000, 2128]) for (const W of [L.widths.min, L.widths.max])
    out.push({ base: 'W3', layout: L.key, opening, maker, H, W, D: 600 });
  return out;
}
let cache = null;
/** every front type on every base configuration, split into what is built and what the rules refuse (with why) */
function sweep() {
  if (cache) return cache;
  const built = [], refused = [];
  for (const b of baseConfigs()) for (const t of TYPES) { const c = { ...b, ...t }, u = build(c); (u.refused.length ? refused : built).push(u.refused.length ? { c, why: u.refused } : c); }
  return (cache = { built, refused });
}
export const configs = () => sweep().built;
/** what is built and what is refused with why (scripts/fronts-offer.mjs writes SpaceCraft's offer from it) */
export const sweepAll = () => sweep();
/** the count with the glass shades: each built configuration once per shade its glass is offered in (a shade changes the
 *  colour only, so the build and its checks are the same; PD, 11 Dec 2026: count the tinted, fluted and lacquered shades) */
export function variants() {
  const by = {}; let n = 0;
  for (const c of sweep().built) { const k = typeKey(c), m = c.glass ? shadesOf(c.glass) : 1; (by[k] ??= { configs: 0, shades: m, variants: 0 }); by[k].configs++; by[k].variants += m; n += m; }
  return { total: n, byType: by };
}
/** what the rules refuse, by front type and base, with the first reason (the loop's report and the page) */
export function refusals() {
  const out = {};
  for (const { c, why } of sweep().refused) { const k = `${typeKey(c)} on ${c.base} ${c.layout} ${c.opening}`; (out[k] ??= { n: 0, why: why[0] }).n++; }
  return out;
}
// what homes chose (finish families, Atom Simple's facades) and the front type V3 builds it as
const AS = { Prelam: 'prelam', Laminate: 'laminate', Acrylic: 'acrylic', Membrane: 'membrane', PU: 'pu', 'Glass: Lacquered': 'alu:lacquered', 'Glass: Mirror': 'mirror', 'Glass: Clear': 'alu:clear', 'Glass: Frosted': 'alu:frosted', 'Glass: Tinted': 'alu:tinted', 'Glass: Fluted': 'alu:fluted' };
export const builtAs = (family) => AS[family] ?? null;
export function coverage() {
  const chosen = JSON.parse(fs.readFileSync(path.join(ROOT, 'data/front-chosen.json'), 'utf8')).byModule;
  const cov = { W1: new Map(W1.coverage().map((r) => [r.id, r])), W2: new Map(W2.coverage().map((r) => [r.id, r])), W3: new Map(W3.coverage().map((r) => [r.id, r])) };
  const refusedOn = {}; for (const { c } of sweep().refused) (refusedOn[`${c.base}|${c.layout}|${c.opening}`] ??= new Set()).add(typeKey(c));
  const builtOn = {}; for (const c of sweep().built) (builtOn[`${c.base}|${c.layout}|${c.opening}`] ??= new Set()).add(typeKey(c));
  const rows = JSON.parse(fs.readFileSync(path.join(ROOT, '.data/module-map.json'), 'utf8')).rows.filter((r) => r.call === 'built' && (r.construct === 'Loft box' || r.construct === 'Wardrobe box'));
  return rows.map((r) => {
    const pick = { id: r.id, code: r.code, name: r.name, brand: r.brand, homes: r.homes_last_year, pieces: r.pieces_last_year };
    const base = r.construct === 'Loft box' ? 'W1' : cov.W3.has(r.id) ? 'W3' : 'W2', bc = cov[base].get(r.id);
    if (!bc || bc.status === 'not covered') return { ...pick, base, status: 'not covered', why: `its box is not built: ${bc?.why ?? 'not in its loop'}` };
    const layout = base === 'W1' ? bc.layout.replace(/A/g, 'S') : bc.layout, opening = bc.opening, k = `${base}|${layout}|${opening}`;
    const ch = chosen[r.id]?.chosen ?? {}, fams = Object.entries(ch).filter(([, n]) => n > 0), diffs = [];
    if (base === 'W1' && /A/.test(bc.layout)) diffs.push("W1's aluminium-glass shutter, here the aluminium frame on the plain shutter's layout");
    if (!fams.length) diffs.push("no finish record for it in Atom's facades: every front type built is offered");
    const notBuilt = fams.filter(([f]) => !builtAs(f)), refused = fams.filter(([f]) => builtAs(f) && !(builtOn[k]?.has(builtAs(f))) && refusedOn[k]?.has(builtAs(f)));
    if (notBuilt.length) diffs.push(`not built as a front type: ${notBuilt.map(([f, n]) => `${f} (${n} pieces on its front set${NOT_BUILT[f] ? `; ${NOT_BUILT[f]}` : ''})`).join(', ')}`);
    if (refused.length) diffs.push(`refused by rule at its sizes: ${refused.map(([f, n]) => `${f} (${n} pieces on its front set)`).join(', ')}`);
    return { ...pick, base, layout, opening, chosen: ch, key: configKey({ base, layout, opening, finish: 'laminate' }), status: diffs.length ? 'covered with a difference' : 'covered', diffs };
  });
}
