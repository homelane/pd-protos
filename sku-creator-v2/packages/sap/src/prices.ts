// Stage S3 (PD, 8 Nov 2026: "take a lot of the SKU data, pricing data, etc., of the input prices from SAP"): SAP's buying
// prices as V2's cost rows. For each cost row the crosswalk reaches, the prices of its SAP materials in the row's own
// unit (a board's sheet price over its area, an edge band's roll over its length, a rail's 3 m length over 3 m), and the
// median of them as the row's value (rule sap.cost.median): one shade's board dearer than the rest is listed, not
// averaged in quietly. Each row says which materials made it and how it compares with Latest. They go into New as cost
// rows, which an approver publishes: costs show only as margins, so no price moves (PD, 6 Nov 2026: every price from
// HomeLane's own catalogue).
import type { CostKey, Match } from './crosswalk.ts';
import type { Material, Price } from './rules.ts';

export interface KeyPrice {
  key: string; unit: string; label: string; latest: number | null; value: number; change_pct: number | null;
  materials: { code: string; name: string; price: number; unit: string; per_key_unit: number; how: string; basis: Match['basis'] }[];
  outliers: string[]; assumed: string[];
}
export interface UnitCase { rule: string; code: string; key: string; detail: string }

const SQFT_PER_SQM = 10.7639, FT_PER_M = 3.28084;
/** a sheet's area from its name (2440 x 1220 mm, 8 x 4 ft), in sq ft */
function areaOf(name: string): number | null {
  let m = /(\d{3,4})\s*[x*]\s*(\d{3,4})(?!\d)/i.exec(name);
  if (m) return (Number(m[1]) * Number(m[2])) / 92903.04;
  m = /\b(\d{1,2})\s*(?:ft|')?\s*[x*]\s*(\d{1,2})\s*(?:ft|')\b/i.exec(name) ?? /\b([4-9]|1[0-2])\s*[x*]\s*([3-6])\b/i.exec(name);
  return m ? Number(m[1]) * Number(m[2]) : null;
}
/** a length's metres from its name (3 m, 3000 mm, 3.66 mtr, a roll of 50 m) */
function lengthOf(name: string): number | null {
  let m = /(\d+(?:\.\d+)?)\s*(?:m|mtr|mtrs|metre|meter)s?\b/i.exec(name);
  if (m) return Number(m[1]);
  m = /(?<!\d)(\d{4})\s*mm(?![a-z])/i.exec(name);
  return m ? Number(m[1]) / 1000 : null;
}
/** A material's price in a cost row's unit, and how; null with why when it can't be. */
export function inUnit(p: Price, m: Material, unit: string, key = ''): { value: number; how: string } | { why: string } {
  const u = p.unit;
  if (u === unit) return { value: p.value, how: `₹${p.value.toFixed(2)} a ${u}` };
  // a set of drawer runners is their pair; a part of a kit is one of the set
  if (unit === 'pair' && u === 'set') return { value: p.value, how: `₹${p.value.toFixed(2)} a set (its pair)` };
  if (unit === 'set' && u === 'piece' && KIT[key]) return { value: p.value, how: `₹${p.value.toFixed(2)} a piece, one of the kit` };
  if (unit === 'sqft' && u === 'sqm') return { value: p.value / SQFT_PER_SQM, how: `₹${p.value.toFixed(2)} a sq m` };
  if (unit === 'sqft' && (u === 'sheet' || u === 'piece')) { const a = areaOf(m.name); return a ? { value: p.value / a, how: `₹${p.value.toFixed(2)} a ${u} of ${a.toFixed(2)} sq ft` } : { why: `priced a ${u}, and its name gives no size to make it a sq ft` }; }
  if (unit === 'm' && u === 'rft') return { value: p.value * FT_PER_M, how: `₹${p.value.toFixed(2)} a running ft` };
  if (unit === 'm' && u === 'mm') return { value: p.value * 1000, how: `₹${p.value.toFixed(4)} a mm` };
  if (unit === 'm' && (u === 'piece' || u === 'roll' || u === 'set')) { const l = lengthOf(m.name); return l ? { value: p.value / l, how: `₹${p.value.toFixed(2)} a ${u} of ${l} m` } : { why: `priced a ${u}, and its name gives no length to make it a metre` }; }
  if (unit === 'rft' && u === 'm') return { value: p.value / FT_PER_M, how: `₹${p.value.toFixed(2)} a metre` };
  return { why: `priced a ${u}, and V2's cost is a ${unit}: not the same thing` };
}
/** a cost row that is a kit of parts, one of each: its value is their sum, not their median (rule sap.cost.kit) */
export const KIT: Record<string, string> = { 'hardware.minifix': 'a cam, its bolt or twister dowel and its socket' };
const median = (xs: number[]) => { const s = [...xs].sort((a, b) => a - b), n = s.length; return n % 2 ? s[(n - 1) / 2] : (s[n / 2 - 1] + s[n / 2]) / 2; };

