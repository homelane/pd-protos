// Claude for SpaceCraft's agents: the one outside service. The key is ANTHROPIC_API_KEY, else ~/.protos/claude.env (outside
// every project folder; PD, 11 Dec 2026: side work goes on the API key, not his plan). It is never logged, written or sent
// anywhere but Anthropic's API.
//
// Every call is written to the spend ledger (.data/claude-spend.jsonl: when, which agent and run, the model, its usage and
// what it cost at the list prices below). Two caps are checked before each call, never after: the run's own (each agent
// sets one) and the total over every run (SC_AGENTS_CAP_USD, $40 to start: Claude's pick on 12 Dec 2026, PD's to change).
import Anthropic from '@anthropic-ai/sdk'
import { appendFileSync, existsSync, mkdirSync, readFileSync } from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { DATA } from './store.mjs'

const KEY_FILE = path.join(os.homedir(), '.protos', 'claude.env')
function loadKey() {
  if (process.env.ANTHROPIC_API_KEY) return process.env.ANTHROPIC_API_KEY
  if (!existsSync(KEY_FILE)) return null
  for (const line of readFileSync(KEY_FILE, 'utf8').split('\n')) {
    const m = line.match(/^\s*ANTHROPIC_API_KEY\s*=\s*(.+?)\s*$/)
    if (m) return m[1].replace(/^['"]|['"]$/g, '')
  }
  return null
}
const KEY = loadKey()
export const hasKey = () => !!KEY
let client = null
export const claude = () => client || (client = new Anthropic({ apiKey: KEY, maxRetries: 3, timeout: 10 * 60 * 1000 }))

// $ per million tokens, Anthropic's list prices (the claude-api reference, cached 3 Nov 2026). A cache write for 5 minutes
// is 1.25 times input; a read is the model's cache-read price.
export const PRICES = {
  'claude-opus-5-5': { in: 4, out: 20, write: 5, read: 0.2 },
  'claude-sonnet-5-5': { in: 2, out: 10, write: 2.5, read: 0.1 },
  'claude-haiku-5-5': { in: 0.1, out: 0.5, write: 0.125, read: 0.01 },
}
export function costOf(model, u = {}) {
  const p = PRICES[model] || PRICES['claude-opus-5-5']
  return ((u.input_tokens || 0) * p.in + (u.output_tokens || 0) * p.out + (u.cache_creation_input_tokens || 0) * p.write + (u.cache_read_input_tokens || 0) * p.read) / 1e6
}

const LEDGER = path.join(DATA, 'claude-spend.jsonl')
export const TOTAL_CAP = Number(process.env.SC_AGENTS_CAP_USD || 40)
export function spent({ run } = {}) {
  if (!existsSync(LEDGER)) return 0
  let s = 0
  for (const l of readFileSync(LEDGER, 'utf8').split('\n')) { if (!l) continue; try { const e = JSON.parse(l); if (!run || e.run === run) s += e.usd || 0 } catch {} }
  return s
}
/** What was spent since an ISO time, by runs whose ids are in the set (all runs with no set). */
export function spentSince(iso, runs = null) {
  if (!existsSync(LEDGER)) return 0
  let s = 0
  for (const l of readFileSync(LEDGER, 'utf8').split('\n')) { if (!l) continue; try { const e = JSON.parse(l); if (e.at >= iso && (!runs || runs.has(e.run))) s += e.usd || 0 } catch {} }
  return s
}
export function record(e) { mkdirSync(DATA, { recursive: true }); appendFileSync(LEDGER, JSON.stringify(e) + '\n') }

/** Whether a call may go out: { ok, why }. Checked before every call. */
export function mayCall({ run, runCap }) {
  if (!KEY) return { ok: false, why: 'No Claude key: set ANTHROPIC_API_KEY or put it in ~/.protos/claude.env' }
  const total = spent()
  if (total >= TOTAL_CAP) return { ok: false, why: `The agents' total cap is reached: $${total.toFixed(2)} of $${TOTAL_CAP} (SC_AGENTS_CAP_USD)` }
  const mine = spent({ run })
  if (runCap && mine >= runCap) return { ok: false, why: `This run's cap is reached: $${mine.toFixed(2)} of $${runCap}` }
  return { ok: true }
}
