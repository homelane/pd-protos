// SKU Creator V3, loop A1: an appliance built from its rules (src/rules/appliances.mjs), and its checks. One builder for the
// page, the loop, the tests and whatever places it (SpaceCraft): a configuration in, the appliance out, with its parts as
// boxes and cylinders in millimetres (x across from its left, y up from its datum, z back from its front), what it cuts
// or needs, and the V3 unit or gap that takes it. Nothing here is drawn.
//
// A configuration: { kind, form, W, D?, H?, box?, legs?, hobW? }. D and H default to the form's standard; box and legs are
// the base run's (an under-counter kind and the counter's height); hobW the hob a chimney serves.
import { KINDS, KITCHEN, formOf, A1_RULES_VERSION } from './rules/appliances.mjs';
import { widthsOf as k4Widths } from './k4cfg.mjs';

const P = (name, x, y, z, w, h, d, mat, shape = 'box') => ({ name, x, y, z, w, h, d, mat, shape });
const HOB_UNIT = k4Widths('[D/D/D]g'), SINK_UNITS = { S: k4Widths('S'), '(S|S)': k4Widths('(S|S)') };
const smallestUsual = (R, need) => [...R.usual].sort((a, b) => a - b).find((w) => w >= need) ?? (need <= R.max ? Math.ceil(need / 50) * 50 : null);

/** a configuration with the form's standard sizes filled in */
export function normalise(c) {
  const f = formOf(c.kind, c.form); if (!f) throw new Error(`no appliance form ${c.kind}/${c.form}`);
  const [W, D, H] = f.std;
  return { box: 750, legs: 100, ...c, W: Number(c.W ?? W), D: Number(c.D ?? D), H: Number(c.H ?? H) };
}

