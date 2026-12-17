// N9 offline: Nucleus's pricing goes into New as one change (its rates and its layer's rows), a library module takes its
// rows, kit and product as a change set, and is then priced on New by Nucleus's bill, its cost still V2's own; the layer
// taken back as one change puts it back on V2's own price.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { after, before, test } from 'node:test';
import { MARKET_RATES, type VersionFull } from '@v2/geometry';
import { nucleusBill, nucleusChoice, priceQuantities, type ItemRef, type NucleusPricing, type Vocab } from '@v2/engine';
import { layerRows } from '@v2/nucleus';

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'v2-nxprice-'));
process.env.V2_INBOX = tmp;
process.env.V2_SPEND = path.join(tmp, 'spend.jsonl');
const { Store, seedFromCard, seedMasters } = await import('@v2/store');
const { createServer } = await import('../src/server.ts');

const fx = JSON.parse(fs.readFileSync(new URL('../../engine/fixtures/v1-items.json', import.meta.url), 'utf8')) as { items: Record<string, ItemRef>; vocab: Vocab };
const items = Object.values(fx.items).map((it) => ({ ...it, sku_id: (it.version as VersionFull).sku_id, version_id: (it.version as VersionFull).id, live: true }));
let store: Awaited<ReturnType<typeof Store.open>>, app: ReturnType<typeof createServer>, url = '';
type Res = { status: number; body: Record<string, any> & { error?: string } };
const call = async (p: string, body?: unknown, by = 'Nucleus ingest (test)'): Promise<Res> => {
  const r = await fetch(url + p, { method: body === undefined ? 'GET' : 'POST', headers: { 'content-type': 'application/json', authorization: 'Bearer t' }, body: body === undefined ? undefined : JSON.stringify({ by, ...(body as object) }) });
  return { status: r.status, body: await r.json() as Res['body'] };
};

before(async () => {
  store = await Store.open();
  await seedFromCard(store, { card: MARKET_RATES, vocab: fx.vocab, items, id: 'pv-market', reason: 'x', source: 'fixture' }, { by: 'test' });
  await seedMasters(store, fx.vocab.shades.map((m) => ({ kind: 'shade' as const, code: m.code, data: { name: m.name, finish_code: m.finish_code }, state: 'live' as const, source: 'fixture' }))
    .concat(fx.vocab.finishes.map((m) => ({ kind: 'finish' as const, code: m.code, data: { name: m.name }, state: 'live' as const, source: 'fixture' })) as never[]), { by: 'test' });
  app = createServer({ store, token: 't' });
  url = `http://127.0.0.1:${await app.listen()}`;
});
after(async () => { await app.close(); await store.close(); fs.rmSync(tmp, { recursive: true, force: true }); });

