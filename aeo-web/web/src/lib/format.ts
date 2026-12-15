// Rupee formatting per the HomeLane brand: no space after the symbol,
// L for lakh, Cr for crore, Indian digit grouping.

export function inr(n: number): string {
  if (n >= 1e7) return `₹${trim(n / 1e7)}Cr`;
  if (n >= 1e5) return `₹${trim(n / 1e5)}L`;
  return `₹${Math.round(n).toLocaleString('en-IN')}`;
}

export function inrRange(lo: number, hi: number): string {
  if (lo >= 1e5 && hi >= 1e5 && hi < 1e7) return `₹${trim(lo / 1e5)}L to ₹${trim(hi / 1e5)}L`;
  return `${inr(lo)} to ${inr(hi)}`;
}

export const inrFull = (n: number) => `₹${Math.round(n).toLocaleString('en-IN')}`;

const trim = (x: number) => (Math.round(x * 10) / 10).toString();
