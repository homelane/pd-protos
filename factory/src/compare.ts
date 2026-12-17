// A factory's own cut list run through the platform, beside what Cut Rite (Homag) and OptiPlanning (Biesse) made of it
// (PD, 13 Nov 2026: "run the same data through our platform... equally or better optimised... are we getting the file
// correctly"). The cut list is Nucleus's export to the saw software, one row per piece; the parts go through exactly what a
// batch uses: the nest (nestParts, on the saw's settings and each board's sheet size from the store), the PTX writer and its replay check, the sheet drawings and the cutting
// list. The factories' counts are read from their own files: Cut Rite's .saw (each PTN2 pattern's run of sheets) and
// OptiPlanning's XML (each Solution pattern's Rep).
//
//   npm run compare -- --cutlist <csv> [--cutrite <.saw>] [--optiplanning <.zip or folder>] [--machine <saw id>] [--out <dir>]
//   (--machine: the saw whose settings it nests by, ma-saw-1 by default)
//   [--agent [--agent-max-parts 2000] [--agent-budget <usd>] [--agent-boards "name;name"]]: then let the optimisation agent
//   (nestagent.ts) improve the platform's nest of each board on two sheets or more, under the same rules and checks, while
//   the agents' spend stays under the budget (and the cap)
//
// Writes to .data/compare/<stamp>/ (runtime data, not in git): comparison.csv, cutting-list.csv, <job>.ptx, check.txt,
// sheets.html and sheets.pdf (Chrome, headless). Projects are lettered A, B, C... and no customer name, ID or price from
// the cut list is written: a factory's file carries them, ours does not need them.
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { projectColours, sheetsHtml } from './drawing.ts';
import { nestConfig, nestParts, sheetArea, stocked, type NestConfig, type Sheet } from './nesting.ts';
import { boardKey, type Part } from './parts.ts';
import { ROOT } from './paths.ts';
import { checkPtx } from './ptxcheck.ts';
import { cuttingList, ptx } from './saw.ts';
import { load } from './store.ts';
import { checkNest, cutRules } from './rules.ts';
import { CAP, spent } from './claude.ts';
import { improveBoard, type AgentBoard } from './nestagent.ts';

/** RFC 4180 rows: quotes, doubled quotes, commas and line ends inside quotes. */
export function csvRows(text: string): string[][] {
  const rows: string[][] = []; let row: string[] = [], cell = '', q = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (q) { if (c === '"') { if (text[i + 1] === '"') { cell += '"'; i++; } else q = false; } else cell += c; continue; }
    if (c === '"') q = true;
    else if (c === ',') { row.push(cell); cell = ''; }
    else if (c === '\n' || c === '\r') { if (c === '\r' && text[i + 1] === '\n') i++; row.push(cell); rows.push(row); row = []; cell = ''; }
    else cell += c;
  }
  if (cell || row.length) { row.push(cell); rows.push(row); }
  return rows.filter((r) => r.some((x) => x.trim()));
}

export const boardName = (s: string) => s.trim().toUpperCase().replace(/\s+/g, ' ');

export interface Imported {
  parts: Part[]; notCut: { board: string; name: string; why: string; project: string; row: number }[]; projects: string[]; rows: number;
  /** the file as it came, for a cut list written back in its own columns: its header, its rows, each part's row and each
   *  row's project */
  table: { head: string[]; rows: string[][]; rowOf: Record<string, number>; projectOf: string[] };
}

/** Nucleus's cut list as parts: the cut size (before edge banding), its board as the saw software names it, grain from
 *  finishedGrainDir (1: along the length). Pieces with no thickness (glass and mirror) are not cut on the panel saw. */
