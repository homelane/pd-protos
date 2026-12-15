// The one rulebook (rules.ts) holds the code and the agents together: every rule has a code check and every code check a
// rule; the agents' instructions carry every rule word for word; any nest, the platform's or an agent's, is checked by the
// same code, and a nest that breaks a rule is caught whoever made it.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { test } from 'node:test';

const { cutRules, STOCK_RULES, checkNest, rulesText } = await import('../src/rules.ts');
const { nestParts, DEFAULT_NEST } = await import('../src/nesting.ts');
const { RULES: VERIFIER } = await import('../src/verifier.ts');
const { system, layOut, improveBoard } = await import('../src/nestagent.ts');
type Part = import('../src/parts.ts').Part;

const src = (f: string) => fs.readFileSync(new URL(`../src/${f}`, import.meta.url), 'utf8');
const named = (text: string, fn: string) => new Set([...text.matchAll(new RegExp(`${fn}\\('([^']+)'`, 'g'))].map((m) => m[1]));

function rng(seed: number) { return () => { seed |= 0; seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const BOARDS = ['BWR Plywood|18|Ash Grey', 'HAZEL CAMBRIC|7.3|Frosty White'];
const part = (i: number, l: number, w: number, o: Partial<Part> = {}): Part => {
  const board = o.board ?? BOARDS[0], [material, t, finish] = board.split('|');
  return { id: `P${String(i).padStart(4, '0')}`, project: `Ben-T-30200000${String(1 + (i % 9)).padStart(2, '0')}`, line: 'k', module: 'B2S', room: 'Kitchen', name: `Panel ${i}`, group: 'carcass',
    length: l, width: w, thickness: Number(t), material, finish, board, grain: 'none', band: { long: 1, short: 1, finish: null }, ops: [], drilled: null, ...o };
};
const cfg = { ...DEFAULT_NEST, sheet: (b: string) => (b.includes('HAZEL') ? { length: 2440, width: 1800 } : { length: 2440, width: 1220 }) };

test('every rule has a code check, every check a rule', () => {
  const cut = cutRules(cfg);
  const nestIds = cut.filter((r) => r.checked === 'nest').map((r) => r.id), fileIds = cut.filter((r) => r.checked === 'file').map((r) => r.id);
  assert.deepEqual([...named(src('rules.ts'), 'bad')].sort(), [...nestIds].sort(), 'checkNest checks exactly the nest rules');
  // the file rules are the saw file's own check (ptxcheck.ts) and the batch's replay: each one said there
  for (const id of fileIds) assert.ok(['books', 'waste', 'file replay'].includes(id));
  assert.match(src('ptxcheck.ts'), /books of \$\{maxBook\}/); assert.match(src('ptxcheck.ts'), /no waste record/); assert.match(src('batch.ts'), /cut at \$\{ids\[i\]/);
  assert.deepEqual([...named(src('scenarios.ts'), 'bad')].sort(), STOCK_RULES.map((r) => r.id).sort(), 'the ledger check checks exactly the stock rules');
  assert.equal(new Set(cut.map((r) => r.id)).size, cut.length); assert.equal(new Set(STOCK_RULES.map((r) => r.id)).size, STOCK_RULES.length);
});

test("the agents' instructions carry every rule, word for word, with its id", async () => {
  for (const r of STOCK_RULES) assert.ok(VERIFIER.includes(`[${r.id}] ${r.says}`), r.id);
  const sys = system(cfg, BOARDS[1]);
  for (const r of cutRules(cfg, [BOARDS[1]])) assert.ok(sys.includes(`[${r.id}] ${r.says}`), r.id);
  // with the factory's numbers in them
  assert.ok(sys.includes((await import('../src/rules.ts')).NEST_GOAL), 'the nest goal');
  assert.match(sys, /4\.4 mm blade/); assert.match(sys, /2440 x 1800/); assert.match(sys, /55 mm/);
  assert.equal(rulesText(STOCK_RULES).split('\n').length, STOCK_RULES.length);
});

test("the platform's nests keep every nest rule (300 random lists, two sheet sizes)", () => {
  const r = rng(1313);
  for (let k = 0; k < 300; k++) {
    const n = 1 + Math.floor(r() * 70), parts: Part[] = [];
    for (let i = 0; i < n; i++) {
      const g = r() < 0.6 ? 'none' : r() < 0.7 ? 'length' : 'width';
      parts.push(part(k * 100 + i, 60 + Math.round(r() * 2400 * 10) / 10, 40 + Math.round(r() * 900 * 10) / 10, { grain: g as Part['grain'], board: BOARDS[Math.floor(r() * 2)] }));
    }
    const { sheets, oversize } = nestParts(parts, 1, cfg);
    assert.deepEqual(checkNest(parts, sheets, cfg, oversize), [], `list ${k}`);
  }
});

test('a nest that breaks a rule is caught, whoever made it', () => {
  const parts = [part(1, 800, 560, { grain: 'length' }), part(2, 700, 300), part(3, 400, 270), part(4, 400, 270), part(5, 1500, 40)];
  const fresh = () => structuredClone(nestParts(parts, 1, cfg));
  const caught = (mut: (x: ReturnType<typeof fresh>) => void, rule: string) => { const x = fresh(); mut(x); const v = checkNest(parts, x.sheets, cfg, x.oversize); assert.ok(v.some((y) => y.rule === rule), `${rule}: ${JSON.stringify(v.slice(0, 2))}`); };
  caught((x) => { x.sheets[0].strips[0].parts[0].x += 3; }, 'parts in a row');
  caught((x) => { x.sheets[0].strips[0].width = 30; }, 'strips');
  caught((x) => { x.sheets[0].width = 1800; }, 'sheet size');
  caught((x) => { x.sheets[0].kerf = 4; }, 'saw settings');
  caught((x) => { const p = x.sheets[0].placed.find((q) => q.part.grain === 'length')!; p.turned = true; [p.w, p.h] = [p.h, p.w]; }, 'grain');
  caught((x) => { const s = x.sheets[0]; const p = s.strips[0].pieces[0].rows[0].parts.pop()!; s.placed.splice(s.placed.indexOf(p), 1); }, 'every part once');
  caught((x) => { x.sheets[0].placed[0].part = { ...x.sheets[0].placed[0].part, board: 'MDF|9|White' }; }, 'one board a sheet');
  caught((x) => { x.sheets[0].strips[0].pieces[0].x += 10; }, 'pieces');
  caught((x) => { const p = x.sheets[0].placed[0]; p.w += 5; }, 'sizes');
});

test("an agent's answer is laid out as the platform's nest and passes or fails the same checks", () => {
  const parts = [part(1, 1200, 560, { grain: 'length' }), part(2, 1200, 560, { grain: 'length' }), part(3, 600, 300), part(4, 600, 300), part(5, 300, 600)];
  const good = { notes: '', left_out: [], sheets: [{ strips: [
    { width: 560, pieces: [{ length: 1200, rows: [{ height: 560, parts: [{ n: 1, turned: false }] }] }, { length: 1200, rows: [{ height: 560, parts: [{ n: 2, turned: false }] }] }] },
    { width: 300, pieces: [{ length: 1204.4, rows: [{ height: 300, parts: [{ n: 3, turned: false }, { n: 4, turned: false }] }] }, { length: 600, rows: [{ height: 300, parts: [{ n: 5, turned: true }] }] }] },
  ] }] };
  const lo = layOut(good, parts, cfg, BOARDS[0]);
  assert.deepEqual([...lo.built, ...checkNest(parts, lo.sheets, cfg, lo.leftOut)], []);
  // the same answer with a grained part turned, a part twice, a strip off the sheet: each caught
  const bad1 = structuredClone(good); bad1.sheets[0].strips[0].pieces[0].rows[0].parts[0].turned = true;
  const bad2 = structuredClone(good); bad2.sheets[0].strips[1].pieces[1].rows[0].parts.push({ n: 3, turned: false });
  const bad3 = structuredClone(good); bad3.sheets[0].strips.push({ width: 700, pieces: [] });
  const bad4 = structuredClone(good); bad4.sheets[0].strips[0].pieces[1].rows[0].parts[0].n = 9;
  for (const [b, rule] of [[bad1, 'grain'], [bad2, 'every part once'], [bad3, 'strips'], [bad4, 'every part once']] as const) {
    const l = layOut(b, parts, cfg, BOARDS[0]);
    assert.ok([...l.built, ...checkNest(parts, l.sheets, cfg, l.leftOut)].some((v) => v.rule === rule), rule);
  }
});

test('fewer cutting cycles: sheets cut alike in books, never a sheet more, every rule kept', async () => {
  const { ptx } = await import('../src/saw.ts');
  const { checkPtx } = await import('../src/ptxcheck.ts');
  // a kitchen day: carcass sides, shelves, bases and drawer parts, many of each size
  const sizes: [number, number, number][] = [[720, 560, 24], [564, 560, 18], [764, 560, 10], [560, 330, 16], [414, 330, 20], [140, 489, 24], [364, 140, 24]];
  let i = 0; const parts = sizes.flatMap(([l, w, n]) => Array.from({ length: n }, () => part(i++, l, w)));
  const plain = nestParts(parts, 1, { ...cfg, tries: 20 }), fewer = nestParts(parts, 1, { ...cfg, tries: 20, cycles: { extraSheets: 0 } });
  const cyc = (sheets: typeof plain.sheets) => checkPtx(ptx({ name: 'x', title: 'x', date: '2026-11-13', customer: 'c', notes: [] }, sheets, () => '', 45));
  const a = cyc(plain.sheets), b = cyc(fewer.sheets);
  assert.deepEqual(b.errors, []);
  assert.ok(fewer.sheets.length <= plain.sheets.length, `${fewer.sheets.length} sheets, ${plain.sheets.length} before`);
  const n = (c: typeof a) => c.patterns.reduce((s, p) => s + p.cycles, 0);
  assert.ok(n(b) < n(a), `${n(b)} cycles, ${n(a)} before`);
  assert.deepEqual(checkNest(parts, fewer.sheets, cfg, fewer.oversize), []);
});

test("the optimisation agent's change is kept only if it keeps every rule and is better", async () => {
  // two half-empty sheets of grained parts that fit on one: 4 parts 1200 x 560 on two sheets by hand
  const parts = [0, 1, 2, 3].map((i) => part(i, 1200, 560, { grain: 'length' }));
  const two = layOut({ notes: '', left_out: [], sheets: [0, 1].map((k) => ({ strips: [{ width: 560, pieces: [{ length: 1200, rows: [{ height: 560, parts: [{ n: 2 * k + 1, turned: false }] }] }, { length: 1200, rows: [{ height: 560, parts: [{ n: 2 * k + 2, turned: false }] }] }] }] })) }, parts, cfg, BOARDS[0]).sheets;
  const one = { strips: [1, 3].map((n) => ({ width: 560, pieces: [{ length: 1200, rows: [{ height: 560, parts: [{ n, turned: false }] }] }, { length: 1200, rows: [{ height: 560, parts: [{ n: n + 1, turned: false }] }] }] })) };
  const fake = (result: unknown) => (async () => ({ model: 'stand-in', usd: 0, tokens: { input: 0, output: 0 }, result })) as never;
  const good = await improveBoard(parts, two, cfg, BOARDS[0], [], fake({ replace: [1, 2], sheets: [one], notes: 'two sheets onto one' }));
  assert.ok(good.accepted); assert.equal(good.sheets.length, 1); assert.deepEqual([good.before.sheets, good.after.sheets], [2, 1]);
  // a grained part turned: refused, and the platform's nest stands (after one repair round with the same answer)
  const turned = structuredClone(one); turned.strips[0].pieces[0].rows[0].parts[0].turned = true;
  const bad = await improveBoard(parts, two, cfg, BOARDS[0], [], fake({ replace: [1, 2], sheets: [turned], notes: '' }));
  assert.ok(!bad.accepted); assert.equal(bad.sheets, two); assert.ok(bad.violations.some((v) => v.rule === 'grain')); assert.equal(bad.rounds, 2);
  // a part dropped: refused
  const lost = structuredClone(one); lost.strips[1].pieces.pop();
  assert.ok(!(await improveBoard(parts, two, cfg, BOARDS[0], [], fake({ replace: [1, 2], sheets: [lost], notes: '' }))).accepted);
  // the same sheets laid out the same way: holds the rules, but is not better
  const same = await improveBoard(parts, two, cfg, BOARDS[0], [], fake({ replace: [2], sheets: [{ strips: [{ width: 560, pieces: [{ length: 1200, rows: [{ height: 560, parts: [{ n: 3, turned: false }] }] }, { length: 1200, rows: [{ height: 560, parts: [{ n: 4, turned: false }] }] }] }] }], notes: '' }));
  assert.ok(!same.accepted && !same.violations.length); assert.equal(same.sheets, two);
});
