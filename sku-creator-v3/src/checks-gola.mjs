// SKU Creator V3, loop K3: the checks on a Gola unit, on top of the base box's own (src/checks.mjs). Musts block it going
// live; shoulds are said. The same shape: { id, severity, ok, what }.
import { GOLA } from './rules/kitchen-gola.mjs';

export const GOLA_CHECKS = [
  { id: 'K3.gola.channel', severity: 'must', rule: 'An L channel along the top; every front that moves has a channel above it at least 20 mm tall to be gripped by (the L channel over the top front, a C channel over each one under another front).' },
  { id: 'K3.gola.notch', severity: 'must', rule: 'Each channel is notched into both sides at its own height and depth, and no hole in a side comes into a notch.' },
  { id: 'K3.gola.top', severity: 'must', rule: 'The front top rail, or a full top, sits back behind the L channel; nothing of the box stands in front of a channel.' },
  { id: 'K3.gola.profile', severity: 'should', rule: "Every number is Nucleus's, Hettich's or sold; the profiles' section is named as assumed until Hettich's drawing comes, and a front changed from Nucleus's formula is said." },
];

export function checkGola(u) {
  const out = [], put = (id, ok, what) => out.push({ id, severity: GOLA_CHECKS.find((c) => c.id === id).severity, ok, what });
  const { H, D, W } = u, ch = u.channels ?? [], moving = u.fronts.filter((f) => ['door', 'drawer', 'pullout'].includes(f.kind));
  {
    const bad = [], top = ch.find((c) => c.kind === 'L');
    if (!top || top.y1 < H - 0.01) bad.push('no L channel at the top');
    for (const f of moving) {
      const t0 = f.y0 + f.h, over = u.fronts.filter((g) => g !== f && g.y0 > f.y0 + 1 && g.x0 < f.x0 + f.w && f.x0 < g.x0 + g.w).sort((a, b) => a.y0 - b.y0)[0];
      const t1 = over ? over.y0 : H, c = over ? ch.find((x) => x.kind === 'C' && Math.abs(x.y0 - t0) < 0.6 && Math.abs(x.y1 - t1) < 0.6) : ch.find((x) => x.kind === 'L');
      if (t1 - t0 < GOLA.grip.min - 0.01) bad.push(`${f.name ?? f.id} has ${Math.round(t1 - t0)} mm above it to grip`);
      else if (!c) bad.push(`${f.name ?? f.id} has no channel above it`);
    }
    const nC = ch.filter((c) => c.kind === 'C').length;
    put('K3.gola.channel', !bad.length, bad.length ? bad.join('; ') : `an L channel at the top${nC ? ` and ${nC} C channel${nC > 1 ? 's' : ''} (at ${ch.filter((c) => c.kind === 'C').map((c) => `${c.y0} to ${c.y1}`).join(', ')} mm)` : ''}; every front has its grip, ${Math.min(...moving.map((f) => { const over = u.fronts.filter((g) => g !== f && g.y0 > f.y0 + 1 && g.x0 < f.x0 + f.w && f.x0 < g.x0 + g.w).sort((a, b) => a.y0 - b.y0)[0]; return Math.round((over ? over.y0 : H) - (f.y0 + f.h)); }))} mm or more`);
  }
  {
    const bad = [];
    for (const s of ['L', 'R']) {
      const sd = u.side[s];
      for (const c of ch) if (!sd.notches.some((n) => Math.abs(n.v0 - c.y0) < 0.6 && Math.abs(n.v1 - c.y1) < 0.6 && n.depth === c.depth)) bad.push(`${s}: no notch for the ${c.kind} channel at ${c.y0}`);
      for (const h of sd.holes) for (const n of sd.notches) if (h.u - h.dia / 2 < n.depth + 2 && h.v + h.dia / 2 > n.v0 - 2 && h.v - h.dia / 2 < n.v1 + 2) bad.push(`${s}: ${h.purpose} at ${h.u}, ${h.v} comes into the notch at ${n.v0} to ${n.v1}`);
    }
    put('K3.gola.notch', !bad.length, bad.length ? bad.slice(0, 3).join('; ') : `${ch.length} notch${ch.length > 1 ? 'es' : ''} in each side, ${GOLA.top.depth} mm deep; every hole at least 2 mm clear of them`);
  }
  {
    const bad = [], rail = u.parts.find((p) => p.id === 'railF'), top = u.parts.find((p) => p.id === 'top');
    if (rail && rail.box[5] > D - GOLA.top.depth + 0.01) bad.push(`the front rail reaches ${rail.box[5]} mm, into the channel`);
    if (top && top.box[5] > D - GOLA.top.depth + 0.01) bad.push(`the top reaches ${top.box[5]} mm, into the channel`);
    for (const p of u.parts.filter((x) => ['shelf', 'rail', 'top', 'bottom'].includes(x.role) && x.box)) for (const c of ch.filter((c) => c.kind === 'C')) if (p.box[5] > D - c.depth + 0.01 && p.box[4] > c.y0 + 0.01 && p.box[1] < c.y1 - 0.01) bad.push(`${p.name} stands in the C channel at ${c.y0}`);
    put('K3.gola.top', !bad.length, bad.length ? bad.join('; ') : `the ${top ? 'top' : 'front rail'} sits ${GOLA.top.depth} mm back behind the L channel`);
  }
  {
    const P = GOLA.profiles, L = ch.filter((c) => c.kind === 'L').length, C = ch.filter((c) => c.kind === 'C').length;
    const named = [...GOLA.assumed];
    if (u.golaChanged) named.push(`changed from Nucleus: ${u.golaChanged}`);
    put('K3.gola.profile', false, `${P.makerName} profiles, ${W} mm each: ${L} L (${P.L.article}) and ${C} C (${P.C.article}), in any of 6 finishes; ${named.join('; ')}`);
  }
  return out;
}
