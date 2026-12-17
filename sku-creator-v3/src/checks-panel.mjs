// SKU Creator V3, loop W6: every rule of the back panel, checked on every configuration the loop builds. A must that fails
// keeps the loop from going live; a should is reported.
import { PANEL, sizeAllowed, W6_ASSUMED } from './rules/panel.mjs';
import { battensFor } from './panel.mjs';

export const W6_CHECKS = [
  { id: 'W6.size.range', severity: 'must', rule: `The panel is in its range: ${PANEL.size.min} to ${PANEL.size.max} mm each way, the shorter side at most ${PANEL.size.short} (Nucleus's WP-VP-SQ and WP-HP-SQ), in ${PANEL.size.step} mm steps.` },
  { id: 'W6.sheet.fit', severity: 'must', rule: `The panel's board, cut under its edging, comes from one ${PANEL.sheet.L} x ${PANEL.sheet.W} sheet after ${PANEL.sheet.trim} mm is trimmed off each edge.` },
  { id: 'W6.edges', severity: 'must', rule: 'The panel is edged on all four sides, the board cut that much under its size.' },
  { id: 'W6.battens', severity: 'must', rule: `The battens hold the panel: one ${PANEL.batten.edge} mm from the bottom and one from the top (one across the middle of a short panel), none more than ${PANEL.batten.gap} mm apart, each inside the panel and ${PANEL.batten.inset} mm in from its sides.` },
  { id: 'W6.screws', severity: 'must', rule: 'Each batten is screwed to the wall at least twice, every screw on the batten.' },
  { id: 'W6.assumed', severity: 'should', rule: `Every number is a source's; the assumed ones are named until the installation sheet is read: ${W6_ASSUMED.join('; ')}.` },
];

export function checkPanel(u) {
  const out = [], put = (id, ok, why) => out.push({ id, severity: W6_CHECKS.find((c) => c.id === id).severity, ok: !!ok, why: ok ? '' : why });
  put('W6.size.range', sizeAllowed(u.W, u.H), `${u.W} x ${u.H} mm is outside the range`);
  const p = u.parts.find((x) => x.role === 'panel'), S = PANEL.sheet, L = S.L - 2 * S.trim, Wd = S.W - 2 * S.trim;
  put('W6.sheet.fit', p && p.cut.L <= L && p.cut.W <= Wd, `a ${p?.cut.L} x ${p?.cut.W} board does not come from a trimmed ${L} x ${Wd} sheet`);
  const e = PANEL.edge.t;
  put('W6.edges', p && ['L', 'R', 'T', 'B'].every((k) => p.edges[k] === e) && p.cut.L === Math.max(u.W, u.H) - 2 * e && p.cut.W === Math.min(u.W, u.H) - 2 * e, 'an edge is missing or the board is not cut under its edging');
  const bs = u.parts.filter((x) => x.role === 'batten').sort((a, b) => a.box[1] - b.box[1]), B = PANEL.batten, ys = bs.map((b) => b.box[1]);
  const want = battensFor(u.H), inside = bs.every((b) => b.box[0] >= B.inset - 0.5 && b.box[3] <= u.W - B.inset + 0.5 && b.box[1] >= -0.5 && b.box[4] <= u.H + 0.5);
  const spaced = ys.every((y, i) => !i || y - ys[i - 1] <= B.gap + 0.5), ends = bs.length === 1 || (Math.abs(ys[0] - B.edge) < 0.6 && Math.abs(u.H - bs.at(-1).box[4] - B.edge) < 0.6);
  put('W6.battens', bs.length === want.length && inside && spaced && ends, `battens at ${ys.join(', ')} mm on a ${u.H} mm panel`);
  const screws = (id) => u.holes.filter((h) => h.part === id);
  put('W6.screws', bs.every((b) => screws(b.id).length >= 2 && screws(b.id).every((h) => h.u >= b.box[0] && h.u <= b.box[3])), 'a batten has fewer than two screws, or a screw off it');
  put('W6.assumed', false, `assumed: ${W6_ASSUMED.length} numbers`);
  return out;
}
