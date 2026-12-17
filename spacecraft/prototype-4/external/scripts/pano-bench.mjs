// Engine A's measure (PD, 10 Dec 2026: photoreal room views, the light mode first): one living room and one bedroom of a public
// home, each a 360 view, in Blender's light mode (EEVEE), then Cycles at a few samples with its denoiser, then Cycles at
// render.py's default 160. Records seconds and file size for each, and makes a side-by-side picture of them all.
//   node scripts/pano-bench.mjs [society/layout] [livingRoomId] [bedroomId] [--width 4096] [--only eevee,c16,c32,c160] [--out folder]
// Reads the home's kept first draft (read-only); its 3D is drawn into a throwaway folder; the pictures and bench.json go to
// ~/.protos/spacecraft-visitors/bench/<date> (outside the repo).
import { fileURLToPath } from 'node:url'; import fs from 'node:fs'; import path from 'node:path'; import os from 'node:os'; import { spawnSync } from 'node:child_process'
const HERE = path.dirname(fileURLToPath(import.meta.url))
// (Blender's own Python and numpy, so nothing is installed for it)
const SHEET = String.raw`
import bpy, sys, json, numpy as np
J = json.load(open(sys.argv[sys.argv.index('--') + 1]))
TW, TH, CW = 1024, 512, 512
rows = []
def load(f):
    im = bpy.data.images.load(f); w, h = im.size; a = np.empty(w * h * 4, dtype=np.float32); im.pixels.foreach_get(a); bpy.data.images.remove(im); return a.reshape(h, w, 4)[:, :, :3]
def shrink(a, w, h):
    ys = (np.arange(h) * a.shape[0] / h).astype(int); xs = (np.arange(w) * a.shape[1] / w).astype(int); return a[ys][:, xs]
for files in J['rows']:
    tiles = []
    for f in files:
        a = load(f); tiles.append(shrink(a, TW, TH))
        H, W = a.shape[:2]; y0 = int(H * 0.40); x0 = int(W * 0.5 - CW / 2); tiles.append(a[y0:y0 + TH, x0:x0 + CW])   # (the middle of the view, at full size)
    rows.append(np.concatenate(tiles, 1))
pad = max(r.shape[1] for r in rows); rows = [np.pad(r, ((0, 8), (0, pad - r.shape[1]), (0, 0)), constant_values=1.0) for r in rows]
img = np.concatenate(rows[::-1], 0); h, w = img.shape[:2]   # (Blender's rows run bottom up: the first setting on top)
out = bpy.data.images.new('sheet', w, h, alpha=False); out.pixels.foreach_set(np.concatenate([img, np.ones((h, w, 1), dtype=np.float32)], -1).ravel())
out.file_format = 'JPEG'; out.save(filepath=J['out'], quality=88)
`
const args = process.argv.slice(2), opt = (k, d) => { const i = args.indexOf(k); return i >= 0 ? args[i + 1] : d }, pos = args.filter((a, i) => !a.startsWith('--') && !(i && args[i - 1].startsWith('--')))
const [home = 'avalon-park/d1', livingId = 'r2', bedId = 'r8'] = pos, width = Number(opt('--width', 4096))
const OUT = opt('--out', null) || path.join(os.homedir(), '.protos', 'spacecraft-visitors', 'bench', new Date().toISOString().slice(0, 10)); fs.mkdirSync(OUT, { recursive: true })
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'sc4x-bench-'))
process.env.PORT = '0'; process.env.SC4X_FIRST_CUTS_MAKE = '0'; process.env.SC4X_SCENES = path.join(TMP, 'scenes')
const S = await import(path.join(HERE, '../server/server.mjs')), R = await import(path.join(HERE, '../server/renders.mjs'))
const keep = setInterval(() => {}, 1000)
const [society, layout] = home.split('/'), b = { society, layout, answers: { level: 'complete' }, looks: {} }
let t = Date.now()
const living = await S.renderPrep(b, livingId), bed = await S.renderPrep(b, bedId)
const prepS = (Date.now() - t) / 1000
const own = (p, id) => p.parts.find((x) => x.id === id) || p.parts[0]
const rooms = [own(living, livingId).label, own(bed, bedId).label]
console.log(`${home}: the 3D in ${prepS.toFixed(1)} s; rooms ${rooms.join(', ')}`)
const SETS = [
  { id: 'eevee', name: 'EEVEE (light mode), 64 samples', engine: 'eevee', samples: 64 },
  { id: 'c16', name: 'Cycles, 16 samples, denoised', engine: 'cycles', samples: 16 },
  { id: 'c32', name: 'Cycles, 32 samples, denoised', engine: 'cycles', samples: 32 },
  { id: 'c160', name: 'Cycles, 160 samples (render.py default), denoised', engine: 'cycles', samples: 160 },
].filter((s) => !opt('--only') || opt('--only').split(',').includes(s.id))
const results = []
for (const s of SETS) {
  const dir = path.join(OUT, s.id); fs.rmSync(dir, { recursive: true, force: true }); fs.mkdirSync(dir, { recursive: true })
  const req = { kind: 'pano', engine: s.engine, samples: s.samples, width, rooms, pieces: living.pieces, out: dir }
  fs.writeFileSync(path.join(dir, 'req.json'), JSON.stringify(req))
  t = Date.now()
  const run = spawnSync(R.BLENDER, ['-b', '--factory-startup', '-P', R.RENDER_PY, '--', living.glb, living.glbMeta, path.join(dir, 'req.json')], { encoding: 'utf8', maxBuffer: 512e6 })
  const wall = (Date.now() - t) / 1000
  fs.writeFileSync(path.join(dir, 'blender.log'), (run.stdout || '') + (run.stderr || ''))
  let done = null; try { done = JSON.parse(fs.readFileSync(path.join(dir, 'done.json'), 'utf8')) } catch {}
  if (!done) { console.log(`${s.id}: failed (${dir}/blender.log)`); results.push({ ...s, failed: true }); continue }
  const images = done.images.map((x) => ({ room: x.label, seconds: x.s, bytes: fs.statSync(path.join(dir, x.file)).size, file: path.join(s.id, x.file), at: x.at, face: x.face }))
  const per = images.reduce((a, x) => a + x.seconds, 0)
  results.push({ ...s, wall: +wall.toFixed(1), load: +(wall - per).toFixed(1), images })
  console.log(`${s.name}: ${images.map((x) => `${x.room} ${x.seconds} s, ${(x.bytes / 1e6).toFixed(2)} MB`).join(' · ')} · Blender ${wall.toFixed(1)} s in all (${(wall - per).toFixed(1)} s opening the home)`)
}
fs.writeFileSync(path.join(OUT, 'bench.json'), JSON.stringify({ home, rooms, width, prepS, at: new Date().toISOString(), machine: `${os.cpus()[0].model}, ${os.cpus().length} cores`, results }, null, 1))
// the side-by-side: a row a setting, the living room and the bedroom side by side (each 360 view shrunk), and a detail of each
// at full size, where noise and blotches show
const sheet = { out: path.join(OUT, 'side-by-side.jpg'), rows: results.filter((x) => !x.failed).map((x) => x.images.map((i) => path.join(OUT, i.file))) }
fs.writeFileSync(path.join(TMP, 'sheet.json'), JSON.stringify(sheet))
const sh = spawnSync(R.BLENDER, ['-b', '--factory-startup', '--python-expr', SHEET, '--', path.join(TMP, 'sheet.json')], { encoding: 'utf8', maxBuffer: 64e6 })
if (!fs.existsSync(sheet.out)) console.log('the side-by-side failed:', (sh.stdout || '').slice(-800), sh.stderr)
console.log(`bench: ${OUT}`)
fs.rmSync(TMP, { recursive: true, force: true }); clearInterval(keep); process.exit(0)

