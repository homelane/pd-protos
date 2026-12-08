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
