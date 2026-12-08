/* SpaceCraft v4 for visitors: the home in 3D, as SpaceCraft v3 draws it. The scene is v3's own, built on the server by
 * v3's canvas (server/bake-page.js): its furniture and units, floors, skirting, doors and windows, curtains, ceilings
 * and finishes. This lights it and moves through it as v3's 3D view does, ported from v3 (prototype-3/js, 2 Nov 2026):
 *   light3d.js  the light presets (Daylight, Evening, Neutral), true colours, the evening's ceiling lights
 *   look3d.js   the room every surface reflects, the polished floors mirroring the room, the glow and the vignette,
 *               the blurred sun shadow
 *   view3d.js   the dollhouse: orbit from above, the near walls cut away when you look in
 *   walk3d.js   the walk at eye level: drag to look, tap the floor to walk there round the furniture and through the
 *               doors, W A S D and the arrows; start inside the main door; each room from its best corner
 *   real3d.js   walking, the sun comes in by the windows and the ceilings stop it
 * three.js r137 (v3's own build) with its OrbitControls. World: feet, x east, z south, y up, the home's middle at 0.
 *
 * A villa comes as a scene a floor, each drawn by v3 as a home on two floors (js/floors.js): the staircase on the floor
 * it stands on, the floor above's slab cut over it and railed. Stacked here as v3 stacks them, the slab between cut at
 * the same opening (meta.cuts), a floor at a time to look at or walk through; nobody walks into the opening.
 *
 *   const v = SC4X_HOUSE.create(container, { lite, hero, onRoom(id), onMode(mode), onHere(id), onLevel(level) })
 *   await v.load(url, meta, { onProgress(f) })   meta: { rooms: [{ id, name, rtype, x, y, w, h, ops }], centre, wallH, wallT, cuts, bytes }
 *   await v.load([{ url, meta, level, name, offset: [x, y] ft over the ground floor }], null, { onProgress })   a villa
 *   v.level(n | null) shows floors up to n (null: the whole house)
 *   v.mode('doll' | 'walk') · v.light('day' | 'eve' | 'neutral') · v.focus(id | null) · v.goRoom(id) · v.spin(on)
 *   v.minimap(canvas) · v.setActive(on) · v.resize() · v.dispose()
 */
