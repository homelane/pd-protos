// SpaceCraft v4 for visitors: a home drawn in 3D by SpaceCraft v3 itself (server/render3d.mjs, server/bake-page.js), on
// this machine's Chrome, and what a visitor's browser gets of it: geometry, finishes, pictures and the few marks the
// viewer reads, never a name, a code, a price, a model's file, a canvas room's own name or a link back to the canvas.
// About a minute (Chrome opens v3, then one home is designed and drawn). Skipped without Chrome, or with SC4X_3D=0.
import { test, after } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, cpSync, rmSync, readFileSync, existsSync, statSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { hasChrome } from '../../../../tools/release/chrome.mjs'

const HERE = path.dirname(fileURLToPath(import.meta.url))
const DATA = mkdtempSync(path.join(tmpdir(), 'sc4x-scene-'))
cpSync(path.resolve(HERE, '../../../societies/meridian-park.json'), path.join(DATA, 'meridian-park.json'))
process.env.SC4X_SOCIETIES = DATA
const skip = !hasChrome() || process.env.SC4X_3D === '0'
after(() => rmSync(DATA, { recursive: true, force: true }))

// what the packed scene's own JSON may carry: three.js's structure, the viewer's marks, nothing else
const OBJ_MARKS = new Set(['temp', 'passable', 'real', 'view', 'leaf', 'walk', 'loftFiller', 'fc', 'drape', 'stair', 'nrm', 'wall', 'room', 'in', 'mirror', 'mod', 'paint'])   // mod: a unit, for the looks' finishes; paint: a wall's colour
const MAT_MARKS = new Set(['look', 'refl', 'lin', 'gltf', 'envBase', 'fin', 'back'])   // fin: a finish, by a token only

test('a home drawn by v3 in 3D, packed for a browser with nothing of the catalogue in it', { skip: skip && 'no Chrome here (or SC4X_3D=0)', timeout: 240_000 }, async () => {
  const keepAlive = setInterval(() => {}, 1000)   // the design engine's worker lets the process go between jobs
  const Soc = await import('../server/societies.mjs')
  const { designHome } = await import('../server/server.mjs')
  const { createRenderer, sceneKey } = await import('../server/render3d.mjs')
  const R = createRenderer({ dir: path.join(DATA, 'scenes') })
  try {
    const { plan, names } = Soc.planOf('meridian-park', 'd2', false)
    const r = await designHome(plan, { name: 'test' }, {}, { names, base: plan })
    assert.ok(r.home && r.home.design && r.home.design.modules.length > 20, 'the design engine hands back the home as v3 saves it')
    const labels = {}
    for (const [id, label] of r.labels) { const room = r.design.rooms.find((x) => x.id === id); labels[label] = { id, name: room.name, type: room.type } }
    const key = sceneKey(r.home, { kitchen: null, wardrobe: {}, tv: {} })
    const meta = await R.bake(key, { home: r.home, looks: null, names: labels })
    assert.ok(meta.meshes > 300, `v3 drew ${meta.meshes} meshes`)
    assert.equal(meta.missing, 0, 'every piece\'s model loaded')

    // the pack: SC4X, a version, its JSON, its arrays and pictures
    const bin = readFileSync(R.file(key, 'bin'))
    assert.equal(bin.toString('latin1', 0, 4), 'SC4X')
    const n = bin.readUInt32LE(8), head = bin.toString('utf8', 12, 12 + n), json = JSON.parse(head)
    assert.ok(json.geometries.length > 50 && json.materials.length > 20 && json.object.children.length > 50)
    // no name anywhere, only the viewer's marks, every picture redrawn as WebP inside the pack
    const walk = (o, fn) => { fn(o); for (const c of o.children || []) walk(c, fn) }
    walk(json.object, (o) => {
      assert.ok(!o.name, `an object named "${o.name}"`)
      for (const k of Object.keys(o.userData || {})) assert.ok(OBJ_MARKS.has(k), `object mark ${k}`)
    })
    for (const m of json.materials) { assert.ok(!m.name, `a material named "${m.name}"`); for (const k of Object.keys(m.userData || {})) assert.ok(MAT_MARKS.has(k), `material mark ${k}`); if (m.userData && m.userData.fin) assert.match(m.userData.fin, /^[0-9a-f]{16}$/, 'a finish by its token only') }
    for (const t of json.textures || []) assert.ok(!t.name, `a texture named "${t.name}"`)
    for (const g of json.geometries) assert.ok(!g.name, `a geometry named "${g.name}"`)
    for (const im of json.images || []) for (const u of [].concat(im.url)) assert.ok(u && u.$i && u.$i[2] === 'image/webp', 'a picture left as it came')
    assert.ok(!json.animations || !json.animations.length)
    // and no catalogue word in its text at all
    for (const bad of [/hl_[a-z0-9]/i, /\.glb\b/i, /price|mrp|\bsku\b|catalogue|roomLabel|modType|skuId/i, /data:image/, /https?:\/\//, /₹/]) assert.ok(!bad.test(head), `the scene's JSON matches ${bad}`)

    // the rooms a browser may know: the builder's names, by public id; never the canvas's own
    const pub = R.pub(key)
    assert.ok(pub.rooms.length >= r.design.rooms.length - 2)
    const publicNames = new Set(r.design.rooms.map((x) => x.name))
    for (const room of pub.rooms) { assert.ok(room.id === null || /^r\d+$/.test(room.id)); assert.ok(room.name === null || publicNames.has(room.name), room.name) }
    for (const label of Object.keys(labels)) if (!publicNames.has(label)) assert.ok(!JSON.stringify(pub).includes(`"${label}"`), `the canvas's name ${label}`)
    assert.ok(statSync(R.picture(key)).size > 5000, 'the home\'s picture')
    assert.ok(existsSync(R.file(key, 'gz')) && statSync(R.file(key, 'gz')).size < bin.length / 2, 'sent compressed')
    // the same home again: found, not drawn again
    const t0 = Date.now(); await R.bake(key, { home: r.home }); assert.ok(Date.now() - t0 < 200)
  } finally { clearInterval(keepAlive); await R.close() }
})
