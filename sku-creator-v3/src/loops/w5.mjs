// SKU Creator V3, loop W5: the TV unit as one shell with dividers (PD, 13 Dec 2026: "One shell with dividers, 200 upwards,
// go ahead"). Two end sides, one bottom, one full top, one back; a single divider between two bays; each bay open (0 to 3
// shelves), drawers (1 to 3 high) or a shutter, its contents built by V3's base box builder on W4's layouts; on W2's plinth
// or hung on K7's hangers; one opening across the unit. The builder src/tvunit.mjs, the rules src/rules/tvunit.mjs, the
// checks src/checks-tvunit.mjs.
import fs from 'node:fs';
import path from 'node:path';
import { W5_RULES_VERSION, TVU, KINDS, PREFERRED, drawerBayMin } from '../rules/tvunit.mjs';
import { buildShell, hangerPlaces } from '../tvunit.mjs';
import { checkTvUnit } from '../checks-tvunit.mjs';
import { makersFor } from '../storecfg.mjs';
import * as W4 from './w4.mjs';

const ROOT = path.resolve(import.meta.dirname, '../..');
export const id = 'W5';
export const title = 'TV unit';
export const construct = 'Shell with dividers';
export const box = 'TV unit: one shell (two end sides, bottom, full top, back), single dividers between bays';
export const rulesVersion = W5_RULES_VERSION;
export const options = { top: 'full', back: 'back', bottom: true, stands_on: 'plinth or hung', gola: false, corner: false, room: 'living', bays: 'side by side' };
// a bay's kinds, the catalogue's words for them (the shell's layout is its bays' words, left to right)
export const layouts = () => [
  { key: 'O', label: 'Open bay', kind: 'open' }, { key: 'S', label: 'Shutter bay', kind: 'shutter' },
  { key: 'F', label: 'Flap-down bay', kind: 'flapdown' }, { key: 'U', label: 'Lift-up bay', kind: 'liftup' },
  { key: 'D1', label: 'One drawer', kind: 'drawers', n: 1 }, { key: 'D2', label: 'Two drawers', kind: 'drawers', n: 2 }, { key: 'D3', label: 'Three drawers', kind: 'drawers', n: 3 },
];
const word = (b) => (b.kind === 'open' ? 'O' : b.kind === 'shutter' ? 'S' : b.kind === 'flapdown' ? 'F' : b.kind === 'liftup' ? 'U' : `D${b.n ?? 1}`);
export const configKey = (c) => `${construct}|${JSON.stringify(options)}|${c.mount}|${c.layout}|${c.opening}`;
export const build = (c) => ({ ...buildShell(c), layout: c.layout });
export const check = (u) => checkTvUnit(u);

// the openings a bay's W4 layout has fronts for (an open bay none): the unit's one opening must suit every front bay
const W4L = () => new Map(W4.layouts().map((l) => [l.key, l]));
const LAY = { shutter: 'S', 1: 'D', 2: '[D/D]e', 3: '[D/D/D]e' };
const openingsOf = (b, m) => Object.keys(m.get(['shutter', 'flapdown', 'liftup'].includes(b.kind) ? LAY.shutter : LAY[b.n]).openings); // a flap-down or lift-up takes W4's shutter front

// a representative sample (PD: 2 to 6 bays, 1,200 to 2,400 wide, each kind in each place): every rotation of the three
// kinds at 2 to 6 bays and two set pieces, each at its fronts' widest, middle and narrowest, at the usual heights and depths,
// on the floor and hung, at every opening its bays take, with the standard maker and one other
const SEQS = () => {
  const K = PREFERRED, out = []; // drawers, flap-down, lift-up, open, shutter (PD's order, 13 Dec 2026)
  for (let n = TVU.bays.min; n <= TVU.bays.max; n++) for (let r = 0; r < K.length; r++) out.push(Array.from({ length: n }, (_, i) => K[(i + r) % K.length]));
  // the box shelves (PD, 16 Dec 2026): open bays only, and a drawer beside an open bay, hung or standing
  out.push(['open', 'open'], ['open', 'open', 'open'], ['drawers', 'open']);
  out.push(['drawers', 'open', 'drawers'], ['shutter', 'drawers', 'open', 'drawers', 'shutter'], ['drawers', 'flapdown', 'drawers'], ['liftup', 'open', 'liftup'], ['flapdown', 'flapdown'], ['drawers', 'liftup', 'flapdown', 'drawers']);
  return out;
};
const MODES = { wide: 600, mid: 450, narrow: 0 };
function widths(seq, mode, maker) {
  const n = seq.length, least = (k, i) => (k === 'drawers' ? drawerBayMin(maker, (i === 0) + (i === n - 1)) : ['shutter', 'flapdown', 'liftup'].includes(k) ? 300 : TVU.bay.min);
  const W = seq.map((k, i) => (k === 'open' ? 0 : Math.max(least(k, i), MODES[mode] || least(k, i))));
  const opens = seq.map((k, i) => (k === 'open' ? i : -1)).filter((i) => i >= 0);
  // the open bays take what brings the shell to a sample width (at least 1,200; 1,800 for five or more), 200 at the least
  const target = n >= 5 ? 1800 : 1200, fronts = W.reduce((a, x) => a + x, 0);
  if (opens.length) { const each = Math.max(TVU.bay.min, Math.ceil(Math.max(0, target - fronts) / opens.length / TVU.bay.step) * TVU.bay.step); for (const i of opens) W[i] = mode === 'narrow' ? Math.max(TVU.bay.min, each) : Math.min(Math.max(each, 600), 1200); }
  let total = W.reduce((a, x) => a + x, 0);
  for (let k = 0; total < 1200 && k < 40; k++) { const i = k % n; if (seq[i] !== 'open' && W[i] < TVU.bay.maxFront) { W[i] += TVU.bay.step; total += TVU.bay.step; } }
  return total >= 1200 && total <= TVU.shell.maxW ? W : null;
}
export function configs() {
  const out = [], m = W4L(), seen = new Set();
  for (const seq of SEQS()) for (const mode of Object.keys(MODES)) for (const H of TVU.usualHeights) for (const D of TVU.usualDepths) {
    const makers = [...new Set(['hettich', ...makersFor(m.get('D'), D)])].slice(0, 2);
    for (const maker of makers) {
      const Ws = widths(seq, mode, maker); if (!Ws) continue;
      // drawers by height: one at the lowest, two and three above it, by turns; shelves one in an open bay above the lowest
      let d = 0;
      const bays = seq.map((kind, i) => {
        const b = { W: Ws[i], kind };
        if (kind === 'drawers') b.n = H <= 208 ? 1 : 2 + (d++ % 2);
        if (['open', 'shutter', 'flapdown', 'liftup'].includes(kind)) b.shelves = H <= 208 ? 0 : 1;
        if (kind === 'shutter') b.hand = i === seq.length - 1 ? 'R' : 'L';
        return b;
      });
      const fronts = bays.filter((b) => b.kind !== 'open'), opens = ['Handle', 'Push', 'G-profile'].filter((o) => fronts.every((b) => openingsOf(b, m).includes(o)));
      // hung only where every two hangers can be within the span (a bay wider than it has no divider to hang from)
      for (const mount of ['floor', 'wall']) for (const opening of opens) {
        if (mount === 'wall' && !hangerPlaces(bays.map((b) => b.W))) continue;
        const c = { layout: bays.map(word).join('|'), H, D, mount, opening, maker, bays, W: bays.reduce((a, b) => a + b.W, 0) };
        const k = JSON.stringify(c); if (seen.has(k)) continue; seen.add(k); out.push(c);
      }
    }
  }
  return out;
}

