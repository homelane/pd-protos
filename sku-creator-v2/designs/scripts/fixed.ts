// 3D for the fixed items (PD, 9 Nov 2026: "In furniture, if there's a bed, you also need the actual design of the bed,
// right, for the 3D to be available to plug into Spacecraft ... pick three modules of each category of the catalogue and
// create 3Ds that we can look at ... In V1, we've also built some, so you can just import them directly here, map them
// to whichever ones have the designs ... We need to get to a place where we have the 3D available for all the
// non-parametric items as well"). Two sources, one change set:
//   1. V1's HomeLane designs (the sofas and beds V1 modelled to the store's drawings, furniture.hlSofa@1 and
//      furniture.hlBed@1, in V2 since the clone): each live HomeLane Store variant of one ("Elara 2 Seater Sofa - JB Ash",
//      "Gemma ... King ... with 1010 (H) Headboard Sarom Savannah 905") is drawn by its design, at its configuration or
//      size, headboard and fabric, read from its name. A name that doesn't say which is left as it is, with why.
//   2. Three items in every group of fixed items with fewer than three drawn (refrigerators, mattresses, headboards...):
//      drawn by the fixed designs (appliance.storeLarge@1, furniture.storeBedroom@1, the store's sofa for a recliner, a
//      TV), the design read from the name, the size the store gives, the colours read off its first photo.
// Nothing is priced differently: a store item keeps the store's price. Each item's design keeps its source as evidence.
//   npm run designs:fixed                      the plan (designs/fixed-plan.csv): what each item is drawn as, and what is left
//   npm run designs:fixed -- --propose         the change set, on a copy (V2_API, default :4199)
//   npm run designs:fixed -- --publish         checked, approved and published (as PD via Claude, PD's ask of 9 Nov 2026)
//   --real                                     on V2's own store (:4192)
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { SOFAS, NEW_RANGE_FABRICS, OLD_RANGE_FABRICS, type SofaConfig } from '../../packages/geometry/src/generators/hlsofa/data.ts';
import { BEDS, BED_FINISHES } from '../../packages/geometry/src/generators/hlbed/data.ts';
import { buildGeometry, getGenerator } from '@v2/geometry';
import { ROOT } from '../../nucleus/scripts/lib.ts';

const arg = (a: string) => process.argv.includes(a);
const publish = arg('--publish'), propose = arg('--propose') || publish, real = arg('--real');
const API = process.env.V2_API ?? (real ? 'http://127.0.0.1:4192' : 'http://127.0.0.1:4199');
if (propose && /:4192\b/.test(API) && !real) throw new Error("this writes V2's own store: run it on a copy (V2_API), or say --real");
const TOKEN = fs.readFileSync(process.env.V2_TOKEN_FILE ?? path.join(ROOT, '.data/token'), 'utf8').trim();
const BY = 'Fixed designs (Claude)', APPROVER = 'PD via Claude';
const DECIDED = 'PD, 9 Nov 2026: "In V1, we\'ve also built some, so you can just import them directly here, map them to whichever ones have the designs ... pick three modules of each category of the catalogue and create 3Ds"';
async function call<T>(p: string, body?: object, by = BY): Promise<T> {
  const r = await fetch(API + p, { method: body ? 'POST' : 'GET', headers: { 'content-type': 'application/json', authorization: `Bearer ${TOKEN}` }, body: body ? JSON.stringify({ by, ...body }) : undefined });
  const j = await r.json() as T & { error?: string };
  if (!r.ok) throw new Error(`${p}: ${j.error ?? r.status}`);
  return j;
}

type Row = { sku_id: string; code: string; name: string; category: string; price: number | null; closed?: unknown };
type Design = { generator: string; params: Record<string, string | number | boolean>; dims?: { width_mm?: number; depth_mm?: number; height_mm?: number }; source: string };
type Plan = { row: Row; design: Design; why: string };
const lc = (x: string) => x.toLowerCase();

