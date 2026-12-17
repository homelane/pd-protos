// The widths a unit can be made at: its width parameter's range and step (a Nucleus module's come from the module
// library, All_Cabinets.csv), and the widths the SpaceCraft export prices it at. A unit is made to measure inside its
// range, never outside it.
import type { Parameter } from './types.js';

export interface SizeRange { min: number; max: number; step: number }

/** A size parameter's range, or null when the unit is one size. */
export function rangeOf(p: Pick<Parameter, 'min_value' | 'max_value' | 'step' | 'default_value'> | undefined | null): SizeRange | null {
  if (!p || p.min_value == null || p.max_value == null || !(p.max_value > p.min_value)) return null;
  const step = p.step && p.step > 0 ? p.step : 1;
  return { min: p.min_value, max: p.max_value, step };
}

/** Every width the range allows, when they can be listed (the steps from min, the max, and the width it is built at). */
export function allowedWidths(r: SizeRange, built: number): number[] | null {
  if ((r.max - r.min) / r.step > 200) return null;
  const out = new Set<number>([r.max, built]);
  for (let w = r.min; w <= r.max + 1e-6; w += r.step) out.add(Math.round(w));
  return [...out].filter((w) => w >= r.min && w <= r.max).sort((a, b) => a - b);
}

/** The width it would be made at for a wish: inside the range, on its steps (or its built width). */
export function snapWidth(r: SizeRange, built: number, wish: number): number {
  const all = allowedWidths(r, built);
  if (all) return all.reduce((best, w) => (Math.abs(w - wish) < Math.abs(best - wish) ? w : best), all[0]);
  const w = r.min + Math.round((wish - r.min) / r.step) * r.step;
  return Math.min(r.max, Math.max(r.min, Math.round(w)));
}

/** The widths the export prices it at: all of them when there are 12 or fewer, else about every 50 mm on its steps,
 *  with both ends and the built width. SpaceCraft reads a width in between off the line between two of them. */
export function sampleWidths(r: SizeRange, built: number): number[] {
  const all = allowedWidths(r, built);
  if (all && all.length <= 12) return all;
  const every = Math.max(r.step, Math.round(50 / r.step) * r.step);
  const out = new Set<number>([r.min, r.max, built]);
  for (let w = r.min + every; w < r.max; w += every) out.add(snapWidth(r, built, w));
  return [...out].sort((a, b) => a - b);
}

// ------------------------------------------------------------------ the model at another size, part by part
// SpaceCraft draws a unit made to measure from its one model, part by part: each part's extent on an axis at a few
// sizes, read off the line between them (a door widens with the unit, a handle or a side panel keeps its size and
// moves with its edge). The export samples the generator across the range and keeps only the sizes the lines need.

/** One axis: the sizes sampled (v, the model's size on that axis, mm) and each part's [min, max] at each of them,
 *  flat: e[part] = [min@v0, max@v0, min@v1, max@v1, ...]. */
export interface AxisShape { v: number[]; e: number[][] }

/** What must match for a part to be the same part at another size (the generator keeps the order). */
export const partSignature = (p: { shape: string; slot?: string; finish?: string; axis?: string }) => `${p.shape}|${p.slot ?? ''}|${p.finish ?? ''}|${p.axis ?? ''}`;

const lerp = (x0: number, y0: number, x1: number, y1: number, x: number) => (x1 === x0 ? y0 : y0 + ((y1 - y0) * (x - x0)) / (x1 - x0));

/** The fewest of the samples (indices, sorted; the first, the last and `keep` always) whose straight lines stay
 *  within `tol` mm of every sample's extents. samples[i] = per part [min, max] at v[i]. */
export function simplifyShape(v: number[], samples: [number, number][][], keep: number[] = [], tol = 0.5): number[] {
  const kept = new Set<number>([0, v.length - 1, ...keep.filter((i) => i >= 0 && i < v.length)]);
  for (;;) {
    const ks = [...kept].sort((a, b) => a - b);
    let worst = -1, err = tol;
    for (let i = 0; i < v.length; i++) {
      if (kept.has(i)) continue;
      const lo = ks.filter((k) => k < i).pop()!, hi = ks.find((k) => k > i)!;
      for (let p = 0; p < samples[i].length; p++) for (const end of [0, 1]) {
        const e = Math.abs(lerp(v[lo], samples[lo][p][end], v[hi], samples[hi][p][end], v[i]) - samples[i][p][end]);
        if (e > err) { err = e; worst = i; }
      }
    }
    if (worst < 0) return ks;
    kept.add(worst);
  }
}

/** A part's [min, max] on an axis at size x, from an AxisShape (clamped to its ends). */
export function shapeExtent(s: AxisShape, part: number, x: number): [number, number] {
  const v = s.v, e = s.e[part];
  let i = 1; while (i < v.length - 1 && x > v[i]) i++;
  const a = i - 1, b = i;
  const t = Math.min(v[v.length - 1], Math.max(v[0], x));
  return [lerp(v[a], e[2 * a], v[b], e[2 * b], t), lerp(v[a], e[2 * a + 1], v[b], e[2 * b + 1], t)];
}

