// The space planner (PD, 11 Dec 2026): once a home's plan is built and its first design laid, Claude looks at the living
// space's walls, allocates them (the seating wall, the TV across, the TV unit sized to the seating, storage, the extra
// seats), makes the moves through the canvas's own hands (prototype-3/js/space_planner_canvas.js), then reviews the plan as a
// picture against the principles (prototype-3/data/space_planner_principles.md) and revises, at most REVIEWS times. Code keeps every move
// honest: a move that leaves the space, hits a piece, or narrows a walkway or the main door is undone with the reason.
// What it can't do by a move comes back as suggestions for the designer. On SpaceCraft's own Claude key (not anyone's
// Claude plan); every call's tokens go to ~/.protos/spacecraft-planner/spend.jsonl.
//
//   node "SpaceCraft Alterego/engine/planner/run.mjs" --home <home.json> --out <dir>
//   node "SpaceCraft Alterego/engine/planner/run.mjs" --brief mehta --plan lakeside-3bhk --out <dir>
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import Anthropic from '../../prototype-4/external/node_modules/@anthropic-ai/sdk/index.mjs'
import { claudeKey } from '../../prototype-5/server/key.mjs'
import { pngs } from './draw.mjs'

const HERE = path.dirname(fileURLToPath(import.meta.url))
export const MODEL = process.env.SC_PLANNER_MODEL || 'claude-opus-5-5'
const REVIEWS = 2, MAX_CALLS = 24, TOKEN_CAP = Number(process.env.SC_PLANNER_TOKEN_CAP || 900_000)
const LEDGER = path.join(os.homedir(), '.protos', 'spacecraft-planner', 'spend.jsonl')
const V3 = path.resolve(HERE, '../../prototype-3')
const PRINCIPLES = fs.readFileSync(path.join(V3, 'data/space_planner_principles.md'), 'utf8')
const IN_CANVAS = fs.readFileSync(path.join(V3, 'js/space_planner_canvas.js'), 'utf8')

const wall = { type: 'string', description: 'a wall id from the sheet, like "Living cum dining:R"' }
const TOOLS = [
  { name: 'move_piece', description: 'Move a piece so its centre is at (x, y) ft, turned to face N, E, S or W. For a piece standing in the room (a chair, a centre table, a settee joining the group).',
    input_schema: { type: 'object', properties: { ref: { type: 'string' }, x: { type: 'number' }, y: { type: 'number' }, facing: { type: 'string', enum: ['N', 'E', 'S', 'W'] } }, required: ['ref', 'x', 'y', 'facing'] } },
  { name: 'put_against_wall', description: 'Stand a piece with its back against a wall, facing into the room, its centre `along` ft from the wall\'s start (the "from" end in the sheet). A TV unit brings its TV and panel with it.',
    input_schema: { type: 'object', properties: { ref: { type: 'string' }, wall, along: { type: 'number' } }, required: ['ref', 'wall', 'along'] } },
  { name: 'remove_piece', description: 'Take a piece out of the design (never one the customer liked: suggest that instead).',
    input_schema: { type: 'object', properties: { ref: { type: 'string' }, reason: { type: 'string' } }, required: ['ref', 'reason'] } },
  { name: 'resize_unit', description: 'Make a unit (a TV unit or storage) a new width in mm, centred where it is.',
    input_schema: { type: 'object', properties: { ref: { type: 'string' }, width_mm: { type: 'number' } }, required: ['ref', 'width_mm'] } },
  { name: 'add_storage', description: 'Add a catalogue storage unit against a wall, centred `along` ft from the wall\'s start. tall: a 1-shutter tall unit; tall_glass: a tall glass unit; low_drawers / low_unit / sideboard: low units.',
    input_schema: { type: 'object', properties: { kind: { type: 'string', enum: ['tall', 'tall_glass', 'low_drawers', 'low_unit', 'sideboard'] }, wall, along: { type: 'number' }, width_mm: { type: 'number' } }, required: ['kind', 'wall', 'along'] } },
  { name: 'add_table', description: 'Add a centre table in front of the sofa, at the rules\' gap from its front (the small one for a 2-seater). Give x and y to put it elsewhere in the group.',
    input_schema: { type: 'object', properties: { sofa: { type: 'string' }, size: { type: 'string', enum: ['small', 'regular'] }, x: { type: 'number' }, y: { type: 'number' } } } },
  { name: 'add_dining', description: 'Add a dining set: 6 seats (2 + 2 + 1 + 1: two chairs on each long side, one at each end), 4 or 2, centred at (x, y) ft, facing S (its long side across the room, west to east) or E (north to south). Code refuses it where it hits a piece, a wall, a door\'s clear floor or a walkway.',
    input_schema: { type: 'object', properties: { seats: { type: 'number', enum: [6, 4, 2] }, x: { type: 'number' }, y: { type: 'number' }, facing: { type: 'string', enum: ['S', 'E'] } }, required: ['seats', 'x', 'y', 'facing'] } },
  { name: 'fit_rug', description: 'Lay the living rug by the rule: under the sofa\'s front legs and the centre table. Call it after the seating is settled.',
    input_schema: { type: 'object', properties: {} } },
  { name: 'suggest', description: 'A suggestion for the designer, for what a move can\'t do (a different sofa, taking out a liked piece, a wall that needs a decision).',
    input_schema: { type: 'object', properties: { text: { type: 'string' } }, required: ['text'] } },
  { name: 'finish', description: 'Done with this round: the layout follows the principles as far as moves can take it.',
    input_schema: { type: 'object', properties: { summary: { type: 'string', description: 'what the layout is now, in 2 to 4 plain sentences' } }, required: ['summary'] } },
]
const SYSTEM = `You are SpaceCraft's space planner, an interior designer for Indian apartments. You plan the living space of a home
whose first design has been laid by rules: you read its walls, decide what each wall is for, and move the pieces so the
room works the way a good designer would lay it out. Then you look at the plan and correct what is still wrong.

Work in this order: (1) say in a few short lines how you allocate the walls (the seating wall, the TV wall, the TV unit's
size, where storage goes, where any extra seat goes, what you take out); (2) make the moves with the tools, one at a time,
reading each result: a move code refuses is undone, and its reason tells you why; (3) lay the rug with fit_rug once the
seating is settled; (4) call finish. Use suggest for anything a move can't do. Keep the customer's liked pieces.
Coordinates are feet from the space's north-west corner, x east, y south. Measure from the sheet, not by eye.

The principles:
${PRINCIPLES}`