// ------------------------------------------------------------------------------------ 1. V1's HomeLane designs
/** a HomeLane sofa variant's design, configuration and fabric, read from its store name */
export function sofaOf(name: string): { design: string; params: Record<string, string>; why: string } | { skip: string } | null {
  const n = lc(name);
  // another maker's sofa that shares a name ("Zenith 2 Seater Leather Sofa by Durian") is not HomeLane's design
  if (/\bby (?!homelane)\w/.test(n)) return null;
  const spec = [...SOFAS].sort((a, b) => b.name.length - a.name.length).find((s) => n.startsWith(lc(s.name)));
  if (!spec) return null;
  if (/cum bed/.test(n)) return { skip: 'a sofa cum bed: V1 drew no sofa cum bed' };
  const side = /\blhs\b/.test(n) ? 'l' : /\brhs\b/.test(n) ? 'r' : null;
  const seats = /\b(1|single|one)[ -]?seater\b/.test(n) ? 1 : /\b(2|two)[ -]?seater\b/.test(n) ? 2 : /\b(3|three)[ -]?seater\b/.test(n) ? 3 : null;
  let config: SofaConfig | null = null;
  if (/ottoman/.test(n)) config = 'ottoman';
  else if (/sectional (4|5) seater|sectional sofa with chaise/.test(n)) config = side ? `sectional_${side}` as SofaConfig : null;
  else if (/(sectional|\+ ?lounger|with lounger)/.test(n) && seats) config = side ? `${seats}s_lounger_${side}` as SofaConfig : null;
  else if (/lounger/.test(n)) config = `lounger_${side ?? 'l'}` as SofaConfig;
  else if (seats) config = `${seats}s` as SofaConfig;
  if (!config) return { skip: `${spec.name}: its configuration isn't in its name` };
  if (!spec.sizes[config]) return { skip: `${spec.name} is not drawn as ${config} in V1` };
  const range = spec.range === 'new' ? NEW_RANGE_FABRICS : OLD_RANGE_FABRICS;
  const fab = [...range].sort((a, b) => b.name.length - a.name.length).find((f) => n.includes(lc(f.name)));
  return { design: spec.id, params: { design: spec.id, config, ...(fab ? { fabric: fab.id } : {}) }, why: `${spec.name} ${config}${fab ? `, ${fab.name}` : ', its fabric not in its name (drawn in the range\'s own)'}` };
}

/** a HomeLane bed variant's design, size, headboard and fabric, read from its store name */
export function bedOf(name: string): { design: string; params: Record<string, string>; why: string } | { skip: string } | null {
  const n = lc(name).replace(/\s+/g, ' ');
  if (/\bby (?!homelane)\w/.test(n)) return null;
  const spec = BEDS.find((b) => n.startsWith(lc(b.name)) || n.startsWith(lc(b.store_name)) || (b.id === 'channel' && /vertical channel/.test(n)));
  if (!spec) return null;
  const size = /\bking\b/.test(n) ? 'king' : /\bqueen\b/.test(n) ? 'queen' : null;
  if (!size) return { skip: `${spec.name}: its size isn't in its name` };
  const hb = Number(/(?:with )?(\d{3,4}) ?\(h\) headboard|headboard (\d{3,4}) ?\(h\)|outer headboard \d+ ?\(w\) x (\d{3,4}) ?\(h\)/.exec(n)?.slice(1).find(Boolean) ?? NaN);
  const headboard = Number.isFinite(hb) && spec.heights.includes(hb) ? String(hb) : 'std';
  const fin = [...BED_FINISHES].sort((a, b) => b.name.length - a.name.length).find((f) => n.includes(lc(f.name))) ?? (spec.range === 'sheesham' ? BED_FINISHES.find((f) => f.id === 'sheesham') : undefined);
  return { design: spec.id, params: { design: spec.id, size, headboard, ...(fin ? { finish: fin.id } : {}) }, why: `${spec.name} ${size}${headboard !== 'std' ? `, ${headboard} mm headboard` : ''}${fin ? `, ${fin.name}` : ', its finish not in its name'}` };
}

