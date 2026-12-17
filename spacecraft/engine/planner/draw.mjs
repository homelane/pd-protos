// The plan as a picture for Claude's review: the SVG SCPlanner.svg() draws (prototype-3/js/space_planner_canvas.js),
// made a PNG in headless Chrome.
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { launch } from '../../../tools/release/chrome.mjs'

/** A PNG of each drawing. items: [{ drawing: { svg, w, h }, file }]. One headless Chrome per picture, sized to the plan. */
export async function pngs(items) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'sc-planner-'))
  try {
    for (const [k, it] of items.entries()) {
      const { svg: s, w, h } = it.drawing
      const html = path.join(dir, `plan-${k}.html`); fs.writeFileSync(html, `<!doctype html><body style="margin:0">${s}</body>`)
      const page = await launch({ profile: path.join(dir, `chrome-${k}`), width: w, height: h })
      try { await page.go('file://' + html); await page.shot(it.file) } finally { await page.close() }
    }
  } finally { fs.rmSync(dir, { recursive: true, force: true }) }
  return items.map((i) => i.file)
}
