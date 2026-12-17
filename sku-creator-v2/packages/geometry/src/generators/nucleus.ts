// Any module from the design platform's own definition (the Nucleus export):
// the carcass from its construction type and flags, the fronts from the size
// formulas Nucleus uses ("(W/2)-2", "H-25"), handles placed per the 2025
// handle-position rules. Every board carries a cut spec, so the cut list and
// drilling come with it. Where the definition is silent (board thickness,
// shelf count) typical Spacecraft-Pro construction is used and said so.

import { doorKg, hingeLayout, hingesFor } from '../drilling.js';
import { evalFormula, formulaNames } from '../formula.js';
import { boxFrom, cylinder, extrude, fitToSheet, measure, mmToFt, partExtent, splitLongPanels, sqmmToSqft, type CutSpec, type Part } from '../ir.js';
import { boardProfile, type JaaliMotif } from '../profiles.js';
import { HL_SPEC, maxShelfSpan, shelfUse } from '../standards.js';
import { choice, n, num, s, type GeneratorDef, type GeneratorOutput } from './types.js';

export interface ModuleFront {
  /** e.g. "Plain Shutter Left", "1st Drawer Facia", "Infill Glass" */
  name: string;
  /** Nucleus front type code, e.g. PS, DF, APS, INF-G, FL */
  type: string;
  /** size and position formulas in W, H, D (and T, F, S); x from the left, z from the bottom, y = "-D" on the front face */
  w: string; h: string; x: string; y: string; z: string;
}

export interface ModuleSpec {
  source: 'nucleus';
  /** Nucleus cabinet id (CSubTID) */
  id: number;
  code: string;
  name: string;
  module_class: string;
  construction: string;
  front_combo: string;
  flags: {
    wall: boolean; tall: boolean; base: boolean; gola: boolean; suspended: boolean;
    alu_frame: boolean; legs: boolean; corner: boolean; countertop: boolean; no_hinge_holes: boolean;
  };
  skirt_mm: number | null;
  fronts: ModuleFront[];
  /** date of the export this came from */
  exported?: string;
  /** its fronts' board thickness, mm, as Nucleus's bill cuts them at a setting (their core's): set only when it is
   *  drawn as Nucleus cuts it (engine nucleusDrawn), 18 otherwise */
  front_mm?: number;
  /** a kitchen base unit made for another room (a sideboard, a TV console): it closes with its own counter top
   *  in the shutter finish instead of standing open under the kitchen counter */
  own_top?: boolean;
  /** Nucleus's construction rows (N4, 6 Nov 2026): with them, the carcass, back and shelves are these panels; a
   *  "symbol" row is a shaped panel (a Gola side, an L corner's top), cut from its full size */
  panels?: ModulePanel[];
  /** Nucleus's hardware for it (N9, 6 Nov 2026): its construction's kit and its front combination's parts, each with its
   *  quantity or a formula in W, H, D, T, F and S; the hinges, handle and legs a configuration chooses are apart */
  kit?: ModuleKitPart[];
  /** the drawer systems it offers (Nucleus's accessories), one priced behind each drawer front (nx.price.drawer) */
  drawers?: number[];
  /** false: its rows price it as Nucleus does, but V2 keeps its own construction, which V2's standards pass and the
   *  rows' would not (nx.construction.rows) */
  build_rows?: boolean;
  /** the Nucleus product it is priced under until a placement names another (nx.price.product) */
  product?: number | null;
  /** a wardrobe's internals: each section's internal set (the plainest that fits until another is chosen, nx.internals) */
  internals?: ModuleInternals[];
  /** the internal sets Nucleus offers it, by section, to choose from */
  internal_options?: { set: number; name: string; section: string }[];
}

/** A part of a module's Nucleus kit: Nucleus's hardware id, V2's master for it, and how many. */
export interface ModuleKitPart {
  part: number; code: string | null; name: string; qty: number; formula?: string | null; from: 'construction' | 'fronts';
  /** Nucleus's placeholder for a part it doesn't price (a ₹0.01 drawer runner): the module has no Nucleus price */
  placeholder?: boolean;
}

/** A Nucleus construction row: a panel's size and place as formulas in W, H, D, T, F and S. Its place is measured from
 *  the carcass's back left bottom corner: x to the right, z up, y towards the front as a negative number. */
export interface ModulePanel {
  name: string; type: string; thickness: number;
  w: string; h: string; d: string; x: string; y: string; z: string;
  leg?: boolean; symbol?: boolean; shutter_finish?: boolean; internal?: boolean;
  /** the core material the row names for itself (Nucleus's id), when not the carcass board */
  core?: number | null;
  /** the wardrobe section it belongs to (Left, Mid, Right), where Nucleus names one */
  section?: string | null;
}

/** A wardrobe section's internal set from Nucleus (its wardrobe internal sets): its panel rows and hardware, in the
 *  section's own width */
export interface ModuleInternals { section: string; set: number; name: string; rows: ModulePanel[]; kit: ModuleKitPart[] }

/** A wardrobe section's place and width: the span its own rows take along the width at a size; a module whose rows
 *  name no such section is one section as wide as itself (nx.internals.section). */
export function sectionOf(rows: { w: string; x?: string; section?: string | null; leg?: boolean }[], section: string, vars: Record<string, number>): { x0: number; w: number } {
  const mine = rows.filter((r) => !r.leg && (r.section === section || (section === 'Mid' && !r.section)) && r.x != null);
  let lo = Infinity, hi = -Infinity;
  for (const r of mine) {
    const x = String(r.x).trim() === '' ? 0 : evalFormula(String(r.x), vars as never), w = String(r.w).trim() === '' ? 0 : evalFormula(r.w, vars as never);
    if (!Number.isFinite(x) || !Number.isFinite(w)) continue;
    lo = Math.min(lo, x); hi = Math.max(hi, x + w);
  }
  return Number.isFinite(lo) && hi > lo ? { x0: lo, w: hi - lo } : { x0: 0, w: vars.W };
}

/** The panels of a module's Nucleus rows at a size, as parts: its own board's thickness on its thinnest side, the
 *  front edge banded where it reaches the front, shelves inside a fronted unit hidden as V2 hides its own. */
export function rowParts(rows: ModulePanel[], vars: Record<string, number>, y0: number, fronted: boolean, at?: { x0: number; W: number },
  /** an L corner: its return arm runs to xn from the wall side, its main arm's front is at D; nothing is inside x > xn, z > D */
  corner?: { xn: number; D: number }): { parts: Part[]; skipped: string[] } {
  const parts: Part[] = [], skipped: string[] = [];
  const { W, D } = vars;
  // a section's rows (a wardrobe's internals) sit at the section's place in the whole module's width
  const left = at ? -at.W / 2 + at.x0 : -W / 2;
  for (const r of rows) {
    if (r.leg) continue;
    const v = [r.w, r.h, r.d, r.x, r.y, r.z].map((f) => (String(f ?? '').trim() === '' ? 0 : evalFormula(f, vars)));
    if (v.some((x) => !Number.isFinite(x)) || v[0] <= 0 || v[1] <= 0 || v[2] <= 0) { skipped.push(r.name); continue; }
    let [w, h, d] = v;
    const [x, y, z] = [v[3], v[4], v[5]];
    // its board's own thickness on its thinnest side (a 9 mm back whose row says T)
    const thin = w <= h && w <= d ? 'x' : h <= d ? 'y' : 'z';
    if (r.thickness > 0) { if (thin === 'x') w = r.thickness; else if (thin === 'y') h = r.thickness; else d = r.thickness; }
    const z0 = -y, front = z0 + d >= D - 1;
    const kind = `${r.name} ${r.type}`.toLowerCase();
    const group: CutSpec['group'] = /back/.test(kind) && r.thickness > 0 && r.thickness < 18 ? 'back' : /shelf/.test(kind) ? 'shelf' : /drawer/.test(kind) ? 'drawer' : 'carcass';
    const band: CutSpec['band'] | undefined = front && group !== 'back' ? (thin === 'x' ? { y: 1 } : thin === 'y' ? { x: 1 } : undefined) : undefined;
    const inside = fronted && (r.internal || /shelf|partition/.test(kind));
    // an L corner's top, bottom or shelf (Nucleus cuts it from its full size, a "symbol", and shapes it): one board drawn
    // as its two arms, the notch at the inner corner open (Spacecraft Max v3, 8 Nov 2026: boards stuck out into the
    // corner of every L kitchen); its box stays the blank it is cut from, so the cut list and the drilling are as before
    const px0 = left + x, px1 = px0 + w, pz1 = z0 + d;
    if (corner && thin === 'y' && px0 < corner.xn - 1 && px1 > corner.xn + 1 && z0 < corner.D - 1 && pz1 > corner.D + 1) {
      const cx = (px0 + px1) / 2, cz = (z0 + pz1) / 2;
      const outer = ([[px0, z0], [px1, z0], [px1, corner.D], [corner.xn, corner.D], [corner.xn, pz1], [px0, pz1]] as [number, number][]).map(([a, b]) => [a - cx, b - cz] as [number, number]);
      parts.push(extrude({ outer }, [w, h, d], [cx, y0 + z + h / 2, cz], { axis: 'y', slot: r.shutter_finish ? 'shutter' : 'carcass', ...(inside ? { hidden: true, noPlan: true } : {}), ...cut(`${r.name}${r.symbol ? ' (shaped)' : ''}`, group, band) }));
      continue;
    }
    // a "symbol" in Nucleus is a shaped panel (a Gola side with its channel cut out, an L corner's top), cut from its full size
    parts.push(boxFrom(left + x, y0 + z, z0, w, h, d, { slot: r.shutter_finish ? 'shutter' : 'carcass', ...(inside ? { hidden: true, noPlan: true } : {}), ...cut(r.symbol ? `${r.name} (shaped)` : r.name, group, band) }));
  }
  return { parts, skipped };
}

const FT_STD = 18;      // front thickness, where the module's spec names none
const BACK = 8;
const RIPPER = 100;
const GOLA_C = 22;      // channel depth behind the front
const METAL = '#b9bec6';
const DARK = '#2b2d33';
const GLASS = '#d4e8e2';   // clear float glass: faint green
/** visible face of a door frame: Hettich regular and sleek aluminium profiles (AL Profile Designs CID); wooden frames are not stated */
const FRAME_MM = { alu: 45, sleek: 19, wood: 70 } as const;
type FrameKind = keyof typeof FRAME_MM;
const PANE = 5;         // glass in profile doors: 4 or 5 mm (AL Profile Designs CID)

const cut = (name: string, group: CutSpec['group'], band?: CutSpec['band'], grain?: CutSpec['grain'], more: Partial<CutSpec> = {}): { cut: CutSpec } =>
  ({ cut: { name, group, ...(band ? { band } : {}), ...(grain ? { grain } : {}), ...more } });

type Kind = 'shutter' | 'drawer' | 'flap' | 'pullout' | 'filler' | 'panel' | 'infill' | 'top';

/** A front's width and height. The library gives a top filler (Loft Top Filler, Vanity Top Filler) by its cut
 *  size, grain first (w "H", h "W"): it lies along the module's width, as high as the module. */
export function frontSize(f: ModuleFront, vars: Record<string, number>): [number, number] {
  const w = evalFormula(f.w, vars), h = evalFormula(f.h, vars);
  return /top filler/i.test(f.name) && f.w.trim() === 'H' && f.h.trim() === 'W' ? [h, w] : [w, h];
}

/** What a front row is, from its Nucleus name and type code. A "top" is a board laid flat over the
 *  carcass (an inbuilt counter top), not a front; a flap-down shutter (shoe racks) opens from its top. */
