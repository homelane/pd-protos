// The machine files for a day's batch at one factory.
//
//  - One combined program per sheet for its nesting CNC: the whole 8 x 4 sheet as the workpiece, every part's face A holes
//    drilled where the part lies (projects mixed on one sheet), then each part cut out along its outline, smallest first.
//    Homag woodWOP (.mpr) or Biesse bSolid (.cix), by the machine; KDT reads both.
//  - A nesting machine drills from above only, so a part's edge holes and its face B holes go to the drilling centre after
//    edge banding: one program per part face, written by V2's own machine programs (the same writer as V2's Drawings).
//  - Labels: one row per part with its barcode, project, sheet and place, edge banding and its drilling programs.
//
// Neither maker publishes its format. The sheet programs' contour macros (woodWOP's ]n contour and Konturfraesen 105;
// bSolid's GEO, START_POINT, LINE_EP, ENDPATH and ROUTG) and the tool numbers are our reading, kept in NEST_ASSUMPTIONS to
// correct against a nesting program the factory already runs. Nothing here has run on a machine.
import { onSheet, type Placed, type Sheet } from './nesting.ts';
import type { Part } from './parts.ts';
import type { Format } from './store.ts';
import { machinePrograms, MACHINE_ASSUMPTIONS, type DrillOp } from './v2.ts';

export const NEST_ASSUMPTIONS = {
  /** the cut goes this far below the board, into the spoil board, so a part comes free */
  through_mm: 0.5,
  /** the router that cuts parts out, and the woodWOP tool number for it */
  router: { dia: 12, homag_tool: '101', biesse_tool: 'E12' },
  /** a part is cut out clockwise with the cutter on its left (outside the part) */
  direction: 'clockwise, cutter outside',
  /** what V2's machine programs assume (the origin, edge directions, drilling modes) */
  drilling: MACHINE_ASSUMPTIONS,
} as const;

const num = (x: number) => { const s = (Math.round(x * 1000) / 1000).toFixed(3).replace(/\.?0+$/, ''); return s === '-0' ? '0' : s; };
const CRLF = (lines: string[]) => lines.join('\r\n') + '\r\n';

/** The outline of a placed part on the sheet, clockwise from its lower left corner. */
function outline(p: Placed): [number, number][] {
  const [x0, y0, x1, y1] = [p.x, p.y, p.x + p.w, p.y + p.h];
  return [[x0, y0], [x0, y1], [x1, y1], [x1, y0], [x0, y0]];
}
/** A part's face A holes, where they land on the sheet. */
function topHoles(p: Placed): { op: DrillOp; at: [number, number] }[] {
  return p.part.ops.filter((o) => o.side === 'A').map((op) => ({ op, at: onSheet(p, op.x, op.y) }));
}
const smallestFirst = (s: Sheet) => [...s.placed].sort((a, b) => a.w * a.h - b.w * b.h);

/** A sheet as one woodWOP program: contours first (as woodWOP keeps them), the sheet, its holes, then each part cut out. */
export function sheetMpr(s: Sheet, sheet: { length: number; width: number }): string {
  const T = s.thickness, H = MACHINE_ASSUMPTIONS.homag, cut = smallestFirst(s);
  const out: string[] = ['[H', `VERSION="${H.version}"`, 'INCH="0"', 'OP="0"', 'FM="1"', 'FW="700"', 'VIEW="NOMIRROR"',
    `_BSX=${sheet.length.toFixed(6)}`, `_BSY=${sheet.width.toFixed(6)}`, `_BSZ=${T.toFixed(6)}`, ''];
  cut.forEach((p, i) => {
    out.push(`]${i + 1}`);
    outline(p).forEach(([x, y], k) => out.push(`$E${k}`, k ? 'KL ' : 'KP ', `X=${num(x)}`, `Y=${num(y)}`, 'Z=0', ...(k ? [] : ['KO=00'])));
    out.push('');
  });
  out.push('<100 \\WerkStck\\', `LA="${num(sheet.length)}"`, `BR="${num(sheet.width)}"`, `DI="${num(T)}"`, 'FNX="0"', 'FNY="0"', 'AX="0"', 'AY="0"', '');
  for (const p of s.placed) for (const { op, at } of topHoles(p)) {
    const through = op.depth >= T;
    out.push('<102 \\BohrVert\\', `XA="${num(at[0])}"`, `YA="${num(at[1])}"`, `TI="${num(through ? T : op.depth)}"`, `DU="${num(op.dia)}"`, `BM="${through ? H.through : H.blind}"`, 'S_="2"', 'AN="1"', 'AB="0"', 'WI="0"', '');
  }
  cut.forEach((_, i) => out.push('<105 \\Konturfraesen\\', `EA="${i + 1}:0"`, 'MDA="SEN"', 'RK="WRKL"', `EE="${i + 1}:4"`, 'MDE="SEN_AB"', `TI="${num(T + NEST_ASSUMPTIONS.through_mm)}"`, `T_="${NEST_ASSUMPTIONS.router.homag_tool}"`, 'F_="STANDARD"', ''));
  while (out[out.length - 1] === '') out.pop();
  out.push('!');
  return CRLF(out);
}

