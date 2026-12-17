// Module Analytics: accessories, hardware and the whole dump at a glance (PD, 16 Dec 2026: "add accessories to the list,
// and wherever applicable or possible, add the kind of accessory ... list down all the accessories. See if there are any
// lists of accessories that are not mapping or matching to any of the modules ... bring it to the application so that we
// know what the overall data is that we're dealing with").
// Reads the Nucleus config dump as SKU Creator V2 staged it (staging.sqlite, read-only) and writes .data/accessories.json:
//   - every accessory (name, make, kind, where it applies, sizes, quantities) and the modules it is linked to
//   - each module's accessories, and the hardware Nucleus lists for it: its construction's kit, its shutter subtype's
//   - the hardware catalogue by kind (hinges, channels, lift-ups, push to open, sliding systems, profiles ...)
//   - accessories and hardware nothing links to
//   - every table in the dump: rows, what it holds, whether this app reads it
// Never a price, cost, margin, tax or markup value: those columns are never selected (a table holding them is only named).
// Never a login or credential table (none is staged; any that were would be left out by name, not counted).
//   npm run accessories
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { pathToFileURL } from 'node:url';
import { STAGE, DATA } from './snapshot.mjs';

const DatabaseSync = function (...a) { return new (createRequire(import.meta.url)('node:sqlite').DatabaseSync)(...a); };
export const OUT = path.join(DATA, 'accessories.json');
const NEVER = /user|login|credential|auth|token|password|otp|session/i;
const MONEY = /rate|cost|price|markup|margin|gst|discount|offer/i;

/** the kind of accessory, from the hardware Nucleus builds it from, then its name */
const KINDS = [
  [/drawer system|innotech|avantech|tandem|tandembox|legrabox|metabox|wooden drawer|undermount/i, 'Drawer system'],
  [/shoe rack/i, 'Shoe rack'],
  [/wine glass|glass holder/i, 'Glass holder'],
  [/wire manager|laptop|stationery|foot rest/i, 'Study and home office fitting'],
  [/\bmat+\b/i, 'Mat or liner'],
  [/leveler|leveller/i, 'Leveller'],
  [/utility table|breakfast counter|worktop/i, 'Table or worktop fitting'],
  [/slide track|sliding track|slide out/i, 'Sliding track'],
  [/cutlery|insert|organi[sz]er|tray divider/i, 'Cutlery or drawer insert'],
  [/inner basket|basket/i, 'Basket'],
  [/bottle|tall pull ?out|pantry|larder|cargo|pull ?out|tandem pantry/i, 'Pull-out'],
  [/magic corner|le ?mans|carousel|corner|blind/i, 'Corner fitting'],
  [/lift ?up|lift ?down|aventos|free ?flap|kinvaro|lift/i, 'Lift-up or lift-down fitting'],
  [/rolling shutter|tambour/i, 'Rolling shutter'],
  [/midway|wall rack|rail|hook|spice rack/i, 'Midway or wall rack'],
  [/trouser|tie|belt|saree|jewel|wardrobe|pull ?down|wardrobe lift|hanger|rod/i, 'Wardrobe fitting'],
  [/shelf|shelves/i, 'Shelf'],
  [/waste|bin|dustbin/i, 'Waste bin'],
  [/pan|plate|thali|cup|dish/i, 'Plate, pan or dish rack'],
  [/vent/i, 'Air vent'],
  [/light|led|profile light/i, 'Light'],
  [/lock|safe/i, 'Lock or safe'],
  [/no accessory|crank hinge/i, 'Hinge option'],
];
export function kindOf(name, categories = []) {
  for (const src of [...categories, name]) { const k = KINDS.find(([re]) => re.test(src)); if (k) return k[1]; }
  return 'Other accessory';
}

