// Catalogue Consolidation: our recommended path (PD, 28 Nov 2026: "our entire system should be built on what is current
// today and the recommended path we are putting into perspective ... more aggressive than [the category team's]
// recommended path"; "our recommendation ... uses inspiration from the transformation document, and we discuss, and
// I edit them as a final thing from our side"). A draft, rule by rule, each with its reason. PD edits it; the catalogue
// leaders make the final call. Nothing here changes Nucleus or any catalogue.

// ---------- boards: what each Nucleus board type is (our reading of the type, its SAP description and the workbook)
// stem: the category team's variant it belongs to (their 13 = 7 grades at regular thickness, 6 thin); null = outside it
export const BOARD_GRADES = {
  'HDF / HDHMR': { stem: 'HDF / HDHMR', use: 'carcass and shutters', ids: [10009, 10056, 10063, 10101, 10055, 10065, 10123, 10124, 10047, 10040, 10054, 10039, 10053, 10045, 10046, 10064, 10015, 10021], confirm: { ids: [10094, 10111, 10080, 10077, 10067, 10095, 10096, 10066, 10097, 10084, 10100, 10079, 10081], why: "DesignCafe's HYDMR and Hydron+ boards read as HDHMR (the workbook's DC HDF / HDHMR is Super SD HMR); to confirm" } },
  MDF: { stem: 'MDF', use: 'shutter core (acrylic, membrane, PU, routed fronts) and thin backs', ids: [10029, 10041, 10010, 10106, 10031, 10028, 10108, 10030, 10023, 10078, 10024, 10026, 10068, 10069, 10114, 10115, 10116] },
  'BWP RT': { stem: 'BWP RT', use: 'waterproof carcass', ids: [10107, 10005, 10109, 10110, 10075], note: 'DesignCafe Super Ply is HomeLane BWP RT (the category team\'s mapping); BWP Ply Flex is BWP without a grade, nearest BWP RT (the workbook)' },
  BWP: { stem: 'BWP', use: 'waterproof carcass (DesignCafe only)', ids: [10071, 10074, 10090, 10091] },
  'BWP Pro Max': { stem: 'BWP Pro Max', use: 'premium waterproof carcass', ids: [10098, 10072], confirm: { ids: [10092, 10093], why: "QP's Waterproof + Ply reads as Super BWP; to confirm" } },
  'BWR ply': { stem: 'BWR Ply', use: 'carcass', ids: [10037, 10002] },
  'Commercial / MR ply': { stem: 'Commercial Ply', use: 'carcass, floor to ceiling, thin backs', ids: [10006, 10017, 10073, 10022, 10070, 10076, 10019, 10112, 10088, 10089] },
  'Particle board / MFC': { stem: null, use: 'carcass (budget lines)', ids: [10052, 10122, 10033, 10038, 10032, 10044] },
  WPC: { stem: null, use: 'wet areas', ids: [10113, 10119] },
  'Acrylic sheet': { stem: null, use: 'a front material, sold as a board', ids: [10103, 10051] },
  'Birch ply': { stem: null, use: 'exposed ply (DesignCafe)', ids: [10099] },
  'Solid and rubber wood': { stem: null, use: 'solid timber parts', ids: [10016, 10082, 10083] },
  'EW prelam (Dealer)': { stem: null, use: "the dealer channel's prelam boards", ids: [10105, 10102] },
  'QP standard board': { stem: null, use: "QP's standard board", confirm: { ids: [10085, 10086, 10087, 10121, 10120], why: "QP's Q Standard and Q STD: the material is not stated in Nucleus; to confirm" } },
};
const BY_ID = new Map();
for (const [grade, g] of Object.entries(BOARD_GRADES)) {
  for (const id of g.ids ?? []) BY_ID.set(id, { grade, sure: true });
  for (const id of g.confirm?.ids ?? []) BY_ID.set(id, { grade, sure: false, why: g.confirm.why });
}
/** a board type's grade: by its Nucleus ID, else (a type added after this reading) by its name */
export function gradeOf(typeId, text) {
  const k = BY_ID.get(Number(typeId));
  if (k) return k;
  const u = String(text ?? '').toUpperCase();
  const guess = /ACRYLIC/.test(u) ? 'Acrylic sheet' : /PRO ?MAX|SUPER ?BWP/.test(u) ? 'BWP Pro Max' : /BWP|SUPER ?PLY/.test(u) ? 'BWP RT' : /BWR/.test(u) ? 'BWR ply' : /COMM|MR PLY|COMPLY/.test(u) ? 'Commercial / MR ply' : /HDHMR|HDF|HGP|HYD/.test(u) ? 'HDF / HDHMR' : /MDF|AQS|AQUA/.test(u) ? 'MDF' : /PB|MFC|PARTICLE/.test(u) ? 'Particle board / MFC' : /WPC/.test(u) ? 'WPC' : 'Not read yet';
  return { grade: guess, sure: false, why: 'a board type added after our reading: grade guessed from its name, to confirm' };
}
/** the category team's thickness bands: "6 mm" is every thin board (3.3 to 7.3 mm), "Regular" the rest */
export const bandOf = (t) => (t != null && t < 7.4 ? '6 mm' : 'Regular');

