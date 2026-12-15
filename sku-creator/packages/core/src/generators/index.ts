import type { Parameter, ParamValue, SkuKind } from '../types.js';
import { falseCeiling } from './ceiling.js';
import { composedConcept } from './composed.js';
import { drawerBay, hangingBay, longHang, shelfBay } from './internals.js';
import { baseUnit, tallUnit, wallUnit, wardrobe } from './modular.js';
import { nucleusModule } from './nucleus.js';
import { presetAssembly } from './preset.js';
import { applianceProxy, boxProxy, sofaProxy, tableProxy } from './proxies.js';
import { chairProxy, lampProxy, storageProxy } from './storeProxies.js';
import { decorProp } from './props.js';
import { modernFurniture } from './furniture.js';
import { hlSofa } from './hlSofa.js';
import { hlBed } from './hlBed.js';
import { bedRecipe } from './bedRecipe.js';
import { electricFixture } from './fixtures.js';
import { stairProp } from './stair.js';
import { beadedPanel, roundedConsole } from './tvwall.js';
import { fluted, profiled, surfaceSwatch } from './surface.js';
import { curtain, curtainBox } from './furnishings.js';
import { storeChair, storeHome, storeKitchen, storeLight, storeMandir, storeSofa, storeTable } from './store/index.js';
import type { GeneratorDef, GeneratorOutput } from './types.js';
import { fitBays, hasBaySettings } from './wardrobeBays.js';

export type { GeneratorDef, GeneratorOutput, GeneratorContext, SlotTemplate } from './types.js';
export { INTERNAL_SLOTS } from './internals.js';
export { PROPS } from './props.js';
export { CHAIR_STYLES, LAMP_STYLES, STORAGE_STYLES } from './storeProxies.js';
export { FURNITURE } from './furniture.js';
export { FIXTURE_KEY } from './fixtures.js';
export { STAIR_FLOORS_MM, STAIR_KEY, STAIR_SPEC, stairPlan, stairVariants, type StairEdge, type StairPlan, type StairRail, type StairRect, type StairShape, type StairStep } from './stair.js';
export { beadedPanel, roundedConsole } from './tvwall.js';
export { BED_RECIPE_KEY, BASE_KINDS, HEAD_OUTLINES, HEAD_PATTERNS, LEG_KINDS, describeRecipe, type BedRecipe, type RecipeFinish } from './bedRecipe.js';
export { COMPOSED_KEY, COMPOSED_LOOKS, composedParts, hasPoses, type ComposedLook, type ComposedPart, type ComposedPose, type ComposedSpec } from './composed.js';
export { arrangePreset, FILLER_STEP_MM, fitPreset, fitProblems, nicheOf, partLabel, PLACE_LABEL, PRESET_KEY, type PlacedComponent, type PresetComponent, type PresetFit, type PresetFitResult, type PresetPlace, type PresetSpec } from './preset.js';
export { BAY_FITTINGS, BAY_PLAN, BAY_RATES, bayParameters, fitBays, hasBaySettings, wardrobeBays, type Bay, type BayFitting } from './wardrobeBays.js';
export { chooseAlternatives, classifyFront, counterTopOf, handleZone, ownTopOf, REACH_MM, rippersUnder, shelfBays, shelfSupports, standsOnPlinth, type CounterTop, type ModuleFront, type ModuleSpec } from './nucleus.js';

export const GENERATORS: GeneratorDef[] = [
  baseUnit, wallUnit, tallUnit, wardrobe,
  nucleusModule, presetAssembly,
  shelfBay, drawerBay, hangingBay, longHang,
  falseCeiling,
  applianceProxy, sofaProxy, tableProxy, boxProxy, chairProxy, storageProxy, lampProxy, decorProp, modernFurniture, hlSofa, hlBed, bedRecipe, electricFixture,
  // a staircase for a home on two floors, and the cutout the floor above takes over it (PD, 2 Nov 2026)
  stairProp,
  surfaceSwatch, fluted, profiled, beadedPanel, roundedConsole,
  curtain, curtainBox,
  composedConcept,
  // the HomeLane Store's pieces modelled to their photos (PD, 25 Oct 2026)
  storeSofa, storeChair, storeTable, storeMandir, storeKitchen, storeHome, storeLight,
];

const byKey = new Map(GENERATORS.map((g) => [g.key, g]));

export function getGenerator(key: string | null | undefined): GeneratorDef | undefined {
  return key ? byKey.get(key) : undefined;
}

export function generatorsFor(kind: SkuKind): GeneratorDef[] {
  return GENERATORS.filter((g) => g.kinds.includes(kind));
}

/** Defaults, overridden by preview values, clamped to each parameter's range. A size asked for lands on the
 *  parameter's steps from its least (one code covers a family at its steps, PD 19 Oct 2026); its own default stays. */
export function resolveParams(defs: Parameter[], overrides: Record<string, ParamValue> = {}): Record<string, ParamValue> {
  const out: Record<string, ParamValue> = {};
  for (const d of defs) {
    let v: ParamValue = overrides[d.key] ?? d.default_value;
    if (d.type === 'number') {
      let x = typeof v === 'number' ? v : Number(v);
      if (!Number.isFinite(x)) x = Number(d.default_value) || 0;
      const asked = overrides[d.key] !== undefined && x !== Number(d.default_value);
      if (asked && d.step && d.step > 1 && d.min_value != null) x = d.min_value + Math.round((x - d.min_value) / d.step) * d.step;
      if (d.min_value != null) x = Math.max(d.min_value, x);
      if (d.max_value != null) x = Math.min(d.max_value, x);
      v = x;
    } else if (d.type === 'boolean') v = v === true || v === 'true';
    else if (d.type === 'enum' && d.options && !d.options.some((o) => o.value === v)) v = d.default_value;
    out[d.key] = v;
  }
  return out;
}

export interface BuildInput {
  generator_key?: string | null;
  width_mm?: number | null;
  depth_mm?: number | null;
  height_mm?: number | null;
  parameters: Parameter[];
  /** library modules carry their definition here; presets their parts; concepts their composed parts */
  geometry?: { module?: unknown; preset?: unknown; composed?: unknown; recipe?: unknown } | null;
  /** the version's slots: a library module plans its shelf supports for its carcass board */
  slots?: { slot_key: string; substrate_code?: string | null }[] | null;
}

export function buildGeometry(v: BuildInput, overrides: Record<string, ParamValue> = {}): GeneratorOutput | null {
  const g = getGenerator(v.generator_key);
  if (!g) return null;
  const params = resolveParams(v.parameters.length ? v.parameters : g.params, overrides);
  const carcass = v.slots?.find((x) => x.slot_key === 'carcass')?.substrate_code;
  if (carcass && params.carcass_board == null) params.carcass_board = carcass;
  const out = g.build({ params, dims: { w: v.width_mm, d: v.depth_mm, h: v.height_mm }, spec: v.geometry?.module ?? v.geometry?.preset ?? v.geometry?.composed ?? v.geometry?.recipe });
  // a wardrobe whose version carries its bays' fittings is built with them (wardrobeBays.ts)
  return hasBaySettings(params) ? fitBays(out, params) : out;
}
