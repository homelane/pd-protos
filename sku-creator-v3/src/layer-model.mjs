// SKU Creator V3: the layer model (PD, 11 Dec 2026: "We don't need the ready modules. We will build them up as layers").
// A unit is a carcass, then a facade, then accessories, then a front type; this file says which of V3's loops build each
// carcass and which configuration keys each layer picks. SpaceCraft's composer (engine/layers.mjs, from engine/v3) and
// V3's availability screen (src/switches.mjs, web/switches.html) both read it, so the two never disagree.
import { LOOPS } from './loop.mjs';
import { isGlassLayout } from './rules/fronts-offer.mjs';
import { FAMILIES as K5_BOXES } from './k5cfg.mjs';
import { BOARDS, MATERIAL_KEYS } from './rules/materials.mjs';
export { MATERIAL_KEYS };

const K1_KEYS = ['S', '[D/D]e', '(S|S)', '[D/D/D]g', '[D/D]g', '[D/O]', '[D/S]', '[D/(S|S)]', 'D'];
export const CARCASSES = [
  { id: 'base', label: 'Base box', room: 'kitchen', cls: 'base', about: 'Top rails, back, on legs', from: [{ loop: 'K1' }, { loop: 'K3', layouts: K1_KEYS }] },
  { id: 'base-full', label: 'Base box, full top', room: 'kitchen', cls: 'base', about: 'Full top, back, on legs: a pull-out, a blind corner, open', from: [{ loop: 'K2' }, { loop: 'K3', layouts: ['P', 'B:S'] }] },
  { id: 'sink', label: 'Sink box', room: 'kitchen', cls: 'base', about: 'Upright top rails, no back, on legs', from: [{ loop: 'K4', layouts: ['S', '(S|S)', 'B:S'] }] },
  { id: 'hob', label: 'Hob box', room: 'kitchen', cls: 'base', about: 'Upright top rails, back, on legs', from: [{ loop: 'K4', layouts: ['[D/D/D]g'] }] },
  { id: 'nobottom', label: 'Base box, no bottom', room: 'kitchen', cls: 'base', about: 'No bottom: sides to the floor', from: [{ loop: 'K5' }] },
  { id: 'corner', label: 'L corner base box', room: 'kitchen', cls: 'base', about: 'Full top, back, on legs, an L', from: [{ loop: 'K6' }] },
  { id: 'wall', label: 'Wall box', room: 'kitchen', cls: 'wall', about: 'Full top, back, hung on the wall', from: [{ loop: 'K7' }, { loop: 'K8' }, { loop: 'K11' }] },
  { id: 'chimney', label: 'Wall box, open under (chimney)', room: 'kitchen', cls: 'wall', about: 'Full top, back rails, no bottom', from: [{ loop: 'K9' }] },
  { id: 'wall-corner', label: 'Wall corner box', room: 'kitchen', cls: 'wall', about: 'Full top, back, an L or a blind corner', from: [{ loop: 'K10' }] },
  { id: 'tall', label: 'Tall box', room: 'kitchen', cls: 'tall', about: 'Full top, back, on legs: a pantry, an oven housing', from: [{ loop: 'K12' }] },
  { id: 'loft', label: 'Loft box', room: 'any', cls: 'loft', about: 'Full top, no back, on a unit or the wall', from: [{ loop: 'W1' }] },
];
export const BY_ID = new Map(CARCASSES.map((c) => [c.id, c]));