// ---------- our draft rules for boards, in order; the first that applies decides
export const BOARD_RULES = [
  { id: 'B1', t: 'One board per use, shared by both brands', say: 'Every brand or product-line copy of the same physical board (same grade, thickness, colour and finish) merges into one: a board is invisible to the customer, so it should exist once.' },
  { id: 'B2', t: 'Three carcass grades', say: 'HDF / HDHMR, BWR ply and BWP RT: the transformation document\'s three core grades. HDF / HDHMR and BWR ply are A in both brands; BWP RT is the waterproof grade.' },
  { id: 'B3', t: 'One waterproof grade', say: "BWP Pro Max (DC Super BWP) and DesignCafe's own BWP merge into BWP RT: the team already converges DC BWP onto it, and Pro Max moves few boards at HomeLane and none at DesignCafe." },
  { id: 'B4', t: 'Commercial and MR ply leave the carcass', say: 'C in both brands at regular thickness: their homes move to BWR ply. Thin commercial ply merges into the thin boards.' },
  { id: 'B5', t: 'MDF is the front core, not a carcass grade', say: 'Kept once, for acrylic, membrane, PU and routed fronts (A at HomeLane).' },
  { id: 'B6', t: 'Two thin boards', say: 'Thin MDF for dry areas and thin BWP RT for wet areas; every other thin board merges into one of them. The category team keeps five.' },
  { id: 'B7', t: 'Outside the two brands\' core', say: 'Particle board, MFC, WPC and birch ply leave the HomeLane and DesignCafe range unless utilisation shows homes choosing them; acrylic sheet moves to finishes (a front material); solid and rubber wood are special parts, kept until utilisation is in; the dealer channel\'s EW boards and QP\'s standard board are not decided here.' },
  { id: 'B8', t: 'A prelam colour is a finish', say: 'A prelam board is a grade plus a shade; its colours are decided in the shades loop (1.2), not here.' },
  { id: 'B9', t: 'Thickness steps after utilisation', say: 'Which thicknesses each grade keeps is decided once quote utilisation is in (step 3).' },
];
export const BOARD_RULES_VERSION = 'Draft 1, 28 Nov 2026: Claude\'s draft from the transformation document and the data, for PD to edit';

/** our recommendation for one board (a Nucleus row), given its grade, band and whether it copies another row */
export function oursForBoard({ grade, band, families, dupOf }) {
  const hlOrDc = families.includes('HomeLane') || families.includes('DesignCafe');
  if (!hlOrDc) return { action: 'Not decided here', rule: 'B7', why: 'outside HomeLane and DesignCafe (dealer channel or another brand only)' };
  if (dupOf) return { action: 'Merge', into: dupOf, rule: 'B1', why: 'the same physical board as another row: kept once' };
  const thin = band === '6 mm';
  if (thin) {
    if (grade === 'MDF') return { action: 'Keep', target: 'Thin MDF', rule: 'B6', why: 'one of the two thin boards (dry areas)' };
    if (grade === 'BWP RT') return { action: 'Keep', target: 'Thin BWP RT', rule: 'B6', why: 'one of the two thin boards (wet areas)' };
    if (['BWP', 'BWP Pro Max', 'BWR ply', 'Commercial / MR ply', 'HDF / HDHMR'].includes(grade)) return { action: 'Merge', target: grade === 'HDF / HDHMR' || grade === 'Commercial / MR ply' ? 'Thin MDF' : 'Thin BWP RT', rule: 'B6', why: 'two thin boards only' };
  }
  switch (grade) {
    case 'HDF / HDHMR': case 'BWR ply': case 'BWP RT': return { action: 'Keep', target: grade, rule: 'B2', why: 'one of the three carcass grades' };
    case 'BWP': case 'BWP Pro Max': return { action: 'Merge', target: 'BWP RT', rule: 'B3', why: 'one waterproof grade' };
    case 'Commercial / MR ply': return { action: 'Discontinue', target: 'BWR ply', rule: 'B4', why: 'C in both brands: homes move to BWR ply' };
    case 'MDF': return { action: 'Keep', target: 'MDF (front core)', rule: 'B5', why: 'the front core' };
    case 'Particle board / MFC': case 'WPC': case 'Birch ply': return { action: 'Discontinue', rule: 'B7', why: 'outside the core range, unless utilisation shows homes choosing it' };
    case 'Acrylic sheet': return { action: 'Move', target: 'Finishes: acrylic', rule: 'B7', why: 'a front material, decided with finishes' };
    case 'Solid and rubber wood': return { action: 'Decide later', rule: 'B7', why: 'special parts: kept until utilisation is in' };
    default: return { action: 'Not decided here', rule: 'B7', why: 'material to confirm first' };
  }
}

