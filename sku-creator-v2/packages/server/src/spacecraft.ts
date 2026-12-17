// SpaceCraft on v2 (phase 3), opt-in and on this Mac only. SpaceCraft loads its own release file as always; with
// ?catalogue=v2 it then loads this patch, served here: each item v2 has published since (a new item, or a new version
// of one) as SKU Creator v1's export sends a unit (export-spacecraft.ts unitRecord: its sizes, finish prices, cost,
// bill of materials, icon and model), priced by v2's engine on Latest; and a feed client that tells the designer, with
// SpaceCraft's own catalogue notice, the moment another item goes live. Nothing in SpaceCraft's folder is written.
// What differs from v1's unit: prices are v2's (Latest's costs, the engine's exact price), finishes are priced on the
// unit's own boards (no board swap per finish yet), and there are no board tables (SpaceCraft takes them as optional).
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { configure, nucleusDrawn, type Configured, type PriceVersion } from '@v2/engine';
import {
  BAY_FITTINGS, buildGeometry, catalogueOf, counterTopOf, elevationSvg, ownTopOf, partExtent, partSignature, rangeOf, readyMade, sampleWidths,
  simplifyShape, wardrobeBays, type AxisShape, type BayFitting, type GeometryIR, type MaterialSlot, type ModuleSpec, type Part, type VersionFull,
} from '@v2/geometry';
import { catalogue, offerLive, projectProfit, proposals, uploadsShown, withOffers, type Catalogue, type ProjectIn, type Store, type StoredItem } from '@v2/store';
import { irToGlb } from './glb.ts';
import { frontWord } from './platform.ts';

const SC_CATALOGUE = process.env.SC_CATALOGUE ?? path.resolve(import.meta.dirname, '../../../../SpaceCraft Alterego/prototype-3/data/hl_catalogue.js');
type Entry = Record<string, unknown> & { id: string; sku_id: string; code: string };
interface Base { release: { id: number; at: string }; items: Entry[]; furniture?: Entry[]; finish_library?: { code: string; hex?: string | null }[] }

// SpaceCraft's release file, read only, kept while it is unchanged
let base: { mtime: number; cat: Base } | null = null;
export function baseCatalogue(): Base {
  const st = fs.statSync(SC_CATALOGUE);
  if (base?.mtime !== st.mtimeMs) {
    const sandbox: { window: { HL_CATALOGUE?: Base } } = { window: {} };
    vm.runInNewContext(fs.readFileSync(SC_CATALOGUE, 'utf8'), sandbox);
    base = { mtime: st.mtimeMs, cat: sandbox.window.HL_CATALOGUE! };
  }
  return base.cat;
}

const canvasId = (code: string) => `hl_${code.toLowerCase().replace(/[^a-z0-9]+/g, '_')}`;
const r1 = (n: number) => Math.round(n * 10) / 10;
const drawn = (ir: GeometryIR) => ir.parts.filter((p) => !p.context && !p.hidden);
// The skirting by the run (PD, 12 Nov 2026: "we need to run the skirting system ... People don't need to know the price of
// that separately"): where a price version buys skirting by the room (run.skirting_apart), a floor unit's price as
// SpaceCraft takes it carries its share of the room's skirting run, at the kitchen skirting item's price a millimetre, so
// a quote never shows skirting as a line of its own; the profit sent back takes the shares out of the units again and
// sends one skirting line a room (profitLines below).
export const SKIRTING_CODE = 'SKIRT-RUN';
interface Fold { per_mm: number; mm: number; h_mm: number; w0: number; sku_id: string; version_id: string; code: string }
const perMm = new Map<string, number | null>();
async function skirtingFold(cat: Catalogue, v: PriceVersion, ir: { parts: Part[]; bounds: { w: number } }): Promise<Fold | null> {
  if (v.policy.rule_params?.['run.skirting_apart'] !== 1) return null;
  const parts = ir.parts.filter((p) => /skirting/i.test(p.cut?.name ?? ''));
  if (!parts.length) return null;
  const sk = cat.live.find((x) => x.code === SKIRTING_CODE);
  if (!sk) return null;
  const mm = parts.reduce((a, p) => a + Math.max(p.size[0], p.size[2]), 0), h_mm = Math.round(Math.max(...parts.map((p) => p.size[1])));
  const key = `${v.id}|${sk.version_id}|${h_mm > 125 ? 150 : 100}`;
  if (!perMm.has(key)) {
    // the price of a whole 3 m length, a millimetre
    const c = await configure(sk, { params: { width_mm: 3000, height_mm: h_mm > 125 ? 150 : 100 } }, cat.ctx(v)).catch(() => null);
    perMm.set(key, c?.boq.price != null ? c.boq.price_exact / 3000 : null);
  }
  const per = perMm.get(key);
  return per ? { per_mm: per, mm: Math.round(mm), h_mm, w0: ir.bounds.w, sku_id: sk.sku_id, version_id: sk.version_id, code: sk.code } : null;
}
/** A unit's price with its share of the room's skirting: its front's run at the width asked. */
function withFold(c: Configured, f: Fold | null, w: number): Configured {
  if (!f || c.boq.price == null) return c;
  const add = f.per_mm * Math.max(0, f.mm + (w - f.w0));
  return { ...c, boq: { ...c.boq, price: Math.round(c.boq.price + add), price_exact: c.boq.price_exact + add } };
}

const AXES = [{ a: 'w', key: 'width_mm', i: 0, bound: 'w' }, { a: 'h', key: 'height_mm', i: 1, bound: 'h' }, { a: 'd', key: 'depth_mm', i: 2, bound: 'd' }] as const;
// every front finish a unit can be made in (v1's export, PD 21 Oct 2026)
const FRONT_FAMILIES = ['laminate', 'high-gloss', 'thermo-laminate', 'metallic', 'acrylic', 'pu', 'membrane', 'veneer', 'prelam'];
const BY: Record<string, string> = { Board: 'board', Finish: 'finish', 'Edge band': 'edge', Hardware: 'hardware', Profile: 'profile', Glass: 'glass', Fabrication: 'fabrication' };

function extentsOn(ir: GeometryIR, i: 0 | 1 | 2): [number, number][] {
  const ex = drawn(ir).map(partExtent), b = i === 1 ? Math.min(...ex.map((e) => e.min[1])) : 0;
  return ex.map((e) => [r1(e.min[i] - b), r1(e.max[i] - b)]);
}

/** What it costs us, split as SpaceCraft's HL_COST reads it: make, deliver, full, and transport by the m3. */
function costOf(c0: Configured) {
  // a module priced by Nucleus's bill costs what V2's own costing says (its lines there are Nucleus's base prices)
  const c = c0.costed ?? c0;
  const by: Record<string, number> = {};
  let make = 0, deliver = 0, per_m3 = 0, m3 = 0;
  for (const l of c.boq.lines) {
    if (l.group === 'Delivery') {
      deliver += l.cost;
      const k = /packing/.test(l.key) ? 'packing' : /transport/.test(l.key) ? 'transport' : /install/.test(l.key) ? 'install' : 'consumables';
      by[k] = (by[k] ?? 0) + l.cost;
      if (/transport_m3/.test(l.key)) { per_m3 = l.rate; m3 = l.qty; }
    } else { make += l.cost; const k = BY[l.group] ?? 'other'; by[k] = (by[k] ?? 0) + l.cost; }
  }
  const kind = c.boq.lines.some((l) => /_unit$/.test(l.key)) ? 'unit' : 'piece';
  return { make: Math.round(make), deliver: Math.round(deliver), full: Math.round(make + deliver), kind, per_m3: Math.round(per_m3), m3, by: Object.fromEntries(Object.entries(by).map(([k, x]) => [k, Math.round(x)])), gaps: c.gaps.length };
}

