// The Claude key lives in ../spacecraft-claude-key.js (shared with v3). Read it, never print it.
import { readFileSync, existsSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const FILE = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../../spacecraft-claude-key.js')

export function claudeKey() {
  if (process.env.ANTHROPIC_API_KEY) return process.env.ANTHROPIC_API_KEY.trim()
  if (!existsSync(FILE)) return ''
  const m = readFileSync(FILE, 'utf8').match(/SPACECRAFT_CLAUDE_KEY\s*=\s*['"]([^'"]+)['"]/)
  return m ? m[1].trim() : ''
}
