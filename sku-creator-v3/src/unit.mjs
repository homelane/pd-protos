// SKU Creator V3, loop K1: one standard kitchen base unit, built from the rulebook (src/rules/kitchen-base.mjs) and the
// kitchen's maker (src/makers.mjs). Started from the Base Unit Lab's builder (src/unit.mjs, 4 Dec 2026), with V3's rules:
//   - each side panel is drilled only for what is fixed to it (PD, 10 Dec 2026: "specific drill cuts based on the module
//     ... specific to that one drawer"): its joints, the runners of the drawers it carries, the plates of the doors hinged
//     on it, a fixed shelf's joint. No line boring. Every hole is placed on the 32 mm grid (from the bottom joint's
//     centre), so the same fitting lands in the same place on every unit;
//   - an open space under a drawer gets a fixed shelf under the drawer (PD, 10 Dec 2026), so the opening has a top;
//   - a shutter unit takes 0 to 3 adjustable shelves, and a two-shutter unit a centre partition where its width allows
//     (PD, 10 Dec 2026); a partition under a drawer stands on the bottom and holds up a fixed shelf under the drawer;
//   - the rows across its depth are the hinge plates' (37), the maker's runner holes and the rear row, so the holes are
//     set after the fittings are placed, by the maker, never stored with the module;
//   - the runner is the longest the maker makes that fits the box's inside depth; the drawer box is the maker's size;
//   - loop K2 (cfg.top 'full'): a full top in place of the rails, joined at the bottom's places; a bottle pull-out's rack on
//     runners; an open unit's shelves or wicker baskets; an open space over a drawer closed by a fixed shelf over it; the
//     blind corner's door, fillers and blind panel, and a corner fitting (Hettich's Magic Corner or CargoMan) on its holes.
// Coordinates, mm: x from the left outside face (0 to W), y up from the box's bottom edge (0 to H), z from the back edge to
// the front edge (0 to D). A side panel's hole is at u (from its front edge) and v (up from its bottom edge).
// Pure: no files, no DOM; the page and the checks import it as it is.
import { RULES, hingesFor, partitionAllowed } from './rules/kitchen-base.mjs';
import { LOFT } from './rules/loft.mjs';
import { WARD } from './rules/wardrobe.mjs';
export const MOVING = ['door', 'drawer', 'pullout'];
import { GOLA } from './rules/kitchen-gola.mjs';
import { UPRIGHT, HOB } from './rules/kitchen-sink.mjs';
import { K5 } from './rules/kitchen-nobottom.mjs';
import { WALL, LIFT } from './rules/kitchen-wall.mjs';
import { TALL } from './rules/kitchen-tall.mjs';
import { MAKERS, runnerFor } from './makers.mjs';
import { evalFormula } from './formula.mjs';
import { applyFitout } from './fitout.mjs';

const r1 = (x) => Math.round(x * 10) / 10;

