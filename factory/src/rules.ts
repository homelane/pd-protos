// One rulebook for the planner, whoever does the work (PD, 13 Nov 2026: "bake in this entire structure completely, both as
// part of the rule-based system and if it's an agent being deployed. The adherence to the structure and the rule is the
// same"). Each rule has an id and its words. The same words go to an agent as its instructions, and the same ids name the
// code's checks, which every nest and every stock ledger passes before anything is written, whether the platform's own
// code or an agent made it. A test holds the two together: every rule has a check, every check a rule, every rule is in
// the agent's prompt.
//
//   CUT_RULES    how a day's parts lie on sheets and are cut (the nest and the saw file), with the factory's own numbers
//   STOCK_RULES  how board stock is carried and ordered, day by day (MSL and just in time)
import type { NestConfig, Sheet } from './nesting.ts';
import type { Part } from './parts.ts';

export interface Rule { id: string; says: string; checked: 'nest' | 'file' | 'ledger' }
export interface Violation { rule: string; where: string; detail: string }

const mm = (x: number) => `${Math.round(x * 10) / 10} mm`;

/** The cut rules, in words, with the saw's settings and each board's sheet. */
export function cutRules(cfg: NestConfig, boards: string[] = []): Rule[] {
  const s = cfg.saw, phases = s.phases ?? 4;
  const sizes = [...new Set(boards.map((b) => { const z = cfg.sheet(b); return `${b.split('|')[0]} ${b.split('|')[1] ?? ''} mm: ${z.length} x ${z.width}`; }))];
  return [
    { id: 'one board a sheet', checked: 'nest', says: 'A sheet holds parts of one board only: one material, thickness and finish.' },
    { id: 'sheet size', checked: 'nest', says: `Each board is cut from its stocked sheet${sizes.length ? `: ${sizes.join('; ')}` : ' (2440 x 1220 unless the board list says otherwise)'}. The sheet's length runs along X, its width along Y. A sheet may be turned before ripping (its strips then run across the board as stocked: X along the stocked width, Y along the stocked length). A board with grain may be turned too: the grain turns with it, so each part still lies with its grain along the stocked length.` },
    { id: 'saw settings', checked: 'nest', says: `The saw's settings: a ${mm(s.kerf_mm)} blade, ${mm(s.trim_mm)} trimmed off each edge (the blade included), strips no narrower than ${mm(s.min_strip_mm)}, books up to ${mm(s.book_mm)} high, cuts ${phases} phases deep.` },
    { id: 'strips', checked: 'nest', says: `Phase 1, rip: the sheet is ripped along its length into strips, each the sheet's full length. The first strip starts ${mm(s.trim_mm)} from the sheet's edge, each next one a blade (${mm(s.kerf_mm)}) after the one before. A strip is at least ${mm(s.min_strip_mm)} wide; all strips lie within the sheet's width less the trim.` },
    { id: 'pieces', checked: 'nest', says: `Phase 2, crosscut: each strip is crosscut into pieces, end to end from ${mm(s.trim_mm)} in, a blade between; each piece is the strip's full width, and the pieces lie within the sheet's length less the trim.` },
    { id: 'rows', checked: 'nest', says: 'Phase 3, recut: each piece is recut into rows across its full length, stacked from the strip\'s edge, a blade between; the rows lie within the strip\'s width.' },
    { id: 'parts in a row', checked: 'nest', says: phases >= 4
      ? 'Phase 4: a row is cut into parts end to end from the piece\'s start, a blade between, each exactly the row\'s height, all within the piece\'s length. A row of one part the piece\'s full length needs no phase 4 cut.'
      : 'Cuts are 3 phases deep: a row is one part, the piece\'s full length and the row\'s height.' },
    { id: 'head cut', checked: 'nest', says: `A sheet may be cut across first (a head cut, on a sheet ripped along, never one turned): at X = the trim, the first part's length and a blade. Each part is then ripped on its own from the trim at its edge into strips the part's length: the first part's pieces end at least a blade before the cut, the next part's start at the cut itself with no retrim and end at the far trim. The strips of the first part come before those of the next.` },
    { id: 'grain', checked: 'nest', says: 'A part with grain along its length lies with its length along the sheet\'s stocked length (along Y on a board turned before ripping); one with grain across lies the other way, so its grain still runs along the stocked length. A part with no grain may lie either way.' },
    { id: 'sizes', checked: 'nest', says: 'Each part lies at its own size: its length along the sheet and its width across, or the other way round when turned.' },
    { id: 'every part once', checked: 'nest', says: 'Every part is on exactly one sheet. A part is left out only when it fits no sheet of its board either way it may lie, and it is said.' },
    { id: 'books', checked: 'file', says: `Sheets cut alike run as one pattern, cut in books: as many sheets at once as fit in ${mm(s.book_mm)} of cutting height.` },
    { id: 'waste', checked: 'file', says: 'What is left after the last part of a row, a piece, a strip or the sheet falls as a waste record, unless it is no wider than the blade (dust).' },
    { id: 'file replay', checked: 'file', says: 'The saw file, read back cut by cut with its own blade and trims, puts every part once, at its size, exactly where the nest put it.' },
  ];
}

