// Concepts: an item made from an outside photo (a mandir, a false ceiling, a jaali screen, a console), so a design
// can show things the catalogue does not make yet. Its parts are laid out to look like the photo: boxes, rods,
// balls and boards cut to an outline (arches, openings, jaali). The look comes from the photo; the size and the
// price come only from a link or the person (the SKU's stated W x H x D and its pricing). The parts are laid out
// at a design size and scale to the stated size, boards keeping their thickness.

import { boxFrom, cylinder, extrude, measure, mmToFt, sphere, sqmmToSqft, type Part } from '../ir.js';
import { boardProfile, type BoardCut } from '../profiles.js';
import { choice, s, type GeneratorDef } from './types.js';

export const COMPOSED_KEY = 'concept.composed@1';

export type ComposedLook = 'body' | 'accent' | 'metal' | 'glass' | 'light' | 'fabric' | 'stone';
export const COMPOSED_LOOKS: ComposedLook[] = ['body', 'accent', 'metal', 'glass', 'light', 'fabric', 'stone'];

export interface ComposedPart {
  name: string;
  shape: 'box' | 'cylinder' | 'sphere' | 'board';
  /** min corner, mm, in the design box: x from the left, y up from the item's underside, z from the back (the wall) */
  x: number; y: number; z: number;
  w: number; h: number; d: number;
  /** board: which face shows the outline (front: seen in the front elevation; up: lying flat; side: seen from the side) */
  facing?: 'front' | 'up' | 'side';
  /** board: its outline, an opening through it, or a jaali */
  cut?: BoardCut;
  /** cylinder: the axis it runs along (default y, standing) */
  axis?: 'x' | 'y' | 'z';
  /** cylinder: its top (+axis end) diameter as a share of the bottom, for a tapered leg, vase or lamp */
  taper?: number;
  /** box: soft corners, mm */
  radius?: number;
  /** body and accent take the SKU's finish slots unless a colour is given; the rest are materials */
  look?: ComposedLook;
  /** the colour seen in the photo, #rrggbb */
  color?: string;
  /** a part that moves (a recliner's footrest, a sofa bed's mattress, an extending leaf): shown only in this pose.
   *  'closed' is the stated size; 'open' may reach past it. Left out, the part is there in both. */
  pose?: 'closed' | 'open';
  /** degrees about its own left-right axis: positive lifts the front end (an angled headrest, a footrest raised) */
  tilt?: number;
}

export type ComposedPose = 'closed' | 'open';

export interface ComposedSpec {
  /** the size the parts were laid out at, mm */
  design: { w: number; h: number; d: number };
  parts: ComposedPart[];
}

const LOOK: Record<ComposedLook, Partial<Part>> = {
  body: { slot: 'body', finish: 'matte' },
  accent: { slot: 'accent', finish: 'satin' },
  metal: { color: '#b8925a', finish: 'metal' },
  glass: { color: '#cfe3e8', finish: 'glass', opacity: 0.35 },
  light: { color: '#ffe2a8', finish: 'emissive' },
  fabric: { color: '#c9b9a6', finish: 'fabric' },
  stone: { color: '#e8e4dc', finish: 'satin' },
};
const HEX = /^#[0-9a-f]{6}$/i;

/** Scale one axis: a thin part (a board, a strip) keeps its thickness and stays centred where it was. */
function axisScale(pos: number, size: number, k: number): [number, number] {
  if (size < 30) return [(pos + size / 2) * k - size / 2, size];
  return [pos * k, size * k];
}

function partOf(p: ComposedPart, i: number, k: [number, number, number], W: number): Part | null {
  const q = place(p, i, k, W);
  const tilt = Number(p.tilt);
  return q && Number.isFinite(tilt) && Math.abs(tilt) > 0.05 ? { ...q, rot: [Math.max(-80, Math.min(80, tilt)), 0, 0] } : q;
}

