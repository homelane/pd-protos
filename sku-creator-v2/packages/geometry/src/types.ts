// Shared domain types: the API shape of a SKU definition, used by server and web.
// Mirrors db/schema.sql. All dimensions are millimetres; all prices are INR.

export type SkuKind = 'parametric' | 'hosted' | 'fixed' | 'surface' | 'site';
/** catalogue: a HomeLane product, from its CID, PID or store listing. concept: made from an outside photo, so a
 *  design can show it; its size and price still come from a link or the person, never from the photo. */
export type SkuOrigin = 'catalogue' | 'concept';
export type SkuStatus = 'draft' | 'current' | 'discontinued' | 'archived';
export type VersionState = 'draft' | 'in_review' | 'published' | 'superseded';
export type MountType = 'floor' | 'wall' | 'ceiling' | 'countertop' | 'hosted' | 'none';
export type ParamType = 'number' | 'enum' | 'boolean' | 'text';
export type ParamScope = 'sku' | 'host';
export type PricingModel = 'fixed' | 'per_length' | 'per_area' | 'composite';
/** estimated: a size Claude estimated from a photo (PD, 12 Oct 2026); the Category checker confirms it before it goes live */
export type EvidenceMethod = 'ai_extracted' | 'heuristic' | 'manual' | 'derived' | 'default' | 'estimated';
export type ReferenceType =
  | 'cid' | 'pid' | 'spec_sheet' | 'photo' | 'brochure' | 'drawing' | 'url' | 'catalogue_doc' | 'sample' | 'other';
export type AssetRole =
  | 'model' | 'model_lod1' | 'model_lod2' | 'plan_symbol' | 'elevation' | 'thumbnail' | 'usdz' | 'dxf';

export const SKU_KINDS: SkuKind[] = ['parametric', 'hosted', 'fixed', 'surface', 'site'];

export type ParamValue = number | string | boolean;

export interface ParamOption { value: string; label: string }

export interface Parameter {
  key: string;
  label: string;
  type: ParamType;
  scope: ParamScope;
  unit?: string | null;
  min_value?: number | null;
  max_value?: number | null;
  step?: number | null;
  options?: ParamOption[] | null;
  default_value: ParamValue;
  sort_order?: number;
}

export interface SlotOption { finish_code: string; shade_code: string | null }

export interface MaterialSlot {
  slot_key: string;
  label: string;
  substrate_code?: string | null;
  default_shade_code?: string | null;
  options: SlotOption[];
  sort_order?: number;
}

/** a fitting the unit uses: its make (hardware_code), and since 20 Oct 2026 its model and the maker's part number */
export interface HardwareLine { hardware_code: string; component: string; qty_rule?: string | null; model?: string | null; part_no?: string | null }

export interface InterfaceLine {
  interface_code: string;
  role: 'provides' | 'requires';
  spec: Record<string, number>;
}

export interface Evidence {
  field_path: string;
  value?: unknown;
  reference_id?: string | null;
  locator?: string | null;
  quote?: string | null;
  method: EvidenceMethod;
  confidence?: 'high' | 'medium' | 'low' | null;
  agent_run_id?: number | null;
  confirmed_by?: string | null;
  confirmed_at?: string | null;
}

export interface PricingTerm { label: string; metric: string; rate: number }

/** The kind of thing a piece is, for its markup (priceRule.ts): each class has its own discount band in SpaceCraft and
 *  its own margin to hold at the deepest of it. */
export type PriceClass = 'modular' | 'services' | 'furnishings' | 'furniture' | 'appliances';

/** One input cost of a piece not made from a cut list (PD, 21 Oct 2026: "take the input material costs, then put the
 *  markup on top of it"): what it costs us, ex GST, per one of a measure of the piece. */
export interface CostInput {
  label: string;
  /** a metric of the piece (area_sqft, length_rft, panels, fabric_m) or 'units' for the piece itself */
  metric: string;
  /** ex GST, per one of the metric */
  rate: number;
  /** the class it is marked up in when not the piece's own (a ceiling's downlights, a TV wall's cove light) */
  class?: PriceClass;
  /** where the rate comes from: a rate card path (site.paint_sqft) or the source's own words */
  source?: string;
}

