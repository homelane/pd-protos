// Society pre-design: every unit type of a society designed at three tiers before sales walks in (seed/society.json, made by
// SpaceCraft's design engine), and Claude writing the pitch for each kind of family.
import { seed } from './paths.mjs'
import { structured } from './claude.mjs'

export const society = () => seed('society.json')

const TOOL = {
  name: 'submit_pitch', description: 'The pitch for one unit type.',
  input_schema: {
    type: 'object', additionalProperties: false, required: ['headline', 'whatsapp', 'per_tier'],
    properties: {
      headline: { type: 'string' },
      whatsapp: { type: 'string', description: 'A message a sales champ sends to a buyer of this unit type: warm, short, with the three ready designs and their prices.' },
      per_tier: { type: 'array', items: { type: 'object', additionalProperties: false, required: ['tier', 'line'], properties: { tier: { type: 'string' }, line: { type: 'string' } } } },
    },
  },
}

export async function pitch(typeId) {
  const s = society()
  const t = s.types.find((x) => x.id === typeId)
  if (!t) throw new Error('No such unit type.')
  const lakh = (n) => (n == null ? "price not in this copy" : `₹${(n / 1e5).toFixed(1)}L`)
  const facts = t.designs.map((d) => `${d.label}: ${lakh(d.payable)} with GST; kitchen look ${d.kitchenLook || 'as designed'}; rooms: ${d.rooms.map((r) => `${r.room} (${r.units} units)`).join(', ')}`).join('\n')
  return structured({
    system: 'You write for HomeLane sales. Plain words, warm, specific, no hype, no em dashes. Use only the facts given. Answer only by calling submit_pitch.',
    content: `Society: ${s.society.name}, ${s.society.place}; handover ${s.society.handover}.\nUnit: ${t.name}, ${t.bhk}, ${t.area}. Usually bought by: ${t.who}.\nThree ready designs:\n${facts}`,
    tool: TOOL, effort: 'low',
  })
}
