// Stage N5: Nucleus's own bill for a module (PD, 6 Nov 2026: price is Nucleus's selling price). From the stage alone,
// a module at a size, under a product, in a city, for a configuration, gives the lines Nucleus's BOQ gives:
//   - each panel of its construction rows (N4) and each front of its shutter subtype, by the square foot of its core
//     (and, on a front, its two laminates), the core picked as Nucleus picks it (panelcoreselection, newest rule first);
//   - its edge band, the panel's whole perimeter in metres (a back has none);
//   - its hardware: the construction's kit, expanded to its parts; its legs; each hinged front's hinges (Nucleus's hinge
//     rule is lost from its documents, so V2's own count) with five screws a hinge; each handled front's handle and two
//     screws;
//   - panels times the module's markup under that product in that city; edge band and hardware as they are (Nucleus's
//     edge band rate is stored marked up; its hardware carries none). Each line is rounded to the paisa, as Nucleus does.
// The configuration is stated, never guessed: the reference one is the B1S sample's (Detail_Pricing.csv, Dec 2025).
import type { DatabaseSync } from 'node:sqlite';
import { evalFormula, hingesFor } from '@v2/geometry';
import type { PanelRow } from './construction.ts';
import { evaluate } from './construction.ts';

export interface BoqConfig {
  /** the carcass board: a core material and its colour */
  carcass: { cmid: number; colour: string };
  /** a laminate front: its core rate (CMRID), the laminate series on its face and behind it */
  front: { cmrid: number; face_series: number; back_series: number; eb: number };
  /** hardware: the handle, a hinge, the screws a hinge takes and a handle takes, the leg */
  handle: number | null; hinge: number; hinge_screw: number; handle_screw: number; leg: number;
}
/** The B1S sample's configuration (Prelam BWR Ply 18 Frosty White carcass; BWP 16 front in a gloss laminate on a suede
 *  balancer; Tyrox handle, hinges and screws; a round plinth leg). */
export const REFERENCE: BoqConfig = {
  // the sample's front core (BWP Ply 16 Raw, 10071) has no price in October 2026's version; TODAY (below) uses the one
  // BWP 16 core priced then, BWP Ply-RT 16 Raw (10446)
  carcass: { cmid: 10002, colour: 'Frosty White' },
  front: { cmrid: 10071, face_series: 10003, back_series: 10078, eb: 10157 },
  handle: 10260, hinge: 11778, hinge_screw: 10740, handle_screw: 10738, leg: 10001,
};
/** The reference configuration on the Latest version's prices: the sample's, its front core the BWP 16 one priced now. */
export const TODAY: BoqConfig = { ...REFERENCE, front: { ...REFERENCE.front, cmrid: 10446 } };

export interface BoqLine { group: 'Panel' | 'Edge band' | 'Hardware'; part: string; key: string; qty: number; unit: 'sqft' | 'm' | 'piece'; rate: number; markup: number; amount: number }
export interface Boq { lines: BoqLine[]; panels: number; edge_band: number; hardware: number; total: number; markup: number | null; missing: string[]; /** lines priced by a rule, not by the configuration itself */ assumed: string[] }

type Row = Record<string, any>;
const SQFT = 10.7639;
const paisa = (n: number) => Math.round(n * 100) / 100;

/** What a stage holds that a bill reads, gathered once. */
export function boqData(stage: DatabaseSync, city: number) {
  const all = (sql: string, ...p: (number | string)[]) => stage.prepare(sql).all(...p) as Row[];
  const rate = new Map(all('select CMRID, CMID, Color, Thickness, EBID from corematerialrates').map((r) => [`${r.CMID}|${String(r.Color).trim().toLowerCase()}|${Number(r.Thickness)}`, r]));
  // a board at a thickness in any colour, the lowest priced first (nx.shadow.thickness)
  const anyColour = new Map<string, Row>();
  const corePrice = new Map(all('select CMRID, BasePrice from corematerialprices').map((r) => [Number(r.CMRID), Number(r.BasePrice)]));
  for (const r of all('select CMRID, CMID, Color, Thickness, EBID from corematerialrates where IsEnabled = 1')) {
    const k = `${r.CMID}|${Number(r.Thickness)}`, p = corePrice.get(Number(r.CMRID));
    if (p === undefined || p <= 0.01) continue;
    const had = anyColour.get(k);
    if (!had || p < corePrice.get(Number(had.CMRID))!) anyColour.set(k, r);
  }
  const sel = new Map<string, Row>();
  for (const r of all('select * from panelcoreselection order by coalesce(StartDate, \'\') desc, PCSID desc')) {
    const k = `${r.CabinetCMID}|${String(r.PanelColour).trim().toLowerCase()}|${String(r.PanelType).trim().toLowerCase()}`;
    if (!sel.has(k)) sel.set(k, r);
  }
  const price = (table: string, key: string) => new Map(all(`select ${key} as k, BasePrice as p from ${table}`).map((r) => [Number(r.k), Number(r.p)]));
  const kit = new Map<number, Row[]>();
  for (const r of all(`select ParentID, HID, Qty, Formula from subassemblies where ParentType = 'Hardware Group'`)) kit.set(Number(r.ParentID), [...(kit.get(Number(r.ParentID)) ?? []), r]);
  const cctHw = new Map<number, Row[]>();
  for (const r of all('select CCTID, HID, Qty, Formula from cabinetconstructiontypehardwares')) cctHw.set(Number(r.CCTID), [...(cctHw.get(Number(r.CCTID)) ?? []), r]);
  const markup = new Map(all('select CSubTID, PRID, Markup from variantmarkups where CityID = ?', city).map((r) => [`${r.CSubTID}|${r.PRID}`, Number(r.Markup)]));
  return {
    rate, anyColour, sel, markup, kit, cctHw,
    core: price('corematerialprices', 'CMRID'), series: new Map(all('select FTSID, BasePrice from variantprices').map((r) => [Number(r.FTSID), Number(r.BasePrice)])),
    eb: price('edgebandprices', 'EBID'), hw: price('hardwareprices', 'HID'), handle: price('handleprices', 'HandleID'), leg: price('legprices', 'LegID'),
    hwName: new Map(all('select HID, Name from hardwares').map((r) => [Number(r.HID), String(r.Name)])),
  };
}
export type BoqData = ReturnType<typeof boqData>;

