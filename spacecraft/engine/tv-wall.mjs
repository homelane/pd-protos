// A TV wall from the builder, into a home: the translation, in SpaceCraft's backend (PD, 13 Dec 2026: "the translation from
// this to the home is not happening", then "move the translation into the backend": SKU Creator and the builders are the
// faces where things are made and reviewed, SpaceCraft's backend works them out, and the canvas shows what it serves).
//
// The canvas measures the living room's TV wall (SCComposer.read, less what a door sweeps) and sends it with the builder's
// wall. Here, on the design engine (the canvas's own scripts headless, index.mjs, on the catalogue the page picked):
//   1. fit        the builder's wall is fitted to the room by the builder's own rulebook (TVW.fit, js/tv_wall_rules.js),
//                 centred on the home's TV where it can be
//   2. translate  each part becomes the catalogue's part that makes it (the space composer's kinds, SCComposer.kinds), at
//                 its width and place along the wall, in the finish library shade nearest its colour among those offered
//                 (SCShadeColours.offered); a part wider than the catalogue makes is a run side by side, or the widest
//   3. said       what is not as drawn, and what stays in the builder's drawing only (light, decor, props, tier, teapoy)
// The canvas lays the composition (SCComposer.lay): the wall's units out, these in, priced and in the quote.
//
//   translate({ name, spec }, room, catalogue)   room: { clear_mm, length_mm, ceiling_mm, tv_centre_mm, usable:{ from, len, cut } }
//   walls(catalogue)                              the builder's references (the study's 24)
// Run in one Node worker the server keeps up (tv-wall-worker.mjs, tvwall_api.py). On this Mac only.
import path from 'node:path';
import { createEngine } from './index.mjs';

const HERE = import.meta.dirname, SC = path.resolve(HERE, '..');
const R0 = Math.round;

// one engine a catalogue, loaded once and kept warm (about 3 to 6 s the first time)
const engines = new Map();
const keyOf = (c) => (c === 'v1' || c === 'v3' ? c : 'v2');
function engineFor(catalogue) {
  const k = keyOf(catalogue);
  if (!engines.has(k)) {
    const opts = k === 'v3' ? { search: '?ui=classic&catalogue=v3' } : k === 'v1' ? { catalogue: path.join(SC, 'prototype-3/data/hl_catalogue.js') } : {};
    engines.set(k, createEngine(opts).then((E) => {
      const T = E.run('window.TVW');
      if (!T || !T.fit) throw new Error("The TV wall builder's rulebook (js/tv_wall_rules.js) did not load in the engine");
      if (!E.run('window.SCComposer && SCComposer.kinds')) throw new Error('The space composer (js/space_composer.js) did not load in the engine');
      const kinds = JSON.parse(JSON.stringify(E.run('SCComposer.kinds()') || {}));
      const shades = JSON.parse(JSON.stringify(E.run(`(function(){ if(window.SCShadeColours && SCShadeColours.fill) SCShadeColours.fill(HL_CATALOGUE);
        return (HL_CATALOGUE.finish_library||[]).filter(f=>f.hex && !f.closed && !f.discontinued && (!window.SCShadeColours || !SCShadeColours.offered || SCShadeColours.offered(f)))
          .map(f=>({ code:f.code, name:f.name, finish:f.finish, finish_name:f.finish_name || null, hex:f.hex })); })()`)));
      return { T, kinds, shades, release: E.run('HL_CATALOGUE.release') || null, catalogue: k };
    }).catch((e) => { engines.delete(k); throw e; }));
  }
  return engines.get(k);
}

