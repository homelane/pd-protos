// A project's profit and the gross margin across projects with cancellations (PD, 7 Nov 2026; decisions 24 and 25):
// each line priced as quoted and costed as V2 costs it, the discount the offer gives where none is said, a service
// costed by its HDS line and the design fee at no cost, every cost with its basis; across projects, a cancelled one
// keeping what it paid less what is refunded and spending its stage's cost, an open one expected through the model.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { after, before, test } from 'node:test';
import { MARKET_RATES, type VersionFull } from '@v2/geometry';
import { configure, HDS_FY, type ItemRef, type Vocab } from '@v2/engine';
import { Store, aggregate, cancelModel, catalogue, checkVersion, project, projectProfit, projects, publishVersion, seedFromCard, setCancelStage, setProjectStage, undo } from '../src/index.ts';

const fx = JSON.parse(fs.readFileSync(new URL('../../engine/fixtures/v1-items.json', import.meta.url), 'utf8')) as { items: Record<string, ItemRef>; vocab: Vocab };
const items = Object.values(fx.items).map((it) => ({ ...it, sku_id: (it.version as VersionFull).sku_id, version_id: (it.version as VersionFull).id, live: true }));
const B2S = items.find((x) => x.code === 'B2S')!;
const who = { by: 'a person (test)' };
let store: Store, tick = 0;

before(async () => {
  store = await Store.open(undefined, { clock: () => new Date(Date.UTC(2026, 10, 7, 3, 0, tick++)).toISOString() });
  assert.ok((await seedFromCard(store, { card: MARKET_RATES, vocab: fx.vocab, items, id: 'pv-market', reason: 'the market card', source: 'fixture' }, who)).published);
});
after(() => store.close());

test("a project's profit: each line as quoted, costed as V2 costs it, with its basis", async () => {
  const v = await store.version('pv-market'), cat = await catalogue(store), gst = 1 + v.policy.gst_pct / 100;
  const b2s = await configure(B2S, {}, cat.ctx(v));
  const r = await projectProfit(store, { id: 'tmp-test-home', name: 'A test home', source: 'a test', lines: [
    { sku_id: B2S.sku_id, room: 'Kitchen', list: 100000, discount: 0.3 },                       // as quoted
    { sku_id: B2S.sku_id, room: 'Kitchen', qty: 2 },                                             // V2's price, the offer's discount
    { name: 'painting', room: 'Living', list: 50000, discount: 0.1, hds: 'Painting' },           // a service SpaceCraft prices
    { name: 'a unit V2 holds no item for', list: 20000, bucket: 'modular' },                   // woodwork has no HDS line
    { name: 'a release unit', list: 30000, discount: 0.2, bucket: 'modular', known_cost: 9000 }, // SKU Creator v1's cost
    { name: 'a sofa V2 holds no item for', list: 40000, discount: 0.1, bucket: 'furniture' },    // its part's HDS line
  ], design_fee: { list: 30000, discount: 0 } }, who);
  const [a, b, paint, none, v1, sofa, fee] = r.lines;
  assert.deepEqual([v1.basis, v1.cost], ['v1', 9000]);
  assert.equal(sofa.basis, 'hds-assumed');
  assert.match(sofa.why, /Furniture \(all\)/);
  assert.equal(a.basis, 'inputs');
  assert.equal(a.revenue, Math.round((100000 * 0.7 / gst) * 100) / 100);
  assert.equal(a.cost, Math.round(b2s.boq.cost * 100) / 100, 'its cost at its setting, in Latest');
  assert.equal(b.list, b2s.boq.price! * 2);
  // under the offer's minimum, the offer's share of the band's least discount (the 21 Oct 2026 policy)
  const band = (v.policy.classes.modular as { discount: { min: number } }).discount.min;
  assert.equal(b.discount, +(band * (v.policy.order?.offer?.below ?? 1)).toFixed(4));
  assert.equal(paint.basis, 'hds-assumed');
  assert.equal(paint.cost, Math.round((50000 / gst) * (1 - HDS_FY.Painting.margin_ov) * 100) / 100, "its price less the Painting line's margin");
  assert.match(paint.why, /assumed/);
  assert.equal(none.cost, null);
  assert.equal(fee.bucket, 'design_fee');
  assert.equal(fee.cost, 0);
  // the margin over what is costed only; what isn't is listed apart
  const costed = r.lines.filter((x) => x.cost != null);
  assert.equal(r.totals.revenue, Math.round(costed.reduce((s, x) => s + x.revenue, 0) * 100) / 100);
  assert.equal(r.totals.uncosted_revenue, none.revenue);
  assert.ok(r.totals.assumed_cost_pct! > 0 && r.totals.assumed_cost_pct! < 100);
  assert.deepEqual(Object.keys(r.totals.by_room).sort(), ['Kitchen', 'Living', 'The home']);
  assert.equal(none.basis, 'none');
  // kept, and worked out again in place
  assert.equal((await projects(store)).length, 1);
  await projectProfit(store, { id: 'tmp-test-home', source: 'a test', lines: [{ sku_id: B2S.sku_id }] }, who);
  assert.equal((await project(store, 'tmp-test-home')).lines.length, 1);
  assert.equal((await project(store, 'tmp-test-home')).name, 'A test home', 'its name kept');
});

