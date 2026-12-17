// Baked shading for the real look: how much of the open room each point of the model sees (ambient occlusion), stored
// on its vertices (glTF's COLOR_0, which multiplies the base colour). Creases, the gap between two pillows, under the
// comforter's turn-down and where a cushion leans on a pillow darken as they do under a room's soft light, in any
// viewer, SpaceCraft's too, without that viewer computing anything.
// The whole model is drawn into a grid of small cells (its surfaces, cell by cell); from each vertex, rays go out over
// the half-sphere its normal faces and step through the grid; a ray that meets a filled cell within reach is blocked.
import type { Mesh } from './mesh.ts';

export interface AoOptions { cell?: number; reach?: number; rays?: number; strength?: number; floor?: number | null }

/** Each mesh's vertices get `col`: 1 open, lower where the rest of the model (and the floor) hides the room. */
export function bakeAo(meshes: Mesh[], o: AoOptions = {}): void {
  const cell = o.cell ?? 8, reach = o.reach ?? 160, rays = o.rays ?? 32, strength = o.strength ?? 0.6;
  let x0 = Infinity, y0 = Infinity, z0 = Infinity, x1 = -Infinity, y1 = -Infinity, z1 = -Infinity;
  for (const m of meshes) for (let i = 0; i < m.pos.length; i += 3) {
    x0 = Math.min(x0, m.pos[i]); x1 = Math.max(x1, m.pos[i]); y0 = Math.min(y0, m.pos[i + 1]); y1 = Math.max(y1, m.pos[i + 1]); z0 = Math.min(z0, m.pos[i + 2]); z1 = Math.max(z1, m.pos[i + 2]);
  }
  const pad = reach + cell; x0 -= pad; y0 -= pad; z0 -= pad; x1 += pad; y1 += pad; z1 += pad;
  const nx = Math.ceil((x1 - x0) / cell), ny = Math.ceil((y1 - y0) / cell), nz = Math.ceil((z1 - z0) / cell);
  const grid = new Uint8Array(nx * ny * nz);
  const mark = (x: number, y: number, z: number) => {
    const i = Math.floor((x - x0) / cell), j = Math.floor((y - y0) / cell), k = Math.floor((z - z0) / cell);
    if (i >= 0 && j >= 0 && k >= 0 && i < nx && j < ny && k < nz) grid[(j * nz + k) * nx + i] = 1;
  };
  // every triangle drawn into the grid, sampled finer than a cell
  for (const m of meshes) {
    const P = m.pos;
    for (let t = 0; t < m.idx.length; t += 3) {
      const a = m.idx[t] * 3, b = m.idx[t + 1] * 3, c = m.idx[t + 2] * 3;
      const lab = Math.hypot(P[b] - P[a], P[b + 1] - P[a + 1], P[b + 2] - P[a + 2]), lac = Math.hypot(P[c] - P[a], P[c + 1] - P[a + 1], P[c + 2] - P[a + 2]);
      const s = Math.max(1, Math.ceil(Math.max(lab, lac) / (cell * 0.6)));
      for (let u = 0; u <= s; u++) for (let v = 0; v <= s - u; v++) {
        const fu = u / s, fv = v / s, fw = 1 - fu - fv;
        mark(P[a] * fw + P[b] * fu + P[c] * fv, P[a + 1] * fw + P[b + 1] * fu + P[c + 1] * fv, P[a + 2] * fw + P[b + 2] * fu + P[c + 2] * fv);
      }
    }
  }
  // the floor the bed stands on
  const floorY = o.floor === undefined ? y0 + pad : o.floor;
  // the ray directions: a fixed spread over the sphere (Fibonacci), each used where it faces out of the surface
  const dirs: number[][] = [];
  const nDirs = rays * 2;
  for (let i = 0; i < nDirs; i++) { const y = 1 - (2 * (i + 0.5)) / nDirs, r = Math.sqrt(1 - y * y), a = i * 2.399963; dirs.push([Math.cos(a) * r, y, Math.sin(a) * r]); }
  const steps = Math.ceil(reach / (cell * 0.75)), start = cell * 2.6;
  for (const m of meshes) {
    const n = m.pos.length / 3, col = new Array<number>(n);
    for (let k = 0; k < n; k++) {
      const px = m.pos[k * 3], py = m.pos[k * 3 + 1], pz = m.pos[k * 3 + 2];
      let qx = m.nrm[k * 3], qy = m.nrm[k * 3 + 1], qz = m.nrm[k * 3 + 2]; const l = Math.hypot(qx, qy, qz) || 1; qx /= l; qy /= l; qz /= l;
      let seen = 0, total = 0;
      for (const d of dirs) {
        const cos = d[0] * qx + d[1] * qy + d[2] * qz;
        if (cos <= 0.2) continue;                                   // a ray along the surface meets the surface itself
        total += cos;
        let hit = false;
        for (let s = 0; s < steps && !hit; s++) {
          const t = start + s * cell * 0.75, x = px + d[0] * t, y = py + d[1] * t, z = pz + d[2] * t;
          if (floorY != null && y < floorY) { hit = true; break; }
          const i = Math.floor((x - x0) / cell), j = Math.floor((y - y0) / cell), kk = Math.floor((z - z0) / cell);
          if (grid[(j * nz + kk) * nx + i]) hit = true;
        }
        if (!hit) seen += cos;
      }
      const open = total ? seen / total : 1;
      // soft: a deep crease near 0.35, open fabric 1
      col[k] = 1 - strength * (1 - open) ** 1.4;
    }
    // smoothed over each vertex's neighbours, three times: the grid's cells leave a grain a room's soft light never has
    const nb: number[][] = Array.from({ length: n }, () => []);
    for (let t = 0; t < m.idx.length; t += 3) for (let e = 0; e < 3; e++) { const a = m.idx[t + e], b = m.idx[t + ((e + 1) % 3)]; nb[a].push(b); nb[b].push(a); }
    let cur = col;
    for (let pass = 0; pass < 3; pass++) {
      const nx2 = new Array<number>(n);
      for (let k = 0; k < n; k++) { let s2 = cur[k] * 2, c = 2; for (const j of nb[k]) { s2 += cur[j]; c++; } nx2[k] = s2 / c; }
      cur = nx2;
    }
    (m as Mesh & { col?: number[] }).col = cur;
  }
}
