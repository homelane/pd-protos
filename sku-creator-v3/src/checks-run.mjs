// SKU Creator V3, loop K13: the checks on a solved kitchen run. Musts block it going live; shoulds are said.
import { RUN, K13_ASSUMED } from './rules/kitchen-run.mjs';

export const RUN_CHECKS = [
  { id: 'K13.fit', severity: 'must', rule: 'The units, fillers and end panels fill the wall exactly; a run that can\'t be filled is refused with its reason, never forced.' },
  { id: 'K13.fillers', severity: 'must', rule: 'A filler only at a wall end, 20 to 50 mm (PD: at most 50); an open end has an end panel, never a filler.' },
  { id: 'K13.widths', severity: 'must', rule: "Drawer units at standard widths (450 to 900); shutter units within their range, in 1 mm steps; each unit holds its own loop's musts at its width." },
  { id: 'K13.ends', severity: 'must', rule: "An end panel at each open end: 18 mm, its unit's depth and 20 more, its unit's height (Nucleus BEP, WEP, TU-EP)." },
  { id: 'K13.counter', severity: 'must', rule: 'The counter over every base unit (a tall unit breaks it), 600 deep, in pieces at most 3,000 long, each joint at a unit\'s edge 100 mm clear of a cut-out; a sink cut-out inside its unit, a hob\'s centred on a unit wide enough for it.' },
  { id: 'K13.skirting', severity: 'must', rule: 'The skirting along every unit on legs, in pieces at most 2,400, with a return along each open end.' },
  { id: 'K13.data', severity: 'should', rule: 'Every number is PD\'s, Nucleus\'s or assumed and said.' },
];
export function checkRun(r, unitMusts = () => []) {
  const out = [], put = (id, ok, what) => out.push({ id, severity: RUN_CHECKS.find((c) => c.id === id).severity, ok, what });
  const sum = r.units.reduce((a, u) => a + u.W, 0) + r.fillers.reduce((a, f) => a + f.w, 0) + r.endPanels.reduce((a, p) => a + p.t, 0);
  put('K13.fit', r.ok && sum === r.length, r.ok ? `${r.units.length} units ${r.units.map((u) => u.W).join(' + ')}, fillers ${r.fillers.map((f) => f.w).join(' + ') || 'none'}, end panels ${r.endPanels.length}: ${sum} of ${r.length} mm` : `refused: ${r.notes.join('; ')}`);
  if (!r.ok) return out;
  {
    const bad = [];
    for (const f of r.fillers) if (f.w > RUN.filler.max || f.w < RUN.filler.minAtWall) bad.push(`${f.at} filler ${f.w} mm`);
    r.ends.forEach((e, i) => { const has = r.fillers.some((f) => f.at.startsWith(i ? 'right' : 'left')); if (e === 'open' && has) bad.push('a filler at an open end'); if (e === 'wall' && !has) bad.push('no filler at a wall'); });
    put('K13.fillers', !bad.length, bad.length ? bad.join('; ') : r.fillers.length ? r.fillers.map((f) => `${f.w} mm at the ${f.at}`).join(', ') : 'open at both ends, no fillers');
  }
  {
    const bad = [];
    for (const u of r.units) {
      if (u.std && !u.std.includes(u.W)) bad.push(`${u.id} ${u.W} mm, not a standard width`);
      if (u.flex && (u.W < u.flex[0] || u.W > u.flex[1])) bad.push(`${u.id} ${u.W} mm, outside ${u.flex.join(' to ')}`);
      const m = unitMusts(u); if (m.length) bad.push(`${u.id} at ${u.W} mm fails ${m.join(', ')}`);
    }
    put('K13.widths', !bad.length, bad.length ? bad.join('; ') : r.units.map((u) => `${u.id} ${u.W}${u.flex ? ' (odd widths)' : ''}`).join(', '));
  }
  {
    const bad = [], want = r.ends.filter((e) => e === 'open').length;
    if (r.endPanels.length !== want) bad.push(`${r.endPanels.length} end panels for ${want} open ends`);
    for (const p of r.endPanels) { const u = r.units.find((x) => x.id === p.of); if (p.d !== (u?.D ?? 560) + RUN.endPanel.over || p.h !== u?.H) bad.push(`the ${p.at} end panel ${p.d} deep, ${p.h} high`); }
    put('K13.ends', !bad.length, bad.length ? bad.join('; ') : r.endPanels.length ? r.endPanels.map((p) => `${p.at}: ${p.t} × ${p.d} × ${p.h}`).join(', ') : 'walls at both ends');
  }
  if (r.kind === 'base') {
    const bad = [], C = RUN.counter;
    for (const c of r.counter) {
      for (const p of c.pieces) if (p > C.piece) bad.push(`a piece ${p} mm`);
      for (const j of c.joints) for (const k of c.cutouts) if (j > k.x0 - C.jointClear && j < k.x1 + C.jointClear) bad.push(`a joint at ${j} by the ${k.kind}`);
      for (const k of c.cutouts) { const u = r.units.find((x) => x.id === k.unit); if (k.x0 < u.x0 + 1 || k.x1 > u.x0 + u.W - 1) bad.push(`the ${k.kind}'s cut-out outside its unit`); }
    }
    const base = r.units.filter((u) => u.role !== 'tall'), covered = base.every((u) => r.counter.some((c) => c.x0 <= u.x0 && c.x1 >= u.x0 + u.W));
    if (!covered) bad.push('a base unit with no counter over it');
    put('K13.counter', !bad.length, bad.length ? bad.join('; ') : r.counter.map((c) => `${c.x1 - c.x0} mm in ${c.pieces.length} piece${c.pieces.length > 1 ? 's' : ''} (${c.pieces.join(' + ')})${c.cutouts.length ? `, cut-outs: ${c.cutouts.map((k) => k.kind).join(', ')}` : ''}`).join('; '));
    const s = r.skirting, sb = [];
    if (s.pieces.reduce((a, p) => a + p, 0) !== s.front) sb.push('the skirting short of the run');
    if (s.pieces.some((p) => p > RUN.skirting.piece)) sb.push('a skirting piece too long');
    if (s.returns.length !== r.endPanels.length) sb.push('a return missing');
    put('K13.skirting', !sb.length, sb.length ? sb.join('; ') : `${s.front} mm in ${s.pieces.length} piece${s.pieces.length > 1 ? 's' : ''}${s.returns.length ? `, returns ${s.returns.join(' and ')} mm` : ''}`);
  }
  put('K13.data', false, `assumed until the site and the makers say: ${K13_ASSUMED.join('; ')}`);
  return out;
}
