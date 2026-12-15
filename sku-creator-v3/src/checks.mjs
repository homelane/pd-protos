// SKU Creator V3, loop K1: every rule, checked on every configuration the loop builds. A must that fails keeps the loop
// from going live; a should is reported. Each check names its rule; the same ids appear in the loop's record.
import { RULES, counterAt, heightAllowed, hingesFor, widthAllowed, widthsFor, isDrawerLayout, partitionAllowed, partitionMinWidth } from './rules/kitchen-base.mjs';
import { MAKERS, runnerFor } from './makers.mjs';
import { FITOUT, BASKETS, CHANNEL, basketMakerFor } from './rules/drawer-fitout.mjs';

export const CHECKS = [
  { id: 'K1.height.grid', severity: 'must', rule: `The carcass height is in its range (${RULES.box.heightRange.join(' to ')} mm) on its ${RULES.box.heightStep} mm step (PD, 11 Dec 2026); the holes are placed on the 32 mm grid counted up from the bottom joint, the top joint at the top board's centre.` },
  { id: 'K1.height.counter', severity: 'should', rule: `The counter top lands in EN 1116's band (${RULES.box.counterBand.join(' to ')} mm) on one of Nucleus's legs (${RULES.box.legRange.join(' or ')} mm). A should: the box height is the kitchen's choice (PD, 11 Dec 2026).` },
  { id: 'K1.width.rule', severity: 'must', rule: 'Every unit is made at any width in its range, in 1 mm steps (PD, 10 Dec 2026).' },
  { id: 'K1.fronts.fit', severity: 'must', rule: 'The fronts lie inside the box face, at least the reveal in from each edge, and never overlap.' },
  { id: 'K1.joints.grid', severity: 'must', rule: "Every joint sits where its board is: the bottom's at the grid's start (half a board up), the top rails' at the top board's centre (an upright rail's inside the rail), a fixed shelf's on a grid line." },
  { id: 'K1.drawers.fit', severity: 'must', rule: 'Every drawer box sits on a grid line and clears the bottom, the box below, the box above and the top rail.' },
  { id: 'K1.drawers.shift', severity: 'should', rule: 'A runner moves at most 16 mm from where its front would put it (32 at most, a must).' },
  { id: 'K1.runner.depth', severity: 'must', rule: "The maker's runner fits the box's inside depth (the longest that does is used)." },
  { id: 'K1.runner.grid', severity: 'must', rule: "The maker's runner holes fall on the 32 mm grid across the depth (37 mm, then 32 mm steps)." },
  { id: 'K1.hinges', severity: 'must', rule: "Each door has the maker's hinge count for its height and width, each plate on two grid lines, at most 16 mm from its place." },
  { id: 'K1.drawerbox.width', severity: 'must', rule: "The drawer box is the maker's size for the inside width, and at least 150 mm wide." },
  { id: 'K1.side.specific', severity: 'must', rule: 'Each side panel is drilled only for what is fixed to it: its joints, the runners of the drawers it carries, the plates of the doors hinged on it, a fixed shelf. No line boring.' },
  { id: 'K1.shelves', severity: 'must', rule: 'A shutter unit has the shelves asked for (0 to 3), each on pins on a grid line, spread through the door zone, at least 120 mm apart and clear of the drawer above.' },
  { id: 'K1.partition', severity: 'must', rule: 'A centre partition goes only in a two-shutter unit whose bays each keep 300 mm inside, fixed at the bottom and the top.' },
  { id: 'K1.holes.clash', severity: 'must', rule: 'No two holes on a side panel meet.' },
  { id: 'K1.shelf.open', severity: 'must', rule: 'An open space under a drawer has a fixed shelf under the drawer, clear of the drawer box.' },
  { id: 'K1.maker.data', severity: 'should', rule: "Every number for the kitchen's maker is the maker's own published figure; any assumed number is named until its drawings come." },
];
// what goes in a drawer: checked on a unit whose drawers are fitted out (any loop)
export const FITOUT_CHECKS = [
  { id: 'K1.fitout.fit', severity: 'must', rule: "Each insert fits inside its drawer box (its width, depth and height, under the drawer above); each stainless steel basket is made for the cabinet's width, fits under the drawer above, and runs on its channels on the drawer's grid line in place of the runners." },
  { id: 'K1.fitout.cutlery', severity: 'must', rule: 'A cutlery insert is cut to the box, at least three compartments, every divider inside the tray, a tray for the runner\'s length, in a box with sides of 70 mm or more.' },
  { id: 'K1.fitout.opening', severity: 'should', rule: "A plate rack's drawer opens 360 mm or more, so the plates stand clear (Hettich's recommendation)." },
  { id: 'K1.fitout.loose', severity: 'should', rule: 'An inlet fills its box: no more than 60 mm to spare either side (else a wider cabinet takes the next size).' },
  { id: 'K1.fitout.maker', severity: 'should', rule: "Every fit-out is the kitchen's maker's: Hettich's inserts are made for its InnoTech Atira box; a basket is the maker's own (Tyrox's in a Tyrox kitchen, Hettich's otherwise until Häfele's are researched)." },
  { id: 'K1.fitout.data', severity: 'should', rule: "Every fit-out number is the maker's own; any assumed number is named until its drawings come." },
];
// loop K2's own rules, checked on a unit with a full top (the K1 rules above hold on it too)
export const K2_CHECKS = [
  { id: 'K2.top', severity: 'must', rule: 'The full top joins the sides on the grid at the bottom\'s places (one side panel, the same turned top to bottom), and the back runs into its groove.' },
  { id: 'K2.pullout', severity: 'must', rule: 'A bottle pull-out is made at a standard width (150, 200, 300 mm); its rack sits on two pairs of runners on grid lines, inside the box.' },
  { id: 'K2.basket', severity: 'must', rule: 'A wicker basket goes in an open space at the basket\'s own widths (450, 600 mm), each on its channels on a grid line, apart and under the top.' },
  { id: 'K2.shelf.over', severity: 'must', rule: 'An open space over a drawer has a fixed shelf over the drawer, clear of the drawer box.' },
  { id: 'K2.corner', severity: 'must', rule: "A blind corner's door is Nucleus's (W - D - 92, at least 298 mm) or a set width with a blind corner panel over the rest; a corner fitting takes its own door width, from its least carcass, on its holes on the door's side." },
  { id: 'K2.corner.clear', severity: 'should', rule: "The blind part keeps the next run's depth and 92 mm, so the next run clears the door without an offset (else the run solver, loop K13, adds one)." },
  { id: 'K2.corner.maker', severity: 'should', rule: "The corner fitting is the kitchen's maker's; Hettich's is used in any kitchen until another maker's is sold (Tyrox makes none)." },
  { id: 'K2.fitting.data', severity: 'should', rule: "Every number for a pull-out rack, a basket or a corner fitting is the maker's own; any assumed number is named until its drawings come." },
];
const R1 = (x) => Math.round(x * 10) / 10;

