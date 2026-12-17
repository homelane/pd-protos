// SKU Creator V3: which boards each kind of unit was made of last year (PD, 11 Dec 2026: "select different kinds of
// materials for each item based on what it allows for ... pick from Atom or the catalogue consolidation ... the four or
// five different board variations"; "add or remove a material to a particular type of unit based on where its
// utilisation is").
//
// Reads Catalogue Consolidation read-only: its R2P quote store (.data/quotes: every module in every home that reached R2P
// in the 12 months to 28 Nov 2026, with the boards it was quoted in), its boards (.data/inputs.json) and the category
// team's 6 boards of the 1 Dec 2026 review (src/abc.mjs: SIX, boardGroup). Each Nucleus module goes to its V3 carcass by
// data/module-links.json. Writes data/board-use.json: for each carcass, the homes whose units of that kind used each
// board (any part of the unit: sides, shutters or back), HomeLane and DesignCafe apart.
//   node scripts/board-use.mjs
import fs from 'node:fs';
import path from 'node:path';
import readline from 'node:readline';
import { CARCASSES } from '../src/layer-model.mjs';

const ROOT = path.resolve(import.meta.dirname, '..');
const CC = path.resolve(ROOT, '../Catalogue Consolidation Alterego');
const Q = path.join(CC, '.data/quotes');
const { SIX, boardGroup } = await import(path.join(CC, 'src/abc.mjs'));

const IN = JSON.parse(fs.readFileSync(path.join(CC, '.data/inputs.json'), 'utf8')).categories.boards;
const items = new Map(IN.items.map((x) => [x.key, x]));
const types = new Map((Array.isArray(IN.types) ? IN.types : Object.values(IN.types)).map((t) => [t.id, t]));

// a board key's group: one of the 6, prelam (by its grade), or another board
const groupOf = new Map();
function group(key) {
  if (groupOf.has(key)) return groupOf.get(key);
  const it = items.get(key);
  let g = null;
  if (it) {
    const ty = types.get(it.type?.id);
    const r = boardGroup({ name: it.name, thickness: it.thickness }, it, ty?.name);
    // a prelam board is counted with the board of its grade and job (HomeLane's carcasses are mostly prelam MDF-R),
    // marked prelam: prelam is its own material (1 Dec 2026), the grade under it is the board's
    if (r.g === 'prelam') {
      const t = `${it.type?.name ?? ''} ${it.name}`, thin = it.thickness <= 9;
      const k = /HDHMR|HDF|Hydroguard|HGP|HYDMR/i.test(t) ? 'hdhmr' : /MDF/i.test(t) ? 'mdfr' : /BWP|Promax|Max/i.test(t) ? 'bwp' : /BWR|Commercial|Waterproof/i.test(t) ? 'bwr' : null;
      g = !k ? 'other' : thin ? `${k === 'bwr' || k === 'bwp' ? 'back6wet' : 'back6dry'}~prelam` : it.thickness <= 20 ? `${k}16~prelam` : 'other';
    } else g = r.g;
  }
  groupOf.set(key, g ?? 'other');
  return groupOf.get(key);
}

const lines = (f) => readline.createInterface({ input: fs.createReadStream(path.join(Q, f)), crlfDelay: Infinity });
const brandOf = new Map();
for await (const l of lines('homes.txt')) { const [hid, br] = l.split('^'); brandOf.set(hid, br); }
const boardKid = new Map();
for await (const l of lines('keys.txt')) { const [kid, , cls, mk] = l.split('^'); if (cls === 'board') { const m = /Core Material\|45(\d+)/.exec(mk); if (m) boardKid.set(kid, `boards:${m[1]}`); } }

// each Nucleus module's V3 carcass
const carOf = new Map();
for (const m of JSON.parse(fs.readFileSync(path.join(ROOT, 'data/module-links.json'), 'utf8')).modules) {
  const M = m.module; if (!M?.loop || m.v3 === 'deprecated' || m.v3 === 'ended') continue;
  const car = CARCASSES.find((c) => c.from.some((s) => s.loop === M.loop && (!s.layouts || s.layouts.includes(M.layout))));
  if (car) carOf.set(String(m.id), car.id);
}

const homes = new Map(), use = new Map();   // carcass -> brand -> Set(hid); carcass|group -> brand -> Set(hid), pieces
const set = (m, k) => { if (!m.has(k)) m.set(k, { HL: new Set(), DC: new Set(), pieces: 0 }); return m.get(k); };
for await (const l of lines('inst.txt')) {
  const f = l.split('^'); const car = carOf.get(f[2]); if (!car) continue;
  const hid = f[0], br = brandOf.get(hid); if (!br) continue;
  set(homes, car)[br].add(hid); homes.get(car).pieces++;
  const gs = new Set((f[13] ?? '').split(',').map((k) => boardKid.get(k)).filter(Boolean).map(group));
  for (const g of gs) for (const k of g.endsWith('~prelam') ? [g, g.slice(0, -7)] : [g]) { const u = set(use, `${car}|${k}`); u[br].add(hid); u.pieces++; }
}

const n = (s) => ({ HL: s.HL.size, DC: s.DC.size, pieces: s.pieces });
const out = {
  made: new Date().toISOString(),
  source: "Catalogue Consolidation's R2P quote store (homes that reached R2P in the 12 months to 28 Nov 2026), its boards and the 6 boards of the 1 Dec 2026 review, read-only; modules to carcasses by data/module-links.json",
  rule: 'a board counts on a carcass when a unit of that kind was quoted with it in any part (sides, shutters, back); a prelam board counts with the board of its grade (its homes also under prelam); homes are counted once per brand',
  six: SIX.map((s) => ({ id: s.id, name: s.name, d: s.d })),
  carcasses: Object.fromEntries(CARCASSES.map((c) => {
    const h = homes.get(c.id), boards = {};
    for (const [k, v] of use) if (k.startsWith(`${c.id}|`) && !k.endsWith('~prelam')) { const g = k.slice(c.id.length + 1), p = use.get(`${k}~prelam`); boards[g] = { ...n(v), ...(p ? { prelam: { HL: p.HL.size, DC: p.DC.size } } : {}) }; }
    return [c.id, { homes: h ? n(h) : { HL: 0, DC: 0, pieces: 0 }, boards }];
  })),
};
fs.writeFileSync(path.join(ROOT, 'data/board-use.json'), `${JSON.stringify(out, null, 1)}\n`);
for (const [id, c] of Object.entries(out.carcasses)) console.log(id.padEnd(12), `${c.homes.HL}/${c.homes.DC} homes`, Object.entries(c.boards).sort((a, b) => b[1].HL + b[1].DC - a[1].HL - a[1].DC).slice(0, 7).map(([g, v]) => `${g} ${v.HL}/${v.DC}`).join(' · '));
