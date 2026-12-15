// SKU Creator V3, loop W1: the loft's own checks, on top of the base box's (src/checks.mjs). Musts block it going live.
import { LOFT, W1_ASSUMED } from './rules/loft.mjs';
// a size anywhere from its kind's least to its most, in 1 mm steps (PD, 14 Dec 2026: "a min/max and a 1 mm step jump allowed")
const inR = (L, v) => Number.isInteger(v) && v >= Math.min(...L) && v <= Math.max(...L);

export const LOFT_CHECKS = [
  { id: 'W1.height', severity: 'must', rule: "On the 32 mm grid, 400 to 1,300 (Nucleus's), no legs." },
  { id: 'W1.box', severity: 'must', rule: 'Full top and a bottom, no back: rails at the rear, top and bottom, in its place.' },
  { id: 'W1.seat', severity: 'must', rule: "On a wardrobe: no hangers, 4 screws down through its bottom, at the wardrobe's depth or the loft box's 430; over the kitchen: hung on the wall box's two hangers, at the wall box's depth or 430." },
  { id: 'W1.top', severity: 'must', rule: 'A top filler of none, or 100 to 300 (a frame loft, Nucleus), across the whole width, the shutters ending under it.' },
  { id: 'W1.open', severity: 'must', rule: 'Push to open: a latch on the bottom behind each door\'s free edge and no handle; a handle low on each door; a G-profile under each.' },
  { id: 'W1.data', severity: 'should', rule: 'Every number is PD\'s, Nucleus\'s, the makers\' or assumed and said.' },
];
export function checkLoft(u) {
  const out = [], put = (id, ok, what) => out.push({ id, severity: LOFT_CHECKS.find((c) => c.id === id).severity, ok, what });
  put('W1.height', inR(LOFT.heights, u.H) && !u.parts.some((p) => p.role === 'leg'), `${u.H} mm${inR(LOFT.heights, u.H) ? '' : ', outside its heights'}`);
  const ids = new Set(u.parts.map((p) => p.id)), roles = u.parts.map((p) => p.role);
  put('W1.box', ids.has('top') && ids.has('bottom') && !roles.includes('back') && ids.has('backRailT') && ids.has('backRailB'), `top ${ids.has('top') ? 'yes' : 'no'}, bottom ${ids.has('bottom') ? 'yes' : 'no'}, back ${roles.includes('back') ? 'yes' : 'none'}, rear rails ${ids.has('backRailT') && ids.has('backRailB') ? 'top and bottom' : 'missing'}`);
  {
    const on = u.loft?.on, seats = u.holes.filter((h) => h.purpose === 'seat screw').length, bad = [];
    if (on === 'wardrobe') { if (u.hangers.length) bad.push('hangers on a loft that sits on a wardrobe'); if (seats !== 4) bad.push(`${seats} seat screws`); if (!(u.D >= Math.min(...LOFT.depths.wardrobe) && u.D <= Math.max(...LOFT.depths.wardrobe))) bad.push(`${u.D} deep`); }
    else { if (u.hangers.length !== 2) bad.push(`${u.hangers.length} hangers`); if (seats) bad.push('seat screws on a hung loft'); if (!(u.D >= Math.min(...LOFT.depths.wall) && u.D <= Math.max(...LOFT.depths.wall))) bad.push(`${u.D} deep`); }
    put('W1.seat', !bad.length, bad.length ? bad.join('; ') : on === 'wardrobe' ? `on the wardrobe, ${u.D} deep, 4 screws down through its bottom` : `hung over the kitchen, ${u.D} deep, on 2 hangers`);
  }
  {
    const tf = u.loft?.top ?? 0, fill = u.fronts.filter((f) => f.kind === 'filler'), bad = [], doors = u.fronts.filter((f) => f.kind === 'door');
    if (tf && (tf < LOFT.topFiller.min || tf > LOFT.topFiller.max)) bad.push(`a ${tf} mm top filler`);
    if (tf && (fill.length !== 1 || fill[0].w < u.W - 3 || Math.abs(fill[0].y0 + fill[0].h - u.H) > 1)) bad.push('the top filler not across the top');
    if (!tf && fill.length) bad.push('a filler with none asked');
    for (const d of doors) if (d.y0 + d.h > u.H - tf + 0.5) bad.push(`${d.name} runs into the top filler`);
    put('W1.top', !bad.length, bad.length ? bad.join('; ') : tf ? `a ${tf} mm top filler, the shutters ${Math.round(doors[0].h)} high under it` : 'no top filler: the shutters the box\'s height');
  }
  {
    const doors = u.fronts.filter((f) => f.kind === 'door'), bad = [], hasH = (f) => u.holes.some((h) => h.part === f.id && h.purpose === 'handle');
    if (u.opening === 'Push') { if ((u.latches ?? []).length !== doors.length) bad.push(`${(u.latches ?? []).length} latches for ${doors.length} doors`); if (doors.some(hasH)) bad.push('a handle on a push-to-open door'); }
    if (u.opening === 'Handle') for (const d of doors) { const hy = u.holes.filter((h) => h.part === d.id && h.purpose === 'handle').map((h) => h.at[1]); if (!hy.length) bad.push(`${d.name} has no handle`); else if (Math.max(...hy) > d.y0 + Math.max(d.h / 2, 200)) bad.push(`${d.name}'s handle at ${Math.max(...hy)} mm, high on the door, out of reach from below`); }
    if (u.opening === 'G-profile') for (const d of doors) if (!u.gprofiles.some((g) => g.front === d.id && g.under)) bad.push(`${d.name} has no G-profile under it`);
    put('W1.open', !bad.length, bad.length ? bad.join('; ') : u.opening === 'Push' ? `${doors.length} push latch${doors.length > 1 ? 'es' : ''}, no handles` : u.opening === 'Handle' ? 'a handle low on each door' : 'a G-profile under each door');
  }
  put('W1.data', false, W1_ASSUMED.join('; '));
  return out;
}
