#!/usr/bin/env node
// Load the platform exactly as the browser bundle does: the model files stripped of module syntax and
// concatenated in lib.sh order, run as one script. Catches what ESM hides: a name used at load time
// before the file that defines it. Then runs every assertion on the result.
import { readFileSync } from 'node:fs'
import { execFileSync } from 'node:child_process'
import vm from 'node:vm'
const lib = readFileSync('scripts/lib.sh', 'utf8')
const files = lib.match(/MODEL_FILES=\(([\s\S]*?)\)/)[1].split(/\s+/).filter(Boolean)
const strip = (f) => execFileSync('node', ['scripts/strip.mjs', f], { encoding: 'utf8' })
const code = files.map(strip).join('\n') + strip('src/model/selfcheck.js') + '\nglobalThis.__result = runAssertions(buildBook().book)\n'
const ctx = vm.createContext({ console, Date, Math, JSON, Map, Set, Object, Array, Number, String, RegExp, Error, TypeError, ReferenceError, Intl, globalThis: {} })
try {
  vm.runInContext(code, ctx, { filename: 'model-bundle.js' })
} catch (e) {
  console.log(`BUNDLE FAILS TO LOAD · ${e.message}`)
  const m = (e.stack || '').match(/model-bundle\.js:(\d+)/)
  if (m) { const line = Number(m[1]); const lines = code.split('\n'); console.log(`  at bundle line ${line}: ${lines[line - 1].trim().slice(0, 140)}`) }
  process.exit(1)
}
const A = ctx.globalThis.__result || ctx.__result
const failed = A.filter((a) => !a.ok)
console.log(`bundle order ok · ${files.length} model files · ${A.length - failed.length} of ${A.length} assertions pass in the concatenated bundle`)
process.exit(failed.length ? 1 : 0)
