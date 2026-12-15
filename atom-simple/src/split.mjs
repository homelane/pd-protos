// Atom Simple (Atom v1.1): how a module is split, and how it comes apart in 3D. One rule, in this file, for the numbers
// (src/build.mjs, the prices' two sides, the hardware by kind) and the 3D (web/split3d.js loads this file as it is, from
// /split.mjs). PD, 2 Dec 2026: "the internals become a separate section of their own, and the structure sits with the
// facade only, separately". PD, 3 Dec 2026, on Atom's fly-by: "if it's a drawer or a pullout, the flyby actually needs to
// be the mechanics of a pullout. In the flyby, I want to see the frontage of the facade separated. If it's a drawer, it
// needs to be the full unit, and the structure needs to be separated out ... You can't just have the panel flyby." And
// later that day: "The doors with shutters: why are they moving out and not moving along the hinge? Should it not open
// along the hinge, ideally?"
//   Structure and facade   the box (sides, top, bottom, back, rails, legs, skirting) with its fronts: shutters, flaps,
//                          fillers and blind panels with their handles and glass, and every drawer and pull-out whole
//                          (its front, its handle and its box: a drawer's sides on their runners, back and bottom; a
//                          pull-out's frame)
//   Internals              what sits inside the box and stays there: shelves, partitions, vertical panels, and a drawer or
//                          tray with no front of its own on the facade (an inner drawer behind a wardrobe's shutter)
// In 3D the structure and its inner set stay where they are; each drawer slides out whole, as far as its runners take it;
// each pull-out slides out whole the same way; each hinged shutter, with its handle and glass, swings open on its hinge
// side; a lift-up opens up on its top edge, any other flap folds down on its bottom edge; a bifold (a dual lift-up) folds up;
// fillers and blind panels are fixed to the box and stay. Atom draws the 3D (its web/canvas3d.js, served as it is) and
// takes a module apart the same way (its rig()); test/apart.test.mjs runs Atom's own canvas on real modules against this
// file. Module keys come from Atom's module records (Catalogue Consolidation Alterego/.data/modules-*.json): a structure
// is its box signature (`sig`), a facade its set of fronts (`frontSet`), its internals its inner set (`innerSet`). A drawer
// counts with its front, so the records' drawer count (`drawers`) is not used.

// ---------- the numbers: a module record's keys and labels
const countOf = (code) => { const m = String(code).match(/^(\d+) x (.*)$/); return m ? [Number(m[1]), m[2]] : [1, String(code)]; };
/** a front inside the box, by its Nucleus name: an internal drawer's or tray's facia, an internal panel. It sits behind
 *  the facade, so it goes with the internals */
export const insideFront = (name) => /^internal\b/i.test(String(name ?? '').trim());
/** a front code in words, from Nucleus's shutter types ("2 x PS" is "2 x Plain Shutter") */
export function frontLabel(code, names = new Map()) {
  const [n, c] = countOf(code), nm = names.get(c)?.name ?? c;
  return `${n > 1 ? `${n} x ` : ''}${nm}`;
}
/** a record's fronts on the facade, and those inside the box */
function frontsOf(m, names) {
  const fronts = [], inside = [];
  for (const c of m.frontSet ?? []) { const code = countOf(c)[1]; (insideFront(names.get(code)?.name ?? code) ? inside : fronts).push(c); }
  return { fronts, inside };
}
/** a cabinet's structure-and-facade key and its internals key; `names` are Nucleus's shutter types */
export function keysOf(m, names = new Map()) {
  const { fronts, inside } = frontsOf(m, names);
  const inner = [...(m.innerSet ?? []), ...inside.map((c) => frontLabel(c, names))].sort();
  return { sf: `${m.sig ?? 'none'}|${fronts.sort().join(' + ')}`, s: m.sig ?? 'none', in: JSON.stringify(inner) };
}
export const NO_INTERNALS = JSON.stringify([]);
export function labelsOf(m, names = new Map()) {
  const { fronts, inside } = frontsOf(m, names);
  return {
    structure: `${m.group ?? m.kind ?? 'Cabinet'} box: ${m.boxDesc ?? 'not read'}`,
    facade: fronts.length ? fronts.map((c) => frontLabel(c, names)).join(' + ') : 'Open, no front',
    internals: [...(m.innerSet ?? []), ...inside.map((c) => frontLabel(c, names))].join(' + ') || 'No internals',
  };
}

