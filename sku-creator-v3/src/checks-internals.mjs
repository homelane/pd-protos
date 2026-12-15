// SKU Creator V3, loop WI: the internals layer's own checks, on what it laid into a wardrobe box (the box is checked by W2).
// Each fitting has its own must; a purpose's musts are counted from what was laid, not from what the composer meant to lay.
import { INT, FIT, PURPOSES, WI_ASSUMED, fitAssumed, liftOf } from './rules/internals.mjs';
import { canSplit, heldLaid } from './internals.mjs';
export { heldLaid };

export const WI_CHECKS = [
  { id: 'WI.fit', severity: 'must', rule: "Every bay's spec fits: the split and every fixed shelf on a grid line clear of the hinges, each zone at least its height; a split moved from its share is said." },
  { id: 'WI.bay', severity: 'must', rule: 'Each bay at least 250 inside; a divider only in a box at least 800 wide with two doors, each bay then at least 300.' },
  { id: 'WI.clear', severity: 'must', rule: "Nothing meets a door's hinge plate: a fixed shelf 56 from a hinge's centre, a shelf or a side-mounted fitting clear of a plate's body; no hole within 10 mm of another on the same face, nor meeting one through an upright." },
  { id: 'WI.hang', severity: 'must', rule: "A rail with its drop under it (900 for a shirt, 1,400 for a coat, 600 for a child), at most 1,850 over the floor (a child's 1,200), 500 inside for a hanger." },
  { id: 'WI.drawers', severity: 'must', rule: "Internal drawers (and deep ones) on the order maker's runners, each on a grid line, on packers that stand clear of the hinge plates, set back behind the door." },
  { id: 'WI.column', severity: 'must', rule: 'Half hanging and half shelves: the hanging column at least 450, the shelf column at least 300, the upright jointed into fixed panels over and under it.' },
  { id: 'WI.lift', severity: 'must', rule: "A pull-down lift, the customer's choice of maker, only in a bay its maker makes it for (Hettich Duo Lift 15: 750 to 1,150 inside; Häfele: 440 to 610, 600 to 1,000, 770 to 1,200), fixed where its maker says (Hettich: a housing on each side, its holes on the front row, at least 530 under the top panel, clear of the hinge plates' holes; Häfele: brackets in the rear row), on the grid, 900 hanging under its rail, pulled down within 1,850 of the floor." },
  { id: 'WI.pullout', severity: 'must', rule: "The trouser holder in a bay at least 362 inside and 510 deep (Hettich 9279066), on a grid line, 600 clear under it; the tie and belt pull-out 125 wide beside it, 20 clear of it, with 500 of depth." },
  { id: 'WI.safe', severity: 'must', rule: 'A safe stands on a fixed panel (never an adjustable shelf) and is bolted through it; the bay at least 370 inside, 320 deep, 280 high over the panel (Ozone 20 L, 350 x 250 x 320).' },
  { id: 'WI.lock', severity: 'must', rule: "A locked drawer's cam lock is in the top drawer's front, 20 under its top edge." },
  { id: 'WI.purpose', severity: 'must', rule: "Every must of the purpose's brief is held by what was laid (counted from the pieces); what was not held of its wants is said." },
  { id: 'WI.shelves', severity: 'should', rule: 'A shelf zone of 500 or more holds at least one shelf.' },
  { id: 'WI.data', severity: 'should', rule: "Every number is the maker's, PD's or assumed and said." },
];
export function checkInternals(u, int) {
  const out = [], put = (id, ok, what) => out.push({ id, severity: WI_CHECKS.find((c) => c.id === id).severity, ok, what });
  const Z = int.bays.flatMap((b) => b.zones.map((z) => ({ ...z, bay: b.bay, bw: b.x1 - b.x0 })));
  const bad = int.bays.filter((b) => !b.fit);
  put('WI.fit', !bad.length, bad.length ? bad.map((b) => `bay ${b.bay + 1} (${b.words ?? b.plan}): ${b.why.join('; ')}`).join(' | ') : int.bays.map((b) => `bay ${b.bay + 1} ${b.words ?? b.plan}: ${b.zones.map((z) => `${z.kind} ${z.h}`).join(', ')}${b.moved ? ` (${b.moved})` : ''}`).join(' | '));
  {
    const why = [];
    if (int.split && !canSplit(u)) why.push(`a divider in a ${u.W} mm box`);
    for (const b of int.bays) if (b.x1 - b.x0 < INT.bay.minInside) why.push(`bay ${b.bay + 1} ${b.x1 - b.x0} mm inside`);
    put('WI.bay', !why.length, why.length ? why.join('; ') : int.split ? `two bays of ${int.bays.map((b) => b.x1 - b.x0).join(' and ')} mm` : `one bay of ${int.bays[0].x1 - int.bays[0].x0} mm`);
  }
  {
    const why = [], touches = (p, s) => (s === 'sideL' ? Math.abs(p.box[0] - u.t) < 2 : Math.abs(p.box[3] - (u.W - u.t)) < 2);
    for (const p of int.parts.filter((x) => ['shelf', 'adjustable shelf', 'kit'].includes(x.role))) {
      const [, y0, , , y1] = p.box;
      for (const s of ['sideL', 'sideR'].filter((x) => touches(p, x))) for (const c of int.plateC[s]) {
        if (p.role === 'shelf' && Math.abs((y0 + y1) / 2 - c) <= INT.fixed.hingeClear) why.push(`${p.name} ${Math.abs((y0 + y1) / 2 - c)} mm from a hinge`);
        if (p.role !== 'shelf' && !/Lift (arm|housing)/.test(p.name) && p.box[5] > u.D - 100 && y1 > c - INT.plate.h / 2 && y0 < c + INT.plate.h / 2) why.push(`${p.name} at ${y0} meets the hinge plate at ${c}`); // Häfele's arms are at the back, behind the plates; Hettich's housing is recessed to sit over a hinge (maker)
      }
    }
    const faces = {};
    for (const s of ['L', 'R']) faces[`side${s}`] = u.side[s].holes.map((h) => ({ ...h, box: true }));
    for (const h of int.holes.filter((x) => x.u != null && x.v != null)) { const k = h.face ? `${h.on}:${h.face}` : h.on; (faces[k] ??= []).push(h); }
    for (const [k, hs] of Object.entries(faces)) for (let i = 0; i < hs.length; i++) for (let j = i + 1; j < hs.length; j++) {
      const a = hs[i], b = hs[j]; if (a.box && b.box) continue;
      const d = Math.hypot(a.u - b.u, a.v - b.v); if (d < 10 && !(a.purpose === b.purpose && d < 0.5 && a.box !== b.box)) why.push(`${k}: ${a.purpose} at ${a.u},${a.v} meets ${b.purpose} at ${b.u},${b.v}`);
    }
    // an upright between bays or columns: blind holes on its two faces meeting through it
    for (const up of new Set(int.holes.filter((h) => h.face).map((h) => h.on))) {
      const L = faces[`${up}:L`] ?? [], R = faces[`${up}:R`] ?? [];
      for (const a of L) for (const b of R) if (!(a.purpose === 'shelf pin' && b.purpose === 'shelf pin' && Math.hypot(a.u - b.u, a.v - b.v) < 0.5) && Math.hypot(a.u - b.u, a.v - b.v) < (a.dia + b.dia) / 2 + 4) why.push(`${up}: ${a.purpose} and ${b.purpose} meet through it at ${a.u},${a.v}`);
    }
    put('WI.clear', !why.length, why.length ? [...new Set(why)].slice(0, 4).join('; ') : `${int.holes.length} holes, clear of the hinges and each other`);
  }
  {
    const hz = Z.filter((z) => z.kind === 'hang' || z.kind === 'hang-shelves'), why = [];
    for (const z of hz) { if (z.drop < z.want - 0.5) why.push(`${z.drop} mm under the rail, short of ${z.want}`); if (z.reach > z.reachMax + 0.5) why.push(`the rail ${z.reach} mm over the floor, over ${z.reachMax}`); if (z.inside < INT.rail.minInside) why.push(`${z.inside} mm inside`); }
    put('WI.hang', !why.length, hz.length ? (why.join('; ') || hz.map((z) => `a ${z.dropKind === 'child' ? "child's " : ''}rail at ${z.reach} mm over the floor, ${z.drop} under it`).join('; ')) : 'no rail');
  }
  {
    const dz = Z.filter((z) => z.kind === 'drawers'), why = [];
    for (const z of dz) {
      if (z.runner == null) why.push('no runner fits the depth');
      if (z.drawers.length !== z.n) why.push(`${z.drawers.length} of ${z.n} drawers`);
      for (const d of z.drawers ?? []) if (!u.lines.includes(d.runner)) why.push(`a runner off the grid at ${d.runner}`);
      if (z.packer < INT.plate.stand) why.push(`packers ${z.packer} mm, under the plates' ${INT.plate.stand}`);
    }
    if (INT.drawer.setback < 20) why.push('drawers not set back behind the door');
    put('WI.drawers', !why.length, dz.length ? (why.join('; ') || dz.map((z) => `${z.drawers.length} ${z.deep ? 'deep ' : ''}drawers on ${z.runner} mm runners on ${z.packer} mm packers`).join('; ')) : 'no internal drawers');
  }
  {
    const cz = Z.filter((z) => z.kind === 'hang-shelves'), why = [], fixed = (id) => id === 'bottom' || id === 'top' || [...u.parts, ...int.parts].some((p) => p.id === id && p.role === 'shelf');
    for (const z of cz) {
      if (z.column.hangW < INT.column.hangMin) why.push(`the hanging column ${z.column.hangW}`);
      if (z.column.shelfW < INT.column.shelfMin - 0.5) why.push(`the shelf column ${z.column.shelfW}`);
      if (!fixed(z.column.on.below) || !fixed(z.column.on.above)) why.push(`the upright jointed into ${z.column.on.below} and ${z.column.on.above}, not both fixed`);
    }
    put('WI.column', !why.length, cz.length ? (why.join('; ') || cz.map((z) => `${z.column.hangW} hanging beside ${z.column.shelfW} of ${z.shelves} shelves, the upright jointed into ${z.column.on.below} and ${z.column.on.above}`).join('; ')) : 'no half hanging');
  }
  {
    const lz = Z.filter((z) => z.kind === 'lift'), why = [];
    for (const z of lz) {
      const L = liftOf(z.maker), row = L.row === 'front' ? u.rows[0] : u.rows.at(-1);
      if (!z.band) why.push(`no ${L.name} for ${z.bw} inside`);
      if (z.rowU !== row) why.push(`its holes at ${z.rowU}, not the ${L.row} row ${row}`);
      if (z.holes.length !== L.holes || z.holes.some((v) => !u.lines.includes(v))) why.push('its holes off the grid');
      if (L.row === 'front') for (const sd of ['L', 'R']) for (const v of z.holes) if (u.side[sd].holes.some((h) => h.purpose === 'hinge plate' && Math.abs(h.v - v) < 12)) why.push(`its hole at ${v} meets a hinge plate's`);
      if (z.drop < L.drop - 0.5) why.push(`${z.drop} under its rail, short of ${L.drop}`);
      if (z.pulled > INT.rail.reach + 0.5) why.push(`pulled down, its rail ${z.pulled} over the floor`);
    }
    put('WI.lift', !why.length, lz.length ? (why.join('; ') || lz.map((z) => `${liftOf(z.maker).name} for ${z.band[0]} to ${z.band[1]} inside (the bay ${z.bw}), its rail at ${z.reach} over the floor, pulled down to ${z.pulled}`).join('; ')) : 'no lift');
  }
  {
    const pz = Z.filter((z) => z.kind === 'pullouts'), why = [], T = FIT.trouser, Ti = FIT.tie;
    for (const z of pz) {
      if (!z.trouser) { why.push('no trouser holder placed'); continue; }
      if (z.inside < T.minInsideW) why.push(`${z.inside} inside, under Hettich's ${T.minInsideW}`);
      if (z.deep < T.minInsideD) why.push(`${z.deep} deep inside, under Hettich's ${T.minInsideD}`);
      if (!u.lines.includes(z.trouser.v)) why.push('the trouser holder off the grid');
      if (z.trouser.drop < T.drop - 0.5) why.push(`${z.trouser.drop} under the trouser holder, short of ${T.drop}`);
      if (z.tie) { const tp = int.parts.find((p) => p.id === `int${z.bay}tie`), tr = int.parts.find((p) => p.id === `int${z.bay}trouser`); if (tp.box[0] - tr.box[3] < Ti.gap - 0.5) why.push(`the tie pull-out ${r1(tp.box[0] - tr.box[3])} from the trouser holder`); if (z.room < Ti.d) why.push(`${z.room} deep for the tie pull-out's ${Ti.d}`); }
    }
    put('WI.pullout', !why.length, pz.length ? (why.join('; ') || pz.map((z) => `the trouser holder in ${z.inside} by ${z.deep}, ${z.trouser.drop} under it${z.tie ? ', the tie and belt pull-out beside it' : ', no room for the tie pull-out'}`).join('; ')) : 'no pull-outs');
  }
  {
    const sz = Z.filter((z) => z.kind === 'safe'), why = [];
    for (const z of sz) {
      if (!z.safe.on || z.safe.onRole === 'adjustable shelf') why.push(`the safe on ${z.safe.on ?? 'nothing'}, not a fixed panel`);
      const bolts = int.holes.filter((h) => h.purpose === 'safe bolt' && h.on === z.safe.on); if (bolts.length !== FIT.safe.bolts) why.push(`${bolts.length} bolts through ${z.safe.on}`);
      if (z.inside < FIT.safe.w + 2 * FIT.safe.side) why.push(`${z.inside} inside`); if (z.deep < FIT.safe.d) why.push(`${z.deep} deep`); if (z.h < FIT.safe.h + FIT.safe.clear - 0.5) why.push(`${z.h} high`);
    }
    put('WI.safe', !why.length, sz.length ? (why.join('; ') || sz.map((z) => `the safe on ${z.safe.on}, bolted through it with ${FIT.safe.bolts} bolts`).join('; ')) : 'no safe');
  }
  {
    const kz = Z.filter((z) => z.lock), why = [];
    for (const z of kz) { const h = int.holes.find((x) => x.purpose === 'cam lock'), top = z.drawers.at(-1); if (!h || h.on !== z.lock.on) why.push('no cam lock in the top drawer'); else if (Math.abs(top.y0 + top.front - FIT.lock.fromTop - h.at[1]) > 0.5) why.push(`the lock ${r1(top.y0 + top.front - h.at[1])} under the top edge`); }
    put('WI.lock', !why.length, kz.length ? (why.join('; ') || `the top drawer locks, its cam lock ${FIT.lock.fromTop} under its top edge`) : 'no lock');
  }
  {
    const P = int.purpose ? PURPOSES[int.purpose] : null;
    if (!P) put('WI.purpose', true, 'no purpose: the bays set by hand');
    else {
      const rows = P.holds.map((h) => ({ h, ok: heldLaid(int, h) })), lost = rows.filter((r) => r.h.must && !r.ok), wants = rows.filter((r) => !r.h.must && !r.ok);
      put('WI.purpose', !lost.length, lost.length ? `not held: ${lost.map((r) => r.h.for).join(', ')}` : `${P.label}: every must held${wants.length ? `; not held: ${wants.map((r) => r.h.for).join(', ')}` : ''}${int.why?.length ? ` (${int.why.join('; ')})` : ''}`);
    }
  }
  {
    const empty = Z.filter((z) => z.kind === 'shelves' && z.h >= 500 && !z.shelves);
    put('WI.shelves', !empty.length, empty.length ? `${empty.length} shelf zone(s) of 500 or more with no shelf` : 'every shelf zone holds its shelves');
  }
  {
    const kinds = [...new Set(Z.flatMap((z) => (z.kind === 'lift' ? [`lift:${z.maker}`] : z.kind === 'pullouts' ? ['trouser', ...(z.tie ? ['tie'] : [])] : z.kind === 'safe' ? ['safe'] : z.lock ? ['lock'] : [])))];
    const F = (k) => (k.startsWith('lift:') ? liftOf(k.slice(5)) : FIT[k]), maker = kinds.filter((k) => F(k).src && typeof F(k).src === 'object').map((k) => `${F(k).name}: ${Object.keys(F(k).src).join(', ')} the maker's`);
    put('WI.data', false, [...WI_ASSUMED, ...fitAssumed(kinds), ...maker].join('; '));
  }
  return out;
}
const r1 = (x) => Math.round(x * 10) / 10;
