// Run items (PD, 12 Nov 2026: "Skirting is cut into the relevant sizes and delivered on site"): a room's skirting as one
// item, its whole run along the floor units, bought in whole lengths (rules/runs.ts, run.skirting_length_mm) and cut on
// site. Priced by the metres bought, at the price version's skirting rate; no cut list, since nothing is made in the
// factory. SpaceCraft folds its price into the room's units, so a customer's quote never shows it as a line of its own.
import { boxFrom, measure } from '../ir.js';
import { ruleParam } from '../rules/params.js';
import { choice, n, num, s, type GeneratorDef } from './types.js';

const COLOURS: Record<string, string> = { black: '#1d1d1f', silver: '#c9ccd1', carcass: '#d8cfc2' };

export const runSkirting: GeneratorDef = {
  key: 'run.skirting@1',
  label: 'Skirting by the run (a room)',
  kinds: ['parametric'],
  description: "A room's PVC skirting under its floor units: the whole run, bought in whole lengths and cut on site. Priced by the metres bought.",
  params: [
    num('width_mm', 'Run length', 3000, 100, 40000, 5),
    num('height_mm', 'Height', 100, 80, 150, 10),
    choice('colour', 'Colour', 'black', [['black', 'Black'], ['silver', 'Silver'], ['carcass', 'Carcass colour']]),
  ],
  slots: [],
  mountFor: () => 'floor',
  build({ params: p }) {
    const L = n(p.width_mm, 3000), H = n(p.height_mm, 100), stock = ruleParam('run.skirting_length_mm');
    const lengths = Math.max(1, Math.ceil((L - 1) / stock));
    const parts = [boxFrom(-L / 2, 0, 0, L, H, 16, { color: COLOURS[s(p.colour, 'black')] ?? COLOURS.black, finish: 'metal' })];
    return {
      parts, bounds: measure(parts),
      // the metres bought, by the height bought (Nucleus prices the 100 mm and 150 mm skirting apart)
      metrics: { units: 1, length_m: L / 1000, lengths, bought_m: (lengths * stock) / 1000, bought_m_100: H <= 125 ? (lengths * stock) / 1000 : 0, bought_m_150: H > 125 ? (lengths * stock) / 1000 : 0 },
      notes: [`${Math.round(L)} mm of skirting, ${H} mm high: ${lengths} length(s) of ${stock / 1000} m, cut on site.`],
    };
  },
};