// The sizes a made-to-measure unit is made at (PD, 28 Oct 2026: "keep to whatever is a global standard, but also not
// 1 mm, because that leads to a lot of potential wastage"; then 7 Nov 2026: "allow step jumps of 5 mm for most modules
// wherever possible, unless it's not possible"). Widths on the 5 mm grid, heights and depths in 5 mm steps round the
// unit's standard size: fine enough that a run fits its wall without a wide filler (journey 02's Dress room took a 1200
// and a 1000 mm wardrobe on 50 mm steps where two of 1100 belonged), still on the half-module's 50 mm sizes (ISO 2848, the
// widths EN 1116 coordinates by; its 850, 900 and 950 mm worktops; 2000, 2200 and 2400 mm tall units), and HomeLane does
// not line-bore its kitchens, where System 32's 32 mm would matter. A family made in a few sizes by design (900 or 1200)
// keeps its own step. A filler or a panel is cut to the site to the millimetre, so it keeps its own. From 28 Oct to
// 7 Nov 2026 the steps were 50 mm wide and high and 10 mm deep.
// The plinth puts a 20 mm counter at 850 mm (EN 1116; PD, 28 Oct 2026: "Let's do 850"): 110 mm under a handle-line unit's
// 720 mm carcass, 130 mm under a Gola unit's 700, each inside an adjustable leg's travel (Hafele AXILO, Hettich Korrekt).
// A kitchen tall unit's standard carcass is 2000 mm (D21: 2000, 2200 and 2400 where the ceiling allows, IKEA METOD).

export const SIZE_STEPS = { width_mm: 5, height_mm: 5, depth_mm: 5 } as const;
/** the steps before 7 Nov 2026: a live unit still on one is brought to SIZE_STEPS (server scripts/size-steps.ts) */
export const SIZE_STEPS_WAS = { width_mm: 50, height_mm: 50, depth_mm: 10 } as const;
export type SizeKey = keyof typeof SIZE_STEPS;

/** a unit cut to the site: a filler, a panel, a skirting or a scribe */
export const CUT_TO_SITE = /filler|panel|skirting|scribe|end cover|cladding/i;

/** A size parameter on the standard steps: its range brought inside the library's on the grid, its standard size on it.
 *  Widths sit on the grid itself (multiples of 5); heights and depths step round the standard size. null when the range
 *  holds no step (one size). */
export function onSteps(key: SizeKey, lo: number, hi: number, std: number): { min: number; max: number; step: number; default: number } | null {
  const s = SIZE_STEPS[key];
  const anchor = key === 'width_mm' ? 0 : std;
  const min = anchor + Math.ceil((lo - anchor) / s - 1e-9) * s, max = anchor + Math.floor((hi - anchor) / s + 1e-9) * s;
  if (min > max) return null;
  const d = Math.min(max, Math.max(min, key === 'width_mm' ? Math.round(std / s) * s : std));
  return { min, max, step: s, default: d };
}

/** The plinth a kitchen floor unit stands on, so its 20 mm counter is at 850 mm: by its line. */
export const PLINTH_MM = { handle: 110, gola: 130 } as const;
export const COUNTER_MM = 20;
export const WORKTOP_MM = 850;
/** a kitchen tall unit's standard carcass height */
export const KITCHEN_TALL_MM = 2000;

/** The plinth for a library unit, or null when it does not stand on the kitchen's plinth (a wall unit, a suspended one, a
 *  unit outside the kitchen). A base unit of a known carcass height takes what puts its counter at 850 mm (a handle-line
 *  corner made only at 700 mm takes 130); otherwise by its line. */
export function plinthFor(m: { module_class?: string; name?: string; construction?: string; flags?: { wall?: boolean; suspended?: boolean; gola?: boolean; legs?: boolean; tall?: boolean } }, carcassH?: number): number | null {
  if (carcassH && plinthByLine(m) != null && !m.flags?.tall && !/tall/i.test(m.module_class ?? '')) return Math.min(150, Math.max(80, WORKTOP_MM - COUNTER_MM - carcassH));
  return plinthByLine(m);
}
function plinthByLine(m: { module_class?: string; name?: string; construction?: string; flags?: { wall?: boolean; suspended?: boolean; gola?: boolean; legs?: boolean } }): number | null {
  const t = `${m.module_class ?? ''} ${m.name ?? ''} ${m.construction ?? ''}`;
  // only a unit that stands on legs (a filler or a panel stands in the run's skirting, on no legs of its own)
  if (!/kitchen/i.test(m.module_class ?? '') || !m.flags?.legs || m.flags?.wall || m.flags?.suspended || /wall|loft/i.test(m.module_class ?? '')) return null;
  return m.flags?.gola || /\bgola\b/i.test(t) ? PLINTH_MM.gola : PLINTH_MM.handle;
}
