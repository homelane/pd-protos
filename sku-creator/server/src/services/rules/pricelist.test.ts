// Price lists by date and city (core pricelist.ts; PD's list, 20 Oct 2026). Run: npm test -w server
// The list in force for a city on a day: the city's own before an all-India one, the latest to take effect; a SKU's own
// line before the surcharges; surcharges add, never take off; a list with nothing in it, or ending before it starts, waits.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { listInForce, priceListIssues, resolvePrice, type PriceListLive } from '@sku/core';

const L = (id: number, city: string | null, from: string, more: Partial<PriceListLive> = {}): PriceListLive =>
  ({ id, name: `List ${id}`, city, effective_from: from, effective_to: null, surcharges: [], lines: [], ...more });
const lists = [
  L(1, null, '2026-10-01', { surcharges: [{ applies_to: 'all', pct: 2, flat: null, reason: 'freight' }] }),
  L(2, 'Mumbai', '2026-11-01', { surcharges: [{ applies_to: 'all', pct: 8, flat: null, reason: 'Mumbai labour and access' }, { applies_to: 'modular-kitchen', pct: null, flat: 500, reason: 'service lift' }],
    lines: [{ sku_id: 'b3dr', mrp: 41000, reason: 'Mumbai stocking' }] }),
  L(3, 'Mumbai', '2026-12-01', { effective_to: '2026-12-31', surcharges: [{ applies_to: 'all', pct: 10, flat: null, reason: 'December' }] }),
];
const sku = { id: 'b2s', category_code: 'modular-kitchen' };

test("the list in force: the city's own first, the latest to take effect, inside its dates", () => {
  assert.equal(listInForce(lists, 'Mumbai', '2026-10-20')?.id, 1, 'before Mumbai has its own: the all-India list');
  assert.equal(listInForce(lists, 'mumbai', '2026-11-15')?.id, 2, 'the city matched without case');
  assert.equal(listInForce(lists, 'Mumbai', '2026-12-10')?.id, 3);
  assert.equal(listInForce(lists, 'Mumbai', '2027-01-05')?.id, 2, 'after December ends, November\'s again');
  assert.equal(listInForce(lists, 'Pune', '2026-12-10')?.id, 1);
  assert.equal(listInForce(lists, 'Pune', '2026-09-30'), null, 'nothing in force yet');
});

test("a SKU's price: its own line first, else its base with each surcharge for it, to the rupee", () => {
  const p = resolvePrice(30000, sku, lists, 'Mumbai', '2026-11-15');
  assert.equal(p.mrp, 30000 * 1.08 + 500);
  assert.equal(p.how.length, 2);
  assert.equal(resolvePrice(38000, { id: 'b3dr', category_code: 'modular-kitchen' }, lists, 'Mumbai', '2026-11-15').mrp, 41000);
  assert.equal(resolvePrice(30000, { id: 'x', category_code: 'wardrobe' }, lists, 'Mumbai', '2026-11-15').mrp, 32400, 'the kitchen surcharge is not on a wardrobe');
  const none = resolvePrice(30000, sku, lists, 'Pune', '2026-09-01');
  assert.deepEqual([none.mrp, none.list], [30000, null]);
});

test('what stops a list: no change, a discount as a surcharge, no reason, the wrong dates', () => {
  assert.deepEqual(priceListIssues({ name: 'x', effective_from: '2026-11-01', effective_to: null, surcharges: [], lines: [] }), ['The list changes no price: add a surcharge or a line.']);
  const bad = priceListIssues({ name: 'x', effective_from: '2026-11-01', effective_to: '2026-10-01', surcharges: [{ applies_to: 'all', pct: -5, flat: null, reason: '' }], lines: [] });
  assert.equal(bad.length, 3);
  assert.match(bad.join(' '), /takes money off/);
  assert.equal(priceListIssues(lists[1]).length, 0);
});
