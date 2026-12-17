// Factory outputs (phase 6): an item at a setting as the factory takes it, from the same engine that priced it. The cut
// list (every panel, its board, finish and banded edges; sheets; hardware; edge band), a DXF of every panel with its
// holes (V2's copy of v1's drilling, R12, mm, one layer per tool), and the SAP lines: each material the BOQ uses, with
// HomeLane's SAP material code where one is known. Codes come from two places only: the RM codes on HomeLane's own
// price list (data/costs, the like-for-like lines), and Nucleus's own ERP codes of hardware, matched by the maker's part
// number: from the dump's staged codes (.data/nucleus/erp-codes.json, written by npm run nucleus:sap, N6) where they are
// on this Mac, else the older hardware list in HLCatalog. A line with no code says so: it is the ERP mapper's to find,
// never guessed.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { configure, type Configured } from '@v2/engine';
import { cutListCsv, drillingDxf, type ParamValue, type VersionFull } from '@v2/geometry';
import { catalogue, type Store } from '@v2/store';

const ROOT = path.resolve(import.meta.dirname, '../../..');
const NUCLEUS_ERP = process.env.V2_NUCLEUS_ERP ?? path.join(os.homedir(), 'Downloads/HLCatalog/Catalogue Awareness AI - Base Data/Nucleus Dump AI/ERP_SKU_Hardware.csv');
const NUCLEUS_CODES = process.env.V2_NUCLEUS_CODES ?? path.join(ROOT, '.data/nucleus/erp-codes.json');
const UOM: Record<string, string> = { 'sq ft': 'SFT', sqft: 'SFT', m: 'M', piece: 'EA', set: 'SET', pair: 'PR', m3: 'M3', 'no.': 'EA' };

let rm: Map<string, { codes: string[]; from: string }> | null = null;
/** The RM codes on HomeLane's own price list, by the cost key each like-for-like line set. */
function rmCodes() {
  if (rm) return rm;
  rm = new Map();
  const f = path.join(ROOT, 'data/costs/hl-rm-2026-02.json');
  if (fs.existsSync(f)) {
    const j = JSON.parse(fs.readFileSync(f, 'utf8')) as { maps?: { key: string; from: string; like_for_like?: boolean }[] };
    for (const m of j.maps ?? []) { const codes = [...new Set(m.from.match(/RM\d{8,12}/g) ?? [])]; if (codes.length && m.like_for_like) rm.set(m.key, { codes, from: m.from }); }
  }
  return rm;
}
let erp: { id: string; name: string; uom: string; part_no?: string | null }[] | null = null;
/** Nucleus's ERP codes of hardware: the dump's staged codes, else the older list (both read only). */
function nucleusHardware() {
  if (erp) return erp;
  erp = [];
  if (fs.existsSync(NUCLEUS_CODES)) {
    const codes = JSON.parse(fs.readFileSync(NUCLEUS_CODES, 'utf8')) as { codes: { code: string; kind: string; name: string; part_no: string | null; uom: string | null }[] };
    erp = codes.codes.filter((c) => c.kind === 'hardware').map((c) => ({ id: c.code, name: c.part_no ? `${c.name} (${c.part_no})` : c.name, uom: c.uom ?? '', part_no: c.part_no }));
    return erp;
  }
  if (!fs.existsSync(NUCLEUS_ERP)) return erp;
  const lines = fs.readFileSync(NUCLEUS_ERP, 'utf8').split(/\r?\n/).filter(Boolean);
  for (const l of lines.slice(1)) { const c = [...l.matchAll(/"((?:[^"]|"")*)"/g)].map((m) => m[1]); if (c.length >= 6) erp.push({ id: c[3], name: c[4], uom: c[5] }); }
  return erp;
}

export interface NucleusErpCode { code: string; kind: 'hardware' | 'board' | 'edge band' | 'handle' | 'leg'; nucleus: number; name: string; make: string | null; part_no: string | null; uom: string | null }
let codesAll: NucleusErpCode[] | null = null;
/** Every SAP material code the dump keeps (N6): a part by its kind and Nucleus's own id; none where it isn't on this Mac. */
export function nucleusErpCodes(): NucleusErpCode[] {
  if (!codesAll) codesAll = fs.existsSync(NUCLEUS_CODES) ? (JSON.parse(fs.readFileSync(NUCLEUS_CODES, 'utf8')).codes ?? []) : [];
  return codesAll!;
}

