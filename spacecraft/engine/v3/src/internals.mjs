// SKU Creator V3, loop WI: a wardrobe's internals laid into a finished wardrobe box (loop W2, or a box of a W3 sliding
// wardrobe), as their own layer. PD, 11 Dec 2026: "internal separately through a new logic, not how it's done already".
// The box knows nothing of what goes in it; this reads the built box (its sides, bottom, top, back, the fixed shelf over any
// external drawers, the door hinges' plates) and:
//   compose(u, purpose)  turns a purpose's brief (src/rules/internals.mjs, PURPOSES) into a bay spec per bay: the divider
//                        and each bay's top half, bottom half and split, by the box's size, saying why when it falls back;
//   layInternals(u, specs) solves each bay's two stacks of zones onto the 32 mm grid (the split first, then each half),
//                        then places and drills each piece where it lands: fixed shelves with the box's joints, adjustable
//                        shelves on pins, a hanging rail on its brackets, internal drawers on the order maker's runners on
//                        packers, a divider between bays, a short upright between half hanging and half shelves, and the
//                        fittings (the pull-down lift in the rear row of holes, the trouser holder and the tie and belt
//                        pull-out on the uprights, a safe bolted through a fixed panel, a cam lock in a drawer front).
// Pure: the loop and the page share it. Returns its own parts, holes, BOM and notes; `merged(u, int)` lays them into a
// copy of the box to draw.
import { INT, FIT, LIFTS, liftOf, PLANS, PURPOSES, SPEC0, SPLIT_SHARE, SPLITS, specOf, specKey, specWords, zonesOf, zoneLeast, zoneWant, stackLeast, specMin } from './rules/internals.mjs';
import { MAKERS } from './makers.mjs';
import { jointPlaces } from './unit.mjs';
import { RULES } from './rules/kitchen-base.mjs';

const r1 = (x) => Math.round(x * 10) / 10;
const isSide = (s) => s === 'sideL' || s === 'sideR';

/** the bays of a box: one, or two either side of a divider */
export function baysOf(u, split = false) {
  // the bay floor: the top of the highest box shelf in the lower half (the fixed shelf over external drawers, or over an open unit's)
  const t = u.t, floors = u.parts.filter((p) => p.role === 'shelf' && p.box[4] < u.H / 2).map((p) => p.box[4]), base = floors.length ? Math.max(...floors) : u.bottom === 'panel' ? t : 0, top = u.H - t;
  if (!split) return [{ x0: t, x1: u.W - t, left: 'sideL', right: 'sideR', y0: r1(base), y1: top }];
  const xc = u.W / 2, b = INT.board / 2;
  return [{ x0: t, x1: r1(xc - b), left: 'sideL', right: 'divider', y0: r1(base), y1: top }, { x0: r1(xc + b), x1: u.W - t, left: 'divider', right: 'sideR', y0: r1(base), y1: top }];
}
/** what the internals keep clear at the front: 20 behind a hinged door, the door lanes in a sliding wardrobe (loop W3) */
const frontOf = (u) => { const fc = u.frontClear ?? 0; return { fc, SB: Math.max(INT.shelf.setback, fc), DB: Math.max(INT.drawer.setback, fc), VB: Math.max(INT.divider.setback, fc) }; };
const backOf = (u) => { const back = u.parts.find((p) => p.role === 'back'); return back ? back.box[5] + 2 : u.t; };
/** the depth inside, back to the doors (or their lanes); and the depth a hanger has, back to the shelves' front edge */
export const depthIn = (u) => r1(u.D - frontOf(u).fc - backOf(u));
export const hangDepth = (u) => { const back = u.parts.find((p) => p.role === 'back'); return r1(u.D - frontOf(u).SB - (back ? back.box[5] : u.t)); };
const doorsOf = (u) => u.fronts.filter((f) => f.kind === 'door').length;
export const canSplit = (u) => u.W >= INT.bay.divideFrom && (u.W - 2 * u.t - INT.board) / 2 >= INT.bay.minSplit && (u.sliding || doorsOf(u) >= 2);
const whyNoSplit = (u) => (u.W < INT.bay.divideFrom ? `a divider needs a box at least ${INT.bay.divideFrom} wide (this one ${u.W})` : !(u.sliding || doorsOf(u) >= 2) ? 'a divider needs two doors (this box has one)' : `each bay would be under ${INT.bay.minSplit} inside`);
/** the order maker's runner for a depth: the longest the depth behind the drawers' setback takes */
const runnerFor = (u) => { const M = MAKERS[u.maker], room = u.D - frontOf(u).DB - backOf(u); return [...M.lengths].reverse().find((L) => M.minDepth[L] <= room); };
const inBand = (w, k) => liftOf(k).bands.some(([a, b]) => w >= a && w <= b);
const bandWords = (k) => `${liftOf(k).bands.map(([a, b]) => `${a} to ${b}`).join(', ')} (${liftOf(k).name})`;

/** whether a bay spec fits a bay of a box, by rule, before it is solved; and why not */
export function specFits(u, s, bay = baysOf(u)[0]) {
  s = specOf(s); const why = [], cats = new Set(), no = (cat, text) => { why.push(text); cats.add(cat); };
  if (s.bad) return { ok: false, why: [`no plan ${s.bad}`], cats: ['bad'] };
  const bw = r1(bay.x1 - bay.x0), h = r1(bay.y1 - bay.y0), { top, bottom } = zonesOf(s), all = [...top, ...bottom], need = specMin(s, u.t) + 32, din = depthIn(u), hd = hangDepth(u);
  if (bw < INT.bay.minInside) no('bay', `the bay ${bw} inside, under ${INT.bay.minInside}`);
  if (s.drawers < 0 || s.drawers > INT.drawer.max) no('height', `${s.drawers} drawers: 0 to ${INT.drawer.max}`);
  if (s.lock && !s.drawers) no('lock', 'a lock needs a drawer to go in');
  if (h < need) no('height', `the bay ${h} tall, under the ${need} its zones need`);
  if (all.some((z) => ['hang', 'hang-shelves', 'lift', 'drawers', 'pullouts'].includes(z.kind)) && hd < INT.rail.minInside) no('depth', `${hd} deep inside, under the ${INT.rail.minInside} a hanger or a drawer needs`);
  if (all.some((z) => z.kind === 'drawers') && runnerFor(u) == null) no('runner', `no ${MAKERS[u.maker].name} runner fits ${r1(u.D - frontOf(u).DB - backOf(u))} deep`);
  if (s.top === 'hang-shelves' && bw < INT.column.hangMin + INT.column.shelfMin + INT.board) no('column', `half hanging and half shelves need ${INT.column.hangMin} + ${INT.column.shelfMin} + ${INT.board} inside, the bay ${bw}`);
  if (s.top === 'lift' && !inBand(bw, s.lift)) no('lift', `the lift comes for inside widths ${bandWords(s.lift)}, the bay ${bw}`);
  if (s.under === 'pullouts') { if (bw < FIT.trouser.minInsideW) no('pullouts', `the trouser holder needs ${FIT.trouser.minInsideW} inside (Hettich), the bay ${bw}`); if (din < FIT.trouser.minInsideD) no('pullouts', `the trouser holder needs ${FIT.trouser.minInsideD} deep inside (Hettich), the box ${din}`); }
  if (s.under === 'safe') { if (bw < FIT.safe.w + 2 * FIT.safe.side) no('safe', `the safe needs ${FIT.safe.w + 2 * FIT.safe.side} inside, the bay ${bw}`); if (din < FIT.safe.d) no('safe', `the safe needs ${FIT.safe.d} deep, the box ${din}`); }
  return { ok: !why.length, why, cats: [...cats] };
}
/** the named bay specs a box takes in one bay (W3's page names them) */
export function plansFor(u) { const b = baysOf(u)[0]; return Object.keys(PLANS).filter((k) => specFits(u, k, b).ok); }

