// SKU Creator V3: the page. A loop's unit in 3D at any configuration it builds (layout, opening, maker, height, width; K2's
// blind side, door, corner fitting and baskets too),
// with its checks and side panels; the loop's tests; and the modules it covers. Runs the same builder and checks as the
// loop (/src/unit.mjs, /src/checks.mjs, /src/rules/kitchen-base.mjs, /src/makers.mjs), so what is seen is what is tested.
import { RULES, widthsFor, isDrawerLayout, counterAt, partitionAllowed, partitionMinWidth } from '/src/rules/kitchen-base.mjs';
import { MAKERS } from '/src/makers.mjs';
import { buildUnit } from '/src/unit.mjs';
import { checkUnit } from '/src/checks.mjs';
import { createView } from '/view3d.js';
import { sideSheet, HOLE_COLOURS, HOLE_WORDS, layoutIcon } from '/sheets.js';
import { frontsOf } from '/src/unit.mjs';
import { shaped, cfgOf } from '/src/k2shape.mjs';
import { buildLUnit } from '/src/lunit.mjs';
import { checkL } from '/src/checks-l.mjs';
import { LRULES } from '/src/rules/kitchen-lcorner.mjs';
import { checkGola } from '/src/checks-gola.mjs';
import { checkSink, SINK_RULES } from '/src/checks-sink.mjs';
import { cfgOf as k4cfg, widthsOf as k4widths, shapeOf as k4shape } from '/src/k4cfg.mjs';
import { cfgOf as k5cfg, widthsOf as k5widths, shapeOf as k5shape, rulesOf as k5rules, FAMILIES as K5FAM } from '/src/k5cfg.mjs';
import { checkNoBottom } from '/src/checks-nobottom.mjs';
import { cfgOf as wallcfg, widthsOf as wallwidths, heightsOf as wallheights, rulesOf as wallrules, isOpen as wallOpen } from '/src/wallcfg.mjs';
import { checkWall, checkGolaWall, checkLift } from '/src/checks-wall.mjs';
import { cornerLayouts, buildWallCorner, checkWallCornerUnit } from '/src/wallcorner.mjs';
import { cfgOf as tallcfg, widthsOf as tallwidths, heightsOf as tallheights, rulesOf as tallrules, shaped as tallshaped } from '/src/tallcfg.mjs';
import { checkTall } from '/src/checks-tall.mjs';
import { cfgOf as loftcfg, widthsOf as loftwidths, heightsOf as loftheights, rulesOf as loftrules, shaped as loftshaped } from '/src/loftcfg.mjs';
import { checkLoft } from '/src/checks-loft.mjs';
import { LOFT } from '/src/rules/loft.mjs';
import { cfgOf as wardcfg, widthsOf as wardwidths, heightsOf as wardheights, depthsOf as warddepths, rulesOf as wardrules, shaped as wardshaped } from '/src/wardcfg.mjs';
import { layInternals, merged as intMerged, canSplit, baysOf, plansFor, layPurpose, purposesFor } from '/src/internals.mjs';
import { buildSliding, drawList } from '/src/sliding.mjs';
import { checkSlidingAll } from '/src/checks-sliding.mjs';
import { SLIDE, SLIDE_LAYOUTS } from '/src/rules/sliding.mjs';
import { checkInternals } from '/src/checks-internals.mjs';
import { PLANS, INT, planMin, PURPOSES, LIFTS, LIFT_MAKERS, TOPS, DROPS, UNDERS, SPLITS } from '/src/rules/internals.mjs';
import { checkWardrobe } from '/src/checks-wardrobe.mjs';
import { finishOf, FINISHES, GLASSES, TINTS, LACQUER } from '/src/rules/finishes.mjs';
import { hingeHook, finishUnit, finishSliding } from '/src/finish.mjs';
import { checkFinish } from '/src/checks-finish.mjs';
import { frontOver } from '/src/fronts.mjs';
import { TYPES as FX_TYPES, typeKey as fxKey, classOf as fxClass, classAllows as fxAllows } from '/src/rules/fronts-offer.mjs';
import { cfgOf as storecfg, widthsOf as storewidths, heightsOf as storeheights, depthsOf as storedepths, rulesOf as storerules, shaped as storeshaped, makersFor as storemakers } from '/src/storecfg.mjs';
import { checkStorage } from '/src/checks-storage.mjs';
import { STORE } from '/src/rules/storage.mjs';

