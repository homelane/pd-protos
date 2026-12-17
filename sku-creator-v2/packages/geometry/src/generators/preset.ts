// A preset: live SKUs put together as one unit, e.g. a TV unit with its wall panel, a wardrobe with a
// study table or a dresser, a tall unit with its built-in oven. Each part is the live SKU as it was
// approved (its definition is kept in the preset, so a published preset never changes under it), built by
// its own generator and placed against the parts before it: beside, above, on the wall over, inside an
// opening (an appliance in its unit), or on the face of a part (a TV on its wall panel). The preset adds no boards of its own.

import { measure, mmToFt, partExtent, type Part } from '../ir.js';
import type { InterfaceLine, Parameter, ParamValue, SkuKind, VersionGeometry } from '../types.js';
import type { GeneratorDef, GeneratorOutput } from './types.js';
import { buildGeometry } from './index.js';

export const PRESET_KEY = 'preset.assembly@1';

/** Where a part goes, against an earlier part (by its position in the list) */
export type PresetPlace =
  | { at: 'start' }
  | { at: 'right' | 'left'; of: number; gap?: number }
  | { at: 'above'; of: number; to?: number; gap?: number; dx?: number }
  | { at: 'wall'; of: number; to?: number; dx?: number }
  | { at: 'inside'; of: number; dx?: number }
  /** on the face of a part: a TV on its wall panel, a mirror on cladding; centred on it unless y or dx move it */
  | { at: 'on'; of: number; dx?: number };

export interface PresetComponent {
  sku_id: string; code: string; name: string; kind: SkuKind;
  /** the live version it was added at */
  version_id: string; version_no: number;
  /** that version's definition: the preset is built from it */
  build: { generator_key: string | null; parameters: Parameter[]; geometry: VersionGeometry | null; width_mm: number | null; depth_mm: number | null; height_mm: number | null };
  /** what it needs to fit, e.g. a built-in oven's cutout */
  interfaces?: InterfaceLine[];
  /** its approved price, INR, at the size it is made at here */
  price: number | null;
  /** the size it is made at in this preset (a library unit is one code for its family, made to measure inside its
   *  ranges: PD, 19 Oct 2026); its own defaults where not given */
  params?: Record<string, ParamValue>;
  /** its underside, mm above the floor; default: where its own model puts it (wall units, panels, suspended units) */
  y?: number;
  place: PresetPlace;
}

export interface PresetSpec {
  /** the room it is for, and the slot a design canvas puts it in (tvWall, wardrobeStudy ...) */
  room?: string; role?: string;
  components: PresetComponent[];
  /** how it fits the wall it is laid on, when it is made to fit one (foyer presets) */
  fit?: PresetFit;
}

/**
 * How a preset fits the wall it is laid on (PD, 2 Nov 2026: "a set of fixed boxes in width. The height is a variable,
 * and we fit the number of boxes based on the space available"). One box repeats along the wall in a run, each copy at
 * one of its fixed widths; the parts at the run's ends stay as they are; a part over the run follows it. What the boxes
 * leave is closed with a filler in 50 mm steps, and under 50 mm is scribed to the wall.
 */
export interface PresetFit {
  /** the parts that make the run, side by side: copies of one box */
  run: number[];
  /** the widths a box in the run takes: its fixed widths */
  widths: number[];
  /** the fewest and most boxes in the run */
  min: number; max: number;
  /** a part over the run: 'centre' stays over its middle, 'span' is made as wide as the run, 'each' goes over every box */
  over?: { part: number; follow: 'centre' | 'span' | 'each' }[];
  /** the widest filler that closes what the boxes leave */
  filler_max_mm: number;
  /** the walls it is made for, mm */
  wall_mm: { min: number; max: number };
}

export interface PresetFitResult {
  wall_mm: number;
  /** each box in the run, left to right, and the run's length */
  boxes: number[]; run_mm: number;
  /** what the parts at the ends take */
  ends_mm: number;
  /** the filler that closes what is left (0 when none), and what is scribed beyond it (under 50 mm) */
  filler_mm: number; scribe_mm: number;
  /** the preset laid out at that width: every box placed, the parts over the run moved with it */
  spec: PresetSpec;
}

