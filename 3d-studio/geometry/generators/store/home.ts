// Water purifiers, geysers, TVs and small kitchen appliances from the HomeLane Store drawn to their photos (PD, 25 Oct
// 2026: "water purifiers ... look like boxes ... bring back those that we can show in significant detail on the
// SpaceCraft visualisation"). The store import had drawn each of these as one plain block. Built to the stated W x D x H
// in their own colours (hex, read off the photo).

import { boxFrom, cylinder, lathe, measure, sphere, tube, type Part, type PartFinish } from '../../ir.js';
import { choice, fitting, s, type GeneratorDef } from '../types.js';
import { colour, hex, tone } from './shared.js';

type Design = 'purifier_window' | 'purifier_closed' | 'purifier_hot' | 'geyser_instant' | 'geyser_square' | 'geyser_vertical' | 'geyser_horizontal'
  | 'tv_panel' | 'tv_frame' | 'air_fryer' | 'bread_maker' | 'slow_juicer' | 'glass_kettle';
const DESIGNS: [Design, string][] = [
  ['purifier_window', 'Water purifier, filters on show: a clear cover over its cartridges, the tank below with its indicators and tap'],
  ['purifier_closed', 'Water purifier, closed: a glossy panel with lit indicators, a dispensing recess, its nozzle and tray'],
  ['purifier_hot', 'Water purifier, hot and normal: tall body, two dispense buttons over the recess, a wave on its front'],
  ['geyser_instant', 'Instant geyser: a sculpted front, indicator lights, inlet and outlet at its foot'],
  ['geyser_square', 'Storage geyser, square: a coloured front panel with its dial, inlet and outlet'],
  ['geyser_vertical', 'Storage geyser, vertical: a round tank with domed ends, its pattern, an indicator ring'],
  ['geyser_horizontal', 'Storage geyser, horizontal: a round tank on its side, domed ends, wall straps, its thermostat light'],
  ['tv_panel', 'TV on the wall: a slim panel, its bezel and screen'],
  ['tv_frame', 'Frame TV on the wall: a picture frame round its dark screen'],
  ['air_fryer', 'Air fryer: a basket drawer with its window and handle, a control panel with display and dial'],
  ['bread_maker', 'Bread maker: a steel body with dark ends, a lid with its window, a panel with a display'],
  ['slow_juicer', 'Slow juicer: a motor base, a clear chamber with the auger, a hopper with its lid and pusher'],
  ['glass_kettle', 'Glass kettle: a glass jug lit inside, steel collar, lid, spout and handle, on its power base'],
];
const SIZE: Record<Design, { w: number; d: number; h: number }> = {
  purifier_window: { w: 400, d: 230, h: 540 }, purifier_closed: { w: 380, d: 267, h: 460 }, purifier_hot: { w: 326, d: 369, h: 482 },
  geyser_instant: { w: 230, d: 205, h: 375 }, geyser_square: { w: 385, d: 313, h: 385 }, geyser_vertical: { w: 380, d: 395, h: 580 }, geyser_horizontal: { w: 780, d: 420, h: 430 },
  tv_panel: { w: 1230, d: 52, h: 708 }, tv_frame: { w: 1682, d: 30, h: 960 },
  air_fryer: { w: 228, d: 289, h: 407 }, bread_maker: { w: 370, d: 250, h: 305 }, slow_juicer: { w: 290, d: 265, h: 495 }, glass_kettle: { w: 216, d: 160, h: 238 },
};
interface Ctx { W: number; D: number; H: number; body: string; panel: string; accent: string }
const CHROME = '#d5d9de';
const sat = (c: string, f: PartFinish = 'satin'): Partial<Part> => ({ color: c, finish: f });
const glassy = (c: string, opacity = 0.3): Partial<Part> => ({ color: c, finish: 'glass', opacity });
const lit = (c: string): Partial<Part> => ({ color: c, finish: 'emissive' });

