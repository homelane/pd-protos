// Stage SKU Creator, look only (src/lookOnly.ts), into a folder outside ~/Downloads for SpaceCraft's live server to run at
// /catalogue (PD, 26 Oct 2026: "the look-only version through the tunnel", behind SpaceCraft's sign-in and access list).
// SpaceCraft's deploy/mac/stage.sh runs it on every live restart, so colleagues see the catalogue as at the last release.
//   npm run lookonly:stage -w server -- <folder>     default ~/.protos/sku-creator/live
// It lays the folder out as Protos is (SKU Creator Alterego/..., SpaceCraft Alterego/prototype-3/data/...), so the server's
// own paths hold; it copies the server and core as source with their packages, never server/.env, .data or storage; it
// builds the page with VITE_LOOK_ONLY at the base it is reached at; and from the running SKU Creator (it must be up) it
// takes the database as a snapshot, dumped by the server that holds it, and only the pictures look only may send.
// Nothing changes in the live folder until everything is ready: a failure leaves the copy that was there.
import { execFileSync, spawn } from 'node:child_process';
import fs from 'node:fs';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { API, authHeaders } from './lib/api.js';
import { lookOnlyCheck } from './look-only-check.js';

const SKU = path.resolve(import.meta.dirname, '../../..'), PROTOS = path.dirname(SKU), SC_DATA = path.join(PROTOS, 'SpaceCraft Alterego', 'prototype-3', 'data');
const OUT = path.resolve(process.argv[2] ?? path.join(os.homedir(), '.protos', 'sku-creator', 'live'));
const BASE = (process.env.SKU_LOOK_BASE ?? '/catalogue').replace(/\/$/, '');
const NEXT = `${OUT}.next`, APP = path.join(NEXT, 'SKU Creator Alterego');
const rsync = (args: string[]) => execFileSync('/usr/bin/rsync', ['-a', '--delete', '--exclude', '.DS_Store', ...args], { stdio: 'inherit' });
const step = (s: string) => console.log(`  ${s}`);

const up = await fetch(`${API}/api/meta`).then((r) => r.ok).catch(() => false);
if (!up) { console.error(`SKU Creator isn't running at ${API}: the look-only copy stays as it was. Start it (npm run up) and restart again.`); process.exit(2); }

console.log(`Staging SKU Creator, look only, at ${BASE} -> ${OUT}`);
fs.rmSync(NEXT, { recursive: true, force: true });
fs.mkdirSync(APP, { recursive: true });
// the copy that was there, so only what changed is copied again
if (fs.existsSync(OUT)) rsync([`${OUT}/`, `${NEXT}/`]);

step('the server and core, as source, with their packages');
rsync(['--exclude', '.env', '--exclude', '.data', '--exclude', 'storage', '--exclude', 'node_modules/.vite', '--exclude', 'node_modules/.cache',
  ...['package.json', 'node_modules', 'catalogues', 'db'].map((f) => path.join(SKU, f)), `${APP}/`]);
for (const d of ['server', 'packages/core']) {
  fs.mkdirSync(path.join(APP, d), { recursive: true });
  rsync(['--exclude', '.env', '--exclude', '.data', '--exclude', 'storage', '--exclude', '*.test.ts', ...['package.json', 'tsconfig.json', 'src'].map((f) => path.join(SKU, d, f)).filter((f) => fs.existsSync(f)), `${path.join(APP, d)}/`]);
}
step('the storefront, without its catalogue as text');
fs.mkdirSync(path.join(APP, 'storefront'), { recursive: true });
rsync(['--exclude', 'data/catalogue.txt', path.join(SKU, 'storefront', 'site'), `${path.join(APP, 'storefront')}/`]);
step('SpaceCraft\'s models and photos the storefront shows');
const scData = path.join(NEXT, 'SpaceCraft Alterego', 'prototype-3', 'data');
fs.mkdirSync(scData, { recursive: true });
rsync([path.join(SC_DATA, 'models'), path.join(SC_DATA, 'thumbs'), path.join(SC_DATA, 'hl_catalogue_release.json'), `${scData}/`]);

step(`the page, look only, at ${BASE}/`);
execFileSync(path.join(SKU, 'node_modules', '.bin', 'vite'), ['build', '--base', `${BASE}/`, '--outDir', path.join(APP, 'web', 'dist'), '--emptyOutDir'],
  { cwd: path.join(SKU, 'web'), stdio: 'inherit', env: { ...process.env, VITE_LOOK_ONLY: '1' } });

