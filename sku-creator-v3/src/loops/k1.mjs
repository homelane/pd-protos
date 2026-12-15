// SKU Creator V3, loop K1: the standard kitchen base unit. What it builds, what it is built against, and how its coverage of
// the existing modules is judged. Plugged into src/loop.mjs, which runs it, checks it, regresses it against every live loop
// and makes it live.
import fs from 'node:fs';
import path from 'node:path';
import { limitHeights } from '../heights.mjs';
import { RULES, RULES_VERSION, widthsFor, isDrawerLayout } from '../rules/kitchen-base.mjs';
import { MAKERS } from '../makers.mjs';
import { partitionAllowed, widthAllowed } from '../rules/kitchen-base.mjs';
import { buildUnit } from '../unit.mjs';
import { checkUnit } from '../checks.mjs';

const ROOT = path.resolve(import.meta.dirname, '../..');
const ATOM = process.env.V3_ATOM ?? path.resolve(ROOT, '../Catalogue Consolidation Alterego/.data');
export const id = 'K1';
export const title = 'Kitchen base unit, standard box';
export const construct = 'Base box';
export const box = 'Base box: flat top rails, back, on legs';
export const options = { top: 'flat rails', back: 'back', bottom: true, stands_on: 'legs', gola: false, corner: false };
export const OPENINGS = ['Handle', 'G-profile'];
export const rulesVersion = RULES_VERSION;

export const layouts = () => JSON.parse(fs.readFileSync(path.join(ROOT, 'data/k1-layouts.json'), 'utf8')).layouts;

/** a configuration's key: what makes it a distinct thing in the catalogue (its maker, height and width are settings) */
export const configKey = (c) => `${construct}|${JSON.stringify(options)}|${c.layout}|${c.opening}`;

/** every configuration the loop builds and checks: each layout and opening, each maker, each height, the widths it is made at
 *  (each unit's range ends, an odd 1 mm width, the middle and a drawer unit's usual sizes) */
export function allConfigs(Ls = layouts(), OPENS = OPENINGS) {
  const out = [];
  for (const L of Ls) for (const opening of OPENS) {
    if (!L.openings[opening]) continue;
    const w = widthsFor(L.key);
    // its range's ends, an odd 1 mm width and the middle, with its usual sizes
    const widths = [...new Set([w.min, w.min + 137, Math.round((w.min + w.max) / 2), w.max, ...w.usual])].sort((a, b) => a - b);
    const doors = Object.values(L.openings)[0].fronts.some((f) => f.kind === 'door');
    for (const maker of Object.keys(MAKERS)) for (const H of RULES.box.heights) for (const W of widths) {
      if (!doors) { out.push({ layout: L.key, opening, maker, H, W }); continue; }
      // a shutter unit: 0 to 3 shelves, with and without a centre partition where its width allows
      // (only as many shelves as its door zone holds: the unit says, from the rulebook)
      for (const partition of partitionAllowed(L.key, W) ? [false, true] : [false]) {
        const most = buildUnit(L, { W, H, opening, maker, partition }).shelvesMax;
        for (let shelves = 0; shelves <= most; shelves++) out.push({ layout: L.key, opening, maker, H, W, shelves, partition });
      }
    }
    // what goes in the drawers (PD, 10 Dec 2026): every fit-out alone in every drawer that takes it, and two whole stacks
    // (cutlery on top, inserts under it; cutlery on top, stainless steel baskets under it), at the cabinet widths the
    // makers' pieces are sized for
    const Lo = L.openings[opening];
    if (!Lo.fronts.some((f) => f.kind === 'drawer')) continue;
    for (const maker of Object.keys(MAKERS)) for (const H of RULES.box.heights) for (const W of [450, 500, 600, 900].filter((x) => widthAllowed(L.key, x))) {
      const base = { layout: L.key, opening, maker, H, W }, u = buildUnit(L, base), top = [...u.drawers].sort((a, b) => b.y0 - a.y0);
      top.forEach((d, i) => { for (const k of d.fitOptions) { const f = top.map(() => null); f[i] = k; out.push({ ...base, fitout: f }); } });
      const pick = (d, list) => list.find((k) => d.fitOptions.includes(k)) ?? null;
      const ins = top.map((d, i) => (i === 0 ? pick(d, ['cutlery']) : pick(d, i % 2 ? ['plate', 'thali', 'cupsaucer'] : ['cupsaucer', 'thali', 'plate'])));
      const bas = top.map((d, i) => (i === 0 ? pick(d, ['cutlery']) : pick(d, i === top.length - 1 ? ['basket:thali', 'basket:plain'] : ['basket:cupsaucer', 'basket:plain'])));
      for (const f of [ins, bas]) if (f.some(Boolean)) out.push({ ...base, fitout: f });
    }
  }
  return out;
}
/** every configuration, less those a low box can't make (src/heights.mjs) */
export const configs = (Ls, OPENS) => limitHeights('K1', allConfigs(Ls, OPENS), build, check);

export function build(c) { return buildUnit(layouts().find((l) => l.key === c.layout), c); }
export function check(u) { return checkUnit(u); }

/** each in-scope module mapped to K1's box, against what K1 builds: covered, covered with a difference (said what), or not */
export function coverage() {
  const rows = JSON.parse(fs.readFileSync(path.join(ROOT, '.data/module-map.json'), 'utf8')).rows.filter((r) => r.call === 'built' && r.box === box);
  const units = new Map(JSON.parse(fs.readFileSync(path.join(ATOM, 'base-units.json'), 'utf8')).units.map((u) => [u.id, u]));
  const Ls = new Map(layouts().map((l) => [l.key, l]));
  return rows.map((r) => {
    const u = units.get(r.id), diffs = [];
    if (!u) return { ...pick(r), status: 'not covered', why: "no base-unit record in Atom (its layout isn't known)" };
    const L = Ls.get(u.look);
    if (!L) return { ...pick(r), layout: u.look, status: 'not covered', why: `layout ${u.look} isn't one K1 builds` };
    if (!L.openings[u.grip]) return { ...pick(r), layout: u.look, opening: u.grip, status: 'not covered', why: `opening ${u.grip} isn't one K1 builds` };
    // what differs from what the module is today
    diffs.push(`height ${heightOf(u)} mm today, ${RULES.box.H} mm in V3 (the 32 mm grid)`);
    const w = widthsFor(u.look);
    {
      const off = (u.widths ?? []).filter(([W]) => W < w.min || W > w.max);
      if (off.length) diffs.push(`made outside its range (${off.map(([W]) => W).join(', ')} mm): the run takes the rest`);
    }
    if (u.semi) diffs.push('a semi-modular grade (materials), on the same box and fronts');
    if (/^(GP-)?DW-/.test(r.code ?? '')) diffs.push('the Doowup line, on the same box and fronts');
    return { ...pick(r), layout: u.look, opening: u.grip, key: configKey({ layout: u.look, opening: u.grip }), status: diffs.length > 1 ? 'covered with a difference' : 'covered', diffs };
  });
}
const pick = (r) => ({ id: r.id, code: r.code, name: r.name, brand: r.brand, homes: r.homes_last_year, pieces: r.pieces_last_year });
const heightOf = (u) => { const h = u.use?.heights ?? u.heights; return Array.isArray(h) && h.length ? h[0][0] : 700; };
export const drawerLayouts = () => layouts().filter((l) => isDrawerLayout(l.key)).map((l) => l.key);
