// Image providers: each takes the person's photo and a style pack and returns a JPEG.
//   restyle({ photo: Buffer, style, room }) -> { image: Buffer, mock: boolean }
// RESTYLE_PROVIDER picks one. Only `mock` exists in P0: it grades the photo toward the style's colours on this Mac, so
// the flow can be seen end to end. A real image model (hosted or self-hosted) is the next step and its choice is PD's;
// it gets style.prompt plus the photo, and must keep the room's structure.
import { mock } from './mock.mjs'

const PROVIDERS = { mock }

export function provider() {
  const name = process.env.RESTYLE_PROVIDER || 'mock'
  const p = PROVIDERS[name]
  if (!p) throw new Error(`No image provider "${name}". Known: ${Object.keys(PROVIDERS).join(', ')}`)
  return { name, restyle: p }
}
