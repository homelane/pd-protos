// The 3D platform (docs/3d-platform.md, PD 14 Nov 2026), steps 1 to 3: a model built and checked in a worker thread,
// kept by what makes it and served as the item's own model; jobs asked for by a preview, a publish and a batch, taken in
// that order; the statuses; and the marks people set, each undone from Activity.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { after, before, test } from 'node:test';
import { MARKET_RATES, type VersionFull } from '@v2/geometry';
import type { ItemRef, Vocab } from '@v2/engine';
import { enqueue, routeOf, seedFromCard, setMark3d, statusOf, Store, takeJob, undo, type KeptModel } from '@v2/store';
import { buildModel, expectedSize, sizeCheck } from '../src/models3d-build.ts';
import { geometryRev } from '../src/models3d.ts';
import { createServer } from '../src/server.ts';

const fx = JSON.parse(fs.readFileSync(new URL('../../engine/fixtures/v1-items.json', import.meta.url), 'utf8')) as { items: Record<string, ItemRef>; vocab: Vocab };
const items = Object.values(fx.items).map((it) => ({ ...it, sku_id: (it.version as VersionFull).sku_id, version_id: (it.version as VersionFull).id, live: true }));
const B2S = items.find((x) => x.code === 'B2S')!;
const PANEL = items.find((x) => x.code === 'WP-BEADED-PANEL-COVE')!;
const TOKEN = 'test-token';
const PNG = Buffer.from([0x89, 0x50, 0x4e, 0x47]);

test('the route an item takes, by its design type', () => {
  assert.deepEqual(
    ['nucleus.module@1', 'modular.baseUnit@1', 'internal.shelfBay@1', 'run.skirting@1', 'furniture.hlSofa@1', 'wall.beadedPanel@1', 'proxy.box@1', 'proxy.storage@1', null].map(routeOf),
    ['modular', 'modular', 'modular', 'modular', 'designed', 'designed', 'stand-in', 'stand-in', 'none'],
  );
});

test('a model built and checked: its GLB, four thumbnails, and every check passed for a Nucleus module', async () => {
  const out = await buildModel({ code: 'B2S', version: B2S.version as VersionFull, setting: {}, hex: {} });
  assert.ok(out.ok, JSON.stringify(out.checks));
  assert.deepEqual(out.checks.map((c) => c.id), ['builds', 'finite', 'size', 'glb', 'triangles']);
  assert.deepEqual(Object.keys(out.files).sort(), ['3q-sm.png', '3q.png', 'front.png', 'model.glb', 'side.png']);
  assert.equal(Buffer.from(out.files['model.glb'].subarray(0, 4)).toString(), 'glTF');
  assert.ok(Buffer.from(out.files['3q.png'].subarray(0, 4)).equals(PNG));
  // at another setting the size it states moves with it, and its own overall width no longer holds
  const e = expectedSize(B2S.version as VersionFull, { width_mm: 900 });
  assert.deepEqual([e.param.w, e.stated.w], [900, null]);
  const at900 = await buildModel({ code: 'B2S', version: B2S.version as VersionFull, setting: { width_mm: 900 }, hex: {}, thumbs: false });
  assert.equal(at900.bounds_mm.w, 900);
  assert.deepEqual(Object.keys(at900.files), ['model.glb']);
});

test('the size check: the body against its size setting, or the whole against its own overall size, within 8% or 30 mm', () => {
  const none = { w: null, d: null, h: null };
  // a Nucleus base unit: its carcass 800 x 560 x 720 by its setting; overall 800 x 578 x 830 on its legs, with its shutters
  const exp = { param: { w: 800, d: 560, h: 720 }, stated: { w: 800, d: 578, h: 830 } };
  assert.ok(sizeCheck({ w: 800, d: 560, h: 720 }, { w: 800, d: 600, h: 830 }, exp).ok, 'the body meets the setting, the whole the overall size');
  assert.ok(sizeCheck({ w: 800, d: 560, h: 720 }, { w: 800, d: 600, h: 720 }, { param: exp.param, stated: none }).ok, 'either holds alone');
  const off = sizeCheck({ w: 1200, d: 560, h: 720 }, { w: 1200, d: 578, h: 830 }, exp);
  assert.equal(off.ok, false);
  assert.match(off.what, /width 1200 mm against 800 mm/);
  // a sofa stated 9,754 mm high (a store listing's typo) is found
  assert.match(sizeCheck({ w: 2000, d: 900, h: 813 }, { w: 2000, d: 900, h: 813 }, { param: none, stated: { w: 2000, d: 900, h: 9754 } }).what, /height 813 mm against 9754 mm/);
  // a TV on its feet: the listing states it without its stand, the feet run deeper and lower than the panel
  assert.ok(sizeCheck({ w: 1224, d: 52, h: 708 }, { w: 1224, d: 247, h: 766 }, { param: none, stated: { w: 1224, d: 52, h: 708 } }).ok);
  // a bed's stated height is its base's: the headboard may rise above it, not fall short of it
  const bed = { param: none, stated: { w: 1700, d: 2100, h: 350 } };
  assert.ok(sizeCheck({ w: 1700, d: 2100, h: 1010 }, { w: 1700, d: 2100, h: 1010 }, bed, ['h']).ok);
  assert.equal(sizeCheck({ w: 1700, d: 2100, h: 200 }, { w: 1700, d: 2100, h: 200 }, bed, ['h']).ok, false);
  assert.match(sizeCheck({ w: 1, d: 1, h: 1 }, { w: 1, d: 1, h: 1 }, { param: none, stated: none }).what, /states no size/);
});

