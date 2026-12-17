// Finish styles: which shade goes where in a room's units, so a design can be two-tone the way HomeLane's own
// kitchens, wardrobes and TV units are. A kitchen style colours base, wall, loft and tall units, open shelves and the
// counter; a wardrobe style colours its shutters, a second shutter colour laid out in a pattern (a band, the outer
// doors, top and bottom, blocks, a frame), insert panels (mirror, glass), the loft, open shelves and drawers, and the
// profile; a TV unit style colours the console, the back panel behind the TV, tall and wall cabinets, open shelves
// and boxes, glass display fronts and the profile.
// Each style cites the HomeLane design it is taken from. A colour that the Core Finish Sheet hasn't given a code yet
// is a shade marked as from homelane.com designs (shade.source), code pending.
// A style sets colours only. Handles or Gola, hinged or sliding doors, are the units', chosen from the customer's
// preferences; a style's handles and doors only record what its photo shows, so applying a style never swaps units.

import { MARKET_RATES } from './rates/market-2026-10.js';
import type { RateCard } from './costing.js';
import { rulePrice } from './priceRule.js';

export type StyleRoom = 'kitchen' | 'wardrobe' | 'tv';
export type StyleRole = 'base' | 'wall' | 'loft' | 'tall' | 'accent' | 'counter' | 'shutter' | 'second' | 'insert' | 'profile';
export type StyleHandles = 'handleless' | 'profile' | 'handles';
export type StyleStatus = 'proposed' | 'approved' | 'retired';
/** wardrobes: where the second colour goes */
export type StylePattern = 'plain' | 'outer' | 'band' | 'split' | 'blocks' | 'frame';
export type StyleDoors = 'sliding' | 'hinged' | 'open';
export type StyleColumn = 'base_shade' | 'wall_shade' | 'loft_shade' | 'tall_shade' | 'accent_shade' | 'counter_shade' | 'insert_shade' | 'profile_shade';

/** Shutter finishes a style may use, and the counter's. */
export const SHUTTER_FAMILIES = ['laminate', 'high-gloss', 'acrylic', 'pu', 'membrane', 'veneer'];
export const COUNTER_FAMILIES = ['stone'];
const PANEL_FAMILIES = [...SHUTTER_FAMILIES, 'glass', 'mirror'];