// ---------------------------------------------------------------------------------------------------------------------
// The composer: a purpose's brief into a bay spec per bay
const topClaim = (h) => (h.what === 'hang' && !h.low && h.drop !== 'child') || h.what === 'lift';
const dropRank = { child: 0, short: 1, long: 2 };
/** the split a bay's spec would like, from what is in it */
function splitFor(s) {
  if (s.top === 'hang' && s.drop === 'long') return 'top';
  if (s.top === 'shelves' && (s.drawers >= 2 || ['deep', 'hang', 'child', 'safe', 'pullouts'].includes(s.under))) return 'bottom';
  return 'half';
}
/** what a set of laid internals holds, against one line of a brief (counted from the pieces laid) */
export function heldLaid(int, h) {
  const Z = int.bays.flatMap((b) => b.zones.map((z) => ({ ...z, bay: b.bay })));
  const rails = Z.filter((z) => (z.kind === 'hang' || z.kind === 'hang-shelves') && z.ok !== false);
  switch (h.what) {
    case 'hang': return h.drop === 'child' ? rails.some((z) => z.dropKind === 'child') : rails.some((z) => z.dropKind !== 'child' && dropRank[z.dropKind] >= dropRank[h.drop]);
    case 'lift': return Z.some((z) => z.kind === 'lift' && z.ok);
    case 'drawers': { const ds = Z.filter((z) => z.kind === 'drawers' && !z.deep); const n = ds.reduce((a, z) => a + z.drawers.length, 0); return n >= Math.min(h.each ? h.n * int.bays.length : h.n, INT.drawer.max * int.bays.length) && (!h.lock || ds.some((z) => z.lock)); }
    case 'deep': return Z.some((z) => z.kind === 'drawers' && z.deep && z.drawers.length);
    case 'trouser': return Z.some((z) => z.kind === 'pullouts' && z.trouser);
    case 'tie': return Z.some((z) => z.kind === 'pullouts' && z.tie);
    case 'safe': return Z.some((z) => z.kind === 'safe' && z.ok);
    case 'folded': return Z.reduce((a, z) => a + (z.shelves ?? 0), 0) >= 1;
    default: return false;
  }
}
/**
 * Compose a purpose's internals for a box.
 * @param u   the bare box (W2's, or a W3 box)
 * @param key a PURPOSES key
 * @param o   { bays: 1 | 2 } to force one bay or two
 * @returns { purpose, label, specs, split, why, held, refused }: refused (a reason) when a must can't be held
 */