/** `ids`: keep each project's own ID from the file (a run's labels need it); else letter them (a comparison shared on). */
export function importCutList(text: string, o: { ids?: boolean } = {}): Imported {
  const [head, ...body] = csvRows(text.replace(/^﻿/, ''));
  const col = (k: string) => { const i = head.indexOf(k); if (i < 0) throw new Error(`The cut list has no ${k} column`); return i; };
  const C = { cust: col('customerId'), name: col('component'), room: col('roomIdentity'), mod: col('superOrdinateMaterialCode'), pos: col('modulePosition'),
    mat: col('finishedMatlName'), core: col('coreMaterial'), colour: col('topSurfaceColour'), L: col('cutLength'), W: col('cutWidth'), T: col('cutThickness'),
    grain: col('finishedGrainDir'), ebT: col('ebThickness'), ebName: col('ebColour'), base: col('baseQty') };
  const letters = new Map<string, string>();
  const parts: Part[] = [], notCut: Imported['notCut'] = [];
  // one finish a board: the factory's board name already says it (the laminate column can differ within one board)
  const finishOf = new Map<string, string>();
  const rowOf: Record<string, number> = {}, projectOf: string[] = [];
  let n = 0;
  for (const [ri, r] of body.entries()) {
    const cust = r[C.cust];
    if (!letters.has(cust)) letters.set(cust, o.ids ? cust : `Project ${String.fromCharCode(65 + letters.size)}`);
    const project = letters.get(cust)!, board = boardName(r[C.mat]);
    projectOf[ri] = project;
    const L = Number(r[C.L]), W = Number(r[C.W]), T = Number(r[C.T]);
    if (!(T > 0) || !(L > 0) || !(W > 0)) { notCut.push({ board, name: r[C.name], why: 'no thickness or size: glass or mirror, not cut on the panel saw', project, row: ri }); continue; }
    const qty = Math.max(1, Math.round(Number(r[C.base]) || 1));
    if (!finishOf.has(board)) finishOf.set(board, r[C.colour] || r[C.core]);
    const finish = finishOf.get(board)!;
    for (let k = 0; k < qty; k++) {
      const id = `${o.ids ? project : project.slice(-1)}-${String(++n).padStart(4, '0')}`;
      rowOf[id] = ri;
      parts.push({
        id, project, line: `${r[C.mod]}/${r[C.pos]}`, module: `${r[C.pos]} ${r[C.mod]}`, room: r[C.room],
        name: r[C.name], group: 'panel', length: L, width: W, thickness: T,
        material: board, finish, board: boardKey(board, T, finish), grain: r[C.grain] === '1' ? 'length' : 'none',
        band: { long: Number(r[C.ebT]) > 0 ? 2 : 0, short: Number(r[C.ebT]) > 0 ? 2 : 0, finish: r[C.ebName] || null },
        ops: [], drilled: null,
      });
    }
  }
  return { parts, notCut, projects: [...letters.values()], rows: body.length, table: { head, rows: body, rowOf, projectOf } };
}

export interface FactoryCount { boards: Map<string, number>; size: Map<string, string>; patterns: number; cycles: number; parts: number; source: string }

/** Cut Rite's saw file: BRD2 lists the boards (1-based), each PTN2 a pattern with its board and its run of sheets. */
export function cutRiteCounts(text: string, source: string): FactoryCount {
  const lines = text.split(/\r?\n/), brd: string[] = [], size = new Map<string, string>(), boards = new Map<string, number>();
  let patterns = 0, parts = 0, cycles = 0;
  for (const l of lines) {
    const f = l.split(',');
    if (f[0] === 'BRD2') { const b = boardName(f[1]); brd.push(b); size.set(b, `${f[2]} x ${f[3]}`); }
    if (f[0] === 'PNL2' && Number(f[3]) > 0) parts += Number(f[5]) || 0;
    if (f[0] === 'PTN2') { patterns++; cycles += Number(f[4]) || 1; const b = brd[Number(f[1]) - 1]; boards.set(b, (boards.get(b) ?? 0) + Number(f[3])); }
  }
  return { boards, size, patterns, cycles, parts, source };
}

/** OptiPlanning's XML, one board's list a file: the board's Material Code, each Solution Pattern's Rep its sheets. Only the
 *  files named after the cut list are this job (an export can carry other batches beside it). */
export function optiPlanningCounts(files: { name: string; text: string }[], job: RegExp, source: string): FactoryCount {
  const boards = new Map<string, number>(), size = new Map<string, string>();
  let patterns = 0, parts = 0, cycles = 0;
  for (const f of files.filter((x) => job.test(x.name))) {
    const mat = /<Material [^>]*Code='([^']*)'/.exec(f.text)?.[1];
    const brd = /<Board [^>]*L='([\d.]+)' W='([\d.]+)'/.exec(f.text);
    if (!mat) continue;
    const b = boardName(mat);
    if (brd) size.set(b, `${Number(brd[1])} x ${Number(brd[2])}`);
    parts += Number(/<CutList [^>]*NParts='(\d+)'/.exec(f.text)?.[1] ?? 0);
    for (const m of f.text.matchAll(/<Pattern [^>]*Rep='(\d+)'(?: Cyc='(\d+)')?/g)) { patterns++; cycles += Number(m[2] ?? 1); boards.set(b, (boards.get(b) ?? 0) + Number(m[1])); }
  }
  return { boards, size, patterns, cycles, parts, source };
}