(() => {
  const T = window.THREE
  if (!T || window.SC4X_HOUSE) return

  // ---------------------------------------------------------------- light3d.js: the presets
  const PRESETS = {
    day: { name: 'Daylight', exposure: 1.0, env: 0.5, bg: 0xdfe8f2, hemi: [0xdde9f6, 0xa8916f, 0.5], sun: [0xfff0dc, 2.3], fill: [0xd9e4f4, 0.22], lamps: null, walk: [0xfff3e4, 0.3], indoor: { sun: 0.42, hemi: 1.35 } },
    eve: { name: 'Evening', exposure: 1.0, env: 0.16, bg: 0x1c2433, hemi: [0x34436a, 0x2b1d12, 0.14], sun: [0xffa35a, 0.18], fill: [0x5d6d96, 0.05], lamps: [0xffc58a, 1.7], walk: [0xffc58a, 1.5], indoor: { sun: 0.6, hemi: 1 } },
    neutral: { name: 'Neutral', exposure: 0.9, env: 0.85, bg: 0xeef1f5, hemi: [0xffffff, 0xd9d9d9, 0.8], sun: [0xffffff, 1.15], fill: [0xffffff, 0.35], lamps: null, walk: [0xffffff, 0.5], indoor: { sun: 0.7, hemi: 1.15 } },
  }
  // real3d.js: indoors with the ceilings on, the sun keeps its strength through the windows
  const INDOOR = { day: { sun: 1.05, hemi: 0.7 }, eve: { sun: 0.6, hemi: 0.85 }, neutral: { sun: 0.9, hemi: 1 } }

  // ---------------------------------------------------------------- look3d.js: the room every surface reflects
  const ENV = new WeakMap()
  function roomEnv(renderer, eve) {
    const cache = ENV.get(renderer) || {}; ENV.set(renderer, cache)
    const k = eve ? 'eve' : 'day'; if (cache[k]) return cache[k]
    const sc = new T.Scene()
    const g = new T.SphereGeometry(50, 48, 24), P = g.attributes.position, col = new Float32Array(P.count * 3)
    const top = eve ? [0.04, 0.06, 0.13] : [0.36, 0.56, 0.98], hor = eve ? [0.55, 0.3, 0.22] : [0.95, 0.97, 1.0], gnd = eve ? [0.06, 0.05, 0.05] : [0.46, 0.4, 0.34]
    const kTop = eve ? 0.5 : 1.05, kHor = eve ? 0.7 : 0.95, kGnd = eve ? 0.3 : 0.6
    for (let i = 0; i < P.count; i++) { const y = P.getY(i) / 50; let c
      if (y >= 0) { const t = Math.pow(y, 0.6); c = [0, 1, 2].map((j) => hor[j] * kHor * (1 - t) + top[j] * kTop * t) }
      else { const t = Math.min(1, -y * 4); c = [0, 1, 2].map((j) => hor[j] * kHor * (1 - t) + gnd[j] * kGnd * t) }
      col[3 * i] = c[0]; col[3 * i + 1] = c[1]; col[3 * i + 2] = c[2] }
    g.setAttribute('color', new T.BufferAttribute(col, 3))
    sc.add(new T.Mesh(g, new T.MeshBasicMaterial({ vertexColors: true, side: T.BackSide })))
    const lit = (w, h, x, y, z, ry, c, kk) => { const m = new T.Mesh(new T.PlaneGeometry(w, h), new T.MeshBasicMaterial({ color: new T.Color(c[0] * kk, c[1] * kk, c[2] * kk), side: T.DoubleSide })); m.position.set(x, y, z); m.rotation.y = ry; sc.add(m); return m }
    lit(40, 40, 0, 9, 0, 0, eve ? [0.5, 0.42, 0.34] : [1, 0.99, 0.97], eve ? 0.22 : 0.85).rotation.set(Math.PI / 2, 0, 0)
    lit(40, 40, 0, -8, 0, 0, eve ? [0.3, 0.22, 0.16] : [0.55, 0.47, 0.4], eve ? 0.25 : 0.65).rotation.set(-Math.PI / 2, 0, 0)
    ;[-6, 0, 6].forEach((x) => { lit(4.8, 7.1, x, 1.6, -13.9, 0, [0.08, 0.08, 0.09], 1); lit(4.2, 6.5, x, 1.6, -13.8, 0, eve ? [1, 0.75, 0.5] : [1, 0.98, 0.94], eve ? 1.6 : 3.6) })
    lit(3.2, 5.5, 14, 1.4, 3, Math.PI / 2, eve ? [0.9, 0.7, 0.5] : [0.96, 0.98, 1], eve ? 1.1 : 2.6)
    ;[[0, 14, 0], [-14, -3, Math.PI / 2]].forEach(([x, z, ry]) => lit(30, 12, x, 3, z, ry, eve ? [0.2, 0.17, 0.14] : [0.86, 0.84, 0.8], eve ? 0.3 : 0.42))
    if (eve) [[-5, 8.9, -4], [5, 8.9, -4], [-5, 8.9, 5], [5, 8.9, 5]].forEach(([x, y, z]) => { const m = new T.Mesh(new T.CircleGeometry(0.6, 16), new T.MeshBasicMaterial({ color: new T.Color(16, 12, 7), side: T.DoubleSide })); m.position.set(x, y, z); m.rotation.x = Math.PI / 2; sc.add(m) })
    const pm = new T.PMREMGenerator(renderer), env = pm.fromScene(sc, 0.035).texture; pm.dispose()
    sc.traverse((o) => { if (o.geometry) o.geometry.dispose(); if (o.material) o.material.dispose() })
    return (cache[k] = env)
  }

  // ---------------------------------------------------------------- the packed scene (server/bake-page.js)
  const TYPED = { Float32Array, Uint16Array, Uint32Array, Int16Array, Int32Array, Uint8Array, Int8Array }
  async function fetchPack(url, total, onProgress) {
    const res = await fetch(url)
    if (!res.ok) throw new Error(res.status === 503 ? 'busy' : 'The 3D view could not load.')
    if (!res.body || !res.body.getReader) return new Uint8Array(await res.arrayBuffer())
    const reader = res.body.getReader(), parts = []; let n = 0
    for (;;) { const { done, value } = await reader.read(); if (done) break; parts.push(value); n += value.byteLength; if (total && onProgress) onProgress(Math.min(1, n / total)) }
    const out = new Uint8Array(n); let o = 0; for (const p of parts) { out.set(p, o); o += p.byteLength }
    return out
  }
  async function unpack(u8) {
    const dv = new DataView(u8.buffer, u8.byteOffset, u8.byteLength)
    if (u8.byteLength < 12 || String.fromCharCode(u8[0], u8[1], u8[2], u8[3]) !== 'SC4X') throw new Error('not a scene')
    const n = dv.getUint32(8, true), json = JSON.parse(new TextDecoder().decode(u8.subarray(12, 12 + n))), base = 12 + n + ((4 - (n % 4)) % 4)
    const arr = (a) => { if (!a || !a.array || !a.array.$b) return; const [off, len] = a.array.$b, Ty = TYPED[a.type] || Float32Array; a.array = new Ty(u8.buffer.slice(u8.byteOffset + base + off, u8.byteOffset + base + off + len * Ty.BYTES_PER_ELEMENT)) }
    for (const g of json.geometries || []) { const d = g.data; if (!d) continue; Object.values(d.attributes || {}).forEach(arr); Object.values(d.morphAttributes || {}).forEach((l) => l.forEach(arr)); if (d.index) arr(d.index)
      for (const [k, v] of Object.entries(d.arrayBuffers || {})) if (v && v.$a) { const [off, len] = v.$a; d.arrayBuffers[k] = new Uint32Array(u8.buffer.slice(u8.byteOffset + base + off, u8.byteOffset + base + off + len * 4)) } }
    const urls = []
    const pic = (r) => { if (!r || !r.$i) return ''; const [off, len, type] = r.$i, u = URL.createObjectURL(new Blob([u8.subarray(base + off, base + off + len)], { type })); urls.push(u); return u }
    for (const im of json.images || []) im.url = Array.isArray(im.url) ? im.url.map(pic) : pic(im.url)
    try { return await new T.ObjectLoader().parseAsync(json) } finally { urls.forEach((u) => URL.revokeObjectURL(u)) }
  }

  // ---------------------------------------------------------------- the viewer
  function create(container, opt = {}) {
    const lite = !!opt.lite, hero = !!opt.hero
    // the drawing kept (as v3 keeps it): a still view is not drawn again, and must not go blank when the page repaints
    const renderer = new T.WebGLRenderer({ antialias: true, powerPreference: 'high-performance', preserveDrawingBuffer: true })
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, hero ? 1.25 : lite ? 1.5 : 2))
    renderer.outputEncoding = T.sRGBEncoding
    renderer.toneMapping = T.ACESFilmicToneMapping; renderer.toneMappingExposure = 1
    renderer.shadowMap.enabled = true; renderer.shadowMap.type = T.VSMShadowMap
    const cv = renderer.domElement; cv.className = 'h3-canvas'; cv.style.touchAction = 'none'
    container.appendChild(cv)
    const fadeEl = document.createElement('div'); fadeEl.className = 'h3-fade'; container.appendChild(fadeEl)
    const stairEl = document.createElement('div'); stairEl.className = 'h3-stairs'; stairEl.hidden = true; container.appendChild(stairEl)   // walking: up or down the stairs

    const S = { scene: null, meta: null, C: { ctrX: 0, ctrZ: 0, span: 40 }, H: 9, WT: 0.42, cam: null, controls: null, preset: 'day', bright: 1, active: true, spin: false, mode: 'doll',
      walls: [], floors: [], views: [], lights: {}, raf: 0, fly: null, still: 0, pose: '', walk: null, extras: null, sunWas: null, map: null, here: null, disposed: false,
      levels: [], top: null, wl: 0, voids: [], climbs: [], climb: null }
    const C3 = (x, y) => new T.Vector3(x - S.C.ctrX, 0, y - S.C.ctrZ)   // a plan point (ft) in the world
    // the floors: each a group at its height; the rooms of one floor; how high a floor stands
    const LH = () => S.H + 0.5, LY = (l) => (l || 0) * LH()   // floor to floor as v3 stacks them: the wall and a 0.5 ft slab (js/floors.js)
    const grp = (l) => (S.levels.find((x) => x.level === l) || S.levels[0] || {}).group
    const roomsOn = (l) => S.meta.rooms.filter((r) => (r.level || 0) === l)
    const hidden = (o) => { for (let p = o; p; p = p.parent) if (p.visible === false) return true; return false }

    // ---- light3d.js: true colours, the preset's light, the evening's lamps, the walk's lights
    function lights() {
      const P = PRESETS[S.preset], L = S.lights, k = S.mode === 'walk' ? INDOOR[S.preset] : { sun: 1, hemi: 1 }
      if (L.hemi) { L.hemi.color.setHex(P.hemi[0]); L.hemi.groundColor.setHex(P.hemi[1]); L.hemi.intensity = P.hemi[2] * k.hemi }
      if (L.sun) { L.sun.color.setHex(P.sun[0]); L.sun.intensity = P.sun[1] * k.sun; L.sun.shadow.radius = S.preset === 'neutral' ? 6 : 5; L.sun.shadow.normalBias = 0.035 }
      if (L.fill) { L.fill.color.setHex(P.fill[0]); L.fill.intensity = P.fill[1] }
    }
    function apply() {
      const sc = S.scene; if (!sc) return
      const P = PRESETS[S.preset]
      lights()
      sc.background = new T.Color(P.bg)
      sc.environment = roomEnv(renderer, S.preset === 'eve')
      sc.traverse((n) => { if (!n.isMesh) return; [].concat(n.material).forEach((m) => { if (!m || m.envMapIntensity == null) return; if (m.userData.envBase == null) m.userData.envBase = m.envMapIntensity / 0.5; m.envMapIntensity = m.userData.envBase * P.env }) })
      sc.children.filter((c) => c.userData.lamp).forEach((c) => sc.remove(c))
      if (P.lamps) S.meta.rooms.filter((r) => r.rtype !== 'balcony').slice().sort((a, b) => b.w * b.h - a.w * a.h).slice(0, 10).forEach((r) => {
        const L = new T.PointLight(P.lamps[0], P.lamps[1], Math.max(r.w, r.h) * 1.6 + 6, 1.6); L.position.copy(C3(r.x + r.w / 2, r.y + r.h / 2)).setY(LY(r.level) + S.H - 1.2); L.userData.lamp = true; sc.add(L) })
      if (S.extras) S.extras.traverse((n) => { if (n.isPointLight) { n.color.setHex(P.walk[0]); n.intensity = P.walk[1] } })
      // the view out of the windows at dusk (real3d.js draws its own dusk sky; here the day's, dimmed)
      S.views.forEach((m) => { if (!m.userData.col0) m.userData.col0 = m.material.color.clone(); m.material.color.copy(m.userData.col0).multiplyScalar(S.preset === 'eve' ? 0.22 : 1) })
      renderer.toneMappingExposure = P.exposure * S.bright
      S.still = 0
    }

    // ---- look3d.js: the home mirrored in its polished floors, once a frame, by gloss and angle
    // a little (PD, 14 Nov 2026: "turn on floor reflection, but keep it to some small amount and less glossy"): at most 18% of a
    // floor's colour, as v3's js/look3d.js, so a reflection that comes out dark can no longer turn a floor black
    const RF = { rt: null, cam: new T.PerspectiveCamera(), tm: new T.Matrix4(), frame: -1, tick: 0, busy: false, on: !lite, slow: 0, pose: '', u: { tReflect: { value: null }, reflMatrix: { value: null } } }
    RF.u.reflMatrix.value = RF.tm
    const vP = new T.Vector3(), vC = new T.Vector3(), vN = new T.Vector3(0, 1, 0), vV = new T.Vector3(), vL = new T.Vector3(), vT = new T.Vector3(), mR = new T.Matrix4(), plane = new T.Plane(), clip = new T.Vector4(), q4 = new T.Vector4(), size = new T.Vector2()
    function reflShader(d, strength) {
      d.onBeforeCompile = (sh) => {
        sh.uniforms.tReflect = RF.u.tReflect; sh.uniforms.reflMatrix = RF.u.reflMatrix; sh.uniforms.reflStrength = { value: strength }
        sh.vertexShader = 'uniform mat4 reflMatrix; varying vec4 vReflUv;\n' + sh.vertexShader.replace('#include <project_vertex>', '#include <project_vertex>\n vReflUv = reflMatrix * modelMatrix * vec4( transformed, 1.0 );')
        sh.fragmentShader = 'uniform sampler2D tReflect; uniform float reflStrength; varying vec4 vReflUv;\n' + sh.fragmentShader.replace('#include <output_fragment>',
          `if( reflStrength > 0.0 && vReflUv.w > 0.0 ){ vec3 refl = texture2DProj( tReflect, vReflUv ).rgb;
             float f = pow( 1.0 - clamp( dot( normalize( vViewPosition ), normal ), 0.0, 1.0 ), 3.0 );
             float k = clamp( reflStrength * ( 0.3 + 0.7 * f ) * ( 1.0 - clamp( roughnessFactor * 1.6, 0.0, 0.85 ) ), 0.0, 0.18 );
             outgoingLight = mix( outgoingLight, refl * ( 0.75 + 0.25 * diffuseColor.rgb ), k ); }
           #include <output_fragment>`)
      }
      d.customProgramCacheKey = () => 'look-refl'
      d.needsUpdate = true
    }
    function reflect(camera) {
      if (!RF.on || RF.busy || !camera.isPerspectiveCamera || RF.frame === RF.tick) return
      RF.frame = RF.tick
      if (S.mode !== 'walk' && S.controls && S.controls.getPolarAngle() < 0.8) { RF.u.tReflect.value = null; return }   // from high above a floor shows next to nothing of the room
      const pose = camera.matrixWorld.elements.map((v) => v.toFixed(3)).join(',') + '|' + camera.projectionMatrix.elements[0].toFixed(4)
      if (RF.u.tReflect.value && pose === RF.pose) return
      RF.pose = pose
      const t0 = performance.now()
      renderer.getDrawingBufferSize(size); const w = Math.max(160, Math.round(size.x * 0.5)), h = Math.max(120, Math.round(size.y * 0.5))   // half size: smaller came out jagged
      if (!RF.rt) RF.rt = new T.WebGLRenderTarget(w, h, { minFilter: T.LinearFilter, magFilter: T.LinearFilter, type: T.UnsignedByteType })   // (half float drew black on some machines)
      else if (RF.rt.width !== w || RF.rt.height !== h) RF.rt.setSize(w, h)
      const vc = RF.cam; vC.setFromMatrixPosition(camera.matrixWorld); if (vC.y <= (S.walk ? LY(S.wl) : 0) + 0.02) return
      vP.set(0, S.walk ? LY(S.wl) : 0, 0); vV.subVectors(vP, vC); vV.reflect(vN).negate().add(vP)
      mR.extractRotation(camera.matrixWorld); vL.set(0, 0, -1).applyMatrix4(mR).add(vC); vT.subVectors(vP, vL).reflect(vN).negate().add(vP)
      vc.position.copy(vV); vc.up.set(0, 1, 0).applyMatrix4(mR).reflect(vN); vc.lookAt(vT)
      vc.near = camera.near; vc.far = camera.far; vc.layers.mask = camera.layers.mask; vc.updateMatrixWorld(); vc.projectionMatrix.copy(camera.projectionMatrix)
      RF.tm.set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1); RF.tm.multiply(vc.projectionMatrix); RF.tm.multiply(vc.matrixWorldInverse)
      plane.setFromNormalAndCoplanarPoint(vN, vP); plane.applyMatrix4(vc.matrixWorldInverse)
      clip.set(plane.normal.x, plane.normal.y, plane.normal.z, plane.constant)
      const e = vc.projectionMatrix.elements; q4.x = (Math.sign(clip.x) + e[8]) / e[0]; q4.y = (Math.sign(clip.y) + e[9]) / e[5]; q4.z = -1; q4.w = (1 + e[10]) / e[14]
      clip.multiplyScalar(2 / clip.dot(q4)); e[2] = clip.x; e[6] = clip.y; e[10] = clip.z + 1 - 0.003; e[14] = clip.w
      const was = renderer.getRenderTarget(), auto = renderer.shadowMap.autoUpdate, hid = []
      S.floors.forEach((f) => { if (f.visible) { f.visible = false; hid.push(f) } })
      RF.busy = true; renderer.shadowMap.autoUpdate = false
      try { renderer.setRenderTarget(RF.rt); renderer.clear(); renderer.render(S.scene, vc) }
      finally { renderer.setRenderTarget(was); renderer.shadowMap.autoUpdate = auto; RF.busy = false; hid.forEach((f) => (f.visible = true)) }
      RF.u.tReflect.value = RF.rt.texture
      const dt = performance.now() - t0; RF.slow = dt > 24 ? RF.slow + 1 : Math.max(0, RF.slow - 1)
      if (RF.slow > 45) { RF.on = false; RF.u.tReflect.value = null }
    }

    // ---- look3d.js: what is near white glares a little (bloom), and the frame darkens toward its edges
    const PP = { on: !hero, tex: null, w: 0, h: 0, rtA: null, rtB: null, quad: null, qscene: null, cam: new T.OrthographicCamera(-1, 1, 1, -1, 0, 1), pos: new T.Vector2(0, 0), slow: 0, mats: null }
    const QV = 'varying vec2 vUv; void main(){ vUv=uv; gl_Position=vec4(position.xy, 0.0, 1.0); }'
    function ppSetup() {
      if (PP.mats) return
      const sm = (frag, blend) => { const m = new T.ShaderMaterial({ uniforms: { tex: { value: null }, dir: { value: new T.Vector2(1, 0) }, size: { value: new T.Vector2() }, threshold: { value: 0.9 }, strength: { value: 0.35 }, vig: { value: 0.12 } },
        vertexShader: QV, fragmentShader: frag, depthTest: false, depthWrite: false, toneMapped: false }); if (blend) Object.assign(m, blend); return m }
      PP.mats = {
        bright: sm('uniform sampler2D tex; uniform float threshold; varying vec2 vUv; void main(){ vec3 c=texture2D(tex, vUv).rgb; float l=dot(c, vec3(0.2126, 0.7152, 0.0722)); gl_FragColor=vec4(c*smoothstep(threshold, 1.0, l), 1.0); }'),
        blur: sm(`uniform sampler2D tex; uniform vec2 dir, size; varying vec2 vUv;
          void main(){ vec2 px=dir/size; vec3 s=texture2D(tex, vUv).rgb*0.227;
            s+=(texture2D(tex, vUv+px*1.385).rgb+texture2D(tex, vUv-px*1.385).rgb)*0.316; s+=(texture2D(tex, vUv+px*3.231).rgb+texture2D(tex, vUv-px*3.231).rgb)*0.07;
            gl_FragColor=vec4(s, 1.0); }`),
        add: sm('uniform sampler2D tex; uniform float strength; varying vec2 vUv; void main(){ gl_FragColor=vec4(texture2D(tex, vUv).rgb*strength, 1.0); }',
          { transparent: true, blending: T.CustomBlending, blendEquation: T.AddEquation, blendSrc: T.OneFactor, blendDst: T.OneFactor }),
        vig: sm('uniform float vig; varying vec2 vUv; void main(){ float d=length((vUv-0.5)*vec2(1.25, 1.0)); gl_FragColor=vec4(vec3(1.0-vig*smoothstep(0.45, 0.95, d)), 1.0); }',
          { transparent: true, blending: T.CustomBlending, blendEquation: T.AddEquation, blendSrc: T.DstColorFactor, blendDst: T.ZeroFactor }),
      }
      PP.quad = new T.Mesh(new T.PlaneGeometry(2, 2), PP.mats.bright); PP.quad.frustumCulled = false; PP.qscene = new T.Scene(); PP.qscene.add(PP.quad)
    }
    function post() {
      ppSetup()
      renderer.getDrawingBufferSize(size); const w = Math.round(size.x), h = Math.round(size.y)
      if (!PP.tex || PP.w !== w || PP.h !== h) {
        [PP.tex, PP.rtA, PP.rtB].forEach((t) => t && t.dispose())
        PP.tex = new T.FramebufferTexture(w, h, T.RGBAFormat); PP.tex.minFilter = PP.tex.magFilter = T.LinearFilter
        const qw = Math.max(2, Math.round(w / 4)), qh = Math.max(2, Math.round(h / 4))
        PP.rtA = new T.WebGLRenderTarget(qw, qh, { depthBuffer: false }); PP.rtB = new T.WebGLRenderTarget(qw, qh, { depthBuffer: false }); PP.w = w; PP.h = h; PP.qw = qw; PP.qh = qh
      }
      const t0 = performance.now(), auto = renderer.autoClear, M = PP.mats
      renderer.copyFramebufferToTexture(PP.pos, PP.tex)
      const pass = (mat, to, tex, dir) => { mat.uniforms.tex.value = tex; mat.uniforms.size.value.set(PP.qw, PP.qh); if (dir) mat.uniforms.dir.value.set(dir[0], dir[1]); PP.quad.material = mat; renderer.setRenderTarget(to); renderer.render(PP.qscene, PP.cam) }
      pass(M.bright, PP.rtA, PP.tex); pass(M.blur, PP.rtB, PP.rtA.texture, [1, 0]); pass(M.blur, PP.rtA, PP.rtB.texture, [0, 1]); pass(M.blur, PP.rtB, PP.rtA.texture, [1.6, 0]); pass(M.blur, PP.rtA, PP.rtB.texture, [0, 1.6])
      renderer.setRenderTarget(null); renderer.autoClear = false
      PP.quad.material = M.add; M.add.uniforms.tex.value = PP.rtA.texture; renderer.render(PP.qscene, PP.cam)
      PP.quad.material = M.vig; renderer.render(PP.qscene, PP.cam)
      renderer.autoClear = auto
      const dt = performance.now() - t0; PP.slow = dt > 12 ? PP.slow + 1 : Math.max(0, PP.slow - 1)
      if (PP.slow > 45) PP.on = false
    }

    // ---- view3d.js: the dollhouse, and the near walls cut away when you look in
    const tmpV = new T.Vector3()
    function cullWalls() {
      const cut = S.mode === 'doll' && S.controls && S.controls.getPolarAngle() > 1.0, cam = S.cam.position
      for (const m of S.walls) { if (!cut) { m.visible = true; continue } tmpV.copy(cam).sub(m.userData.at); m.visible = m.userData.n.dot(tmpV) <= 0 }
      // as v3's real3d.js: walking, a door leaf or a curtain you stand right at (1.6 ft) is not drawn
      for (const l of S.near || []) { if (S.mode !== 'walk') { l.G.visible = true; continue } l.box.clampPoint(cam, tmpV); l.G.visible = Math.hypot(tmpV.x - cam.x, tmpV.z - cam.z) > 1.6 }
    }
    // the home's bounds, as the dollhouse shows it (not the walk's ceilings, not the view out of the windows)
    function homeBox() {
      const b = new T.Box3(), t = new T.Box3()
      S.scene.updateMatrixWorld(true)
      S.scene.traverse((o) => { if (!o.isMesh || o.userData.view || !(o.layers.mask & 1) || hidden(o)) return; for (let p = o; p; p = p.parent) if (p.userData && p.userData.walk) return
        t.setFromObject(o); if (!t.isEmpty()) b.union(t) })
      return b.isEmpty() ? new T.Box3(new T.Vector3(-20, 0, -20), new T.Vector3(20, 9, 20)) : b
    }
    // where the camera stands to see the whole home from a direction, the home filling the view up to the margin
    const DIR = { doll: new T.Vector3(0.55, 1.2, 0.85).normalize(), hero: new T.Vector3(0.52, 0.8, 0.7).normalize() }
    function fitPose(dir, margin) {
      const box = S.box, c = box.getCenter(new T.Vector3()).setY(0), cam = S.cam, corners = []
      for (const x of [box.min.x, box.max.x]) for (const y of [box.min.y, box.max.y]) for (const z of [box.min.z, box.max.z]) corners.push(new T.Vector3(x, y, z))
      let lo = 1, hi = 600, q = new T.Vector3()
      for (let i = 0; i < 26; i++) {
        const mid = (lo + hi) / 2; cam.position.copy(c).addScaledVector(dir, mid); cam.lookAt(c); cam.updateMatrixWorld(); cam.updateProjectionMatrix()
        if (corners.every((p) => { q.copy(p).project(cam); return Math.abs(q.x) <= margin && Math.abs(q.y) <= margin && q.z < 1 })) hi = mid; else lo = mid
      }
      return { p: c.clone().addScaledVector(dir, hi), t: c, d: hi }
    }
    function dollCam() {
      const sp = S.C.span, cam = new T.PerspectiveCamera(42, aspect(), 0.1, 4000)
      cam.position.set(sp * 0.55, sp * 1.5, sp * 0.9)
      const ctl = new T.OrbitControls(cam, cv)
      ctl.target.set(0, 0, 0); ctl.enableDamping = true; ctl.dampingFactor = 0.09
      ctl.maxPolarAngle = Math.PI * 0.492; ctl.minDistance = sp * 0.35; ctl.maxDistance = sp * 4
      if (hero) { ctl.enableZoom = false; ctl.enablePan = false; ctl.enableRotate = false }
      ctl.autoRotateSpeed = 0.55
      ctl.addEventListener('change', () => { S.still = 0 })
      ctl.update()
      return { cam, ctl }
    }
    const aspect = () => (container.clientWidth || 1) / (container.clientHeight || 1)
    function resize() {
      const w = container.clientWidth, h = container.clientHeight; if (!w || !h) return
      renderer.setSize(w, h, false); if (S.cam) { S.cam.aspect = w / h; S.cam.updateProjectionMatrix() }
      if (S.walk) sizeMap()
      S.still = 0
    }
    // a room seen from the dollhouse: the camera glides to look into it
    function focus(id) {
      if (!S.scene || !S.controls) return
      if (S.mode === 'walk') return goRoom(id)
      const r = id && S.meta.rooms.find((x) => x.id === id)
      const all = id ? S.meta.rooms.filter((x) => x.id === id) : null
      let to, pos
      if (r) {
        // a room on a floor above the one shown: the house shown up to its floor
        if (S.top != null && (r.level || 0) > S.top) setLevel(r.level)
        const x0 = Math.min(...all.map((x) => x.x)), x1 = Math.max(...all.map((x) => x.x + x.w)), y0 = Math.min(...all.map((x) => x.y)), y1 = Math.max(...all.map((x) => x.y + x.h))
        to = C3((x0 + x1) / 2, (y0 + y1) / 2).setY(LY(r.level)); const d = Math.max(x1 - x0, y1 - y0) * 1.25 + 9
        const dir = S.cam.position.clone().sub(S.controls.target).setY(0); if (dir.lengthSq() < 1e-4) dir.set(0.5, 0, 0.8); dir.normalize()
        pos = to.clone().add(dir.multiplyScalar(d * 0.62)).setY(d * 0.92)
      } else { const was = { p: S.cam.position.clone(), q: S.cam.quaternion.clone() }, f = fitPose(DIR.doll, 0.86); S.cam.position.copy(was.p); S.cam.quaternion.copy(was.q); to = f.t; pos = f.p }
      S.fly = { t0: performance.now(), dur: 850, a: { p: S.cam.position.clone(), t: S.controls.target.clone() }, b: { p: pos, t: to } }
    }
    function flyTick(now) {
      const f = S.fly; if (!f) return
      const k = Math.min(1, (now - f.t0) / f.dur), e = k < 0.5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2
      S.cam.position.lerpVectors(f.a.p, f.b.p, e); S.controls.target.lerpVectors(f.a.t, f.b.t, e); S.still = 0
      if (k >= 1) S.fly = null
    }

    // ---- picking: a room, from its floor or what stands in it
    const ray = new T.Raycaster(), ndc = new T.Vector2()
    function hitAt(cx, cy, cam) {
      const b = cv.getBoundingClientRect(); ndc.set(((cx - b.left) / b.width) * 2 - 1, -((cy - b.top) / b.height) * 2 + 1)
      ray.setFromCamera(ndc, cam); ray.layers.mask = cam.layers.mask
      return ray.intersectObjects(S.scene.children, true).find((h) => { for (let o = h.object; o; o = o.parent) if (o.visible === false) return false; return true }) || null
    }
    function roomOfHit(h) {
      if (!h) return null
      let lv = 0; for (let o = h.object; o; o = o.parent) if (o.userData && o.userData.levelGroup) { lv = o.userData.level; break }
      const base = (S.levels.find((x) => x.level === lv) || { base: 0 }).base
      for (let o = h.object; o; o = o.parent) { const u = o.userData || {}; const i = u.in != null ? u.in : u.room; if (i != null && S.meta.rooms[base + i]) return S.meta.rooms[base + i].id || null }
      const x = h.point.x + S.C.ctrX, y = h.point.z + S.C.ctrZ, r = roomsOn(lv).find((q) => x >= q.x && x <= q.x + q.w && y >= q.y && y <= q.y + q.h)
      return r ? r.id : null
    }

    // ---------------------------------------------------------------- walk3d.js: at eye level
    const EYE = 5.25, BODY = 0.5, CELL = 0.25, PACE = 5.5, TURN = 1.9, LOOK = 0.0045
    const NRM = { T: [0, -1], B: [0, 1], L: [-1, 0], R: [1, 0] }
    const angDiff = (a, b) => { let d = (a - b) % (2 * Math.PI); if (d > Math.PI) d -= 2 * Math.PI; if (d < -Math.PI) d += 2 * Math.PI; return d }
    const facing = (dx, dy) => Math.atan2(-dx, -dy)
    const keys = new Set(), WALK_KEYS = new Set(['w', 'a', 's', 'd', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright'])
    function buildGrid() {
      const R = roomsOn(S.wl), ly = LY(S.wl); if (!R.length) return null
      let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity
      R.forEach((r) => { x0 = Math.min(x0, r.x); y0 = Math.min(y0, r.y); x1 = Math.max(x1, r.x + r.w); y1 = Math.max(y1, r.y + r.h) })
      x0 -= 1; y0 -= 1; x1 += 1; y1 += 1
      const nx = Math.ceil((x1 - x0) / CELL), ny = Math.ceil((y1 - y0) / CELL), solid = new Uint8Array(nx * ny).fill(1)
      const fill = (ax, ay, bx, by, v) => { const i0 = Math.max(0, Math.floor((ax - x0) / CELL)), i1 = Math.min(nx - 1, Math.floor((bx - x0) / CELL)), j0 = Math.max(0, Math.floor((ay - y0) / CELL)), j1 = Math.min(ny - 1, Math.floor((by - y0) / CELL))
        for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) solid[j * nx + i] = v }
      const Tt = S.WT / 2 + 0.05
      R.forEach((r) => fill(r.x - Tt, r.y - Tt, r.x + r.w + Tt, r.y + r.h + Tt, 0))
      S.voids.filter((v) => v.level === S.wl).forEach((v) => fill(v.x - BODY, v.y - BODY, v.x + v.w + BODY, v.y + v.h + BODY, 1))   // the opening over the stairs below
      const box = new T.Box3()
      grp(S.wl).children.forEach((o) => {
        // a curtain (server/bake-page.js) and an open door's leaf are walked past, as a sliding door's glass is: v3's own
        // walk stops at them, and a leaf open into a room beside its wardrobe shut the room off (Aspen A1, 2 Nov 2026)
        if (o.userData.walk || o.userData.lamp || o.userData.drape || o.userData.leaf) return
        if (o.isMesh && o.userData.temp) { if (o.userData.passable) return; box.setFromObject(o); if (!(box.min.y - ly < 1 && box.max.y - ly > 1)) return }
        else if (o.isGroup) { box.setFromObject(o); if (box.isEmpty() || !(box.min.y - ly < 2 && box.max.y - ly > 0.4)) return }
        else return
        fill(box.min.x + S.C.ctrX - BODY, box.min.z + S.C.ctrZ - BODY, box.max.x + S.C.ctrX + BODY, box.max.z + S.C.ctrZ + BODY, 1)
      })
      return { x0, y0, nx, ny, solid, bounds: { x0: x0 + 1, y0: y0 + 1, x1: x1 - 1, y1: y1 - 1 } }
    }
    const G = () => S.walk.G
    const cellOf = (x, y) => [Math.floor((x - G().x0) / CELL), Math.floor((y - G().y0) / CELL)]
    const centre = (i, j) => ({ x: G().x0 + (i + 0.5) * CELL, y: G().y0 + (j + 0.5) * CELL })
    function free(x, y) { const g = G(), [i, j] = cellOf(x, y); return i >= 0 && j >= 0 && i < g.nx && j < g.ny && !g.solid[j * g.nx + i] }
    function nearestFree(p, maxFt) {
      const g = G(), [i, j] = cellOf(p.x, p.y), lim = Math.ceil((maxFt || 8) / CELL)
      for (let rad = 0; rad <= lim; rad++) { let best = null, bd = Infinity
        for (let dj = -rad; dj <= rad; dj++) for (let di = -rad; di <= rad; di++) { if (Math.max(Math.abs(di), Math.abs(dj)) !== rad) continue
          const I = i + di, J = j + dj; if (I < 0 || J < 0 || I >= g.nx || J >= g.ny || g.solid[J * g.nx + I]) continue; const d = di * di + dj * dj; if (d < bd) { bd = d; best = [I, J] } }
        if (best) return centre(best[0], best[1]) }
      return null
    }
    const clearLine = (a, b) => { const n = Math.max(1, Math.ceil(Math.hypot(b.x - a.x, b.y - a.y) / (CELL * 0.5))); for (let s = 1; s <= n; s++) if (!free(a.x + (b.x - a.x) * s / n, a.y + (b.y - a.y) * s / n)) return false; return true }
    function findPath(a, b) {
      const { nx, ny, solid } = G(), [si, sj] = cellOf(a.x, a.y), [ti, tj] = cellOf(b.x, b.y), s = sj * nx + si, t = tj * nx + ti
      if (s === t) return [b]
      const g = new Float32Array(nx * ny).fill(Infinity), from = new Int32Array(nx * ny).fill(-1), done = new Uint8Array(nx * ny), heap = []
      const push = (k, f) => { heap.push([f, k]); let i = heap.length - 1; while (i) { const p = (i - 1) >> 1; if (heap[p][0] <= heap[i][0]) break; [heap[p], heap[i]] = [heap[i], heap[p]]; i = p } }
      const pop = () => { const top = heap[0], end = heap.pop(); if (heap.length) { heap[0] = end; let i = 0; for (;;) { const l = 2 * i + 1, r = l + 1; let m = i
        if (l < heap.length && heap[l][0] < heap[m][0]) m = l; if (r < heap.length && heap[r][0] < heap[m][0]) m = r; if (m === i) break; [heap[m], heap[i]] = [heap[i], heap[m]]; i = m } } return top[1] }
      const H = (k) => { const dx = Math.abs(k % nx - ti), dy = Math.abs(((k / nx) | 0) - tj); return dx + dy + (Math.SQRT2 - 2) * Math.min(dx, dy) }
      const N = [[1, 0, 1], [-1, 0, 1], [0, 1, 1], [0, -1, 1], [1, 1, Math.SQRT2], [1, -1, Math.SQRT2], [-1, 1, Math.SQRT2], [-1, -1, Math.SQRT2]]
      g[s] = 0; push(s, H(s))
      while (heap.length) { const k = pop(); if (k === t) break; if (done[k]) continue; done[k] = 1; const i = k % nx, j = (k - i) / nx
        for (const [di, dj, c] of N) { const I = i + di, J = j + dj; if (I < 0 || J < 0 || I >= nx || J >= ny) continue; const n = J * nx + I; if (solid[n] || done[n]) continue
          if (di && dj && (solid[j * nx + I] || solid[J * nx + i])) continue
          const v = g[k] + c; if (v < g[n]) { g[n] = v; from[n] = k; push(n, v + H(n)) } } }
      if (from[t] < 0) return null
      const pts = []; for (let k = t; k !== s; k = from[k]) pts.push(centre(k % nx, (k / nx) | 0)); pts.reverse(); pts[pts.length - 1] = b
      const out = []; let cur = a, i = 0
      while (i < pts.length) { let j = pts.length - 1; while (j > i && !clearLine(cur, pts[j])) j--; out.push(pts[j]); cur = pts[j]; i = j + 1 }
      return out
    }
    // the floor you can walk to from some points: a test of a point, by the walk's grid
    function reachFrom(pts) {
      const { nx, ny, solid } = G(), seen = new Uint8Array(nx * ny), q = []
      for (const p of pts) { const [i, j] = cellOf(p.x, p.y), k = j * nx + i; if (i >= 0 && j >= 0 && i < nx && j < ny && !solid[k] && !seen[k]) { seen[k] = 1; q.push(k) } }
      for (let h = 0; h < q.length; h++) { const k = q[h], i = k % nx, j = (k - i) / nx
        for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const I = i + di, J = j + dj; if (I < 0 || J < 0 || I >= nx || J >= ny) continue; const n = J * nx + I; if (!seen[n] && !solid[n]) { seen[n] = 1; q.push(n) } } }
      return (x, y) => { const [i, j] = cellOf(x, y); return i >= 0 && j >= 0 && i < nx && j < ny && !!seen[j * nx + i] }
    }
    const roomAtPt = (x, y) => roomsOn(S.wl).find((r) => x > r.x - 0.05 && x < r.x + r.w + 0.05 && y > r.y - 0.05 && y < r.y + r.h + 0.05) || null
    function doorsOf(r) {
      return (r.ops || []).filter((o) => o.type === 'door').map((o) => {
        const s = o.side, c = o.c, [nx, ny] = NRM[s]
        const x = (s === 'T' || s === 'B') ? r.x + c : (s === 'L' ? r.x : r.x + r.w), y = (s === 'T' || s === 'B') ? (s === 'T' ? r.y : r.y + r.h) : r.y + c
        return { x, y, nx, ny, w: o.w || 0, slide: !!o.slide, edge: !!o.open && !o.passage, to: roomAtPt(x + nx * 1.2, y + ny * 1.2) }
      })
    }
    const entryRank = (r) => { const n = `${r.name || ''}`, t = r.rtype || ''
      return (t === 'vestibule' || /foyer|entr|lobby/i.test(n)) ? 0 : (t === 'living' || /living|drawing|hall/i.test(n)) ? 1 : t === 'passage' ? 2 : (/service|utility|kitchen|toilet|store/.test(t) || /utility|kitchen|toilet|wash|store/i.test(n)) ? 4 : 3 }
    function startPose() {
      const R = roomsOn(S.wl), big = R.filter((r) => r.rtype !== 'balcony').sort((a, b) => b.w * b.h - a.w * a.h)[0] || R[0]
      const main = R.filter((r) => r.rtype !== 'balcony').flatMap((r) => doorsOf(r).filter((d) => !d.to && !d.slide && !d.edge).map((d) => ({ r, d, k: entryRank(r) }))).sort((a, b) => (a.k - b.k) || (b.d.w - a.d.w))[0]
      if (main && S.wl === 0) { const { r, d } = main, p = { x: d.x - d.nx * 2.2, y: d.y - d.ny * 2.2 }, bx = big.x + big.w / 2 - p.x, by = big.y + big.h / 2 - p.y, bl = Math.hypot(bx, by) || 1, into = -(d.nx * bx + d.ny * by) / bl
        return { p, yaw: r !== big && into > 0.2 ? facing(bx, by) : facing(-d.nx, -d.ny) } }
      // an upper floor (no door from outside): its biggest room, from its best corner
      if (S.wl > 0) { const pose = roomPose(big); if (pose) return pose }
      return { p: { x: big.x + big.w / 2, y: big.y + big.h / 2 }, yaw: 0 }
    }
    // a room from its best corner (or just inside its door), looking at what is in it, nothing right in front
    function roomPose(r) {
      const lv = S.levels.find((x) => x.level === (r.level || 0)) || { base: 0 }, idx = S.meta.rooms.indexOf(r) - lv.base, ctr = { x: r.x + r.w / 2, y: r.y + r.h / 2 }, items = [], box = new T.Box3(), ly = LY(r.level)
      // what stands in it, or in the rest of its open space (a living-dining in two parts: the sofa may be in the other):
      // by where it stands, or filed under it
      const parts = r.space != null ? S.meta.rooms.filter((q) => q.space === r.space) : [r]
      const inside = (x, y) => parts.some((q) => x > q.x && x < q.x + q.w && y > q.y && y < q.y + q.h)
      grp(r.level || 0).children.forEach((o) => { if (!o.isGroup || o.userData.walk) return; box.setFromObject(o); if (box.isEmpty() || box.min.y - ly > 4) return
        const c = box.getCenter(new T.Vector3()), s = box.getSize(new T.Vector3()), x = c.x + S.C.ctrX, y = c.z + S.C.ctrZ
        if (o.userData.in !== idx && !inside(x, y)) return
        items.push({ x, y, w: Math.max(1, s.x * s.z) }) })
      // an empty room looks at its widest window or glass door
      const win = (r.ops || []).filter((o) => o.type === 'window' || o.slide).sort((a, b) => b.w - a.w)[0]
      const at = win ? ((s, c) => (s === 'T' ? { x: r.x + c, y: r.y } : s === 'B' ? { x: r.x + c, y: r.y + r.h } : s === 'L' ? { x: r.x, y: r.y + c } : { x: r.x + r.w, y: r.y + c }))(win.side, win.c) : ctr
      const tot = items.reduce((t, i) => t + i.w, 0), cen = tot ? { x: items.reduce((t, i) => t + i.x * i.w, 0) / tot, y: items.reduce((t, i) => t + i.y * i.w, 0) / tot } : at
      const ins = Math.min(1.3, r.w / 3, r.h / 3), Cn = [[r.x + ins, r.y + ins], [r.x + r.w - ins, r.y + ins], [r.x + r.w - ins, r.y + r.h - ins], [r.x + ins, r.y + r.h - ins]], spots = []
      Cn.forEach(([x, y], ci) => { for (let t = 0; t <= 0.6; t += 0.05) { const q = { x: x + (ctr.x - x) * t, y: y + (ctr.y - y) * t }; if (free(q.x, q.y)) { spots.push({ q, opp: { x: Cn[(ci + 2) % 4][0], y: Cn[(ci + 2) % 4][1] } }); break } } })
      doorsOf(r).filter((d) => d.to && !d.edge).forEach((d) => { const q = { x: d.x - d.nx * 1.6, y: d.y - d.ny * 1.6 }; if (free(q.x, q.y)) spots.push({ q, opp: ctr }) })
      // a spot you can walk to from the room's way in (a corner behind its bed and wardrobe is not one)
      const ways = doorsOf(r).map((d) => nearestFree({ x: d.x - d.nx * 0.9, y: d.y - d.ny * 0.9 }, 1.5)).filter(Boolean), reach = ways.length ? reachFrom(ways) : null
      const reachable = reach ? spots.filter(({ q }) => reach(q.x, q.y)) : spots
      if (reachable.length) spots.splice(0, spots.length, ...reachable)
      if (!spots.length) { const q = nearestFree(ctr, 6); return q ? { p: q, yaw: S.walk.yaw } : null }
      return spots.map(({ q, opp }) => {
        const aim = { x: cen.x * 0.6 + opp.x * 0.2 + ctr.x * 0.2, y: cen.y * 0.6 + opp.y * 0.2 + ctr.y * 0.2 }, dir = Math.atan2(aim.y - q.y, aim.x - q.x); let score = 0
        items.forEach((i) => { const d = Math.hypot(i.x - q.x, i.y - q.y); let a = Math.abs(Math.atan2(i.y - q.y, i.x - q.x) - dir); if (a > Math.PI) a = 2 * Math.PI - a; a *= 180 / Math.PI
          if (d < 2.6 && a < 60) score -= 2 * i.w; else if (a < 38 && d >= 3) score += i.w * (1 - a / 76) })
        return { p: q, yaw: facing(aim.x - q.x, aim.y - q.y), score: score + 0.5 * Math.hypot(aim.x - q.x, aim.y - q.y) } }).sort((a, b) => b.score - a.score)[0]
    }
    // the ceilings, their lights and the walk-to marker, for the walking camera only (the false ceilings came with the scene)
    function addExtras() {
      if (S.extras && S.extras.userData.level === S.wl) return
      if (S.extras) { S.scene.remove(S.extras); S.extras.traverse((o) => { if (o.geometry) o.geometry.dispose() }); S.extras = null }
      const grp = new T.Group(); grp.userData.walk = true; grp.userData.level = S.wl
      const ly = LY(S.wl)
      const ceil = new T.MeshStandardMaterial({ color: 0xf6f4f0, roughness: 0.95, emissive: 0x8a8884 }); ceil.envMapIntensity = 0.6; ceil.color.convertSRGBToLinear(); ceil.emissive.convertSRGBToLinear()
      let n = 0
      roomsOn(S.wl).filter((r) => r.rtype !== 'balcony').forEach((r) => {
        // open over the stairs: the floor above's opening (js/floors.js), looked up through
        for (const q of less({ x: r.x - S.WT / 2, y: r.y - S.WT / 2, w: r.w + S.WT, h: r.h + S.WT }, S.wl + 1)) {
          const c = new T.Mesh(new T.BoxGeometry(q.w, 0.08, q.h), ceil); c.position.copy(C3(q.x + q.w / 2, q.y + q.h / 2)).setY(ly + S.H + 0.04); c.castShadow = true; grp.add(c) }
        if (n < 16) { const L = new T.PointLight(0xfff3e0, 0.45, Math.max(r.w, r.h) + 8, 1.5); L.position.copy(C3(r.x + r.w / 2, r.y + r.h / 2)).setY(ly + S.H - 1.6); grp.add(L); n++ }
      })
      const marker = new T.Mesh(new T.RingGeometry(0.32, 0.48, 40), new T.MeshBasicMaterial({ color: 0xE71C24, transparent: true, opacity: 0.85, depthWrite: false }))
      marker.rotation.x = -Math.PI / 2; marker.visible = false; grp.add(marker)
      grp.traverse((o) => o.layers.set(1))
      S.scene.add(grp); S.extras = grp; S.marker = marker
      apply()
    }
    // real3d.js: walking, the sun stands lower and comes in by the windows; the ceilings stop it
    function sunIndoors(on) {
      const sun = S.lights.sun; if (!sun) return
      if (on && !S.sunWas) { const sp = S.C.span, c = sun.shadow.camera
        S.sunWas = { pos: sun.position.clone(), cam: [c.left, c.right, c.top, c.bottom, c.far] }
        sun.position.set(sp * 0.95, sp * 0.62, sp * 0.45); const e = sp * 1.2; c.left = -e; c.right = e; c.top = e; c.bottom = -e; c.far = sp * 5; c.layers.enable(1); c.updateProjectionMatrix() }
      else if (!on && S.sunWas) { const c = sun.shadow.camera; sun.position.copy(S.sunWas.pos); [c.left, c.right, c.top, c.bottom, c.far] = S.sunWas.cam; c.layers.disable(1); c.updateProjectionMatrix(); S.sunWas = null }
    }
    function place() { const w = S.walk; S.cam.position.copy(C3(w.pos.x, w.pos.y)).setY(LY(S.wl) + EYE); S.cam.rotation.set(w.pitch, w.yaw, 0); S.still = 0 }
    function step(dx, dy) { const w = S.walk, n = Math.max(1, Math.ceil(Math.hypot(dx, dy) / (CELL * 0.5)))
      for (let s = 0; s < n; s++) { const sx = dx / n, sy = dy / n; if (free(w.pos.x + sx, w.pos.y + sy)) { w.pos.x += sx; w.pos.y += sy } else if (free(w.pos.x + sx, w.pos.y)) w.pos.x += sx; else if (free(w.pos.x, w.pos.y + sy)) w.pos.y += sy } }
    function hideMarker() { if (S.marker) S.marker.visible = false }
    // walk to a point round what stands in the way; then: what to do on getting there (climb the stairs, turn to a room)
    function goTo(p, then) {
      const w = S.walk, q = free(p.x, p.y) ? p : nearestFree(p, 6); if (!q) return
      if (!free(w.pos.x, w.pos.y)) { const f = nearestFree(w.pos, 4); if (f) w.pos = f }
      const pts = findPath(w.pos, q)
      if (!pts) { jump({ p: q, yaw: facing(q.x - w.pos.x, q.y - w.pos.y) }); if (then) setTimeout(then, 200); return }
      let len = 0, a = w.pos; pts.forEach((b) => { len += Math.hypot(b.x - a.x, b.y - a.y); a = b })
      w.route = { pts, speed: Math.min(PACE * 3, Math.max(PACE, len / 4)), then: then || null }; w.follow = true
      if (S.marker) { S.marker.position.copy(C3(q.x, q.y)).setY(LY(S.wl) + 0.04); S.marker.visible = true }
    }
    function jump(pose) { if (!pose) return; const w = S.walk; w.route = null; hideMarker()
      fadeEl.style.opacity = '1'; setTimeout(() => { w.pos = { x: pose.p.x, y: pose.p.y }; w.yaw = pose.yaw; w.pitch = -0.1; place(); markHere(); fadeEl.style.opacity = '0' }, 170) }
    function walkTick(dt) {
      const w = S.walk, k = (x) => (keys.has(x) ? 1 : 0)
      const fw = k('w') + k('arrowup') - k('s') - k('arrowdown'), sd = k('d') - k('a'), tn = k('arrowleft') - k('arrowright')
      let moved = false
      if (fw || sd || tn) { w.route = null; w.turn = null; hideMarker(); w.yaw += tn * TURN * dt
        const sp = PACE * (k('shift') ? 2 : 1) * dt, fx = -Math.sin(w.yaw), fy = -Math.cos(w.yaw), rx = Math.cos(w.yaw), ry = -Math.sin(w.yaw)
        step((fx * fw + rx * sd) * sp, (fy * fw + ry * sd) * sp); moved = true }
      else if (w.route) { const p = w.route.pts[0], dx = p.x - w.pos.x, dy = p.y - w.pos.y, d = Math.hypot(dx, dy), sp = w.route.speed * dt
        if (w.follow && d > 0.05) w.yaw += angDiff(facing(dx, dy), w.yaw) * Math.min(1, dt * 5)
        if (d <= sp) { w.pos = { x: p.x, y: p.y }; w.route.pts.shift(); if (!w.route.pts.length) { const then = w.route.then; w.route = null; hideMarker(); if (then) then() } } else { w.pos.x += dx / d * sp; w.pos.y += dy / d * sp }
        moved = true }
      else if (w.turn != null) { const d = angDiff(w.turn, w.yaw); w.yaw += d * Math.min(1, dt * 6); if (Math.abs(d) < 0.01) w.turn = null; moved = true }
      // walking forward into the foot of the stairs, or into the top of them from the floor above, takes you up or down
      if (fw > 0 && !S.climb) { const c = stairAhead(); if (c) { climb(c.c, c.down); return } }
      if (moved || w.dirty) { w.dirty = false; place(); markHere(); drawMap() }
    }
    function markHere() { const r = roomAtPt(S.walk.pos.x, S.walk.pos.y), id = r && r.id; if (id === S.here) return; S.here = id || null; if (opt.onHere) opt.onHere(S.here) }
    function startWalk(level) {
      if (!S.scene || S.walk) return
      S.wl = level != null ? level : S.top != null ? S.top : 0; setLevel(S.levels.length > 1 ? walkTop() : null, true)
      const g = buildGrid(); if (!g) return
      addExtras()
      const cam = new T.PerspectiveCamera(62, aspect(), 0.25, 1500); cam.rotation.order = 'YXZ'; cam.layers.enable(1)
      S.walk = { G: g, cam, pos: null, yaw: 0, pitch: -0.06, route: null, follow: true, dirty: true, drag: null, doll: { cam: S.cam, ctl: S.controls } }
      S.controls.enabled = false; S.cam = cam; S.mode = 'walk'
      const s = startPose(); S.walk.pos = free(s.p.x, s.p.y) ? s.p : (nearestFree(s.p, 8) || s.p); S.walk.yaw = s.yaw
      sunIndoors(true); lights(); place(); markHere(); sizeMap(); drawMap(); stairButtons()
      container.classList.add('walking'); if (opt.onMode) opt.onMode('walk')
    }
    function stopWalk() {
      if (!S.walk) return
      const d = S.walk.doll; S.cam = d.cam; S.controls = d.ctl; S.controls.enabled = !hero; S.walk = null; S.climb = null; S.mode = 'doll'; keys.clear(); hideMarker(); stairButtons()
      if (S.levels.length > 1) setLevel(S.wl, true)
      sunIndoors(false); lights(); resize(); S.here = null; if (S.levels.length > 1 && opt.onLevel) opt.onLevel(S.top)
      container.classList.remove('walking'); if (opt.onMode) opt.onMode('doll')
    }
    function goRoom(id) {
      if (!S.scene) return
      const all = S.meta.rooms.filter((r) => r.id === id); if (!all.length) return
      const r = all.sort((a, b) => b.w * b.h - a.w * a.h)[0], lv = r.level || 0
      if (S.climb) return
      if (S.walk && S.wl !== lv) { const c = stairsTo(lv); if (c) { toStairs(c, lv < S.wl, () => { const pose = roomPose(r); if (pose) goTo(pose.p, () => { S.walk.turn = pose.yaw }) }); return } stopWalk() }
      if (!S.walk) startWalk(lv)
      jump(roomPose(r))
    }
    // ---------------------------------------------------------------- up and down the stairs (v3's own: js/floors.js)
    // a staircase's walking line (server/bake-page.js): the floor in front of its first tread, the middle of each tread
    // and landing at its top, the floor above beyond where you step off. Walking, you climb it: tap the stairs, walk into
    // their foot (or into their top from the floor above), the button, a floor or a room on the floor they reach
    const walkTop = () => (S.climbs.some((c) => c.from === S.wl) ? S.wl + 1 : S.wl)   // walking under the stairwell, the floor above shows
    const stairsTo = (l) => (l === S.wl + 1 ? S.climbs.find((c) => c.from === S.wl) : l === S.wl - 1 ? S.climbs.find((c) => c.from === l) : null) || null
    function stairAhead() {
      const w = S.walk, fx = -Math.sin(w.yaw), fy = -Math.cos(w.yaw)
      for (const c of S.climbs) {
        const down = c.from + 1 === S.wl; if (c.from !== S.wl && !down) continue
        const p = c.path, a = down ? p[p.length - 1] : p[0], b = down ? p[p.length - 2] : p[1], d = Math.hypot(w.pos.x - a.x, w.pos.y - a.y), l = Math.hypot(b.x - a.x, b.y - a.y) || 1
        if (d < 1.4 && ((b.x - a.x) * fx + (b.y - a.y) * fy) / l > 0.55) return { c, down }
      }
      return null
    }
    // to the foot of the stairs (or their top, going down), then up or down them
    function toStairs(c, down, then) {
      if (!S.walk || S.climb) return
      const p = down ? c.path[c.path.length - 1] : c.path[0]
      if (Math.hypot(S.walk.pos.x - p.x, S.walk.pos.y - p.y) < 0.8) climb(c, down, then); else goTo(p, () => climb(c, down, then))
    }
    function climb(c, down, then) {
      const w = S.walk; if (!w || S.climb) return
      const line = c.path.map((p, i) => ({ x: p.x, y: p.y, h: i === c.path.length - 1 ? LH() : p.h })), pts = down ? line.reverse() : line
      const at = [0]; for (let i = 1; i < pts.length; i++) at.push(at[i - 1] + Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y, pts[i].h - pts[i - 1].h))
      const total = at[at.length - 1]
      w.route = null; w.turn = null; hideMarker(); keys.clear()
      setLevel(c.from + 1, true)   // both floors, the one above coming into view up the stairwell
      S.climb = { c, pts, at, total, down, then: then || null, t0: performance.now(), dur: Math.max(3200, (total / 3.4) * 1000), yaw: w.yaw, pitch: w.pitch }
      stairButtons()
    }
    function climbTick(now) {
      const C = S.climb, w = S.walk, k = Math.min(1, (now - C.t0) / C.dur), e = k * k * (3 - 2 * k)
      const along = (s) => { s = Math.max(0, Math.min(C.total, s)); let i = 1; while (i < C.at.length - 1 && C.at[i] < s) i++
        const t = (s - C.at[i - 1]) / ((C.at[i] - C.at[i - 1]) || 1), a = C.pts[i - 1], b = C.pts[i]; return { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t, h: a.h + (b.h - a.h) * t } }
      const s = e * C.total, p = along(s), ahead = along(s + 2.4)
      if (Math.hypot(ahead.x - p.x, ahead.y - p.y) > 0.05) C.yaw += angDiff(facing(ahead.x - p.x, ahead.y - p.y), C.yaw) * 0.12
      C.pitch += ((k > 0.92 ? -0.06 : C.down ? -0.3 : 0.1) - C.pitch) * 0.08
      w.pos = { x: p.x, y: p.y }; w.yaw = C.yaw; w.pitch = C.pitch
      S.cam.position.copy(C3(p.x, p.y)).setY(LY(C.c.from) + p.h + EYE); S.cam.rotation.set(w.pitch, w.yaw, 0); S.still = 0
      if (k < 1) return
      // on the other floor: its walk, its ceilings, its rooms on the map
      S.climb = null; S.wl = C.down ? C.c.from : C.c.from + 1
      w.G = buildGrid(); addExtras(); setLevel(walkTop(), true)
      if (!free(w.pos.x, w.pos.y)) { const f = nearestFree(w.pos, 4); if (f) w.pos = f }
      place(); markHere(); sizeMap(); drawMap(); stairButtons()
      if (opt.onLevel) opt.onLevel(S.wl)
      if (C.then) C.then(); else w.turn = openYaw(w.pos, w.yaw)   // off the stairs, the floor's longest view (not the wall beside them)
    }
    // the way to look from a spot: the longest clear view, turning as little as it can
    function openYaw(p, yaw) {
      let best = yaw, top = -Infinity
      for (let k = 0; k < 24; k++) { const a = (k / 24) * 2 * Math.PI, fx = -Math.sin(a), fy = -Math.cos(a); let d = 0
        while (d < 30 && free(p.x + fx * (d + CELL), p.y + fy * (d + CELL))) d += CELL
        const sc = Math.min(d, 24) - 2.2 * Math.abs(angDiff(a, yaw)); if (sc > top) { top = sc; best = a } }
      return best
    }
    const levelName = (l) => ((S.levels.find((x) => x.level === l) || {}).name || '').toLowerCase()
    function stairButtons() {
      const on = !!S.walk && !S.climb && !hero, up = on && stairsTo(S.wl + 1), dn = on && stairsTo(S.wl - 1)
      stairEl.hidden = !(up || dn)
      if (stairEl.hidden) { stairEl.innerHTML = ''; return }
      stairEl.innerHTML = (up ? `<button type="button" data-d="up">Up the stairs${levelName(S.wl + 1) ? ` to the ${levelName(S.wl + 1)}` : ''}</button>` : '')
        + (dn ? `<button type="button" data-d="down">Down the stairs${levelName(S.wl - 1) ? ` to the ${levelName(S.wl - 1)}` : ''}</button>` : '')
      stairEl.querySelectorAll('button').forEach((b) => b.addEventListener('click', () => { const down = b.dataset.d === 'down', c = stairsTo(S.wl + (down ? -1 : 1)); if (c) toStairs(c, down) }))
    }
    // the small plan: where you are, which way you look; a tap there walks you there
    function sizeMap() {
      const c = S.map, w = S.walk; if (!c || !w) return
      const B = w.G.bounds, bw = B.x1 - B.x0, bh = B.y1 - B.y0, small = container.clientWidth < 640
      const maxW = small ? 120 : 190, maxH = small ? 100 : 150, pad = 8, s = Math.min((maxW - 2 * pad) / bw, (maxH - 2 * pad) / bh), dpr = Math.min(2, window.devicePixelRatio || 1)
      const W = Math.round(bw * s + 2 * pad), H = Math.round(bh * s + 2 * pad); c.style.width = W + 'px'; c.style.height = H + 'px'; c.width = W * dpr; c.height = H * dpr
      S.mapT = { x0: B.x0, y0: B.y0, s, pad, W, H, dpr }
    }
    function drawMap() {
      const c = S.map, w = S.walk, M = S.mapT; if (!c || !w || !M) return
      const x = c.getContext('2d'), X = (v) => M.pad + (v - M.x0) * M.s, Y = (v) => M.pad + (v - M.y0) * M.s
      x.setTransform(M.dpr, 0, 0, M.dpr, 0, 0); x.clearRect(0, 0, M.W, M.H)
      roomsOn(S.wl).forEach((r) => { x.fillStyle = r.id && r.id === S.here ? '#e6eefb' : (r.rtype === 'balcony' ? '#f6f7f9' : '#fff'); x.fillRect(X(r.x), Y(r.y), r.w * M.s, r.h * M.s)
        x.strokeStyle = '#9aa6bf'; x.lineWidth = 1; x.setLineDash(r.rtype === 'balcony' ? [3, 2] : []); x.strokeRect(X(r.x) + 0.5, Y(r.y) + 0.5, r.w * M.s - 1, r.h * M.s - 1) })
      x.setLineDash([])
      // the stairs up or down from this floor, their line
      for (const c of S.climbs.filter((q) => q.from === S.wl || q.from + 1 === S.wl)) { x.strokeStyle = '#284180'; x.lineWidth = 2; x.beginPath(); c.path.forEach((p, i) => (i ? x.lineTo(X(p.x), Y(p.y)) : x.moveTo(X(p.x), Y(p.y)))); x.stroke() }
      if (w.route) { x.strokeStyle = 'rgba(231,28,36,.7)'; x.lineWidth = 1.5; x.setLineDash([3, 3]); x.beginPath(); x.moveTo(X(w.pos.x), Y(w.pos.y)); w.route.pts.forEach((p) => x.lineTo(X(p.x), Y(p.y))); x.stroke(); x.setLineDash([]) }
      const px = X(w.pos.x), py = Y(w.pos.y), a = Math.atan2(-Math.cos(w.yaw), -Math.sin(w.yaw))
      x.fillStyle = 'rgba(231,28,36,.18)'; x.beginPath(); x.moveTo(px, py); x.arc(px, py, 22, a - 0.6, a + 0.6); x.closePath(); x.fill()
      x.fillStyle = '#E71C24'; x.strokeStyle = '#fff'; x.lineWidth = 2; x.beginPath(); x.arc(px, py, 4.5, 0, 2 * Math.PI); x.fill(); x.stroke()
    }

    // ---------------------------------------------------------------- input
    let down = null
    cv.addEventListener('pointerdown', (e) => { if (e.button > 0 || hero) return; down = { x: e.clientX, y: e.clientY, lx: e.clientX, ly: e.clientY, t: performance.now(), moved: false }
      if (S.walk) { try { cv.setPointerCapture(e.pointerId) } catch {} e.preventDefault() } })
    cv.addEventListener('pointermove', (e) => { if (!down) return
      if (!down.moved && Math.hypot(e.clientX - down.x, e.clientY - down.y) < 5) return
      if (!down.moved) { down.moved = true; if (S.walk) { S.walk.follow = false; container.classList.add('dragging') } }
      if (S.walk) { S.walk.yaw += (e.clientX - down.lx) * LOOK; S.walk.pitch = Math.max(-1.1, Math.min(1.1, S.walk.pitch + (e.clientY - down.ly) * LOOK)); down.lx = e.clientX; down.ly = e.clientY; S.walk.dirty = true } })
    const up = (e) => { const d = down; down = null; container.classList.remove('dragging'); if (!d || d.moved || performance.now() - d.t > 600 || !S.scene) return
      const h = hitAt(e.clientX, e.clientY, S.cam)
      if (S.walk) { if (!h || S.climb) return
        let lv = null; for (let o = h.object; o; o = o.parent) { if (o.userData && o.userData.stair && lv == null) lv = -1; if (lv === -1 && o.userData && o.userData.levelGroup) { lv = o.userData.level; break } }
        if (lv != null && lv >= 0) { const c = S.climbs.find((x) => x.from === lv); if (c && (S.wl === lv || S.wl === lv + 1)) { toStairs(c, S.wl === lv + 1); return } }
        let x = h.point.x, z = h.point.z
        if (h.point.y > 0.2) { const dx = x - S.cam.position.x, dz = z - S.cam.position.z, dd = Math.hypot(dx, dz) || 1; x -= dx / dd * 0.9; z -= dz / dd * 0.9 }
        goTo({ x: x + S.C.ctrX, y: z + S.C.ctrZ }); return }
      const id = roomOfHit(h); if (opt.onRoom) opt.onRoom(id) }
    cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', () => { down = null; container.classList.remove('dragging') })
    cv.addEventListener('wheel', (e) => { if (!S.walk) return; e.preventDefault(); S.walk.route = null; hideMarker(); const amt = -Math.sign(e.deltaY) * Math.min(1.2, Math.abs(e.deltaY) / 90); step(-Math.sin(S.walk.yaw) * amt, -Math.cos(S.walk.yaw) * amt); S.walk.dirty = true }, { passive: false })
    const looking = () => { const b = container.getBoundingClientRect(); if (!b.width) return false; const top = document.elementFromPoint(b.left + b.width / 2, b.top + b.height / 2); return !!top && container.contains(top) }
    const onKey = (e) => { if (!S.walk || e.metaKey || e.ctrlKey || e.altKey) return; const t = e.target; if (t && (/INPUT|TEXTAREA|SELECT/.test(t.tagName) || t.isContentEditable)) return
      const key = e.key.toLowerCase(); if (!WALK_KEYS.has(key) && key !== 'shift') return; if (!looking()) return
      keys.add(key); if (e.shiftKey) keys.add('shift'); e.preventDefault() }
    const offKey = (e) => { keys.delete(e.key.toLowerCase()); if (!e.shiftKey) keys.delete('shift') }
    window.addEventListener('keydown', onKey); window.addEventListener('keyup', offKey); window.addEventListener('blur', () => keys.clear())

    // ---------------------------------------------------------------- the frame
    let last = 0
    const wrapRender = () => { renderer.render(S.scene, S.cam); if (PP.on && S.cam.isPerspectiveCamera) try { post() } catch (e) { PP.on = false } }
    function frame(now) {
      S.raf = requestAnimationFrame(frame)
      const dt = Math.min(0.05, last ? (now - last) / 1000 : 0); last = now
      if (!S.active || !S.scene || S.disposed) return
      if (S.walk) { if (S.climb) climbTick(now); else walkTick(dt) }
      else { if (S.spin && !S.fly) { S.controls.autoRotate = true; S.still = 0 } else S.controls.autoRotate = false; flyTick(now); S.controls.update() }
      // nothing moved for a moment: the frame on screen stands (a still view costs nothing)
      const pose = S.cam.matrixWorld.elements.map((v) => v.toFixed(4)).join(',')
      if (pose !== S.pose || S.fly || (S.walk && (S.walk.route || S.climb))) { S.pose = pose; S.still = 0 }
      if (S.still > 8) return
      S.still++
      RF.tick++
      cullWalls()
      const t0 = performance.now(); wrapRender(); tune(performance.now() - t0)
    }
    // quality to the machine (PD, 21 Nov 2026: "not like there's no dependency on the systems or on the user's computer
    // settings"): while the view moves, frames slower than about 30 a second step it down, the sharpness to the screen's
    // own pixels first, then the reflections and soft shadows; ?quality=low starts there
    const Q = { n: 0, slow: 0, step: 0, times: [] }
    function tune(ms) {
      if (S.still > 2 || Q.step >= 2) return
      Q.times.push(ms); if (Q.times.length < 24) return
      const t = Q.times.sort((a, b) => a - b)[12]; Q.times = []
      if (t < 30) return
      lower()
    }
    function lower() {
      Q.step++
      if (Q.step === 1) { renderer.setPixelRatio(1); resize() }
      else { RF.on = false; renderer.shadowMap.type = T.BasicShadowMap; renderer.shadowMap.needsUpdate = true; if (S.scene) S.scene.traverse((o) => { if (o.isLight && o.shadow) o.shadow.mapSize.set(1024, 1024); if (o.material) [].concat(o.material).forEach((m) => { if (m) m.needsUpdate = true }) }) }
      S.still = 0
    }
    if (/[?&]quality=low/.test(location.search)) { Q.step = 2; renderer.setPixelRatio(1); RF.on = false; renderer.shadowMap.type = T.BasicShadowMap }

    // ---------------------------------------------------------------- the scene in
    // a villa's floors as one house: the ground floor's lights; each floor a group at its height, laid over the one below
    // as the sheet lays it; its rooms in the ground floor's plan
    function compose(list, scenes) {
      const m0 = list[0].meta, C0 = m0.centre, H = m0.wallH || 9, root = new T.Scene(), levels = [], rooms = [], voids = [], climbs = []
      root.background = scenes[0].background
      scenes.forEach((sc, i) => {
        const f = list[i], C = f.meta.centre, g = new T.Group(), off = f.offset || [0, 0], dx = i ? C.ctrX - C0.ctrX + off[0] : 0, dz = i ? C.ctrZ - C0.ctrZ + off[1] : 0
        g.userData.levelGroup = true; g.userData.level = f.level || 0
        g.position.set(dx, (f.level || 0) * (H + 0.5), dz)
        for (const c of [...sc.children]) { if (c.isLight) { if (!i) root.add(c); continue } g.add(c) }
        root.add(g)
        levels.push({ level: f.level || 0, name: f.name || null, group: g, base: rooms.length, looks: f.meta.looks || null })
        for (const r of f.meta.rooms) rooms.push({ ...r, level: f.level || 0, x: r.x + (i ? off[0] : 0), y: r.y + (i ? off[1] : 0) })
        for (const q of f.meta.cuts || []) voids.push({ ...q, level: f.level || 0, x: q.x + (i ? off[0] : 0), y: q.y + (i ? off[1] : 0) })
        for (const st of f.meta.stairs || []) if ((st.path || []).length > 2) climbs.push({ from: f.level || 0, path: st.path.map(([x, y, h]) => ({ x: x + (i ? off[0] : 0), y: y + (i ? off[1] : 0), h })) })
      })
      return { scene: root, meta: { ...m0, rooms, voids, climbs }, levels }
    }
    // a rectangle less the openings over the stairs on a floor (js/floors.js cutSlabs's minus): the pieces left
    function less(a, level) {
      let parts = [a]
      for (const h of S.voids.filter((v) => v.level === level)) parts = parts.flatMap((q) => {
        if (h.x >= q.x + q.w || h.x + h.w <= q.x || h.y >= q.y + q.h || h.y + h.h <= q.y) return [q]
        const out = [], y0 = Math.max(q.y, h.y), y1 = Math.min(q.y + q.h, h.y + h.h)
        if (h.y > q.y) out.push({ x: q.x, y: q.y, w: q.w, h: h.y - q.y })
        if (h.y + h.h < q.y + q.h) out.push({ x: q.x, y: h.y + h.h, w: q.w, h: q.y + q.h - h.y - h.h })
        if (h.x > q.x) out.push({ x: q.x, y: y0, w: h.x - q.x, h: y1 - y0 })
        if (h.x + h.w < q.x + q.w) out.push({ x: h.x + h.w, y: y0, w: q.x + q.w - h.x - h.w, h: y1 - y0 })
        return out
      })
      return parts.filter((q) => q.w > 0.05 && q.h > 0.05)
    }
    // between the floors the slab under every room of the floor above, cut where v3 cut it over the stairs below (the
    // stairs, their glass and the rail round the opening came with the scenes: js/floors.js)
    function slabs() {
      S.voids = (S.meta && S.meta.voids) || []
      if (S.levels.length < 2) return
      const slabM = new T.MeshStandardMaterial({ color: new T.Color(0xeeebe5).convertSRGBToLinear(), roughness: 0.9 })
      for (const L of S.levels.slice(1)) {
        const g = new T.Group(); g.userData.slabs = true
        for (const r of roomsOn(L.level)) for (const q of less({ x: r.x, y: r.y, w: r.w, h: r.h }, L.level)) {
          const m = new T.Mesh(new T.BoxGeometry(q.w, 0.42, q.h), slabM); m.position.copy(C3(q.x + q.w / 2, q.y + q.h / 2)).setY(LY(L.level) - 0.27); m.receiveShadow = m.castShadow = true; g.add(m) }
        L.group.add(g); g.position.set(-L.group.position.x, -L.group.position.y, -L.group.position.z)   // laid in the house's frame
      }
    }
    // the floors shown: up to one (its floor plate and every floor below) or the whole house
    function setLevel(l, quiet) {
      S.top = l == null || S.levels.length < 2 ? null : Math.max(0, Math.min(l, S.levels[S.levels.length - 1].level))
      for (const L of S.levels) L.group.visible = S.top == null || L.level <= S.top
      S.box = homeBox(); S.still = 0
      if (!quiet && opt.onLevel) opt.onLevel(S.top)
    }
    async function load(url, meta, o = {}) {
      const list = Array.isArray(url) ? url : [{ url, meta, level: 0, offset: [0, 0] }]
      const packs = await Promise.all(list.map((f, i) => fetchPack(f.url, f.meta.bytes, i === 0 ? o.onProgress : null)))
      const scenes = await Promise.all(packs.map(unpack))
      if (S.disposed) return
      const made = compose(list, scenes), scene = made.scene
      meta = made.meta
      const keepMode = S.mode === 'walk' && S.walk ? { pos: S.walk.pos, yaw: S.walk.yaw, pitch: S.walk.pitch, wl: S.wl } : null
      const keepDoll = S.scene && S.controls && !S.walk ? { p: S.cam.position.clone(), t: S.controls.target.clone() } : null
      const keepTop = S.top
      if (S.walk) stopWalk()
      const old = S.scene
      S.scene = scene; S.meta = meta; S.levels = made.levels; S.C = meta.centre; S.H = meta.wallH || 9; S.WT = meta.wallT || 0.42; S.extras = null; S.marker = null; S.sunWas = null
      S.walls = []; S.floors = []; S.views = []; S.lights = {}; S.near = []
      slabs()
      S.climbs = (meta.climbs || []).filter((c) => S.levels.some((x) => x.level === c.from + 1)); S.climb = null
      scene.updateMatrixWorld(true)
      scene.traverse((n) => {
        if (n.isGroup && (n.userData.leaf || n.userData.drape)) S.near.push({ G: n, box: new T.Box3().setFromObject(n) })   // real3d.js: hidden when you stand right at it
        if (n.isMesh && n.userData.wall && n.userData.nrm) { n.updateWorldMatrix(true, false); n.userData.n = new T.Vector3().fromArray(n.userData.nrm); n.userData.at = n.getWorldPosition(new T.Vector3()); S.walls.push(n) }
        if (n.isMesh && n.material && !Array.isArray(n.material) && n.material.userData.look === 'floor') { S.floors.push(n); reflShader(n.material, n.material.userData.refl || 0); n.onBeforeRender = (r, sc, cam) => reflect(cam) }
        if (n.isMesh && n.userData.view) S.views.push(n)
        if (n.isHemisphereLight) S.lights.hemi = n
        if (n.isDirectionalLight) { if (n.castShadow && !S.lights.sun) S.lights.sun = n; else S.lights.fill = n }
      })
      const sun = S.lights.sun
      if (sun) { sun.shadow.bias = -0.00015; sun.shadow.normalBias = 0.03; sun.shadow.radius = Math.max(sun.shadow.radius, 5); if ('blurSamples' in sun.shadow) sun.shadow.blurSamples = 14; if (lite) sun.shadow.mapSize.set(1024, 1024) }
      setLevel(keepTop != null && S.levels.length > 1 ? keepTop : null, true)
      if (!S.cam || !S.controls) { const d = dollCam(); S.cam = d.cam; S.controls = d.ctl }
      resize()
      if (keepDoll) { S.cam.position.copy(keepDoll.p); S.controls.target.copy(keepDoll.t) }
      else { const f = fitPose(hero ? DIR.hero : DIR.doll, hero ? 0.94 : 0.86); S.cam.position.copy(f.p); S.controls.target.copy(f.t); S.controls.minDistance = f.d * 0.25; S.controls.maxDistance = f.d * 2.5; S.controls.update() }
      apply()
      if (keepMode) { startWalk(keepMode.wl); if (S.walk) { S.walk.pos = free(keepMode.pos.x, keepMode.pos.y) ? keepMode.pos : (nearestFree(keepMode.pos, 6) || S.walk.pos); S.walk.yaw = keepMode.yaw; S.walk.pitch = keepMode.pitch; place() } }
      if (old) old.traverse((n) => { if (n.geometry) n.geometry.dispose(); [].concat(n.material || []).forEach((m) => { if (!m) return; for (const k in m) if (m[k] && m[k].isTexture) m[k].dispose(); m.dispose() }) })
      S.still = 0
      if (!S.raf) S.raf = requestAnimationFrame(frame)
    }

    // ---------------------------------------------------------------- a change, at once (PD, 21 Nov 2026: "the changes that are
    // done ... (the layout changes), happen very rapidly, because that's the purpose of this particular interface"): the
    // pieces already drawn moved and turned to where the new design puts them, matched by kind and size (the same unit or
    // piece in its new place); a piece the new design adds stands as a plain box, one it takes out is hidden. The exact
    // scene, drawn on the server, replaces it when it comes. prev: the design this scene was drawn from; next: the new one
    function relay(prev, next) {
      if (!S.scene || !S.meta || S.levels.length !== 1 || !prev || !next) return null
      const L = S.levels[0], rs = roomsOn(L.level); if (!rs.length) return null
      L.group.children.filter((o) => o.userData && o.userData.relayTemp).forEach((o) => { L.group.remove(o); o.geometry?.dispose() })
      const ox = Math.min(...rs.map((r) => r.x)), oy = Math.min(...rs.map((r) => r.y)), F = 304.8, Y = new T.Vector3(0, 1, 0)
      const at = (it) => C3(ox + it.x / F, oy + it.y / F)
      const foot = (it) => { const q = ((Math.round(it.rot || 0) % 180) + 180) % 180 === 90; return { a: (q ? it.d : it.w) / F, b: (q ? it.w : it.d) / F } }
      const pieces = []
      for (const o of L.group.children) { const u = o.userData || {}; if (u.in == null || u.wall || u.relayTemp) continue
        const b = new T.Box3().setFromObject(o); if (b.isEmpty()) continue; pieces.push({ o, c: b.getCenter(new T.Vector3()), s: b.getSize(new T.Vector3()) }) }
      // each item of the drawn design, its piece: the nearest in plan of its footprint's size
      const pairs = []
      for (const it of prev) { if (!(it.w > 0) || !(it.d > 0)) continue; const p = at(it), f = foot(it)
        for (const q of pieces) { const d = Math.hypot(q.c.x - p.x, q.c.z - p.z); if (d > 0.8) continue
          pairs.push({ it, q, sc: d + Math.abs(q.s.x - f.a) * 0.5 + Math.abs(q.s.z - f.b) * 0.5 }) } }
      pairs.sort((x, y) => x.sc - y.sc)
      const pieceOf = new Map(), taken = new Set()
      for (const x of pairs) { if (pieceOf.has(x.it) || taken.has(x.q)) continue; pieceOf.set(x.it, x.q); taken.add(x.q) }
      // the new design's items, each to an old one of its kind and size (its own id first, then its room, then the nearest)
      const key = (it) => `${it.kind}|${Math.round(it.w / 10)}|${Math.round(it.d / 10)}|${Math.round((it.h || 0) / 10)}`
      const pool = new Map(); for (const it of prev) if (pieceOf.has(it)) { const k = key(it); if (!pool.has(k)) pool.set(k, []); pool.get(k).push(it) }
      const used = new Set(), adds = [], later = []
      let moved = 0
      const put = (n, best) => {
        used.add(best); const q = pieceOf.get(best), o = q.o, pn = at(n)
        const same = best.w === n.w && best.d === n.d
        if (at(best).distanceTo(pn) < 0.02 && (best.rot || 0) === (n.rot || 0) && same) return
        o.rotation.y += -((n.rot || 0) - (best.rot || 0)) * Math.PI / 180
        if (!same) { o.scale.x *= n.w / best.w; o.scale.z *= n.d / best.d }   // the same kind of piece at another size (a queen bed to a king)
        o.updateMatrixWorld(true); const c = new T.Box3().setFromObject(o).getCenter(new T.Vector3())
        o.position.x += pn.x - c.x; o.position.z += pn.z - c.z; moved++ }
      for (const n of next) {
        const list = (pool.get(key(n)) || []).filter((it) => !used.has(it)); if (!list.length) { later.push(n); continue }
        const pn = at(n), best = list.find((it) => it.id === n.id && it.room === n.room) || list.slice().sort((a, b) => (a.room === n.room ? 0 : 1) - (b.room === n.room ? 0 : 1) || at(a).distanceTo(pn) - at(b).distanceTo(pn))[0]
        put(n, best)
      }
      // what found none of its size: one of its kind in its room, made to its size
      for (const n of later) {
        const pn = at(n), cand = prev.filter((it) => pieceOf.has(it) && !used.has(it) && it.kind === n.kind && it.room === n.room && it.w > 0 && it.d > 0 && Math.abs(it.h - n.h) < 400)
          .sort((a, b) => at(a).distanceTo(pn) - at(b).distanceTo(pn))[0]
        if (cand) put(n, cand); else adds.push(n)
      }
      let hidden = 0
      for (const [it, q] of pieceOf) if (!used.has(it)) { q.o.visible = false; hidden++ }
      const mat = new T.MeshStandardMaterial({ color: new T.Color(0xcdbfa9).convertSRGBToLinear(), roughness: 0.85, transparent: true, opacity: 0.85 })
      for (const n of adds) { if (!(n.w > 0 && n.d > 0 && n.h > 0) || /^(room|curtain|light|fan|ac)$/.test(n.kind)) continue
        const f = foot(n), m = new T.Mesh(new T.BoxGeometry(f.a, n.h / F, f.b), mat), p = at(n)
        m.position.set(p.x, LY(L.level) - L.group.position.y + (n.z || 0) / F + n.h / F / 2, p.z); m.userData.relayTemp = true; m.castShadow = true; L.group.add(m) }
      S.still = 0; if (!S.raf) S.raf = requestAnimationFrame(frame)
      return { moved, added: adds.length, hidden, addedKinds: adds.map((n) => `${n.kind}:${n.room}:${n.w}x${n.d}x${n.h}`), hiddenKinds: [...pieceOf].filter(([it]) => !used.has(it)).map(([it]) => `${it.kind}:${it.room}:${it.w}x${it.d}x${it.h}`) }
    }

    // ---------------------------------------------------------------- a look, in the browser (PD, 22 Nov 2026)
    // "If I move from one type to another, the kitchen visual should change in 5 seconds, right, because all I am doing is
    // changing the finish that's already saved": each floor's scene comes with every look's finishes, unit by unit
    // (meta.looks: toks, finishes, mods, styles; server/bake-page.js); choose(mod) names the looks to try for a unit, in
    // order (its room's, its family's, the whole home's), and its finish swaps on the scene as it is
    const FIN = { tex: new Map(), mats: new Map() }
    const finTex = (tok, rep) => { let t = FIN.tex.get(tok)
      if (!t) { t = new T.TextureLoader().load(`/api/finish/${tok}`, () => { S.still = 0 }); t.wrapS = t.wrapT = T.RepeatWrapping; if ('colorSpace' in t) t.colorSpace = T.SRGBColorSpace; else t.encoding = T.sRGBEncoding; t.anisotropy = 8; FIN.tex.set(tok, t) }
      t.repeat.set(rep[0] || 1, rep[1] || 1); return t }
    function swapTo(orig, tok, spec, origSpec) {
      if (orig.userData.fin === tok) return orig
      const k = `${orig.uuid}|${tok}`; let m = FIN.mats.get(k); if (m) return m
      m = orig.clone(); m.userData = { ...orig.userData, fin: tok }
      m.color.setHex(spec.c); if (orig.userData.back) m.color.multiplyScalar(0.62)
      m.map = spec.img ? finTex(tok, spec.rep || [1, 1]) : null
      m.roughness = spec.r; m.metalness = spec.m
      if (origSpec && origSpec.e) m.envMapIntensity = orig.envMapIntensity * (spec.e / origSpec.e)
      m.needsUpdate = true; FIN.mats.set(k, m); return m
    }
    const wallMat = (orig, hex) => { const k = `${orig.uuid}|w${hex}`; let m = FIN.mats.get(k); if (!m) { m = orig.clone(); m.color.setHex(hex); m.needsUpdate = true; FIN.mats.set(k, m) } return m }
    function paintLooks(choose, combo) {
      let n = 0
      for (const L of S.levels || []) {
        const lk = L.looks; if (!lk || !lk.mods) continue
        const W = combo && lk.walls ? lk.walls[combo] : null
        L.group.traverse((o) => {
          // a wall: the look's colour for its room (its body or its feature colour; a paper stays as it is)
          if (o.isMesh && W && (o.userData.paint === 'body' || o.userData.paint === 'accent') && o.userData.room != null && !Array.isArray(o.material)) {
            if (!o.userData.mat0) o.userData.mat0 = o.material
            const w = W[o.userData.room], hex = w ? w[o.userData.paint === 'body' ? 0 : 1] : null
            const next = hex == null ? o.userData.mat0 : wallMat(o.userData.mat0, hex); if (next !== o.material) { o.material = next; n++ }
            return
          }
          if (!o.isMesh) return
          // its unit: the mark is on the unit's group (server/bake-page.js strip), its meshes under it
          let mi = o.userData.modAt; if (mi === undefined) { mi = null; for (let p = o; p && p !== L.group; p = p.parent) if (p.userData && p.userData.mod != null) { mi = p.userData.mod; break } o.userData.modAt = mi }
          if (mi == null) return
          const mod = lk.mods[mi]; if (!mod) return
          if (!o.userData.mat0) o.userData.mat0 = o.material
          const ids = choose(mod) || []
          let ti = -1; for (const id of ids) { const l = lk.styles[id]; if (l && l[mi] >= 0) { ti = l[mi]; break } }
          const swap = (orig) => { if (!orig || !orig.userData || !orig.userData.fin) return orig
            if (ti < 0) return orig
            const tok = lk.toks[ti], spec = lk.finishes[tok]; if (!spec) return orig
            return swapTo(orig, tok, spec, lk.finishes[orig.userData.fin]) }
          const m0 = o.userData.mat0, next = Array.isArray(m0) ? m0.map(swap) : swap(m0)
          if (next !== o.material) { o.material = next; n++ }
        })
      }
      S.still = 0
      return n
    }

    const ro = window.ResizeObserver ? new ResizeObserver(() => resize()) : null; if (ro) ro.observe(container)
    const lost = (e) => { e.preventDefault(); if (opt.onLost) opt.onLost() }
    cv.addEventListener('webglcontextlost', lost)
    return {
      load,
      relay,
      paintLooks,
      get hasLooks() { return (S.levels || []).some((L) => L.looks && L.looks.mods) },
      mode(m) { if (m === 'walk') startWalk(); else stopWalk() },
      get modeNow() { return S.mode },
      light(k) { if (!PRESETS[k]) return; S.preset = k; apply() },
      level(l) { if (S.climb) return; if (S.walk && l != null && l !== S.wl) { const c = stairsTo(l); if (c) { toStairs(c, l < S.wl); return } stopWalk(); startWalk(l); return } setLevel(l); if (!S.walk) focus(null) },
      climbing: () => !!S.climb,
      get levels() { return S.levels.map((x) => ({ level: x.level, name: x.name })) },
      get levelNow() { return S.walk ? S.wl : S.top },
      get lightNow() { return S.preset },
      brightness(v) { S.bright = Math.max(0.5, Math.min(1.6, v)); apply() },
      focus, goRoom,
      spin(on) { S.spin = !!on; S.still = 0 },
      minimap(canvas) { S.map = canvas; if (canvas) canvas.addEventListener('click', (e) => { if (!S.walk || !S.mapT) return; const b = canvas.getBoundingClientRect(), M = S.mapT; goTo({ x: M.x0 + (e.clientX - b.left - M.pad) / M.s, y: M.y0 + (e.clientY - b.top - M.pad) / M.s }) }) },
      setActive(on) { S.active = !!on; S.still = 0 },
      resize,
      get ready() { return !!S.scene },
      _scene: () => ({ scene: S.scene, cam: S.cam }),
      _walk: () => (S.walk ? { G: S.walk.G, pos: S.walk.pos, rooms: roomsOn(S.wl) } : null),   // for checking where the walk can go
      _state: () => ({ mode: S.mode, walk: S.walk && { pos: S.walk.pos, yaw: S.walk.yaw, pitch: S.walk.pitch }, rooms: S.meta && S.meta.rooms.map((r, i) => ({ i, id: r.id, name: r.name, rtype: r.rtype, x: r.x, y: r.y, w: r.w, h: r.h,
        items: S.scene.children.filter((o) => o.isGroup && o.userData.in === i).length })), groups: S.scene && S.scene.children.filter((o) => o.isGroup).length, cam: S.cam && S.cam.position.toArray() }),
      dispose() { S.disposed = true; cancelAnimationFrame(S.raf); ro?.disconnect(); window.removeEventListener('keydown', onKey); window.removeEventListener('keyup', offKey); renderer.dispose(); cv.remove(); fadeEl.remove() },
    }
  }

  window.SC4X_HOUSE = { create, unpack, PRESETS: Object.fromEntries(Object.entries(PRESETS).map(([k, v]) => [k, v.name])) }
})()
