// SKU Creator V3, loop K6: the checks on an L corner unit (src/lunit.mjs). Musts block it going live; shoulds are said.
// The same shape as src/checks.mjs's: { id, severity, ok, what }.
import { RULES, hingesFor, counterAt, heightAllowed } from './rules/kitchen-base.mjs';
import { LRULES } from './rules/kitchen-lcorner.mjs';
import { MAKERS } from './makers.mjs';

export const L_CHECKS = [
  { id: 'K6.size', severity: 'must', rule: 'Both arms the same width, in the range homes bought (800 to 1,200 mm, 1 mm steps), each the base box\'s 560 mm deep; the carcass height the base box\'s (550 to 750 mm, 10 mm steps; PD, 11 Dec 2026). The counter\'s height is reported, the kitchen\'s choice.' },
  { id: 'K6.box', severity: 'must', rule: 'Two end panels, an L-shaped bottom and top between them, two backs; each end panel joined to the bottom, the top and any fixed shelf by cam, bolt and dowel at the base box\'s places.' },
  { id: 'K6.door', severity: 'must', rule: 'Two leaves, each at least 200 mm: the first hung on its end panel by as many hinges as a door that tall takes, its plates on the end panel; the second hung on the first by as many fold hinges, folding flat onto it; both inside the panels\' edges and clear of each other at the fold.' },
  { id: 'K6.grid', severity: 'must', rule: 'Every hole in an end panel sits on the 32 mm grid (the joints at the board\'s centre, the rest on the grid lines).' },
  { id: 'K6.inside', severity: 'must', rule: 'Bare: the shelves asked for (0 to 3) as in a shutter unit: L-shaped, on pins on grid lines, spread through the door zone, at least 120 mm apart, clear of the hinge plates and set back from the fronts. With the carousel: no loose shelves; its trays inside the carcass with their clearance, its cut-out quarter facing the door so both leaves shut past it, each tray on its own bearing (no centre pole), the two bearings on one vertical, the lower tray clear of the upper tray\'s fixed shelf, from an 800 mm carcass.' },
  { id: 'K6.maker', severity: 'should', rule: 'The carousel is the kitchen\'s maker\'s; Hettich\'s is used in any kitchen until another maker\'s is sold.' },
  { id: 'K6.data', severity: 'should', rule: 'Every number is Nucleus\'s, the maker\'s or sold; any assumed number is named until its source comes.' },
];

