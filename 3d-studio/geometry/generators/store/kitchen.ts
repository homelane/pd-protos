// Chimneys, hobs and sinks from the HomeLane Store drawn to their photos (PD, 25 Oct 2026: "the chimneys, water
// purifiers, and filters look like boxes ... bring back those that we can show in significant detail on the SpaceCraft
// visualisation"). Chimneys with their hood, glass, flue, baffle filters and controls; hobs with brass burners, drip
// rings, cast-iron pan supports and knobs; sinks with real bowls cut into the rim, strainers, a ribbed drainboard and glass
// lids. Built to the stated W x D x H in their own colours (hex, read off the photo).

import { boxFrom, cylinder, extrude, measure, tube, type Part, type PartFinish } from '../../ir.js';
import { choice, fitting, s, type GeneratorDef } from '../types.js';
import { arc, colour, hex, roundRect, tone, type P2 } from './shared.js';

type Design = 'chimney_pyramid' | 'chimney_vertical_glass' | 'chimney_curved_glass' | 'chimney_island' | 'chimney_t_box'
  | 'hob_cooktop' | 'hob_built_in' | 'hob_induction_domino'
  | 'sink_single' | 'sink_double' | 'sink_drainboard' | 'sink_glass_lids';
const DESIGNS: [Design, string][] = [
  ['chimney_pyramid', 'Chimney, pyramid hood: a round flue, a steel band with push buttons, baffle filters under it'],
  ['chimney_vertical_glass', 'Chimney, vertical: an angled glass front leaning back to the wall, push buttons, a box flue'],
  ['chimney_curved_glass', 'Chimney, curved glass: a glass visor over a slim hood, a touch panel with its display, a box flue'],
  ['chimney_island', 'Island chimney: a glass canopy hung from the ceiling on a square flue, filters and controls'],
  ['chimney_t_box', 'Chimney, T-shape: a thin steel canopy on a box flue, push buttons, baffle filters'],
  ['hob_cooktop', 'Gas cooktop on the counter: glass top on a body, brass burners in drip rings, pan supports, knobs in front'],
  ['hob_built_in', 'Built-in gas hob: glass top set in the worktop, brass burners, round cast-iron grids, knobs on the glass'],
  ['hob_induction_domino', 'Induction hob, domino: black glass, cooking zones marked, touch controls along the front'],
  ['sink_single', 'Kitchen sink, single bowl: the rim, the bowl, its strainer'],
  ['sink_double', 'Kitchen sink, double bowl: the rim, two bowls, their strainers'],
  ['sink_drainboard', 'Kitchen sink with a drainboard: one bowl and a ribbed board beside it'],
  ['sink_glass_lids', 'Kitchen sink with glass lids: two bowls, a black glass lid resting each side'],
];
const SIZE: Record<Design, { w: number; d: number; h: number }> = {
  chimney_pyramid: { w: 600, d: 500, h: 560 }, chimney_vertical_glass: { w: 600, d: 425, h: 700 }, chimney_curved_glass: { w: 595, d: 426, h: 479 },
  chimney_island: { w: 895, d: 603, h: 658 }, chimney_t_box: { w: 600, d: 500, h: 820 },
  hob_cooktop: { w: 550, d: 565, h: 118 }, hob_built_in: { w: 780, d: 525, h: 145 }, hob_induction_domino: { w: 300, d: 520, h: 51 },
  sink_single: { w: 456, d: 406, h: 225 }, sink_double: { w: 940, d: 457, h: 203 }, sink_drainboard: { w: 914, d: 457, h: 203 }, sink_glass_lids: { w: 838, d: 508, h: 229 },
};
interface Ctx { W: number; D: number; H: number; body: string; trim: string; accent: string; burners: number; bodyFinish: PartFinish }
const STEEL = '#b9bdc2', IRON = '#1b1c1e', GLASS = '#121316', DARK = '#26272a';
const metal = (c: string): Partial<Part> => ({ color: c, finish: 'metal' });
const glass = (c: string): Partial<Part> => ({ color: c, finish: 'gloss' });