/** The stock rules (MSL and just in time), as the day-by-day ledger must keep them. */
export const STOCK_RULES: Rule[] = [
  { id: 'opening stock', checked: 'ledger', says: "A board's first day opens on its stock on hand plus every delivery dated on or before that day." },
  { id: 'carried', checked: 'ledger', says: "Each later day opens on the day before's close plus the deliveries dated that day (orders raised earlier in the run arrive on their raised day plus the board's lead time). Close = open - cut." },
  { id: 'never below zero', checked: 'ledger', says: 'A close is never below zero.' },
  { id: 'cut recounted', checked: 'ledger', says: "The cut is the day's sheets of that board, counted from that day's own nests; nothing else is drawn." },
  { id: 'short boards ordered', checked: 'ledger', says: 'Orders are raised at the end of a day. A board that waiting projects need: NEED what they need of it in all, LEFT its close, ON_ORDER what is already on order for later days. Between LEFT and ON_ORDER with today\'s order, the projects\' NEED is covered.' },
  { id: 'no over-ordering', checked: 'ledger', says: 'A just-in-time (jit) board is ordered exactly NEED - LEFT - ON_ORDER, when that is above zero. Nothing is ordered but what these rules say.' },
  { id: 'MSL topped up', checked: 'ledger', says: 'An MSL board that waiting projects need is ordered the larger of that and NEED + TOPUP - LEFT - ON_ORDER, so that once they take theirs it is back at its top-up level. Any other MSL board that closes below its minimum, with nothing on order, is ordered TOPUP - LEFT.' },
  { id: 'boards before cutting', checked: 'ledger', says: 'A project is cut only with its boards: none is chosen while a board it needs is short.' },
];

/** What a nest aims for, after keeping every rule: the platform's nester works to it (its orders and tries, then the
 *  cycles pass) and the nesting agent is told it in these words. */
export const NEST_GOAL = 'Fewest sheets first. Then fewest cutting cycles: sheets cut alike (the same strips, pieces, rows and part sizes) run as one pattern, cut together in books, so repeat a sheet wherever the parts allow it without adding a sheet. Then the largest offcut left on the last sheet.';

/** The rules as an agent reads them: numbered, with their ids, so its answer can name the rule it relies on. */
export const rulesText = (rules: Rule[]) => rules.map((r, i) => `${i + 1}. [${r.id}] ${r.says}`).join('\n');

const near = (a: number, b: number) => Math.abs(a - b) < 0.051;

/**
 * Every nest rule, checked on sheets however they were made: the platform's nester or an agent's answer. Positions are
 * taken from the structure (strip, piece, row, part) and each is checked against the one before it.
 */
