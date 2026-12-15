// SpaceCraft's layer composer as a worker for its Python server (layers_api.py): one JSON request a line on stdin, one
// JSON answer a line on stdout. It stays up, so V3's loops are read once.
import readline from 'node:readline';
import { compose, carcasses } from './layers.mjs';
import { composeWardrobe, wardrobes } from './wardrobe-layers.mjs';
import { composeTvUnit } from './tvunit-layers.mjs';

const rl = readline.createInterface({ input: process.stdin });
rl.on('line', (line) => {
  let id = null;
  try {
    const m = JSON.parse(line); id = m.id;
    const result = m.op === 'carcasses' ? { ok: true, carcasses: carcasses() } : m.op === 'compose' ? compose(m.state ?? {}) : m.op === 'wardrobes' ? { ok: true, wardrobes: wardrobes() } : m.op === 'wardrobe' ? composeWardrobe(m.state ?? {}) : m.op === 'tvunit' ? composeTvUnit(m.state ?? {}) : { ok: false, why: [`no such op ${m.op}`] };
    process.stdout.write(`${JSON.stringify({ id, result })}\n`);
  } catch (e) {
    process.stdout.write(`${JSON.stringify({ id, result: { ok: false, why: [String(e?.message ?? e)] } })}\n`);
  }
});