export interface Built { entries: Entry[]; furniture: Entry[]; not_sent: { code: string; why: string }[]; closed?: { sku_id: string; code: string; why: string }[]; gone?: Gone[] }
/** A canvas unit V2 closed or doesn't hold, and the family V2 placed like it that takes its place, if any. */
export interface Gone { sku_id: string; code: string; role: string; why: string; to: { id: string; code: string; name: string } | null }

// ------------------------------------------------------------------------------------------- a place on the canvas --
// PD, 7 Nov 2026: "give the new families a place on SpaceCraft's canvas". A unit takes its room, group and role from the
// canvas unit it was made from; a family made from Nucleus's dump was made from none on the canvas, so it takes those of
// the canvas unit most like it (rule sc.place.nearest): the same kind (base, wall, tall, loft, wardrobe) and the same
// thing by its name (a sink unit, a hob unit, a bed, a TV unit...; a panel, filler or skirting only like one of its own
// line), then the same Nucleus class or line of it (Doowup, G profile, semi modular are lines), category, words (a
// pull-out, a corner, glass, push to open, its hand), the fronts nearest in number and kind, the width nearest. It is
// offered to the designer in that place on the canvas, its model loaded when placed, and in no fresh design (offer_only:
// SpaceCraft's js/hl_catalogue.js leaves it out of its role lists), unless it takes the place of a canvas unit V2 closed
// or doesn't hold (followV2, below).
type Mod = ModuleSpec & { panels?: unknown[] };
// def: what it is, from its own name; words: those and the rest, and on the canvas its role's (byRole) too
interface Like { code: string; sib: Entry; kind: string; cls: string; line: string; cat: string; top: string; def: string; words: Set<string>; byRole: Set<string>; fronts: Map<string, number>; mid: number }
// what a unit is for, or what it is (a sink unit, a bed, an open shelf, a counter top): a family and a canvas unit that
// differ in one are not alike, and a family sharing one with a canvas unit of its kind is its candidate across classes
const PURPOSE = ['sink', 'hob', 'oven', 'vanity', 'tv', 'puja', 'shoe', 'study', 'bedside', 'dresser', 'crockery', 'foyer', 'partition', 'mirror', 'bed', 'bar', 'book', 'display', 'pantry', 'micro', 'aqua', 'lift', 'open', 'counter', 'skirting', 'filler', 'panel', 'pullout', 'corner', 'blind', 'sliding', 'toy', 'trolley', 'breakfast'];
// of those, what a unit is (a bed, a sink unit, a counter top...): a family takes only a canvas unit that is the same
const DEFINING = new Set(['sink', 'hob', 'oven', 'vanity', 'tv', 'puja', 'shoe', 'study', 'bedside', 'dresser', 'crockery', 'foyer', 'partition', 'mirror', 'bed', 'bar', 'book', 'display', 'pantry', 'micro', 'aqua', 'counter', 'skirting', 'filler', 'toy', 'trolley', 'panel', 'breakfast']);
// a vanity holds its basin and mirror, a dresser its mirror: those don't make it another thing; nor does a filler, a
// skirting or a panel make a unit with doors or drawers one (a loft with a top filler, a bed with a support panel)
const PARTS = new Set(['filler', 'skirting', 'panel']);
const defining = (ws: Set<string>, fronted = false) => [...ws].filter((w) => DEFINING.has(w) && !(fronted && PARTS.has(w)) && !(ws.has('vanity') && (w === 'sink' || w === 'mirror')) && !(ws.has('dresser') && w === 'mirror')).sort().join(',');
// a class as a line of it (Doowup, G profile, Gola, float, semi modular, composite, regular, no bottom no back) is the class
const lineless = (cls: string) => cls.replace(/modules\b/g, 'module').replace(/\b(doowup|g\s*profile|gprofile|gola|float|semi modular)\b|-?\s*\b(composite|regular|nbb)\b/g, ' ').replace(/\s+/g, ' ').trim();
const WORDS = /\b(sink|hob|micro\w*|oven|aqua|pullout|corner|blind|tv|entertainment|crockery|puja|pooja|shoe|study|dresser|bedside|bed|foyer|partition|panel\w*|sliding|open|push|bar|book\w*|display|vanity|mirror|glass|tandem|wicker|cutlery|bottle|filler|skirting|lift|flap|left|right|gprofile|pantry|counter|toy|trolley|breakfast|cover\w*|ply|chajja)\b/g;
const norm = (w: string) => (/^micro/.test(w) ? 'micro' : /^panel/.test(w) ? 'panel' : /^book/.test(w) ? 'book' : w === 'pooja' ? 'puja' : w === 'entertainment' ? 'tv' : /^cover/.test(w) || w === 'ply' || w === 'chajja' ? 'panel' : w);
function featuresOf(code: string, name: string, cat: string, v: VersionFull): Omit<Like, 'sib' | 'code'> | null {
  const m = (v.geometry as { module?: Mod } | null)?.module;
  if (!m) return null;
  const cls = (m.module_class ?? '').toLowerCase();
  // "push open" is how it opens, not an open unit; "pull out" one word; a G profile its own handleless line; a side
  // table a bedside; a unit with a top filler or a mirror panel not a filler or a panel
  const text = `${name} ${m.construction ?? ''} ${cls}`.toLowerCase().replace(/\([^)]*\)/g, ' ').replace(/[-_]/g, ' ').replace(/push\s*(to\s*)?open/g, 'push').replace(/pull\s*out/g, 'pullout').replace(/\bg\s*profile/g, 'gprofile')
    .replace(/\b(bed\s*)?side\s*table/g, 'bedside').replace(/break\s*fast/g, 'breakfast').replace(/work\s*(desk|from\s*home)/g, 'study').replace(/\bwith\s+(top\s+|side\s+)?(filler|skirting)/g, '').replace(/\bwith\s+(\w+\s+){0,2}panels?\b/g, '');
  // the kind of unit, as it hangs or stands (its place on the wall comes with it); the rest are words and flags to score
  const f = m.flags ?? ({} as Mod['flags']);
  const kind = /loft/.test(`${cls} ${cat}`) ? 'loft' : /wardrobe|armadio/.test(`${cls} ${cat}`) ? 'wardrobe' : f.tall ? 'tall' : f.wall ? 'wall' : 'base';
  const words = new Set([...text.matchAll(WORDS)].map((x) => norm(x[1])));
  if (f.gola) words.add('gola');
  if (f.corner) words.add('corner');
  if (/sliding/.test(cat)) words.add('sliding');
  const fronts = new Map<string, number>();
  for (const x of m.fronts ?? []) { const w = frontWord(x); if (w) fronts.set(w, (fronts.get(w) ?? 0) + 1); }
  const w = v.parameters.find((p) => p.key === 'width_mm');
  const mid = w?.min_value != null && w.max_value != null ? (w.min_value + w.max_value) / 2 : Number(w?.default_value ?? v.width_mm ?? 600);
  return { kind, cls, line: lineless(cls), cat, top: cat.split('.')[0], def: defining(words, [...fronts.keys()].some((k) => /shutter|drawer|flap/.test(k))), words, byRole: new Set(), fronts, mid };
}
/** The canvas units SpaceCraft's release holds, each with what it is in Nucleus's terms (its V2 item's module). */
export function canvasUnits(sc: Base, live: Map<string, StoredItem>): Like[] {
  const out: Like[] = [];
  for (const e of sc.items) {
    if (e.closed || e.group === 'Preset' || /Filler$|^loftSide|^loftBase|^loftTop/.test(String(e.role ?? ''))) continue;
    const it = live.get(e.sku_id);
    const f = it && featuresOf(it.code, it.name, it.category_code, it.version as VersionFull);
    if (!f) continue;
    // its role says what SpaceCraft has it for (kPantry, bedside, tvConsole): words of its too, but not what it is
    for (const m of String(e.role ?? '').replace(/([a-z])([A-Z0-9])/g, '$1 $2').toLowerCase().matchAll(WORDS)) {
      const w = norm(m[1]);
      if (!f.words.has(w)) { f.words.add(w); f.byRole.add(w); }
    }
    out.push({ code: e.code, sib: e, ...f });
  }
  return out;
}
/** The canvas unit most like a family, or why none is (sc.place.nearest): one of the same kind that is the same thing
 *  (a sink unit, a bed, a TV unit, by the words of its name), of its class or category unless that thing names it, scored
 *  by class, category, words, hand, fronts and width. A family named as a thing takes the best of those; a plain one
 *  only a unit scoring above nothing. */
