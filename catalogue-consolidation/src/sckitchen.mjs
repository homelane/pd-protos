// Project Atom: a sampled kitchen in SpaceCraft v3's own canvas (PD, 1 Dec 2026: "V3 has a very good canvas that we have
// built in Spacecraft V3, and that can be utilised to visualise these kitchens ... fit those to the models ... in a plan on
// the canvas. Apply some rules ... which you can borrow from Spacecraft V3, because the models are getting placed
// incorrectly here"). A sampled kitchen's own cabinets (src/rooms.mjs samples), or A's stand-ins for its long tail
// (src/roomfit.mjs), laid on a kitchen plan by the rules SpaceCraft v3 lays a kitchen with (prototype-3/js/hl_reveal.js
// planK; its numbers are SKU Creator's, sent in the catalogue as rules.kitchen):
//   walls      the quote's own turns (its corner cabinets, src/rooms.mjs wallsOf): one wall, an L or a U
//   corners    a corner unit in the corner; the wall whose corner unit sits there runs into it, the other starts at its
//              front
//   tall units at an open end of a run, never in a corner
//   hob        the oil pull-out and the drawers beside it; at least one cabinet between it and the sink; not against a
//              tall unit (450 mm)
//   sink       under a window, when the wall units fit without that stretch of wall
//   wall units over the base run, never over the hob (the chimney's gap, the hob unit's width) or a tall unit, clear of
//              the window, the wall corner unit in the corner; their tops on the kitchen's one top line (2,110 mm with
//              handles, 2,130 mm handleless)
//   lofts      over the whole wall, on the top line
//   counter    over each stretch of base units; a sink, a hob and a chimney on their units
// It is written as a SpaceCraft home record (prototype-3/js/homes.js) that only this server holds: SpaceCraft's page,
// served here from its own folder, opens it as it opens a saved home and draws it in 2D and 3D; nothing is written to
// SpaceCraft's homes, plans or drawings (every write the page tries is taken and dropped, the record says it is a check).
// Each quote module is drawn as SpaceCraft's unit of the same code (its brand mark, the Gola and Doowup prefixes and the
// version suffixes set aside); one SpaceCraft has no unit for is drawn as the unit that does the same job, and said.
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';

const ROOT = path.resolve(import.meta.dirname, '..');
export const V3 = path.resolve(ROOT, '../SpaceCraft Alterego/prototype-3');
const CAT_FILE = path.join(V3, 'data/v2/hl_catalogue.js');
const MM = 1 / 304.8;
let CAT = null;
/** SpaceCraft's catalogue, as its page loads it on this Mac (?catalogue=v2): each unit's code, role, sizes and mount, the
 *  kitchen rules; nothing else is kept */
export function scCatalogue() {
  const t = fs.existsSync(CAT_FILE) ? fs.statSync(CAT_FILE).mtimeMs : 0; if (!t) return null;
  if (CAT?.t === t) return CAT;
  const ctx = { window: {} }; vm.createContext(ctx); vm.runInContext(fs.readFileSync(CAT_FILE, 'utf8'), ctx, { timeout: 20000 });
  const C = ctx.window.HL_CATALOGUE ?? {}, items = (C.items ?? []).map((x) => ({ id: x.id, code: x.code, module: x.module, aliases: x.aliases ?? [], role: x.role ?? '', group: x.group, room: x.room, w: x.w_mm, d: x.d_mm, h: x.h_mm, mount: x.mount_mm ?? 0, sizes: x.sizes ? { w: x.sizes.w ?? null, h: x.sizes.h ?? null, d: x.sizes.d ?? null } : null, closed: !!x.closed, offer: !!x.offer_only }));
  const byCode = new Map(); for (const x of items) for (const k of [x.code, x.module, ...x.aliases]) if (k) { const kk = norm(k); (byCode.get(kk) ?? byCode.set(kk, []).get(kk)).push(x); }
  CAT = { t, items, byCode, byId: new Map(items.map((x) => [x.id, x])), rules: C.rules?.kitchen ?? {}, release: C.release ?? null };
  return CAT;
}
const norm = (s) => String(s ?? '').toUpperCase().replace(/&/g, '-').replace(/\s+/g, '-');
/** the codes a quote module may go by in SpaceCraft: as it is, without its brand mark, without the Gola or Doowup prefix,
 *  without a version or size suffix */