// ---------- laminates, prelam and the other shades: our draft rules, in order
export const SHADE_RULES = [
  { id: 'S1', t: 'One laminate, listed once', say: 'The same laminate (one maker code) listed under several finish types, such as Laminate, Laminate-DC, Laminate 12-DC and Laminate 4-DC, merges into one: a thickness or a brand is a setting, not a new shade.' },
  { id: 'S2', t: 'One laminate for a décor both brands sell', say: "Where the category team found the same décor in HomeLane and DesignCafe under two maker codes, the one fewer homes chose merges into the other: one physical laminate, listed in both brands." },
  { id: 'S3', t: 'No home in 12 months: discontinue', say: 'A décor or laminate no home chose in either brand in 12 months (the agreed rule), and older than 6 months, is discontinued.' },
  { id: 'S4', t: 'Too new to judge', say: 'Created in the last 6 months: kept until it has had a fair run.' },
  { id: 'S5', t: 'The rest: kept for now', say: 'Everything homes chose stays until the cut-off by share of homes is set, once every material is listed (configurable, as agreed).' },
  { id: 'S6', t: 'A prelam colour is a décor on a board', say: 'Prelam colours follow the same rules as laminates: the board grade is decided in loop 1.1, the colour here.' },
];
export const SHADE_RULES_VERSION = 'Draft 1, 28 Nov 2026: Claude\'s draft from the transformation document and the data, for PD to edit';

/** our draft for one décor (a team item) or one laminate the team's list does not have */
export function oursForShade({ item, phys }) {
  if (item.team && !item.linked) return { action: 'Not in Nucleus', rule: '', why: 'the team lists it, but no live Nucleus laminate carries its maker code' };
  const hl = item.use.HL?.homes ?? 0, dc = item.use.DC?.homes ?? 0;
  if (!hl && !dc) {
    const recent = item.created && item.created > '2026-05-28';
    return recent ? { action: 'Keep for now', rule: 'S4', why: `created ${item.created}: too new to judge` } : { action: 'Discontinue', rule: 'S3', why: 'no home chose it in 12 months, in either brand' };
  }
  const H = item.team?.HL, D = item.team?.DC;
  if (H?.physical && D?.physical && H.physical !== D.physical) {
    const [from, into] = hl >= dc ? [D, H] : [H, D];
    return { action: 'Keep for now', rule: 'S2', why: `one laminate for both brands: ${from.code} (${from.make || 'its maker'}) merges into ${into.code} (${into.make || 'its maker'})`, merge: { from: from.physical, into: into.physical } };
  }
  return { action: 'Keep for now', rule: item.group === 'pre' ? 'S6' : 'S5', why: `chosen by ${hl ? `${hl.toLocaleString('en-IN')} HomeLane` : ''}${hl && dc ? ' and ' : ''}${dc ? `${dc.toLocaleString('en-IN')} DesignCafe` : ''} homes: kept until the cut-off is set` };
}

