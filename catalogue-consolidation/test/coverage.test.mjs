// The dashboard (src/coverage.mjs): a project is served in full by a catalogue only when every element it used is in it;
// a module adds nothing beyond its parts; the share that needs C, how close the rest come, and the one list in the way.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { coverage } from '../src/coverage.mjs';

const cats = (m) => Object.fromEntries(Object.entries(m).map(([l, o]) => [l, new Map(Object.entries(o).map(([k, c]) => [k, { c }]))]));

test('a project is as good as its weakest element; a module is not counted again', () => {
  const cov = {
    lists: ['laminates', 'structures', 'combinations'],
    keys: { laminates: ['l1', 'l2', 'l3'], structures: ['s1', 's2'], combinations: ['m1', 'm2'] },
    projects: [
      ['HL', [0], [0], [0]], // all A
      ['HL', [0, 1], [0], [0]], // one laminate in B
      ['DC', [0], [1], [1]], // a structure in C, and its module with it
      ['DC', [2], [1], [1]], // a laminate and a structure in C
    ],
  };
  const C = cats({ laminates: { l1: 'A', l2: 'B', l3: 'C' }, structures: { s1: 'A', s2: 'C' }, combinations: { m1: 'A', m2: 'C' } });
  const r = coverage(cov, C);
  assert.equal(r.projects, 4);
  assert.deepEqual([r.A.projects, r.AB.projects, r.ABC.projects, r.needC.projects], [1, 2, 4, 2]);
  assert.deepEqual(r.near.A.map((x) => x.projects), [1, 3, 4, 4, 4], 'elements outside A: 0, 1, 1 and 2');
  assert.deepEqual(r.near.AB.map((x) => x.projects), [2, 3, 4, 4, 4]);
  const L = Object.fromEntries(r.lists.map((l) => [l.id, l]));
  assert.equal(L.laminates.onlyA, 1, 'the second project waits only on laminates');
  assert.equal(L.structures.onlyAB, 1, 'the third waits only on its structure, not on its module as well');
  assert.equal(L.combinations.onlyA, 0); assert.equal(L.combinations.derived, true);
  assert.deepEqual(L.laminates.n, { A: 1, B: 1, C: 1 });
  // an element with no category (a new key) counts as C
  assert.equal(coverage(cov, cats({ laminates: {}, structures: {}, combinations: {} })).A.projects, 0);
});

const CF = path.resolve(import.meta.dirname, '../.data/coverage.json'), UF = path.resolve(import.meta.dirname, '../.data/consumption.json');
test('the built coverage: every R2P project, its elements the Utilisation lists\' own, the catalogues in order', { skip: !fs.existsSync(CF) || !fs.existsSync(UF) }, async () => {
  const { categoriseAll, useLinesAll, ABC_LISTS } = await import('../src/consumption.mjs');
  const U = JSON.parse(fs.readFileSync(UF, 'utf8')), cov = JSON.parse(fs.readFileSync(CF, 'utf8'));
  assert.equal(cov.projects.length, U.total.projects, 'every project of the year');
  assert.deepEqual(cov.lists, ABC_LISTS);
  for (const id of ABC_LISTS) assert.deepEqual(cov.keys[id], U.rows[id].map((r) => r.key), `${id}: the same elements in the same order`);
  // each element's projects, counted from the coverage file, are the Utilisation list's own
  for (const id of ['laminates', 'structures', 'panels']) {
    const li = cov.lists.indexOf(id), n = new Array(cov.keys[id].length).fill(0);
    for (const p of cov.projects) for (const i of p[li + 1]) n[i]++;
    U.rows[id].forEach((r, i) => assert.equal(n[i], r.projects, `${id} ${r.key}`));
  }
  const r = coverage(cov, categoriseAll(U, useLinesAll()));
  assert.ok(r.A.share <= r.AB.share && r.AB.share <= r.ABC.share && r.ABC.share === 1);
  assert.equal(r.needC.projects + r.AB.projects, r.projects);
  // every list in A takes every project in
  const allA = Object.fromEntries(ABC_LISTS.map((id) => [id, new Map(cov.keys[id].map((k) => [k, { c: 'A' }]))]));
  assert.equal(coverage(cov, allA).A.share, 1);
});
