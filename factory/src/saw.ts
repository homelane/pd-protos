// Saw files: the day's sheets as a beam saw's cutting patterns, in the Pattern Exchange format (PTX), the comma-separated
// format Magi-Cut publishes for passing cutting lists and optimised patterns between design programs, optimisers and
// panel saw controllers (Interface Guide, "Pattern Exchange File - Specification - V1.09"). HOLZMA (Homag) saws read it
// through HolzLink or CADLink, which turn it into the saw's own program; other optimisers (Ardis, OptiCut, Optimalon,
// SmartCut) write it the same way. So the patterns come from our own nest, not from Cut Rite or OptiPlanning.
//
// The nest (V2's shelf nester) lays parts in strips the full length of the sheet, so every sheet cuts on a beam saw:
//   rip the sheet into strips (phase 1, along its length), crosscut each strip into pieces (phase 2), recut a piece into
//   rows (phase 3), and cut a row into parts where it holds several or a shorter one (phase 4; the guide's phases run to 9).
// Each sheet is one pattern; sheets cut alike (same board, same strips, same sizes) are one pattern run on several
// sheets, cut as a book, its parts named by dummy records as the format says.
//
// Also a cutting list (CSV) per saw, for a factory that runs its own optimiser on its parts instead.
//
// The factory's settings, from its own Cut Rite and OptiPlanning files (13 Nov 2026): each board's sheet size, and the
// saw's blade, trims, narrowest strip and cutting height (sheets in a book: as many as fit in it). Assumed, not given by a
// factory: the PTX version and the cut sequence (strip by strip). Biesse Selco saws read Biesse's own XML (XML Link) or
// CPOUT (CP Link), not PTX as far as is published: for Avayukta, PTX goes in through its optimiser, or its XML is written
// once we have one of its files. Kept in SAW_ASSUMPTIONS.
import type { Part } from './parts.ts';
import { stocked, type CutStrip, type Placed, type Sheet } from './nesting.ts';

export const SAW_ASSUMPTIONS = {
  version: '1.08',
  /** the blade, trims, narrowest strip and cutting height are the saw's own settings (its machine's saw, in the store) */
  settings: "the saw's: blade, trims, narrowest strip and cutting height from the factory's optimiser; each board's sheet size from its board list",
  /** strips cut one after the other, each crosscut before the next rip (an angular saw cuts them together) */
  sequence: 'strip by strip',
  /** a sheet cut across the board is a pattern of type 1 ("turn board before ripping"): its MAIN is the board's width and
   *  its strips are measured along the board's length, as the saw cuts the turned board */
  turned: 'pattern type 1, MAIN = the stocked width',
  /** a sheet cut across first (Magi-Cut's guide, V1.09: "2 = head cut pattern, head cut across width"): MAIN is the head
   *  cut, a real cut, at the length of the part before it (its trim, its pieces and a blade); a HEAD record then opens the
   *  part beyond, the rest of the length, ripped from its own trim; TRIM_HEAD is the blade alone (no retrim at the cut, as
   *  Cut Rite cuts it) and RULE2 says head cuts are allowed */
  head: 'pattern type 2, MAIN = the head cut, HEAD = the part beyond it, no retrim',
  /** a part's cut size is its finished size: no allowance for edge band or pre-milling */
  cut_is_finished: true,
  homag: 'HOLZMA saws: PTX through HolzLink or CADLink (Homag), which writes the saw program (.saw) from it',
  biesse: 'Biesse Selco saws: Biesse XML through XML Link or CPOUT through CP Link; PTX import not published for Selco',
} as const;

/** The format's 0.1 mm: every size and every running total is taken at this, so what falls as waste is the board less
 *  the sizes as written, never less the unrounded ones (a strip of three 633.65 parts once ran 0.1 mm past the board). */
