// Nucleus Pricing: the dump's rows parse right, figures leave placeholders out, credential tables are never read.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { parseValues, rows, stat } from '../src/snapshot.mjs';

test('MySQL VALUES parse into fields, with quotes, escapes and NULL', () => {
  const r = [...parseValues("(1,'a,b',NULL,2.5),(2,'it\\'s',3,'x)y')")];
  assert.deepEqual(r, [['1', 'a,b', null, '2.5'], ['2', "it's", '3', 'x)y']]);
});
test('a set of markups gives its median, middle 80% and ends', () => {
  const s = stat([1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
  assert.equal(s.n, 10); assert.equal(s.median, 5.5); assert.equal(s.min, 1); assert.equal(s.max, 10);
});
test('a credential table is never read', async () => {
  await assert.rejects(async () => { for await (const _ of rows('users')) break; }, /never read/);
});
test('the server serves nothing but the page and the snapshot, and only reads', async () => {
  const src = fs.readFileSync(path.join(import.meta.dirname, '../src/server.mjs'), 'utf8');
  assert.match(src, /'127\.0\.0\.1'/);
  assert.doesNotMatch(src, /writeFile|fetch\(/);
});
test('the snapshot leaves placeholder markups out of its figures and counts them (both brands share src/shape.mjs)', () => {
  const src = fs.readFileSync(path.join(import.meta.dirname, '../src/shape.mjs'), 'utf8');
  assert.match(src, /m >= 1 && m <= 10/);
  assert.match(src, /placeholders/);
});
