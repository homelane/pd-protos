// Create by asking Claude, and the core design team's check-in (PD, 7 Nov 2026), offline (Claude scripted). A new module
// a person or an agent makes waits for the core design team before an approver can pass it; it is checked in, or sent
// back with a reason. Create makes a new module from the dump only: a live module's construction with another's fronts,
// inside both their sizes; anything else (a size outside the dump's, a live module at a setting, a twin) is refused,
// saying why. The conversation answers with a live module at a setting where one makes what is asked, else a draft.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import { after, before, test } from 'node:test';
import type Anthropic from '@anthropic-ai/sdk';
import { MARKET_RATES, type VersionFull } from '@v2/geometry';
import type { ItemRef, NucleusPricing, Vocab } from '@v2/engine';
import { scripted, type ModelPort } from '@v2/agents';
import { layerRows } from '@v2/nucleus';

let model: ModelPort | null = null;
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'v2-create-'));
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
    body: body === undefined ? undefined : JSON.stringify({ by: o.by ?? 'Create (test)', ...(body as object) }),
  });
  return { status: r.status, body: await r.json() as Res['body'], setCookie: r.headers.get('set-cookie') };
};
const conf = (sku: string, q: Record<string, string> = {}) => call(`/api/items/${sku}/configure?${new URLSearchParams(q)}`);