export function buildAppliance(c0) {
  const c = normalise(c0), K = KINDS[c.kind], f = K.forms[c.form], { W, D, H } = c, parts = [], out = { kind: c.kind, form: c.form, label: `${f.label} ${K.label.toLowerCase()}`, W, D, H, place: K.place, rules: A1_RULES_VERSION, cfg: c };
  const counterTop = c.box + c.legs + KITCHEN.counter.thick, under = c.box + c.legs;
  if (c.kind === 'hob') {
    const cut = { w: W - K.cutout.less, d: D - K.cutout.less }, below = K.below.h;
    parts.push(P('glass top', 0, 0, 0, W, 6, D, f.induction ? 'glass-black' : 'glass-black'));
    parts.push(P('burner box', (W - cut.w) / 2 + 5, -below, (D - cut.d) / 2 + 5, cut.w - 10, below, cut.d - 10, 'steel-dark'));
    // the burners: in one row up to 3, else two rows with the rest across the middle (a 5 burner's big one in the middle)
    const n = f.burners, rows = n <= 3 ? [n] : n === 4 ? [2, 2] : [2, 1, 2];
    rows.forEach((k, r) => { for (let i = 0; i < k; i++) { const x = (W * (i + 1)) / (k + 1), z = rows.length === 1 ? D / 2 : (D * (r + 1)) / (rows.length + 1), big = n === 5 && r === 1, dia = f.induction ? 180 : big ? 130 : 95;
      parts.push(P(f.induction ? 'zone' : 'burner', x - dia / 2, 6, z - dia / 2, dia, f.induction ? 0.5 : 28, dia, f.induction ? 'print' : 'brass', 'cylinder')); } });
    if (!f.induction) for (let i = 0; i < n; i++) parts.push(P('knob', W * (i + 1) / (n + 1) - 18, 6, D - 45, 36, 22, 36, 'steel', 'cylinder'));
    const needUnit = cut.w + 2 * (KITCHEN.board + K.unitClear.side);
    out.cutout = cut; out.needs = { unit: 'K4 hob unit', minW: needUnit, W: smallestUsual(HOB_UNIT, needUnit), range: [HOB_UNIT.min, HOB_UNIT.max], hangs: below };
    out.datum = `the counter's top, ${counterTop} mm`;
  } else if (c.kind === 'sink') {
    const rim = K.rim.w, cut = { w: W - 2 * rim, d: D - 2 * rim }, depth = H, bowlW = f.drain ? cut.w * (f.bowls === 2 ? 0.62 : 0.5) : cut.w, bw = (bowlW - (f.bowls - 1) * 40) / f.bowls;
    // the rim as a frame round the cut-out; a deck between the bowls and before the drainboard
    const t = K.rim.h;
    parts.push(P('rim', 0, 0, 0, W, t, rim, 'steel'), P('rim', 0, 0, D - rim, W, t, rim, 'steel'), P('rim', 0, 0, rim, rim, t, cut.d, 'steel'), P('rim', W - rim, 0, rim, rim, t, cut.d, 'steel'));
    for (let i = 0; i < f.bowls; i++) {
      const x = rim + i * (bw + 40);
      parts.push(P('bowl floor', x, -depth, rim, bw, 2, cut.d, 'steel-bowl'), P('bowl side', x, -depth, rim, 1.5, depth, cut.d, 'steel-bowl'), P('bowl side', x + bw - 1.5, -depth, rim, 1.5, depth, cut.d, 'steel-bowl'),
        P('bowl side', x, -depth, rim, bw, depth, 1.5, 'steel-bowl'), P('bowl side', x, -depth, rim + cut.d - 1.5, bw, depth, 1.5, 'steel-bowl'), P('waste', x + bw / 2 - 45, -depth + 2, rim + cut.d / 2 - 45, 90, 2, 90, 'steel-dark', 'cylinder'));
      if (i) parts.push(P('deck', x - 40, 0, rim, 40, t, cut.d, 'steel'));
    }
    if (f.drain) parts.push(P('deck', rim + bowlW, 0, rim, 20, t, cut.d, 'steel'));
    if (f.drain) parts.push(P('drainboard', rim + bowlW + 20, -12, rim, cut.w - bowlW - 20, 12, cut.d, 'steel-ribbed'));
    const bowlsW = f.drain ? rim + bowlW : W - rim, needUnit = Math.round(bowlsW - rim + 2 * KINDS.sink.inSide.mm), U = needUnit <= SINK_UNITS.S.max ? ['S', SINK_UNITS.S] : ['(S|S)', SINK_UNITS['(S|S)']];
    out.cutout = cut; out.needs = { unit: `K4 sink unit ${U[0]}`, minW: needUnit, W: smallestUsual(U[1], needUnit), range: [U[1].min, U[1].max], hangs: depth, drainOver: f.drain ? Math.max(0, Math.round(W - (bowlsW + KINDS.sink.inSide.mm))) : 0 };
    out.datum = `the counter's top, ${counterTop} mm`;
  } else if (c.kind === 'chimney') {
    const hobW = c.hobW ?? 600, ins = (W - (f.island ? W : W)) / 2;
    if (c.form === 'curved' || c.form === 'inclined') parts.push(P(c.form === 'curved' ? 'curved glass' : 'slanted glass', 0, 0, 0, W, Math.min(H * 0.45, 380), D, 'glass-black', c.form === 'curved' ? 'curve' : 'slant'));
    else if (c.form === 'pyramid') parts.push(P('hood', 0, 0, 0, W, Math.min(H * 0.4, 260), D, 'steel', 'pyramid'));
    else parts.push(P('hood', ins, 0, 0, W, Math.min(H * 0.25, 160), D, f.island ? 'steel' : 'steel'));
    const hoodH = parts[0].h, duct = KINDS.chimney.duct;
    parts.push(P('duct cover', (W - duct.w) / 2, hoodH, f.island ? (D - duct.d) / 2 : D - duct.d, duct.w, H - hoodH, duct.d, 'steel'));
    parts.push(P('controls', W / 2 - 60, 2, 4, 120, 14, 4, 'print'));
    const A = KINDS.chimney.above, hobTop = counterTop + 6;
    out.mount = { above: [A.min, A.max], bottomAt: [hobTop + A.min, hobTop + A.max], hobW };
    out.needs = { unit: f.island ? 'the ceiling over an island' : 'the gap over the hob in the wall row, or a K9 unit open underneath', minW: W };
    out.datum = 'its bottom edge';
  } else if (c.kind === 'oven' || c.kind === 'microwave') {
    const B = K.body, top = f.top;
    if (top) { parts.push(P('body', 0, 0, 0, W, H, D, 'steel-dark')); parts.push(P('door glass', 20, 30, -2, W * 0.66, H - 60, 2, 'glass-black')); parts.push(P('controls', W * 0.72, 30, -2, W * 0.24, H - 60, 2, 'print')); }
    else {
      parts.push(P('fascia', 0, 0, 0, W, H, 22, 'glass-black'));
      parts.push(P('body', (W - B.w) / 2, (H - B.h) / 2, 22, B.w, B.h, B.d, 'steel-dark'));
      parts.push(P('handle', W * 0.1, H - (c.kind === 'oven' ? 70 : 40), -30, W * 0.8, 16, 24, 'steel', 'cylinder'));
    }
    const bay = KITCHEN.tallBays[c.kind];
    out.needs = top ? { unit: 'the counter, or K7\'s open microwave unit', open: KITCHEN.wallOpen }
      : { unit: c.kind === 'oven' ? 'K12 oven housing' : 'K12 microwave housing', bay, body: B };
    out.datum = top ? 'the counter or the shelf it stands on' : "the bay's floor";
  } else if (c.kind === 'purifier') {
    parts.push(P('body', 0, 0, 0, W, H, D, 'white-plastic', 'rounded')); parts.push(P('tank window', W * 0.2, H * 0.35, -1, W * 0.6, H * 0.3, 1, 'glass-blue'));
    parts.push(P('tap', W / 2 - 10, -40, 40, 20, 50, 20, 'steel', 'cylinder'));
    out.needs = { unit: KINDS.purifier.unit, gap: KITCHEN.gap.mm, clearTop: KINDS.purifier.clearTop.mm };
    out.datum = `the counter's top, ${counterTop} mm (hung on the wall above it)`;
  } else if (c.kind === 'fridge') {
    const doors = c.form === 'single' ? [[0, 0, W, H]] : c.form === 'double' ? [[0, H * 0.72, W, H * 0.28], [0, 0, W, H * 0.72]] : c.form === 'side-by-side' ? [[0, 0, W / 2, H], [W / 2, 0, W / 2, H]] : [[0, H * 0.4, W / 2, H * 0.6], [W / 2, H * 0.4, W / 2, H * 0.6], [0, 0, W / 2, H * 0.4], [W / 2, 0, W / 2, H * 0.4]];
    parts.push(P('cabinet', 0, 0, 40, W, H, D - 40, 'steel-grey'));
    doors.forEach(([x, y, w, h], i) => parts.push(P(`door ${i + 1}`, x + 2, y + 2, 0, w - 4, h - 4, 40, 'steel-grey')));
    const C = KINDS.fridge.clear;
    out.needs = { unit: KINDS.fridge.unit, opening: { w: W + 2 * C.side, h: H + C.top, d: D + C.back } };
    out.datum = 'the floor';
  } else if (c.kind === 'dishwasher' || c.kind === 'washer') {
    parts.push(P('body', 0, 0, 0, W, H, D, f.panel ? 'steel-dark' : 'white-plastic'));
    if (f.panel) parts.push(P('door panel (the run\'s front)', 0, 0, -18, W, H - 100, 18, 'front'));
    else if (c.kind === 'washer' && c.form === 'front-load') parts.push(P('porthole', W / 2 - 160, H * 0.3, -6, 320, 320, 6, 'glass-black', 'cylinder-z'));
    else parts.push(P('controls', 20, H - 90, -2, W - 40, 70, 2, 'print'));
    const C = K.clear;
    // which of the base run's lines (box and legs) it fits under
    const lines = [];
    for (const box of KITCHEN.boxLine.boxes) for (const legs of KITCHEN.boxLine.legs) if (H + C.top <= box + legs) lines.push({ box, legs, under: box + legs });
    out.needs = f.floorOnly ? { unit: 'the floor, no counter over it' } : { unit: K.unit, gap: { w: W + 2 * C.side, h: H + C.top }, under, lines };
    out.datum = 'the floor';
  } else if (c.kind === 'otg') {
    parts.push(P('body', 0, 0, 0, W, H, D, 'steel-dark')); parts.push(P('door glass', 20, 30, -2, W * 0.64, H - 60, 2, 'glass-black')); parts.push(P('knobs', W * 0.74, 40, -14, 40, H - 80, 14, 'steel'));
    out.needs = { unit: KINDS.otg.unit, gap: KITCHEN.gap.mm, clearTop: KINDS.otg.clearTop.mm };
    out.datum = 'the counter\'s top';
  }
  out.parts = parts;
  return out;
}

