// Base Unit Lab: can one box and a set of rules make every standard kitchen base unit the business sells? (PD, 4 Dec
// 2026: "how many variations will we need of side panel drill patterns, cut patterns ... I need to evaluate if just having
// that one single base unit structure, with a set of rules, allows us to have the complete configuration that we need for
// our business".)
// Every configuration homes chose on the standard box (each front layout, each way of opening it, both hands for a door
// alone across the box) is built from the rulebook (src/unit.mjs), its two side panels drilled four ways:
//   order   as each unit needs it: hinge plates on the hinge side only, runner rows where its drawers sit
//   both    the same, with hinge plates on both sides, so a door alone can hinge either way
//   line    line-bored on one 32 mm grid on every side panel: hinges and runners take the nearest grid line
//   line+   line-bored, and the Gola channels fitted between the sides, so no side is notched
// For each: how many different drillings, cuts and side panels (a panel turned top to bottom can serve the other side),
// which configurations share each, and the homes behind them; for line boring, how far each runner or hinge moves to its
// grid line and whether the drawer boxes still clear each other. Then the rest of the box, which only changes in width,
// and the box's place among every kitchen base unit (from .data/catalogue.json). Pure; the page runs it too.
//   npm run analyse        (writes .data/analysis.json and prints the answer)
import { RULES } from './rules.mjs';
import { buildUnit, gridOrigin, frontsOf } from './unit.mjs';

export const STRATEGIES = [
  { key: 'order', label: 'As each unit needs it', cfg: { drilling: 'order' }, says: 'Hinge plates on the hinge side only; runner rows where the drawers sit.' },
  { key: 'both', label: 'Hinge plates on both sides', cfg: { drilling: 'both' }, says: 'As needed, with a door\'s plates drilled on both sides, so a door alone hinges either way on site.' },
  { key: 'line', label: 'Line-bored on one 32 mm grid', cfg: { drilling: 'line' }, says: 'Every side line-bored the same; each hinge and runner takes the nearest grid line, and its front is drilled to suit.' },
  { key: 'line+', label: 'Line-bored, no notches', cfg: { drilling: 'line', golaNotch: false }, says: 'As line-bored, with the Gola channels cut to fit between the sides, so no side is notched.' },
  { key: 'line++', label: 'Line-bored, no notches, the front rail in one place', cfg: { drilling: 'line', golaNotch: false, railBack: RULES.gola.top.depth }, says: 'As line-bored with no notches, and the front top rail set back by the Gola channel\'s depth in every box, handle and G-profile too.' },
  { key: 'one', label: 'One panel for both sides', cfg: { drilling: 'line', golaNotch: false, railBack: RULES.gola.top.depth, mirror: true }, says: 'As before, with the grid as far from the top as from the bottom and the bottom\'s joints where the rails\' are, so a panel turned top to bottom is the other side.' },
];

const letter = (i) => (i < 26 ? String.fromCharCode(65 + i) : letter(Math.floor(i / 26) - 1) + String.fromCharCode(65 + (i % 26)));
const homesOf = (L, op) => L.openings[op]?.homes?.all ?? 0;

/** the pieces of a layout's opening made at height H */
const piecesAt = (L, op, H) => (L.openings[op]?.heights ?? []).find(([h]) => h === H)?.[1] ?? 0;
/** the configurations at height H: each layout homes chose at that height, each opening it is made in there, both hands for
 *  a door alone across the box */
export function configurations(catalogue, { runner = 'doublewall', inside = ['none'], all = false, H = catalogue.H } = {}) {
  const out = [];
  for (const L of catalogue.layouts) for (const op of Object.keys(L.openings)) {
    const o = L.openings[op], at = piecesAt(L, op, H);
    if (!all && (!homesOf(L, op) || !at)) continue;
    const probe = buildUnit(L, { opening: op, H });
    const alone = probe.doors.some((d) => d.w >= probe.IW - 4);
    // its homes at this height: its homes in the share of its pieces made at this height
    const homes = o.pieces ? (homesOf(L, op) * at) / o.pieces : 0;
    for (const hand of alone ? ['L', 'R'] : ['L']) for (const ins of probe.doors.length ? inside : ['none']) out.push({ layout: L, opening: op, hand, inside: ins, runner, H, pieces: at / (alone ? 2 : 1), homes: homes / (alone ? 2 : 1) });
  }
  return out;
}

