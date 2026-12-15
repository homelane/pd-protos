// Electrical fixtures (PD, 17 Oct 2026: "add one air conditioner ... 1-2 ceiling fans ... some fancy lights along with
// wiring, pick from the HomeLane store"): a split AC's indoor unit on the wall, a ceiling fan on its downrod, and a
// decorative wall light, each built to the SKU's stated W x D x H so it stands at its true size in a room.
// Millimetres; x centred, y up from the underside, z from the wall (or the ceiling's centre for a fan) to the room.
// - Split AC: a rounded body, its front panel, the air outlet and vane along the bottom, the display. W x D x H is the
//   indoor unit's own size.
// - Ceiling fan: W (= D) is the sweep, H the drop from the ceiling to the underside of the motor; the canopy at the
//   ceiling, the downrod, the motor housing and its blades, pitched, evenly round it.
// - Wall light: one or two shades on arms off a backplate, glowing; W across the heads, D off the wall, H top to bottom.
// - Wiring point (a site service, priced per point): where the new wiring ends on the wall, drawn as its box's plain
//   cover plate; the switch and socket plates are bought separately (the HomeLane Store's point services exclude them).

import { boxFrom, cylinder, extrude, lathe, measure, sphere, tube, type Part } from '../ir.js';
import { choice, fitting, n, num, s, type GeneratorDef } from './types.js';

export const FIXTURE_KEY = 'fixture.electric@1';
type Fixture = 'split_ac' | 'ceiling_fan' | 'wall_light' | 'point';
const DEFAULTS: Record<Fixture, { w: number; d: number; h: number }> = {
  split_ac: { w: 940, d: 230, h: 300 },
  ceiling_fan: { w: 1200, d: 1200, h: 380 },
  wall_light: { w: 300, d: 220, h: 300 },
  point: { w: 90, d: 10, h: 90 },
};
/** a finish as the store names it: teak and walnut are wood (drawn with grain), the rest plain */
const FINISH: Record<string, { color: string; wood?: boolean; metal?: boolean }> = {
  teak: { color: '#8a5a36', wood: true }, walnut: { color: '#5f4130', wood: true }, brown: { color: '#5b3a24' },
  black: { color: '#1e1e20' }, white: { color: '#eceeee' }, silver: { color: '#b8bcc2', metal: true },
  gold: { color: '#b8913f', metal: true }, bronze: { color: '#6e5233', metal: true },
};
const fin = (k: string, fallback = 'black') => FINISH[k] ?? FINISH[fallback];
const look = (k: string): Partial<Part> => { const f = fin(k); return f.metal ? { color: f.color, finish: 'metal' } : f.wood ? { color: f.color, finish: 'satin', fabric: 'wood' } : { color: f.color, finish: 'satin' }; };

function splitAc(W: number, D: number, H: number, body: string): Part[] {
  const c = fin(body, 'white').color, x0 = -W / 2;
  const parts: Part[] = [
    // the body: soft-cornered, on the wall
    boxFrom(x0, 0, 0, W, H, D * 0.92, { color: c, finish: 'satin', radius: Math.min(40, H * 0.15) }),
    // the front panel, a hair proud, over the upper two thirds
    boxFrom(x0 + 6, H * 0.34, D * 0.9, W - 12, H * 0.62, D * 0.1, { color: c, finish: 'gloss', radius: 6 }),
    // the air outlet along the bottom, its vane angled down into the room, and the display
    boxFrom(x0 + W * 0.08, H * 0.06, D * 0.62, W * 0.84, H * 0.16, D * 0.3, { color: '#2a2c30', finish: 'matte' }),
    { ...boxFrom(x0 + W * 0.09, H * 0.1, D * 0.8, W * 0.82, 6, D * 0.2, { color: c, finish: 'satin' }), rot: [28, 0, 0] },
    boxFrom(W * 0.28, H * 0.42, D - 2, 46, 12, 3, { color: '#3cc0ff', finish: 'emissive' }),
  ];
  // the intake grille on top
  for (let i = 0; i < 9; i++) parts.push(boxFrom(x0 + W * 0.1 + i * (W * 0.8 / 9), H - 3, D * 0.2, W * 0.8 / 9 - 10, 3, D * 0.55, { color: '#d6d9dc', finish: 'matte' }));
  return parts;
}