/** a slab cut to a plan outline (x, z), holes through it, between two heights */
function deck(outline: P2[], holes: P2[][], y0: number, y1: number, o: Partial<Part>): Part {
  const xs = outline.map((p) => p[0]), zs = outline.map((p) => p[1]), cx = (Math.min(...xs) + Math.max(...xs)) / 2, cz = (Math.min(...zs) + Math.max(...zs)) / 2;
  const rel = (pts: P2[]) => pts.map(([x, z]) => [x - cx, z - cz] as [number, number]);
  return extrude({ outer: rel(outline), holes: holes.map((h) => rel(h).reverse()) }, [Math.max(...xs) - Math.min(...xs), y1 - y0, Math.max(...zs) - Math.min(...zs)], [cx, (y0 + y1) / 2, cz], { ...o, axis: 'y' });
}
const shift = (pts: P2[], dx: number, dz: number): P2[] => pts.map(([x, z]) => [x + dx, z + dz]);
/** a side-on outline (z toward the room, y up) cut through the width W */
function sideOn(pts: P2[], W: number, o: Partial<Part>, x = 0): Part {
  const zs = pts.map((p) => p[0]), ys = pts.map((p) => p[1]), cz = (Math.min(...zs) + Math.max(...zs)) / 2, cy = (Math.min(...ys) + Math.max(...ys)) / 2;
  return extrude({ outer: pts.map(([z, y]) => [z - cz, y - cy] as [number, number]) }, [W, Math.max(...ys) - Math.min(...ys), Math.max(...zs) - Math.min(...zs)], [x, cy, cz], { ...o, axis: 'x' });
}
/** baffle filters across a hood's underside: steel panels, each with its slats */
function baffles(P: Part[], x0: number, x1: number, z0: number, z1: number, y: number, n = 2) {
  const w = (x1 - x0 - 10 * (n - 1)) / n;
  for (let i = 0; i < n; i++) {
    const a = x0 + i * (w + 10);
    P.push(boxFrom(a, y - 4, z0, w, 4, z1 - z0, metal('#9da2a8')));
    for (let k = 1; k < 9; k++) P.push(boxFrom(a + 6, y - 9, z0 + ((z1 - z0) * k) / 9 - 3, w - 12, 6, 6, metal('#7d8288')));
  }
}
/** a row of push buttons, each a little rounded square proud of a face at z */
function buttons(P: Part[], x0: number, n: number, y: number, z: number, pitch = 24, size = 14) {
  for (let i = 0; i < n; i++) P.push(boxFrom(x0 + i * pitch, y - size / 2, z, size, size, 5, { color: '#d9dcdf', finish: 'metal', radius: 2 }));
}
/** a four-faced flared hood (a pyramid with its top cut off) from y0 to y1, W x D at its foot, tw x td at its top */
function hood(P: Part[], cz: number, W: number, D: number, tw: number, td: number, y0: number, y1: number, o: Partial<Part>) {
  const h = y1 - y0;
  for (const [yaw, wa, wb, depth] of [[0, W, tw, D], [180, W, tw, D], [90, D, td, W], [270, D, td, W]] as [number, number, number, number][]) {
    const lean = (Math.atan2((depth - (yaw % 180 ? tw : td)) / 2, h) * 180) / Math.PI, r = (depth + (yaw % 180 ? tw : td)) / 4, a = (yaw * Math.PI) / 180;
    const face: [number, number][] = [[-wa / 2, -h / 2], [wa / 2, -h / 2], [wb / 2, h / 2], [-wb / 2, h / 2]];
    P.push({ ...extrude({ outer: face }, [wa, h, 6], [0, 0, 0], { ...o, axis: 'z' }), at: [Math.sin(a) * r, y0 + h / 2, cz + Math.cos(a) * r], rot: [-lean, yaw, 0] });
  }
}

function chimneyPyramid({ W, D, H, body, trim }: Ctx): Part[] {
  const P: Part[] = [], band = Math.min(70, H * 0.13), hoodTop = Math.min(H * 0.48, band + 230), fd = Math.min(220, D * 0.45), cz = D / 2;
  // the steel band over the hob, its push buttons and the light window in front, filters under it
  P.push(boxFrom(-W / 2, 0, 0, W, band, D, metal(trim)));
  buttons(P, -W * 0.3, 4, band / 2, D);
  P.push(boxFrom(W * 0.12, band * 0.3, D, W * 0.2, band * 0.4, 3, { color: '#2a2c30', finish: 'gloss' }));
  baffles(P, -W / 2 + 25, W / 2 - 25, 25, D - 25, 1, 2);
  // the pyramid hood in the body colour, then the round flue to the top
  hood(P, cz, W - 4, D - 4, fd * 1.1, fd * 1.1, band, hoodTop, { color: body, finish: 'satin' });
  P.push(cylinder(fd, H - hoodTop + 4, [0, hoodTop - 2 + (H - hoodTop + 4) / 2, Math.max(fd / 2, cz - 40)], { color: body, finish: 'satin' }));
  return P;
}