test('the code revision changes when the geometry code does, or the renderer that draws its pictures', () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'v2-rev-'));
  fs.mkdirSync(path.join(root, 'packages/geometry/src'), { recursive: true });
  fs.mkdirSync(path.join(root, 'packages/engine/src'), { recursive: true });
  fs.mkdirSync(path.join(root, 'packages/server/src'), { recursive: true });
  fs.writeFileSync(path.join(root, 'packages/geometry/src/a.ts'), 'export const a = 1;');
  fs.writeFileSync(path.join(root, 'packages/engine/src/configure.ts'), 'export {};');
  fs.writeFileSync(path.join(root, 'packages/server/src/render.ts'), 'export {};');
  fs.writeFileSync(path.join(root, 'packages/server/src/models3d-build.ts'), 'export {};');
  const r1 = geometryRev(root);
  fs.writeFileSync(path.join(root, 'packages/geometry/src/a.ts'), 'export const a = 2;');
  const r2 = geometryRev(root);
  assert.notEqual(r2, r1);
  fs.writeFileSync(path.join(root, 'packages/server/src/render.ts'), 'export const sharper = true;');
  assert.notEqual(geometryRev(root), r2);
  fs.rmSync(root, { recursive: true, force: true });
});

test('the queue: a preview goes first, the same model is never asked for twice, and a preview moves a waiting batch job up', async () => {
  const store = await Store.open();
  try {
    const j = (code: string) => ({ sku_id: `s-${code}`, version_id: `v-${code}`, code, setting: {} });
    await enqueue(store, [j('A'), j('B')], { why: 'rebuild', by: 't' });
    await enqueue(store, [j('C')], { why: 'batch', by: 't' });
    const again = await enqueue(store, [j('A')], { why: 'batch', by: 't' });
    assert.deepEqual([again.queued, again.skipped], [0, 1], 'A is waiting already');
    await enqueue(store, [j('D')], { why: 'preview', by: 't' });
    const order = [];
    for (let x = await takeJob(store); x; x = await takeJob(store)) order.push(`${x.code}:${x.why}`);
    assert.deepEqual(order, ['D:preview', 'A:batch', 'C:batch', 'B:rebuild'], 'A was moved up to a batch when it was asked for again');
  } finally { await store.close(); }
});

test('the statuses: not needed by a category or an item mark, a stand-in, drawn until checked, a designed model agreed for its version only', () => {
  const it = (generator_key: string | null, category_code = 'furniture.sofas') => ({ sku_id: 's1', version_id: 'v1', code: 'X', name: 'x', category_code, generator_key });
  const kept = (ok: boolean, rev = 'r1') => ({ hash: 'h', ok, rev, made_at: 't', report: { checks: [{ id: 'size', ok }] } }) as unknown as KeptModel;
  const mark = (scope: 'category' | 'item', key: string, kind: 'need' | 'approval', value: string, version_id: string | null = null) => ({ scope, key, kind, value, version_id, by: 'p', at: 't', reason: null });
  assert.equal(statusOf(it(null, 'services.painting'), undefined, [mark('category', 'services', 'need', 'not-needed')], 'r1').status, 'not-needed');
  assert.equal(statusOf(it(null, 'services.painting'), undefined, [mark('category', 'services', 'need', 'not-needed'), mark('item', 's1', 'need', 'needed')], 'r1').status, 'none', 'an item mark wins over its category\'s');
  assert.equal(statusOf(it('proxy.box@1'), undefined, [], 'r1').status, 'stand-in');
  assert.equal(statusOf(it('nucleus.module@1'), undefined, [], 'r1').status, 'drawn');
  assert.equal(statusOf(it('nucleus.module@1'), kept(false), [], 'r1').status, 'drawn');
  const mod = statusOf(it('nucleus.module@1'), kept(true, 'r0'), [], 'r1');
  assert.deepEqual([mod.status, mod.stale], ['checked', true], 'kept on older code: still checked, made again in the background');
  assert.equal(statusOf(it('furniture.hlSofa@1'), kept(true), [mark('item', 's1', 'approval', 'approved', 'v1')], 'r1').status, 'approved');
  assert.equal(statusOf(it('furniture.hlSofa@1'), kept(true), [mark('item', 's1', 'approval', 'approved', 'v0')], 'r1').status, 'checked', 'agreed for an older version: a new version is agreed again');
});

test('a mark is a change in Activity, and its undo puts back the one before', async () => {
  const store = await Store.open();
  try {
    const c1 = await setMark3d(store, { scope: 'category', key: 'services', kind: 'need', value: 'not-needed' }, { by: 'a person' });
    const c2 = await setMark3d(store, { scope: 'category', key: 'services', kind: 'need', value: 'needed' }, { by: 'a person' });
    await assert.rejects(undo(store, c1, { by: 'a person' }), /changed since/);
    await undo(store, c2, { by: 'a person' });
    const now = (await store.db.query<{ value: string }>(`select value from model_mark where key = 'services'`)).rows;
    assert.deepEqual(now.map((x) => x.value), ['not-needed']);
    await undo(store, c1, { by: 'a person' });
    assert.equal((await store.db.query(`select 1 from model_mark`)).rows.length, 0);
    await assert.rejects(setMark3d(store, { scope: 'category', key: 'furniture', kind: 'approval', value: 'approved' }, { by: 'p' }), /item by item/);
  } finally { await store.close(); }
});

