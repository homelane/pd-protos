import type { Pricing, PricingModel } from './types.js';

export interface PriceLine { label: string; qty: number; unit: string; rate: number; amount: number }
export interface PriceResult { total: number; lines: PriceLine[]; complete: boolean }

const round1 = (x: number) => Math.round(x * 10) / 10;

/** Price a configured SKU from its pricing rule and the geometry's metrics. */
export function computePrice(model: PricingModel | null | undefined, pricing: Pricing, metrics: Record<string, number>): PriceResult {
  const lines: PriceLine[] = [];
  switch (model) {
    case 'fixed':
      if (pricing.mrp) lines.push({ label: 'MRP', qty: 1, unit: 'unit', rate: pricing.mrp, amount: pricing.mrp });
      break;
    case 'per_length': {
      const q = round1(metrics.length_rft ?? 0);
      if (pricing.rate_per_rft) lines.push({ label: 'Running length', qty: q, unit: 'rft', rate: pricing.rate_per_rft, amount: q * pricing.rate_per_rft });
      break;
    }
    case 'per_area': {
      const q = round1(metrics.area_sqft ?? 0);
      if (pricing.rate_per_sqft) lines.push({ label: 'Area', qty: q, unit: 'sqft', rate: pricing.rate_per_sqft, amount: q * pricing.rate_per_sqft });
      break;
    }
    case 'composite':
      if (pricing.base) lines.push({ label: 'Base', qty: 1, unit: 'unit', rate: pricing.base, amount: pricing.base });
      for (const t of pricing.terms ?? []) {
        const q = round1(metrics[t.metric] ?? 0);
        lines.push({ label: t.label, qty: q, unit: t.metric.replace(/^.*_/, ''), rate: t.rate, amount: q * t.rate });
      }
      break;
  }
  // a swap from its own settings (a wardrobe bay's fitting): the difference, more or less, at the rate
  if (lines.length) for (const t of pricing.swaps ?? []) {
    const q = round1(metrics[t.metric] ?? 0);
    if (q) lines.push({ label: t.label, qty: q, unit: t.metric.replace(/_swap$/, '').replace(/^.*_/, ''), rate: t.rate, amount: q * t.rate });
  }
  const total = Math.round(lines.reduce((a, l) => a + l.amount, 0));
  return { total, lines, complete: lines.length > 0 };
}

const inr = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 });

/** HomeLane style: no space after the symbol, Indian grouping. ₹54,990 */
export function formatINR(n: number): string {
  return inr.format(n).replace(/\s/g, '');
}
