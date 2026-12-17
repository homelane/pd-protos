/* SpaceCraft v4 for visitors: a room made real, looked round and walked (PD, 10 Dec 2026: "photoreal images joined into a
 * walkable space", as Homestyler's and Coohom's 720 tours). Each view is one 360 picture from Blender on our Mac (Engine A),
 * put on the inside of a sphere: drag to look round, or move the phone; pinch or scroll to look closer. A door to another
 * room with a view of its own has an arrow on it: tap it to walk there. A view from the image model (Engine B) is a still
 * picture, shown whole. Light by design: three.js (already on the page for the 3D) and nothing else.
 *   SC4X_PANO.open({ views, start, onClose })   views: [{ id, room, name, kind: 'pano'|'still', src, face, links, mock }]
 */
(() => {
  const T = window.THREE
  const el = (tag, cls, html) => { const e = document.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html; return e }
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]))
  const R = Math.PI / 180
  // the picture's yaw (0 its middle, growing to the right) and pitch, as a direction inside the sphere
  const dir = (yaw, pitch) => new T.Vector3(-Math.cos(yaw * R) * Math.cos(pitch * R), Math.sin(pitch * R), -Math.sin(yaw * R) * Math.cos(pitch * R))
  const yawOf = (d) => Math.atan2(-d.z, -d.x) / R

  function open({ views, start, onClose }) {
    const root = el('div', 'pano'); root.setAttribute('role', 'dialog'); root.setAttribute('aria-modal', 'true'); root.setAttribute('aria-label', 'Your room, made real')
    root.innerHTML = `<canvas class="pano-gl"></canvas><img class="pano-still" alt="" hidden><div class="pano-arrows"></div><div class="pano-fade"></div>
      <div class="pano-top"><div><b class="pano-name"></b><small class="pano-note"></small></div><button type="button" class="pano-close" aria-label="Close">&times;</button></div>
      <div class="pano-bottom"><div class="pano-rooms"></div><div class="pano-tools"><button type="button" class="pano-tilt" hidden>Move your phone to look</button><span class="pano-hint">Drag to look round</span></div></div>`
    document.body.appendChild(root); document.body.classList.add('pano-open')
    const q = (s) => root.querySelector(s), canvas = q('.pano-gl'), arrows = q('.pano-arrows'), fade = q('.pano-fade'), still = q('.pano-still')
    const renderer = new T.WebGLRenderer({ canvas, antialias: false, alpha: false })
    renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1)); renderer.outputEncoding = T.sRGBEncoding
    const scene = new T.Scene(), camera = new T.PerspectiveCamera(75, 1, 0.1, 100)
    const geo = new T.SphereGeometry(50, 72, 36); geo.scale(-1, 1, 1)
    const mat = new T.MeshBasicMaterial({ color: 0xffffff }), sphere = new T.Mesh(geo, mat); scene.add(sphere)
    const maxTex = renderer.capabilities.maxTextureSize || 4096, loader = new T.TextureLoader(), cache = new Map()
    let cur = null, lon = 0, lat = 0, fov = 75, raf = 0, alive = true, tilt = null, offset = 0, drag = null, pinch = null, busy = false

    function texture(v) {
      if (cache.has(v.src)) return cache.get(v.src)
      const p = new Promise((ok, no) => loader.load(v.src, (t) => {
        t.encoding = T.sRGBEncoding; t.minFilter = T.LinearFilter; t.generateMipmaps = false
        if (t.image && t.image.width > maxTex) {   // (an older phone: the picture made to fit what it can hold)
          const c = document.createElement('canvas'); c.width = maxTex; c.height = maxTex / 2; c.getContext('2d').drawImage(t.image, 0, 0, c.width, c.height); t.image = c
        }
        ok(t)
      }, undefined, () => no(new Error('picture'))))
      cache.set(v.src, p); p.catch(() => cache.delete(v.src)); return p
    }
    function size() { const w = root.clientWidth, h = root.clientHeight; renderer.setSize(w, h, false); camera.aspect = w / Math.max(1, h); camera.fov = fov; camera.updateProjectionMatrix() }
    function look() {
      if (tilt && tilt.q) { camera.quaternion.copy(new T.Quaternion().setFromAxisAngle(new T.Vector3(0, 1, 0), offset * R).multiply(tilt.q)); const d = new T.Vector3(0, 0, -1).applyQuaternion(camera.quaternion); lon = yawOf(d); lat = Math.asin(Math.max(-1, Math.min(1, d.y))) / R }
      else camera.lookAt(dir(lon, lat))
    }
    function place() {
      const w = root.clientWidth, h = root.clientHeight, fwd = new T.Vector3(0, 0, -1).applyQuaternion(camera.quaternion)
      const floor = Math.min(h, q('.pano-bottom').getBoundingClientRect().top - root.getBoundingClientRect().top) - 64   // (an arrow on a near door's floor stays above the room names)
      for (const a of arrows.children) {
        const p = a._at.clone(); if (p.dot(fwd) <= 0.15) { a.hidden = true; continue }
        p.project(camera); a.hidden = false; a.style.transform = `translate(${((p.x + 1) / 2 * w).toFixed(1)}px, ${Math.min((1 - p.y) / 2 * h, floor).toFixed(1)}px)`
      }
    }
    function frame() { if (!alive) return; raf = requestAnimationFrame(frame); if (cur && cur.kind === 'pano') { look(); renderer.render(scene, camera); place() } }

    function drawLinks(v) {
      arrows.innerHTML = ''
      for (const a of v.links || []) {
        const to = views.find((x) => x.id === a.to); if (!to) continue
        const b = el('button', 'pano-arrow', `<span class="pano-chev" aria-hidden="true"></span><span class="pano-to">${esc(to.name || a.name || 'Next room')}</span>`)
        b.type = 'button'; b.setAttribute('aria-label', `Walk to ${to.name || 'the next room'}`); b._at = dir(a.yaw, Math.max(-25, a.pitch)).multiplyScalar(10)
        b.addEventListener('click', (e) => { e.stopPropagation(); go(to.id, a.open ? a.yaw : null) }); arrows.appendChild(b)   // (across an open edge, on the way you walked; through a door, facing the room)
      }
    }
    function drawRooms() {
      const box = q('.pano-rooms'); box.innerHTML = views.length > 1 ? views.map((v) => `<button type="button" data-id="${esc(v.id)}" aria-pressed="${cur && v.id === cur.id}">${esc(v.name)}</button>`).join('') : ''
      box.querySelectorAll('button').forEach((b) => b.addEventListener('click', () => go(b.dataset.id)))
    }
    async function go(id, heading) {
      const v = views.find((x) => x.id === id) || views[0]; if (!v || busy || (cur && v.id === cur.id)) return
      busy = true; root.classList.add('pano-going'); fade.classList.add('on')
      const t0 = performance.now()
      try {
        if (v.kind === 'pano') {
          const t = await texture(v)
          await new Promise((ok) => setTimeout(ok, Math.max(0, 260 - (performance.now() - t0))))   // (the fade, as a step)
          if (!alive) return
          mat.map = t; mat.needsUpdate = true
          // facing the way you walked (between the parts of one space), or the way the view was made to face first (its bed, its pieces)
          const want = heading != null ? heading : (v.face != null ? v.face : 0)
          // (with the phone: the camera's yaw is the phone's less the offset)
          if (tilt && tilt.q) { offset = yawOf(new T.Vector3(0, 0, -1).applyQuaternion(tilt.q)) - want; lon = want } else { lon = want; lat = heading != null ? 0 : -6 }
          canvas.hidden = false; still.hidden = true; q('.pano-hint').hidden = false
        } else {
          await new Promise((ok, no) => { still.onload = ok; still.onerror = () => no(new Error('picture')); still.src = v.src })
          canvas.hidden = true; still.hidden = false; q('.pano-hint').hidden = true; arrows.innerHTML = ''
        }
        cur = v; q('.pano-name').textContent = v.name || 'Your room'
        q('.pano-note').textContent = v.kind === 'still' && v.mock ? 'A preview: our 3D with a photo look on this Mac, not the final picture' : v.kind === 'pano' ? '' : 'Made real from your design'
        if (v.kind === 'pano') drawLinks(v)
        drawRooms(); size()
        // the rooms it leads to, loaded behind it so walking on is quick
        for (const a of v.links || []) { const n = views.find((x) => x.id === a.to); if (n && n.kind === 'pano') texture(n).catch(() => {}) }
      } catch { q('.pano-note').textContent = 'This view could not be loaded. Try again in a moment.' }
      finally { busy = false; fade.classList.remove('on'); root.classList.remove('pano-going') }
    }

    // ---- looking round: drag, pinch, the scroll wheel, the phone itself, the arrow keys
    const pts = new Map(), apart = () => { const [a, b] = [...pts.values()]; return Math.hypot(a[0] - b[0], a[1] - b[1]) }
    canvas.addEventListener('pointerdown', (e) => {
      canvas.setPointerCapture(e.pointerId); pts.set(e.pointerId, [e.clientX, e.clientY])
      if (pts.size === 1) drag = { at: [e.clientX, e.clientY], lon, lat, off: offset }
      else if (pts.size === 2) { pinch = { d: Math.max(20, apart()), fov }; drag = null }
    })
    canvas.addEventListener('pointermove', (e) => {
      if (!pts.has(e.pointerId)) return; pts.set(e.pointerId, [e.clientX, e.clientY])
      if (pinch && pts.size >= 2) { fov = Math.max(35, Math.min(90, pinch.fov * pinch.d / Math.max(20, apart()))); size(); return }
      if (!drag) return
      const k = 0.12 * fov / 75, dx = e.clientX - drag.at[0], dy = e.clientY - drag.at[1]
      if (tilt && tilt.q) offset = drag.off + dx * k
      else { lon = drag.lon - dx * k; lat = Math.max(-80, Math.min(80, drag.lat + dy * k)) }
    })
    const up = (e) => {
      pts.delete(e.pointerId); if (pts.size < 2) pinch = null
      drag = pts.size === 1 ? { at: [...pts.values()][0], lon, lat, off: offset } : null   // (one finger left after a pinch: it drags on from where it is)
    }
    canvas.addEventListener('pointerup', up); canvas.addEventListener('pointercancel', up)
    canvas.addEventListener('wheel', (e) => { e.preventDefault(); fov = Math.max(35, Math.min(90, fov + e.deltaY * 0.04)); size() }, { passive: false })
    const key = (e) => { if (e.key === 'Escape') close(); else if (e.key === 'ArrowLeft') lon -= 8; else if (e.key === 'ArrowRight') lon += 8; else if (e.key === 'ArrowUp') lat = Math.min(80, lat + 6); else if (e.key === 'ArrowDown') lat = Math.max(-80, lat - 6) }
    window.addEventListener('keydown', key); window.addEventListener('resize', size)

    // the phone's own turn and tilt (iOS asks first); the view keeps facing where it faced when it was switched on
    const ZEE = new T.Vector3(0, 0, 1), Q1 = new T.Quaternion(-Math.sqrt(0.5), 0, 0, Math.sqrt(0.5))
    const onTurn = (e) => {
      if (e.alpha == null) return
      const q0 = new T.Quaternion().setFromEuler(new T.Euler(e.beta * R, e.alpha * R, -e.gamma * R, 'YXZ')).multiply(Q1)
      q0.multiply(new T.Quaternion().setFromAxisAngle(ZEE, -((screen.orientation && screen.orientation.angle) || window.orientation || 0) * R))
      const first = !tilt.q; tilt.q = q0
      if (first) offset = yawOf(new T.Vector3(0, 0, -1).applyQuaternion(q0)) - lon
    }
    const tiltBtn = q('.pano-tilt')
    if ('DeviceOrientationEvent' in window && matchMedia('(pointer: coarse)').matches) tiltBtn.hidden = false
    tiltBtn.addEventListener('click', async () => {
      if (tilt) { window.removeEventListener('deviceorientation', onTurn); tilt = null; tiltBtn.setAttribute('aria-pressed', 'false'); tiltBtn.textContent = 'Move your phone to look'; return }
      try { if (typeof DeviceOrientationEvent.requestPermission === 'function' && (await DeviceOrientationEvent.requestPermission()) !== 'granted') return } catch { return }
      tilt = { q: null }; window.addEventListener('deviceorientation', onTurn); tiltBtn.setAttribute('aria-pressed', 'true'); tiltBtn.textContent = 'Stop moving with the phone'
    })

    function close() {
      if (!alive) return; alive = false; cancelAnimationFrame(raf)
      window.removeEventListener('keydown', key); window.removeEventListener('resize', size); window.removeEventListener('deviceorientation', onTurn)
      for (const p of cache.values()) p.then((t) => t.dispose()).catch(() => {})
      geo.dispose(); mat.dispose(); renderer.dispose(); root.remove(); document.body.classList.remove('pano-open'); onClose && onClose()
    }
    q('.pano-close').addEventListener('click', close)
    size(); frame(); go(start || (views[0] && views[0].id))
    return { close, go }
  }
  window.SC4X_PANO = { open }
})()
