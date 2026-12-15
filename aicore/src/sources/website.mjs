// The website (AEO Web Alterego): the steps visitors took towards becoming a lead (.data/leads.json) and what they did
// page by page (.data/events.jsonl), for HomeLane and for DesignCafe's build (.data-dc). Read from its files (WEBSITE_DATA
// to read another HomeLane folder). No phone number is kept, nor any other personal field. The estimates leads saw and
// the visits they booked are on Homebook (v_web_estimate, ledger_event).
import { readFileSync, existsSync } from 'node:fs'
import path from 'node:path'
import { PROTOS } from '../db.mjs'
import { idOf, hash } from '../load.mjs'
import { redact } from './homebook.mjs'

const WEB = path.join(PROTOS, 'AEO Web Alterego/web')
export const WEBSITE_DIRS = [{ brand: 'homelane', dir: process.env.WEBSITE_DATA || path.join(WEB, '.data') }, { brand: 'designcafe', dir: path.join(WEB, '.data-dc') }]
// free text a visitor typed (a callback question) loses anything that looks like a phone number or an email
const scrub = (v) => (typeof v === 'string' ? v.replace(/[\w.+-]+@[\w-]+\.[\w.]+/g, '(email)').replace(/(?:\+?\d[\s-]?){8,}/g, '(number)') : v)
const deep = (v) => (Array.isArray(v) ? v.map(deep) : v && typeof v === 'object' ? Object.fromEntries(Object.entries(redact(v)).map(([k, x]) => [k, deep(x)])) : scrub(v))

// leads.json is rewritten whole on every lead step: a read that lands mid-write is tried again
function readLeads(file) {
  for (let i = 0; i < 3; i++) { try { return JSON.parse(readFileSync(file, 'utf8')) } catch (e) { if (i === 2) throw e } }
}

export default {
  system: 'website',
  async run(L) {
    let leads = 0, events = 0, bad = 0
    for (const { brand, dir } of WEBSITE_DIRS) {
      if (!existsSync(dir)) continue
      const lf = path.join(dir, 'leads.json'), ef = path.join(dir, 'events.jsonl')
      if (existsSync(lf)) {
        let rows = []
        try { rows = readLeads(lf) } catch (e) { await L.issue('warn', `${brand}: leads.json did not read (${e.message})`); rows = [] }
        for (const r of Array.isArray(rows) ? rows : []) {
          if (!r || !r.at || !r.kind) continue
          const { phoneLast4, whatsapp, phone, ...keep } = r
          const id = idOf('weblead', brand, hash(keep).slice(0, 16))
          await L.upsert('web_lead_event', { id, brand, at: r.at, kind: r.kind, page: r.page || null, source: r.source ? deep(r.source) : null, detail: r.detail ? deep(r.detail) : null,
            src_ref: path.relative(PROTOS, lf), raw: null })
          leads++
        }
      }
      if (existsSync(ef)) {
        for (const line of readFileSync(ef, 'utf8').split('\n')) {
          if (!line.trim()) continue
          let e; try { e = JSON.parse(line) } catch (x) { bad++; continue }            // a line still being written
          if (!e.at || !e.event) continue
          await L.upsert('web_event', { id: idOf('webev', brand, hash(line).slice(0, 16)), brand, at: e.at, visitor: e.vid || null, session: e.sid || null, page: e.page || null, event: e.event,
            data: e.data && Object.keys(e.data).length ? deep(e.data) : null, ladder: Number.isFinite(e.ladder) ? e.ladder : null, top_persona: e.top || null, persona_mix: e.mix || null,
            src_ref: path.relative(PROTOS, ef) })
          events++
        }
      }
    }
    return `${leads} lead steps, ${events} page events${bad ? `, ${bad} unreadable lines skipped` : ''}`
  },
}
