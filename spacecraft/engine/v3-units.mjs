// SKU Creator V3's kitchen units as SpaceCraft reads them: one mapping, shared by the 3D preview (engine/v3-kitchen.mjs,
// every loop, drawn only) and the catalogue SpaceCraft designs with (engine/v3-catalogue.mjs, the live loops only, placed,
// planned and priced). V3 works each unit out at runtime from a few standard boxes, its fronts and fittings and one
// rulebook; its loop files run in Node only (they read their layouts with node:fs), so these scripts run them here,
// read-only, and never write to V3.
//
// It reads, never writes:
//   - SKU Creator V3/src/loops/*.mjs   each loop's configurations, its builder, its checks and its coverage of Nucleus's
//                                      modules (which module is built on which of its boxes, with which layout and opening)
//   - SKU Creator V3/data/live.json    which loops are live (PD's review)
//   - prototype-3/data/v2/hl_catalogue.js and data/hl_catalogue.js   the kitchen units SpaceCraft places, by code
//
// What V3's coverage says a module is built on decides; a code V3's map doesn't list is tried as the same box only where
// V3's own coverage calls it so: a -V1 copy, the Doowup line (DW-) and the semi-modular grade (-REGULAR). A glass or open
// unit V3 would build with plain shutters keeps its own model.
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { pathToFileURL } from 'node:url';

const HERE = import.meta.dirname;
export const SC = path.resolve(HERE, '..'), PROTOS = path.resolve(SC, '..');
export const V3 = path.join(PROTOS, 'SKU Creator V3');
const CATS = [path.join(SC, 'prototype-3/data/v2/hl_catalogue.js'), path.join(SC, 'prototype-3/data/hl_catalogue.js')];
export const LOOPS = ['k1', 'k2', 'k3', 'k4', 'k5', 'k6', 'k7', 'k8', 'k9', 'k10', 'k11', 'k12', 'w1'];
const BASE = new Set(['K1', 'K2', 'K3', 'K4', 'K5', 'K6']);   // on the floor, at V3's own carcass height
export const STEP = 10;
const TOL = 0.6;                                               // mm: the widths sampled, how close a straight line must hold

export const norm = (s) => String(s || '').toUpperCase().replace(/[\s_]+/g, '-').replace(/-{2,}/g, '-');
/** V3's live loops (PD's review): id -> the day it went live */
export const liveLoops = () => new Map(JSON.parse(fs.readFileSync(path.join(V3, 'data/live.json'), 'utf8')).loops.map((l) => [l.id, l.live_since]));

/** V3's loops and what each covers; a loop's configurations are worked out only when one of its units is baked */
export async function loadLoops(files = LOOPS) {
  const loops = {}, cover = new Map(), refused = new Map();
  for (const f of files) {
    const m = await import(pathToFileURL(path.join(V3, 'src/loops', `${f}.mjs`)).href);
    let cf = null;
    loops[m.id] = { m, get configs() { return cf || (cf = m.configs()); } };
    for (const r of m.coverage()) {
      const k = norm(r.code);
      if (r.status === 'not covered') { if (!refused.has(k)) refused.set(k, `${m.id}: ${r.why}`); continue; }
      if (!cover.has(k)) cover.set(k, { loop: m.id, row: r });
    }
  }
  return { loops, cover, refused };
}

/** SpaceCraft's kitchen units, by code (V2's export first, V1's release for codes only it has) */
export function scItems() {
  const items = new Map();
  for (const f of CATS) {
    if (!fs.existsSync(f)) continue;
    const ctx = { window: {} }; vm.runInNewContext(fs.readFileSync(f, 'utf8'), ctx);
    for (const i of ctx.window.HL_CATALOGUE.items) {
      // the kitchen's units, and the lofts (a loft over the kitchen is drawn from V3; one over a wardrobe is not, js/v3kitchen3d.js)
      if (!/^(k|gola|loft)/.test(i.role || '') || items.has(norm(i.code))) continue;
      items.set(norm(i.code), { code: i.code, id: i.id, module: i.module, aliases: i.aliases || [], role: i.role, group: i.group, w: i.w_mm, h: i.h_mm, d: i.d_mm, mount: i.mount_mm || 0, sizes: i.sizes ? { w: i.sizes.w || null } : null });
    }
  }
  return items;
}

