// The construction principles HomeLane and DesignCafe follow (PD, 26 Nov 2026: "a single final documentation that is a
// combined set of construction principles followed by HomeLane and DesignCafe models altogether"). No Claude: every
// call is measured on each live module's own Nucleus construction, built at its kind's typical size (npm run
// construct), and weighted two ways: by modules, and by homes that quoted them in the last year (npm run utilisation).
//   npm run principles   writes .data/principles.json and prints the tables the document is written from
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { opening, role } from './sameness.mjs';
import { plinth as isPlinth } from './structures.mjs';
import { TYPICAL } from './construct.mjs';

const BRANDS = ['HomeLane', 'DesignCafe'];
const near = (a, b, t = 3) => Math.abs(a - b) <= t;
const has = (p, re) => re.test(`${p[0]} ${p[1]}`);
const SIDE = /side/i, BOTTOM = /bottom/i, TOP = /\btop\b/i, RAIL = /ripper|rail/i, BACK = /back/i;

/** One module's construction, measured: each topic's value, or null where it does not apply */
export function measure(m, b) {
  const box = (b?.std ?? []).filter((p) => !p[9] && !isPlinth(p));
  const sides = box.filter((p) => has(p, SIDE) && !has(p, BACK) && p[3] <= 40);
  const t = TYPICAL[m.kind] ?? TYPICAL.Base, W = t.W, H = t.H, D = t.D;
  if (sides.length < 2) return null; // not a box: a panel, filler, skirting or frame
  const board = sides[0][2];
  const bottoms = box.filter((p) => has(p, BOTTOM) && !RAIL.test(p[0] + p[1]) && p[4] <= 40 && p[3] > W * 0.5);
  const tops = box.filter((p) => has(p, TOP) && !RAIL.test(p[0] + p[1]) && p[4] <= 40 && p[3] > W * 0.5);
  // rails along the top of the box (front and rear), whether named back or front
  const rails = box.filter((p) => RAIL.test(p[0] + p[1]) && p[8] + Math.max(p[4], 18) >= H * 0.75);
  const backs = box.filter((p) => has(p, BACK) && !RAIL.test(p[0] + p[1]) && p[3] > W * 0.5 && p[4] > H * 0.3);
  const fit = (p) => (near(p[3], W - 2 * board, 4) ? 'between the sides' : near(p[3], W, 4) ? 'under or over the sides (full width)' : 'other');
  const back = backs[0];
  const r = {
    board: `${board} mm`,
    // sides reach the top of the unit; where they start (on the floor, or a little up for legs or a skirting)
    sides: near(sides[0][8] + sides[0][4], H, 4) ? 'reach the top of the unit' : sides[0][8] + sides[0][4] < H - 4 ? 'stop below the top (a top or rail sits over them)' : 'other',
    sideStart: `${Math.round(sides[0][8])} mm up from the unit's base`,
    bottom: bottoms.length ? fit(bottoms[0]) : 'no bottom panel',
    top: tops.length ? `full top, ${fit(tops[0])}` : rails.length ? `${rails.length === 1 ? '1 rail' : `${rails.length} rails`} at the top, no full top` : 'open top',
    back: !back ? 'no back' : `${back[2]} mm`,
    backFit: !back ? null : back[3] > W - 2 * board + 2 && back[3] < W - 2 ? 'grooved into the sides' : near(back[3], W - 2 * board, 2) ? 'between the sides' : back[3] >= W - 2 ? 'full width, on the back edge' : 'other',
    backSet: !back ? null : -back[7] < 0 || -back[7] > 60 ? 'other' : `${Math.round(-back[7])} mm in from the rear`,
    depth: `${Math.round(Math.max(...sides.map((p) => p[5])))} mm sides at ${D} mm deep`,
    plinth: b.flags?.legs || b.legs ? 'legs' : b.skirt ? `skirting ${b.skirt} mm` : 'none',
    inside: (() => { const ins = (b.std ?? []).filter((p) => p[9]); const sh = ins.filter((p) => /shelf/i.test(p[0] + p[1])).length, dr = ins.filter((p) => /drawer/i.test(p[0] + p[1])).length; return sh ? `${sh} shel${sh > 1 ? 'ves' : 'f'}` : dr ? 'drawer boxes' : ins.length ? 'partitions or other' : 'empty'; })(),
  };
  // the fronts, at the same typical size
  const fr = (b.stdFronts ?? []).filter((f) => !/filler|end panel/i.test(f[0]) && !/^(FL|EP|PL)$/i.test(f[1]));
  if (fr.length) {
    const xs = fr.map((f) => f[4]), x1 = fr.map((f) => f[4] + f[2]), zs = fr.map((f) => f[5]), z1 = fr.map((f) => f[5] + f[3]);
    const covW = Math.max(...x1) - Math.min(...xs), covH = Math.max(...z1) - Math.min(...zs);
    r.overlay = covW >= W - 6 ? 'full overlay (fronts cover the sides)' : covW >= W - 2 * board - 6 ? 'inset or half overlay' : 'partial';
    r.edge = `${Math.round(Math.min(...xs))} mm in from the left edge`;
    // the gap between two fronts side by side, or one above the other
    const gaps = [];
    for (const a of fr) for (const c of fr) {
      if (a === c) continue;
      const gx = c[4] - (a[4] + a[2]), gz = c[5] - (a[5] + a[3]);
      if (gx >= 0 && gx < 10 && Math.abs(a[5] - c[5]) < 5) gaps.push(Math.round(gx));
      if (gz >= 0 && gz < 10 && Math.abs(a[4] - c[4]) < 5) gaps.push(Math.round(gz));
    }
    r.gap = gaps.length ? `${Math.min(...gaps)} mm between fronts` : null;
    r.topGap = `${Math.round(H - Math.max(...z1))} mm above the fronts`;
    r.covH = covH;
    r.frontKinds = [...new Set(fr.map((f) => role(f[1])))].sort().join(' + ');
    r.opening = opening(b);
  } else r.opening = 'no fronts';
  return r;
}

