// The HomeLane Store's catalogue as V2 holds it (PD, 7 Nov 2026: "bring in all the data to build the entire DB of the
// different families, groups, and SKUs"; Bangalore only; the 3D a second step). From the pages hlstore:catalogue staged:
//   - a SKU is what the store sells: a simple product, or a variant of a configurable one (a variant also listed on its own
//     is kept once, in its family). Coded HLS-<the store's SKU>, as V2 codes the store's items already.
//   - a family is the store's own grouping: a configurable product and its variants, or a simple product on its own.
//     Nothing is grouped by guessing from names.
//   - a group is the deepest category of the store's Spacecraft tree a product sits in; its V2 category is the room and
//     kind (furniture.sofas, appliances.chimneys, decor.wallpapers, services.painting...), taken from the items V2 holds
//     already where the store's tree and V2 agree, else from the tree (rule hl.group.tree).
//   - its price is the Bangalore store view's selling price, its MRP kept beside it; its size is read from the store's
//     dimensions, never guessed (a size that can't be read is left out, with the rule that says why); its unit of sale is
//     what the store quotes it by (a roll, a sq ft, a running ft, a piece).
// Every decision is a case with its rule. Writes .data/hlstore/catalogue/build/ (git ignores .data).
//   npm run hlstore:build
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const IN = path.join(ROOT, '.data/hlstore/catalogue/pages'), OUT = path.join(ROOT, '.data/hlstore/catalogue/build');
const V2_ITEMS = process.env.V2_ITEMS;   // optional: a saved /api/items listing, for the categories V2 gives store items now

type Attr = { code: string; value?: string; selected_options?: { label: string }[] };
type Price = { minimum_price: { regular_price: { value: number }; final_price: { value: number } }; maximum_price?: { regular_price: { value: number }; final_price: { value: number } } };
type Prod = { __typename: string; sku: string; name: string; url_key?: string; stock_status: string; categories?: { name: string; level: number; url_path: string }[]; price_range: Price;
  small_image?: { url: string }; media_gallery?: { url: string }[]; short_description?: { html: string }; description?: { html: string }; custom_attributesV2?: { items: Attr[] };
  configurable_options?: { attribute_code: string; label: string; values: { label: string }[] }[]; variants?: { attributes: { code: string; label: string }[]; product: Prod }[] };

export const RULES = [
  { code: 'hl.sku.one', title: 'One SKU per thing the store sells', decides: 'a simple product, or each variant of a configurable product; a variant the store also lists on its own is kept once, in its family' },
  { code: 'hl.family.store', title: 'Families as the store groups them', decides: "a configurable product and its variants are one family, its options the store's; a simple product is a family of one" },
  { code: 'hl.group.tree', title: "Groups from the store's Spacecraft tree", decides: "a product's group is the deepest Spacecraft category it sits in; its V2 category is the room and the kind in the store's own words for it (a table by its table type), or the one V2 already gives all of that group's items" },
  { code: 'hl.price.bangalore', title: 'Priced as Bangalore sells it', decides: "the Bangalore store view's selling price, with its MRP beside it; a product the store lists at no price has none" },
  { code: 'hl.size.read', title: 'Sizes read, never guessed', decides: "width, depth and height read from the store's dimensions in their own units (labelled W, D, H or L where the store labels them, else in the store's order width x depth x height); two numbers or none leave the size out" },
  { code: 'hl.unit.store', title: 'Sold by the unit the store quotes', decides: 'a wallpaper by the roll (its area kept), work quoted per sq ft or per running ft by that, the rest by the piece' },
  { code: 'hl.cost.never', title: 'No cost from the store', decides: "the store's vendor, transfer and buying prices are never read; a cost comes from Valence or PD's margin sheet" },
  { code: 'hl.cost.hds-line', title: "Cost from HomeLane's HDS margins", decides: "a SKU's cost is its price without GST less its line's margin on order value in HomeLane's HDS Margin Monitor, FY26-27 Apr-Sep 2026: the line's average, not the SKU's own, until Valence gives its buying price" },
  { code: 'hl.unit.selling', title: "Sold by the store's selling unit", decides: "a SKU's unit is the one the store prints beside its price (selling UOM: sq ft, running ft, box, panel, roll, metre, day, piece), else the one its name or quote says; its GST class kept" },
] as const;

