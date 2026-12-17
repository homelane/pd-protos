// Stage S1 (PD, 8 Nov 2026): every row of an SAP extract decided by a rule, never fixed by hand, as Nucleus's dumps are
// (docs/nucleus-ingest.md, decision 6). Out of it come SAP's materials as V2 reads them (a code, a name, a kind, a unit,
// live or not) and one buying price for each, in rupees for one base unit, at Bangalore's modular factories, with the rule
// that chose it. What a rule leaves out is a case, listed with its row.
import type { DatabaseSync } from 'node:sqlite';
import { sapCode, sapDate, sapNumber } from './read.ts';

/** The rules, as the plan and its report name them. Those marked PD's are defaults until he decides. */
export const SAP_RULES: { code: string; title: string; decides: string; pds?: boolean }[] = [
  { code: 'sap.private', title: 'Nothing private', decides: 'a column named like a bank detail, a tax or identity number or a secret is never loaded' },
  { code: 'sap.code.blank', title: 'No material number', decides: 'the row is left out' },
  { code: 'sap.code.form', title: 'Not one material number', decides: 'a code naming several materials (a board and its laminate) is kept as written; the crosswalk reads each code in it' },
  { code: 'sap.code.dup', title: 'A material twice', decides: "the row at the reference plant wins, else the first; the others are listed" },
  { code: 'sap.deleted', title: 'Flagged for deletion', decides: 'not live: no price is taken from it' },
  { code: 'sap.blocked', title: 'Blocked', decides: 'a material status (blocked for purchasing) makes it not live: no price is taken from it' },
  { code: 'sap.kind', title: 'What it is', decides: 'by its material type: ROH and HALB a part (priced into V2\'s costs), FERT a module made here, HAWA a traded good, anything else kept and not priced' },
  { code: 'sap.unit', title: 'Its unit', decides: "SAP's unit read as V2's (EA, NOS, PC: piece; M, MTR: m; FT2, SFT: sq ft; ...); one V2 doesn't know is kept as SAP writes it and its price is not converted" },
  { code: 'sap.price.zero', title: 'No price', decides: 'a price of 0 or less is no price' },
  { code: 'sap.price.currency', title: 'Rupees', decides: 'a price in another currency is listed, not converted; one with no currency is read as rupees, said so' },
  { code: 'sap.price.validity', title: 'Valid on the day', decides: 'an info record not valid on the extract\'s date is not used' },
  { code: 'sap.price.plant', title: 'The reference plants', decides: "only prices at Bangalore's modular factories (MA Interiors and Avayukta: PD, 8 Nov 2026) cost V2; where both price a material, the lower, said so; another plant's are kept for the cities later; with no plant code given, a price with none is read as Bangalore's, said so", pds: true },
  { code: 'sap.price.custom', title: 'The custom factory', decides: "a price at the custom factory's plant (DC Factory, custom work for all India: PD, 8 Nov 2026) never costs a modular part and is never read as a city's; kept for custom work" },
  { code: 'sap.price.per', title: 'Per one base unit', decides: "a price per its price unit (per 100, per 1,000) and per its order unit, converted to one base unit by the material's own units; one with no conversion is listed" },
  { code: 'sap.price.basis', title: 'Which price', decides: 'the moving average price (what stock is valued at: what HomeLane paid) where SAP has one, else the info record\'s, else the standard price', pds: true },
  { code: 'sap.price.vendors', title: 'Several vendors', decides: "of several valid info records, the lowest net price", pds: true },
];

export interface SapConfig {
  /** Bangalore's modular factories' plants, as SAP codes them (MA Interiors, Avayukta); null reads a price with no plant as theirs */
  plant: string | string[] | null;
  /** the custom factory's plants (DC Factory): kept apart, never a city's */
  custom?: string[];
  /** the extract's date: an info record is used only when valid on it */
  as_of: string;
  /** the order of the prices tried (rule sap.price.basis) */
  basis?: ('moving average' | 'info record' | 'standard')[];
}
export type MaterialKind = 'part' | 'module' | 'traded' | 'other';
export interface Material { code: string; name: string; type: string; kind: MaterialKind; group: string; unit: string; sap_unit: string; hsn: string | null; plant: string | null; state: 'live' | 'deleted' | 'blocked'; status: string | null; source: string }
export interface Price { code: string; value: number; unit: string; basis: 'moving average' | 'info record' | 'standard'; vendor: string | null; plant: string | null; valid: string | null; source: string; assumed: string[]; others: number }
export interface Case { rule: string; code: string; detail: string; source: string }