const $ = (s) => document.querySelector(s);
const ESC = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const num = (x) => Number(x).toLocaleString('en-IN');
const [LAY1, LAY2, REC1, REC2, LIVE, REC6, LAY3, REC3, LAY4, REC4, LAY5, REC5, LAYW, REC7, REC8, REC9, REC10, REC11, LAYT, REC12, LAYL, RECW1, LAYWD, RECW2, RECWI, RECW3] = await Promise.all(['/data/k1-layouts.json', '/data/k2-layouts.json', '/data/loops/K1.json', '/data/loops/K2.json', '/data/live.json', '/data/loops/K6.json', '/data/k3-layouts.json', '/data/loops/K3.json', '/data/k4-layouts.json', '/data/loops/K4.json', '/data/k5-layouts.json', '/data/loops/K5.json', '/data/wall-layouts.json', '/data/loops/K7.json', '/data/loops/K8.json', '/data/loops/K9.json', '/data/loops/K10.json', '/data/loops/K11.json', '/data/tall-layouts.json', '/data/loops/K12.json', '/data/loft-layouts.json', '/data/loops/W1.json', '/data/wardrobe-layouts.json', '/data/loops/W2.json', '/data/loops/WI.json', '/data/loops/W3.json'].map((u) => fetch(u).then((r) => (r.ok ? r.json() : null))));
// the loops on the page: K1 the standard box, K2 the box with a full top
const LOOPS = { K1: { layouts: LAY1.layouts, rec: REC1, title: 'the standard kitchen base unit', short: 'K1 · standard box' }, K2: { layouts: LAY2?.layouts ?? [], rec: REC2, title: 'the kitchen base unit with a full top', short: 'K2 · full top' }, K3: { layouts: [...(LAY3?.rails ?? []).map((l) => ({ ...l, box: 'rails' })), ...(LAY3?.full ?? []).map((l) => ({ ...l, box: 'full' }))], rec: REC3, title: 'the kitchen base unit with a Gola channel', short: 'K3 · Gola' }, K4: { layouts: [...(LAY4?.sink ?? []).map((l) => ({ ...l, box: 'sink' })), ...(LAY4?.hob ?? []).map((l) => ({ ...l, box: 'hob' }))], rec: REC4, title: 'the sink and hob units, upright top rails', short: 'K4 · sink and hob' }, K5: { layouts: Object.entries(LAY5?.families ?? {}).flatMap(([fam, Ls]) => Ls.map((l) => ({ ...l, box: fam, label: `${K5FAM[fam].label}: ${l.label.toLowerCase()}` }))), rec: REC5, title: 'the base units with no bottom', short: 'K5 · no bottom' }, K6: { layouts: [{ key: 'L', label: 'L corner, 2 shutters', openings: { Handle: {}, 'G-profile': {} } }], rec: REC6, title: 'the kitchen base L corner unit', short: 'K6 · L corner' } };
// the wall loops (K7 to K11): their layouts from data/wall-layouts.json, built on the wall box
const WALL_LOOPS = { K7: { title: 'the kitchen wall unit', short: 'K7 · wall unit', rec: REC7 }, K8: { title: 'the Gola wall unit', short: 'K8 · wall, Gola', rec: REC8 }, K9: { title: 'the wall unit open underneath', short: 'K9 · wall, open under', rec: REC9 }, K10: { title: 'the wall corner units', short: 'K10 · wall corner', rec: REC10 }, K11: { title: 'the wall lift-ups', short: 'K11 · wall lift-up', rec: REC11 } };
for (const [k, v] of Object.entries(WALL_LOOPS)) if (LAYW?.loops?.[k]) LOOPS[k] = { ...v, layouts: k === 'K10' ? cornerLayouts(LAYW.loops[k]) : LAYW.loops[k].map((l) => ({ ...l, box: 'wall', ...(k === 'K11' ? { openings: { ...l.openings, Gola: { ...l.openings.Handle } } } : {}) })) };
if (LAYT?.loops?.K12) LOOPS.K12 = { title: 'the tall unit', short: 'K12 · tall unit', rec: REC12, layouts: LAYT.loops.K12.map((l) => ({ ...l, box: 'tall' })) };
LOOPS.K13 = { title: "the kitchen run's parts", short: 'K13 · the run', rec: null, layouts: [] }; // its own page, /run.html
if (LAYL?.loops?.W1) LOOPS.W1 = { title: 'the loft', short: 'W1 · loft', rec: RECW1, layouts: LAYL.loops.W1.map((l) => ({ ...l, box: 'loft' })) };
if (LAYWD?.loops?.W2) LOOPS.W2 = { title: 'the hinged wardrobe', short: 'W2 · hinged wardrobe', rec: RECW2, layouts: LAYWD.loops.W2.map((l) => ({ ...l, box: 'wardrobe' })) };
if (LAYWD?.loops?.W2) LOOPS.WI = { title: 'the wardrobe internals', short: 'WI · wardrobe internals', rec: RECWI, layouts: LAYWD.loops.W2.map((l) => ({ ...l, box: 'wardrobe' })) };
LOOPS.W3 = { title: 'the sliding wardrobe', short: 'W3 · sliding wardrobe', rec: RECW3, layouts: SLIDE_LAYOUTS };
// loop WF: the front type over W1, W2 or W3 (S.fbase), on the base's layouts (W1's A layouts are its aluminium frame here)
const RECWF = await fetch('/data/loops/WF.json').then((r) => (r.ok ? r.json() : null));
LOOPS.WF = { title: 'the wardrobe front types', short: 'WF · front types', rec: RECWF, get layouts() { const b = S.fbase ?? 'W2'; return b === 'W1' ? LOOPS.W1.layouts.filter((l) => !l.key.includes('A')) : b === 'W2' ? LOOPS.W2.layouts.filter((l) => l.key !== 'O') : SLIDE_LAYOUTS; } };
// loop W4: the storage unit, on W2's plinth with K1's rails (or a full top for the open units)
const [LAYS, RECW4] = await Promise.all(['/data/storage-layouts.json', '/data/loops/W4.json'].map((u) => fetch(u).then((r) => (r.ok ? r.json() : null))));
if (LAYS?.loops?.W4) LOOPS.W4 = { title: 'the storage unit', short: 'W4 · storage unit', rec: RECW4, layouts: LAYS.loops.W4.map((l) => ({ ...l, box: 'storage' })) };
const STORY = () => S.loop === 'W4';
const FIN = () => (S.loop === 'WF' ? finishOf(S.finish ?? 'laminate', S.glass ?? 'clear') : null);
// loop FX: the front type on any kitchen or storage unit (S.fx, '' for the unit's own laminate front); WF keeps the wardrobes
const FXON = () => ['K1', 'K2', 'K3', 'K4', 'K5', 'K6', 'K7', 'K8', 'K9', 'K10', 'K11', 'K12', 'W4'].includes(S.loop);
const fxType = (k) => { const [finish, glass = null] = String(k).split(':'); return { finish, glass }; };
const fxModel = (k) => frontOver(S.loop, (x = {}) => buildOf(layout(), x), { layout: layout().key, H: S.H, opening: S.opening }, fxType(k));
/** the front types a person is offered on this unit: the class's types (others never shown), each built, refused with why */
function fxCtl(btn) {
  if (!FXON()) return '';
  const cls = fxClass(S.loop), list = FX_TYPES.filter((t) => fxAllows(cls, t, layout().key).ok);
  const one = (t) => { const k = fxKey(t), u = fxModel(k), F = FINISHES[t.finish], label = t.glass ? `${GLASSES[t.glass].label} glass` : F.label.replace(/ \(.*\)$/, ''); return btn('fx', k, label, u.refused.length ? u.refused.join('; ') : ''); };
  const m = MODEL, f = m?.finish;
  return `<h3>Front type</h3><div class="row">${btn('fx', '', 'As built')}${list.map(one).join('')}</div>
    ${cls === 'kitchen-base' ? '<p class="small muted">A kitchen base unit takes nothing with glass (PD, 11 Dec 2026). A greyed type is refused on this unit; hover it for why.</p>' : '<p class="small muted">A greyed type is refused on this unit; hover it for why.</p>'}
    ${f ? `<p class="small muted">${ESC(f.label ?? '')}: ${f.t} mm fronts; heaviest ${Math.max(0, ...(m.fronts ?? []).filter((x) => x.kg != null).map((x) => x.kg))} kg${f.hinge ? `; hinges ${ESC(f.hinge)}` : ''}${m.lift?.picked ? `; lift ${ESC(m.lift.mech)} (power factor ${m.lift.pf})` : ''}.</p>` : ''}`;
}
const fcfg = (cfg) => (FIN() ? { ...cfg, hingesAtLeast: hingeHook(FIN()) } : cfg);
const fin = (u) => (FIN() ? finishUnit(u, FIN()) : u);
const finS = (s) => (FIN() ? finishSliding(s, FIN()) : s);
const TALLY = () => S.loop === 'K12';
const LOFTY = () => S.loop === 'W1' || (S.loop === 'WF' && S.fbase === 'W1');
const WARDY = () => S.loop === 'W2' || S.loop === 'WI' || (S.loop === 'WF' && (S.fbase ?? 'W2') === 'W2');
const INTY = () => S.loop === 'WI';
// loop WI: a bay set by hand over the purpose's (b1top, b2under ...), kept only while the purpose it was set on is picked
const INTOVER = () => { if (S.ovFor !== S.intent) return {}; const r = {}; for (const i of [0, 1]) { const x = {}; for (const f of ['top', 'drop', 'lift', 'drawers', 'lock', 'under', 'split']) { const v = S[`b${i + 1}${f}`]; if (v != null) x[f] = f === 'drawers' ? Number(v) : f === 'lock' ? v === 'true' : v; } if (Object.keys(x).length) r[i] = x; } return r; };
const plansOf = plansFor;
const SLIDY = () => S.loop === 'W3' || (S.loop === 'WF' && S.fbase === 'W3');
const TALL_H = [1936, 2032];
const WARD_H = wardheights();
const WALLY = () => !!WALL_LOOPS[S.loop];
const HEIGHTS = () => (STORY() ? storeheights(layout()) : WARDY() || SLIDY() ? wardheights() : LOFTY() ? loftheights() : TALLY() ? tallheights(layout()) : WALLY() ? wallheights(layout()) : RULES.box.heights);
let LAYOUTS = LAY1.layouts;
// a layout on K2's full-top box (K2's, or K3's bottle pull-out and blind corner): built and controlled as K2 builds it
const FULL = (L) => S.loop === 'K2' || (S.loop === 'K3' && L?.box === 'full');
const CHECK = (m) => ((S.loop === 'WF' || (FXON() && m.fx)) && m.pre ? [...CHECK0(m.pre).filter((r) => r.id !== 'K1.hinges'), ...checkFinish(m)] : CHECK0(m)); // WF: the base's checks on the unit as built, then the front type's
const CHECK0 = (m) => (STORY() ? ((L) => [...checkUnit(m, storerules(L, m.D)).filter((r) => !['K1.height.counter', 'K1.height'].includes(r.id)), ...checkStorage(m, L)])(LAYOUTS.find((l) => l.key === m.layout) ?? layout()) : SLIDY() ? checkSlidingAll(m) : INTY() ? checkInternals(m, m.internals) : WARDY() ? [...checkUnit(m, wardrules(LAYOUTS.find((l) => l.key === m.layout) ?? layout())).filter((r) => !['K1.height.counter', 'K1.height'].includes(r.id)), ...checkWardrobe(m)] : LOFTY() ? [...checkUnit(m, loftrules(LAYOUTS.find((l) => l.key === m.layout) ?? layout())).filter((r) => !['K1.height.counter', 'K1.height'].includes(r.id)), ...checkLoft(m)] : TALLY() ? ((L) => [...checkUnit(m, tallrules(L)).filter((r) => r.id !== 'K1.height.counter'), ...checkTall(m, tallheights(L))])(LAYOUTS.find((l) => l.key === m.layout) ?? layout()) : S.loop === 'K10' ? checkWallCornerUnit(m, LAYOUTS.find((l) => l.key === m.layout) ?? layout()) : WALLY() ? ((L) => [...checkUnit(m, wallrules(L)).filter((r) => r.id !== 'K1.height.counter' && !((['K8', 'K9'].includes(S.loop) || m.opening === 'Gola') && r.id === 'K2.top')), ...checkWall(m, wallheights(L)), ...(S.loop === 'K8' || (S.loop === 'K11' && m.opening === 'Gola') ? checkGolaWall(m) : []), ...(S.loop === 'K11' ? checkLift(m) : [])])(LAYOUTS.find((l) => l.key === m.layout) ?? layout()) : S.loop === 'K5' ? [...checkUnit(m, k5rules(LAYOUTS.find((l) => l.box === m.family && l.key === m.layout))), ...(m.opening === 'Gola' ? checkGola(m) : []), ...(m.top === 'upright' ? checkSink(m).filter((r) => r.id === 'K4.rails') : []), ...checkNoBottom(m)] : S.loop === 'K3' ? [...checkUnit(m), ...checkGola(m)] : S.loop === 'K4' ? [...checkUnit(m, SINK_RULES), ...(m.opening === 'Gola' ? checkGola(m) : []), ...checkSink(m)] : checkUnit(m));
const WIDTHS = (key) => (STORY() ? storewidths(LAYOUTS.find((l) => l.key === key) ?? layout()) : SLIDY() ? (() => { const L = LAYOUTS.find((l) => l.key === key) ?? layout(); return { kind: 'range', min: L.widths.min, max: L.widths.max, step: 1, usual: L.widths.usual }; })() : WARDY() ? wardwidths(LAYOUTS.find((l) => l.key === key) ?? layout()) : LOFTY() ? loftwidths(LAYOUTS.find((l) => l.key === key) ?? layout()) : TALLY() ? tallwidths(LAYOUTS.find((l) => l.key === key) ?? layout()) : WALLY() ? wallwidths(layout()) : S.loop === 'K4' ? k4widths(key) : S.loop === 'K5' ? k5widths(layout()) : widthsFor(key));
// a layout's name in the address: K5's carry their family, their keys repeat across families
const LKEY = (l) => (S.loop === 'K5' ? `${l.box}~${l.key}` : l.key);
const FITS = RULES.corner.fittings;
const S = { fitout: [], fx: '', loop: 'K1', li: 0, shelves: 1, partition: false, blind: 'L', door: 'run', fitting: '', baskets: 0, lfit: '', opening: 'Handle', maker: 'hettich', H: RULES.box.H, W: 600, hand: 'L', view: 'corner', fronts: true, boxes: true, hardware: true, holes: true, purpose: true, dims: true, explode: 0, open: 0 };
// a configuration in the address (#K1/[D/D/D]g/Handle/hettich/700/600) opens there
// (split before decoding: a layout key such as [D/(S|S)] has a slash in it, encoded in the address)
const fromHash = () => {
  const p = location.hash.slice(1).split('/').map((x) => { try { return decodeURIComponent(x); } catch { return x; } });
  if (!LOOPS[p[0]]) return;
  S.loop = p[0]; LAYOUTS = LOOPS[S.loop].layouts;
  const li = LAYOUTS.findIndex((l) => LKEY(l) === p[1]); if (li >= 0) S.li = li;
  if (['Handle', 'G-profile', 'None', 'Gola', 'Push'].includes(p[2])) S.opening = p[2];
  if (MAKERS[p[3]]) S.maker = p[3];
  if (Number(p[4]) > 0) S.H = Number(p[4]);
  if (Number(p[5]) > 0) S.W = Number(p[5]);
  if (FULL(LAYOUTS[S.li])) {
    if (['L', 'R'].includes(p[6])) S.blind = p[6];
    if (p[7] === 'run' || RULES.corner.doors.includes(Number(p[7]))) S.door = p[7] === 'run' ? 'run' : Number(p[7]);
    S.fitting = FITS[p[8]] ? p[8] : '';
    if (Number(p[9]) >= 0) S.baskets = Number(p[9]);
  }
  if (['K4', 'K5'].includes(S.loop) && ['L', 'R'].includes(p[6])) { if (LAYOUTS[S.li]?.key === 'B:S') S.blind = p[6]; else S.hand = p[6]; }
  if (S.loop === 'K6') { S.lfit = p[6] === 'carousel' ? 'carousel' : ''; if (Number(p[7]) >= 0) S.shelves = Number(p[7]); }
};
if (location.hash === '#canvas') queueMicrotask(() => showTab('board'));
fromHash();
const layout = () => LAYOUTS[S.li];
const openingsOf = (L) => Object.keys(L.openings);
const nearestOf = (list, v) => list.reduce((p, q) => (Math.abs(q - v) < Math.abs(p - v) ? q : p));
const fixWidth = () => {
  if (S.loop === 'K6') { if (!['Handle', 'G-profile'].includes(S.opening)) S.opening = 'Handle'; S.W = Math.min(LRULES.widths[1], Math.max(S.lfit ? LRULES.carousel.minCarcass : LRULES.widths[0], Math.round(S.W))); return; }
  const L = layout(), w = WIDTHS(L.key);
  if (!HEIGHTS().includes(S.H)) S.H = HEIGHTS().reduce((a, h) => (Math.abs(h - S.H) < Math.abs(a - S.H) ? h : a), HEIGHTS()[0]);
  if (!L.openings[S.opening]) S.opening = openingsOf(L)[0];
  if (w.kind === 'standard') S.W = nearestOf(w.list, S.W);
  else S.W = Math.min(w.max, Math.max(w.min, Math.round(S.W)));
  if (!FULL(L)) return;
  if (L.key === 'O' && S.baskets) S.W = nearestOf(RULES.basket.widths, S.W);
  if (L.key === 'B:S') {
    if (S.door === 'run' && S.W - RULES.box.D - RULES.corner.clear < RULES.corner.runDoorMin) S.door = 450;
    if (S.fitting && (S.door === 'run' || !FITS[S.fitting].doors.includes(Number(S.door)))) S.door = FITS[S.fitting].doors[0];
  }
};
fixWidth();
const sub = () => { $('#sub').innerHTML = `Loop ${S.loop}: ${LOOPS[S.loop].title} ${LIVE?.loops?.some((l) => l.id === S.loop) ? '<span class="pill live">live</span>' : '<span class="pill">not live yet</span>'}`; };
sub();
/** a K2 configuration from the page's state (or a layout and its own settings, for the picker and the canvas) */
const k2c = (L, o = {}) => ({ layout: L.key, opening: L.openings[o.opening ?? S.opening] ? o.opening ?? S.opening : openingsOf(L)[0], maker: o.maker ?? S.maker, H: o.H ?? S.H, W: o.W ?? S.W, hand: o.hand ?? S.blind, door: o.door ?? S.door, fitting: ('fitting' in o ? o.fitting : S.fitting) || null, shelves: o.shelves ?? S.shelves, baskets: o.baskets ?? S.baskets });
/** build a unit of the loop on the page */
const buildOf = (L, o = {}) => {
  if (S.loop === 'K4') { const c = { layout: L.key, opening: L.openings[o.opening ?? S.opening] ? o.opening ?? S.opening : openingsOf(L)[0], maker: o.maker ?? S.maker, H: o.H ?? S.H, W: o.W ?? S.W, hand: L.key === 'B:S' ? o.blind ?? S.blind : o.hand1 ?? S.hand, fitout: o.fitout ?? S.fitout }; return buildUnit(k4shape(L, c), k4cfg(c)); }
  if (STORY()) {
    // loop W4: the depth first (it sets the runner), then a maker whose runner fits it, at a height the layout is made at
    const Ds = storedepths(L), D = Ds.includes(o.D ?? S.D) ? o.D ?? S.D : Ds[0], Ms = storemakers(L, D), Hs = storeheights(L);
    const c = { layout: L.key, opening: L.openings[o.opening ?? S.opening] ? o.opening ?? S.opening : openingsOf(L)[0], maker: Ms.includes(o.maker ?? S.maker) ? o.maker ?? S.maker : Ms[0], H: Hs.includes(o.H ?? S.H) ? o.H ?? S.H : Hs[0], W: o.W ?? S.W, D, hand: o.hand1 ?? S.hand, shelves: o.shelves ?? S.shelves };
    return buildUnit(storeshaped(L, c), storecfg(c, L), storerules(L, D));
  }
  if (SLIDY()) {
    // loop W3: two or three bare boxes bolted together, the tracks and the doors; the internals (loop WI's) in every box
    const op = L.openings[o.opening ?? S.opening] ? o.opening ?? S.opening : 'Inset', D = SLIDE.depths.includes(o.D ?? S.D) ? o.D ?? S.D : SLIDE.depths[0];
    const sw = finS(buildSliding({ doors: Number(L.key), opening: op, maker: o.maker ?? S.maker, H: WARD_H.includes(o.H ?? S.H) ? o.H ?? S.H : 2000, W: Math.min(L.widths.max, Math.max(L.widths.min, o.W ?? S.W)), D }));
    // the boxes bare behind their doors: the internals are loop WI's own tab (PD, 11 Dec 2026: where there are shutters and
    // fronts, no option to see the internals)
    const models = sw.boxes.map((b) => b.u);
    return { ...sw, label: L.label, makerName: MAKERS[sw.maker].name, list: drawList(sw, models), holes: models.flatMap((m) => m.holes), side: models[0].side, parts: models.flatMap((m) => m.parts), fronts: sw.slides, drawers: [], moving: [], baskets: [], shelvesMax: 0, basketsMax: 0 }; // what the page's other panels read, empty
  }
  if (WARDY()) {
    const c = { layout: L.key, opening: openingsOf(L)[0], maker: o.maker ?? S.maker, H: WARD_H.includes(o.H ?? S.H) ? o.H ?? S.H : 2000, W: o.W ?? S.W, D: warddepths(L).includes(o.D ?? S.D) ? o.D ?? S.D : warddepths(L)[0], hand: o.hand1 ?? S.hand }, u = buildUnit(wardshaped(L, c), fcfg(wardcfg(c)), wardrules(L));
    if (!INTY()) return fin(u);
    // loop WI: the bare box, then its internals composed from the purpose by their own logic, a bay set by hand where asked
    const nb = o.nbays ?? S.nbays;
    return intMerged(u, layPurpose(u, o.purpose ?? S.intent ?? 'everyday', o.over ?? INTOVER(), { ...(nb && nb !== 'auto' ? { bays: Number(nb) } : {}), lift: o.lift ?? S.liftmk ?? 'hettich' }));
  }
  if (LOFTY()) { const on = o.on ?? S.on ?? 'wardrobe', c = { layout: L.key, opening: L.openings[o.opening ?? S.opening] ? o.opening ?? S.opening : openingsOf(L)[0], maker: o.maker ?? S.maker, H: LOFT.heights.includes(o.H ?? S.H) ? o.H ?? S.H : 720, W: o.W ?? S.W, D: LOFT.depths[on].includes(o.D ?? S.D) ? o.D ?? S.D : LOFT.depths[on][0], on, top: L.key.includes('A') ? 0 : o.top ?? S.top ?? 0, hand: o.hand1 ?? S.hand, shelves: o.shelves ?? S.shelves }; return fin(buildUnit(loftshaped(L, c), fcfg(loftcfg(c)), loftrules(L))); }
  if (TALLY()) { const c = { layout: L.key, opening: L.openings[o.opening ?? S.opening] ? o.opening ?? S.opening : openingsOf(L)[0], maker: o.maker ?? S.maker, H: tallheights(L).includes(o.H ?? S.H) ? o.H ?? S.H : tallheights(L).at(-1), W: o.W ?? S.W, hand: o.hand1 ?? S.hand, shelves: o.shelves ?? S.shelves }; return buildUnit(tallshaped(L, c), tallcfg(c), tallrules(L)); }
  if (WALLY()) { const c = { layout: L.key, opening: L.openings[o.opening ?? S.opening] ? o.opening ?? S.opening : openingsOf(L)[0], maker: o.maker ?? S.maker, H: wallheights(L).includes(o.H ?? S.H) ? o.H ?? S.H : wallheights(L)[0], W: o.W ?? S.W, hand: o.hand1 ?? S.hand, shelves: o.shelves ?? S.shelves }; if (S.loop === 'K10') return buildWallCorner(L, { ...c, H: wallheights({ key: 'S' }).includes(c.H) ? c.H : 592, doors: o.doors }); return buildUnit(L, wallcfg({ ...c, aqua: S.loop === 'K9', shelves: S.loop === 'K11' ? 0 : c.shelves }), wallrules(L)); }
  if (S.loop === 'K5') { const c = { box: L.box, layout: L.key, opening: L.openings[o.opening ?? S.opening] ? o.opening ?? S.opening : openingsOf(L)[0], maker: o.maker ?? S.maker, H: o.H ?? S.H, W: o.W ?? S.W, hand: L.key === 'B:S' ? o.blind ?? S.blind : o.hand1 ?? S.hand, fitout: o.fitout ?? S.fitout }; const u = buildUnit(k5shape(L, c), k5cfg(c)); u.family = L.box; u.golaChanged = L.openings[c.opening]?.changed ?? null; return u; }
  if (S.loop === 'K6') return buildLUnit({ doors: o.doors, W: o.W ?? S.W, H: o.H ?? S.H, opening: o.opening ?? S.opening, maker: o.maker ?? S.maker, shelves: o.shelves ?? S.shelves, fitting: ('fitting' in o ? o.fitting : S.lfit) || null });
  if (!FULL(L) && !o.k2) return buildUnit(L, { W: o.W ?? S.W, H: o.H ?? S.H, opening: o.opening ?? S.opening, maker: o.maker ?? S.maker, hand: o.hand1 ?? S.hand, shelves: o.shelves ?? S.shelves, partition: o.partition ?? (S.partition && partitionAllowed(L.key, o.W ?? S.W)), fitout: o.fitout ?? S.fitout });
  const c = k2c(L, o); if (L.key !== 'B:S') { delete c.hand; delete c.door; delete c.fitting; }
  return buildUnit(shaped(L, c), cfgOf(c));
};
// what goes in a drawer, in words; and the two whole stacks the canvas can show (as the loop builds them)
const FIT_WORDS = { cutlery: 'Cutlery tray', plate: 'Plate rack', thali: 'Thali inlet', cupsaucer: 'Cup and saucer inlet', 'basket:thali': 'SS thali basket', 'basket:cupsaucer': 'SS cup and saucer basket', 'basket:plain': 'SS basket' };
const stack = (u, kind) => {
  const top = [...u.drawers].sort((a, b) => b.y0 - a.y0), pick = (d, list) => list.find((k) => d.fitOptions.includes(k)) ?? null;
  if (kind === 'inserts') return top.map((d, i) => (i === 0 ? pick(d, ['cutlery']) : pick(d, i % 2 ? ['plate', 'thali', 'cupsaucer'] : ['cupsaucer', 'thali', 'plate'])));
  if (kind === 'baskets') return top.map((d, i) => (i === 0 ? pick(d, ['cutlery']) : pick(d, i === top.length - 1 ? ['basket:thali', 'basket:plain'] : ['basket:cupsaucer', 'basket:plain'])));
  return [];
};
const iconW = (L) => (L.key === 'B:S' ? 1100 : L.key === 'P' ? 200 : 600);

