// The Configurator (PD, 7 Nov 2026), offline: a live item at a setting, every option V2 holds for it, priced as the
// item's own price is, and why where Nucleus's dump doesn't allow or can't price an option; a setting it isn't made at
// has no price; a viewer gets the options and the price, never a cost, a rate or a markup.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import { after, before, test } from 'node:test';
import { MARKET_RATES, type VersionFull } from '@v2/geometry';
import type { ItemRef, NucleusPricing, Vocab } from '@v2/engine';
import { layerRows } from '@v2/nucleus';

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'v2-conf-'));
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
    body: body === undefined ? undefined : JSON.stringify({ by: o.by ?? 'Configurator (test)', ...(body as object) }),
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

test('the configurator prices an item as its own price does, and lists every option with why where the dump says no', async () => {
  sku = (await store.live()).find((l) => l.code === 'B2S')!.sku_id;
  // Latest only: V2's own price, every option, no Nucleus product to place it as
  const plain = (await conf(sku)).body;
  assert.equal(plain.on, 'latest', JSON.stringify(plain).slice(0, 300));
  assert.equal(plain.price.price, (await call(`/api/items/${sku}/price`)).body.price);
  assert.ok(plain.options.sizes.some((s: { key: string }) => s.key === 'width_mm'));
  assert.deepEqual(plain.options.products, []);
  // Nucleus's layer and rates into New, the module's rows, kit and product published
  const c = await call('/api/costs/bulk', { rows: RATES, reason: 'configurator test' });
  assert.equal(c.status, 200, c.body.error);
  assert.equal((await call('/api/policy/bulk', { layer: 'nucleus', rows: layerRows(nx), replace: true, reason: 'configurator test' })).status, 200);
  const set = await call('/api/sets', { kind: 'bulk', spec: { skus: [sku], edit: {}, edits: { [sku]: { module: { panels: PANELS, kit: KIT, product: 10011, build_rows: false } } }, title: 'Configurator test' }, reason: 'test' });
  assert.equal(set.status, 201, set.body.error);
  for (const [step, by] of [['check', undefined], ['approve', 'Test approver'], ['publish', 'Test approver']] as const) {
    const x = await call(`/api/sets/${set.body.set}/${step}`, {}, { by });
    assert.equal(x.status, 200, `${step}: ${x.body.error ?? ''}`);
  }
  // only New holds Nucleus's layer: the configurator prices on it unless Latest is asked for
  const d = (await conf(sku)).body;
  assert.equal(d.on, 'new');
  assert.equal(d.price.basis, 'nucleus');
  assert.equal(d.price.price, (await call(`/api/items/${sku}/price?on=new`)).body.price, 'the same price as the item panel on New');
  assert.equal((await conf(sku, { on: 'latest' })).body.price.basis, 'made');
  assert.deepEqual(d.blocked, []);
  // the products Nucleus gives it a markup under, its own first
  assert.deepEqual(d.options.products.map((p: { id: number; own: boolean }) => [p.id, p.own]), [[10011, true], [10031, false]]);
  // a knob Nucleus has no handle for: why, by its rule
  const handle = d.options.choices.find((x: { key: string }) => x.key === 'handle');
  assert.match(handle.options.find((o: { value: string }) => o.value === 'knob').why, /no Nucleus handle for a knob yet \(nx\.price\.handle\)/);
  assert.equal(handle.options.find((o: { value: string }) => o.value === 'bar').why, null);
  // the front: the shade Nucleus makes is priced; one it doesn't make has the rule's why
  const front = d.options.slots.find((s: { key: string }) => s.key === 'shutter');
  const shades = front.finishes.flatMap((f: { shades: { code: string; why: string | null }[] }) => f.shades);
  assert.equal(shades.find((x: { code: string }) => x.code === 'cfs-lw-su-s-7254sd')?.why, null);
  assert.ok(shades.some((x: { why: string | null }) => /no Nucleus price for/.test(x.why ?? '')), 'a shade Nucleus does not make has no price, saying why');
  assert.equal(d.options.hinge.priced, "at Nucleus's price for the same part");
});

