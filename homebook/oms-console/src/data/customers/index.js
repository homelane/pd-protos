import { compileStories } from '../stories.js'
import { completeHome } from '../complete.js'
import { generateScaleBook } from '../book.js'
import { C1 } from './c1.js'
import { C2 } from './c2.js'
import { C3 } from './c3.js'
import { C4 } from './c4.js'
// The anchors: four hand‑authored homes and sixteen compiled stories, run through the completion pass and
// inspected one by one by the model check. Then the book at scale, compiled from the same story shapes.
export const ANCHORS = [C1, C2, C3, C4, ...compileStories()].map(completeHome)
export const ANCHOR_IDS = new Set(ANCHORS.map((h) => h.id))
export const CUSTOMERS = [...ANCHORS, ...generateScaleBook()]
