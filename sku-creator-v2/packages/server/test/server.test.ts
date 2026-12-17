// Phase 3, offline: the server over a store in memory with v1's fixture items, and SpaceCraft's patch built against a
// stand-in for its release file. Writes need the token; only localhost pages may read; a consumer waiting on the feed
// hears an item publish at once; the patch puts the new unit in SpaceCraft's catalogue, drawn and priced as v2 prices it.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import vm from 'node:vm';
import { after, before, test } from 'node:test';
import { MARKET_RATES, type VersionFull } from '@v2/geometry';
import { configure, type ItemRef, type Vocab } from '@v2/engine';
import { Store, seedFromCard, type StoredItem } from '@v2/store';
import { createServer } from '../src/server.ts';

const fx = JSON.parse(fs.readFileSync(new URL('../../engine/fixtures/v1-items.json', import.meta.url), 'utf8')) as { items: Record<string, ItemRef>; vocab: Vocab };
const items = Object.values(fx.items).map((it) => ({ ...it, sku_id: (it.version as VersionFull).sku_id, version_id: (it.version as VersionFull).id, live: true }));
const B2S = items.find((x) => x.code === 'B2S')!;
const TOKEN = 'test-token';
// a stand-in for SpaceCraft's release file: B2S on the canvas, as the export sends its placement
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'v2-sc-'));
const scFile = path.join(dir, 'hl_catalogue.js');
fs.writeFileSync(scFile, `window.HL_CATALOGUE = ${JSON.stringify({ release: { id: 58, at: '2026-11-02' }, items: [{ id: 'hl_b2s_800', aliases: ['B2S-800'], sku_id: B2S.sku_id, code: 'B2S', room: 'Kitchen', group: 'Base units', role: 'base2s', mount_mm: 0, price: 1 }], finish_library: [] })};`);
process.env.SC_CATALOGUE = scFile;

let store: Store, app: ReturnType<typeof createServer>, url = '';
const post = (p: string, body: unknown, token = TOKEN) => fetch(url + p, { method: 'POST', headers: { 'content-type': 'application/json', authorization: `Bearer ${token}` }, body: JSON.stringify(body) });

before(async () => {
  store = await Store.open();
  assert.ok((await seedFromCard(store, { card: MARKET_RATES, vocab: fx.vocab, items, id: 'pv-market', reason: 'x', source: 'fixture' }, { by: 'test' })).published);
  const { spacecraftPostRoutes, spacecraftRoutes } = await import('../src/spacecraft.ts');
  app = createServer({ store, token: TOKEN, routes: await spacecraftRoutes(store), postRoutes: spacecraftPostRoutes(store) });
  url = `http://127.0.0.1:${await app.listen()}`;
});
after(async () => { await app.close(); await store.close(); fs.rmSync(dir, { recursive: true, force: true }); });

test('reads are open to this Mac\'s pages, writes need the token', async () => {
  const h = await fetch(url + '/health', { headers: { origin: 'http://localhost:5199' } });
  assert.equal(h.status, 200);
  assert.equal(h.headers.get('access-control-allow-origin'), 'http://localhost:5199');
  assert.equal((await fetch(url + '/health', { headers: { origin: 'https://example.com' } })).headers.get('access-control-allow-origin'), null);
  assert.equal((await post('/api/items', { by: 'x' }, 'wrong')).status, 401);
  assert.equal((await post('/api/items', {})).status, 400, 'say who');
});

