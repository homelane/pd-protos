// Price lists by date and city (PD's list, 20 Oct 2026: price lists with dates, cities and surcharges, and a price owner
// separate from the Category check). A SKU's list price is the Category team's, on its live version: the base. A price
// list, set by the price owner, adjusts it for a city (or every city) from a date: surcharges on all SKUs or one category
// (a percentage, or rupees a unit), and a price of its own for a SKU where the city needs one. A list goes live only when
// a price owner approves it; the latest one in force for the city on the day wins, a city's own before an all-India one.
// A price under its unit's margin floor is refused (PD, 13 Oct 2026: never below the floor).

export interface PriceSurcharge { applies_to: string; pct: number | null; flat: number | null; reason: string }
export interface PriceListLine { sku_id: string; mrp: number; reason: string | null }
export interface PriceListLive {
  id: number; name: string; city: string | null; effective_from: string; effective_to: string | null;
  surcharges: PriceSurcharge[]; lines: PriceListLine[];
}
export interface PriceResolved {
  mrp: number; base: number;
  list: { id: number; name: string; city: string | null; effective_from: string } | null;
  /** how the price was reached: the line, or each surcharge applied */
  how: string[];
}

const day = (s: string) => s.slice(0, 10);

/** The list in force for a city on a day: published lists only (the caller passes those); the city's own before an
 *  all-India one, then the latest to take effect. */
export function listInForce(lists: PriceListLive[], city: string | null, on: string): PriceListLive | null {
  const d = day(on), c = (city ?? '').trim().toLowerCase();
  const live = lists.filter((l) => day(l.effective_from) <= d && (!l.effective_to || day(l.effective_to) >= d) && (!l.city || l.city.trim().toLowerCase() === c));
  return live.sort((a, b) => Number(!!b.city) - Number(!!a.city) || day(b.effective_from).localeCompare(day(a.effective_from)) || b.id - a.id)[0] ?? null;
}

/** A SKU's price in a city on a day: its own line in the list in force, else its base with the list's surcharges. */
export function resolvePrice(base: number, sku: { id: string; category_code: string }, lists: PriceListLive[], city: string | null, on: string): PriceResolved {
  const l = listInForce(lists, city, on);
  if (!l) return { mrp: base, base, list: null, how: ['the list price (no price list in force)'] };
  const ref = { id: l.id, name: l.name, city: l.city, effective_from: day(l.effective_from) };
  const line = l.lines.find((x) => x.sku_id === sku.id);
  if (line) return { mrp: line.mrp, base, list: ref, how: [`its price in ${l.name}${line.reason ? `: ${line.reason}` : ''}`] };
  const applies = l.surcharges.filter((s) => s.applies_to === 'all' || s.applies_to === sku.category_code);
  let mrp = base;
  const how: string[] = [];
  for (const s of applies) {
    const add = (s.pct ? base * s.pct / 100 : 0) + (s.flat ?? 0);
    mrp += add;
    how.push(`${s.pct ? `${s.pct > 0 ? '+' : ''}${s.pct}%` : ''}${s.pct && s.flat ? ' and ' : ''}${s.flat ? `₹${s.flat.toLocaleString('en-IN')}` : ''} ${s.applies_to === 'all' ? 'on every SKU' : `on ${s.applies_to}`}: ${s.reason}`);
  }
  // prices round to the rupee
  return { mrp: Math.round(mrp), base, list: ref, how: how.length ? how : [`the list price (${l.name} has no surcharge for it)`] };
}

/** What stops a price list going live: a surcharge with no amount or reason, a discount (surcharges add; a lower price
 *  is a line of its own, checked against the floor), dates the wrong way round. */
export function priceListIssues(l: { name: string; effective_from: string; effective_to: string | null; surcharges: PriceSurcharge[]; lines: PriceListLine[] }): string[] {
  const out: string[] = [];
  if (!l.name.trim()) out.push('The list has no name.');
  if (l.effective_to && day(l.effective_to) < day(l.effective_from)) out.push(`It ends (${day(l.effective_to)}) before it starts (${day(l.effective_from)}).`);
  for (const s of l.surcharges) {
    if (!s.pct && !s.flat) out.push(`A surcharge on ${s.applies_to} has no amount.`);
    if ((s.pct ?? 0) < 0 || (s.flat ?? 0) < 0) out.push(`A surcharge on ${s.applies_to} takes money off: a lower price is a SKU's own line, checked against its margin floor.`);
    if (!s.reason.trim()) out.push(`A surcharge on ${s.applies_to} gives no reason.`);
  }
  for (const x of l.lines) if (!(x.mrp > 0)) out.push('A line has no price.');
  if (!l.surcharges.length && !l.lines.length) out.push('The list changes no price: add a surcharge or a line.');
  return out;
}

/** The cities HomeLane sells in, as the module library lists them (Families.csv), the first 30 */
export const HL_CITIES = ['Bengaluru', 'Hyderabad', 'Chennai', 'Mumbai', 'Pune', 'NCR', 'Kolkata', 'Ahmedabad', 'Coimbatore', 'Surat', 'Lucknow', 'Mangalore',
  'Madurai', 'Ranchi', 'Indore', 'Mysore', 'Visakhapatnam', 'Bhubaneswar', 'Kochi', 'Jaipur', 'Vijayawada', 'Salem', 'Nagpur', 'Trichy', 'Tiruppur', 'Tirupati',
  'Patna', 'Nashik', 'Chandigarh', 'Guwahati'];
