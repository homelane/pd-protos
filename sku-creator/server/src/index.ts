import multipart from '@fastify/multipart';
import fastifyStatic from '@fastify/static';
import Fastify from 'fastify';
import fs from 'node:fs';
import { ZodError } from 'zod';
import { config } from './config.js';
import { applySchema, db, migrate, pgErrorStatus, schemaExists } from './db.js';
import { buildFresh } from './db/seed.js';
import metaRoutes from './routes/meta.js';
import referenceRoutes from './routes/references.js';
import creatorRoutes from './routes/creator.js';
import moduleRoutes from './routes/modules.js';
import presetRoutes from './routes/presets.js';
import catalogueRoutes from './routes/catalogue.js';
import kitchenStyleRoutes from './routes/kitchenStyles.js';
import shadeRoutes from './routes/shades.js';
import imageRoutes from './routes/images.js';
import nextRoutes from './routes/next.js';
import controlRoutes from './routes/control.js';
import standardsRoutes from './routes/standards.js';
import approvalRoutes from './routes/approvals.js';
import reviewRoutes from './routes/review.js';
import priceRoutes from './routes/prices.js';
import authRoutes from './routes/auth.js';
import storeRoutes from './routes/store.js';
import { authHook, ensureServiceToken } from './services/auth.js';
import { lookOnly, lookOnlySnapshotRoutes } from './lookOnly.js';
import familyRoutes from './routes/families.js';
import storefrontRoutes from './routes/storefront.js';
import { startCatalogueSync } from './services/catalogue.js';
import skuRoutes from './routes/skus.js';
import versionRoutes from './routes/versions.js';
import { importNucleus } from './services/nucleus/import.js';
import { isNucleusDir } from './services/nucleus/read.js';
import { HttpError, listLibrary } from './services/repo.js';

const app = Fastify({ logger: { level: process.env.LOG_LEVEL ?? 'info' }, bodyLimit: 12 * 1024 * 1024 });

app.setErrorHandler((err: Error, req, reply) => {
  if (err instanceof ZodError) {
    return reply.code(400).send({ error: err.issues.map((i) => `${i.path.join('.') || 'body'}: ${i.message}`).join('; ') });
  }
  if (err instanceof HttpError) return reply.code(err.status).send({ error: err.message });
  if ((err as { constraint?: string }).constraint === 'sku_code_key') return reply.code(409).send({ error: 'That SKU code is already taken' });
  const pg = pgErrorStatus(err);
  if (pg) return reply.code(pg).send({ error: err.message });
  const status = (err as { statusCode?: number }).statusCode;
  if (status && status < 500) return reply.code(status).send({ error: err.message });
  req.log.error(err);
  return reply.code(500).send({ error: 'Something went wrong on the server. The log has the details.' });
});

// sign-in (services/auth.ts): off until someone sets a passphrase; then a signed-in request acts as its person
// look only (lookOnly.ts): reads only, each shaped; no sign-in of its own (SpaceCraft's is in front of it)
if (config.lookOnly) await lookOnly(app);
else { ensureServiceToken(); app.addHook('onRequest', authHook); }
await app.register(multipart, { limits: { fileSize: config.maxUploadBytes, files: 1 } });
fs.mkdirSync(config.storageDir, { recursive: true });
await app.register(fastifyStatic, { root: config.storageDir, prefix: '/files/', decorateReply: false, maxAge: '1y', immutable: true });

await app.register(metaRoutes);
await app.register(skuRoutes);
await app.register(versionRoutes);
await app.register(referenceRoutes);
await app.register(creatorRoutes);
await app.register(moduleRoutes);
await app.register(presetRoutes);
await app.register(catalogueRoutes);
await app.register(kitchenStyleRoutes);
await app.register(shadeRoutes);
await app.register(imageRoutes);
await app.register(nextRoutes);
await app.register(controlRoutes);
await app.register(standardsRoutes);
await app.register(approvalRoutes);
await app.register(reviewRoutes);
await app.register(priceRoutes);
await app.register(authRoutes);
await app.register(storeRoutes);
await app.register(familyRoutes);
await app.register(storefrontRoutes);
if (!config.lookOnly) await app.register(lookOnlySnapshotRoutes);   // what a live restart takes for look only   // the catalogue storefront, at /storefront/ (PD, 22 Oct 2026: one application)

// Serve the built web app when it exists (npm run build), so one process runs everything.
if (fs.existsSync(config.webDist)) {
  await app.register(fastifyStatic, { root: config.webDist, prefix: '/', decorateReply: true, wildcard: false });
  app.setNotFoundHandler((req, reply) =>
    req.url.startsWith('/api/') || req.url.startsWith('/files/') || req.url.startsWith('/storefront/')
      ? reply.code(404).send({ error: 'Not found' })
      : reply.sendFile('index.html'));
}

if (config.lookOnly) app.log.info(`Look only: the catalogue from ${config.lookSnapshot}, at ${config.lookBase || '/'}`);
else if (!(await schemaExists())) {
  app.log.info('Empty database: applying db/schema.sql, the vocabulary, the migrations and the sample SKUs');
  const built = await buildFresh(applySchema, migrate);
  app.log.info({ migrations: built.applied.length, versions: built.versions }, 'Built a fresh database');
} else {
  const applied = await migrate();
  if (applied.length) app.log.info({ applied }, 'Applied migrations');
}
// Anything still 'running' was cut off when the server last stopped.
if (!config.lookOnly) await db.query(`update agent_run set status = 'failed', error = 'Interrupted: the server restarted while this was running', finished_at = now() where status = 'running'`);

app.log.info(`AI extraction: ${config.ai.enabled ? `on (${config.ai.model})` : 'off'}. ${config.ai.reason}`);
await app.listen({ port: config.port, host: config.host });
// the live catalogue goes to SpaceCraft by itself when it changes (services/catalogue.ts)
if (!config.lookOnly) startCatalogueSync((m) => app.log.info(m));
// count every version's system check once now, so the first catalogue page doesn't wait for it (services/repo.ts listLibrary)
// and Catalogue control's parts list (kept until the live catalogue changes), so its first page is quick too
setTimeout(() => { void listLibrary({}).catch(() => undefined).then(() => import('./services/control/model.js')).then((m) => m.overview('sim')).catch(() => undefined); }, 2000).unref();

// The module library loads from the Nucleus export the first time it is found.
const libraryEmpty = (await db.query<{ n: number }>(`select count(*)::int as n from nucleus_module`)).rows[0].n === 0;
if (config.lookOnly) { /* the snapshot's library as it is */ }
else if (libraryEmpty && isNucleusDir(config.nucleusDir)) {
  const t0 = Date.now();
  importNucleus(config.nucleusDir)
    .then((r) => app.log.info({ ...r, ms: Date.now() - t0 }, 'Module library imported from the Nucleus export'))
    .catch((err) => app.log.error(err, 'Module library import failed'));
} else if (libraryEmpty) app.log.info(`Module library empty: no Nucleus export at ${config.nucleusDir} (set SKU_NUCLEUS_DIR)`);