export const FILLER_STEP_MM = 50;

/** n boxes from the widths given, each choice once (450, 450, 600 and 450, 600, 450 are the same) */
function choices(widths: number[], n: number, from = 0): number[][] {
  if (n === 0) return [[]];
  const out: number[][] = [];
  for (let i = from; i < widths.length; i++) for (const rest of choices(widths, n - 1, i)) out.push([widths[i], ...rest]);
  return out;
}

/** a before b, comparing in order */
const better = (a: number[], b: number[]) => { for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return a[i] < b[i]; return false; };

/** wider boxes in the middle, the same widths mirrored about it: 450, 600, 600, 450 */
function balanced(boxes: number[]): number[] {
  const asc = [...boxes].sort((a, b) => a - b), left: number[] = [], right: number[] = [];
  asc.forEach((w, i) => (i % 2 ? right : left).push(w));
  return [...left, ...right.reverse()];
}

/**
 * The preset laid out on a wall this wide: as many boxes as the wall takes, at the widths that cover most of it (then
 * one width for all, then fewer boxes), the run's height when one is given. Null when it has no fit, or none fits.
 */
export function fitPreset(spec: PresetSpec, wallMm: number, opts: { height_mm?: number } = {}): PresetFitResult | null {
  const f = spec.fit;
  if (!f || !f.run.length) return null;
  const placed = arrangePreset(spec);
  const at = new Map(placed.map((p) => [p.index, p]));
  const run = new Set(f.run), over = new Map((f.over ?? []).map((o) => [o.part, o.follow]));
  const runLo = Math.min(...f.run.map((i) => at.get(i)?.min[0] ?? Infinity));
  const floor = (i: number) => ['start', 'right', 'left'].includes(spec.components[i].place.at);
  const ends = placed.filter((p) => !run.has(p.index) && !over.has(p.index) && floor(p.index));
  const endsMm = ends.reduce((a, p) => a + (p.max[0] - p.min[0]), 0);
  const avail = wallMm - endsMm;

  let best: { key: number[]; boxes: number[]; filler: number; left: number } | null = null;
  const widths = [...new Set(f.widths)].sort((a, b) => b - a);
  // a part made as wide as the run can't be made wider than its range: the run stays within it
  const spanMax = Math.min(...(f.over ?? []).filter((o) => o.follow === 'span').map((o) => {
    const c = spec.components[o.part], p = c?.build.parameters?.find((q) => q.key === 'width_mm');
    return p?.max_value ?? c?.build.width_mm ?? Infinity;
  }));
  for (let n = Math.max(1, f.min); n <= f.max; n++) {
    for (const boxes of choices(widths, n)) {
      const total = boxes.reduce((a, w) => a + w, 0), left = avail - total;
      if (left < 0 || total > spanMax) continue;
      const filler = left >= FILLER_STEP_MM ? Math.floor(left / FILLER_STEP_MM) * FILLER_STEP_MM : 0;
      if (filler > f.filler_max_mm) continue;
      const key = [left, new Set(boxes).size, n];
      if (!best || better(key, best.key)) best = { key, boxes, filler, left };
    }
  }
  if (!best) return null;
  const boxes = balanced(best.boxes), runMm = boxes.reduce((a, w) => a + w, 0);

  // laid out again: the ends left of the run, the run, the ends right of it, each part that hangs off one with it
  const tpl = spec.components[f.run[0]];
  const tplH = at.get(f.run[0]) ? at.get(f.run[0])!.max[1] - at.get(f.run[0])!.min[1] : 0;
  const dh = opts.height_mm != null && tplH ? opts.height_mm - tplH : 0;
  const out: PresetComponent[] = [], map = new Map<number, number>(), copies: number[] = [];
  let prev = -1;
  const lay = (c: PresetComponent) => { const i = out.length; out.push({ ...c, place: prev < 0 ? { at: 'start' } : { at: 'right', of: prev } }); prev = i; return i; };
  const hangers = (owner: number) => spec.components.forEach((c, i) => {
    if (run.has(i) || over.has(i) || floor(i) || !('of' in c.place) || c.place.of !== owner) return;
    map.set(i, out.length);
    out.push({ ...c, place: { ...c.place, of: map.get(owner)!, ...('to' in c.place && c.place.to != null ? { to: map.get(c.place.to) ?? map.get(owner)! } : {}) } as PresetPlace });
  });
  const endsBy = (side: 'left' | 'right') => ends.filter((p) => (p.min[0] + p.max[0]) / 2 < runLo === (side === 'left')).sort((a, b) => a.min[0] - b.min[0]);
  for (const p of endsBy('left')) { map.set(p.index, lay(p.c)); hangers(p.index); }
  for (const w of boxes) {
    const params = { ...(tpl.params ?? {}), width_mm: w, ...(opts.height_mm != null ? { height_mm: opts.height_mm } : {}) };
    copies.push(lay({ ...tpl, params }));
  }
  for (const p of endsBy('right')) { map.set(p.index, lay(p.c)); hangers(p.index); }
  // the parts over the run, in the order given (a mirror on a panel after its panel)
  for (const [i, c] of spec.components.entries()) {
    const follow = over.get(i);
    if (!follow) continue;
    const y = c.y != null ? { y: c.y + dh } : {};
    const onOver = 'of' in c.place && over.has(c.place.of) && map.has(c.place.of);
    if (onOver) { map.set(i, out.length); out.push({ ...c, ...y, place: { ...c.place, of: map.get((c.place as { of: number }).of)! } as PresetPlace }); continue; }
    const at2 = c.place.at === 'above' || c.place.at === 'on' ? c.place.at : 'wall';
    const dx = 'dx' in c.place && c.place.dx ? { dx: c.place.dx } : {};
    if (follow === 'each') {
      // one over every box, made as wide as it
      copies.forEach((k, j) => out.push({ ...c, ...y, params: { ...(c.params ?? {}), width_mm: boxes[j] }, place: (at2 === 'on' ? { at: 'on', of: k } : { at: at2, of: k }) as PresetPlace }));
      continue;
    }
    map.set(i, out.length);
    const params = follow === 'span' ? { ...(c.params ?? {}), width_mm: runMm } : c.params;
    out.push({ ...c, ...y, ...(params ? { params } : {}), place: (at2 === 'on' ? { at: 'on', of: copies[Math.floor(copies.length / 2)], ...dx } : { at: at2, of: copies[0], to: copies[copies.length - 1], ...dx }) as PresetPlace });
  }
  const { fit: _fit, ...rest } = spec;
  return { wall_mm: wallMm, boxes, run_mm: runMm, ends_mm: endsMm, filler_mm: best.filler, scribe_mm: best.left - best.filler, spec: { ...rest, components: out } };
}

