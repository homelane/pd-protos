// An independent reader for PTX files (Pattern Exchange Format, V1.09 as Magi-Cut's Interface Guide sets it out), written
// apart from the writer (saw.ts) to check what it writes: every record's fields, sizes and indexes, and then each pattern
// replayed cut by cut on its board, with the kerf and trims its material states, as a saw would: rips across the board,
// crosscuts along each strip, recuts across each piece. It gives back every part where it falls on every sheet of every
// book, and what is wrong. It reads the patterns our writer makes (rip first, one rip at a time); anything else it
// reports as not checked rather than passing it.
export interface Rect { code: string; part: number; x: number; y: number; w: number; h: number }
export interface Checked {
  errors: string[]; warnings: string[];
  header: string[];
  parts: { index: number; code: string; mat: number; length: number; width: number; qty: number; grain: number; drawing: string; order: string }[];
  patterns: { index: number; board: number; run: number; cycles: number; sheets: Rect[][]; waste: number; dust: number }[];
  notes: string[];
}

const FIELDS: Record<string, [number, number]> = {
  HEADER: [5, 5], JOBS: [1, 11], NOTES: [3, 3], PARTS_REQ: [7, 11], PARTS_INF: [2, 30], PARTS_UDI: [2, 62], PARTS_DST: [2, 36],
  BOARDS: [6, 13], MATERIALS: [5, 21], OFFCUTS: [6, 7], PATTERNS: [5, 10], PTN_UDI: [4, 103], CUTS: [9, 10], VECTORS: [7, 7],
};
const MAXLEN: Record<string, Record<number, number>> = {
  HEADER: { 1: 25 }, JOBS: { 1: 50, 2: 50, 5: 100 }, NOTES: { 2: 250 }, PARTS_REQ: { 2: 50 }, BOARDS: { 2: 50, 10: 25 },
  MATERIALS: { 2: 25, 3: 50 }, PATTERNS: { 7: 255 }, CUTS: { 9: 100 },
};

/** One CSV line, as the format says: commas, optional quotes, leading spaces ignored. */
export function fields(line: string): string[] {
  const out: string[] = []; let cur = '', q = false, quoted = false;
  for (let i = 0; i < line.length; i++) {
    const c = line[i];
    if (q) { if (c === '"' && line[i + 1] === '"') { cur += '"'; i++; } else if (c === '"') q = false; else cur += c; }
    else if (c === '"') { q = true; quoted = true; }
    else if (c === ',') { out.push(quoted ? cur : cur.trim()); cur = ''; quoted = false; }
    else if (!(c === ' ' && !cur)) cur += c;
  }
  out.push(quoted ? cur : cur.trim());
  return out;
}