export function placeOf(it: StoredItem, units: Like[]): { like: Like; score: number } | { why: string } {
  const f = featuresOf(it.code, it.name, it.category_code, it.version as VersionFull);
  if (!f) return { why: 'not a Nucleus module: say which live unit it was made from' };
  // a panel (an end panel, a loft's base panel, a wall panel) only like a panel of its own class: most are a run's parts
  const part = /\b(filler|skirting|panel)\b/.test(f.def), thing = !!f.def && !part;
  const same = units.filter((u) => u.kind === f.kind && u.def === f.def && (thing || u.line === f.line || (!f.def && u.top === f.top)));
  if (!same.length) return { why: part ? `a ${f.def.split(',').join(' and ')}, placed only like one of its own line on SpaceCraft's canvas (${f.line || f.cat}), and there is none there yet` : `no ${f.kind} unit like it on SpaceCraft's canvas yet (${f.def ? `${f.def}, ` : ''}${f.cls || f.cat}): it needs one there first` };
  const HAND = new Set(['left', 'right']);
  const score = (u: Like) => {
    let s = 2 + (u.cls === f.cls ? 3 : u.line === f.line ? 2 : 0) + (u.cat === f.cat ? 2 : u.top === f.top ? 1 : 0);
    // a purpose shared counts most; one the canvas unit has and the family hasn't counts against most (less when only
    // its role says it); a hand counts only against the other hand
    for (const w of f.words) if (!HAND.has(w)) s += u.words.has(w) ? (PURPOSE.includes(w) ? 3 : 1) : PURPOSE.includes(w) ? -2 : -0.5;
    for (const w of u.words) if (!HAND.has(w) && !f.words.has(w)) s -= PURPOSE.includes(w) ? (u.byRole.has(w) ? 2 : 4) : 0.5;
    if ((f.words.has('left') && u.words.has('right')) || (f.words.has('right') && u.words.has('left'))) s -= 3;
    for (const k of new Set([...f.fronts.keys(), ...u.fronts.keys()])) s -= Math.abs((f.fronts.get(k) ?? 0) - (u.fronts.get(k) ?? 0));
    return s - Math.abs(u.mid - f.mid) / 600;
  };
  const best = same.map((u) => ({ like: u, score: score(u) })).sort((a, b) => b.score - a.score || a.like.code.localeCompare(b.like.code))[0];
  // one only of its category, not of its class or a line of it, must be like it by more than that
  if (!thing && best.score < (best.like.line === f.line ? 0 : 2)) return { why: `no unit like it on SpaceCraft's canvas yet: the nearest, ${best.like.code}, is too unlike it (${Math.round(best.score * 10) / 10})` };
  return { like: best.like, score: Math.round(best.score * 10) / 10 };
}

/** A place of its own on SpaceCraft's canvas (rule sc.place.own; PD, 15 Nov 2026: modules with 3D that SpaceCraft had no
 *  unit like, "step 2"): a unit no canvas unit is like (a grain trolley, a built-in oven tall, a breakfast table, a bar
 *  unit, a kids' toy unit) takes the room and group its purpose and class say, a role of its own named for them, and the
 *  height off the floor of the canvas units of its kind. A designer adds it (offer_only, followV2); no rule lays it. Not
 *  a panel, filler or skirting (a run's parts follow their line), nor a showroom's display stand. */
const SHOWROOM = /hardware display|head ?board display/;
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
export function ownPlace(it: StoredItem, units: Like[]): { sib: Entry; why: string } | null {
  const f = featuresOf(it.code, it.name, it.category_code, it.version as VersionFull);
  if (!f || /\b(filler|skirting|panel)\b/.test(f.def) || SHOWROOM.test(`${f.cls} ${f.cat}`)) return null;
  const text = `${f.cls} ${f.cat} ${it.name}`.toLowerCase(), purpose = f.def.split(',').filter(Boolean);
  const has = (...w: string[]) => w.some((x) => purpose.includes(x));
  const K = cap(f.kind);
  const [room, group, prefix] =
    /junior|kids/.test(text) || has('toy', 'book') ? ['Bedroom', 'Kids', 'kids']
    : has('bed') && f.kind !== 'wardrobe' ? ['Bedroom', 'Bed', 'bed']
    : has('bar') || /\bbar\b/.test(text) ? ['Living', 'Bar', 'bar']
    : has('puja') ? ['Living', 'Puja', 'puja']
    : has('study') ? ['Bedroom', 'Study', 'study']
    : has('crockery') ? ['Living', 'Crockery', 'crockery']
    : has('vanity') ? ['Bathroom', 'Vanity', 'vanity']
    : has('tv') ? ['Living', 'TV unit', 'tv']
    : /kitchen/.test(text) || has('trolley', 'breakfast', 'micro', 'oven', 'hob', 'sink', 'counter', 'pantry', 'aqua') ? ['Kitchen', f.kind === 'wardrobe' ? 'Tall' : K, 'k']
    : f.kind === 'wardrobe' ? ['Bedroom', 'Wardrobe', 'wardrobe']
    : has('display') ? ['Living', 'Display', 'living']
    : ['Living', f.kind === 'wall' ? 'Display' : 'Storage', 'living'];
  // its role: what it is for and how it hangs (kTrolleyBase, kMicroOvenTall, kidsToyBase, barWall), never a role the rules lay
  // (at most two words of what it is, its group's word left out; a wardrobe in a kitchen hangs as a tall unit)
  const what = [...new Set(purpose)].filter((w) => w !== prefix && !['left', 'right'].includes(w)).slice(0, 2).map(cap).join('');
  const hangs = room === 'Kitchen' && f.kind === 'wardrobe' ? 'Tall' : K;
  const role = `${prefix}${what}${hangs.toLowerCase() === prefix ? 'Unit' : hangs}`;
  // how high it hangs: as the canvas units of its kind in that room and group do, else as any of its kind
  const mode = (xs: unknown[]) => { const n = new Map<number, number>(); for (const x of xs) { const v = Number(x ?? 0); n.set(v, (n.get(v) ?? 0) + 1); } return [...n].sort((a, b) => b[1] - a[1])[0]?.[0] ?? 0; };
  const same = units.filter((u) => u.kind === f.kind && u.sib.room === room && u.sib.group === group);
  const mount_mm = f.kind === 'wall' ? mode((same.length ? same : units.filter((u) => u.kind === 'wall')).map((u) => u.sib.mount_mm)) : f.kind === 'loft' ? mode(units.filter((u) => u.kind === 'loft').map((u) => u.sib.mount_mm)) : 0;
  return { sib: { id: '', sku_id: '', code: '', room, group, role, mount_mm } as unknown as Entry, why: `${room}, ${group}: ${purpose.length ? `a ${purpose.join(' and ')} ${f.kind} unit` : `a ${f.kind} unit of ${f.cls || f.cat}`}` };
}

/** A fixed item (a sofa, a chair, a bed: phase 5's Librarian drafts them) as SpaceCraft takes a piece of furniture
 *  (HL_CATALOGUE.furniture): its shelf from the piece it was made from, its size, V2's price, and its model built from its
 *  own geometry, served here and loaded when it is placed. No role: a new piece takes no other's place in first designs. */
/** The canvas's piece most like one made in V2 from a HomeLane Store piece (7 Nov 2026): the most words of its name in
 *  common, its category's kind (a chair, a sofa, an ottoman) counting twice. Where it sits and how it is turned come from it. */
