// SKU Creator V3, loop L1: what the server serves for the sofa (one line in src/server.mjs hands these over). Reads only:
// the page and its code, the builder and rulebook, three.js's room light and GLB exporter from SKU Creator V2's packages,
// the scanned fabrics 3D Studio keeps (3D Studio Alterego/assets/processed, Poly Haven, CC0; not in git) and the Capria's
// store photos (.data/sofa/photos, from the HomeLane Store's public pages) for the side-by-side.
import fs from 'node:fs';
import path from 'node:path';

const ROOT = path.resolve(import.meta.dirname, '..');
let M = null; const maker = () => M;   // loaded once, at the first maker request (sofaPost or sofaReady)
export async function sofaReady() { M ??= await import('./sofa-maker.mjs'); }
const THREE = process.env.V3_THREE ?? path.resolve(ROOT, '../SKU Creator V2/node_modules/three');
const STUDIO = path.resolve(ROOT, '../3D Studio Alterego/assets/processed');
const JS = 'text/javascript; charset=utf-8';
const FILES = {
  '/sofa.html': ['web/sofa.html', 'text/html; charset=utf-8'], '/sofa.js': ['web/sofa.js', JS], '/sofa3d.js': ['web/sofa3d.js', JS],
  '/src/sofa.mjs': ['src/sofa.mjs', JS], '/src/rules/sofa.mjs': ['src/rules/sofa.mjs', JS],
  '/sofa-maker.html': ['web/sofa-maker.html', 'text/html; charset=utf-8'], '/sofa-maker.js': ['web/sofa-maker.js', JS],
};
const JSONT = 'application/json; charset=utf-8';
const three = (rel) => fs.readFileSync(path.join(THREE, 'examples/jsm', rel), 'utf8').replace(/from 'three'/g, "from '/vendor/three.module.js'");

/** [body, content type] for a sofa path, or null */
export function sofaGet(p) {
  if (FILES[p]) return [fs.readFileSync(path.join(ROOT, FILES[p][0])), FILES[p][1]];
  if (p === '/vendor/RoomEnvironment.js') return [three('environments/RoomEnvironment.js'), JS];
  if (p === '/vendor/GLTFExporter.js') return [three('exporters/GLTFExporter.js').replace("from './../utils/TextureUtils.js'", "from '/vendor/TextureUtils.js'"), JS];
  if (p === '/vendor/TextureUtils.js') return [three('utils/TextureUtils.js'), JS];
  const fm = p.match(/^\/fabric\/([a-z_]+)\/(albedo|normal|orm)\.jpg$/);
  if (fm) {
    for (const size of [2048, 1024]) { const f = path.join(STUDIO, `${fm[1]}-${size}`, `${fm[2]}.jpg`); if (fs.existsSync(f)) return [fs.readFileSync(f), 'image/jpeg']; }
    return null;
  }
  // the sofa maker (src/sofa-maker.mjs): its jobs, one job, a job's photos, renders and GLB
  if (p === '/api/sofa/maker') return [JSON.stringify({ jobs: maker().list(), cameras: maker().CAMERAS }), JSONT];
  const mj = p.match(/^\/api\/sofa\/maker\/([a-z0-9-]+)(?:\/file\/(.+))?$/);
  if (mj) {
    try {
      if (!mj[2]) return [JSON.stringify(maker().get(mj[1])), JSONT];
      const f = maker().fileOf(mj[1], mj[2]);
      return fs.existsSync(f) ? [fs.readFileSync(f), f.endsWith('.glb') ? 'model/gltf-binary' : f.endsWith('.png') ? 'image/png' : 'image/jpeg'] : null;
    } catch (e) { return [JSON.stringify({ error: e.message }), JSONT]; }
  }
  // a sofa's models: as V3 draws it, and its cloth pass from Blender (scripts/blender/sofa_cloth.py) in cloth/
  const gm = p.match(/^\/sofa\/models\/((?:cloth\/)?[a-z0-9_.x-]+\.glb)$/);
  if (gm) { const f = path.join(ROOT, 'data/sofa/models', gm[1]); return fs.existsSync(f) ? [fs.readFileSync(f), 'model/gltf-binary'] : null; }
  const ph = p.match(/^\/sofa\/photos\/([a-z0-9_-]+\.(jpg|png))$/);
  if (ph) { const f = path.join(ROOT, '.data/sofa', ph[1].startsWith('render') ? 'renders' : 'photos', ph[1]); return fs.existsSync(f) ? [fs.readFileSync(f), ph[2] === 'png' ? 'image/png' : 'image/jpeg'] : null; }
  return null;
}

/** the sofa's writes, on 127.0.0.1 like everything here: build a configuration (no browser: its parts, numbers and checks),
 *  start a sofa maker job, propose, run a pass, approve by name. [status, object] */
export async function sofaPost(p, x) {
  await sofaReady();
  try {
    if (p === '/api/sofa/build') {
      const { buildSofa, checkSofa } = await import('./sofa.mjs'), s = buildSofa(x.config ?? {});
      return [200, { name: s.name, code: s.code, asSold: s.asSold, config: s.config, W: s.W, D: s.D, H: s.H, derived: s.derived, looks: s.looks, parts: s.parts, checks: checkSofa(s), rulesVersion: s.rulesVersion }];
    }
    if (p === '/api/sofa/maker') return [200, M.create(x)];
    const m = p.match(/^\/api\/sofa\/maker\/([a-z0-9-]+)\/(propose|pass|approve)$/);
    if (m?.[2] === 'propose') { M.propose(m[1]).catch(() => {}); return [202, { started: true, note: 'about a minute: follow the job' }]; }
    if (m?.[2] === 'pass') return [202, M.startPass(m[1])];
    if (m?.[2] === 'approve') return [200, M.approve(m[1], { by: x.by })];
    return [404, { error: 'not found' }];
  } catch (e) { return [400, { error: e.message }]; }
}
