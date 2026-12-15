// What Claude returns for each construction it reads (one tool call, a fixed shape), and how the readings are put
// together: like-for-like modules, the principles register and families. Pure: the server, the reader and the tests
// share it.

export const TOPICS = {
  sides: { label: 'Sides', values: ['full_height', 'on_the_bottom', 'none', 'other'] },
  bottom: { label: 'Bottom panel', values: ['between_the_sides', 'under_the_sides', 'raised_between_the_sides', 'none', 'other'] },
  top: { label: 'Top', values: ['two_rails', 'one_rail', 'full_top_between_the_sides', 'full_top_over_the_sides', 'none', 'other'] },
  back: { label: 'Back panel', values: ['set_into_the_carcass', 'on_the_back_edges', 'none', 'other'] },
  base: { label: 'Stands on', values: ['legs', 'plinth_or_skirting', 'raised_bottom_no_legs', 'wall_hung', 'on_the_floor', 'other'] },
  fronts_fit: { label: 'Fronts', values: ['full_overlay', 'inset', 'no_fronts', 'other'] },
  handle: { label: 'Opening', values: ['handle', 'g_profile', 'gola', 'push', 'none', 'not_stated'] },
  role: { label: 'What it is', values: ['carcass_with_fronts', 'carcass_only', 'fronts_only', 'open_unit', 'panel_or_filler', 'other'] },
};
const NUM = { board_mm: 'Carcass board (mm)', back_mm: 'Back board (mm)', gap_mm: 'Gap between fronts (mm)', shelves: 'Shelves', partitions: 'Fixed partitions', internal_drawers: 'Drawer boxes inside' };
export const NUMBERS = NUM;

/** The tool Claude must call: one reading of one construction. */
export const TOOL = {
  name: 'record_reading',
  description: 'Record how this module is built, read from its panels and fronts.',
  input_schema: {
    type: 'object', additionalProperties: false,
    required: ['summary', ...Object.keys(TOPICS), ...Object.keys(NUM), 'fronts', 'principles', 'anomalies'],
    properties: {
      summary: { type: 'string', description: 'One plain sentence: what this module is and how it is built.' },
      ...Object.fromEntries(Object.entries(TOPICS).map(([k, t]) => [k, { type: 'string', enum: t.values }])),
      ...Object.fromEntries(Object.keys(NUM).map((k) => [k, { type: 'number' }])),
      fronts: {
        type: 'object', additionalProperties: false, required: ['count', 'layout', 'kinds'],
        properties: {
          count: { type: 'integer' },
          layout: { type: 'string', description: 'Plain words, top to bottom then left to right, e.g. "2 shutters side by side" or "3 drawers: 2 shallow over 1 deep". "none" if no fronts.' },
          kinds: { type: 'array', items: { type: 'string', enum: ['hinged_shutter', 'drawer', 'flap_up', 'flap_down', 'sliding_shutter', 'glass_shutter', 'open', 'filler', 'other'] } },
        },
      },
      principles: { type: 'array', items: { type: 'string' }, description: 'Construction principles this module follows beyond the topics above, each one short general rule true at any size, with no measurements that depend on this size (e.g. "The back sits in a groove in the sides, bottom and rails" or "Fronts are 2 mm narrower than the module"). At most 5.' },
      anomalies: { type: 'array', items: { type: 'string' }, description: 'Anything that looks wrong, unusual or inconsistent with its name, each one short sentence. Empty if none.' },
    },
  },
};

export const SYSTEM = `You read how a modular furniture unit is built, from the design platform's own data, for HomeLane's catalogue team.

You get one module: its name and description, its kind (base, wall, tall, loft), its flags, its size ranges, and the module evaluated at one reference size:
- its carcass panels, each as [name, panel type, board thickness mm, width, height, depth, x, y, z], all in mm. x runs left to right from the module's left edge, z up from its bottom, y from the back (0) towards the front (negative); a panel spans x to x+width, y to y-depth, z to z+height;
- its fronts (shutters, drawer facias, flaps) on the front face, each as [name, type code, width, height, x, z]. Type codes: PS plain shutter, DF drawer facia, FL flap, GS glass shutter, INF infill, SL sliding; others as named;
- the number of legs, and any part whose formula could not be evaluated.

Read it the way a carpenter reads a cut list, and record one reading by calling the record_reading tool (always call it, once, and reply with nothing else):
- sides: do the side panels run the full height of the carcass, or sit on the bottom panel?
- bottom: between the sides, under them, or raised between them (lifted off the floor, z > 0)?
- top: two rails (front and back rippers), one rail, a full top between the sides or over them, or none?
- back: set into the carcass (inset from the edges, its own thinner board) or fixed on the back edges, or none?
- base: legs (legs > 0), a plinth or skirting, a raised bottom with no legs, wall hung (wall units), or straight on the floor?
- fronts_fit: full overlay (fronts cover the carcass edges, about 1-2 mm short of the module) or inset?
- handle: from the flags and the name: G-profile, Gola, handle, push, none, or not stated.
- role: a carcass with its fronts, a carcass only, fronts only (no carcass panels), an open unit (carcass, no fronts), or a panel or filler.
- board_mm and back_mm: the commonest carcass board, and the back's; 0 if none.
- gap_mm: the gap between adjacent fronts (2 if they are W/2-2 side by side); 0 if one front or none.
- shelves, partitions, internal_drawers: counts from the panels.

Use only the data given. Where it does not say, choose "other" or "not_stated" rather than guess. Keep sentences plain, short and specific, with numbers in mm.`;