export function compose(u, key, o = {}) {
  const P = PURPOSES[key]; if (!P) return { purpose: key, refused: `no purpose ${key}`, specs: [], why: [] };
  const wantTwo = (P.bays ?? 1) >= 2 || P.holds.filter(topClaim).length >= 2;
  const tries = o.bays ? [o.bays] : wantTwo ? [2, 1] : [1, 2];
  let best = null;
  for (const n of tries) {
    if (n === 2 && !canSplit(u)) continue;
    const c = composeIn(u, P, key, n, o), score = c.refused ? -1 : c.held.reduce((a, h, i) => a + (h.held ? (h.must ? 1000 : P.holds.length - i) : 0), 0);
    if (!best || score > best.score) best = { ...c, score };
  }
  if (!best) best = { ...composeIn(u, P, key, 1, o), score: 0 };
  if ((o.bays === 2 || (!o.bays && wantTwo)) && !best.split) best.why.unshift(`one bay: ${canSplit(u) ? 'two bays hold less' : whyNoSplit(u)}`);
  else if (best.split && !wantTwo && !o.bays) best.why.unshift(`two bays: the box is ${u.W} wide and a divider lets the bays hold more of it`);
  delete best.score; return best;
}
function composeIn(u, P, key, n, o = {}) {
  const why = [], holds = P.holds, lostWhy = {};
  const bays = baysOf(u, n === 2), specs = bays.map(() => ({ ...SPEC0 })), claim = bays.map(() => ({})); // claim[bay][element] = the hold's index
  const say = (i, text) => why.push(`${n > 1 ? `bay ${i + 1}: ` : ''}${text}`);
  const load = (i) => Object.keys(claim[i]).length;
  // a free element in the bay that carries least so far (the first on a tie)
  const free = (el, pick = () => true) => specs.map((s, i) => i).filter((i) => claim[i][el] == null && pick(specs[i], i)).sort((a, b) => load(a) - load(b) || a - b)[0] ?? -1;
  holds.forEach((h, hi) => {
    if (topClaim(h)) {
      const i = free('top');
      if (i < 0) {
        // no bay left with its top free: a second rail joins the first at the longer drop
        const j = specs.findIndex((s) => ['hang', 'hang-shelves'].includes(s.top));
        if (h.what === 'hang' && j >= 0) { if (dropRank[h.drop] > dropRank[specs[j].drop]) { specs[j].drop = h.drop; claim[j].drop = hi; say(j, `one rail at the ${h.drop === 'long' ? "coat's 1,400" : "shirt's 900"} drop holds ${h.for} too`); } else say(j, `${h.for} share the one rail`); }
        else { why.push(`${h.for}: no bay left for it`); lostWhy[hi] = ['no bay left for it']; }
        return;
      }
      specs[i].top = h.what === 'lift' ? 'lift' : h.half ? 'hang-shelves' : 'hang'; specs[i].drop = h.drop ?? 'short'; if (h.what === 'lift') specs[i].lift = LIFTS[o.lift] ? o.lift : 'hettich'; claim[i].top = hi; claim[i].drop = hi;
      return;
    }
    if (h.what === 'hang') { // a low rail, under the drawers: a child's, or a second rail under a lift
      const a = free('under', (s) => s.top !== 'hang' && s.top !== 'hang-shelves'), k = a >= 0 ? a : free('under');
      if (k < 0) { why.push(`${h.for}: no bay left for a low rail`); lostWhy[hi] = ['no bay left for a low rail']; return; }
      specs[k].under = h.drop === 'child' ? 'child' : 'hang'; claim[k].under = hi; return;
    }
    if (h.what === 'drawers') {
      // n drawers (each: n in every bay), filling the bay with no hanging first, then the next, at most 3 a bay
      const order = specs.map((s, i) => i).sort((a, b) => (claim[a].top != null) - (claim[b].top != null) || a - b);
      let left = h.each ? h.n * specs.length : h.n;
      for (const i of order) { const s = specs[i]; if (!left) break; const give = Math.min(INT.drawer.max - s.drawers, h.each ? h.n : left); if (give > 0) { s.drawers += give; left -= give; claim[i].drawers ??= hi; if (h.lock && !specs.some((x) => x.lock)) { s.lock = true; claim[i].lock = hi; } } }
      if (left) why.push(`${left} of the drawers for ${h.for}: at most ${INT.drawer.max} a bay`);
      return;
    }
    if (['deep', 'trouser', 'tie', 'safe'].includes(h.what)) {
      const under = h.what === 'deep' ? 'deep' : h.what === 'safe' ? 'safe' : 'pullouts';
      const same = specs.findIndex((s) => s.under === under), i = same >= 0 ? same : (() => { const a = free('under', (s, k) => claim[k].top == null); return a >= 0 ? a : free('under'); })();
      if (i < 0) { why.push(`${h.for}: every bay's bottom half is taken`); lostWhy[hi] = ["every bay's bottom half is taken"]; return; }
      if (same < 0) { specs[i].under = under; claim[i].under = hi; }
      return;
    }
  });
  // folded clothes go on what shelves are left (shelves are every bay's default): a folded line claims them last
  holds.forEach((h, hi) => { if (h.what !== 'folded') return; const i = specs.findIndex((s, k) => s.under === 'shelves' && claim[k].under == null && (!h.high || s.top === 'shelves')); if (i >= 0) claim[i].under = hi; });
  specs.forEach((s) => { s.split = splitFor(s); });
  // does a bay fit: by rule first, then solved onto the grid with the others as they stand
  const fits = (i) => { const f = specFits(u, specs[i], bays[i]); if (!f.ok) return f; const b = layInternals(u, specs).bays[i]; return b.fit ? { ok: true, why: [], cats: [] } : { ok: false, why: b.why.length ? b.why : ['it does not solve onto the grid'], cats: ['grid'] }; };
  // fall back, bay by bay, until each fits: the lowest priority first (what nothing asked for, then the brief's last line)
  specs.forEach((s, i) => {
    const liftsTried = new Set([s.lift]); // a lift that won't go: the other maker's before giving the lift up
    for (let guard = 0; guard < 24; guard++) {
      const f = fits(i); if (f.ok) break;
      // the steps that answer what failed, the lowest priority first (what nothing asked for, then the brief's last line)
      const pri = (el) => claim[i][el === 'lift' ? 'top' : el] ?? Infinity, forWhat = (el) => (pri(el) === Infinity ? '' : ` for ${holds[pri(el)].for}`), hits = (cs) => cs.some((c) => f.cats.includes(c));
      const GEN = ['height', 'grid', 'depth', 'runner'];
      const steps = [
        { el: 'under', can: () => s.under !== 'none' && !(s.under === 'shelves' && s.drawers === 0 && s.top === 'shelves'), cats: [...GEN, s.under === 'pullouts' ? 'pullouts' : s.under === 'safe' ? 'safe' : ''], go: () => { const was = s.under; s.under = ['shelves', 'hang', 'child'].includes(was) ? 'none' : 'shelves'; return `${was === 'shelves' ? 'no shelves' : `no ${({ deep: 'deep drawers', pullouts: 'pull-outs', safe: 'safe', hang: 'second rail', child: "child's rail" })[was]}`} under${forWhat('under')}, ${s.under === 'shelves' ? 'shelves in its place' : 'nothing there'}`; } },
        { el: 'drawers', can: () => s.drawers > (s.lock ? 1 : 0), cats: GEN, go: () => { s.drawers--; return `${s.drawers} drawer${s.drawers === 1 ? '' : 's'}${forWhat('drawers')}, not ${s.drawers + 1}`; } },
        { el: 'drawers', can: () => s.lock && s.drawers === 1, cats: [...GEN, 'lock'], go: () => { s.lock = false; s.drawers = 0; return `no locked drawer${forWhat('drawers')}`; } },
        { el: 'top', can: () => s.top === 'hang-shelves', cats: ['column', 'height', 'grid'], go: () => { s.top = 'hang'; return 'full hanging, not half hanging and half shelves'; } },
        { el: 'lift', can: () => s.top === 'lift' && Object.keys(LIFTS).some((k) => !liftsTried.has(k)), cats: ['lift', 'height', 'grid'], go: () => { const was = s.lift; s.lift = Object.keys(LIFTS).find((k) => !liftsTried.has(k)); liftsTried.add(s.lift); return `${liftOf(s.lift).name}, not ${liftOf(was).name}`; } },
        { el: 'top', can: () => s.top === 'lift', cats: ['lift', 'height', 'grid'], go: () => { s.top = 'hang'; s.drop = 'short'; return 'a fixed rail, not the lift'; } },
        { el: 'drop', can: () => ['hang', 'hang-shelves'].includes(s.top) && s.drop === 'long', cats: ['height', 'grid'], go: () => { s.drop = 'short'; return `a shirt's 900 drop${forWhat('drop')}, not a coat's 1,400`; } },
        { el: 'top', can: () => s.top === 'hang', cats: GEN, go: () => { s.top = 'shelves'; return `no hanging${forWhat('top')}`; } },
      ].filter((x) => x.can() && hits(x.cats)).sort((a, b) => pri(b.el) - pri(a.el));
      const did = steps[0]?.go() ?? null;
      if (did && pri(steps[0].el) !== Infinity) (lostWhy[pri(steps[0].el)] ??= []).push(`${did}: ${f.why[0]}`);
      if (!did) { say(i, `nothing fits: ${f.why.join('; ')}`); for (const el of ['top', 'under', 'drawers']) if (claim[i][el] != null) (lostWhy[claim[i][el]] ??= []).push(f.why[0]); break; }
      s.split = splitFor(s);
      say(i, `${did}: ${f.why[0]}`);
    }
  });
  const trial = layInternals(u, specs), held = holds.map((h) => ({ ...h, held: heldLaid(trial, h) })), lost = held.filter((h) => h.must && !h.held);
  for (const h of held.filter((x) => !x.must && !x.held)) if (!why.some((w) => w.includes(h.for))) why.push(`${h.for}: not held`);
  const ok = trial.bays.every((b) => b.fit);
  const lostText = lost.map((h) => { const k = holds.indexOf(holds.find((x) => x.for === h.for && x.what === h.what)); return `${h.for} (${(lostWhy[k] ?? [why.find((w) => w.includes(h.for)) ?? 'not held when laid']).at(-1)})`; });
  return { purpose: key, label: P.label, specs, split: n === 2, why, held, refused: lost.length ? `it can't hold ${lostText.join('; or ')}` : !ok ? `a bay can't be filled: ${trial.bays.filter((b) => !b.fit).map((b) => b.why[0]).join('; ')}` : null };
}
/** the purposes a box takes, and why each other one is refused */
export function purposesFor(u) { const ok = [], refused = {}; for (const k of Object.keys(PURPOSES)) { const c = compose(u, k); if (c.refused) refused[k] = c.refused; else ok.push(k); } return { ok, refused }; }

