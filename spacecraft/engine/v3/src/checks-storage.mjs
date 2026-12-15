// SKU Creator V3, loop W4: the storage unit's own checks, on top of the base box's (src/checks.mjs). Musts block it going live.
import { STORE, W4_ASSUMED } from './rules/storage.mjs';
import { MAKERS, runnerFor } from './makers.mjs';
// a size anywhere from its kind's least to its most, in 1 mm steps (PD, 14 Dec 2026: "a min/max and a 1 mm step jump allowed")
const inR = (L, v) => Number.isInteger(v) && v >= Math.min(...L) && v <= Math.max(...L);

export const STORE_CHECKS = [
  { id: 'W4.height', severity: 'must', rule: "The carcass on the 32 mm grid, 208 to 1,104 (Nucleus's 300 to 1,200 overall less its 100 mm base), on its 100 mm plinth." },
  { id: 'W4.plinth', severity: 'must', rule: "W2's plinth: the sides run to the floor, a plinth board at the front screwed up into the bottom; no legs." },
  { id: 'W4.box', severity: 'must', rule: "The layout's top (K1's two flat rails, front and rear, or K2's full top for an open unit), a bottom, and a back in its grooves from the bottom to the top." },
  { id: 'W4.depth', severity: 'must', rule: 'A depth homes bought storage units at (330, 380, 430, 560); a drawer unit only with a maker whose runner fits that depth inside.' },
  { id: 'W4.open', severity: 'must', rule: 'Handle: a handle on every front; push to open: no handle, a latch on the bottom behind each door\'s free edge; G-profile: a profile over each front.' },
  { id: 'W4.inside', severity: 'must', rule: 'Inside, fixed and adjustable shelves only: no partition, no fitting; a fixed shelf over a drawer that has an open space above it.' },
  { id: 'W4.data', severity: 'should', rule: "Every number is PD's, Nucleus's, the makers' or assumed and said." },
];
export function checkStorage(u, L) {
  const out = [], put = (id, ok, what) => out.push({ id, severity: STORE_CHECKS.find((c) => c.id === id).severity, ok, what });
  const P = STORE.plinth.h;
  put('W4.height', inR(STORE.heights, u.H), `${u.H} mm carcass, ${u.H + P} mm overall${inR(STORE.heights, u.H) ? '' : ', outside its heights'}`);
  {
    const bad = [], pl = u.parts.find((p) => p.role === 'plinth');
    for (const s of ['sideL', 'sideR']) { const p = u.parts.find((x) => x.id === s); if (p.box[1] > -P + 0.5) bad.push(`${p.name} stops ${p.box[1]} mm`); }
    if (!pl) bad.push('no plinth board'); if ((u.legs ?? []).length) bad.push('legs under a plinth');
    if (u.holes.filter((h) => h.purpose === 'plinth screw').length < 2) bad.push('the plinth not screwed up');
    put('W4.plinth', !bad.length, bad.length ? bad.join('; ') : `sides to the floor, a ${P} mm plinth board, ${u.holes.filter((h) => h.purpose === 'plinth screw').length} screws up into the bottom`);
  }
  {
    const ids = new Set(u.parts.map((p) => p.id)), back = u.parts.find((p) => p.id === 'back'), bad = [], want = L?.top === 'full' ? 'full' : 'rails';
    if (u.top !== want) bad.push(`a ${u.top} top for the layout's ${want}`);
    if (want === 'rails' && !(ids.has('railF') && ids.has('railR'))) bad.push('a top rail missing');
    if (want === 'full' && !ids.has('top')) bad.push('no top');
    if (!ids.has('bottom')) bad.push('no bottom');
    if (!back) bad.push('no back');
    else if (back.box[1] > u.t || back.box[4] < u.H - u.t) bad.push(`the back ${back.box[1]} to ${back.box[4]} mm, short of the grooves`);
    put('W4.box', !bad.length, bad.length ? bad.join('; ') : `${want === 'full' ? 'a full top' : 'two flat top rails'}, a bottom and a ${u.tb} mm back from ${back.box[1]} to ${back.box[4]} mm`);
  }
  {
    const bad = [], run = runnerFor(u.maker, STORE.inside(u.D));
    if (!(u.D >= Math.min(...STORE.depths) && u.D <= Math.max(...STORE.depths))) bad.push(`${u.D} mm is outside the depths made (${Math.min(...STORE.depths)} to ${Math.max(...STORE.depths)})`);
    if (u.drawers.length && !run) bad.push(`no ${MAKERS[u.maker].name} runner fits ${STORE.inside(u.D)} mm inside`);
    if (u.drawers.length && run && u.runnerLength !== run.length) bad.push(`a ${u.runnerLength} mm runner for the ${run.length} that fits`);
    put('W4.depth', !bad.length, bad.length ? bad.join('; ') : `${u.D} deep${u.drawers.length ? `, ${MAKERS[u.maker].name}'s ${run.length} mm runner in ${STORE.inside(u.D)} mm inside` : ''}`);
  }
  {
    const mv = u.moving ?? [], doors = u.fronts.filter((f) => f.kind === 'door'), bad = [], hasH = (f) => u.holes.some((h) => h.part === f.id && h.purpose === 'handle');
    if (u.opening === 'Handle') for (const f of mv) if (!hasH(f)) bad.push(`${f.name} has no handle`);
    if (u.opening === 'Push') { if ((u.latches ?? []).length !== doors.length) bad.push(`${(u.latches ?? []).length} latches for ${doors.length} doors`); if (mv.some(hasH)) bad.push('a handle on a push-to-open front'); }
    if (u.opening === 'G-profile') { for (const f of mv) if (!u.gprofiles.some((g) => g.front === f.id)) bad.push(`${f.name} has no G-profile`); if (mv.some(hasH)) bad.push('a handle with a G-profile'); }
    if (u.opening === 'None' && mv.length) bad.push('fronts on an open unit');
    put('W4.open', !bad.length, bad.length ? bad.join('; ') : u.opening === 'Push' ? `${doors.length} push latch${doors.length === 1 ? '' : 'es'}${u.drawers.length ? ` and ${u.drawers.length} drawer${u.drawers.length > 1 ? 's' : ''} on push-to-open runners` : ''}, no handles` : u.opening === 'Handle' ? `a handle on each of ${mv.length} front${mv.length === 1 ? '' : 's'}` : u.opening === 'G-profile' ? `a G-profile over each of ${mv.length} front${mv.length === 1 ? '' : 's'}` : 'open, no fronts');
  }
  {
    const bad = [], roles = u.parts.map((p) => p.role);
    if (roles.includes('partition')) bad.push('a partition');
    if (u.corner || u.pullout || (u.baskets ?? []).length || (u.fitout ?? []).some(Boolean)) bad.push('a fitting');
    if (u.shelvesAsked > STORE.shelves.max) bad.push(`${u.shelvesAsked} shelves, over ${STORE.shelves.max}`);
    const top = [...(u.moving ?? [])].sort((a, b) => b.y0 + b.h - (a.y0 + a.h))[0];
    if (top?.kind === 'drawer' && u.H - (top.y0 + top.h) > 120 && !u.shelfOver) bad.push('open over a drawer with no fixed shelf over it');
    const fixed = u.parts.filter((p) => p.role === 'shelf').length, adj = (u.shelves ?? []).filter((s) => s.fit).length;
    put('W4.inside', !bad.length, bad.length ? bad.join('; ') : `${fixed ? `${fixed} fixed shel${fixed > 1 ? 'ves' : 'f'}` : 'no fixed shelf'}, ${adj} adjustable shel${adj === 1 ? 'f' : 'ves'}`);
  }
  put('W4.data', false, W4_ASSUMED.join('; '));
  return out;
}
