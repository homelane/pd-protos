// Stage N8: the watch (PD, 6 Nov 2026). When a new dump is staged and its rules run, it is compared with the last one, so
// what changed in Nucleus becomes proposals for V2, nothing more: a module whose fate moved (in, held, ended, merged), a
// markup that moved under a product in the city, a base price that moved, a part or shade that is new. Each change says
// which stage would propose it: N1's masters, N2's rates, N3's families, N5's markups.
import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';

export interface WatchChange { kind: 'module' | 'markup' | 'price' | 'new part' | 'new shade'; id: string; name: string; was: string | number | null; now: string | number | null; proposes: string }
type Row = Record<string, any>;

/** Every change from one stage (and its decisions) to the next. */
export function diffStages(olderDir: string, newerDir: string, city = 'Bengaluru'): WatchChange[] {
  const open = (d: string, f: string) => new DatabaseSync(path.join(d, f), { readOnly: true });
  const [s0, s1, d0, d1] = [open(olderDir, 'staging.sqlite'), open(newerDir, 'staging.sqlite'), open(olderDir, 'decisions.sqlite'), open(newerDir, 'decisions.sqlite')];
  const all = (db: DatabaseSync, sql: string, ...p: (string | number)[]) => db.prepare(sql).all(...p) as Row[];
  const out: WatchChange[] = [];
  // module fates
  const fate = (d: DatabaseSync) => new Map(all(d, 'select id, name, fate, rule from module').map((r) => [Number(r.id), r]));
  const f0 = fate(d0), f1 = fate(d1);
  for (const [id, r] of f1) {
    const was = f0.get(id);
    if (!was || was.fate !== r.fate) out.push({ kind: 'module', id: String(id), name: r.name, was: was ? `${was.fate} (${was.rule})` : null, now: `${r.fate} (${r.rule})`, proposes: r.fate === 'in' ? 'N3: a family (and N4 its rows)' : was?.fate === 'in' ? 'N3: the family closed to new designs, by its rule' : 'N3: its fate recorded' });
  }
  for (const [id, r] of f0) if (!f1.has(id)) out.push({ kind: 'module', id: String(id), name: r.name, was: `${r.fate} (${r.rule})`, now: null, proposes: 'N3: the family closed to new designs (gone from Nucleus)' });
  // markups in the city, by module and product
  const cityId = (s: DatabaseSync) => Number(all(s, 'select CityID from cities where CityName = ?', city)[0]?.CityID);
  const mk = (s: DatabaseSync) => new Map(all(s, 'select CSubTID, PRID, Markup from variantmarkups where CityID = ?', cityId(s)).map((r) => [`${r.CSubTID}|${r.PRID}`, Number(r.Markup)]));
  const m0 = mk(s0), m1 = mk(s1);
  for (const [k, v] of m1) if (m0.get(k) !== v) out.push({ kind: 'markup', id: k, name: f1.get(Number(k.split('|')[0]))?.name ?? k, was: m0.get(k) ?? null, now: v, proposes: `N5: the markup under product ${k.split('|')[1]} in ${city}` });
  for (const [k, v] of m0) if (!m1.has(k)) out.push({ kind: 'markup', id: k, name: f0.get(Number(k.split('|')[0]))?.name ?? k, was: v, now: null, proposes: `N5: no markup under product ${k.split('|')[1]} in ${city} any more` });
  // base prices
  const tables: [string, string, string][] = [['corematerialprices', 'CMRID', 'board rate'], ['variantprices', 'FTSSID', 'shade'], ['edgebandprices', 'EBID', 'edge band'], ['hardwareprices', 'HID', 'hardware'], ['handleprices', 'HandleID', 'handle'], ['legprices', 'LegID', 'leg']];
  for (const [t, k, word] of tables) {
    const p = (s: DatabaseSync) => new Map(all(s, `select ${k} as k, BasePrice as p from ${t}`).map((r) => [Number(r.k), Number(r.p)]));
    const p0 = p(s0), p1 = p(s1);
    for (const [id, v] of p1) if (p0.get(id) !== v) out.push({ kind: 'price', id: `${word} ${id}`, name: `${word} ${id}`, was: p0.get(id) ?? null, now: v, proposes: 'N2: its rate row in New' });
  }
  // what is new to Nucleus: enabled parts and shades the older dump did not have
  const ids = (s: DatabaseSync, sql: string) => new Map(all(s, sql).map((r) => [Number(r.id), String(r.name)]));
  const newOnes = (sql: string, kind: WatchChange['kind'], proposes: string) => { const a = ids(s0, sql), b = ids(s1, sql); for (const [id, n] of b) if (!a.has(id)) out.push({ kind, id: String(id), name: n, was: null, now: 'enabled', proposes }); };
  newOnes('select HID as id, Name as name from hardwares where IsEnabled = 1', 'new part', 'N1: a hardware master, if a HomeLane module uses it');
  newOnes('select FTSSID as id, Name as name from finishtypeseriesshades where IsEnabled = 1', 'new shade', 'N1: a shade, if a HomeLane module offers its series');
  for (const db of [s0, s1, d0, d1]) db.close();
  return out;
}

/** The watch's summary in words, by what each change would propose. */
export function watchSummary(changes: WatchChange[]): string[] {
  const by = new Map<string, number>();
  for (const c of changes) by.set(c.kind, (by.get(c.kind) ?? 0) + 1);
  return changes.length ? [...by].map(([k, n]) => `${n} ${k}${n === 1 ? '' : k === 'price' ? 's' : k.endsWith('s') ? '' : 's'}`) : ['nothing changed'];
}

/** The two newest stages under a folder, oldest first. */
export function lastTwo(stages: string): [string, string] | null {
  const ids = fs.existsSync(stages) ? fs.readdirSync(stages).filter((d) => fs.existsSync(path.join(stages, d, 'decisions.sqlite'))).sort() : [];
  return ids.length >= 2 ? [path.join(stages, ids.at(-2)!), path.join(stages, ids.at(-1)!)] : null;
}
