// SKU Creator V3, loop K4: the checks on the base box with upright top rails (the sink unit and the hob unit), on top of
// the base box's own (src/checks.mjs) and, with a Gola channel, K3's (src/checks-gola.mjs). Musts block it going live;
// shoulds are said. The same shape: { id, severity, ok, what }.
import { RULES } from './rules/kitchen-base.mjs';
import { UPRIGHT, SINK, HOB, K4_ASSUMED } from './rules/kitchen-sink.mjs';

/** the base box's rules with the sink unit's widths (Nucleus's: a two-shutter sink unit goes to 1,200, a blind corner sink
 *  from 1,050), for the base box's width check */
export const SINK_RULES = { ...RULES, widths: { ...RULES.widths, shutter: { ...RULES.widths.shutter, S: SINK.widths.S, '(S|S)': SINK.widths['(S|S)'] } }, corner: { ...RULES.corner, widths: SINK.widths['B:S'], usual: SINK.usual['B:S'] } };

export const SINK_CHECKS = [
  { id: 'K4.rails', severity: 'must', rule: 'Both top rails stand on edge (100 mm; the hob unit\'s front rail 50), each joined to both sides on a grid line with a cam and bolt and a dowel 32 mm above, the joint inside the rail; the front rail behind a Gola channel.' },
  { id: 'K4.back', severity: 'must', rule: 'A sink unit has no back: an upright rail at the rear on the bottom holds it square, joined to both sides; the sides carry no groove. A hob unit keeps its back in the groove, the rear rail in front of it.' },
  { id: 'K4.sink', severity: 'must', rule: "A sink unit: shutters only, no shelves, and the bowl fits between the rails' inner faces." },
  { id: 'K4.hob', severity: 'must', rule: 'A hob unit: every drawer box passes under the front rail, the top one at least 3 mm below it.' },
  { id: 'K4.data', severity: 'should', rule: "Every number is Nucleus's or the base box's; anything assumed or changed from Nucleus is said." },
];

export function checkSink(u) {
  const out = [], put = (id, ok, what) => out.push({ id, severity: SINK_CHECKS.find((c) => c.id === id).severity, ok, what });
  const { D, H, t } = u, sink = u.back === 'none';
  const rail = (id) => u.parts.find((p) => p.id === id);
  const jointsOf = (p) => { const uc = D - (p.box[2] + p.box[5]) / 2; return ['L', 'R'].map((s) => u.side[s].holes.filter((h) => Math.abs(h.u - uc) < 0.6 && h.v > p.box[1] && h.v < p.box[4])); };
  {
    const bad = [];
    for (const id of ['railF', 'railR']) {
      const p = rail(id);
      if (!p?.upright) { bad.push(`${id} is not upright`); continue; }
      const h = p.box[4] - p.box[1];
      if (Math.abs(h - (id === 'railF' && !sink ? UPRIGHT.hobFront.h : UPRIGHT.rail.h)) > 0.01) bad.push(`${p.name} ${h} mm tall`);
      for (const [i, js] of jointsOf(p).entries()) if (!js.some((x) => x.purpose === 'joint bolt') || !js.some((x) => x.purpose === 'dowel')) bad.push(`${p.name} not joined to the ${'LR'[i]} side`);
    }
    const f = rail('railF');
    if (u.opening === 'Gola' && f && f.box[5] > D - 36 + 0.01) bad.push('the front rail stands in the Gola channel');
    put('K4.rails', !bad.length, bad.length ? bad.join('; ') : `front and rear rails upright, ${rail('railF').box[4] - rail('railF').box[1]} and ${rail('railR').box[4] - rail('railR').box[1]} mm, each joined on the grid at ${jointsOf(rail('railF'))[0].concat(jointsOf(rail('railR'))[0]).filter((x) => x.purpose === 'joint bolt').map((x) => x.v).join(', ')} mm`);
  }
  {
    const bad = [], back = u.parts.find((p) => p.role === 'back'), b = rail('railB');
    if (sink) {
      if (back) bad.push('a back in a sink unit');
      if (!b) bad.push('no rear rail on the bottom');
      else for (const [i, js] of jointsOf(b).entries()) if (!js.some((x) => x.purpose === 'joint bolt')) bad.push(`the bottom rail not joined to the ${'LR'[i]} side`);
      if (u.side.L.groove.depth || u.side.R.groove.depth) bad.push('a groove in the sides with no back');
    } else {
      if (!back) bad.push('no back');
      if (back && rail('railR').box[2] < back.box[5] - 0.01) bad.push('the rear rail stands in the back');
    }
    put('K4.back', !bad.length, bad.length ? bad.join('; ') : sink ? `no back: a ${UPRIGHT.bottomRail.h} mm upright rail at the rear on the bottom, joined to both sides` : 'a 6 mm back in the groove, the rear rail in front of it');
  }
  if (sink) {
    const bad = [], clear = rail('railF').box[2] - rail('railR').box[5];
    if (u.drawers.length || (u.pullout ?? null)) bad.push('a drawer or pull-out under a sink');
    if ((u.shelves ?? []).length || u.shelvesMax) bad.push('shelves under a sink');
    if (clear < SINK.bowl.depth) bad.push(`${clear} mm between the rails, under the ${SINK.bowl.depth} mm bowl`);
    put('K4.sink', !bad.length, bad.length ? bad.join('; ') : `${u.doors.length} shutter${u.doors.length > 1 ? 's' : ''}, no shelves; ${clear} mm between the rails for a bowl of ${SINK.bowl.depth} (assumed)`);
  } else {
    const bad = [], under = H - rail('railF').box[4] + rail('railF').box[1];
    for (const d of u.drawers) if (!d.box || d.box.y0 + d.box.h > H - (rail('railF').box[4] - rail('railF').box[1]) - HOB.clear + 0.01) bad.push(`${d.name}'s box reaches the front rail`);
    const top = Math.max(...u.drawers.map((d) => d.box.y0 + d.box.h));
    put('K4.hob', !bad.length, bad.length ? bad.join('; ') : `${u.drawers.length} drawers, the top box ${Math.round(H - (rail('railF').box[4] - rail('railF').box[1]) - top)} mm under the front rail`);
    void under;
  }
  {
    const named = [...K4_ASSUMED];
    if (u.golaChanged) named.push(`changed from Nucleus: ${u.golaChanged}`);
    put('K4.data', false, named.join('; '));
  }
  return out;
}
