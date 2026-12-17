// Engine B's image models (server/renders.mjs), in the shape of Restyle's server/providers/: each takes our own still of a
// room and an instruction, and returns a JPEG.
//   render({ still: Buffer, prompt, size: [w, h], blender, grade }) -> { image: Buffer, mock: boolean }
// SC4X_IMAGE_PROVIDER picks one. 'mock' (the default) grades our still on this Mac and sends nothing anywhere. 'vertex' is
// Google's Nano Banana 3 on Vertex AI, the vendor recommended to PD (docs/render-vendors.md), written against its published
// API but off until PD has chosen it and saved its key under ~/.protos/ himself (never in the repo; Claude never creates or
// enters one): with no key file it falls back to mock and says so. While a vendor is on, the outbound guard
// (server/egress.mjs) lets the server reach that vendor's hosts as well as Claude's API, and nothing else.
import * as mock from './mock.mjs'
import * as vertex from './vertex.mjs'

const VENDORS = { vertex }

/** The provider in use now: { name, on, why, render, hosts }. */
export function provider() {
  const want = process.env.SC4X_IMAGE_PROVIDER || 'mock'
  const v = VENDORS[want]
  if (v && v.ready()) return { name: want, on: true, why: null, render: v.render, hosts: v.hosts() }
  return { name: 'mock', on: false, why: v ? `${want} is off: no key at ${v.KEY_FILE}` : want === 'mock' ? null : `no image provider "${want}"`, render: mock.render, hosts: [] }
}
/** The vendor hosts the outbound guard lets through: only the chosen vendor's, only while its key is there. */
export const vendorHosts = () => provider().hosts
export const known = () => ['mock', ...Object.keys(VENDORS)]