let store: Store, app: ReturnType<typeof createServer>, url = '', dir = '';
const post = (p: string, body: unknown) => fetch(url + p, { method: 'POST', headers: { 'content-type': 'application/json', authorization: `Bearer ${TOKEN}` }, body: JSON.stringify(body) });
const get = (p: string) => fetch(url + p, { headers: { authorization: `Bearer ${TOKEN}` } });
const until = async <T>(f: () => Promise<T | null | undefined | false>, ms = 30000): Promise<T> => {
  const t0 = Date.now();
  for (;;) { const x = await f(); if (x) return x; if (Date.now() - t0 > ms) throw new Error('timed out'); await new Promise((r) => setTimeout(r, 150)); }
};

describe3d();
function describe3d() {
  before(async () => {
    store = await Store.open();
    assert.ok((await seedFromCard(store, { card: MARKET_RATES, vocab: fx.vocab, items, id: 'pv-market', reason: 'x', source: 'fixture' }, { by: 'test' })).published);
    dir = fs.mkdtempSync(path.join(os.tmpdir(), 'v2-models-'));
    app = createServer({ store, token: TOKEN, models: dir, modelsThread: true });
    url = `http://127.0.0.1:${await app.listen()}`;
  });
  after(async () => { await app.close(); await store.close(); fs.rmSync(dir, { recursive: true, force: true }); });

  test('the server: an item\'s model asked for is drawn now and kept in the background (a worker thread), then served as kept', async () => {
    const b0 = await (await get('/api/models/board')).json() as { totals: Record<string, number>; worker: { on: boolean } };
    assert.ok(b0.worker.on);
    assert.equal(b0.totals.total, 3);
    const first = await get(`/api/items/${B2S.sku_id}/model.glb`);
    assert.equal(first.status, 200);
    const drawnNow = Buffer.from(await first.arrayBuffer());
    const row = await until(async () => { const r = await (await get(`/api/models/item/${B2S.sku_id}`)).json() as { row: { status: string; model: string | null } }; return r.row.status === 'checked' && r.row; });
    const kept = fs.readFileSync(app.models3d.filePath(row.model!, 'model.glb')!);
    assert.ok(kept.equals(drawnNow), 'the kept model is the same file a request for it makes');
    const again = Buffer.from(await (await get(`/api/items/${B2S.sku_id}/model.glb`)).arrayBuffer());
    assert.ok(again.equals(kept));
    const png = await get(`/api/models/file/${row.model}/3q.png`);
    assert.equal(png.headers.get('content-type'), 'image/png');
    assert.ok(Buffer.from(await png.arrayBuffer()).subarray(0, 4).equals(PNG));
    assert.equal((await get(`/api/models/file/${row.model}/../../token`)).status, 404);
  });

  test('a batch: what it would ask for and its cost first, then the drawn items asked for; a designed model agreed by a person', async () => {
    const est = await (await get('/api/models/estimate?status=drawn')).json() as { items: number; spend_usd: number };
    assert.equal(est.spend_usd, 0, 'the modular route and kept designs spend nothing');
    const b = await (await post('/api/models/batch', { by: 'a person', status: 'drawn' })).json() as { queued: number; batch: string };
    assert.equal(b.queued, est.items);
    const row = await until(async () => { const r = await (await get(`/api/models/item/${PANEL.sku_id}`)).json() as { row: { status: string; route: string; model: string | null; failed: string[] } }; return r.row.model ? r.row : null; });
    assert.deepEqual([row.route, row.status, row.failed], ['designed', 'checked', []]);
    const ok = await post('/api/models/mark', { by: 'a person', scope: 'item', key: PANEL.sku_id, kind: 'approval', value: 'approved' });
    assert.equal(ok.status, 200, await ok.text());
    assert.equal(((await (await get(`/api/models/item/${PANEL.sku_id}`)).json()) as { row: { status: string } }).row.status, 'approved');
    const no = await post('/api/models/mark', { by: 'a person', scope: 'item', key: B2S.sku_id, kind: 'approval', value: 'approved' });
    assert.equal(no.status, 400);
    assert.match(((await no.json()) as { error: string }).error, /its model is its cut list/);
  });

  test('a category marked as needing no model, and the mark undone from Activity', async () => {
    const r = await (await post('/api/models/mark', { by: 'a person', scope: 'category', key: 'furniture', kind: 'need', value: 'not-needed', reason: 'test' })).json() as { change: number };
    const b = await (await get('/api/models/board')).json() as { totals: Record<string, number> };
    assert.equal(b.totals['not-needed'], 1, 'the lighting fixture');
    assert.equal((await post(`/api/changes/${r.change}/undo`, { by: 'a person' })).status, 200);
    assert.equal(((await (await get('/api/models/board')).json()) as { totals: Record<string, number> }).totals['not-needed'], 0);
  });

  test('an uploaded model (PD, 23 Nov 2026: real beds): kept, shown in place of the platform\'s own, refused when not a GLB or for an older version, and undone from Activity', async () => {
    const own = Buffer.from(await (await get(`/api/items/${PANEL.sku_id}/model.glb`)).arrayBuffer());
    const real = Buffer.from((await buildModel({ code: 'B2S', version: B2S.version as VersionFull, setting: {}, hex: {}, thumbs: false })).files['model.glb']);
    assert.ok(!real.equals(own));
    const bad = await post('/api/models/upload', { by: '3D Studio', sku: PANEL.sku_id, glb: Buffer.from('not a model').toString('base64') });
    assert.equal(bad.status, 400); assert.match(((await bad.json()) as { error: string }).error, /not a binary glTF/);
    const old = await post('/api/models/upload', { by: '3D Studio', sku: PANEL.sku_id, version_id: 'an-older-version', glb: real.toString('base64') });
    assert.equal(old.status, 400); assert.match(((await old.json()) as { error: string }).error, /made for an older version/);
    const up = await post('/api/models/upload', { by: '3D Studio', sku: PANEL.sku_id, version_id: PANEL.version_id, glb: real.toString('base64'), source: '3D Studio',
      report: { checks: [{ id: 'bed.made', ok: true, what: 'test' }], bounds_mm: { w: 800, d: 560, h: 720 }, triangles: 10 } });
    const upText = await up.text();
    assert.equal(up.status, 201, upText);
    const u = JSON.parse(upText) as { hash: string; shown: boolean; change: number };
    assert.ok(u.shown);
    assert.ok(Buffer.from(await (await get(`/api/items/${PANEL.sku_id}/model.glb`)).arrayBuffer()).equals(real), 'the item serves the uploaded model');
    const r = await (await get(`/api/models/item/${PANEL.sku_id}`)).json() as { row: { model: string; stale: boolean }; kept: { hash: string; made_by: string; report: { bounds_mm: { w: number } } }[] };
    assert.equal(r.row.model, u.hash); assert.equal(r.row.stale, false, 'an upload is never older than the code');
    assert.equal(r.kept.find((k) => k.hash === u.hash)!.made_by, '3D Studio');
    assert.equal((await post(`/api/changes/${u.change}/undo`, { by: 'a person' })).status, 200);
    assert.ok(Buffer.from(await (await get(`/api/items/${PANEL.sku_id}/model.glb`)).arrayBuffer()).equals(own), 'undone: its own model again');
    assert.equal(((await (await get(`/api/models/item/${PANEL.sku_id}`)).json()) as { row: { model: string } }).row.model === u.hash, false);
    // kept but not shown, then shown by a mark
    const quiet = await (await post('/api/models/upload', { by: '3D Studio', sku: PANEL.sku_id, glb: real.toString('base64'), show: false })).json() as { hash: string; shown: boolean };
    assert.equal(quiet.shown, false);
    assert.ok(Buffer.from(await (await get(`/api/items/${PANEL.sku_id}/model.glb`)).arrayBuffer()).equals(own));
    assert.equal((await post('/api/models/mark', { by: 'a person', scope: 'item', key: PANEL.sku_id, kind: 'upload', value: quiet.hash })).status, 200);
    assert.ok(Buffer.from(await (await get(`/api/items/${PANEL.sku_id}/model.glb`)).arrayBuffer()).equals(real));
    assert.equal((await post('/api/models/mark', { by: 'a person', scope: 'item', key: PANEL.sku_id, kind: 'upload', value: 'f'.repeat(64) })).status, 400, 'only a model uploaded for it');
    assert.equal((await post('/api/models/mark', { by: 'a person', scope: 'item', key: PANEL.sku_id, kind: 'upload', value: null })).status, 200);
  });

  test('an item published is asked for by the platform, which follows the outbox as a consumer', async () => {
    const v = structuredClone(B2S.version) as VersionFull;
    v.sku_id = 'sku-B2S3D'; v.id = 'ver-B2S3D';
    (v.geometry as { module: { code: string } }).module.code = 'B2S3D';
    const item = { sku_id: v.sku_id, version_id: v.id, code: 'B2S3D', name: 'Base 2 shutter, 3D test', category_code: B2S.category_code, version: v };
    const p = await (await post('/api/items', { by: 'a person', item, from: 'B2S', reason: 'a 3D test' })).json() as { proposal: number };
    assert.ok(((await (await post(`/api/proposals/${p.proposal}/check`, { by: 'a person' })).json()) as { ok: boolean }).ok);
    await post(`/api/proposals/${p.proposal}/checkin`, { by: 'core design (test)' });
    await post(`/api/proposals/${p.proposal}/approve`, { by: 'a person' });
    assert.equal((await post(`/api/proposals/${p.proposal}/publish`, { by: 'another person' })).status, 200);
    const jobs = await until(async () => { const r = await (await get('/api/models/jobs')).json() as { jobs: { code: string; why: string; state: string }[] }; const j = r.jobs.find((x) => x.code === 'B2S3D'); return j?.state === 'done' && r.jobs; });
    assert.equal(jobs.find((x) => x.code === 'B2S3D')!.why, 'publish');
  });
}

