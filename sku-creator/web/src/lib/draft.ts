// Browser side of the draft: build it from a server bundle. The editing rules
// themselves (evidence, applying extracted values) live in @sku/core so the
// editor and Claude's tools behave the same.

import { applyValue, toDraft, type Draft, type ExtractedField, type Meta, type SkuKind } from '@sku/core';
import type { Bundle } from './api';

export { attest, evFor, fieldLabel, needsCheck, upsertEv, type Draft, type SkuFields } from '@sku/core';

export function draftFrom(b: Bundle): Draft {
  return toDraft(b.sku, b.version);
}

/** Put an extracted value into the draft, with unconfirmed evidence. Returns false when it does not apply. */
export function applyExtracted(d: Draft, f: ExtractedField, method: 'ai_extracted' | 'heuristic', runId: number | null, kind: SkuKind, meta: Meta): boolean {
  return applyValue(d, f, { method, agent_run_id: runId }, kind, meta.interface_types) !== null;
}

export function clone<T>(x: T): T { return structuredClone(x); }