export function checkPtx(text: string): Checked {
  const errors: string[] = [], warnings: string[] = [];
  const err = (m: string) => errors.push(m);
  if (!text.endsWith('\r\n')) err('the file does not end with a line end (CRLF)');
  if (/[^\x00-\x7f]/.test(text)) err('the file has characters beyond ASCII');
  if (/(?<!\r)\n/.test(text)) err('a line ends with LF alone, not CRLF');
  const rows = text.split('\r\n').filter((l) => l.trim()).map((l, n) => ({ n: n + 1, f: fields(l) }));
  const by = (t: string) => rows.filter((r) => r.f[0] === t).map((r) => ({ n: r.n, f: r.f.slice(1) }));
  for (const r of rows) {
    const spec = FIELDS[r.f[0]];
    if (!spec) { err(`line ${r.n}: unknown record ${r.f[0]}`); continue; }
    const k = r.f.length - 1;
    if (k < spec[0] || k > spec[1]) err(`line ${r.n}: ${r.f[0]} has ${k} fields, the format takes ${spec[0]} to ${spec[1]}`);
    for (const [i, max] of Object.entries(MAXLEN[r.f[0]] ?? {})) if ((r.f[1 + Number(i)] ?? '').length > max) err(`line ${r.n}: ${r.f[0]} field ${Number(i) + 1} is over ${max} characters`);
  }
  const num = (s: string | undefined, what: string, n: number) => { const v = Number(s); if (s === undefined || s === '' || Number.isNaN(v)) { err(`line ${n}: ${what} is not a number (${s})`); return NaN; } return v; };
  const consecutive = (t: string, col: number, of: { n: number; f: string[] }[]) => of.forEach((r, i) => { if (Number(r.f[col]) !== i + 1) err(`line ${r.n}: ${t} index ${r.f[col]} where ${i + 1} is due (indexes run from 1, one by one)`); });

  const header = by('HEADER');
  if (header.length !== 1) err(`${header.length} HEADER records, one is due`);
  const h = header[0]?.f ?? [];
  if (h[2] !== '0') err('UNITS is not 0 (metric)');
  if (rows[0]?.f[0] !== 'HEADER') err('the file does not start with its HEADER');
  const jobs = by('JOBS');
  consecutive('JOBS', 0, jobs);
  for (const t of Object.keys(FIELDS).filter((x) => !['HEADER', 'JOBS'].includes(x))) for (const r of by(t)) if (r.f[0] !== '1') err(`line ${r.n}: ${t} for job ${r.f[0]}, but the file has job 1 only`);

  const mats = by('MATERIALS'), boards = by('BOARDS'), reqs = by('PARTS_REQ'), infs = by('PARTS_INF'), ptns = by('PATTERNS'), cuts = by('CUTS');
  consecutive('MATERIALS', 1, mats); consecutive('BOARDS', 1, boards); consecutive('PARTS_REQ', 1, reqs); consecutive('PATTERNS', 1, ptns);
  if (!reqs.length || !mats.length) err('the format needs PARTS_REQ and MATERIALS records at least');
  const mat = new Map(mats.map((r) => [Number(r.f[1]), { thick: num(r.f[4], 'THICK', r.n), book: num(r.f[5], 'BOOK', r.n), kr: num(r.f[6], 'KERF_RIP', r.n), kx: num(r.f[7], 'KERF_XCT', r.n), tr: num(r.f[8], 'TRIM_FRIP', r.n), tx: num(r.f[10], 'TRIM_FXCT', r.n) }]));
  const board = new Map(boards.map((r) => { const m = Number(r.f[3]); if (!mat.has(m)) err(`line ${r.n}: board on material ${m}, which has no MATERIALS record`); return [Number(r.f[1]), { mat: m, L: num(r.f[4], 'LENGTH', r.n), W: num(r.f[5], 'WIDTH', r.n), used: Number(r.f[7]) }]; }));
  const parts = reqs.map((r) => {
    const m = Number(r.f[3]); if (!mat.has(m)) err(`line ${r.n}: part on material ${m}, which has no MATERIALS record`);
    const g = Number(r.f[9]); if (![0, 1, 2].includes(g)) err(`line ${r.n}: GRAIN ${r.f[9]}`);
    const inf = infs.find((x) => x.f[1] === r.f[1])?.f ?? [];
    return { index: Number(r.f[1]), code: r.f[2], mat: m, length: num(r.f[4], 'LENGTH', r.n), width: num(r.f[5], 'WIDTH', r.n), qty: num(r.f[6], 'QTY_REQ', r.n), grain: g, drawing: inf[19] ?? '', order: inf[6] ?? '' };
  });
  for (const r of infs) if (!parts.some((p) => p.index === Number(r.f[1]))) err(`line ${r.n}: PARTS_INF for part ${r.f[1]}, which has no PARTS_REQ`);
  const codes = new Set<string>(); for (const p of parts) { if (codes.has(p.code)) warnings.push(`part code ${p.code} twice`); codes.add(p.code); }

  const made = new Map<number, number>();
  const patterns: Checked['patterns'] = [];
  const near = (a: number, b: number) => Math.abs(a - b) < 0.051;
  for (const pr of ptns) {
    const P = Number(pr.f[1]), B0 = board.get(Number(pr.f[2])), type = Number(pr.f[3]), run = Number(pr.f[4]), cycles = Number(pr.f[5]), maxBook = Number(pr.f[6]);
    if (!B0) { err(`line ${pr.n}: pattern ${P} on board ${pr.f[2]}, which has no BOARDS record`); continue; }
    if (type !== 0 && type !== 1 && type !== 2) { err(`pattern ${P}: type ${type} is not checked here (ripped along, the board turned first, or one head cut across)`); continue; }
    // type 1: the board turned before ripping, so the saw sees its width as its length
    const B = type === 1 ? { ...B0, L: B0.W, W: B0.L } : B0;
    const M = mat.get(B.mat)!;
    if (!(run >= 1) || !(cycles >= 1) || cycles !== Math.ceil(run / maxBook)) err(`pattern ${P}: run ${run} in ${cycles} cycles of up to ${maxBook} does not add up`);
    if (maxBook > M.book) err(`pattern ${P}: books of ${maxBook}, the material allows ${M.book}`);
    const cs = cuts.filter((c) => Number(c.f[1]) === P);
    cs.forEach((c, i) => { if (Number(c.f[2]) !== i + 1) err(`line ${c.n}: cut index ${c.f[2]} where ${i + 1} is due`); });
    const sheets: Rect[][] = Array.from({ length: run }, () => []);
    // the saw's positions in the file's own 0.1 mm: a 4.4 mm blade added up in floats would drift (929.1999...)
    const T1 = (v: number) => Math.round(v * 10) / 10;
    let y = 0, strip: { y: number; H: number } | null = null, x = 0, y3 = 0, x4 = 0;
    let piece: { x: number; w: number; y: number; h: number; recut: boolean; wasted: boolean } | null = null;
    let row: { x: number; y: number; w: number; h: number; cut4: boolean; wasted: boolean } | null = null;
    // a row cut along (phase 4) and a piece recut (phase 3) end in a waste record, or in less than a blade (dust)
    const rowDone = (n: number) => {
      if (row?.cut4 && !row.wasted) { const left = T1(row.x + row.w - (x4 - M.kx)); if (left > M.kx + 0.05) err(`line ${n}: ${left} mm left of a row after its last part and no waste record`); else if (left > 0.05) dust++; }
      row = null;
    };
    const pieceDone = (n: number) => {
      rowDone(n);
      if (piece?.recut && !piece.wasted) { const left = T1(piece.y + piece.h - (y3 - M.kr)); if (left > M.kr + 0.05) err(`line ${n}: ${left} mm left after the recut and no waste record`); else if (left > 0.05) dust++; }
      piece = null;
    };
    let last: Rect | null = null, book = 0, seq = 0, waste = 0, dust = 0, mainSeen = false;
    // the part of the board the strips are cut in: all of it, or (type 2) the part before the head cut, then the part
    // beyond it; x runs from the part's own start, the part starts at X0 on the board and is LEN long
    let X0 = 0, LEN = B.L, headSeen = false;
    const produce = (r: Omit<Rect, 'code' | 'part'>, pi: string, qty: number, n: number, sheet: number) => {
      if (pi === '0' || pi === '') return;
      if (pi.startsWith('X')) { warnings.push(`line ${n}: offcut ${pi}`); return; }
      const part = parts.find((p) => p.index === Number(pi));
      if (!part) { err(`line ${n}: cut makes part ${pi}, which has no PARTS_REQ`); return; }
      if (!near(part.length, r.w) || !near(part.width, r.h)) err(`line ${n}: cut makes ${part.code} ${r.w} x ${r.h}, its record says ${part.length} x ${part.width}`);
      // a part with grain: 1 on a board ripped along, 2 on one turned first (the board's grain then runs across the pattern)
      if (part.grain && part.grain !== (type === 1 ? 2 : 1)) err(`line ${n}: ${part.code} has GRAIN ${part.grain} on a pattern of type ${type}: its grain would run across the board`);
      if (part.mat !== B.mat) err(`line ${n}: ${part.code} is on material ${part.mat}, the board is ${B.mat}`);
      const rect = { ...r, code: part.code, part: part.index };
      if (sheet >= run) err(`line ${n}: ${part.code} named for sheet ${sheet + 1} of a run of ${run}`); else sheets[sheet].push(rect);
      made.set(part.index, (made.get(part.index) ?? 0) + qty);
      last = rect;
    };
    for (const c of cs) {
      const [sq, fn, dim, rpt, pi, qty] = [Number(c.f[3]), Number(c.f[4]), num(c.f[5], 'DIMENSION', c.n), Number(c.f[6]), c.f[7], Number(c.f[8])];
      if (rpt > 0) { if (sq <= seq) err(`line ${c.n}: sequence ${sq} after ${seq}`); seq = sq + rpt - 1; }
      if (rpt > 1) { err(`line ${c.n}: repeated cuts (${rpt}) are not checked here`); continue; }
      // a dummy record: the same cut on the next sheet of the book makes another part
      if (rpt === 0 && dim === 0 && pi !== '0') {
        if (!last) { err(`line ${c.n}: a dummy record with no cut before it`); continue; }
        book++; const l = last as Rect; produce({ x: l.x, y: l.y, w: l.w, h: l.h }, pi, qty, c.n, book); continue;
      }
      book = 0;
      if (fn === 0) {
        if (!mainSeen) {
          mainSeen = true;
          if (type !== 2) { if (!near(dim, B.L)) err(`line ${c.n}: MAIN ${dim}, the board is ${B.L} long`); continue; }
          // a head cut: MAIN is the cut itself, made once, at the length of the part before it
          if (rpt !== 1) err(`line ${c.n}: the head cut is a cut (QTY_RPT 1), it has ${rpt}`);
          if (!(dim > M.tx && dim < B.L - M.tx)) err(`line ${c.n}: head cut at ${dim}, off a board ${B.L} long`);
          LEN = dim; continue;
        }
        if (type !== 2 || headSeen) { err(`line ${c.n}: a second head section is not checked here`); continue; }
        // HEAD: the part beyond the cut, from the cut to the board's end; what came before is closed
        pieceDone(c.n);
        if (!near(dim, B.L - LEN)) err(`line ${c.n}: HEAD ${dim}, the board beyond the cut at ${LEN} is ${T1(B.L - LEN)}`);
        headSeen = true; X0 = LEN; LEN = dim; y = 0; strip = null; x = 0;
        continue;
      }
      if (dim < 0) err(`line ${c.n}: a negative dimension`);
      if (fn === 91) {
        if (rpt === 1) { if (strip) err(`line ${c.n}: a rip trim after the first strip`); if (!near(dim + M.kr, M.tr)) err(`line ${c.n}: rip trim ${dim} and kerf ${M.kr} make ${dim + M.kr}, the material's fixed trim is ${M.tr}`); y = T1(y + dim + M.kr); }
        else { if (!near(y + dim, B.W)) err(`line ${c.n}: the falling waste ${dim} leaves the board at ${y + dim}, it is ${B.W} wide`); waste += dim * LEN; }
        continue;
      }
      if (fn === 1) { pieceDone(c.n); strip = { y, H: dim }; y = T1(y + dim + M.kr); x = 0; piece = null; if (y - M.kr > B.W + 0.05) err(`line ${c.n}: strip runs off the board (${y - M.kr} of ${B.W})`); continue; }
      if (!strip) { err(`line ${c.n}: a cut before any rip`); continue; }
      if (fn === 92) {
        if (rpt === 1) { if (x !== 0) err(`line ${c.n}: a crosscut trim after the first piece`); if (!near(dim + M.kx, M.tx)) err(`line ${c.n}: crosscut trim ${dim} and kerf ${M.kx} make ${dim + M.kx}, the fixed trim is ${M.tx}`); x = T1(x + dim + M.kx); }
        else { pieceDone(c.n); if (!near(x + dim, LEN)) err(`line ${c.n}: falling waste ${dim} leaves the strip at ${x + dim}, ${X0 ? 'the part beyond the head cut' : type === 2 ? 'the part before the head cut' : 'the board'} is ${LEN} long`); waste += dim * strip.H; }
        continue;
      }
      if (fn === 2) {
        pieceDone(c.n);
        piece = { x: T1(X0 + x), w: dim, y: strip.y, h: strip.H, recut: false, wasted: false }; y3 = strip.y; x = T1(x + dim + M.kx);
        if (x - M.kx > LEN + 0.05) err(`line ${c.n}: piece runs off the strip (${x - M.kx} of ${LEN})`);
        produce({ x: piece.x, y: piece.y, w: piece.w, h: piece.h }, pi, qty, c.n, 0);
        continue;
      }
      if (fn === 3) {
        if (!piece) { err(`line ${c.n}: a recut with no piece`); continue; }
        rowDone(c.n);
        piece.recut = true;
        row = { x: piece.x, y: y3, w: piece.w, h: dim, cut4: false, wasted: false }; x4 = piece.x; y3 = T1(y3 + dim + M.kr);
        if (row.y + row.h > piece.y + piece.h + 0.05) err(`line ${c.n}: recut runs off its piece`);
        produce({ x: row.x, y: row.y, w: row.w, h: row.h }, pi, qty, c.n, 0);
        continue;
      }
      if (fn === 4) {
        if (!row) { err(`line ${c.n}: a fourth-phase cut with no recut row`); continue; }
        row.cut4 = true;
        const r = { x: x4, y: row.y, w: dim, h: row.h }; x4 = T1(x4 + dim + M.kx);
        if (r.x + r.w > row.x + row.w + 0.05) err(`line ${c.n}: a fourth-phase cut runs off its row`);
        produce(r, pi, qty, c.n, 0);
        continue;
      }
      if (fn === 94) {
        if (!row) { err(`line ${c.n}: fourth-phase waste with no row`); continue; }
        if (rpt !== 0) { err(`line ${c.n}: a fixed fourth-phase trim is not checked here`); continue; }
        if (!near(x4 + dim, row.x + row.w)) err(`line ${c.n}: row waste ${dim} leaves the row at ${x4 + dim}, it ends at ${row.x + row.w}`);
        row.wasted = true; waste += dim * row.h; continue;
      }
      if (fn === 93) {
        if (!piece) { err(`line ${c.n}: recut waste with no piece`); continue; }
        rowDone(c.n);
        if (rpt === 0 && !near(y3 + dim, piece.y + piece.h)) err(`line ${c.n}: recut waste ${dim} leaves the piece at ${y3 + dim}, it ends at ${piece.y + piece.h}`);
        piece.wasted = true; waste += dim * piece.w; continue;
      }
      err(`line ${c.n}: cut function ${fn} is not checked here`);
    }
    pieceDone(cs.at(-1)?.n ?? 0);
    if (!mainSeen) warnings.push(`pattern ${P}: no MAIN record`);
    if (type === 2 && !headSeen) err(`pattern ${P}: a head cut pattern with no HEAD record for the part beyond the cut`);
    for (const sh of sheets) for (const a of sh) {
      if (a.x < 0 || a.y < 0 || a.x + a.w > B.L + 0.05 || a.y + a.h > B.W + 0.05) err(`pattern ${P}: ${a.code} lies off the board`);
      for (const b of sh) if (a !== b && a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h) err(`pattern ${P}: ${a.code} and ${b.code} overlap`);
    }
    patterns.push({ index: P, board: Number(pr.f[2]), run, cycles, sheets, waste, dust });
  }
  for (const p of parts) if ((made.get(p.index) ?? 0) !== p.qty) err(`part ${p.code}: ${made.get(p.index) ?? 0} cut, ${p.qty} required`);
  for (const [bi, b] of board) { const n = patterns.filter((p) => p.board === bi).reduce((a, p) => a + p.run, 0); if (n !== b.used) err(`board ${bi}: ${n} sheets in its patterns, QTY_USED says ${b.used}`); }
  return { errors, warnings, header: h, parts, patterns, notes: by('NOTES').map((r) => r.f[2]) };
}