// ---------------------------------------------------------------------------------------------------------------------
/**
 * Lay internals into a built wardrobe box.
 * @param u     a W2 unit (buildUnit's result), or a W3 box
 * @param plans one bay spec per bay (a spec, or a PLANS key): ['hang'] or, split by a divider, [specA, specB]
 * @param meta  what composed it, kept on the result ({ purpose, why, held })
 */
export function layInternals(u, plans, meta = null) {
  const t = u.t, D = u.D, M = MAKERS[u.maker], specs = plans.map(specOf), split = specs.length > 1, bays = baysOf(u, split);
  const { fc, SB, DB, VB } = frontOf(u), zIn = backOf(u), dIn = r1(D - fc - zIn);
  const parts = [], holes = [], notes = [], bom = [], zones = [];
  // the hinge plates on each side (side holes in pairs 32 apart on the hinge row): their centres
  const plates = {}, plateC = {};
  for (const s of ['L', 'R']) { const vs = u.side[s].holes.filter((h) => h.purpose === 'hinge plate').map((h) => h.v).sort((a, b) => a - b); plates[`side${s}`] = vs; const c = []; for (let i = 0; i + 1 < vs.length; i += 2) c.push((vs[i] + vs[i + 1]) / 2); plateC[`side${s}`] = c; }
  const pc = (s) => plateC[s] ?? [];
  const hole = (on, purpose, uu, v, dia, depth, face) => holes.push({ on, purpose, u: r1(uu), v: r1(v), dia, depth, ...(face ? { face } : {}) });
  // an upright between bays or columns has two faces: a bay's holes go on the face toward it
  const faceOf = (bay, s) => (isSide(s) ? null : s === bay.left ? 'R' : 'L');
  // on such an upright, a line keeps 12 clear of the holes the other side put on its far face; a shelf's pins may share
  // the other's exact holes (drilled through, one double pin carrying both shelves)
  const clearMid = (v, bay, pin) => [bay.left, bay.right].filter((s) => !isSide(s)).every((s) => holes.filter((h) => h.on === s && h.face && h.face !== faceOf(bay, s) && h.u != null).every((h) => Math.abs(h.v - v) >= 12 || (pin && h.purpose === 'shelf pin' && Math.abs(h.v - v) < 0.5)));
  const clearFixed = (v, bay) => clearMid(v, bay, false) && [bay.left, bay.right].every((s) => pc(s).every((c) => Math.abs(c - v) > INT.fixed.hingeClear));
  const clearShelf = (v, bay) => clearMid(v, bay, true) && [bay.left, bay.right].every((s) => pc(s).every((c) => v + INT.shelf.pinAbove + t < c - INT.plate.h / 2 || v + INT.shelf.pinAbove > c + INT.plate.h / 2));
  const clearBand = (lo, hi, bay, sides = [bay.left, bay.right]) => sides.every((s) => pc(s).every((c) => hi < c - INT.plate.h / 2 - 2 || lo > c + INT.plate.h / 2 + 2)); // a fitting on an upright: clear of a hinge plate's body
  const lines = u.lines;
  // the fixed panels the internals stand on and hang from: the box's (bottom, top, a box shelf) and their own
  const fixedP = u.parts.filter((p) => ['bottom', 'top'].includes(p.id) || p.role === 'shelf').map((p) => ({ id: p.id, y0: p.box[1], y1: p.box[4], x0: p.box[0], x1: p.box[3] }));
  const floorAt = (y, x) => fixedP.find((p) => Math.abs(p.y1 - y) < 0.6 && p.x0 <= x + 0.5 && p.x1 >= x - 0.5);
  const ceilAt = (y, x) => fixedP.find((p) => Math.abs(p.y0 - y) < 0.6 && p.x0 <= x + 0.5 && p.x1 >= x - 0.5);
  // an upright jointed into the panels over and under it: the box's cam, bolt and dowel
  const jointUpright = (id, xc, y0, y1, zf) => {
    const below = floorAt(y0, xc)?.id ?? 'bottom', above = ceilAt(y1, xc)?.id ?? 'top';
    for (const { at, dowel } of jointPlaces(D - zf, D - zIn, RULES)) for (const [part, y, dir] of [[below, y0, 1], [above, y1, -1]]) {
      holes.push({ on: part, purpose: 'joint bolt', at: [xc, y, D - at], n: [0, dir, 0], dia: RULES.joint.bolt.dia, depth: RULES.joint.bolt.depth });
      holes.push({ on: part, purpose: 'dowel', at: [xc, y, D - dowel], n: [0, dir, 0], dia: RULES.joint.dowelFace.dia, depth: RULES.joint.dowelFace.depth });
      holes.push({ on: id, purpose: 'joint cam', at: [xc - INT.board / 2, y + dir * RULES.joint.cam.fromEdge, D - at], n: [-1, 0, 0], dia: RULES.joint.cam.dia, depth: RULES.joint.cam.depth });
    }
    return { below, above };
  };
  // a divider: bay floor to the top, the box's joints into what it stands on and under the top
  if (split) {
    const xc = u.W / 2, y0 = bays[0].y0, y1 = bays[0].y1, zf = D - VB;
    parts.push({ id: 'divider', role: 'partition', name: 'Divider', board: INT.board, box: [r1(xc - INT.board / 2), y0, zIn, r1(xc + INT.board / 2), y1, zf] });
    jointUpright('divider', xc, y0, y1, zf);
    bom.push({ item: 'Divider', qty: 1, size: `${r1(y1 - y0)} x ${r1(zf - zIn)} x ${INT.board}` });
  }
  // the grid lines a stack of drawers' runners take, up from a zone's floor (as many as fit, at most n)
  const drawerLines = (z, y0, y1) => { const front = z.deep ? INT.drawer.deep.front : INT.drawer.front, pitch = z.deep ? INT.drawer.deep.pitch : INT.drawer.pitch, out = []; let v = lines.find((x) => x - INT.drawer.runnerUp >= y0 + 2); for (let k = 0; k < z.n; k++) { if (v == null || v - INT.drawer.runnerUp + front > y1 - 2) break; out.push(v); v = lines.find((x) => x >= v + pitch - 0.01); } return out; };
  // the trouser holder's screw line: the highest under the zone's top, its body clear of the left upright's hinge plates
  const trouserLine = (y0, y1, bay) => lines.filter((v) => v + FIT.trouser.h / 2 <= y1 - 10 && v - FIT.trouser.h / 2 >= y0 + 2 && clearBand(v - FIT.trouser.h / 2, v + FIT.trouser.h / 2, bay, [bay.left]) && clearMid(v, bay, false)).at(-1);
  // a lift's place in its zone: its holes on the grid and where its rail hangs, or null when it can't go in
  //   Häfele: each arm's bracket on the top 2 grid lines of the zone in the rear row, the rail railBelow under the top
  //   Hettich Duo Lift: the housing's top at least fixBelowTop under the panel over it, its 2 holes on the front row (37)
  //   clear of the hinge plates' holes there, the raised rail railOverHousing over the housing's top (from the CAD)
  const liftPlace = (z, y0, y1, bay) => {
    const L = liftOf(z.maker);
    if (L.row === 'rear') { const top2 = lines.filter((v) => v <= y1 - 40 && v - 32 >= y0).slice(-L.holes); return top2.length === L.holes ? { L, holes: top2, rail: r1(y1 - L.railBelow), u: u.rows.at(-1) } : null; }
    const clearPlates = (v) => [bay.left, bay.right].every((sd) => (plates[sd] ?? []).every((pv) => Math.abs(pv - v) >= 12)) && clearMid(v, bay, false);
    const v = lines.filter((x) => x + L.holeUnderTop <= y1 - L.fixBelowTop + 0.01 && x - 32 >= y0 && lines.some((w) => Math.abs(w - (x - 32)) < 0.01) && clearPlates(x) && clearPlates(x - 32)).at(-1);
    if (v == null) return null;
    const hTop = r1(v + L.holeUnderTop);
    return { L, holes: [r1(v - 32), v], rail: r1(hTop + L.railOverHousing), hTop, u: u.rows[0] };
  };
  bays.forEach((bay, bi) => {
    const s = specs[bi], bw = r1(bay.x1 - bay.x0), out = { bay: bi, plan: specKey(s), spec: s, words: specWords(s), x0: bay.x0, x1: bay.x1, zones: [], fit: true, why: [], cuts: [] };
    if (s.bad) { out.fit = false; out.why.push(`no plan ${s.bad}`); zones.push(out); return; }
    if (bw < INT.bay.minInside) { out.fit = false; out.why.push(`${bw} mm inside, under ${INT.bay.minInside}`); }
    // ---- the grid lines nearest a target, within bounds, clear of the hinges, for a fixed shelf (the nearest 6, nearest first)
    const cands = (lo, hi, target) => lines.filter((v) => v >= lo - 0.01 && v <= hi + 0.01 && clearFixed(v, bay)).sort((a, b) => Math.abs(a - target) - Math.abs(b - target)).slice(0, 6);
    // ---- can a zone's pieces go in between y0 and y1 (the same placing the pieces use below)
    const zoneOK = (z, y0, y1) => {
      const h = y1 - y0;
      if (z.kind === 'top') return h >= INT.top.min - 1;
      if (z.kind === 'hang' || z.kind === 'hang-shelves') { const y = y1 - INT.rail.below; return y - y0 >= INT.rail.drop[z.drop] - 0.5 && y + (u.plinth ?? 0) <= (z.drop === 'child' ? INT.rail.childReach : INT.rail.reach) + 0.5; }
      if (z.kind === 'lift') { const P = liftPlace(z, y0, y1, bay); return !!P && P.rail - y0 >= P.L.drop - 0.5; }
      if (z.kind === 'drawers') return drawerLines(z, y0, y1).length === z.n;
      if (z.kind === 'pullouts') { const v = trouserLine(y0, y1, bay); return v != null && v - FIT.trouser.h / 2 - y0 >= FIT.trouser.drop - 0.5; }
      if (z.kind === 'safe') return h >= FIT.safe.h + FIT.safe.clear - 0.5;
      return h >= 0;
    };
    // ---- solve one stack between lo and hi: zones above the flexible one from the top down, below it from the floor up,
    // each fixed shelf on the nearest grid line that lets every zone's pieces in
    const solve = (Z, lo0, hi0) => {
      if (!Z.length) return { stack: [], cuts: [] };
      const fi = Z.findIndex((z) => z.kind === 'shelves'), flex = fi >= 0 ? fi : Z.length - 1;
      const down = (i, lo, hi, above, cuts) => {
        if (i < flex) { const z = Z[i]; for (const g of cands(lo + stackLeast(Z.slice(i + 1), t) + t / 2, hi - zoneLeast(z) - t / 2, hi - zoneWant(z) - t / 2)) { if (!zoneOK(z, r1(g + t / 2), hi)) continue; const r = down(i + 1, lo, r1(g - t / 2), [...above, { z, y0: r1(g + t / 2), y1: hi }], [...cuts, g]); if (r) return r; } return null; }
        return up(Z.length - 1, lo, hi, above, [], cuts);
      };
      const up = (i, lo, hi, above, below, cuts) => {
        if (i <= flex) return zoneOK(Z[flex], lo, hi) ? { stack: [...above, { z: Z[flex], y0: lo, y1: hi }, ...below], cuts } : null;
        const z = Z[i]; for (const g of cands(lo + zoneLeast(z) + t / 2, hi - stackLeast(Z.slice(flex, i), t) - t / 2, lo + zoneWant(z) + t / 2)) { if (!zoneOK(z, lo, r1(g - t / 2))) continue; const r = up(i - 1, r1(g + t / 2), hi, above, [{ z, y0: lo, y1: r1(g - t / 2) }, ...below], [...cuts, g]); if (r) return r; }
        return null;
      };
      return down(0, lo0, hi0, [], []);
    };
    // ---- the split first: the fixed shelf between the halves, at the share the spec asks, moved (and said) when a half needs more
    const { top: TZ, bottom: BZ } = zonesOf(s);
    let stack = null;
    if (!BZ.length) { const r = solve(TZ, bay.y0, bay.y1); if (r) { stack = r.stack; out.cuts.push(...r.cuts); } else { out.fit = false; out.why.push('its zones do not solve onto the grid clear of the hinges'); } }
    else {
      const h = bay.y1 - bay.y0, packed = s.under === 'none', lo = bay.y0 + stackLeast(BZ, t) + t / 2, hi = bay.y1 - stackLeast(TZ, t) - t / 2;
      const target = packed ? bay.y0 + BZ.reduce((a, z) => a + zoneWant(z), 0) + (BZ.length - 1) * (t + 32) + t / 2 : bay.y0 + h * (1 - SPLIT_SHARE[s.split]);
      for (const g of lines.filter((v) => v >= lo - 0.01 && v <= hi + 0.01 && clearFixed(v, bay)).sort((a, b) => Math.abs(a - Math.min(hi, Math.max(lo, target))) - Math.abs(b - Math.min(hi, Math.max(lo, target))))) {
        const a = solve(TZ, r1(g + t / 2), bay.y1), b = solve(BZ, bay.y0, r1(g - t / 2)); if (!a || !b) continue;
        stack = [...a.stack, ...b.stack]; out.cuts.push(g, ...a.cuts, ...b.cuts); out.splitAt = g;
        if (!packed && Math.abs(g - target) > 48) out.moved = `the split at ${r1(g)}, not the ${r1(target)} ${SPLITS[s.split].toLowerCase()} gives: the ${target < g ? `bottom half needs ${stackLeast(BZ, t)}` : `top half needs ${stackLeast(TZ, t)}`}`;
        break;
      }
      if (!stack) { out.fit = false; out.why.push(`no split between ${r1(lo)} and ${r1(hi)} lets both halves onto the grid clear of the hinges`); }
    }
    if (!stack) { zones.push(out); return; }
    // ---- the fixed shelves, with the box's joints into the bay's two uprights
    const zf = D - SB, cuts = [...out.cuts].sort((a, b) => b - a);
    cuts.forEach((g, k) => {
      const id = `int${bi}f${k + 1}`;
      parts.push({ id, role: 'shelf', name: 'Fixed shelf (internals)', board: t, box: [bay.x0, r1(g - t / 2), zIn, bay.x1, r1(g + t / 2), zf] });
      fixedP.push({ id, y0: r1(g - t / 2), y1: r1(g + t / 2), x0: bay.x0, x1: bay.x1 });
      for (const { at, dowel } of jointPlaces(D - zf, D - zIn, RULES)) for (const sd of [bay.left, bay.right]) {
        hole(sd, 'joint bolt', at, g, RULES.joint.bolt.dia, RULES.joint.bolt.depth, faceOf(bay, sd)); hole(sd, 'dowel', dowel, g, RULES.joint.dowelFace.dia, RULES.joint.dowelFace.depth, faceOf(bay, sd));
      }
      bom.push({ item: 'Fixed shelf', qty: 1, size: `${bw} x ${r1(zf - zIn)} x ${t}`, fittings: `${jointPlaces(D - zf, D - zIn, RULES).length * 2} cam and bolt, as many dowels` });
    });
    // ---- each zone's pieces
    const rail = (zo, sub, y0, y1, drop, tag) => {
      // the rail hangs from the shelf over it (the zone's top), its brackets on the two uprights it spans
      const y = r1(y1 - INT.rail.below), zc = r1((zIn + D - SB) / 2), w = r1(sub.x1 - sub.x0), want = INT.rail.drop[drop], reach = drop === 'child' ? INT.rail.childReach : INT.rail.reach;
      for (const sd of [sub.left, sub.right]) for (const dz of [-INT.rail.bracket.spacing / 2, INT.rail.bracket.spacing / 2]) hole(sd, 'rail bracket', D - zc + dz, y, INT.rail.bracket.dia, INT.rail.bracket.depth, faceOf(sub, sd));
      parts.push({ id: `int${bi}rail${tag}`, role: 'fitting', name: `Hanging rail (oval tube, cut to the ${tag ? 'column' : 'bay'})`, board: 0, box: [sub.x0, r1(y - INT.rail.tube / 2), r1(zc - 12.5), sub.x1, r1(y + INT.rail.tube / 2), r1(zc + 12.5)], fitting: true });
      bom.push({ item: 'Hanging rail', qty: 1, size: `${w} long` }, { item: 'Rail bracket', qty: 2 });
      const dropNow = r1(y - y0), hd = hangDepth(u);
      Object.assign(zo, { rail: y, drop: dropNow, want, dropKind: drop, reach: r1(y + (u.plinth ?? 0)), reachMax: reach, inside: hd });
      const ok = dropNow >= want - 0.5 && y + (u.plinth ?? 0) <= reach + 0.5 && hd >= INT.rail.minInside;
      if (dropNow < want - 0.5) out.why.push(`${dropNow} mm under the rail, short of ${want}`);
      return ok;
    };
    const shelvesIn = (zo, sub, y0, y1) => {
      // as many shelves as keep minGap between them, each on the grid line nearest its even place, clear of the plates
      const h = r1(y1 - y0); let placed = null;
      for (let n = INT.shelf.max; n >= 0 && !placed; n--) {
        const got = []; let floor = y0, ok = true;
        for (let k = 1; k <= n && ok; k++) {
          const want = y0 + (k * h) / (n + 1) - INT.shelf.pinAbove - t / 2;
          const g = lines.filter((v) => clearShelf(v, sub) && v + INT.shelf.pinAbove >= floor + INT.shelf.minGap - 0.01 && v + INT.shelf.pinAbove + t <= y1 - INT.shelf.minGap + 0.01).sort((a, b) => Math.abs(a - want) - Math.abs(b - want))[0];
          if (g == null) ok = false; else { got.push(g); floor = g + INT.shelf.pinAbove + t; }
        }
        if (ok) placed = got;
      }
      const rows = [Math.max(u.rows[0], r1(SB + 17)), u.rows.at(-1)], w = r1(sub.x1 - sub.x0); // the front pins 37 behind a shelf's front edge (as the box's row)
      placed.forEach((g) => {
        parts.push({ id: `int${bi}s${parts.length}`, role: 'adjustable shelf', name: 'Shelf (internals)', board: t, box: [r1(sub.x0 + 1), r1(g + INT.shelf.pinAbove), zIn, r1(sub.x1 - 1), r1(g + INT.shelf.pinAbove + t), D - SB] });
        for (const sd of [sub.left, sub.right]) for (const uu of rows) hole(sd, 'shelf pin', uu, g, INT.shelf.pin.dia, INT.shelf.pin.depth, faceOf(sub, sd));
      });
      if (placed.length) bom.push({ item: 'Shelf', qty: placed.length, size: `${r1(w - 2)} x ${r1(D - SB - zIn)} x ${t}` }, { item: 'Shelf pin', qty: placed.length * 4 });
      if (!placed.length && h >= INT.shelf.minGap * 2) notes.push(`bay ${bi + 1}: a ${h} mm shelf zone with no shelf`);
      return placed.length;
    };
    for (const st of stack) {
      const z = st.z, h = r1(st.y1 - st.y0), zo = { kind: z.kind, y0: st.y0, y1: st.y1, h, ...(z.low ? { low: true } : {}) };
      if (z.kind === 'top') { zo.ok = h >= INT.top.min - 1; if (!zo.ok) out.why.push(`the top zone ${h} mm, under ${INT.top.min}`); }
      if (z.kind === 'hang') zo.ok = rail(zo, bay, st.y0, st.y1, z.drop, z.low ? 'low' : '');
      if (z.kind === 'shelves') { zo.shelves = shelvesIn(zo, bay, st.y0, st.y1); zo.ok = h >= 0; }
      if (z.kind === 'hang-shelves') {
        // half hanging and half shelves: a short upright between the fixed shelves over and under, jointed into both
        const shelfW = Math.max(INT.column.shelfMin, Math.min(Math.round(bw * INT.column.shelfShare), bw - INT.column.hangMin - INT.board)), hangW = r1(bw - shelfW - INT.board), id = `int${bi}col`, x0 = r1(bay.x0 + hangW), x1 = r1(x0 + INT.board), xc = r1(x0 + INT.board / 2), zfc = D - SB;
        parts.push({ id, role: 'partition', name: 'Column upright (internals)', board: INT.board, box: [x0, st.y0, zIn, x1, st.y1, zfc] });
        const on = jointUpright(id, xc, st.y0, st.y1, zfc);
        bom.push({ item: 'Column upright', qty: 1, size: `${h} x ${r1(zfc - zIn)} x ${INT.board}` });
        const hangBay = { x0: bay.x0, x1: x0, left: bay.left, right: id }, shelfBay = { x0: x1, x1: bay.x1, left: id, right: bay.right };
        const ok1 = rail(zo, hangBay, st.y0, st.y1, z.drop, 'col'), n = shelvesIn(zo, shelfBay, st.y0, st.y1);
        Object.assign(zo, { column: { hangW, shelfW: r1(bay.x1 - x1), x0, on }, shelves: n });
        zo.ok = ok1 && hangW >= INT.column.hangMin && bay.x1 - x1 >= INT.column.shelfMin - 0.5;
        if (hangW < INT.column.hangMin) out.why.push(`the hanging column ${hangW}, under ${INT.column.hangMin}`);
      }
      if (z.kind === 'lift') {
        // the pull-down lift, the bay's maker (Hettich's Duo Lift or Häfele's): a housing or arm on each upright, its holes
        // on the grid, the rail between the arms; pulled down, the rail comes within reach
        const L = liftOf(z.maker), P = liftPlace(z, st.y0, st.y1, bay), y = P ? P.rail : r1(st.y1 - L.railBelow), rowU = P ? P.u : L.row === 'front' ? u.rows[0] : u.rows.at(-1), top2 = P ? P.holes : [];
        for (const sd of [bay.left, bay.right]) for (const v of top2) hole(sd, 'lift bracket', rowU, v, L.pin.dia, L.pin.depth, faceOf(bay, sd));
        if (L.key === 'hettich') {
          // the housings as Hettich draws them (40 off the side, 180 along it, 290 tall), the rail 285 behind their front
          // edge (the CAD); the page draws the maker's mesh over them, stretched to the bay's width
          const H = L.housing, hTop = P ? P.hTop : r1(y - L.railOverHousing), zf = r1(D - Math.max(L.frontBack, fc)), zc = r1(zf - 285);
          for (const [k, sd] of [[0, bay.left], [1, bay.right]]) { const xa = k ? bay.x1 - H.proj : bay.x0; parts.push({ id: `int${bi}lift${k ? 'R' : 'L'}`, role: 'kit', tone: 'grey', name: `Lift housing (${sd})`, board: 0, box: [r1(xa), r1(hTop - H.h), r1(zf - H.d), r1(xa + H.proj), hTop, zf], ...(k ? { cadPart: L.cad } : { cad: { id: L.cad, x0: bay.x0, w: bw, top: hTop, front: zf } }) }); }
          parts.push({ id: `int${bi}liftrail`, role: 'fitting', name: 'Lift rail', board: 0, box: [r1(bay.x0 + H.proj), r1(y - INT.rail.tube / 2), r1(zc - 12.5), r1(bay.x1 - H.proj), r1(y + INT.rail.tube / 2), r1(zc + 12.5)], fitting: true, cadPart: L.cad });
        } else {
          const zc = r1((zIn + D - SB) / 2);
          for (const [k, sd] of [[0, bay.left], [1, bay.right]]) { const xa = k ? bay.x1 - L.arm.w : bay.x0, zb = D - rowU - L.arm.d / 2; parts.push({ id: `int${bi}lift${k ? 'R' : 'L'}`, role: 'kit', tone: 'steel', name: `Lift arm (${sd})`, board: 0, box: [r1(xa), r1(y - L.arm.h + 40), r1(zb), r1(xa + L.arm.w), r1(Math.min(st.y1 - 2, y + 40)), r1(zb + L.arm.d)] }); }
          parts.push({ id: `int${bi}liftrail`, role: 'fitting', name: 'Lift rail', board: 0, box: [r1(bay.x0 + L.arm.w), r1(y - INT.rail.tube / 2), r1(zc - 12.5), r1(bay.x1 - L.arm.w), r1(y + INT.rail.tube / 2), r1(zc + 12.5)], fitting: true });
        }
        bom.push({ item: L.name, qty: 1, size: `for ${bw} inside` });
        const pulled = r1(y - L.travel + (u.plinth ?? 0));
        Object.assign(zo, { maker: L.key, rail: y, drop: r1(y - st.y0), want: L.drop, band: L.bands.find(([a, b]) => bw >= a && bw <= b) ?? null, holes: top2, rowU, pulled, reach: r1(y + (u.plinth ?? 0)) });
        zo.ok = !!zo.band && top2.length === L.holes && zo.drop >= L.drop - 0.5 && pulled <= INT.rail.reach + 0.5;
        if (!zo.band) out.why.push(`no ${L.name} for ${bw} inside`);
      }
      if (z.kind === 'pullouts') {
        // the trouser holder on the left upright at the top of the zone, the tie and belt pull-out on the right beside it:
        // each screwed on a grid line, its body clear of the hinge plates
        const T = FIT.trouser, Ti = FIT.tie, zFront = D - SB, room = r1(zFront - zIn);
        const vT = trouserLine(st.y0, st.y1, bay);
        const tr = vT == null ? null : { v: vT, y0: r1(vT - T.h / 2), y1: r1(vT + T.h / 2), drop: r1(vT - T.h / 2 - st.y0) };
        if (tr) {
          parts.push({ id: `int${bi}trouser`, role: 'kit', tone: 'chrome', name: T.name, board: 0, box: [r1(bay.x0), tr.y0, r1(zFront - T.d), r1(bay.x0 + T.w), tr.y1, r1(zFront)] });
          for (const su of T.screws) hole(bay.left, 'trouser holder', SB + su, vT, T.screw.dia, T.screw.depth, faceOf(bay, bay.left));
          bom.push({ item: T.name, qty: 1 });
        } else out.why.push('no grid line for the trouser holder clear of the hinges');
        let tie = null;
        if (bw >= T.w + Ti.gap + Ti.w && room >= Ti.d) {
          const vTi = lines.filter((v) => v + Ti.h / 2 <= st.y1 - 10 && v - Ti.h / 2 >= st.y0 + 2 && clearBand(v - Ti.h / 2, v + Ti.h / 2, bay, [bay.right]) && clearMid(v, bay, false)).at(-1);
          if (vTi != null) {
            tie = { v: vTi, y0: r1(vTi - Ti.h / 2), y1: r1(vTi + Ti.h / 2) };
            parts.push({ id: `int${bi}tie`, role: 'kit', tone: 'chrome', name: Ti.name, board: 0, box: [r1(bay.x1 - Ti.w), tie.y0, r1(zFront - Ti.d), r1(bay.x1), tie.y1, r1(zFront)] });
            for (const su of Ti.screws) hole(bay.right, 'tie pull-out', SB + su, vTi, Ti.screw.dia, Ti.screw.depth, faceOf(bay, bay.right));
            bom.push({ item: Ti.name, qty: 1 });
          }
        }
        Object.assign(zo, { trouser: tr, tie, inside: bw, deep: dIn, room });
        zo.ok = !!tr && bw >= T.minInsideW && dIn >= T.minInsideD && tr.drop >= T.drop - 0.5;
        if (tr && tr.drop < T.drop - 0.5) out.why.push(`${tr.drop} under the trouser holder, short of ${T.drop}`);
      }
      if (z.kind === 'safe') {
        // the safe on the zone's floor, against the back, in the middle of the bay; bolted down through the fixed panel
        const S = FIT.safe, xc = r1((bay.x0 + bay.x1) / 2), fl = floorAt(st.y0, xc), box = [r1(xc - S.w / 2), st.y0, r1(zIn), r1(xc + S.w / 2), r1(st.y0 + S.h), r1(zIn + S.d)];
        parts.push({ id: `int${bi}safe`, role: 'kit', tone: 'grey', name: S.name, board: 0, box });
        for (const x of [box[0] + S.bolt.in, box[3] - S.bolt.in]) for (const zz of [box[2] + S.bolt.in, box[5] - S.bolt.in]) holes.push({ on: fl?.id ?? '?', purpose: 'safe bolt', at: [r1(x), st.y0, r1(zz)], n: [0, 1, 0], dia: S.bolt.dia, depth: t });
        bom.push({ item: S.name, qty: 1, size: `${S.w} x ${S.h} x ${S.d}` }, { item: 'Safe bolt (M8, through the panel)', qty: S.bolts });
        Object.assign(zo, { safe: { box, on: fl?.id ?? null, onRole: fl ? (u.parts.find((p) => p.id === fl.id)?.role ?? 'shelf') : null }, inside: bw, deep: dIn });
        zo.ok = !!fl && h >= S.h + S.clear - 0.5 && bw >= S.w + 2 * S.side && dIn >= S.d;
        if (!fl) out.why.push('the safe has no fixed panel under it');
      }
      if (z.kind === 'drawers') {
        // n drawers up from the zone's floor; each runner's screw line on a grid line; the runner the longest the depth
        // behind the setback takes; packers on both uprights carry the runners clear of the hinge plates
        const len = runnerFor(u), dz = [], front = z.deep ? INT.drawer.deep.front : INT.drawer.front, pitch = z.deep ? INT.drawer.deep.pitch : INT.drawer.pitch;
        const pk = INT.drawer.packer, dw = r1(bw - 2 * pk), tag = z.deep ? 'deep' : 'd';
        let v = lines.find((x) => x - INT.drawer.runnerUp >= st.y0 + 2);
        for (let k = 0; k < z.n; k++) {
          if (v == null || v - INT.drawer.runnerUp + front > st.y1 - 2) { out.why.push(`drawer ${k + 1} does not fit`); zo.ok = false; break; }
          const y0 = r1(v - INT.drawer.runnerUp), sideH = [...M.sides].reverse().find((sh) => sh <= front - 20) ?? M.sides[0];
          dz.push({ y0, front, runner: v, box: { w: r1(dw - M.bottomFromInside), h: sideH, l: len } });
          parts.push({ id: `int${bi}${tag}${k + 1}`, role: 'internal drawer', name: `Internal ${z.deep ? 'deep ' : ''}drawer ${k + 1}`, board: t, box: [r1(bay.x0 + pk + 2), y0, r1(D - DB - (len ?? 0)), r1(bay.x1 - pk - 2), r1(y0 + front), r1(D - DB)] });
          // the runner's cabinet member screws into the packer, its holes the maker's from the packer's front edge
          for (const sd of [bay.left, bay.right]) for (const hu of M.holes[len] ?? []) holes.push({ on: `int${bi}${tag}pk${sd}`, purpose: 'runner', u: r1(DB + hu), v, dia: 4, depth: 12 });
          v = lines.find((x) => x >= v + pitch - 0.01);
        }
        // the top drawer of a locked stack: a cam lock through its front
        if (z.lock && dz.length) { const d = dz.at(-1), id = `int${bi}${tag}${dz.length}`; holes.push({ on: id, purpose: 'cam lock', at: [r1((bay.x0 + bay.x1) / 2), r1(d.y0 + d.front - FIT.lock.fromTop), r1(D - DB)], n: [0, 0, 1], dia: FIT.lock.dia, depth: t }); bom.push({ item: FIT.lock.name, qty: 1 }); zo.lock = { on: id, y: r1(d.y0 + d.front - FIT.lock.fromTop), top: r1(d.y0 + d.front) }; }
        // the packers: 18 mm strips the zone's height, screwed to the uprights
        const ph = r1(Math.min(h, z.n * pitch));
        for (const sd of [bay.left, bay.right]) {
          const x0 = sd === bay.left ? bay.x0 : bay.x1 - pk;
          parts.push({ id: `int${bi}${tag}pk${sd}`, role: 'packer', name: 'Runner packer', board: pk, box: [r1(x0), st.y0, zIn, r1(x0 + pk), r1(st.y0 + ph), r1(D - DB)] });
          for (let k = 0; k < INT.drawer.packerScrews; k++) hole(sd, 'packer screw', 50 + (k * (D - DB - zIn - 100)) / (INT.drawer.packerScrews - 1), r1(st.y0 + ph / 2 + (faceOf(bay, sd) === 'R' ? 40 : 0)), 4, 12, faceOf(bay, sd)); // on an upright's right face 40 higher, clear of the left bay's screws through it
        }
        bom.push({ item: `Internal ${z.deep ? 'deep ' : ''}drawer (${M.name} ${M.system.split(' (')[0]}, ${len} mm)`, qty: dz.length, size: dz[0] ? `${dz[0].box.w} x ${dz[0].box.h} box, front ${dw - 4} x ${front}` : '' }, { item: 'Runner packer', qty: 2, size: `${ph} x ${r1(D - DB - zIn)} x ${pk}` });
        Object.assign(zo, { drawers: dz, runner: len, packer: pk, deep: !!z.deep, n: z.n }); zo.ok ??= dz.length === z.n && len != null;
      }
      out.zones.push(zo);
    }
    if (out.moved) out.why.push(out.moved);
    out.fit = out.fit && out.zones.every((z) => z.ok !== false);
    zones.push(out);
  });
  return { plans: specs.map(specKey), specs, split, bays: zones, parts, holes, bom, notes, plates, plateC, depthIn: dIn, ...(meta ? { purpose: meta.purpose, label: meta.label, why: meta.why, held: meta.held } : {}) };
}