// the hardware on the quotes by kind (Atom's own grouping of each item), the way Atom's layers place it
// (src/layers.mjs there): drawer systems and channels are each drawer's runners, so they go with the drawers, on the
// structure and facade side, with the box's and the fronts' fittings; the fittings inside are what the inner set carries.
// Pull-outs and baskets stay inside in the numbers, as Atom's layers keep them (accessories): a quote line does not say
// whether a basket hangs on a pull-out's front or sits behind a shutter. The rest (wall racks, midway rails, lights,
// add-ons, unnamed hardware) stay on the Materials page only.
export const INSIDE_KINDS = ['Pull Outs', 'Baskets', 'Insert', 'Corner Units & Accessories', 'Waste Bin', 'Fitting: Shelf', 'Fitting: Wardrobe', 'Mat'];
export const BOX_FRONT_KINDS = ['Hinges', 'Hinges (Same function)', 'Lift Up / Down', 'Handleless systems', 'Sliding Systems', 'Rolling Shutter', 'Lock', 'Drawer Systems', 'Channels', 'Channels (Same function)', 'Fitting: Mirror / Glass', 'Fitting: Joinery', 'Fitting: Screw', 'Fitting: Bracket', 'Fitting: Straightener', 'Legs & Leg Connectors', 'Skirting & Clips', 'Brush Strip', 'Air Vent'];
export const kindOf = (sub) => String(sub ?? '').split(' · ')[0] || 'Unnamed hardware';
export const sideOf = (kind) => (INSIDE_KINDS.includes(kind) ? 'internals' : BOX_FRONT_KINDS.includes(kind) ? 'box' : 'other');

// ---------- the 3D: the parts V2's generator built for a module (Module Analytics' npm run deconstruct), each where V2
// put it: { id, at, size, cut: { group, name }, slot, of (the front a part belongs to), cab, turn }
const groupOf = (p) => p.cut?.group ?? (p.slot === 'shutter' ? 'front' : 'carcass');
const nameOf = (p) => String(p.cut?.name ?? p.name ?? '').toLowerCase();

/** Atom's three parts of the kit, as its canvas reads a generated part (web/canvas3d.js layerOf, copied: the checks hold
 *  the two together): the box, what sits inside it, or the front */
export function atomLayer(p) {
  const g = groupOf(p), n = nameOf(p);
  if (['front', 'glass', 'profile', 'drawer'].includes(g)) return 'facade';
  if (g === 'hardware') return /leg|clamp|bracket|skirting|mounting plate|hinge arm|cabinet member/.test(n) ? 'structure' : /handle|drawer|hinge|runner|channel|lift|gas|knob|profile|stay/.test(n) ? 'facade' : 'inner';
  if (g === 'shelf') return 'inner';
  if (/shel|vertical panel|horizontal panel|blind corner|partition|divider|tray|basket/.test(n) && !/drawer/.test(n)) return 'inner';
  return 'structure';
}

/** what a front is, by the name its parts carry (`of`), as Atom's canvas reads it: a bifold (a dual lift-up), a drawer, a
 *  pull-out, a flap (a lift-up too: "Lift Up"), a fixed panel (filler, blind panel) or a shutter */
export function frontKind(name) {
  const n = String(name ?? '').toLowerCase();
  return /dual ?lift ?-?up|bi-?fold/.test(n) ? 'bifold' : /pull ?-?out|pullou/.test(n) ? 'pullout' : /drawer|facia|fascia|facai|^dfb$/.test(n) ? 'drawer' : /flap|lift ?-?up|liftup/.test(n) ? 'flap' : /filler|blind/.test(n) ? 'fixed' : 'shutter';
}
const SLIDES = ['drawer', 'pullout'];

/** a part of a drawer's or pull-out's box: its panels, its metal sides, its runners and channels, a pull-out's Tyrox
 *  frame. Never a handleless channel (G, Gola or the mid C), a runner's cabinet member or a hinge's mounting plate: those
 *  are fixed to the box and stay with the structure, as in Atom's canvas */
