// Draft editing rules shared by the editor (browser) and Claude's tools (server):
// a value a person states is attested by that person; a value read from a file
// by an extractor or by Claude arrives unconfirmed and must be checked.

import type { Evidence, EvidenceMethod, InterfaceLine, InterfaceType, Sku, SkuKind, VersionBody, VersionFull } from './types.js';

export interface SkuFields {
  name: string; category_code: string; brand: string | null; family_code: string | null;
  product_line_code: string | null; ontology_id: string | null;
}
export interface Draft { sku: SkuFields; body: VersionBody }

/** The editable part of a loaded SKU + version. */
export function toDraft(sku: Sku, v: VersionFull): Draft {
  return {
    sku: {
      name: sku.name, category_code: sku.category_code, brand: sku.brand ?? null, family_code: sku.family_code ?? null,
      product_line_code: sku.product_line_code ?? null, ontology_id: sku.ontology_id ?? null,
    },
    body: {
      label: v.label ?? null, generator_key: v.generator_key ?? null, mount: v.mount,
      width_mm: v.width_mm ?? null, depth_mm: v.depth_mm ?? null, height_mm: v.height_mm ?? null,
      placement: v.placement ?? {}, geometry: v.geometry ?? {}, pricing_model: v.pricing_model ?? null, pricing: v.pricing ?? {},
      notes: v.notes ?? null, parameters: v.parameters, slots: v.slots, hardware: v.hardware, interfaces: v.interfaces, evidence: v.evidence,
    },
  };
}

/** A value proposed for the draft, with where it came from. */
export interface ProposedValue {
  field_path: string;
  value: string | number;
  reference_id?: string | null;
  locator?: string | null;
  quote?: string | null;
  confidence?: 'high' | 'medium' | 'low' | null;
}

export interface EvidenceOrigin {
  method: EvidenceMethod;
  agent_run_id?: number | null;
  /** set when a person stated the value (manual); null leaves it for confirmation */
  confirmed_by?: string | null;
}

export const FIELD_PATHS = [
  'name', 'brand', 'width_mm', 'depth_mm', 'height_mm',
  'pricing.mrp', 'pricing.rate_per_rft', 'pricing.rate_per_sqft',
  'cutout.w_mm', 'cutout.h_mm', 'cutout.d_mm', 'spec.<name>',
] as const;

export const evFor = (body: VersionBody, path: string) => body.evidence.find((e) => e.field_path === path);

export function upsertEv(body: VersionBody, e: Evidence) {
  body.evidence = [...body.evidence.filter((x) => x.field_path !== e.field_path), e];
}

/** A person typed or changed this value: keep its source, attest it as manual. */
export function attest(body: VersionBody, path: string, value: unknown, actor: string) {
  const prev = evFor(body, path);
  if (prev?.method === 'derived') return;
  upsertEv(body, {
    field_path: path, value, reference_id: prev?.reference_id ?? null, locator: prev?.locator ?? null, quote: prev?.quote ?? null,
    method: 'manual', confidence: prev?.confidence ?? null, confirmed_by: actor, confirmed_at: new Date().toISOString(),
  });
}

/** Who confirms a value the system read from a page or a PDF's text and found stated there: not a person. */
export const SOURCE_CHECK = 'source check';

/** A size estimated from a photo that the Category checker has not confirmed yet: it stops the approval. */
export const unconfirmedEstimate = (e?: Evidence) => !!e && e.method === 'estimated' && !e.confirmed_by;

/** A value the system read but nobody (and no source check) has confirmed: a note for the Category checker. */
export function needsCheck(e?: Evidence) {
  return !!e && (e.method === 'ai_extracted' || e.method === 'heuristic') && !e.confirmed_by;
}

const CUTOUT_FOR_CATEGORY: [RegExp, string][] = [
  [/oven|microwave/, 'cutout.built-in-oven'], [/hob/, 'cutout.hob'], [/sink/, 'cutout.sink'], [/refrigerator|fridge/, 'niche.refrigerator'],
];

