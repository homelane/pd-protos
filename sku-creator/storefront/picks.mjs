// The storefront's types (PD, 21 Oct 2026: "The storefront should show every SKU, but also you can sort and filter by
// families, groups, and more"): every live SKU is filed under one type (classify), under a few groups. A type says what it
// is in a line (what) and the words people search it by (words), and names the 2 or 3 units it shows first (units, each
// with its proposed name; auto, spread across a bought category's prices). Names lead with plain English (PD, 21 Oct
// 2026), the code second; a made-to-measure unit's name carries no size, since it is one product at any size in its
// range. A unit no type names is named by rule (plainName): the Librarian's first pass, for the Category team to correct.

export const GROUPS = [
  { key: 'kitchen', label: 'Kitchen' },
  { key: 'bedroom', label: 'Bedroom' },
  { key: 'living', label: 'Living' },
  { key: 'bath', label: 'Bathroom' },
  { key: 'walls', label: 'Walls and ceilings' },
  { key: 'furnishings', label: 'Curtains and blinds' },
  { key: 'furniture', label: 'Loose furniture' },
  { key: 'appliances', label: 'Appliances' },
  { key: 'decor', label: 'Décor' },
];

const u = (code, name) => ({ code, name });

export const TYPES = [
  // ---- kitchen
  { key: 'k-base', group: 'kitchen', label: 'Base cabinets', from: 'items', what: 'Floor-standing cabinets under the kitchen counter, on legs with a skirting.',
    words: ['base unit', 'lower cabinet', 'under counter', 'drawer unit', 'counter cabinet'],
    units: [u('B2S', 'Kitchen base cabinet, 2 shutters'), u('B3DR', 'Kitchen base cabinet, 3 drawers'), u('GOLA-B2DR', 'Kitchen base cabinet, 2 drawers, handleless (Gola)')] },
  { key: 'k-sink-hob', group: 'kitchen', label: 'Sink and hob units', from: 'items', what: 'Base cabinets made to take the sink or the hob over them.',
    words: ['sink cabinet', 'sink base', 'hob unit', 'stove cabinet', 'cooktop base'],
    units: [u('SB2S-V1', 'Kitchen sink unit, 2 shutters'), u('H3DR', 'Kitchen hob unit, 3 drawers'), u('GOLA-SB1S-V1', 'Kitchen sink unit, 1 shutter, handleless (Gola)')] },
  { key: 'k-corner', group: 'kitchen', label: 'Corner units', from: 'items', what: "Units that turn the kitchen's L or U corner, at base and wall height.",
    words: ['corner cabinet', 'L corner', 'blind corner', 'corner base'],
    units: [u('BLC2S', 'Kitchen base corner unit, L-shaped, 2 shutters'), u('BLC2DR', 'Kitchen base corner unit, L-shaped, 2 drawers'), u('WLC2S', 'Kitchen wall corner unit, L-shaped, 2 shutters')] },
  { key: 'k-wall', group: 'kitchen', label: 'Wall cabinets', from: 'items', what: 'Cabinets hung on the wall over the counter.',
    words: ['wall unit', 'upper cabinet', 'overhead cabinet', 'hanging cabinet', 'glass cabinet', 'lift up'],
    units: [u('W2S', 'Kitchen wall cabinet, 2 shutters'), u('W1TL', 'Kitchen wall cabinet, lift-up shutter'), u('W2AGS', 'Kitchen wall cabinet, 2 aluminium-framed glass shutters')] },
  { key: 'k-tall', group: 'kitchen', label: 'Tall units', from: 'items', what: 'Floor-to-loft units: a pantry, a housing for a built-in oven, a pull-out for cleaning things.',
    words: ['tall cabinet', 'pantry', 'oven tower', 'oven housing', 'janitor', 'broom cupboard', 'larder'],
    units: [u('T2S', 'Kitchen tall pantry unit, 2 shutters'), u('T1BS1TSO', 'Kitchen tall unit for a built-in oven'), u('T1SPOJC', 'Kitchen tall pull-out, janitor closet')] },
  { key: 'k-pullout', group: 'kitchen', label: 'Pull-outs and open units', from: 'items', what: 'Narrow pull-outs and open units for bottles, spices and a microwave.',
    words: ['bottle pull out', 'spice pull out', 'microwave unit', 'open unit', 'tandem'],
    units: [u('B1SPO', 'Kitchen base bottle pull-out'), u('GOLA-B1SPO', 'Kitchen base bottle pull-out, handleless (Gola)'), u('OW-MICROWAVE', 'Kitchen open wall unit for a microwave')] },
  { key: 'k-loft', group: 'kitchen', label: 'Kitchen lofts', from: 'items', what: 'Storage boxes over the wall cabinets or tall units, up to the ceiling.',
    words: ['loft', 'top storage', 'overhead loft', 'attic cabinet'],
    units: [u('LF-S-2S', 'Loft, 2 shutters'), u('LF-SPO-1S', 'Loft, 1 push-open shutter'), u('LF-S-1S-T', 'Loft over a tall unit, 1 shutter')] },
  { key: 'k-filler', group: 'kitchen', label: 'Fillers', from: 'items', what: 'Closing pieces that fill the gap between a unit and a wall.',
    words: ['filler', 'gap filler', 'closure', 'end panel'],
    units: [u('KBF', 'Kitchen base filler'), u('KWF', 'Kitchen wall filler')] },
  { key: 'k-sets', group: 'kitchen', label: 'Ready-made kitchen sets', from: 'items', what: 'Kitchen units designed together, priced as the sum of their parts.',
    words: ['oven tower', 'kitchen set', 'preset', 'combo'] },

  // ---- bedroom
  { key: 'wr-hinged', group: 'bedroom', label: 'Hinged wardrobes', from: 'items', what: 'Wardrobes with hinged shutters, their pre-lam internals included.',
    words: ['wardrobe', 'almirah', 'cupboard', 'closet', 'hinged wardrobe', 'swing door wardrobe'],
    units: [u('HW-2S', 'Hinged wardrobe, 2 shutters'), u('HW2ED-2S', 'Hinged wardrobe, 2 shutters, 2 outside drawers'), u('FHW-3S-LEFT', 'Hinged wardrobe, 3 shutters (Fusion, left-hand)')] },
  { key: 'wr-sliding', group: 'bedroom', label: 'Sliding wardrobes', from: 'items', what: 'Wardrobes with sliding doors, for rooms where a swing does not fit.',
    words: ['sliding wardrobe', 'slider', 'sliding almirah', 'sliding door closet', 'folding wardrobe'],
    units: [u('INSW-2DR', 'Sliding wardrobe, 2 doors, inset'), u('OLSW-3DR', 'Sliding wardrobe, 3 doors, overlay'), u('4DSF', 'Sliding-folding wardrobe, 4 doors')] },
  { key: 'wr-loft', group: 'bedroom', label: 'Wardrobe lofts', from: 'items', what: 'Storage over a wardrobe, up to the ceiling.',
    words: ['wardrobe loft', 'loft box', 'top storage'],
    units: [u('LF-S-2S-T', 'Wardrobe loft, 2 shutters'), u('LBL-2S', 'Loft box, 2 shutters')] },
  { key: 'wr-internals', group: 'bedroom', label: 'Wardrobe internals', from: 'internals', what: "What goes inside a wardrobe bay. A wardrobe comes with its own; a bay changed to one of these is priced by the difference.",
    words: ['hanging rail', 'drawers inside wardrobe', 'shelves', 'long hanging', 'internal drawer'],
    units: [u('INT-WRD-HNG', 'Wardrobe bay: hanging rail'), u('INT-WRD-DRW', 'Wardrobe bay: 3 drawers'), u('INT-WRD-SHF', 'Wardrobe bay: shelves')] },
  { key: 'bed-other', group: 'bedroom', label: 'Dressers, study tables and bedsides', from: 'items', what: 'The smaller made units of a bedroom.',
    words: ['dresser', 'dressing unit', 'study table', 'desk', 'bedside', 'side table', 'nightstand'],
    units: [u('HWD2ED-1S', 'Dresser unit, 1 shutter, 2 outside drawers'), u('STPDR', 'Study table with a pencil drawer'), u('HLJ-ST1DR', 'Bedside table, 1 drawer')] },

  { key: 'bed-sets', group: 'bedroom', label: 'Ready-made bedroom sets', from: 'items', what: 'Bedroom units designed together, priced as the sum of their parts.',
    words: ['wardrobe with study', 'wardrobe with dresser', 'bedroom set', 'preset', 'combo'] },

  // ---- living
  { key: 'tv-units', group: 'living', label: 'TV units', from: 'items', what: 'Units under or around the TV: on the floor or floating on the wall.',
    words: ['tv unit', 'tv cabinet', 'entertainment unit', 'tv console', 'floating tv unit', 'media unit'],
    units: [u('B2SPO-S', 'TV base unit, 2 push-open shutters'), u('FES-3DRTOSPO', 'Floating TV unit, 3 drawers and an open top (Fusion)'), u('TVC-ROUND-2700', 'Floating TV console, rounded walnut ends, 2 drawers')] },
  { key: 'tv-panels', group: 'living', label: 'TV wall panels', from: 'items', what: 'Panels on the wall behind the TV. Every living room has one (PD, 21 Oct 2026).',
    words: ['tv panel', 'tv back panel', 'wall panel', 'feature wall', 'beaded panel', 'fluted panel'],
    units: [u('WP-BEADED-PANEL-COVE', 'Beaded TV wall panel with cove light'), u('SWPTV46-50', 'TV back panel for a 46 to 50 inch TV (Salvis type 11)'), u('WP-HP-SQ', 'Flat wall panel, horizontal')] },
  { key: 'tv-sets', group: 'living', label: 'Ready-made TV and living walls', from: 'items', what: 'Sets of units designed together for a TV or living wall, priced as the sum of their parts.',
    words: ['tv wall', 'tv wall set', 'living wall', 'preset', 'combo'],
    units: [u('PRE-TVWALL-BEADED-2600', 'TV wall set: beaded panel, cove light, floating console'), u('PRE-FES-SWPTV46-LF', 'TV wall set: floating 3-drawer unit, back panel and loft')] },
  { key: 'living-storage', group: 'living', label: 'Storage and sideboards', from: 'items', what: 'Cabinets and shelves for the living and dining room.',
    words: ['sideboard', 'buffet', 'storage unit', 'bookshelf', 'ladder shelf', 'console cabinet'],
    units: [u('B2S-OT', 'Sideboard, 2 shutters, with its own top'), u('CES-T-2WS-S', 'Tall storage unit, 2 wooden shutters'), u('TOL2DRPO-S', 'Open ladder shelf, 2 push-open drawers')] },
  { key: 'display', group: 'living', label: 'Display and crockery units', from: 'items', what: 'Units with glass fronts or open shelves, to show things.',
    words: ['crockery unit', 'display cabinet', 'showcase', 'glass cabinet', 'bar unit', 'open shelf'],
    units: [u('T2AGS-S', 'Tall display unit, 2 aluminium-framed glass shutters'), u('C-T2GS2S-S', 'Crockery unit, 2 glass and 2 wooden shutters'), u('OW-1RS', 'Open wall shelf unit')] },
  { key: 'puja', group: 'living', label: 'Puja units', from: 'items', what: 'Prayer units, tall or at base height.',
    words: ['puja', 'pooja', 'mandir', 'temple unit', 'prayer unit'],
    units: [u('PSPT2S-SJ', 'Puja unit, tall, 2 shutters, sun jaali (Pantheon)'), u('B1S-OT', 'Puja base unit, 1 shutter')] },
  { key: 'foyer', group: 'living', label: 'Shoe racks', from: 'items', what: 'Shoe storage for the foyer.',
    words: ['shoe rack', 'shoe cabinet', 'foyer unit', 'entrance unit'],
    units: [u('SR2FD1TD', 'Shoe rack, 2 flap-down shutters and a top drawer')] },
  { key: 'partitions', group: 'living', label: 'Partitions and screens', from: 'items', what: 'Dividers between two spaces: storage partitions, jaali screens, glass.',
    words: ['partition', 'room divider', 'jaali', 'screen', 'glass partition', 'divider'],
    units: [u('SP-D7-BLOC', 'Storage partition (Bloc)'), u('SHOJI-JAALI-CLOVER', 'Shoji jaali screen (Clover)'), u('WGP-FLUTED-WOOD-1200', 'Fluted glass partition, wooden frame, full height')] },

  { key: 'living-other', group: 'living', label: 'Other living units', from: 'items', what: 'Made units for the living room that fit no type above.', words: ['living unit'] },

  // ---- bathroom
  { key: 'vanity', group: 'bath', label: 'Bathroom vanities', from: 'items', what: 'Wall-hung units for the bathroom: under the basin, on the wall, behind a mirror.',
    words: ['vanity', 'bathroom cabinet', 'basin unit', 'mirror cabinet', 'washroom storage'],
    units: [u('VSSB2S-V1', 'Vanity sink unit, wall-hung, 2 shutters'), u('VW2S', 'Vanity wall cabinet, 2 shutters'), u('VW1AGS', 'Vanity mirror cabinet, aluminium-framed glass shutter')] },

  // ---- walls and ceilings
  { key: 'panelling', group: 'walls', label: 'Wall panelling', from: 'items', what: 'Panels, dados and trims that dress a wall.',
    words: ['wall panelling', 'dado', 'wainscoting', 'moulding', 'trim', 'fluted panel', 'feature wall'],
    units: [u('LINEA-V', 'Wall panel, vertical lines (Linea)'), u('WP-BEADED-DADO-DUCO', 'Beaded dado (wainscoting), duco paint'), u('WP-TRIMS-HDHMR-BASIC', 'Moulding trim panelling, painted')] },
  { key: 'pelmets', group: 'walls', label: 'Curtain boxes', from: 'items', what: 'A box over the window that hides the curtain track.',
    words: ['pelmet', 'curtain box', 'valance'],
    units: [u('PEL-CURTAIN-BOX-LAM', 'Curtain box (pelmet), laminate'), u('PLP-DC', 'Pelmet panel')] },
  { key: 'wall-finish', group: 'walls', label: 'Wall paint and wallpaper', from: 'surfaces', what: "A wall's finish, priced by the square foot it covers.",
    words: ['paint', 'wall colour', 'wallpaper', 'emulsion', 'accent wall', 'lacquered glass'],
    units: [u('PNT-SAGE-GREEN', 'Wall paint, sage green, premium matt'), u('WP-LNC-SAANJH', 'Wallpaper, Indian motif (Saanjh)'), u('LGP-LACQUERED-GLASS', 'Lacquered glass wall panel')] },
  { key: 'ceilings', group: 'walls', label: 'False ceilings', from: 'ceilings', what: "Gypsum ceilings with cove light and downlights, made to the room's size.",
    words: ['false ceiling', 'gypsum ceiling', 'pop ceiling', 'cove light', 'downlights', 'drop ceiling'],
    units: [u('FC-GFC', 'False ceiling, central island with cove and downlights'), u('FC-PER-COVE', 'False ceiling, peripheral band with cove'), u('FC-ROUND-COVE', 'False ceiling, round central cove with downlights')] },
  { key: 'electrical', group: 'walls', label: 'Electrical work', from: 'wiring', what: 'Wiring, priced by the point.',
    words: ['wiring', 'electrical point', 'switch', 'socket', 'power point'],
    units: [u('SW-ELEC-WIRE-1-5', 'Electrical point, light or fan'), u('SW-ELEC-POINT-HEAVY', 'Electrical point, heavy (AC, geyser)')] },
  { key: 'fixtures', group: 'walls', label: 'Lights, fans and AC', from: 'fixtures', what: 'Bought fittings that need a point and a fitter.',
    words: ['light', 'wall light', 'ceiling fan', 'fan', 'air conditioner', 'ac', 'split ac'] },
  { key: 'flooring', group: 'walls', label: 'Flooring trims', from: 'props', what: 'Skirtings, reducers and mouldings that finish a laminate or SPC floor, bought by the 8 ft length.',
    words: ['skirting', 'reducer', 't moulding', 'corner beading', 'flooring', 'spc', 'laminate floor'] },

  // ---- furnishings
  { key: 'curtains', group: 'furnishings', label: 'Curtains', from: 'furnishings', what: 'Curtains made to the window, by the fabric, stitching, rod and fitting.',
    words: ['curtain', 'drapes', 'sheer', 'blackout', 'eyelet', 'pleated'],
    units: [u('CUR-EYELET-WALNUT-GREY', 'Curtain, eyelet'), u('CUR-PLEAT-GINSTMOTT-GREY', 'Curtain, pleated'), u('CUR-SHEER-NILE-BLUE', 'Curtain, sheer')] },
  { key: 'blinds', group: 'furnishings', label: 'Blinds', from: 'furnishings', what: 'Blinds made to the window, by the square foot.',
    words: ['blind', 'roller blind', 'roman blind', 'window shade'],
    units: [u('BLD-ROLLER-BLACKOUT', 'Roller blind, blackout'), u('BLD-ROMAN-POLYCOTTON', 'Roman blind, poly-cotton')] },

  // ---- bought: furniture by category, appliances by kind
  ...[
    ['sofas', 'Sofas', 3, ['sofa', 'couch', 'sectional', 'lounger', 'recliner', 'settee']],
    ['beds', 'Beds', 3, ['bed', 'king bed', 'queen bed', 'storage bed', 'cot']],
    ['chairs', 'Chairs', 2, ['chair', 'armchair', 'lounge chair', 'office chair']],
    ['dining-tables', 'Dining tables', 2, ['dining table', 'dining set', '4 seater', '6 seater']],
    ['coffee-tables', 'Coffee tables', 2, ['coffee table', 'centre table', 'center table']],
    ['side-tables', 'Side tables', 2, ['side table', 'end table', 'bedside table', 'nightstand']],
    ['storage', 'Storage furniture', 2, ['chest of drawers', 'cabinet', 'bookshelf', 'shoe rack']],
    ['study', 'Study furniture', 2, ['study table', 'desk', 'work from home']],
    ['kids', 'Kids furniture', 2, ['kids bed', 'bunk bed', 'kids table', 'children']],
    ['lighting', 'Lights', 2, ['light', 'downlight', 'panel light', 'wall light', 'led', 'batten']],
    ['mandirs', 'Mandirs', 2, ['mandir', 'temple', 'puja stand']],
  ].map(([cat, label, n, words]) => ({ key: `f-${cat}`, group: 'furniture', label, from: 'furniture', auto: { category: `furniture.${cat}`, n, ...(cat === 'lighting' ? { name: /panel light|wall light/i } : {}) }, what: `Ready-made ${label.toLowerCase()}, bought and delivered.`, words })),
  ...[
    ['chimneys', 'Chimneys', 2, ['chimney', 'hood', 'kitchen chimney', 'exhaust']],
    ['hobs', 'Hobs', 2, ['hob', 'gas stove', 'cooktop', 'burner', 'induction']],
    ['sinks', 'Sinks', 2, ['sink', 'kitchen sink', 'steel sink', 'quartz sink']],
    ['built-in-ovens', 'Built-in ovens', 1, ['oven', 'built-in oven']],
    ['microwaves', 'Microwaves', 1, ['microwave', 'otg']],
    ['refrigerators', 'Refrigerators', 2, ['fridge', 'refrigerator', 'double door', 'side by side']],
    ['washing-machines', 'Washing machines', 1, ['washing machine', 'washer', 'front load', 'top load']],
    ['dishwashers', 'Dishwashers', 1, ['dishwasher']],
    ['water-purifiers', 'Water purifiers', 1, ['water purifier', 'ro', 'filter']],
    ['geysers', 'Geysers', 1, ['geyser', 'water heater']],
  ].map(([type, label, n, words]) => ({ key: `a-${type}`, group: 'appliances', label, from: 'appliances', auto: { type, n }, what: `${label}, bought, delivered and fitted where built in.`, words })),
  { key: 'a-other', group: 'appliances', label: 'Other appliances', from: 'appliances', what: 'Small appliances and TVs, bought and delivered.', words: ['small appliance', 'tv', 'television', 'toaster', 'mixer'] },
  { key: 'decor', group: 'decor', label: 'Décor and styling', from: 'props', what: 'Small pieces SpaceCraft places to dress a room.',
    words: ['decor', 'vase', 'plant', 'wall art', 'accessories'],
    units: [u('PROP-VASE-TALL', 'Tall vase with dried stems'), u('PROP-WALL-ART', 'Framed wall art'), u('PROP-KETTLE', 'Electric kettle')] },
];
// lights, fans and AC: all five fixtures there are, picked like bought pieces
TYPES.find((t) => t.key === 'fixtures').auto = { n: 3 };
TYPES.splice(TYPES.findIndex((t) => t.key === 'a-chimneys'), 0, { key: 'f-other', group: 'furniture', label: 'Other furniture', from: 'furniture', what: 'Ready-made pieces that fit no category above.', words: ['furniture'] });

