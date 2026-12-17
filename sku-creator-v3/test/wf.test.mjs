// Loop WF: the wardrobe's front types, a layer over W1, W2 and W3
import test from 'node:test';
import assert from 'node:assert/strict';
import { configs, build, check, refusals, coverage, TYPES } from '../src/loops/wf.mjs';
import { FINISHES, GLASSES, NOT_BUILT, frontKg, hingesForKg, trackFor } from '../src/rules/finishes.mjs';
import { hingesFor } from '../src/rules/kitchen-base.mjs';

const must = (u) => check(u).filter((r) => !r.ok && r.severity === 'must').map((r) => `${r.id}: ${r.what}`);
const W2C = { base: 'W2', layout: '(S|S)', opening: 'Handle', maker: 'hettich', H: 2000, W: 1200, D: 560, hand: 'L' };

test('every WF configuration holds every must, on every base and every front type', () => {
  const cs = configs(), seen = new Set();
  for (const c of cs) { assert.deepEqual(must(build(c)), [], JSON.stringify(c)); seen.add(`${c.base}|${c.finish}|${c.glass}`); }
  for (const b of ['W1', 'W2', 'W3']) for (const t of TYPES) if (!(b === 'W3' && t.finish === 'membrane')) assert.ok(seen.has(`${b}|${t.finish}|${t.glass}`), `${t.finish} ${t.glass ?? ''} on ${b}`);
});
test('PD\'s list is there: laminate, acrylic, membrane, and an aluminium frame with plain, frosted and tinted glass', () => {
  for (const k of ['prelam', 'laminate', 'acrylic', 'membrane', 'alu']) assert.ok(FINISHES[k], k);
  for (const g of ['clear', 'frosted', 'tinted', 'fluted']) assert.ok(GLASSES[g], g);
  assert.ok(['grey', 'bronze'].every((t) => GLASSES.tinted.shades.includes(t)));
  // PD, 11 Dec 2026: keep mirror, PU and lacquered glass; veneer out
  assert.ok(FINISHES.mirror && FINISHES.pu && GLASSES.lacquered); assert.ok(!FINISHES.veneer && NOT_BUILT.Veneer);
});
test('PU: 18 mm, painted round its edges (no band), cups and a drilled handle; lacquered glass opaque in the aluminium frame', () => {
  const pu = build({ ...W2C, finish: 'pu' });
  for (const d of pu.doors) { assert.equal(d.t, 18); assert.equal(d.edge.band, false); assert.equal(d.hingeType, 'cup'); }
  assert.deepEqual(must(pu), []);
  const lq = build({ ...W2C, finish: 'alu', glass: 'lacquered' });
  assert.equal(lq.doors[0].finish.glass.kind, 'lacquered'); assert.ok(lq.doors[0].finish.glass.look.opacity > 0.9); assert.deepEqual(must(lq), []);
});
test("an aluminium frame over drawers is a mixed front (PD): its doors in the frame, its drawer fronts board, none refused", () => {
  const u = build({ ...W2C, layout: '[D/D](S|S)', W: 900, finish: 'alu', glass: 'frosted' });
  assert.deepEqual(u.refused, []); assert.deepEqual(must(u), []); assert.equal(u.finish.mixed.drawers, 'prelam');
  for (const f of u.fronts.filter((x) => x.kind === 'drawer')) { assert.equal(f.finish.id, 'prelam'); assert.equal(f.t, 18); assert.ok(f.pull); }
  for (const d of u.doors) { assert.equal(d.finish.id, 'alu'); assert.equal(d.hingeType, 'alu'); }
  assert.ok(!Object.keys(refusals()).some((k) => /^alu:.* on W2 \[D/.test(k)), 'no aluminium refusal left on a drawer layout');
});
test('an aluminium frame: 20 mm, no band, hung on the alu-frame hinge with no cup drilled, a profile pull and no handle holes', () => {
  const u = build({ ...W2C, finish: 'alu', glass: 'tinted-grey' });
  assert.equal(u.finish.t, 20); assert.equal(u.finish.edge.band, false);
  for (const d of u.doors) { assert.equal(d.hingeType, 'alu'); assert.equal(d.t, 20); assert.ok(d.pull); }
  assert.ok(!u.holes.some((h) => h.purpose === 'hinge cup' || h.purpose === 'handle'));
  assert.equal(u.doors[0].finish.glass.id, 'tinted:grey');
});
test('a board front keeps its cups and drilled handle, banded at its own band', () => {
  const u = build({ ...W2C, finish: 'laminate' });
  for (const d of u.doors) { assert.equal(d.hingeType, 'cup'); assert.equal(u.holes.filter((h) => h.part === d.id && h.purpose === 'hinge cup').length, d.hinges.length); assert.ok(u.holes.some((h) => h.part === d.id && h.purpose === 'handle')); assert.equal(d.edge.mm, 2); }
  assert.equal(build({ ...W2C, finish: 'membrane' }).doors[0].edge.band, false);
});
test("the hinge count is the larger of the size rule's and the weight's", () => {
  for (const finish of ['prelam', 'mirror']) for (const H of [1712, 2128]) {
    const u = build({ ...W2C, H, finish });
    for (const d of u.doors) assert.equal(d.hinges.length, Math.max(hingesFor(d.h, d.w), hingesForKg(frontKg(FINISHES[finish], d.w, d.h))));
  }
  assert.equal(hingesForKg(14.9), 3); assert.equal(hingesForKg(35), 5);
  // a heavy door gets more than the size rule's: a mirror single door 600 x 2,000 (about 31 kg, 5 hinges for the size's 4)
  const m = build({ ...W2C, layout: 'S', W: 600, finish: 'mirror' }).doors[0];
  assert.ok(m.hinges.length > hingesFor(m.h, m.w), `${m.kg} kg, ${m.hinges.length} hinges`);
});
test("membrane is made to 600 wide: refused on a sliding wardrobe's doors and wide drawer fronts, with why", () => {
  const u = build({ base: 'W3', layout: '2', opening: 'Inset', maker: 'hettich', H: 2000, W: 1800, D: 600, finish: 'membrane' });
  assert.ok(u.refused.some((w) => /made to 600/.test(w)));
  assert.ok(Object.entries(refusals()).some(([k, v]) => /^membrane on W3/.test(k) && /made to 600/.test(v.why)));
  assert.ok(Object.entries(refusals()).some(([k]) => /^membrane on W1 .* G-profile/.test(k)));
});
test('a sliding wardrobe takes the lightest track that carries its heaviest door: a mirror door needs the 80 kg track', () => {
  const lam = build({ base: 'W3', layout: '2', opening: 'Overlay', maker: 'hettich', H: 2128, W: 2200, D: 600, finish: 'laminate' });
  const mir = build({ base: 'W3', layout: '2', opening: 'Overlay', maker: 'hettich', H: 2128, W: 2200, D: 600, finish: 'mirror' });
  assert.equal(lam.track.kg, 50); assert.ok(lam.finish.heaviest <= 50);
  assert.ok(mir.finish.heaviest > 50); assert.equal(mir.track.kg, 80);
  assert.equal(trackFor(100, 20), null);
});
test('a loft in an aluminium frame: its top filler in prelam, push to open keeps its latches', () => {
  const u = build({ base: 'W1', layout: '(S|S)', opening: 'Push', maker: 'hettich', H: 720, W: 900, D: 560, on: 'wardrobe', top: 100, hand: 'L', shelves: 1, finish: 'alu', glass: 'frosted' });
  assert.equal(u.fronts.find((f) => f.kind === 'filler').finish.id, 'prelam'); assert.equal(u.latches.length, 2); assert.deepEqual(must(u), []);
});
test('coverage: every wardrobe and loft module mapped gets a call, with what homes chose on it', () => {
  const cov = coverage();
  assert.ok(cov.length > 100 && cov.every((c) => c.status));
  assert.ok(cov.some((c) => c.status !== 'not covered' && c.chosen && Object.keys(c.chosen).length));
});

test("PD: fluted takes the tints tinted does, lacquered its colours; a shade changes the colour, never the build", async () => {
  const { GLASSES, LACQUER, finishOf } = await import('../src/rules/finishes.mjs');
  const { variants } = await import('../src/loops/wf.mjs');
  for (const t of ['bronze', 'black']) { assert.ok(GLASSES.fluted.shades.includes(t)); assert.ok(GLASSES.tinted.shades.includes(t)); }
  assert.ok(GLASSES.fluted.shades.includes('clear'));
  assert.ok(GLASSES.tinted.shades.every((t) => GLASSES.fluted.shades.includes(t)));
  assert.ok(Object.keys(LACQUER).length >= 50);
  const a = build({ ...W2C, finish: 'alu', glass: 'fluted:black' }), b = build({ ...W2C, finish: 'alu', glass: 'fluted:clear' });
  assert.equal(a.doors[0].finish.glass.label, 'Black fluted'); assert.deepEqual(must(a), []);
  assert.deepEqual(a.doors.map((d) => [d.kg, d.t]), b.doors.map((d) => [d.kg, d.t]));
  assert.equal(finishOf('alu', 'fluted:pink'), null);
  const v = variants(); assert.ok(v.total > configs().length); assert.equal(v.byType['alu:lacquered'].shades, Object.keys(LACQUER).length);
});