/** each strategy's count over the configurations */
export function strategyCounts(catalogue, confs, origin, R = RULES) {
  return STRATEGIES.map((S) => {
    const sides = [], units = [];
    for (const c of confs) {
      const u = buildUnit(c.layout, { H: c.H, opening: c.opening, hand: c.hand, inside: c.inside, runner: c.runner, origin, ...S.cfg }, R);
      units.push({ c, u });
      for (const s of ['L', 'R']) sides.push({ c, s, sd: u.side[s] });
    }
    const distinct = (f) => new Set(sides.map((x) => f(x.sd))).size;
    // the side panels to make, the most homes first, each with the configurations and sides that use it
    const byPart = new Map();
    for (const x of sides) { const k = x.sd.part; if (!byPart.has(k)) byPart.set(k, { key: k, uses: [], homes: 0, sample: x }); const P = byPart.get(k); P.uses.push(`${x.c.layout.label} · ${x.c.opening} · ${x.s === 'L' ? 'left' : 'right'}${confHand(x.c)}${x.c.inside !== 'none' ? ` · ${x.c.inside === 'fixed' ? 'fixed shelf' : 'shelf pins'}` : ''}${x.c.runner !== 'doublewall' ? ` · ${R.runner.systems[x.c.runner].short.toLowerCase()}` : ''}`); P.homes += x.c.homes / 2; }
    const panels = [...byPart.values()].sort((a, b) => b.homes - a.homes).map((P, i) => ({ ...P, letter: letter(i) }));
    const letterOf = new Map(panels.map((P) => [P.key, P.letter]));
    const holes = sides.map((x) => x.sd.holes.length);
    return {
      key: S.key, label: S.label, says: S.says,
      drillings: distinct((sd) => sd.drill), drillParts: distinct((sd) => sd.drillPart), cuts: distinct((sd) => sd.cutPart), panels: panels.length,
      both: panels.filter((P) => P.uses.some((x) => / · left/.test(x)) && P.uses.some((x) => / · right/.test(x))).length,
      holes: { min: Math.min(...holes), max: Math.max(...holes), avg: Math.round(holes.reduce((a, b) => a + b, 0) / holes.length) },
      list: panels.map((P) => ({ letter: P.letter, homes: Math.round(P.homes), uses: P.uses, holes: P.sample.sd.holes.length, notches: P.sample.sd.notches.length, sample: { layout: P.sample.c.layout.label, opening: P.sample.c.opening, hand: P.sample.c.hand, inside: P.sample.c.inside, side: P.sample.s } })),
      cells: units.map(({ c, u }) => ({ layout: c.layout.label, opening: c.opening, hand: c.hand, inside: c.inside, L: letterOf.get(u.side.L.part), R: letterOf.get(u.side.R.part), homes: c.homes })),
      units,
    };
  });
}
const confHand = (c) => (c.hand === 'R' ? ', hinged right' : '');

/** line boring: how far each hinge and runner moves to its grid line, and whether the drawer boxes still clear */
export function lineFit(confs, origin, R = RULES, extra = {}) {
  const rows = [];
  for (const c of confs) {
    const u = buildUnit(c.layout, { H: c.H, opening: c.opening, hand: c.hand, inside: c.inside, runner: c.runner, drilling: 'line', origin, ...extra }, R);
    const ds = [...u.drawers].sort((a, b) => a.y0 - b.y0);
    let tight = Infinity, where = '';
    ds.forEach((d, i) => {
      const b0 = d.box.y0, b1 = b0 + d.box.h;
      const below = i ? ds[i - 1].box.y0 + ds[i - 1].box.h : u.t;
      const above = i + 1 < ds.length ? ds[i + 1].box.y0 : u.H - u.t;
      const m = Math.min(b0 - below, above - b1);
      if (m < tight) { tight = m; where = d.name; }
    });
    const max = u.shifts.reduce((m, s) => Math.max(m, Math.abs(s.shift ?? 0)), 0);
    rows.push({ layout: c.layout.label, opening: c.opening, hand: c.hand, homes: c.homes, shifts: u.shifts.map((s) => ({ what: s.what, purpose: s.purpose, wanted: s.wanted, at: s.at, shift: s.shift, lower: s.lower ?? null, fit: s.fit !== false })), max, clear: ds.length ? Math.round(tight) : null, where, unfit: u.shifts.filter((s) => s.fit === false).length, lowered: u.drawers.filter((d) => d.lower).length });
  }
  return rows;
}

