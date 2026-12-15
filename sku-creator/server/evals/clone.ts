// Shared by the v1 agent evals: a throwaway copy of SKU Creator v1's store, never :4100 and never the real .data/pglite.
// Must be imported before anything from src/ (config.ts reads SKU_DATA_DIR and dotenv's .env when it first loads).
// The key is read from server/.env by the app's own config (dotenv); it is never printed here.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const SERVER_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SOURCE = path.join(SERVER_ROOT, '.data', 'pglite');
const lock = `${SOURCE}.lock`;
const alive = (pid: number) => { try { process.kill(pid, 0); return true; } catch (e) { return (e as NodeJS.ErrnoException).code === 'EPERM'; } };
if (fs.existsSync(lock)) {
  const pid = Number(fs.readFileSync(lock, 'utf8').trim()) || 0;
  if (pid && alive(pid)) throw new Error(`v1's store is open in process ${pid}; not copying a live PGlite folder. Stop that process first.`);
}
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'sku-v1-eval-'));
fs.cpSync(SOURCE, path.join(dir, 'pglite'), { recursive: true });
process.env.SKU_DATA_DIR = path.join(dir, 'pglite');
process.env.SKU_STORAGE_DIR = path.join(dir, 'storage');
process.env.SKU_AI = process.env.SKU_AI === 'fake' ? 'fake' : 'on';       // the real model unless told otherwise
process.chdir(SERVER_ROOT);                                               // dotenv reads server/.env from here
process.on('exit', () => { try { fs.rmSync(dir, { recursive: true, force: true }); } catch { /* temp */ } });
