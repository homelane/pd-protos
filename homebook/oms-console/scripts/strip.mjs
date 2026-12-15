#!/usr/bin/env node
// Strip ES module syntax from one source file so it can be concatenated into a single browser
// script. Handles imports that span several lines, which the old sed pass could not.
import { readFileSync } from 'node:fs'
const src = readFileSync(process.argv[2], 'utf8')
const out = src
  .replace(/^import\s+[\s\S]*?\s+from\s+['"][^'"]+['"]\s*;?\s*$/gm, '')
  .replace(/^import\s+['"][^'"]+['"]\s*;?\s*$/gm, '')
  .replace(/^export default function /gm, 'function ')
  .replace(/^export default .*$/gm, '')
  .replace(/^export (async function|const|function|let|class) /gm, '$1 ')
process.stdout.write(out)
