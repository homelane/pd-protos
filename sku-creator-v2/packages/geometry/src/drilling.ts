// Drilling for modular carcasses, from the Geometry IR. Construction rules
// find the joints, hinges, runners, handles and shelf supports geometrically,
// so any generator that tags its boards gets drilling for free.
//
// Panel frame: X runs along the panel's length from its lower end, Y along its
// width, both seen on face A. Face A is the face at the + side of the panel's
// thickness axis (right face of a side panel, top face of a bottom, outer face
// of a door); face B is the other. Edge holes enter at X0 / XL / Y0 / YW.
//
// All dimensions are typical System 32 conventions, not read from a CID or a
// hardware catalogue. Check them before sending files to a machine.

import { partExtent, type GeometryIR, type Part } from './ir.js';
import { hingesForWeight, partKg } from './loads.js';
import { hingesNeeded } from './standards.js';

export const DRILL_RULES = {
  system32: { pitch: 32, fromFront: 37, fromBack: 37, endClear: 96, faceBOffset: 16, dia: 5, depth: 12 },
  connector: { fromEnd: 37, extraOver: 600, dowelStep: 32, cam: { dia: 15, depth: 13, fromEdge: 34 }, bolt: { dia: 5, depth: 11 }, boltEdge: { dia: 8, depth: 34 }, dowelFace: { dia: 8, depth: 12 }, dowelEdge: { dia: 8, depth: 22 } },
  hinge: { cupDia: 35, cupDepth: 13, cupFromEdge: 22.5, fromEnds: 100, plate: { dia: 5, depth: 12, spacing: 32, fromFront: 37 } },
  runner: { dia: 5, depth: 12, fromFront: [37, 261, 485], height: 30 },
  handle: { dia: 5, ccLess: 32 },
} as const;

type V3 = [number, number, number];
type Side = 'A' | 'B' | 'X0' | 'XL' | 'Y0' | 'YW';
export type DrillPurpose = 'joint cam' | 'joint bolt' | 'dowel' | 'hinge cup' | 'hinge plate' | 'shelf pin' | 'runner' | 'handle';

export interface DrillOp {
  purpose: DrillPurpose; side: Side; side_label: string; x: number; y: number; dia: number; depth: number;
  /** where the hole is in the assembled unit (x centred, y up, z from the back), for drawing it on the elevation */
  at: [number, number, number];
}
export interface DrilledPanel {
  ref: string;            // unique label, e.g. "Side panel (left)"
  name: string; group: string;
  length: number; width: number; thickness: number;
  face_a: string; face_b: string;
  ops: DrillOp[];
  /** the assembled unit's axes (0 x, 1 y, 2 z) its thickness, length and width lie on: which way each hole goes in */
  axes?: { t: number; l: number; w: number };
  /** the model part it is (its id in this build), so a hole and a drill sheet are found on the canvas */
  part?: string;
}
/** A problem the review rules found: two holes that collide, or a hinge that lands on a shelf. */
export interface DrillIssue {
  level: 'error' | 'warning';
  /** panel ref, and the spot in that panel's frame */
  panel: string; x: number; y: number;
  /** the same spot in the assembled unit */
  at: [number, number, number];
  message: string;
}
/** One hinge as a reviewer sees it: which door, which edge, how far up. */
export interface HingeMark { door: string; edge: 'left' | 'right'; index: number; from_bottom: number; at: [number, number, number]; plate_on: string | null }
/** A hinged door in the assembled unit, for drawing its swing and hinges on the elevation. */
export interface HingedDoor {
  ref: string; edge: 'left' | 'right'; x0: number; x1: number; y0: number; y1: number;
  /** how its hinge edge sits on the panel behind (the hinge's crank follows it: Hettich, Blum): over the whole edge, over
   *  half of a partition another door shares, or inside the carcass */
  overlay?: 'full' | 'half' | 'inset';
  /** it opens in front of drawers inside the unit, so it needs a wide-angle hinge to clear them (Blum, Hettich) */
  wide?: boolean;
  /** what it weighs, kg, as the heaviest front board on the specification (loads.ts) */
  kg?: number;
  /** it opens by a push (push to open): unsprung hinges and a push unit (Blum TIP-ON, Hettich Push to open) */
  push?: boolean;
}
export interface Drilling {
  panels: DrilledPanel[];
  doors: HingedDoor[];
  summary: { purpose: DrillPurpose; count: number }[];
  hinges: number;
  hinge_marks: HingeMark[];
  issues: DrillIssue[];
  notes: string[];
}

const FACE: Record<number, [string, string]> = { 0: ['right face', 'left face'], 1: ['top face', 'underside'], 2: ['front face', 'back face'] };
const ENDS: Record<number, [string, string]> = { 0: ['left end', 'right end'], 1: ['bottom edge', 'top edge'], 2: ['back edge', 'front edge'] };
const JOINTED = new Set(['carcass']);
const TOL = 0.6;
const r1 = (x: number) => Math.round(x * 10) / 10;

interface Frame { p: Part; min: V3; max: V3; t: number; l: number; w: number; L: number; W: number; T: number; ops: DrillOp[]; ref: string }

function frame(p: Part): Frame {
  const e = partExtent(p);
  const d = [0, 1, 2].map((i) => e.max[i] - e.min[i]);
  const t = d.indexOf(Math.min(...d));
  const [a, b] = [0, 1, 2].filter((i) => i !== t);
  const [l, w] = d[a] >= d[b] ? [a, b] : [b, a];
  return { p, min: e.min as V3, max: e.max as V3, t, l, w, L: d[l], W: d[w], T: d[t], ops: [], ref: p.cut!.name };
}

