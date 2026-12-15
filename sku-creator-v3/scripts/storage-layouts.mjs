// SKU Creator V3, loop W4: the storage unit's front layouts (Atom: "Storage box: flat top rails, back" and "Storage box: full
// top, back", the base storage units of the living room, foyer and bedroom: TV units, chests of drawers, sideboards), with
// Nucleus's own front formulas, read only from the Nucleus dump SKU Creator V2 staged, with V2's own reader, and each
// layout's widths, heights and depths from what homes bought (Atom's modules-wardrobes.json, where Atom files the Storage
// group). Nucleus builds these on a 100 mm base (F): the sides run to the floor, the bottom 100 up (Atom's back panel is
// H - 100 - 2 x 18 + 10 on every one read), so V3 stands the box on W2's plinth and reads the fronts from the box (F and S
// as 0, said in `changed`); its H is then the carcass, the overall less the plinth. Codes, formulas and sizes; no price.
// Writes data/storage-layouts.json. Runs on V2's tsx (or a node that strips types):
//   cd "../SKU Creator V2" && node_modules/.bin/tsx "../SKU Creator V3/scripts/storage-layouts.mjs"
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
const PLINTH = 100; // Nucleus's F under a storage unit (read from its back panel, above)
const DEPTHS = [330, 380, 430, 560]; // the depths homes bought these at, read to the nearest (the rulebook's)
// the carcass heights on the 32 mm grid (H - 16 a multiple of 32), 208 to 1,104 (308 to 1,204 overall)
const GRID = []; for (let h = 208; h <= 1104; h += 32) GRID.push(h);