const STOP = new Set(['the', 'and', 'with', 'of', 'a', 'in', 'for', 'set', 'seater', 'hl', 'lf']);
const wordsOf = (x: string) => new Set(x.toLowerCase().split(/[^a-z]+/).filter((w) => w.length > 2 && !STOP.has(w)).map((w) => w.replace(/s$/, '')));
function nearestPiece(it: StoredItem, pieces: Entry[]): Entry | null {
  const mine = wordsOf(it.name), kind = (it.category_code.split('.')[1] ?? '').replace(/s$/, '').replace(/-/g, ' ');
  let best: { e: Entry; n: number } | null = null;
  for (const e of pieces) {
    const theirs = wordsOf(`${e.name ?? ''} ${e.code}`);
    let n = [...mine].filter((w) => theirs.has(w)).length;
    if (kind && [...wordsOf(kind)].some((w) => theirs.has(w))) n += 2;
    if (n > 0 && (!best || n > best.n)) best = { e, n };
  }
  return best?.e ?? null;
}

async function furnitureEntryFor(it: StoredItem, from: string | null, cat: Catalogue, v: PriceVersion, sc: Base): Promise<Entry> {
  const fam = (sc.furniture ?? []).find((x) => x.sku_id === it.sku_id) ?? (sc.furniture ?? []).find((x) => x.code === from)
    ?? (/^HLS-/.test(from ?? '') ? nearestPiece(it, sc.furniture ?? []) : undefined);
  if (!fam) throw new Error(from ? `${from}, the piece it was made from, is not in SpaceCraft's furniture` : 'say which live piece it was made from');
  const ver = it.version as VersionFull;
  const ir = buildGeometry(ver);
  if (!ir) throw new Error('it builds nothing to draw');
  const c0 = await configure(it, {}, cat.ctx(v));
  if (c0.boq.price == null || c0.boq.missing.length) throw new Error(`no whole price on ${v.id}: ${c0.missing ?? c0.boq.missing.join(', ')}`);
  const params = Object.fromEntries((ver.parameters ?? []).map((p) => [p.key, p.default_value]));
  return {
    id: `hlf_${it.code.toLowerCase().replace(/[^a-z0-9]+/g, '_')}`, catalogue: fam.catalogue, ready_made: fam.ready_made, role: null,
    sku_id: it.sku_id, version_id: it.version_id, code: it.code, name: it.name, category: it.category_code, params, live: true,
    price: c0.boq.price, price_basis: `SKU Creator V2, on price version ${v.id}`,
    w_mm: Math.round(ver.width_mm ?? ir.bounds.w), d_mm: Math.round(ver.depth_mm ?? ir.bounds.d), h_mm: Math.round(ver.height_mm ?? ir.bounds.h), rot_y: fam.rot_y ?? 0,
    model: 'generated', glb_path: `/spacecraft/model?sku=${encodeURIComponent(it.sku_id)}&version=${encodeURIComponent(it.version_id)}`,
    thumb_path: `/spacecraft/icon?sku=${encodeURIComponent(it.sku_id)}&version=${encodeURIComponent(it.version_id)}`,
    price_class: c0.class, price_rule: { basis: c0.basis, price: c0.boq.price, window: c0.boq.window, missing: c0.boq.missing },
  };
}

/** One item as SpaceCraft takes a unit. Its room, group and role are its own entry's (a new version of a unit already
 *  on the canvas keeps its canvas id, so saved homes still find it), else those of the live unit it was made from. */
