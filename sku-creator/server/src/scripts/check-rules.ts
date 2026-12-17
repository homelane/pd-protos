// What a rule change changes, before it goes live (PD, 20 Oct 2026: a set of reference cases runs before any rule
// change). The reference set is every live library module and preset (the register, GET /api/standards) and every
// module in the library export (built, cut and drilled: services/nucleus/check.ts). Their outcome is kept in
// catalogues/rules-baseline.json with the rule set it came from (rules/ruleset.ts); this compares the outcome now.
//   npm run check:rules -w server             what changed since the baseline; exits 1 on a new must-have finding,
//                                             a new library drilling issue or a module that no longer builds
//   npm run check:rules -w server -- --save   keep the outcome now as the baseline, once the changes are reviewed
//   npm run check:rules -w server -- --report the comparison, always exiting 0
//   npm run check:rules -w server -- --designs  and SpaceCraft's reference designs on the catalogue as it would go out:
//                                             a dry-run export, designed on a throwaway copy of SpaceCraft (engine/reference.mjs)
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { config } from '../config.js';
import { checkLibrary } from '../services/nucleus/check.js';
import { call } from './lib/api.js';

interface RegRule { id: string; title: string; tier: string; failing: { code: string; message: string }[] }
interface Register { rules: RegRule[]; ruleset: { version: string } }
interface Baseline {
  saved_at: string; ruleset: string;
  register: Record<string, { tier: string; failing: Record<string, string> }>;
  library: { exported: string | null; findings: string[] };
}

const args = process.argv.slice(2), save = args.includes('--save'), report = args.includes('--report'), designs = args.includes('--designs');
const FILE = path.resolve(import.meta.dirname, '../../../catalogues/rules-baseline.json');
// a library finding, its numbers taken out, so a coordinate moving a millimetre is not a change
const keyOf = (f: { kind: string; code: string; combo: string; message: string }) => `${f.kind} | ${f.code} [${f.combo}] | ${f.message.replace(/\d+(\.\d+)?/g, '#')}`;

const reg = await call<Register>('GET', '/api/standards?wait=1');
const lib = checkLibrary(config.nucleusDir);
const now: Baseline = {
  saved_at: new Date().toISOString(), ruleset: reg.ruleset.version,
  register: Object.fromEntries(reg.rules.map((r) => [r.id, { tier: r.tier, failing: Object.fromEntries(r.failing.map((f) => [f.code, f.message])) }])),
  library: { exported: lib.exported, findings: [...new Set(lib.findings.map(keyOf))].sort() },
};

if (save) {
  fs.writeFileSync(FILE, `${JSON.stringify(now, null, 1)}\n`);
  console.log(`Baseline saved: rule set ${now.ruleset}, ${Object.values(now.register).reduce((a, r) => a + Object.keys(r.failing).length, 0)} register findings, ${now.library.findings.length} library findings -> ${path.relative(process.cwd(), FILE)}`);
  process.exit(0);
}
if (!fs.existsSync(FILE)) { console.error('No baseline yet: npm run check:rules -w server -- --save'); process.exit(2); }
const base = JSON.parse(fs.readFileSync(FILE, 'utf8')) as Baseline;

