// 2D drawings from the Geometry IR: plan (top view), reflected ceiling plan,
// front elevation, side elevation (seen from the right) and a section through
// the middle of the width, with overall dimension lines. Pure strings, so the
// same code draws the browser preview and server-side exports.

import { hingeOverlay } from './drillDrawings.js';
import type { Drilling } from './drilling.js';
import { partExtent, type GeometryIR, type Part } from './ir.js';

export interface DrawOptions {
  /** fill colour for a part (resolves slot -> shade colour) */
  colorFor: (p: Part) => string;
  showDims?: boolean;
  /** drawing title under the figure */
  caption?: string;
  /** elevation only: draw the hinges (swing lines, cups, heights) and review issues from this drilling */
  drilling?: Drilling | null;
  /** elevation only: mark where the section is taken (x, mm, as the IR's), A-A */
  sectionAt?: number | null;
}

type View = 'plan' | 'elevation' | 'side' | 'section';
interface Rect { x: number; y: number; w: number; h: number; circle?: boolean; part: Part; order: number; /** a cut-out board seen face on: its outline and holes */ path?: string; /** section only: the cut plane passes through it */ cut?: boolean }

const INK = '#1f2a44';
const DIM = '#646363';

const esc = (t: string) => t.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);

/** A board cut to an outline, seen face on (front elevation for axis z, plan for axis y): an SVG path, holes and all. */
function profilePath(p: Part, view: 'plan' | 'elevation'): string | undefined {
  if (p.shape !== 'extrude' || !p.profile) return undefined;
  const axis = p.axis ?? 'z';
  if ((view === 'elevation' && axis !== 'z') || (view === 'plan' && axis !== 'y')) return undefined;
  const [cx, cy, cz] = p.at;
  // elevation: drawing y is down, so v (up) flips; plan: drawing y is z, toward the room, as v is
  const pt = ([u, v]: [number, number]) => (view === 'elevation' ? `${(cx + u).toFixed(1)} ${(-(cy + v)).toFixed(1)}` : `${(cx + u).toFixed(1)} ${(cz + v).toFixed(1)}`);
  const ring = (r: [number, number][]) => `M${r.map(pt).join('L')}Z`;
  return [p.profile.outer, ...(p.profile.holes ?? [])].map(ring).join('');
}

/** Where a section through the middle of the width is taken: the middle of the unit's own parts, x in mm. */
export function sectionX(ir: GeometryIR): number {
  const own = ir.parts.filter((p) => !p.context && !p.hidden).map(partExtent);
  if (!own.length) return 0;
  return (Math.min(...own.map((e) => e.min[0])) + Math.max(...own.map((e) => e.max[0]))) / 2;
}

function project(ir: GeometryIR, view: View): Rect[] {
  const rects: Rect[] = [];
  const cutX = view === 'section' ? sectionX(ir) : 0;
  for (const p of ir.parts) {
    // what lies inside, behind the fronts (shelves, drawer boxes), shows only in a section
    if (p.hidden && view !== 'section') continue;
    if (view === 'plan' && p.noPlan) continue;
    if (view !== 'plan' && (p.noElevation || (p.context && !ir.contextInElevation))) continue;
    const e = partExtent(p);
    if (view === 'side' || view === 'section') {
      // seen from the right: the front (z at its most) on the left, as a right side view sits beside the front elevation
      if (view === 'section' && e.min[0] > cutX + 0.01) continue;      // in front of the cut: taken away
      const cut = view === 'section' && e.max[0] >= cutX - 0.01;
      const circle = p.shape === 'sphere' || (p.shape === 'cylinder' && p.axis === 'x');
      rects.push({ x: -e.max[2], y: -e.max[1], w: e.max[2] - e.min[2], h: e.max[1] - e.min[1], circle, part: p, order: cut ? 1e9 + e.max[0] : e.max[0], cut });
      continue;
    }
    if (view === 'plan') {
      const circle = p.shape === 'sphere' || (p.shape === 'cylinder' && (p.axis ?? 'y') === 'y');
      // plan: looking down, higher parts on top. RCP: looking up, lower parts on top.
      const order = ir.planStyle === 'rcp' ? -e.min[1] : e.max[1];
      rects.push({ x: e.min[0], y: e.min[2], w: e.max[0] - e.min[0], h: e.max[2] - e.min[2], circle, part: p, order, path: profilePath(p, view) });
    } else {
      const circle = p.shape === 'sphere' || (p.shape === 'cylinder' && p.axis === 'z');
      rects.push({ x: e.min[0], y: -e.max[1], w: e.max[0] - e.min[0], h: e.max[1] - e.min[1], circle, part: p, order: e.max[2], path: profilePath(p, view) });
    }
  }
  return rects.sort((a, b) => a.order - b.order);
}

