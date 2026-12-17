// The HomeLane Store's products mapped to the catalogue (services/store.ts reads and makes; this is the mapping, with no
// database, so it can be tested on its own): which store sections are read and into which of our categories, the size
// as the store states it, and how each kind of piece is drawn.

import { BED_RECIPE_KEY, type MountType } from '@sku/core';

/** The store's Spacecraft sections read, with our category for each (tables and appliances are split further by type). */
export const STORE_SECTIONS: { path: string; label: string; category: string }[] = [
  { path: 'spacecraft/furniture/beds', label: 'Beds', category: 'furniture.beds' },
  { path: 'spacecraft/furniture/sofa-sofa-sets', label: 'Sofas', category: 'furniture.sofas' },
  { path: 'spacecraft/furniture/chairs', label: 'Chairs', category: 'furniture.chairs' },
  { path: 'spacecraft/furniture/tables', label: 'Tables', category: 'furniture.side-tables' },
  { path: 'spacecraft/furniture/dining-sets', label: 'Dining sets', category: 'furniture.dining-tables' },
  { path: 'spacecraft/furniture/storage', label: 'Storage', category: 'furniture.storage' },
  { path: 'spacecraft/furniture/kids-furniture', label: 'Kids furniture', category: 'furniture.kids' },
  { path: 'spacecraft/furniture/pooja-mandir', label: 'Pooja mandirs', category: 'furniture.mandirs' },
  { path: 'spacecraft/appliance-decor/appliances', label: 'Appliances', category: 'appliances' },
  { path: 'spacecraft/appliance-decor/lighting', label: 'Lighting', category: 'furniture.lighting' },
  { path: 'spacecraft/appliance-decor/woodwork-lighting', label: 'Woodwork lighting', category: 'furniture.lighting' },
  { path: 'spacecraft/appliance-decor/decor', label: 'Decor', category: 'furniture.decor' },
  { path: 'spacecraft/appliance-decor/balcony-garden', label: 'Balcony and garden', category: 'furniture.balcony' },
];
const APPLIANCE: [RegExp, string][] = [
  [/chimney/, 'appliances.chimneys'], [/\bhob|cooktop/, 'appliances.hobs'], [/microwave/, 'appliances.microwaves'], [/oven|otg/, 'appliances.built-in-ovens'],
  [/dishwasher/, 'appliances.dishwashers'], [/refrigerator|fridge/, 'appliances.refrigerators'], [/washing/, 'appliances.washing-machines'],
  [/air-condition|air condition/, 'appliances.air-conditioners'], [/\bfan\b/, 'appliances.fans'], [/sink/, 'appliances.sinks'], [/tap|faucet|mixer/, 'appliances.taps'],
  [/purifier/, 'appliances.water-purifiers'], [/geyser|water heater/, 'appliances.geysers'], [/television|\btv\b/, 'appliances.televisions'], [/small/, 'appliances.small'],
];

/** Our category for a store product: its section's, split by type for tables and appliances. */
export function categoryFor(section: string, storePath: string | null, name: string, attrs: Record<string, string>): string {
  const sec = STORE_SECTIONS.find((s) => s.path === section);
  const text = `${storePath ?? ''} ${name} ${attrs.table_type ?? ''} ${attrs.subcategory_type ?? ''}`.toLowerCase();
  if (sec?.category === 'appliances') return APPLIANCE.find(([re]) => re.test(text))?.[1] ?? 'appliances';
  if (section.endsWith('/tables')) {
    if (/coffee|centre|center/.test(text)) return 'furniture.coffee-tables';
    if (/dining/.test(text)) return 'furniture.dining-tables';
    if (/study|desk|office|laptop|computer/.test(text)) return 'furniture.study';
    if (/chest|cabinet|shoe|book|storage/.test(text)) return 'furniture.storage';
    return 'furniture.side-tables';
  }
  if (section.endsWith('/chairs') && /office|study|ergonomic|gaming/.test(text)) return 'furniture.study';
  return sec?.category ?? 'furniture';
}