/** every check on one built unit */
export function checkUnit(u, R = RULES) {
  const out = [], put = (id, ok, what) => out.push({ id, severity: CHECKS.find((c) => c.id === id).severity, ok, what });
  const t = u.t, P = R.system32.pitch;
  put('K1.height.grid', heightAllowed(u.H, R), `${u.H} mm${heightAllowed(u.H, R) ? '' : R.box.heights === RULES.box.heights ? `, outside ${R.box.heightRange.join(' to ')} or off the ${R.box.heightStep} mm step` : `, ${u.H - t} mm is not a whole number of 32 mm steps`}`);
  const legs = R.box.legRange, inBand = [legs[0], R.box.legs, legs[1]].map((l) => counterAt(u.H, R, l)), ok = inBand.some((c) => c >= R.box.counterBand[0] && c <= R.box.counterBand[1]);
  put('K1.height.counter', ok, `counter at ${counterAt(u.H, R)} mm on ${R.box.legs} mm legs (${inBand[0]} to ${inBand[2]} across the legs' adjustment)`);
  { const w = widthsFor(u.layout, R); put('K1.width.rule', widthAllowed(u.layout, u.W, R), w.kind === 'standard' ? `${u.W} mm, of its standard widths ${w.list.join(', ')} mm` : `${u.W} mm, in its range ${w.min} to ${w.max} mm, 1 mm steps${w.usual.length && !w.usual.includes(u.W) ? ' (not one of the usual sizes)' : ''}`); }
  // fronts inside the face and apart
  const rv = R.fronts.reveal - 0.01, bad = [];
  const mv = u.moving ?? u.fronts, flat = u.fronts.filter((f) => f.kind !== 'return');
  for (const f of mv) if (f.x0 < rv || f.y0 < (u.floorAt != null && u.floorAt < 0 ? u.floorAt + 1 : rv) || f.x0 + f.w > u.W - rv || f.y0 + f.h > u.H - rv || f.w <= 0 || f.h <= 0) bad.push(`${f.name} outside`);
  for (const f of flat) if (f.x0 < -0.01 || f.x0 + f.w > u.W + 0.01 || f.y0 < (u.floorAt != null && u.floorAt < 0 ? u.floorAt + 1 : 0) - 0.01 || f.y0 + f.h > u.H + 0.01) bad.push(`${f.name} outside`);
  for (let i = 0; i < flat.length; i++) for (let j = i + 1; j < flat.length; j++) { const a = flat[i], b = flat[j]; if (a.x0 < b.x0 + b.w - 0.5 && b.x0 < a.x0 + a.w - 0.5 && a.y0 < b.y0 + b.h - 0.5 && b.y0 < a.y0 + a.h - 0.5) bad.push(`${a.name} over ${b.name}`); }
  put('K1.fronts.fit', !bad.length, bad.length ? bad.join('; ') : `${u.fronts.length} front(s) inside the face`);
  const onLine = (v) => Math.abs(((v - t / 2) % P + P) % P) < 0.05 || Math.abs(((v - t / 2) % P + P) % P - P) < 0.05;
  const jv = [...new Set(u.side.L.holes.filter((h) => h.purpose === 'joint bolt').map((h) => h.v))];
  const bands = u.parts.filter((p) => p.upright).map((p) => [p.box[1], p.box[4]]);
  const atTop = (v) => Math.abs(v - (u.H - t / 2)) < 0.05 || bands.some(([a, b]) => v > a && v < b);
  put('K1.joints.grid', jv.every((v) => onLine(v) || atTop(v)), `joints at ${jv.join(', ')} mm`);
  const unfit = u.drawers.filter((d) => !d.fit);
  put('K1.drawers.fit', !unfit.length, unfit.length ? `${unfit.length} drawer(s) with no grid line: ${unfit.map((d) => d.name).join(', ')}` : `${u.drawers.length} drawer(s) on grid lines`);
  const maxShift = Math.max(0, ...u.drawers.filter((d) => d.fit).map((d) => Math.abs(d.shift)));
  out.push({ id: 'K1.drawers.shift', severity: maxShift > 32 ? 'must' : 'should', ok: maxShift <= 16, what: u.drawers.length ? `largest runner move ${maxShift} mm` : 'no drawers' });
  const run = runnerFor(u.maker, R.insideDepth);
  put('K1.runner.depth', !u.drawers.length || (run && run.minDepth <= R.insideDepth), run ? `${MAKERS[u.maker].name} ${run.length} mm runner, needs ${run.minDepth} of ${R.insideDepth} mm inside` : 'no runner fits');
  const rh = run?.holes ?? [];
  put('K1.runner.grid', rh.every((h) => ((h - R.system32.firstRow) % P) === 0), `runner holes at ${rh.join(', ')} mm from the front`);
  const hb = [];
  for (const d of u.doors) {
    const want = hingesFor(d.h, d.w, R);
    if (d.hinges.length !== want) hb.push(`${d.name}: ${d.hinges.length} hinges, the rule says ${want}`);
  }
  const hs = u.shifts.filter((s) => s.purpose === 'hinge plate'), hmax = Math.max(0, ...hs.map((s) => Math.abs(s.shift)));
  if (hmax > 16) hb.push(`a hinge plate moves ${hmax} mm`);
  put('K1.hinges', !hb.length, hb.length ? hb.join('; ') : u.doors.length ? `${u.doors.reduce((a, d) => a + d.hinges.length, 0)} hinges, largest plate move ${hmax} mm` : 'no doors');
  const bw = u.drawers.map((d) => d.box?.w ?? 0);
  put('K1.drawerbox.width', bw.every((w) => w >= 150), u.drawers.length ? `drawer box ${R1(bw[0])} mm wide (${MAKERS[u.maker].name}: inside width less ${MAKERS[u.maker].bottomFromInside})` : 'no drawers');
  {
    const extra = [];
    for (const s of ['L', 'R']) {
      const hs = u.side[s].holes, hingedHere = u.doors.filter((d) => d.hinge === s);
      if (hs.some((h) => h.purpose === 'line bore')) extra.push(`${s}: line boring`);
      const plates = hs.filter((h) => h.purpose === 'hinge plate').length, wantPlates = hingedHere.reduce((a, d) => a + d.hinges.length * R.hinge.plate.holes, 0);
      if (plates !== wantPlates) extra.push(`${s}: ${plates} hinge plate holes for ${wantPlates}`);
      const runners = hs.filter((h) => h.purpose === 'runner').length, wantRun = u.drawers.filter((d) => d.fit && !(d.fitout?.kind === 'basket' && d.fitout.fit)).length * (runnerFor(u.maker, R.insideDepth)?.holes.length ?? 0);
      if (runners !== wantRun) extra.push(`${s}: ${runners} runner holes for ${wantRun}`);
      const pins = hs.filter((h) => h.purpose === 'shelf pin').length, wantPins = (u.shelves ?? []).filter((x) => x.fit).reduce((a, x) => a + x.positions.length * 2, 0);
      if (pins !== wantPins) extra.push(`${s}: ${pins} shelf pin holes for ${wantPins}`);
      const po = hs.filter((h) => h.purpose === 'pullout runner').length, wantPo = u.pullout ? u.pullout.runs.length * R.pullout.holes.length : 0;
      if (po !== wantPo) extra.push(`${s}: ${po} pull-out runner holes for ${wantPo}`);
      const bk = hs.filter((h) => h.purpose === 'basket runner').length, wantBk = (u.baskets ?? []).filter((b) => b.fit).length * R.basket.holes.length + (u.fitout ?? []).filter((f) => f?.kind === 'basket' && f.fit).length * CHANNEL.holes.length;
      if (bk !== wantBk) extra.push(`${s}: ${bk} basket channel holes for ${wantBk}`);
      const CF = u.corner?.fitting ? R.corner.fittings[u.corner.fitting] : null, cf = hs.filter((h) => h.purpose === 'corner fitting').length;
      const wantCf = CF && u.corner.side === s ? (CF.side?.lines.length ?? 0) * (CF.side?.holes.length ?? 0) : 0;
      if (cf !== wantCf) extra.push(`${s}: ${cf} corner fitting holes for ${wantCf}`);
      const hg = hs.filter((h) => h.purpose === 'hanger screw').length, wantHg = u.wall ? (u.hangers ?? []).filter((x) => x.side === s).length * 2 : 0;
      if (hg !== wantHg) extra.push(`${s}: ${hg} hanger screws for ${wantHg}`);
      const other = hs.filter((h) => !['joint bolt', 'dowel', 'hinge plate', 'runner', 'shelf pin', 'pullout runner', 'basket runner', 'corner fitting', 'hanger screw', 'lift mechanism', 'rail bracket', 'box connector'].includes(h.purpose));
      if (other.length) extra.push(`${s}: ${other.length} holes for nothing it holds`);
    }
    const n = u.side.L.holes.length + u.side.R.holes.length;
    put('K1.side.specific', !extra.length, extra.length ? extra.join('; ') : `${n} holes on the two sides, each for a joint or a fitting; ${u.side.L.symmetric ? 'one part, the same turned top to bottom' : 'a left and a right panel'}`);
  }
  {
    const sh = u.shelves ?? [], bad = [];
    if (u.shelvesAsked > u.shelvesMax) bad.push(`${u.shelvesAsked} shelves asked; this door zone holds ${u.shelvesMax}`);
    else if (sh.length !== u.shelvesAsked) bad.push(`${sh.length} shelves for ${u.shelvesAsked}`);
    const ok2 = sh.filter((x) => x.fit);
    for (let i = 1; i < ok2.length; i++) if (ok2[i].y0 - (ok2[i - 1].y0 + u.t) < R.shelves.minGap - 0.01) bad.push(`shelves ${i} and ${i + 1} too close`);
    const maxMove = Math.max(0, ...ok2.map((x) => Math.abs(x.shift)));
    put('K1.shelves', !bad.length, bad.length ? bad.join('; ') : u.corner?.fitting ? 'a corner fitting, no shelves' : (u.baskets ?? []).length ? 'baskets, no shelves' : !u.doors.length && !(u.top === 'full' && !(u.moving ?? []).length) && !u.shelfOver ? 'no shutters' : !sh.length ? `no shelves (holds up to ${u.shelvesMax})` : `${sh.length} shelf${sh.length > 1 ? 'ves' : ''} at ${ok2.map((x) => x.y0).join(', ')} mm (largest move from even spacing ${maxMove} mm)`);
  }
  {
    const p = u.parts.find((x) => x.id === 'partition'), allowed = partitionAllowed(u.layout, u.W, R);
    const fixed = p && u.holes.filter((h) => h.part === 'partition' && h.purpose === 'dowel').length >= 4;
    const ok3 = p ? allowed && fixed : true;
    put('K1.partition', ok3, p ? `centre partition, bays ${R1((u.W - 2 * u.t - R.partition.board) / 2)} mm inside${fixed ? '' : ', not fixed at both ends'}` : u.partitionAsked ? (allowed ? 'asked, not built' : `not offered at ${u.W} mm (two shutters from ${partitionMinWidth(R)} mm)`) : 'no partition');
  }
  {
    const clash = [];
    for (const s of ['L', 'R']) { const hs = u.side[s].holes; for (let i = 0; i < hs.length; i++) for (let j = i + 1; j < hs.length; j++) { const a = hs[i], b = hs[j]; if (Math.hypot(a.u - b.u, a.v - b.v) < (a.dia + b.dia) / 2 + 2) clash.push(`${s}: ${a.purpose} at ${a.u},${a.v} meets ${b.purpose} at ${b.u},${b.v}`); } }
    put('K1.holes.clash', !clash.length, clash.length ? clash.slice(0, 2).join('; ') : 'no two holes meet');
  }
  {
    const lowest = [...(u.moving ?? u.fronts)].sort((a, b) => a.y0 - b.y0)[0], open = lowest && lowest.kind === 'drawer' && lowest.y0 > R.shelf.openOver;
    const sh = u.parts.find((p) => p.id === 'shelf'), clear = !sh || u.drawers.every((d) => !d.box || d.box.y0 >= sh.box[4]);
    put('K1.shelf.open', !open || (sh && clear), !open ? 'no open space under a drawer' : sh ? `fixed shelf at ${sh.box[1]} to ${sh.box[4]} mm, the drawer box from ${Math.min(...u.drawers.map((d) => d.box?.y0 ?? 0))} mm${clear ? '' : ': the box sits on it'}` : 'open under the drawer, no shelf');
  }
  const assumed = u.drawers.length ? MAKERS[u.maker].assumed ?? [] : [];
  put('K1.maker.data', !assumed.length, assumed.length ? `${MAKERS[u.maker].name}: assumed until its drawings come: ${assumed.join('; ')}` : u.drawers.length ? `${MAKERS[u.maker].name}: its own published numbers (the runner's height excepted, drawn but not published)` : 'no drawers');
  if (u.top === 'full') checkK2(u, R, put, out);
  if ((u.fitout ?? []).some(Boolean)) checkFitout(u, out);
  return out;
}