const overlap = (a0: number, a1: number, b0: number, b1: number) => [Math.max(a0, b0), Math.min(a1, b1)] as const;

/** Add a face hole at a world point, entering from the + or - side of the panel's thickness axis. */
function faceHole(f: Frame, world: V3, fromPlus: boolean, purpose: DrillPurpose, dia: number, depth: number) {
  f.ops.push({
    purpose, side: fromPlus ? 'A' : 'B', side_label: FACE[f.t][fromPlus ? 0 : 1],
    x: r1(world[f.l] - f.min[f.l]), y: r1(world[f.w] - f.min[f.w]), dia, depth, at: world.map(r1) as V3,
  });
}

/** What a face hole at a world point would meet: 'same' when that hole is there already (it is drilled once), 'clash'
 *  when it would overlap another hole on that face or meet one from the other face inside the board, else null. */
function meets(f: Frame, world: V3, fromPlus: boolean, purpose: DrillPurpose, dia: number, depth: number): 'same' | 'clash' | null {
  const side = fromPlus ? 'A' : 'B', x = world[f.l] - f.min[f.l], y = world[f.w] - f.min[f.w];
  for (const o of f.ops) {
    if (o.side !== 'A' && o.side !== 'B') continue;
    const dist = Math.hypot(o.x - x, o.y - y);
    if (o.side === side) {
      if (o.purpose === purpose && o.dia === dia && dist < 0.6) return 'same';
      if (dist < (o.dia + dia) / 2 + 1) return 'clash';
    } else if (dist < (o.dia + dia) / 2 && o.depth + depth > f.T - 1) return 'clash';
  }
  return null;
}

/** Add an edge hole into the panel end that lies at the min or max of `axis` (l or w), at a world point. */
function edgeHole(f: Frame, axis: number, atMax: boolean, world: V3, purpose: DrillPurpose, dia: number, depth: number) {
  const isL = axis === f.l;
  const side: Side = isL ? (atMax ? 'XL' : 'X0') : (atMax ? 'YW' : 'Y0');
  f.ops.push({
    purpose, side, side_label: ENDS[axis][atMax ? 1 : 0],
    x: isL ? r1(atMax ? f.L : 0) : r1(world[f.l] - f.min[f.l]),
    y: isL ? r1(world[f.w] - f.min[f.w]) : r1(atMax ? f.W : 0),
    dia, depth, at: world.map(r1) as V3,
  });
}

function connectorPositions(a: number, b: number): { at: number; dowel: number }[] {
  const R = DRILL_RULES.connector;
  const len = b - a;
  // a narrow rail (a 100 mm ripper) takes one connector and one dowel per joint: two sets would overlap
  if (len < 2 * (R.fromEnd + R.dowelStep) + 10) {
    const at = a + Math.min(R.fromEnd, len / 3);
    return [{ at, dowel: Math.min(at + R.dowelStep, b - 9) }];
  }
  const out = [{ at: a + R.fromEnd, dowel: a + R.fromEnd + R.dowelStep }, { at: b - R.fromEnd, dowel: b - R.fromEnd - R.dowelStep }];
  if (len > R.extraOver) out.push({ at: (a + b) / 2, dowel: (a + b) / 2 + R.dowelStep });
  return out;
}

/** Hinges a door takes: what its height and width need (the standard's table, one more past 600 mm wide) or what its
 *  weight needs (Hettich, Blum past 22 kg), whichever is more (PD, 28 Oct 2026: load-bearing to the industry's standards).
 *  Past the makers' charts, one more for every 5 kg. Drilling, costing and the hardware line all take this count. */
export function hingesFor(h: number, w: number, kg = 0): number {
  const byWeight = kg > 0 ? hingesForWeight(kg, w) ?? 7 + Math.ceil((kg - 32) / 5) + (w > 600.5 ? 1 : 0) : 0;
  return Math.max(hingesNeeded(h, w), byWeight);
}
/** What a door weighs, kg, as the drilling and the generator both weigh it: its own parts (its board, or a frame's pane)
 *  inside its outline, a board as HDHMR (metal profiles are not weighed). */
export function doorKg(parts: Part[], of: string | undefined, self: Part | null, x0: number, x1: number, y0: number, y1: number): number {
  return r1(parts.filter((p) => !p.context && (p === self || (!!of && p.of === of)) && p.at[0] >= x0 - 5 && p.at[0] <= x1 + 5 && p.at[1] >= y0 - 5 && p.at[1] <= y1 + 5)
    .reduce((s, p) => s + partKg(p, doorBoard), 0));
}
/** a door weighed as HDHMR, the heaviest front board on the specification, so its hinges hold whatever board it is */
const doorBoard = (slot: string | undefined) => (slot === 'shutter' ? 'hdhmr' : 'bwr-plywood');

/** Hinge heights up a door of this height, from its bottom edge (before any 32 mm grid snapping). A short door takes its
 *  two hinges nearer its ends, 120 mm apart where it can and never under 50 mm from an end, as the hinge makers show. */
export function hingeLayout(h: number, n = hingesNeeded(h, 0)): number[] {
  const e = Math.max(50, Math.min(DRILL_RULES.hinge.fromEnds, (h - 120) / 2));
  return Array.from({ length: n }, (_, i) => e + (i * (h - 2 * e)) / (n - 1));
}

