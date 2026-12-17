// The day's panels nested across projects, board by board (one material, thickness and finish to a sheet), by the
// factory's own settings (PD, 13 Nov 2026: "fix 5 and 6"): each board's sheet size (most 2440 x 1220, some 2440 x 1800) and
// the saw's blade, trims and narrowest strip, as Cut Rite and OptiPlanning are set at MA Interiors and Avayukta. The packer
// (13 Nov 2026, against Cut Rite and OptiPlanning on five real projects) cuts as a beam saw does, in up to four phases:
// strips ripped along the sheet, pieces crosscut from them, rows recut from a piece, and parts cut along a row.
// A panel with grain keeps it along the sheet's length. Each placed part knows where its own frame lands on the sheet, so
// its holes can be drilled where it lies.
import type { Part } from './parts.ts';
import { DEFAULT_SAW, sawOf, sheetSizeOf, type Machine, type SawSettings, type State } from './store.ts';

export interface Placed {
  part: Part;
  /** its lower left corner on the sheet (inside the trim), and its size there */
  x: number; y: number; w: number; h: number;
  /** its length runs across the sheet (along the sheet's Y) */
  turned: boolean;
}
export interface Sheet {
  id: string; board: string; material: string; thickness: number; finish: string; placed: Placed[]; yieldPct: number;
  /** the sheet as stocked, and how the saw that nested it cuts: blade, trim off each edge, narrowest strip */
  length: number; width: number; kerf: number; trim: number; minStrip: number;
  /** how the saw cuts it: strips, pieces, recut rows, parts */
  strips: CutStrip[];
  /** a head cut (PTX pattern type 2, 9 Dec 2026, as Cut Rite cuts some sheets): the sheet first cut across at this X, then
   *  each part ripped on its own; strips with `head` set lie in the part beyond it, starting at this X with no retrim */
  head?: number;
  /** the board turned before ripping (PTX pattern type 1; Cut Rite draws such a sheet 1220 x 2440): its strips run across
   *  the board as stocked. Its length and width, strips and parts are as the saw cuts it, so its length is the stocked
   *  width.  A board with grain turns too: its grain turns with it. */
  turned?: boolean;
}
/** A sheet's board as stocked, however it was cut. */
export const stocked = (s: Pick<Sheet, 'length' | 'width' | 'turned'>) => (s.turned ? { length: s.width, width: s.length } : { length: s.length, width: s.width });

/** How a day's sheets are nested: each board's sheet, and the saw's blade, trims and narrowest strip. */
export interface NestConfig {
  sheet: (board: string) => { length: number; width: number }; saw: SawSettings;
  /** extra tries with the order shaken (a batch's files: 200, about 12 s for 2,500 parts; the day's plan: none, its 7 orders) */
  tries?: number;
  /** fewer cutting cycles: sheets cut alike, run together in books; at most this many sheets more than the fewest found
   *  (a batch's files: 0, so never a sheet more; the day's plan: off) */
  cycles?: { extraSheets: number };
  /** each sheet cut along the board or turned before ripping, whichever leaves fewer sheets (14 Nov 2026: Cut Rite and
   *  OptiPlanning choose this sheet by sheet); a beam saw's batch only; a board with grain too, its grain turning with it */
  turn?: boolean;
  /** head cuts: a sheet may be cut across first and each part ripped on its own, where that fills it fuller (9 Dec 2026:
   *  Cut Rite does on small boards and took a sheet fewer); a beam saw's batch only */
  head?: boolean;
}
export const DEFAULT_NEST: NestConfig = { sheet: () => ({ length: 2440, width: 1220 }), saw: DEFAULT_SAW };
/** The store's settings: its sheet sizes, and the saw's (a given machine's, else the first beam saw's). */
export const nestConfig = (st: Pick<State, 'sheetSizes' | 'factories'>, m?: Machine | null, full = false): NestConfig => ({ sheet: (b) => sheetSizeOf(st, b), saw: sawOf(st, m), tries: full ? FULL_TRIES : 0, ...(full ? { cycles: { extraSheets: 0 }, turn: !m || m.type === 'beam-saw', head: !m || m.type === 'beam-saw' } : {}) });
/** a batch's tries: what the five-project comparison settled at (13 Nov 2026: 60 tries 230 sheets, 200 tries 228) */
export const FULL_TRIES = 200;

/** A day's load on a cutting machine, nested as that machine nests. */
export const loadConfig = (st: Pick<State, 'sheetSizes' | 'factories'>, l: { factory: string; machine: string }) =>
  nestConfig(st, st.factories.find((f) => f.id === l.factory)?.machines.find((m) => m.id === l.machine) ?? null);

export const sheetArea = (s: { length: number; width: number }) => s.length * s.width;

/** A point in a part's own frame (X along its length, Y along its width) as a point on the sheet. */
export function onSheet(p: Placed, x: number, y: number): [number, number] {
  return p.turned ? [p.x + (p.part.width - y), p.y + x] : [p.x + x, p.y + y];
}

interface Item { l: number; w: number; label: string; grain: boolean }
type Orient = { l: number; w: number; rot: boolean };
interface PRow { h: number; used: number; items: { o: Orient; label: string }[] }
interface PPiece { len: number; stack: number; rows: PRow[] }
interface PStrip { S: number; used: number; pieces: PPiece[] }

/** The format's 0.1 mm: positions are added up at it, so a 4.4 mm blade never drifts (445.79999...). */
const R = (x: number) => Math.round(x * 10) / 10;

/**
 * Strips first, the way a beam saw cuts (rip, crosscut, recut, and a fourth phase where the saw allows it): every part
 * goes where it wastes least among
 *   a row of parts its own height, cut along a recut row (phase 4),
 *   a new recut row in a piece already crosscut (phase 3, or 4 when it is shorter than the piece),
 *   a new piece crosscut from a strip already ripped,
 *   a new strip as wide as it (never narrower than the saw rips).
 * Then the strips go on sheets, widest first, each on the first sheet with room.
 */
