// Refrigerators, washing machines, dishwashers, microwaves, built-in ovens, air conditioners, ceiling fans and taps from
// the HomeLane Store drawn to their photos (PD, 9 Nov 2026: "we also need to look at the fixed-parameter items, like
// chimneys, ovens ... We need to get to a place where we have the 3D available for all the non-parametric items"). The
// store import had drawn these as plain blocks, or not at all. Built to the stated W x D x H in their own colours (hex,
// read off the photo). Millimetres; x centred, y up from the floor (a fan's from its lowest point up to the ceiling), z
// from the back (the wall) toward the room.

import { boxFrom, cylinder, extrude, lathe, measure, sphere, type Part, type PartFinish } from '../../ir.js';
import { choice, fitting, s, type GeneratorDef } from '../types.js';
import { colour, hex, tone } from './shared.js';

type Design = 'fridge_single_door' | 'fridge_double_door' | 'fridge_side_by_side' | 'washer_front_load' | 'washer_top_load' | 'dishwasher'
  | 'microwave_solo' | 'microwave_convection' | 'oven_built_in' | 'ac_split' | 'fan_ceiling' | 'tap_pillar' | 'tap_wall_mixer';
const DESIGNS: [Design, string][] = [
  ['fridge_single_door', 'Refrigerator, single door: a full door with its recessed handle and hinges, the base stand with its drawer'],
  ['fridge_double_door', 'Refrigerator, double door: the freezer door over the fridge door, their bar handles, a display, the base grille'],
  ['fridge_side_by_side', 'Refrigerator, side by side: two tall doors, long bar handles between them, the dispenser in the freezer door'],
  ['washer_front_load', 'Washing machine, front load: the round door with its glass and ring, the detergent drawer, dial and display, feet'],
  ['washer_top_load', 'Washing machine, top load: the glass lid in its frame, the control console at the back, the front panel, feet'],
  ['dishwasher', 'Dishwasher: the door with its control strip and display, the handle bar, the kick plate under it'],
  ['microwave_solo', 'Microwave, solo: the door with its dark window and frame, the control panel with two dials, its feet'],
  ['microwave_convection', 'Microwave, convection: a full-width door with its window and pull handle, a display and touch keys'],
  ['oven_built_in', 'Built-in oven: the control fascia with its knobs and display, the glass door with its window and bar handle'],
  ['ac_split', 'Air conditioner, split indoor unit: the rounded body on the wall, its front panel, the air flap, the display'],
  ['fan_ceiling', 'Ceiling fan: the canopy at the ceiling, the downrod, the motor housing, three blades on their holders'],
  ['tap_pillar', 'Pillar tap on the counter: its base, the body, a spout curving over the sink, the lever, the aerator'],
  ['tap_wall_mixer', 'Wall mixer: the wall plates, the body across, the spout forward and down, the lever and the diverter'],
];
const SIZE: Record<Design, { w: number; d: number; h: number }> = {
  fridge_single_door: { w: 555, d: 640, h: 1450 }, fridge_double_door: { w: 600, d: 680, h: 1700 }, fridge_side_by_side: { w: 910, d: 720, h: 1780 },
  washer_front_load: { w: 600, d: 560, h: 850 }, washer_top_load: { w: 540, d: 560, h: 920 }, dishwasher: { w: 600, d: 600, h: 850 },
  microwave_solo: { w: 450, d: 330, h: 260 }, microwave_convection: { w: 515, d: 410, h: 305 }, oven_built_in: { w: 595, d: 565, h: 595 },
  ac_split: { w: 960, d: 230, h: 300 }, fan_ceiling: { w: 1200, d: 1040, h: 400 }, tap_pillar: { w: 60, d: 210, h: 320 }, tap_wall_mixer: { w: 160, d: 200, h: 140 },
};
interface Ctx { W: number; D: number; H: number; body: string; panel: string; accent: string }
const CHROME = '#d5d9de', DARK = '#1c1d20';
const sat = (c: string, f: PartFinish = 'satin'): Partial<Part> => ({ color: c, finish: f });
const glassy = (c: string, opacity = 0.35): Partial<Part> => ({ color: c, finish: 'glass', opacity });
const lit = (c: string): Partial<Part> => ({ color: c, finish: 'emissive' });

