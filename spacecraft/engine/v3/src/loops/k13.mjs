// SKU Creator V3, loop K13: the run's parts (Atom's parts: fillers, end panels, skirting, the counter top), placed by the
// run solver (src/run.mjs) over runs made of the units the other loops build; each unit built by its own loop at the width
// the solver gives it and checked by that loop. PD, 10 Dec 2026: "Start the next loop ... till all the loops are completed".
import fs from 'node:fs';
import path from 'node:path';
import { K13_RULES_VERSION, RUN } from '../rules/kitchen-run.mjs';
import { solveRun } from '../run.mjs';
import { checkRun } from '../checks-run.mjs';
import * as K1 from './k1.mjs';
import * as K4 from './k4.mjs';
import * as K7 from './k7.mjs';
import * as K9 from './k9.mjs';
import * as K12 from './k12.mjs';

const ROOT = path.resolve(import.meta.dirname, '../..');
const LOOPS = { K1, K4, K7, K9, K12 };
export const id = 'K13';
export const title = "Kitchen run's parts";
export const construct = 'Run';
export const box = 'The run: fillers, end panels, skirting, counter top';
export const rulesVersion = K13_RULES_VERSION;
export const options = { run: true };
import { TEMPLATES, OPENING, runOf, spanOf } from '../runs.mjs';
export { TEMPLATES };
export const layouts = () => Object.entries(TEMPLATES).map(([key, t]) => ({ key, label: `${t.kind === 'base' ? 'Base run' : 'Wall row'}: ${t.units.map((u) => u.id).join(', ')}`, openings: { Handle: {} } }));
export const configKey = (c) => `${construct}|${c.layout}|${c.ends.join('-')}`;
export function build(c) { return { ...solveRun(runOf(c.layout, c.length, c.ends)), layout: c.layout, opening: 'Handle', maker: c.maker, H: 0, W: c.length }; }
const musts = (u, maker) => {
  const L = LOOPS[u.loop], c = { layout: u.layout, opening: OPENING[u.loop], maker, H: u.H, W: u.W, hand: 'L', shelves: 1 };
  return L.check(L.build(c)).filter((x) => !x.ok && x.severity === 'must').map((x) => x.id);
};
export const check = (r) => checkRun(r, (u) => musts(u, r.maker));
/** each run at lengths from its shortest to its longest, at each pair of ends; and two lengths it can't take, refused */
export function configs() {
  const out = [];
  for (const key of Object.keys(TEMPLATES)) for (const ends of [['wall', 'wall'], ['wall', 'open'], ['open', 'wall'], ['open', 'open']]) {
    const [a, b] = spanOf(key, ends);
    for (const length of [...new Set([a, a + 1, Math.round(a + (b - a) / 3), Math.round((a + b) / 2) + 7, b - 1, b])]) for (const maker of ['hettich', 'hafele']) out.push({ layout: key, ends, length, maker });
  }
  return out;
}
/** runs the solver must refuse: too short and too long, each with its reason */
export const refusals = () => Object.keys(TEMPLATES).flatMap((key) => [{ layout: key, ends: ['wall', 'wall'], length: 900, maker: 'hettich' }, { layout: key, ends: ['open', 'open'], length: 9000, maker: 'hettich' }]);
export function coverage() {
  const rows = JSON.parse(fs.readFileSync(path.join(ROOT, '.data/module-map.json'), 'utf8')).rows.filter((r) => r.call === 'part' && /^(KBF|KWF|BEP|WEP|TU-EP|CT|Skirting|Filler-Inline|KIT-WEP|OMB|OMW|BF|WF|EP)/i.test(r.code));
  return rows.map((r) => {
    const diffs = [];
    if (/KBF|KWF|Filler|OMBF|OMWF|OMBSF/.test(r.code)) diffs.push('at most 50 mm (PD); homes bought 100, the rest taken by the shutter units');
    if (/EP/.test(r.code)) diffs.push("18 mm, its unit's depth and 20 more, its height (Nucleus's)");
    if (/^CT/.test(r.code)) diffs.push('600 deep, in pieces at most 3,000 long, the joints clear of the cut-outs (assumed)');
    if (/Skirting/.test(r.code)) diffs.push('in 2,400 lengths with a return at each open end (assumed)');
    if (/OMBSF/.test(r.code)) return { ...pick(r), status: 'not covered', why: 'a suspended filler (over a gap, off the floor): the living-room loop' };
    if (/-DC/.test(r.code)) diffs.push("DesignCafe's, the same part");
    if (/BSL/.test(r.code)) diffs.push('BSL, the same part in its board');
    return { ...pick(r), status: diffs.length ? 'covered with a difference' : 'covered', diffs, key: `Run|${r.code}` };
  });
}
const pick = (r) => ({ id: r.id, code: r.code, name: r.name, brand: r.brand, homes: r.homes_last_year, pieces: r.pieces_last_year });
