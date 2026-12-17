// npm run serve: v2's server and its screens on 127.0.0.1:4192 over the store in .data/store (or V2_STORE), holding it open.
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { Store } from '@v2/store';
import { createServer, makeToken } from './server.ts';
import { spacecraftPostRoutes, spacecraftRoutes } from './spacecraft.ts';

const ROOT = path.resolve(import.meta.dirname, '../../..');
const STORE_DIR = process.env.V2_STORE ?? path.join(ROOT, '.data/store');
const PORT = Number(process.env.V2_PORT ?? 4192);
// on V2's Postgres when V2_DATABASE_URL says (npm run serve:pg), else the PGlite store in the folder; the token and the
// media stay in .data either way
const store = await Store.open(process.env.V2_DATABASE_URL ?? STORE_DIR);
const token = makeToken(path.join(path.dirname(STORE_DIR), 'token'));
const MODELS = process.env.V2_MODELS === 'off' ? null : process.env.V2_MODELS ?? path.join(path.dirname(STORE_DIR), 'models');
const spacecraft = await spacecraftRoutes(store, { models: MODELS });
const app = createServer({
  store, port: PORT, token, bundle: path.join(ROOT, 'dist/v2-engine.js'), routes: spacecraft, postRoutes: spacecraftPostRoutes(store),
  web: path.join(ROOT, 'packages/web/dist'), media: path.join(path.dirname(STORE_DIR), 'media'),
  // the 3D platform's kept models (docs/3d-platform.md); V2_MODELS=off switches it off
  ...(MODELS ? { models: MODELS } : {}),
});
const port = await app.listen();
console.log(JSON.stringify({ msg: 'SKU Creator V2 listening', screens: `http://127.0.0.1:${port}/`, store: store.where, latest: await store.latestId() }));
// the Items list and SpaceCraft's patch worked out now, not on the first screen or canvas to ask
const t0 = performance.now();
app.warm().then(() => spacecraft['/spacecraft/status']()).then(() => console.log(JSON.stringify({ msg: 'warm', ms: Math.round(performance.now() - t0) })))
  .catch((e) => console.error(JSON.stringify({ msg: 'warming failed', error: String((e as Error).message) })));
// a backup a day while V2 runs on its Postgres (npm run pg:backup, the last 14 kept in .data/backups): one now if the last
// is more than 20 hours old, then every 24 hours, in its own process so the server keeps answering
if (process.env.V2_DATABASE_URL && !process.env.V2_NO_BACKUP) {
  const DIR = path.join(ROOT, '.data/backups');
  const last = () => (fs.existsSync(DIR) ? fs.readdirSync(DIR).filter((d) => d.startsWith('v2-') && fs.existsSync(path.join(DIR, d, 'manifest.json'))).map((d) => fs.statSync(path.join(DIR, d)).mtimeMs) : []).reduce((a, b) => Math.max(a, b), 0);
  const backup = () => {
    const c = spawn(process.execPath, ['--import', 'tsx', path.join(ROOT, 'tools/pg-backup.ts')], { cwd: ROOT, stdio: ['ignore', 'pipe', 'pipe'] });
    let out = '';
    c.stdout.on('data', (b) => (out += b)); c.stderr.on('data', (b) => (out += b));
    c.on('close', (code) => console.log(JSON.stringify({ msg: code === 0 ? 'backed up' : 'backup failed', detail: out.trim().split('\n').pop() })));
  };
  if (Date.now() - last() > 20 * 3600_000) setTimeout(backup, 60_000);
  setInterval(backup, 24 * 3600_000).unref();
}
const stop = async () => { await app.close(); await store.close(); process.exit(0); };
process.on('SIGINT', stop);
process.on('SIGTERM', stop);