function ceilingFan(W: number, H: number, blades: number, bladeLook: string, bodyLook: string): Part[] {
  const r = W / 2, cz = W / 2, motorR = Math.min(115, Math.max(80, W * 0.075)), motorH = Math.min(120, Math.max(70, H * 0.28));
  const canopyH = 70, canopyR = 55, rodTop = H - canopyH, rodBot = motorH * 0.85;
  const body = look(bodyLook);
  const parts: Part[] = [
    // the canopy at the ceiling, the downrod, the motor housing (a turned shape, wider at its waist)
    lathe([[0, 0], [canopyR * 0.6, 0], [canopyR, canopyH * 0.6], [canopyR * 0.95, canopyH], [0, canopyH]], [0, H - canopyH, cz], body),
    cylinder(22, Math.max(10, rodTop - rodBot), [0, (rodTop + rodBot) / 2, cz], body),
    lathe([[0, 0], [motorR * 0.55, 0], [motorR * 0.95, motorH * 0.25], [motorR, motorH * 0.55], [motorR * 0.8, motorH * 0.9], [motorR * 0.35, motorH], [0, motorH]], [0, 0, cz], body),
  ];
  // the blades: tapered, round-tipped, pitched 10 degrees, on short irons off the motor's waist
  const L = Math.max(150, r - motorR * 0.9), root = Math.min(95, L * 0.18), tip = Math.min(150, L * 0.27), T = 8, yB = motorH * 0.55;
  const outline: [number, number][] = [[0, -root / 2], [L * 0.75, -tip / 2], [L * 0.93, -tip * 0.42], [L, 0], [L * 0.93, tip * 0.42], [L * 0.75, tip / 2], [0, root / 2]];
  const centred = outline.map(([u, v]) => [u - L / 2, v] as [number, number]);
  for (let i = 0; i < blades; i++) {
    const a = (i * 360) / blades, rad = (a * Math.PI) / 180, rc = motorR * 0.9 + L / 2;
    parts.push({ ...extrude({ outer: centred }, [L, T, tip], [rc * Math.cos(rad), yB, cz - rc * Math.sin(rad)], { axis: 'y', ...look(bladeLook) }), rot: [10, a, 0] });
    const ir = motorR * 0.85;
    parts.push({ ...boxFrom(-35, yB - 5, -12, 70, 10, 24, body), at: [ir * Math.cos(rad), yB, cz - ir * Math.sin(rad)], rot: [0, a, 0] });
  }
  return parts;
}

function wallLight(W: number, D: number, H: number, heads: number, shade: string, metal: string): Part[] {
  const m = look(metal), parts: Part[] = [];
  // the backplate on the wall, an arm per head out to its shade, a warm bulb glowing in each
  parts.push(boxFrom(-Math.min(60, W * 0.2), H * 0.3, 0, Math.min(120, W * 0.4), H * 0.28, 18, { ...m, radius: 8 }));
  // the shades span the stated width: one shade as wide as the light, two side by side to its ends
  const sh = heads > 1 ? Math.min(W / heads, H) * 0.85 : Math.min(W, H), sH = H * 0.42;
  const xs = heads > 1 ? [-(W / 2 - sh / 2), W / 2 - sh / 2] : [0];
  for (const x of xs) {
    parts.push(tube([[0, H * 0.44, 18], [x * 0.6, H * 0.46, D * 0.45], [x, H * 0.5, D - sh / 2]], 12, m));
    const cz = D - sh / 2, glow: Partial<Part> = { color: '#ffd89a', finish: 'emissive' };
    if (shade === 'globe') {
      // a clear glass globe on a short collar, the bulb glowing inside
      parts.push(cylinder(sh * 0.3, 18, [x, H - sh - 9, cz], m));
      parts.push(sphere(sh, [x, H - sh / 2, cz], { color: '#f3ead6', finish: 'glass', opacity: 0.5 }));
      parts.push(sphere(sh * 0.32, [x, H - sh / 2, cz], glow));
    } else {
      // a frosted bell or a cone opening upward, a fabric drum, or a metal shade
      const shadeLook: Partial<Part> = shade === 'fabric' ? { color: '#d9c9a8', finish: 'fabric', fabric: 'linen' } : shade === 'metal' ? m
        : { color: '#f6f1e7', finish: 'glass', opacity: shade === 'bell' ? 0.88 : 0.55 };
      const prof: [number, number][] = shade === 'bell' ? [[sh * 0.2, 0], [sh * 0.28, sH * 0.35], [sh * 0.4, sH * 0.75], [sh * 0.5, sH], [sh * 0.46, sH], [sh * 0.18, 0.5]]
        : [[sh * 0.3, 0], [sh * 0.5, sH], [sh * 0.46, sH], [sh * 0.26, 0.5]];
      parts.push(lathe(prof, [x, H - sH, cz], shadeLook));
      parts.push(cylinder(sh * 0.22, sH * 0.4, [x, H - sH * 0.55, cz], glow));
    }
  }
  return parts;
}