/** What is wrong with a preset's fit, in words (errors), and the walls in its range it doesn't fit (a warning). */
export function fitProblems(spec: PresetSpec): { level: 'error' | 'warning'; message: string }[] {
  const errors = fitErrors(spec);
  const f = spec.fit;
  if (errors.length || !f) return errors.map((message) => ({ level: 'error' as const, message }));
  // the walls between its narrowest and widest, in 50 mm steps, that no number of its boxes fits
  const holes: [number, number][] = [];
  for (let w = f.wall_mm.min; w <= f.wall_mm.max; w += FILLER_STEP_MM) {
    if (fitPreset(spec, w)) continue;
    const last = holes[holes.length - 1];
    if (last && last[1] === w - FILLER_STEP_MM) last[1] = w; else holes.push([w, w]);
  }
  return holes.length ? [{ level: 'warning', message: `It fits walls ${f.wall_mm.min} to ${f.wall_mm.max} mm except ${holes.map(([a, b]) => (a === b ? `${a}` : `${a} to ${b}`)).join(', ')} mm, where its ${f.widths.join(' or ')} mm boxes leave more than ${f.filler_max_mm} mm to close.` }] : [];
}

function fitErrors(spec: PresetSpec): string[] {
  const f = spec.fit;
  if (!f) return [];
  const out: string[] = [], n = spec.components.length;
  if (!f.run.length) return ['Its fit names no boxes for the run.'];
  if (f.run.some((i) => i < 0 || i >= n)) return ['Its fit names a box for the run that is not one of its parts.'];
  const tpl = spec.components[f.run[0]];
  if (f.run.some((i) => spec.components[i].sku_id !== tpl.sku_id)) out.push(`The run must be copies of one box: ${[...new Set(f.run.map((i) => spec.components[i].code))].join(', ')} differ.`);
  const wp = tpl.build.parameters?.find((p) => p.key === 'width_mm');
  for (const w of f.widths) {
    if (!wp) { out.push(`${tpl.code} is not made to measure, so it can't take ${w} mm.`); break; }
    const lo = wp.min_value ?? w, hi = wp.max_value ?? w, st = wp.step && wp.step > 1 ? wp.step : 0;
    if (w < lo || w > hi) out.push(`${tpl.code} is made ${lo} to ${hi} mm wide, not ${w}.`);
    else if (st && (w - lo) % st) out.push(`${tpl.code} comes in ${st} mm steps from ${lo}, not ${w}.`);
  }
  if (f.min < 1 || f.max < f.min) out.push(`The run takes ${f.min} to ${f.max} boxes: at least one, and the most no fewer than the fewest.`);
  for (const o of f.over ?? []) {
    if (o.part < 0 || o.part >= n || f.run.includes(o.part)) { out.push(`Part ${o.part + 1} can't follow the run: it is ${o.part < 0 || o.part >= n ? 'not one of its parts' : 'in the run'}.`); continue; }
    // one over every box is made as wide as its box
    const c = spec.components[o.part], p = c.build.parameters?.find((q) => q.key === 'width_mm');
    const lo = p?.min_value ?? c.build.width_mm ?? 0, hi = p?.max_value ?? c.build.width_mm ?? 0;
    const off = o.follow === 'each' ? f.widths.filter((w) => w < lo || w > hi) : [];
    if (off.length) out.push(`${c.code} goes over every box but is made ${lo} to ${hi} mm wide, so not ${off.join(' or ')}.`);
  }
  // a part on a box in the run follows the run as it says, or is a copy of one that goes over every box
  const each = new Set((f.over ?? []).filter((o) => o.follow === 'each').map((o) => spec.components[o.part]?.sku_id));
  spec.components.forEach((c, i) => {
    if (f.run.includes(i) || (f.over ?? []).some((o) => o.part === i) || !('of' in c.place) || !f.run.includes(c.place.of) || ['right', 'left'].includes(c.place.at)) return;
    if (!each.has(c.sku_id)) out.push(`${partLabel(spec, i)} sits on a box in the run but its fit doesn't say how it follows the run (over the middle, across it, or over every box).`);
  });
  if (f.wall_mm.min > f.wall_mm.max) out.push(`Its walls run ${f.wall_mm.min} to ${f.wall_mm.max} mm, the wrong way round.`);
  else if (!out.length) {
    for (const w of [f.wall_mm.min, f.wall_mm.max]) if (!fitPreset(spec, w)) out.push(`It doesn't fit a ${w} mm wall: no number of ${f.widths.join(' or ')} mm boxes leaves ${f.filler_max_mm} mm or less to close.`);
  }
  return out;
}

