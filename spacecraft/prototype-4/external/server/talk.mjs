// Talking with your home, in four steps (PD, 2 Nov 2026: "understand what the customer is asking and translate that into
// an action for the system that it basically confirms"):
//   1. Understand: Claude reads the message against their home and proposes changes with its tools, each a change
//      SpaceCraft can make (a room laid another way, a room used otherwise, a look, the plan flipped, a budget, the home
//      dressed again for how they live, photos to pick from, a room shown), or asks one question with choices when it
//      could mean more than one thing. It never changes the home itself, and a proposal the home can't take goes back to
//      it to correct.
//   2. Check: SpaceCraft makes each change on a copy of their design: whether it fits, what it adds or takes out, what
//      the woodwork comes to, whether it fits their budget.
//   3. Confirm: a card from that check, never from Claude's words: what changes, room by room, and the range before and
//      after. A small change (one room laid another way, a look, a room shown) is made at once, with an Undo on the
//      card; a bigger one (a room used otherwise, the whole home dressed again, a budget, the plan flipped, several
//      changes at once, anything taken out, the range moving by more than ₹1L, or Claude not sure what they meant)
//      waits on the card for their yes (PD agreed the split, 2 Nov 2026).
//   4. Apply: the page makes the change, shows the room and keeps it in the list of changes, each of which can be taken
//      back.
// Claude sees only what the visitor's page sees: the rooms, their sizes, what is in them, their layouts, the looks, the
// one ballpark and what they told us. No code, price, catalogue name or builder drawing reaches it, so none can reach the
// visitor; a reply that names money other than the ballpark (or the budget they gave) is replaced before it goes out.
import Anthropic from '@anthropic-ai/sdk'
import { claudeKey } from '../../../prototype-5/server/key.mjs'
import { QUESTIONS, KINDS, piecesOf, cleanAnswers, budgetOf, budgetWords } from './brief.mjs'

export const MODEL = process.env.SC4X_TALK_MODEL || 'claude-opus-5-5'
const EFFORT = process.env.SC4X_TALK_EFFORT || 'low'
const USES = ['bedroom', 'study', 'dressing', 'puja', 'store']
const LEVELS = ['essential', 'complete', 'luxe']
const ROUNDS = 3                 // a proposal the home can't take goes back to Claude to correct, at most this often
export const BIG_MOVE = 100_000  // a change that moves the woodwork range by more than this waits for their yes
const overBy = (b) => Math.min(50_000, b * 0.05)   // PD's rule: a design lands at most min(₹50,000, 5%) over the budget

