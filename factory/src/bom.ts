// The BOM and cut list written back with the boards counted (PD, 22 Nov 2026: "generate the number of boards when a BOM
// and cut list is added, and then regenerate the BOM and cut list with the number of boards as an output"). A run from a
// cut list nests the parts; this file turns the nest back into the two documents a factory and procurement work from:
//
//   bom.csv       per project: each board's sheets (its share of the sheets it shares with the run's other projects, and
//                 what it would take cut on its own), its parts and area, the edge band in metres, and what is not cut on
//                 the saw. Then the run's own totals: whole sheets of each board, the number to buy or draw from stock.
//                 With a BOM uploaded beside the cut list, the BOM itself is written back in its own columns: each board
//                 line's quantity is the counted sheets, its first quantity kept beside it; every other line as it came;
//                 a board the cut list needs and the BOM lacks is added.
//   cutlist.csv   the cut list in the planner's own columns, one row a piece, each with the sheet it is cut from and where.
//
// A BOM's columns are found by their usual names (project or customer, material code, description, quantity, unit), since
// HomeLane's BOM exports differ by source; a board line is a line whose code or description names one of the cut list's
// boards. Assumed until a factory's own BOM file is seen: edge band on all four edges of a part the cut list gives an edge
// band thickness for (its boards are named 4SEB, four sides edge banded).
import { boardName, csvRows, type Imported } from './compare.ts';
import { stocked, type Sheet } from './nesting.ts';
import type { Part } from './parts.ts';

