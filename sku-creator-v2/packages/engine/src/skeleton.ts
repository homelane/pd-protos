// What a consumer that must never see a cost (SpaceCraft's deployed build, look only, a storefront) needs to work out
// quantities: the rate card's shape with every value set to 1, and items with their buying prices and cost inputs'
// rates blanked. v1's costing decides which lines a unit has by whether a rate exists, never by its value, so the
// quantities come out the same; the money comes only from selling rates. (Phase 1 checks this on every live SKU.)
import type { Rate, RateCard, VersionFull } from '@v2/geometry';

const isRate = (x: unknown): x is Rate => !!x && typeof x === 'object' && typeof (x as Rate).typical === 'number' && typeof (x as Rate).unit === 'string';

/** The card with no money in it: every rate 1 (so it still exists), no sources, and only the wastage of its pricing. */
export function skeletonCard(card: RateCard): RateCard {
  const strip = (x: unknown): unknown => {
    if (isRate(x)) return { label: x.label, unit: x.unit, low: 1, typical: 1, high: 1, sources: [] };
    if (Array.isArray(x)) return x.map(strip);
    if (x && typeof x === 'object') return Object.fromEntries(Object.entries(x).map(([k, v]) => [k, strip(v)]));
    return x;
  };
  const out = strip({ ...card, pricing: undefined }) as RateCard;
  const neutral = { discount: { min: 0, max: 0 }, margin: { floor: 0, target: 0, ceiling: 0 } };
  return {
    ...out, id: `${card.id}-skeleton`, title: 'quantities only: no costs', gst_pct: 0,
    pricing: { wastage: card.pricing.wastage, policy: neutral, multiplier: { '*': { low: 1, typical: 1, high: 1 } }, benchmarks: [] } as unknown as RateCard['pricing'],
  };
}

/** An item as a consumer gets it: whether it has a buying price and which cost inputs it has, never what they are. */
export function withoutCosts(v: VersionFull): VersionFull {
  const p = (v.pricing ?? {}) as Record<string, unknown> & { buy?: number; inputs?: { rate: number }[] };
  const pricing: Record<string, unknown> = { ...p };
  if (Number(p.buy) > 0) pricing.buy = 1;
  if (Array.isArray(p.inputs)) pricing.inputs = p.inputs.map((i) => ({ ...i, rate: i.rate > 0 ? 1 : 0 }));
  return { ...v, pricing: pricing as VersionFull['pricing'] };
}
