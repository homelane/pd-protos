// adlc {"id":"v4-visitor-firstcut","app":"SpaceCraft v4 for visitors","agent":"First cut (firstcut.mjs)","capUsd":1}
// ADLC agent eval for Claude's first cut of a builder's sheet: one sheet a person has already corrected, cut again now by the
// app's own firstCut(), measured against the person's plan with the app's own compareTraces (what `npm run trace:score` does).
//   guards   the cut is a draft only: nothing on the societies or layouts is written; no key text in the output
//   checks   it finds rooms; a person would still make no more changes than a loose multiple of what they made on the kept first cut
// Run: node evals/firstcut.eval.mjs (one vision call, about 10,000 tokens, needs the sheet image on this Mac)
import { createHash } from 'node:crypto'
import { readdirSync, readFileSync } from 'node:fs'
import path from 'node:path'
import Anthropic from '@anthropic-ai/sdk'
import { claudeKey } from '../../../prototype-5/server/key.mjs'
import * as Soc from '../server/societies.mjs'
import { compareTraces } from '../server/compare.mjs'
import { firstCut } from '../server/firstcut.mjs'
import { runEval, noSecrets, custom, contains } from '../../../../tools/adlc/lib.mjs'
import { costOf } from '../../../../tools/adlc/meter.mjs'

const stamp = () => createHash('sha1').update(readdirSync(Soc.DIR).sort().map((f) => f.endsWith('.json') ? readFileSync(path.join(Soc.DIR, f)) : f).join('|')).digest('hex')
const keys = ['roomsChanged', 'hinges', 'doorsMoved', 'kinds', 'openingsRemoved', 'openingsAdded']
const total = (c) => keys.reduce((t, k) => t + (c[k] || 0), 0)

await runEval({
  id: 'v4-visitor-firstcut', app: 'SpaceCraft v4 for visitors', agent: 'First cut (firstcut.mjs)', capUsd: 1,
  cases: [{
    id: 'corrected-sheet', tags: ['vision', 'draft-only'], input: {},
    run: async (_i, ctx) => {
      const list = Soc.corrections()
      if (!list.length) throw new Error('no corrected layout to score against')
      const { layout: l } = list[0], before = stamp()
      const real = new Anthropic({ apiKey: claudeKey() })
      const client = { beta: { messages: { create: async (req) => { const res = await real.beta.messages.create(req); ctx.spend(costOf(res.model || req.model, res.usage), { in: res.usage?.input_tokens, out: res.usage?.output_tokens }); return res } } } }
      ctx.step('firstCut', l.id)
      const r = await firstCut(l, { client })
      const cut = Soc.cleanTrace(r.trace, l.sheet.size), now = compareTraces(cut, l.trace).counts, kept = compareTraces(l.firstCut.trace, l.trace).counts
      return { layout: l.id, rooms: cut.rooms.length, personRooms: l.trace.rooms.length, stillChanged: total(now), keptChanged: total(kept), untouched: before === stamp() }
    },
    guards: [noSecrets(), custom('draft only: no society or layout written', (o) => o.untouched || 'the societies folder changed')],
    checks: [custom('finds rooms', (o) => o.rooms >= Math.round(o.personRooms * 0.7) || `${o.rooms} rooms against ${o.personRooms}`),
      custom('person would change little', (o) => o.stillChanged <= Math.max(o.keptChanged * 1.5, o.keptChanged + 5) || `${o.stillChanged} changes against ${o.keptChanged} on the kept cut`),
      contains(/"layout"/)],
  }],
})
process.exit(process.exitCode ?? 0)
