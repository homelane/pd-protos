// The secret the page's tokens are signed with (a look's id, a room's sealed layout: prototype-5/server/public/looks.mjs),
// kept across restarts so a design a visitor shares still opens tomorrow. Imported first by server.mjs, before looks.mjs
// reads it. Kept outside every project (~/.protos/spacecraft-visitors/token-secret, readable by this user only), never
// committed, never sent. Only when the server itself is started (node server/server.mjs): tests keep a fresh one a run.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { homedir } from 'node:os'
import path from 'node:path'
import { randomBytes } from 'node:crypto'

const main = /server[\\/]server\.mjs$/.test(process.argv[1] || '')
if (main && !process.env.SC5_TOKEN_SECRET) {
  const dir = process.env.SC4X_HOME || path.join(homedir(), '.protos', 'spacecraft-visitors'), file = path.join(dir, 'token-secret')
  try {
    if (!existsSync(file)) { mkdirSync(dir, { recursive: true, mode: 0o700 }); writeFileSync(file, randomBytes(32).toString('hex'), { mode: 0o600 }) }
    process.env.SC5_TOKEN_SECRET = readFileSync(file, 'utf8').trim()
  } catch { /* a secret a run, as before: shared designs open until the next restart */ }
}