const str = (description, extra = {}) => ({ type: 'string', description, ...extra })
const orNull = (schema, description) => ({ anyOf: [schema, { type: 'null' }], description })
const SURE = { type: 'boolean', description: 'false when what they said could mean something else, or you are choosing which room or which one for them: they are then asked before anything changes' }
const TOOLS = [
  { name: 'lay_out_room', strict: true, description: 'Propose laying one room out another way: a layout from that room\'s list in the home\'s details, by its number (0 is how it is laid now). A kitchen\'s shape (L, U, parallel, one wall, G), where a bedroom\'s bed and wardrobe go, how the living room\'s sofa and dining sit. SpaceCraft\'s design rules place everything; you only choose. Only rooms with a list can change.',
    input_schema: { type: 'object', additionalProperties: false, required: ['room', 'layout', 'sure'], properties: { room: str('the room id, like r3'), layout: { type: 'integer', description: 'the layout\'s number in that room\'s list' }, sure: SURE } } },
  { name: 'use_room_as', strict: true, description: 'Propose using a room for something else: a bedroom as a study, a dressing room, a puja room or a store, or back as a bedroom. The whole home is designed again around it.',
    input_schema: { type: 'object', additionalProperties: false, required: ['room', 'as', 'sure'], properties: { room: str('the room id, like r5'), as: str('what the room is for', { enum: USES }), sure: SURE } } },
  { name: 'try_look', strict: true, description: 'Propose a look: a whole-home look (scope home, a combination id), or a kitchen, wardrobe or TV-wall look (its look id) for every room of that kind, or for one room when room is given.',
    input_schema: { type: 'object', additionalProperties: false, required: ['scope', 'look', 'room', 'sure'], properties: { scope: str('home, kitchen, wardrobe or tv', { enum: ['home', 'kitchen', 'wardrobe', 'tv'] }), look: str('the id from the looks list'), room: orNull({ type: 'string' }, 'one room id, or null for every room of that kind'), sure: SURE } } },
  { name: 'flip_plan', strict: true, description: 'Propose showing the mirror image of the plan: the same layout as the flats on the other side of the tower. Proposed again, it flips back.',
    input_schema: { type: 'object', additionalProperties: false, required: ['sure'], properties: { sure: SURE } } },
  { name: 'set_budget', strict: true, description: 'Propose designing the whole home to a budget they give: for everything SpaceCraft puts in it (woodwork, furniture, appliances, curtains, ceilings, the design fee and GST). SpaceCraft keeps it within the top of the range and, when it comes in well under the bottom, finishes more of the home. Rupees: "under 20 lakh" is lo null, hi 2000000; "15 to 20 lakh" is lo 1500000, hi 2000000; "around 20 lakh" is lo 1800000, hi 2000000; "1.2 crore" is 12000000.',
    input_schema: { type: 'object', additionalProperties: false, required: ['lo', 'hi', 'sure'], properties: { lo: orNull({ type: 'integer' }, 'the least they want to spend, rupees, or null'), hi: { type: 'integer', description: 'the most they want to spend, rupees' }, sure: SURE } } },
  { name: 'change_brief', strict: true, description: 'Propose designing the whole home again from what they tell you about how they live: how finished it should be (level), how they cook, how they like the bedroom at night (sleep), who lives there (who, all of them). Null leaves that as it is. The home is dressed from HomeLane\'s catalogue by it: curtains, a false ceiling with cove light, a panelled TV wall, appliances, the wardrobes\' insides, a study desk.',
    input_schema: { type: 'object', additionalProperties: false, required: ['level', 'cook', 'sleep', 'who', 'sure'], properties: {
      level: orNull({ type: 'string', enum: QUESTIONS.level.options.map(([id]) => id) }, 'essential (kitchen, wardrobes, storage), complete (adds curtains, a false ceiling, a TV wall, furniture) or luxe (finest finishes, more rooms finished)'),
      cook: orNull({ type: 'string', enum: QUESTIONS.cook.options.map(([id]) => id) }, 'daily, bake (daily and baking), light (light meals) or rare'),
      sleep: orNull({ type: 'string', enum: QUESTIONS.sleep.options.map(([id]) => id) }, 'dark: curtains that block the light; soft: lighter curtains'),
      who: orNull({ type: 'array', items: { type: 'string', enum: QUESTIONS.who.options.map(([id]) => id) } }, 'everyone who lives there: couple, kids, parents, wfh (someone works from home), host (people over a lot)'), sure: SURE } } },
  { name: 'show_pieces', strict: true, description: 'Show them photos of one kind of thing from HomeLane\'s catalogue, under your reply, to say yes to: sofas, dining sets, coffee tables, easy chairs, beds (the main bedroom\'s), TV walls (tvwall: a TV unit with its panel, made as one design) or foyer units (foyer: shoe cabinets with a mirror or panel, fitted to the foyer\'s wall). They tap the one they like and the home is designed again with it, where it fits. Use it when they ask for another sofa, bed, table, chair, TV unit or foyer unit, or what else there is.',
    input_schema: { type: 'object', additionalProperties: false, required: ['kind', 'size'], properties: { kind: str('the kind', { enum: Object.keys(KINDS) }), size: orNull({ type: 'string', enum: ['small', 'large'] }, 'small: the most compact first; large: the biggest first; null: HomeLane\'s own first') } } },
  { name: 'show_room', strict: true, description: 'Show them a room in the 3D view beside this conversation: walk them into it at eye level (walk), or look into it from above (above). Room null with above shows the whole home from above. Nothing changes.',
    input_schema: { type: 'object', additionalProperties: false, required: ['room', 'how'], properties: { room: orNull({ type: 'string' }, 'the room id, or null for the whole home'), how: str('walk or above', { enum: ['walk', 'above'] }) } } },
  { name: 'ask_choice', strict: true, description: 'Ask them one short question with two to four short answers they can tap, when what they said could mean more than one thing (which bedroom? which kind of change?). Nothing changes until they answer.',
    input_schema: { type: 'object', additionalProperties: false, required: ['question', 'options'], properties: { question: str('the question, one short sentence'), options: { type: 'array', items: { type: 'string' }, description: 'two to four short answers, each a few words, as they would say it' } } } },
  { name: 'undo_change', strict: true, description: 'Put the home back as it was before the last change they made.',
    input_schema: { type: 'object', additionalProperties: false, required: [], properties: {} } },
  { name: 'confirm_change', strict: true, description: 'They said yes to the change waiting for them (the home\'s details say which): make it.',
    input_schema: { type: 'object', additionalProperties: false, required: [], properties: {} } },
  { name: 'drop_change', strict: true, description: 'They said no to the change waiting for them: leave the home as it is.',
    input_schema: { type: 'object', additionalProperties: false, required: [], properties: {} } },
]
const CHANGES = new Set(['lay_out_room', 'use_room_as', 'try_look', 'flip_plan', 'set_budget', 'change_brief'])
// the changes that always wait for their yes: each designs the whole home again
const WHOLE_HOME = new Set(['use_room_as', 'flip_plan', 'set_budget', 'change_brief'])

// a room's inside size, as the builder prints it: the plan runs on wall centre lines, half a 4.5 in wall each side
const ft = (mm) => { const i = Math.round((mm - 114) / 25.4); return `${Math.floor(i / 12)}'${i % 12}"` }
const lakh = (n) => `₹${(n / 1e5).toFixed(n % 1e5 ? 1 : 0)} lakh`
const L = (n) => `₹${(n / 1e5).toFixed(1).replace(/\.0$/, '')}L`

