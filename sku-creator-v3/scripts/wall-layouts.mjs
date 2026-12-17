// SKU Creator V3, loops K7 to K11: the kitchen wall units' front layouts, with Nucleus's own front formulas, read only from
// the Nucleus dump SKU Creator V2 staged, with V2's own reader (as the base loops' scripts read them), and each layout's
// width range and usual sizes from what homes bought (Atom's modules-kitchen.json). Codes, formulas and sizes; no price.
// Writes data/wall-layouts.json, one entry a loop. Runs on V2's tsx:
//   cd "../SKU Creator V2" && node_modules/.bin/tsx "../SKU Creator V3/scripts/wall-layouts.mjs"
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
  K7: [
    { key: 'S', label: '1 shutter', codes: { Handle: ['W1S'], 'G-profile': ['GP-W1S'] } },
    { key: '(S|S)', label: '2 shutters', codes: { Handle: ['W2S'], 'G-profile': ['GP-W2S'] } },
    { key: 'A', label: '1 glass shutter, aluminium frame', codes: { Handle: ['W1AGS'] } },
    { key: '(A|A)', label: '2 glass shutters, aluminium frame', codes: { Handle: ['W2AGS'] } },
    { key: 'O', label: 'Open, removable shelves', codes: { None: ['OW-1RS'] } },
    { key: 'OM', label: 'Open, for a microwave', codes: { None: ['OW-Microwave'] } },
  ],
  K8: [
    { key: 'S', label: '1 shutter', codes: { Gola: ['Gola-W1S'] } },
    { key: '(S|S)', label: '2 shutters', codes: { Gola: ['Gola-W2S'] } },
    { key: 'A', label: '1 glass shutter, aluminium frame', codes: { Gola: ['Gola-W1AGS'] } },
    { key: '(A|A)', label: '2 glass shutters, aluminium frame', codes: { Gola: ['Gola-W2AGS'] } },
  ],
  K9: [
    { key: 'S', label: 'Chimney unit, 1 shutter', codes: { Handle: ['WAQ1S'], 'G-profile': ['GP-WAQ1S'], Gola: ['Gola-WAQ1S'] } },
    { key: '(S|S)', label: 'Chimney unit, 2 shutters', codes: { Handle: ['WAQ2S'], 'G-profile': ['GP-WAQ2S'], Gola: ['Gola-WAQ2S'] } },
  ],
  K10: [
    { key: 'L', label: 'L corner, 2 shutters', codes: { Handle: ['WLC2S'], 'G-profile': ['GP-WLC2S'], Gola: ['Gola-WLC2S'] } },
    { key: 'B:S', label: 'Blind corner, 1 shutter', codes: { Handle: ['WBC-Left'], 'G-profile': ['GP-WBC-Left'] } },
  ],
  K11: [
    { key: 'T', label: 'Lift-up, 1 shutter', codes: { Handle: ['W1TL'], 'G-profile': ['GP-W1TL'] } },
    { key: 'TA', label: 'Lift-up, glass in an aluminium frame', codes: { Handle: ['W1TLAG'] } },
    { key: 'TT', label: 'Two lift-ups, glass in aluminium frames', codes: { Handle: ['WDLAG-v1'] } },
  ],
};
const { draftSpecs } = await import(pathToFileURL(path.join(V2, 'packages/nucleus/src/families.ts')).href);
const { DatabaseSync } = createRequire(import.meta.url)('node:sqlite');
const st = new DatabaseSync(path.join(STAGE, 'staging.sqlite'), { readOnly: true });
const all = [...new Set(Object.values(SPEC).flat().flatMap((l) => Object.values(l.codes).flat()))].filter((c) => idOf.has(c));
const specs = draftSpecs(st, new Set(all.map((c) => idOf.get(c))), path.basename(STAGE));
st.close();
const kindOf = (name, type) => /no shutter/i.test(name) || /^NS$/i.test(type) ? null : /blind (corner )?panel/i.test(name) ? 'panel' : /filler 1/i.test(name) ? 'return' : /filler/i.test(name) ? 'filler' : /lift ?up/i.test(name) ? 'lift' : 'door';
const fronts = (code) => (specs.get(idOf.get(code))?.fronts ?? []).map((f) => ({ name: f.name, type: f.type, kind: kindOf(f.name, f.type), w: f.w, h: f.h, x: f.x, z: f.z, ...(/^(AS|LAS|DLAS.)$/.test(f.type) ? { glass: true } : {}) })).filter((f) => f.kind);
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
fs.writeFileSync(path.join(V3, 'data/wall-layouts.json'), JSON.stringify({ made: new Date().toISOString().slice(0, 10), source: "Nucleus's front formulas (the Nucleus dump of 6 Nov 2026, SKU Creator V2's reader); widths and heights as sold (Atom)", loops: out }, null, 1));
for (const [loop, Ls] of Object.entries(out)) console.log(loop, Ls.map((L) => `${L.key} ${L.widths?.min}-${L.widths?.max} h${L.widths?.heights} [${Object.entries(L.openings).map(([g, o]) => `${g}:${o.code}:${o.fronts.length}`).join(' ')}]`).join('  '));
