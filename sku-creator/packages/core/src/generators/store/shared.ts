// What the HomeLane Store pieces modelled to their photos share (PD, 25 Oct 2026: "bring forward 3-5 diverse ones per
// category ... make sure that there is sufficient detail that's visible"): colours as the SKU's own hex settings (read
// off its photo), the fabric kinds, a mirror for a left or right hand, and plan outlines for curved pieces.
// Millimetres; x centred, y up from the floor, z from the back (the wall) toward the room.

import type { FabricKind, Part } from '../../ir.js';
import type { Parameter, ParamValue } from '../../types.js';

const HEX = /^#[0-9a-f]{6}$/i;
/** a colour setting's hex, or the fallback when it is not one */
export const hex = (v: ParamValue | undefined, fallback: string) => (typeof v === 'string' && HEX.test(v.trim()) ? v.trim().toLowerCase() : fallback);
/** a colour setting: the hex read off the product's photo, editable */
export const colour = (key: string, label: string, def: string): Parameter => ({ key, label, type: 'text', scope: 'sku', default_value: def });

export const FABRIC_KINDS: [FabricKind, string][] = [
  ['linen', 'Woven (linen look)'], ['velvet', 'Velvet'], ['boucle', 'Boucle'], ['leather', 'Leather or leatherette'], ['chenille', 'Chenille'],
];

/** a darker or lighter version of a colour (k below 1 darker, above 1 lighter) */
export function tone(hexc: string, k: number): string {
  const h = hexc.replace('#', ''), c = [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16));
  const f = (v: number) => Math.max(0, Math.min(255, Math.round(k >= 1 ? v + (255 - v) * (k - 1) : v * k)));
  return '#' + c.map((v) => f(v).toString(16).padStart(2, '0')).join('');
}

/** the same piece made the other hand: every part reflected across x = 0 */
export function mirrorX(parts: Part[]): Part[] {
  const flip = (pts: [number, number][]) => pts.map(([u, v]) => [-u, v] as [number, number]).reverse();
  return parts.map((p) => {
    const q: Part = { ...p, at: [-p.at[0], p.at[1], p.at[2]] };
    if (p.rot) q.rot = [p.rot[0], -p.rot[1], -p.rot[2]];
    // an outline across x (seen from the front or from above) is reflected; one seen side on is not
    if (p.profile && (p.axis ?? 'z') !== 'x') q.profile = { outer: flip(p.profile.outer), ...(p.profile.holes ? { holes: p.profile.holes.map(flip) } : {}) };
    if (p.path) q.path = p.path.map(([x, y, z]) => [-x, y, z] as [number, number, number]);
    if (p.tufts) q.tufts = p.tufts.map((t) => (t.face === 'left' ? { ...t, face: 'right' } : t.face === 'right' ? { ...t, face: 'left' }
      : { ...t, at: t.at.map(([u, v]) => [-u, v] as [number, number]) }));
    return q;
  });
}

export type P2 = [number, number];
/** a centre line in plan (x, z) sampled into points, with each point's unit normal toward the room (for a line run
 *  right to left along the back wall, then forward along the left one) */
export function withNormals(pts: P2[]): { p: P2; n: P2 }[] {
  return pts.map((p, i) => {
    const a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)];
    const tx = b[0] - a[0], tz = b[1] - a[1], l = Math.hypot(tx, tz) || 1;
    return { p, n: [tz / l, -tx / l] as P2 };
  });
}
/** the band between two offsets of a centre line, as a closed plan outline */
export function band(line: { p: P2; n: P2 }[], o0: number, o1: number): P2[] {
  const at = (q: { p: P2; n: P2 }, o: number): P2 => [q.p[0] + q.n[0] * o, q.p[1] + q.n[1] * o];
  return [...line.map((q) => at(q, o0)), ...line.slice().reverse().map((q) => at(q, o1))];
}
/** points on a circle arc in plan, centre (cx, cz), radius r, from angle a0 to a1 (degrees: 0 along +x, 90 along +z) */
export function arc(cx: number, cz: number, r: number, a0: number, a1: number, n = 12): P2[] {
  return Array.from({ length: n + 1 }, (_, i) => { const a = ((a0 + ((a1 - a0) * i) / n) * Math.PI) / 180; return [cx + r * Math.cos(a), cz + r * Math.sin(a)] as P2; });
}
/** a rounded rectangle outline centred on 0, w x d, corner radius r */
export function roundRect(w: number, d: number, r: number, seg = 6): P2[] {
  const rr = Math.max(0, Math.min(r, w / 2 - 0.5, d / 2 - 0.5)), out: P2[] = [];
  for (const [cx, cz, a0] of [[w / 2 - rr, d / 2 - rr, 0], [-w / 2 + rr, d / 2 - rr, 90], [-w / 2 + rr, -d / 2 + rr, 180], [w / 2 - rr, -d / 2 + rr, 270]] as [number, number, number][])
    for (let i = 0; i <= seg; i++) { const a = ((a0 + (90 * i) / seg) * Math.PI) / 180; out.push([cx + rr * Math.cos(a), cz + rr * Math.sin(a)]); }
  return out;
}
/** an ellipse outline centred on 0 */
export const ellipse = (w: number, d: number, n = 48): P2[] => Array.from({ length: n }, (_, i) => { const a = (i / n) * Math.PI * 2; return [(w / 2) * Math.cos(a), (d / 2) * Math.sin(a)] as P2; });
/** degrees to turn a part about y so its front (+z) faces along a plan direction */
export const yawTo = (n: P2) => (Math.atan2(n[0], n[1]) * 180) / Math.PI;