// ---- every live SKU's type
const FURN = new Set(['sofas', 'beds', 'chairs', 'dining-tables', 'coffee-tables', 'side-tables', 'storage', 'study', 'kids', 'lighting', 'mandirs']);
const APPL_TYPES = new Set(['chimneys', 'hobs', 'sinks', 'built-in-ovens', 'microwaves', 'refrigerators', 'washing-machines', 'dishwashers', 'water-purifiers', 'geysers']);
const APPL = [['chimneys', /chimney/i], ['microwaves', /microwave|\botg\b/i], ['built-in-ovens', /\boven\b/i], ['hobs', /\bhob\b|cooktop|hot plate|induction|burner/i], ['sinks', /\bsink/i],
  ['refrigerators', /refrigerator|fridge|freezer|single door|double door|four door|side by side/i], ['washing-machines', /washing/i], ['dishwashers', /dishwasher/i], ['water-purifiers', /purifier/i], ['geysers', /geyser|water heater/i]];
/** The type a release entry is filed under (from: its list in SpaceCraft's catalogue). */
export function classify(from, e) {
  if (from === 'internals') return 'wr-internals';
  if (from === 'ceilings') return 'ceilings';
  if (from === 'surfaces') return 'wall-finish';
  if (from === 'wiring') return 'electrical';
  if (from === 'fixtures') return 'fixtures';
  if (from === 'furnishings') return e.kind === 'blind' ? 'blinds' : 'curtains';
  if (from === 'props') return /^HLS-APP-0165/.test(e.code) ? 'flooring' : /recliner|sofa/i.test(e.name) ? 'f-sofas' : 'decor';
  if (from === 'furniture') { const c = String(e.category ?? '').replace(/^furniture\./, ''); return FURN.has(c) ? `f-${c}` : 'f-other'; }
  if (from === 'appliances') { if (APPL_TYPES.has(e.type)) return `a-${e.type}`; const s = `${e.type} ${e.name}`; return `a-${(APPL.find(([, re]) => re.test(s)) ?? ['other'])[0]}`; }
  const r = String(e.role ?? ''), room = String(e.room ?? ''), g = String(e.group ?? '');
  if (/preset/i.test(g)) return /kitchen/i.test(room) ? 'k-sets' : /bedroom/i.test(room) ? 'bed-sets' : 'tv-sets';
  if (room === 'Kitchen') {
    if (/sink|hob/i.test(r)) return 'k-sink-hob';
    if (/corner/i.test(r)) return 'k-corner';
    if ((/pullout/i.test(r) && g === 'Base') || /micro/i.test(r)) return 'k-pullout';
    return { Base: 'k-base', Wall: 'k-wall', Tall: 'k-tall', Loft: 'k-loft', Filler: 'k-filler' }[g] ?? 'k-base';
  }
  if (room === 'Bedroom') {
    if (g === 'Loft' || r === 'wardrobeLoft' || r === 'loftBox') return 'wr-loft';
    if (/sliding/i.test(r)) return 'wr-sliding';
    if (/dresser|study|bedside/i.test(r) || g === 'Study' || g === 'Bedside') return 'bed-other';
    return 'wr-hinged';
  }
  if (room === 'Bathroom') return 'vanity';
  if (/^tv(Back|Wall)?Panel$/i.test(r)) return 'tv-panels';
  return { 'TV unit': 'tv-units', Display: 'display', Crockery: 'display', Storage: 'living-storage', Puja: 'puja', Foyer: 'foyer', Partition: 'partitions', Curtains: 'pelmets', 'Wall panelling': 'panelling' }[g] ?? 'living-other';
}