test('a TV drawn to its product (appliance.tv@1): feet that stand under it, the screen dark, the Frame flat to the wall; every check passes', async () => {
  const tv = (params: Record<string, unknown>, w = 1224, d = 52, h = 708) => ({ generator_key: 'appliance.tv@1', width_mm: w, depth_mm: d, height_mm: h, parameters: [], slots: [], hardware: [], geometry: null, params } as never);
  const flat = { style: 'flat', stand: 'feet', stand_h_mm: 58, stand_d_mm: 247, feet_inset_pct: 10, housing: 'lower' };
  const a = await buildModel({ code: 'TV', version: tv({}), setting: flat as never, hex: {}, thumbs: false });
  assert.ok(a.ok, JSON.stringify(a.checks));
  assert.equal(a.bounds_mm.d, 247, 'the feet run deeper than the panel');
  // the stand in the stated height: the panel is that much shorter, the whole the stated height
  const b = await buildModel({ code: 'TV', version: tv({}, 1230, 52, 758), setting: { ...flat, stated_with_stand: true, stand_h_mm: 48 } as never, hex: {}, thumbs: false });
  assert.ok(b.ok, JSON.stringify(b.checks));
  assert.equal(b.bounds_mm.h, 758);
  const f = await buildModel({ code: 'TV', version: tv({}, 1682, 30, 960), setting: { style: 'frame', stand: 'none' } as never, hex: {}, thumbs: false });
  assert.ok(f.ok, JSON.stringify(f.checks));
  assert.deepEqual([f.bounds_mm.d, f.bounds_mm.h], [30, 960], 'flat to the wall, no stand');
});

