// SKU Creator V3, loop W5: the TV unit's checks. Musts block it going live; shoulds are reported. Each bay's contents are
// also held to V3's own base box and storage checks (src/checks.mjs, src/checks-storage.mjs) as its bay was built.
import { TVU, W5_ASSUMED, FLAP, LIFTUP, drawerBayMin, bayLayout } from './rules/tvunit.mjs';
import { checkLift } from './checks-wall.mjs';
import { STORE } from './rules/storage.mjs';
import { MAKERS, runnerFor } from './makers.mjs';
import { checkUnit } from './checks.mjs';
import { checkStorage } from './checks-storage.mjs';
// a size anywhere from its kind's least to its most, in 1 mm steps (PD, 14 Dec 2026: "a min/max and a 1 mm step jump allowed")
const inR = (L, v) => Number.isInteger(v) && v >= Math.min(...L) && v <= Math.max(...L);

export const TVU_CHECKS = [
  { id: 'W5.bays', severity: 'must', rule: `2 to 6 bays, each ${TVU.bay.min} mm and up in ${TVU.bay.step} mm steps (PD); a drawer or shutter bay at most ${TVU.bay.maxFront} (PD); a drawer bay at least the maker's narrowest (its box ${TVU.drawerBox.least} mm or more); the shell at most ${TVU.shell.maxW} mm (one sheet).` },
  { id: 'W5.height', severity: 'must', rule: "The carcass on W4's 32 mm grid; on the floor W2's plinth (end sides to the floor, a plinth board screwed up into the bottom, a rear one over 1,200); hung, a hanger in each end side and none further apart than 900 mm." },
  { id: 'W5.depth', severity: 'must', rule: "A depth homes bought storage units at; the maker's runner fits it inside where there are drawers." },
  { id: 'W5.shell', severity: 'must', rule: 'One shell: two end sides, one bottom, one full top and one back across the whole width, and one divider between two bays: never two boards back to back.' },
  { id: 'W5.dividers', severity: 'must', rule: 'Each divider from the bottom to the top, in front of the back, flush at the front, joined to the bottom and the top with the base box\'s joints.' },
  { id: 'W5.fronts', severity: 'must', rule: 'Every front inside the shell face, none overlapping; full overlay on an end side, half overlay on a divider; one even gap between every two fronts side by side, centred on the divider.' },
  { id: 'W5.holes', severity: 'must', rule: 'No two holes meet on a face; on a divider, no two holes facing each other meet through it (a 2 mm web left), shelf pins at one place sharing one hole through.' },
  { id: 'W5.bay', severity: 'must', rule: "Each bay's contents hold V3's own checks as built on its W4 layout (fronts, drawers, runners, hinges, shelves, holes)." },
  { id: 'W5.flap', severity: 'must', rule: `A flap-down bay: one front hinged at its bottom on ${FLAP.hinge.n} flap hinges (cup in the front, plate on the bottom), a flap stay on its side (two over ${FLAP.stay.oneUpTo} mm wide or ${FLAP.stay.kg} kg), its grip at the top edge (a handle across it, a push latch under the top, or a G-profile over it).` },
  { id: 'W5.lift', severity: 'must', rule: "A lift-up bay: one front hinged at its top on K11's stay lift picked by its power factor, the mechanism on both sides, its grip at the bottom edge (a handle, a push latch on the bottom, or a G-profile under it)." },
  { id: 'W5.lift.clear', severity: 'should', rule: LIFTUP.clear },
  { id: 'W5.opening', severity: 'must', rule: 'One opening across the unit (Handle, push to open or G-profile), on every bay with fronts; an open bay none.' },
  { id: 'W5.hinge.half', severity: 'should', rule: "A door hinged on a divider needs the maker's half-overlay hinge, whose crank is not in V3's maker data yet." },
  { id: 'W5.open.span', severity: 'should', rule: `An open bay with shelves at most ${TVU.bay.openShelfSpan} mm wide (W4's widest open unit sold), for the shelves' span.` },
  { id: 'W5.data', severity: 'should', rule: "Every number is PD's, Nucleus's, the makers', W4's or assumed and said." },
];
// the bay checks that speak to the box built for the bay, not to its contents in the shell (its width is W5's own rule;
// its height for a counter and the box's top are the shell's)
const NOT_BAY = new Set(['K1.width.rule', 'K1.height.counter', 'K1.height', 'W4.box', 'W4.plinth', 'W4.height', 'W4.data']);
// a flap-down's or a lift-up's front, stay and latch are W5.flap's and W5.lift's: V3's base box checks see the bay without
// the flap stay (K1.side.specific lists what a side holds) and leave its grip to those checks (W4.open counts doors)
const FLAPPED = new Set(['W4.open']);
const bayView = (b) => (b.kind !== 'flapdown' ? b.unit : { ...b.unit, side: Object.fromEntries(['L', 'R'].map((s) => [s, { ...b.unit.side[s], holes: b.unit.side[s].holes.filter((h) => h.purpose !== 'flap stay') }])) });