test('a setting changes the price as the item panel prices it; one it is not made at has no price, saying why', async () => {
  const w = await conf(sku, { product: '10031', params: JSON.stringify({ width_mm: 600 }) });
  assert.deepEqual(w.body.blocked, []);
  assert.equal(w.body.price.nucleus.product_name, 'Floor Standing Utility Unit');
  assert.equal(w.body.price.price, (await call(`/api/items/${sku}/price?on=new&product=10031&params=${encodeURIComponent(JSON.stringify({ width_mm: 600 }))}`)).body.price);
  const max = w.body.options.sizes.find((s: { key: string }) => s.key === 'width_mm').max;
  const over = (await conf(sku, { params: JSON.stringify({ width_mm: max + 1, handle: 'knob' }), picks: JSON.stringify({ shutter: 'not-a-shade' }) })).body;
  assert.equal(over.price, null, 'no price for a setting it is not made at');
  assert.ok(over.blocked.some((b: string) => /^Width: .* over its most/.test(b)));
  assert.ok(over.blocked.some((b: string) => /^Handle: Knob no Nucleus handle/.test(b)));
  assert.ok(over.blocked.some((b: string) => /not-a-shade is not offered on it/.test(b)));
  // placed as a product Nucleus gives it no markup under: said once, for the whole module
  const other = (await conf(sku, { product: '10010' })).body;
  assert.ok(other.blocked.some((b: string) => /no markup under product 10010/.test(b)));
  assert.match(other.nucleus_why, /no Nucleus markup for it/);
});

test('a viewer gets the options and the price, never a cost, a rate or a markup', async () => {
  const pd = (await call('/api/session', { id: 'pd' }, { cookie: 'x=1' })).setCookie!.split(';')[0];
  assert.equal((await call('/api/admin/people', { name: 'Vee (test)', role: 'viewer' }, { cookie: pd })).status, 200);
  const vee = (await call('/api/session', { id: 'vee-test' }, { cookie: 'x=1' })).setCookie!.split(';')[0];
  const d = await call(`/api/items/${sku}/configure`, undefined, { cookie: vee });
  assert.equal(d.status, 200, d.body.error);
  assert.ok(d.body.price.price > 0 && d.body.price.lines.length > 0);
  assert.equal(d.body.price.cost, undefined); assert.equal(d.body.price.margin_pct, undefined);
  assert.ok(d.body.price.lines.every((l: Record<string, unknown>) => l.rate === undefined && l.markup === undefined && l.cost === undefined));
  assert.ok(d.body.options.products.every((p: Record<string, unknown>) => p.markup === undefined));
  assert.equal(d.body.price.nucleus.markup, undefined);
});

