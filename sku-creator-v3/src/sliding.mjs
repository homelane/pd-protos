// SKU Creator V3, loop W3: the sliding wardrobe, composed: two or three bare wardrobe boxes (W2's builder, open, no
// fronts, on the plinth) side by side and bolted together, the sliding system's tracks across them, screwed into each
// box's top and bottom, and the doors in the tracks' lanes (Nucleus's inset or overlay formulas). Its internals are loop
// WI's, laid into each box. Pure: the loop and the page share it.
import { SLIDE } from './rules/sliding.mjs';
import { WARD, WARD_RULES } from './rules/wardrobe.mjs';
import { buildUnit } from './unit.mjs';
import { cfgOf } from './wardcfg.mjs';

const r1 = (x) => Math.round(x * 10) / 10;
const OPEN = { key: 'O', label: 'Open box (a sliding wardrobe bay)', box: 'wardrobe', openings: { None: { code: 'INSW', fronts: [] } } };

/** the boxes' widths: the width shared evenly, a millimetre over on the last */
export function boxWidths(W, n) { const w = Math.floor(W / n); return Array.from({ length: n }, (_, i) => (i < n - 1 ? w : W - w * (n - 1))); }

/** c = { doors: 2 | 3, opening: 'Inset' | 'Overlay', maker, H, W, D } */
export function buildSliding(c) {
  const n = c.doors, t = WARD_RULES.board.carcass, H = c.H, D = c.D, W = c.W, ws = boxWidths(W, n), R = { ...WARD_RULES, widths: { ...WARD_RULES.widths, shutter: { ...WARD_RULES.widths.shutter, O: [SLIDE.box.min, SLIDE.box.max] } }, open: { ...WARD_RULES.open, widths: [SLIDE.box.min, SLIDE.box.max] } };
  const boxes = []; let x = 0;
  for (let i = 0; i < n; i++) { const u = buildUnit(OPEN, { ...cfgOf({ W: ws[i], H, D, opening: 'None', maker: c.maker }), sliding: true }, R); u.sliding = true; boxes.push({ u, x, w: ws[i] }); x += ws[i]; }
  const notes = [], tracks = [], doors = [];
  // ---- the boxes bolted together: connectors through the two sides that meet
  for (let i = 0; i + 1 < n; i++) {
    const a = boxes[i].u, b = boxes[i + 1].u, C = SLIDE.connector;
    for (const v of [C.fromEdge, H - C.fromEdge]) for (const uu of [C.fromEdge, D - C.fromEdge]) {
      a.side.R.holes.push({ purpose: 'box connector', u: uu, v, dia: C.dia, depth: t, through: true });
      b.side.L.holes.push({ purpose: 'box connector', u: uu, v, dia: C.dia, depth: t, through: true });
    }
  }
  // ---- the tracks: top and bottom, two lanes, across the opening
  const T = SLIDE.track, inset = c.opening === 'Inset', x0 = inset ? t : 0, x1 = inset ? W - t : W;
  const zFront = inset ? D - T.inset : D + T.inset + T.lanes * T.lane, zBack = zFront - T.lanes * T.lane;
  const lane = (k) => ({ z0: r1(zFront - (k + 1) * T.lane + (T.lane - SLIDE.door.t) / 2), z1: r1(zFront - k * T.lane - (T.lane - SLIDE.door.t) / 2) }); // k 0 the front lane
  if (inset) {
    tracks.push({ id: 'trackTop', role: 'track', name: 'Top track (2 lanes)', box: [x0, H - t - T.top, zBack, x1, H - t, zFront], len: r1(x1 - x0) });
    tracks.push({ id: 'trackBottom', role: 'track', name: 'Bottom track (2 lanes)', box: [x0, t, zBack, x1, t + SLIDE.inset.bottom, zFront], len: r1(x1 - x0) });
  } else {
    tracks.push({ id: 'trackTop', role: 'track', name: 'Top track (2 lanes, on the top front edge)', box: [0, H, D - 40, W, H + T.top + 20, zFront], len: W });
    tracks.push({ id: 'trackBottom', role: 'track', name: 'Bottom guide (on the plinth)', box: [0, -SLIDE.overlay.below - 8, D, W, -SLIDE.overlay.below, zFront], len: W });
  }
  // the track screws: into each box's top (and bottom, inset), every 300 along it, from 50 in from the box's ends
  for (const b of boxes) {
    const xs = []; for (let xx = T.fromEnd; xx <= b.w - T.fromEnd + 0.01; xx += T.every) xs.push(xx); if (b.w - T.fromEnd - xs.at(-1) > 60) xs.push(b.w - T.fromEnd);
    const zc = r1((Math.min(zFront, D) + Math.max(zBack, D - 40)) / 2);
    for (const xx of xs) {
      b.u.holes.push({ part: 'top', purpose: 'track screw', at: [r1(xx), inset ? H - t : H, inset ? zc : D - 20], n: [0, inset ? -1 : 1, 0], dia: T.dia, depth: T.depth });
      if (inset) b.u.holes.push({ part: 'bottom', purpose: 'track screw', at: [r1(xx), t, zc], n: [0, 1, 0], dia: T.dia, depth: T.depth });
    }
  }
  // ---- the doors (Nucleus): inset inside the outer sides, overlay in front; outer doors in the front lane, a middle
  // one (3 doors) or the left one (2) behind
  const IW = W - 2 * t, add = (k, name, xa, w, y0, h, ln, travel) => doors.push({ id: `f${k + 1}`, kind: 'slide', name, x0: r1(xa), w: r1(w), y0: r1(y0), h: r1(h), lane: ln, z0: lane(ln).z0, travel: r1(travel) });
  if (inset) {
    const h = H - 2 * t - SLIDE.inset.trackGap, y0 = t + SLIDE.inset.bottom, o = SLIDE.inset.overlap;
    if (n === 2) { const w = IW / 2 + o / 2; add(0, 'Left door', t, w, y0, h, 1, 0); add(1, 'Right door', W / 2 - o / 2, w, y0, h, 0, -(w - o)); }
    else { const w = IW / 3 + o / 2, wm = IW / 3 + o; add(0, 'Left door', t, w, y0, h, 0, 0); add(1, 'Middle door', t + IW / 3 - o / 2, wm, y0, h, 1, 0); add(2, 'Right door', W - t - w, w, y0, h, 0, -(w - o)); }
  } else {
    const m = SLIDE.overlay.more[n], h = H + SLIDE.overlay.below, y0 = -SLIDE.overlay.below;
    if (n === 2) { const w = W / 2 + m; add(0, 'Left door', 0, w, y0, h, 1, 0); add(1, 'Right door', W / 2 - m, w, y0, h, 0, -(w - 2 * m)); }
    else { const w = W / 3 + m; add(0, 'Left door', 0, w, y0, h, 0, 0); add(1, 'Middle door', W / 3 - m, w, y0, h, 1, 0); add(2, 'Right door', 2 * W / 3 - m, w, y0, h, 0, -(w - 2 * m)); }
  }
  const first = boxes[0].u;
  const behind = r1((inset ? zBack : D) - (first.parts.find((p) => p.role === 'back')?.box[5] ?? t));
  for (const b of boxes) b.u.frontClear = r1(D - (inset ? zBack : D) + 2); // what the internals keep clear at the front
  return { kind: 'sliding', doors: n, opening: c.opening, maker: c.maker, W, H, D, t, boxes, tracks, slides: doors, lanes: { front: zFront, back: zBack }, behind, notes };
}