// the modules the map sends to a base box that are TV units of bays side by side (W4 leaves them to this loop)
const MINE = {
  'DW-2S1OP-S': { bays: 'S|S|O', diffs: ['the Doowup line: two shutters and an open space as three bays on one shell'] },
  'DW-CEB-2DR2SOS-S': { bays: 'D2|S|O|S', diffs: ['the Doowup line: two drawers, two shutters and an open shelf as bays on one shell'] },
  'B2S1DR1OP-DC': { bays: 'D1|S|S|O', diffs: ["DesignCafe's: its drawer over two shutters as a drawer bay beside two shutter bays"] },
  'TVB1DR1OP1S-DC': { bays: 'D1|O|S', diffs: ["DesignCafe's, on the same bays"] },
  'TVB1DR1OP1S-QD-DC': { bays: 'D1|O|S', diffs: ["DesignCafe's, on the same bays", "on Hettich's Quadro runner: V3's maker profile sets the runner"] },
  // the box shelves: Nucleus's hung open boxes are open cabinets (PD, 16 Dec 2026: "Should we get the shelves as well as the
  // box shelves, because those are basically open cabinets in a sense?"), made on the same shell hung, never a unit of their
  // own; a tall one is two shells one over the other (PD: "we can also put two together")
  'BSOP': { mount: 'wall', bays: 'O|O', diffs: ['one open box as a hung shell of open bays, a divider between (the shell is two bays and up)'] },
  'SSOP': { mount: 'wall', bays: 'O|O', diffs: ['the Salvis open box (330 deep) as a hung shell of open bays, a divider between'] },
  'SSOP-DC': { mount: 'wall', bays: 'O|O', diffs: ["DesignCafe's Salvis open box as a hung shell of open bays"] },
  'SSOP1VP': { mount: 'wall', bays: 'O|O', diffs: ['its fixed vertical shelf as the divider between two open bays'] },
  'DW-TVS-1D1OP': { mount: 'wall', bays: 'D1|O', diffs: ['the Doowup line: a drawer and an open space as two bays on one hung shell'] },
  'SOT2FS2RS': { mount: 'wall', bays: 'O|O', diffs: ['a tall hung open unit as two hung shells one over the other (the shell is at most 1,104 high)', 'its fixed shelves as the shells\' top and bottom, its removable shelves as shelves on pins'] },
  'SOT1TS1FS3RS': { mount: 'wall', bays: 'O|O', diffs: ['a tall hung open unit as two hung shells one over the other', 'its top shutter as a shutter bay row on the upper shell: a later pass'] },
};
export function coverage() {
  const rows = JSON.parse(fs.readFileSync(path.join(ROOT, '.data/module-map.json'), 'utf8')).rows.filter((r) => MINE[r.code] && r.call === 'built');
  return rows.map((r) => {
    const x = MINE[r.code];
    return { id: r.id, code: r.code, name: r.name, brand: r.brand, homes: r.homes_last_year, pieces: r.pieces_last_year, layout: x.bays, opening: 'Handle',
      key: configKey({ mount: x.mount || 'floor', layout: x.bays, opening: 'Handle' }), status: 'covered with a difference',
      diffs: [...(x.mount === 'wall' ? ['hung on two hangers, its height on the 32 mm grid'] : ['one shell with a single divider between bays (Nucleus: one box, partitions)', 'its height on the 32 mm grid on W2\'s 100 mm plinth']), ...x.diffs] };
  });
}
export { KINDS };
