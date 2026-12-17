// SKU Creator V3, loop W6: the back panel, built from its rulebook (src/rules/panel.mjs). One full ply board faced and
// edged in the shade, on ply battens screwed to the wall. Coordinates as every V3 unit: x across from the left edge, y up
// from the panel's bottom, z out from the wall; a part is a box [x0, y0, z0, x1, y1, z1].
import { PANEL, depthOf, boardLabel } from './rules/panel.mjs';

const r1 = (x) => Math.round(x * 10) / 10;

/** where the battens go, bottom to top: one 75 from the bottom and one from the top, the rest evenly at most 600 apart */
export function battensFor(H) {
  const B = PANEL.batten, lo = B.edge, hi = H - B.edge - B.h;
  if (hi <= lo) return [Math.max(0, (H - B.h) / 2)];                // a short panel: one batten across its middle
  const spans = Math.max(1, Math.ceil((hi - lo) / B.gap)), step = (hi - lo) / spans;
  return Array.from({ length: spans + 1 }, (_, i) => r1(lo + i * step));
}

export function buildPanel(cfg) {
  const W = cfg.W, H = cfg.H, B = PANEL.batten, e = PANEL.edge.t, tb = PANEL.board.t, z0 = B.t;
  const parts = [], notes = [];
  for (const [i, y] of battensFor(H).entries())
    parts.push({ id: `batten${i + 1}`, role: 'batten', name: `Batten ${i + 1}`, board: B.t, box: [B.inset, y, 0, W - B.inset, y + B.h, B.t] });
  parts.push({ id: 'panel', role: 'panel', name: 'Panel', board: tb, box: [0, 0, z0 + PANEL.balance.t, W, H, z0 + PANEL.balance.t + tb],
    cut: { L: Math.max(W, H) - 2 * e, W: Math.min(W, H) - 2 * e, T: tb, grain: W >= H ? 'along the width' : 'along the height' },
    edges: { L: e, R: e, T: e, B: e }, face: PANEL.face.t, balance: PANEL.balance.t });
  // screws: through each batten into the wall at most 400 apart (two at the least), and from behind the batten into the panel
  const holes = [];
  for (const p of parts.filter((x) => x.role === 'batten')) {
    const len = p.box[3] - p.box[0], n = Math.max(2, Math.ceil(len / 400) + 1);
    for (let k = 0; k < n; k++) holes.push({ purpose: 'wall screw', part: p.id, u: r1(p.box[0] + (len * k) / (n - 1) * 0.94 + len * 0.03), v: r1(p.box[1] + B.h / 2) });
  }
  if (W > H) notes.push('a panel wider than it is high: the same panel turned (Nucleus\'s horizontal panel, WP-HP-SQ)');
  return {
    loop: 'W6', layout: 'plain', label: `Back panel ${W} x ${H}`, W, H, D: r1(depthOf()), t: tb, board: PANEL.board.id, boardLabel: boardLabel(), mount: 'wall', wall: true,
    parts, holes, notes, battens: parts.filter((p) => p.role === 'batten').length, fronts: [], doors: [], drawers: [], moving: [],
  };
}
