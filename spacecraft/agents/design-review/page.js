// Put into SpaceCraft v3's canvas page by the design review agent's tools (agents/design-review/tools.mjs): reads the open
// design and draws pictures of it. It reads only: nothing here moves, adds, removes or saves anything (the page's writes
// are refused before a home is opened, agents/harness/canvas.mjs).
(function () {
  const MM = 304.8, mm = (ft) => Math.round((ft || 0) * MM)
  const rooms = () => layer.find('.room')
  const label = (r) => r.getAttr('roomLabel') || r.getAttr('rtype') || 'room'
  const findRoom = (q) => { const k = String(q || '').toLowerCase().trim(); const all = rooms(); return all.find((r) => label(r).toLowerCase() === k) || all.find((r) => label(r).toLowerCase().includes(k)) || all.find((r) => (r.getAttr('rtype') || '') === k) || null }
  const side = (g) => { try { return typeof modSide === 'function' ? modSide(g) : null } catch { return null } }
  const SIDE = { T: 'top wall (north on the plan)', B: 'bottom wall (south)', L: 'left wall (west)', R: 'right wall (east)' }
  const def = (g) => (typeof MODULES !== 'undefined' && MODULES[g.getAttr('modType')]) || {}
  const sku = (n) => (typeof SKUS !== 'undefined' && SKUS[n.getAttr('skuId')]) || {}

  function roomInfo(r) {
    const units = layer.find('.modular').filter((g) => roomOf(g) === r).length, pieces = layer.find('.sku').filter((n) => !n.getAttr('prop') && roomOf(n) === r).length
    return { room: label(r), type: r.getAttr('rtype') || null, widthMm: mm(r.width() / FT), depthMm: mm(r.height() / FT), units, pieces,
      openings: (r.openings || []).map((o) => ({ wall: o.getAttr('side'), type: o.getAttr('openType'), fromCornerMm: mm(o.getAttr('off') / FT), widthMm: mm(o.getAttr('wpx') / FT), sillMm: o.getAttr('sill') != null ? mm(o.getAttr('sill')) : undefined })) }
  }
  function unitsIn(r) {
    const rx = r.x(), ry = r.y(), out = []
    layer.find('.modular').filter((g) => roomOf(g) === r).forEach((g) => {
      const d = def(g), hl = d.hl || {}, b = g.getClientRect({ relativeTo: layer })
      out.push({ id: g.getAttr('scid') || null, kind: 'unit', code: g.getAttr('modType'), name: d.n || null, role: hl.role || null, v3: d.v3 ? { loop: d.v3.loop || null, unit: d.v3.u || null } : null,
        wall: side(g), xMm: mm((b.x - rx) / FT), yMm: mm((b.y - ry) / FT), footprintMm: [mm(b.width / FT), mm(b.height / FT)],
        widthMm: mm(g.getAttr('wft') || d.wFt), depthMm: mm(g.getAttr('dft') || d.depthFt), heightMm: mm(g.getAttr('hft') || d.heightFt), mountMm: mm(g.getAttr('mountFt') || d.mountFt || 0),
        rotation: Math.round(g.rotation() || 0), finish: g.getAttr('finish') || null, grade: g.getAttr('grade') || null })
    })
    layer.find('.sku').filter((n) => !n.getAttr('prop') && roomOf(n) === r).forEach((n) => {
      const s = sku(n), b = n.getClientRect({ relativeTo: layer })
      out.push({ id: n.getAttr('scid') || null, kind: 'piece', code: n.getAttr('skuId'), name: s.name || n.getAttr('skuName') || null, category: s.cat || s.category || null,
        xMm: mm((b.x - rx) / FT), yMm: mm((b.y - ry) / FT), footprintMm: [mm(b.width / FT), mm(b.height / FT)], heightMm: s.h ? mm(s.h) : null, mountMm: mm(n.getAttr('mountFt') || 0), rotation: Math.round(n.rotation() || 0) })
    })
    return out
  }

  // what a room holds, as one string: a review compares it with the last run's to know which rooms changed
  function print(r) {
    const s = JSON.stringify([roomInfo(r), unitsIn(r).map((u) => [u.code, u.xMm, u.yMm, u.widthMm, u.depthMm, u.heightMm, u.mountMm, u.rotation, u.finish || '', u.grade || ''])])
    let h = 0; for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0
    return (h >>> 0).toString(36)
  }

  // the plan of one room (or the whole home) as a PNG on white, the room filling the picture
  function plan(r, px = 1400) {
    if (typeof clearSel === 'function') try { clearSel() } catch {}
    const st = layer.getStage(), box = r ? r.getClientRect() : layer.getClientRect(), pad = Math.max(box.width, box.height) * 0.08
    const area = { x: box.x - pad, y: box.y - pad, width: box.width + 2 * pad, height: box.height + 2 * pad }
    const ratio = Math.min(4, px / Math.max(area.width, area.height))
    const src = st.toCanvas({ ...area, pixelRatio: ratio }), c = document.createElement('canvas'); c.width = src.width; c.height = src.height
    const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); x.drawImage(src, 0, 0)
    return c.toDataURL('image/png')
  }

  // 3D: build the scene once per design, then point the camera. 'overview': from above at an angle, as the quotation's
  // room pictures are taken (view3d.js roomShot); 'wall': standing in the room at eye height (1,600 mm), facing one wall.
  let built = false
  async function ready3D() {
    if (built && v3_scene) return
    // every piece's model in first, so nothing is missing from the pictures (js/editor.js needModels)
    const want = [...new Set(layer.find('.sku').map((g) => g.getAttr('skuId')))].filter((id) => SKUS[id] && SKUS[id].lazy && !SKUS[id].proto)
    if (want.length && typeof needModels === 'function') { try { await Promise.race([needModels(want), new Promise((res) => setTimeout(res, 20000))]) } catch {} }
    setView('3d'); built = true
    await new Promise((res) => setTimeout(res, 1500))
  }
  async function shot3D(r, mode, wall) {
    await ready3D()
    const cam = v3_cam, { ctrX, ctrZ } = _layoutCenter()
    let undo = () => {}
    ;(v3_scene.userData.walls || []).forEach((m) => (m.visible = true))
    if (mode === 'wall') {
      const x = r.x() / FT - ctrX, z = r.y() / FT - ctrZ, w = r.width() / FT, h = r.height() / FT, eye = 1600 / MM
      const S = wall || 'T', at = { T: [x + w / 2, z + h - 0.6, x + w / 2, z], B: [x + w / 2, z + 0.6, x + w / 2, z + h], L: [x + w - 0.6, z + h / 2, x, z + h / 2], R: [x + 0.6, z + h / 2, x + w, z + h / 2] }[S]
      const span = S === 'T' || S === 'B' ? w : h, deep = S === 'T' || S === 'B' ? h : w
      cam.fov = Math.min(95, Math.max(60, (2 * Math.atan((span / 2 + 0.5) / Math.max(1, deep - 0.6)) * 180) / Math.PI))
      cam.position.set(at[0], eye, at[1]); cam.lookAt(new THREE.Vector3(at[2], eye * 0.8, at[3])); cam.updateProjectionMatrix()
      // the walls between the camera and the room are cut away (the one behind the camera, when it stands close to it)
      const box = new THREE.Box3(), c = new THREE.Vector3(), hid = []
      const behind = { T: [0, 1], B: [0, -1], L: [1, 0], R: [-1, 0] }[S]
      ;(v3_scene.userData.walls || []).forEach((m) => { box.setFromObject(m); box.getCenter(c); const along = (c.x - at[0]) * behind[0] + (c.z - at[1]) * behind[1]; if (along > -0.3 && along < 1.5) { m.visible = false; hid.push(m) } })
      // and anything small standing at the camera (a door leaf swung open, a fridge by the wall) is out of this shot
      const near = new THREE.Box3(), sz = new THREE.Vector3()
      v3_scene.children.forEach((o) => { if (!o.visible || !(o.isGroup || o.isMesh) || hid.includes(o)) return; near.setFromObject(o); if (near.isEmpty()) return; near.getSize(sz)
        if (sz.y > 0.3 && sz.x < 9 && sz.z < 9 && near.expandByScalar(0.9).containsPoint(cam.position)) { o.visible = false; hid.push(o) } })
      undo = () => hid.forEach((m) => (m.visible = true))
    } else undo = roomShot(r, cam)
    v3_renderer.render(v3_scene, cam)
    const url = v3_renderer.domElement.toDataURL('image/jpeg', 0.86)
    undo(); return url
  }

  window.SCReview = {
    home: () => ({ rooms: rooms().map((r) => ({ ...roomInfo(r), print: print(r) })) }),
    room: (q) => { const r = findRoom(q); return r ? { ...roomInfo(r), units: unitsIn(r) } : null },
    plan: (q) => { const r = q ? findRoom(q) : null; if (q && !r) throw new Error(`No room called ${q}`); return plan(r) },
    shot3D: async (q, mode, wall) => { const r = findRoom(q); if (!r) throw new Error(`No room called ${q}`); return shot3D(r, mode, wall) },
    checks: () => {
      const rel = typeof SC_RELEASE_CHECK === 'function' ? SC_RELEASE_CHECK() : { problems: [] }
      const sc = window.SCCheck ? SCCheck.run() : { issues: [] }
      return { release: rel.problems || [], rules: (sc.issues || []).map((i) => ({ rule: i.rule, kind: i.kind, title: i.title, room: i.where || null, what: i.what || null, fix: i.fix || null, units: i.ids || [] })) }
    },
  }
})()
