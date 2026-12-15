// SKU Creator V3, loops K7 to K11: the checks on the kitchen wall box, on top of the base box's own (src/checks.mjs, less
// its counter check: a wall unit has no counter) and the full top's (K2). Musts block it going live; shoulds are said.
import { WALL, K7_ASSUMED } from './rules/kitchen-wall.mjs';

export const WALL_CHECKS = [
  { id: 'K7.height', severity: 'must', rule: 'A wall unit is made at the wall heights on the 32 mm grid (592, 720, 912; the microwave unit 464).' },
  { id: 'K7.hang', severity: 'must', rule: 'It hangs on two concealed hangers, one in each top rear corner, screwed to each side clear of every other hole; no legs.' },
  { id: 'K7.box', severity: 'must', rule: 'A full top and a full bottom between the sides; a shutter unit has a back in the groove; an open unit an 18 mm-class back board in front of two 100 mm upright rails, all joined to both sides.' },
  { id: 'K7.fronts', severity: 'must', rule: "Nucleus's fronts: a handle near a shutter's bottom edge; with a G-profile, the profile under the shutter and the shutter from 36 mm up; a glass shutter in an aluminium frame on the frame hinge." },
  { id: 'K7.data', severity: 'should', rule: "Every number is Nucleus's, the base box's or as sold; anything assumed is said." },
];

export function checkWall(u, heights = WALL.heights) {
  const out = [], put = (id, ok, what) => out.push({ id, severity: WALL_CHECKS.find((c) => c.id === id).severity, ok, what });
  const part = (id) => u.parts.find((p) => p.id === id), { H, D, t } = u;
  put('K7.height', inR(heights, H), `${H} mm, of the wall heights ${heights.join(', ')}`);
  {
    const bad = [], hs = ['L', 'R'].map((s) => u.side[s].holes.filter((h) => h.purpose === 'hanger screw'));
    if (u.legs.length) bad.push('legs on a wall unit');
    hs.forEach((list, i) => { if (list.length < 2) bad.push(`no hanger on the ${'LR'[i]} side`); });
    for (const s of ['L', 'R']) for (const h of u.side[s].holes.filter((x) => x.purpose === 'hanger screw')) for (const o of u.side[s].holes) if (o !== h && Math.hypot(o.u - h.u, o.v - h.v) < (o.dia + h.dia) / 2 + 2) bad.push(`a hanger screw meets a ${o.purpose} on the ${s} side`);
    put('K7.hang', !bad.length, bad.length ? [...new Set(bad)].join('; ') : `two hangers, ${hs[0].length} screws a side, ${WALL.hanger.fromTop} mm under the top (${WALL.hanger.load} kg the pair, assumed)`);
  }
  {
    const bad = [];
    if (u.bottom === 'rear') { for (const id of ['top', 'bottomR', 'backRailT', 'backRailB']) if (!part(id)) bad.push(`no ${id}`); if (u.parts.some((p) => p.role === 'back')) bad.push('a back in a unit open for pipes'); if ((u.shelves ?? []).length) bad.push('a shelf'); }
    else if (!part('top') || !part('bottom')) bad.push('a full top and bottom');
    if (u.bottom === 'rear') {}
    else if (u.openBack) { for (const id of ['backRailT', 'backRailB', 'backPanel']) if (!part(id)) bad.push(`no ${id}`); }
    else if (!u.parts.some((p) => p.role === 'back')) bad.push('no back');
    put('K7.box', !bad.length, bad.length ? bad.join('; ') : u.bottom === 'rear' ? `open underneath for the pipes: a ${WALL.aqua.rear} mm rail at the rear for a bottom, two upright rails at the rear, no back, no shelf` : u.openBack ? `open: a ${t} mm back board in front of two upright rails` : 'a full top and bottom, the back in the groove');
  }
  {
    const bad = [];
    if (u.opening === 'Handle') for (const f of u.fronts.filter((x) => x.kind === 'door')) { const hy = u.holes.filter((h) => h.part === f.id && h.purpose === 'handle').map((h) => h.at[1]); if (hy.length && Math.min(...hy) - f.y0 > WALL.handleFromBottom + 0.5) bad.push(`${f.name}'s handle not near its bottom edge`); }
    if (u.opening === 'G-profile') for (const f of u.fronts.filter((x) => x.kind === 'door')) if (!u.gprofiles.some((g) => g.front === f.id && g.y1 <= f.y0 + 0.01)) bad.push(`${f.name} has no G-profile under it`);
    for (const f of u.fronts) if (f.x0 < -0.01 || f.x0 + f.w > u.W + 0.01 || f.y0 < -0.01 || f.y0 + f.h > H + 0.01) bad.push(`${f.name} outside the box`);
    const glass = u.fronts.filter((f) => f.glass).length;
    put('K7.fronts', !bad.length, bad.length ? bad.join('; ') : `${u.fronts.length ? `${u.fronts.length} front${u.fronts.length > 1 ? 's' : ''}${glass ? `, ${glass} glass in an aluminium frame` : ''}` : 'open, no front'}${u.opening === 'G-profile' ? ', the G-profile under' : u.opening === 'Handle' && u.fronts.length ? ', the handle near the bottom' : ''}`);
  }
  put('K7.data', false, [...K7_ASSUMED, ...(u.golaChanged ? [`changed from Nucleus: ${u.golaChanged}`] : [])].join('; '));
  return out;
}

