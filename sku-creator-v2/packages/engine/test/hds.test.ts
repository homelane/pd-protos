// HomeLane's HDS lines (correction 1, PD 8 Nov 2026; docs/catalogue-management.md): an assumed cost is a list price
// times its line's cost to MRP, so at the line's own discount V2 gives HomeLane's margin on order value back. Before
// 8 Nov V2 took the margin on order value off the list price; a version without the `hds` layer still does, so older
// versions price as they did.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { test } from 'node:test';
import { MARKET_RATES, type VersionFull } from '@v2/geometry';
import { configure, HDS_FY, hdsByName, hdsMarginAt, hdsNamed, hdsOf, versionFromCard, type ItemRef, type PriceVersion, type Vocab } from '../src/index.ts';

test("every HDS line, sold at its own discount, gives back HomeLane's margin on order value within 2 points", () => {
  for (const [name, row] of Object.entries(HDS_FY)) {
    const l = hdsNamed(name)!;
    assert.ok(l, name);
    assert.ok(Math.abs(hdsMarginAt(l, row.disc) - row.margin_ov) <= 0.021, `${name}: ${hdsMarginAt(l, row.disc)} against ${row.margin_ov}`);
  }
  // the reading before 8 Nov: a line's margin on order value taken off a list price came back far lower at its discount
  // (a made-up line here; the real table is in the price version, not in this public copy)
  const f = { margin_ov: 0.5, disc: 0.4 }, before = 1 - (1 - f.margin_ov) / (1 - f.disc);
  assert.ok(f.margin_ov - before > 0.25, `${before}`);
});

test('a category finds its line, and the names V2 used before 8 Nov still find theirs', () => {
  assert.equal(hdsOf('services.painting.interior')?.name, 'Painting');
  assert.equal(hdsOf('furniture.sofas')?.name, 'Furniture');
  assert.equal(hdsOf('furniture.lighting')?.name, 'Lighting');
  assert.equal(hdsNamed('Furniture (all)')?.cost_to_mrp, +(1 - HDS_FY.Furniture.margin_mrp).toFixed(4));
  assert.deepEqual(hdsByName('Painting')?.slice(1), ['Painting', HDS_FY.Painting.margin_ov], "the old reading's table is unchanged");
  assert.equal(hdsOf('kitchen.base'), null, 'woodwork has no HDS line');
});

test("a store item whose cost is assumed: on a version with the HDS layer, its price without GST times its line's cost to MRP; on one without, its own as before", async () => {
  const fx = JSON.parse(fs.readFileSync(new URL('../fixtures/v1-items.json', import.meta.url), 'utf8')) as { items: Record<string, ItemRef>; vocab: Vocab };
  const lgt = fx.items['LGT-WALL-WIPRO-BW02001'];
  const item: ItemRef = { ...lgt, code: 'HLS-TEST-LIGHT' };
  const own = ((item.version as VersionFull).pricing as { inputs: { rate: number; source: string }[] }).inputs;
  assert.match(own[0].source, /assumed/, 'the fixture\'s cost is assumed from its class margin');
  const base = versionFromCard(MARKET_RATES);
  const rated: PriceVersion = { ...base, rates: [...base.rates, { key: 'store.HLS-TEST-LIGHT', unit: 'piece', city: '*', value: 1180, from: '2026-11-08', source: 'homelanestore.com (test)', label: 'the store selling price' }] };
  // a made-up Lighting line (cost to MRP 0.5); the real table is in the price version, not in this public copy
  const withHds: PriceVersion = { ...rated, policy: { ...rated.policy, hds: { ...HDS_FY, Lighting: { ...HDS_FY.Lighting, margin_mrp: 0.5 } } } };
  const gst = 1 + rated.policy.gst_pct / 100;
  const was = await configure(item, {}, { version: rated, card: MARKET_RATES, vocab: fx.vocab });
  const now = await configure(item, {}, { version: withHds, card: MARKET_RATES, vocab: fx.vocab });
  assert.equal(now.basis, 'store');
  assert.equal(now.boq.price, was.boq.price, 'only the cost moves');
  assert.equal(now.boq.cost, Math.round((1180 / gst) * 0.5 * 100) / 100, "Lighting's cost to MRP");
  assert.equal(now.store?.cost_line?.name, 'Lighting');
  assert.equal(was.boq.cost, own[0].rate, 'a version without the layer: its own assumed cost');
  // 2 of them: twice the cost
  const two = await configure(item, { params: { qty: 2 } }, { version: withHds, card: MARKET_RATES, vocab: fx.vocab });
  assert.equal(two.boq.cost, Math.round((1180 / gst) * 0.5 * 2 * 100) / 100);
  // a buying price (not assumed) is kept, whatever the layer says
  const bought: ItemRef = { ...item, version: { ...(item.version as VersionFull), pricing: { ...((item.version as VersionFull).pricing as object), inputs: [{ ...own[0], source: 'Valence buying price (test)' }] } } as VersionFull };
  const b = await configure(bought, {}, { version: withHds, card: MARKET_RATES, vocab: fx.vocab });
  assert.equal(b.boq.cost, own[0].rate);
  assert.equal(b.store?.cost_line, undefined);
});
