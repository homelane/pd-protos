// Claude merges the free sentences its readings gave (principles and anomalies) into one statement each, so the register
// counts "the sides run full height and the top and bottom fit between them" once, however it was worded. One call per
// list (in chunks of 300 sentences), on V2's key, in the same ledger and under a cap. Writes .data/merged.json:
//   { principles: { statements: [...], of: { "<sentence, lower case>": index } }, anomalies: { ... } }
//   npm run merge -- --cap 2
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { V2_DIR } from './construct.mjs';
import { MODEL, READINGS, SPEND } from './read.mjs';

export const MERGED = path.resolve(import.meta.dirname, '../.data/merged.json');
const arg = (k) => { const i = process.argv.indexOf(k); return i < 0 ? null : process.argv[i + 1] ?? true; };

const TOOL = {
  name: 'record_groups',
  description: 'Record the merged statements and which numbered sentences each covers.',
  input_schema: {
    type: 'object', additionalProperties: false, required: ['groups'],
    properties: { groups: { type: 'array', items: { type: 'object', additionalProperties: false, required: ['statement', 'sentences'], properties: { statement: { type: 'string' }, sentences: { type: 'array', items: { type: 'integer' } } } } } },
  },
};
const SYSTEM = {
  principles: 'You merge construction principles read from modular furniture units. Sentences that state the same rule, however worded, become one group with one plain statement (short, general, true at any size). Keep different rules apart; never merge two rules into one statement. Every numbered sentence goes in exactly one group. Always answer by calling the record_groups tool once, and nothing else.',
  anomalies: 'You merge notes about what looks wrong or unusual in modular furniture units\' data. Notes that describe the same issue, however worded, become one group with one plain statement of the issue. Keep different issues apart. Every numbered note goes in exactly one group. Always answer by calling the record_groups tool once, and nothing else.',
};

async function main() {
  const cap = Number(arg('--cap') ?? 2);
  const rd = JSON.parse(fs.readFileSync(READINGS, 'utf8'));
  const { claude, usageOf } = await import(pathToFileURL(path.join(V2_DIR, 'packages/agents/src/claude.ts')).href);
  const api = claude();
  if (!api) { console.log("V2's key file is not there"); return; }
  const out = {}; let cost = 0;
  for (const f of ['principles', 'anomalies']) {
    const all = [...new Set(Object.values(rd.byKey).flatMap((r) => (r[f] ?? []).map((s) => s.trim())))];
    const statements = [], of = {};
    for (let i = 0; i < all.length; i += 300) {
      if (cost + 0.5 > cap) { console.log(`stopped at the $${cap} cap`); break; }
      const chunk = all.slice(i, i + 300);
      // earlier statements go first, so a chunk folds into them rather than starting its own
      const known = statements.length ? `Statements so far (reuse one word for word where a sentence states it):\n${statements.map((s) => `- ${s}`).join('\n')}\n\n` : '';
      const res = await api.create({
        model: MODEL, max_tokens: 16000, system: SYSTEM[f], tools: [TOOL], tool_choice: { type: 'auto' },
        messages: [{ role: 'user', content: `${known}Sentences:\n${chunk.map((s, k) => `${k}: ${s}`).join('\n')}` }],
      });
      const u = usageOf(MODEL, res.usage); cost += u.cost;
      fs.appendFileSync(SPEND, `${JSON.stringify({ at: new Date().toISOString(), merge: f, model: res.model ?? MODEL, in: u.in, out: u.out, cache_read: u.cache_read, cache_write: u.cache_write, cost: +u.cost.toFixed(6) })}\n`);
      const t = res.content.find((b) => b.type === 'tool_use');
      if (!t) { console.log(`${f}: no groups (${res.stop_reason})`); continue; }
      for (const g of t.input.groups) {
        let k = statements.indexOf(g.statement);
        if (k < 0) { statements.push(g.statement); k = statements.length - 1; }
        for (const n of g.sentences) if (chunk[n] !== undefined) of[chunk[n].toLowerCase()] = k;
      }
    }
    out[f] = { statements, of };
    console.log(`${f}: ${all.length} sentences into ${statements.length} statements`);
  }
  fs.writeFileSync(MERGED, JSON.stringify({ made: new Date().toISOString(), ...out }));
  console.log(`$${cost.toFixed(3)}`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) await main();