const VIEW = createView($('#canvas'), $('#labels'));
let MODEL = null;
// loop WI shows the internals alone (PD, 11 Dec 2026: "give me the internals based on what the configuration of the door is,
// but don't show the door"): the doors, their hinges and handles and the holes only they need are left out of the drawing
const DOOR_HOLES = new Set(['hinge cup', 'hinge plate', 'handle']);
const doorless = (m) => { const keep = (h) => !DOOR_HOLES.has(h.purpose), side = (x) => x && { ...x, holes: x.holes.filter(keep) };
  return { ...m, fronts: (m.fronts ?? []).filter((f) => f.kind !== 'door'), moving: (m.moving ?? []).filter((f) => f.kind !== 'door'), holes: (m.holes ?? []).filter(keep), side: m.side && { ...m.side, L: side(m.side.L), R: side(m.side.R) } }; };
const SHOWN = (m) => (m && INTY() ? doorless(m) : m);
const opts = () => ({ ...S, fronts: S.fronts && !INTY(), skin: RULES.finish.skin, band: RULES.finish.edgeBand, member: () => MAKERS[S.maker].member, drawer: () => MAKERS[S.maker] });

/** loop WF's controls: the unit it is laid over, the front type and its glass, and what the type changes on this unit */
function finCtl(btn, m) {
  const F = FIN(), f = m?.finish, R = m?.refused ?? [], fr = (m?.kind === 'sliding' ? m.slides : m?.fronts ?? []).filter((x) => x.kg != null);
  const words = { drilled: 'a drilled handle', profile: 'a pull along its edge, nothing drilled', gprofile: 'a G-profile', push: 'a push latch' };
  return `<h3>Front type, laid over</h3><div class="row">${btn('fbase', 'W1', 'W1 · loft')}${btn('fbase', 'W2', 'W2 · hinged wardrobe')}${btn('fbase', 'W3', 'W3 · sliding wardrobe')}</div>
    <h3>Front type</h3><div class="row">${Object.entries(FINISHES).map(([k, x]) => btn('finish', k, x.label + (x.added ? ' (added)' : ''))).join('')}</div>
    ${F.kind === 'frame' ? (() => {
      // the glass by kind, then its shade where it has shades (PD, 11 Dec 2026: tinted and fluted the same tints, lacquered its colours)
      const g = F.glass, kb = (k, x) => `<button type="button" data-k="glass" data-v="${k}" aria-pressed="${g.kind === k}">${ESC(x.label)}</button>`;
      const hex = (c) => `#${c.toString(16).padStart(6, '0')}`, shades = GLASSES[g.kind].shades;
      const sw = shades ? shades.map((sh) => { const X = g.kind === 'lacquered' ? LACQUER[sh] : TINTS[sh]; return `<button type="button" class="sw" data-k="glass" data-v="${g.kind}:${sh}" aria-pressed="${g.shade === sh}" title="${ESC(X.label)}${X.brands ? ` (${X.brands.join(', ')})` : ''}"><i style="background:${hex(X.look.color)}"></i>${g.kind === 'lacquered' ? '' : ESC(X.label)}</button>`; }).join('') : '';
      return `<h3>Glass</h3><div class="row">${Object.entries(GLASSES).map(([k, x]) => kb(k, x)).join('')}</div>${shades ? `<h3>${ESC(GLASSES[g.kind].label)} shade: ${ESC(g.label)}</h3><div class="row swatches">${sw}</div><p class="small muted">${shades.length} shades, Nucleus's enabled shutter glasses. ${g.kind === 'lacquered' ? 'Colours on screen are by name, not matched.' : 'The shade changes the colour only.'}</p>` : ''}`;
    })() : ''}
    ${R.length ? `<p class="small"><b>Refused by rule:</b> ${ESC(R.join('; '))}</p>` : ''}
    ${f ? `<p class="small muted">${f.t} mm${F.glass ? `, ${ESC(F.glass.label.toLowerCase())} glass ${F.glass.mm} mm in a ${F.frame.face} mm frame` : ''}; ${f.edge.band ? `a ${f.edge.mm} mm band all round` : F.kind === 'frame' ? 'the frame its own edge' : 'wrapped, no band'}; made up to ${F.max.w} x ${F.max.h}. ${f.hinge ? `Hinges: ${ESC(f.hinge)}${f.cup ? ', cups drilled' : ', nothing drilled in the front'}.` : `Track: ${ESC(m.track?.name ?? 'none carries it')}${m.track ? ` (${m.track.kg} kg)` : ''}.`} Handle: ${words[f.handle] ?? 'none'}.${F.added ? " Not in PD's list: added from what homes chose." : ''}</p>
    <table><thead><tr><th>Front</th><th class="n">Size</th><th class="n">kg</th><th class="n">Hinges</th></tr></thead><tbody>${fr.map((x) => `<tr><td>${ESC(x.name)}${x.finish && x.finish.id !== f.id ? ` (${ESC(x.finish.label.toLowerCase())}, a mixed front)` : ""}</td><td class="n">${Math.round(x.w)} × ${Math.round(x.h)}</td><td class="n">${x.kg}</td><td class="n">${x.hinges?.length ?? ''}</td></tr>`).join('')}</tbody></table>` : ''}`;
}
function controls() {
  if (S.loop === 'K6') return controlsL();
  const L = layout(), w = WIDTHS(L.key), K2 = FULL(L), K4 = ['K4', 'K5'].includes(S.loop), K5 = S.loop === 'K5', m = MODEL;
  const btn = (k, v, label, dis = '') => `<button type="button" data-k="${k}" data-v="${v}" aria-pressed="${String(S[k]) === String(v)}"${dis ? ` disabled title="${ESC(dis)}"` : ''}>${ESC(label)}</button>`;
  const icon = (x) => { const op = x.openings[S.opening] ? S.opening : openingsOf(x)[0], Wi = iconW(x); return layoutIcon(frontsOf(K5 ? k5shape(x, { opening: op, hand: S.blind }) : K4 ? k4shape(x, { opening: op, hand: S.blind }) : FULL(x) ? shaped(x, k2c(x, { opening: op })) : x, op, Wi, S.H, 'L', RULES.box.D, FULL(x) && x.key === 'B:S' && S.door !== 'run' ? { E: Number(S.door) } : {}), S.H, Wi); };
  const runOk = S.W - RULES.box.D - RULES.corner.clear >= RULES.corner.runDoorMin;
  $('#ctl').innerHTML = `
    <h3>Loop</h3><div class="row">${Object.entries(LOOPS).map(([k, l]) => `<button type="button" data-loop="${k}" aria-pressed="${S.loop === k}">${ESC(l.short)}</button>`).join('')}</div>
    ${S.loop === 'WF' ? finCtl(btn, m) : ''}
    ${fxCtl(btn)}
    <h3>${INTY() ? 'Door layout (it sets the bays; the doors are not drawn: loop WF puts them on)' : 'Front layout'}</h3>
    <div class="lays">${LAYOUTS.map((x, i) => `<button type="button" class="lay" data-li="${i}" aria-pressed="${i === S.li}">${icon(x)}<b>${ESC(x.label)}</b></button>`).join('')}</div>
    ${INTY() ? '' : `<h3>Opening</h3><div class="row">${openingsOf(L).map((o) => btn('opening', o, o === 'None' ? 'Open, no front' : o)).join('')}</div>`}
    ${K4 && L.key === 'B:S' ? `<h3>Blind side</h3><div class="row">${btn('blind', 'L', 'Blind on the left')}${btn('blind', 'R', 'Blind on the right')}</div><p class="small muted">Nucleus's door, W − ${RULES.box.D + RULES.corner.clear}; ${K5 ? 'no corner fitting in these units' : 'no corner fitting under a sink'}.</p>` : ''}
    ${K2 && L.key === 'B:S' ? `<h3>Blind side</h3><div class="row">${btn('blind', 'L', 'Blind on the left')}${btn('blind', 'R', 'Blind on the right')}</div>
      <h3>Door</h3><div class="row">${btn('door', 'run', `Nucleus's (W − ${RULES.box.D + RULES.corner.clear})`, runOk ? '' : `from ${RULES.corner.runDoorMin + RULES.box.D + RULES.corner.clear} mm wide`)}${RULES.corner.doors.map((d) => btn('door', d, `${d} with a blind panel`)).join('')}</div>
      <h3>Corner fitting</h3><div class="row">${btn('fitting', '', 'None')}${Object.entries(FITS).map(([k, f]) => btn('fitting', k, f.name.replace('Hettich ', ''), S.W < f.minCarcass ? `from ${f.minCarcass} mm` : '')).join('')}</div>
      <p class="small muted">${S.fitting ? `${ESC(FITS[S.fitting].name)}, article ${FITS[S.fitting].article}: takes a ${FITS[S.fitting].doors.join(' or ')} mm door; a wider unit keeps it with a longer blind panel.` : "Hettich's Magic Corner and CargoMan, the corner fittings HomeLane sells."}</p>` : ''}
    <h3>${STORY() ? "The order's maker and drawer system" : WARDY() || SLIDY() ? 'The maker and drawer system' : "The kitchen's maker and drawer system"}</h3><div class="row">${Object.entries(MAKERS).map(([k, x]) => btn('maker', k, x.name, STORY() && m && !storemakers(L, m.D).includes(k) ? `no ${x.name} runner fits ${m.D} deep (${STORE.inside(m.D)} mm inside)` : '')).join('')}</div>
    <p class="small muted">${ESC(MAKERS[S.maker].system)}${MAKERS[S.maker].tier ? ` · ${MAKERS[S.maker].tier === 'premium' ? "Hettich's premium platform" : "Hettich's standard platform"}` : ''}${MAKERS[S.maker].softClose ? ` · soft close: ${ESC(MAKERS[S.maker].softClose)}` : ''}</p>
    ${MAKERS[S.maker].sells ? `<p class="small muted">HomeLane sells: ${ESC(MAKERS[S.maker].sells.homelane.join('; '))}. DesignCafe: ${ESC(MAKERS[S.maker].sells.designcafe.join('; '))} (Nucleus).</p>` : ''}
    <h3>Carcass height</h3><div class="row">${HEIGHTS().map((h) => btn('H', h, `${h}`)).join('')}</div>
    <p class="small muted">${STORY() ? `The carcass on the 32 mm grid, on W2's ${STORE.plinth.h} mm plinth: ${(m?.H ?? S.H) + STORE.plinth.h} mm overall (Nucleus's base is the same 100). ${L.top === 'full' ? 'A full top' : 'Two flat top rails'}, a back.</p>
    <h3>Depth</h3><div class="row">${storedepths(L).map((d) => btn('D', d, `${d}`)).join('')}</div><p class="small muted">The depths homes bought it at; a drawer unit's depth sets its runner (${m?.drawers.length ? `${m.runnerLength} mm here` : 'no drawers here'}).</p><p class="small muted">` : SLIDY() ? `The carcass on the 32 mm grid, on a 100 mm plinth: ${S.H + 100} mm overall. One box a door, ${m?.boxes ? m.boxes.map((b) => b.w).join(' + ') : ''} mm, bolted together.</p>
    <h3>Depth</h3><div class="row">${SLIDE.depths.map((d) => btn('D', d, `${d}`)).join('')}</div>
    <p class="small muted">The boxes bare behind the doors: their internals are loop WI's own tab.</p><p class="small muted">` : WARDY() ? `The carcass on the 32 mm grid, on a 100 mm plinth: ${S.H + 100} mm overall (Nucleus's 2,100 is 2,000 here).</p>
    ${warddepths(L).length > 1 ? `<h3>Depth</h3><div class="row">${warddepths(L).map((d) => btn('D', d, `${d}`)).join('')}</div>` : ''}
    ${INTY() && m ? (() => {
      const int = m.internals, bare = { ...m, parts: m.parts.filter((p) => !int.parts.includes(p)) }, pp = purposesFor(bare), b2 = (k, v, label, on, dis = '') => `<button type="button" data-k="${k}" data-v="${v}" aria-pressed="${on}"${dis ? ` disabled title="${ESC(dis)}"` : ''}>${ESC(label)}</button>`, sub = (t) => `<p class="small muted" style="margin:6px 0 2px">${t}</p>`;
      const bay = (i) => { const s = int.specs[i], f = (k, opts) => `<div class="row">${Object.entries(opts).map(([v, l]) => b2(`b${i + 1}${k}`, v, l, String(s[k]) === String(v))).join('')}</div>`;
        return `<h3>${int.split ? (i ? 'Right bay' : 'Left bay') : 'The bay'}${int.overridden?.includes(i) ? ', set by hand' : ''}</h3><p class="small">${ESC(int.bays[i].words)}</p>${sub('Top half')}${f('top', TOPS)}${['hang', 'hang-shelves'].includes(s.top) ? f('drop', DROPS) : ''}${s.top === 'lift' ? f('lift', LIFT_MAKERS) : ''}${sub('Drawers first')}${f('drawers', { 0: 'None', 1: 'One', 2: 'Two', 3: 'Three' })}${s.drawers ? f('lock', { false: 'No lock', true: 'The top one locks' }) : ''}${sub('Under them')}${f('under', UNDERS)}${sub('Where the halves meet')}${f('split', SPLITS)}${int.bays[i].why.length ? `<p class="small muted">${ESC(int.bays[i].why.join('; '))}</p>` : ''}`; };
      const pb = (pick) => Object.entries(PURPOSES).filter(([, p]) => pick(p)).map(([k, p]) => b2('intent', k, p.label, S.intent === k, pp.refused[k] ? `This box refuses it: ${pp.refused[k]}` : '')).join('');
      const lifted = int.specs.some((x) => x.top === 'lift') || PURPOSES[S.intent]?.holds.some((h) => h.what === 'lift');
      return `<h3>Purpose</h3><div class="row">${pb((p) => !p.value)}</div>${sub('The least to make: mostly shelves, no drawers or fittings')}<div class="row">${pb((p) => p.value)}</div>
      ${lifted ? `${sub("The lift: the customer's choice")}<div class="row">${Object.entries(LIFT_MAKERS).map(([k, l]) => b2('liftmk', k, l, (S.liftmk ?? 'hettich') === k)).join('')}</div><p class="small muted">${ESC(LIFTS[S.liftmk ?? 'hettich'].name)}: ${ESC(LIFTS[S.liftmk ?? 'hettich'].bands.map(([a, b]) => `${a} to ${b}`).join(', '))} inside${LIFTS[S.liftmk ?? 'hettich'].sold ? `; ${ESC(LIFTS[S.liftmk ?? 'hettich'].sold)}` : ''}. Where it won't go, the other maker's, and why.</p>` : ''}
      <p class="small muted">${ESC(PURPOSES[S.intent]?.for ?? '')}.${int.refused ? ` This box refuses it (${ESC(int.refused)}); shown is the nearest it holds.` : ''}</p>
      ${int.held ? `<p class="small">${int.held.map((h) => `${h.held ? 'Holds' : 'Not held'}: ${ESC(h.for)}${h.must ? '' : ' (a want)'}`).join('<br>')}</p>` : ''}
      ${int.why?.length ? `<p class="small muted">${ESC(int.why.join('; '))}</p>` : ''}
      <h3>Bays</h3><div class="row">${b2('nbays', 'auto', 'As the purpose picks', (S.nbays ?? 'auto') === 'auto')}${b2('nbays', '1', 'One bay', S.nbays === '1')}${b2('nbays', '2', 'Two bays', S.nbays === '2', canSplit(bare) ? '' : 'a divider needs a box at least 800 wide with two doors')}</div>
      ${int.specs.map((_, i) => bay(i)).join('')}${int.overridden?.length ? `<div class="row">${b2('ovFor', '', 'Back to the purpose', false)}</div>` : ''}
      <p class="small muted">Composed from the purpose by the internals' own rules: the split and each zone solved onto the 32 mm grid, each piece drilled where it lands. Set a bay by hand and the rest stays the purpose's.</p>`; })() : ''}<p class="small muted">` : LOFTY() ? `On the 32 mm grid, ${LOFT.heights[0]} to ${LOFT.heights.at(-1)} (Nucleus's 400 to 1,300). No legs.</p>
    <h3>Sits</h3><div class="row">${btn('on', 'wardrobe', 'On a wardrobe')}${btn('on', 'wall', 'Over the kitchen, hung')}</div>
    <h3>Depth</h3><div class="row">${LOFT.depths[S.on ?? 'wardrobe'].map((d) => btn('D', d, `${d}`)).join('')}</div>
    ${L.key.includes('A') ? '' : `<h3>Top filler</h3><div class="row">${[0, 100, 200, 300].map((x) => btn('top', x, x ? `${x}` : 'None')).join('')}</div><p class="small muted">A frame loft's top, scribed to the ceiling (Nucleus 100, up to 300).</p>`}<p class="small muted">` : TALLY() ? `On the 32 mm grid: 1,920 and 1,940 as 1,936, 2,040 as 2,032${L.key === 'S' ? ', the mid-tall 1,300 as 1,296' : ''}. On ${RULES.box.legs} mm legs.` : WALLY() ? `On the 32 mm grid: ${L.key === 'OM' ? "the microwave's 450 as 464" : '600 as 592, 700 as 720, 900 as 912'}. Hung on two hangers.` : `On the 32 mm grid. Counter at ${counterAt(S.H)} mm on ${RULES.box.legs} mm legs.`}</p>
    <h3>Width <b>${num(S.W)} mm</b></h3>
    ${w.kind === 'standard' || (L.key === 'O' && S.baskets) ? `<div class="row">${(w.kind === 'standard' ? w.list : RULES.basket.widths).map((x) => btn('W', x, `${x}`)).join('')}</div><p class="small muted">${L.key === 'P' ? 'A pull-out: standard widths only.' : 'With baskets: the basket\'s own widths only.'}</p>`
      : `<input type="range" data-r="W" min="${w.min}" max="${w.max}" step="1" value="${S.W}">
    <p class="small muted">Any width from ${w.min} to ${w.max} mm, in 1 mm steps.</p>
    ${w.usual.length ? `<div class="row">${w.usual.map((x) => btn('W', x, `${x}`)).join('')}</div><p class="small muted">The usual sizes.</p>` : ''}`}
    ${K2 && (L.key === 'O' || L.key === '[O/D]') ? `<h3>Wicker baskets</h3><div class="row">${[0, 1, 2, 3].map((n) => n <= (m?.basketsMax ?? 0) ? btn('baskets', n, n ? `${n}` : 'None') : `<button type="button" disabled title="the open space holds ${m?.basketsMax}">${n}</button>`).join('')}</div><p class="small muted">On telescopic channels, at ${RULES.basket.widths.join(' or ')} mm wide.</p>` : ''}
    ${K5 ? `<h3>Shelves</h3><p class="small muted">None, as Nucleus builds these: ${L.box === 'cylinder' ? 'the gas cylinder stands on the floor' : /^sink/.test(L.box) ? 'the bowl and its pipes take the space' : 'the civil platform behind carries its own shelf'}.</p>` : K4 && m?.back === 'none' ? '<h3>Shelves</h3><p class="small muted">None under a sink: the bowl and its pipes take the space.</p>' : ''}
    ${!WARDY() && !K5 && !(K4 && m?.back === 'none') && ((m?.doors.length && !m?.corner?.fitting) || (K2 && L.key === 'O' && !S.baskets) || (WALLY() && L.key === 'O') || (STORY() && /O$/.test(L.key)) || TALLY() || LOFTY()) ? `<h3>Shelves</h3><div class="row">${[0, 1, 2, 3].map((n) => n <= MODEL.shelvesMax ? btn('shelves', n, `${n}`) : `<button type="button" disabled title="this door zone holds ${MODEL.shelvesMax}">${n}</button>`).join('')}</div>
      <p class="small muted">On pins, spread through the door zone; this unit holds up to ${MODEL.shelvesMax}.</p>
      ${!K2 && !K4 && !STORY() && L.key.includes('(S|S)') ? `<h3>Centre partition</h3><div class="row">${partitionAllowed(L.key, S.W) ? `${btn('partition', 'false', 'None')}${btn('partition', 'true', 'Partition')}` : `<span class="small muted">From ${partitionMinWidth()} mm wide (300 mm a bay)</span>`}</div>` : ''}` : ''}
    ${!INTY() && !K2 && (L.key === 'S' || (STORY() && ['A', '[D/S]'].includes(L.key))) ? `<h3>Hinged</h3><div class="row">${btn('hand', 'L', 'Left')}${btn('hand', 'R', 'Right')}</div>` : ''}
    <h3>Show</h3><div class="row">${[...(INTY() ? [] : ['fronts']), 'boxes', 'hardware', 'holes', 'dims'].map((k) => `<label class="cb"><input type="checkbox" data-c="${k}" ${S[k] ? 'checked' : ''}> ${({ fronts: 'Fronts', boxes: 'Drawer boxes', hardware: 'Fittings', holes: 'Holes', dims: 'Sizes' })[k]}</label>`).join('')}</div>
    ${!K2 && !STORY() && m?.drawers.length ? `<h3>In the drawers</h3>${[...m.drawers].sort((a, b) => b.y0 - a.y0).map((d, i) => `<p class="small" style="margin:6px 0 2px">${i === 0 ? 'Top drawer' : i === m.drawers.length - 1 ? 'Bottom drawer' : 'Middle drawer'}, ${d.h} mm front</p><div class="row">${[null, ...d.fitOptions].map((k) => `<button type="button" data-fit="${i}" data-fv="${k ?? ''}" aria-pressed="${(S.fitout[i] ?? null) === k}">${k ? FIT_WORDS[k] : 'Nothing'}</button>`).join('')}</div>`).join('')}
      <p class="small muted">Hettich's cutlery tray and steel inlets sit in the drawer box; a stainless steel basket (Hettich CargoTech M, or Tyrox's in a Tyrox kitchen) takes the box's place on its own channels. Only what fits each drawer is offered.</p>` : ''}
    <h3>Take apart</h3><input type="range" data-r="explode" min="0" max="1" step="0.01" value="${S.explode}">
    <h3>${INTY() ? 'Open the drawers and pull-outs' : 'Open the fronts'}</h3><div class="row"><button type="button" data-play="unit">${PLAY.unit ? 'Stop' : 'Play: open and close'}</button></div><input type="range" data-r="open" min="0" max="1" step="0.01" value="${S.open}">`;
  $('#viewbar').innerHTML = [['corner', '¾ view'], ['front', 'Front'], ['left', 'Inside, left side'], ['top', 'Top']].map(([k, l]) => `<button type="button" data-view="${k}" aria-pressed="${S.view === k}">${l}</button>`).join('');
}

function infoS() {
  const m = MODEL, rs = CHECK(m);
  $('#legend').innerHTML = Object.entries(HOLE_COLOURS).filter(([p]) => m.boxes.some((b) => b.u.side.L.holes.some((h) => h.purpose === p) || b.u.side.R.holes.some((h) => h.purpose === p)) || m.holes.some((h) => h.purpose === p)).map(([p, c]) => `<span><i style="background:${c}"></i>${ESC(HOLE_WORDS[p] ?? p)}</span>`).join('');
  $('#info').innerHTML = `
    <h3>${ESC(m.label)} · ${ESC(m.opening)}</h3>
    <p class="small muted">${m.W} × ${m.H + 100} × ${m.D} mm overall · ${m.boxes.length} boxes of ${m.boxes.map((b) => b.w).join(', ')} mm on a 100 mm plinth · ${m.behind} mm inside behind the doors' lanes</p>
    <h3>The rules on this wardrobe</h3>
    <ul class="chk">${rs.map((r) => `<li class="${r.ok ? '' : r.severity === 'must' ? 'bad' : 'warn'}" title="${ESC(r.id)}">${ESC(r.what)}</li>`).join('')}</ul>
    <h3>The doors</h3><table><thead><tr><th>Door</th><th class="n">Size</th><th>Lane</th></tr></thead><tbody>${m.slides.map((d) => `<tr><td>${ESC(d.name)}</td><td class="n">${d.w} × ${d.h}</td><td>${d.lane ? 'back' : 'front'}</td></tr>`).join('')}</tbody></table>
    <h3>The tracks</h3><p class="small">${m.tracks.map((t) => `${ESC(t.name)}, ${t.len} mm`).join('; ')}. Lanes ${SLIDE.track.lane} mm deep, ${m.opening === 'Inset' ? `${SLIDE.track.inset} behind the box front` : `${SLIDE.track.inset} in front of it`} (assumed until the system's maker is chosen).</p>
    <p class="small muted">Door sizes are Nucleus's formulas on a 16 mm box. Hole positions are typical, not a CID.</p>`;
}