/** Board names the factories cut to 25 or 50 characters: match ours to theirs by the longest shared start. */
function match(ours: string, theirs: Iterable<string>): string | null {
  let best: string | null = null;
  for (const t of theirs) if ((ours === t || ours.startsWith(t) || t.startsWith(ours)) && (!best || t.length > best.length)) best = t;
  return best;
}

const cell = (v: unknown) => { const s = String(v ?? ''); return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
const csv = (rows: unknown[][]) => rows.map((r) => r.map(cell).join(',')).join('\r\n') + '\r\n';
const esc = (s: unknown) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);

export interface Row { agent?: { sheets: number | null; accepted: boolean | null; rules: string; usd: number }; board: string; parts: number; area_m2: number; size_cutrite: string; size_ours: string; cutrite: number | null; optiplanning: number | null; ours: number; ours_yield: number; vs_best: number | null }

export function compare(imp: Imported, cr: FactoryCount | null, op: FactoryCount | null, cfg: NestConfig) {
  const { sheets, oversize } = nestParts(imp.parts, 1, cfg);
  const byBoard = new Map<string, Sheet[]>();
  for (const s of sheets) byBoard.set(s.material, [...(byBoard.get(s.material) ?? []), s]);
  const boards = [...new Set(imp.parts.map((p) => p.material))].sort();
  const rows: Row[] = boards.map((b) => {
    const ps = imp.parts.filter((p) => p.material === b), ss = byBoard.get(b) ?? [];
    const area = ps.reduce((a, p) => a + p.length * p.width, 0);
    const kc = cr ? match(b, cr.boards.keys()) ?? match(b, cr.size.keys()) : null, ko = op ? match(b, op.boards.keys()) : null;
    const c = cr ? (kc ? cr.boards.get(kc) ?? 0 : null) : null, o = op ? (ko ? op.boards.get(ko) ?? 0 : null) : null;
    const best = [c, o].filter((x): x is number => x != null);
    return { board: b, parts: ps.length, area_m2: Math.round(area / 1e4) / 100, size_cutrite: kc ? cr!.size.get(kc) ?? '' : '', size_ours: ss[0] ? `${stocked(ss[0]).length} x ${stocked(ss[0]).width}` : '', cutrite: c, optiplanning: o, ours: ss.length,
      ours_yield: ss.length ? Math.round((area / ss.reduce((a, s) => a + sheetArea(s), 0)) * 1000) / 10 : 0, vs_best: best.length ? ss.length - Math.min(...best) : null };
  });
  return { sheets, oversize, rows };
}

export function readOptiPlanning(p: string): { name: string; text: string }[] {
  if (fs.statSync(p).isDirectory()) return fs.readdirSync(p).filter((f) => f.endsWith('.xml')).map((f) => ({ name: f, text: fs.readFileSync(path.join(p, f), 'utf8') }));
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'optiplanning-'));
  try { execFileSync('unzip', ['-qo', p, '-d', tmp]); return readOptiPlanning(tmp); } finally { fs.rmSync(tmp, { recursive: true, force: true }); }
}

const CHROME = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';

