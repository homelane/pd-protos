// The catalogue (PD, 8 Nov 2026: "an e-commerce-like web interface that can be accessed by people in the organisation to
// see and track what modules are available in the catalogue ... Think more like how Amazon catalogues"; "If I want to
// see something by families, by groups, it should also be easy"). Every live item open to new designs, in four levels:
//   - Department: data, not code (data/catalogue/departments.json): the category codes or prefixes each takes (the
//     longest wins), its order and its groups' names. A category no department takes lands in the fallback, Other. The
//     file is read again when it changes.
//   - Group: an item's category code, named by the file, else from the code's words.
//   - Family: the Items list's own ids (api.ts familyOf): a Nucleus or V2 module is a family of its own (m:<sku>), its
//     sizes its variants; a HomeLane Store item is in the store's family (s:<store family>), its variants the store's;
//     anything else is its own (i:<sku>).
//   - Item: each live SKU.
// Read from the listing the Module Platform reads (platformOf), kept until it changes. What anyone at HomeLane may see,
// as on the Module Platform: list prices with GST at each item's own setting (Nucleus's or the store's), never a cost, a
// margin or a rate, and nothing closed to new designs.
import fs from 'node:fs';
import path from 'node:path';
import { configure, listsFor, stackFactor } from '@v2/engine';
import { BED_FINISHES, getGenerator, NEW_RANGE_FABRICS, PHOTO_COLOURS, SOFA_FABRICS, OLD_RANGE_FABRICS, type Parameter, type VersionFull } from '@v2/geometry';
import { catalogue as liveCatalogue, type Store, type StoredItem } from '@v2/store';
import { copyPhoto, type Listing, type platformOf } from './platform.ts';

export type PlatformBody = Awaited<ReturnType<typeof platformOf>>;
type PRow = PlatformBody['rows'][number];
type Range = [number, number] | null;
type Source = 'nucleus' | 'store' | 'v2';
type Kind = 'module' | 'store' | 'item';

const ROOT = path.resolve(import.meta.dirname, '../../..');
/** the departments file; a test may point at another */
export const DEPARTMENTS_FILE = process.env.V2_DEPARTMENTS ?? path.join(ROOT, 'data/catalogue/departments.json');
const INR = new Intl.NumberFormat('en-IN', { maximumFractionDigits: 0 });
const inr = (n: number) => `₹${INR.format(n)}`;
const SOURCE_LABEL: Record<Source, string> = { nucleus: 'Nucleus module', store: 'HomeLane Store', v2: "V2's own" };
/** a store item matches a width asked within this much (a size read from inches is not to the millimetre) */
export const WIDTH_NEAR = 25;
/** price bands for the filter rail: from inclusive, to exclusive */
const BANDS: [number, number | null][] = [[0, 5000], [5000, 20000], [20000, 50000], [50000, 100000], [100000, 250000], [250000, null]];
// a store photo is served only from the store's own /media/ path (as platform.ts copies them)
const PHOTO_HOST = /^https:\/\/www\.homelanestore\.com\/media\/[\w./%-]+\.(jpe?g|png|webp)(\?[\w=&.%-]*)?$/i;
const STORE_PAGE = /^https:\/\/www\.homelanestore\.com\/[\w./%-]+$/i;
// what a store item's details never show: anything about a vendor, a cost or a price, internal checklists and links
const ATTR_SKIP = /vendor|cost|price|margin|buy|transfer|checklist|sketchup|catalogue|wishlist|iqc|how_to_quote|input_quantity|^brand$|^color_options$/i;

// ----------------------------------------------------------------------------------------------- the departments --

export interface DeptDef { key: string; name: string; order: number; takes: string[]; groups: Record<string, string>; fallback: boolean; about: string | null }
interface Depts { mtime: number; depts: DeptDef[]; other: DeptDef; names: Map<string, string> }
let deptsHeld: Depts | null = null;

/** The departments as the file says now (read again when it changes); the fallback made if the file names none. */
export function departments(file = DEPARTMENTS_FILE): Depts {
  const st = fs.statSync(file, { throwIfNoEntry: false });
  const mtime = st?.mtimeMs ?? 0;
  if (deptsHeld && deptsHeld.mtime === mtime && file === DEPARTMENTS_FILE) return deptsHeld;
  let raw: { departments?: Partial<DeptDef>[] } = { departments: [] };
  if (st) {
    try { raw = JSON.parse(fs.readFileSync(file, 'utf8')); } catch (e) { throw new Error(`${path.relative(ROOT, file)} is not JSON: ${(e as Error).message}`); }
  }
  const depts: DeptDef[] = (raw.departments ?? []).filter((d) => d && typeof d.key === 'string' && d.key.trim()).map((d, i) => ({
    key: String(d.key).trim(), name: String(d.name ?? d.key), order: Number.isFinite(Number(d.order)) ? Number(d.order) : i + 1,
    takes: (d.takes ?? []).map((t) => String(t).trim()).filter(Boolean), groups: { ...(d.groups ?? {}) }, fallback: !!d.fallback, about: d.about ? String(d.about) : null,
  }));
  let other = depts.find((d) => d.fallback) ?? depts.find((d) => d.key === 'other');
  if (!other) { other = { key: 'other', name: 'Other', order: 1e6, takes: [], groups: {}, fallback: true, about: null }; depts.push(other); }
  depts.sort((a, b) => a.order - b.order || a.name.localeCompare(b.name));
  const out = { mtime, depts, other, names: new Map(depts.flatMap((d) => Object.entries(d.groups).map(([k, v]) => [k, String(v)] as [string, string]))) };
  if (file === DEPARTMENTS_FILE) deptsHeld = out;
  return out;
}
/** The department a category goes to: the one taking the longest code it starts with, else the fallback. */
export function deptOf(category: string, d: Depts = departments()): DeptDef {
  let best: DeptDef | null = null, len = -1;
  for (const x of d.depts) for (const t of x.takes) if ((category === t || category.startsWith(`${t}.`)) && t.length > len) { best = x; len = t.length; }
  return best ?? d.other;
}
/** A code said in words: its last part, dashes as spaces, an acronym (a digit, or two or three consonants) in capitals. */
export function wordsOf(code: string): string {
  const last = code.includes('.') ? code.slice(code.lastIndexOf('.') + 1) : code;
  const s = last.split(/[-_\s]+/).filter(Boolean).map((w) => (/\d/.test(w) || /^[b-df-hj-np-tv-xz]{2,3}$/i.test(w) ? w.toUpperCase() : w.toLowerCase())).join(' ');
  return s ? s[0].toUpperCase() + s.slice(1) : code;
}
export const groupName = (code: string, d: Depts = departments()) => d.names.get(code) ?? wordsOf(code);