/** a bar handle on two standoffs, proud of a face at z, upright (or across) between two points */
function barHandle(P: Part[], x: number, y0: number, y1: number, z: number, o: Partial<Part>, across = false, depth = 26) {
  if (across) {
    P.push(cylinder(16, y1 - y0, [(y0 + y1) / 2, x, z + depth - 8], { axis: 'x', ...o }));
    for (const xx of [y0 + 14, y1 - 14]) P.push(boxFrom(xx - 6, x - 6, z, 12, 12, depth - 8, o));
    return;
  }
  P.push(cylinder(16, y1 - y0, [x, (y0 + y1) / 2, z + depth - 8], o));
  for (const y of [y0 + 14, y1 - 14]) P.push(boxFrom(x - 6, y - 6, z, 12, 12, depth - 8, o));
}
/** four short feet under a body standing on the floor */
function feet(P: Part[], W: number, D: number, h: number, o: Partial<Part> = sat('#2a2b2e')) {
  for (const sx of [-1, 1]) for (const z of [D * 0.15, D * 0.85]) P.push(cylinder(36, h, [sx * (W / 2 - 40), h / 2, z], o));
}
/** a vented grille: slots across a panel */
function grille(P: Part[], x0: number, x1: number, y0: number, y1: number, z: number, n: number, c: string) {
  const h = (y1 - y0) / (n * 2 - 1);
  for (let i = 0; i < n; i++) P.push(boxFrom(x0, y0 + i * h * 2, z, x1 - x0, h, 3, sat(c, 'matte')));
}
/** a flat part cut to a plan outline (x, z) between two heights */
function flat(outline: [number, number][], y0: number, y1: number, o: Partial<Part>): Part {
  const xs = outline.map((p) => p[0]), zs = outline.map((p) => p[1]), cx = (Math.min(...xs) + Math.max(...xs)) / 2, cz = (Math.min(...zs) + Math.max(...zs)) / 2;
  return extrude({ outer: outline.map(([x, z]) => [x - cx, z - cz] as [number, number]) }, [Math.max(...xs) - Math.min(...xs), y1 - y0, Math.max(...zs) - Math.min(...zs)], [cx, (y0 + y1) / 2, cz], { ...o, axis: 'y' });
}
/** a spout of straight runs joined by round elbows (drawn true in 2D and 3D): points in order, a diameter */
function spout(P: Part[], pts: [number, number, number][], d: number, o: Partial<Part>) {
  for (let i = 0; i < pts.length - 1; i++) {
    const [a, b] = [pts[i], pts[i + 1]], axis = a[0] !== b[0] ? 'x' : a[1] !== b[1] ? 'y' : 'z', k = axis === 'x' ? 0 : axis === 'y' ? 1 : 2;
    P.push(cylinder(d, Math.abs(b[k] - a[k]), [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2], { axis, ...o }));
    if (i > 0) P.push(sphere(d, a, o));
  }
}
/** a hinge cap at a door's corner */
const hinge = (P: Part[], x: number, y: number, z: number, c: string) => P.push(boxFrom(x - 14, y - 6, z - 30, 28, 12, 30, sat(c, 'metal')));