/** a purpose's internals laid into a box: composed, each bay's spec overridden where asked ({ 0: spec, 1: spec }) */
export function layPurpose(u, key, over = {}, o = {}) {
  if (!PURPOSES[key]) key = 'everyday'; // a page's stale or unknown key lays the default brief, never nothing
  const c = compose(u, key, o), specs = c.specs.map((s, i) => (over[i] ? specOf({ ...s, ...over[i] }) : s));
  const int = layInternals(u, specs, c);
  return { ...int, refused: c.refused, overridden: Object.keys(over).filter((i) => over[i] && Number(i) < specs.length).map(Number) };
}

/** the box with its internals laid in, to draw: parts appended, side holes added to the sides' faces */
export function merged(u, int) {
  const side = { L: { ...u.side.L, holes: [...u.side.L.holes] }, R: { ...u.side.R, holes: [...u.side.R.holes] } };
  for (const h of int.holes) if (h.on === 'sideL' || h.on === 'sideR') side[h.on.slice(-1)].holes.push({ purpose: h.purpose, u: h.u, v: h.v, dia: h.dia, depth: h.depth });
  return { ...u, side, parts: [...u.parts, ...int.parts], holes: [...u.holes, ...int.holes.filter((h) => h.at).map((h) => ({ ...h, part: h.on }))], internals: int };
}
