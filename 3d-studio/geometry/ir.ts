// Geometry IR: the neutral description every generator produces.
// The web turns it into three.js meshes; svg.ts turns it into plan/elevation
// drawings; a server worker can turn it into GLB/DXF later. Nothing here
// depends on a renderer.
//
// Coordinates, millimetres: x = width (centred on 0), y = up from the floor,
// z = depth (0 = back face / wall, positive toward the room).

export type PartShape = 'box' | 'cylinder' | 'sphere' | 'extrude' | 'cushion' | 'lathe' | 'tube';

/** An outline cut through a board (an arch, a jaali, a cove): points in mm, centred on the part, in the plane
 *  across its axis. axis z (the default): u is x, v is up, seen in the front elevation. axis y (lying flat): u is x,
 *  v toward the room, seen in the plan. axis x (side on): u toward the room, v is up. Holes go right through. */
export interface Profile { outer: [number, number][]; holes?: [number, number][][] }
export type PartFinish = 'matte' | 'satin' | 'gloss' | 'metal' | 'glass' | 'emissive' | 'fabric';
/** what a fabric part is upholstered in: its weave, pile or grain (finish 'fabric') */
export type FabricKind = 'linen' | 'velvet' | 'boucle' | 'leather' | 'chenille' | 'wood';
/** button tufting pressed into one face of a cushion: dimples at points across the face (mm from its centre, along
 *  the face's two axes in x, y, z order: top face x and z, front face x and y, side face y and z) */
export interface Tufting { face: 'top' | 'bottom' | 'front' | 'back' | 'left' | 'right'; at: [number, number][]; depth: number; radius: number }

/** How a part appears in the cut list / BOM. Parts without it are visual only. */
export interface CutSpec {
  name: string;
  group: 'carcass' | 'back' | 'shelf' | 'front' | 'plinth' | 'drawer' | 'worktop' | 'glass' | 'profile' | 'hardware';
  /** banded edges, counted by the axis each edge runs along */
  band?: { x?: number; y?: number; z?: number };
  /** grain runs along this axis (wood-look fronts) */
  grain?: 'x' | 'y' | 'z';
  /** doors: which vertical edge the hinges are on (world x) */
  hinge?: 'left' | 'right';
  /** System 32 line boring for shelf pins: on the inner face, or both faces (partitions) */
  lineBore?: 'inner' | 'both';
  /** separate boxes (a loft on a wardrobe) are not jointed to each other */
  module?: string;
  /** cut length when it differs from the drawn length (mitred profile corners) */
  cutLength?: number;
  /** framed doors: the hinge stile stands for the whole leaf, this wide */
  leafWidth?: number;
  /** the board it is always made of, whatever its slot's shade gives its face (a bead frame and its battens: MDF), by
   *  name or code; used when its slot states no board */
  material?: string;
  /** the pieces it is cut as, when not one panel its size (a bead frame cut to its outline comes in straight strips that
   *  fit a board, joined): each length x width, of the part's thickness unless given */
  pieces?: { length: number; width: number; qty: number; thickness?: number }[];
}

export interface Part {
  id: string;
  shape: PartShape;
  /** box, cushion and extrude: [w, h, d]; cylinder: [diameter, length, diameter]; sphere: [diameter, diameter, diameter];
   *  lathe and tube: the box round them (set by their helpers) */
  size: [number, number, number];
  /** extrude only: the outline, cut through the part along its axis (its size on that axis) */
  profile?: Profile;
  /** cylinder only: diameter at the top end (+axis) when it tapers, e.g. a vase or a lamp shade */
  top?: number;
  /** box and cushion: corner radius, mm (upholstery, soft-edged tops); sharp when absent */
  radius?: number;
  /** cushion: how far the middle of each face swells out, mm (a filled cushion is fuller in the middle). extrude: how far
   *  its long faces swell at the middle of their length, mm: the outline is the swell's fullest, and they tuck in toward
   *  both ends' seams (a back cushion cut to its side profile, full across its middle, pinched at its two ends) */
  crown?: number;
  /** extrude only: how far both end faces dome out from their rim, mm (a pillow's face, the front of a rolled arm); the
   *  part still fills its size, the dome reaching it */
  puff?: number;
  /** cushion only: button tufting pressed into a face */
  tufts?: Tufting[];
  /** extrude only: the edges of both faces rounded over this radius, mm (a sculpted arm, a padded back) */
  bevel?: number;
  /** lathe only: the outline turned round the part's vertical axis, [radius, height] in mm from the bottom centre */
  lathe?: [number, number][];
  /** tube only: the centre line, mm from the part's centre (`at`), smoothed through the points; size[0] is the diameter */
  path?: [number, number, number][];
  /** turned about its own centre, degrees round x, then y, then z (a reclined back, a sloped arm, a splayed leg) */
  rot?: [number, number, number];
  /** its surface, on any finish: a fabric's weave, pile or grain, or a wood's grain ('wood', on a satin or matte part) */
  fabric?: FabricKind;
  /** centre point */
  at: [number, number, number];
  /** cylinder axis (default y); extrude: the direction it is cut through (default z) */
  axis?: 'x' | 'y' | 'z';
  /** material slot key; colour comes from the slot's shade (the visible face) */
  slot?: string;
  /** reverse-face slot, for two-tone boards (pre-lam internals) */
  slot2?: string;
  /** fixed colour when the part has no slot (metal, glass, appliance body) */
  color?: string;
  finish?: PartFinish;
  opacity?: number;
  /** context geometry (room walls for hosted SKUs): drawn faintly, not part of the SKU */
  context?: boolean;
  /** hide from the plan / elevation drawing */
  noPlan?: boolean;
  noElevation?: boolean;
  /** internal parts (drawer boxes) that exist for the cut list but are not drawn */
  hidden?: boolean;
  /** the front (door, drawer face, flap) this part is, or belongs to: a frame piece, a pane, its handle */
  of?: string;
  cut?: CutSpec;
}