const ACT = { move_piece: (i) => ({ op: 'move', ...i }), put_against_wall: (i) => ({ op: 'to_wall', ...i }), remove_piece: (i) => ({ op: 'remove', ...i }),
  resize_unit: (i) => ({ op: 'resize', ...i }), add_storage: (i) => ({ op: 'add_storage', ...i }), add_table: (i) => ({ op: 'add_table', ...i }), add_dining: (i) => ({ op: 'add_dining', ...i }), fit_rug: () => ({ op: 'fit_rug' }) }

function ledger(entry) { fs.mkdirSync(path.dirname(LEDGER), { recursive: true }); fs.appendFileSync(LEDGER, JSON.stringify(entry) + '\n') }
const img = (file) => ({ type: 'image', source: { type: 'base64', media_type: 'image/png', data: fs.readFileSync(file).toString('base64') } })
const brief = (checks) => checks.map((c) => `${c.ok === true ? 'PASS' : c.ok === false ? 'FAIL' : 'LOOK'} ${c.id}: ${c.what}`).join('\n')

/** Plans the living space of what is open in `engine` (engine/index.mjs). Writes before/after pictures and a report to `out`. */
export async function planLiving(engine, { out, title = 'the home', client, goal = '', log = () => {} } = {}) {
  const run = engine.run
  run(IN_CANVAS)
  run('SCPlanner.prepare()')
  fs.mkdirSync(out, { recursive: true })
  const key = claudeKey()
  if (!client && !key) throw new Error('No Claude key on this Mac (SpaceCraft Alterego/spacecraft-claude-key.js or ANTHROPIC_API_KEY).')
  client ||= new Anthropic({ apiKey: key })
  const sheet = () => run('SCPlanner.sheet()'), checks = () => run('SCPlanner.check()')
  const s0 = sheet(), c0 = checks()
  if (s0.error) throw new Error(s0.error)
  fs.writeFileSync(path.join(out, 'sheet-before.json'), JSON.stringify(s0, null, 1))
  const [p0] = await pngs([{ drawing: run(`(s, t) => SCPlanner.svg(s, t)`)(s0, `${title}: the living space as first laid`), file: path.join(out, 'plan-0-before.png') }])
  const report = { model: MODEL, title, rounds: [], moves: [], suggestions: [], usage: { input: 0, output: 0, cache_read: 0, calls: 0 }, checksBefore: c0 }
  const messages = [{ role: 'user', content: [img(p0), { type: 'text', text: `The plan above, and its sheet:\n${JSON.stringify(s0)}\n\nWhat code checked:\n${brief(c0)}\n\nAllocate the walls and lay out this living space.${goal ? '\n\nThis time, first of all: ' + goal : ''}` }] }]
  let calls = 0
  for (let round = 0; round <= REVIEWS; round++) {
    let finished = null
    while (!finished && calls < MAX_CALLS && report.usage.input < TOKEN_CAP) {
      // the principles and tools once, the conversation so far read from the cache on every call after the first
      messages.forEach((m) => Array.isArray(m.content) && m.content.forEach((c) => { if (c.cache_control) delete c.cache_control }))
      const lastMsg = messages[messages.length - 1]; if (Array.isArray(lastMsg.content) && lastMsg.content.length) lastMsg.content[lastMsg.content.length - 1].cache_control = { type: 'ephemeral' }
      const res = await client.messages.create({ model: MODEL, max_tokens: 16000, thinking: { type: 'adaptive' }, system: [{ type: 'text', text: SYSTEM, cache_control: { type: 'ephemeral' } }], tools: TOOLS, messages })
      calls++
      const u = res.usage || {}; report.usage.input += u.input_tokens || 0; report.usage.output += u.output_tokens || 0; report.usage.cache_read += u.cache_read_input_tokens || 0; report.usage.cache_write = (report.usage.cache_write || 0) + (u.cache_creation_input_tokens || 0); report.usage.calls = calls
      ledger({ at: new Date().toISOString(), what: 'planner', title, round, model: res.model, usage: u })
      messages.push({ role: 'assistant', content: res.content })
      const said = res.content.filter((b) => b.type === 'text').map((b) => b.text).join('\n').trim()
      if (said) { report.rounds[round] = ((report.rounds[round] || '') + '\n' + said).trim(); log(`[round ${round}] ${said.slice(0, 400)}`) }
      const uses = res.content.filter((b) => b.type === 'tool_use')
      if (!uses.length) { if (res.stop_reason === 'refusal') throw new Error('Claude declined'); break }
      const results = []
      for (const t of uses) {
        let r
        if (t.name === 'suggest') { report.suggestions.push(t.input.text); r = { ok: true, noted: true } }
        else if (t.name === 'finish') { finished = t.input.summary || ''; r = { ok: true } }
        else if (ACT[t.name]) { r = run(`(op => SCPlanner.act(op))`)(ACT[t.name](t.input)); report.moves.push({ round, tool: t.name, input: t.input, ok: r.ok, did: r.did, why: r.why }); log(`  ${t.name} ${JSON.stringify(t.input)} -> ${r.ok ? r.did : 'refused: ' + r.why}`) }
        else r = { ok: false, why: 'unknown tool' }
        if (ACT[t.name]) r.checks = checks().filter((c) => c.ok !== true).map((c) => `${c.ok === false ? 'FAIL' : 'LOOK'} ${c.id}: ${c.what}`)
        results.push({ type: 'tool_result', tool_use_id: t.id, content: JSON.stringify(r) })
      }
      messages.push({ role: 'user', content: results })
    }
    if (finished != null) report.rounds[round] = ((report.rounds[round] || '') + '\nSummary: ' + finished).trim()
    if (round === REVIEWS || calls >= MAX_CALLS || report.usage.input >= TOKEN_CAP) break
    // the review: the plan as it is now, looked at as a picture
    const s = sheet(), c = checks()
    const [pf] = await pngs([{ drawing: run(`(s, t) => SCPlanner.svg(s, t)`)(s, `${title}: after round ${round + 1}`), file: path.join(out, `plan-${round + 1}.png`) }])
    const failing = c.filter((x) => x.ok === false)
    messages.push({ role: 'user', content: [img(pf), { type: 'text', text: `Review round ${round + 1}. The plan as it is now, and its sheet:\n${JSON.stringify(s)}\n\nWhat code checked:\n${brief(c)}\n\nLook at the picture as a designer would. If anything still breaks the principles (${failing.length} checks fail), fix it with moves; if it already works, call finish straight away with no moves.` }] })
    if (!failing.length && round > 0) break
  }
  const s1 = sheet(), c1 = checks()
  fs.writeFileSync(path.join(out, 'sheet-after.json'), JSON.stringify(s1, null, 1))
  await pngs([{ drawing: run(`(s, t) => SCPlanner.svg(s, t)`)(s1, `${title}: the living space as the planner left it`), file: path.join(out, 'plan-9-after.png') }])
  report.checksAfter = c1
  fs.writeFileSync(path.join(out, 'report.json'), JSON.stringify(report, null, 2))
  return report
}