async function entryFor(it: StoredItem, from: string | null, cat: Catalogue, v: PriceVersion, sc: Base, vocab: Awaited<ReturnType<Store['vocab']>>, units: Like[] = []): Promise<Entry> {
  const ver = it.version as VersionFull;
  // a Nucleus module drawn as Nucleus's bill cuts it (decision 22), as V2 draws it everywhere
  const nx = v.policy.nucleus;
  const ir = buildGeometry(nx && ver.generator_key === 'nucleus.module@1' ? nucleusDrawn(ver, {}, vocab, nx) : ver);
  if (!ir) throw new Error('it builds nothing to draw');
  const own = sc.items.find((x) => x.sku_id === it.sku_id), made = !own && from ? sc.items.find((x) => x.code === from) : undefined;
  // made from no unit on the canvas (a family from the dump): the place of the canvas unit most like it
  const placed = !own && !made ? placeOf(it, units) : null;
  // no canvas unit like it: a place of its own, by what it is (sc.place.own), unless it is a run's part or a showroom stand
  const ownAt = placed && 'why' in placed ? ownPlace(it, units) : null;
  if (placed && 'why' in placed && !ownAt) throw new Error(from ? `${from}, the unit it was made from, is not on the canvas, and ${placed.why}` : placed.why);
  const sib = own ?? made ?? ownAt?.sib ?? (placed as { like: Like }).like.sib;
  const ctx = cat.ctx(v);
  const fold = await skirtingFold(cat, v, ir);
  const builtW = Math.round(ir.bounds.w);
  const at = async (params: Record<string, number | string | boolean> = {}, picks?: Record<string, string>) => {
    const c = await configure(it, { params, picks }, ctx);
    // its width as asked moves its front, and its skirting with it (a Nucleus module's width setting is its width)
    return withFold(c, fold, builtW + (typeof params.width_mm === 'number' ? params.width_mm - Number((ver.parameters.find((x) => x.key === 'width_mm')?.default_value) ?? params.width_mm) : 0));
  };
  const c0 = await at();
  if (c0.boq.price == null || c0.boq.missing.length) throw new Error(`no whole price on ${v.id}: ${c0.missing ?? c0.boq.missing.join(', ')}`);

  const hex = new Map((sc.finish_library ?? []).map((f) => [f.code, f.hex ?? null]));
  const colorFor = (slots: MaterialSlot[]) => (p: Part) => {
    if (!p.slot) return p.color ?? '#c8ccd1';
    const shade = slots.find((s) => s.slot_key === p.slot)?.default_shade_code;
    return (shade && hex.get(shade)) || '#d8d2c8';
  };
  const shadeName = new Map(vocab.shades.map((s) => [s.code, s.name])), shadeFinish = new Map(vocab.shades.map((s) => [s.code, s.finish_code]));
  const matName = new Map(vocab.materials.map((m) => [m.code, m.name])), finName = new Map(vocab.finishes.map((f) => [f.code, f.name]));
  const slot = (k: string) => ver.slots.find((s) => s.slot_key === k);
  const carcass = slot('carcass'), shutter = slot('shutter');
  const finishNames = (s?: MaterialSlot) => [...new Set((s?.options ?? []).map((o) => finName.get(o.finish_code) ?? o.finish_code))];
  const hardware = (c0.costed ?? c0).boq.lines.filter((l) => ['Hardware', 'Profile', 'Glass'].includes(l.group)).map((l) => `${l.item}${['no.', 'piece', 'pair'].includes(l.unit) ? ` x${Math.round(l.qty)}` : ''}`);
  const materials = [
    carcass && `Carcass: ${matName.get(carcass.substrate_code ?? '') ?? 'board'}${carcass.default_shade_code ? `, ${shadeName.get(carcass.default_shade_code)}` : ''}`,
    shutter && `Fronts: ${shutter.default_shade_code ? shadeName.get(shutter.default_shade_code) : 'finish to choose'}${finishNames(shutter).length ? ` (${finishNames(shutter).join(' / ')})` : ''}`,
    hardware.length && [...new Set(hardware)].slice(0, 4).join(', '),
  ].filter(Boolean).join(' · ') || it.name;

  // its sizes: ranges, its price across each (exact, so SpaceCraft's ratio gives the engine's price at each sample), its parts across each
  const sizes: Record<string, unknown> = {}, shape: Record<string, AxisShape> = {}, sig = drawn(ir).map(partSignature).join(',');
  for (const ax of AXES) {
    const p = ver.parameters.find((x) => x.key === ax.key), r = rangeOf(p);
    if (!p || !r) continue;
    const built = Math.round(Number(p.default_value)), size = Math.round(ir.bounds[ax.bound]), off = size - built, xs = sampleWidths(r, built);
    sizes[ax.a] = { min: r.min + off, max: r.max + off, step: r.step, built: size };
    const curve: [number, number][] = [];
    for (const x of xs) {
      const c = x === built ? c0 : await at({ [ax.key]: x });
      if (c.boq.price == null) { curve.length = 0; break; }
      curve.push([x + off, Math.round(c.boq.price_exact * 100) / 100]);
    }
    sizes[ax.a === 'w' ? 'at' : `at_${ax.a}`] = curve.length ? curve : null;
    const vs: number[] = [], samples: [number, number][][] = [];
    for (const x of xs) {
      const g = x === built ? ir : buildGeometry(ver, { [ax.key]: x });
      if (!g || drawn(g).map(partSignature).join(',') !== sig) continue;
      vs.push(r1(g.bounds[ax.bound])); samples.push(extentsOn(g, ax.i));
    }
    if (vs.length >= 2) {
      const keep = simplifyShape(vs, samples, [vs.indexOf(r1(ir.bounds[ax.bound]))]);
      shape[({ w: 'x', h: 'y', d: 'z' } as const)[ax.a]] = { v: keep.map((i) => vs[i]), e: samples[0].map((_, pi) => keep.flatMap((i) => samples[i][pi])) };
    }
  }
  const hasSizes = !!(sizes.w || sizes.h || sizes.d);
  if (hasSizes && !('at' in sizes)) sizes.at = null;
  if (Object.keys(shape).length) sizes.shape = shape;

  // its price in each front finish, on the engine (a family's representative shade in the shutter slot)
  let finishes: Record<string, unknown> | null = null;
  const baseFin = shutter?.default_shade_code ? shadeFinish.get(shutter.default_shade_code) : null;
  if (shutter && baseFin) {
    const cost: Record<string, number> = { [baseFin]: c0.boq.price_exact }, make: Record<string, number> = { [baseFin]: costOf(c0).make };
    const offered = [...new Set(shutter.options.map((o) => o.finish_code))];
    for (const f of [...new Set([...offered, ...FRONT_FAMILIES])]) {
      if (f === baseFin) continue;
      const shade = shutter.options.find((o) => o.finish_code === f && o.shade_code)?.shade_code ?? vocab.shades.find((s) => s.finish_code === f && !/^store-/.test(s.code))?.code;
      if (!shade) continue;
      const c = await at({}, { shutter: shade });
      if (c.boq.price == null) continue;
      cost[f] = Math.round(c.boq.price_exact * 100) / 100; make[f] = costOf(c).make;
    }
    if (Object.keys(cost).length > 1) finishes = { base: baseFin, cost, make, offered };
  }

  // a wardrobe's bays: what each fitting in its place adds or takes off, on the engine
  let bays: Record<string, unknown> = {};
  const bp = ver.parameters.filter((p) => /^bay_\d+$/.test(p.key)), open = wardrobeBays(ir).filter((x) => x.open);
  if (bp.length && open.length >= bp.length) {
    const ROLE: Record<BayFitting, string> = { hanging: 'hanging', long_hang: 'longHang', shelves: 'shelves', drawers: 'drawers' };
    const out = [];
    for (const [i, p] of bp.entries()) {
      const swap: Record<string, number> = {};
      for (const [f] of BAY_FITTINGS) swap[ROLE[f]] = Math.round(((await at({ [p.key]: f })).boq.price_exact) - c0.boq.price_exact);
      out.push({ w: Math.round(open[i].x1 - open[i].x0), h: Math.round(open[i].y1 - open[i].y0), role: ROLE[p.default_value as BayFitting], swap });
    }
    bays = { bays: out };
  }

  const spec = (ver.geometry as { module?: ModuleSpec } | null)?.module;
  const ct = spec ? counterTopOf(spec) : null, ot = spec ? ownTopOf(spec) : null;
  const glb = placed ? null : await irToGlb(ir, colorFor(ver.slots), it.code, { originAtBottom: true });
  return {
    id: own?.id ?? canvasId(it.code), aliases: (own?.aliases as string[] | undefined) ?? [], catalogue: catalogueOf('parametric'), ready_made: readyMade('parametric'),
    sku_id: it.sku_id, version_id: it.version_id, code: it.code, module: spec?.code ?? it.code, name: it.name.replace(/\s*\([^)]*\)\s*$/, ''),
    plinth_mm: (spec as { skirt_mm?: number | null } | undefined)?.skirt_mm ?? null,
    room: sib.room, group: sib.group, role: sib.role,
    ...(own ? {} : made ? { role_from: `the unit it was made from, ${from}` } : ownAt ? { role_from: `a place of its own (sc.place.own): ${ownAt.why}; no canvas unit is like it (${(placed as { why: string }).why})`, place: { rule: 'sc.place.own', like: null, score: 0 } } : { role_from: `the canvas unit most like it, ${sib.code} (sc.place.nearest)`, place: { rule: 'sc.place.nearest', like: sib.code, score: (placed as { score: number }).score } }),
    w_mm: Math.round(ir.bounds.w), d_mm: Math.round(ir.bounds.d), h_mm: Math.round(ir.bounds.h), mount_mm: sib.mount_mm,
    ...(ct ? { counter_top: ct.top, basin: ct.basin } : ot ? { own_top: ot.top, basin: ot.basin } : {}),
    est_mrp: c0.boq.price, pricing_model: ver.pricing_model, materials, unpriced: c0.gaps.length,
    bom: (c0.costed ?? c0).boq.lines.filter((l) => l.group !== 'Fabrication' && l.group !== 'Delivery').map((l) => [l.group, l.item, Math.round(l.qty * 100) / 100, l.unit, l.key]),
    shade_codes: { carcass: carcass?.default_shade_code ?? null, shutter: shutter?.default_shade_code ?? null },
    glass: ir.parts.some((p) => p.finish === 'glass' && !p.hidden),
    shutter_hex: shutter?.default_shade_code ? hex.get(shutter.default_shade_code) ?? null : null,
    sizes: hasSizes ? sizes : null, finishes, cost: costOf(c0), boards: null, ...bays,
    price: c0.boq.price, price_basis: `SKU Creator V2, price version ${v.id}`, price_class: c0.class,
    // its share of the room's skirting, in its price (the fold above): taken out again for the profit
    ...(fold ? { skirting: { mm: fold.mm, h_mm: fold.h_mm, inr_per_mm: Math.round(fold.per_mm * 1e4) / 1e4, sku_id: fold.sku_id, version_id: fold.version_id, code: fold.code } } : {}),
    icon: elevationSvg(ir, { colorFor: colorFor(ver.slots), showDims: false }),
    // a unit placed by rule brings its model when it is placed (the patch fetches it), so 1,800 of them don't weigh on
    // every load; one with a place of its own carries its model as the release's units do
    ...(placed ? { glb: '', glb_path: `/spacecraft/unit?sku=${encodeURIComponent(it.sku_id)}&version=${encodeURIComponent(it.version_id)}` } : { glb: Buffer.from(glb!).toString('base64') }),
  };
}

