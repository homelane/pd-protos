// Atom Simple: the build (npm run build). Last year's R2P utilisation, HomeLane and DesignCafe apart, from Project Atom's
// quote store, read-only: every home that reached R2P in the 12 months to 28 Nov 2026, on its R2P quote, its modules and
// its materials. Projects and quantities only: no rupee value is read into the output (no selling price, cost, order value
// or discount). Writes .data/utilisation.json in this folder; the server only reads that.
// Reads, never writes (Catalogue Consolidation Alterego, Atom):
//   src/quotes.mjs, r2p.mjs, consumption.mjs, year.mjs, kit.mjs   Atom's own readers, imported as they are
//   .data/quotes/                                                  the quote store (homes, modules, elements, facts)
//   .data/modules-{kitchen,wardrobes,other}.json                   each module's code, group, box, fronts, inner set
//   .data/inputs.json, consumption.json, modules-use/r2p-keys.json each quote line's material and its name
// and, through Atom's readers, the Nucleus sizes and shutter names in SKU Creator V2's staged dump (read-only), and which
// modules Module Analytics drew in 3D (its .data/deconstruct file names).
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { keysOf, labelsOf, NO_INTERNALS, kindOf, sideOf } from './split.mjs';
import { buildFacades } from './facades.mjs';

const ROOT = path.resolve(import.meta.dirname, '..');
export const ATOM = process.env.ATOM_DIR ?? path.resolve(ROOT, '../Catalogue Consolidation Alterego');
export const MA_PARTS = process.env.MA_PARTS ?? path.resolve(ROOT, '../Module Analytics Alterego/.data/deconstruct');
export const OUT = process.env.SIMPLE_DATA ?? path.join(ROOT, '.data', 'utilisation.json');
export const BRANDS = ['HL', 'DC'];
export const SPACE_NAMES = ['Kitchen', 'Living', 'Bedroom', 'Bathroom'];

const cityNorm = (c) => { const x = String(c ?? '').trim(); if (!x) return 'Not recorded'; const t = x.toLowerCase(); return t === 'delhi' || t === 'new delhi' ? 'Delhi' : t === 'bangalore' ? 'Bengaluru' : x.replace(/\b\w/g, (m) => m.toUpperCase()); };
const bhkNorm = (b) => { const x = String(b ?? '').trim(); return /^\d(\.5)? BHK$/.test(x) || x === 'Villa' || x === '> 5 BHK' ? x : 'Not recorded'; };
const pct = (s, p) => s[Math.min(s.length - 1, Math.max(0, Math.floor(p * (s.length - 1))))];
const spread = (xs) => { const s = xs.filter(Number.isFinite).sort((a, b) => a - b); return s.length ? { n: s.length, min: s[0], median: pct(s, 0.5), p90: pct(s, 0.9), max: s.at(-1) } : null; };
const r1 = (x) => Math.round(x * 10) / 10;
const top = (o) => Object.entries(o).sort((a, b) => b[1] - a[1]);

