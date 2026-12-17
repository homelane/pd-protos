// SKU Creator V3, loop K12: the checks on the tall unit, on top of the base box's own (less its counter check: a tall unit
// has no counter). Musts block it going live; shoulds are said.
import { TALL, K12_ASSUMED } from './rules/kitchen-tall.mjs';
// a size anywhere from its kind's least to its most, in 1 mm steps (PD, 14 Dec 2026: "a min/max and a 1 mm step jump allowed")
const inR = (L, v) => Number.isInteger(v) && v >= Math.min(...L) && v <= Math.max(...L);

export const TALL_CHECKS = [
  { id: 'K12.height', severity: 'must', rule: 'A tall unit is made at the tall heights on the 32 mm grid (1,936, 2,032; the mid-tall pantry 1,296), on the run\'s legs.' },
  { id: 'K12.fixed', severity: 'must', rule: "A pantry has a fixed shelf at the grid line nearest its middle (Nucleus), joined to both sides; its adjustable shelves keep clear of it." },
  { id: 'K12.bays', severity: 'must', rule: "A housing: a fixed shelf under and over each appliance, each niche on the grid at least as the makers need it (an oven 585 high, a microwave 450; 560 wide, 550 deep), open at the back behind the appliances, the back kept under and over them." },
  { id: 'K12.reach', severity: 'must', rule: "Every handle where a hand reaches it: none over 1,900 mm from the floor." },
  { id: 'K12.data', severity: 'should', rule: "Every number is Nucleus's, the base box's or as sold; anything assumed is said." },
];
export function checkTall(u, heights = TALL.heights, legs = 100) {
  const out = [], put = (id, ok, what) => out.push({ id, severity: TALL_CHECKS.find((c) => c.id === id).severity, ok, what });
  const T = u.tall ?? { fixed: [], appliances: [] }, { H, W, t } = u;
  put('K12.height', inR(heights, H) && u.legs.length > 0, `${H} mm on ${legs} mm legs, of the tall heights ${heights.join(', ')}`);
  const bolts = (g) => ['L', 'R'].every((s) => u.side[s].holes.filter((h) => h.purpose === 'joint bolt' && Math.abs(h.v - g) < 0.01).length >= 2);
  if (!T.appliances.length) {
    const mid = T.fixed.find((f) => /middle/.test(f.why)), bad = [];
    if (!mid) bad.push('no fixed shelf at the middle'); else if (!bolts(mid.g)) bad.push('the fixed shelf not joined to both sides');
    for (const s of (u.shelves ?? []).filter((x) => x.fit)) if (mid && Math.abs(s.y0 + t / 2 - mid.g) < t + 40) bad.push(`shelf ${s.k} on top of the fixed shelf`);
    put('K12.fixed', !bad.length, bad.length ? bad.join('; ') : `a fixed shelf at ${mid.g} mm (the middle ${H / 2}), joined to both sides`);
  } else {
    const bad = [];
    for (const a of T.appliances) {
      const B = TALL.bays[a.kind];
      if (!a.fit) { bad.push(`no room for the ${a.kind}`); continue; }
      if (a.h < B.min) bad.push(`the ${a.kind}'s niche ${a.h} high, under ${B.min}`);
      if (a.w < TALL.bays.width) bad.push(`the ${a.kind}'s niche ${a.w} wide, under ${TALL.bays.width}`);
      if (a.d < TALL.bays.depth) bad.push(`the ${a.kind}'s niche ${a.d} deep, under ${TALL.bays.depth}`);
      const lo = a.y0, hi = a.y0 + a.h, back = u.parts.filter((p) => p.role === 'back');
      if (back.some((p) => p.box[1] < hi - 1 && p.box[4] > lo + 1)) bad.push(`a back behind the ${a.kind}`);
      for (const f of u.fronts) if (f.y0 < hi - 1 && f.y0 + f.h > lo + 1) bad.push(`${f.name} over the ${a.kind}'s niche`);
    }
    for (const f of T.fixed) if (!bolts(f.g)) bad.push(`${f.why} not joined to both sides`);
    put('K12.bays', !bad.length, bad.length ? bad.join('; ') : T.appliances.map((a) => `${a.kind} niche ${a.w} × ${a.h} × ${a.d} from ${a.y0} mm`).join('; ') + `; ${T.fixed.length} fixed shelves, no back behind the appliances`);
  }
  const hs = u.holes.filter((h) => h.purpose === 'handle').map((h) => h.at[1] + legs), top = hs.length ? Math.max(...hs) : 0;
  put('K12.reach', top <= 1900, hs.length ? `the highest handle at ${top} mm from the floor` : 'no handles');
  put('K12.data', false, [...K12_ASSUMED, ...(T.moved ?? []).map((m) => `${m.what} moved ${m.shift > 0 ? 'up' : 'down'} ${Math.abs(m.shift)} mm to meet the grid's fixed shelf`)].join('; '));
  return out;
}