/** a chrome tap: a short barrel out of the front, its spout turned down */
function tap(P: Part[], x: number, y: number, z: number) {
  P.push(cylinder(26, 22, [x, y, z + 11], { axis: 'z', ...sat(CHROME, 'metal') }));
  P.push(tube([[x, y, z + 18], [x, y, z + 42], [x, y - 22, z + 50]], 12, sat(CHROME, 'metal')));
  P.push(boxFrom(x - 4, y + 10, z + 20, 8, 22, 8, sat(CHROME, 'metal')));
}
/** inlet and outlet pipes out of a geyser's foot, ringed red and blue */
function pipes(P: Part[], x0: number, x1: number, y: number, z: number) {
  for (const [x, c] of [[x0, '#c8322b'], [x1, '#2a5fc4']] as [number, string][]) {
    P.push(cylinder(18, 46, [x, y - 23, z], sat(CHROME, 'metal')));
    P.push(cylinder(24, 8, [x, y - 30, z], sat(c)));
  }
}

function purifierWindow({ W, D: DD, H, body, panel, accent }: Ctx): Part[] {
  // its stated depth takes in the tap: the body stands that much behind it
  const P: Part[] = [], D = DD - 52, tankTop = H * 0.47, band = 22, coverTop = H - 18;
  // the tank: rounded, its front panel with round indicator bezels, the tap at the foot
  P.push(boxFrom(-W / 2, 0, 0, W, tankTop, D, { ...sat(body), radius: 34 }));
  P.push(boxFrom(-W * 0.36, tankTop * 0.24, D - 2, W * 0.72, tankTop * 0.6, 6, { ...sat(tone(body, 0.92), 'gloss'), radius: 18 }));
  const dots = parseInt(body.slice(1, 3), 16) > 160 ? 4 : 2;   // the white model shows four indicators, the black two
  for (let i = 0; i < dots; i++) {
    const x = dots === 4 ? (i % 2 ? 1 : -1) * W * 0.2 : (i ? 1 : -1) * W * 0.15, y = dots === 4 ? tankTop * (i < 2 ? 0.66 : 0.4) : tankTop * 0.62;
    P.push(cylinder(46, 6, [x, y, D + 4], { axis: 'z', ...sat(accent, 'gloss') }));
    P.push(cylinder(28, 3, [x, y, D + 8], { axis: 'z', ...lit(tone(accent, 1.5)) }));
  }
  tap(P, 0, tankTop * 0.12, D - 4);
  // the band over the tank, a label on it
  P.push(boxFrom(-W / 2 + 3, tankTop, 3, W - 6, band, D - 6, sat('#c9ccd1', 'metal')));
  P.push(boxFrom(-W * 0.22, tankTop + 4, D - 3, W * 0.44, band - 8, 2, sat('#f3f1ea')));
  // the filters on show behind the clear cover: cartridges across, the RO housing, the UV chamber, their pipes
  const y0 = tankTop + band;
  for (const [y, c, len, dia] of [[y0 + (coverTop - y0) * 0.78, '#f2f4f6', W * 0.7, 62], [y0 + (coverTop - y0) * 0.5, panel, W * 0.62, 68], [y0 + (coverTop - y0) * 0.22, '#e7eaee', W * 0.74, 58]] as [number, string, number, number][]) {
    P.push(cylinder(dia, len, [0, y, D * 0.48], { axis: 'x', ...sat(c, 'gloss') }));
    P.push(boxFrom(-len * 0.18, y - dia * 0.36, D * 0.48 + dia / 2 - 2, len * 0.36, dia * 0.72, 2, sat(tone(panel, 0.8))));
  }
  P.push(cylinder(44, (coverTop - y0) * 0.6, [W * 0.34, y0 + (coverTop - y0) * 0.45, D * 0.3], sat('#b9bdc2', 'metal')));
  P.push(tube([[-W * 0.36, y0 + 30, D * 0.6], [-W * 0.42, y0 + (coverTop - y0) * 0.5, D * 0.7], [-W * 0.36, coverTop - 40, D * 0.6]], 7, sat('#f5f5f5')));
  P.push(boxFrom(-W / 2 + 4, y0, 4, W - 8, coverTop - y0, D - 8, { ...glassy('#dfe8ee', 0.22), radius: 26 }));
  P.push(boxFrom(-W / 2, coverTop, 0, W, 18, D, { ...sat(body), radius: 8 }));
  return P;
}