// ------------------------------------------------------------------------------- 2. three in every group
/** each group of fixed items, the generator that draws it, and how a name says which of its designs */
const GROUPS: { cat: string; generator: string; pick: (n: string) => Record<string, string | number> | null; colours: string[]; photo?: boolean }[] = [
  { cat: 'appliances.refrigerators', generator: 'appliance.storeLarge@1', colours: ['body', 'panel', 'accent'], pick: (n) => ({ design: /side[- ]by[- ]side|french|quad|multi[- ]door|four door/.test(n) ? 'fridge_side_by_side' : /double|top freezer|bottom freezer|two door|\bdd\b/.test(n) ? 'fridge_double_door' : 'fridge_single_door' }) },
  { cat: 'appliances.washing-machines', generator: 'appliance.storeLarge@1', colours: ['body', 'panel', 'accent'], pick: (n) => ({ design: /top[- ]load/.test(n) ? 'washer_top_load' : 'washer_front_load' }) },
  { cat: 'appliances.dishwashers', generator: 'appliance.storeLarge@1', colours: ['body', 'panel', 'accent'], pick: () => ({ design: 'dishwasher' }) },
  { cat: 'appliances.microwaves', generator: 'appliance.storeLarge@1', colours: ['body', 'panel', 'accent'], pick: (n) => ({ design: /convection|grill/.test(n) ? 'microwave_convection' : 'microwave_solo' }) },
  { cat: 'appliances.built-in-ovens', generator: 'appliance.storeLarge@1', colours: ['body', 'panel', 'accent'], pick: (n) => (/microwave/.test(n) ? { design: 'microwave_convection' } : { design: 'oven_built_in' }) },
  { cat: 'appliances.oven', generator: 'appliance.storeLarge@1', colours: ['body', 'panel', 'accent'], pick: (n) => (/microwave/.test(n) ? { design: 'microwave_convection' } : { design: 'oven_built_in' }) },
  { cat: 'appliances.air-conditioners', generator: 'appliance.storeLarge@1', colours: ['body', 'panel', 'accent'], pick: (n) => (/window|portable|cassette|tower/.test(n) ? null : { design: 'ac_split' }) },
  { cat: 'appliances.fan', generator: 'appliance.storeLarge@1', colours: ['body', 'panel', 'accent'], pick: (n) => (/pedestal|table fan|wall fan|exhaust|tower/.test(n) ? null : { design: 'fan_ceiling' }) },
  { cat: 'appliances.tap', generator: 'appliance.storeLarge@1', colours: ['body', 'panel', 'accent'], pick: (n) => ({ design: /wall/.test(n) ? 'tap_wall_mixer' : 'tap_pillar' }) },
  { cat: 'appliances.televisions', generator: 'appliance.storeHome@1', colours: ['body', 'panel', 'accent'], pick: (n) => ({ design: /frame/.test(n) ? 'tv_frame' : 'tv_panel' }) },
  { cat: 'furniture.mattress', generator: 'furniture.storeBedroom@1', colours: ['body', 'second', 'accent'], pick: (n) => ({ design: /pillow ?top|euro ?top/.test(n) ? 'mattress_pillow_top' : 'mattress_plain' }) },
  { cat: 'furniture.headboards', generator: 'furniture.storeBedroom@1', colours: ['body', 'second', 'accent'], photo: true, pick: (n) => ({ design: /channel|vertical|stripe|panel(l)?ed/.test(n) ? 'headboard_channel' : 'headboard_tufted' }) },
  { cat: 'furniture.dressing-tables', generator: 'furniture.storeBedroom@1', colours: ['body', 'second', 'accent'], photo: true, pick: () => ({ design: 'dressing_table_mirror' }) },
  { cat: 'furniture.storage', generator: 'furniture.storeBedroom@1', colours: ['body', 'second', 'accent'], photo: true, pick: (n) => ({ design: /shoe/.test(n) ? 'shoe_rack' : /book|shelf|rack/.test(n) ? 'bookshelf' : /wardrobe|almirah/.test(n) ? 'wardrobe_free_standing' : /sideboard|cabinet|buffet|crockery/.test(n) ? 'sideboard' : 'chest_of_drawers' }) },
  { cat: 'furniture.consoles', generator: 'furniture.storeBedroom@1', colours: ['body', 'second', 'accent'], photo: true, pick: () => ({ design: 'console_slim' }) },
  { cat: 'furniture.tables', generator: 'furniture.storeBedroom@1', colours: ['body', 'second', 'accent'], photo: true, pick: (n) => (/console|entry|foyer/.test(n) ? { design: 'console_slim' } : null) },
  { cat: 'furniture.recliners', generator: 'furniture.storeSofa@1', colours: ['fabric', 'accent'], pick: (n) => ({ design: 'recliner', seats: /\b3\b|three/.test(n) ? 3 : /\b2\b|two/.test(n) ? 2 : 1 }) },
];

