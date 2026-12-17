// SKU Creator V3, loop WI: a wardrobe's internals, as their own layer over a bare wardrobe box (loop W2). PD, 11 Dec 2026:
// "when we do wardrobes, I want to do internal separately through a new logic, not how it's done already", then "we should
// be able to give a purpose or the kind of wardrobe it is, and the internals get crafted or identified based on what the
// usage is". Two kinds of configuration: every purpose in every box (W2's, and each W3 box) that holds its musts, composed
// by src/internals.mjs; and the grammar itself (every top half, drawers, bottom half and split) in a spread of boxes, one
// bay and beside a divider. What a box can't take is refused by rule and listed (refusals). Rules src/rules/internals.mjs,
// checks src/checks-internals.mjs. The box's own checks are W2's.
import fs from 'node:fs';
import path from 'node:path';
import { WI_RULES_VERSION, PLANS, PURPOSES, TOPS, UNDERS, SPLITS, LIFTS, specOf, specKey } from '../rules/internals.mjs';
import { baysOf, plansFor, specFits, compose, layInternals, layPurpose, canSplit, merged } from '../internals.mjs';
import * as W3 from './w3.mjs';
import * as W2 from './w2.mjs';
import { checkInternals } from '../checks-internals.mjs';

const ROOT = path.resolve(import.meta.dirname, '../..');
export const id = 'WI';
export const title = 'Wardrobe internals';
export const construct = 'Wardrobe internals';
export const box = 'Inside a wardrobe box (loop W2)';
export const rulesVersion = WI_RULES_VERSION;
export const options = { layer: 'internals', over: 'W2' };
export const layouts = () => W2.layouts();
export { plansFor };

