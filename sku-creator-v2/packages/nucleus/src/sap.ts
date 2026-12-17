// Stage N6: SAP (PD, 6 Nov 2026). Nucleus keeps each part's SAP material code (erpskucodes: a type prefix and Nucleus's
// own id, hardware 25, boards 45, edge bands 21, handles 24, legs 27) and each module's SAP fields (sapskumappings, under
// the module's own id: its HSN, MRP type, purchasing group, item category). This turns them into what V2 reads:
//   - erp-codes.json beside the stage: every part with its code, maker and maker's code, for V2's factory SAP lines and
//     its Nucleus lookup (in place of the older hardware list in HLCatalog);
//   - each family's SAP fields, by rule: an HSN code only when it is one (4, 6 or 8 digits: nx.sap.hsn), the
//     purchasing group as sourcing, a drop-shipped module bought in.
import type { DatabaseSync } from 'node:sqlite';

type Row = Record<string, any>;
export interface ErpCode { code: string; kind: 'hardware' | 'board' | 'edge band' | 'handle' | 'leg'; nucleus: number; name: string; make: string | null; part_no: string | null; uom: string | null }
export interface SapFields { hsn: { value: string | null; basis: string }; sourcing: { value: string | null; basis: string }; procurement?: { value: string; basis: string }; rows: number; rule: string }

const KIND: Record<string, ErpCode['kind']> = { '25': 'hardware', '45': 'board', '21': 'edge band', '24': 'handle', '27': 'leg' };
const blank = (s: unknown) => !String(s ?? '').trim() || /^[-0]$/.test(String(s).trim());
/** an HSN code is 4, 6 or 8 digits (nx.sap.hsn) */
export const isHsn = (s: unknown) => /^\d{4}(\d{2}){0,2}$/.test(String(s ?? '').trim());

/** Every part's SAP material code, with what names it. */
export function erpCodes(stage: DatabaseSync): ErpCode[] {
  const all = (sql: string) => stage.prepare(sql).all() as Row[];
  const hw = new Map(all('select HID, Name, Make, MfgCode, UOM from hardwares').map((r) => [Number(r.HID), r]));
  const cm = new Map(all('select r.CMRID, c.CMName, r.Color, r.Thickness from corematerialrates r join corematerials c on c.CMID = r.CMID').map((r) => [Number(r.CMRID), r]));
  const eb = new Map(all('select EBID, EBName, Make, MfgCode from edgebandings').map((r) => [Number(r.EBID), r]));
  const hd = new Map(all('select HandleID, Name, Make, MfgCode from handles').map((r) => [Number(r.HandleID), r]));
  const lg = new Map(all('select LegID, Name, Make, MfgCode from legs').map((r) => [Number(r.LegID), r]));
  const out: ErpCode[] = [];
  for (const r of all('select NucleusID, Prefix, Name, SKUCode from erpskucodes')) {
    const kind = KIND[String(r.Prefix).replace(/\.0$/, '')], id = Number(r.NucleusID);
    if (!kind || blank(r.SKUCode)) continue;
    const src = kind === 'hardware' ? hw.get(id) : kind === 'board' ? cm.get(id) : kind === 'edge band' ? eb.get(id) : kind === 'handle' ? hd.get(id) : lg.get(id);
    const name = kind === 'board' ? (src ? `${src.CMName} ${src.Thickness} mm ${src.Color}` : String(r.Name)) : kind === 'edge band' ? String(src?.EBName ?? r.Name) : String(src?.Name ?? r.Name);
    out.push({ code: String(r.SKUCode).trim(), kind, nucleus: id, name, make: blank(src?.Make) ? null : String(src!.Make).trim(), part_no: blank(src?.MfgCode) ? null : String(src!.MfgCode).trim(), uom: src?.UOM ? String(src.UOM) : null });
  }
  return out;
}

