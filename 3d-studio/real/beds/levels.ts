// One bed at every level of the rulebook (BED.levels: full, room, light, tiny), for comparing them (PD, 18 Nov 2026).
//   npm run real:levels -- [code]      into exports/beds-levels/

import fs from 'node:fs';
import path from 'node:path';
import * as v2 from '../../src/v2.ts';
import { dressBed } from './dress.ts';
const OUT = path.resolve(import.meta.dirname, '../../exports/beds-levels');
fs.mkdirSync(OUT, { recursive: true });
const r = (await v2.row(process.argv[2] ?? 'HLS-FUR-0102-000156-039'))!;
const version = await v2.version(r.sku_id);
const pal = { sheet: '#e3dacb', comforter: '#cdbca2', comforterBack: '#e0d4c1', pillow: '#e8dfd0', cushions: ['#8e4a2b', '#b1822f'] as [string, string], throw: '#94512f' };
for (const level of ['full', 'room', 'light', 'tiny'] as const) {
  const t = Date.now();
  const d = dressBed(version, r.code, r.name, pal, () => {}, level);
  fs.writeFileSync(`${OUT}/${r.code}-${level}.glb`, d.glb);
  const bad = d.rules.filter((x) => !x.ok).map((x) => x.id);
  console.log(level.padEnd(6), `${(d.facts.bytes / 1e6).toFixed(1)} MB`.padStart(8), `${Math.round(d.facts.triangles / 1000)}k tri`.padStart(9), `${((Date.now() - t) / 1000).toFixed(1)} s`, bad.length ? 'fails ' + bad.join(',') : 'all rules pass');
}