const norm = (s: string) => `HLS-${s.toUpperCase().replace(/[^A-Z0-9-]+/g, '-').replace(/-+/g, '-').replace(/^-|-$/g, '')}`.slice(0, 40);
const attr = (p: Prod, code: string) => { const a = p.custom_attributesV2?.items.find((x) => x.code === code); return a ? (a.value ?? a.selected_options?.map((o) => o.label).join(' / ') ?? '').trim() || null : null; };
const text = (html?: string | null) => (html ?? '').replace(/<[^>]+>/g, ' ').replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/\s+/g, ' ').trim();
// a picture at the store's own address (its CDN, hlstore.gumlet.io, no longer serves), never the store's placeholder
const img = (u?: string | null) => (u && !/placeholder/.test(u) ? u.replace(/^https?:\/\/hlstore\.gumlet\.io\//, 'https://www.homelanestore.com/') : null);
const slug = (s: string) => s.toLowerCase().replace(/&/g, 'and').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

/** Width, depth and height in mm from the store's dimensions, or why not. Each number in its own unit, else the unit
 *  after the three, else the one the text says it is listed in; each by its own label (W, D, H, L, B), else by an order
 *  the store gives after the three (WxDxH, LxBxH...), else in the store's usual order width x depth x height. Three
 *  numbers with no unit anywhere are mm only when the largest is 300 or more; else the size is left out. */
export function readSize(raw: string | null): { w: number; d: number; h: number; quote: string; how: string } | { why: string; quote: string | null } {
  if (!raw) return { why: 'the store gives no dimensions', quote: null };
  const s = raw.replace(/\s+/g, ' ').replace(/[″”"]|''/g, ' in ').replace(/[′’']/g, ' ft ').replace(/×|\*/g, 'x');
  const UNIT: Record<string, number> = { mm: 1, cm: 10, m: 1000, mtr: 1000, mtrs: 1000, meter: 1000, metre: 1000, in: 25.4, inch: 25.4, inches: 25.4, ft: 304.8, feet: 304.8 };
  const U = '(mm|cm|mtrs?|metre|meter|m|inch(?:es)?|in|ft|feet)';
  const unit = (u?: string) => (u ? UNIT[u.toLowerCase()] : undefined);
  // a term: an optional label in front ((W)2930, W: 2930), the number, its unit, an optional label after (83 in (L), 89 D)
  const T = `(?:\\(\\s*([LWBDH])\\s*\\)\\s*|\\b([LWBDH])\\s*[:\\-]\\s*)?(\\d+(?:\\.\\d+)?)\\s*${U}?\\s*(?:\\(?\\s*([LWBDH])\\s*\\)?(?![a-wyz])(?!\\s*x\\s*[LWBDH]\\s*x))?\\s*${U}?`;
  const m = new RegExp(`${T}\\s*x\\s*${T}\\s*x\\s*${T}(?:\\s*\\(?\\s*([LWBDH])\\s*x\\s*([LWBDH])\\s*x\\s*([LWBDH])\\s*(?:in\\s*)?${U}?\\s*\\)?)?(?:\\s*(?:in\\s*)?${U}\\b)?`, 'i').exec(s);
  if (!m) return { why: /\dx|\d\s+x/i.test(s) ? 'two numbers or an area, not three' : 'no size in it', quote: raw };
  const terms = [0, 6, 12].map((k) => ({ n: Number(m[k + 3]), u: unit(m[k + 4] ?? m[k + 6]), l: (m[k + 1] ?? m[k + 2] ?? m[k + 5])?.toUpperCase() }));
  // a number without its own unit takes the one after the three, else its neighbours', else the one the text is listed in
  const after = unit(m[22]) ?? unit(m[23]);
  const listed = /listed in inch|in inches/i.test(s) ? 25.4 : /in\s*mm/i.test(s) ? 1 : undefined;
  const near = terms[2].u ?? terms[1].u ?? terms[0].u;
  let mm = terms.map((t) => t.n * (t.u ?? after ?? near ?? listed ?? NaN));
  let how = '';
  if (mm.some((x) => Number.isNaN(x))) {
    const raw3 = terms.map((t) => t.n);
    if (Math.max(...raw3) < 300) return { why: 'three numbers with no unit, too small to be mm', quote: raw };
    mm = raw3; how = 'no unit given: read as mm (the largest is 300 or more), ';
  }
  if (!mm.every((x) => x >= 1 && x <= 12000)) return { why: 'its three numbers are not a size between 1 and 12,000 mm', quote: raw };
  const letters = terms.every((t) => t.l) ? terms.map((t) => t.l!) : m[19] ? [m[19], m[20], m[21]].map((x) => x.toUpperCase()) : null;
  if (!letters) return { w: Math.round(mm[0]), d: Math.round(mm[1]), h: Math.round(mm[2]), quote: raw, how: `${how}in the store's order, width x depth x height` };
  const by: Record<string, number> = {}; letters.forEach((l, i) => { if (by[l] == null) by[l] = mm[i]; });
  const w = by.W ?? by.L, d = by.W != null ? by.D ?? by.B ?? by.L : by.D ?? by.B, h = by.H;
  if (w == null || d == null || h == null) return { why: `labelled ${letters.join('x')}, not width, depth and height`, quote: raw };
  return { w: Math.round(w), d: Math.round(d), h: Math.round(h), quote: raw, how: `${how}by its labels ${letters.join(' x ')}` };
}

// the field a product's size is in: dimensions, or a field named for it (a pooja unit's, a panel's); never a sink's cut-out,
// a bowl's or a storage box's inside
const dimsOf = (p: Prod) => { const a = (p.custom_attributesV2?.items ?? []).find((x) => /dimension/.test(x.code) && !/cutting|bowl|internal/.test(x.code) && (x.value ?? '').trim()); return a?.value?.trim() ?? null; };

/** What the store quotes it by. */
export function unitOf(p: Prod): { unit: string; per?: string; why: string } {
  const roll = attr(p, 'roll_area');
  if (roll) return { unit: 'roll', per: roll, why: `a roll of ${roll}${attr(p, 'average_utilization') ? `, ${attr(p, 'average_utilization')} usable on average` : ''}` };
  const said = `${p.name} ${attr(p, 'how_to_quote') ?? ''}`.toLowerCase();
  if (/\b(per|\/)\s*(sq\.?\s*ft|sqft|sft|square feet)\b|\bsq\.?\s*ft\b|\bsqft\b/.test(said)) return { unit: 'sq ft', why: 'the store quotes it per sq ft' };
  if (/\b(per|\/)\s*(r\.?\s*ft|rft|running f(ee|oo)t|rmt)\b|\brft\b|\brunning f(ee|oo)t\b/.test(said)) return { unit: 'running ft', why: 'the store quotes it per running ft' };
  if (/\b(per|\/)\s*(sq\.?\s*m|sqm)\b/.test(said)) return { unit: 'sq m', why: 'the store quotes it per sq m' };
  return { unit: 'piece', why: 'by the piece' };
}

/** The deepest Spacecraft category a product sits in, and its V2 category: the room (furniture, decor, appliances,
 *  services, custom work) and the kind, from the store's own words for it (all-sofa-sets, homelane-sofas and sofas are
 *  sofas); a table by the store's table_type. Where V2 already gives that exact group's items a category, that one. */
const KIND: [RegExp, string][] = [[/sofa/, 'sofas'], [/recliner/, 'recliners'], [/headboard/, 'headboards'], [/mattress/, 'mattress'], [/pooja|mandir/, 'mandirs'],
  [/dining/, 'dining-tables'], [/^(all-)?beds?$|homelane-beds/, 'beds'], [/chair/, 'chairs'], [/storage/, 'storage'], [/mirror/, 'mirrors'], [/flooring/, 'flooring'], [/carpet|rug/, 'rugs'], [/curtain|blind/, 'curtains-blinds']];
const TABLE: [RegExp, string][] = [[/coffee|center|centre/, 'coffee-tables'], [/side|end|nest|bedside|night/, 'side-tables'], [/study|computer|gaming|office/, 'study'], [/dining/, 'dining-tables'], [/dressing/, 'dressing-tables'], [/console/, 'consoles']];
function groupOf(p: Prod, known: Map<string, string>): { group: string; group_name: string; category: string; why: string } {
  const sc = (p.categories ?? []).filter((c) => c.url_path.startsWith('spacecraft/')).sort((a, b) => b.level - a.level)[0];
  const tree = sc?.url_path ?? (p.categories ?? []).sort((a, b) => b.level - a.level)[0]?.url_path ?? 'uncategorised';
  const k = known.get(tree);
  if (k) return { group: tree, group_name: sc?.name ?? tree, category: k, why: `V2 already holds the store's ${tree} as ${k}` };
  const parts = tree.split('/').filter((x) => x !== 'spacecraft');
  const room = parts[0] === 'appliance-decor' ? (parts[1] === 'appliances' ? 'appliances' : 'decor') : /^custom/.test(parts[0]) ? 'custom' : ['furniture', 'services', 'decor'].includes(parts[0]) ? parts[0] : 'uncategorised';
  // the kind: the store's deepest word for it, plainly (no all-, homelane- or a DesignCafe -dc)
  const deep = (parts[0] === 'appliance-decor' ? parts.slice(2) : parts.slice(1)).filter(Boolean);
  const plain = (x: string) => x.replace(/^all-|^homelane-|-dc$/g, '');
  // decor by its branch (wallpapers, curtains and blinds, lighting...; a collection is its group), the decor branch by the
  // kind under it (mirrors, flooring, rugs)
  let kind = room === 'furniture' ? plain(deep[deep.length - 1] ?? 'furniture') : room === 'appliances' ? plain(deep[0] ?? 'appliances')
    : room === 'decor' && parts[0] === 'appliance-decor' ? plain(parts[1] === 'decor' ? deep[0] ?? 'decor' : parts[1]) : plain(deep[0] ?? room);
  if (room === 'furniture' && parts[1] === 'kids-furniture') kind = 'kids';
  else if (room === 'furniture' || room === 'decor') kind = KIND.find(([re]) => re.test(kind))?.[1] ?? kind;
  if (room === 'furniture' && /tables?$/.test(kind)) { const t = (attr(p, 'table_type') ?? '').toLowerCase(); kind = TABLE.find(([re]) => re.test(t))?.[1] ?? 'tables'; }
  return { group: tree, group_name: sc?.name ?? tree, category: `${room}.${slug(kind) || room}`, why: `the store's ${tree}` };
}

/** HomeLane's HDS margins on order value, FY26-27 Apr-Sep 2026 (HDS Margin Monitor (Install) FY 26-27, PD's sheet, its
 *  Monitor tab as copied 1 Nov 2026), by the line a V2 category falls in. A line's average, not any SKU's own. */
// HomeLane's margin by HDS line: in V2's engine, where a project's profit costs a service by it too
export { HDS_LINE, hdsLine } from '@v2/engine';
import { hdsLine } from '@v2/engine';
const SELL: Record<string, string> = { sft: 'sq ft', sqft: 'sq ft', 'sq. ft': 'sq ft', rft: 'running ft', roll: 'roll', box: 'box', panel: 'panel', 'mtr(s)': 'm', m: 'm', days: 'day', 'no(s)': 'piece', unit: 'piece', 'unit(s)': 'piece' };
type Units = Record<string, { sell: string | null; uom: string | null; gst: string | null }>;
// the GST in a price (GST 18% → 0.18); the store's usual 18% where it gives none
const gstRate = (g?: string | null) => { const m = /(\d+(?:\.\d+)?)\s*%/.exec(g ?? ''); return m ? Number(m[1]) / 100 : 0.18; };

export interface Sku { code: string; store_sku: string; name: string; family: string; group: string; category: string; brand: string | null; options: Record<string, string>;
  price: number | null; mrp: number | null; stock: string; size: { w: number; d: number; h: number } | null; size_quote: string | null; unit: string; unit_per: string | null; gst: string | null; cost: number | null; cost_line: string | null;
  image: string | null; url: string | null; attrs: Record<string, string> }
export interface Family { code: string; name: string; kind: 'configurable' | 'single'; group: string; group_name: string; category: string; brand: string | null; options: { code: string; label: string; values: string[] }[];
  skus: string[]; price_min: number | null; price_max: number | null; images: string[]; about: string | null }
export interface Case { rule: string; code: string; detail: string }

export function build(products: Prod[], known: Map<string, string>, units: Units = {}) {
  const skus = new Map<string, Sku>(), families: Family[] = [], cases: Case[] = [];
  const variantSkus = new Set(products.flatMap((p) => (p.variants ?? []).map((v) => v.product.sku)));
  const attrsOf = (p: Prod) => Object.fromEntries((p.custom_attributesV2?.items ?? []).map((a) => [a.code, (a.value ?? a.selected_options?.map((o) => o.label).join(' / ') ?? '').trim()]).filter(([, v]) => v));
  const skuOf = (p: Prod, fam: Family, g: ReturnType<typeof groupOf>, options: Record<string, string>, parent?: Prod): Sku => {
    if (!p.name?.trim()) p = { ...p, name: parent?.name ?? p.sku };
    const code = norm(p.sku), dims = dimsOf(p) ?? (parent ? dimsOf(parent) : null), size = readSize(dims);
    if ('why' in size) cases.push({ rule: 'hl.size.read', code, detail: `no size: ${size.why}${size.quote ? ` ("${size.quote.slice(0, 60)}")` : ''}` });
    const said = units[p.sku] ?? (parent ? units[parent.sku] : undefined), sold = said?.sell ? SELL[said.sell.toLowerCase()] : undefined;
    const u0 = unitOf(p.custom_attributesV2?.items.length ? p : parent ?? p), u = sold ? { unit: sold, per: sold === 'roll' ? u0.per : sold === 'box' ? attr(p, 'panels_per_box') ?? (parent ? attr(parent, 'panels_per_box') : null) ?? undefined : undefined, why: `the store sells it by the ${sold}` } : u0;
    const sell = p.price_range.minimum_price.final_price.value, mrp = p.price_range.minimum_price.regular_price.value;
    if (!(sell > 0)) cases.push({ rule: 'hl.price.bangalore', code, detail: 'the store lists it at no price in Bangalore' });
    return { code, store_sku: p.sku, name: p.name, family: fam.code, group: g.group, category: g.category, brand: attr(p, 'brand') ?? attr(parent ?? p, 'brand'), options,
      price: sell > 0 ? sell : null, mrp: mrp > 0 ? mrp : null, stock: p.stock_status, gst: said?.gst ?? null,
      // the margin on order value is on the price without GST (as V2 shows margins): the cost is that, less the margin
      cost: sell > 0 && hdsLine(g.category) ? Math.round((sell / (1 + gstRate(said?.gst))) * (1 - hdsLine(g.category)![2]) * 100) / 100 : null, cost_line: hdsLine(g.category) ? `${hdsLine(g.category)![1]} ${Math.round(hdsLine(g.category)![2] * 100)}%` : null, size: 'why' in size ? null : { w: size.w, d: size.d, h: size.h }, size_quote: size.quote,
      unit: u.unit, unit_per: u.per ?? null, image: img(p.small_image?.url) ?? img(parent?.small_image?.url) ?? fam.images[0] ?? null, url: (parent ?? p).url_key ? `https://www.homelanestore.com/${(parent ?? p).url_key}.html` : null,
      attrs: { ...(parent ? attrsOf(parent) : {}), ...attrsOf(p) } };
  };
  for (const p of products) {
    // a product the store lists with no name is no SKU (100 blank switch-plate rows, 7 Nov 2026)
    if (!p.name?.trim()) { cases.push({ rule: 'hl.sku.one', code: norm(p.sku), detail: 'listed with no name: not a SKU' }); continue; }
    if (p.__typename !== 'ConfigurableProduct' && variantSkus.has(p.sku)) { cases.push({ rule: 'hl.sku.one', code: norm(p.sku), detail: 'listed on its own and as a variant: kept in its family' }); continue; }
    const g = groupOf(p, known);
    if (/^uncategorised/.test(g.category)) cases.push({ rule: 'hl.group.tree', code: norm(p.sku), detail: 'in no category of the store' });
    const fam: Family = { code: norm(p.sku), name: p.name, kind: p.variants ? 'configurable' : 'single', group: g.group, group_name: g.group_name, category: g.category, brand: attr(p, 'brand'),
      options: (p.configurable_options ?? []).map((o) => ({ code: o.attribute_code, label: o.label, values: o.values.map((v) => v.label) })), skus: [], price_min: null, price_max: null,
      images: (p.media_gallery ?? []).map((m) => img(m.url)).filter((x): x is string => !!x), about: text(p.short_description?.html) || text(p.description?.html).slice(0, 600) || null };
    const members = p.variants?.length ? p.variants.map((v) => skuOf(v.product, fam, g, Object.fromEntries(v.attributes.map((a) => [a.code, a.label])), p)) : [skuOf(p, fam, g, {})];
    if (p.variants && !p.variants.length) cases.push({ rule: 'hl.family.store', code: fam.code, detail: 'a configurable product with no variant the store sells: kept as one SKU' });
    for (const s of members) { if (skus.has(s.code)) { cases.push({ rule: 'hl.sku.one', code: s.code, detail: `in two families: kept in ${skus.get(s.code)!.family}` }); continue; } skus.set(s.code, s); fam.skus.push(s.code); }
    const ps = members.map((s) => s.price).filter((x): x is number => x != null);
    fam.price_min = ps.length ? Math.min(...ps) : null; fam.price_max = ps.length ? Math.max(...ps) : null;
    if (fam.skus.length) families.push(fam);
  }
  return { skus: [...skus.values()], families, cases };
}

// ---------------------------------------------------------------------------------------------------------------- run --
if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) {
  const all = new Map<string, Prod>();
  for (const f of fs.readdirSync(IN).sort()) for (const it of JSON.parse(fs.readFileSync(path.join(IN, f), 'utf8')).items as Prod[]) all.set(it.sku, it);
  // the categories V2 already gives the store's items, by the store's branch they sit in (most of them)
  const known = new Map<string, string>();
  if (V2_ITEMS && fs.existsSync(V2_ITEMS)) {
    const v2 = new Map((JSON.parse(fs.readFileSync(V2_ITEMS, 'utf8')).rows as { code: string; category: string }[]).filter((r) => /^HLS-/.test(r.code)).map((r) => [r.code, r.category]));
    const votes = new Map<string, Map<string, number>>();
    for (const p of all.values()) for (const s of [p, ...(p.variants ?? []).map((v) => v.product)]) {
      const c = v2.get(norm(s.sku)); if (!c) continue;
      const sc = (p.categories ?? []).filter((x) => x.url_path.startsWith('spacecraft/')).sort((a, b) => b.level - a.level)[0]; if (!sc) continue;
      const m = votes.get(sc.url_path) ?? new Map<string, number>(); m.set(c, (m.get(c) ?? 0) + 1); votes.set(sc.url_path, m);
    }
    for (const [b, m] of votes) if (m.size === 1) known.set(b, [...m.keys()][0]);
  }
  const UNITS = path.join(ROOT, '.data/hlstore/catalogue/units.json');
  // units.json, and any units-<part>.json read on its own (a category wanted first)
  const units: Units = {};
  for (const f of fs.readdirSync(path.dirname(UNITS)).filter((x) => /^units(-[a-z0-9-]+)?\.json$/.test(x))) Object.assign(units, JSON.parse(fs.readFileSync(path.join(path.dirname(UNITS), f), 'utf8')));
  const { skus, families, cases } = build([...all.values()], known, units);
  fs.mkdirSync(OUT, { recursive: true });
  fs.writeFileSync(path.join(OUT, 'skus.json'), JSON.stringify(skus));
  fs.writeFileSync(path.join(OUT, 'families.json'), JSON.stringify(families));
  const groups = new Map<string, { group: string; name: string; category: string; families: number; skus: number; priced: number; sized: number }>();
  for (const f of families) { const g = groups.get(f.group) ?? { group: f.group, name: f.group_name, category: f.category, families: 0, skus: 0, priced: 0, sized: 0 }; g.families++; groups.set(f.group, g); }
  for (const s of skus) { const g = groups.get(s.group)!; g.skus++; if (s.price != null) g.priced++; if (s.size) g.sized++; }
  fs.writeFileSync(path.join(OUT, 'groups.json'), JSON.stringify([...groups.values()].sort((a, b) => a.group.localeCompare(b.group)), null, 1));
  const q = (s: unknown) => `"${String(s ?? '').replace(/"/g, '""')}"`;
  fs.writeFileSync(path.join(OUT, 'cases.csv'), ['rule,code,detail', ...cases.map((c) => [c.rule, c.code, c.detail].map(q).join(','))].join('\n') + '\n');
  const cats = new Map<string, { families: number; skus: number; priced: number; sized: number; groups: number }>();
  for (const g of groups.values()) { const c = cats.get(g.category) ?? { families: 0, skus: 0, priced: 0, sized: 0, groups: 0 }; c.families += g.families; c.skus += g.skus; c.priced += g.priced; c.sized += g.sized; c.groups++; cats.set(g.category, c); }
  const byTop = new Map<string, { families: number; skus: number; priced: number; sized: number; cats: number }>();
  for (const [k, c] of cats) { const t = byTop.get(k.split('.')[0]) ?? { families: 0, skus: 0, priced: 0, sized: 0, cats: 0 }; t.families += c.families; t.skus += c.skus; t.priced += c.priced; t.sized += c.sized; t.cats++; byTop.set(k.split('.')[0], t); }
  const soldBy = skus.reduce((m, s) => m.set(s.unit, (m.get(s.unit) ?? 0) + 1), new Map<string, number>());
  const ruleN = cases.reduce((m, c) => m.set(c.rule, (m.get(c.rule) ?? 0) + 1), new Map<string, number>());
  const lines = [
    `# The HomeLane Store's catalogue, built for V2 (Bangalore)`, '',
    `**${skus.length} SKUs in ${families.length} families** (${families.filter((f) => f.kind === 'configurable').length} with variants), in ${groups.size} groups of the store's tree and ${cats.size} V2 categories, from ${all.size} products read. Priced: ${skus.filter((s) => s.price != null).length}; with a size read: ${skus.filter((s) => s.size).length}; with a picture: ${skus.filter((s) => s.image).length}. Sold by: ${[...soldBy].sort((a, b) => b[1] - a[1]).map(([u, n]) => `${u} ${n}`).join(', ')}.`, '',
    '| Room and kind | Categories | Families | SKUs | Priced | Sized |', '|---|---:|---:|---:|---:|---:|',
    ...[...byTop].sort((a, b) => b[1].skus - a[1].skus).map(([k, t]) => `| ${k} | ${t.cats} | ${t.families} | ${t.skus} | ${t.priced} | ${t.sized} |`), '',
    '## V2 categories', '', '| Category | Groups | Families | SKUs | Priced | Sized |', '|---|---:|---:|---:|---:|---:|',
    ...[...cats].sort((a, b) => a[0].localeCompare(b[0])).map(([k, c]) => `| ${k} | ${c.groups} | ${c.families} | ${c.skus} | ${c.priced} | ${c.sized} |`), '',
    '## Rules', '', ...RULES.map((r) => `- \`${r.code}\` ${r.title}: ${r.decides}.${ruleN.get(r.code) ? ` (${ruleN.get(r.code)} cases)` : ''}`), '',
    `Categories taken from the ones V2 already gives store items: ${known.size} branches (${[...known].map(([b, c]) => `${b} as ${c}`).join(', ') || 'none: say V2_ITEMS'}).`,
  ];
  fs.writeFileSync(path.join(OUT, 'report.md'), lines.join('\n') + '\n');
  console.log(lines.slice(0, 13).join('\n'));
}