/** the colour a name says (its finish or its body), as a hex: the words the store uses */
const NAMED: [RegExp, string][] = [
  [/\b(rose gold)\b/, '#b76e79'], [/\b(stainless|steel|inox|silver|chrome|satin)\b/, '#b9bdc2'], [/\b(black|ebony|charcoal)\b/, '#1d1d1f'], [/\b(white|frost)\b/, '#ececea'],
  [/\b(grey|gray|graphite|ash)\b/, '#7e8287'], [/\b(cream|ivory|beige|off[- ]white)\b/, '#e6dcc6'], [/\bteak\b/, '#8a5a33'], [/\bwalnut\b/, '#5a3c2c'], [/\b(oak|natural wood)\b/, '#b08a5f'],
  [/\b(wenge|dark oak|cappuccino)\b/, '#4a3326'], [/\b(brown|cherry|mahogany|chocolate)\b/, '#6b4a35'], [/\b(blue|navy|indigo)\b/, '#3d5a8c'], [/\b(green|olive|sage)\b/, '#5d6b4a'],
  [/\b(red|maroon|wine)\b/, '#7a2a2a'], [/\b(gold|brass)\b/, '#b89a5a'], [/\b(pink|blush)\b/, '#d9a7a7'], [/\b(yellow|mustard)\b/, '#c9a43a'],
];
const namedColour = (n: string) => NAMED.find(([re]) => re.test(n))?.[1] ?? null;
/** a HomeLane fabric by its name (the store's own recliners, headboards): its colour as V1 recorded it */
const FABRICS = [...NEW_RANGE_FABRICS, ...OLD_RANGE_FABRICS, ...BED_FINISHES].sort((a, b) => b.name.length - a.name.length);
const fabricColour = (n: string) => FABRICS.find((f) => n.includes(lc(f.name)))?.hex ?? null;

/** a photo's colours, most of it first: the item's own, then a second, then the brightest accent (not the white behind it) */
function coloursOf(jpg: Buffer): string[] {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'v2-col-'));
  try {
    fs.writeFileSync(path.join(dir, 'a.jpg'), jpg);
    execFileSync('sips', ['-Z', '64', '-s', 'format', 'bmp', path.join(dir, 'a.jpg'), '--out', path.join(dir, 'a.bmp')], { stdio: 'ignore' });
    const b = fs.readFileSync(path.join(dir, 'a.bmp'));
    const off = b.readUInt32LE(10), w = b.readInt32LE(18), h = Math.abs(b.readInt32LE(22)), bpp = b.readUInt16LE(28) / 8, stride = Math.ceil((w * bpp) / 4) * 4;
    const bins = new Map<string, { n: number; r: number; g: number; b: number }>();
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const i = off + y * stride + x * bpp, B = b[i], G = b[i + 1], R = b[i + 2];
      if (R > 228 && G > 228 && B > 228) continue;                         // the white behind it
      const k = `${R >> 5}${G >> 5}${B >> 5}`, c = bins.get(k) ?? { n: 0, r: 0, g: 0, b: 0 };
      c.n++; c.r += R; c.g += G; c.b += B; bins.set(k, c);
    }
    const hex = (c: { n: number; r: number; g: number; b: number }) => `#${[c.r, c.g, c.b].map((v) => Math.round(v / c.n).toString(16).padStart(2, '0')).join('')}`;
    const rgb = (c: { n: number; r: number; g: number; b: number }) => [c.r / c.n, c.g / c.n, c.b / c.n];
    const ranked = [...bins.values()].sort((a, b2) => b2.n - a.n);
    if (!ranked.length) return [];
    const far = (a: number[], b2: number[]) => Math.hypot(a[0] - b2[0], a[1] - b2[1], a[2] - b2[2]) > 70;
    const first = ranked[0], second = ranked.find((c) => far(rgb(c), rgb(first))) ?? first;
    const sat = (c: number[]) => Math.max(...c) - Math.min(...c);
    const accent = [...ranked.slice(0, 12)].sort((a, b2) => sat(rgb(b2)) - sat(rgb(a)))[0];
    return [hex(first), hex(second), hex(accent)];
  } catch { return []; } finally { fs.rmSync(dir, { recursive: true, force: true }); }
}

