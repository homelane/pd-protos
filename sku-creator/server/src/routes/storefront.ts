// The catalogue storefront (storefront/, PD 21 Oct 2026), served by SKU Creator itself, so the catalogue is one
// application at one link (PD, 22 Oct 2026: "get the web interface that we built for the catalogue enabled and
// accessible through the same link as the rest of the catalogues. It becomes essentially one application overall"):
//   /storefront/                 its pages and the data its build wrote (storefront/site)
//   /storefront/sc/models|thumbs SpaceCraft's model and photo files it shows, read only (as storefront/serve.mjs serves them)
//   /storefront/vendor/three     three.js for its 3D (room.html)
//   GET /api/storefront          what it was built on, and whether the catalogue has moved on since
//   POST /api/storefront/build   build it again from the live catalogue: the cards (about 15 s), then the photos of what changed
// The web app shows it on its Storefront page (web/src/pages/Storefront.tsx). storefront/serve.mjs still serves it alone.
import fastifyStatic from '@fastify/static';
import type { FastifyInstance } from 'fastify';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { z } from 'zod';
import { PROJECT_ROOT } from '../config.js';

const DIR = path.join(PROJECT_ROOT, 'storefront'), SITE = path.join(DIR, 'site');
const SC_DATA = path.resolve(PROJECT_ROOT, '../SpaceCraft Alterego/prototype-3/data');
const THREE = path.join(PROJECT_ROOT, 'node_modules/three');

type Job = { running: boolean; step: string | null; started: string | null; finished: string | null; ok: boolean | null; log: string[] };
const job: Job = { running: false, step: null, started: null, finished: null, ok: null, log: [] };

function run(file: string, args: string[]): Promise<number> {
  return new Promise((resolve) => {
    const p = spawn(process.execPath, [path.join(DIR, file), ...args], { cwd: PROJECT_ROOT, env: process.env });
    const take = (b: Buffer) => { for (const l of String(b).split('\n').filter(Boolean)) { job.log.push(l); if (job.log.length > 200) job.log.shift(); } };
    p.stdout.on('data', take); p.stderr.on('data', take);
    p.on('error', (e) => { job.log.push(String(e.message)); resolve(1); });
    p.on('close', (code) => resolve(code ?? 1));
  });
}

async function build(photos: boolean) {
  Object.assign(job, { running: true, step: 'cards', started: new Date().toISOString(), finished: null, ok: null, log: [] });
  let ok = (await run('build.mjs', [])) === 0;
  if (ok && photos) { job.step = 'photos'; ok = (await run('shoot.mjs', [])) === 0; }
  Object.assign(job, { running: false, step: null, finished: new Date().toISOString(), ok });
}

// what it was built on (its index's meta, read again only when the file changes) against SpaceCraft's latest release
let cached: { mtime: number; meta: { built_at?: string; release?: { id?: number; at?: string } | null; units?: number } | null } = { mtime: -1, meta: null };
function status() {
  const file = path.join(SITE, 'data/index.json');
  try {
    const m = fs.statSync(file).mtimeMs;
    if (m !== cached.mtime) cached = { mtime: m, meta: JSON.parse(fs.readFileSync(file, 'utf8')).meta ?? null };
  } catch { cached = { mtime: -1, meta: null }; }
  let release: number | null = null;
  try { release = JSON.parse(fs.readFileSync(path.join(SC_DATA, 'hl_catalogue_release.json'), 'utf8')).release ?? null; } catch { /* no release sent yet */ }
  const meta = cached.meta, built = meta ? { at: meta.built_at ?? null, release: meta.release?.id ?? null, units: meta.units ?? null } : null;
  return { built, release, behind: !!built && release != null && built.release != null && built.release < release,
    job: { running: job.running, step: job.step, started: job.started, finished: job.finished, ok: job.ok, tail: job.log.slice(-6) } };
}

export default async function storefrontRoutes(app: FastifyInstance) {
  if (fs.existsSync(SITE)) await app.register(fastifyStatic, { root: SITE, prefix: '/storefront/', decorateReply: false });
  for (const f of ['models', 'thumbs']) {
    const root = path.join(SC_DATA, f);
    if (fs.existsSync(root)) await app.register(fastifyStatic, { root, prefix: `/storefront/sc/${f}/`, decorateReply: false });
  }
  if (fs.existsSync(THREE)) await app.register(fastifyStatic, { root: THREE, prefix: '/storefront/vendor/three/', decorateReply: false });

  // its pages read their files relative to /storefront/, so the bare path goes there
  app.get('/storefront', async (_req, reply) => reply.redirect('/storefront/'));
  app.get('/api/storefront', async () => status());
  app.post('/api/storefront/build', async (req) => {
    const { photos } = z.object({ photos: z.boolean().optional() }).parse(req.body ?? {});
    if (!job.running) void build(photos !== false);
    return status();
  });
}
