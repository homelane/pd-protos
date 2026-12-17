// Design trials (PD, 9 Nov 2026: "Can this 3D drawing be done by a Haiku or a Sonnet model as well, with an equal degree
// of precision? ... In the sofa category, I would want to see all the fabric options created by Sonnet and Haiku"): the
// runs designs/scripts/trial.ts made, each sofa drawn by V1's live design and by each model from the same brief, and
// each drawn in every fabric of its range from what the run kept (each part's colour in each fabric). Nothing a model
// wrote runs here: the parts are data.
import fs from 'node:fs';
import path from 'node:path';
import { elevationSvg, measure, type GeometryIR, type Part } from '@v2/geometry';
import { irToGlb } from './glb.ts';

const ROOT = path.resolve(import.meta.dirname, '../../..');
const DIR = process.env.V2_TRIALS ?? path.join(ROOT, 'designs/trials');
const SAFE = /^[a-z0-9][a-z0-9_-]{0,80}$/;

/** every run, newest first, as its index says */
export function trials() {
  if (!fs.existsSync(DIR)) return { runs: [] };
  const runs = fs.readdirSync(DIR).filter((d) => SAFE.test(d) && fs.existsSync(path.join(DIR, d, 'index.json'))).sort().reverse()
    .map((d) => JSON.parse(fs.readFileSync(path.join(DIR, d, 'index.json'), 'utf8')));
  return { runs };
}

type Kept = { parts: Part[] | null; colours: Record<string, string[]> | null };
/** one result in one fabric: its parts with that fabric's colours */
function inFabric(run: string, design: string, by: string, fabric: string | null): GeometryIR | null {
  if (![run, design, by].every((x) => SAFE.test(x))) throw new Error('no such trial');
  const f = path.join(DIR, run, design, `${by}.json`);
  if (!fs.existsSync(f)) return null;
  const k = JSON.parse(fs.readFileSync(f, 'utf8')) as Kept;
  if (!k.parts?.length) return null;
  const cols = fabric ? k.colours?.[fabric] : null;
  const parts = k.parts.map((p, i) => (cols?.[i] ? { ...p, color: cols[i] } : p));
  return { parts, bounds: measure(parts), metrics: {} };
}

export async function trialRoute(p: string, q: URLSearchParams): Promise<{ status?: number; type?: string; body: unknown } | null> {
  if (p === '/api/trials') return { body: trials() };
  const m = p.match(/^\/api\/trials\/([^/]+)\/([^/]+)\/([^/]+)\/(front\.svg|model\.glb)$/);
  if (!m) return null;
  const ir = inFabric(m[1], m[2], m[3], q.get('fabric'));
  if (!ir) return { status: 404, body: { error: 'no such result' } };
  if (m[4] === 'front.svg') return { type: 'image/svg+xml', body: elevationSvg(ir, { colorFor: (x) => x.color ?? '#c8ccd1' }) };
  return { type: 'model/gltf-binary', body: Buffer.from(await irToGlb(ir, (x) => x.color ?? '#c8ccd1', `${m[2]}-${m[3]}`, { originAtBottom: true })) };
}
