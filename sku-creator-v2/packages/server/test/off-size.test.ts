// A Nucleus module asked at a size off its steps (8 Nov 2026): made at the size asked, held to its range, so its price
// (Nucleus's bill), its cost (V2's own) and its model are all of one unit. Before, the geometry landed the size on its
// steps while Nucleus priced the raw size: B2S at 615 was priced at 615 and costed at 600. A size it isn't made at is
// still flagged, on the price and on a project's line, and the Configurator still refuses it.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { after, before, test } from 'node:test';
import { MARKET_RATES, type VersionFull } from '@v2/geometry';
import type { ItemRef, NucleusPricing, Vocab } from '@v2/engine';
import { layerRows } from '@v2/nucleus';

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'v2-offsize-'));
process.env.V2_INBOX = tmp;
process.env.V2_SPEND = path.join(tmp, 'spend.jsonl');
const { Store, seedFromCard, seedMasters } = await import('@v2/store');
const { createServer } = await import('../src/server.ts');

const fx = JSON.parse(fs.readFileSync(new URL('../../engine/fixtures/v1-items.json', import.meta.url), 'utf8')) as { items: Record<string, ItemRef>; vocab: Vocab };
const items = Object.values(fx.items).map((it) => ({ ...it, sku_id: (it.version as VersionFull).sku_id, version_id: (it.version as VersionFull).id, live: true }));
let store: Awaited<ReturnType<typeof Store.open>>, app: ReturnType<typeof createServer>, url = '';
type Res = { status: number; body: Record<string, any> & { error?: string } };
const call = async (p: string, body?: unknown, by?: string): Promise<Res> => {
  const r = await fetch(url + p, {
    method: body === undefined ? 'GET' : 'POST',
    headers: { 'content-type': 'application/json', authorization: 'Bearer t' },
    body: body === undefined ? undefined : JSON.stringify({ by: by ?? 'Off-size (test)', ...(body as object) }),
  });
  return { status: r.status, body: await r.json() as Res['body'] };
};
const q = (o: Record<string, unknown>) => new URLSearchParams(Object.fromEntries(Object.entries(o).map(([k, v]) => [k, typeof v === 'string' ? v : JSON.stringify(v)])));
const price = async (o: Record<string, unknown>) => (await call(`/api/items/${sku}/price?${q(o)}`)).body;

before(async () => {
  store = await Store.open();
  await seedFromCard(store, { card: MARKET_RATES, vocab: fx.vocab, items, id: 'pv-market', reason: 'x', source: 'fixture' }, { by: 'test' });
  await seedMasters(store, fx.vocab.shades.map((m) => ({ kind: 'shade' as const, code: m.code, data: { name: m.name, finish_code: m.finish_code }, state: 'live' as const, source: 'fixture' }))
    .concat(fx.vocab.finishes.map((m) => ({ kind: 'finish' as const, code: m.code, data: { name: m.name }, state: 'live' as const, source: 'fixture' })) as never[]), { by: 'test' });
  app = createServer({ store, token: 't' });
  url = `http://127.0.0.1:${await app.listen()}`;
});
after(async () => { await app.close(); await store.close(); fs.rmSync(tmp, { recursive: true, force: true }); });

