// What the agents keep, as plain JSON in .data/ (never in git): the runs, the findings and the rule register.
//
//   runs/<id>/run.json         a run: its agent, what it looked at, when, its turns, its cost, how it ended
//   runs/<id>/transcript.jsonl every turn, the pictures as file names (never their bytes)
//   runs/<id>/shots/*.png      every picture the agent looked at: a finding's evidence
//   findings.json              every finding, kept across runs by its key (agent, subject, rule, room, units): a person's
//                              accept or dismiss stays when a later run finds it again; one a later run of the same
//                              subject no longer finds is marked "not found again"
//   rules.json                 the rule register: each rule acknowledged, proposed or put down, with who, when and why
//
// A rule's status and a finding's status change only by a named person (setRule, setFinding). The agent proposes rules
// and records findings; it never acknowledges, puts down, accepts or dismisses.
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync, renameSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import crypto from 'node:crypto'

const HERE = path.dirname(fileURLToPath(import.meta.url))
export const DATA = process.env.SC_AGENTS_DATA || path.resolve(HERE, '..', '.data')
const file = (n) => path.join(DATA, n)
const read = (n, d) => { try { return JSON.parse(readFileSync(file(n), 'utf8')) } catch { return d } }
const write = (n, v) => { mkdirSync(DATA, { recursive: true }); const f = file(n), t = f + '.tmp'; writeFileSync(t, JSON.stringify(v, null, 1)); renameSync(t, f) }
const now = () => new Date().toISOString()

/* ---------------- runs ---------------- */
export const runDir = (id) => path.join(DATA, 'runs', id)
export function newRun(agent, subject) {
  const id = `${new Date().toISOString().replace(/[-:]/g, '').replace(/\..*$/, '').replace('T', '-')}-${crypto.randomBytes(2).toString('hex')}`
  mkdirSync(path.join(runDir(id), 'shots'), { recursive: true })
  const run = { id, agent, subject, status: 'running', started: now(), turns: 0, usd: 0, findings: [], layers: { harness: 0, tool: 0, free: 0 }, log: [] }
  saveRun(run); return run
}
export function saveRun(run) { mkdirSync(runDir(run.id), { recursive: true }); writeFileSync(path.join(runDir(run.id), 'run.json'), JSON.stringify(run, null, 1)) }
export function getRun(id) { try { return JSON.parse(readFileSync(path.join(runDir(id), 'run.json'), 'utf8')) } catch { return null } }
export function listRuns() {
  const d = path.join(DATA, 'runs'); if (!existsSync(d)) return []
  return readdirSync(d).map(getRun).filter(Boolean).sort((a, b) => b.started.localeCompare(a.started))
}

/* ---------------- findings ---------------- */
export const findingKey = (f) => crypto.createHash('sha1').update(JSON.stringify([f.agent, f.subject, f.rule || f.what.slice(0, 60), f.room || '', [...(f.units || [])].sort()])).digest('hex').slice(0, 12)
export const listFindings = () => read('findings.json', [])
/** Records a run's findings: new ones open, ones found before keep their status; returns them with their ids. */
export function recordFindings(run, found, { rooms = null } = {}) {
  const all = listFindings(), out = []
  for (const f of found) {
    const key = findingKey(f), had = all.find((x) => x.key === key)
    if (had) { Object.assign(had, { ...f, status: had.status === 'gone' ? 'open' : had.status, lastRun: run.id, seen: (had.seen || 1) + 1, history: had.history }); out.push(had) }
    else { const n = { id: key, key, ...f, status: 'open', firstRun: run.id, lastRun: run.id, seen: 1, at: now(), history: [] }; all.push(n); out.push(n) }
  }
  // the same agent on the same subject no longer finds one: it is gone (a person's dismissal stays)
  const keys = new Set(out.map((f) => f.key))
  // rooms null: it looked at every room; [] : at none (a failed run); else the code checks every room, Claude only those
  const looked = (f) => !rooms ? true : rooms.length ? (f.layer === 'harness' || !f.room || rooms.includes(f.room)) : false
  for (const f of all) if (f.agent === run.agent && f.subject === run.subject && !keys.has(f.key) && f.status === 'open' && looked(f)) { f.status = 'gone'; f.history.push({ at: now(), by: run.agent, status: 'gone', why: `not found again in run ${run.id}` }) }
  write('findings.json', all); return out
}
export function setFinding(id, { status, by, why }) {
  if (!by || !String(by).trim()) throw new Error('A finding is accepted or dismissed by a named person')
  if (!['accepted', 'dismissed', 'open', 'fixed'].includes(status)) throw new Error(`No such status: ${status}`)
  const all = listFindings(), f = all.find((x) => x.id === id); if (!f) throw new Error('No such finding')
  f.status = status; f.history.push({ at: now(), by: String(by).trim(), status, why: why || '' }); write('findings.json', all); return f
}

/* ---------------- the rule register ---------------- */
// layer: 'harness' (checked by code, the same answer every time), 'tool' (an explicit rule the agent checks by looking,
// with its tools); a finding with no rule is 'free' (the agent's own judgement), and may come with a proposed rule.
export function listRules(agent) { const r = read('rules.json', []); return agent ? r.filter((x) => x.agent === agent) : r }
/** Seeds an agent's rules: a rule not in the register yet goes in as its seed says; one already there keeps its status. */
export function seedRules(agent, seeds) {
  const all = read('rules.json', []); let added = 0
  for (const s of seeds) if (!all.some((x) => x.agent === agent && x.id === s.id)) { all.push({ agent, ...s, history: [{ at: now(), by: 'seed', status: s.status, why: s.source || '' }] }); added++ }
  if (added) write('rules.json', all); return added
}
export function proposeRule(agent, { title, check, layer, why, run }) {
  const all = read('rules.json', [])
  const id = 'p-' + crypto.createHash('sha1').update(agent + title).digest('hex').slice(0, 8)
  const had = all.find((x) => x.agent === agent && x.id === id)
  if (had) { had.proposedAgain = (had.proposedAgain || 0) + 1; write('rules.json', all); return had }
  const r = { agent, id, title, check, layer: layer === 'harness' ? 'harness' : 'tool', status: 'proposed', source: `Proposed by the agent in run ${run}: ${why || ''}`.trim(), history: [{ at: now(), by: agent, status: 'proposed', why: why || '' }] }
  all.push(r); write('rules.json', all); return r
}
export function setRule(agent, id, { status, by, why }) {
  if (!by || !String(by).trim()) throw new Error('A rule is acknowledged or put down by a named person')
  if (!['acknowledged', 'put down', 'proposed'].includes(status)) throw new Error(`No such status: ${status}`)
  const all = read('rules.json', []), r = all.find((x) => x.agent === agent && x.id === id); if (!r) throw new Error('No such rule')
  r.status = status; r.history.push({ at: now(), by: String(by).trim(), status, why: why || '' }); write('rules.json', all); return r
}
