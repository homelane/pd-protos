// SKU Creator V3, loop W6: the back panel's rulebook (PD, 16 Dec 2026: "Let's get the full ply back panels as part of the
// modular furniture"; "the back panel is also modular, so it should go as part of the modular itself"; "If there is a size
// limitation, we can also put two together"; "we should not repeat units ever, and every module SKU should essentially be
// the smallest unit there. The size range adherence must always be there").
//
// One panel, the smallest unit: a full ply board faced in the shade, edged all round, screwed to the wall on ply battens.
// Nucleus sells it twice, vertical (WP-VP-SQ, 200-1200 wide, 200-2100 high) and horizontal (WP-HP-SQ, 200-2100 wide,
// 200-1200 high): one board turned, so V3 makes it once. A wall wider or taller than one board is a run of panels side by
// side (runOf), each its own panel in its range, never a bigger SKU. The frame and beading some panels carry (Nucleus's
// WPF, Wall Panel Frame), flutes and inlay are non-modular and sit apart (PD, 16 Dec 2026: "All the beads and flutes are
// non-modular, so they should sit separately"). Every number says where it comes from.
import { BOARD } from './materials.mjs';

export const W6_RULES_VERSION = 'W6.2026-12-16.1';

export const PANEL = {
  // the board: full ply (PD: "full ply back panels"), V3's 16 mm BWR ply box board; any of V3's 16 mm box boards may be
  // picked on Availability (the board layer), the build doesn't change
  board: { id: 'bwr16', t: 16, src: 'pd' },
  // faced in the shade on the front (the finish layer, the laminate's own 1 mm) and a 0.8 mm balancing laminate behind,
  // so the board stays flat on the wall (assumed: the usual for a laminated panel)
  face: { t: 1, src: 'assumed' }, balance: { t: 0.8, src: 'assumed' },
  // edged on all four sides, 1 mm PVC in the shade (assumed); the board is cut that much under the panel's size
  edge: { t: 1, sides: 4, src: 'assumed' },
  // the size range (PD: "The size must range within something to something that we have defined"): Nucleus's own ranges
  // for WP-VP-SQ and WP-HP-SQ, 200 to 2,100 each way with the shorter side at most 1,200, in 1 mm steps (PD, 14 Dec 2026:
  // a min/max and a 1 mm step for every unit)
  size: { min: 200, max: 2100, short: 1200, step: 1, src: 'nucleus' },
  // the board it is cut from: an 8 x 4 sheet, 2,440 x 1,220 (PD, 19 Oct 2026), 10 mm trimmed off each edge before cutting
  sheet: { L: 2440, W: 1220, trim: 10, src: 'pd' },
  // fixed to the wall on horizontal battens of the same ply, 75 mm deep, 25 mm in from each side, one 75 mm from the top
  // and one from the bottom and the rest at most 600 mm apart; the panel screwed to them through the face from behind
  // the batten (assumed until the installation sheet is read)
  batten: { h: 75, t: 16, inset: 25, edge: 75, gap: 600, src: 'assumed' },
  // panels side by side in a run: butted, a 2 mm shadow line between (assumed), each at least the range's least
  joint: { gap: 2, src: 'assumed' },
};

export const W6_ASSUMED = [
  'the face laminate 1 mm and a 0.8 mm balancing laminate behind',
  'edged all round in 1 mm PVC in the shade',
  'fixed on 16 mm ply battens 75 deep: 25 in from each side, one 75 from the top and one from the bottom, the rest at most 600 apart',
  'panels in a run butted with a 2 mm shadow line',
];

/** the panel's size in its range: both sides 200 to 2,100, the shorter at most 1,200 (one sheet) */
export function sizeAllowed(W, H) {
  const S = PANEL.size, ok = (x) => Number.isFinite(x) && x >= S.min && x <= S.max && Math.abs(x - Math.round(x / S.step) * S.step) < 1e-6;
  return ok(W) && ok(H) && Math.min(W, H) <= S.short;
}

/** the thickness on the wall: the batten, the board and its two laminates */
export const depthOf = () => PANEL.batten.t + PANEL.board.t + PANEL.face.t + PANEL.balance.t;

/** a wall stretch W x H as a run of panels side by side (PD: "we can also put two together, or it could be individual
 *  boxes that are basically put together"): the fewest panels that keep each in its range, as even as whole millimetres
 *  allow; null when the height is outside the range or the stretch can't be split into panels of 200 or more */
export function runOf(W, H) {
  const S = PANEL.size, g = PANEL.joint.gap;
  if (!(H >= S.min && H <= S.max)) return null;
  const most = H <= S.short ? S.max : S.short;   // a panel up to 1,200 high may be up to 2,100 wide; a taller one up to 1,200
  for (let n = Math.max(1, Math.ceil((W + g) / (most + g))); n <= 40; n++) {
    const net = W - g * (n - 1), each = Math.floor(net / n), widths = Array.from({ length: n }, (_, i) => (i < net - each * n ? each + 1 : each));
    if (widths.every((w) => sizeAllowed(w, H))) return { n, widths, H, gap: g };
    if (each < S.min) return null;
  }
  return null;
}

export const boardLabel = () => BOARD.get(PANEL.board.id)?.label ?? PANEL.board.id;
