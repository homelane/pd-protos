// The context file. Roster learns a version from the homes on the ledger, a person reads it and adopts it
// (choosing which rule changes to apply), and from then on the rules propose with it, every home that
// books gets the lessons that apply to it, and Intelligence answers with it in front of it. Versions are
// rows, never overwritten: a new version is learnt, an adopted one is retired when the next is adopted.
// The adopted version is also written to server/context/ROSTER-CONTEXT.md for anyone to read.
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { learnFrom, guidanceFrom, defaultApplied, guidanceFor } from '../../src/model/learn.js'
import { DB, appendRaw } from './book.js'
import { applyGuidance } from '../../src/model/planning.js'

const here = path.dirname(fileURLToPath(import.meta.url))
export const CONTEXT_DIR =
  process.env.ROSTER_CONTEXT ||
  (process.env.ROSTER_MODE === 'sandbox' ? path.join(here, '..', 'data', 'sandbox', 'context') : path.join(here, '..', 'context'))
export const CURRENT = { ctx: null }

export async function ensureContextTable(db) {
  await db.exec(`
    create table if not exists context_versions (
      version int primary key,
      at timestamptz not null default now(),
      basis jsonb not null,
      body jsonb not null,
      markdown text not null,
      status text not null default 'proposed',
      applied jsonb,
      guidance jsonb,
      decided_at timestamptz,
      decided_by text,
      note text,
      learnt_by text
    );
  `)
}
const rowOut = (r) =>
  r && {
    version: r.version,
    at: r.at,
    status: r.status,
    basis: r.basis,
    body: r.body,
    markdown: r.markdown,
    applied: r.applied,
    guidance: r.guidance,
    decidedAt: r.decided_at,
    decidedBy: r.decided_by,
    note: r.note,
    learntBy: r.learnt_by,
    offered: defaultApplied(r.body),
  }

export async function contextState(db) {
  const r = await db.query('select * from context_versions order by version')
  const all = r.rows.map(rowOut)
  return {
    adopted: all.find((x) => x.status === 'adopted') || null,
    latest: all[all.length - 1] || null,
    history: all.map((x) => ({
      version: x.version,
      at: x.at,
      status: x.status,
      lessons: x.body.lessons.length,
      homes: x.basis.homes.length,
      applied: x.applied,
      decidedAt: x.decidedAt,
      decidedBy: x.decidedBy,
      learntBy: x.learntBy,
    })),
  }
}

// The homes the loop learns from: every home with live events (the test set and any new home since).
export async function basisHomes(db) {
  const r = await db.query('select distinct order_id from events order by order_id')
  return r.rows.map((x) => x.order_id).filter((id) => DB.book.byId[id])
}

export async function learn(db, { by = null } = {}) {
  const ids = await basisHomes(db)
  if (!ids.length) return { ok: false, reason: 'No homes on the ledger to learn from yet. Run the showcase first.' }
  const last = (await db.query('select * from context_versions order by version desc limit 1')).rows[0]
  const adopted = (await db.query(`select * from context_versions where status = 'adopted'`)).rows[0]
  const prior = adopted || last ? { version: last.version, body: (adopted || last).body } : null
  const ctx = learnFrom(
    ids.map((id) => DB.book.byId[id]),
    { prior, basisLabel: ids.every((id) => /^Ben-T-/.test(id)) ? 'the test set' : 'the ledger' }
  )
  await db.query(`insert into context_versions (version, basis, body, markdown, status, learnt_by) values ($1,$2,$3,$4,'proposed',$5)`, [
    ctx.version,
    JSON.stringify(ctx.body.basis),
    JSON.stringify(ctx.body),
    ctx.markdown,
    by,
  ])
  return { ok: true, version: ctx.version, lessons: ctx.body.lessons.length, offered: defaultApplied(ctx.body) }
}

