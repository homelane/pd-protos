// Turning a whole piece about the vertical (a set's side sofas face in): each part's centre swung round the pivot and
// its own turn combined with the piece's. A part turns x, then y, then z (ir.ts rotatePoint), so the combined turn is
// read back out of the matrix in that order.
import type { Part } from '../../ir.js';

type M3 = number[][];
const mul = (a: M3, b: M3): M3 => a.map((r) => [0, 1, 2].map((j) => r[0] * b[0][j] + r[1] * b[1][j] + r[2] * b[2][j]));
const rad = (d: number) => (d * Math.PI) / 180, deg = (r: number) => (r * 180) / Math.PI;
const rx = (a: number): M3 => [[1, 0, 0], [0, Math.cos(a), -Math.sin(a)], [0, Math.sin(a), Math.cos(a)]];
const ry = (b: number): M3 => [[Math.cos(b), 0, Math.sin(b)], [0, 1, 0], [-Math.sin(b), 0, Math.cos(b)]];
const rz = (c: number): M3 => [[Math.cos(c), -Math.sin(c), 0], [Math.sin(c), Math.cos(c), 0], [0, 0, 1]];

/** a part's turn as a matrix: x first, then y, then z (Rz . Ry . Rx) */
const matrixOf = (rot?: [number, number, number]): M3 => {
  const [a, b, c] = (rot ?? [0, 0, 0]).map(rad);
  return mul(rz(c), mul(ry(b), rx(a)));
};
/** the x, y, z turn (degrees) that makes a matrix, in the order a part turns */
const eulerOf = (m: M3): [number, number, number] => {
  const b = Math.asin(Math.max(-1, Math.min(1, -m[2][0])));
  if (Math.abs(Math.cos(b)) < 1e-6) return [deg(Math.atan2(-m[1][2], m[1][1])), deg(b), 0];
  const round = (v: number) => Math.round(v * 1e6) / 1e6;
  return [round(deg(Math.atan2(m[2][1], m[2][2]))), round(deg(b)), round(deg(Math.atan2(m[1][0], m[0][0])))];
};

/** the parts turned `degrees` about the vertical through (0, 0) (positive turns the piece's front, +z, toward +x), then moved by (dx, dz) */
export function turnParts(parts: Part[], degrees: number, dx = 0, dz = 0): Part[] {
  const g = ry(rad(degrees));
  return parts.map((p) => {
    const [x, y, z] = p.at;
    const at: [number, number, number] = [g[0][0] * x + g[0][2] * z + dx, y, g[2][0] * x + g[2][2] * z + dz];
    const rot = degrees % 360 === 0 ? p.rot : eulerOf(mul(g, matrixOf(p.rot)));
    return { ...p, at, ...(rot ? { rot } : {}) };
  });
}