/** the rest of the box: bottom, rails and back, read from each panel's nearest edges, over every configuration and width */
export function restOfBox(catalogue, confs, R = RULES) {
  const keys = { bottom: new Set(), railF: new Set(), railR: new Set(), back: new Set() };
  const widths = []; for (let w = R.box.widthMin; w <= R.box.widthMax; w += R.box.widthStep) widths.push(w);
  for (const c of confs) for (const W of [widths[0], 450, 600, 900, widths.at(-1)]) {
    const u = buildUnit(c.layout, { H: c.H, opening: c.opening, hand: c.hand, inside: c.inside, runner: c.runner, W }, R);
    for (const id of Object.keys(keys)) {
      const p = u.parts.find((x) => x.id === id), [x0, y0, z0, x1, y1, z1] = p.box;
      const hs = u.holes.filter((h) => h.part === id).map((h) => [h.purpose, Math.round(Math.min(h.at[0] - x0, x1 - h.at[0])), Math.round(h.at[1] - y0), Math.round(h.at[2] - z0), h.dia].join(':')).sort().join('|');
      keys[id].add(`${hs}#${Math.round(y1 - y0)}x${Math.round(z1 - z0)}`);
    }
  }
  return Object.fromEntries(Object.entries(keys).map(([k, v]) => [k, v.size]));
}

/** do the side panels change with width? each configuration built at every width step its layout is made in */
export function widthCheck(confs, R = RULES) {
  let changed = 0; const where = [];
  for (const c of confs) {
    const [a, b] = c.layout.openings[c.opening]?.w ?? [R.box.widthMin, R.box.widthMax];
    const keys = new Set();
    for (let W = a; W <= b; W += R.box.widthStep) { const u = buildUnit(c.layout, { H: c.H, opening: c.opening, hand: c.hand, inside: c.inside, runner: c.runner, W }, R); keys.add(u.side.L.part + u.side.R.part); }
    if (keys.size > 1 && !where.some((x) => x.startsWith(`${c.layout.label} · ${c.opening}`))) { changed++; const first = (() => { const k0 = buildUnit(c.layout, { H: c.H, opening: c.opening, hand: c.hand, inside: c.inside, runner: c.runner, W: a }, R); for (let W = a; W <= b; W += R.box.widthStep) { const u = buildUnit(c.layout, { H: c.H, opening: c.opening, hand: c.hand, inside: c.inside, runner: c.runner, W }, R); if (u.side.L.part + u.side.R.part !== k0.side.L.part + k0.side.R.part) return { W, hinges: u.doors.map((d) => d.hinges.length).join('+') }; } return null; })(); where.push(`${c.layout.label} · ${c.opening}: from ${first?.W} mm wide, ${first?.hinges} hinges`); }
  }
  return { checked: confs.length, changed, where };
}

/** the front heights each opening needs at height H: the variety moves to the fronts, which are made to order anyway */
export function frontHeights(catalogue, H = catalogue.H, R = RULES) {
  const out = {};
  for (const L of catalogue.layouts) for (const [op, o] of Object.entries(L.openings)) { if (!o.homes?.all || !piecesAt(L, op, H)) continue; out[op] ??= new Set(); for (const f of frontsOf(L, op, 600, 'L', R, H)) out[op].add(`${f.kind} ${f.h}`); }
  return Object.fromEntries(Object.entries(out).map(([k, m]) => [k, [...m].sort((a, b) => parseFloat(b.split(' ')[1]) - parseFloat(a.split(' ')[1]))]));
}

/** each height the box is sold at (1% of its pieces or more): the configurations made there, the side panels as today and
 *  on the one-panel rules, the grid's fit, and whether the joints fall on the 32 mm grid (the height less one board
 *  thickness a multiple of 32, as System 32 builds a carcass) */
export function byHeight(catalogue, { runner = 'doublewall', R = RULES, min = 0.01 } = {}) {
  const sold = catalogue.sold, one = STRATEGIES.find((x) => x.key === 'one').cfg;
  return sold.heights.filter(([, n]) => n / sold.pieces >= min).map(([H, n]) => {
    const confs = configurations(catalogue, { runner, H });
    if (!confs.length) return { H, pieces: n, share: n / sold.pieces, configs: 0 };
    const layouts = [...new Set(confs.map((c) => c.layout))];
    const origin = gridOrigin(layouts, { runner, H }, R, (L, op) => piecesAt(L, op, H));
    const k = Object.fromEntries(strategyCounts(catalogue, confs, origin, R).map((x) => [x.key, x.panels]));
    const fit = lineFit(confs, origin, R, one), t = R.board.carcass;
    return { H, pieces: n, share: n / sold.pieces, configs: confs.length, ...k, max: Math.max(0, ...fit.map((r) => r.max)), unfit: fit.filter((r) => r.unfit).length, lowered: new Set(fit.filter((r) => r.lowered).map((r) => `${r.layout}|${r.opening}`)).size, joints: (H - t) % R.system32.pitch === 0, between: H - t };
  });
}