test('an oven, microwave or OTG drawn to its product (appliance.oven@1): a built-in, a mirror-door microwave and an OTG on feet each pass every check', async () => {
  const v = (w: number, d: number, h: number) => ({ generator_key: 'appliance.oven@1', width_mm: w, depth_mm: d, height_mm: h, parameters: [], slots: [], hardware: [], geometry: null } as never);
  const builtin = await buildModel({ code: 'OV', version: v(594, 594, 569), setting: { kind: 'builtin', panel: 'top', display: 'wide', handle: 'bar' } as never, hex: {}, thumbs: false });
  assert.ok(builtin.ok, JSON.stringify(builtin.checks));
  const mw = await buildModel({ code: 'MW', version: v(440, 358, 258), setting: { kind: 'countertop', panel: 'side', mirror_door: true, knobs: 2, handle: 'side' } as never, hex: {}, thumbs: false });
  assert.ok(mw.ok, JSON.stringify(mw.checks));
  const otg = await buildModel({ code: 'OTG', version: v(525, 380, 335), setting: { kind: 'countertop', panel: 'side', display: 'small', buttons: 8, knobs: 0, band_mm: 25, vents: true, feet_mm: 18 } as never, hex: {}, thumbs: false });
  assert.ok(otg.ok, JSON.stringify(otg.checks));
  assert.equal(otg.bounds_mm.h, 335, 'on its feet, to its stated height');
});

test('the detail pass: an OTG with every detail on, and a refrigerator (appliance.fridge@1) in each door layout, each pass every check', async () => {
  const v = (g: string, w: number, d: number, h: number) => ({ generator_key: g, width_mm: w, depth_mm: d, height_mm: h, parameters: [], slots: [], hardware: [], geometry: null } as never);
  const otg = await buildModel({ code: 'OTG', version: v('appliance.oven@1', 525, 380, 335), hex: {}, thumbs: false,
    setting: { kind: 'countertop', panel: 'side', display: 'small', digits: true, knobs: 2, knob_rings: true, window_border_mm: 20, window_ribs: 6, racks: 2, door_label: true, door_frame_mm: 8, logo_at: 'left', vents: true } as never });
  assert.ok(otg.ok, JSON.stringify(otg.checks));
  for (const style of ['single', 'top_freezer', 'bottom_freezer', 'french', 'side_by_side']) {
    const f = await buildModel({ code: `FR-${style}`, version: v('appliance.fridge@1', 912, 716, 1780), hex: {}, thumbs: false,
      setting: { style, split_pct: style === 'side_by_side' ? 45 : 28, handle: 'bar', dispenser: style === 'side_by_side', display: 'dispenser', logo_at: 'corner' } as never });
    assert.ok(f.ok, `${style}: ${JSON.stringify(f.checks)}`);
    assert.equal(Math.round(f.bounds_mm.h), 1780, `${style}: to its stated height`);
  }
});

test('the washing machine design type (appliance.washer@1): front load, a dryer and top load, each to its stated size and passing every check', async () => {
  const v = (w: number, d: number, h: number) => ({ generator_key: 'appliance.washer@1', width_mm: w, depth_mm: d, height_mm: h, parameters: [], slots: [], hardware: [], geometry: null } as never);
  const cases: [string, number, number, number, Record<string, unknown>][] = [
    ['front', 600, 570, 850, {}],
    ['dark, dial in the centre', 600, 600, 850, { body_colour: '#2e3136', front_colour: '#3a3e44', dial_at: 'centre', handle: 'bar', logo_at: 'door' }],
    ['dryer', 600, 640, 850, { drawer: false, dial_at: 'right', door_pct: 70, drum: false, hatch: false, display: 'panel' }],
    ['top load', 560, 580, 990, { kind: 'top', console_mm: 160, lid_glass: true }],
  ];
  for (const [name, w, d, h, setting] of cases) {
    const m = await buildModel({ code: `WM-${name}`, version: v(w, d, h), hex: {}, thumbs: false, setting: setting as never });
    assert.ok(m.ok, `${name}: ${JSON.stringify(m.checks)}`);
    assert.equal(Math.round(m.bounds_mm.h), h, `${name}: to its stated height`);
    assert.equal(Math.round(m.bounds_mm.w), w, `${name}: to its stated width`);
    assert.ok(m.bounds_mm.d <= d + 2, `${name}: within its stated depth (${m.bounds_mm.d})`);
  }
  const { designFor } = await import('../src/models3d-claude.ts');
  assert.equal(designFor('appliances.washing-machines', 'Samsung 9 kg Front Load'), 'appliance.washer@1');
});

