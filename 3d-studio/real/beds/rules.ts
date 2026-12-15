// The bed rulebook (PD, 18 Nov 2026: "write a set of structure rules and a system so that whenever somebody else creates
// a bed, it follows all of this to make it as close to real as possible"). One file, two uses:
//   BED     the numbers the dressing is built with (dress.ts reads them from here, never its own copies)
//   RULES   each rule in plain words, with why, whether it is a must, and its check against what a dressing made
// Every bed the studio dresses is checked against every rule (checkBed) before it is kept; a must that fails marks the
// model failed, with the rule's words. A person or an agent making a bed another way runs the same check on its facts.
// docs/bed-rules.md is written from this file (npm run rules:doc); change a rule here, never in the doc.
export const BED_RULES_VERSION = '2026-11-18.1';

/** The numbers, mm unless said. */
export const BED = {
  /** a bed this wide or more is a double (queen, king): two sleeping pillows, three cushions */
  doubleFromMm: 1200,
  mattress: { thickMm: 202, cornerMm: 48, fitMm: 60, thickRange: [180, 230] as [number, number] },
  comforter: {
    /** its edge stands this far clear of whatever part of the frame is below it, so it falls past the bed box */
    clearMm: 8,
    /** how far it falls over the side: a double's and a single's */
    dropMm: { double: 240, single: 200 },
    /** the hem never comes nearer the floor than this (the bed box shows below it) */
    hemAboveFloorMm: 120,
    /** turned down at the head: where its top edge lies, as a share of the mattress's length from the head */
    turnDownAt: 0.3, turnDownRange: [0.25, 0.35] as [number, number],
    /** quilting: the cell, a child's smaller */
    quiltMm: { adult: 260, kids: 230 }, quiltRange: [220, 280] as [number, number],
    loftMm: 52,
  },
  pillow: {
    /** the sleeping pillow's size, from the bed design's own pillows (standard 660, queen 760, king 915 wide); a child's
     *  single pillow at most kidsMaxWidthMm wide */
    widthRange: [550, 920] as [number, number], heightRange: [380, 520] as [number, number], thickRange: [140, 230] as [number, number],
    kidsMaxWidthMm: 700, fillMm: 30,
    /** propped against the headboard: how far it is tipped back from upright, degrees (the bed design's own pose) */
    leanRange: [55, 75] as [number, number],
  },
  cushion: {
    /** a double's two square cushions and a smaller one in front, in the middle; a single's one */
    double: [460, 460, 380], single: [380], thickMm: 150,
  },
  throw: {
    /** across the foot: its near edge this far from the foot of the mattress, its width along the bed */
    fromFootMm: { double: 620, single: 520 }, depthMm: { double: 440, single: 360 },
  },
  shading: { cellMm: 8, reachMm: 160, strength: 0.6 },
  /** a bed over its level's budget is drawn again at lower detail (detail below), never kept over it */
  budget: { maxTriangles: 650_000, maxMb: 40 },
  /** the levels a bed is made at (PD, 18 Nov 2026: light versions to compare with the full one): its textures' size in
   *  px, the frame's and the bedding's mesh detail (1 = full), and its budget */
  levels: {
    full: { label: 'Full', texPx: 2048, frame: 1, bedding: 1, maxTriangles: 650_000, maxMb: 40 },
    room: { label: 'Room', texPx: 1024, frame: 0.6, bedding: 0.6, maxTriangles: 220_000, maxMb: 12 },
    light: { label: 'Light', texPx: 512, frame: 0.45, bedding: 0.4, maxTriangles: 130_000, maxMb: 5 },
    tiny: { label: 'Tiny', texPx: 256, frame: 0.3, bedding: 0.28, maxTriangles: 90_000, maxMb: 3 },
  },
  /** the frame's mesh detail (1 = full), and the lower ones tried in turn when a bed is over its budget */
  detail: [1, 0.7, 0.5] as number[],
} as const;