export const RULES_VERSION = 'Draft 1, 28 Nov 2026: Claude\'s draft from the transformation document and the data, for PD to edit';
// ---------- edge bands: our draft rules, in order
export const EDGE_RULES = [
  { id: 'E1', t: 'One edge band, listed once', say: 'The same edge band (make, maker code, thickness, width) listed more than once merges into one.' },
  { id: 'E2', t: 'An edge band follows its shades', say: 'An edge band matched only to shades our draft discontinues goes with them; one matched to a kept shade stays while that shade does.' },
  { id: 'E3', t: 'No home in 12 months: discontinue', say: 'An edge band on no home\'s quote in 12 months, older than 6 months, is discontinued.' },
  { id: 'E4', t: 'Fewer thicknesses and widths', say: 'Which thickness and width steps stay (0.8 mm for carcass, 1 or 2 mm for shutters) is decided with the modules, once their construction is in (step 2).' },
  { id: 'E5', t: 'The rest: kept for now', say: 'Everything homes chose stays until the cut-off by share of homes is set.' },
];
export function oursForEdgeband({ item }) {
  const hl = item.use.HL?.homes ?? 0, dc = item.use.DC?.homes ?? 0, so = item.shadeOurs ?? [];
  if (so.length && so.every((a) => a === 'Discontinue')) return { action: 'Discontinue', rule: 'E2', why: 'every shade it is matched to is discontinued in our draft' };
  if (!hl && !dc) return item.created && item.created > '2026-05-28' ? { action: 'Keep for now', rule: 'E3', why: `created ${item.created}: too new to judge` } : { action: 'Discontinue', rule: 'E3', why: 'on no home\'s quote in 12 months' };
  return { action: 'Keep for now', rule: 'E5', why: `on ${[hl ? `${hl.toLocaleString('en-IN')} HomeLane` : '', dc ? `${dc.toLocaleString('en-IN')} DesignCafe` : ''].filter(Boolean).join(' and ')} homes' quotes: kept until the cut-off is set` };
}
// ---------- handles: our draft rules, in order
export const HANDLE_RULES = [
  { id: 'H1', t: 'One handle, listed once', say: 'The same handle (make, maker code, size) listed for each brand merges into one row.' },
  { id: 'H2', t: 'One handle library for both brands', say: "The team already finds many handles identical in both brands: one library, listed in both (the team's own V2 opportunity)." },
  { id: 'H3', t: 'No home in 12 months: discontinue', say: 'A handle on no home\'s quote in 12 months, older than 6 months, is discontinued.' },
  { id: 'H4', t: 'Sizes and finishes follow the design', say: 'A design keeps the sizes and finishes homes chose; the rest of its variants go at the cut-off.' },
  { id: 'H5', t: 'The rest: kept for now', say: 'Everything homes chose stays until the cut-off by share of homes is set.' },
];
export function oursForHandle({ item }) {
  const hl = item.use.HL?.homes ?? 0, dc = item.use.DC?.homes ?? 0;
  if (!hl && !dc) return item.created && item.created > '2026-05-28' ? { action: 'Keep for now', rule: 'H3', why: `created ${item.created}: too new to judge` } : { action: 'Discontinue', rule: 'H3', why: 'on no home\'s quote in 12 months' };
  return { action: 'Keep for now', rule: item.team?.HL && item.team?.DC ? 'H2' : 'H5', why: `on ${[hl ? `${hl.toLocaleString('en-IN')} HomeLane` : '', dc ? `${dc.toLocaleString('en-IN')} DesignCafe` : ''].filter(Boolean).join(' and ')} homes' quotes${item.team?.HL && item.team?.DC ? ', one handle for both brands' : ''}: kept until the cut-off is set` };
}

