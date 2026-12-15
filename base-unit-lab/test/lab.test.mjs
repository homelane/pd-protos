// Base Unit Lab: the box is built to its rulebook, its drilling matches SKU Creator V2's where they overlap, the analysis
// counts the side panels each way of drilling needs, and the server stays on this Mac and reads only.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { RULES, hingesFor, sourced } from '../src/rules.mjs';
import { buildUnit, jointPlaces, hingeCentres } from '../src/unit.mjs';
import { analyse } from '../src/analysis.mjs';

const ROOT = path.resolve(import.meta.dirname, '..');
// fronts as Nucleus writes B1S, B3DR and Gola-B3DR: formulas in W and H
const f = (z, h, kind = 'drawer') => ({ name: kind, type: kind === 'door' ? 'PS' : 'DF', kind, w: 'W-2', h, x: '1', z });
const L = {
  shutter: { key: 'S', label: '1 shutter', openings: { Handle: { fronts: [f('1', 'H-2', 'door')] } } },
  drawers3: { key: 'D3', label: '3 drawers, graduated', openings: {
    Handle: { fronts: [f('((3*H)/4)+1', '(H/4)-2'), f('(H/2)+1', '(H/4)-2'), f('1', '(H/2)-2')] },
    Gola: { fronts: [f('H-24-((H/4)-20)', '(H/4)-20'), f('H-24-((H/4)-20)-2-((H/4)-20)', '(H/4)-20'), f('1', '(H/2)-13')] } } },
};
const at = (sd, purpose) => sd.holes.filter((h) => h.purpose === purpose).map((h) => `${h.u},${h.v}`);

test('the box: 16 mm sides, a 6 mm back in a 6.5 x 8 groove 10 mm from the back', () => {
  const u = buildUnit(L.shutter, { W: 600 });
  const side = u.parts.find((p) => p.id === 'sideL'), back = u.parts.find((p) => p.id === 'back');
  assert.equal(side.box[3] - side.box[0], 16);
  assert.equal(Math.round((back.box[5] - back.box[2]) * 10) / 10, 6);
  assert.deepEqual(u.side.L.groove, { u0: 543.5, u1: 550, depth: 8 });
  assert.ok(back.box[2] >= RULES.back.groove.fromRear && back.box[5] <= RULES.back.groove.fromRear + RULES.back.groove.width, 'the back sits in the groove');
  assert.ok(back.box[0] < 16 && back.box[0] > 16 - 8, 'the back reaches into the side\'s groove');
});

test('the drilling matches SKU Creator V2 where they overlap (at 720 mm, the size V2 draws a base unit at)', () => {
  const s = buildUnit(L.shutter, { hand: 'L', H: 720 });
  assert.deepEqual(at(s.side.L, 'hinge plate'), ['37,85', '37,117', '37,603', '37,635']);
  assert.deepEqual(at(s.side.R, 'hinge plate'), [], 'a door alone hinged left: plates on the left only');
  const d = buildUnit(L.drawers3, { H: 720 });
  assert.deepEqual([...new Set(d.side.L.holes.filter((h) => h.purpose === 'runner').map((h) => h.v))], [51, 411, 591]);
  assert.deepEqual(at(d.side.L, 'joint bolt').slice(0, 2), ['37,8', '523,8']);
  assert.deepEqual(jointPlaces(0, 100), [{ at: 34, dowel: 66 }], 'a 100 mm rail: one connector and one dowel, centred');
  assert.equal(hingesFor(718, 598), 2); assert.equal(hingesFor(718, 898), 3, 'a door over 600 mm wide takes one more');
  assert.deepEqual(hingeCentres(718, 2), [100, 618]);
});

test('the box is built at the height it is sold at: 700 mm, its fronts from Nucleus\'s formulas', () => {
  assert.equal(RULES.box.H, 700);
  const d = buildUnit(L.drawers3, {});
  assert.deepEqual(d.fronts.map((x) => [x.y0, x.h]), [[526, 173], [351, 173], [1, 348]], 'B3DR at 700 mm');
  assert.deepEqual([...new Set(d.side.L.holes.filter((h) => h.purpose === 'runner').map((h) => h.v))], [51, 401, 576]);
  assert.deepEqual(at(buildUnit(L.shutter, {}).side.L, 'hinge plate'), ['37,85', '37,117', '37,583', '37,615']);
});

