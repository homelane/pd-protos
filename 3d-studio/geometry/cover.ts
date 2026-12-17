// Does a live unit already cover what is asked for? A unit from the module library is made to measure: each size has
// a range and a step (sizes.ts), so a request for the same unit at another size (a 900 wide base where 600 to 900 is
// live, a 650 high wall unit where 450 to 1200 is) is the live unit at that size, not a new one.
import { snapWidth, type SizeRange } from './sizes.js';
import type { Parameter, ParamValue } from './types.js';

export type Axis = 'width_mm' | 'height_mm' | 'depth_mm';
/** One axis of a live unit: its range (null when it comes in one size) and the size it is built at. */
export interface AxisSpec { range: SizeRange | null; built: number }
export type Axes = Partial<Record<Axis, AxisSpec>>;
export type Wish = Partial<Record<Axis, number>>;

export interface Coverage {
  covers: boolean;
  /** the sizes it would be made at, for the axes asked */
  made_at: Wish;
  /** why not, for each axis it misses */
  misses: string[];
}

const LABEL: Record<Axis, string> = { width_mm: 'width', height_mm: 'height', depth_mm: 'depth' };

/** The unit's sizes in words: "width 400 to 900, height 600 to 750, depth 400 to 560 mm". */
export function rangesText(axes: Axes): string {
  const bits = (Object.keys(LABEL) as Axis[]).filter((k) => axes[k]).map((k) => {
    const a = axes[k]!, r = a.range;
    return r ? `${LABEL[k]} ${r.min} to ${r.max}${r.step > 1 && r.step <= r.max - r.min ? ` in steps of ${r.step}` : ''}` : `${LABEL[k]} ${Math.round(a.built)}`;
  });
  return bits.length ? `${bits.join(', ')} mm` : '';
}

export function coverOf(axes: Axes, wish: Wish): Coverage {
  const made_at: Wish = {}, misses: string[] = [];
  for (const k of Object.keys(LABEL) as Axis[]) {
    const v = wish[k], a = axes[k];
    if (v == null || !Number.isFinite(v) || !a) continue;
    const r = a.range;
    if (r) {
      if (v < r.min || v > r.max) misses.push(`${LABEL[k]} ${v} is outside ${r.min} to ${r.max} mm`);
      else if (snapWidth(r, a.built, v) !== Math.round(v)) misses.push(`${LABEL[k]} ${v} is not one of its sizes (it goes in steps of ${r.step} from ${r.min})`);
      else made_at[k] = v;
    } else if (Math.abs(a.built - v) <= 1) made_at[k] = v;
    else misses.push(`${LABEL[k]} comes in one size, ${Math.round(a.built)} mm, not ${v}`);
  }
  return { covers: misses.length === 0, made_at, misses };
}

/** The axes a setting asks that its item isn't made at (correction 2, 8 Nov 2026): outside its range, or off its
 *  steps. An axis the item has no range on is not checked here. */
export function offSizeOf(defs: Parameter[], params: Record<string, ParamValue>): string[] {
  const axes: Axes = {}, wish: Wish = {};
  for (const k of Object.keys(LABEL) as Axis[]) {
    const pr = defs.find((x) => x.key === k);
    const want = Number(params[k]);
    if (!pr || pr.min_value == null || pr.max_value == null || params[k] == null || !Number.isFinite(want)) continue;
    axes[k] = { range: { min: pr.min_value, max: pr.max_value, step: pr.step || 1 }, built: Number(pr.default_value ?? pr.min_value) };
    wish[k] = want;
  }
  return coverOf(axes, wish).misses;
}