export interface FrontRow { name: string; type: string; w: string; h: string }
/** A module's bill at a size, under a product, for a configuration. */
export function boq(d: BoqData, m: { id: number; cctid: number; rows: PanelRow[]; fronts: FrontRow[]; product: number; gola?: boolean }, size: { W: number; H: number; D: number; F?: number; S?: number }, cfg: BoqConfig = REFERENCE): Boq {
  const lines: BoqLine[] = [], missing: string[] = [], assumed: string[] = [];
  const mk = d.markup.get(`${m.id}|${m.product}`) ?? null;
  const markup = mk ?? 0;
  if (mk === null) missing.push(`no markup under product ${m.product}`);
  // a panel's board and its band are one price, rounded once (Nucleus: panel price = board x markup x area + band);
  // a hardware line is rounded on its own
  const add = (l: Omit<BoqLine, 'amount'>) => { const v = l.qty * l.rate * (l.group === 'Panel' ? l.markup : 1); lines.push({ ...l, amount: l.group === 'Hardware' ? paisa(v) : v }); };
  // the carcass: each panel's core as Nucleus picks it
  const { panels } = evaluate(m.rows, size);
  for (const p of panels) {
    const [a, b] = [p.w, p.h, p.d].sort((x, y) => y - x);
    const sqft = (a / 1000) * (b / 1000) * SQFT;
    const s = d.sel.get(`${cfg.carcass.cmid}|${cfg.carcass.colour.toLowerCase()}|${p.type.toLowerCase()}`);
    // a row that names its own core is cut from it where it is priced at the panel's thickness; else from the carcass
    // board; in the carcass colour, else the board's lowest priced colour at that thickness (nx.shadow.thickness)
    const priced = (x: Row | undefined) => !!x && d.core.get(Number(x.CMRID)) !== undefined;
    let r = s ? d.rate.get(`${s.UseCMID}|${String(s.UsePanelColour).trim().toLowerCase()}|${Number(s.UseThickness)}`) : undefined;
    if (!s) {
      for (const cmid of [...(p.row.core ? [p.row.core] : []), cfg.carcass.cmid]) {
        const exact = d.rate.get(`${cmid}|${cfg.carcass.colour.toLowerCase()}|${p.thickness}`), alt = d.anyColour.get(`${cmid}|${p.thickness}`);
        if (priced(exact)) { r = exact; if (cmid !== (p.row.core ?? cfg.carcass.cmid)) assumed.push(`${p.name}: its own core ${p.row.core} has no ${p.thickness} mm price; the carcass board`); break; }
        if (priced(alt)) { r = alt; assumed.push(`${p.name}: ${p.thickness} mm in ${alt!.Color}${cmid !== (p.row.core ?? cfg.carcass.cmid) ? `, the carcass board (its own core ${p.row.core} has no price)` : ', its board\'s colour at that thickness'}`); break; }
      }
    }
    const cp = r ? d.core.get(Number(r.CMRID)) : undefined;
    if (!r || cp === undefined) { missing.push(`${p.name}: no ${s ? `${s.UseThickness} mm` : `${p.thickness} mm`} core rate${p.row.core ? ` for its own core ${p.row.core}` : ''}`); continue; }
    add({ group: 'Panel', part: p.name, key: `core.${r.CMRID}`, qty: sqft, unit: 'sqft', rate: cp, markup });
    const back = /back/i.test(`${p.type}`) && p.thickness < 12;
    const ebid = s?.UseEBID ? Number(s.UseEBID) : back ? null : Number(r.EBID) || null;
    if (ebid) {
      const ep = d.eb.get(ebid);
      if (ep === undefined) missing.push(`${p.name}: edge band ${ebid} has no price`);
      else add({ group: 'Edge band', part: p.name, key: `eb.${ebid}`, qty: Math.round((2 * (a + b)) / 1000 * 1000) / 1000, unit: 'm', rate: ep, markup: 1 });
    }
  }
  // its legs
  const legs = m.rows.filter((r) => r.leg).length;
  if (legs) { const lp = d.leg.get(cfg.leg); if (lp === undefined) missing.push(`leg ${cfg.leg} has no price`); else add({ group: 'Hardware', part: 'legs', key: `leg.${cfg.leg}`, qty: legs, unit: 'piece', rate: lp, markup: 1 }); }
  // its kit, part by part
  const vars = { W: size.W, H: size.H, D: size.D, T: 18, F: size.F ?? 100, S: size.S ?? 0 };
  for (const h of d.cctHw.get(m.cctid) ?? []) {
    const parts = d.kit.get(Number(h.HID)) ?? [h];
    for (const k of parts) {
      const qty = k.Formula ? evalFormula(String(k.Formula), vars) : Number(k.Qty) * (parts === d.kit.get(Number(h.HID)) ? Number(h.Qty) || 1 : 1);
      const hp = d.hw.get(Number(k.HID));
      if (!Number.isFinite(qty) || qty <= 0) continue;
      if (hp === undefined) { missing.push(`${d.hwName.get(Number(k.HID)) ?? k.HID} has no price`); continue; }
      add({ group: 'Hardware', part: 'kit', key: `hw.${k.HID}`, qty, unit: 'piece', rate: hp, markup: 1 });
    }
  }
  // its fronts: core and two laminates, the band round each, hinges and a handle where it has them
  for (const f of m.fronts) {
    if (/^ns$/i.test(f.type) || /no shutter/i.test(f.name)) continue;
    const w = evalFormula(f.w, vars), h = evalFormula(f.h, vars);
    if (!(w > 0 && h > 0)) continue;
    const sqft = (w / 1000) * (h / 1000) * SQFT;
    const cp = d.core.get(cfg.front.cmrid), fp = d.series.get(cfg.front.face_series), bp = d.series.get(cfg.front.back_series);
    if (cp === undefined || fp === undefined || bp === undefined) { missing.push(`${f.name}: its front's core or laminate has no price`); continue; }
    // one line a front, as Nucleus prices it: (core + face laminate + backing laminate) x markup x area, rounded once
    add({ group: 'Panel', part: f.name, key: `front.${cfg.front.cmrid}+${cfg.front.face_series}+${cfg.front.back_series}`, qty: sqft, unit: 'sqft', rate: paisa(cp + fp + bp), markup });
    const ep = d.eb.get(cfg.front.eb);
    if (ep !== undefined) add({ group: 'Edge band', part: f.name, key: `eb.${cfg.front.eb}`, qty: Math.round((2 * (w + h)) / 1000 * 1000) / 1000, unit: 'm', rate: ep, markup: 1 });
    const hinged = /shutter/i.test(f.name) && !/drawer|flap|lift|sliding|filler|panel/i.test(f.name);
    if (hinged) {
      const n = hingesFor(h, w);
      const hp = d.hw.get(cfg.hinge), sp = d.hw.get(cfg.hinge_screw);
      if (hp !== undefined) add({ group: 'Hardware', part: f.name, key: `hw.${cfg.hinge}`, qty: n, unit: 'piece', rate: hp, markup: 1 });
      if (sp !== undefined) add({ group: 'Hardware', part: f.name, key: `hw.${cfg.hinge_screw}`, qty: 5 * n, unit: 'piece', rate: sp, markup: 1 });
    }
    if (cfg.handle !== null && !m.gola && !/filler|panel|push/i.test(f.name)) {
      const hp = d.handle.get(cfg.handle), sp = d.hw.get(cfg.handle_screw);
      if (hp !== undefined) add({ group: 'Hardware', part: f.name, key: `handle.${cfg.handle}`, qty: 1, unit: 'piece', rate: hp, markup: 1 });
      if (sp !== undefined) add({ group: 'Hardware', part: f.name, key: `hw.${cfg.handle_screw}`, qty: 2, unit: 'piece', rate: sp, markup: 1 });
    }
  }
  const byPart = new Map<string, number>();
  for (const l of lines) if (l.group !== 'Hardware') byPart.set(l.part, (byPart.get(l.part) ?? 0) + l.amount);
  const panelsTotal = paisa([...byPart.values()].reduce((n, v) => n + paisa(v), 0));
  const sum = (g: BoqLine['group']) => paisa(lines.filter((l) => l.group === g).reduce((n, l) => n + l.amount, 0));
  const hw = sum('Hardware'), eb = sum('Edge band');
  for (const l of lines) if (l.group !== 'Hardware') l.amount = paisa(l.amount);
  return { lines, panels: paisa(panelsTotal - eb), edge_band: eb, hardware: hw, total: paisa(panelsTotal + hw), markup: mk, missing, assumed };
}
