// The scripts' shared API client: what it sends, what it defaults, and how it fails.
import assert from 'node:assert/strict';
import http from 'node:http';
import type { AddressInfo } from 'node:net';
import { after, before, test } from 'node:test';

interface Seen { method?: string; url?: string; actor?: string; type?: string; body: string }
let server: http.Server, seen: Seen[] = [], call: typeof import('./api.js').call, ACTOR: string, API: string;

before(async () => {
  server = http.createServer((req, res) => {
    let body = '';
    req.on('data', (c) => (body += c));
    req.on('end', () => {
      seen.push({ method: req.method, url: req.url, actor: String(req.headers['x-actor']), type: String(req.headers['content-type']), body });
      if (req.url === '/api/missing') { res.statusCode = 404; res.setHeader('content-type', 'application/json'); res.end('{"error":"No such SKU"}'); return; }
      if (req.url === '/api/plain-error') { res.statusCode = 500; res.end('oops'); return; }
      res.setHeader('content-type', 'application/json'); res.end(JSON.stringify({ ok: true, echo: body }));
    });
  }).listen(0, '127.0.0.1');
  await new Promise((r) => server.once('listening', r));
  // the address (with a trailing slash, as a person might type it) and actor are read once, when the module loads
  process.env.SKU_API = `http://127.0.0.1:${(server.address() as AddressInfo).port}/`;
  delete process.env.ACTOR;
  ({ call, ACTOR, API } = await import('./api.js'));
});
after(() => server.close());

test('the address loses a trailing slash and the actor defaults to PD via Claude', () => {
  assert.ok(!API.endsWith('/'));
  assert.equal(ACTOR, 'PD via Claude');
});

test('a call sends JSON as its actor, and a body is sent as given', async () => {
  seen = [];
  const out = await call<{ ok: boolean; echo: string }>('POST', '/api/skus', { code: 'X-1' });
  assert.equal(out.ok, true);
  assert.deepEqual(seen[0], { method: 'POST', url: '/api/skus', actor: 'PD via Claude', type: 'application/json', body: '{"code":"X-1"}' });
});

test('a call with no body sends {} unless it is a GET (the server refuses an empty JSON body)', async () => {
  seen = [];
  await call('POST', '/api/versions/1/submit');
  await call('GET', '/api/skus');
  assert.equal(seen[0].body, '{}');
  assert.equal(seen[1].body, '');
});

test('a call can act as someone else for one call only', async () => {
  seen = [];
  await call('POST', '/api/versions/1/publish', { comment: 'ok' }, 'A Checker');
  await call('GET', '/api/skus');
  assert.equal(seen[0].actor, 'A Checker');
  assert.equal(seen[1].actor, 'PD via Claude');
});

test('a failed call throws with the server\'s own words, or its status', async () => {
  await assert.rejects(call('GET', '/api/missing'), /GET \/api\/missing: No such SKU/);
  await assert.rejects(call('GET', '/api/plain-error'), /GET \/api\/plain-error: 500/);
});