// B2S (Nucleus 10005) under Floor Standing, its carcass Prelam BWR Ply, its laminate front on BWP Ply-RT 16
const nx: NucleusPricing = {
  city: 'Bengaluru', source: 'Nucleus test', markups: { '10005|10011': 3.6 }, products: { 10011: { name: 'Floor Standing', legs: [{ id: 10001, height: 100 }] } }, aliases: {}, gone: {}, accessories: {}, gst_on_top: false,
  select: { '10002|frosty white|back panel': { cmid: 10030, colour: 'Frosty White+Hazel Cambric', thk: 7.3, band: null } },
  boards: { '10002|frosty white|18': { key: 'nx.board.prelam-bwr-ply.18', band: 11391 }, '10030|frosty white+hazel cambric|7.3': { key: 'nx.board.prelam-aqs-mdf-r.7.3', band: null } },
  lowest: {}, bands: { 11391: 'nx.edge-band.1x22' }, parts: { 10706: 'nx.hardware.hettich-79659', 10740: 'nx.hardware.tyrox-pan-head', 10738: 'nx.hardware.tyrox-handle-screw', 11778: 'nx.hardware.tyrox-th9959' },
  handles: { 10260: 'nx.handle.tyrox-ch-15060' }, legs: { 10001: 'nx.leg.round-100' }, models: { 'hettich|9281433+9281438': 'nx.hardware.hettich-9281433-9281438' },
  carcass: { 'bwr-plywood': { cmid: 10002, colours: ['Frosty White', 'Hazel Cambric'], common: 'Frosty White' } },
  fronts: { '10004|bwr-plywood': { key: 'nx.board.bwp-ply-rt.16', thk: 16, band: null, name: 'BWP Ply-RT 16 mm' } },
  shades: { 'cfs-lw-su-s-7254sd': { key: 'nx.finish.laminate.wood-grains-suede', ft: 10004, thk: 1, band: 'nx.edge-band.1x22', name: 'Laminate, Wood Grains Suede, Straight Pine' } },
  finishes: {}, backs: { 'frosty white': { key: 'nx.finish.laminate-cabinet.solid-suede', thk: 1, name: 'Laminate Cabinet, Solid Suede, Frosty White' } },
  fixed: { laminate_types: [10004], hinge: 11778, hinge_screw: 10740, screws_per_hinge: 5, handle_screw: 10738, screws_per_handle: 2, handle: { bar: 10260 }, leg: 10001, shutter_mm: 18 },
  round_parts: 0.01, round_to: 0.01,
};
const rate = (key: string, unit: string, value: number) => ({ key, unit, value, source: 'Nucleus test', label: key });
// made-up rates and markups in this public copy
const RATES = [
  rate('nx.board.prelam-bwr-ply.18', 'sqft', 100), rate('nx.board.prelam-aqs-mdf-r.7.3', 'sqft', 50), rate('nx.board.bwp-ply-rt.16', 'sqft', 70),
  rate('nx.finish.laminate.wood-grains-suede', 'sqft', 40), rate('nx.finish.laminate-cabinet.solid-suede', 'sqft', 20), rate('nx.edge-band.1x22', 'm', 30),
  rate('nx.hardware.hettich-79659', 'piece', 5), rate('nx.hardware.tyrox-pan-head', 'piece', 1), rate('nx.hardware.tyrox-handle-screw', 'piece', 2), rate('nx.hardware.tyrox-th9959', 'piece', 100),
  rate('nx.hardware.hettich-9281433-9281438', 'piece', 200), rate('nx.handle.tyrox-ch-15060', 'piece', 500), rate('nx.leg.round-100', 'piece', 30),
];
const r = (name: string, type: string, thickness: number, w: string, h: string, d: string, more = {}) => ({ name, type, thickness, w, h, d, x: '0', y: '0', z: '0', ...more });
const PANELS = [
  r('Side Panel Left', 'Left Side', 18, 'T', 'H', 'D'), r('Side Panel Right', 'Right Side', 18, 'T', 'H', 'D'), r('Bottom Panel', 'Bottom', 18, 'W-(2*T)', 'T', 'D'),
  r('Back Panel', 'Back Panel', 9, 'W-26', 'H-26', 'T'), ...[1, 2, 3, 4].map((n) => r(`Leg ${n}`, 'NA', 18, '0', '0', '0', { leg: true })),
];
const KIT = [{ part: 10706, code: 'hettich-79659', name: 'HETTICH - CABINET CONNECTORS VHS 32/27', qty: 4, from: 'construction' }];

