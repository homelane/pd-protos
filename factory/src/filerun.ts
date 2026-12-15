// A run from a cut list (PD, 13 Nov 2026: "upload manually... select those and then get the final optimised files"): the
// cut list a factory's project planner exports (Homag's or Biesse's, Nucleus's columns), or the sample, read into parts;
// the projects a person picks from it, nested by the chosen saw's settings on each board's sheet; improved by the
// optimisation agent if asked; checked by every cut rule (rules.ts) and the saw file replayed cut by cut, refused
// otherwise; and the final files written: the PTX saw file, the cutting list, labels, the sheet drawings (HTML and PDF)
// and a README. A cut list carries no holes, so a run from one writes no drilling programs. Kept under .data/runs/<id>/.
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { bomAndCutList, boardOfLine, readBom, type BomFile } from './bom.ts';
import { importCutList, type Imported } from './compare.ts';
import { projectColours, sheetsHtml } from './drawing.ts';
import { improveBoard } from './nestagent.ts';
import { nestConfig, nestParts, sheetArea, stocked, type Sheet } from './nesting.ts';
import type { Part } from './parts.ts';
import { DATA } from './paths.ts';
import { checkPtx } from './ptxcheck.ts';
import { checkNest, cutRules } from './rules.ts';
import { cuttingList, ptx } from './saw.ts';
import type { State } from './store.ts';
import { zipFiles } from './zip.ts';

export const runsDir = () => path.join(DATA(), 'runs');
export const uploadsDir = () => path.join(DATA(), 'uploads');

/** What a cut list holds, project by project: what a person picks from. */
export function projectsIn(imp: Imported) {
  return imp.projects.map((id) => {
    const ps = imp.parts.filter((p) => p.project === id);
    return { id, parts: ps.length, boards: new Set(ps.map((p) => p.board)).size, rooms: [...new Set(ps.map((p) => p.room))].filter(Boolean), area_m2: Math.round(ps.reduce((a, p) => a + p.length * p.width, 0) / 1e4) / 100 };
  });
}

/** An upload kept as sent (it stays on this Mac, in .data, never in git); the sample is the one in samples/. */
export interface Source { name: string; imp: Imported; source: 'upload' | 'sample'; bom?: BomFile | null }
const uploadFile = (id: string) => path.join(uploadsDir(), `${id.replace(/[^A-Za-z0-9-]/g, '')}.json`);
type Kept = { name: string; text: string; bom?: { name: string; text: string } };
export function readUpload(id: string, samplePath: string): Source {
  if (id === 'sample') return { name: 'Sample projects', imp: importCutList(fs.readFileSync(samplePath, 'utf8'), { ids: true }), source: 'sample', bom: null };
  const f = uploadFile(id);
  if (!fs.existsSync(f)) throw new Error('That upload is no longer here: upload the cut list again.');
  const u = JSON.parse(fs.readFileSync(f, 'utf8')) as Kept;
  return { name: u.name, imp: importCutList(u.text, { ids: true }), source: 'upload', bom: u.bom ? readBom(u.bom.name, u.bom.text) : null };
}
/** A BOM beside an uploaded cut list (optional): read, its board lines found among the cut list's boards, kept with it. */
export function attachBom(id: string, name: string, text: string) {
  const f = uploadFile(id);
  if (!fs.existsSync(f)) throw new Error('Upload the cut list first, then its BOM.');
  const u = JSON.parse(fs.readFileSync(f, 'utf8')) as Kept, bom = readBom(name, text), imp = importCutList(u.text, { ids: true });
  const names = [...new Set(imp.parts.map((p) => p.material))];
  const boards = bom.rows.filter((r) => boardOfLine(bom, r, names)).length;
  fs.writeFileSync(f, JSON.stringify({ ...u, bom: { name, text } }));
  return { name, lines: bom.rows.length, board_lines: boards, by_project: bom.cols.project >= 0, columns: Object.fromEntries(Object.entries(bom.cols).filter(([, i]) => i >= 0).map(([k, i]) => [k, bom.head[i]])) };
}
export function dropBom(id: string) {
  const f = uploadFile(id);
  if (!fs.existsSync(f)) return;
  const { bom: _b, ...u } = JSON.parse(fs.readFileSync(f, 'utf8')) as Kept;
  fs.writeFileSync(f, JSON.stringify(u));
}
export function saveUpload(name: string, text: string) {
  const id = `U${new Date().toISOString().replace(/\D/g, '').slice(0, 14)}`;
  const imp = importCutList(text, { ids: true });
  if (!imp.parts.length) throw new Error('No parts in that file: is it the cut list the planner exports (customerId, cutLength, cutWidth, finishedMatlName...)?');
  fs.mkdirSync(uploadsDir(), { recursive: true });
  fs.writeFileSync(path.join(uploadsDir(), `${id}.json`), JSON.stringify({ name, text }));
  return { id, imp };
}

