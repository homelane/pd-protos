// Step 2, pricing and margins: the margins rows, a bill line's item, a bill's buying cost, the margin bands, the page's
// floor setting, and the built file when it is there.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { marginRow, lineItem, billBuying, bandOf } from '../src/pricing.mjs';
import { applySettings } from '../src/server.mjs';

test('a margins row unpacks, with labour kept apart', () => {
  const r = marginRow(['DC', '13737', '1559', '1000', '900', '700', '560', '10', '1000', 'box:600:540:400:160:0;service:400:360:300:400:0']);
  assert.equal(r.list, 600); assert.equal(r.net, 540); assert.equal(r.base, 400); assert.equal(r.cost, 160);
  assert.equal(r.service.net, 360); assert.ok(!('service' in r.layers) && r.layers.box.cost === 160);
});

test("a bill line's item and its buying cost", () => {
  assert.deepEqual(lineItem('core.10148'), { nid: 4510148, type: 'Core Material' });
  assert.deepEqual(lineItem('hw.11778'), { nid: 2511778, type: 'Hardware' });
  assert.deepEqual(lineItem('front.10148+10232+10005'), { nid: 4510148, type: 'Core Material' });
  assert.equal(lineItem('eb.10003').type, 'Edgeband');
  const buy = new Map([[2511778, { buy: 40, base: 100 }]]), ratios = { 'Core Material': 0.5, Hardware: 0.3, all: 0.4 };
  const b = billBuying([{ key: 'hw.11778', cost: 400 }, { key: 'core.1', cost: 1000 }, { key: 'eb.2', cost: 100 }], buy, ratios);
  assert.equal(b.cost, 160 + 500 + 40); assert.equal(b.known, 160);
});

test('margin bands', () => {
  assert.equal(bandOf(0.25), 'under 30%'); assert.equal(bandOf(0.5), '50 to 60%'); assert.equal(bandOf(0.85), '80% and over');
});

test('the floor and target are saved from the page, checked', () => {
  const s = applySettings({}, { cat: 'pricing', margins: { floor: 10, target: 20 } });
  assert.equal(s.margins.floor, 10); assert.equal(s.margins.target, 20);
  assert.throws(() => applySettings({}, { cat: 'pricing', margins: { floor: 30, target: 20 } }));
  assert.throws(() => applySettings({}, { cat: 'pricing', margins: { floor: 120, target: 130 } }));
});

const F = path.resolve(import.meta.dirname, '../.data/pricing.json');
test('the built pricing, when built', { skip: !fs.existsSync(F) }, () => {
  const r = JSON.parse(fs.readFileSync(F, 'utf8'));
  for (const k of ['Core Material', 'Family & Variant', 'Hardware']) assert.ok(r.ratios[k] > 0.05 && r.ratios[k] < 1, `buying over base for ${k}`);
  const b1s = Object.values(r.sets.kitchen.modules).find((m) => m.code === 'B1S');
  assert.ok(b1s.quote.net < b1s.quote.list && b1s.quote.cost < b1s.quote.net, 'B1S: paid under list, materials under paid');
  assert.ok(b1s.bill.buy < b1s.bill.base, 'buying cost under the base rate');
  for (const s of Object.values(r.sets)) for (const br of ['HL', 'DC']) { const t = s.totals[br].all; assert.ok(t.margin > 0.3 && t.margin < 0.95, `${s.scope} ${br} material margin in range`); }
  assert.ok(r.principles.every((p) => p.status === 'draft' && p.area === 'Pricing'), 'pricing principles, all draft');
  assert.ok(r.checks.every((c) => c.ok !== false), 'no check fails');
});