// the finish library shade nearest a builder finish's colour (redmean), glass, mirror and metal among theirs only
const rgb = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
function nearest(X, mat) {
  const hex = X.T.colour(mat); if (!/^#[0-9a-f]{6}$/i.test(hex || '')) return null;
  const want = rgb(hex), metal = mat === 'glass' || mat === 'mirror' || mat === 'brass';
  let best = null, bd = Infinity;
  X.shades.forEach((f) => {
    if (['glass', 'mirror', 'metallic'].includes(f.finish) !== metal) return;
    const c = rgb(f.hex), r = (c[0] + want[0]) / 2, d = (2 + r / 256) * (c[0] - want[0]) ** 2 + 4 * (c[1] - want[1]) ** 2 + (2 + (255 - r) / 256) * (c[2] - want[2]) ** 2;
    if (d < bd) { bd = d; best = f; } });
  return best;
}

export async function walls(catalogue) {
  const X = await engineFor(catalogue);
  return { ok: true, release: X.release, catalogue: X.catalogue, refs: JSON.parse(JSON.stringify(X.T.REFS.map((r) => ({ name: r.id, note: r.note || null, ten: !!r.ten, spec: r.spec })))) };
}

export async function translate(wall, room, catalogue) {
  if (!wall || !wall.spec) return { ok: false, error: 'Send the wall: { name, spec } from the builder' };
  if (!room || !(room.clear_mm > 0)) return { ok: false, error: "Send the living room's TV wall as the canvas measured it: { clear_mm, ceiling_mm, tv_centre_mm, usable }" };
  const X = await engineFor(catalogue), T = X.T, K = X.kinds;
  const U = Object.assign({ from: 0, len: room.clear_mm, cut: [] }, room.usable || {}), clear = U.len, ceil = room.ceiling_mm || 2700;
  const cutBy = [...new Set(U.cut || [])].join(' and ');
  if (clear < 1800) return { ok: false, error: `The living room's TV wall has ${room.clear_mm} mm clear${cutBy ? `, and only ${clear} mm of it is out of ${cutBy} swing` : ''}; the builder's walls start at 1800 mm` };
  const W = Math.min(6000, clear), Hh = Math.max(2400, Math.min(3600, ceil));
  const f = T.fit(T.clean(wall.spec), W, Hh, { asSet: !!wall.byHand }), s = f.spec, g = T.geo(s);   // a person's edit: nothing taken off to fit
  // the builder draws the wall left to right as one faces it; the canvas measures along the plan, which runs the other way
  // on a bottom or left wall (PD, 14 Dec 2026: the units on his left wall stood mirrored from the drawing). So the wall is
  // worked out as faced, and each place turned back into the plan's measure
  const flip = room.side === 'B' || room.side === 'L', full = room.clear_mm;
  const from = flip ? full - U.from - clear : U.from, tvAt = room.tv_centre_mm != null ? (flip ? full - room.tv_centre_mm : room.tv_centre_mm) : from + clear / 2;
  const tvMid = (g.tv.x0 + g.tv.x1) / 2, off = from + Math.max(0, Math.min(clear - W, tvAt - from - tvMid)), at = (x) => R0(flip ? full - (off + x) : off + x);
  const layers = [], notes = [], drawn = [], shades = {}, laidAs = [];
  // modular or not (PD, 16 Dec 2026: "the storage drawer, etc." and "the back panel is also modular, so it should go as part of
  // the modular itself"; "all the beads and flutes are non-modular, so they should sit separately"; the teapoy and the rest of
  // the design with it non-modular): each part laid says which, and the result lists both (split)
  const GROUP = (k) => (k === 'fluted_panel' ? 'non-modular' : 'modular'), parts = [], lining = [];
  const code = (mat) => { if (!mat) return null; const n = nearest(X, mat); if (!n) return null; shades[T.matName(mat)] = n.name + (n.finish_name || n.finish ? ` (${n.finish_name || n.finish})` : ''); return n.code; };
  // what the catalogue makes each kind at: a part wider than its kind is made is a run side by side when each is still at
  // least the kind's narrowest (a long console is a run of consoles), else the widest; said either way
  const widest = (k) => { const e = K[k]; if (!e || e.join) return Infinity; return e.max || (e.widths && e.widths.length ? Math.max(...e.widths) : Infinity); };
  const nearestW = (k, w) => { const e = K[k]; if (!e || e.join || e.max) return w; const ws = (e.widths || []).filter((x) => x <= w + 1); return ws.length ? Math.max(...ws) : w; };
  const least = (k) => { const e = K[k]; if (!e) return 0; return e.min || (e.widths && e.widths.length ? Math.min(...e.widths) : 0); };
  const put = (l, what) => { l = Object.assign({ group: GROUP(l.kind) }, l); laidAs.push(what); parts.push({ what, group: l.group }); const top = widest(l.kind), who = what.replace(/ as .*/, '');
    if (!K[l.kind]) { notes.push(`${who}: this catalogue has no ${l.kind.replace(/_/g, ' ')}, so it is not laid`); return; }
    if (l.width_mm > top + 25 && !l.height_mm) { const n = Math.ceil(l.width_mm / top), pw = R0(l.width_mm / n);
      if (pw >= least(l.kind)) { for (let i = 0; i < n; i++) layers.push(Object.assign({}, l, { width_mm: pw, at_mm: R0(l.at_mm - l.width_mm / 2 + (i + 0.5) * pw) }));
        const got = nearestW(l.kind, pw); notes.push(`${who}: ${n} side by side, ${got} mm each${l.width_mm - n * got > 25 ? ` (${l.width_mm} mm in the builder; the catalogue's ${l.kind.replace(/_/g, ' ')} comes at fixed widths)` : `, for its ${l.width_mm} mm (the catalogue makes one up to ${top} mm)`}`); return; } }
    layers.push(l); const got = Math.min(top, nearestW(l.kind, l.width_mm));
    if (l.width_mm - got > 25) notes.push(`${who}: ${l.width_mm} mm in the builder, ${got} mm laid (the catalogue's ${l.kind.replace(/_/g, ' ')} ${top < Infinity && got === top ? 'is made up to ' + top + ' mm' : 'comes at fixed widths'})`); };

  // the storage beside the TV: a glass tower or glass shelves a tall glass display, niches a tall open unit, shelves open
  // wall shelves
  const st = s.storage, standing = [];
  g.storage.forEach((q) => { const w = R0(q.x1 - q.x0), mid = at((q.x0 + q.x1) / 2), side = q.sd === 'l' ? 'left' : 'right';
    // what starts off the floor in the builder hangs at its own height, the floor under it open, and the console runs under
    // it (PD, 15 Dec 2026: "If it's hanging, then leave the space open for the base unit to be edited"); shelves hang always,
    // over the console where the builder starts them low. Only a tower the builder stands on the floor stands
    const kind = /glass/.test(st.kind) ? 'tall_glass' : /niche/.test(st.kind) ? 'tall_open' : 'open_shelves';
    const cTop = g.console ? g.console.y1 : 0, under = g.console && g.console.x0 < q.x1 && g.console.x1 > q.x0;
    let hang = null;
    if (kind === 'open_shelves') { hang = q.y0 >= 600 ? q.y0 : Math.max(900, under ? cTop + 150 : 0);
      if (hang !== q.y0) notes.push(`the ${side} shelves hang from ${R0(hang)} mm, the floor under them open (they start at ${R0(q.y0)} mm in the builder)`); }
    else if (q.y0 >= 150 && !(under && cTop > q.y0 - 20)) hang = q.y0;
    if (hang == null) standing.push(q);
    put(Object.assign({ kind, width_mm: w, at_mm: mid, code: code(st.kind === 'glasstower' ? st.frameMat || 'walnut' : st.material) }, hang != null ? { mount_mm: R0(hang) } : {}), `the ${side} storage as ${kind.replace(/_/g, ' ')}${hang != null && kind !== 'open_shelves' ? `, hung at ${R0(hang)} mm` : ''}`);
    if (kind !== 'open_shelves' && (q.y1 - q.y0) > 2300) notes.push(`the ${side} storage is ${R0(q.y1 - q.y0)} mm tall in the builder; the catalogue's tall units are 2.1 m`);
    if (st.kind === 'archniche' || st.kind === 'beadpole' || st.kind === 'rodshelves') notes.push(`the ${side} storage's ${st.kind === 'archniche' ? 'arched niches' : st.kind === 'beadpole' ? 'bead pole' : 'rods'} are drawn in the builder only`); });

  // the console: floating or standing; it runs between storage that stands on the floor (in the builder it may run under it)
  if (g.console) { const c = s.console; let x0 = g.console.x0, x1 = g.console.x1;
    standing.forEach((q) => { if ((q.x0 + q.x1) / 2 < tvMid) x0 = Math.max(x0, q.x1); else x1 = Math.min(x1, q.x0); });
    if (x1 - x0 < 600) notes.push('the console has no room between the tall units, so it is left out');
    else { const kind = c.mount === 'float' ? 'console_floating' : 'console_floor';
      if (x1 - x0 < g.console.x1 - g.console.x0 - 5) notes.push(`the console runs ${R0(x1 - x0)} mm between the tall units (${c.len} mm under them in the builder)`);
      const from = layers.length;
      put({ kind, width_mm: R0(x1 - x0), at_mm: at((x0 + x1) / 2), code: code(c.material) }, `the console (${c.mount === 'float' ? 'floating' : 'standing'})`);
      // the console's fronts as V3's bays (PD, 14 Dec 2026: "the drawer types can be changed"): drawers, a flap-down, a lift-up,
      // open or a shutter, left to right; the canvas builds each console laid in bays (js/v3_tvunit.js), a run of consoles
      // sharing them out in order. Cane, fluted and inset fronts are a shutter's look, drawn in the builder only
      const n = T.fronts(c), bayOf = { drawers: 'drawers', flapdown: 'flapdown', liftup: 'liftup', open: 'open' }, kinds = [...Array(n).keys()].map((i) => T.frontAt(c, i, n)), run = layers.slice(from);
      if (run.length && kinds.some((k) => /drawers|flapdown|liftup|open/.test(k))) run.forEach((l, j) => { const a = Math.floor(j * n / run.length), b = Math.max(a + 1, Math.floor((j + 1) * n / run.length)); l.bays = kinds.slice(a, b).map((k) => bayOf[k] || 'shutter'); });
      if (c.front === 'mixed' || /cane|flutes|inset/.test(c.front)) notes.push(`the console's ${c.front === 'mixed' ? 'mixed fronts' : c.front + ' fronts'} take the catalogue console's own fronts`);
      if (c.tier && c.tier !== 'none') drawn.push('the open tier on the console'); } }

  // the panel behind the TV
  if (g.panel) { const p = s.panel, sf = p.surface || {}, w = R0(g.panel.x1 - g.panel.x0), mid = at((g.panel.x0 + g.panel.x1) / 2), lined = /flutes|slats|grooves|rods/.test(sf.kind);
    const full = g.panel.y0 <= 250 && g.panel.y1 >= Hh - 350;
    if (lined && full) put({ kind: 'fluted_panel', width_mm: w, at_mm: mid, code: code(p.material) }, 'the panel behind the TV as fluted panelling, floor to ceiling');
    else { put({ kind: 'backdrop_panel', width_mm: w, at_mm: mid, height_mm: R0(g.panel.y1 - g.panel.y0), mount_mm: R0(g.panel.y0), code: code(p.material), back: T.backOf('panel', s) }, 'the panel behind the TV as a backdrop panel');
      if (lined) notes.push(`the panel's ${sf.kind} are made to order from the drawing: laid as a backdrop panel in the shade, priced as a custom back (an estimate)`);
      if (lined) lining.push(`the ${sf.kind} on the panel behind the TV (made to order, priced with the panel as a custom back: an estimate)`);
      if (g.panel.y0 < (g.consoleTop || 0)) notes.push('the backdrop starts over the console, as the catalogue makes it'); }
    if (p.shape && !/^(rect|rounded)$/.test(p.shape)) notes.push(`the panel's ${p.shape === 'halfround' ? 'half-round' : p.shape} outline is laid straight-edged: the shape is cut on site from the drawing`);
    if (p.frame && p.frame !== 'none') drawn.push('the frame round the panel');
    // a panel on the panel (PD, 14 Dec 2026): a second backdrop panel laid on the first, standing proud of it
    if (g.overlay) { const o = s.overlay;
      put({ kind: 'backdrop_panel', width_mm: R0(g.overlay.x1 - g.overlay.x0), at_mm: at((g.overlay.x0 + g.overlay.x1) / 2), height_mm: R0(g.overlay.y1 - g.overlay.y0), mount_mm: R0(g.overlay.y0), proud_mm: Math.max(10, +o.raised || 20), code: code(o.material), back: T.backOf('overlay', s) }, 'the panel on the panel as a second backdrop panel, laid on the first');
      if (o.surface && o.surface !== 'plain') lining.push(`the ${o.surface} on the panel on the panel (made to order, priced with it as a custom back: an estimate)`);
      if (o.surface && o.surface !== 'plain') notes.push(`the panel on the panel's ${o.surface} are made to order from the drawing, priced as a custom back (an estimate)`);
      if (o.shape && o.shape !== 'rect' && o.shape !== 'rounded') notes.push(`the panel on the panel's ${o.shape} outline is laid straight-edged`); }
    // open wall shelves hang where the wall has them (PD, 14 Dec 2026: "the shelf placements can be moved"), their bottom at the shelf's
    if (g.shelf) { put({ kind: 'open_shelves', width_mm: w, at_mm: mid, mount_mm: R0(g.shelf.y0), code: code(sf.shelfMat || 'walnut') }, 'the floating shelf as open wall shelves'); if (sf.above && sf.above !== 'same') drawn.push(`the ${sf.above} above the shelf`); } }

  // the flanks
  const fk = s.flanks;
  g.flanks.forEach((q) => { const w = R0(q.x1 - q.x0), mid = at((q.x0 + q.x1) / 2), side = q.sd === 'l' ? 'left' : 'right';
    if (/flutes|slats|rods/.test(fk.kind)) put({ kind: 'fluted_panel', width_mm: w, at_mm: mid, code: code(fk.material) }, `the ${side} flank as fluted panelling`);
    else put({ kind: 'backdrop_panel', width_mm: w, at_mm: mid, height_mm: R0(Math.min(2100, q.y1 - q.y0)), mount_mm: R0(q.y0 || 0), code: code(fk.material), back: T.backOf('flank', s) }, `the ${side} flank as a panel`);
    if (fk.shape && fk.shape !== 'rect') notes.push(`the ${side} flank's ${fk.shape === 'scurve' ? 'S-curve' : fk.shape} outline is laid straight`);
    if (fk.kind === 'cane') notes.push(`the ${side} flank's cane is drawn in the builder only`); });

  if (g.band) drawn.push('the band joining the flanks over the panel');
  if (fk.kind === 'onyx') notes.push('the onyx column is laid as a panel in the nearest shade: its stone and the light behind it are drawn in the builder only');
  if (s.panel && s.panel.surface && s.panel.surface.kind === 'inlay') lining.push(`the ${s.panel.surface.inlayMat || 'brass'} inlay lines on the panel (by the metre with the panel: an estimate)`);
  if (g.panel && s.light && s.light.cove) lining.push('the LED cove round the panel (by the metre with the panel: an estimate)');
  if (fk.kind === 'cane') lining.push('the cane on the flanks (drawn in the builder only)');
  if (st && /archniche|beadpole|rodshelves/.test(st.kind) && g.storage.length) lining.push(`the storage's ${st.kind === 'archniche' ? 'arched niches' : st.kind === 'beadpole' ? 'bead pole' : 'rods'} (drawn in the builder only)`);
  if (s.panel && s.panel.surface && s.panel.surface.kind === 'inlay') notes.push(`the panel's ${s.panel.surface.inlayMat || 'brass'} inlay lines are priced by the metre with the panel (an estimate)`);
  if (g.panel && s.light && s.light.cove) notes.push('the LED cove round the panel is priced by the metre with the panel (an estimate)');
  if (fk.kind === 'onyx') notes.push('the onyx column is priced as a custom back at the onyx figure (an estimate)');
  // the shelf over the TV (PD's second, 14 Dec 2026): open wall shelves at its width and place
  if (g.ledge) put({ kind: 'open_shelves', width_mm: R0(g.ledge.x1 - g.ledge.x0), at_mm: at((g.ledge.x0 + g.ledge.x1) / 2), mount_mm: R0(g.ledge.y0), code: code(s.ledge.material) }, 'the shelf over the TV as open wall shelves');
  // what the catalogue has no part for: drawn in the builder, not laid
  if (s.wall.soffit && s.wall.soffit !== 'none') drawn.push('the ceiling box');
  if (s.wall.texture && s.wall.texture !== 'none') drawn.push(`the wall's ${s.wall.texture === 'flute' ? 'fluting' : 'waves'} (the room keeps its paint)`);
  const L = s.light || {}, lit = Object.keys(L).filter((k) => L[k] === true); if (lit.length) drawn.push('the light (' + lit.join(', ') + ')');
  if (s.decor && s.decor.kind !== 'none') drawn.push(`the decor (${s.decor.kind})`);
  const pr = Object.keys(s.props || {}).filter((k) => k !== 'soundbarAt' && s.props[k] === true); if (pr.length) drawn.push('the props (' + pr.join(', ') + ')');
  if (s.front && s.front.kind !== 'none') drawn.push('the teapoy in front');
  if (!layers.length) return { ok: false, error: `${wall.name || 'This wall'} has nothing the catalogue can build` };
  if (cutBy) notes.push(`fitted to the ${clear} mm out of ${cutBy} swing, of the ${room.clear_mm} mm clear`);
  const out = { ok: true, release: X.release, catalogue: X.catalogue,
    comp: { tv_wall: { start_mm: Math.min(at(g.tv.x0), at(g.tv.x1)), columns: [{ role: 'tv', width_mm: R0(g.tv.x1 - g.tv.x0), layers }] } },
    fitted: [W, Hh], fittedSpec: s, wasSize: [wall.spec.wall && wall.spec.wall.w, wall.spec.wall && wall.spec.wall.h],
    changes: f.changes || [], fitNotes: f.notes || [], laidAs, notes: [...new Set(notes)], drawn: [...new Set(drawn)], shades, clear, ceil };
  out.split = { modular: parts.filter((p) => p.group === 'modular').map((p) => p.what),
    nonModular: [...parts.filter((p) => p.group !== 'modular').map((p) => p.what), ...new Set(lining), ...[...new Set(drawn)].map((d) => `${d} (design, drawn in the builder, not in the quote)`)] };
  return JSON.parse(JSON.stringify(out));   // out of the engine's realm
}
