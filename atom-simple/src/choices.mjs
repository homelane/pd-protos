// Atom Simple: the category team's choices (PD, 2 Dec 2026: "build the entire catalogue with a choice between A, B, or
// none ... give this access to the catalogue team so that they are able to make choices here, and we can store those
// choices in the backend"). One choice is a row of Atom's working catalogue, a brand and a tier (A, B or none), with the
// person's name and the time; a reset takes the row back to its pre-work. Kept in this folder's .data/choices.json, in the
// shape Atom keeps its own (Catalogue Consolidation Alterego/.data/abc-choices.json: rows[key][HL|DC] = { t, by, at }, and
// a log), so the two read alike. Atom's own page keeps its choices in its file; here both are read and, for a row and
// brand, the later choice wins. This app never writes Atom's file.
import fs from 'node:fs';
import path from 'node:path';

export const BRANDS = ['HL', 'DC'];
export const TIERS = ['A', 'B', null];
/** a person's name for the record: letters, numbers, spaces and a little punctuation */
export const who = (s) => { const x = String(s ?? '').trim().slice(0, 60); if (!x || !/^[\p{L}\p{N} .,'()-]+$/u.test(x)) throw new Error('your name: letters, numbers, spaces'); return x; };

/** one change: { key, brand, tier, as } sets that brand's tier (A, B or null for none); { key, brand, reset: true, as }
 *  takes it back to the pre-work. Returns the new store; throws on anything not allowed. */
export function applyChoice(cur, b, keys, at = new Date().toISOString()) {
  const c = { rows: { ...(cur?.rows ?? {}) }, log: [...(cur?.log ?? [])] }, by = who(b?.as), key = String(b?.key ?? '');
  if (!keys.has(key)) throw new Error('key: no such row in the catalogue');
  if (!BRANDS.includes(b.brand)) throw new Error('brand: HL or DC');
  const was = c.rows[key]?.[b.brand]?.t;
  if (b.reset) { if (c.rows[key]) { const r = { ...c.rows[key] }; delete r[b.brand]; if (Object.keys(r).length) c.rows[key] = r; else delete c.rows[key]; } }
  else { const t = b.tier ?? null; if (!TIERS.includes(t)) throw new Error('tier: A, B or none'); c.rows[key] = { ...(c.rows[key] ?? {}), [b.brand]: { t, by, at } }; }
  c.log = [...c.log, { key, brand: b.brand, from: was === undefined ? 'pre-work' : was, to: b.reset ? 'pre-work' : b.tier ?? null, by, at }].slice(-5000);
  return c;
}

/** the choices in force: for each row and brand, the later of this app's and Atom's, with where it was made */
export function merged(here = {}, atom = {}) {
  const out = {};
  for (const [src, rows] of [['atom', atom.rows ?? {}], ['here', here.rows ?? {}]]) {
    for (const [key, r] of Object.entries(rows)) for (const b of BRANDS) {
      const x = r?.[b]; if (!x) continue;
      const cur = out[key]?.[b];
      if (!cur || String(x.at ?? '') >= String(cur.at ?? '')) (out[key] ??= {})[b] = { t: x.t ?? null, by: x.by ?? null, at: x.at ?? null, src };
    }
  }
  return out;
}
/** both logs together, newest first, each with where it was made */
export const mergedLog = (here = {}, atom = {}, n = 40) => [...(here.log ?? []).map((x) => ({ ...x, src: 'here' })), ...(atom.log ?? []).map((x) => ({ ...x, src: 'atom' }))].sort((a, b) => String(b.at).localeCompare(String(a.at))).slice(0, n);

/** read and write the store, atomically */
export const readStore = (f) => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch { return { rows: {}, log: [] }; } };
export function writeStore(f, c) { fs.mkdirSync(path.dirname(f), { recursive: true }); const tmp = `${f}.tmp`; fs.writeFileSync(tmp, JSON.stringify(c, null, 1)); fs.renameSync(tmp, f); }
