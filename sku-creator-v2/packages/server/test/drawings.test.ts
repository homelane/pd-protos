// Drawings (PD, 7 Nov 2026), offline: a live item at a Configurator setting drawn for designers and the factory. The
// views (plan, front and side elevations, a section) and the 3D with every hole come from V2's model; a module priced by
// Nucleus's bill is cut as that bill cuts it (its cut list and bill of materials the bill's own panels and parts, to the
// same quantities); the files carry their names; a viewer gets the views, never the factory's parts.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import { after, before, test } from 'node:test';
import { MARKET_RATES, buildGeometry, drilling, sectionSvg, withHoles, type VersionFull } from '@v2/geometry';
import type { ItemRef, NucleusPricing, Vocab } from '@v2/engine';
import { layerRows } from '@v2/nucleus';

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'v2-drw-'));
process.env.V2_INBOX = tmp;
process.env.V2_SPEND = path.join(tmp, 'spend.jsonl');
const { Store, seedFromCard, seedMasters } = await import('@v2/store');
const { createServer } = await import('../src/server.ts');

const fx = JSON.parse(fs.readFileSync(new URL('../../engine/fixtures/v1-items.json', import.meta.url), 'utf8')) as { items: Record<string, ItemRef>; vocab: Vocab };
const items = Object.values(fx.items).map((it) => ({ ...it, sku_id: (it.version as VersionFull).sku_id, version_id: (it.version as VersionFull).id, live: true }));
let store: Awaited<ReturnType<typeof Store.open>>, app: ReturnType<typeof createServer>, url = '';
type Res = { status: number; body: Record<string, any> & { error?: string } };
const SCREENS = { cookie: `v2s=${crypto.createHash('sha256').update('t:screens').digest('hex')}` };
const call = async (p: string, body?: unknown, o: { by?: string; cookie?: string } = {}): Promise<Res & { setCookie: string | null }> => {
  const r = await fetch(url + p, {
    method: body === undefined ? 'GET' : 'POST',
    headers: { 'content-type': 'application/json', ...(o.cookie ? { cookie: [SCREENS.cookie, o.cookie].join('; ') } : { authorization: 'Bearer t' }) },
    body: body === undefined ? undefined : JSON.stringify({ by: o.by ?? 'Drawings (test)', ...(body as object) }),
  });
  return { status: r.status, body: await r.json() as Res['body'], setCookie: r.headers.get('set-cookie') };
};
const conf = (sku: string, q: Record<string, string> = {}) => call(`/api/items/${sku}/configure?${new URLSearchParams(q)}`);

before(async () => {
  store = await Store.open();
  await seedFromCard(store, { card: MARKET_RATES, vocab: fx.vocab, items, id: 'pv-market', reason: 'x', source: 'fixture' }, { by: 'test' });
  await seedMasters(store, fx.vocab.shades.map((m) => ({ kind: 'shade' as const, code: m.code, data: { name: m.name, finish_code: m.finish_code }, state: 'live' as const, source: 'fixture' }))
    .concat(fx.vocab.finishes.map((m) => ({ kind: 'finish' as const, code: m.code, data: { name: m.name }, state: 'live' as const, source: 'fixture' })) as never[]), { by: 'test' });
  app = createServer({ store, token: 't' });
  url = `http://127.0.0.1:${await app.listen()}`;
});
after(async () => { await app.close(); await store.close(); fs.rmSync(tmp, { recursive: true, force: true }); });

