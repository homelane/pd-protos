// The TV wall translation (tv-wall.mjs) as a worker for SpaceCraft's Python server (tvwall_api.py): one JSON request a
// line on stdin, one JSON answer a line on stdout, in order. It stays up, so the design engine is loaded once.
import readline from 'node:readline';
import { walls, translate } from './tv-wall.mjs';

// the canvas's scripts write to the console as they load: keep stdout for the answers only
console.log = console.info = console.warn = console.debug = (...a) => process.stderr.write(a.map(String).join(' ') + '\n');
const send = (o) => process.stdout.write(`${JSON.stringify(o)}\n`);
let chain = Promise.resolve();
readline.createInterface({ input: process.stdin }).on('line', (line) => {
  chain = chain.then(async () => {
    let id = null;
    try {
      const m = JSON.parse(line); id = m.id;
      const result = m.op === 'walls' ? await walls(m.catalogue) : m.op === 'translate' ? await translate(m.wall, m.room, m.catalogue) : { ok: false, error: `no such op ${m.op}` };
      send({ id, result });
    } catch (e) {
      send({ id, result: { ok: false, error: String(e?.message ?? e) } });
    }
  });
});
