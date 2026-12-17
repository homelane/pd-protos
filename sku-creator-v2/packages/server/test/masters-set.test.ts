// Masters from an import as one change set (Nucleus ingest N1, 6 Nov 2026), offline: new finishes, boards, hardware
// makes and parts and shades proposed together, each kind checked as it is added (a shade's finish live or in the set,
// a part's make live or in the set, no code twice, none V2 holds), approved, added in one publish and
// taken out again as one. The Nucleus crosswalk's name rules are checked here too.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { after, before, test } from 'node:test';
import { MARKET_RATES, type VersionFull } from '@v2/geometry';
import type { ItemRef, Vocab } from '@v2/engine';
import { finishOf, materialOf } from '@v2/nucleus';

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'v2-masters-'));
process.env.V2_INBOX = tmp;
process.env.V2_SPEND = path.join(tmp, 'spend.jsonl');
const { Store, master, seedFromCard, seedMasters } = await import('@v2/store');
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
    .concat(fx.vocab.finishes.map((m) => ({ kind: 'finish' as const, code: m.code, data: { name: m.name }, state: 'live' as const, source: 'fixture' })) as never[])
    .concat([{ kind: 'hardware' as const, code: 'hettich', data: { name: 'Hettich' }, state: 'live' as const, source: 'fixture' }] as never[]), { by: 'test' });
  app = createServer({ store, token: 't' });
  url = `http://127.0.0.1:${await app.listen()}`;
});
after(async () => { await app.close(); await store.close(); fs.rmSync(tmp, { recursive: true, force: true }); });

const ADD = [
  { kind: 'finish', code: 'jaali', data: { name: 'Jaali' }, why: 'nx.finish.new' },
  { kind: 'material', code: 'rubber-wood', data: { name: 'Rubber wood', family: 'board' }, why: 'nx.material.new' },
  { kind: 'hardware', code: 'tyrox', data: { name: 'Tyrox', family: 'make' }, why: 'nx.hardware.make' },
  { kind: 'hardware', code: 'tyrox-thmc00001', data: { name: 'TYROX - MINIFIX CAM', family: 'part', make: 'tyrox', model: 'THMC00001' }, why: 'nx.hardware.model' },
  { kind: 'hardware', code: 'hettich-79659', data: { name: 'HETTICH - CABINET CONNECTORS', family: 'part', make: 'hettich', model: '79659' }, why: 'nx.hardware.model' },
  { kind: 'shade', code: 'jaali-nucleus-puja', data: { name: 'Puja', finish_code: 'jaali' }, why: 'nx.shade.match' },
  { kind: 'shade', code: 'nowhere-x', data: { name: 'Lost', finish_code: 'nowhere' }, why: 'a finish V2 lacks' },
  { kind: 'hardware', code: 'acme-1', data: { name: 'Acme part', family: 'part', make: 'acme' }, why: 'a make V2 lacks' },
  { kind: 'finish', code: 'jaali', data: { name: 'Jaali again' }, why: 'twice' },
];

test("an import's masters go in as one set: each kind checked, published once, taken out as one", async () => {
  const pv = await call('/api/sets/preview', { kind: 'masters', spec: { source: 'Nucleus test', add: ADD } });
  assert.equal(pv.status, 200, pv.body.error);
  assert.match(pv.body.title, /Add 8 masters from Nucleus test \(1 finish, 1 material, 4 hardware, 2 shade\)/);
  assert.deepEqual(pv.body.skipped, [{ code: 'finish:jaali', why: 'in the set twice: the first is kept' }]);
  const made = await call('/api/sets', { kind: 'masters', spec: { source: 'Nucleus test', add: ADD }, reason: 'N1 on a test store' });
  assert.equal(made.status, 201, made.body.error);
  const id = made.body.set;
  const ck = await call(`/api/sets/${id}/check`, {});
  assert.equal(ck.status, 200, ck.body.error);
  assert.deepEqual(Object.fromEntries(ck.body.fail.map((f: { code: string; stops: string[] }) => [f.code, f.stops[0]])), {
    'shade:nowhere-x': 'nowhere is not a live finish', 'hardware:acme-1': 'acme is not a hardware make',
  });
  assert.equal(ck.body.pass, 6, "a shade of a finish added in the same set, and a part of a make added with it, pass");
  assert.equal((await call(`/api/sets/${id}/approve`, {}, 'An approver (test)')).status, 200);
  const pub = await call(`/api/sets/${id}/publish`, {}, 'An approver (test)');
  assert.equal(pub.status, 200, pub.body.error);
  assert.deepEqual([(await master(store, 'finish', 'jaali'))?.data.name, (await master(store, 'material', 'rubber-wood'))?.state, (await master(store, 'hardware', 'tyrox-thmc00001'))?.data.make, (await master(store, 'shade', 'jaali-nucleus-puja'))?.data.finish_code],
    ['Jaali', 'live', 'tyrox', 'jaali']);
  assert.equal(await master(store, 'hardware', 'acme-1'), null, 'what failed its check is left out');
  assert.ok((await store.vocab()).finishes.some((f: { code: string }) => f.code === 'jaali'), 'the vocabulary items are configured with has the new finish');
  const un = await call(`/api/changes/${pub.body.change}/undo`, {}, 'An approver (test)');
  assert.equal(un.status, 200, un.body.error);
  assert.match(un.body.note ?? JSON.stringify(un.body), /6 masters are taken out again/);
  for (const [k, c] of [['finish', 'jaali'], ['material', 'rubber-wood'], ['hardware', 'tyrox'], ['shade', 'jaali-nucleus-puja']] as const) assert.equal(await master(store, k, c), null, `${k} ${c} is gone`);
  assert.ok(await master(store, 'hardware', 'hettich'), 'what was there before stays');
});

