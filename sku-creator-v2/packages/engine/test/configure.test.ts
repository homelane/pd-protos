// Phase 1's exit test, part 3 (offline): configure prices v1's items as v1's own rule does (fixtures/v1-items.json,
// read from the copy of v1), and a consumer with no costs gets the same quantities and the same price from selling
// rates. The whole-catalogue run is phase1/scripts/parity.ts.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { test } from 'node:test';
import { MARKET_RATES, type VersionFull } from '@v2/geometry';
import { configure, priceBySellingFor, sellingRates, skeletonCard, versionFromCard, withoutCosts, type ItemRef, type Vocab } from '../src/index.ts';

const fx = JSON.parse(fs.readFileSync(new URL('../fixtures/v1-items.json', import.meta.url), 'utf8')) as {
  items: Record<string, ItemRef & { v1_rule: { price: number; window: { low: number; target: number; high: number }; full: number; basis: string } }>; vocab: Vocab;
};
const version = versionFromCard(MARKET_RATES);
const ctx = { version, card: MARKET_RATES, vocab: fx.vocab };

for (const [code, it] of Object.entries(fx.items)) {
  test(`${code}: priced as v1's rule prices it (${it.v1_rule.basis}, ₹${it.v1_rule.price})`, async () => {
    const c = await configure(it, {}, ctx);
    assert.equal(c.basis, it.v1_rule.basis);
    assert.equal(c.boq.price, it.v1_rule.price);
    assert.deepEqual(c.boq.missing, []);
    // with v1's rounding (each made line to the rupee first) the window and full cost are v1's to the rupee too
    const r = await configure(it, { v1Rounding: true }, ctx);
    assert.deepEqual(r.boq.window, it.v1_rule.window);
    assert.equal(Math.round(r.boq.cost), it.v1_rule.full);
  });

  test(`${code}: with no costs in hand, the same quantities and the same price from selling rates`, async () => {
    const c = await configure(it, {}, ctx);
    const bare = await configure({ ...it, version: withoutCosts(it.version as VersionFull) }, {}, { card: skeletonCard(MARKET_RATES), vocab: fx.vocab });
    assert.deepEqual(bare.quantities.map((q) => [q.key, q.class]), c.quantities.map((q) => [q.key, q.class]));
    for (let i = 0; i < c.quantities.length; i++) assert.ok(Math.abs(bare.quantities[i].qty - c.quantities[i].qty) < 1e-9, c.quantities[i].item);
    const sell = sellingRates(version, c.quantities.map((q) => ({ key: q.key, class: String(q.class) })), { extra: c.own });
    assert.equal(priceBySellingFor(bare, sell), c.boq.price);
  });
}

test('the skeleton card holds no cost: every rate is 1', () => {
  const walk = (x: unknown): number => {
    if (!x || typeof x !== 'object') return 0;
    const r = x as Record<string, unknown>;
    const here = typeof r.typical === 'number' && (r.typical !== 1 || r.low !== 1 || r.high !== 1) ? 1 : 0;
    return here + Object.values(r).reduce<number>((a, v) => a + walk(v), 0);
  };
  assert.equal(walk(skeletonCard(MARKET_RATES)), 0);
});