function purifierClosed({ W, D, H, body, panel, accent }: Ctx): Part[] {
  const P: Part[] = [], split = H * 0.52;
  P.push(boxFrom(-W / 2, 0, 0, W, H, D - 6, { ...sat(body), radius: 40 }));
  // the upper front: a glossy panel, a steel arc over its lit indicators
  P.push(boxFrom(-W / 2 + 10, split, D - 8, W - 20, H - split - 16, 6, { ...sat(panel, 'gloss'), radius: 30 }));
  P.push(tube([[-W * 0.42, split + 18, D], [-W * 0.3, split + 60, D], [W * 0.3, split + 60, D], [W * 0.42, split + 18, D]], 6, sat(CHROME, 'metal')));
  for (let i = 0; i < 5; i++) P.push(boxFrom(-W * 0.3 + i * W * 0.15, split + 30, D - 1, 14, 10, 2, lit(i === 2 ? accent : '#e9f5e9')));
  // the dispensing recess: dark, its nozzle and drip tray
  P.push(boxFrom(-W * 0.18, split - 150, D - 34, W * 0.36, 150, 30, sat('#141517')));
  P.push(cylinder(30, 50, [0, split - 30, D - 18], sat(CHROME, 'metal')));
  P.push(boxFrom(-W * 0.16, split - 150, D - 34, W * 0.32, 16, 36, sat('#3a3c40', 'metal')));
  // a label panel low on the front
  P.push(boxFrom(-W * 0.28, 30, D - 7, W * 0.56, 46, 2, sat(tone(accent, 0.9))));
  return P;
}

function purifierHot({ W, D, H, body, panel, accent }: Ctx): Part[] {
  const P: Part[] = [], rec = H * 0.38;
  P.push(boxFrom(-W / 2, 0, 0, W, H, D - 6, { ...sat(body), radius: 36 }));
  P.push(boxFrom(-W / 2 + 6, H - 70, D - 8, W - 12, 52, 6, { ...sat('#0f1012', 'gloss'), radius: 10 }));
  for (let i = 0; i < 4; i++) P.push(boxFrom(-W * 0.3 + i * W * 0.2, H - 50, D - 2, 12, 8, 2, lit('#cfe9ff')));
  // two dispense buttons, hot and normal, over the recess and its tray
  for (const [x, c] of [[-W * 0.14, '#d0342c'], [W * 0.14, '#2c6fd0']] as [number, string][]) P.push(boxFrom(x - 22, rec + 140, D - 4, 44, 44, 6, { ...sat(c, 'gloss'), radius: 10 }));
  P.push(boxFrom(-W * 0.3, rec - 20, D - 40, W * 0.6, 150, 36, sat('#121315')));
  P.push(boxFrom(-W * 0.26, rec - 20, D - 38, W * 0.52, 14, 40, sat('#3a3c40', 'metal')));
  // the wave across the front, in two colours
  for (const [c, k] of [[accent, 0], [panel, 1]] as [string, number][])
    P.push(tube(Array.from({ length: 9 }, (_, i) => [-W / 2 + 14 + ((W - 28) * i) / 8, rec - 70 + k * 26 + 28 * Math.sin(i * 0.9 + k), D - 4] as [number, number, number]), 12 - k * 3, lit(c)));
  return P;
}

