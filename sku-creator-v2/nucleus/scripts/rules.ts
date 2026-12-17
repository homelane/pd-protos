// The ingest's rules on the newest stage (or the one named): every error decided by a rule, never by hand (PD, 6 Nov
// 2026). Writes decisions.sqlite and decisions.md beside the stage.
//   npm run nucleus:rules [-- preprod-2026-11-06]
import fs from 'node:fs';
import path from 'node:path';
import { runRules, type RunResult } from '@v2/nucleus';
import { stageDir } from './lib.ts';

const dir = stageDir();
const last = path.join(dir, 'decisions.json');
const before = fs.existsSync(last) ? (JSON.parse(fs.readFileSync(last, 'utf8')) as RunResult).hash : null;
const r = runRules(dir);
console.log(`${r.id}: ${r.brand} in ${r.city.name}, ${r.seconds} s`);
console.log('modules:', r.modules);
console.log(`sizing: ${r.sizing.modules} modules, ${r.sizing.listed} listed sizes in Nucleus, ${r.sizing.rows} rows in V2, ${r.sizing.buildable} buildable sizes`, r.sizing.byKind);
console.log(`shades: ${r.shades.enabled} enabled rows, ${r.shades.shades} shades`);
for (const x of r.rules) console.log(`${x.code.padEnd(22)} checked ${String(x.checked).padStart(6)}  cases ${String(x.cases).padStart(5)}  ${Object.entries(x.byDecision).map(([k, v]) => `${k} ${v}`).join(', ')}`);
console.log(before === null ? `decisions ${r.hash.slice(0, 12)}` : before === r.hash ? 'Same decisions as the last run, case by case.' : `Decisions changed since the last run (${before.slice(0, 12)} to ${r.hash.slice(0, 12)}).`);