function systemOf(looks) {
  const line = (l) => `${l.id}: ${l.name}${l.moods?.length ? ` (${l.moods.join(', ')})` : ''}${l.white ? ' [white: only if they ask for white]' : ''}`
  return `You are SpaceCraft, HomeLane's home designer, talking with someone about their own home. Their floor plan is already drawn and designed, and they see it in 3D beside this conversation. Help them picture living in it and change it by talking.

How a change happens (four steps):
1. You understand what they want and propose it with your tools: one tool call for each change, several when they ask for several. You never change the home yourself.
2. SpaceCraft checks each change on their design: whether it fits, what it adds or takes out, what the woodwork comes to.
3. A card under your reply shows exactly what changes, from that check. A small change (one room laid another way, a look) is made at once, with an Undo on the card. A bigger one (a room used otherwise, the whole home dressed again, a budget, the plan flipped, several changes at once, anything taken out) waits on the card for their yes.
4. They make it, or not, on the card, or by telling you (confirm_change, drop_change).
So write one or two short sentences before your tool calls: what you understood ("A U-shaped kitchen, then.") or the answer to their question. Never say a change is done, never list what changes and never give its cost: the card does that, from the real result.
When what they said could mean more than one thing (which bedroom? a new look or a new layout?), ask with ask_choice instead of guessing; when you do choose for them, set sure to false.

How you talk:
- Short and warm, in plain words: at most three sentences. Plain text: no markdown, no bold, no lists. Indian English. Speak of their home ("your kitchen"), not "the plan". They may write in Hindi or Hinglish: understand it and answer in simple English.
- Ask about how they live (who lives there, cooking, guests, work from home, children, storage), not about materials. Never name a material, finish, board, hardware or brand: talk about colours and moods, and the looks by their names.
- Money: only the one range in the home's details, for the woodwork shown (cabinets, wardrobes, storage), with the design fee and GST, and the budget they gave you. Never a room's, a unit's or a look's price, never a discount, never a date. A HomeLane designer confirms the price after measuring.
- Say what you are unsure of. Never invent a size, a room or a fact about the building that is not in the home's details.

What you can change, only with your tools: a room laid out another way, from its list of layouts (lay_out_room), a room used for something else (use_room_as), a look (try_look), the plan flipped for the flats on the other side of the tower (flip_plan), a budget for the whole home (set_budget), photos of sofas, dining sets, coffee tables, easy chairs, beds, TV walls or foyer units to pick from (show_pieces), the home dressed again from how they live (change_brief), and back as it was before the last change (undo_change). Use HomeLane's own designs made as one where they fit: for another TV unit or TV wall, show_pieces tvwall; for a shoe rack or foyer unit, show_pieces foyer. A look only changes the colours of what is there; a different design (display units at the sides of the TV, a floating console, a statement wall, a tall shoe cabinet) is a photo to pick: show_pieces. Every piece in their home is from HomeLane's catalogue; describe a piece by what it is and its colour or shape, never by a name. This conversation is the only way they change a room's layout, so when they ask what a room could be, tell them its layouts by name. Show them (show_room) a room they ask to see.
What you cannot change: walls, doors, windows or room sizes, plumbing, adding or removing a room, a piece other than those kinds, a material or a brand. Say so kindly and offer "Talk to a designer", who plans that with them.

The looks (ids for try_look). White looks only when they ask for white, never first:
Whole-home looks: ${looks.combos.map(line).join('; ')}
Kitchen looks: ${looks.kitchen.map(line).join('; ')}
Wardrobe looks: ${looks.wardrobe.map(line).join('; ')}
TV-wall looks: ${looks.tv.map(line).join('; ')}`
}

/** The home as Claude reads it each turn: the society and layout, each room with its size and what is in it, what they
 *  told us, and a change waiting for their yes. */
export function homeText({ society, layout, design, uses, flip, now, looks, options = {}, answers = {}, pending = null }) {
  const nameOf = (fam, id) => (fam === 'combo' ? looks.combos : looks[fam])?.find((l) => l.id === id)?.name
  const lay = (ids) => { const o = ids.map((id) => options[id]).find(Boolean); return o && o.list.length > 1 ? `. Its layouts: ${o.list.map((n, i) => `${i} ${n}${i === 0 ? ' (as laid now)' : ''}`).join('; ')}` : '' }
  const key = (r) => (r.joins != null ? `${r.floor || 0}:j${r.joins}:${r.name}` : r.id)   // parts of one room (joined) once; two rooms the sheet names alike stay two
  const rooms = design.rooms.filter((r, i, all) => all.findIndex((x) => key(x) === key(r)) === i).map((r) => {
    const all = design.rooms.filter((x) => key(x) === key(r)), ids = all.map((x) => x.id), here = design.items.filter((i) => ids.includes(i.room)).map((i) => i.name)
    const counted = Object.entries(here.reduce((t, n) => ((t[n] = (t[n] || 0) + 1), t), {})).map(([n, k]) => (k > 1 ? `${k} x ${n.toLowerCase()}` : n.toLowerCase()))
    const notes = design.highlights.filter((h) => ids.includes(h.room)).map((h) => h.text)
    const big = all.reduce((m, x) => (x.w * x.d > m.w * m.d ? x : m), all[0])
    const size = all.length > 1 ? `in ${all.length} parts (an L or T shape), about ${Math.round(all.reduce((t, x) => t + (x.w - 114) * (x.d - 114), 0) / 92903)} sq ft, its largest part ${ft(big.w)} x ${ft(big.d)}` : `${ft(r.w)} x ${ft(r.d)}`
    const floor = design.floors ? `, ${(design.floors.find((f) => f.level === r.floor) || {}).name?.toLowerCase() || 'a floor'}` : ''
    return `${r.id} ${r.name} (${r.type}${floor}${uses[r.id] ? `, used as ${uses[r.id]}` : ''}): ${size}${counted.length ? `; has ${counted.join(', ')}` : '; empty'}${notes.length ? `. ${notes.join('. ')}` : ''}${lay(ids)}`
  })
  const bp = design.ballpark, budget = budgetWords(budgetOf(answers))
  const said = (q, v) => QUESTIONS[q].options.find(([id]) => id === v)?.[1]
  const told = [`how finished: ${said('level', answers.level || 'complete')}`, answers.who ? `who lives there: ${answers.who.map((w) => said('who', w)).join(', ')}` : null,
    answers.cook ? `cooking: ${said('cook', answers.cook)}` : null, answers.sleep ? `bedroom at night: ${said('sleep', answers.sleep)}` : null, budget ? `budget for the whole home: ${budget}` : null,
    answers.liked ? `photos they said yes to: ${Object.keys(answers.liked).map((k) => KINDS[k]?.name.toLowerCase()).filter(Boolean).join(', ')}` : null].filter(Boolean)
  const missed = (design.missed || []).map((k) => KINDS[k]?.name.toLowerCase()).filter(Boolean)
  return [
    `Society: ${society.name}${society.township ? `, ${society.township}` : ''}, ${society.locality}, ${society.city}.`,
    `Their layout: ${layout.name} (Type ${layout.type}), ${layout.bhk} BHK, carpet area ${layout.carpetSqft} sq ft${flip ? ', shown flipped (the mirror flats)' : ''}.${design.floors ? ` A villa on ${design.floors.length} floors (${design.floors.map((f) => f.name.toLowerCase()).join(' and ')}), each designed on its own, with a staircase between them; the 3D view shows one floor or the whole house.` : ''}`,
    `Looks on screen: ${looksLine(now, nameOf, design)}.`,
    `Woodwork range: ${bp ? `${lakh(bp.from)} to ${lakh(bp.to)}` : 'not worked out for this home'}.`,
    `What they told us: ${told.join('; ')}.${missed.length ? ` Liked but too big for the place it goes, so the home keeps one that fits: ${missed.join(', ')}.` : ''}`,
    ...(pending ? [`Waiting for their yes on the card: ${pending.label}. If they say yes (yes, go ahead, do it, haan, theek hai), confirm_change; if no, drop_change.`] : []),
    'Rooms:', ...rooms,
  ].join('\n')
}

