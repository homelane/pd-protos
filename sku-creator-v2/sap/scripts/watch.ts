// Stage S4 (PD, 8 Nov 2026): the newest SAP stage against the one before (or two named), each decided by its rules: what
// SAP added, took away, deleted or blocked, and the buying prices that moved. Writes watch.json beside the newer.
//   npm run sap:watch
//   npm run sap:watch -- sap-2026-11-01 sap-2026-11-08
import fs from 'node:fs';
import path from 'node:path';
import { decide, diffDecisions, openStage } from '@v2/sap';
import { STAGES, config, stages } from './lib.ts';

const named = process.argv.slice(2).filter((a) => /^sap-\d{4}-\d{2}-\d{2}$/.test(a));
const all = stages(), pair = named.length === 2 ? named : all.slice(-2);
if (pair.length < 2) { console.log(`One SAP stage only in ${STAGES}: the watch starts with the next extract.`); process.exit(0); }
const read = (id: string) => { const { db, manifest } = openStage(path.join(STAGES, id)); const d = decide(db, config(manifest.as_of)); db.close(); return d; };
const s = diffDecisions(read(pair[0]), read(pair[1]));
fs.writeFileSync(path.join(STAGES, pair[1], 'watch.json'), JSON.stringify({ from: pair[0], to: pair[1], ...s }, null, 2) + '\n');
console.log(`${pair[0]} -> ${pair[1]}: ${s.added.length} materials added, ${s.gone.length} gone, ${s.state.length} changed state; ${s.moved.length} prices moved, ${s.new_price.length} new, ${s.lost_price.length} lost`);
for (const m of s.moved.slice(0, 15)) console.log(`  ${m.code} ${m.name}: ₹${m.from} -> ₹${m.to} (${m.pct}%)`);