export interface Pricing {
  mrp?: number;            // fixed
  rate_per_rft?: number;   // per_length (running foot of width)
  rate_per_sqft?: number;  // per_area
  base?: number;           // composite
  terms?: PricingTerm[];   // composite: metric x rate
  /** any model: what a setting other than its own adds or takes off, metric x rate (a wardrobe bay's fitting swapped:
   *  its metrics *_swap are nothing at its own settings, so its price there is its price) */
  swaps?: PricingTerm[];
  /** what it costs us, line by line, when it is not made from a cut list: priced by the rule (priceRule.ts) */
  inputs?: CostInput[];
  /** a bought piece's buying price, ex GST, from procurement: its one cost input */
  buy?: number;
  /** a branded product with an MRP, resold (a wallpaper roll): bought, whatever its class, so its cost is its buying
   *  price, not a market recipe */
  bought?: boolean;
}

export interface ModelGeometry {
  asset_id: string;
  storage_key: string;
  bbox_m: { x: number; y: number; z: number };
  min_m: [number, number, number];
  rot_y_deg: number;
  uniform_scale: number;
  mismatch_pct: { w: number | null; h: number | null; d: number | null };
  max_mismatch_pct: number | null;
}

export interface VersionGeometry {
  model?: ModelGeometry;
  /** library modules: the Nucleus definition the generator builds from */
  module?: import('./generators/nucleus.js').ModuleSpec;
  /** presets: the live SKUs they put together */
  preset?: import('./generators/preset.js').PresetSpec;
  /** concepts: the parts that make the item look like its photo (concept.composed@1) */
  composed?: import('./generators/composed.js').ComposedSpec;
  /** a bed described as a recipe (furniture.bedRecipe@1): what the Create chat reads off a store page and its photos */
  recipe?: import('./generators/bedRecipe.js').BedRecipe;
  /** curtains (furnishing.curtain@1): the fabric designs it can be made up in, the first its own (add-fabrics) */
  fabrics?: CurtainFabric[];
  /** a HomeLane Store item as the store lists it (hlstore:ingest, PD 7 Nov 2026): no generator reads it */
  store?: StoreListing;
}

/** What the HomeLane Store says of an item V2 holds from it: its family (a configurable product and its variants, or the
 *  item alone), the group of the store's tree it sits in, its options in that family, the unit it is sold by and what the
 *  store shows a customer of it. Never a cost. */
export interface StoreListing {
  store_sku: string;
  family: string;
  family_name: string;
  family_kind: 'configurable' | 'single';
  group: string;
  options: Record<string, string>;
  unit: string;
  unit_per?: string | null;
  brand?: string | null;
  url?: string | null;
  images: string[];
  attrs: Record<string, string>;
}

/** A curtain's fabric design: its colour (a pattern's ground; accent its print), its own price per panel and its
 *  swatch (a photo reference on the SKU). */
export interface CurtainFabric {
  id: string; name: string; colour: string; accent?: string; pattern: 'solid' | 'stripe' | 'check' | 'floral' | 'trellis' | string;
  panel_price: number; store_sku?: string; url?: string; photo_ref?: string;
}

/** The room a styling prop dresses in SpaceCraft (a kettle in the kitchen, a vase in the living room, art on a wall). */
// 'stair': a staircase, on the floor of a home on two floors (PD, 2 Nov 2026)
export type PropZone = 'kitchen' | 'living' | 'bedroom' | 'bath' | 'wall' | 'stair';
export const PROP_ZONES: PropZone[] = ['kitchen', 'living', 'bedroom', 'bath', 'wall', 'stair'];

export interface Placement {
  clearance_mm?: { front?: number; sides?: number; top?: number; back?: number };
  host?: string;
  snap?: 'wall-back' | 'floor' | 'ceiling' | 'none';
  /** décor: the room SpaceCraft styles with it */
  zone?: PropZone;
}

/** The editable body of a version (what the creator saves). */
export interface VersionBody {
  label?: string | null;
  generator_key?: string | null;
  mount: MountType;
  width_mm?: number | null;
  depth_mm?: number | null;
  height_mm?: number | null;
  placement: Placement;
  geometry: VersionGeometry;
  pricing_model?: PricingModel | null;
  pricing: Pricing;
  notes?: string | null;
  parameters: Parameter[];
  slots: MaterialSlot[];
  hardware: HardwareLine[];
  interfaces: InterfaceLine[];
  evidence: Evidence[];
}

