// SKU Creator V3: run a loop (PD, 10 Dec 2026: "1) you call out the module and what are we building and what is it being
// built against 2) you build these 3) you run the testing loop, regression also for subsequent modules to avoid repeats /
// redundant modules 4) you make the module live and move to the next loop").
//   node src/loop.mjs K1            build every configuration, check it, check coverage, regress against every live loop
//   node src/loop.mjs K1 --live     the same, and make the loop live when every must holds and every module has its call
// The loop's record goes to .data/loops/<id>.json and docs/loops/<id>.md; what is live is data/live.json, the catalogue
// V3 serves.
import fs from 'node:fs';
import path from 'node:path';
import * as K1 from './loops/k1.mjs';
import * as K2 from './loops/k2.mjs';
import * as K3 from './loops/k3.mjs';
import * as K4 from './loops/k4.mjs';
import * as K5 from './loops/k5.mjs';
import * as K6 from './loops/k6.mjs';
import * as K7 from './loops/k7.mjs';
import * as K8 from './loops/k8.mjs';
import * as K9 from './loops/k9.mjs';
import * as K10 from './loops/k10.mjs';
import * as K11 from './loops/k11.mjs';
import * as K12 from './loops/k12.mjs';
import * as K13 from './loops/k13.mjs';
import * as W1 from './loops/w1.mjs';
import * as W2 from './loops/w2.mjs';
import * as WI from './loops/wi.mjs';
import * as W3 from './loops/w3.mjs';
import * as WF from './loops/wf.mjs';
import * as W4 from './loops/w4.mjs';
import * as W5 from './loops/w5.mjs';
import * as W6 from './loops/w6.mjs';
import * as FX from './loops/fx.mjs';
import * as A1 from './loops/a1.mjs';
import { passes } from './checks.mjs';

export const LOOPS = { K1, K2, K3, K4, K5, K6, K7, K8, K9, K10, K11, K12, K13, W1, W2, WI, W3, WF, W4, W5, W6, FX, A1 };
const ROOT = path.resolve(import.meta.dirname, '..');
const LIVE = path.join(ROOT, 'data/live.json');
export const readLive = () => (fs.existsSync(LIVE) ? JSON.parse(fs.readFileSync(LIVE, 'utf8')) : { made: null, loops: [] });

/** one loop's tests: every configuration built and checked, the side panels counted, coverage judged */
export function runLoop(L) {
  const cfgs = L.configs(), results = [], panels = new Map();
  for (const c of cfgs) {
    const u = L.build(c), rs = L.check(u);
    results.push({ c, key: L.configKey(c), ok: passes(rs), rs });
    if (u.side) { const k = `${c.H}`; if (!panels.has(k)) panels.set(k, new Set()); panels.get(k).add(u.side.L.part).add(u.side.R.part); } // a run (K13) has no side panels of its own
  }
  const byCheck = {};
  for (const r of results) for (const x of r.rs) { const b = (byCheck[x.id] ??= { id: x.id, severity: x.severity, pass: 0, fail: 0, fails: [] }); if (x.ok) b.pass++; else { b.fail++; if (b.fails.length < 6) b.fails.push(`${describe(r.c)}: ${x.what}`); } if (x.severity === 'must' && !x.ok) b.severity = 'must'; }
  const cov = L.coverage();
  return {
    id: L.id, title: L.title, rulesVersion: L.rulesVersion, construct: L.construct, box: L.box, options: L.options,
    configs: cfgs.length, keys: [...new Set(results.map((r) => r.key))], pass: results.filter((r) => r.ok).length,
    checks: Object.values(byCheck), sidePanels: Object.fromEntries([...panels].map(([h, s]) => [h, s.size])),
    coverage: cov, coverageSummary: summarise(cov), ok: results.every((r) => r.ok),
    ...(L.variants ? { variants: L.variants() } : {}), // a loop whose options multiply without changing the build (WF's glass shades)
  };
}
/** a configuration in words, for a failure line */
export const describe = (c) => c.length ? `${c.layout} ${c.ends.join('-')} ${c.length} mm ${c.maker}` : `${c.box ? `${c.box} ` : ""}${c.layout} ${c.opening} ${c.maker} H${c.H} W${c.W}${c.hand ? (c.layout === 'B:S' ? ` blind ${c.hand}` : ` hinged ${c.hand}`) : ''}${c.door != null ? ` door ${c.door}` : ''}${c.fitting ? ` ${c.fitting}` : ''}${c.shelves != null ? ` ${c.shelves} shelves${c.partition ? ' partition' : ''}` : ''}${c.baskets ? ` ${c.baskets} baskets` : ''}${c.fitout ? ` fit-out ${c.fitout.map((k) => k ?? '-').join('/')}` : ''}${c.purpose ? ` purpose ${c.purpose}` : ''}${c.plans ? ` bays ${c.plans.map((p) => (typeof p === 'string' ? p : `${p.top}/${p.drawers}/${p.under}/${p.split}`)).join(' + ')}` : ''}`;
function summarise(cov) {
  const s = {};
  for (const st of ['covered', 'covered with a difference', 'not covered']) {
    const xs = cov.filter((c) => c.status === st);
    s[st] = { modules: xs.length, homes: xs.reduce((a, c) => a + c.homes, 0), pieces: xs.reduce((a, c) => a + c.pieces, 0), HL: xs.filter((c) => c.brand === 'HL').length, DC: xs.filter((c) => c.brand === 'DC').length };
  }
  return s;
}

