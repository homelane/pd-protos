// Atom Simple: structures and the universe of facades each can take (PD, 2 Dec 2026: "for the new structure ... pick and
// have a list of structures. And against each structure, I wanted to showcase the different facades which are possible.
// This can include draws, shutters, and shutters with laminates, or other options like aluminium with tinted glass, frosted
// glass, plain glass, then the membrane, PU ... For each structure selected, you need to showcase the universe of facades
// or fronts that are possible").
//   The structures   picked by Project Atom's own module kit (Catalogue Consolidation Alterego/src/kit.mjs), on what homes
//                    chose rather than cost: per room set, the structures whose cabinets carry 99% of the pieces on last
//                    year's R2P quotes, or that 1% or more of either brand's homes in that room chose
//   Its facades      every live cabinet module in Nucleus on that structure, both brands: each set of fronts it carries
//                    (shutters, drawer fronts, glass and aluminium, lift up and flap down, jaali, open), how it opens
//                    (handle, G-profile, Gola, push to open), the finishes Nucleus allows on it (cabinetfinishtypes and
//                    cabinetfinishseriestypes: laminate, acrylic, membrane, PU, veneer, prelam, aluminium frames) and, on
//                    glass and aluminium fronts, the glasses (glassfamilies, glassfinishtypeseries: clear, frosted, tinted,
//                    fluted, lacquered, mirror, fabric, cane)
//   Their use        last year's pieces and homes for each set of fronts, and the finishes homes chose on it
// Reads SKU Creator V2's staged Nucleus dump read-only: names, flags and links only, never a rate, cost or margin column.
import fs from 'node:fs';
import { createRequire } from 'node:module';

const BRANDS = ['HL', 'DC'];
const brandOf = (b) => (b === 'HL' ? 'HL' : 'DC'); // QP is DesignCafe's sub-brand

// ---------- the finish families a front can take, from Nucleus's finish type names (its display name first)
export const FAMILIES = ['Laminate', 'Acrylic', 'Membrane', 'PU', 'Veneer', 'Prelam', 'Aluminium frame', 'Floor to ceiling', 'Jaali', 'Mirror'];
export function familyOfType(name) {
  const n = String(name ?? '');
  if (/membrane|teerth/i.test(n)) return 'Membrane';
  if (/acrylic/i.test(n)) return 'Acrylic';
  if (/\bPU\b|^PU|PU[- ]/i.test(n)) return 'PU';
  if (/veneer/i.test(n)) return 'Veneer';
  if (/floor to ceiling/i.test(n)) return 'Floor to ceiling';
  if (/alumin/i.test(n)) return 'Aluminium frame';
  if (/prelam|plpb|pl mfc|melamine/i.test(n)) return 'Prelam';
  if (/jaali/i.test(n)) return 'Jaali';
  if (/mirror/i.test(n)) return 'Mirror';
  if (/laminate|junior/i.test(n)) return 'Laminate';
  return null;
}
// ---------- glass, by what it looks like
export const GLASS_KINDS = ['Clear', 'Frosted', 'Tinted', 'Fluted', 'Lacquered', 'Mirror', 'Fabric', 'Cane', 'Other glass'];
export function glassKind(name, type = '') {
  const n = `${name} ${type}`;
  if (/mirror/i.test(n)) return 'Mirror';
  if (/fluted/i.test(n)) return 'Fluted';
  if (/tinted/i.test(n)) return 'Tinted';
  if (/frost/i.test(n)) return 'Frosted';
  if (/fabric|weave|glassloom/i.test(n)) return 'Fabric';
  if (/cane|web/i.test(n)) return 'Cane';
  if (/lacquer/i.test(n)) return 'Lacquered';
  if (/clear|^glass$/i.test(n.trim()) || /clear/i.test(n)) return 'Clear';
  return 'Other glass';
}
// ---------- what a finish homes chose last year is, from Atom's Utilisation names (its list and group)
export function chosenFamily(it) {
  const g = String(it.sub ?? '').split(' · ')[0];
  if (it.cat === 'laminates') return /^(Decorative laminate|dec)$/.test(g) ? 'Laminate' : /^(Prelam colour|pre)$/.test(g) ? 'Prelam' : null; // carcass and liner laminates are inside the box
  if (it.cat === 'fronts') return /^(Acrylic|acr)$/.test(g) ? 'Acrylic' : /^(Membrane|mem)$/.test(g) ? 'Membrane' : /^(PU|pu)$/.test(g) ? 'PU' : /^(Floor to ceiling|ftc)$/.test(g) ? 'Floor to ceiling' : 'Other front finish';
  if (it.cat === 'glass') { if (/\bleg\b|plinth|\d+ mm$|shelf/i.test(`${it.name} ${it.sub ?? ''}`)) return null; return `Glass: ${glassKind(it.name, it.sub ?? '')}`; }
  return null;
}

