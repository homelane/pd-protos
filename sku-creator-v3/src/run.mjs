// SKU Creator V3, loop K13: the run solver (pure). A run is a wall's length, what is at each end (a wall or open), and the
// units wanted in order; it gives each unit its width, puts a filler at each wall end, an end panel at each open end, and
// lays the skirting and the counter top. Order of fitting (PD's): fillers at their least, then the shutter units take the
// odd millimetres in 1 mm steps (each within its range), then the fillers up to 50 mm; drawer units stay at standard widths.
//   run = { kind: 'base' | 'wall', length, ends: ['wall' | 'open', 'wall' | 'open'], units: [{ id, loop, layout, W, flex?: [min, max], std?: [..], D, H, role?: 'sink' | 'hob' | 'tall' }] }
import { RUN } from './rules/kitchen-run.mjs';

export function solveRun(run, R = RUN) {
  const notes = [], units = run.units.map((u) => ({ ...u })), ends = run.ends;
  const panels = ends.map((e) => (e === 'open' ? R.endPanel.t : 0)), wallEnds = ends.map((e) => e === 'wall');
  const fill = wallEnds.map((w) => (w ? R.filler.minAtWall : 0));
  let left = run.length - panels[0] - panels[1] - fill[0] - fill[1] - units.reduce((a, u) => a + u.W, 0);
  const flex = units.filter((u) => u.flex);
  // shrink or grow the shutter units, evenly, each within its range
  for (let pass = 0; pass < 2000 && left !== 0 && flex.length; pass++) {
    const can = flex.filter((u) => (left > 0 ? u.W < u.flex[1] : u.W > u.flex[0]));
    if (!can.length) break;
    const step = Math.sign(left) * Math.max(1, Math.floor(Math.abs(left) / can.length));
    for (const u of can) { if (left === 0) break; const room = left > 0 ? u.flex[1] - u.W : u.W - u.flex[0], d = Math.sign(step) * Math.min(Math.abs(step), room, Math.abs(left)); u.W += d; left -= d; }
  }
  // what the shutter units can't take goes to the wall fillers, up to 50 each
  for (let i = 0; i < 2 && left > 0; i++) if (wallEnds[i]) { const d = Math.min(left, R.filler.max - fill[i]); fill[i] += d; left -= d; }
  const ok = left === 0;
  if (!ok) notes.push(left > 0 ? `${left} mm left over: the run needs another unit or a wider one` : `${-left} mm too long: the run needs a narrower unit or one fewer`);
  // places, from the left end
  let x = panels[0] + fill[0];
  const fillers = [];
  if (fill[0]) fillers.push({ at: 'left wall', x0: panels[0], w: fill[0] });
  for (const u of units) { u.x0 = x; x += u.W; }
  if (fill[1]) fillers.push({ at: 'right wall', x0: x, w: fill[1] });
  const endPanels = ends.map((e, i) => (e === 'open' ? (() => { const at = i ? units.at(-1) : units[0]; return { at: i ? 'right' : 'left', x0: i ? run.length - R.endPanel.t : 0, t: R.endPanel.t, d: (at?.D ?? 560) + R.endPanel.over, h: at?.H ?? 0, of: at?.id }; })() : null)).filter(Boolean);
  // the skirting along every unit on legs, with a return at each open end
  let skirting = null;
  if (run.kind === 'base') {
    const front = run.length - panels[0] - panels[1], returns = endPanels.map((p) => p.d - R.endPanel.t);
    const pieces = [];
    for (let left = front; left > 0; left -= R.skirting.piece) pieces.push(Math.min(left, R.skirting.piece));
    skirting = { front, pieces, returns, h: R.skirting.h };
  }
  // the counter over the base units, broken by any tall unit; cut-outs for the sink and the hob; joints clear of them
  let counter = null;
  if (run.kind === 'base') {
    const C = R.counter, runs = [];
    let cur = null;
    const startX = fill[0] ? 0 : panels[0];
    units.forEach((u, i) => {
      if (u.role === 'tall') { if (cur) { runs.push(cur); cur = null; } return; }
      if (!cur) cur = { x0: i === 0 ? startX : u.x0, x1: u.x0 + u.W, cutouts: [] };
      cur.x1 = u.x0 + u.W;
      if (i === units.length - 1 && fill[1]) cur.x1 = run.length;
      if (i === units.length - 1 && panels[1]) cur.x1 = run.length;
      if (i === 0 && panels[0]) cur.x0 = 0;
      if (u.role === 'sink') cur.cutouts.push({ kind: 'sink', x0: u.x0 + C.sinkIn, x1: u.x0 + u.W - C.sinkIn, unit: u.id });
      if (u.role === 'hob') cur.cutouts.push({ kind: 'hob', x0: u.x0 + (u.W - C.hob.w) / 2, x1: u.x0 + (u.W + C.hob.w) / 2, unit: u.id });
    });
    if (cur) runs.push(cur);
    for (const r of runs) {
      // joints: as few as the slab allows, each at a unit's edge clear of every cut-out, the longest piece first
      const edges = [...new Set(units.filter((u) => u.x0 >= r.x0 + C.minPiece && u.x0 <= r.x1 - C.minPiece).map((u) => u.x0))].filter((e) => r.cutouts.every((c) => e <= c.x0 - C.jointClear || e >= c.x1 + C.jointClear));
      const joints = []; let from = r.x0;
      while (r.x1 - from > C.piece) { const e = edges.filter((x) => x > from && x - from <= C.piece).at(-1); if (e == null) { notes.push(`no joint fits in the counter from ${from}`); break; } joints.push(e); from = e; }
      r.joints = joints; r.pieces = [r.x0, ...joints, r.x1].slice(1).map((e, i, a) => e - (i ? a[i - 1] : r.x0)); r.depth = C.depth;
    }
    counter = runs;
  }
  return { kind: run.kind, length: run.length, ends, units, fillers, endPanels, skirting, counter, left, ok, notes };
}