/** regression: every live loop still passes, and the new loop repeats nothing live (no configuration key built twice, no
 *  module claimed by two loops) */
export function regress(run, live = readLive()) {
  const issues = [], rerun = [];
  for (const l of live.loops) {
    if (l.id === run.id) continue;
    const L = LOOPS[l.id]; if (!L) { issues.push(`live loop ${l.id} has no code`); continue; }
    const r = runLoop(L); rerun.push({ id: l.id, ok: r.ok, pass: r.pass, configs: r.configs });
    if (!r.ok) issues.push(`live loop ${l.id} no longer passes (${r.configs - r.pass} configurations fail)`);
    const dupKeys = run.keys.filter((k) => l.keys.includes(k)); if (dupKeys.length) issues.push(`${dupKeys.length} configuration(s) already live in ${l.id}: ${dupKeys.slice(0, 3).join('; ')}`);
    // a layer loop (FX, WF, WI: options.layer) is made over its base loops' units, so it covers their modules again by
    // design (PD, 11 Dec 2026: "mark them as layer loops"); a module is a repeat only between two loops that are not a
    // layer over the other, nor both layers
    const overOf = (o) => [].concat(o?.over ?? []), lay = run.options?.layer, layL = L.options?.layer;
    const layered = (lay && (overOf(run.options).includes(l.id) || layL)) || (layL && overOf(L.options).includes(run.id));
    const mine = new Set(run.coverage.filter((c) => c.status !== 'not covered').map((c) => c.id)), dupMods = layered ? [] : (l.modules ?? []).filter((m) => mine.has(m));
    if (dupMods.length) issues.push(`${dupMods.length} module(s) already covered by ${l.id}`);
  }
  // within the loop: a module claimed once, a key built once
  const ids = run.coverage.map((c) => c.id); if (new Set(ids).size !== ids.length) issues.push('a module appears twice in its coverage');
  return { ok: !issues.length, issues, rerun };
}

