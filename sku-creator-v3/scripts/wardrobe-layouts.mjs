// SKU Creator V3, loop W2: the hinged wardrobe's front layouts, with Nucleus's own front formulas, read only from the
// Nucleus dump SKU Creator V2 staged, with V2's own reader, and each layout's width range and usual sizes from what homes
// bought (Atom's modules-wardrobes.json). Nucleus measures a wardrobe's fronts from the floor (F, its 100 mm base, and S,
// a gap, 0); V3's box stands on its plinth, so they are read from the box (F and S as 0, said in `changed`). Codes,
// formulas and sizes; no price. Writes data/wardrobe-layouts.json. Runs on V2's tsx:
//   cd "../SKU Creator V2" && node_modules/.bin/tsx "../SKU Creator V3/scripts/wardrobe-layouts.mjs"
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
const D = (n) => Array(n).fill('D').join('/');
const SPEC = [
  { key: 'S', label: '1 shutter', code: 'HW-1S-S', sizes: 'HW-1S-S' },
  { key: '(S|S)', label: '2 shutters', code: 'HW-2S-S' },
  { key: 'SS', label: 'Side shutter (shallow, screwed to the wardrobe beside it)', code: 'HWSS-1S-S' },
  ...[1, 2, 3, 4].flatMap((n) => [
    { key: `[${D(n)}]S`, label: `${n} external drawer${n > 1 ? 's' : ''}, 1 shutter`, code: `HW${n}ED-1S-S` },
    { key: `[${D(n)}](S|S)`, label: `${n} external drawer${n > 1 ? 's' : ''}, 2 shutters`, code: `HW${n}ED-2S-S` },
  ]),
  { key: 'O', label: 'Open, a fixed shelf and removable shelves', code: 'HW1FS4RS-NS-S' },
  { key: '[D/D/D]O', label: 'Open, 3 external drawers under', code: 'HW-OT3ED1FS3RS-S' },
];
const { draftSpecs } = await import(pathToFileURL(path.join(V2, 'packages/nucleus/src/families.ts')).href);
const { DatabaseSync } = createRequire(import.meta.url)('node:sqlite');
const st = new DatabaseSync(path.join(STAGE, 'staging.sqlite'), { readOnly: true });
const specs = draftSpecs(st, new Set(SPEC.map((l) => idOf.get(l.code)).filter(Boolean)), path.basename(STAGE));
st.close();
const changed = [];
const fromBox = (code, name, k, v) => { const now = String(v).replace(/\bF\b/g, '0').replace(/\bS\b/g, '0'); if (now !== String(v)) changed.push({ code, front: name, [k]: v, now }); return now; };
const fronts = (code) => (specs.get(idOf.get(code))?.fronts ?? []).filter((f) => f.type !== 'NS').map((f) => ({ name: f.name, type: f.type, kind: /drawer/i.test(f.name) ? 'drawer' : 'door', w: f.w, h: fromBox(code, f.name, 'h', f.h), x: f.x, z: fromBox(code, f.name, 'z', f.z) }));
const sizes = (code) => {
  const m = mods.get(code); if (!m) return null; const W = new Map();
  for (const [s, n] of m.use?.sizes ?? []) { const [w] = s.split('x').map(Number); W.set(w, (W.get(w) ?? 0) + n); }
  return { min: m.size.w[0], max: m.size.w[1], d: m.size.d, usual: [...W].sort((a, b) => b[1] - a[1]).slice(0, 3).map(([v]) => v).sort((a, b) => a - b) };
};
const out = SPEC.filter((L) => idOf.has(L.code)).map((L) => ({ key: L.key, label: L.label, widths: sizes(L.code), openings: { [L.key.endsWith('O') ? 'None' : 'Handle']: { code: L.code, fronts: fronts(L.code) } } }));
fs.writeFileSync(path.join(V3, 'data/wardrobe-layouts.json'), JSON.stringify({ made: new Date().toISOString().slice(0, 10), source: "Nucleus's front formulas (the Nucleus dump of 6 Nov 2026, SKU Creator V2's reader); widths as sold (Atom)", loops: { W2: out }, changed }, null, 1));
console.log(out.map((L) => `${L.key} ${L.widths?.min}-${L.widths?.max} d${L.widths?.d} ${Object.values(L.openings)[0].code}: ${Object.values(L.openings)[0].fronts.map((f) => `${f.kind} ${f.h}@${f.z}`).join(', ')}`).join('\n'), '\nchanged', changed.length);