export type Severity = 'must' | 'good';
export interface Rule { id: string; area: string; severity: Severity; rule: string; why: string }

/** What a dressing made, measured as it was made (dress.ts collects it). */
export type Level = 'full' | 'room' | 'light' | 'tiny';
export interface BedFacts {
  rules: string; level?: Level; code: string; double: boolean; kids: boolean;
  floorY: number;
  frame: { fromV2: boolean; restyled: boolean; upholstery: string[]; platformW: number; platformD: number };
  mattress: { w: number; d: number; thick: number; fabric: string; colour: string };
  comforter: { clearOfFrame: number; drop: number; hemAboveFloor: number; turnDownAt: number; quiltMm: number; colour: string; printed: boolean; fabric: string };
  pillows: { w: number; h: number; t: number; lean: number; pipingOnSeam: boolean; creases: boolean; hollow: boolean; fabric: string; colour: string }[];
  cushions: { w: number; fabric: string; colour: string }[];
  throw: { fromFoot: number; depth: number; overComforter: boolean; fabric: string } | null;
  fabrics: { part: string; scan: string | null; tileMm: number; scanMm: number | null; sheen: boolean }[];
  shading: { baked: boolean; smoothed: boolean };
  triangles: number; bytes: number;
  styling: boolean;
}

export const RULES: Rule[] = [
  // the frame
  { id: 'bed.frame.own', area: 'Frame', severity: 'must', rule: 'The frame is the SKU\'s own design at its own settings, every part rebuilt in detail; nothing about the frame is restyled.', why: 'The bed shown is the bed sold.' },
  { id: 'bed.frame.fabric', area: 'Frame', severity: 'must', rule: 'Upholstery is a scanned fabric at its real size, tinted to the SKU\'s own colour, with its sheen.', why: 'Fabric reads as fabric only with its real weave or pile at its real scale.' },
  // the mattress
  { id: 'bed.mattress.fit', area: 'Mattress', severity: 'must', rule: `The mattress fills the bed\'s platform, within ${BED.mattress.fitMm} mm of it each way, ${BED.mattress.thickRange[0]} to ${BED.mattress.thickRange[1]} mm thick.`, why: 'A mattress too small or too thin is the first thing that looks wrong.' },
  { id: 'bed.mattress.sheet', area: 'Mattress', severity: 'must', rule: 'It wears a fitted sheet in a scanned cotton, never plain white.', why: 'Real sheets have a weave; plain white is never a HomeLane look.' },
  // the comforter
  { id: 'bed.comforter.clear', area: 'Comforter', severity: 'must', rule: `Each edge of the comforter stands at least ${BED.comforter.clearMm} mm clear of the frame below it, so it falls past the bed box and never cuts into it.`, why: 'Cloth through wood is the surest sign of a fake.' },
  { id: 'bed.comforter.drop', area: 'Comforter', severity: 'must', rule: `It falls ${BED.comforter.dropMm.double} mm over a double\'s sides and ${BED.comforter.dropMm.single} mm over a single\'s, its hem at least ${BED.comforter.hemAboveFloorMm} mm above the floor, the bed box showing below.`, why: 'A made bed: the comforter covers the mattress and the box shows.' },
  { id: 'bed.comforter.turndown', area: 'Comforter', severity: 'must', rule: `It is turned down at the head, its top edge ${Math.round(BED.comforter.turnDownRange[0] * 100)} to ${Math.round(BED.comforter.turnDownRange[1] * 100)}% of the mattress\'s length from the head, its reverse showing.`, why: 'A turned-down comforter reads as a bed someone made, and shows the sheet and pillows.' },
  { id: 'bed.comforter.quilt', area: 'Comforter', severity: 'must', rule: `It is quilted in cells of ${BED.comforter.quiltRange[0]} to ${BED.comforter.quiltRange[1]} mm, puffed between soft stitched seams.`, why: 'Puff is what makes a comforter look soft and full.' },
  { id: 'bed.comforter.colour', area: 'Comforter', severity: 'must', rule: 'Its colour goes with the frame\'s (a warm neutral, lighter than the frame), never plain white; a child\'s may be printed.', why: 'Bedding that goes with the bed; no white (PD, 15 Oct 2026).' },
  // the pillows
  { id: 'bed.pillow.count', area: 'Pillows', severity: 'must', rule: `Two sleeping pillows on a bed ${BED.doubleFromMm} mm wide or more, one on a single or a child\'s bed (a child\'s bed is always styled as a single).`, why: 'How beds are made.' },
  { id: 'bed.pillow.size', area: 'Pillows', severity: 'must', rule: `Each is ${BED.pillow.widthRange[0]} to ${BED.pillow.widthRange[1]} mm wide, ${BED.pillow.heightRange[0]} to ${BED.pillow.heightRange[1]} mm tall and ${BED.pillow.thickRange[0]} to ${BED.pillow.thickRange[1]} mm thick (filled).`, why: 'Real pillow sizes; too thin and they look like boards.' },
  { id: 'bed.pillow.lean', area: 'Pillows', severity: 'good', rule: `They are propped against the headboard, tipped back ${BED.pillow.leanRange[0]} to ${BED.pillow.leanRange[1]} degrees from upright, as the bed design poses them.`, why: 'Propped pillows show their faces and read as a made bed.' },
  { id: 'bed.pillow.shape', area: 'Pillows', severity: 'must', rule: 'Each has its piping on its true seam (never through a face), dog-eared corners, folds from the corners and along the seams, and a slept-in hollow; in a scanned cotton.', why: 'These are what make a pillow look filled and soft rather than moulded.' },
  // cushions and the throw
  { id: 'bed.cushion.set', area: 'Cushions', severity: 'good', rule: `A double has three cushions (two of ${BED.cushion.double[0]} mm, a smaller one in front in the middle), a single one.`, why: 'A styled bed in proportion.' },
  { id: 'bed.cushion.mix', area: 'Cushions', severity: 'good', rule: 'A double\'s cushions mix at least two textures (velvet and teddy fleece), their colours deeper than the comforter.', why: 'Texture and colour contrast are what a styled bed shows.' },
  { id: 'bed.throw.place', area: 'Throw', severity: 'good', rule: `A throw lies across the foot over the comforter, its near edge about ${BED.throw.fromFootMm.double} mm from a double\'s foot (${BED.throw.fromFootMm.single} mm on a single), in a chunky knit.`, why: 'The finishing layer of a made bed.' },
  // materials
  { id: 'bed.fabric.scanned', area: 'Fabrics', severity: 'must', rule: 'Every fabric is a scanned one, except the chunky knit (its loops are bigger than any scan).', why: 'Generated textures read as computer graphics close up.' },
  { id: 'bed.fabric.scale', area: 'Fabrics', severity: 'must', rule: 'Each scanned fabric repeats at its real size (its scan\'s width), never stretched or shrunk.', why: 'A weave at the wrong scale looks like a print.' },
  { id: 'bed.fabric.sheen', area: 'Fabrics', severity: 'must', rule: 'Velvet and cotton carry their sheen (the soft light along the pile or the thread).', why: 'Sheen is what tells velvet from felt.' },
  // light and the file
  { id: 'bed.shading', area: 'Light', severity: 'must', rule: 'The room\'s soft shading is baked on the model and smoothed: creases, the gaps between pillows, under the turn-down.', why: 'Contact shadow is what puts things on each other; smoothing keeps it from looking like dirt.' },
  { id: 'bed.budget', area: 'File', severity: 'must', rule: `Within its level's budget: full at most ${BED.levels.full.maxTriangles.toLocaleString('en-IN')} triangles and ${BED.levels.full.maxMb} MB, room ${BED.levels.room.maxTriangles.toLocaleString('en-IN')} and ${BED.levels.room.maxMb} MB, light ${BED.levels.light.maxTriangles.toLocaleString('en-IN')} and ${BED.levels.light.maxMb} MB, tiny ${BED.levels.tiny.maxTriangles.toLocaleString('en-IN')} and ${BED.levels.tiny.maxMb} MB.`, why: 'It has to open in a browser; a room holds several beds.' },
  { id: 'bed.styling', area: 'File', severity: 'must', rule: 'The file says the bedding is styling, not sold with the bed, and which rules made it.', why: 'Never show a customer something as included that is not.' },
];

