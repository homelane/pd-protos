// HomeLane's HDS lines: what each earns, from HDS Margin Monitor (Install), FY 26-27, Apr-Sep (PD's sheet, its Monitor
// tab as copied 1 Nov 2026; shared 7 Nov 2026). A HomeLane Store item's cost is assumed from its line until Valence gives
// its buying price (decision 24), and so is a service SpaceCraft prices itself (paint, a false ceiling).
//
// Which number (PD, 8 Nov 2026, correction 1 of docs/catalogue-management.md): a line's margin on order value is after
// HomeLane's discount, and a store price is a list price, before the quote's. So a list price is costed by the line's
// cost to MRP (1 less its margin on MRP): at the line's own discount that gives its margin on order value back (the
// test checks every line). Until 8 Nov V2 took the margin on order value off the list price, which overstated every
// HDS cost (furniture's most of all). A price version holds the table as its `hds` layer; one
// without it prices as it did.
export const HDS_SOURCE = 'HDS Margin Monitor (Install) FY 26-27, Apr-Sep (PD, 7 Nov 2026)';
export const HDS_PERIOD = 'FY26-27 Apr-Sep 2026';

/** One line as the sheet gives it over the period: amounts in ₹ crore, the rest as fractions (the sheet's own
 *  percentages, each month's weighted by its amount, so a small line's stay right where its rounded amounts don't). */
export interface HdsRow { mrp_cr: number; disc: number; ov_cr: number; cost_cr: number; margin_mrp: number; margin_ov: number; kind: 'total' | 'category' | 'line' }
export type HdsTable = Record<string, HdsRow>;
const r = (kind: HdsRow['kind'], mrp_cr: number, disc: number, ov_cr: number, cost_cr: number, margin_mrp: number, margin_ov: number): HdsRow => ({ mrp_cr, disc, ov_cr, cost_cr, margin_mrp, margin_ov, kind });

/** The whole table for FY26-27 Apr-Sep 2026, every row the sheet's Monitor tab has. */
/* confidential: set in the price version, not in this public copy (every amount, discount and margin below is 0 here) */
export const HDS_FY: HdsTable = {
  'Total': r('total', 0, 0, 0, 0, 0, 0),
  'Total without NVAS': r('total', 0, 0, 0, 0, 0, 0),
  'Total without furniture': r('total', 0, 0, 0, 0, 0, 0),
  'Traded Goods': r('category', 0, 0, 0, 0, 0, 0),
  'Appliances': r('line', 0, 0, 0, 0, 0, 0),
  'Wallpaper': r('line', 0, 0, 0, 0, 0, 0),
  'Flooring': r('line', 0, 0, 0, 0, 0, 0),
  'Lighting': r('line', 0, 0, 0, 0, 0, 0),
  'Services': r('category', 0, 0, 0, 0, 0, 0),
  'Civil': r('line', 0, 0, 0, 0, 0, 0),
  'Demolition': r('line', 0, 0, 0, 0, 0, 0),
  'Counter top material': r('line', 0, 0, 0, 0, 0, 0),
  'Counter top services': r('line', 0, 0, 0, 0, 0, 0),
  'Electrical': r('line', 0, 0, 0, 0, 0, 0),
  'False Ceiling': r('line', 0, 0, 0, 0, 0, 0),
  'Painting': r('line', 0, 0, 0, 0, 0, 0),
  'Plumbing': r('line', 0, 0, 0, 0, 0, 0),
  'Services TG': r('line', 0, 0, 0, 0, 0, 0),
  'Custom': r('category', 0, 0, 0, 0, 0, 0),
  'Custom Services': r('line', 0, 0, 0, 0, 0, 0),
  'Custom Works': r('line', 0, 0, 0, 0, 0, 0),
  'Furniture': r('category', 0, 0, 0, 0, 0, 0),
  'Loose furniture (first row)': r('line', 0, 0, 0, 0, 0, 0),
  'Loose furniture (second row)': r('line', 0, 0, 0, 0, 0, 0),
  'Cleaning': r('category', 0, 0, 0, 0, 0, 0),
  'Miscellaneous': r('category', 0, 0, 0, 0, 0, 0),
};
/** the names V2 gave the 3 categories before 8 Nov 2026 (a project line may still send them) */
const ALIAS: Record<string, string> = { 'traded goods (all)': 'Traded Goods', 'services (all)': 'Services', 'furniture (all)': 'Furniture' };
const canon = (name: string) => ALIAS[name.trim().toLowerCase()] ?? Object.keys(HDS_FY).find((n) => n.toLowerCase() === name.trim().toLowerCase()) ?? null;