/** what goes in the drawers */
function checkFitout(u, out) {
  const put = (id, ok, what) => out.push({ id, severity: FITOUT_CHECKS.find((c) => c.id === id).severity, ok, what });
  const fs = u.fitout.filter(Boolean), at = (f) => `${f.drawer}: ${f.name ?? f.key}`;
  {
    const bad = fs.filter((f) => !f.fit).map((f) => `${f.drawer}: ${f.key}, ${f.why}`);
    for (const f of fs.filter((x) => x.fit && x.kind === 'basket')) {
      const d = u.drawers.find((x) => x.name === f.drawer), holes = ['L', 'R'].map((s) => u.side[s].holes.filter((h) => h.purpose === 'basket runner' && Math.abs(h.v - d.row) < 0.05).length);
      if (holes.some((n) => n !== CHANNEL.holes.length)) bad.push(`${at(f)}: its channel holes are not on the drawer's line`);
      if (u.side.L.holes.some((h) => h.purpose === 'runner' && Math.abs(h.v - d.row) < 0.05)) bad.push(`${at(f)}: the drawer's runner holes are still there`);
    }
    for (const f of fs.filter((x) => x.fit && x.kind === 'insert')) {
      const d = u.drawers.find((x) => x.name === f.drawer);
      if (f.w > d.box.w + 0.01 || f.x0 < (u.W - d.box.w) / 2 - 0.01) bad.push(`${at(f)}: wider than the box`);
    }
    put('K1.fitout.fit', !bad.length, bad.length ? bad.join('; ') : fs.map((f) => `${f.drawer}: ${f.name}${f.article ? ` (${f.article})` : ''}, ${f.w} × ${f.l} × ${f.h} mm${f.holds ? `, holds ${f.holds}` : ''}`).join('; '));
  }
  const cut = fs.find((f) => f.key === 'cutlery' && f.fit);
  if (cut) {
    const ok = cut.compartments >= 3 && cut.dividers.every((x) => x > cut.x0 && x < cut.x1) && cut.l > 0;
    put('K1.fitout.cutlery', ok, `${cut.w} × ${cut.l} mm cut from the ${cut.band.join(' to ')} mm tray, ${cut.compartments} compartments (${cut.dividers.length} dividers and a ${cut.knife} mm cross tray at the back)${cut.article ? `, article ${cut.article}` : ''}`);
  }
  for (const f of fs.filter((x) => x.key === 'plate' && x.fit)) put('K1.fitout.opening', !f.short, f.short ? `${f.drawer}: a ${f.opening} mm opening, under the ${f.minOpening} Hettich recommends: a taller carcass or a deeper drawer` : `${f.drawer}: ${f.opening} mm open above the box`);
  for (const f of fs.filter((x) => x.kind === 'insert' && x.key !== 'cutlery' && x.fit)) put('K1.fitout.loose', !f.loose, f.loose ? `${at(f)}: ${f.spare} mm to spare each side (the ${f.cabinet} mm cabinet's size)` : `${at(f)}: ${f.spare} mm each side`);
  {
    const bad = [];
    const bm = basketMakerFor(u.maker);
    if (fs.some((f) => f.kind === 'insert') && u.maker !== 'hettich') bad.push(`Hettich's inserts are made for InnoTech Atira; in a ${MAKERS[u.maker].name} kitchen they are cut or placed loose`);
    if (fs.some((f) => f.kind === 'basket') && !u.maker.startsWith(bm)) bad.push(`${BASKETS[bm].name}'s baskets in a ${MAKERS[u.maker].name} kitchen, until its own are sold`);
    put('K1.fitout.maker', !bad.length, bad.length ? bad.join('; ') : "the kitchen's maker's");
  }
  {
    const named = new Set();
    for (const f of fs) { const src = f.kind === 'basket' ? BASKETS[f.maker] : FITOUT[f.key]; for (const a of src?.assumed ?? []) named.add(`${f.kind === 'basket' ? src.name : src.name}: ${a}`); }
    if (named.size) put('K1.fitout.data', false, `assumed until the drawings come: ${[...named].join(' · ')}`);
  }
}