const R = (x: number) => Math.round(x * 10) / 10;
const DIM = (x: number) => R(x).toFixed(1);
/** Text as the format takes it: ASCII, no quotes or line breaks, cut to its field's length, quoted. */
const txt = (s: unknown, max: number) => `"${String(s ?? '').normalize('NFKD').replace(/[^\x20-\x7e]/g, '').replace(/"/g, "'").slice(0, max)}"`;
const ddmmyyyy = (iso: string) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(0, 4)}`;

/** A sheet's strips as the nest cut them: each the full length of the sheet, its pieces crosscut along it, each piece's
 *  recut rows, each row's parts. */
export type Strip = CutStrip;
export const stripsOf = (s: Sheet): Strip[] => s.strips;
/** Sheets of a thickness cut at once: as many as fit in the saw's cutting height, at least one. */
export const bookOf = (thickness: number, bookMm: number) => Math.max(1, Math.floor(bookMm / thickness + 1e-9));
/** Two sheets cut alike: the same board, strips, pieces, rows and sizes. */
const shapeOf = (s: Sheet) => `${s.board}${s.turned ? '#T' : ''}${s.head != null ? `#H${s.head}` : ''}#${stripsOf(s).map((t) => `${t.width}:${t.pieces.map((pc) => `${pc.len}[${pc.rows.map((r) => `${r.h}(${r.parts.map((p) => p.w).join(',')})`).join(';')}]`).join(',')}`).join('/')}`;

/** A part as the saw sees it: its size as placed (length along the sheet as cut) and its edges in the format's order.
 *  GRAIN 1: the board's grain along its LENGTH as placed; 2: along its WIDTH, as on a board turned before ripping, whose
 *  grain runs across the pattern (the published spec's reading, not yet run on a saw). */
function partRow(p: Placed, turnedSheet = false) {
  const own = p.part, b = own.band, f = b.finish ?? '';
  // the format's length edges are its LENGTH as placed; a turned part's own length lies across the sheet
  const longE = [b.long >= 1 ? f : '', b.long >= 2 ? f : ''], shortE = [b.short >= 1 ? f : '', b.short >= 2 ? f : ''];
  const [e1, e2, e3, e4] = p.turned ? [...shortE, ...longE] : [...longE, ...shortE];
  return { length: p.w, width: p.h, grain: own.grain === 'none' ? 0 : turnedSheet ? 2 : 1, edges: [e1, e2, e3, e4] };
}

export interface PtxJob { name: string; title: string; date: string; customer: string; notes: string[] }