const meetFace = (a, b) => Math.hypot(a.u - b.u, a.v - b.v) < (a.dia + b.dia) / 2;
export function checkTvUnit(u) {
  const out = [], put = (id, ok, what) => out.push({ id, severity: TVU_CHECKS.find((c) => c.id === id).severity, ok, what });
  const t = u.t, n = u.bays.length;
  {
    const bad = [];
    if (n < TVU.bays.min || n > TVU.bays.max) bad.push(`${n} bays`);
    u.bays.forEach((b, i) => {
      if (b.W < TVU.bay.min || b.W % TVU.bay.step) bad.push(`bay ${i + 1} ${b.W} mm`);
      if ((b.kind === 'flapdown' || b.kind === 'liftup') && b.W < FLAP.min) bad.push(`bay ${i + 1} ${b.kind} ${b.W} mm under ${FLAP.min}`);
      if (b.kind !== 'open' && b.W > TVU.bay.maxFront) bad.push(`bay ${i + 1} ${b.kind} ${b.W} mm over ${TVU.bay.maxFront}`);
      if (b.kind === 'drawers') { const ends = (i === 0) + (i === n - 1), least = drawerBayMin(u.maker, ends); if (b.W < least) bad.push(`bay ${i + 1} drawers at ${b.W} mm, ${MAKERS[u.maker].name}'s narrowest here ${least}`); }
    });
    if (u.W > TVU.shell.maxW) bad.push(`${u.W} mm shell over ${TVU.shell.maxW}`);
    put('W5.bays', !bad.length, bad.length ? bad.join('; ') : `${n} bays, ${u.bays.map((b) => b.W).join(' + ')} = ${u.W} mm`);
  }
  {
    const bad = [];
    if (!inR(STORE.heights, u.H)) bad.push(`${u.H} mm outside its heights`);
    const sides = u.parts.filter((p) => p.role === 'side');
    if (u.mount === 'floor') {
      for (const s of sides) if (s.box[1] > -u.plinth + 0.5) bad.push(`${s.name} stops at ${s.box[1]}`);
      const pl = u.parts.filter((p) => p.role === 'plinth'), want = u.W > TVU.plinth.rearOver ? 2 : 1;
      if (pl.length !== want) bad.push(`${pl.length} plinth boards for ${want}`);
      if (u.holes.filter((h) => h.purpose === 'plinth screw').length < 2 * want) bad.push('the plinth not screwed up');
      if (u.hangers.length) bad.push('hangers on a standing unit');
    } else {
      const xs = u.hangers.map((h) => h.x).sort((a, b) => a - b);
      if (xs[0] !== 0 || xs.at(-1) !== u.W) bad.push('no hanger in an end side');
      for (let i = 1; i < xs.length; i++) if (xs[i] - xs[i - 1] > TVU.hang.span + 0.5) bad.push(`hangers ${xs[i] - xs[i - 1]} mm apart`);
      if (u.parts.some((p) => p.role === 'plinth')) bad.push('a plinth on a hung unit');
    }
    put('W5.height', !bad.length, bad.length ? bad.join('; ') : `${u.H} mm carcass, ${u.mount === 'floor' ? `on a ${u.plinth} mm plinth (${u.H + u.plinth} overall)` : `hung on ${u.hangers.length} hangers`}`);
  }
  {
    const bad = [], run = runnerFor(u.maker, STORE.inside(u.D));
    if (!(u.D >= Math.min(...STORE.depths) && u.D <= Math.max(...STORE.depths))) bad.push(`${u.D} mm outside the depths made`);
    if (u.drawers.length && !run) bad.push(`no ${MAKERS[u.maker].name} runner fits ${STORE.inside(u.D)} inside`);
    put('W5.depth', !bad.length, bad.length ? bad.join('; ') : `${u.D} deep${u.drawers.length ? `, ${run.length} mm runners` : ''}`);
  }
  {
    const bad = [], role = (r) => u.parts.filter((p) => p.role === r);
    if (role('side').length !== 2) bad.push(`${role('side').length} end sides`);
    for (const r of ['top', 'bottom', 'back']) { const ps = role(r); if (ps.length !== 1) bad.push(`${ps.length} ${r}s`); else if (ps[0].box[0] > t + 0.5 || ps[0].box[3] < u.W - t - 0.5) bad.push(`the ${r} short of the width`); }
    const divs = role('divider'); if (divs.length !== n - 1) bad.push(`${divs.length} dividers for ${n} bays`);
    const uprights = [...role('side'), ...divs].map((p) => p.box[0]).sort((a, b) => a - b);
    for (let i = 1; i < uprights.length; i++) if (uprights[i] - uprights[i - 1] < 2 * t) bad.push(`two boards back to back at ${uprights[i - 1]} mm`);
    put('W5.shell', !bad.length, bad.length ? bad.join('; ') : `two end sides, one top, bottom and back across ${u.W} mm, ${divs.length} single dividers`);
  }
  {
    const bad = [], back = u.parts.find((p) => p.role === 'back');
    for (const d of u.parts.filter((p) => p.role === 'divider')) {
      if (Math.abs(d.box[1] - t) > 0.1 || Math.abs(d.box[4] - (u.H - t)) > 0.1) bad.push(`${d.name} ${d.box[1]} to ${d.box[4]}`);
      if (d.box[2] < back.box[5] - 0.01) bad.push(`${d.name} into the back`);
      if (Math.abs(d.box[5] - u.D) > 0.1) bad.push(`${d.name} not flush at the front`);
      for (const onto of ['bottom', 'top']) if (u.holes.filter((h) => h.part === onto && h.purpose === 'joint bolt' && Math.abs(h.at[0] - (d.box[0] + d.box[3]) / 2) < 0.1).length < 1) bad.push(`${d.name} not joined to the ${onto}`);
    }
    put('W5.dividers', !bad.length, bad.length ? bad.join('; ') : `${n - 1} dividers, each joined to the bottom and the top`);
  }
  {
    const bad = [], g = TVU.fronts.gap, rev = TVU.fronts.reveal, fs = u.fronts, x1 = (f) => f.x0 + f.w, y1 = (f) => f.y0 + f.h;
    for (const f of fs) if (f.x0 < rev - 0.05 || x1(f) > u.W - rev + 0.05 || f.y0 < -0.05 || y1(f) > u.H + 0.05) bad.push(`${f.id} outside the face`);
    for (let i = 0; i < fs.length; i++) for (let j = i + 1; j < fs.length; j++) { const a = fs[i], b = fs[j]; if (a.x0 < x1(b) - 0.05 && b.x0 < x1(a) - 0.05 && a.y0 < y1(b) - 0.05 && b.y0 < y1(a) - 0.05) bad.push(`${a.id} over ${b.id}`); }
    // side by side across a divider: the gap the base box's, centred on the divider
    for (const d of u.dividers) {
      const lefts = fs.filter((f) => Math.abs(x1(f) - (d.xc - g / 2)) < 0.06), rights = fs.filter((f) => Math.abs(f.x0 - (d.xc + g / 2)) < 0.06);
      const near = fs.filter((f) => Math.abs(x1(f) - d.xc) < 20 || Math.abs(f.x0 - d.xc) < 20);
      if (near.length !== lefts.length + rights.length) bad.push(`a front at ${d.id} not at half overlay`);
    }
    for (const f of fs) { const b = u.bays[f.bay]; if (b.i === 0 && Math.abs(f.x0 - rev) > 0.06) bad.push(`${f.id} not full overlay on the left end`); if (b.i === n - 1 && Math.abs(x1(f) - (u.W - rev)) > 0.06) bad.push(`${f.id} not full overlay on the right end`); }
    put('W5.fronts', !bad.length, bad.length ? bad.slice(0, 3).join('; ') : `${fs.length} fronts, every gap ${g} mm`);
  }
  {
    const bad = [];
    const faceClash = (list, where) => { for (let i = 0; i < list.length; i++) for (let j = i + 1; j < list.length; j++) if (meetFace(list[i], list[j])) bad.push(`${where}: ${list[i].purpose} meets ${list[j].purpose} at ${list[i].u},${list[i].v}`); };
    faceClash(u.side.L.holes, 'left end'); faceClash(u.side.R.holes, 'right end');
    for (const d of u.dividers) {
      faceClash(d.faces.L, `${d.id} left face`); faceClash(d.faces.R, `${d.id} right face`);
      for (const a of d.faces.L) for (const b of d.faces.R) if (meetFace(a, b) && a.depth + b.depth > t - TVU.web.least && !(a.through || b.through)) bad.push(`${d.id}: ${a.purpose} and ${b.purpose} meet through it at ${a.u},${a.v}`);
    }
    put('W5.holes', !bad.length, bad.length ? bad.slice(0, 2).join('; ') : `no holes meet on the end sides or the ${u.dividers.length} dividers`);
  }
  {
    const bad = [];
    for (const b of u.bays) {
      // PD's 250 drawer bay (TVU.drawerBay): at an end its box may be up to 1 mm under V3's 150, the maker's box for that inside
      const pd250 = (r) => r.id === 'K1.drawerbox.width' && b.unit.drawers.length && b.unit.drawers.every((d) => (d.box?.w ?? 0) >= TVU.drawerBox.least - TVU.drawerBay.within);
      const v = bayView(b), turned = b.kind === 'flapdown' || b.kind === 'liftup';
      const rs = [...checkUnit(v, b.R), ...checkStorage(v, null)].filter((r) => r.severity === 'must' && !r.ok && !NOT_BAY.has(r.id) && !pd250(r) && !(turned && FLAPPED.has(r.id)));
      if (rs.length) bad.push(`bay ${b.i + 1} (${b.kind}): ${rs.map((r) => `${r.id} ${r.what}`).join('; ')}`);
    }
    put('W5.bay', !bad.length, bad.length ? bad.slice(0, 2).join(' | ') : `${n} bays hold V3's own checks`);
  }
  {
    // the flap-downs, on the shell as laid: hinges, plates, stays (on the end side's or the divider's face), grip
    const bad = [], flaps = u.bays.filter((b) => b.kind === 'flapdown');
    for (const b of flaps) {
      const f = u.fronts.find((x) => x.bay === b.i), F = b.flap, at = (p) => u.holes.filter((h) => h.part === p.part && h.purpose === p.purpose);
      if (!f || f.kind !== 'flap') { bad.push(`bay ${b.i + 1} no flap front`); continue; }
      const cups = at({ part: f.id, purpose: 'flap hinge cup' }), plates = u.holes.filter((h) => h.bay === b.i && h.purpose === 'flap hinge plate');
      if (cups.length !== FLAP.hinge.n) bad.push(`bay ${b.i + 1} ${cups.length} flap hinge cups`);
      if (cups.some((h) => h.at[1] > f.y0 + f.h / 2)) bad.push(`bay ${b.i + 1} a flap hinge off the bottom edge`);
      if (plates.length !== FLAP.hinge.n * 2) bad.push(`bay ${b.i + 1} ${plates.length} plate screws`);
      const want = f.w > FLAP.stay.oneUpTo || F.kg > FLAP.stay.kg ? 2 : 1;
      if (F.stays !== want) bad.push(`bay ${b.i + 1} ${F.stays} stays for ${want}`);
      const faceHoles = (s) => { const n = u.bays.length, ref = s === 'L' ? (b.i === 0 ? u.side.L.holes : u.dividers[b.i - 1].faces.R) : (b.i === n - 1 ? u.side.R.holes : u.dividers[b.i].faces.L); return ref.filter((h) => h.purpose === 'flap stay' && (h.bay ?? b.i) === b.i); };
      for (const s of F.sides) if (faceHoles(s).length !== FLAP.stay.u.length) bad.push(`bay ${b.i + 1} stay ${s} ${faceHoles(s).length} holes`);
      if (at({ part: f.id, purpose: 'flap stay arm' }).length !== F.stays) bad.push(`bay ${b.i + 1} the stay not fixed to the front`);
      bad.push(...grip(u, b, f, 'top'));
    }
    put('W5.flap', !bad.length, bad.length ? bad.slice(0, 3).join('; ') : flaps.length ? flaps.map((b) => `bay ${b.i + 1}: ${FLAP.hinge.n} flap hinges, ${b.flap.stays} stay${b.flap.stays > 1 ? 's' : ''} (${b.flap.kg} kg)`).join('; ') : 'no flap-down bay');
  }
  {
    const bad = [], lifts = u.bays.filter((b) => b.kind === 'liftup');
    for (const b of lifts) {
      const f = u.fronts.find((x) => x.bay === b.i);
      if (!f || f.kind !== 'lift') { bad.push(`bay ${b.i + 1} no lift front`); continue; }
      for (const r of checkLift(b.unit).filter((r) => r.severity === 'must' && !r.ok)) bad.push(`bay ${b.i + 1} ${r.what}`);
      bad.push(...grip(u, b, f, 'bottom'));
    }
    put('W5.lift', !bad.length, bad.length ? bad.slice(0, 3).join('; ') : lifts.length ? lifts.map((b) => `bay ${b.i + 1}: ${b.lift.mech} (power factor ${b.lift.pf})`).join('; ') : 'no lift-up bay');
    put('W5.lift.clear', !lifts.length, lifts.length ? `${lifts.length} lift-up bay(s): ${LIFTUP.clear}` : 'no lift-up bay');
  }
  {
    const bad = [];
    for (const b of u.bays) {
      const want = b.kind === 'open' ? 'None' : u.opening;
      if (b.unit.opening !== want) bad.push(`bay ${b.i + 1} ${b.unit.opening} for ${want}`);
      if (b.kind !== 'open' && b.layout !== bayLayout(b)) bad.push(`bay ${b.i + 1} on ${b.layout}`);
    }
    put('W5.opening', !bad.length, bad.length ? bad.join('; ') : `${u.opening} on every bay with fronts`);
  }
  {
    const on = u.doors.filter((d) => d.onDivider);
    put('W5.hinge.half', !on.length, on.length ? `${on.length} door(s) hinged on a divider: ${TVU.halfHinge.name}, assumed` : 'every door hinged on an end side, or none');
  }
  {
    const wide = u.bays.filter((b) => b.kind === 'open' && b.shelves && b.W > TVU.bay.openShelfSpan);
    put('W5.open.span', !wide.length, wide.length ? wide.map((b) => `bay ${b.i + 1} open ${b.W} mm with shelves`).join('; ') : 'no wide open bay with shelves');
  }
  put('W5.data', false, W5_ASSUMED.join('; '));
  return out;
}
// a flap-down's grip at its top edge, a lift-up's at its bottom: Handle a handle near that edge, Push a latch behind its
// middle (under the top, on the bottom) and no handle, G-profile a profile along that edge and no handle
function grip(u, b, f, edge) {
  const bad = [], top = edge === 'top', mid = f.x0 + f.w / 2;
  if (u.opening === 'Handle') { if (!f.handle) bad.push(`bay ${b.i + 1} no handle`); else if (top ? f.handle.y < f.y0 + f.h / 2 : f.handle.y > f.y0 + f.h / 2) bad.push(`bay ${b.i + 1} its handle off the ${edge} edge`); }
  else if (f.handle) bad.push(`bay ${b.i + 1} a handle on ${u.opening}`);
  if (u.opening === 'Push') { const l = u.latches.filter((x) => x.front === f.id); if (l.length !== 1 || Math.abs(l[0].x - mid) > 1 || (top ? l[0].y < u.H / 2 : l[0].y > u.H / 2)) bad.push(`bay ${b.i + 1} its push latch not behind the ${edge} edge`); }
  if (u.opening === 'G-profile') { const g = u.gprofiles.filter((x) => x.front === f.id); if (g.length !== 1 || (top ? g[0].y0 < f.y0 + f.h - 0.5 : g[0].y1 > f.y0 + 0.5)) bad.push(`bay ${b.i + 1} no G-profile along its ${edge} edge`); }
  return bad;
}