function codesOf(code) {
  const a = norm(code), b = a.replace(/-(DC|QP)$/, ''), c = b.replace(/^(GP-|DW-|GOLA-)+/, ''), d = c.replace(/(-(REGULAR|NBB|V1|100|S|SE1|150|WB))+$/, '');
  return [...new Set([a, b, `GOLA-${c}`, c, d])];
}
const inRange = (r, v) => r && v >= r.min - 0.5 && v <= r.max + 0.5;
/** the SpaceCraft unit a quote module is drawn as: its own code, else the unit that does its job in its place */
const ROLES = {
  floor: { corner: ['kCorner', 'kCornerBlindL', 'kCornerBlindR'], sink: ['kSink'], hob: ['kHob'], drawers: ['kBaseDrawer', 'golaDrawer2'], 'pull-out': ['kPullout'], appliance: ['kMicroOvenTall', 'kPantry'], tall: ['kPantry', 'kTall'], _: ['kBase'] },
  wall: { corner: ['kWallCorner'], 'lift-up': ['kWallLift'], glass: ['kWallGlass'], open: ['kWallSmall'], purifier: ['kAqua'], _: ['kWall', 'kWallSmall'] },
  loft: { _: ['loft2', 'loft1'] },
};
function drawAs(C, code, w, row, job, tall) {
  for (const k of codesOf(code)) {
    const xs = C.byCode.get(k); if (!xs?.length) continue;
    const ok = xs.filter((x) => !x.closed), pool = ok.length ? ok : xs;
    const best = pool.find((x) => inRange(x.sizes?.w, w)) ?? [...pool].sort((p, q) => Math.abs(p.w - w) - Math.abs(q.w - w))[0];
    return { item: best, exact: k === norm(code) || k === codesOf(code)[1] };
  }
  const roles = (tall && row === 'floor' ? ROLES.floor.tall : ROLES[row][job] ?? ROLES[row]._);
  for (const r of roles) { const xs = C.items.filter((x) => x.role === r && !x.closed); const x = xs.find((y) => inRange(y.sizes?.w, w) && !y.offer) ?? xs.find((y) => inRange(y.sizes?.w, w)) ?? xs[0]; if (x) return { item: x, exact: false, role: r }; }
  return null;
}

