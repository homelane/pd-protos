// Families for every module, from Nucleus's own construction (PD, 26 Nov 2026: group and filter by family on the Modules
// tab; then "merge the near-identical carcasses into one family"). No Claude.
//
// A family is one carcass. Two modules are in one family when they are the same kind, stand on the same plinth (legs, a
// skirting of a height, or none), their width, height and depth ranges overlap, and their box (sides, top and rails,
// bottom, back, the other outer panels), built at the kind's typical size, matches panel for panel within TOL mm in size
// and place. What is inside the box (shelves, partitions, drawer boxes) does not count: it goes with the fronts as the set
// each card under the family shows. Exact matches (the same panel formulas) group first; near-identical carcasses then join
// the largest family they match, so a family never drifts from its first carcass.
export const TOL = 20;

const plinthOf = (b) => (!b ? '' : b.flags?.legs || b.legs ? 'on legs' : b.skirt ? `on a ${b.skirt} mm skirting` : 'no plinth');
// a panel as its centre and size, so a panel drawn from the other corner still matches
const boxOf = (p) => { const [, , , w, h, d, x, y, z] = p; return [x + w / 2, y - d / 2, z + h / 2, w, h, d]; };
const overlap = (a, b) => a[0] <= b[1] && b[0] <= a[1];

/** Do two boxes (outer panels at the same size) match panel for panel within tol mm? */
export function sameBox(A, B, tol = TOL) {
  if (A.length !== B.length) return false;
  const b = B.map(boxOf), used = new Set();
  for (const p of A.map(boxOf)) {
    const i = b.findIndex((q, k) => !used.has(k) && q.every((v, j) => Math.abs(v - p[j]) <= tol));
    if (i < 0) return false;
    used.add(i);
  }
  return true;
}

/**
 * @param mods  the modules (id, name, kind, size {w,h,d})
 * @param built construction.json's modules (panels, std, carcassKey, frontKey, flags, legs, skirt, construction, size)
 * @returns { list, of } the families, biggest first, each { id, label, kind, construction, plinth, size, panels, modules,
 *   carcasses (how many exact carcasses merged), w, h, d }; of: module id -> family
 */
export function familiesOf(mods, built) {
  // first, exact: the same panel formulas
  const exact = new Map();
  for (const m of mods) {
    const b = built[m.id], plinth = plinthOf(b);
    const key = !b || !b.panels.length ? `none|${m.kind}` : `${m.kind}|${b.carcassKey}|${plinth}`;
    let e = exact.get(key);
    if (!e) {
      e = { key, kind: m.kind, none: !b || !b.panels.length, plinth, construction: b?.panels.length ? b.construction || '(unnamed construction)' : 'Nothing in Nucleus to build', size: b?.size ?? null, panels: b?.panels.length ?? 0, box: (b?.std ?? []).filter((p) => !p[9]), modules: [], w: [...m.size.w], h: [...m.size.h], d: [...m.size.d] };
      exact.set(key, e);
    }
    e.modules.push(m.id);
    for (const k of ['w', 'h', 'd']) { e[k][0] = Math.min(e[k][0], m.size[k][0]); e[k][1] = Math.max(e[k][1], m.size[k][1]); }
  }
  // then near-identical: each exact carcass joins the largest family whose first carcass it matches
  const fams = [];
  for (const e of [...exact.values()].sort((a, b) => b.modules.length - a.modules.length || a.key.localeCompare(b.key))) {
    const f = e.none ? fams.find((x) => x.none && x.kind === e.kind)
      : fams.find((x) => !x.none && x.kind === e.kind && x.plinth === e.plinth && overlap(x.lead.w, e.w) && overlap(x.lead.h, e.h) && overlap(x.lead.d, e.d) && sameBox(x.lead.box, e.box));
    if (f) { f.members.push(e); continue; }
    fams.push({ none: e.none, kind: e.kind, plinth: e.plinth, lead: e, members: [e] });
  }
  const list = fams.map((f) => ({
    kind: f.kind, construction: f.lead.construction, plinth: f.plinth, size: f.lead.size, panels: f.lead.panels,
    modules: f.members.flatMap((e) => e.modules), carcasses: f.members.length,
    constructions: [...new Set(f.members.map((e) => e.construction))],
  })).sort((a, b) => b.modules.length - a.modules.length || a.construction.localeCompare(b.construction));
  const seen = new Map(), of = new Map();
  list.forEach((f, i) => {
    f.id = i + 1;
    const k = `${f.kind}|${f.construction}`, n = (seen.get(k) ?? 0) + 1; seen.set(k, n);
    f.label = `${f.kind}: ${f.construction}${n > 1 ? ` (${n})` : ''}`;
    for (const id of f.modules) of.set(id, f);
  });
  return { list, of };
}
