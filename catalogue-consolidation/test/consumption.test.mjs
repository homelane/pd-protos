// Utilisation and its categories (src/consumption.mjs): every R2P project of the year in, both brands together; the inputs
// add up to the material cost and the modules carry the same; structures, inners and facades split the cabinets once each,
// in square feet of board; A, B and C by quantity and projects at the lines; a combination as good as its weakest part.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { unitOf, useLines, useLinesAll, categorise, categoriseAll, USE_LINES, ABC_LISTS, LINE_LISTS } from '../src/consumption.mjs';

test('a line\'s unit in words; a board, laminate or front line carries none and counts in square feet', () => {
  assert.equal(unitOf('hardware', 'no(s)'), 'pieces');
  assert.equal(unitOf('hardware', 'set(s)'), 'sets');
  assert.equal(unitOf('glass', 'sqmtr'), 'sq m');
  assert.equal(unitOf('boards', null), 'sq ft');
  assert.equal(unitOf('edgebands', null), 'm');
});

test('the lines: the platform\'s by default, checked when a page sends its own', () => {
  assert.deepEqual(useLines(), USE_LINES);
  assert.deepEqual(useLines(new URLSearchParams('a=80&pa=0&b=95&pb=2')), { a: 80, pa: 0, b: 95, pb: 2 });
  assert.throws(() => useLines({ a: 95, b: 90 }), /B quantity line/);
  assert.throws(() => useLines({ pa: 1, pb: 5 }), /B projects line/);
  assert.throws(() => useLines({ a: 120 }), /0 to 100/);
});

test('every list its own lines: a list\'s own, else the page\'s for every list, else the platform\'s', () => {
  const L = useLinesAll(new URLSearchParams('a=85&boards.a=80&boards.pa=0&inners.pb=2'));
  assert.deepEqual(Object.keys(L), LINE_LISTS, 'every list but modules, which take their parts\'');
  assert.deepEqual(L.boards, { a: 80, pa: 0, b: 97, pb: 1 });
  assert.deepEqual(L.prelam, { a: 85, pa: 10, b: 97, pb: 1 });
  assert.equal(L.inners.pb, 2);
  assert.throws(() => useLinesAll({ 'facades.b': 60 }), /facades: .*B quantity line/);
  assert.throws(() => useLinesAll({ 'doors.a': 60 }), /no list doors/);
  const rows = { total: { projects: 100 }, rows: Object.fromEntries([...LINE_LISTS, 'combinations'].map((id) => [id, []])) };
  rows.rows.boards = [{ key: 'x', q: 70, projects: 5 }, { key: 'y', q: 30, projects: 5 }];
  rows.rows.prelam = [{ key: 'x', q: 70, projects: 5 }, { key: 'y', q: 30, projects: 5 }];
  const C = categoriseAll(rows, useLinesAll({ 'boards.a': 60 }));
  assert.equal(C.boards.get('y').c, 'B', 'boards at 60%: y starts at 70%, past A, inside B');
  assert.equal(C.prelam.get('y').c, 'A', 'prelam keeps 90%: the same y is A');
});

test('A, B and C: inside a quantity line by where an element starts, or across a projects line', () => {
  const rows = [{ key: 'a', q: 600, projects: 50 }, { key: 'b', q: 250, projects: 30 }, { key: 'c', q: 100, projects: 300 }, { key: 'd', q: 40, projects: 20 }, { key: 'e', q: 10, projects: 1 }];
  const L = { a: 80, pa: 25, b: 97, pb: 10 }, C = categorise(rows, L, 1000), c = (k) => C.get(k).c;
  assert.equal(c('a'), 'A', 'starts at 0%');
  assert.equal(c('b'), 'A', 'starts at 60%, inside 80%');
  assert.equal(c('c'), 'A'); assert.equal(C.get('c').by, 'projects', 'starts at 85%, past 80%, but 30% of projects');
  assert.equal(c('d'), 'B', 'starts at 95%, inside 97%');
  assert.equal(c('e'), 'C', 'starts at 99%, and 0.1% of projects');
  assert.equal(categorise(rows, { ...L, pa: 0 }, 1000).get('c').c, 'B', 'a projects line of 0 is off');
});

const F = path.resolve(import.meta.dirname, '../.data/consumption.json');
test('the built utilisation adds up, and its categories hold', { skip: !fs.existsSync(F) }, () => {
  const r = JSON.parse(fs.readFileSync(F, 'utf8')), T = r.total, P = T.projects;
  assert.ok(r.checks.every((c) => c.ok), r.checks.filter((c) => !c.ok).map((c) => c.t).join('; '));
  assert.equal(P, T.homes.HL + T.homes.DC, 'both brands, together');
  const ins = r.cats.filter((c) => c.kind === 'input');
  assert.ok(Math.abs(ins.reduce((a, c) => a + c.cost, 0) - T.material) < ins.length, 'the input categories add up to the material cost');
  // the cube rounds each module's cost of each input to the rupee, so the modules come to the material cost within 0.1%
  const mods = r.cats.find((c) => c.id === 'combinations').cost + r.cats.find((c) => c.id === 'panels').cost;
  assert.ok(Math.abs(mods + T.noModule - T.material) / T.material < 0.001, 'the modules carry the same cost');
  for (const id of ['structures', 'inners', 'facades', 'combinations']) {
    const c = r.cats.find((x) => x.id === id);
    assert.equal(c.pieces, T.cabinets.pieces, `${id}: every cabinet piece once`);
    assert.ok(Math.abs(c.cost - T.cabinets.cost) < c.elements, `${id}: every cabinet's cost once`);
  }
  const three = ['structures', 'inners', 'facades'].map((id) => r.cats.find((x) => x.id === id)), sq = three.reduce((a, c) => a + c.units, 0);
  assert.ok(Math.abs(sq - T.cabinets.parts) <= three.reduce((a, c) => a + c.elements, 0) / 2, 'the three parts\' square feet add up (each row rounded to the foot)');
  for (const c of r.cats) for (const x of r.rows[c.id]) assert.ok(x.projects <= c.projects && c.projects <= P && x.cost >= 0, `${c.id}: ${x.name}`);
  const names = r.rows.structures.map((x) => x.name);
  assert.equal(new Set(names).size, names.length, 'every structure reads differently');
  // at the platform's lines: every list is categorised in full, A carries at least the A line, a combination is its weakest part
  const C = categoriseAll(r, USE_LINES);
  for (const id of ABC_LISTS) {
    assert.equal(C[id].size, r.rows[id].length, `${id}: every element has a category`);
    if (id === 'combinations') continue;
    const tot = r.rows[id].reduce((a, x) => a + (x.q ?? 0), 0), inA = r.rows[id].filter((x) => C[id].get(x.key).c === 'A').reduce((a, x) => a + (x.q ?? 0), 0);
    assert.ok(inA / tot >= USE_LINES.a / 100 - 1e-9, `${id}: A carries at least ${USE_LINES.a}% of the quantity`);
  }
  const RANK = { A: 0, B: 1, C: 2 };
  for (const x of r.rows.combinations) {
    const parts = { structure: C.structures, inner: C.inners, facade: C.facades }, worst = Object.entries(x.parts).map(([t, k]) => parts[t].get(k).c).sort((a, b) => RANK[b] - RANK[a])[0];
    assert.equal(C.combinations.get(x.key).c, worst, `${x.name}: as good as its weakest part`);
  }
});