export const TOPICS = [
  ['board', 'Carcass board'], ['sides', 'Sides'], ['sideStart', 'Where the sides start'], ['bottom', 'Bottom'], ['top', 'Top'], ['back', 'Back panel'], ['backFit', 'How the back fits'],
  ['backSet', 'Back set in from the rear'], ['plinth', 'What it stands on'], ['inside', 'Inside'], ['overlay', 'Fronts over the box'],
  ['gap', 'Gap between fronts'], ['edge', 'Fronts start'], ['topGap', 'Space above the fronts'], ['opening', 'How it opens'],
];

/** every topic by kind and brand: each value's modules and homes quoted (from utilisation.json, if there) */
export function principles(mods, built, util) {
  const out = {}, homes = (m) => util?.brands?.[m.group]?.modules?.[m.id]?.homes?.[0] ?? 0;
  let boxes = 0, notBox = 0;
  const kinds = {};
  for (const m of mods) {
    if (!BRANDS.includes(m.group) || m.status !== 'live') continue;
    const r = measure(m, built[m.id]);
    if (!r) { notBox++; continue; }
    boxes++;
    kinds[m.kind] ??= { HomeLane: 0, DesignCafe: 0 }; kinds[m.kind][m.group]++;
    for (const [k] of TOPICS) {
      const v = r[k]; if (v == null) continue;
      const slot = (((out[k] ??= {})[m.kind] ??= {})[v] ??= { HomeLane: 0, DesignCafe: 0, hHomeLane: 0, hDesignCafe: 0, eg: { HomeLane: [], DesignCafe: [] } });
      slot[m.group]++; slot[`h${m.group}`] += homes(m);
      if (slot.eg[m.group].length < 4) slot.eg[m.group].push(m.name);
    }
  }
  return { boxes, notBox, kinds, topics: out };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const d = (f) => JSON.parse(fs.readFileSync(path.resolve(import.meta.dirname, '../.data', f), 'utf8'));
  const u = fs.existsSync(path.resolve(import.meta.dirname, '../.data/utilisation.json')) ? d('utilisation.json') : null;
  const p = principles(d('modules.json').modules, d('construction.json').modules, u);
  fs.writeFileSync(path.resolve(import.meta.dirname, '../.data/principles.json'), JSON.stringify(p));
  console.log(`${p.boxes} live box modules measured, ${p.notBox} live modules that are not boxes (panels, fillers, skirtings, frames)`);
  console.log('kinds', JSON.stringify(p.kinds));
  for (const [k, label] of TOPICS) {
    console.log(`\n## ${label}`);
    for (const [kind, vals] of Object.entries(p.topics[k] ?? {})) {
      const tot = { HomeLane: 0, DesignCafe: 0, hHomeLane: 0, hDesignCafe: 0 };
      for (const v of Object.values(vals)) for (const g of Object.keys(tot)) tot[g] += v[g];
      const rows = Object.entries(vals).sort((a, b) => (b[1].HomeLane + b[1].DesignCafe) - (a[1].HomeLane + a[1].DesignCafe)).slice(0, 5);
      const pc = (a, b) => (b ? `${Math.round((100 * a) / b)}%` : '-');
      console.log(`  ${kind}: ${rows.map(([v, s]) => `${v} [HL ${s.HomeLane} ${pc(s.HomeLane, tot.HomeLane)}, quoted ${pc(s.hHomeLane, tot.hHomeLane)} | DC ${s.DesignCafe} ${pc(s.DesignCafe, tot.DesignCafe)}, quoted ${pc(s.hDesignCafe, tot.hDesignCafe)}]`).join('; ')}`);
    }
  }
}
