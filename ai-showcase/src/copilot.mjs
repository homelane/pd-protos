// The studio copilot: it listens to a studio visit as it happens (here, a synthetic family's real-length visit played line
// by line), keeps the brief up to date, puts the right looks on screen, catches every promise and suggests what to ask next;
// at the end it writes the follow-up and the handover to the designer.
import { seedText } from './paths.mjs'
import { structured } from './claude.mjs'
import { looks } from './catalogue.mjs'
import { designFromBrief } from './sc-engine.mjs'

/** The visit as turns: { who, text } (stage directions in brackets stay with their line). */
export function visitLines() {
  return seedText('studio-visit.txt').split('\n').map((l) => l.trim()).filter(Boolean).map((l) => {
    const m = l.match(/^([^:]{2,60}):\s*(.*)$/)
    return m ? { who: m[1], text: m[2] } : { who: '', text: l }
  })
}

const asText = (lines) => lines.map((l) => (l.who ? `${l.who}: ${l.text}` : l.text)).join('\n')
const looksList = () => looks().map((l) => `${l.id}: ${l.name} (${l.moods.join(', ')})`).join('\n')

const SYSTEM = `You are the copilot beside a HomeLane sales champ and designer during a studio visit with a family. You read the conversation so far and help them in the moment, quietly.
Keep the brief current from what the family actually said (never assume). Customers never choose materials or finishes by name: they describe how they live and react to photos, so suggest looks to put on screen, from the list only, never a white look first, with a reason in the family's own words.
Catch every promise the team makes (who, what, by when). Suggest at most three questions the team has not asked yet that would change the design or the price. Read the room in one line (mood, who is deciding, what worries them).
Answer only by calling submit_copilot.`

const UPDATE = {
  name: 'submit_copilot', description: 'The copilot panel, as of this moment of the visit.',
  input_schema: {
    type: 'object', additionalProperties: false, required: ['brief', 'show_now', 'promises', 'ask_next', 'moment'],
    properties: {
      brief: { type: 'object', additionalProperties: false, required: ['household', 'budget', 'timeline', 'must_haves', 'avoid', 'likes', 'worries'], properties: {
        household: { type: 'string' }, budget: { type: 'string' }, timeline: { type: 'string' },
        must_haves: { type: 'array', items: { type: 'string' } }, avoid: { type: 'array', items: { type: 'string' } }, likes: { type: 'array', items: { type: 'string' } }, worries: { type: 'array', items: { type: 'string' } } } },
      show_now: { type: 'array', items: { type: 'object', additionalProperties: false, required: ['look_id', 'why'], properties: { look_id: { type: 'string' }, why: { type: 'string' } } } },
      promises: { type: 'array', items: { type: 'object', additionalProperties: false, required: ['who', 'what', 'by'], properties: { who: { type: 'string' }, what: { type: 'string' }, by: { type: 'string' } } } },
      ask_next: { type: 'array', items: { type: 'string' } },
      moment: { type: 'string' },
    },
  },
}
const WRAP = {
  name: 'submit_wrap', description: 'What happens after the visit.',
  input_schema: {
    type: 'object', additionalProperties: false, required: ['followup_whatsapp', 'designer_handover', 'next_meeting_agenda', 'records', 'for_spacecraft'],
    properties: {
      followup_whatsapp: { type: 'string', description: 'The message the sales champ sends tonight: warm, short, every promise with its date.' },
      designer_handover: { type: 'string', description: 'A few lines for the designer before the first design meeting.' },
      next_meeting_agenda: { type: 'array', items: { type: 'string' } },
      records: { type: 'array', description: 'What goes on the home’s record (the ledger).', items: { type: 'object', additionalProperties: false, required: ['kind', 'text'], properties: { kind: { type: 'string', enum: ['brief', 'promise', 'worry', 'next_step'] }, text: { type: 'string' } } } },
      for_spacecraft: { type: 'object', additionalProperties: false, description: 'The brief SpaceCraft designs the first draft from: only what the family said.', required: ['household', 'budget_said', 'budget_inr', 'kitchen_look_id', 'style_words', 'liked', 'avoid', 'must_haves', 'persona_mix'], properties: {
        household: { type: 'string' }, budget_said: { type: 'string', description: 'The budget in their words, or "not said".' },
        budget_inr: { type: ['integer', 'null'], description: 'That budget in rupees for the interiors (the top of a range); null if not said.' },
        kitchen_look_id: { type: ['string', 'null'], description: 'The look from the list the family warmed to most for the kitchen, never a white one; null if none.' },
        style_words: { type: 'array', items: { type: 'string' }, description: 'How they described the feel they want, a few words each.' },
        liked: { type: 'array', items: { type: 'string' } }, avoid: { type: 'array', items: { type: 'string' } },
        must_haves: { type: 'array', items: { type: 'string' }, description: 'Things the home must have, in plain words (a puja unit, a study table, a shoe rack...).' },
        persona_mix: { type: 'object', additionalProperties: false, description: 'How the family decides and spends, as shares that add up to 1, from how they talked.', required: ['saver', 'analyst', 'visionary', 'sprinter'], properties: {
          saver: { type: 'number', description: 'Watches every rupee, wants it to last' }, analyst: { type: 'number', description: 'Compares, asks why, wants the facts' },
          visionary: { type: 'number', description: 'Wants it to look special' }, sprinter: { type: 'number', description: 'Wants it done fast and simply' } } } } },
    },
  },
}

