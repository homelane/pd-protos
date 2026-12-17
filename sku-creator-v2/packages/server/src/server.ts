// v2's server: the one process that holds the store, on 127.0.0.1 only. Consumers read the feed (long-polled, from
// their own cursor), Latest's snapshot, the engine bundle and shade textures, all cost-free, from any page on this Mac.
// The screens (phase 4) are served here too: opening them gives a session, and their reads and writes need it (or the
// write token in .data/token, for scripts); a page on another origin can use neither. (docs/v2-architecture.md,
// "Publishing", "The consumers" and "Security and environments"). Since 5 Nov 2026 a person signs in on the screens
// (their name, and their passcode if they set one): every read and write is theirs, checked against their role. A script
// with the write token acts with every capability under the name it gives, an agent's name under the Agent role.
import { EventEmitter } from 'node:events';
import fs from 'node:fs';
import http from 'node:http';
import crypto from 'node:crypto';
import path from 'node:path';
import { promisify } from 'node:util';
import zlib from 'node:zlib';
import { claude, type ModelPort } from '@v2/agents';
import { ack, actorOf, cursors, expireGrants, feed, passcodeOk, people, person, roles, runSla, seen, snapshotOf, systemActor, Store, type Actor } from '@v2/store';
import { screensApi } from './api.ts';
import { models3d } from './models3d.ts';

export interface ServerOptions {
  store: Store;
  port?: number;
  /** the write token; the screens' session is made from it */
  token: string;
  /** the engine bundle consumers load */
  bundle?: string;
  /** the screens, built (packages/web/dist) */
  web?: string;
  /** shade textures (.data/media) */
  media?: string;
  /** where the 3D platform keeps its models (.data/models): left out, the platform is off (docs/3d-platform.md) */
  models?: string;
  /** build models in a worker thread (the server) or in the request's own (tests) */
  modelsThread?: boolean;
  /** the model V2's agents run on (Claude with V2's key when left out; a script in tests) */
  model?: () => ModelPort | null;
  /** extra GET routes (SpaceCraft's catalogue): path -> handler */
  routes?: Record<string, (q: URLSearchParams) => Promise<{ type: string; body: string | Buffer; status?: number }>>;
  /** extra POST routes any page on this Mac may send to (SpaceCraft's design for its profit): what they answer carries no
   *  cost, as every public path */
  postRoutes?: Record<string, (body: Record<string, unknown>) => Promise<{ type: string; body: string | Buffer; status?: number }>>;
}

// what is sent compressed (7 Nov 2026: the Items list was 16 MB of JSON, the costs 31 MB; compressed, a tenth): brotli
// where the page takes it, else gzip, off the main thread
const brotli = promisify(zlib.brotliCompress), gzip = promisify(zlib.gzip);
const COMPRESSIBLE = /^(application\/json|text\/|image\/svg\+xml)/;
async function encoded(buf: Buffer, accept: string, type: string, quality?: number): Promise<{ body: Buffer; encoding: string | null }> {
  if (buf.length < 1024 || !COMPRESSIBLE.test(type)) return { body: buf, encoding: null };
  if (/\bbr\b/.test(accept)) return { body: await brotli(buf, { params: { [zlib.constants.BROTLI_PARAM_QUALITY]: quality ?? (buf.length > 2e6 ? 4 : 5), [zlib.constants.BROTLI_PARAM_SIZE_HINT]: buf.length } }), encoding: 'br' };
  if (/\bgzip\b/.test(accept)) return { body: await gzip(buf, { level: quality != null ? 9 : 6 }), encoding: 'gzip' };
  return { body: buf, encoding: null };
}
// an answer the API says is the same while its key is (the Items list, the Module Platform: 12 to 16 MB of JSON, half a
// second to make and compress), kept compressed for the last few keys
const answers = new Map<string, Buffer>();
const keep = (k: string, b: Buffer) => { answers.delete(k); answers.set(k, b); while (answers.size > 12) answers.delete(answers.keys().next().value!); };
// the screens' script and stylesheet and the engine bundle, compressed once and kept while the file is unchanged; a page
// that has them already is told so (304) by their tag
const statics = new Map<string, { mtime: number; etag: string; raw: Buffer; by: Map<string, Buffer> }>();
async function staticFile(file: string, accept: string, type: string) {
  const mtime = fs.statSync(file).mtimeMs;
  let f = statics.get(file);
  if (!f || f.mtime !== mtime) { const raw = fs.readFileSync(file); f = { mtime, etag: `"${crypto.createHash('sha1').update(raw).digest('hex').slice(0, 20)}"`, raw, by: new Map() }; statics.set(file, f); }
  const want = /\bbr\b/.test(accept) ? 'br' : /\bgzip\b/.test(accept) ? 'gzip' : '';
  if (want && !f.by.has(want)) f.by.set(want, (await encoded(f.raw, want, type, 9)).body);
  return { etag: f.etag, body: (want && f.by.get(want)) || f.raw, encoding: want && f.by.get(want) && COMPRESSIBLE.test(type) && f.raw.length >= 1024 ? want : null };
}