function geyserInstant({ W, D, H, body, accent }: Ctx): Part[] {
  const P: Part[] = [], foot = 50;
  P.push(boxFrom(-W / 2, foot, 0, W, H - foot, D - 10, { ...sat(body, 'gloss'), radius: 40 }));
  // the sculpted front, a soft panel a little proud of the body
  P.push(boxFrom(-W / 2 + 18, foot + 50, D - 14, W - 36, H - foot - 80, 12, { ...sat(tone(body, 0.97), 'gloss'), radius: 30 }));
  P.push(boxFrom(-W * 0.26, foot + 70, D - 3, W * 0.52, 34, 3, { ...sat('#1b1c1f', 'gloss'), radius: 4 }));
  for (const [x, c] of [[-W * 0.12, '#ff4a3d'], [W * 0.12, '#38d16a']] as [number, string][]) P.push(cylinder(8, 2, [x, foot + 87, D + 1], { axis: 'z', ...lit(c) }));
  P.push(boxFrom(-30, H - 90, D - 2, 60, 14, 2, sat(accent)));
  pipes(P, -W * 0.2, W * 0.2, foot, D * 0.5);
  return P;
}

function geyserSquare({ W, D, H, body, panel, accent }: Ctx): Part[] {
  const P: Part[] = [], foot = 40;
  P.push(boxFrom(-W / 2, foot, 0, W, H - foot, D - 10, { ...sat(body, 'gloss'), radius: 60 }));
  // the coloured front panel, its dial low on it with a ring round it
  P.push(boxFrom(-W * 0.34, foot + 30, D - 12, W * 0.68, (H - foot) * 0.66, 10, { ...sat(panel, 'gloss'), radius: 70 }));
  P.push(cylinder(56, 14, [0, foot + 70, D + 4], { axis: 'z', ...sat('#f4f4f2', 'gloss') }));
  P.push(tube(Array.from({ length: 19 }, (_, i) => { const a = (-30 + (i * 240) / 18) * (Math.PI / 180); return [Math.cos(a) * 44, foot + 70 + Math.sin(a) * 44, D + 0.5] as [number, number, number]; }), 3, sat('#f4f4f2')));
  P.push(boxFrom(-28, H - 60, D - 2, 56, 12, 2, sat(accent)));
  pipes(P, -W * 0.15, W * 0.15, foot, D * 0.5);
  return P;
}

function geyserVertical({ W, D, H, body, panel, accent }: Ctx): Part[] {
  const P: Part[] = [], r = W / 2, cz = D - r, foot = 46;
  // the tank: round, its top and bottom domed
  P.push(lathe([[0, 0], [r * 0.55, 0], [r * 0.9, 20], [r, 70], [r, H - foot - 70], [r * 0.92, H - foot - 24], [r * 0.6, H - foot - 4], [0, H - foot]], [0, foot, cz], sat(body, 'gloss')));
  P.push(boxFrom(-r * 0.6, foot + (H - foot) * 0.45, 0, r * 1.2, 60, 30, sat('#9aa0a6', 'metal')));
  // its pattern of drops down the front, and the indicator ring at the foot
  const drops: [number, number, string][] = [[0, 0.82, panel], [-0.22, 0.74, '#9aa2aa'], [0.2, 0.7, '#9aa2aa'], [-0.08, 0.6, panel], [0.16, 0.52, '#9aa2aa'], [-0.18, 0.44, panel], [0.05, 0.36, '#9aa2aa'], [0.02, 0.26, panel]];
  for (const [u, v, c] of drops) {
    const a = u * 1.4, y = foot + (H - foot) * v, x = Math.sin(a) * r, z = cz + Math.cos(a) * r;
    P.push({ ...cylinder(26, 3, [x, y, z], { axis: 'z', ...sat(c, 'gloss') }), rot: [0, (a * 180) / Math.PI, 0] });
    P.push({ ...sphere(16, [x, y + 14, z], sat(c, 'gloss')) });
  }
  P.push(boxFrom(-r * 0.3, foot + 40, cz + r - 18, r * 0.6, 22, 16, { ...lit(accent), radius: 4 }));
  pipes(P, -r * 0.3, r * 0.3, foot + 4, cz);
  return P;
}