function fridgeSingle({ W, D, H, body, panel, accent }: Ctx): Part[] {
  const P: Part[] = [], doorT = 50, Db = D - doorT, base = Math.min(170, H * 0.12), gap = 4;
  // the cabinet, the base stand with its drawer and grille, the door over the rest with its recessed pocket handle
  P.push(boxFrom(-W / 2, 0, 0, W, H, Db, { ...sat(body, 'gloss'), radius: 10 }));
  P.push(boxFrom(-W / 2 + 4, 0, Db - 2, W - 8, base, doorT - 6, { ...sat(tone(body, 0.85), 'gloss'), radius: 6 }));
  P.push(boxFrom(-W * 0.32, base * 0.3, D - 8, W * 0.64, base * 0.18, 8, sat(tone(body, 0.6))));
  grille(P, -W * 0.42, -W * 0.06, base * 0.62, base * 0.86, D - 9, 3, tone(body, 0.55));
  P.push(boxFrom(-W / 2 + 2, base + gap, Db, W - 4, H - base - gap - 6, doorT, { ...sat(panel, 'gloss'), radius: 14 }));
  // the pocket handle down the right edge, a logo and a display
  P.push(boxFrom(W / 2 - 34, H * 0.42, D - 6, 18, H * 0.3, 8, sat(tone(panel, 0.7), 'metal')));
  P.push(boxFrom(-W * 0.12, H - 120, D - 2, W * 0.24, 14, 2, sat(tone(panel, 1.6))));
  P.push(boxFrom(W * 0.08, H * 0.62, D - 2, 70, 26, 2, lit(accent)));
  hinge(P, -W / 2 + 30, H - 2, Db + doorT, CHROME); hinge(P, -W / 2 + 30, base + 2, Db + doorT, CHROME);
  return P;
}

function fridgeDouble({ W, D, H, body, panel, accent }: Ctx): Part[] {
  const P: Part[] = [], doorT = 52, Db = D - doorT - 26, base = 80, gap = 5, split = H * 0.72;
  P.push(boxFrom(-W / 2, 0, 0, W, H, Db, { ...sat(body, 'gloss'), radius: 10 }));
  // the base grille, the fridge door below, the freezer door above, each with its bar handle on the left
  P.push(boxFrom(-W / 2 + 2, 0, Db, W - 4, base, doorT * 0.6, sat(tone(body, 0.5))));
  grille(P, -W * 0.4, W * 0.4, base * 0.25, base * 0.8, Db + doorT * 0.6, 4, '#111214');
  P.push(boxFrom(-W / 2 + 2, base + gap, Db, W - 4, split - base - gap * 1.5, doorT, { ...sat(panel, 'gloss'), radius: 12 }));
  P.push(boxFrom(-W / 2 + 2, split + gap / 2, Db, W - 4, H - split - gap / 2 - 4, doorT, { ...sat(panel, 'gloss'), radius: 12 }));
  barHandle(P, -W / 2 + 36, split - 420, split - 40, Db + doorT, sat(CHROME, 'metal'));
  barHandle(P, -W / 2 + 36, split + 40, Math.min(H - 40, split + 300), Db + doorT, sat(CHROME, 'metal'));
  P.push(boxFrom(W * 0.1, split - 220, Db + doorT - 1, 110, 50, 3, sat(DARK, 'gloss')));
  P.push(boxFrom(W * 0.1 + 12, split - 205, Db + doorT + 2, 86, 20, 2, lit(accent)));
  hinge(P, W / 2 - 30, H - 2, Db + doorT, CHROME);
  return P;
}

function fridgeSideBySide({ W, D, H, body, panel, accent }: Ctx): Part[] {
  const P: Part[] = [], doorT = 60, Db = D - doorT - 40, base = 70, gap = 6, xs = -W / 2 + W * 0.44;
  P.push(boxFrom(-W / 2, 0, 0, W, H, Db, { ...sat(body, 'metal'), radius: 8 }));
  P.push(boxFrom(-W / 2 + 2, 0, Db, W - 4, base, doorT * 0.5, sat('#1d1e21')));
  grille(P, -W * 0.42, W * 0.42, base * 0.25, base * 0.8, Db + doorT * 0.5, 4, '#0d0e10');
  // the freezer door left, the fridge door right, long bars between them
  P.push(boxFrom(-W / 2 + 2, base + gap, Db, xs - (-W / 2 + 2) - gap / 2, H - base - gap - 4, doorT, { ...sat(panel, 'metal'), radius: 10 }));
  P.push(boxFrom(xs + gap / 2, base + gap, Db, W / 2 - 2 - xs - gap / 2, H - base - gap - 4, doorT, { ...sat(panel, 'metal'), radius: 10 }));
  barHandle(P, xs - 40, H * 0.28, H * 0.82, Db + doorT, sat(CHROME, 'metal'), false, 40);
  barHandle(P, xs + 40, H * 0.28, H * 0.82, Db + doorT, sat(CHROME, 'metal'), false, 40);
  // the dispenser recess in the freezer door: its dark well, the paddle and the display over it
  const dx = -W / 2 + (xs + W / 2) * 0.5, dw = Math.min(220, (xs + W / 2) * 0.55);
  P.push(boxFrom(dx - dw / 2, H * 0.5, Db + doorT - 1, dw, H * 0.2, 3, sat('#151618', 'gloss')));
  P.push(boxFrom(dx - dw * 0.3, H * 0.53, Db + doorT + 2, dw * 0.6, H * 0.1, 10, sat('#2b2c30')));
  P.push(boxFrom(dx - dw * 0.4, H * 0.71, Db + doorT + 2, dw * 0.8, 36, 2, lit(accent)));
  return P;
}

