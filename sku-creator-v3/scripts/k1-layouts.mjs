// SKU Creator V3, loop K1: the front layouts that go on the standard kitchen base box, each with Nucleus's own front
// formulas for the two ways of opening K1 builds (handle and G-profile; Gola is loop K3). Taken read-only from the Base
// Unit Lab's catalogue (Base Unit Lab Alterego/.data/catalogue.json, which read them from Nucleus with SKU Creator V2's
// reader), kept to the layouts the in-scope modules mapped to K1 carry (.data/module-map.json). Writes data/k1-layouts.json.
//   node scripts/k1-layouts.mjs
import fs from 'node:fs';
import path from 'node:path';

const ROOT = path.resolve(import.meta.dirname, '..');
const LAB = process.env.V3_LAB ?? path.resolve(ROOT, '../Base Unit Lab Alterego/.data/catalogue.json');
const ATOM = process.env.V3_ATOM ?? path.resolve(ROOT, '../Catalogue Consolidation Alterego/.data');
export const K1_BOX = 'Base box: flat top rails, back, on legs';
export const K1_OPENINGS = ['Handle', 'G-profile'];

const lab = JSON.parse(fs.readFileSync(LAB, 'utf8'));
const map = JSON.parse(fs.readFileSync(path.join(ROOT, '.data/module-map.json'), 'utf8')).rows;
const units = new Map(JSON.parse(fs.readFileSync(path.join(ATOM, 'base-units.json'), 'utf8')).units.map((u) => [u.id, u]));
const k1 = map.filter((r) => r.call === 'built' && r.box === K1_BOX);
const looks = new Set(k1.map((r) => units.get(r.id)?.look).filter(Boolean));

const layouts = lab.layouts.filter((l) => looks.has(l.key)).map((l) => ({
  key: l.key, label: l.label,
  openings: Object.fromEntries(K1_OPENINGS.filter((o) => l.openings[o]).map((o) => [o, { code: l.openings[o].code, w: l.openings[o].w, fronts: l.openings[o].fronts }])),
}));
const missing = [...looks].filter((k) => !layouts.some((l) => l.key === k));
fs.writeFileSync(path.join(ROOT, 'data/k1-layouts.json'), JSON.stringify({
  made: new Date().toISOString().slice(0, 10), box: K1_BOX,
  source: "Nucleus's front formulas, from the Base Unit Lab's catalogue (read with SKU Creator V2's reader from the Nucleus dump of 6 Nov 2026)",
  layouts,
}, null, 1));
console.log(`${layouts.length} layouts for K1 (${layouts.map((l) => l.key).join(', ')})${missing.length ? `; not in the Lab's catalogue: ${missing.join(', ')}` : ''}`);