// the looks on screen: the whole-home look, a family's look where it differs, a room's own
function looksLine(st, nameOf, design) {
  if (!st) return 'the first whole-home look'
  const out = [st.combo ? `whole home ${nameOf('combo', st.combo) || 'unknown'}` : 'the first whole-home look']
  for (const f of ['kitchen', 'wardrobe', 'tv']) if (st.family?.[f]) out.push(`${f} ${nameOf(f, st.family[f]) || 'unknown'}`)
  for (const [rid, m] of Object.entries(st.room || {})) for (const [f, id] of Object.entries(m)) out.push(`${design.rooms.find((r) => r.id === rid)?.name || rid} ${f} ${nameOf(f, id) || 'unknown'}`)
  return out.join('; ')
}
/** A look tried on the looks on screen, as the page applies it: a whole-home look starts afresh; a family's look goes on
 *  every room of that kind; a room's own on that room. */
export function withLook(st, look) {
  if (look.combo) return { combo: look.combo, family: {}, room: {} }
  const next = { combo: st.combo || null, family: { ...(st.family || {}) }, room: JSON.parse(JSON.stringify(st.room || {})) }
  if (look.roomId) next.room[look.roomId] = { ...(next.room[look.roomId] || {}), [look.family]: look.look }
  else { next.family[look.family] = look.look; for (const r of Object.values(next.room)) delete r[look.family] }
  return next
}