/** The entries for every item published through v2 since its import, and those that could not be sent, with why. */
export async function spacecraftEntries(store: Store): Promise<Built & { release: Record<string, unknown> }> {
  const sc = baseCatalogue();
  const latest = (await store.latestId())!;
  const v = await store.version(latest), rec = await store.record(latest);
  const cat = await catalogue(store), vocab = await store.vocab();
  const live = new Map((await store.live()).map((l) => [l.sku_id, l.version_id]));
  const out: Built = { entries: [], furniture: [], not_sent: [], closed: [] };
  // the canvas units, each as Nucleus has it, for a family that takes the place of the one most like it
  const liveItems = new Map(cat.live.map((x) => [x.sku_id, x]));
  const units = canvasUnits(sc, liveItems);
  // each item as Latest's finish rules leave it (5 Nov 2026)
  const offered = v.policy.offers ? await offerLive(store) : {};
  // the last proposal published for each SKU, while it is still the live version
  const seen = new Set<string>();
  let store_items = 0;
  for (const p of await proposals(store, { state: 'published', lean: true })) {
    if (seen.has(p.sku_id) || live.get(p.sku_id) !== p.version_id) continue;
    seen.add(p.sku_id);
    // the HomeLane Store's own items reach SpaceCraft with the catalogue served in parts, not in this one file (7 Nov
    // 2026: 31,000 of them); a piece made in V2 from one goes now, in the place of the canvas's piece most like it
    if (/^HLS-/.test(p.code)) { store_items++; continue; }
    const it = withOffers(cat.items.get(`${p.sku_id}|${p.version_id}`)!, v.policy.offers, offered);
    // a piece made from furniture goes out as furniture; a module as a unit
    const isPiece = (sc.furniture ?? []).some((x) => x.sku_id === it.sku_id || x.code === p.from_code) || (/^HLS-/.test(p.from_code ?? '') && /^(furniture|decor)\./.test(it.category_code));
    // closed to new designs (PD, 7 Nov 2026): SpaceCraft keeps it for the designs that have it and offers it to no new one
    const shut = it.version.closed ? { closed: true, closed_because: `closed to new designs in SKU Creator V2: ${it.version.closed.why}` } : null;
    // closed and on no canvas: no design has it, and no new one may take it
    if (shut && !isPiece && !sc.items.some((x) => x.sku_id === it.sku_id) && !(p.from_code && sc.items.some((x) => x.code === p.from_code))) {
      out.not_sent.push({ code: p.code, why: `closed to new designs, and on no design: ${it.version.closed!.why}` }); continue;
    }
    if (shut) out.closed!.push({ sku_id: it.sku_id, code: it.code, why: shut.closed_because });
    try { if (isPiece) out.furniture.push({ ...(await furnitureEntryFor(it, p.from_code, cat, v, sc)), ...shut }); else out.entries.push({ ...(await entryFor(it, p.from_code, cat, v, sc, vocab, units)), ...shut }); }
    catch (e) { out.not_sent.push({ code: p.code, why: (e as Error).message }); }
  }
  if (store_items) out.not_sent.push({ code: `${store_items} HomeLane Store items`, why: 'they reach SpaceCraft with the catalogue served in parts, not in this one file' });
  out.gone = followV2(sc, cat.items.values(), liveItems, out.entries, units);
  // where the feed is now: its last event's id (read alone: events carry snapshot differences)
  const cursor = (await store.db.query<{ last: number | null }>(`select max(id) as last from outbox`)).rows[0].last ?? 0;
  return { ...out, release: { base: sc.release.id, base_at: sc.release.at, version: latest, snapshot: rec.snapshot, cursor, items: out.entries.length, furniture: out.furniture.length } };
}

/** PD, 7 Nov 2026, SpaceCraft with ?catalogue=v2 follows V2 fully: a canvas unit V2 closed, withdrew or never held goes
 *  in no fresh design, matched or not (no_stand_in); where V2 placed families like it (sc.place.nearest), the most like
 *  takes its place in fresh designs; every other family placed by rule is the designer's to add (offer_only). A saved
 *  design keeps what it has, at the prices it was quoted at. Presets stay as the release has them. */
export function followV2(sc: Base, all: Iterable<StoredItem>, live: Map<string, StoredItem>, entries: Entry[], units: Like[] = []): Gone[] {
  const held = new Set<string>(), byKey = new Map<string, StoredItem>();
  for (const x of all) { held.add(x.sku_id); byKey.set(`${x.sku_id}|${x.version_id}`, x); }
  // a family takes a unit's place only if it is for nothing the unit isn't (a corner unit never takes an open wardrobe's)
  const was = new Map(units.map((u) => [u.code, u.words]));
  const forNothingElse = (x: Entry, code: string) => {
    const ws = was.get(code), it = byKey.get(`${x.sku_id}|${String(x.version_id)}`);
    const f = ws && it && featuresOf(it.code, it.name, it.category_code, it.version as VersionFull);
    return !f || [...f.words].every((w) => !PURPOSE.includes(w) || ws!.has(w));
  };
  const placed = entries.filter((e) => e.place) as (Entry & { role: string; name: string; place: { like: string; score: number } })[];
  const shared = (a: string, b: string) => { let n = 0; while (n < a.length && a[n] === b[n]) n++; return n; };
  const gone: Gone[] = [];
  for (const e of sc.items) {
    if (e.group === 'Preset') continue;
    // one the release itself closed is gone too unless V2 holds it open (a fresh design took it when its role had nothing else)
    const it = live.get(e.sku_id), closed = (it?.version as VersionFull | undefined)?.closed;
    if (it && !closed) continue;
    const why = closed ? `closed to new designs in SKU Creator V2: ${closed.why}` : held.has(e.sku_id) ? 'withdrawn in SKU Creator V2' : 'not in SKU Creator V2';
    // the family most like it: the best placed, then the one coded most like it (HW-2S-S for HW-2S)
    const to = placed.filter((x) => x.place.like === e.code && x.role === e.role && forNothingElse(x, e.code))
      .sort((a, b) => b.place.score - a.place.score || shared(b.code, e.code) - shared(a.code, e.code) || a.code.localeCompare(b.code))[0];
    gone.push({ sku_id: e.sku_id, code: e.code, role: String(e.role ?? ''), why, to: to ? { id: to.id, code: to.code, name: to.name } : null });
  }
  const takes = new Map<string, string[]>();
  for (const g of gone) if (g.to) takes.set(g.to.id, [...(takes.get(g.to.id) ?? []), g.code]);
  for (const x of placed) { if (takes.has(x.id)) x.takes_place_of = takes.get(x.id); else x.offer_only = true; }
  return gone;
}