/** What a piece of each kind measures, mm: width, depth, height (a bed's after orderFor). A size the store gives with no
 *  unit is read in the unit that fits (PD, 21 Oct 2026: a coffee table's "48x20x16" is inches, a chimney's "60x60x110"
 *  centimetres; both had been read as millimetres). */
const FITS: [RegExp, [number, number][]][] = [
  [/chimneys$/, [[500, 1250], [250, 700], [250, 1400]]], [/built-in-ovens$/, [[400, 650], [300, 650], [250, 650]]],
  [/microwaves$/, [[400, 650], [300, 600], [250, 500]]], [/hobs$/, [[250, 1000], [250, 600], [20, 200]]],
  [/refrigerators$/, [[450, 1000], [500, 900], [800, 2000]]], [/dishwashers$|washing-machines$/, [[400, 700], [400, 700], [600, 950]]],
  [/coffee-tables$/, [[400, 1800], [300, 1200], [250, 600]]], [/side-tables$/, [[250, 1400], [250, 900], [300, 900]]],
  [/dining-tables$/, [[600, 2400], [600, 1200], [650, 800]]], [/chairs$|study$/, [[350, 1100], [350, 1100], [550, 1300]]],
  [/sofas$/, [[400, 3600], [400, 2000], [300, 1100]]], [/storage$|mandirs$/, [[250, 2500], [200, 900], [250, 2400]]],
  [/lighting$|decor$/, [[10, 3000], [10, 1500], [10, 2500]]],   // a light can be a 22 mm profile or a 68 mm puck [/beds$/, [[800, 2300], [800, 2400], [250, 2400]]],
];
const fitScore = (category: string, xs: number[]) => {
  const r = FITS.find(([re]) => re.test(category))?.[1] ?? [[100, 3600], [100, 3600], [100, 3600]];
  const at = xs.filter((x, i) => x >= r[i][0] && x <= r[i][1]).length;
  const sorted = [...xs].sort((a, b) => a - b), rs = [...r].sort((a, b) => a[1] - b[1]);
  return at + sorted.filter((x, i) => x >= rs[i][0] && x <= rs[i][1]).length / 10;   // in its place first, then in any order
};

/** The size as the store states it, in mm: labelled W, D, H (or L, B, H) when it labels them, else three numbers in that
 *  order (labelled false: the Category checker confirms the order). Each number in its own unit where it has one (inch
 *  marks too: 35"), else the unit the text gives once; with no unit at all, the unit its category fits (unit: what was
 *  read), given the category. Null when it states none we can read. */
