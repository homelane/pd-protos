// Stage N0: Nucleus's dumps into a staging store, read only from then on (PD, 6 Nov 2026). Credentials are never loaded;
// prices keep only the Latest version. Staging the same dump again must give the same store: this says whether it did.
//   npm run nucleus:stage
import fs from 'node:fs';
import path from 'node:path';
import { sameStage, stage, type Manifest } from '@v2/nucleus';
import { CONFIG, PRICES, STAGES } from './lib.ts';

const before = new Map<string, Manifest>();
if (fs.existsSync(STAGES)) for (const d of fs.readdirSync(STAGES)) {
  const f = path.join(STAGES, d, 'manifest.json');
  if (fs.existsSync(f)) before.set(d, JSON.parse(fs.readFileSync(f, 'utf8')));
}
const m = await stage({ config: CONFIG, prices: PRICES, out: STAGES, log: (s) => console.log(s) });
const loaded = m.tables.filter((t) => t.loaded !== null);
console.log(`\n${m.id}: ${loaded.length} tables loaded (${loaded.reduce((n, t) => n + (t.loaded ?? 0), 0)} rows), ${m.tables.length - loaded.length} never read; Latest price version ${m.latest.pvid} (${m.latest.name}); ${m.staged.seconds} s; ${(m.staged.bytes / 1e6).toFixed(0)} MB`);
const prev = before.get(m.id);
if (prev) {
  const diff = sameStage(prev, m);
  console.log(diff.length ? `Differs from the last stage of this dump: ${diff.join(', ')}` : 'Same as the last stage of this dump, table by table.');
}