/** Each cost row SAP prices: from the matches given (known only, unless words are asked for too). */
export function keyPrices(o: { materials: Map<string, Material>; prices: Map<string, Price>; matches: Map<string, Match>; keys: CostKey[]; bases?: Match['basis'][] }) {
  const bases = new Set(o.bases ?? ['known', 'nucleus']);
  const byKey = new Map(o.keys.map((k) => [k.key, k]));
  const groups = new Map<string, KeyPrice['materials']>(), cases: UnitCase[] = [], assumed = new Map<string, Set<string>>();
  for (const [code, mt] of o.matches) {
    if (!bases.has(mt.basis)) continue;
    const p = o.prices.get(code), m = o.materials.get(code), k = byKey.get(mt.key);
    if (!p || !m || !k) continue;
    const x = inUnit(p, m, k.unit, k.key);
    if ('why' in x) { cases.push({ rule: 'sap.cost.unit', code, key: k.key, detail: x.why }); continue; }
    groups.set(k.key, [...(groups.get(k.key) ?? []), { code, name: m.name, price: +p.value.toFixed(4), unit: p.unit, per_key_unit: +x.value.toFixed(4), how: x.how, basis: mt.basis }]);
    for (const a of p.assumed) (assumed.get(k.key) ?? assumed.set(k.key, new Set()).get(k.key)!).add(a);
  }
  const out: KeyPrice[] = [];
  for (const [key, ms] of [...groups].sort((a, b) => a[0].localeCompare(b[0]))) {
    const k = byKey.get(key)!, kit = KIT[key], value = +(kit ? ms.reduce((a, x) => a + x.per_key_unit, 0) : median(ms.map((x) => x.per_key_unit))).toFixed(2);
    const outliers = kit ? [] : ms.filter((x) => Math.abs(x.per_key_unit / value - 1) > 0.25).map((x) => `${x.code} ${x.name}: ₹${x.per_key_unit.toFixed(2)} a ${k.unit}, ${Math.round((x.per_key_unit / value - 1) * 100)}% from the median`);
    out.push({ key, unit: k.unit, label: k.label, latest: k.value ?? null, value, change_pct: k.value ? +(((value - k.value) / k.value) * 100).toFixed(1) : null, materials: ms, outliers, assumed: [...(assumed.get(key) ?? []), ...(kit ? [`a kit: the sum of ${kit}`] : [])] });
  }
  return { keys: out, cases };
}

/** The rows for New: each with what made it. */
export const costRows = (stageId: string, ks: KeyPrice[]) => ks.map((k) => ({
  key: k.key, value: k.value, unit: k.unit, label: k.label,
  source: `SAP ${stageId}: ${k.materials.length === 1 ? `${k.materials[0].code} ${k.materials[0].name}, ${k.materials[0].how}` : `the ${KIT[k.key] ? 'sum' : 'median'} of ${k.materials.length} materials (${k.materials.slice(0, 6).map((x) => x.code).join(', ')}${k.materials.length > 6 ? ' ...' : ''})`}${k.assumed.length ? `; assumed: ${k.assumed.join('; ')}` : ''}`,
}));