// ---------- a front, in words and by kind, from Nucleus's shutter types
const KIND_ORDER = ['Shutters', 'Drawers', 'Shutters and drawers', 'Glass shutters', 'Aluminium frame with glass', 'Lift up and flap down', 'Sliding shutters', 'Jaali', 'Open, no front', 'Panels and fillers'];
export { KIND_ORDER };
function partOf(code, st) {
  const c = String(code).replace(/^(\d+) x /, ''), n = Number((String(code).match(/^(\d+) x /) ?? [])[1] ?? 1), t = st.get(c) ?? { name: c };
  const nm = t.name ?? c, f = (k) => !!t[k];
  const kind = f('IsDF') || /drawer|facia|fascia/i.test(nm) ? 'drawer'
    : f('IsAluminium') || /\balu\b|alumin|alu profile/i.test(nm) ? 'alu'
    : /mirror/i.test(nm) ? 'mirror'
    : f('IsGlass') || /glass|infill-glass/i.test(nm) ? 'glass'
    : f('IsJaali') || /jaali/i.test(nm) ? 'jaali'
    : /lift up|flap down|bifold/i.test(nm) ? 'lift'
    : /sliding/i.test(nm) ? 'sliding'
    : /^(NS|OS)$/.test(c) || /no shutter|open shelf/i.test(nm) ? 'open'
    : /^(PL|FL|EP|SMFL|GPRSMFL|AFL|WP|TBP|PBP|CNC)$/.test(c) || /panel|filler/i.test(nm) ? 'panel'
    : 'shutter';
  const opening = /gprofile/i.test(nm) || /^GPR/.test(c) ? 'G-profile, handleless' : /^gola/i.test(nm) || /gola/i.test(nm) ? 'Gola, handleless' : f('IsPTO') || /push to open/i.test(nm) ? 'Push to open' : null;
  const frame = /wooden frame/i.test(nm) ? 'Wooden frame' : /alu profile/i.test(nm) ? 'Aluminium profile' : /classic/i.test(nm) ? 'Classic' : null;
  return { n, code: c, name: nm, kind, opening, frame, lift: /lift up|flap down|bifold/i.test(nm) };
}
function layoutOf(codes, st) {
  const parts = codes.map((c) => partOf(c, st)), ks = new Set(parts.map((p) => p.kind));
  const shutterish = [...ks].some((k) => ['shutter', 'glass', 'alu', 'lift', 'sliding', 'jaali', 'mirror'].includes(k));
  const kind = !parts.length ? 'Open, no front'
    : ks.has('drawer') && !shutterish ? 'Drawers'
    : ks.has('drawer') ? 'Shutters and drawers'
    : ks.has('alu') ? 'Aluminium frame with glass'
    : ks.has('glass') || ks.has('mirror') ? 'Glass shutters'
    : parts.some((p) => p.lift) ? 'Lift up and flap down'
    : ks.has('sliding') ? 'Sliding shutters'
    : ks.has('jaali') ? 'Jaali'
    : ks.size === 1 && ks.has('open') ? 'Open, no front'
    : [...ks].every((k) => k === 'panel' || k === 'open') ? 'Panels and fillers'
    : 'Shutters';
  const opening = parts.find((p) => p.opening)?.opening ?? 'Handle';
  const frame = parts.find((p) => p.frame)?.frame ?? null;
  const label = parts.length ? parts.map((p) => `${p.n > 1 ? `${p.n} x ` : ''}${p.name}`).join(' + ') : 'Open, no front';
  return { kind, opening, frame, label, glassy: ks.has('alu') || ks.has('glass') || ks.has('mirror') };
}