// -------------------------------------------------------------------------------------------------- the families --

interface Member {
  sku_id: string; code: string; name: string; category: string; price: number | null; unit: string | null; options: Record<string, string>;
  w: number | null; d: number | null; h: number | null; pic: string | null; photos: string[]; brand: string | null; checked_in: { at: string; by: string } | null; three: boolean;
}
interface Fam {
  id: string; kind: Kind; name: string; code: string; dept: string; group: string; source: Source; brand: string | null; product: string | null; fronts: string | null;
  pic: string | null; lead: PRow; members: Member[]; prices: number[]; lo: number | null; hi: number | null; unit: string | null;
  w: Range; d: Range; h: Range; wRange: Range; wOwn: number | null; widths: number[]; step: number | null; sizes_n: number | null;
  finishes: string[]; checked_in: { at: string; by: string } | null; nameL: string; codes: Set<string>; hay: string; rank: number;
  /** how many of its variants have a real model (PD, 9 Nov 2026: those "show up first in the list") */
  three: number;
}
interface Built {
  version: string; at: string; fams: Fam[]; byId: Map<string, Fam>; depts: Depts; finishName: Map<string, string>;
  /** a module's widths priced, worked out when its page is first opened */
  widths: Map<string, Promise<{ width: number; price: number | null }[]>>;
  /** whose prices these are */
  pricesAt: PricesAt;
  items: Map<string, StoredItem>;
}

const storeOf = (v: VersionFull) => (v.geometry as { store?: { family?: string | number; family_name?: string; options?: Record<string, string>; unit?: string; brand?: string | null; url?: string | null; images?: string[]; attrs?: Record<string, string> } } | null)?.store ?? null;
const familyIdOf = (it: StoredItem) => {
  const st = storeOf(it.version as VersionFull);
  if (/^HLS-/.test(it.code) && st?.family != null) return `s:${st.family}`;
  return `${it.version.generator_key ? 'm' : 'i'}:${it.sku_id}`;
};
const picOf = (sku: string, pic: PRow['pic']) => (pic === 'photo' ? `/api/platform/${encodeURIComponent(sku)}.jpg` : pic === 'drawn' ? `/api/platform/${encodeURIComponent(sku)}.svg` : null);
const most = <T,>(xs: T[]): T | null => { const m = new Map<T, number>(); for (const x of xs) m.set(x, (m.get(x) ?? 0) + 1); let best: T | null = null, n = 0; for (const [k, c] of m) if (c > n) { best = k; n = c; } return best; };
const spanOf = (xs: (number | null)[]): Range => { const ys = xs.filter((x): x is number => x != null && Number.isFinite(x) && x > 0); return ys.length ? [Math.min(...ys), Math.max(...ys)] : null; };
const sizeParams = (v: VersionFull): Parameter[] => (v.parameters?.length ? v.parameters : getGenerator(v.generator_key ?? '')?.params ?? []).filter((p) => p.type === 'number');
const SIZE_AXES = [['width_mm', 'Width'], ['depth_mm', 'Depth'], ['height_mm', 'Height']] as const;

/** Each size an item is made at: a range with its step where it is made to measure, else its one size. */
function axesOf(v: VersionFull) {
  const ps = sizeParams(v);
  return SIZE_AXES.map(([key, label]) => {
    const p = ps.find((x) => x.key === key);
    if (p?.min_value != null && p.max_value != null && p.min_value < p.max_value) return { key, label, min: p.min_value, max: p.max_value, step: p.step ?? null, default: Number(p.default_value) || p.min_value };
    const x = Number(p?.default_value ?? v[key]);
    return Number.isFinite(x) && x > 0 ? { key, label, min: x, max: x, step: null, default: x } : null;
  }).filter((x): x is NonNullable<typeof x> => !!x);
}

/** Whose prices, where (PD, 9 Nov 2026: "if I select DesignCafe from my dropdown somewhere, it should show me the price
 *  version for DesignCafe"): a brand and a city; none is the base, HomeLane's in Bengaluru. */