let classes: Record<string, { codes: string[]; from: string }> | null = null;
/** V2's generic keys as Nucleus's codes, from the dump's staged codes (N6), where they are on this Mac. */
function nucleusClasses() {
  if (classes) return classes;
  classes = fs.existsSync(NUCLEUS_CODES) ? (JSON.parse(fs.readFileSync(NUCLEUS_CODES, 'utf8')).classes ?? {}) : {};
  return classes!;
}

export interface SapLine { material: string | null; description: string; qty: number; uom: string; from: string; basis: string }

export function sapLines(c: Configured, v: VersionFull): SapLine[] {
  const codes = rmCodes(), hw = nucleusHardware(), out: SapLine[] = [];
  // a module priced by Nucleus's bill is made from V2's own costing's materials
  for (const l of (c.costed ?? c).boq.lines) {
    if (/^(labour|delivery|site)\./.test(l.key) || l.key.startsWith('item.')) continue;
    const r = codes.get(l.key);
    let material: string | null = r ? r.codes.join(' + ') : null, basis = r ? `HomeLane price list: ${r.from}` : '';
    if (!material && l.key.startsWith('hardware.')) {
      // the item's own hardware line for this part: its maker's part number in Nucleus's ERP list
      const part = (v.hardware ?? []).find((h) => l.key === `hardware.${h.component}` && h.part_no);
      const first = part?.part_no?.split('+')[0];
      const hit = first ? hw.find((x) => x.part_no === first) ?? hw.find((x) => x.name.includes(first)) : undefined;
      if (hit) { material = `Nucleus ${hit.id}`; basis = `Nucleus ERP hardware: ${hit.name}`; }
      else if (part) basis = `${part.hardware_code} ${part.model ?? ''} ${part.part_no ?? ''}: not in Nucleus's ERP list`.trim();
    }
    // a generic key (a dowel, the carcass board) as the part Nucleus uses for it (nx.sap.class, N6)
    const cls = !material ? nucleusClasses()[l.key] : undefined;
    if (cls) { material = cls.codes.join(' + '); basis = `Nucleus: ${cls.from}`; }
    out.push({ material, description: `${l.item}${l.part ? `, ${l.part}` : ''}`, qty: +l.qty.toFixed(3), uom: UOM[l.unit] ?? l.unit.toUpperCase(), from: l.key, basis: material ? basis : basis || 'no SAP code known: the ERP mapper\'s to find' });
  }
  // the same material on several lines is one SAP line
  const by = new Map<string, SapLine>();
  for (const s of out) { const k = `${s.material ?? s.from}|${s.uom}`; const x = by.get(k); if (x) x.qty = +(x.qty + s.qty).toFixed(3); else by.set(k, { ...s }); }
  return [...by.values()];
}

export async function factoryOf(store: Store, sku: string, o: { version?: string; params?: Record<string, ParamValue> } = {}) {
  const items = await store.items();
  const pub = (await store.db.query<{ version_id: string }>(`select version_id from publication where sku_id = $1`, [sku])).rows[0];
  const it = items.get(`${sku}|${o.version ?? pub?.version_id}`);
  if (!it) throw new Error(`no item ${sku}${o.version ? ` version ${o.version}` : ' live'}`);
  const v = await store.version((await store.latestId())!);
  const cat = await catalogue(store, { live: [it] });
  const c = await configure(it, { params: o.params ?? {} }, { ...cat.ctx(v), geometry: true });
  const cl = c.cutList, d = c.drilling;
  const title = `${it.code} ${Object.entries(o.params ?? {}).map(([k, x]) => `${k}=${x}`).join(' ')}`.trim();
  const sap = sapLines(c, it.version as VersionFull);
  return {
    code: it.code, version_id: it.version_id, settings: o.params ?? {}, made: !!cl,
    cut_list: cl ? { panels: cl.panels, boards: cl.boards.map((b) => ({ material: b.material, thickness: b.thickness, finish: b.finish, pieces: b.pieces, area_sqm: b.area_sqm, sheets: b.sheets, utilisation: b.utilisation })), hardware: cl.hardware, edge_band: cl.edge_band, totals: cl.totals, notes: cl.notes } : null,
    drilling: d ? { panels: d.panels.length, holes: d.panels.reduce((n, p) => n + p.ops.length, 0), issues: d.issues ?? [] } : null,
    sap: { lines: sap, coded: sap.filter((s) => s.material).length, of: sap.length },
    csv: cl ? cutListCsv(cl, title) : null,
    dxf: d ? drillingDxf(d, title) : null,
    // for the machine programs (taken out of the JSON by the caller)
    title, drilled: d ?? null,
  };
}