/** One saw's sheets for a batch as a PTX file. `drawing` names a part's drilling programs, printed on its label. */
export function ptx(job: PtxJob, sheets: Sheet[], drawing: (p: Part) => string, bookMm = 45): string {
  // one saw a file: its blade and trims are every sheet's
  const K = sheets[0]?.kerf ?? 4.4, T = sheets[0]?.trim ?? 10;
  if (sheets.some((s) => s.kerf !== K || s.trim !== T)) throw new Error('A saw file is for one saw: its sheets were nested with different blades or trims');
  const lines: string[] = [];
  const area = sheets.reduce((a, s) => a + s.placed.reduce((b, p) => b + p.w * p.h, 0), 0);
  const waste = sheets.length ? Math.round((1 - area / sheets.reduce((a, s) => a + s.length * s.width, 0)) * 10000) / 100 : 0;
  lines.push(`HEADER,${SAW_ASSUMPTIONS.version},${txt(job.title, 25)},0,0,1`);
  lines.push(`JOBS,1,${txt(job.name, 50)},${txt(job.title, 50)},${ddmmyyyy(job.date)},${ddmmyyyy(job.date)},${txt(job.customer, 100)},1,,,0,${waste.toFixed(2)}`);

  // materials and boards: one of each per board (material, thickness, finish)
  const boards = [...new Set(sheets.map((s) => s.board))];
  const mat = new Map(boards.map((b, i) => [b, i + 1]));
  const grainOf = (b: string) => (sheets.some((s) => s.board === b && s.placed.some((p) => p.part.grain !== 'none')) ? 1 : 0);

  // patterns: sheets cut alike run together
  const groups: Sheet[][] = [];
  const seen = new Map<string, Sheet[]>();
  for (const s of sheets) { const k = shapeOf(s), g = seen.get(k); if (g) g.push(s); else { const n = [s]; seen.set(k, n); groups.push(n); } }

  // notes: the job's, then which sheets each pattern is (the sheet ids on the drawings and labels)
  [...job.notes, ...groups.map((g, i) => `Pattern ${i + 1}: sheet${g.length > 1 ? 's' : ''} ${g.map((x) => x.id).join(' ')}`)].forEach((n, i) => lines.push(`NOTES,1,${i + 1},${txt(n, 250)}`));

  // parts: one record per part (each has its own label), in pattern order
  const index = new Map<string, number>();
  const parts: Placed[] = [], onTurned = new Set<Placed>();
  for (const g of groups) for (const s of g) for (const t of stripsOf(s)) for (const p of t.parts) { index.set(p.part.id, parts.length + 1); parts.push(p); if (s.turned) onTurned.add(p); }
  parts.forEach((p, i) => { const r = partRow(p, onTurned.has(p)); lines.push(`PARTS_REQ,1,${i + 1},${txt(p.part.id, 50)},${mat.get(p.part.board)},${DIM(r.length)},${DIM(r.width)},1,0,0,${r.grain},1`); });
  parts.forEach((p, i) => {
    const r = partRow(p, onTurned.has(p)), q = p.part;
    lines.push(['PARTS_INF', 1, i + 1, txt(q.name, 200), 1, DIM(q.length), DIM(q.width), txt(q.project, 200), ...r.edges.map((e) => txt(e, 200)), '', '', '', '',
      txt(q.finish, 200), txt(q.finish, 200), txt(q.material, 200), '', txt(drawing(q), 200), txt(q.module, 200), txt(`${q.room} ${q.module}`, 200), '', '', '', '', txt(q.room, 200), txt(q.id, 200), '', txt(q.finish, 200)].join(','));
  });
  const sizeOf = (b: string) => { const s = sheets.find((x) => x.board === b)!; return { ...stocked(s), thickness: s.thickness }; };
  const bookFor = (b: string) => bookOf(sizeOf(b).thickness, bookMm);
  boards.forEach((b, i) => {
    const [material, thickness, finish] = b.split('|');
    lines.push(`BOARDS,1,${i + 1},${txt(`B${i + 1} ${material} ${thickness}`, 50)},${mat.get(b)},${DIM(sizeOf(b).length)},${DIM(sizeOf(b).width)},99999,${sheets.filter((s) => s.board === b).length},0,0,${txt(finish, 25)},,${grainOf(b)}`);
  });
  // the cut depth (RULE1): a fourth phase where a recut row is cut into parts
  const deep = sheets.some((s) => s.strips.some((t) => t.pieces.some((pc) => pc.rows.some((r) => r.parts.length > 1 || r.parts.some((p) => R(p.w) !== R(pc.len))))));
  boards.forEach((b, i) => {
    const [material, thickness, finish] = b.split('|');
    // kerf both ways; fixed trims (kerf included) on the rip and crosscut; no recut trim: a recut is taken off the sawn edge
    // a board with head-cut sheets: head cuts allowed (RULE2), the head trim the blade alone
    const heads = sheets.some((s) => s.board === b && s.head != null);
    lines.push(`MATERIALS,1,${i + 1},${txt(`M${i + 1}-${thickness}`, 25)},${txt(`${material} ${thickness} ${finish}`, 50)},${DIM(Number(thickness))},${bookFor(b)},${DIM(K)},${DIM(K)},${DIM(T)},0.0,${DIM(T)},0.0,${heads ? DIM(K) : '0.0'},0.0,0.0,${deep ? 4 : 3},${heads ? 1 : 0},0,0,,${grainOf(b)}`);
  });

  // patterns and their cuts
  const cuts: string[] = [];
  groups.forEach((g, gi) => {
    const s = g[0], run = g.length, ptn = gi + 1, book = bookFor(s.board), L = s.length, W = s.width;
    // type 0: ripped along the board; type 1: the board turned before ripping (its length here is the stocked width);
    // type 2: cut across first (a head cut), each part then ripped on its own
    const hx = s.head;
    lines.push(`PATTERNS,1,${ptn},${boards.indexOf(s.board) + 1},${s.turned ? 1 : hx != null ? 2 : 0},${run},${Math.ceil(run / book)},${book},""`);
    let ci = 0, seq = 0;
    const cut = (sq: number, fn: number, dim: number, rpt: number, part: string | number, qty: number, comment = '') =>
      cuts.push(`CUTS,1,${ptn},${++ci},${sq},${fn},${DIM(dim)},${rpt},${part},${qty}${comment ? `,${comment}` : ''}`);
    // a cut that makes a part: on a book, the same place on each sheet is a different part, named by dummy records
    const make = (fn: number, dim: number, at: (sh: Sheet) => Placed) => {
      cut(++seq, fn, dim, 1, index.get(at(g[0]).part.id)!, 1);
      for (const sh of g.slice(1)) cut(0, fn, 0, 0, index.get(at(sh).part.id)!, 1);
    };
    // the k-th part cut on the first sheet is the k-th on every sheet of the run (they are cut alike)
    const flat = g.map((sh) => stripsOf(sh).flatMap((t) => t.parts));
    let k = 0;
    const at = (i: number) => (sh: Sheet) => flat[g.indexOf(sh)][i];
    // the part of the sheet the strips are in: all of it, or either side of a head cut
    const section = (strips: Strip[], x0: number, xEnd: number) => {
    cut(++seq, 91, T - K, 1, 0, 0);
    let used = T;
    strips.forEach((t) => {
      cut(++seq, 1, t.width, 1, 0, 0, 'RIP');
      used = R(used + R(t.width) + K);
      // the first part's strips start with a crosscut trim; beyond a head cut, at the cut itself (no retrim)
      let along = x0;
      if (x0 === 0) { cut(++seq, 92, T - K, 1, 0, 0); along = T; }
      for (const pc of t.pieces) {
        const only = pc.rows.length === 1 && pc.rows[0].parts.length === 1 ? pc.rows[0].parts[0] : null;
        if (only && R(only.h) === R(t.width) && R(only.w) === R(pc.len)) make(2, pc.len, at(k++));
        else {
          // the piece crosscut from the strip, then recut into rows; a row of several parts, or one shorter than the
          // piece, is cut along in a fourth phase
          cut(++seq, 2, pc.len, 1, 0, 0);
          let down = 0;
          for (const rw of pc.rows) {
            if (rw.parts.length === 1 && R(rw.parts[0].w) === R(pc.len)) make(3, rw.h, at(k++));
            else {
              cut(++seq, 3, rw.h, 1, 0, 0);
              let across = 0;
              for (const p of rw.parts) { make(4, p.w, at(k++)); across = R(across + R(p.w) + K); }
              // what is left of the row falls as waste; a sliver no wider than the blade goes as dust
              const fall4 = R(R(pc.len) - across);
              if (fall4 > 0) cut(0, 94, fall4, 0, 0, 0);
            }
            down = R(down + R(rw.h) + K);
          }
          const fall3 = R(R(t.width) - down);
          if (fall3 > 0) cut(0, 93, fall3, 0, 0, 0);
        }
        along = R(along + R(pc.len) + K);
      }
      cut(0, 92, R(xEnd - along), 0, 0, 0);
    });
    cut(0, 91, R(W - used), 0, 0, 0);
    };
    if (hx == null) { cut(0, 0, L, 0, 0, 0, 'MAIN'); section(stripsOf(s), 0, L); }
    else {
      // the head cut first (a cut: in sequence, once), then the part before it; the HEAD record opens the part beyond
      cut(++seq, 0, hx, 1, 0, 0, 'MAIN');
      section(stripsOf(s).filter((t) => !t.head), 0, hx);
      cut(0, 0, R(L - hx), 0, 0, 0, 'HEAD');
      section(stripsOf(s).filter((t) => t.head), hx, L);
    }
  });
  lines.push(...cuts);
  return lines.join('\r\n') + '\r\n';
}

/** The parts as a cutting list, for a factory that optimises on its own saw software (Cut Rite, OptiPlanning). */
export function cuttingList(parts: Part[], drawing: (p: Part) => string): string {
  const cell = (v: unknown) => { const s = String(v ?? ''); return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
  const rows = [['Code', 'Material', 'Thickness', 'Finish', 'Length', 'Width', 'Qty', 'Grain', 'Edge band long', 'Edge band short', 'Edge band', 'Description', 'Project', 'Room', 'Module', 'Drilling programs'],
    ...parts.map((p) => [p.id, p.material, p.thickness, p.finish, p.length, p.width, 1, p.grain === 'none' ? 0 : p.grain === 'length' ? 1 : 2, p.band.long, p.band.short, p.band.finish ?? '', p.name, p.project, p.room, p.module, drawing(p)])];
  return rows.map((r) => r.map(cell).join(',')).join('\r\n') + '\r\n';
}