function info() {
  if (SLIDY()) return infoS();
  if (S.loop === 'K6' || (S.loop === 'K10' && layout().key === 'L')) return infoL(); // an L carcass, K6's or the wall's
  const m = MODEL, rs = CHECK(m);
  const lm = SHOWN(m), legend = Object.entries(HOLE_COLOURS).filter(([p]) => lm.side.L.holes.some((h) => h.purpose === p) || lm.holes.some((h) => h.purpose === p)).map(([p, c]) => `<span><i style="background:${c}"></i>${ESC(HOLE_WORDS[p] ?? p)}</span>`).join('');
  $('#legend').innerHTML = legend;
  $('#info').innerHTML = `
    <h3>${ESC(m.label)} · ${ESC(m.opening)}</h3>
    <p class="small muted">${m.W} × ${m.H} × ${m.D} mm · ${m.top === 'full' ? 'full top · ' : ''}${ESC(m.makerName)}${m.drawers.length ? `, ${m.runnerLength} mm runners` : ''} · ${STORY() ? `${m.H + STORE.plinth.h} mm overall on a ${STORE.plinth.h} mm plinth` : `counter at ${counterAt(m.H)} mm`}</p>
    <h3>The rules on this unit</h3>
    <ul class="chk">${rs.map((r) => `<li class="${r.ok ? '' : r.severity === 'must' ? 'bad' : 'warn'}" title="${ESC(r.id)}">${ESC(r.what)}</li>`).join('')}</ul>
    ${m.corner ? `<h3>The corner</h3><p class="small">Door ${m.corner.door} mm, hinged on the ${m.corner.side === 'L' ? 'left' : 'right'}; ${m.corner.blind} mm blind${m.fronts.some((f) => f.kind === 'panel') ? ', behind a blind corner panel' : ', behind the next run'}.${m.corner.fitting ? ` ${ESC(m.corner.name)} (${m.corner.article}) on ${m.corner.sideHoles} holes in the side panel and ${m.corner.holes} in the bottom and top; its numbers assumed until Hettich's drawings come.` : ''}</p>` : ''}
    ${(m.fitout ?? []).some(Boolean) ? `<h3>In the drawers</h3><p class="small">${m.fitout.filter(Boolean).map((f) => `${ESC(f.drawer)}: ${ESC(f.name ?? f.key)}${f.article ? ` (${f.article})` : ''}, ${f.w} × ${f.l} × ${f.h} mm${f.compartments ? `, ${f.compartments} compartments` : ''}${f.holds ? `, holds ${ESC(f.holds)}` : ''}${f.fit ? '' : ` <b>does not fit: ${ESC(f.why)}</b>`}`).join('<br>')}</p>` : ''}
    ${m.pullout ? `<h3>The pull-out</h3><p class="small">A rack ${m.pullout.width} mm wide in ${m.pullout.rack.tiers} tiers, on runners at ${m.pullout.runs.join(' and ')} mm; the kitchen's maker's rack, its numbers assumed.</p>` : ''}
    ${(m.baskets ?? []).some((b) => b.fit) ? `<h3>Baskets</h3><p class="small">${m.baskets.filter((b) => b.fit).length} wicker basket(s), ${m.baskets[0].w} mm wide, on channels at ${m.baskets.filter((b) => b.fit).map((b) => b.g).join(', ')} mm${m.shelfOver ? '; a fixed shelf over the drawer closes it in' : ''}.</p>` : m.shelfOver ? '<h3>Over the drawer</h3><p class="small">A fixed shelf over the drawer, the open space above it.</p>' : ''}
    ${m.doors.length || (m.top === 'full' && !m.moving.length) ? `<h3>Inside</h3><p class="small">${m.shelves.filter((x) => x.fit).length ? `${m.shelves.filter((x) => x.fit).length} shel${m.shelves.length > 1 ? 'ves' : 'f'} at ${m.shelves.filter((x) => x.fit).map((x) => x.y0).join(', ')} mm, each with ${m.shelves.filter((x) => x.fit).map((x) => x.positions.length).join(', ')} pin positions` : 'No shelves'}${m.partition ? `; a centre partition, two bays of ${(m.W - 2 * m.t - RULES.partition.board) / 2} mm` : ''}${m.shelf && m.partition ? '; a fixed shelf under the drawer holds it' : ''}.</p>` : ''}
    <h3>Fronts</h3><p class="small">${m.fronts.length ? m.fronts.map((f) => `${({ door: 'door', drawer: 'drawer', pullout: 'pull-out front', filler: 'filler', return: 'return filler', panel: 'blind corner panel' })[f.kind] ?? f.kind} ${f.w} × ${f.h}`).join(', ') + ' mm' : 'None: an open unit'}${m.drawers.length ? `; drawer boxes ${m.drawers.map((d) => `${d.box.w} wide, ${d.box.h} high`).join(', ')} mm` : ''}</p>
    ${m.shifts.length ? `<h3>On the grid</h3><table><thead><tr><th>What</th><th class="n">Wanted</th><th class="n">Grid</th><th class="n">Moves</th></tr></thead><tbody>${m.shifts.map((s) => `<tr><td>${ESC(s.what)}</td><td class="n">${s.wanted}</td><td class="n">${s.at ?? 'none'}</td><td class="n">${s.shift ?? ''}</td></tr>`).join('')}</tbody></table>` : ''}
    <h3>The side panels</h3>
    <div class="sheets">${sideSheet(m.side.L, { H: m.H, D: m.depth ?? m.D, side: 'L', px: 250, from: m.sideFrom ?? 0 })}${sideSheet(m.side.R, { H: m.H, D: m.depth ?? m.D, side: 'R', px: 250, from: m.sideFrom ?? 0 })}</div>
    <p class="small muted">${m.side.L.part === m.side.R.part ? 'One part: the right side is the left turned top to bottom.' : 'Two different parts.'} Drilled only for what is fixed to it: its joints${m.drawers.length ? ', its runners' : ''}${m.doors.length ? ', the hinge plates of the doors hung on it' : ''}${m.shelf ? ', the fixed shelf' : ''}. Every hole on the 32 mm grid (${m.rows.join(', ')} mm from the front, every 32 up from ${m.lines[0]} mm), so a fitting lands in the same place on every unit. Hole positions are typical, not a CID.</p>`;
}