function washerFront({ W, D, H, body, panel, accent }: Ctx): Part[] {
  const P: Part[] = [], footH = 22, doorD = 40, Db = D - doorD, top = H - footH, band = Math.min(120, top * 0.15);
  feet(P, W, Db, footH);
  P.push(boxFrom(-W / 2, footH, 0, W, top, Db, { ...sat(body, 'gloss'), radius: 14 }));
  // the console across the top: the detergent drawer left, the dial, the display
  P.push(boxFrom(-W / 2 + 6, H - band, Db - 2, W - 12, band - 8, 6, sat(panel, 'gloss')));
  P.push(boxFrom(-W / 2 + 16, H - band + 18, Db + 2, W * 0.32, band - 40, 10, { ...sat(tone(panel, 0.9)), radius: 6 }));
  P.push(cylinder(70, 22, [W * 0.08, H - band / 2 - 4, Db + 13], { axis: 'z', ...sat(CHROME, 'metal') }));
  P.push(boxFrom(W * 0.22, H - band / 2 - 16, Db + 2, W * 0.2, 26, 3, lit(accent)));
  // the round door: the chrome ring, the dark glass, the gasket behind it
  const r = Math.min(W * 0.36, (top - band) * 0.38), cy = footH + (top - band) * 0.48 + 10;
  P.push(cylinder(2 * r, 14, [0, cy, Db + 7], { axis: 'z', ...sat(tone(body, 0.9), 'gloss') }));
  P.push(cylinder(2 * r - 20, 24, [0, cy, Db + 18], { axis: 'z', ...sat(CHROME, 'metal') }));
  P.push(cylinder(2 * r - 70, doorD, [0, cy, Db + doorD / 2], { axis: 'z', ...glassy('#2b3640', 0.6) }));
  P.push(boxFrom(r - 50, cy - 40, Db + 24, 22, 80, 14, sat(CHROME, 'metal')));
  // the service hatch low on the right
  P.push(boxFrom(W / 2 - 120, footH + 30, Db - 1, 90, 60, 3, sat(tone(body, 0.92))));
  return P;
}

function washerTop({ W, D, H, body, panel, accent }: Ctx): Part[] {
  const P: Part[] = [], footH = 22, cons = Math.min(110, H * 0.12), deck = H - cons;
  feet(P, W, D, footH);
  P.push(boxFrom(-W / 2, footH, 0, W, deck - footH, D, { ...sat(body, 'gloss'), radius: 16 }));
  // the lid: a smoked glass panel in its frame over the drum opening
  P.push(boxFrom(-W / 2 + 20, deck, D * 0.3, W - 40, 14, D * 0.66, { ...sat(panel, 'gloss'), radius: 20 }));
  P.push(boxFrom(-W / 2 + 46, deck + 10, D * 0.36, W - 92, 8, D * 0.52, { ...glassy('#3a4048', 0.55), radius: 30 }));
  P.push(boxFrom(-W * 0.12, deck + 4, D - 30, W * 0.24, 14, 20, sat(tone(panel, 0.7))));
  // the console standing at the back: its dial, buttons and display
  P.push(boxFrom(-W / 2 + 10, deck, 0, W - 20, cons, D * 0.28, { ...sat(panel, 'gloss'), radius: 12 }));
  P.push(cylinder(60, 16, [-W * 0.22, deck + cons * 0.5, D * 0.28 + 6], { axis: 'z', ...sat(CHROME, 'metal') }));
  P.push(boxFrom(W * 0.02, deck + cons * 0.36, D * 0.28 - 1, W * 0.22, 26, 3, lit(accent)));
  for (let i = 0; i < 3; i++) P.push(cylinder(16, 6, [W * 0.3 + i * 30, deck + cons * 0.48, D * 0.28 + 2], { axis: 'z', ...sat(tone(panel, 1.5)) }));
  P.push(boxFrom(-W * 0.18, H * 0.55, D - 2, W * 0.36, 16, 2, sat(tone(body, 0.8))));
  return P;
}

