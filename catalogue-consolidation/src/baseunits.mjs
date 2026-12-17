// Project Atom: base units, bundled by look, with their use on R2P (PD, 3 Dec 2026: "add all of these modules and base
// models on the page, and also bundle the modules that look similar together"; then "keep the 3Ds ready in the same flow.
// Also, utilisation for each of these units across the homes we've done R2Ps for").
// Every live kitchen base unit in the catalogue Atom holds (.data/modules-kitchen.json: live in Nucleus, built on a box,
// of kind Base), its look from Module Analytics' construction (src/looks.mjs), and its use on R2P: the homes and pieces
// from last year's R2P store (.data/year.json, src/year.mjs), and each look's homes counted once per home however many of
// its units a home has (.data/year-coverage.json). Writes .data/base-units.json; reads every source only.
//   npm run baseunits                 (after npm run modules, npm run year, and npm run construct in Module Analytics)
//   npm run baseunits:3d              (then the 3D pictures, with Atom's server running)
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { lookOf, GRIPS } from './looks.mjs';
import { useOf, buildOf, handOf } from './minset.mjs';

const ROOT = path.resolve(import.meta.dirname, '..'), DATA = path.join(ROOT, '.data');
const MA = path.resolve(ROOT, '../Module Analytics Alterego/.data');
const brandOf = (m) => (m.brand === 'HL' ? 'HL' : 'DC');

/**
 * @param kitchen the kitchen set (.data/modules-kitchen.json)
 * @param construction Module Analytics' construction, by module id
 * @param year last year's R2P store (.data/year.json): modules with their homes and pieces, overview.homes
 * @param coverage each R2P home's modules (.data/year-coverage.json)
 * @param has3d (id) => whether Module Analytics took the module apart into parts for 3D
 */
/** a kitchen base unit: live in Nucleus, built on a box, of kind Base, and a kitchen module by its Nucleus type (PD, 3 Dec
 *  2026: "Why do I see beds in the list? Just looking at kitchens, right?": a bed, a study or a reception table some quotes
 *  filed under Kitchen is not one) */
export const isKitchenBase = (m) => m.live && m.carcass && m.kind === 'Base' && /kitchen/i.test(m.type ?? '');