export interface RoleDef {
  role: StyleRole; label: string; column: StyleColumn; required: boolean; falls_back_to?: StyleRole;
  families: string[];
  /** a unit's shutter slot has to offer this finish (kitchen and wardrobe fronts, not the counter or the profile) */
  shutter: boolean;
}
export const ROOM_ROLES: Record<StyleRoom, RoleDef[]> = {
  kitchen: [
    { role: 'base', label: 'Base units', column: 'base_shade', required: true, families: SHUTTER_FAMILIES, shutter: true },
    { role: 'wall', label: 'Wall units', column: 'wall_shade', required: true, families: SHUTTER_FAMILIES, shutter: true },
    { role: 'loft', label: 'Lofts', column: 'loft_shade', required: false, falls_back_to: 'wall', families: SHUTTER_FAMILIES, shutter: true },
    { role: 'tall', label: 'Tall units', column: 'tall_shade', required: false, falls_back_to: 'base', families: SHUTTER_FAMILIES, shutter: true },
    { role: 'accent', label: 'Open shelves and accents', column: 'accent_shade', required: false, families: SHUTTER_FAMILIES, shutter: true },
    { role: 'counter', label: 'Counter', column: 'counter_shade', required: false, families: COUNTER_FAMILIES, shutter: false },
  ],
  wardrobe: [
    { role: 'shutter', label: 'Shutters', column: 'base_shade', required: true, families: PANEL_FAMILIES, shutter: true },
    { role: 'second', label: 'Second colour', column: 'wall_shade', required: false, families: PANEL_FAMILIES, shutter: true },
    { role: 'insert', label: 'Insert panels', column: 'insert_shade', required: false, families: PANEL_FAMILIES, shutter: true },
    { role: 'loft', label: 'Loft', column: 'loft_shade', required: false, falls_back_to: 'shutter', families: PANEL_FAMILIES, shutter: true },
    { role: 'accent', label: 'Open shelves and drawers', column: 'accent_shade', required: false, families: SHUTTER_FAMILIES, shutter: true },
    { role: 'profile', label: 'Profile and frame', column: 'profile_shade', required: false, families: ['metal'], shutter: false },
  ],
  tv: [
    { role: 'base', label: 'Console and drawers', column: 'base_shade', required: true, families: SHUTTER_FAMILIES, shutter: true },
    { role: 'wall', label: 'Back panel', column: 'wall_shade', required: false, families: [...SHUTTER_FAMILIES, 'stone'], shutter: false },
    { role: 'tall', label: 'Tall and wall cabinets', column: 'tall_shade', required: false, falls_back_to: 'base', families: SHUTTER_FAMILIES, shutter: true },
    { role: 'accent', label: 'Open shelves, boxes and top', column: 'accent_shade', required: false, families: SHUTTER_FAMILIES, shutter: false },
    { role: 'insert', label: 'Glass display fronts', column: 'insert_shade', required: false, families: ['glass'], shutter: true },
    { role: 'profile', label: 'Profile and frame', column: 'profile_shade', required: false, families: ['metal'], shutter: false },
  ],
};
/** the kitchen's places (the Kitchen styles page and older callers) */
export const STYLE_ROLES = ROOM_ROLES.kitchen;
export const STYLE_ROOMS: { value: StyleRoom; label: string }[] = [{ value: 'kitchen', label: 'Kitchens' }, { value: 'wardrobe', label: 'Wardrobes' }, { value: 'tv', label: 'TV units' }];
export const STYLE_PATTERNS: { value: StylePattern; label: string }[] = [
  { value: 'plain', label: 'One colour' }, { value: 'outer', label: 'Outer doors in the second colour' },
  { value: 'band', label: 'A band across the middle in the second colour' }, { value: 'split', label: 'Top in the shutter colour, bottom in the second' },
  { value: 'blocks', label: 'Blocks of both colours' }, { value: 'frame', label: 'The second colour frames the shutters' },
];
export const STYLE_HANDLES: { value: StyleHandles; label: string }[] = [
  { value: 'handleless', label: 'Handleless' }, { value: 'profile', label: 'Profile handles' }, { value: 'handles', label: 'Bar handles' },
];
export const STYLE_DOORS: { value: StyleDoors; label: string }[] = [
  { value: 'sliding', label: 'Sliding doors' }, { value: 'hinged', label: 'Hinged doors' }, { value: 'open', label: 'Open (walk-in)' },
];
/** Words a brief can match a style by (SpaceCraft picks from these; customers never pick a finish by name). */
export const STYLE_MOODS = ['white', 'minimal', 'warm', 'wood', 'dark', 'bold', 'rich', 'bright', 'pastel', 'soft', 'blue', 'green',
  'nature', 'industrial', 'classic', 'scandinavian', 'eclectic', 'modern', 'compact', 'kids', 'mirror', 'glass'];

export interface KitchenStyle {
  code: string;
  name: string;
  description: string;
  /** kitchen by default */
  room?: StyleRoom;
  /** kitchen: base units; wardrobe: shutters */
  base_shade: string;
  /** kitchen: wall units; wardrobe: the second colour */
  wall_shade?: string | null;
  loft_shade?: string | null;
  tall_shade?: string | null;
  accent_shade?: string | null;
  counter_shade?: string | null;
  insert_shade?: string | null;
  profile_shade?: string | null;
  /** wardrobes: where the second colour goes */
  pattern?: StylePattern;
  /** what the photo shows, for reference only */
  handles: StyleHandles;
  doors?: StyleDoors | null;
  backsplash?: string | null;
  open_shelves: boolean;
  glass_shelves: boolean;
  moods: string[];
  /** the HomeLane design it is taken from */
  source_title: string;
  source_url: string;
  source_ref?: string | null;
  status?: StyleStatus;
  created_by?: string;
  edited_by?: string[];
  approved_by?: string | null;
  approved_at?: string | null;
  updated_at?: string;
}