export interface PricesAt { brand?: string; city?: string }
/** An item's price for a brand in a city: its listed price (the standard with every brand's lists everywhere) times the
 *  brand's layer and the lists at its other levels, to the paisa (the engine multiplies each line's rate: the same to
 *  within a rupee). Bengaluru is the standard city: no city list. */
export function priceAtOf(l: Listing, at: PricesAt | undefined): (price: number | null, item: { code: string; category_code?: string | null }) => number | null {
  if (!at || (!at.brand && !at.city)) return (x) => x;
  const city = at.city && at.city !== 'Bengaluru' ? at.city : undefined;
  const pol = l.policy, stack = listsFor(pol.lists, { city, brand: at.brand }).filter((x) => x.level !== 'everywhere');
  const b = at.brand ? pol.brands?.[at.brand] ?? 1 : 1;
  return (x, item) => (x == null ? null : Math.round(x * b * stackFactor(stack, item) * 100) / 100);
}

async function build(store: Store, l: Listing, plat: PlatformBody, depts: Depts, at?: PricesAt): Promise<Built> {
  const priceAt = priceAtOf(l, at);
  const items = new Map(l.items.map((i) => [i.sku_id, i]));
  const listed = new Map(l.rows.map((r) => [r.sku_id, r]));
  const vocab = await store.vocab();
  const finishName = new Map(vocab.finishes.map((f) => [f.code, f.name]));
  const byId = new Map<string, Fam>();
  for (const r of plat.rows) {
    const it = items.get(r.sku_id);
    if (!it) continue;
    const v = it.version as VersionFull, st = storeOf(v), lr = listed.get(r.sku_id);
    const id = lr?.family ?? familyIdOf(it);
    const m: Member = {
      sku_id: r.sku_id, code: r.code, name: r.name, category: r.category, price: priceAt(r.price, { code: r.code, category_code: r.category }), unit: st?.unit && st.unit !== 'piece' ? st.unit : null,
      options: Object.fromEntries(Object.entries(st?.options ?? {}).filter(([, x]) => x != null && String(x).trim()).map(([k, x]) => [k, String(x).trim()])),
      w: v.width_mm ?? null, d: v.depth_mm ?? null, h: v.height_mm ?? null, pic: picOf(r.sku_id, r.pic), brand: st?.brand?.trim() || null, checked_in: r.checked_in,
      photos: (st?.images ?? []).filter((u) => PHOTO_HOST.test(u)), three: !!(r as { three?: boolean }).three,
    };
    let f: Fam | undefined = byId.get(id);
    if (!f) {
      const kind: Kind = id.startsWith('s:') ? 'store' : id.startsWith('m:') ? 'module' : 'item';
      f = { id, kind, name: '', code: '', dept: '', group: '', source: r.source as Source, brand: null, product: r.product, fronts: r.fronts, pic: null, lead: r, members: [], prices: [], lo: null, hi: null, unit: null,
        w: null, d: null, h: null, wRange: null, wOwn: null, widths: [], step: null, sizes_n: null, finishes: [], checked_in: null, nameL: '', codes: new Set(), hay: '', rank: 0, three: 0 };
      byId.set(id, f);
    }
    f.members.push(m);
    if (lr) for (const s of lr.slots) for (const x of s.finishes) if (!f.finishes.includes(x)) f.finishes.push(x);
  }
  for (const f of byId.values()) {
    const lead = f.lead, ms = f.members.sort((a, b) => a.code.localeCompare(b.code, 'en', { numeric: true }));
    const st = storeOf(items.get(ms[0].sku_id)!.version as VersionFull);
    f.name = (f.kind === 'store' ? st?.family_name?.trim() : null) || lead.name;
    f.code = f.kind === 'store' ? f.id.slice(2) : lead.code;
    f.group = most(ms.map((x) => x.category)) ?? lead.category;
    f.dept = deptOf(f.group, depts).key;
    f.source = f.kind === 'store' ? 'store' : lead.source as Source;
    f.brand = most(ms.map((x) => x.brand).filter((x): x is string => !!x));
    f.pic = ms.find((x) => x.pic?.endsWith('.jpg'))?.pic ?? ms.find((x) => x.pic)?.pic ?? null;
    f.prices = ms.map((x) => x.price).filter((x): x is number => x != null);
    f.lo = f.prices.length ? Math.min(...f.prices) : null;
    f.hi = f.prices.length ? Math.max(...f.prices) : null;
    f.unit = most(ms.map((x) => x.unit ?? 'piece')) === 'piece' ? null : most(ms.map((x) => x.unit).filter((x): x is string => !!x));
    f.checked_in = ms.map((x) => x.checked_in).filter((x): x is NonNullable<typeof x> => !!x).sort((a, b) => b.at.localeCompare(a.at))[0] ?? null;
    if (f.kind === 'store') {
      f.w = spanOf(ms.map((x) => x.w)); f.d = spanOf(ms.map((x) => x.d)); f.h = spanOf(ms.map((x) => x.h));
      f.widths = [...new Set(ms.map((x) => x.w).filter((x): x is number => x != null && x > 0))];
      f.sizes_n = ms.length;
    } else {
      // a module's sizes are its range: the platform's, with the step its width is made on
      f.w = lead.w; f.d = lead.d; f.h = lead.h;
      const wa = axesOf(items.get(lead.sku_id)!.version as VersionFull).find((a) => a.key === 'width_mm');
      if (lead.w && lead.w[0] < lead.w[1]) {
        f.wRange = lead.w;
        f.wOwn = wa?.default ?? null;
        f.step = wa?.step && wa.step > 0 ? wa.step : null;
        f.sizes_n = f.step ? Math.floor((lead.w[1] - lead.w[0]) / f.step) + 1 : null;
      } else {
        if (lead.w) f.widths = [lead.w[0]];
        f.sizes_n = 1;
      }
    }
    f.three = ms.filter((x) => x.three).length;
    f.nameL = f.name.toLowerCase();
    f.codes = new Set([f.code, ...ms.map((x) => x.code)].map((c) => c.toLowerCase()));
    const gname = groupName(f.group, depts), dname = depts.depts.find((d) => d.key === f.dept)?.name ?? '';
    f.hay = [f.name, f.code, f.group, gname, dname, f.brand ?? '', f.product ?? '', ...ms.map((x) => x.code)].join(' ').toLowerCase();
  }
  // the order with no words asked: by department, then what the core design team checked in lately, then what can be
  // seen in 3D (PD, 9 Nov 2026: "make sure that those show up first in the list"), then what has a picture, then by name
  const order = new Map(depts.depts.map((d, i) => [d.key, i]));
  const fams = [...byId.values()].sort((a, b) => (order.get(a.dept)! - order.get(b.dept)!) || Number(!a.checked_in) - Number(!b.checked_in) || Number(!a.three) - Number(!b.three) || Number(!a.pic) - Number(!b.pic) || a.name.localeCompare(b.name));
  fams.forEach((f, i) => { f.rank = i; });
  return { version: l.version, at: l.at, fams, byId, depts, finishName, widths: new Map(), items, pricesAt: at ?? {} };
}

