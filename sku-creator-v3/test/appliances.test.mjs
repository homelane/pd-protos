// SKU Creator V3, loop A1: the kitchen's appliances built from rules (src/rules/appliances.mjs, src/appliance.mjs).
import test from 'node:test';
import assert from 'node:assert/strict';
import { KINDS, FORMS } from '../src/rules/appliances.mjs';
import { buildAppliance, checkAppliance, passes } from '../src/appliance.mjs';
import * as A1 from '../src/loops/a1.mjs';
import { runLoop } from '../src/loop.mjs';

test('every number in the rulebook says where it comes from', () => {
  for (const [kind, K] of Object.entries(KINDS)) {
    for (const [k, v] of Object.entries(K)) if (v && typeof v === 'object' && k !== 'forms') assert.ok(v.src, `${kind}.${k} has no source`);
    for (const [form, f] of Object.entries(K.forms)) {
      assert.ok(f.src, `${kind}/${form} has no source`);
      f.std.forEach((v, i) => assert.ok(v >= f.range[i][0] && v <= f.range[i][1], `${kind}/${form}: its standard ${'WDH'[i]} ${v} outside its range`));
      for (const w of f.widths) assert.ok(w >= f.range[0][0] && w <= f.range[0][1], `${kind}/${form}: width ${w} outside its range`);
    }
  }
});

test('every configuration holds every must', () => {
  const run = runLoop(A1);
  assert.equal(run.pass, run.configs, run.checks.filter((c) => c.fail && c.severity === 'must').map((c) => `${c.id}: ${c.fails[0]}`).join('; '));
  assert.ok(run.configs >= FORMS.length);
});

test("a 600 hob's cut-out is the run's 560 by 490, and a 90 cm hob fits V3's widest hob unit", () => {
  const a = buildAppliance({ kind: 'hob', form: 'gas-4', W: 600, D: 530 });
  assert.deepEqual(a.cutout, { w: 560, d: 490 });
  const b = buildAppliance({ kind: 'hob', form: 'gas-5', W: 900 });
  assert.ok(b.needs.W <= 900, `a 90 cm hob needs a ${b.needs.W} unit`);
  assert.ok(passes(checkAppliance(b)));
});

test("a built-in dishwasher doesn't fit under the standard 700 run on 100 legs, and says which run it does", () => {
  const a = buildAppliance({ kind: 'dishwasher', form: 'built-in-60' }), rs = checkAppliance(a);
  assert.ok(passes(rs));
  assert.equal(rs.find((r) => r.id === 'A1.dishwasher.standard-line').ok, false);
  assert.ok(a.needs.lines.length && a.needs.lines.every((l) => l.under >= a.H + 5));
});

test("a sink's drainboard runs on over the next unit; its bowls stay in the sink unit", () => {
  const a = buildAppliance({ kind: 'sink', form: 'double-drain', W: 1220 });
  assert.ok(a.needs.W <= 1200 && a.needs.drainOver > 0);
  assert.ok(passes(checkAppliance(a)));
});

test('every store appliance has a form or a reason, and the kitchen ones all have a form', () => {
  const cov = A1.coverage();
  if (!cov.length) return; // a copy without SpaceCraft's V2 export
  for (const c of cov) assert.ok(c.status === 'not covered' ? c.why : c.form, `${c.code} has neither`);
  const kitchenRoles = /^(hob|chimney|sink|oven|microwave|waterPurifier|fridge|dishwasher|washer|otg)/;
  assert.deepEqual(cov.filter((c) => c.status === 'not covered' && kitchenRoles.test(c.role ?? '')).map((c) => c.code), []);
});

test('every part is a real box', () => {
  for (const f of FORMS) for (const W of f.widths) {
    const a = buildAppliance({ kind: f.kind, form: f.form, W });
    assert.ok(a.parts.length >= 2, `${f.kind}/${f.form} has ${a.parts.length} parts`);
    for (const p of a.parts) for (const k of ['x', 'y', 'z', 'w', 'h', 'd']) assert.ok(Number.isFinite(p[k]), `${f.kind}/${f.form} ${p.name}.${k}`);
  }
});