export function buildStrips(items: Item[], L: number, W: number, k: number, minStrip: number, phases: number, orient: 'long' | 'wide' | 'any', order: 'w' | 'area' | 'l' | 'given', noise: (() => number) | null = null, weigh: [number, number] = [0.5, 0.6], flip: (() => number) | null = null) {
  const strips: PStrip[] = [], oversize: string[] = [];
  const orientsOf = (it: Item): Orient[] => {
    const all: Orient[] = [{ l: it.l, w: it.w, rot: false }];
    if (!it.grain && it.l !== it.w) all.push({ l: it.w, w: it.l, rot: true });
    const fit = all.filter((o) => o.l <= L && o.w <= W);
    if (orient === 'any' || fit.length < 2) return fit;
    return fit.filter((o) => (orient === 'long' ? o.l >= o.w : o.w >= o.l));
  };
  const key = (it: Item) => { const os = orientsOf(it); const o = os[0] ?? { l: it.l, w: it.w }; const w = orient === 'any' ? Math.min(...os.map((x) => x.w), o.w) : o.w; return order === 'w' ? [w, o.l] : order === 'area' ? [it.l * it.w, w] : [o.l, w]; };
  // a later try shakes the order a little (up to 8% of the key), to find a better fit than the plain order's
  // 'given': the parts in the order they come (a shuffled try)
  const sorted = order === 'given' ? items : items.map((it) => { const kk = key(it); return { it, k: noise ? [kk[0] * (1 + 0.08 * noise()), kk[1]] : kk }; }).sort((a, b) => b.k[0] - a.k[0] || b.k[1] - a.k[1]).map((x) => x.it);
  for (const it of sorted) {
    const os = orientsOf(it);
    if (!os.length) { oversize.push(`${it.label} ${it.l} x ${it.w}`); continue; }
    let done = false;
    // 1. a row of its own height with room along it
    if (phases >= 4) {
      outer: for (const st of strips) for (const pc of st.pieces) for (const rw of pc.rows) for (const o of os) {
        if (rw.h === o.w && rw.used + o.l <= pc.len + 1e-9) { rw.items.push({ o, label: it.label }); rw.used = R(rw.used + o.l + k); done = true; break outer; }
      }
    }
    if (done) continue;
    // 2. and 3. a new row in a piece, or a new piece in a strip: whichever leaves least waste
    let best: { waste: number; go: () => void } | null = null;
    for (const st of strips) {
      for (const pc of st.pieces) for (const o of os) {
        if (o.l > pc.len || (phases < 4 && o.l !== pc.len) || pc.stack + o.w > st.S + 1e-9) continue;
        const waste = (pc.len - o.l) * o.w * weigh[0];
        if (!best || waste < best.waste) best = { waste, go: () => { pc.rows.push({ h: o.w, used: R(o.l + k), items: [{ o, label: it.label }] }); pc.stack = R(pc.stack + o.w + k); } };
      }
      for (const o of os) {
        if (o.w > st.S || st.used + o.l > L + 1e-9) continue;
        const waste = (st.S - o.w) * o.l * (phases >= 3 ? weigh[1] : 1);
        if (!best || waste < best.waste) best = { waste, go: () => { st.pieces.push({ len: o.l, stack: R(o.w + k), rows: [{ h: o.w, used: R(o.l + k), items: [{ o, label: it.label }] }] }); st.used = R(st.used + o.l + k); } };
      }
    }
    if (best) { best.go(); continue; }
    // 4. a new strip: the narrowest way it lies (the long way along the sheet)
    // (`flip`: now and then the other way, so a strip can open as wide as a part stood on end, as Cut Rite opens some)
    const o = [...os].sort((a, b) => a.w - b.w)[(orient === 'wide' ? os.length - 1 : 0) ^ (flip && os.length > 1 && flip() < 0.5 ? os.length - 1 : 0)];
    strips.push({ S: Math.max(o.w, minStrip), used: R(o.l + k), pieces: [{ len: o.l, stack: R(o.w + k), rows: [{ h: o.w, used: R(o.l + k), items: [{ o, label: it.label }] }] }] });
  }
  return { sheets: stripsOnSheets(strips, W, k), oversize };
}

/**
 * Strips filled as a knapsack (9 Dec 2026: OptiPlanning filled two 495 mm strips with 445 + 445 + 455 + 565 and
 * 455 + 455 + 455 + 545, each 1,910 mm; widest first fills one with 565 + 545 + 455 and leaves 374 mm no part fits).
 * For each strip width the parts allow, the set of parts that fills the strip's length most (0/1 knapsack in 0.1 mm,
 * each part laid the way that uses least length within the width); the strip filled fullest is kept (`mode` 'full'), or
 * the one holding the most (`mode` 'most'), and the rest goes round again. A piece holds one part, or (tried too) parts
 * as long as it stacked across the strip (Cut Rite's 713 mm piece with a 329 and a 199 part, 9 Dec 2026); with four
 * phases a shorter part may stack under a longer one, its end recut.
 */