/** SAP's unit of measure as V2's (rule sap.unit). */
export const UNIT: Record<string, string> = {
  EA: 'piece', NOS: 'piece', NO: 'piece', PC: 'piece', PCS: 'piece', ST: 'piece', STK: 'piece', EACH: 'piece', PIECE: 'piece',
  SET: 'set', SETS: 'set', PAA: 'pair', PR: 'pair', PAIR: 'pair', M: 'm', MTR: 'm', MTRS: 'm', RM: 'm', RMT: 'm', METRE: 'm',
  FT2: 'sqft', SFT: 'sqft', SQF: 'sqft', SQFT: 'sqft', M2: 'sqm', SQM: 'sqm', RFT: 'rft', FT: 'rft', KG: 'kg', L: 'l', LTR: 'l',
  SHT: 'sheet', SHEET: 'sheet', ROL: 'roll', ROLL: 'roll', BOX: 'box', CAR: 'box', MM: 'mm',
};
const KIND: Record<string, MaterialKind> = { ROH: 'part', HALB: 'part', FERT: 'module', HAWA: 'traded' };
/** SAP's unit as written, tidied: HomeLane's SAP writes NO(S), SET(S), MTR(S) */
export const tidyUnit = (u: string | undefined) => String(u ?? '').trim().toUpperCase().replace(/\(S\)$/, '');
const unitOf = (u: string) => UNIT[tidyUnit(u)] ?? (u.trim() || 'piece');

/** a staged row: SAP's fields as written, and where it came from (its line a number, only ever written out) */
type Row = Record<string, string>;
const src = (r: Row) => `${r.file}:${r.line}`;

