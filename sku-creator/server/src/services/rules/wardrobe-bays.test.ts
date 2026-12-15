// Internals in the wardrobe (PD, 21 Oct 2026: "if I place a wardrobe in a location, that should contain the entire ext,
// internal carcase, and the internals ... The pricing should be that combination ... Internals should only be a swap").
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { BAY_RATES, bayParameters, buildGeometry, buildIssues, computePrice, getGenerator, wardrobeBays, type BuildInput } from '@sku/core';

const g = getGenerator('modular.wardrobe@1')!;
const base: BuildInput = { generator_key: g.key, parameters: g.params };
const ir0 = buildGeometry(base)!;
const bays = bayParameters(ir0);
const withBays: BuildInput = { ...base, parameters: [...base.parameters, ...bays] };

test('a wardrobe\'s bays are between its sides and partitions, its loft left out', () => {
  const open = wardrobeBays(ir0).filter((b) => b.open);
  assert.ok(open.length >= 2, `${open.length} bays`);
  assert.ok(open.every((b) => b.y1 - b.y0 > 1200 && b.x1 - b.x0 >= 300));
  assert.deepEqual(bays.map((p) => p.default_value).slice(0, 2), ['hanging', 'shelves'], 'hanging beside shelves, as SpaceCraft fills one nothing is said about');
});

test('a version without bay settings builds as it was approved', () => {
  assert.equal(buildGeometry(base)!.metrics.int_bays, undefined);
});

test('with them, its bays are fitted on its pre-lam, and each fitting builds in each bay', () => {
  const ir = buildGeometry(withBays)!;
  assert.equal(ir.metrics.int_bays, bays.length);
  assert.ok(ir.metrics.int_rails >= 1 && ir.metrics.int_board_sqft > 0);
  const fit = ir.parts.filter((p) => p.cut?.module === 'bay');
  assert.ok(fit.length && fit.filter((p) => p.slot).every((p) => p.slot === 'carcass'), 'its fittings on the carcass\'s pre-lam');
  assert.deepEqual(buildIssues(withBays), [], 'every fitting in every bay builds');
  // built again with its fittings in, its bays are still open (a fitting is the bay's, not its module's)
  assert.equal(wardrobeBays(ir).filter((b) => b.open).length, bays.length);
});

test('a swap is priced by the difference at the internals\' rates; its own fittings add nothing', () => {
  const pricing = { mrp: 100000, swaps: [
    { label: 'board', metric: 'int_board_sqft_swap', rate: BAY_RATES.board_sqft },
    { label: 'rails', metric: 'int_rails_swap', rate: BAY_RATES.rails },
    { label: 'drawers', metric: 'int_drawers_swap', rate: BAY_RATES.drawers }] };
  const at = (o: Record<string, string> = {}) => computePrice('fixed', pricing, buildGeometry(withBays, o)!.metrics).total;
  assert.equal(at(), 100000);
  const drawers = at({ bay_2: 'drawers' }), m = buildGeometry(withBays, { bay_2: 'drawers' })!.metrics;
  assert.equal(m.int_drawers_swap, 3);
  assert.equal(drawers - 100000, Math.round(m.int_board_sqft_swap * BAY_RATES.board_sqft + 3 * BAY_RATES.drawers));
  assert.ok(at({ bay_2: 'hanging' }) < 100000, 'hanging holds less board than shelves: it takes off');
});