test('across projects: delivered, as things are, and as expected with the cancellation model', async () => {
  const model = await cancelModel(store);
  assert.deepEqual(model.map((x) => x.stage), ['booked', 'measured', 'designed', 'production', 'dispatched']);
  assert.ok(model.every((x) => x.basis === 'assumed'), 'every share an assumption until real terms are shared');
  const t = (revenue: number, cost: number) => ({ revenue, cost, margin: revenue - cost, gm_pct: null, uncosted_revenue: 0, lines: 1, costed: 1, assumed_cost_pct: 0, by_bucket: {}, by_room: {} });
  const rows = [
    { stage: 'installed' as const, cancelled: false, totals: t(1000, 600) },
    { stage: 'designed' as const, cancelled: true, totals: t(1000, 600) },
    { stage: 'booked' as const, cancelled: false, totals: t(1000, 600) },
  ];
  const g = aggregate(rows, model);
  assert.equal(g.delivered.gm_pct, 40);
  // the cancelled one at design finalisation: paid 20%, half refunded, 4% of its cost spent
  const designed = model.find((x) => x.stage === 'designed')!;
  const kept = Number(designed.paid) * (1 - Number(designed.refunded)) * 1000, spent = Number(designed.cost_spent) * 600;
  assert.equal(g.actual.revenue, Math.round((1000 + kept + 1000) * 100) / 100);
  assert.equal(g.actual.cost, Math.round((600 + spent + 600) * 100) / 100);
  // cancellations take margin; its share of what is kept can still rise, a forfeited booking costing little
  assert.ok(g.expected.margin < g.delivered.margin && g.margin_lost > 0, 'cancellations take margin');
  assert.match(g.assumed!, /assumed/);
  // nothing cancelled and no risk: the same as delivered
  const none = model.map((x) => ({ ...x, cancelled: 0 }));
  assert.equal(aggregate([rows[0], rows[2]], none).expected.gm_pct, 40);
});

test("a stage of the model and a project's stage: changed by a person, logged, undone", async () => {
  const s = await setCancelStage(store, 'booked', { cancelled: 0.2 }, { ...who, source: 'a test' });
  assert.equal(Number(s.cancelled), 0.2);
  assert.equal(Number(s.paid), 0.05, 'what is not given stays');
  await assert.rejects(setCancelStage(store, 'booked', { cancelled: 2 }, { ...who, source: 'a test' }), /share from 0 to 1/);
  const c = (await store.changes({ limit: 1, action: 'cancel.set' }))[0];
  await undo(store, c.id, who);
  assert.equal(Number((await cancelModel(store)).find((x) => x.stage === 'booked')!.cancelled), 0.15);

  await setProjectStage(store, 'tmp-test-home', 'measured', true, who);
  assert.equal((await project(store, 'tmp-test-home')).cancelled, true);
  await assert.rejects(setProjectStage(store, 'tmp-test-home', 'installed', true, who), /cancelled at a stage/);
  const d = (await store.changes({ limit: 1, action: 'project.stage' }))[0];
  await undo(store, d.id, who);
  const p = await project(store, 'tmp-test-home');
  assert.deepEqual([p.stage, p.cancelled], ['quoted', false]);
});

