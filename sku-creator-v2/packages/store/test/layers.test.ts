// Phase 4, offline: every layer changed as a screen changes it, and each change undone as a new change. Masters move
// a pointer; costs, policy and rule tiers change only in New, and an undo of a published one lands in New; a price
// version's publish is undone by a New that puts its rows back; an item's publish by the version before going live
// again, or a new item withdrawn. Each undo can itself be undone.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { after, before, test } from 'node:test';
import { MARKET_RATES, type VersionFull } from '@v2/geometry';
import type { ItemRef, Vocab } from '@v2/engine';
import {
  Store, approveProposal, checkInProposal, needsCheckin, proposal, checkItem, checkProposal, checkVersion, editItem, feed, master, masters, proposeItem, publishProposal, publishVersion,
  register, rulesOn, seedFromCard, seedMasters, setMaster, snapshotOf, undo, whyNot,
} from '../src/index.ts';

const fx = JSON.parse(fs.readFileSync(new URL('../../engine/fixtures/v1-items.json', import.meta.url), 'utf8')) as { items: Record<string, ItemRef>; vocab: Vocab };
const items = Object.values(fx.items).map((it) => ({ ...it, sku_id: (it.version as VersionFull).sku_id, version_id: (it.version as VersionFull).id, live: true }));
const B2S = items.find((x) => x.code === 'B2S')!, LIGHT = items.find((x) => x.code === 'LGT-WALL-WIPRO-BW02001')!;
const who = { by: 'a person (test)' };
let store: Store, tick = 0;
const last = async (action?: string) => (await store.changes({ limit: 1, ...(action ? { action } : {}) }))[0];
const fresh = (from: typeof B2S, code: string) => {
  const v = structuredClone(from.version) as VersionFull;
  v.sku_id = `sku-${code}`; v.id = `ver-${code}`; v.version_no = 1;
  const m = (v.geometry as { module?: { code: string } } | null)?.module;
  if (m) m.code = code;
  return { sku_id: v.sku_id, version_id: v.id, code, name: `${from.name} (test)`, category_code: from.category_code, version: v };
};
const golive = async (it: ReturnType<typeof fresh>) => {
  const id = await proposeItem(store, it, who);
  const c = await checkProposal(store, id, who);
  assert.ok(c.ok, c.stops.join('; '));
  // a new module is checked in by the core design team first (PD, 7 Nov 2026)
  if (await needsCheckin(store, await proposal(store, id))) await checkInProposal(store, id, { by: 'core design (test)' });
  await approveProposal(store, id, who);
  return publishProposal(store, id, who);
};

before(async () => {
  store = await Store.open(undefined, { clock: () => new Date(Date.UTC(2026, 10, 4, 2, 0, tick++)).toISOString() });
  assert.ok((await seedFromCard(store, { card: MARKET_RATES, vocab: fx.vocab, items, id: 'pv-market', reason: 'the market card', source: 'fixture' }, who)).published);
  await seedMasters(store, [
    ...fx.vocab.materials.map((m) => ({ kind: 'material' as const, code: m.code, data: { name: m.name }, state: 'live' as const, source: 'fixture' })),
    ...fx.vocab.finishes.map((m) => ({ kind: 'finish' as const, code: m.code, data: { name: m.name }, state: 'live' as const, source: 'fixture' })),
    ...fx.vocab.shades.map((m) => ({ kind: 'shade' as const, code: m.code, data: { name: m.name, finish_code: m.finish_code, hex: '#808080' }, state: 'live' as const, source: 'fixture' })),
    ...(fx.vocab.hardware ?? []).map((m) => ({ kind: 'hardware' as const, code: m.code, data: { name: m.name }, state: 'live' as const, source: 'fixture' })),
  ], who);
});
// a store on Postgres is a database of its own, dropped when it closes
after(() => store.close());