/** the checks: each { id, severity: 'must' | 'should', ok, why }; a must failing means the form can't be placed so */
export function checkAppliance(a) {
  const c = a.cfg, f = formOf(c.kind, c.form), K = KINDS[c.kind], rs = [], add = (id, severity, ok, why) => rs.push({ id: `A1.${c.kind}.${id}`, severity, ok: !!ok, what: why });
  // every axis inside what the rules allow
  const [rw, rd, rh] = f.range; add('size', 'must', a.W >= rw[0] && a.W <= rw[1] && a.D >= rd[0] && a.D <= rd[1] && a.H >= rh[0] && a.H <= rh[1], `${a.W} x ${a.D} x ${a.H} inside ${rw.join('-')} x ${rd.join('-')} x ${rh.join('-')}`);
  const CT = KITCHEN.counter, cutDepthMax = CT.depth - CT.frontIn - CT.backIn;
  if (c.kind === 'hob') {
    add('counter', 'must', a.cutout.d <= cutDepthMax, `its cut-out ${a.cutout.d} deep in a ${CT.depth} counter, ${CT.frontIn} clear at the front and ${CT.backIn} at the back (at most ${cutDepthMax})`);
    add('unit', 'must', a.needs.W != null && a.needs.minW <= a.needs.range[1], `a hob unit at least ${a.needs.minW} wide (V3 makes ${a.needs.range.join(' to ')}): ${a.needs.W ?? 'none'}`);
    add('drawer', 'must', a.needs.hangs <= 100, `the burner box hangs ${a.needs.hangs} under the counter; the hob unit's top drawer passes under its 50 mm front rail (K4)`);
  }
  if (c.kind === 'sink') {
    add('counter', 'must', a.cutout.d <= cutDepthMax, `its cut-out ${a.cutout.d} deep in a ${CT.depth} counter (at most ${cutDepthMax})`);
    add('unit', 'must', a.needs.W != null && a.needs.minW <= a.needs.range[1], `${a.needs.unit} at least ${a.needs.minW} wide (V3 makes ${a.needs.range.join(' to ')}): ${a.needs.W ?? 'none'}`);
    add('hang', 'must', a.needs.hangs <= K.hang.max, `the bowl ${a.needs.hangs} deep, the sink unit leaves ${K.hang.max}`);
  }
  if (c.kind === 'chimney') {
    add('over-hob', 'should', a.W >= a.mount.hobW, `at least as wide as the hob it serves (${a.W} over a ${a.mount.hobW} hob)`);
    if (!f.island) {
      const hood = a.parts[0].h, top = a.mount.bottomAt[0] + hood, line = 2110; // the wall row's top line (SKU Creator's rules: plinth and the 2,000 tall carcass)
      add('height', 'must', top <= line, `its hood ${hood} high, hung from ${a.mount.bottomAt[0]} (${a.mount.above[0]} over the hob), tops at ${top}, under the wall row's top line ${line}`);
    }
  }
  if (c.kind === 'oven' || c.kind === 'microwave') {
    if (f.top) { const O = KITCHEN.wallOpen, inW = O.w - 2 * KITCHEN.board, inH = O.h - 2 * KITCHEN.board, inD = O.d - 20;
      add('counter', 'must', a.H <= KITCHEN.gap.mm - 50, `${a.H} high under the wall units (${KITCHEN.gap.mm} over the counter, 50 for air)`);
      add('open-unit', 'should', a.W <= inW && a.H <= inH && a.D <= inD, `in K7's open unit (inside ${inW} x ${inH} x ${inD})${a.D > inD ? ': too deep, it stays on the counter' : ''}`); }
    else { const B = K.body, bay = a.needs.bay;
      add('bay', 'must', B.w <= bay.w && B.h <= bay.h && B.d <= bay.d, `its body ${B.w} x ${B.h} x ${B.d} in K12's ${c.kind} bay (${bay.w} x ${bay.h} x ${bay.d})`);
      add('fascia', 'must', a.W >= bay.w + 2 * 10 && a.W <= 600, `its fascia ${a.W} covers the 600 housing's opening (the housing's sides 16 each)`); }
  }
  if (c.kind === 'purifier') add('gap', 'must', a.H + a.needs.clearTop <= a.needs.gap, `${a.H} high with ${a.needs.clearTop} over it, under the wall units ${a.needs.gap} over the counter`);
  if (c.kind === 'otg') add('gap', 'must', a.H + a.needs.clearTop <= a.needs.gap, `${a.H} high with ${a.needs.clearTop} over it, under the wall units ${a.needs.gap} over the counter`);
  if (c.kind === 'fridge') { const o = a.needs.opening; add('opening', 'must', o.h <= 2110, `an opening ${o.w} wide and ${o.h} high in the tall bank (its top line 2,110)`); add('proud', 'should', o.d <= 600 + 80, `it stands ${o.d - 578} in front of the base units' fronts`); }
  if ((c.kind === 'dishwasher' || c.kind === 'washer') && !f.floorOnly) {
    const L = a.needs.lines, std = KITCHEN.boxLine.boxes[0], stdLegs = KITCHEN.boxLine.legs[0], line = (l) => `a ${l.box} box on ${l.legs} legs (${l.under})`;
    add('under', 'must', L.length, `${a.needs.gap.h} under the counter: fits ${L.length ? L.map(line).join(', ') : 'no line V3 makes'}`);
    add('standard-line', 'should', L.some((l) => l.box === std && l.legs === stdLegs), `under the standard run (${std} on ${stdLegs}: ${std + stdLegs})${L.some((l) => l.box === std && l.legs === stdLegs) ? '' : `: the run it stands in is made at ${line(L[0] ?? { box: '?', legs: '?', under: '?' })} or higher`}`);
    add('depth', 'must', a.D <= KITCHEN.counter.depth, `${a.D} deep under a ${KITCHEN.counter.depth} counter`);
    add('flush', 'should', a.D <= KINDS.dishwasher.fronts.mm, `${a.D} deep against the run's fronts at ${KINDS.dishwasher.fronts.mm}${a.D > KINDS.dishwasher.fronts.mm ? `: ${a.D - KINDS.dishwasher.fronts.mm} proud of them` : ''}`);
  }
  if (c.kind === 'sink' && a.needs.drainOver) add('drain-over', 'should', true, `its drainboard runs ${a.needs.drainOver} on over the next base unit`);
  return rs;
}

export const passes = (rs) => rs.every((r) => r.ok || r.severity !== 'must');
