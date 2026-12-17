// V2 run as a service on this Mac (PD, 7 Nov 2026: "production-ready"): its Postgres started if it isn't up (npm run pg's
// own way, in a child), the screens built, then the server on it, started again if it stops on a fault (at most 5 times
// in 10 minutes; then it stays down and says why). Ctrl-C stops the server, then the Postgres it started, cleanly.
//   npm start
import { spawn, type ChildProcess } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import pg from 'pg';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const URL_FILE = path.join(ROOT, '.data/pg.url');
// what the server and its Postgres say, also kept in .data/logs/v2-<day>.log (the last 30 days)
const LOGS = path.join(ROOT, '.data/logs');
fs.mkdirSync(LOGS, { recursive: true });
for (const f of fs.readdirSync(LOGS).filter((x) => /^v2-\d{4}-\d{2}-\d{2}\.log$/.test(x)).sort().slice(0, -30)) fs.rmSync(path.join(LOGS, f));
const log = (line: string) => fs.appendFileSync(path.join(LOGS, `v2-${new Date().toISOString().slice(0, 10)}.log`), line.endsWith('\n') ? line : `${line}\n`);
const say = (x: Record<string, unknown>) => { const l = JSON.stringify({ at: new Date().toISOString(), ...x }); console.log(l); log(l); };
const up = async () => { if (!fs.existsSync(URL_FILE)) return false; const c = new pg.Client({ connectionString: fs.readFileSync(URL_FILE, 'utf8').trim() }); try { await c.connect(); await c.end(); return true; } catch { return false; } };
const tsx = (file: string, env: Record<string, string> = {}) => {
  const c = spawn(process.execPath, ['--max-old-space-size=4096', '--import', 'tsx', path.join(ROOT, file)], { cwd: ROOT, stdio: ['ignore', 'pipe', 'pipe'], env: { ...process.env, ...env } });
  c.stdout!.on('data', (b: Buffer) => { process.stdout.write(b); log(b.toString()); });
  c.stderr!.on('data', (b: Buffer) => { process.stderr.write(b); log(b.toString()); });
  return c;
};

let db: ChildProcess | null = null, server: ChildProcess | null = null, stopping = false;
if (!(await up())) {
  say({ msg: "starting V2's Postgres" });
  db = tsx('tools/pg.ts');
  for (let i = 0; i < 60 && !(await up()); i++) await new Promise((r) => setTimeout(r, 500));
  if (!(await up())) { say({ msg: "V2's Postgres did not come up" }); db.kill('SIGINT'); process.exit(1); }
}
await new Promise<void>((ok, bad) => spawn(process.execPath, [path.join(ROOT, 'packages/web/build.mjs')], { cwd: ROOT, stdio: 'inherit' }).on('close', (c) => (c === 0 ? ok() : bad(new Error('the screens did not build')))));
const starts: number[] = [];
const run = () => {
  starts.push(Date.now());
  server = tsx('packages/server/src/main.ts', { V2_DATABASE_URL: fs.readFileSync(URL_FILE, 'utf8').trim() });
  server.on('close', (code, signal) => {
    server = null;
    if (stopping) return;
    // stopped on purpose (Ctrl-C reaches it too, and it closes cleanly): everything stops, nothing restarts
    if (code === 0 || signal === 'SIGINT' || signal === 'SIGTERM') return void stop();
    const recent = starts.filter((t) => Date.now() - t < 10 * 60_000).length;
    if (recent >= 5) { say({ msg: 'the server stopped 5 times in 10 minutes: left down', code }); return stop(1); }
    say({ msg: 'the server stopped: starting it again', code });
    setTimeout(run, 2000);
  });
};
run();
async function stop(code = 0) {
  if (stopping) return;
  stopping = true;
  if (server) { server.kill('SIGINT'); await new Promise((r) => server!.once('close', r)); }
  if (db) { db.kill('SIGINT'); await new Promise((r) => db!.once('close', r)); }
  process.exit(code);
}
process.on('SIGINT', () => void stop());
process.on('SIGTERM', () => void stop());