export function classifyFront(f: ModuleFront): { kind: Kind; hinge: 'left' | 'right' | 'auto' | null; glass: boolean; lacquered: boolean; framed: boolean; wood: boolean; push: boolean; alu: boolean; flapDown: boolean; sliding: boolean } {
  const name = f.name.toLowerCase(), type = f.type.toUpperCase();
  const flapDown = /flap ?down/.test(name);
  const glass = /glass/.test(name) || type === 'INF-G';
  // lacquered glass is painted on the back: opaque and glossy, not see-through
  const lacquered = /lacquer/.test(name);
  const framed = /\bframe\b/.test(name);
  const wood = type === 'INF-W';
  const push = /push to open|push open|\bpto\b/.test(name) || /^(PO|WFPO|APLUPO|POGS|POLGS|POLPS|POMPS|POPS)/.test(type);
  // AP* codes are the aluminium profile family, whatever the row is called ("Plain shutter Right", type APS)
  const alu = /alumin/.test(name) || /^AP/.test(type) || /^(AS|GAS|LAS|DLAS|FDAS)$/.test(type);
  let kind: Kind;
  if (/counter ?top/.test(name) || type.startsWith('INCT')) kind = 'top';
  else if (type.startsWith('INF')) kind = 'infill';
  else if (/filler/.test(name) || /^(FL|AFL|FLO|SMFL|GPRSMFL)$/.test(type)) kind = 'filler';
  else if (/panel|dummy|jaali|jalli|jali|ladder/.test(name) && !/shutter/.test(name)) kind = 'panel';
  else if (/drawer|facia|fascia/.test(name) || /DF$/.test(type)) kind = 'drawer';
  else if (/lift ?up|lift-up|flap/.test(name)) kind = 'flap';
  else if (/pull ?out/.test(name)) kind = 'pullout';
  else kind = 'shutter';
  // a sliding shutter runs on a track, not on hinges (a sliding-folding one folds on hinges); 19 Oct 2026, the hinge
  // standard (rules/standards.ts) found sliding wardrobes drilled and costed for 4 or 5 hinges a door
  const sliding = /\bslid(ing|er)\b/.test(name) && !/fold/.test(name);
  const hinge = kind === 'shutter' && !sliding ? (/\bleft\b/.test(name) ? 'left' : /\bright\b/.test(name) ? 'right' : 'auto') : null;
  return { kind, hinge, glass, lacquered, framed, wood, push, alu, flapDown, sliding };
}

const KITCHEN_BASE = /^kitchen( gola| gprofile| gola glass)? base modules$/i;
export type CounterTop = 'kitchen' | 'vanity' | 'board';
type TopSpec = Pick<ModuleSpec, 'module_class' | 'construction' | 'name' | 'fronts' | 'flags' | 'own_top'> & { panels?: Pick<ModulePanel, 'name' | 'type'>[] };
/**
 * Units built with rippers instead of a top panel, and the counter top that closes them: kitchen base units
 * under the kitchen counter (Floor Standing Kitchen CID V4: "top ripper"), vanity units under a 20 mm granite
 * top with a counter-mount basin (Suspended Vanity CID, New Suspended Vanity Modules 2025), TV units under a
 * counter top in the shutter finish (Entertainment Unit CID V4). Everything else has its own top panel.
 * Null when the unit closes its own top (a top panel, or an inbuilt counter top row in its fronts).
 */
export function rippersUnder(spec: TopSpec): { top: CounterTop; basin: 'sink' | 'counter-mount' | null } | null {
  const cls = (spec.module_class ?? '').trim(), c = `${spec.construction ?? ''} ${spec.name ?? ''}`.toLowerCase();
  if (spec.flags?.wall || spec.flags?.tall || (spec.fronts ?? []).some((f) => classifyFront(f).kind === 'top')) return null;
  // the construction type says what it is (a vanity base's name can mention the sink the counter takes)
  const sink = /\bsink\b/i.test(spec.construction || spec.name || '');
  if (KITCHEN_BASE.test(cls)) return { top: 'kitchen', basin: sink ? 'sink' : null };
  if (/vanity/i.test(cls) && !/wall/i.test(cls) && /suspended|base|floor/i.test(`${cls} ${c}`)) return { top: 'vanity', basin: sink ? 'counter-mount' : null };
  if (/^other (base|suspended) modules$/i.test(cls) && !/shoe|study|puja|pooja|pantheon|foyer/.test(c)) return { top: 'board', basin: null };
  // a box Nucleus builds with no top at all (PD, 15 Nov 2026: "the wooden tops are mostly calibrated and produced
  // separately"): a standing unit with its two sides and its fronts and no top or ripper row (the HL Junior side tables,
  // HLJ-ST1DR and ALICE-ST, and toy units) takes a top in its shutter finish, as a TV unit does
  if (openTopped(spec)) return { top: 'board', basin: null };
  return null;
}
/** A standing box Nucleus builds with no top: its rows have two sides and no top or ripper, and it has fronts. */
export function openTopped(spec: TopSpec): boolean {
  const rows = spec.panels ?? [];
  if (!rows.length || spec.flags?.wall || spec.flags?.tall || !(spec.fronts ?? []).length) return false;
  const said = rows.map((r) => `${r.type ?? ''} ${r.name ?? ''}`.toLowerCase());
  if (said.some((t) => /\btop\b|ripper/.test(t))) return false;
  return said.filter((t) => /\bside\b/.test(t) && !/drawer/.test(t)).length >= 2;
}
/** The counter top the room lays over the unit: only kitchen base units, under the kitchen counter over the run. */
export function counterTopOf(spec: TopSpec) { const t = rippersUnder(spec); return t && t.top === 'kitchen' && !spec.own_top ? t : null; }
/** Only a kitchen unit waits for a counter laid over it; a TV unit or vanity carries its own top on its rippers:
 *  18 mm in the shutter finish (Entertainment Unit CID V4), or a 20 mm granite top 40 mm past the shutters
 *  with a counter-mount basin and its tap on a sink unit (Suspended Vanity CID). A kitchen base unit made for
 *  another room (own_top) closes like a TV unit, with its own counter top in the shutter finish. */
export function ownTopOf(spec: TopSpec): { top: CounterTop; basin: 'sink' | 'counter-mount' | null } | null {
  const t = rippersUnder(spec);
  if (!t) return null;
  if (t.top !== 'kitchen') return t;
  return spec.own_top ? { top: 'board', basin: null } : null;
}
export const VANITY_TOP_MM = 20, VANITY_OVERHANG_MM = 40;

/** The frame a front is built as, if any: aluminium profile, sleek profile for lacquered glass, or a wooden frame round glass. */
function frameKind(c: ReturnType<typeof classifyFront>): FrameKind | null {
  if (c.kind === 'infill' || c.kind === 'filler' || c.kind === 'panel' || c.kind === 'top') return null;
  if (c.lacquered) return 'sleek';
  if (c.alu) return 'alu';
  if (c.glass || c.framed) return 'wood';
  return null;
}

const posKey = (f: ModuleFront) => [f.w, f.h, f.x, f.y, f.z].map((v) => v.replace(/\s/g, '')).join('|');

/**
 * Some combos list alternative fronts at one position (dual lift-ups: aluminium, glass,
 * lacquered glass or plain). Keep the one the module's name asks for.
 */
export function chooseAlternatives(spec: Pick<ModuleSpec, 'name' | 'code' | 'fronts'>): { fronts: ModuleFront[]; note: string | null } {
  const want = `${spec.name} ${spec.code}`.toLowerCase();
  const wanted = /lacquer/.test(want) ? 'lacquered' : /glass/.test(want) ? 'glass' : /alu|alumin/.test(want) ? 'alu' : 'plain';
  const cat = (c: ReturnType<typeof classifyFront>) => (c.lacquered ? 'lacquered' : c.alu ? 'alu' : c.glass ? 'glass' : 'plain');
  const groups = new Map<string, ModuleFront[]>();
  for (const f of spec.fronts) {
    const c = classifyFront(f);
    const placed = !(f.x === '0' && f.y === '0' && f.z === '0');
    const k = c.kind === 'infill' || !placed ? `#${groups.size}` : posKey(f);
    groups.set(k, [...(groups.get(k) ?? []), f]);
  }
  const dropped: string[] = [];
  const kept = [...groups.values()].map((g) => {
    if (g.length === 1) return g[0];
    const pick = g.find((f) => cat(classifyFront(f)) === wanted) ?? g.find((f) => cat(classifyFront(f)) === 'plain') ?? g[0];
    dropped.push(...g.filter((f) => f !== pick).map((f) => f.name));
    return pick;
  });
  const fronts = spec.fronts.filter((f) => kept.includes(f));
  const real = dropped.filter((n) => !/no shutter/i.test(n));
  return { fronts, note: real.length ? `The combo lists other fronts at the same place (${real.join(', ')}); drawn: the ${wanted === 'plain' ? 'plain' : wanted} one${kept.length > 1 ? 's' : ''}.` : null };
}

interface Rect {
  x0: number; y0: number; w: number; h: number; f: ModuleFront; c: ReturnType<typeof classifyFront>; hinge?: 'left' | 'right';
  /** depth of the front's back face: D (on the carcass), less for an inset front ("-D+18"), more for one set forward ("-D-T") */
  zb: number;
  frame?: number; kindOfFrame?: FrameKind; pane?: boolean;
  /** L corners: a door on the return arm faces +x and runs back along z from z0 */
  side?: { x: number; z0: number };
}

/** Hinge count and handle checks are rules elsewhere; this only places parts. */
/**
 * A decorative wall panel: one finished 18 mm board in the shutter finish, with its design drawn on
 * the face (Linea grooves, Floret grid with rosettes, Ovalis rounded insets, Salvis frame). The
 * pattern follows the design name; the PU wall paneling CID has the exact grooves.
 */
function wallPanel(spec: ModuleSpec, W: number, H: number, D: number, notes: string[]): GeneratorOutput {
  const name = `${spec.name} ${spec.construction}`.toLowerCase();
  const y0 = 600, t = Math.min(D, 18), parts: Part[] = [];
  parts.push(boxFrom(-W / 2, y0, 0, W, H, t, { slot: 'shutter', finish: 'satin', ...cut(spec.name.replace(/\/.*$/, '').trim(), 'front', { x: 2, y: 2 }, 'y') }));
  const vertical = /vertical/.test(name) || (!/horizontal/.test(name) && H > W);
  const groove = (x: number, y: number, w: number, h: number) => parts.push(boxFrom(x, y0 + y, t, w, h, 1.5, { color: '#2e2b28', finish: 'matte' }));
  const raised = (x: number, y: number, w: number, h: number, r = 0) => parts.push(boxFrom(x, y0 + y, t, w, h, 8, { slot: 'shutter', finish: 'satin', ...(r ? { radius: r } : {}) }));
  const m = 40;
  if (/linea/.test(name)) {
    const pitch = 100, L = vertical ? W : H;
    for (let a = pitch; a < L - pitch / 2; a += pitch) vertical ? groove(-W / 2 + a - 4, m, 8, H - 2 * m) : groove(-W / 2 + m, a - 4, W - 2 * m, 8);
  } else if (/floret/.test(name)) {
    const g = 300;
    for (let x = g; x < W - g / 2; x += g) groove(-W / 2 + x - 3, m, 6, H - 2 * m);
    for (let y = g; y < H - g / 2; y += g) groove(-W / 2 + m, y - 3, W - 2 * m, 6);
    for (let x = g; x < W - g / 2; x += g) for (let y = g; y < H - g / 2; y += g)
      parts.push(cylinder(70, 8, [-W / 2 + x, y0 + y, t + 4], { slot: 'shutter', finish: 'satin', axis: 'z' }));
  } else if (/ovalis/.test(name)) {
    const pill = 180, gap = 60, L = vertical ? W : H, n = Math.max(1, Math.floor((L - 2 * m + gap) / (pill + gap))), span = n * (pill + gap) - gap;
    for (let i = 0; i < n; i++) {
      const a = (L - span) / 2 + i * (pill + gap);
      vertical ? raised(-W / 2 + a, m * 2, pill, H - 4 * m, pill / 2) : raised(-W / 2 + m * 2, a, W - 4 * m, pill, pill / 2);
    }
  } else if (/salvis/.test(name)) {
    const f = 60;
    raised(-W / 2, 0, W, f); raised(-W / 2, H - f, W, f); raised(-W / 2, f, f, H - 2 * f); raised(W / 2 - f, f, f, H - 2 * f);
    for (let k = 1; k < 3; k++) groove(-W / 2 + f + 20, (H * k) / 3 - 3, W - 2 * f - 40, 6);
  }
  notes.unshift(`${spec.code}: ${spec.name}. From the module library (Nucleus${spec.exported ? `, exported ${spec.exported}` : ''}).`);
  notes.push(`Wall panel, previewed with its bottom ${y0} mm up; fixed on reapers to a solid wall. The pattern follows the design name; the PU wall paneling CID has the exact grooves.`);
  const all = measure(parts);
  return { parts, bounds: { w: W, h: H, d: all.d }, metrics: { units: 1, area_sqft: sqmmToSqft(W * H), front_sqft: sqmmToSqft(W * H) }, notes };
}

