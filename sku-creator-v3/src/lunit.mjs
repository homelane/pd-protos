// SKU Creator V3, loop K6: one kitchen base L corner unit (Nucleus BLC2S), built from its rulebook
// (src/rules/kitchen-lcorner.mjs) and the base box's (src/rules/kitchen-base.mjs): two end panels, an L-shaped bottom and
// top, two backs, a folding door of two leaves on the open corner, and inside either an L-shaped adjustable shelf or
// Hettich's Cargo three-quarter carousel. Each panel drilled only for what is fixed to it, every side-panel hole on the
// 32 mm grid as in K1 and K2.
// Coordinates, mm: x from the left wall (0 to W), y up (0 to H), z from the back wall forward (0 to W); the walls meet at
// x = 0, z = 0 (see the rulebook). Pure: the page and the loop import it as it is.
import { RULES, hingesFor } from './rules/kitchen-base.mjs';
import { LRULES } from './rules/kitchen-lcorner.mjs';
import { MAKERS } from './makers.mjs';
import { WALL } from './rules/kitchen-wall.mjs';
import { jointPlaces, hingeCentres, gridLines, hingesAsked } from './unit.mjs';

const r1 = (x) => Math.round(x * 10) / 10;

/** a hinge's centre with its plate's two holes on grid lines (16 mm either side of the centre) */
const onGrid = (v, lines) => { const pairs = lines.slice(0, -1).filter((g, i) => Math.abs(lines[i + 1] - g - 32) < 0.01).map((g) => g + 16); return pairs.reduce((p, q) => (Math.abs(q - v) < Math.abs(p - v) ? q : p)); };

