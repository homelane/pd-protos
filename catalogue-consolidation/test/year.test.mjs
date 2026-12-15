// Last year's R2P (src/year.mjs) and the stored quotes it reads (src/quotes.mjs): every home, module and element accounted
// for once; spaces, size bands and materials adding up to the store; the brand marks off a category.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { catNorm, subNorm } from '../src/year.mjs';

test('a category without its brand marks; a sub-category without its brand suffix', () => {
  assert.equal(catNorm('D-Kitchen'), 'Kitchen'); assert.equal(catNorm('Loft-QP'), 'Loft'); assert.equal(catNorm('Storage-DC'), 'Storage'); assert.equal(catNorm('Storio'), 'Wardrobe'); assert.equal(catNorm(''), 'Other');
  assert.equal(subNorm('Floor Standing-QP'), 'Floor Standing'); assert.equal(subNorm(' BTB[Do not use]'), 'BTB'); assert.equal(subNorm(null), 'Other');
});

const QD = path.resolve(import.meta.dirname, '../.data/quotes'), YF = path.resolve(import.meta.dirname, '../.data/year.json');
test('the stored quotes: every home, module and element, adding up to the totals they were saved with', { skip: !fs.existsSync(path.join(QD, 'meta.json')) }, async () => {
  const Q = await import('../src/quotes.mjs'), meta = Q.quotesMeta(), H = Q.homes(), I = Q.instances(), E = Q.homeElements();
  assert.equal(H.length, meta.totals['HL homes'] + meta.totals['DC homes']);
  assert.equal(I.n, meta.totals.modules); assert.equal(E.n, meta.totals['home elements']);
  const lines = new Map(H.map((h) => [h.hid, 0])); for (let i = 0; i < I.n; i++) lines.set(I.hid[i], lines.get(I.hid[i]) + I.lines[i]);
  for (const h of H) assert.equal(lines.get(h.hid), h.lines, `home ${h.hid}: its modules' lines are its lines`);
});

test('the year: homes, modules, sizes and materials account for the store once each', { skip: !fs.existsSync(YF) || !fs.existsSync(path.join(QD, 'meta.json')) }, async () => {
  const Y = JSON.parse(fs.readFileSync(YF, 'utf8')), Q = await import('../src/quotes.mjs'), meta = Q.quotesMeta();
  const O = Y.overview;
  assert.equal(O.homes.all, O.homes.HL + O.homes.DC); assert.equal(O.homes.all, meta.totals['HL homes'] + meta.totals['DC homes']);
  // every order counted is a home's; none under a tenth of its own quote; the smallest is the order figures' smallest
  assert.equal(O.order.all.n, O.withOrder.all); assert.ok(O.withOrder.all + O.oddOrder.all <= O.homes.all);
  assert.equal(O.smallest[0].order, O.order.all.min); assert.equal(O.largest[0].order, O.order.all.max);
  for (const h of [...O.smallest, ...O.largest]) assert.ok(h.order >= 0.1 * h.sp - 1, `${h.id}: an order under a tenth of its quote is left out`);
  assert.equal(O.cities.reduce((a, c) => a + c.all, 0), O.homes.all, 'every home in one city row');
  assert.equal(O.bhk.reduce((a, b) => a + b.all, 0), O.homes.all);
  // every module in one space, and in one size band
  const pieces = Y.spaces.reduce((a, s) => a + s.pieces, 0);
  assert.equal(pieces, meta.totals.modules);
  for (const s of Y.spaces) assert.equal(s.std + s.range + s.nonstd + s.unlisted + s.part, s.pieces, `${s.space}: one band each`);
  assert.equal(Y.modules.reduce((a, m) => a + m.pieces, 0), pieces, 'the modules list holds every piece');
  for (const m of Y.modules) assert.equal(m.std + m.range + m.nonstd + m.unlisted + m.cut, m.pieces, `${m.code}: its pieces in one band each`);
  assert.ok(Y.modules.every((m) => m.part === true ? m.std + m.range + m.nonstd === 0 : m.cut === 0), 'a part is never sized against Nucleus; a cabinet never counted cut to the site');
  // the materials and services carry the quotes' whole value; a material's homes never exceed the year's
  const value = Y.materials.reduce((a, x) => a + x.value, 0) + Y.services.reduce((a, x) => a + x.value, 0);
  const sp = meta.totals['HL sp'] + meta.totals['DC sp'];
  assert.ok(Math.abs(value - sp) / sp < 1e-4, `materials and services ${value} against the quotes' ${sp}`);
  for (const x of Y.materials) { assert.ok(x.homes.HL <= O.homes.HL && x.homes.DC <= O.homes.DC, x.name); for (const s of Object.values(x.spaces)) assert.ok(s.pieces <= x.onModules); }
  assert.ok(Y.catTotals.every((c) => c.items > 0));
});