/** The user message for one module. */
export function prompt(m, c) {
  const flags = Object.entries(c.flags ?? {}).filter(([, v]) => v).map(([k]) => k).join(', ') || 'none';
  return [
    `Module: ${m.name} (${m.remarks || 'no description'})${m.more ? `; also: ${m.more}` : ''}`,
    `Kind: ${m.kind}; type: ${m.type}; Nucleus marks it ${c.shutterOnly ? 'shutter only' : c.cabinetOnly ? 'cabinet only' : 'carcass and shutters'}`,
    `Construction: ${c.construction || '(unnamed)'}; front combination: ${c.combo || '(none)'}; features: ${(m.features ?? []).join(', ') || 'none'}`,
    `Flags: ${flags}; skirting height: ${c.skirt ?? 'not set'}; legs: ${c.legs}`,
    `Sizes (mm): width ${m.size.w.join('-')}, height ${m.size.h.join('-')}, depth ${m.size.d.join('-')}. Read at W ${c.size.W}, H ${c.size.H}, D ${c.size.D}.`,
    `Carcass panels (${c.panels.length}):`, ...c.panels.map((p) => JSON.stringify(p)),
    `Fronts (${c.fronts.length}):`, ...c.fronts.map((f) => JSON.stringify(f)),
    c.skipped.length ? `Parts not evaluated: ${c.skipped.join('; ')}` : 'Every part evaluated.',
  ].join('\n');
}

// ---------- putting readings together ----------

const lo = (s) => String(s ?? '').toLowerCase().trim();
/** The carcass as read: the fields two modules' carcasses must share to be the same carcass. */
export const carcassSig = (r) => [r.sides, r.bottom, r.top, r.back, r.base, Math.round(r.board_mm), Math.round(r.back_mm), r.shelves, r.partitions, r.internal_drawers].join('|');
/** The fronts as read. */
export const frontSig = (r) => [r.fronts_fit, r.fronts.count, [...new Set(r.fronts.kinds)].sort().join('+')].join('|');
const overlaps = (a, b) => a[0] <= b[1] && b[0] <= a[1];
/** two modules can be the same size: their widths, heights and depths overlap */
const fits = (a, b) => overlaps(a.size.w, b.size.w) && overlaps(a.size.h, b.size.h) && overlaps(a.size.d, b.size.d);

/** Groups of modules that are one build: same kind, same carcass as read, the same number and kinds of fronts fitted
 *  the same way, and sizes that overlap in width, height and depth. `rows` are { m (module), r (reading) }. */
export function likeForLike(rows) {
  const by = new Map();
  for (const x of rows) {
    const k = [x.m.kind, carcassSig(x.r), frontSig(x.r)].join('#');
    by.set(k, [...(by.get(k) ?? []), x]);
  }
  const groups = [];
  for (const [key, xs] of by) {
    // split by size: chain modules whose widths and heights overlap
    const left = [...xs];
    while (left.length) {
      const g = [left.shift()];
      for (let i = 0; i < left.length; i++) if (g.some((y) => fits(y.m, left[i].m))) { g.push(...left.splice(i, 1)); i = -1; }
      if (g.length > 1) groups.push({ key, modules: g.map((y) => y.m.id), brands: [...new Set(g.map((y) => y.m.group))], names: [...new Set(g.map((y) => y.m.name))], summary: g[0].r.summary });
    }
  }
  return groups.sort((a, b) => b.modules.length - a.modules.length);
}

