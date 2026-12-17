// Machine programs (PD, 12 Nov 2026: "can we generate those machine-readable files"): each drilled panel as a program
// for the panel machines HomeLane's factories run, from the same Drilling the DXF and the drill sheets come from.
//
//   Homag (woodWOP, .mpr): a [H header, the <100 \WerkStck\ workpiece, then one macro per hole: <102 \BohrVert\ from
//     above, <103 \BohrHoriz\ into an edge. CRLF line ends (woodWOP splits on them), ASCII, a closing "!".
//   Biesse (bSolid, .cix): BEGIN ID CID3, BEGIN MAINDATA with the panel's size, then one BG (generic bore) macro per
//     hole, its SIDE the face it enters (0 top, 1 front, 2 right, 3 back, 4 left).
//   KDT's drilling centres read both (its WS Drill software takes MPR and CIX), so a KDT machine gets the same files.
//
// Neither maker publishes its format. The macro names and keys here are the ones open-source writers and CAM vendors
// use (Svi-ra/CNC-fitting's MPR, checked against 82 shop programs; fallguy04's format notes), not a maker's spec. The
// tokens most likely to differ on a given machine are kept in MACHINE_ASSUMPTIONS, one place to correct once a real
// file from MA Interiors or Avayukta is in hand. Nothing here has run on a machine: open each program in woodWOP or
// bSolid, simulate it and dry-run it before cutting.
//
// One program per panel face. Most point-to-point machines drill from above only, so the holes on face B go in a
// second program for the panel turned over about its length (Y becomes width minus Y); edge holes stay with face A.

import type { DrilledPanel, DrillOp, Drilling } from './drilling.js';

export type Machine = 'homag' | 'biesse';

export interface MachineProgram {
  /** file name, ASCII, unique in its set */
  name: string;
  panel: string;
  /** the face that is up on the machine table */
  face: 'A' | 'B';
  holes: number;
  text: string;
}
export interface MachineSet {
  machine: Machine;
  programs: MachineProgram[];
  /** what the set is, and what to check before it is cut */
  readme: string;
}

/** The tokens to confirm against a real file from the factory's own machine. Each is our best reading, not a spec. */
export const MACHINE_ASSUMPTIONS = {
  /** the panel frame: X along its length, Y along its width, origin at the corner the machine's zero is set to */
  origin: 'lower left of face A as V2 draws it (the drill sheets and the DXF): the factory\'s reference corner may differ, which mirrors a program',
  homag: {
    version: '4.0 Alpha',
    /** woodWOP's drilling mode on a vertical bore: blind holes go in fast and out fast; a hole through the board slows at the exit */
    blind: 'LS', through: 'LSL',
    /** BohrHoriz's BM is the way the drill travels: in from the X0 end it goes +X */
    edge: { X0: 'XP', XL: 'XM', Y0: 'YP', YW: 'YM' } as Record<'X0' | 'XL' | 'Y0' | 'YW', string>,
  },
  biesse: {
    rel: '5.0',
    /** bSolid's faces: 0 the top, 1 front (Y = 0), 2 right (X = length), 3 back (Y = width), 4 left (X = 0) */
    side: { A: 0, Y0: 1, XL: 2, YW: 3, X0: 4 } as Record<'A' | 'X0' | 'XL' | 'Y0' | 'YW', number>,
    /** the reference corner: 1, front left */
    crn: '1',
  },
  /** an edge hole is drilled at the middle of the board's thickness */
  edgeAt: 'half the thickness',
} as const;