export interface GeometryIR {
  parts: Part[];
  /** overall SKU envelope, mm (context parts excluded) */
  bounds: { w: number; h: number; d: number };
  /** quantities that pricing terms multiply: length_rft, area_sqft, cove_rft, lights ... */
  metrics: Record<string, number>;
  /** 'rcp' = reflected ceiling plan (hosted ceilings), drawn looking up */
  planStyle?: 'object' | 'rcp';
  /** draw context parts (the host bay) faintly in the elevation too */
  contextInElevation?: boolean;
  /** short notes shown under the preview */
  notes?: string[];
  /** pictured from below (a ceiling light: its face is what is seen), its thumbnails and Claude's renders drawn so */
  viewFrom?: 'below';
}

export const MM_PER_FT = 304.8;
export const mmToFt = (mm: number) => mm / MM_PER_FT;
export const sqmmToSqft = (a: number) => a / (MM_PER_FT * MM_PER_FT);

let seq = 0;
export function box(
  size: [number, number, number],
  at: [number, number, number],
  opts: Partial<Omit<Part, 'shape' | 'size' | 'at'>> = {},
): Part {
  return { id: opts.id ?? `p${++seq}`, shape: 'box', size, at, ...opts };
}

export function cylinder(
  diameter: number,
  length: number,
  at: [number, number, number],
  opts: Partial<Omit<Part, 'shape' | 'size' | 'at'>> = {},
): Part {
  return { id: opts.id ?? `c${++seq}`, shape: 'cylinder', size: [diameter, length, diameter], at, axis: 'y', ...opts };
}

export function sphere(
  diameter: number,
  at: [number, number, number],
  opts: Partial<Omit<Part, 'shape' | 'size' | 'at'>> = {},
): Part {
  return { id: opts.id ?? `s${++seq}`, shape: 'sphere', size: [diameter, diameter, diameter], at, ...opts };
}

/** A board cut to an outline: size is its box [w, h, d], the profile sits across its axis (see Profile). */
export function extrude(
  profile: Profile,
  size: [number, number, number],
  at: [number, number, number],
  opts: Partial<Omit<Part, 'shape' | 'size' | 'at' | 'profile'>> = {},
): Part {
  return { id: opts.id ?? `e${++seq}`, shape: 'extrude', size, at, profile, axis: 'z', ...opts };
}

/** An upholstered cushion: a soft-cornered box whose faces swell `crown` mm in the middle, optionally tufted. */
export function cushion(
  size: [number, number, number],
  at: [number, number, number],
  opts: Partial<Omit<Part, 'shape' | 'size' | 'at'>> = {},
): Part {
  return { id: opts.id ?? `u${++seq}`, shape: 'cushion', size, at, radius: Math.min(...size) * 0.3, crown: Math.min(...size) * 0.08, finish: 'fabric', ...opts };
}