/** every bay spec of the grammar, once (a split only where there are two halves to split) */
export function grammar() {
  const out = new Map();
  // the lift in each maker's version (the customer's choice)
  const tops = [['shelves', 'short'], ['hang', 'short'], ['hang', 'long'], ['hang-shelves', 'short'], ['hang-shelves', 'long'], ...Object.keys(LIFTS).map((k) => ['lift', 'short', k])];
  for (const [top, drop, lift] of tops) for (const [drawers, lock] of [[0, false], [1, false], [1, true], [2, false], [3, false]]) for (const under of Object.keys(UNDERS)) for (const split of Object.keys(SPLITS)) {
    const s = specOf({ top, drop, drawers, lock, under, split, ...(lift ? { lift } : {}) }), two = !(top === 'shelves' && under === 'shelves' && !drawers) && (drawers || under !== 'none') && under !== 'none';
    if (!two && split !== 'half') continue;
    out.set(specKey(s), s);
  }
  return [...out.values()];
}
const SAMPLE = { layouts: ['S', '(S|S)', '[D/D](S|S)', 'O'], H: [1712, 2000, 2128] };
const boxKey = (c) => `${c.layout}|${c.maker}|${c.H}|${c.W}|${c.D}|${c.hand}`;
function boxes() {
  const out = [], seen = new Set();
  for (const c of W2.configs()) { const k = boxKey(c); if (seen.has(k)) continue; seen.add(k); out.push(c); }
  return out;
}
/** the box the internals go in: a hinged wardrobe (W2), or one box of a sliding wardrobe (W3, behind its doors' lanes) */
const boxOf = (c) => (c.sliding ? W3.build(c.sliding).boxes[c.box].u : W2.build(c));
const w3boxes = () => W3.configs().map((sc) => { const u = W3.build(sc).boxes[0].u; return { layout: `W3:${sc.layout}`, opening: sc.opening, maker: sc.maker, H: sc.H, W: u.W, D: sc.D, hand: 'L', sliding: sc, box: 0 }; });
export const configKey = (c) => `${construct}|${c.layout}|${c.purpose ? `${c.purpose}${c.lift ? `@${c.lift}` : ''}` : 'by hand'}|${c.purpose ? '' : (c.plans ?? []).map(specKey).join('+')}`;
export function build(c) {
  const u = boxOf(c);
  if (c.purpose) return merged(u, layPurpose(u, c.purpose, c.over ?? {}, { ...(c.bays ? { bays: c.bays } : {}), ...(c.lift ? { lift: c.lift } : {}) }));
  return merged(u, layInternals(u, c.plans));
}
export const check = (m) => checkInternals(m, m.internals);
// a grammar spec in a box: refused by rule (specFits), or by the grid (the solver finds no grid line clear of the hinges)
function tryPlans(u, plans) {
  const bays = baysOf(u, plans.length > 1);
  for (let i = 0; i < plans.length; i++) { const f = specFits(u, plans[i], bays[i]); if (!f.ok) return f.why[0]; }
  const int = layInternals(u, plans), bad = int.bays.find((b) => !b.fit);
  return bad ? bad.why[0] ?? 'it does not solve onto the grid' : null;
}
let cache = null;
function all() {
  if (cache) return cache;
  const cfgs = [], refused = { purpose: {}, grammar: {} };
  const why = (bucket, k, w) => { const r = (bucket[w.replace(/\d+(\.\d+)?/g, 'N')] ??= { n: 0, e: k, why: w }); r.n++; };
  // every purpose in every box that holds its musts
  for (const c of [...boxes(), ...w3boxes()]) {
    const u = boxOf(c);
    for (const k of Object.keys(PURPOSES)) {
      // a brief with a lift, in each maker's lift (the customer picks; the composer falls to the other where one won't go)
      const lifts = PURPOSES[k].holds.some((h) => h.what === 'lift') ? Object.keys(LIFTS) : [null];
      for (const lift of lifts) { const p = compose(u, k, lift ? { lift } : {}); const tag = lift ? `${k} (${lift} lift)` : k; if (p.refused) why(refused.purpose, `${tag} in ${c.layout} ${c.maker} H${c.H} W${c.W} D${c.D}`, `${k}: ${p.refused}`); else cfgs.push({ ...c, purpose: k, ...(lift ? { lift } : {}) }); }
    }
  }
  // the grammar: every spec in a spread of boxes, in one bay and as the second bay beside a divider
  const G = grammar();
  for (const c of boxes().filter((x) => SAMPLE.layouts.includes(x.layout) && SAMPLE.H.includes(x.H) && x.hand === 'L')) {
    const L = W2.layouts().find((l) => l.key === c.layout); if (![L.widths.usual[0], L.widths.max].includes(c.W)) continue;
    const u = boxOf(c);
    for (const s of G) { const w = tryPlans(u, [s]); if (w) why(refused.grammar, `${specKey(s)} in ${c.layout} H${c.H} W${c.W}`, w); else cfgs.push({ ...c, plans: [s] }); }
    if (canSplit(u)) for (const s of G) { const w = tryPlans(u, ['hang', s]); if (w) why(refused.grammar, `hang + ${specKey(s)} in ${c.layout} H${c.H} W${c.W}`, w); else cfgs.push({ ...c, plans: ['hang', s] }); }
  }
  // each named spec (W3's page offers them) in each sliding wardrobe's box
  for (const c of w3boxes()) { const u = boxOf(c); for (const p of plansFor(u)) cfgs.push({ ...c, plans: [p] }); }
  cache = { cfgs, refused };
  return cache;
}
export const configs = () => all().cfgs;
/** what is refused, and why (the loop's report): every purpose a box can't take, by reason; the grammar's refusals by reason */
export function refusals() {
  const { refused } = all(), out = {};
  for (const [bucket, rs] of Object.entries(refused)) for (const r of Object.values(rs)) out[`${bucket}: ${r.why}`] = `${r.n} time${r.n > 1 ? 's' : ''}, e.g. ${r.e}`;
  return out;
}
/** the purposes a box takes, and why not each other (the page reads it) */
export function purposesOf(c) { const u = boxOf(c), ok = [], no = {}; for (const k of Object.keys(PURPOSES)) { const p = compose(u, k); if (p.refused) no[k] = p.refused; else ok.push(k); } return { ok, no }; }
export function coverage() {
  // homes bought no internals as modules of their own: each wardrobe W2 covers carries its internals in its name
  const rows = JSON.parse(fs.readFileSync(path.join(ROOT, '.data/module-map.json'), 'utf8')).rows.filter((r) => r.call === 'built' && r.construct === 'Wardrobe box');
  const w2 = new Map(W2.coverage().map((r) => [r.code, r]));
  return rows.map((r) => {
    const c = w2.get(r.code), pick = { id: r.id, code: r.code, name: r.name, brand: r.brand, homes: r.homes_last_year, pieces: r.pieces_last_year };
    if (!c || c.status === 'not covered') return { ...pick, status: 'not covered', why: `its box is not W2's${c?.why ? `: ${c.why}` : ''}` };
    const plan = /FS\d?RS|NS-S|OT\dED/.test(r.code) ? 'shelves' : 'hang';
    return { ...pick, layout: c.layout, plans: [plan], key: configKey({ layout: c.layout, plans: [plan] }), status: 'covered with a difference', diffs: [`Nucleus names no internals; V3 lays "${PLANS[plan].label}" by its own rules (or any purpose the box takes)`, ...(/FS\dRS/.test(r.code) ? ['the fixed and removable shelf counts set by the bay height, not the name'] : [])] };
  });
}
