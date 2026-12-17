// SKU Creator V3, loop K13: the runs it is tested on (pure, for the loop and the page): a few kitchens' walls as homes lay
// them, each unit the loop that builds it, its layout, its starting width and whether it is standard (drawer units) or takes
// the odd millimetres (shutter units, in their range).
import { RUN } from './rules/kitchen-run.mjs';

const D = RUN.drawerWidths;
// the runs: a few kitchens' walls, as homes lay them (a sink, drawers, a hob, shutters, a tall housing; a wall row over)
export const TEMPLATES = {
  sinkHob: { kind: 'base', units: [{ id: 'sink', loop: 'K4', layout: '(S|S)', W: 800, flex: [600, 900], role: 'sink' }, { id: 'drawers', loop: 'K1', layout: '[D/D/D]g', W: 600, std: D }, { id: 'hob', loop: 'K4', layout: '[D/D/D]g', W: 600, std: D, role: 'hob' }, { id: 'shutter', loop: 'K1', layout: 'S', W: 450, flex: [300, 600] }] },
  tallSink: { kind: 'base', units: [{ id: 'tall', loop: 'K12', layout: 'OVM', W: 600, std: [600], role: 'tall' }, { id: 'drawers', loop: 'K1', layout: '[D/D]e', W: 800, std: D }, { id: 'sink', loop: 'K4', layout: 'S', W: 550, flex: [500, 600], role: 'sink' }, { id: 'shutters', loop: 'K1', layout: '(S|S)', W: 800, flex: [600, 900] }] },
  hobRun: { kind: 'base', units: [{ id: 'shutters', loop: 'K1', layout: '(S|S)', W: 700, flex: [600, 900] }, { id: 'hob', loop: 'K4', layout: '[D/D/D]g', W: 800, std: D, role: 'hob' }, { id: 'drawers', loop: 'K1', layout: '[D/D/D]g', W: 500, std: D }, { id: 'pantry', loop: 'K12', layout: 'S', W: 450, flex: [300, 600], role: 'tall' }] },
  wallRow: { kind: 'wall', units: [{ id: 'wall1', loop: 'K7', layout: '(S|S)', W: 800, flex: [600, 900] }, { id: 'chimney', loop: 'K9', layout: '(S|S)', W: 900, flex: [650, 900] }, { id: 'micro', loop: 'K7', layout: 'OM', W: 600, std: [600], H: 464 }, { id: 'wall2', loop: 'K7', layout: 'S', W: 450, flex: [300, 600] }] },
};
export const HEIGHT = { K1: 700, K4: 700, K7: 720, K9: 720, K12: 2032 }, DEPTH = { K1: 560, K4: 560, K12: 560, K7: 330, K9: 330 };
export const OPENING = { K1: 'Handle', K4: 'Handle', K7: 'Handle', K9: 'Handle', K12: 'Handle' };
/** a run of one template at a length, between its ends, ready for the solver */
export const runOf = (key, length, ends) => { const T = TEMPLATES[key]; return { kind: T.kind, length, ends, units: T.units.map((u) => ({ ...u, H: u.H ?? HEIGHT[u.loop], D: DEPTH[u.loop] })) }; };
/** the shortest and longest length a template fills between its ends */
export const spanOf = (key, ends) => {
  const T = TEMPLATES[key], ex = ends.reduce((a, e) => a + (e === 'open' ? RUN.endPanel.t : 0), 0), walls = ends.filter((e) => e === 'wall').length;
  return [T.units.reduce((a, u) => a + (u.flex ? u.flex[0] : u.W), 0) + ex + walls * RUN.filler.minAtWall, T.units.reduce((a, u) => a + (u.flex ? u.flex[1] : u.W), 0) + ex + walls * RUN.filler.max];
};
