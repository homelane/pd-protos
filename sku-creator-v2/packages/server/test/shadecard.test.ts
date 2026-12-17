// A vendor's shade card (6 Nov 2026, "build 4"), offline: a CSV in a throwaway inbox is read sheet by sheet with its
// finish guessed, matched against the shades V2 holds (known by HomeLane code, a discontinued row never added, a row said
// twice once), and its new shades proposed as one change set, checked, approved, added in one publish and taken out
// again as one. A PDF card is read by the Librarian (a scripted model here, never the real Claude) into the same rows.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { after, before, test } from 'node:test';
import type Anthropic from '@anthropic-ai/sdk';
import { MARKET_RATES, type VersionFull } from '@v2/geometry';
import type { ItemRef, Vocab } from '@v2/engine';
import { PDFDocument } from 'pdf-lib';

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'v2-card-'));
process.env.V2_INBOX = tmp;
process.env.V2_SOURCES = tmp;
process.env.V2_SPEND = path.join(tmp, 'spend.jsonl');
const { Store, master, seedFromCard, seedMasters } = await import('@v2/store');
const { createServer } = await import('../src/server.ts');
const { scripted } = await import('@v2/agents');
type ModelPort = Parameters<typeof createServer>[0]['model'] extends (() => infer M) | undefined ? M : never;

const fx = JSON.parse(fs.readFileSync(new URL('../../engine/fixtures/v1-items.json', import.meta.url), 'utf8')) as { items: Record<string, ItemRef>; vocab: Vocab };
const items = Object.values(fx.items).map((it) => ({ ...it, sku_id: (it.version as VersionFull).sku_id, version_id: (it.version as VersionFull).id, live: true }));
let store: Awaited<ReturnType<typeof Store.open>>, app: ReturnType<typeof createServer>, url = '';
let model: ModelPort = null as ModelPort;
type Res = { status: number; body: Record<string, any> & { error?: string } };
const call = async (p: string, body?: unknown): Promise<Res> => {
  const r = await fetch(url + p, { method: body === undefined ? 'GET' : 'POST', headers: { 'content-type': 'application/json', authorization: 'Bearer t' }, body: body === undefined ? undefined : JSON.stringify({ by: 'PD (test)', ...(body as object) }) });
  return { status: r.status, body: await r.json() as Res['body'] };
};

before(async () => {
  store = await Store.open();
  await seedFromCard(store, { card: MARKET_RATES, vocab: fx.vocab, items, id: 'pv-market', reason: 'x', source: 'fixture' }, { by: 'test' });
  await seedMasters(store, fx.vocab.shades.map((m) => ({ kind: 'shade' as const, code: m.code, data: { name: m.name, finish_code: m.finish_code }, state: 'live' as const, source: 'fixture' }))
    .concat(fx.vocab.finishes.map((m) => ({ kind: 'finish' as const, code: m.code, data: { name: m.name }, state: 'live' as const, source: 'fixture' })) as never[])
    .concat(fx.vocab.materials.map((m) => ({ kind: 'material' as const, code: m.code, data: { name: m.name }, state: 'live' as const, source: 'fixture' })) as never[]), { by: 'test' });
  app = createServer({ store, token: 't', model: () => model });
  url = `http://127.0.0.1:${await app.listen()}`;
});
after(async () => { await app.close(); await store.close(); fs.rmSync(tmp, { recursive: true, force: true }); });

const CSV = [
  'Note - Digital swatch may vary slightly in colour',
  'No.,Category,Family,Type,Shade Name,Finish HL Code,Shade No.,Vendor,Status',
  '1.0,Prelam HDHMR,Solids,Luster Glass,Dove Grey,PLHDHMR-S-1061LG,LG 1061,Asian Prelam Glassenza,Available',
  '2.0,Prelam HDHMR,Solids,Luster Glass,Fog Blue,PLHDHMR-S-1099LG,LG 1099,Asian Prelam Glassenza,Available',
  '3.0,Prelam HDHMR,Solids,Luster Glass,Old Rose,PLHDHMR-S-1098LG,LG 1098,Asian Prelam Glassenza,Discontinued',
  '4.0,Prelam HDHMR,Solids,Luster Glass,Fog Blue,PLHDHMR-S-1099LG,LG 1099,Asian Prelam Glassenza,Available',
  '5.0,Prelam HDHMR,Wooden,Matte,"Oak, Smoked",,4410.0,Green Panel,Available in Select Cities',
  '6.0,Lacquered Glass,Solids,,Almond Green,,,Available in Select Cities,',
].join('\n');