export function buildBaseUnits({ kitchen, construction, year, coverage, has3d = () => false }) {
  const R = year.overview.homes, Y = new Map(year.modules.map((m) => [m.id, m]));
  const units = kitchen.modules.filter(isKitchenBase).map((m) => {
    const c = construction[m.id] ?? construction[String(m.id)];
    const lk = c ? lookOf(c, m) : { key: '?', label: 'Not drawn in Module Analytics', grip: 'None', types: [] };
    const y = Y.get(m.id), homes = { HL: y?.homes?.HL ?? 0, DC: y?.homes?.DC ?? 0 }, b = brandOf(m);
    return {
      id: m.id, code: m.code, name: m.name, brand: m.brand, type: m.type, construction: m.construction ?? null,
      look: lk.key, lookLabel: lk.label, grip: lk.grip,
      pullout: lk.types.some((t) => /PPS$|GLGPS/.test(t)), semi: /semi modular/i.test(m.type ?? ''), nbb: /no bottom no back/i.test(m.construction ?? '') || /NBB/.test(m.code),
      homes, pieces: y?.pieces ?? 0, share: R[b] ? (homes.HL + homes.DC) / R[b] : 0, spaces: y?.spaces ?? {}, has3d: has3d(m.id),
      // for the minimum set (src/minset.mjs): what it is for, how its box is built, the widths it is made in and those homes
      // ordered (the quotes' most ordered sizes, by width)
      w: m.size?.w ?? null, widths: widthsOf(y?.dims),
    };
  });
  for (const u of units) { u.use = useOf(u); u.build = buildOf(u); u.hand = handOf(u); }
  const at = new Map(units.map((u, i) => [u.id, i]));
  const lookOfId = new Map(units.map((u) => [u.id, u.look]));
  // each look's homes, a home counted once however many of the look's units it has
  const ci = coverage.lists.indexOf('cabinets'), keys = coverage.keys.cabinets;
  const homes = new Map(), withBase = { HL: 0, DC: 0 };
  const homeUnits = [];
  for (const p of coverage.projects) {
    const br = p[0] === 'HL' ? 'HL' : 'DC', hit = new Set(), mine = [];
    for (const i of p[1 + ci] ?? []) { const id = Number(keys[i]), k = lookOfId.get(id); if (k) { hit.add(k); mine.push(at.get(id)); } }
    if (hit.size) { withBase[br]++; homeUnits.push([br, mine]); }
    for (const k of hit) { const h = homes.get(k) ?? { HL: 0, DC: 0 }; h[br]++; homes.set(k, h); }
  }
  const by = new Map();
  for (const u of units) { if (!by.has(u.look)) by.set(u.look, { key: u.look, label: u.lookLabel, units: [] }); by.get(u.look).units.push(u); }
  const looks = [...by.values()].map((g) => {
    const h = homes.get(g.key) ?? { HL: 0, DC: 0 }, us = g.units.sort((a, b) => b.homes.HL + b.homes.DC - (a.homes.HL + a.homes.DC) || b.pieces - a.pieces || a.code.localeCompare(b.code));
    return {
      key: g.key, label: g.label, units: us.map((u) => u.id), count: { HL: us.filter((u) => u.brand === 'HL').length, DC: us.filter((u) => u.brand !== 'HL').length },
      grips: Object.fromEntries(GRIPS.map(([k]) => [k, us.filter((u) => u.grip === k).length]).filter(([, n]) => n)),
      homes: { ...h, all: h.HL + h.DC }, share: { HL: R.HL ? h.HL / R.HL : 0, DC: R.DC ? h.DC / R.DC : 0, all: R.all ? (h.HL + h.DC) / R.all : 0 },
      pieces: us.reduce((a, u) => a + u.pieces, 0), used: us.filter((u) => u.homes.HL + u.homes.DC).length,
    };
  }).sort((a, b) => b.homes.all - a.homes.all || b.pieces - a.pieces || b.units.length - a.units.length);
  looks.forEach((g, i) => { g.n = i + 1; });
  for (const u of units) delete u.lookLabel;
  return {
    made: new Date().toISOString(), version: kitchen.version ?? null, homes: R, withBase,
    rule: year.rule, sources: { modules: kitchen.made, year: year.made, coverage: coverage.made },
    looks, units, homeUnits,
  };
}
/** the widths homes ordered, from the quote's sizes ('WxDxH'), most first: [[mm, pieces]] */
function widthsOf(dims) {
  const w = new Map(); for (const [d, n] of dims ?? []) { const x = Number(String(d).split('x')[0]); if (Number.isFinite(x)) w.set(x, (w.get(x) ?? 0) + n); }
  return [...w].sort((a, b) => b[1] - a[1]);
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  const read = (f) => JSON.parse(fs.readFileSync(f, 'utf8'));
  const r = buildBaseUnits({
    kitchen: read(path.join(DATA, 'modules-kitchen.json')), construction: read(path.join(MA, 'construction.json')).modules,
    year: read(path.join(DATA, 'year.json')), coverage: read(path.join(DATA, 'year-coverage.json')),
    has3d: (id) => fs.existsSync(path.join(MA, 'deconstruct', `${id}.json`)),
  });
  // each home's base units go apart, for the minimum set page only
  const { homeUnits, ...rest } = r;
  fs.writeFileSync(path.join(DATA, 'base-units.json'), JSON.stringify(rest));
  fs.writeFileSync(path.join(DATA, 'base-units-homes.json'), JSON.stringify({ made: r.made, rule: r.rule, homes: homeUnits }));
  const n = (b) => r.units.filter((u) => (b === 'HL') === (u.brand === 'HL')).length, used = r.units.filter((u) => u.homes.HL + u.homes.DC).length;
  console.log(JSON.stringify({ msg: 'base units', units: r.units.length, HL: n('HL'), DC: n('DC'), looks: r.looks.length, used, homesWithBase: r.withBase, of: r.homes }));
}
