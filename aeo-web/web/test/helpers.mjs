// Loads src/ TypeScript the way Node can: .ts files import fine (type stripping); estimate.ts imports JSON without the
// import attribute Node wants, so a temp copy of it gets one. The source file is read, never changed.
import { readFileSync, writeFileSync, mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

export const WEB = path.join(path.dirname(fileURLToPath(import.meta.url)), '..')
export const SRC = path.join(WEB, 'src')
export const readJson = (rel) => JSON.parse(readFileSync(path.join(WEB, rel), 'utf8'))

const temps = []
process.on('exit', () => temps.forEach((d) => rmSync(d, { recursive: true, force: true })))

/** estimate.ts with absolute, attributed JSON imports (and, optionally, another designs file). */
export async function loadEstimate({ designs } = {}) {
  const dir = mkdtempSync(path.join(tmpdir(), 'aeo-est-')); temps.push(dir)
  let src = readFileSync(path.join(SRC, 'server/estimate.ts'), 'utf8')
  const designsPath = designs || path.join(SRC, 'server/gated/designs.json')
  src = src.replace(/import designsFile from '[^']+';/, `import designsFile from ${JSON.stringify(pathToFileURL(designsPath).href)} with { type: 'json' };`)
    .replace(/import facts from '[^']+';/, `import facts from ${JSON.stringify(pathToFileURL(path.join(SRC, 'content/data/facts.json')).href)} with { type: 'json' };`)
  const f = path.join(dir, 'estimate.ts')
  writeFileSync(f, src)
  return import(pathToFileURL(f).href)
}
export const loadEngine = () => import(pathToFileURL(path.join(SRC, 'lib/engine.ts')).href)
export const loadGate = () => import(pathToFileURL(path.join(SRC, 'server/gate.ts')).href)
export const loadBrand = () => import(pathToFileURL(path.join(SRC, 'brand.ts')).href)
