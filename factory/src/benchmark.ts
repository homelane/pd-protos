// The factories' own jobs as a benchmark (PD, 9 Dec 2026: "I have a lot of files that I want to pass through and check the
// efficacy. That's what we should use to train our system to do better"). Each folder is one job as the factory sent it:
// Nucleus's cut list (.csv), and what the saw software made of it: Cut Rite's .saw (Homag, MA Interiors) or OptiPlanning's
// XML in a .zip (Biesse, Avayukta). Every job is nested exactly as a run nests it, checked by the cut rules and the PTX
// replay, and counted against the factory's sheets and cutting cycles, board by board.
//
//   npm run benchmark -- [--dir "Zip files"] [--only <text>] [--first <n>]
//
// Writes .data/benchmark/<stamp>/ (runtime data, never in git: the job names are customer IDs): jobs.csv (a job a row),
// boards.csv (every board where our sheets differ from the factory's) and summary.txt; and adds one line to
// .data/benchmark/history.jsonl, so each change to the nester is measured against the last (the score to beat).
import fs from 'node:fs';
import path from 'node:path';
import { compare, cutRiteCounts, importCutList, optiPlanningCounts, readOptiPlanning, type FactoryCount } from './compare.ts';
import { nestConfig } from './nesting.ts';
import { ROOT } from './paths.ts';
import { checkPtx } from './ptxcheck.ts';
import { checkNest } from './rules.ts';
import { ptx } from './saw.ts';
import { load } from './store.ts';