function dishwasher({ W, D, H, body, panel, accent }: Ctx): Part[] {
  const P: Part[] = [], doorD = 46, Db = D - doorD, kick = 90, strip = 90;
  P.push(boxFrom(-W / 2, 0, 0, W, H, Db, { ...sat(body, 'metal'), radius: 6 }));
  P.push(boxFrom(-W / 2 + 6, 0, Db, W - 12, kick, doorD * 0.5, sat('#26272a')));
  // the door: its steel face, the control strip at its top with buttons and a display, the handle bar under the strip
  P.push(boxFrom(-W / 2 + 2, kick + 4, Db, W - 4, H - kick - 8, doorD * 0.6, { ...sat(panel, 'metal'), radius: 6 }));
  P.push(boxFrom(-W / 2 + 2, H - strip - 4, Db + doorD * 0.6 - 2, W - 4, strip, 6, sat(tone(panel, 0.4), 'gloss')));
  P.push(boxFrom(-W * 0.1, H - strip * 0.65, Db + doorD * 0.6 + 4, W * 0.2, 28, 2, lit(accent)));
  for (let i = 0; i < 5; i++) P.push(cylinder(14, 6, [-W * 0.4 + i * 34, H - strip * 0.52, Db + doorD * 0.6 + 6], { axis: 'z', ...sat('#c9ccd1') }));
  barHandle(P, H - strip - 60, -W * 0.34, W * 0.34, Db + doorD * 0.6, sat(CHROME, 'metal'), true, doorD * 0.4);
  P.push(boxFrom(-W / 2, H - 4, 0, W, 4, Db, sat(tone(body, 0.9))));
  return P;
}

function microwave(c: Ctx, convection: boolean): Part[] {
  // what stands proud of the door: a convection model's pull handle, a solo model's dials
  const { W, D, H, body, panel, accent } = c, P: Part[] = [], footH = 10, handle = convection ? 30 : 18, Db = D - 20 - handle;
  for (const sx of [-1, 1]) for (const z of [Db * 0.15, Db * 0.85]) P.push(cylinder(30, footH, [sx * (W / 2 - 40), footH / 2, z], sat('#1d1d1f')));
  P.push(boxFrom(-W / 2, footH, 0, W, H - footH, Db, { ...sat(body, 'satin'), radius: 10 }));
  // vents along the side
  for (let i = 0; i < 8; i++) P.push(boxFrom(W / 2 - 1, H * 0.55 + i * 10, Db * 0.3, 2, 4, Db * 0.4, sat(tone(body, 0.6))));
  const panelW = convection ? W * 0.22 : W * 0.28, doorW = W - panelW - 4;
  // the door with its frame and dark window
  P.push(boxFrom(-W / 2 + 2, footH + 4, Db, doorW, H - footH - 8, 20, { ...sat(panel, 'gloss'), radius: 8 }));
  P.push(boxFrom(-W / 2 + 2 + doorW * 0.1, footH + (H - footH) * 0.18, Db + 18, doorW * (convection ? 0.72 : 0.8), (H - footH) * 0.64, 3, glassy('#20262c', 0.75)));
  if (convection) barHandle(P, -W / 2 + doorW - 26, footH + (H - footH) * 0.2, footH + (H - footH) * 0.8, Db + 20, sat(CHROME, 'metal'), false, handle);
  // the control panel: two dials, or a display over touch keys
  const px = W / 2 - panelW / 2 - 2;
  P.push(boxFrom(W / 2 - panelW - 2, footH + 4, Db, panelW, H - footH - 8, 20, sat(tone(panel, 0.85), 'gloss')));
  if (convection) {
    P.push(boxFrom(px - panelW * 0.35, H * 0.74, Db + 19, panelW * 0.7, 26, 3, lit(accent)));
    for (let r = 0; r < 4; r++) for (let k = 0; k < 2; k++) P.push(boxFrom(px - panelW * 0.32 + k * panelW * 0.36, H * 0.6 - r * 32, Db + 19, panelW * 0.28, 20, 2, sat(tone(panel, 1.6))));
    P.push(cylinder(46, 14, [px, footH + 50, Db + 27], { axis: 'z', ...sat(CHROME, 'metal') }));
  } else {
    for (const y of [H * 0.66, H * 0.34]) P.push(cylinder(Math.min(54, panelW * 0.5), 18, [px, y, Db + 29], { axis: 'z', ...sat(CHROME, 'metal') }));
    P.push(boxFrom(px - panelW * 0.3, H * 0.84, Db + 19, panelW * 0.6, 16, 2, lit(accent)));
  }
  return P;
}

