// V2's Postgres server on this Mac (PD, 7 Nov 2026: "let's move the backend to Postgres"; Postgres 17 from the
// embedded-postgres package, run from V2's own folder, nothing installed on the Mac). It listens on 127.0.0.1:4196 only,
// its data in .data/pg; its password is made once and kept in .data/pg.url with the URL V2 connects by (git ignores .data;
// never print it). Run it in a terminal tab and stop it with Ctrl-C, which stops Postgres cleanly.
//   npx tsx tools/pg.ts          start it (making it the first time), until Ctrl-C
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import EmbeddedPostgres from 'embedded-postgres';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DIR = path.join(ROOT, '.data/pg'), URL_FILE = path.join(ROOT, '.data/pg.url');
const PORT = Number(process.env.V2_PG_PORT ?? 4196);
const first = !fs.existsSync(path.join(DIR, 'PG_VERSION'));
let url = fs.existsSync(URL_FILE) ? fs.readFileSync(URL_FILE, 'utf8').trim() : null;
const password = url ? decodeURIComponent(new URL(url).password) : crypto.randomBytes(24).toString('base64url');
const pg = new EmbeddedPostgres({ databaseDir: DIR, user: 'v2', password, port: PORT, persistent: true, postgresFlags: ['-c', 'listen_addresses=127.0.0.1'], onLog: () => {} });
if (first) await pg.initialise();
await pg.start();
if (first) {
  await pg.createDatabase('v2');
  url = `postgres://v2:${encodeURIComponent(password)}@127.0.0.1:${PORT}/v2`;
  fs.writeFileSync(URL_FILE, url + '\n', { mode: 0o600 });
}
console.log(JSON.stringify({ msg: 'V2 Postgres listening', at: `127.0.0.1:${PORT}`, data: DIR, url_in: URL_FILE, first }));
const stop = async () => { await pg.stop(); process.exit(0); };
process.on('SIGINT', stop);
process.on('SIGTERM', stop);
setInterval(() => {}, 1 << 30);
