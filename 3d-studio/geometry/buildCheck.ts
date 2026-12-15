// The build check (PD, 21 Oct 2026: "make the system check fail a piece whose part has negative or zero size, so that
// it is able to bring it out"). A piece is built as the configurator builds it, at its own settings and at every setting
// it can be given (each number at its least and most, each option, each switch, and its sizes all at their least and
// all at their most together), and fails when any part comes out with no size or a size below nothing: drawn inside out
// in the 3D view, cut from a panel of no size, priced from nothing. Part of the system check (server repo.getBundle) and
// of what stops a version being sent for check or approved (repo.runWorkflow).

import { buildGeometry, resolveParams, getGenerator, type BuildInput, type GeneratorOutput } from './generators/index.js';
import type { Parameter, ParamValue, ValidationIssue } from './types.js';

const SIZE_KEYS = new Set(['width_mm', 'height_mm', 'depth_mm']);
const finite = (x: unknown) => typeof x === 'number' && Number.isFinite(x);
const nameOf = (p: { id: string; shape: string; cut?: { name: string } }) => (p.cut?.name ? p.cut.name.toLowerCase() : `${p.shape} ${p.id}`);

/** What is wrong with one build: nothing drawn, numbers that are not numbers, parts of no size. */
export function shapeFault(ir: GeneratorOutput | null): string | null {
  if (!ir) return 'it builds nothing';
  const parts = ir.parts.filter((p) => !p.context);
  if (!parts.length) return 'it has no parts';
  for (const p of parts) {
    if (![...p.size, ...p.at, ...(p.rot ?? [])].every(finite)) return `its ${nameOf(p)} has a size or place that is not a number`;
    if (p.size.some((x) => x <= 0)) return `its ${nameOf(p)} is ${p.size.map((x) => Math.round(x)).join(' x ')} mm`;
  }
  if (!(['w', 'h', 'd'] as const).every((k) => finite(ir.bounds[k]) && ir.bounds[k] > 0)) return `its envelope is ${ir.bounds.w} x ${ir.bounds.h} x ${ir.bounds.d} mm`;
  return null;
}

/** The settings a piece is tried at beyond its own: one at a time, then its sizes together at their least and most. */
export function settingsToTry(defs: Parameter[]): { label: string; o: Record<string, ParamValue> }[] {
  const base = resolveParams(defs), out: { label: string; o: Record<string, ParamValue> }[] = [];
  const label = (p: Parameter, x: ParamValue) => `${(p.label || p.key).toLowerCase()} ${typeof x === 'number' ? `${x}${p.unit === 'mm' ? ' mm' : ''}` : p.options?.find((o) => o.value === x)?.label ?? String(x)}`;
  for (const p of defs) {
    const xs: ParamValue[] = p.type === 'boolean' ? [true, false]
      : p.type === 'enum' ? (p.options ?? []).map((o) => o.value)
      : p.type === 'number' && p.min_value != null && p.max_value != null ? [p.min_value, p.max_value] : [];
    for (const x of xs) if (x !== base[p.key]) out.push({ label: label(p, x), o: { [p.key]: x } });
  }
  const sized = defs.filter((p) => SIZE_KEYS.has(p.key) && p.type === 'number' && p.min_value != null && p.max_value != null);
  if (sized.length > 1) {
    out.push({ label: 'every size at its least', o: Object.fromEntries(sized.map((p) => [p.key, p.min_value as number])) });
    out.push({ label: 'every size at its most', o: Object.fromEntries(sized.map((p) => [p.key, p.max_value as number])) });
  }
  return out;
}

/** The build check's findings for a version: an error at its own settings, an error naming the settings it breaks at. */
export function buildIssues(v: BuildInput): ValidationIssue[] {
  const g = getGenerator(v.generator_key);
  if (!g) return [];
  const defs = v.parameters.length ? v.parameters : g.params;
  const at = (o: Record<string, ParamValue>): string | null => {
    try { return shapeFault(buildGeometry(v, o)); } catch (e) { return `it does not build (${(e as Error).message.slice(0, 120)})`; }
  };
  const own = at({});
  if (own) return [{ level: 'error', code: 'E_BUILD_SHAPE', field: null, message: `At its own settings ${own}: the configurator draws it wrong. Check its size and settings.` }];
  const broken: string[] = [];
  let first = '';
  for (const s of settingsToTry(defs)) { const f = at(s.o); if (f) { broken.push(s.label); first ||= f; } }
  if (!broken.length) return [];
  const list = broken.length > 4 ? `${broken.slice(0, 4).join(', ')} and ${broken.length - 4} more` : broken.join(', ');
  return [{ level: 'error', code: 'E_BUILD_SETTING', field: null, message: `It builds wrong at ${list} (at the first, ${first}). A setting it is offered must build.` }];
}