export function checkL(u, R = RULES, L = LRULES) {
  const out = [], put = (id, ok, what) => out.push({ id, severity: L_CHECKS.find((c) => c.id === id).severity, ok, what });
  const { W, H, depth: D, t, tb } = u, P = R.system32.pitch;
  {
    const bad = [];
    if (W < L.widths[0] || W > L.widths[1] || W !== Math.round(W)) bad.push(`${W} mm outside ${L.widths[0]} to ${L.widths[1]}`);
    if (D !== L.D) bad.push(`arms ${D} deep`);
    if (!heightAllowed(H, R)) bad.push(`${H} mm, not a base box height`);
    put('K6.size', !bad.length, bad.length ? bad.join('; ') : `${W} × ${W} mm, arms ${D} deep, ${H} high (counter at ${counterAt(H, R)} mm)${L.usual.includes(W) ? '' : ' (not one of the usual sizes)'}`);
  }
  {
    const bad = [], ids = new Set(u.parts.map((p) => p.id));
    for (const p of ['sideA', 'sideB', 'backA', 'backB', 'bottom', 'top']) if (!ids.has(p)) bad.push(`no ${p}`);
    for (const s of ['A', 'B']) {
      const hs = u.holes.filter((h) => h.side === s), bolts = hs.filter((h) => h.purpose === 'joint bolt').length, dowels = hs.filter((h) => h.purpose === 'dowel').length;
      const cams = u.holes.filter((h) => h.purpose === 'joint cam' && h.of === s).length;
      if (!bolts || bolts !== dowels || bolts !== cams || bolts % 2) bad.push(`end panel ${s}: ${bolts} bolts, ${dowels} dowels, ${cams} cams`);
    }
    put('K6.box', !bad.length, bad.length ? bad.join('; ') : `2 end panels, L bottom and top, 2 backs; ${u.holes.filter((h) => h.purpose === 'joint bolt').length} cam-and-bolt joints, each with its dowel`);
  }
  {
    const bad = [], [A, B] = u.fronts, E = L.door, rv = R.fronts.reveal - 0.01;
    if (u.fronts.length !== 2) bad.push(`${u.fronts.length} leaves`);
    for (const f of [A, B]) { if (f.w < E.minLeaf) bad.push(`leaf ${f.leaf} ${f.w} mm, under ${E.minLeaf}`); if (f.y0 < rv || f.y0 + f.h > H - rv) bad.push(`leaf ${f.leaf} outside the height`); }
    if (A.x0 + A.w > W - E.edge + 0.01) bad.push('leaf A past its end panel');
    if (B.z0 + B.w > W - E.edge + 0.01) bad.push('leaf B past its end panel');
    if (B.z0 - (D + u.tf) < E.foldGap - 0.01) bad.push('the leaves touch at the fold');
    const need = hingesFor(A.h, Math.max(A.w, B.w), R), cups = u.holes.filter((h) => h.part === 'f1' && h.purpose === 'hinge cup').length, plates = u.holes.filter((h) => h.side === 'A' && h.purpose === 'hinge plate').length;
    const fold = u.holes.filter((h) => h.part === 'f2' && h.purpose === 'fold hinge').length;
    // a two-door L (an aluminium glass corner, loop FX): leaf B on its own end panel, as many hinges as leaf A; no fold
    // (WF's hinge hook may add to a heavy door's hinges, so the least is checked; WF.hinges checks the weight)
    const split = u.doorsKind === 'split', cupsB = u.holes.filter((h) => h.part === 'f2' && h.purpose === 'hinge cup').length, platesB = u.holes.filter((h) => h.side === 'B' && h.purpose === 'hinge plate').length;
    if (cups < need || plates !== 2 * cups) bad.push(`leaf A on ${cups} hinges (${plates} plate holes) for ${need}`);
    if (split) { if (fold) bad.push(`${fold} fold hinges on a two-door corner`); if (cupsB < need || platesB !== 2 * cupsB) bad.push(`leaf B on ${cupsB} hinges (${platesB} plate holes) for ${need}`); }
    else if (fold !== need) bad.push(`${fold} fold hinges for ${need}`);
    put('K6.door', !bad.length, bad.length ? bad.join('; ') : split ? `two doors: leaf A ${A.w} × ${A.h} on ${cups} hinges on end panel A, closed first; leaf B ${B.w} × ${B.h} on ${cupsB} hinges on end panel B, closed second and opened first` : `leaf A ${A.w} × ${A.h} on ${need} hinges on end panel A; leaf B ${B.w} × ${B.h} on ${fold} fold hinges, ${r1(B.z0 - D - u.tf)} mm clear at the fold${u.opening === 'G-profile' ? '; a G-profile over both' : '; the handle on leaf B by its free edge'}`);
  }
  {
    const off = u.holes.filter((h) => h.side).filter((h) => !(['joint bolt', 'dowel'].includes(h.purpose) ? Math.abs(h.v - t / 2) < 0.01 || Math.abs(h.v - (H - t / 2)) < 0.01 || u.lines.some((g) => Math.abs(g - h.v) < 0.01) : u.lines.some((g) => Math.abs(g - h.v) < 0.01)));
    put('K6.grid', !off.length, off.length ? `${off.length} hole(s) off the grid: ${off.slice(0, 3).map((h) => `${h.purpose} at ${h.v}`).join(', ')}` : `${u.holes.filter((h) => h.side).length} holes in the end panels, all on the grid`);
  }
  {
    const bad = [];
    if (u.fitting === 'carousel') {
      const c = u.carousel, r = c.dia / 2, C = L.carousel;
      if (u.shelves.length) bad.push('loose shelves with the carousel');
      if (W < C.minCarcass) bad.push(`${W} mm, under the carousel's ${C.minCarcass}`);
      if (c.cx - r < tb + C.clear - 0.01 || c.cz - r < tb + C.clear - 0.01) bad.push('a tray into a back');
      if (c.cx + r > W - t - C.clear + 0.01 || c.cz + r > W - t - C.clear + 0.01) bad.push('a tray into an end panel');
      if (D < c.cx || D < c.cz) bad.push('the cut-out quarter does not face the door (a leaf hits a tray)');
      const lower = u.holes.filter((h) => h.purpose === 'carousel' && h.part === 'bottom'), upper = u.holes.filter((h) => h.purpose === 'carousel' && h.part === 'cshelf');
      if (!lower.length || lower.length !== upper.length || lower.some((h, i) => Math.hypot(h.at[0] - upper[i].at[0], h.at[2] - upper[i].at[2]) > 0.01)) bad.push('the two bearings not on one vertical');
      if (c.trays[0] + c.rim > c.shelfAt - t / 2 - 10) bad.push(`the lower tray's rail (${r1(c.trays[0] + c.rim)} mm) into the fixed shelf (${r1(c.shelfAt - t / 2)} mm)`);
      if (c.trays[1] + c.rim > H - t - 10) bad.push('the upper tray into the top');
      put('K6.inside', !bad.length, bad.length ? bad.join('; ') : `${C.name} (${C.article}): ${c.trays.length} trays ${c.dia} mm across at ${c.trays.join(' and ')} mm, each on its own bearing ${r1(c.cx)} mm off each back (the upper one on a fixed L shelf at ${c.shelfAt} mm, no centre pole); turning, a tray passes ${c.sweep} mm out through the open door`);
    } else {
      const SH = R.shelves, sh = u.shelves.filter((x) => x.fit), plates = u.holes.filter((h) => h.side === 'A' && h.purpose === 'hinge plate');
      if (u.shelves.some((x) => !x.fit)) bad.push(`${u.shelves.length} shelves asked; the door zone holds ${u.shelvesMax}`);
      if (sh.length > SH.max) bad.push(`${sh.length} shelves`);
      sh.forEach((x, i) => {
        if (!u.lines.includes(x.pin)) bad.push(`a shelf's pins at ${x.pin}, off the grid`);
        const below = i ? sh[i - 1].y0 + t : t; if (x.y0 - below < SH.minGap - 0.01) bad.push(`shelf ${i + 1} ${r1(x.y0 - below)} mm over the one below`);
        if (x.y0 + t > H - t - SH.minGap / 2 + 0.01) bad.push(`shelf ${i + 1} too near the top`);
        for (const v of x.positions) if (plates.some((p) => Math.abs(p.v - v) <= 12)) bad.push(`a pin at ${v} meets a hinge plate`);
      });
      put('K6.inside', !bad.length, bad.length ? bad.join('; ') : sh.length ? `${sh.length} L-shaped shel${sh.length > 1 ? 'ves' : 'f'} at ${sh.map((x) => x.y0).join(', ')} mm (largest move from even spacing ${Math.max(...sh.map((x) => Math.abs(x.shift)))} mm), each with pins one position above and below where they fit, ${L.shelves.setback} mm back from the fronts` : `no shelves (holds up to ${u.shelvesMax})`);
    }
  }
  if (u.fitting) put('K6.maker', /^hettich/.test(u.maker), /^hettich/.test(u.maker) ? 'Hettich\'s carousel, the kitchen\'s maker\'s' : `Hettich's carousel in a ${MAKERS[u.maker].name} kitchen, until its own is sold`);
  {
    const named = ['the leaves\' widths (each 2 mm short of the panel\'s edge, 2 mm clear at the fold) until Nucleus\'s BLC2S formulas are read', 'the fold hinges\' places'];
    if (u.fitting) named.push(...u.carousel.assumed);
    if (u.shelves.length) named.push('a cleat on the backs under the shelf\'s inside corner');
    put('K6.data', false, `assumed until the sources come: ${named.join('; ')}`);
  }
  return out;
}
const r1 = (x) => Math.round(x * 10) / 10;
