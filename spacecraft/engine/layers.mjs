// SpaceCraft's units, built up in layers (PD, 11 Dec 2026: "We don't need the ready modules. We will build them up as
// layers. That's very, very important. That is why we built the whole V3 in the first place." And: "I select a carcase.
// Then I apply a facade ... and I can apply accessories accordingly and finish as well. It becomes my lab").
//
// A unit is four layers, picked in order, each offering only what the layers under it allow:
//   1. carcass      the box: base, base with a full top, sink, hob, no bottom, L corner, wall, chimney, wall corner, tall,
//                   loft; its height, depth and width, and its own variant where it has one (the no-bottom boxes, the
//                   loft on a wardrobe or a wall)
//   2. facade       how the front is divided (shutters, drawers, a lift-up, a pull-out) and its style (handle,
//                   G-profile, Gola, push), its hand
//   3. accessories  shelves, a partition, what goes in each drawer, the corner fitting, baskets, the drawer system's maker
//   5. material     the boards the box is made of (its 16 mm box board, its 6 mm back), PD 11 Dec 2026
//   4. front type   the board or glass the fronts are made of (laminate, acrylic, PU, membrane, mirror, glass in an
//                   aluminium frame); the shade is picked on top of it (the canvas keeps it, it changes no build)
// Every layer is SKU Creator V3's: its loops' rulebook and builder, released into engine/v3 (scripts/spacecraft-engine.mjs
// in V3), run here at request time, with V3's own checks. Nothing is a finished module. A choice that can't be made is
// refused with V3's why. No price (PD: pricing is a later loop).
import fs from 'node:fs';
import path from 'node:path';
import { LOOPS } from './v3/src/loop.mjs';
import { TYPES, typeKey, classOf, classAllows } from './v3/src/rules/fronts-offer.mjs';
import { FINISHES, GLASSES } from './v3/src/rules/finishes.mjs';
import { drawn } from './v3-units.mjs';

const HERE = import.meta.dirname;
const RELEASE = JSON.parse(fs.readFileSync(path.join(HERE, 'v3/release.json'), 'utf8'));
const LIVE = new Set(RELEASE.live);

// ---- the layer model is V3's (src/layer-model.mjs): the carcasses and which loops build each, the keys each layer
// picks, their labels, each carcass's configurations. What is switched off is V3's Availability screen's (src/switches.mjs)
import { CARCASSES, BY_ID, CARCASS_KEYS, FACADE_KEYS, ACCESSORY_KEYS, MATERIAL_KEYS, thinBack, LABELS, valueLabel, configsOf, distinct, same, sortVals } from './v3/src/layer-model.mjs';
import { boardsFor, defaultFor, homesOn } from './v3/src/rules/materials.mjs';
import { RULES as BASE_RULES } from './v3/src/rules/kitchen-base.mjs';
import { offFor, why as switchWhy } from './v3/src/switches.mjs';
export { CARCASSES, LABELS };

// the value a layer takes when the person hasn't picked one: the standard (Handle, Hettich, the usual height), else the first
const DEFAULT = { opening: 'Handle', maker: 'hettich', hand: 'L', H: [700, 720, 2032, 400], D: [560], partition: false, shelves: 1, on: 'wardrobe', top: 0 };
function pickDefault(k, vs) {
  if (vs.includes(null) && ['fitting', 'baskets'].includes(k)) return null;
  const d = DEFAULT[k];
  if (Array.isArray(d)) { const f = d.find((x) => vs.some((v) => same(v, x))); if (f !== undefined) return f; }
  else if (d !== undefined && vs.some((v) => same(v, d))) return d;
  return vs[0];
}

/** the carcasses, for the lab's first step */
export function carcasses() {
  return CARCASSES.map((c) => { const sw = offFor({ carcass: c.id }); return { id: c.id, label: c.label, about: c.about, room: c.room, cls: c.cls, loops: c.from.map((f) => f.loop), live: c.from.every((f) => LIVE.has(f.loop)), ok: !sw, why: sw ? [switchWhy(sw)] : [] }; });
}

/** a unit put together from its layers. s = { carcass, W, and any of the layer keys, fitout: [...], front, glassShade }.
 *  Returns the state as built (every layer's pick, defaults filled in), each layer's options (refused ones with why), the
 *  unit as SpaceCraft draws it, and V3's checks. */
