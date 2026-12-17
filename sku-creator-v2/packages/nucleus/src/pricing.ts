// Stage N9: Nucleus's pricing as V2 data (PD, 6 Nov 2026: price is Nucleus's selling price, and it wins over the margin
// floor; each item's defaults until something is chosen). What V2's engine needs to price a library module as Nucleus
// does (@v2/engine nucleusPrice), from the stage, its rules' decisions, N1's crosswalk and N2's rates:
//   - the price version's Nucleus layer: each module's markup under each HomeLane product in the city, Nucleus's panel
//     core selection, the boards by colour and thickness, and the rules that turn a V2 setting into Nucleus's cores,
//     laminates and parts (the nx.price.* rules below, each deciding every case it reaches);
//   - the rate rows New lacks for them: the laminate inside a front, the handles, the legs, the parts V2's items name;
//   - each module's hardware kit, and each V2 item's product (what it is priced under until SpaceCraft says otherwise).
import type { DatabaseSync } from 'node:sqlite';
import type { ModuleKitPart } from '@v2/geometry';
import type { NucleusAccessory, NucleusFace, NucleusPricing } from '@v2/engine';
import type { RateRow } from './costs.ts';
import { internalSets } from './internals.ts';

export interface PricingCase { rule: string; kind: string; id: string; name: string; decision: string; detail: string }
export interface PricingRule { code: string; title: string; decides: string; basis: string }

/** The rules N9 adds, each deciding every case it reaches. */
export const PRICING_RULES: PricingRule[] = [
  { code: 'nx.price.markup', title: "A module's markup under a product", decides: "Nucleus's, in the city, where N0's markup rules keep it; held ones and 999 left out", basis: 'PD, 6 Nov 2026: price is Nucleus\'s selling price' },
  { code: 'nx.price.product', title: 'The product a V2 item is priced under', decides: "of the module's products with a markup, the one whose modules V2 files in the item's category most; else its top category's; else the module's product with the most modules", basis: 'A module is sold under several products at different markups; SpaceCraft may name another where it places it' },
  { code: 'nx.price.core', title: 'The core a carcass panel is cut from', decides: "Nucleus's panel core selection (carcass core, colour, panel type; newest first); else the row's own core or the carcass board at the row's thickness, in the carcass colour, else the board's lowest priced colour there (assumed)", basis: "Nucleus's own selection rows" },
  { code: 'nx.price.carcass', title: "A V2 carcass shade on a V2 board", decides: "the board's prelaminated core HomeLane's products offer most for cabinets (a board with none: its family's), in the colour of the shade's name; a colour Nucleus doesn't make on it is priced as the colour its base rate is (assumed)", basis: 'Nucleus makes few carcass colours; V2 offers many' },
  { code: 'nx.price.front-core', title: "A laminate front's core", decides: "a core Nucleus lists for the finish that HomeLane's products offer for shutters, on V2's board (else its family's), at the thickness that with both laminates comes nearest the shutter's 18 mm; most products, then the lowest price", basis: 'The B1S sample: BWP Ply 16 between two 1 mm laminates' },
  { code: 'nx.price.front-own-core', title: "A front in a finish other than laminate", decides: "made on the one core Nucleus lists for its finish, at that core's thickness, whatever V2's board; a raw core takes the inside laminate, a core finished both sides (BSF) none; a core Nucleus prices at ₹0.01 is in the finish's price, as Nucleus bills it. Acrylic, membrane and PU so far; said to be not yet checked against a Nucleus quote", basis: "The dump: each such finish has one core of its own" },
  { code: 'nx.price.face', title: "A front's face laminate", decides: "the V2 shade's Nucleus shade (the HomeLane laminate one first) at its series' rate, or its own; a V2 shade Nucleus doesn't make is priced as its finish's common series (the one most of HomeLane's shades of it are in), assumed", basis: 'N2: one rate a series' },
  { code: 'nx.price.back', title: "The laminate inside a front", decides: "the cabinet laminate of the carcass colour's name; else the cabinet series most cabinet shades are in (assumed)", basis: 'The B1S sample: a gloss face over U102 SF Frosty White, the carcass colour' },
  { code: 'nx.price.front-band', title: "A front's edge band", decides: "the shade's own band whose width fits the shutter (the narrowest at least 22 mm), not a dummy; else the core's", basis: 'The B1S sample: 1.3 x 22 on an 18 mm shutter' },
  { code: 'nx.price.hinge', title: "A hinged front's hinges", decides: "the item's own hinge at Nucleus's base for the same part (make and maker's code); an item naming none, or one Nucleus doesn't price, takes the reference hinge (the B1S sample's Tyrox TH9959); counted by V2's hinge rule, 5 screws a hinge", basis: "Nucleus's hinge rule is lost from its documents; the sample charges 2 hinges and 10 screws on a 648 mm shutter" },
  { code: 'nx.price.handle', title: "A front's handle", decides: "a bar handle is the reference configuration's (Tyrox CH-15060 160 mm, the B1S sample's); a knob the knob HomeLane's products offer most; none, none; 2 screws a handle", basis: 'V2 chooses a kind of handle; Nucleus a part' },
  { code: 'nx.price.drawer', title: "A drawer front's drawer system", decides: "behind a drawer front of a module that offers drawer systems (Nucleus's accessories behind its front type, HomeLane's, not a basket or a grinder pull-out's, every part priced; a module offering none has its runners in its kit), one that fits the front's height and the unit's depth: of the item's own runner make where one fits, else the one HomeLane's modules offer most, then the least priced; its parts as hardware and its bottom and back as carcass panels", basis: "Nucleus prices a drawer by its system; the designer picks it, so V2's item's runner make stands for the choice" },
  { code: 'nx.price.gst', title: "GST and Nucleus's price", decides: "Nucleus's price is taken as it is, nothing added; one switch in the layer adds GST on top", basis: "Nucleus's documents never mention GST; whether its module price carries it is parked for the team" },
  { code: 'nx.price.near-thickness', title: 'A board with no rate at the thickness a panel is cut from', decides: "the same board's rate at its nearest thickness Nucleus prices (the thicker on a tie), by the millimetre (x the thickness asked over it), marked assumed; tried after the row's own core and the carcass board in any colour (nx.price.core)", basis: 'PD, 15 Nov 2026: "Nearest thickness" for 82 units with 3D closed for core rates the dump lacks (25, 16, 32, 6.2, 8 and 12 mm)' },
  { code: 'nx.price.own-top', title: "A unit's own top in its shutter finish", decides: "a unit that carries its top over rippers or as an open box (a TV unit, an HL Junior side table; geometry's ownTopOf) has that top priced as Nucleus prices a front: a W x D panel's core, face and under laminate by the sq ft and its band round it", basis: 'PD, 15 Nov 2026: "the wooden tops are mostly calibrated and produced separately ... We need to keep that in mind"' },
  { code: 'nx.price.vanity-top', title: "A vanity's granite top", decides: "a vanity carrying its own 20 mm granite top (geometry's ownTopOf: vanity) has it priced from the HomeLane Store by the sq ft over its width and its depth with the top's 40 mm overhang: the stone (Black Granite 16-18 mm, HLS-SER-05-0484) and its installation without a backsplash, single nosing, the basin's cut-out and polish (HLS-SER-06-2088)", basis: 'PD, 15 Nov 2026: "yes, price the vanity tops too"; Nucleus prices no granite' },
  { code: 'nx.price.leg', title: "A floor unit's legs", decides: "the product's leg nearest the plinth's height (lowest id on a tie); a product with none, the reference leg", basis: "Nucleus's legs by product" },
  { code: 'nx.price.kit', title: "A module's hardware kit", decides: "its construction's kit and its front combination's parts, part by part, as Nucleus lists them; placeholder parts left out (nx.hardware.dummy), except a placeholder drawer runner (₹0.01), which leaves the module's drawers with no Nucleus price, so it keeps V2's own; a part with no V2 master priced by Nucleus's id until the Librarian names it", basis: "Nucleus's construction hardware; some drawer units carry only ₹0.01 runners and link no drawer system" },
  { code: 'nx.price.placeholder-runner', title: 'A drawer runner Nucleus keeps as a placeholder (Tele, Quadro, at ₹0.01)', decides: "priced as the dump prices it, ₹0.01, and said so on every bill (PD, 6 Nov 2026, 1a); the gap listed for the team", basis: 'Only the dump prices modular' },
  { code: 'nx.price.extra', title: 'A rate New lacks', decides: "a row of its own, keyed nx.*, at Nucleus's base price: a cabinet laminate series, a handle, a leg, a part V2 names", basis: 'N2 took only what HomeLane\'s modules use' },
  { code: 'nx.price.round', title: 'Rounding', decides: 'each panel (its core, laminates and band) and each hardware line to the paisa, the module to the paisa', basis: "Nucleus's BOQ; the B1S sample to the paisa" },
  { code: 'nx.price.floor', title: "Nucleus's price under V2's margin floor", decides: "Nucleus's price stands; the margin on HomeLane's own costs is shown", basis: 'PD, 6 Nov 2026: "Nucleus price"' },
  { code: 'nx.price.alias', title: "A V2 item on a module Nucleus merged into its twin (nx.dup-name)", decides: "priced under the kept twin's products and markups; its own rows and kit where it has them", basis: 'One module per name; the alias is the same module' },
  { code: 'nx.price.gone', title: 'A V2 item on a module Nucleus ended, disabled or keeps for another brand', decides: "V2's own price, saying so; closing the item is the Category team's call", basis: 'Nucleus no longer prices it for HomeLane' },
  { code: 'nx.price.none', title: 'A setting no rule prices by Nucleus', decides: "V2's own price, saying why (a front finish with no Nucleus rule yet: acrylic, PU, glass, mirror)", basis: 'Waits for a rule' },
];

