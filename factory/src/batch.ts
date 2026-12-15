// A day's batch: the plan's chosen projects nested together on each machine, the combined sheet programs and the
// drilling centre's part programs written and kept (batches/<id>/), the labels, and each project's new BOM and cut list
// version, built from where its parts landed on the shared sheets. Pushing sends those versions to Homebook.
import fs from 'node:fs';
import path from 'node:path';
import { post, type Write } from './homebook.ts';
import { nestConfig, nestParts, sheetArea, type Sheet } from './nesting.ts';
import { projectColours, sheetsHtml } from './drawing.ts';
import type { Part, Project } from './parts.ts';
import { addDays, type Plan } from './planner.ts';
import { csv, drillingPrograms, NEST_ASSUMPTIONS, sheetCix, sheetMpr } from './programs.ts';
import { batchDir, sawOf, typeOf, type BatchIndex, type Format, type State } from './store.ts';
import { cuttingList, ptx, SAW_ASSUMPTIONS } from './saw.ts';
import { checkPtx } from './ptxcheck.ts';
import { checkNest } from './rules.ts';
import { improveBoard } from './nestagent.ts';

const r2 = (x: number) => Math.round(x * 100) / 100;
const sqft = (mm2: number) => r2(mm2 / 92903.04);

export interface ProjectBom { project: string; factory: string; version: string; data: Record<string, unknown>; cutListCsv: string; sheets_alone: number; sheets_share: number }
export interface Batch {
  id: string; date: string; made: string; ledger: string;
  machines: { factory: string; factory_name: string; machine: string; name: string; format: Format | 'ptx'; drilling: string | null; drilling_format: Format; projects: string[]; sheets: number; capacity: number; yield_pct: number; parts: number; holes_on_nest: number; drill_programs: number }[];
  projects: { id: string; factory: string; parts: number; sheets_alone: number; sheets_share: number; bom_version: string }[];
  sheets: number; sheets_alone: number;
  files: string[];
  boms: ProjectBom[];
  pushed: { at: string; ok: number; skipped: number; errors: string[] } | null;
}

/** A factory's short code for sheet ids: MA Interiors is MA, Avayukta AV. */
const code = (name: string) => name.replace(/[^A-Za-z]/g, '').slice(0, 2).toUpperCase();

function write(dir: string, rel: string, text: string, files: string[]) {
  const f = path.join(dir, rel);
  fs.mkdirSync(path.dirname(f), { recursive: true });
  fs.writeFileSync(f, text);
  files.push(rel);
}

/** Make the batch from a plan: files written, BOMs built, stock drawn, the projects marked planned. Nothing is sent. */
/** A day's sheets, the platform's nest improved by the optimisation agent board by board under the same rules: a board
 *  takes the agent's change only if it keeps every rule and is better; otherwise the platform's nest stands, and the
 *  batch says which. */