// B2S (Nucleus 10005) under Floor Standing: one laminate shade Nucleus makes, a bar handle, no knob
const nx: NucleusPricing = {
  city: 'Bengaluru', source: 'Nucleus test', markups: { '10005|10011': 3.6, '10005|10031': 3.4 }, products: { 10011: { name: 'Floor Standing', legs: [{ id: 10001, height: 100 }] }, 10031: { name: 'Floor Standing Utility Unit' } }, aliases: {}, gone: {}, accessories: {}, gst_on_top: false,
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

const raw = (p: string, o: { cookie?: string } = {}) => fetch(url + p, { headers: o.cookie ? { cookie: [SCREENS.cookie, o.cookie].join('; ') } : { authorization: 'Bearer t' } });
const drw = (q: Record<string, string> = {}, o: { cookie?: string } = {}) => call(`/api/items/${sku}/drawings?${new URLSearchParams(q)}`, undefined, o);

test('drawings: the views and every hole from the model, the cut list and bill of materials from Nucleus\'s bill', async () => {
  sku = (await store.live()).find((l) => l.code === 'B2S')!.sku_id;
  assert.equal((await call('/api/costs/bulk', { rows: RATES, reason: 'drawings test' })).status, 200);
  assert.equal((await call('/api/policy/bulk', { layer: 'nucleus', rows: layerRows(nx), replace: true, reason: 'drawings test' })).status, 200);
  const set = await call('/api/sets', { kind: 'bulk', spec: { skus: [sku], edit: {}, edits: { [sku]: { module: { panels: PANELS, kit: KIT, product: 10011, build_rows: false } } }, title: 'Drawings test' }, reason: 'test' });
  assert.equal(set.status, 201, set.body.error);
  for (const [step, by] of [['check', undefined], ['approve', 'Test approver'], ['publish', 'Test approver']] as const) assert.equal((await call(`/api/sets/${set.body.set}/${step}`, {}, { by })).status, 200, step);

  const d = (await drw()).body;
  assert.equal(d.on, 'new', JSON.stringify(d).slice(0, 300));
  assert.equal(d.basis, 'nucleus');
  assert.ok(d.model && d.factory);
  for (const k of ['plan', 'front', 'side', 'section']) assert.match(d.views[k], /^<svg /, k);
  assert.match(d.views.section, /<pattern id="hatch-/, 'a section hatches what it cuts');
  assert.match(d.views.front, />A<\/text>/, 'the front elevation marks the section A-A');
  assert.match(d.views.side, /seen from the right/);
  // every hole, panel by panel, each with its drill sheet
  assert.ok(d.drilling.holes > 0 && d.drilling.sheets.length === d.drilling.panels);
  assert.equal(d.drilling.sheets.reduce((n: number, s: { holes: number }) => n + s.holes, 0), d.drilling.holes);
  assert.ok(d.drilling.sheets.every((s: { svg: string }) => /^<svg /.test(s.svg)));
  // Nucleus's own panels at this size, each priced: its board, its thickness from the row
  assert.equal(d.cut_list.source, 'nucleus');
  // at the item's own sizes, by the rows' formulas: a side is T x H x D, the bottom W-(2*T) x T x D
  const own = Object.fromEntries((await call(`/api/items/${sku}/configure`)).body.options.sizes.map((x: { key: string; value: number }) => [x.key, x.value]));
  const desc = (...xs: number[]) => xs.map(Math.round).sort((a, b) => b - a);
  const side = d.cut_list.panels.find((p: { name: string }) => p.name === 'Side Panel Left');
  assert.deepEqual([side.length, side.width, side.thickness], [...desc(own.height_mm, own.depth_mm), 18]);
  const bottom = d.cut_list.panels.find((p: { name: string }) => p.name === 'Bottom Panel');
  assert.deepEqual([bottom.length, bottom.width], desc(own.width_mm - 36, own.depth_mm));
  assert.equal(d.cut_list.panels.find((p: { name: string }) => p.name === 'Back Panel').band, 'none', 'a thin back is not banded');
  // the bill of materials has every bill line's quantity, each material once
  const price = (await call(`/api/items/${sku}/price?on=new`)).body;
  const sum = (key: string) => +price.lines.filter((l: { key: string }) => l.key === key).reduce((a: number, l: { qty: number }) => a + l.qty, 0).toFixed(2);
  const bom = d.bom.lines as { kind: string; description: string; qty: number; nucleus: string | null; on: string[] }[];
  for (const key of ['nx.board.prelam-bwr-ply.18', 'nx.board.prelam-bwr-ply.9', 'nx.hardware.hettich-79659']) {
    const line = bom.find((l) => l.description.startsWith(key));
    assert.ok(line, key);
    assert.ok(Math.abs(line!.qty - sum(key)) < 0.02, `${key}: ${line!.qty} against the bill's ${sum(key)}`);
  }
  assert.ok(Math.abs(bom.filter((l) => l.kind === 'edge band').reduce((a, l) => a + l.qty, 0) - sum('nx.edge-band.1x22')) < 0.02, 'edge band by the metre, as the bill');
  assert.equal(bom.find((l) => l.description.startsWith('nx.hardware.hettich-79659'))!.on[0], 'its kit');
  // the drawing against the bill, panel by panel
  assert.equal(d.agree.of, d.cut_list.panels.length);
  assert.equal(d.agree.same + d.agree.differs.length + d.agree.not_drawn.length, d.agree.of);
  // drawn at Nucleus's thicknesses (PD, 7 Nov 2026): its fronts at their 16 mm core, as the bill cuts them
  const fronts = d.cut_list.panels.filter((p: { group: string }) => p.group === 'front');
  assert.ok(fronts.length > 0 && fronts.every((p: { thickness: number }) => p.thickness === 16));
  assert.ok(fronts.every((p: { name: string }) => !d.agree.differs.some((x: { part: string }) => x.part === p.name) && !d.agree.not_drawn.includes(p.name)), JSON.stringify(d.agree));
  const glb = (await raw(`/api/items/${sku}/model.json?on=new`).then((r) => r.json())) as { size_mm: { d: number } };
  const plain = (await raw(`/api/items/${sku}/model.json?on=latest`).then((r) => r.json())) as { size_mm: { d: number } };
  assert.equal(plain.size_mm.d - glb.size_mm.d, 2, 'the 3D too: 2 mm shallower with 16 mm fronts');
});

test('drawings follow the setting, and the files carry their names', async () => {
  const w = (await drw({ params: JSON.stringify({ width_mm: 600 }) })).body;
  assert.equal(w.size.w, 600);
  const bottom = w.cut_list.panels.find((p: { name: string }) => p.name === 'Bottom Panel');
  assert.ok([bottom.length, bottom.width].includes(564), 'W-(2*T) at 600 wide');
  const q = `params=${encodeURIComponent(JSON.stringify({ width_mm: 600 }))}`;
  for (const [f, type, has] of [['cutlist.csv', 'text/csv', 'Side Panel Left'], ['bom.csv', 'text/csv', 'SAP material'], ['panels.dxf', 'application/dxf', 'SECTION'], ['homag.zip', 'application/zip', 'README.txt'], ['biesse.zip', 'application/zip', 'README.txt'], ['pack.html', 'text/html', 'Section A-A']] as const) {
    const r = await raw(`/api/items/${sku}/drawings/${f}?${q}`);
    assert.equal(r.status, 200, f);
    assert.ok(r.headers.get('content-type')!.startsWith(type), f);
    if (f !== 'pack.html') assert.match(r.headers.get('content-disposition') ?? '', new RegExp(`attachment; filename="B2S-600x.*-${f.replace('.', '\\.')}"`), f);
    assert.ok((await r.text()).includes(has), f);
  }
  const holes = await raw(`/api/items/${sku}/drawings.glb?${q}`), plain = await raw(`/api/items/${sku}/drawings.glb?${q}&holes=0`);
  assert.equal(holes.headers.get('content-type'), 'model/gltf-binary');
  const [a, b] = [Buffer.from(await holes.arrayBuffer()), Buffer.from(await plain.arrayBuffer())];
  assert.equal(a.subarray(0, 4).toString(), 'glTF');
  assert.ok(a.length > b.length, 'the holes are in the model');
});

test('the holes in 3D are the drilling\'s, each going into its board; a section shows what is inside', () => {
  const it = items.find((x) => x.code === 'B2S')!;
  const ir = buildGeometry(it.version as VersionFull)!;
  const d = drilling(ir);
  const h = withHoles(ir, d);
  const holes = h.parts.filter((p) => p.id.startsWith('hole-'));
  assert.equal(holes.length, d.panels.reduce((n, p) => n + p.ops.length, 0));
  assert.ok(h.parts.filter((p) => p.cut).every((p) => (p.opacity ?? 1) < 1 || p.finish === 'glass'), 'the boards are see-through');
  // a hole from face A of a side panel goes the - way along its thickness, inside the board
  const p = d.panels.find((x) => x.ops.some((o) => o.side === 'A'))!, o = p.ops.find((x) => x.side === 'A')!;
  const hole = holes[d.panels.slice(0, d.panels.indexOf(p)).reduce((n, x) => n + x.ops.length, 0) + p.ops.indexOf(o)];
  assert.equal(hole.axis, 'xyz'[p.axes!.t]);
  assert.equal(hole.at[p.axes!.t], o.at[p.axes!.t] - o.depth / 2);
  // what lies behind the fronts (hidden in an elevation) is drawn in the section
  const hidden = ir.parts.filter((x) => x.hidden).length;
  if (hidden) assert.ok((sectionSvg(ir, { colorFor: () => '#ccc' }).match(/<rect /g) ?? []).length > ir.parts.filter((x) => !x.hidden && !x.context).length);
});

test('a viewer gets the views, never the drill sheets, the cut list, the bill of materials or the files', async () => {
  const pd = (await call('/api/session', { id: 'pd' }, { cookie: 'x=1' })).setCookie!.split(';')[0];
  assert.equal((await call('/api/admin/people', { name: 'Vee (test)', role: 'viewer' }, { cookie: pd })).status, 200);
  const vee = (await call('/api/session', { id: 'vee-test' }, { cookie: 'x=1' })).setCookie!.split(';')[0];
  const d = await drw({}, { cookie: vee });
  assert.equal(d.status, 200, d.body.error);
  assert.equal(d.body.factory, false);
  assert.match(d.body.views.front, /^<svg /);
  assert.equal(d.body.drilling.sheets, null);
  assert.equal(d.body.cut_list.panels, undefined);
  assert.equal(d.body.bom.lines, undefined);
  for (const f of ['cutlist.csv', 'bom.csv', 'panels.dxf', 'homag.zip', 'biesse.zip', 'pack.html']) assert.equal((await raw(`/api/items/${sku}/drawings/${f}`, { cookie: vee })).status, 403, f);
  assert.equal((await raw(`/api/items/${sku}/drawings.glb`, { cookie: vee })).status, 200, 'the 3D is a view');
});