test('a new module through the API: the waiting feed hears it at once, and SpaceCraft\'s patch carries it', async () => {
  const v = structuredClone(B2S.version) as VersionFull;
  v.sku_id = 'sku-B2SX'; v.id = 'ver-B2SX';
  (v.geometry as { module: { code: string } }).module.code = 'B2SX';
  const item = { sku_id: v.sku_id, version_id: v.id, code: 'B2SX', name: 'Base 2 shutter, test family', category_code: B2S.category_code, version: v };
  const p = await (await post('/api/items', { by: 'a person', item, from: 'B2S', reason: 'a new family' })).json() as { proposal: number };
  const c = await (await post(`/api/proposals/${p.proposal}/check`, { by: 'a person' })).json() as { ok: boolean; stops: string[] };
  assert.ok(c.ok, c.stops?.join('; '));
  // a new module is checked in by the core design team first (PD, 7 Nov 2026)
  assert.equal((await post(`/api/proposals/${p.proposal}/checkin`, { by: 'core design (test)' })).status, 200);
  await post(`/api/proposals/${p.proposal}/approve`, { by: 'a person' });

  // a consumer is already waiting on the feed when the item is published
  const t0 = performance.now();
  const waiting = fetch(`${url}/feed?after=1&wait=20&consumer=spacecraft`).then((r) => r.json()) as Promise<{ events: { kind: string; payload: { code: string } }[]; cursor: number }>;
  await new Promise((r) => setTimeout(r, 100));
  const pub = await post(`/api/proposals/${p.proposal}/publish`, { by: 'a person' });
  assert.equal(pub.status, 200);
  const heard = await waiting;
  assert.ok(performance.now() - t0 < 5000, 'heard well inside the wait');
  assert.deepEqual(heard.events.map((e) => [e.kind, e.payload.code]), [['item.published', 'B2SX']]);
  assert.equal((await (await fetch(url + '/health')).json() as { consumers: { consumer: string }[] }).consumers[0].consumer, 'spacecraft');

  // SpaceCraft's patch: run as the page runs it, after its release file
  const js = await (await fetch(url + '/spacecraft/patch.js')).text();
  const win: Record<string, unknown> = { SC_V2: url };
  vm.runInNewContext(fs.readFileSync(scFile, 'utf8'), { window: win });
  const doc = { readyState: 'loading', getElementById: () => null };
  vm.runInNewContext(js, { window: Object.assign(win, { addEventListener: () => {} }), document: doc, fetch: () => new Promise(() => {}), setTimeout, console });
  const cat = win.HL_CATALOGUE as { items: Record<string, unknown>[]; v2: { version: string; cursor: number } };
  const e = cat.items.find((x) => x.code === 'B2SX')!;
  assert.ok(e, 'the new unit is in the catalogue');
  assert.equal(e.id, 'hl_b2sx');
  assert.deepEqual([e.room, e.group, e.role], ['Kitchen', 'Base units', 'base2s'], 'placed as the unit it was made from');
  const price = (await configure({ ...item, version: v }, {}, { version: await store.version('pv-market'), card: await store.cardShape(), vocab: fx.vocab })).boq.price;
  assert.equal(e.price, price, 'priced as v2 prices it');
  assert.ok(String(e.icon).startsWith('<svg'));
  assert.ok(Buffer.from(String(e.glb), 'base64').subarray(0, 4).toString() === 'glTF', 'its model, a GLB');
  assert.ok((e.sizes as { at: [number, number][] }).at.length >= 2, 'its price across its widths');
  assert.ok(Object.keys((e.finishes as { cost: Record<string, number> }).cost).length > 1, 'its price in other finishes');
  assert.equal(cat.items.length, 2, 'B2S stays as the release sent it');
  assert.equal(cat.v2.cursor, heard.cursor);
});

test('a new family made from no unit on the canvas takes the place of the canvas unit most like it, offered, not first-designed', async () => {
  // a family from the dump: B2S's module under its own code, made from nothing on the canvas
  const v = structuredClone(B2S.version) as VersionFull;
  v.sku_id = 'sku-B2SN'; v.id = 'ver-B2SN';
  (v.geometry as { module: { code: string } }).module.code = 'B2SN';
  const item = { sku_id: v.sku_id, version_id: v.id, code: 'B2SN', name: 'Base 2 shutter, a family from the dump', category_code: B2S.category_code, version: v };
  const p = await (await post('/api/items', { by: 'Nucleus ingest (test)', item, reason: 'a new family from the dump' })).json() as { proposal: number };
  assert.ok(((await (await post(`/api/proposals/${p.proposal}/check`, { by: 'Nucleus ingest (test)' })).json()) as { ok: boolean }).ok);
  assert.equal((await post(`/api/proposals/${p.proposal}/checkin`, { by: 'core design (test)' })).status, 200);
  assert.equal((await post(`/api/proposals/${p.proposal}/approve`, { by: 'a person' })).status, 200);
  assert.equal((await post(`/api/proposals/${p.proposal}/publish`, { by: 'a person' })).status, 200);

  const status = await (await fetch(url + '/spacecraft/status')).json() as { not_sent: { code: string }[] };
  assert.ok(!status.not_sent.some((x) => x.code === 'B2SN'), JSON.stringify(status.not_sent));
  const js = await (await fetch(url + '/spacecraft/patch.js')).text();
  const win: Record<string, unknown> = { SC_V2: url };
  vm.runInNewContext(fs.readFileSync(scFile, 'utf8'), { window: win });
  const loaded: (() => void)[] = [];
  const doc = { readyState: 'loading', getElementById: () => null, addEventListener: (k: string, f: () => void) => { if (k === 'DOMContentLoaded') loaded.push(f); } };
  vm.runInNewContext(js, { window: Object.assign(win, { addEventListener: () => {} }), document: doc, fetch: () => new Promise(() => {}), setTimeout, console });
  const cat = win.HL_CATALOGUE as { items: Record<string, unknown>[] };
  const e = cat.items.find((x) => x.code === 'B2SN')!;
  assert.ok(e, 'the new family is in the catalogue');
  assert.deepEqual([e.room, e.group, e.role], ['Kitchen', 'Base units', 'base2s'], 'in the place of the canvas unit most like it');
  assert.deepEqual((e.place as { rule: string; like: string }).like, 'B2S');
  assert.match(String(e.role_from), /the canvas unit most like it, B2S \(sc\.place\.nearest\)/);
  // its model comes when it is placed, not with every load
  assert.equal(e.glb, '');
  const m = await fetch(url + String(e.glb_path));
  assert.equal(m.headers.get('content-type'), 'model/gltf-binary');
  assert.equal(Buffer.from(await m.arrayBuffer()).subarray(0, 4).toString(), 'glTF');
  // B2S is live and open in V2, so a fresh design keeps taking it: the new family is the designer's to add
  // (offer_only: SpaceCraft's js/hl_catalogue.js leaves it out of its role lists)
  assert.equal(e.offer_only, true);
  assert.equal(e.takes_place_of, undefined);
  assert.equal((win.SCV2 as { placed: number }).placed, 1);
});

