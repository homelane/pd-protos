// Where the Nucleus dumps and their stages are. The dumps sit in Protos's root as PD shared them (git ignores them);
// their stages go in V2's .data, which git ignores too. Either can be moved with V2_NUCLEUS_CONFIG, V2_NUCLEUS_PRICES
// and V2_NUCLEUS_STAGES.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
export const CONFIG = process.env.V2_NUCLEUS_CONFIG ?? path.join(ROOT, '../Nucleus Config Database Dump');
export const PRICES = process.env.V2_NUCLEUS_PRICES ?? path.join(ROOT, '../Nucleus Pricing Database Dump');
export const STAGES = process.env.V2_NUCLEUS_STAGES ?? path.join(ROOT, '.data/nucleus');

/** The newest stage, or the one named on the command line. */
export function stageDir(id = process.argv.find((a) => /^[a-z]+-\d{4}-\d{2}-\d{2}$/.test(a))): string {
  const ids = fs.existsSync(STAGES) ? fs.readdirSync(STAGES).filter((d) => fs.existsSync(path.join(STAGES, d, 'manifest.json'))).sort() : [];
  const pick = id ?? ids.at(-1);
  if (!pick || !ids.includes(pick)) throw new Error(`no stage ${id ?? ''} in ${STAGES}: run npm run nucleus:stage first`);
  return path.join(STAGES, pick);
}