/** A sheet as one bSolid program: the sheet, its holes as generic bores from the top, then each part routed out. */
export function sheetCix(s: Sheet, sheet: { length: number; width: number }): string {
  const T = s.thickness, B = MACHINE_ASSUMPTIONS.biesse, dp = T + NEST_ASSUMPTIONS.through_mm;
  const out: string[] = ['BEGIN ID CID3', `\tREL= ${B.rel}`, 'END ID', '', 'BEGIN MAINDATA', `\tLPX=${num(sheet.length)}`, `\tLPY=${num(sheet.width)}`, `\tLPZ=${num(T)}`, '\tORLST="1"', '\tSIMMETRY=1', '\tFCN=1', '\tXCUT=0', '\tYCUT=0', '\tJIGTH=0', '\tCKOP=0', '\tUNIQUE=0', '\tMATERIAL="WOOD"', 'END MAINDATA', ''];
  const macro = (name: string, params: [string, string | number][]) => out.push('BEGIN MACRO', `\tNAME=${name}`, ...params.map(([k, v]) => `\tPARAM,NAME=${k},VALUE=${typeof v === 'number' ? num(v) : v}`), 'END MACRO', '');
  let b = 1;
  for (const p of s.placed) for (const { op, at } of topHoles(p)) {
    const through = op.depth >= T;
    macro('BG', [['ID', `"B${b++}"`], ['SIDE', 0], ['CRN', `"${B.crn}"`], ['X', at[0]], ['Y', at[1]], ['Z', 0], ['DP', through ? T : op.depth], ['DIA', op.dia], ['THR', through ? 'YES' : 'NO']]);
  }
  smallestFirst(s).forEach((p, i) => {
    const gid = `"G${i + 1}"`, pts = outline(p);
    macro('GEO', [['ID', gid], ['SIDE', 0], ['CRN', `"${B.crn}"`], ['DP', dp]]);
    macro('START_POINT', [['X', pts[0][0]], ['Y', pts[0][1]], ['Z', 0]]);
    for (const [x, y] of pts.slice(1)) macro('LINE_EP', [['XE', x], ['YE', y]]);
    out.push('BEGIN MACRO', '\tNAME=ENDPATH', 'END MACRO', '');
    macro('ROUTG', [['ID', `"R${i + 1}"`], ['GID', gid], ['SIDE', 0], ['CRN', `"${B.crn}"`], ['DP', dp], ['THR', 'YES'], ['TNM', `"${NEST_ASSUMPTIONS.router.biesse_tool}"`], ['CRC', 1]]);
  });
  while (out[out.length - 1] === '') out.pop();
  return CRLF(out);
}

/** A part's holes the nesting machine can't drill (its edges, its face B) as programs for the drilling centre; after a
 *  beam saw, all of them. */
export function drillingPrograms(part: Part, format: Format, top = false) {
  if (!part.drilled) return [];
  // after a saw (top), the drilling centre drills every hole; after a nest, only what the nest couldn't
  const ops = part.drilled.ops.filter((o) => top || o.side !== 'A');
  if (!ops.length) return [];
  const set = machinePrograms({ panels: [{ ...part.drilled, ref: part.id, ops }], doors: [], summary: [], hinges: 0, hinge_marks: [], issues: [], notes: [] }, format === 'mpr' ? 'homag' : 'biesse', 'D');
  // file names carry the part's own id: what its label's barcode reads
  return set.programs.map((p) => ({ ...p, name: p.name.replace(/^D-/, '') }));
}



const csvCell = (v: unknown) => { const s = String(v ?? ''); return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
export const csv = (rows: unknown[][]) => rows.map((r) => r.map(csvCell).join(',')).join('\n') + '\n';