function adoptedMarkdown(x) {
  const applied = new Set(x.applied || [])
  const withRule = x.body.lessons.filter((l) => l.applies)
  return [
    x.markdown,
    '',
    '## Adopted',
    '',
    `Version ${x.version} adopted ${String(new Date(x.decidedAt).toISOString()).slice(0, 10)} by ${x.decidedBy || 'a person'}${x.note ? `: ${x.note}` : ''}.`,
    `Rule changes applied: ${
      withRule
        .filter((l) => applied.has(l.id))
        .map((l) => l.id)
        .join(', ') || 'none'
    }.`,
    `Offered, not applied: ${
      withRule
        .filter((l) => !applied.has(l.id))
        .map((l) => l.id)
        .join(', ') || 'none'
    }.`,
    '',
  ].join('\n')
}

export async function adopt(db, { version, lessons = null, by = null, note = null } = {}) {
  const r = (await db.query('select * from context_versions where version = $1', [Number(version)])).rows[0]
  if (!r) return { ok: false, reason: `No context version ${version}.` }
  if (!by) return { ok: false, reason: 'Say who adopts it: a person decides.' }
  const applied = lessons || defaultApplied(r.body)
  const unknown = applied.filter((id) => !r.body.lessons.some((l) => l.id === id && l.applies))
  if (unknown.length) return { ok: false, reason: `Not a rule change in version ${version}: ${unknown.join(', ')}` }
  const guidance = guidanceFrom(r.body, applied)
  await db.query(`update context_versions set status = 'retired' where status = 'adopted'`)
  await db.query(
    `update context_versions set status = 'adopted', applied = $2, guidance = $3, decided_at = now(), decided_by = $4, note = $5 where version = $1`,
    [r.version, JSON.stringify(applied), JSON.stringify(guidance), by, note]
  )
  await loadAdopted(db)
  return { ok: true, version: r.version, applied, guidance }
}

// Recheck what was written on each home's trail against the version it names. Where the lessons written
// differ from what that version, as adopted, gives the home today, a correction is appended as a new row
// naming the row it corrects. Nothing is edited.
export async function recheckApplied(db, { by = null } = {}) {
  const versions = Object.fromEntries(
    (await db.query('select * from context_versions where applied is not null')).rows.map((r) => [r.version, rowOut(r)])
  )
  const out = []
  for (const id of await basisHomes(db)) {
    const s = DB.book.byId[id]
    const last = s && s.contextApplied
    const v = last && versions[last.version]
    if (!v) continue
    const g = guidanceFor(s, v)
    const was = JSON.stringify(last.items.map((x) => x.text))
    if (!g || JSON.stringify(g.items.map((x) => x.text)) === was) continue
    const n = DB.ledger.forOrder(id).filter((e) => e.type === 'context.applied').length
    const r = await appendRaw(db, {
      orderId: id,
      source: 'rules',
      event: {
        id: `${id}-context-v${v.version}-c${n}`,
        type: 'context.applied',
        actor: { kind: 'system', ref: 'rules' },
        data: { version: v.version, items: g.items, corrects: last.eid },
        reason: `the earlier entry did not match what v${v.version} applies${by ? `; rechecked by ${by}` : ''}`,
      },
    })
    const dropped = last.items.filter((x) => !g.items.some((y) => y.text === x.text)).map((x) => x.text)
    const added = g.items.filter((x) => !last.items.some((y) => y.text === x.text)).map((x) => x.text)
    out.push({ orderId: id, corrects: last.eid, ok: r.ok, dropped, added })
  }
  return { ok: true, corrected: out }
}

export async function loadAdopted(db) {
  const r = (await db.query(`select * from context_versions where status = 'adopted'`)).rows[0]
  CURRENT.ctx = r ? rowOut(r) : null
  applyGuidance(r ? r.guidance : null, r ? r.version : null)
  if (r) {
    try {
      fs.mkdirSync(CONTEXT_DIR, { recursive: true })
      const md = adoptedMarkdown(CURRENT.ctx)
      fs.writeFileSync(path.join(CONTEXT_DIR, 'ROSTER-CONTEXT.md'), md)
      fs.writeFileSync(path.join(CONTEXT_DIR, `v${r.version}.md`), md)
    } catch (e) {
      console.warn('context file', e.message)
    }
  }
  return CURRENT.ctx
}