export const GOLA_WALL_CHECKS = [
  { id: 'K8.gola', severity: 'must', rule: "A Gola wall unit: no channel and no notch in the sides, no handle; its bottom 23 mm short of the front (Nucleus), joined to both sides; the top and bottom joined as the wall box's, a left and a right side where the bottom's joints differ from the top's." },
];
export function checkGolaWall(u) {
  const bad = [], b = u.parts.find((p) => p.id === 'bottom');
  if ((u.channels ?? []).length || u.side.L.notches.length || u.side.R.notches.length) bad.push('a Gola channel or notch');
  if (u.holes.some((h) => h.purpose === 'handle')) bad.push('a handle');
  if (!b || Math.abs(u.D - b.box[5] - WALL.gola.bottomBack) > 0.01) bad.push(`the bottom not ${WALL.gola.bottomBack} mm short of the front`);
  const jb = ['L', 'R'].map((s) => u.side[s].holes.filter((h) => h.purpose === 'joint bolt' && h.v < u.t).length);
  if (jb.some((n) => n < 2)) bad.push('the bottom not joined to both sides');
  return [{ id: 'K8.gola', severity: 'must', ok: !bad.length, what: bad.length ? bad.join('; ') : `no channel, no handle; the bottom ${WALL.gola.bottomBack} mm short of the front, for the fingers` }];
}