/** The materials and their prices, as the rules decide them. */
export function decide(db: DatabaseSync, cfg: SapConfig): { materials: Map<string, Material>; prices: Map<string, Price>; cases: Case[]; other_plants: Map<string, Price[]>; custom: Map<string, Price[]> } {
  const all = (sql: string) => db.prepare(sql).all() as Row[];
  const cases: Case[] = [];
  const no = (rule: string, r: Row, code: string, detail: string) => cases.push({ rule, code, detail, source: src(r) });
  const materials = new Map<string, Material>();
  const ref = [cfg.plant ?? []].flat(), custom = new Set(cfg.custom ?? []);
  const atPlant = (w: string) => !ref.length || !w || ref.includes(w);

  // the master, then what a price file says of a material the master doesn't hold (a price list carries its name and unit)
  const masterRows = [...all('select * from materials order by file, line'), ...all('select file, line, MATNR, MAKTX, MEINS, WERKS from prices order by file, line').map((r): Row => ({ ...r, from_price: '1' }))];
  for (const r of masterRows) {
    const code = sapCode(r.MATNR);
    if (!code) { if (!r.from_price) no('sap.code.blank', r, '', r.MAKTX || 'no material number'); continue; }
    const had = materials.get(code);
    if (had) {
      if (r.from_price) continue;
      if (ref.includes(r.WERKS) && !ref.includes(had.plant ?? '')) { /* the reference plant's wins */ } else { no('sap.code.dup', r, code, `also at ${had.source}; that one kept`); continue; }
    }
    if (/[\s+,/]/.test(code)) no('sap.code.form', r, code, 'several material numbers in one code: kept as written');
    const deleted = /^x$/i.test(r.LVORM ?? ''), status = (r.MSTAE ?? '').trim() || null;
    const sapUnit = tidyUnit(r.MEINS);
    if (sapUnit && !UNIT[sapUnit]) no('sap.unit', r, code, `unit ${sapUnit} is not one V2 reads: kept as written, its price not converted`);
    const type = (r.MTART ?? '').trim().toUpperCase();
    materials.set(code, {
      code, name: (r.MAKTX ?? '').trim(), type, kind: KIND[type] ?? (type ? 'other' : 'part'), group: (r.MATKL ?? '').trim(), unit: unitOf(sapUnit), sap_unit: sapUnit,
      hsn: /^\d{4}(\d{2}){0,2}$/.test((r.STEUC ?? '').trim()) ? r.STEUC.trim() : null, plant: (r.WERKS ?? '').trim() || null,
      state: deleted ? 'deleted' : status ? 'blocked' : 'live', status, source: src(r),
    });
    if (deleted) no('sap.deleted', r, code, 'flagged for deletion: no price taken');
    else if (status) no('sap.blocked', r, code, `material status ${status}: no price taken`);
    if (type && !KIND[type]) no('sap.kind', r, code, `material type ${type}: kept, not priced`);
  }

  // units: how many base units one alternative unit holds
  const per = new Map<string, number>();
  for (const r of all('select * from units')) { const z = sapNumber(r.UMREZ), n = sapNumber(r.UMREN) || 1; if (z) per.set(`${sapCode(r.MATNR)}|${tidyUnit(r.MEINH)}`, z / n); }
  const toBase = (code: string, m: Material | undefined, priceUnit: string | undefined) => {
    const u = tidyUnit(priceUnit);
    if (!u || !m || u === m.sap_unit || unitOf(u) === m.unit) return 1;
    return per.get(`${code}|${u}`) ?? null;
  };

  // every candidate price for a material
  const cands = new Map<string, Price[]>(), other_plants = new Map<string, Price[]>(), customs = new Map<string, Price[]>();
  const put = (p: Price, plant: string) => { const to = custom.has(plant) ? customs : atPlant(plant) ? cands : other_plants; to.set(p.code, [...(to.get(p.code) ?? []), p]); };
  const priced = (r: Row, code: string, raw: string | undefined, unitPer: string | undefined, basis: Price['basis']): Price | null => {
    const m = materials.get(code);
    if (!m || m.state !== 'live') return null;
    const v = sapNumber(raw);
    if (v == null) return null;
    if (v <= 0) { no('sap.price.zero', r, code, `${basis} ${raw}`); return null; }
    const assumed: string[] = [];
    const cur = (r.WAERS ?? '').trim().toUpperCase();
    if (cur && cur !== 'INR') { no('sap.price.currency', r, code, `in ${cur}: listed, not converted`); return null; }
    if (!cur) assumed.push('no currency: read as rupees');
    const k = toBase(code, m, unitPer);
    if (k == null) { no('sap.price.per', r, code, `priced per ${unitPer}, with no conversion to its base unit ${m.sap_unit || m.unit}`); return null; }
    const each = sapNumber(r.PEINH) || 1;
    if (!(r.WERKS ?? '').trim() && !ref.length) assumed.push('no plant: read as Bangalore\'s');
    return { code, value: v / each / k, unit: m.unit, basis, vendor: (r.LIFNR ?? '').trim() || null, plant: (r.WERKS ?? '').trim() || null, valid: null, source: src(r), assumed, others: 0 };
  };
  for (const r of all('select * from prices order by file, line')) {
    const code = sapCode(r.MATNR);
    if (!code) continue;
    const from = sapDate(r.DATAB), to = sapDate(r.DATBI);
    if ((from && from > cfg.as_of) || (to && to < cfg.as_of)) { no('sap.price.validity', r, code, `valid ${from ?? '…'} to ${to ?? '…'}, not on ${cfg.as_of}`); continue; }
    const p = priced(r, code, r.NETPR, r.BPRME, 'info record');
    if (p) { p.valid = from || to ? `${from ?? '…'} to ${to ?? '…'}` : null; put(p, (r.WERKS ?? '').trim()); }
  }
  for (const r of all('select * from valuation order by file, line')) {
    const code = sapCode(r.MATNR);
    if (!code) continue;
    const ctl = (r.VPRSV ?? '').trim().toUpperCase();
    const mov = ctl !== 'S' ? priced(r, code, r.VERPR, undefined, 'moving average') : null;
    const std = ctl !== 'V' ? priced(r, code, r.STPRS, undefined, 'standard') : null;
    for (const p of [mov, std]) if (p) put(p, (r.WERKS ?? '').trim());
  }
  for (const [code, ps] of other_plants) cases.push({ rule: 'sap.price.plant', code, detail: `${ps.length} price${ps.length > 1 ? 's' : ''} at ${[...new Set(ps.map((p) => p.plant))].join(', ')}: kept for the cities later`, source: ps[0].source });
  for (const [code, ps] of customs) cases.push({ rule: 'sap.price.custom', code, detail: `${ps.length} price${ps.length > 1 ? 's' : ''} at the custom factory (${[...new Set(ps.map((p) => p.plant))].join(', ')}): kept for custom work`, source: ps[0].source });

  // one price for each: the basis first in order, then the lowest of several vendors
  const order = cfg.basis ?? ['moving average', 'info record', 'standard'];
  const prices = new Map<string, Price>();
  for (const [code, ps] of cands) {
    const b = order.find((x) => ps.some((p) => p.basis === x));
    if (!b) continue;
    const of = ps.filter((p) => p.basis === b).sort((x, y) => x.value - y.value);
    prices.set(code, { ...of[0], others: ps.length - 1 });
    const at = [...new Set(of.map((p) => p.plant).filter(Boolean))];
    if (at.length > 1) cases.push({ rule: 'sap.price.plant', code, detail: `${b} at ${at.length} Bangalore plants: the lower, ₹${of[0].value.toFixed(2)} (${of[0].plant}), of ₹${of[0].value.toFixed(2)} to ₹${of.at(-1)!.value.toFixed(2)}`, source: of[0].source });
    if (b === 'info record' && new Set(of.map((p) => p.vendor)).size > 1) cases.push({ rule: 'sap.price.vendors', code, detail: `${of.length} valid info records: the lowest, ₹${of[0].value.toFixed(2)} (${of[0].vendor ?? 'no vendor'}), of ₹${of[0].value.toFixed(2)} to ₹${of.at(-1)!.value.toFixed(2)}`, source: of[0].source });
  }
  return { materials, prices, cases, other_plants, custom: customs };
}