/** The HDS line a V2 category is on: the first that reaches it wins. */
export const HDS_MATCH: [RegExp, string][] = [
  [/^services\.painting/, 'Painting'], [/^services\.false-ceiling/, 'False Ceiling'], [/^services\.electrical/, 'Electrical'], [/^services\.civil/, 'Civil'],
  [/^services\.demolition/, 'Demolition'], [/^services\.counter-top-material/, 'Counter top material'], [/^services\.counter-top-services/, 'Counter top services'],
  [/^services\.plumbing/, 'Plumbing'], [/^services\./, 'Services'], [/^decor\.wallpapers/, 'Wallpaper'], [/^decor\.flooring/, 'Flooring'],
  [/lighting|lights/, 'Lighting'], [/^appliances\./, 'Appliances'], [/^decor\./, 'Traded Goods'], [/^custom\./, 'Custom Works'], [/^furniture\./, 'Furniture'],
];

/** A line as V2 uses it: its name, its discount, its margins and the share of a list price that is its cost. */
export interface HdsLine { name: string; disc: number; margin_mrp: number; margin_ov: number; cost_to_mrp: number }
const line = (name: string, row: HdsRow | undefined): HdsLine | null => (row ? { name, disc: row.disc, margin_mrp: row.margin_mrp, margin_ov: row.margin_ov, cost_to_mrp: +(1 - row.margin_mrp).toFixed(4) } : null);
/** The line a category is on, from a version's table (else the sheet's). */
export function hdsOf(category: string, table: HdsTable = HDS_FY): HdsLine | null {
  const name = HDS_MATCH.find(([re]) => re.test(category))?.[1];
  return name ? line(name, table[name]) : null;
}
/** A line by its name (Painting, False Ceiling, Furniture ...), from a version's table (else the sheet's). */
export function hdsNamed(name: string, table: HdsTable = HDS_FY): HdsLine | null {
  const n = canon(name);
  return n ? line(n, table[n]) : null;
}
/** What a list price (without GST) costs on a line: the price times the line's cost to MRP. */
export const hdsCost = (listExGst: number, l: HdsLine) => listExGst * l.cost_to_mrp;
/** What V2's reading gives back at a discount: the margin on order value when the line is sold at that discount. */
export const hdsMarginAt = (l: HdsLine, disc: number) => 1 - l.cost_to_mrp / (1 - disc);
/** an item's own cost is assumed (from an HDS line or a class margin), not a buying price */
export const isAssumedCost = (source: unknown) => /HDS Margin Monitor|assumed/i.test(String(source ?? ''));

// Before 8 Nov 2026: a line as [category match, name, margin on order value]. Kept for the HomeLane Store's build, whose
// item inputs were written by it, and for a version without the `hds` layer.
const OV = (name: string) => HDS_FY[name].margin_ov;
export const HDS_LINE: [RegExp, string, number][] = HDS_MATCH.map(([re, n]) => [re, n === 'Traded Goods' || n === 'Services' || n === 'Furniture' ? `${n} (all)` : n, OV(n)]);
/** The line a category is on, its name and margin on order value (before 8 Nov 2026). */
export const hdsLine = (category: string) => HDS_LINE.find(([re]) => re.test(category)) ?? null;
/** A line by its name, its margin on order value (before 8 Nov 2026). */
export const hdsByName = (name: string) => { const n = canon(name); return n ? HDS_LINE.find(([, x]) => canon(x) === n) ?? null : null; };