/** Its family: a store product in its sizes and colours (HLS-FUR-0101-000120-003 is the Bae sofa's), a wall paint in its
 *  colours, else SKU Creator's own family code (one code per family since 19 Oct 2026). */
export function familyOf(from, e, sku) {
  if (/^HLS-[A-Z]+-\d{4}-\d{6}-\d{3}$/.test(e.code)) return e.code.replace(/-\d{3}$/, '');
  if (from === 'surfaces' && e.role === 'paint') return 'PNT';
  return sku?.family_code || e.code;
}

// ---- names by rule: what it is, then what makes it different, never a size (the Librarian's first pass)
const FIX = [[/\bCabine\b/g, 'Cabinet'], [/\bPartion\b/g, 'Partition'], [/\bSquar\b/g, 'Square'], [/\bPanle\b/g, 'Panel'], [/\bVerical\b/g, 'Vertical'], [/\bPencile\b/g, 'Pencil'], [/\bShelve\b/g, 'Shelf'], [/\bPooja\b/g, 'Puja'], [/\bJalli\b/g, 'jaali'], [/\bLiftup\b/g, 'lift-up']];
const LOWER = new Set('base wall tall cabinet cabinets unit units module modules corner loft frame panel panels shutter shutters drawer drawers door doors shelf shelves removable fixed open with and for on of the top bottom side sink hob filler blind left right medium suspended entertainment wooden glass aluminium mirror stuck color colour visible size inch set table study vanity external split dresser hinged sliding inset overlay folding wardrobe partition partitions storage crockery display shoe rack flap down janitor closet built in oven pantry box micro microwave aqua single double back ladder flat full height jaali screen room divider design powder coated metal lower upper kitchen pencil sun shrine square horizontal vertical front paneling panelling oblique trim moulding provision wicker basket bottle spice console floating rounded ends tapered gold beaded cove light laminate no support white extended its own type'.split(' '));
const PLURAL = { shutter: 'shutters', drawer: 'drawers', door: 'doors', shelf: 'shelves', partition: 'partitions', 'removable shelf': 'removable shelves', 'fixed shelf': 'fixed shelves', 'external drawer': 'external drawers', 'split drawer': 'split drawers', 'bottom drawer': 'bottom drawers', 'side drawer': 'side drawers', 'glass shutter': 'glass shutters', 'wooden shutter': 'wooden shutters', 'sliding shutter': 'sliding shutters', 'open shelf': 'open shelves', 'aluminium-framed glass shutter': 'aluminium-framed glass shutters', 'wood-framed glass shutter': 'wood-framed glass shutters', 'flap-down shutter': 'flap-down shutters' };
const NOUN = Object.keys(PLURAL).sort((a, b) => b.length - a.length).map((k) => k.replace(/-/g, '\\-')).join('|');
export function plainName(e) {
  let n = String(e.name);
  if (/^(TV wall|Statement|Compact|Floating TV wall|Wardrobe with|Oven tower)/.test(n)) return n.replace(/\btv\b/gi, 'TV');   // a set's name says what is in it
  for (const [re, to] of FIX) n = n.replace(re, to);
  let tag = '';
  n = n.replace(/^([A-Z]{2,4})-(?=[A-Z][a-z])/, (m, k) => { tag = k; return ''; });
  const loft = n.match(/^Loft Frame and Shutter( Pushed Open)?-?(\d)S(, on tall units)?/i);
  if (loft) return `Loft, ${loft[2]} ${loft[1] ? 'push-open ' : ''}${loft[2] === '1' ? 'shutter' : 'shutters'}${loft[3] ? ', over a tall unit' : ''}`;
  n = n.replace(/\s*\([^)]*\)?/g, '')
    .replace(/\s*\/\s*Square Panel\s*-?\s*Front Paneling.*$/i, '').replace(/\bHorizontal Panel\b/i, 'Horizontal').replace(/\s*-\s*Front Paneling.*$/i, '')
    .replace(/\s*-?\s*(Version|V)\s*\d+\b.*$/i, '').replace(/-?Module depth less than .*$/i, '').replace(/\s*-\s*Upto .*$/i, '')
    .replace(/(-| )(430|418)D\b/g, '').replace(/\s*-\s*S\b|-S\b/g, '').replace(/-IN\b/g, '')
    .replace(/,?\s+\d{3,4}\s*(mm\s*)?wide\b/i, '').replace(/\s+\d{3,4}\s*$/, '')
    .replace(/\bwith (\d+)mm Width Shutter\b/i, 'and a $1 mm shutter')
    .replace(/\bTV Size (.+)$/i, (m, x) => `for a ${x.replace(/\s*Inch\b/gi, '').replace(/\s*,\s*/g, ', ').replace(/\s+And\s+/gi, ' or ')} inch TV`)
    .replace(/\bPush(ed)? (To )?Open\b|\bPO\b/gi, 'push-open').replace(/\bPull ?out\b/gi, 'pull-out').replace(/\bLift Up\b/gi, 'lift-up').replace(/\bFlap down\b/gi, 'flap-down').replace(/\bBuilt In\b/gi, 'built-in')
    .replace(/\bAluminium Glass Shutter\b/gi, 'aluminium-framed glass shutter').replace(/\bWooden Glass Shutter\b/gi, 'wood-framed glass shutter')
    .replace(/\s+-\s*|\s*-\s+/g, ', ').replace(/(?<=[a-z])-(?=[A-Z0-9])/g, ', ').replace(/\s*\/\s*/g, ' / ').replace(/\s+/g, ' ').trim();
  let gola = false;
  if (/^Gola\b/i.test(n)) { gola = true; n = n.replace(/^Gola\s+/i, ''); }
  n = n.split(' ').map((w, i) => (i > 0 && LOWER.has(w.toLowerCase().replace(/[,.]/g, '')) ? w.toLowerCase() : w)).join(' ');
  n = n.replace(new RegExp(`\\b(\\d+)\\s+(${NOUN})s?\\b`, 'gi'), (m, k, w) => `${k} ${k === '1' ? w.toLowerCase() : PLURAL[w.toLowerCase()]}`);
  if (/^(Base|Wall|Tall) Cabinet/i.test(n) && e.room === 'Kitchen') n = 'Kitchen ' + n[0].toLowerCase() + n.slice(1);
  n = n.replace(/^(Base|Suspended|Tall) (?=\d)/i, (m, w) => `${w} unit `);
  n = n.replace(/^([A-Za-z][A-Za-z ]*?(?:cabinet|unit|wardrobe|module|rack|table|loft|corner|tall|panel))\s+(?=\d|with\b|push-open|pull-out|bottle|L corner|lift|aqua|for a)/i, '$1, ');
  n = n.replace(/, with (?=\d)/, ', ').replace(/\bmdf\b/gi, 'MDF').replace(/\bcnc\b/gi, 'CNC').replace(/\btv\b/gi, 'TV').replace(/,\s*,/g, ',').replace(/,\s*$/, '').replace(/\bwith\s*,/g, 'with');
  if (gola) n += ', handleless (Gola)';
  if (tag) n += ` (${tag})`;
  return n[0].toUpperCase() + n.slice(1);
}

// ---- the offer price (PD, 21 Oct 2026): the MRP struck out, and the discount every client gets by default (the start of
// each class's band), in full on an order of its minimum and above, a share of it under. It is
// SKU Creator's one price version (rate card pricing.offer, sent as pricing_policy.offer, applied by SpaceCraft's
// quote); this stands in only for a catalogue released before it
export const OFFER = { label: 'Offer price', min_order: 0, below: 0, /* value removed for the public copy */ decided: 'PD, 21 Oct 2026' };
// the design fee on the order (PD, 21 Oct 2026), the same stand-in
export const DESIGN_FEE = { on: 'order', pct: 0, cap: 0, discount: 0 }; // value removed for the public copy
