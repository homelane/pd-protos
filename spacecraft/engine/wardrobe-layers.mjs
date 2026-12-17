// SpaceCraft's wardrobes, built up in layers (PD, 13 Dec 2026: "add the wardrobes with their internals next. Structure has to
// be done very well, but wardrobes are very different from kitchen units or living room units").
//
// A wardrobe is a run, not one box: hinged boxes side by side on their plinth (V3's W2) or two or three boxes bolted behind
// sliding doors (W3), a loft over each box (W1 on the wardrobe), the fronts' type (WF) and each box's internals by purpose
// (WI), every one SKU Creator V3's builder and checks, released into engine/v3, run here at request time. V3's wardrobe model
// (engine/v3/src/wardrobe-model.mjs) says what each layer offers and how a run splits into boxes. The layers, in the order
// they get decided: the run (kind, width, height, depth, shutters or doors, loft), 1 material, 2 facade (each box's fronts),
// 3 front type and shade, 4 internals (each box's purpose, then any bay by hand). A choice that can't be made is refused with
// V3's why. Nothing is saved or priced.
//
// composeWardrobe(s): s = { kind: 'hinged' | 'sliding', W, H, D, doors, oddAt, slide, opening, layouts: [box layout...],
//   loft, loftH, board, back, front, internals: [{ purpose, lift, over: { bayIndex: { top, drop, drawers, lock, under } } }] }
import fs from 'node:fs';
import path from 'node:path';
import { LOOPS } from './v3/src/loop.mjs';
import { TYPES, typeKey } from './v3/src/loops/wf.mjs';
import { FINISHES, GLASSES } from './v3/src/rules/finishes.mjs';
import { boardsFor, defaultFor, homesOn } from './v3/src/rules/materials.mjs';
import { MATERIAL_KEYS, LABELS, valueLabel } from './v3/src/layer-model.mjs';
import { offFor, why as switchWhy } from './v3/src/switches.mjs';
import { baysOf, compose as composePurpose, layPurpose, merged, specFits } from './v3/src/internals.mjs';
import { specOf, specWords } from './v3/src/rules/internals.mjs';
import * as WM from './v3/src/wardrobe-model.mjs';
import { drawn } from './v3-units.mjs';
import { drillOf } from './layers.mjs';

const RELEASE = JSON.parse(fs.readFileSync(path.join(import.meta.dirname, 'v3/release.json'), 'utf8'));
const LIVE = new Set(RELEASE.live);
const r0 = (v) => Math.round(v);

/** the wardrobes, for the playground's list */
export function wardrobes() {
  return WM.WARDROBES.map((w) => { const sw = offFor({ carcass: `wardrobe-${w.id}` }); return { id: `wardrobe-${w.id}`, kind: w.id, label: w.label, about: w.about, cls: 'wardrobe', loops: w.loops, live: w.loops.every((l) => LIVE.has(l)), ok: !sw, why: sw ? [switchWhy(sw)] : [] }; });
}

// a box's drawn model with its fittings (the hanging rails, the lift: V3 marks them 'fitting', which the kitchen's drawing
// leaves out), placed at x across the wardrobe and y up from the floor
const piece = (u, x, y, label, kind) => {
  const d = drawn(u);
  d.ft = (u.parts || []).filter((p) => p.role === 'fitting' && p.box && !/track/i.test(p.name || '')).map((p) => p.box);
  return { x, y, label, kind, drawn: d };
};

