/* ===================== js/layer_lab.js =====================
   The layer lab (PD, 11 Dec 2026): "I select a carcase. Then I apply a facade for kitchen base and wall and loft units, and
   I can apply accessories accordingly and finish as well. It becomes my lab where I can apply whatever I want." And: "We
   don't need the ready modules. We will build them up as layers."
   Every unit in the room is a state of four layers (carcass, facade, accessories, front type) plus its shade. SpaceCraft's
   server puts it together each time with SKU Creator V3's own builder and checks (/api/layers/compose, engine/layers.mjs)
   and says, layer by layer, what each choice can become and why not the rest. This page draws it and keeps the shade.
   Nothing is saved or priced (PD: pricing is a later loop). */
(function () {
  const $ = (s) => document.querySelector(s);
  const ESC = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
  const get = (u) => fetch(u, { cache: 'no-store' }).then((r) => r.json());
  const compose = (st) => get(`/api/layers/compose?s=${encodeURIComponent(JSON.stringify(st))}`);

  /* ---------------- the kitchen: runs along two walls (A along x, B along z), a corner at the origin ---------------- */
  const WALL_Y = 1450;                                    // a wall unit's bottom: the counter at 852 plus the backsplash
  const ROOMS = {
    kitchen: { label: 'Kitchen', size: [4200, 3600], runs: [
      { wall: 'corner', y: 0, units: [{ carcass: 'corner', W: 900 }] },
      { wall: 'corner', y: WALL_Y, units: [{ carcass: 'wall-corner', layout: 'L', W: 700 }] },
      { wall: 'A', y: 0, counter: true, units: [
        { carcass: 'base', layout: '[D/D/D]g', W: 600 }, { carcass: 'sink', layout: '(S|S)', W: 900 },
        { carcass: 'base', layout: '(S|S)', W: 800 }, { carcass: 'tall', layout: '(S|S)', W: 800, tall: true }] },
      { wall: 'A', y: WALL_Y, units: [
        { carcass: 'wall', layout: 'S', W: 300 }, { carcass: 'wall', layout: '(S|S)', W: 900, front: 'alu:clear' }, { carcass: 'wall', layout: 'T', H: 368, W: 800, y: WALL_Y + 352 }] },
      { wall: 'A', y: 100 + 2032, from: 900 + 600 + 900 + 800, units: [{ carcass: 'loft', on: 'wall', H: 400, D: 560, W: 800 }] },   // over the tall unit
      { wall: 'B', y: 0, counter: true, units: [
        { carcass: 'base-full', layout: 'P', W: 300 }, { carcass: 'hob', W: 900 }, { carcass: 'base', layout: 'S', W: 450 }] },
      { wall: 'B', y: WALL_Y, units: [
        { carcass: 'wall', layout: 'S', W: 600 }, { carcass: 'chimney', layout: '(S|S)', W: 900 }, { carcass: 'wall', layout: 'S', W: 450 }] },
    ] },
  };

  const S = { room: 'kitchen', carcasses: [], shades: [], units: [], sel: -1, inside: false };

  /* ---------------- three ---------------- */
  const view = $('#view');
  const renderer = new THREE.WebGLRenderer({ antialias: true });
  renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
  if ('outputEncoding' in renderer && THREE.sRGBEncoding) renderer.outputEncoding = THREE.sRGBEncoding;
  renderer.shadowMap.enabled = true;
  view.prepend(renderer.domElement);
  const scene = new THREE.Scene(); scene.background = new THREE.Color(0xf1eee8);
  const camera = new THREE.PerspectiveCamera(45, 1, 10, 60000);
  const controls = new THREE.OrbitControls(camera, renderer.domElement);
  controls.enableDamping = true;
  scene.add(new THREE.HemisphereLight(0xffffff, 0xcfc6b8, 0.6));
  const sun = new THREE.DirectionalLight(0xfff6ea, 0.55); sun.position.set(3000, 5000, 4500); sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048); Object.assign(sun.shadow.camera, { left: -4000, right: 6000, top: 6000, bottom: -2000, near: 100, far: 15000 });
  scene.add(sun);
  const roomGroup = new THREE.Group(); scene.add(roomGroup);
  const sel = new THREE.BoxHelper(undefined, 0x284180); sel.visible = false; scene.add(sel);

  const L3D = SCLayer3D.make({ onTexture: () => draw() });   // the unit's drawing, shared with the module playground (js/v3_layer3d.js)
  const { box, mat } = L3D;
  const drawUnit = (u) => L3D.drawUnit(u, S.inside);

  /* ---------------- laying the room: each run from the corner unit at its height, its units side by side ---------------- */
  const widthOf = (u) => u.r?.drawn?.W ?? u.st.W;
  function layout() {
    const at = {};
    for (const u of S.units) {
      const run = u.run, key = `${run.wall}:${run.y}`;
      const corner = run.wall !== 'corner' && run.from == null ? S.units.find((c) => c.run.wall === 'corner' && c.run.y === run.y && c.r) : null;
      const x = at[key] ?? (corner ? widthOf(corner) : run.from ?? 0); at[key] = x + widthOf(u);
      u.pos = { wall: run.wall, x, y: u.spec.y ?? run.y };
    }
  }
  function draw() {
    while (roomGroup.children.length) roomGroup.remove(roomGroup.children[0]);
    layout();
    const R = ROOMS[S.room], [rx, rz] = R.size;
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(rx, rz), mat('floor', { color: 0xece8e1, roughness: 0.55 }));
    floor.rotation.x = -Math.PI / 2; floor.position.set(rx / 2, 0, rz / 2); floor.receiveShadow = true; roomGroup.add(floor);
    const wallM = mat('wall', { color: 0xe3dccf, roughness: 0.95 });
    const wa = new THREE.Mesh(new THREE.PlaneGeometry(rx, 2800), wallM); wa.position.set(rx / 2, 1400, 0); wa.receiveShadow = true; roomGroup.add(wa);
    const wb = new THREE.Mesh(new THREE.PlaneGeometry(rz, 2800), wallM); wb.rotation.y = Math.PI / 2; wb.position.set(0, 1400, rz / 2); wb.receiveShadow = true; roomGroup.add(wb);
    S.units.forEach((u, i) => {
      if (!u.r?.drawn) return;
      const g = drawUnit(u);
      if (u.pos.wall === 'A') g.position.set(u.pos.x, u.pos.y, 0);
      else if (u.pos.wall === 'B') { g.rotation.y = Math.PI / 2; g.position.set(0, u.pos.y, u.pos.x + widthOf(u)); }
      else g.position.set(0, u.pos.y, 0);
      g.traverse((o) => { o.userData.idx = i; });
      roomGroup.add(g); u.group = g;
    });
    // the counter over each run of base units (tall units left out), 20 mm, 620 deep, from the corner unit
    for (const run of R.runs.filter((r) => r.counter)) {
      const us = S.units.filter((u) => u.run === run && !u.spec.tall && u.r?.drawn); if (!us.length) continue;
      const top = Math.max(...us.map((u) => (u.r.drawn.lift || 0) + u.r.drawn.H)), x1 = Math.max(...us.map((u) => u.pos.x + widthOf(u)));
      const g = new THREE.Group(); box(g, 0, top, 0, x1, top + 20, 620, mat('counter', { color: 0xd9d2c5, roughness: 0.35 }));
      if (run.wall === 'B') { g.rotation.y = Math.PI / 2; g.position.set(0, 0, x1); g.children[0].position.x = x1 / 2; }
      roomGroup.add(g);
    }
    showSel();
  }
  function showSel() { const u = S.units[S.sel]; if (u && u.group) { sel.setFromObject(u.group); sel.visible = true; } else sel.visible = false; }

  /* ---------------- the shades: SpaceCraft's finish library by front type (no white, no black by default) ---------------- */
  const FAMILY = { prelam: ['prelam', 'laminate'], laminate: ['laminate'], acrylic: ['acrylic', 'high-gloss'], membrane: ['membrane'], pu: ['pu'] };
  const familyOf = (id) => String(id ?? 'laminate').split(':')[0];
  const shadesFor = (id) => S.shades.filter((s) => (FAMILY[familyOf(id)] || []).includes(s.finish));
  const plain = (s) => { if (!s.hex) return true; const c = new THREE.Color(s.hex), l = (c.r + c.g + c.b) / 3; return l > 0.18 && l < 0.86; };
  function defaultShade(id, i) { const ok = shadesFor(id).filter(plain); return ok.length ? ok[(i * 7 + 3) % ok.length] : null; }
  function nearestShade(id, was) {
    if (!was?.hex) return null; const c0 = new THREE.Color(was.hex); let best = null, bd = Infinity;
    for (const s of shadesFor(id)) { if (!s.hex) continue; const c = new THREE.Color(s.hex), d = (c.r - c0.r) ** 2 + (c.g - c0.g) ** 2 + (c.b - c0.b) ** 2; if (d < bd) { bd = d; best = s; } }
    return best;
  }

  /* ---------------- the room's units, each its layers ---------------- */
  async function openRoom(k) {
    S.room = k; S.sel = -1;
    const R = ROOMS[k]; S.units = [];
    const roomShade = defaultShade('laminate', 0);              // one shade over the room (one colour story)
    for (const run of R.runs) for (const spec of run.units) {
      const { tall, y, ...st } = spec;
      S.units.push({ run, spec, st: { front: 'laminate', ...st }, shade: roomShade, glassShade: null, r: null });
    }
    $('#status').textContent = 'Putting the units together, layer by layer…';
    await Promise.all(S.units.map(async (u) => { u.r = await compose(u.st); u.st = { ...u.r.state, W: u.r.state.W }; }));
    const refused = S.units.filter((u) => !u.r.ok).length;
    $('#status').textContent = `${S.units.length} units, each built from its layers by SpaceCraft${refused ? `, ${refused} with a layer refused` : ''}`;
    const [rx, rz] = R.size;
    camera.position.set(rx * 1.35, 2700, rz * 1.75); controls.target.set(rx * 0.3, 900, rz * 0.25); controls.update();
    draw(); panel();
  }

  /* ---------------- the panel: the selected unit's layers, in order ---------------- */
  function chips(layer, key, L) {
    return `<div class="chips">${L.options.map((o) => `<button type="button" data-k="${ESC(key)}" data-v="${ESC(JSON.stringify(o.value))}" aria-pressed="${JSON.stringify(o.value) === JSON.stringify(L.value)}" ${o.ok === false ? `disabled title="${ESC((o.why || []).join('; '))}"` : ''}>${ESC(o.label)}</button>`).join('')}</div>`;
  }
  function panel() {
    const side = $('#side'), u = S.units[S.sel];
    if (!u) {
      side.innerHTML = `<h2>${ESC(ROOMS[S.room].label)}: the layer lab</h2><div class="meta">Every unit is built up from its layers: carcass, facade, accessories, material, front type and finish. Select one in the room or the list.</div>
        <ul class="list">${S.units.map((x, i) => `<li data-i="${i}"><span>${ESC(x.r?.label ?? x.st.carcass)}</span><span class="empty">${Math.round(widthOf(x))} mm${x.r?.ok === false ? ' · refused' : ''}</span></li>`).join('')}</ul>
        <h3>See inside</h3><div class="chips"><button type="button" data-inside="1" aria-pressed="${S.inside}">Fronts off</button></div>
        <p class="note">No ready modules: SpaceCraft puts each unit together each time with SKU Creator V3's builder and checks. Nothing here is priced yet (a later loop). A unit marked "not live yet" is built by a loop that waits for PD's review.</p>`;
      return;
    }
    const r = u.r, Ly = r.layers, st = r.state;
    const sec = (n, title, body) => (body ? `<section class="layer"><h3><span class="n">${n}</span>${title}</h3>${body}</section>` : '');
    const keys = (layer, list) => list.filter((k) => Ly[layer][k]).map((k) => `<div class="sub">${ESC(Ly[layer][k].label)}</div>${chips(layer, k, Ly[layer][k])}${Ly[layer][k].changed ? `<div class="why">${ESC(Ly[layer][k].changed)}</div>` : ''}`).join('');
    const groups = [['Kitchen base', (c) => c.cls === 'base'], ['Kitchen wall', (c) => c.cls === 'wall'], ['Tall', (c) => c.cls === 'tall'], ['Loft', (c) => c.cls === 'loft']];
    const carcassChips = groups.map(([g, f]) => `<div class="sub">${g}</div><div class="chips">${S.carcasses.filter(f).map((c) => `<button type="button" data-carcass="${ESC(c.id)}" aria-pressed="${c.id === st.carcass}" title="${ESC(c.about)}">${ESC(c.label)}</button>`).join('')}</div>`).join('');
    // a base box's height: one control over its range on its step (PD, 11 Dec 2026), not a chip per height
    const Hl = Ly.carcass.H, ranged = Hl?.range;
    const height = ranged ? `<div class="sub">Height</div><div class="row"><button type="button" class="step" data-h="${st.H - Hl.step}" ${st.H <= Hl.range[0] ? 'disabled' : ''} aria-label="Lower">&minus;</button><input type="range" id="h" min="${Hl.range[0]}" max="${Hl.range[1]}" step="${Hl.step}" value="${st.H}"><button type="button" class="step" data-h="${st.H + Hl.step}" ${st.H >= Hl.range[1] ? 'disabled' : ''} aria-label="Higher">+</button><span class="num" id="hv">${st.H} mm</span></div><div class="note">The box ${Hl.range[0]} to ${Hl.range[1]} mm in ${Hl.step} mm steps, ${Hl.standard} the standard; on 100 or 150 mm legs.${st.H === Hl.standard ? '' : ` <button type="button" class="link" data-h="${Hl.standard}">Back to ${Hl.standard}</button>`}</div>${Hl.changed ? `<div class="why">${ESC(Hl.changed)}</div>` : ''}` : '';
    // the boards: each with last year's homes on this kind of unit (HomeLane / DesignCafe), the default marked
    const N = (n) => Number(n || 0).toLocaleString('en-IN');
    const mat = ['board', 'back'].filter((k) => Ly.material?.[k]).map((k) => { const M = Ly.material[k]; return `<div class="sub">${ESC(M.label)}</div><div class="chips">${M.options.map((o) => `<button type="button" data-k="${k}" data-v="${ESC(JSON.stringify(o.value))}" aria-pressed="${o.value === M.value}" ${o.ok === false ? `disabled title="${ESC((o.why || []).join('; '))}"` : `title="${ESC(o.about)}${o.homes ? ` · last year: ${N(o.homes.HL)} HomeLane and ${N(o.homes.DC)} DesignCafe homes${o.homes.prelam && (o.homes.prelam.HL || o.homes.prelam.DC) ? ' (with prelam of this grade)' : ''}` : ''}"`}>${ESC(o.label)}<span class="cnt">${o.homes ? N(o.homes.HL + o.homes.DC) : '0'}</span></button>`).join('')}</div><div class="note">Default: ${ESC(M.options.find((o) => o.value === M.default.value)?.label ?? M.default.value)}${M.default.src === 'pd' ? ` (${ESC(M.default.note)})` : M.default.src === 'use' ? ', the most used on this kind of unit last year, until decided' : `, ${ESC(M.default.note)}`}. The count is homes last year.</div>${M.changed ? `<div class="why">${ESC(M.changed)}</div>` : ''}`; }).join('');
    const W = Ly.carcass.W;
    const width = W?.range ? `<div class="sub">Width</div><div class="row"><input type="range" id="w" min="${W.range[0]}" max="${W.range[1]}" step="1" value="${Math.min(W.range[1], Math.max(W.range[0], st.W))}"><span class="num" id="wv">${st.W} mm</span></div><div class="note">Made ${W.range[0]} to ${W.range[1]} mm, to the millimetre.</div>` : '';
    const fit = Ly.accessories.fitout ? `<div class="sub">${ESC(Ly.accessories.fitout.label)}</div>${Ly.accessories.fitout.drawers.map((d) => `<div class="row drawer"><span>Drawer ${d.i + 1}</span><select data-fit="${d.i}"><option value="">Nothing</option>${d.options.map((o) => `<option value="${ESC(o)}" ${d.value === o ? 'selected' : ''}>${ESC(o.replace('basket:', 'basket, ').replace('cupsaucer', 'cups and saucers'))}</option>`).join('')}</select></div>`).join('')}` : '';
    const frontChips = `<div class="chips">${r.fronts.map((f) => `<button type="button" data-front="${ESC(f.id)}" aria-pressed="${f.id === st.front}" ${f.ok ? '' : `disabled title="${ESC(f.why.join('; '))}"`}>${ESC(f.label.replace('Glass in an aluminium frame, ', 'Glass in a frame: '))}</button>`).join('')}</div>`;
    const glass = r.glass?.shades?.length ? `<div class="sub">Glass tint</div><div class="chips">${r.glass.shades.map((g) => `<button type="button" data-glass="${ESC(g)}" aria-pressed="${u.glassShade === g}">${ESC(g)}</button>`).join('')}</div>` : '';
    const shades = shadesFor(st.front);
    const finish = r.look?.kind === 'frame' ? `<div class="note">The frame is silver aluminium${r.glass?.shades ? '; the tint is the choice above' : ''}.</div>${glass}`
      : st.front === 'mirror' ? '<div class="note">A mirror front: no shade.</div>'
        : shades.length ? `<div class="sw">${shades.map((s) => `<button type="button" data-shade="${ESC(s.code)}" aria-pressed="${u.shade?.code === s.code}" title="${ESC(s.name)} · ${ESC(s.surface || s.finish_name)}" style="${s.tex ? `background-image:url('${ESC(s.tex)}')` : `background:${ESC(s.hex)}`}"></button>`).join('')}</div><div class="note">${ESC(u.shade ? `${u.shade.name}, ${u.shade.surface || u.shade.finish_name}` : '')}</div>` : '<div class="note">No shades in the library for this front type yet.</div>';
    const musts = r.checks.filter((c) => c.severity === 'must'), failed = musts.filter((c) => !c.ok);
    side.innerHTML = `<h2>${ESC(r.label)}</h2>
      <div class="meta">${ESC(r.loop)} · <span class="pill ${r.live ? 'live' : 'not'}">${r.live ? 'live' : 'not live yet'}</span> · ${Math.round(r.size.W)} × ${Math.round(r.size.H)} × ${Math.round(r.size.D)} mm</div>
      ${r.ok ? '' : `<div class="why">${ESC(r.why.join('; '))}</div>`}
      ${sec(1, 'Carcass', carcassChips + keys('carcass', ['box', 'on', ...(ranged ? [] : ['H']), 'D', 'top']) + height + width)}
      ${sec(2, 'Facade', keys('facade', ['layout', 'opening', 'hand', 'door']))}
      ${sec(3, 'Accessories', keys('accessories', ['shelves', 'partition', 'fitting', 'baskets', 'maker']) + fit)}
      ${sec(4, 'Material', mat)}
      ${sec(5, 'Front type', frontChips)}
      ${sec(6, 'Finish', finish)}
      <div class="note">V3's checks: ${musts.length - failed.length} of ${musts.length} musts hold${failed.length ? ` (${ESC(failed.map((c) => c.what || c.id).join('; '))})` : ''}. Point at a struck-out choice to see why. Not priced yet.</div>
      <div class="chips" style="margin-top:10px"><button type="button" data-inside="1" aria-pressed="${S.inside}">Fronts off</button><button type="button" data-close="1">Done</button></div>`;
  }

  async function recompose(u, st) {
    const prevFront = u.st.front;
    const r = await compose(st);
    u.r = r; u.st = { ...r.state };
    if (familyOf(u.st.front) !== familyOf(prevFront) && !shadesFor(u.st.front).some((s) => s.code === u.shade?.code)) u.shade = nearestShade(u.st.front, u.shade) ?? defaultShade(u.st.front, S.sel) ?? u.shade;
    if (!r.glass) u.glassShade = null;
    draw(); panel();
  }
  async function select(i) { S.sel = i; showSel(); panel(); }

  $('#side').addEventListener('click', (e) => {
    const b = e.target.closest('button, li'); if (!b || b.disabled) return;
    const u = S.units[S.sel];
    if (b.dataset.i != null) return select(Number(b.dataset.i));
    if (b.dataset.inside) { S.inside = !S.inside; draw(); return panel(); }
    if (b.dataset.close) { S.sel = -1; showSel(); return panel(); }
    if (!u) return;
    // a new carcass starts its layers again (its width kept where it is made); any other pick keeps every other layer
    if (b.dataset.carcass) return recompose(u, { carcass: b.dataset.carcass, W: u.st.W, front: u.st.front });
    if (b.dataset.k) return recompose(u, { ...u.st, [b.dataset.k]: JSON.parse(b.dataset.v), last: b.dataset.k, ...(b.dataset.k === 'layout' ? { fitout: null } : {}) });
    if (b.dataset.h) return recompose(u, { ...u.st, H: Number(b.dataset.h), last: 'H' });
    if (b.dataset.front) return recompose(u, { ...u.st, front: b.dataset.front });
    if (b.dataset.glass) { u.glassShade = b.dataset.glass; draw(); return panel(); }
    if (b.dataset.shade) { u.shade = S.shades.find((s) => s.code === b.dataset.shade); draw(); return panel(); }
  });
  $('#side').addEventListener('change', (e) => {
    const s = e.target.closest('select[data-fit]'); const u = S.units[S.sel]; if (!s || !u) return;
    const n = u.r.layers.accessories.fitout.drawers.length, fit = Array.from({ length: n }, (_, i) => (Array.isArray(u.st.fitout) ? u.st.fitout[i] : null) ?? null);
    fit[Number(s.dataset.fit)] = s.value || null;
    recompose(u, { ...u.st, fitout: fit });
  });
  let wt = null;
  $('#side').addEventListener('input', (e) => {
    if (e.target.id === 'h') {
      const v = Number(e.target.value); $('#hv').textContent = `${v} mm`;
      clearTimeout(wt); wt = setTimeout(() => { const u = S.units[S.sel]; if (u) recompose(u, { ...u.st, H: v, last: 'H' }); }, 150);
      return;
    }
    if (e.target.id !== 'w') return;
    const v = Number(e.target.value); $('#wv').textContent = `${v} mm`;
    clearTimeout(wt); wt = setTimeout(() => { const u = S.units[S.sel]; if (u) recompose(u, { ...u.st, W: v }); }, 120);
  });

  // picking a unit in the room
  const ray = new THREE.Raycaster(), ptr = new THREE.Vector2(); let down = null;
  renderer.domElement.addEventListener('pointerdown', (e) => { down = [e.clientX, e.clientY]; });
  renderer.domElement.addEventListener('pointerup', (e) => {
    if (!down || Math.hypot(e.clientX - down[0], e.clientY - down[1]) > 4) return;
    const rc = renderer.domElement.getBoundingClientRect();
    ptr.set(((e.clientX - rc.left) / rc.width) * 2 - 1, -((e.clientY - rc.top) / rc.height) * 2 + 1);
    ray.setFromCamera(ptr, camera);
    const hit = ray.intersectObjects(roomGroup.children, true).find((h) => h.object.userData.idx != null);
    select(hit ? hit.object.userData.idx : -1);
  });

  function size() { const w = view.clientWidth, h = view.clientHeight; renderer.setSize(w, h); camera.aspect = w / h; camera.updateProjectionMatrix(); }
  window.addEventListener('resize', size);
  (function tick() { controls.update(); renderer.render(scene, camera); requestAnimationFrame(tick); })();

  window.SCLayerLab = { state: S, select, openRoom, recompose };
  (async () => {
    size();
    $('#rooms').innerHTML = Object.entries(ROOMS).map(([k, r]) => `<button type="button" data-room="${k}" aria-pressed="true">${ESC(r.label)}</button>`).join('')
      + '<button type="button" disabled title="Next: the hinged and sliding wardrobes as layers (carcass, the exterior facade up to the loft or the box, internals, front type, finish)">Wardrobes (next)</button>';
    $('#status').textContent = 'Reading the carcasses…';
    const [cs, sh] = await Promise.all([get('/api/layers/carcasses'), get('/api/layers/shades')]);
    S.carcasses = cs.carcasses || []; S.shades = sh.shades || [];
    openRoom('kitchen');
  })();
})();