test("a size's steps tried on the Configurator and priced on them, then kept as a change set (PD: \"a field to change the step jump\")", async () => {
  // between its own 50 mm steps: not a size it is made at
  const off = (await conf(sku, { params: JSON.stringify({ width_mm: 615 }) })).body;
  assert.equal(off.price, null);
  assert.ok(off.blocked.some((b: string) => /^Width: 615 is not on its 50 mm steps/.test(b)), off.blocked.join('; '));
  // the rule's step in New, as V2's own store holds it since 8 Nov: 5 mm
  const rp = await call('/api/rules/param', { key: 'size.step_width_mm', value: 5, source: 'test', reason: 'configurator test' });
  assert.equal(rp.status, 200, rp.body.error);
  // tried on 5 mm steps: the same size is priced; its own range and step said beside it
  const on = (await conf(sku, { params: JSON.stringify({ width_mm: 615 }), steps: JSON.stringify({ width_mm: 5 }) })).body;
  assert.deepEqual(on.blocked, []);
  assert.ok(on.price.price > 0);
  const w = on.options.sizes.find((s: { key: string }) => s.key === 'width_mm');
  assert.deepEqual([w.min, w.max, w.step, w.own.step, w.lock, w.step_why, w.rule_step, w.off_rule], [600, 900, 5, 50, null, null, 5, null]);
  assert.equal(on.options.sizes.find((s: { key: string }) => s.key === 'height_mm').own, null, 'only the size tried changes');
  // its cost and its model at the size asked, not the size its own steps would land it on (650)
  const own650 = (await conf(sku, { params: JSON.stringify({ width_mm: 650 }) })).body;
  assert.ok(on.price.cost < own650.price.cost && on.price.price < own650.price.price, `615: ${on.price.cost}/${on.price.price}; 650: ${own650.price.cost}/${own650.price.price}`);
  const model = (steps?: object) => fetch(`${url}/api/items/${sku}/model.json?params=${encodeURIComponent(JSON.stringify({ width_mm: 615 }))}${steps ? `&steps=${encodeURIComponent(JSON.stringify(steps))}` : ''}`, { headers: { authorization: 'Bearer t' } }).then((r) => r.json()) as Promise<{ size_mm: { w: number } }>;
  assert.equal((await model({ width_mm: 5 })).size_mm.w, 615, 'the model drawn at 615 on 5 mm steps');
  assert.equal((await model()).size_mm.w, 615, 'on its own 50 mm steps too: a Nucleus module is made at the size asked');
  // a step the rule doesn't hold is said; a step no size fits in is refused, saying why
  assert.match((await conf(sku, { steps: JSON.stringify({ width_mm: 7 }) })).body.options.sizes[0].off_rule, /lib\.steps wants steps of 5 mm or a multiple; 7 mm would fail its check/);
  assert.ok((await conf(sku, { steps: JSON.stringify({ width_mm: 1000 }) })).body.blocked.some((b: string) => /no 1000 mm step fits inside 600 to 900/.test(b)));
  // kept: what moves first, then one change set, checked as any other
  const pv = await call(`/api/items/${sku}/steps/preview`, { axis: 'width_mm', step: 5 });
  assert.equal(pv.status, 200, pv.body.error);
  assert.deepEqual([pv.body.items, pv.body.moved, pv.body.examples[0].from, pv.body.examples[0].to], [1, 1, '600 to 900 at 50', '600 to 900 at 5']);
  const made = await call(`/api/items/${sku}/steps`, { axis: 'width_mm', step: 5, reason: 'configurator test' });
  assert.equal(made.status, 201, made.body.error);
  const chk = await call(`/api/sets/${made.body.set}/check`, {});
  assert.equal(chk.status, 200, chk.body.error);
  assert.equal((await call(`/api/items/${sku}/steps`, { axis: 'shelf', step: 5 })).status, 400, 'only a width, a height or a depth');
  // a viewer tries steps, never keeps them
  const vee = (await call('/api/session', { id: 'vee-test' }, { cookie: 'x=1' })).setCookie!.split(';')[0];
  assert.equal((await call(`/api/items/${sku}/configure?steps=${encodeURIComponent(JSON.stringify({ width_mm: 5 }))}`, undefined, { cookie: vee })).status, 200);
  assert.equal((await call(`/api/items/${sku}/steps/preview`, { axis: 'width_mm', step: 5 }, { cookie: vee })).status, 403);
});

test("a unit whose sizes follow its doors or a fitting, or one cut to the site, keeps its own steps", async () => {
  const { stepsPlan } = await import('../src/configurator.ts');
  const unit = (code: string, name: string, w: [number, number, number]) => ({ sku_id: code, version_id: code, code, name, category_code: 'test.units', live: true,
    version: { generator_key: 'nucleus.module@1', geometry: { module: { name } }, parameters: [{ key: 'width_mm', label: 'Width', type: 'number', min_value: w[0], max_value: w[1], step: w[2], default_value: w[0] }] } }) as never;
  const plan = stepsPlan([unit('SLD', 'Sliding Wardrobe 2 Door', [1200, 2400, 600]), unit('FIL', 'Kitchen Wall Filler', [50, 150, 1]), unit('BLC', 'Blind Corner 2 Shutter', [650, 950, 300]), unit('ONE', 'Tall Unit', [600, 600, 1])], 'width_mm', 50);
  assert.deepEqual(plan.moved.map((m) => [m.code, m.to]), [['BLC', '650 to 950 at 50']]);
  assert.deepEqual(plan.stays, { 'sized by its sliding or folding doors': 1, 'cut to the site, to the millimetre': 1, 'one size': 1 });
  // over many items a step only gets finer: a unit on 5 mm steps stays under 50; one on 300 moves; one on 7 moves
  const many = stepsPlan([unit('FIVE', 'Base Cabinet', [400, 900, 5]), unit('BLC', 'Blind Corner 2 Shutter', [650, 950, 300]), unit('ODD', 'Base Cabinet', [400, 897, 7])], 'width_mm', 50, { finerStays: true });
  assert.deepEqual(many.moved.map((m) => m.code), ['BLC', 'ODD']);
  assert.deepEqual(many.stays, { 'on finer steps already (5 mm)': 1 });
  assert.deepEqual(stepsPlan([unit('FIVE', 'Base Cabinet', [400, 900, 5])], 'width_mm', 50).moved.map((m) => m.to), ['400 to 900 at 50'], 'one item, by its own choice, either way');
});