function dimLine(x1: number, y1: number, x2: number, y2: number, label: string, fs: number, vertical: boolean, tick: number): string {
  const t = tick;
  const ticks = vertical
    ? `<line x1="${x1 - t}" y1="${y1}" x2="${x1 + t}" y2="${y1}"/><line x1="${x2 - t}" y1="${y2}" x2="${x2 + t}" y2="${y2}"/>`
    : `<line x1="${x1}" y1="${y1 - t}" x2="${x1}" y2="${y1 + t}"/><line x1="${x2}" y1="${y2 - t}" x2="${x2}" y2="${y2 + t}"/>`;
  const mx = (x1 + x2) / 2, my = (y1 + y2) / 2;
  const text = vertical
    ? `<text x="${mx + fs * 0.6}" y="${my}" font-size="${fs}" transform="rotate(90 ${mx + fs * 0.6} ${my})" text-anchor="middle" dominant-baseline="hanging">${label}</text>`
    : `<text x="${mx}" y="${my + fs * 0.4}" font-size="${fs}" text-anchor="middle" dominant-baseline="hanging">${label}</text>`;
  return `<g stroke="${DIM}" fill="${DIM}" stroke-width="1" vector-effect="non-scaling-stroke"><line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" vector-effect="non-scaling-stroke"/>${ticks}</g><g fill="${DIM}" font-family="Lato, Arial, sans-serif">${text}</g>`;
}