type V3 = [number, number, number];
export interface PlacedComponent {
  c: PresetComponent; index: number;
  /** its parts, moved into place */
  parts: Part[];
  min: V3; max: V3;
  metrics: Record<string, number>;
}

const FT = 18;
export const PLACE_LABEL: Record<PresetPlace['at'], string> = { start: 'first', right: 'to the right of', left: 'to the left of', above: 'on top of', wall: 'on the wall over', inside: 'inside', on: 'on the face of' };

function box(parts: Part[]): { min: V3; max: V3 } {
  const min: V3 = [Infinity, Infinity, Infinity], max: V3 = [-Infinity, -Infinity, -Infinity];
  for (const p of parts) { const e = partExtent(p); for (let i = 0; i < 3; i++) { min[i] = Math.min(min[i], e.min[i]); max[i] = Math.max(max[i], e.max[i]); } }
  return { min, max };
}
const moved = (p: Part, o: V3): Part => ({ ...p, at: [p.at[0] + o[0], p.at[1] + o[1], p.at[2] + o[2]] });

/**
 * The opening in a unit's face an appliance goes into: the tallest stretch of the face no front covers
 * (the oven gap in a tall unit), between the side panels, from the back panel to the carcass front.
 */
export function nicheOf(pc: PlacedComponent): { min: V3; max: V3; face: number } | null {
  const carcass = pc.parts.filter((p) => p.slot === 'carcass' && !p.hidden && p.cut && ['carcass', 'back'].includes(p.cut.group));
  const fronts = pc.parts.filter((p) => p.of && p.cut && ['front', 'glass', 'profile'].includes(p.cut.group)).map(partExtent);
  if (!carcass.length || !fronts.length) return null;
  const c = box(carcass), width = c.max[0] - c.min[0];
  const covered = fronts.filter((e) => Math.min(e.max[0], c.max[0]) - Math.max(e.min[0], c.min[0]) > width * 0.5).map((e) => [e.min[1], e.max[1]] as [number, number]).sort((a, b) => a[0] - b[0]);
  let at = c.min[1], best: [number, number] | null = null;
  for (const [a, b] of covered) { if (a - at > (best ? best[1] - best[0] : 150)) best = [at, a]; at = Math.max(at, b); }
  if (c.max[1] - at > (best ? best[1] - best[0] : 150)) best = [at, c.max[1]];
  if (!best) return null;
  const back = Math.max(0, ...carcass.filter((p) => p.cut?.group === 'back').map((p) => partExtent(p).max[2]));
  return { min: [c.min[0] + FT, best[0], back], max: [c.max[0] - FT, best[1], c.max[2]], face: Math.max(...fronts.map((e) => e.max[2])) };
}