/** the fittings Nucleus's hardware falls into, so a person can see the options for each */
export const FITTINGS = [
  ['Hinge', (h) => h.IsHinge === 1 || /^hinge/i.test(h.Category)],
  ['Drawer channel', (h) => h.IsChannel === 1 || /^channel|drawer system|runner/i.test(`${h.Category} ${h.Name}`)],
  ['Push to open', (h) => /push[ -]?to[ -]?open|tip[ -]?on|push latch/i.test(`${h.Category} ${h.Name}`)],
  ['Lift-up fitting', (h) => /lift up|lift\/down|aventos|kinvaro|free flap|lift down/i.test(`${h.Category} ${h.Name}`)],
  ['Sliding system', (h) => /sliding|topline|slido/i.test(`${h.Category} ${h.Name}`)],
  ['Folding fitting', (h) => /fold/i.test(`${h.Category} ${h.Name}`)],
  ['Handleless profile', (h) => /handleless|gola|g profile|g-profile/i.test(`${h.Category} ${h.Name}`) || h.IsProfile === 1 || h.IsAluProfile === 1],
  ['Leg or skirting', (h) => h.IsSkirting === 1 || /skirting|plinth|\bleg/i.test(`${h.Category} ${h.Name}`)],
  ['Wall hanger', (h) => /hanger|hanging bracket|suspension/i.test(`${h.Category} ${h.Name}`) && !/basket|rack/i.test(h.Name)],
  ['Flap stay', (h) => /flap stay|stay|flap fitting/i.test(h.Name)],
  ['Glass fitting', (h) => /mirror \/ glass|glass/i.test(h.Category)],
  ['Lock', (h) => /^lock/i.test(h.Category)],
  ['Joinery and screws', (h) => /^fitting - (screw|joinery)/i.test(h.Category)],
];
export const fittingOf = (h) => FITTINGS.find(([, f]) => f(h))?.[0] ?? null;

// what each table is about, by its name, for the dump at a glance
const AREAS = [
  [/^(cabinet|module|citymodules|productcabinets|productmodules|cabinetcopy|cabinetversion|designcorethickness)/, 'Modules and their construction'],
  [/^(acc|addon|stdaccess|stdcabinetaccess|stdshutteracc|cityaccessory|apiaccessories)/, 'Accessories'],
  [/hardware|^subassemblies|^telescopic|^lofthardware|^openshelf/, 'Hardware'],
  [/^wardrobe|^wis/, 'Wardrobes (multi-shutter units and internal sets)'],
  [/^shutter|^stdshutter|^familyshutter/, 'Shutters'],
  [/^(core|panel|backpanel|edgeband|shadeedge|corematerial|citycores|productcores|modulecores)/, 'Boards, panels and edge bands'],
  [/^(finish|cityshades|apishuttercolours)/, 'Finishes and shades'],
  [/^glass|cityglasses/, 'Glass'],
  [/^handle/, 'Handles'],
  [/^leg/, 'Legs'],
  [/^(design|subdesign)/, 'Designs (non-modular: panelling, ceilings, decor)'],
  [/^(ambience|appliance|room)/, 'Rooms, appliances and decor items'],
  [/^(city|cities|price|variant|delta|offers|uom|hsn)/, 'Cities, price versions and pricing rules'],
  [/^(sap|erp|notify|material|apiunits|apicore)/, 'SAP and ERP links'],
  [/^(products|project)/, 'Products and project services'],
  [/^(publish|s3|reports|synapse|_manifest)/, 'Publishing and system'],
];
// the tables the app reads, and which of its parts reads them
const READS = {
  'src/snapshot.mjs': ['cabinetsubtypes', 'cabinettypes', 'cabinetshuttertypes', 'shuttercombinations', 'shuttersubtypes', 'cabinetconstructiontypes', 'cities', 'products', 'modulemap', 'citymodules', 'variantmarkups', 'cabinetsubtypesizes'],
  'src/construct.mjs (V2\'s code)': ['cabinetconstructiontypeassemblies', 'shuttersubtypedims', 'panels', 'paneltypes'],
  'src/accessories.mjs': ['accessories', 'acccabinets', 'addonaccessories', 'acchardwares', 'accessoryassemblyshuttertype', 'hardwares', 'subassemblies', 'cabinetconstructiontypehardwares', 'shuttersubtypehardware', 'wardrobeinternalsets', 'wardrobeinternalsetaccessories', 'wardrobeinternalsethardware', 'cabinetconstructiontypehandles', 'handles', 'legs'],
};

const clean = (s) => String(s ?? '').replace(/\s+/g, ' ').replace(/[.\s]+$/, '').trim();

