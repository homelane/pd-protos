// SKU Creator V3, loop W4: the storage unit (Atom: "Storage box: flat top rails, back" and "Storage box: full top, back"), the
// base storage units of the living room, foyer and bedroom (TV units, chests of drawers, sideboards): W2's box on its 100 mm
// plinth with K1's two flat top rails, or K2's full top for the open units; one or two shutters (plain, or glass in an
// aluminium frame), 1 to 5 drawers, a drawer over one or two shutters, open, open over 1 or 2 drawers; Handle, push to open
// or G-profile. Inside, fixed and adjustable shelves only. Nucleus's fronts (data/storage-layouts.json, from
// scripts/storage-layouts.mjs), the rules src/rules/storage.mjs, its checks src/checks-storage.mjs on top of the base box's.
import fs from 'node:fs';
import path from 'node:path';
import { W4_RULES_VERSION, STORE } from '../rules/storage.mjs';
import { buildUnit } from '../unit.mjs';
import { checkUnit } from '../checks.mjs';
import { checkStorage } from '../checks-storage.mjs';
import { widthsOf, heightsOf, depthsOf, rulesOf, cfgOf, shaped, makersFor, hasDoors } from '../storecfg.mjs';
export { widthsOf, heightsOf, depthsOf, cfgOf, makersFor };

const ROOT = path.resolve(import.meta.dirname, '../..');
const DATA = () => JSON.parse(fs.readFileSync(path.join(ROOT, 'data/storage-layouts.json'), 'utf8'));
export const id = 'W4';
export const title = 'Storage unit';
export const construct = 'Base box';
export const box = 'Storage box: flat top rails, back (or full top, back)';
export const rulesVersion = W4_RULES_VERSION;
export const options = { top: 'flat rails or full', back: 'back', bottom: true, stands_on: 'plinth', gola: false, corner: false, room: 'storage' };
export const layouts = () => DATA().loops.W4.map((l) => ({ ...l, box: 'storage' }));
const layoutOf = (key) => layouts().find((l) => l.key === key);
export const configKey = (c) => `${construct}|${JSON.stringify(options)}|${c.layout}|${c.opening}`; // options.room keeps it apart from K1's base box
export function build(c) { const L = layoutOf(c.layout); return buildUnit(shaped(L, c), cfgOf(c, L), rulesOf(L, c.D)); }
// the base box's checks that don't speak to a storage unit: the kitchen's counter height over its legs
const NOT_STORE = new Set(['K1.height.counter', 'K1.height']);
export const check = (u) => { const L = layoutOf(u.layout); return [...checkUnit(u, rulesOf(L, u.D)).filter((r) => !NOT_STORE.has(r.id)), ...checkStorage(u, L)]; };
// a single door is hinged either side; the open space of an open unit, or over its drawers, takes shelves as a door zone does
const ONE_DOOR = new Set(['S', 'A', '[D/S]']);
const shelved = (L) => hasDoors(L) || /O$/.test(L.key);
export function configs() {
  const out = [];
  for (const L of layouts()) for (const opening of Object.keys(L.openings)) {
    const w = widthsOf(L), widths = [...new Set([w.min, w.min + 137, ...w.usual, w.max])].filter((x) => x >= w.min && x <= w.max).sort((a, b) => a - b);
    for (const D of depthsOf(L)) for (const maker of makersFor(L, D)) for (const H of heightsOf(L)) for (const W of widths) for (const hand of ONE_DOOR.has(L.key) ? ['L', 'R'] : ['L']) {
      const base = { layout: L.key, opening, maker, H, W, D, hand };
      if (!shelved(L)) { out.push(base); continue; }
      const most = build({ ...base, shelves: 0 }).shelvesMax;
      for (let shelves = 0; shelves <= Math.min(most, STORE.shelves.max); shelves++) out.push({ ...base, shelves });
    }
  }
  return out;
}

