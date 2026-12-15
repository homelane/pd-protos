// Saw files, tested hard: random cutting lists by the hundred nested by V2's nester, written as PTX, then read back by an
// independent reader (ptxcheck.ts) that replays every cut with the kerf and trims the file states and puts each part
// where the saw would cut it. Every part must come out once, the size its record says, exactly where the nest put it.
// Then the format's own rules (records, fields, sizes, CRLF, ASCII), books of sheets cut alike, edges on turned parts, and
// the reader shown to catch a file that is wrong.
import assert from 'node:assert/strict';
import { test } from 'node:test';

const { nestParts } = await import('../src/nesting.ts');
const { ptx, cuttingList, stripsOf, bookOf } = await import('../src/saw.ts');
const { DEFAULT_SAW: SAW } = await import('../src/store.ts');
const { checkPtx, fields } = await import('../src/ptxcheck.ts');
type Part = import('../src/parts.ts').Part;
type Sheet = import('../src/nesting.ts').Sheet;

/** a seeded random, so a failure can be played again */
function rng(seed: number) { return () => { seed |= 0; seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const BOARDS = ['BWR Plywood|18|Ash Grey (Laminate)', 'BWP Plywood|18|Jade Black', 'MDF|9|Frosty White (Prelam)'];
const part = (i: number, l: number, w: number, o: Partial<Part> = {}): Part => {
  const board = o.board ?? BOARDS[0], [material, t, finish] = board.split('|');
  return { id: `Ben-T-30200000${String(1 + (i % 9)).padStart(2, '0')}-P${String(i).padStart(4, '0')}`, project: `Ben-T-30200000${String(1 + (i % 9)).padStart(2, '0')}`, line: 'k-1', module: 'B2S', room: 'Kitchen', name: `Panel ${i}`, group: 'carcass',
    length: l, width: w, thickness: Number(t), material, finish, board, grain: 'none', band: { long: 1, short: 1, finish: 'PVC 0.8 mm' }, ops: [], drilled: null, ...o };
};
const named = (sheets: Sheet[]) => { sheets.forEach((s, i) => { s.id = `MA-S${String(i + 1).padStart(3, '0')}`; }); return sheets; };
const job = { name: 'B20260912-1-MA', title: 'B20260912-1 MA', date: '2026-09-12', customer: 'HomeLane', notes: ['test'] };

/** Write, read back, and compare every part with where the nest put it. */
function roundTrip(parts: Part[], cfg?: import('../src/nesting.ts').NestConfig) {
  const { sheets, oversize } = nestParts(parts, 1, cfg);
  named(sheets);
  const text = ptx(job, sheets, (p) => `${p.id}-A.mpr`);
  const c = checkPtx(text);
  const nest = new Map(sheets.flatMap((s) => s.placed.map((p) => [p.part.id, { sheet: s.id, x: p.x, y: p.y, w: p.w, h: p.h }] as const)));
  const ids = c.notes.filter((n) => n.startsWith('Pattern ')).map((n) => n.replace(/^Pattern \d+: sheets? /, '').split(' '));
  const cut = new Map<string, { sheet: string; x: number; y: number; w: number; h: number }>();
  c.patterns.forEach((pt, i) => pt.sheets.forEach((rs, k) => rs.forEach((r) => {
    assert.ok(!cut.has(r.code), `${r.code} cut twice`);
    cut.set(r.code, { sheet: ids[i][k], x: r.x, y: r.y, w: r.w, h: r.h });
  })));
  return { sheets, oversize, text, c, nest, cut };
}

test('random cutting lists: every part cut once, its size, where the nest put it (400 lists)', () => {
  const r = rng(20261112);
  let total = 0, sheetsN = 0, books = 0, recuts = 0, dust = 0;
  for (let k = 0; k < 400; k++) {
    const n = 1 + Math.floor(r() * 90), parts: Part[] = [];
    for (let i = 0; i < n; i++) {
      // a mix: carcass sides, shelves, small fillers, near-whole sheets, sizes in 0.5 mm, some repeated
      const kind = r();
      const l = kind < 0.1 ? 2000 + Math.round(r() * 420) : kind < 0.3 ? 50 + Math.round(r() * 150) : 200 + Math.round(r() * 1800) + (r() < 0.2 ? 0.5 : 0);
      const w = kind < 0.1 ? 900 + Math.round(r() * 300) : 40 + Math.round(r() * 700);
      const grain = r() < 0.6 ? 'none' : r() < 0.7 ? 'length' : 'width';
      parts.push(part(total + i, l, w, { grain: grain as Part['grain'], board: BOARDS[Math.floor(r() * BOARDS.length)] }));
    }
    total += n;
    const t = roundTrip(parts);
    assert.deepEqual(t.c.errors, [], `list ${k}: ${t.c.errors.slice(0, 3).join('; ')}`);
    const cutable = parts.filter((p) => !t.oversize.includes(p));
    assert.equal(t.cut.size, cutable.length, `list ${k}: ${t.cut.size} of ${cutable.length} parts cut`);
    for (const p of cutable) assert.deepEqual(t.cut.get(p.id), t.nest.get(p.id), `list ${k}: ${p.id}`);
    sheetsN += t.sheets.length; books += t.c.patterns.filter((x) => x.run > 1).length; dust += t.c.patterns.reduce((a, x) => a + x.dust, 0);
    recuts += (t.text.match(/^CUTS,1,\d+,\d+,\d+,3,/gm) ?? []).length;
  }
  console.log(`random: ${total} parts on ${sheetsN} sheets, ${recuts} recuts, ${books} books, ${dust} dust cuts`);
  assert.ok(sheetsN > 1000 && recuts > 1000, `${total} parts on ${sheetsN} sheets, ${recuts} recuts, ${books} books, ${dust} dust cuts`);
});

test('sizes finer than the format\'s 0.1 mm: no strip runs past the board (300 lists)', () => {
  // a Nucleus cut list carries sizes like 598.4 and parts placed at 633.65; the file is written in 0.1 mm, so the waste
  // must be the board less the sizes as written (13 Nov 2026: three 633.65 pieces once ran a strip to 2440.1 mm)
  const r = rng(20261113);
  let total = 0;
  for (let k = 0; k < 300; k++) {
    const n = 1 + Math.floor(r() * 60), parts: Part[] = [];
    for (let i = 0; i < n; i++) {
      const l = 100 + Math.round(r() * 2000 * 20) / 20, w = 40 + Math.round(r() * 700 * 20) / 20;
      parts.push(part(total + i, l, w, { board: BOARDS[Math.floor(r() * BOARDS.length)] }));
    }
    total += n;
    const t = roundTrip(parts);
    assert.deepEqual(t.c.errors, [], `list ${k}: ${t.c.errors.slice(0, 3).join('; ')}`);
    const cutable = parts.filter((p) => !t.oversize.includes(p));
    assert.equal(t.cut.size, cutable.length, `list ${k}: ${t.cut.size} of ${cutable.length} parts cut`);
    for (const p of cutable) { const a = t.cut.get(p.id)!, b = t.nest.get(p.id)!; assert.ok(Math.abs(a.w - b.w) < 0.051 && Math.abs(a.h - b.h) < 0.051, `list ${k}: ${p.id} cut ${a.w} x ${a.h}, nested ${b.w} x ${b.h}`); }
  }
  // the case itself: three 633.65 pieces end to end on one strip, the rest of the sheet full
  const t = roundTrip([0, 1, 2].map((i) => part(i, 633.65, 300)).concat([part(3, 2420, 890)]));
  assert.deepEqual(t.c.errors, []);
});

test('sheets cut alike run as one pattern in books, each sheet\'s parts named by dummy records', () => {
  // seven parts that each take a sheet: one pattern, run 7, in books as high as the saw cuts (45 mm: two 18 mm sheets)
  const parts = Array.from({ length: 7 }, (_, i) => part(i, 2400, 1190));
  const t = roundTrip(parts);
  assert.deepEqual(t.c.errors, []);
  assert.equal(t.c.patterns.length, 1);
  assert.equal(t.c.patterns[0].run, 7); assert.equal(bookOf(18, SAW.book_mm), 2); assert.equal(t.c.patterns[0].cycles, Math.ceil(7 / bookOf(18, SAW.book_mm)));
  assert.equal(t.cut.size, 7);
  const dummies = t.text.split('\r\n').filter((l) => /^CUTS,/.test(l) && fields(l)[5] === '2' && fields(l)[6] === '0.0' && fields(l)[7] === '0');
  assert.equal(dummies.length, 6, 'six dummy records name the parts on sheets 2 to 7');
  // a different sheet in the same run is its own pattern
  const mixed = roundTrip([...parts.slice(0, 2), part(9, 2400, 1180)]);
  assert.deepEqual(mixed.c.errors, []); assert.equal(mixed.c.patterns.length, 2);
});

test('the format: records, field counts, sizes, CRLF, ASCII; text that would break a line is made safe', () => {
  const parts = [part(1, 800, 560, { name: 'Shelf, top "fixed" – façade', module: 'Wardrobe 2 door, hinged' }), part(2, 720, 300, { project: 'X'.repeat(80) }), part(3, 600, 556, { grain: 'width' })];
  const t = roundTrip(parts);
  assert.deepEqual(t.c.errors, []);
  assert.ok(t.text.endsWith('\r\n') && !/[^\x00-\x7f]/.test(t.text) && !/(?<!\r)\n/.test(t.text));
  const rows = t.text.trim().split('\r\n').map(fields);
  assert.equal(rows[0][0], 'HEADER');
  // our own records carry every field the format lists
  const count: Record<string, number> = { HEADER: 5, JOBS: 11, NOTES: 3, PARTS_REQ: 11, PARTS_INF: 30, BOARDS: 13, MATERIALS: 21, PATTERNS: 8 };
  for (const r of rows) if (count[r[0]]) assert.equal(r.length - 1, count[r[0]], `${r[0]} has ${r.length - 1} fields`);
  for (const r of rows.filter((x) => x[0] === 'CUTS')) assert.ok(r.length - 1 === 9 || r.length - 1 === 10);
  // records in the order the guide's example keeps
  const order = rows.map((r) => r[0]).filter((x, i, a) => a.indexOf(x) === i);
  assert.deepEqual(order, ['HEADER', 'JOBS', 'NOTES', 'PARTS_REQ', 'PARTS_INF', 'BOARDS', 'MATERIALS', 'PATTERNS', 'CUTS']);
  // the materials carry the nest's kerf and trims; the header is metric, origin top left, fixed trim first
  const m = rows.find((r) => r[0] === 'MATERIALS')!;
  assert.deepEqual([m[7], m[8], m[9], m[11]], [SAW.kerf_mm, SAW.kerf_mm, SAW.trim_mm, SAW.trim_mm].map((x) => x.toFixed(1)));
  assert.deepEqual(rows[0].slice(3), ['0', '0', '1']);
  // a grain-across part is nested turned: its long edges are the format's width edges (EDGE3, EDGE4), and it may not turn
  const turned = t.sheets.flatMap((s) => s.placed).find((p) => p.part.id === parts[2].id)!;
  assert.ok(turned.turned);
  const idx = t.c.parts.find((p) => p.code === parts[2].id)!.index;
  const inf = rows.find((r) => r[0] === 'PARTS_INF' && r[2] === String(idx))!;
  const req = rows.find((r) => r[0] === 'PARTS_REQ' && r[2] === String(idx))!;
  assert.equal(req[10], '1', 'grain: may not turn');
  assert.deepEqual([req[5], req[6]], [String(turned.w.toFixed(1)), String(turned.h.toFixed(1))], 'its size as it lies on the sheet');
  assert.deepEqual(inf.slice(8, 12), ['PVC 0.8 mm', '', 'PVC 0.8 mm', ''], 'its short edge EDGE1, its long edge EDGE3');
  assert.equal(inf[10], 'PVC 0.8 mm', 'its long edge (across the sheet) is EDGE3');
  // its label names its drilling program
  assert.equal(inf[20], `${parts[2].id}-A.mpr`);
});

test('the reader catches a wrong file: a size, a missing cut, the kerf, an index, line ends, a part off its strip', () => {
  const parts = Array.from({ length: 12 }, (_, i) => part(i, 300 + i * 37, 200 + (i % 4) * 90));
  const good = roundTrip(parts).text;
  assert.deepEqual(checkPtx(good).errors, []);
  const lines = good.split('\r\n');
  const swap = (pred: (f: string[]) => boolean, change: (f: string[]) => string[]) => { const i = lines.findIndex((l) => pred(fields(l))); const copy = [...lines]; copy[i] = change(fields(lines[i])).join(','); return copy.join('\r\n'); };
  const bad: [string, string][] = [
    ['a crosscut 1 mm long', swap((f) => f[0] === 'CUTS' && f[5] === '2' && f[8] !== '0', (f) => { f[6] = (Number(f[6]) + 1).toFixed(1); return f; })],
    ['a part never cut', lines.filter((l, i) => !(i === lines.findIndex((x) => /^CUTS,1,1,\d+,\d+,2,[\d.]+,1,[1-9]/.test(x)))).join('\r\n')],
    ['a wider blade', swap((f) => f[0] === 'MATERIALS', (f) => { f[7] = '4.8'; f[8] = '4.8'; return f; })],
    ['an index out of step', swap((f) => f[0] === 'PARTS_REQ' && f[2] === '2', (f) => { f[2] = '5'; return f; })],
    ['LF line ends', good.replace(/\r\n/g, '\n')],
    ['a strip wider than the board', swap((f) => f[0] === 'CUTS' && f[5] === '1', (f) => { f[6] = '1300.0'; return f; })],
    ['a part on another material', swap((f) => f[0] === 'PARTS_REQ' && f[2] === '1', (f) => { f[4] = '9'; return f; })],
  ];
  for (const [what, text] of bad) assert.ok(checkPtx(text).errors.length > 0, `not caught: ${what}`);
});

test('strips: the full length of the sheet; pieces end to end from the trim; rows stacked in a piece; parts end to end in a row; none narrower than the saw rips', () => {
  const r = rng(7);
  const near = (a: number, b: number) => Math.abs(a - b) < 0.01;
  let rows4 = 0;
  for (let k = 0; k < 100; k++) {
    const parts = Array.from({ length: 30 }, (_, i) => part(i, 60 + Math.round(r() * 1500), 40 + Math.round(r() * 800)));
    const { sheets } = nestParts(parts);
    assert.equal(sheets.reduce((a, s) => a + s.placed.length, 0), parts.length);
    for (const s of named(sheets)) {
      let y = SAW.trim_mm;
      for (const t of stripsOf(s)) {
        assert.ok(near(t.y, y)); y = t.y + t.width + SAW.kerf_mm; assert.ok(t.width >= SAW.min_strip_mm);
        let x = SAW.trim_mm;
        for (const pc of t.pieces) {
          assert.ok(near(pc.x, x)); x = pc.x + pc.len + SAW.kerf_mm;
          let ry = t.y;
          for (const rw of pc.rows) {
            assert.ok(near(rw.y, ry)); ry = rw.y + rw.h + SAW.kerf_mm;
            let px = pc.x;
            if (rw.parts.length > 1) rows4++;
            for (const p of rw.parts) { assert.ok(near(p.x, px) && near(p.y, rw.y) && p.h === rw.h); px = p.x + p.w + SAW.kerf_mm; }
            assert.ok(px - SAW.kerf_mm <= pc.x + pc.len + 0.01, 'a row within its piece');
          }
          assert.ok(ry - SAW.kerf_mm <= t.y + t.width + 0.01, 'rows within the strip');
        }
        assert.ok(x - SAW.kerf_mm <= 2440 - SAW.trim_mm + 0.01);
      }
      assert.ok(y - SAW.kerf_mm <= 1220 - SAW.trim_mm + 0.01);
    }
  }
  assert.ok(rows4 > 0, 'some rows hold several parts (the fourth phase)');
});

test('the cutting list: one row a part, its own size, grain and drilling programs', () => {
  const parts = [part(1, 800, 560), part(2, 720, 300, { grain: 'width', name: 'Shelf, adjustable' })];
  const rows = cuttingList(parts, (p) => `${p.id}-A.mpr`).trim().split('\r\n').map(fields);
  assert.equal(rows.length, 3);
  assert.deepEqual(rows[2].slice(4, 8), ['720', '300', '1', '2']);
  assert.equal(rows[2][11], 'Shelf, adjustable');
  assert.equal(rows[2][15], `${parts[1].id}-A.mpr`);
});

test("the factory's settings: each board's sheet size, the saw's blade, trims, narrowest strip and cutting height", async () => {
  const { nestConfig } = await import('../src/nesting.ts');
  const { empty, sheetSizeOf } = await import('../src/store.ts');
  const st = empty(), ma = st.factories[0].machines.find((m) => m.id === 'ma-saw-1')!;
  // MA's Cut Rite board list: Hazel Cambric 7.3 mm and PLPB 12 mm come 2440 x 1800, the rest 2440 x 1220
  assert.deepEqual(sheetSizeOf(st, 'PRELAM AQS-MDF-R_FROSTY WHITE+HAZEL CAMBRIC_7.3_BSL|7.3|x'), { length: 2440, width: 1800 });
  assert.deepEqual(sheetSizeOf(st, 'PLPB_FROSTY WHITE_12_BSL|12|x'), { length: 2440, width: 1800 });
  assert.deepEqual(sheetSizeOf(st, 'PLPB_FROSTY WHITE_18_BSL|18|x'), { length: 2440, width: 1220 }, 'another thickness of it is 8 x 4');
  assert.deepEqual(sheetSizeOf(st, 'BWR Plywood|18|Ash Grey'), { length: 2440, width: 1220 });
  const cfg = nestConfig(st, ma);
  assert.deepEqual([cfg.saw.kerf_mm, cfg.saw.trim_mm, cfg.saw.min_strip_mm, cfg.saw.book_mm], [4.4, 10, 55, 45]);
  // a part 1500 wide fits only the larger sheet: on 8 x 4 it is oversize
  const thin = 'HAZEL CAMBRIC 7.3|7.3|Frosty White';
  const big = [0, 1, 2].map((i) => part(i, 2000, 1500, { board: thin }));
  const { sheets, oversize } = nestParts(big, 1, cfg);
  assert.equal(oversize.length, 0);
  assert.ok(sheets.every((s) => s.length === 2440 && s.width === 1800 && s.kerf === 4.4 && s.trim === 10));
  assert.equal(sheets.length, 3, 'one 2000 x 1500 a sheet');
  assert.equal(nestParts(big, 1).oversize.length, 3, 'on 8 x 4 they do not fit');
  // a 40 mm part is ripped as a 55 mm strip and recut; books: 6 sheets of 7.3 mm in 45 mm, 2 of 18 mm
  const narrow = [part(10, 2000, 40), part(11, 2000, 40), part(12, 300, 300)];
  const ns = named(nestParts(narrow, 1, cfg).sheets);
  for (const s of ns) for (const t of stripsOf(s)) assert.ok(t.width >= 55);
  const text = ptx(job, ns, () => '', cfg.saw.book_mm), c = checkPtx(text);
  assert.deepEqual(c.errors, []);
  assert.equal(c.parts.length, 3);
  const thinText = ptx(job, named(sheets), () => '', cfg.saw.book_mm), tc = checkPtx(thinText);
  assert.deepEqual(tc.errors, []);
  const rows = thinText.trim().split('\r\n').map(fields);
  const b = rows.find((r) => r[0] === 'BOARDS')!, m = rows.find((r) => r[0] === 'MATERIALS')!;
  assert.deepEqual([b[5], b[6]], ['2440.0', '1800.0']);
  assert.deepEqual([m[6], m[7]], ['6', '4.4']);
  assert.equal(bookOf(7.3, 45), 6); assert.equal(bookOf(18, 45), 2); assert.equal(bookOf(50, 45), 1);
});

test('the fourth phase: rows of parts cut along a recut row, read back where the nest put them; a broken one is caught', () => {
  // a mixed list, as a day's carcasses and drawers give: some recut rows hold several parts
  const r = rng(7);
  const parts = Array.from({ length: 60 }, (_, i) => part(i, 60 + Math.round(r() * 1500), 40 + Math.round(r() * 800)));
  const t = roundTrip(parts);
  assert.deepEqual(t.c.errors, []);
  for (const p of parts) assert.deepEqual(t.cut.get(p.id), t.nest.get(p.id), p.id);
  const rows = t.text.trim().split('\r\n').map(fields);
  const cuts = rows.filter((r) => r[0] === 'CUTS');
  assert.ok(cuts.some((r) => r[5] === '4'), 'phase-4 cuts');
  assert.equal(rows.find((r) => r[0] === 'MATERIALS')![16], '4', 'RULE1: cut depth 4');
  // a phase-4 cut one millimetre off, or its row's waste dropped, and the reader says so
  const lines = t.text.split('\r\n');
  const i4 = lines.findIndex((l) => /^CUTS,/.test(l) && fields(l)[5] === '4' && fields(l)[7] === '1');
  const off = [...lines]; const f = fields(off[i4]); f[6] = (Number(f[6]) + 1).toFixed(1); off[i4] = f.join(',');
  assert.ok(checkPtx(off.join('\r\n')).errors.length > 0, 'a phase-4 cut 1 mm off');
  const i94 = lines.findIndex((l) => /^CUTS,/.test(l) && fields(l)[5] === '94');
  if (i94 >= 0) { const gone = lines.filter((_, j) => j !== i94); assert.ok(checkPtx(gone.join('\r\n')).errors.length > 0, 'a row waste dropped'); }
});

test('sheets turned before ripping, where that takes fewer: every rule held, read back where the nest put them, grain kept along the stocked length (120 lists)', async () => {
  const { DEFAULT_NEST } = await import('../src/nesting.ts');
  const { checkNest } = await import('../src/rules.ts');
  const turnCfg = { ...DEFAULT_NEST, tries: 20, cycles: { extraSheets: 0 }, turn: true };
  const alongCfg = { ...turnCfg, turn: false };
  const r = rng(20261114);
  let turned = 0, sheetsT = 0, sheetsA = 0, typed = 0, grainTurned = 0;
  for (let k = 0; k < 120; k++) {
    const n = 4 + Math.floor(r() * 50), parts: Part[] = [];
    // long panels and short ones together, the mix that rips badly along the sheet; the last board has grain
    for (let i = 0; i < n; i++) {
      const kind = r(), board = BOARDS[Math.floor(r() * BOARDS.length)];
      const l = kind < 0.25 ? 1500 + Math.round(r() * 900) : kind < 0.5 ? 80 + Math.round(r() * 120) : 300 + Math.round(r() * 900);
      const w = kind < 0.25 ? 300 + Math.round(r() * 400) : 80 + Math.round(r() * 500);
      parts.push(part(k * 100 + i, l, w, { board, grain: board === BOARDS[2] && r() < 0.5 ? 'length' : 'none' }));
    }
    const t = roundTrip(parts, turnCfg);
    assert.deepEqual(checkNest(parts, t.sheets, turnCfg, t.oversize), [], `list ${k}`);
    assert.deepEqual(t.c.errors, [], `list ${k}: ${t.c.errors.slice(0, 3).join('; ')}`);
    for (const p of parts.filter((x) => !t.oversize.includes(x))) assert.deepEqual(t.cut.get(p.id), t.nest.get(p.id), `list ${k}: ${p.id}`);
    for (const s of t.sheets.filter((x) => x.turned)) {
      // a board with grain turns too (9 Dec 2026): each grained part lies with its length along Y, the stocked length
      for (const pl of s.placed.filter((x) => x.part.grain === 'length')) assert.ok(pl.turned, `list ${k}: ${pl.part.id} on turned ${s.id} with its grain across the board`);
      grainTurned += s.placed.filter((x) => x.part.grain !== 'none').length;
      assert.deepEqual([s.length, s.width], [1220, 2440], 'a turned sheet is the board as the saw cuts it');
    }
    turned += t.sheets.filter((x) => x.turned).length; sheetsT += t.sheets.length;
    typed += (t.text.match(/^PATTERNS,1,\d+,\d+,1,/gm) ?? []).length;
    sheetsA += nestParts(parts, 1, alongCfg).sheets.length;
  }
  console.log(`turned: ${turned} of ${sheetsT} sheets turned (${grainTurned} grained parts on them); along only ${sheetsA}`);
  // the rule catches a grained part whose grain would run across a turned board: a sheet ripped along, called turned
  const ps = [part(1, 2000, 500, { grain: 'length' }), part(2, 2000, 500), part(3, 150, 100)], t = roundTrip(ps, { ...turnCfg, turn: false });
  const sh = t.sheets[0], fake = { ...sh, turned: true, length: sh.width, width: sh.length };
  assert.ok(checkNest(ps, [fake], turnCfg).some((v) => v.rule === 'grain'), 'grain across a turned board');
  // and the saw file says which way: GRAIN 2 (along its width as placed) on a turned pattern, 1 on one ripped along
  assert.ok(grainTurned > 0, 'some grained parts go on turned sheets');
  assert.ok(turned > 0 && typed > 0, 'some sheets are turned, and written as pattern type 1');
  assert.ok(sheetsT <= sheetsA, `turning never takes more sheets: ${sheetsT} against ${sheetsA}`);
});

test('head cuts: a sheet cut across first, each part ripped on its own; every rule held, the file read back where the nest put each part, never more sheets', async () => {
  const { DEFAULT_NEST } = await import('../src/nesting.ts');
  const { checkNest } = await import('../src/rules.ts');
  const headCfg = { ...DEFAULT_NEST, tries: 20, cycles: { extraSheets: 0 }, turn: true, head: true };
  const plainCfg = { ...headCfg, head: false };
  // the ply sheet Cut Rite cut across at 1443 mm (9 Dec 2026): twelve parts, two of them 1063 long that stand across
  const ply: [number, number][] = [[1063, 559], [99, 1063], [699, 559], [699, 559], [99, 1063], [99, 1063], [599, 329], [599, 329], [713, 329], [99, 713], [713, 199], [99, 713]];
  const r = rng(20261209);
  let headed = 0, sheetsH = 0, sheetsP = 0;
  for (let k = 0; k < 60; k++) {
    const parts: Part[] = k === 0 ? ply.map(([l, w], i) => part(i, l, w, { board: BOARDS[1] }))
      : Array.from({ length: 4 + Math.floor(r() * 22) }, (_, i) => {
        const kind = r(), board = BOARDS[Math.floor(r() * BOARDS.length)];
        const l = kind < 0.3 ? 900 + Math.round(r() * 300) : kind < 0.6 ? 80 + Math.round(r() * 120) : 300 + Math.round(r() * 500);
        return part(k * 100 + i, l, 80 + Math.round(r() * 520), { board, grain: board === BOARDS[2] && r() < 0.5 ? 'length' : 'none' });
      });
    const t = roundTrip(parts, headCfg);
    assert.deepEqual(checkNest(parts, t.sheets, headCfg, t.oversize), [], `list ${k}`);
    assert.deepEqual(t.c.errors, [], `list ${k}: ${t.c.errors.slice(0, 3).join('; ')}`);
    for (const p of parts.filter((x) => !t.oversize.includes(x))) assert.deepEqual(t.cut.get(p.id), t.nest.get(p.id), `list ${k}: ${p.id}`);
    headed += t.sheets.filter((x) => x.head != null).length; sheetsH += t.sheets.length;
    sheetsP += nestParts(parts, 1, plainCfg).sheets.length;
  }
  console.log(`head cuts: ${headed} of ${sheetsH} sheets cut across first; without ${sheetsP}`);
  assert.ok(headed > 0, 'some sheets are cut across first');
  assert.ok(sheetsH <= sheetsP, `head cuts never take more sheets: ${sheetsH} against ${sheetsP}`);
  // written as pattern type 2: the head cut a MAIN cut, a HEAD record for the part beyond it; a wrong HEAD is caught
  const t = roundTrip(ply.map(([l, w], i) => part(i, l, w, { board: BOARDS[1] })), headCfg);
  if (t.sheets.some((s) => s.head != null)) {
    assert.match(t.text, /^PATTERNS,1,\d+,\d+,2,/m);
    const bad = t.text.replace(/^(CUTS,1,\d+,\d+,0,0,)([\d.]+)(,0,0,0,"HEAD")/m, (_, a, d, b) => `${a}${(Number(d) + 5).toFixed(1)}${b}`);
    assert.ok(checkPtx(bad).errors.some((e) => e.includes('HEAD')), 'a HEAD the wrong length');
    // and a strip of the first part pushed past the head cut breaks the rules
    const sh = t.sheets.find((s) => s.head != null)!, i = sh.strips.findIndex((x) => !x.head);
    const moved = { ...sh, strips: sh.strips.map((x, j) => (j === i ? { ...x, pieces: x.pieces.map((pc, q) => (q === x.pieces.length - 1 ? { ...pc, len: pc.len + 2000 } : pc)) } : x)) };
    assert.ok(checkNest(t.sheets.flatMap((s) => s.placed.map((p) => p.part)), [moved], headCfg).some((v) => v.rule === 'pieces'), 'a piece past the head cut');
  }
});