test('the dishwasher design type (appliance.dishwasher@1): free standing, semi-integrated and fully integrated, each to its stated size and passing every check', async () => {
  const v = (w: number, d: number, h: number) => ({ generator_key: 'appliance.dishwasher@1', width_mm: w, depth_mm: d, height_mm: h, parameters: [], slots: [], hardware: [], geometry: null } as never);
  const cases: [string, Record<string, unknown>][] = [
    ['free standing', {}],
    ['free standing, dial, display at the left', { handle: 'recess', display_at: 'left', dial: true }],
    ['semi-integrated', { kind: 'semi', handle: 'pocket', display_at: 'right' }],
    ['fully integrated', { kind: 'full', handle: 'none' }],
  ];
  for (const [name, setting] of cases) {
    const m = await buildModel({ code: `DW-${name}`, version: v(598, 600, 845), hex: {}, thumbs: false, setting: setting as never });
    assert.ok(m.ok, `${name}: ${JSON.stringify(m.checks)}`);
    assert.equal(Math.round(m.bounds_mm.h), 845, `${name}: to its stated height`);
    assert.equal(Math.round(m.bounds_mm.w), 598, `${name}: to its stated width`);
    assert.ok(m.bounds_mm.d <= 602, `${name}: within its stated depth (${m.bounds_mm.d})`);
  }
  const { designFor } = await import('../src/models3d-claude.ts');
  assert.equal(designFor('appliances.dishwashers', 'Bosch 13 place free standing'), 'appliance.dishwasher@1');
});

test('wave B\'s design types (chimney, hob, sink, purifier, geyser; a dishwasher\'s glass panel): each layout to its stated size, passing every check, and on the Claude route', async () => {
  const v = (g: string, w: number, d: number, h: number) => ({ generator_key: g, width_mm: w, depth_mm: d, height_mm: h, parameters: [], slots: [], hardware: [], geometry: null } as never);
  const cases: [string, string, number, number, number, Record<string, unknown>][] = [
    ['dishwasher, glass panel', 'appliance.dishwasher@1', 598, 600, 845, { handle: 'panel', strip_mm: 110 }],
    ['chimney, pyramid', 'appliance.chimney@1', 600, 480, 700, {}],
    ['chimney, box', 'appliance.chimney@1', 900, 500, 428, { style: 'box', controls: 'buttons' }],
    ['chimney, angled', 'appliance.chimney@1', 600, 400, 510, { style: 'angled', controls_at: 'face' }],
    ['chimney, panel stack and vents', 'appliance.chimney@1', 600, 400, 510, { style: 'box', stack: 'panel', stack_pct: 75, vents: 4 }],
    ['chimney, band, glass top, side vents', 'appliance.chimney@1', 900, 500, 428, { style: 'box', band: true, glass_top: true, vents: 4, vents_at: 'sides', controls_x: 'centre', logo_at: 'stack' }],
    ['hob, triangle, front right knobs', 'appliance.hob@1', 770, 380, 110, { layout: 'triangle', burners: 3, small_pct: 70, knobs: 'front_right', knob_rims: true }],
    ['sink, big bowl right, basket', 'appliance.sink@1', 838, 508, 229, { bowls: 'one_half', big_at: 'right', basket: true, rim_corner_mm: 40 }],
    ['hob, shaped cooktop, round supports', 'appliance.hob@1', 720, 440, 123, { mount: 'cooktop', outline: 'shaped', burners: 3, supports: 'round', knobs: 'side' }],
    ['hob, wok', 'appliance.hob@1', 700, 520, 115, { layout: 'wok', cap: 'brass' }],
    ['hob, bridge', 'appliance.hob@1', 720, 440, 123, { burners: 3, supports: 'bridge' }],
    ['hob, one', 'appliance.hob@1', 310, 520, 160, { burners: 1, knobs: 'right' }],
    ['hob, induction', 'appliance.hob@1', 600, 520, 60, { kind: 'induction', layout: 'square', knobs: 'touch' }],
    ['sink, drainboard', 'appliance.sink@1', 1016, 508, 203, { drainboard: 'right' }],
    ['sink, quartz', 'appliance.sink@1', 457, 406, 203, { material: 'quartz' }],
    ['sink, one and a half', 'appliance.sink@1', 838, 508, 229, { bowls: 'one_half', lid: true, drainboard: 'left', tap_hole_at: 'back_corner' }],
    ['purifier', 'appliance.purifier@1', 390, 200, 520, { panel_colour: '#1c1e22' }],
    ['purifier, side window', 'appliance.purifier@1', 326, 369, 482, { window: 'side', tap: 'button', status: 'display' }],
    ['geyser, square', 'appliance.geyser@1', 328, 303, 328, {}],
    ['geyser, round', 'appliance.geyser@1', 380, 385, 445, { shape: 'round', accent: 'disc' }],
    ['geyser, vertical', 'appliance.geyser@1', 280, 280, 370, { shape: 'vertical', accent: 'panel', control: 'display' }],
    ['geyser, upright cylinder', 'appliance.geyser@1', 280, 280, 370, { shape: 'cylinder', accent: 'panel', control: 'lights' }],
    ['geyser, inset panel', 'appliance.geyser@1', 328, 303, 328, { accent: 'inset', accent_pct: 55 }],
    ['purifier, two heads, light bar', 'appliance.purifier@1', 326, 369, 482, { taps: 2, tap: 'paddle', light_bar: true }],
  ];
  for (const [name, g, w, d, h, setting] of cases) {
    const m = await buildModel({ code: name, version: v(g, w, d, h), hex: {}, thumbs: false, setting: setting as never });
    assert.ok(m.ok, `${name}: ${JSON.stringify(m.checks.filter((c) => !c.ok))}`);
    assert.ok(Math.abs(m.bounds_mm.w - w) <= 2 && m.bounds_mm.d <= d + 2 && Math.abs(m.bounds_mm.h - h) <= 5, `${name}: to its stated size (${JSON.stringify(m.bounds_mm)})`);
  }
  const { designFor } = await import('../src/models3d-claude.ts');
  for (const [c, g] of [['appliances.chimneys', 'chimney'], ['appliances.hobs', 'hob'], ['appliances.sinks', 'sink'], ['appliances.water-purifiers', 'purifier'], ['appliances.geysers', 'geyser']]) assert.equal(designFor(c, 'x'), `appliance.${g}@1`);
});

