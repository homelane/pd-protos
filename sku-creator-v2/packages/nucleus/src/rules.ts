// The ingest's rules (PD, 6 Nov 2026: "for every error, instead of solving it manually, we'll basically figure out the
// rule engine and let that take a call"). Each kind of error found in Nucleus has one rule: what it detects, what it
// decides and why. A person approves a rule once; the rule then decides every case, today's and every later dump's.
// The rules run on a stage and write beside it (decisions.sqlite), never into it:
//   - rule: the rule set as run, with its numbers, how many it checked and how many cases it decided;
//   - cases: every case a rule decided, with its decision and why;
//   - module: each Nucleus module's fate (in, later, hold, merge, leave-out), the rule that decided it, and its sizing.
// A case no rule decides goes to "no rule yet" (nx.none): the signal to write a rule, never to fix the case by hand.
// The numbers here are the first rule set; they become rule rows in V2's price version when the ingest first writes to
// V2 (stage N1), so a person changes them on the Rules screen and every case is decided again.
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { moduleSizing, sizeCount, type ModuleSizing } from './sizing.ts';
import { openStage } from './stage.ts';

export type Decision = 'skip' | 'later' | 'leave-out' | 'merge' | 'derive' | 'compress' | 'keep' | 'not-sold' | 'hold' | 'agent';
export type Fate = 'in' | 'later' | 'leave-out' | 'merge' | 'hold';
export interface RuleDef { code: string; title: string; decides: string; basis: string; params?: Record<string, unknown> }
export interface Case { rule: string; kind: string; id: string; name: string; decision: Decision; detail: string }