/**
 * A Shoji jaali screen (Shoji Jaali CID V3): a rubber wood frame fixed to the floor and the ceiling at all four
 * corners by metal L-clamps, holding the jaali panel the module's front names (W-100 wide, 1800 to 2400 high); the
 * frame's top is adjusted to the room height above the jaali. Frame and jaali take different, fixed finishes: the
 * frame is drawn in the dark-stained rubber wood of the CID's photos, the jaali in the shutter finish. The CID shows
 * each pattern only as a photo, so the cut is a likeness by design name (Clover, Diamond, Box it up, Zig Zag, ...).
 */
const SHOJI = { frame: 50, rail: 50, board: 12, wood: '#5b3a29' };
const SHOJI_MOTIF: [RegExp, JaaliMotif, number][] = [
  [/clover/, 'quatrefoil', 150], [/diamond|daimond/, 'diamond', 170], [/box/, 'lattice', 140], [/zig ?zag|triang/, 'diamond', 120],
  [/star/, 'sun', 130], [/shiism|abstract/, 'circles', 120], [/classic/, 'quatrefoil', 200],
];
function shojiJaali(spec: ModuleSpec, W: number, H: number, D: number, notes: string[]): GeneratorOutput {
  const S = SHOJI, parts: Part[] = [];
  const front = spec.fronts[0];
  const name = `${spec.name} ${front?.name ?? ''}`.toLowerCase();
  const [, motif, cell] = SHOJI_MOTIF.find(([re]) => re.test(name)) ?? [null, 'lattice' as JaaliMotif, 150];
  const vars = { W, H, D, T: 18, F: 100, S: 0 };
  const jw = Math.min(W - 2 * S.frame, front ? evalFormula(front.w, vars) : W - 100);
  // the jaali stands on the bottom rail with a rail over it; it is 1800 to 2400 high, the frame making up the rest
  const jhStated = front ? evalFormula(front.h, vars) : 2100;
  const jh = Math.max(600, Math.min(Number.isFinite(jhStated) ? jhStated : 2100, H - 3 * S.rail));
  const wood = { color: S.wood, finish: 'satin' as const };
  const stick = (name: string) => cut(`Rubber wood frame, ${name}, ${S.frame} x ${D}`, 'profile');
  parts.push(
    boxFrom(-W / 2, 0, 0, S.frame, H, D, { ...wood, ...stick('post') }),
    boxFrom(W / 2 - S.frame, 0, 0, S.frame, H, D, { ...wood, ...stick('post') }),
    boxFrom(-W / 2 + S.frame, 0, 0, W - 2 * S.frame, S.rail, D, { ...wood, ...stick('bottom rail') }),
    boxFrom(-W / 2 + S.frame, S.rail + jh, 0, W - 2 * S.frame, S.rail, D, { ...wood, ...stick('rail over the jaali') }),
  );
  // the top rail meets the ceiling; it is the part adjusted on site (frames for 2100-2400, 2400-2700, 2700-3050)
  if (H - (2 * S.rail + jh) >= 2 * S.rail) parts.push(boxFrom(-W / 2 + S.frame, H - S.rail, 0, W - 2 * S.frame, S.rail, D, { ...wood, ...stick('top rail') }));
  const profile = boardProfile(jw, jh, { pattern: { motif, cell, border: 45 } });
  parts.push(extrude(profile, [jw, jh, S.board], [0, S.rail + jh / 2, D / 2], {
    slot: 'shutter', finish: 'satin', of: front?.name, ...cut(`${front?.name ?? 'Shoji jaali'} (jaali panel, CNC cut)`, 'front', undefined, 'y'),
  }));
  // the metal L-clamps at the four corners
  for (const x of [-W / 2 + S.frame / 2, W / 2 - S.frame / 2]) for (const y of [0, H - 3])
    parts.push(boxFrom(x - 15, y, D / 2 - 15, 30, 3, 30, { color: METAL, finish: 'metal', ...cut('Metal L-clamp (floor and ceiling)', 'hardware') }));
  notes.unshift(`${spec.code}: ${spec.name}. From the module library (Nucleus${spec.exported ? `, exported ${spec.exported}` : ''}).`);
  notes.push(`Shoji jaali (CID V3): a rubber wood frame fixed to the floor and the ceiling at all four corners with metal L-clamps, so it cannot go under an existing false ceiling; the ${Math.round(jw)} x ${Math.round(jh)} jaali sits on the bottom rail and the top frame is adjusted to the room height.`,
    `The ${motif} cut is a likeness of the pattern in the CID photo; the jaali's thickness is not stated, drawn ${S.board} mm. Frame and jaali finishes are fixed options.`);
  const all = measure(parts);
  return { parts, bounds: { w: W, h: H, d: all.d }, metrics: { units: 1, length_rft: mmToFt(W), area_sqft: sqmmToSqft(W * H), front_sqft: sqmmToSqft(jw * jh) }, notes };
}

/**
 * Composite TV units, as the Composite TV unit CID (designs 1 and 2) draws them. Every one hangs on Libra brackets and
 * 100 mm rippers:
 *  - the console: the module's drawer fronts on a 218 mm carcass (200 mm drawers under an 18 mm top), 450 mm deep
 *    with the counter projection, built as any hanging library module is;
 *  - design 1 (2 or 3 drawers, "Salvis Wall Panel and Liftup With 2 Open Shelves"): the Salvis back panel the full
 *    width over the console, then a 300 mm top row 200 mm deep, open between two horizontal shelves with the lift-up
 *    unit at the lift-up front's place (450 wide on the 1200, 600 on the 1800);
 *  - design 2 (1 drawer and open, "Salvis Wall Panel With 1 Open Shelf"): a 200 mm deep Salvis open unit with two
 *    shelves on the left (the width less the 900 mm panel), the Salvis back panel beside it, and an 18 mm shelf 200
 *    deep across the top, 150 mm above them.
 * The back panel is 6 to 9 mm in a grooved ripper (drawn 9), in the shutter finish with the Salvis raised border.
 */
const COMPOSITE = { console: 218, row: 300, shallow: 200, gap: 150, panelW: 900 };
function compositeTv(ctx: Parameters<GeneratorDef['build']>[0], spec: ModuleSpec, W: number, H: number, D: number, notes: string[]): GeneratorOutput {
  const T = 18, K = COMPOSITE;
  const lift = spec.fronts.find((f) => classifyFront(f).kind === 'flap');
  // the console, as a hanging library module of its own height with the drawer fronts
  const consoleSpec: ModuleSpec = { ...spec, construction: spec.construction.replace(/\s*with salvis wall panel.*$/i, ''), fronts: spec.fronts.filter((f) => classifyFront(f).kind === 'drawer') };
  const base = nucleusModule.build({ ...ctx, spec: consoleSpec, params: { ...ctx.params, height_mm: K.console, composite_console: 1 } });
  const parts: Part[] = [...base.parts];
  const y0 = Math.min(...base.parts.filter((p) => !p.context).map((p) => partExtent(p).min[1]));
  const yP = y0 + K.console, o = { slot: 'carcass' } as const;
  const panel = (x: number, w: number, h: number) => {
    parts.push(boxFrom(x, yP, 0, w, h, 9, { slot: 'shutter', finish: 'satin', ...cut('Salvis back panel', 'front', { x: 2, y: 2 }) }));
    const f = 60, raised = (rx: number, ry: number, rw: number, rh: number) => parts.push(boxFrom(rx, yP + ry, 9, rw, rh, 8, { slot: 'shutter', finish: 'satin' }));
    raised(x, 0, w, f); raised(x, h - f, w, f); raised(x, f, f, h - 2 * f); raised(x + w - f, f, f, h - 2 * f);
  };
  let frontArea = 0;
  if (lift) {
    const ph = H - K.console - K.row, yT = yP + ph, vars = { W, H, D, T, F: 0, S: 0 };
    panel(-W / 2, W, ph);
    const [lw, lh] = frontSize(lift, vars), lx = -W / 2 + evalFormula(lift.x, vars) - 1, inner = K.row - 2 * T;
    parts.push(
      boxFrom(-W / 2, yT, 0, W, T, K.shallow, { ...o, ...cut('Shelf (top row, bottom)', 'carcass', { x: 1 }) }),
      boxFrom(-W / 2, yT + K.row - T, 0, W, T, K.shallow, { ...o, ...cut('Shelf (top row, top)', 'carcass', { x: 1 }) }),
      boxFrom(-W / 2, yT + T, 0, T, inner, K.shallow, { ...o, ...cut('Side panel (top row)', 'carcass', { y: 1 }) }),
      boxFrom(W / 2 - T, yT + T, 0, T, inner, K.shallow, { ...o, ...cut('Side panel (top row)', 'carcass', { y: 1 }) }),
      boxFrom(lx - T, yT + T, 0, T, inner, K.shallow, { ...o, ...cut('Lift-up unit side', 'carcass', { y: 1 }) }),
      boxFrom(lx, yT + T, 0, W / 2 - T - lx, inner, 6, { ...o, ...cut('Lift-up unit back', 'back') }),
      boxFrom(lx + 1, yT + 1, K.shallow, lw, lh, T, { slot: 'shutter', ...cut('Lift Up Plain Shutter', 'front', { x: 2, y: 2 }) }),
    );
    frontArea = W * ph + lw * lh;
    notes.push(`Composite TV unit, design 1 (Composite TV unit CID): a ${K.console} mm hanging drawer console, the Salvis back panel ${Math.round(ph)} mm high over it, and a ${K.row} mm top row ${K.shallow} mm deep, open between two shelves with a ${Math.round(lw + 2)} mm lift-up unit on gas struts.`);
  } else {
    const so = Math.max(300, W - K.panelW), ph = H - K.console - K.gap, x0 = -W / 2;
    parts.push(
      boxFrom(x0, yP, 0, T, ph, K.shallow, { ...o, ...cut('Salvis open unit side', 'carcass', { y: 1 }) }),
      boxFrom(x0 + so - T, yP, 0, T, ph, K.shallow, { ...o, ...cut('Salvis open unit side', 'carcass', { y: 1 }) }),
      boxFrom(x0 + T, yP + ph - T, 0, so - 2 * T, T, K.shallow, { ...o, ...cut('Salvis open unit top', 'carcass', { x: 1 }) }),
      boxFrom(x0 + T, yP, 0, so - 2 * T, ph - T, T, { ...o, ...cut('Salvis open unit back', 'carcass') }),
    );
    for (let i = 1; i <= 2; i++) parts.push(boxFrom(x0 + T, yP + (i * ph) / 3 - T / 2, T, so - 2 * T, T, K.shallow - T, { ...o, ...cut('Shelf', 'shelf', { x: 1 }) }));
    panel(x0 + so, W - so, ph);
    // the top shelf runs the width over the panel: it is carried along its back by a ripper fixed to the wall, not
    // at its ends, so it is a fixed board rather than a shelf on pins
    parts.push(
      boxFrom(-W / 2, y0 + H - T, 0, W, T, K.shallow, { ...o, ...cut('Open shelf (top), on a wall ripper', 'carcass', { x: 1 }) }),
      boxFrom(-W / 2 + so, y0 + H - T - RIPPER, 0, W - so, RIPPER, T, { ...o, ...cut('Wall ripper (under the top shelf)', 'carcass', { x: 1 }) }),
    );
    frontArea = (W - so) * ph;
    notes.push(`Composite TV unit, design 2 (Composite TV unit CID): a ${K.console} mm hanging console (drawer and open), a ${K.shallow} mm deep Salvis open unit ${Math.round(so)} wide with two shelves, the Salvis back panel ${Math.round(W - so)} x ${Math.round(ph)} beside it, and an 18 mm shelf across the top.`);
  }
  notes.unshift(`${spec.code}: ${spec.name}. From the module library (Nucleus${spec.exported ? `, exported ${spec.exported}` : ''}).`);
  notes.push('Back panel 6 to 9 mm in a grooved ripper (drawn 9); hung on Libra brackets and 100 mm rippers on a solid wall.');
  const all = measure(parts);
  return {
    parts,
    bounds: { w: W, h: H, d: all.d },
    metrics: { ...base.metrics, front_sqft: (base.metrics.front_sqft ?? 0) + sqmmToSqft(frontArea), flaps: lift ? 1 : 0 },
    notes: [...notes, ...(base.notes ?? []).filter((x) => !/^[A-Z0-9-]+: /.test(x))],
  };
}