test('masters: the vocabulary comes from them; a look changes and is undone; a master a live item uses is not closed', async () => {
  const v = await store.vocab();
  assert.deepEqual(v.shades.map((s) => s.code).sort(), fx.vocab.shades.map((s) => s.code).sort(), 'the same vocabulary, so no price moves');
  const used = B2S.version.slots.find((s) => s.default_shade_code)!.default_shade_code!;
  const was = (await master(store, 'shade', used))!;

  await setMaster(store, 'shade', used, { data: { hex: '#2f4f4f', roughness: 0.3 } }, { ...who, source: 'a swatch' });
  assert.equal((await master(store, 'shade', used))!.data.hex, '#2f4f4f');
  assert.ok((await feed(store, 0)).some((e) => e.kind === 'master.changed' && (e.payload as { code: string }).code === used));
  await assert.rejects(setMaster(store, 'shade', used, { state: 'closed' }, { ...who, source: 'x' }), /live item/);

  await undo(store, (await last('master'))!.id, who);
  assert.equal((await master(store, 'shade', used))!.id, was.id, 'the row before is current again: no new row');
  // an added shade is taken out by its undo, and put back by undoing that
  await setMaster(store, 'shade', 'test-new-shade', { data: { name: 'Test shade', finish_code: fx.vocab.shades[0].finish_code, hex: '#112233' } }, { ...who, source: 'a vendor sheet' });
  const add = (await last('master.add'))!;
  await undo(store, add.id, who);
  assert.equal(await master(store, 'shade', 'test-new-shade'), null);
  assert.match(whyNot(await store.change(add.id))!, /undone by/);
  await undo(store, (await last('master.remove'))!.id, who);
  assert.equal((await master(store, 'shade', 'test-new-shade'))!.data.name, 'Test shade');
  assert.ok((await masters(store, 'shade')).length >= fx.vocab.shades.length);
});

test('costs: a change in New is undone in New; a published one is undone by a New that puts its row back', async () => {
  const latest = (await store.latestId())!;
  const key = (await store.costRows(latest)).find((r) => r.key.startsWith('finishes.'))!;
  const id = await store.nextNewId();
  await store.newFromLatest(id, { ...who, reason: 'laminate' });
  await store.setCost(id, { key: key.key, value: key.value * 1.1, from: '2026-11-04', source: 'a vendor letter' }, who);
  assert.notEqual(await store.content(id), await store.content(latest));
  await undo(store, (await last('cost.set'))!.id, who);
  assert.equal(await store.content(id), await store.content(latest), 'New is as Latest again');

  await store.setCost(id, { key: key.key, value: key.value * 1.1, from: '2026-11-04', source: 'a vendor letter' }, who);
  const set = (await last('cost.set'))!;
  assert.ok((await checkVersion(store, id)).ok);
  await publishVersion(store, id, { ...who, reason: 'laminate up 10%' });
  assert.equal(await store.latestId(), id);

  // the published change: its undo goes into a New made from Latest
  const u = await undo(store, set.id, who);
  assert.ok(u.version && u.version !== id);
  assert.equal((await store.costRows(u.version!)).find((r) => r.key === key.key)!.value, key.value);
  await store.dropNew(u.version!, who);

  // the publish itself: a New that puts back what it changed, checked, waiting for the price owner
  const pub = (await last('version.publish'))!;
  const r = await undo(store, pub.id, who);
  assert.ok(r.check?.ok, r.note);
  assert.equal(await store.content(r.version!), await store.content(latest), 'the rows the version before had');
  await publishVersion(store, r.version!, { ...who, reason: 'undo the laminate change' });
  assert.equal((await store.costRows((await store.latestId())!)).find((r2) => r2.key === key.key)!.value, key.value);
});

test('policy and a dropped New: undone, with the rows they had', async () => {
  const id = await store.nextNewId();
  await store.newFromLatest(id, { ...who, reason: 'gst' });
  const content = await store.content(id);
  await store.setPolicy(id, 'general', 'gst_pct', 12, { ...who, source: 'a test' });
  await undo(store, (await last('policy.set'))!.id, who);
  assert.equal(await store.content(id), content);
  await store.setPolicy(id, 'general', 'gst_pct', 12, { ...who, source: 'a test' });
  const changed = await store.content(id);
  await store.dropNew(id, who);
  assert.equal(await store.newId(), null);
  await undo(store, (await last('version.drop'))!.id, who);
  assert.equal(await store.newId(), id);
  assert.equal(await store.content(id), changed, 'the same rows, under the same id');
  await undo(store, (await store.changes({ action: 'version.new', limit: 1 }))[0].id, who);
  assert.equal(await store.newId(), null);
});