test('Gola: the channels where Nucleus leaves the gaps, the sides notched where each passes, the front rail set back', () => {
  const u = buildUnit(L.drawers3, { opening: 'Gola' });
  assert.deepEqual(u.channels.map((c) => [c.kind, c.y0, c.y1]), [['L', 665, 700], ['C', 338, 364]]);
  assert.deepEqual(u.side.L.notches, [{ v0: 665, v1: 700, depth: 36 }, { v0: 338, v1: 364, depth: 36 }]);
  assert.deepEqual(buildUnit(L.drawers3, { opening: 'Gola', golaNotch: false }).side.L.notches, []);
  assert.equal(u.parts.find((p) => p.id === 'railF').box[5], 560 - 36);
});

test('line-bored: one grid on every side, each runner on the nearest line its box clears; the one-panel grid reads the same turned over', () => {
  const u = buildUnit(L.drawers3, { drilling: 'line', origin: 36.5 });
  const lb = u.side.L.holes.filter((h) => h.purpose === 'line bore');
  assert.ok(lb.length > 60 && lb.every((h) => (h.v - 36.5) % 32 === 0));
  assert.ok(u.drawers.every((d) => d.fit && d.box.y0 >= 16), 'no drawer box into the bottom');
  const one = buildUnit(L.drawers3, { drilling: 'line', golaNotch: false, railBack: 36, mirror: true });
  assert.equal(one.side.L.key, one.side.L.turned, 'the panel turned top to bottom is the same');
  assert.equal(one.side.L.part, one.side.R.part, 'so one panel serves both sides');
  assert.notEqual(buildUnit(L.drawers3, {}).side.L.part, buildUnit(L.drawers3, {}).side.R.part, 'drilled as needed, a drawer unit\'s sides are a left and a right');
});

test('the side panel does not change with width (bar a door over 600 mm); the bottom and rails drill the same at every width', () => {
  const keys = new Set(); for (let W = 300; W <= 600; W += 50) keys.add(buildUnit(L.shutter, { W }).side.L.part);
  assert.equal(keys.size, 1);
  assert.notEqual(buildUnit(L.shutter, { W: 900 }).side.L.part, buildUnit(L.shutter, { W: 600 }).side.L.part);
});

test('every number has a source; nothing assumed is called the factory\'s', () => {
  const s = sourced();
  assert.ok(s.length > 40);
  assert.ok(s.every(([, , src]) => ['sold', 'pd', 'nucleus', 'v2', 'assumed'].includes(src)));
  assert.equal(RULES.runner.systems.telescopic.src, 'assumed');
});

test('the analysis on the built catalogue: each way of drilling needs fewer panels, down to one for both sides', (t) => {
  const C = path.join(ROOT, '.data/catalogue.json'); if (!fs.existsSync(C)) return t.skip('not built: npm run catalogue');
  const cat = JSON.parse(fs.readFileSync(C, 'utf8')), a = analyse(cat);
  const n = Object.fromEntries(a.strategies.map((s) => [s.key, s.panels]));
  assert.ok(n.order > n.both && n.both > n.line && n.line > n['line+'] && n['line+'] > n['line++'] && n['line++'] > n.one, JSON.stringify(n));
  assert.equal(n.one, 1);
  assert.equal(a.fitOne.unfit.length, 0, 'every drawer fits the one panel\'s grid');
  assert.deepEqual(a.rest, { bottom: 1, railF: 1, railR: 1, back: 1 });
  assert.equal(cat.H, 700, 'drawn at the height most sold');
  assert.ok(a.heights.length >= 4 && a.heights.every((h) => h.unfit === 0 && h.one === 1), 'one panel at each height, every drawer fits');
  assert.ok(a.heights.every((h) => !h.joints), 'no height sold puts the joints on the 32 mm grid');
  assert.ok(!/cost|price|margin|rate/i.test(JSON.stringify(cat).replace(/"(code|name|label|type|rule)":"[^"]*"/g, '')), 'counts and sizes only');
});

test('127.0.0.1 only, reads only, no em or en dash in the code or the page', () => {
  const server = fs.readFileSync(path.join(ROOT, 'src/server.mjs'), 'utf8');
  assert.match(server, /const HOST = '127\.0\.0\.1'/);
  assert.doesNotMatch(server, /writeFile|appendFile|mkdir/);
  for (const dir of ['src', 'web']) for (const file of fs.readdirSync(path.join(ROOT, dir))) assert.doesNotMatch(fs.readFileSync(path.join(ROOT, dir, file), 'utf8'), /[–—]/, file);
});