type Col = { len: number; parts: { it: Item; o: Orient }[] };
export function knapStrips(items: Item[], L: number, W: number, k: number, minStrip: number, mode: 'full' | 'most' = 'full', phases = 4, look = 0, judge?: (sh: { used: number; strips: PStrip[] }) => number) {
  const oversize: string[] = [];
  const ways = (it: Item): Orient[] => [{ l: it.l, w: it.w, rot: false }, ...(!it.grain && it.l !== it.w ? [{ l: it.w, w: it.l, rot: true }] : [])].filter((o) => o.l <= L && o.w <= W);
  const all = items.filter((it) => (ways(it).length ? true : (oversize.push(`${it.label} ${it.l} x ${it.w}`), false)));
  // in the format's 0.1 mm (9 Dec 2026: in whole mm two 327 mm parts, 662.8 with their blades, missed a 658.4 mm head
  // section by the rounding; OptiPlanning filled it exactly)
  const C = Math.floor((L + k) * 10 + 1e-6), wtOf = (len: number) => Math.ceil((len + k) * 10 - 1e-6);
  // the best strip at each width (singles and stacked), best first
  const picks = (rest: Item[]) => {
    const out: { score: number; S: number; take: Col[] }[] = [];
    const widths = [...new Set(rest.flatMap((it) => ways(it).map((o) => Math.max(o.w, minStrip))))].filter((S) => S <= W);
    for (const S of widths) {
      const cand = rest.map((it) => ({ it, o: ways(it).filter((o) => o.w <= S).sort((a, b) => a.l - b.l)[0] })).filter((x) => x.o);
      // columns: each part alone, or the longest left with what stacks under it (largest that fits first)
      const stacked: Col[] = [], free = [...cand].sort((a, b) => b.o.l - a.o.l || b.o.w - a.o.w);
      while (free.length) {
        const head = free.shift()!, col: Col = { len: head.o.l, parts: [head] };
        let h = head.o.w;
        for (;;) {
          const i = free.map((x, j) => [x, j] as const).filter(([x]) => (phases >= 4 ? x.o.l <= col.len : x.o.l === col.len) && h + k + x.o.w <= S + 1e-9).sort((a, b) => b[0].o.w * b[0].o.l - a[0].o.w * a[0].o.l)[0]?.[1];
          if (i == null) break;
          const [x] = free.splice(i, 1); col.parts.push(x); h = R(h + k + x.o.w);
        }
        stacked.push(col);
      }
      type Pick = { score: number; S: number; take: Col[] };
      let best: Pick | null = null, alt: Pick | null = null;
      const area = (c: Col) => c.parts.reduce((a, x) => a + x.o.l * x.o.w, 0);
      const fill = (cols: Col[]): Pick | null => {
        // only the lengths the columns can add up to (few, as parts repeat), each with the most area that reaches it
        type Node = { col: Col; prev: Node | null };
        const states = new Map<number, { v: number; node: Node | null }>([[0, { v: 0, node: null }]]);
        for (const col of cols) {
          const wt = wtOf(col.len), v = area(col);
          for (const [c, st] of [...states]) {
            const nc = c + wt, cur = states.get(nc);
            if (nc <= C && (!cur || st.v + v > cur.v + 1e-6)) states.set(nc, { v: st.v + v, node: { col, prev: st.node } });
          }
        }
        let top = { v: 0, node: null as Node | null };
        for (const st of states.values()) if (st.v > top.v + 1e-6) top = st;
        const take: Col[] = [];
        for (let n = top.node; n; n = n.prev) take.push(n.col);
        return take.length ? { score: mode === 'full' ? top.v / (S * L) + top.v * 1e-12 : top.v, S, take: take.reverse() } : null;
      };
      for (const cols of [cand.map((x) => ({ len: x.o.l, parts: [x] })), stacked]) {
        const f = fill(cols);
        if (!f) continue;
        if (!best || f.score > best.score) best = f;
        // and the best without that strip's largest piece, which another strip may need more (look-ahead only)
        if (look) { const big = f.take.reduce((a, x) => (area(x) > area(a) ? x : a)), g = fill(cols.filter((x) => x !== big)); if (g && (!alt || g.score > alt.score)) alt = g; }
      }
      if (best) out.push(best);
      if (alt) out.push(alt);
    }
    return out.sort((a, b) => b.score - a.score);
  };
  const stripOf = (p: { S: number; take: Col[] }): PStrip => {
    let used = 0;
    const pieces: PPiece[] = p.take.map((c) => {
      used = R(used + c.len + k);
      return { len: c.len, stack: R(c.parts.reduce((a, x) => a + x.o.w + k, 0)), rows: c.parts.map(({ it, o }) => ({ h: o.w, used: R(o.l + k), items: [{ o, label: it.label }] })) };
    });
    return { S: p.S, used, pieces };
  };
  const without = (rest: Item[], p: { take: Col[] }) => { const gone = new Set(p.take.flatMap((c) => c.parts.map((x) => x.it.label))); return rest.filter((x) => !gone.has(x.label)); };
  const greedy = (rest: Item[]): PStrip[] => { const out: PStrip[] = []; while (rest.length) { const p = picks(rest)[0]; if (!p) break; out.push(stripOf(p)); rest = without(rest, p); } return out; };
  // `look`: the first strips chosen among the best four each, finished greedily, the fullest sheet (by `judge`) kept.
  // Not used by the nest yet (9 Dec 2026): judged by a whole head-cut sheet it finds Cut Rite's ply sheet's first part,
  // but at every candidate cut it takes about 12 s a sheet
  const worth = (ss: PStrip[]) => Math.max(...stripsOnSheets(ss, W, k).map((sh) => (judge ? judge(sh) : areaOf(sh))));
  const run = (rest: Item[], depth: number): PStrip[] => {
    if (depth >= look) return greedy(rest);
    let best: PStrip[] | null = null, bv = -1;
    for (const p of picks(rest).slice(0, 4)) {
      const ss = [stripOf(p), ...run(without(rest, p), depth + 1)], v = worth(ss);
      if (v > bv) { bv = v; best = ss; }
    }
    return best ?? [];
  };
  return { sheets: stripsOnSheets(run(all, 0), W, k), oversize };
}

/** The strips on sheets, one sheet at a time: the widest strip left, then the set of the others that fills the sheet's
 *  width most closely (subset sum, in 0.1 mm), so each sheet is as full as its strips allow. */
function stripsOnSheets(strips: PStrip[], W: number, k: number) {
  const left = [...strips].sort((a, b) => b.S - a.S || b.used - a.used);
  const sheets: { used: number; strips: PStrip[] }[] = [];
  while (left.length) {
    const first = left.shift()!, room = Math.round((W - first.S) * 10);
    // each strip after the first takes its width and a kerf before it
    const cost = left.map((x) => Math.round((x.S + k) * 10));
    const best = new Int32Array(room + 1).fill(-1); best[0] = -2; // best[c]: the last strip that reached width c
    const from = new Int32Array(room + 1).fill(-1);
    for (let i = 0; i < left.length; i++) {
      const c = cost[i];
      for (let w = room; w >= c; w--) if (best[w] === -1 && best[w - c] !== -1 && from[w - c] !== i) { best[w] = i; from[w] = w - c; }
    }
    let w = room; while (w > 0 && best[w] === -1) w--;
    const take = new Set<number>();
    while (w > 0) { take.add(best[w]); w = from[w]; }
    const chosen = [first, ...left.filter((_, i) => take.has(i))];
    for (let i = left.length - 1; i >= 0; i--) if (take.has(i)) left.splice(i, 1);
    sheets.push({ used: R(chosen.reduce((a, x) => a + x.S + k, 0)), strips: chosen });
  }
  return sheets;
}