test('the pieces for SpaceCraft (PD, 15 Nov 2026): dining sets, tables, lights, wall cladding and wallpaper samples, each passing every check, a set measured by its table and a strip by itself', async () => {
  const v = (g: string, w: number | null, d: number | null, h: number | null) => ({ generator_key: g, width_mm: w, depth_mm: d, height_mm: h, parameters: [], slots: [], hardware: [], geometry: null } as never);
  const cases: [string, string, number | null, number | null, number | null, Record<string, unknown>][] = [
    ['dining set, 6, Parsons', 'furniture.diningSet@1', 1810, 1000, 790, { table: 'four_legs', seats: 6, chair: 'parsons' }],
    ['dining set, round, 4, metal', 'furniture.diningSet@1', 1067, 1067, 762, { table: 'pedestal', top_shape: 'round', seats: 4, chair: 'metal' }],
    ['dining set, bench', 'furniture.diningSet@1', 1200, 750, 760, { table: 'four_legs', seats: 4, chair: 'cutout', bench: 'near' }],
    ['dining set, 8, ladder, trestle', 'furniture.diningSet@1', 2100, 1100, 760, { table: 'marble_slant_trestle', seats: 8, chair: 'ladder' }],
    ['table, four legs', 'furniture.storeTable@1', 1200, 600, 420, { design: 'four_legs', leg_style: 'turned' }],
    ['table, pedestal', 'furniture.storeTable@1', 900, 900, 450, { design: 'pedestal', top_shape: 'round', leg_style: 'cross' }],
    ['table, box with drawers', 'furniture.storeTable@1', 1100, 600, 420, { design: 'box_drawers', leg_style: 'legs' }],
    ['dining set, long side front to back, tufted, bench', 'furniture.diningSet@1', 750, 1200, 760, { table: 'four_legs', seats: 4, chair: 'tufted', bench: 'near' }],
    ['dining set, wingback, two-tone', 'furniture.diningSet@1', 1300, 800, 770, { table: 'four_legs', seats: 4, chair: 'wingback', chair_shell: '#333333' }],
    ['dining set, arched, board legs', 'furniture.diningSet@1', 1829, 914, 762, { table: 'four_legs', leg_style: 'board', seats: 6, chair: 'arched' }],
    ['dining set, one wide pedestal', 'furniture.diningSet@1', 1810, 1000, 790, { table: 'pedestal', columns: '1', top_shape: 'rounded', seats: 6 }],
    ['table, pebble on three drums', 'furniture.storeTable@1', 900, 800, 400, { design: 'four_legs', top_shape: 'pebble', legs: '3', leg_style: 'drum' }],
    ['table, kidney on two pedestals', 'furniture.storeTable@1', 1200, 650, 380, { design: 'pedestal', top_shape: 'kidney', columns: '2', top_mm: 70 }],
    ['table, X panels', 'furniture.storeTable@1', 2100, 1100, 760, { design: 'x_panels' }],
    ['table, open box with a grooved top', 'furniture.storeTable@1', 800, 800, 400, { design: 'box_drawers', drawers: 0, top_grooves: 'cross' }],
    ['table, cabriole', 'furniture.storeTable@1', 1200, 900, 750, { design: 'four_legs', leg_style: 'cabriole', leg_mm: 75, overhang_mm: 0 }],
    ['light, desk_lamp', 'light.store@1', null, null, null, { design: 'desk_lamp' }],
    ...['cob_downlight', 'panel_square', 'surface_square', 'wall_box_updown', 'track_spot', 'table_lamp'].map((d) => [`light, ${d}`, 'light.store@1', null, null, null, { design: d }] as [string, string, null, null, null, Record<string, unknown>]),
    ...['flutes', 'ribs', 'planks', 'mirror', 'jali', 'mosaic', 'inlay', 'arches', 'box_groove', 'floral', 'slant', 'grid', 'weave', 'plain'].map((pt) => [`cladding, ${pt}`, 'wall.cladding@1',
      pt === 'mosaic' ? 300 : ['flutes', 'ribs', 'planks'].includes(pt) ? 120 : 600, 10, pt === 'mosaic' ? 300 : 2400, { pattern: pt, pitch_mm: pt === 'mosaic' ? 50 : 40 }] as [string, string, number, number, number, Record<string, unknown>]),
    ...['damask', 'floral', 'botanical', 'geometric', 'hexagon', 'stripe', 'chevron', 'texture', 'abstract', 'kids', 'chinoiserie', 'brick', 'basketweave', 'dots', 'marble', 'patchwork'].map((pt) => [`wallpaper, ${pt}`, 'wall.wallpaper@1', null, null, null, { pattern: pt, print: pt === 'damask' ? 'metallic' : 'flat', ground_look: pt === 'patchwork' ? 'mottled' : 'even', grain: 'up', stripe_pct: 50 }] as [string, string, null, null, null, Record<string, unknown>]),
  ];
  for (const [name, g, w, d, h, setting] of cases) {
    const m = await buildModel({ code: name, version: v(g, w, d, h), hex: {}, thumbs: false, setting: setting as never });
    assert.ok(m.ok, `${name}: ${JSON.stringify(m.checks.filter((c) => !c.ok))}`);
  }
  const { designFor } = await import('../src/models3d-claude.ts');
  assert.equal(designFor('furniture.dining-tables', 'Tuscany Marble 6 Seater Dining Set by Durian'), 'furniture.diningSet@1');
  assert.equal(designFor('furniture.dining-tables', 'Aurillac Marble 6 Seater Rectangular Dining Table'), 'furniture.storeTable@1');
  assert.equal(designFor('furniture.coffee-tables', 'x'), 'furniture.storeTable@1');
  assert.equal(designFor('decor.lighting', 'x'), 'light.store@1');
  assert.equal(designFor('decor.wall-cladding', 'x'), 'wall.cladding@1');
  assert.equal(designFor('decor.wallpapers', 'x'), 'wall.wallpaper@1');
});