/** The first rule set. `decides` says what the rule does with each case it finds. */
export const RULES: RuleDef[] = [
  { code: 'nx.secrets', title: 'Credentials are never loaded', decides: 'skip: the table is not read past its columns, a secret column is dropped', basis: 'The dump holds logins and connection credentials' },
  { code: 'nx.disabled', title: 'Disabled in Nucleus', decides: 'leave out', basis: "Nucleus's own IsEnabled" },
  { code: 'nx.ended', title: 'Past its end date', decides: 'leave out', basis: 'The end date wins over the enabled flag (the day the dump was made)' },
  { code: 'nx.brand', title: 'HomeLane first', decides: 'later', basis: 'PD, 6 Nov 2026: HomeLane first, Luxe and Doowup later; DesignCafe folds in as a brand layer', params: { brand: 'HOMELANE' } },
  { code: 'nx.dup-name', title: 'One module per name', decides: 'merge: the one with a construction and a markup, edited last, is the version; the other is its alias', basis: 'Two enabled HomeLane modules may not share a name' },
  { code: 'nx.size.one', title: 'Non-standard sizes are standard sizes', decides: "derive: the module's range at its step, plus every listed size off that grid", basis: 'PD, 6 Nov 2026: "integrate all non-standard sizes as part of standard sizing ... wherever it is applicable to whichever module"' },
  { code: 'nx.size.no-step', title: 'Non-standard allowed with no step', decides: 'derive: the step its listed sizes keep (their common gap); with fewer than 3 listed, the listed sizes only', basis: 'A range needs a step; the listed sizes are the evidence', params: { least_listed: 3 } },
  { code: 'nx.size.range', title: 'Non-standard allowed with no usable range', decides: 'derive: the listed sizes only', basis: 'A range needs both ends' },
  { code: 'nx.size.step-range', title: "The step doesn't divide the range", decides: 'derive: the range ends at its last whole step', basis: 'Every size on the grid is a whole number of steps from the least' },
  { code: 'nx.size.outside', title: 'A listed size outside its range', decides: 'keep it as a size of its own', basis: 'A size Nucleus lists is a size it sells; it is never lost' },
  { code: 'nx.size.compress', title: 'Listed sizes that are a range at a step', decides: 'compress: kept as the range and step', basis: 'The same sizes, stored once' },
  { code: 'nx.size.combos', title: "Listed sizes that aren't every combination", decides: 'keep the combinations listed', basis: 'Where a module allows only listed sizes, a combination Nucleus never listed is not offered' },
  { code: 'nx.size.none', title: 'Nothing it can be built at', decides: 'leave out', basis: 'No listed size and no other allowed' },
  { code: 'nx.size.std-flag', title: '"Applicable to non-standard size" on finishes and designs', decides: 'keep every size for every finish; the flag is not read as a limit', basis: 'Its meaning is not documented, and 80 of 82 enabled finish types and all 509 designs carry it off, on modules that allow non-standard sizes. Parked for the team to confirm' },
  { code: 'nx.construction.empty', title: 'A construction with no panels', decides: 'keep as a hardware kit if it has hardware; otherwise hold', basis: 'A module with nothing to build cannot be priced' },
  { code: 'nx.markup.missing', title: 'No usable markup in the city', decides: 'hold: not live in that city', basis: 'PD, 6 Nov 2026: price is Nucleus\'s selling price; with no markup there is none', params: { city: 'Bengaluru' } },
  { code: 'nx.markup.product', title: 'A module priced under a product outside HomeLane', decides: 'later', basis: 'HomeLane first: a markup under a product not enabled for HomeLane is not used yet' },
  { code: 'nx.markup.sentinel', title: 'Markup of 999', decides: 'not sold there: an availability, never a price', basis: "Nucleus's marker for a module not sold in a city", params: { at_least: 999 } },
  { code: 'nx.markup.high', title: 'A markup above 10', decides: 'hold', basis: "Nucleus's own report flags markups above 10", params: { above: 10 } },
  { code: 'nx.markup.low', title: 'A markup below 1', decides: 'hold', basis: 'It sells below the base price', params: { below: 1 } },
  { code: 'nx.markup.by-product', title: 'One module, several markups under different products', decides: 'keep: priced by module and product', basis: 'PD, 6 Nov 2026: match Nucleus\'s selling price, which depends on the product a module is placed under' },
  { code: 'nx.markup.core', title: 'Core markup differs from the finish markup', decides: 'hold; where equal, one markup is kept', basis: 'In the Latest version they are equal row for row; a difference is an error' },
  { code: 'nx.price.placeholder', title: 'A placeholder price', decides: 'treated as no price (nx.price.missing decides)', basis: 'Prices such as 999.99 stand in for a price nobody set', params: { values: [0.01, 999, 999.99, 9999, 9999.99, 99999, 99999.99] } },
  { code: 'nx.price.missing', title: 'An enabled input with no price', decides: 'hold if a HomeLane module uses it (its options wait); leave out if none does', basis: 'An option that cannot be priced is not offered' },
  { code: 'nx.shade.same', title: 'One shade stored many times', decides: "merge: same maker and maker's code, or Nucleus's own link to the shade it copies; a row without a code joins the one coded shade of its name, maker and finish (two codes are two shades)", basis: 'Finish, thickness and brand become attributes of one shade' },
  { code: 'nx.shade.no-maker', title: 'A shade with no maker', decides: 'agent: the Librarian matches it by name and look, else it is held', basis: 'Code cannot tell two makers\' shades of one name apart' },
  { code: 'nx.hardware.dummy', title: 'Placeholder hardware', decides: 'leave out', basis: 'Named Dummy' },
  { code: 'nx.hardware.no-maker', title: 'Hardware with no maker', decides: 'agent: the Librarian matches it by name and specification, else it is held', basis: 'Hardware is kept by make and model' },
  { code: 'nx.city', title: 'One city first', decides: 'Bengaluru in; the other cities later', basis: 'PD, 6 Nov 2026: live in one city, then the others by their factors', params: { city: 'Bengaluru' } },
  { code: 'nx.finish.map', title: 'A Nucleus finish type is a V2 finish', decides: 'map by its name: acrylic, laminate, membrane, PU, high gloss (HGP), prelam (Prelam, PL MFC), veneer, mirror; its thickness and side stay with its shades', basis: "Nucleus keeps one finish type for each thickness, side and brand of a finish; V2 keeps the finish once" },
  { code: 'nx.finish.new', title: 'A finish family V2 lacks', decides: 'a new V2 finish: aluminium profiles (and floor to ceiling) and jaali', basis: "HomeLane's modules use them and V2 has no finish for them" },
  { code: 'nx.finish.unknown', title: 'A finish type no name rule reads', decides: 'agent: the Librarian names its V2 finish; its shades wait', basis: 'Code cannot tell (HL Juniors)' },
  { code: 'nx.material.map', title: 'A Nucleus core material is a V2 board', decides: 'map by its name: BWP and BWR plywood, HDHMR, MDF (AQS too), HDF (HGP too), particle board (PLPB, PB, MFC); prelam marks it prelaminated', basis: 'Nucleus keeps a core material for each board, laminate and side; V2 keeps the board' },
  { code: 'nx.material.new', title: 'A board V2 lacks', decides: 'a new V2 board: commercial plywood, comply, MR plywood, rubber wood, WPC', basis: "HomeLane's modules use them" },
  { code: 'nx.material.none', title: 'A core material with no name', decides: 'leave out', basis: 'Named "-"' },
  { code: 'nx.material.unknown', title: 'A core material no name rule reads', decides: 'agent: the Librarian', basis: 'Code cannot tell' },
  { code: 'nx.hardware.group', title: 'A hardware kit', decides: "later: a kit is its construction's list of parts (N4); its parts are the masters", basis: "749 of the hardware HomeLane's modules name are kits (\"Kitchen-Base Cabinet With Ripper Top\") of 167 parts" },
  { code: 'nx.hardware.make', title: 'A hardware make V2 lacks', decides: 'a new make', basis: 'V2 keeps hardware by make and model' },
  { code: 'nx.hardware.model', title: 'A hardware part', decides: "a hardware master under its make, coded by the maker's code (or its name where it has none)", basis: 'V2 keeps hardware by make and model' },
  { code: 'nx.shade.match', title: 'A Nucleus shade against V2', decides: "known by HomeLane code, maker and number, or finish and name (V2's shade-card matcher); else new", basis: 'The same matcher as a vendor\'s shade card' },
  { code: 'nx.shade.finish', title: 'A shade whose finish type has no V2 finish', decides: 'held until its finish has one; left out when its finish type is disabled', basis: 'A shade needs its finish' },
  { code: 'nx.shade.city', title: 'A shade not sold in the first city', decides: 'later', basis: "Nucleus's city list for the shade" },
  { code: 'nx.base.city', title: "A base price is every city's", decides: "each rate row is for every city ('*'); the first city's prices come from its markups (N5)", basis: 'Nucleus keeps base prices without a city; the city is in the markup' },
  { code: 'nx.base.board', title: 'Board base prices', decides: 'one rate for each core material and thickness, the price most of its colours share; a colour with its own price is its own row', basis: 'Nucleus prices every colour of a board; most share a price' },
  { code: 'nx.base.series', title: 'Finish base prices', decides: "one rate for each Nucleus series (a finish's design and surface), which its shades share; a shade with its own price is its own row", basis: 'Nucleus prices a shutter finish by its series, not its colour' },
  { code: 'nx.base.edge-band', title: 'Edge band base prices', decides: 'one rate for each thickness and width; a band with its own price is its own row', basis: 'Nucleus prices every colour of a band; nearly all share a price' },
  { code: 'nx.base.hardware', title: 'Hardware base prices', decides: 'one rate for each part, by its unit; two Nucleus parts that are one V2 part share it where their prices agree', basis: "Nucleus's price for each part (its customer price equals its base)" },
  { code: 'nx.base.too-low', title: 'A hardware part under a rupee', decides: 'hold: its unit looks wrong; not put in New', basis: 'A 3.66 m wardrobe rail under a rupee a piece and a brush strip under a rupee a metre are priced by the millimetre', params: { least_part: 1 } },
  { code: 'nx.base.same', title: 'Two records, one rate', decides: 'one row where their price and unit agree; else the later one is its own row, keyed by its id', basis: 'Nucleus names some records twice ("HGP-HDF-18" and "HGP-HDF-18.")' },
  { code: 'nx.base.beside', title: "Nucleus's base prices sit beside V2's costs", decides: "keyed nx.*, never in place of a V2 cost: V2's costs stay HomeLane's own (for margins); Nucleus's base prices are what its markups multiply (for selling prices)", basis: "HomeLane's own price list buys the same hardware and edge band for a fraction of Nucleus's base price (phase 2)" },
  { code: 'nx.none', title: 'No rule yet', decides: 'wait for a rule', basis: 'A case no rule decides is the signal to write one' },
];