export function analyse(catalogue, { runner = 'doublewall', R = RULES, H = catalogue.H } = {}) {
  const weight = (L, op) => piecesAt(L, op, H);
  const used = { layouts: catalogue.layouts.filter((L) => Object.keys(L.openings).some((op) => homesOf(L, op) && piecesAt(L, op, H))) };
  const origin = gridOrigin(used.layouts, { runner, H }, R, weight);
  const confs = configurations(catalogue, { runner, H });
  if (!confs.length) return { made: new Date().toISOString(), runner, origin, H, D: catalogue.D, configs: 0, empty: true };
  const counts = strategyCounts(catalogue, confs, origin, R);
  // sensitivities: every drawer system, and the shutters' inside (nothing, a fixed shelf, shelf pins)
  const sens = [];
  for (const sys of Object.keys(R.runner.systems)) {
    const cs = configurations(catalogue, { runner: sys, H });
    const o = gridOrigin(used.layouts, { runner: sys, H }, R, weight);
    const k = strategyCounts(catalogue, cs, o, R);
    sens.push({ what: R.runner.systems[sys].label, key: sys, configs: cs.length, ...Object.fromEntries(k.map((x) => [x.key, x.panels])) });
  }
  {
    const cs = Object.keys(R.runner.systems).flatMap((sys) => configurations(catalogue, { runner: sys, inside: ['none', 'fixed', 'pins'], H }));
    const k = strategyCounts(catalogue, cs, origin, R);
    sens.push({ what: 'Every drawer system, and each shutter with nothing inside, a fixed shelf or shelf pins', key: 'all', configs: cs.length, ...Object.fromEntries(k.map((x) => [x.key, x.panels])) });
  }
  const fit = lineFit(confs, origin, R);
  // the one-panel grid: as far from the top as from the bottom, the bottom's joints mirroring the rails'
  const one = STRATEGIES.find((x) => x.key === 'one').cfg, fitOne = lineFit(confs, origin, R, one);
  const oneOrigin = buildUnit(confs[0].layout, { H, opening: confs[0].opening, ...one }, R).side.L.holes.filter((h) => h.purpose === 'line bore').reduce((m, h) => Math.min(m, h.v), Infinity);
  const strip = counts.map(({ units, ...x }) => x);
  return {
    made: new Date().toISOString(), runner, origin, H, D: catalogue.D,
    configs: confs.length, layouts: used.layouts.length,
    pieces: Math.round(confs.reduce((a, c) => a + c.pieces, 0)),
    heights: byHeight(catalogue, { runner, R }),
    homes: Math.round(confs.reduce((a, c) => a + c.homes, 0)),
    strategies: strip,
    sensitivity: sens,
    fit: { rows: fit, max: Math.max(...fit.map((r) => r.max)), unfit: fit.filter((r) => r.unfit), lowered: fit.filter((r) => r.lowered) },
    fitOne: { origin: oneOrigin, rows: fitOne, max: Math.max(...fitOne.map((r) => r.max)), unfit: fitOne.filter((r) => r.unfit), lowered: fitOne.filter((r) => r.lowered) },
    rest: restOfBox(catalogue, confs, R),
    widths: widthCheck(confs, R),
    fronts: frontHeights(catalogue, H, R),
    coverage: catalogue.coverage, steps: catalogue.steps,
  };
}

if (typeof process !== 'undefined' && process.argv?.[1]?.endsWith('analysis.mjs')) {
  const fs = await import('node:fs'), path = await import('node:path');
  const ROOT = path.resolve(import.meta.dirname, '..'), C = path.join(ROOT, '.data', 'catalogue.json');
  if (!fs.existsSync(C)) throw new Error('no .data/catalogue.json: npm run catalogue first');
  const a = analyse(JSON.parse(fs.readFileSync(C, 'utf8')));
  fs.writeFileSync(path.join(ROOT, '.data', 'analysis.json'), JSON.stringify(a, null, 1));
  console.log(JSON.stringify({ configs: a.configs, layouts: a.layouts, homes: a.homes, origin: a.origin, strategies: a.strategies.map((s) => `${s.label}: ${s.panels} side panels (${s.drillParts} drillings, ${s.cuts} cuts), ${s.holes.avg} holes a side`), sensitivity: a.sensitivity, fitMax: a.fit.max, unfit: a.fit.unfit.map((r) => `${r.layout} ${r.opening}`), lowered: a.fit.lowered.map((r) => `${r.layout} ${r.opening}`), one: { origin: a.fitOne.origin, max: a.fitOne.max, unfit: a.fitOne.unfit.length, lowered: a.fitOne.lowered.length, tight: Math.min(...a.fitOne.rows.filter((r) => r.clear != null).map((r) => r.clear)) }, rest: a.rest, widths: a.widths }, null, 1));
}
