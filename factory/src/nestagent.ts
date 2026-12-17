// The optimisation agent (PD, 13 Nov 2026: "instead of the creator function for the agent, give it the validation
// function, where it does permutation combinations on certain pieces to further optimise"). The platform nests first, by
// the rules; the agent is shown that nest and works on a few of its sheets: it picks the sheets whose parts could lie
// better (the emptiest, or ones nearly alike) and lays those parts out again, to take a sheet fewer or to cut more sheets
// alike (fewer cutting cycles). It answers only with the sheets it replaces and their new layout, in the nest's own
// structure (strips, pieces, rows, parts by number); the platform lays them out itself, puts them in place of the old
// ones and checks the whole board as it checks its own nest: every cut rule of the one rulebook (rules.ts, the same words
// the agent is given), then the saw file written and replayed cut by cut. A change is kept only if it keeps every rule
// and is better; one that breaks a rule goes back once with what it broke; otherwise the platform's nest stands.
import { ask } from './claude.ts';
import type { CutPiece, CutRow, CutStrip, NestConfig, Placed, Sheet } from './nesting.ts';
import type { Part } from './parts.ts';
import { checkPtx } from './ptxcheck.ts';
import { checkNest, cutRules, NEST_GOAL, rulesText, type Violation } from './rules.ts';
import { ptx } from './saw.ts';

export interface AgentAnswer {
  sheets: { strips: { width: number; pieces: { length: number; rows: { height: number; parts: { n: number; turned: boolean }[] }[] }[] }[] }[];
  left_out: { n: number; why: string }[];
  notes: string;
}
const num = { type: 'number' } as const, int = { type: 'integer' } as const;
const obj = (props: Record<string, unknown>) => ({ type: 'object', additionalProperties: false, required: Object.keys(props), properties: props });
const SCHEMA = obj({
  sheets: { type: 'array', items: obj({ strips: { type: 'array', items: obj({ width: num, pieces: { type: 'array', items: obj({ length: num, rows: { type: 'array', items: obj({ height: num, parts: { type: 'array', items: obj({ n: int, turned: { type: 'boolean' } }) } }) } }) } }) } }) },
  left_out: { type: 'array', items: obj({ n: int, why: { type: 'string' } }) },
  notes: { type: 'string' },
});

const R = (x: number) => Math.round(x * 10) / 10;

const IMPROVE = obj({
  replace: { type: 'array', items: int },
  sheets: (SCHEMA as { properties: { sheets: unknown } }).properties.sheets,
  notes: { type: 'string' },
});
export interface Improvement { replace: number[]; sheets: AgentAnswer['sheets']; notes: string }

export function system(cfg: NestConfig, board: string) {
  return `You improve a furniture factory's nest of panels on sheets of board for a beam saw. The platform has nested the board already, keeping every rule; you look for a better layout of some of its sheets. Your aim: ${NEST_GOAL} You must keep every rule below, each with its id; the platform checks each one on the whole board after your change and refuses a change that breaks any, or that is not better.
${rulesText(cutRules(cfg, [board]))}
Pick a few sheets whose parts could lie better: the emptiest, ones that hold the same sizes, ones whose leftovers together could hold another sheet's parts. Try different ways of laying their parts (other strip widths, turning parts that may turn, other groupings into rows), and give back the sheet numbers you replace and the new sheets that hold exactly those sheets' parts, each once: fewer sheets, or as many sheets with more of them cut alike. If you find nothing better, give back empty lists. Answer in the given shape: each new sheet's strips in cutting order, each strip's width; each strip's pieces, each piece's length; each piece's rows from the strip's edge, each row's height; each row's parts in order along it, by number, and whether each lies turned (its length across the sheet). Do not give positions: the platform lays them out from the trim, a blade between each. In notes, say in a line what you changed and why it is better.`;
}

/** The board's parts, numbered, and the platform's nest of them, sheet by sheet, in the nest's own structure. */
export function packet(parts: Part[], sheets: Sheet[], cfg: NestConfig, board: string) {
  const z = cfg.sheet(board), no = new Map(parts.map((p, i) => [p.id, i + 1]));
  const g = (p: Part) => (p.grain === 'length' ? 'grain along' : p.grain === 'width' ? 'grain across' : 'no grain');
  return [`Board: ${board.replace(/\|/g, ', ')}. Sheet ${z.length} x ${z.width}. ${parts.length} parts, numbered: number: length x width, grain.`,
    parts.map((p, i) => `${i + 1}: ${p.length} x ${p.width}, ${g(p)}`).join('; '),
    '', `The platform's nest: ${sheets.length} sheets. Each sheet: its yield, then strips [width: pieces (length: rows (height: parts as number, t if turned))].`,
    ...sheets.map((s, i) => `Sheet ${i + 1}, ${s.yieldPct}%${s.head != null ? ` (cut across first at X ${s.head}; strips marked H lie beyond it)` : ""}: ${s.strips.map((t) => `[${t.head ? "H " : ""}${t.width}: ${t.pieces.map((pc) => `(${pc.len}: ${pc.rows.map((r) => `(${r.h}: ${r.parts.map((p) => `${no.get(p.part.id)}${p.turned ? 't' : ''}`).join(' ')})`).join(' ')})`).join(' ')}]`).join(' ')}`)].join('\n');
}

const cyclesOf = (sheets: Sheet[], bookMm: number) => { const c = checkPtx(ptx({ name: 'x', title: 'x', date: '2026-01-01', customer: 'x', notes: [] }, sheets, () => '', bookMm)); return { cycles: c.patterns.reduce((a, p) => a + p.cycles, 0), errors: c.errors }; };