// the keys of a V3 configuration, by the layer that picks them (in this order: each narrows what the next offers)
export const CARCASS_KEYS = ['box', 'on', 'H', 'D', 'top'];
export const FACADE_KEYS = ['layout', 'opening', 'hand', 'door'];
export const ACCESSORY_KEYS = ['shelves', 'partition', 'fitting', 'baskets', 'maker'];
export const LAYER_OF = Object.fromEntries([['carcass', 'carcass'], ...CARCASS_KEYS.map((k) => [k, 'carcass']), ...FACADE_KEYS.map((k) => [k, 'facade']), ...ACCESSORY_KEYS.map((k) => [k, 'accessories']), ...MATERIAL_KEYS.map((k) => [k, 'material']), ['front', 'front']]);
export const LABELS = {
  carcass: 'Carcass', box: 'Kind', on: 'Sits on', H: 'Height', D: 'Depth', top: 'Filler on top', layout: 'Fronts', opening: 'Style', hand: 'Hand', door: 'Door',
  shelves: 'Shelves', partition: 'Centre partition', fitting: 'Corner fitting', baskets: 'Baskets', maker: 'Drawer and hinge system', fitout: 'In the drawers', front: 'Front type', board: 'Box board', back: 'Back board',
};
export const VALUE = {
  opening: { Handle: 'Handle', 'G-profile': 'G-profile (handleless)', Gola: 'Gola (handleless)', Push: 'Push to open', None: 'No handle (open)' },
  hand: { L: 'Hinged left', R: 'Hinged right' },
  on: { wardrobe: 'On a wardrobe', wall: 'Hung on the wall' },
  partition: { true: 'Yes', false: 'No' },
  fitting: { magic: 'Hettich Magic Corner', cargoman: 'Hettich CargoMan', carousel: 'Hettich Cargo 3/4 carousel' },
  maker: { hettich: 'Hettich InnoTech (standard)', 'hettich-avantech': 'Hettich AvanTech YOU (premium)', 'hettich-actro': 'Hettich Actro', hafele: 'Häfele', tyrox: 'Tyrox', 'tyrox-tele': 'Tyrox telescopic' },
};
VALUE.board = Object.fromEntries(BOARDS.filter((b) => b.job === 'box').map((b) => [b.id, b.label]));
VALUE.back = Object.fromEntries(BOARDS.filter((b) => b.job === 'back').map((b) => [b.id, b.label]));
VALUE.box = Object.fromEntries(Object.entries(K5_BOXES).map(([k, f]) => [k, f.label]));
export const valueLabel = (k, v) => v === null ? 'None' : VALUE[k]?.[String(v)] ?? (k === 'H' || k === 'D' || k === 'top' || k === 'door' ? (typeof v === 'number' ? `${v} mm` : v === 'run' ? 'to the run' : String(v)) : String(v));

export const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
export const distinct = (list, k) => { const seen = new Map(); for (const x of list) { const v = x.c[k]; if (v === undefined) continue; const s = JSON.stringify(v); if (!seen.has(s)) seen.set(s, v); } return [...seen.values()]; };
const OPEN_ORDER = ['Handle', 'G-profile', 'Gola', 'Push', 'None'];
export const sortVals = (k, vs) => [...vs].sort((a, b) => (typeof a === 'number' && typeof b === 'number' ? a - b : k === 'opening' ? OPEN_ORDER.indexOf(a) - OPEN_ORDER.indexOf(b) : String(a).localeCompare(String(b), 'en', { numeric: true })));

// each carcass's configurations from its loops (built once): the board layout only (a glass layout is the same unit with
// the aluminium frame on, picked in the front type layer); its layouts' labels and each board layout's glass twin
const cache = new Map();
export function configsOf(car) {
  if (typeof car === 'string') car = BY_ID.get(car);
  if (cache.has(car.id)) return cache.get(car.id);
  const out = [];
  for (const src of car.from) for (const c of LOOPS[src.loop].configs()) {
    if (src.layouts && !src.layouts.includes(c.layout)) continue;
    if (isGlassLayout(c.layout)) continue;
    out.push({ loop: src.loop, c });
  }
  const labels = new Map();
  for (const src of car.from) { const L = LOOPS[src.loop]; for (const l of (typeof L.layouts === 'function' ? L.layouts() : L.layouts) ?? []) if (!labels.has(l.key)) labels.set(l.key, l.label); }
  const twins = new Map();
  for (const src of car.from) { const keys = new Set(LOOPS[src.loop].configs().map((c) => c.layout)); for (const k of keys) { const g = k === 'T' ? 'TA' : k.replace(/S/g, 'A'); if (g !== k && keys.has(g) && isGlassLayout(g)) twins.set(`${src.loop}|${k}`, g); } }
  const r = { all: out, labels, twins };
  cache.set(car.id, r); return r;
}

/** a layout's name, from the loops that make it (on this carcass first) */
export function layoutLabel(v, carcass) {
  const own = carcass && BY_ID.has(carcass) ? configsOf(carcass).labels.get(v) : null;
  if (own) return own;
  for (const c of CARCASSES) { const l = configsOf(c).labels.get(v); if (l) return l; }
  return String(v);
}

/** a built unit's thin back board (the 6 mm back), if it has one: what the back board layer picks for */
export const thinBack = (u) => (u.parts ?? []).some((p) => p.role === 'back' && (p.board ?? Math.min(...(p.size ?? [99]))) <= 9);
const backCache = new Map();
/** whether units of this carcass have a 6 mm back (any of its kinds: one built per loop and box) */
export function hasBack(car) {
  if (typeof car === 'string') car = BY_ID.get(car);
  if (backCache.has(car.id)) return backCache.get(car.id);
  const seen = new Set(); let yes = false;
  for (const x of configsOf(car).all) { const k = `${x.loop}|${x.c.box ?? ''}`; if (seen.has(k)) continue; seen.add(k); if (thinBack(LOOPS[x.loop].build(x.c))) { yes = true; break; } }
  backCache.set(car.id, yes); return yes;
}