function place(p: ComposedPart, i: number, k: [number, number, number], W: number): Part | null {
  const [x, w] = axisScale(p.x, p.w, k[0]), [y, h] = axisScale(p.y, p.h, k[1]), [z, d] = axisScale(p.z, p.d, k[2]);
  if (!(w > 0 && h > 0 && d > 0)) return null;
  const look = LOOK[p.look ?? 'body'] ?? LOOK.body;
  const own = p.color && HEX.test(p.color) ? { color: p.color.toLowerCase(), slot: undefined } : {};
  const o: Partial<Part> = { id: `cp${i}`, ...look, ...own };
  if (o.slot === undefined) delete o.slot;
  const cx = x - W / 2 + w / 2, cy = y + h / 2, cz = z + d / 2;
  switch (p.shape) {
    case 'cylinder': {
      const axis = p.axis ?? 'y';
      const [len, dia] = axis === 'y' ? [h, Math.min(w, d)] : axis === 'x' ? [w, Math.min(h, d)] : [d, Math.min(w, h)];
      const taper = Math.max(0.05, Math.min(3, p.taper ?? 1));
      return cylinder(dia, len, [cx, cy, cz], { ...o, axis, ...(taper !== 1 ? { top: dia * taper } : {}) });
    }
    case 'sphere':
      return sphere(Math.min(w, h, d), [cx, cy, cz], o);
    case 'board': {
      const facing = p.facing ?? 'front';
      const [pw, ph] = facing === 'front' ? [w, h] : facing === 'up' ? [w, d] : [d, h];
      const profile = boardProfile(pw, ph, p.cut ?? {});
      return extrude(profile, [w, h, d], [cx, cy, cz], { ...o, axis: facing === 'front' ? 'z' : facing === 'up' ? 'y' : 'x' });
    }
    default:
      return boxFrom(x - W / 2, y, z, w, h, d, { ...o, ...(p.radius ? { radius: Math.min(p.radius, w / 2, h / 2, d / 2) } : {}) });
  }
}

/** The parts in one pose. A part with no pose is in both; ids follow the part's place in the spec, so a pose never
 *  renames the others. */
export function composedParts(spec: ComposedSpec, dims: { w: number; h: number; d: number }, pose: ComposedPose = 'closed'): Part[] {
  const k: [number, number, number] = [dims.w / spec.design.w, dims.h / spec.design.h, dims.d / spec.design.d];
  return spec.parts.map((p, i) => (p.pose && p.pose !== pose ? null : partOf(p, i, k, dims.w))).filter((p): p is Part => !!p);
}

/** Does the spec have parts that move? */
export const hasPoses = (spec: ComposedSpec | undefined | null) => !!spec?.parts?.some((p) => p.pose);

export const composedConcept: GeneratorDef = {
  key: COMPOSED_KEY,
  label: 'Concept from a photo',
  kinds: ['fixed', 'site'],
  description: 'Laid out from parts to look like an outside photo: boxes, rods, balls and boards cut to an outline (arches, openings, jaali). Built to the stated size; the photo sets only the look.',
  params: [
    choice('mount', 'Mounted', 'floor', [['floor', 'On the floor'], ['wall', 'On the wall'], ['countertop', 'On a counter'], ['ceiling', 'On the ceiling']]),
  ],
  slots: [
    { slot_key: 'body', label: 'Body', finishes: ['laminate', 'veneer', 'pu', 'paint', 'membrane'] },
    { slot_key: 'accent', label: 'Accent', finishes: ['veneer', 'laminate', 'pu', 'paint', 'metal', 'stone'] },
  ],
  usesStatedDims: true,
  defaultDims: { w: 900, d: 400, h: 1200 },
  mountFor: (p) => (s(p.mount) === 'wall' ? 'wall' : s(p.mount) === 'ceiling' ? 'ceiling' : s(p.mount) === 'countertop' ? 'countertop' : 'floor'),
  build({ dims, params, spec }) {
    const c = spec as ComposedSpec | undefined;
    const design = c?.design && c.design.w > 0 && c.design.h > 0 && c.design.d > 0 ? c.design : null;
    const W = dims.w ?? design?.w ?? 900, H = dims.h ?? design?.h ?? 1200, D = dims.d ?? design?.d ?? 400;
    const open = s(params.pose, 'closed') === 'open' && hasPoses(c);
    const parts = design && c!.parts?.length ? composedParts(c!, { w: W, h: H, d: D }, open ? 'open' : 'closed') : [];
    const notes: string[] = [];
    if (!parts.length) {
      parts.push(boxFrom(-W / 2, 0, 0, W, H, D, { id: 'cp-empty', color: '#d9d4cc', opacity: 0.35, finish: 'matte' }));
      notes.push('No parts yet: the assistant lays them out from the photo.');
    } else {
      notes.push(`A likeness of its photo, from ${parts.length} part${parts.length > 1 ? 's' : ''}; built to ${Math.round(W)} x ${Math.round(H)} x ${Math.round(D)} mm.`);
      if (hasPoses(c)) {
        const m = measure(parts);
        notes.push(open ? `Shown open: it reaches ${Math.round(m.d)} mm deep, ${Math.round(m.h)} mm high. The stated size is the closed one.` : 'Shown closed, at the stated size; its Pose option shows it open.');
      }
    }
    const ceiling = s(params.mount) === 'ceiling';
    return {
      parts,
      bounds: measure(parts),
      metrics: {
        length_rft: mmToFt(W),
        area_sqft: sqmmToSqft(ceiling ? W * D : W * H),
        count: 1,
      },
      notes,
    };
  },
};
