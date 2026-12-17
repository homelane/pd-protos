// Engine B's Claude (server/renders.mjs): it writes the image model's instructions from the room as it is, and looks at the
// picture that comes back beside our own still. A picture that adds, takes away or changes furniture, a finish, a colour, a
// window or a door is refused: the visitor's view must show what their quote holds, nothing more (PD's brief, 10 Dec 2026).
// Uses the server's own Claude key (prototype-5/server/key.mjs). What Claude is sent: our still of the room (our own 3D, no
// person, no photo of theirs), the room's kind and its pieces as kinds and sizes. Never a code, a price, a catalogue name or
// the visitor's details. With no key, or SC4X_RENDER_CLAUDE=0, a stand-in writes a fixed instruction and passes only the
// stand-in image model's pictures (a colour grade of our still cannot change the room), saying it did not look.
import Anthropic from '@anthropic-ai/sdk'
import { claudeKey } from '../../../prototype-5/server/key.mjs'

export const MODEL = process.env.SC4X_RENDER_MODEL || 'claude-opus-5-5'
let client = null
const live = () => process.env.SC4X_RENDER_CLAUDE !== '0' && !!claudeKey()
const api = () => (client ||= new Anthropic({ apiKey: claudeKey() }))
const img = (buf) => ({ type: 'image', source: { type: 'base64', media_type: 'image/jpeg', data: Buffer.from(buf).toString('base64') } })
const KIND = { livingDining: 'living and dining room', living: 'living room', dining: 'dining area', bedroom: 'bedroom', kitchen: 'kitchen', study: 'study', dressing: 'dressing room', puja: 'prayer room', foyer: 'foyer' }   // (the public design's room types)
const roomWords = (room) => KIND[room.type] || 'room'
const pieceList = (holds) => holds.length ? holds.map((h) => `- ${h.kind.replace(/_/g, ' ')}, about ${Math.round(h.w / 10)} x ${Math.round(h.d / 10)} cm, ${Math.round(h.h / 10)} cm high${h.z > 50 ? `, ${Math.round(h.z / 10)} cm off the floor` : ''}`).join('\n') : '- (no pieces listed)'

async function ask({ system, content, schema, max = 1500 }) {
  const res = await api().beta.messages.create({
    model: MODEL, max_tokens: max, betas: ['server-side-fallback-2026-07-01'], fallbacks: 'default',
    output_config: { effort: 'low', format: { type: 'json_schema', schema } },
    system, messages: [{ role: 'user', content }],
  }, { timeout: 90_000, maxRetries: 1 })
  if (res.stop_reason === 'refusal') return { refused: true, usage: res.usage }
  const text = res.content.filter((b) => b.type === 'text').map((b) => b.text).join('')
  try { return { ...JSON.parse(text), usage: res.usage } } catch { return { bad: true, usage: res.usage } }
}

const BRIEF = {
  type: 'object', additionalProperties: false, required: ['prompt', 'keep'],
  properties: {
    prompt: { type: 'string', description: 'The instruction for the image model, under 900 characters.' },
    keep: { type: 'array', items: { type: 'string' }, description: 'What must stay exactly as in the input, one short line each: every piece, finish, colour, window and door.' },
  },
}
/** The image model's instruction for one room, from our still and its pieces. { prompt, keep, by, usage } */
export async function instructions({ still, room, holds = [] }) {
  const base = `Make this 3D render of a ${roomWords(room)} look like a real photograph taken by an interior photographer: natural daylight through the windows, soft shadows, true-to-life textures on wood, laminate, fabric, stone and paint. Keep the camera, the walls, the windows and doors, every piece of furniture, every cabinet and every colour exactly where and as they are. Add nothing and take nothing away.`
  if (!live()) return { prompt: base, keep: holds.map((h) => h.kind.replace(/_/g, ' ')), by: 'stand-in' }
  const r = await ask({
    system: 'You write instructions for an image-editing model that turns a 3D render of a room into a photoreal picture of the same room. The picture is shown to a home buyer as their own design, so it must keep the room exactly: the same camera, walls, windows, doors, furniture, cabinets, finishes and colours, nothing added and nothing removed. Only light, shadow, reflections and the feel of real materials may change. Describe what you see in plain words (colours and materials as they look, not brand or product names).',
    content: [img(still), { type: 'text', text: `The room: a ${roomWords(room)}. Its pieces as the design holds them:\n${pieceList(holds)}\n\nWrite the instruction for the image model, and list what must stay as it is.` }],
    schema: BRIEF,
  })
  if (r.refused || r.bad || !r.prompt) return { prompt: base, keep: holds.map((h) => h.kind.replace(/_/g, ' ')), by: 'stand-in', usage: r.usage }
  return { prompt: String(r.prompt).slice(0, 1500), keep: (r.keep || []).slice(0, 40).map(String), by: MODEL, usage: r.usage }
}

const VERDICT = {
  type: 'object', additionalProperties: false, required: ['ok', 'problems'],
  properties: {
    ok: { type: 'boolean', description: 'true only if the second picture keeps the room as the first one shows it.' },
    problems: { type: 'array', items: { type: 'string' }, description: 'Each thing added, removed, moved or changed, one short line each. Empty if ok.' },
  },
}
/** Our still beside the image model's picture: { ok, problems, by, usage }. Refuses a picture that adds, takes away or
 *  changes furniture, a finish, a colour, a window or a door. */
export async function check({ still, image, room, holds = [], keep = [], mock = false }) {
  if (!live()) return mock ? { ok: true, problems: [], by: 'stand-in (a colour grade of our still; not looked at)' } : { ok: false, problems: ['no Claude to check the picture'], by: 'stand-in' }
  const r = await ask({
    system: 'You check a photoreal picture of a room against the 3D render it was made from, for a home buyer who will take the picture as their own design. Refuse the picture if anything was added (furniture, decor, plants, rugs, art, appliances, lamps), removed, moved, resized, or changed in colour, finish or material; or if a window, door, wall or the ceiling changed. Light, shadow, reflections, depth of field and the realism of the same materials are allowed to change. Be strict: when unsure, refuse and say what you saw.',
    content: [{ type: 'text', text: `First picture: our 3D render of a ${roomWords(room)} (the design as quoted). Its pieces:\n${pieceList(holds)}${keep.length ? `\nWhat had to stay: ${keep.join('; ')}` : ''}` }, img(still), { type: 'text', text: 'Second picture: the photoreal picture to check.' }, img(image)],
    schema: VERDICT, max: 1200,
  })
  if (r.refused || r.bad) return { ok: false, problems: [r.refused ? 'Claude would not check this picture' : 'the check did not come back'], by: MODEL, usage: r.usage }
  return { ok: !!r.ok && !(r.problems || []).length, problems: (r.problems || []).slice(0, 12).map(String), by: MODEL, usage: r.usage }
}