/** the codes to look a SpaceCraft code up by: itself, its module, its aliases, then the same box under another name */
export function names(it) {
  const out = [];
  for (const c of [it.code, it.module, ...it.aliases].filter(Boolean).map(norm)) {
    out.push(c);
    const v = c.replace(/-V\d+$/, ''), d = v.replace(/(^|-)DW-/, '$1'), g = d.replace(/-REGULAR(?=-|$)/, '');
    // a loft's code as V3's map spells it: LF-S-2S is its LF&S-2S
    const amp = (x) => x.replace(/(^|-)LF-S(?=-|PO)/, '$1LF&S');
    for (const x of [v, d, g, amp(c), amp(v), amp(d)]) if (!out.includes(x)) out.push(x);
  }
  return out;
}
export const GLASS_SC = (c) => /(^|-)(GLASS)(-|$)|(\d|-)A?GS(-|$)|AGS|TLAG|TLG|WDLG|WDLAG/.test(c);
export const OPEN_SC = (c) => /(^|-)(OB|OW|OWLC|OBLC)(-|$)|^OWLC|(^|-)OB-/.test(c);
export const glassV3 = (layout) => /A/.test(layout);
export const openV3 = (layout) => /^O|\/O\]|\[O\//.test(layout);

// ---- the drawn model: what the 3D view needs of a built unit, in mm (x across from its left face, y up from its box's
// bottom edge, z from its back edge to its front). With bom: also what its parts are called and what goes on it, so the
// cut list and the BOM read V3's own parts (engine/v3-catalogue.mjs)
const KIND = { door: 'd', drawer: 'r', pullout: 'p', lift: 'l', flap: 'F', filler: 'f', panel: 'n', return: 'R' };   // flap: W5's flap-down bay
const ROLE = (p) => p.role === 'side' ? 's' : p.role === 'back' ? 'b' : p.role === 'end' ? 'e' : p.role === 'partition' ? 'v' : p.role === 'plinth' ? 'k' : p.upright ? 'u' : 'h';
const r1 = (v) => Math.round(v * 10) / 10;
/** what goes on a built unit, as [item, quantity]: hinges, runners, legs, handles, profiles, baskets and fittings */
function hardwareOf(u) {
  const out = new Map(), put = (k, n) => { if (n > 0) out.set(k, (out.get(k) || 0) + n); };
  const maker = u.makerName || 'Hettich';
  put(`Concealed hinge, soft close (${maker})`, (u.doors || []).reduce((s, d) => s + (d.hinges?.length || 0), 0));
  put(`Drawer system, ${maker}${u.runner ? ` ${u.runner}` : ''}${u.runnerLength ? `, ${u.runnerLength} mm` : ''} (a drawer)`, (u.drawers || []).length);
  for (const l of u.legs || []) put(`Adjustable leg, ${Math.round(l.h)} mm`, 1);
  put('Handle', (u.fronts || []).filter((f) => f.handle).length);
  put('G-profile, aluminium (a front)', (u.gprofiles || []).length);
  put('Wicker basket', (u.baskets || []).filter((b) => b.fit).length);
  for (const p of u.parts || []) if (p.role === 'fitting') put(p.name, 1);
  // a blind corner's fitting and an L corner's carousel, by the maker's article (V3's K2, K3 and K6)
  if (u.corner?.fitting && u.corner.name) put(`${u.corner.name}${u.corner.article ? `, article ${u.corner.article}` : ''}`, 1);
  if (u.carousel?.name) put(`${u.carousel.name}${u.carousel.article ? `, article ${u.carousel.article}` : ''}`, 1);
  return [...out.entries()];
}
function cornerOf(u) {
  const c = u.corner, door = (u.doors || [])[0], t = u.t ?? 16;
  if (!c?.fitting || !door) return null;
  const R = c.side === 'R';
  return { fit: c.fitting, side: c.side, ox0: R ? door.x0 : t, ox1: R ? u.W - t : door.x0 + door.w, edge: R ? door.x0 : door.x0 + door.w, t };
}
export function drawn(u, bom = false) {
  const lift = u.legs?.length ? u.legs[0].h : u.bottom === 'none' ? -(u.floorAt ?? 0) : u.plinth || 0;
  if (u.kind === 'L') return {
    t: 'L', W: u.W, H: u.H, D: u.depth, tf: u.tf, lift,
    p: u.parts.map((p) => (p.poly ? ['L', p.y0, p.y1, ...p.poly.flat()] : [ROLE(p), ...p.box])),
    f: u.fronts.map((f) => (f.plane === 'x' ? ['x', f.z0, f.y0, f.w, f.h] : ['z', f.x0, f.y0, f.w, f.h])),
    hd: u.fronts.filter((f) => f.handle).map((f) => (f.plane === 'x' ? ['x', f.handle.z, f.handle.y0, f.handle.y1] : f.handle.x0 != null ? ['h', f.handle.x0, f.handle.x1, f.handle.y] : ['v', f.handle.x, f.handle.y0, f.handle.y1])),
    gp: (u.gprofiles || []).map((g) => [u.fronts.find((f) => f.id === g.front)?.plane === 'x' ? 'x' : 'z', g.y0, g.y1]),
    lg: (u.legs || []).map((l) => [l.x, l.z, l.h]),
    // Hettich's Cargo three-quarter carousel (K6): its trays and bearings, as V3's page draws it (web/view3d.js)
    ...(u.carousel ? { cr: { dia: u.carousel.dia, cx: u.carousel.cx, cz: u.carousel.cz, bearing: u.carousel.bearing, bases: u.carousel.bases, trays: u.carousel.trays } } : {}),
    ...(bom ? { pn: u.parts.map((p) => [p.name || p.role, p.board || 16]), fn: u.fronts.map((f) => f.name || f.kind), hw: hardwareOf(u) } : {}),
  };
  const notched = !!u.side?.L?.notches?.length;
  const ps = u.parts.filter((p) => p.box && p.role !== 'fitting');
  return {
    t: 'u', W: u.W, H: u.H, D: u.D, tf: u.tf, lift, wall: !!u.wall,
    p: ps.map((p) => [ROLE(p), ...p.box]),
    f: u.fronts.map((f) => [KIND[f.kind] || 'f', !!f.glass, f.x0, f.y0, f.w, f.h]),
    hd: u.fronts.filter((f) => f.handle).map((f) => (f.handle.x0 != null ? ['h', f.handle.x0, f.handle.x1, f.handle.y] : ['v', f.handle.x, f.handle.y0, f.handle.y1])),
    gp: (u.gprofiles || []).filter((g) => g.y1 > g.y0 + 1).map((g) => [g.x0, g.y0, g.x0 + g.w, g.y1]),
    ch: (u.channels || []).map((c) => [notched, c.y0, c.y1, c.depth]),
    lg: (u.legs || []).map((l) => [l.x, l.z, l.h]),
    bk: (u.baskets || []).filter((b) => b.fit).map((b) => [b.x0, b.y0, b.z0, b.x1, b.y0 + b.h, b.z1]),
    // a blind corner's fitting (K2, K3: Hettich's Magic Corner or CargoMan): which, its door's side, the opening between the
    // blind panel's edge and the hinge-side panel, and the blind edge, as V3's page places it (web/view3d.js)
    ...(cornerOf(u) ? { cf: cornerOf(u) } : {}),
    ...(bom ? { pn: ps.map((p) => [p.name || p.role, p.board || 16]), fn: u.fronts.map((f) => f.name || f.kind), hw: hardwareOf(u) } : {}),
  };
}
// its numbers in order, and its shape with every number left out (two widths with the same shape interpolate)
const nums = (o, out = []) => { if (typeof o === 'number') out.push(r1(o)); else if (Array.isArray(o)) o.forEach((x) => nums(x, out)); else if (o && typeof o === 'object') Object.values(o).forEach((x) => nums(x, out)); return out; };
const blank = (o) => (typeof o === 'number' ? 0 : Array.isArray(o) ? o.map(blank) : o && typeof o === 'object' ? Object.fromEntries(Object.entries(o).map(([k, v]) => [k, blank(v)])) : o);

// ---- the V3 unit a SpaceCraft code is: its loop's own configuration for the key V3's coverage gives, at one height and hand
const nearest = (list, v) => list.reduce((a, b) => (Math.abs(b - v) < Math.abs(a - v) ? b : a));
export function specFor(loops, loopId, row, it, opts = {}) {
  const { m, configs } = loops[loopId];
  let c = configs.filter((x) => m.configKey(x) === row.key);
  if (!c.length) return { why: `${loopId} builds no configuration for its key` };
  const one = (pred) => { const k = c.filter(pred); if (k.length) c = k; };
  one((x) => x.maker === 'hettich');
  one((x) => !x.fitout && !x.fitting && !x.partition);
  const Hs = [...new Set(c.map((x) => x.H))];
  // a base unit on V3's line (752 before 11 Dec 2026); the catalogue SpaceCraft designs with (opts.baseH) makes every base
  // unit on the kitchen's one line, as SpaceCraft levels a kitchen to one counter (js/v3_units.js HL_LEVEL): a semi-modular
  // grade's unit V3 builds on a 650 box comes on the line's box, as it did before V3's heights went to 550 to 750
  const H = BASE.has(loopId) && Hs.includes(752) ? 752 : BASE.has(loopId) && opts.baseH && Hs.includes(opts.baseH) ? opts.baseH : nearest(Hs, it.h);
  one((x) => x.H === H);
  if (c.some((x) => x.hand)) { const hand = /RIGHT/.test(norm(it.code)) ? 'R' : 'L'; one((x) => x.hand === hand); }
  if (c.some((x) => x.D != null)) { const Ds = [...new Set(c.map((x) => x.D))]; const D = nearest(Ds, it.d); one((x) => x.D === D); }
  if (c.some((x) => x.on)) one((x) => x.on === (/loft/i.test(it.role) ? 'wall' : x.on));   // a loft hung over the kitchen
  if (c.some((x) => x.top != null && typeof x.top === 'number')) one((x) => x.top === 0);
  if (c.some((x) => x.baskets)) { const most = Math.max(...c.map((x) => x.baskets || 0)); if (/WB/.test(norm(it.code))) one((x) => x.baskets === most); else one((x) => !x.baskets); }
  if (c.some((x) => x.shelves != null)) { const s = c.map((x) => x.shelves ?? 0); const want = s.includes(1) ? 1 : Math.max(...s.filter((v) => v <= 1)); one((x) => (x.shelves ?? 0) === want); }
  const widths = [...new Set(c.map((x) => x.W))].sort((a, b) => a - b);
  const { W, ...tpl } = c.find((x) => x.W === nearest(widths, it.w)) ?? c[0];
  return { tpl, widths, all: c };
}

/** a baker: every width a unit is made at, from its least to its most, as straight runs [{ w0, w1, s, a, b }], its shapes
 *  shared (shapes[s]); opts.bom keeps what its parts are called and what goes on it */
export function baker(loops, opts = {}) {
  const shapes = [], shapeIx = new Map();
  function bake(loopId, spec) {
    const { m } = loops[loopId], musts = (u) => m.check(u).filter((r) => r.severity === 'must' && !r.ok).map((r) => r.id);
    // V3's own checks decide which widths it makes: a must that fails at its own configurations' widths is V3's to fix, not
    // a width it refuses
    const known = new Set(spec.widths.flatMap((W) => { try { return musts(m.build({ ...spec.tpl, W })); } catch { return []; } }));
    const lo = spec.widths[0], hi = spec.widths.at(-1), ws = new Set(spec.widths);
    for (let W = Math.ceil(lo / STEP) * STEP; W <= hi; W += STEP) ws.add(W);
    const samples = [];
    for (const W of [...ws].sort((a, b) => a - b)) {
      let u; try { u = m.build({ ...spec.tpl, W }); } catch { continue; }
      if (musts(u).some((id) => !known.has(id))) continue;
      const d = drawn(u, !!opts.bom), s = JSON.stringify(blank(d));
      if (!shapeIx.has(s)) { shapeIx.set(s, shapes.length); shapes.push(blank(d)); }
      samples.push({ W, s: shapeIx.get(s), n: nums(d) });
    }
    const segs = [];
    for (let i = 0; i < samples.length;) {
      let j = i;
      const holds = (k) => { const A = samples[i], B = samples[k]; if (B.s !== A.s) return false;
        for (let q = i + 1; q < k; q++) { const S = samples[q], f = (S.W - A.W) / (B.W - A.W); if (S.n.some((v, x) => Math.abs(A.n[x] + (B.n[x] - A.n[x]) * f - v) > TOL)) return false; }
        return true; };
      while (j + 1 < samples.length && samples[j + 1].W - samples[j].W <= STEP && holds(j + 1)) j++;
      segs.push({ w0: samples[i].W, w1: samples[j].W, s: samples[i].s, a: samples[i].n, ...(j > i ? { b: samples[j].n } : {}) });
      i = j + 1;
    }
    return { segs, made: samples.map((x) => x.W), known: [...known] };
  }
  return { shapes, bake };
}

// what can go inside a unit (PD, 12 Dec 2026: "I am not able to use any of the accessories we built in SKU Creator V3, like
// Magic Corners ... plus the Wicker Basket"): the configurations of the same box, layout, opening, size and hand that differ
// only in the fitting (shelves, Magic Corner, CargoMan, the Cargo carousel) or the number of wicker baskets. V3 keys a
// fitting as its own configuration (its key ends |magic, |cargoman, |carousel or |basket), so the key's own end is taken off
const ACC_END = /\|(magic|cargoman|carousel|basket|panel)$/;   // a blind corner with shelves keys as |panel
const ACC_KEYS = new Set(['fitting', 'baskets', 'shelves', 'partition', 'fitout', 'noShelves']);
export const INSIDE_LABEL = { shelves: 'Shelves', magic: 'Hettich Magic Corner', cargoman: 'Hettich CargoMan', carousel: 'Hettich Cargo ¾ carousel' };
export const insideLabel = (v) => INSIDE_LABEL[v] ?? (/^b\d+$/.test(v) ? `${v.slice(1)} wicker basket${v === 'b1' ? '' : 's'}` : v);
const insideOf = (x) => x.fitting ?? (x.baskets ? `b${x.baskets}` : 'shelves');
function altSpecs(loops, loopId, row, sp) {
  const { m, configs } = loops[loopId], same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
  const base = row.key.replace(ACC_END, ''), fixed = Object.entries(sp.tpl).filter(([k]) => !ACC_KEYS.has(k));
  const out = [];
  for (const end of ['', '|panel', '|magic', '|cargoman', '|carousel', '|basket']) {
    const key = base + end, ok = (x, skip) => m.configKey(x) === key && !x.fitout && !x.partition && fixed.every(([k, v]) => k === skip || same(x[k], v));
    let c0 = configs.filter((x) => ok(x));
    // a corner fitting keeps its own door (V3's K2: the fitting keeps its door and the blind panel grows): on a blind corner
    // whose door runs its width, the fitting comes with V3's 450 door
    if (!c0.length && /magic|cargoman/.test(end)) { const d = configs.filter((x) => ok(x, 'door')); c0 = d.filter((x) => x.door === 450).length ? d.filter((x) => x.door === 450) : d; }
    const groups = new Map(); for (const x of c0) { const v = insideOf(x); if (!groups.has(v)) groups.set(v, []); groups.get(v).push(x); }
    for (const [v, c] of groups) {
      let cc = c; if (cc.some((x) => x.shelves != null)) { const s = cc.map((x) => x.shelves ?? 0), want = s.includes(1) ? 1 : Math.max(...s); cc = cc.filter((x) => (x.shelves ?? 0) === want); }
      const widths = [...new Set(cc.map((x) => x.W))].sort((a, b) => a - b), { W, ...tpl } = cc[0];
      out.push({ v, key, spec: { tpl, widths, all: cc } });
    }
  }
  return out;
}

/** every SpaceCraft kitchen code V3 covers: { units, codes, kept }. opts.only(loopId): bake only these loops' units (the
 *  others' codes are kept, said why); opts.bom: see baker; opts.unit(entry, ctx): more on each unit */
export function mapCodes({ loops, cover, refused }, items, B, opts = {}) {
  const units = {}, codes = {}, kept = {}, specIx = new Map();
  for (const [k, it] of items) {
    const hit = names(it).map((n) => ({ n, c: cover.get(n) })).find((x) => x.c);
    if (!hit) { kept[k] = refused.get(k) || (/(^|-)CK-/.test(k) ? 'a combination of units' : 'not in V3\'s module map'); continue; }
    const { loop, row } = hit.c;
    if (opts.only && !opts.only(loop)) { kept[k] = `${loop} is not live yet`; continue; }
    if (GLASS_SC(k) !== glassV3(row.layout)) { kept[k] = `${loop} builds ${row.layout} (${glassV3(row.layout) ? 'glass' : 'plain shutters'}), this unit has ${GLASS_SC(k) ? 'glass' : 'plain'} fronts`; continue; }
    if (OPEN_SC(k) && !openV3(row.layout)) { kept[k] = `${loop} builds ${row.layout} with shutters, this unit is open`; continue; }
    const sp = specFor(loops, loop, row, it, opts);
    if (!sp.tpl) { kept[k] = sp.why; continue; }
    const id = `${loop}|${JSON.stringify(sp.tpl)}`;
    if (!specIx.has(id)) {
      const b = B.bake(loop, sp);
      if (!b.segs.length) { kept[k] = `${loop} makes it at no width`; continue; }
      const L = loops[loop].m, lay = (L.layouts?.() ?? []).find((l) => l.key === row.layout);
      specIx.set(id, `u${specIx.size + 1}`);
      const e = { loop, layout: row.layout, label: lay?.label ?? row.layout, opening: row.opening ?? sp.tpl.opening, cfg: sp.tpl, range: [b.made[0], b.made.at(-1)], widths: b.made.length, segs: b.segs, ...(b.known.length ? { v3musts: b.known } : {}) };
      units[specIx.get(id)] = opts.unit ? opts.unit(e, { m: L, row, spec: sp }) : e;
      // its alternatives inside, each a unit of its own (made at the widths V3 makes it); the unit itself among them
      if (opts.alts) {
        const alts = [];
        for (const a of altSpecs(loops, loop, row, sp)) {
          const aid = `${loop}|${JSON.stringify(a.spec.tpl)}`;
          if (!specIx.has(aid)) {
            const ab = B.bake(loop, a.spec); if (!ab.segs.length) continue;
            specIx.set(aid, `u${specIx.size + 1}`);
            const ae = { loop, layout: row.layout, label: lay?.label ?? row.layout, opening: row.opening ?? a.spec.tpl.opening, cfg: a.spec.tpl, range: [ab.made[0], ab.made.at(-1)], widths: ab.made.length, segs: ab.segs, ...(ab.known.length ? { v3musts: ab.known } : {}) };
            units[specIx.get(aid)] = opts.unit ? opts.unit(ae, { m: L, row: { ...row, key: a.key }, spec: a.spec }) : ae;
          }
          if (!alts.some((x) => x.v === a.v)) alts.push({ v: a.v, label: insideLabel(a.v), u: specIx.get(aid) });
        }
        const own = insideOf(sp.tpl);
        if (alts.length > 1 && alts.some((x) => x.u === specIx.get(id))) units[specIx.get(id)].alts = alts.sort((p, q) => (p.v === own ? -1 : q.v === own ? 1 : 0));
      }
    }
    codes[k] = { u: specIx.get(id), st: row.status, ...(row.diffs?.length ? { d: row.diffs } : {}), ...(hit.n !== norm(it.code) ? { as: row.code } : {}) };
  }
  return { units, codes, kept };
}