async function main() {
  const args = process.argv.slice(2), flag = (k: string) => { const i = args.indexOf(`--${k}`); return i < 0 ? undefined : args[i + 1]; };
  const list = flag('cutlist');
  if (!list) { console.error('Use: npm run compare -- --cutlist <csv> [--cutrite <.saw>] [--optiplanning <.zip or folder>] [--out <dir>]'); process.exit(2); }
  const job = path.basename(list, path.extname(list));
  const imp = importCutList(fs.readFileSync(list, 'utf8'));
  const cr = flag('cutrite') ? cutRiteCounts(fs.readFileSync(flag('cutrite')!, 'latin1'), path.basename(flag('cutrite')!)) : null;
  const op = flag('optiplanning') ? optiPlanningCounts(readOptiPlanning(flag('optiplanning')!), new RegExp(`^${job.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}[0-9a-z]{0,2}\\.xml$`), path.basename(flag('optiplanning')!)) : null;
  const st = load(), mid = flag('machine') ?? 'ma-saw-1';
  const machine = st.factories.flatMap((f) => f.machines).find((m) => m.id === mid);
  if (!machine) throw new Error(`No machine ${mid} in the store`);
  const cfg = nestConfig(st, machine, true);
  const { sheets, oversize, rows } = compare(imp, cr, op, cfg);
  // the platform's own nest, checked by every nest rule (rules.ts), as a batch checks it
  const ruleCheck = checkNest(imp.parts, sheets, cfg, oversize);

  // the optimisation agent, board by board, on the platform's nest, under the same rules and checks; four at a time,
  // within the budget
  const agentRuns: AgentBoard[] = [], skipped: { board: string; parts: number; why: string }[] = [];
  if (args.includes('--agent')) {
    const maxParts = Number(flag('agent-max-parts') ?? 2000), only = flag('agent-boards')?.split(';').map((x) => x.trim().toUpperCase()).filter(Boolean);
    const budget = Math.min(Number(flag('agent-budget') ?? Infinity), CAP() - 0.25);
    const boards = [...new Set(imp.parts.map((p) => p.board))].map((b) => ({ b, ps: imp.parts.filter((p) => p.board === b), own: sheets.filter((s) => s.board === b) }))
      .filter((x) => x.own.length >= 2 && (!only || only.some((o) => x.b.toUpperCase().includes(o)))).sort((x, y) => y.own.length - x.own.length);
    let used = 0, running = 0;
    const queue = boards.filter((x) => { if (x.ps.length > maxParts) { skipped.push({ board: x.b, parts: x.ps.length, why: `over ${maxParts} parts` }); return false; } return true; });
    await new Promise<void>((done) => {
      const next = () => {
        while (running < 4 && queue.length) {
          // what is spent so far (every call is logged, a failed one too), plus a cautious guess for each board still
          // running and this one: a board starts only if all could finish within the budget
          const x = queue.shift()!, guess = 0.6 + x.ps.length * 0.002;
          if (spent() + used + guess > budget) { skipped.push({ board: x.b, parts: x.ps.length, why: `the agents' budget ($${budget.toFixed(2)} spent in all) would be passed` }); continue; }
          running++; used += guess;
          improveBoard(x.ps, x.own, cfg, x.b, oversize.filter((p) => p.board === x.b)).then((r) => { agentRuns.push(r); console.log(`  agent: ${x.b.split('|')[0]} ${x.ps.length} parts: ${r.accepted ? `${r.before.sheets} to ${r.after.sheets} sheets, ${r.before.cycles} to ${r.after.cycles} cycles` : r.notes.slice(0, 140)}, $${r.usd.toFixed(3)}`); })
            .catch((e: Error) => { skipped.push({ board: x.b, parts: x.ps.length, why: e.message }); })
            .finally(() => { running--; used -= guess; if (!queue.length && !running) done(); else next(); });
        }
        if (!queue.length && !running) done();
      };
      next();
    });
    for (const r of rows) {
      const a = agentRuns.find((x) => x.board.split('|')[0] === r.board), sk = skipped.find((x) => x.board.split('|')[0] === r.board);
      r.agent = a ? { sheets: a.after.sheets, accepted: a.accepted, rules: a.accepted ? `improved: ${a.before.cycles} to ${a.after.cycles} cycles` : a.notes.split(':')[0], usd: Math.round(a.usd * 1000) / 1000 }
        : { sheets: null, accepted: null, rules: sk ? `not run: ${sk.why}` : '', usd: 0 };
    }
  }

  const stamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
  const out = path.resolve(flag('out') ?? path.join(ROOT, '.data', 'compare', stamp));
  fs.mkdirSync(out, { recursive: true });
  const drawing = () => '';
  const date = new Date().toISOString().slice(0, 10);
  const text = ptx({ name: job.slice(0, 40), title: job, date, customer: 'HomeLane', notes: [`${job}: ${imp.parts.length} parts of ${imp.projects.length} projects, nested by Factory Alterego (V2 nest)`, 'Patterns from Factory Alterego, not Cut Rite or OptiPlanning: a comparison, not for the saw'] }, sheets, drawing, cfg.saw.book_mm);
  const chk = checkPtx(text);
  fs.writeFileSync(path.join(out, `${job}.ptx`), text);
  fs.writeFileSync(path.join(out, 'cutting-list.csv'), cuttingList(imp.parts, drawing));
  const tot = (k: 'cutrite' | 'optiplanning' | 'ours') => rows.reduce((a, r) => a + (r[k] ?? 0), 0);
  fs.writeFileSync(path.join(out, 'comparison.csv'), csv([
    ['Board', 'Parts', 'Parts area m2', 'Cut Rite sheet', 'Our sheet', 'Cut Rite sheets', 'OptiPlanning sheets', 'Factory Alterego sheets', 'Factory Alterego yield %', 'Ours less best (sheets)', 'Agent sheets', 'Agent and the rules', 'Agent cost $'],
    ...rows.map((r) => [r.board, r.parts, r.area_m2, r.size_cutrite, r.size_ours, r.cutrite ?? '', r.optiplanning ?? '', r.ours, r.ours_yield, r.vs_best ?? '', r.agent?.sheets ?? '', r.agent?.rules ?? '', r.agent?.usd ?? '']),
    ['Total', imp.parts.length, Math.round(rows.reduce((a, r) => a + r.area_m2, 0) * 100) / 100, '', '', cr ? tot('cutrite') : '', op ? tot('optiplanning') : '', tot('ours'), '', '', '', '', ''],
  ]));
  const report = [
    `Job ${job}: ${imp.rows} rows, ${imp.parts.length} parts cut on the saw, ${imp.notCut.length} not (${[...new Set(imp.notCut.map((x) => x.board))].join(', ')}), ${imp.projects.length} projects`,
    `Sheets: Cut Rite ${cr ? `${tot('cutrite')} (${cr.parts} parts)` : 'not given'}; OptiPlanning ${op ? `${tot('optiplanning')} (${op.parts} parts)` : 'not given'}; Factory Alterego ${tot('ours')}`,
    `Cutting cycles (patterns): Cut Rite ${cr ? `${cr.cycles} (${cr.patterns})` : 'not given'}; OptiPlanning ${op ? `${op.cycles} (${op.patterns})` : 'not given'}; Factory Alterego ${chk.patterns.reduce((a, p) => a + p.cycles, 0)} (${chk.patterns.length}), books up to ${cfg.saw.book_mm} mm high`,
    `Oversize (no sheet takes them): ${oversize.length ? oversize.map((p) => `${p.material} ${p.length} x ${p.width}`).join('; ') : 'none'}`,
    `Nested as ${machine.name} (${mid}) is set: ${cfg.saw.kerf_mm} mm blade, ${cfg.saw.trim_mm} mm trims, strips from ${cfg.saw.min_strip_mm} mm, books to ${cfg.saw.book_mm} mm; sheets ${[...new Set(sheets.map((s) => `${stocked(s).length} x ${stocked(s).width}`))].join(' and ')} (${[...new Set(sheets.filter((s) => stocked(s).width !== 1220).map((s) => s.material))].join(', ') || 'none'} on the larger)`,
    `Cut rules (rules.ts) on the platform's nest: ${ruleCheck.length ? `${ruleCheck.length} broken: ${ruleCheck.slice(0, 5).map((v) => `[${v.rule}] ${v.where}: ${v.detail}`).join('; ')}` : `all ${cutRules(cfg).filter((r) => r.checked === 'nest').length} nest rules hold`}`,
    `PTX check: ${chk.errors.length ? `${chk.errors.length} errors: ${chk.errors.slice(0, 5).join('; ')}` : 'no errors'}${chk.warnings.length ? `, ${chk.warnings.length} warnings: ${chk.warnings.slice(0, 5).join('; ')}` : ''}; ${chk.parts.length} parts, ${chk.patterns.length} patterns replayed`,
  ];
  if (agentRuns.length || skipped.length) {
    // the agent's changes put in place of the platform's sheets on their boards: the whole job's sheets and cycles, its
    // own saw file replayed
    const better = new Map(agentRuns.filter((a) => a.accepted).map((a) => [a.board, a.sheets]));
    let n = 1; const combined = [...new Set(sheets.map((s) => s.board))].flatMap((b) => better.get(b) ?? sheets.filter((s) => s.board === b)).map((sh) => ({ ...sh, id: `S${String(n++).padStart(3, '0')}` }));
    const atext = ptx({ name: `${job.slice(0, 34)}-agent`, title: `${job} agent`, date, customer: 'HomeLane', notes: [`${job}: the platform's nest with the optimisation agent's changes, under the same cut rules`, 'Patterns checked by the platform: a comparison, not for the saw'] }, combined, drawing, cfg.saw.book_mm);
    const achk = checkPtx(atext), broken = checkNest(imp.parts, combined, cfg, oversize);
    fs.writeFileSync(path.join(out, `${job}-agent.ptx`), atext);
    fs.writeFileSync(path.join(out, 'agent.json'), JSON.stringify({ runs: agentRuns.map((a) => ({ board: a.board, parts: a.parts, accepted: a.accepted, before: a.before, after: a.after, replaced: a.replaced, rounds: a.rounds, usd: a.usd, notes: a.notes, violations: a.violations })), skipped }, null, 1));
    report.push(`Optimisation agent: ${agentRuns.length} boards tried, ${better.size} improved, ${agentRuns.filter((a) => !a.accepted && a.violations.length).length} changes refused for a rule, ${agentRuns.filter((a) => !a.accepted && !a.violations.length).length} with no better change; ${skipped.length} not tried${skipped.length ? ` (${[...new Set(skipped.map((x) => x.why))].join('; ')})` : ''}; $${agentRuns.reduce((a, x) => a + x.usd, 0).toFixed(2)}`,
      `  With its changes: ${combined.length} sheets, ${achk.patterns.reduce((a, p) => a + p.cycles, 0)} cutting cycles (${achk.patterns.length} patterns); cut rules ${broken.length ? `${broken.length} broken` : 'all hold'}; saw file ${achk.errors.length ? `${achk.errors.length} errors` : 'no errors'}`);
  }
  fs.writeFileSync(path.join(out, 'check.txt'), report.join('\n') + '\n');

  // the PDF: a summary like the saw software's job costing, then every sheet drawn
  const colours = projectColours(imp.projects);
  let html = sheetsHtml({ batch: job, date, factory: 'Comparison run', machine: 'beam saw (PTX)', format: 'ptx', ext: 'ptx', sheets, colours, sawFile: `${job}.ptx` });
  const summary = `<h2 style="font-size:15px;margin:10px 0 6px">Sheets by board: Cut Rite, OptiPlanning and Factory Alterego</h2>
<table style="border-collapse:collapse;font-size:11px;margin-bottom:16px"><tr>${['Board', 'Parts', 'Area m²', 'Cut Rite', 'OptiPlanning', 'Ours', 'Our yield', 'Ours less best'].map((h) => `<th style="text-align:left;border-bottom:1px solid #999;padding:2px 6px">${h}</th>`).join('')}</tr>
${rows.map((r) => `<tr>${[r.board, r.parts, r.area_m2, r.cutrite ?? '', r.optiplanning ?? '', r.ours, `${r.ours_yield}%`, r.vs_best == null ? '' : r.vs_best > 0 ? `+${r.vs_best}` : r.vs_best].map((v, i) => `<td style="padding:1px 6px;${i ? 'text-align:right' : ''}">${esc(v)}</td>`).join('')}</tr>`).join('\n')}
<tr style="font-weight:700"><td style="padding:2px 6px">Total</td><td style="text-align:right">${imp.parts.length}</td><td></td><td style="text-align:right">${cr ? tot('cutrite') : ''}</td><td style="text-align:right">${op ? tot('optiplanning') : ''}</td><td style="text-align:right">${tot('ours')}</td><td></td><td></td></tr></table>
<p class="note">${report.map(esc).join('<br>')}</p>`;
  html = html.replace('<div class="legend">', `${summary}<div class="legend">`);
  fs.writeFileSync(path.join(out, 'sheets.html'), html);
  let pdf = 'not made (no Chrome)';
  if (fs.existsSync(CHROME)) {
    execFileSync(CHROME, ['--headless=new', '--disable-gpu', '--no-pdf-header-footer', `--print-to-pdf=${path.join(out, 'sheets.pdf')}`, `file://${path.join(out, 'sheets.html')}`], { stdio: 'ignore', timeout: 180_000 });
    pdf = fs.existsSync(path.join(out, 'sheets.pdf')) ? 'sheets.pdf' : 'Chrome made none';
  }
  console.log(report.join('\n'));
  console.log(`\nWrote ${out}: comparison.csv, cutting-list.csv, ${job}.ptx, check.txt, sheets.html, ${pdf}`);
  console.log('\nWorst boards (ours less the better of the two):');
  for (const r of [...rows].sort((a, b) => (b.vs_best ?? 0) - (a.vs_best ?? 0)).slice(0, 12)) console.log(`  ${r.board.padEnd(52)} parts ${String(r.parts).padStart(4)}  Cut Rite ${String(r.cutrite ?? '-').padStart(3)}  OptiPlanning ${String(r.optiplanning ?? '-').padStart(3)}  ours ${String(r.ours).padStart(3)} (${r.ours_yield}%)`);
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main().catch((e) => { console.error(e); process.exit(1); });