test('rule tiers: a version grades the rulebook; a must-have a live item breaks stops the publish', async () => {
  const reg = register();
  assert.ok(reg.length > 60 && reg.some((r) => !r.changeable), 'every rule, derive rules fixed');
  // the board-choice standard (a must-have) made a good-to-have, published: an item on an MDF carcass is then warned,
  // not stopped, and goes live
  const RULE = 'std.board-choice';
  assert.equal(reg.find((r) => r.id === RULE)?.tier, 'must');
  const a = await store.nextNewId();
  await store.newFromLatest(a, { ...who, reason: 'board choice advises' });
  await store.setPolicy(a, 'rule', RULE, { tier: 'good' }, { ...who, source: 'a test' });
  assert.ok((await checkVersion(store, a)).ok, 'a rule made softer breaks nothing');
  await publishVersion(store, a, { ...who, reason: 'board choice advises' });
  const mdf = fresh(B2S, 'B2SM');
  mdf.version.slots.find((x) => x.slot_key === 'carcass')!.substrate_code = 'mdf';
  assert.ok(rulesOn({ ...mdf, hash: '' }).issues({}).some((x) => x.level === 'error' && x.code === `R:${RULE}`), 'on the rulebook\'s own tier it is stopped');
  await golive(mdf);

  // made a must-have again in New: the sweep finds the live item it now stops, and the publish is refused
  const b = await store.nextNewId();
  await store.newFromLatest(b, { ...who, reason: 'board choice is a must-have again' });
  await store.setPolicy(b, 'rule', RULE, { tier: 'must' }, { ...who, source: 'a test' });
  const c = await checkVersion(store, b);
  assert.equal(c.ok, false);
  assert.deepEqual(c.rules_newly_broken!.map((x) => [x.code, x.rule]), [['B2SM', RULE]]);
  await assert.rejects(publishVersion(store, b, { ...who, reason: 'x' }), /must-have/);
  await undo(store, (await last('rule.set'))!.id, who);
  assert.ok((await checkVersion(store, b)).ok, 'undone: New is as Latest');

  // a rule turned off: the item check no longer runs it
  const rule = reg.find((r) => r.changeable && r.set === 'construction' && r.id !== RULE)!;
  await store.setPolicy(b, 'rule', rule.id, { tier: 'off' }, { ...who, source: 'a test' });
  assert.deepEqual((await store.version(b)).policy.rules, { [RULE]: { tier: 'good' }, [rule.id]: { tier: 'off' } });
  assert.ok((await checkVersion(store, b)).ok);
  await store.dropNew(b, who);
});

test('items: an edit is a new version proposed; its publish undone brings the version before back; a new item is withdrawn', async () => {
  const width = B2S.version.parameters.find((p) => p.key === 'width_mm')!;
  const pid = await editItem(store, B2S.sku_id, { params: { width_mm: { max_value: (width.max_value ?? 900) - 50 } } }, { ...who, reason: 'narrower' });
  assert.ok((await checkProposal(store, pid, who)).ok);
  await approveProposal(store, pid, who);
  const { event } = await publishProposal(store, pid, who);
  const now = (await store.live()).find((l) => l.sku_id === B2S.sku_id)!;
  assert.equal(now.version_id, event.version_id);
  assert.notEqual(now.version_id, B2S.version_id);

  const pub = (await last('item.publish'))!;
  await undo(store, pub.id, who);
  assert.equal((await store.live()).find((l) => l.sku_id === B2S.sku_id)!.version_id, B2S.version_id, 'the version before is live again');
  const back = (await feed(store, 0)).filter((e) => e.kind === 'item.published').at(-1)!;
  assert.equal((back.payload as { version_id: string }).version_id, B2S.version_id, 'consumers are told');
  await undo(store, (await last('item.publish'))!.id, who);
  assert.equal((await store.live()).find((l) => l.sku_id === B2S.sku_id)!.version_id, now.version_id, 'and the undo undone');

  // a new item: its publish undone withdraws it, from Latest's snapshot too
  await golive(fresh(B2S, 'B2SW'));
  const added = (await last('item.publish'))!;
  await undo(store, added.id, who);
  assert.ok(!(await store.live()).some((l) => l.code === 'B2SW'));
  const snap = await snapshotOf(store, (await store.record((await store.latestId())!)).snapshot!);
  assert.ok(!Object.values(snap.items).some((x) => x.code === 'B2SW'));
  assert.equal((await feed(store, 0)).at(-1)!.kind, 'item.withdrawn');
  await undo(store, (await last('item.withdraw'))!.id, who);
  assert.ok((await store.live()).some((l) => l.code === 'B2SW'), 'withdrawal undone: live again, checked first');
  assert.ok((await checkItem(store, (await store.items()).get('sku-B2SW|ver-B2SW')!)).stops.some((s) => /one-product/.test(s)) === false);
});

