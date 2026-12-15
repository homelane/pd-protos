// SKU Creator V3, loop W5: the TV unit as one shell with dividers (PD, 13 Dec 2026). Pure: the loop and a page share it.
// buildShell(cfg), cfg = { H, D, mount: 'floor' | 'wall', opening, maker, bays: [{ W, kind: 'open' | 'drawers' | 'shutter',
// n, shelves, hand }] }. The shell is two end sides, one bottom, one full top and one back, with one divider between two bays
// (never two sides back to back). Each bay's contents (fronts, drawers, runners, shelves, hinges, latches) are built by V3's
// own base box builder (src/unit.mjs) on W4's layout at the bay's width (a box of the bay's clear width and two boards),
// then laid into the shell: the box's own panels dropped, its side holes put on the divider's or the end side's face, each
// front trimmed to half the divider where it meets one. Rules: src/rules/tvunit.mjs.
import { RULES } from './rules/kitchen-base.mjs';
import { STORE } from './rules/storage.mjs';
import { TVU, KINDS, FLAP, bayLayout, bayWord } from './rules/tvunit.mjs';
import { buildUnit, jointPlaces, sideKey } from './unit.mjs';
import { shaped, cfgOf, rulesOf } from './storecfg.mjs';
import { MAKERS } from './makers.mjs';
import * as W4 from './loops/w4.mjs';

const r1 = (x) => Math.round(x * 10) / 10;
const BOX = new Set(['sideL', 'sideR', 'top', 'bottom', 'railF', 'railR', 'back', 'plinth', 'bottomF', 'bottomR', 'backPanel']);
const BOX_ROLES = new Set(['side', 'top', 'bottom', 'rail', 'back', 'plinth']);
let LAYOUTS = null;
// a flap-down or a lift-up bay: W4's one-shutter layout with its front turned to open down or up (KINDS)
const turned = (L, k) => ({ ...L, key: k.layout, label: k.label, openings: Object.fromEntries(Object.entries(L.openings).map(([o, v]) => [o, { ...v, fronts: v.fronts.map((f) => ({ ...f, kind: k.front })) }])) });
const layoutOf = (key) => (LAYOUTS ??= (() => { const m = new Map(W4.layouts().map((l) => [l.key, l])); for (const k of Object.values(KINDS)) if (k.from) m.set(k.layout, turned(m.get(k.from), k)); return m; })()).get(key);

/** the unit's key: its bays in words, left to right (O open, O2 open with two shelves, S shutter, D2 two drawers) and widths */
export const shellKey = (bays) => bays.map((b) => `${bayWord(b)}${b.W}`).join('|');

/** one bay's contents on W4's layout: V3's own builder on a box of the bay's clear width plus two boards */
export function buildBay(b, cfg, clear, trim = 0) {
  const t = RULES.board.carcass, L = layoutOf(bayLayout(b));
  const opening = b.kind === 'open' ? 'None' : cfg.opening;
  const c = { layout: L.key, opening, maker: cfg.maker, H: cfg.H, W: r1(clear + 2 * t), D: cfg.D, hand: b.hand ?? 'L', shelves: b.shelves ?? 0 };
  const R0 = rulesOf(L, cfg.D);
  // the box is built a board wider than the bay's front where it meets a divider (each front covers half the divider): its
  // hinges are counted on the front as it is made, so the wide door's extra hinge starts where the real front passes it
  const R = trim ? { ...R0, hinge: { ...R0.hinge, wideOver: R0.hinge.wideOver + trim } } : R0;
  // the shell has a full top: each bay is built under one, so its holes keep clear of the shell's own joints
  const u = buildUnit(shaped(L, c), { ...cfgOf(c, L), top: 'full' }, R);
  if (b.kind === 'flapdown') fitFlap(u, R, c, trim);
  if (b.kind === 'liftup') fitLiftUp(u, R, c);
  return { u, R, L, c };
}

