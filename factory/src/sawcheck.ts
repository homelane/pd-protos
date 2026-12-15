// npm run saw:check -- <file.ptx or folder> ...: read each PTX file with the independent reader and replay every cut.
// Prints, per file, its patterns, sheets and parts, and every error; exits 1 if any file fails.
import fs from 'node:fs';
import path from 'node:path';
import { checkPtx } from './ptxcheck.ts';

const files = (p: string): string[] => fs.statSync(p).isDirectory() ? fs.readdirSync(p).flatMap((x) => files(path.join(p, x))) : /\.ptx$/i.test(p) ? [p] : [];
const all = process.argv.slice(2).flatMap(files);
if (!all.length) { console.error('Give PTX files or folders: npm run saw:check -- .data/batches/<id>'); process.exit(2); }
let bad = 0;
for (const f of all) {
  const c = checkPtx(fs.readFileSync(f, 'latin1'));
  const sheets = c.patterns.reduce((a, p) => a + p.run, 0), books = c.patterns.filter((p) => p.run > 1).length;
  console.log(`${c.errors.length ? 'FAIL' : 'ok  '} ${f}: ${c.patterns.length} patterns on ${sheets} sheets (${books} run as books), ${c.parts.length} parts${c.warnings.length ? `, ${c.warnings.length} warnings` : ''}`);
  for (const e of c.errors.slice(0, 20)) console.log(`       ${e}`);
  if (c.errors.length) bad++;
}
process.exit(bad ? 1 : 0);