/** a sheet as nested: `turn`, the board turned before ripping (its strips run across the board as stocked) */
type PSheet = { used: number; strips: PStrip[]; turn?: boolean; head?: { u1: number; strips: PStrip[] } };
/** a head-cut sheet's strips: `strips` the first part's (as long as `head.u1`), `head.strips` the part beyond the cut */
const stripsAll = (sh: PSheet) => (sh.head ? [...sh.strips, ...sh.head.strips] : sh.strips);
const sizeKey = (it: Item) => `${it.l}x${it.w}${it.grain ? 'g' : ''}`;
/** A sheet's shape: its strips, pieces, rows and the size and lie of each part; sheets of one shape are cut alike. */
const shapeKey = (sh: PSheet, size: Map<string, string>) => (sh.turn ? 'T|' : '') + (sh.head ? `H${sh.head.u1}:${sh.strips.length}|` : '') + stripsAll(sh).map((st) => `${st.S}:${st.pieces.map((pc) => `${pc.len}[${pc.rows.map((r) => `${r.h}(${r.items.map((x) => `${size.get(x.label)}${x.o.rot ? 'r' : ''}`).join(',')})`).join(';')}]`).join(',')}`).join('/');
/** Cutting cycles: sheets cut alike run as one pattern, cut in books of `book` sheets. */
export function cyclesOf(sheets: PSheet[], size: Map<string, string>, book: number) {
  const runs = new Map<string, number>();
  for (const sh of sheets) { const k = shapeKey(sh, size); runs.set(k, (runs.get(k) ?? 0) + 1); }
  return { patterns: runs.size, cycles: [...runs.values()].reduce((a, n) => a + Math.ceil(n / book), 0) };
}

/**
 * Fewer cutting cycles (PD, 13 Nov 2026: "pick up the cutting cycles"): the saw cuts sheets of one pattern together, in
 * books, so a sheet repeated is cut in a fraction of the time. Pattern by pattern, as the saw software does: nest what is
 * left, take the sheet that repeats most among those nearly as full as the fullest (within `slack` of its yield), and cut
 * it as many times as the parts allow; then the next. Kept only if it takes no more than `maxSheets` sheets and fewer
 * cycles than the nest it starts from.
 */
function fewerCycles(items: Item[], base: PSheet[], L: number, W: number, k: number, minStrip: number, phases: number, book: number, maxSheets: number, turn = false, orders = ORDERS.slice(0, 4), slacks = [0, 0.02, 0.05, 0.1, 0.2, 0.35, 0.6]): PSheet[] | null {
  const size = new Map(items.map((it) => [it.label, sizeKey(it)]));
  let best: PSheet[] | null = null, bestC = cyclesOf(base, size, book).cycles;
  for (const slack of slacks) {
    const pool = new Map<string, Item[]>();
    for (const it of items) pool.set(sizeKey(it), [...(pool.get(sizeKey(it)) ?? []), it]);
    const out: PSheet[] = [];
    let left = items.length, guard = 0;
    while (left && guard++ < 1000) {
      const rest = [...pool.values()].flat();
      const cands: { sh: PSheet; y: number; k: number }[] = [];
      for (const t of turn ? [false, true] : [false]) for (const [orient, order] of orders) {
        for (const s0 of buildStrips(inFrame(rest, t), t ? W : L, t ? L : W, k, minStrip, phases, orient, order).sheets) {
          const sh: PSheet = { ...s0, turn: t };
          const cnt = new Map<string, number>(); let area = 0;
          for (const st of sh.strips) for (const pc of st.pieces) for (const r of pc.rows) for (const x of r.items) { cnt.set(size.get(x.label)!, (cnt.get(size.get(x.label)!) ?? 0) + 1); area += x.o.l * x.o.w; }
          cands.push({ sh, y: area / (L * W), k: Math.min(...[...cnt].map(([key, n]) => Math.floor(pool.get(key)!.length / n))) });
        }
      }
      if (!cands.length) break;
      const top = Math.max(...cands.map((c) => c.y));
      const c = cands.filter((x) => x.y >= top - slack).sort((a, b) => b.k - a.k || b.y - a.y)[0];
      for (let copy = 0; copy < Math.max(1, c.k); copy++) {
        const clone: PSheet = { used: c.sh.used, turn: c.sh.turn, strips: c.sh.strips.map((st) => ({ S: st.S, used: st.used, pieces: st.pieces.map((pc) => ({ len: pc.len, stack: pc.stack, rows: pc.rows.map((r) => ({ h: r.h, used: r.used, items: r.items.map((x) => { const it = pool.get(size.get(x.label)!)!.pop()!; left--; return { o: x.o, label: it.label }; }) })) })) })) };
        out.push(clone);
      }
      for (const [key, v] of pool) if (!v.length) pool.delete(key);
    }
    if (left || out.length > maxSheets) continue;
    const cc = cyclesOf(out, size, book).cycles;
    if (cc < bestC || (cc === bestC && best && out.length < best.length)) { best = out; bestC = cc; }
  }
  return best;
}

/** the parts as a turned board sees them: the board turns with its grain, so a part with grain lies across the turned
 *  frame (its length along the stocked length, which is the turned frame's width); one with no grain is free either way */
const inFrame = (items: Item[], t: boolean) => (t ? items.map((x) => (x.grain ? { ...x, l: x.w, w: x.l } : x)) : items);

const areaOf = (sh: PSheet) => stripsAll(sh).reduce((a, st) => a + st.pieces.reduce((b, pc) => b + pc.rows.reduce((c, r) => c + r.items.reduce((d, x) => d + x.o.l * x.o.w, 0), 0), 0), 0);
const labelsOf = (sh: PSheet) => stripsAll(sh).flatMap((st) => st.pieces.flatMap((pc) => pc.rows.flatMap((r) => r.items.map((x) => x.label))));

/**
 * Each sheet cut along the board or turned before ripping, as Cut Rite and OptiPlanning choose sheet by sheet (14 Nov
 * 2026: on five real projects Cut Rite turned 104 of its 225 sheets; ours ripped every one along and took 228). Sheet
 * by sheet: whatever is left nested whole, on the board as stocked and turned, is one answer; then the fullest sheet any
 * of those nests made is kept, and the rest goes round again. The fewest sheets found, under `limit`, wins, then the
 * emptiest last sheet. `turn` false: along only (a repack of a few sheets).
 */
