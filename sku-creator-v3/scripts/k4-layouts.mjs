// SKU Creator V3, loop K4: the sink and hob units' front layouts, on the base box with upright top rails, each with
// Nucleus's own front formulas, read only from the Nucleus dump SKU Creator V2 staged, with V2's own reader (as
// scripts/k2-layouts.mjs and k3-layouts.mjs read them), for the modules mapped to the four upright-rail boxes on legs
// (.data/module-map.json). Writes data/k4-layouts.json. Codes and formulas only; no price.
// The Gola 3-drawer hob unit takes PD's change from loop K3 (10 Dec 2026): a C channel under the top drawer too.
// Runs on V2's tsx (its reader is TypeScript):
//   cd "../SKU Creator V2" && node_modules/.bin/tsx "../SKU Creator V3/scripts/k4-layouts.mjs"
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { createRequire } from 'node:module';

const V3 = path.resolve(import.meta.dirname, '..');
const V2 = process.env.V3_V2 ?? path.resolve(V3, '../SKU Creator V2');
const STAGE = process.env.V3_STAGE ?? path.join(V2, '.data/nucleus/preprod-2026-11-06');
const ATOM = process.env.V3_ATOM ?? path.resolve(V3, '../Catalogue Consolidation Alterego/.data');
export const K4_BOXES = {
  sink: 'Base box: upright top rails, no back, on legs', sinkGola: 'Base box: upright top rails, no back, on legs, Gola channel',
  hob: 'Base box: upright top rails, back, on legs', hobGola: 'Base box: upright top rails, back, on legs, Gola channel',
};
const rows = JSON.parse(fs.readFileSync(path.join(V3, '.data/module-map.json'), 'utf8')).rows.filter((r) => r.call === 'built' && Object.values(K4_BOXES).includes(r.box));
const units = new Map(JSON.parse(fs.readFileSync(path.join(ATOM, 'base-units.json'), 'utf8')).units.map((u) => [u.id, u]));
const { draftSpecs } = await import(pathToFileURL(path.join(V2, 'packages/nucleus/src/families.ts')).href);
const { DatabaseSync } = createRequire(import.meta.url)('node:sqlite');
const st = new DatabaseSync(path.join(STAGE, 'staging.sqlite'), { readOnly: true });
const specs = draftSpecs(st, new Set(rows.map((r) => r.id)), path.basename(STAGE));
st.close();
const kindOf = (name, type) => /no shutter/i.test(name) || /^NS$/i.test(type) ? null : /blind corner panel/i.test(name) || /^PL$/i.test(type) ? 'panel'
  : /filler 2|^filler$/i.test(name.replace(/^(Gola |G Profile |Semi Modular )+/i, '')) ? 'return' : /filler/i.test(name) || /FL$/i.test(type) ? 'filler'
  : /pullout/i.test(name) ? 'pullout' : /drawer|facia|^DFB$/i.test(name) || /DF$/i.test(type) ? 'drawer' : 'door';
const fronts = (id) => (specs.get(id)?.fronts ?? []).map((f) => ({ name: f.name, type: f.type, kind: kindOf(f.name, f.type), w: f.w, h: f.h, x: f.x, z: f.z })).filter((f) => f.kind);
const plain = (r) => !/Regular|-DC$|DW-|-QP$|-SE$/i.test(r.code);
const grip = (r) => units.get(r.id)?.grip, look = (r) => units.get(r.id)?.look;
const bestOf = (test) => rows.filter(test).sort((a, b) => (plain(b) - plain(a)) || (b.pieces_last_year - a.pieces_last_year))[0];
const as = (r) => r && { code: r.code, fronts: fronts(r.id) };
const FIX3 = (fs_) => fs_.map((f, i) => (i === 0 ? { ...f, h: '(H/4)-32', z: 'H-24-((H/4)-32)' } : i === 1 ? { ...f, h: '(H/4)-32', z: '(H/2)+14' } : f));
const OPEN = ['Handle', 'G-profile', 'Gola'];
const sinkBox = (r) => r.box === K4_BOXES.sink || r.box === K4_BOXES.sinkGola, hobBox = (r) => !sinkBox(r);
const openings = (key, box, f = (o) => o) => Object.fromEntries(OPEN.map((g) => [g, f(as(bestOf((r) => box(r) && look(r) === key && grip(r) === g)), g)]).filter(([, o]) => o));
const sink = [
  { key: 'S', label: 'Sink unit, 1 shutter', openings: openings('S', sinkBox) },
  { key: '(S|S)', label: 'Sink unit, 2 shutters', openings: openings('(S|S)', sinkBox) },
  { key: 'B:S', label: 'Sink unit, blind corner', openings: Object.fromEntries(OPEN.map((g) => [g, { hands: { L: as(bestOf((r) => sinkBox(r) && look(r) === 'B:S' && grip(r) === g && /Left/i.test(r.code))), R: as(bestOf((r) => sinkBox(r) && look(r) === 'B:S' && grip(r) === g && /Right/i.test(r.code))) } }]).filter(([, o]) => o.hands.L && o.hands.R)) },
];
const hob = [
  { key: '[D/D/D]g', label: 'Hob unit, 3 drawers', openings: openings('[D/D/D]g', hobBox, (o, g) => o && (g === 'Gola' ? { ...o, fronts: FIX3(o.fronts), changed: "a C channel under the top drawer (Nucleus: 2 mm), the top two fronts (H/4)-32 for Nucleus's (H/4)-20 (PD, 10 Dec 2026, loop K3)" } : o)) },
];
fs.writeFileSync(path.join(V3, 'data/k4-layouts.json'), JSON.stringify({
  made: new Date().toISOString().slice(0, 10), boxes: K4_BOXES,
  source: "Nucleus's front formulas, read with SKU Creator V2's reader from the Nucleus dump of 6 Nov 2026 (the most sold plain HomeLane module of each layout, opening and hand)",
  sink, hob,
}, null, 1));
for (const L of [...sink, ...hob]) console.log(L.key, Object.entries(L.openings).map(([g, o]) => `${g} ${o.code ?? `${o.hands.L.code}/${o.hands.R.code}`} [${(o.fronts ?? o.hands.L.fronts).map((f) => `${f.kind} ${f.w}x${f.h}@${f.x},${f.z}`).join('; ')}]`).join(' | '));