function wiringPoint(W: number, D: number, H: number): Part[] {
  // the box's cover plate, flush on the wall, with the conduit's knock-out marked
  return [
    boxFrom(-W / 2, 0, 0, W, H, D, { color: '#d8d4cc', finish: 'satin', radius: 4 }),
    cylinder(Math.min(W, H) * 0.12, 2, [0, H / 2, D + 1], { axis: 'z', color: '#9a958f', finish: 'matte' }),
  ];
}

export const electricFixture: GeneratorDef = {
  key: FIXTURE_KEY,
  label: 'Electrical fixture',
  kinds: ['fixed', 'site'],
  usesStatedDims: true,
  defaultDims: DEFAULTS.split_ac,
  description: "An electrical fixture built to its stated size: a split AC's indoor unit on the wall (W x D x H its own), a ceiling fan (W the sweep, H the drop from the ceiling) with its blades, a decorative wall light with one or two shades, or a wiring point (a site service: where new wiring ends, its box's cover plate).",
  params: [
    choice('fixture', 'Fixture', 'split_ac', [['split_ac', 'Split AC, indoor unit'], ['ceiling_fan', 'Ceiling fan'], ['wall_light', 'Wall light'], ['point', 'Wiring point (site service)']]),
    choice('body', 'Body colour', 'white', [['white', 'White'], ['black', 'Black'], ['silver', 'Silver'], ['brown', 'Brown'], ['bronze', 'Antique bronze'], ['gold', 'Gold']]),
    num('blades', 'Blades', 3, 3, 8, 1, 'count'),
    choice('blade_finish', 'Blade finish', 'teak', [['teak', 'Teak'], ['walnut', 'Walnut'], ['brown', 'Brown'], ['black', 'Black'], ['silver', 'Silver']]),
    num('heads', 'Heads', 1, 1, 2, 1, 'count'),
    choice('shade', 'Shade', 'bell', [['globe', 'Glass globe'], ['bell', 'Frosted glass bell'], ['cone', 'Glass cone'], ['fabric', 'Fabric'], ['metal', 'Metal']]),
  ],
  slots: [],
  hiddenParams: (p) => [
    ...(p.fixture === 'ceiling_fan' ? [] : ['blades', 'blade_finish']),
    ...(p.fixture === 'wall_light' ? [] : ['heads', 'shade']),
    ...(p.fixture === 'point' ? ['body'] : []),
  ],
  mountFor: (p) => (p.fixture === 'ceiling_fan' ? 'ceiling' : 'wall'),
  build(ctx) {
    const f = s(ctx.params.fixture, 'split_ac') as Fixture, d = DEFAULTS[f] ?? DEFAULTS.split_ac;
    const W = ctx.dims.w || d.w, D = ctx.dims.d || d.d, H = ctx.dims.h || d.h;
    const body = s(ctx.params.body, f === 'split_ac' ? 'white' : 'black');
    const parts = fitting(f === 'ceiling_fan' ? ceilingFan(W, H, Math.round(n(ctx.params.blades, 3)), s(ctx.params.blade_finish, 'teak'), body)
      : f === 'wall_light' ? wallLight(W, D, H, Math.round(n(ctx.params.heads, 1)), s(ctx.params.shade, 'bell'), body)
      : f === 'point' ? wiringPoint(W, D, H)
      : splitAc(W, D, H, body));
    const notes = f === 'ceiling_fan' ? [`Hung from the ceiling: ${Math.round(W)} mm sweep, ${Math.round(H)} mm drop to the underside of the motor.`]
      : f === 'split_ac' ? ['On the wall, its top about 2100 mm off the floor; the outdoor unit is outside the home and not drawn.']
      : f === 'point' ? ['A wiring point: where the new wiring ends on the wall, its box drawn as a plain cover; switch and socket plates are not part of it.']
      : ['On the wall, its centre about 1700 mm off the floor.'];
    // a fan's size is its sweep (a three-blade fan's own extent is narrower), whatever the blades' angle
    const bounds = f === 'ceiling_fan' ? { ...measure(parts), w: W, d: W } : measure(parts);
    return { parts, bounds, metrics: { units: 1 }, notes };
  },
};