// ---------- loop K6: the L corner's own controls and panel (its carcass is not the straight box's)
const L_ICON = (fit) => `<svg viewBox="0 0 60 60" width="48" height="48" aria-hidden="true"><path d="M4 4 H56 V30 H30 V56 H4 Z" fill="#e9e4db" stroke="#6b6459"/>${fit ? '<path d="M17 17 L17 2 A15 15 0 1 0 32 17 Z" transform="translate(0 0)" fill="#c9ced4" stroke="#7d838b"/>' : '<path d="M8 8 H52 V26 H26 V52 H8 Z" fill="none" stroke="#9a8f7f" stroke-dasharray="3 2"/>'}<path d="M30 30 H56 M30 30 V56" stroke="#6b4a33" stroke-width="3"/></svg>`;
function controlsL() {
  const m = MODEL, C = LRULES.carousel;
  const btn = (k, v, label, dis = '') => `<button type="button" data-k="${k}" data-v="${v}" aria-pressed="${String(S[k]) === String(v)}"${dis ? ` disabled title="${ESC(dis)}"` : ''}>${ESC(label)}</button>`;
  $('#ctl').innerHTML = `
    <h3>Loop</h3><div class="row">${Object.entries(LOOPS).map(([k, l]) => `<button type="button" data-loop="${k}" aria-pressed="${S.loop === k}">${ESC(l.short)}</button>`).join('')}</div>
    ${fxCtl(btn)}
    <h3>Inside</h3>
    <div class="lays"><button type="button" class="lay" data-k="lfit" data-v="" aria-pressed="${!S.lfit}">${L_ICON(false)}<b>Shelves</b></button><button type="button" class="lay" data-k="lfit" data-v="carousel" aria-pressed="${S.lfit === 'carousel'}"${S.W < C.minCarcass ? ` disabled title="from ${C.minCarcass} mm"` : ''}>${L_ICON(true)}<b>Cargo ¾ carousel</b></button></div>
    <p class="small muted">${S.lfit ? `${ESC(C.name)}, article ${C.article}: two trays ${C.dia} mm across, each turning on its own bearing (no centre pole), the upper one on a fixed L shelf; the cut-out quarter at the door. Its size is assumed from Hettich's Arena Style for 800 and 900 corners.` : 'Nucleus BLC2S: an L-shaped adjustable shelf (homes bought one).'}</p>
    <h3>Opening</h3><div class="row">${btn('opening', 'Handle', 'Handle')}${btn('opening', 'G-profile', 'G-profile')}</div>
    <h3>The kitchen's maker</h3><div class="row">${Object.entries(MAKERS).map(([k, x]) => btn('maker', k, x.name)).join('')}</div>
    <p class="small muted">The hinges are the maker's; the carousel is Hettich's in any kitchen until another maker's is sold.</p>
    <h3>Carcass height</h3><div class="row">${RULES.box.heights.map((h) => btn('H', h, `${h}`)).join('')}</div>
    <p class="small muted">On the 32 mm grid. Counter at ${counterAt(S.H)} mm on ${RULES.box.legs} mm legs.</p>
    <h3>Width of each arm <b>${num(S.W)} mm</b></h3>
    <input type="range" data-r="W" min="${S.lfit ? C.minCarcass : LRULES.widths[0]}" max="${LRULES.widths[1]}" step="1" value="${S.W}">
    <p class="small muted">Both arms the same, any width from ${LRULES.widths[0]} to ${LRULES.widths[1]} mm in 1 mm steps; each arm ${LRULES.D} mm deep.</p>
    <div class="row">${LRULES.usual.map((x) => btn('W', x, `${x}`)).join('')}</div><p class="small muted">The usual sizes (most of what homes bought).</p>
    ${S.lfit ? '' : `<h3>Shelves</h3><div class="row">${[0, 1, 2, 3].map((n) => n <= m.shelvesMax ? btn('shelves', n, `${n}`) : `<button type="button" disabled title="this door zone holds ${m.shelvesMax}">${n}</button>`).join('')}</div><p class="small muted">L-shaped, on pins in the end panels, spread through the door zone as in a shutter unit, clear of the hinge plates, one pin position above and below each; this unit holds up to ${m.shelvesMax}.</p>`}
    <h3>Show</h3><div class="row">${['fronts', 'hardware', 'holes', 'dims'].map((k) => `<label class="cb"><input type="checkbox" data-c="${k}" ${S[k] ? 'checked' : ''}> ${({ fronts: 'Fronts', hardware: 'Fittings', holes: 'Holes', dims: 'Sizes' })[k]}</label>`).join('')}</div>
    <h3>Open the door</h3><div class="row"><button type="button" data-play="unit">${PLAY.unit ? 'Stop' : 'Play: open and close'}</button></div><input type="range" data-r="open" min="0" max="1" step="0.01" value="${S.open}">
    <p class="small muted">Leaf B folds onto leaf A, the pair swings open on A's hinges${S.lfit ? ', then each tray turns on its own bearing, the lower one first' : ''}.</p>`;
  $('#viewbar').innerHTML = [['corner', '¾ view'], ['front', 'Front'], ['top', 'Top']].map(([k, l]) => `<button type="button" data-view="${k}" aria-pressed="${S.view === k}">${l}</button>`).join('');
}
function infoL() {
  const m = MODEL, rs = S.loop === 'K6' ? checkL(m) : CHECK(m), [A, B] = m.fronts;
  $('#legend').innerHTML = Object.entries(HOLE_COLOURS).filter(([p]) => m.holes.some((h) => h.purpose === p)).map(([p, c]) => `<span><i style="background:${c}"></i>${ESC(HOLE_WORDS[p] ?? p)}</span>`).join('');
  const cut = m.parts.map((p) => `<tr><td>${ESC(p.name)}</td><td class="n">${p.size.slice(0, 2).join(' × ')}</td><td class="n">${p.size[2]}</td><td class="small">${ESC(p.cut ?? '')}</td></tr>`).join('');
  $('#info').innerHTML = `
    <h3>${ESC(m.label)} · ${ESC(m.opening)}</h3>
    <p class="small muted">${m.W} × ${m.W} × ${m.H} mm, arms ${m.depth} deep · full top · ${ESC(m.makerName)} hinges · counter at ${counterAt(m.H)} mm</p>
    <h3>The rules on this unit</h3>
    <ul class="chk">${rs.map((r) => `<li class="${r.ok ? '' : r.severity === 'must' ? 'bad' : 'warn'}" title="${ESC(r.id)}">${ESC(r.what)}</li>`).join('')}</ul>
    <h3>The door</h3><p class="small">Leaf A ${A.w} × ${A.h} mm on ${A.hinges.length} hinges at ${A.hinges.join(', ')} mm; leaf B ${B.w} × ${B.h} mm on ${B.hinges.length} fold hinges${B.handle ? ', its handle by the free edge' : ''}. Pulled, B folds flat onto A and the pair swings open.</p>
    ${m.carousel ? `<h3>The carousel</h3><p class="small">${ESC(m.carousel.name)} (${m.carousel.article}): 2 trays ${m.carousel.dia} mm across at ${m.carousel.trays.join(' and ')} mm, each on its own bearing ${m.carousel.cx} mm off each back (no centre pole); the upper tray on a fixed L-shaped shelf at ${m.carousel.shelfAt} mm. Shut, the cut-out quarter sits at the door; turning, a tray passes up to ${m.carousel.sweep} mm out through the open door. Assumed until Hettich's drawing for 9219462 comes: ${ESC(m.carousel.assumed.join('; '))}.</p>` : `<h3>Inside</h3><p class="small">${m.shelves.length ? `${m.shelves.length} L-shaped shel${m.shelves.length > 1 ? 'ves' : 'f'} at ${m.shelves.map((x) => x.y0).join(', ')} mm` : 'No shelves'}.${m.notes.length ? ' ' + ESC(m.notes.join('; ')) + '.' : ''}</p>`}
    <h3>Cut list</h3><table><thead><tr><th>Part</th><th class="n">Size</th><th class="n">Thick</th><th></th></tr></thead><tbody>${cut}</tbody></table>
    <p class="small muted">${m.holes.filter((h) => h.side).length} holes in the end panels, every one on the 32 mm grid; end panel A ${m.side.A.part === m.side.B.part ? 'and B are one part' : 'and B differ (A carries the hinge plates)'}. Hole positions are typical, not a CID.</p>`;
}

// a sliding wardrobe (W3) is several boxes: drawn as a list, its doors moved without a rebuild
function draw(rebuild = true, camera = null) {
  if (MODEL?.kind !== 'sliding') return VIEW.update(SHOWN(MODEL), opts(), { rebuild, camera });
  if (rebuild === false) return VIEW.setState(opts());
  VIEW.updateMany(MODEL.list, opts(), { camera: camera ?? (S._w3cam ? null : 'corner') }); S._w3cam = true;
}
function render(rebuild = true, camera = null) {
  if (S.loop === 'WF') { S.fbase ??= 'W2'; S.finish ??= 'laminate'; S.glass ??= 'clear'; LAYOUTS = LOOPS.WF.layouts; if (S.li >= LAYOUTS.length) S.li = 0; if (!layout().openings[S.opening]) S.opening = Object.keys(layout().openings)[0]; }
  fixWidth();
  if (SLIDY()) { if (!SLIDE.depths.includes(S.D)) S.D = SLIDE.depths[0]; S.plan1 ??= 'hang'; if (!layout().openings[S.opening]) S.opening = 'Inset'; }
  if (WARDY()) { if (!warddepths(layout()).includes(S.D)) S.D = warddepths(layout())[0]; S.plan1 ??= 'hang'; S.plan2 ??= 'shelves'; S.split ??= false; S.intent ??= 'everyday'; S.nbays ??= 'auto'; }
  if (LOFTY()) { S.on ??= 'wardrobe'; if (!LOFT.depths[S.on].includes(S.D)) S.D = LOFT.depths[S.on][0]; S.top ??= 0; }
  if (STORY()) { if (!storedepths(layout()).includes(S.D)) S.D = storedepths(layout()).includes(430) ? 430 : storedepths(layout())[0]; if (!storemakers(layout(), S.D).includes(S.maker)) S.maker = storemakers(layout(), S.D)[0]; }
  if ((WALLY() || TALLY() || LOFTY() || WARDY() || SLIDY() || STORY()) && !HEIGHTS().includes(S.H)) S.H = HEIGHTS().includes(720) ? 720 : HEIGHTS().includes(2000) ? 2000 : HEIGHTS().at(-1); // a height the layout is made at (K8's 592 is not K9's)
  MODEL = buildOf(layout());
  if (S.loop === 'K1' && S.fitout.length) { const top = [...MODEL.drawers].sort((a, b) => b.y0 - a.y0), f = top.map((d, i) => (d.fitOptions.includes(S.fitout[i]) ? S.fitout[i] : null)); if (JSON.stringify(f) !== JSON.stringify(S.fitout.slice(0, top.length))) { S.fitout = f; MODEL = buildOf(layout()); } }
  if (!(S.loop === 'K6' && S.lfit) && S.shelves > MODEL.shelvesMax) { S.shelves = MODEL.shelvesMax; MODEL = buildOf(layout()); }
  if (S.baskets > MODEL.basketsMax) { S.baskets = MODEL.basketsMax; MODEL = buildOf(layout()); }
  if (!FXON()) S.fx = ''; else if (S.fx) { const u = fxModel(S.fx); if (u.refused?.length) S.fx = ''; else MODEL = u; } // a type refused here falls back to the unit as built
  draw(rebuild, camera);
  controls(); info();
  try { history.replaceState(null, '', `#${S.loop}/${encodeURIComponent(LKEY(layout()))}/${S.opening}/${S.maker}/${S.H}/${S.W}${FULL(layout()) ? `/${S.blind}/${S.door}/${S.fitting || '-'}/${S.baskets}` : S.loop === 'K6' ? `/${S.lfit || '-'}/${S.shelves}` : ['K4', 'K5'].includes(S.loop) ? `/${layout().key === 'B:S' ? S.blind : S.hand}` : ''}`); } catch {}
}

