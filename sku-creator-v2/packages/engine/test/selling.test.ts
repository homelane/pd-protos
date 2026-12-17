// Phase 1's exit test, part 2 (in small): pricing from selling rates alone equals pricing from costs x markup, for any
// mix of rates, classes and quantities; and the v1 rate card becomes a price version with every rate on it.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { MARKET_RATES } from '@v2/geometry';
import { markupOf, priceBySelling, priceQuantities, sellingRates, versionFromCard, type Quantity } from '../src/index.ts';

const version = versionFromCard(MARKET_RATES);

test('the market card becomes a price version: every rate a row, every class a policy', () => {
  const keys = new Set(version.rates.map((r) => r.key));
  for (const k of ['liner', 'edge_band.thin', 'edge_band.thick', 'hardware.hinge', 'labour.fabrication_sqft', 'delivery.transport_m3']) assert.ok(keys.has(k), k);
  assert.ok([...keys].some((k) => /^boards\.[^.]+\.\d+$/.test(k)), 'boards by code and thickness');
  for (const r of version.rates) assert.ok(Number.isFinite(r.value) && r.value >= 0, r.key);
  for (const c of ['modular', 'services', 'furnishings', 'furniture', 'appliances']) assert.ok(version.policy.classes[c], c);
  // the woodwork markup is v1's: (1 + GST) / ((1 - deepest discount) x (1 - target margin)), from the class's own policy
  const m = version.policy.classes.modular as { discount: { max: number }; margin: { target: number } };
  assert.ok(Math.abs(markupOf(version.policy.classes.modular, 18) - 1.18 / ((1 - m.discount.max) * (1 - m.margin.target))) < 1e-12);
});

test('selling rates price any mix exactly as costs x markup do', () => {
  let seed = 7;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  const classes = Object.keys(version.policy.classes);
  for (let trial = 0; trial < 200; trial++) {
    const qs: Quantity[] = Array.from({ length: 1 + Math.floor(rnd() * 25) }, (_, i) => {
      const r = version.rates[Math.floor(rnd() * version.rates.length)];
      return { key: r.key, qty: Math.round(rnd() * 5000) / 100, unit: r.unit, group: 'test', item: `${r.key} ${i}`, class: classes[Math.floor(rnd() * classes.length)] };
    });
    const boq = priceQuantities(qs, version);
    const s = sellingRates(version, qs.map((q) => ({ key: q.key, class: String(q.class) })));
    const sold = priceBySelling(qs, s);
    assert.ok(Math.abs(sold.price_exact - boq.price_exact) < 1e-6, `trial ${trial}: ${sold.price_exact} vs ${boq.price_exact}`);
    assert.equal(sold.price, boq.price, `trial ${trial} rounded`);
  }
});

test('a quantity with no rate is listed missing, never filled from elsewhere', () => {
  const boq = priceQuantities([{ key: 'boards.NOPE.18', qty: 3, unit: 'sqft', group: 'Board', item: 'a board we have no rate for', class: 'modular' }], version);
  assert.equal(boq.price, null);
  assert.deepEqual(boq.missing, ['a board we have no rate for (boards.NOPE.18)']);
});

test('a city row beats the all-India row, and only in that city', () => {
  const r = version.rates.find((x) => x.key.startsWith('boards.'))!;
  const v = { ...version, rates: [...version.rates, { ...r, city: 'Mumbai', value: r.value * 2 }] };
  const q: Quantity[] = [{ key: r.key, qty: 10, unit: r.unit, group: 'Board', item: 'board', class: 'modular' }];
  assert.ok(Math.abs(priceQuantities(q, v, { city: 'Mumbai' }).cost - 2 * priceQuantities(q, v, { city: 'Pune' }).cost) < 1e-9);
});

test('a channel not decided yet is refused, not guessed', () => {
  assert.throws(() => priceQuantities([], version, { channel: 'dealer' }), /no dealer layer/);
});