function geyserHorizontal({ W, D, H, body, panel, accent }: Ctx): Part[] {
  const P: Part[] = [], r = Math.min(H, D) / 2, cy = r + 30, cz = D - r, L = W;
  // the tank on its side, domed both ends: turned round x
  const tank = lathe([[0, 0], [r * 0.55, 0], [r * 0.9, 24], [r, 80], [r, L - 80], [r * 0.9, L - 24], [r * 0.55, L], [0, L]], [0, 0, 0], sat(body, 'gloss'));
  P.push({ ...tank, at: [0, cy, cz], rot: [0, 0, 90] });
  // wall straps behind it, the thermostat light and the drops on its front
  for (const x of [-L * 0.3, L * 0.3]) P.push(boxFrom(x - 25, cy - r * 0.6, 0, 50, r * 1.2, cz - r * 0.75, sat('#3a3c40', 'metal')));
  P.push(cylinder(36, 10, [-L * 0.3, cy + 10, cz + r - 2], { axis: 'z', ...sat('#ece9e4', 'gloss') }));
  P.push(cylinder(16, 4, [-L * 0.3, cy + 10, cz + r + 4], { axis: 'z', ...lit(accent) }));
  const drops: [number, number, string][] = [[0, 0.62, panel], [-30, 0.4, '#9aa2aa'], [30, 0.4, '#9aa2aa'], [-15, 0.12, panel], [18, 0.1, '#9aa2aa'], [0, -0.15, panel], [-28, -0.35, '#9aa2aa'], [6, -0.55, panel]];
  for (const [dx, v, c] of drops) {
    const a = Math.asin(Math.max(-0.9, Math.min(0.9, v * 0.8))), y = cy + Math.sin(a) * r, z = cz + Math.cos(a) * r;
    P.push({ ...cylinder(24, 3, [dx + 40, y, z], { axis: 'z', ...sat(c, 'gloss') }), rot: [(-a * 180) / Math.PI, 0, 0] });
  }
  pipes(P, -40, 40, cy - r + 6, cz);
  return P;
}

function tvPanel({ W, D, H, body, panel }: Ctx): Part[] {
  const P: Part[] = [], bz = 6, t = Math.min(D, Math.max(10, D * 0.45));
  // the slim panel off the wall, the deeper housing of its electronics behind it, against the wall
  P.push(boxFrom(-W / 2, 0, D - t, W, H, t - 2, { ...sat(body), radius: 3 }));
  P.push(boxFrom(-W * 0.32, H * 0.18, 0, W * 0.64, H * 0.62, D - t + 1, { ...sat(tone(body, 1.1)), radius: 10 }));
  // the bezel and the screen: deep glass, its logo plate under the screen
  P.push(boxFrom(-W / 2, 0, D - 2, W, H, 1.5, sat('#111214', 'gloss')));
  P.push(boxFrom(-W / 2 + bz, bz + 8, D - 0.6, W - 2 * bz, H - 2 * bz - 8, 0.6, sat(panel, 'gloss')));
  P.push(boxFrom(-30, 1, D - 1, 60, 6, 1, sat('#2b2c2f')));
  return P;
}