test("a workbook card: read sheet by sheet, matched against V2, its new shades added as one set and taken out as one", async () => {
  const up = await call('/api/inbox', { name: 'glassenza card.csv', data: Buffer.from(CSV).toString('base64') });
  assert.equal(up.status, 201, up.body.error);
  assert.ok((await call('/api/shades/sources')).body.files.some((f: { name: string }) => f.name === 'glassenza card.csv'), 'an inbox file is offered');
  const read = await call('/api/shades/read', { path: up.body.path });
  assert.equal(read.status, 200, read.body.error);
  const sheet = read.body.sheets[0];
  assert.equal(sheet.finish, 'prelam', 'its finish guessed from its category');
  assert.deepEqual(sheet.rows.map((r: { name: string }) => r.name), ['Dove Grey', 'Fog Blue', 'Old Rose', 'Fog Blue', 'Oak, Smoked', 'Almond Green']);
  assert.equal(sheet.rows[5].finish, 'glass', 'a row whose category names its finish keeps it: lacquered glass is glass in V2');
  assert.equal(sheet.rows[4].shade_no, '4410', 'a number as the card prints it, not as the workbook keeps it');
  const rows = sheet.rows.map((r: { finish?: string | null }) => ({ ...r, finish: r.finish ?? sheet.finish }));
  const pv = await call('/api/sets/preview', { kind: 'shades', spec: { source: 'glassenza card.csv', rows } });
  assert.equal(pv.status, 200, pv.body.error);
  assert.deepEqual(pv.body.items.map((i: { code: string }) => i.code), ['cfs-plhdhmr-s-1099lg', 'prelam-green-4410']);
  const why = Object.fromEntries(pv.body.card.map((r: { row: number; why: string }) => [r.row, r.why]));
  assert.match(why[3], /in V2 as cfs-plhdhmr-s-1061lg/);
  assert.match(why[5], /discontinued/);
  assert.match(why[6], /twice/);
  assert.match(why[8], /in V2 as cfs-lg-almond-green/, "V2's \"Almond Green lacquered glass\" is the card's Almond Green");
  // proposed, checked, approved and added once
  const made = await call('/api/sets', { kind: 'shades', spec: { source: 'glassenza card.csv', rows }, reason: "the vendor's new range" });
  assert.equal(made.status, 201, made.body.error);
  const id = made.body.set;
  assert.deepEqual([(await call(`/api/sets/${id}/check`, {})).body.pass], [2]);
  assert.equal((await call(`/api/sets/${id}/approve`, {})).status, 200);
  const pub = await call(`/api/sets/${id}/publish`, {});
  assert.equal(pub.status, 200, pub.body.error);
  const fog = await master(store, 'shade', 'cfs-plhdhmr-s-1099lg');
  assert.deepEqual([fog?.state, fog?.data.name, fog?.data.finish_code, fog?.data.shade_no], ['live', 'Fog Blue', 'prelam', 'LG 1099']);
  assert.ok((await store.vocab()).shades.some((x: { code: string }) => x.code === 'prelam-green-4410'), 'the new shades are in the vocabulary items are configured with');
  assert.equal((await store.changes({ action: 'master.add' })).length, 0, 'one change for the set, not one a shade');
  // taken out again as one
  const ch = (await store.changes({ action: 'set.publish' }))[0];
  const un = await call(`/api/changes/${ch.id}/undo`, {});
  assert.equal(un.status, 200, un.body.error);
  assert.equal(await master(store, 'shade', 'cfs-plhdhmr-s-1099lg'), null);
});

test('a PDF card is read by the Librarian into the same rows; it adds nothing itself', async () => {
  const doc = await PDFDocument.create();
  doc.addPage().drawText('Merino laminates: Sand Dune 22015 SU, Ash Walnut 22016 SF');
  fs.writeFileSync(path.join(tmp, 'merino.pdf'), await doc.save());
  const read = await call('/api/shades/read', { path: path.join(tmp, 'merino.pdf') });
  assert.deepEqual([read.body.kind, read.body.pages], ['pdf', 1]);
  const use = (name: string, input: Record<string, unknown>) => ({ type: 'tool_use', id: `tu_${name}`, name, input }) as Anthropic.Beta.BetaToolUseBlock;
  model = scripted([
    () => ({ stop_reason: 'tool_use', content: [use('finishes', {})] }),
    (p) => {
      assert.match(JSON.stringify(p.messages.at(-1)), /laminate: Laminate/);
      return { stop_reason: 'tool_use', content: [use('report_shades', { summary: "Merino's laminates, 2 shades", rows: [{ page: 1, name: 'Sand Dune', shade_no: '22015 SU', vendor: 'Merino', finish: 'laminate' }, { page: 1, name: 'Ash Walnut', shade_no: '22016 SF', vendor: 'Merino', finish: 'laminate' }] })] };
    },
  ]);
  const r = await call('/api/agents/run', { agent: 'shadecard', source: { path: path.join(tmp, 'merino.pdf') }, ask: 'Report every shade.' });
  assert.equal(r.status, 202, r.body.error);
  let run: Record<string, any> = {};
  for (let i = 0; i < 100 && run.state !== 'done'; i++) { await new Promise((ok) => setTimeout(ok, 30)); run = (await call(`/api/agents/runs/${r.body.run}`)).body.run; }
  assert.equal(run.state, 'done', run.error);
  assert.equal(run.agent, 'librarian');
  assert.deepEqual(run.result.rows.map((x: { name: string }) => x.name), ['Sand Dune', 'Ash Walnut']);
  const pv = await call('/api/sets/preview', { kind: 'shades', spec: { source: 'merino.pdf', rows: run.result.rows } });
  assert.deepEqual(pv.body.items.map((i: { code: string }) => i.code), ['laminate-merino-22015-su', 'laminate-merino-22016-sf']);
  assert.equal((await store.db.query(`select 1 from change_set where kind = 'shades' and state = 'draft'`)).rows.length, 0, 'the Librarian proposed nothing');
  model = null as ModelPort;
});