function chimneyVerticalGlass({ W, D, H, body, trim }: Ctx): Part[] {
  const P: Part[] = [], hh = Math.min(H * 0.72, 520), fw = Math.min(260, W * 0.45), fd = Math.min(200, D * 0.45);
  // the body: open at its foot over the hob, its front leaning back to the wall as it rises
  P.push(sideOn([[0, 0], [D - 20, 0], [D, 40], [fd + 10, hh], [0, hh]], W, { color: trim, finish: 'metal' }));
  // the glass front laid on the lean, an inner panel of darker glass set into it
  const rx = Math.atan2(fd + 10 - D, hh - 40), L = Math.hypot(D - fd - 10, hh - 40), ny = -Math.sin(rx), nz = Math.cos(rx), deg = (rx * 180) / Math.PI;
  const my = (40 + hh) / 2, mz = (D + fd + 10) / 2;
  P.push({ ...boxFrom(-(W - 16) / 2, -L / 2, -4, W - 16, L, 8, glass(body)), at: [0, my + ny * 6, mz + nz * 6], rot: [deg, 0, 0] });
  P.push({ ...boxFrom(-(W - 110) / 2, -L * 0.31, -2, W - 110, L * 0.62, 4, glass(tone(body, 0.55))), at: [-12, my + ny * 11 - 0.06 * L * Math.cos(rx), mz + nz * 11 - 0.06 * L * Math.sin(rx)], rot: [deg, 0, 0] });
  buttons(P, -W * 0.12, 4, hh - 30, fd + 22, 26, 13);
  // the filter at its foot, the flue box to the top
  baffles(P, -W / 2 + 30, W / 2 - 30, 20, D - 40, 1, 1);
  P.push(boxFrom(-fw / 2, hh - 4, 0, fw, H - hh + 4, fd, { color: tone(body, 0.9), finish: 'satin' }));
  return P;
}

function chimneyCurvedGlass({ W, D, H, body, trim, accent }: Ctx): Part[] {
  const P: Part[] = [], base = Math.min(80, H * 0.18), fw = Math.min(380, W * 0.64), fd = Math.min(250, D * 0.58), vh = Math.min(170, (H - base) * 0.4), t = 8;
  // the slim hood: its underside a grille over the filter, a touch panel along its front with the display
  P.push(boxFrom(-W / 2 + 15, 0, 10, W - 30, base, D - 30, { color: DARK, finish: 'satin', radius: 10 }));
  for (let k = 0; k < 14; k++) P.push(boxFrom(-W / 2 + 40 + ((W - 80) * k) / 14, -3, 30, (W - 80) / 14 - 8, 4, D - 70, { color: '#0e0f11', finish: 'satin' }));
  P.push(boxFrom(-W / 2 + 6, base * 0.25, D - 22, W - 12, base * 0.55, 6, glass(GLASS)));
  P.push(cylinder(26, 3, [0, base * 0.52, D - 15], { axis: 'z', color: accent, finish: 'emissive' }));
  for (const x of [-0.32, -0.2, -0.1, 0.1, 0.2, 0.32]) P.push(cylinder(9, 2, [x * W, base * 0.52, D - 15.5], { axis: 'z', color: '#9fb7d8', finish: 'emissive' }));
  // the curved glass visor, from the hood's front edge up and back to the flue, edged in steel
  // a solid quarter round in section: from the hood's front edge it rises and curves back to the flue's face
  const R = D - fd, visor: P2[] = [...arc(fd, base, R, 0, 90, 16).map(([z, y]) => [z, base + (y - base) * (vh / R)] as P2), [fd, base]];
  P.push(sideOn(visor, W - 6, glass(body)));
  P.push(sideOn([[D - 12, base - 4], [D, base - 4], [D, base + 6], [D - 12, base + 6]], W, metal(trim)));
  // the flue box to the top
  P.push(boxFrom(-fw / 2, base, 0, fw, H - base, fd, { color: body, finish: 'satin' }));
  return P;
}