/** A module's SAP fields from its own mapping rows (the first default mapping, else the first). */
export function moduleSap(stage: DatabaseSync, ids: Set<number>): Map<number, SapFields> {
  const by = new Map<number, Row[]>();
  for (const r of stage.prepare('select NucleusIdWithPrefix, HSNCode, MrpType, PurchasingGroup, IsDropshipment, ItemCategoryGroup, IsDefaultSKUMap from sapskumappings').all() as Row[]) {
    const id = Number(r.NucleusIdWithPrefix);
    if (ids.has(id)) by.set(id, [...(by.get(id) ?? []), r]);
  }
  // a mapping every module shares is Nucleus's unconfigured default (HSN "100", ZFG, ND, ERLA on all 5,037), not an
  // answer: nothing is taken from it (nx.sap.default)
  const shape = (r: Row) => [r.HSNCode, r.MrpType, r.PurchasingGroup, r.ItemCategoryGroup, r.IsDropshipment].join('|');
  const counts = new Map<string, number>();
  for (const rs of by.values()) for (const r of rs) counts.set(shape(r), (counts.get(shape(r)) ?? 0) + 1);
  const total = [...by.values()].reduce((n, rs) => n + rs.length, 0);
  const isDefault = (r: Row) => total > 20 && (counts.get(shape(r)) ?? 0) / total > 0.95;
  const out = new Map<number, SapFields>();
  for (const [id, rs] of by) {
    if (rs.every(isDefault)) { out.set(id, { hsn: { value: null, basis: "Nucleus's mapping is its unconfigured default (nx.sap.default)" }, sourcing: { value: null, basis: "Nucleus's mapping is its unconfigured default (nx.sap.default)" }, rows: rs.length, rule: 'nx.sap.default' }); continue; }
    const r = rs.find((x) => Number(x.IsDefaultSKUMap) === 0) ?? rs[0];
    const hsn = String(r.HSNCode ?? '').trim();
    out.set(id, {
      hsn: isHsn(hsn) ? { value: hsn, basis: `Nucleus's SAP mapping for module ${id}` } : { value: null, basis: hsn ? `Nucleus's SAP mapping says "${hsn}", which is not an HSN code (nx.sap.hsn)` : "Nucleus's SAP mapping has no HSN" },
      sourcing: blank(r.PurchasingGroup) ? { value: null, basis: "Nucleus's SAP mapping names no purchasing group" } : { value: String(r.PurchasingGroup).trim(), basis: `Nucleus's purchasing group (MRP type ${r.MrpType}, item category ${r.ItemCategoryGroup})` },
      ...(Number(r.IsDropshipment) === 1 ? { procurement: { value: 'F', basis: "Nucleus drop-ships it: bought in" } } : {}),
      rows: rs.length, rule: isHsn(hsn) ? 'nx.sap.module' : 'nx.sap.hsn',
    });
  }
  return out;
}

/** V2's generic rate keys (a dowel, a minifix, the carcass board) as Nucleus's SAP codes (nx.sap.class): a hardware class
 *  takes the code of the matching part HomeLane's modules use most (their kits' parts, counted); a board or band takes
 *  the reference configuration's (the B1S sample's carcass, back and band). */
export function classCodes(stage: DatabaseSync, codes: ErpCode[], usedHids: Map<number, number>): Record<string, { codes: string[]; from: string }> {
  const hw = new Map(codes.filter((c) => c.kind === 'hardware').map((c) => [c.nucleus, c]));
  const byKind = (k: ErpCode['kind'], id: number) => codes.find((c) => c.kind === k && c.nucleus === id);
  const most = (re: RegExp, not?: RegExp) => [...usedHids].filter(([h]) => hw.has(h) && re.test(hw.get(h)!.name) && !(not && not.test(hw.get(h)!.name))).sort((a, b) => b[1] - a[1])[0]?.[0];
  const out: Record<string, { codes: string[]; from: string }> = {};
  const put = (key: string, ids: (number | undefined)[], why: string) => {
    const cs = ids.map((i) => (i === undefined ? undefined : hw.get(i))).filter(Boolean) as ErpCode[];
    if (cs.length === ids.length && cs.length) out[key] = { codes: cs.map((c) => c.code), from: `${cs.map((c) => c.name).join(' + ')}: ${why}` };
  };
  const used = "the part HomeLane's modules use most for it in Nucleus (nx.sap.class)";
  put('hardware.minifix', [most(/minifix cam/i), most(/minifix socket/i), most(/minifix twister|minifix dowel/i)], used);
  put('hardware.dowel', [most(/wooden dowel/i)], used);
  put('hardware.shelf_support', [most(/shelf (support|stud|rest)/i)], used);
  put('hardware.wall_hanger', [most(/hanger|libra/i)], used);
  put('hardware.anti_tip', [most(/anti.?tip|tip.?over|safety (bracket|strap)/i)], used);
  put('hardware.drawer_runner', [most(/runner|tandem|telescopic|channel/i, /gola|profile/i)], used);
  put('hardware.hinge', [most(/hinge/i, /flap|lift/i)], used);
  put('hardware.skirting_m', [most(/skirting/i)], used);
  put('hardware.gola_m', [most(/gola/i)], used);
  put('hardware.hanging_rail_m', [most(/wardrobe rail|hanging rail|rail/i, /gola|runner/i)], used);
  put('hardware.alu_profile_m', [most(/profile/i, /gola/i)], used);
  put('hardware.lift_up', [most(/lift|flap|aventos|free flap/i)], used);
  // the reference configuration's handle, leg, carcass board, back board and thick band (the B1S sample's)
  const ref = (k: string, kind: ErpCode['kind'], id: number, why: string) => { const c = byKind(kind, id); if (c) out[k] = { codes: [c.code], from: `${c.name}: ${why}` }; };
  ref('hardware.handle', 'handle', 10260, "the reference configuration's handle (nx.sap.class)");
  ref('hardware.handle_long', 'handle', 10260, "the reference configuration's handle (nx.sap.class)");
  ref('hardware.leg', 'leg', 10001, "the reference configuration's leg (nx.sap.class)");
  ref('boards.bwr-plywood.18', 'board', 10002, "the reference configuration's carcass board, Frosty White (nx.sap.class)");
  ref('boards.bwr-plywood.8', 'board', 10207, "the reference configuration's back board (nx.sap.class)");
  ref('edge_band.thick', 'edge band', 10157, "the reference configuration's front band (nx.sap.class)");
  return out;
}