// the patch SpaceCraft loads after its own release file (editor.html, ?catalogue=v2): the entries in place, then the feed
const CLIENT = `
  var cursor = P.release.cursor, live = [];
  var esc = function(s){ return String(s==null?'':s).replace(/[&<>"]/g, function(c){ return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]; }); };
  function notice(){
    var el = document.getElementById('scCatNotice') || document.body.appendChild(Object.assign(document.createElement('div'), { id:'scCatNotice' }));
    el.setAttribute('data-v2', live.join(','));
    el.innerHTML = '<span>SKU Creator V2: ' + esc(live.join(', ')) + (live.length>1?' are':' is') + ' live. Reload to use ' + (live.length>1?'them':'it') + ': a saved design keeps the prices it was quoted at; what you change or add is priced on V2.</span><button class="cn-go">Reload</button><button class="cn-later">Later</button>';
    el.querySelector('.cn-go').onclick = async function(){ try{ if(window.SCHomes && SCHomes.save) await SCHomes.save({ quiet:true }); }catch(e){} location.reload(); };
    el.querySelector('.cn-later').onclick = function(){ el.remove(); };
  }
  async function poll(){
    try{
      var r = await fetch(window.SC_V2 + '/feed?after=' + cursor + '&wait=25&consumer=spacecraft', { cache:'no-store' });
      var j = await r.json();
      (j.events||[]).forEach(function(ev){ if(ev.kind==='item.published') live.push(ev.payload.code); if(ev.kind==='version.published') live.push('price version ' + ev.payload.version); if(ev.kind==='set.published') live.push('change set #' + ev.payload.set + ' (' + ev.payload.items.length + ' items)'); if(ev.kind==='set.undone') live.push('the undo of change set #' + ev.payload.set); });
      if((j.events||[]).length) notice();
      cursor = j.cursor;
      window.SCV2.cursor = cursor; window.SCV2.live = live.slice();
      setTimeout(poll, 0);
    }catch(e){ setTimeout(poll, 5000); }
  }
  // and its model is fetched when it is placed (once each), the 3D view drawn again with it
  var loading = {};
  function models(){
    try{
      if(typeof layer==='undefined' || typeof MODULES==='undefined' || !window.HL_PROTO || !window.THREE || !THREE.GLTFLoader) return;
      layer.find('.modular').forEach(function(g){
        var d = MODULES[g.getAttr('modType')], id = d && (d.src || d.id), h = id && MODULES[id] && MODULES[id].hl, PROTO = window.HL_PROTO;
        if(!h || !h.glb_path || PROTO[id] || loading[id]) return;
        loading[id] = 1;
        fetch(window.SC_V2 + h.glb_path).then(function(r){ if(!r.ok) throw new Error(r.status); return r.arrayBuffer(); })
          .then(function(buf){ return new Promise(function(res, rej){ new THREE.GLTFLoader().parse(buf, '', res, rej); }); })
          .then(function(gl){ PROTO[id] = gl.scene; if(typeof refresh3DIfActive==='function') refresh3DIfActive(); })
          .catch(function(e){ delete loading[id]; console.warn('[v2] model', id, e); });
      });
    }catch(e){}
  }
  if(typeof setInterval==='function') setInterval(models, 1500);
  // the design's profit, worked out in V2 (PD, 7 Nov 2026: "every time the system is served via SpaceCraft, it should be
  // able to calculate the project-level profit"): its lines as quoted (each unit's list price and its discount, the
  // services, the design fee) sent when they change; V2 costs them and keeps the profit, shown on V2's Projects screen to
  // those who see costs. Nothing that comes back carries a cost.
  var SVC_LINE = { painting:'Painting', falseCeiling:'False Ceiling', electrical:'Electrical', wiring:'Electrical', lighting:'Lighting', wallpaper:'Wallpaper', glassPanel:'Custom Works' };
  var sentSig = null, seenSig = null;
  function profitLines(){
    if(typeof layer==='undefined' || typeof MODULES==='undefined' || typeof quoteTotals!=='function') return null;
    var T = quoteTotals(), lines = [], i = 0, cat = window.HL_CATALOGUE || {}, runs = {};
    var roomName = function(g){ var r = typeof roomOf==='function' ? roomOf(g) : null; return r ? r.getAttr('roomLabel') : null; };
    var mm = function(ft){ return ft ? Math.round(ft*304.8) : undefined; };
    layer.find('.modular').forEach(function(g){
      var def = MODULES[g.getAttr('modType')] || {}, src = def.src && MODULES[def.src] ? MODULES[def.src] : def, hl = src.hl || def.hl || {};
      var d2 = def.d2, appliance = d2==='hob'||d2==='sink'||d2==='chimney', furnishing = d2==='hlcurtain', service = !appliance && !furnishing && hl.price_class==='services';
      var disc = appliance ? T.dAppl : furnishing ? T.dSoft : service ? T.dHDS : (T.unitDisc ? T.unitDisc[i++] : T.dMod);
      // a unit whose price carries its share of the room's skirting (V2's fold): the share back out, onto the room's run
      var sk = hl.skirting, list = g.getAttr('price')||0, room = roomName(g), w = mm(g.getAttr('wft'));
      if(sk && sk.inr_per_mm && w){
        var run = Math.max(0, sk.mm + (w - (hl.w_mm || w))), share = Math.round(sk.inr_per_mm * run);
        var r = runs[room || ''] || (runs[room || ''] = { room:room, mm:0, list:0, h:sk.h_mm, sku:sk });
        r.mm += run; r.list += Math.min(share, list); list = Math.max(0, list - share);
      }
      lines.push({ sku_id:hl.sku_id||null, version_id:hl.version_id||null, code:hl.code||null, name:def.n||null, room:room,
        size:{ w:w, d:mm(g.getAttr('dft')), h:mm(g.getAttr('hft')) }, list:list, discount:disc,
        known_cost: (!appliance && !furnishing && !service && window.moduleCost) ? ((moduleCost(g)||{}).full || null) : null,
        bucket: appliance?'appliances':furnishing?'furnishings':service?'services':'modular' });
    });
    // one skirting line a room: its whole run, bought in lengths and cut on site; in the quote only inside the units' prices
    Object.keys(runs).forEach(function(k){ var r = runs[k];
      lines.push({ sku_id:r.sku.sku_id, version_id:r.sku.version_id, code:r.sku.code, name:'Kitchen skirting (PVC), by the run', room:r.room,
        size:{ w:Math.round(r.mm) }, params:{ height_mm:r.h > 125 ? 150 : 100 }, list:Math.round(r.list), discount:T.dMod, bucket:'modular' }); });
    layer.find('.sku').forEach(function(g){
      if(!g.getAttr('accepted')) return;                               // a suggestion is not in what the customer pays
      var id = g.getAttr('skuId'), e = (cat.furniture||[]).find(function(x){ return x.id===id; }) || {};
      lines.push({ sku_id:e.sku_id||null, version_id:e.version_id||null, code:e.code||null, name:g.getAttr('skuName')||null, room:roomName(g), list:g.getAttr('price')||0, discount:T.dLoose, bucket:'furniture' });
    });
    ((T.servicesBreakdown||{}).items||[]).forEach(function(x){
      lines.push({ name:x.cat + (x.code ? ' (' + x.code + ')' : ''), room:x.lbl||null, list:x.v||0, discount:T.dHDS, bucket:'services', hds:SVC_LINE[x.cat]||'Services (all)' });
    });
    var P = window.SC_PROJECT || {}, c = window.currentCustomer || {};
    // a practice home is never a customer, and a test plan being checked is never a home (SpaceCraft's js/homes.js): no project
    if(P.source==='practice' || P.source==='check' || P.source==='planedit') return null;
    var id = window.SCHomes && SCHomes.projectKey ? SCHomes.projectKey() : null;
    if(!id || !lines.length) return null;
    return { id:id, name:P.rosterId || c.name || id, lines:lines, design_fee:T.designFee ? { list:T.designFee, discount:T.dFee } : null, brand:(window.SC_BRAND && window.SC_BRAND.id) || null };
  }
  function profit(){
    try{
      var x = profitLines(); if(!x) return;
      var sig = JSON.stringify(x);
      // sent once it has settled (the same two looks running) and only when it changed
      if(sig !== seenSig){ seenSig = sig; return; }
      if(sig === sentSig) return;
      sentSig = sig;
      fetch(window.SC_V2 + '/spacecraft/profit', { method:'POST', headers:{ 'content-type':'application/json' }, body:sig }).then(function(r){ return r.json(); }).then(function(j){
        if(j.error) throw new Error(j.error);
        var el = document.getElementById('scV2Profit') || document.body.appendChild(Object.assign(document.createElement('a'), { id:'scV2Profit', target:'_blank', rel:'noopener' }));
        el.href = window.SC_V2 + '/#/projects/' + encodeURIComponent(j.project);
        el.textContent = 'Profit worked out in V2: ' + j.costed + ' of ' + j.lines + ' lines costed. Open in V2';
        el.style.cssText = 'position:fixed;left:12px;bottom:12px;z-index:50;font:12px/1.4 Lato,Arial,sans-serif;background:#fff;color:#284180;border:1px solid #d6dbe6;border-radius:6px;padding:6px 10px;text-decoration:none;box-shadow:0 2px 8px rgba(0,0,0,.08)';
        window.SCV2.profit = j;
      }).catch(function(e){ sentSig = null; console.warn('[v2] profit', e); });
    }catch(e){ console.warn('[v2] profit', e); }
  }
  if(typeof setInterval==='function') setInterval(profit, 5000);
  window.SCV2 = { release:P.release, cursor:cursor, live:[], not_sent:P.not_sent, poll:poll, placed:P.items.filter(function(e){ return e.place; }).length, gone:P.gone, models:models };
  if(document.readyState==='complete') poll(); else window.addEventListener('load', function(){ poll(); });
`;

/** What SpaceCraft may send V2 (PD, 7 Nov 2026): a design's lines for its profit. What comes back says where to see it,
 *  never a cost or a margin: the profit is on V2's Projects screen, for the roles that see costs. */