/** Every part built and moved into place, against the parts before it; the whole centred on x = 0. */
export function arrangePreset(spec: PresetSpec | undefined | null): PlacedComponent[] {
  const out: PlacedComponent[] = [];
  for (const [index, c] of (spec?.components ?? []).entries()) {
    let ir: GeneratorOutput | null = null;
    try { ir = buildGeometry({ ...c.build, parameters: c.build.parameters ?? [] }, c.params ?? {}); } catch { ir = null; }
    const own = (ir?.parts ?? []).filter((p) => !p.context);
    if (!own.length) continue;
    const m = box(own), w = m.max[0] - m.min[0], h = m.max[1] - m.min[1], d = m.max[2] - m.min[2];
    const p = c.place;
    const ref = p.at !== 'start' ? out.find((x) => x.index === p.of) : undefined;
    // above or on the wall over a part, or over a run of parts (of ... to)
    const span = (p.at === 'above' || p.at === 'wall') && p.to != null ? out.filter((x) => x.index >= Math.min(p.of, p.to!) && x.index <= Math.max(p.of, p.to!)) : [];
    const centre = (b: { min: V3; max: V3 }) => (span.length ? (Math.min(...span.map((x) => x.min[0])) + Math.max(...span.map((x) => x.max[0]))) / 2 : (b.min[0] + b.max[0]) / 2);
    let x = w / 2, y = c.y ?? m.min[1], z = m.min[2];
    if (ref && p.at === 'right') x = ref.max[0] + (p.gap ?? 0) + w / 2;
    else if (ref && p.at === 'left') x = ref.min[0] - (p.gap ?? 0) - w / 2;
    else if (ref && p.at === 'above') { x = centre(ref) + (p.dx ?? 0); y = c.y ?? Math.max(ref.max[1], ...span.map((s) => s.max[1])) + (p.gap ?? 0); }
    else if (ref && p.at === 'wall') x = centre(ref) + (p.dx ?? 0);
    else if (ref && p.at === 'on') {
      // its back against the part's front face, centred on it (or at the height it is given)
      x = centre(ref) + (p.dx ?? 0);
      y = c.y ?? ref.min[1] + Math.max(0, (ref.max[1] - ref.min[1] - h) / 2);
      z = ref.max[2];
    }
    else if (ref && p.at === 'inside') {
      const n = nicheOf(ref);
      if (n) {
        x = (n.min[0] + n.max[0]) / 2 + (p.dx ?? 0);
        y = c.y ?? n.min[1] + Math.max(0, (n.max[1] - n.min[1] - h) / 2);
        z = n.face - d;                                    // its face in line with the unit's fronts
      } else { x = centre(ref); z = ref.max[2] - d; }
    }
    const o: V3 = [x - (m.min[0] + m.max[0]) / 2, y - m.min[1], z - m.min[2]];
    const parts = own.map((q) => moved(q, o));
    out.push({ c, index, parts, ...box(parts), metrics: ir?.metrics ?? {} });
  }
  if (out.length) {
    const lo = Math.min(...out.map((p) => p.min[0])), hi = Math.max(...out.map((p) => p.max[0])), shift = -(lo + hi) / 2;
    for (const pc of out) { pc.parts = pc.parts.map((q) => moved(q, [shift, 0, 0])); pc.min[0] += shift; pc.max[0] += shift; }
  }
  return out;
}

