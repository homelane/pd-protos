// Module Analytics: the numbers, from the snapshot's rows (snapshot.mjs). Pure: the server and the tests call the same.
export const GROUPS = ['HomeLane', 'DesignCafe', 'Other'];

/** a type's name without DesignCafe's DC mark */
export const sameType = (t) => String(t).replace(/[\s_-]*\bDC\b[\s_-]*$/i, '').replace(/^\s*DC[\s_-]+/i, '').trim();
const band = (n, edges, unit = '') => { for (let i = 0; i < edges.length; i++) if (n <= edges[i]) return i === 0 ? `up to ${edges[i]}${unit}` : `${edges[i - 1] + 1} to ${edges[i]}${unit}`; return `over ${edges[edges.length - 1]}${unit}`; };
const FATE = { in: 'Taken into V2 at the ingest', keep: 'Taken into V2 at the ingest (with a note)', merge: 'Merged into another at the ingest', later: 'Set aside for later (DesignCafe and other brands)', hold: 'Held at the ingest (a fault in the dump)', 'leave-out': 'Left out at the ingest (disabled or ended)' };

/** Every way the modules can be split, each value a module's (or several, for lists). */
export const DIMENSIONS = [
  // DesignCafe's modules sit under their own copy of each type ("Kitchen Base Modules-DC"): compared with the DC mark off
  { key: 'type', label: 'Module type', of: (m) => sameType(m.type) },
  { key: 'typeRaw', label: 'Module type as named in Nucleus', of: (m) => m.type },
  { key: 'kind', label: 'Base, wall, tall, loft', of: (m) => m.kind },
  { key: 'line', label: 'Product line', of: (m) => m.line },
  { key: 'category', label: 'Category (module map)', of: (m) => m.category ?? '(not mapped)' },
  { key: 'subcategory', label: 'Subcategory (module map)', of: (m) => m.subcategory ?? '(not mapped)' },
  { key: 'shutters', label: 'Shutters', of: (m) => m.shutters },
  { key: 'construction', label: 'Construction', of: (m) => m.construction?.name ?? '(none)' },
  { key: 'uses', label: 'Used as', of: (m) => (m.uses.length ? m.uses : ['(none)']) },
  { key: 'features', label: 'Features', of: (m) => (m.features.length ? m.features : ['(none)']) },
  { key: 'brands', label: 'Brands it is sold under', of: (m) => m.brands },
  { key: 'sizing', label: 'Sizes it can be made at', of: (m) => [m.size.free.w ? 'Any width' : 'Set widths', m.size.free.h ? 'Any height' : 'Set heights', m.size.free.d ? 'Any depth' : 'Set depths'] },
  { key: 'width', label: 'Widest it is made', of: (m) => band(m.size.w[1], [450, 600, 900, 1200, 1800, 2400], ' mm') },
  { key: 'standard', label: 'Standard sizes listed', of: (m) => (m.size.standard ? band(m.size.standard, [10, 50, 200, 1000]) : 'none') },
  { key: 'priced', label: 'Cities it is priced in', of: (m) => (m.pricedCities ? band(m.pricedCities, [1, 5, 20, 40]) : 'not priced') },
  { key: 'year', label: 'Year created', of: (m) => (m.created ?? '(unknown)').slice(0, 4) },
  { key: 'status', label: 'Live, disabled or ended', of: (m) => m.status },
  { key: 'v2', label: 'V2 ingest decision (7 Nov 2026)', of: (m) => FATE[m.v2?.fate] ?? m.v2?.fate ?? '(no decision)' },
];
export const dimension = (key) => DIMENSIONS.find((d) => d.key === key);

export const pick = (mods, f = {}) => mods.filter((m) =>
  (!f.status || f.status === 'all' || m.status === f.status) &&
  (!f.group || f.group === 'all' || m.group === f.group) &&
  (!f.q || `${m.name} ${m.remarks} ${m.more} ${m.type}`.toLowerCase().includes(String(f.q).toLowerCase())) &&
  (!f.dim || !f.value || [].concat(dimension(f.dim)?.of(m) ?? []).includes(f.value)));

/** A split of the modules by one dimension: for each value, how many HomeLane, DesignCafe and other modules have it,
 *  and each brand's share of its own modules. */
export function breakdown(mods, key) {
  const d = dimension(key);
  if (!d) throw new Error(`no dimension ${key}`);
  const tot = Object.fromEntries(GROUPS.map((g) => [g, mods.filter((m) => m.group === g).length]));
  const rows = new Map();
  for (const m of mods) for (const v of new Set([].concat(d.of(m)))) {
    if (!rows.has(v)) rows.set(v, Object.fromEntries(GROUPS.map((g) => [g, 0])));
    rows.get(v)[m.group]++;
  }
  return {
    key, label: d.label, totals: tot, multi: mods.some((m) => Array.isArray(d.of(m))),
    rows: [...rows.entries()].map(([value, n]) => ({ value, ...n, total: GROUPS.reduce((a, g) => a + n[g], 0), share: Object.fromEntries(GROUPS.map((g) => [g, tot[g] ? n[g] / tot[g] : 0])) }))
      .sort((a, b) => b.total - a.total || String(a.value).localeCompare(String(b.value))),
  };
}

/** The headline numbers. */
export function summary(mods) {
  const by = (f) => Object.fromEntries(GROUPS.map((g) => [g, mods.filter((m) => m.group === g && f(m)).length]));
  const dcLive = mods.filter((m) => m.group === 'DesignCafe' && m.status === 'live');
  const hlLive = new Set(mods.filter((m) => m.group === 'HomeLane' && m.status === 'live').map((m) => m.id));
  const twinned = dcLive.filter((m) => m.twin.some((id) => hlLive.has(id))).length;
  return {
    total: mods.length,
    all: by(() => true), live: by((m) => m.status === 'live'), disabled: by((m) => m.status === 'disabled'), ended: by((m) => m.status === 'ended'),
    priced: by((m) => m.status === 'live' && m.pricedCities > 0), freeWidth: by((m) => m.status === 'live' && m.size.free.w),
    twins: { dcLive: dcLive.length, withHomeLaneTwin: twinned, designCafeOnly: dcLive.length - twinned },
    inV2: mods.filter((m) => m.group === 'HomeLane' && (m.v2?.fate === 'in' || m.v2?.fate === 'keep')).length,
    sizeRange: Object.fromEntries(GROUPS.map((g) => { const l = mods.filter((m) => m.group === g && m.status === 'live'); const med = (a) => { const s = a.sort((x, y) => x - y); return s.length ? s[Math.floor(s.length / 2)] : 0; }; return [g, { medianMaxWidth: med(l.map((m) => m.size.w[1])), medianStandardSizes: med(l.map((m) => m.size.standard)) }]; })),
  };
}

/** DesignCafe's live modules against HomeLane's: those with a HomeLane module of their name, and those without. */
export function twins(mods) {
  const byId = new Map(mods.map((m) => [m.id, m]));
  const dc = mods.filter((m) => m.group === 'DesignCafe' && m.status === 'live').sort((a, b) => a.name.localeCompare(b.name));
  const row = (m) => ({ id: m.id, name: m.name, type: m.type, line: m.line, remarks: m.remarks, twins: m.twin.map((id) => byId.get(id)).filter(Boolean).map((t) => ({ id: t.id, name: t.name, status: t.status })) });
  const rows = dc.map(row);
  return { matched: rows.filter((r) => r.twins.some((t) => t.status === 'live')), designCafeOnly: rows.filter((r) => !r.twins.some((t) => t.status === 'live')) };
}