/** A turned shape (a leg, a bun foot, a round pouf): `outline` is [radius, height] from the bottom centre at `base`. */
export function lathe(
  outline: [number, number][],
  base: [number, number, number],
  opts: Partial<Omit<Part, 'shape' | 'size' | 'at' | 'lathe'>> = {},
): Part {
  const r = Math.max(...outline.map(([x]) => x)), y0 = Math.min(...outline.map(([, y]) => y)), y1 = Math.max(...outline.map(([, y]) => y));
  const pts = outline.map(([x, y]) => [x, y - (y0 + y1) / 2] as [number, number]);
  return { id: opts.id ?? `l${++seq}`, shape: 'lathe', size: [2 * r, y1 - y0, 2 * r], at: [base[0], base[1] + (y0 + y1) / 2, base[2]], lathe: pts, ...opts };
}

/** A tube along a smooth centre line (piping, a bent metal frame): points in world mm. */
export function tube(
  points: [number, number, number][],
  diameter: number,
  opts: Partial<Omit<Part, 'shape' | 'size' | 'at' | 'path'>> = {},
): Part {
  const lo = [0, 1, 2].map((i) => Math.min(...points.map((p) => p[i])) - diameter / 2);
  const hi = [0, 1, 2].map((i) => Math.max(...points.map((p) => p[i])) + diameter / 2);
  const at = [0, 1, 2].map((i) => (lo[i] + hi[i]) / 2) as [number, number, number];
  return {
    id: opts.id ?? `t${++seq}`, shape: 'tube', size: [diameter, hi[1] - lo[1], hi[2] - lo[2]], at,
    path: points.map((p) => [p[0] - at[0], p[1] - at[1], p[2] - at[2]] as [number, number, number]), ...opts,
  };
}

/** Turn a point (or a direction) by a part's rotation: degrees round x, then y, then z. */
export function rotatePoint(v: [number, number, number], rot?: [number, number, number]): [number, number, number] {
  if (!rot || (!rot[0] && !rot[1] && !rot[2])) return v;
  let [x, y, z] = v;
  const [a, b, c] = rot.map((d) => (d * Math.PI) / 180);
  if (a) { const [cs, sn] = [Math.cos(a), Math.sin(a)]; [y, z] = [y * cs - z * sn, y * sn + z * cs]; }
  if (b) { const [cs, sn] = [Math.cos(b), Math.sin(b)]; [x, z] = [x * cs + z * sn, -x * sn + z * cs]; }
  if (c) { const [cs, sn] = [Math.cos(c), Math.sin(c)]; [x, y] = [x * cs - y * sn, x * sn + y * cs]; }
  return [x, y, z];
}

/** Box from min corner + size, which is how cabinet makers think. */
export function boxFrom(
  x0: number, y0: number, z0: number,
  w: number, h: number, d: number,
  opts: Partial<Omit<Part, 'shape' | 'size' | 'at'>> = {},
): Part {
  return box([w, h, d], [x0 + w / 2, y0 + h / 2, z0 + d / 2], opts);
}

/** A panel bigger than a board made in pieces that fit one (PD, 19 Oct 2026: sheets are 8 x 4, 2440 x 1220; 21 Oct: a
 *  curtain box's top 6 m long, a console's top, a dado's beadboard 2.9 m high, a wall panel 1800 x 1600): along each of its
 *  two face sides that is longer than the board allows (the longer side up to `l`, the shorter up to `w`, the board less
 *  its trim), cut in equal pieces. Plain boxes only; the pieces keep its name. A note, or null. */
export function fitToSheet(parts: Part[], names: RegExp, l = 2420, w = 1200): string | null {
  let n = 0;
  for (let i = 0; i < parts.length; i++) {
    const p = parts[i];
    if (p.shape !== 'box' || !p.cut || p.context || p.rot || !names.test(p.cut.name)) continue;
    const t = p.size.indexOf(Math.min(...p.size)), [a, b] = [0, 1, 2].filter((k) => k !== t);
    const [la, wa] = p.size[a] >= p.size[b] ? [a, b] : [b, a];
    const cuts = [0, 0, 0].map((_, k) => (k === la ? Math.ceil(p.size[k] / l) : k === wa ? Math.ceil(p.size[k] / w) : 1));
    if (cuts.every((c) => c === 1)) continue;
    const pieces: Part[] = [];
    const step = p.size.map((sz, k) => sz / cuts[k]) as [number, number, number];
    for (let ix = 0; ix < cuts[0]; ix++) for (let iy = 0; iy < cuts[1]; iy++) for (let iz = 0; iz < cuts[2]; iz++) {
      const at: [number, number, number] = [0, 1, 2].map((k) => p.at[k] - p.size[k] / 2 + step[k] * ([ix, iy, iz][k] + 0.5)) as [number, number, number];
      pieces.push({ ...p, id: `${p.id}-${pieces.length + 1}`, size: step, at });
    }
    parts.splice(i, 1, ...pieces); i += pieces.length - 1; n++;
  }
  return n ? `Panels bigger than a board (2440 x 1220) come in pieces that fit one, joined.` : null;
}