function chimneyIsland({ W, D, H, body, trim, accent }: Ctx): Part[] {
  const P: Part[] = [], canopy = Math.min(70, H * 0.12), fw = Math.min(260, W * 0.3);
  // the canopy: a glass top on a steel rim, filters under it, controls along its front
  P.push(boxFrom(-W / 2, 0, 0, W, canopy * 0.55, D, metal(trim)));
  P.push(boxFrom(-W / 2 + 2, canopy * 0.55, 2, W - 4, canopy * 0.45, D - 4, glass(body)));
  baffles(P, -W / 2 + 40, W / 2 - 40, 40, D - 40, 1, 3);
  for (const x of [-0.12, -0.04, 0.04, 0.12]) P.push(cylinder(10, 2, [x * W, canopy * 0.3, D + 1], { axis: 'z', color: '#cfd6df', finish: 'emissive' }));
  P.push(cylinder(18, 2, [0.22 * W, canopy * 0.3, D + 1], { axis: 'z', color: accent, finish: 'emissive' }));
  // the square flue up to the ceiling, the vent slots near its top
  P.push(boxFrom(-fw / 2, canopy, D / 2 - fw / 2, fw, H - canopy, fw, metal(trim)));
  for (let i = 0; i < 6; i++) P.push(boxFrom(-fw * 0.32 + i * fw * 0.12, H - 110, D / 2 + fw / 2, fw * 0.06, 70, 2, { color: '#1a1b1d', finish: 'satin' }));
  return P;
}

function chimneyTBox({ W, D, H, body, trim }: Ctx): Part[] {
  const P: Part[] = [], canopy = Math.min(45, H * 0.07), fw = Math.min(300, W * 0.52), fd = Math.min(260, D * 0.55);
  P.push(boxFrom(-W / 2, 0, 0, W, canopy, D, { color: body, finish: 'metal' }));
  P.push(boxFrom(-W / 2 + 4, canopy - 3, 4, W - 8, 4, D - 8, metal(tone(body, 1.08))));
  buttons(P, W * 0.08, 4, canopy / 2, D, 22, 11);
  baffles(P, -W / 2 + 25, W / 2 - 25, 20, D - 20, 1, 2);
  P.push(boxFrom(-fw / 2, canopy, 0, fw, H - canopy, fd, { color: body, finish: 'metal' }));
  P.push(boxFrom(-fw / 2 - 2, H * 0.52, 0, fw + 4, 3, fd + 2, metal(tone(trim, 0.8))));
  return P;
}

/** one gas burner standing on a top at y: its drip ring, the brass crown and cap, and the cast-iron support over it */
function burner(P: Part[], x: number, z: number, y: number, dia: number, brass: string, grid: 'stand' | 'round', supH: number) {
  P.push(cylinder(dia * 1.28, 3, [x, y + 1.5, z], metal(STEEL)));
  P.push(cylinder(dia * 0.86, 12, [x, y + 6, z], { color: '#2b2c2f', finish: 'satin' }));
  P.push(cylinder(dia * 0.66, 12, [x, y + 15, z], { color: brass, finish: 'metal' }));
  P.push(cylinder(dia * 0.38, 7, [x, y + 24, z], { color: brass, finish: 'metal' }));
  P.push(cylinder(dia * 0.2, 5, [x, y + 30, z], { color: '#1e1f22', finish: 'satin' }));
  const r = dia * 0.72, top = y + supH;
  if (grid === 'round') P.push(tube(Array.from({ length: 25 }, (_, i) => { const a = (i / 24) * Math.PI * 2; return [x + Math.cos(a) * r, top - 6, z + Math.sin(a) * r] as [number, number, number]; }), 10, { color: IRON, finish: 'satin' }));
  for (let k = 0; k < (grid === 'round' ? 6 : 4); k++) {
    const a = ((k * (grid === 'round' ? 60 : 90) + 45) * Math.PI) / 180;
    P.push(tube([[x + Math.cos(a) * dia * 0.42, top - 4, z + Math.sin(a) * dia * 0.42], [x + Math.cos(a) * (r + 10), top - 4, z + Math.sin(a) * (r + 10)], [x + Math.cos(a) * (r + 14), y + 2, z + Math.sin(a) * (r + 14)]], 9, { color: IRON, finish: 'satin' }));
  }
}
/** where n burners sit on a w x d top (x centred, z from the back): side by side up to three, else a square */
function spots(n: number, w: number, d: number, z0: number): [number, number, number][] {
  if (n <= 3) return Array.from({ length: n }, (_, i) => [-w / 2 + (i + 0.5) * (w / n), z0 + d * (n === 3 && i === 1 ? 0.42 : 0.5), i === 0 && n === 3 ? 1.15 : 1]);
  return [[-w * 0.26, z0 + d * 0.3, 0.9], [w * 0.26, z0 + d * 0.3, 0.9], [-w * 0.27, z0 + d * 0.7, 1.12], [w * 0.27, z0 + d * 0.7, 1.12]];
}