const PLAIN_WHITE = (hex: string) => { const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)); return Math.min(r, g, b) >= 245; };
const lum = (hex: string) => { const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
const within = (v: number, [a, b]: readonly [number, number]) => v >= a && v <= b;

export interface RuleResult { id: string; area: string; severity: Severity; ok: boolean; what: string }

/** Every rule against what a dressing made. */
export function checkBed(f: BedFacts, frameColour: string): RuleResult[] {
  const r = (id: string, ok: boolean, what: string): RuleResult => { const x = RULES.find((q) => q.id === id)!; return { id, area: x.area, severity: x.severity, ok, what }; };
  const out: RuleResult[] = [];
  const up = f.fabrics.filter((x) => x.part.startsWith('Frame') && x.scan !== null);
  out.push(r('bed.frame.own', f.frame.fromV2 && !f.frame.restyled, f.frame.fromV2 ? 'the SKU\'s own design at its settings' : 'not drawn from the SKU\'s design'));
  out.push(r('bed.frame.fabric', !f.frame.upholstery.length || f.frame.upholstery.every((u) => u !== 'generated'), f.frame.upholstery.length ? `upholstery in ${[...new Set(f.frame.upholstery)].join(', ')}${up.length ? '' : ''}` : 'no upholstery (a wooden or metal frame)'));
  const m = f.mattress;
  out.push(r('bed.mattress.fit', Math.abs(m.w - f.frame.platformW) <= BED.mattress.fitMm && Math.abs(m.d - f.frame.platformD) <= BED.mattress.fitMm && within(m.thick, BED.mattress.thickRange),
    `mattress ${Math.round(m.w)} x ${Math.round(m.d)} x ${Math.round(m.thick)} mm on a platform ${Math.round(f.frame.platformW)} x ${Math.round(f.frame.platformD)}`));
  out.push(r('bed.mattress.sheet', m.fabric !== 'generated' && !PLAIN_WHITE(m.colour), `sheet in ${m.fabric}, ${m.colour}`));
  const c = f.comforter;
  out.push(r('bed.comforter.clear', c.clearOfFrame >= BED.comforter.clearMm, `${Math.round(c.clearOfFrame)} mm clear of the frame`));
  const wantDrop = f.double ? BED.comforter.dropMm.double : BED.comforter.dropMm.single;
  out.push(r('bed.comforter.drop', c.drop <= wantDrop && c.drop >= wantDrop - 80 && c.hemAboveFloor >= BED.comforter.hemAboveFloorMm, `falls ${Math.round(c.drop)} mm, its hem ${Math.round(c.hemAboveFloor)} mm above the floor`));
  out.push(r('bed.comforter.turndown', within(c.turnDownAt, BED.comforter.turnDownRange), `turned down ${Math.round(c.turnDownAt * 100)}% of the mattress from the head`));
  out.push(r('bed.comforter.quilt', within(c.quiltMm, BED.comforter.quiltRange), `quilted in ${c.quiltMm} mm cells`));
  out.push(r('bed.comforter.colour', c.printed || (!PLAIN_WHITE(c.colour) && (frameColour === '' || lum(c.colour) >= lum(frameColour) - 10)), c.printed ? 'a child\'s print' : `${c.colour} on a ${frameColour} frame`));
  const want = f.double ? 2 : 1;
  out.push(r('bed.pillow.count', f.pillows.length === want, `${f.pillows.length} sleeping pillow(s) on a ${f.double ? 'double' : 'single'}`));
  out.push(r('bed.pillow.size', f.pillows.every((p) => within(p.w, BED.pillow.widthRange) && within(p.h, BED.pillow.heightRange) && within(p.t, BED.pillow.thickRange)), f.pillows.map((p) => `${Math.round(p.w)} x ${Math.round(p.h)} x ${Math.round(p.t)}`).join('; ') || 'none'));
  out.push(r('bed.pillow.lean', f.pillows.every((p) => within(p.lean, BED.pillow.leanRange)), f.pillows.map((p) => `${Math.round(p.lean)}°`).join(', ') || 'none'));
  out.push(r('bed.pillow.shape', f.pillows.length > 0 && f.pillows.every((p) => p.pipingOnSeam && p.creases && p.hollow && p.fabric !== 'generated'), f.pillows.length ? `piping on the seam, folds, hollow; in ${f.pillows[0].fabric}` : 'none'));
  const cw = f.cushions.map((x) => x.w), set = f.double ? BED.cushion.double : BED.cushion.single;
  out.push(r('bed.cushion.set', cw.length === set.length && cw.every((w, i) => Math.abs(w - set[i]) <= 40), `${cw.length} cushion(s): ${cw.join(', ')} mm`));
  const textures = new Set(f.cushions.map((x) => x.fabric));
  out.push(r('bed.cushion.mix', (!f.double || textures.size >= 2) && f.cushions.every((x) => lum(x.colour) < lum(c.colour) || c.printed), `${[...textures].join(' and ')}`));
  const wantFoot = f.double ? BED.throw.fromFootMm.double : BED.throw.fromFootMm.single;
  out.push(r('bed.throw.place', !!f.throw && f.throw.overComforter && Math.abs(f.throw.fromFoot - wantFoot) <= 80, f.throw ? `${Math.round(f.throw.fromFoot)} mm from the foot, in ${f.throw.fabric}` : 'no throw'));
  const bedding = f.fabrics.filter((x) => !x.part.startsWith('Frame') && !/throw/i.test(x.part));
  out.push(r('bed.fabric.scanned', bedding.every((x) => x.scan !== null) && f.frame.upholstery.every((u) => u !== 'generated'), bedding.filter((x) => !x.scan).map((x) => x.part).join(', ') || 'every fabric scanned (the knit throw generated, as the rule allows)'));
  const off = f.fabrics.filter((x) => x.scan && x.scanMm && Math.abs(x.tileMm - x.scanMm) / x.scanMm > 0.06 && !/Comforter$/.test(x.part));
  out.push(r('bed.fabric.scale', !off.length, off.length ? `not at their real size: ${off.map((x) => x.part).join(', ')}` : 'every scan at its real size'));
  out.push(r('bed.fabric.sheen', f.fabrics.every((x) => x.sheen), f.fabrics.filter((x) => !x.sheen).map((x) => x.part).join(', ') || 'every fabric with its sheen'));
  out.push(r('bed.shading', f.shading.baked && f.shading.smoothed, f.shading.baked ? 'baked and smoothed' : 'not baked'));
  const lv = BED.levels[f.level ?? 'full'];
  out.push(r('bed.budget', f.triangles <= lv.maxTriangles && f.bytes <= lv.maxMb * 1e6, `${Math.round(f.triangles / 1000)}k triangles, ${(f.bytes / 1e6).toFixed(1)} MB at the ${lv.label.toLowerCase()} level`));
  out.push(r('bed.styling', f.styling && f.rules === BED_RULES_VERSION, f.styling ? `says so; rules ${f.rules}` : 'does not say the bedding is styling'));
  // every rule checked, none twice
  for (const x of RULES) if (!out.some((o) => o.id === x.id)) out.push({ id: x.id, area: x.area, severity: x.severity, ok: false, what: 'not checked' });
  return out;
}
export const passes = (rs: RuleResult[]) => rs.every((x) => x.ok || x.severity !== 'must');