/** the connector and dowel places along a joint from a to b (mm along the side's depth, from the front edge) */
export function jointPlaces(a, b, R = RULES) {
  const J = R.joint, len = b - a;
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

/** the fronts of a layout opened one way, at width W and height H, from Nucleus's formulas */
export function frontsOf(layout, opening, W, H, hand = 'L', D = RULES.box.D, extra = {}) {
  const o = layout.openings[opening] ?? layout.openings[Object.keys(layout.openings)[0]];
  const v = { W, H, D, T: 18, F: 100, S: 0, P: RULES.box.legs, ...extra }, ev = (f) => (String(f ?? '').trim() === '' ? 0 : r1(evalFormula(f, v)));
  const fs = o.fronts.filter((f) => f.kind !== 'fixed').map((f, i) => ({ id: `f${i + 1}`, kind: f.kind, type: f.type, name: f.name, ...(f.glass ? { glass: true } : {}), x0: ev(f.x), w: ev(f.w), y0: ev(f.z), h: ev(f.h) }));
  for (const f of fs.filter((x) => x.kind === 'door')) {
    const pair = fs.filter((x) => x.kind === 'door' && Math.abs(x.y0 - f.y0) < 1 && x !== f);
    f.hinge = pair.length ? (f.x0 < pair[0].x0 ? 'L' : 'R') : hand;
  }
  return fs.sort((a, b) => b.y0 - a.y0 || a.x0 - b.x0);
}

/** the grid's lines up the side panel: from the bottom joint's centre (half a board), every 32 mm, kept clear of the
 *  bottom and top boards; the joints themselves sit on it when the height less one board is a whole number of steps */
export function gridLines(H, R = RULES) {
  const t = R.board.carcass, P = R.system32.pitch, lo = t + R.system32.clear, hi = H - t - R.system32.clear, out = [];
  for (let v = t / 2; v <= hi + 0.01; v += P) if (v >= lo - 0.01) out.push(r1(v));
  return out;
}

/** the rows across the side's depth (from its front edge): the hinge plates' row, the maker's runner holes, the rear row */
export function gridRows(maker, R = RULES, D = R.box.D) {
  const run = runnerFor(maker, R.insideDepth);
  return [...new Set([R.system32.firstRow, ...(run?.holes ?? []), D - R.system32.rearRow])].sort((a, b) => a - b);
}

/**
 * One unit.
 * @param layout  a layout from data/k1-layouts.json
 * @param cfg     { W, H, opening, maker, hand }
 */
// loop FX: a front type laid over any loop's unit asks each door for the hinges its weight needs. A loop's own build
// passes no hook, so FX sets one for the length of a build (withHingeHook) instead of every loop taking a new argument.
let HINGE_HOOK = null;
export const hingesAsked = (d) => HINGE_HOOK?.(d) ?? 0; // the hook's ask for a door (K6's L builds its own hinges)
export function withHingeHook(hook, f) { const was = HINGE_HOOK; HINGE_HOOK = hook; try { return f(); } finally { HINGE_HOOK = was; } }
export function buildUnit(layout, cfg = {}, R = RULES) {
  const H = cfg.H ?? R.box.H, D = cfg.D ?? R.box.D, W = cfg.W ?? 600, t = R.board.carcass, tb = R.board.back, tf = R.board.front;
  const opening = layout.openings[cfg.opening] ? cfg.opening : Object.keys(layout.openings)[0];
  const maker = MAKERS[cfg.maker] ? cfg.maker : 'hettich', M = MAKERS[maker];
  const run = runnerFor(maker, R.insideDepth);
  const G = R.back.groove, S32 = R.system32;
  const topKind = cfg.top === 'full' ? 'full' : cfg.top === 'upright' ? 'upright' : 'rails';
  // loop K4: no back (a sink unit, its pipes through), held square by an upright rail at the rear on the bottom
  const noBack = cfg.back === 'none';
  // loops K7 to K11: a wall box, hung (no legs); an open one's back a carcass board in front of two upright rails
  const wall = !!cfg.wall, openBack = !!cfg.openBack;
  // loop K5: no bottom panel. 'none': the sides run on down to the floor through the plinth (B mm, the run's legs), no legs;
  // 'rails': two flat rails in its place, on legs. backRails: upright rails at the rear, under the top and at the floor
  const noBottom = cfg.bottom === 'none', bottomRails = cfg.bottom === 'rails', bottomRear = cfg.bottom === 'rear', plinth = cfg.plinth ?? 0, B = noBottom ? (cfg.floor ?? R.box.legs) : plinth, foot = noBottom ? -B + K5.floorGap : plinth ? -plinth : 0;
  const fronts = frontsOf(layout, opening, W, H, cfg.hand ?? 'L', D, { ...(cfg.E ? { E: cfg.E } : {}), P: R.box.legs });
  const doors = fronts.filter((f) => f.kind === 'door'), drawers = fronts.filter((f) => f.kind === 'drawer'), pullouts = fronts.filter((f) => f.kind === 'pullout');
  const moving = fronts.filter((f) => MOVING.includes(f.kind)), lifts = fronts.filter((f) => f.kind === 'lift'); // a lift-up (K11) moves on its own fitting
  const notes = [], parts = [], holes = [], IW = W - 2 * t;
  const side = { L: { holes: [], notches: [] }, R: { holes: [], notches: [] } };
  const sideHole = (s, purpose, u, v, dia, depth) => side[s].holes.push({ purpose, u: r1(u), v: r1(v), dia, depth });

  // ---------- Gola (loop K3): an L channel along the top, a C channel in each wide gap between stacked fronts, each
  // notched into the sides' front edges; the front rail, or a full top, sits back behind the L channel
  const channels = [];
  if (opening === 'Gola' && !wall) {
    channels.push({ kind: 'L', y0: H - GOLA.top.h, y1: H, depth: GOLA.top.depth });
    const byY = [...fronts].sort((a, b) => a.y0 - b.y0);
    for (let i = 0; i + 1 < byY.length; i++) {
      const lo = byY[i], hi = byY.slice(i + 1).find((f) => f.y0 > lo.y0 + 1 && f.x0 < lo.x0 + lo.w && lo.x0 < f.x0 + f.w);
      if (!hi) continue;
      const gap = hi.y0 - (lo.y0 + lo.h);
      if (gap >= GOLA.mid.minGap && !channels.some((c) => Math.abs(c.y0 - (lo.y0 + lo.h)) < 1)) channels.push({ kind: 'C', y0: r1(lo.y0 + lo.h), y1: r1(hi.y0), depth: GOLA.mid.depth });
    }
    if (GOLA.notch) for (const c of channels) for (const s of ['L', 'R']) side[s].notches.push({ v0: r1(c.y0), v1: r1(c.y1), depth: c.depth });
  }
  const golaBack = opening === 'Gola' && !wall ? GOLA.top.depth : 0;
  // loop K8: a Gola wall unit has no channel; its bottom stops short of the front so the fingers reach under the shutter
  const bottomBack = opening === 'Gola' && wall ? WALL.gola.bottomBack : golaBack;

  // ---------- the box's panels
  parts.push({ id: 'sideL', role: 'side', name: 'Side panel, left', board: t, box: [0, foot, 0, t, H, D], hand: 'L' });
  parts.push({ id: 'sideR', role: 'side', name: 'Side panel, right', board: t, box: [W - t, foot, 0, W, H, D], hand: 'R' });
  // loop K9: the chimney or purifier wall unit: only a flat rail at the rear for a bottom, open in front for the pipes
  if (bottomRear) parts.push({ id: 'bottomR', role: 'rail', name: 'Bottom rail, rear (flat)', board: t, box: [t, 0, 0, W - t, t, WALL.aqua.rear] });
  else if (bottomRails) {
    parts.push({ id: 'bottomF', role: 'rail', name: 'Bottom rail, front', board: t, box: [t, 0, D - R.rails.depth, W - t, t, D] });
    parts.push({ id: 'bottomR', role: 'rail', name: 'Bottom rail, rear', board: t, box: [t, 0, 0, W - t, t, R.rails.depth] });
  } else if (!noBottom) parts.push({ id: 'bottom', role: 'bottom', name: 'Bottom', board: t, box: [t, 0, 0, W - t, t, D - (wall ? bottomBack : 0)], ...(noBack ? {} : { groove: { z0: G.fromRear, z1: G.fromRear + G.width, depth: G.depth } }) });
  const railF = [D - golaBack - R.rails.depth, D - golaBack];
  const railH = topKind === 'upright' ? (cfg.back === 'none' ? UPRIGHT.rail.h : UPRIGHT.hobFront.h) : t; // what the top takes off the inside
  const under = H - railH; // the underside of what is across the top at the front: drawers and shelves stay below it
  const bz0u = G.fromRear + (G.width - tb) / 2;
  if (topKind === 'rails') {
    parts.push({ id: 'railF', role: 'rail', name: 'Top rail, front', board: t, box: [t, H - t, railF[0], W - t, H, railF[1]] });
    parts.push({ id: 'railR', role: 'rail', name: 'Top rail, rear', board: t, box: [t, H - t, 0, W - t, H, R.rails.depth] });
  } else if (topKind === 'upright') {
    // loop K4: both top rails stood on edge, the front one behind a Gola channel, the rear one in front of the back
    parts.push({ id: 'railF', role: 'rail', upright: true, name: 'Top rail, front (upright)', board: t, box: [t, H - railH, D - golaBack - t, W - t, H, D - golaBack] });
    const zr = noBack ? 0 : r1(bz0u + tb);
    parts.push({ id: 'railR', role: 'rail', upright: true, name: 'Top rail, rear (upright)', board: t, box: [t, H - UPRIGHT.rail.h, zr, W - t, H, zr + t] });
    if (noBack && !cfg.backRails) parts.push({ id: 'railB', role: 'rail', upright: true, name: 'Bottom rail, rear (upright, in place of the back)', board: t, box: [t, t, 0, W - t, t + UPRIGHT.bottomRail.h, t] });
  } else parts.push({ id: 'top', role: 'top', name: 'Top', board: t, box: [t, H - t, 0, W - t, H, D - golaBack], ...(noBack ? {} : { groove: { z0: G.fromRear, z1: G.fromRear + G.width, depth: G.depth, under: true } }) });
  const bx0 = t - G.depth + R.back.play, bz0 = G.fromRear + (G.width - tb) / 2;
  if (!noBack) parts.push({ id: 'back', role: 'back', name: 'Back', board: tb, box: [bx0, noBottom ? foot : t - G.depth + R.back.play, bz0, W - bx0, topKind === 'full' ? H - t + G.depth - R.back.play : H - t, bz0 + tb] });
  // loop K5: upright rails at the rear, one under the top and one at the floor (or on the bottom rails), in front of a back
  if (cfg.backRails) {
    const zr = noBack ? 0 : r1(bz0 + tb), hi = topKind === 'upright' ? H - UPRIGHT.rail.h : H - t, lo = noBottom ? (noBack ? foot : 0) : t;
    parts.push({ id: 'backRailT', role: 'rail', upright: true, name: 'Back rail, top (upright)', board: t, box: [t, hi - K5.backRail.h, zr, W - t, hi, zr + t] });
    parts.push({ id: 'backRailB', role: 'rail', upright: true, name: 'Back rail, bottom (upright)', board: t, box: [t, lo, zr, W - t, lo + K5.backRail.h, zr + t] });
  }
  if (openBack) parts.push({ id: 'backPanel', role: 'back', name: 'Back panel (in front of the rails)', board: t, box: [t, t, t, W - t, H - t, 2 * t] });

  // ---------- joints: the bottom's at the rails' places, so the side reads the same turned top to bottom
  const joint = (partId, y, zFront, zBack, places = null) => {
    const u0 = D - zFront, u1 = D - zBack;
    for (const { at, dowel } of places ?? jointPlaces(u0, u1, R)) for (const s of ['L', 'R']) {
      sideHole(s, 'joint bolt', at, y, R.joint.bolt.dia, R.joint.bolt.depth);
      sideHole(s, 'dowel', dowel, y, R.joint.dowelFace.dia, R.joint.dowelFace.depth);
      const xe = s === 'L' ? t : W - t, dir = s === 'L' ? 1 : -1, pb = parts.find((p) => p.id === partId).box, under = partId === 'top', top = under ? pb[1] : pb[4];
      holes.push({ part: partId, purpose: 'joint cam', at: [xe + dir * R.joint.cam.fromEdge, top, D - at], n: [0, under ? -1 : 1, 0], dia: R.joint.cam.dia, depth: R.joint.cam.depth });
      holes.push({ part: partId, purpose: 'joint bolt', at: [xe, y, D - at], n: [-dir, 0, 0], dia: R.joint.boltEdge.dia, depth: R.joint.boltEdge.depth });
      holes.push({ part: partId, purpose: 'dowel', at: [xe, y, D - dowel], n: [-dir, 0, 0], dia: R.joint.dowelEdge.dia, depth: R.joint.dowelEdge.depth });
    }
  };
  // an upright rail joins each side on its edge: a cam and bolt inside the rail, its dowel 32 mm above
  const P = R.system32.pitch, E = UPRIGHT.joint.edge;
  const upJoint = (id) => {
    const pb = parts.find((p) => p.id === id).box, v0 = pb[1], v1 = pb[4], u = r1(D - (pb[2] + pb[5]) / 2);
    const cands = []; for (let v = t / 2 - P * Math.ceil((B + t) / P); v <= H; v += P) if (v >= v0 + E - 0.01 && v + P <= v1 - E + 0.01) cands.push(v);
    // on a grid line where one falls inside the rail; else centred in the rail (drilling is per module, PD 11 Dec 2026: a
    // carcass height off the 32 mm grid puts a top rail's band between lines, and its joint is drilled where the rail is)
    const v = cands.sort((a, b) => Math.abs(a - ((v0 + v1) / 2 - P / 2)) - Math.abs(b - ((v0 + v1) / 2 - P / 2)))[0] ?? (v1 - v0 >= P + 2 * E - 0.01 ? r1((v0 + v1) / 2 - P / 2) : null);
    if (v == null) { notes.push(`${id}: no room in it for its joint`); return; }
    for (const s of ['L', 'R']) {
      sideHole(s, 'joint bolt', u, v, R.joint.bolt.dia, R.joint.bolt.depth);
      sideHole(s, 'dowel', u, v + P, R.joint.dowelFace.dia, R.joint.dowelFace.depth);
      const xe = s === 'L' ? t : W - t, dir = s === 'L' ? 1 : -1, back = id === 'railF' ? pb[2] : pb[5];
      holes.push({ part: id, purpose: 'joint cam', at: [xe + dir * R.joint.cam.fromEdge, v, back], n: [0, 0, id === 'railF' ? -1 : 1], dia: R.joint.cam.dia, depth: R.joint.cam.depth });
      holes.push({ part: id, purpose: 'joint bolt', at: [xe, v, D - u], n: [-dir, 0, 0], dia: R.joint.boltEdge.dia, depth: R.joint.boltEdge.depth });
      holes.push({ part: id, purpose: 'dowel', at: [xe, v + P, D - u], n: [-dir, 0, 0], dia: R.joint.dowelEdge.dia, depth: R.joint.dowelEdge.depth });
    }
  };
  if (topKind === 'rails') {
    if (bottomRails) { joint('bottomF', t / 2, D, D - R.rails.depth); joint('bottomR', t / 2, R.rails.depth, 0); } else if (!noBottom) joint('bottom', t / 2, D, 0, [...jointPlaces(D - railF[1], D - railF[0], R), ...jointPlaces(D - R.rails.depth, D, R)]);
    joint('railF', H - t / 2, railF[1], railF[0]);
    joint('railR', H - t / 2, R.rails.depth, 0);
  } else if (topKind === 'upright') {
    if (bottomRails) { joint('bottomF', t / 2, D, D - R.rails.depth); joint('bottomR', t / 2, R.rails.depth, 0); } else if (!noBottom) joint('bottom', t / 2, D, 0);
    for (const id of ['railF', 'railR', ...(noBack && !cfg.backRails ? ['railB'] : [])]) upJoint(id);
  } else { if (bottomRear) joint('bottomR', t / 2, WALL.aqua.rear, 0); else if (!noBottom) joint('bottom', t / 2, D - bottomBack, 0); joint('top', H - t / 2, D - golaBack, 0); }
  if (cfg.backRails) for (const id of ['backRailT', 'backRailB']) upJoint(id);
  if (openBack) upJoint('backPanel');

  // ---------- the grid every hole is placed on (positions only: nothing is drilled that holds nothing)
  // a box with no bottom: the grid carries on down the sides to the floor
  const lines = [...(noBottom ? (() => { const o = []; for (let v = t / 2; v >= foot + R.system32.clear; v -= R.system32.pitch) o.unshift(r1(v)); return o; })() : []), ...gridLines(H, R).filter((v) => !noBottom || v > t / 2 + 0.01)], rows = gridRows(maker, R, D);
  // a hole on line v at rows us (from the front edge) stays 2 mm clear of every Gola notch (none in a box without one)
  const notchOK = (v, us, dia) => side.L.notches.every((n) => us.every((u) => !(u - dia / 2 < n.depth + 2 && v + dia / 2 > n.v0 - 2 && v - dia / 2 < n.v1 + 2)));
  const inChannel = (y0, y1) => channels.some((c) => c.kind === 'C' && y1 > c.y0 + 0.01 && y0 < c.y1 - 0.01);
  // ---------- loop K12: a tall unit's fixed shelves, before anything is hung on its sides. A pantry: one at the grid line
  // nearest the middle. A housing: under and over each appliance, each niche the grid's nearest to what the maker needs (an
  // oven's at least TALL.bays.oven.min, a microwave's .min); the fronts under and over the appliances moved to meet the
  // shelves (each move said), and the back taken away behind the appliances and kept under and over them
  let tallOut = null;
  const drawersTop = drawers.length ? Math.max(...drawers.map((d) => d.y0 + d.h)) : null;
  if (cfg.tall) {
    const zf0 = r1(bz0 + tb + R.shelves.backGap), fixed = [], moved = [];
    const near = (y, ok = () => true) => lines.filter(ok).reduce((p, q) => (Math.abs(q - y) < Math.abs(p - y) ? q : p));
    const addFixed = (g, why) => { const id = `fixed${fixed.length + 1}`; parts.push({ id, role: 'shelf', name: `Fixed shelf, ${why}`, board: t, box: [t, r1(g - t / 2), zf0, W - t, r1(g + t / 2), D] }); joint(id, g, D, zf0); fixed.push({ id, g, why }); return g; };
    const byY = [...fronts].sort((a, b) => a.y0 - b.y0), bays = [];
    for (let i = 0; i + 1 < byY.length; i++) { const lo = byY[i], hi = byY[i + 1], top = lo.y0 + lo.h + (opening === 'G-profile' && MOVING.includes(lo.kind) ? R.gprofile.h : 0), gap = hi.y0 - top; if (gap > 300) bays.push({ y0: top, y1: hi.y0, lo, above: byY.slice(i + 1) }); } // with a G-profile, the bay starts over the profile on the front under it
    // the middle shelf keeps clear of where the doors' hinges want to go (a plate's two holes 32 apart, a joint's bolt)
    const hingeWant = doors.flatMap((d) => hingeCentres(d.h, hingesFor(d.h, d.w, R), R).map((c) => d.y0 + c));
    // loop W2: a wardrobe's drawers under its doors are closed over by a fixed shelf on the first grid line clear of them
    let overDrawers = null;
    if (cfg.wardrobe && doors.length && drawersTop != null && drawersTop < H / 2) overDrawers = addFixed(lines.find((v) => v - t / 2 >= drawersTop + 2), 'over the drawers');
    if (!bays.length && cfg.tall.fixedMid && overDrawers == null) addFixed(near(H / 2, (v) => hingeWant.every((h) => Math.abs(h - v) > 56)), 'at the middle');
    const app = [];
    for (const b of bays) {
      let g = addFixed(near(b.y0 - t / 2), 'under the oven');
      const dLow = r1(g + t / 2 - (b.y0 + 1));
      if (dLow) { b.lo.h = r1(b.lo.h + dLow); moved.push({ what: b.lo.name, shift: dLow }); }
      const kinds = b.y1 - b.y0 > TALL.bays.oven.want + TALL.bays.microwave.want ? ['oven', 'microwave'] : ['oven'];
      for (const k of kinds) {
        const g2 = lines.find((v) => v - t / 2 - (g + t / 2) >= TALL.bays[k].min - 0.01);
        if (g2 == null) { app.push({ kind: k, y0: r1(g + t / 2), h: 0, fit: false }); break; }
        app.push({ kind: k, y0: r1(g + t / 2), h: r1(g2 - t / 2 - (g + t / 2)), w: W - 2 * t, d: D, fit: true });
        g = addFixed(g2, k === kinds.at(-1) ? `over the ${k}` : `between the ${k} and the ${kinds[kinds.indexOf(k) + 1]}`);
      }
      const dHigh = r1(g - t / 2 - b.y1), top = b.above.at(-1);
      if (dHigh) { for (const f of b.above) { f.y0 = r1(f.y0 + dHigh); moved.push({ what: f.name, shift: dHigh }); } top.h = r1(top.h - dHigh); }
    }
    if (app.length) {
      const bi = parts.findIndex((p) => p.id === 'back'), bk = parts[bi], lo = fixed[0], hi = fixed.at(-1);
      parts.splice(bi, 1, { ...bk, id: 'backLow', name: 'Back, under the appliances', box: [bk.box[0], bk.box[1], bk.box[2], bk.box[3], r1(lo.g + t / 2), bk.box[5]] },
        { ...bk, id: 'backHigh', name: 'Back, over the appliances', box: [bk.box[0], r1(hi.g - t / 2), bk.box[2], bk.box[3], bk.box[4], bk.box[5]] });
    }
    tallOut = { fixed, appliances: app, moved, zone: app.length || overDrawers != null ? [r1(fixed.at(-1).g + t / 2), H - t] : null };
  }
  const fixedG = (tallOut?.fixed ?? []).map((f) => f.g), clearOfFixed = (v) => fixedG.every((g) => Math.abs(v - g) > 12);
  // an open space under the lowest drawer, or a partition under a drawer: a fixed shelf under the drawer, its centre on
  // the highest grid line it fits under
  const lowest = [...moving].sort((a, b) => a.y0 - b.y0)[0], lowDrawer = [...drawers].sort((a, b) => a.y0 - b.y0)[0];
  const wantPartition = !!cfg.partition && doors.length > 0 && partitionAllowed(layout.key, W, R);
  let shelfTop = null;
  if (lowDrawer && ((lowest === lowDrawer && lowDrawer.y0 > R.shelf.openOver) || wantPartition)) {
    const g = [...lines].reverse().find((v) => v + t / 2 <= lowDrawer.y0 - R.fronts.reveal);
    if (g != null) {
      const z0 = bz0 + tb + R.shelf.backGap;
      const zf = inChannel(g - t / 2, g + t / 2) ? D - GOLA.mid.depth : D; // behind a Gola C channel it passes through
      parts.push({ id: 'shelf', role: 'shelf', name: 'Fixed shelf, under the drawer', board: t, box: [t, g - t / 2, z0, W - t, g + t / 2, zf] });
      joint('shelf', g, zf, z0);
      shelfTop = g + t / 2;
    }
  }
  // an open space over the highest front when that front is a drawer (K2's open over a drawer): a fixed shelf over the
  // drawer, its centre on the lowest grid line it clears the drawer front by
  let overBottom = null;
  const highest = [...moving].sort((a, b) => b.y0 + b.h - (a.y0 + a.h))[0];
  if (highest?.kind === 'drawer' && H - (highest.y0 + highest.h) > R.shelfOver.openOver) {
    const g = lines.find((v) => v - t / 2 >= highest.y0 + highest.h + R.fronts.reveal);
    if (g != null) {
      const z0 = bz0 + tb + R.shelf.backGap;
      parts.push({ id: 'shelfOver', role: 'shelf', name: 'Fixed shelf, over the drawer', board: t, box: [t, g - t / 2, z0, W - t, g + t / 2, D] });
      joint('shelfOver', g, D, z0);
      overBottom = g - t / 2;
    }
  }
  const near = (v) => lines.reduce((p, q) => (Math.abs(q - v) < Math.abs(p - v) ? q : p), lines[0]);

  // ---------- the fittings, placed on the grid: each runner on the nearest line its drawer box clears, the maker's box
  const shifts = [];
  const ds = [...drawers].sort((a, b) => a.y0 - b.y0);
  let floor = shelfTop != null ? shelfTop + 3 : noBottom ? foot + 3 : t;
  ds.forEach((d, i) => {
    const room = d.h - R.drawerBox.above - R.drawerBox.topClear, next = ds[i + 1];
    // loop K5: a bottom front run on to the floor hangs below its box; the box sits as low as the side's grid lets it
    const kk = M.runnerAbove - R.drawerBox.above, lowest = noBottom && i === 0 ? Math.min(...lines.filter((g) => g - kk >= floor - 0.01)) : -Infinity;
    if (lowest > d.y0 + M.runnerAbove) d.below = r1(lowest - (d.y0 + M.runnerAbove));
    const wanted = r1(Math.max(d.y0 + M.runnerAbove, lowest)), lo = floor, hi = next ? next.y0 + R.drawerBox.above - 3 : (overBottom ?? under) - HOB.clear;
    let pick = null;
    // the tallest box whose runner moves 32 mm at most; failing that, the tallest that fits anywhere
    for (const most of [32, Infinity]) {
      for (const sideH of [...M.sides].sort((a, b) => b - a).filter((x) => x <= room)) {
        const k = M.runnerAbove - R.drawerBox.above; // the runner row above the drawer box's bottom
        const fits = lines.filter((g) => g - k >= lo - 0.01 && g - k + sideH <= hi + 0.01 && notchOK(g, run?.holes ?? [], S32.dia) && Math.abs(g - wanted) <= most + 0.01).sort((a, b) => Math.abs(a - wanted) - Math.abs(b - wanted));
        if (fits.length) { pick = { g: fits[0], k, sideH }; break; }
      }
      if (pick) break;
    }
    if (!pick) { d.fit = false; d.box = { y0: r1(d.y0 + R.drawerBox.above), h: M.sides[0], w: r1(IW - M.bottomFromInside) }; shifts.push({ what: `${d.name}, runner`, purpose: 'runner', wanted, at: null, shift: null, fit: false }); floor = d.y0 + d.h; return; }
    d.row = pick.g; d.shift = r1(pick.g - wanted); d.fit = true;
    d.box = { y0: r1(pick.g - pick.k), h: pick.sideH, w: r1(IW - M.bottomFromInside), length: run?.length ?? null };
    shifts.push({ what: `${d.name}, runner`, purpose: 'runner', wanted, at: pick.g, shift: d.shift });
    for (const s of ['L', 'R']) for (const u of run?.holes ?? []) sideHole(s, 'runner', u, pick.g, S32.dia, S32.depth);
    floor = d.box.y0 + d.box.h + 3;
  });
  // what goes in each drawer: an insert in its box, or a stainless steel basket on channels in its place
  const fitout = applyFitout({ cfg, drawers, side, sideHole, maker, W, H, D, t, run, dia: S32.dia, depth: S32.depth });
  // hinge plates: the plate's two holes, 32 apart, on two grid lines nearest the hinge; the door's cup drilled to suit
  for (const d of doors) {
    const n = Math.max(hingesFor(d.h, d.w, R), (cfg.hingesAtLeast ?? HINGE_HOOK)?.(d) ?? 0), hc = hingeCentres(d.h, n, R); // loop WF: a heavy front may want more (its weight)
    d.hinges = hc.map((c) => {
      const wanted = r1(d.y0 + c), ok = lines.filter((v) => notchOK(v, [R.hinge.plate.fromFront], R.hinge.plate.dia) && notchOK(v + R.hinge.plate.spacing, [R.hinge.plate.fromFront], R.hinge.plate.dia) && clearOfFixed(v) && clearOfFixed(v + R.hinge.plate.spacing)), lower = ok.reduce((p, q) => (Math.abs(q - (wanted - R.hinge.plate.spacing / 2)) < Math.abs(p - (wanted - R.hinge.plate.spacing / 2)) ? q : p), ok[0]), at = r1(lower + R.hinge.plate.spacing / 2);
      shifts.push({ what: `${d.name}, hinge at ${Math.round(wanted)}`, purpose: 'hinge plate', wanted, at, shift: r1(at - wanted), side: d.hinge });
      for (const v of [lower, lower + R.hinge.plate.spacing]) sideHole(d.hinge, 'hinge plate', R.hinge.plate.fromFront, v, R.hinge.plate.dia, R.hinge.plate.depth);
      return at;
    });
  }

  // a bottle pull-out: its rack on a pair of runners at the bottom and a pair near the top, on the drawer runner's rows
  let pullout = null;
  for (const f of pullouts) {
    const PO = R.pullout, gLow = lines.find((v) => v >= t + PO.low), gHigh = [...lines].reverse().find((v) => v <= H - t - PO.highBelow);
    for (const g of [gLow, gHigh]) for (const s of ['L', 'R']) for (const u of PO.holes) sideHole(s, 'pullout runner', u, g, S32.dia, S32.depth);
    const tiers = [...PO.tiers].reverse().find(([w]) => gHigh - gLow >= w)?.[1] ?? 1;
    f.rack = { x0: t + PO.inset, x1: W - t - PO.inset, y0: gLow - 20, y1: gHigh + 20, z0: D - 4 - PO.length, z1: D - 4, tiers, runs: [gLow, gHigh] };
    pullout = { runs: [gLow, gHigh], rack: f.rack, width: r1(f.rack.x1 - f.rack.x0) };
  }
  // a corner fitting on the blind corner's door side (K2): its screws on the door-side panel, in the bottom and the top
  let corner = null;
  if (cfg.corner) {
    const CF = cfg.fitting ? R.corner.fittings[cfg.fitting] : null, door = doors[0], s = door?.hinge ?? 'L';
    corner = { fitting: cfg.fitting ?? null, name: CF?.name ?? null, article: CF?.article ?? null, side: s, door: door?.w ?? null, E: cfg.E ?? null, blind: door ? r1(s === 'R' ? door.x0 : W - door.x0 - door.w) : null, sideHoles: 0, holes: 0 };
    if (CF) {
      const plates = side[s].holes.filter((h) => h.purpose === 'hinge plate').map((h) => h.v), free = (g) => plates.every((v) => Math.abs(v - g) > 12);
      for (const want of CF.side?.lines ?? []) {
        const w = want < 0 ? H + want : want, g = lines.filter(free).sort((a, b) => Math.abs(a - w) - Math.abs(b - w))[0];
        for (const u of CF.side.holes) { sideHole(s, 'corner fitting', u, g, S32.dia, S32.depth); corner.sideHoles++; }
      }
      const xIn = s === 'L' ? t : W - t, dir = s === 'L' ? 1 : -1;
      for (const [dx, dz] of CF.bottom ?? []) { holes.push({ part: 'bottom', purpose: 'corner fitting', at: [xIn + dir * dx, t, D - dz], n: [0, 1, 0], dia: S32.dia, depth: S32.depth }); corner.holes++; }
      for (const [dx, dz] of CF.top ?? []) { holes.push({ part: 'top', purpose: 'corner fitting', at: [xIn + dir * dx, H - t, D - dz], n: [0, -1, 0], dia: S32.dia, depth: S32.depth }); corner.holes++; }
    }
  }

  // ---------- inside a shutter unit: a centre partition where the width allows, then 0 to 3 adjustable shelves
  const SH = R.shelves, tp = R.partition.board, zBack = r1((openBack ? 2 * t : bz0 + tb) + SH.backGap), adj = [];
  let partition = null, shelvesMax = 0, basketsMax = 0;
  const baskets = [], openZone = !moving.length ? [t, H - t] : overBottom != null ? [overBottom + t, H - t] : null;
  if (doors.length || openZone) {
    const shelfPart = parts.find((p) => p.id === 'shelf');
    const zb = tallOut?.zone ? tallOut.zone[0] : openZone ? openZone[0] : noBack ? t + UPRIGHT.bottomRail.h : t, zt = tallOut?.zone ? tallOut.zone[1] : openZone ? openZone[1] : shelfPart ? shelfPart.box[1] : lowDrawer?.box ? lowDrawer.box.y0 - SH.clearAbove : under;
    if (wantPartition) {
      const xc = W / 2, zf = D - R.partition.setback;
      partition = { id: 'partition', role: 'partition', name: 'Centre partition', board: tp, box: [r1(xc - tp / 2), zb, zBack, r1(xc + tp / 2), zt, zf] };
      parts.push(partition);
      // its joints: dowels and a bolt into the bottom, and into what is above it (the fixed shelf, or each top rail)
      const fix = (onto, y, n, a, b) => { for (const { at, dowel } of jointPlaces(a, b, R)) {
        holes.push({ part: onto, purpose: 'joint bolt', at: [xc, y, D - at], n, dia: R.joint.bolt.dia, depth: R.joint.bolt.depth });
        holes.push({ part: onto, purpose: 'dowel', at: [xc, y, D - dowel], n, dia: R.joint.dowelFace.dia, depth: R.joint.dowelFace.depth });
        const ye = n[1] > 0 ? zb : zt, ny = n[1] > 0 ? -1 : 1;
        holes.push({ part: 'partition', purpose: 'dowel', at: [xc, ye, D - dowel], n: [0, ny, 0], dia: R.joint.dowelEdge.dia, depth: R.joint.dowelEdge.depth });
        holes.push({ part: 'partition', purpose: 'joint cam', at: [xc - tp / 2, ye - ny * R.joint.cam.fromEdge, D - at], n: [-1, 0, 0], dia: R.joint.cam.dia, depth: R.joint.cam.depth });
      } };
      fix('bottom', t, [0, 1, 0], D - zf, D - zBack);
      if (shelfPart) fix('shelf', zt, [0, -1, 0], D - zf, D - zBack);
      else { fix('railF', zt, [0, -1, 0], D - railF[1], D - railF[0]); fix('railR', zt, [0, -1, 0], D - R.rails.depth, D - zBack); }
    }
    // the shelves: spread evenly in the door zone, each resting on pins on a grid line; a line is skipped where a pin
    // would meet a hinge plate's hole on that side, or come nearer than minGap to the shelf below
    const n = cfg.fitting || cfg.baskets ? 0 : Math.max(0, Math.min(SH.max, Number(cfg.shelves ?? 0))), pinRows = [S32.firstRow, D - S32.rearRow];
    const plates = { L: side.L.holes.filter((h) => h.purpose === 'hinge plate').map((h) => h.v), R: side.R.holes.filter((h) => h.purpose === 'hinge plate').map((h) => h.v) };
    // a tall unit's fixed shelves: an adjustable one keeps minGap clear of each
    const fx = (tallOut?.fixed ?? []).map((f) => f.g);
    const free = (g) => ['L', 'R'].every((s) => plates[s].every((v) => Math.abs(v - g) > 12)) && notchOK(g, [S32.firstRow], SH.pin.dia) && fx.every((y) => g + SH.pinAbove + t <= y - t / 2 - SH.minGap / 2 + 0.01 || g + SH.pinAbove >= y + t / 2 + SH.minGap / 2 - 0.01);
    const bays = partition ? [{ x0: t + SH.sideGap, x1: partition.box[0] - SH.sideGap, sides: ['L'] }, { x0: partition.box[3] + SH.sideGap, x1: W - t - SH.sideGap, sides: ['R'] }] : [{ x0: t + SH.sideGap, x1: W - t - SH.sideGap, sides: ['L', 'R'] }];
    // where n shelves go (a pin line each), or null when the door zone can't hold n
    const place = (n) => {
      const out = []; let below = zb;
      for (let k = 1; k <= n; k++) {
        const want = zb + (k * (zt - zb)) / (n + 1) - SH.pinAbove;
        const g = lines.filter((v) => free(v) && v + SH.pinAbove >= below + SH.minGap - 0.01 && v + SH.pinAbove + t <= zt - SH.minGap / 2).sort((a, b) => Math.abs(a - want) - Math.abs(b - want))[0];
        if (g == null) return null;
        out.push({ g, want: want + SH.pinAbove }); below = g + SH.pinAbove + t;
      }
      return out;
    };
    for (let m = SH.max; m >= 0; m--) if (place(m)) { shelvesMax = m; break; }
    if (cfg.fitting || cfg.noShelves) shelvesMax = 0;
    // wicker baskets in an open space: each on its channels on a grid line, spread up the space, a gap between them
    if (openZone) {
      const BK = R.basket, k0 = BK.above;
      const placeB = (nb) => {
        const out = []; let below = zb + 3;
        for (let k = 1; k <= nb; k++) {
          const want = zb + ((k - 1) * (zt - zb)) / nb + BK.gap / 2 + k0;
          const g = lines.filter((v) => v - k0 >= below - 0.01 && v - k0 + BK.h <= zt - BK.clearTop + 0.01).sort((a, b) => Math.abs(a - want) - Math.abs(b - want))[0];
          if (g == null) return null;
          out.push(g); below = g - k0 + BK.h + BK.gap;
        }
        return out;
      };
      for (let m = BK.max; m >= 0; m--) if (placeB(m)) { basketsMax = m; break; }
      const nb = Math.max(0, Math.min(BK.max, Number(cfg.baskets ?? 0)));
      const at = placeB(nb);
      if (!at) { if (nb) notes.push(`${nb} baskets asked; the open space holds ${basketsMax}`); for (let k = 1; k <= nb; k++) baskets.push({ k, fit: false }); }
      else at.forEach((g, i) => {
        for (const s of ['L', 'R']) for (const u of BK.holes) sideHole(s, 'basket runner', u, g, S32.dia, S32.depth);
        baskets.push({ k: i + 1, fit: true, g, y0: r1(g - k0), h: BK.h, x0: t + BK.inset, x1: W - t - BK.inset, z0: D - 4 - BK.length, z1: D - 4, w: r1(W - 2 * t - 2 * BK.inset) });
      });
    }
    const at = place(n) ?? [];
    if (n > shelvesMax) { notes.push(`${n} shelves asked; the door zone holds ${shelvesMax}`); for (let k = 1; k <= n; k++) adj.push({ k, fit: false }); }
    at.forEach(({ g, want }, i) => {
      const k = i + 1;
      const y0 = r1(g + SH.pinAbove);
      bays.forEach((b, bi) => {
        const id = `adjShelf${k}${partition ? 'ab'[bi] : ''}`;
        parts.push({ id, role: 'adjustable shelf', name: `Shelf ${k}${partition ? (bi ? ', right' : ', left') : ''}`, board: t, box: [r1(b.x0), y0, zBack, r1(b.x1), y0 + t, D - SH.setback] });
      });
      // its pins at the set height, and one position (32 mm) above and below where it stays clear of the hinge plates,
      // the bottom, the shelf's neighbours and the top of the door zone (PD, 10 Dec 2026)
      const prev = adj.filter((x) => x.fit).at(-1), next = at[i + 1];
      const positions = [g, ...Array.from({ length: SH.adjust }, (_, j) => [g - (j + 1) * S32.pitch, g + (j + 1) * S32.pitch]).flat()].filter((v) =>
        v === g || (free(v) && v - 10 > zb && v + SH.pinAbove + t <= zt - 10 && (!prev || v > prev.y0 + t + 30) && (!next || v + SH.pinAbove + t < next.g - 30))).sort((a, b) => a - b);
      for (const v of positions) for (const u of pinRows) {
        for (const s of ['L', 'R']) sideHole(s, 'shelf pin', u, v, SH.pin.dia, SH.pin.depth);
        if (partition) holes.push({ part: 'partition', purpose: 'shelf pin', at: [partition.box[3], v, D - u], n: [1, 0, 0], dia: SH.pin.dia, depth: tp, through: true });
      }
      adj.push({ k, fit: true, g, y0, positions, want: r1(want), shift: r1(y0 - want) });
    });
  }

  // ---------- the fronts' own holes: hinge cups and handles
  for (const d of doors) for (const v of d.hinges) {
    const xe = d.hinge === 'L' ? d.x0 + R.hinge.cupFromEdge : d.x0 + d.w - R.hinge.cupFromEdge;
    holes.push({ part: d.id, purpose: 'hinge cup', at: [xe, v, D], n: [0, 0, -1], dia: R.hinge.cupDia, depth: R.hinge.cupDepth });
  }
  // ---------- loop K11: a lift-up's fitting, picked by its power factor; its mechanism on both sides, its arm on the front
  let lift = null;
  if (lifts.length) {
    const type = lifts.length > 1 ? 'bifold' : 'stay', kg = r1(lifts.reduce((a, f) => a + (f.w * f.h / 1e6) * (f.glass ? LIFT.kgm2.glass : LIFT.kgm2.board), 0));
    const pf = Math.round(H * kg), mech = LIFT[type].find((m) => pf >= m.pf[0] && pf <= m.pf[1]) ?? null, top = [...lifts].sort((a, b) => b.y0 - a.y0)[0];
    const near = (y) => lines.reduce((p, q) => (Math.abs(q - y) < Math.abs(p - y) ? q : p));
    const v1 = near(H - t - LIFT.side.fromTop), rows = [v1, r1(v1 - R.system32.pitch)];
    for (const s of ['L', 'R']) for (const v of rows) for (const u of LIFT.side.rows) sideHole(s, 'lift mechanism', u, v, R.system32.dia, R.system32.depth);
    for (const x of [top.x0 + LIFT.arm.fromEdge, top.x0 + top.w - LIFT.arm.fromEdge]) holes.push({ part: top.id, purpose: 'lift arm', at: [x, top.y0 + top.h - LIFT.arm.fromTop, D], n: [0, 0, -1], dia: R.hinge.cupDia, depth: R.hinge.cupDepth });
    let fold = 0;
    if (type === 'bifold') {
      const lo = lifts.find((f) => f !== top), xs = [lo.x0 + LIFT.fold.fromEdge, lo.x0 + lo.w - LIFT.fold.fromEdge, ...(lo.w > 800 ? [lo.x0 + lo.w / 2] : [])];
      for (const x of xs) { holes.push({ part: top.id, purpose: 'fold hinge', at: [x, top.y0 + 22.5, D], n: [0, 0, -1], dia: R.hinge.cupDia, depth: R.hinge.cupDepth }); holes.push({ part: lo.id, purpose: 'fold hinge', at: [x, lo.y0 + lo.h - 22.5, D], n: [0, 0, -1], dia: R.hinge.cupDia, depth: R.hinge.cupDepth }); fold++; }
    }
    lift = { type, kg, pf, mech: mech?.name ?? null, range: mech?.pf ?? null, rows, fold, top: top.id };
  }
  if (opening === 'Handle') for (const f of lifts) if (f === [...lifts].sort((a, b) => a.y0 - b.y0)[0]) {
    const c = R.handle.centres, y = f.y0 + WALL.handleFromBottom, xs = [f.x0 + f.w / 2 - c / 2, f.x0 + f.w / 2 + c / 2];
    for (const x of xs) holes.push({ part: f.id, purpose: 'handle', at: [x, y, D + tf], n: [0, 0, 1], dia: R.handle.dia, depth: tf });
    f.handle = { x0: xs[0], x1: xs[1], y };
  }
  if (opening === 'Handle') for (const f of moving) {
    // a tall unit's handle where a hand reaches it: a front over the middle near its bottom edge, a full-height door with its
    // handle's top at TALL.reach over the floor, any other front near its top
    const c = R.handle.centres, reachY = TALL.reach - (cfg.legs ?? (plinth || R.box.legs));
    const y = wall && f.kind !== 'drawer' ? f.y0 + WALL.handleFromBottom + c
      : cfg.tall && f.kind !== 'drawer' && f.y0 + WALL.handleFromBottom + c > reachY ? f.y0 + WALL.handleFromBottom + c
      : cfg.tall && f.kind !== 'drawer' ? Math.min(f.y0 + f.h - R.handle.fromTop, reachY)
      : f.y0 + f.h - R.handle.fromTop;
    if (f.kind === 'drawer') { const xs = [f.x0 + f.w / 2 - c / 2, f.x0 + f.w / 2 + c / 2]; for (const x of xs) holes.push({ part: f.id, purpose: 'handle', at: [x, y, D + tf], n: [0, 0, 1], dia: R.handle.dia, depth: tf }); f.handle = { x0: xs[0], x1: xs[1], y }; }
    else { const x = f.kind === 'pullout' ? f.x0 + f.w / 2 : f.hinge === 'L' ? f.x0 + f.w - R.handle.fromEdge : f.x0 + R.handle.fromEdge; for (const yy of [y, y - c]) holes.push({ part: f.id, purpose: 'handle', at: [x, yy, D + tf], n: [0, 0, 1], dia: R.handle.dia, depth: tf }); f.handle = { x, y0: y - c, y1: y }; }
  }
  const gprofiles = opening === 'G-profile' && cfg.tall ? moving.map((f) => {
    // loop K12: a full-height door's G-profile runs up its free edge (Nucleus GP-T1S: the door 36 mm narrower); a front over
    // the middle has it under, any other over
    if (f.h > H * 0.6) { const right = f.hinge !== 'R', x0 = right ? f.x0 + f.w + 1 : f.x0 - R.gprofile.h - 1; return { front: f.id, x0: r1(x0), w: R.gprofile.h, y0: f.y0, y1: f.y0 + f.h, vertical: true }; }
    return f.y0 > H / 2 ? { front: f.id, x0: f.x0, w: f.w, y0: r1(f.y0 - R.gprofile.h), y1: f.y0, under: true } : { front: f.id, x0: f.x0, w: f.w, y0: r1(f.y0 + f.h), y1: r1(f.y0 + f.h + R.gprofile.h) };
  }) : opening === 'G-profile' && wall ? [...moving, ...lifts.filter((f) => f === [...lifts].sort((a, b) => a.y0 - b.y0)[0])].map((f) => ({ front: f.id, x0: f.x0, w: f.w, y0: Math.max(0, f.y0 - R.gprofile.h), y1: f.y0, under: true })) : opening === 'G-profile' ? moving.map((f) => { const above = moving.filter((g) => g.y0 > f.y0 + f.h - 1 && g.x0 < f.x0 + f.w && f.x0 < g.x0 + g.w).sort((a, b) => a.y0 - b.y0)[0]; return { front: f.id, x0: f.x0, w: f.w, y0: f.y0 + f.h, y1: Math.min(f.y0 + f.h + R.gprofile.h, above ? above.y0 - 2 : H) }; }) : [];

  // ---------- loops K7 to K11: a wall box hangs on two hangers, one in each top rear corner, screwed to the side's face
  const hangers = [], onUnit = cfg.loft?.on === 'wardrobe';
  // ---------- loop W1: a loft on a wardrobe sits on its top, screwed down through its bottom (4 screws); over the kitchen it
  // hangs as a wall box does. Push to open: a latch on the bottom behind each door's free edge (the door always reaches the bottom; a top filler may stop it short of the top)
  if (onUnit) for (const x of [t + LOFT.seat.fromSide, W - t - LOFT.seat.fromSide]) for (const z of [LOFT.seat.fromEdge, D - LOFT.seat.fromEdge]) holes.push({ part: 'bottom', purpose: 'seat screw', at: [r1(x), t, z], n: [0, 1, 0], dia: LOFT.seat.dia, depth: t });
  const latches = [];
  if (opening === 'Push') for (const f of moving.filter((d) => d.kind === 'door')) {
    const x = r1(f.hinge === 'L' ? f.x0 + f.w - LOFT.push.fromEdge : f.x0 + LOFT.push.fromEdge);
    for (const z of [D - 20, D - 20 - LOFT.push.screws]) holes.push({ part: 'bottom', purpose: 'push latch', at: [x, t, z], n: [0, 1, 0], dia: LOFT.push.dia, depth: LOFT.push.depth });
    latches.push({ front: f.id, x, y: t });
  }
  if (wall && !onUnit) for (const s of ['L', 'R']) {
    const v = r1(H - t - WALL.hanger.fromTop);
    for (const sc of WALL.hanger.screws) sideHole(s, 'hanger screw', D - sc, v, WALL.hanger.dia, WALL.hanger.depth);
    hangers.push({ side: s, v, z: 0 });
  }

  // ---------- each side panel as a part, with keys to compare it with every other
  for (const s of ['L', 'R']) {
    const sd = side[s], seen = new Set();
    sd.holes = sd.holes.filter((h) => { const k = `${h.purpose}:${h.u}:${h.v}`; if (seen.has(k)) return false; seen.add(k); return true; });
    sd.holes.sort((a, b) => a.v - b.v || a.u - b.u || a.purpose.localeCompare(b.purpose));
    sd.groove = noBack ? { u0: D, u1: D, depth: 0, none: true } : { u0: r1(D - G.fromRear - G.width), u1: r1(D - G.fromRear), depth: G.depth };
    sd.key = sideKey(sd, false, H); sd.turned = sideKey(sd, true, H);
    sd.part = s === 'L' ? sd.key : sd.turned;
    sd.symmetric = sd.key === sd.turned;
  }
  // ---------- loop W2: a wardrobe stands on its plinth: the sides run down to the floor, a plinth board between them at the
  // front under the bottom, screwed up into it
  if (plinth) {
    parts.push({ id: 'plinth', role: 'plinth', name: `Plinth, ${plinth} mm`, board: t, box: [t, -plinth, D - t - WARD.plinth.setback, W - t, 0, D - WARD.plinth.setback] });
    for (const x of [t + WARD.plinth.screwIn, W / 2, W - t - WARD.plinth.screwIn]) holes.push({ part: 'bottom', purpose: 'plinth screw', at: [r1(x), 0, r1(D - t / 2 - WARD.plinth.setback)], n: [0, -1, 0], dia: WARD.plinth.dia, depth: t });
  }
  const legs = noBottom || wall || plinth ? [] : [[R.box.legInset, R.box.legInset], [W - R.box.legInset, R.box.legInset], [R.box.legInset, D - R.box.legInset], [W - R.box.legInset, D - R.box.legInset]].map(([x, z]) => ({ x, z, h: R.box.legs }));
  return {
    layout: layout.key, label: layout.label, opening, maker, makerName: M.name, runner: M.kind, runnerLength: run?.length ?? null,
    fitout, drilling: 'specific', shelf: shelfTop != null, shelves: adj, shelvesMax, partition: !!partition, shelvesAsked: (doors.length || openZone) && !cfg.fitting && !cfg.baskets ? Math.max(0, Math.min(SH.max, Number(cfg.shelves ?? 0))) : 0, partitionAsked: !!cfg.partition, W, H, D, t, tb, tf, IW, parts, fronts, doors, drawers, channels, gprofiles, holes, side, shifts, notes, legs, golaBack,
    lines, rows,
    top: topKind, back: noBack ? 'none' : 'back', bottom: noBottom ? 'none' : bottomRails ? 'rails' : bottomRear ? 'rear' : 'panel', backRails: !!cfg.backRails, sideFrom: foot, floorAt: -B, wall, hangers, latches, loft: cfg.loft ?? null, wardrobe: cfg.wardrobe ?? null, plinth, openBack, lift, tall: tallOut, railH, under, moving, pullout, baskets, basketsMax, basketsAsked: Number(cfg.baskets ?? 0), corner, shelfOver: overBottom != null,
  };
}

const holeStr = (h, turn, H) => `${h.purpose[0]}${h.purpose.split(' ')[1]?.[0] ?? ''}:${h.u}:${turn ? r1(H - h.v) : h.v}:${h.dia}`;
export const drillKey = (hs, turn, H) => hs.map((h) => holeStr(h, turn, H)).sort().join('|');
export const cutKey = (sd, turn, H) => `${sd.notches.map((n) => `n${n.depth}:${turn ? r1(H - n.v1) : n.v0}-${turn ? r1(H - n.v0) : n.v1}`).sort().join(',')}/g${sd.groove.u0}-${sd.groove.u1}x${sd.groove.depth}`;
export const sideKey = (sd, turn, H) => `${drillKey(sd.holes, turn, H)}#${cutKey(sd, turn, H)}`;
