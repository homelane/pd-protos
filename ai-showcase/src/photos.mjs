// Photo checks: a phone photo of packed furniture at dispatch, or of a room on site, against what the home's design says should
// be there. Claude counts, spots damage, judges progress and says the next step.
import { seed } from './paths.mjs'
import { structured, imageBlock } from './claude.mjs'

const HOME = seed('home.json')
export const rooms = () => HOME.rooms.map((r) => ({ room: r.room, units: r.units.length, sample: r.units.slice(0, 4).map((u) => u.name) }))

const TOOL = {
  name: 'submit_check', description: 'What the photo shows against what should be there.',
  input_schema: {
    type: 'object', additionalProperties: false,
    required: ['what_i_see', 'verdict', 'missing', 'damaged', 'progress_pct', 'remaining', 'next_step', 'confidence', 'for_the_customer'],
    properties: {
      what_i_see: { type: 'array', items: { type: 'object', additionalProperties: false, required: ['item', 'count', 'condition'], properties: { item: { type: 'string' }, count: { type: 'integer' }, condition: { type: 'string', enum: ['good', 'damaged', 'unclear'] } } } },
      verdict: { type: 'string', enum: ['all_good', 'issues_found', 'cannot_tell'] },
      missing: { type: 'array', items: { type: 'string' } },
      damaged: { type: 'array', items: { type: 'string' } },
      progress_pct: { type: ['integer', 'null'], description: 'Site progress for this room, 0 to 100; null at dispatch.' },
      remaining: { type: 'array', items: { type: 'string' }, description: 'What is left to do in this room (site), or to load (dispatch).' },
      next_step: { type: 'string', description: 'The one thing the PM, the factory or the crew does next.' },
      confidence: { type: 'string', enum: ['high', 'medium', 'low'] },
      for_the_customer: { type: 'string', description: 'One or two warm sentences the customer would get with this photo (progress, or what we are fixing).' },
    },
  },
}

export async function check({ mode = 'progress', room, images = [] }) {
  const r = HOME.rooms.find((x) => x.room === room) || HOME.rooms[0]
  const pics = images.slice(0, 4).map(imageBlock)
  if (!pics.length) throw new Error('Send a photo.')
  const expected = r.units.map((u) => `${u.name} (${u.w_mm} x ${u.h_mm} mm)`).join('\n')
  const system = mode === 'dispatch'
    ? 'You check packed furniture at the factory before the truck leaves, from a phone photo. Count the packed pieces you can see, look for crushed corners, torn wrap, chipped edges and anything that should be there but is not. Be specific and honest about what a photo cannot show. Answer only by calling submit_check.'
    : 'You check a room on site from a phone photo, against the design. Say what is installed, what is not yet there, any damage or misalignment, and how far along the room is. Be specific and honest about what a photo cannot show. Answer only by calling submit_check.'
  return structured({ system, content: [...pics, { type: 'text', text: `Room: ${r.room}\nWhat the design has in this room:\n${expected}${r.other.length ? `\nAlso: ${r.other.join(', ')}` : ''}` }], tool: TOOL, effort: 'medium' })
}
