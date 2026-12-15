// Prices every enabled HomeLane module in the Nucleus export at its default
// size with the market rate card, and compares each with its closest market
// benchmark. No database. Usage: npm run check:prices -w server

import { buildGeometry, costSku, cutList, cutListContext, drilling, hasCutList } from '@sku/core';
import { rateCard } from '../services/rates.js';
import { moduleSpec, readNucleus } from '../services/nucleus/read.js';
import { config } from '../config.js';
const d = readNucleus(config.nucleusDir);
const vocab = { materials: [{ code: 'bwr-plywood', name: 'BWR Plywood' }], shades: [{ code: 'c', name: 'Frosty White', finish_code: 'prelam' }, { code: 's', name: 'Solid Suede', finish_code: 'laminate' }], finishes: [{ code: 'prelam', name: 'Prelam' }, { code: 'laminate', name: 'Laminate' }] };
const slots = [{ slot_key: 'carcass', substrate_code: 'bwr-plywood', default_shade_code: 'c' }, { slot_key: 'shutter', substrate_code: null, default_shade_code: 's' }];
const gapKinds = new Map<string, number>(); let priced = 0, none = 0, withGaps = 0, checked = 0, inRange = 0;
const perRft: number[] = []; const out: string[] = [];
for (const m of d.modules.filter((x) => x.enabled && x.brands.includes('HOMELANE'))) {
  const tall = m.flags.tall || /tall/i.test(m.module_class);
  const clamp = (v: number, lo: number | null, hi: number | null) => Math.min(hi ?? v, Math.max(lo ?? v, v));
  const size = { width_mm: m.flags.corner ? m.max_w ?? 950 : clamp(600, m.min_w, m.max_w), height_mm: clamp(tall ? 2100 : 720, m.min_h, m.max_h), depth_mm: m.max_d ?? 560 };
  const ir = buildGeometry({ generator_key: 'nucleus.module@1', parameters: [], geometry: { module: moduleSpec(m, d.fronts.get(m.front_combo) ?? []) } }, size)!;
  if (!hasCutList(ir)) { none++; continue; }
  const c = costSku(ir, cutList(ir, cutListContext(vocab, slots)), drilling(ir), rateCard());
  priced++;
  if (c.gaps.length) { withGaps++; for (const g of c.gaps) { const k = g.replace(/^[^:]+: /, '').replace(/\(.*\)/, '').replace(/\d+(\.\d+)?/g, '#').slice(0, 60); gapKinds.set(k, (gapKinds.get(k) ?? 0) + 1); } }
  if (c.check) { checked++; if (c.check.ok) inRange++; else if (out.length < 12) out.push(`${m.code} (${m.name.slice(0, 40)}): ${c.check.detail}`); }
  if (c.per_rft) perRft.push(c.per_rft);
}
perRft.sort((a, b) => a - b);
const q = (p: number) => perRft[Math.floor(p * (perRft.length - 1))];
console.log({ priced, noCutList: none, withGaps, checked, inRange });
console.log('per rft p10/p50/p90:', q(0.1), q(0.5), q(0.9));
console.log('gap kinds:', [...gapKinds].sort((a, b) => b[1] - a[1]).slice(0, 8));
console.log('outside market (sample):'); out.forEach((x) => console.log('  ', x));