/** Families (PD's rule, 25 Nov 2026: same panels, sizes, depth and plinth): the same carcass as read (its panels, board,
 *  back and what it stands on), the same kind, and widths, heights and depths that overlap. Each family is one carcass module; the front sets under it are its front modules. */
export function families(rows) {
  const by = new Map();
  for (const x of rows) {
    if (x.r.role === 'fronts_only' || x.r.role === 'panel_or_filler') continue;
    const k = [x.m.kind, carcassSig(x.r)].join('#');
    by.set(k, [...(by.get(k) ?? []), x]);
  }
  const out = [];
  for (const [key, xs] of by) {
    const left = [...xs];
    while (left.length) {
      const g = [left.shift()];
      for (let i = 0; i < left.length; i++) if (g.some((y) => fits(y.m, left[i].m))) { g.push(...left.splice(i, 1)); i = -1; }
      const fronts = new Map();
      for (const y of g) { const f = y.r.fronts.count ? y.r.fronts.layout : 'no fronts (open)'; fronts.set(f, [...(fronts.get(f) ?? []), y.m.id]); }
      const span = (k) => [Math.min(...g.map((y) => y.m.size[k][0])), Math.max(...g.map((y) => y.m.size[k][1]))];
      out.push({ key, kind: g[0].m.kind, carcass: carcassWords(g[0].r), modules: g.map((y) => y.m.id), brands: [...new Set(g.map((y) => y.m.group))], w: span('w'), h: span('h'), d: span('d'),
        fronts: [...fronts].map(([layout, ids]) => ({ layout, modules: ids })).sort((a, b) => b.modules.length - a.modules.length) });
    }
  }
  return out.sort((a, b) => b.modules.length - a.modules.length || b.fronts.length - a.fronts.length);
}
const w = (s) => String(s).replace(/_/g, ' ');
export const carcassWords = (r) => `sides ${w(r.sides)}, bottom ${w(r.bottom)}, top ${w(r.top)}, back ${w(r.back)} (${r.back_mm} mm), on ${w(r.base)}, ${r.board_mm} mm board${r.shelves ? `, ${r.shelves} shelves` : ''}${r.partitions ? `, ${r.partitions} partitions` : ''}${r.internal_drawers ? `, ${r.internal_drawers} drawer boxes` : ''}`;

/** The principles register: each topic's choices counted by kind and brand, and a conflict wherever one kind of
 *  module is built more than one way; then the free principles and anomalies, counted. */
const CARCASS = new Set(['sides', 'bottom', 'top', 'back', 'base', 'board_mm', 'back_mm', 'shelves', 'partitions', 'internal_drawers']);
export const isCarcass = (r) => r.role !== 'panel_or_filler' && r.role !== 'fronts_only';
export function principles(rows, merged = null) {
  const topics = [];
  for (const [k, t] of [...Object.entries(TOPICS), ...Object.entries(NUM).map(([k, label]) => [k, { label }])]) {
    const kinds = new Map();
    for (const x of rows) {
      // a filler, a panel or a set of fronts has no carcass to be built one way or another
      if (CARCASS.has(k) && !isCarcass(x.r)) continue;
      const v = String(x.r[k]);
      const kind = kinds.get(x.m.kind) ?? new Map();
      const e = kind.get(v) ?? { value: v, HomeLane: 0, DesignCafe: 0, Other: 0, modules: [] };
      e[x.m.group]++; e.modules.push(x.m.id); kind.set(v, e); kinds.set(x.m.kind, kind);
    }
    const byKind = [...kinds].map(([kind, vs]) => ({ kind, values: [...vs.values()].sort((a, b) => b.modules.length - a.modules.length), conflict: vs.size > 1 }));
    topics.push({ topic: k, label: t.label, byKind, conflicts: byKind.filter((x) => x.conflict).length });
  }
  // each free sentence counted, then folded into its merged statement where Claude has merged them (npm run merge)
  const free = (f) => {
    const c = new Map(), map = merged?.[f]?.of ?? {};
    for (const x of rows) for (const s of x.r[f] ?? []) {
      const m = map[lo(s)];
      const text = m === undefined ? s : merged[f].statements[m];
      const e = c.get(lo(text)) ?? { text, modules: [], said: new Set() };
      if (!e.modules.includes(x.m.id)) e.modules.push(x.m.id);
      e.said.add(s); c.set(lo(text), e);
    }
    return [...c.values()].map((e) => ({ text: e.text, modules: e.modules, said: [...e.said] })).sort((a, b) => b.modules.length - a.modules.length);
  };
  return { topics, principles: free('principles'), anomalies: free('anomalies'), merged: !!merged };
}