type Row = Record<string, any>;
export interface RuleTally { checked: number; cases: number; byDecision: Record<string, number> }
export interface RunResult {
  id: string; city: { id: number; name: string }; brand: string;
  rules: (RuleDef & RuleTally)[];
  modules: Record<Fate, number>;
  sizing: { modules: number; listed: number; rows: number; buildable: number; byKind: Record<string, number> };
  shades: { enabled: number; shades: number };
  /** a hash of every case and module fate: the same dump and rules give the same hash */
  hash: string;
  seconds: number;
}

const norm = (s: unknown) => String(s ?? '').toLowerCase().replace(/[^a-z0-9]/g, '');
const fmt = (n: number) => String(Math.round(n * 10000) / 10000);

/** Run the rule set on a stage, write decisions.sqlite and decisions.md beside it, and return the tally. */
export function runRules(stageDir: string, opts: { city?: string; brand?: string } = {}): RunResult {
  const t0 = performance.now();
  const { db, manifest } = openStage(stageDir);
  const all = (sql: string, ...p: (string | number)[]) => db.prepare(sql).all(...p) as Row[];
  const day = manifest.completed.slice(0, 10);
  const brand = opts.brand ?? 'HOMELANE', cityName = opts.city ?? 'Bengaluru';
  const city = all('select CityID, CityName from cities where CityName = ?', cityName)[0];
  if (!city) throw new Error(`no city ${cityName} in the dump`);
  const cityId = Number(city.CityID);

  const cases: Case[] = [];
  const checked = new Map<string, number>();
  const check = (rule: string, n = 1) => checked.set(rule, (checked.get(rule) ?? 0) + n);
  const add = (rule: string, kind: string, id: unknown, name: unknown, decision: Decision, detail: string) => cases.push({ rule, kind, id: String(id), name: String(name ?? ''), decision, detail });

  // nx.secrets: what the stage never loaded
  for (const t of manifest.tables) {
    check('nx.secrets');
    if (t.skipped) add('nx.secrets', 'table', t.table, t.table, 'skip', `not read: ${t.skipped}`);
    for (const c of t.dropped) add('nx.secrets', 'column', `${t.table}.${c}`, c, 'skip', 'dropped: named like a secret');
  }

  // modules, with what decides their fate
  const modules = all('select * from cabinetsubtypes order by CSubTID');
  const panels = new Set(all('select distinct CCTID from cabinetconstructiontypeassemblies').map((r) => Number(r.CCTID)));
  const hwCct = new Set([...all('select distinct CCTID from cabinetconstructiontypehardwares'), ...all('select distinct CCTID from cabinetconstructiontypehardwareassemblies')].map((r) => Number(r.CCTID)));
  const products = new Map(all('select PRID, Name, Brands, IsEnabled from products').map((r) => [Number(r.PRID), r]));
  const ours = (prid: number) => { const p = products.get(prid); return !!p && Number(p.IsEnabled) === 1 && String(p.Brands ?? '').split('|').includes(brand); };
  const markups = new Map<number, { prid: number; markup: number }[]>();
  for (const r of all('select CSubTID, PRID, Markup from variantmarkups where CityID = ? order by CSubTID, PRID', cityId)) {
    const k = Number(r.CSubTID);
    if (!markups.has(k)) markups.set(k, []);
    markups.get(k)!.push({ prid: Number(r.PRID), markup: Number(r.Markup) });
  }
  const core = new Map<string, Set<number>>();
  for (const r of all('select CSubTID, PRID, Markup from corematerialmarkups where CityID = ?', cityId)) {
    const k = `${r.CSubTID}|${r.PRID}`;
    if (!core.has(k)) core.set(k, new Set());
    core.get(k)!.add(Number(r.Markup));
  }
  const sizes = new Map<number, number[][]>();
  for (const r of all('select CSubTID, Width, Height, Depth from cabinetsubtypesizes order by CSubTID, Width, Height, Depth')) {
    const k = Number(r.CSubTID);
    if (!sizes.has(k)) sizes.set(k, []);
    sizes.get(k)!.push([Number(r.Width), Number(r.Height), Number(r.Depth)]);
  }

  const fate = new Map<number, { fate: Fate; rule: string; detail: string; sizing?: ModuleSizing }>();
  const set = (m: Row, f: Fate, rule: string, detail: string, decision: Decision) => { fate.set(Number(m.CSubTID), { fate: f, rule, detail }); add(rule, 'module', m.CSubTID, m.Name, decision, detail); };
  const P = Object.fromEntries(RULES.map((r) => [r.code, r.params ?? {}])) as Record<string, Record<string, any>>;
  const candidates: Row[] = [];
  for (const m of modules) {
    check('nx.disabled');
    if (Number(m.IsEnabled) !== 1) { set(m, 'leave-out', 'nx.disabled', 'disabled in Nucleus', 'leave-out'); continue; }
    check('nx.ended');
    const end = String(m.EndDate ?? '').slice(0, 10);
    if (end && end <= day) { set(m, 'leave-out', 'nx.ended', `ended ${end}`, 'leave-out'); continue; }
    check('nx.brand');
    const brands = String(m.Brands ?? '');
    if (!brands) { set(m, 'hold', 'nx.none', 'no brand', 'hold'); continue; }
    if (!brands.split('|').includes(brand)) {
      set(m, 'later', 'nx.brand', brands === 'DC' ? 'DesignCafe: folds in as a brand layer' : `brands ${brands}`, 'later');
      continue;
    }
    candidates.push(m);
  }

  // markups first: a module's usable markups decide which of its twins is kept and whether it is priced
  const usable = new Map<number, { prid: number; markup: number }[]>();
  for (const m of candidates) {
    const id = Number(m.CSubTID), ok: { prid: number; markup: number }[] = [];
    for (const x of markups.get(id) ?? []) {
      const pname = products.get(x.prid)?.Name ?? x.prid, key = `${id}/${x.prid}`;
      check('nx.markup.product');
      if (!ours(x.prid)) { add('nx.markup.product', 'markup', key, `${m.Name} under ${pname}`, 'later', `product not enabled for ${brand}`); continue; }
      check('nx.markup.sentinel'); check('nx.markup.high'); check('nx.markup.low'); check('nx.markup.core');
      if (x.markup >= P['nx.markup.sentinel'].at_least) { add('nx.markup.sentinel', 'markup', key, `${m.Name} under ${pname}`, 'not-sold', `${fmt(x.markup)}: not sold in ${city.CityName}`); continue; }
      if (x.markup > P['nx.markup.high'].above) { add('nx.markup.high', 'markup', key, `${m.Name} under ${pname}`, 'hold', `markup ${fmt(x.markup)}`); continue; }
      if (x.markup < P['nx.markup.low'].below) { add('nx.markup.low', 'markup', key, `${m.Name} under ${pname}`, 'hold', `markup ${fmt(x.markup)}`); continue; }
      const c = core.get(`${id}|${x.prid}`);
      if (c && (c.size !== 1 || !c.has(x.markup))) { add('nx.markup.core', 'markup', key, `${m.Name} under ${pname}`, 'hold', `finish ${fmt(x.markup)}, core ${[...c].map(fmt).join(', ')}`); continue; }
      ok.push(x);
    }
    usable.set(id, ok);
    check('nx.markup.by-product');
    const distinct = [...new Set(ok.map((x) => x.markup))].sort((a, b) => a - b);
    if (distinct.length > 1) add('nx.markup.by-product', 'module', id, m.Name, 'keep', `${fmt(distinct[0])} to ${fmt(distinct.at(-1)!)} under ${ok.length} products`);
  }

  // nx.dup-name: one module per name; the one with a construction and a markup, edited last, is kept
  const byName = new Map<string, Row[]>();
  for (const m of candidates) { const k = String(m.Name).trim().toLowerCase(); byName.set(k, [...(byName.get(k) ?? []), m]); }
  const merged = new Set<number>();
  for (const group of byName.values()) {
    check('nx.dup-name', group.length);
    if (group.length < 2) continue;
    const score = (m: Row) => [panels.has(Number(m.CCTID)) ? 1 : 0, usable.get(Number(m.CSubTID))?.length ? 1 : 0, String(m.ModifiedDate ?? ''), Number(m.CSubTID)];
    const sorted = [...group].sort((a, b) => { const x = score(a), y = score(b); for (let i = 0; i < x.length; i++) if (x[i] !== y[i]) return x[i] < y[i] ? 1 : -1; return 0; });
    for (const m of sorted.slice(1)) { merged.add(Number(m.CSubTID)); set(m, 'merge', 'nx.dup-name', `alias of ${sorted[0].Name} (${sorted[0].CSubTID})`, 'merge'); }
  }

  // sizing, construction and price for the rest
  const sizingStats = { modules: 0, listed: 0, rows: 0, buildable: 0, byKind: {} as Record<string, number> };
  for (const m of candidates) {
    const id = Number(m.CSubTID);
    if (merged.has(id)) continue;
    const dim = (lo: string, hi: string, allow: string, step: string) => ({ min: num(m[lo]), max: num(m[hi]), allow: Number(m[allow]) === 1, step: num(m[step]) });
    const listed = sizes.get(id) ?? [];
    const s = moduleSizing({ W: dim('MinWidth', 'MaxWidth', 'AllowNonStdWidth', 'NSWidthStep'), H: dim('MinHeight', 'MaxHeight', 'AllowNonStdHeight', 'NSHeightStep'), D: dim('MinDepth', 'MaxDepth', 'AllowNonStdDepth', 'NSDepthStep') }, listed);
    for (const r of s.rules) if (r !== 'nx.size.none') { check(r); add(r, 'size', id, m.Name, r === 'nx.size.compress' ? 'compress' : r === 'nx.size.combos' || r === 'nx.size.outside' ? 'keep' : 'derive', describe(s)); }
    check('nx.size.none');
    if (s.rules.includes('nx.size.none')) { set(m, 'leave-out', 'nx.size.none', 'no listed size and no other allowed', 'leave-out'); continue; }
    sizingStats.modules++;
    sizingStats.listed += listed.length;
    sizingStats.rows += rowsOf(s);
    sizingStats.buildable += sizeCount(s);
    for (const k of ['W', 'H', 'D'] as const) sizingStats.byKind[`${k} ${s[k].kind}`] = (sizingStats.byKind[`${k} ${s[k].kind}`] ?? 0) + 1;
    check('nx.construction.empty');
    let f: Fate = 'in', rule = '', detail = '';
    if (!panels.has(Number(m.CCTID))) {
      if (hwCct.has(Number(m.CCTID))) add('nx.construction.empty', 'module', id, m.Name, 'keep', `construction ${m.CCTID} has hardware only: a kit`);
      else { f = 'hold'; rule = 'nx.construction.empty'; detail = `construction ${m.CCTID} has no panels and no hardware`; }
    }
    check('nx.markup.missing');
    if (f === 'in' && !usable.get(id)?.length) {
      f = 'hold'; rule = 'nx.markup.missing';
      detail = markups.get(id)?.length ? `no usable markup in ${city.CityName}` : `no markup in ${city.CityName}`;
    }
    if (f === 'hold') add(rule, 'module', id, m.Name, 'hold', detail);
    fate.set(id, { fate: f, rule: rule || 'in', detail, sizing: s });
  }
  const inScope = [...fate].filter(([, v]) => v.fate === 'in' || v.fate === 'hold').map(([k]) => k);
  const inSet = new Set(inScope);
  const cct = new Set(modules.filter((m) => inSet.has(Number(m.CSubTID))).map((m) => Number(m.CCTID)));

  // nx.size.std-flag: the finish and design flag is reported, not read as a limit
  for (const f of all('select FTID, Name, AppToNonStdSize, IsEnabled from finishtypes where IsEnabled = 1')) {
    check('nx.size.std-flag');
    if (Number(f.AppToNonStdSize) === 0) add('nx.size.std-flag', 'finish', f.FTID, f.Name, 'keep', 'flag off; every size kept');
  }

  // prices: an enabled input with no price, or a placeholder one
  const holders = new Set<number>(P['nx.price.placeholder'].values);
  const used = {
    board: new Set([...all('select CSubTID, CMID from modulecores').filter((r) => inSet.has(Number(r.CSubTID))).map((r) => Number(r.CMID)),
      ...all('select CCTID, CMID from cabinetconstructiontypeassemblies where CMID is not null').filter((r) => cct.has(Number(r.CCTID))).map((r) => Number(r.CMID))]),
    series: new Set(all('select CSubTID, FTSID from cabinetfinishseriestypes').filter((r) => inSet.has(Number(r.CSubTID))).map((r) => Number(r.FTSID))),
    hardware: new Set<number>(),
    kits: new Set<number>(),
  };
  // hardware a HomeLane module uses: its construction's and its shutters', and the parts of any kit among them
  const sts = new Set(modules.filter((m) => inSet.has(Number(m.CSubTID))).map((m) => Number(m.STSID)));
  for (const r of [...all('select CCTID, HID from cabinetconstructiontypehardwares'), ...all('select CCTID, HID from cabinetconstructiontypehardwareassemblies')]) if (cct.has(Number(r.CCTID))) used.hardware.add(Number(r.HID));
  for (const r of all('select STSID, HID from shuttersubtypehardware')) if (sts.has(Number(r.STSID))) used.hardware.add(Number(r.HID));
  const kitRows = all(`select ParentID, HID from subassemblies where ParentType = 'Hardware Group'`);
  for (const r of kitRows) if (used.hardware.has(Number(r.ParentID))) used.kits.add(Number(r.ParentID));
  for (const r of kitRows) if (used.kits.has(Number(r.ParentID))) used.hardware.add(Number(r.HID));
  const allKits = new Set(kitRows.map((r) => Number(r.ParentID)));
  const inputs: { kind: string; rows: Row[]; id: string; price: Map<string, number>; use?: (r: Row) => boolean }[] = [
    { kind: 'board', rows: all('select CMRID, CMID, Color, Thickness from corematerialrates where IsEnabled = 1'), id: 'CMRID', price: prices(all, 'corematerialprices', 'CMRID'), use: (r) => used.board.has(Number(r.CMID)) },
    { kind: 'shade', rows: all('select FTSSID, FTSID, Name from finishtypeseriesshades where IsEnabled = 1'), id: 'FTSSID', price: prices(all, 'variantprices', 'FTSSID'), use: (r) => used.series.has(Number(r.FTSID)) },
    { kind: 'hardware', rows: all('select HID, Name from hardwares where IsEnabled = 1').filter((r) => !allKits.has(Number(r.HID))), id: 'HID', price: prices(all, 'hardwareprices', 'HID'), use: (r) => used.hardware.has(Number(r.HID)) },
    { kind: 'handle', rows: all('select HandleID, Name from handles where coalesce(IsDiscontinued, 0) = 0'), id: 'HandleID', price: prices(all, 'handleprices', 'HandleID') },
    { kind: 'edge band', rows: all('select EBID, EBName as Name from edgebandings where IsEnabled = 1'), id: 'EBID', price: prices(all, 'edgebandprices', 'EBID') },
    { kind: 'glass', rows: all('select GId, Name from glasses'), id: 'GId', price: prices(all, 'glassprices', 'GID') },
    { kind: 'leg', rows: all('select LegID, Name from legs where IsEnabled = 1'), id: 'LegID', price: prices(all, 'legprices', 'LegID') },
  ];
  for (const x of inputs) {
    for (const r of x.rows) {
      const id = String(r[x.id]), p = x.price.get(id);
      const name = r.Name ?? [r.CMID, r.Color, r.Thickness].filter(Boolean).join(' ');
      check('nx.price.placeholder'); check('nx.price.missing');
      const placeholder = p !== undefined && holders.has(p);
      if (p !== undefined && !placeholder) continue;
      if (placeholder) add('nx.price.placeholder', x.kind, id, name, 'hold', `price ${p}: treated as no price`);
      const use = x.use ? x.use(r) : null;
      add('nx.price.missing', x.kind, id, name, use === false ? 'leave-out' : 'hold',
        use === null ? 'use not traced yet' : use ? 'a HomeLane module uses it: its options wait' : 'no HomeLane module uses it');
    }
  }

  // shades: one shade stored many times
  const shades = all('select s.FTSSID, s.Name, s.Make, s.MfgCode, s.RefFTSSID, f.FTID from finishtypeseriesshades s left join finishtypeseries f on f.FTSID = s.FTSID where s.IsEnabled = 1 order by s.FTSSID');
  const parent = new Map<string, string>();
  const find = (x: string): string => { let r = x; while (parent.get(r) !== r) r = parent.get(r)!; parent.set(x, r); return r; };
  const how = new Map<string, string>();
  const join = (a: string, b: string, why: string) => { const ra = find(a), rb = find(b); if (ra === rb) return; const [lo, hi] = Number(ra) < Number(rb) ? [ra, rb] : [rb, ra]; parent.set(hi, lo); how.set(hi, why); };
  for (const s of shades) parent.set(String(s.FTSSID), String(s.FTSSID));
  // a maker's code decides: two codes are two shades (gloss and matte of one colour have one name and two codes). A
  // row with no code is the coded row of its name, maker and finish when there is just one, else the other uncoded ones.
  const firstBy = new Map<string, string>(), coded = new Map<string, Set<string>>();
  // a code is a maker's: with no maker it is only read within its own finish type
  const codeOf = (s: Row) => { const c = norm(s.MfgCode) && !/^[-0]$/.test(String(s.MfgCode).trim()) ? norm(s.MfgCode) : ''; return !c ? '' : norm(s.Make) ? `${norm(s.Make)}|${c}` : `${s.FTID}||${c}`; };
  for (const s of shades) {
    const code = codeOf(s), k = `${s.FTID}|${norm(s.Make)}|${norm(s.Name)}`;
    if (code) coded.set(k, new Set([...(coded.get(k) ?? []), code]));
  }
  for (const s of shades) {
    const id = String(s.FTSSID), make = norm(s.Make), code = codeOf(s), nk = `${s.FTID}|${make}|${norm(s.Name)}`;
    check('nx.shade.same');
    const keys: [string, string][] = [];
    if (code) keys.push([`code:${code}`, make ? `same maker's code ${s.MfgCode}` : `same code ${s.MfgCode} in the same finish type, no maker`]);
    else if (coded.get(nk)?.size === 1) keys.push([`code:${[...coded.get(nk)!][0]}`, 'no code of its own: the one coded shade of its name, maker and finish']);
    else keys.push([`name:${nk}`, 'same name, maker and finish, neither with a code']);
    for (const [k, why] of keys) { const at = firstBy.get(k); if (at) join(at, id, why); else firstBy.set(k, id); }
    if (s.RefFTSSID && parent.has(String(s.RefFTSSID))) join(String(s.RefFTSSID), id, "Nucleus's own link to the shade it copies");
    check('nx.shade.no-maker');
    if (!make) add('nx.shade.no-maker', 'shade', id, s.Name, 'agent', 'no maker: for the Librarian');
  }
  const roots = new Set<string>();
  for (const s of shades) {
    const id = String(s.FTSSID), r = find(id);
    roots.add(r);
    if (r !== id) add('nx.shade.same', 'shade', id, s.Name, 'merge', `same as ${r}: ${how.get(id) ?? 'through another copy'}`);
  }

  // hardware: placeholders and no maker
  for (const h of all('select HID, Name, Make from hardwares where IsEnabled = 1')) {
    if (allKits.has(Number(h.HID))) continue;
    check('nx.hardware.dummy');
    if (/dummy/i.test(`${h.Name} ${h.Make}`)) { add('nx.hardware.dummy', 'hardware', h.HID, h.Name, 'leave-out', 'named Dummy'); continue; }
    check('nx.hardware.no-maker');
    if (!norm(h.Make)) add('nx.hardware.no-maker', 'hardware', h.HID, h.Name, 'agent', 'no maker: for the Librarian');
  }
  db.close();

  // write decisions.sqlite beside the stage, and its summary
  const tally = new Map<string, RuleTally>(RULES.map((r) => [r.code, { checked: checked.get(r.code) ?? 0, cases: 0, byDecision: {} }]));
  for (const c of cases) {
    const t = tally.get(c.rule) ?? (tally.set(c.rule, { checked: 0, cases: 0, byDecision: {} }), tally.get(c.rule)!);
    t.cases++; t.byDecision[c.decision] = (t.byDecision[c.decision] ?? 0) + 1;
  }
  const fates = { in: 0, later: 0, 'leave-out': 0, merge: 0, hold: 0 } as Record<Fate, number>;
  for (const v of fate.values()) fates[v.fate]++;
  const result: RunResult = {
    id: manifest.id, city: { id: cityId, name: String(city.CityName) }, brand,
    rules: RULES.map((r) => ({ ...r, ...tally.get(r.code)! })),
    modules: fates, sizing: sizingStats, shades: { enabled: shades.length, shades: roots.size },
    hash: crypto.createHash('sha1').update(JSON.stringify([cases, [...fate].sort((a, b) => a[0] - b[0])])).digest('hex'),
    seconds: Math.round((performance.now() - t0) / 100) / 10,
  };
  const tmp = path.join(stageDir, 'decisions.tmp.sqlite');
  fs.rmSync(tmp, { force: true });
  const out = new DatabaseSync(tmp);
  out.exec(`pragma journal_mode = off;
    create table rule (code text primary key, title, decides, basis, params, checked integer, cases integer);
    create table cases (rule, kind, id, name, decision, detail);
    create table module (id integer primary key, name, fate, rule, detail, sizing);
    create index ix_cases on cases (rule, kind, id);`);
  out.exec('begin');
  const ins = out.prepare('insert into rule values (?, ?, ?, ?, ?, ?, ?)');
  for (const r of result.rules) ins.run(r.code, r.title, r.decides, r.basis, JSON.stringify(r.params ?? {}), r.checked, r.cases);
  const insC = out.prepare('insert into cases values (?, ?, ?, ?, ?, ?)');
  for (const c of cases) insC.run(c.rule, c.kind, c.id, c.name, c.decision, c.detail);
  const names = new Map(modules.map((m) => [Number(m.CSubTID), String(m.Name)]));
  const insM = out.prepare('insert into module values (?, ?, ?, ?, ?, ?)');
  for (const [id, v] of fate) insM.run(id, names.get(id) ?? '', v.fate, v.rule, v.detail, v.sizing ? JSON.stringify(v.sizing) : null);
  out.exec('commit');
  out.close();
  fs.renameSync(tmp, path.join(stageDir, 'decisions.sqlite'));
  fs.writeFileSync(path.join(stageDir, 'decisions.md'), summary(result));
  fs.writeFileSync(path.join(stageDir, 'decisions.json'), JSON.stringify(result, null, 2));
  return result;
}

