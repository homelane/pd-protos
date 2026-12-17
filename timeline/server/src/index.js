// Timeline Alterego API (Fastify). Serves the built web app from ../web/dist when it exists.
// Routes live in ./api; this file chooses the quote source, wires the stores and starts the server.
// Environment: PORT, DATA_DIR, ROSTER_LEDGER (a URL, or "off"), LOG_LEVEL. tools/test-story.mjs starts it with these.
import Fastify from 'fastify';
import multipart from '@fastify/multipart';
import fastifyStatic from '@fastify/static';
import { readFileSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createQuoteSource } from './sources/index.js';
import { createRosterSource } from './sources/roster.js';
import { createAssumptionStore, createPlanStore } from './store/files.js';
import { todayIso } from './schedule/calendar.js';
import { createPlanFor } from './api/planFor.js';
import { registerQuoteRoutes } from './api/quotes.js';
import { registerPlanningRoutes } from './api/planning.js';
import { registerAssumptionRoutes } from './api/assumptions.js';
import { registerSavedPlanRoutes } from './api/saved-plans.js';

const here = dirname(fileURLToPath(import.meta.url));
const dataDir = process.env.DATA_DIR || join(here, '..', 'data');
const webDist = join(here, '..', '..', 'web', 'dist');
const PORT = Number(process.env.PORT || 5190);

// Warnings and errors only by default; LOG_LEVEL=info brings back one line per request.
export function buildApp({ logger = { level: process.env.LOG_LEVEL || 'warn' } } = {}) {
  const app = Fastify({ logger, bodyLimit: 5 * 1024 * 1024 });
  const rulebook = JSON.parse(readFileSync(join(dataDir, 'rulebook.json'), 'utf8'));
  // Roster's ledger, when it runs, is where SpaceCraft's quotes and each home's progress come from;
  // the mock store and uploads stay underneath. ROSTER_LEDGER=off keeps Timeline on its own data.
  // The default is the sandbox ledger (the test journeys only), the one every Protos app shares.
  const rosterUrl = process.env.ROSTER_LEDGER || 'http://127.0.0.1:5280';
  const source = rosterUrl === 'off' ? createQuoteSource(dataDir) : createRosterSource(rosterUrl, createQuoteSource(dataDir));
  if (source.refresh) app.addHook('onRequest', async (req) => { if (req.url.startsWith('/api/')) await source.refresh(); });
  const assumptionStore = createAssumptionStore(dataDir);
  const planStore = createPlanStore(dataDir);
  const planFor = createPlanFor({ source, rulebook, assumptionStore });

  app.register(multipart, { limits: { fileSize: 40 * 1024 * 1024, files: 1 } });

  app.get('/api/health', async () => ({ ok: true, today: todayIso() }));
  app.get('/api/rulebook', async () => ({ toggles: rulebook.toggles, tcSource: rulebook.tcSource, quoteRules: rulebook.quoteRules }));

  registerQuoteRoutes(app, { source });
  registerPlanningRoutes(app, { source, planFor, rosterUrl });
  registerAssumptionRoutes(app, { assumptionStore });
  registerSavedPlanRoutes(app, { source, planFor, planStore });

  app.setErrorHandler((err, req, reply) => {
    const code = err.statusCode && err.statusCode < 500 ? err.statusCode : 500;
    if (code === 500) req.log.error(err);
    reply.code(code).send({ error: code === 500 ? 'Something went wrong on the server' : err.message });
  });

  if (existsSync(webDist)) {
    app.register(fastifyStatic, { root: webDist, wildcard: false });
    app.setNotFoundHandler((req, reply) => {
      if (req.url.startsWith('/api/')) return reply.code(404).send({ error: 'Not found' });
      return reply.sendFile('index.html');
    });
  }
  return app;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const app = buildApp();
  app.listen({ port: PORT, host: '127.0.0.1' })
    .then((addr) => console.log(`API ready on ${addr}`))
    .catch((err) => { app.log.error(err); process.exit(1); });
}