// ---------- loop K10: the wall corner units
import { WALL_L, WALL_BLIND } from './rules/kitchen-wall.mjs';
export const CORNER_WALL_CHECKS = [
  { id: 'K10.size', severity: 'must', rule: 'A wall L corner: both arms the same width, 650 to 750 mm (1 mm steps), each 330 deep; a wall blind corner 700 to 800 mm wide; at the wall heights.' },
  { id: 'K10.blind', severity: 'must', rule: "A wall blind corner: Nucleus's 70 mm return and 50 mm filler at the blind part's edge, the door over the rest (W - D - 72, at least 298 mm), hinged on the side away from the blind part." },
];
export function checkWallCorner(u) {
  const out = [], put = (id, ok, what) => out.push({ id, severity: 'must', ok, what });
  if (u.kind === 'L') {
    const bad = [];
    if (u.W < WALL_L.widths[0] || u.W > WALL_L.widths[1] || u.W !== Math.round(u.W)) bad.push(`${u.W} mm outside ${WALL_L.widths.join(' to ')}`);
    if (u.depth !== WALL_L.D) bad.push(`arms ${u.depth} deep`);
    put('K10.size', !bad.length, bad.length ? bad.join('; ') : `${u.W} × ${u.W} mm, arms ${u.depth} deep, ${u.H} high`);
    return out;
  }
  const bad = [], ret = u.fronts.find((f) => f.kind === 'return'), fil = u.fronts.find((f) => f.kind === 'filler'), door = u.doors[0];
  if (u.W < WALL_BLIND.widths[0] || u.W > WALL_BLIND.widths[1]) bad.push(`${u.W} mm outside ${WALL_BLIND.widths.join(' to ')}`);
  put('K10.size', !bad.length, bad.length ? bad.join('; ') : `${u.W} mm wide, ${u.D} deep, ${u.H} high`);
  const b2 = [];
  if (!ret || ret.w !== 70) b2.push('no 70 mm return'); if (!fil || fil.w !== 50) b2.push('no 50 mm filler');
  if (!door) b2.push('no door'); else {
    if (door.w < WALL_BLIND.doorMin - 0.01) b2.push(`door ${door.w} mm, under ${WALL_BLIND.doorMin}`);
    const blindLeft = fil && fil.x0 < door.x0; if ((blindLeft && door.hinge !== 'R') || (!blindLeft && door.hinge !== 'L')) b2.push('the door hinged on the blind side');
  }
  put('K10.blind', !b2.length, b2.length ? b2.join('; ') : `door ${door.w} mm hinged ${door.hinge === 'L' ? 'left' : 'right'}, away from the blind part; the 70 mm return and 50 mm filler`);
  return out;
}

// ---------- loop K11: the lift-ups
import { LIFT } from './rules/kitchen-wall.mjs';
// a size anywhere from its kind's least to its most, in 1 mm steps (PD, 14 Dec 2026: "a min/max and a 1 mm step jump allowed")
const inR = (L, v) => Number.isInteger(v) && v >= Math.min(...L) && v <= Math.max(...L);
export const LIFT_CHECKS = [
  { id: 'K11.lift', severity: 'must', rule: "A lift-up: a stay lift for one front, a bi-fold lift for two; the fitting's power factor (the cabinet's height times the front's weight) inside its range; its mechanism on both sides on grid lines; its arm fixed to the (upper) front; a bi-fold's fronts joined by 2 middle hinges (3 over 800 mm)." },
  { id: 'K11.data', severity: 'should', rule: "The lift's power factor ranges, the fronts' weights and the hole places are the maker's own; until its drawings come they are typical figures, said as assumed." },
];
export function checkLift(u) {
  const out = [], L = u.lift, bad = [];
  if (!L) bad.push('no lift fitting');
  else {
    if (!L.mech) bad.push(`power factor ${L.pf} past every ${L.type} lift`);
    const n = ['L', 'R'].map((s) => u.side[s].holes.filter((h) => h.purpose === 'lift mechanism').length);
    if (n.some((x) => x !== 4)) bad.push(`mechanism holes ${n.join(' and ')} for 4 a side`);
    if (u.holes.filter((h) => h.purpose === 'lift arm').length !== 2) bad.push('the arm not fixed to the front');
    const lifts = u.fronts.filter((f) => f.kind === 'lift');
    if (L.type === 'bifold') { const lo = lifts.sort((a, b) => a.y0 - b.y0)[0]; if (L.fold !== (lo.w > 800 ? 3 : 2)) bad.push(`${L.fold} middle hinges`); }
    if (L.type !== (lifts.length > 1 ? 'bifold' : 'stay')) bad.push('the wrong kind of lift');
  }
  out.push({ id: 'K11.lift', severity: 'must', ok: !bad.length, what: bad.length ? bad.join('; ') : `${L.mech} for a power factor of ${L.pf} (${u.H} mm × ${L.kg} kg; its range ${L.range.join(' to ')}), on 4 holes a side${L.fold ? `, ${L.fold} middle hinges` : ''}` });
  out.push({ id: 'K11.data', severity: 'should', ok: false, what: `assumed until the maker's drawings come: the power factor ranges, ${LIFT.kgm2.board} kg a square metre for a front (${LIFT.kgm2.glass} in glass), the mechanism's and the arm's holes` });
  return out;
}