function tvFrame({ W, D, H, body }: Ctx): Part[] {
  // the screen shows dark and glossy, as SpaceCraft shows every TV (PD, 17 Oct 2026: a Frame TV showing its art read as
  // a painting, not a TV); the frame round it is what makes it The Frame
  const P: Part[] = [], f = Math.min(40, W * 0.024), t = D - 6;
  P.push(boxFrom(-W / 2 + f, f, 0, W - 2 * f, H - 2 * f, t - 4, sat('#1a1b1d')));
  // the frame: four rails, a little proud of the screen, a fine bevel inside them
  for (const [x, y, w, h] of [[-W / 2, 0, W, f], [-W / 2, H - f, W, f], [-W / 2, f, f, H - 2 * f], [W / 2 - f, f, f, H - 2 * f]] as [number, number, number, number][])
    P.push(boxFrom(x, y, 0, w, h, D, { ...sat(body), radius: 2 }));
  for (const [x, y, w, h] of [[-W / 2 + f, f, W - 2 * f, 6], [-W / 2 + f, H - f - 6, W - 2 * f, 6], [-W / 2 + f, f, 6, H - 2 * f], [W / 2 - f - 6, f, 6, H - 2 * f]] as [number, number, number, number][])
    P.push(boxFrom(x, y, t - 6, w, h, 4, sat(tone(body, 1.25))));
  P.push(boxFrom(-W / 2 + f + 6, f + 6, t - 3, W - 2 * f - 12, H - 2 * f - 12, 2, sat('#0c0e12', 'gloss')));
  return P;
}

function airFryer({ W, D, H, body, panel, accent }: Ctx): Part[] {
  const P: Part[] = [], basketH = H * 0.5, ctrl = H * 0.3;
  for (const sx of [-1, 1]) for (const z of [30, D - 40]) P.push(cylinder(22, 10, [sx * (W / 2 - 30), 5, z], sat('#141414')));
  P.push(boxFrom(-W / 2, 10, 0, W, H - 10, D - 26, { ...sat(body), radius: 36 }));
  // the control panel high on the front: glossy, the display, the dial and its keys
  P.push(boxFrom(-W / 2 + 12, H - ctrl, D - 28, W - 24, ctrl - 20, 6, { ...sat(panel, 'gloss'), radius: 16 }));
  P.push(boxFrom(-W * 0.2, H - 70, D - 21, W * 0.4, 26, 2, lit(accent)));
  P.push(cylinder(46, 16, [0, H - ctrl * 0.62, D - 14], { axis: 'z', ...sat('#d8dadd', 'metal') }));
  for (const sx of [-1, 1]) P.push(cylinder(20, 3, [sx * W * 0.3, H - ctrl * 0.62, D - 21], { axis: 'z', ...sat('#5b5e63') }));
  // the basket drawer: its face, the window into it, the handle
  P.push(boxFrom(-W / 2 + 6, 20, D - 30, W - 12, basketH, 10, { ...sat(panel, 'gloss'), radius: 20 }));
  P.push(boxFrom(-W * 0.36, 50, D - 19, W * 0.72, basketH * 0.6, 2, { ...glassy('#2a2b2e', 0.55), radius: 12 }));
  P.push(boxFrom(-W * 0.3, 58, D - 25, W * 0.6, basketH * 0.4, 4, sat('#c78a3a')));
  P.push(boxFrom(-24, 40, D - 20, 48, basketH * 0.62, 20, { ...sat('#2b2c2f'), radius: 10 }));
  return P;
}

function breadMaker({ W, D, H, body, panel, accent }: Ctx): Part[] {
  const P: Part[] = [], cap = W * 0.12;
  // the steel body between its dark rounded ends
  P.push(boxFrom(-W / 2 + cap, 8, 0, W - 2 * cap, H - 30, D, sat(body, 'metal')));
  for (const sx of [-1, 1]) P.push(boxFrom(sx > 0 ? W / 2 - cap : -W / 2, 0, 0, cap, H - 20, D, { ...sat(panel), radius: 30 }));
  // the lid with its viewing window, the control panel beside it with the display and keys
  P.push(boxFrom(-W / 2 + cap, H - 34, 6, (W - 2 * cap) * 0.68, 34, D - 12, { ...sat(body, 'metal'), radius: 8 }));
  P.push(boxFrom(-W / 2 + cap + 20, H - 1, 26, (W - 2 * cap) * 0.68 - 40, 2, D - 70, glassy('#1d1f22', 0.7)));
  const px = -W / 2 + cap + (W - 2 * cap) * 0.68;
  P.push(boxFrom(px, H - 34, 6, (W - 2 * cap) * 0.32, 26, D - 12, sat('#1d1e21', 'gloss')));
  P.push(boxFrom(px + 14, H - 7, 24, (W - 2 * cap) * 0.32 - 28, 1.5, 30, lit(accent)));
  for (let i = 0; i < 4; i++) P.push(boxFrom(px + 14 + i * 18, H - 8, 70, 12, 2, 12, sat('#c9ccd1', 'metal')));
  return P;
}