const num = (x: unknown) => (x === null || x === undefined || x === '' ? null : Number(x));

function prices(all: (sql: string) => Row[], table: string, key: string): Map<string, number> {
  return new Map(all(`select ${key} as k, BasePrice as p from ${table}`).map((r) => [String(r.k), Number(r.p)]));
}

/** The rows V2 keeps for a sizing: one for each grid, each listed or extra size, each kept combination. */
function rowsOf(s: ModuleSizing): number {
  let n = 0;
  for (const k of ['W', 'H', 'D'] as const) { const d = s[k]; n += d.kind === 'grid' ? 1 + d.extra.length : d.kind === 'list' ? d.values.length : 0; }
  return n + (s.combos?.length ?? 0);
}

function describe(s: ModuleSizing): string {
  const d = (k: 'W' | 'H' | 'D') => {
    const x = s[k];
    if (x.kind === 'none') return `${k} none`;
    if (x.kind === 'list') return `${k} ${x.values.length > 4 ? `${x.values.length} sizes` : x.values.join('/')}`;
    return `${k} ${x.min}-${x.max} at ${x.step}${x.extra.length ? ` +${x.extra.length}` : ''}`;
  };
  return `${d('W')}, ${d('H')}, ${d('D')}${s.combos ? `, ${s.combos.length} combinations` : ''}`;
}

function summary(r: RunResult): string {
  const lines = [
    `# Nucleus ingest: the rules on ${r.id}`, '',
    `HomeLane scope (${r.brand}), markups in ${r.city.name}. ${r.seconds} s.`, '',
    '| Module fate | Modules |', '|---|---|',
    ...Object.entries(r.modules).map(([k, v]) => `| ${k} | ${v} |`), '',
    `Sizing: ${r.sizing.modules} modules; ${r.sizing.listed} listed sizes in Nucleus, ${r.sizing.rows} rows in V2; ${r.sizing.buildable} sizes can be built.`, '',
    `Shades: ${r.shades.enabled} enabled rows, ${r.shades.shades} shades.`, '',
    '| Rule | Title | Checked | Cases | Decisions |', '|---|---|---|---|---|',
    ...r.rules.map((x) => `| ${x.code} | ${x.title} | ${x.checked} | ${x.cases} | ${Object.entries(x.byDecision).map(([k, v]) => `${k} ${v}`).join(', ')} |`),
  ];
  return lines.join('\n') + '\n';
}