export interface StyleShade {
  code: string; finish_code: string; name?: string; preview_hex?: string | null; status?: string; source?: string | null;
  /** its Core Finish Sheet code, and its finish image (a storage key) with the image's size in pixels, where it has them */
  hl_code?: string | null; tex?: string | null; tex_px?: [number, number] | null;
}

export const rolesOf = (s: Pick<KitchenStyle, 'room'>) => ROOM_ROLES[s.room ?? 'kitchen'];

/** The shade a role takes: a kitchen's lofts follow its wall units and tall units its base units, a wardrobe's loft
 *  its shutters, unless the style says. */
export function styleShade(s: KitchenStyle, role: StyleRole): string | null {
  const def = rolesOf(s).find((r) => r.role === role);
  if (!def) return null;
  const own = (s[def.column] as string | null | undefined) ?? null;
  if (own) return own;
  return def.falls_back_to ? styleShade(s, def.falls_back_to) : null;
}

/** What is wrong with a style: an unknown or retired shade, a finish that doesn't belong in its place, a missing source. */
export function styleProblems(s: KitchenStyle, shades: StyleShade[]): string[] {
  const out: string[] = [];
  const by = new Map(shades.map((x) => [x.code, x]));
  for (const r of rolesOf(s)) {
    const code = s[r.column] as string | null | undefined;
    if (!code) { if (r.required) out.push(`${r.label}: no shade`); continue; }
    const sh = by.get(code);
    if (!sh) { out.push(`${r.label}: no shade ${code}`); continue; }
    if (sh.status && sh.status !== 'current') out.push(`${r.label}: ${sh.name ?? code} is ${sh.status}`);
    if (!r.families.includes(sh.finish_code)) out.push(`${r.label}: ${sh.name ?? code} is ${sh.finish_code}, not ${r.families.join(' or ')}`);
  }
  if ((s.room ?? 'kitchen') === 'wardrobe' && s.pattern && s.pattern !== 'plain' && !s.wall_shade) out.push(`The ${s.pattern} layout needs a second colour`);
  if (!/^https?:\/\//.test(s.source_url ?? '')) out.push('No source: cite the HomeLane design it is taken from');
  if (!s.moods?.length) out.push('No moods: a brief has nothing to match it by');
  return out;
}

/** The shutter finishes a style needs that the room's units don't offer on their shutters (e.g. high-gloss, glass or
 *  mirror on units offering laminate, acrylic and PU). */
export function finishesNotOffered(s: KitchenStyle, shades: StyleShade[], offered: string[]): string[] {
  const by = new Map(shades.map((x) => [x.code, x]));
  const need = new Set(rolesOf(s).filter((r) => r.shutter).map((r) => styleShade(s, r.role)).filter((c): c is string => !!c)
    .map((c) => by.get(c)?.finish_code).filter((f): f is string => !!f));
  return [...need].filter((f) => !offered.includes(f));
}

/** A style as SpaceCraft gets it (HL_CATALOGUE.kitchen_styles and wardrobe_styles): each place's shade with its
 *  colour and finish, whether it is glossy and whether its code is pending, the counter's stone, and the design it
 *  comes from. A kitchen style has base, wall, loft, tall, accent and counter; a wardrobe style shutter, second,
 *  insert, loft, accent and profile, and its pattern. */
export interface CanvasShade {
  code: string; name: string; hex: string | null; finish: string; gloss: boolean; code_pending: boolean;
  stone?: 'granite' | 'quartz' | 'marble' | null;
  /** glass and mirror let light through or reflect */
  glass?: boolean; mirror?: boolean;
  /** marble only: a ballpark price, from market sources (marbleBallpark) */
  ballpark?: MarbleBallpark | null;
  /** a wardrobe's glass or mirror insert only: its price by its area and its frame's length (insertRate) */
  rate?: InsertRate | null;
  /** its Core Finish Sheet code, and its finish image: where the image is (SKU Creator's storage key; the export makes it a
   *  path in SpaceCraft's data) and how wide a piece of the finish it shows, mm (texMm: a sheet's 1220 mm when the
   *  image is a 1 : 2 sheet, else 600 mm: the images don't say, so it is our assumption) */
  hl_code?: string | null; tex?: string | null; tex_mm?: number;
}
export type CanvasStyle = {
  id: string; room: StyleRoom; code: string; name: string; description: string; moods: string[]; backsplash: string | null;
  open_shelves: boolean; glass_shelves: boolean; pattern?: StylePattern;
  source: { title: string; url: string; ref: string | null }; updated_at: string | null;
} & Partial<Record<StyleRole, CanvasShade | null>>;

/** how wide a piece of the finish a finish image shows, mm: HomeLane's laminate images are a whole sheet (1 : 2, so 1220 mm
 *  wide); any other is taken as 600 mm. The images carry no scale, so this is an assumption, not a fact. */
export function texMm(px?: [number, number] | null): number {
  if (!px || !px[0] || !px[1]) return 600;
  const r = px[0] / px[1];
  return r > 0.45 && r < 0.55 ? 1220 : 600;
}

/** A wardrobe insert's price (PD, 6 Nov 2026: "mirrors and glass should be priced absolutely"). The insert is fixed onto
 *  its door inside a 15 mm aluminium profile frame (the door stays a whole laminate door behind it), so it is priced on
 *  top of the unit: by its area, the rate card's glass or mirror with 10% for cutting, and by its frame's length, the
 *  aluminium profile, each at the price rule (modular: cost x the class markup, incl GST). The person placing it prices
 *  each insert at its size on its door; null for an insert that is not glass or mirror (a laminate panel is a face). */
export interface InsertRate { per_sqft: number; frame_per_m: number; cost_per_sqft: number; frame_cost_per_m: number; glass: string; rate_keys: string[]; basis: string }
export function insertRate(finish: string, name: string, card: RateCard): InsertRate | null {
  if (finish !== 'glass' && finish !== 'mirror') return null;
  const key = finish === 'mirror' ? 'mirror' : /lacquer/i.test(name) ? 'glass-lacquered' : /frost/i.test(name) ? 'glass-frosted' : 'glass';
  const g = card.finishes[key], fr = card.hardware.alu_profile_m;
  if (!g || !fr) return null;
  const cost = Math.round(g.typical * 1.1 * 100) / 100, frame = fr.typical;
  const at = (amount: number, label: string, unit: string, source: string) => rulePrice({ class: 'modular', basis: 'made', gaps: [], lines: [{ label, qty: 1, unit, rate: amount, amount, class: 'modular', source }] }, card).price;
  const per_sqft = at(cost, g.label, 'sq ft', `finishes.${key}`), frame_per_m = at(frame, fr.label, 'm', 'hardware.alu_profile_m');
  if (per_sqft == null || frame_per_m == null) return null;
  return { per_sqft, frame_per_m, cost_per_sqft: cost, frame_cost_per_m: frame, glass: g.label, rate_keys: [`finishes.${key}`, 'hardware.alu_profile_m'],
    basis: `${g.label} at ₹${g.typical} a sq ft with 10% for cutting, and its 15 mm frame in ${fr.label.toLowerCase()} at ₹${frame} a metre (rate card, typical), each at the price rule's woodwork markup. Fixed onto a laminate door, priced on top of the unit.` };
}

export function canvasStyle(s: KitchenStyle, shades: Record<string, StyleShade | undefined>, card?: RateCard): CanvasStyle {
  const room = s.room ?? 'kitchen';
  const place = (code: string | null, role?: StyleRole): CanvasShade | null => {
    const x = code ? shades[code] : undefined;
    if (!x) return null;
    const n = `${x.code} ${x.name ?? ''}`;
    return {
      code: x.code, name: x.name ?? x.code, hex: x.preview_hex ?? null, finish: x.finish_code,
      gloss: ['high-gloss', 'acrylic', 'glass', 'mirror'].includes(x.finish_code), code_pending: !!x.source,
      ...(x.hl_code ? { hl_code: x.hl_code } : {}),
      ...(x.tex ? { tex: x.tex, tex_mm: texMm(x.tex_px) } : {}),
      ...(x.finish_code === 'glass' ? { glass: true } : x.finish_code === 'mirror' ? { mirror: true } : {}),
      ...(x.finish_code === 'stone' ? { stone: /granite/i.test(n) ? 'granite' : /quartz/i.test(n) ? 'quartz' : /marble/i.test(n) ? 'marble' : null } : {}),
      ...(/marble/i.test(n) && x.finish_code === 'stone' ? { ballpark: marbleBallpark(/black|nero/i.test(n) ? 'black' : 'white') } : {}),
      ...(card && room === 'wardrobe' && role === 'insert' && (x.finish_code === 'glass' || x.finish_code === 'mirror') ? { rate: insertRate(x.finish_code, n, card) } : {}),
    };
  };
  return {
    id: `${({ kitchen: 'ks', wardrobe: 'ws', tv: 'ts' } as const)[room]}_${s.code.replace(/-/g, '_')}`, room, code: s.code, name: s.name, description: s.description, moods: s.moods,
    backsplash: room === 'kitchen' ? s.backsplash ?? null : null, open_shelves: s.open_shelves, glass_shelves: s.glass_shelves,
    ...(room === 'wardrobe' ? { pattern: s.pattern ?? 'plain' } : {}),
    ...Object.fromEntries(rolesOf(s).map((r) => [r.role, place(styleShade(s, r.role), r.role)])),
    source: { title: s.source_title, url: s.source_url, ref: s.source_ref ?? null }, updated_at: s.updated_at ?? null,
  };
}

// ------------------------------------------------------------------ marble, ballpark
/** SpaceCraft's counter top line: a running foot from HomeLane quotes (prototype-3 js/hl_catalogue.js),
 *  for a black granite counter. */
export const COUNTER_LINE_PER_RFT = 0; // value removed for the public copy
export interface Band { low: number; typical: number; high: number }
export interface MarbleBallpark { counter_per_rft: Band; wall_per_sqft: Band; basis: string; sources: string[] }

const r10 = (n: number) => Math.round(n / 10) * 10;
/** Ballpark marble prices for a kitchen, from market rates (MARKET_RATES.stone): a counter, per running foot, is the
 *  counter line scaled by the marble's slab price against black granite's; marble on a wall (a backsplash, a feature
 *  wall), per sq ft installed, is the slab at 1.6 to 2.1 times (Studio Matrx: installed Indian marble). Not HomeLane
 *  rate-card prices. */
export function marbleBallpark(kind: 'white' | 'black'): MarbleBallpark {
  const m = MARKET_RATES.stone![kind === 'black' ? 'marble-black' : 'marble-white'], g = MARKET_RATES.stone!['granite-black'];
  const counter = (slab: number) => r10((COUNTER_LINE_PER_RFT * slab) / g.typical);
  return {
    counter_per_rft: { low: counter(m.low), typical: counter(m.typical), high: counter(m.high) },
    wall_per_sqft: { low: r10(m.low * 1.6), typical: r10(m.typical * 1.85), high: r10(m.high * 2.1) },
    basis: `Ballpark from market sources, not HomeLane rate-card prices. ${m.label}: ₹${m.low}-${m.high}/sq ft, typically ₹${m.typical}, against black granite at ₹${g.typical}. `
      + `Counter: the ₹${COUNTER_LINE_PER_RFT}/running ft counter line scaled by the slab price. Wall: the slab at 1.6-2.1 times installed (laying, polishing, sealing, wastage).`,
    sources: [...new Set([...m.sources, ...g.sources])],
  };
}