test("the crosswalk's name rules: a Nucleus finish type or core material to V2's", () => {
  assert.deepEqual(['Laminate 08 D', 'Acrylic OSL-Glassenza', 'Membrane-HDHMR', 'PU-25', 'Prelam HGP-HDF', 'PL MFC', 'Floor To Ceiling', 'Shoji Jaali', 'HL Juniors']
    .map((n) => finishOf(n, n === 'Floor To Ceiling' ? 'Aluminium' : n.includes('Jaali') ? 'Jaali' : 'Shutter')?.code ?? null),
  ['laminate', 'acrylic', 'membrane', 'pu', 'high-gloss', 'prelam', 'aluminium-profile', 'jaali', null]);
  assert.deepEqual(['Prelam BWR Ply', 'BWP Ply-RT', 'HDHMR-OSL', 'Prelam AQS-MDF-Clr-BSL', 'HGP-HDF-18', 'PLPB-D', 'Commercial Ply FTC', 'Prelam MR Ply', 'Prelam-EW-BSL DL']
    .map((n) => { const m = materialOf(n); return m ? `${m.code}${m.prelam ? '+prelam' : ''}` : null; }),
  ['bwr-plywood+prelam', 'bwp-plywood', 'hdhmr', 'mdf+prelam', 'hdf', 'particle-board+prelam', 'commercial-plywood', 'mr-plywood+prelam', null]);
});

test("an import's rates go into New as one change, keyed apart from V2's costs, and are taken out as one", async () => {
  const rows = [
    { key: 'nx.board.hdhmr-osl.18', value: 150, unit: 'sqft', source: 'Nucleus test', label: 'HDHMR-OSL 18 mm, Nucleus base' },
    { key: 'nx.edge-band.0_8x22', value: 30, unit: 'm', source: 'Nucleus test' },
    { key: 'nx.hardware.tyrox-thmc00001', value: 3.1, unit: 'piece', source: 'Nucleus test' },
  ];
  assert.match((await call('/api/costs/bulk', { rows: [...rows, rows[0]] })).body.error ?? '', /twice/, 'a key given twice is refused whole');
  const put = await call('/api/costs/bulk', { rows, reason: 'N2 on a test store', subject: '3 Nucleus base prices' });
  assert.equal(put.status, 200, put.body.error);
  const v = put.body.version;
  assert.deepEqual([put.body.set, put.body.same], [3, 0]);
  const held = async () => (await store.db.query<{ key: string; value: number }>(`select c.key, c.value from cost_rate c join version_cost x on x.rate_id = c.id where x.version_id = $1 and c.key like 'nx.%' order by c.key`, [v])).rows;
  assert.deepEqual((await held()).map((r) => `${r.key} ${r.value}`), ['nx.board.hdhmr-osl.18 150', 'nx.edge-band.0_8x22 30', 'nx.hardware.tyrox-thmc00001 3.1']);
  assert.deepEqual((await call('/api/costs/bulk', { rows })).body.same, 3, 'the same rows again change nothing');
  const ch = (await store.changes({ action: 'cost.bulk' }));
  assert.equal(ch.length, 1, 'one change for the three rows');
  const un = await call(`/api/changes/${ch[0].id}/undo`, {}, 'An approver (test)');
  assert.equal(un.status, 200, un.body.error);
  assert.deepEqual(await held(), [], 'taken out of New as one');
});

