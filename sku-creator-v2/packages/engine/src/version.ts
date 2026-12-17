// A price version made from a v1 rate card: every rate as a cost row (ex GST, typical), the class policies as they
// are. Phase 1 has one city ('*', all-India), as v1's card does; city rows come in phase 2.
import type { Rate, RateCard } from '@v2/geometry';
import type { ClassPolicy, PriceVersion, RateRow } from './types.ts';

export const ENGINE_VERSION = 'v2-engine 0.1.0';

const isRate = (x: unknown): x is Rate => !!x && typeof x === 'object' && typeof (x as Rate).typical === 'number' && typeof (x as Rate).unit === 'string';
export const exGst = (r: Rate, gstPct: number) => (r.typical ?? 0) / (r.gst_included ? 1 + gstPct / 100 : 1);

/** Every rate on the card, by its path (the key v1's costing writes on each line). */
export function cardRows(card: RateCard, from = card.effective_from ?? card.compiled): RateRow[] {
  const rows: RateRow[] = [];
  const walk = (x: unknown, path: string[]) => {
    if (isRate(x)) {
      rows.push({ key: path.join('.'), unit: x.unit, value: exGst(x, card.gst_pct), city: '*', from, source: `${card.id}: ${(x.sources ?? []).join('; ') || x.note || 'no source'}`, label: x.label, ...(x.assumed ? { assumed: true } : {}) });
      return;
    }
    if (x && typeof x === 'object' && !Array.isArray(x)) for (const [k, v] of Object.entries(x)) walk(v, [...path, k]);
  };
  for (const [k, v] of Object.entries(card)) if (!['id', 'title', 'compiled', 'effective_from', 'gst_pct', 'pricing'].includes(k)) walk(v, [k]);
  return rows;
}

export function versionFromCard(card: RateCard, o: { id?: string; state?: PriceVersion['state'] } = {}): PriceVersion {
  const classes: Record<string, ClassPolicy> = {};
  for (const [c, p] of Object.entries(card.pricing.classes ?? {})) classes[c] = { discount: p.discount, margin: p.margin, decided: p.decided };
  if (!classes.modular && card.pricing.policy) classes.modular = { ...card.pricing.policy, decided: 'PD, 13 Oct 2026' };
  return {
    id: o.id ?? `pv-${card.id}`, state: o.state ?? 'latest', created: new Date().toISOString(), engine: ENGINE_VERSION,
    rates: cardRows(card), policy: { gst_pct: card.gst_pct, classes, channels: { customer: 1 }, round_to: 10 },
    source: `${card.title} (${card.id})`,
  };
}

/** The rates in force for a city: its own row beats the all-India one. Nothing comes from another version. */
export function rateIndex(rows: RateRow[], city = '*'): Map<string, RateRow> {
  const m = new Map<string, RateRow>();
  for (const r of rows) if (r.city === '*' && !m.has(r.key)) m.set(r.key, r);
  if (city !== '*') for (const r of rows) if (r.city === city) m.set(r.key, r);
  return m;
}
