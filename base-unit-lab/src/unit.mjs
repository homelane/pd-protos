// Base Unit Lab: the standard kitchen base unit, built for one configuration from the rulebook (src/rules.mjs). One box
// (two 16 mm sides, a bottom, two flat top rails, a 6 mm back in a groove) and the fronts homes chose on it, each as
// Nucleus draws it (.data/catalogue.json). Out comes every panel, every hole and cut, every fitting, and each side panel's
// drilling as a key that two configurations share only when the panel is the same.
// Coordinates, in mm: x from the left outside face to the right (0 to W), y up from the box's bottom edge (0 to H), z from
// the back edge to the front edge (0 to D). On a side panel, a hole is at u (from the front edge) and v (up from the
// bottom edge), on its inner face. Pure: no files, no DOM; the page imports it as it is.
import { RULES, hingesFor } from './rules.mjs';
import { evalFormula } from './formula.mjs';

export const OPENINGS = ['Handle', 'G-profile', 'Gola'];
export const DRILLINGS = {
  order: 'As each unit needs it',
  both: 'Hinge plates on both sides',
  line: 'Line-bored on the 32 mm grid',
};
const r1 = (x) => Math.round(x * 10) / 10;

/** the connector and dowel places along a joint from a to b (mm along the side's depth, from the front edge) */
export function jointPlaces(a, b, R = RULES) {
  const J = R.joint, len = b - a;
  // a narrow rail (100 mm) takes one connector and one dowel, 32 apart, centred: two sets would overlap
  if (len < 2 * (J.fromEnd + J.dowelStep) + 10) { const at = a + (len - J.dowelStep) / 2; return [{ at, dowel: at + J.dowelStep }]; }
  const out = [{ at: a + J.fromEnd, dowel: a + J.fromEnd + J.dowelStep }, { at: b - J.fromEnd, dowel: b - J.fromEnd - J.dowelStep }];
  if (len > J.extraOver) out.push({ at: (a + b) / 2, dowel: (a + b) / 2 + J.dowelStep });
  return out;
}

/** hinge centres up a door, from its bottom edge */
export function hingeCentres(h, n, R = RULES) {
  const e = Math.max(R.hinge.minFromEnd, Math.min(R.hinge.fromEnds, (h - 120) / 2));
  return n === 1 ? [h / 2] : Array.from({ length: n }, (_, i) => e + (i * (h - 2 * e)) / (n - 1));
}

/** a drawer box's side height for a front this tall */
export function boxSide(h, R = RULES) {
  const room = h - R.drawerBox.above - R.drawerBox.topClear;
  return [...R.drawerBox.sides].reverse().find((s) => s <= room) ?? R.drawerBox.sides[0];
}

/** the fronts of a layout as opened one way, at width W and height H: each with its kind, place, size and hinge side,
 *  from Nucleus's formulas */
export function frontsOf(layout, opening, W, hand = 'L', R = RULES, H = R.box.H, D = R.box.D) {
  const o = layout.openings[opening] ?? layout.openings[Object.keys(layout.openings)[0]];
  const v = { W, H, D, T: 18, F: 100, S: 0 }, ev = (f) => (String(f ?? '').trim() === '' ? 0 : r1(evalFormula(f, v)));
  const fs = o.fronts.filter((f) => f.kind !== 'fixed').map((f, i) => ({ id: `f${i + 1}`, kind: f.kind, name: f.name, x0: ev(f.x), w: ev(f.w), y0: ev(f.z), h: ev(f.h) }));
  // doors side by side hinge on the outside; a door alone across the box hinges on the side chosen
  for (const f of fs.filter((x) => x.kind === 'door')) {
    const pair = fs.filter((x) => x.kind === 'door' && Math.abs(x.y0 - f.y0) < 1 && x !== f);
    f.hinge = pair.length ? (f.x0 < pair[0].x0 ? 'L' : 'R') : hand;
  }
  return fs.sort((a, b) => b.y0 - a.y0 || a.x0 - b.x0);
}