const heldAt = new Map<string, { l: Listing; plat: PlatformBody; mtime: number; b: Promise<Built> }>();
/** The families, for a brand in a city, kept while the listing, the platform's rows and the departments file are the
 *  same (one for each brand and city asked for, about 150 ms each to make). */
function built(store: Store, l: Listing, plat: PlatformBody, at?: PricesAt): Promise<Built> {
  const d = departments(), key = `${at?.brand ?? ''}|${at?.city ?? ''}`, held = heldAt.get(key);
  if (held && held.l === l && held.plat === plat && held.mtime === d.mtime) return held.b;
  if (held && held.l !== l) heldAt.clear();
  const b = build(store, l, plat, d, at);
  heldAt.set(key, { l, plat, mtime: d.mtime, b });
  b.catch(() => { if (heldAt.get(key)?.b === b) heldAt.delete(key); });
  return b;
}

// ------------------------------------------------------------------------------------------------------- answers --

const deptName = (b: Built, key: string) => b.depts.depts.find((d) => d.key === key)?.name ?? key;
// a sofa fabric's swatch is its colour as its sofas photograph where that was read (PHOTO_COLOURS), as the 3D draws it;
// the store's other makers' sofas in the fabrics read off their photos (SOFA_FABRICS)
const FABRIC_HEX = new Map([...[...NEW_RANGE_FABRICS, ...OLD_RANGE_FABRICS, ...BED_FINISHES].map((x) => [x.id, PHOTO_COLOURS[x.id]?.hex ?? x.hex] as const),
  ...Object.values(SOFA_FABRICS).flat().map((f) => [f.id, f.hex] as const)]);
/** a fixed item's fabric or colour as a hex, from its design's values: a HomeLane fabric by its id (V1's sofa and bed
 *  ranges), else a colour it is drawn in */
