// SKU Creator V3, loop K5: the checks on the base box with no bottom panel, on top of the base box's own (src/checks.mjs),
// K4's with upright rails (src/checks-sink.mjs) and K3's with a Gola channel. Musts block it going live; shoulds are said.
import { RULES } from './rules/kitchen-base.mjs';
import { K5, K5_ASSUMED } from './rules/kitchen-nobottom.mjs';

export const NOBOTTOM_CHECKS = [
  { id: 'K5.floor', severity: 'must', rule: "With no bottom, the sides run on to the floor in place of the legs, stopping 10 mm off it, so the counter lands with the run's; no legs. With rails for a bottom, the two flat rails sit where the bottom would, joined to both sides, on legs." },
  { id: 'K5.rear', severity: 'must', rule: 'Every box is held square at the rear: a back, or two 100 mm upright rails at the rear (one under the top, one low), or a rear rail on the bottom rails; every rail joined to both sides. The 300 mm frame has none: it is fixed to the civil platform it stands against, as Nucleus builds it.' },
  { id: 'K5.fronts', severity: 'must', rule: "The fronts stay inside the box's width and under the counter, from at least 1 mm off the floor (fronts to the floor, as Nucleus draws them) or the plinth's top (a skirting unit)." },
  { id: 'K5.inside', severity: 'must', rule: "No shelf in any of them; a drawer box or pull-out runs on the sides above the floor gap. A bottom drawer front run on to the floor hangs below its box: the box sits on the side's lowest grid line, its runner's move measured from there." },
  { id: 'K5.data', severity: 'should', rule: "Every number is Nucleus's or the base box's; anything assumed is said." },
];

export function checkNoBottom(u) {
  const out = [], put = (id, ok, what) => out.push({ id, severity: NOBOTTOM_CHECKS.find((c) => c.id === id).severity, ok, what });
  const { D, H } = u, part = (id) => u.parts.find((p) => p.id === id), foot = u.sideFrom;
  const joined = (p) => { const uc = D - (p.box[2] + p.box[5]) / 2; return ['L', 'R'].every((s) => u.side[s].holes.some((h) => h.purpose === 'joint bolt' && Math.abs(h.u - uc) < p.box[5] - p.box[2] && h.v >= p.box[1] - 0.01 && h.v <= p.box[4] + 0.01)); };
  {
    const bad = [];
    if (part('bottom')) bad.push('a bottom panel');
    if (u.bottom === 'none') {
      if (Math.abs(foot - (-RULES.box.legs + K5.floorGap)) > 0.01) bad.push(`the sides stop at ${foot} mm, not ${K5.floorGap} mm off the floor`);
      if (u.legs.length) bad.push('legs under sides that reach the floor');
    } else {
      for (const id of ['bottomF', 'bottomR']) { const p = part(id); if (!p) bad.push(`no ${id}`); else if (!joined(p)) bad.push(`${p.name} not joined`); }
      if (!u.legs.length) bad.push('no legs');
    }
    put('K5.floor', !bad.length, bad.length ? bad.join('; ') : u.bottom === 'none' ? `no bottom: the sides run to ${K5.floorGap} mm off the floor, the counter at the run's` : 'two flat rails in place of the bottom, on legs');
  }
  {
    const bad = [], back = u.parts.find((p) => p.role === 'back'), rails = ['backRailT', 'backRailB', 'railB'].map(part).filter(Boolean);
    const frame = /^frame/.test(u.family ?? '');
    if (frame) { put('K5.rear', !back && !rails.length, 'the frame: no back, no rear rails, fixed to the civil platform (Nucleus)'); }
    else {
    if (!back && rails.length < 1) bad.push('nothing holds it square at the rear');
    if (!back && u.bottom === 'none' && rails.length < 2) bad.push('one rear rail only');
    for (const p of rails) if (!joined(p)) bad.push(`${p.name} not joined to both sides`);
    if (back && back.box[1] < foot - 0.01) bad.push('the back below the sides');
    put('K5.rear', !bad.length, bad.length ? bad.join('; ') : [back ? 'a back' : null, rails.length ? `${rails.length} upright rail${rails.length > 1 ? 's' : ''} at the rear` : null].filter(Boolean).join(' and ') + ', joined to both sides');
    }
  }
  {
    const bad = [];
    for (const f of u.fronts) if (f.y0 < u.floorAt + 1 - 0.01 || f.y0 + f.h > H + 0.01 || f.x0 < -0.01 || f.x0 + f.w > u.W + 0.01) bad.push(`${f.name} outside the box`);
    const lo = Math.min(...u.fronts.map((f) => f.y0));
    put('K5.fronts', !bad.length, bad.length ? bad.join('; ') : lo < 0 ? `the fronts run to ${Math.round(lo - u.floorAt)} mm off the floor` : 'the fronts stop at the plinth, a skirting under them');
  }
  {
    const bad = [];
    if ((u.shelves ?? []).length) bad.push('a shelf');
    for (const d of u.drawers) if (!d.box || d.box.y0 < foot) bad.push(`${d.name}'s box below the sides`);
    const hang = u.drawers.find((d) => d.below);
    put('K5.inside', !bad.length, bad.length ? bad.join('; ') : `no shelf${u.drawers.length ? `; ${u.drawers.length} drawer boxes on the sides` : ''}${hang ? `; the bottom front runs ${hang.below} mm below where its box could sit, its box on the side's lowest grid line` : ''}`);
  }
  put('K5.data', false, [...K5_ASSUMED, ...(u.golaChanged ? [`changed from Nucleus: ${u.golaChanged}`] : [])].join('; '));
  return out;
}