type Row = Record<string, any>;
const slug = (s: unknown) => String(s ?? '').toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
const lc = (s: unknown) => String(s ?? '').trim().toLowerCase();
const num = (x: unknown) => Number(x);
const family = (board: string) => (/plywood/.test(board) ? 'plywood' : board);
const SHUTTER_MM = 18;

export interface PricingInput {
  source: string; city?: string; brand?: string;
  /** N2's rates and cases (baseRates on the same stage and crosswalk) */
  base: { rows: RateRow[]; cases: { kind: string; nucleus: string; state: string; key: string | null }[] };
  /** each module's V2 category, from N3's families */
  categories: Map<number, string>;
  /** the parts V2's items name (an item's own hinge): make and maker's code */
  named?: { make: string; part_no: string }[];
  /** each module's front combination (N3's draft spec) */
  combos?: Map<number, string>;
  /** the modules V2's items are built from (a merged twin or one Nucleus no longer sells is said so) */
  modules?: number[];
}

export function nucleusPricing(stage: DatabaseSync, crosswalk: DatabaseSync, decisions: DatabaseSync, o: PricingInput) {
  const all = (db: DatabaseSync, sql: string, ...p: (string | number)[]) => db.prepare(sql).all(...p) as Row[];
  const brand = o.brand ?? 'HOMELANE', cityName = o.city ?? 'Bengaluru';
  const cases: PricingCase[] = [];
  const note = (rule: string, kind: string, id: unknown, name: string, decision: string, detail: string) => cases.push({ rule, kind, id: String(id), name, decision, detail });
  const extra = new Map<string, RateRow>();
  const rate = (key: string, value: number, unit: string, label: string, src: string) => { if (!extra.has(key)) extra.set(key, { key, value, unit, city: '*', source: `${o.source}: ${src}`, label }); return key; };
  const usable = (p: number | undefined) => p !== undefined && Number.isFinite(p) && p > 0.01 && ![999, 999.99, 9999, 9999.99, 99999, 99999.99].includes(p);

  const city = num(all(stage, 'select CityID from cities where CityName = ?', cityName)[0]?.CityID);
  const products = new Map(all(stage, 'select PRID, Name, Brands, IsEnabled from products').filter((p) => num(p.IsEnabled) === 1 && String(p.Brands ?? '').split('|').includes(brand)).map((p) => [num(p.PRID), String(p.Name).trim()]));
  const fate = new Map(all(decisions, 'select id, fate from module').map((r) => [num(r.id), String(r.fate)]));
  const inside = new Set([...fate].filter(([, f]) => f === 'in').map(([id]) => id));
  // a merged twin prices as the one kept (nx.price.alias); a module Nucleus no longer sells is said so (nx.price.gone)
  const aliases: Record<string, number> = {}, gone: Record<string, string> = {};
  for (const r of all(decisions, `select id, name, fate, rule, detail from module where fate != 'in'`)) {
    const kept = /\((\d+)\)\s*$/.exec(String(r.detail ?? ''));
    if (r.fate === 'merge' && kept && inside.has(num(kept[1]))) aliases[num(r.id)] = num(kept[1]);
    else if ((o.modules ?? []).includes(num(r.id))) gone[num(r.id)] = r.rule === 'nx.ended' ? `Nucleus ${String(r.detail)}` : r.rule === 'nx.disabled' ? 'Nucleus has disabled it' : r.rule === 'nx.brand' ? `Nucleus keeps it for another brand (${String(r.detail)})` : `Nucleus holds it (${r.rule}: ${String(r.detail)})`;
  }
  for (const [a, k] of Object.entries(aliases)) if ((o.modules ?? []).includes(num(a))) note('nx.price.alias', 'module', a, String(a), 'twin', `priced as ${k}`);
  for (const [m, why] of Object.entries(gone)) note('nx.price.gone', 'module', m, String(m), 'v2', why);
  const keyOf = (kind: string) => new Map(o.base.cases.filter((c) => c.kind === kind && c.key && c.state !== 'none').map((c) => [num(c.nucleus), c.key!]));
  const boardKey = keyOf('board'), shadeKey = keyOf('shade'), bandKey = keyOf('edge band'), partKey = keyOf('hardware');
  const baseValue = new Map(o.base.rows.map((r) => [r.key, r.value]));

  // markups: Nucleus's in the city for the modules in, under HomeLane's products, less what N0's rules held (nx.price.markup)
  const held = new Set(all(decisions, `select id from cases where kind = 'markup'`).map((r) => String(r.id)));
  const markups: Record<string, number> = {};
  const productsOf = new Map<number, number[]>();
  for (const r of all(stage, 'select CSubTID, PRID, Markup from variantmarkups where CityID = ? order by CSubTID, PRID', city)) {
    const m = num(r.CSubTID), p = num(r.PRID);
    if (!inside.has(m) || !products.has(p) || held.has(`${m}/${p}`) || !(num(r.Markup) > 0)) continue;
    markups[`${m}|${p}`] = num(r.Markup);
    productsOf.set(m, [...(productsOf.get(m) ?? []), p]);
  }
  note('nx.price.markup', 'markup', '*', `${Object.keys(markups).length} markups`, 'in', `${productsOf.size} modules under ${new Set(Object.keys(markups).map((k) => k.split('|')[1])).size} products in ${cityName}`);

  // legs, by product (nx.price.leg)
  const legRows = new Map(all(stage, 'select LegID, Name, Height, IsEnabled, Make, MfgCode from legs').map((r) => [num(r.LegID), r]));
  const legPrice = new Map(all(stage, 'select LegID, BasePrice from legprices').map((r) => [num(r.LegID), num(r.BasePrice)]));
  const legs: Record<string, string> = {};
  const legKey = (id: number) => {
    const l = legRows.get(id), p = legPrice.get(id);
    if (!l || num(l.IsEnabled) !== 1 || !usable(p)) return null;
    return (legs[id] = rate(`nx.leg.${slug(l.Name)}`, p!, 'piece', `${String(l.Name).trim()}, Nucleus base`, `leg ${id}`));
  };
  const productRows: NucleusPricing['products'] = {};
  const legsOf = new Map<number, { id: number; height: number }[]>();
  for (const r of all(stage, 'select LegID, PRID from legproducts')) {
    const id = num(r.LegID), p = num(r.PRID);
    if (!products.has(p) || !legKey(id)) continue;
    legsOf.set(p, [...(legsOf.get(p) ?? []), { id, height: num(legRows.get(id)!.Height) || 100 }]);
  }
  for (const [p, name] of products) productRows[p] = { name, ...(legsOf.get(p)?.length ? { legs: legsOf.get(p)!.sort((a, b) => a.id - b.id) } : {}) };

  // boards by colour and thickness, and each board's lowest priced colour at a thickness (nx.price.core)
  const cmName = new Map(all(stage, 'select CMID, CMName from corematerials').map((r) => [num(r.CMID), String(r.CMName).trim()]));
  const boards: NucleusPricing['boards'] = {}, lowest: NucleusPricing['lowest'] = {};
  const coreRows = all(stage, 'select CMRID, CMID, Color, Thickness, EBID from corematerialrates where IsEnabled = 1 order by CMRID');
  for (const r of coreRows) {
    const key = boardKey.get(num(r.CMRID));
    if (!key) continue;
    const band = r.EBID == null || r.EBID === '' ? null : num(r.EBID);
    boards[`${r.CMID}|${lc(r.Color)}|${num(r.Thickness)}`] = { key, band };
    const lk = `${r.CMID}|${num(r.Thickness)}`, had = lowest[lk];
    if (!had || baseValue.get(key)! < baseValue.get(had.key)!) lowest[lk] = { key, band, colour: String(r.Color).trim() };
  }
  // the carcass cores and their colours (nx.price.carcass)
  const material = all(crosswalk, `select nucleus, name, v2, detail from xwalk where kind = 'material' and state in ('known', 'new')`);
  const offered = (col: 'IsCabinet' | 'IsShutter') => {
    const n = new Map<number, number>();
    for (const r of all(stage, `select PRID, CMID from productcores where ${col} = 1`)) if (products.has(num(r.PRID))) n.set(num(r.CMID), (n.get(num(r.CMID)) ?? 0) + 1);
    return n;
  };
  const cabinetBy = offered('IsCabinet'), shutterBy = offered('IsShutter');
  const v2Boards = [...new Set(material.map((m) => String(m.v2)))];
  const carcass: NucleusPricing['carcass'] = {};
  for (const b of v2Boards) {
    const prelam = (fam: boolean) => material.filter((m) => (fam ? family(String(m.v2)) === family(b) : m.v2 === b) && /prelam/i.test(`${m.name} ${m.detail}`) && (cabinetBy.get(num(m.nucleus)) ?? 0) > 0);
    // only a core priced at 18 mm in some colour can be a carcass
    const at18Of = (cm: number) => coreRows.filter((r) => num(r.CMID) === cm && num(r.Thickness) === SHUTTER_MM && boardKey.has(num(r.CMRID)));
    let c = prelam(false).filter((m) => at18Of(num(m.nucleus)).length), how = 'its own';
    if (!c.length) { c = prelam(true).filter((m) => at18Of(num(m.nucleus)).length); how = `its family's (${family(b)})`; }
    const pick = c.sort((x, y) => (cabinetBy.get(num(y.nucleus)) ?? 0) - (cabinetBy.get(num(x.nucleus)) ?? 0) || num(x.nucleus) - num(y.nucleus))[0];
    if (!pick) { note('nx.price.carcass', 'board', b, b, 'none', 'no prelaminated core HomeLane offers for cabinets, priced at 18 mm'); continue; }
    const cmid = num(pick.nucleus);
    const at18 = at18Of(cmid);
    const baseKey = `nx.board.${slug(cmName.get(cmid))}.${SHUTTER_MM}`;
    const common = at18.filter((r) => boardKey.get(num(r.CMRID)) === baseKey).map((r) => String(r.Color).trim()).sort()[0] ?? String(at18[0].Color).trim();
    carcass[b] = { cmid, colours: at18.map((r) => String(r.Color).trim()), common };
    note('nx.price.carcass', 'board', b, b, 'in', `${cmName.get(cmid)} (${how}), in ${carcass[b].colours.join(', ')}; another colour priced as ${common}`);
  }
  // Nucleus's panel core selection for those carcass cores, newest first (nx.price.core)
  const carcassCores = new Set(Object.values(carcass).map((c) => c.cmid));
  const select: NucleusPricing['select'] = {};
  for (const r of all(stage, `select * from panelcoreselection order by coalesce(StartDate, '') desc, PCSID desc`)) {
    if (!carcassCores.has(num(r.CabinetCMID))) continue;
    if (r.Brands && !String(r.Brands).split('|').includes(brand)) continue;
    const k = `${r.CabinetCMID}|${lc(r.PanelColour)}|${lc(r.PanelType)}`;
    if (!select[k]) select[k] = { cmid: num(r.UseCMID), colour: String(r.UsePanelColour ?? '').trim(), thk: num(r.UseThickness), band: r.UseEBID == null || r.UseEBID === '' ? null : num(r.UseEBID) };
  }

  // edge bands and parts by Nucleus's id
  const bands: Record<string, string> = Object.fromEntries([...bandKey].map(([k, v]) => [String(k), v]));
  const hw = new Map(all(stage, 'select HID, Name, Make, MfgCode, UOM from hardwares').map((r) => [num(r.HID), r]));
  const hwPrice = new Map(all(stage, 'select HID, BasePrice from hardwareprices').map((r) => [num(r.HID), num(r.BasePrice)]));
  const hwState = new Map(all(crosswalk, `select nucleus, state, rule, v2 from xwalk where kind = 'hardware'`).map((r) => [num(r.nucleus), r]));
  const parts: Record<string, string> = Object.fromEntries([...partKey].map(([k, v]) => [String(k), v]));
  const UNITS: Record<string, string> = { 'no(s)': 'piece', 'set(s)': 'set', 'mtr(s)': 'm', rft: 'rft', sqft: 'sqft', mm: 'mm' };
  const partOf = (hid: number): string | null => {
    if (parts[hid]) return parts[hid];
    const h = hw.get(hid), p = hwPrice.get(hid);
    if (!h || !usable(p) || p! < 1) return null;
    // a part with no V2 master yet (no maker: the Librarian's) is priced by Nucleus's id (nx.price.kit)
    return (parts[hid] = rate(`nx.hardware.hid-${hid}`, p!, UNITS[lc(h.UOM)] ?? 'piece', `${String(h.Name).trim()}, Nucleus base (no V2 master yet)`, `hardware ${hid}`));
  };
  const dummy = (hid: number) => hwState.get(hid)?.rule === 'nx.hardware.dummy' || /dummy/i.test(String(hw.get(hid)?.Name ?? ''));
  // a placeholder runner (Tele, Quadro) is priced as the dump prices it, ₹0.01 (PD, 6 Nov 2026, 1a: "only use that")
  let placeholders = 0;
  const placeholderPart = (hid: number) => {
    if (parts[hid]) return parts[hid];
    const p = hwPrice.get(hid), h = hw.get(hid);
    if (!h || p === undefined || !(p >= 0)) return null;
    placeholders++;
    return (parts[hid] = rate(`nx.hardware.hid-${hid}`, p, UNITS[lc(h.UOM)] ?? 'piece', `${String(h.Name).trim()}, Nucleus's placeholder price`, `hardware ${hid} (a placeholder: priced as the dump prices it)`));
  };

  // kits: each module's construction hardware and its front combination's, part by part (nx.price.kit)
  const kitParts = new Map<number, Row[]>();
  for (const r of all(stage, `select ParentID, HID, Qty, Formula from subassemblies where ParentType = 'Hardware Group'`)) kitParts.set(num(r.ParentID), [...(kitParts.get(num(r.ParentID)) ?? []), r]);
  const expand = (rows: Row[], from: ModuleKitPart['from']): ModuleKitPart[] => rows.flatMap((h) => {
    const kit = kitParts.get(num(h.HID));
    const list = kit ? kit.map((k) => ({ hid: num(k.HID), qty: num(k.Qty) * (num(h.Qty) || 1), formula: k.Formula ? String(k.Formula) : null })) : [{ hid: num(h.HID), qty: num(h.Qty), formula: h.Formula ? String(h.Formula) : null }];
    // a placeholder drawer runner (Nucleus's ₹0.01 Tele or Quadro runner) stands for hardware Nucleus doesn't price: it
    // is kept, marked, so the module's drawers are said to have no Nucleus price; other placeholders are left out
    const runner = (hid: number) => /runner|channel|slide/i.test(String(hw.get(hid)?.Name ?? ''));
    return list.filter((x) => !dummy(x.hid) || runner(x.hid)).map((x) => ({ part: x.hid, code: hwState.get(x.hid)?.v2 ?? null, name: String(hw.get(x.hid)?.Name ?? x.hid).trim(), qty: x.qty, ...(x.formula ? { formula: x.formula } : {}), ...(dummy(x.hid) ? { placeholder: true } : {}), from }));
  });
  const cct = new Map(all(stage, 'select CSubTID, CCTID from cabinetsubtypes').map((r) => [num(r.CSubTID), num(r.CCTID)]));
  const cctHw = new Map<number, Row[]>();
  for (const r of all(stage, 'select CCTID, HID, Qty, Formula from cabinetconstructiontypehardwares')) cctHw.set(num(r.CCTID), [...(cctHw.get(num(r.CCTID)) ?? []), r]);
  const stsHw = new Map<number, Row[]>();
  for (const r of all(stage, 'select STSID, HID, Qty, Formula from shuttersubtypehardware')) stsHw.set(num(r.STSID), [...(stsHw.get(num(r.STSID)) ?? []), r]);
  const stsName = new Map(all(stage, 'select STSID, Name from shuttersubtypes').map((r) => [num(r.STSID), String(r.Name).trim()]));
  const stsOf = new Map<number, number[]>();
  for (const r of all(stage, 'select CSubTID, STSID from cabinetshuttersubtypes')) stsOf.set(num(r.CSubTID), [...(stsOf.get(num(r.CSubTID)) ?? []), num(r.STSID)]);
  // drawer systems behind drawer fronts, and the ones each module offers (nx.price.drawer)
  const stCode = new Map(all(stage, 'select STID, Code from shuttertypes').map((r) => [num(r.STID), String(r.Code ?? '').trim()]));
  const accTypes = new Map<number, string[]>();
  for (const r of all(stage, 'select AID, STID from accessoryassemblyshuttertype')) accTypes.set(num(r.AID), [...(accTypes.get(num(r.AID)) ?? []), stCode.get(num(r.STID)) ?? '']);
  const accOffer = new Map<number, number[]>(), offerCount = new Map<number, number>();
  for (const r of all(stage, 'select CSubTID, AID from acccabinets')) {
    accOffer.set(num(r.CSubTID), [...(accOffer.get(num(r.CSubTID)) ?? []), num(r.AID)]);
    if (inside.has(num(r.CSubTID))) offerCount.set(num(r.AID), (offerCount.get(num(r.AID)) ?? 0) + 1);
  }
  const accParts = new Map<number, Row[]>();
  for (const r of all(stage, 'select AID, HID, Qty, Formula from acchardwares')) accParts.set(num(r.AID), [...(accParts.get(num(r.AID)) ?? []), r]);
  const accPanels = new Map<number, Row[]>();
  for (const r of all(stage, 'select ap.AID, ap.Qty, p.Name, p.Width, p.Height, p.Depth, p.Thickness, p.PanelType from accpanels ap join panels p on p.PID = ap.PID where coalesce(ap.IsOptional, 0) = 0')) accPanels.set(num(r.AID), [...(accPanels.get(num(r.AID)) ?? []), r]);
  const accessories: Record<string, NucleusAccessory> = {};
  let accNone = 0;
  for (const a of all(stage, 'select * from accessories where IsEnabled = 1 and coalesce(IsAddOn, 0) = 0')) {
    const name = String(a.Name).trim(), types = accTypes.get(num(a.AID)) ?? [];
    if (!String(a.Brands ?? '').split('|').includes(brand) || !/drawer|slimbox|tandem|innotech|avantech/i.test(name) || /basket|grinder|glass shutter/i.test(name) || !types.some((t) => /DF$/i.test(t))) continue;
    const ps = (accParts.get(num(a.AID)) ?? []).filter((x) => !dummy(num(x.HID)));
    if (!ps.length || ps.some((x) => !partOf(num(x.HID)))) { accNone++; continue; }
    accessories[a.AID] = {
      name, make: String(a.Make ?? '').trim(), h: [num(a.MinHeight), num(a.MaxHeight)], d: [num(a.MinDepth), num(a.MaxDepth)], types, rank: offerCount.get(num(a.AID)) ?? 0,
      parts_total: Math.round(ps.reduce((n, x) => n + num(x.Qty || 1) * hwPrice.get(num(x.HID))!, 0) * 100) / 100,
      parts: ps.map((x) => ({ part: num(x.HID), name: String(hw.get(num(x.HID))?.Name ?? x.HID).trim(), qty: num(x.Qty) || 1, ...(x.Formula ? { formula: String(x.Formula) } : {}) })),
      panels: (accPanels.get(num(a.AID)) ?? []).map((p) => ({ name: String(p.Name).trim(), type: String(p.PanelType ?? '').trim(), thickness: num(p.Thickness) || 18, w: String(p.Width ?? ''), h: String(p.Height ?? ''), d: String(p.Depth ?? ''), qty: num(p.Qty) || 1 })),
    };
  }
  note('nx.price.drawer', 'accessory', '*', `${Object.keys(accessories).length} drawer systems`, 'in', `HomeLane's, priced in full; ${accNone} left out for a part with no usable price`);
  const drawers = new Map<number, number[]>();
  const kits = new Map<number, ModuleKitPart[]>();
  let unpriced = 0;
  for (const m of [...inside, ...Object.keys(aliases).map(Number)]) {
    const combo = o.combos?.get(m);
    const sts = (stsOf.get(m) ?? []).filter((s) => !combo || stsName.get(s) === combo).slice(0, 1);
    const kit = [...expand(cctHw.get(cct.get(m)!) ?? [], 'construction'), ...sts.flatMap((s) => expand(stsHw.get(s) ?? [], 'fronts'))];
    for (const k of kit) if (k.placeholder) placeholderPart(k.part); else if (!partOf(k.part)) unpriced++;
    kits.set(m, kit);
    const own = (accOffer.get(m) ?? []).filter((id) => accessories[id]), twin = aliases[m] ? (accOffer.get(aliases[m]) ?? []).filter((id) => accessories[id]) : [];
    if (own.length || twin.length) drawers.set(m, (own.length ? own : twin).sort((a, b) => a - b));
  }
  // wardrobe internals: every set offered to a module in, its parts priced (N11)
  const hwName = (hid: number) => String(hw.get(hid)?.Name ?? hid).trim();
  const internals = internalSets(stage, { dummy, priced: (hid) => !!partOf(hid), kits: kitParts, hwName });
  const offeredSets = new Set<number>();
  for (const r of all(stage, 'select CSubTID, WISID from wardrobeinternalsetcabinets')) if (inside.has(num(r.CSubTID)) || aliases[num(r.CSubTID)]) offeredSets.add(num(r.WISID));
  let insParts = 0;
  for (const id of offeredSets) for (const k of internals.kitOf(id)) if (k.placeholder ? placeholderPart(k.part) : partOf(k.part)) insParts++;
  note('nx.internals.default', 'internals', '*', `${offeredSets.size} internal sets`, 'in', `offered to HomeLane's wardrobes; ${insParts} part lines priced`);
  note('nx.price.kit', 'kit', '*', `${kits.size} kits`, 'in', `${[...kits.values()].reduce((n, k) => n + k.length, 0)} parts; ${unpriced} part lines with no usable Nucleus price (those modules keep V2's own price)`);

  // the fixed choices: the B1S sample's hinge, screws, handle and leg (nx.price.hinge, handle, leg)
  const handleRows = new Map(all(stage, 'select HandleID, Name, Make, MfgCode, IsDiscontinued from handles').map((r) => [num(r.HandleID), r]));
  const handlePrice = new Map(all(stage, 'select HandleID, BasePrice from handleprices').map((r) => [num(r.HandleID), num(r.BasePrice)]));
  const handles: Record<string, string> = {};
  const handleKey = (id: number) => {
    const h = handleRows.get(id), p = handlePrice.get(id);
    if (!h || !usable(p)) return null;
    return (handles[id] = rate(`nx.handle.${slug(h.Make)}-${slug(h.MfgCode || h.Name)}`, p!, 'piece', `${String(h.Name).trim()}, Nucleus base`, `handle ${id}`));
  };
  // a knob: the one HomeLane's products offer most, through their handle categories
  const catProducts = new Map<number, number>();
  for (const r of all(stage, 'select HCID, PRID from handlecategoryproducts')) if (products.has(num(r.PRID))) catProducts.set(num(r.HCID), (catProducts.get(num(r.HCID)) ?? 0) + 1);
  const knobs = new Map<number, number>();
  for (const r of all(stage, 'select HCID, HandleID from handlecategoryhandles')) {
    const h = handleRows.get(num(r.HandleID));
    if (!h || num(h.IsDiscontinued) === 1 || !/knob/i.test(String(h.Name)) || !usable(handlePrice.get(num(r.HandleID)))) continue;
    knobs.set(num(r.HandleID), (knobs.get(num(r.HandleID)) ?? 0) + (catProducts.get(num(r.HCID)) ?? 0));
  }
  const knob = [...knobs].sort((a, b) => b[1] - a[1] || a[0] - b[0])[0]?.[0];
  const fixed: NucleusPricing['fixed'] = {
    laminate_types: [], hinge: 11778, hinge_screw: 10740, screws_per_hinge: 5, handle_screw: 10738, screws_per_handle: 2,
    handle: { bar: 10260, ...(knob ? { knob } : {}) }, leg: 10001, shutter_mm: SHUTTER_MM,
  };
  for (const [k, id] of Object.entries(fixed.handle)) if (!handleKey(id)) note('nx.price.handle', 'handle', id, k, 'none', 'no usable Nucleus price');
  else note('nx.price.handle', 'handle', id, k, 'in', String(handleRows.get(id)!.Name).trim());
  for (const id of [fixed.hinge, fixed.hinge_screw, fixed.handle_screw]) if (!partOf(id)) note('nx.price.hinge', 'part', id, String(hw.get(id)?.Name ?? id), 'none', 'no usable Nucleus price');
  legKey(fixed.leg);

  // a part V2's items name, by make and maker's code (nx.price.hinge)
  const models: Record<string, string> = {};
  for (const n of o.named ?? []) {
    const k = `${lc(n.make)}|${lc(n.part_no)}`;
    if (k in models) continue;
    const h = [...hw.values()].filter((x) => slug(x.Make) === slug(n.make) && lc(x.MfgCode) === lc(n.part_no)).sort((a, b) => num(a.HID) - num(b.HID));
    const key = h.map((x) => partOf(num(x.HID))).find(Boolean);
    if (key) { models[k] = key; note('nx.price.hinge', 'part', h[0].HID, `${n.make} ${n.part_no}`, 'in', `${String(h[0].Name).trim()} at ₹${hwPrice.get(num(h[0].HID))}`); }
    else note('nx.price.hinge', 'part', k, `${n.make} ${n.part_no}`, 'reference', h.length ? 'Nucleus has it with no usable price: the reference hinge' : 'not in Nucleus: the reference hinge');
  }

  // fronts: the laminate finish types, their cores (nx.price.front-core), faces (nx.price.face), bands and the inside laminate
  const finishTypes = new Map(all(stage, 'select FTID, Name, Types, IsEnabled from finishtypes').map((r) => [num(r.FTID), r]));
  const ftV2 = new Map(all(crosswalk, `select nucleus, v2 from xwalk where kind = 'finish' and state in ('known', 'new')`).map((r) => [num(r.nucleus), String(r.v2)]));
  fixed.laminate_types = [...ftV2].filter(([ft, v2]) => v2 === 'laminate' && /shutter/i.test(String(finishTypes.get(ft)?.Types ?? ''))).map(([ft]) => ft).sort((a, b) => a - b);
  const series = new Map(all(stage, 'select FTSID, FTID, Name, Thickness from finishtypeseries').map((r) => [num(r.FTSID), r]));
  const shadeRows = new Map(all(stage, 'select FTSSID, FTSID, Name, IsEnabled from finishtypeseriesshades').map((r) => [num(r.FTSSID), r]));
  const ebRows = new Map(all(stage, 'select EBID, EBName, Thickness, Width from edgebandings').map((r) => [num(r.EBID), r]));
  const shadeBands = new Map<number, number[]>();
  for (const r of all(stage, 'select FTSSID, EBID from shadeedgebandmap')) shadeBands.set(num(r.FTSSID), [...(shadeBands.get(num(r.FTSSID)) ?? []), num(r.EBID)]);
  // a shade's band: the narrowest of its bands at least 22 mm wide, then the thinnest, not a dummy (nx.price.front-band)
  const bandOf = (ftssid: number): string | null => {
    const bs = (shadeBands.get(ftssid) ?? []).map((id) => ebRows.get(id)).filter((e) => e && !/dummy/i.test(String(e.EBName)) && num(e.Width) >= 22 && bands[num(e.EBID)]);
    bs.sort((a, b) => num(a!.Width) - num(b!.Width) || num(a!.Thickness) - num(b!.Thickness) || num(a!.EBID) - num(b!.EBID));
    return bs[0] ? bands[num(bs[0].EBID)] : null;
  };
  const corefin = new Map<number, number[]>();
  for (const r of all(stage, 'select CMID, FTID from corematerialfinishes')) corefin.set(num(r.FTID), [...(corefin.get(num(r.FTID)) ?? []), num(r.CMID)]);
  const v2Of = new Map(material.map((m) => [num(m.nucleus), String(m.v2)]));
  const fronts: NucleusPricing['fronts'] = {};
  const backThk = 1;
  for (const ft of fixed.laminate_types) {
    const faceThk = Math.min(...[...series.values()].filter((s) => num(s.FTID) === ft && num(s.Thickness) > 0).map((s) => num(s.Thickness)), 1);
    for (const b of [...new Set([...v2Boards, 'bwr-plywood'])]) {
      const cand = (corefin.get(ft) ?? []).filter((cm) => (shutterBy.get(cm) ?? 0) > 0).flatMap((cm) => {
        const priced = coreRows.filter((r) => num(r.CMID) === cm && boardKey.has(num(r.CMRID)));
        if (!priced.length) return [];
        const r = priced.sort((x, y) => Math.abs(num(x.Thickness) + faceThk + backThk - SHUTTER_MM) - Math.abs(num(y.Thickness) + faceThk + backThk - SHUTTER_MM))[0];
        return [{ cm, r, key: boardKey.get(num(r.CMRID))!, same: v2Of.get(cm) === b, fam: family(v2Of.get(cm) ?? '') === family(b) }];
      });
      const pool = cand.some((c) => c.same) ? cand.filter((c) => c.same) : cand.filter((c) => c.fam);
      const pick = pool.sort((x, y) => (shutterBy.get(y.cm) ?? 0) - (shutterBy.get(x.cm) ?? 0) || baseValue.get(x.key)! - baseValue.get(y.key)!)[0];
      if (!pick) continue;
      const eb = pick.r.EBID == null || pick.r.EBID === '' ? null : bands[num(pick.r.EBID)] ?? null;
      fronts[`${ft}|${b}`] = { key: pick.key, thk: num(pick.r.Thickness), band: eb, name: `${cmName.get(pick.cm)} ${num(pick.r.Thickness)} mm` };
      note('nx.price.front-core', 'front', `${ft}|${b}`, `${finishTypes.get(ft)?.Name} on ${b}`, pick.same ? 'own board' : 'family', `${cmName.get(pick.cm)} ${num(pick.r.Thickness)} mm (₹${baseValue.get(pick.key)} a sq ft)`);
    }
  }
  // other finishes on their own core (nx.price.front-own-core): one core a finish type, raw ones take the inside laminate
  const OWN = new Set(['acrylic', 'membrane', 'pu']);
  fixed.front_types = Object.fromEntries(fixed.laminate_types.map((ft) => [ft, { back: true, proven: true, name: 'laminate' }]));
  const allRates = new Map(coreRows.map((r) => [num(r.CMRID), r]));
  const corePrice = new Map(all(stage, 'select CMRID, BasePrice from corematerialprices').map((r) => [num(r.CMRID), num(r.BasePrice)]));
  const enabledRates = all(stage, 'select CMRID, CMID, Color, Thickness, EBID from corematerialrates where IsEnabled = 1');
  for (const [ft, v2] of ftV2) {
    if (!OWN.has(v2) || !/shutter/i.test(String(finishTypes.get(ft)?.Type ?? finishTypes.get(ft)?.Types ?? ''))) continue;
    const cores = (corefin.get(ft) ?? []).filter((cm) => (shutterBy.get(cm) ?? 0) > 0);
    if (cores.length !== 1) { note('nx.price.front-own-core', 'front', ft, String(finishTypes.get(ft)?.Name), 'none', `${cores.length} cores for it: no one core`); continue; }
    const rs = enabledRates.filter((r) => num(r.CMID) === cores[0]);
    if (rs.length !== 1) { note('nx.price.front-own-core', 'front', ft, String(finishTypes.get(ft)?.Name), 'none', `its core has ${rs.length} rates`); continue; }
    const r = rs[0], p = corePrice.get(num(r.CMRID)), placeholder = p !== undefined && p <= 0.01;
    // a core N2 didn't take (no HomeLane carcass uses it) gets a rate of its own at Nucleus's base (nx.price.extra)
    const key = boardKey.get(num(r.CMRID)) ?? (usable(p) ? rate(`nx.board.${slug(cmName.get(cores[0]))}.${num(r.Thickness)}`, p!, 'sqft', `${cmName.get(cores[0])} ${num(r.Thickness)} mm ${String(r.Color).trim()}, Nucleus base (a front's own core)`, `core material rate ${r.CMRID}`) : null);
    if (!key && !placeholder) { note('nx.price.front-own-core', 'front', ft, String(finishTypes.get(ft)?.Name), 'none', `${cmName.get(cores[0])} has no usable price`); continue; }
    const raw = /^raw$/i.test(String(r.Color).trim()) && !placeholder;
    fixed.front_types[ft] = { back: raw, proven: false, name: v2 };
    fronts[`${ft}|*`] = { key: placeholder ? null : key, thk: num(r.Thickness), band: r.EBID == null || r.EBID === '' ? null : bands[num(r.EBID)] ?? null, name: `${cmName.get(cores[0])} ${num(r.Thickness)} mm ${String(r.Color).trim()}` };
    note('nx.price.front-own-core', 'front', ft, String(finishTypes.get(ft)?.Name), 'own core', `${fronts[`${ft}|*`].name}${placeholder ? ' (₹0.01: in the finish\'s price)' : ''}${raw ? ', a laminate inside' : ''}`);
  }
  void allRates;
  // each V2 shade's face: its Nucleus shade, the HomeLane laminate one first
  const xs = all(crosswalk, `select nucleus, v2 from xwalk where kind = 'shade' and state in ('known', 'new')`);
  const byV2 = new Map<string, number[]>();
  for (const r of xs) byV2.set(String(r.v2), [...(byV2.get(String(r.v2)) ?? []), num(r.nucleus)]);
  const faceOf = (ftssid: number): NucleusFace | null => {
    const s = shadeRows.get(ftssid), se = s && series.get(num(s.FTSID)), key = shadeKey.get(ftssid);
    if (!s || !se || !key) return null;
    return { key, ft: num(se.FTID), thk: num(se.Thickness) || 1, band: bandOf(ftssid), name: `${finishTypes.get(num(se.FTID))?.Name}, ${String(se.Name).trim()}, ${String(s.Name).trim()}` };
  };
  const rank = (ft: number) => { const i = fixed.laminate_types.indexOf(ft); return i < 0 ? 99 : i; };
  const shades: Record<string, NucleusFace> = {};
  for (const [code, ids] of byV2) {
    const faces = ids.map(faceOf).filter(Boolean) as NucleusFace[];
    faces.sort((a, b) => rank(a.ft) - rank(b.ft) || baseValue.get(a.key)! - baseValue.get(b.key)!);
    if (faces[0]) shades[code] = faces[0];
  }
  // a V2 finish's common face: the HomeLane laminate series most of V2's shades of it are in (nx.price.face)
  const finishes: Record<string, NucleusFace> = {};
  for (const v2f of ['laminate', ...OWN]) {
    const fts = v2f === 'laminate' ? [fixed.laminate_types[0]] : Object.keys(fixed.front_types).map(Number).filter((ft) => ftV2.get(ft) === v2f);
    const pool = Object.values(shades).filter((f) => fts.includes(f.ft));
    const bySeries = new Map<string, NucleusFace[]>();
    for (const f of pool) { const k = f.key.split('.').slice(0, 4).join('.'); bySeries.set(k, [...(bySeries.get(k) ?? []), f]); }
    const top = [...bySeries].filter(([k]) => baseValue.has(k)).sort((a, b) => b[1].length - a[1].length || a[0].localeCompare(b[0]))[0];
    if (!top) continue;
    const bandsOf = new Map<string, number>();
    for (const f of top[1]) if (f.band) bandsOf.set(f.band, (bandsOf.get(f.band) ?? 0) + 1);
    const name = top[1][0].name!.split(', ').slice(0, 2).join(', ');
    finishes[v2f] = { key: top[0], ft: top[1][0].ft, thk: top[1][0].thk, band: [...bandsOf].sort((a, b) => b[1] - a[1])[0]?.[0] ?? null, name };
    note('nx.price.face', 'finish', v2f, v2f, 'common', `${name} (${top[1].length} of V2's ${v2f} shades), ₹${baseValue.get(top[0])} a sq ft`);
  }
  // the laminate inside a front: the cabinet laminate of the carcass colour's name (nx.price.back)
  const cabinetFt = [...finishTypes].filter(([, f]) => /^laminate cabinet$/i.test(String(f.Name).trim()) && num(f.IsEnabled) === 1).map(([ft]) => ft)[0];
  const vp = new Map(all(stage, 'select FTSSID, BasePrice from variantprices').map((r) => [num(r.FTSSID), num(r.BasePrice)]));
  const backs: NucleusPricing['backs'] = {};
  if (cabinetFt) {
    const cab = [...shadeRows.values()].filter((s) => num(s.IsEnabled) === 1 && num(series.get(num(s.FTSID))?.FTID) === cabinetFt && usable(vp.get(num(s.FTSSID))));
    const perSeries = new Map<number, number[]>();
    for (const s of cab) perSeries.set(num(s.FTSID), [...(perSeries.get(num(s.FTSID)) ?? []), vp.get(num(s.FTSSID))!]);
    const common = (ps: number[]) => { const n = new Map<number, number>(); for (const p of ps) n.set(p, (n.get(p) ?? 0) + 1); return [...n].sort((a, b) => b[1] - a[1] || a[0] - b[0])[0][0]; };
    const backOf = (s: Row) => {
      const se = series.get(num(s.FTSID))!, base = common(perSeries.get(num(s.FTSID))!), p = vp.get(num(s.FTSSID))!;
      const sk = `nx.finish.laminate-cabinet.${slug(se.Name)}`;
      rate(sk, base, 'sqft', `Laminate Cabinet, ${String(se.Name).trim()}: Nucleus base for its shades`, `finish series ${se.FTSID} (Laminate Cabinet, ${String(se.Name).trim()})`);
      const key = p === base ? sk : rate(`${sk}.${slug(s.Name)}`, p, 'sqft', `Laminate Cabinet, ${String(se.Name).trim()}, ${String(s.Name).trim()}: Nucleus base`, `shade ${s.FTSSID}`);
      return { key, thk: num(se.Thickness) || 1, name: `Laminate Cabinet, ${String(se.Name).trim()}, ${String(s.Name).trim()}` };
    };
    const colours = new Set(Object.values(carcass).flatMap((c) => c.colours.map(lc)));
    for (const c of colours) {
      const s = cab.filter((x) => lc(x.Name) === c).sort((a, b) => num(a.FTSSID) - num(b.FTSSID))[0];
      if (s) { backs[c] = backOf(s); note('nx.price.back', 'colour', c, c, 'in', backs[c].name); }
    }
    const most = [...perSeries].sort((a, b) => b[1].length - a[1].length || a[0] - b[0])[0];
    const s0 = most && cab.filter((x) => num(x.FTSID) === most[0] && vp.get(num(x.FTSSID)) === common(most[1])).sort((a, b) => num(a.FTSSID) - num(b.FTSSID))[0];
    if (s0) { backs['*'] = backOf(s0); note('nx.price.back', 'colour', '*', 'any other', 'common', backs['*'].name); }
  }

  // each module's product, for a V2 item in a category (nx.price.product)
  const productModules = new Map<number, number>();
  for (const p of Object.keys(markups).map((k) => num(k.split('|')[1]))) productModules.set(p, (productModules.get(p) ?? 0) + 1);
  const votes = new Map<number, Map<string, number>>();
  for (const [m, ps] of productsOf) {
    const c = o.categories.get(m);
    if (!c) continue;
    for (const p of ps) { const v = votes.get(p) ?? new Map(); v.set(c, (v.get(c) ?? 0) + 1); v.set(c.split('.')[0], (v.get(c.split('.')[0]) ?? 0) + 1); votes.set(p, v); }
  }
  const product = (module: number, category: string): { product: number | null; rule: string; detail: string } => {
    if (gone[module]) return { product: null, rule: 'nx.price.gone', detail: gone[module] };
    const ps = productsOf.get(aliases[module] ?? module) ?? [];
    if (!ps.length) return { product: null, rule: 'nx.price.product', detail: `no HomeLane product with a markup in ${cityName}` };
    const by = (k: string) => (p: number) => votes.get(p)?.get(k) ?? 0;
    for (const [k, how] of [[category, `V2 files most of its modules in ${category}`], [category.split('.')[0], `V2 files most of its modules under ${category.split('.')[0]}`]] as const) {
      const score = by(k), best = [...ps].sort((a, b) => score(b) - score(a) || (productModules.get(b) ?? 0) - (productModules.get(a) ?? 0) || a - b)[0];
      if (score(best) > 0) return { product: best, rule: 'nx.price.product', detail: `${products.get(best)}: ${how}` };
    }
    const best = [...ps].sort((a, b) => (productModules.get(b) ?? 0) - (productModules.get(a) ?? 0) || a - b)[0];
    return { product: best, rule: 'nx.price.product', detail: `${products.get(best)}: the module's product with the most modules` };
  };

  const layer: NucleusPricing = {
    city: cityName, source: o.source, markups, products: productRows, aliases, gone, select, boards, lowest, bands, parts, handles, legs, models,
    carcass, fronts, shades, finishes, backs, accessories, gst_on_top: false, near_thickness: true, own_top_priced: true, vanity_top: { material: 'HLS-SER-05-0484', install: 'HLS-SER-06-2088', overhang_mm: 40 }, fixed, round_parts: 0.01, round_to: 0.01,
  };
  // PD, 15 Nov 2026 ("Nearest thickness"): a panel whose board has no rate at its thickness is priced from the same board
  // at its nearest priced thickness, by the millimetre, and said so as assumed
  note('nx.price.near-thickness', 'layer', 'near_thickness', 'A board with no rate at a thickness', 'its nearest thickness, by the mm', "the same board's rate at its nearest priced thickness x the thickness asked over it, marked assumed on the bill (PD, 15 Nov 2026)");
  note('nx.price.gst', 'layer', 'gst_on_top', 'GST', 'as it is', "Nucleus's number is the price; the switch adds GST on top once the team says it is before GST");
  return { layer, rows: layerRows(layer), rates: [...extra.values()], cases, kits, drawers, product, productsOf, internals: internals.pick };
}

/** The layer as policy rows: '<map>:<id>' for each entry of a map, 'general:<field>' for the rest. */
export function layerRows(nx: NucleusPricing): { key: string; value: unknown; source: string }[] {
  const MAP: [string, keyof NucleusPricing][] = [['markup', 'markups'], ['product', 'products'], ['alias', 'aliases'], ['gone', 'gone'], ['accessory', 'accessories'], ['select', 'select'], ['board', 'boards'], ['lowest', 'lowest'], ['band', 'bands'], ['part', 'parts'], ['handle', 'handles'], ['leg', 'legs'], ['model', 'models'], ['carcass', 'carcass'], ['front', 'fronts'], ['shade', 'shades'], ['finish', 'finishes'], ['back', 'backs']];
  const out: { key: string; value: unknown; source: string }[] = [];
  const maps = new Set(MAP.map(([, f]) => f as string));
  for (const [kind, field] of MAP) for (const [id, v] of Object.entries(nx[field] as Record<string, unknown>)) out.push({ key: `${kind}:${id}`, value: v, source: nx.source });
  for (const [k, v] of Object.entries(nx)) if (!maps.has(k)) out.push({ key: `general:${k}`, value: v, source: nx.source });
  return out;
}