export async function agentNests(st: State, plan: Plan) {
  const out = new Map<string, { sheets: Sheet[]; leftOut: Part[]; by: string }>();
  for (const load of plan.loads.filter((l) => l.projects.length)) {
    const f = st.factories.find((x) => x.id === load.factory)!, m = f.machines.find((x) => x.id === load.machine)!;
    const cfg = nestConfig(st, m, true), parts = load.projects.flatMap((p) => plan.parts[p]);
    const sheets: Sheet[] = [], leftOut: Part[] = [], said: string[] = [];
    for (const board of [...new Set(parts.map((p) => p.board))].sort()) {
      const ps = parts.filter((p) => p.board === board), own = nestParts(ps, 1, cfg);
      leftOut.push(...own.oversize);
      if (own.sheets.length < 2) { sheets.push(...own.sheets); continue; }
      const a = await improveBoard(ps, own.sheets, cfg, board, own.oversize).catch((e: Error) => ({ accepted: false, sheets: own.sheets, notes: e.message, before: { sheets: 0, cycles: 0 }, after: { sheets: 0, cycles: 0 } }));
      sheets.push(...a.sheets);
      said.push(`${board.split('|')[0]}: ${a.accepted ? `the agent's change, ${a.before.sheets} to ${a.after.sheets} sheets, ${a.before.cycles} to ${a.after.cycles} cycles` : 'the platform\'s nest'}`);
    }
    sheets.forEach((s, i) => { s.id = `S${String(i + 1).padStart(3, '0')}`; });
    out.set(`${f.id}/${m.id}`, { sheets, leftOut, by: `the platform, improved by the optimisation agent under the cut rules (${said.join('; ') || 'nothing to improve'})` });
  }
  return out;
}

/** `nested`: a machine's sheets made elsewhere (the nesting agent), by `factory/machine`; they pass the same rules. */
export function makeBatch(st: State, plan: Plan, projects: Project[], o: { ledger: string; made?: string; nested?: Map<string, { sheets: Sheet[]; leftOut: Part[]; by: string }> } ): Batch {
  const n = st.batches.filter((b) => b.date === plan.date).length + 1;
  const id = `B${plan.date.replace(/-/g, '')}-${n}`;
  const dir = batchDir(id), files: string[] = [];
  fs.rmSync(dir, { recursive: true, force: true });
  const byId = new Map(projects.map((p) => [p.id, p]));
  const dec = new Map(plan.decisions.map((d) => [d.project, d]));
  const batch: Batch = { id, date: plan.date, made: o.made ?? new Date().toISOString(), ledger: o.ledger, machines: [], projects: [], sheets: 0, sheets_alone: 0, files, boms: [], pushed: null };
  const consumed = new Map<string, number>();
  // one colour per project across the whole batch, so a project looks the same on every machine's sheets
  const colours = projectColours([...new Set(plan.loads.flatMap((l) => l.projects))]);

  for (const load of plan.loads.filter((l) => l.projects.length)) {
    const f = st.factories.find((x) => x.id === load.factory)!, m = f.machines.find((x) => x.id === load.machine)!;
    const drill = f.machines.find((x) => x.active && typeOf(st, x)?.stage === 'drilling') ?? null;
    const saw = load.cut === 'saw', ext = saw ? 'ptx' : m.format ?? 'mpr';
    const asFormat = (x: string | null | undefined): Format | null => (x === 'mpr' || x === 'cix' ? x : null);
    // the drilling centre's format; with none, the maker's (Biesse reads CIX, the rest MPR)
    const dfmt: Format = asFormat(drill?.format) ?? asFormat(m.format) ?? (m.make === 'biesse' ? 'cix' : 'mpr');
    const parts: Part[] = load.projects.flatMap((p) => plan.parts[p]);
    // nested by this machine's settings (a saw's blade, trims and narrowest strip) on each board's own sheet size
    const cfg = nestConfig(st, m, true), given = o.nested?.get(`${f.id}/${m.id}`);
    const { sheets, oversize } = given ? { sheets: given.sheets, oversize: given.leftOut } : nestParts(parts, 1, cfg);
    // every nest rule, whoever nested it: the platform's nester or an agent (rules.ts)
    const broken = checkNest(parts, sheets, cfg, oversize);
    if (broken.length) throw new Error(`The nest for ${m.name}${given ? ` (by ${given.by})` : ''} breaks the cut rules: ${broken.slice(0, 5).map((v) => `[${v.rule}] ${v.where}: ${v.detail}`).join('; ')}`);
    const pre = `${code(f.name)}${f.machines.filter((x) => typeOf(st, x)?.stage === 'cutting').length > 1 ? `-${m.id.split('-').pop()}` : ''}`;
    sheets.forEach((s, i) => { s.id = `${pre}-S${String(i + 1).padStart(3, '0')}`; });
    const base = `${f.id}/${m.id}`;
    // the drilling centre: each part's edge and face B holes (after a saw, all of them)
    const progs = new Map<string, string[]>();
    let nd = 0;
    for (const p of parts) for (const pr of drillingPrograms(p, dfmt, saw)) { write(dir, `${base}/drilling/${pr.name}`, pr.text, files); progs.set(p.id, [...(progs.get(p.id) ?? []), pr.name]); nd++; }
    const drawing = (p: Part) => (progs.get(p.id) ?? []).join(' ');
    let sawFile: string | null = null;
    if (saw) {
      // a beam saw: the day's sheets as one PTX file of patterns, checked by replaying every cut before it is kept,
      // and the cutting list for a factory that optimises on its own saw software
      sawFile = `saw/${id}-${pre}.ptx`;
      const text = ptx({ name: `${id}-${pre}`, title: `${id} ${pre}`, date: plan.date, customer: 'HomeLane', notes: [`${f.name}, ${m.name}: batch ${id} for ${plan.date}, ${load.projects.join(' ')}`, 'Patterns from Factory Alterego (V2 nest), not Cut Rite or OptiPlanning: check on the saw first'] }, sheets, drawing, sawOf(st, m).book_mm);
      const chk = checkPtx(text);
      const where0 = new Map(sheets.flatMap((s) => s.placed.map((p) => [p.part.id, `${s.id}@${p.x},${p.y},${p.w},${p.h}`] as const)));
      const ids = chk.notes.filter((n) => n.startsWith('Pattern ')).map((n) => n.replace(/^Pattern \d+: sheets? /, '').split(' '));
      chk.patterns.forEach((pt, i) => pt.sheets.forEach((rs, k) => rs.forEach((r) => { if (where0.get(r.code) !== `${ids[i]?.[k]}@${r.x},${r.y},${r.w},${r.h}`) chk.errors.push(`${r.code} cut at ${ids[i]?.[k]} ${r.x},${r.y} ${r.w} x ${r.h}, nested at ${where0.get(r.code)}`); })));
      if (chk.errors.length) throw new Error(`The saw file for ${m.name} fails its own check: ${chk.errors.slice(0, 5).join('; ')}`);
      write(dir, `${base}/${sawFile}`, text, files);
      write(dir, `${base}/saw/cutting-list.csv`, cuttingList(parts, drawing), files);
      write(dir, `${base}/saw/check.txt`, [`${sawFile}: replayed cut by cut, ${chk.patterns.length} patterns on ${chk.patterns.reduce((a, p) => a + p.run, 0)} sheets, ${chk.parts.length} parts, each cut once where the nest put it; no errors.`, ...chk.warnings.map((w) => `Warning: ${w}`), `Dust cuts (a recut leaving less than a blade): ${chk.patterns.reduce((a, p) => a + p.dust, 0)}.`, '', `Saw: ${sawOf(st, m).kerf_mm} mm blade, ${sawOf(st, m).trim_mm} mm trims, strips from ${sawOf(st, m).min_strip_mm} mm, books to ${sawOf(st, m).book_mm} mm (${sawOf(st, m).note}).`, `Sheets: ${[...new Set(sheets.map((s) => `${s.material} ${s.thickness} on ${s.length} x ${s.width}`))].join('; ')}.`, '', 'Assumed:', ...Object.entries(SAW_ASSUMPTIONS).map(([k, v]) => `- ${k}: ${v}`)].join('\n') + '\n', files);
    } else {
      // a nesting machine: one program per sheet
      for (const s of sheets) write(dir, `${base}/sheets/${s.id}.${ext}`, m.format === 'cix' ? sheetCix(s, s) : sheetMpr(s, s), files);
    }
    const where = new Map<string, { s: Sheet; x: number; y: number; turned: boolean }>();
    for (const s of sheets) for (const pl of s.placed) where.set(pl.part.id, { s, x: pl.x, y: pl.y, turned: pl.turned });
    // labels: what the edge bander and the drilling centre read off each part
    write(dir, `${base}/labels.csv`, csv([
      ['Barcode', 'Project', 'Room', 'Module', 'Panel', 'L mm', 'W mm', 'T mm', 'Board', 'Finish', 'Sheet', 'X mm', 'Y mm', 'Turned', 'Edge band along length', 'Edge band along width', 'Band', 'Holes on the nest', 'Drilling programs'],
      ...parts.map((p) => { const w = where.get(p.id)!; return [p.id, p.project, p.room, p.module, p.name, p.length, p.width, p.thickness, p.material, p.finish, w.s.id, w.x, w.y, w.turned ? 'yes' : 'no', p.band.long, p.band.short, p.band.finish ?? '', p.ops.filter((x) => x.side === 'A').length, (progs.get(p.id) ?? []).join(' ')]; }),
    ]), files);
    write(dir, `${base}/sheets.csv`, csv([
      ['Sheet', 'Board', 'Thickness mm', 'Finish', 'Parts', 'Projects', 'Yield %', 'Program'],
      ...sheets.map((s) => [s.id, s.material, s.thickness, s.finish, s.placed.length, [...new Set(s.placed.map((p) => p.part.project))].join(' '), s.yieldPct, saw ? sawFile : `sheets/${s.id}.${ext}`]),
    ]), files);
    // the sheets drawn, for a person to look the nest over
    write(dir, `${base}/sheets.html`, sheetsHtml({ batch: id, date: plan.date, factory: f.name, machine: m.name, format: saw ? 'ptx' : (m.format ?? 'mpr'), ext, sheets, colours, sawFile }), files);
    for (const s of sheets) consumed.set(s.board, (consumed.get(s.board) ?? 0) + 1);
    const area = sheets.reduce((a, s) => a + s.placed.reduce((b, p) => b + p.w * p.h, 0), 0);
    batch.machines.push({ factory: f.id, factory_name: f.name, machine: m.id, name: m.name, format: saw ? 'ptx' : (asFormat(m.format) ?? 'mpr'), drilling: drill?.id ?? null, drilling_format: dfmt, projects: load.projects, sheets: sheets.length, capacity: load.usable, yield_pct: sheets.length ? Math.round((area / sheets.reduce((a, s) => a + sheetArea(s), 0)) * 1000) / 10 : 0, parts: parts.length, holes_on_nest: saw ? 0 : parts.reduce((k, p) => k + p.ops.filter((x) => x.side === 'A').length, 0), drill_programs: nd });

    // each project's new BOM and cut list: its parts where they landed, its share of each sheet it is on
    for (const pid of load.projects) {
      const p = byId.get(pid)!, d = dec.get(pid)!, mine = plan.parts[pid];
      const groups = new Map<string, Sheet[]>();
      for (const s of sheets) if (s.placed.some((x) => x.part.project === pid)) groups.set(s.board, [...(groups.get(s.board) ?? []), s]);
      const share = (s: Sheet) => { const all = s.placed.reduce((a, x) => a + x.w * x.h, 0), own = s.placed.filter((x) => x.part.project === pid).reduce((a, x) => a + x.w * x.h, 0); return all ? own / all : 0; };
      const sheetsShare = r2([...groups.values()].flat().reduce((a, s) => a + share(s), 0));
      const alone = Object.values(d.alone).reduce((a, x) => a + x, 0);
      const version = String(Math.floor(p.bomVersion) + 1);
      const cutList = mine.map((x) => { const w = where.get(x.id)!; return { label: x.id, unit: x.module, room: x.room, code: x.module, part: x.name, L: x.length, W: x.width, T: x.thickness, board: x.material, face: x.finish, faceCode: null, grain: x.grain !== 'none', edges: `${x.band.long} along length, ${x.band.short} along width`, qty: 1, sheet: w.s.id, x: w.x, y: w.y, rot: w.turned ? 1 : 0, batch: id, drilling: progs.get(x.id) ?? [] }; });
      const data = {
        version, designVersion: p.designVersion, source: 'factory', fileStatus: 'accepted', records: mine.length, modules: d.modules, sheets: sheetsShare,
        factory: { id: f.id, name: f.name, nesting: m.name, drilling: drill?.name ?? null, route: f.route.map((r) => r.stage) }, batch: id, plannedFor: plan.date,
        // where it stands on its programme: the handover due and the day it dispatches
        programme: d.due ? { days: d.due.programme, start: d.due.start, handover: d.due.handover, binding: d.due.binding, dispatchBy: d.due.dispatch_by, dispatches: addDays(plan.date, d.due.make_days) } : null,
        change: { from: p.bomVersion || null, why: `Re-planned for production: nested at ${f.name} on ${plan.date} with the day's other projects`, sheets_alone: alone, sheets_share: sheetsShare },
        boards: [...groups.entries()].map(([board, ss]) => { const [material, thickness, finish] = board.split('|'); const own = mine.filter((x) => x.board === board); return { material, thickness: Number(thickness), shade: finish, sheets: r2(ss.reduce((a, s) => a + share(s), 0)), sheetsAlone: d.alone[board] ?? 0, areaSqft: sqft(own.reduce((a, x) => a + x.length * x.width, 0)), yieldPct: r2(ss.reduce((a, s) => a + s.yieldPct, 0) / ss.length) }; }),
        cutPlan: {
          stock: [sheets[0]?.length ?? 2440, sheets[0]?.width ?? 1220], kerf: sheets[0]?.kerf ?? 4.4, trim: sheets[0]?.trim ?? 10, joint: 0, source: 'factory', shared: true,
          sheets: [...groups.values()].flat().length, genericSheets: null, saved: r2(alone - sheetsShare),
          advice: [`Cut on shared sheets with the day's other projects at ${f.name}: ${sheetsShare} sheets' worth against ${alone} on its own.`],
          groups: [...groups.entries()].map(([board, ss]) => { const [material, thickness, finish] = board.split('|'); return {
            board: material, thickness: Number(thickness), shade: finish, pieces: mine.filter((x) => x.board === board).length, sheets: ss.length,
            yieldPct: r2(ss.reduce((a, s) => a + s.yieldPct, 0) / ss.length), method: 'shared nest across projects', grain: mine.some((x) => x.board === board && x.grain !== 'none'),
            layouts: ss.map((s) => ({ sheet: s.id, used: r2(share(s)), placed: s.placed.filter((x) => x.part.project === pid).map((x) => [`${x.part.id} ${x.part.name}`, x.x, x.y, x.w, x.h, x.turned ? 1 : 0, 0]) })),
          }; }),
        },
        cutList,
        // not cut here: PVC skirting goes by the run (cut on site); and any board the factory had to assume
        notCut: d.notCut.map((x) => ({ module: x.module, part: x.name, size: x.size, why: x.why })),
        assumed: d.assumed,
      };
      const cl = csv([['Label', 'Room', 'Module', 'Part', 'L mm', 'W mm', 'T mm', 'Board', 'Finish', 'Grain', 'Edge band', 'Sheet', 'X mm', 'Y mm', 'Turned', 'Drilling programs'],
        ...cutList.map((r) => [r.label, r.room, r.code, r.part, r.L, r.W, r.T, r.board, r.face, r.grain ? 'yes' : 'no', r.edges, r.sheet, r.x, r.y, r.rot ? 'yes' : 'no', r.drilling.join(' ')])]);
      write(dir, `boms/${pid}-bom-v${version}.json`, JSON.stringify(data, null, 1), files);
      write(dir, `boms/${pid}-cutlist-v${version}.csv`, cl, files);
      batch.boms.push({ project: pid, factory: f.id, version, data, cutListCsv: cl, sheets_alone: alone, sheets_share: sheetsShare });
      batch.projects.push({ id: pid, factory: f.id, parts: mine.length, sheets_alone: alone, sheets_share: sheetsShare, bom_version: version });
    }
    batch.sheets += sheets.length;
  }
  batch.sheets_alone = batch.projects.reduce((a, p) => a + p.sheets_alone, 0);

  write(dir, 'README.txt', readme(batch, plan), files);
  write(dir, 'plan.json', JSON.stringify({ date: plan.date, decisions: plan.decisions, loads: plan.loads, stages: plan.stages, purchases: plan.purchases }, null, 1), files);
  const { boms: _b, ...rest } = batch;
  fs.writeFileSync(path.join(dir, 'batch.json'), JSON.stringify({ ...rest, boms: batch.boms.map(({ cutListCsv: _c, ...b }) => b) }, null, 1));

  // the store: projects planned, boards drawn (arrivals by today come in first), purchases raised
  for (const p of batch.projects) st.planned[p.id] = id;
  for (const row of st.stock) {
    const here = row.arrivals.filter((a) => a.on <= plan.date);
    row.on_hand += here.reduce((a, x) => a + x.sheets, 0);
    row.arrivals = row.arrivals.filter((a) => a.on > plan.date);
    row.on_hand = Math.max(0, row.on_hand - (consumed.get(row.board) ?? 0));
  }
  for (const pr of plan.purchases) if (!st.purchases.some((x) => x.board === pr.board && x.raised === pr.raised)) st.purchases.push(pr);
  const idx: BatchIndex = { id, date: plan.date, made: batch.made, factories: [...new Set(batch.machines.map((m) => m.factory))], projects: batch.projects.map((p) => p.id), sheets: batch.sheets, sheets_alone: batch.sheets_alone, pushed: null, loads: { ...Object.fromEntries(batch.machines.map((m) => [m.machine, m.sheets])), ...Object.fromEntries(plan.stages.filter((x) => x.used).map((x) => [`${x.factory}|${x.stage}`, x.used])) } };
  st.batches = [...st.batches.filter((b) => b.id !== id), idx];
  return batch;
}

