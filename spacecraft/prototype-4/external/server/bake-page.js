/* SpaceCraft v4 for visitors: a visitor's home drawn in 3D by SpaceCraft v3 itself. Run inside v3's own canvas page
 * (prototype-3/editor.html) in a headless Chrome on this machine (server/render3d.mjs): it opens the home as v3 opens a
 * saved home, paints it in the looks the visitor chose (js/kitchen_styles.js), waits for every piece's model, and builds
 * v3's 3D view with all it draws (js/view3d.js, fronts3d.js, real3d.js, light3d.js, look3d.js), the walk's false
 * ceilings too. Then it packs the scene for a browser: geometry, materials, textures, lights and the few marks the
 * visitor's viewer needs (a wall, which room, glass you walk through). Nothing of the catalogue goes with it: every name,
 * every note, every link back to the canvas and every model's own node names are taken off before it is packed, and
 * the images are drawn again (WebP, at most 1024 px), so no file name or metadata rides along.
 *
 * A villa's floors are drawn one by one; a floor above stands over its staircase as v3 draws a home on two floors
 * (js/floors.js): the stair's steps and glass on the floor it stands on, the floor above's slab cut over it and railed.
 *
 * window.SC4X_BAKE({ id, looks, picture }) -> { pack: base64, meta }
 *   looks: { kitchen: styleId, wardrobe: { '*': styleId, [roomLabel]: styleId }, tv: { ... } } (v3's style ids)
 *   picture: [w, h] for the home's picture (the dollhouse, as v3 frames it), or null
 */