export function spacecraftPostRoutes(store: Store) {
  return {
    '/spacecraft/profit': async (b: Record<string, unknown>) => {
      const r = await projectProfit(store, { ...(b as unknown as ProjectIn), source: 'SpaceCraft (?catalogue=v2)' }, { by: 'SpaceCraft (this Mac)' });
      return { type: 'application/json', body: JSON.stringify({ project: r.id, lines: r.totals.lines, costed: r.totals.costed, price_version: r.price_version }) };
    },
  };
}

export async function spacecraftRoutes(store: Store, o: { models?: string | null } = {}) {
  // an uploaded model a piece shows (PD, 23 Nov 2026: real beds from 3D Studio), its file in the 3D platform's folder
  const uploadOf = async (version: string | null) => {
    if (!o.models || !version) return null;
    const k = (await uploadsShown(store)).get(version);
    const f = k && /^[0-9a-f]{64}$/.test(k.hash) ? path.join(o.models, k.hash.slice(0, 2), k.hash, 'model.glb') : null;
    return k && f && fs.existsSync(f) ? { hash: k.hash, file: f } : null;
  };
  let cache: { key: string; js: string; status: unknown } | null = null;
  const made = new Map<string, { status?: number; type: string; body: string | Buffer }>();
  const build = async () => {
    const latest = (await store.latestId())!, rec = await store.record(latest);
    const key = `${rec.snapshot}|${fs.statSync(SC_CATALOGUE).mtimeMs}`;
    if (cache?.key === key) return cache;
    // a unit is drawn on Latest's Nucleus layer: what was made on the last one goes
    made.clear();
    const t0 = performance.now();
    const b = await spacecraftEntries(store);
    const P = { release: b.release, items: b.entries, furniture: b.furniture, not_sent: b.not_sent, closed: b.closed ?? [], gone: b.gone ?? [] };
    const js = `/* SKU Creator V2 over SpaceCraft's release ${b.release.base} (?catalogue=v2, this Mac only): ${b.entries.length} item(s) on price version ${b.release.version} */
(function(){
  var cat = window.HL_CATALOGUE; if(!cat || !cat.items || !window.SC_V2) return;
  var P = ${JSON.stringify(P)};
  P.items.forEach(function(e){ var i = cat.items.findIndex(function(x){ return x.sku_id===e.sku_id; }); if(i>=0) cat.items[i] = e; else cat.items.push(e); });
  cat.furniture = cat.furniture || [];
  P.furniture.forEach(function(e){ e.glb_url = window.SC_V2 + e.glb_path; e.thumb_url = window.SC_V2 + e.thumb_path; var i = cat.furniture.findIndex(function(x){ return x.sku_id===e.sku_id; }); if(i>=0) cat.furniture[i] = e; else cat.furniture.push(e); });
  P.closed.forEach(function(c){ [cat.items, cat.furniture].forEach(function(xs){ xs.forEach(function(x){ if(x.sku_id===c.sku_id){ x.closed = true; x.closed_because = c.why; } }); }); });
  // V2 followed fully (PD, 7 Nov 2026): a canvas unit V2 closed or doesn't hold is in no fresh design (js/hl_catalogue.js),
  // with the family that takes its place, if V2 has one, named where the finder says it is closed
  P.gone.forEach(function(g){ cat.items.forEach(function(x){ if(x.sku_id===g.sku_id){ x.closed = true; x.no_stand_in = true; x.closed_why = g.why; if(g.to) x.closed_because = g.to.code + ', ' + g.to.name; else delete x.closed_because; } }); });
  cat.v2 = P.release;
${CLIENT}
})();
`;
    cache = { key, js, status: { ...b.release, ms: Math.round(performance.now() - t0), entries: [...b.entries, ...b.furniture].map((e) => ({ id: e.id, code: e.code, price: e.price, role: e.role })), not_sent: b.not_sent, gone: b.gone ?? [] } };
    return cache;
  };
  return {
    '/spacecraft/patch.js': async () => ({ type: 'text/javascript; charset=utf-8', body: (await build()).js }),
    '/spacecraft/status': async () => ({ type: 'application/json', body: JSON.stringify((await build()).status) }),
    // a unit placed by rule: its model, as it is drawn in V2 (at Nucleus's thicknesses) in its own shades, fetched when it
    // is placed on the canvas
    // a version never changes, so its model and icon are kept once made (the last 400): SpaceCraft asks for each again on
    // every page it opens
    '/spacecraft/unit': (q: URLSearchParams) => kept(`unit|${q.get('sku')}|${q.get('version')}`, () => unit(q)),
    '/spacecraft/model': async (q: URLSearchParams) => {
      const up = await uploadOf(q.get('version'));
      if (up) return kept(`model|${q.get('sku')}|${q.get('version')}|${up.hash}`, async () => ({ type: 'model/gltf-binary', body: fs.readFileSync(up.file) }));
      return kept(`model|${q.get('sku')}|${q.get('version')}`, () => model(q));
    },
    // which uploaded model a piece shows, if any (the export keys its kept file by it)
    '/spacecraft/model-source': async (q: URLSearchParams) => {
      const up = await uploadOf(q.get('version'));
      return { type: 'application/json', body: JSON.stringify({ upload: up?.hash ?? null }) };
    },
    '/spacecraft/icon': (q: URLSearchParams) => kept(`icon|${q.get('sku')}|${q.get('version')}`, () => icon(q)),
  };
  async function kept(k: string, make: () => Promise<{ status?: number; type: string; body: string | Buffer }>) {
    const had = made.get(k);
    if (had) { made.delete(k); made.set(k, had); return had; }
    const r = await make();
    if (!r.status) { made.set(k, r); while (made.size > 400) made.delete(made.keys().next().value!); }
    return r;
  }
  async function unit(q: URLSearchParams) {
    const it = (await store.items()).get(`${q.get('sku')}|${q.get('version')}`);
    if (!it) return { status: 404, type: 'application/json', body: JSON.stringify({ error: 'no such unit' }) };
    const v = await store.version((await store.latestId())!), ver = it.version as VersionFull, nx = v.policy.nucleus;
    const ir = buildGeometry(nx && ver.generator_key === 'nucleus.module@1' ? nucleusDrawn(ver, {}, await store.vocab(), nx) : ver);
    if (!ir) return { status: 404, type: 'application/json', body: JSON.stringify({ error: 'no model' }) };
    const hex = new Map((baseCatalogue().finish_library ?? []).map((f) => [f.code, f.hex ?? null]));
    const colorFor = (p: Part) => { if (!p.slot) return p.color ?? '#c8ccd1'; const s = ver.slots.find((x) => x.slot_key === p.slot)?.default_shade_code; return (s && hex.get(s)) || '#d8d2c8'; };
    return { type: 'model/gltf-binary', body: Buffer.from(await irToGlb(ir, colorFor, it.code, { originAtBottom: true })) };
  }
  // a piece's model and icon, built from its own geometry, as a furniture entry's glb_url and thumb_url load them
  async function model(q: URLSearchParams) {
    const it = (await store.items()).get(`${q.get('sku')}|${q.get('version')}`);
    const ir = it && buildGeometry(it.version as VersionFull);
    if (!ir) return { status: 404, type: 'application/json', body: JSON.stringify({ error: 'no such model' }) };
    return { type: 'model/gltf-binary', body: Buffer.from(await irToGlb(ir, (p: Part) => p.color ?? '#c8ccd1', it!.code, { originAtBottom: true })) };
  }
  async function icon(q: URLSearchParams) {
    const it = (await store.items()).get(`${q.get('sku')}|${q.get('version')}`);
    const ir = it && buildGeometry(it.version as VersionFull);
    if (!ir) return { status: 404, type: 'application/json', body: JSON.stringify({ error: 'no such model' }) };
    return { type: 'image/svg+xml', body: elevationSvg(ir, { colorFor: (p: Part) => p.color ?? '#c8ccd1', showDims: false }) };
  }
}