export function compose(s = {}) {
  const car = BY_ID.get(s.carcass) ?? CARCASSES[0];
  const { all, labels, twins } = configsOf(car);
  const st = { carcass: car.id };
  // what V3's Availability has switched off: a configuration off as a whole (its carcass, a layout, a maker...) is left
  // out of what is picked, and its option is shown struck out with who switched it and why
  const confOf = (x) => ({ carcass: car.id, ...x.c });
  const carSwitch = offFor({ carcass: car.id });
  let C = all, Con = carSwitch ? all : all.filter((x) => !offFor(confOf(x)));
  if (!Con.length) Con = all;
  const layers = { carcass: { carcass: { label: 'Carcass', options: CARCASSES.map((c) => ({ value: c.id, label: c.label, about: c.about })), value: car.id } }, facade: {}, accessories: {} };
  // facade's layout first among the facade keys, but the carcass keys come before it (a height a layout isn't made at is
  // left out of the layout's offer rather than the other way round)
  // carcass and facade keys narrow in order; the accessories are offered from everything the facade allows (a corner
  // fitting and shelves are each other's alternatives), and the one the person just picked wins over the others
  const accOrder = [...(ACCESSORY_KEYS.includes(s.last) ? [s.last] : []), ...['fitting', 'baskets', 'shelves', 'partition', 'maker'].filter((k) => k !== s.last)];
  // a base box is made at any height in its range on its step (PD, 11 Dec 2026: 550 to 750 in 10 mm steps); its
  // configurations are checked at a few of them, so what a height offers is what the checked height at or under it offers,
  // and the unit is then built and checked at the height asked
  const HR = BASE_RULES.box.heightRange, HS = BASE_RULES.box.heightStep, HC = BASE_RULES.box.heights;
  const ranged = HR && all.length && all.every((x) => HC.includes(x.c.H));
  let Hwant = null, Hsel = null;
  if (ranged) {
    const h = Number(s.H) || BASE_RULES.box.H;
    Hwant = Math.min(HR[1], Math.max(HR[0], HR[0] + Math.round((h - HR[0]) / HS) * HS));
    Hsel = Math.max(...HC.filter((x) => x <= Hwant));
    s = { ...s, H: Hsel };
  }
  const order = [...CARCASS_KEYS.map((k) => ['carcass', k]), ...FACADE_KEYS.map((k) => ['facade', k]), ...accOrder.map((k) => ['accessories', k])];
  let Cf = null;
  const valuesIn = (list, k) => { const vs = sortVals(k, distinct(list, k)); if (vs.length && list.some((x) => x.c[k] === undefined)) vs.unshift(null); return vs; };
  for (const [layer, k] of order) {
    if (layer === 'accessories' && !Cf) Cf = C;
    const vs = valuesIn(C, k);
    if (!vs.length || (vs.length === 1 && vs[0] === null)) continue;
    const onVals = valuesIn(Con, k), isOn = (v) => onVals.some((o) => same(o, v));
    const pickFrom = onVals.length ? vs.filter(isOn) : vs;
    const want = s[k] !== undefined ? pickFrom.find((v) => same(v, s[k]) || (v !== null && String(v) === String(s[k]))) : undefined;
    const v = want !== undefined ? want : pickDefault(k, pickFrom);
    st[k] = v;
    const shown = layer === 'accessories' ? valuesIn(Cf, k) : vs;
    const options = shown.map((x) => {
      const o = { value: x, label: k === 'layout' ? labels.get(x) ?? x : valueLabel(k, x) };
      if (x !== null && !isOn(x) && vs.some((y) => same(y, x))) { const sw = offFor({ carcass: car.id, ...st, [k]: x }) ?? offFor({ carcass: car.id, [k]: x }); o.ok = false; o.off = true; o.why = [sw ? switchWhy(sw) : 'switched off with these layers']; }
      return o;
    });
    if (shown.length > 1 || layer !== 'accessories') layers[layer][k] = { label: LABELS[k], options, value: v, ...(want === undefined && s[k] !== undefined && s[k] !== null ? { changed: vs.some((y) => same(y, s[k]) || String(y) === String(s[k])) ? `${k === 'layout' ? labels.get(s[k]) ?? s[k] : valueLabel(k, s[k])} is switched off: ${k === 'layout' ? labels.get(v) ?? v : valueLabel(k, v)}` : `${valueLabel(k, s[k])} isn't made with these layers: ${valueLabel(k, v)}` } : {}) };
    const keep = (x) => (v === null ? x.c[k] === undefined : same(x.c[k], v));
    C = C.filter(keep); Con = Con.filter(keep);
  }
  // the height as asked (a base box): one control over its range and step, not an option per height
  if (ranged && layers.carcass.H) {
    if (st.H === Hsel) st.H = Hwant; else Hwant = st.H;   // the checked height was switched off: the height taken instead
    layers.carcass.H = { ...layers.carcass.H, value: st.H, range: HR, step: HS, checked: HC, standard: BASE_RULES.box.H };
  }
  // the accessories shown in their own order (not the order they were settled in)
  layers.accessories = Object.fromEntries(ACCESSORY_KEYS.filter((k) => layers.accessories[k]).map((k) => [k, layers.accessories[k]]));
  const loop = C[0]?.loop;
  const L = LOOPS[loop];
  // the width: what the configurations under these layers are made at (V3 makes every millimetre between)
  const ws = C.map((x) => x.c.W).filter((w) => typeof w === 'number');
  const range = ws.length ? [Math.min(...ws), Math.max(...ws)] : null;
  const W = Math.round(Number(s.W) || (range ? (range[0] <= 600 && range[1] >= 600 ? 600 : range[0]) : 600));
  st.W = W;
  layers.carcass.W = { label: 'Width', range, value: W };

  // ---- 4. the front type (and the glass twin layout where the type is the aluminium frame)
  const cls = classOf(loop);
  const fronts = TYPES.map((t) => {
    const allow = classAllows(cls, t, st.layout), sw = offFor({ carcass: car.id, ...pickKeys(st), front: typeKey(t) });
    return { id: typeKey(t), finish: t.finish, glass: t.glass, label: t.glass ? `Glass in an aluminium frame, ${GLASSES[t.glass].label.toLowerCase()}` : FINISHES[t.finish].label, family: FINISHES[t.finish].family, ok: allow.ok && !sw, why: !allow.ok ? [allow.why] : sw ? [switchWhy(sw)] : [], ...(sw ? { off: true } : {}) };
  });
  const wantFront = fronts.find((f) => f.id === s.front && !f.off) ?? fronts.find((f) => f.id === 'laminate' && !f.off) ?? fronts.find((f) => f.ok) ?? fronts.find((f) => f.id === 'laminate');
  st.front = wantFront.id;

  const build = (front, over = {}) => {
    const t = { finish: front.finish, glass: front.glass };
    let layout = over.layout ?? st.layout;
    // a loft's frame goes over its board layout (WF); a kitchen unit's is its glass layout
    if (FINISHES[t.finish]?.kind === 'frame' && loop !== 'W1' && twins.has(`${loop}|${layout}`)) layout = twins.get(`${loop}|${layout}`);
    const base = { ...C[0]?.c, ...pickKeys(st), ...over, layout, W };
    delete base.fitout;
    const fit = Array.isArray(s.fitout) ? s.fitout : null;
    if (fit && fit.some(Boolean)) base.fitout = fit;
    const c = { ...base, base: loop, ...t };
    const u = loop === 'W1' ? LOOPS.WF.build(c) : LOOPS.FX.build(c);
    const checks = loop === 'W1' ? LOOPS.WF.check(u) : LOOPS.FX.check({ ...u, c });
    const musts = checks.filter((r) => !r.ok && r.severity === 'must').filter((r) => r.id !== 'FX.offer' || !classAllows(cls, t, layout).ok);
    return { u, c, checks, refused: [...new Set([...(u.refused ?? []), ...musts.map((r) => r.what ?? r.rule ?? r.id)])] };
  };
  // each front type on these layers: offered, or refused with why
  for (const f of fronts) if (f.ok) { try { const b = build(f); if (b.refused.length) { f.ok = false; f.why = b.refused; } } catch (e) { f.ok = false; f.why = [e.message]; } }
  // each way of dividing the front at this size: made, or refused with why (the person sees why a layout isn't there)
  if (layers.facade.layout) for (const o of layers.facade.layout.options) {
    if (same(o.value, st.layout)) { o.ok = true; continue; }
    const Co = all.filter((x) => same(x.c.layout, o.value) && CARCASS_KEYS.every((k) => x.c[k] === undefined || same(x.c[k], k === 'H' && ranged ? Hsel : st[k])));
    if (!Co.length) { o.ok = false; o.why = [`not made at ${CARCASS_KEYS.filter((k) => st[k] !== undefined).map((k) => valueLabel(k, st[k])).join(', ')}`]; continue; }
    const wo = Co.map((x) => x.c.W); const lo = Math.min(...wo), hi = Math.max(...wo);
    o.ok = W >= lo && W <= hi; if (!o.ok) o.why = [`made ${lo} to ${hi} mm wide`];
  }

  let b;
  try { b = build(wantFront); } catch (e) { return { ok: false, state: st, layers, fronts, why: [e.message], loop }; }
  const u = b.u;
  // what goes in each drawer: the unit says what each drawer takes (top drawer first)
  const drawers = [...(u.drawers ?? [])].sort((a, z) => z.y0 - a.y0);
  if (drawers.length && drawers.some((d) => d.fitOptions?.length)) layers.accessories.fitout = { label: LABELS.fitout, drawers: drawers.map((d, i) => ({ i, h: Math.round(d.h ?? 0), options: d.fitOptions ?? [], value: (Array.isArray(s.fitout) ? s.fitout[i] : null) ?? null })) };
  if (typeof u.shelvesMax === 'number' && layers.accessories.shelves) layers.accessories.shelves.options = layers.accessories.shelves.options.filter((o) => o.value <= u.shelvesMax);
  // ---- 5. the material: the box board, and the back board where the unit has a 6 mm back. Each board of the job is
  // offered unless V3's Availability has it off on this kind of unit; the default is PD's where he set one (the sink
  // unit's BWP), else the one most used last year; last year's homes go with each
  layers.material = {};
  for (const key of MATERIAL_KEYS) {
    if (key === 'back' && !thinBack(u)) continue;
    const def = defaultFor(car.id, key);
    const options = boardsFor(key).map((bd) => {
      const sw = carSwitch ? null : offFor({ carcass: car.id, [key]: bd.id });
      return { value: bd.id, label: bd.label, about: bd.about, homes: homesOn(car.id, bd.id), default: def.value === bd.id ? def.src : null, ok: !sw, ...(sw ? { off: true, why: [switchWhy(sw)] } : {}) };
    });
    const on = options.filter((o) => o.ok);
    if (!on.length) { b.refused.push(`${LABELS[key]}: every board is switched off on the ${car.label.toLowerCase()}`); st[key] = null; continue; }
    const want = on.find((o) => o.value === s[key]), v = (want ?? on.find((o) => o.value === def.value) ?? on[0]).value;
    st[key] = v;
    layers.material[key] = { label: LABELS[key], options, value: v, default: { value: def.value, src: def.src, note: def.note },
      ...(s[key] && !want ? { changed: `${valueLabel(key, s[key])} is ${options.some((o) => o.value === s[key]) ? 'switched off here' : 'not a board for this'}: ${valueLabel(key, v)}` } : {}) };
  }
  const glass = wantFront.glass ? { shades: GLASSES[wantFront.glass].shades ?? null, value: s.glassShade ?? null } : null;
  const offNow = carSwitch ?? offFor({ carcass: car.id, ...pickKeys(st), front: wantFront.id });
  if (offNow) b.refused.unshift(switchWhy(offNow));
  return {
    ok: !b.refused.length, why: b.refused, off: !!offNow, loop, live: LIVE.has(loop), cls,
    label: `${car.label}, ${((l) => (/^[A-Z] /.test(l) ? l : l[0].toLowerCase() + l.slice(1)))(String(labels.get(st.layout) ?? st.layout))}`,
    state: st, layers, fronts, glass,
    size: { W: u.W, H: u.H, D: u.D ?? u.depth, lift: drawn(u).lift },
    drawn: drawn(u, true),
    finish: u.finish ?? null,
    // how the canvas draws the fronts: the type's look and frame, its glass, and each front's own (an aluminium frame's
    // drawers and fillers are board), in the order of drawn.f
    look: { id: wantFront.id, kind: FINISHES[wantFront.finish].kind, t: FINISHES[wantFront.finish].t, look: FINISHES[wantFront.finish].look ?? null, frame: FINISHES[wantFront.finish].frame ?? null,
      glass: wantFront.glass ? { id: wantFront.glass, look: GLASSES[wantFront.glass].look ?? null } : null,
      fronts: (u.fronts ?? []).map((f) => (f.finish?.kind === 'frame' ? 'frame' : 'board')) },
    checks: b.checks.map((r) => ({ id: r.id, severity: r.severity, ok: r.ok, what: r.what ?? null })),
    notes: u.notes ?? [],
    drill: drillOf(u),
  };
}
// the unit's drilling as V3's builder placed it, for the module playground's drilling panel (PD, 13 Dec 2026: "One side of
// the canvas should just show the drill patterns coming up"): each side panel's holes (u from its front edge, v up from
// its bottom), groove and notches, every other part's holes, and the parts. Typical positions, not a CID or machine file.
export function drillOf(u) {
  const side = (s) => (s ? { holes: s.holes ?? [], groove: s.groove ?? null, notches: s.notches ?? [], symmetric: !!s.symmetric } : null);
  const box = (b) => (Array.isArray(b) ? b.map((x) => Math.round(x * 10) / 10) : null);
  return {
    H: u.H, D: u.D ?? u.depth, W: u.W, t: u.t ?? null, drilling: u.drilling ?? null,
    side: u.side ? { L: side(u.side.L), R: side(u.side.R) } : null,
    holes: (u.holes ?? []).map((h) => ({ part: h.part, purpose: h.purpose, dia: h.dia, depth: h.depth })),
    parts: (u.parts ?? []).map((p) => ({ id: p.id, role: p.role ?? null, name: p.name ?? p.id, board: p.board ?? null, box: box(p.box) })),
  };
}
const pickKeys = (st) => Object.fromEntries([...CARCASS_KEYS, ...FACADE_KEYS, ...ACCESSORY_KEYS, ...MATERIAL_KEYS].filter((k) => st[k] !== undefined && st[k] !== null).map((k) => [k, st[k]]));