export function composeWardrobe(s = {}) {
  const kind = s.kind === 'sliding' ? 'sliding' : 'hinged', carcass = `wardrobe-${kind}`;
  const st = { kind, carcass }, why = [], layers = { run: {}, material: {}, facade: {}, internals: { boxes: [] } };
  const carSwitch = offFor({ carcass });
  if (carSwitch) why.push(switchWhy(carSwitch));
  layers.run.kind = { label: WM.WLABELS.kind, options: WM.WARDROBES.map((w) => ({ value: w.id, label: w.label, about: w.about })), value: kind };

  // ---- the run: its size, how it is divided, the loft
  const Hs = WM.HEIGHTS, H = Hs.includes(Number(s.H)) ? Number(s.H) : Hs.reduce((a, b) => (Math.abs(b - (Number(s.H) || WM.HEIGHT_STD)) < Math.abs(a - (Number(s.H) || WM.HEIGHT_STD)) ? b : a));
  const Ds = WM.DEPTHS[kind], D = Ds.includes(Number(s.D)) ? Number(s.D) : Ds[0];   // a sliding wardrobe 600 first: at 560 the door lanes leave no room for a hanger (V3)
  st.H = H; st.D = D;
  let boxes, slideLayout = null;
  if (kind === 'hinged') {
    const [w0, w1] = WM.hingedRange(), W = Math.min(w1, Math.max(w0, Math.round(Number(s.W) || 1800)));
    st.W = W;
    const counts = WM.shutterCounts(W), want = counts.find((c) => c.value === Number(s.doors) && c.ok), pickC = want ?? counts.find((c) => c.ok && c.value === Math.round(W / 450)) ?? counts.find((c) => c.ok);
    if (!pickC) return { ok: false, why: [`no shutter count makes a ${W} mm run`], state: st, layers };
    st.doors = pickC.value; st.oddAt = s.oddAt === 'L' ? 'L' : 'R';
    boxes = WM.hingedBoxes(W, st.doors, st.oddAt);
    layers.run.W = { label: WM.WLABELS.W, range: [w0, w1], value: W, note: 'Every shutter the same width: the run shared equally (assumed), two shutters a box, one box of one where the count is odd' };
    layers.run.doors = { label: WM.WLABELS.doors, options: counts.map((c) => ({ value: c.value, label: c.label, ok: c.ok, why: c.why })), value: st.doors, ...(s.doors != null && !want ? { changed: `${s.doors} shutters don't make a ${W} mm run: ${st.doors}` } : {}) };
    if (st.doors % 2 && st.doors > 1) layers.run.oddAt = { label: WM.WLABELS.oddAt, options: [{ value: 'L', label: 'At the left' }, { value: 'R', label: 'At the right' }], value: st.oddAt };
  } else {
    const SL = WM.slidingLayouts(), want = SL.find((l) => l.key === String(s.slide)) ?? SL[0];
    const W = Math.min(want.widths[1], Math.max(want.widths[0], Math.round(Number(s.W) || want.widths[0] + 300)));
    st.W = W; st.slide = want.key; st.opening = want.openings.includes(s.opening) ? s.opening : want.openings[0];
    slideLayout = want;
    layers.run.slide = { label: WM.WLABELS.slide, options: SL.map((l) => ({ value: l.key, label: `${l.label} (${l.widths[0]} to ${l.widths[1]} mm)` })), value: want.key };
    layers.run.W = { label: WM.WLABELS.W, range: want.widths, value: W, note: `${want.label}: made ${want.widths[0]} to ${want.widths[1]} mm, the boxes behind them equal` };
  }
  layers.run.H = { label: WM.WLABELS.H, options: Hs.map((h) => ({ value: h, label: `${h + WM.PLINTH}` })), value: H, note: `The box on the 32 mm grid on its ${WM.PLINTH} mm plinth; the figure is the height overall, ${WM.HEIGHT_STD + WM.PLINTH} the usual` };
  layers.run.D = Ds.length > 1 ? { label: WM.WLABELS.D, options: Ds.map((d) => ({ value: d, label: `${d} mm` })), value: D, ...(kind === 'sliding' ? { note: 'At 560 the door lanes leave under the 500 mm a hanger or a drawer needs: shelves only' } : {}) } : null;
  if (!layers.run.D) delete layers.run.D;
  st.loft = !!s.loft; st.loftH = WM.LOFT_HEIGHTS.includes(Number(s.loftH)) ? Number(s.loftH) : WM.LOFT_STD;
  layers.run.loft = { label: WM.WLABELS.loft, options: [{ value: false, label: 'No loft' }, { value: true, label: 'A loft over each box' }], value: st.loft };
  if (st.loft) layers.run.loftH = { label: WM.WLABELS.loftH, options: WM.LOFT_HEIGHTS.filter((h, i, a) => [400, 592, 720, 912].includes(h) || h === st.loftH).map((h) => ({ value: h, label: `${h} mm` })), value: st.loftH, note: `${r0(WM.PLINTH + H + st.loftH)} mm to the top of the loft: the room's height decides` };

  // ---- 1. material: the box board and the back (no use counted for wardrobes yet: V3's board use reads the kitchen and loft)
  for (const key of MATERIAL_KEYS) {
    const def = defaultFor(carcass, key);
    const options = boardsFor(key).map((bd) => { const sw = carSwitch ? null : offFor({ carcass, [key]: bd.id }); return { value: bd.id, label: bd.label, about: bd.about, homes: homesOn(carcass, bd.id), ok: !sw, ...(sw ? { why: [switchWhy(sw)] } : {}) }; });
    const on = options.filter((o) => o.ok); if (!on.length) { why.push(`${LABELS[key]}: every board is switched off on wardrobes`); continue; }
    const v = (on.find((o) => o.value === s[key]) ?? on.find((o) => o.value === def.value) ?? on[0]).value;
    st[key] = v;
    layers.material[key] = { label: LABELS[key], options, value: v, default: { value: def.value, src: options.some((o) => o.homes) ? def.src : 'none', note: options.some((o) => o.homes) ? def.note : "no board use counted for wardrobes yet (V3's board use reads the kitchen and the loft), so the first board until it is decided" } };
  }

  // ---- 3 (picked before the build). the front type: each type on every piece, refused with why where any piece refuses it
  const front = TYPES.find((t) => typeKey(t) === s.front) ?? TYPES.find((t) => typeKey(t) === 'laminate');
  const F = (t) => ({ finish: t.finish, glass: t.glass });
  const maker = 'hettich';

  // ---- 2. facade, and the build of each box (and its loft)
  const builds = [];   // { u (the box with its front type), x, w, doors, layout }
  const cfgFor = (b, layout, t) => ({ base: 'W2', layout, opening: 'Handle', maker, H, W: b.w, D, hand: b.doors === 1 ? st.oddAt ?? 'L' : 'L', board: st.board, back: st.back, ...F(t) });
  const loftFor = (b, t) => { const L = WM.loftLayout(b.w); return L ? { base: 'W1', layout: L, opening: 'Handle', maker, H: st.loftH, W: b.w, D: 560, on: 'wardrobe', top: 0, hand: 'L', shelves: 0, ...F(t) } : null; };
  let sliding = null;
  if (kind === 'hinged') {
    layers.facade.boxes = boxes.map((b, i) => {
      const opts = WM.boxLayouts(b.doors).map((l) => {
        const ok = b.w >= l.widths[0] && b.w <= l.widths[1] && (l.depths ?? [D]).some((d) => d >= D || d === D);
        return { value: l.key, label: l.label, ok, why: ok ? [] : [`made ${l.widths[0]} to ${l.widths[1]} mm wide; this box is ${b.w}`] };
      });
      const wantL = opts.find((o) => o.value === s.layouts?.[i] && o.ok), v = (wantL ?? opts.find((o) => o.ok && o.value === (b.doors === 1 ? 'S' : '(S|S)')) ?? opts.find((o) => o.ok))?.value;
      return { i, x: b.x, w: b.w, doors: b.doors, label: `Box ${i + 1}, ${b.w} mm, ${b.doors === 1 ? 'one shutter' : 'two shutters'}`, options: opts, value: v };
    });
    st.layouts = layers.facade.boxes.map((b) => b.value);
    for (const fb of layers.facade.boxes) {
      if (!fb.value) { why.push(`${fb.label}: no layout is made at ${fb.w} mm`); continue; }
      try { builds.push({ u: LOOPS.WF.build(cfgFor(fb, fb.value, front)), x: fb.x, w: fb.w, doors: fb.doors, layout: fb.value }); } catch (e) { why.push(`${fb.label}: ${e.message}`); }
    }
  } else {
    layers.facade.opening = { label: WM.WLABELS.opening, options: slideLayout.openings.map((o) => ({ value: o, label: o === 'Inset' ? 'Inset, between the sides (HomeLane)' : 'Overlay, over the sides (DesignCafe)' })), value: st.opening };
    const sc = { base: 'W3', layout: st.slide, opening: st.opening, maker, H, W: st.W, D, board: st.board, back: st.back, ...F(front) };
    try { sliding = LOOPS.WF.build(sc); sliding.boxes.forEach((b, i) => builds.push({ u: b.u, x: b.x, w: b.w, doors: 0, layout: 'O' })); }
    catch (e) { why.push(e.message); }
    boxes = builds.map((b) => ({ x: b.x, w: b.w, doors: 0 }));
  }

  // each front type on these pieces: offered, or refused with why
  const fronts = TYPES.map((t) => {
    const id = typeKey(t), F0 = FINISHES[t.finish], sw = offFor({ carcass, front: id });
    const out = { id, finish: t.finish, glass: t.glass, label: t.glass ? `Glass in an aluminium frame, ${GLASSES[t.glass].label.toLowerCase()}` : F0.label, family: F0.family, ok: !sw, why: sw ? [switchWhy(sw)] : [] };
    if (!out.ok) return out;
    try {
      const refused = [];
      if (kind === 'hinged') for (const fb of layers.facade.boxes) { if (!fb.value) continue; const u = LOOPS.WF.build(cfgFor(fb, fb.value, t)); for (const r of u.refused ?? []) refused.push(`box ${fb.i + 1}: ${r}`); }
      else { const u = LOOPS.WF.build({ base: 'W3', layout: st.slide, opening: st.opening, maker, H, W: st.W, D, ...F(t) }); refused.push(...(u.refused ?? [])); }
      if (st.loft) for (const b of boxes) { const c = loftFor(b, t); if (c) { const u = LOOPS.WF.build(c); for (const r of u.refused ?? []) refused.push(`the loft: ${r}`); } }
      if (refused.length) { out.ok = false; out.why = [...new Set(refused)]; }
    } catch (e) { out.ok = false; out.why = [e.message]; }
    return out;
  });
  st.front = typeKey(front);
  const frontNow = fronts.find((f) => f.id === st.front);
  if (frontNow && !frontNow.ok) why.push(...frontNow.why);

  // ---- the lofts
  const lofts = [];
  if (st.loft) for (const b of boxes) { const c = loftFor(b, front); if (!c) { why.push(`no loft is made ${b.w} mm wide`); continue; } try { lofts.push({ u: LOOPS.WF.build(c), x: b.x, w: b.w }); } catch (e) { why.push(`the loft: ${e.message}`); } }

  // ---- 4. internals: each box's purpose (refused ones with why), then each bay by hand
  const checks = [];
  const pieces = [], drills = [];
  builds.forEach((b, i) => {
    const want = s.internals?.[i] ?? {};
    const purposes = Object.keys(WM.PURPOSES).map((k) => { const c = composePurpose(b.u, k, want.lift ? { lift: want.lift } : {}); return { value: k, label: WM.PURPOSES[k].label, about: WM.PURPOSES[k].for, ok: !c.refused, why: c.refused ? [c.refused] : [] }; });
    const purpose = (purposes.find((p) => p.value === want.purpose && p.ok) ?? purposes.find((p) => p.value === 'everyday' && p.ok) ?? purposes.find((p) => p.ok))?.value ?? null;
    let m = b.u, int = null;
    const box = { i, label: kind === 'hinged' ? layers.facade.boxes[i].label : `Box ${i + 1}, ${b.w} mm, behind the doors`, purpose: { label: WM.WLABELS.purpose, options: purposes, value: purpose, ...(want.purpose && want.purpose !== purpose ? { changed: `${WM.PURPOSES[want.purpose]?.label ?? want.purpose} won't go in this box: ${WM.PURPOSES[purpose]?.label ?? 'none'}` } : {}) }, bays: [], why: [] };
    if (purpose) {
      const over = {}; for (const [k, v] of Object.entries(want.over ?? {})) if (v && typeof v === 'object') over[k] = v;
      int = layPurpose(b.u, purpose, over, want.lift ? { lift: want.lift } : {});
      m = merged(b.u, int);
      box.why = int.why ?? []; box.split = !!int.split; box.held = (int.held ?? []).map((h) => ({ for: h.for, must: !!h.must, held: !!h.held }));
      if (int.refused) box.why.unshift(int.refused);
      const bays = baysOf(b.u, !!int.split);
      box.bays = int.bays.map((bay, j) => {
        const spec = specOf(int.specs[j]), opts = {};
        for (const k of WM.BAY_KEYS) {
          if (k === 'drop' && !['hang', 'hang-shelves'].includes(spec.top)) continue;
          if (k === 'lock' && !spec.drawers) continue;
          opts[k] = { label: WM.BAY_LABELS[k], value: spec[k], options: Object.entries(WM.BAY_VALUES[k]).map(([v, label]) => {
            const val = k === 'drawers' ? Number(v) : k === 'lock' ? v === 'true' : v, f = specFits(b.u, { ...spec, [k]: val }, bays[j]);
            return { value: val, label, ok: f.ok || JSON.stringify(val) === JSON.stringify(spec[k]), why: f.ok ? [] : f.why };
          }) };
        }
        if (spec.top === 'lift') opts.lift = { label: WM.BAY_LABELS.lift, value: spec.lift, options: Object.entries(WM.BAY_VALUES.lift).map(([v, label]) => { const f = specFits(b.u, { ...spec, lift: v }, bays[j]); return { value: v, label, ok: f.ok || v === spec.lift, why: f.ok ? [] : f.why }; }) };
        return { i: j, words: specWords(spec), fit: bay.fit !== false, why: bay.why ?? [], changed: (int.overridden ?? []).includes(j), w: r0((bays[j]?.x1 ?? 0) - (bays[j]?.x0 ?? 0)), options: opts };
      });
      try { checks.push(...LOOPS.WI.check(m).map((r) => ({ ...r, where: `box ${i + 1}` }))); } catch { /* the internals' checks need a laid purpose */ }
    }
    layers.internals.boxes.push(box);
    try { checks.push(...LOOPS.WF.check(b.u).map((r) => ({ ...r, where: `box ${i + 1}` }))); } catch { /* a sliding box is checked with its wardrobe below */ }
    pieces.push(piece(m, b.x, 0, box.label, 'box'));
    drills.push({ label: `Box ${i + 1}`, ...drillOf(m) });
  });
  if (sliding) {
    try { checks.push(...LOOPS.WF.check(sliding).map((r) => ({ ...r, where: 'the sliding wardrobe' }))); } catch { /* */ }
    // the doors in their lanes and the tracks, drawn over the boxes (x from the wardrobe's left edge, y from the box's bottom)
    const lift = builds[0]?.u.plinth ?? WM.PLINTH;
    pieces.push({ x: 0, y: 0, label: 'Sliding doors', kind: 'doors', drawn: { t: 'slide', W: st.W, H, D, lift, tf: sliding.finish?.t ?? 18, sd: sliding.slides.map((d) => [d.x0, d.y0, d.w, d.h, d.z0]), tr: sliding.tracks.map((t) => t.box) } });
  }
  lofts.forEach((l, i) => {
    const top = (builds[0]?.u.plinth ?? WM.PLINTH) + H;
    pieces.push(piece(l.u, l.x, top, `Loft ${i + 1}, ${l.w} mm`, 'loft'));
    drills.push({ label: `Loft ${i + 1}`, ...drillOf(l.u) });
    try { checks.push(...LOOPS.WF.check(l.u).map((r) => ({ ...r, where: `loft ${i + 1}` }))); } catch { /* */ }
  });

  const musts = checks.filter((r) => r.severity === 'must' && !r.ok);
  const total = WM.PLINTH + H + (st.loft ? st.loftH : 0);
  const F1 = FINISHES[front.finish];
  return {
    ok: !why.length && !musts.length, why: [...why, ...musts.map((r) => `${r.where}: ${r.what ?? r.id}`)], kind: 'wardrobe', wardrobe: kind,
    loop: kind === 'hinged' ? 'W2' : 'W3', loops: WM.WARDROBE_BY_ID.get(kind).loops, live: WM.WARDROBE_BY_ID.get(kind).loops.every((l) => LIVE.has(l)),
    label: kind === 'hinged' ? `Hinged wardrobe, ${st.doors} shutter${st.doors > 1 ? 's' : ''}${st.loft ? ', with a loft' : ''}` : `Sliding wardrobe, ${st.slide} doors ${st.opening.toLowerCase()}${st.loft ? ', with a loft' : ''}`,
    state: st, layers, fronts, glass: front.glass ? { shades: GLASSES[front.glass].shades ?? null } : null,
    size: { W: st.W, H: total, D, box: H, plinth: WM.PLINTH },
    pieces, drills,
    look: { id: st.front, kind: F1.kind, t: F1.t, look: F1.look ?? null, frame: F1.frame ?? null, glass: front.glass ? { id: front.glass, look: GLASSES[front.glass].look ?? null } : null, fronts: [] },
    checks: checks.map((r) => ({ id: r.id, severity: r.severity, ok: r.ok, what: r.what ?? null, where: r.where })),
    rules: { run: WM.RUN, model: WM.WARDROBE_MODEL_VERSION },
  };
}