function packMixed(items: Item[], L: number, W: number, k: number, minStrip: number, phases: number, limit: number, turn: boolean, orders = ORDERS, head = false): PSheet[] | null {
  let best: PSheet[] | null = null;
  const last = (ss: PSheet[]) => Math.min(...ss.map(areaOf));
  const consider = (ss: PSheet[]) => { if (ss.length < limit && (!best || ss.length < best.length || (ss.length === best.length && last(ss) < last(best)))) best = ss; };
  let rest = [...items];
  const pre: PSheet[] = [];
  while (rest.length && pre.length < limit - 1) {
    let whole: PSheet[] | null = null, fullest: PSheet | null = null, fa = -1;
    for (const t of turn ? [false, true] : [false]) for (const [orient, order] of orders) {
      const r = buildStrips(inFrame(rest, t), t ? W : L, t ? L : W, k, minStrip, phases, orient, order);
      if (r.oversize.length) continue;
      const ss = r.sheets.map((x) => ({ ...x, turn: t }));
      if (!whole || ss.length < whole.length || (ss.length === whole.length && last(ss) < last(whole))) whole = ss;
      for (const sh of ss) { const a = areaOf(sh); if (a > fa) { fa = a; fullest = sh; } }
    }
    // the strips filled as a knapsack too, on a board's last parts
    if (rest.length <= SHAKE_FEW) for (const t of turn ? [false, true] : [false]) for (const mode of ['full', 'most'] as const) {
      const r = knapStrips(inFrame(rest, t), t ? W : L, t ? L : W, k, minStrip, mode, phases);
      if (r.oversize.length) continue;
      const ss = r.sheets.map((x) => ({ ...x, turn: t }));
      if (!whole || ss.length < whole.length || (ss.length === whole.length && last(ss) < last(whole))) whole = ss;
      for (const sh of ss) { const a = areaOf(sh); if (a > fa) { fa = a; fullest = sh; } }
    }
    if (!whole || !fullest) break;
    consider([...pre, ...whole]);
    // a sheet cut across first, where that fills it fuller than any sheet ripped whole: on a board's last parts, where one
    // sheet more or less is decided (searched at every sheet of a large board it takes minutes)
    if (head && rest.length <= SHAKE_HEAD) { const h = headSheet(rest, L, W, k, minStrip, phases, orders.slice(0, 2)); if (h && areaOf(h) > fa + 1) { fullest = h; fa = areaOf(h); } }
    pre.push(fullest);
    const gone = new Set(labelsOf(fullest));
    rest = rest.filter((x) => !gone.has(x.label));
  }
  if (!rest.length) consider(pre);
  return best;
}

/**
 * One sheet with a head cut, the fullest found (9 Dec 2026: Cut Rite cut a ply sheet across at 1443 mm and ripped each
 * part on its own, taking one sheet where ours took two). The first part, `u1` long, is nested from what is left and its
 * fullest sheet kept; the part beyond the cut, the rest of the length less a blade, is nested from what is left after it.
 * Where the cut falls is tried at the parts' own lengths, twice a length, and the lengths the strips of a plain nest use.
 */
