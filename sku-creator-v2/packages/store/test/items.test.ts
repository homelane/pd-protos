// Phase 3, offline: item publish on the store in memory with v1's fixture items. A new item is proposed, checked on its
// own against Latest, approved by a person and published: one publication, its own costs joining Latest, a new
// snapshot of Latest and one outbox event whose diff turns the old snapshot into the new. No other price moves.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { after, before, test } from 'node:test';
import { MARKET_RATES, type VersionFull } from '@v2/geometry';
import { applySnapshotDiff, configure, priceOnSnapshot, rebuild, type ItemRef, type SnapshotDiff, type Vocab } from '@v2/engine';
import {
  Store, ack, approveProposal, canonical, checkInProposal, checkProposal, checkVersion, cursors, feed, proposal, proposeItem, publishProposal, publishVersion,
  refuseProposal, seedFromCard, snapshotOf, snapshotId, forgetSnapshots,
} from '../src/index.ts';

const fx = JSON.parse(fs.readFileSync(new URL('../../engine/fixtures/v1-items.json', import.meta.url), 'utf8')) as { items: Record<string, ItemRef>; vocab: Vocab };
const items = Object.values(fx.items).map((it) => ({ ...it, sku_id: (it.version as VersionFull).sku_id, version_id: (it.version as VersionFull).id, live: true }));
const B2S = items.find((x) => x.code === 'B2S')!, LIGHT = items.find((x) => x.code === 'LGT-WALL-WIPRO-BW02001')!;
const who = { by: 'test' };
let store: Store, tick = 0;

/** A new SKU made from a live one: its own id, code and version. */
const fresh = (from: typeof B2S, code: string, change: (v: VersionFull) => void = () => {}) => {
  const v = structuredClone(from.version) as VersionFull;
  v.sku_id = `sku-${code}`; v.id = `ver-${code}`; v.version_no = 1;
  // a module's family is its module code: a new family is a new module, not the same one coded again
  const m = (v.geometry as { module?: { code: string } } | null)?.module;
  if (m) m.code = code;
  change(v);
  return { sku_id: v.sku_id, version_id: v.id, code, name: `${from.name} (test)`, category_code: from.category_code, version: v };
};

before(async () => {
  store = await Store.open(undefined, { clock: () => new Date(Date.UTC(2026, 10, 4, 1, 0, tick++)).toISOString() });
  const r = await seedFromCard(store, { card: MARKET_RATES, vocab: fx.vocab, items, id: 'pv-market', reason: 'the market card', source: 'fixture' }, who);
  assert.ok(r.published);
});
// a store on Postgres is a database of its own, dropped when it closes
after(() => store.close());

