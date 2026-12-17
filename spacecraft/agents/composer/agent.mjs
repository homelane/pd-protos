// The space composer (PD, 13 Dec 2026: "We should look at the space, analyse the space, apply the LLM's intelligence, and
// then start putting the units together, not just put them very quickly"). SpaceCraft v3 measures a room (its walls, what
// stands where, the doors and windows, the home's size, the room's budget, the look) and lists the parts its catalogue
// can build there (prototype-3/js/space_composer.js); Claude reads that and composes the room: for the living room, the TV
// wall as columns of parts, left to right, and the seating. v3 lays it with its own placement and checks it; anything it
// can't lay is refused with why. Claude only proposes: it never writes to a design.
//
// A look is mostly colour (PD, 13 Dec 2026: "the same structure ... can very well apply in Japandi, Indian Classic, or
// Indian Minimal. Those are defined primarily by the colours"): Claude composes the structure from the space and names
// each part's finish only as main, second or accent; the look fills those in.
//
// Since 14 Dec 2026 (PD: "Just have it pick from these 10, and then we should allow the composition edits"): Claude picks
// one of PD's ten TV walls (prototype-3/js/tv_wall_rules.js TEN) and may edit it with the edits a laid wall takes
// (TVW.EDITS); v3 makes the edits by the builder's rules and lays it as a wall from the builder.
//
// Claude: the harness's model and key, one call (and one retry when its answer doesn't hold), every call in the spend
// ledger under 'space-composer'. Caps, checked before each call: $1.50 a composition (SC_COMPOSE_CAP_USD) and the agents'
// total (SC_AGENTS_CAP_USD). Claude's picks on 13 Dec 2026; changing them is PD's.
import { mkdirSync, writeFileSync, readdirSync, readFileSync, existsSync } from 'node:fs'
import path from 'node:path'
import crypto from 'node:crypto'
import { claude, costOf, mayCall, record } from '../harness/claude.mjs'
import { DATA } from '../harness/store.mjs'

export const NAME = 'space-composer'
export const MODEL = 'claude-opus-5-5'
export const RUN_CAP = Number(process.env.SC_COMPOSE_CAP_USD || 1.5)
const DIR = path.join(DATA, 'compose')

const SYSTEM = `You are SpaceCraft's space composer: an interior designer at HomeLane (home interiors, India) composing a living room's TV wall before its units are laid. SpaceCraft has measured the room. The TV wall is always one of PD's ten (space.ten): ten modern TV walls from PD's own reference photos, the look every wall keeps to (a long floating console with a glow under it, warm wood with beige, cream or stone, a wood or stone strip floor to ceiling at one side or both, lit open shelves at the side, the TV always left clear). You pick the one that suits this space, home, look and budget, and you may adjust it with the edits a laid wall takes (space.edits). SpaceCraft fits it to the wall by its rules, lays it with real catalogue units, prices it and checks it.

How to think:
- Read the space first: how long the wall is and how much of it is clear, where the doors, windows and walkways are, how far the seating is from the wall, how big the home is, the look, and what the TV wall's budget allows. Say what you see in two to four sentences.
- Pick from the ten only. Each is listed with its parts. Each is fitted to this wall automatically (it stretches or shrinks across, keeps its TV, and drops a side piece if it can't fit), so pick by character and proportion, not by its drawn size: a short or broken wall suits a one-sided wall (storage or a strip on one side); a long wall in a big home suits a symmetrical one.
- Edit only where the space or the look asks for it, and say why: move the shelves (their side, height, width), change the console's fronts (drawers are the most versatile; else doors hinged at the bottom or the top, or open), change the panel behind the TV (its shape, surface, finish), lay a panel on the panel, change the flanks, or the finishes to suit the look's colours. Keep the TV clear: nothing over it but a shelf at least 150 mm above. No white and no black. Fewer edits are better; none is fine.
- Budget: home.tv_wall_budget_inr is what the whole home's woodwork leaves for this TV wall at list price. A wall with tall storage on both sides costs more than one with a strip and shelves on one side; prefer the leaner of two that suit when the budget is tight, and say what you'd add with more.
- Seating: say the sofa arrangement the room takes, how far it sits from the TV wall, and the rug's size in mm (a rug the front legs of the seating stand on).

Answer with one JSON object and nothing else:
{
  "read": "what you see in the space, 2 to 4 sentences",
  "pick": "<the name of one of the ten, as listed>",
  "edits": [ { "path": "<a path from space.edits>", "value": <a value it takes> } ],
  "seating": { "arrangement": "...", "distance_mm": <from the TV wall to the sofa's front>, "rug_mm": [<width>, <depth>] },
  "why": "why this wall and these edits for this space and budget, 2 to 4 sentences",
  "with_more_budget": "what you'd add with more, or null"
}
Rules the answer must keep: pick is one of the ten's names exactly; every edit's path is in space.edits and its value is one of its choices, a number in its range, or one of space.finishes; edits may be an empty list.`

