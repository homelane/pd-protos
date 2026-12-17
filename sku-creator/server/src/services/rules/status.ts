// Rules, no AI: where each value on a draft came from. Shown under every chat
// turn so the person can see, without trusting the model's wording, which
// values a file stated, which they told us, and which are still a template's
// defaults.

import { fieldLabel, needsCheck, SOURCE_CHECK, type Evidence, type Parameter, type ValidationIssue } from '@sku/core';

export interface SkuStatus {
  code: string;
  name: string;
  /** values a file stated, e.g. "Width 600" */
  from_files: string[];
  /** values the person gave in chat or the editor */
  from_you: string[];
  /** sizes still at the template's defaults: not from any source */
  defaults: string[];
  /** values read from files the system could not check against them (a photo, a drawing): notes for the Category checker */
  to_confirm: number;
  /** values read from a page or a PDF's text and found stated there: confirmed by the source check */
  checked?: number;
  /** sent for Category check when the chat finished */
  sent?: boolean;
  /** sizes estimated from a photo: the Category checker confirms them before it goes live */
  estimated?: string[];
  /** what blocks review */
  to_fix: string[];
}

interface BundleLike {
  sku: { code: string; name: string; kind: string };
  version: { parameters: Parameter[]; evidence: Evidence[]; width_mm?: number | null; depth_mm?: number | null; height_mm?: number | null };
  validation: ValidationIssue[];
}

const label = (path: string, params: Parameter[]) => {
  if (path.startsWith('param.')) return params.find((p) => p.key === path.slice(6))?.label ?? fieldLabel(path);
  if (path.startsWith('slot.')) return `${path.slice(5)} finish`;
  return fieldLabel(path);
};

function show(e: Evidence, params: Parameter[]): string {
  const v = e.value;
  const value = v && typeof v === 'object'
    ? Object.entries(v as Record<string, unknown>).map(([k, x]) => (k === 'mrp' ? `₹${Number(x).toLocaleString('en-IN')}` : `${k.replace(/_mm$|^rate_per_/, '')} ${x}`)).join(', ')
    : String(v ?? '');
  return `${label(e.field_path, params)} ${value}`.trim();
}

export function skuStatus(b: BundleLike): SkuStatus {
  const { parameters, evidence } = b.version;
  const real = evidence.filter((e) => e.method !== 'derived' && e.method !== 'default');
  const has = new Set(real.map((e) => e.field_path));
  const sizes = parameters.filter((p) => p.type === 'number' && p.unit === 'mm' && p.scope !== 'host');
  const defaults = b.sku.kind === 'parametric'
    ? sizes.filter((p) => !has.has(`param.${p.key}`)).map((p) => `${p.label.replace(/\s*\(.*\)$/, '')} ${p.default_value}`)
    : [];
  return {
    code: b.sku.code,
    name: b.sku.name,
    from_files: real.filter((e) => e.reference_id && e.method !== 'estimated').map((e) => show(e, parameters)),
    estimated: real.filter((e) => e.method === 'estimated' && !e.confirmed_by).map((e) => show(e, parameters)),
    from_you: real.filter((e) => !e.reference_id && e.method === 'manual').map((e) => show(e, parameters)),
    defaults,
    to_confirm: evidence.filter(needsCheck).length,
    checked: evidence.filter((e) => e.confirmed_by === SOURCE_CHECK).length,
    to_fix: b.validation.filter((v) => v.level === 'error').map((v) => v.message),
  };
}
