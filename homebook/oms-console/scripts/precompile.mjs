#!/usr/bin/env node
// Compile a built page's JSX when the page is built, so the browser does not download Babel and compile about
// 1 MB of source on every load. The page script goes in as plain JavaScript and the Babel tag comes out.
// If esbuild is not installed the page is left as it was and keeps compiling in the browser.
//   node scripts/precompile.mjs preview/index.html        (MINIFY=1 to shrink it; off by default so errors read)
import { readFileSync, writeFileSync } from 'node:fs'

const file = process.argv[2]
const html = readFileSync(file, 'utf8')
const OPEN = '<script type="text/babel" data-presets="react">'
const BABEL = '<script src="https://cdnjs.cloudflare.com/ajax/libs/babel-standalone/7.26.4/babel.min.js"></script>\n'
const open = html.indexOf(OPEN)
if (open < 0) process.exit(0) // a page with no JSX in it (the model check)

let esbuild
try {
  esbuild = await import('esbuild')
} catch (e) {
  console.log(`  esbuild not found: ${file} keeps compiling in the browser`)
  process.exit(0)
}
const bodyStart = open + OPEN.length
const bodyEnd = html.lastIndexOf('</script>')
if (bodyEnd < bodyStart || html.slice(bodyEnd + '</script>'.length).trim()) throw new Error(`${file}: the page script is not the last thing in the file`)

// JSX only, as Babel's react preset did: the syntax is left as written, so the page runs where it ran before
const { code } = esbuild.transformSync(html.slice(bodyStart, bodyEnd), { loader: 'jsx', minify: process.env.MINIFY === '1', legalComments: 'none' })
const out = html.slice(0, open).replace(BABEL, '') + '<script>\n' + code + html.slice(bodyEnd)
if (out.includes('babel-standalone') || out.includes('text/babel')) throw new Error(`${file}: Babel is still loaded by the page`)
writeFileSync(file, out)