/** "B2SPO-S-900 (2)": a part's name in the preset, numbered when the same SKU is in it more than once */
export function partLabel(spec: PresetSpec, index: number): string {
  const c = spec.components[index], same = spec.components.filter((x) => x.code === c.code);
  return same.length > 1 ? `${c.code} (${same.indexOf(c) + 1})` : c.code;
}

export const presetAssembly: GeneratorDef = {
  key: PRESET_KEY,
  label: 'Preset (live SKUs put together)',
  kinds: ['parametric'],
  description: 'Live SKUs put together as one unit: a TV unit with its wall panel, a wardrobe with a study table or dresser, a tall unit with its built-in oven. Made in the preset builder or with create_preset, not by parameters.',
  params: [],
  slots: [],
  build(ctx): GeneratorOutput {
    const spec = ctx.spec as PresetSpec | undefined;
    const placed = arrangePreset(spec);
    if (!spec || !placed.length) return { parts: [], bounds: { w: 0, d: 0, h: 0 }, metrics: { units: 0 }, notes: ['No parts yet: add live SKUs to put together.'] };
    // each part keeps its own name; its fronts and handles are named after it, and its boards are a separate box
    // (the drilling never joints one part to another)
    const parts = placed.flatMap((pc) => {
      const label = partLabel(spec, pc.index);
      return pc.parts.map((q) => ({ ...q, id: `${pc.index}-${q.id}`, ...(q.of ? { of: `${label}: ${q.of}` } : {}), ...(q.cut ? { cut: { ...q.cut, module: label } } : {}) }));
    });
    const all = measure(parts);
    const notes = [
      `Preset of ${placed.length} live SKU${placed.length > 1 ? 's' : ''}: ${placed.map((pc) => partLabel(spec, pc.index)).join(', ')}.`,
      ...placed.filter((pc) => pc.c.place.at !== 'start').map((pc) => {
        const p = pc.c.place as Exclude<PresetPlace, { at: 'start' }>;
        const to = 'to' in p && p.to != null && p.to !== p.of ? ` to ${partLabel(spec, p.to)}` : '';
        return `${partLabel(spec, pc.index)} ${PLACE_LABEL[p.at]} ${partLabel(spec, p.of)}${to}${'gap' in p && p.gap ? `, ${p.gap} mm apart` : ''}${pc.c.y != null ? `, ${pc.c.y} mm up` : ''}.`;
      }),
    ];
    return {
      parts,
      bounds: { w: all.w, d: all.d, h: Math.max(...placed.map((pc) => pc.max[1])) },
      metrics: {
        units: placed.length, length_rft: mmToFt(all.w),
        front_sqft: placed.reduce((a, pc) => a + (pc.metrics.front_sqft ?? 0), 0),
        shutters: placed.reduce((a, pc) => a + (pc.metrics.shutters ?? 0), 0), drawers: placed.reduce((a, pc) => a + (pc.metrics.drawers ?? 0), 0),
      },
      notes,
    };
  },
};