export function drilling(ir: GeometryIR): Drilling {
  const notes: string[] = [];
  const boards = ir.parts.filter((p) => p.cut && !p.context && (['carcass', 'shelf', 'front', 'drawer', 'back', 'plinth'].includes(p.cut.group)
    || (p.cut.group === 'profile' && p.cut.hinge))).map(frame);
  // unique, readable refs: "Side panel (left)", "Shutter 2"
  const byName = new Map<string, Frame[]>();
  for (const f of boards) byName.set(f.ref, [...(byName.get(f.ref) ?? []), f]);
  for (const [name, fs] of byName) {
    if (fs.length === 1) continue;
    if (fs.length === 2) {
      // name the pair by the axis they are furthest apart on
      const mid = (f: Frame, i: number) => (f.min[i] + f.max[i]) / 2;
      const axis = [0, 1, 2].sort((i, j) => Math.abs(mid(fs[1], j) - mid(fs[0], j)) - Math.abs(mid(fs[1], i) - mid(fs[0], i)))[0];
      const [lo, hi] = mid(fs[0], axis) < mid(fs[1], axis) ? fs : [fs[1], fs[0]];
      const words = axis === 0 ? ['left', 'right'] : axis === 1 ? ['lower', 'upper'] : ['rear', 'front'];
      lo.ref = `${name} (${words[0]})`; hi.ref = `${name} (${words[1]})`;
    } else fs.sort((p, q) => p.min[0] - q.min[0] || p.min[1] - q.min[1]).forEach((f, i) => { f.ref = `${name} ${i + 1}`; });
  }
  const all = boards;
  const centre: V3 = [0, 1, 2].map((i) => {
    const xs = all.filter((f) => JOINTED.has(f.p.cut!.group)).flatMap((f) => [f.min[i], f.max[i]]);
    return xs.length ? (Math.min(...xs) + Math.max(...xs)) / 2 : 0;
  }) as V3;

  // 1. carcass joints: an edge of A butting the face of B -> cam + bolt + dowel
  const carc = all.filter((f) => JOINTED.has(f.p.cut!.group));
  const R = DRILL_RULES.connector;
  let dowelled = 0;
  for (const A of carc) for (const B of carc) {
    if (A === B || A.t === B.t || (A.p.cut!.module ?? '') !== (B.p.cut!.module ?? '')) continue;
    const tb = B.t;
    const atBmin = Math.abs(A.max[tb] - B.min[tb]) < TOL, atBmax = Math.abs(A.min[tb] - B.max[tb]) < TOL;
    if (!atBmin && !atBmax) continue;
    const ta = A.t, r = 3 - ta - tb;
    // A's thickness must sit within B's face, and they must run together along r
    if (A.min[ta] < B.min[ta] - TOL || A.max[ta] > B.max[ta] + TOL) continue;
    const [o0, o1] = overlap(A.min[r], A.max[r], B.min[r], B.max[r]);
    if (o1 - o0 < 50) continue;
    const aMid = (A.min[ta] + A.max[ta]) / 2;
    const contact = atBmin ? B.min[tb] : B.max[tb];
    const camFromPlus = centre[ta] > aMid; // cam on A's inner face
    const P = (v: number, along: number): V3 => { const q: V3 = [0, 0, 0]; q[ta] = aMid; q[tb] = v; q[r] = along; return q; };
    const camAtFor = (at: number): V3 => { const cp = P(contact + (atBmin ? -R.cam.fromEdge : R.cam.fromEdge), at); cp[ta] = camFromPlus ? A.max[ta] : A.min[ta]; return cp; };
    // a panel jointed on two adjacent edges would get two connectors in the same corner: step one along by 32. A spot
    // is taken when a hole is there on either face (measured along the face: holes from the two faces meet inside the
    // board), for the connector and for its dowel (19 Oct 2026, the System 32 standard found both clashing)
    const busy = (f: Frame, world: V3, dia: number) => f.ops.some((op) => {
      const d = [0, 1, 2].filter((i) => i !== f.t).map((i) => op.at[i] - world[i]);
      return Math.hypot(d[0], d[1]) < (op.dia + dia) / 2 + 2;
    });
    let placed = 0;
    for (const pos of connectorPositions(o0, o1)) {
      const mid = (o0 + o1) / 2, sgn = pos.at < mid ? 1 : -1;
      const dowelFor = (a2: number) => Math.min(Math.max(pos.dowel + (a2 - pos.at), o0 + 9), o1 - 9);
      const free = [0, 32, 64, 96].map((k) => sgn * k).find((k) => {
        const a2 = pos.at + k;
        return a2 > o0 + 9 && a2 < o1 - 9 && !busy(A, camAtFor(a2), R.cam.dia) && !busy(B, P(contact, a2), R.dowelFace.dia)
          && !busy(B, P(contact, dowelFor(a2)), R.dowelFace.dia);
      });
      // a short joint with no free spot for a second connector keeps the one it has, rather than drill into another hole
      if (free === undefined && placed > 0) continue;
      // no spot at all where a connector's cam is clear of the others (a narrow piece jointed on several edges, as a
      // small open box's back): the joint is dowelled and glued, as a fitter does it
      if (free === undefined) {
        const d2 = [0, 32, -32, 64, -64].map((k) => Math.min(Math.max(pos.dowel + k, o0 + 9), o1 - 9)).find((a2) => !busy(B, P(contact, a2), R.dowelFace.dia));
        if (d2 !== undefined) {
          faceHole(B, P(contact, d2), atBmax, 'dowel', R.dowelFace.dia, R.dowelFace.depth);
          edgeHole(A, tb, atBmin, P(contact, d2), 'dowel', R.dowelEdge.dia, R.dowelEdge.depth);
          dowelled++;
        }
        placed++;
        continue;
      }
      const shift = free ?? 0;
      placed++;
      const at = pos.at + shift;
      // the dowel goes beside the bolt, clear of it; on a short joint (a 68 mm tray side) the end clamp pushed it onto the
      // bolt (25 Nov 2026, Module Analytics' QC): it goes to the bolt's other side, and where there is no room on either,
      // the joint keeps its bolt and cam with no dowel rather than drill one hole into another
      const clear = (d: number) => Math.abs(d - at) >= (R.boltEdge.dia + R.dowelEdge.dia) / 2 + 2 && !busy(B, P(contact, d), R.dowelFace.dia);
      const clamp = (d: number) => Math.min(Math.max(d, o0 + 9), o1 - 9);
      const dowel = [clamp(pos.dowel + shift), clamp(at - (pos.dowel - pos.at))].find(clear);
      // B: bolt + dowel into its face
      faceHole(B, P(contact, at), atBmax, 'joint bolt', R.bolt.dia, R.bolt.depth);
      if (dowel !== undefined) faceHole(B, P(contact, dowel), atBmax, 'dowel', R.dowelFace.dia, R.dowelFace.depth);
      // A: bolt passage + dowel into its end, cam housing on its inner face
      edgeHole(A, tb, atBmin, P(contact, at), 'joint bolt', R.boltEdge.dia, R.boltEdge.depth);
      if (dowel !== undefined) edgeHole(A, tb, atBmin, P(contact, dowel), 'dowel', R.dowelEdge.dia, R.dowelEdge.depth);
      faceHole(A, camAtFor(at), camFromPlus, 'joint cam', R.cam.dia, R.cam.depth);
    }
  }

  // vertical panels (sides, partitions) that hardware can fix to
  const uprights = carc.filter((f) => f.t === 0);
  const S = DRILL_RULES.system32;

  // 2. System 32 rows for internals' shelf pins on wardrobe sides and partitions
  let skippedPins = 0;
  for (const f of uprights.filter((u) => u.p.cut!.lineBore)) {
    const both = f.p.cut!.lineBore === 'both';
    const inner = centre[0] > (f.min[0] + f.max[0]) / 2;
    const faces = both ? [true, false] : [inner];
    for (const plus of faces) {
      const offset = both && !plus ? S.faceBOffset : 0;
      for (let y = f.min[1] + S.endClear + offset; y <= f.max[1] - S.endClear; y += S.pitch) {
        for (const z of [f.max[2] - S.fromFront, f.min[2] + S.fromBack]) {
          const at: V3 = [plus ? f.max[0] : f.min[0], y, z];
          // a line hole where a connector or a hole from the other face already is, is left out
          if (meets(f, at, plus, 'shelf pin', S.dia, S.depth)) { skippedPins++; continue; }
          faceHole(f, at, plus, 'shelf pin', S.dia, S.depth);
        }
      }
    }
  }

  // 3. adjustable shelves inside a carcass: five pin positions on the 32 grid around each. A partition with shelves on
  // both faces takes its second face's rows half a pitch (16 mm) along, so the 12 mm holes from the two faces never
  // meet inside the 18 mm board (System 32: face B offset)
  const shelves = all.filter((f) => f.p.cut!.group === 'shelf');
  const uprightAt = (sh: Frame, end: 0 | 1) => {
    const x = end ? sh.max[0] : sh.min[0];
    return uprights.find((f) => (end ? Math.abs(f.min[0] - x) : Math.abs(f.max[0] - x)) < 3
      && f.min[1] <= sh.min[1] && f.max[1] >= sh.max[1] && !f.p.cut!.lineBore);
  };
  const twoFaced = new Set(uprights.filter((u) => shelves.some((sh) => uprightAt(sh, 0) === u) && shelves.some((sh) => uprightAt(sh, 1) === u)));
  for (const sh of shelves) {
    for (const end of [0, 1] as const) {
      const u = uprightAt(sh, end);
      if (!u) continue;
      const base = u.min[1] + S.endClear + (end && twoFaced.has(u) ? S.faceBOffset : 0);
      const k0 = Math.round((sh.min[1] - 6 - base) / S.pitch);
      for (let k = k0 - 2; k <= k0 + 2; k++) {
        const y = base + k * S.pitch;
        if (y < u.min[1] + 40 || y > u.max[1] - 40) continue;
        for (const z of [u.max[2] - S.fromFront, Math.max(u.min[2] + S.fromBack, sh.min[2] + S.fromBack)]) {
          // a pin position two shelves share is drilled once; one on a connector, or meeting a hole from the other
          // face, is left out: the shelf keeps its other positions (five on the grid)
          const at: V3 = [end ? u.min[0] : u.max[0], y, z], m = meets(u, at, !end, 'shelf pin', S.dia, S.depth);
          if (m === 'clash') skippedPins++;
          if (m) continue;
          faceHole(u, at, !end, 'shelf pin', S.dia, S.depth);
        }
      }
    }
  }

  // 4. hinges: cups in the door, mounting-plate holes in the panel behind the hinge edge
  const H = DRILL_RULES.hinge;
  let hinges = 0;
  const marks: HingeMark[] = [];
  const doors: HingedDoor[] = [];
  const issues: DrillIssue[] = [];
  const issue = (level: DrillIssue['level'], f: Frame, world: V3, message: string) =>
    issues.push({ level, panel: f.ref, x: r1(world[f.l] - f.min[f.l]), y: r1(world[f.w] - f.min[f.w]), at: world.map(r1) as V3, message });
  // fixed horizontal boards a hinge plate could land on: shelves, tops, bottoms, rails
  const horizontals = all.filter((f) => f.t === 1 && ['carcass', 'shelf'].includes(f.p.cut!.group));
  let droppedPins = 0, movedHinges = 0;
  let aluDoors = 0;
  for (const door of all.filter((f) => (f.p.cut!.group === 'front' || f.p.cut!.group === 'profile') && f.p.cut!.hinge)) {
    const left = door.p.cut!.hinge === 'left';
    const alu = door.p.cut!.group === 'profile';
    if (alu) aluDoors++;
    const edgeX = left ? door.min[0] : door.max[0];
    const h = door.max[1] - door.min[1], w = door.max[0] - door.min[0];
    // its own parts: the board, or a frame and its pane, inside its outline
    // weighed across its leaf (an aluminium door's hinge stile is only its edge; its pane is the weight)
    const leafW = door.p.cut!.leafWidth;
    const [lx0, lx1] = alu && !leafW ? [-Infinity, Infinity] : leafW ? (left ? [door.min[0], door.min[0] + leafW] : [door.max[0] - leafW, door.max[0]]) : [door.min[0], door.max[0]];
    const kg = doorKg(ir.parts, door.p.of, door.p, lx0, lx1, door.min[1], door.max[1]);
    const n = hingesFor(h, w, kg);
    hinges += n;
    let ys = hingeLayout(h, n).map((dy) => door.min[1] + dy);
    const cupX = edgeX + (left ? H.cupFromEdge : -H.cupFromEdge);
    const behind = uprights
      .filter((u) => u.min[1] <= door.max[1] && u.max[1] >= door.min[1] && Math.abs(u.max[2] - door.min[2]) < 30
        && edgeX > u.min[0] - 30 && edgeX < u.max[0] + 30)
      .sort((p, q) => Math.abs((p.min[0] + p.max[0]) / 2 - edgeX) - Math.abs((q.min[0] + q.max[0]) / 2 - edgeX))[0];
    if (!behind) notes.push(`${door.ref}: no side or partition behind its hinge edge, so no plate holes. Add a partition or change the hinge side.`);
    if (behind) {
      const plus = left;
      const face = plus ? 'A' : 'B';
      // System 32: on a line-bored panel the plate screws into the line holes, so each hinge sits midway
      // between two of them (plate holes 32 apart); elsewhere it keeps the even spacing
      const row = behind.p.cut!.lineBore ? behind.ops.filter((o) => o.purpose === 'shelf pin' && o.side === face).map((o) => o.at[1]) : [];
      if (row.length) {
        const grid = [...new Set(row)].sort((a, b) => a - b);
        const mids = grid.slice(1).map((g, i) => (g + grid[i]) / 2).filter((m, i) => grid[i + 1] - grid[i] === S.pitch);
        ys = ys.map((y) => mids.reduce((best, m) => (Math.abs(m - y) < Math.abs(best - y) ? m : best), mids[0] ?? y));
      }
      // a hinge whose plate would land on a fixed board (a top, a bottom, a fixed shelf) moves along the door a pitch at
      // a time, toward its middle, until the plate is clear of it, as a fitter sets it
      const side0 = left ? behind.max[0] : behind.min[0], middle = (door.min[1] + door.max[1]) / 2;
      const onFixed = (y: number) => horizontals.some((hz) => hz !== behind && hz.p.cut!.group === 'carcass'
        && (left ? Math.abs(hz.min[0] - side0) < 3 : Math.abs(hz.max[0] - side0) < 3)
        && hz.max[2] > behind.max[2] - H.plate.fromFront - 20 && hz.min[1] < y + 26 && hz.max[1] > y - 26);
      ys = ys.map((y) => {
        if (!onFixed(y)) return y;
        for (let k = 1; k <= 8; k++) {
          const y2 = y + Math.sign(middle - y || 1) * k * S.pitch;
          if (y2 - H.plate.spacing / 2 < door.min[1] + 40 || y2 + H.plate.spacing / 2 > door.max[1] - 40) break;
          if (!onFixed(y2)) { movedHinges++; return y2; }
        }
        return y;
      });
      // doors hung on both faces of one partition, or two doors on one face: keep this door's plate holes clear of the others
      const other = behind.ops.filter((o) => o.purpose === 'hinge plate').map((o) => o.at[1]);
      // (a plate's two holes are a pitch apart, so one pitch along lands a hole on the other's: step two or more)
      const clear = (y: number) => [-H.plate.spacing / 2, H.plate.spacing / 2].every((dy) => other.every((oy) => Math.abs(oy - (y + dy)) >= 10));
      ys = ys.map((y) => [0, 2, -2, 3, -3, 4, -4].map((k) => y + k * S.pitch)
        .find((y2) => clear(y2) && y2 - H.plate.spacing / 2 > door.min[1] + 40 && y2 + H.plate.spacing / 2 < door.max[1] - 40) ?? y);
    }
    const leaf = door.p.cut!.leafWidth ?? door.max[0] - door.min[0];
    // the crank follows how far the door's hinge edge covers the panel behind: all of it, half of a shared partition, or
    // none (the door inside the carcass)
    const cover = behind ? (left ? behind.max[0] - door.min[0] : door.max[0] - behind.min[0]) : 18;
    const overlay = behind && (door.max[2] <= behind.max[2] + 1 || cover <= 3) ? 'inset' : behind && cover < behind.T - 3 ? 'half' : 'full';
    const wide = all.some((f) => f.p.cut!.group === 'drawer' && f.min[0] < door.max[0] - 5 && f.max[0] > door.min[0] + 5 && f.min[1] < door.max[1] && f.max[1] > door.min[1] && f.max[2] <= door.min[2] + 1);
    const push = (ir.metrics.push_open ?? 0) > 0 || /push(ed)?\s*(to\s*)?open|tip[- ]?on/i.test(`${door.ref} ${door.p.of ?? ''}`);
    doors.push({ ref: door.ref, edge: left ? 'left' : 'right', x0: r1(left ? door.min[0] : door.max[0] - leaf), x1: r1(left ? door.min[0] + leaf : door.max[0]), y0: r1(door.min[1]), y1: r1(door.max[1]), overlay, wide, kg, push });
    ys.forEach((y, i) => marks.push({ door: door.ref, edge: left ? 'left' : 'right', index: i + 1, from_bottom: r1(y - door.min[1]), at: [r1(cupX), r1(y), r1(door.min[2])], plate_on: behind?.ref ?? null }));
    for (let i = 1; i < ys.length; i++) {
      if (ys[i] - ys[i - 1] < 90) issue('warning', door, [cupX, ys[i], door.min[2]], `${door.ref}: hinges ${i} and ${i + 1} are only ${r1(ys[i] - ys[i - 1])} mm apart. The door is too short for ${n} hinges at ${H.fromEnds} mm from the ends.`);
    }
    for (const y of ys) {
      if (!alu) faceHole(door, [cupX, y, door.min[2]], false, 'hinge cup', H.cupDia, H.cupDepth);
      if (behind) {
        // the plate needs about 26 mm of clear panel above and below its centre at the front
        const plateSide = left ? behind.max[0] : behind.min[0];
        const hit = horizontals.find((hz) => hz !== behind
          && (left ? Math.abs(hz.min[0] - plateSide) < 3 : Math.abs(hz.max[0] - plateSide) < 3)
          && hz.max[2] > behind.max[2] - H.plate.fromFront - 20
          && hz.min[1] < y + 26 && hz.max[1] > y - 26);
        const fixed = hit?.p.cut!.group === 'carcass';
        if (hit) issue(fixed ? 'error' : 'warning', behind, [plateSide, y, behind.max[2] - H.plate.fromFront],
          `${door.ref}: the hinge ${r1(y - door.min[1])} mm up the door lands on ${hit.ref} (${r1(hit.min[1])} to ${r1(hit.max[1])} mm above the floor). ${fixed
            ? `Its mounting plate can't be fixed to ${behind.ref} there: move the hinge or the board.`
            : 'The shelf is adjustable: set it one hole up or down, or move the hinge.'}`);
        const plus = left; // the plate goes on the face that looks into the door's side of the panel
        const faceX = plus ? behind.max[0] : behind.min[0];
        for (const dy of [-H.plate.spacing / 2, H.plate.spacing / 2]) {
          const at: V3 = [faceX, y + dy, behind.max[2] - H.plate.fromFront];
          // a line hole already in that spot takes the plate screw: relabel it rather than drill twice
          const shared = behind.ops.find((o) => o.purpose === 'shelf pin' && o.side === (plus ? 'A' : 'B')
            && Math.abs(o.at[1] - at[1]) < 0.6 && Math.abs(o.at[2] - at[2]) < 0.6);
          if (shared) shared.purpose = 'hinge plate';
          else {
            // an adjustable shelf's pin position under the plate is left out: the shelf keeps its other positions
            const face = plus ? 'A' : 'B';
            const before = behind.ops.length;
            // and one on the other face that would meet the plate's screw inside the board
            behind.ops = behind.ops.filter((o) => !(o.purpose === 'shelf pin' && (o.side === face
              ? Math.hypot(o.at[1] - at[1], o.at[2] - at[2]) < (o.dia + H.plate.dia) / 2 + 1
              : (o.side === 'A' || o.side === 'B') && Math.hypot(o.at[1] - at[1], o.at[2] - at[2]) < (o.dia + H.plate.dia) / 2 && o.depth + H.plate.depth > behind.T - 1)));
            droppedPins += before - behind.ops.length;
            faceHole(behind, at, plus, 'hinge plate', H.plate.dia, H.plate.depth);
          }
        }
      }
    }
  }
  if (aluDoors) notes.push(`${aluDoors} aluminium-frame door${aluDoors > 1 ? 's' : ''}: hinge cups come machined in the profile; only the mounting-plate holes in the carcass are drilled here.`);
  if (dowelled) notes.push(`${dowelled} joint${dowelled > 1 ? 's' : ''} dowelled and glued: no room for a connector's cam beside the others on a narrow piece.`);
  if (droppedPins) notes.push(`${droppedPins} shelf-pin position${droppedPins > 1 ? 's' : ''} left out where a hinge plate sits; the shelves keep their other positions.`);
  if (skippedPins) notes.push(`${skippedPins} shelf-pin position${skippedPins > 1 ? 's' : ''} left out where a connector or a hole from the other face is; the shelves keep their other positions.`);
  if (movedHinges) notes.push(`${movedHinges} hinge${movedHinges > 1 ? 's' : ''} moved along the door, a pitch at a time, so the plate is clear of a fixed board.`);
  const flaps = all.filter((f) => f.p.cut!.group === 'front' && !f.p.cut!.hinge && /flap/i.test(f.p.cut!.name));
  if (flaps.length) notes.push('Lift-up flaps: drill for the lift fitting from its own template; not included.');

  // 5. drawer runners on the panel beside each drawer box side
  const RN = DRILL_RULES.runner;
  // a box's sides: a wooden box's boards, or a metal-sided system's (InnoTech), which are not cut but set the runner rows
  const boxSides = [...all.filter((f) => f.p.cut!.group === 'drawer' && /side/i.test(f.p.cut!.name)),
    ...ir.parts.filter((p) => p.cut && !p.context && p.cut.group === 'hardware' && /drawer side/i.test(p.cut.name)).map(frame)];
  for (const ds of boxSides) {
    const onLeft = (ds.min[0] + ds.max[0]) / 2 < centre[0];
    const u = uprights
      .filter((f) => f.min[1] <= ds.min[1] && f.max[1] >= ds.max[1] && (onLeft ? f.max[0] <= ds.min[0] + TOL && ds.min[0] - f.max[0] < 30 : f.min[0] >= ds.max[0] - TOL && f.min[0] - ds.max[0] < 30))
      .sort((p, q) => (onLeft ? ds.min[0] - p.max[0] - (ds.min[0] - q.max[0]) : p.min[0] - ds.max[0] - (q.min[0] - ds.max[0])))[0];
    if (!u) continue;
    const y = ds.min[1] + RN.height;
    const runnerLen = ds.max[2] - ds.min[2];
    for (const dz of RN.fromFront) {
      if (dz > runnerLen) continue;
      faceHole(u, [onLeft ? u.max[0] : u.min[0], y, u.max[2] - dz], onLeft, 'runner', RN.dia, RN.depth);
    }
  }

  // 6. handles: through-holes at standard centres, drilled from the back of the front
  for (const hw of ir.parts.filter((p) => p.cut?.group === 'hardware' && /handle|knob|pull/i.test(p.cut.name))) {
    const e = partExtent(hw);
    const c: V3 = [(e.min[0] + e.max[0]) / 2, (e.min[1] + e.max[1]) / 2, (e.min[2] + e.max[2]) / 2];
    const front = all.find((f) => f.p.cut!.group === 'front' && c[0] >= f.min[0] && c[0] <= f.max[0] && c[1] >= f.min[1] && c[1] <= f.max[1] && Math.abs(e.min[2] - f.max[2]) < 3);
    if (!front) continue;
    const len = /(\d+) mm/.exec(hw.cut!.name)?.[1];
    const bar = /bar handle/i.test(hw.cut!.name) && len;
    const cc = bar ? Number(len) - DRILL_RULES.handle.ccLess : 0;
    const along = e.max[0] - e.min[0] >= e.max[1] - e.min[1] ? 0 : 1;
    const pts: V3[] = cc ? [-1, 1].map((sgn) => { const q: V3 = [...c]; q[along] += (sgn * cc) / 2; return q; }) : [c];
    for (const q of pts) faceHole(front, [q[0], q[1], front.min[2]], false, 'handle', DRILL_RULES.handle.dia, r1(front.T));
  }

  // 7. review: holes that collide on a face, or meet inside the board from opposite faces
  for (const f of all) {
    const face = f.ops.filter((o) => o.side === 'A' || o.side === 'B');
    for (let i = 0; i < face.length; i++) {
      for (let j = i + 1; j < face.length; j++) {
        const a = face[i], b = face[j];
        const dist = Math.hypot(a.x - b.x, a.y - b.y);
        if (a.side === b.side) {
          if (dist >= (a.dia + b.dia) / 2 + 1) continue;
          const same = a.purpose === b.purpose && dist < 0.5 && a.dia === b.dia;
          issues.push({ level: same ? 'warning' : 'error', panel: f.ref, x: a.x, y: a.y, at: a.at,
            message: same ? `${f.ref}: ${a.purpose} drilled twice at X ${a.x}, Y ${a.y}.` : `${f.ref}: ${a.purpose} (Ø${a.dia}) and ${b.purpose} (Ø${b.dia}) overlap at X ${a.x}, Y ${a.y} on the ${a.side_label}.` });
        } else if (dist < (a.dia + b.dia) / 2 && a.depth + b.depth > f.T - 1 && a.purpose !== 'handle' && b.purpose !== 'handle') {
          issues.push({ level: 'error', panel: f.ref, x: a.x, y: a.y, at: a.at,
            message: `${f.ref}: ${a.purpose} on the ${a.side_label} and ${b.purpose} on the ${b.side_label} meet inside the ${r1(f.T)} mm board at X ${a.x}, Y ${a.y}.` });
        }
      }
    }
  }

  const panels: DrilledPanel[] = all.filter((f) => f.ops.length).map((f) => ({
    ref: f.ref, name: f.p.cut!.name, group: f.p.cut!.group, part: f.p.id,
    length: Math.round(f.L), width: Math.round(f.W), thickness: Math.round(f.T),
    face_a: FACE[f.t][0], face_b: FACE[f.t][1], axes: { t: f.t, l: f.l, w: f.w },
    ops: f.ops.sort((p, q) => p.side.localeCompare(q.side) || p.x - q.x || p.y - q.y),
  }));
  const counts = new Map<DrillPurpose, number>();
  for (const p of panels) for (const o of p.ops) counts.set(o.purpose, (counts.get(o.purpose) ?? 0) + 1);
  if (boards.some((f) => f.p.cut!.group === 'back')) notes.push('Back panels: groove or rebate fixing is a routing operation, not included.');
  notes.push('Hole sizes, depths and positions are typical System 32 and cam-and-dowel conventions, not taken from a CID or hardware template. Check before machining.');
  return { panels, doors, summary: [...counts].map(([purpose, count]) => ({ purpose, count })), hinges, hinge_marks: marks, issues, notes };
}

// ------------------------------------------------------------------- files --

const csv = (v: unknown) => { const s = String(v ?? ''); return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };

export function drillingCsv(d: Drilling, title = ''): string {
  const rows: unknown[][] = [];
  if (title) rows.push([title]);
  rows.push(['Panel', 'Length mm', 'Width mm', 'Thickness mm', 'Side', 'Side meaning', 'X mm', 'Y mm', 'Diameter mm', 'Depth mm', 'Purpose']);
  for (const p of d.panels) for (const o of p.ops) rows.push([p.ref, p.length, p.width, p.thickness, o.side, o.side_label, o.x, o.y, o.dia, o.depth, o.purpose]);
  rows.push([]);
  rows.push(['Frame: X along the panel length, Y along its width, seen on face A (the + side of the thickness axis). Edge holes enter at X0, XL, Y0, YW.']);
  for (const n of d.notes) rows.push([n]);
  return rows.map((r) => r.map(csv).join(',')).join('\n');
}

/**
 * ASCII DXF (R12), millimetres, every panel laid out flat, face A up. Layers name the
 * operation so a CNC import can map them to tools:
 *   OUTLINE, LABEL
 *   V_A_D{dia}_Z{depth}   vertical hole from face A
 *   V_B_D{dia}_Z{depth}   vertical hole from face B (same X/Y frame; drill after flipping)
 *   H_{X0|XL|Y0|YW}_D{dia}_Z{depth}  horizontal hole into that edge, drawn as a line of its depth
 */
export function drillingDxf(d: Drilling, title = ''): string {
  const out: string[] = [];
  const g = (code: number, value: string | number) => out.push(String(code), String(value));
  const layers = new Set<string>(['OUTLINE', 'LABEL']);
  const num = (x: number) => (Math.round(x * 10) / 10).toString().replace('.', 'p');
  const layerOf = (o: DrillOp) => (o.side === 'A' || o.side === 'B') ? `V_${o.side}_D${num(o.dia)}_Z${num(o.depth)}` : `H_${o.side}_D${num(o.dia)}_Z${num(o.depth)}`;
  for (const p of d.panels) for (const o of p.ops) layers.add(layerOf(o));

  g(0, 'SECTION'); g(2, 'HEADER'); g(9, '$ACADVER'); g(1, 'AC1009'); g(0, 'ENDSEC');
  g(0, 'SECTION'); g(2, 'TABLES'); g(0, 'TABLE'); g(2, 'LAYER'); g(70, layers.size);
  let colour = 1;
  for (const l of layers) { g(0, 'LAYER'); g(2, l); g(70, 0); g(62, l === 'OUTLINE' ? 7 : l === 'LABEL' ? 8 : (colour++ % 6) + 1); g(6, 'CONTINUOUS'); }
  g(0, 'ENDTAB'); g(0, 'ENDSEC');
  g(0, 'SECTION'); g(2, 'ENTITIES');
  const line = (layer: string, x1: number, y1: number, x2: number, y2: number) => { g(0, 'LINE'); g(8, layer); g(10, x1); g(20, y1); g(30, 0); g(11, x2); g(21, y2); g(31, 0); };
  const text = (layer: string, x: number, y: number, h: number, s: string) => { g(0, 'TEXT'); g(8, layer); g(10, x); g(20, y); g(30, 0); g(40, h); g(1, s.replace(/[^\x20-\x7e]/g, '')); };

  // shelf-pack the panels into rows for the drawing
  const gap = 150, rowMax = 6000;
  let x = 0, y = 0, rowH = 0;
  if (title) text('LABEL', 0, 120, 60, title);
  for (const p of d.panels) {
    if (x > 0 && x + p.length > rowMax) { x = 0; y -= rowH + gap + 120; rowH = 0; }
    const ox = x, oy = y - p.width;
    line('OUTLINE', ox, oy, ox + p.length, oy); line('OUTLINE', ox + p.length, oy, ox + p.length, oy + p.width);
    line('OUTLINE', ox + p.length, oy + p.width, ox, oy + p.width); line('OUTLINE', ox, oy + p.width, ox, oy);
    text('LABEL', ox, oy + p.width + 30, 40, `${p.ref}  ${p.length} x ${p.width} x ${p.thickness}  A = ${p.face_a}`);
    for (const o of p.ops) {
      const L = layerOf(o);
      if (o.side === 'A' || o.side === 'B') { g(0, 'CIRCLE'); g(8, L); g(10, ox + o.x); g(20, oy + o.y); g(30, 0); g(40, o.dia / 2); }
      else if (o.side === 'X0') line(L, ox, oy + o.y, ox + o.depth, oy + o.y);
      else if (o.side === 'XL') line(L, ox + p.length, oy + o.y, ox + p.length - o.depth, oy + o.y);
      else if (o.side === 'Y0') line(L, ox + o.x, oy, ox + o.x, oy + o.depth);
      else line(L, ox + o.x, oy + p.width, ox + o.x, oy + p.width - o.depth);
    }
    x += p.length + gap;
    rowH = Math.max(rowH, p.width);
  }
  g(0, 'ENDSEC'); g(0, 'EOF');
  return out.join('\n');
}