export function validate(c, space) {
  const errs = []
  if (!c || typeof c !== 'object') return ['not a JSON object']
  const names = (space.ten || []).map((w) => w.name)
  if (!names.includes(c.pick)) errs.push(`pick "${c.pick}" is not one of the ten: ${names.join(', ')}`)
  if (c.edits != null && !Array.isArray(c.edits)) errs.push('edits must be a list')
  for (const e of c.edits || []) {
    const f = (space.edits || {})[e && e.path]
    if (!f) { errs.push(`no edit "${e && e.path}"`); continue }
    if (f.choices && !f.choices.map(String).includes(String(e.value))) errs.push(`${e.path}: ${e.value} is not one of ${f.choices.join(', ')}`)
    if (f.min != null && !(Number(e.value) >= f.min && Number(e.value) <= f.max)) errs.push(`${e.path}: ${e.value} is outside ${f.min} to ${f.max}`)
    if (f.finishes && !(space.finishes || []).includes(e.value)) errs.push(`${e.path}: no finish "${e.value}"`)
  }
  if (c.seating && c.seating.rug_mm && !(Array.isArray(c.seating.rug_mm) && c.seating.rug_mm.length === 2)) errs.push('seating.rug_mm is [width, depth]')
  return errs
}

function parse(text) {
  const t = String(text || '').trim(), m = t.match(/\{[\s\S]*\}/)
  if (!m) return null
  try { return JSON.parse(m[0]) } catch { return null }
}

/** Compose a room. space: what v3 measured and the kinds it can build (js/space_composer.js read()). */
export async function compose(space, { home = null, by = null } = {}) {
  const id = `compose-${new Date().toISOString().replace(/[-:]/g, '').replace(/\..*$/, '').replace('T', '-')}-${crypto.randomBytes(2).toString('hex')}`
  const rec = { id, agent: NAME, home, by, room: space && space.room, started: new Date().toISOString(), usd: 0, tries: [] }
  const save = () => { mkdirSync(DIR, { recursive: true }); writeFileSync(path.join(DIR, `${id}.json`), JSON.stringify({ ...rec, space }, null, 1)) }
  const messages = [{ role: 'user', content: `The room, as SpaceCraft measured it, PD's ten TV walls and the edits a laid wall takes (JSON):\n\n${JSON.stringify(space, null, 1)}\n\nPick its TV wall.` }]
  let out = null
  for (let attempt = 0; attempt < 2 && !out; attempt++) {
    const ok = mayCall({ run: id, runCap: RUN_CAP }); if (!ok.ok) { rec.error = ok.why; break }
    const msg = await claude().beta.messages.create({
      model: MODEL, max_tokens: 16000,
      betas: ['server-side-fallback-2026-07-01', 'thinking-display-updates-2026-08-18'],
      thinking: { type: 'adaptive', display: 'updates' }, output_config: { effort: 'high' },
      system: SYSTEM, messages,
    })
    const usd = costOf(MODEL, msg.usage); rec.usd += usd
    record({ at: new Date().toISOString(), agent: NAME, run: id, model: msg.model || MODEL, usage: msg.usage, usd })
    const text = msg.content.filter((b) => b.type === 'text').map((b) => b.text).join('\n')
    const thinking = msg.content.filter((b) => b.type === 'thinking').map((b) => b.thinking || '').join('\n').trim()
    const c = parse(text), errs = c ? validate(c, space) : ['the answer was not one JSON object']
    rec.tries.push({ text, thinking: thinking || null, errors: errs, usd })
    if (!errs.length) { out = c; break }
    messages.push({ role: 'assistant', content: msg.content.filter((b) => b.type === 'text') })
    messages.push({ role: 'user', content: `That doesn't hold: ${errs.join('; ')}. Answer again with the whole JSON object, fixed.` })
  }
  rec.composition = out; rec.status = out ? 'composed' : 'failed'; rec.ended = new Date().toISOString()
  save()
  return { id, status: rec.status, composition: out, error: out ? null : (rec.error || (rec.tries.at(-1) || {}).errors?.join('; ') || 'no answer'), usd: +rec.usd.toFixed(3) }
}

/** What was composed: newest first, without the space. */
export function listCompositions(home) {
  if (!existsSync(DIR)) return []
  return readdirSync(DIR).filter((f) => f.endsWith('.json')).map((f) => { try { const { space, tries, ...r } = JSON.parse(readFileSync(path.join(DIR, f), 'utf8')); return r } catch { return null } })
    .filter((r) => r && (!home || r.home === home)).sort((a, b) => b.started.localeCompare(a.started))
}
