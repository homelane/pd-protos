// SKU Creator V3, loop K5: the front layouts of the base units with no bottom panel, each family with Nucleus's own front
// formulas, read only from the Nucleus dump SKU Creator V2 staged, with V2's own reader (as scripts/k2-layouts.mjs to
// k4-layouts.mjs read them), for the modules mapped to the base boxes with no bottom (.data/module-map.json).
// Nucleus's H for these is the height from the floor; V3's box is the base box above the plinth, so every formula is
// read at H + P (P the plinth, the run's legs) and set down by P: H becomes (H+P) and a front's z becomes (z)-P.
// Writes data/k5-layouts.json: codes, formulas and each layout's width range and usual widths as sold. No price. Left for their own loops: the breakfast tables (BT*),
// the built-in oven and hob unit (BBOHM) and the grain trolley (B1DR1GT).
// Runs on V2's tsx (its reader is TypeScript):
//   cd "../SKU Creator V2" && node_modules/.bin/tsx "../SKU Creator V3/scripts/k5-layouts.mjs"
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { createRequire } from 'node:module';

const V3 = path.resolve(import.meta.dirname, '..');
const V2 = process.env.V3_V2 ?? path.resolve(V3, '../SKU Creator V2');
const STAGE = process.env.V3_STAGE ?? path.join(V2, '.data/nucleus/preprod-2026-11-06');
const ATOM = process.env.V3_ATOM ?? path.resolve(V3, '../Catalogue Consolidation Alterego/.data');
const rows = JSON.parse(fs.readFileSync(path.join(V3, '.data/module-map.json'), 'utf8')).rows.filter((r) => r.call === 'built' && /^Base box/.test(r.box) && /no bottom/.test(r.box));
const units = new Map(JSON.parse(fs.readFileSync(path.join(ATOM, 'base-units.json'), 'utf8')).units.map((u) => [u.id, u]));
export const LATER = /^(DW-)?BT[SHV]B|BBOHM|B1DR1GT/;
/** the family a module is, from its code (Nucleus's own naming) */
export function familyOf(code) {
  if (LATER.test(code)) return null;
  if (/BF&/.test(code)) return /-(100|150)\b/.test(code) ? 'frameSkirt' : 'frame';
  if (/BBCG|(^|-)G\dS/.test(code)) return 'cylinder';
  if (/(^|-)S\dS|SBBC/.test(code)) return /NBB/.test(code) ? 'sinkNbb' : 'sink';
  return 'nbb';
}
const { draftSpecs } = await import(pathToFileURL(path.join(V2, 'packages/nucleus/src/families.ts')).href);
const { DatabaseSync } = createRequire(import.meta.url)('node:sqlite');
const st = new DatabaseSync(path.join(STAGE, 'staging.sqlite'), { readOnly: true });
const specs = draftSpecs(st, new Set(rows.map((r) => r.id)), path.basename(STAGE));
st.close();
const kindOf = (name, type) => /no shutter/i.test(name) || /^NS$/i.test(type) ? null : /blind corner panel/i.test(name) || /^PL$/i.test(type) ? 'panel'
  : /filler 1/i.test(name) ? 'return' : /filler/i.test(name) || /FL$/i.test(type) ? 'filler'
  : /pullout/i.test(name) ? 'pullout' : /drawer|facia|^DFB$/i.test(name) || /DF$/i.test(type) ? 'drawer' : 'door';
