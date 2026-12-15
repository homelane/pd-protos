// The five loads (PD, 28 Oct 2026: "add the five load rules"): what a unit weighs and carries against what holds it up
// (packages/core/src/loads.ts), and the rules that check them (rules/standards.ts).
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { boardZone, drawerAtWidth, drawerSystemFor, hingeOf, hingesFor, hingesForWeight, LOAD_SPEC, partKg, ratedKg, railSpans, RULE_LOG, STANDARD_RULES, type GeometryIR, type Part } from '@sku/core';

const box = (name: string, size: [number, number, number], o: Partial<Part> = {}): Part => ({ id: name, shape: 'box', size, at: [0, 0, 0], cut: { name, group: 'carcass' }, ...o } as Part);

test('a board weighs its volume at its density; a front takes a laminate face each side; glass is glass', () => {
  const ply = () => 'bwr-plywood';
  assert.equal(Math.round(partKg(box('Side panel', [18, 720, 560]), ply) * 10) / 10, 5.1, '18 x 720 x 560 at 700 kg/m3');
  assert.equal(Math.round(partKg(box('Back panel', [714, 789, 8]), ply) * 10) / 10, 3.2, 'a panel is not a pane');
  const door = partKg(box('Plain Shutter', [450, 720, 18], { slot: 'shutter' }), ply);
  assert.ok(Math.abs(door - (0.45 * 0.72 * 0.018 * 700 + 2 * 0.45 * 0.72 * LOAD_SPEC.laminate)) < 0.01);
  assert.ok(Math.abs(partKg(box('Glass pane', [400, 700, 5], { finish: 'glass' }), ply) - 0.4 * 0.7 * 0.005 * 2500) < 0.01);
  assert.equal(partKg(box('Rail end support', [8, 40, 30], { finish: 'metal' }), ply), 0, 'metal is not weighed');
});

test('hinges by a door\'s weight (Hettich), one more past 600 mm wide, none past the chart', () => {
  assert.equal(hingesForWeight(7.5, 450), 2);
  assert.equal(hingesForWeight(8.1, 600), 3);
  assert.equal(hingesForWeight(18.5, 598), 5);
  assert.equal(hingesForWeight(18.5, 640), 6);
  assert.equal(hingesForWeight(23, 450), 6, 'Blum: 6 to 27 kg');
  assert.equal(hingesForWeight(33, 450), null, 'past the charts');
});

test('the drilling count is the higher of the height table and the weight, one more past 600 mm wide', () => {
  assert.equal(hingesFor(1550, 450), 3, 'the height table steps at 1600, not 1500');
  assert.equal(hingesFor(1997, 598, 18.5), 5, 'a heavy wardrobe door takes its weight\'s count');
  assert.equal(hingesFor(720, 640), 3, 'a wide door one more');
  assert.equal(hingesFor(2000, 450, 40), 9, 'past the charts, one more for every 5 kg');
});

test('a drawer over 600 mm wide runs on the 50 kg class', () => {
  const acc = [{ id: 1, name: 'Innotech Pot n Pan Drawer - 470 mm - 30 kgs', make: 'Hettich', minH: 230, maxH: 748, minD: 535, maxD: 580 }];
  assert.equal(drawerSystemFor(acc, 560, 300, 580)?.pick.name, acc[0].name);
  const wide = drawerSystemFor(acc, 560, 300, 898)!;
  assert.equal(ratedKg(wide.pick.name), 50);
  assert.match(wide.pick.name, /Atira Pot and Pan/);
});

test('each door takes the hinge for how it hangs: the listed one, or the maker\'s named as not listed yet', () => {
  const fit = [{ id: 1, name: 'HETTICH - ONSYS 25MM SOFTCLOSE 9 CRANK HINGE-90+MOUNTING PLATE', make: 'Hettich', part_no: '9281435+9281438', category: 'Hinge - Soft-Close', motion: 'Soft-close' }];
  assert.equal(hingeOf(fit, 'half').part_no, '9281435+9281438');
  assert.equal(hingeOf(fit, 'wide').listed, false);
});

test('a hob, dishwasher or utility unit stands in the wet zone', () => {
  assert.equal(boardZone('Kitchen Base Modules', 'Hob Cabinet 3 Drawer'), 'wet');
  assert.equal(boardZone('Kitchen Base Modules', 'Dishwasher Unit'), 'wet');
  assert.equal(boardZone('Kitchen Base Modules', 'Base Cabinet 2 Shutter'), 'kitchen');
});

test('a drawer system\'s rating is the one its name states; a wider family carries more', () => {
  assert.equal(ratedKg('Innotech Pot n Pan Drawer - 470 mm - 30 kgs'), 30);
  assert.equal(ratedKg('HETTICH - PUSH TO OPEN TELE RUNNER 350 MM 35 KG'), 35);
  assert.equal(ratedKg('Blum Tandem Drawer plus- D Height'), null, 'no rating stated: not checked');
  const d = { name: 'Drawer', w: 598, h: 300, inner_dm3: 50, content: 10, self: 8, total: 18 };
  const wide = drawerAtWidth(d, 564, 864);
  assert.equal(wide.w, 898, 'a full-width drawer takes all the extra width');
  assert.ok(wide.total > d.total * 1.4 && wide.content > d.content * 1.5);
  assert.equal(drawerAtWidth({ ...d, w: 280 }, 564, 864).w, 429, 'one of two side by side takes its share');
});

test('a hanging rail spans what it is long', () => {
  const ir: GeometryIR = { parts: [{ id: 'r', shape: 'cylinder', size: [22, 1100, 22], at: [0, 0, 0], axis: 'x', cut: { name: 'Oval hanging rail', group: 'profile' } } as Part], bounds: { w: 1100, h: 2000, d: 560 }, metrics: {} };
  assert.deepEqual(railSpans(ir), [{ span: 1100, kg: 44, length: 1100, supports: 0 }]);
  ir.parts.push({ id: 's', shape: 'box', size: [8, 40, 30], at: [0, 0, 0], cut: { name: 'Rail centre support', group: 'hardware' } } as Part);
  assert.equal(railSpans(ir)[0].span, 550, 'a centre support halves the free span');
});

test('the five load rules are on the register and in the rule log', () => {
  const ids = ['std.drawer-load', 'std.drawer-wide', 'std.lift-up-load', 'std.hinge-weight', 'std.door-width', 'std.rail-span', 'std.rail-support', 'std.wall-hangers'];
  for (const id of ids) assert.ok(STANDARD_RULES.some((r) => r.id === id), id);
  assert.ok(STANDARD_RULES.filter((r) => ids.includes(r.id)).every((r) => r.tier === 'must'), 'load-bearing rules are must-haves (PD, 28 Oct 2026)');
  for (const id of ids) assert.ok(RULE_LOG.some((l) => l.date === '2026-10-28' && (l.rules as string[]).includes(id)), `${id} in the rule log`);
});
