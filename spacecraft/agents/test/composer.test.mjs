// The space composer's answer check (composer/agent.mjs validate). Since 14 Dec 2026 (PD: "Just have it pick from these
// 10"): the answer picks one of PD's ten TV walls and may edit it only with the edits a laid wall takes. No Claude: the
// answers are written here.
import test from 'node:test'
import assert from 'node:assert/strict'
import { validate } from '../composer/agent.mjs'

const space = {
  wall: { clear_mm: 4720 },
  ten: [{ name: 'D01' }, { name: 'D02' }, { name: 'D03' }],
  edits: {
    'console.front': { label: 'Console: Fronts', choices: ['plain', 'drawers', 'flapdown', 'liftup', 'open', 'mixed'] },
    'storage.y0': { label: 'Storage: From (mm)', min: 0, max: 1800, step: 10 },
    'overlay.material': { label: 'A panel on the panel: Finish', finishes: 'any of the finishes' },
  },
  finishes: ['walnut', 'oak', 'marble'],
}
const answer = (o) => Object.assign({ read: 'r', pick: 'D02', edits: [], seating: { arrangement: '3+2', distance_mm: 2800, rug_mm: [2400, 1700] }, why: 'w', with_more_budget: null }, o)

test('one of the ten, with edits it takes, holds', () => {
  assert.deepEqual(validate(answer({ edits: [{ path: 'console.front', value: 'drawers' }, { path: 'storage.y0', value: 1100 }, { path: 'overlay.material', value: 'marble' }] }), space), [])
  assert.deepEqual(validate(answer({}), space), [])
})

test('a wall that is not one of the ten is refused', () => {
  assert.match(validate(answer({ pick: 'T13' }), space).join(), /not one of the ten/)
})

test('an edit a laid wall does not take, or a value it does not take, is refused', () => {
  assert.match(validate(answer({ edits: [{ path: 'wall.w', value: 3000 }] }), space).join(), /no edit "wall.w"/)
  assert.match(validate(answer({ edits: [{ path: 'console.front', value: 'sliding' }] }), space).join(), /not one of/)
  assert.match(validate(answer({ edits: [{ path: 'storage.y0', value: 2500 }] }), space).join(), /outside/)
  assert.match(validate(answer({ edits: [{ path: 'overlay.material', value: 'gold' }] }), space).join(), /no finish/)
})
