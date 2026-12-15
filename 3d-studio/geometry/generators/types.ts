import type { GeometryIR, Part } from '../ir.js';
import type { InterfaceLine, MountType, Parameter, ParamValue, SkuKind } from '../types.js';

export interface GeneratorContext {
  /** the version's stated nominal dimensions (fixed proxies build to these) */
  dims: { w?: number | null; d?: number | null; h?: number | null };
  /** resolved parameter values (defaults + preview overrides, clamped) */
  params: Record<string, ParamValue>;
  /** a data-defined module (library modules): the generator builds from it */
  spec?: unknown;
}

export interface SlotTemplate {
  slot_key: string;
  label: string;
  substrate_code?: string;
  /** when set, the only finish families this slot may use (enforced on save) */
  finishes?: string[];
  /** shade a new SKU starts with */
  default_shade?: string;
}

/** Geometry the generator can state about itself, e.g. the niche it provides. */
export type DerivedInterface = InterfaceLine;

export interface GeneratorOutput extends GeometryIR {
  interfaces?: DerivedInterface[];
}

export interface GeneratorDef {
  key: string;             // 'modular.baseUnit@1'
  label: string;
  kinds: SkuKind[];
  description: string;
  /** parameters a new SKU on this generator starts with (editable per SKU) */
  params: Parameter[];
  slots: SlotTemplate[];
  /** fixed proxies build to the SKU's stated W/D/H instead of parameters */
  usesStatedDims?: boolean;
  /** made at the size asked: held to its range, never landed on a step, so its model, cut list and cost are of the
   *  unit its price is (the Nucleus module, 8 Nov 2026) */
  asAsked?: boolean;
  defaultDims?: { w: number; d: number; h: number };
  /** parameters that do not apply at these values (e.g. fridge layout on an oven) */
  hiddenParams?: (params: Record<string, ParamValue>) => string[];
  /** how this item usually mounts, at these values */
  mountFor?: (params: Record<string, ParamValue>) => MountType;
  build(ctx: GeneratorContext): GeneratorOutput;
}

// small helpers for writing parameter lists compactly
export const num = (
  key: string, label: string, def: number, min: number, max: number, step: number, unit = 'mm',
  scope: 'sku' | 'host' = 'sku',
): Parameter => ({ key, label, type: 'number', scope, unit, min_value: min, max_value: max, step, default_value: def });

export const choice = (key: string, label: string, def: string, options: [string, string][]): Parameter => ({
  key, label, type: 'enum', scope: 'sku', options: options.map(([value, l]) => ({ value, label: l })), default_value: def,
});

export const flag = (key: string, label: string, def: boolean): Parameter => ({
  key, label, type: 'boolean', scope: 'sku', default_value: def,
});

export const n = (v: ParamValue | undefined, fallback = 0) => (typeof v === 'number' && Number.isFinite(v) ? v : fallback);
export const s = (v: ParamValue | undefined, fallback = '') => (typeof v === 'string' ? v : fallback);
export const b = (v: ParamValue | undefined, fallback = false) => (typeof v === 'boolean' ? v : fallback);

/** Its parts, less any detail that does not fit at this size (a door window on a body too low for it, a burner on a
 *  top too small): a setting it is offered never draws a part inside out (the build check, buildCheck.ts). The body,
 *  its first part, always stays: a body that does not fit is a size to put right, and the check says so. */
export function fitting(parts: Part[]): Part[] {
  return parts.filter((p, i) => i === 0 || p.size.every((x) => Number.isFinite(x) && x > 0));
}
