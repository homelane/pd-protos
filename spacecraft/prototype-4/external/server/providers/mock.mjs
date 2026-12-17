// The stand-in image model: no AI and nothing sent anywhere. Grades our own still on this Mac (Blender's numpy:
// scripts/blender/grade.py: a photographic tone curve, warmer whites, a soft glow on the highlights, a vignette), so Engine B
// runs end to end with no vendor and no key. The visitor's page says it is a preview, not the photoreal picture.
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { spawn } from 'node:child_process'

export const host = null   // (reaches nothing)
export async function render({ still, blender, grade }) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'sc4x-mock-')), a = path.join(dir, 'in.jpg'), b = path.join(dir, 'out.jpg')
  try {
    fs.writeFileSync(a, still)
    await new Promise((ok, no) => { const p = spawn(blender, ['-b', '--factory-startup', '-P', grade, '--', a, b], { stdio: 'ignore' })
      p.on('error', no); p.on('close', (c) => (c === 0 && fs.existsSync(b) ? ok() : no(new Error(`the mock grade stopped (${c})`)))) })
    return { image: fs.readFileSync(b), mock: true }
  } finally { fs.rmSync(dir, { recursive: true, force: true }) }
}
