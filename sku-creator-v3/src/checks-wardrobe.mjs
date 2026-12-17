// SKU Creator V3, loop W2: the hinged wardrobe's own checks, on top of the base box's (src/checks.mjs). Musts block it going live.
import { WARD, W2_ASSUMED } from './rules/wardrobe.mjs';
import { TALL } from './rules/kitchen-tall.mjs';
// a size anywhere from its kind's least to its most, in 1 mm steps (PD, 14 Dec 2026: "a min/max and a 1 mm step jump allowed")
const inR = (L, v) => Number.isInteger(v) && v >= Math.min(...L) && v <= Math.max(...L);

export const WARD_CHECKS = [
  { id: 'W2.height', severity: 'must', rule: "The carcass on the 32 mm grid over Nucleus's 1,800 to 2,250 overall, on its 100 mm plinth." },
  { id: 'W2.plinth', severity: 'must', rule: 'The sides run to the floor, the bottom on the plinth, a plinth board at the front screwed up into the bottom; no legs.' },
  { id: 'W2.reach', severity: 'must', rule: "Every handle where a hand reaches it: at most 1,100 mm over the floor for a full-height door (K12's)." },
  { id: 'W2.data', severity: 'should', rule: 'Every number is PD\'s, Nucleus\'s, the makers\' or assumed and said.' },
];
export function checkWardrobe(u) {
  const out = [], put = (id, ok, what) => out.push({ id, severity: WARD_CHECKS.find((c) => c.id === id).severity, ok, what });
  put('W2.height', inR(WARD.heights, u.H), `${u.H} mm carcass, ${u.H + WARD.plinth.h} mm overall${inR(WARD.heights, u.H) ? '' : ', outside its heights'}`);
  {
    const bad = [], pl = u.parts.find((p) => p.role === 'plinth');
    for (const s of ['sideL', 'sideR']) { const p = u.parts.find((x) => x.id === s); if (p.box[1] > -WARD.plinth.h + 0.5) bad.push(`${p.name} stops ${p.box[1]} mm`); }
    if (!pl) bad.push('no plinth board'); if (u.parts.some((p) => p.role === 'leg') || (u.legs ?? []).length) bad.push('legs under a wardrobe');
    if (u.holes.filter((h) => h.purpose === 'plinth screw').length < 2) bad.push('the plinth not screwed up');
    put('W2.plinth', !bad.length, bad.length ? bad.join('; ') : `sides to the floor, a ${WARD.plinth.h} mm plinth board, ${u.holes.filter((h) => h.purpose === 'plinth screw').length} screws up into the bottom`);
  }
  {
    // each door's handle at most TALL.reach over the floor, or as low as the door allows where the door starts higher
    const bad = [], low = (f) => f.y0 + 40 + 160 + WARD.plinth.h;
    let top = 0;
    for (const f of u.fronts.filter((x) => x.kind === 'door')) { const ys = u.holes.filter((h) => h.part === f.id && h.purpose === 'handle').map((h) => h.at[1] + WARD.plinth.h); if (!ys.length) continue; const y = Math.max(...ys); top = Math.max(top, y); if (y > TALL.reach + 0.5 && y > low(f) + 0.5) bad.push(`${f.name}'s handle at ${y} mm`); }
    put('W2.reach', !bad.length, bad.length ? bad.join('; ') : top ? `the highest handle at ${top} mm over the floor` : 'no handles');
  }
  put('W2.data', false, W2_ASSUMED.join('; '));
  return out;
}