// a flap-down: two flap hinges at its bottom edge (cup in the front, plate on the bottom), a stay on the bay's side (two
// over FLAP.stay.oneUpTo or its weight), its handle or push latch at the top edge, a G-profile over it (FLAP, assumed)
function fitFlap(u, R, c, trim = 0) {
  const f = u.fronts.find((x) => x.kind === 'flap'), t = u.t ?? RULES.board.carcass, D = c.D, H = c.H, F = FLAP, hp = F.hinge.plate;
  const fw = f.w - trim, kg = r1((fw * f.h / 1e6) * F.kgm2), sides = fw > F.stay.oneUpTo || kg > F.stay.kg ? ['L', 'R'] : ['L'];
  for (const x of [f.x0 + F.hinge.fromEnds, f.x0 + f.w - F.hinge.fromEnds]) {
    u.holes.push({ part: f.id, purpose: 'flap hinge cup', at: [r1(x), r1(f.y0 + F.hinge.cupFromEdge), D], n: [0, 0, -1], dia: F.hinge.cupDia, depth: F.hinge.cupDepth });
    for (const z of [D - hp.fromFront, D - hp.fromFront - hp.spacing]) u.holes.push({ part: 'bottom', purpose: 'flap hinge plate', at: [r1(x), t, z], n: [0, 1, 0], dia: hp.dia, depth: hp.depth });
  }
  const v = r1(H - t - F.stay.fromTop);
  for (const s of sides) {
    for (const uu of F.stay.u) u.side[s].holes.push({ purpose: 'flap stay', u: uu, v, dia: F.stay.dia, depth: F.stay.depth });
    const x = s === 'L' ? f.x0 + F.stay.arm.fromEdge : f.x0 + f.w - F.stay.arm.fromEdge;
    u.holes.push({ part: f.id, purpose: 'flap stay arm', at: [r1(x), r1(f.y0 + f.h - F.stay.arm.fromTop), D], n: [0, 0, -1], dia: F.stay.arm.dia, depth: F.stay.arm.depth });
  }
  topGrip(u, R, c, f, 'top');
  u.flap = { kg, hinges: F.hinge.n, stays: sides.length, sides };
}
// a lift-up: K11's stay lift is fitted by the builder; on a floor unit its grip is at the bottom edge (the builder puts a
// handle there), a push latch under it on the bottom, or a G-profile under it (the front moved up by the channel)
function fitLiftUp(u, R, c) {
  const f = u.fronts.find((x) => x.kind === 'lift');
  if (c.opening === 'G-profile') {
    const dy = R.gprofile.h;
    f.y0 = r1(f.y0 + dy);
    for (const h of u.holes) if (h.part === f.id) h.at = [h.at[0], r1(h.at[1] + dy), h.at[2]];
  }
  topGrip(u, R, c, f, 'bottom');
}
// the grip of a front opening down (at its top) or up (at its bottom): a handle across it, a push latch on the box's top or
// bottom behind its middle, or a G-profile along that edge
function topGrip(u, R, c, f, edge) {
  const t = u.t ?? RULES.board.carcass, D = c.D, H = c.H, mid = r1(f.x0 + f.w / 2);
  u.latches ??= []; u.gprofiles ??= [];
  if (c.opening === 'Handle' && edge === 'top') {
    const y = r1(f.y0 + f.h - R.handle.fromTop), xs = [mid - R.handle.centres / 2, mid + R.handle.centres / 2];
    for (const x of xs) u.holes.push({ part: f.id, purpose: 'handle', at: [r1(x), y, D + RULES.board.front], n: [0, 0, 1], dia: R.handle.dia, depth: RULES.board.front });
    f.handle = { x0: r1(xs[0]), x1: r1(xs[1]), y };
  }
  if (c.opening === 'Push') {
    const top = edge === 'top', part = top ? 'top' : 'bottom', y = top ? H - t : t;
    for (const z of [D - 20, D - 20 - STORE.push.screws]) u.holes.push({ part, purpose: 'push latch', at: [mid, y, z], n: [0, top ? -1 : 1, 0], dia: STORE.push.dia, depth: STORE.push.depth });
    u.latches.push({ front: f.id, x: mid, y });
  }
  if (c.opening === 'G-profile') u.gprofiles.push(edge === 'top' ? { front: f.id, x0: f.x0, w: f.w, y0: r1(f.y0 + f.h), y1: r1(f.y0 + f.h + R.gprofile.h) } : { front: f.id, x0: f.x0, w: f.w, y0: r1(f.y0 - R.gprofile.h), y1: f.y0, under: true });
}