function ovenBuiltIn({ W, D, H, body, panel, accent }: Ctx): Part[] {
  const P: Part[] = [], handleD = 40, faceD = 24, Db = D - faceD - handleD, fascia = Math.min(110, H * 0.18);
  // the oven body behind its face (it goes into the tall unit), the fascia with two knobs and a display, the door
  P.push(boxFrom(-W / 2 + 10, 10, 0, W - 20, H - 20, Db, sat('#7d8187', 'metal')));
  P.push(boxFrom(-W / 2, H - fascia, Db, W, fascia, faceD, sat(panel, 'metal')));
  for (const sx of [-1, 1]) P.push(cylinder(46, 22, [sx * W * 0.34, H - fascia / 2, Db + faceD + 11], { axis: 'z', ...sat(CHROME, 'metal') }));
  P.push(boxFrom(-W * 0.14, H - fascia / 2 - 16, Db + faceD - 1, W * 0.28, 32, 3, sat(DARK, 'gloss')));
  P.push(boxFrom(-W * 0.11, H - fascia / 2 - 9, Db + faceD + 2, W * 0.22, 18, 2, lit(accent)));
  P.push(boxFrom(-W / 2, 0, Db, W, H - fascia - 3, faceD, { ...sat(body, 'gloss'), radius: 4 }));
  P.push(boxFrom(-W * 0.36, (H - fascia) * 0.16, Db + faceD - 1, W * 0.72, (H - fascia) * 0.56, 3, glassy('#1a1f24', 0.8)));
  barHandle(P, H - fascia - 50, -W * 0.38, W * 0.38, Db + faceD, sat(CHROME, 'metal'), true, handleD);
  return P;
}

function acSplit({ W, D, H, body, panel, accent }: Ctx): Part[] {
  const P: Part[] = [];
  // the body on the wall, rounded; the front panel proud of it; the air outlet under it with its flap; the display
  P.push(boxFrom(-W / 2, H * 0.12, 0, W, H * 0.88, D * 0.86, { ...sat(body, 'gloss'), radius: Math.min(60, D * 0.3) }));
  P.push(boxFrom(-W / 2 + 6, H * 0.3, D * 0.86 - 4, W - 12, H * 0.64, D * 0.14, { ...sat(panel, 'gloss'), radius: Math.min(40, D * 0.12) }));
  P.push(boxFrom(-W / 2 + 30, H * 0.06, D * 0.12, W - 60, H * 0.14, D * 0.6, sat('#2a2c30')));
  P.push({ ...boxFrom(-W / 2 + 34, 14, D * 0.46, W - 68, 10, D * 0.42, sat(tone(body, 0.92), 'gloss')), rot: [-14, 0, 0] });
  P.push(boxFrom(W * 0.26, H * 0.4, D - 2, W * 0.12, H * 0.1, 2, sat(DARK, 'gloss')));
  P.push(boxFrom(W * 0.27, H * 0.42, D, W * 0.1, H * 0.06, 1, lit(accent)));
  P.push(boxFrom(-W * 0.08, H * 0.8, D - 2, W * 0.16, 10, 2, sat(tone(panel, 0.7))));
  return P;
}

