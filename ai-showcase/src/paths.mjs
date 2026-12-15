import path from 'node:path'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
export const seed = (name) => JSON.parse(readFileSync(path.join(ROOT, 'seed', name), 'utf8'))
export const seedText = (name) => readFileSync(path.join(ROOT, 'seed', name), 'utf8')