export interface FileRun {
  id: string; made: string; name: string; source: 'upload' | 'sample'; projects: string[];
  factory: string; machine: string; parts: number; not_cut: number;
  sheets: number; sheets_alone: number; patterns: number; cycles: number; yield_pct: number;
  boards: { board: string; parts: number; sheets: number; size: string; /** sheets cut with the board turned before ripping */ turned: number }[];
  rules: string; agent: { tried: number; improved: number; saved_sheets: number; saved_cycles: number; usd: number } | null;
  /** each project's boards: its share of the shared sheets and what it would take on its own (bom.csv has them by board) */
  by_project: { project: string; parts: number; sheets_share: number; sheets_alone: number }[];
  /** a BOM uploaded beside the cut list, written back with the counted sheets */
  bom: { name: string; lines: number; boards_counted: number; boards_added: number; projects: 'by line' | 'whole run' } | null;
  files: string[];
}

const CHROME = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const cell = (v: unknown) => { const s = String(v ?? ''); return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
const csv = (rows: unknown[][]) => rows.map((r) => r.map(cell).join(',')).join('\r\n') + '\r\n';

export async function makeFileRun(st: State, src: Source, o: { projects?: string[]; machine: string; agent?: boolean }): Promise<FileRun> {
  const f = st.factories.find((x) => x.machines.some((m) => m.id === o.machine)), m = f?.machines.find((x) => x.id === o.machine);
  if (!f || !m) throw new Error(`No machine ${o.machine}.`);
  const pick = o.projects?.length ? new Set(o.projects) : null;
  const parts: Part[] = src.imp.parts.filter((p) => !pick || pick.has(p.project));
  if (!parts.length) throw new Error('Pick at least one project.');
  const cfg = nestConfig(st, m, true);
  let { sheets, oversize } = nestParts(parts, 1, cfg);

  // the optimisation agent, board by board on the platform's nest, under the same rules: kept only where better
  let agent: FileRun['agent'] = null;
  if (o.agent) {
    agent = { tried: 0, improved: 0, saved_sheets: 0, saved_cycles: 0, usd: 0 };
    const out: Sheet[] = [];
    for (const board of [...new Set(sheets.map((s) => s.board))]) {
      const own = sheets.filter((s) => s.board === board);
      if (own.length < 2) { out.push(...own); continue; }
      agent.tried++;
      const r = await improveBoard(parts.filter((p) => p.board === board), own, cfg, board, oversize.filter((p) => p.board === board)).catch(() => null);
      if (r) { agent.usd += r.usd; if (r.accepted) { agent.improved++; agent.saved_sheets += r.before.sheets - r.after.sheets; agent.saved_cycles += r.before.cycles - r.after.cycles; } }
      out.push(...(r?.accepted ? r.sheets : own));
    }
    sheets = out;
  }

  const date = new Date().toISOString().slice(0, 10), n = fs.existsSync(runsDir()) ? fs.readdirSync(runsDir()).filter((x) => x.startsWith(`R${date.replace(/-/g, '')}`)).length + 1 : 1;
  const id = `R${date.replace(/-/g, '')}-${n}`, pre = id.slice(-4).replace('-', '');
  sheets.forEach((s, i) => { s.id = `${pre}-S${String(i + 1).padStart(3, '0')}`; });
  // every cut rule, as a batch checks it; then the saw file replayed: nothing is written that breaks either
  const broken = checkNest(parts, sheets, cfg, oversize);
  if (broken.length) throw new Error(`The nest breaks the cut rules: ${broken.slice(0, 3).map((v) => `[${v.rule}] ${v.where}: ${v.detail}`).join('; ')}`);
  const text = ptx({ name: id, title: `${id} ${src.name}`.slice(0, 50), date, customer: 'HomeLane', notes: [`${src.name}: ${parts.length} parts of ${new Set(parts.map((p) => p.project)).size} projects, ${f.name}, ${m.name}`, src.source === 'sample' ? 'Sample projects: a showcase, not for the saw' : 'Patterns from Factory Alterego, checked cut by cut: dry-run on the saw first'] }, sheets, () => '', cfg.saw.book_mm);
  const chk = checkPtx(text);
  if (chk.errors.length) throw new Error(`The saw file fails its own check: ${chk.errors.slice(0, 3).join('; ')}`);

  const dir = path.join(runsDir(), id), files: string[] = [];
  fs.mkdirSync(dir, { recursive: true });
  const put = (name: string, data: string | Buffer) => { fs.writeFileSync(path.join(dir, name), data); files.push(name); };
  put(`${id}.ptx`, text);
  put('cutting-list.csv', cuttingList(parts, () => ''));
  const where = new Map(sheets.flatMap((s) => s.placed.map((p) => [p.part.id, { s, p }] as const)));
  put('labels.csv', csv([['Label', 'Project', 'Room', 'Module', 'Panel', 'L mm', 'W mm', 'T mm', 'Board', 'Sheet', 'X mm', 'Y mm', 'Turned', 'Edge band'],
    ...parts.filter((p) => where.has(p.id)).map((p) => { const w = where.get(p.id)!; return [p.id, p.project, p.room, p.module, p.name, p.length, p.width, p.thickness, p.material, w.s.id, w.p.x, w.p.y, w.p.turned ? 'yes' : 'no', p.band.finish ?? '']; })]));
  const area = sheets.reduce((a, s) => a + s.placed.reduce((b, p) => b + p.w * p.h, 0), 0);
  // each project cut on its own, board by board: what sharing saves, and the BOM's sheets alone
  const aloneBy = new Map<string, Map<string, number>>();
  for (const pid of new Set(parts.map((p) => p.project))) {
    const m2 = new Map<string, number>();
    for (const s of nestParts(parts.filter((p) => p.project === pid), 1, { ...cfg, tries: 0, cycles: undefined }).sheets) m2.set(s.board, (m2.get(s.board) ?? 0) + 1);
    aloneBy.set(pid, m2);
  }
  const alone = [...aloneBy.values()].reduce((a, m2) => a + [...m2.values()].reduce((b, x) => b + x, 0), 0);
  const out = bomAndCutList(src.imp, parts, sheets, aloneBy, src.bom ?? null);
  put('bom.csv', out.bomCsv);
  put('cutlist-placed.csv', out.cutListCsv);
  const byProject = [...aloneBy.keys()].map((pid) => { const bs = out.boards.filter((b) => b.project === pid); return { project: pid, parts: bs.reduce((a, b) => a + b.parts, 0), sheets_share: Math.round(bs.reduce((a, b) => a + b.sheets_share, 0) * 100) / 100, sheets_alone: bs.reduce((a, b) => a + b.sheets_alone, 0) }; });
  const boards = [...new Set(sheets.map((s) => s.board))].map((b) => { const ss = sheets.filter((s) => s.board === b); return { board: ss[0].material, parts: ss.reduce((a, s) => a + s.placed.length, 0), sheets: ss.length, size: `${stocked(ss[0]).length} x ${stocked(ss[0]).width}`, turned: ss.filter((s) => s.turned).length }; });
  const run: FileRun = {
    id, made: new Date().toISOString(), name: src.name, source: src.source, projects: [...new Set(parts.map((p) => p.project))], factory: f.name, machine: m.name,
    parts: parts.length - oversize.length, not_cut: src.imp.notCut.filter((x) => !pick || pick.has(x.project)).length + oversize.length,
    sheets: sheets.length, sheets_alone: alone, patterns: chk.patterns.length, cycles: chk.patterns.reduce((a, p) => a + p.cycles, 0),
    yield_pct: sheets.length ? Math.round((area / sheets.reduce((a, s) => a + sheetArea(s), 0)) * 1000) / 10 : 0,
    boards, rules: `all ${cutRules(cfg).length} cut rules hold; the saw file replays cut by cut with no errors`, agent: agent ? { ...agent, usd: Math.round(agent.usd * 1000) / 1000 } : null, by_project: byProject, bom: out.bom, files,
  };
  const html = sheetsHtml({ batch: id, date, factory: f.name, machine: m.name, format: 'ptx', ext: 'ptx', sheets, colours: projectColours(run.projects), sawFile: `${id}.ptx` });
  put('sheets.html', html);
  if (fs.existsSync(CHROME)) {
    try { execFileSync(CHROME, ['--headless=new', '--disable-gpu', '--no-pdf-header-footer', `--print-to-pdf=${path.join(dir, 'sheets.pdf')}`, `file://${path.join(dir, 'sheets.html')}`], { stdio: 'ignore', timeout: 180_000 }); if (fs.existsSync(path.join(dir, 'sheets.pdf'))) files.push('sheets.pdf'); } catch { /* the HTML drawing stands */ }
  }
  put('README.txt', [`${id}: ${src.name}, ${run.projects.length} projects, ${run.parts} parts, at ${f.name} on ${m.name}.`,
    `${run.sheets} sheets (${run.sheets_alone} if each project were cut on its own), ${run.cycles} cutting cycles in ${run.patterns} patterns, ${run.yield_pct}% yield.`,
    `Checked: ${run.rules}.`, sheets.some((s) => s.turned) ? `${sheets.filter((s) => s.turned).length} sheets are cut with the board turned before ripping (pattern type 1 in the PTX; drawn ${stocked(sheets.find((s) => s.turned)!).width} x ${stocked(sheets.find((s) => s.turned)!).length}), where that takes fewer sheets.` : '', run.agent ? `Optimisation agent: ${run.agent.improved} of ${run.agent.tried} boards improved, ${run.agent.saved_sheets} sheets and ${run.agent.saved_cycles} cycles saved.` : '',
    '', `${id}.ptx          the saw's patterns (PTX), for the saw's link software (HolzLink, CADLink) or Cut Rite's PTX import`,
    `bom.csv             ${out.bom ? `the BOM uploaded (${out.bom.name}), written back: ${out.bom.boards_counted} board lines given the counted sheets${out.bom.boards_added ? `, ${out.bom.boards_added} board lines added` : ''}, its first quantity beside each` : 'the BOM: each project\'s boards (its share of the shared sheets, and on its own), edge band in metres, what is not cut on the saw; then the run\'s whole sheets of each board'}`,
    'cutlist-placed.csv  the cut list in the planner\'s own columns, one row a piece, with its sheet and where on it',
    'cutting-list.csv    every part, for a factory that optimises on its own saw software', 'labels.csv          each part: its sheet and where on it', 'sheets.html, .pdf   each sheet drawn to scale, parts coloured by project, the cuts dashed',
    '', 'Getting the PTX onto the saw:',
    '- A Homag (HOLZMA) saw: put the PTX in the hot folder of the link software on the saw\'s computer (CADLink with CADmatic, HolzLink on older saws). It writes the saw\'s own program (.saw) from it.',
    '- We do not write the .saw itself: it is Homag\'s own format, unpublished, and each file is signed by their software.',
    '- Check with the factory: which link software the saw has, and the PTX version it reads (1.08 on newer saws, 1.02 on older ones; this file follows 1.09).',
    '- A Biesse or Selco saw: through Biesse\'s Optilink or XML Link; its PTX import is unconfirmed.',
    '', 'A cut list carries no holes: no drilling programs from it. Not run on a machine yet: dry-run a pattern on scrap first.'].filter((x) => x !== null).join('\n') + '\n');
  put('run.json', JSON.stringify(run, null, 1));
  return run;
}

export function listRuns(): FileRun[] {
  if (!fs.existsSync(runsDir())) return [];
  return fs.readdirSync(runsDir()).map((d) => path.join(runsDir(), d, 'run.json')).filter((f) => fs.existsSync(f)).map((f) => JSON.parse(fs.readFileSync(f, 'utf8')) as FileRun).sort((a, b) => b.made.localeCompare(a.made));
}
export function runZip(id: string) {
  const dir = path.join(runsDir(), id.replace(/[^A-Za-z0-9-]/g, ''));
  return zipFiles(fs.readdirSync(dir).map((n) => ({ name: `${id}/${n}`, data: fs.readFileSync(path.join(dir, n)) })));
}