export function checkNest(parts: Part[], sheets: Sheet[], cfg: NestConfig, leftOut: Part[] = []): Violation[] {
  const out: Violation[] = [];
  const bad = (rule: string, where: string, detail: string) => out.push({ rule, where, detail });
  const s = cfg.saw, K = s.kerf_mm, T = s.trim_mm, phases = s.phases ?? 4;
  const seen = new Map<string, string>();
  for (const sh of sheets) {
    const at = sh.id, L = sh.length, W = sh.width;
    const size = cfg.sheet(sh.board), asCut = sh.turned ? { length: size.width, width: size.length } : size;
    if (sh.length !== asCut.length || sh.width !== asCut.width) bad('sheet size', at, `${sh.length} x ${sh.width}${sh.turned ? ' turned' : ''}, the board is stocked ${size.length} x ${size.width}`);
    if (!near(sh.kerf, K) || !near(sh.trim, T) || !near(sh.minStrip, s.min_strip_mm)) bad('saw settings', at, `nested with a ${sh.kerf} mm blade, ${sh.trim} mm trims, strips from ${sh.minStrip} mm; the saw has ${K}, ${T}, ${s.min_strip_mm}`);
    const inStrips = sh.strips.flatMap((t) => t.pieces.flatMap((pc) => pc.rows.flatMap((r) => r.parts)));
    if (inStrips.length !== sh.placed.length || inStrips.some((p) => !sh.placed.includes(p))) bad('every part once', at, 'the parts on the sheet are not the parts in its strips');
    let y = T;
    // a head cut: the sheet cut across first, the strips before it from the trim to the cut less a blade, those beyond it
    // from the cut to the far trim, each part ripped from its own first trim
    const hx = sh.head;
    if (hx != null) {
      if (sh.turned) bad('head cut', at, 'a head cut on a sheet turned before ripping');
      if (!(hx > T + K && hx < L - T)) bad('head cut', at, `cut across at X ${hx}, off the sheet's ${T} mm trims`);
      const first = sh.strips.findIndex((t) => t.head);
      if (first < 1 || sh.strips.slice(first).some((t) => !t.head)) bad('head cut', at, 'the strips beyond the head cut are not all after those before it');
    } else if (sh.strips.some((t) => t.head)) bad('head cut', at, 'a strip beyond a head cut on a sheet with none');
    sh.strips.forEach((t, ti) => {
      const w = `${at} strip ${ti + 1}`;
      if (t.head && !sh.strips[ti - 1]?.head) { if (y - K > W - T + 0.05) bad('strips', at, `strips before the head cut run to Y ${y - K}, past ${W - T}`); y = T; }
      if (!near(t.y, y)) bad('strips', w, `starts at Y ${t.y}, due at ${y}`);
      if (t.width < s.min_strip_mm - 0.05) bad('strips', w, `${t.width} mm wide, narrower than the saw rips (${s.min_strip_mm})`);
      y = t.y + t.width + K;
      const x0 = t.head ? hx ?? T : T, xEnd = hx != null && !t.head ? hx - K : L - T;
      let x = x0;
      t.pieces.forEach((pc, pi) => {
        const wp = `${w} piece ${pi + 1}`;
        if (!near(pc.x, x)) bad('pieces', wp, `starts at X ${pc.x}, due at ${x}`);
        x = pc.x + pc.len + K;
        let ry = t.y;
        pc.rows.forEach((rw, ri) => {
          const wr = `${wp} row ${ri + 1}`;
          if (!near(rw.y, ry)) bad('rows', wr, `starts at Y ${rw.y}, due at ${ry}`);
          ry = rw.y + rw.h + K;
          if (phases < 4 && (rw.parts.length !== 1 || !near(rw.parts[0].w, pc.len))) bad('parts in a row', wr, `${rw.parts.length} part(s) in a row; cuts are ${phases} phases deep, so a row is one part the piece's length`);
          let px = pc.x;
          for (const p of rw.parts) {
            if (!near(p.x, px) || !near(p.y, rw.y)) bad('parts in a row', `${wr} ${p.part.id}`, `at ${p.x}, ${p.y}; due at ${px}, ${rw.y}`);
            if (!near(p.h, rw.h)) bad('parts in a row', `${wr} ${p.part.id}`, `${p.h} high in a row ${rw.h} high`);
            px = p.x + p.w + K;
          }
          if (px - K > pc.x + pc.len + 0.05) bad('parts in a row', wr, `parts run to X ${px - K}, past the piece's end at ${pc.x + pc.len}`);
        });
        if (ry - K > t.y + t.width + 0.05) bad('rows', wp, `rows run to Y ${ry - K}, past the strip's edge at ${t.y + t.width}`);
      });
      if (x - K > xEnd + 0.05) bad('pieces', w, `pieces run to X ${x - K}, past ${xEnd}${hx != null && !t.head ? ' (the head cut)' : ''}`);
    });
    if (y - K > W - T + 0.05) bad('strips', at, `strips run to Y ${y - K}, past ${W - T}`);
    for (const p of sh.placed) {
      const q = p.part, wq = `${at} ${q.id}`;
      if (q.board !== sh.board) bad('one board a sheet', wq, `${q.board} on a sheet of ${sh.board}`);
      const asLaid = p.turned ? [q.width, q.length] : [q.length, q.width];
      if (!near(p.w, asLaid[0]) || !near(p.h, asLaid[1])) bad('sizes', wq, `lies ${p.w} x ${p.h}; it is ${q.length} x ${q.width}${p.turned ? ' turned' : ''}`);
      // its own length along the stocked length: along X on a sheet ripped along, along Y on one turned before ripping
      const alongStock = sh.turned ? p.turned : !p.turned;
      if ((q.grain === 'length' && !alongStock) || (q.grain === 'width' && alongStock)) bad('grain', wq, `grain ${q.grain === 'length' ? 'along its length' : 'across'}, laid ${p.turned ? 'turned' : 'untouched'} on a sheet ${sh.turned ? 'turned before ripping' : 'ripped along'}: its grain would run across the board`);
      if (seen.has(q.id)) bad('every part once', wq, `also on ${seen.get(q.id)}`);
      seen.set(q.id, at);
    }
  }
  for (const q of parts) {
    if (seen.has(q.id)) continue;
    if (!leftOut.includes(q)) { bad('every part once', q.id, 'on no sheet and not said as left out'); continue; }
    const z = cfg.sheet(q.board), L = z.length - 2 * T, W = z.width - 2 * T;
    const fits = (l: number, w: number) => l <= L + 0.05 && w <= W + 0.05;
    const ok = q.grain === 'length' ? fits(q.length, q.width) : q.grain === 'width' ? fits(q.width, q.length) : fits(q.length, q.width) || fits(q.width, q.length);
    if (ok) bad('every part once', q.id, `left out, but ${q.length} x ${q.width} fits a ${z.length} x ${z.width} sheet`);
  }
  return out;
}