// each layout: its top (rails or full, as Atom reads the module's box), the code each opening is read from, and every
// module whose sizes count towards it (both brands, every depth)
const SPEC = [
  { key: 'S', label: '1 shutter', top: 'rails', codes: { Handle: 'B1S-S', Push: 'B1SPO-S', 'G-profile': 'GP-B1S-S-DC' }, sizes: ['B1S-S', 'B1S-S-DC', 'B1SPO-S', 'GP-B1S-S-DC', 'DW-B1S-S'] },
  { key: '(S|S)', label: '2 shutters', top: 'rails', codes: { Handle: 'B2S-S', Push: 'B2SPO-S', 'G-profile': 'GP-B2S-S-DC' }, sizes: ['B2S-S', 'B2S-S-DC', 'B2SPO-S', 'GP-B2S-S-DC', 'DW-B2S-S'] },
  { key: 'A', label: '1 glass shutter, aluminium frame', top: 'rails', codes: { Handle: 'B1AGS-S' }, sizes: ['B1AGS-S'] },
  { key: '(A|A)', label: '2 glass shutters, aluminium frame', top: 'rails', codes: { Handle: 'B2AGS-S' }, sizes: ['B2AGS-S'] },
  { key: 'D', label: '1 drawer', top: 'rails', codes: { Handle: 'B1DR-430D-S', Push: 'B1DRPO-430D-S-V1', 'G-profile': 'GP-B1DR-430D-S-DC' }, sizes: ['B1DR-430D-S', 'B1DR-560D-S', 'B1DR-430D-S-DC', 'B1DR-430D-S-v1-DC', 'B1DRPO-430D-S-V1', 'B1DRPO-560D-S', 'GP-B1DR-430D-S-DC'] },
  { key: '[D/D]e', label: '2 drawers, equal', top: 'rails', codes: { Handle: 'B2DR-430D-S', Push: 'B2DRPO-430D-S' }, sizes: ['B2DR-430D-S', 'B2DR-560D-S', 'B2DR-430D-S-DC', 'B2DR-S-DC', 'B2DRPO-430D-S', 'B2DRPO-560D-S'] },
  { key: '[D/D/D]e', label: '3 drawers, equal (chest of drawers)', top: 'rails', codes: { Handle: 'B3DR-S' }, sizes: ['B3DR-S', 'B3DR-560D-S', 'B3DR-S-430D-DC', 'B3DR-S-560D-DC'] },
  { key: '[D/D/D/D]e', label: '4 drawers, equal (chest of drawers)', top: 'rails', codes: { Handle: 'B4DR-S' }, sizes: ['B4DR-S'] },
  { key: '[D/D/D/D/D]e', label: '5 drawers, equal (chest of drawers)', top: 'rails', codes: { Handle: 'B5DR-560D-S' }, sizes: ['B5DR-560D-S'] },
  { key: '[D/S]', label: '1 drawer over 1 shutter', top: 'rails', codes: { Handle: 'B1S1DR-430D-S', Push: 'B1S1DR-PO-430D-S', 'G-profile': 'GP-B1S1DR-S-DC' }, sizes: ['B1S1DR-430D-S', 'B1S1DR-560D-S', 'B1S1DR-S-DC', 'B1S1DR-PO-430D-S', 'B1S1DR-PO-560D-S', 'GP-B1S1DR-S-DC'] },
  { key: '[D/(S|S)]', label: '1 drawer over 2 shutters', top: 'rails', codes: { Handle: 'B2S1DR-430D-S', Push: 'B2S1DR-PO-430D-S' }, sizes: ['B2S1DR-430D-S', 'B2S1DR-560D-S', 'B2S1DR-S-DC', 'B2S1DR-S-v1-DC', 'B2S1DR-PO-430D-S', 'B2S1DR-PO-430D-S-v1'] },
  { key: 'O', label: 'Open, 0 to 3 shelves', top: 'full', codes: { None: 'BO-S' }, sizes: ['BO-S', 'BO-S-DC', 'BO1HS-S', 'BO2HS-S', 'BO2HS-S-DC'] },
  { key: '[D]O', label: 'Open over 1 drawer', top: 'full', codes: { Handle: 'B1DR1O-430D-S-v1', Push: 'B1DR1OPO-430D-S - v2' }, sizes: ['B1DR1O-430D-S-v1', 'B1DR1O-430D-S-v2', 'B1DR1O-430D-S', 'B1DR1OPO-430D-S - v2', 'B1DR1OPO-430D-S - v1', 'B1DR1OPO-430D-S', 'B1DRPO1O-560D-S - v2'] },
  { key: '[D/D]O', label: 'Open over 2 drawers', top: 'full', codes: { Handle: 'B2DR1O-430D-S - v1' }, sizes: ['B2DR1O-430D-S - v1'] },
];
const { draftSpecs } = await import(pathToFileURL(path.join(V2, 'packages/nucleus/src/families.ts')).href);
const { DatabaseSync } = createRequire(import.meta.url)('node:sqlite');
const st = new DatabaseSync(path.join(STAGE, 'staging.sqlite'), { readOnly: true });
const all = [...new Set(SPEC.flatMap((l) => Object.values(l.codes)))].filter((c) => idOf.has(c));
const specs = draftSpecs(st, new Set(all.map((c) => idOf.get(c))), path.basename(STAGE));
st.close();
const changed = [];
const fromBox = (code, name, k, v) => { const now = String(v).replace(/\(F\+S\)/g, '0').replace(/\bF\b/g, '0').replace(/\bS\b/g, '0'); if (now !== String(v)) changed.push({ code, front: name, [k]: v, now }); return now; };
const kindOf = (name, type) => (/no shutter/i.test(name) || /^NS$/.test(type) ? null : /drawer|^P?O?DF$|DF$/i.test(`${name}`) || /DF$/.test(type) ? 'drawer' : 'door');
// Nucleus's own slips, set right and said: the push-to-open 2-drawer unit puts its top drawer at a third of the height
// (F+S+((H-(F+S))/3)+1) over a bottom drawer half the height, so the two overlap; read at the half, as its Handle unit's
const SLIPS = { 'B2DRPO-430D-S': { '1st Drawer Facia': { z: '0+0+((H-0)/2)+1', why: "Nucleus's z (F+((H-(F))/3)+1) puts it at a third of the height, over the 2nd drawer (half the height): read at the half, as B2DR-430D-S" } } };
const slip = (code, f) => { const s = SLIPS[code]?.[f.name]; if (!s) return f; changed.push({ code, front: f.name, z: f.z, now: s.z, why: s.why }); return { ...f, z: s.z }; };
const fronts = (code) => (specs.get(idOf.get(code))?.fronts ?? []).map((f) => slip(code, { name: f.name, type: f.type, kind: kindOf(f.name, f.type), w: f.w, h: fromBox(code, f.name, 'h', f.h), x: f.x, z: fromBox(code, f.name, 'z', f.z), ...(/^(AS|LAS)$/.test(f.type) ? { glass: true } : {}) })).filter((f) => f.kind);
const near = (list, v) => list.reduce((p, q) => (Math.abs(q - v) < Math.abs(p - v) ? q : p));
function sizes(L) {
  const first = mods.get(L.codes.Handle ?? Object.values(L.codes)[0]); if (!first) return null;
  const W = new Map(), H = new Map(), D = new Map(), Hsold = new Map(); let n = 0;
  // the width range: the widest Nucleus makes any of the layout's modules at (both brands)
  const ms = L.sizes.map((c) => mods.get(c)).filter(Boolean), min = Math.min(...ms.map((m) => m.size.w[0])), max = Math.max(...ms.map((m) => m.size.w[1]));
  for (const c of L.sizes) for (const [s, k] of mods.get(c)?.use?.sizes ?? []) {
    const [w, d, h] = s.split('x').map(Number); n += k;
    W.set(w, (W.get(w) ?? 0) + k); Hsold.set(h, (Hsold.get(h) ?? 0) + k);
    const g = near(GRID, h - PLINTH); H.set(g, (H.get(g) ?? 0) + k);
    const dd = near(DEPTHS, d); D.set(dd, (D.get(dd) ?? 0) + k);
  }
  const top = (mp, k) => [...mp].sort((a, b) => b[1] - a[1]).slice(0, k).map(([v]) => v).sort((a, b) => a - b);
  // heights and depths that carry at least a tenth of the layout's pieces
  const most = (mp) => [...mp].filter(([, k]) => k >= n / 10).map(([v]) => v).sort((a, b) => a - b);
  return { min, max, usual: top(W, 3), heights: most(H), sold: top(Hsold, 4), depths: most(D), pieces: n };
}
const out = SPEC.map((L) => {
  const openings = {};
  for (const [g, c] of Object.entries(L.codes)) if (idOf.has(c)) openings[g] = { code: c, fronts: fronts(c) };
  return { key: L.key, label: L.label, top: L.top, widths: sizes(L), openings };
}).filter((L) => Object.keys(L.openings).length);
fs.writeFileSync(path.join(V3, 'data/storage-layouts.json'), JSON.stringify({ made: new Date().toISOString().slice(0, 10), source: "Nucleus's front formulas (the Nucleus dump of 6 Nov 2026, SKU Creator V2's reader); widths, heights (on the 32 mm grid, less Nucleus's 100 mm base) and depths as sold (Atom)", plinth: PLINTH, depths: DEPTHS, loops: { W4: out }, changed }, null, 1));
for (const L of out) console.log(`${L.key.padEnd(14)} ${L.top.padEnd(5)} w ${L.widths?.min}-${L.widths?.max} usual ${L.widths?.usual} | H ${L.widths?.heights} (sold ${L.widths?.sold}) | D ${L.widths?.depths} | pcs ${L.widths?.pieces}\n    ${Object.entries(L.openings).map(([g, o]) => `${g} ${o.code}: ${o.fronts.map((f) => `${f.kind} ${f.h}@${f.z}`).join(', ')}`).join('\n    ')}`);
console.log('changed', changed.length);
