// Timeline: the plans saved in it (a quote and a move-in date worked back into a programme, with its verdict), read
// from its data file (TIMELINE_DATA to read another). The plan of record Timeline publishes is a Homebook plan.set
// event, already in ledger_event (v_plan_of_record). Customer names are not kept.
import { readFileSync, existsSync } from 'node:fs'
import path from 'node:path'
import { PROTOS } from '../db.mjs'
import { idOf } from '../load.mjs'

export const TIMELINE_PLANS = process.env.TIMELINE_DATA ? path.join(process.env.TIMELINE_DATA, 'plans.json') : path.join(PROTOS, 'Timeline Alterego/server/data/plans.json')
const day = (v) => (typeof v === 'string' && /^\d{4}-\d{2}-\d{2}/.test(v) ? v.slice(0, 10) : null)
const int = (v) => (v === null || v === undefined || v === '' || isNaN(Number(v)) ? null : Math.round(Number(v)))

export default {
  system: 'timeline',
  async run(L) {
    if (!existsSync(TIMELINE_PLANS)) { await L.issue('warn', `No Timeline plans file at ${TIMELINE_PLANS}`); return 'no plans file' }
    let plans
    try { plans = JSON.parse(readFileSync(TIMELINE_PLANS, 'utf8')) } catch (e) { await L.issue('error', `Timeline's plans file did not read: ${e.message}`); return 'unreadable' }
    const homes = new Set((await L.db.query('select id from home')).rows.map((r) => r.id)), ref = path.relative(PROTOS, TIMELINE_PLANS)
    for (const p of Array.isArray(plans) ? plans : []) {
      const run = p.lastRun || {}, homeId = p.customerId ? idOf('home', p.customerId) : null
      await L.upsert('timeline_plan', { id: idOf('tplan', p.id), customer_code: p.customerId || null, home_id: homeId && homes.has(homeId) ? homeId : null, name: p.name || null,
        quote_uuid: p.quoteUuid || null, version_label: p.versionLabel || null, move_in: day(p.moveIn), overrides: p.overrides && Object.keys(p.overrides).length ? p.overrides : null,
        compare_with: Array.isArray(p.compareWith) && p.compareWith.length ? p.compareWith : null, has_quote_copy: !!p.quoteSnapshot, run_today: day(run.today), tier: run.tier || null,
        programme_days: int(run.programmeDays), verdict: run.verdict == null ? null : typeof run.verdict === 'string' ? run.verdict : JSON.stringify(run.verdict),
        earliest_move_in: day(run.earliestMoveIn), slack_days: int(run.slackDays), stage: run.stage == null ? null : String(run.stage),
        created_at: p.createdAt || null, updated_at: p.updatedAt || null, src_ref: `${ref}#${p.id}`, raw: { ...p, customerName: undefined, quoteSnapshot: p.quoteSnapshot ? '(kept in Timeline)' : null } })
    }
    return `${(plans || []).length} saved plans`
  },
}