test("a change over many items with an edit of its own on each (an import's sizes): each item's own edit, item by item", async () => {
  const live = (await store.live()).slice(0, 2);
  const items = await store.items();
  const its = live.map((l) => items.get(`${l.sku_id}|${l.version_id}`)!).filter((it) => it.version.parameters.some((p) => p.key === 'width_mm'));
  assert.ok(its.length, 'the fixture has items with a width');
  const edits = Object.fromEntries(its.map((it, n) => { const w = it.version.parameters.find((p) => p.key === 'width_mm')!; return [it.sku_id, { params: { width_mm: { min_value: w.min_value, max_value: w.max_value, step: n + 1 } } }]; }));
  const pv = await call('/api/sets/preview', { kind: 'bulk', spec: { skus: its.map((it) => it.sku_id), edit: {}, edits, title: "Nucleus's sizing (test)" } });
  assert.equal(pv.status, 200, pv.body.error);
  assert.equal(pv.body.title.startsWith("Nucleus's sizing (test)"), true);
  assert.equal(pv.body.items.length, its.length);
  const said = pv.body.items.map((i: { changes: string[] }) => i.changes.join(' '));
  assert.equal(new Set(said).size, its.length, `each item says its own change: ${said.join(' | ')}`);
});

test("a library module takes Nucleus's construction rows as an edit of its own, said in words, and only a library module", async () => {
  const items = await store.items();
  const live = (await store.live()).map((l) => items.get(`${l.sku_id}|${l.version_id}`)!);
  const lib = live.find((it) => it.version.generator_key === 'nucleus.module@1' && (it.version.geometry as { module?: unknown } | null)?.module);
  const other = live.find((it) => it.version.generator_key !== 'nucleus.module@1');
  assert.ok(lib && other, 'the fixture has a library module and another item');
  const panels = [{ name: 'Side Panel Left', type: 'Left Side', thickness: 18, w: 'T', h: 'H', d: 'D', x: '0', y: '0', z: '0' }, { name: 'Side Panel Right', type: 'Right Side', thickness: 18, w: 'T', h: 'H', d: 'D', x: 'W-T', y: '0', z: '0' }];
  const pv = await call('/api/sets/preview', { kind: 'bulk', spec: { skus: [lib!.sku_id, other!.sku_id], edit: {}, edits: { [lib!.sku_id]: { module: { panels } }, [other!.sku_id]: { module: { panels } } }, title: "Carcass from Nucleus's rows (test)" } });
  assert.equal(pv.status, 200, pv.body.error);
  assert.deepEqual(pv.body.items.map((i: { code: string; changes: string[] }) => [i.code, i.changes]), [[lib!.code, ["carcass from Nucleus's construction rows (2 panels)"]]]);
  assert.match(JSON.stringify(pv.body.skipped), new RegExp(other!.code), 'an item that is not a library module is passed over');
});

test('masters no live item uses are closed to new designs as one set, a used one is not, and the undo opens them again', async () => {
  const live = (await call('/api/masters?kind=shade')).body as unknown as { code: string; state: string; uses: number; data: { finish_code: string } }[];
  const unused = live.filter((m) => m.state === 'live' && !m.uses).slice(0, 2), used = live.find((m) => m.state === 'live' && m.uses > 0)!;
  const close = [...unused, used].map((m) => ({ kind: 'shade', code: m.code, why: 'in neither the dump nor the store (test)' }));
  const made = await call('/api/sets', { kind: 'masters', spec: { source: 'decision 19 (test)', close }, reason: 'test' });
  assert.equal(made.status, 201, made.body.error);
  assert.match(made.body.title, /Close 3 shades to new designs/);
  const ck = (await call(`/api/sets/${made.body.set}/check`, {})).body;
  assert.equal(ck.pass, 2);
  assert.match(ck.fail[0].stops[0], /retire it with its replacement instead/, 'a used shade is retired with its replacement, not closed here');
  for (const step of ['approve', 'publish']) { const x = await call(`/api/sets/${made.body.set}/${step}`, {}, 'Test approver'); assert.equal(x.status, 200, x.body.error); }
  for (const m of unused) assert.equal((await master(store, 'shade', m.code))?.state, 'closed');
  assert.equal((await master(store, 'shade', used.code))?.state, 'live');
  const v = (await store.vocab()).shades;
  assert.ok(v.find((x) => x.code === unused[0].code)?.closed, 'the vocabulary says it is closed');
  const pub = ((await call('/api/activity?action=set.publish&limit=1')).body as unknown as { id: number }[])[0];
  const un = await call(`/api/changes/${pub.id}/undo`, { reason: 'test' }, 'Test approver');
  assert.equal(un.status, 200, un.body.error);
  assert.match(un.body.note, /2 masters are live again/);
  for (const m of unused) assert.equal((await master(store, 'shade', m.code))?.state, 'live');
});