console.log(`Rule set ${now.ruleset}${base.ruleset === now.ruleset ? ' (as at the baseline)' : `, baseline ${base.ruleset} (saved ${base.saved_at.slice(0, 10)})`}`);
let blocking = 0, changes = 0;
for (const id of [...new Set([...Object.keys(base.register), ...Object.keys(now.register)])].sort()) {
  const b = base.register[id]?.failing ?? {}, n = now.register[id]?.failing ?? {}, tier = now.register[id]?.tier ?? base.register[id]?.tier;
  const added = Object.keys(n).filter((c) => !(c in b)), cleared = Object.keys(b).filter((c) => !(c in n));
  if (!added.length && !cleared.length && (id in now.register) === (id in base.register)) continue;
  changes++;
  const what = !(id in now.register) ? ' (rule gone)' : !(id in base.register) ? ' (new rule)' : '';
  console.log(`\n${tier === 'must' ? 'MUST' : tier === 'good' ? 'good' : tier}  ${id}${what}: ${added.length} newly failing, ${cleared.length} cleared`);
  for (const c of added) console.log(`   + ${c.padEnd(26)} ${n[c]}`);
  for (const c of cleared.slice(0, 10)) console.log(`   - ${c}`);
  if (cleared.length > 10) console.log(`   ... ${cleared.length - 10} more cleared`);
  if (tier === 'must') blocking += added.length;
}
const bl = new Set(base.library.findings), nl = new Set(now.library.findings);
const newLib = now.library.findings.filter((k) => !bl.has(k)), goneLib = base.library.findings.filter((k) => !nl.has(k));
if (newLib.length || goneLib.length) {
  changes++;
  console.log(`\nModule library (export ${now.library.exported}): ${newLib.length} new findings, ${goneLib.length} gone`);
  for (const k of newLib.slice(0, 20)) console.log(`   + ${k}`);
  if (newLib.length > 20) console.log(`   ... ${newLib.length - 20} more`);
  for (const k of goneLib.slice(0, 10)) console.log(`   - ${k}`);
  blocking += newLib.filter((k) => /^(drilling|threw) \|/.test(k)).length;
}
console.log(changes ? `\n${blocking ? `${blocking} new blocking finding${blocking > 1 ? 's' : ''}: a must-have now fails, or a module no longer drills or builds.` : 'Nothing blocking.'} When the changes are right: npm run check:rules -w server -- --save` : '\nNo change since the baseline.');

// SpaceCraft's reference designs on the catalogue as this release would send it: the export dry-run into a temporary
// folder, the SpaceCraft canvas copied beside it (its scripts and data, not its 3D models), the designs made there
let designsChanged = false;
if (designs) {
  const ROOT = path.resolve(import.meta.dirname, '../../../..'), SC = path.join(ROOT, 'SpaceCraft Alterego');
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'sku-check-'));
  try {
    console.log(`\nSpaceCraft reference designs on the catalogue as it would go out (${tmp})`);
    fs.mkdirSync(path.join(tmp, 'p3', 'data'), { recursive: true });
    const run = (cmd: string, argv: string[], env: Record<string, string> = {}, cwd = process.cwd()) => spawnSync(cmd, argv, { cwd, env: { ...process.env, ...env }, encoding: 'utf8', maxBuffer: 64 << 20 });
    const exp = run(process.execPath, ['--import', 'tsx', 'src/scripts/export-spacecraft.ts', path.resolve('../catalogues/starter.json'), path.join(tmp, 'p3', 'data', 'hl_catalogue.js')],
      { EXPORT_DRY_RUN: '1', HOMEBOOK_CATALOGUE_OUT: path.join(tmp, 'hl-catalogue.js') });
    if (exp.status !== 0) throw new Error(`the dry-run export failed: ${(exp.stderr || exp.stdout).split('\n').slice(-5).join(' ')}`);
    const copy = run('rsync', ['-aL', '--exclude', 'data/models', '--exclude', 'data/thumbs', '--exclude', 'test-plans', '--exclude', 'docs', '--exclude', 'data/hl_catalogue.js', `${path.join(SC, 'prototype-3')}/`, `${path.join(tmp, 'p3')}/`]);
    if (copy.status !== 0) throw new Error(`could not copy SpaceCraft: ${copy.stderr}`);
    const ref = run(process.execPath, [path.join(SC, 'engine', 'reference.mjs')], { SC_ENGINE_SCRIPTS: path.join(tmp, 'p3') }, ROOT);
    process.stdout.write(ref.stdout.split('\n').filter((l) => !/^\S+\s+\d+ units/.test(l)).join('\n'));
    designsChanged = ref.status === 1;
    if (ref.status !== 0 && ref.status !== 1) throw new Error(`the reference designs did not run: ${ref.stderr.split('\n').slice(-5).join(' ')}`);
  } finally { fs.rmSync(tmp, { recursive: true, force: true }); }
}
if ((blocking || designsChanged) && !report) process.exit(1);
