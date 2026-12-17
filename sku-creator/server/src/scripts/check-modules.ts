// Builds every enabled module in a Nucleus export with the library generator, then its cut list and drilling, and
// reports what fails (services/nucleus/check.ts). No database.
// Usage: npm run check:modules -w server [-- <export dir>]

import { config } from '../config.js';
import { checkLibrary } from '../services/nucleus/check.js';

const t0 = Date.now();
const r = checkLibrary(process.argv[2] ?? config.nucleusDir);
console.log('read', r.modules, 'modules,', r.combos, 'front combos; exported', r.exported);
console.log(r.stats, 'in', Date.now() - t0, 'ms');
// drilling findings by kind (numbers taken out), most common first
const kinds = new Map<string, Set<string>>();
for (const f of r.findings.filter((x) => x.kind === 'drilling')) {
  const k = f.message.replace(/^[^:]+: /, '').replace(/\d+(\.\d+)?/g, '#').slice(0, 90);
  kinds.set(k, (kinds.get(k) ?? new Set()).add(f.code));
}
for (const [k, v] of [...kinds].sort((a, b) => b[1].size - a[1].size).slice(0, 14)) console.log(String(v.size).padStart(5), k, '|', [...v].slice(0, 3).join(', '));
for (const kind of ['threw', 'skipped', 'no fronts', 'front outside width'] as const) {
  const list = r.findings.filter((f) => f.kind === kind);
  if (!list.length) continue;
  console.log(`\n## ${kind} (${list.length})`);
  for (const f of list.slice(0, 8)) console.log('  ', `${f.code} [${f.combo}] ${f.message}`);
}