/**
 * Loft closures, as the Frame and Shutter Loft CID V3 draws them (they are their own lines, with no fronts in
 * the library):
 *  - Loft Side Panel (left / right): a side frame 100 mm all round, with the visible side panel fixed on its
 *    outer face, in the shutter material, up to the ceiling. 118 mm wide: the frame and the 18 mm panel.
 *  - Loft Base Panel: an 18 mm pre-lam BWR base on rippers fixed to the wall (back and ends); "with visible", a
 *    second panel in the shutter material under it, where the underside shows; "with vertical" (1800 to 2300 wide,
 *    an extended loft), an upright from the base to the ceiling at the door joint, fixed to the wall.
 */
function loftClosure(spec: ModuleSpec, W: number, H: number, D: number, notes: string[]): GeneratorOutput | null {
  const c = `${spec.construction} ${spec.name}`.toLowerCase(), T = 18, y0 = 2100, parts: Part[] = [];
  const frame = { slot: 'carcass' } as const, face = { slot: 'shutter', finish: 'satin' as const };
  if (/loft side panel/.test(c)) {
    const right = /right/.test(c), fw = Math.max(T, W - T);                       // frame width (100) and the panel
    const px = right ? W / 2 - T : -W / 2, fx = right ? -W / 2 : -W / 2 + T;
    parts.push(boxFrom(px, y0, 0, T, H, D, { ...face, ...cut('Loft side panel (visible)', 'front', { y: 2, z: 2 }, 'y') }));
    parts.push(
      boxFrom(fx, y0, D - T, fw, H, T, { ...frame, ...cut('Side frame, front upright', 'carcass', { y: 1 }) }),
      boxFrom(fx, y0, 0, fw, H, T, { ...frame, ...cut('Side frame, back upright', 'carcass', { y: 1 }) }),
      boxFrom(fx, y0 + H - T, T, fw, T, D - 2 * T, { ...frame, ...cut('Side frame, top rail', 'carcass', { z: 1 }) }),
      boxFrom(fx, y0, T, fw, T, D - 2 * T, { ...frame, ...cut('Side frame, bottom rail', 'carcass', { z: 1 }) }),
    );
    notes.push(`Loft side panel, ${right ? 'right' : 'left'}: a ${Math.round(fw)} mm side frame with the visible panel on its outer face, in the shutter material, up to the ceiling (Loft CID V3). It closes the open end of a loft run.`);
  } else if (/loft base panel/.test(c)) {
    const visible = /visible/.test(c) && !/without visible/.test(c), vertical = /vertical/.test(c);
    const base = y0 - (visible ? 2 * T : T), rip = 100;
    parts.push(boxFrom(-W / 2, base + (visible ? T : 0), 0, W, T, D, { ...frame, ...cut('Loft base panel', 'carcass', { x: 1 }) }));
    if (visible) parts.push(boxFrom(-W / 2, base, 0, W, T, D, { ...face, ...cut('Loft base, visible panel', 'front', { x: 2, z: 2 }, 'x') }));
    parts.push(
      boxFrom(-W / 2, y0, 0, W, rip, T, { ...frame, ...cut('Wall ripper (back)', 'carcass', { x: 1 }) }),
      boxFrom(-W / 2, y0, T, T, rip, D - 2 * T, { ...frame, ...cut('Wall ripper (end)', 'carcass', { z: 1 }) }),
      boxFrom(W / 2 - T, y0, T, T, rip, D - 2 * T, { ...frame, ...cut('Wall ripper (end)', 'carcass', { z: 1 }) }),
    );
    // uprights at the door joints: the fewest that keep each bay to 1200 (one, at the centre, from 1800 to 2300)
    const n = vertical ? Math.max(1, Math.ceil(W / 1200) - 1) : 0;
    for (let i = 1; i <= n; i++) parts.push(boxFrom(-W / 2 + (i * W) / (n + 1) - T / 2, y0, T, T, H, D - T, { ...frame, ...cut('Loft vertical (at the door joint)', 'carcass', { y: 1 }) }));
    notes.push(`Loft base panel${visible ? ' with a visible panel under it' : ''}${n ? `, ${n} vertical${n > 1 ? 's' : ''} up to the ceiling at the door joint${n > 1 ? 's' : ''}` : ''}: pre-lam BWR on rippers fixed to the wall (Loft CID V3). The loft frame and shutters sit on it.`);
  } else return null;
  notes.unshift(`${spec.code}: ${spec.name}. From the module library (Nucleus${spec.exported ? `, exported ${spec.exported}` : ''}).`);
  const all = measure(parts), ys = parts.map((p) => partExtent(p));
  // its own height, underside to top (it hangs on the wall: the room builder sets where)
  return { parts, bounds: { w: all.w, d: all.d, h: Math.max(...ys.map((e) => e.max[1])) - Math.min(...ys.map((e) => e.min[1])) }, metrics: { units: 1, length_rft: mmToFt(W) }, notes };
}

/** frame-and-shutter lofts: space kept between shutter top and ceiling (library shutter height H-100-2) */
const LOFT_FILLER = 100;

/** Hinged Wardrobe CID V3: "Wardrobe Handle Height placement - 1042 from the floor" (dressers the same) */
export const REACH_MM = 1042;
/**
 * Where a door's handle goes, from where the door is: 'reach', a tall door past hand height (handle centred
 * 1042 mm from the floor); 'above', a door above hand height (60 from its bottom, as on wall units);
 * 'below', a door under it (60 from its top, as on base units). `len`: the handle's length.
 */
/** Where support partitions stand (their centres) so no shelf between a and b spans more than `max` mm: at the joints
 *  between doors where they serve (the doors close on them), else in equal bays. */
export function shelfSupports(a: number, b: number, max: number, T: number, joints: number[] = []): number[] {
  if (b - a <= max) return [];
  const js = [...new Set(joints.map((x) => Math.round(x)))].filter((x) => x - T / 2 > a + 100 && x + T / 2 < b - 100).sort((p, q) => p - q);
  const out: number[] = [];
  let at = a;
  while (b - at > max) {
    const reach = js.filter((x) => x - T / 2 - at <= max && x - T / 2 > at);
    if (!reach.length) break;
    const x = reach[reach.length - 1];
    out.push(x); at = x + T / 2;
  }
  if (b - at <= max) return out;
  const nb = Math.ceil((b - a + T) / (max + T)), bay = (b - a - (nb - 1) * T) / nb;
  return Array.from({ length: nb - 1 }, (_, i) => a + (i + 1) * bay + i * T + T / 2);
}
/** the bays between a and b that partitions centred at xs leave */
export function shelfBays(a: number, b: number, xs: number[], T: number): [number, number][] {
  const out: [number, number][] = []; let at = a;
  for (const x of [...xs].sort((p, q) => p - q)) { out.push([at, x - T / 2]); at = x + T / 2; }
  out.push([at, b]);
  return out;
}

/** Whether a library unit stands on a plinth (F in its front formulas is that plinth): not a wall-hung or loft unit,
 *  not a suspended or float unit, not one on legs. */
export function standsOnPlinth(spec: Pick<ModuleSpec, 'construction' | 'module_class' | 'flags'>): boolean {
  const c = spec.construction.toLowerCase(), cls = spec.module_class.toLowerCase();
  const wall = spec.flags.wall || /loft/.test(cls) || /loft/.test(c) || /wall/.test(cls);
  const suspended = spec.flags.suspended || /float/.test(c) || /float/.test(cls) || /suspended/.test(cls);
  return !(spec.flags.legs && !wall && !suspended) && !wall && !suspended;
}

export function handleZone(bottom: number, h: number, wall: boolean, len: number): 'reach' | 'above' | 'below' {
  if (!wall && h > 900 && bottom < REACH_MM - len / 2 - 60 && bottom + h > REACH_MM + len / 2 + 60) return 'reach';
  return wall || bottom >= REACH_MM - 100 ? 'above' : 'below';
}