const num = (x: number) => {
  const s = (Math.round(x * 1000) / 1000).toFixed(3).replace(/\.?0+$/, '');
  return s === '-0' ? '0' : s;
};
/** a file name a machine's PC takes: ASCII letters, digits and dashes */
const slug = (s: string) => s.normalize('NFKD').replace(/[^\x20-\x7e]/g, '').replace(/[^A-Za-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 48) || 'panel';
const isFace = (o: DrillOp) => o.side === 'A' || o.side === 'B';

/** The holes on each face of a panel as the machine sees them: face A up (its own holes and the edge holes), and face B
 *  up when it has holes, turned over about the panel's length. */
function faces(p: DrilledPanel): { face: 'A' | 'B'; ops: DrillOp[] }[] {
  const a = p.ops.filter((o) => o.side !== 'B');
  const b = p.ops.filter((o) => o.side === 'B').map((o) => ({ ...o, side: 'A' as const, y: Math.round((p.width - o.y) * 10) / 10 }));
  return [...(a.length ? [{ face: 'A' as const, ops: a }] : []), ...(b.length ? [{ face: 'B' as const, ops: b }] : [])];
}

function names(d: Drilling, prefix: string, ext: string) {
  const used = new Set<string>();
  return (p: DrilledPanel, face: 'A' | 'B') => {
    let n = `${slug(prefix)}-${slug(p.ref)}-${face}`, k = 2;
    while (used.has(n.toLowerCase())) n = `${slug(prefix)}-${slug(p.ref)}-${k++}-${face}`;
    used.add(n.toLowerCase());
    return `${n}.${ext}`;
  };
}

// ----------------------------------------------------------------- Homag --

/** One woodWOP program: the panel and its holes on one face. */
export function mprProgram(p: DrilledPanel, ops: DrillOp[]): string {
  const H = MACHINE_ASSUMPTIONS.homag;
  const L = p.length, W = p.width, T = p.thickness;
  const out: string[] = [
    '[H', `VERSION="${H.version}"`, 'INCH="0"', 'OP="0"', 'FM="1"', 'FW="700"', 'VIEW="NOMIRROR"',
    `_BSX=${L.toFixed(6)}`, `_BSY=${W.toFixed(6)}`, `_BSZ=${T.toFixed(6)}`, '',
    '<100 \\WerkStck\\', `LA="${num(L)}"`, `BR="${num(W)}"`, `DI="${num(T)}"`, 'FNX="0"', 'FNY="0"', 'AX="0"', 'AY="0"', '',
  ];
  for (const o of ops) {
    if (isFace(o)) {
      const through = o.depth >= T;
      out.push('<102 \\BohrVert\\', `XA="${num(o.x)}"`, `YA="${num(o.y)}"`, `TI="${num(through ? T : o.depth)}"`, `DU="${num(o.dia)}"`,
        `BM="${through ? H.through : H.blind}"`, 'S_="2"', 'AN="1"', 'AB="0"', 'WI="0"', '');
    } else {
      out.push('<103 \\BohrHoriz\\', `XA="${num(o.x)}"`, `YA="${num(o.y)}"`, `ZA="${num(T / 2)}"`, `DU="${num(o.dia)}"`, `TI="${num(o.depth)}"`,
        `BM="${H.edge[o.side as 'X0' | 'XL' | 'Y0' | 'YW']}"`, 'AN="1"', 'AB="0"', 'F_="STANDARD"', '');
    }
  }
  while (out[out.length - 1] === '') out.pop();
  out.push('!');
  return out.join('\r\n') + '\r\n';
}

// ---------------------------------------------------------------- Biesse --

/** One bSolid program: the panel and its holes on one face. An edge hole's X is along that edge and its Y up the board's
 *  thickness, from the face's own reference corner. */
export function cixProgram(p: DrilledPanel, ops: DrillOp[]): string {
  const B = MACHINE_ASSUMPTIONS.biesse;
  const L = p.length, W = p.width, T = p.thickness;
  const out: string[] = [
    'BEGIN ID CID3', `\tREL= ${B.rel}`, 'END ID', '',
    'BEGIN MAINDATA', `\tLPX=${num(L)}`, `\tLPY=${num(W)}`, `\tLPZ=${num(T)}`, '\tORLST="1"', '\tSIMMETRY=1', '\tFCN=1', '\tXCUT=0', '\tYCUT=0', '\tJIGTH=0', '\tCKOP=0', '\tUNIQUE=0', '\tMATERIAL="WOOD"', 'END MAINDATA', '',
  ];
  let id = 1;
  for (const o of ops) {
    const side = B.side[o.side as 'A' | 'X0' | 'XL' | 'Y0' | 'YW'];
    // on the top the hole is at (x, y); on an edge at its place along that edge, half way up the board
    const [x, y] = isFace(o) ? [o.x, o.y] : (o.side === 'Y0' || o.side === 'YW') ? [o.x, T / 2] : [o.y, T / 2];
    const through = isFace(o) && o.depth >= T;
    out.push('BEGIN MACRO', '\tNAME=BG',
      `\tPARAM,NAME=ID,VALUE="B${id++}"`, `\tPARAM,NAME=SIDE,VALUE=${side}`, `\tPARAM,NAME=CRN,VALUE="${B.crn}"`,
      `\tPARAM,NAME=X,VALUE=${num(x)}`, `\tPARAM,NAME=Y,VALUE=${num(y)}`, '\tPARAM,NAME=Z,VALUE=0',
      `\tPARAM,NAME=DP,VALUE=${num(through ? T : o.depth)}`, `\tPARAM,NAME=DIA,VALUE=${num(o.dia)}`, `\tPARAM,NAME=THR,VALUE=${through ? 'YES' : 'NO'}`,
      'END MACRO', '');
  }
  while (out[out.length - 1] === '') out.pop();
  return out.join('\r\n') + '\r\n';
}

// ------------------------------------------------------------------ sets --

const README: Record<Machine, string> = {
  homag: 'Homag woodWOP programs (.mpr, format 4.0): vertical bores as BohrVert (102), edge bores as BohrHoriz (103).',
  biesse: 'Biesse bSolid programs (.cix, CID3): every bore as a generic bore (BG) on its face (SIDE 0 top, 1 front, 2 right, 3 back, 4 left).',
};

/** Every drilled panel of an item as programs for one machine: a program per face with holes. */
export function machinePrograms(d: Drilling, machine: Machine, title = ''): MachineSet {
  const ext = machine === 'homag' ? 'mpr' : 'cix';
  const name = names(d, title.split(' ')[0] || 'item', ext);
  const programs: MachineProgram[] = [];
  for (const p of d.panels) for (const f of faces(p)) {
    programs.push({ name: name(p, f.face), panel: p.ref, face: f.face, holes: f.ops.length, text: machine === 'homag' ? mprProgram(p, f.ops) : cixProgram(p, f.ops) });
  }
  const undrilled = d.panels.filter((p) => !p.ops.length).map((p) => p.ref);
  const readme = [
    title, '',
    README[machine],
    'KDT drilling centres read the same files (its WS Drill software takes MPR and CIX).',
    `Made by SKU Creator V2 from the same drilling as the drill sheets and the DXF: ${programs.length} programs for ${d.panels.length - undrilled.length} panels, ${programs.reduce((n, x) => n + x.holes, 0)} holes.`,
    '',
    'Each panel lies with X along its length and Y along its width, face A up, origin at its lower left as on the drill sheets.',
    'A file ending -A has face A up, with its edge holes; a file ending -B has the panel turned over about its length (Y becomes width minus Y).',
    'Edge holes are drilled at half the board\'s thickness.',
    '',
    'Check before cutting:',
    '- Neither Homag nor Biesse publishes these formats; the macros follow open-source writers and CAM vendors, not a maker\'s spec.',
    '- Open each program on the machine\'s own software, simulate it and dry-run it before any board is cut.',
    '- Confirm the reference corner and, for edge holes, the direction of each face against a program the factory already runs.',
    '- Hole positions are typical System 32 and cam-and-dowel positions on V2\'s model, not a CID or a hardware template.',
    ...(undrilled.length ? ['', `Panels with no holes (cut and banded only, no program): ${undrilled.join('; ')}.`] : []),
    ...(d.issues.length ? ['', 'Review issues the drilling found:', ...d.issues.map((i) => `- ${i.level}: ${i.message}`)] : []),
    '',
    'Programs:',
    ...programs.map((x) => `- ${x.name}: ${x.panel}, face ${x.face} up, ${x.holes} holes`),
  ].join('\r\n') + '\r\n';
  return { machine, programs, readme };
}
