// Project Atom: the minimum set of base units (PD, 3 Dec 2026: "make a choice, saying that, out of all of these units,
// this is the minimum set that we should continue with in our configurator (so that we can pretty much serve every home
// that we want to serve). There's no loss per se, in terms of business, by not having those units, and this gives us a
// visual experience of it").
// Units that do the same job for a home stand in for each other: the same look (src/looks.mjs), the same use (a plain
// base unit, a sink, a hob, a cylinder, a pull-out ...), and, by default, the same way of opening (handle, G-profile,
// Gola) and the same hand (PD, 3 Dec 2026: a left blind corner is not a right one, though a look counts mirror images as
// one); the brand and how the box is built (modular, semi-modular, Doowup) don't split them by default; each can be
// switched. In each group the unit most homes chose stays, and another (one homes chose too) only where homes ordered
// widths its range doesn't reach. A home is served when every base unit it had at R2P has a stand-in kept. To reach a target short of
// every home, the groups the fewest homes need go first. One module for the build (node) and the page (/minset.mjs).
// Pure: no files, no network.

/** what a unit is for, from its name and code */
export function useOf(u) {
  const n = `${u.name ?? ''} ${u.code ?? ''}`.toLowerCase(), c = String(u.code ?? '').toLowerCase();
  if (/composite|^ck-/.test(n)) return 'composite';
  if (/sink/.test(n) || /^((gola|gp|dw)-)*sb/.test(c)) return 'sink';
  if (/\bhob\b|hob /.test(n)) return 'hob';
  if (/cylinder/.test(n)) return 'cylinder';
  if (/bottle|pull ?out|pullout/.test(n)) return 'pull-out';
  if (/dish/.test(n)) return 'dishwasher';
  if (/oven|micro/.test(n)) return 'appliance';
  if (/wicker/.test(n)) return 'wicker basket';
  if (/internal|innotech/.test(n) && /drawer/.test(n)) return 'inner drawer';
  if (/table|study|reception|flap/.test(n)) return 'special';
  return 'plain';
}
/** how its box is built */
export function buildOf(u) {
  const n = `${u.name ?? ''} ${u.code ?? ''} ${u.type ?? ''} ${u.construction ?? ''}`.toLowerCase();
  if (/doowup/.test(n) || /(^|-)dw-/.test(String(u.code ?? '').toLowerCase())) return 'Doowup';
  if (/semi modular/.test(n) || u.semi) return 'semi-modular';
  if (u.nbb) return 'no bottom, no back';
  return 'modular';
}
/** its hand, where it has one: L or R from its code or name ('Left', '-Right'), else '' */
export function handOf(u) {
  const n = `${u.code ?? ''} ${u.name ?? ''}`;
  return /(^|[^a-z])left([^a-z]|$)/i.test(n) ? 'L' : /(^|[^a-z])right([^a-z]|$)/i.test(n) ? 'R' : '';
}
export const USES = ['plain', 'sink', 'hob', 'cylinder', 'pull-out', 'wicker basket', 'inner drawer', 'dishwasher', 'appliance', 'composite', 'special'];
export const DEFAULTS = { hand: true, grip: true, use: true, brand: false, build: false, target: 1 };

const homesOf = (u) => (u.homes?.HL ?? 0) + (u.homes?.DC ?? 0);
const brandOf = (u) => (u.brand === 'HL' ? 'HL' : 'DC');
/** the group a unit stands in for, under the switches */
export const groupOf = (u, o = DEFAULTS) => [u.look, o.use ? u.use : '', o.grip ? u.grip : '', o.brand ? brandOf(u) : '', o.build ? u.build : '', o.hand ? u.hand ?? handOf(u) : ''].join('|');

/**
 * The minimum set.
 * @param units base units: { id, look, use, grip, brand, build, hand, homes: {HL, DC}, w: [min, max], widths: [[mm, pieces]] }
 * @param homes each R2P home with a base unit: [brand, [indexes into units]]
 * @param o switches: hand, grip, use, brand, build (true keeps them apart), target (share of homes to serve in full)
 */
export function minimumSet(units, homes, o = DEFAULTS) {
  const opt = { ...DEFAULTS, ...o }, key = units.map((u) => groupOf(u, opt)), groups = new Map();
  units.forEach((u, i) => { if (!groups.has(key[i])) groups.set(key[i], { key: key[i], units: [], homes: { HL: 0, DC: 0 }, homeIdx: [] }); groups.get(key[i]).units.push(i); });
  // each group's homes, a home counted once
  homes.forEach(([br, us], h) => { for (const g of new Set(us.map((i) => key[i]))) { const G = groups.get(g); G.homes[br === 'HL' ? 'HL' : 'DC']++; G.homeIdx.push(h); } });
  const all = [...groups.values()], used = all.filter((g) => g.homeIdx.length), n = homes.length;
  // to reach the target, the groups the fewest homes need go first, while the homes served stay at or above it
  const missing = new Uint16Array(n), dropped = new Set(); let served = n;
  for (const g of [...used].sort((a, b) => a.homeIdx.length - b.homeIdx.length || a.key.localeCompare(b.key))) {
    const lost = g.homeIdx.filter((h) => !missing[h]).length;
    if (!n || (served - lost) / n < opt.target) break;
    dropped.add(g.key); served -= lost; for (const h of g.homeIdx) missing[h]++;
  }
  // in each group kept, the unit most homes chose, then another only for the widths homes ordered that its range misses
  const keep = [], standIn = new Map();
  for (const g of used.filter((x) => !dropped.has(x.key))) {
    const us = [...g.units].sort((a, b) => homesOf(units[b]) - homesOf(units[a]) || units[b].pieces - units[a].pieces);
    const need = new Map(); for (const i of us) for (const [w, p] of units[i].widths ?? []) need.set(w, (need.get(w) ?? 0) + p);
    const chosen = [us[0]], reach = (i, w) => units[i].w && w >= units[i].w[0] && w <= units[i].w[1];
    for (;;) {
      const left = [...need].filter(([w]) => !chosen.some((i) => reach(i, w))); if (!left.length) break;
      // only from units homes chose: each reaches the widths it was ordered in, so these always suffice
      const gain = (i) => left.reduce((t, [w, p]) => t + (reach(i, w) ? p : 0), 0), best = us.filter((i) => !chosen.includes(i) && homesOf(units[i])).sort((a, b) => gain(b) - gain(a) || homesOf(units[b]) - homesOf(units[a]))[0];
      if (best == null || !gain(best)) break;
      chosen.push(best);
    }
    g.kept = chosen; keep.push(...chosen);
    // each other unit stands in by the kept one whose range reaches its widths best
    for (const i of us) if (!chosen.includes(i)) standIn.set(i, chosen.find((j) => (units[i].widths ?? []).every(([w]) => reach(j, w))) ?? chosen[0]);
  }
  const servedBy = { HL: 0, DC: 0 }; homes.forEach(([br], h) => { if (!missing[h]) servedBy[br === 'HL' ? 'HL' : 'DC']++; });
  return {
    opt, keep, standIn, groups: all.length, used: used.length, kept: used.length - dropped.size,
    dropped: used.filter((g) => dropped.has(g.key)).map((g) => ({ key: g.key, units: g.units, homes: g.homes })),
    unused: all.filter((g) => !g.homeIdx.length).flatMap((g) => g.units).length, keptGroups: used.filter((g) => !dropped.has(g.key)).map((g) => ({ key: g.key, units: g.units, kept: g.kept, homes: g.homes })),
    served, servedBy, homes: n,
  };
}
