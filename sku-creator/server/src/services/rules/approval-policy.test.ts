// The approval policy and the pre-review (services/review/policy.ts; PD, 21 Oct 2026: "You set the rules ... the agent
// sorts the rest by risk, and only exceptions reach you. The policy stays yours to set"). Synthetic versions only.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { VersionFull } from '@sku/core';
import { coveredBy, excluded, preReview, versionDiff, type PolicyRule, type ReviewFacts } from '../review/policy.js';

const base = (o: Partial<VersionFull> = {}): VersionFull => ({
  id: 'v1', sku_id: 's', version_no: 1, state: 'published', created_at: '', updated_at: '', label: null, generator_key: 'proxy.sofa@1', mount: 'floor',
  width_mm: 2000, depth_mm: 900, height_mm: 800, placement: {}, geometry: {}, pricing_model: 'fixed', pricing: { mrp: 40000 }, notes: 'A sofa.',
  parameters: [{ key: 'seats', label: 'Seats', type: 'number', scope: 'sku', default_value: 3 } as never, { key: 'width_mm', label: 'Width', type: 'number', scope: 'sku', default_value: 2000 } as never],
  slots: [{ slot_key: 'upholstery', label: 'Upholstery', substrate_code: null, default_shade_code: 'charcoal', sort_order: 0, options: [{ finish_code: 'fabric', shade_code: null }] }],
  hardware: [], interfaces: [], evidence: [], assets: [], ...o,
} as VersionFull);
const facts = (o: Partial<ReviewFacts> = {}): ReviewFacts => ({ code: 'HLS-FUR-1', status: 'current', closed: false, preset: false, has_live: true, errors: 0, warnings: 0,
  live_price: 40000, price: 40000, window: { low: 38000, target: 42000, high: 46000 }, ...o });
const RULES = (on: string[] = [], p: Record<string, unknown> = {}): PolicyRule[] =>
  (['price_to_rule', 'cost_inputs_only', 'store_look', 'boards_stated'] as const).map((id) => ({ id, enabled: on.includes(id), params: id === 'price_to_rule' ? { max_rise_pct: 10, ...p } : {} }));

test('what changed, sorted by kind', () => {
  const live = base();
  assert.deepEqual(versionDiff(live, base({ pricing: { mrp: 42000 } }), 'B2S').map((c) => c.kind), ['price']);
  assert.deepEqual(versionDiff(live, base({ pricing: { mrp: 40000, inputs: [{ label: 'x', metric: 'units', rate: 1 }] } }), 'HLS-FUR-1').map((c) => c.kind), ['cost']);
  // a store piece redrawn in its colours, with its picture: its look
  const restyled = base({ generator_key: 'proxy.chair@1', slots: [{ ...live.slots[0], default_shade_code: 'store-fabric-blue' }], assets: [{ role: 'thumbnail', asset_id: 'a1' } as never], notes: 'From the store.' });
  assert.deepEqual([...new Set(versionDiff(live, restyled, 'HLS-FUR-1').map((c) => c.kind))], ['look']);
  // the same changes on a library unit are structure, not look
  assert.ok(versionDiff(live, restyled, 'B2S').some((c) => c.kind === 'structure'));
  // a board stated where none was; a board changed
  assert.deepEqual(versionDiff(live, base({ slots: [{ ...live.slots[0], substrate_code: 'bwr-plywood' }] }), 'X').map((c) => c.kind), ['boards']);
  const ply = base({ slots: [{ ...live.slots[0], substrate_code: 'bwr-plywood' }] });
  assert.deepEqual(versionDiff(ply, base({ slots: [{ ...live.slots[0], substrate_code: 'hdhmr' }] }), 'X').map((c) => c.kind), ['structure']);
  // its size; a drawing setting in mm a store piece drops when redrawn (a corner radius) is its look, not its size
  assert.ok(versionDiff(live, base({ width_mm: 2100, parameters: [live.parameters[0], { ...live.parameters[1], default_value: 2100 }] }), 'HLS-FUR-1').every((c) => c.kind === 'size'));
  const radius = base({ parameters: [...live.parameters, { key: 'corner_radius_mm', label: 'Corner radius', type: 'number', scope: 'sku', default_value: 20 } as never] });
  assert.deepEqual(versionDiff(radius, live, 'HLS-FUR-1').map((c) => c.kind), ['look']);
  assert.deepEqual(versionDiff(radius, live, 'B2S').map((c) => c.kind), ['structure']);
});