(() => {
  // nobody is at this page to answer a dialog (a home with no main door, changes not saved): one would hold it for ever
  window.alert = () => {}; window.confirm = () => true; window.prompt = () => null; window.onbeforeunload = null
  const KEEP = ['temp', 'passable', 'real', 'view', 'leaf', 'walk', 'loftFiller', 'fc', 'drape', 'stair', 'mod', 'paint']   // marks the viewer reads
  const MAT_KEEP = ['look', 'refl', 'lin', 'gltf', 'envBase', 'back']
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
  const FINTOK = new Map()                                                                                     // a finish's key -> its token, this bake
  const ENCODED = new Map(), BYURL = new Map()                                                                // a picture's WebP, by its content's hash
  let _mirror = null, _plain = null
  const MIRROR = () => _mirror || (_mirror = Object.assign(new THREE.MeshStandardMaterial({ color: 0xe9eef2, metalness: 1, roughness: 0.03 }), { userData: { look: 'mirror' } }))
  const PLAIN = () => _plain || (_plain = new THREE.MeshStandardMaterial({ color: 0xd9d6d0, roughness: 0.8 }))

  // a look is a style's id (js/kitchen_styles.js), or a theme's (server/themes.mjs: v3's js/living_themes.js), painted
  // shade by shade from the finish library (js/finish_library.js), as the theme's own dress() paints its cabinets:
  //   kitchen { theme, counter, base, wall, tall, loft }   its counter style's worktop and splash, then its fronts' shades
  //   tv      { theme, style, units, panels }             its TV style, then its units' and its panels' shades
  //   wardrobe { finish, loft }                            the shutters' shade and the loft's
  function paintLooks(looks) {
    if (!window.SCStyles || !looks) return []
    const done = [], room = (label) => layer.find('.room').find((r) => r.getAttr('roomLabel') === label)
    const roleIn = (fam, g) => (SCStyles.roleIn ? SCStyles.roleIn(fam, g) : null), hlRole = (g) => (((MODULES[g.getAttr('modType')] || {}).hl) || {}).role || ''
    const shade = (code, target, units) => { if (!code || !window.SCFinishes || (units && !units.length)) return false
      const r = SCFinishes.paint(code, target, { quiet: true, ...(units ? { units } : {}) }); return !!(r && r.count) }
    const paint = (fam, look, r) => {
      if (!look) return false
      if (typeof look === 'string') return !!SCStyles.apply(look, { quiet: true, ...(r ? { room: r } : fam === 'kitchen' ? {} : { all: true }) })
      const inScope = (g) => !r || roomOf(g) === r
      if (fam === 'kitchen' && look.style) { const ok = !!SCStyles.apply(look.style, { quiet: true })   // a room style's kitchen: its HomeLane style, then its own fronts
        return [ok, ...['base', 'wall', 'tall', 'loft'].map((p) => shade(look[p], p))].some(Boolean) }
      if (fam === 'kitchen' && look.theme) { if (look.counter) SCStyles.apply(look.counter, { quiet: true })
        return ['base', 'wall', 'tall', 'loft'].map((p) => shade(look[p], p)).some(Boolean) }
      if (fam === 'tv' && look.theme) { if (look.style) SCStyles.apply(look.style, { quiet: true, ...(r ? { room: r } : { all: true }) })
        const tv = layer.find('.modular').filter((g) => roleIn('tv', g) && inScope(g)), panels = tv.filter((g) => /Panel$|panel|fluted/i.test(hlRole(g)))
        return [shade(look.units, 'tv', tv.filter((g) => !panels.includes(g))), shade(look.panels, 'tv', panels)].some(Boolean) }
      if (fam === 'wardrobe' && look.finish) { const w = layer.find('.modular').filter((g) => inScope(g))
        return [shade(look.finish, 'wardrobes', w.filter((g) => roleIn('wardrobe', g) === 'shutter')), shade(look.loft, 'wardrobeLofts', w.filter((g) => roleIn('wardrobe', g) === 'loft'))].some(Boolean) }
      return false
    }
    if (looks.kitchen) done.push(['kitchen', paint('kitchen', looks.kitchen, null)])
    for (const fam of ['wardrobe', 'tv']) {
      const m = looks[fam] || {}
      if (m['*']) done.push([fam, paint(fam, m['*'], null)])
      for (const [label, look] of Object.entries(m)) { if (label === '*') continue; const r = room(label); if (r) done.push([`${fam}:${label}`, paint(fam, look, r)]) }
    }
    return done
  }
  // every placed piece's model (data/models, loaded when a piece is placed): until each is in, or 25 s
  async function models() {
    const end = Date.now() + 25000
    for (;;) {
      const missing = layer.find('.sku').map((g) => g.getAttr('skuId')).filter((id) => SKUS[id] && !SKUS[id].proto && SKUS[id].glb !== false)
        .concat(window.HL_UNITS ? (HL_UNITS.need(), HL_UNITS.pending()) : [])   // and a unit's model that is a file (SKU Creator V2's)
      if (!missing.length || Date.now() > end) return missing.length
      await sleep(250)
    }
  }
  // a staircase on this floor (js/floors.js), as the walk climbs it: from the floor in front of its first tread, up the
  // middle of each tread and landing (each at its top), to the floor above beyond where you step off. Feet, on the canvas
  function stairPaths() {
    if (!window.SCFloors) return []
    const MMFT = 304.8
    return layer.find('.sku').filter((n) => SCFloors.isStair(n)).map((n) => {
      const p = SCFloors.stairPlan(n.getAttr('skuId')); if (!p || !(p.steps || []).length) return null
      const W = (p.w_mm / MMFT) * FT, left = n.getAttr('turn') === 'left', T = n.getTransform()
      const at = (x, z) => { const q = T.point({ x: ((left ? -x : x) / MMFT) * FT + W / 2, y: (z / MMFT) * FT }); return [q.x / FT, q.y / FT] }
      const steps = p.steps.slice().sort((a, b) => a.y - b.y), t0 = steps[0]
      const out = [[...at(t0.x0 - 650, (t0.z0 + t0.z1) / 2), 0]]                      // the first flight climbs along x
      for (const q of steps) out.push([...at((q.x0 + q.x1) / 2, (q.z0 + q.z1) / 2), q.y / MMFT])
      const e = (p.edges || []).find((x) => x.kind === 'arrive')
      if (e) { const mx = (e.a[0] + e.b[0]) / 2, mz = (e.a[1] + e.b[1]) / 2, along = Math.abs(e.a[1] - e.b[1]) < 1, out1 = along ? (mz > p.d_mm / 2 ? 1 : -1) : (mx > 0 ? 1 : -1)
        out.push([...at(along ? mx : mx + out1 * 700, along ? mz + out1 * 700 : mz), p.floor_mm / MMFT]) }
      return { path: out.map((q) => q.map((v) => Math.round(v * 1000) / 1000)) }
    }).filter(Boolean)
  }
  const roomsOf = () => layer.find('.room').map((r) => ({ label: r.getAttr('roomLabel') || '', rtype: r.getAttr('rtype') || '', x: r.x() / FT, y: r.y() / FT, w: r.width() / FT, h: r.height() / FT,
    ops: (r.openings || []).filter((o) => o.getLayer && o.getLayer()).map((o) => ({ side: o.getAttr('side'), c: (o.getAttr('off') || 0) / FT, w: (o.getAttr('wpx') || 0) / FT, type: o.getAttr('openType'),
      slide: !!o.getAttr('slide'), open: !!o.getAttr('open'), passage: !!o.getAttr('passage') })) }))

  // ---------------------------------------------------------------- taking the canvas off the scene
  // for the packing only: the marks, names and links are put back after it, since v3's models and finishes are shared
  // between its scenes (a model's materials, a style's backsplash) and the next home is built in this same page
  function strip(scene) {
    const nodes = layer.find('.room'), undo = []
    const roomIx = (n) => { const i = nodes.indexOf(n); return i >= 0 ? i : null }
    const walls = new Set(scene.userData.walls || [])
    const hold = (o, keys) => undo.push([o, Object.fromEntries(keys.map((k) => [k, o[k]]))])
    const lamps = scene.children.filter((c) => c.userData && c.userData.scLamp)   // the evening's lamps: the viewer lights them
    lamps.forEach((c) => scene.remove(c)); undo.push([null, () => lamps.forEach((c) => scene.add(c))])
    const mats = new Set(), texs = new Set(), geos = new Set()
    scene.traverse((o) => {
      const u = o.userData || {}, out = {}
      for (const k of KEEP) if (u[k] != null && typeof u[k] !== 'object' && typeof u[k] !== 'function') out[k] = u[k]
      if (u.nrm && u.nrm.isVector3) out.nrm = u.nrm.toArray()
      if (walls.has(o)) out.wall = 1
      if (u.node && u.node._sc4xMod != null) out.mod = u.node._sc4xMod   // a unit: the looks' finishes swap on it in the browser (styles)
      const r = u.room && roomIx(u.room); if (r != null) out.room = r
      const n = u.node && u.node.getAttr && typeof roomOf === 'function' ? roomOf(u.node) : null, rn = n ? roomIx(n) : null; if (rn != null) out.in = rn   // a unit or a piece: its room
      // a curtain or blind from the catalogue (d2 'hlcurtain', js/hl_complete.js): the walk goes through it as through a
      // sliding door's glass, or a curtain across a balcony's door shuts the balcony (v3's own walk still stops at it)
      if (u.node && u.node.getAttr && typeof MODULES !== 'undefined' && (MODULES[u.node.getAttr('modType')] || {}).d2 === 'hlcurtain') out.drape = 1
      // a mirror (js/fronts3d.js) reflects by a pass of its own each frame: packed as a polished silver the room's light
      // shows in; any other drawn-by-shader surface as a plain one
      if (o.isMesh && (u.mirror || (o.material && o.material.isShaderMaterial))) { hold(o, ['material']); o.material = u.mirror ? MIRROR() : PLAIN(); if (u.mirror) out.mirror = 1 }
      hold(o, ['userData', 'name', 'animations']); o.userData = out; o.name = ''; o.animations = []
      if (o.geometry) geos.add(o.geometry)
      for (const m of [].concat(o.material || [])) if (m) mats.add(m)
    })
    for (const g of geos) { hold(g, ['userData', 'name']); g.userData = {}; g.name = '' }
    for (const m of mats) {
      const mu = m.userData || {}, keep = {}
      for (const k of MAT_KEEP) if (mu[k] != null && typeof mu[k] !== 'object') keep[k] = mu[k]
      if (mu.fin && FINTOK.has(mu.fin)) keep.fin = FINTOK.get(mu.fin)   // its finish, by a token only (never the catalogue's code)
      hold(m, ['userData', 'name', 'envMap']); m.userData = keep; m.name = ''; m.envMap = null   // the room's reflection light is the viewer's own
      for (const t of ['map', 'normalMap', 'roughnessMap', 'metalnessMap', 'alphaMap', 'emissiveMap', 'aoMap', 'bumpMap', 'clearcoatNormalMap', 'clearcoatMap', 'clearcoatRoughnessMap', 'lightMap', 'displacementMap', 'specularMap'])
        if (m[t] && m[t].isTexture) texs.add(m[t])
    }
    for (const t of texs) { hold(t, ['userData', 'name']); t.userData = {}; t.name = '' }
    hold(scene, ['userData', 'name', 'environment']); scene.userData = {}; scene.name = ''; scene.environment = null
    return () => { for (let i = undo.length - 1; i >= 0; i--) { const [o, v] = undo[i]; if (!o) v(); else Object.assign(o, v) } }
  }

  // ---------------------------------------------------------------- packing: arrays and pictures in one binary
  async function pack(json, lap = {}, t0 = performance.now()) {
    const parts = [], at = { n: 0 }
    const put = (u8) => { const off = at.n; parts.push(u8); at.n += u8.byteLength; const pad = (4 - (at.n % 4)) % 4; if (pad) { parts.push(new Uint8Array(pad)); at.n += pad } return off }
    const TYPES = { Float32Array, Uint16Array, Uint32Array, Int16Array, Int32Array, Uint8Array, Int8Array }
    const packArr = (a) => { if (!a || !Array.isArray(a.array)) return; const T = TYPES[a.type] || Float32Array, ta = new T(a.array); a.array = { $b: [put(new Uint8Array(ta.buffer)), ta.length] } }
    for (const g of json.geometries || []) {
      const d = g.data; if (!d) continue
      for (const a of Object.values(d.attributes || {})) packArr(a)
      for (const list of Object.values(d.morphAttributes || {})) for (const a of list) packArr(a)
      if (d.index) packArr(d.index)
      // a model's interleaved arrays (a catalogue GLB's): three writes them as lists of numbers, 9.6 MB of text in a large
      // home (PD, 22 Nov 2026: "see how we can lighten the assets so that it loads quickly"); packed as binary instead
      for (const [k, v] of Object.entries(d.arrayBuffers || {})) if (Array.isArray(v)) { const ta = new Uint32Array(v); d.arrayBuffers[k] = { $a: [put(new Uint8Array(ta.buffer)), ta.length] } }
    }
    lap.arrays = Math.round(performance.now() - t0)
    // every picture drawn again at once (the encoder works off the page's thread), each the same way once
    const seen = new Map()
    async function encode(url) {
      // first by the picture's text itself, sampled (decoding and hashing every picture again cost 8 s a home); then by
      // what it holds
      const quick = `${url.length}|${url.slice(0, 160)}|${url.slice(-160)}|${Array.from({ length: 24 }, (_, i) => url.charCodeAt(Math.floor((i + 1) * url.length / 25))).join('.')}`
      if (BYURL.has(quick)) return BYURL.get(quick)
      const got = await encodeBlob(url); BYURL.set(quick, got); if (BYURL.size > 600) BYURL.delete(BYURL.keys().next().value)
      return got
    }
    async function encodeBlob(url) {
      // a model's picture is the same in most homes: drawn again once a session, found by what it holds
      const blob = await (await fetch(url)).blob(), id = Array.from(new Uint8Array(await crypto.subtle.digest('SHA-1', await blob.arrayBuffer())), (x) => x.toString(16).padStart(2, '0')).join('')
      if (ENCODED.has(id)) return ENCODED.get(id)
      const bmp = await createImageBitmap(blob)
      const k = Math.min(1, 1024 / Math.max(bmp.width, bmp.height)), w = Math.max(1, Math.round(bmp.width * k)), h = Math.max(1, Math.round(bmp.height * k))
      const c = new OffscreenCanvas(w, h); c.getContext('2d').drawImage(bmp, 0, 0, w, h); bmp.close()
      const out = new Uint8Array(await (await c.convertToBlob({ type: 'image/webp', quality: 0.86 })).arrayBuffer())
      ENCODED.set(id, out); if (ENCODED.size > 600) ENCODED.delete(ENCODED.keys().next().value)
      return out
    }
    const urls = []
    for (const im of json.images || []) for (const u of [].concat(im.url)) if (typeof u === 'string' && u.startsWith('data:') && !seen.has(u)) { seen.set(u, null); urls.push(u) }
    const bytes = await Promise.all(urls.map((u) => encode(u).catch(() => null)))
    urls.forEach((u, i) => seen.set(u, bytes[i] ? { $i: [put(bytes[i]), bytes[i].byteLength, 'image/webp'] } : null))
    const ref = (u) => (typeof u === 'string' ? seen.get(u) || null : null)
    for (const im of json.images || []) im.url = Array.isArray(im.url) ? im.url.map(ref) : ref(im.url)
    lap.images = Math.round(performance.now() - t0); lap.nImages = (json.images || []).length
    const head = new TextEncoder().encode(JSON.stringify(json))
    const total = 12 + head.byteLength + ((4 - (head.byteLength % 4)) % 4) + at.n
    const buf = new Uint8Array(total), dv = new DataView(buf.buffer)
    buf.set([0x53, 0x43, 0x34, 0x58])                     // SC4X
    dv.setUint32(4, 1, true); dv.setUint32(8, head.byteLength, true)
    buf.set(head, 12)
    let o = 12 + head.byteLength + ((4 - (head.byteLength % 4)) % 4)
    for (const p of parts) { buf.set(p, o); o += p.byteLength }
    return new Blob([buf])
  }
  const b64 = (blob) => new Promise((res) => { const fr = new FileReader(); fr.onload = () => res(String(fr.result).split(',')[1] || ''); fr.readAsDataURL(blob) })

  // the dollhouse drawn by v3's own renderer (its light, its glow), a little nearer than v3 opens it, at the size asked
  function picture(size) {
    if (!size || !v3_renderer || !v3_scene || !v3_cam) return null
    const [w, h] = size, was = v3_renderer.getPixelRatio(), pos = v3_cam.position.clone()
    v3_renderer.setPixelRatio(1); v3_renderer.setSize(w, h, false); v3_cam.aspect = w / h; v3_cam.updateProjectionMatrix()
    // the home fills the picture: the camera as far back as its bounds need, from a three-quarter view
    const box = new THREE.Box3(), t = new THREE.Box3()
    v3_scene.traverse((o) => { if (!o.isMesh || !(o.layers.mask & 1) || (o.userData && o.userData.view)) return; for (let p = o; p; p = p.parent) if (p.userData && p.userData.walk) return; t.setFromObject(o); if (!t.isEmpty()) box.union(t) })
    const c = box.getCenter(new THREE.Vector3()).setY(0), dir = new THREE.Vector3(0.52, 0.8, 0.7).normalize(), q = new THREE.Vector3(), corners = []
    for (const x of [box.min.x, box.max.x]) for (const y of [box.min.y, box.max.y]) for (const z of [box.min.z, box.max.z]) corners.push(new THREE.Vector3(x, y, z))
    let lo = 1, hi = 600
    for (let i = 0; i < 26; i++) { const mid = (lo + hi) / 2; v3_cam.position.copy(c).addScaledVector(dir, mid); v3_cam.lookAt(c); v3_cam.updateMatrixWorld()
      if (corners.every((p) => { q.copy(p).project(v3_cam); return Math.abs(q.x) <= 0.93 && Math.abs(q.y) <= 0.93 && q.z < 1 })) hi = mid; else lo = mid }
    v3_cam.position.copy(c).addScaledVector(dir, hi); v3_cam.lookAt(c); v3_cam.updateMatrixWorld()
    for (let i = 0; i < 3; i++) v3_renderer.render(v3_scene, v3_cam)   // the floors' reflection and the glow settle in a frame or two
    const url = v3_renderer.domElement.toDataURL('image/webp', 0.86)
    v3_cam.position.copy(pos); if (v3_controls) v3_controls.update()
    v3_renderer.setPixelRatio(was); resize3D()
    return url.split(',')[1] || null
  }

  // ---------------------------------------------------------------- every look's finishes, made ahead (PD, 22 Nov 2026)
  // "for the different styles ... it should not ideally change the fundamental units placed in the room. It should just
  // change the colour of things ... If I move from one type to another, the kitchen visual should change in 5 seconds":
  // each look the page offers is painted on the home in turn, here, and what finish each unit takes is kept (nothing
  // redrawn while trying them); the browser then swaps those finishes on the scene it has
  const famOf = (g) => { const R = window.SCStyles && SCStyles.roleIn; if (!R) return null
    for (const f of ['kitchen', 'wardrobe', 'tv']) { const p = R(f, g); if (p) return [f, typeof p === 'string' ? p : ''] } return null }
  function lookPasses(styles) {
    const mods = layer.find('.modular'), out = {}
    mods.forEach((g, i) => { g._sc4xMod = i })
    if (!styles || !Object.keys(styles).length) return { mods, out }
    const keep = mods.map((g) => ({ ...g.getAttrs() }))
    const STUB = ['redrawModule', 'repriceModule', 'updateSummary', 'refresh3DIfActive'], was = {}
    for (const k of STUB) { was[k] = window[k]; window[k] = () => {} }
    const bd = layer.batchDraw; layer.batchDraw = () => {}
    const ch = window.SCHomes && SCHomes.changed; if (ch) SCHomes.changed = () => {}
    try {
      for (const [id, st] of Object.entries(styles)) {
        try { paintLooks(st.looks) } catch (e) {}
        out[id] = mods.map((g) => { const f = famOf(g); return f && (!st.fam || st.fam === f[0]) ? g.getAttr('finish') || null : null })
        mods.forEach((g, i) => g.setAttrs({ ...keep[i] }))
      }
    } finally { for (const k of STUB) window[k] = was[k]; layer.batchDraw = bd; if (ch) SCHomes.changed = ch }
    return { mods, out }
  }
  async function tokOf(fk, salt) {
    if (FINTOK.has(fk)) return FINTOK.get(fk)
    const h = Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(`${salt}|${fk}`))), (x) => x.toString(16).padStart(2, '0')).join('').slice(0, 16)
    FINTOK.set(fk, h); return h
  }
  // a finish as the browser draws it: its colour, sheen, how its picture repeats, and the picture (WebP, at most 512 px)
  async function finishSpec(fk) {
    const F = (typeof FINISHES !== 'undefined' ? FINISHES : (window.FINISHES || {}))[fk]; if (!F || !window.HL_shutterMat) return null
    const m = HL_shutterMat(fk, F), end = Date.now() + 600
    while (F.tex && m.map && m.map.image && !(m.map.image.complete || m.map.image.width) && Date.now() < end) await sleep(80)
    let img = null
    try { const src = m.map && m.map.image; if (src && (src.width || src.naturalWidth)) {
      const w0 = src.naturalWidth || src.width, h0 = src.naturalHeight || src.height, k = Math.min(1, 512 / Math.max(w0, h0)), c = new OffscreenCanvas(Math.max(1, Math.round(w0 * k)), Math.max(1, Math.round(h0 * k)))
      c.getContext('2d').drawImage(src, 0, 0, c.width, c.height); img = await b64(await c.convertToBlob({ type: 'image/webp', quality: 0.85 })) } } catch (e) { img = null }
    return { c: m.color.getHex(), r: m.roughness, m: m.metalness, e: m.envMapIntensity, rep: m.map ? [m.map.repeat.x, m.map.repeat.y] : [1, 1], img }
  }

  window.SC4X_BAKE = async (job) => {
    const t0 = performance.now(), lap = {}
    window.SC4X_STEP = 'open'
    if (typeof setView === 'function') setView('2d')
    await SCHomes.openHome(job.id)
    lap.open = Math.round(performance.now() - t0)
    window.SC4X_STEP = 'styles'; const passes = lookPasses(job.styles)
    lap.styles = Math.round(performance.now() - t0)
    window.SC4X_STEP = 'looks'; const painted = paintLooks(job.looks)
    window.SC4X_STEP = 'models'; const missing = await models()
    lap.models = Math.round(performance.now() - t0)
    window.SC4X_STEP = '3d'; setView('3d')
    await sleep(60)
    if (!v3_scene) throw new Error('the 3D view did not build')
    // a villa's floor over its stairs (server/server.mjs overStairs): v3 built the floor below under it, the stair rising
    // through the opening it cut in this floor's slab and railed (js/floors.js). That floor is drawn on its own, so it
    // goes; the opening stays, and where it is goes with the scene (no slab there, nobody walks there)
    v3_scene.children.filter((c) => c.isGroup && c.children.length && c.children.every((k) => k.userData && k.userData.below)).forEach((c) => v3_scene.remove(c))
    const cuts = window.SCFloors && SCFloors.level() > 0 ? SCFloors.cuts(SCFloors.level() - 1).flatMap((c) => c.rects).map((q) => ({ x: q.x / FT, y: q.y / FT, w: q.w / FT, h: q.h / FT })) : []
    // the rooms' false ceilings, as the walk draws them (js/hl_complete.js), for the walk only
    if (window.HL_FALSE_CEILINGS) try { const g = new THREE.Group(); HL_FALSE_CEILINGS(g, _layoutCenter(), WALL_H); if (g.children.length) { g.userData = { fc: 1, walk: 1 }; g.traverse((o) => o.layers.set(1)); v3_scene.add(g) } } catch (e) {}
    const pic = picture(job.picture)
    lap.built = Math.round(performance.now() - t0)
    const rooms = roomsOf(), centre = _layoutCenter(), stairs = stairPaths()
    let meshes = 0; v3_scene.traverse((o) => { if (o.isMesh) meshes++ })
    // the finishes: every one a look gives a unit, and every one the scene shows, by token, with how each is drawn
    window.SC4X_STEP = 'finishes'
    const fins = new Set(); Object.values(passes.out).forEach((l) => l.forEach((f) => f && fins.add(f)))
    v3_scene.traverse((o) => { for (const m of [].concat(o.material || [])) if (m && m.userData && m.userData.fin) fins.add(m.userData.fin) })
    const finishes = {}, list = [...fins], stop = performance.now() + 15000
    window.SC4X_STEP = `finishes (${list.length})`
    await Promise.all(list.map((fk) => tokOf(fk, job.salt || '')))
    // all at once, in batches, and no longer than 15 s in all (a finish not drawn by then stays as the scene has it)
    for (let i = 0; i < list.length && performance.now() < stop; i += 12) {
      const got = await Promise.all(list.slice(i, i + 12).map((fk) => finishSpec(fk).catch(() => null)))
      got.forEach((sp, j) => { if (sp) finishes[FINTOK.get(list[i + j])] = sp })
    }
    const toks = Object.keys(finishes), ix = new Map(toks.map((t, i) => [t, i]))
    // each whole-home look's walls, by the room's place in the scene (its colour and its feature colour; a paper stays)
    const rlist = layer.find('.room'), walls = {}
    for (const [id, st] of Object.entries(job.styles || {})) if (st.walls) { const w = {}; rlist.forEach((r, i) => { const x = st.walls[r.getAttr('roomLabel')]; if (x) w[i] = [x.body ? parseInt(x.body.slice(1), 16) : null, x.accent ? parseInt(x.accent.slice(1), 16) : null] }); walls[id] = w }
    const styles = {}; for (const [id, l] of Object.entries(passes.out)) styles[id] = l.map((f) => (f && FINTOK.has(f) && ix.has(FINTOK.get(f)) ? ix.get(FINTOK.get(f)) : -1))
    const mods = passes.mods.map((g) => { const f = famOf(g), r = typeof roomOf === 'function' ? roomOf(g) : null; return f ? { fam: f[0], part: f[1], room: r ? r.getAttr('roomLabel') || '' : '' } : null })
    lap.finishes = Math.round(performance.now() - t0)
    window.SC4X_STEP = 'pack'; const restore = strip(v3_scene)
    let json; try { json = v3_scene.toJSON() } finally { restore() }
    lap.json = Math.round(performance.now() - t0)
    const blob = await pack(json, lap, t0)
    lap.packed = Math.round(performance.now() - t0)
    const out = { pack: await b64(blob), meta: { rooms, centre, wallH: WALL_H, wallT: WALL_T, cuts, stairs, meshes, missing, painted, lap, looks: { toks, finishes, mods, styles, walls } }, picture: pic }
    if (typeof setView === 'function') setView('2d')   // the next home builds afresh
    return out
  }
  // ---- renders (PD, 23 Nov 2026: photoreal renders a visitor asks for with a credit, made in Blender on this Mac): the home
  // as the 3D draws it, in the looks asked for, written as one GLB (glTF 2.0, metres) for Blender, with what the render
  // needs to know besides (each room's place, the walls' height, the home's lights)
  function writeGLB(root) {
    root.updateMatrixWorld(true)
    const chunks = [], views = [], accessors = [], meshes = [], nodes = [], materials = [], textures = [], images = [], samplers = [{ magFilter: 9729, minFilter: 9987, wrapS: 10497, wrapT: 10497 }]
    let len = 0; const FT2M = 0.3048
    const view = (arr, target) => { const pad = (4 - (len % 4)) % 4; if (pad) { chunks.push(new Uint8Array(pad)); len += pad }
      const bytes = new Uint8Array(arr.buffer, arr.byteOffset, arr.byteLength); chunks.push(bytes); views.push({ buffer: 0, byteOffset: len, byteLength: bytes.byteLength, ...(target ? { target } : {}) }); len += bytes.byteLength; return views.length - 1 }
    const acc = (arr, type, comp, n, minmax) => { const a = { bufferView: view(arr, comp === 5125 ? 34963 : 34962), componentType: comp, count: n, type }; if (minmax) Object.assign(a, minmax); accessors.push(a); return accessors.length - 1 }
    const texOf = new Map(), matOf = new Map(), imgCanvas = document.createElement('canvas'), ctx2 = imgCanvas.getContext('2d')
    const imageIndex = (tex) => { if (texOf.has(tex.uuid)) return texOf.get(tex.uuid); const im = tex.image; let idx = null
      try { if (im && (im.width || im.videoWidth)) { const w = Math.min(1024, im.width || 512), h = Math.min(1024, im.height || 512); imgCanvas.width = w; imgCanvas.height = h; ctx2.clearRect(0, 0, w, h); ctx2.drawImage(im, 0, 0, w, h)
          const b = atob(imgCanvas.toDataURL('image/jpeg', 0.88).split(',')[1]), u8 = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) u8[i] = b.charCodeAt(i)
          images.push({ bufferView: view(u8), mimeType: 'image/jpeg' }); textures.push({ source: images.length - 1, sampler: 0 }); idx = textures.length - 1 } } catch (e) {}
      texOf.set(tex.uuid, idx); return idx }
    const matIndex = (m) => { if (matOf.has(m.uuid)) return matOf.get(m.uuid)
      const c = m.color || new THREE.Color(1, 1, 1), op = m.transparent ? (m.opacity ?? 1) : 1
      const pbr = { baseColorFactor: [c.r, c.g, c.b, op], metallicFactor: m.metalness ?? 0, roughnessFactor: m.roughness ?? 0.8 }
      if (m.map) { const t = imageIndex(m.map); if (t != null) pbr.baseColorTexture = { index: t } }
      const out = { name: String(m.name || '').slice(0, 40), pbrMetallicRoughness: pbr, doubleSided: m.side === THREE.DoubleSide }
      // the surface relief a model carries (fabric weave, wood grain, tufting): without it a render reads as plastic
      if (m.normalMap) { const t = imageIndex(m.normalMap); if (t != null) out.normalTexture = { index: t, scale: m.normalScale ? m.normalScale.x : 1 } }
      if (m.sheen) { out.extensions = { ...(out.extensions || {}), KHR_materials_sheen: { sheenColorFactor: m.sheenColor ? [m.sheenColor.r, m.sheenColor.g, m.sheenColor.b] : [1, 1, 1], sheenRoughnessFactor: m.sheenRoughness ?? 0.6 } } }
      if (op < 0.999) out.alphaMode = 'BLEND'
      if (m.emissive && (m.emissive.r + m.emissive.g + m.emissive.b) > 0.01) out.emissiveFactor = [m.emissive.r, m.emissive.g, m.emissive.b].map((v) => Math.min(1, v * (m.emissiveIntensity ?? 1)))
      if (m.transmission) out.extensions = { ...(out.extensions || {}), KHR_materials_transmission: { transmissionFactor: m.transmission } }
      materials.push(out); matOf.set(m.uuid, materials.length - 1); return materials.length - 1 }
    const v = new THREE.Vector3(), nm = new THREE.Matrix3(); writeGLB.skipped = { n: { all: 0, written: 0, nonFinite: 0, noPrims: 0, noPos: 0 } }
    // a quantized model's attributes (V2's models: KHR_mesh_quantization, integers read as -1..1) as the GPU reads them: this
    // three.js hands back the raw integers, so a bed came out hundreds of metres long
    const den = (A) => { if (!A || !A.normalized) return 1; const a = A.array || (A.data && A.data.array); return a instanceof Int8Array ? 1 / 127 : a instanceof Uint8Array ? 1 / 255 : a instanceof Int16Array ? 1 / 32767 : a instanceof Uint16Array ? 1 / 65535 : 1 }
    const rd = (A, i, out) => { const k = den(A); out.set(A.getX(i) * k, A.getY(i) * k, A.itemSize > 2 ? A.getZ(i) * k : 0); if (k !== 1) { out.x = Math.max(-1, out.x); out.y = Math.max(-1, out.y); out.z = Math.max(-1, out.z) } return out }
    root.traverse((o) => {
      if (o.isMesh) writeGLB.skipped.n.all++
      if (!o.isMesh || !o.geometry || !o.geometry.attributes.position) { if (o.isMesh) writeGLB.skipped.n.noPos++; return }
      let vis = true; for (let p = o; p; p = p.parent) if (p.visible === false) { vis = false; break } if (!vis) { return }
      const g = o.geometry, P = g.attributes.position, N = g.attributes.normal, U = g.attributes.uv, mats = [].concat(o.material), inst = o.isInstancedMesh ? o.count : 1
      for (let k = 0; k < inst; k++) {
        const M = new THREE.Matrix4().copy(o.matrixWorld); if (o.isInstancedMesh) { const im = new THREE.Matrix4(); o.getMatrixAt(k, im); M.multiply(im) }
        nm.getNormalMatrix(M)
        const n = P.count, pos = new Float32Array(n * 3), nor = N ? new Float32Array(n * 3) : null, lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity]
        for (let i = 0; i < n; i++) { rd(P, i, v).applyMatrix4(M).multiplyScalar(FT2M); pos[i * 3] = v.x; pos[i * 3 + 1] = v.y; pos[i * 3 + 2] = v.z
          for (let j = 0; j < 3; j++) { const x = pos[i * 3 + j]; if (x < lo[j]) lo[j] = x; if (x > hi[j]) hi[j] = x }
          if (nor) { rd(N, i, v).applyMatrix3(nm).normalize(); nor[i * 3] = v.x; nor[i * 3 + 1] = v.y; nor[i * 3 + 2] = v.z } }
        if (!isFinite(lo[0])) { writeGLB.skipped.n.nonFinite++; continue }
        const attrs = { POSITION: acc(pos, 'VEC3', 5126, n, { min: lo, max: hi }) }; if (nor) attrs.NORMAL = acc(nor, 'VEC3', 5126, n)
        const groups = g.groups && g.groups.length ? g.groups : [{ start: 0, count: g.index ? g.index.count : n, materialIndex: 0 }], prims = []
        for (const gr of groups) {
          // (a glow the 3D view fakes with an added-light plane, a cove's or a lamp's, is left to Blender's own lights)
          const m = mats[gr.materialIndex || 0] || mats[0]; if (!m || m.visible === false || (m.opacity === 0) || m.blending === THREE.AdditiveBlending || (m.transparent && m.depthWrite === false && m.emissive && m.emissive.getHex() > 0)) continue
          const a = { ...attrs }
          if (U) { const t = m.map, uv = new Float32Array(U.count * 2); const ku = den(U); for (let i = 0; i < U.count; i++) { let x = U.getX(i) * ku, y = U.getY(i) * ku; if (t) { x = x * t.repeat.x + t.offset.x; y = y * t.repeat.y + t.offset.y } uv[i * 2] = x; uv[i * 2 + 1] = 1 - y } a.TEXCOORD_0 = acc(uv, 'VEC2', 5126, U.count) }
          let idx
          if (g.index) { const src = g.index.array.subarray(gr.start, gr.start + Math.min(gr.count, g.index.count - gr.start)); idx = acc(Uint32Array.from(src), 'SCALAR', 5125, src.length) }
          else { const s = gr.start, c = Math.min(gr.count, n - s), ix = new Uint32Array(c); for (let i = 0; i < c; i++) ix[i] = s + i; idx = acc(ix, 'SCALAR', 5125, c) }
          prims.push({ attributes: a, indices: idx, material: matIndex(m), mode: 4 })
        }
        if (!prims.length) { writeGLB.skipped.n.noPrims++; continue }
        writeGLB.skipped.n.written++
        meshes.push({ primitives: prims }); nodes.push({ mesh: meshes.length - 1, name: String(o.name || '').slice(0, 40) })
      }
    })
    const gltf = { asset: { version: '2.0', generator: 'SpaceCraft v4 for visitors' }, scene: 0, scenes: [{ nodes: nodes.map((_, i) => i) }], nodes, meshes, materials, accessors, bufferViews: views, buffers: [{ byteLength: len }],
      ...(textures.length ? { textures, images, samplers } : {}), ...(materials.some((m) => m.extensions) ? { extensionsUsed: [...new Set(materials.flatMap((m) => Object.keys(m.extensions || {})))] } : {}) }
    let js = new TextEncoder().encode(JSON.stringify(gltf)); const jpad = (4 - (js.length % 4)) % 4; if (jpad) { const t = new Uint8Array(js.length + jpad).fill(0x20); t.set(js); js = t }
    const bpad = (4 - (len % 4)) % 4, total = 12 + 8 + js.length + 8 + len + bpad, out = new Uint8Array(total), dv = new DataView(out.buffer)
    dv.setUint32(0, 0x46546C67, true); dv.setUint32(4, 2, true); dv.setUint32(8, total, true); dv.setUint32(12, js.length, true); dv.setUint32(16, 0x4E4F534A, true); out.set(js, 20)
    let at = 20 + js.length; dv.setUint32(at, len + bpad, true); dv.setUint32(at + 4, 0x004E4942, true); at += 8; for (const c of chunks) { out.set(c, at); at += c.byteLength }
    return out
  }
  window.SC4X_GLB = async (job) => {
    window.SC4X_STEP = 'open'; if (typeof setView === 'function') setView('2d')
    // every piece the home names known to the page first (SKU Creator V2's beds and sofas are registered a little after the
    // page opens: opened before, a fresh Chrome dropped them, and Eaton Park B3 came out with one bed of four and no sofa)
    { const want = (job.skus || []).filter(Boolean), end = Date.now() + 8000; while (want.some((id) => !SKUS[id]) && Date.now() < end) await sleep(300) }
    await SCHomes.openHome(job.id)
    window.SC4X_STEP = 'looks'; paintLooks(job.looks)
    window.SC4X_STEP = 'models'; const missingN = await models()
    window.SC4X_STEP = '3d'; setView('3d'); await sleep(60)
    if (!v3_scene) throw new Error('the 3D view did not build')
    v3_scene.children.filter((c) => c.isGroup && c.children.length && c.children.every((k) => k.userData && k.userData.below)).forEach((c) => v3_scene.remove(c))
    if (window.HL_FALSE_CEILINGS) try { const g = new THREE.Group(); HL_FALSE_CEILINGS(g, _layoutCenter(), WALL_H); if (g.children.length) v3_scene.add(g) } catch (e) {}
    // the pieces' models arrive after the view builds (a bed, a sofa: loaded as it draws): wait until the scene stops growing
    window.SC4X_STEP = 'pieces'
    { const count = () => { let n = 0; v3_scene.traverse((o) => { if (o.isMesh) n++ }); return n }; let last = -1, still = 0
      for (let i = 0; i < 60 && still < 3; i++) { await sleep(500); const n = count(); still = n === last ? still + 1 : 0; last = n } }
    window.SC4X_STEP = 'glb'
    const lights = []; v3_scene.updateMatrixWorld(true); v3_scene.traverse((o) => { if (o.isPointLight || o.isSpotLight) { const p = new THREE.Vector3().setFromMatrixPosition(o.matrixWorld).multiplyScalar(0.3048); lights.push({ kind: o.isSpotLight ? 'spot' : 'point', at: [p.x, p.y, p.z], color: '#' + o.color.getHexString(), power: o.intensity }) } })
    // the walls in the look the visitor sees (job.walls: room label -> { body, accent } colours, as the viewer paints them for a
    // whole-home look: web/house3d.js paintLooks); a paper stays as it is. Put back after, as the scene's materials are shared
    const repainted = []
    if (job.walls) v3_scene.traverse((o) => { const u = o.userData || {}
      if (!o.isMesh || Array.isArray(o.material) || (u.paint !== 'body' && u.paint !== 'accent') || !u.room || !u.room.getAttr) return
      const w = job.walls[u.room.getAttr('roomLabel')], hex = w && (u.paint === 'body' ? w.body : w.accent); if (!hex || !/^#[0-9a-f]{6}$/i.test(hex)) return
      repainted.push([o, o.material]); o.material = o.material.clone(); o.material.color.set(hex) })
    let glb; try { glb = writeGLB(v3_scene) } finally { for (const [o, m] of repainted) { o.material.dispose(); o.material = m } }
    const rooms = roomsOf(), centre = _layoutCenter()
    if (typeof setView === 'function') setView('2d')
    return { glb: await b64(new Blob([glb])), meta: { rooms, centre, wallH: WALL_H, wallT: WALL_T, lights, ft: 0.3048, meshes: writeGLB.skipped.n, missing: missingN } }
  }
  // a catalogue model on its own, for a photo a visitor says yes to (SKU Creator's preset made as one: a TV wall, a foyer
  // unit): front on and a little from above, in soft light, on a floor against a wall. The model's file (metres, origin at
  // its foot) comes from the server; only the picture goes back
  window.SC4X_MODEL_PICTURE = async (job) => {
    const [w, h] = job.size || [640, 480], bin = Uint8Array.from(atob(job.glb), (c) => c.charCodeAt(0))
    const gltf = await new Promise((res, rej) => new THREE.GLTFLoader().parse(bin.buffer, '', res, rej))
    const scene = new THREE.Scene(), obj = gltf.scene; scene.background = new THREE.Color(0xf4f2ee); scene.add(obj)
    const box = new THREE.Box3().setFromObject(obj), sz = box.getSize(new THREE.Vector3()), c = box.getCenter(new THREE.Vector3())
    const wallM = new THREE.MeshStandardMaterial({ color: 0xefe9e1, roughness: 0.95 }), floorM = new THREE.MeshStandardMaterial({ color: 0xd9cdbd, roughness: 0.8 })
    const wall = new THREE.Mesh(new THREE.PlaneGeometry(40, 20), wallM); wall.position.set(c.x, 10 + box.min.y, box.min.z - 0.005); wall.receiveShadow = true; scene.add(wall)
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(40, 40), floorM); floor.rotation.x = -Math.PI / 2; floor.position.set(c.x, box.min.y, box.min.z + 20); floor.receiveShadow = true; scene.add(floor)
    scene.add(new THREE.HemisphereLight(0xfffaf2, 0xb9ad9c, 0.75))
    const sun = new THREE.DirectionalLight(0xfff3e2, 0.9); sun.position.set(c.x - 2.5, box.max.y + 3, box.max.z + 4); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048)
    const e = Math.max(sz.x, sz.y) * 1.5; Object.assign(sun.shadow.camera, { left: -e, right: e, top: e, bottom: -e, near: 0.1, far: 30 }); sun.target.position.copy(c); scene.add(sun, sun.target)
    obj.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true } })
    const cv = document.createElement('canvas'); cv.width = w; cv.height = h
    const r = new THREE.WebGLRenderer({ canvas: cv, antialias: true, preserveDrawingBuffer: true }); r.setPixelRatio(1); r.setSize(w, h, false)
    r.outputEncoding = THREE.sRGBEncoding; r.toneMapping = THREE.ACESFilmicToneMapping; r.toneMappingExposure = 1.05; r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFSoftShadowMap
    const cam = new THREE.PerspectiveCamera(32, w / h, 0.05, 100), dir = new THREE.Vector3(0.28, 0.22, 1).normalize(), pts = []
    for (const x of [box.min.x, box.max.x]) for (const y of [box.min.y, box.max.y]) for (const z of [box.min.z, box.max.z]) pts.push(new THREE.Vector3(x, y, z))
    let lo = 0.5, hi = 60; const q = new THREE.Vector3()
    for (let i = 0; i < 24; i++) { const m = (lo + hi) / 2; cam.position.copy(c).addScaledVector(dir, m); cam.lookAt(c); cam.updateMatrixWorld(); cam.updateProjectionMatrix()
      if (pts.every((p) => { q.copy(p).project(cam); return Math.abs(q.x) <= 0.86 && Math.abs(q.y) <= 0.86 })) hi = m; else lo = m }
    cam.position.copy(c).addScaledVector(dir, hi); cam.lookAt(c)
    r.render(scene, cam); r.render(scene, cam)
    const url = cv.toDataURL('image/webp', 0.86)
    scene.traverse((o) => { if (o.geometry) o.geometry.dispose(); [].concat(o.material || []).forEach((m) => { if (!m) return; for (const k in m) if (m[k] && m[k].isTexture) m[k].dispose(); m.dispose() }) })
    r.dispose(); r.forceContextLoss()
    return url.split(',')[1] || null
  }
  window.SC4X_BAKE_READY = true
})()