function writeRecord(run, reg) {
  fs.mkdirSync(path.join(ROOT, '.data/loops'), { recursive: true });
  fs.writeFileSync(path.join(ROOT, `.data/loops/${run.id}.json`), JSON.stringify({ ...run, regression: reg, at: new Date().toISOString() }, null, 1));
  const n = (x) => x.toLocaleString('en-IN'), S = run.coverageSummary;
  const md = [`# Loop ${run.id}: ${run.title}`, '', `*SKU Creator V3. Written by \`node src/loop.mjs ${run.id}\` on ${new Date().toISOString().slice(0, 10)}; rules ${run.rulesVersion}. The configuration-by-configuration record is in \`.data/loops/${run.id}.json\`.*`, '',
    `**${run.ok && reg.ok ? 'Passes' : 'Does not pass yet'}: ${n(run.pass)} of ${n(run.configs)} configurations hold every must; ${Object.entries(run.sidePanels).map(([h, k]) => `${k} side panel${k === 1 ? '' : 's'} at ${h} mm`).join(', ')}.**`, '',
    ...(run.variants ? [`With the glass shades each is offered in (a shade changes only the colour): ${n(run.variants.total)} variants.`, ''] : []),
    `Box: ${run.box}. Built for ${run.keys.length} catalogue entries (layout and opening); each at every maker, height and width it is made at.`, '',
    '## Checks', '', '| Check | | Pass | Fail | First failures |', '|---|---|---:|---:|---|',
    ...run.checks.map((c) => `| ${c.id} | ${c.severity} | ${n(c.pass)} | ${n(c.fail)} | ${c.fails.slice(0, 2).join('; ').replace(/\|/g, '/')} |`), '',
    '## Coverage of the modules mapped to this box', '', '| | Modules | HomeLane | DesignCafe | Homes | Pieces |', '|---|---:|---:|---:|---:|---:|',
    ...Object.entries(S).map(([k, v]) => `| ${k} | ${v.modules} | ${v.HL} | ${v.DC} | ${n(v.homes)} | ${n(v.pieces)} |`), '',
    ...(run.coverage.filter((c) => c.status === 'not covered').map((c) => `- Not covered: ${c.code} ${c.name} (${c.why})`)), '',
    '## Regression', '', reg.ok ? `Nothing repeats: no configuration or module is already live elsewhere${reg.rerun.length ? `; ${reg.rerun.map((r) => `${r.id} still passes ${r.pass} of ${r.configs}`).join(', ')}` : ' (the first loop)'}.` : reg.issues.map((i) => `- ${i}`).join('\n'), ''];
  fs.writeFileSync(path.join(ROOT, `docs/loops/${run.id}.md`), md.join('\n'));
}

export function makeLive(run, live = readLive()) {
  const entry = { id: run.id, title: run.title, construct: run.construct, box: run.box, options: run.options, rulesVersion: run.rulesVersion,
    keys: run.keys, modules: run.coverage.filter((c) => c.status !== 'not covered').map((c) => c.id), coverage: run.coverageSummary, sidePanels: run.sidePanels,
    configs: run.configs, live_since: new Date().toISOString().slice(0, 10) };
  live.loops = [...live.loops.filter((l) => l.id !== run.id), entry];
  live.made = new Date().toISOString();
  fs.writeFileSync(LIVE, JSON.stringify(live, null, 1));
  return entry;
}

if (process.argv[1] && path.resolve(process.argv[1]) === path.resolve(import.meta.filename)) {
  const id = process.argv[2], L = LOOPS[id];
  if (!L) { console.error(`which loop? ${Object.keys(LOOPS).join(', ')}`); process.exit(1); }
  const run = runLoop(L), reg = regress(run);
  writeRecord(run, reg);
  const S = run.coverageSummary;
  console.log(`${run.id} ${run.title}: ${run.pass}/${run.configs} configurations hold every must; side panels by height ${JSON.stringify(run.sidePanels)}`);
  if (run.variants) console.log(`  with the glass shades: ${run.variants.total} variants`);
  for (const c of run.checks) console.log(`  ${c.fail ? (c.severity === 'must' ? 'FAIL' : 'warn') : ' ok '} ${c.id.padEnd(20)} ${c.pass} pass ${c.fail} fail${c.fails.length ? `  e.g. ${c.fails[0]}` : ''}`);
  console.log(`  coverage: ${Object.entries(S).map(([k, v]) => `${k} ${v.modules} (${v.homes} homes)`).join(', ')}`);
  console.log(`  regression: ${reg.ok ? 'ok' : reg.issues.join('; ')}`);
  if (process.argv.includes('--live')) {
    const allMapped = run.coverage.every((c) => c.status);
    if (run.ok && reg.ok && allMapped) { const e = makeLive(run); console.log(`  LIVE: ${e.id} (${e.keys.length} catalogue entries, ${e.modules.length} modules covered)`); }
    else { console.log('  not made live: every must, the regression and every module\'s call must hold first'); process.exit(2); }
  }
}
