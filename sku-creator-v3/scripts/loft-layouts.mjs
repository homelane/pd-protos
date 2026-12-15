// SKU Creator V3, loop W1: the loft's front layouts, with Nucleus's own front formulas, read only from the Nucleus dump
// SKU Creator V2 staged, with V2's own reader, and each layout's width range and usual sizes from what homes bought (Atom's
// modules-wardrobes.json). The loft box's codes (LBL) first; a frame loft's (LF&S) where no box has the front, its 100 mm
// top taken off (V3's top filler is an option of its own, src/loftcfg.mjs). Codes, formulas and sizes; no price.
// Writes data/loft-layouts.json. Runs on V2's tsx:
//   cd "../SKU Creator V2" && node_modules/.bin/tsx "../SKU Creator V3/scripts/loft-layouts.mjs"
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { createRequire } from 'node:module';

const V3 = path.resolve(import.meta.dirname, '..');
const V2 = process.env.V3_V2 ?? path.resolve(V3, '../SKU Creator V2');
const STAGE = process.env.V3_STAGE ?? path.join(V2, '.data/nucleus/preprod-2026-11-06');
const ATOM = process.env.V3_ATOM ?? path.resolve(V3, '../Catalogue Consolidation Alterego/.data');
const rows = JSON.parse(fs.readFileSync(path.join(V3, '.data/module-map.json'), 'utf8')).rows;
const mods = new Map(JSON.parse(fs.readFileSync(path.join(ATOM, 'modules-wardrobes.json'), 'utf8')).modules.map((m) => [m.code, m]));
const idOf = new Map(rows.map((r) => [r.code, r.id]));
const SPEC = [
  { key: 'S', label: '1 shutter', codes: { Handle: ['LBL-1S'], 'G-profile': ['GP-LBL-1S'], Push: ['LBLPO-1S'] }, sizes: 'LF&S-1S' },
  { key: '(S|S)', label: '2 shutters', codes: { Handle: ['LBL-2S'], 'G-profile': ['GP-LBL-2S'], Push: ['LBLPO-2S'] }, sizes: 'LBL-2S' },
  { key: 'A', label: '1 glass shutter, aluminium frame', codes: { Handle: ['LBL-1AGS'] }, sizes: 'LF&S-1AGS' },
  { key: '(A|A)', label: '2 glass shutters, aluminium frame', codes: { Handle: ['LF&S-2AGS'] }, sizes: 'LF&S-2AGS' },
];
const { draftSpecs } = await import(pathToFileURL(path.join(V2, 'packages/nucleus/src/families.ts')).href);
const { DatabaseSync } = createRequire(import.meta.url)('node:sqlite');
const st = new DatabaseSync(path.join(STAGE, 'staging.sqlite'), { readOnly: true });
const all = [...new Set(SPEC.flatMap((l) => Object.values(l.codes).flat()))].filter((c) => idOf.has(c));
const specs = draftSpecs(st, new Set(all.map((c) => idOf.get(c))), path.basename(STAGE));
st.close();
const changed = [];
const fronts = (code) => (specs.get(idOf.get(code))?.fronts ?? []).map((f) => {
  let h = f.h;
  if (/H-100-/.test(h)) { h = h.replace('H-100-', 'H-'); changed.push({ code, front: f.name, was: f.h, now: h, why: "a frame loft's 100 mm top taken off: V3's top filler is an option of its own" }); }
  return { name: f.name, type: f.type, kind: 'door', w: f.w, h, x: f.x, z: f.z, ...(f.type === 'AS' ? { glass: true } : {}) };
});
const sizes = (code) => {
  const m = mods.get(code); if (!m) return null; const W = new Map();
  for (const [s, n] of m.use?.sizes ?? []) { const [w] = s.split('x').map(Number); W.set(w, (W.get(w) ?? 0) + n); }
  return { min: m.size.w[0], max: m.size.w[1], usual: [...W].sort((a, b) => b[1] - a[1]).slice(0, 3).map(([v]) => v).sort((a, b) => a - b) };
};
const out = SPEC.map((L) => {
  const openings = {};
  for (const [g, codes] of Object.entries(L.codes)) { const c = codes.find((x) => idOf.has(x)); if (c) openings[g] = { code: c, fronts: fronts(c) }; }
  return { key: L.key, label: L.label, widths: sizes(L.sizes), openings };
});
fs.writeFileSync(path.join(V3, 'data/loft-layouts.json'), JSON.stringify({ made: new Date().toISOString().slice(0, 10), source: "Nucleus's front formulas (the Nucleus dump of 6 Nov 2026, SKU Creator V2's reader); widths as sold (Atom)", loops: { W1: out }, changed }, null, 1));
console.log(out.map((L) => `${L.key} ${L.widths?.min}-${L.widths?.max} [${Object.entries(L.openings).map(([g, o]) => `${g}:${o.code}:${o.fronts.map((f) => f.h).join('/')}`).join(' ')}]`).join('\n'), '\nchanged', changed.length);