test('a rule switched off lets nothing through; on, only what it covers', () => {
  const ch = versionDiff(base(), base({ pricing: { mrp: 40000, inputs: [{ label: 'x', metric: 'units', rate: 1 }] } }), 'HLS-FUR-1');
  assert.equal(coveredBy(ch, facts(), RULES()), null, 'all off: nothing');
  assert.deepEqual(coveredBy(ch, facts(), RULES(['cost_inputs_only'])), ['cost_inputs_only']);
  assert.equal(coveredBy(ch, facts(), RULES(['price_to_rule', 'store_look'])), null, 'other rules do not cover cost inputs');
  // a store restyle with an assumed buying price needs both rules
  const both = versionDiff(base(), base({ notes: 'From the store.', pricing: { mrp: 40000, buy: 20000 } }), 'HLS-FUR-1');
  assert.equal(coveredBy(both, facts(), RULES(['store_look'])), null);
  assert.deepEqual(coveredBy(both, facts(), RULES(['store_look', 'cost_inputs_only'])), ['cost_inputs_only', 'store_look']);
});

test('a price raised to the rule: within the rise allowed and inside the window, and never a cut', () => {
  const price = (mrp: number) => versionDiff(base(), base({ pricing: { mrp } }), 'B2S');
  const on = RULES(['price_to_rule']);
  assert.deepEqual(coveredBy(price(43000), facts({ code: 'B2S', price: 43000 }), on), ['price_to_rule'], '+7.5%, inside');
  assert.equal(coveredBy(price(45000), facts({ code: 'B2S', price: 45000 }), on), null, '+12.5%: over the 10% allowed');
  assert.deepEqual(coveredBy(price(45000), facts({ code: 'B2S', price: 45000 }), RULES(['price_to_rule'], { max_rise_pct: 15 })), ['price_to_rule'], 'PD set 15%');
  assert.equal(coveredBy(price(39000), facts({ code: 'B2S', price: 39000 }), on), null, 'a cut');
  assert.equal(coveredBy(price(43000), facts({ code: 'B2S', price: 43000, window: { low: 44000, target: 46000, high: 48000 } }), on), null, 'still under the floor');
});

test('boards stated, with a price inside the window', () => {
  const ch = versionDiff(base(), base({ slots: [{ ...base().slots[0], substrate_code: 'bwr-plywood' }], pricing: { mrp: 43000 } }), 'MOD-X');
  assert.deepEqual(coveredBy(ch, facts({ code: 'MOD-X', price: 43000 }), RULES(['boards_stated'])), ['boards_stated']);
  assert.equal(coveredBy(ch, facts({ code: 'MOD-X', price: 50000 }), RULES(['boards_stated'])), null, 'its price outside the window');
  // boards_stated never covers a price change on its own
  assert.equal(coveredBy(versionDiff(base(), base({ pricing: { mrp: 43000 } }), 'MOD-X'), facts({ code: 'MOD-X', price: 43000 }), RULES(['boards_stated'])), null);
});

test('never a version with a system-check error, a new SKU, a closed or discontinued one, or a preset', () => {
  const ch = versionDiff(base(), base({ pricing: { mrp: 40000, buy: 1 } }), 'HLS-FUR-1');
  const all = RULES(['price_to_rule', 'cost_inputs_only', 'store_look', 'boards_stated']);
  for (const f of [facts({ errors: 1 }), facts({ has_live: false }), facts({ closed: true }), facts({ status: 'discontinued' }), facts({ preset: true })]) {
    assert.ok(excluded(f));
    assert.equal(coveredBy(ch, f, all), null);
  }
});

test('the risk grade and its reason', () => {
  const r = (live: VersionFull, open: VersionFull, f: ReviewFacts, code = f.code) => preReview(versionDiff(live, open, code), f, RULES());
  const low = r(base(), base({ pricing: { mrp: 40000, buy: 1 } }), facts());
  assert.equal(low.grade, 'low'); assert.deepEqual(low.would, ['cost_inputs_only']);
  assert.equal(r(base(), base({ pricing: { mrp: 43000 } }), facts({ code: 'B2S', price: 43000 })).grade, 'low', '+7.5% inside its window');
  assert.equal(r(base(), base({ pricing: { mrp: 46000 } }), facts({ code: 'B2S', price: 46000 })).grade, 'medium', '+15%');
  const cut = r(base(), base({ pricing: { mrp: 30000 } }), facts({ code: 'B2S', price: 30000 }));
  assert.equal(cut.grade, 'high'); assert.match(cut.reason, /under its floor/);
  assert.equal(r(base(), base({ width_mm: 2200 }), facts()).grade, 'medium', 'a size change');
  const err = r(base(), base({ notes: 'x' }), facts({ errors: 2, error_messages: ['E_PRICE_UNDER: under'] }));
  assert.equal(err.grade, 'high'); assert.match(err.reason, /^Its system check has 2 errors/);
  assert.equal(r(base(), base({ generator_key: 'proxy.box@1' }), facts({ code: 'B2S' })).grade, 'high', 'a library unit redrawn');
});
