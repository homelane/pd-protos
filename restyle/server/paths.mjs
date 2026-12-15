// Where Restyle lives and what it reads. SpaceCraft is read-only from here.
import path from 'node:path'
import { fileURLToPath } from 'node:url'

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
export const SC = path.resolve(ROOT, '..', 'SpaceCraft Alterego')
export const DATA = process.env.RESTYLE_DATA || path.join(ROOT, '.data')
// the Showroom flat whose rendered looks are the style samples
export const FLAT = process.env.RESTYLE_FLAT || 'avalon-park-d1'
export const PORT = +(process.env.PORT || 5291)