function slowJuicer({ W, D, H, body, panel, accent }: Ctx): Part[] {
  // its stated size takes in the juice cup beside it: the juicer stands to the left, the cup under its spout
  const P: Part[] = [], base = H * 0.5, cz = D * 0.48, cup = Math.min(110, W * 0.36), x0 = -W / 2 + (W - cup) / 2 - 6, r = Math.min(W - cup, D) * 0.36;
  // the motor base, a steel ring at its top
  P.push(boxFrom(x0 - (W - cup) * 0.42, 0, cz - D * 0.46, (W - cup) * 0.84, base, D * 0.94, { ...sat(body, 'gloss'), radius: 50 }));
  P.push(cylinder(2 * r + 20, 14, [x0, base + 4, cz], sat(CHROME, 'metal')));
  // the clear chamber with the auger inside, the fruit in it, its spout; the hopper and its lid on top, the pusher
  const ch = H * 0.24;
  P.push(cylinder(2 * r, ch, [x0, base + 11 + ch / 2, cz], glassy('#e8f0f2', 0.3)));
  for (let i = 0; i < 5; i++) P.push(cylinder(2 * r * (0.7 - i * 0.07), ch / 6, [x0, base + 18 + i * (ch / 5.2), cz], { ...sat(panel), top: 2 * r * 0.5 }));
  P.push(cylinder(r * 1.1, ch * 0.4, [x0, base + 11 + ch * 0.55, cz], { ...sat(accent, 'gloss'), opacity: 0.85 }));
  P.push(tube([[x0 + r * 0.7, base + 30, cz + r * 0.3], [W / 2 - cup / 2, base + 22, cz + r * 0.3]], 20, sat(body, 'gloss')));
  const hop = H - base - ch - 30;
  P.push(lathe([[r * 0.95, 0], [r * 1.05, hop * 0.35], [r * 1.05, hop], [r * 0.4, hop], [r * 0.4, hop * 0.5], [0, hop * 0.5]], [x0, base + 11 + ch, cz], glassy('#e8f0f2', 0.3)));
  P.push(cylinder(2 * r * 1.08, 16, [x0, H - 30, cz], sat(body, 'gloss')));
  P.push(cylinder(r * 0.7, 40, [x0 + r * 0.3, H - 20, cz - r * 0.2], sat(body, 'gloss')));
  // the juice cup under the spout, a little juice in it
  P.push(lathe([[cup * 0.42, 0], [cup * 0.5, base * 0.8], [cup * 0.46, base * 0.8], [cup * 0.38, 4], [0, 4], [0, 0]], [W / 2 - cup / 2, 0, cz + r * 0.3], glassy('#eef3f4', 0.3)));
  P.push(cylinder(cup * 0.78, base * 0.35, [W / 2 - cup / 2, 6 + base * 0.175, cz + r * 0.3], { ...sat(accent, 'gloss'), opacity: 0.8 }));
  return P;
}