/**
 * The unit for one configuration.
 * @param layout  a layout from .data/catalogue.json (its fronts per opening)
 * @param cfg     { W, H, D, opening, runner, hand, inside: none|fixed|pins, drilling: order|both|line, golaNotch, railBack, mirror, carcass, back, origin }
 */
export function buildUnit(layout, cfg = {}, R = RULES) {
  const H = cfg.H ?? R.box.H, D = cfg.D ?? R.box.D, W = cfg.W ?? R.box.W, t = cfg.carcass ?? R.board.carcass, tb = cfg.back ?? R.board.back, tf = R.board.front;
  const opening = layout.openings[cfg.opening] ? cfg.opening : Object.keys(layout.openings)[0];
  const sys = R.runner.systems[cfg.runner] ? cfg.runner : 'doublewall', S = R.runner.systems[sys];
  const drilling = cfg.drilling ?? 'order', G = R.back.groove, S32 = R.system32;
  const fronts = frontsOf(layout, opening, W, cfg.hand ?? 'L', R, H, D);
  const doors = fronts.filter((f) => f.kind === 'door'), drawers = fronts.filter((f) => f.kind === 'drawer');
  const notes = [];
  const IW = W - 2 * t; // inside width
  const parts = [];
  const holes = []; // { part, purpose, at: [x,y,z], n: [nx,ny,nz], dia, depth }
  const side = { L: { holes: [], notches: [] }, R: { holes: [], notches: [] } };
  const sideHole = (s, purpose, u, v, dia, depth) => side[s].holes.push({ purpose, u: r1(u), v: r1(v), dia, depth });

  // ---------- Gola channels and the notches they need in the sides
  const channels = [];
  if (opening === 'Gola') {
    channels.push({ kind: 'L', y0: H - R.gola.top.h, y1: H, depth: R.gola.top.depth });
    const byY = [...fronts].sort((a, b) => a.y0 - b.y0);
    for (let i = 0; i + 1 < byY.length; i++) {
      const lo = byY[i], hi = byY.slice(i + 1).find((f) => f.y0 > lo.y0 + 1 && f.x0 < lo.x0 + lo.w && lo.x0 < f.x0 + f.w);
      if (!hi) continue;
      const gap = hi.y0 - (lo.y0 + lo.h);
      if (gap >= R.gola.mid.minGap && !channels.some((c) => Math.abs(c.y0 - (lo.y0 + lo.h)) < 1)) channels.push({ kind: 'C', y0: lo.y0 + lo.h, y1: hi.y0, depth: R.gola.mid.depth });
    }
    if (cfg.golaNotch ?? R.gola.notch) for (const c of channels) for (const s of ['L', 'R']) side[s].notches.push({ v0: r1(c.y0), v1: r1(c.y1), depth: c.depth });
  }
  // the front rail sits back by the Gola channel's depth in a Gola box (as Nucleus builds it); railBack sets it for every box
  const golaBack = cfg.railBack ?? (opening === 'Gola' ? R.gola.top.depth : 0);

  // ---------- the box's panels
  parts.push({ id: 'sideL', role: 'side', name: 'Side panel, left', board: t, box: [0, 0, 0, t, H, D], hand: 'L' });
  parts.push({ id: 'sideR', role: 'side', name: 'Side panel, right', board: t, box: [W - t, 0, 0, W, H, D], hand: 'R' });
  parts.push({ id: 'bottom', role: 'bottom', name: 'Bottom', board: t, box: [t, 0, 0, W - t, t, D], groove: { z0: G.fromRear, z1: G.fromRear + G.width, depth: G.depth } });
  const railF = [D - golaBack - R.rails.depth, D - golaBack];
  parts.push({ id: 'railF', role: 'rail', name: 'Top rail, front', board: t, box: [t, H - t, railF[0], W - t, H, railF[1]] });
  parts.push({ id: 'railR', role: 'rail', name: 'Top rail, rear', board: t, box: [t, H - t, 0, W - t, H, R.rails.depth] });
  const bx0 = t - G.depth + R.back.play, bz0 = G.fromRear + (G.width - tb) / 2;
  parts.push({ id: 'back', role: 'back', name: 'Back', board: tb, box: [bx0, t - G.depth + R.back.play, bz0, W - bx0, H - t, bz0 + tb] });

  // ---------- joints: each horizontal panel into both sides (bolt and dowel in the side's face; cam, bolt passage and dowel in the panel)
  const joint = (partId, y, zFront, zBack, places = null) => {
    // along the side's depth from the front edge: zFront is the panel's front edge, zBack its back edge
    const u0 = D - zFront, u1 = D - zBack;
    for (const { at, dowel } of places ?? jointPlaces(u0, u1, R)) for (const s of ['L', 'R']) {
      sideHole(s, 'joint bolt', at, y, R.joint.bolt.dia, R.joint.bolt.depth);
      sideHole(s, 'dowel', dowel, y, R.joint.dowelFace.dia, R.joint.dowelFace.depth);
      const xe = s === 'L' ? t : W - t, dir = s === 'L' ? 1 : -1;
      const top = parts.find((p) => p.id === partId).box[4];
      holes.push({ part: partId, purpose: 'joint cam', at: [xe + dir * R.joint.cam.fromEdge, top, D - at], n: [0, 1, 0], dia: R.joint.cam.dia, depth: R.joint.cam.depth });
      holes.push({ part: partId, purpose: 'joint bolt', at: [xe, y, D - at], n: [-dir, 0, 0], dia: R.joint.boltEdge.dia, depth: R.joint.boltEdge.depth });
      holes.push({ part: partId, purpose: 'dowel', at: [xe, y, D - dowel], n: [-dir, 0, 0], dia: R.joint.dowelEdge.dia, depth: R.joint.dowelEdge.depth });
    }
  };
  // mirror: the bottom's joints at the rails' places, so the side reads the same turned top to bottom
  joint('bottom', t / 2, D, 0, cfg.mirror ? [...jointPlaces(D - railF[1], D - railF[0], R), ...jointPlaces(D - R.rails.depth, D, R)] : null);
  joint('railF', H - t / 2, railF[1], railF[0]);
  joint('railR', H - t / 2, R.rails.depth, 0);

  // ---------- inside a shutter unit
  const doorZone = doors.length ? [Math.min(...doors.map((d) => d.y0)), Math.max(...doors.map((d) => d.y0 + d.h))] : null;
  if (doorZone && cfg.inside === 'fixed') {
    const y = Math.round(doorZone[0] + (doorZone[1] - doorZone[0]) * R.shelf.fixedAt - t / 2), zBack = G.fromRear + G.width + 2;
    parts.push({ id: 'shelf', role: 'shelf', name: 'Fixed shelf', board: t, box: [t, y, zBack, W - t, y + t, D - 20] });
    joint('shelf', y + t / 2, D - 20, zBack);
  }

  // ---------- what the fronts need on the side panels: hinge plates and runner rows (wanted heights, before any grid)
  const needs = []; // { what, purpose, side, v, us: [u...] }
  for (const d of doors) {
    const n = hingesFor(d.h, d.w, R), hc = hingeCentres(d.h, n, R);
    d.hinges = hc.map((c) => r1(d.y0 + c));
    const sides = drilling === 'order' ? [d.hinge] : ['L', 'R'];
    for (const s of sides) for (const v of d.hinges) needs.push({ what: `${d.name}, hinge at ${Math.round(v)}`, purpose: 'hinge plate', side: s, v, us: [R.hinge.plate.fromFront], pair: R.hinge.plate.spacing, door: d.id });
  }
  for (const d of drawers) {
    const side_ = boxSide(d.h, R), bottom = d.y0 + R.drawerBox.above;
    d.box = { y0: r1(bottom), h: side_ };
    const v = S.row === 'box' ? bottom + side_ / 2 : d.y0 + S.above;
    d.row = r1(v);
    for (const s of ['L', 'R']) needs.push({ what: `${d.name}, runner`, purpose: 'runner', side: s, v, us: R.runner.holes.filter((u) => u <= R.runner.length), drawer: d.id });
  }
  if (doorZone && cfg.inside === 'pins') {
    for (let v = doorZone[0] + R.shelf.pinsFrom; v <= doorZone[1] - R.shelf.pinsTo; v += S32.pitch) for (const s of ['L', 'R']) needs.push({ what: 'shelf pins', purpose: 'shelf pin', side: s, v, us: [R.shelf.pinRows[0], D - R.shelf.pinRows[1]] });
  }

  // ---------- the drilling: as needed, or the 32 mm grid on every side with each need taken to its nearest grid line
  const shifts = [];
  if (drilling === 'line') {
    const lo = t + S32.clear, hi = H - t - S32.clear;
    // mirror: a grid that reads the same turned top to bottom (as far from the top as from the bottom)
    const o = cfg.mirror ? (H - S32.pitch * Math.floor((H - 2 * lo) / S32.pitch)) / 2 : cfg.origin ?? gridOrigin([layout], cfg, R);
    const grid = []; for (let v = o; v <= hi; v += S32.pitch) if (v >= lo && !side.L.notches.some((n) => v > n.v0 - 12 && v < n.v1 + 12)) grid.push(v);
    for (const s of ['L', 'R']) for (const u of [...S32.rows, D - S32.rearRow]) for (const v of grid) sideHole(s, 'line bore', u, v, S32.dia, S32.depth);
    const near = (v) => grid.reduce((p, q) => (Math.abs(q - v) < Math.abs(p - v) ? q : p), grid[0]);
    // runners, bottom to top: each on the nearest grid line where its box clears the bottom panel, the box below, the box
    // above, the top rail and any Gola channel; one side height lower when no line fits at its own
    const ds = [...drawers].sort((a, b) => a.y0 - b.y0);
    let floor = t;
    ds.forEach((d, i) => {
      const wanted = d.row, want0 = d.box.y0, next = ds[i + 1];
      const lo2 = Math.max(floor, ...channels.filter((c) => c.y1 <= want0 + 1).map((c) => c.y1 + 3));
      const hi2 = Math.min(next ? next.box.y0 - 3 : H - t - 3, ...channels.filter((c) => c.y0 >= want0).map((c) => c.y0 - 3));
      let pick = null;
      for (const sideH of [...R.drawerBox.sides].reverse().filter((x) => x <= d.box.h)) {
        const k = S.row === 'box' ? sideH / 2 : S.above - R.drawerBox.above;
        const fits = grid.filter((g) => g - k >= lo2 - 0.01 && g - k + sideH <= hi2 + 0.01).sort((a, b) => Math.abs(a - wanted) - Math.abs(b - wanted));
        if (fits.length) { pick = { g: fits[0], k, sideH }; break; }
      }
      if (!pick) { d.fit = false; d.shift = 0; shifts.push({ what: `${d.name}, runner`, purpose: 'runner', wanted, at: null, shift: null, fit: false }); floor = d.box.y0 + d.box.h + 3; return; }
      const shift = r1(pick.g - wanted);
      d.lower = pick.sideH < d.box.h ? d.box.h : null;
      d.row = pick.g; d.shift = shift; d.box = { y0: r1(pick.g - pick.k), h: pick.sideH }; d.fit = true;
      shifts.push({ what: `${d.name}, runner`, purpose: 'runner', wanted, at: pick.g, shift, lower: d.lower });
      floor = d.box.y0 + d.box.h + 3;
    });
    // hinge plates: the nearest grid line (the door's cup is drilled to suit); shelf pins sit on the grid already
    const seen = new Set();
    for (const nd of needs.filter((x) => x.purpose === 'hinge plate')) {
      const at = near(nd.v - nd.pair / 2), shift = r1(at - (nd.v - nd.pair / 2));
      const k = `${nd.what}|${nd.side}`; if (seen.has(k)) continue; seen.add(k);
      const d = doors.find((x) => x.id === nd.door);
      if (nd.side === d.hinge) { shifts.push({ what: nd.what, purpose: nd.purpose, wanted: r1(nd.v - nd.pair / 2), at, shift }); const i = d.hinges.indexOf(nd.v); if (i >= 0) d.hinges[i] = r1(nd.v + shift); }
    }
  } else {
    for (const nd of needs) for (const u of nd.us) {
      if (nd.purpose === 'hinge plate') { sideHole(nd.side, 'hinge plate', u, nd.v - nd.pair / 2, R.hinge.plate.dia, R.hinge.plate.depth); sideHole(nd.side, 'hinge plate', u, nd.v + nd.pair / 2, R.hinge.plate.dia, R.hinge.plate.depth); }
      else sideHole(nd.side, nd.purpose, u, nd.v, nd.purpose === 'runner' ? R.runner.dia : S32.dia, nd.purpose === 'runner' ? R.runner.depth : S32.depth);
    }
  }

  // ---------- the fronts' own holes: hinge cups, handle holes
  for (const d of doors) for (const v of d.hinges) {
    const xe = d.hinge === 'L' ? d.x0 + R.hinge.cupFromEdge : d.x0 + d.w - R.hinge.cupFromEdge;
    holes.push({ part: d.id, purpose: 'hinge cup', at: [xe, v, D], n: [0, 0, -1], dia: R.hinge.cupDia, depth: R.hinge.cupDepth });
  }
  if (opening === 'Handle') for (const f of fronts) {
    const y = f.y0 + f.h - R.handle.fromTop, c = R.handle.centres;
    const xs = f.kind === 'drawer' ? [f.x0 + f.w / 2 - c / 2, f.x0 + f.w / 2 + c / 2] : null;
    if (xs) for (const x of xs) holes.push({ part: f.id, purpose: 'handle', at: [x, y, D + tf], n: [0, 0, 1], dia: R.handle.dia, depth: tf });
    else { const x = f.hinge === 'L' ? f.x0 + f.w - R.handle.fromEdge : f.x0 + R.handle.fromEdge; for (const yy of [y, y - c]) holes.push({ part: f.id, purpose: 'handle', at: [x, yy, D + tf], n: [0, 0, 1], dia: R.handle.dia, depth: tf }); f.handle = { x, y0: y - c, y1: y }; }
    if (xs) f.handle = { x0: xs[0], x1: xs[1], y };
  }
  const gprofiles = opening === 'G-profile' ? fronts.map((f) => { const above = fronts.filter((g) => g.y0 > f.y0 + f.h - 1 && g.x0 < f.x0 + f.w && f.x0 < g.x0 + g.w).sort((a, b) => a.y0 - b.y0)[0]; const top = Math.min(f.y0 + f.h + R.gprofile.h, above ? above.y0 - 2 : H); return { front: f.id, x0: f.x0, w: f.w, y0: f.y0 + f.h, y1: top }; }) : [];
  if (drilling === 'order' && doors.length === 1 && doors[0].w >= IW - 4) notes.push(`A door alone across the box: its hinge plates go on the ${doors[0].hinge === 'L' ? 'left' : 'right'} side only.`);

  // ---------- each side panel as a part: its drilling, its cuts, and keys to compare it with every other
  for (const s of ['L', 'R']) {
    const sd = side[s], seen = new Set();
    // a hole asked for twice (two doors' plates on one side) is drilled once
    sd.holes = sd.holes.filter((h) => { const k = `${h.purpose}:${h.u}:${h.v}`; if (seen.has(k)) return false; seen.add(k); return true; });
    sd.holes.sort((a, b) => a.v - b.v || a.u - b.u || a.purpose.localeCompare(b.purpose));
    sd.groove = { u0: r1(D - G.fromRear - G.width), u1: r1(D - G.fromRear), depth: G.depth };
    // the panel as a part: read as it sits on the left. A board is drilled on one face and banded on its front edge, so it
    // serves the right side only turned top to bottom; a right side is the part its turned reading gives
    sd.key = sideKey(sd, false, H);
    sd.turned = sideKey(sd, true, H);
    sd.part = s === 'L' ? sd.key : sd.turned;
    sd.drill = drillKey(sd.holes, false, H);
    sd.drillPart = s === 'L' ? sd.drill : drillKey(sd.holes, true, H);
    sd.cut = cutKey(sd, false, H);
    sd.cutPart = s === 'L' ? sd.cut : cutKey(sd, true, H);
    sd.symmetric = sd.key === sd.turned;
  }
  return { layout: layout.key, label: layout.label, opening, runner: sys, drilling, W, H, D, t, tb, tf, IW, parts, fronts, doors, drawers, channels, gprofiles, holes, side, shifts, needs, notes, legs: legsOf(W, D, R), golaBack };
}