function hobCooktop({ W, D, H, body, accent, burners }: Ctx): Part[] {
  const P: Part[] = [], feet = 12, glassY = Math.min(H * 0.55, 62), t = 6, K = 18;
  for (const sx of [-1, 1]) for (const z of [40, D - K - 50]) P.push(cylinder(26, feet, [sx * (W / 2 - 40), feet / 2, z], { color: '#111', finish: 'satin' }));
  P.push(boxFrom(-W / 2 + 8, feet, 6, W - 16, glassY - feet, D - K - 12, { color: DARK, finish: 'satin', radius: 6 }));
  P.push(boxFrom(-W / 2, glassY, 0, W, t, D - K, { color: body, finish: 'gloss', radius: 3 }));
  const sz = spots(burners, W - 60, D - K - 40, 20), base = Math.min(W / Math.min(burners, 3), D) * 0.42;
  for (const [x, z, k] of sz) burner(P, x, z, glassY + t, base * k, accent, 'stand', H - glassY - t);
  // knobs across the body's front, one a burner
  for (let i = 0; i < burners; i++) {
    const x = -W / 2 + 70 + ((W - 140) * (i + 0.5)) / burners;
    P.push(cylinder(34, K, [x, feet + (glassY - feet) / 2, D - K / 2], { axis: 'z', color: '#1a1a1c', finish: 'satin' }));
    P.push(cylinder(38, 4, [x, feet + (glassY - feet) / 2, D - K - 1], { axis: 'z', ...metal(STEEL) }));
  }
  return P;
}

function hobBuiltIn({ W, D, H, body, accent, burners }: Ctx): Part[] {
  const P: Part[] = [], below = Math.max(10, H - 60), t = 8;
  // the body under the worktop, the glass on top
  P.push(boxFrom(-W / 2 + 40, 0, 40, W - 80, below, D - 80, { color: '#2e3034', finish: 'satin' }));
  P.push(boxFrom(-W / 2, below, 0, W, t, D, { color: body, finish: 'gloss', radius: 3 }));
  const y = below + t, n = Math.max(2, burners);
  const sz: [number, number, number][] = n === 4 ? [[-W * 0.32, D * 0.6, 1.1], [-W * 0.1, D * 0.3, 0.8], [W * 0.12, D * 0.3, 0.8], [W * 0.32, D * 0.6, 1.1]] : spots(n, W - 120, D - 120, 40);
  const base = Math.min(W / 5.2, D * 0.3);
  for (const [x, z, k] of sz) burner(P, x, z, y, base * k, accent, 'round', 34);
  // knobs on the glass in a row at the front, each with its pointer
  for (let i = 0; i < n; i++) {
    const x = -((n - 1) * 46) / 2 + i * 46, z = D - 48;
    P.push(cylinder(38, 22, [x, y + 11, z], { color: accent, finish: 'metal' }));
    P.push(cylinder(30, 4, [x, y + 24, z], { color: '#1d1e21', finish: 'satin' }));
    P.push(boxFrom(x - 2, y + 26, z - 14, 4, 2, 12, metal(STEEL)));
  }
  return P;
}

