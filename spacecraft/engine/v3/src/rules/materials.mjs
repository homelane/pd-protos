// SKU Creator V3: the boards a unit is made of, a layer of its own (PD, 11 Dec 2026: "select different kinds of materials
// for each item based on what it allows for ... the four or five different board variations that were possible"; "the
// kitchen sink unit ... should be BWP as default"; "add or remove a material to a particular type of unit based on where
// its utilisation is").
//
// The boards are the category team's 6 of the 1 Dec 2026 review (Catalogue Consolidation, src/abc.mjs SIX): 4 boards of
// 16 mm the box is made of, and 2 of 6 mm for its back. Every box takes each of its job's boards (they are the same
// thickness, so the build doesn't change); which are offered on which kind of unit is V3's Availability screen's
// (switched off and on by a named person, with each board's use last year beside it, data/board-use.json). A board
// changes no part, hole or size: it is what the parts are cut from (the BOM).
import fs from 'node:fs';
import path from 'node:path';

export const BOARDS = [
  { id: 'bwp16', label: 'BWP ply 16 mm', job: 'box', wet: true, about: 'Boiling water proof ply: wet areas' },
  { id: 'bwr16', label: 'BWR ply 16 mm', job: 'box', wet: false, about: 'Boiling water resistant ply: the ply carcass' },
  { id: 'hdhmr16', label: 'HDHMR 16 mm', job: 'box', wet: false, about: 'High density, high moisture resistant board' },
  { id: 'mdfr16', label: 'MDF-R 16 mm', job: 'box', wet: false, about: 'Moisture resistant MDF' },
  { id: 'back6dry', label: '6 mm back, dry', job: 'back', wet: false, about: 'Commercial ply or MDF (the category team\'s call)' },
  { id: 'back6wet', label: '6 mm back, wet', job: 'back', wet: true, about: 'BWR or BWP ply' },
];
export const BOARD = new Map(BOARDS.map((b) => [b.id, b]));
export const MATERIAL_KEYS = ['board', 'back'];
export const JOB_OF = { board: 'box', back: 'back' };

// the board a unit takes when nobody picked one. PD's: the sink unit is BWP (11 Dec 2026). Every other kind takes the
// box board its units were made of most last year (both brands, raw and prelam of that grade), until it is decided
export const DEFAULTS = { sink: { board: 'bwp16', back: 'back6wet', src: 'pd', note: 'PD, 11 Dec 2026: the sink unit is BWP by default' } };

const USE_FILE = path.join(import.meta.dirname, '../../data/board-use.json');
let use = null, useAt = 0;
/** last year's board use by kind of unit (scripts/board-use.mjs), re-read when it changes */
export function boardUse() {
  let t = 0; try { t = fs.statSync(USE_FILE).mtimeMs; } catch { return null; }
  if (!use || t !== useAt) { use = JSON.parse(fs.readFileSync(USE_FILE, 'utf8')); useAt = t; }
  return use;
}
/** the homes whose units of this kind used this board last year: { HL, DC, prelam } or null */
export function homesOn(carcass, board) {
  const b = boardUse()?.carcasses?.[carcass]?.boards?.[board];
  return b ? { HL: b.HL, DC: b.DC, prelam: b.prelam ?? null } : null;
}

/** the boards a key offers (box or back), for a carcass that has a back */
export const boardsFor = (key) => BOARDS.filter((b) => b.job === JOB_OF[key]);

/** the default for a carcass: PD's where he set one, else the most used of the job's boards (wet back with a wet box) */
export function defaultFor(carcass, key) {
  const d = DEFAULTS[carcass]?.[key];
  if (d) return { value: d, src: 'pd', note: DEFAULTS[carcass].note };
  if (key === 'back') { const box = defaultFor(carcass, 'board').value; return { value: BOARD.get(box)?.wet ? 'back6wet' : 'back6dry', src: 'rule', note: 'a wet back with a wet box, else the dry back' }; }
  const ranked = boardsFor(key).map((b) => ({ b, h: (homesOn(carcass, b.id)?.HL ?? 0) + (homesOn(carcass, b.id)?.DC ?? 0) })).sort((x, y) => y.h - x.h);
  return { value: ranked[0].h ? ranked[0].b.id : boardsFor(key)[0].id, src: 'use', note: 'the most used last year, until it is decided' };
}