before(async () => {
  store = await Store.open();
  await seedFromCard(store, { card: MARKET_RATES, vocab: fx.vocab, items, id: 'pv-market', reason: 'x', source: 'fixture' }, { by: 'test' });
  await seedMasters(store, fx.vocab.shades.map((m) => ({ kind: 'shade' as const, code: m.code, data: { name: m.name, finish_code: m.finish_code }, state: 'live' as const, source: 'fixture' }))
    .concat(fx.vocab.finishes.map((m) => ({ kind: 'finish' as const, code: m.code, data: { name: m.name }, state: 'live' as const, source: 'fixture' })) as never[]), { by: 'test' });
  app = createServer({ store, token: 't', model: () => model });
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

const publishSet = async (spec: unknown, title: string) => {
  const set = await call('/api/sets', { kind: 'bulk', spec, reason: title });
  assert.equal(set.status, 201, set.body.error);
  for (const [step, by] of [['check', undefined], ['approve', 'Test approver'], ['publish', 'Test approver']] as const) assert.equal((await call(`/api/sets/${set.body.set}/${step}`, {}, { by })).status, 200, `${title}: ${step}`);
};
const session = async (id: string) => (await call('/api/session', { id }, { cookie: 'x=1' })).setCookie!.split(';')[0];
const DF = [
  { name: '1st Drawer Facia', type: 'DF', w: 'W-2', h: '(H/2)-2', x: '1', y: '-D', z: '(H/2)+1' },
  { name: '2nd Drawer Facia', type: 'DF', w: 'W-2', h: '(H/2)-2', x: '1', y: '-D', z: '1' },
];
const PANELS2 = [...PANELS.slice(0, 3), r('Back Panel', 'Back Panel', 9, 'W-20', 'H-20', 'T'), ...PANELS.slice(4)];
let pd = '', cee = '', dee = '', vee = '', drawers = '';

test('a new module waits for the core design team: checked in by someone else in it, then an approver passes it', async () => {
  sku = (await store.live()).find((l) => l.code === 'B2S')!.sku_id;
  assert.equal((await call('/api/costs/bulk', { rows: RATES, reason: 'create test' })).status, 200);
  assert.equal((await call('/api/policy/bulk', { layer: 'nucleus', rows: layerRows(nx), replace: true, reason: 'create test' })).status, 200);
  await publishSet({ skus: [sku], edit: {}, edits: { [sku]: { module: { panels: PANELS, kit: KIT, product: 10011, build_rows: false } } }, title: 'Create test' }, 'B2S rows');
  pd = await session('pd');
  for (const [name, role] of [['Cee (test)', 'creator'], ['Dee (test)', 'core-design'], ['Vee (test)', 'viewer']]) assert.equal((await call('/api/admin/people', { name, role }, { cookie: pd })).status, 200, name);
  [cee, dee, vee] = [await session('cee-test'), await session('dee-test'), await session('vee-test')];
  const core = ((await call('/api/admin/access', undefined, { cookie: pd })).body.roles as { key: string; caps: string[] }[]).find((x) => x.key === 'core-design');
  assert.ok(core?.caps.includes('items.checkin') && !core.caps.includes('items.approve'), 'Core design checks in, and does not approve');

  // a person drafts a new module: B2S's construction with two drawer facias
  const d = await call('/api/items/draft', { draft: { from_sku: sku, code: 'B2DR-T', name: 'Base Cabinet 2 Drawer (test)', module: { fronts: DF, front_combo: 'DF+DF' }, evidence: [{ field: 'module.fronts', source: 'test', quote: 'two drawer facias' }], reason: 'a drawer unit' } }, { cookie: cee });
  assert.equal(d.status, 201, d.body.error);
  const id = d.body.proposal as number;
  drawers = d.body.sku_id;
  const ap = (await call('/api/approvals', undefined, { cookie: pd })).body.items.find((x: { id: number }) => x.id === id);
  assert.equal(ap.checkin, 'waiting');
  assert.equal(ap.may_approve, false, 'an approver cannot pass it before its check-in');
  const no = await call(`/api/proposals/${id}/approve`, {}, { cookie: pd });
  assert.notEqual(no.status, 200);
  assert.match(no.body.error!, /waits for the core design team's check-in/);
  // the queue the core design team reads: its check, its grade, the source of every value
  const q = (await call('/api/checkin', undefined, { cookie: dee })).body;
  const row = q.items.find((x: { id: number }) => x.id === id);
  assert.equal(row.state, 'waiting');
  assert.ok(row.evidence.length > 0 && row.check);
  assert.equal(row.may_checkin, true);
  assert.equal((await call('/api/checkin', undefined, { cookie: vee })).body.items.find((x: { id: number }) => x.id === id).may_checkin, false);
  // its drawings, before it is live
  const dr = await call(`/api/items/${drawers}/drawings?version=${d.body.version_id}`, undefined, { cookie: dee });
  assert.equal(dr.status, 200, dr.body.error);
  assert.match(dr.body.views.front, /^<svg /);
  assert.ok(Array.isArray(dr.body.cut_list.panels), 'core design sees the cut list');
  // a viewer and its maker cannot check it in
  assert.equal((await call(`/api/proposals/${id}/checkin`, {}, { cookie: vee })).status, 403);
  assert.equal((await call(`/api/proposals/${id}/checkin`, {}, { cookie: cee })).status, 403);
  const ok = await call(`/api/proposals/${id}/checkin`, { reason: 'drawings and price checked' }, { cookie: dee });
  assert.equal(ok.status, 200, ok.body.error);
  assert.equal(ok.body.checked_in_by, 'Dee (test)');
  assert.equal((await call(`/api/proposals/${id}/approve`, {}, { cookie: dee })).status, 403, 'core design does not approve');
  assert.equal((await call(`/api/proposals/${id}/approve`, {}, { cookie: pd })).status, 200);
  assert.equal((await call(`/api/proposals/${id}/publish`, {}, { cookie: pd })).status, 200);
  // an edit of a live module needs no check-in
  await publishSet({ skus: [drawers], edit: {}, edits: { [drawers]: { module: { panels: PANELS2 } } }, title: 'B2DR-T rows' }, 'B2DR-T rows');
});

test('sent back with a reason: it ends there, and says why', async () => {
  const d = await call('/api/items/draft', { draft: { from_sku: sku, code: 'B1DR-T', name: 'Base Cabinet 1 Drawer (test)', module: { fronts: [DF[0]], front_combo: 'DF' }, evidence: [{ field: 'module.fronts', source: 'test' }], reason: 'one drawer' } }, { cookie: cee });
  assert.equal(d.status, 201, d.body.error);
  assert.equal((await call(`/api/proposals/${d.body.proposal}/send-back`, {}, { cookie: dee })).status, 400, 'a reason is needed');
  const back = await call(`/api/proposals/${d.body.proposal}/send-back`, { why: 'one drawer facia half the height leaves the top open' }, { cookie: dee });
  assert.equal(back.status, 200, back.body.error);
  assert.equal(back.body.state, 'refused');
  assert.match(back.body.refused_why, /^sent back by the core design team: one drawer facia/);
  const row = (await call('/api/checkin', undefined, { cookie: dee })).body.items.find((x: { id: number }) => x.id === d.body.proposal);
  assert.equal(row.state, 'sent back');
  assert.notEqual((await call(`/api/proposals/${d.body.proposal}/approve`, {}, { cookie: pd })).status, 200);
});

test('Create drafts from the dump only: a construction with another module\'s fronts, inside both their sizes', async () => {
  const spec = { from_sku: sku, fronts_from: drawers, code: 'B2S-DF-T', name: 'Base Unit with 2 Drawers (test)', sizes: { width_mm: { min: 600, max: 800, step: 50, default: 800 } }, reason: 'a 2-drawer base unit 800 wide' };
  const made = await call('/api/create/draft', { spec });
  assert.equal(made.status, 201, made.body.error);
  const v = (await call(`/api/items/${made.body.sku_id}/version?version=${made.body.version_id}`)).body.version as VersionFull;
  const mod = (v.geometry as { module: { panels: unknown[]; fronts: { type: string }[]; kit: unknown[]; front_combo: string } }).module;
  assert.deepEqual(mod.fronts.map((f) => f.type), ['DF', 'DF'], "B2DR-T's fronts");
  assert.deepEqual(mod.panels, PANELS, "B2S's construction rows");
  assert.equal(mod.front_combo, 'DF+DF');
  const w = v.parameters.find((p) => p.key === 'width_mm')!;
  assert.deepEqual([w.min_value, w.max_value, w.step, w.default_value], [600, 800, 50, 800]);
  assert.ok(made.body.evidence.some((e: { field: string; locator: string }) => e.field === 'module.fronts' && /B2DR-T/.test(e.locator)));
  assert.ok(made.body.evidence.some((e: { field: string; locator: string }) => e.field === 'param.width_mm' && /inside what the dump makes/.test(e.locator)));
  // it waits for check-in like any new module
  assert.equal((await call('/api/checkin')).body.items.find((x: { id: number }) => x.id === made.body.proposal)?.state, 'waiting');
  // refused, saying why
  const refused = async (s: Record<string, unknown>, why: RegExp) => { const x = await call('/api/create/draft', { spec: { ...spec, code: 'X-T', ...s } }); assert.equal(x.status, 400, JSON.stringify(s)); assert.match(x.body.error!, why); };
  await refused({ sizes: { width_mm: { min: 600, max: 1200 } } }, /outside what the dump makes/);
  await refused({ fronts_from: undefined }, /already live: configure it/);
  await refused({ fronts_from: sku }, /already live: configure it/);
  await refused({ sizes: { width_mm: { min: 600, max: 800, step: 30 } } }, /not on B2S's 50 mm steps/);
  await refused({ shades: { shutter: 'not-a-shade' } }, /no live shade not-a-shade/);
  await refused({ handle: 'lever' }, /no handle lever/);
  await refused({ from_sku: drawers, fronts_from: drawers }, /already live: configure it/);
});

const use = (name: string, input: Record<string, unknown>): Anthropic.Beta.BetaToolUseBlock => ({ type: 'tool_use', id: `tu_${name}_${crypto.randomUUID().slice(0, 6)}`, name, input } as Anthropic.Beta.BetaToolUseBlock);

test('the conversation answers with a live module at a setting, and drafts only what none makes', async () => {
  // no key: it says so
  model = null;
  assert.equal((await call('/api/create/chat', { message: 'a 2-drawer base unit' }, { cookie: cee })).status, 503);
  model = scripted([
    () => ({ stop_reason: 'tool_use', content: [use('find_modules', { query: 'drawer base' })] }),
    (p) => { assert.match(JSON.stringify(p.messages.at(-1)), /B2DR-T/); return { stop_reason: 'tool_use', content: [use('try_setting', { sku_id: drawers, setting: { width_mm: 800 } })] }; },
    (p) => { assert.match(JSON.stringify(p.messages.at(-1)), /made_at_this_setting\\":true/); return { stop_reason: 'tool_use', content: [use('show_live', { sku_id: drawers, setting: { width_mm: 800 }, summary: 'B2DR-T at 800 wide makes it.' })] }; },
  ]);
  const live = await call('/api/create/chat', { message: 'a 2-drawer base unit 800 wide' }, { cookie: cee });
  assert.equal(live.status, 200, live.body.error);
  assert.equal(live.body.reply, 'B2DR-T at 800 wide makes it.');
  assert.equal(live.body.card.kind, 'live');
  assert.equal(live.body.card.code, 'B2DR-T');
  assert.ok(live.body.card.price > 0);
  // a setting it is not made at is not shown as live: the tool says why, and the conversation goes on. Claude fills the
  // Create form and checks it with the form's own Check (PD, 8 Nov 2026: one flow, by form or by asking); it never drafts
  const form = { from_sku: sku, fronts_from: drawers, code: 'B2S-DF-C', name: 'Base Unit with 2 Drawers (conversation)', reason: 'asked: a base unit with 2 drawers' };
  model = scripted([
    () => ({ stop_reason: 'tool_use', content: [use('show_live', { sku_id: drawers, setting: { width_mm: 2000 }, summary: 'x' })] }),
    (p) => { assert.match(JSON.stringify(p.messages.at(-1)), /not made at that setting/); return { stop_reason: 'tool_use', content: [use('check_form', { form: { ...form, sizes: { width_mm: { min: 100, max: 5000 } } } })] }; },
    (p) => { assert.match(JSON.stringify(p.messages.at(-1)), /outside what the dump makes/); return { stop_reason: 'tool_use', content: [use('fill_form', { form, why: { from_sku: "B2S's carcass", fronts_from: "B2DR-T's two drawer facias" }, summary: 'The form is filled: review it and draft it.' })] }; },
  ]);
  const filled = await call('/api/create/chat', { message: 'a 2-drawer base unit 2000 wide', history: [{ who: 'person', text: 'a 2-drawer base unit 800 wide' }, { who: 'claude', text: live.body.reply }] }, { cookie: cee });
  assert.equal(filled.status, 200, filled.body.error);
  assert.equal(filled.body.card, null);
  assert.deepEqual([filled.body.form.code, filled.body.form.fronts_from], ['B2S-DF-C', drawers]);
  assert.equal(filled.body.why.from_sku, "B2S's carcass");
  assert.ok(filled.body.evidence.some((e: { field: string }) => e.field === 'module.fronts'), 'where each value comes from, as the check found it');
  assert.ok(!(await call('/api/approvals', undefined, { cookie: pd })).body.items.some((x: { code: string }) => x.code === 'B2S-DF-C'), 'Claude drafted nothing');
  // the form's Check, as the person presses it: a module with its own fronts is refused, writing nothing
  const bad = await call('/api/create/check', { spec: { ...form, fronts_from: sku } }, { cookie: cee });
  assert.deepEqual([bad.status, bad.body.ok], [200, false]);
  assert.match(bad.body.error ?? '', /already live: configure it/);
  // the person drafts the filled form, as the Create screen's Draft button does
  const drafted = await call('/api/create/draft', { spec: filled.body.form }, { cookie: cee });
  assert.equal(drafted.status, 201, drafted.body.error);
  const p = (await call('/api/approvals', undefined, { cookie: pd })).body.items.find((x: { id: number }) => x.id === drafted.body.proposal);
  assert.notEqual(p.made_by, 'agent:create', 'the person made it');
  assert.equal(p.checkin, 'waiting');
  // the conversation's runs are on Agents
  const runs = (await call('/api/agents/runs?agent=create')).body as unknown as { agent: string }[] | { runs: { agent: string }[] };
  assert.ok((Array.isArray(runs) ? runs : runs.runs).length >= 2);
});

test('the Module Platform: every open live item, its price and what it offers, a new module checked in marked; no cost', async () => {
  const pl = await call('/api/platform', undefined, { cookie: vee });
  assert.equal(pl.status, 200, pl.body.error);
  const rows = pl.body.rows as { code: string; source: string; price: number | null; w: [number, number] | null; fronts: string | null; checked_in: unknown; finishes: string[] }[];
  assert.ok(rows.length > 0);
  assert.ok(!JSON.stringify(pl.body).match(/"(cost|margin_pct|markup)"/), 'no cost, margin or markup on it');
  const b2dr = rows.find((r) => r.code === 'B2DR-T')!;
  assert.ok(b2dr.checked_in, 'checked in by the core design team lately');
  assert.equal(b2dr.fronts, '2 drawers');
  assert.equal(b2dr.source, 'nucleus');
  assert.deepEqual(b2dr.w, [600, 900]);
  assert.ok(!rows.some((r) => r.code === 'B1DR-T' || r.code === 'B2S-DF-T'), 'nothing that is not live');
});

test('Analytics: only what V2 holds; margins and agents only for the roles that see them', async () => {
  const an = await call('/api/analytics?fresh=1', undefined, { cookie: pd });
  assert.equal(an.status, 200, an.body.error);
  const pd1 = an.body;
  assert.ok(pd1.catalogue.live > 0);
  assert.equal(pd1.checkins.checked_in, 1);
  assert.equal(pd1.checkins.sent_back, 1);
  assert.ok(pd1.checkins.waiting >= 2, 'the drafts from Create wait');
  assert.ok(pd1.checkins.by_maker.some((x: { key: string }) => x.key === 'a person'), 'Create drafts are the person\'s now');
  assert.ok(pd1.prices.margins && pd1.prices.margins.bands.length === 6, 'margins for a role that sees costs');
  assert.ok(pd1.agents.by_agent.some((x: { agent: string }) => x.agent === 'create'));
  // the staged dump on this Mac, where there is one: each module by its state and rule
  if (pd1.catalogue.dump) assert.ok(pd1.catalogue.dump.by_state.every((x: { key: string }) => ['new', 'known', 'held'].includes(x.key)), JSON.stringify(pd1.catalogue.dump.by_state));
  const v = (await call('/api/analytics', undefined, { cookie: vee })).body;
  assert.equal(v.prices.margins, null, 'no margins for a viewer');
  assert.equal(v.agents, null, "no agents' spend for a viewer");
  assert.ok(!JSON.stringify(v).match(/"(cost|margin_pct)"/));
});