const r2 = (x: number) => Math.round(x * 100) / 100;
const cell = (v: unknown) => { const s = String(v ?? ''); return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
export const csv = (rows: unknown[][]) => rows.map((r) => r.map(cell).join(',')).join('\r\n') + '\r\n';

/** A BOM as uploaded: its header and rows, and which column holds what. */
export interface BomFile { name: string; head: string[]; rows: string[][]; cols: { project: number; code: number; desc: number; qty: number; unit: number } }

const FIND: Record<keyof BomFile['cols'], RegExp> = {
  project: /^(customer ?id|customer|project( ?id)?|order( ?id| ?no\.?)?|sales ?order|so ?no\.?|sub ?order ?no\.?)$/,
  code: /^(material( ?code| ?no\.?)?|item ?code|component( ?code)?|sku|code|part ?no\.?)$/,
  desc: /^(description|material ?description|item( ?description)?|component ?description|name|finished ?matl ?name)$/,
  qty: /^(qty|quantity|req(uired)?\.? ?qty|component ?quantity|bom ?qty|base ?qty)$/,
  unit: /^(uom|unit|base ?unit|unit of measure|bun)$/,
};

/** Read a BOM: a CSV with a header row, its columns found by name. It needs a quantity and a code or description. */
export function readBom(name: string, text: string): BomFile {
  const [head = [], ...rows] = csvRows(text.replace(/^﻿/, ''));
  const norm = head.map((h) => h.trim().toLowerCase().replace(/[_\s]+/g, ' '));
  const at = (k: keyof BomFile['cols']) => norm.findIndex((h) => FIND[k].test(h));
  const cols = { project: at('project'), code: at('code'), desc: at('desc'), qty: at('qty'), unit: at('unit') };
  if (cols.qty < 0 || (cols.code < 0 && cols.desc < 0)) throw new Error(`That BOM has no quantity column, or no material code or description (its columns: ${head.slice(0, 12).join(', ')}). Is it a CSV with a header row?`);
  if (!rows.length) throw new Error('That BOM has no lines.');
  return { name, head, rows, cols };
}

/** Which of the cut list's boards a BOM line is: its code or description naming the board (as the saw software names it). */
export function boardOfLine(f: BomFile, r: string[], boards: string[]): string | null {
  const said = [f.cols.code, f.cols.desc].filter((i) => i >= 0).map((i) => boardName(r[i] ?? '')).filter(Boolean);
  // the longest board name a line names, so a laminate board is not taken for its plain core
  let best: string | null = null;
  for (const b of boards) for (const s of said) if (s.includes(b) && (!best || b.length > best.length)) best = b;
  return best;
}

export interface BoardCount { project: string; material: string; thickness: number; finish: string; board: string; parts: number; area_m2: number; sheets_share: number; sheets_alone: number; sheets_on: number }
export interface BomOut {
  bomCsv: string; cutListCsv: string;
  /** each project's boards, then the run's whole sheets of each board */
  boards: BoardCount[]; totals: { material: string; thickness: number; finish: string; sheets: number; size: string; parts: number }[];
  /** with a BOM uploaded: its lines read, its board lines found and given the counted sheets, boards it lacked */
  bom: { name: string; lines: number; boards_counted: number; boards_added: number; projects: 'by line' | 'whole run' } | null;
}

/**
 * The BOM and cut list with the boards counted. `alone`: each project's sheets of each board cut on its own (project, then
 * board key). The parts are the run's (its picked projects); `bom` an uploaded BOM, if any.
 */
export function bomAndCutList(imp: Imported, parts: Part[], sheets: Sheet[], alone: Map<string, Map<string, number>>, bom: BomFile | null): BomOut {
  const projects = [...new Set(parts.map((p) => p.project))];
  const where = new Map(sheets.flatMap((s) => s.placed.map((p) => [p.part.id, { s, p }] as const)));
  const areaOf = (s: Sheet) => s.placed.reduce((a, x) => a + x.w * x.h, 0);
  // a project's share of a sheet: its parts' area over all the parts' area on it
  const share = (s: Sheet, pid: string) => { const all = areaOf(s); return all ? s.placed.filter((x) => x.part.project === pid).reduce((a, x) => a + x.w * x.h, 0) / all : 0; };

  const boards: BoardCount[] = [];
  for (const pid of projects) {
    for (const key of [...new Set(parts.filter((p) => p.project === pid).map((p) => p.board))].sort()) {
      const mine = parts.filter((p) => p.project === pid && p.board === key), on = sheets.filter((s) => s.board === key && s.placed.some((x) => x.part.project === pid));
      boards.push({ project: pid, material: mine[0].material, thickness: mine[0].thickness, finish: mine[0].finish, board: key, parts: mine.length,
        area_m2: r2(mine.reduce((a, p) => a + p.length * p.width, 0) / 1e6), sheets_share: r2(on.reduce((a, s) => a + share(s, pid), 0)), sheets_alone: alone.get(pid)?.get(key) ?? 0, sheets_on: on.length });
    }
  }
  const totals = [...new Set(sheets.map((s) => s.board))].sort().map((key) => {
    const ss = sheets.filter((s) => s.board === key), z = stocked(ss[0]);
    return { material: ss[0].material, thickness: ss[0].thickness, finish: ss[0].finish, sheets: ss.length, size: `${z.length} x ${z.width}`, parts: ss.reduce((a, s) => a + s.placed.length, 0) };
  });

  // edge band: metres by band, all four edges of a banded part (assumed: the cut list gives a thickness, not the edges)
  const band = (pid: string) => {
    const m = new Map<string, number>();
    for (const p of parts.filter((x) => x.project === pid && x.band.long + x.band.short > 0)) m.set(p.band.finish || 'edge band', (m.get(p.band.finish || 'edge band') ?? 0) + (2 * (p.length + p.width)) / 1000);
    return [...m].sort((a, b) => b[1] - a[1]);
  };
  const notCut = (pid: string) => imp.notCut.filter((x) => x.project === pid);

  let bomCsv: string, bomInfo: BomOut['bom'] = null;
  if (!bom) {
    const rows: unknown[][] = [['Project', 'Line', 'Material', 'Thickness mm', 'Finish', 'Qty', 'Unit', 'Sheets shared', 'Sheets alone', 'Parts', 'Area m2', 'Note']];
    for (const pid of projects) {
      for (const b of boards.filter((x) => x.project === pid)) rows.push([pid, 'Board', b.material, b.thickness, b.finish, b.sheets_share, 'sheet', b.sheets_share, b.sheets_alone, b.parts, b.area_m2, `its share of ${b.sheets_on} sheet${b.sheets_on === 1 ? '' : 's'} shared in the run`]);
      for (const [name, m] of band(pid)) rows.push([pid, 'Edge band', name, '', '', r2(m), 'm', '', '', '', '', 'all four edges of each banded part (assumed)']);
      for (const x of notCut(pid)) rows.push([pid, 'Not cut on the saw', x.board, '', '', 1, 'piece', '', '', '', '', `${x.name}: ${x.why}`]);
    }
    for (const t of totals) rows.push(['Run total', 'Board', t.material, t.thickness, t.finish, t.sheets, 'sheet', t.sheets, '', t.parts, '', `whole ${t.size} sheets to buy or draw from stock`]);
    bomCsv = csv(rows);
  } else {
    // the BOM written back: its own columns, a board line's quantity the counted sheets, three columns added
    const names = [...new Set(parts.map((p) => p.material))], byProject = bom.cols.project >= 0;
    const known = new Map(imp.table.projectOf.map((p, i) => [boardName(imp.table.rows[i]?.[imp.table.head.indexOf('customerId')] ?? ''), p]));
    const projectOfLine = (r: string[]) => (byProject ? known.get(boardName(r[bom.cols.project] ?? '')) ?? null : null);
    const seen = new Set<string>();
    let counted = 0, added = 0;
    const out: unknown[][] = [[...bom.head, 'Qty before', 'Sheets alone', 'Counted']];
    for (const r of bom.rows) {
      const name = boardOfLine(bom, r, names), pid = projectOfLine(r);
      if (byProject && !pid) continue; // a project not in this run
      if (!name) { out.push([...r, '', '', '']); continue; }
      const mine = boards.filter((b) => b.material === name && (!byProject || b.project === pid));
      if (!mine.length) { out.push([...r, '', '', 'no part of this board in the run']); continue; }
      const q = byProject ? r2(mine.reduce((a, b) => a + b.sheets_share, 0)) : totals.filter((t) => t.material === name).reduce((a, t) => a + t.sheets, 0);
      const row = [...r]; row[bom.cols.qty] = String(q);
      if (bom.cols.unit >= 0) row[bom.cols.unit] = 'SHEET';
      out.push([...row, r[bom.cols.qty] ?? '', mine.reduce((a, b) => a + b.sheets_alone, 0), byProject ? 'its share of the shared sheets' : 'whole sheets for the run']);
      counted++; for (const b of mine) seen.add(`${b.project}|${b.material}`);
    }
    // the boards the cut list needs that the BOM has no line for
    for (const b of boards.filter((x) => !(byProject ? seen.has(`${x.project}|${x.material}`) : [...seen].some((k) => k.endsWith(`|${x.material}`))))) {
      if (!byProject && out.some((r) => r.at(-1) === `added: ${b.material}`)) continue;
      const row = bom.head.map(() => '');
      if (byProject) row[bom.cols.project] = b.project;
      if (bom.cols.code >= 0) row[bom.cols.code] = b.material; else row[bom.cols.desc] = b.material;
      if (bom.cols.desc >= 0 && bom.cols.desc !== bom.cols.code) row[bom.cols.desc] = `${b.material} ${b.thickness} mm`;
      row[bom.cols.qty] = String(byProject ? b.sheets_share : totals.find((t) => t.material === b.material)!.sheets);
      if (bom.cols.unit >= 0) row[bom.cols.unit] = 'SHEET';
      out.push([...row, '', b.sheets_alone, `added: ${b.material}`]); added++;
      if (byProject) seen.add(`${b.project}|${b.material}`);
    }
    bomCsv = csv(out);
    bomInfo = { name: bom.name, lines: bom.rows.length, boards_counted: counted, boards_added: added, projects: byProject ? 'by line' : 'whole run' };
  }

  // the cut list in its own columns, one row a piece, with where it is cut
  const H = imp.table.head, qtyCol = H.indexOf('baseQty'), picked = new Set(projects);
  const cut: unknown[][] = [[...H, 'Sheet', 'Sheet size', 'Turned sheet', 'X mm', 'Y mm', 'Part turned']];
  const done = new Set<number>();
  for (const p of parts) {
    const ri = imp.table.rowOf[p.id], w = where.get(p.id), row = [...imp.table.rows[ri]];
    if (qtyCol >= 0) row[qtyCol] = '1';
    done.add(ri);
    if (!w) { cut.push([...row, '', '', '', '', '', 'left out: fits no sheet']); continue; }
    const z = stocked(w.s);
    cut.push([...row, w.s.id, `${z.length} x ${z.width}`, w.s.turned ? 'yes' : 'no', w.p.x, w.p.y, w.p.turned ? 'yes' : 'no']);
  }
  for (const x of imp.notCut.filter((y) => picked.has(y.project) && !done.has(y.row))) cut.push([...imp.table.rows[x.row], '', '', '', '', '', 'not cut on the saw']);
  return { bomCsv, cutListCsv: csv(cut), boards, totals, bom: bomInfo };
}