// ---------- hardware and accessories: our draft rules, in order
export const HW_RULES = [
  { id: 'W1', t: 'One part, listed once', say: 'The same part (make and maker code) listed more than once merges into one.' },
  { id: 'W2', t: 'One make for a pair the team reviewed as the same', say: "Where the team's row pairs a HomeLane part with a DesignCafe part, the one fewer homes chose merges into the other (the team does this for its reviewed equivalents too)." },
  { id: 'W3', t: 'No home in 12 months, in no module: discontinue', say: 'A part on no home\'s quote in 12 months and in no module\'s construction, shutter type, wardrobe internal set or design, older than 6 months, is discontinued. A part inside a module reaches homes through it, and is kept until step 2 counts those homes.' },
  { id: 'W4', t: 'A ladder per kind', say: 'Each kind (hinges, channels, sliding systems ...) keeps a good, better and best step; which makes and models fill each step is decided with the modules (step 2).' },
  { id: 'W5', t: 'Kits and consumables follow the modules', say: 'Hardware kits per module, consumables and services are not catalogue choices: they follow the modules and the factory, not decided here.' },
  { id: 'W6', t: 'The rest: kept for now', say: 'Everything homes chose stays until the cut-off by share of homes is set.' },
];
export const ACC_RULES = [
  { id: 'A1', t: 'One accessory, listed once', say: 'The same accessory part (make and maker code) listed more than once merges into one.' },
  { id: 'A2', t: 'One make for a pair the team reviewed as the same', say: "Where the team's row pairs a HomeLane accessory with a DesignCafe one, the one fewer homes chose merges into the other." },
  { id: 'A3', t: 'No home in 12 months, in no module: discontinue', say: 'An accessory on no home\'s quote in 12 months and in no module or wardrobe internal set, older than 6 months, is discontinued; one inside a module is kept until step 2 counts its homes.' },
  { id: 'A4', t: 'A ladder per kind', say: 'Each kind (baskets, pull-outs, drawer systems, inserts ...) keeps a few steps by size and finish; decided with the modules (step 2).' },
  { id: 'A5', t: 'The rest: kept for now', say: 'Everything homes chose stays until the cut-off by share of homes is set.' },
];
export function oursForPart({ item, nonChoice, rules }) {
  const A = rules === 'accessories', R = (w, a) => (A ? a : w);
  if (nonChoice) return { action: 'Not decided here', rule: R('W5', 'A4'), why: 'a hardware kit per module, a consumable or a service: it follows the modules, not a catalogue choice' };
  const hl = item.use.HL?.homes ?? 0, dc = item.use.DC?.homes ?? 0;
  if (!hl && !dc && item.inModules?.length) return { action: 'Keep for now', rule: R('W3', 'A3'), why: `on no quote line of its own, but inside the modules (${item.inModules.join(', ')}): its homes are counted with the modules in step 2` };
  if (!hl && !dc) return item.created && item.created > '2026-05-28' ? { action: 'Keep for now', rule: R('W3', 'A3'), why: `created ${item.created}: too new to judge` } : { action: 'Discontinue', rule: R('W3', 'A3'), why: 'on no home\'s quote in 12 months and in no module' };
  const H = item.team?.HL, D = item.team?.DC;
  if (H?.physical && D?.physical && H.physical !== D.physical) { const [from, into] = hl >= dc ? [D, H] : [H, D]; return { action: 'Keep for now', rule: R('W2', 'A2'), why: `one make for both brands: ${from.name || from.code} merges into ${into.name || into.code}`, merge: { from: from.physical, into: into.physical } }; }
  return { action: 'Keep for now', rule: R('W6', 'A5'), why: `on ${[hl ? `${hl.toLocaleString('en-IN')} HomeLane` : '', dc ? `${dc.toLocaleString('en-IN')} DesignCafe` : ''].filter(Boolean).join(' and ')} homes' quotes: kept until the cut-off is set` };
}

// ---------- glass and legs: our draft rules, in order
export const GLASS_RULES = [
  { id: 'G1', t: 'One glass, listed once', say: 'The same glass (kind, colour, thickness) listed under several wardrobe systems (Armadio, Altus, Flex Armadio, Profi) merges into one: the system is a setting, not a new glass.' },
  { id: 'G2', t: 'No home in 12 months: discontinue', say: 'A glass or leg on no home\'s quote in 12 months, older than 6 months, is discontinued.' },
  { id: 'L1', t: 'One leg per height', say: 'Legs of the same height from several makes (Tyrox, Ebco, local) merge into the one homes chose most.' },
  { id: 'G3', t: 'Lacquered colours with the finishes', say: 'Which lacquered glass colours stay is decided with the brands\' finish ranges (the skins), not glass by glass.' },
  { id: 'G4', t: 'The rest: kept for now', say: 'Everything homes chose stays until the cut-off by share of homes is set.' },
];
export function oursForGlassLeg({ item, best }) {
  const hl = item.use.HL?.homes ?? 0, dc = item.use.DC?.homes ?? 0;
  if (item.group === 'Legs' && best && best !== item && ((best.use.HL?.homes ?? 0) + (best.use.DC?.homes ?? 0)) > hl + dc) return { action: 'Merge', target: best.name, rule: 'L1', why: `one leg per height: merges into ${best.name}, the one homes chose most` };
  if (!hl && !dc) return item.created && item.created > '2026-05-28' ? { action: 'Keep for now', rule: 'G2', why: `created ${item.created}: too new to judge` } : { action: 'Discontinue', rule: 'G2', why: 'on no home\'s quote in 12 months' };
  return { action: 'Keep for now', rule: item.group === 'Lacquered glass' ? 'G3' : 'G4', why: `on ${[hl ? `${hl.toLocaleString('en-IN')} HomeLane` : '', dc ? `${dc.toLocaleString('en-IN')} DesignCafe` : ''].filter(Boolean).join(' and ')} homes' quotes: kept until the cut-off is set` };
}