/** loop K2's rules on a unit with a full top */
function checkK2(u, R, _put, out) {
  const put = (id, ok, what, sev) => out.push({ id, severity: sev ?? K2_CHECKS.find((c) => c.id === id).severity, ok, what });
  const t = u.t, P = R.system32.pitch, onLine = (v) => Math.abs((((v - t / 2) % P) + P) % P) < 0.05 || Math.abs((((v - t / 2) % P) + P) % P - P) < 0.05;
  {
    const top = u.parts.find((p) => p.id === 'top'), back = u.parts.find((p) => p.id === 'back') ?? u.parts.find((p) => p.id === 'backHigh'); // a tall housing's back is in two (K12)
    const jv = u.side.L.holes.filter((h) => h.purpose === 'joint bolt'), atTop = jv.filter((h) => h.v > u.H - t).map((h) => h.u).sort(), atBot = jv.filter((h) => h.v < t).map((h) => h.u).sort();
    if (u.bottom && u.bottom !== 'panel') { put('K2.top', !!top && atTop.length > 0, top ? `full top joined at ${atTop.join(' and ')} mm from the front (no bottom: loop K5)` : 'top missing'); }
    else {
    const ok = !!top && JSON.stringify(atTop) === JSON.stringify(atBot) && (u.openBack || u.back === 'none' || back.box[4] > u.H - t);
    put('K2.top', ok, ok ? `full top joined at ${atTop.join(' and ')} mm from the front, as the bottom; ${u.openBack ? 'an open back board on rails' : !back ? 'no back, rails at the rear' : `the back ${R1(back.box[4] - (u.H - t))} mm into its groove`}; ${u.side.L.symmetric ? 'each side one part, the same turned top to bottom' : 'the joints read the same turned; its fittings make a left and a right panel'}` : `top ${top ? '' : 'missing; '}joints at ${atTop.join(',')} against the bottom's ${atBot.join(',')}`);
    }
  }
  if (u.pullout || (u.moving ?? []).some((f) => f.kind === 'pullout')) {
    const p = u.pullout, bad = [];
    if (!R.pullout.widths.includes(u.W)) bad.push(`${u.W} mm is not a standard pull-out width`);
    if (!p || !p.runs.every((g) => g != null && onLine(g))) bad.push('a runner pair has no grid line');
    else if (p.rack.y0 < t || p.rack.y1 > u.H - t || p.rack.x1 - p.rack.x0 < 60) bad.push('the rack does not fit inside the box');
    put('K2.pullout', !bad.length, bad.length ? bad.join('; ') : `rack ${p.width} mm wide, ${p.rack.tiers} tiers, on runners at ${p.runs.join(' and ')} mm`);
  }
  if ((u.baskets ?? []).length) {
    const bs = u.baskets, bad = [];
    if (!R.basket.widths.includes(u.W)) bad.push(`${u.W} mm: a basket is made at ${R.basket.widths.join(' or ')} mm only`);
    if (bs.some((b) => !b.fit)) bad.push(`${bs.length} baskets asked; the open space holds ${u.basketsMax}`);
    const fit = bs.filter((b) => b.fit);
    for (let i = 1; i < fit.length; i++) if (fit[i].y0 < fit[i - 1].y0 + fit[i - 1].h + R.basket.gap - 0.01) bad.push(`baskets ${i} and ${i + 1} too close`);
    if (fit.some((b) => !onLine(b.g) || b.y0 + b.h > u.H - t - R.basket.clearTop + 0.01)) bad.push('a basket off the grid or under the top by less than the clearance');
    put('K2.basket', !bad.length, bad.length ? bad.join('; ') : `${fit.length} basket${fit.length > 1 ? 's' : ''}, ${fit[0].w} mm wide, on channels at ${fit.map((b) => b.g).join(', ')} mm`);
  }
  {
    const top = [...(u.moving ?? [])].sort((a, b) => b.y0 + b.h - (a.y0 + a.h))[0], open = top?.kind === 'drawer' && u.H - (top.y0 + top.h) > R.shelfOver.openOver;
    if (open) { const sh = u.parts.find((p) => p.id === 'shelfOver'), clear = sh && u.drawers.every((d) => !d.box || d.box.y0 + d.box.h <= sh.box[1] + 0.01); put('K2.shelf.over', !!sh && clear, sh ? `fixed shelf over the drawer at ${sh.box[1]} to ${sh.box[4]} mm${clear ? ', clear of the drawer box' : ': the drawer box meets it'}` : 'open over the drawer, no shelf'); }
  }
  if (u.corner) {
    const c = u.corner, CF = c.fitting ? R.corner.fittings[c.fitting] : null, door = u.doors[0], bad = [];
    const panel = u.fronts.find((f) => f.kind === 'panel');
    if (!door) bad.push('no door');
    else if (c.E) {
      if (!(CF ? CF.doors : R.corner.doors).includes(c.E)) bad.push(`a ${c.E} mm door${CF ? ` is not one ${CF.name} takes (${CF.doors.join(', ')})` : ' is not a set width'}`);
      if (Math.abs(door.w - (c.E - 2)) > 0.1) bad.push(`door ${door.w} mm for ${c.E - 2}`);
      if (!panel || Math.abs(panel.w - (u.W - c.E)) > 0.1) bad.push('no blind corner panel over the rest');
      if (CF && u.W < CF.minCarcass) bad.push(`${CF.name} needs a carcass of ${CF.minCarcass} mm or more`);
      if (CF && c.sideHoles + c.holes === 0) bad.push('the fitting is on no holes');
    } else {
      if (CF) bad.push('a corner fitting needs a set-width door');
      if (door.w < R.corner.runDoorMin - 0.01) bad.push(`door ${door.w} mm, under the ${R.corner.runDoorMin} mm sold`);
    }
    put('K2.corner', !bad.length, bad.length ? bad.join('; ') : `door ${door.w} mm on the ${c.side === 'L' ? 'left' : 'right'} side panel, blind ${c.blind} mm${panel ? ' behind a blind corner panel' : ''}${CF ? `; ${CF.name} (${CF.article}) on ${c.sideHoles} side and ${c.holes} bottom and top holes` : ''}`);
    const need = u.D + R.corner.clear - 1;
    put('K2.corner.clear', c.blind >= need - 0.01, c.blind >= need - 0.01 ? `blind ${c.blind} mm, the next run's ${u.D} mm and ${R.corner.clear} mm clear` : `blind ${c.blind} mm, under ${R1(need)}: the next run needs an offset of ${R1(need - c.blind)} mm (the run solver, loop K13)`);
    if (CF) put('K2.corner.maker', /^hettich/.test(u.maker), /^hettich/.test(u.maker) ? `${CF.name}, the kitchen's maker's` : `${CF.name} in a ${MAKERS[u.maker].name} kitchen: ${u.maker.startsWith('tyrox') ? 'Tyrox makes no corner fitting' : 'until its own is sold'}`);
  }
  {
    const named = [];
    if (u.pullout) named.push(`pull-out rack: runner holes ${R.pullout.holes.join(' and ')} mm, rack ${R.pullout.inset} mm in a side, ${R.pullout.length} mm long`);
    if ((u.baskets ?? []).some((b) => b.fit)) named.push(`basket: ${R.basket.h} mm high on ${R.basket.length} mm channels, holes ${R.basket.holes.join(' and ')} mm`);
    if (u.corner?.fitting) named.push(`${R.corner.fittings[u.corner.fitting].name}: ${R.corner.fittings[u.corner.fitting].assumed.join('; ')}`);
    if (named.length) put('K2.fitting.data', false, `assumed until the drawings come: ${named.join(' · ')}`);
  }
}

export const passes = (rs) => rs.every((r) => r.ok || r.severity !== 'must');
