// SKU Creator V3, loop K3: the Gola front layouts, on the two boxes K1 and K2 build, each with Nucleus's own Gola front
// formulas. Read only: K1's box's from the Base Unit Lab's catalogue (as scripts/k1-layouts.mjs reads them), K2's box's
// from the Nucleus dump SKU Creator V2 staged, with V2's own reader (as scripts/k2-layouts.mjs reads them), for the modules
// mapped to the two Gola boxes (.data/module-map.json). Writes data/k3-layouts.json. Codes and formulas only; no price.
// One change from Nucleus, PD's (10 Dec 2026): Nucleus's graduated 3-drawer stack sets the middle drawer 2 mm under the
// top one, so it has no channel to be gripped by; K3 puts a C channel there too, the top two fronts each 12 mm shorter
// ((H/4)-32 for (H/4)-20), so every drawer has its grip.
// Runs on V2's tsx (its reader is TypeScript):
//   cd "../SKU Creator V2" && node_modules/.bin/tsx "../SKU Creator V3/scripts/k3-layouts.mjs"
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { createRequire } from 'node:module';

const V3 = path.resolve(import.meta.dirname, '..');
const V2 = process.env.V3_V2 ?? path.resolve(V3, '../SKU Creator V2');
const LAB = process.env.V3_LAB ?? path.resolve(V3, '../Base Unit Lab Alterego/.data/catalogue.json');
const STAGE = process.env.V3_STAGE ?? path.join(V2, '.data/nucleus/preprod-2026-11-06');
const ATOM = process.env.V3_ATOM ?? path.resolve(V3, '../Catalogue Consolidation Alterego/.data');
export const K3_BOXES = { rails: 'Base box: flat top rails, back, on legs, Gola channel', full: 'Base box: full top, back, on legs, Gola channel' };

const map = JSON.parse(fs.readFileSync(path.join(V3, '.data/module-map.json'), 'utf8')).rows.filter((r) => r.call === 'built');
const units = new Map(JSON.parse(fs.readFileSync(path.join(ATOM, 'base-units.json'), 'utf8')).units.map((u) => [u.id, u]));
const lab = JSON.parse(fs.readFileSync(LAB, 'utf8'));

// ---- K1's box with the channel: the Lab's Gola fronts for the layouts its Gola modules carry
const railRows = map.filter((r) => r.box === K3_BOXES.rails);
const railLooks = new Set(railRows.map((r) => units.get(r.id)?.look).filter(Boolean));
const FIX3 = (fs_) => fs_.map((f, i) => (i === 0 ? { ...f, h: '(H/4)-32', z: 'H-24-((H/4)-32)' } : i === 1 ? { ...f, h: '(H/4)-32', z: '(H/2)+14' } : f));
const rails = lab.layouts.filter((l) => railLooks.has(l.key) && l.openings.Gola).map((l) => {
  const g = l.openings.Gola, fronts = l.key === '[D/D/D]g' ? FIX3(g.fronts) : g.fronts;
  return { key: l.key, label: l.label, openings: { Gola: { code: g.code, w: g.w, fronts, ...(l.key === '[D/D/D]g' ? { changed: "a C channel under the top drawer (Nucleus: 2 mm), the top two fronts (H/4)-32 for Nucleus's (H/4)-20 (PD, 10 Dec 2026)" } : {}) } } };
});
const railMissing = [...railLooks].filter((k) => !rails.some((l) => l.key === k));

// ---- K2's box with the channel: Nucleus's own, read with V2's reader
const fullRows = map.filter((r) => r.box === K3_BOXES.full);
const { draftSpecs } = await import(pathToFileURL(path.join(V2, 'packages/nucleus/src/families.ts')).href);
const { DatabaseSync } = createRequire(import.meta.url)('node:sqlite');
const st = new DatabaseSync(path.join(STAGE, 'staging.sqlite'), { readOnly: true });
const specs = draftSpecs(st, new Set(fullRows.map((r) => r.id)), path.basename(STAGE));
st.close();
const kindOf = (name, type) => /no shutter/i.test(name) || /^NS$/i.test(type) ? null : /blind corner panel/i.test(name) || /^PL$/i.test(type) ? 'panel'
  : /filler 2|^filler$/i.test(name.replace(/^(Gola |G Profile |Semi Modular )+/i, '')) ? 'return' : /filler/i.test(name) || /FL$/i.test(type) ? 'filler'
  : /pullout/i.test(name) ? 'pullout' : /drawer|facia|^DFB$/i.test(name) || /DF$/i.test(type) ? 'drawer' : 'door';
const fronts = (id) => (specs.get(id)?.fronts ?? []).map((f) => ({ name: f.name, type: f.type, kind: kindOf(f.name, f.type), w: f.w, h: f.h, x: f.x, z: f.z })).filter((f) => f.kind);
const plain = (r) => !/Regular|-DC$|DW-|-SE$/i.test(r.code);
const bestOf = (test) => fullRows.filter(test).sort((a, b) => (plain(b) - plain(a)) || (b.pieces_last_year - a.pieces_last_year))[0];
const as = (r, E = false) => r && { code: r.code, fronts: fronts(r.id).map((f) => (E ? { ...f, w: String(f.w).replace(/450/g, 'E'), x: String(f.x).replace(/450/g, 'E') } : f)) };
const look = (r) => units.get(r.id);
const full = [
  { key: 'P', label: 'Bottle pull-out', openings: { Gola: ((o) => o && { ...o, fronts: o.fronts.map((f) => (f.kind === 'door' ? { ...f, kind: 'pullout' } : f)) })(as(bestOf((r) => look(r)?.look === 'S' && look(r)?.pullout))) } }, // its one front rides the pull-out rack (Nucleus names it a shutter)
  { key: 'B:S', label: 'Blind corner, 1 shutter', openings: { Gola: {
    hands: { L: as(bestOf((r) => look(r)?.look === 'B:S' && /Left/i.test(r.code) && !/450W-S/.test(r.code))), R: as(bestOf((r) => look(r)?.look === 'B:S' && /Right/i.test(r.code) && !/450W-S/.test(r.code))) },
    fitted: { L: as(bestOf((r) => /Left-450W-S$/i.test(r.code)), true), R: as(bestOf((r) => /Right-450W-S$/i.test(r.code)), true) },
  } } },
];
fs.writeFileSync(path.join(V3, 'data/k3-layouts.json'), JSON.stringify({
  made: new Date().toISOString().slice(0, 10), boxes: K3_BOXES,
  source: "Nucleus's Gola front formulas: K1's box's from the Base Unit Lab's catalogue, K2's box's read with SKU Creator V2's reader from the Nucleus dump of 6 Nov 2026 (the most sold HomeLane module of each layout and hand); the set-width blind corner door written as E",
  rails, full,
}, null, 1));
console.log(`rails: ${rails.map((l) => `${l.key} ${l.openings.Gola.code}`).join(', ')}${railMissing.length ? `; no Gola in the Lab: ${railMissing.join(', ')}` : ''}`);
console.log(`full: ${full.map((l) => `${l.key} ${l.openings.Gola.code ?? Object.values(l.openings.Gola.hands).map((h) => h?.code).join('/') + ' + ' + Object.values(l.openings.Gola.fitted).map((h) => h?.code).join('/')}`).join(', ')}`);