test("Nucleus's pricing goes into New as one change, a module takes its rows, and New prices it by Nucleus's bill", async () => {
  const lib = (await store.live()).map((l) => items.find((i) => i.sku_id === l.sku_id)!).find((it) => it.code === 'B2S')!;
  const latest = (await call(`/api/items/${lib.sku_id}/price`)).body;
  assert.equal(latest.basis, 'made');
  // the rates and the layer into New
  const c = await call('/api/costs/bulk', { rows: RATES, reason: 'N9 test' });
  assert.equal(c.status, 200, c.body.error);
  const p = await call('/api/policy/bulk', { layer: 'nucleus', rows: layerRows(nx), replace: true, reason: 'N9 test' });
  assert.equal(p.status, 200, p.body.error);
  assert.equal(p.body.version, c.body.version);
  assert.equal((await call('/api/policy/bulk', { layer: 'class', rows: [{ key: 'x', value: 1, source: 'x' }] })).status, 400, 'only the nucleus layer goes in bulk');
  // no rows yet: no price at all (nothing falls back to V2's own), saying why
  const before = (await call(`/api/items/${lib.sku_id}/price?on=new`)).body;
  assert.deepEqual([before.basis, before.price], ['nucleus', null]);
  assert.match(before.nucleus.why, /no Nucleus construction rows yet/);
  // its rows, kit and product as one change set, said in words, published
  const set = await call('/api/sets', { kind: 'bulk', spec: { skus: [lib.sku_id], edit: {}, edits: { [lib.sku_id]: { module: { panels: PANELS, kit: KIT, product: 10011, build_rows: false } } }, title: 'Priced as Nucleus prices it (test)' }, reason: 'N9 test' });
  assert.equal(set.status, 201, set.body.error);
  const shown = (await call(`/api/sets/${set.body.set}`)).body;
  assert.match(JSON.stringify(shown), /Nucleus's hardware kit \(1 parts\)/);
  assert.match(JSON.stringify(shown), /priced under Nucleus product 10011/);
  // these few rows would fail V2's standards: V2 keeps its own construction, and the rows price it
  assert.match(JSON.stringify(shown), /V2's own construction kept \(the rows price it\)/);
  for (const [step, by] of [['check', undefined], ['approve', 'Test approver'], ['publish', 'Test approver']] as const) {
    const x = await call(`/api/sets/${set.body.set}/${step}`, {}, by);
    assert.equal(x.status, 200, `${step}: ${x.body.error ?? JSON.stringify(x.body).slice(0, 300)}`);
  }
  // on New: Nucleus's bill under Floor Standing, the cost V2's own, the margin shown
  const now = (await call(`/api/items/${lib.sku_id}/price?on=new`)).body;
  assert.equal(now.basis, 'nucleus', JSON.stringify(now.nucleus));
  assert.deepEqual([now.nucleus.product_name, now.nucleus.markup, now.nucleus.why, now.nucleus.assumed], ['Floor Standing', 3.6, null, []]);
  // its cost is V2's own costing's, of the module as Nucleus cuts it (PD, 7 Nov 2026: its fronts at their 16 mm core,
  // not V2's 18): a little under Latest's
  assert.ok(now.cost < latest.cost && now.cost > latest.cost * 0.98, `its cost is V2's own costing's, as Nucleus cuts it: ${now.cost} against ${latest.cost}`);
  assert.equal(now.window.low, now.price, 'a Nucleus price has no floor-to-ceiling window');
  // the price is the engine's bill at its default setting, item hinge and bar handle included
  const v = await store.version(c.body.version);
  const it = (await store.items()).get(`${lib.sku_id}|${(await store.live()).find((l) => l.sku_id === lib.sku_id)!.version_id}`)!;
  const mod = (it.version.geometry as { module: { id: number; fronts: { name: string; type: string; w: string; h: string }[] } }).module;
  const ch = nucleusChoice({ module: { id: 10005, product: 10011 }, shutter: { shade: 'cfs-lw-su-s-7254sd', board: 'bwr-plywood' }, carcass: { shade: 'prelam-frosty-white', board: 'bwr-plywood' }, hinge: { make: 'hettich', part_no: '9281433+9281438' }, handle: 'bar', base_mm: 100 }, null, nx, await store.vocab());
  const b = nucleusBill({ id: 10005, panels: PANELS, fronts: mod.fronts, kit: KIT }, { W: 800, H: 720, D: 560 }, ch.choice!, nx);
  assert.equal(now.price, priceQuantities(b.quantities, v, { round: { parts: 0.01, to: 0.01 } }).price);
  const hinges = now.lines.filter((l: { key: string }) => l.key === 'nx.hardware.hettich-9281433-9281438');
  assert.deepEqual(hinges.map((l: { qty: number }) => l.qty), [2, 2], 'its own Hettich hinges, two a shutter, a line each');
  // New's check prices it again as a consumer with no costs would (quantities from Nucleus's rules, money from selling rates): the same
  const ck = (await call(`/api/versions/${c.body.version}/check`, {})).body;
  assert.deepEqual(ck.selling_differs.filter((x: { code: string }) => x.code === lib.code), [], JSON.stringify(ck.selling_differs.slice(0, 2)));
  assert.ok(ck.moves.some((m: { code: string; after: number }) => m.code === lib.code && m.after === now.price), 'its move is to its Nucleus price');
  // under a product with no markup: no price, saying why
  const other = (await call(`/api/items/${lib.sku_id}/price?on=new&product=10010`)).body;
  assert.equal(other.price, null);
  assert.match(other.nucleus.why, /no Nucleus markup/);
  // Latest has no Nucleus layer: V2's own price there still
  assert.equal((await call(`/api/items/${lib.sku_id}/price`)).body.basis, 'made');
  // the layer taken back as one change: V2's own price on New again
  const ch2 = (await call('/api/activity?action=policy.bulk&limit=1')).body as unknown as { id: number }[];
  const un = await call(`/api/changes/${ch2[0].id}/undo`, { reason: 'test' }, 'Test approver');
  assert.equal(un.status, 200, un.body.error);
  assert.match(un.body.note, /nucleus rows put back/);
  assert.equal((await call(`/api/items/${lib.sku_id}/price?on=new`)).body.basis, 'made');
  assert.equal((await store.version(c.body.version)).policy.nucleus, undefined);
});

test('a store holding Nucleus rows opens again (its schema keeps the nucleus layer on every open)', async () => {
  const dir = path.join(tmp, 'reopen');
  const s1 = await Store.open(dir);
  await seedFromCard(s1, { card: MARKET_RATES, vocab: fx.vocab, items: items.slice(0, 1), id: 'pv-market', reason: 'x', source: 'fixture' }, { by: 'test' });
  const v = await s1.nextNewId();
  await s1.newFromLatest(v, { by: 'test', reason: 'x' });
  await s1.setPolicies(v, 'nucleus', [{ key: 'general:city', value: 'Bengaluru', source: 'test' }], { by: 'test' });
  await s1.close();
  const s2 = await Store.open(dir);
  assert.equal((await s2.version(v)).policy.nucleus?.city, 'Bengaluru');
  await s2.close();
});