function glassKettle({ W, D, H, body, panel, accent }: Ctx): Part[] {
  const P: Part[] = [], baseH = 18, r = Math.min(W * 0.36, D / 2 - 4), cz = D / 2, x = -W * 0.08, top = H - 22;
  // the power base, the steel collar, the glass jug lit inside, its rim and lid
  P.push(cylinder(2 * r + 16, baseH, [x, baseH / 2, cz], sat(panel, 'gloss')));
  P.push(lathe([[0, 0], [r, 0], [r * 1.02, 34], [r * 0.98, 40], [0, 40]], [x, baseH, cz], sat(body, 'metal')));
  P.push(lathe([[r * 0.96, 0], [r * 0.98, (top - baseH - 40) * 0.6], [r * 0.86, top - baseH - 40], [r * 0.8, top - baseH - 40]], [x, baseH + 40, cz], glassy('#b9cdf3', 0.25)));
  P.push(cylinder(2 * r * 0.8, (top - baseH - 40) * 0.45, [x, baseH + 40 + (top - baseH - 40) * 0.3, cz], { ...lit(accent), opacity: 0.35 }));
  P.push(lathe([[r * 0.82, 0], [r * 0.86, 14], [r * 0.5, 22], [0, 24]], [x, top, cz], sat(panel, 'gloss')));
  // the spout, out of the rim at the front; the handle, a loop at the back
  P.push({ ...cylinder(46, 60, [x - r - 10, top - 10, cz], { ...sat(panel, 'gloss'), top: 22 }), rot: [0, 0, 60] });
  P.push(tube([[x + r * 0.8, top + 8, cz], [W / 2 - 14, top - 20, cz], [W / 2 - 10, H * 0.45, cz], [x + r * 0.96, baseH + 50, cz]], 24, sat(panel, 'gloss')));
  return P;
}

const BUILD: Record<Design, (c: Ctx) => Part[]> = {
  purifier_window: purifierWindow, purifier_closed: purifierClosed, purifier_hot: purifierHot,
  geyser_instant: geyserInstant, geyser_square: geyserSquare, geyser_vertical: geyserVertical, geyser_horizontal: geyserHorizontal,
  tv_panel: tvPanel, tv_frame: tvFrame, air_fryer: airFryer, bread_maker: breadMaker, slow_juicer: slowJuicer, glass_kettle: glassKettle,
};

export const storeHome: GeneratorDef = {
  key: 'appliance.storeHome@1',
  label: 'Purifier, geyser, TV or small appliance, modelled to its photo',
  kinds: ['fixed'],
  usesStatedDims: true,
  defaultDims: SIZE.purifier_window,
  description: 'A water purifier, geyser, TV or small kitchen appliance from the HomeLane Store drawn to its photo: its filters, tank, tap and indicators; a geyser\'s tank, front and pipes; a TV\'s bezel and screen or frame; a fryer\'s basket, a kettle\'s glass. Built to the stated size, in its own colours.',
  params: [
    choice('design', 'Built as', 'purifier_window', DESIGNS),
    colour('body', 'Body colour (hex, from its photo)', '#17181b'),
    colour('panel', 'Panel or second colour (hex)', '#3c78c8'),
    colour('accent', 'Accent: lights, label, display (hex)', '#3ad16a'),
  ],
  slots: [],
  mountFor: (p) => (/^(purifier|geyser|tv)/.test(String(p.design)) ? 'wall' : 'countertop'),
  build(ctx) {
    const d0 = s(ctx.params.design, 'purifier_window') as Design, d = d0 in BUILD ? d0 : 'purifier_window', def = SIZE[d];
    const W = ctx.dims.w || def.w, D = ctx.dims.d || def.d, H = ctx.dims.h || def.h;
    const c: Ctx = { W, D, H, body: hex(ctx.params.body, '#17181b'), panel: hex(ctx.params.panel, '#3c78c8'), accent: hex(ctx.params.accent, '#3ad16a') };
    const kept = fitting(BUILD[d](c));
    return { parts: kept, bounds: measure(kept), metrics: { units: 1 },
      notes: [`${DESIGNS.find(([k]) => k === d)![1]}; built to ${Math.round(W)} x ${Math.round(D)} x ${Math.round(H)} mm from its photo.`] };
  },
};