function hobInductionDomino({ W, D, H, body }: Ctx): Part[] {
  const P: Part[] = [], t = 5;
  P.push(boxFrom(-W / 2 + 20, 0, 20, W - 40, H - t, D - 40, { color: '#2e3034', finish: 'satin' }));
  P.push(boxFrom(-W / 2, H - t, 0, W, t, D, { color: body, finish: 'gloss', radius: 2 }));
  // two zones, front and back, each marked by its printed ring and corner marks; touch controls along the front
  for (const z of [D * 0.3, D * 0.68]) {
    const r = Math.min(W * 0.36, D * 0.18);
    P.push(tube(Array.from({ length: 33 }, (_, i) => { const a = (i / 32) * Math.PI * 2; return [Math.cos(a) * r, H + 0.5, z + Math.sin(a) * r] as [number, number, number]; }), 2.5, { color: '#7d828a', finish: 'satin' }));
  }
  P.push(boxFrom(-W / 2 + 25, H, D * 0.12, W - 50, 0.6, 1.5, { color: '#7d828a', finish: 'satin' }));
  for (let i = 0; i < 8; i++) P.push(boxFrom(-W / 2 + 30 + i * ((W - 60) / 8), H, D - 40, 12, 0.8, 4, { color: '#c8cdd4', finish: 'emissive' }));
  return P;
}

/** an open bowl dropped into the rim: four walls and a floor in the sink's body, its strainer at the floor */
function bowl(P: Part[], cx: number, cz: number, w: number, d: number, depth: number, top: number, o: Partial<Part>, wall = 3) {
  const y0 = top - depth;
  P.push(boxFrom(cx - w / 2, y0, cz - d / 2, w, wall, d, { ...o, radius: 1 }));
  for (const [x, z, bw, bd] of [[cx - w / 2, cz - d / 2, w, wall], [cx - w / 2, cz + d / 2 - wall, w, wall], [cx - w / 2, cz - d / 2, wall, d], [cx + w / 2 - wall, cz - d / 2, wall, d]] as [number, number, number, number][])
    P.push(boxFrom(x, y0, z, bw, depth, bd, o));
  P.push(cylinder(90, 3, [cx, y0 + wall + 1, cz + d * 0.15], metal('#d2d5d9')));
  P.push(cylinder(60, 4, [cx, y0 + wall + 2.5, cz + d * 0.15], metal('#8e9398')));
  for (let k = 0; k < 6; k++) { const a = (k / 6) * Math.PI * 2; P.push(cylinder(8, 2, [cx + Math.cos(a) * 18, y0 + wall + 4.6, cz + d * 0.15 + Math.sin(a) * 18], { color: '#1a1b1d', finish: 'satin' })); }
}

function sinks(kind: 'single' | 'double' | 'drainboard' | 'lids', { W, D, H, body, trim, accent, bodyFinish }: Ctx): Part[] {
  const P: Part[] = [], rimT = bodyFinish === 'metal' ? 6 : 14, m = bodyFinish === 'metal' ? 22 : 35, top = H, o: Partial<Part> = { color: body, finish: bodyFinish };
  const depth = H - rimT, inner = (o2: Partial<Part>) => ({ ...o2, color: tone(String(o2.color), bodyFinish === 'metal' ? 0.86 : 0.9) });
  const bowls: { cx: number; cz: number; w: number; d: number }[] = [];
  const bd = D - 2 * m - (kind === 'lids' ? 60 : 0), bz = m + bd / 2 + (kind === 'lids' ? 60 : 0);
  if (kind === 'single') bowls.push({ cx: 0, cz: bz, w: W - 2 * m, d: bd });
  else if (kind === 'double') { const w = (W - 3 * m) / 2; bowls.push({ cx: -W / 2 + m + w / 2, cz: bz, w, d: bd }, { cx: W / 2 - m - w / 2, cz: bz, w, d: bd }); }
  else if (kind === 'drainboard') bowls.push({ cx: -W / 2 + m + (W * 0.48 - m) / 2, cz: bz, w: W * 0.48 - m, d: bd });
  else { const w = (W * 0.62 - 3 * m) / 2; bowls.push({ cx: -w / 2 - m / 2, cz: bz, w, d: bd }, { cx: w / 2 + m / 2, cz: bz, w, d: bd }); }
  // the rim, its bowls cut out of it
  P.push(deck(shift(roundRect(W, D, bodyFinish === 'metal' ? 10 : 24), 0, D / 2), bowls.map((b) => shift(roundRect(b.w, b.d, 22), b.cx, b.cz)), top - rimT, top, o));
  for (const b of bowls) bowl(P, b.cx, b.cz, b.w, b.d, depth, top - rimT + 1, inner(o), bodyFinish === 'metal' ? 2 : 8);
  if (kind === 'drainboard') {
    // the drainboard's ribs, running toward the bowl, and its slope rim
    const x0 = W * 0.02, x1 = W / 2 - m;
    for (let i = 0; i < 9; i++) { const z = m + 30 + ((D - 2 * m - 60) * i) / 8; P.push(boxFrom(x0, top, z - 4, x1 - x0, 3, 8, { ...o, radius: 2 })); }
  }
  if (kind === 'lids') {
    // a black glass lid either side of the bowls, resting on the rim (the tap in its photo is not stated as part of it)
    for (const sx of [-1, 1]) P.push(boxFrom(sx > 0 ? W * 0.31 - 10 : -W / 2, top + 1, m, W * 0.19 + 10, 8, D - 2 * m, { color: accent, finish: 'gloss', radius: 4 }));
  }
  return P;
}