test("accessories across the live modules: who has each, and removed, replaced or added in bulk as one change set (PD: \"add them or remove them in bulk directly, by brand\")", async () => {
  const KEY = 'part:hettich-79659', HINGE = 'fitting:hinge|hettich|9281433+9281438';
  const list = (await call('/api/accessories')).body as { rows: { key: string; items: number; make: string | null; kind: string }[]; makes: { make: string }[] };
  const part = list.rows.find((r) => r.key === KEY)!;
  assert.deepEqual([part.items, part.make, part.kind], [1, 'hettich', 'part'], 'the kit part, its make and the one item with it');
  assert.equal(list.rows.find((r) => r.key === HINGE)?.items, 1, 'the hinge line too');
  assert.ok(list.makes.some((m) => m.make === 'hettich'));
  const items = (await call(`/api/accessories/items?key=${encodeURIComponent(KEY)}`)).body.items as { code: string; qty: number }[];
  assert.deepEqual(items.map((x) => [x.code, x.qty]), [['B2S', 4]]);
  // removed from every item that has it: the items found by what they have, the part named in what changes
  const rm = await call('/api/sets/preview', { kind: 'bulk', spec: { skus: [], edit: { accessories: { remove: [KEY] } }, where: { has: KEY } } });
  assert.equal(rm.status, 200, rm.body.error);
  assert.deepEqual(rm.body.items.map((x: { code: string }) => x.code), ['B2S']);
  assert.ok(rm.body.items[0].changes.some((c: string) => /^off: HETTICH - CABINET CONNECTORS VHS 32\/27/.test(c)), rm.body.items[0].changes.join('; '));
  assert.match(rm.body.title, /^remove hettich-79659/, 'by its code where no hardware master names it');
  // a drawer system added to a category's items; the same one twice is already so
  const add = await call('/api/sets/preview', { kind: 'bulk', spec: { skus: [], edit: { accessories: { add: [{ key: 'drawer:4242' }] } }, where: { category: 'kitchen' } } });
  assert.equal(add.status, 200, add.body.error);
  assert.ok(add.body.items[0].changes.some((c: string) => /^on: Drawer system 4242/.test(c)));
  // a replacement of another kind, or one V2 can't price, is refused before any item
  assert.match((await call('/api/sets/preview', { kind: 'bulk', spec: { skus: [], edit: { accessories: { replace: [{ from: KEY, to: 'drawer:4242' }] } }, where: { has: KEY } } })).body.error ?? '', /replaced by another part, not a drawer/);
  assert.match((await call('/api/sets/preview', { kind: 'bulk', spec: { skus: [], edit: { accessories: { replace: [{ from: KEY, to: 'part:nobody-1' }] } }, where: { has: KEY } } })).body.error ?? '', /no hardware part nobody-1/);
  // the hinge line by make: off every item with it, as one change set
  const made = await call('/api/sets', { kind: 'bulk', spec: { skus: [], edit: { accessories: { remove: [HINGE] } }, where: { has: [HINGE, KEY] } }, reason: 'configurator test' });
  assert.equal(made.status, 201, made.body.error);
  assert.equal(made.body.items, 1);
});