/** World-space extent of a part along each axis. */
/** A top or bottom longer than a board made in pieces (PD, 21 Oct 2026: a 3 m wardrobe's bottom was cut as one 2964 mm
 *  panel, longer than an 8 x 4 board): joined over the farthest partition in reach, else in equal pieces, each no longer
 *  than `max` (the board less its trim). The pieces keep its name (the cut list lists each length). A note, or null. */
export function splitLongPanels(parts: Part[], names: RegExp = /^(top|bottom)$/i, max = 2420): string | null {
  const supports = parts.filter((p) => p.cut && !p.context && /partition/i.test(p.cut.name)).map((p) => p.at[0]);
  let n = 0;
  for (let i = 0; i < parts.length; i++) {
    const p = parts[i];
    if (p.shape !== 'box' || !p.cut || p.context || p.rot || !names.test(p.cut.name) || p.size[0] <= max) continue;
    const x0 = p.at[0] - p.size[0] / 2, x1 = p.at[0] + p.size[0] / 2, cuts: number[] = [];
    for (let at = x0; x1 - at > max;) {
      const reach = supports.filter((x) => x > at + 100 && x - at <= max && x1 - x > 100);
      const next = reach.length ? Math.max(...reach) : at + (x1 - at) / Math.ceil((x1 - at) / max);
      cuts.push(next); at = next;
    }
    const xs = [x0, ...cuts, x1];
    const pieces = xs.slice(1).map((b, j): Part => ({ ...p, id: `${p.id}-${j + 1}`, size: [b - xs[j], p.size[1], p.size[2]], at: [(xs[j] + b) / 2, p.at[1], p.at[2]] }));
    parts.splice(i, 1, ...pieces); i += pieces.length - 1; n++;
  }
  return n ? `Its top, bottom and kick board are longer than a board (${max + 20} mm): each comes in pieces, joined over a partition where one serves.` : null;
}

export function partExtent(p: Part): { min: [number, number, number]; max: [number, number, number] } {
  let [sx, sy, sz] = p.size;
  if (p.shape === 'cylinder') {
    // a flared cylinder (a bowl, a lamp shade) is as wide as its wider end
    const dia = Math.max(p.size[0], p.top ?? 0), len = p.size[1];
    if (p.axis === 'x') { sx = len; sy = dia; sz = dia; }
    else if (p.axis === 'z') { sx = dia; sy = dia; sz = len; }
    else { sx = dia; sz = dia; }
  }
  if (p.shape === 'tube' && p.path?.length) {
    // a tube's box is round its centre line, whatever size[0] (its diameter) says about x
    const r = p.size[0] / 2, ax = (i: number) => p.path!.map((q) => q[i]);
    [sx, sy, sz] = [0, 1, 2].map((i) => Math.max(...ax(i)) - Math.min(...ax(i)) + 2 * r) as [number, number, number];
  }
  const [cx, cy, cz] = p.at;
  if (p.rot && (p.rot[0] || p.rot[1] || p.rot[2])) {
    // a turned part: the box round its turned corners
    const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
    for (const ix of [-1, 1]) for (const iy of [-1, 1]) for (const iz of [-1, 1]) {
      const q = rotatePoint([(ix * sx) / 2, (iy * sy) / 2, (iz * sz) / 2], p.rot);
      for (let i = 0; i < 3; i++) { lo[i] = Math.min(lo[i], q[i]); hi[i] = Math.max(hi[i], q[i]); }
    }
    return { min: [cx + lo[0], cy + lo[1], cz + lo[2]], max: [cx + hi[0], cy + hi[1], cz + hi[2]] };
  }
  return {
    min: [cx - sx / 2, cy - sy / 2, cz - sz / 2],
    max: [cx + sx / 2, cy + sy / 2, cz + sz / 2],
  };
}

export function measure(parts: Part[]): { w: number; h: number; d: number } {
  const own = parts.filter((p) => !p.context);
  if (!own.length) return { w: 0, h: 0, d: 0 };
  const min = [Infinity, Infinity, Infinity];
  const max = [-Infinity, -Infinity, -Infinity];
  for (const p of own) {
    const e = partExtent(p);
    for (let i = 0; i < 3; i++) { min[i] = Math.min(min[i], e.min[i]); max[i] = Math.max(max[i], e.max[i]); }
  }
  return { w: max[0] - min[0], h: max[1] - Math.min(0, min[1]), d: max[2] - min[2] };
}
