// Which catalogue SpaceCraft v4 for visitors designs, prices and draws on (PD, 15 Nov 2026: "let's bring all of V2 ...
// this is what will actually run ultimately in the platform"): SKU Creator V2's whole catalogue
// (prototype-3/data/v2/hl_catalogue.js, its npm run spacecraft:export) when it is there, else V1's release. SC4X_CATALOGUE=v1
// keeps V1. Imported first by every module here that reads the catalogue, before v5's catalogue.mjs fixes its file: it
// sets that file (SC5_CATALOGUE) and the engine's (SC_CATALOGUE_FILE, read by engine/canvas.cjs in the design worker too).
import { existsSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

// the engine's file: V2's whole catalogue without the units only a designer adds by hand (the worker is held to 1.5 GB)
const V2 = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../../prototype-3/data/v2/hl_catalogue.engine.js')
// only in v4's own processes (its server, scripts and tests): imported by another program (the release gate, AICore), it
// sets nothing, so the processes that program starts keep V1 (15 Nov 2026: the gate's AICore check priced on V2 once the
// gate had loaded v4's 3D code)
const HERE = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const own = path.resolve(process.argv[1] || '').startsWith(HERE + path.sep)
export const CATALOGUE = process.env.SC4X_CATALOGUE === 'v1' || !existsSync(V2) || (!own && process.env.SC4X_CATALOGUE !== 'v2') ? 'v1' : 'v2'
if (CATALOGUE === 'v2') {
  if (!process.env.SC5_CATALOGUE) process.env.SC5_CATALOGUE = V2
  if (!process.env.SC_CATALOGUE_FILE) process.env.SC_CATALOGUE_FILE = V2
}