const holeStr = (h, turn, H) => `${h.purpose[0]}${h.purpose.split(' ')[1]?.[0] ?? ''}:${h.u}:${turn ? r1(H - h.v) : h.v}:${h.dia}`;
/** a side's drilling as a key (turned: as it reads turned top to bottom) */
export const drillKey = (hs, turn, H) => hs.map((h) => holeStr(h, turn, H)).sort().join('|');
export const cutKey = (sd, turn, H) => `${sd.notches.map((n) => `n${n.depth}:${turn ? r1(H - n.v1) : n.v0}-${turn ? r1(H - n.v0) : n.v1}`).sort().join(',')}/g${sd.groove.u0}-${sd.groove.u1}x${sd.groove.depth}`;
export const sideKey = (sd, turn, H) => `${drillKey(sd.holes, turn, H)}#${cutKey(sd, turn, H)}`;

function legsOf(W, D, R) {
  const i = R.box.legInset;
  return [[i, i], [W - i, i], [i, D - i], [W - i, D - i]].map(([x, z]) => ({ x, z, h: R.box.legs }));
}

/** the grid's first line (mm up from the bottom edge, 0 to 31) that puts the most wanted holes on a grid line, then the
 *  smallest total shift, across these layouts as configured */
export function gridOrigin(layouts, cfg = {}, R = RULES, weight = () => 1) {
  const wants = [];
  for (const L of layouts) for (const op of Object.keys(L.openings)) {
    const u = buildUnit(L, { ...cfg, opening: op, drilling: 'order' }, R), w = weight(L, op);
    const seen = new Set();
    for (const nd of u.needs) { const v = nd.purpose === 'hinge plate' ? nd.v - nd.pair / 2 : nd.v; if (seen.has(v)) continue; seen.add(v); wants.push({ v, w }); }
  }
  let best = null;
  for (let o = 0; o < R.system32.pitch; o += 0.5) {
    let on = 0, total = 0;
    for (const { v, w } of wants) { const off = 16 - Math.abs(((v - o) % 32 + 48) % 32 - 16); total += off * w; if (off < 0.6) on += w; }
    if (!best || on > best.on || (on === best.on && total < best.total)) best = { o, on, total };
  }
  // the first grid line at or above the clearance over the bottom joint
  const lo = (cfg.carcass ?? R.board.carcass) + R.system32.clear;
  return best ? best.o + Math.ceil((lo - best.o) / R.system32.pitch) * R.system32.pitch : lo;
}