type Ver = { version: { generator_key?: string | null; width_mm?: number | null; depth_mm?: number | null; height_mm?: number | null; geometry?: { store?: { images?: string[]; attrs?: Record<string, unknown> } } | null } };

/** a length as the store writes it, in mm: "91.2 cm", "1.78 m", "1560mm", "72in", "6+2 Inch" */
const toMm = (n: string, unit: string) => { const x = n.split('+').reduce((a, y) => a + Number(y), 0); const u = unit.toLowerCase(); return Math.round(x * (u.startsWith('m') && u !== 'mm' ? 1000 : u === 'cm' ? 10 : u.startsWith('in') ? 25.4 : u === 'ft' || u === 'feet' ? 304.8 : 1)); };
const LEN = String.raw`(\d+(?:\.\d+)?(?:\+\d+(?:\.\d+)?)?)\s*(mm|cm|m|in|inch|inches|ft|feet)\b`;
/** its three sizes as the store states them, in any order: the version's, else a dimensions attribute (not its packing
 *  or its outdoor unit), else its name ("72in x 36in", a thickness "6+2 Inch") */
function statedSizes(v: Ver['version'], name: string): number[] | null {
  const own = [v.width_mm, v.depth_mm, v.height_mm].filter((x): x is number => !!x && x > 0);
  if (own.length === 3) return own;
  const attrs = Object.entries(v.geometry?.store?.attrs ?? {}).filter(([k]) => /dimension/.test(k) && !/packag|outdoor/.test(k)).map(([, x]) => String(x));
  for (const a of attrs) { const xs = [...a.matchAll(new RegExp(LEN, 'gi'))].map((m) => toMm(m[1], m[2])); if (xs.length >= 3) return xs.slice(0, 3); }
  const xs = [...name.matchAll(new RegExp(LEN, 'gi'))].map((m) => toMm(m[1], m[2])).filter((x) => x > 0);
  return xs.length >= 3 ? xs.slice(0, 3) : null;
}
/** a mattress's or a cushion's size from its name: its length and width, its thickness ("72in x 36in", "6+2 Inch") */
function mattressSizes(name: string): number[] | null {
  const lw = new RegExp(String.raw`(\d+(?:\.\d+)?)\s*(?:in|inch|")?\s*x\s*(\d+(?:\.\d+)?)\s*(in|inch|cm|mm)`, 'i').exec(name);
  const t = new RegExp(String.raw`(\d+(?:\+\d+)?)\s*(inch|in)\b(?!\s*x)`, 'i').exec(name);
  if (!lw) return null;
  const sizes = [toMm(lw[1], lw[3]), toMm(lw[2], lw[3])];
  return t ? [...sizes, toMm(t[1], t[2])] : null;
}
/** the stated sizes read in the order the design is shaped (a fridge's longest is its height, an AC's its width, a
 *  mattress's its length): each axis of the design at its own size, by rank, takes the stated size of the same rank */
function shaped(generator: string, params: Record<string, string | number>, sizes: number[]): { width_mm: number; depth_mm: number; height_mm: number } | null {
  const g = getGenerator(generator);
  if (!g) return null;
  const defs = structuredClone(g.params).map((p) => (params[p.key] !== undefined ? { ...p, default_value: params[p.key] as never } : p));
  const out = buildGeometry({ generator_key: generator, parameters: defs, width_mm: null, depth_mm: null, height_mm: null });
  if (!out) return null;
  const axes = [['width_mm', out.bounds.w], ['depth_mm', out.bounds.d], ['height_mm', out.bounds.h]] as const;
  const byRank = [...axes].sort((a, b) => a[1] - b[1]), stated = [...sizes].sort((a, b) => a - b);
  // a size far from anything the design is (a headboard stated 307 mm tall) is not taken: that axis keeps the design's own
  const own = Object.fromEntries(axes) as Record<string, number>;
  return Object.fromEntries(byRank.map(([k], i) => [k, stated[i] >= own[k] * 0.4 && stated[i] <= own[k] * 2.5 ? stated[i] : Math.round(own[k])])) as { width_mm: number; depth_mm: number; height_mm: number };
}
const drawnBy = (g: string | null | undefined) => !!g && !/^proxy\./.test(g);