test('followed fully (PD, 7 Nov 2026): a canvas unit V2 closed or does not hold goes in no fresh design, and the family most like it takes its place', async () => {
  const { followV2 } = await import('../src/spacecraft.ts');   // here, after the test points SpaceCraft's release at its fixture
  const sc = { release: { id: 1, at: '' }, items: [
    { id: 'hl_hw_2s', sku_id: 'sku-hw2s', code: 'HW-2S', role: 'wardrobe2Low', group: 'Wardrobe' },
    { id: 'hl_sr', sku_id: 'sku-sr', code: 'SR2FD1TD', role: 'shoeRack', group: 'Foyer' },
    { id: 'hl_b2s', sku_id: 'sku-b2s', code: 'B2S', role: 'kBase', group: 'Base' },
    { id: 'hl_pre', sku_id: 'sku-pre', code: 'PRE-X', role: 'preset', group: 'Preset' },
  ] };
  const item = (sku: string, closed?: { why: string }) => ({ sku_id: sku, version: { closed } }) as unknown as StoredItem;
  const live = new Map([['sku-hw2s', item('sku-hw2s', { why: 'Nucleus ended it' })], ['sku-b2s', item('sku-b2s')]]);
  const placed = (code: string, like: string, role: string, score: number) => ({ id: `hl_${code}`, sku_id: `sku-${code}`, code, name: code, role, place: { rule: 'sc.place.nearest', like, score } });
  const entries = [placed('HW-2S-S', 'HW-2S', 'wardrobe2Low', 7), placed('HWF-S-2S-S', 'HW-2S', 'wardrobe2Low', 7), placed('B1S-REGULAR', 'B2S', 'kBase', 4.5)] as Record<string, unknown>[];
  const gone = followV2(sc as never, [...live.values()], live, entries as never);
  assert.deepEqual(gone.map((g) => [g.code, g.to?.code ?? null]), [['HW-2S', 'HW-2S-S'], ['SR2FD1TD', null]], 'the closed wardrobe to its like, the shoe rack V2 holds nothing like out, the preset kept');
  assert.match(gone[0].why, /closed to new designs in SKU Creator V2: Nucleus ended it/);
  assert.equal(gone[1].why, 'not in SKU Creator V2');
  assert.deepEqual(entries.map((x) => [x.code, x.takes_place_of ?? null, x.offer_only ?? false]), [['HW-2S-S', ['HW-2S'], false], ['HWF-S-2S-S', null, true], ['B1S-REGULAR', null, true]]);
});