// B2S (Nucleus 10005, width 600 to 900 at 50) under Floor Standing, as configurator.test.ts prices it
const nx: NucleusPricing = {
  city: 'Bengaluru', source: 'Nucleus test', markups: { '10005|10011': 3.6 }, products: { 10011: { name: 'Floor Standing', legs: [{ id: 10001, height: 100 }] } }, aliases: {}, gone: {}, accessories: {}, gst_on_top: false,
  select: {}, boards: { '10002|frosty white|18': { key: 'nx.board.prelam-bwr-ply.18', band: 11391 }, '10002|frosty white|9': { key: 'nx.board.prelam-bwr-ply.9', band: null } },
  lowest: {}, bands: { 11391: 'nx.edge-band.1x22' }, parts: { 10706: 'nx.hardware.hettich-79659', 10740: 'nx.hardware.tyrox-pan-head', 10738: 'nx.hardware.tyrox-handle-screw', 11778: 'nx.hardware.tyrox-th9959' },
  handles: { 10260: 'nx.handle.tyrox-ch-15060' }, legs: { 10001: 'nx.leg.round-100' }, models: { 'hettich|9281433+9281438': 'nx.hardware.hettich-9281433-9281438' },
  carcass: { 'bwr-plywood': { cmid: 10002, colours: ['Frosty White'], common: 'Frosty White' } },
  fronts: { '10004|bwr-plywood': { key: 'nx.board.bwp-ply-rt.16', thk: 16, band: null, name: 'BWP Ply-RT 16 mm' } },
  shades: { 'cfs-lw-su-s-7254sd': { key: 'nx.finish.laminate.wood-grains-suede', ft: 10004, thk: 1, band: 'nx.edge-band.1x22', name: 'Laminate, Wood Grains Suede, Straight Pine' } },
  finishes: {}, backs: { 'frosty white': { key: 'nx.finish.laminate-cabinet.solid-suede', thk: 1, name: 'Laminate Cabinet, Solid Suede, Frosty White' } },
  fixed: { laminate_types: [10004], hinge: 11778, hinge_screw: 10740, screws_per_hinge: 5, handle_screw: 10738, screws_per_handle: 2, handle: { bar: 10260 }, leg: 10001, shutter_mm: 18 },
  round_parts: 0.01, round_to: 0.01,
};
const rate = (key: string, unit: string, value: number) => ({ key, unit, value, source: 'Nucleus test', label: key });
// made-up rates and markups in this public copy
const RATES = [
  rate('nx.board.prelam-bwr-ply.18', 'sqft', 100), rate('nx.board.prelam-bwr-ply.9', 'sqft', 60), rate('nx.board.bwp-ply-rt.16', 'sqft', 70),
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
let sku = '';

test('between its steps, a Nucleus module is priced, costed and drawn at the size asked, and the price says it is not one of its sizes', async () => {
  sku = (await store.live()).find((l) => l.code === 'B2S')!.sku_id;
  assert.equal((await call('/api/costs/bulk', { rows: RATES, reason: 'off-size test' })).status, 200);
  assert.equal((await call('/api/policy/bulk', { layer: 'nucleus', rows: layerRows(nx), replace: true, reason: 'off-size test' })).status, 200);
  const set = await call('/api/sets', { kind: 'bulk', spec: { skus: [sku], edit: {}, edits: { [sku]: { module: { panels: PANELS, kit: KIT, product: 10011, build_rows: false } } }, title: 'Off-size test' }, reason: 'test' });
  assert.equal(set.status, 201, set.body.error);
  for (const [step, by] of [['check', undefined], ['approve', 'Test approver'], ['publish', 'Test approver']] as const) {
    const x = await call(`/api/sets/${set.body.set}/${step}`, {}, by);
    assert.equal(x.status, 200, `${step}: ${x.body.error ?? ''}`);
  }
  const at = (w: number, more: Record<string, unknown> = {}) => price({ on: 'new', params: { width_mm: w }, ...more });
  const [p600, p615, p650, stepped] = [await at(600), await at(615), await at(650), await at(615, { steps: { width_mm: 5 } })];
  assert.equal(p615.basis, 'nucleus');
  // the same unit whether 615 is one of its sizes (tried on 5 mm steps) or not
  assert.deepEqual([p615.price, p615.cost], [stepped.price, stepped.cost], 'priced and costed as at 615 on 5 mm steps');
  assert.ok(p600.cost < p615.cost && p615.cost < p650.cost, `costs 600 ${p600.cost}, 615 ${p615.cost}, 650 ${p650.cost}`);
  assert.ok(p600.price < p615.price && p615.price < p650.price, `prices 600 ${p600.price}, 615 ${p615.price}, 650 ${p650.price}`);
  // flagged, with the size it is priced at; one of its sizes is not
  assert.match(p615.off_size.join(' '), /width 615 is not one of its sizes \(it goes in steps of 50 from 600\)/);
  assert.equal(p615.at.width_mm, 615);
  assert.equal(p600.off_size, undefined); assert.equal(p600.at, undefined);
  assert.equal(stepped.off_size, undefined, 'on the steps tried, 615 is one of its sizes');
  const model = await call(`/api/items/${sku}/model.json?${q({ params: { width_mm: 615 } })}`);
  assert.equal(model.body.size_mm.w, 615, 'its model is 615 wide');
});

test('over its most, it is priced and costed at its most, and the price says it is outside', async () => {
  const most = await price({ on: 'new', params: { width_mm: 900 } }), over = await price({ on: 'new', params: { width_mm: 1000 } });
  assert.ok(most.price > 0);
  assert.deepEqual([over.price, over.cost], [most.price, most.cost], 'Nucleus prices the edge of its range, not 1000');
  assert.match(over.off_size.join(' '), /width 1000 is outside 600 to 900 mm/);
  assert.equal(over.at.width_mm, 900);
  assert.equal((await call(`/api/items/${sku}/model.json?${q({ params: { width_mm: 1000 } })}`)).body.size_mm.w, 900);
  // still not one of its sizes: the Configurator gives it no price
  assert.equal((await call(`/api/items/${sku}/configure?${q({ params: { width_mm: 1000 } })}`)).body.price, null);
});

test("a project's line between its steps costs what the price does at that size, and keeps its flag", async () => {
  const nv = ((await call('/api/versions')).body as unknown as { id: string; state: string }[]).find((x) => x.state === 'new')!.id;
  const ck = await call(`/api/versions/${nv}/check`, {});
  assert.equal(ck.status, 200, ck.body.error);
  assert.ok(ck.body.ok, JSON.stringify(ck.body.lost_price?.slice(0, 3)));
  const pub = await call(`/api/versions/${nv}/publish`, { reason: 'off-size test' }, 'Test approver');
  assert.equal(pub.status, 200, pub.body.error);
  const p615 = await price({ params: { width_mm: 615 } });
  assert.equal(p615.basis, 'nucleus', 'on Latest now');
  const pr = await call('/api/projects/profit', { id: 'tmp-offsize-test', source: 'a test', lines: [{ sku_id: sku, size: { w: 615 } }] });
  assert.equal(pr.status, 200, pr.body.error);
  const [line] = pr.body.lines;
  assert.equal(line.basis, 'nucleus');
  assert.equal(Math.round(line.cost), p615.cost, 'the line is costed as the price is, at 615');
  assert.match(line.off_size.join(' '), /width 615 is not one of its sizes/);
  assert.equal(pr.body.totals.off_size, 1);
});