const LOCAL = /^https?:\/\/(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/;
// what any page on this Mac may read: nothing in it carries a cost
const PUBLIC = /^\/(health|feed|engine\.js|snapshot\/|spacecraft\/|media\/)/;
const TYPES: Record<string, string> = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.woff2': 'font/woff2' };

export function makeToken(file: string) {
  if (fs.existsSync(file)) return fs.readFileSync(file, 'utf8').trim();
  const t = crypto.randomBytes(24).toString('hex');
  fs.writeFileSync(file, t, { mode: 0o600 });
  return t;
}

export function createServer(o: ServerOptions) {
  const { store } = o;
  const news = new EventEmitter();
  news.setMaxListeners(100);
  const session = crypto.createHash('sha256').update(`${o.token}:screens`).digest('hex');
  let port = o.port ?? 0;
  let sweeper: ReturnType<typeof setInterval> | null = null;
  // one write at a time: PGlite is one connection, and a publish reads then writes
  let chain: Promise<unknown> = Promise.resolve();
  const serial = <T>(f: () => Promise<T>): Promise<T> => { const p = chain.then(f, f); chain = p.catch(() => {}); return p; };
  // the 3D platform: its loop takes jobs while the server runs, and looks again when something goes live
  const m3 = models3d(store, { dir: o.models ?? null, thread: o.modelsThread ?? true });
  news.on('event', () => m3.nudge());
  const api = screensApi(store, { serial, model: o.model ?? claude, onEvent: () => news.emit('event'), models3d: m3 });
  // a person's sign-in: their id and session epoch, signed with the write token (a passcode change or switching them off
  // ends it); kept 30 days
  const sign = (id: string, epoch: number) => crypto.createHmac('sha256', o.token).update(`person:${id}.${epoch}`).digest('hex');
  const tries = new Map<string, { n: number; at: number }>();
  async function personOf(cookieHeader: string | undefined): Promise<Actor | null> {
    const m = /(?:^|;\s*)v2p=([a-z0-9-]+)\.(\d+)\.([0-9a-f]{64})/.exec(cookieHeader ?? '');
    if (!m) return null;
    const p = await person(store, m[1]);
    if (!p || p.kind !== 'person' || p.state !== 'active' || p.epoch !== Number(m[2])) return null;
    if (!crypto.timingSafeEqual(Buffer.from(sign(p.id, p.epoch), 'hex'), Buffer.from(m[3], 'hex'))) return null;
    return actorOf(store, p.name).catch(() => null);
  }

  const tokenBuf = Buffer.from(`Bearer ${o.token}`);
  const server = http.createServer(async (req, res) => {
    const url = new URL(req.url ?? '/', 'http://127.0.0.1');
    const p = url.pathname, t0 = performance.now();
    const origin = req.headers.origin;
    if (origin && LOCAL.test(origin) && PUBLIC.test(p)) { res.setHeader('access-control-allow-origin', origin); res.setHeader('vary', 'origin'); }
    res.setHeader('cache-control', 'no-store');
    res.setHeader('x-content-type-options', 'nosniff');
    res.setHeader('referrer-policy', 'no-referrer');
    res.setHeader('x-frame-options', 'DENY');
    // a slow answer is said in the log (what to make faster next)
    res.on('finish', () => { const ms = performance.now() - t0; if (ms > 2000 && p !== '/feed') console.log(JSON.stringify({ slow: `${req.method} ${p}`, status: res.statusCode, ms: Math.round(ms) })); });
    // only this Mac's own names: a page on another site that points its name at 127.0.0.1 (DNS rebinding) is refused
    if (req.headers.host && !/^(127\.0\.0\.1|localhost|\[::1\])(:\d+)?$/.test(req.headers.host)) { res.writeHead(421, { 'content-type': 'application/json' }); return res.end('{"error":"this server answers only to 127.0.0.1 and localhost"}'); }
    const accept = String(req.headers['accept-encoding'] ?? '');
    const vary = () => [res.getHeader('vary'), 'accept-encoding'].filter(Boolean).join(', ');
    const send = async (status: number, body: unknown, type = 'application/json', headers: Record<string, string> = {}, cache?: string) => {
      const enc = /\bbr\b/.test(accept) ? 'br' : /\bgzip\b/.test(accept) ? 'gzip' : '', k = cache && status === 200 ? `${cache}|${enc}` : null;
      const hit = k ? answers.get(k) : undefined;
      if (hit) { res.writeHead(status, { 'content-type': type, vary: vary(), ...(enc ? { 'content-encoding': enc } : {}), ...headers }); return res.end(hit); }
      const raw = Buffer.isBuffer(body) ? body : Buffer.from(typeof body === 'string' ? body : JSON.stringify(body));
      const z = await encoded(raw, accept, type);
      if (k && z.encoding === (enc || null)) keep(k, z.body);
      res.writeHead(status, { 'content-type': type, vary: vary(), ...(z.encoding ? { 'content-encoding': z.encoding } : {}), ...headers });
      res.end(z.body);
    };
    /** a built file: compressed once, revalidated by its tag */
    const sendStatic = async (file: string, type: string, headers: Record<string, string> = {}) => {
      const f = await staticFile(file, accept, type);
      if (req.headers['if-none-match'] === f.etag) { res.writeHead(304, { etag: f.etag, 'cache-control': 'no-cache', vary: vary() }); return res.end(); }
      res.writeHead(200, { 'content-type': type, etag: f.etag, 'cache-control': 'no-cache', vary: vary(), ...(f.encoding ? { 'content-encoding': f.encoding } : {}), ...headers });
      res.end(f.body);
    };
    // the screens' session: the cookie set when they were opened here, sent only by this origin's own pages
    const cookie = /(?:^|;\s*)v2s=([0-9a-f]+)/.exec(req.headers.cookie ?? '')?.[1];
    const ownPage = !origin || origin === `http://127.0.0.1:${port}` || origin === `http://localhost:${port}`;
    const auth = Buffer.from(String(req.headers.authorization ?? ''));
    const bearer = auth.length === tokenBuf.length && crypto.timingSafeEqual(auth, tokenBuf);
    const screens = cookie === session && ownPage;
    const signedIn = bearer || screens;
    try {
      if (req.method === 'OPTIONS') { res.setHeader('access-control-allow-headers', 'content-type, authorization'); res.setHeader('access-control-allow-methods', 'GET, POST'); return send(204, ''); }
      if (req.method === 'GET') {
        if (p === '/health') {
          const latest = await store.latestId();
          // counted, not read (the feed's events carry snapshot differences, a set's up to 1.3 MB)
          const ev = (await store.db.query<{ n: number; last: number | null }>(`select count(*)::int as n, max(id) as last from outbox`)).rows[0];
          return send(200, { ok: true, latest, snapshot: latest ? (await store.record(latest)).snapshot : null, events: ev.n, last_event: ev.last, consumers: await cursors(store),
            store: store.where, up_s: Math.round(process.uptime()), heap_mb: Math.round(process.memoryUsage().heapUsed / 1e6) });
        }
        if (p === '/feed') {
          // everything after the cursor; if nothing yet, wait up to `wait` seconds for the next event
          const after = Number(url.searchParams.get('after') ?? 0), wait = Math.min(30, Number(url.searchParams.get('wait') ?? 0));
          const consumer = url.searchParams.get('consumer');
          if (consumer) await serial(() => ack(store, consumer, after));
          let events = await feed(store, after);
          if (!events.length && wait > 0) {
            // its listener taken off however the wait ends (7 Nov 2026: one left on each quiet wait, they piled up)
            await new Promise<void>((r) => { const done = () => { clearTimeout(t); news.off('event', done); req.off('close', done); r(); }; const t = setTimeout(done, wait * 1000); news.on('event', done); req.on('close', done); });
            events = await feed(store, after);
          }
          return send(200, { events, cursor: events.length ? events[events.length - 1].id : after });
        }
        if (p === '/snapshot/latest' || p.startsWith('/snapshot/')) {
          const id = p === '/snapshot/latest' ? (await store.record((await store.latestId())!)).snapshot! : decodeURIComponent(p.slice('/snapshot/'.length));
          return send(200, await snapshotOf(store, id));
        }
        if (p === '/engine.js' && o.bundle && fs.existsSync(o.bundle)) return sendStatic(o.bundle, 'text/javascript; charset=utf-8');
        if (p.startsWith('/media/') && o.media) {
          const f = path.basename(p);
          const file = path.join(o.media, f);
          if (/^[0-9a-f]{16}\.(jpg|png)$/.test(f) && fs.existsSync(file)) return send(200, fs.readFileSync(file), TYPES[path.extname(f)], { 'cache-control': 'max-age=86400, immutable' });
          return send(404, { error: 'no such texture' });
        }
        const route = o.routes?.[p];
        if (route) { const r = await route(url.searchParams); return send(r.status ?? 200, r.body, r.type); }
        if (p.startsWith('/api/')) {
          if (!signedIn) return send(401, { error: 'open the screens at this address first, or send the write token' });
          await api.ready;
          const a = bearer ? await systemActor(store, 'script') : await personOf(req.headers.cookie);
          // not signed in: who can sign in, and nothing else
          if (!a) {
            if (p === '/api/me') {
              const rs = new Map((await roles(store)).map((r) => [r.key, r.name]));
              return send(200, { me: null, people: (await people(store)).filter((x) => x.kind === 'person' && x.state === 'active').map((x) => ({ id: x.id, name: x.name, role: rs.get(x.role) ?? x.role, passcode: x.passcode })) });
            }
            return send(401, { error: 'sign in first', sign_in: true });
          }
          const r = await api.get(p, url.searchParams, a);
          return send(r.status ?? 200, r.body, r.type ?? 'application/json', r.filename ? { 'content-disposition': `attachment; filename="${r.filename.replace(/[^\w.-]/g, '_')}"` } : {}, r.cache);
        }
        // the screens: their page sets the session
        if (o.web && (p === '/' || p === '/index.html' || /^\/[A-Za-z0-9._-]+\.(js|css|svg|woff2)$/.test(p))) {
          const file = path.join(o.web, p === '/' ? 'index.html' : path.basename(p));
          if (!fs.existsSync(file)) return send(404, { error: 'the screens are not built: npm run web:build' });
          if (p === '/' || p === '/index.html')
            return send(200, fs.readFileSync(file), TYPES['.html'], { 'set-cookie': `v2s=${session}; HttpOnly; SameSite=Strict; Path=/`, 'content-security-policy': "default-src 'self'; img-src 'self' data: blob:; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src 'self' https://fonts.gstatic.com; connect-src 'self'; frame-ancestors 'none'" });
          return sendStatic(file, TYPES[path.extname(file)] ?? 'application/octet-stream');
        }
        return send(404, { error: 'not found' });
      }
      if (req.method === 'POST') {
        // a write from a page of another site is refused, whatever it sends (a browser always says where a page is from;
        // a script says nothing): this Mac's own pages may send to the open routes, only V2's own to the rest
        if (origin && !ownPage && !(LOCAL.test(origin) && PUBLIC.test(p))) return send(403, { error: 'not from a page of another site' });
        const open = PUBLIC.test(p) ? o.postRoutes?.[p] : undefined;
        if (open) {
          const body = await new Promise<Record<string, unknown>>((ok, bad) => { let s = ''; req.on('data', (c) => { s += c; if (s.length > 4e6) { bad(new Error('too big')); req.destroy(); } }); req.on('end', () => { try { ok(s ? JSON.parse(s) : {}); } catch (e) { bad(e); } }); });
          await api.ready;
          const r = await serial(() => open(body));
          return send(r.status ?? 200, r.body, r.type);
        }
        if (!signedIn) return send(401, { error: 'the write token is needed' });
        // at most 64 MB (a shade card's PDF, a price sheet, sent as JSON)
        const body = await new Promise<Record<string, unknown>>((ok, bad) => { let s = ''; req.on('data', (c) => { s += c; if (s.length > 64e6) { bad(Object.assign(new Error('too big: 64 MB at most'), { status: 413 })); req.destroy(); } }); req.on('end', () => { try { ok(s ? JSON.parse(s) : {}); } catch { bad(new Error('the body is not JSON')); } }); });
        await api.ready;
        // signing in and out, on the screens' own page
        if (p === '/api/session' && screens) {
          const id = String(body.id ?? ''), t = tries.get(id);
          if (t && t.n >= 5 && Date.now() - t.at < 60_000) return send(429, { error: 'five wrong passcodes: wait a minute' });
          const x = await person(store, id);
          if (!x || x.kind !== 'person' || x.state !== 'active') return send(403, { error: 'no such person, or switched off' });
          if (!(await passcodeOk(store, id, body.passcode == null ? undefined : String(body.passcode)))) { tries.set(id, { n: (t && Date.now() - t.at < 60_000 ? t.n : 0) + 1, at: Date.now() }); return send(403, { error: 'that is not the passcode' }); }
          tries.delete(id);
          await serial(() => seen(store, id));
          return send(200, { me: x.name }, 'application/json', { 'set-cookie': `v2p=${x.id}.${x.epoch}.${sign(x.id, x.epoch)}; HttpOnly; SameSite=Strict; Path=/; Max-Age=${30 * 86400}` });
        }
        if (p === '/api/session/end') return send(200, { signed_out: true }, 'application/json', { 'set-cookie': 'v2p=; HttpOnly; SameSite=Strict; Path=/; Max-Age=0' });
        // who: a script says (with the write token); a person is who signed in, whatever the body says
        let a: Actor | null;
        if (bearer) {
          const by = String(body.by ?? '').trim();
          if (!by) return send(400, { error: 'say who: by' });
          a = await systemActor(store, by);
        } else a = await personOf(req.headers.cookie);
        if (!a) return send(401, { error: 'sign in first', sign_in: true });
        const actor = a;
        // a preview and the Offers conversation write nothing of the catalogue: they do not wait in the write queue (a
        // conversation's turn can take a minute)
        // a conversation runs outside the write queue (its agent's writes join it); a preview writes nothing
        const r = /^\/api\/(offers\/(preview|chat)|create\/chat|ask)$/.test(p) ? await api.post(p, body, actor) : await serial(() => api.post(p, body, actor));
        if (!r) return send(404, { error: 'not found' });
        if (r.event) news.emit('event');
        return send(r.status ?? 200, r.body);
      }
      return send(405, { error: 'GET or POST' });
    } catch (e) {
      // what V2 refuses says why; a fault in the database or the code is logged, and the page told only that it happened
      const err = e as Error & { status?: number; code?: string; severity?: string };
      if (err.severity || /^[0-9A-Z]{5}$/.test(err.code ?? '') || err instanceof TypeError || err instanceof RangeError || err instanceof ReferenceError) {
        console.error(JSON.stringify({ fault: `${req.method} ${p}`, error: err.message, code: err.code ?? null, stack: err.stack?.split('\n').slice(0, 4).join(' | ') }));
        return res.headersSent ? res.end() : send(500, { error: 'something went wrong in V2: it is in the server log' });
      }
      return res.headersSent ? res.end() : send(err.status ?? 400, { error: err.message });
    }
  });
  return {
    server, news,
    listen: () => new Promise<number>((ok) => server.listen(o.port ?? 0, '127.0.0.1', () => {
      port = (server.address() as { port: number }).port;
      // discount requests not decided in time go up a level, and grants that ran out are ended (every 5 minutes, in the write queue)
      sweeper = setInterval(() => { serial(async () => { await api.ready; await runSla(store); await expireGrants(store); }).catch(() => {}); }, 5 * 60_000);
      sweeper.unref();
      m3.start().catch((e) => console.error(JSON.stringify({ msg: '3D platform did not start', error: String((e as Error).message) })));
      ok(port);
    })),
    /** the heavy reads worked out ahead, after it listens: the Items list, and what each extra route warms */
    warm: () => api.warm(),
    models3d: m3,
    close: () => new Promise<void>((ok) => { if (sweeper) clearInterval(sweeper); m3.stop().finally(() => { server.closeAllConnections?.(); server.close(() => ok()); }); }),
  };
}