/** the kitchen as a SpaceCraft home record, laid by v3's rules; fit is the room check (src/roomfit.mjs fitRoom) */
export function kitchenHome(id, fit, { stand = false } = {}) {
  const C = scCatalogue(); if (!C) throw new Error("SpaceCraft's catalogue is not on this Mac");
  const K = C.rules, gola = fit.cabinets.some((c) => c.gola), TOP = (gola ? K.topLineMm?.gola : K.topLineMm?.handle) ?? 2110;
  const moves = [], notes = [];
  // what is drawn: each quote cabinet, or A's stand-ins for one outside A
  const units = [];
  for (const c of fit.cabinets) {
    const row = c.cat === 'Loft' ? 'loft' : c.v === 'Wall' ? 'wall' : 'floor', tall = c.v === 'Tall';
    const swap = stand && c.t !== 'A' && c.alt?.use?.length && c.alt.kind !== 'none' && c.alt.use[0].code;
    const parts = swap ? c.alt.use.map((u) => ({ code: u.code, w: u.w ?? c.w, mark: 'stand' })) : [{ code: c.code, w: c.w, mark: c.t === 'A' ? 'A' : c.t === 'B' ? 'B' : 'out' }];
    for (const p of parts) {
      const d = drawAs(C, p.code, p.w, row, c.job, tall); if (!d) { notes.push(`${p.code}: SpaceCraft has nothing to draw it with`); continue; }
      units.push({ i: c.i, code: p.code, w: p.w, quoteH: c.h, row, tall, job: c.job, leg: c.leg ?? 0, corner: c.corner ?? null, mark: p.mark, item: d.item, exact: d.exact });
    }
  }
  const n = Math.max(1, fit.walls?.n ?? 1), legs = Array.from({ length: n }, (_, k) => units.filter((u) => u.row === 'floor' && u.leg === k));
  // ---- each wall's floor units in v3's order
  const quoteOrder = (xs) => xs.map((u) => u.i).join(',');
  for (let k = 0; k < n; k++) {
    const list = legs[k], before = quoteOrder(list), cS = k > 0, cE = k < n - 1;
    const corners = list.filter((u) => u.job === 'corner' && !u.tall), talls = list.filter((u) => u.tall && u.job !== 'corner');
    let mid = list.filter((u) => !corners.includes(u) && !talls.includes(u));
    const startC = [], endC = [];
    for (const c of corners) { if (c.corner === 'start' && cS && !startC.length) startC.push(c); else if (c.corner === 'end' && cE && !endC.length) endC.push(c); else if (cS && !startC.length) startC.push(c); else if (cE && !endC.length) endC.push(c); else mid.push(c); }
    // the hob with its pull-out and drawers, the sink at least one cabinet from it
    const hob = mid.find((u) => u.job === 'hob');
    if (hob) {
      const po = mid.find((u) => u.job === 'pull-out'), dr = mid.find((u) => u.job === 'drawers'), at = mid.indexOf(hob);
      const rest = mid.filter((u) => u !== hob && u !== po && u !== dr), cut = Math.min(at, rest.length);
      mid = [...rest.slice(0, cut), ...[po, hob, dr].filter(Boolean), ...rest.slice(cut)];
      if ((po || dr) && quoteOrder(mid) !== quoteOrder(list.filter((u) => mid.includes(u)))) moves.push(`Wall ${k + 1}: the pull-out and drawers beside the hob`);
      const iS = mid.findIndex((u) => u.job === 'sink'), iH = mid.indexOf(hob);
      if (iS >= 0 && Math.abs(iS - iH) === 1 && mid.length > 2) { const [sk] = mid.splice(iS, 1); if (iS < iH) mid.unshift(sk); else mid.push(sk); if (Math.abs(mid.indexOf(sk) - mid.indexOf(hob)) > 1) moves.push(`Wall ${k + 1}: the sink moved away from the hob, at least one cabinet between them`); }
    }
    // tall units at the run's open end: the start of the first wall of an L or U, else the end
    const tallsFirst = !cS && cE;
    // the hob kept 450 mm from a tall unit: a cabinet between them when it stands against one
    if (hob && talls.length && mid.length > 1) {
      const edge = tallsFirst ? 0 : mid.length - 1;
      if (mid[edge] === hob) { const j = tallsFirst ? mid.findIndex((x, q) => q > 0 && x.job !== 'sink') : mid.findLastIndex((x, q) => q < edge && x.job !== 'sink'); if (j >= 0) { const [m] = mid.splice(j, 1); if (tallsFirst) mid.unshift(m); else mid.push(m); moves.push(`Wall ${k + 1}: a cabinet put between the hob and the tall unit (450 mm)`); } }
    }
    const seq = [...startC, ...(tallsFirst ? talls : []), ...mid, ...(tallsFirst ? [] : talls), ...endC];
    if (startC.length && list.indexOf(startC[0]) !== 0) moves.push(`Wall ${k + 1}: ${startC[0].code} moved into the corner`);
    if (endC.length && list.indexOf(endC[0]) !== list.length - 1) moves.push(`Wall ${k + 1}: ${endC[0].code} moved into the corner`);
    for (const t of talls) if (seq.indexOf(t) !== list.indexOf(t)) moves.push(`Wall ${k + 1}: the tall unit ${t.code} moved to the open end of the run`);
    if (quoteOrder(seq) !== before && !moves.some((x) => x.startsWith(`Wall ${k + 1}`))) moves.push(`Wall ${k + 1}: cabinets reordered`);
    legs[k] = seq;
  }
  // ---- each wall's run, depth and the room
  const len = legs.map((L) => L.reduce((s, u) => s + u.w, 0)), dep = legs.map((L) => Math.max(0, ...L.map((u) => u.item.d)));
  const sides = n >= 3 ? ['left', 'back', 'right'] : n === 2 ? (len[0] >= len[1] ? ['back', 'right'] : ['left', 'back']) : ['back'];
  const into = (k) => (legs[k + 1]?.[0]?.job === 'corner' ? k + 1 : legs[k]?.at(-1)?.job === 'corner' ? k : k + 1);
  const L = sides.indexOf('left'), B = sides.indexOf('back'), R = sides.indexOf('right');
  const sB = L >= 0 && into(L) !== B ? dep[L] : 0, eB = sB + len[B];
  const zEnd = L >= 0 && into(L) === B ? dep[B] : 0;
  const xR = R >= 0 ? (into(B) === B ? eB : eB + dep[R]) : eB, zS = R >= 0 && into(B) === B ? dep[B] : 0;
  const W = Math.max(xR, L >= 0 ? dep[L] + 900 : 0, 1500), front = Math.max(dep[B], L >= 0 ? zEnd + len[L] : 0, R >= 0 ? zS + len[R] : 0), H = front + (n === 1 ? 1500 : 900);
  if (L >= 0 && R >= 0) { const aisle = xR - dep[L] - dep[R]; if (aisle < (K.aisleFt ?? 3) * 304.8 - 1) notes.push(`The aisle between the side runs is ${Math.round(aisle)} mm, under SpaceCraft's ${K.aisleFt ?? 3} ft`); }
  // a place on wall k, a from the run's start (walking left, back, right), the unit's depth d: its centre and rotation
  const at = (k, a, w, d) => { const s = sides[k];
    if (s === 'back') return { x: sB + a + w / 2, y: d / 2, rot: 0 };
    if (s === 'left') return { x: d / 2, y: zEnd + len[k] - a - w / 2, rot: 270 };
    return { x: xR - d / 2, y: zS + a + w / 2, rot: 90 }; };
  // the corner ends of each wall (a positions), for its wall corner unit and its wall units
  const cornerEnds = (k) => [...(k > 0 ? ['start'] : []), ...(k < n - 1 ? ['end'] : [])];
  // ---- floor units, the counter over each stretch of base units, the sink, hob and chimney on theirs
  const placed = [], fixtures = [];
  legs.forEach((seq, k) => {
    let a = 0, run = null;
    const endRun = () => { if (run && run.b - run.a > 150) fixtures.push({ t: 'hlCounter', ...at(k, run.a, run.b - run.a, 600), w: run.b - run.a, d: 600, h: 20 }); run = null; };
    for (const u of seq) {
      u.a = a; placed.push({ u, k, ...at(k, a, u.w, u.item.d) });
      if (u.tall) endRun(); else { run ??= { a, b: a }; run.b = a + u.w; }
      if (u.job === 'sink') fixtures.push({ t: 'sink', ...at(k, a, u.w, u.item.d + 116), w: 823, d: 488, h: 30 });
      if (u.job === 'hob') { fixtures.push({ t: 'hob', ...at(k, a, u.w, u.item.d + 55), w: 762, d: 549, h: 30 }); fixtures.push({ t: 'chimney', ...at(k, a, u.w, 427), w: 762, d: 427, h: 457, mount: TOP - 457 }); }
      a += u.w;
    }
    endRun();
  });
  // ---- wall units: over the base run, clear of the hob, tall units and the sink's window; the corner unit in the corner
  const walls = units.filter((u) => u.row === 'wall'), lofts = units.filter((u) => u.row === 'loft');
  const free = legs.map((seq, k) => { const cut = []; for (const u of seq) { if (u.job === 'hob' || u.tall) cut.push([u.a, u.a + u.w]); } return { k, cut, sink: seq.filter((u) => u.job === 'sink').map((u) => [u.a, u.a + u.w]) }; });
  const spans = (k, withSink) => { const cut = [...free[k].cut, ...(withSink ? free[k].sink : [])].sort((p, q) => p[0] - q[0]), out = []; let x = 0; for (const [p, q] of cut) { if (p > x) out.push([x, p]); x = Math.max(x, q); } if (len[k] > x) out.push([x, len[k]]); return out; };
  const totalW = walls.reduce((s, u) => s + u.w, 0), cap = (withSink) => legs.reduce((s, _, k) => s + spans(k, withSink).reduce((t, [p, q]) => t + q - p, 0), 0);
  const windowed = free.some((f) => f.sink.length) && totalW <= cap(true);
  const wc = walls.filter((u) => u.job === 'corner'), plainW = walls.filter((u) => u.job !== 'corner');
  const used = legs.map(() => []); const take = (k, p, q) => used[k].push([p, q]);
  const hang = (u, k, a, top = TOP) => { const h = inRange(u.item.sizes?.h, u.quoteH) ? u.quoteH : u.item.h; u.h = h; u.a = a; placed.push({ u, k, mount: top - h, ...at(k, a, u.w, u.item.d) }); take(k, a, a + u.w); };
  // the wall corner units into the corners, one each
  const corners = []; for (let k = 0; k < n - 1; k++) corners.push([k, 'end'], [k + 1, 'start']);
  const clear = (k, p, q) => !free[k].cut.some(([x, y]) => y > p + 1 && x < q - 1) && !used[k].some(([x, y]) => y > p + 1 && x < q - 1);
  for (const u of wc) { const c = corners.findIndex(([k, e]) => legs[k].length && (e === 'start' ? clear(k, 0, u.w) : clear(k, len[k] - u.w, len[k]))); if (c < 0) { plainW.push(u); continue; } const [k, e] = corners.splice(c, 1)[0]; hang(u, k, e === 'start' ? 0 : len[k] - u.w); }
  // the rest in quote order, on their own wall first, from its corner end, in the stretches left
  let past = 0;
  for (const u of plainW) {
    const order = [u.leg, ...legs.map((_, k) => k).filter((k) => k !== u.leg)].filter((k) => k < n);
    let done = false;
    for (const k of order) {
      const fromEnd = cornerEnds(k).includes('end') && !cornerEnds(k).includes('start');
      for (const [p, q] of spans(k, windowed)) {
        const busy = used[k].filter(([x, y]) => y > p && x < q).sort((m, o) => m[0] - o[0]);
        // the first gap in this stretch the unit fits, from its corner end
        const gaps = []; let x = p; for (const [s, e] of busy) { if (s > x) gaps.push([x, s]); x = Math.max(x, e); } if (q > x) gaps.push([x, q]);
        const g = (fromEnd ? gaps.slice().reverse() : gaps).find(([s, e]) => e - s >= u.w - 1);
        if (g) { hang(u, k, fromEnd ? g[1] - u.w : g[0]); done = true; break; }
      }
      if (done) break;
    }
    if (!done) { const k = n - 1, a = sides[k] === 'left' ? -past - u.w : len[k] + past; past += u.w; hang(u, k, a); }
  }
  if (past) notes.push(`No room over the base runs for ${Math.round(past)} mm of wall units, kept clear of the hob and tall units${windowed ? '' : ' (the sink kept no window)'}: drawn past the end of the run`);
  // ---- lofts: over the whole wall, on the top line, from the corner end
  const loftUsed = legs.map(() => 0); let loftPast = 0;
  for (const u of lofts) {
    const order = [u.leg, ...legs.map((_, k) => k).filter((k) => k !== u.leg)].filter((k) => k < n);
    const k = order.find((q) => loftUsed[q] + u.w <= len[q] + 150);
    if (k == null) { const kk = n - 1; hangLoft(u, kk, len[kk] + loftPast); loftPast += u.w; continue; }
    const fromEnd = cornerEnds(k).includes('end') && !cornerEnds(k).includes('start');
    hangLoft(u, k, fromEnd ? len[k] - loftUsed[k] - u.w : loftUsed[k]); loftUsed[k] += u.w;
  }
  function hangLoft(u, k, a) { const h = inRange(u.item.sizes?.h, u.quoteH) ? u.quoteH : u.item.h; u.h = h; u.a = a; placed.push({ u, k, mount: TOP, ...at(k, a, u.w, u.item.d) }); }
  if (loftPast) notes.push(`${Math.round(loftPast)} mm of lofts more than the walls hold: drawn past the end of the run`);
  // ---- the plan: one kitchen, its door on the open side, a window over the sink
  const X0 = 2, Y0 = 2, ft = (mm) => Math.round(mm * MM * 1000) / 1000;
  const openings = [{ room: 0, side: 'B', off: ft(W / 2), w: 2.9, type: 'door', slide: false, open: true, passage: true, dh: 7, hinge: 'start', swing: 'in', leaf: false }];
  if (windowed) { const s = placed.find((p) => p.u.job === 'sink'); if (s) { const side = { back: 'T', left: 'L', right: 'R' }[sides[s.k]], off = side === 'T' ? s.x : s.y; openings.push({ room: 0, side, off: ft(off), w: ft(Math.max(s.u.w, 900)), type: 'window', slide: false, open: false, passage: false, sill: 3.5, head: 7 }); } }
  const modules = [
    ...placed.map((p) => ({ t: p.u.item.id, x: X0 + ft(p.x), y: Y0 + ft(p.y), rot: p.rot, wft: p.u.w * MM, dft: p.u.item.d * MM, hft: (p.u.h ?? p.u.item.h) * MM, made: { w: true, ...(p.u.h != null && p.u.h !== p.u.item.h ? { h: true } : {}) }, ...(p.mount != null ? { mount: p.mount * MM } : {}) })),
    ...fixtures.map((f) => ({ t: f.t, x: X0 + ft(f.x), y: Y0 + ft(f.y), rot: f.rot, wft: f.w * MM, dft: f.d * MM, hft: f.h * MM, ...(f.mount != null ? { mount: f.mount * MM } : {}) })),
  ];
  const record = {
    v: 1, id, catalogue: 'v2', project: { source: 'check' }, home: { label: 'Atom room check' },
    plan: { status: 'final', source: 'atom', rooms: [{ label: 'Kitchen', rtype: 'kitchen', role: 'kitchen', x: X0, y: Y0, w: ft(W), h: ft(H), paint: '#efece4' }], openings },
    design: { modules, skus: [], rugs: [] },
  };
  // each drawn unit, for marking it on the canvas: its quote number, mark and where it stands
  const drawn = placed.map((p) => ({ i: p.u.i, t: p.u.item.id, x: X0 + ft(p.x), y: Y0 + ft(p.y), mark: p.u.mark, wall: p.k + 1, as: p.u.exact ? null : p.u.item.code, row: p.u.row }));
  return { record, drawn, moves: [...new Set(moves)], notes, walls: sides, topLine: TOP, window: windowed, release: C.release };
}