export function boxPart(p) {
  if (p.of) return false;
  const n = nameOf(p);
  return !/handleless|cabinet member|mounting plate/.test(n) && (groupOf(p) === 'drawer' || /drawer side|runner|channel|tyrox/.test(n));
}
/** how a front moves: a drawer or pull-out slides out, a shutter swings on its hinges, a flap folds, a bifold folds up, a
 *  filler or blind panel stays */
export const MOVES = { drawer: 'slides', pullout: 'slides', shutter: 'swings', flap: 'folds', bifold: 'bifolds', fixed: 'stays' };

/** how a module comes apart: each part's side of the split (`role`: structure, inner, facade, drawer or pullout) and its
 *  fronts (`units`: each drawer and pull-out, with the parts of its box; each shutter, flap, filler and blind panel), each
 *  with how it moves (`moves`, MOVES) and, for a shutter or flap, its hinge side (`hinge`: left or right, top or bottom)
 *  and how that is known (`hingeFrom`: drilled, the hinge cups on its panel; name, the side its name says; assumed, the
 *  left). A drawer's box goes with the drawer front it sits behind, matched by place: in the same cabinet, across the
 *  front's width, and the nearest in height within 200 mm; a Tyrox frame only with a pull-out. A box with no front to go
 *  with is an inner drawer: it stays, with the internals. A pull-out with no box among its parts is `drawnHere`: Atom's
 *  canvas draws a plain frame where its basket runs, and says so. `drilling` is the module's drilling ({ panels: [{ part,
 *  ops }] }), for the hinge cups. */