async function plan(): Promise<{ plans: Plan[]; left: { code: string; name: string; why: string }[] }> {
  const rows = ((await call<{ rows: Row[] }>('/api/items')).rows).filter((r) => !r.closed && /^HLS-/.test(r.code));
  const plans: Plan[] = [], left: { code: string; name: string; why: string }[] = [];
  const ver = async (r: Row) => (await call<Ver>(`/api/items/${encodeURIComponent(r.sku_id)}/version`)).version;
  // 1. V1's HomeLane designs
  for (const r of rows.filter((x) => x.category === 'furniture.sofas' || x.category === 'furniture.beds')) {
    const m = r.category === 'furniture.sofas' ? sofaOf(r.name) : bedOf(r.name);
    if (!m) continue;
    if ('skip' in m) { left.push({ code: r.code, name: r.name, why: m.skip }); continue; }
    const generator = r.category === 'furniture.sofas' ? 'furniture.hlSofa@1' : 'furniture.hlBed@1';
    plans.push({ row: r, design: { generator, params: m.params, source: `V1's HomeLane ${r.category === 'furniture.sofas' ? 'sofa' : 'bed'} design, modelled to the store's drawings; matched by its store name: ${r.name}` }, why: m.why });
  }
  // 2. three in every group with fewer than three drawn
  for (const g of GROUPS) {
    const inGroup = rows.filter((r) => r.category === g.cat);
    const vs = new Map<string, Awaited<ReturnType<typeof ver>>>();
    let drawn = 0;
    // what is drawn already (a proxy box is not)
    for (const r of inGroup.slice(0, 400)) { const v = await ver(r); vs.set(r.sku_id, v); if (drawnBy(v.generator_key)) drawn++; }
    const want = Math.max(0, 3 - drawn);
    if (!want) continue;
    // one of each design the group's names call for first, then the rest; items with a size and a photo before others
    const cands = inGroup.filter((r) => vs.has(r.sku_id) && !drawnBy(vs.get(r.sku_id)!.generator_key)).map((r) => ({ r, v: vs.get(r.sku_id)!, p: g.pick(lc(r.name)) })).filter((x) => x.p)
      .sort((a, b) => Number(!!(b.v.width_mm && b.v.height_mm)) - Number(!!(a.v.width_mm && a.v.height_mm)) || Number(!!b.v.geometry?.store?.images?.length) - Number(!!a.v.geometry?.store?.images?.length));
    const seen = new Set<string>(), chosen: typeof cands = [];
    // a design each first, then other products (not another colour of one already chosen)
    const product = (r: Row) => lc(r.name).replace(/\(.*?\)|-.*$|\|.*$/g, '').trim();
    for (const c of cands) if (chosen.length < want && !seen.has(String(c.p!.design))) { chosen.push(c); seen.add(String(c.p!.design)); }
    for (const c of cands) if (chosen.length < want && !chosen.includes(c) && !chosen.some((x) => product(x.r) === product(c.r))) chosen.push(c);
    for (const c of cands) if (chosen.length < want && !chosen.includes(c)) chosen.push(c);
    for (const c of chosen) {
      // its colours: a HomeLane fabric by name, else the colour its name says, else (furniture on a plain shot) its photo's
      let cols: string[] = [], from = 'the design\'s own colours';
      const n = lc(c.r.name), fab = fabricColour(n), named = namedColour(n);
      if (fab) { cols = [fab]; from = 'its fabric\'s colour, by name'; }
      else if (g.photo) {
        try { const res = await fetch(`${API}/api/catalogue/photo/${encodeURIComponent(c.r.sku_id)}/0.jpg`, { headers: { authorization: `Bearer ${TOKEN}` } }); if (res.ok) cols = coloursOf(Buffer.from(await res.arrayBuffer())); } catch { /* no photo */ }
        if (named) cols = [named, ...cols.slice(1)];
        if (cols.length) from = named ? 'the colour its name says, the rest read off its photo' : 'its colours read off its photo';
      } else if (named) { cols = [named]; from = 'the colour its name says'; }
      const params: Record<string, string | number> = { ...c.p! };
      g.colours.forEach((k, i) => { if (cols[i]) params[k] = cols[i]; });
      // its size: the store's three, read in the order its design is shaped (the store writes W x H x D as often as
      // W x D x H); none stated, its design's own
      const sizes = statedSizes(c.v, c.r.name) ?? (/mattress/.test(g.cat) ? mattressSizes(c.r.name) : null);
      const dims = sizes ? shaped(g.generator, params, sizes) : null;
      const moved = !!dims && (dims.width_mm !== c.v.width_mm || dims.depth_mm !== c.v.depth_mm || dims.height_mm !== c.v.height_mm);
      // the store's size stands; with none, the design's own
      const sized = !dims ? 'at its design\'s own size (the store states none)' : !moved ? 'at the size the store gives' : `at the store's sizes read in the order its design is shaped (${dims.width_mm} W x ${dims.depth_mm} D x ${dims.height_mm} H mm${c.v.width_mm ? `; read before as ${c.v.width_mm} x ${c.v.depth_mm} x ${c.v.height_mm}` : ''})`;
      plans.push({ row: c.r, design: { generator: g.generator, params, ...(moved ? { dims } : {}), source: `drawn as its store photo shows it, in ${from}, ${sized}` }, why: `${g.cat}: ${String(c.p!.design)}${moved ? `, ${dims!.width_mm}x${dims!.depth_mm}x${dims!.height_mm}` : ''}` });
    }
    if (chosen.length < want) left.push({ code: g.cat, name: '', why: `${want - chosen.length} more wanted: no name there says a design these draw` });
  }
  return { plans, left };
}