const setDown = (f) => String(f).replace(/\bH\b/g, '(H+P)');
const fronts = (id) => (specs.get(id)?.fronts ?? []).map((f) => ({ name: f.name, type: f.type, kind: kindOf(f.name, f.type), w: setDown(f.w), h: setDown(f.h), x: setDown(f.x), z: `(${setDown(f.z)})-P` })).filter((f) => f.kind);
const plain = (r) => !/Regular|-DC$|DW-|-QP$|-SE\d?|-150|-0$/i.test(r.code);
const look = (r) => { const u = units.get(r.id); return u?.look === 'S' && u?.pullout ? 'P' : u?.look; }, grip = (r) => units.get(r.id)?.grip;
const OPEN = ['Handle', 'G-profile', 'Gola'];
const of = (fam) => rows.filter((r) => familyOf(r.code) === fam);
const bestOf = (list, test) => list.filter(test).sort((a, b) => (plain(b) - plain(a)) || (b.pieces_last_year - a.pieces_last_year))[0];
// the 3-drawer Gola stack takes K3's C channel under its top drawer (PD, 10 Dec 2026), as K3 and K4 do; read at H + P
const FIX3 = (fs_) => fs_.map((f, i) => (i === 0 ? { ...f, h: '((H+P)/4)-32', z: '((H+P)-24-(((H+P)/4)-32))-P' } : i === 1 ? { ...f, h: '((H+P)/4)-32', z: '(((H+P)/2)+14)-P' } : f));
// a Gola unit on a skirting: Nucleus sets its fronts 10 mm lower than on legs; V3 lines them up with the run's (K3's: 1 mm
// over the plinth), as one run on one grid
const SKIRT = /^Gola-(G\dS|BBCG|S\dS-v1|S\dS-1|BF&\dS-100|BF&S-100)/;
const up10 = (fs_) => fs_.map((f) => ({ ...f, z: `(${f.z})+10` }));
const as = (r) => r && SKIRT.test(r.code) ? { code: r.code, fronts: up10(fronts(r.id)), changed: "the fronts 10 mm higher than Nucleus's skirting Gola unit, in line with the run's Gola units (K3)" } : r && (/^Gola-B3DR/.test(r.code) ? { code: r.code, fronts: FIX3(fronts(r.id)), changed: "a C channel under the top drawer (Nucleus: 2 mm), the top two fronts (H/4)-32 for Nucleus's (H/4)-20 (PD, 10 Dec 2026, loop K3)" } : { code: r.code, fronts: fronts(r.id) });
const LABEL = { S: '1 shutter', '(S|S)': '2 shutters', P: 'Bottle pull-out', '[D/D]e': '2 drawers, equal', '[D/D/D]g': '3 drawers, graduated', 'B:S': 'Blind corner, 1 shutter' };
const out = {};
for (const fam of ['nbb', 'cylinder', 'sink', 'sinkNbb', 'frame', 'frameSkirt']) {
  const list = of(fam), keys = [...new Set(list.map(look))].filter((k) => LABEL[k]);
  const range = (key) => { const us = list.filter((r) => look(r) === key).map((r) => units.get(r.id)).filter((u) => u?.w), cnt = new Map();
    for (const u of us) for (const [W, n] of u.widths ?? []) cnt.set(W, (cnt.get(W) ?? 0) + n);
    return { min: Math.min(...us.map((u) => u.w[0])), max: Math.max(...us.map((u) => u.w[1])), usual: [...cnt].sort((a, b) => b[1] - a[1]).slice(0, 3).map(([W]) => W).sort((a, b) => a - b) }; };
  out[fam] = keys.map((key) => ({ widths: range(key), ...(key === 'B:S'
    ? { key, label: LABEL[key], openings: Object.fromEntries(OPEN.map((g) => [g, { hands: { L: as(bestOf(list, (r) => look(r) === key && grip(r) === g && /Left/i.test(r.code))), R: as(bestOf(list, (r) => look(r) === key && grip(r) === g && /Right/i.test(r.code))) } }]).filter(([, o]) => o.hands.L || o.hands.R).map(([g, o]) => [g, { hands: { L: o.hands.L ?? o.hands.R, R: o.hands.R ?? o.hands.L }, ...(o.hands.L && o.hands.R ? {} : { oneHand: true }) }])) }
    : { key, label: LABEL[key], openings: Object.fromEntries(OPEN.map((g) => [g, as(bestOf(list, (r) => look(r) === key && grip(r) === g))]).filter(([, o]) => o)) }) }));
}
const left = rows.filter((r) => !familyOf(r.code));
fs.writeFileSync(path.join(V3, 'data/k5-layouts.json'), JSON.stringify({
  made: new Date().toISOString().slice(0, 10),
  source: "Nucleus's front formulas, read with SKU Creator V2's reader from the Nucleus dump of 6 Nov 2026 (the most sold plain HomeLane module of each family, layout, opening and hand), read at H + P and set down by P",
  later: left.map((r) => r.code), families: out,
}, null, 1));
for (const [fam, Ls] of Object.entries(out)) console.log(fam.padEnd(9), Ls.map((L) => `${L.key} ${L.widths.min}-${L.widths.max} (${L.widths.usual}) [${Object.entries(L.openings).map(([g, o]) => `${g}:${o.code ?? `${o.hands.L.code}/${o.hands.R.code}`}`).join(' ')}]`).join('  '));
console.log('later:', left.length, 'modules', left.reduce((a, r) => a + r.homes_last_year, 0), 'homes');