export function comesApart(parts = [], drilling = null) {
  // a part's own frame: its front faces n (turned with the wall it stands on), lat runs along its width
  const frame = (p) => { const a = ((p.turn ?? 0) * Math.PI) / 180, s = Math.round(Math.sin(a)), c = Math.round(Math.cos(a)); return { n: [s, 0, c], lat: [c, 0, -s] }; };
  const along = (p, v) => p.at[0] * v[0] + p.at[2] * v[2];
  const half = (p, v) => (Math.abs(v[0]) * (p.size?.[0] ?? 0)) / 2 + (Math.abs(v[2]) * (p.size?.[2] ?? 0)) / 2;
  // the fronts, and what rides on them (handles, glass, profiles), by the front they belong to
  const units = new Map();
  for (const p of parts) {
    if (!p.of) continue;
    const key = `${p.cab ?? ''}|${p.of}`;
    if (!units.has(key)) units.set(key, { key, cab: p.cab ?? '', of: p.of, kind: frontKind(p.of), lat: frame(p).lat, parts: [], fronts: [], box: [] });
    const u = units.get(key); u.parts.push(p); if (groupOf(p) !== 'hardware') u.fronts.push(p);
  }
  for (const u of units.values()) {
    const fs = u.fronts.length ? u.fronts : u.parts;
    u.lat0 = Math.min(...fs.map((p) => along(p, u.lat) - half(p, u.lat))); u.lat1 = Math.max(...fs.map((p) => along(p, u.lat) + half(p, u.lat)));
    u.y0 = Math.min(...fs.map((p) => p.at[1] - (p.size?.[1] ?? 0) / 2)); u.y1 = Math.max(...fs.map((p) => p.at[1] + (p.size?.[1] ?? 0) / 2));
  }
  // each drawer's box goes with the drawer (or pull-out) front it sits behind
  const slides = [...units.values()].filter((u) => SLIDES.includes(u.kind)), inner = [];
  for (const p of parts) {
    if (!boxPart(p)) continue;
    const tyrox = /tyrox/.test(nameOf(p)), y = p.at[1];
    let best = null, gap = Infinity;
    for (const u of slides) {
      if (u.cab !== (p.cab ?? '') || (tyrox && u.kind !== 'pullout')) continue;
      const l = along(p, u.lat); if (l < u.lat0 - 30 || l > u.lat1 + 30) continue;
      const g = y < u.y0 ? u.y0 - y : y > u.y1 ? y - u.y1 : 0; if (g < gap) { gap = g; best = u; }
    }
    if (best && gap < 200) best.box.push(p); else inner.push(p); // no front to go with: an inner drawer's, inside the box
  }
  // each door's hinge side: where its hinge cups are drilled (or a hinge cup among its parts), else the side its name says,
  // else the left; a flap's, its bottom edge (a lift-up's, its top)
  const cups = new Map();
  for (const dp of drilling?.panels ?? []) for (const o of dp.ops ?? []) if (o[0] === 'hinge cup') (cups.get(dp.part) ?? cups.set(dp.part, []).get(dp.part)).push(o[6]);
  for (const u of units.values()) {
    if (u.kind === 'flap') { const up = /lift|flap ?up|\bup\b/.test(String(u.of).toLowerCase()); u.hinge = up ? 'top' : 'bottom'; u.hingeFrom = 'name'; continue; }
    if (u.kind !== 'shutter') continue;
    const at = [...u.fronts.flatMap((p) => cups.get(p.id) ?? []), ...u.parts.filter((p) => /hinge cup/i.test(p.cut?.name ?? '')).map((p) => p.at)];
    const mid = (u.lat0 + u.lat1) / 2, named = /right/.test(String(u.of).toLowerCase());
    u.hinge = at.length ? (at.reduce((t, v) => t + v[0] * u.lat[0] + v[2] * u.lat[2], 0) / at.length < mid ? 'left' : 'right') : named ? 'right' : 'left';
    u.hingeFrom = at.length ? 'drilled' : named ? 'name' : 'assumed';
  }
  // a bifold (PD, 3 Dec 2026: "The dual units are bifolds"): a cabinet's bifold panels, top to bottom, in pairs; the top
  // one lifts on the cabinet's top edge, the one under it, hinged to its lower edge, folds up under it, its lower edge
  // running up the cabinet's face; a panel with no pair lifts alone, like a top one
  for (const cab of new Set([...units.values()].filter((u) => u.kind === 'bifold').map((u) => u.cab))) {
    const bs = [...units.values()].filter((u) => u.kind === 'bifold' && u.cab === cab).sort((a, b) => b.y1 - a.y1);
    for (let i = 0; i < bs.length; i += 2) {
      const top = bs[i], bot = bs[i + 1];
      Object.assign(top, { fold: bot ? 'top' : 'alone', hinge: 'top', hingeFrom: 'name' });
      if (bot) Object.assign(bot, { fold: 'bottom', pair: top.key });
    }
  }
  const role = new Map();
  for (const p of parts) { const L = atomLayer(p); role.set(p.id, L === 'structure' ? 'structure' : L === 'inner' ? 'inner' : 'facade'); }
  for (const p of inner) role.set(p.id, 'inner');
  for (const u of units.values()) for (const p of [...u.parts, ...u.box]) role.set(p.id, SLIDES.includes(u.kind) ? u.kind : 'facade');
  return {
    role,
    units: [...units.values()].map((u) => ({ key: u.key, kind: u.kind, of: u.of, moves: MOVES[u.kind], slides: SLIDES.includes(u.kind), ...(u.hinge ? { hinge: u.hinge, hingeFrom: u.hingeFrom } : {}), ...(u.fold ? { fold: u.fold } : {}), ...(u.pair ? { pair: u.pair } : {}), parts: u.parts.map((p) => p.id), box: u.box.map((p) => p.id),
      handles: u.parts.filter((p) => /handle|knob/.test(nameOf(p))).length, glass: u.parts.filter((p) => groupOf(p) === 'glass').length, drawnHere: u.kind === 'pullout' && !u.box.length })),
    innerDrawers: inner.length,
  };
}

/** whether a part on this side of the split is drawn in a view: all (the whole module), sf (the structure and facade:
 *  everything but what sits inside), in (the internals, with the box drawn faint) or st (the structure alone) */
export const inView = (role, mode) => mode === 'all' || (mode === 'sf' ? role !== 'inner' : mode === 'st' ? role === 'structure' : role === 'inner' || role === 'structure');

const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;
const andList = (xs) => (xs.length < 2 ? xs.join('') : `${xs.slice(0, -1).join(', ')} and ${xs[xs.length - 1]}`);
/** how a module comes apart, in words, for the line under its canvas ('' when nothing on it moves); opts.inside: whether
 *  what sits inside is drawn (not on the structure and facade view) */
