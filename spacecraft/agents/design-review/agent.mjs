// The design review agent (PD, 12 Dec 2026): looks at a SpaceCraft design the way a senior designer would, by code and by
// eye, and says what is wrong and what a person should do about it. It never changes the design: it records findings, each
// with its evidence and a recommended action for a person, and it may propose a rule. People accept or dismiss findings and
// acknowledge or put down rules, by name.
//
// Its three layers (agents/README.md):
//   harness  code, before Claude: opens the design read-only, runs the code checks, records what they find, hands Claude a
//            brief; caps the spend and the turns; keeps the run, its pictures and its findings
//   tool     Claude, checking the written rules of the register by looking, through the tools below
//   free     Claude's own eye on what no rule covers yet, said as a finding under no rule (with a proposed rule if it should
//            become one)
import { readFileSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { openDesign } from '../harness/canvas.mjs'
import { runAgent } from '../harness/loop.mjs'
import { listRules, listRuns, proposeRule, recordFindings, runDir, saveRun, seedRules } from '../harness/store.mjs'
import { SEEDS } from './rules.mjs'

const HERE = path.dirname(fileURLToPath(import.meta.url))
const PROTOS = path.resolve(HERE, '..', '..', '..')
const RELEASE_CHECK = path.join(PROTOS, 'tools', 'release', 'design-check.js')
const CASES = path.join(PROTOS, 'SpaceCraft Alterego', 'engine', 'design-cases.json')
export const NAME = 'design-review'

function pastCases() {
  try { return JSON.parse(readFileSync(CASES, 'utf8')).map((c) => `- ${c.what}`).join('\n') } catch { return '(none read)' }
}

const SYSTEM = `You are SpaceCraft's design reviewer. SpaceCraft is HomeLane's home interior design tool: a designer (or anyone at HomeLane, or its software) lays out a home's modular units (kitchen base, wall, tall and loft units, wardrobes, TV units) and loose pieces (beds, sofas, tables, appliances) on a floor plan, and it is drawn in 3D. You review one design at a time, by looking at it the way an experienced HomeLane designer and a factory quality checker would, before it goes to a customer.

What you do
- You find what is wrong or missing in the design: what a customer, a site team or a factory would trip over. A missing handle, a loft drawn as a wall shutter, a chimney through the wall, a purifier far from the sink, a walkway blocked, a unit floating, a front that can't open.
- For each problem you record a finding with record_finding: what you saw, where (room, wall, the unit ids), why it matters, and the one action a person should take to fix it in SpaceCraft (say it as a designer would do it: "Replace m7 with a loft unit, push to open" / "Move the RO from m12 to the unit beside the sink, m3"). You never fix anything yourself and you have no tool that can change the design.
- Only record what you have seen in a picture or read in the units' numbers. Say how sure you are. A picture can mislead (a camera angle, a cut-away wall): when unsure, look again from another view before recording, or record it as "check" severity.

The rule register
- Rules are in three layers. Harness rules are checked by code before you start: their results are in your brief as findings already recorded; do not record them again. You may look at them in 3D and say in your summary if one looks wrong.
- Harness rules that were only proposed (no code checks them yet) you check by looking, like tool rules.
- Tool rules are written rules you check by looking. Check every acknowledged and proposed tool rule that applies to the rooms in the design. Cite the rule's id in the finding. If a rule is only proposed, the finding still counts; say nothing about its status.
- Rules that are put down: do not check them and do not record findings under them.
- Free findings are your own judgement on what no rule covers: record them with rule set to null. If what you found should be checked on every design from now on, also call propose_rule with a rule a person could acknowledge. Never propose a rule that is already in the register.

How to look
- Start with the plan of each room with units in it (look_plan), then its units (list_units), then 3D: an overview of the room, then each wall with units on it, at eye height (look_3d). Look closer wherever something seems off.
- Plan pictures: the top of the picture is the room's top wall (T), then right (R), bottom (B), left (L). Units are drawn from above; doors show their swing, windows are pale blue.
- Sizes are in millimetres. A kitchen base unit stands 850 mm to its top, 578 mm deep with its front; wall units hang from about 1,510 mm; lofts above them.
- Stay inside a budget of about 20 pictures for a home with one or two rooms; more rooms, more pictures, but never more than 40.

Severity
- must: a customer or the factory can't accept it (something missing, can't open, doesn't fit, unsafe, wrong by PD's rules).
- should: a designer would change it before showing the customer.
- check: you are not sure; a person should look.

When you have looked at everything, stop calling tools and write a short summary for the person who asked: how the design stands, the findings in order of what to fix first, and anything you could not check. Plain, short sentences; no em or en dashes.

Things that went wrong in SpaceCraft designs before (the design cases), as background for your eye:
${pastCases()}`

const room = { type: 'string', description: "The room's name, as list_rooms gives it" }
const TOOLS = [
  { name: 'list_units', description: "The units and pieces in one room: each one's id (m… for units, f… for pieces), code, name, role, the wall it stands on (T, R, B, L), its position from the room's top-left corner, its size and height above the floor in mm, its finish. Read it before looking in 3D, so you can name what you see.",
    input_schema: { type: 'object', properties: { room }, required: ['room'] },
    run: async ({ room: q }, ctx) => { const r = await ctx.page.eval(`SCReview.room(${JSON.stringify(q)})`); if (!r) return `No room called ${q}. Rooms: ${ctx.home.rooms.map((x) => x.room).join(', ')}`; ctx.layer('tool'); return JSON.stringify(r) } },
  { name: 'look_plan', description: 'A picture of the floor plan of one room from above (or of the whole home with no room given), as the designer sees it in 2D.',
    input_schema: { type: 'object', properties: { room: { ...room, description: "The room's name; leave out for the whole home" } } },
    run: async ({ room: q }, ctx) => ctx.picture(await ctx.page.eval(`SCReview.plan(${JSON.stringify(q || null)})`), `plan ${q || 'home'}`) },
  { name: 'look_3d', description: "A picture of one room in 3D. view 'overview': from above at an angle, the near walls cut away, everything in the room in view. view 'wall': standing in the room at eye height (1,600 mm), facing one wall (T, R, B or L), the way a customer sees it.",
    input_schema: { type: 'object', properties: { room, view: { type: 'string', enum: ['overview', 'wall'] }, wall: { type: 'string', enum: ['T', 'R', 'B', 'L'], description: "The wall faced, for view 'wall'" } }, required: ['room', 'view'] },
    run: async ({ room: q, view, wall }, ctx) => { if (view === 'wall' && !wall) return "view 'wall' needs a wall: T, R, B or L"; return ctx.picture(await ctx.page.eval(`SCReview.shot3D(${JSON.stringify(q)}, ${JSON.stringify(view)}, ${JSON.stringify(wall || null)})`, { timeoutMs: 120000 }), `3d ${q} ${view}${wall ? ' ' + wall : ''}`) } },
  { name: 'record_finding', description: 'Record one problem you found, for a person to act on. Never record a harness rule\'s finding again.',
    input_schema: { type: 'object', properties: {
      title: { type: 'string', description: 'The problem in a few words' },
      severity: { type: 'string', enum: ['must', 'should', 'check'] },
      rule: { type: 'string', description: "The rule's id from the register, or leave out for your own judgement" },
      room: { type: 'string' }, wall: { type: 'string', enum: ['T', 'R', 'B', 'L'] },
      units: { type: 'array', items: { type: 'string' }, description: 'The ids of the units or pieces involved (m…, f…)' },
      what: { type: 'string', description: 'What you saw, plainly, with the numbers that show it' },
      why: { type: 'string', description: 'Why it matters to the customer, the site or the factory' },
      action: { type: 'string', description: 'The one thing a person should do in SpaceCraft to fix it' },
      evidence: { type: 'array', items: { type: 'string' }, description: 'The picture names (from your looks) that show it' },
      confidence: { type: 'string', enum: ['high', 'medium', 'low'] },
    }, required: ['title', 'severity', 'room', 'what', 'action', 'confidence'] },
    run: async (f, ctx) => {
      const rule = f.rule ? ctx.rules.find((r) => r.id === f.rule) : null
      if (f.rule && !rule) return `No rule ${f.rule} in the register. Use a rule id from the register, or leave rule out for your own judgement.`
      if (rule && rule.status === 'put down') return `Rule ${rule.id} is put down: do not record findings under it.`
      // a harness rule with code behind it is the code's to find; one proposed for code that isn't written yet is checked by eye
      if (rule && rule.layer === 'harness' && /^in the code/.test(rule.source || '')) return `Rule ${rule.id} is checked by code and its findings are already recorded.`
      const layer = rule ? 'tool' : 'free'
      ctx.found.push({ agent: NAME, subject: ctx.home.id, layer, rule: rule ? rule.id : null, ruleStatus: rule ? rule.status : null, ...f, evidence: (f.evidence || []).filter((e) => ctx.shots.includes(e)) })
      ctx.emit({ kind: 'finding', title: f.title, severity: f.severity, layer })
      return `Recorded (${layer}${rule ? ', rule ' + rule.id : ''}).`
    } },
  { name: 'propose_rule', description: 'Propose a new rule for the register, from something you found that should be checked on every design. A person acknowledges it or puts it down.',
    input_schema: { type: 'object', properties: { title: { type: 'string', description: 'The rule, as one plain sentence' }, check: { type: 'string', description: 'How to check it: what to look at and what passes' }, layer: { type: 'string', enum: ['tool', 'harness'], description: "'harness' if code could check it from the units' numbers alone; else 'tool'" }, why: { type: 'string' } }, required: ['title', 'check', 'layer', 'why'] },
    run: async (p, ctx) => { const r = proposeRule(NAME, { ...p, run: ctx.run.id }); ctx.emit({ kind: 'rule', title: r.title }); return `Proposed as ${r.id}.` } },
]

export const DEF = { name: NAME, title: 'Design review', model: process.env.SC_REVIEW_MODEL || 'claude-opus-5-5', effort: 'high', runCap: Number(process.env.SC_REVIEW_CAP_USD || 4), maxTurns: 40, system: SYSTEM, tools: TOOLS, brief: (ctx) => ctx.brief }

/** The rooms whose contents changed since the home's last finished review (all of them with none before). */
export function changedRooms(homeId, rooms, notRun) {
  const last = listRuns().find((r) => r.subject === homeId && r.id !== notRun && r.status === 'done' && r.home && r.home.rooms && r.home.rooms.every((x) => x.print))
  if (!last) return { since: null, rooms: rooms.map((r) => r.room) }
  const was = new Map(last.home.rooms.map((r) => [r.room, r.print]))
  return { since: last, rooms: rooms.filter((r) => was.get(r.room) !== r.print).map((r) => r.room) }
}

/** Reviews one saved home. emit gets the live events. Returns the run.
 *  opts.trigger: 'asked' (a person pressed Review: every room) or 'auto' (v3 after the design settled: only the rooms
 *  changed since the last review; nothing changed, no Claude). */
export async function review(run, homeId, emit = () => {}, { trigger = 'asked', by = null } = {}) {
  run.trigger = trigger; if (by) run.by = by
  seedRules(NAME, SEEDS)
  const rules = listRules(NAME)
  const ctx = { run, emit, rules, found: [], shots: [], home: null, page: null }
  let design = null
  try {
    emit({ kind: 'note', text: `Opening ${homeId} in SpaceCraft v3, read-only` })
    design = await openDesign(homeId, { scripts: [RELEASE_CHECK, path.join(HERE, 'page.js')] })
    ctx.page = design.page
    const home = await design.page.eval('SCReview.home()'); ctx.home = { id: homeId, ...home }
    run.home = { rooms: home.rooms.map((r) => ({ room: r.room, type: r.type, units: r.units, pieces: r.pieces, print: r.print })) }
    const ch = changedRooms(homeId, home.rooms, run.id)
    const scope = trigger === 'auto' && ch.since ? ch.rooms : null
    run.scope = scope; saveRun(run)
    if (scope && !scope.length) { run.status = 'unchanged'; run.why = `Nothing changed since the review of ${ch.since.started.slice(0, 16).replace('T', ' ')}`; emit({ kind: 'note', text: run.why }); return run }
    if (scope) emit({ kind: 'note', text: `Changed since the last review: ${scope.join(', ')}` })

    // ---- harness: the code checks, recorded as they are ----
    const checks = await design.page.eval('SCReview.checks()')
    const codeFound = []
    for (const p of checks.release) if (!/^sc:/.test(p.rule)) codeFound.push({ agent: NAME, subject: homeId, layer: 'harness', rule: p.rule, title: p.what.slice(0, 90), severity: p.level === 'warn' ? 'should' : 'must', room: p.room || '', units: [], what: p.what, action: 'Fix as the check says (it is the release gate\'s own check).', confidence: 'high', evidence: [] })
    for (const i of checks.rules) codeFound.push({ agent: NAME, subject: homeId, layer: 'harness', rule: 'sc-rules', ruleRef: i.rule, title: i.title, severity: i.kind === 'must-have' ? 'must' : 'should', room: i.room || '', units: (i.units || []).filter(Boolean), what: i.what || i.title, action: i.fix || 'Fix it as SpaceCraft\'s design check says.', confidence: 'high', evidence: [] })
    run.layers.harness = codeFound.length; saveRun(run)
    emit({ kind: 'note', text: `Code checks: ${codeFound.length} finding${codeFound.length === 1 ? '' : 's'}` })

    // ---- the brief: what the harness knows, handed to Claude ----
    const active = rules.filter((r) => r.status !== 'put down')
    ctx.brief = [
      `Review the design of the saved home ${homeId}.`,
      `Rooms: ${home.rooms.map((r) => `${r.room} (${r.type || 'no type'}, ${r.widthMm} x ${r.depthMm} mm, ${r.units} units, ${r.pieces} pieces; doors and windows: ${r.openings.map((o) => `${o.type} on ${o.wall} ${o.widthMm} mm wide at ${o.fromCornerMm} mm`).join('; ') || 'none'})`).join('\n')}`,
      `\nThe rule register (id, layer, status: rule. how to check):\n${active.map((r) => `- ${r.id} [${r.layer}, ${r.status}] ${r.title}. ${r.check || ''}`).join('\n')}`,
      `\nWhat the code checks found, already recorded (do not record these again):\n${codeFound.map((f) => `- [${f.severity}] ${f.room ? f.room + ': ' : ''}${f.what}`).join('\n') || '- nothing'}`,
      scope ? `\nOnly ${scope.join(', ')} changed since the last review; look at ${scope.length > 1 ? 'those rooms' : 'that room'} alone and record findings only there. The other rooms were reviewed then.` : '',
      `\nNow look at the design and record what is wrong. Rooms with nothing in them need no look.`,
    ].join('\n')

    let n = 0
    ctx.layer = () => {}
    ctx.picture = async (dataUrl, caption) => {
      const [head, b64] = dataUrl.split(','), mime = /png/.test(head) ? 'image/png' : 'image/jpeg'
      const file = `${String(++n).padStart(2, '0')}-${caption.replace(/[^a-z0-9]+/gi, '-').toLowerCase().replace(/-+$/, '')}.${mime === 'image/png' ? 'png' : 'jpg'}`
      writeFileSync(path.join(runDir(run.id), 'shots', file), Buffer.from(b64, 'base64'))
      ctx.shots.push(file)
      return { images: [{ mime, data: b64, file }], text: `Picture saved as ${file} (cite it as evidence by this name).`, caption }
    }

    // ---- tool and free: Claude ----
    const out = await runAgent(DEF, ctx)
    run.status = out.ended; run.why = out.why
    run.summary = (run.log.filter((l) => !l.thinking).slice(-1)[0] || {}).text || ''
    const all = recordFindings(run, [...codeFound, ...ctx.found], { rooms: scope })
    run.findings = all.map((f) => f.id)
    run.layers.tool = ctx.found.filter((f) => f.layer === 'tool').length
    run.layers.free = ctx.found.filter((f) => f.layer === 'free').length
    run.shots = ctx.shots
    const refused = await design.refused()
    run.readOnly = { writesRefused: refused.length }
  } catch (e) {
    run.status = 'failed'; run.why = String(e.message || e).slice(0, 400)
    if (ctx.found.length) { const all = recordFindings(run, ctx.found, { rooms: [] }); run.findings = all.map((f) => f.id) }   // a failed run marks nothing gone
  } finally {
    if (design) await design.close()
    run.ended = new Date().toISOString(); saveRun(run)
    emit({ kind: 'done', status: run.status, why: run.why || '' })
  }
  return run
}