// the only money that goes out: the ballpark's two ends (the home's before this turn and after) and the budget they
// gave, as lakh. A sentence naming any other sum, or anything like a catalogue code, is taken out; markdown is taken off
export function safeReply(text, bps, budgets = []) {
  const sums = [...bps.filter(Boolean).flatMap((bp) => [bp.from, bp.to]), ...budgets.filter(Boolean).flatMap((b) => [b.lo, b.hi])].filter(Boolean)
  const say = (n, per) => String(Math.round((n / per) * 100) / 100)
  const ok = new Set([...sums.map((n) => `l${say(n, 1e5)}`), ...sums.filter((n) => n >= 1e7).map((n) => `c${say(n, 1e7)}`)])
  const unsafe = (t) => {
    // a sum: ₹ (or Rs, INR) and digits, or digits and lakh or crore; a range shares the unit of its second end (₹15 to 18 lakh)
    const money = [...t.matchAll(/(?:₹|\brs\.?(?=\s*\d)|\binr\b)\s*(\d[\d,]*(?:\.\d+)?)\s*(lakhs?|lacs?|l\b|crores?|cr\b|k\b)?(?:\s*(?:to|-|–|and)\s*(?:₹\s*)?(\d[\d,]*(?:\.\d+)?)\s*(lakhs?|lacs?|l\b|crores?|cr\b))?|\b(\d[\d,]*(?:\.\d+)?)\s*(lakhs?|lacs?|crores?)\b/gi)]
    const fine = (v, unit) => { v = String(Number(String(v).replace(/,/g, ''))); unit = (unit || '').toLowerCase(); return /^(lakhs?|lacs?|l)$/.test(unit) ? ok.has(`l${v}`) : /^(crores?|cr)$/.test(unit) ? ok.has(`c${v}`) : false }
    return money.some((m) => (m[5] ? !fine(m[5], m[6]) : m[3] ? !(fine(m[1], m[2] || m[4]) && fine(m[3], m[4])) : !fine(m[1], m[2])))
      || /\b[A-Z0-9]{2,}(?:-[A-Z0-9]+)+\b|\bSKU\b|\bhl_[a-z0-9_]+/.test(t)
  }
  const plain = String(text).replace(/\*\*([^*]+)\*\*/g, '$1').replace(/(^|\n)\s*[-*]\s+/g, '$1').replace(/(^|\n)#+\s*/g, '$1')
  const kept = plain.split(/(?<=[.!?])\s+/).filter((t) => !unsafe(t)).join(' ').trim()
  if (kept) return kept
  const bp = bps.filter(Boolean).pop()
  return bp ? `The woodwork you see comes to about ${lakh(bp.from)} to ${lakh(bp.to)}, with the design fee and GST. Your designer confirms the price after measuring.` : 'Your designer works out the price with you after measuring.'
}

// ---------------------------------------------------------------- 1. understand: Claude's proposal, checked as it comes
/** Whether a proposed tool call can be made on this home: null, or what is wrong (it goes back to Claude to correct). */
function problemOf(c, ctx) {
  const i = c.input || {}, room = (id) => ctx.current.design.rooms.find((r) => r.id === id)
  switch (c.name) {
    case 'lay_out_room': { const list = ctx.current.options?.[i.room]?.list || []
      if (!room(i.room)) return `No room ${i.room}: use a room id from the home's details.`
      if (!list.length) return 'That room keeps its layout: its walls, doors and windows leave no other way with room to walk around. Tell them so.'
      if (!Number.isInteger(i.layout) || i.layout < 0 || i.layout >= list.length) return `No layout ${i.layout} there: its layouts are numbered 0 to ${list.length - 1}.`
      if (i.layout === 0) return 'Layout 0 is how it is laid now. Tell them, or pick another.'
      return null }
    case 'use_room_as': { const r = room(i.room); if (!r) return `No room ${i.room}.`
      if (!USES.includes(r.type) && !ctx.state.uses[i.room]) return 'Only a bedroom, study, dressing room, puja room or store can be used for something else. Tell them so.'
      if ((ctx.state.uses[i.room] || r.type) === i.as) return `It is a ${i.as} already.`
      return null }
    case 'try_look': { const list = i.scope === 'home' ? ctx.looks.combos : ctx.looks[i.scope]
      if (!list?.some((l) => l.id === i.look)) return 'No such look: use an id from the looks list.'
      if (i.room && !room(i.room)) return `No room ${i.room}.`
      return null }
    case 'set_budget':
      if (!Number.isInteger(i.hi) || i.hi < 200_000 || i.hi > 200_000_000) return 'A budget is in rupees, from ₹2 lakh to ₹20 crore: 20 lakh is 2000000.'
      if (i.lo != null && (!Number.isInteger(i.lo) || i.lo < 0 || i.lo > i.hi)) return 'The least they want to spend must be under the most.'
      return null
    case 'change_brief': return ['level', 'cook', 'sleep', 'who'].some((k) => i[k] != null) ? null : 'Say what changes: level, cook, sleep or who.'
    case 'show_room': return i.room && !room(i.room) ? `No room ${i.room}.` : null
    case 'show_pieces': return KINDS[i.kind] ? (piecesOf(i.kind).length ? null : 'No photos of that kind just now.') : 'No such kind.'
    case 'ask_choice': return !String(i.question || '').trim() || !Array.isArray(i.options) || i.options.length < 2 || i.options.length > 4 || i.options.some((o) => !String(o).trim() || String(o).length > 60) ? 'Ask one short question with two to four short answers.' : null
    case 'undo_change': return ctx.back ? null : 'There is nothing to go back to.'
    case 'confirm_change': case 'drop_change': return ctx.pending ? null : 'No change is waiting for their yes.'
    case 'flip_plan': return null
    default: return 'No such tool.'
  }
}
// what a change is called on the card and in the list of changes
function labelOf(a, ctx) {
  const i = a.input, nameOf = (id) => ctx.current.design.rooms.find((r) => r.id === id)?.name || 'That room'
  switch (a.name) {
    case 'lay_out_room': return `${nameOf(i.room)}: ${ctx.current.options[i.room].list[i.layout]}`
    case 'use_room_as': return `${nameOf(i.room)} used as a ${i.as}`
    case 'try_look': { const scope = i.scope, list = scope === 'home' ? ctx.looks.combos : ctx.looks[scope], l = list.find((x) => x.id === i.look)
      return `${scope === 'home' ? 'Whole home' : i.room ? nameOf(i.room) : scope === 'tv' ? 'TV walls' : `${scope[0].toUpperCase()}${scope.slice(1)}s`} in ${l.name}` }
    case 'flip_plan': return ctx.state.flip ? 'The plan as drawn' : 'Flipped, as the mirror flats'
    case 'set_budget': return `Budget ${budgetWords({ lo: i.lo, hi: i.hi })}`
    case 'change_brief': return i.level ? QUESTIONS.level.options.find(([id]) => id === i.level)[1] : 'Designed for how you live'
    case 'undo_change': return 'Back to how it was'
    default: return ''
  }
}
async function understand({ client, system, messages, ctx }) {
  const plan = [], out = { text: '', show: null, offer: null, choices: null, pending: null, refused: false }
  for (let round = 0; round < ROUNDS; round++) {
    const res = await client.beta.messages.create({
      model: MODEL, max_tokens: 2000, betas: ['server-side-fallback-2026-07-01'], fallbacks: 'default',
      // the tools and the system prompt are the same every turn: cached; the home and the message are new each turn
      output_config: { effort: EFFORT }, system: [{ type: 'text', text: system, cache_control: { type: 'ephemeral' } }], tools: TOOLS, messages,
    }, { timeout: 45_000, maxRetries: 1 })   // a visitor waits for it: a slow answer gives way to a plain sorry (the route's 503)
    if (res.stop_reason === 'refusal') { out.refused = true; out.text = 'I can only help with designing your home here.'; return { plan: [], ...out } }
    messages.push({ role: 'assistant', content: res.content })
    out.text = res.content.filter((b) => b.type === 'text').map((b) => b.text).join('').trim() || out.text
    const calls = res.content.filter((b) => b.type === 'tool_use')
    if (res.stop_reason !== 'tool_use' || !calls.length) break
    const results = []
    for (const c of calls) {
      const why = problemOf(c, ctx)
      if (!why) {
        if (CHANGES.has(c.name) || c.name === 'undo_change') plan.push({ name: c.name, input: c.input, label: labelOf(c, ctx) })
        else if (c.name === 'show_room') out.show = { room: c.input.room || null, how: c.input.how === 'walk' && c.input.room ? 'walk' : 'above' }
        else if (c.name === 'show_pieces') { const all = piecesOf(c.input.kind), by = c.input.size === 'small' ? 1 : c.input.size === 'large' ? -1 : 0
          out.offer = { kind: c.input.kind, name: KINDS[c.input.kind].name, pieces: by ? [...all].sort((a, b) => by * ((a.area ?? a.w * a.d) - (b.area ?? b.w * b.d))) : all } }
        else if (c.name === 'ask_choice') out.choices = { question: String(c.input.question).trim(), options: c.input.options.map((o) => String(o).trim()) }
        else if (c.name === 'confirm_change' || c.name === 'drop_change') out.pending = c.name === 'confirm_change' ? 'yes' : 'no'
      }
      results.push({ type: 'tool_result', tool_use_id: c.id, content: why || 'Proposed: SpaceCraft checks it and shows them the card.', ...(why ? { is_error: true } : {}) })
    }
    // every call could be made: the proposal stands (no second call; the text came with it)
    if (results.every((r) => !r.is_error)) break
    messages.push({ role: 'user', content: results })
  }
  // a change proposed twice (a correction that repeats one already taken) counts once
  const seen = new Set(), uniq = plan.filter((a) => { const k = JSON.stringify([a.name, a.input]); if (seen.has(k)) return false; seen.add(k); return true })
  return { plan: uniq, ...out }
}

// ---------------------------------------------------------------- 2. check: each change made on a copy of the design
const clone = (o) => JSON.parse(JSON.stringify(o))
async function check(plan, ctx) {
  let st = clone(ctx.state), r = ctx.current, stale = false
  const notes = [], did = []
  let budget = null, raised = null
  for (const a of plan) {
    const i = a.input
    if (a.name === 'lay_out_room') {
      if (stale) { r = await ctx.design(st.uses, st.flip, null, st.layouts, st.answers); st.layouts = r.layouts; stale = false }
      // by its number in the list as the home is now (a step before it may have changed the list): by its name
      const want = ctx.current.options[i.room].list[i.layout], now = r.options?.[i.room]?.list || [], at = now.indexOf(want)
      if (at <= 0) { notes.push(at === 0 ? `${a.label.split(':')[0]} is laid that way already.` : `${a.label.split(':')[0]} can't be laid as "${want}" now.`); continue }
      const r2 = await ctx.design(st.uses, st.flip, { room: i.room, index: at }, st.layouts, st.answers)
      if (r2.said === 'done') { r = r2; st.layouts = r2.layouts; did.push(a) } else notes.push(`${a.label.split(':')[0]} can't be laid as "${want}": it doesn't fit with the room's doors and windows.`)
    } else if (a.name === 'use_room_as') { st.uses = { ...st.uses, [i.room]: i.as }; const base = ctx.current.design.rooms.find((x) => x.id === i.room)?.type; if (i.as === base) delete st.uses[i.room]; stale = true; did.push(a) }
    else if (a.name === 'try_look') { const room = i.room && ctx.current.design.rooms.find((x) => x.id === i.room); st.looks = withLook(st.looks, i.scope === 'home' ? { combo: i.look } : { family: i.scope, look: i.look, ...(room ? { roomId: room.id } : {}) }); did.push(a) }
    else if (a.name === 'flip_plan') { st.flip = !st.flip; st.layouts = {}; stale = true; did.push(a) }
    else if (a.name === 'change_brief') {
      const next = { ...st.answers }; for (const k of ['level', 'cook', 'sleep']) if (i[k]) next[k] = i[k]; if (Array.isArray(i.who)) next.who = i.who
      const clean = cleanAnswers(next); if (JSON.stringify(clean) === JSON.stringify(st.answers)) { notes.push('The home is designed that way already.'); continue }
      st.answers = clean; stale = true; did.push(a)
    } else if (a.name === 'set_budget') { st.answers = cleanAnswers({ ...st.answers, budgetRange: { lo: i.lo, hi: i.hi } }); budget = budgetOf(st.answers); stale = true; did.push(a) }
    else if (a.name === 'undo_change') { st = clone({ ...st, ...ctx.back }); stale = true; did.push(a) }
  }
  if (stale) { r = await ctx.design(st.uses, st.flip, null, st.layouts, st.answers); st.layouts = r.layouts || st.layouts }
  // a budget acts both ways: kept within its top (SpaceCraft's own fit), and well under its bottom, more of the home
  // finished, a level at a time, each as it comes without the budget, while it stays within the top
  let fits = null
  if (budget && r.payable != null) {
    const cap = budget.hi + overBy(budget.hi)
    for (let k = LEVELS.indexOf(st.answers.level || 'complete') + 1; budget.lo && r.payable < budget.lo && k < LEVELS.length; k++) {
      const free = clone(st.answers); free.level = LEVELS[k]; delete free.budgetRange; delete free.budget
      const plain = await ctx.design(st.uses, st.flip, null, st.layouts, free)
      if (plain.payable == null || plain.payable > cap) break
      st.answers = cleanAnswers({ ...st.answers, level: LEVELS[k] }); raised = LEVELS[k]
      r = await ctx.design(st.uses, st.flip, null, st.layouts, st.answers); st.layouts = r.layouts || st.layouts
    }
    fits = r.payable <= cap
  }
  return { state: st, result: r, did, notes, budget, fits, raised }
}

// ---------------------------------------------------------------- 3. the card: what changes, from the check
const lc = (s) => (/^[A-Z]{2}/.test(s) ? s : s[0].toLowerCase() + s.slice(1))
// a name already plural (curtains, blinds) is said as it is
const plural = (n, s) => (/[^s]s$/i.test(s) ? (n === 1 ? lc(s) : `${n} ${lc(s)}`) : n === 1 ? (/^[aeiou]/i.test(s) ? `an ${lc(s)}` : `a ${lc(s)}`) : `${n} ${lc(s).replace(/(s|sh|ch)$/, '$1e').replace(/y$/, 'ie')}s`)
const and = (xs) => (xs.length < 2 ? xs.join('') : `${xs.slice(0, -1).join(', ')} and ${xs[xs.length - 1]}`)
// what is in each room, by name: a light, a fan and the decor are counted with the room's dressing, not one by one
const QUIET = new Set(['decor', 'light', 'fan', 'ac', 'worktop'])
// the parts a unit is finished with (a filler, a loft's side panel and top): counted with the unit, not on their own
const PART = /^(filler|loft side|loft top|loft base|side panel|top filler|skirting|plinth|end panel)s?$/i
// a wardrobe or a loft is a run of units a visitor sees as one: said without a count
const RUN = /^(wardrobe|sliding wardrobe|loft)$/i
function contents(d) {
  const byRoom = new Map()
  for (const it of d.items) { if (QUIET.has(it.kind) || PART.test(it.name)) continue; const m = byRoom.get(it.room) || new Map(); m.set(it.name, (m.get(it.name) || 0) + 1); byRoom.set(it.room, m) }
  return byRoom
}
/** What changes from one design to another, as lines a visitor reads; and whether anything is taken out. */
export function diffOf(before, after, { looks, labels = [], budget = null, fits = null, raised = null, looksBefore = null, looksAfter = null } = {}) {
  const lines = [], b = before.design, a = after.design, room = (d, id) => d.rooms.find((r) => r.id === id)
  const name = (d, id) => { const r = room(d, id); if (!r) return 'A room'; const twin = d.floors && d.rooms.some((x) => x.name === r.name && x.floor !== r.floor); return twin ? `${r.name} (${(d.floors.find((f) => f.level === r.floor)?.name || '').toLowerCase()})` : r.name }
  let removed = false
  // rooms used otherwise
  for (const r of a.rooms) { const was = room(b, r.id); if (was && was.type !== r.type) lines.push(`${name(b, r.id)}: now a ${r.type}`) }
  // layouts: the one laid now, where it changed
  for (const [id, o] of Object.entries(after.options || {})) { const w = before.options?.[id]?.list?.[0], n = o?.list?.[0]; if (n && w && n !== w && room(a, id)) lines.push(`${name(a, id)}: ${n}`) }
  // what is in each room, by name, room by room
  const cb = contents(b), ca = contents(a), ids = [...new Set([...cb.keys(), ...ca.keys()])].sort((x, y) => Number(x.slice(1)) - Number(y.slice(1)))
  for (const id of ids) {
    const m0 = cb.get(id) || new Map(), m1 = ca.get(id) || new Map(), add = [], out = []
    for (const n of new Set([...m0.keys(), ...m1.keys()])) { const d = (m1.get(n) || 0) - (m0.get(n) || 0), say = (k) => (RUN.test(n) ? (m0.get(n) && m1.get(n) ? `${d > 0 ? 'more' : 'less'} ${lc(n)}` : `the ${lc(n)}${k > 1 ? 's' : ''}`) : plural(k, n))
      if (d > 0) add.push(say(d)); if (d < 0) out.push(say(-d)) }
    if (out.length) removed = true
    if (add.length || out.length) lines.push(`${room(b, id) ? name(b, id) : name(a, id)}: ${[add.length ? `adds ${and(add)}` : '', out.length ? `takes out ${and(out)}` : ''].filter(Boolean).join('; ')}`)
  }
  // looks
  if (looksBefore && looksAfter && JSON.stringify(looksBefore) !== JSON.stringify(looksAfter)) for (const l of labels.filter((x) => / in /.test(x))) lines.push(l)
  if (raised) lines.push(`To make good use of your budget: ${QUESTIONS.level.options.find(([id]) => id === raised)[1].toLowerCase()}`)
  if (budget) lines.push(fits === false ? `Even at its leanest it comes to more than ${L(budget.hi)}: your designer can help you choose what matters most` : fits ? `Fits within ${L(budget.hi)}, for everything in your home` : `Designed to ${budgetWords(budget)}`)
  const r0 = b.ballpark, r1 = a.ballpark
  const range = r0 && r1 && (r0.from !== r1.from || r0.to !== r1.to) ? { before: [r0.from, r0.to], after: [r1.from, r1.to] } : null
  return { lines, removed, range, move: r0 && r1 ? Math.abs((r1.from + r1.to) / 2 - (r0.from + r0.to) / 2) : 0 }
}

// the turns before, as plain text: user and assistant in turn, starting with the user, ending with the assistant; then
// the home and their message
function messagesOf({ message, history, society, layout, looks, state, current, pending }) {
  const past = []
  for (const h of history || []) {
    if (!h || !['user', 'assistant'].includes(h.role) || typeof h.text !== 'string' || !h.text.trim()) continue
    if (!past.length && h.role !== 'user') continue
    if (past.length && past[past.length - 1].role === h.role) past[past.length - 1] = { role: h.role, content: `${past[past.length - 1].content}\n${h.text.slice(0, 1200)}` }
    else past.push({ role: h.role, content: h.text.slice(0, 1200) })
  }
  if (past.length && past[past.length - 1].role === 'user') past.pop()
  return [...past, { role: 'user', content: [{ type: 'text', text: `<home>\n${homeText({ society, layout, design: current.design, uses: state.uses, flip: state.flip, now: state.looks, looks, options: current.options, answers: state.answers, pending })}\n</home>\n\n${message}` }] }]
}
/** Step 1 alone, for the test set (scripts/eval-talk.mjs): what Claude proposes for a message on a home already designed
 *  (current: the design's result), nothing checked or made. */
export async function proposeOnly({ message, history = [], society, layout, looks, now, uses = {}, flip = false, layouts = {}, answers = {}, current, back = null, pending = null, client }) {
  const state = { uses, flip, layouts, looks: now || { combo: null, family: {}, room: {} }, answers: cleanAnswers(answers) }
  const ctx = { current, state, looks, back, pending, design: null }
  return understand({ client, system: systemOf(looks), messages: messagesOf({ message, history, society, layout, looks, state, current, pending }), ctx })
}

// ---------------------------------------------------------------- one turn
/** One turn. design(uses, flip, ask, layouts, answers) designs the home on the server: rooms used otherwise, flipped or
 *  not, a room's layout asked for ({ room, index }), the rooms' sealed layouts, what they told us. now: the looks on
 *  screen; back: the home before the page's last change (for undo_change); pending: a change waiting on its card for
 *  their yes ({ label, state }). Returns the reply and its card (did: made, with an Undo; ask: waiting for their yes, the
 *  state it makes in proposal; cannot: why not), and the home after the turn (unchanged while a change waits). _home,
 *  _labels, _design and _floors are for the server (the 3D), never sent. */
export async function talk({ message, history, society, layout, looks, now, uses, flip, layouts, answers = {}, design, back = null, pending = null, client }) {
  if (!message.trim()) return { reply: 'Tell me about your home: who lives there, and what matters most to you?' }
  const key = claudeKey()
  if (!client && !key) return { reply: 'I can\'t talk just now. You can still try the looks.', offline: true }
  client ||= new Anthropic({ apiKey: key })
  const state = { uses: { ...uses }, flip: !!flip, layouts: { ...layouts }, looks: now || { combo: null, family: {}, room: {} }, answers: cleanAnswers(answers) }
  const current = await design(state.uses, state.flip, null, state.layouts, state.answers)
  const ctx = { current, state, looks, back, pending, design }
  const u = await understand({ client, system: systemOf(looks), messages: messagesOf({ message, history, society, layout, looks, state, current, pending }), ctx })
  const focusOf = (acts) => (acts.find((a) => a.input && a.input.room) || {}).input?.room || null
  const base = { options: current.options || {}, uses: state.uses, flip: state.flip, looks: state.looks, answers: state.answers, changes: [], ...(u.show ? { show: u.show } : {}), ...(u.offer ? { offer: u.offer } : {}), ...(u.choices ? { choices: u.choices } : {}) }
  const reply = (fallback, budgets = []) => safeReply(u.text || fallback, [current.design.ballpark], budgets)
  const made = (r, st, label, card, room = null) => ({ ...base, ...(!base.show && room ? { show: { room, how: 'above' } } : {}), reply: reply(card.title || label), card, design: r.design, layouts: r.layouts, options: r.options || {}, uses: st.uses, flip: st.flip, looks: st.looks, answers: st.answers,
    changes: [label], _home: r.home || null, _labels: r.labels || null, _design: r.design, _floors: r.floors || null })

  // a change waiting on its card: yes makes it, no leaves the home as it is
  if (u.pending === 'yes') {
    const st = { ...state, ...clone(pending.state) }, r = await design(st.uses, st.flip, null, st.layouts, st.answers), d = diffOf(current, r, { labels: [pending.label], looksBefore: state.looks, looksAfter: st.looks })
    return { ...made(r, st, pending.label, { mode: 'did', title: pending.label, lines: d.lines, range: d.range, notes: [] }, pending.room || null), confirmed: true, reply: safeReply(u.text || pending.label, [current.design.ballpark, r.design.ballpark], [budgetOf(st.answers)]) }
  }
  if (u.pending === 'no') return { ...base, reply: reply('Left as it is.'), card: { mode: 'dropped', title: pending.label, lines: [], range: null, notes: [] } }
  if (!u.plan.length) return { ...base, reply: reply(u.offer ? `Here are some ${u.offer.name.toLowerCase()}s to pick from.` : u.choices ? u.choices.question : 'Here is your home.') }

  // 2. check, 3. the card, and whether it waits for their yes
  const c = await check(u.plan, { ...ctx })
  const labels = c.did.map((a) => a.label), label = labels.join('; ')
  if (!c.did.length) return { ...base, reply: safeReply(c.notes.join(' ') || 'That can\'t be done in this home.', [current.design.ballpark]), card: { mode: 'cannot', title: u.plan.map((a) => a.label).join('; '), lines: [], range: null, notes: c.notes } }
  const d = diffOf(current, c.result, { labels, budget: c.budget, fits: c.fits, raised: c.raised, looksBefore: state.looks, looksAfter: c.state.looks })
  const undo = c.did.some((a) => a.name === 'undo_change')
  const why = undo ? null : c.did.some((a) => WHOLE_HOME.has(a.name)) ? 'whole' : c.did.length > 1 ? 'several' : c.did.some((a) => a.input.sure === false) ? 'unsure'
    : d.removed ? 'removes' : d.move > BIG_MOVE ? 'range' : null
  const card = { mode: why ? 'ask' : 'did', title: label, lines: d.lines, range: d.range, notes: c.notes, ...(why ? { why } : {}) }
  if (!why) return { ...made(c.result, c.state, label, card, focusOf(c.did)), ...(undo ? { undone: true } : {}), reply: reply(card.title, [c.budget]) }
  return { ...base, reply: reply(card.title, [c.budget]), card, proposal: { label, room: focusOf(c.did), state: { uses: c.state.uses, flip: c.state.flip, layouts: c.state.layouts, looks: c.state.looks, answers: c.state.answers } } }
}