/** The answer laid out as the platform lays its own nest: positions from the trim, a blade between. */
export function layOut(a: AgentAnswer, parts: Part[], cfg: NestConfig, board: string, first = 1): { sheets: Sheet[]; leftOut: Part[]; built: Violation[] } {
  const z = cfg.sheet(board), K = cfg.saw.kerf_mm, T = cfg.saw.trim_mm, built: Violation[] = [];
  const sheets: Sheet[] = [];
  a.sheets.forEach((sh, si) => {
    const id = `S${String(first + si).padStart(3, '0')}`, placed: Placed[] = [], strips: CutStrip[] = [];
    let y = T;
    for (const t of sh.strips) {
      const cs: CutStrip = { y: R(y), width: t.width, pieces: [], parts: [] };
      let x = T;
      for (const pc of t.pieces) {
        const cp: CutPiece = { x: R(x), len: pc.length, rows: [] };
        let ry = y;
        for (const rw of pc.rows) {
          const cr: CutRow = { y: R(ry), h: rw.height, parts: [] };
          let px = x;
          for (const { n, turned } of rw.parts) {
            const part = parts[n - 1];
            if (!part) { built.push({ rule: 'every part once', where: id, detail: `part number ${n} is not one of the ${parts.length}` }); continue; }
            const w = turned ? part.width : part.length, h = turned ? part.length : part.width;
            const pl: Placed = { part, x: R(px), y: R(ry), w, h, turned };
            cr.parts.push(pl); cs.parts.push(pl); placed.push(pl);
            px = R(px + w + K);
          }
          cp.rows.push(cr);
          ry = R(ry + rw.height + K);
        }
        cs.pieces.push(cp);
        x = R(x + pc.length + K);
      }
      strips.push(cs);
      y = R(y + t.width + K);
    }
    const area = placed.reduce((s, p) => s + p.w * p.h, 0);
    sheets.push({ id, board, material: parts[0].material, thickness: parts[0].thickness, finish: parts[0].finish, placed, strips, yieldPct: Math.round((area / (z.length * z.width)) * 1000) / 10,
      length: z.length, width: z.width, kerf: K, trim: T, minStrip: cfg.saw.min_strip_mm });
  });
  const leftOut = a.left_out.map((x) => parts[x.n - 1]).filter(Boolean);
  return { sheets, leftOut, built };
}

export interface AgentBoard {
  board: string; parts: number; sheets: Sheet[]; violations: Violation[]; accepted: boolean; rounds: number; usd: number; notes: string;
  /** the platform's nest and the result: sheets and cutting cycles, before and after */
  before: { sheets: number; cycles: number }; after: { sheets: number; cycles: number }; replaced: number;
}

/** One board improved by the agent: its change put in place and the whole board checked by every rule and the saw file;
 *  kept only if it holds and is better (fewer sheets, or as many and fewer cycles). One repair round for a broken rule. */
export async function improveBoard(parts: Part[], base: Sheet[], cfg: NestConfig, board: string, oversize: Part[] = [], call: typeof ask = ask): Promise<AgentBoard> {
  const before = { sheets: base.length, cycles: cyclesOf(base, cfg.saw.book_mm).cycles };
  const sys = system(cfg, board), user = packet(parts, base, cfg, board);
  let usd = 0, rounds = 0, prompt = user, last: AgentBoard | null = null;
  const keep = (why: string, r: Partial<AgentBoard> = {}): AgentBoard => ({ board, parts: parts.length, sheets: base, violations: [], accepted: false, rounds, usd, notes: why, before, after: before, replaced: 0, ...r });
  while (rounds < 2) {
    rounds++;
    const r = await call<Improvement>({ agent: 'optimisation agent', about: `${board} (${parts.length} parts, ${base.length} sheets)`, system: sys, user: prompt, schema: IMPROVE, effort: 'medium', maxTokens: 32000 });
    usd += r.usd;
    const rep = [...new Set(r.result.replace)].filter((n) => n >= 1 && n <= base.length);
    if (!rep.length || !r.result.sheets.length) return keep(`No change: ${r.result.notes}`);
    const lo = layOut({ sheets: r.result.sheets, left_out: [], notes: '' }, parts, cfg, board);
    const merged = [...base.filter((_, i) => !rep.includes(i + 1)), ...lo.sheets].map((sh, i) => ({ ...sh, id: `S${String(i + 1).padStart(3, '0')}` }));
    const violations = [...lo.built, ...checkNest(parts, merged, cfg, oversize)];
    const c = violations.length ? null : cyclesOf(merged, cfg.saw.book_mm);
    if (c?.errors.length) violations.push(...c.errors.slice(0, 5).map((e) => ({ rule: 'file replay', where: board, detail: e })));
    if (!violations.length) {
      const after = { sheets: merged.length, cycles: c!.cycles };
      const better = after.sheets < before.sheets || (after.sheets === before.sheets && after.cycles < before.cycles);
      if (!better) return keep(`Kept the platform's nest: the change holds every rule but is not better (${after.sheets} sheets, ${after.cycles} cycles against ${before.sheets} and ${before.cycles}). ${r.result.notes}`, { after });
      return { board, parts: parts.length, sheets: merged, violations: [], accepted: true, rounds, usd, notes: r.result.notes, before, after, replaced: rep.length };
    }
    last = keep(`Kept the platform's nest: the change broke ${[...new Set(violations.map((v) => v.rule))].join(', ')}. ${r.result.notes}`, { violations });
    prompt = `${user}\n\nYour last change (replacing sheets ${rep.join(', ')}) broke these rules (rule id, where, what):\n${violations.slice(0, 40).map((v) => `[${v.rule}] ${v.where}: ${v.detail}`).join('\n')}\nAnswer again, keeping every rule.`;
  }
  return last!;
}