export function parseDims(text: string | null | undefined, category?: string): { w: number; d: number; h: number; labelled: boolean; unit?: 'cm' | 'in' } | null {
  if (!text) return null;
  const t = text.toLowerCase().replace(/(\d),(\d)/g, '$1.$2').replace(/[×*]/g, 'x')
    .replace(/(\d)\s*(?:"|''|″|”)/g, '$1in').replace(/(\d)\s*(?:'|′|’)/g, '$1ft');
  const U = '(mm|cm|inches|inch|in|ft|feet|m)';
  const unitOf = (u: string | undefined) => (!u ? 1 : u.startsWith('c') ? 10 : u.startsWith('in') ? 25.4 : u.startsWith('f') ? 304.8 : u === 'm' ? 1000 : 1);
  // the unit the text gives once for all three ("188 w x 220 d x 107.5 h cm"): its last unit word
  const tail = [...t.matchAll(new RegExp(`(?<![a-z])${U}(?![a-z])`, 'g'))].pop()?.[1];
  const ok = (x: number | null): x is number => x != null && x >= 10 && x <= 6000;
  // with no unit anywhere, the unit its category fits: millimetres unless centimetres or inches fit it better
  const pick = (xs: number[]): { k: number; unit?: 'cm' | 'in' } => {
    if (tail || !category) return { k: 1 };
    const tries = [{ k: 1 }, { k: 10, unit: 'cm' as const }, { k: 25.4, unit: 'in' as const }].map((c) => ({ ...c, s: fitScore(category, xs.map((x) => x * c.k)) }));
    return tries.reduce((a, b) => (b.s > a.s + 0.05 ? b : a));
  };
  // a dimension by its label: before the number, "(w) 450mm", "w1200mm", "width: 45 cm"; or after it, "990 mm (h)", "188 w"
  const val = (labels: string) => {
    const pre = new RegExp(`\\(?(?<![a-z])(${labels})(?![a-z])\\)?\\s*[:=-]?\\s*([\\d.]+)\\s*${U}?(?![a-z])`).exec(t);
    if (pre) return Number(pre[2]) * unitOf(pre[3] ?? tail);
    const post = new RegExp(`([\\d.]+)\\s*${U}?\\s*\\(?\\s*(${labels})\\s*\\)?(?![a-z])`).exec(t);
    return post ? Number(post[1]) * unitOf(post[2] ?? tail) : null;
  };
  const lw = val('w|width|l|length'), ld = val('d|depth|b|breadth'), lh = val('h|height|ht');
  if (lw != null && ld != null && lh != null) {
    const { k, unit } = pick([lw, ld, lh]);
    const [w, d, h] = [lw * k, ld * k, lh * k];
    if (ok(w) && ok(d) && ok(h)) return { w: Math.round(w), d: Math.round(d), h: Math.round(h), labelled: true, ...(unit ? { unit } : {}) };
  }
  // three numbers, unlabelled: read as width x depth x height, each in its own unit, else the one the text gives; where it
  // gives them twice (37" x 18" x 9" (947x458x225mm)), the metric ones, the maker's own
  const all = [...t.matchAll(new RegExp(`([\\d.]+)\\s*${U}?\\s*x\\s*([\\d.]+)\\s*${U}?\\s*x\\s*([\\d.]+)\\s*${U}?`, 'g'))];
  const inches = (x: RegExpMatchArray) => [x[2], x[4], x[6]].some((u) => u && /^(in|inch|inches|ft|feet)$/.test(u));
  const m = all.find((x) => !inches(x)) ?? all[0];
  if (!m) return null;
  // (the metric one beside inches, unitless, is millimetres: "(1015X505X225)")
  const common = m[6] ?? m[4] ?? m[2] ?? (m !== all[0] || all.length > 1 && inches(all[0]) ? 'mm' : tail);
  const raw = [Number(m[1]) * unitOf(m[2] ?? common), Number(m[3]) * unitOf(m[4] ?? common), Number(m[5]) * unitOf(m[6] ?? common)];
  const { k, unit } = pick(raw);
  const [a, b, c] = raw.map((x) => x * k);
  return ok(a) && ok(b) && ok(c) ? { w: Math.round(a), d: Math.round(b), h: Math.round(c), labelled: false, ...(unit ? { unit } : {}) } : null;
}

/** Three unlabelled numbers, in the order a piece of its kind is measured, whatever order the store lists them in: a
 *  bed's length is its longest side and its height its shortest (a headboard is under 1.5 m); a sofa's width is its
 *  longest when it is clearly so, the other two as listed (35" x 54" x 36": 54" wide); a coffee table's width its longest and its height its
 *  shortest. Labelled sizes, and other pieces, stay as stated. */
export function orderFor(category: string, d: ReturnType<typeof parseDims>): ReturnType<typeof parseDims> {
  if (!d || d.labelled) return d;
  const keep = d.unit ? { unit: d.unit } : {};
  if (/beds$/.test(category)) { const [h, w, len] = [d.w, d.d, d.h].sort((a, b) => a - b); return { w, d: len, h, labelled: false, ...keep }; }
  if (/coffee-tables$/.test(category)) { const [h, dd, w] = [d.w, d.d, d.h].sort((a, b) => a - b); return { w, d: dd, h, labelled: false, ...keep }; }
  if (/sofas$/.test(category)) {
    // (only when it is clearly the longest: an armchair is about as wide as it is deep and high, and stays as listed)
    const xs = [d.w, d.d, d.h], i = xs.indexOf(Math.max(...xs)), [dd, h] = xs.filter((_, j) => j !== i);
    if (xs[i] < 1.4 * Math.max(dd, h)) return d;
    return { w: xs[i], d: dd, h, labelled: false, ...keep };
  }
  return d;
}

/** A size or colour option's name: the product's, with the option where the store's name leaves it out. */
export function nameOf(name: string, options: Record<string, string>): string {
  const n = name.replace(/\s+/g, ' ').trim();
  const missing = Object.values(options).filter((v) => v && !n.toLowerCase().includes(v.toLowerCase()));
  return missing.length ? `${n} (${missing.join(', ')})` : n;
}

/** How a ready-made piece of this category is drawn: its generator, settings and where it goes. */
export function drawingFor(category: string, name: string): { generator: string; params: Record<string, string | number | boolean>; mount: MountType } {
  const n = name.toLowerCase();
  if (category === 'furniture.beds' || (category === 'furniture.kids' && /\bbed\b/.test(n))) return { generator: BED_RECIPE_KEY, params: {}, mount: 'floor' };
  if (category === 'furniture.sofas') {
    const seats = /l[- ]?shape|sectional|corner/.test(n) ? 3 : Number(/(\d)\s*-?\s*seat/.exec(n)?.[1] ?? (/lounger|chaise|recliner|single/.test(n) ? 1 : 3));
    return { generator: 'proxy.sofa@1', params: { seats: Math.min(4, Math.max(1, seats)) }, mount: 'floor' };
  }
  if (/^furniture\.(coffee-tables|side-tables|dining-tables|study)$/.test(category) && /table|desk|dining/.test(n)) return { generator: 'proxy.table@1', params: {}, mount: 'floor' };
  const appliance: Record<string, [string, MountType]> = {
    'appliances.chimneys': ['chimney', 'wall'], 'appliances.hobs': [/induction/.test(n) ? 'induction' : 'hob', 'countertop'],
    'appliances.microwaves': ['microwave', 'countertop'], 'appliances.built-in-ovens': [/otg/.test(n) ? 'otg' : /microwave/.test(n) ? 'microwave' : 'oven', 'floor'],
    'appliances.dishwashers': ['dishwasher', 'floor'], 'appliances.refrigerators': ['refrigerator', 'floor'], 'appliances.washing-machines': ['washing_machine', 'floor'],
  };
  if (appliance[category]) return { generator: 'proxy.appliance@1', params: { appliance: appliance[category][0] }, mount: appliance[category][1] };
  const mount: MountType = /^appliances\.(geysers|water-purifiers|televisions|air-conditioners)$/.test(category) || /\bwall\b|mirror|clock|frame|sconce|wall art|painting/.test(n) ? 'wall'
    : category === 'appliances.fans' || /chandelier|pendant|ceiling/.test(n) ? 'ceiling'
    : /^appliances\.(sinks|taps|small)$/.test(category) || /table lamp|vase|candle/.test(n) ? 'countertop' : 'floor';
  return { generator: 'proxy.box@1', params: {}, mount };
}


// ------------------------------------------------------------------ the store's colours and how each piece looks
// (PD, 21 Oct 2026: "check if the SKUs that we created in bulk from HomeLane store are all showcasing the right colours,
// images, and more details accurately ... I saw them as black modules"): every piece had been drawn in a default shade.

/** The colour words the store's names use, most specific first, as a display colour (a preview, not a spec). */
const COLOURS: [RegExp, string][] = [
  [/dark knight|midnight black|matte black|jet black|onyx|black/, '#1f1f22'], [/inox/, '#c3c7cc'], [/bronze/, '#8c6a3c'], [/champagne/, '#e3d2b0'],
  [/pistachio/, '#a8c28a'], [/ruby/, '#9b1b30'], [/expresso|espresso/, '#3e2a20'], [/charcoal|graphite|anthracite/, '#3b3d42'],
  [/steeple grey|cheeky grey|dark grey|slate/, '#5b5f66'], [/silver grey/, '#a9adb3'], [/light grey|cloudy grey|ash grey/, '#bfc2c6'],
  [/sesame grey|stone grey|grey|gray/, '#8c8f94'], [/rose gold|copper rose|copper/, '#c08070'], [/gold|brass/, '#c3a15a'],
  [/stainless|steel|silver|chrome|aluminium|aluminum|metal/, '#c3c7cc'], [/glossy white|frosty white|pure white|white/, '#f2f1ec'],
  [/ivory|cream|off ?white|natural white/, '#efe8d8'], [/latte|beige|sand|wheat|khaki|biscuit/, '#d6c3a1'], [/taupe|greige/, '#9e8b78'],
  [/camel|tan|caramel|honey/, '#b98a5e'], [/cappuccino|light brown/, '#a07a58'], [/new wenge|wenge|dark brown|espresso/, '#4a3326'],
  [/lyon walnut|honey walnut|walnut/, '#6f4a31'], [/teak/, '#9a6a3f'], [/dark oak/, '#7d5a3c'], [/oak|natural|pine|maple|ash/, '#c39a69'],
  [/antique cherry|cherry|mahogany/, '#7e3a2a'], [/brandy|rust|terracotta|brick/, '#9c4a2e'],
  [/cocoa|coco|coffee|mocha|chocolate|woody|pebble brown|crazy brown|brown/, '#6e4b33'],
  [/navy|midnight blue|royal blue|ink/, '#2d3f66'], [/twilight blue|moonlight blue|ocean blue|berry blue|denim/, '#3e5d8a'], [/funky blue|sky|powder blue|baby blue/, '#7fa8d0'],
  [/teal|peacock/, '#2f6b6e'], [/turquoise|aqua|mint/, '#5fb3a8'], [/blue/, '#4a6fa5'],
  [/avocado|olive/, '#6b7a3c'], [/sapling|sassy green|lime/, '#7d9a5a'], [/chive|sage|moss/, '#6f8460'], [/emerald|bottle green|forest/, '#2e6b4b'], [/green/, '#4f7f4a'],
  [/wine|maroon|burgundy/, '#6b1f2a'], [/red/, '#a03030'], [/magenta|majenta|fuchsia/, '#a23b72'], [/dusky pink|blush|rose|pink|peach/, '#d4a3a2'],
  [/ember orange|lava orange|orange|coral/, '#c9682f'], [/mustard|ochre/, '#c79a2c'], [/trippy yellow|yellow/, '#d8b13a'],
  [/hazy purple|purple|lilac|lavender|violet|plum/, '#8b7aa8'], [/travertine/, '#d6c7ad'], [/marble|quartz/, '#ebe9e4'], [/granite/, '#5a5a5c'],
  [/clear glass|glass|transparent/, '#cfd8dc'],
];

/** The store's colour name as a display colour; its first colour where it names more ("Pink & White"). */
export function colourHex(name: string | null | undefined): string | null {
  if (!name) return null;
  const first = name.toLowerCase().split(/\s*(?:&|\/|,| and | with )\s*/)[0];
  for (const t of [first, name.toLowerCase()]) for (const [re, hex] of WORDS) if (re.test(t)) return hex;
  return null;
}
// (each a whole word: "engineered" is not red)
const WORDS: [RegExp, string][] = COLOURS.map(([re, hex]) => [new RegExp(`\\b(?:${re.source})\\b`), hex]);
/** its second colour, where it names one */
export const secondColour = (name: string | null | undefined) => (name ? name.split(/\s*(?:&|\/|,| and )\s*/)[1] ?? null : null);

const WOOD = /wood|teak|sheesham|mango|oak|walnut|rubber|acacia|pine|ply|mdf|particle|cane|rattan|bamboo/i;
const METALIC = /metal|iron|steel|alumin|brass|copper|chrome/i;
const STONE = /marble|granite|quartz|travertine|onyx|sintered|stone/i;

export interface StoreLook {
  generator: string;
  params: Record<string, string | number | boolean>;
  mount: MountType;
  /** each slot: the finish family it is in, its colour's name and display colour */
  slots: { slot_key: string; label: string; finish: string; name: string; hex: string; from: string }[];
  /** a bed's recipe, in the store's colour */
  recipe?: Record<string, unknown>;
}

/** How a ready-made piece looks: drawn by the generator for what it is (a chair as a chair, a cabinet with its doors),
 *  in the colours the store states, its frame in its material. */
export function lookFor(category: string, name: string, attrs: Record<string, string>, options: Record<string, string> = {}, size: { h?: number | null } = {}): StoreLook {
  const n = `${name} ${attrs.chair_type ?? ''} ${attrs.storage_unit_type ?? ''} ${attrs.furniture_type ?? ''} ${attrs.lights_type ?? ''} ${attrs.type ?? ''}`.toLowerCase();
  const colour = options.color || attrs.color || attrs.colour || null;
  const second = attrs.secondary_color || secondColour(colour);
  const mat = `${attrs.primary_material ?? ''} ${attrs.material ?? ''} ${attrs.body_material ?? ''}`, legMat = attrs.leg_material ?? attrs.secondary_material ?? '';
  const slot = (slot_key: string, label: string, finish: string, nm: string | null, hex: string | null, from: string) =>
    nm && hex ? [{ slot_key, label, finish, name: nm, hex, from }] : [];
  // its legs or base: its second colour where it names one; else a colour its leg material names (gold, chrome); else by
  // what they are made of: metal black, solid wood natural, engineered wood or laminate the piece's own colour
  const legSlot = (label = 'Legs') => {
    const word = COLOURS.map(([re]) => new RegExp(`\\b(?:${re.source})\\b`, 'i').exec(legMat)?.[0]).find(Boolean) ?? null;
    const metal = METALIC.test(legMat), solid = /teak|sheesham|mango|oak|walnut|rubber|acacia|solid wood|pine/i.test(legMat), made = /engineered|laminate|mdf|particle|ply/i.test(legMat);
    const [nm, from] = second && colourHex(second) ? [second, 'its second colour'] : word && !/wood|metal|alumin|steel/.test(word) ? [word.replace(/^./, (c) => c.toUpperCase()), 'its leg material']
      : metal ? ['Black metal', 'its leg material: metal'] : solid ? ['Natural wood', 'its leg material: wood'] : made && colour && main ? [colour, 'its colour (its base in the same finish)'] : [null, ''];
    const finish = metal || /gold|brass|chrome|silver|copper|metal/i.test(nm ?? '') ? 'metal' : 'veneer';
    return nm ? slot('legs', label, finish, nm, colourHex(nm) ?? (finish === 'metal' ? '#2b2b2d' : '#9a6a3f'), from) : [];
  };
  const main = colourHex(colour);
  const furniture = category.startsWith('furniture.') && !/beds$/.test(category);
  // what its name says it is decides first: a seat, then a storage piece, then a table (a "console table" and a
  // "bedside table" are storage; benches, ottomans and chairs under dining are seats)
  const seat = category === 'furniture.chairs' || (furniture && /(^|\W)(chair|stool|recliner|pouf|bench|ottoman)(\W|$)/.test(n) && !/(^|\W)(table|sofa|desk)(\W|$)/.test(n));
  const storage = furniture && !seat && /sideboard|crockery|console|bed ?side|night ?stand|chest|cabinet|book ?shel|shelve|shelf|shoe|wardrobe|almirah|tv unit|entertainment|mandir|display unit|storage unit|drawer/.test(n);
  // (a "study table" taller than a desk is a desk with its shelves over it: drawn as storage)
  const hutch = furniture && !seat && /(^|\W)(table|desk)(\W|$)/.test(n) && (size.h ?? 0) > 1100;
  const table = furniture && !seat && !storage && !hutch && (/(^|\W)(table|desk)(\W|$)/.test(n) || /^furniture\.(coffee-tables|side-tables|dining-tables)$/.test(category));
  const base = table && category !== 'furniture.sofas' ? { generator: 'proxy.table@1', params: {}, mount: 'floor' as MountType } : drawingFor(category, name);
  // chairs, from what the store calls them
  if (seat) {
    const style = /office|ergonomic|mesh|gaming|executive|study chair|task/.test(n) ? 'office' : /bar stool|bar chair|counter stool/.test(n) ? 'bar_stool'
      : /stool|pouf|ottoman|bench/.test(n) ? 'stool' : /recliner|reclining/.test(n) ? 'recliner' : /dining|cafe|side chair|metal chair/.test(n) || category === 'furniture.dining-tables' ? 'dining'
      : /lounge|rocking|easy chair|lazy/.test(n) ? 'lounge' : 'accent';
    return { generator: 'proxy.chair@1', params: { style }, mount: 'floor',
      slots: [...slot('upholstery', 'Upholstery', 'fabric', colour, main, 'its colour'), ...legSlot('Frame and legs')] };
  }
  if (category === 'furniture.sofas') return { ...base, slots: [...slot('upholstery', 'Upholstery', 'fabric', colour, main, 'its colour'), ...legSlot()] };
  if (base.generator === 'proxy.table@1') {
    const topFinish = STONE.test(mat) || STONE.test(colour ?? '') ? 'stone' : 'veneer';
    return { ...base, slots: [...slot('top', 'Top', topFinish, colour, main, 'its colour'), ...legSlot('Base')] };
  }
  if (base.generator === BED_RECIPE_KEY) {
    // on a box, with or without its storage: a platform's deck overhangs its box and builds wider and longer than the
    // store's size, which is the bed overall
    const wood = WOOD.test(mat) && !/fabric|upholster|velvet|leather/i.test(`${mat} ${attrs.upholstery_material ?? ''}`);
    const kind = /velvet/i.test(attrs.upholstery_material ?? mat) ? 'velvet' : /leather/i.test(attrs.upholstery_material ?? mat) ? 'leather' : /boucle/i.test(attrs.upholstery_material ?? mat) ? 'boucle' : 'linen';
    const hex = main ?? (wood ? '#9a6a3f' : '#8a7a6a');
    return { ...base, slots: [], recipe: { material: wood ? 'wood' : 'upholstered', ...(wood ? { wood: hex } : { fabric_kind: kind }), bed_height: 350,
      headboard: { outline: 'rect', pattern: wood ? 'vertical_slats' : 'vertical_channels' }, base: { kind: 'storage_box', storage: /hydraulic/i.test(n + (attrs.storage_type ?? '')) ? 'hydraulic' : 'none' },
      legs: { kind: 'plinth' }, finishes: [{ id: 'f1', name: colour ?? (wood ? 'Natural wood' : 'Taupe'), hex, ...(wood ? {} : { kind }) }] } };
  }
  // lights, from what the store calls them
  if (category === 'furniture.lighting') {
    const style = /chandelier/.test(n) ? 'chandelier' : /pendant|hanging|jhoomar/.test(n) ? 'pendant' : /floor lamp|standing lamp/.test(n) ? 'floor'
      : /table lamp|desk lamp|bedside/.test(n) ? 'table' : /wall|sconce|mirror light|picture light/.test(n) ? 'wall'
      : /strip|profile|linear|magnetic|track|driver|led tape/.test(n) ? 'strip' : 'spot';
    const shadeFinish = /fabric|linen|cotton|jute|silk/i.test(mat) ? 'fabric' : /glass/i.test(mat) ? 'glass' : 'metal';
    return { generator: 'proxy.lamp@1', params: { style }, mount: style === 'pendant' || style === 'chandelier' || style === 'spot' ? 'ceiling' : style === 'wall' ? 'wall' : style === 'strip' ? 'hosted' : style === 'floor' ? 'floor' : 'countertop',
      slots: [...slot('shade', 'Shade or body', shadeFinish, colour ?? 'Black', main ?? '#1f1f22', colour ? 'its colour' : 'not stated: black'), ...slot('legs', 'Base, stem and fittings', 'metal', 'Black metal', '#2b2b2d', 'its fittings')] };
  }
  // storage, a mandir, kids' and study storage: its doors, drawers and shelves as the store counts them
  if (storage || hutch || (/^furniture\.(storage|mandirs)$/.test(category) && !table)) {
    const style = hutch ? 'bookshelf' : /shoe/.test(n) ? 'shoe_rack' : /book|shelf|shelve|display|rack/.test(n) ? 'bookshelf' : /console|entryway|foyer/.test(n) ? 'console'
      : /sideboard|buffet|credenza|crockery/.test(n) ? 'sideboard' : /chest|drawer|bed ?side|night ?stand/.test(n) ? 'drawers' : /tv|entertainment/.test(n) ? 'tv_unit' : 'cabinet';
    const num = (k: string) => { const x = Number(/\d+/.exec(attrs[k] ?? '')?.[0]); return Number.isFinite(x) && x > 0 ? Math.min(8, x) : 0; };
    const bodyFinish = METALIC.test(mat) && !WOOD.test(mat) ? 'metal' : WOOD.test(mat) && !/laminate|particle|mdf|engineered/i.test(mat) ? 'veneer' : 'laminate';
    return { generator: 'proxy.storage@1', params: { style, doors: Math.min(6, num('number_of_doors')), drawers: num('number_of_drawers'), shelves: num('number_of_shelves'), legs: !/wall|hanging|floating/.test(n) }, mount: /wall|hanging|floating/.test(n) ? 'wall' : 'floor',
      slots: [...slot('body', 'Body', bodyFinish, colour, main, 'its colour'), ...legSlot('Legs and handles')] };
  }
  // a kitchen sink, its bowls and drainboard as the store states them
  if (category === 'appliances.sinks') {
    const bowls = /double|2 bowl|two bowl/i.test(n) || Number(/\d/.exec(attrs.number_of_bowl ?? '')?.[0]) >= 2 ? 2 : 1;
    return { generator: 'proxy.appliance@1', params: { appliance: 'sink', bowls, drainboard: /drain/i.test(n) || /yes|with/i.test(attrs.drain_board ?? ''), colorway: colorwayOf(colour, mat) }, mount: 'countertop', slots: [] };
  }
  if (base.generator === 'proxy.appliance@1') return { ...base, params: { ...base.params, colorway: colorwayOf(colour, mat) }, slots: [] };
  return { ...base, slots: slot('body', 'Body', METALIC.test(mat) || /stainless|steel|silver|chrome/i.test(colour ?? '') ? 'metal' : 'laminate', colour, main, 'its colour') };
}

/** An appliance's body colour: black, white, grey for granite or quartz, else steel. */
export function colorwayOf(colour: string | null | undefined, mat = ''): 'steel' | 'black' | 'white' | 'grey' {
  const c = `${colour ?? ''} ${mat}`.toLowerCase();
  return /granite|quartz|grey|gray/.test(c) && !/stainless|steel/.test(c) ? 'grey' : /black|onyx|midnight/.test(c) ? 'black' : /white|ivory|cream/.test(c) ? 'white' : 'steel';
}

/** A store colour's shade code in a finish family: store-<finish>-<colour> */
export const storeShadeCode = (finish: string, name: string) => `store-${finish}-${name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')}`.slice(0, 60);

/** What the store says about it, in a line: its materials, colour, warranty and what it is. */
export function detailsOf(attrs: Record<string, string>, options: Record<string, string> = {}): string {
  const pick = ['primary_material', 'secondary_material', 'upholstery_material', 'leg_material', 'color', 'secondary_color', 'finish', 'seating_capacity', 'chair_type', 'storage_unit_type',
    'number_of_drawers', 'number_of_doors', 'number_of_shelves', 'storage_type', 'reclining_type', 'lights_type', 'bulb_holder_type', 'wattage', 'capacity', 'warranty'];
  const all = { ...attrs, ...options };
  return pick.filter((k) => all[k]).map((k) => `${k.replace(/_/g, ' ')}: ${all[k]}`).join('; ');
}