function readme(b: Batch, plan: Plan) {
  return [
    `Batch ${b.id}, planned for ${b.date}`, '',
    ...b.machines.map((m) => `${m.factory_name}, ${m.name} (${m.format}): ${m.sheets} sheets of ${m.capacity} usable, yield ${m.yield_pct}%, ${m.parts} parts from ${m.projects.length} projects (${m.projects.join(', ')}); ${m.holes_on_nest} holes drilled on the nest; ${m.drill_programs} programs for the drilling centre (${m.drilling_format}).`),
    '', `Sheets: ${b.sheets} cut together, against ${b.sheets_alone} if each project were cut on its own.`, '',
    'Folders, per factory and cutting machine:',
    '- saw/ (a beam saw): one PTX file of the day\'s cutting patterns (Pattern Exchange format, V1.09), read by the saw through its link software (HolzLink or CADLink on HOLZMA), which writes the saw\'s own .saw program from it (we never write the .saw: Homag\'s own format, signed by their software; check the link software and the PTX version, 1.08 or 1.02, with the factory); each sheet ripped into strips, crosscut, recut where a part is narrower than its strip; sheets cut alike run as one pattern in books. check.txt: the file replayed cut by cut against the nest. cutting-list.csv: the parts, for a factory that optimises on its own saw software.',
    '- sheets/ (a nesting machine): one program per sheet. The whole 2440 x 1220 sheet is the workpiece; every part\'s face A holes are drilled where it lies, then each part is cut out along its outline, smallest first.',
    '- drilling/: each part\'s holes the cutting machine does not drill (after a saw, all of them; after a nest, its edges and face B), for the drilling centre after edge banding, named by the part\'s barcode (-A face A up, -B turned over about its length).',
    '- labels.csv: one label per part (its barcode is its id), with its sheet, place, edge banding and drilling programs. sheets.csv: each sheet\'s board, parts and projects. sheets.html: every sheet drawn to scale, parts coloured by project, for a person to check the nest (print it or open it in a browser).',
    '- boms/: each project\'s new BOM version and cut list, as sent to Homebook.', '',
    'Check before cutting:',
    '- Neither Homag nor Biesse publishes these formats; the macros follow open-source writers and CAM vendors. Open each program on the machine\'s own software, simulate it and dry-run it on scrap first.',
    `- Assumed until matched to the factory\'s own programs: the cut-out macros and their direction (${NEST_ASSUMPTIONS.direction}), the router (${NEST_ASSUMPTIONS.router.dia} mm, tool ${NEST_ASSUMPTIONS.router.homag_tool} on Homag, ${NEST_ASSUMPTIONS.router.biesse_tool} on Biesse), ${NEST_ASSUMPTIONS.through_mm} mm into the spoil board, the sheet\'s reference corner, and no hold-down tabs for small parts.`,
    '- Hole positions are typical System 32 and cam-and-dowel positions on V2\'s model, not a CID or a hardware template.',
    '- Machines and capacities are assumed until each factory gives its own list.',
    ...(plan.purchases.length ? ['', 'Boards to order:', ...plan.purchases.map((p) => `- ${p.sheets} sheets of ${p.board.replace(/\|/g, ', ')} mm (${p.kind}), here by ${p.arrives}${p.for.length ? ` for ${p.for.join(', ')}` : ''}`)] : []),
  ].join('\r\n') + '\r\n';
}