// open and close on a loop: out over 2.6 s, a pause, back in, a pause (the unit and the canvas each have their own)
const PLAY = { unit: 0, board: 0 };
function play(which) {
  const label = () => { const b = document.querySelector(`[data-play="${which}"]`); if (b) b.textContent = PLAY[which] ? 'Stop' : 'Play: open and close'; };
  if (PLAY[which]) { cancelAnimationFrame(PLAY[which]); PLAY[which] = 0; label(); return; }
  const t0 = performance.now(), out = 4200, hold = 1200, cycle = 2 * (out + hold);
  const step = (now) => {
    const k = (now - t0) % cycle, v = k < out ? k / out : k < out + hold ? 1 : k < 2 * out + hold ? 1 - (k - out - hold) / out : 0;
    if (which === 'unit') { S.open = v; draw(false); } else { B.open = v; BVIEW.setState({ open: v }); }
    const r = document.querySelector(`#${which === 'unit' ? 'ctl' : 'bctl'} [data-r="open"]`); if (r) r.value = String(v);
    PLAY[which] = requestAnimationFrame(step);
  };
  PLAY[which] = requestAnimationFrame(step);
  label();
}
$('#ctl').addEventListener('click', (e) => {
  const pl = e.target.closest('[data-play]'); if (pl) { play('unit'); return; }
  const fb = e.target.closest('[data-fit]'); if (fb) { const f = [...S.fitout]; f[Number(fb.dataset.fit)] = fb.dataset.fv || null; S.fitout = f; render(true); return; }
  if (e.target.closest('[data-loop]')?.dataset.loop === 'K13') { location.href = '/run.html'; return; }
  const lp = e.target.closest('[data-loop]'); if (lp) { S.loop = lp.dataset.loop; LAYOUTS = LOOPS[S.loop].layouts; S.li = 0; S.opening = openingsOf(layout())[0]; S.W = S.loop === 'K2' ? 200 : S.loop === 'K6' ? 900 : 600; sub(); tabs(); render(true, 'corner'); return; }
  const l = e.target.closest('[data-li]'); if (l) { S.li = Number(l.dataset.li); if (!layout().openings[S.opening]) S.opening = Object.keys(layout().openings)[0]; render(true, 'corner'); return; }
  const b = e.target.closest('[data-k]'); if (b) { const k = b.dataset.k, v = b.dataset.v; if (/^b[12][a-z]/.test(k)) S.ovFor = S.intent; if (['intent', 'ovFor', 'nbays', 'liftmk'].includes(k)) for (const x of Object.keys(S)) if (/^b[12][a-z]/.test(x)) delete S[x]; S[k] = ['H', 'W', 'D', 'top', 'shelves', 'baskets'].includes(k) ? Number(v) : k === 'partition' || k === 'split' ? v === 'true' : k === 'door' && v !== 'run' ? Number(v) : v; render(true, k === 'H' || k === 'blind' ? 'corner' : null); }
});
$('#ctl').addEventListener('input', (e) => {
  const r = e.target.closest('[data-r]'); if (r) { S[r.dataset.r] = Number(r.value); if (r.dataset.r === 'W') render(true); else { draw(false); } return; }
  const c = e.target.closest('[data-c]'); if (c) { S[c.dataset.c] = c.checked; draw(true); }
});
$('#viewbar').addEventListener('click', (e) => { const b = e.target.closest('[data-view]'); if (!b) return; S.view = b.dataset.view; VIEW.view(S.view); controls(); });