export function headSheet(rest: Item[], L: number, W: number, k: number, minStrip: number, phases: number, orders: typeof ORDERS, most = 24, also: number[] = [], pool?: PSheet[], quick = false): PSheet | null {
  const fullest = (ss: { used: number; strips: PStrip[] }[]) => ss.reduce<{ used: number; strips: PStrip[] } | null>((b, x) => (!b || areaOf(x) > areaOf(b) ? x : b), null);
  const weight = new Map<number, number>();
  // a length tried as either part: the first part that long, or the part beyond the cut that long
  const add = (u: number, wt: number) => { for (const v of [R(u), R(L - u - k)]) if (v >= 50 && L - v - k >= 50) weight.set(v, (weight.get(v) ?? 0) + wt); };
  // one to five of a part side by side (OptiPlanning stood three 153 mm parts on end before its head cut, 9 Dec 2026)
  const side = (d: number, a: number) => { for (let n = 1; n <= 5 && n * d + (n - 1) * k < L; n++) add(n * d + (n - 1) * k, a / n); };
  for (const it of rest) { side(it.l, it.l * it.w); if (!it.grain) side(it.w, it.l * it.w); }
  // where a plain nest's pieces end along its strips, laid the long way and the wide way
  for (const [orient, order] of [orders[0], ['wide', 'w']] as typeof ORDERS) for (const st of buildStrips(rest, L, W, k, minStrip, phases, orient, order).sheets.flatMap((x) => x.strips)) {
    let at = 0;
    for (const pc of st.pieces) { at = R(at + pc.len + k); add(at - k, pc.len * st.S); }
  }
  // every length when few parts are left (a board's last sheets, where one sheet or two is decided), else the likeliest
  // (`quick`: the likeliest only, unshaken, for a search that asks it many times)
  const cands = [...also, ...[...weight].sort((a, b) => b[1] - a[1]).slice(0, rest.length <= SHAKE_HEAD && !quick ? 120 : most).map(([u]) => u)];
  let best: PSheet | null = null, ba = -1;
  const keep = (s1: { strips: PStrip[]; used: number }, s2: { strips: PStrip[] }, u1: number) => {
    const sh: PSheet = { used: s1.used, strips: s1.strips, head: { u1, strips: s2.strips } }, a = areaOf(sh);
    pool?.push(sh);
    if (a > ba) { ba = a; best = sh; }
  };
  // either part filled first (a few of its sheets each, not only the fullest: the fullest can take what only the other
  // part has room for), the other from what is left
  const byArea = (ss: { used: number; strips: PStrip[] }[]) => [...ss].sort((a, b) => areaOf(b) - areaOf(a)).slice(0, 3);
  const at = (u1: number, shake: boolean) => {
    for (const firstIsOne of [true, false]) {
      const ua = firstIsOne ? u1 : R(L - u1 - k), ub = firstIsOne ? R(L - u1 - k) : u1;
      const tries: [Item[], 'long' | 'wide' | 'any', 'w' | 'area' | 'l' | 'given', (() => number) | null][] = orders.map(([o, r]) => [rest, o, r, null]);
      // the last parts of a board: new strips opened either way and, every other try, the parts shuffled (widest first
      // never stacks two short parts beside one stood on end); shaken from a fixed seed, so the same parts cut the same way
      if (shake) for (let t = 0; t < 16; t++) { const rnd = seeded(Math.round(u1 * 10) * 31 + t * 7 + (firstIsOne ? 1 : 0) + rest.length * 7919); tries.push([t % 2 ? shuffled(rest, rnd) : rest, 'any', t % 2 ? 'given' : 'w', rnd]); }
      for (const [items, orient, order, rnd] of tries) for (const sa of byArea(buildStrips(items, ua, W, k, minStrip, phases, orient, order, null, undefined, rnd).sheets)) {
        const gone = new Set(labelsOf(sa)), rest2 = rest.filter((x) => !gone.has(x.label));
        if (!rest2.length) continue;
        const sb = fullest(buildStrips(rnd && order === 'given' ? shuffled(rest2, rnd) : rest2, ub, W, k, minStrip, phases, orient, order, null, undefined, rnd).sheets);
        if (sb) firstIsOne ? keep(sa, sb, u1) : keep(sb, sa, u1);
      }
      // the part beyond, from what the first left: the fullest of the knapsack's and the plain long way's
      const beyond = (sa: { used: number; strips: PStrip[] }) => {
        const gone = new Set(labelsOf(sa)), rest2 = rest.filter((x) => !gone.has(x.label));
        return rest2.length ? fullest([...knapStrips(rest2, ub, W, k, minStrip, 'full', phases).sheets, ...buildStrips(rest2, ub, W, k, minStrip, phases, 'long', 'w').sheets]) : null;
      };
      if (shake || (quick && rest.length <= SHAKE_FEW)) for (const sa of byArea(knapStrips(rest, ua, W, k, minStrip, 'full', phases).sheets)) {
        const sb = beyond(sa);
        if (sb) firstIsOne ? keep(sa, sb, u1) : keep(sb, sa, u1);
      }
    }
  };
  const shake = rest.length <= SHAKE_FEW && !quick;
  for (const u1 of cands) at(u1, shake);
  // then the cut moved to where the best sheet's strips end, either side, so the other part has the room it was short of
  const tried = new Set(cands);
  for (let round = 0; round < (quick ? 1 : 4) && best; round++) {
    const b: PSheet = best, len = (ss: PStrip[]) => Math.max(0, ...ss.map((x) => R(x.used - k)));
    const next = [len(b.strips), R(L - len(b.head!.strips) - k)].filter((u) => u >= 50 && L - u - k >= 50 && !tried.has(u));
    if (!next.length) break;
    const before = ba;
    for (const u of next) { tried.add(u); at(u, !quick); }
    if (ba <= before) break;
  }
  return best;
}
const shuffled = <T,>(xs: T[], rnd: () => number) => { const a = [...xs]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
/** head cuts are searched when this many parts or fewer are left on a board */
const SHAKE_HEAD = 60;
/** and opens its strips either way, the parts shuffled, when this many or fewer are left */
const SHAKE_FEW = 25;

/**
 * The fullest one sheet the nest's ways make of the parts given: ripped whole along or turned, filled as a knapsack, and
 * (`head`) cut across first at the likeliest lengths. What it leaves off is what would need another sheet.
 */
function fullestOne(items: Item[], L: number, W: number, k: number, minStrip: number, phases: number, turn: boolean, head: boolean, quick = true): { sh: PSheet | null; area: number } {
  let sh: PSheet | null = null, area = -1;
  const take = (x: PSheet) => { const a = areaOf(x); if (a > area + 1e-6) { area = a; sh = x; } };
  for (const t of turn ? [false, true] : [false]) {
    for (const [orient, order] of ORDERS) { const r = buildStrips(inFrame(items, t), t ? W : L, t ? L : W, k, minStrip, phases, orient, order); for (const x of r.sheets) take({ ...x, turn: t }); }
    for (const mode of ['full', 'most'] as const) for (const x of knapStrips(inFrame(items, t), t ? W : L, t ? L : W, k, minStrip, mode, phases).sheets) take({ ...x, turn: t });
  }
  const total = items.reduce((a, x) => a + x.l * x.w, 0);
  if (head && area < total - 1e-6) { const h = headSheet(items, L, W, k, minStrip, phases, ORDERS.slice(0, 2), PAIR_HEAD_CUTS, [], undefined, quick); if (h) take(h); }
  return { sh, area: Math.max(0, area) };
}

/**
 * The parts of a board's three emptiest sheets on two, planned together (10 Dec 2026: OptiPlanning put a board's 31
 * prelam parts on two sheets, its head-cut sheet taking the awkward parts (skirtings, shelves, the narrow fronts) and its
 * other sheet the parts that repeat; filled one at a time, fullest first, ours left five parts for a third sheet. Of 176
 * first sheets our ways made, none left parts that went on one sheet). The parts split in two, the fullest sheet first;
 * then, move by move, one part moved across or two swapped (by size: parts alike are one), whichever most cuts what
 * neither sheet holds, until both sheets hold all their parts or no move helps.
 */
function pairSheets(items: Item[], L: number, W: number, k: number, minStrip: number, phases: number, turn: boolean, head: boolean): PSheet[] | null {
  const areaIt = (x: Item) => x.l * x.w, sum = (xs: Item[]) => xs.reduce((a, x) => a + areaIt(x), 0);
  if (sum(items) > 2 * L * W) return null;
  // a set's fullest sheet and what it leaves off: quickly, and (`full`) with the whole head cut search, which the quick one
  // can miss (it takes about a second a set, so only where the quick search stalls)
  const memo = new Map<string, { sh: PSheet | null; over: number }>();
  const fit = (xs: Item[], full = false) => {
    const key = (full ? 'F|' : '') + xs.map(sizeKey).sort().join(',');
    let f = memo.get(key);
    if (!f) {
      let r = fullestOne(xs, L, W, k, minStrip, phases, turn, head);
      if (full && head && sum(xs) - r.area > 1e-6) { const r2 = fullestOne(xs, L, W, k, minStrip, phases, turn, head, false); if (r2.area > r.area) r = r2; }
      f = { sh: r.sh, over: Math.max(0, sum(xs) - r.area) }; memo.set(key, f);
    }
    return f;
  };
  const start = fullestOne(items, L, W, k, minStrip, phases, turn, head).sh;
  if (!start) return null;
  const inA = new Set(labelsOf(start));
  let A = items.filter((x) => inA.has(x.label)), B = items.filter((x) => !inA.has(x.label)), full = false;
  const score = (a: Item[], b: Item[], fl = full) => fit(a, fl).over + fit(b, fl).over;
  let now = score(A, B);
  // one part of each size: parts alike are the same move
  const kinds = (xs: Item[]) => [...new Map(xs.map((x) => [sizeKey(x), x])).values()];
  for (let round = 0; round < PAIR_ROUNDS && now > 1e-6; round++) {
    const moves: { a: Item[]; b: Item[]; s: number }[] = [];
    const add = (a: Item[], b: Item[]) => { if (sum(a) <= L * W && sum(b) <= L * W) moves.push({ a, b, s: score(a, b, false) }); };
    for (const x of kinds(A)) add(A.filter((y) => y !== x), [...B, x]);
    for (const x of kinds(B)) add([...A, x], B.filter((y) => y !== x));
    for (const x of kinds(A)) for (const y of kinds(B)) if (sizeKey(x) !== sizeKey(y)) add([...A.filter((z) => z !== x), y], [...B.filter((z) => z !== y), x]);
    moves.sort((p, q) => p.s - q.s);
    let best = moves[0] && moves[0].s < now - 1 ? moves[0] : null;
    if (!best && !full) {
      // the quick search has stalled: the split as it stands and its likeliest moves checked with the full search
      full = true;
      now = score(A, B, true);
      if (now <= 1e-6) break;
      for (const m of moves.slice(0, PAIR_FULL)) { const s = score(m.a, m.b, true); if (s < now - 1 && (!best || s < best.s)) best = { ...m, s }; }
    }
    if (!best) break;
    A = best.a; B = best.b; now = best.s;
  }
  if (now > 1e-6) return null;
  // the sheets as laid for their sizes, given back the parts' own labels
  const relabel = (sh: PSheet, xs: Item[]): PSheet => {
    const pool = new Map<string, string[]>();
    for (const x of xs) pool.set(sizeKey(x), [...(pool.get(sizeKey(x)) ?? []), x.label]);
    const size = new Map(items.map((x) => [x.label, sizeKey(x)]));
    const fix = (ss: PStrip[]) => ss.map((st) => ({ ...st, pieces: st.pieces.map((pc) => ({ ...pc, rows: pc.rows.map((r) => ({ ...r, items: r.items.map((it) => ({ o: it.o, label: pool.get(size.get(it.label)!)!.pop()! })) })) })) }));
    return { ...sh, strips: fix(sh.strips), ...(sh.head ? { head: { u1: sh.head.u1, strips: fix(sh.head.strips) } } : {}) };
  };
  const sa = fit(A, full).sh, sb = fit(B, full).sh;
  return sa && sb ? [relabel(sa, A), relabel(sb, B)] : null;
}
/** the most moves `pairSheets` makes */
const PAIR_ROUNDS = 8;
/** the likeliest moves checked with the full head cut search once the quick search stalls */
const PAIR_FULL = 10;
/** head cut lengths a quick head search tries */
const PAIR_HEAD_CUTS = 24;

/** the most parts three sheets may hold for them to be planned onto two together */
const PAIR_FEW = 40;
/** and the fullest two sheets they may make, as a share of the two (10 Dec 2026: OptiPlanning's pair was 93.0%; three
 *  sheets of 95.7% and 98.2% took the search 201 s and 18 s and found none) */
const PAIR_FILL = 0.94;

/** the boards this many parts or fewer are packed sheet by sheet whole; a larger board has its emptiest sheets repacked */
const MIXED_WHOLE = 400;

/** A strip as the saw cuts it, in sheet millimetres: ripped at y, `width` wide; its pieces crosscut along it, each cut
 *  into recut rows, each row into parts. `parts` lists them all, left to right. */
export interface CutRow { y: number; h: number; parts: Placed[] }
export interface CutPiece { x: number; len: number; rows: CutRow[] }
export interface CutStrip { y: number; width: number; pieces: CutPiece[]; parts: Placed[]; /** in the part beyond the head cut */ head?: boolean }

/** a seeded random, 0 to 1 */
function seeded(seed: number) { return () => { seed |= 0; seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
/** how much a recut row's waste and a strip's waste beside a piece count against a placement: tried in turn */
const WEIGHS: [number, number][] = [[0.5, 0.6], [0.2, 0.3], [1, 1], [0.3, 0.9], [0.8, 0.4]];
const ORDERS: ['long' | 'wide' | 'any', 'w' | 'area' | 'l'][] = [['long', 'w'], ['any', 'w'], ['wide', 'w'], ['long', 'area'], ['any', 'area'], ['long', 'l'], ['any', 'l']];
/** a larger board's orders, sheet by sheet: fewer, so its run stays in seconds */
const BIG_ORDERS = ORDERS.slice(0, 3);

/** Nest parts board by board, trying several orders and keeping the one with fewest sheets (then the emptiest last sheet,
 *  the biggest offcut). Sheet ids run in order from `first`. */
export function nestParts(parts: Part[], first = 1, cfg: NestConfig = DEFAULT_NEST): { sheets: Sheet[]; oversize: Part[] } {
  const byBoard = new Map<string, Part[]>();
  for (const p of parts) byBoard.set(p.board, [...(byBoard.get(p.board) ?? []), p]);
  const sheets: Sheet[] = [], oversize: Part[] = [];
  const { kerf_mm: kerf, trim_mm: trim, min_strip_mm: minStrip } = cfg.saw, phases = cfg.saw.phases ?? 4;
  let n = first;
  for (const board of [...byBoard.keys()].sort()) {
    const ps = byBoard.get(board)!, by = new Map(ps.map((p) => [p.id, p]));
    const { length, width } = cfg.sheet(board), L = length - 2 * trim, W = width - 2 * trim;
    // grain across the panel: nest it turned, so its grain still runs along the sheet
    const items = ps.map((p) => p.grain === 'width' ? { l: p.width, w: p.length, label: p.id, grain: true } : { l: p.length, w: p.width, label: p.id, grain: p.grain === 'length' });
    let pick: ReturnType<typeof buildStrips> | null = null, score = Infinity;
    const tryIt = (orient: 'long' | 'wide' | 'any', order: 'w' | 'area' | 'l', noise: (() => number) | null, weigh?: [number, number]) => {
      const r = buildStrips(items, L, W, kerf, minStrip, phases, orient, order, noise, weigh);
      const last = r.sheets.length ? Math.min(...r.sheets.map((x) => x.used)) : 0;
      const sc = r.sheets.length * 1e6 + last;
      if (sc < score) { score = sc; pick = r; }
    };
    for (const [orient, order] of ORDERS) tryIt(orient, order, null);
    // more tries, the order shaken from a fixed seed (the same parts always nest the same way), while they can still help:
    // not for a board on one sheet, nor once the sheets reach what the parts' area needs
    const need = Math.ceil(items.reduce((a, x) => a + x.l * x.w, 0) / (L * W));
    const rnd = seeded(board.length * 7919 + items.length);
    for (let t = 0; t < (cfg.tries ?? 0) && Math.floor(score / 1e6) > Math.max(1, need); t++) { const [orient, order] = ORDERS[t % ORDERS.length]; tryIt(orient, order, rnd, WEIGHS[Math.floor(t / ORDERS.length) % WEIGHS.length]); }
    for (const b of pick!.oversize) oversize.push(by.get(b.split(' ')[0])!);
    let chosen: PSheet[] = pick!.sheets;
    const gone0 = new Set(pick!.oversize.map((b) => b.split(' ')[0])), cut = items.filter((x) => !gone0.has(x.label));
    // each sheet along or turned, then the emptiest few sheets repacked onto one fewer. A board with grain turns too: the
    // board turns with its grain, so every part keeps its grain along the stocked length (9 Dec 2026: Cut Rite turned 8 of
    // 19 sheets of a grained prelam and took a sheet fewer than ours)
    const turn = !!cfg.turn && L !== W, head = !!cfg.head;
    if ((cfg.tries ?? 0) > 0 && chosen.length > Math.max(1, need)) {
      if (turn || head) { const m = packMixed(cut, L, W, kerf, minStrip, phases, chosen.length, turn, cut.length <= MIXED_WHOLE ? ORDERS : BIG_ORDERS, head); if (m) chosen = m; }
      for (let again = true; again && chosen.length > Math.max(1, need);) {
        again = false;
        const byFill = [...chosen].sort((a, b) => areaOf(a) - areaOf(b));
        for (let m = 2; m <= Math.min(6, chosen.length) && !again; m++) {
          const few = byFill.slice(0, m), labels = new Set(few.flatMap(labelsOf));
          const mine = cut.filter((x) => labels.has(x.label));
          let r = packMixed(mine, L, W, kerf, minStrip, phases, m, turn, ORDERS, head);
          // three sheets onto two planned together, where two could hold them (searched nearer full it takes minutes and finds none)
          if (!r && m === 3 && mine.length <= PAIR_FEW && mine.reduce((q, x) => q + x.l * x.w, 0) <= PAIR_FILL * 2 * L * W) r = pairSheets(mine, L, W, kerf, minStrip, phases, turn, head);
          if (r) { chosen = [...chosen.filter((x) => !few.includes(x)), ...r]; again = true; }
        }
      }
    }
    if (cfg.cycles && chosen.length >= 2) {
      const book = Math.max(1, Math.floor(cfg.saw.book_mm / ps[0].thickness + 1e-9)), gone = new Set(pick!.oversize.map((b) => b.split(' ')[0]));
      const fewer = fewerCycles(items.filter((x) => !gone.has(x.label)), chosen, L, W, kerf, minStrip, phases, book, chosen.length + cfg.cycles.extraSheets,
        // turned patterns too where the nest turns a sheet or the board is small; a large board tries half the orders each
        // way, so it takes no longer than along alone
        turn && cut.length <= MIXED_WHOLE);
      if (fewer) chosen = fewer;
    }
    for (const sh of chosen) {
      const placed: Placed[] = [], strips: CutStrip[] = [];
      // a head cut at X = trim + u1 + blade: the first part's strips from the trim, the next part's from the cut itself
      const hx = sh.head ? R(trim + sh.head.u1 + kerf) : 0;
      const sections: [PStrip[], boolean][] = sh.head ? [[sh.strips, false], [sh.head.strips, true]] : [[sh.strips, false]];
      for (const [secStrips, beyond] of sections) {
      let y = trim;
      for (const st of secStrips) {
        const cs: CutStrip = { y: R(y), width: st.S, pieces: [], parts: [], ...(beyond ? { head: true } : {}) };
        let x = beyond ? hx : trim;
        for (const pc of st.pieces) {
          const cp: CutPiece = { x: R(x), len: pc.len, rows: [] };
          let ry = y;
          for (const rw of pc.rows) {
            const cr: CutRow = { y: R(ry), h: rw.h, parts: [] };
            let px = x;
            for (const { o, label } of rw.items) {
              const part = by.get(label)!;
              // turned: its own length across the sheet as cut (o is the frame's lie, which for a turned board is not the item's)
              const turned = part.length !== part.width && o.l !== part.length;
              const pl: Placed = { part, x: R(px), y: R(ry), w: o.l, h: o.w, turned };
              cr.parts.push(pl); cs.parts.push(pl); placed.push(pl);
              px = R(px + o.l + kerf);
            }
            cp.rows.push(cr);
            ry = R(ry + rw.h + kerf);
          }
          cs.pieces.push(cp);
          x = R(x + pc.len + kerf);
        }
        strips.push(cs);
        y = R(y + st.S + kerf);
      }
      }
      const area = placed.reduce((a, p) => a + p.w * p.h, 0);
      sheets.push({ id: `S${String(n++).padStart(3, '0')}`, board, material: ps[0].material, thickness: ps[0].thickness, finish: ps[0].finish, placed, strips, ...(sh.head ? { head: hx } : {}),
        yieldPct: Math.round((area / (length * width)) * 1000) / 10, ...(sh.turn ? { length: width, width: length, turned: true } : { length, width }), kerf, trim, minStrip });
    }
  }
  return { sheets, oversize };
}

/** Sheets a project would take nested on its own: what it costs without sharing. */
export function sheetsAlone(parts: Part[], cfg: NestConfig = DEFAULT_NEST): Map<string, number> {
  const out = new Map<string, number>();
  for (const s of nestParts(parts, 1, cfg).sheets) out.set(s.board, (out.get(s.board) ?? 0) + 1);
  return out;
}
