// Stage S0: an SAP extract into a staging store (PD, 8 Nov 2026). Staging the same extract again must give the same
// store: this says whether it did.
//   npm run sap:stage                                   the files in .data/sap/drop, dated today
//   npm run sap:stage -- --drop <folder> --as-of 2026-11-08
import fs from 'node:fs';
import path from 'node:path';
import { stage, type Manifest } from '@v2/sap';
import { DROP, STAGES } from './lib.ts';

const opt = (a: string) => { const i = process.argv.indexOf(a); return i >= 0 ? process.argv[i + 1] : null; };
const drop = opt('--drop') ?? DROP, as_of = opt('--as-of') ?? new Date().toISOString().slice(0, 10);
const prevFile = path.join(STAGES, `sap-${as_of}`, 'manifest.json');
const prev: Manifest | null = fs.existsSync(prevFile) ? JSON.parse(fs.readFileSync(prevFile, 'utf8')) : null;
const m = stage({ drop, out: STAGES, as_of, source: drop });
for (const f of m.files) console.log(`  ${f.file}: ${f.kind ?? 'not read (no SAP fields V2 knows)'}, ${f.rows} rows${f.dropped.length ? `; never loaded: ${f.dropped.join(', ')}` : ''}${f.ignored.length ? `; not read: ${f.ignored.slice(0, 6).join(', ')}${f.ignored.length > 6 ? ' ...' : ''}` : ''}`);
console.log(`${m.id}: ${Object.entries(m.tables).filter(([, n]) => n).map(([k, n]) => `${n} ${k} rows`).join(', ') || 'nothing read'}`);
if (prev) console.log(prev.sha256 === m.sha256 ? 'Same as the last stage of this extract.' : 'Differs from the last stage of this date: npm run sap:watch says how.');