export function fieldLabel(path: string): string {
  const map: Record<string, string> = {
    name: 'Name', brand: 'Brand', width_mm: 'Width', depth_mm: 'Depth', height_mm: 'Height', 'pricing.mrp': 'MRP', pricing: 'Price',
    'pricing.rate_per_rft': 'Rate per running foot', 'pricing.rate_per_sqft': 'Rate per square foot',
    'cutout.w_mm': 'Cutout width', 'cutout.h_mm': 'Cutout height', 'cutout.d_mm': 'Cutout depth',
  };
  if (map[path]) return map[path];
  if (path.startsWith('spec.')) return path.slice(5).replace(/_/g, ' ');
  if (path.startsWith('param.')) return `Parameter ${path.slice(6)}`;
  if (path.startsWith('interface.')) return path.slice(10).replace(/\.(requires|provides)$/, ' ($1)');
  if (path.startsWith('slot.')) return `Finish ${path.slice(5)}`;
  return path;
}

/**
 * Put a value into the draft with its evidence. Returns the evidence path it
 * was recorded under, or null when the value does not apply to this SKU.
 */
export function applyValue(d: Draft, f: ProposedValue, origin: EvidenceOrigin, kind: SkuKind, interfaceTypes: InterfaceType[]): string | null {
  const ev = (path: string, value: unknown): Evidence => ({
    field_path: path, value, reference_id: f.reference_id ?? null, locator: f.locator ?? null, quote: f.quote ?? null,
    method: origin.method, confidence: f.confidence ?? null, agent_run_id: origin.agent_run_id ?? null,
    confirmed_by: origin.confirmed_by ?? null, confirmed_at: origin.confirmed_by ? new Date().toISOString() : null,
  });
  const b = d.body;
  const n = typeof f.value === 'number' ? f.value : Number(String(f.value).replace(/,/g, ''));
  const put = (path: string, value: unknown) => { upsertEv(b, ev(path, value)); return path; };
  switch (f.field_path) {
    case 'name': d.sku.name = String(f.value); return put('name', f.value);
    case 'brand': d.sku.brand = String(f.value); return put('brand', f.value);
    case 'width_mm': case 'depth_mm': case 'height_mm': {
      if (!Number.isFinite(n) || n <= 0) return null;
      if (kind === 'parametric') {
        const p = b.parameters.find((x) => x.key === f.field_path);
        if (!p) return null;
        p.default_value = n;
        return put(`param.${p.key}`, n);
      }
      if (kind === 'hosted') return null;
      b[f.field_path] = n;
      return put(f.field_path, n);
    }
    case 'pricing.mrp': case 'pricing.rate_per_rft': case 'pricing.rate_per_sqft': {
      if (!Number.isFinite(n) || n <= 0) return null;
      const key = f.field_path.slice(8) as 'mrp' | 'rate_per_rft' | 'rate_per_sqft';
      b.pricing_model = key === 'mrp' ? 'fixed' : key === 'rate_per_rft' ? 'per_length' : 'per_area';
      b.pricing = { [key]: n };
      return put('pricing', b.pricing);
    }
  }
  const cut = /^cutout\.([whd])_mm$/.exec(f.field_path);
  if (cut) {
    if (!Number.isFinite(n) || n <= 0) return null;
    const key = `${cut[1]}_mm`;
    let line: InterfaceLine | undefined = b.interfaces.find((i) => i.role === 'requires' && interfaceTypes.find((t) => t.code === i.interface_code)?.spec_keys.includes(key));
    if (!line) {
      const code = CUTOUT_FOR_CATEGORY.find(([re]) => re.test(d.sku.category_code))?.[1]
        ?? interfaceTypes.find((t) => t.spec_keys.includes(key))?.code;
      if (!code) return null;
      line = { interface_code: code, role: 'requires', spec: {} };
      b.interfaces = [...b.interfaces, line];
    }
    line.spec = { ...line.spec, [key]: n };
    return put(`interface.${line.interface_code}.requires`, line.spec);
  }
  if (/^spec\.[a-z][a-z0-9_]*$/.test(f.field_path)) return put(f.field_path, f.value);
  return null;
}