export async function build() {
  const imp = (f) => import(pathToFileURL(path.join(ATOM, 'src', f)).href);
  const [Q, R, C, Y, K] = await Promise.all([imp('quotes.mjs'), imp('r2p.mjs'), imp('consumption.mjs'), imp('year.mjs'), imp('kit.mjs')]);
  if (!Q.hasQuotes()) throw new Error(`no quote store in ${path.join(ATOM, '.data/quotes')} (Atom: scripts/quotes-store.sql, then scripts/quotes-save.mjs)`);
  const readA = (f, d) => { try { return JSON.parse(fs.readFileSync(path.join(ATOM, '.data', f), 'utf8')); } catch (e) { if (d !== undefined) return d; throw e; } };
  const meta = Q.quotesMeta(), H = Q.homes(), I = Q.instances(), E = Q.homeElements(), KEYS = Q.keys(), NAMES = Q.modules();
  const facts = Y.readFacts(), SPACE = Object.fromEntries(Y.SPACES), sizes = Y.listedSizes(), shutters = K.shutterNames();

  // ---------- homes
  const home = new Map();
  for (const h of H) { const f = facts.get(`${h.br}|${h.id}`) ?? []; home.set(h.hid, { br: h.br, city: cityNorm(f[5]), bhk: bhkNorm(f[7]), modules: 0, spaces: new Set() }); }

  // ---------- the modules' records in Atom (code, group, box, fronts, inner set), and which Module Analytics drew in 3D
  const info = new Map();
  for (const set of ['kitchen', 'wardrobes', 'other']) for (const m of readA(`modules-${set}.json`).modules) info.set(m.id, { code: m.code, name: m.name, group: m.group ?? null, kind: m.kind ?? null, set, live: m.live !== false, carcass: !!m.carcass, sig: m.sig ?? null, boxDesc: m.boxDesc ?? null, frontSet: m.frontSet ?? [], innerSet: m.innerSet ?? [], brand: m.brand ?? null, size: m.size ?? null });
  const drawn = new Set(fs.existsSync(MA_PARTS) ? fs.readdirSync(MA_PARTS).filter((f) => /^\d+\.json$/.test(f)).map((f) => Number(f.slice(0, -5))) : []);

  // ---------- the materials: each quote line key named as Atom's Utilisation names it
  const inputs = readA('inputs.json'), U = readA('consumption.json', null);
  const idx = R.keyIndex(inputs, null), rk = new Map(readA('modules-use/r2p-keys.json', { keys: [] }).keys.map((k) => [`${k.br}|${k.mk}`, k]));
  const rowOf = new Map(); for (const c of R.CATS) for (const r of U?.rows?.[c.id] ?? []) rowOf.set(r.key, r);
  const CATS = R.CATS.filter((c) => !c.service);
  const itemOfKid = new Array(KEYS.length + 1), items = new Map();
  const ib = () => ({ homes: 0, last: -1, units: {}, kids: 0, spaces: {}, mods: new Map() });
  for (const k of KEYS) {
    const r = rk.get(`${k.br}|${k.mk}`) ?? { br: k.br, cls: k.cls, mk: k.mk, nn: null, u: null };
    const m = idx.get(k.mk) ?? null, cat = R.catOf(r, m);
    if (cat === 'services') continue; // installation and processing: a service, not a material
    const id = m ? m.item : `${cat}|${k.mk}`;
    let it = items.get(id);
    if (!it) { const row = rowOf.get(id); it = { key: id, cat, name: row?.name ?? m?.name ?? r.nn ?? k.mk.replace(/^[a-z]+:/, ''), sub: row?.sub ?? null, pic: row?.pic ?? null, hex: row?.hex ?? null, b: { HL: ib(), DC: ib() } }; items.set(id, it); }
    itemOfKid[k.kid] = { it, unit: C.unitOf(cat, r.u) };
  }
  // each home counted once per item, per category and per kind of hardware; quantities in each item's own unit
  const catHomes = { HL: {}, DC: {} }, kindHomes = { HL: {}, DC: {} };
  for (let i = 0; i < E.n; i++) {
    const hid = E.hid[i], x = itemOfKid[E.kid[i]]; if (!x) continue;
    const h = home.get(hid), b = x.it.b[h.br];
    if (b.last !== hid) { b.last = hid; b.homes++; }
    const u = x.unit ?? '-'; b.units[u] = (b.units[u] ?? 0) + E.qty[i];
    (catHomes[h.br][x.it.cat] ??= new Set()).add(hid);
    if (x.it.cat === 'hardware') (kindHomes[h.br][kindOf(x.it.sub)] ??= new Set()).add(hid);
  }

  // ---------- every module in every home, by brand and space; listed size or made to measure; what each carries
  const mods = new Map(), space = { HL: {}, DC: {} }, sizeBy = { HL: { space: {}, cat: {}, offDim: { w: 0, d: 0, h: 0 } }, DC: { space: {}, cat: {}, offDim: { w: 0, d: 0, h: 0 } } };
  const sp0 = () => ({ pieces: 0, homes: new Set(), mods: new Set(), std: 0, range: 0, nonstd: 0, unlisted: 0, part: 0, subs: {} });
  const tally = (o, k) => (o[k] ??= { std: 0, range: 0, nonstd: 0, unlisted: 0, part: 0 });
  for (let i = 0; i < I.n; i++) {
    const hid = I.hid[i], h = home.get(hid), br = h.br, id = I.module[i], sName = SPACE[I.roomType[i]] ?? 'Other', cat = Y.catNorm(I.category[i]), sub = Y.subNorm(I.subcategory[i]);
    h.modules++; h.spaces.add(sName);
    const mk = `${br}|${id}`; let m = mods.get(mk);
    if (!m) {
      const inf = info.get(id), n = NAMES.get(id);
      m = { id, br, inf, code: inf?.code ?? n?.name ?? String(id), name: n?.description || inf?.name || n?.name || '', pieces: 0, homes: new Set(), spaces: {}, subs: {}, cats: {}, dims: new Map(), std: 0, range: 0, nonstd: 0, unlisted: 0, cut: 0, carries: new Map() };
      mods.set(mk, m);
    }
    m.pieces++; m.homes.add(hid); m.spaces[sName] = (m.spaces[sName] ?? 0) + 1; m.subs[sub] = (m.subs[sub] ?? 0) + 1; m.cats[cat] = (m.cats[cat] ?? 0) + 1;
    // a part with no box (a loft frame, filler, skirting, end panel, countertop) is cut to the site; a cabinet is at a size
    // Nucleus lists for it, made to measure inside the span its listed sizes cover, or outside that span (as Atom's year)
    const L = sizes?.get(id), qw = Math.round(I.w[i]), qd = Math.round(I.d[i]), qh = Math.round(I.h[i]);
    const isPart = m.inf ? !m.inf.carcass : false;
    const out = L ? { w: qw < L.wlo || qw > L.whi, d: qd < L.dlo || qd > L.dhi, h: qh < L.hlo || qh > L.hhi } : null;
    const kind = isPart ? 'part' : !L ? 'unlisted' : L.all.has(`${qw}x${qd}x${qh}`) ? 'std' : !out.w && !out.d && !out.h ? 'range' : 'nonstd';
    m[kind === 'part' ? 'cut' : kind]++;
    const dd = m.dims.get(I.dimension[i]) ?? { n: 0, kind }; dd.n++; m.dims.set(I.dimension[i], dd);
    const Z = sizeBy[br];
    if (kind === 'nonstd') { if (out.w) Z.offDim.w++; if (out.d) Z.offDim.d++; if (out.h) Z.offDim.h++; }
    tally(Z.space, sName)[kind]++; tally(Z.cat, cat)[kind]++;
    const S = (space[br][sName] ??= sp0()); S.pieces++; S[kind]++; S.mods.add(id); S.homes.add(hid);
    const sb = (S.subs[sub] ??= { pieces: 0, homes: new Set(), std: 0, mods: new Map() }); sb.pieces++; if (kind === 'std') sb.std++; sb.homes.add(hid); sb.mods.set(id, (sb.mods.get(id) ?? 0) + 1);
    for (const kid of I.kids[i]) {
      const x = itemOfKid[kid]; if (!x) continue;
      const b = x.it.b[br]; b.kids++;
      const s = (b.spaces[sName] ??= { pieces: 0, homes: new Set() }); s.pieces++; s.homes.add(hid);
      b.mods.set(id, (b.mods.get(id) ?? 0) + 1); m.carries.set(x.it, (m.carries.get(x.it) ?? 0) + 1);
    }
  }

  const out = { made: new Date().toISOString(), rule: meta.rule, quotes: meta.made, nucleusSizes: !!sizes, brands: {}, items: {} };
  const usedItems = new Set();
  for (const br of BRANDS) {
    const hs = [...home.values()].filter((h) => h.br === br);
    const isPart = (id) => { const x = mods.get(`${br}|${id}`); return x?.inf ? !x.inf.carcass : false; };
    // ---------- modules
    const modules = [...mods.values()].filter((m) => m.br === br).map((m) => {
      const dims = [...m.dims.entries()].sort((a, b) => b[1].n - a[1].n), L = sizes?.get(m.id), inf = m.inf;
      const carries = {}; for (const [it, n] of [...m.carries.entries()].sort((a, b) => b[1] - a[1])) { const c = (carries[it.cat] ??= []); if (c.length < 6) { c.push([it.key, n]); usedItems.add(it); } }
      const k = inf && inf.carcass ? keysOf(inf, shutters) : null, lb = inf && inf.carcass ? labelsOf(inf, shutters) : null;
      return { id: m.id, code: m.code, name: m.name, group: inf?.group ?? null, kind: inf?.kind ?? null, set: inf?.set ?? null, live: inf ? inf.live : null, part: inf ? !inf.carcass : null,
        cat: top(m.cats)[0]?.[0] ?? null, sub: top(m.subs)[0]?.[0] ?? null, subs: top(m.subs).slice(0, 4), pieces: m.pieces, homes: m.homes.size, spaces: m.spaces,
        std: m.std, range: m.range, nonstd: m.nonstd, unlisted: m.unlisted, cut: m.cut, listed: L?.all.size ?? 0, span: L ? ['w', 'd', 'h'].map((x) => [L[`${x}lo`], L[`${x}hi`]]) : null,
        sizes: dims.length, dims: dims.slice(0, 12).map(([d, x]) => [d, x.n, x.kind]), has3d: drawn.has(m.id), carries,
        ...(k ? { sf: k.sf, s: k.s, in: k.in, labels: lb } : {}) };
    }).sort((a, b) => b.pieces - a.pieces);

    // ---------- spaces
    const spaces = [...SPACE_NAMES, 'Other'].filter((s) => space[br][s]).map((s) => {
      const S = space[br][s];
      return { space: s, pieces: S.pieces, homes: S.homes.size, modules: S.mods.size, std: S.std, range: S.range, nonstd: S.nonstd, unlisted: S.unlisted, part: S.part,
        subs: Object.entries(S.subs).map(([sub, x]) => {
          const all = [...x.mods.entries()].sort((a, b) => b[1] - a[1]), cabs = all.filter(([id]) => !isPart(id)), parts = all.filter(([id]) => isPart(id));
          return { sub, pieces: x.pieces, homes: x.homes.size, std: x.std, modules: x.mods.size, cabinets: cabs.length, cabPieces: cabs.reduce((a, e) => a + e[1], 0), partPieces: parts.reduce((a, e) => a + e[1], 0), top: cabs.slice(0, 14), parts: parts.slice(0, 8) };
        }).sort((a, b) => b.cabPieces - a.cabPieces || b.pieces - a.pieces) };
    });

    // ---------- the homes
    const cities = {}, bhk = {}; for (const h of hs) { cities[h.city] = (cities[h.city] ?? 0) + 1; bhk[h.bhk] = (bhk[h.bhk] ?? 0) + 1; }
    const overview = { homes: hs.length, modulesPerHome: spread(hs.map((h) => h.modules)), spacesInHomes: Object.fromEntries([...SPACE_NAMES, 'Other'].map((s) => [s, hs.filter((h) => h.spaces.has(s)).length])),
      cities: top(cities).map(([city, n]) => ({ city, homes: n })), bhk: top(bhk).map(([b, n]) => ({ bhk: b, homes: n })) };

    // ---------- the materials (only what this brand's homes used)
    const materials = [...items.values()].filter((it) => it.b[br].homes > 0).map((it) => {
      const b = it.b[br], us = top(Object.fromEntries(Object.entries(b.units)));
      const all = [...b.mods.entries()].sort((a, c) => c[1] - a[1]);
      usedItems.add(it);
      return { key: it.key, cat: it.cat, unit: us[0]?.[0] === '-' ? null : us[0]?.[0] ?? null, qty: r1(us[0]?.[1] ?? 0), mixed: us.length > 1 || undefined, homes: b.homes, onModules: b.kids,
        spaces: Object.fromEntries(Object.entries(b.spaces).map(([s, x]) => [s, { pieces: x.pieces, homes: x.homes.size }])), mods: all.filter(([id]) => !isPart(id)).slice(0, 12), partMods: all.filter(([id]) => isPart(id)).slice(0, 8) };
    }).sort((a, b) => b.homes - a.homes || b.qty - a.qty);
    const cats = CATS.map((c) => { const xs = materials.filter((x) => x.cat === c.id); return { id: c.id, label: c.label, unit: c.unit, items: xs.length, homes: catHomes[br][c.id]?.size ?? 0, tracked: xs.some((x) => x.onModules > 0) }; });

    // ---------- the hardware by kind: fittings inside the box, fittings of the box and fronts, the rest
    const kinds = {};
    for (const x of materials.filter((y) => y.cat === 'hardware')) { const it = items.get(x.key), kd = kindOf(it.sub), k = (kinds[kd] ??= { kind: kd, side: sideOf(kd), items: 0, homes: kindHomes[br][kd]?.size ?? 0, top: [] }); k.items++; if (k.top.length < 8) k.top.push(x.key); }
    const fittings = Object.values(kinds).sort((a, b) => b.homes - a.homes);

    // ---------- structure and facade, and internals: groups of this brand's cabinets homes chose
    const cabs = modules.filter((m) => m.part === false && m.sf), homesOf = new Map([...mods.values()].filter((m) => m.br === br).map((m) => [m.id, m.homes]));
    const union = (ids) => { const s = new Set(); for (const id of ids) for (const h of homesOf.get(id) ?? []) s.add(h); return s.size; };
    const group = (key, kind) => {
      const g = new Map();
      for (const m of cabs) { const k = m[key]; const x = g.get(k) ?? { key: k, mods: [], pieces: 0, sets: {} }; x.mods.push(m); x.pieces += m.pieces; x.sets[m.set] = (x.sets[m.set] ?? 0) + m.pieces; g.set(k, x); }
      return [...g.values()].map((x) => {
        const lead = x.mods.find((m) => m.has3d) ?? x.mods[0], lb = lead.labels;
        const row = { key: x.key, set: top(x.sets)[0][0], pieces: x.pieces, homes: union(x.mods.map((m) => m.id)), modules: x.mods.map((m) => m.id), lead: lead.id };
        if (kind === 'sf') { const inner = {}; for (const m of x.mods) inner[m.in] = (inner[m.in] ?? 0) + m.pieces; return { ...row, s: lead.s, structure: lb.structure, facade: lb.facade, internals: top(inner).slice(0, 6) }; }
        const st = new Set(x.mods.map((m) => m.s)); return { ...row, label: lb.internals, structures: st.size };
      }).sort((a, b) => b.pieces - a.pieces);
    };
    const sf = group('sf', 'sf'), inAll = group('in', 'in'), internals = inAll.filter((g) => g.key !== NO_INTERNALS);
    // cabinets with nothing inside, per room set (and every set together)
    const none = {}; for (const set of ['kitchen', 'wardrobes', 'other', 'all']) { const ms = cabs.filter((m) => m.in === NO_INTERNALS && (set === 'all' || m.set === set)); none[set] = { pieces: ms.reduce((a, m) => a + m.pieces, 0), homes: union(ms.map((m) => m.id)), modules: ms.length }; }
    const structures = {}; for (const g of sf) { const s = (structures[g.s] ??= { s: g.s, label: g.structure, set: g.set, pieces: 0, mods: [], groups: [] }); s.pieces += g.pieces; s.mods.push(...g.modules); s.groups.push(g.key); }
    const structureRows = Object.values(structures).map(({ mods: ms, ...s }) => ({ ...s, homes: union(ms), modules: ms.length })).sort((a, b) => b.pieces - a.pieces);
    const inLabels = Object.fromEntries(inAll.map((g) => [g.key, g.label]));

    out.brands[br] = { overview, spaces, sizes: sizeBy[br], modules, materials, cats, fittings,
      kit: { cabinets: cabs.length, cabPieces: cabs.reduce((a, m) => a + m.pieces, 0), structures: structureRows, sf, internals, none, inLabels } };
  }
  // ---------- structures and every facade Nucleus allows on them (src/facades.mjs), picked by Atom's kit on pieces
  const used = new Map(); for (const m of mods.values()) if (!used.has(m.id)) used.set(m.id, { br: m.br, pieces: m.pieces, homes: m.homes, carries: m.carries });
  const F = buildFacades({ stage: Y.STAGE, kitRun: K.kit({ basis: 'pieces' }), records: new Map([...info.entries()].map(([id, x]) => [id, { id, ...x }])), used, drawn });
  if (F) {
    for (const it of F.items) usedItems.add(it);
    const ids = new Set(F.structures.flatMap((x) => [x.lead, ...x.fronts.flatMap((f) => [f.lead, ...f.modules])]).filter((id) => id != null));
    const mod = Object.fromEntries([...ids].map((id) => { const x = info.get(id), u = used.get(id); return [id, { code: x?.code ?? String(id), name: NAMES.get(id)?.description || x?.name || '', brand: x?.brand === 'HL' ? 'HL' : 'DC', has3d: drawn.has(id), pieces: u?.pieces ?? 0, homes: u?.homes.size ?? 0 }]; }));
    out.facades = { rule: F.rule, lines: F.lines, structures: F.structures, glassSets: F.glassSets, mods: mod };
  }
  for (const it of usedItems) out.items[it.key] = { name: it.name, cat: it.cat, sub: it.sub, pic: it.pic, hex: it.hex };
  return out;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const t = Date.now(), r = await build();
  fs.mkdirSync(path.dirname(OUT), { recursive: true });
  const tmp = `${OUT}.tmp`; fs.writeFileSync(tmp, JSON.stringify(r)); fs.renameSync(tmp, OUT);
  console.log(JSON.stringify({ s: (Date.now() - t) / 1000, mb: (fs.statSync(OUT).size / 1e6).toFixed(1), brands: Object.fromEntries(Object.entries(r.brands).map(([b, x]) => [b, { homes: x.overview.homes, modules: x.modules.length, materials: x.materials.length, structures: x.kit.structures.length, sf: x.kit.sf.length, internals: x.kit.internals.length }])) }));
}