export function extract(stage = STAGE) {
  const db = new DatabaseSync(path.join(stage, 'staging.sqlite'), { readOnly: true });
  const all = (sql, ...p) => db.prepare(sql).all(...p);
  const manifest = JSON.parse(fs.readFileSync(path.join(stage, 'manifest.json'), 'utf8'));

  // hardware: names, makes and kinds only (Rate, Cost, Margin and the taxes are never selected)
  const hw = new Map(all('select HID, Name, Make, MfgCode, Category, HType, Motion, IsHinge, IsChannel, IsAluProfile, IsSkirting, IsProfile, IsEnabled, Brands from hardwares').map((h) => [Number(h.HID), h]));
  const hwOut = (h, qty, formula) => ({ id: Number(h.HID), name: clean(h.Name), make: clean(h.Make) || null, category: clean(h.Category) || null, type: clean(h.HType) || null, motion: clean(h.Motion) || null, fitting: fittingOf(h), qty: qty == null ? null : Number(qty), formula: clean(formula) || null });
  // a hardware group (Nucleus's kit) opened one level: the parts it is made of
  const groupParts = new Map();
  for (const r of all("select ParentID, HID, Qty, Formula from subassemblies where ParentType = 'Hardware Group'")) {
    const h = hw.get(Number(r.HID)); if (!h) continue;
    const k = Number(r.ParentID); if (!groupParts.has(k)) groupParts.set(k, []);
    groupParts.get(k).push(hwOut(h, r.Qty, r.Formula));
  }
  const expand = (h, qty, formula) => {
    const parts = groupParts.get(Number(h.HID));
    return { ...hwOut(h, qty, formula), parts: parts ?? null };
  };

  // accessories
  const accRows = all('select AID, Name, Make, MinHeight, MaxHeight, Width, MinWidth, MaxWidth, MinDepth, MaxDepth, MinCabinetHeight, MaxCabinetHeight, IsAddOn, MinQty, MaxQty, ApplicableToWall, ApplicableToTall, ApplicableToBase, IsCabinet, IsShutter, IsWardrobeAcc, IsEnabled, TCMake, TCMotion, IsHingeHoleNotRequired, Brands from accessories');
  const accHw = new Map();
  for (const r of all('select AID, HID, Qty, Formula from acchardwares')) { const h = hw.get(Number(r.HID)); if (!h) continue; const k = Number(r.AID); if (!accHw.has(k)) accHw.set(k, []); accHw.get(k).push(hwOut(h, r.Qty, r.Formula)); }
  const accMods = new Map(), modAcc = new Map();
  for (const r of all('select CSubTID, AID from acccabinets')) {
    const a = Number(r.AID), m = Number(r.CSubTID);
    if (!accMods.has(a)) accMods.set(a, new Set()); accMods.get(a).add(m);
    if (!modAcc.has(m)) modAcc.set(m, new Set()); modAcc.get(m).add(a);
  }
  const addonOf = new Map();
  for (const r of all('select AID, MainAID from addonaccessories')) { const a = Number(r.AID); if (!addonOf.has(a)) addonOf.set(a, new Set()); addonOf.get(a).add(Number(r.MainAID)); }
  const accShutter = new Map();
  for (const r of all('select AID, count(*) n from accessoryassemblyshuttertype group by AID')) accShutter.set(Number(r.AID), Number(r.n));
  const wisAcc = new Map();
  for (const r of all('select AID, count(distinct WISID) n from wardrobeinternalsetaccessories group by AID')) wisAcc.set(Number(r.AID), Number(r.n));

  const yes = (v) => Number(v) === 1;
  const range = (a, b) => (Number(a) || Number(b) ? [Number(a) || 0, Number(b) || 0] : null);
  const accessories = accRows.map((a) => {
    const id = Number(a.AID), parts = accHw.get(id) ?? [];
    const cats = parts.filter((p) => p.type === 'Accessory' || !/fitting|dummy|screw|joinery/i.test(p.category ?? '')).map((p) => p.category).filter(Boolean);
    const applies = [yes(a.ApplicableToBase) && 'base', yes(a.ApplicableToWall) && 'wall', yes(a.ApplicableToTall) && 'tall', yes(a.IsWardrobeAcc) && 'wardrobe'].filter(Boolean);
    const mods = accMods.get(id)?.size ?? 0, addTo = [...(addonOf.get(id) ?? [])], sets = wisAcc.get(id) ?? 0;
    return {
      id, name: clean(a.Name), make: clean(a.Make) && !/^(na|-+|\d+)$/i.test(clean(a.Make)) ? clean(a.Make) : null,
      kind: kindOf(clean(a.Name), cats), enabled: yes(a.IsEnabled), addon: yes(a.IsAddOn) || addTo.length > 0,
      applies, on: [yes(a.IsCabinet) && 'cabinet', yes(a.IsShutter) && 'shutter'].filter(Boolean),
      width: Number(a.Width) || null, widthRange: range(a.MinWidth, a.MaxWidth), height: range(a.MinHeight, a.MaxHeight), depth: range(a.MinDepth, a.MaxDepth), cabinetHeight: range(a.MinCabinetHeight, a.MaxCabinetHeight),
      qty: range(a.MinQty, a.MaxQty), motion: clean(a.TCMotion) || null, channelMake: clean(a.TCMake) || null, noHingeHoles: yes(a.IsHingeHoleNotRequired),
      brands: clean(a.Brands) || null, modules: mods, addonTo: addTo, wardrobeSets: sets, shutterTypes: accShutter.get(id) ?? 0,
      hardware: parts.map(({ name, make, category, qty }) => ({ name, make, category, qty })),
      linked: mods > 0 || addTo.length > 0 || sets > 0,
    };
  });

  // each module: its accessories, its construction's kit, its shutter subtype's hardware, its handles
  const mods = all('select CSubTID, CCTID, STSID from cabinetsubtypes');
  const cctHw = new Map(), stsHw = new Map(), cctHandles = new Map();
  for (const r of all('select CCTID, HID, Qty, Formula from cabinetconstructiontypehardwares')) { const h = hw.get(Number(r.HID)); if (!h) continue; const k = Number(r.CCTID); if (!cctHw.has(k)) cctHw.set(k, []); cctHw.get(k).push(expand(h, r.Qty, r.Formula)); }
  for (const r of all('select STSID, HID, Qty, Formula from shuttersubtypehardware')) { const h = hw.get(Number(r.HID)); if (!h) continue; const k = Number(r.STSID); if (!stsHw.has(k)) stsHw.set(k, []); stsHw.get(k).push(expand(h, r.Qty, r.Formula)); }
  const handleNames = new Map(all('select HandleID, Name, Make, HandleType from handles').map((h) => [Number(h.HandleID), { name: clean(h.Name), make: clean(h.Make) || null, type: clean(h.HandleType) || null }]));
  for (const r of all('select CCTID, HandleID, Qty from cabinetconstructiontypehandles')) { const k = Number(r.CCTID); if (!cctHandles.has(k)) cctHandles.set(k, []); const h = handleNames.get(Number(r.HandleID)); if (h) cctHandles.get(k).push({ ...h, qty: Number(r.Qty) || null }); }
  // each kit is kept once, by its construction or shutter subtype; a module names which it has
  const modules = {};
  for (const m of mods) {
    const id = Number(m.CSubTID), cct = Number(m.CCTID), sts = Number(m.STSID);
    modules[id] = { accessories: [...(modAcc.get(id) ?? [])].sort((a, b) => a - b), kit: cctHw.has(cct) ? cct : null, shutterKit: stsHw.has(sts) ? sts : null, handles: cctHandles.has(cct) ? cct : null };
  }
  const kits = Object.fromEntries(cctHw), shutterKits = Object.fromEntries(stsHw), handleSets = Object.fromEntries(cctHandles);

  // the hardware catalogue by fitting, and by Nucleus's own category
  const linkedHw = new Set();
  for (const list of [...cctHw.values(), ...stsHw.values()]) for (const h of list) { linkedHw.add(h.id); for (const p of h.parts ?? []) linkedHw.add(p.id); }
  for (const list of accHw.values()) for (const h of list) linkedHw.add(h.id);
  for (const list of groupParts.values()) for (const h of list) linkedHw.add(h.id);
  for (const r of all('select HID from wardrobeinternalsethardware union select HID from wardrobemultihardware union select HID from subdesignhardware union select HID from subassemblies')) linkedHw.add(Number(r.HID));
  const fittings = FITTINGS.map(([name]) => {
    const items = [...hw.values()].filter((h) => fittingOf(h) === name);
    return { name, total: items.length, enabled: items.filter((h) => yes(h.IsEnabled)).length, makes: [...new Set(items.map((h) => clean(h.Make)).filter((x) => x && !/^(na|-+|0|dummy|local)$/i.test(x)))].sort(), items: items.filter((h) => yes(h.IsEnabled)).map((h) => ({ name: clean(h.Name), make: clean(h.Make) || null, category: clean(h.Category) || null, motion: clean(h.Motion) || null })).sort((a, b) => a.name.localeCompare(b.name)) };
  });
  const catMap = new Map();
  for (const h of hw.values()) {
    const k = `${clean(h.Category) || '(no category)'}|${clean(h.HType) || '(no type)'}`;
    const c = catMap.get(k) ?? { category: clean(h.Category) || '(no category)', type: clean(h.HType) || '(no type)', total: 0, enabled: 0, linked: 0 };
    c.total++; if (yes(h.IsEnabled)) c.enabled++; if (linkedHw.has(Number(h.HID))) c.linked++;
    catMap.set(k, c);
  }
  const unlinkedHw = [...hw.values()].filter((h) => !linkedHw.has(Number(h.HID)) && yes(h.IsEnabled)).map((h) => ({ name: clean(h.Name), make: clean(h.Make) || null, category: clean(h.Category) || null, type: clean(h.HType) || null }));

  // wardrobe internal sets: how many, and how many carry accessories and hardware
  const wis = all('select count(*) n, sum(case when IsEnabled = 1 then 1 else 0 end) e from wardrobeinternalsets')[0];
  const wisWithAcc = all('select count(distinct WISID) n from wardrobeinternalsetaccessories')[0].n;
  const wisWithHw = all('select count(distinct WISID) n from wardrobeinternalsethardware')[0].n;

  // every table in the dump: rows, area, whether it holds money columns (named only), whether this app reads it
  const readers = new Map();
  for (const [who, tables] of Object.entries(READS)) for (const t of tables) { if (!readers.has(t)) readers.set(t, []); readers.get(t).push(who); }
  const tables = [], leftOut = [];
  for (const { name } of all("select name from sqlite_master where type = 'table' order by name")) {
    if (NEVER.test(name)) { leftOut.push(name); continue; }
    const cols = all(`pragma table_info("${name}")`).map((c) => c.name);
    const rows = Number(all(`select count(*) n from "${name}"`)[0].n);
    tables.push({ name, rows, columns: cols.length, area: AREAS.find(([re]) => re.test(name))?.[1] ?? 'Other', money: cols.some((c) => MONEY.test(c) && !/^(is|allow|has)/i.test(c)), readBy: readers.get(name) ?? [] });
  }

  return {
    at: new Date().toISOString(), source: path.basename(stage), dumped: String(manifest.completed ?? '').slice(0, 10),
    accessories, modules, kits, shutterKits, handleSets, fittings,
    hardware: { total: hw.size, enabled: [...hw.values()].filter((h) => yes(h.IsEnabled)).length, groups: groupParts.size, categories: [...catMap.values()].sort((a, b) => b.total - a.total), unlinked: unlinkedHw },
    wardrobeSets: { total: Number(wis.n), enabled: Number(wis.e), withAccessories: Number(wisWithAcc), withHardware: Number(wisWithHw) },
    tables, leftOut,
  };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const d = extract();
  fs.writeFileSync(OUT, JSON.stringify(d));
  const linked = d.accessories.filter((a) => a.linked).length;
  console.log(JSON.stringify({
    msg: 'accessories, hardware and the dump at a glance', file: path.relative(process.cwd(), OUT),
    accessories: d.accessories.length, linked, notLinked: d.accessories.length - linked,
    modulesWithAccessories: Object.values(d.modules).filter((m) => m.accessories.length).length,
    hardware: d.hardware.total, hardwareEnabledNotLinked: d.hardware.unlinked.length, tables: d.tables.length, leftOut: d.leftOut,
  }, null, 1));
}
