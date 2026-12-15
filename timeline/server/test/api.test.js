import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, cpSync, rmSync, readFileSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
let app, dir;

before(async () => {
  // Run against a copy of data/ so saved plans and edited assumptions don't touch the real files.
  dir = mkdtempSync(join(tmpdir(), 'timeline-'));
  cpSync(join(here, '..', 'data'), dir, { recursive: true, filter: (s) => !/plans\.json$|assumptions\.local\.json$/.test(s) });
  process.env.DATA_DIR = dir;
  const { buildApp } = await import(`../src/index.js?${Date.now()}`);
  app = buildApp({ logger: false });
  await app.ready();
});
after(async () => { await app?.close(); rmSync(dir, { recursive: true, force: true }); });

const post = (url, payload) => app.inject({ method: 'POST', url, payload });

test('api: customer lookup by ID, name or property', async () => {
  const byId = (await app.inject('/api/customers?q=Ben-T-3020000099')).json();
  assert.equal(byId.customers.length, 1);
  assert.equal(byId.customers[0].quoteCount, 2);
  const byName = (await app.inject('/api/customers?q=sample')).json();
  assert.equal(byName.customers[0].customerId, 'Ben-T-3020000098');
  const c = (await app.inject('/api/customers/ben-t-3020000099')).json();
  assert.equal(c.comparisonOpen, true);
  assert.equal(c.quotes.length, 2);
  assert.equal((await app.inject('/api/customers/nobody')).statusCode, 404);
});

test('api: plan for a pre-booking quote', async () => {
  const r = await post('/api/plan', { quoteUuid: 'a36bcf36-5ba3-4d08-9e8d-afa866a4a852', moveIn: '2027-01-15', asOf: '2026-09-29' });
  assert.equal(r.statusCode, 200);
  const { plan, quote } = r.json();
  assert.equal(quote.customerId, 'Ben-T-3020000097');
  assert.equal(plan.tier, 'B');
  assert.ok(plan.milestones.length >= 8);
  assert.ok(plan.classification.lines.length > 100);
});

test('api: bad input is rejected', async () => {
  assert.equal((await post('/api/plan', { quoteUuid: 'nope' })).statusCode, 404);
  assert.equal((await post('/api/plan', { quoteUuid: 'a36bcf36-5ba3-4d08-9e8d-afa866a4a852', moveIn: '15/01/2027' })).statusCode, 400);
});

test('api: compare two versions before R2P; comparison is closed after R2P', async () => {
  const ok = await post('/api/compare', { quoteUuids: ['f3dc569a-e607-413c-ad77-35b5f665acec', '86470839-4481-4845-b36a-1a6a4dae96c5'], moveIn: '2027-01-15', asOf: '2026-09-29' });
  assert.equal(ok.statusCode, 200);
  assert.equal(ok.json().options.length, 2);
  const mixed = await post('/api/compare', { quoteUuids: ['f3dc569a-e607-413c-ad77-35b5f665acec', 'a36bcf36-5ba3-4d08-9e8d-afa866a4a852'] });
  assert.equal(mixed.statusCode, 400);
});

test('api: assumptions edit, validate and reset', async () => {
  const put = await app.inject({ method: 'PUT', url: '/api/assumptions', payload: { values: { moveInBuffer: 10 } } });
  assert.equal(put.json().values.moveInBuffer.value, 10);
  assert.equal(put.json().values.moveInBuffer.edited, true);
  const bad = await app.inject({ method: 'PUT', url: '/api/assumptions', payload: { values: { moveInBuffer: -1 } } });
  assert.equal(bad.statusCode, 400);
  const reset = (await post('/api/assumptions/reset', {})).json();
  assert.equal(reset.values.moveInBuffer.value, 3);
});

test('api: save, list, re-run and delete a plan', async () => {
  const saved = (await post('/api/plans', { quoteUuid: 'b020117c-0acd-453c-9e3f-cf92a6c80d16', moveIn: '2026-12-20' })).json();
  assert.ok(saved.id);
  assert.ok(saved.lastRun.verdict);
  const list = (await app.inject('/api/plans')).json();
  assert.equal(list.plans.length, 1);
  const rerun = (await post(`/api/plans/${saved.id}/rerun`, {})).json();
  assert.equal(rerun.saved.id, saved.id);
  assert.ok(rerun.plan.milestones.length);
  assert.equal((await app.inject({ method: 'DELETE', url: `/api/plans/${saved.id}` })).statusCode, 200);
  assert.equal((await app.inject('/api/plans')).json().plans.length, 0);
});

const SAMPLE = join(process.env.HOME, 'Downloads', 'Homelane Quote Samples', 'Flow-v1.6.224.pdf');
test('api: PDF upload parses the quote and attaches it to the customer', { skip: !existsSync(SAMPLE) && 'sample PDF not on this machine' }, async () => {
  const pdf = readFileSync(SAMPLE);
  const boundary = '----timeline';
  const body = Buffer.concat([
    Buffer.from(`--${boundary}\r\nContent-Disposition: form-data; name="file"; filename="Flow.pdf"\r\nContent-Type: application/pdf\r\n\r\n`),
    pdf, Buffer.from(`\r\n--${boundary}--\r\n`),
  ]);
  const r = await app.inject({ method: 'POST', url: '/api/quotes/upload', payload: body, headers: { 'content-type': `multipart/form-data; boundary=${boundary}` } });
  assert.equal(r.statusCode, 200);
  assert.equal(r.json().quote.checks.allRoomsReconcile, true);
  const notPdf = await app.inject({
    method: 'POST', url: '/api/quotes/upload', headers: { 'content-type': `multipart/form-data; boundary=${boundary}` },
    payload: Buffer.from(`--${boundary}\r\nContent-Disposition: form-data; name="file"; filename="x.pdf"\r\nContent-Type: application/pdf\r\n\r\nhello\r\n--${boundary}--\r\n`),
  });
  assert.equal(notPdf.statusCode, 400);
});