export async function update(lines) {
  const out = await structured({ system: SYSTEM, content: `Looks you may suggest (id: name, mood):\n${looksList()}\n\nThe visit so far:\n${asText(lines)}`, tool: UPDATE, effort: 'low' })
  const byId = Object.fromEntries(looks().map((l) => [l.id, l]))
  out.show_now = out.show_now.filter((x) => byId[x.look_id]).slice(0, 3).map((x) => ({ ...x, look: byId[x.look_id] }))
  return out
}
export async function wrap(lines) {
  return structured({ system: 'You are the copilot after a HomeLane studio visit. Write what happens next, from what was actually said. Plain words, no em dashes. Answer only by calling submit_wrap.', content: `Looks the family may have seen (id: name, mood):\n${looksList()}\n\nThe whole visit:\n${asText(lines)}`, tool: WRAP, effort: 'medium' })
}

// journey 10's home is a Type B3 3 BHK: SpaceCraft has the plan
export const PLAN = 'type-b3'

/** The copilot's brief in the format the apps hand each other (aicore.brief.v1, SpaceCraft engine/brief.js). */
export function briefOf(b) {
  const ids = new Set(looks().map((l) => l.id))
  const look = b.kitchen_look_id && ids.has(b.kitchen_look_id) ? b.kitchen_look_id : null
  const list = (a) => (Array.isArray(a) ? a.map(String).filter(Boolean).slice(0, 12) : [])
  // SpaceCraft designs only for a family it can read (a persona mix): from the visit, else an even mix
  const raw = Object.fromEntries(['saver', 'analyst', 'visionary', 'sprinter'].map((k) => [k, Math.max(0, Number(b.persona_mix?.[k]) || 0)]))
  const tot = Object.values(raw).reduce((a, x) => a + x, 0)
  const persona = Object.fromEntries(Object.entries(raw).map(([k, v]) => [k, tot ? Math.round((v / tot) * 100) / 100 : 0.25]))
  return {
    schema: 'aicore.brief.v1', id: 'brief:showcase-studio-visit', customer: { code: 'showcase-studio-visit', kind: 'test' }, home_id: null,
    budget: { inr: Number.isInteger(b.budget_inr) && b.budget_inr > 100000 ? b.budget_inr : null, said: b.budget_said || null },
    household: b.household || null, dates: { move_in: null, keys: null }, situation: null,
    look: { words: list(b.style_words), styles: look ? { kitchen: { '*': look } } : null, finish: null, counter: null, liked: list(b.liked), disliked: [], avoid: list(b.avoid) },
    needs: { must_haves: list(b.must_haves), wants: [] }, grade: null, decor: null, decor_recommend: null, persona_mix: persona, sections: null, scope: null,
    provenance: { by: 'copilot', system: 'ai-showcase' }, captures: [], updated_at: null,
  }
}

/** SpaceCraft's first design of the family's home from the visit's brief, priced on today's catalogue. */
export async function design(forSpacecraft) {
  const brief = briefOf(forSpacecraft || {})
  const d = await designFromBrief({ brief, plan: PLAN })
  return { brief, design: d }
}