export const nucleusModule: GeneratorDef = {
  key: 'nucleus.module@1',
  label: 'Library module (Nucleus)',
  kinds: ['parametric'],
  // made at the size asked, as Nucleus's bill prices it (decision 4: non-standard sizes as standard), held to its range
  asAsked: true,
  description: 'Any module from the HomeLane module library: carcass from its construction type, fronts from the platform\'s own size formulas. Created from the Modules library, not by hand.',
  params: [
    num('width_mm', 'Width', 600, 100, 3000, 1),
    num('height_mm', 'Height', 720, 50, 3000, 1),
    num('depth_mm', 'Depth', 560, 50, 1200, 1),
    choice('handle', 'Handle', 'bar', [['bar', 'Bar handle'], ['knob', 'Knob'], ['none', 'None / push to open']]),
    choice('hinge_side', 'Hinge side (single shutter)', 'left', [['left', 'Left'], ['right', 'Right']]),
  ],
  slots: [
    { slot_key: 'shutter', label: 'Shutters & drawer fronts' },
    { slot_key: 'carcass', label: 'Carcass', substrate_code: 'bwr-plywood' },
  ],
  build(ctx): GeneratorOutput {
    const spec = ctx.spec as ModuleSpec | undefined;
    const W = n(ctx.params.width_mm, 600), H = n(ctx.params.height_mm, 720), D = n(ctx.params.depth_mm, 560);
    const T = n(ctx.params.board_mm, 18), F = n(ctx.params.base_mm, 100), S = n(ctx.params.base_gap_mm, 0);
    const handle = s(ctx.params.handle, 'bar');
    const hingeSide = s(ctx.params.hinge_side, 'left') as 'left' | 'right';
    const notes: string[] = [];
    if (!spec) {
      const parts = [boxFrom(-W / 2, 0, 0, W, H, D, { slot: 'carcass' })];
      return { parts, bounds: measure(parts), metrics: { units: 1 }, notes: ['No module definition on this SKU: create it from the Modules library.'] };
    }
    const vars = { W, H, D, T, F, S };
    // its fronts at their core's thickness where it is drawn as Nucleus's bill cuts it (front_mm), else the standard
    const FT = spec.front_mm && spec.front_mm > 0 ? spec.front_mm : FT_STD;
    const usesFST = new Set(spec.fronts.flatMap((f) => [f.w, f.h, f.x, f.z].flatMap(formulaNames)).filter((x) => x === 'F' || x === 'S' || x === 'T'));
    const c = spec.construction.toLowerCase(), cls = spec.module_class.toLowerCase();
    // decorative wall panels (PU wall paneling, Salvis TV panelling) are a finished board with a design, not a box
    // (a backing ply is a sheet at any depth the library allows)
    if ((D <= 40 && /wall panel|wall paneling|wall panelling|salvis/.test(`${spec.name} ${c} ${cls}`.toLowerCase())) || /backing ply/i.test(`${spec.name} ${c}`)) return wallPanel(spec, W, H, D, notes);
    // a Shoji jaali screen is a rubber wood frame round a CNC-cut jaali, not a box
    if (/shoji jaali/.test(cls) || /shoji jaali frame/.test(c)) return shojiJaali(spec, W, H, D, notes);
    // a composite TV unit is a hanging drawer console with a Salvis back panel over it and an open top row or side
    // unit, as the Composite TV unit CID draws it: not one box around the TV
    if (/composite/.test(c) && /salvis wall panel/.test(c) && !ctx.params.composite_console) return compositeTv(ctx, spec, W, H, D, notes);
    // loft side panels and loft base panels are panels, not boxes
    const closure = /loft/.test(cls) ? loftClosure(spec, W, H, D, notes) : null;
    if (closure) return closure;
    // storage partitions (room dividers with shelves); slim partition rafters are slats, not storage
    const partition = (/partition/.test(cls) || /storage partition/.test(c)) && !/rafter|raftar/.test(`${c} ${spec.name.toLowerCase()}`) && D >= 150;
    const loft = /loft/.test(cls) || /loft/.test(c);
    const wall = spec.flags.wall || loft || /wall/.test(cls);
    const float = /float/.test(c) || /float/.test(cls);
    const suspended = spec.flags.suspended || float || /suspended/.test(cls);
    const frameOnly = /frame and shutter|frame & shutter/.test(c);
    // a frame-and-shutter loft sits on the unit below (or a loft base) with its shutters in line with that
    // unit's shutters (Loft CID V3), so its frame stands at the front of a bay as deep as that unit
    const loftFrame = frameOnly && loft;
    const bay = loftFrame ? Math.max(D, n(ctx.params.bay_mm, 560)) : D;
    const noCarcass = /no cabinet/.test(c) || /^filler/.test(c) || /jaali|skirting/.test(c) || spec.fronts.every((f) => classifyFront(f).kind === 'filler' || classifyFront(f).kind === 'panel');
    const legs = spec.flags.legs && !wall && !suspended;
    const legH = spec.skirt_mm && spec.skirt_mm > 0 ? spec.skirt_mm : 100;
    // where the carcass bottom sits in the preview
    const y0 = wall ? (loft ? 2100 : 1450) : suspended ? (float ? 160 : 300) : legs ? legH : 0;
    if (wall) notes.push(`Previewed hung ${y0} mm above the floor; the room builder sets the real height.`);
    else if (suspended) notes.push(`Previewed ${y0} mm above the floor${float ? ' (float kitchen, wall-hung on brackets)' : ''}.`);

    const parts: Part[] = [];
    const corner = spec.flags.corner && spec.fronts.some((f) => f.y.replace(/\s/g, '') !== '-D');
    // a study table is open below for the knees: sides, top and an 18 mm modesty panel 200 high (Study Table CID V3)
    const knee = /study table/.test(c);
    const bottom = !knee && !/no bottom|without bottom|cylinder/.test(c);
    const back = partition || /no back|sink|aqua/.test(c) ? 0 : knee || /open/.test(c) || /open/.test(spec.name.toLowerCase()) ? 18 : BACK;
    // rippers only where a counter top closes the unit (the kitchen's over the run, or the unit's own); an inbuilt
    // counter top row closes the top itself
    const counter = rippersUnder(spec), own = ownTopOf(spec), ownH = own ? (own.top === 'vanity' ? VANITY_TOP_MM : T) : 0;
    const topRow = spec.fronts.some((f) => classifyFront(f).kind === 'top');
    const fullTop = !topRow && (partition || wall || spec.flags.tall || /tall|wardrobe|loft|armadio/.test(cls) || /top panel|wardrobe/.test(c) || !counter);
    // fronts that start above F stand on a plinth inside the module height: raise the bottom and close the front with a kick board
    const plinth = usesFST.has('F') && !legs && !wall && !suspended ? F : 0;
    // F in the front formulas is the plinth: a wall-hung, suspended or legged unit has none, so its fronts start at its
    // bottom (a suspended G-profile unit's door was drawn 100 mm up, over its top; 20 Oct 2026)
    if (usesFST.has('F') && !standsOnPlinth(spec)) vars.F = 0;
    const vRipper = /vertical ripper/.test(c);
    const o = { slot: 'carcass' } as const;

    // ---- carcass
    if (loftFrame) {
      // 100 mm-deep frame all round the shutter opening; the library sizes the shutters H-100-2, so the top
      // 100 mm of the loft height is filler space up to the ceiling (closed by a loft top filler, its own line)
      const Hf = Math.max(2 * T, H - LOFT_FILLER);
      parts.push(
        boxFrom(-W / 2, y0, D - 100, T, Hf, 100, { ...o, ...cut('Frame stile', 'carcass', { y: 1 }) }),
        boxFrom(W / 2 - T, y0, D - 100, T, Hf, 100, { ...o, ...cut('Frame stile', 'carcass', { y: 1 }) }),
        boxFrom(-W / 2 + T, y0 + Hf - T, D - 100, W - 2 * T, T, 100, { ...o, ...cut('Frame top rail', 'carcass', { x: 1 }) }),
        boxFrom(-W / 2 + T, y0, D - 100, W - 2 * T, T, 100, { ...o, ...cut('Frame bottom rail', 'carcass', { x: 1 }) }),
      );
      notes.push(`Frame and shutter loft: a 100 mm-deep frame all round, set on the unit below so its shutters line up with that unit's shutters (bay ${bay} mm from the wall). The top ${LOFT_FILLER} mm up to the ceiling is filler space for the loft top filler; side panels and, where nothing is below, a loft base are their own lines (Loft CID V3).`);
    } else if (frameOnly) {
      parts.push(
        boxFrom(-W / 2, y0, D - 100, T, H, 100, { ...o, ...cut('Frame stile', 'carcass', { y: 1 }) }),
        boxFrom(W / 2 - T, y0, D - 100, T, H, 100, { ...o, ...cut('Frame stile', 'carcass', { y: 1 }) }),
        boxFrom(-W / 2 + T, y0 + H - T, D - 100, W - 2 * T, T, 100, { ...o, ...cut('Frame top rail', 'carcass', { x: 1 }) }),
      );
      notes.push('Frame and shutter: a 100 x 18 front frame, no carcass. The bay behind is civil work.');
    } else if (!noCarcass && corner) {
      const Wr = W; // both arms run W; the arm depth is D
      parts.push(
        boxFrom(-W / 2, y0, 0, T, H, Wr, { ...o, ...cut('Side panel (wall side)', 'carcass', { y: 1 }) }),
        boxFrom(W / 2 - T, y0, 0, T, H, D, { ...o, ...cut('Side panel', 'carcass', { y: 1 }) }),
        boxFrom(-W / 2 + T, y0, Wr - T, D - T, H, T, { ...o, ...cut('Side panel (return end)', 'carcass', { y: 1 }) }),
        ...(bottom ? [
          boxFrom(-W / 2 + T, y0, 0, W - 2 * T, T, D, { ...o, ...cut('Bottom', 'carcass', { x: 1 }) }),
          boxFrom(-W / 2 + T, y0, D, D - T, T, Wr - D - T, { ...o, ...cut('Bottom (return)', 'carcass', { z: 1 }) }),
        ] : []),
        ...(back ? [boxFrom(-W / 2 + T, y0 + T, 0, W - 2 * T, H - 2 * T, back, { ...o, ...cut('Back panel', 'back') })] : []),
        boxFrom(-W / 2 + T, y0 + H - T, 0, W - 2 * T, T, fullTop ? D : RIPPER, { ...o, ...cut(fullTop ? 'Top' : 'Back ripper', 'carcass', { x: 1 }) }),
        boxFrom(-W / 2 + T, y0 + H - T, D, D - T, T, Wr - D - T, { ...o, ...cut(fullTop ? 'Top (return)' : 'Return ripper', 'carcass', { z: 1 }) }),
      );
      notes.push('L corner: drawn as two arms of the same depth; check the return against the CID before cutting.');
    } else if (!noCarcass) {
      const bw = W - 2 * T;
      // an inbuilt counter top (its own row, full width) sits on the side panels
      const sideH = topRow ? H - T : H;
      parts.push(
        boxFrom(-W / 2, y0, 0, T, sideH, D, { ...o, ...cut('Side panel', 'carcass', { y: 1 }) }),
        boxFrom(W / 2 - T, y0, 0, T, sideH, D, { ...o, ...cut('Side panel', 'carcass', { y: 1 }) }),
      );
      if (bottom) parts.push(boxFrom(-W / 2 + T, y0 + plinth, 0, bw, T, D, { ...o, ...cut('Bottom', 'carcass', { x: 1 }) }));
      else if (knee) parts.push(boxFrom(-W / 2 + T, y0 + sideH - (topRow ? 0 : T) - 200, 0, bw, 200, T, { ...o, ...cut('Modesty panel', 'carcass', { x: 1 }) }));
      else parts.push(
        boxFrom(-W / 2 + T, y0 + plinth, D - RIPPER, bw, T, RIPPER, { ...o, ...cut('Bottom front ripper', 'carcass', { x: 1 }) }),
        boxFrom(-W / 2 + T, y0 + plinth, 0, bw, T, RIPPER, { ...o, ...cut('Bottom back ripper', 'carcass', { x: 1 }) }),
      );
      if (plinth > 0) parts.push(boxFrom(-W / 2 + T, y0, D - 50 - T, bw, plinth, T, { ...o, ...cut('Plinth / kick board', 'plinth', { x: 1 }) }));
      if (fullTop) parts.push(boxFrom(-W / 2 + T, y0 + H - T, 0, bw, T, D, { ...o, ...cut('Top', 'carcass', { x: 1 }) }));
      else if (!topRow) {
        parts.push(boxFrom(-W / 2 + T, y0 + H - T, 0, bw, T, RIPPER, { ...o, ...cut('Back ripper', 'carcass', { x: 1 }) }));
        parts.push(vRipper
          ? boxFrom(-W / 2 + T, y0 + H - RIPPER, D - T, bw, RIPPER, T, { ...o, ...cut('Front ripper (vertical)', 'carcass', { x: 1 }) })
          : boxFrom(-W / 2 + T, y0 + H - T, D - RIPPER, bw, T, RIPPER, { ...o, ...cut('Front ripper', 'carcass', { x: 1 }) }));
        // a TV unit or vanity closes with its own counter top on the rippers (only a kitchen unit waits for one)
        if (own?.top === 'board') {
          parts.push(boxFrom(-W / 2, y0 + H, 0, W, T, D + FT, { slot: 'shutter', finish: 'satin', ...cut('Counter top (shutter finish)', 'worktop', { x: 1, z: 2 }, 'x') }));
          notes.push(`Closed by its own counter top, ${T} mm in the shutter finish over the unit and its shutters (Entertainment Unit CID V4).`);
        } else if (own?.top === 'vanity') {
          const td = D + FT + VANITY_OVERHANG_MM, ty = y0 + H + VANITY_TOP_MM;
          parts.push(boxFrom(-W / 2, y0 + H, 0, W, VANITY_TOP_MM, td, { color: '#d6d0c6', finish: 'satin', ...cut(`Vanity top, ${VANITY_TOP_MM} mm granite`, 'worktop', { x: 1, z: 2 }, 'x') }));
          if (own.basin) {
            // a counter-mount basin set forward of its tap, left of centre on a short top so the right side stays free
            const bd = Math.min(W * 0.48, 420, td * 0.62), bx = W < 1000 ? -W * 0.13 : 0, bz = td / 2 + td * 0.08, bh = 140;
            const ceramic = { color: '#f7f7f4', finish: 'gloss' as const }, chrome = { color: '#d7dbe0', finish: 'metal' as const };
            parts.push(
              cylinder(bd * 0.78, bh, [bx, ty + bh / 2, bz], { ...ceramic, top: bd, ...cut('Counter-mount basin (sanitaryware, not quoted)', 'hardware') }),
              cylinder(bd * 0.86, 3, [bx, ty + bh - 1, bz], { color: '#e6e9eb', finish: 'gloss', ...cut('Basin bowl', 'hardware') }),
              cylinder(35, 260, [bx, ty + 130, bz - bd / 2 - 45], { ...chrome, ...cut('Basin tap (sanitaryware, not quoted)', 'hardware') }),
              cylinder(26, 130, [bx, ty + 245, bz - bd / 2 + 15], { ...chrome, axis: 'z', ...cut('Basin tap spout', 'hardware') }),
            );
          }
          notes.push(`Closed by its own ${VANITY_TOP_MM} mm granite top, ${VANITY_OVERHANG_MM} mm past the shutters${own.basin ? ', with its counter-mount basin and tap (drawn; sanitaryware is not quoted)' : ''} (Suspended Vanity CID).`);
        }
      }
      if (back && !knee) {
        // a back too big for one board is split into the fewest equal pieces that fit
        const bh = H - 2 * T - plinth;
        let pieces = 1;
        while (!(Math.min(bw / pieces, bh) <= 1200 && Math.max(bw / pieces, bh) <= 2420) && pieces < 8) pieces++;
        for (let i = 0; i < pieces; i++) {
          parts.push(boxFrom(-W / 2 + T + i * (bw / pieces), y0 + T + plinth, 0, bw / pieces, bh, back,
            { ...o, ...cut(`Back panel${back === 18 ? ' (18 mm)' : ''}${pieces > 1 ? ' (split)' : ''}`, back === 18 ? 'carcass' : 'back') }));
        }
      }
    }
    // the skirting runs 50 mm behind the fronts: on an L corner, along both inner arms (the return arm's runs back from
    // the corner to its end), never across the notch
    const xn = -W / 2 + D;
    const skirting = (h: number) => (corner
      ? [boxFrom(xn - 66, 0, D - 66, W / 2 - (xn - 66), h, 16, { color: '#c9ccd1', finish: 'metal', ...cut('Skirting (PVC)', 'plinth', { x: 1 }) }),
        boxFrom(xn - 66, 0, D - 50, 16, h, W - (D - 50), { color: '#c9ccd1', finish: 'metal', ...cut('Skirting (PVC), return arm', 'plinth', { z: 1 }) })]
      : [boxFrom(-W / 2, 0, D - 50 - 16, W, h, 16, { color: '#c9ccd1', finish: 'metal', ...cut('Skirting (PVC)', 'plinth', { x: 1 }) })]);
    if (legs) {
      const lx = [-W / 2 + 60, W / 2 - 60], lz = [80, D - 80];
      for (const x of lx) for (const z of lz) parts.push(cylinder(40, legH, [x, legH / 2, z], { color: DARK, ...cut(`Leg ${legH} mm`, 'hardware') }));
      // an L corner's return arm stands on two more, at its end
      if (corner) for (const x of [-W / 2 + 60, xn - 60]) parts.push(cylinder(40, legH, [x, legH / 2, W - 80], { color: DARK, ...cut(`Leg ${legH} mm`, 'hardware') }));
      parts.push(...skirting(legH));
    } else if (!wall && !suspended && spec.skirt_mm) {
      parts.push(...skirting(spec.skirt_mm));
    }

    // ---- fronts
    const rects: Rect[] = [];
    let skipped = 0, open = 0, unplaced = 0;
    const twins: string[] = [];
    const fronts: Part[] = [];
    const infills: { f: ModuleFront; cl: ReturnType<typeof classifyFront>; w: number; h: number }[] = [];
    const alt = chooseAlternatives(spec);
    if (alt.note) notes.push(alt.note);
    const framesUsed = new Set<FrameKind>();
    const cornerRects: Rect[] = [];
    /** drawer fronts on an L corner: on the main arm (facing the room, x0..x1 at depth z0) or the return (facing +x, z0..z1) */
    const cornerDrawers: { x0: number; x1: number; z0: number; z1: number; y: number; h: number; alongZ: boolean }[] = [];
    // clear glass shows what is inside, so the shelves and drawer boxes are drawn too
    let seeThrough = false;

    /** A door built as a frame: two full-height stiles, two rails between them. The hinge stile carries the whole leaf. */
    const framePieces = (r: Rect, kind: FrameKind): Part[] | null => {
      const f = Math.min(FRAME_MM[kind], (Math.min(r.w, r.h) - 40) / 2);
      if (f < 12) return null;
      r.frame = f; r.kindOfFrame = kind;
      framesUsed.add(kind);
      const alu = kind !== 'wood';
      const look = alu ? { color: METAL, finish: 'metal' as const } : { slot: 'shutter', finish: 'satin' as const };
      const along = r.side ? 'z' : 'x';
      const piece = (u: number, v: number, w: number, h: number, what: string, more: Partial<CutSpec>) =>
        place(r, u, v, w, h, 0, FT, { ...look, ...cut(`${r.f.name}, ${what}`, alu ? 'profile' : 'front', alu ? undefined : w > h ? { [along]: 2 } : { y: 2 }, alu ? undefined : w > h ? along : 'y', more) });
      // drilling reads hinges on doors that face the room; return-arm doors keep none, as before
      const leaf = r.hinge && !r.side ? { hinge: r.hinge, leafWidth: r.w } : {};
      // aluminium profiles are mitred, so every piece is cut to the door's full width or height
      const rail = alu ? { cutLength: r.w } : {};
      return [
        piece(0, 0, f, r.h, r.hinge === 'left' ? 'hinge stile' : 'stile', r.hinge === 'left' ? leaf : {}),
        piece(r.w - f, 0, f, r.h, r.hinge === 'right' ? 'hinge stile' : 'stile', r.hinge === 'right' ? leaf : {}),
        piece(f, 0, r.w - 2 * f, f, 'rail', rail),
        piece(f, r.h - f, r.w - 2 * f, f, 'rail', rail),
      ];
    };
    /** A box in a door's own frame: u across the door, v up it, d out of its face. */
    function place(r: Rect, u: number, v: number, du: number, dv: number, d: number, t: number, o: Partial<Part>): Part {
      return r.side
        ? boxFrom(r.side.x + d, r.y0 + v, r.side.z0 + u, t, dv, du, { of: r.f.name, ...o })
        : boxFrom(r.x0 + u, r.y0 + v, r.zb + d, du, dv, t, { of: r.f.name, ...o });
    }
    /** The pane inside a frame, centred, its edges held in the frame's groove. */
    const pane = (r: Rect, w: number, h: number, look: 'glass' | 'lacquered' | 'wood', name: string): Part => {
      r.pane = true;
      const u = (r.w - w) / 2, v = (r.h - h) / 2;
      if (look === 'wood') return place(r, u, v, w, h, (FT - 6) / 2, 6, { slot: 'shutter', ...cut(name, 'front', undefined, 'y') });
      if (look === 'lacquered') return place(r, u, v, w, h, (FT - PANE) / 2, PANE, { slot: 'shutter', finish: 'gloss', ...cut(name, 'glass') });
      seeThrough = true;
      return place(r, u, v, w, h, (FT - PANE) / 2, PANE, { color: GLASS, finish: 'glass', ...cut(name, 'glass') });
    };

    for (const f of alt.fronts) {
      const cl = classifyFront(f);
      const [w, h] = frontSize(f, vars), x = evalFormula(f.x, vars), z = evalFormula(f.z, vars);
      // "No Shutter" rows are placeholders on open units
      if (w === 0 && h === 0) { open++; continue; }
      if (![w, h].every((v) => Number.isFinite(v) && v > 0)) { skipped++; continue; }
      if (cl.kind === 'infill') { infills.push({ f, cl, w, h }); continue; }
      if (![x, z].every(Number.isFinite)) { skipped++; continue; }
      if (f.x === '0' && f.y === '0' && f.z === '0' && alt.fronts.length > 1 && alt.fronts.every((g) => g.x === '0' && g.z === '0')) { unplaced++; continue; }
      if (/side panel/i.test(f.name)) {
        // decorative side panels stand on the cabinet's sides, set back from the front
        const thick = Math.min(Math.max(12, W - x), 25);
        fronts.push(boxFrom(-W / 2 + x, y0 + z, Math.max(0, D - w), thick, h, Math.min(w, D), { slot: 'shutter', ...cut(f.name, 'front', { z: 2, y: 2 }, 'y') }));
        continue;
      }
      if (cl.kind === 'top') {
        // an inbuilt counter top: a board laid flat on the carcass; its row's "height" is its depth
        fronts.push(boxFrom(-W / 2 + x, y0 + z, 0, w, T, Math.min(h, D), { slot: 'shutter', finish: 'satin', ...cut(f.name, 'worktop', { x: 1, z: 2 }, 'x') }));
        continue;
      }
      const yRaw = f.y.replace(/\s/g, '');
      const yv = evalFormula(f.y, vars);
      if (corner && yRaw !== '-D') {
        if (!Number.isFinite(yv)) { skipped++; continue; }
        const onReturn = Math.abs(x - D) < 0.5 && yv > D;
        const kind = frameKind(cl);
        if (kind) {
          // a framed corner door: on the return arm it faces +x, else it faces the room like any other
          const cr: Rect = onReturn
            ? { x0: -W / 2 + D, y0: y0 + z, w, h, f, c: cl, zb: yv, side: { x: -W / 2 + D, z0: yv - w } }
            : { x0: -W / 2 + x, y0: y0 + z, w, h, f, c: cl, zb: yv, hinge: cl.hinge && cl.hinge !== 'auto' ? cl.hinge : undefined };
          const framed = framePieces(cr, kind);
          if (framed) { cornerRects.push(cr); fronts.push(...framed); continue; }
        }
        if (onReturn) {
          // on the return arm's face, running back towards the corner
          fronts.push(boxFrom(-W / 2 + D, y0 + z, yv - w, FT, h, w, { slot: 'shutter', finish: 'satin', of: f.name, ...cut(f.name, 'front', { z: 2, y: 2 }, 'y') }));
        } else {
          fronts.push(boxFrom(-W / 2 + x, y0 + z, yv, w, h, FT, { slot: 'shutter', finish: 'satin', of: f.name, ...cut(f.name, 'front', { x: 2, y: 2 }, 'y', cl.hinge && cl.hinge !== 'auto' ? { hinge: cl.hinge } : {}) }));
        }
        if (cl.kind === 'drawer') cornerDrawers.push(onReturn ? { x0: -W / 2 + D, x1: -W / 2 + D, z0: yv - w, z1: yv, y: y0 + z, h, alongZ: true } : { x0: -W / 2 + x, x1: -W / 2 + x + w, z0: yv, z1: yv, y: y0 + z, h, alongZ: false });
        continue;
      }
      // an inset front ("-D+18") stands back between the side panels; one set forward ("-D-T", the second
      // filler at a blind corner) stands a board in front of the first
      const zb = yRaw !== '-D' && Number.isFinite(yv) && Math.abs(-yv - D) <= 60 ? -yv : D;
      // a front the export puts where another one already is (a both-side-access drawer, a third drawer given the
      // first one's place) is drawn once, and said: two in one place would be built, cut and drilled twice
      const X0 = -W / 2 + x, Y0 = y0 + z;
      const twin = rects.find((q) => q.zb === zb && q.x0 <= X0 + 0.5 && q.x0 + q.w >= X0 + w - 0.5 && q.y0 <= Y0 + 0.5 && q.y0 + q.h >= Y0 + h - 0.5);
      if (twin) { twins.push(`${f.name} (where ${twin.f.name} is)`); continue; }
      const r: Rect = { x0: -W / 2 + x, y0: y0 + z, w, h, f, c: cl, zb };
      if (cl.kind === 'shutter' || cl.kind === 'flap') r.hinge = cl.kind === 'flap' ? undefined : cl.hinge === 'auto' ? hingeSide : cl.hinge ?? undefined;
      rects.push(r);
      const kind = frameKind(cl);
      const framed = kind ? framePieces(r, kind) : null;
      if (framed) { fronts.push(...framed); continue; }
      // too small to frame: a solid front (glass or profile fronts this small are rare)
      const look = cl.alu ? { color: METAL, finish: 'metal' as const } : cl.glass && !cl.lacquered ? { color: GLASS, finish: 'glass' as const } : { slot: 'shutter', finish: cl.lacquered ? 'gloss' as const : 'satin' as const };
      fronts.push(boxFrom(r.x0, r.y0, r.zb, w, h, FT, { ...look, of: f.name, ...cut(f.name, cl.glass && !cl.alu ? 'glass' : cl.alu ? 'profile' : 'front', cl.alu ? undefined : { x: 2, y: 2 }, cl.alu ? undefined : 'y', r.hinge ? { hinge: r.hinge } : {}) }));
    }

    // a blind corner's blind section is closed by a blind panel: a coloured panel as wide as the blind part, which
    // varies with the unit (Floor Standing Kitchen CID V4, Blind Corner 2026: "Blind panel will be colored panel")
    if (/blind corner/.test(c) && !noCarcass && !corner) {
      const face = rects.filter((r) => Math.abs(r.zb - D) < 1).map((r) => [r.x0, r.x0 + r.w, r.y0, r.y0 + r.h]).sort((p, q) => p[0] - q[0]);
      if (face.length) {
        const lo = Math.min(...face.map((r) => r[2])), hi = Math.max(...face.map((r) => r[3]));
        let at = -W / 2;
        const open: [number, number][] = [];
        for (const [a, b] of face) { if (a > at + 20) open.push([at, a]); at = Math.max(at, b); }
        if (W / 2 > at + 20) open.push([at, W / 2]);
        for (const [a, b] of open) fronts.push(boxFrom(a, lo, D, b - a, hi - lo, FT, { slot: 'shutter', finish: 'satin', of: 'Blind panel', ...cut('Blind panel', 'front', { x: 2, y: 2 }, 'y') }));
        if (open.length) notes.push(`Blind panel over the blind part (${open.map(([a, b]) => Math.round(b - a)).join(', ')} mm), in the shutter colour.`);
      }
    }

    // glass and wood infills sit in a frame: a drawer infill in a drawer frame, else the frame on the same side, else the next free one
    const side = (t: string) => (/\bleft\b/i.test(t) ? 'left' : /\bright\b/i.test(t) ? 'right' : '');
    const free = () => [...rects, ...cornerRects].filter((r) => r.frame && !r.pane);
    const spareInfills: string[] = [];
    for (const inf of infills) {
      const drawer = /drawer/i.test(inf.f.name);
      const pool = free().filter((r) => (r.c.kind === 'drawer') === drawer);
      const fr = pool.find((r) => side(r.f.name) && side(r.f.name) === side(inf.f.name)) ?? pool[0] ?? free()[0];
      if (!fr) { spareInfills.push(inf.f.name); continue; }
      // infill formulas size the pane from its door (W-7 on a door W wide); read them against the door, or the module if that fits
      const fit = (src: string, size: number, key: 'W' | 'H') => [evalFormula(src, { ...vars, [key]: size }), evalFormula(src, vars)]
        .filter((v) => Number.isFinite(v) && v > 0 && v <= size).sort((a, b) => b - a)[0] ?? size - 7;
      const iw = fit(inf.f.w, fr.w, 'W'), ih = fit(inf.f.h, fr.h, 'H');
      fronts.push(pane(fr, iw, ih, inf.cl.wood ? 'wood' : 'glass', inf.cl.wood ? `${inf.f.name} (wood infill)` : `${inf.f.name}, ${PANE} mm`));
    }
    if (spareInfills.length) notes.push(alt.note
      ? `Infills for the fronts not drawn are left out too (${spareInfills.join(', ')}).`
      : `${spareInfills.length} infill${spareInfills.length > 1 ? 's have' : ' has'} no frame to sit in, so ${spareInfills.length > 1 ? 'they are' : 'it is'} not drawn: ${spareInfills.join(', ')}.`);
    // frames with no infill row hold their own pane
    for (const r of free()) {
      const look = r.c.lacquered ? 'lacquered' : r.c.glass || r.c.alu ? 'glass' : 'wood';
      const groove = r.kindOfFrame === 'wood' ? 10 : 0;
      const [pw, ph] = r.kindOfFrame === 'wood' ? [r.w - 2 * r.frame! + 2 * groove, r.h - 2 * r.frame! + 2 * groove] : [r.w - 7, r.h - 7];
      fronts.push(pane(r, pw, ph, look, look === 'lacquered' ? `Lacquered glass, ${PANE} mm` : look === 'glass' ? `Glass, ${PANE} mm` : `${r.f.name} panel`));
    }
    if (framesUsed.size) {
      const said: string[] = [];
      if (framesUsed.has('alu')) said.push(`aluminium profile doors as the ${FRAME_MM.alu} mm Hettich profile`);
      if (framesUsed.has('sleek')) said.push(`lacquered glass in the ${FRAME_MM.sleek} mm sleek profile`);
      if (framesUsed.has('wood')) said.push(`glass shutters as a ${FRAME_MM.wood} mm wooden frame in the shutter finish`);
      notes.push(`Framed fronts: ${said.join('; ')}, holding ${PANE} mm glass. The export gives no frame widths, so check them against the CID.`);
    }
    parts.push(...fronts);
    if (skipped) notes.push(`${skipped} front part${skipped > 1 ? 's' : ''} skipped: a size formula did not resolve.`);
    if (twins.length) notes.push(`The module library export puts ${twins.length > 1 ? 'these fronts' : 'this front'} in the same place as another, so ${twins.length > 1 ? 'they are' : 'it is'} drawn once: ${twins.join(', ')}. Check the CID for where ${twins.length > 1 ? 'they go' : 'it goes'}.`);
    if (unplaced) notes.push(`${unplaced} front part${unplaced > 1 ? 's have' : ' has'} no position in the module library export, so ${unplaced > 1 ? 'they are' : 'it is'} not drawn.`);
    if (open && !rects.length) notes.push('Open unit: no shutters.');
    if (usesFST.size) notes.push(`Front formulas use ${[...usesFST].sort().join(', ')}: taken as T ${T} mm board, F ${F} mm base, S ${S} mm gap.`);

    // ---- handles: 30 from the free edge; on a door below hand height 60 from its top, above it 60 from its
    // bottom (Handle_Position_details_2025: base and wall units); a tall door that reaches past hand height takes
    // its handle 1042 mm from the floor (Hinged Wardrobe CID V3: wardrobes and dressers); drawers and flap-down
    // shoe-rack shutters centred, 60 from the top (Handle 2025, Foyer CID V3); lift-ups 60 from the bottom
    const gola = spec.flags.gola || /gola|g ?profile|gprofile/.test(cls) || /gola|g ?profile/.test(c);
    if (!gola && handle !== 'none') {
      const lowerLift = rects.filter((r) => r.c.kind === 'flap' && !r.c.flapDown).sort((a, b) => a.y0 - b.y0)[0];
      for (const r of rects) {
        if (r.c.push || !['shutter', 'drawer', 'flap', 'pullout'].includes(r.c.kind)) continue;
        // dual lift-ups: only the lower flap carries a handle (Handle_Position_details_2025)
        if (r.c.kind === 'flap' && !r.c.flapDown && lowerLift && r !== lowerLift) continue;
        const zf = r.zb + FT;
        // on a framed door the handle sits on the frame, not the glass
        const ex = r.frame && r.frame < 45 ? Math.max(2, (r.frame - 12) / 2) : 30;
        const ey = r.frame && r.frame < 66 ? r.frame / 2 : 60;
        const top = r.y0 + r.h, vertical = (r.c.kind === 'shutter' && r.h > 250) || (r.c.kind === 'pullout' && r.h > 900);
        const len = vertical ? (r.h > 1200 ? 320 : 160) : r.w > 500 ? 320 : 160;
        const zone = handleZone(r.y0, r.h, wall, vertical ? len : 0);
        if (handle === 'knob') {
          const kx = r.c.kind === 'shutter' ? (r.hinge === 'left' ? r.x0 + r.w - Math.min(30, r.frame ? r.frame / 2 : 30) : r.x0 + Math.min(30, r.frame ? r.frame / 2 : 30)) : r.x0 + r.w / 2;
          const ky = r.c.kind === 'flap' ? (r.c.flapDown ? top - ey : r.y0 + ey)
            : r.c.kind === 'drawer' ? top - ey : zone === 'reach' ? REACH_MM : zone === 'above' ? r.y0 + ey : top - ey;
          parts.push(cylinder(30, 25, [kx, ky, zf + 12.5], { axis: 'z', color: METAL, finish: 'metal', of: r.f.name, ...cut('Knob 30 mm', 'hardware') }));
          continue;
        }
        if (vertical) {
          // a pull-out's handle is centred on it (Handle 2025: PPS)
          const hx = r.c.kind === 'pullout' ? r.x0 + (r.w - 12) / 2 : r.hinge === 'left' ? r.x0 + r.w - ex - 12 : r.x0 + ex;
          const hy = zone === 'reach' ? REACH_MM - len / 2 : zone === 'above' ? r.y0 + 60 : top - 60 - len;
          parts.push(boxFrom(hx, hy, zf, 12, len, 25, { color: METAL, finish: 'metal', of: r.f.name, ...cut(`Bar handle ${len} mm`, 'hardware') }));
        } else {
          const hy = r.c.kind === 'flap' && !r.c.flapDown ? r.y0 + ey - 6 : top - Math.min(ey, r.h / 2) - 6;
          parts.push(boxFrom(r.x0 + (r.w - len) / 2, hy, zf, len, 12, 25, { color: METAL, finish: 'metal', of: r.f.name, ...cut(`Bar handle ${len} mm`, 'hardware') }));
        }
      }
    }
    // Gola channels: along the top, and in every horizontal gap of 20 mm or more between stacked fronts
    if (gola && !wall && !noCarcass && !corner) {
      parts.push(boxFrom(-W / 2, y0 + H - 35, D - GOLA_C, W, 35, GOLA_C + FT - 4, { color: DARK, finish: 'metal', ...cut('Handleless channel (G / Gola)', 'profile') }));
      const stacked = rects.filter((r) => r.c.kind === 'drawer' || r.c.kind === 'shutter').sort((a, b) => a.y0 - b.y0);
      for (let i = 0; i + 1 < stacked.length; i++) {
        const a = stacked[i], b2 = stacked[i + 1];
        const gap = b2.y0 - (a.y0 + a.h);
        // a channel, not an opening: a gap wider than a channel is an appliance niche (the oven in a tall unit)
        if (gap >= 20 && gap <= 80 && b2.x0 < a.x0 + a.w && a.x0 < b2.x0 + b2.w) {
          parts.push(boxFrom(-W / 2, a.y0 + a.h, D - GOLA_C, W, gap, GOLA_C + FT - 4, { color: DARK, finish: 'metal', ...cut('Handleless channel, mid (C)', 'profile') }));
        }
      }
    }

    // ---- internals, for the cut list: shelves behind shutters, boxes behind drawers
    const interior = !noCarcass && !frameOnly && !corner;
    const shutters = rects.filter((r) => r.c.kind === 'shutter');
    const drawers = rects.filter((r) => r.c.kind === 'drawer');
    // no shelf spans more than its board carries at L/200 under the load for its use (EN 16121, UNI 11663, ISO 7170
    // loads; PD, 19 Oct 2026: "the carcase should adhere to the load balancing"): a wider unit takes support partitions,
    // at the joints between its doors where they serve, else in equal bays
    const board = s(ctx.params.carcass_board, 'bwr-plywood');
    const use = shelfUse(cls, spec.name);
    // wardrobes and storage plan their spans for years of load too (std.shelf-creep); kitchen, bathroom and TV units to
    // the limit itself (PD, 19 Oct 2026). shelf_creep true or false overrides it
    const creep = typeof ctx.params.shelf_creep === 'boolean' ? ctx.params.shelf_creep : use !== 'kitchen';
    const maxSpan = maxShelfSpan(T, HL_SPEC.boards[board]?.e_mpa ?? 5000, use, creep);
    const joints = shutters.flatMap((r) => shutters.filter((q) => q !== r && Math.abs(q.x0 - (r.x0 + r.w)) <= 12 && q.y0 < r.y0 + r.h && r.y0 < q.y0 + q.h).map((q) => (r.x0 + r.w + q.x0) / 2));
    let supportsSaid = false;
    const supported = (from: number, to: number, xs: number[], hidden: boolean) => {
      for (const x of xs) parts.push(boxFrom(x - T / 2, from, back, T, to - from, D - back, { ...o, hidden, noPlan: true, ...cut('Support partition', 'carcass', { y: 1 }) }));
      if (xs.length && !supportsSaid) {
        supportsSaid = true;
        notes.push(`${xs.length} support partition${xs.length > 1 ? 's' : ''}: an ${T} mm ${HL_SPEC.boards[board]?.name ?? board} shelf spans ${maxSpan} mm at most under ${HL_SPEC.shelf.load_kg_dm2[use]} kg/dm2 (${use === 'kitchen' ? 'kitchen or bathroom' : use === 'heavy' ? 'books or crockery' : 'wardrobe or storage'} load) at L/200 (EN 16121)${creep ? ', with years of creep allowed for' : ''}.`);
      }
    };
    if (interior && partition) {
      const open = !rects.length;
      if (/alpha|lunar/.test(c)) {
        // 5 mm fluted glass seated in grooves, in one bay
        const gx = open && W >= 1000 ? -W / 2 + T : -W / 2 + T, gw = open && W >= 1000 ? W / 2 - T * 1.5 : W - 2 * T;
        parts.push(boxFrom(gx, y0 + H * 0.45, D / 2 - 2.5, gw, H * 0.55 - T, 5, { color: GLASS, finish: 'glass', ...cut('Fluted glass, 5 mm', 'glass') }));
      }
      notes.push('Storage partition: open on both sides, fixed to the wall on one side and the floor. Shelf layout is indicative; the New Storage Partition Units CID has each design.');
    }
    if (interior && (shutters.length || (partition && !drawers.length)) && !drawers.length) {
      const fixed = /(\d) fixed shel/.exec(c)?.[1];
      const count = partition ? Math.max(3, Math.round((H - 2 * T) / 380) - 1) : fixed ? Number(fixed) : spec.flags.tall || /tall/.test(cls) ? 4 : H >= 450 ? 1 : 0;
      // a storage partition 1,000 mm or wider keeps its centre upright as designed
      let xs = count ? shelfSupports(-W / 2 + T, W / 2 - T, maxSpan, T, joints) : [];
      if (partition && !rects.length && W >= 1000 && !xs.length) xs = [0];
      supported(y0 + plinth + (bottom ? T : 0), y0 + H - T, xs, !seeThrough && !partition);
      // keep shelves clear of the hinges: a hinge plate cannot share the side panel with a shelf edge
      const hinges = shutters.flatMap((r) => hingeLayout(r.h, hingesFor(r.h, r.w, doorKg(parts, r.f.name, null, r.x0, r.x0 + r.w, r.y0, r.y0 + r.h))).map((dy) => r.y0 + dy));
      for (let i = 1; i <= count; i++) {
        let y = y0 + plinth + (i * (H - plinth)) / (count + 1);
        for (let k = 0; k < 6 && hinges.some((hy) => Math.abs(hy - (y + T / 2)) < 45); k++) y += 32;
        for (const [a, b] of shelfBays(-W / 2 + T, W / 2 - T, xs, T))
          parts.push(boxFrom(a, y, back, b - a, T, D - back - 20, { slot: 'carcass', hidden: !seeThrough && !partition, noPlan: true, ...cut('Shelf', 'shelf', { x: 1 }) }));
      }
    }
    // an open unit (no shutters) shows the shelves its name states ("1 Fixed Shelf 4 Removable Shelf", "1 Removable
    // Shelf"), set back 20 mm like the rest; a tall open unit (an open wardrobe) that states none has four. Over a bank
    // of drawers with open space above (an open tall unit with external drawers) the removable ones stand in that space,
    // over the fixed shelf that closes the drawers. A unit that states none and is not tall (an open microwave unit) has none.
    if (interior && !partition && !shutters.length) {
      const named = `${c} ${spec.name.toLowerCase()}`, stated = (k: string) => Number(new RegExp(`(\\d+) ${k} shel`).exec(named)?.[1] ?? 0);
      const tallUnit = spec.flags.tall || /tall|wardrobe|armadio/.test(cls);
      const top = drawers.length ? Math.max(...drawers.map((r) => r.y0 + r.h)) : y0 + plinth + (bottom ? T : 0);
      const span = y0 + H - T - top;
      const count = drawers.length ? (stated('removable') || (tallUnit && span > 600 ? Math.max(1, Math.round(span / 380) - 1) : 0))
        : stated('fixed') + stated('removable') || (tallUnit ? 4 : 0);
      const xs = count && span > 200 ? shelfSupports(-W / 2 + T, W / 2 - T, maxSpan, T) : [];
      supported(top, y0 + H - T, xs, false);
      for (let i = 1; i <= count && span > 200; i++)
        for (const [a, b] of shelfBays(-W / 2 + T, W / 2 - T, xs, T))
          parts.push(boxFrom(a, top + (i * span) / (count + 1) - T / 2, back, b - a, T, D - back - 20, { slot: 'carcass', noPlan: true, ...cut(i === 1 && !drawers.length && stated('fixed') ? 'Fixed shelf' : 'Shelf', 'shelf', { x: 1 }) }));
    }
    /** A drawer box behind its front, inside the carcass, with runner clearance each side: across a..b (x, or z
     *  for a front on an L corner's return arm, which faces +x), `depth` back from the front's face, from yb up. */
    const drawerBox = (a: number, b: number, face: number, depth: number, yb: number, bh: number, alongZ = false) => {
      const bw = b - a - 26;
      if (bw < 100 || depth < 150) return;
      const s0 = a + 13, d0 = face - depth, hd = { slot: 'carcass', hidden: !seeThrough, noPlan: true } as const;
      const at = (u: number, du: number, y: number, h: number, d: number, dd: number, name: string, band?: CutSpec['band']) =>
        alongZ ? boxFrom(d0 + d, y, u, dd, h, du, { ...hd, ...cut(name, 'drawer', band && { x: band.z, z: band.x }) })
          : boxFrom(u, y, d0 + d, du, h, dd, { ...hd, ...cut(name, 'drawer', band) });
      // a library drawer runs on Hettich InnoTech (CID V4), a metal-sided system: its sides are the system's, not cut, and
      // its board parts are a 16 mm back and a 16 mm bottom (Blum and Hettich: 16 mm board; PD, 28 Oct 2026: as made in
      // India, to the makers), the front fixed to the sides with no inner front
      const metal = (u: number, name: string) => (alongZ ? boxFrom(d0, yb, u, depth, bh, 12, { ...hd, color: METAL, finish: 'metal', cut: { name, group: 'hardware' } })
        : boxFrom(u, yb, d0, 12, bh, depth, { ...hd, color: METAL, finish: 'metal', cut: { name, group: 'hardware' } }));
      parts.push(
        metal(s0, 'Drawer side (InnoTech, metal)'),
        metal(s0 + bw - 12, 'Drawer side (InnoTech, metal)'),
        at(s0 + 12, bw - 24, yb + 16, bh - 16, 0, 16, 'Drawer back', { x: 1 }),
        at(s0 + 12, bw - 24, yb, 16, 0, depth - 2, 'Drawer bottom'),
      );
    };
    const boxDepth = (room: number) => Math.max(250, Math.floor((room - back - 20) / 50) * 50);
    const boxH = (h: number) => Math.round(Math.max(70, Math.min(h - 50, 250)));
    if (interior && drawers.length && D >= 300) {
      for (const r of drawers) {
        const left = Math.max(r.x0, -W / 2 + T), right = Math.min(r.x0 + r.w, W / 2 - T);
        drawerBox(left, right, r.zb, boxDepth(r.zb), r.y0 + 20, boxH(r.h));
      }
      // a drawer beside open space (an open niche over it, knee space under it) closes on a fixed shelf, its own
      // cavity; set back 20 mm like the open shelves (HL Junior CID: side table, open storage over the drawer)
      for (const r of drawers) {
        const left = Math.max(r.x0, -W / 2 + T), right = Math.min(r.x0 + r.w, W / 2 - T), deep = r.zb - back - 20;
        // the stretches of the drawer's edge that no neighbouring front closes
        const open = (meets: (a: Rect) => boolean) => {
          const out: [number, number][] = []; let at = left;
          for (const a of rects.filter((a) => a !== r && meets(a)).sort((p, q) => p.x0 - q.x0)) {
            if (a.x0 > at + 50) out.push([at, Math.min(a.x0, right)]);
            at = Math.max(at, a.x0 + a.w);
          }
          if (right > at + 50) out.push([at, right]);
          return out.filter(([a, b]) => b - a > 50);
        };
        if (r.y0 + r.h < y0 + H - T - 40) for (const [a, b] of open((q) => Math.abs(q.y0 - (r.y0 + r.h)) <= 40))
          parts.push(boxFrom(a, r.y0 + r.h - T, back, b - a, T, deep, { ...o, ...cut('Fixed shelf (over the drawer)', 'carcass', { x: 1 }) }));
        if (r.y0 > y0 + plinth + T + 40) for (const [a, b] of open((q) => Math.abs(q.y0 + q.h - r.y0) <= 40))
          parts.push(boxFrom(a, r.y0, back, b - a, T, deep, { ...o, ...cut('Fixed shelf (under the drawer)', 'carcass', { x: 1 }) }));
      }
      notes.push('Drawer boxes are sized for side-mount runners; the Innotech / Tandem box sizes in the CIDs replace them once the drawer system is chosen.');
    }
    // L-corner drawers: a box behind each front, in its own arm
    if (corner && !noCarcass && cornerDrawers.length) {
      for (const d of cornerDrawers) {
        if (d.alongZ) drawerBox(d.z0, d.z1, d.x0, Math.min(boxDepth(D), D - 20), d.y + 20, boxH(d.h), true);
        else drawerBox(Math.max(d.x0, -W / 2 + T), Math.min(d.x1, W / 2 - T), d.z0, boxDepth(d.z0), d.y + 20, boxH(d.h));
      }
      notes.push('L-corner drawers: drawn as a straight box behind each front; the corner drawer system in the CID sets the real box.');
    }

    // a module that carries Nucleus's construction rows (N4, 6 Nov 2026): its carcass, back, shelves and frames are the
    // rows' panels at this size, in place of its construction type's typical ones; its drawer boxes give way only to drawer
    // panels of its own rows (Nucleus otherwise prices a drawer by its system)
    if (spec.panels?.length && spec.build_rows !== false) {
      const fromRows = rowParts(spec.panels, vars, y0, rects.some((r) => r.c.kind !== 'filler' && r.c.kind !== 'panel'), undefined, corner ? { xn: -W / 2 + D, D } : undefined);
      const drawerRows = fromRows.parts.some((p) => p.cut?.group === 'drawer');
      const out = new Set(['carcass', 'back', 'shelf', ...(drawerRows ? ['drawer'] : [])]);
      // the rows' drawer boxes replace the whole of V2's drawer, its metal sides with its board parts (25 Nov 2026: they
      // were kept, so the drawers were drawn and drilled twice; Module Analytics' QC found it on 600 modules)
      const kept = parts.filter((p) => !(p.cut && (out.has(p.cut.group) || (drawerRows && /^drawer side \(innotech/i.test(p.cut.name)))));
      parts.length = 0;
      parts.push(...kept, ...fromRows.parts);
      notes.push(`Carcass, back and shelves from Nucleus's construction rows (${fromRows.parts.length} panels${fromRows.skipped.length ? `; ${fromRows.skipped.length} with no size here: ${fromRows.skipped.slice(0, 3).join(', ')}` : ''}).`);
      // a wardrobe's internals: each section's set, built in the section's own width at its place
      for (const ins of spec.internals ?? []) {
        const sec = sectionOf(spec.panels, ins.section, vars);
        const inner = rowParts(ins.rows, { ...vars, W: sec.w }, y0, true, { x0: sec.x0, W });
        parts.push(...inner.parts);
        notes.push(`${ins.section} internals from Nucleus's set ${ins.name} (${inner.parts.length} panels).`);
      }
    }
    if (loftFrame && bay > D) {
      // move the frame and shutters forward to the front of the bay; the unit below is shown for context only
      for (const p of parts) p.at = [p.at[0], p.at[1], p.at[2] + bay - D];
      parts.push(boxFrom(-W / 2, y0 - 300, 0, W, 300, bay, { context: true, color: '#c8ccd1', noPlan: true }));
    }
    const split = splitLongPanels(parts, /^(loft )?(top|bottom)$|^plinth/i);
    if (split) notes.push(split);
    // a wall panel wider and taller than a board (Ovalis 1800 x 1600) in pieces that fit one (21 Oct 2026)
    const fit = fitToSheet(parts, /^wall panel/i);
    if (fit) notes.push(fit);
    const all = measure(parts);
    const frontArea = rects.filter((r) => r.c.kind !== 'filler' && r.c.kind !== 'panel').reduce((a, r) => a + r.w * r.h, 0);
    notes.unshift(`${spec.code}: ${spec.name}. From the module library (Nucleus${spec.exported ? `, exported ${spec.exported}` : ''}).`);
    return {
      parts,
      // a frame-and-shutter loft occupies the whole bay, wall to shutter face; so does a filler, which stands
      // at the face of the units beside it
      bounds: { w: all.w, d: loftFrame ? all.d + bay - D : noCarcass ? Math.max(all.d, ...parts.filter((p) => !p.context).map((p) => partExtent(p).max[2])) : all.d, h: wall || suspended ? H + ownH : all.h },
      metrics: {
        units: 1, length_rft: mmToFt(W), front_sqft: sqmmToSqft(frontArea),
        shutters: shutters.length, drawers: drawers.length, flaps: rects.filter((r) => r.c.kind === 'flap').length,
        // its fronts open by a push (push to open): unsprung hinges and push units, to the makers' limits (loads.ts)
        push_open: /push(ed)?\s*(to\s*)?open/i.test(`${spec.name} ${spec.construction ?? ''}`) ? 1 : 0,
      },
      notes,
    };
  },
};
