// SKU Creator V3, loop WF: the front types homes chose on each wardrobe, loft and storage module last year, read-only from
// Atom Simple's facades (Atom Simple Alterego/.data/utilisation.json: every live Nucleus module on each structure, its
// front set, and the finish families homes chose on that front set, by pieces, on their R2P quotes) into
// data/front-chosen.json, which loop WF's coverage reads. Names and counts only.
//   node scripts/front-chosen.mjs
import fs from 'node:fs';
import path from 'node:path';

const ROOT = path.resolve(import.meta.dirname, '..');
const SRC = path.resolve(ROOT, '../Atom Simple Alterego/.data/utilisation.json');
const U = JSON.parse(fs.readFileSync(SRC, 'utf8')), F = U.facades;
const byModule = {};
for (const s of F.structures.filter((x) => /^(Loft box|Wardrobes box)/.test(x.label))) for (const f of s.fronts) {
  const chosen = Object.fromEntries(Object.entries(f.chosen).map(([k, v]) => [k, v.pieces]));
  for (const id of f.modules) byModule[id] = { structure: s.label, front: f.label, kind: f.kind, opening: f.opening, allowed: Object.keys(f.finishes), glass: f.glass != null ? Object.keys(F.glassSets[f.glass]) : [], chosen };
}
const out = { made: new Date().toISOString(), source: `Atom Simple's facades (${path.relative(ROOT, SRC)}, made ${U.made}): ${F.rule}`, modules: Object.keys(byModule).length, byModule };
fs.writeFileSync(path.join(ROOT, 'data/front-chosen.json'), JSON.stringify(out));
console.log(`${out.modules} modules' front sets with the finishes homes chose -> data/front-chosen.json`);
