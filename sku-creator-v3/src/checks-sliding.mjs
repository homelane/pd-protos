// SKU Creator V3, loop W3: the sliding wardrobe's own checks; each box is checked as a bare wardrobe box (W2's and the
// base box's checks) before these.
import { SLIDE, W3_ASSUMED } from './rules/sliding.mjs';
import { WARD, WARD_RULES } from './rules/wardrobe.mjs';
import { checkUnit } from './checks.mjs';
import { checkWardrobe } from './checks-wardrobe.mjs';
// a size anywhere from its kind's least to its most, in 1 mm steps (PD, 14 Dec 2026: "a min/max and a 1 mm step jump allowed")
const inR = (L, v) => Number.isInteger(v) && v >= Math.min(...L) && v <= Math.max(...L);

export const SLIDE_CHECKS = [
  { id: 'W3.width', severity: 'must', rule: 'Two doors 1,500 to 2,200 wide, three 2,250 to 3,000 (what homes bought); the carcass on the 32 mm grid.' },
  { id: 'W3.boxes', severity: 'must', rule: 'One box a door, each 400 to 1,200 wide, together the wardrobe\'s width, bolted to the next with 4 connectors through both sides.' },
  { id: 'W3.doors', severity: 'must', rule: "The doors cover the opening, each two overlapping 25 (inset) or more (overlay), next doors in different lanes, inset doors the inside height less 30 (Nucleus's)." },
  { id: 'W3.track', severity: 'must', rule: "The tracks across the opening, screwed into every box's top (and bottom, inset), their lanes inside the box (inset) or in front of it (overlay)." },
  { id: 'W3.board', severity: 'must', rule: 'Each door from one 2,440 x 1,220 board: at most 1,200 x 2,400.' },
  { id: 'W3.hang', severity: 'should', rule: "500 inside behind the doors' lanes, for a hanger." },
  { id: 'W3.data', severity: 'should', rule: 'Every number is Nucleus\'s, sold, or assumed and said.' },
];
export function checkSliding(s) {
  const out = [], put = (id, ok, what) => out.push({ id, severity: SLIDE_CHECKS.find((c) => c.id === id).severity, ok, what });
  const [lo, hi] = SLIDE.widths[s.doors] ?? [0, 0];
  put('W3.width', s.W >= lo && s.W <= hi && inR(WARD.heights, s.H), `${s.doors} doors, ${s.W} mm wide (${lo} to ${hi}), ${s.H} carcass${inR(WARD.heights, s.H) ? '' : ' off the grid'}`);
  {
    const why = [], sum = s.boxes.reduce((a, b) => a + b.w, 0);
    if (s.boxes.length !== s.doors) why.push(`${s.boxes.length} boxes for ${s.doors} doors`);
    if (sum !== s.W) why.push(`the boxes come to ${sum}`);
    for (const b of s.boxes) if (b.w < SLIDE.box.min || b.w > SLIDE.box.max) why.push(`a box ${b.w} wide`);
    for (let i = 0; i + 1 < s.boxes.length; i++) { const a = s.boxes[i].u.side.R.holes.filter((h) => h.purpose === 'box connector'), b = s.boxes[i + 1].u.side.L.holes.filter((h) => h.purpose === 'box connector'); if (a.length < SLIDE.connector.n || JSON.stringify(a.map((h) => [h.u, h.v])) !== JSON.stringify(b.map((h) => [h.u, h.v]))) why.push(`boxes ${i + 1} and ${i + 2} not bolted through on matching holes`); }
    put('W3.boxes', !why.length, why.length ? why.join('; ') : `${s.boxes.map((b) => b.w).join(' + ')} mm, bolted with ${SLIDE.connector.n} connectors a joint`);
  }
  {
    const why = [], inset = s.opening === 'Inset', x0 = inset ? s.t : 0, x1 = inset ? s.W - s.t : s.W, ds = [...s.slides].sort((a, b) => a.x0 - b.x0), need = inset ? SLIDE.inset.overlap : SLIDE.overlay.more[s.doors]; // Nucleus's 3-door overlay overlaps 60 on the left, 30 on the right
    if (Math.abs(ds[0].x0 - x0) > 0.6 || Math.abs(ds.at(-1).x0 + ds.at(-1).w - x1) > 0.6) why.push(`the doors span ${ds[0].x0} to ${ds.at(-1).x0 + ds.at(-1).w}, the opening ${x0} to ${x1}`);
    for (let i = 0; i + 1 < ds.length; i++) { const ov = Math.round((ds[i].x0 + ds[i].w - ds[i + 1].x0) * 10) / 10; if (ov < need - 0.6) why.push(`${ds[i].name} and ${ds[i + 1].name} overlap ${ov}`); if (ds[i].lane === ds[i + 1].lane) why.push(`${ds[i].name} and ${ds[i + 1].name} in one lane`); }
    if (inset) for (const d of ds) if (Math.abs(d.h - (s.H - 2 * s.t - SLIDE.inset.trackGap)) > 0.6) why.push(`${d.name} ${d.h} high`);
    put('W3.doors', !why.length, why.length ? why.join('; ') : `${ds.length} doors of ${ds.map((d) => d.w).join(', ')} x ${ds[0].h}, overlapping ${need}, in ${new Set(ds.map((d) => d.lane)).size} lanes`);
  }
  {
    const why = [], inset = s.opening === 'Inset';
    for (const [i, b] of s.boxes.entries()) { const top = b.u.holes.filter((h) => h.part === 'top' && h.purpose === 'track screw').length, bot = b.u.holes.filter((h) => h.part === 'bottom' && h.purpose === 'track screw').length; if (top < 2) why.push(`box ${i + 1}: ${top} screws in its top`); if (inset && bot < 2) why.push(`box ${i + 1}: ${bot} screws in its bottom`); }
    if (inset && (s.lanes.back < 0 || s.lanes.front > s.D)) why.push('the lanes outside the box');
    if (!inset && s.lanes.back < s.D - 0.5) why.push('the lanes behind the box front');
    for (const t of s.tracks) if (Math.abs(t.len - (inset ? s.W - 2 * s.t : s.W)) > 0.6) why.push(`${t.name} ${t.len} long`);
    put('W3.track', !why.length, why.length ? why.join('; ') : `top${inset ? ' and bottom' : ''} tracks ${s.tracks[0].len} long, ${s.boxes.map((b) => b.u.holes.filter((h) => h.purpose === 'track screw').length).join(' + ')} screws`);
  }
  { const big = s.slides.filter((d) => d.w > SLIDE.door.maxW || d.h > SLIDE.door.maxH); put('W3.board', !big.length, big.length ? big.map((d) => `${d.name} ${d.w} x ${d.h}`).join('; ') : `the largest door ${Math.max(...s.slides.map((d) => d.w))} x ${s.slides[0].h}`); }
  put('W3.hang', s.behind >= SLIDE.hangDepth, `${s.behind} mm inside behind the lanes`);
  put('W3.data', false, W3_ASSUMED.join('; '));
  return out;
}

const BOX_R = { ...WARD_RULES, widths: { ...WARD_RULES.widths, shutter: { ...WARD_RULES.widths.shutter, O: [SLIDE.box.min, SLIDE.box.max] } }, open: { ...WARD_RULES.open, widths: [SLIDE.box.min, SLIDE.box.max] } };
const NOT_BOX = new Set(['K1.height.counter', 'K1.height', 'W2.reach']);
/** every check on a sliding wardrobe: each box as a bare wardrobe box (the first failing box named), then the wardrobe's own */
export function checkSlidingAll(s) {
  const byId = new Map();
  for (const [i, b] of s.boxes.entries()) for (const r of [...checkUnit(b.u, BOX_R), ...checkWardrobe(b.u)].filter((x) => !NOT_BOX.has(x.id))) { const k = byId.get(r.id); if (!k || (!r.ok && k.ok)) byId.set(r.id, { ...r, what: `box ${i + 1}: ${r.what}` }); }
  return [...byId.values(), ...checkSliding(s)];
}