/** cfg: { W, H, opening: 'Handle' | 'G-profile', maker, shelves, fitting: null | 'carousel' } */
export function buildLUnit(cfg, R = RULES, L = LRULES) {
  const W = Math.round(Number(cfg.W)), H = Number(cfg.H ?? R.box.H), D = L.D, t = R.board.carcass, tb = R.board.back, tf = R.board.front;
  const maker = MAKERS[cfg.maker] ? cfg.maker : 'hettich', opening = cfg.opening === 'G-profile' ? 'G-profile' : 'Handle';
  const lines = gridLines(H, R), parts = [], holes = [], notes = [];
  const fitting = cfg.fitting === 'carousel' && !cfg.wall ? 'carousel' : null;
  // loop K10: the same L hung on the wall: no legs, two hangers, the G-profile under the leaves, the handle low
  const wall = !!cfg.wall;

  // ---- the carcass: end panels full height, the bottom and top between them and the backs
  const footprint = (inset = 0, front = 0) => [[tb + inset, tb + inset], [W - t - inset, tb + inset], [W - t - inset, D - front], [D - front, D - front], [D - front, W - t - inset], [tb + inset, W - t - inset]];
  parts.push({ id: 'sideA', role: 'end', name: 'end panel, back arm', box: [W - t, 0, 0, W, H, D], size: [H, D, t] });
  parts.push({ id: 'sideB', role: 'end', name: 'end panel, side arm', box: [0, 0, W - t, D, H, W], size: [H, D, t] });
  parts.push({ id: 'backA', role: 'back', name: 'back, back arm', box: [0, 0, 0, W - t, H, tb], size: [H, W - t, tb] });
  parts.push({ id: 'backB', role: 'back', name: 'back, side arm', box: [0, 0, tb, tb, H, W - t], size: [H, W - t - tb, tb] });
  const lBoard = (id, name, y0, poly) => parts.push({ id, role: 'L', name, poly, y0, y1: y0 + t, size: [r1(W - t - tb), r1(W - t - tb), t], cut: `L, ${r1(D - tb)} mm arms` });
  lBoard('bottom', 'bottom (L)', 0, footprint());
  lBoard('top', 'top (L)', H - t, footprint());

  // ---- joints: each end panel to the bottom and the top (and a fixed shelf's), cam in the board, bolt and dowel in the
  // panel (base box's places)
  const joint = (board, y, up) => {
    const yb = y + (up * -t) / 2;
    for (const p of jointPlaces(0, D - tb, R)) {
      const u = p.at, ud = p.dowel; // from the front edge
      holes.push({ part: 'sideA', purpose: 'joint bolt', at: [W - t, y, D - u], n: [-1, 0, 0], dia: R.joint.bolt.dia, depth: R.joint.bolt.depth, side: 'A', u, v: y });
      holes.push({ part: 'sideA', purpose: 'dowel', at: [W - t, y, D - ud], n: [-1, 0, 0], dia: R.joint.dowelFace.dia, depth: R.joint.dowelFace.depth, side: 'A', u: ud, v: y });
      holes.push({ part: board, purpose: 'joint cam', at: [W - t - R.joint.cam.fromEdge, yb, D - u], n: [0, up, 0], dia: R.joint.cam.dia, depth: R.joint.cam.depth, of: 'A' });
      holes.push({ part: 'sideB', purpose: 'joint bolt', at: [D - u, y, W - t], n: [0, 0, -1], dia: R.joint.bolt.dia, depth: R.joint.bolt.depth, side: 'B', u, v: y });
      holes.push({ part: 'sideB', purpose: 'dowel', at: [D - ud, y, W - t], n: [0, 0, -1], dia: R.joint.dowelFace.dia, depth: R.joint.dowelFace.depth, side: 'B', u: ud, v: y });
      holes.push({ part: board, purpose: 'joint cam', at: [D - u, yb, W - t - R.joint.cam.fromEdge], n: [0, up, 0], dia: R.joint.cam.dia, depth: R.joint.cam.depth, of: 'B' });
    }
  };
  joint('bottom', t / 2, 1); joint('top', H - t / 2, -1);

  // ---- the folding door: leaf A over the back arm's open face, hung on end panel A; leaf B over the side arm's, hung on A
  const g = opening === 'G-profile' ? R.gprofile.h : 0, rv = R.fronts.reveal, fy0 = wall ? rv + g : rv, fh = H - 2 * rv - g, E = L.door;
  const A = { id: 'f1', kind: 'door', leaf: 'A', plane: 'z', x0: D, w: r1(W - E.edge - D), y0: fy0, h: fh, hinge: 'R' };
  const Bz0 = D + tf + E.foldGap, B = { id: 'f2', kind: 'door', leaf: 'B', plane: 'x', z0: Bz0, w: r1(W - E.edge - Bz0), y0: fy0, h: fh, foldOn: 'f1' };
  const n = Math.max(hingesFor(fh, Math.max(A.w, B.w), R), hingesAsked(A), hingesAsked(B)); // loop FX: a heavy front's hinges
  A.hinges = hingeCentres(fh, n, R).map((v) => r1(onGrid(fy0 + v, lines)));
  B.hinges = A.hinges.slice(); // the fold hinges at the same heights as A's
  // loop FX (PD, 11 Dec 2026): an aluminium glass L corner is two doors, not a fold: leaf B hung on its own end panel
  // (B), closed after leaf A and opened before it, each on its own hinges
  const split = cfg.doors === 'split';
  if (split) { delete B.foldOn; B.hinge = 'B'; B.closes = 'second'; A.closes = 'first'; }
  for (const v of A.hinges) {
    holes.push({ part: 'f1', purpose: 'hinge cup', at: [W - E.edge - R.hinge.cupFromEdge, v, D], n: [0, 0, -1], dia: R.hinge.cupDia, depth: R.hinge.cupDepth });
    for (const dv of [-16, 16]) holes.push({ part: 'sideA', purpose: 'hinge plate', at: [W - t, v + dv, D - R.hinge.plate.fromFront], n: [-1, 0, 0], dia: R.hinge.plate.dia, depth: R.hinge.plate.depth, side: 'A', u: R.hinge.plate.fromFront, v: v + dv });
    if (split) {
      // leaf B's own hinge: its cup in B by its outer edge, its plate's two holes on end panel B's inside face
      holes.push({ part: 'f2', purpose: 'hinge cup', at: [D, v, W - E.edge - R.hinge.cupFromEdge], n: [-1, 0, 0], dia: R.hinge.cupDia, depth: R.hinge.cupDepth });
      for (const dv of [-16, 16]) holes.push({ part: 'sideB', purpose: 'hinge plate', at: [D - R.hinge.plate.fromFront, v + dv, W - t], n: [0, 0, -1], dia: R.hinge.plate.dia, depth: R.hinge.plate.depth, side: 'B', u: R.hinge.plate.fromFront, v: v + dv });
      continue;
    }
    // the fold hinge: its cup in leaf B near the fold, its plate's two screws on leaf A's back face beside the fold
    holes.push({ part: 'f2', purpose: 'fold hinge', at: [D, v, Bz0 + E.fold.cupFromFold], n: [-1, 0, 0], dia: R.hinge.cupDia, depth: R.hinge.cupDepth });
    for (const dv of [-16, 16]) holes.push({ part: 'f1', purpose: 'fold hinge', at: [D + tf + 20, v + dv, D], n: [0, 0, -1], dia: R.hinge.plate.dia, depth: R.hinge.plate.depth });
  }
  const fronts = [A, B], gprofiles = [];
  if (opening === 'G-profile') { if (wall) gprofiles.push({ front: 'f1', y0: rv, y1: fy0, under: true }, { front: 'f2', y0: rv, y1: fy0, under: true }); else gprofiles.push({ front: 'f1', y0: fy0 + fh, y1: H - rv }, { front: 'f2', y0: fy0 + fh, y1: H - rv }); }
  else {
    // the handle on leaf B near its free end: pulling it folds B onto A, then both swing open on A's hinges
    const hd = R.handle, y1 = wall ? r1(fy0 + WALL.handleFromBottom + hd.centres) : r1(fy0 + fh - hd.fromTop), z = r1(W - E.edge - hd.fromEdge);
    if (!split) {
      B.handle = { z, y0: r1(y1 - hd.centres), y1 };
      for (const y of [B.handle.y0, B.handle.y1]) holes.push({ part: 'f2', purpose: 'handle', at: [D + tf, y, z], n: [1, 0, 0], dia: hd.dia, depth: tf, through: true });
    } else {
      // two doors: each its own handle by the corner, where the doors meet
      const zB = r1(B.z0 + hd.fromEdge), xA = r1(A.x0 + hd.fromEdge);
      B.handle = { z: zB, y0: r1(y1 - hd.centres), y1 }; A.handle = { x: xA, y0: r1(y1 - hd.centres), y1 };
      for (const y of [B.handle.y0, B.handle.y1]) holes.push({ part: 'f2', purpose: 'handle', at: [D + tf, y, zB], n: [1, 0, 0], dia: hd.dia, depth: tf, through: true });
      for (const y of [A.handle.y0, A.handle.y1]) holes.push({ part: 'f1', purpose: 'handle', at: [xA, y, D + tf], n: [0, 0, 1], dia: hd.dia, depth: tf, through: true });
    }
  }

  // ---- inside: an L-shaped shelf (bare) or the carousel
  const shelves = [], C = L.carousel;
  let carousel = null, shelvesMax = 0;
  if (fitting) {
    const Rr = C.dia / 2, cx = tb + C.clear + Rr, cz = tb + C.clear + Rr;
    // the upper tray's fixed L shelf, its centre on the grid line nearest the middle; each tray on its bearing
    const mid = t + (H - 2 * t) / 2, g = lines.reduce((p, q) => (Math.abs(q - mid) < Math.abs(p - mid) ? q : p));
    parts.push({ id: 'cshelf', role: 'L', name: 'fixed shelf (L), the upper tray\'s', poly: footprint(1, L.shelves.setback), y0: r1(g - t / 2), y1: r1(g + t / 2), size: [r1(W - t - tb - 2), r1(W - t - tb - 2), t], cut: `L, ${r1(D - tb - L.shelves.setback - 1)} mm arms` });
    joint('cshelf', g, 1);
    const bases = [{ part: 'bottom', y: t }, { part: 'cshelf', y: r1(g + t / 2) }];
    const trays = bases.map((b) => r1(b.y + C.bearing));
    carousel = { name: C.name, article: C.article, dia: C.dia, cx, cz, trays, bases: bases.map((b) => b.y), shelfAt: g, rim: C.rim, bearing: C.bearing, assumed: C.assumed };
    for (const b of bases) for (const [dx, dz] of C.foot) holes.push({ part: b.part, purpose: 'carousel', at: [cx + dx, b.y, cz + dz], n: [0, 1, 0], dia: 4, depth: 12 });
    // how far a tray reaches past the shut fronts' line as it turns (it turns only with the door open)
    carousel.sweep = r1(Math.max(0, Rr * Math.SQRT1_2 + cx - D));
  } else {
    // the shelves as in a shutter unit (K1's rule, PD 10 Dec 2026: "if the corner or the L-shaped corner has shelves,
    // then we also need the shelves logic built in with the shutters"): 0 to 3, as many as the door zone holds, spread
    // evenly, each on pins on a grid line at least 120 mm from the one below, a line skipped where a pin would meet a
    // hinge plate's hole on end panel A, and pins one position (32 mm) above and below each shelf where they stay clear
    const SH = R.shelves, S32 = R.system32, zb = t, zt = H - t;
    const plates = holes.filter((h) => h.side && h.purpose === 'hinge plate').map((h) => h.v);
    const free = (g) => plates.every((v) => Math.abs(v - g) > 12);
    const place = (n) => {
      const out = []; let below = zb;
      for (let k = 1; k <= n; k++) {
        const want = zb + (k * (zt - zb)) / (n + 1) - SH.pinAbove;
        const g = lines.filter((v) => free(v) && v + SH.pinAbove >= below + SH.minGap - 0.01 && v + SH.pinAbove + t <= zt - SH.minGap / 2).sort((p, q) => Math.abs(p - want) - Math.abs(q - want))[0];
        if (g == null) return null;
        out.push({ g, want: want + SH.pinAbove }); below = g + SH.pinAbove + t;
      }
      return out;
    };
    for (let m = Math.min(SH.max, L.shelves.max); m >= 0; m--) if (place(m)) { shelvesMax = m; break; }
    const k = Math.max(0, Math.min(L.shelves.max, Number(cfg.shelves ?? L.shelves.usual)));
    const at = place(k) ?? [];
    if (k > shelvesMax) { notes.push(`${k} shelves asked; the door zone holds ${shelvesMax}`); for (let i = 1; i <= k; i++) shelves.push({ k: i, fit: false }); }
    const pinRows = [S32.firstRow, r1(D - tb - S32.rearRow)];
    at.forEach(({ g, want }, i) => {
      const y0 = r1(g + SH.pinAbove), prev = shelves.filter((x) => x.fit).at(-1), next = at[i + 1];
      const positions = [g, ...Array.from({ length: SH.adjust }, (_, j) => [g - (j + 1) * S32.pitch, g + (j + 1) * S32.pitch]).flat()].filter((v) =>
        v === g || (free(v) && v - 10 > zb && v + SH.pinAbove + t <= zt - 10 && (!prev || v > prev.y0 + t + 30) && (!next || v + SH.pinAbove + t < next.g - 30))).sort((p, q) => p - q);
      shelves.push({ k: i + 1, fit: true, y0, pin: g, positions, want: r1(want), shift: r1(y0 - want), poly: footprint(1, L.shelves.setback) });
      parts.push({ id: `shelf${i + 1}`, role: 'L', name: 'adjustable shelf (L)', poly: footprint(1, L.shelves.setback), y0, y1: y0 + t, size: [r1(W - t - tb - 2), r1(W - t - tb - 2), t], cut: `L, ${r1(D - tb - L.shelves.setback - 1)} mm arms` });
      for (const v of positions) for (const u of pinRows) {
        holes.push({ part: 'sideA', purpose: 'shelf pin', at: [W - t, v, D - u], n: [-1, 0, 0], dia: SH.pin.dia, depth: SH.pin.depth, side: 'A', u, v });
        holes.push({ part: 'sideB', purpose: 'shelf pin', at: [D - u, v, W - t], n: [0, 0, -1], dia: SH.pin.dia, depth: SH.pin.depth, side: 'B', u, v });
      }
    });
    if (at.length) notes.push('each shelf rests on 2 pins in each end panel; its inside corner on a cleat on the backs (assumed)');
  }

  if (wall) {
    // the hangers: one in each end panel's top rear corner, its screws on the grid line nearest 40 mm under the top
    const v = lines.reduce((p, q) => (Math.abs(q - (H - t - WALL.hanger.fromTop)) < Math.abs(p - (H - t - WALL.hanger.fromTop)) ? q : p));
    for (const sc of WALL.hanger.screws) {
      holes.push({ part: 'sideA', purpose: 'hanger screw', at: [W - t, v, sc], n: [-1, 0, 0], dia: WALL.hanger.dia, depth: WALL.hanger.depth, side: 'A', u: D - sc, v });
      holes.push({ part: 'sideB', purpose: 'hanger screw', at: [sc, v, W - t], n: [0, 0, -1], dia: WALL.hanger.dia, depth: WALL.hanger.depth, side: 'B', u: D - sc, v });
    }
  }
  const legs = wall ? [] : [[50, 50], [W - 50, 50], [W - 50, D - 50], [D - 50, D - 50], [D - 50, W - 50], [50, W - 50]].map(([x, z]) => ({ x, z, h: R.box.legs }));
  const sig = (s) => holes.filter((h) => h.side === s).map((h) => `${h.purpose}@${h.u},${h.v}`).sort().join(';');
  const side = { A: { part: `end ${H}x${D} ${sig('A')}`, holes: holes.filter((h) => h.side === 'A') }, B: { part: `end ${H}x${D} ${sig('B')}`, holes: holes.filter((h) => h.side === 'B') } };
  side.L = side.A; side.R = side.B; // the loop counts end panels as it counts side panels
  return {
    kind: 'L', layout: 'L', label: (fitting ? 'L corner, 2 shutters, carousel' : 'L corner, 2 shutters') + (split ? ', two doors' : ''), doorsKind: split ? 'split' : 'fold', opening, maker, makerName: MAKERS[maker].name,
    W, H, D: W, depth: D, t, tb, tf, parts, fronts, doors: fronts, drawers: [], gprofiles, holes, side, lines, shelves, shelvesMax,
    shelvesAsked: fitting ? 0 : Math.max(0, Math.min(L.shelves.max, Number(cfg.shelves ?? L.shelves.usual))), fitting, carousel, legs, notes, top: 'full',
    corner: null, wall, hangers: [], moving: fronts, baskets: [], basketsMax: 0, fitout: [], shifts: [], channels: [],
  };
}