// ---------- the loop's tests and the modules it covers, from its record
function tabs() {
  const R = LOOPS[S.loop].rec;
  if (!R) { $('#loop').innerHTML = `<p class="muted">The loop has not run yet: node src/loop.mjs ${S.loop}</p>`; $('#cover').innerHTML = ''; return; }
  const cs = R.coverageSummary;
  $('#loop').innerHTML = `<h2>Loop ${R.id} · ${ESC(R.title)}</h2>
    <p><b>${num(R.pass)} of ${num(R.configs)}</b> configurations hold every must (${R.keys.length} catalogue entries, each at ${Object.keys(MAKERS).length} makers and drawer systems, ${RULES.box.heights.length} heights and its widths). Side panels: ${Object.entries(R.sidePanels).map(([h, k]) => `${k} at ${h} mm`).join(', ')}.</p>
    <table><thead><tr><th>Check</th><th></th><th class="n">Pass</th><th class="n">Fail</th><th>First failures</th></tr></thead><tbody>${R.checks.map((c) => `<tr><td>${ESC(c.id)}</td><td>${c.severity}</td><td class="n">${num(c.pass)}</td><td class="n">${num(c.fail)}</td><td class="small">${ESC(c.fails.slice(0, 2).join('; '))}</td></tr>`).join('')}</tbody></table>
    <h3>Regression</h3><p>${R.regression?.ok ? `Nothing repeats what is live${R.regression.rerun.length ? `; ${R.regression.rerun.map((r) => `${r.id} still passes`).join(', ')}` : ' (the first loop)'}.` : ESC((R.regression?.issues ?? []).join('; '))}</p>`;
  const rows = [...R.coverage].sort((a, b) => b.homes - a.homes);
  $('#cover').innerHTML = `<h2>The modules mapped to this box</h2>
    <p>${Object.entries(cs).map(([k, v]) => `<b>${v.modules}</b> ${k} (${num(v.homes)} homes)`).join(' · ')}</p>
    <table class="cov"><thead><tr><th>Code</th><th>Module</th><th></th><th class="n">Homes</th><th class="n">Pieces</th><th>Layout</th><th>Call</th><th>What differs</th></tr></thead><tbody>${rows.map((c) => `<tr><td>${ESC(c.code)}</td><td>${ESC(c.name)}</td><td>${c.brand}</td><td class="n">${num(c.homes)}</td><td class="n">${num(c.pieces)}</td><td>${ESC(c.layout ?? '')} ${ESC(c.opening ?? '')}</td><td class="${c.status === 'covered' ? 'st-covered' : c.status === 'not covered' ? 'st-not' : 'st-diff'}">${ESC(c.status)}</td><td class="small">${ESC((c.diffs ?? [c.why]).filter(Boolean).join('; '))}</td></tr>`).join('')}</tbody></table>`;
}
// ---------- the canvas: every catalogue entry of the loop side by side, Handle in one row and G-profile under it,
// at one maker and height, each unit built and checked by the same code as the loop
const B = { opening: 'Handle', fit: 'none', shelves: 1, partition: false, maker: 'hettich', H: RULES.box.H, view: 'corner', fronts: true, boxes: true, hardware: true, open: 0 };
let BVIEW = null;
const OPENINGS = ['Handle', 'G-profile'];
const canvasWidth = (L) => { const w = widthsFor(L.key); return w.usual.includes(600) ? 600 : Math.round((w.min + w.max) / 2); };
function board(camera = 'corner') {
  if (!BVIEW) BVIEW = createView($('#bcanvas'), $('#blabels'));
  // two blocks of 3 x 3, Handle on the left and G-profile on the right; each unit centred in its cell
  const CELL = 1250, BLOCK = 3 * CELL + 700, ROW = B.H + 620, list = []; let bad = 0, warn = 0;
  if (S.loop === 'K6') {
    // K6: the L corner, bare and with the carousel, Handle and G-profile, at 900
    const C6 = 1500;
    [['Handle', '', 'Shelves, Handle'], ['Handle', 'carousel', 'Carousel, Handle'], ['G-profile', '', 'Shelves, G-profile'], ['G-profile', 'carousel', 'Carousel, G-profile']].forEach(([op, fit, name], ci) => {
      const m = buildLUnit({ W: 900, H: B.H, opening: op, maker: B.maker, shelves: fit ? 0 : Math.min(B.shelves, 3), fitting: fit || null }), rs = checkL(m);
      const nb = rs.filter((c) => !c.ok && c.severity === 'must').length, nw = rs.filter((c) => !c.ok && c.severity !== 'must').length; bad += nb ? 1 : 0; warn += nw ? 1 : 0;
      list.push({ m, x: ci * C6, y: 0, z: 0, title: `L corner: ${name}\n900 mm${nb ? ` · ${nb} must failing` : ''}` });
    });
  } else if (S.loop === 'K2') {
    // K2: each family and its variants, a row a family, Handle first, then G-profile
    const L = (k) => LAYOUTS.find((x) => x.key === k), C2 = 1700;
    const rows = [
      [['P', { opening: 'Handle', W: 200 }, 'Bottle pull-out, Handle'], ['P', { opening: 'G-profile', W: 300 }, 'Bottle pull-out, G-profile'], ['[O/D]', { opening: 'Handle', W: 600, baskets: 1 }, 'Open over a drawer, a basket'], ['[O/D]', { opening: 'G-profile', W: 450, baskets: 1 }, 'Open over a drawer, G-profile']],
      [['B:S', { opening: 'Handle', W: 1100, hand: 'L', door: 'run', fitting: null, shelves: B.shelves }, "Blind corner, Nucleus's door"], ['B:S', { opening: 'Handle', W: 1200, hand: 'L', door: 450, fitting: 'magic' }, 'Blind corner, Magic Corner'], ['B:S', { opening: 'G-profile', W: 1200, hand: 'R', door: 500, fitting: 'cargoman' }, 'Blind corner, CargoMan']],
      [['O', { opening: 'None', W: 600, shelves: B.shelves, baskets: 0 }, 'Open, shelves'], ['O', { opening: 'None', W: 600, baskets: 2 }, 'Open, 2 wicker baskets'], ['O', { opening: 'None', W: 450, baskets: 3 }, 'Open, 3 wicker baskets']],
    ];
    rows.forEach((r, ri) => r.forEach(([k, o, name], ci) => {
      const probe = buildOf(L(k), { k2: true, ...o, maker: B.maker, H: B.H, shelves: 0 }), m = buildOf(L(k), { k2: true, ...o, maker: B.maker, H: B.H, shelves: Math.min(o.shelves ?? 0, probe.shelvesMax) }), rs = CHECK(m);
      const nb = rs.filter((c) => !c.ok && c.severity === 'must').length, nw = rs.filter((c) => !c.ok && c.severity !== 'must').length; bad += nb ? 1 : 0; warn += nw ? 1 : 0;
      list.push({ m, x: ci * C2 + (C2 - m.W) / 2, y: -ri * ROW, z: 0, title: `${name}\n${m.W} mm${nb ? ` · ${nb} must failing` : ''}` });
    }));
  } else if (SLIDY()) {
    // the sliding wardrobe loop: two and three doors, inset and overlay, at their usual widths, each with hanging inside
    let y = 0;
    for (const L of LAYOUTS) { let x = 0; for (const op of Object.keys(L.openings)) for (const W of [L.widths.usual[0], L.widths.usual.at(-1)]) {
      const m = buildOf(L, { maker: B.maker, H: 2000, W, D: 600, opening: op, plan1: 'hang' }), rs = CHECK(m), nb = rs.filter((c) => !c.ok && c.severity === 'must').length, nw = rs.filter((c) => !c.ok && c.severity !== 'must').length; bad += nb ? 1 : 0; warn += nw ? 1 : 0;
      m.list.forEach((it, i) => list.push({ ...it, x: x + it.x, y, z: 0, ...(i ? {} : { title: `${L.label}, ${op.toLowerCase()}\n${W} × ${m.H + 100} mm${nb ? ` · ${nb} must failing` : ''}` }) }));
      x += W + 400;
    } y -= 2600; }
  } else if (INTY()) {
    // the internals loop: every purpose composed in a 900 mm two-door wardrobe, 2,100 overall; below, in a 600 mm one-door at 2,228
    const L2 = LAYOUTS.find((l) => l.key === '(S|S)'), L1 = LAYOUTS.find((l) => l.key === 'S'), P = Object.keys(PURPOSES), sets = [...P.map((p) => ({ L: L2, H: 2000, W: 900, purpose: p })), ...P.map((p) => ({ L: L1, H: 2128, W: 600, purpose: p }))];
    sets.forEach((o, i) => {
      const m = buildOf(o.L, { maker: B.maker, H: o.H, W: o.W, hand1: 'L', purpose: o.purpose, nbays: 'auto', over: {} }), rs = CHECK(m);
      const nb = rs.filter((c) => !c.ok && c.severity === 'must').length, nw = rs.filter((c) => !c.ok && c.severity !== 'must').length; bad += nb ? 1 : 0; warn += nw ? 1 : 0;
      list.push({ m, x: (i % P.length) * 1300, y: -Math.floor(i / P.length) * 2700, z: 0, open: true, title: `${PURPOSES[o.purpose].label}${m.internals.refused ? ' · refused: the nearest' : ''}${nb ? ` · ${nb} must failing` : ''}` });
    });
  } else if (STORY()) {
    // the storage loop: a row an opening, each layout made with it at its first height, 430 deep (560 where it is made only so)
    const CW = 1300, ops = [...new Set(LAYOUTS.flatMap((l) => Object.keys(l.openings)))];
    ops.forEach((op, ri) => LAYOUTS.forEach((L, ci) => {
      if (!L.openings[op]) return;
      const Ds = storedepths(L), D = Ds.includes(430) ? 430 : Ds[0], W = Math.min(L.widths.max, Math.max(L.widths.min, L.key.includes('|') ? 900 : 600));
      const m = buildOf(L, { opening: op, maker: B.maker, H: storeheights(L).at(-1), W, D, hand1: 'L', shelves: 1 }), rs = CHECK(m);
      const nb = rs.filter((c) => !c.ok && c.severity === 'must').length, nw = rs.filter((c) => !c.ok && c.severity !== 'must').length; bad += nb ? 1 : 0; warn += nw ? 1 : 0;
      list.push({ m, x: ci * CW + (CW - m.W) / 2, y: -ri * 1500, z: 0, title: `${op === 'None' ? 'Open' : op}: ${L.label}\n${m.W} × ${m.H + STORE.plinth.h} × ${m.D} mm${nb ? ` · ${nb} must failing` : ''}` });
    }));
  } else if (WARDY()) {
    // the wardrobe loop: every layout in a row, 2,100 overall, the bare box (its internals are loop WI's)
    LAYOUTS.forEach((L, ci) => {
      const W = L.key.includes('(S|S)') ? 900 : 600, m = buildOf(L, { maker: B.maker, H: 2000, W: Math.min(W, L.widths.max), hand1: 'L' }), rs = CHECK(m);
      const nb = rs.filter((c) => !c.ok && c.severity === 'must').length, nw = rs.filter((c) => !c.ok && c.severity !== 'must').length; bad += nb ? 1 : 0; warn += nw ? 1 : 0;
      list.push({ m, x: ci * 1200, y: 0, z: 0, title: `${L.label}\n${m.W} × ${m.H + 100} mm${nb ? ` · ${nb} must failing` : ''}` });
    });
  } else if (LOFTY()) {
    // the loft loop: a row an opening, each layout on a wardrobe, 720 high, with a 100 mm top filler where it takes one
    const CW = 1500, ops = [...new Set(LAYOUTS.flatMap((l) => Object.keys(l.openings)))];
    ops.forEach((op, ri) => LAYOUTS.forEach((L, ci) => {
      if (!L.openings[op]) return;
      const W = L.key.startsWith('(') ? 900 : 600, m = buildOf(L, { opening: op, maker: B.maker, H: 720, W, on: 'wardrobe', D: 560, top: L.key.includes('A') ? 0 : 100, hand1: 'L', shelves: 1 }), rs = CHECK(m);
      const nb = rs.filter((c) => !c.ok && c.severity === 'must').length, nw = rs.filter((c) => !c.ok && c.severity !== 'must').length; bad += nb ? 1 : 0; warn += nw ? 1 : 0;
      list.push({ m, x: ci * CW + (CW - m.W) / 2, y: -ri * 1300, z: 0, title: `${op}: ${L.label}\n${m.W} × ${m.H} mm${nb ? ` · ${nb} must failing` : ''}` });
    }));
  } else if (TALLY()) {
    // the tall loop: a row an opening, each layout made with it
    const CW = 1150, ops = [...new Set(LAYOUTS.flatMap((l) => Object.keys(l.openings)))];
    if (!TALL_H.includes(B.H)) B.H = TALL_H.at(-1);
    ops.forEach((op, ri) => LAYOUTS.forEach((L, ci) => {
      if (!L.openings[op]) return;
      const W = { S: 600, A: 600, '(S|S)': 900, '(A|A)': 900 }[L.key] ?? 600, m = buildOf(L, { opening: op, maker: B.maker, H: B.H, W, hand1: 'L', shelves: 2 }), rs = CHECK(m);
      const nb = rs.filter((c) => !c.ok && c.severity === 'must').length, nw = rs.filter((c) => !c.ok && c.severity !== 'must').length; bad += nb ? 1 : 0; warn += nw ? 1 : 0;
      list.push({ m, x: ci * CW + (CW - m.W) / 2, y: -ri * (B.H + 600), z: 0, title: `${op}: ${L.label}\n${m.W} × ${m.H} mm${nb ? ` · ${nb} must failing` : ''}` });
    }));
  } else if (WALLY()) {
    // a wall loop: a row an opening, each layout made with it
    const CW = 1150, ops = [...new Set(LAYOUTS.flatMap((l) => Object.keys(l.openings)))];
    if (!wallheights({ key: 'S' }).includes(B.H)) B.H = wallheights({ key: 'S' })[0];
    ops.forEach((op, ri) => LAYOUTS.forEach((L, ci) => {
      if (!L.openings[op]) return;
      const W = { S: 500, A: 500, O: 600, OM: 600, '(S|S)': 800, '(A|A)': 800, T: 600, TA: 600, TT: 900, L: 700, 'B:S': 750 }[L.key] ?? 700, m = buildOf(L, { opening: op, maker: B.maker, H: B.H, W, hand1: 'L', shelves: 1 }), rs = CHECK(m);
      const nb = rs.filter((c) => !c.ok && c.severity === 'must').length, nw = rs.filter((c) => !c.ok && c.severity !== 'must').length; bad += nb ? 1 : 0; warn += nw ? 1 : 0;
      list.push({ m, x: ci * CW + (CW - m.W) / 2, y: -ri * (B.H + 500), z: 0, title: `${op === 'None' ? 'Open' : op}: ${L.label}\n${m.W} × ${m.H} mm${nb ? ` · ${nb} must failing` : ''}` });
    }));
  } else if (S.loop === 'K5') {
    // K5: a row a family, each layout of it, the opening picked on the left (or the first it is made in)
    const C5 = 1700, fams = [...new Set(LAYOUTS.map((l) => l.box))];
    fams.forEach((fam, ri) => LAYOUTS.filter((l) => l.box === fam).forEach((L, ci) => {
      const op = L.openings[B.opening] ? B.opening : openingsOf(L)[0], W = { S: 500, '(S|S)': 900, 'B:S': 1100, P: 300 }[L.key] ?? 600;
      const m = buildOf(L, { opening: op, maker: B.maker, H: B.H, W, blind: 'L', hand1: 'L', fitout: [] }), rs = CHECK(m);
      const nb = rs.filter((c) => !c.ok && c.severity === 'must').length, nw = rs.filter((c) => !c.ok && c.severity !== 'must').length; bad += nb ? 1 : 0; warn += nw ? 1 : 0;
      list.push({ m, x: ci * C5 + (C5 - m.W) / 2, y: -ri * (ROW + 120), z: 0, title: `${ci ? '' : `${K5FAM[fam].label}\n`}${op}: ${LAYOUTS.find((x) => x === L).label.split(': ')[1]}\n${m.W} mm${nb ? ` · ${nb} must failing` : ''}` });
    }));
  } else if (S.loop === 'K4') {
    // K4: a row an opening (Handle, G-profile, Gola), each with the sink units and, where made, the hob unit
    const C4 = 1550;
    ['Handle', 'G-profile', 'Gola'].forEach((op, ri) => LAYOUTS.forEach((L, ci) => {
      if (!L.openings[op]) return;
      const W = { S: 600, '(S|S)': 900, 'B:S': 1100, '[D/D/D]g': 600 }[L.key], m = buildOf(L, { opening: op, maker: B.maker, H: B.H, W, blind: 'L', hand1: 'L', fitout: B.fit === 'none' || L.box !== 'hob' ? [] : stack(buildOf(L, { opening: op, maker: B.maker, H: B.H, W, fitout: [] }), B.fit) }), rs = CHECK(m);
      const nb = rs.filter((c) => !c.ok && c.severity === 'must').length, nw = rs.filter((c) => !c.ok && c.severity !== 'must').length; bad += nb ? 1 : 0; warn += nw ? 1 : 0;
      list.push({ m, x: ci * C4 + (C4 - m.W) / 2, y: -ri * ROW, z: 0, title: `${op}: ${L.label}\n${m.W} mm${nb ? ` · ${nb} must failing` : ''}` });
    }));
  } else (S.loop === 'K3' ? ['Gola'] : OPENINGS).forEach((op, blk) => {
    if (S.loop === 'K3') {
      // K3: its full-top layouts in the second block: the bottle pull-out, the blind corner bare and with a Magic Corner
      const LF = (k) => LAYOUTS.find((x) => x.key === k);
      [['P', { opening: 'Gola', W: 300 }, 'Bottle pull-out'], ['B:S', { opening: 'Gola', W: 1100, hand: 'L', door: 'run', fitting: null, shelves: B.shelves }, "Blind corner, Nucleus's door"], ['B:S', { opening: 'Gola', W: 1200, hand: 'R', door: 450, fitting: 'magic' }, 'Blind corner, Magic Corner']].forEach(([k, o, name], i) => {
        if (!LF(k)) return;
        const probe = buildOf(LF(k), { k2: true, ...o, maker: B.maker, H: B.H, shelves: 0 }), m = buildOf(LF(k), { k2: true, ...o, maker: B.maker, H: B.H, shelves: Math.min(o.shelves ?? 0, probe.shelvesMax) }), rs = CHECK(m);
        const nb = rs.filter((c) => !c.ok && c.severity === 'must').length, nw = rs.filter((c) => !c.ok && c.severity !== 'must').length; bad += nb ? 1 : 0; warn += nw ? 1 : 0;
        list.push({ m, x: BLOCK + (CELL * 1.4) * i + (CELL * 1.4 - m.W) / 2, y: 0, z: 0, title: `Gola: ${name}\n${m.W} mm${nb ? ` · ${nb} must failing` : ''}` });
      });
    }
    LAYOUTS.filter((L) => L.box !== 'full').forEach((L, i) => {
      const W = canvasWidth(L), x = blk * BLOCK + (i % 3) * CELL + (CELL - W) / 2;
      if (L.openings[op]) {
        const part = B.partition && partitionAllowed(L.key, 800), Wc = part ? Math.max(W, 800) : W;
        const probe = buildUnit(L, { W: Wc, H: B.H, opening: op, maker: B.maker, hand: 'L', partition: part });
        const fitout = B.fit === 'none' ? [] : stack(probe, B.fit);
        const m = buildUnit(L, { W: Wc, H: B.H, opening: op, maker: B.maker, hand: 'L', partition: part, shelves: Math.min(B.shelves, probe.shelvesMax), fitout }), rs = CHECK(m);
        const nb = rs.filter((c) => !c.ok && c.severity === 'must').length, nw = rs.filter((c) => !c.ok && c.severity !== 'must').length;
        bad += nb ? 1 : 0; warn += nw ? 1 : 0;
        list.push({ m, x: x - (Wc - W) / 2, y: -Math.floor(i / 3) * ROW, z: 0, title: `${op}: ${L.label}\n${Wc} mm${m.doors.length ? ` · ${m.shelves.filter((s) => s.fit).length} shelf` : ''}${m.partition ? ' · partition' : ''}${nb ? ` · ${nb} must failing` : ''}` });
      }
    });
  });
  BVIEW.updateMany(list, { ...B, fronts: B.fronts && !INTY(), holes: false, purpose: false, dims: true, explode: 0, skin: RULES.finish.skin, band: RULES.finish.edgeBand, member: () => MAKERS[B.maker].member, drawer: () => MAKERS[B.maker] }, { camera });
  const btn = (k, v, label) => `<button type="button" data-k="${k}" data-v="${v}" aria-pressed="${String(B[k]) === String(v)}">${ESC(label)}</button>`;
  $('#bctl').innerHTML = `
    <h3>The kitchen's maker and drawer system</h3><div class="row">${Object.entries(MAKERS).map(([k, m]) => btn('maker', k, m.name)).join('')}</div>
    <p class="small muted">${ESC(MAKERS[B.maker].system)}</p>
    <h3>Carcass height</h3><div class="row">${(TALLY() ? TALL_H : WALLY() ? wallheights({ key: 'S' }) : RULES.box.heights).map((h) => btn('H', h, `${h}`)).join('')}</div>
    ${S.loop === 'K5' ? `<h3>Opening</h3><div class="row">${['Handle', 'G-profile', 'Gola'].map((o) => btn('opening', o, o)).join('')}</div><p class="small muted">A unit not made with it shows its first.</p>` : ''}
    ${['K4', 'K5'].includes(S.loop) ? '' : `<h3>Shelves in shutter units</h3><div class="row">${[0, 1, 2, 3].map((n) => btn('shelves', n, `${n}`)).join('')}</div>
    <p class="small muted">${S.loop !== 'K2' ? 'Each unit takes as many as its door zone holds (drawer over shutter: 2 or 3).' : 'In the blind corner and the open unit, as many as each holds.'}</p>`}
    ${S.loop !== 'K2' ? `<h3>In the drawers</h3><div class="row">${btn('fit', 'none', 'Nothing')}${btn('fit', 'inserts', 'Cutlery tray and inlets')}${btn('fit', 'baskets', 'Cutlery tray and SS baskets')}</div>
    <p class="small muted">The top drawer gets the cutlery tray; the rest an inlet or a stainless steel basket, whichever fits.</p>` : ''}
    ${!['K2', 'K4', 'K5'].includes(S.loop) ? `<h3>Centre partition</h3><div class="row">${btn('partition', 'false', 'None')}${btn('partition', 'true', 'In 2-shutter units')}</div>
    <p class="small muted">Shown at 800 mm; offered from ${partitionMinWidth()} mm.</p>` : ''}
    <h3>Show</h3><div class="row">${['fronts', 'boxes', 'hardware'].map((k) => `<label class="cb"><input type="checkbox" data-c="${k}" ${B[k] ? 'checked' : ''}> ${({ fronts: 'Fronts', boxes: 'Drawer boxes', hardware: 'Fittings' })[k]}</label>`).join('')}</div>
    <h3>Open the fronts</h3><div class="row"><button type="button" data-play="board">${PLAY.board ? 'Stop' : 'Play: open and close'}</button></div><input type="range" data-r="open" min="0" max="1" step="0.01" value="${B.open}">
    <p class="small muted">Doors swing first; drawers, pull-outs and baskets slide; a corner fitting comes out once its door is open.</p>
    <h3>On the canvas</h3>
    <p class="small">${STORY() ? `${list.length} storage units of loop W4, a row an opening (Handle, push to open, G-profile, open), each at the tallest height homes bought it at, on its 100 mm plinth. The maker picked here applies where its runner fits the depth.` : SLIDY() ? `The sliding wardrobes of loop W3: two and three doors, inset and overlay, hanging inside (loop WI's).` : INTY() ? `${list.length} wardrobes of loop WI, open: each purpose composed in a 900 mm two-door box (2,100 overall), then in a 600 mm one-door box (2,228).` : WARDY() ? `${list.length} bare wardrobe boxes of loop W2 (their internals are loop WI's).` : LOFTY() ? `${list.length} lofts of loop W1, a row an opening, each on a wardrobe with a 100 mm top filler.` : TALLY() ? `${list.length} units of loop K12, the tall unit, a row an opening, on their legs.` : WALLY() ? `${list.length} units of loop ${S.loop}, ${LOOPS[S.loop].title}, a row an opening, hung on their hangers.` : S.loop === 'K5' ? `${list.length} units of loop K5, a row a family: no bottom and no back (two upright rails at the rear), the cylinder unit (a back, on a skirting), the sink unit with rails for a bottom or none, and the 300 mm frame with and without a skirting. Every side with no bottom runs on to the floor.` : S.loop === 'K6' ? `${list.length} units of loop K6: the L corner at 900 mm, bare and with Hettich's three-quarter carousel, Handle and G-profile.` : S.loop === 'K4' ? `${list.length} units of loop K4, a row an opening: the sink units (no back, a rear rail on the bottom, no shelves) and the hob unit (a back, its 50 mm front rail over the drawers).` : S.loop === 'K3' ? `${list.length} units of loop K3, every one with Hettich's Gola profiles: the front layouts on K1's box on the left, the bottle pull-out and blind corner on K2's full-top box on the right.` : S.loop === 'K2' ? `${list.length} units of loop K2: the pull-outs and open-over-drawer units, the blind corner bare and with each fitting, the open units.` : `${list.length} units: ${LAYOUTS.length} front layouts, Handle on the left, G-profile on the right. Drawer units at 600 mm, shutter units in the middle of their range.`}</p>
    <p class="small">${bad ? `<b>${bad} with a must failing</b>` : 'Every unit holds every must.'}${warn ? ` ${warn} with a should to look at (open one in The unit in 3D for its checks).` : ''}</p>
    <p class="small muted">Gola is loop K3, not on this canvas.</p>`;
  $('#bviewbar').innerHTML = [['corner', '¾ view'], ['front', 'Front'], ['top', 'Top']].map(([k, l]) => `<button type="button" data-view="${k}" aria-pressed="${B.view === k}">${l}</button>`).join('');
  $('#bnote').textContent = 'Drag to turn, scroll to zoom, right-drag to move.';
}
$('#bctl').addEventListener('click', (e) => { if (e.target.closest('[data-play]')) { play('board'); return; } const b = e.target.closest('[data-k]'); if (!b) return; const k = b.dataset.k; B[k] = ['H', 'shelves'].includes(k) ? Number(b.dataset.v) : k === 'partition' ? b.dataset.v === 'true' : b.dataset.v; board(b.dataset.k === 'H' ? B.view : null); });
$('#bctl').addEventListener('input', (e) => {
  const r = e.target.closest('[data-r]'); if (r) { B.open = Number(r.value); BVIEW.setState({ open: B.open }); return; }
  const c = e.target.closest('[data-c]'); if (c) { B[c.dataset.c] = c.checked; board(null); }
});
$('#bviewbar').addEventListener('click', (e) => { const b = e.target.closest('[data-view]'); if (!b) return; B.view = b.dataset.view; BVIEW.view(B.view); for (const x of document.querySelectorAll('#bviewbar button')) x.setAttribute('aria-pressed', String(x === b)); });

const showTab = (name) => {
  for (const x of document.querySelectorAll('.tabs button')) x.setAttribute('aria-pressed', String(x.dataset.tab === name));
  for (const t of ['unit', 'board', 'loop', 'cover']) $(`#${t}`).hidden = t !== name;
  if (name === 'board') requestAnimationFrame(() => board(BVIEW ? null : 'corner'));
};
document.querySelector('.tabs').addEventListener('click', (e) => { const b = e.target.closest('[data-tab]'); if (b) showTab(b.dataset.tab); });

render(true, 'corner');
tabs();
window.V3 = { S, B, board, showTab, render, view: (v) => VIEW.view(v), look: (t, f) => VIEW.look(t, f), snap: (w, h) => VIEW.snap(w, h), model: () => MODEL };
