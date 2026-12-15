// SKU Creator V3: the heights a layout is made at (PD, 11 Dec 2026: base boxes 550 to 750 in 10 mm steps, 700 the
// standard). A low box can't hold every layout: a graduated drawer stack's top drawers (their fronts Nucleus's formulas
// in H) get too short for the maker's runner, or a hob unit's drawer reaches its front rail. Such a configuration is not
// made at that height rather than failing: the loop leaves it out and says why. Only the checks a height decides count,
// and only where the same configuration at the standard height holds them, so a fault that isn't the height still fails.
import { RULES } from './rules/kitchen-base.mjs';

export const HEIGHT_CHECKS = ['K1.drawers.fit', 'K1.drawers.shift', 'K4.hob'];
export const LIMITS = new Map();   // loop id -> [{ layout, opening, maker, box, H, why }]

const groupKey = (c) => JSON.stringify({ l: c.layout, o: c.opening, m: c.maker, b: c.box ?? null, H: c.H });
const failing = (rs) => rs.filter((r) => !r.ok && r.severity === 'must' && HEIGHT_CHECKS.includes(r.id));

/** the configurations, less those a height can't make (one probe per layout, opening, maker, box and height) */
export function limitHeights(id, list, build, check, standard = RULES.box.H) {
  const verdict = new Map(), out = [], lim = [];
  for (const c of list) {
    if (c.H === standard) { out.push(c); continue; }
    const k = groupKey(c);
    if (!verdict.has(k)) {
      const bad = failing(check(build(c)));
      let why = null;
      if (bad.length && !failing(check(build({ ...c, H: standard }))).length) {
        why = bad.map((r) => r.what).join('; ');
        lim.push({ layout: c.layout, opening: c.opening, maker: c.maker, box: c.box ?? null, H: c.H, why });
      }
      verdict.set(k, why);
    }
    if (!verdict.get(k)) out.push(c);
  }
  LIMITS.set(id, lim);
  return out;
}

/** the lowest height a layout is made at with this opening and maker (and box), or null when it is made at every height */
export function lowestHeight(id, { layout, opening, maker, box = null }) {
  const lim = (LIMITS.get(id) ?? []).filter((x) => x.layout === layout && x.opening === opening && x.maker === maker && x.box === box);
  if (!lim.length) return null;
  const worst = Math.max(...lim.map((x) => x.H));
  return RULES.box.heights.find((h) => h > worst) ?? null;
}