test("on a version holding HomeLane's HDS lines, a service or piece V2 can't cost is its list price times its line's cost to MRP (8 Nov 2026)", async () => {
  await store.newFromLatest('pv-hds', { ...who, reason: "HomeLane's HDS lines" });
  // made-up Painting and Furniture lines; the real table is in the price version, not in this public copy
  const TEST_HDS = { ...HDS_FY, Painting: { ...HDS_FY.Painting, disc: 0.1, margin_mrp: 0.4, margin_ov: 0.3333 }, Furniture: { ...HDS_FY.Furniture, disc: 0.2, margin_mrp: 0.5, margin_ov: 0.375 } };
  for (const [name, row] of Object.entries(TEST_HDS)) await store.setPolicy('pv-hds', 'hds', name, row, { ...who, source: 'a test' });
  assert.ok((await checkVersion(store, 'pv-hds')).ok !== false);
  await publishVersion(store, 'pv-hds', { ...who, reason: "HomeLane's HDS lines" });
  const v = await store.version('pv-hds'), gst = 1 + v.policy.gst_pct / 100;
  assert.equal(Object.keys(v.policy.hds ?? {}).length, Object.keys(HDS_FY).length, 'the layer is read back whole');
  const r = await projectProfit(store, { id: 'tmp-test-hds', source: 'a test', lines: [
    { name: 'painting', list: 50000, discount: 0.1, hds: 'Painting' },
    { name: 'a sofa V2 holds no item for', list: 40000, discount: 0.2, bucket: 'furniture' },
  ] }, who);
  const [paint, sofa] = r.lines;
  assert.equal(paint.cost, Math.round((50000 / gst) * 0.6 * 100) / 100, "Painting's cost to MRP, 60%");
  assert.match(paint.why, /cost to MRP, 60%/);
  assert.equal(sofa.cost, Math.round((40000 / gst) * 0.5 * 100) / 100, "Furniture's cost to MRP, 50%");
  // at the lines' own discounts, the lines' margins on order value come back
  assert.ok(Math.abs(paint.margin! / paint.revenue - 0.3333) < 0.01, `${paint.margin! / paint.revenue}`);
  assert.ok(Math.abs(sofa.margin! / sofa.revenue - 0.375) < 0.01, `${sofa.margin! / sofa.revenue}`);
});

test('a line at a size its item is not made at is flagged, with each axis it misses, and the size it was sent at is kept (8 Nov 2026)', async () => {
  const r = await projectProfit(store, { id: 'tmp-test-sizes', source: 'a test', lines: [
    { sku_id: B2S.sku_id, size: { w: 800, d: 560, h: 720 } },   // on its steps
    { sku_id: B2S.sku_id, size: { w: 813, d: 560, h: 720 } },   // off its 50 mm steps
    { sku_id: B2S.sku_id, size: { w: 1200, d: 610, h: 720 } },  // outside its range, twice
  ] }, who);
  const [ok, off, out] = r.lines;
  assert.deepEqual(ok.off_size, undefined);
  assert.deepEqual(ok.size, { w: 800, h: 720, d: 560 });
  assert.equal(ok.costed_version, B2S.version_id);
  assert.match(off.off_size!.join(' '), /width 813 is not one of its sizes/);
  assert.equal(out.off_size!.length, 2);
  assert.match(out.off_size!.join(' '), /width 1200 is outside 600 to 900 mm.*depth 610 is outside 330 to 560 mm/);
  assert.equal(r.totals.off_size, 2);
});

