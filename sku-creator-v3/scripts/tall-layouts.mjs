// SKU Creator V3, loop K12: the kitchen tall units' front layouts, with Nucleus's own front formulas, read only from
// the Nucleus dump SKU Creator V2 staged, with V2's own reader (as the base loops' scripts read them), and each layout's
// width range and usual sizes from what homes bought (Atom's modules-kitchen.json). Codes, formulas and sizes; no price.
// Writes data/tall-layouts.json. Two of Nucleus's ways are set on V3's one tall box (on legs, its height the box's): the T1S family draws
// its shutter over a skirting (H - 112 from 110 up), read here as the box's (H - 2 from 1 up), as its other tall families; and a
// housing's filler is 40 + 60 with 60 tucked behind the top shutter, read as the 40 that shows. Each is said in `changed`. Runs on V2's tsx:
//   cd "../SKU Creator V2" && node_modules/.bin/tsx "../SKU Creator V3/scripts/tall-layouts.mjs"
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { createRequire } from 'node:module';

const V3 = path.resolve(import.meta.dirname, '..');
const V2 = process.env.V3_V2 ?? path.resolve(V3, '../SKU Creator V2');
const STAGE = process.env.V3_STAGE ?? path.join(V2, '.data/nucleus/preprod-2026-11-06');
const ATOM = process.env.V3_ATOM ?? path.resolve(V3, '../Catalogue Consolidation Alterego/.data');
const rows = JSON.parse(fs.readFileSync(path.join(V3, '.data/module-map.json'), 'utf8')).rows;
const mods = new Map(JSON.parse(fs.readFileSync(path.join(ATOM, 'modules-kitchen.json'), 'utf8')).modules.map((m) => [m.code, m]));
const idOf = new Map(rows.map((r) => [r.code, r.id]));

// each loop's layouts: the codes Nucleus makes each opening with (the first one found is read)
const SPEC = {
  K12: [
    { key: 'S', label: '1 shutter (pantry)', codes: { Handle: ['T1S'], 'G-profile': ['GP-T1S-Left'] } },
    { key: '(S|S)', label: '2 shutters (pantry)', codes: { Handle: ['T2S'], 'G-profile': ['GP-T2S'] } },
    { key: 'A', label: '1 glass shutter, aluminium frame', codes: { Handle: ['T1AGS'] } },
    { key: '(A|A)', label: '2 glass shutters, aluminium frame', codes: { Handle: ['T2AGS'] } },
    { key: 'OV', label: 'Oven housing: shutter, oven, shutter', codes: { Handle: ['T1BS1TSO'], 'G-profile': ['GP-T1BS1TSO'] } },
    { key: 'OVM', label: 'Oven and microwave housing: drawer, oven, microwave, shutter', codes: { Handle: ['T1DR1SBOBM'], 'G-profile': ['GP-T1DR1SBOBM'] } },
  ],
};
const { draftSpecs } = await import(pathToFileURL(path.join(V2, 'packages/nucleus/src/families.ts')).href);
const { DatabaseSync } = createRequire(import.meta.url)('node:sqlite');
const st = new DatabaseSync(path.join(STAGE, 'staging.sqlite'), { readOnly: true });
const all = [...new Set(Object.values(SPEC).flat().flatMap((l) => Object.values(l.codes).flat()))].filter((c) => idOf.has(c));
const specs = draftSpecs(st, new Set(all.map((c) => idOf.get(c))), path.basename(STAGE));
st.close();
const kindOf = (name, type) => /no shutter/i.test(name) || /^NS$/i.test(type) ? null : /blind (corner )?panel/i.test(name) ? 'panel' : /filler 1/i.test(name) ? 'return' : /filler/i.test(name) ? 'filler' : /lift ?up/i.test(name) ? 'lift' : 'door';
const OVERSKIRT = { 'H-(100+8+2+2)': 'H-2', '100+8+2': '1' }, changed = [];
const fix = (code, f) => {
  const o = { ...f };
  if (OVERSKIRT[o.h] && OVERSKIRT[o.z]) { o.h = OVERSKIRT[o.h]; o.z = OVERSKIRT[o.z]; changed.push(`${code}: ${f.name} read on the box (H - 2 from 1 up), not over a skirting (${f.h} from ${f.z} up)`); }
  if (o.kind === 'filler' && o.h === '40+60') { o.h = '40'; changed.push(`${code}: the filler 40 high as it shows (Nucleus 40 + 60, the 60 behind the top shutter)`); }
  if (code === 'GP-T1DR1SBOBM' && o.kind === 'filler') { o.z = '350+600+T+470'; changed.push(`${code}: the filler at the microwave's top, as the Handle unit's (Nucleus 60 lower)`); }
  if (/^H-\(H-.*\)$/.test(o.z)) o.z = o.z.slice(5, -1).replace(/-/g, '+'); // H-(H-a-b) is a+b, read plainly
  if (/drawer fas?cia/i.test(o.name)) o.kind = 'drawer';
  return o;
};
const fronts = (code) => (specs.get(idOf.get(code))?.fronts ?? []).map((f) => fix(code, { name: f.name, type: f.type, kind: kindOf(f.name, f.type), w: f.w, h: f.h, x: f.x, z: f.z, ...(/^(AS|LAS|DLAS.)$/.test(f.type) ? { glass: true } : {}) })).filter((f) => f.kind);
const sizes = (code) => {
  const m = mods.get(code); if (!m) return null; const W = new Map(), H = new Map();
  for (const [s, n] of m.use?.sizes ?? []) { const [w, , h] = s.split('x').map(Number); W.set(w, (W.get(w) ?? 0) + n); H.set(h, (H.get(h) ?? 0) + n); }
  const top = (mp) => [...mp].sort((a, b) => b[1] - a[1]).slice(0, 3).map(([v]) => v).sort((a, b) => a - b);
  return { min: m.size.w[0], max: m.size.w[1], usual: top(W), heights: top(H), hRange: m.size.h };
};
const out = {};
for (const [loop, Ls] of Object.entries(SPEC)) out[loop] = Ls.map((L) => {
  const openings = {};
  for (const [g, codes] of Object.entries(L.codes)) { const c = codes.find((x) => idOf.has(x)); if (c) openings[g] = { code: c, fronts: fronts(c) }; }
  const first = Object.values(openings)[0]?.code;
  return { key: L.key, label: L.label, widths: sizes(first), openings };
}).filter((L) => Object.keys(L.openings).length);
fs.writeFileSync(path.join(V3, 'data/tall-layouts.json'), JSON.stringify({ changed: [...new Set(changed)], made: new Date().toISOString().slice(0, 10), source: "Nucleus's front formulas (the Nucleus dump of 6 Nov 2026, SKU Creator V2's reader); widths and heights as sold (Atom)", loops: out }, null, 1));
for (const [loop, Ls] of Object.entries(out)) console.log(loop, Ls.map((L) => `${L.key} ${L.widths?.min}-${L.widths?.max} h${L.widths?.heights} [${Object.entries(L.openings).map(([g, o]) => `${g}:${o.code}:${o.fronts.length}`).join(' ')}]`).join('  '));