const { plans, left } = await plan();
const by = new Map<string, number>();
for (const p of plans) by.set(`${p.design.generator} ${p.row.category}`, (by.get(`${p.design.generator} ${p.row.category}`) ?? 0) + 1);
console.log(`${plans.length} items to draw:`);
for (const [k, n] of [...by].sort()) console.log(`  ${n.toString().padStart(4)}  ${k}`);
console.log(`${left.length} left as they are (see the plan)`);
const csv = (x: unknown) => `"${String(x ?? '').replace(/"/g, '""')}"`;
fs.writeFileSync(path.join(ROOT, 'designs/fixed-plan.csv'), ['code,name,category,generator,params,why', ...plans.map((p) => [p.row.code, p.row.name, p.row.category, p.design.generator, JSON.stringify(p.design.params), p.why].map(csv).join(',')),
  ...left.map((l) => [l.code, l.name, '', 'left as it is', '', l.why].map(csv).join(','))].join('\n'));
console.log('plan: designs/fixed-plan.csv');

if (propose) {
  const edits = Object.fromEntries(plans.map((p) => [p.row.sku_id, { design: p.design }]));
  const title = `3D for ${plans.length} fixed items: V1's HomeLane sofas and beds, and three in every group`;
  const made = await call<{ set: number; items: number; skipped: { code: string; why: string }[] }>('/api/sets', { kind: 'bulk', spec: { skus: Object.keys(edits), edit: {}, edits, title }, reason: title, evidence: DECIDED });
  console.log(`change set #${made.set}: ${made.items} items${made.skipped.length ? `, ${made.skipped.length} passed over` : ''}`);
  if (publish) {
    const ck = await call<{ pass: number; fail: { code: string; stops: string[] }[]; items: number }>(`/api/sets/${made.set}/check`, {});
    console.log(`checked: ${ck.pass} pass, ${ck.fail.length} fail`);
    // anything the check stops is said, and nothing is approved: the set waits on Approvals as it is
    if (ck.fail.length) { for (const f of ck.fail.slice(0, 10)) console.log(`  ${f.code}: ${f.stops.join('; ').slice(0, 240)}`); throw new Error(`change set #${made.set} is not approved: ${ck.fail.length} items fail their check`); }
    await call(`/api/sets/${made.set}/approve`, { reason: DECIDED }, APPROVER);
    await call(`/api/sets/${made.set}/publish`, { reason: DECIDED }, APPROVER);
    console.log(`published as ${APPROVER}`);
  }
}
