// Plays the five persona journeys through the flow engine and checks the flow:
// never offers something already done, never goes down the ladder, offers one rung
// at a time, and every journey reaches the phone step.
//   node scripts/journeys.mjs
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';
import { JOURNEYS, play } from '../src/lib/journeys.ts';
import { done, emptyProfile } from '../src/lib/engine.ts';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const persona = JSON.parse(await readFile(join(ROOT, 'src/lib/rules/persona.json'), 'utf8'));
const flow = JSON.parse(await readFile(join(ROOT, 'src/lib/rules/flow.json'), 'utf8'));
const today = new Date(2026, 9, 9, 12);

let failures = 0;
const fail = (j, msg) => { failures++; console.log(`  FAIL ${j}: ${msg}`); };

for (const j of JOURNEYS) {
  const rows = play(j, persona, flow, today);
  console.log(`\n${j.who}`);
  let prev = 0;
  rows.forEach((r) => {
    console.log(`  ${r.note.padEnd(52)} rung ${r.level}  ${r.top.padEnd(9)}  next: ${r.next ?? 'none'}${r.onPage ? ' (on page)' : ''}`);
    if (r.level < prev) fail(j.id, `went down the ladder at "${r.note}"`);
    prev = r.level;
    if (r.nextLevel !== null && !r.onPage && r.nextLevel > Math.max(r.level + 1, nextAvailableAbove(r.level))) fail(j.id, `offered rung ${r.nextLevel} from rung ${r.level}`);
  });
  if (prev < 4) fail(j.id, 'never reached the phone step');
}

// Nothing already done is ever offered: replay with the engine's own done() check.
for (const j of JOURNEYS) {
  const p = emptyProfile('check');
  for (const s of j.steps) {
    s.act?.(p, today);
    const r = play({ ...j, steps: j.steps.slice(0, j.steps.indexOf(s) + 1) }, persona, flow, today).pop();
    if (r.next && done(p, r.next)) fail(j.id, `offered "${r.next}" after it was done ("${s.note}")`);
  }
}

function nextAvailableAbove(level) {
  return Math.min(...flow.rungs.filter((r) => r.available && r.level > level).map((r) => r.level), 99);
}

console.log(failures ? `\n${failures} problems` : '\nAll five journeys flow: one rung at a time, nothing asked twice, all reach the phone step.');
process.exit(failures ? 1 : 0);
