// A person agrees which V2 cost an SAP material prices (stage S2; PD, 8 Nov 2026): a match by its name is a proposal
// until someone says yes; then it is in the crosswalk, under their name, and prices its cost from the next plan on.
// Never run on someone's behalf.
//   npm run sap:agree -- --by "<name>" <code>=<key> [<code>=<key> ...]
//   npm run sap:agree -- --by "<name>" --words          every name match in the newest plan (matches.csv)
import fs from 'node:fs';
import path from 'node:path';
import { CROSSWALK_FILE, known, stageDir } from './lib.ts';

const i = process.argv.indexOf('--by'), by = i >= 0 ? process.argv[i + 1]?.trim() : '';
if (!by) throw new Error('say who agrees: --by "<name>"');
const at = new Date().toISOString().slice(0, 10);
const pairs = process.argv.slice(2).filter((a) => /^[^=\s]+=[a-z_]+(\.[a-z0-9_-]+)*$/.test(a)).map((a) => a.split('=') as [string, string]);
if (process.argv.includes('--words')) {
  const rows = fs.readFileSync(path.join(stageDir(), 'matches.csv'), 'utf8').trim().split('\n').slice(1).map((l) => l.match(/("(?:[^"]|"")*"|[^,]*)(,|$)/g)!.map((c) => c.replace(/,$/, '').replace(/^"|"$/g, '').replace(/""/g, '"')));
  for (const [code, key, basis] of rows) if (basis === 'words') pairs.push([code, key]);
}
if (!pairs.length) throw new Error('nothing to agree: give <code>=<key> pairs or --words');
const entries = known(), had = new Map(entries.map((e) => [e.code, e]));
let n = 0;
for (const [code, key] of pairs) {
  if (had.get(code)?.key === key) continue;
  const e = { code, key, why: 'agreed: its name says it is this', by, at };
  if (had.has(code)) entries[entries.indexOf(had.get(code)!)] = e; else entries.push(e);
  n++;
}
const file = JSON.parse(fs.readFileSync(CROSSWALK_FILE, 'utf8'));
fs.writeFileSync(CROSSWALK_FILE, JSON.stringify({ ...file, entries }, null, 2) + '\n');
console.log(`${n} matches agreed by ${by} into ${path.basename(CROSSWALK_FILE)}; npm run sap:plan prices from them.`);
