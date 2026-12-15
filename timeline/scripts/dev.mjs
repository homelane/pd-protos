// Runs the API (5190, restarts on change) and the Vite dev server (5191, proxies /api) together.
import { spawn } from 'node:child_process';
import { createServer } from 'node:net';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');

// If a copy is already running, say so instead of failing with two stack traces.
const inUse = (port) => new Promise((resolve) => {
  const s = createServer().once('error', () => resolve(true)).once('listening', () => s.close(() => resolve(false)));
  s.listen(port, '127.0.0.1');
});
const busy = [];
for (const port of [5190, 5191]) if (await inUse(port)) busy.push(port);
if (busy.length) {
  console.log(`Port ${busy.join(' and ')} already in use. If Timeline Alterego is already running, open http://localhost:5191.`);
  console.log(`Otherwise stop whatever holds the port (lsof -nP -iTCP:${busy[0]} -sTCP:LISTEN) and run npm run dev again.`);
  process.exit(1);
}

const procs = [
  ['api', 'node', ['--watch', 'src/index.js'], join(root, 'server')],
  ['web', 'npx', ['vite'], join(root, 'web')],
].map(([name, cmd, args, cwd]) => {
  const p = spawn(cmd, args, { cwd, stdio: ['ignore', 'pipe', 'pipe'], env: process.env });
  const tag = (chunk) => chunk.toString().split('\n').filter(Boolean).map((l) => `[${name}] ${l}`).join('\n');
  p.stdout.on('data', (c) => console.log(tag(c)));
  p.stderr.on('data', (c) => console.error(tag(c)));
  p.on('exit', (code) => { console.log(`[${name}] exited ${code}`); shutdown(code ?? 0); });
  return p;
});
let down = false;
function shutdown(code) {
  if (down) return; down = true;
  for (const p of procs) if (!p.killed) p.kill('SIGTERM');
  process.exit(code);
}
process.on('SIGINT', () => shutdown(0));
process.on('SIGTERM', () => shutdown(0));