const BUILD: Record<Design, (c: Ctx) => Part[]> = {
  chimney_pyramid: chimneyPyramid, chimney_vertical_glass: chimneyVerticalGlass, chimney_curved_glass: chimneyCurvedGlass, chimney_island: chimneyIsland, chimney_t_box: chimneyTBox,
  hob_cooktop: hobCooktop, hob_built_in: hobBuiltIn, hob_induction_domino: hobInductionDomino,
  sink_single: (c) => sinks('single', c), sink_double: (c) => sinks('double', c), sink_drainboard: (c) => sinks('drainboard', c), sink_glass_lids: (c) => sinks('lids', c),
};

export const storeKitchen: GeneratorDef = {
  key: 'appliance.storeKitchen@1',
  label: 'Chimney, hob or sink, modelled to its photo',
  kinds: ['fixed'],
  usesStatedDims: true,
  defaultDims: SIZE.chimney_curved_glass,
  description: 'A chimney, hob or kitchen sink from the HomeLane Store drawn to its photo: hoods with their glass, flue, baffle filters and controls; hobs with brass burners, drip rings, pan supports and knobs; sinks with real bowls, strainers, a drainboard and lids. Built to the stated size, in its own colours.',
  params: [
    choice('design', 'Built as', 'chimney_curved_glass', DESIGNS),
    colour('body', 'Body or glass colour (hex, from its photo)', '#141518'),
    colour('trim', 'Steel and trim colour (hex)', STEEL),
    colour('accent', 'Accent colour: burners, display, lids (hex)', '#c79b4a'),
    choice('burners', 'Burners', '4', [['1', '1'], ['2', '2'], ['3', '3'], ['4', '4']]),
    choice('body_finish', 'Sink body', 'metal', [['metal', 'Stainless steel'], ['satin', 'Quartz or granite, matt']]),
  ],
  slots: [],
  mountFor: (p) => (String(p.design).startsWith('chimney') ? (p.design === 'chimney_island' ? 'ceiling' : 'wall') : 'countertop'),
  build(ctx) {
    const d0 = s(ctx.params.design, 'chimney_curved_glass') as Design, d = d0 in BUILD ? d0 : 'chimney_curved_glass', def = SIZE[d];
    const W = ctx.dims.w || def.w, D = ctx.dims.d || def.d, H = ctx.dims.h || def.h;
    const c: Ctx = { W, D, H, body: hex(ctx.params.body, '#141518'), trim: hex(ctx.params.trim, STEEL), accent: hex(ctx.params.accent, '#c79b4a'),
      burners: Math.max(1, Math.min(4, Number(s(ctx.params.burners, '4')) || 4)), bodyFinish: s(ctx.params.body_finish, 'metal') === 'satin' ? 'satin' : 'metal' };
    const kept = fitting(BUILD[d](c));
    return { parts: kept, bounds: measure(kept), metrics: { units: 1 },
      notes: [`${DESIGNS.find(([k]) => k === d)![1]}; built to ${Math.round(W)} x ${Math.round(D)} x ${Math.round(H)} mm from its photo.`] };
  },
};