/** The events that send a batch to Homebook: per project, its factory (when Homebook holds another), the new BOM version
 *  with its cut list and shared cut plan, and the files made. */
export function writesFor(b: Batch, projects: Project[], st: State): Write[] {
  const byId = new Map(projects.map((p) => [p.id, p])), out: Write[] = [];
  for (const bom of b.boms) {
    const p = byId.get(bom.project), f = st.factories.find((x) => x.id === bom.factory)!;
    const m = b.machines.find((x) => x.projects.includes(bom.project))!;
    if (p?.factory !== f.name) out.push({ orderId: bom.project, event: { id: `${bom.project}-factory-assign-${b.id}`, type: 'factory.assigned', actor: 'role:planner', data: { primary: f.name, shutter: 'same', engagement: 'Leased Line', city: f.city, by: 'Factory planner', batch: b.id } } });
    out.push({ orderId: bom.project, event: { id: `${bom.project}-factory-bom-${b.id}`, type: 'bom.version', actor: 'sys:factory', data: bom.data } });
    const own = (bom.data.cutPlan as { sheets: number }).sheets, cut = (bom.data.cutList as unknown[]).length;
    for (const [type, records] of [[m.format.toUpperCase(), own], ['Drilling ' + m.drilling_format.toUpperCase(), (bom.data.cutList as { drilling: string[] }[]).reduce((n, r) => n + r.drilling.length, 0)], ['Cut list', cut], ['Labels', cut]] as const) {
      out.push({ orderId: bom.project, event: { id: `${bom.project}-factory-file-${b.id}-${type.toLowerCase().replace(/\s+/g, '-')}`, type: 'factory_file.synced', actor: 'sys:factory', data: { type, records, scRef: b.id, sapRef: null } } });
    }
  }
  return out;
}

export async function pushBatch(b: Batch, projects: Project[], st: State, ledger: string) {
  const r = await post(writesFor(b, projects, st), ledger);
  b.pushed = { at: new Date().toISOString(), ...r };
  const idx = st.batches.find((x) => x.id === b.id);
  if (idx && !r.errors.length) idx.pushed = b.pushed.at;
  const f = path.join(batchDir(b.id), 'batch.json');
  if (fs.existsSync(f)) fs.writeFileSync(f, JSON.stringify({ ...JSON.parse(fs.readFileSync(f, 'utf8')), pushed: b.pushed }, null, 1));
  return r;
}

export const _test = { code, addDays };