/** every picked structure with the universe of fronts Nucleus allows on it, and last year's use */
export function buildFacades({ stage, kitRun, records, used, drawn }) {
  if (!fs.existsSync(stage)) return null;
  const { DatabaseSync } = createRequire(import.meta.url)('node:sqlite');
  const db = new DatabaseSync(stage, { readOnly: true });
  const q = (sql) => db.prepare(sql).all();
  const st = new Map(q('select Code, Name, IsDF, IsGlass, IsAluminium, IsJaali, IsPTO, IsGProfile, HasMirror from shuttertypes').filter((r) => r.Code).map((r) => [String(r.Code).trim(), { name: String(r.Name ?? r.Code).trim(), IsDF: r.IsDF === 1, IsGlass: r.IsGlass === 1, IsAluminium: r.IsAluminium === 1, IsJaali: r.IsJaali === 1, IsPTO: r.IsPTO === 1 }]));
  // finish types a front can take (enabled, shutter, aluminium or jaali: never the carcass or skirting ones) and their family
  const ft = new Map(q('select FTID, Name, DisplayName, Types, IsEnabled from finishtypes').filter((r) => r.IsEnabled === 1 && !/^(Cabinet|Skirting)$/i.test(String(r.Types ?? ''))).map((r) => { const name = String(r.DisplayName || r.Name).trim(); return [Number(r.FTID), { name, fam: familyOfType(name) ?? familyOfType(r.Name) }]; }));
  const series = new Map(q('select FTSID, FTID, IsEnabled from finishtypeseries').filter((r) => r.IsEnabled === 1).map((r) => [Number(r.FTSID), Number(r.FTID)]));
  const glass = new Map(q('select GId, Name, Type, IsShutter, IsEnabled from glasses').filter((r) => r.IsEnabled === 1 && r.IsShutter === 1).map((r) => [Number(r.GId), { name: String(r.Name).trim(), type: String(r.Type ?? '').trim(), kind: glassKind(r.Name, r.Type) }]));
  const multi = (sql) => { const m = new Map(); for (const r of q(sql)) { const k = Number(r.a); if (!m.has(k)) m.set(k, new Set()); m.get(k).add(Number(r.b)); } return m; };
  const modFt = multi('select CSubTID a, FTID b from cabinetfinishtypes'), modSeries = multi('select CSubTID a, FTSID b from cabinetfinishseriestypes');
  const glassByFt = multi('select ftid a, gid b from glassfamilies'), glassBySeries = multi('select FTSID a, GId b from glassfinishtypeseries');
  db.close();

  // the picked structures: kept by the kit in any room set, with why (inside the line, or by breadth) and where
  const picked = new Map();
  for (const [set, types] of Object.entries(kitRun.partRows)) for (const p of types.structure) {
    if (!kitRun.kept.structure.has(p.key) || p.status === 'out') continue;
    const x = picked.get(p.key) ?? { s: p.key, label: p.label, sets: {}, why: p.status };
    x.sets[set] = p.status; if (p.status === 'line') x.why = 'line'; picked.set(p.key, x);
  }
  const glassSets = [], glassIdx = new Map();
  const glassSetOf = (ids) => {
    const byKind = {}; for (const id of ids) { const g = glass.get(id); if (g) (byKind[g.kind] ??= new Set()).add(g.name); }
    const v = Object.fromEntries(GLASS_KINDS.filter((k) => byKind[k]).map((k) => [k, [...byKind[k]].sort()]));
    if (!Object.keys(v).length) return null;
    const key = JSON.stringify(v); if (!glassIdx.has(key)) { glassIdx.set(key, glassSets.length); glassSets.push(v); }
    return glassIdx.get(key);
  };
  const live = [...records.values()].filter((m) => m.live && m.carcass && picked.has(m.sig));
  const bySig = new Map(); for (const m of live) { if (!bySig.has(m.sig)) bySig.set(m.sig, []); bySig.get(m.sig).push(m); }
  const usedOf = (id) => used.get(id) ?? null, items = new Set();
  const span = (ms, k) => { const xs = ms.map((m) => m.size?.[k]).filter(Boolean); return xs.length ? [Math.min(...xs.map((x) => x[0])), Math.max(...xs.map((x) => x[1]))] : null; };
  const tally = (ms) => { const pieces = { HL: 0, DC: 0 }, homes = { HL: new Set(), DC: new Set() }; for (const m of ms) { const u = usedOf(m.id); if (!u) continue; pieces[u.br] += u.pieces; for (const h of u.homes) homes[u.br].add(h); } return { pieces, homes: { HL: homes.HL.size, DC: homes.DC.size } }; };
  const lead = (ms) => [...ms].sort((a, b) => (drawn.has(b.id) - drawn.has(a.id)) || ((usedOf(b.id)?.pieces ?? 0) - (usedOf(a.id)?.pieces ?? 0)) || a.id - b.id)[0]?.id ?? null;

  const structures = [];
  for (const [sig, P] of picked) {
    const ms = bySig.get(sig) ?? []; if (!ms.length) continue;
    const g = new Map();
    for (const m of ms) { const codes = [...(m.frontSet ?? [])].sort(), k = codes.join(' + ') || 'open'; if (!g.has(k)) g.set(k, { key: k, codes, mods: [] }); g.get(k).mods.push(m); }
    const fronts = [...g.values()].map((x) => {
      const L = layoutOf(x.codes, st), fin = {}, gl = new Set(), chosen = {};
      for (const m of x.mods) {
        const b = brandOf(m.brand), fts = [...(modFt.get(m.id) ?? [])].filter((id) => ft.has(id));
        for (const id of fts) { const f = ft.get(id); if (!f.fam) continue; const e = (fin[f.fam] ??= { brands: new Set(), types: new Set(), series: new Set() }); e.brands.add(b); e.types.add(f.name); }
        for (const sid of modSeries.get(m.id) ?? []) { const fid = series.get(sid); const f = fid != null ? ft.get(fid) : null; if (f?.fam && fin[f.fam]) fin[f.fam].series.add(sid); }
        if (L.glassy) { for (const id of fts) for (const gid of glassByFt.get(id) ?? []) gl.add(gid); for (const sid of modSeries.get(m.id) ?? []) for (const gid of glassBySeries.get(sid) ?? []) gl.add(gid); }
        const u = usedOf(m.id); if (u) for (const [it, n] of u.carries) { const fam = chosenFamily(it); if (!fam) continue; const c = (chosen[fam] ??= new Map()); c.set(it, (c.get(it) ?? 0) + n); }
      }
      const t = tally(x.mods);
      const chosenOut = Object.fromEntries(Object.entries(chosen).map(([fam, m]) => { const all = [...m.entries()].sort((a, b) => b[1] - a[1]); for (const [it] of all.slice(0, 8)) items.add(it); return [fam, { pieces: all.reduce((a, e) => a + e[1], 0), top: all.slice(0, 8).map(([it, n]) => [it.key, n]) }]; }).sort((a, b) => b[1].pieces - a[1].pieces));
      return { key: x.key, codes: x.codes, ...L, brands: BRANDS.filter((b) => x.mods.some((m) => brandOf(m.brand) === b)), modules: x.mods.map((m) => m.id).sort((a, b) => (usedOf(b)?.pieces ?? 0) - (usedOf(a)?.pieces ?? 0)), lead: lead(x.mods),
        finishes: Object.fromEntries(FAMILIES.filter((f) => fin[f]).map((f) => [f, { brands: BRANDS.filter((b) => fin[f].brands.has(b)), types: [...fin[f].types].sort(), series: fin[f].series.size }])),
        glass: L.glassy ? glassSetOf(gl) : null, ...t, chosen: chosenOut };
    }).sort((a, b) => KIND_ORDER.indexOf(a.kind) - KIND_ORDER.indexOf(b.kind) || (b.pieces.HL + b.pieces.DC) - (a.pieces.HL + a.pieces.DC) || a.label.localeCompare(b.label));
    const t = tally(ms), r0 = ms[0];
    structures.push({ s: sig, label: P.label, why: P.why, sets: P.sets, set: Object.keys(P.sets)[0], group: r0.group ?? r0.kind ?? null, sizes: { w: span(ms, 'w'), h: span(ms, 'h'), d: span(ms, 'd') }, modules: ms.length, lead: lead(ms), ...t, fronts,
      kinds: Object.fromEntries(KIND_ORDER.map((k) => [k, fronts.filter((f) => f.kind === k).length]).filter(([, n]) => n)),
      families: FAMILIES.filter((f) => fronts.some((x) => x.finishes[f])) });
  }
  structures.sort((a, b) => (b.pieces.HL + b.pieces.DC) - (a.pieces.HL + a.pieces.DC));
  return { rule: "Atom's module kit on last year's R2P pieces: per room set, the structures whose cabinets carry 99% of the pieces, or that 1% or more of either brand's homes in that room chose; each with every live Nucleus module on it, both brands", lines: kitRun.settings, structures, glassSets, items };
}
