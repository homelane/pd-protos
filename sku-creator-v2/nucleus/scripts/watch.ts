// Stage N8: the watch (PD, 6 Nov 2026). The newest stage against the one before (or two named), once each has had its
// rules run: what changed in Nucleus, and which stage would propose it. Writes watch.json and n8.md beside the newer.
//   npm run nucleus:stage && npm run nucleus:rules && npm run nucleus:watch
//   npm run nucleus:watch -- <older stage folder> <newer stage folder>
import fs from 'node:fs';
import path from 'node:path';
import { diffStages, lastTwo, watchSummary } from '@v2/nucleus';
import { STAGES } from './lib.ts';

const named = process.argv.slice(2).filter((a) => !a.startsWith('-'));
const pair = named.length === 2 ? [named[0], named[1]] as [string, string] : lastTwo(STAGES);
if (!pair) { console.log(`One stage only in ${STAGES}: the watch starts with the next dump.`); process.exit(0); }
const changes = diffStages(pair[0], pair[1]);
fs.writeFileSync(path.join(pair[1], 'watch.json'), JSON.stringify({ from: path.basename(pair[0]), to: path.basename(pair[1]), changes }, null, 1));
const lines = [`# Nucleus ingest N8: ${path.basename(pair[0])} to ${path.basename(pair[1])}`, '', `${watchSummary(changes).join(', ')}.`, '',
  ...changes.slice(0, 40).map((c) => `- ${c.kind} ${c.name}: ${c.was ?? 'none'} to ${c.now ?? 'none'} (${c.proposes})`), changes.length > 40 ? `- and ${changes.length - 40} more in watch.json` : ''];
fs.writeFileSync(path.join(pair[1], 'n8.md'), lines.join('\n') + '\n');
console.log(lines.join('\n'));