/** to draw: each box at its place, the doors and tracks with the first (their x from the wardrobe's left edge) */
export function drawList(s, boxModels = s.boxes.map((b) => b.u)) {
  return boxModels.map((m, i) => ({ m: i ? m : { ...m, parts: [...m.parts, ...s.tracks], fronts: [...m.fronts, ...s.slides] }, x: s.boxes[i].x, y: 0, z: 0 }));
}

/** the sliding wardrobe as one unit, for a reader that draws a box unit (SpaceCraft's engine/v3-units.mjs drawn()): every
 *  box's parts at its place across the wardrobe, the tracks, and the doors as its fronts (each in its own lane, kind
 *  'slide'). Read only: V3's own checks and page keep using the boxes. */
export function flatSliding(s) {
  const shift = (b, dx) => [b[0] + dx, b[1], b[2], b[3] + dx, b[4], b[5]];
  const first = s.boxes[0].u;
  const parts = [
    ...s.boxes.flatMap((b, i) => b.u.parts.map((p) => ({ ...p, id: `b${i + 1}.${p.id ?? p.name}`, name: `${p.name} (box ${i + 1})`, box: shift(p.box, b.x) }))),
    ...s.tracks.map((t) => ({ ...t, role: 'fitting' })),
  ];
  const fronts = s.slides.map((d) => ({ ...d, kind: 'slide', handle: null }));
  return { kind: 'unit', sliding: true, W: s.W, H: s.H, D: s.D, t: s.t, tf: first.tf, plinth: first.plinth, legs: [], wardrobe: true,
    parts, fronts, channels: [], gprofiles: [], baskets: [], doors: [], doorCount: s.doors, opening: s.opening, maker: s.maker };
}