test('the Claude route, in the server (the 3D screen and the script run the same): an item drawn on its design type from Claude\'s settings, renders kept, its spend in the ledger, its edits as a change set would take them', async () => {
  const { drawToPhotos, designFor, editsOf } = await import('../src/models3d-claude.ts');
  assert.equal(designFor('appliances.refrigerators', 'Samsung 653 L'), 'appliance.fridge@1');
  assert.equal(designFor('appliances.small', 'Glen SA 5035 Digital 35L Oven Toaster Grill'), 'appliance.oven@1');
  assert.equal(designFor('appliances.small', 'Kent hand blender'), null);
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'v2-claude-')), ledger = path.join(dir, 'spend.jsonl');
  // a stand-in Claude: sets a side-by-side, then says done
  const calls: unknown[] = [];
  const port = { name: 'fake', create: async (p: unknown) => {
    calls.push(p);
    const content = calls.length === 1
      ? [{ type: 'tool_use', id: 't1', name: 'set_design', input: { style: 'side_by_side', split_pct: 48, door_colour: '#1d1e21', handle: 'recess', seen: 'two dark doors' } }]
      : [{ type: 'tool_use', id: 't2', name: 'done', input: { matches: 'all', cannot_show: 'the lettering' } }];
    return { content, usage: { input_tokens: 1000, output_tokens: 100 } } as never;
  } };
  let spentUsd = 0;
  const r = await drawToPhotos({ sku_id: 'sku-x', code: 'FR-X', name: 'A fridge', category: 'appliances.refrigerators', size: { width_mm: 912, depth_mm: 716, height_mm: 1780 }, evidence: [], photos: [], generator: 'appliance.storeLarge@1', params: {} },
    'appliance.fridge@1', { port, model: 'claude-opus-5-5', dir, ledger, cap: 3, spentSoFar: () => spentUsd, addSpend: (u) => { spentUsd += u; } });
  assert.equal(r.rounds.length, 1);
  assert.equal(r.params.style, 'side_by_side');
  assert.equal(r.done?.cannot_show, 'the lettering');
  assert.ok(fs.existsSync(path.join(dir, 'FR-X-r1-3q.png')), 'its render kept');
  assert.equal(fs.readFileSync(ledger, 'utf8').trim().split('\n').length, 2, 'each call in the ledger');
  // the second call answers the first tool call, with the renders
  const second = calls[1] as { messages: { role: string; content: { type: string; tool_use_id?: string }[] }[] };
  assert.ok(second.messages.some((m) => m.role === 'user' && Array.isArray(m.content) && m.content.some((c) => c.type === 'tool_result' && c.tool_use_id === 't1')));
  const e = editsOf([r], 'claude-opus-5-5')['sku-x'];
  assert.equal(e.design.generator, 'appliance.fridge@1');
  assert.match(e.design.source, /no photo/);
  fs.rmSync(dir, { recursive: true, force: true });
});