export function apartText(A, opts = {}) {
  const us = A.units, by = (m) => us.filter((u) => u.moves === m), drawers = us.filter((u) => u.kind === 'drawer'), pulls = us.filter((u) => u.kind === 'pullout');
  const doors = by('swings'), flaps = by('folds'), fixed = by('stays');
  if (!us.length || us.every((u) => u.moves === 'stays')) return '';
  // one front: "the shutter swings"; more: "each of the 2 shutters swings", each with its own handle and hinges
  const said = [], one = (xs, what, verb) => (xs.length === 1 ? `the ${what} ${verb}s` : `each of the ${xs.length} ${what}s ${verb}s`);
  const rides = (xs) => { const r = [xs.some((u) => u.handles) && 'handle', xs.some((u) => u.glass) && 'glass'].filter(Boolean); return r.length ? `, with its ${r.join(' and ')}` : ''; };
  if (drawers.length) {
    const boxless = drawers.filter((u) => !u.box.length).length, handled = drawers.every((u) => u.handles);
    said.push(`${one(drawers, 'drawer', 'slide')} out whole: its front${handled ? ', handle' : ''} and box (sides on their runners, back and bottom)${boxless ? `, though ${plural(boxless, 'drawer has', 'drawers have')} no box among the parts V2 drew` : ''}`);
  }
  if (pulls.length) {
    const framed = pulls.filter((u) => u.drawnHere).length;
    said.push(`${one(pulls, 'pull-out', 'slide')} out whole with its front${pulls.every((u) => u.handles) ? ' and handle' : ''}${framed ? `; ${framed === pulls.length ? (pulls.length === 1 ? 'its basket is' : 'their baskets are') : plural(framed, 'basket is', 'baskets are')} not among the module's parts, so a plain frame is drawn where it runs` : ''}`);
  }
  if (doors.length) {
    const L = doors.filter((u) => u.hinge === 'left').length, R = doors.length - L, assumed = doors.filter((u) => u.hingeFrom === 'assumed').length;
    const word = (n) => (n === 1 ? 'one' : n === 2 ? 'two' : String(n));
    const sides = doors.length === 1 ? `hinged on the ${doors[0].hinge}` : !R ? 'all hinged on the left' : !L ? 'all hinged on the right' : `${word(L)} hinged on the left, ${word(R)} on the right`;
    said.push(`${one(doors, 'shutter', 'swing')} open on its hinges (${sides}${assumed ? `; ${assumed === doors.length ? (doors.length === 1 ? 'the side is' : 'the sides are') : `${plural(assumed, "shutter's side is", "shutters' sides are")}`} assumed: no hinge cups drilled and no side in the name` : ''})${rides(doors)}`);
  }
  // a lift-up opens up on its top edge (a dual lift-up, each panel on its own); any other flap folds down on its bottom edge
  const lifts = flaps.filter((u) => u.hinge === 'top'), downs = flaps.filter((u) => u.hinge !== 'top');
  if (lifts.length) said.push(`${one(lifts, 'lift-up', 'open')} up on its top edge${rides(lifts)}`);
  if (downs.length) said.push(`${one(downs, 'flap', 'fold')} down on its bottom edge${rides(downs)}`);
  const bif = by('bifolds'), pairs = bif.filter((u) => u.fold === 'top'), alone = bif.filter((u) => u.fold === 'alone');
  if (pairs.length) said.push(`${one(pairs, 'bifold', 'fold')} up: its top panel lifts on the cabinet's top edge and its bottom panel, hinged to the top one, folds up under it${rides(bif)}`);
  if (alone.length) said.push(`${one(alone, 'bifold panel with no pair', 'lift')} up on its top edge${rides(alone)}`);
  if (fixed.length) {
    const blind = fixed.filter((u) => /blind/i.test(u.of)).length, fill = fixed.length - blind;
    const the = (n, one_, many) => (n === 1 ? `the ${one_}` : `the ${n} ${many}`);
    const what = andList([fill && the(fill, 'filler', 'fillers'), blind && the(blind, 'blind panel', 'blind panels')].filter(Boolean));
    said.push(`${what} ${fixed.length === 1 ? 'is' : 'are'} fixed to the box and ${fixed.length === 1 ? 'stays' : 'stay'}`);
  }
  const inside = (opts.inside ?? true) && [...(A.role?.values() ?? [])].includes('inner'), s = said.join('; ');
  return `${s[0].toUpperCase()}${s.slice(1)}. The box${inside ? ' and what sits inside it stay where they are' : ' stays where it is'}.`;
}