const cell = (v: unknown) => { const s = String(v ?? ''); return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
const csv = (rows: unknown[][]) => rows.map((r) => r.map(cell).join(',')).join('\r\n') + '\r\n';
const reEsc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

export interface JobResult {
  job: string; tool: 'Cut Rite' | 'OptiPlanning'; parts: number; /** the parts the factory's file optimised: fewer than the cut list's and its sheets don't cover them all */ their_parts: number; theirs: number; ours: number; diff: number;
  theirs_cycles: number; ours_cycles: number; turned: number; rules: number; ptx_errors: number; seconds: number;
  boards: { board: string; parts: number; area_m2: number; theirs: number; ours: number; yield: number }[];
}

export function benchmarkJob(dir: string): JobResult | null {
  const files = fs.readdirSync(dir);
  const list = files.find((f) => f.toLowerCase().endsWith('.csv'));
  const saw = files.find((f) => f.toLowerCase().endsWith('.saw')), zip = files.find((f) => f.toLowerCase().endsWith('.zip'));
  if (!list || !(saw || zip)) return null;
  const job = path.basename(list, path.extname(list)), t0 = Date.now();
  const imp = importCutList(fs.readFileSync(path.join(dir, list), 'utf8'));
  let theirs: FactoryCount, tool: JobResult['tool'], machine: string;
  if (saw) { theirs = cutRiteCounts(fs.readFileSync(path.join(dir, saw), 'latin1'), saw); tool = 'Cut Rite'; machine = 'ma-saw-1'; }
  else { theirs = optiPlanningCounts(readOptiPlanning(path.join(dir, zip!)), new RegExp(`^${reEsc(job)}[0-9a-z]{0,2}\\.xml$`, 'i'), zip!); tool = 'OptiPlanning'; machine = 'av-saw-1'; }
  const st = load(), m = st.factories.flatMap((f) => f.machines).find((x) => x.id === machine)!;
  const cfg = nestConfig(st, m, true);
  const { sheets, oversize, rows } = compare(imp, saw ? theirs : null, saw ? null : theirs, cfg);
  const rules = checkNest(imp.parts, sheets, cfg, oversize).length;
  const chk = checkPtx(ptx({ name: job.slice(0, 40), title: job, date: new Date().toISOString().slice(0, 10), customer: 'HomeLane', notes: ['benchmark'] }, sheets, () => '', cfg.saw.book_mm));
  const fac = (r: (typeof rows)[number]) => (saw ? r.cutrite : r.optiplanning) ?? 0;
  const t = rows.reduce((a, r) => a + fac(r), 0), o = rows.reduce((a, r) => a + r.ours, 0);
  return {
    job, tool, parts: imp.parts.length, their_parts: theirs.parts, theirs: t, ours: o, diff: o - t, theirs_cycles: theirs.cycles,
    ours_cycles: chk.patterns.reduce((a, p) => a + p.cycles, 0), turned: sheets.filter((s) => s.turned).length,
    rules, ptx_errors: chk.errors.length, seconds: Math.round((Date.now() - t0) / 100) / 10,
    boards: rows.map((r) => ({ board: r.board, parts: r.parts, area_m2: r.area_m2, theirs: fac(r), ours: r.ours, yield: r.ours_yield })),
  };
}

function main() {
  const args = process.argv.slice(2), flag = (k: string) => { const i = args.indexOf(`--${k}`); return i < 0 ? undefined : args[i + 1]; };
  const root = path.resolve(flag('dir') ?? path.join(ROOT, 'Zip files')), only = flag('only');
  const first = Number(flag('first')) || Infinity;
  const dirs = fs.readdirSync(root).map((d) => path.join(root, d)).filter((d) => fs.statSync(d).isDirectory() && (!only || d.includes(only))).sort().slice(0, first);
  const results: JobResult[] = [];
  for (const d of dirs) {
    try {
      const r = benchmarkJob(d);
      if (!r) { console.log(`  ${path.basename(d)}: no cut list with a .saw or .zip beside it, left out`); continue; }
      results.push(r);
      console.log(`  ${r.job.padEnd(20)} ${r.tool.padEnd(12)} parts ${String(r.parts).padStart(4)}${r.their_parts < r.parts ? ` (theirs ${r.their_parts})` : ''}  sheets ${String(r.theirs).padStart(3)} theirs, ${String(r.ours).padStart(3)} ours (${r.diff > 0 ? '+' : ''}${r.diff})  cycles ${r.theirs_cycles} / ${r.ours_cycles}${r.rules || r.ptx_errors ? `  CHECKS: ${r.rules} rules, ${r.ptx_errors} PTX` : ''}  ${r.seconds}s`);
    } catch (e) { console.log(`  ${path.basename(d)}: ${(e as Error).message}`); }
  }
  const sum = (k: 'theirs' | 'ours' | 'theirs_cycles' | 'ours_cycles' | 'parts') => results.reduce((a, r) => a + r[k], 0);
  const stamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19), out = path.join(ROOT, '.data', 'benchmark', stamp);
  fs.mkdirSync(out, { recursive: true });
  fs.writeFileSync(path.join(out, 'jobs.csv'), csv([['Job', 'Saw software', 'Parts', 'Parts in their file', 'Their sheets', 'Our sheets', 'Ours less theirs', 'Their cycles', 'Our cycles', 'Our turned sheets', 'Cut rules broken', 'PTX errors', 'Seconds'],
    ...results.map((r) => [r.job, r.tool, r.parts, r.their_parts, r.theirs, r.ours, r.diff, r.theirs_cycles, r.ours_cycles, r.turned, r.rules, r.ptx_errors, r.seconds])]));
  fs.writeFileSync(path.join(out, 'boards.csv'), csv([['Job', 'Saw software', 'Board', 'Parts', 'Parts area m2', 'Their sheets', 'Our sheets', 'Ours less theirs', 'Our yield %'],
    ...results.flatMap((r) => r.boards.filter((b) => b.ours !== b.theirs).map((b) => [r.job, r.tool, b.board, b.parts, b.area_m2, b.theirs, b.ours, b.ours - b.theirs, b.yield]))]));
  const worse = results.filter((r) => r.diff > 0), better = results.filter((r) => r.diff < 0), short = results.filter((r) => r.their_parts < r.parts);
  const lines = [
    `${results.length} jobs, ${sum('parts')} parts: their sheets ${sum('theirs')}, ours ${sum('ours')} (${sum('ours') - sum('theirs') > 0 ? '+' : ''}${sum('ours') - sum('theirs')}); cycles theirs ${sum('theirs_cycles')}, ours ${sum('ours_cycles')}`,
    `Fewer sheets than the factory on ${better.length}, the same on ${results.length - worse.length - better.length}, more on ${worse.length}${worse.length ? `: ${worse.map((r) => `${r.job} +${r.diff}`).join(', ')}` : ''}`,
    ...(short.length ? [`The factory's file optimised fewer parts than the cut list on ${short.map((r) => `${r.job} (${r.their_parts} of ${r.parts})`).join(', ')}: its sheets there leave parts out, so ours are not comparable one for one`] : []),
    `Checks: ${results.every((r) => !r.rules && !r.ptx_errors) ? 'every nest keeps the cut rules and its PTX replays clean' : results.filter((r) => r.rules || r.ptx_errors).map((r) => `${r.job}: ${r.rules} rules, ${r.ptx_errors} PTX`).join('; ')}`,
  ];
  fs.writeFileSync(path.join(out, 'summary.txt'), lines.join('\n') + '\n');
  fs.appendFileSync(path.join(ROOT, '.data', 'benchmark', 'history.jsonl'), JSON.stringify({ at: new Date().toISOString(), jobs: results.length, parts: sum('parts'), theirs: sum('theirs'), ours: sum('ours'), theirs_cycles: sum('theirs_cycles'), ours_cycles: sum('ours_cycles'), worse: worse.map((r) => [r.job, r.diff]) }) + '\n');
  console.log(`\n${lines.join('\n')}\nWrote ${out}`);
}

if (process.argv[1]?.endsWith('benchmark.ts')) main();