function swatchOf(v: VersionFull | undefined): string | null {
  if (!v?.generator_key || /^proxy\./.test(v.generator_key)) return null;
  const val = (k: string) => v.parameters.find((p) => p.key === k)?.default_value;
  for (const k of ['fabric', 'finish']) { const x = val(k); if (typeof x === 'string' && FABRIC_HEX.has(x)) return FABRIC_HEX.get(x)!; }
  for (const k of ['fabric', 'body', 'top', 'upholstery']) { const x = val(k); if (typeof x === 'string' && /^#[0-9a-f]{6}$/i.test(x)) return x; }
  return null;
}
/** A family as a card shows it. */
function card(b: Built, f: Fam) {
  return {
    id: f.id, kind: f.kind, name: f.name, code: f.code, dept: f.dept, dept_name: deptName(b, f.dept), group: f.group, group_name: groupName(f.group, b.depts),
    source: f.source, source_name: SOURCE_LABEL[f.source], brand: f.brand, product: f.product, fronts: f.fronts, pic: f.pic,
    price_from: f.lo, price_to: f.hi, unit: f.unit, items: f.members.length, sizes_n: f.sizes_n, step: f.step,
    w: f.w, d: f.d, h: f.h, finishes: f.finishes.length, checked_in: f.checked_in, three: f.three,
  };
}
export type FamilyCard = ReturnType<typeof card>;

/** The catalogue's front page: every department with its groups, counts and a picture each; what was checked in lately. */
export async function catalogueHome(store: Store, l: Listing, plat: PlatformBody, at?: PricesAt) {
  const b = await built(store, l, plat, at);
  const byGroup = new Map<string, Fam[]>();
  for (const f of b.fams) byGroup.set(f.group, [...(byGroup.get(f.group) ?? []), f]);
  // a picture for a group: a photo where one of its families has one, else a drawn model
  const pictureOf = (fs: Fam[]) => fs.find((f) => f.pic?.endsWith('.jpg'))?.pic ?? fs.find((f) => f.pic)?.pic ?? null;
  const depts = b.depts.depts.map((d) => {
    const groups = [...byGroup].filter(([, fs]) => fs[0].dept === d.key).map(([code, fs]) => {
      const ps = fs.map((f) => f.lo).filter((x): x is number => x != null);
      return { code, name: groupName(code, b.depts), families: fs.length, items: fs.reduce((n, f) => n + f.members.length, 0), pic: pictureOf(fs), price_from: ps.length ? Math.min(...ps) : null };
    }).sort((x, y) => y.items - x.items || x.name.localeCompare(y.name));
    return { key: d.key, name: d.name, order: d.order, about: d.about, families: groups.reduce((n, g) => n + g.families, 0), items: groups.reduce((n, g) => n + g.items, 0), groups, pic: groups.find((g) => g.pic?.endsWith('.jpg'))?.pic ?? groups.find((g) => g.pic)?.pic ?? null };
  }).filter((d) => d.families > 0);
  const lately = b.fams.filter((f) => f.checked_in).sort((x, y) => y.checked_in!.at.localeCompare(x.checked_in!.at)).slice(0, 12);
  return {
    version: b.version, at: b.at,
    totals: { departments: depts.length, groups: depts.reduce((n, d) => n + d.groups.length, 0), families: b.fams.length, items: b.fams.reduce((n, f) => n + f.members.length, 0) },
    departments: depts, checked_in: lately.map((f) => card(b, f)), closed: plat.closed,
  };
}

export type Sort = 'relevance' | 'price_up' | 'price_down' | 'name' | 'newest';
export interface CatalogueQuery {
  dept?: string; group?: string; q?: string; source?: string; brand?: string; price_min?: number; price_max?: number; width?: number; finish?: string; product?: string;
  sort?: Sort; offset?: number; limit?: number;
}
const SORTS: Sort[] = ['relevance', 'price_up', 'price_down', 'name', 'newest'];
export function queryOf(q: URLSearchParams): CatalogueQuery {
  const s = (k: string) => q.get(k)?.trim() || undefined;
  const n = (k: string) => { const x = q.get(k); return x != null && x.trim() !== '' && Number.isFinite(Number(x)) ? Number(x) : undefined; };
  const sort = s('sort') as Sort | undefined;
  return { dept: s('dept'), group: s('group'), q: s('q'), source: s('source'), brand: s('brand'), price_min: n('price_min'), price_max: n('price_max'), width: n('width'), finish: s('finish'), product: s('product'),
    sort: sort && SORTS.includes(sort) ? sort : undefined, offset: n('offset'), limit: n('limit') };
}
const wordsIn = (q?: string) => (q ?? '').toLowerCase().split(/[\s,;/]+/).map((w) => w.trim()).filter(Boolean);
const fitsWidth = (f: Fam, w: number) => (f.wRange ? w >= f.wRange[0] && w <= f.wRange[1] : f.widths.some((x) => Math.abs(x - w) <= WIDTH_NEAR));
const inPrice = (f: Fam, lo?: number, hi?: number) => f.prices.some((p) => (lo == null || p >= lo) && (hi == null || p < hi));
const DIMS = ['dept', 'group', 'q', 'source', 'brand', 'price', 'width', 'finish', 'product'] as const;
type Dim = (typeof DIMS)[number];
const BIT = Object.fromEntries(DIMS.map((d, i) => [d, 1 << i])) as Record<Dim, number>;
type Facet = { key: string; label: string; n: number; min?: number; max?: number | null };

/** Families matching the filters, sorted and paged, with each filter's counts over the result without that filter. */
export async function catalogueFamilies(store: Store, l: Listing, plat: PlatformBody, o: CatalogueQuery, at?: PricesAt) {
  const b = await built(store, l, plat, at);
  const words = wordsIn(o.q), brand = o.brand?.toLowerCase(), product = o.product?.toLowerCase();
  const tests: [number, (f: Fam) => boolean][] = [];
  if (o.dept) tests.push([BIT.dept, (f) => f.dept === o.dept]);
  if (o.group) tests.push([BIT.group, (f) => f.group === o.group]);
  if (words.length) tests.push([BIT.q, (f) => words.every((w) => f.hay.includes(w))]);
  if (o.source) tests.push([BIT.source, (f) => f.source === o.source]);
  if (brand) tests.push([BIT.brand, (f) => f.brand?.toLowerCase() === brand]);
  if (o.price_min != null || o.price_max != null) tests.push([BIT.price, (f) => inPrice(f, o.price_min, o.price_max)]);
  if (o.width != null) tests.push([BIT.width, (f) => fitsWidth(f, o.width!)]);
  if (o.finish) tests.push([BIT.finish, (f) => f.finishes.includes(o.finish!)]);
  if (product) tests.push([BIT.product, (f) => f.product?.toLowerCase() === product]);
  const masks = b.fams.map((f) => { let m = 0; for (const [bit, t] of tests) if (!t(f)) m |= bit; return m; });
  const hits = b.fams.filter((_, i) => masks[i] === 0);
  const without = (d: Dim) => b.fams.filter((_, i) => (masks[i] & ~BIT[d]) === 0);
  const tally = (fs: Fam[], keys: (f: Fam) => (string | null | undefined)[]) => {
    const m = new Map<string, number>();
    for (const f of fs) for (const k of new Set(keys(f))) if (k) m.set(k, (m.get(k) ?? 0) + 1);
    return m;
  };
  const byCount = (m: Map<string, number>, label: (k: string) => string): Facet[] => [...m].map(([key, n]) => ({ key, label: label(key), n })).sort((x, y) => y.n - x.n || x.label.localeCompare(y.label));

  // each filter's counts: only what the families hold, never a value none has
  const facets: Partial<Record<Exclude<Dim, 'q'>, Facet[]>> = {};
  const deptOrder = new Map(b.depts.depts.map((d, i) => [d.key, i]));
  facets.dept = byCount(tally(without('dept'), (f) => [f.dept]), (k) => deptName(b, k)).sort((x, y) => deptOrder.get(x.key)! - deptOrder.get(y.key)!);
  facets.group = byCount(tally(without('group'), (f) => [f.group]), (k) => groupName(k, b.depts));
  facets.source = byCount(tally(without('source'), (f) => [f.source]), (k) => SOURCE_LABEL[k as Source] ?? k);
  facets.brand = byCount(tally(without('brand'), (f) => [f.brand]), (k) => k);
  const forPrice = without('price');
  facets.price = BANDS.map(([lo, hi]) => ({ key: `${lo}-${hi ?? ''}`, label: lo === 0 ? `Under ${inr(hi!)}` : hi == null ? `${inr(lo)} and over` : `${inr(lo)} to ${inr(hi)}`, min: lo, max: hi, n: forPrice.filter((f) => inPrice(f, lo, hi ?? undefined)).length }));
  // widths: the ones the families hold (a store item's own, a module's least, own and most), to the nearest 50 mm, each
  // counted as the filter counts it; the 16 most held, in order
  const forWidth = without('width'), seen = new Set<number>();
  for (const f of forWidth) for (const x of f.wRange ? [f.wRange[0], f.wOwn ?? f.wRange[0], f.wRange[1]] : f.widths) seen.add(Math.round(x / 50) * 50);
  facets.width = [...seen].filter((w) => w > 0).map((w) => ({ key: String(w), label: `${INR.format(w)} mm`, n: forWidth.filter((f) => fitsWidth(f, w)).length }))
    .sort((x, y) => y.n - x.n || Number(x.key) - Number(y.key)).slice(0, 16).sort((x, y) => Number(x.key) - Number(y.key));
  facets.finish = byCount(tally(without('finish'), (f) => f.finishes), (k) => b.finishName.get(k) ?? wordsOf(k));
  facets.product = byCount(tally(without('product'), (f) => [f.product]), (k) => k);
  for (const k of Object.keys(facets) as (keyof typeof facets)[]) { facets[k] = facets[k]!.filter((x) => x.n > 0); if (!facets[k]!.length) delete facets[k]; }

  // sorted: by how well the words match, else as the catalogue orders them; by price; by name; newest checked in first
  const starts = words.map((w) => new RegExp(`(^|[^a-z0-9])${w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`));
  const score = (f: Fam) => words.reduce((s, w, i) => s + (f.codes.has(w) ? 8 : 0) + (f.nameL.includes(w) ? 3 : 0) + (starts[i].test(f.nameL) ? 1 : 0) + (f.brand?.toLowerCase().includes(w) ? 1 : 0), 0);
  const sort = o.sort ?? 'relevance';
  const scored = sort === 'relevance' && words.length ? new Map(hits.map((f) => [f, score(f)])) : null;
  const rows = [...hits].sort((x, y) => {
    switch (sort) {
      case 'price_up': return (x.lo ?? Infinity) - (y.lo ?? Infinity) || x.rank - y.rank;
      case 'price_down': return (y.hi ?? -Infinity) - (x.hi ?? -Infinity) || x.rank - y.rank;
      case 'name': return x.name.localeCompare(y.name) || x.rank - y.rank;
      case 'newest': return (y.checked_in?.at ?? '').localeCompare(x.checked_in?.at ?? '') || x.rank - y.rank;
      default: return scored ? scored.get(y)! - scored.get(x)! || x.rank - y.rank : x.rank - y.rank;
    }
  });
  const offset = Math.max(0, Math.floor(o.offset ?? 0)), limit = Math.min(200, Math.max(1, Math.floor(o.limit ?? 48)));
  return {
    version: b.version, at: b.at, total: hits.length, items: hits.reduce((n, f) => n + f.members.length, 0), offset, limit, sort,
    rows: rows.slice(offset, offset + limit).map((f) => card(b, f)), facets,
    // what each filter asked is called, for the chips over the results
    said: { ...(o.dept ? { dept: deptName(b, o.dept) } : {}), ...(o.group ? { group: groupName(o.group, b.depts) } : {}), ...(o.finish ? { finish: b.finishName.get(o.finish) ?? o.finish } : {}) },
  };
}

/** A module's widths priced at its own height and depth: up to 10 on its own steps, its least, own and most among them. */
function widthsOf(min: number, max: number, step: number | null, own: number): number[] {
  const s = step && step > 0 ? step : 1, n = Math.floor((max - min) / s) + 1;
  const on = (x: number) => Math.min(max, min + Math.round((x - min) / s) * s);
  if (n <= 10) return Array.from({ length: n }, (_, i) => min + i * s);
  for (const g of [50, 100, 150, 300, 600]) {
    if (g % s !== 0 && s % g !== 0) continue;
    const xs = new Set([min, max, on(own)]);
    for (let x = Math.ceil(min / g) * g; x <= max; x += g) xs.add(on(x));
    if (xs.size <= 10) return [...xs].sort((a, b) => a - b);
  }
  return [...new Set([...Array.from({ length: 9 }, (_, i) => on(min + ((max - min) * i) / 8)), on(own)])].sort((a, b) => a - b);
}
async function pricedWidths(store: Store, b: Built, f: Fam, l: Listing) {
  const had = b.widths.get(f.id);
  if (had) return had;
  const run = (async () => {
    const it = b.items.get(f.lead.sku_id)!;
    const wa = axesOf(it.version as VersionFull).find((a) => a.key === 'width_mm');
    if (!wa || wa.min === wa.max) return [];
    const [v, cat] = await Promise.all([store.version(l.version), liveCatalogue(store)]);
    const ctx = cat.ctx(v), out: { width: number; price: number | null }[] = [];
    for (const width of widthsOf(wa.min, wa.max, wa.step, wa.default)) {
      let price: number | null = null;
      // for the brand and city asked for, priced by the engine on its price list
      try { price = (await configure(it, { params: { width_mm: width }, ...(b.pricesAt.city && b.pricesAt.city !== 'Bengaluru' ? { city: b.pricesAt.city } : {}), ...(b.pricesAt.brand ? { brand: b.pricesAt.brand } : {}) }, ctx)).boq.price; } catch { /* no price at this width */ }
      out.push({ width, price });
    }
    return out;
  })();
  b.widths.set(f.id, run);
  run.catch(() => b.widths.delete(f.id));
  return run;
}

const plain = (s: string) => s.replace(/<[^>]*>/g, ' ').replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/\s+/g, ' ').trim();
const mm = (r: Range) => (!r ? null : r[0] === r[1] ? `${r[0]}` : `${r[0]} to ${r[1]}`);
const sizeSaid = (x: { w: number | null; d: number | null; h: number | null }) => [['W', x.w], ['D', x.d], ['H', x.h]].filter(([, n]) => n).map(([k, n]) => `${k} ${INR.format(n as number)}`).join(' · ') || null;

/** One family: its variants (a store family's items with their options, a module's widths), pictures, sizes and
 *  finishes, its group's other families and where to go next. Null when no open item holds it. */
export async function catalogueFamily(store: Store, l: Listing, plat: PlatformBody, id: string, at?: PricesAt) {
  const b = await built(store, l, plat, at);
  const f = b.byId.get(id);
  if (!f) return null;
  const lead = b.items.get(f.lead.sku_id)!, lv = lead.version as VersionFull;
  const listed = l.rows.find((r) => r.sku_id === f.lead.sku_id);
  const slots = (listed?.slots ?? []).filter((s) => s.finishes.length).map((s) => ({ label: s.label, finishes: s.finishes.map((c) => b.finishName.get(c) ?? wordsOf(c)) }));

  // pictures: each variant's own photo once, then the lead's other photos; a module's front drawing
  const pictures: { src: string; caption: string | null }[] = [], shown = new Set<string>();
  for (const m of f.members) {
    const u = m.photos[0];
    if (!u || shown.has(u.replace(/\?.*$/, ''))) continue;
    shown.add(u.replace(/\?.*$/, ''));
    pictures.push({ src: `/api/platform/${encodeURIComponent(m.sku_id)}.jpg`, caption: Object.values(m.options).join(' · ') || null });
    if (pictures.length >= 12) break;
  }
  const first = f.members[0];
  first.photos.forEach((u, n) => { if (n > 0 && pictures.length < 12 && !shown.has(u.replace(/\?.*$/, ''))) { shown.add(u.replace(/\?.*$/, '')); pictures.push({ src: `/api/catalogue/photo/${encodeURIComponent(first.sku_id)}/${n}.jpg`, caption: null }); } });
  if (!pictures.length && f.pic) pictures.push({ src: f.pic, caption: f.pic.endsWith('.svg') ? 'Front, drawn' : null });
  // its model: a module's own, or the first of a store family's variants with a real model (the lead's when it has one)
  const drawnSku = f.kind !== 'store' ? (lv.generator_key ? f.lead.sku_id : null) : (f.members.find((x) => x.sku_id === f.lead.sku_id && x.three) ?? f.members.find((x) => x.three))?.sku_id ?? null;
  const drawn = !!drawnSku, dsku = drawnSku ? encodeURIComponent(drawnSku) : '';

  // the variants: a store family's items by their options; a module's widths priced; anything else, itself
  let variants: { kind: 'options' | 'widths' | 'one'; columns: { key: string; label: string }[]; rows: { sku_id: string; code: string; name: string; cells: Record<string, string>; size: string | null; price: number | null; unit: string | null; pic: string | null; model?: string | null; swatch?: string | null }[]; note: string | null };
  if (f.kind === 'store') {
    const keys = [...new Set(f.members.flatMap((m) => Object.keys(m.options)))];
    variants = { kind: 'options', columns: keys.map((k) => ({ key: k, label: wordsOf(k) })),
      // each variant its own 3D in its own fabric (PD, 9 Nov 2026: "blue is not going to be the sofa for all types ... How
      // do we apply all those colours?"), and a swatch of that fabric for the picker
      rows: f.members.map((m) => ({ sku_id: m.sku_id, code: m.code, name: m.name, cells: m.options, size: sizeSaid(m), price: m.price, unit: m.unit, pic: m.pic,
        model: m.three ? `/api/platform/${encodeURIComponent(m.sku_id)}.glb` : null, swatch: swatchOf(b.items.get(m.sku_id)?.version as VersionFull | undefined) })),
      note: f.members.length > 1 ? 'Each open to new designs, priced as the HomeLane Store sells it in Bangalore, with GST.' : null };
  } else {
    const ws = f.wRange ? await pricedWidths(store, b, f, l) : [];
    const ax = axesOf(lv), wa = ax.find((a) => a.key === 'width_mm'), others = ax.filter((a) => a.key !== 'width_mm').map((a) => `${a.label[0]} ${a.default}`).join(', ');
    variants = ws.length ? {
      kind: 'widths', columns: [{ key: 'width', label: 'Width' }],
      rows: ws.map((x) => ({ sku_id: f.lead.sku_id, code: f.code, name: f.name, cells: { width: `${x.width} mm` }, size: null, price: x.price, unit: null, pic: null })),
      note: `Made at any width from ${wa!.min} to ${wa!.max} mm${wa!.step ? ` on ${wa!.step} mm steps` : ''}; priced here at ${ws.length} of them${others ? `, at its own ${others} mm` : ''}. Configure it for any other.`,
    } : { kind: 'one', columns: [], rows: [{ sku_id: f.lead.sku_id, code: f.code, name: f.name, cells: {}, size: sizeSaid({ w: f.w?.[0] ?? null, d: f.d?.[0] ?? null, h: f.h?.[0] ?? null }), price: f.lead.price, unit: f.unit, pic: f.pic }], note: null };
  }

  // what the store says of it (its own words), never a vendor, a cost or an internal link
  const st = storeOf(lv), optionKeys = new Set(Object.keys(first.options));
  const details = Object.entries(st?.attrs ?? {}).filter(([k, x]) => !ATTR_SKIP.test(k) && !optionKeys.has(k) && x && !/<a\b|https?:\/\//i.test(String(x)))
    .map(([k, x]) => ({ label: wordsOf(k), value: plain(String(x)).slice(0, 300) })).filter((x) => x.value).slice(0, 24);
  const storeUrl = st?.url && STORE_PAGE.test(st.url) ? st.url : null;

  const related = b.fams.filter((x) => x.group === f.group && x.id !== f.id).sort((x, y) => Number(!!y.brand && y.brand === f.brand) - Number(!!x.brand && x.brand === f.brand) || x.rank - y.rank).slice(0, 8);
  const sku = encodeURIComponent(f.lead.sku_id);
  return {
    version: b.version, at: b.at,
    family: { ...card(b, f), sizes: f.kind === 'store' ? [] : axesOf(lv), slots, store_url: storeUrl },
    dept: { key: f.dept, name: deptName(b, f.dept) }, group: { code: f.group, name: groupName(f.group, b.depts) },
    pictures, model: drawn ? `/api/platform/${dsku}.glb` : null, drawing: drawn ? `/api/platform/${dsku}.svg` : null,
    variants, details, related: related.map((x) => card(b, x)),
    links: { configure: `#/configure/${drawn ? dsku : sku}`, drawings: drawn ? `#/drawings/${dsku}` : null, store: storeUrl },
    sizes_said: [mm(f.w) && `W ${mm(f.w)}`, mm(f.d) && `D ${mm(f.d)}`, mm(f.h) && `H ${mm(f.h)}`].filter(Boolean).join(' · ') || null,
  };
}

/** A store item's nth photo (its first is the platform's), copied into V2's media as the platform copies them. */
export async function cataloguePhoto(l: Listing, sku: string, n: number) {
  const it = l.items.find((x) => x.sku_id === sku);
  if (!it || it.version.closed) return null;
  const urls = (storeOf(it.version as VersionFull)?.images ?? []).filter((u) => PHOTO_HOST.test(u));
  return urls[n] ? copyPhoto(urls[n]) : null;
}

/** Every /api/catalogue read: what api.ts hands over, with the listing and the platform's rows it already keeps. */
export async function catalogueRoute(store: Store, l: Listing, plat: PlatformBody, p: string, q: URLSearchParams): Promise<{ status?: number; type?: string; body: unknown }> {
  // whose prices (price_brand, price_city): the catalogue's own brand filter is a product's maker
  const at: PricesAt = { brand: q.get('price_brand') || undefined, city: q.get('price_city') || undefined };
  if (p === '/api/catalogue') return { body: await catalogueHome(store, l, plat, at) };
  if (p === '/api/catalogue/families') return { body: await catalogueFamilies(store, l, plat, queryOf(q), at) };
  const fm = p.match(/^\/api\/catalogue\/family\/([^/]+)$/);
  if (fm) {
    const id = decodeURIComponent(fm[1]), out = await catalogueFamily(store, l, plat, id, at);
    return out ? { body: out } : { status: 404, body: { error: `no family ${id} open to new designs` } };
  }
  const ph = p.match(/^\/api\/catalogue\/photo\/([^/]+)\/(\d+)\.jpg$/);
  if (ph) {
    const out = await cataloguePhoto(l, decodeURIComponent(ph[1]), Number(ph[2]));
    return out ? { type: out.type, body: out.body } : { status: 404, body: { error: 'no such photo' } };
  }
  return { status: 404, body: { error: 'not found' } };
}