// ---------- SpaceCraft's page, served from its own folder: its files, the checks' homes, every write taken and dropped
const STATIC = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.glb': 'model/gltf-binary', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp', '.svg': 'image/svg+xml', '.gif': 'image/gif', '.woff2': 'font/woff2', '.ttf': 'font/ttf', '.hdr': 'application/octet-stream' };
const V3_API = /^\/api\/(homes|plans|testplans|drawings|production|journey)(\/|$)/;
/** true when it answered: /sc/<file> from SpaceCraft's prototype-3 (never a file outside it), and the API SpaceCraft's page
 *  calls, with homeOf(id) giving a check's home record */
export function scServe(req, res, p, homeOf) {
  if (p.startsWith('/sc/')) {
    const f = path.resolve(V3, `.${decodeURIComponent(p.slice(3))}`), ext = path.extname(f);
    if (req.method !== 'GET' || !f.startsWith(V3 + path.sep) || !STATIC[ext] || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { res.writeHead(404); res.end(); return true; }
    res.writeHead(200, { 'content-type': STATIC[ext], 'cache-control': 'max-age=600' }); fs.createReadStream(f).pipe(res); return true;
  }
  if (!V3_API.test(p)) return false;
  const json = (code, b) => { res.writeHead(code, { 'content-type': 'application/json' }); res.end(JSON.stringify(b)); };
  if (req.method !== 'GET') { req.resume(); json(200, { ok: true }); return true; }   // a save, a log: taken and dropped
  const hm = p.match(/^\/api\/homes\/([a-z0-9-]{1,80})$/);
  if (hm) { let r = null; try { r = homeOf(hm[1]); } catch (e) { json(400, { error: e.message }); return true; } json(r ? 200 : 404, r ?? {}); return true; }
  if (p === '/api/homes' || p === '/api/plans' || p === '/api/testplans') { json(200, []); return true; }
  json(404, {}); return true;
}