export function buildShell(cfg) {
  const t = RULES.board.carcass, tb = RULES.board.back, G = RULES.back.groove, J = RULES.joint, H = cfg.H, D = cfg.D;
  const bays = cfg.bays.map((b, i) => ({ ...b, i }));
  const W = bays.reduce((a, b) => a + b.W, 0), n = bays.length, floor = cfg.mount !== 'wall';
  const P = floor ? TVU.plinth.h : 0, foot = floor ? -P : 0;
  const parts = [], holes = [], notes = [], shifts = [], fronts = [], drawers = [], latches = [], gprofiles = [], hangers = [];
  const side = { L: { holes: [], notches: [] }, R: { holes: [], notches: [] } };
  const bz0 = G.fromRear + (G.width - tb) / 2, zDiv = r1(bz0 + tb), bx0 = t - G.depth + RULES.back.play;

  // ---------- the shell
  parts.push({ id: 'sideL', role: 'side', name: 'End side, left', board: t, box: [0, foot, 0, t, H, D], hand: 'L' });
  parts.push({ id: 'sideR', role: 'side', name: 'End side, right', board: t, box: [W - t, foot, 0, W, H, D], hand: 'R' });
  parts.push({ id: 'bottom', role: 'bottom', name: 'Bottom', board: t, box: [t, 0, 0, W - t, t, D], groove: { z0: G.fromRear, z1: G.fromRear + G.width, depth: G.depth } });
  parts.push({ id: 'top', role: 'top', name: 'Top', board: t, box: [t, H - t, 0, W - t, H, D], groove: { z0: G.fromRear, z1: G.fromRear + G.width, depth: G.depth, under: true } });
  parts.push({ id: 'back', role: 'back', name: 'Back', board: tb, box: [r1(bx0), r1(t - G.depth + RULES.back.play), r1(bz0), r1(W - bx0), r1(H - t + G.depth - RULES.back.play), r1(bz0 + tb)] });
  // the end sides' joints with the bottom and the top (the base box's, a full top's places)
  const sideHole = (s, purpose, u, v, dia, depth) => side[s].holes.push({ purpose, u: r1(u), v: r1(v), dia, depth });
  for (const [pid, y] of [['bottom', t / 2], ['top', H - t / 2]]) for (const { at, dowel } of jointPlaces(0, D)) for (const s of ['L', 'R']) {
    sideHole(s, 'joint bolt', at, y, J.bolt.dia, J.bolt.depth); sideHole(s, 'dowel', dowel, y, J.dowelFace.dia, J.dowelFace.depth);
    const xe = s === 'L' ? t : W - t, dir = s === 'L' ? 1 : -1, under = pid === 'top', face = under ? H - t : t;
    holes.push({ part: pid, purpose: 'joint cam', at: [xe + dir * J.cam.fromEdge, face, D - at], n: [0, under ? -1 : 1, 0], dia: J.cam.dia, depth: J.cam.depth });
    holes.push({ part: pid, purpose: 'joint bolt', at: [xe, y, D - at], n: [-dir, 0, 0], dia: J.boltEdge.dia, depth: J.boltEdge.depth });
    holes.push({ part: pid, purpose: 'dowel', at: [xe, y, D - dowel], n: [-dir, 0, 0], dia: J.dowelEdge.dia, depth: J.dowelEdge.depth });
  }

  // ---------- the dividers: one board between two bays, flush at the front, in front of the back, bottom to top
  const dividers = [];
  let a = 0;
  for (let i = 0; i < n - 1; i++) {
    a += bays[i].W; const xc = a, id = `div${i + 1}`;
    const p = { id, role: 'divider', name: `Divider ${i + 1}`, board: TVU.divider.board, box: [r1(xc - t / 2), t, zDiv, r1(xc + t / 2), H - t, D - TVU.divider.setback] };
    parts.push(p);
    const d = { id, xc, faces: { L: [], R: [] }, joints: 0 };
    // its joints: dowels and a bolt into the bottom and into the top, a cam in the divider's face (as the base box's partition)
    for (const [onto, y, ny] of [['bottom', t, -1], ['top', H - t, 1]]) for (const { at, dowel } of jointPlaces(TVU.divider.setback, D - zDiv)) {
      holes.push({ part: onto, purpose: 'joint bolt', at: [xc, y, D - at], n: [0, -ny, 0], dia: J.bolt.dia, depth: J.bolt.depth });
      holes.push({ part: onto, purpose: 'dowel', at: [xc, y, D - dowel], n: [0, -ny, 0], dia: J.dowelFace.dia, depth: J.dowelFace.depth });
      holes.push({ part: id, purpose: 'dowel', at: [xc, y, D - dowel], n: [0, ny, 0], dia: J.dowelEdge.dia, depth: J.dowelEdge.depth });
      const v = r1(y - ny * J.cam.fromEdge);
      holes.push({ part: id, purpose: 'joint cam', at: [xc - t / 2, v, D - at], n: [-1, 0, 0], dia: J.cam.dia, depth: J.cam.depth });
      d.faces.L.push({ purpose: 'joint cam', u: r1(at), v, dia: J.cam.dia, depth: J.cam.depth });
      d.joints++;
    }
    dividers.push(d);
  }

  // ---------- each bay: its contents from V3's builder, laid into the shell
  const faceOf = (i, s) => (s === 'L' ? (i === 0 ? { end: 'L' } : { div: dividers[i - 1], face: 'R' }) : (i === n - 1 ? { end: 'R' } : { div: dividers[i], face: 'L' }));
  const facing = (f) => (f.end ? null : f.div.faces[f.face === 'L' ? 'R' : 'L']);
  const meetFace = (h, o) => Math.hypot(h.u - o.u, h.v - o.v) < (h.dia + o.dia) / 2;
  const meets = (h, o) => Math.hypot(h.u - o.u, h.v - o.v) < (h.dia + o.dia) / 2 && !(h.purpose === 'shelf pin' && o.purpose === 'shelf pin' && Math.abs(h.u - o.u) < 0.01 && Math.abs(h.v - o.v) < 0.01) && h.depth + o.depth > t - TVU.web.least;
  const content = (h, H0) => !(['joint bolt', 'dowel'].includes(h.purpose) && (Math.abs(h.v - t / 2) < 0.01 || Math.abs(h.v - (H0 - t / 2)) < 0.01)) && h.purpose !== 'hanger screw';
  let x = 0;
  for (const b of bays) {
    const left = x, right = x + b.W; x = right;
    const inL = b.i === 0 ? t : left + t / 2, inR = b.i === n - 1 ? W - t : right - t / 2, clear = inR - inL, xv0 = inL - t;
    const trimL = b.i === 0 ? 0 : t / 2, trimR = b.i === n - 1 ? 0 : t / 2;
    // a door hinges where its plate meets nothing on the other face of a divider: the asked hand first (else the end side
    // nearest it), then the other
    const want = b.hand ?? (b.i === n - 1 ? 'R' : 'L');
    let built = null, tried = [];
    for (const hand of b.kind === 'shutter' ? [want, want === 'L' ? 'R' : 'L'] : [want]) {
      const B = buildBay({ ...b, hand }, cfg, clear, trimL + trimR);
      const plates = (s) => B.u.side[s].holes.filter((h) => h.purpose === 'hinge plate');
      const bad = ['L', 'R'].some((s) => { const f = faceOf(b.i, s), other = facing(f); return other && plates(s).some((h) => other.some((o) => meets(h, o))); });
      tried.push(hand); built = B; built.hand = hand;
      if (!bad) break;
    }
    if (b.kind === 'shutter' && built.hand !== want) notes.push(`bay ${b.i + 1}: the door hinged ${built.hand === 'L' ? 'left' : 'right'}, its plates clear of the next bay's holes`);
    const { u: vu } = built;
    b.hand = b.kind === 'shutter' ? built.hand : b.hand; b.layout = built.L.key; b.inL = r1(inL); b.inR = r1(inR); b.clear = r1(clear); b.xv0 = r1(xv0); b.trims = [trimL, trimR]; b.unit = vu; b.R = built.R; b.c = built.c;
    // its side holes onto the end side's or the divider's face
    for (const s of ['L', 'R']) {
      const f = faceOf(b.i, s), list = vu.side[s].holes.filter((h) => content(h, H)).map((h) => ({ ...h, bay: b.i }));
      if (f.end) { for (const h of list) side[f.end].holes.push(h); continue; }
      const other = facing(f), mine = f.div.faces[f.face];
      // the later bay's runners or shelf pins meeting the other face's holes: on their next system hole along the depth
      // (assumed), once; if they still meet, the check refuses the configuration
      for (const purpose of ['runner', 'shelf pin']) {
        const grp = list.filter((h) => h.purpose === purpose);
        if (!grp.some((h) => other.some((o) => meets(h, o)))) continue;
        for (const h of grp) h.u = r1(h.u + (h.u < D / 2 ? 1 : -1) * TVU.runnerOffset.step); // the front row back, the rear row forward
        shifts.push({ bay: b.i, divider: f.div.id, purpose, what: `${purpose} holes moved ${TVU.runnerOffset.step} mm along the depth on ${f.div.id}, clear of the other face` });
      }
      // a flap stay or a lift mechanism meeting a hole on the other face (a flap-down beside a lift-up or a drawer): the later
      // bay's on the nearest system hole down (or up) where nothing meets it; else the earlier bay's stay moves so (assumed);
      // if they still meet, the check refuses the configuration
      const STEPS = [-1, -2, -3, 1].map((k) => k * TVU.runnerOffset.step);
      const clearOf = (grp, dv, against, same) => grp.every((h) => { const g = { ...h, v: h.v + dv }; return !against.some((o) => meets(g, o)) && !same.some((o) => !grp.includes(o) && meetFace(g, o)); });
      const settle = (grp, against, same, bay, purpose) => {
        if (!grp.length || !grp.some((h) => against.some((o) => meets(h, o)))) return;
        const dv = STEPS.find((d) => clearOf(grp, d, against, same)); if (dv == null) return;
        for (const h of grp) h.v = r1(h.v + dv);
        shifts.push({ bay, divider: f.div.id, purpose, what: `${purpose} holes moved ${Math.abs(dv)} mm ${dv < 0 ? 'down' : 'up'} on ${f.div.id}, clear of the other face` });
      };
      for (const purpose of ['flap stay', 'lift mechanism']) settle(list.filter((h) => h.purpose === purpose), other, [...mine, ...list], b.i, purpose);
      settle(other.filter((h) => h.purpose === 'flap stay'), list, other, b.i - (f.face === 'R' ? 1 : -1), 'flap stay');
      for (const h of list) {
        // shelf pins at one place on both faces share one hole through the divider
        const twin = h.purpose === 'shelf pin' ? other.find((o) => o.purpose === 'shelf pin' && Math.abs(o.u - h.u) < 0.01 && Math.abs(o.v - h.v) < 0.01) : null;
        if (twin) { twin.through = true; twin.depth = t; continue; }
        mine.push(h);
      }
    }
    // its parts and holes: the box's own panels dropped, the rest moved into the shell
    const rid = (id) => `b${b.i + 1}.${id}`;
    for (const p of vu.parts) if (!BOX.has(p.id) && !BOX_ROLES.has(p.role)) parts.push({ ...p, id: rid(p.id), bay: b.i, box: [r1(p.box[0] + xv0), p.box[1], p.box[2], r1(p.box[3] + xv0), p.box[4], p.box[5]] });
    const frontOf = new Map(vu.fronts.map((f) => [f.id, f]));
    for (const h of vu.holes) {
      if (BOX.has(h.part)) { if ((h.purpose === 'push latch' && ['bottom', 'top'].includes(h.part)) || h.purpose === 'flap hinge plate') holes.push({ ...h, at: [r1(h.at[0] + xv0 + latchShift(vu, h, trimL, trimR)), h.at[1], h.at[2]], bay: b.i }); continue; }
      const f = frontOf.get(h.part);
      const dx = f ? (h.purpose === 'hinge cup' ? (f.hinge === 'L' ? trimL : -trimR) : (trimL - trimR) / 2) : 0;
      holes.push({ ...h, part: rid(h.part), at: [r1(h.at[0] + xv0 + dx), h.at[1], h.at[2]], bay: b.i });
    }
    for (const f of vu.fronts) {
      const g = { ...f, id: rid(f.id), bay: b.i, x0: r1(f.x0 + xv0 + trimL), w: r1(f.w - trimL - trimR), half: [!!trimL, !!trimR] };
      if (f.handle) g.handle = { ...f.handle, x0: r1(f.handle.x0 + xv0 + (trimL - trimR) / 2), x1: r1(f.handle.x1 + xv0 + (trimL - trimR) / 2) };
      if (f.kind === 'door') g.onDivider = (f.hinge === 'L' && trimL > 0) || (f.hinge === 'R' && trimR > 0);
      fronts.push(g);
      if (f.kind === 'drawer') drawers.push({ ...g, box: f.box ? { ...f.box } : null, xIn: r1(inL) });
    }
    for (const l of vu.latches ?? []) latches.push({ ...l, front: rid(l.front), x: r1(l.x + xv0 + latchShift(vu, { at: [l.x] }, trimL, trimR)) });
    for (const g of vu.gprofiles ?? []) gprofiles.push({ ...g, front: rid(g.front), bay: b.i });
    for (const nt of vu.notes ?? []) notes.push(`bay ${b.i + 1}: ${nt}`);
  }

  // ---------- on the floor: W2's plinth across the front (and the rear over 1,200), screwed up into the bottom
  if (floor) {
    const sb = TVU.plinth.setback ?? 0, screws = (z) => { const k = Math.max(2, Math.ceil((W - 2 * t) / TVU.plinth.screwEvery) + 1); for (let j = 0; j < k; j++) { const xs = t + TVU.plinth.screwIn + (j * (W - 2 * t - 2 * TVU.plinth.screwIn)) / (k - 1); holes.push({ part: 'bottom', purpose: 'plinth screw', at: [r1(xs), 0, r1(z)], n: [0, -1, 0], dia: TVU.plinth.dia, depth: t }); } };
    parts.push({ id: 'plinth', role: 'plinth', name: `Plinth, ${P} mm`, board: t, box: [t, -P, D - t - sb, W - t, 0, D - sb] }); screws(D - t / 2 - sb);
    if (W > TVU.plinth.rearOver) { parts.push({ id: 'plinthRear', role: 'plinth', name: `Plinth, rear, ${P} mm`, board: t, box: [t, -P, 0, W - t, 0, t] }); screws(t / 2); }
  } else {
    // hung: a hanger in each end side, and on a divider wherever two would be over the span apart (hangerPlaces); on a
    // divider its screws go a row below the divider's top joint cam
    const xs = hangerPlaces(bays.map((b) => b.W)) ?? [0, W], v = r1(H - t - TVU.hang.fromTop);
    for (const xh of xs) {
      const s = xh === 0 ? 'L' : xh === W ? 'R' : null, div = s ? null : dividers.find((d) => Math.abs(d.xc - xh) < 0.01);
      const vh = s ? v : r1(H - t - J.cam.fromEdge - RULES.system32.pitch);
      for (const sc of TVU.hang.screws) { const h = { purpose: 'hanger screw', u: r1(D - sc), v: vh, dia: TVU.hang.dia, depth: TVU.hang.depth }; if (s) side[s].holes.push(h); else div.faces.R.push(h); }
      hangers.push({ x: xh, on: s ? `end side ${s}` : div.id, v: vh, load: TVU.hang.load });
    }
  }

  // ---------- each end side as a part, with keys to compare it with every other
  for (const s of ['L', 'R']) {
    const sd = side[s], seen = new Set();
    sd.holes = sd.holes.filter((h) => { const k = `${h.purpose}:${h.u}:${h.v}`; if (seen.has(k)) return false; seen.add(k); return true; }).sort((p, q) => p.v - q.v || p.u - q.u);
    sd.groove = { u0: r1(D - G.fromRear - G.width), u1: r1(D - G.fromRear), depth: G.depth };
    sd.key = sideKey(sd, false, H); sd.turned = sideKey(sd, true, H); sd.part = s === 'L' ? sd.key : sd.turned; sd.symmetric = sd.key === sd.turned;
  }
  for (const d of dividers) for (const f of ['L', 'R']) d.faces[f].sort((p, q) => p.v - q.v || p.u - q.u);
  const moving = fronts.filter((f) => ['door', 'drawer', 'pullout', 'lift', 'flap'].includes(f.kind));
  return {
    loop: 'W5', layout: shellKey(bays), label: `TV unit, ${n} bays`, opening: cfg.opening, maker: cfg.maker, makerName: MAKERS[cfg.maker]?.name, mount: floor ? 'floor' : 'wall',
    H, W, D, t, tb, tf: RULES.board.front, plinth: P, sideFrom: foot, top: 'full', back: 'back', bottom: 'panel', legs: [], wall: !floor,
    parts, fronts, doors: fronts.filter((f) => f.kind === 'door'), drawers, moving, holes, side, dividers, hangers, latches, gprofiles, shifts, notes,
    bays: bays.map((b) => ({ i: b.i, W: b.W, kind: b.kind, lift: b.unit.lift ?? null, flap: b.unit.flap ?? null, n: b.n ?? null, shelves: b.shelves ?? 0, hand: b.hand ?? null, layout: b.layout, inL: b.inL, inR: b.inR, clear: b.clear, xv0: b.xv0, trims: b.trims, unit: b.unit, R: b.R, c: b.c })),
  };
}
/** where a hung shell's hangers go: the two end sides, and the fewest dividers that keep every two within the span; null
 *  when a bay is wider than the span (no divider to hang it from) */
export function hangerPlaces(widths) {
  const W = widths.reduce((a, x) => a + x, 0), divs = [];
  for (let a = 0, i = 0; i < widths.length - 1; i++) divs.push((a += widths[i]));
  const at = [0];
  while (W - at.at(-1) > TVU.hang.span + 0.5) {
    const next = divs.filter((x) => x > at.at(-1) && x - at.at(-1) <= TVU.hang.span + 0.5).at(-1);
    if (next == null) return null;
    at.push(next);
  }
  return [...at, W];
}
// a push latch sits behind a door's free edge: it moves with that edge when the edge is trimmed to half a divider
function latchShift(vu, h, trimL, trimR) {
  const x = h.at[0], f = vu.fronts.find((g) => g.kind === 'door' && x >= g.x0 - 1 && x <= g.x0 + g.w + 1);
  if (!f) return (trimL - trimR) / 2;
  return f.hinge === 'L' ? -trimR : trimL;
}
export { STORE };