step('the catalogue: a snapshot from the running SKU Creator');
const data = path.join(NEXT, 'data'), store = path.join(data, 'storage');
fs.rmSync(data, { recursive: true, force: true });
fs.mkdirSync(store, { recursive: true });
const snap = await fetch(`${API}/api/lookonly/snapshot`, { method: 'POST', headers: authHeaders() });
if (!snap.ok) throw new Error(`the snapshot was refused: ${snap.status} ${await snap.text()}`);
fs.writeFileSync(path.join(data, 'catalogue.tar.gz'), Buffer.from(await snap.arrayBuffer()));
const { files } = await (await fetch(`${API}/api/lookonly/files`, { headers: authHeaders() })).json() as { files: string[] };
let copied = 0;
for (const k of files) {
  const from = path.join(SKU, 'server', 'storage', k);
  if (!fs.existsSync(from) || k.includes('..')) continue;
  fs.mkdirSync(path.dirname(path.join(store, k)), { recursive: true });
  fs.copyFileSync(from, path.join(store, k)); copied++;
}
const sync = await (await fetch(`${API}/api/catalogue/sync`)).json() as { last_release?: { no?: number; at?: string } | null };
fs.writeFileSync(path.join(NEXT, 'LOOKONLY.json'), `${JSON.stringify({ staged_at: new Date().toISOString(), base: BASE, release: sync.last_release?.no ?? null,
  release_at: sync.last_release?.at ?? null, pictures: copied, snapshot_mb: Math.round(fs.statSync(path.join(data, 'catalogue.tar.gz')).size / 1e5) / 10 }, null, 1)}\n`);

// the new copy, run on a spare port and crawled: it replaces the one colleagues see only if it sends nothing it should not
step('the new copy, run and checked for anything look only should not send');
const port = await new Promise<number>((res) => { const sv = net.createServer().listen(0, '127.0.0.1', () => { const p = (sv.address() as net.AddressInfo).port; sv.close(() => res(p)); }); });
const server = path.join(APP, 'server');
const child = spawn(process.execPath, ['--import', 'tsx', 'src/index.ts'], { cwd: server, stdio: 'ignore',
  env: { PATH: process.env.PATH, HOME: process.env.HOME, HOST: '127.0.0.1', PORT: String(port), LOG_LEVEL: 'warn', SKU_LOOK_ONLY: '1', SKU_LOOK_BASE: BASE,
    SKU_LOOK_SNAPSHOT: path.join(data, 'catalogue.tar.gz'), SKU_STORAGE_DIR: store, SKU_AI: 'off', CATALOGUE_SYNC_MINUTES: '0', ROSTER_LEDGER: 'off' } });
let verdict: { reads: number; problems: string[] } = { reads: 0, problems: ['it did not start'] };
try {
  for (let i = 0; i < 60; i++) { if (await fetch(`http://127.0.0.1:${port}/api/meta`).then((r) => r.ok).catch(() => false)) break; await new Promise((r) => setTimeout(r, 1000)); }
  verdict = await lookOnlyCheck(`http://127.0.0.1:${port}`);
} finally { child.kill('SIGTERM'); }
if (verdict.problems.length) {
  console.error(`Not staged: the new copy sends what look only should not (${verdict.problems.length}), so the copy colleagues see stays as it was. It is kept at ${NEXT} to look at.`);
  for (const p of verdict.problems.slice(0, 20)) console.error(`  ✗ ${p}`);
  process.exit(3);
}
console.log(`  checked: ${verdict.reads} reads, nothing it should not send`);

// all ready: the new copy takes the old one's place
fs.rmSync(`${OUT}.old`, { recursive: true, force: true });
if (fs.existsSync(OUT)) fs.renameSync(OUT, `${OUT}.old`);
fs.renameSync(NEXT, OUT);
fs.rmSync(`${OUT}.old`, { recursive: true, force: true });
console.log(`Staged: release ${sync.last_release?.no ?? '?'}, ${copied} pictures, the snapshot ${JSON.parse(fs.readFileSync(path.join(OUT, 'LOOKONLY.json'), 'utf8')).snapshot_mb} MB.`);
