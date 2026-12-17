// SKU Creator V3: prelam as one SKU (PD, 13 Dec 2026: "PreLam is a single SKU which has the board as well as the finish
// ... In the case of postlam, we are taking the board, the finish, and the edge banding separately; in this case, the
// prelam board is unified. Only the edge band comes in separately.")
//
// The set is data/prelam.json, made by scripts/prelam-skus.mjs from Project Atom's research: the 12 prelam colours homes
// cut most into outside faces (shutters, facias, panels) on R2P quotes. Each is one sheet, its board and its finish
// bought together; its edge band is a SKU of its own. A postlam front (laminate, acrylic, membrane, PU) is three lines:
// the board, the finish pressed on it, the band.
import fs from 'node:fs';
import path from 'node:path';

const FILE = path.resolve(import.meta.dirname, '../../data/prelam.json');
let cache = null;
export function prelamSet() {
  if (cache) return cache;
  cache = fs.existsSync(FILE) ? JSON.parse(fs.readFileSync(FILE, 'utf8')) : { skus: [] };
  return cache;
}
export const prelamSkus = (surface) => prelamSet().skus.filter((s) => !surface || s.surface === surface);
export const prelamSku = (id) => prelamSet().skus.find((s) => s.id === id) ?? null;

/** the lines a front of this type is bought as: prelam one sheet plus its band; postlam the board, the finish and the band */
export function frontLines(front, shadeId) {
  if (front === 'prelam') {
    const s = prelamSku(shadeId) ?? prelamSkus()[0] ?? null;
    return { unified: true, lines: [
      { part: 'prelam sheet', label: 'Prelam sheet', sku: s?.id ?? null, name: s ? `${s.board.name}` : 'a prelam sheet (no colour chosen)', what: 'the board and its finish, one SKU' },
      { part: 'edge band', label: 'Edge band', sku: s?.band?.key ?? null, name: s?.band?.name ?? 'to be matched', what: s?.band ? 'its own SKU' : 'no band named for this colour in Nucleus yet' },
    ] };
  }
  if (['laminate', 'acrylic', 'membrane', 'pu'].includes(front)) return { unified: false, lines: [
    { part: 'board', label: 'Board', what: 'the core, its own SKU' }, { part: 'finish', label: 'Finish', what: 'pressed on, its own SKU' }, { part: 'edge band', label: 'Edge band', what: 'its own SKU' }] };
  return null; // glass, mirror and aluminium fronts are bought as they are
}

export const PRELAM_ASSUMED = [
  'the set is the 12 colours most cut into outside faces on R2P quotes (Atom, 12 months to 28 Nov 2026); PD asked for 10 to 12 of the most popular',
  "a colour's maker is Merino only where its Nucleus code is in Merino's Play e-catalogue 2025 under the same name; Nucleus records no maker on most prelam listings",
  "each colour's board is the one most homes chose it on (Atom's default board)",
  'a band is matched only where Nucleus names one for the same colour; the rest are to be matched',
];
