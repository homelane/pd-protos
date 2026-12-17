// SKU Creator V3, loop K2: the front layouts that go on the kitchen base box with a full top, each with Nucleus's own front
// formulas, read read-only from the Nucleus dump SKU Creator V2 staged (.data/nucleus/preprod-2026-11-06) with V2's own
// reader (packages/nucleus families.ts), for the modules mapped to K2's box (.data/module-map.json). For each layout and
// opening the most sold module's fronts are taken. Writes data/k2-layouts.json. Codes and formulas only; no price is read.
// Runs on V2's tsx (its reader is TypeScript):
//   cd "../SKU Creator V2" && node_modules/.bin/tsx "../SKU Creator V3/scripts/k2-layouts.mjs"
// The layouts:
//   P      bottle pull-out: one front on a pull-out rack (Atom: look S, pull-out)
//   B:S    blind corner, one shutter: the door, two fillers and the blind part, left or right (Atom: look B:S); and the
//          same with a door of a set width and a blind corner panel (Nucleus's BBC1S-*-450W-S), the shape a corner fitting
//          takes (PD, 10 Dec 2026: "keep the fitting with a longer blind panel"), the door's width as E
//   O      open, no front: shelves or wicker baskets (Atom: look O)
//   [O/D]  open over a bottom drawer, a wicker basket above (Atom: look [O/D])
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { createRequire } from 'node:module';

const V3 = path.resolve(import.meta.dirname, '..');
const V2 = process.env.V3_V2 ?? path.resolve(V3, '../SKU Creator V2');
const STAGE = process.env.V3_STAGE ?? path.join(V2, '.data/nucleus/preprod-2026-11-06');
const ATOM = process.env.V3_ATOM ?? path.resolve(V3, '../Catalogue Consolidation Alterego/.data');
export const K2_BOX = 'Base box: full top, back, on legs';

const rows = JSON.parse(fs.readFileSync(path.join(V3, '.data/module-map.json'), 'utf8')).rows.filter((r) => r.call === 'built' && r.box === K2_BOX);
const units = new Map(JSON.parse(fs.readFileSync(path.join(ATOM, 'base-units.json'), 'utf8')).units.map((u) => [u.id, u]));
const { draftSpecs } = await import(pathToFileURL(path.join(V2, 'packages/nucleus/src/families.ts')).href);
const { DatabaseSync } = createRequire(import.meta.url)('node:sqlite');
const st = new DatabaseSync(path.join(STAGE, 'staging.sqlite'), { readOnly: true });
const specs = draftSpecs(st, new Set(rows.map((r) => r.id)), path.basename(STAGE));
st.close();

/** a front's kind from its Nucleus name and type */
const kindOf = (name, type) => /no shutter/i.test(name) || /^NS$/i.test(type) ? null : /blind corner panel/i.test(name) || /^PL$/i.test(type) ? 'panel'
  : /filler 2|^filler$/i.test(name.replace(/^(G Profile |Semi Modular )+/i, '')) ? 'return' : /filler/i.test(name) || /FL$/i.test(type) ? 'filler'
  : /pullout/i.test(name) ? 'pullout' : /drawer|facia|^DFB$/i.test(name) || /DF$/i.test(type) ? 'drawer' : 'door';
const fronts = (id) => (specs.get(id)?.fronts ?? []).map((f) => ({ name: f.name, type: f.type, kind: kindOf(f.name, f.type), w: f.w, h: f.h, x: f.x, z: f.z })).filter((f) => f.kind);
const layoutOf = (u) => (u.look === 'S' && u.pullout ? 'P' : u.look);
const plain = (r) => !/Regular|-DC$|DW-|-SE$/.test(r.code);
// the most sold plain HomeLane module of each layout, opening and hand (DesignCafe, semi-modular and Doowup share them)
const best = new Map();
for (const r of rows) {
  const u = units.get(r.id); if (!u) continue;
  const key = `${layoutOf(u)}|${u.grip}|${/450W-S/.test(r.code) ? 'E' : u.hand || ''}`;
  const cur = best.get(key);
  if (!cur || (plain(r) && !plain(cur)) || (plain(r) === plain(cur) && r.pieces_last_year > cur.pieces_last_year)) best.set(key, r);
}
const pick = (look, grip, hand = '') => { const r = best.get(`${look}|${grip}|${hand}`); return r ? { code: r.code, fronts: fronts(r.id) } : null; };
// the set-width door: Nucleus's 450 door written as E, its blind corner panel W-E (450 is the only width Nucleus sells)
const asE = (o) => o && { code: o.code, fronts: o.fronts.map((f) => ({ ...f, w: String(f.w).replace(/450/g, 'E'), x: String(f.x).replace(/450/g, 'E') })) };

const OPEN = ['Handle', 'G-profile'];
const layouts = [
  { key: 'P', label: 'Bottle pull-out', openings: Object.fromEntries(OPEN.map((o) => [o, pick('P', o)])) },
  { key: 'B:S', label: 'Blind corner, 1 shutter', openings: Object.fromEntries(OPEN.map((o) => [o, { hands: { L: pick('B:S', o, 'L'), R: pick('B:S', o, 'R') }, fitted: { L: asE(best.get(`B:S|${o}|E`) && pick('B:S', o, 'E')), R: null } }])) },
  { key: 'O', label: 'Open', openings: { None: { code: pick('O', 'None')?.code ?? 'OB', fronts: [] } } },
  { key: '[O/D]', label: 'Open over a drawer', openings: Object.fromEntries(OPEN.map((o) => [o, pick('[O/D]', o)])) },
];
// the right-hand fitted shape, from its own module (Nucleus keeps one 450W-S per hand)
for (const o of OPEN) {
  const r = rows.find((x) => /BBC1S-Right-450W-S$/.test(x.code) && (o === 'G-profile') === x.code.startsWith('GP-'));
  if (r) layouts[1].openings[o].fitted.R = asE({ code: r.code, fronts: fronts(r.id) });
  const l = rows.find((x) => /BBC1S-Left-450W-S$/.test(x.code) && (o === 'G-profile') === x.code.startsWith('GP-'));
  if (l) layouts[1].openings[o].fitted.L = asE({ code: l.code, fronts: fronts(l.id) });
}
fs.writeFileSync(path.join(V3, 'data/k2-layouts.json'), JSON.stringify({
  made: new Date().toISOString().slice(0, 10), box: K2_BOX,
  source: "Nucleus's front formulas, read with SKU Creator V2's reader from the Nucleus dump of 6 Nov 2026 (the most sold HomeLane module of each layout, opening and hand); the set-width blind corner door written as E",
  layouts,
}, null, 1));
console.log(layouts.map((l) => `${l.key}: ${Object.entries(l.openings).map(([o, v]) => `${o} ${v.code ?? Object.values(v.hands ?? {}).map((h) => h?.code).join('/')}`).join(', ')}`).join('\n'));