test("the run rule on a project (PD, 12 Nov 2026): a kitchen's skirting, counter top and fillers against its lines; skirting taken out of the modules is a line of its own", async () => {
  // as things stand: B2S (a Nucleus kitchen base, priced here from V2's own costing) carries its skirting in its price;
  // its counter top and its run's filler are lines of their own, and none was sent
  const r = await projectProfit(store, { id: 'tmp-test-runs', source: 'a test', lines: [
    { sku_id: B2S.sku_id, room: 'Kitchen', qty: 3, size: { w: 600, d: 560, h: 720 } },
  ] }, who);
  const at = (k: string) => r.runs.find((x) => x.room === 'Kitchen' && x.kind === k)!;
  assert.ok(at('skirting').needed_m > 1.7 && at('skirting').needed_m <= 1.8, `${at('skirting').needed_m} m under three 600 mm units`);
  assert.equal(at('skirting').short, false, 'in their own prices');
  assert.deepEqual([at('countertop').needed_m, at('countertop').short], [1.8, true]);
  assert.equal(r.runs.find((x) => x.kind === 'filler')!.short, true);
  assert.equal(r.totals.runs_short, 2);
  assert.equal(r.lines.length, 1, 'nothing added while the skirting is in the modules');
  // the counter top and a filler sent: nothing short
  const r2 = await projectProfit(store, { id: 'tmp-test-runs', source: 'a test', lines: [
    { sku_id: B2S.sku_id, room: 'Kitchen', qty: 3, size: { w: 600, d: 560, h: 720 } },
    { name: 'Counter Top', code: 'CT-UNIT', room: 'Kitchen', list: 9000, bucket: 'modular' },
    { name: 'Kitchen Base Filler (KBF)', code: 'KBF', room: 'Kitchen', list: 1600, bucket: 'modular' },
  ] }, who);
  assert.equal(r2.totals.runs_short, 0, JSON.stringify(r2.runs.filter((x) => x.short)));
  // skirting switched to a run item in a price version (a person's change in New): it leaves the module's cost, and the
  // project buys it for the room in whole lengths, costed and in no price
  const b2sBefore = r.lines[0].cost!;
  await store.newFromLatest('pv-runs', { ...who, reason: 'skirting by the run' });
  await store.setPolicy('pv-runs', 'rule', 'param:run.skirting_apart', 1, { ...who, source: 'a test' });
  await checkVersion(store, 'pv-runs');
  await publishVersion(store, 'pv-runs', { ...who, reason: 'skirting by the run' });
  const r3 = await projectProfit(store, { id: 'tmp-test-runs', source: 'a test', lines: [
    { sku_id: B2S.sku_id, room: 'Kitchen', qty: 3, size: { w: 600, d: 560, h: 720 } },
  ] }, who);
  assert.ok(r3.lines[0].cost! < b2sBefore, `the module's cost without its skirting: ${r3.lines[0].cost} against ${b2sBefore}`);
  const sk = r3.runs.find((x) => x.kind === 'skirting')!;
  assert.deepEqual([sk.short, sk.in_price_m, sk.lengths, sk.buy_m], [true, 0, 1, 3]);
  const line = r3.lines.find((x) => x.basis === 'run-rule')!;
  assert.ok(line, 'a skirting line added by the rule');
  assert.deepEqual([line.room, line.qty, line.revenue], ['Kitchen', 3, 0]);
  assert.ok(line.cost! > 0, 'costed at the version\'s skirting rate');
  assert.match(line.why, /run rule.*in no price/);
  // a skirting line sent covers it, and nothing is added
  const r4 = await projectProfit(store, { id: 'tmp-test-runs', source: 'a test', lines: [
    { sku_id: B2S.sku_id, room: 'Kitchen', qty: 3, size: { w: 600, d: 560, h: 720 } },
    { name: 'PVC skirting, black, 100 mm', room: 'Kitchen', qty: 1, size: { w: 3000 }, list: 1500, bucket: 'modular' },
  ] }, who);
  assert.ok(!r4.lines.some((x) => x.basis === 'run-rule'));
  assert.equal(r4.runs.find((x) => x.kind === 'skirting')!.sent_m, 3);
});