export interface VersionAsset { role: AssetRole; asset_id: string; storage_key: string; file_name: string; mime_type: string }

export interface VersionFull extends VersionBody {
  id: string;
  sku_id: string;
  version_no: number;
  state: VersionState;
  created_at: string;
  updated_at: string;
  submitted_at?: string | null;
  published_at?: string | null;
  /** the rule set the system check ran when it was sent for check, and when it was approved (rules/ruleset.ts) */
  submitted_rules?: string | null;
  published_rules?: string | null;
  assets: VersionAsset[];
  /** maker-checker: who created the version and who else saved it */
  created_by?: string | null;
  edited_by?: string[];
  /** closed to new designs (PD, 7 Nov 2026: an item New can't price is closed, each with the rule that says why): a design
   *  that has it keeps it, a new one is not offered it; opened again when a dump prices it */
  closed?: { why: string; rule: string | null; at: string; by: string } | null;
}

export interface Sku {
  id: string;
  code: string;
  name: string;
  kind: SkuKind;
  origin?: SkuOrigin;
  category_code: string;
  category_name?: string;
  product_line_code?: string | null;
  brand?: string | null;
  family_code?: string | null;
  ontology_id?: string | null;
  /** the codes it was known by before it was re-coded to its family code (oldest first) */
  aliases?: string[];
  status: SkuStatus;
  current_version_id?: string | null;
  created_at?: string;
  updated_at?: string;
}

export interface ReferenceDoc {
  id: string;
  sku_id: string;
  asset_id?: string | null;
  ref_type: ReferenceType;
  title: string;
  url?: string | null;
  source_path?: string | null;
  notes?: string | null;
  storage_key?: string | null;
  mime_type?: string | null;
  created_at: string;
}

export interface ValidationIssue { level: 'error' | 'warning'; code: string; field: string | null; message: string }

export interface ReviewEvent { id: number; action: string; actor: string; comment?: string | null; created_at: string; version_no?: number | null }

export interface InterfaceMatch {
  interface_code: string;
  role: 'provides' | 'requires';
  other_sku_id: string;
  other_code: string;
  other_name: string;
  other_state: VersionState;
  fits: boolean;
  detail: Record<string, { required: number | null; provided: number | null }> | null;
}

/** A field proposed by an extractor (AI or heuristic), not yet applied. */
export interface ExtractedField {
  field_path: string;
  value: string | number;
  unit?: string | null;
  reference_id?: string | null;
  locator?: string | null;
  quote?: string | null;
  confidence: 'high' | 'medium' | 'low';
}

export interface ExtractionResult {
  agent_run_id: number | null;
  method: 'ai_extracted' | 'heuristic';
  fields: ExtractedField[];
  suggestion?: {
    kind?: SkuKind | null; category_code?: string | null; generator_key?: string | null;
    name?: string | null; brand?: string | null; rationale?: string | null;
    generator_params?: { key: string; value: string; reason: string }[];
  };
  notes: string[];
}

export interface Shade {
  code: string; finish_code: string; name: string; preview_hex: string | null; status: SkuStatus;
  /** where a shade not on the Core Finish Sheet comes from, e.g. "homelane.com designs (code pending)" */
  source?: string | null; source_url?: string | null;
}
export interface Finish { code: string; name: string; ontology_id: string | null }
export interface Category { id: number; code: string; name: string; parent_id: number | null; parent_code?: string | null; product_line_code: string | null; default_kind: SkuKind | null; ontology_id: string | null }
export interface InterfaceType { code: string; name: string; description: string | null; spec_keys: string[] }

export interface Meta {
  ai: {
    enabled: boolean; model: string | null; reason: string;
    /** display name, e.g. "Claude Sonnet 5.5"; list price in USD per million tokens */
    model_label: string | null; price: { input: number; output: number } | null;
    /** a chat stops calling Claude once it has spent this much */
    chat_budget_usd: number;
  };
  categories: Category[];
  product_lines: { code: string; name: string }[];
  materials: { code: string; name: string; family: string }[];
  finishes: Finish[];
  shades: Shade[];
  hardware: { code: string; name: string }[];
  interface_types: InterfaceType[];
}
