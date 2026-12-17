/* ===================== js/v3_layer3d.js =====================
   A SKU Creator V3 unit, put together from its layers by SpaceCraft's server (/api/layers/compose, engine/layers.mjs),
   drawn in three.js from what the server sends (r.drawn, r.look) under its shade. One drawing for the layer lab
   (rooms.html, js/layer_lab.js) and the module playground (js/playground.js), so a unit looks the same in both.
   SCLayer3D.make({ onTexture }) gives { drawUnit(u, inside), drawWardrobe(w, inside), box, mat }; u = { r, shade, glassShade }. onTexture runs
   when a shade's picture has loaded, to draw again. Moved out of js/layer_lab.js on 13 Dec 2026. */
(function () {
  function make(opts = {}) {
  const onTexture = opts.onTexture || (() => {});
  const MAT = {};
  const mat = (k, o) => MAT[k] || (MAT[k] = new THREE.MeshStandardMaterial(o));
  const CARCASS = () => mat('carcass', { color: 0xe9e4db, roughness: 0.8 });
  const BACK = () => mat('back', { color: 0xd9d2c5, roughness: 0.9 });
  const METAL = () => mat('metal', { color: 0xb8bdc2, roughness: 0.35, metalness: 0.6 });
  const FRAME = () => mat('frame', { color: 0xc9cdd2, roughness: 0.3, metalness: 0.35 });   // silver, never near black
  const WICKER = () => mat('wicker', { color: 0xb98d4f, roughness: 0.9 });
  const TINT = { grey: 0x6b6f72, bronze: 0x8a6a4a, brown: 0x5b4636, black: 0x2e3033 };
  const texCache = {};

  function box(g, x0, y0, z0, x1, y1, z1, m) {
    const w = Math.abs(x1 - x0), h = Math.abs(y1 - y0), d = Math.abs(z1 - z0);
    if (w < 0.5 || h < 0.5 || d < 0.5) return null;
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m);
    mesh.position.set((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2); mesh.castShadow = true; mesh.receiveShadow = true;
    g.add(mesh); return mesh;
  }
  // a board front's face: its front type's look under the unit's shade
  // the surface (V3's surface layer: matt, suede, high gloss, metallic ...) decides the sheen, front by front where it sends
  // them (r.look.surfaces[i]; an aluminium frame's board drawers carry their own), else the front type's gloss
  function faceMat(u, w, h, i) {
    const L = u.r?.look, look = L?.kind === 'frame' ? {} : L?.look || {}, sh = u.shade;
    const sf = (i != null && L?.surfaces?.[i]) || L?.surface || null;
    const gloss = sf?.gloss ?? look.gloss ?? 0.3, metal = sf?.metal ?? 0;
    const key = `face:${L?.id}:${sh?.code ?? ''}:${gloss}:${metal}:${Math.round(w / 100)}:${Math.round(h / 100)}`;
    if (MAT[key]) return MAT[key];
    const o = { color: sh?.hex ? new THREE.Color(sh.hex) : new THREE.Color(look.face ?? 0xa88f74), roughness: Math.max(0.06, 1 - gloss * 0.9), metalness: metal };
    if (L?.id === 'mirror') { o.color = new THREE.Color(0xdfe5ea); o.roughness = 0.05; o.metalness = 0.9; }
    else if (sh?.tex) {
      const base = texCache[sh.tex] || (texCache[sh.tex] = new THREE.TextureLoader().load(sh.tex, () => { for (const k of Object.keys(MAT)) if (k.startsWith('face:')) delete MAT[k]; onTexture(); }));
      if (!base.image) return new THREE.MeshStandardMaterial({ color: new THREE.Color(sh.hex || 0xa88f74), roughness: o.roughness });
      const t = base.clone(); t.needsUpdate = true; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(Math.max(1, w / 600), Math.max(1, h / 600));
      if ('encoding' in t && THREE.sRGBEncoding) t.encoding = THREE.sRGBEncoding;
      o.map = t; o.color = new THREE.Color(0xffffff);
    }
    const out = new THREE.MeshStandardMaterial(o); if (!o.map || o.map.image) MAT[key] = out; return out;
  }
  function glassMat(u) {
    const G = u.r?.look?.glass || { id: 'clear' }, key = `glass:${G.id}:${u.glassShade ?? ''}`;
    if (MAT[key]) return MAT[key];
    let color = 0xcfe3e6, opacity = G.id === 'frosted' ? 0.55 : G.id === 'fluted' ? 0.5 : 0.22;
    if (G.id === 'frosted') color = 0xe8eef0;
    if (u.glassShade && TINT[u.glassShade]) { color = TINT[u.glassShade]; opacity = G.id === 'fluted' ? 0.6 : 0.5; }
    if (G.id === 'lacquered') { color = u.glassShade && TINT[u.glassShade] ? TINT[u.glassShade] : 0xb9a58c; opacity = 1; }
    return (MAT[key] = new THREE.MeshStandardMaterial({ color, roughness: G.id === 'frosted' ? 0.6 : 0.08, metalness: 0.1, transparent: opacity < 1, opacity }));
  }
  // one front: across from x0, up from y0, its face at zf (tf thick, toward +z); framed when the type is the aluminium frame
  function front(g, u, i, x0, y0, w, h, zf, tf) {
    const L = u.r?.look, framed = L?.kind === 'frame' && (L.fronts?.[i] ?? 'frame') === 'frame';
    if (framed) {
      const a = Math.min(L.frame?.face ?? 45, w / 3, h / 3), M = FRAME();
      box(g, x0, y0, zf, x0 + a, y0 + h, zf + tf, M); box(g, x0 + w - a, y0, zf, x0 + w, y0 + h, zf + tf, M);
      box(g, x0 + a, y0, zf, x0 + w - a, y0 + a, zf + tf, M); box(g, x0 + a, y0 + h - a, zf, x0 + w - a, y0 + h, zf + tf, M);
      box(g, x0 + a, y0 + a, zf + tf / 2 - 2, x0 + w - a, y0 + h - a, zf + tf / 2 + 2, glassMat(u));
      return;
    }
    box(g, x0 + 1.5, y0 + 1.5, zf, x0 + w - 1.5, y0 + h - 1.5, zf + tf, faceMat(u, w, h, i));
  }
  function drawUnit(u, inside) {
    const d = u.r.drawn, g = new THREE.Group(), tf = u.r.look?.t || d.tf || 18, lift = d.lift || 0;
    const inner = new THREE.Group(); inner.position.y = lift; g.add(inner);
    const H = (h) => {
      if (h[0] === 'x') box(inner, d.D + tf, h[2], h[1] - 6, d.D + tf + 22, h[3], h[1] + 6, METAL());
      else if (h[0] === 'h') box(inner, h[1], h[3] - 6, d.D + tf, h[2], h[3] + 6, d.D + tf + 22, METAL());
      else box(inner, h[1] - 6, h[2], d.D + tf, h[1] + 6, h[3], d.D + tf + 22, METAL());
    };
    if (d.t === 'L') {
      for (const p of d.p) {
        if (p[0] === 'L') {
          const [, y0, y1, ...pts] = p, sh = new THREE.Shape();
          for (let i = 0; i < pts.length; i += 2) (i ? sh.lineTo(pts[i], -pts[i + 1]) : sh.moveTo(pts[i], -pts[i + 1]));
          const m = new THREE.Mesh(new THREE.ExtrudeGeometry(sh, { depth: y1 - y0, bevelEnabled: false }), CARCASS());
          m.rotation.x = -Math.PI / 2; m.position.y = y0; m.castShadow = m.receiveShadow = true; inner.add(m);
        } else { const [r, ...b] = p; box(inner, ...b, r === 'b' ? BACK() : CARCASS()); }
      }
      if (!inside) {
        d.f.forEach((f, i) => {
          if (f[0] === 'x') { const [, z0, y0, w, h] = f; const fg = new THREE.Group(); fg.rotation.y = -Math.PI / 2; fg.position.set(d.D, 0, 0); inner.add(fg); front(fg, u, i, z0, y0, w, h, 0, tf); }
          else { const [, x0, y0, w, h] = f; front(inner, u, i, x0, y0, w, h, d.D, tf); }
        });
        (d.hd || []).forEach(H);
      }
    } else {
      for (const p of d.p) { const [r, ...b] = p; box(inner, ...b, r === 'b' ? BACK() : CARCASS()); }
      if (!inside) {
        d.f.forEach((f, i) => { const [, , x0, y0, w, h] = f; front(inner, u, i, x0, y0, w, h, d.D, tf); });
        (d.hd || []).forEach(H);
        for (const p of d.gp || []) box(inner, p[0], p[1], d.D, p[2], p[3], d.D + tf, METAL());
      }
      for (const c of d.ch || []) box(inner, 0, c[1], d.D - c[3], d.W, c[2], d.D, METAL());
      for (const b of d.bk || []) box(inner, b[0], b[1], b[2], b[3], b[4], b[5], WICKER());
    }
    for (const l of d.lg || []) box(inner, l[0] - 15, -l[2], l[1] - 15, l[0] + 15, 0, l[1] + 15, METAL());
    return g;
  }
  // a wardrobe run (/api/layers/wardrobe, engine/wardrobe-layers.mjs): its pieces (each box with its internals, the lofts,
  // a sliding wardrobe's doors and tracks) each at its place; the hanging rails as round tubes, the doors in their lanes
  function drawWardrobe(w, inside) {
    const g = new THREE.Group();
    for (const pc of w.r.pieces || []) {
      const d = pc.drawn;
      if (d.t === 'slide') {
        const inner = new THREE.Group(); inner.position.set(pc.x, pc.y + (d.lift || 0), 0); g.add(inner);
        for (const t of d.tr || []) box(inner, ...t, METAL());
        if (!inside) {
          const tf = w.r.look?.t || d.tf || 18;
          d.sd.forEach((s, i) => { const [x0, y0, ww, h, z0] = s; front(inner, w, i, x0, y0, ww, h, z0, tf);
            box(inner, i ? x0 + 8 : x0 + ww - 20, y0 + 40, z0 + tf, i ? x0 + 20 : x0 + ww - 8, y0 + h - 40, z0 + tf + 6, METAL()); });
        }
        continue;
      }
      const ug = drawUnit({ r: { drawn: d, look: w.r.look }, shade: w.shade, glassShade: w.glassShade }, inside);
      ug.position.set(pc.x, pc.y, 0); g.add(ug);
      const lift = d.lift || 0;
      for (const f of d.ft || []) {
        const [x0, y0, z0, x1, y1, z1] = f, len = Math.abs(x1 - x0), r = Math.min(12, Math.abs(y1 - y0) / 2, Math.abs(z1 - z0) / 2);
        if (len < 1) continue;
        const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, len, 16), METAL());
        m.rotation.z = Math.PI / 2; m.position.set(pc.x + (x0 + x1) / 2, pc.y + lift + (y0 + y1) / 2, (z0 + z1) / 2); m.castShadow = true; g.add(m);
      }
    }
    return g;
  }
  return { drawUnit, drawWardrobe, box, mat };
  }
  window.SCLayer3D = { make };
})();