// the modules sent to this box: Atom's base storage units with flat top rails or a full top and a back (and their Gola
// versions, said not covered), each against what W4 builds
const BOXES = /^Storage box: (flat top rails|full top), back(, Gola channel)?$/;
const LATER = [
  [/^Gola-/, "the Gola channel on the storage box: a later pass (K3's channel and notches on this box)"],
  [/^BFD/, "a flap-down front on stays: its own pass (K11's lift-ups' power factor, turned down)"],
  [/^VBLB/, 'a laundry bin in a vanity: the vanity loop'],
  [/-MC$/, 'a ModuCurve composite on 150 mm legs: its own pass'],
  [/^(F-|FreeBie-F-|DW-F-)/, 'a foyer unit with an open shoe space at the bottom and a ledge: its own pass'],
  [/^B2S(&2FS)?1OP-DC/, 'a shoe base (two shutters over an open shoe space): its own pass'],
  [/^BSB2PT3S/, 'a sideboard of three shutters with two partitions on one box: a later pass'],
  [/^BPDL3DR/, 'a pedestal of three drawers at set heights (127, 127, 318): a later pass'],
  [/ST3DR/, 'a study table with drawers: the study loop'],
  [/OTT/, 'an ottoman: its own pass'],
  [/^(TVB|DW-2S1OP|DW-CEB|B2S1DR1OP)/, 'a TV unit of drawers, open space and shutters side by side on one box: a later pass (bays across the width)'],
  [/^BBC/, "a blind corner: K2's blind corner on this box, a later pass"],
  [/^(PSPT|T2AGS2IDW)/, 'a puja unit: its own pass'],
];
const LAYOUT_OF = [
  [/^(GP-)?(DW-)?B2S1DR/, '[D/(S|S)]'], [/^(GP-)?(DW-)?B1S1DR/, '[D/S]'],
  [/^B2DR1O/, '[D/D]O'], [/^B1DR(PO)?1O/, '[D]O'],
  [/^(GP-)?(S)?B1DR/, 'D'], [/^(GP-)?B2DR/, '[D/D]e'], [/^(GP-)?B3DR/, '[D/D/D]e'], [/^B4DR/, '[D/D/D/D]e'], [/^B5DR/, '[D/D/D/D/D]e'],
  [/^B1AGS/, 'A'], [/^B2AGS/, '(A|A)'], [/^(GP-)?(DW-)?B1S(PO)?-/, 'S'], [/^(GP-)?(DW-)?B2S(PO)?-/, '(S|S)'], [/^BO/, 'O'],
];
export function coverage() {
  const rows = JSON.parse(fs.readFileSync(path.join(ROOT, '.data/module-map.json'), 'utf8')).rows.filter((r) => r.call === 'built' && r.construct === 'Base box' && BOXES.test(r.box ?? ''));
  return rows.map((r) => {
    const c = r.code, later = LATER.find(([re]) => re.test(c));
    if (later) return { ...pick(r), status: 'not covered', why: later[1] };
    const layout = LAYOUT_OF.find(([re]) => re.test(c))?.[1], L = layout && layoutOf(layout);
    if (!L) return { ...pick(r), status: 'not covered', why: 'no storage layout read for it' };
    const opening = L.key === 'O' ? 'None' : /^GP-/.test(c) ? 'G-profile' : /(SPO|DRPO|-PO-|OPO)/.test(c) ? 'Push' : 'Handle';
    if (!L.openings[opening]) return { ...pick(r), layout, opening, status: 'not covered', why: `Nucleus has no ${opening} front set for ${L.label.toLowerCase()} to read` };
    const diffs = ["its height on the 32 mm grid on W2's 100 mm plinth (Nucleus: any height over its 100 mm base)"];
    if ((L.top === 'full') !== /full top/.test(r.box)) diffs.push(`Atom reads its box with ${/full top/.test(r.box) ? 'a full top' : 'flat top rails'}; V3 builds ${L.label.toLowerCase()} with ${L.top === 'full' ? 'a full top' : 'flat top rails'}`);
    if (/[12]HS/.test(c)) diffs.push('its horizontal shelves as adjustable shelves on pins (0 to 3)');
    if (/^SB/.test(c)) diffs.push('the Salvis line (330 deep, 260 to 280 high), on the same box and fronts: V3 makes the 1-drawer unit at 208 (308 overall)');
    if (/QD/.test(c)) diffs.push("on Hettich's Quadro runner: V3's maker profile sets the runner");
    if (/-DC/.test(c)) diffs.push("DesignCafe's, on the same box and fronts");
    if (/(^|-)DW-/.test(c)) diffs.push('the Doowup line, on the same box and fronts');
    return { ...pick(r), layout, opening, key: configKey({ layout, opening }), status: diffs.length > 1 ? 'covered with a difference' : 'covered', diffs };
  });
}
const pick = (r) => ({ id: r.id, code: r.code, name: r.name, brand: r.brand, homes: r.homes_last_year, pieces: r.pieces_last_year });