function fanCeiling({ W, D, H, body, panel, accent }: Ctx): Part[] {
  const P: Part[] = [], motorR = Math.min(110, W * 0.09), motorH = Math.min(110, H * 0.3), bladeW = Math.min(130, W * 0.11);
  // three blades, one pointing into the room: the hub sits as far from the back as the two back blades reach behind it
  const R = (W - bladeW * 0.4) / Math.sqrt(3), cz = R / 2 + (bladeW / 2) * Math.cos(Math.PI / 6);
  // the canopy at the ceiling (y = H), the downrod, the motor housing, the bottom cap with its light ring
  P.push(lathe([[0, 0], [motorR * 0.55, 0], [motorR * 0.6, 50], [0, 60]], [0, H - 60, cz], sat(body, 'gloss')));
  P.push(cylinder(26, H - motorH - 60, [0, motorH + (H - motorH - 60) / 2, cz], sat(tone(body, 0.8), 'metal')));
  P.push(lathe([[0, 0], [motorR * 0.7, 0], [motorR, motorH * 0.35], [motorR * 0.95, motorH * 0.75], [motorR * 0.4, motorH], [0, motorH]], [0, 0, cz], sat(body, 'gloss')));
  P.push(cylinder(motorR * 2.02, 10, [0, motorH * 0.45, cz], sat(accent, 'metal')));
  // three blades on their holders, the sweep reaching the stated width across: each a flat outline in plan, so it is
  // drawn true in the plan as well as in 3D
  const hold = motorR + 60, y = motorH * 0.42;
  for (const a of [90, 210, 330]) {
    const t = (a * Math.PI) / 180, c = Math.cos(t), sn = Math.sin(t);
    const at = (r: number, w: number): [number, number] => [r * c - w * sn, cz + r * sn + w * c];
    P.push(flat([at(hold, -bladeW * 0.32), at(R, -bladeW / 2), at(R, bladeW / 2), at(hold, bladeW * 0.32)], y - 4, y + 4, sat(panel, 'satin')));
    P.push(flat([at(motorR - 10, -22), at(hold + 30, -26), at(hold + 30, 26), at(motorR - 10, 22)], y - 2, y + 12, sat(accent, 'metal')));
  }
  return P;
}

function tapPillar({ W, D, H, body, accent }: Ctx): Part[] {
  const P: Part[] = [], r = W / 2, bodyH = H * 0.62, z0 = r;
  // the flange on the counter, the body, the spout curving forward over the bowl, the aerator, the lever on top
  P.push(cylinder(W, 12, [0, 6, z0], sat(body, 'metal')));
  P.push(lathe([[0, 0], [r * 0.8, 0], [r * 0.72, bodyH * 0.6], [r * 0.78, bodyH], [0, bodyH]], [0, 12, z0], sat(body, 'metal')));
  const sy = 12 + bodyH * 0.8, d = r * 0.7;
  spout(P, [[0, sy, z0], [0, H - d / 2, z0], [0, H - d / 2, D - d / 2], [0, sy * 0.85, D - d / 2]], d, sat(body, 'metal'));
  P.push(cylinder(d * 1.05, 14, [0, sy * 0.85 - 10, D - d / 2], sat(accent, 'metal')));
  P.push({ ...boxFrom(0, 0, 0, 14, 10, r * 2.2, sat(body, 'metal')), at: [0, 12 + bodyH + 8, z0 + r * 0.3], rot: [-20, 0, 0] });
  return P;
}

