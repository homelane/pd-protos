// Stage S4 (PD, 8 Nov 2026: "a pipeline from where we can update the master list from SAP"): an extract against the one
// before, once both have had their rules run: the materials SAP added, took away, deleted or blocked, and the buying
// prices that moved, so each run proposes only what changed.
import type { Material, Price } from './rules.ts';

export interface WatchSummary {
  added: string[]; gone: string[]; state: { code: string; from: string; to: string }[];
  moved: { code: string; name: string; from: number; to: number; pct: number }[]; new_price: string[]; lost_price: string[];
}
/** What changed between two extracts' decisions; a price moved by under the threshold (0.5%) is not a move. */
export function diffDecisions(a: { materials: Map<string, Material>; prices: Map<string, Price> }, b: { materials: Map<string, Material>; prices: Map<string, Price> }, threshold = 0.005): WatchSummary {
  const s: WatchSummary = { added: [], gone: [], state: [], moved: [], new_price: [], lost_price: [] };
  for (const [c, m] of b.materials) { const was = a.materials.get(c); if (!was) s.added.push(c); else if (was.state !== m.state) s.state.push({ code: c, from: was.state, to: m.state }); }
  for (const c of a.materials.keys()) if (!b.materials.has(c)) s.gone.push(c);
  for (const [c, p] of b.prices) {
    const was = a.prices.get(c);
    if (!was) { s.new_price.push(c); continue; }
    if (Math.abs(p.value / was.value - 1) >= threshold) s.moved.push({ code: c, name: b.materials.get(c)?.name ?? '', from: +was.value.toFixed(2), to: +p.value.toFixed(2), pct: +(((p.value - was.value) / was.value) * 100).toFixed(1) });
  }
  for (const c of a.prices.keys()) if (!b.prices.has(c)) s.lost_price.push(c);
  s.moved.sort((x, y) => Math.abs(y.pct) - Math.abs(x.pct));
  return s;
}