test('an item published while New is open brings its own costs into New too, so New keeps its price', async () => {
  const id = await store.nextNewId();
  await store.newFromLatest(id, { ...who, reason: 'open while an item goes live' });
  const light = fresh(LIGHT, 'LGT-TEST-NEW');
  await golive(light);
  const keys = new Set((await store.costRows(id)).map((r) => r.key));
  assert.ok([...keys].some((k) => k.startsWith('item.LGT-TEST-NEW')), 'its rows are in New');
  assert.ok((await checkVersion(store, id)).ok);
  await store.dropNew(id, who);
});

test('what can not be undone says why', async () => {
  const imp = (await store.changes({ action: 'item.publish', limit: 500 })).find((c) => /^\d+ items$/.test(c.subject))!;
  assert.match(whyNot(imp)!, /import/);
  await assert.rejects(undo(store, imp.id, who), /import/);
});

test("rules out of code: a rule's number is a row in New; the rules run with it, and the version check finds what it breaks", async () => {
  const { rulesOn: on } = await import('../src/index.ts');
  const { RULE_PARAMS } = await import('@v2/geometry');
  const b2s = [...(await store.items()).values()].find((x) => x.version_id === B2S.version_id)!;
  assert.ok(!on(b2s, {}, {}).all.some((x) => x.code === 'R:std.worktop-height'), 'B2S stands at a worktop inside code\'s band');
  assert.ok(on(b2s, {}, { 'worktop.min_mm': 900 }).all.some((x) => x.code === 'R:std.worktop-height' && /900 to 950/.test(x.message)), 'with the version\'s number, the rule says it in that number');
  assert.equal(RULE_PARAMS['worktop.min_mm'].value, 850, "code's number stands where no version sets one");
  const id = await store.nextNewId();
  await store.newFromLatest(id, { ...who, reason: 'worktop band' });
  await store.setPolicy(id, 'rule', 'param:worktop.min_mm', 900, { ...who, source: 'a test' });
  assert.deepEqual((await store.version(id)).policy.rule_params, { 'worktop.min_mm': 900 });
  const c = await checkVersion(store, id);
  assert.ok(c.rules_newly_broken!.some((x) => x.code === 'B2S' && x.rule === 'std.worktop-height'), JSON.stringify(c.rules_newly_broken?.slice(0, 3)));
  assert.equal(c.ok, false);
  await undo(store, (await last('rule.set'))!.id, who);
  assert.ok((await checkVersion(store, id)).ok, 'the number undone: New is as Latest');
  await store.dropNew(id, who);
});

test('families: a twin found, folded into its family by a person (its code an alias), and the fold undone', async () => {
  const { findTwins, foldItem, aliases } = await import('../src/index.ts');
  const twin = fresh(B2S, 'B2STWIN');
  (twin.version.geometry as { module: { code: string } }).module.code = 'B2STWIN';
  const pid = await proposeItem(store, twin, who);
  await checkProposal(store, pid, who); await checkInProposal(store, pid, { by: 'core design (test)' }); await approveProposal(store, pid, who); await publishProposal(store, pid, who);
  const groups = await findTwins(store);
  const g = groups.find((x) => x.fold.includes('B2STWIN') || x.keep === 'B2STWIN')!;
  assert.ok(g, JSON.stringify(groups.map((x) => [x.keep, x.fold])));
  const into = g.keep === 'B2STWIN' ? g.fold[0] : g.keep, code = g.keep === 'B2STWIN' ? 'B2STWIN' : 'B2STWIN';
  await assert.rejects(foldItem(store, code, into, { by: 'agent:checker' }), /may not fold/);
  await foldItem(store, code, into, who);
  assert.ok(!(await store.live()).some((l) => l.code === code), 'the twin left Latest');
  assert.equal((await aliases(store))[code].into, into, 'its code is an alias of the family it joined');
  await undo(store, (await last('item.withdraw'))!.id, who);
  assert.ok((await store.live()).some((l) => l.code === code), 'the fold undone: live again');
  assert.equal((await aliases(store))[code], undefined, 'and its code its own again');
});