test('a place of its own (sc.place.own, PD 15 Nov 2026): a unit no canvas unit is like takes the room, group and role its purpose says; a part or a showroom stand does not', async () => {
  const { ownPlace } = await import('../src/spacecraft.ts');
  const mod = (code: string, name: string, cat: string, cls: string, flags: Record<string, boolean> = {}) => ({ sku_id: `sku-${code}`, code, name, category_code: cat,
    version: { parameters: [{ key: 'width_mm', default_value: 600 }], geometry: { module: { module_class: cls, flags, fronts: [] } } } }) as unknown as StoredItem;
  const wall = { kind: 'wall', sib: { room: 'Kitchen', group: 'Wall', mount_mm: 1400 } }, loft = { kind: 'loft', sib: { room: 'Kitchen', group: 'Loft', mount_mm: 2000 } };
  const units = [wall, loft] as never;
  const at = (it: StoredItem) => { const p = ownPlace(it, units); return p && [p.sib.room, p.sib.group, p.sib.role, p.sib.mount_mm]; };
  assert.deepEqual(at(mod('B1DR1GT', 'Base Cabinet 1 drawer 1 Grain Trolley', 'kitchen.floor-standing-handles-kitchen', 'Kitchen Base Modules')), ['Kitchen', 'Base', 'kTrolleyBase', 0]);
  assert.deepEqual(at(mod('T1DR1SBOBM', 'Tall Unit Built In Oven And Microwave', 'kitchen.floor-standing-handles-kitchen', 'Kitchen Tall Modules', { tall: true })), ['Kitchen', 'Tall', 'kMicroOvenTall', 0]);
  assert.deepEqual(at(mod('ALICE-TS2DR', 'Alice-Toy Storage With Two Drawers-IN', 'miscellaneous-hardware.hl-beds', 'HL Junior')), ['Bedroom', 'Kids', 'kidsToyBase', 0]);
  assert.deepEqual(at(mod('BAR-GP-W2S', 'Bar G Profile Wall 2 Shutter', 'storage-other-modules', 'Other Gprofile Wall Module', { wall: true })), ['Living', 'Bar', 'barWall', 1400]);
  assert.equal(ownPlace(mod('KBSF', 'Kitchen Base Side Filler', 'kitchen.floor-standing-handles-kitchen', 'Kitchen Base Module'), units), null, 'a filler follows its line');
  assert.equal(ownPlace(mod('H-DP-L', 'Hardware Display Panel Left', 'storage-other-modules', 'Hardware Display Panels'), units), null, 'a showroom stand is not for a home');
});

test("SpaceCraft sends a design for its profit (PD, 7 Nov 2026): any page on this Mac may, and what comes back carries no cost", async () => {
  const r = await fetch(url + '/spacecraft/profit', { method: 'POST', headers: { 'content-type': 'application/json', origin: 'http://localhost:5199' },
    body: JSON.stringify({ id: 'tmp-test-design', name: 'A test design', lines: [{ sku_id: B2S.sku_id, room: 'Kitchen', list: 50000, discount: 0.2 }, { name: 'painting', list: 20000, discount: 0.1, hds: 'Painting' }], design_fee: { list: 7000, discount: 0 } }) });
  assert.equal(r.status, 200);
  assert.equal(r.headers.get('access-control-allow-origin'), 'http://localhost:5199');
  const j = await r.json() as Record<string, unknown>;
  assert.deepEqual(Object.keys(j).sort(), ['costed', 'lines', 'price_version', 'project']);
  assert.equal(j.project, 'tmp-test-design');
  assert.equal(j.costed, 3);
  assert.ok(!/cost"|margin|revenue/.test(JSON.stringify(j).replace('"costed"', '')), 'no cost, margin or revenue');
  // the profit itself is behind the role that sees costs: with the token (a script) it is there
  const g = await (await fetch(url + '/api/projects', { headers: { authorization: `Bearer ${TOKEN}` } })).json() as { rows: { id: string; totals: { margin: number } }[]; aggregate: { projects: number } };
  assert.equal(g.rows[0].id, 'tmp-test-design');
  assert.ok(g.rows[0].totals.margin > 0);
  assert.equal(g.aggregate.projects, 1);
  assert.equal((await fetch(url + '/api/projects')).status, 401, 'not to a page that has not signed in');
});

test('hardened (7 Nov 2026): another name for this Mac, a write from another site, and compressed answers', async () => {
  const http = await import('node:http');
  // DNS rebinding: a page on another site whose name points at 127.0.0.1 is refused by name
  const status = await new Promise<number>((ok) => http.get(url + '/health', { headers: { host: 'evil.example:4192' } }, (r) => { r.resume(); ok(r.statusCode!); }));
  assert.equal(status, 421);
  // a write from a page of another site, with no preflight (a plain-text POST), is refused before it is read
  const x = await fetch(url + '/spacecraft/profit', { method: 'POST', headers: { 'content-type': 'text/plain', origin: 'https://evil.example' }, body: JSON.stringify({ id: 'tmp-evil', lines: [] }) });
  assert.equal(x.status, 403);
  assert.equal((await post('/api/items', { by: 'x' }, 'Bearer-but-not-the-token')).status, 401);
  // compressed where the page takes it
  const r = await fetch(url + '/api/items', { headers: { authorization: `Bearer ${TOKEN}`, 'accept-encoding': 'br' } });
  assert.equal(r.headers.get('content-encoding'), 'br');
  assert.ok(((await r.json()) as { rows: unknown[] }).rows.length > 0);
  assert.match(r.headers.get('vary') ?? '', /accept-encoding/);
});

test('a quiet wait on the feed leaves no listener behind (7 Nov 2026)', async () => {
  const before = app.news.listenerCount('event');
  await Promise.all([1, 2, 3].map(() => fetch(`${url}/feed?after=999999&wait=1`).then((r) => r.json())));
  assert.equal(app.news.listenerCount('event'), before);
});
