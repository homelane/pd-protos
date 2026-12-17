// One sizing for a Nucleus module (PD, 6 Nov 2026: "integrate all non-standard sizes as part of standard sizing ...
// wherever it is applicable to whichever module"). Nucleus keeps two kinds of size: standard sizes listed one by one,
// and non-standard sizes a module may allow in its range at a step. V2 keeps one. For each dimension:
//   - grid: the range at its step, plus any listed size off that grid (a size Nucleus sells is never lost);
//   - list: the listed sizes alone, where the module allows no other;
//   - none: nothing it can be built at.
// Where the listed sizes of two or more list dimensions are not every combination of each other, those combinations are
// kept. Each choice is named by the rule that made it, so a module's sizing can always say why.
export interface DimIn { min: number | null; max: number | null; allow: boolean; step: number | null; listed: number[] }
export type DimSizing =
  | { kind: 'grid'; min: number; max: number; step: number; extra: number[]; rules: string[] }
  | { kind: 'list'; values: number[]; rules: string[] }
  | { kind: 'none'; rules: string[] };
export interface ModuleSizing { W: DimSizing; H: DimSizing; D: DimSizing; combos: number[][] | null; rules: string[] }

/** sizes compared in tenths of a millimetre, so a 0.5 mm step or a 718.5 mm size stays exact */
const t = (x: number) => Math.round(x * 10);
const gcd = (a: number, b: number): number => (b ? gcd(b, a % b) : a);
/** the common gap of sorted sizes (in tenths), or 0 */
function gap(sorted: number[]): number {
  let g = 0;
  for (let i = 1; i < sorted.length; i++) g = gcd(g, t(sorted[i]) - t(sorted[i - 1]));
  return g;
}

export function dimSizing(d: DimIn): DimSizing {
  const rules: string[] = [];
  const listed = [...new Set(d.listed.filter((x) => x > 0))].sort((a, b) => a - b);
  let allow = d.allow, step = d.step && d.step > 0 ? t(d.step) : 0;
  const lo = d.min && d.min > 0 ? t(d.min) : 0;
  let hi = d.max && d.max > 0 ? t(d.max) : 0;
  if (allow && !step) {
    // allowed with no step: the step its listed sizes keep; with too few to tell, the listed sizes only
    rules.push('nx.size.no-step');
    step = listed.length >= 3 ? gap(listed) : 0;
    if (!step) allow = false;
  }
  if (allow && (!lo || !hi || hi < lo)) { rules.push('nx.size.range'); allow = false; }
  if (allow) {
    rules.push('nx.size.one');
    if ((hi - lo) % step) { hi = lo + Math.floor((hi - lo) / step) * step; rules.push('nx.size.step-range'); }
    const on = (x: number) => x >= lo && x <= hi && (x - lo) % step === 0;
    const extra = listed.filter((x) => !on(t(x)));
    if (extra.some((x) => t(x) < lo || t(x) > hi)) rules.push('nx.size.outside');
    return { kind: 'grid', min: lo / 10, max: hi / 10, step: step / 10, extra, rules };
  }
  if (!listed.length) {
    if (lo && lo === hi) return { kind: 'list', values: [lo / 10], rules };
    return { kind: 'none', rules: [...rules, 'nx.size.none'] };
  }
  const g = gap(listed);
  if (listed.length >= 3 && g && (t(listed.at(-1)!) - t(listed[0])) / g + 1 === listed.length) {
    return { kind: 'grid', min: listed[0], max: listed.at(-1)!, step: g / 10, extra: [], rules: [...rules, 'nx.size.compress'] };
  }
  return { kind: 'list', values: listed, rules };
}

/** A module's sizing from its three dimensions and its listed sizes (width, height, depth). */
export function moduleSizing(dims: { W: Omit<DimIn, 'listed'>; H: Omit<DimIn, 'listed'>; D: Omit<DimIn, 'listed'> }, listed: number[][]): ModuleSizing {
  const at = { W: 0, H: 1, D: 2 } as const;
  const out = {} as Record<'W' | 'H' | 'D', DimSizing>;
  for (const k of ['W', 'H', 'D'] as const) out[k] = dimSizing({ ...dims[k], listed: listed.map((s) => s[at[k]]).filter((x) => x != null) });
  // dimensions that are only their listed sizes: are those sizes every combination of each other?
  const fixed = (['W', 'H', 'D'] as const).filter((k) => out[k].kind === 'list' && (out[k] as { values: number[] }).values.length > 1);
  let combos: number[][] | null = null;
  if (fixed.length >= 2) {
    const seen = new Set(listed.map((s) => fixed.map((k) => s[at[k]]).join('x')));
    const all = fixed.reduce((n, k) => n * (out[k] as { values: number[] }).values.length, 1);
    if (seen.size < all) combos = [...seen].map((s) => s.split('x').map(Number)).sort((a, b) => a.join().localeCompare(b.join()));
  }
  return { ...out, combos, rules: [...new Set([...out.W.rules, ...out.H.rules, ...out.D.rules, ...(combos ? ['nx.size.combos'] : [])])] };
}

/** How many sizes a module's sizing can be built at (combinations counted where they are kept). */
export function sizeCount(s: ModuleSizing): number {
  const n = (d: DimSizing) => (d.kind === 'none' ? 0 : d.kind === 'list' ? d.values.length : Math.round((d.max - d.min) / d.step) + 1 + d.extra.length);
  const dims = ['W', 'H', 'D'] as const;
  if (!s.combos) return dims.reduce((m, k) => m * n(s[k]), 1);
  const free = dims.filter((k) => !(s[k].kind === 'list' && (s[k] as { values: number[] }).values.length > 1));
  return s.combos.length * free.reduce((m, k) => m * n(s[k]), 1);
}