test('a new module: proposed, checked on its own, approved, published; one event; nothing else moves', async () => {
  const it = fresh(B2S, 'B2SX');
  const id = await proposeItem(store, it, { ...who, reason: 'a new module' });
  assert.equal((await proposal(store, id)).state, 'draft');
  await assert.rejects(approveProposal(store, id, who), /check it first/);

  const c = await checkProposal(store, id, who);
  assert.ok(c.ok, c.stops.join('; '));
  assert.ok(c.settings >= 3, 'its own settings and the build check\'s');
  assert.equal(c.prices[0].price, (await configure(B2S, {}, { version: await store.version('pv-market'), card: await store.cardShape(), vocab: fx.vocab })).boq.price, 'priced as the module it was made from');

  // a new module waits for the core design team's check-in, by someone who did not make it (PD, 7 Nov 2026)
  await assert.rejects(approveProposal(store, id, { by: 'a person' }), /waits for the core design team's check-in/);
  await assert.rejects(checkInProposal(store, id, who), /someone else in the core design team/);
  await checkInProposal(store, id, { by: 'core design (test)' });
  await approveProposal(store, id, { by: 'a person' });
  const latest = await store.latestId();
  const old = await snapshotOf(store, (await store.record(latest!)).snapshot!);
  const otherBefore = await priceOnSnapshot(old, { id: 'x', sku_id: LIGHT.sku_id, item_version: LIGHT.version_id });

  const { event, snapshot } = await publishProposal(store, id, { by: 'a person' });
  assert.equal(await store.latestId(), latest, 'an item joins Latest: no new price version');
  assert.equal((await proposal(store, id)).state, 'published');
  assert.ok((await store.live()).some((l) => l.code === 'B2SX'));
  assert.equal((await store.record(latest!)).snapshot, snapshot.id);

  // the diff on the feed turns the old snapshot into the new one exactly
  const ev = (await feed(store, 0)).filter((e) => e.kind === 'item.published');
  assert.equal(ev.length, 1);
  assert.equal(ev[0].id, event.id);
  const d = ev[0].payload.diff as SnapshotDiff;
  assert.deepEqual(Object.keys(d.items.add), [`sku-B2SX|ver-B2SX`]);
  const applied = applySnapshotDiff(old, d);
  assert.equal(canonical({ ...applied, id: null }), canonical({ ...(await snapshotOf(store, snapshot.id)), id: null }));
  // no cost in the event: the item has no buying price and its rates are selling rates
  assert.ok(!/"buy":\s*[0-9.]*[02-9]/.test(JSON.stringify(ev[0].payload)));

  // the rest of the catalogue prices as before, and an old line rebuilds on its old snapshot
  const otherAfter = await priceOnSnapshot(snapshot, { id: 'x', sku_id: LIGHT.sku_id, item_version: LIGHT.version_id });
  assert.equal(otherAfter.price, otherBefore.price);
  assert.ok((await rebuild(otherBefore, (sid) => snapshotOf(store, sid))).same);
  const added = await priceOnSnapshot(snapshot, { id: 'y', sku_id: 'sku-B2SX', item_version: 'ver-B2SX' });
  assert.equal(added.price, c.prices[0].price);
});

test("a new bought piece: its buying price joins Latest as a row Latest held none of; Latest's own rows stay closed", async () => {
  const it = fresh(LIGHT, 'LGT-TEST');
  const id = await proposeItem(store, it, who);
  assert.ok((await checkProposal(store, id, who)).ok);
  await approveProposal(store, id, who);
  const latest = (await store.latestId())!;
  const before = (await store.costRows(latest)).length;
  await publishProposal(store, id, who);
  const rows = await store.costRows(latest);
  assert.ok(rows.length > before);
  assert.ok(rows.some((r) => r.key.startsWith('item.LGT-TEST.')));
  // outside an item publish, Latest takes nothing; inside one, never a key it already holds
  const x = await store.db.query<{ id: number }>(`insert into cost_rate (key, unit, value, from_date, source, made_by, made_at) values ('item.ZZZ.buy','piece',1,'x','x','x','x') returning id`);
  await assert.rejects(store.db.query(`insert into version_cost values ($1, $2)`, [latest, x.rows[0].id]), /only New changes/);
  const dup = await store.db.query<{ id: number }>(`insert into cost_rate (key, unit, value, from_date, source, made_by, made_at) values ('item.LGT-TEST.input.0','piece',1,'x','x','x','x') returning id`);
  await assert.rejects(store.db.transaction(async (tx) => { await tx.query(`set local v2.additive = 'on'`); await tx.query(`insert into version_cost values ($1, $2)`, [latest, dup.rows[0].id]); }), /only New changes/);
});

test('a second SKU for a family that is live is stopped: one code per family', async () => {
  const it = fresh(B2S, 'B2S-COPY', (v) => { (v.geometry as { module: { code: string } }).module.code = 'B2S'; });
  const id = await proposeItem(store, it, who);
  const c = await checkProposal(store, id, who);
  assert.ok(!c.ok);
  assert.ok(c.stops.some((x) => /family-code/.test(x)), c.stops.join('; '));
});

test('an item that builds wrong is stopped by its check and cannot be approved', async () => {
  const it = fresh(B2S, 'B2SB', (v) => { const w = v.parameters.find((p) => p.key === 'width_mm')!; w.min_value = 0; });
  const id = await proposeItem(store, it, who);
  const c = await checkProposal(store, id, who);
  assert.ok(!c.ok);
  assert.ok(c.stops.some((s) => /builds wrong/.test(s)), c.stops.join('; '));
  await assert.rejects(approveProposal(store, id, who), /fails its check/);
  await refuseProposal(store, id, { ...who, why: 'builds wrong at its least width' });
  assert.equal((await proposal(store, id)).state, 'refused');
});

test('a check made before a new price version is stale: approve it again after a new check', async () => {
  const it = fresh(B2S, 'B2SL');
  const id = await proposeItem(store, it, who);
  assert.ok((await checkProposal(store, id, who)).ok);
  await store.newFromLatest('pv-next', { ...who, reason: 'laminate up' });
  await store.setCost('pv-next', { key: 'finishes.laminate', value: 60, from: '2026-11', source: 'x' }, who);
  assert.ok((await checkVersion(store, 'pv-next')).ok);
  await publishVersion(store, 'pv-next', { ...who, reason: 'x' });
  await assert.rejects(approveProposal(store, id, who), /Latest has changed/);
  assert.ok((await checkProposal(store, id, who)).ok);
  await checkInProposal(store, id, { by: 'core design (test)' });
  await approveProposal(store, id, who);
  await publishProposal(store, id, who);
  // the feed has every step in order: two items, a version, an item
  assert.deepEqual((await feed(store, 0)).map((e) => e.kind), ['version.published', 'item.published', 'item.published', 'version.published', 'item.published']);
});

test("each consumer reads from its own cursor", async () => {
  const all = await feed(store, 0);
  await ack(store, 'spacecraft', all[2].id);
  await ack(store, 'spacecraft', all[1].id);  // a cursor never goes back
  assert.equal((await cursors(store)).find((c) => c.consumer === 'spacecraft')!.last_id, all[2].id);
  assert.equal((await feed(store, all[2].id)).length, all.length - 3);
});

test('snapshots: one made by an item published is kept as its difference from the one before; each reads back whole at its own address', async () => {
  const rows = (await store.db.query<{ id: string; base: string | null; depth: number }>(`select id, base, depth from snapshot order by at, id`)).rows;
  assert.ok(rows.some((r) => !r.base), 'a price version published keeps its snapshot whole');
  assert.ok(rows.some((r) => r.base), 'an item published keeps only what it changed');
  for (const r of rows.filter((x) => x.base)) assert.ok(r.depth > 0 && rows.some((b) => b.id === r.base), r.id);
  // read from the store, not from memory: the whole snapshot made again from its differences has the content its id says
  forgetSnapshots(store);
  for (const r of rows) {
    const { id, ...body } = await snapshotOf(store, r.id);
    assert.equal(id, r.id);
    assert.equal(snapshotId(body), r.id);
  }
});