function draw(ir: GeometryIR, view: View, o: DrawOptions): string {
  const rects = project(ir, view);
  if (!rects.length) return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 10"></svg>';
  const own = rects.filter((r) => !r.part.context);
  const all = rects;
  const ext = (rs: Rect[]) => ({
    x0: Math.min(...rs.map((r) => r.x)), y0: Math.min(...rs.map((r) => r.y)),
    x1: Math.max(...rs.map((r) => r.x + r.w)), y1: Math.max(...rs.map((r) => r.y + r.h)),
  });
  const box = ext(all);
  const sk = own.length ? ext(own) : box;
  const span = Math.max(box.x1 - box.x0, box.y1 - box.y0, 1);
  const fs = span * 0.035;
  const pad = span * 0.14;
  const vb = [box.x0 - pad * 0.6, box.y0 - pad * 0.6, box.x1 - box.x0 + pad * 1.9, box.y1 - box.y0 + pad * 1.9];

  const hatch = `hatch-${Math.round(span)}`;
  const shapes = rects.map((r) => {
    const p = r.part;
    // a section: what the cut passes through is hatched; what lies beyond it is drawn faint
    if (view === 'section' && !p.context) {
      const rect = `x="${r.x}" y="${r.y}" width="${Math.max(r.w, 0.5)}" height="${Math.max(r.h, 0.5)}"`;
      return r.cut
        ? `<rect ${rect} fill="${o.colorFor(p)}" fill-opacity="0.9" stroke="${INK}" stroke-width="1.1" vector-effect="non-scaling-stroke"/><rect ${rect} fill="url(#${hatch})" stroke="none"/>`
        : `<rect ${rect} fill="${o.colorFor(p)}" fill-opacity="0.25" stroke="${DIM}" stroke-width="0.6" vector-effect="non-scaling-stroke"/>`;
    }
    const fill = p.context ? 'none' : o.colorFor(p);
    const glass = p.finish === 'glass';
    const lit = p.finish === 'emissive';
    const fo = p.context ? 0 : glass ? 0.55 : lit ? 0.95 : view === 'plan' ? 0.7 : view === 'side' ? 0.85 : 0.92;
    const stroke = p.context ? '#b9b4ac' : lit ? '#d99a2b' : INK;
    const dash = p.context ? ' stroke-dasharray="6 4"' : '';
    const common = `fill="${fill}" fill-opacity="${fo}" stroke="${stroke}" stroke-width="${p.context ? 1 : 0.9}" vector-effect="non-scaling-stroke"${dash}`;
    if (r.path) return `<path d="${r.path}" fill-rule="evenodd" ${common}/>`;
    if (r.circle) return `<ellipse cx="${r.x + r.w / 2}" cy="${r.y + r.h / 2}" rx="${r.w / 2}" ry="${r.h / 2}" ${common}/>`;
    const rx = p.radius ? ` rx="${Math.min(p.radius, r.w / 2, r.h / 2)}"` : '';
    const rect = `<rect x="${r.x}" y="${r.y}" width="${Math.max(r.w, 0.5)}" height="${Math.max(r.h, 0.5)}"${rx} ${common}/>`;
    // drafting mark for glass: two short parallel strokes across the pane
    if (!glass || p.context || view !== 'elevation' || Math.min(r.w, r.h) < 60) return rect;
    const k = Math.min(r.w, r.h) * 0.22, cx = r.x + r.w * 0.3, cy = r.y + r.h * 0.3;
    const strokes = [0, k * 0.35].map((o) => `<line x1="${cx - k / 2 + o}" y1="${cy + k / 2}" x2="${cx + k / 2 + o}" y2="${cy - k / 2}"/>`).join('');
    return `${rect}<g stroke="#5f8f86" stroke-width="0.8" vector-effect="non-scaling-stroke">${strokes}</g>`;
  }).join('');

  let dims = '';
  if (o.showDims !== false) {
    const off = pad * 0.45, t = fs * 0.35;
    const wLabel = `${Math.round(view === 'plan' ? ir.bounds.w : sk.x1 - sk.x0)}`;
    dims += dimLine(sk.x0, box.y1 + off, sk.x1, box.y1 + off, wLabel, fs, false, t);
    const vLabel = view === 'plan' ? `${Math.round(ir.bounds.d)}` : `${Math.round(sk.y1 - sk.y0)}`;
    dims += dimLine(box.x1 + off, sk.y0, box.x1 + off, sk.y1, vLabel, fs, true, t);
  }
  const caption = o.caption
    ? `<text x="${box.x0}" y="${box.y1 + pad * 1.15}" font-size="${fs * 0.95}" fill="${DIM}" font-family="Lato, Arial, sans-serif">${esc(o.caption)}</text>`
    : '';
  // floor line under elevations and sections
  const floor = view !== 'plan'
    ? `<line x1="${box.x0 - pad * 0.3}" y1="0" x2="${box.x1 + pad * 0.3}" y2="0" stroke="${DIM}" stroke-width="1.2" vector-effect="non-scaling-stroke"/>`
    : '';
  const holes = view === 'elevation' && o.drilling ? hingeOverlay(o.drilling, fs) : '';
  const defs = view === 'section'
    ? `<defs><pattern id="${hatch}" patternUnits="userSpaceOnUse" width="${(span * 0.012).toFixed(1)}" height="${(span * 0.012).toFixed(1)}" patternTransform="rotate(45)"><line x1="0" y1="0" x2="0" y2="${(span * 0.012).toFixed(1)}" stroke="${INK}" stroke-width="0.6" vector-effect="non-scaling-stroke"/></pattern></defs>`
    : '';
  // the section's plane on the front elevation, A-A, with its arrows looking from the right
  let mark = '';
  if (view === 'elevation' && o.sectionAt != null) {
    const x = o.sectionAt, y0 = box.y0 - pad * 0.35, y1 = box.y1 + pad * 0.12, a = fs * 0.9;
    mark = `<g stroke="${INK}" stroke-width="1" vector-effect="non-scaling-stroke" fill="none"><line x1="${x}" y1="${y0}" x2="${x}" y2="${y1}" stroke-dasharray="14 4 3 4"/>`
      + `<path d="M${x} ${y0}h${a}m-${a * 0.35} -${a * 0.25}l${a * 0.35} ${a * 0.25}l-${a * 0.35} ${a * 0.25}"/><path d="M${x} ${y1}h${a}m-${a * 0.35} -${a * 0.25}l${a * 0.35} ${a * 0.25}l-${a * 0.35} ${a * 0.25}"/></g>`
      + `<g fill="${INK}" font-family="Lato, Arial, sans-serif" font-weight="700" font-size="${fs}"><text x="${x - fs * 0.3}" y="${y0 - fs * 0.2}" text-anchor="end">A</text><text x="${x - fs * 0.3}" y="${y1 + fs}" text-anchor="end">A</text></g>`;
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${vb.join(' ')}" preserveAspectRatio="xMidYMid meet">${defs}${floor}${shapes}${holes}${mark}${dims}${caption}</svg>`;
}

export function planSvg(ir: GeometryIR, o: DrawOptions): string {
  return draw(ir, 'plan', { caption: ir.planStyle === 'rcp' ? 'Reflected ceiling plan · mm' : 'Plan · mm', ...o });
}

export function elevationSvg(ir: GeometryIR, o: DrawOptions): string {
  return draw(ir, 'elevation', { caption: 'Front elevation · mm', ...o });
}

/** Seen from the right, the front on the left (beside the front elevation). */
export function sideElevationSvg(ir: GeometryIR, o: DrawOptions): string {
  return draw(ir, 'side', { caption: 'Side elevation, seen from the right · mm', ...o });
}

/** A section through the middle of the width (A-A on the front elevation), seen from the right: what the cut passes
 *  through hatched, what lies beyond it faint. */
export function sectionSvg(ir: GeometryIR, o: DrawOptions): string {
  return draw(ir, 'section', { caption: 'Section A-A, through the middle of the width, seen from the right · mm', ...o });
}