function tapWallMixer({ W, D, H, body, accent }: Ctx): Part[] {
  const P: Part[] = [], plate = Math.min(60, W * 0.38), by = H * 0.38, bd = Math.min(46, H * 0.32);
  // the two wall plates over their unions, the body across between them, the spout forward and down, the lever, the diverter
  for (const sx of [-1, 1]) {
    P.push(cylinder(plate, 10, [sx * (W / 2 - plate / 2), by, 5], { axis: 'z', ...sat(body, 'metal') }));
    P.push(cylinder(22, 40, [sx * (W / 2 - plate / 2), by, 30], { axis: 'z', ...sat(body, 'metal') }));
  }
  P.push(cylinder(bd, W - plate, [0, by, 50], { axis: 'x', ...sat(body, 'metal') }));
  spout(P, [[0, by - bd * 0.25, 50], [0, by - bd * 0.25, D - 14], [0, 12, D - 14]], 26, sat(body, 'metal'));
  P.push(cylinder(28, 12, [0, 6, D - 14], sat(accent, 'metal')));
  P.push(cylinder(30, H - by - bd / 2, [0, by + bd / 2 + (H - by - bd / 2) / 2 - 10, 50], sat(body, 'metal')));
  P.push({ ...boxFrom(0, 0, 0, 14, 12, 70, sat(body, 'metal')), at: [0, H - 13, 80], rot: [-10, 0, 0] });
  P.push(cylinder(18, 30, [W * 0.24, by + bd / 2 + 12, 50], sat(accent, 'metal')));
  return P;
}

const BUILD: Record<Design, (c: Ctx) => Part[]> = {
  fridge_single_door: fridgeSingle, fridge_double_door: fridgeDouble, fridge_side_by_side: fridgeSideBySide,
  washer_front_load: washerFront, washer_top_load: washerTop, dishwasher,
  microwave_solo: (c) => microwave(c, false), microwave_convection: (c) => microwave(c, true), oven_built_in: ovenBuiltIn,
  ac_split: acSplit, fan_ceiling: fanCeiling, tap_pillar: tapPillar, tap_wall_mixer: tapWallMixer,
};

export const storeLarge: GeneratorDef = {
  key: 'appliance.storeLarge@1',
  label: 'Large or built-in appliance, modelled to its photo',
  kinds: ['fixed'],
  usesStatedDims: true,
  defaultDims: SIZE.fridge_double_door,
  description: "A refrigerator, washing machine, dishwasher, microwave, built-in oven, air conditioner, ceiling fan or tap from the HomeLane Store drawn to its photo: its doors, handles, hinges, glass, dials and display; a washer's round door or glass lid; a fan's motor, downrod and blades; a tap's body, spout and lever. Built to the stated size, in its own colours.",
  params: [
    choice('design', 'Built as', 'fridge_double_door', DESIGNS),
    colour('body', 'Body colour (hex, from its photo)', '#c9ccd1'),
    colour('panel', 'Door or second colour (hex)', '#8d939b'),
    colour('accent', 'Accent: lights, display, trim (hex)', '#4fc3f7'),
  ],
  slots: [],
  mountFor: (p) => {
    const d = String(p.design);
    return d === 'fan_ceiling' ? 'ceiling' : d === 'ac_split' || d === 'tap_wall_mixer' ? 'wall' : d === 'oven_built_in' ? 'hosted' : /^(microwave|tap)/.test(d) ? 'countertop' : 'floor';
  },
  build(ctx) {
    const d0 = s(ctx.params.design, 'fridge_double_door') as Design, d = d0 in BUILD ? d0 : 'fridge_double_door', def = SIZE[d];
    const W = ctx.dims.w || def.w, D = ctx.dims.d || def.d, H = ctx.dims.h || def.h;
    const c: Ctx = { W, D, H, body: hex(ctx.params.body, '#c9ccd1'), panel: hex(ctx.params.panel, '#8d939b'), accent: hex(ctx.params.accent, '#4fc3f7') };
    const kept = fitting(BUILD[d](c));
    const notes = [`${DESIGNS.find(([k]) => k === d)![1]}; built to ${Math.round(W)} x ${Math.round(D)} x ${Math.round(H)} mm from its photo.`];
    if (d === 'fan_ceiling') notes.push('Its sweep is its width; three blades reach a little less front to back.');
    return { parts: kept, bounds: measure(kept), metrics: { units: 1 }, notes };
  },
};
