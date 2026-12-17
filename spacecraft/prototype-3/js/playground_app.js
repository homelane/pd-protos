/* ===================== js/playground_app.js: the module playground =====================
   PD, 13 Dec 2026: "we can use the left-side panel very well to bring a unit forward into the canvas. It should be like the
   front view, top view, or a side top. Do a 3-4 view. On the right-hand side, we should have all the controls in the order
   in which things get decided, starting with material, then style or design of the facade. One side of the canvas should
   just show the drill patterns coming up. All the variations should just come here. For example, if it just has shutters,
   then we also need to consider internals ... an application that helps somebody visualise and see what the possibilities
   of the module are."
   - Left: every carcass SpaceCraft builds from layers (base, wall, tall, loft), the same for each, so a wall unit gets every
     control a base unit gets.
   - Middle: the unit from the front, the top and the right side (true to scale, no perspective) and in three quarters
     (drag to turn), against a wall on the floor; Fronts off shows the inside.
   - Beside it: the drilling as V3's builder placed it for these choices: both side panels' holes, groove and notches, and
     every other part's holes, redrawn on every change.
   - Right: the choices in the order they get decided: the box's size, then 1 material, 2 facade, 3 front and shade,
     4 internals and accessories. What these choices can't be is struck out; pressing it says why.
   Every unit is put together each time by SpaceCraft's layer engine (/api/layers/compose, engine/layers.mjs) with SKU
   Creator V3's builder and checks, and drawn with the layer lab's drawing (js/v3_layer3d.js). Nothing is saved or priced. */
(function () {
  const $ = (s) => document.querySelector(s);
  const ESC = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
  const get = (u) => fetch(u, { cache: 'no-store' }).then((r) => r.json());
  // a wardrobe (st.kind: hinged or sliding) is a run, put together by engine/wardrobe-layers.mjs; every other unit one box
  const isWard = (st) => !!st?.kind;
  const compose = (st) => get(`/api/layers/${isWard(st) ? 'wardrobe' : 'compose'}?s=${encodeURIComponent(JSON.stringify(st))}`);
  const N = (n) => Math.round(Number(n || 0)).toLocaleString('en-IN');

  const S = { carcasses: [], wardrobes: [], shades: [], u: null, inside: false, why: {}, dix: 0 };
  const params = new URLSearchParams(location.search);

  /* ---------------- the scene: the unit against a wall, on the floor ---------------- */
  const scene = new THREE.Scene(); scene.background = new THREE.Color(0xf1eee8);
  scene.add(new THREE.HemisphereLight(0xffffff, 0xcfc6b8, 0.75));
  const sun = new THREE.DirectionalLight(0xfff6ea, 0.55); sun.position.set(2500, 4000, 5000); scene.add(sun);
  const fill = new THREE.DirectionalLight(0xffffff, 0.25); fill.position.set(-3000, 1500, 2000); scene.add(fill);
  const L3D = SCLayer3D.make({ onTexture: () => draw() });
  const ctx = new THREE.Group(); scene.add(ctx);
  const EDGE = new THREE.LineBasicMaterial({ color: 0x7d776c, transparent: true, opacity: 0.7 });
  const unitG = new THREE.Group(); scene.add(unitG);
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(6000, 3000), L3D.mat('pg-floor', { color: 0xd6cfc2, roughness: 0.6 }));
  floor.rotation.x = -Math.PI / 2; floor.position.set(0, -0.5, 1200); ctx.add(floor);
  const wall = new THREE.Mesh(new THREE.PlaneGeometry(6000, 3200), L3D.mat('pg-wall', { color: 0xeae5dc, roughness: 0.95 }));
  wall.position.set(0, 1600, -2); ctx.add(wall);

  /* ---------------- four views, each its own canvas ---------------- */
  const VIEWS = {};
  for (const el of document.querySelectorAll('.v')) {
    const k = el.dataset.view, r = new THREE.WebGLRenderer({ antialias: true });
    r.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
    if ('outputEncoding' in r && THREE.sRGBEncoding) r.outputEncoding = THREE.sRGBEncoding;
    el.prepend(r.domElement);
    const cam = k === 'iso' ? new THREE.PerspectiveCamera(35, 1, 10, 60000) : new THREE.OrthographicCamera(-1, 1, 1, -1, 1, 60000);
    const v = { k, el, r, cam };
    if (k === 'iso') { v.controls = new THREE.OrbitControls(cam, r.domElement); v.controls.enableDamping = true; }
    VIEWS[k] = v;
  }
  let framed = null;   // the unit's box as last framed, so turning the 3/4 view isn't undone by a change of shade
  function frame(force) {
    const b = new THREE.Box3().setFromObject(unitG); if (b.isEmpty()) return;
    const c = b.getCenter(new THREE.Vector3()), s = b.getSize(new THREE.Vector3());
    const key = [s.x, s.y, s.z, c.y].map((x) => Math.round(x)).join(',');
    const same = framed === key; framed = key;
    for (const v of Object.values(VIEWS)) {
      const w = v.el.clientWidth || 1, h = v.el.clientHeight || 1, a = w / h;
      if (v.k === 'iso') {
        v.cam.aspect = a; v.cam.updateProjectionMatrix();
        if (!same || force) {
          const R = Math.max(s.x, s.y, s.z) * 1.9 + 600;
          v.cam.position.set(c.x + R * 0.62, c.y + R * 0.38, c.z + R * 0.78); v.controls.target.copy(c); v.controls.update();
        }
        continue;
      }
      // each true-to-scale view: what it shows across and up, with a margin, at the canvas's shape
      const [across, up] = v.k === 'front' ? [s.x, s.y] : v.k === 'top' ? [s.x, s.z] : [s.z, s.y];
      const m = 1.25; let hw = (across * m) / 2, hh = (up * m) / 2;
      if (hw / hh > a) hh = hw / a; else hw = hh * a;
      Object.assign(v.cam, { left: -hw, right: hw, top: hh, bottom: -hh });
      v.cam.up.set(0, 1, 0);
      if (v.k === 'front') v.cam.position.set(c.x, c.y, c.z + 10000);
      else if (v.k === 'top') { v.cam.position.set(c.x, c.y + 10000, c.z); v.cam.up.set(0, 0, -1); }
      else v.cam.position.set(c.x + 10000, c.y, c.z);
      v.cam.lookAt(c); v.cam.updateProjectionMatrix();
    }
  }
  function sizeViews() { for (const v of Object.values(VIEWS)) v.r.setSize(v.el.clientWidth || 1, v.el.clientHeight || 1, false); frame(true); }
  new ResizeObserver(sizeViews).observe($('#views'));
  (function tick() { for (const v of Object.values(VIEWS)) { if (v.controls) v.controls.update(); v.r.render(scene, v.cam); } requestAnimationFrame(tick); })();

  function draw() {
    while (unitG.children.length) unitG.remove(unitG.children[0]);
    const u = S.u, ward = u?.r?.kind === 'wardrobe'; if (!u?.r?.drawn && !ward) return;
    const g = ward ? L3D.drawWardrobe(u, S.inside) : L3D.drawUnit(u, S.inside);
    g.position.x = -((ward ? 0 : u.r.drawn.W) || u.r.size.W) / 2;   // the unit centred on the wall
    // every board's edges drawn, so the true-to-scale views read like a drawing (a board seen end on is a line)
    const meshes = []; g.traverse((o) => { if (o.isMesh && !o.material?.transparent) meshes.push(o); });
    for (const m of meshes) m.add(new THREE.LineSegments(new THREE.EdgesGeometry(m.geometry, 30), EDGE));
    unitG.add(g);
    frame(false);
    const Z = u.r.size, dims = { front: `${N(Z.W)} wide × ${N(Z.H)} high`, top: `${N(Z.W)} wide × ${N(Z.D)} deep`, side: `${N(Z.D)} deep × ${N(Z.H)} high`, iso: Z.lift ? `${N(Z.lift)} mm off the floor` : '' };
    for (const v of Object.values(VIEWS)) v.el.querySelector('.dim').textContent = dims[v.k] ? `${dims[v.k]}${v.k === 'iso' ? '' : ' mm'}` : '';
  }

  /* ---------------- the shades: SpaceCraft's finish library by front type (no white, no black by default) ---------------- */
  const FAMILY = { prelam: ['prelam', 'laminate'], laminate: ['laminate'], acrylic: ['acrylic', 'high-gloss'], membrane: ['membrane'], pu: ['pu'] };
  const familyOf = (id) => String(id ?? 'laminate').split(':')[0];
  // the shades of the unit's finish and surface, as the server matched them (r.shadeCodes, V3's src/rules/surfaces.mjs);
  // the old family map only until the server sends them
  const shadesFor = (id) => {
    const codes = S.u?.r?.shadeCodes;
    if (Array.isArray(codes) && S.u?.r?.state?.front === id) { const set = new Set(codes); return S.shades.filter((s) => set.has(s.code)); }
    return S.shades.filter((s) => (FAMILY[familyOf(id)] || []).includes(s.finish));
  };
  const plain = (s) => { if (!s.hex) return true; const c = new THREE.Color(s.hex), l = (c.r + c.g + c.b) / 3; return l > 0.18 && l < 0.86; };
  const defaultShade = (id) => { const ok = shadesFor(id).filter(plain); return ok.length ? ok[Math.min(3, ok.length - 1)] : null; };
  function nearestShade(id, was) {
    if (!was?.hex) return null; const c0 = new THREE.Color(was.hex); let best = null, bd = Infinity;
    for (const s of shadesFor(id)) { if (!s.hex) continue; const c = new THREE.Color(s.hex), d = (c.r - c0.r) ** 2 + (c.g - c0.g) ** 2 + (c.b - c0.b) ** 2; if (d < bd) { bd = d; best = s; } }
    return best;
  }

  /* ---------------- left: the units ---------------- */
  const GROUPS = [['Kitchen base', (c) => c.cls === 'base'], ['Kitchen wall', (c) => c.cls === 'wall'], ['Tall', (c) => c.cls === 'tall'], ['Loft', (c) => c.cls === 'loft']];
  function units() {
    const cur = S.u?.st?.carcass;
    $('#units').innerHTML = GROUPS.map(([g, f]) => `<h3>${g}</h3>${S.carcasses.filter(f).map((c) => `<button type="button" data-carcass="${ESC(c.id)}" aria-pressed="${c.id === cur}" ${c.ok === false ? `title="${ESC(c.why.join('; '))}"` : ''}>${ESC(c.label)}<small>${ESC(c.about)}${c.ok === false ? ' · switched off' : ''}</small></button>`).join('')}`).join('')
      + `<h3>Wardrobes</h3>${S.wardrobes.map((w) => `<button type="button" data-ward="${ESC(w.kind)}" aria-pressed="${w.id === cur}" ${w.ok === false ? `title="${ESC(w.why.join('; '))}"` : ''}>${ESC(w.label)}<small>${ESC(w.about)}${w.ok === false ? ' · switched off' : ''}</small></button>`).join('')}`;
  }

  /* ---------------- beside the views: the drilling ---------------- */
  const PURPOSE_COL = ['#284180', '#3777B6', '#F18E48', '#FFC766', '#8CC0E5', '#E71C24', '#646363', '#9a7b4f', '#5b8f6b'];
  function drill() {
    const r = S.u?.r, el = $('#drill'), many = r?.drills?.length ? r.drills : null;
    if (many && S.dix >= many.length) S.dix = 0;
    const D = many ? many[S.dix] : r?.drill;
    const tabs = many ? `<div class="chips dtabs">${many.map((d, i) => `<button type="button" data-dix="${i}" aria-pressed="${i === S.dix}">${ESC(d.label)}</button>`).join('')}</div>` : '';
    if (!D?.side) { el.innerHTML = `<h3>Drilling</h3>${tabs}<p class="note">No drilling for this unit.</p>`; return; }
    const purposes = [...new Set(['L', 'R'].flatMap((s) => (D.side[s]?.holes ?? []).map((h) => h.purpose)))];
    const col = (p) => PURPOSE_COL[purposes.indexOf(p) % PURPOSE_COL.length];
    const panel = (s) => {
      const P = D.side[s]; if (!P) return '';
      const vs = [0, D.H, ...P.holes.map((h) => h.v), ...P.notches.flatMap((n) => [n.v0, n.v1])].filter((x) => typeof x === 'number');
      const v0 = Math.min(...vs), v1 = Math.max(...vs), Hh = v1 - v0, Dd = D.D, pad = 14;
      const y = (v) => pad + (v1 - v); // up the panel is up the page
      const g = P.groove && !P.groove.none ? `<rect x="${pad + P.groove.u0}" y="${pad}" width="${Math.max(2, P.groove.u1 - P.groove.u0)}" height="${Hh}" fill="#d9d2c5"/>` : '';
      const notches = P.notches.map((n) => `<rect x="${pad}" y="${y(n.v1)}" width="${n.depth}" height="${Math.max(2, n.v1 - n.v0)}" fill="#cfd8e6"/>`).join('');
      const holes = P.holes.map((h) => `<circle cx="${pad + h.u}" cy="${y(h.v)}" r="${Math.max(9, h.dia / 2)}" fill="${col(h.purpose)}"><title>${ESC(h.purpose)}: ${h.dia} mm, ${h.depth} deep, ${h.u} from the front, ${h.v} up</title></circle>`).join('');
      return `<figure><svg viewBox="0 0 ${Dd + 2 * pad} ${Hh + 2 * pad}" role="img" aria-label="${s === 'L' ? 'Left' : 'Right'} side panel drilling">
        <rect x="${pad}" y="${pad}" width="${Dd}" height="${Hh}" fill="#f6f2ea" stroke="#9a9488" stroke-width="3"/>${g}${notches}${holes}
        <line x1="${pad}" y1="${pad}" x2="${pad}" y2="${pad + Hh}" stroke="#284180" stroke-width="8"/></svg>
        <figcaption>${s === 'L' ? 'Left' : 'Right'} side, inside face · ${P.holes.length} holes</figcaption></figure>`;
    };
    const count = {}; for (const s of ['L', 'R']) for (const h of D.side[s]?.holes ?? []) { const k = h.purpose; (count[k] ||= { n: 0, dia: new Set() }).n++; count[k].dia.add(h.dia); }
    const legend = purposes.map((p) => `<li><i style="background:${col(p)}"></i>${ESC(p)} <span class="n">${count[p].n} × ⌀${[...count[p].dia].join(', ')}</span></li>`).join('');
    // every other part's holes, by part and purpose
    const byPart = {}; for (const h of D.holes) { const k = h.part ?? 'other'; (byPart[k] ||= {}); (byPart[k][h.purpose] ||= 0); byPart[k][h.purpose]++; }
    const names = Object.fromEntries((D.parts || []).map((p) => [p.id, p.name]));
    const rows = Object.entries(byPart).map(([p, m]) => `<tr><td>${ESC(names[p] ?? p)}</td><td>${Object.entries(m).map(([k, n]) => `${n} ${ESC(k)}`).join(', ')}</td></tr>`).join('');
    const sym = D.side.L?.symmetric && D.side.R?.symmetric ? ' Each side reads the same turned top to bottom, so one board serves both.' : '';
    el.innerHTML = `<h3>Drilling, for these choices</h3>${tabs}${many ? `<p class="note">${ESC(D.label)}: ${N(D.W)} × ${N(D.H)} × ${N(D.D)} mm, with its internals drilled where each piece lands.</p>` : ''}
      <div class="sides">${panel('L')}${panel('R')}</div>
      <div class="note">The front edge is the blue line. ${D.drilling === 'specific' ? 'Drilled where each fitting lands, not line bored.' : ''}${sym}</div>
      <ul class="legend">${legend}</ul>
      <h3>The other parts</h3>
      ${rows ? `<table class="parts">${rows}</table>` : '<p class="note">No other holes.</p>'}
      <h3>Parts</h3><p class="note">${(D.parts || []).length} parts besides the fronts: ${ESC((D.parts || []).map((p) => p.name).join(', '))}.</p>
      <p class="note">Typical positions from V3's rules, not a CID or a machine file.</p>`;
  }

  /* ---------------- right: the choices, in the order they get decided ---------------- */
  // an option these choices can't take is struck out; pressing it says why, under its group
  const chip = (k, o, on, attrs = '') => `<button type="button" ${o.ok === false ? `class="no" data-no="${ESC(k)}" data-why="${ESC((o.why || ['not made with these choices']).join('; '))}" data-label="${ESC(o.label)}"` : `data-k="${ESC(k)}" data-v="${ESC(JSON.stringify(o.value))}"`} aria-pressed="${on}" ${attrs}>${ESC(o.label)}${o.cnt ?? ''}</button>`;
  const whyLine = (k) => (S.why[k] ? `<div class="why">${ESC(S.why[k])}</div>` : '');
  const group = (layer, k) => {
    const L = S.u.r.layers[layer]?.[k]; if (!L?.options) return '';
    return `<div class="sub">${ESC(L.label)}</div><div class="chips">${L.options.map((o) => chip(k, o, JSON.stringify(o.value) === JSON.stringify(L.value))).join('')}</div>${L.changed ? `<div class="why">${ESC(L.changed)}</div>` : ''}${whyLine(k)}`;
  };
  const sec = (n, title, body, empty) => `<section class="layer"><h3>${n ? `<span class="n">${n}</span>` : ''}${title}</h3>${body || `<p class="note">${empty}</p>`}</section>`;

  function matHtml(Ly) {
    return ['board', 'back'].filter((k) => Ly.material?.[k]).map((k) => {
      const M = Ly.material[k];
      const opts = M.options.map((o) => ({ ...o, cnt: `<span class="cnt">${o.homes ? N(o.homes.HL + o.homes.DC) : '0'}</span>` }));
      const def = M.options.find((o) => o.value === M.default.value)?.label ?? M.default.value;
      return `<div class="sub">${ESC(M.label)}</div><div class="chips">${opts.map((o) => chip(k, o, o.value === M.value, o.ok === false ? '' : `title="${ESC(o.about ?? '')}"`)).join('')}</div><div class="note">Default ${ESC(def)}${M.default.src === 'pd' ? ` (${ESC(M.default.note)})` : M.default.src === 'use' ? ', the most used on this kind of unit last year, until decided' : M.default.src === 'none' ? `: ${ESC(M.default.note)}` : ''}. The count is homes last year.</div>${M.changed ? `<div class="why">${ESC(M.changed)}</div>` : ''}${whyLine(k)}`;
    }).join('');
  }
  function frontHtml(u, r, st) {
    const frontChips = `<div class="sub">Front type</div><div class="chips">${r.fronts.map((f) => chip('front', { value: f.id, label: f.label.replace('Glass in an aluminium frame, ', 'Glass in a frame: '), ok: f.ok, why: f.why }, f.id === st.front)).join('')}</div>${whyLine('front')}`
      + finishHtml(r);
    const shades = shadesFor(st.front);
    const glass = r.glass?.shades?.length ? `<div class="sub">Glass tint</div><div class="chips">${r.glass.shades.map((g) => `<button type="button" data-glass="${ESC(g)}" aria-pressed="${u.glassShade === g}">${ESC(g)}</button>`).join('')}</div>` : '';
    const shade = r.look?.kind === 'frame' ? `<div class="note">The frame is silver aluminium.</div>${glass}`
      : st.front === 'mirror' ? '<div class="note">A mirror front: no shade.</div>'
        : shades.length ? `<div class="sub">Shade</div><div class="sw">${shades.map((s) => `<button type="button" data-shade="${ESC(s.code)}" aria-pressed="${u.shade?.code === s.code}" title="${ESC(s.name)} · ${ESC(s.surface || s.finish_name)}" style="${s.tex ? `background-image:url('${ESC(s.tex)}')` : `background:${ESC(s.hex)}`}"></button>`).join('')}</div><div class="note">${ESC(u.shade ? `${u.shade.name}, ${u.shade.surface || u.shade.finish_name}` : '')}</div>` : '<div class="note">No shades in the library for this front type yet.</div>';
    // what the front is bought as, for the picked colour: prelam two lines (the sheet and its edge band), postlam three
    // (board, finish, band); sent by the server once V3's surface layer is released
    const L = r.lines?.lines;
    const lines = Array.isArray(L) && L.length ? `<div class="sub">Bought as${r.lines.unified ? ' (one SKU, board and finish together)' : ''}</div><ul class="held">${L.map((l) => `<li>${ESC(l.label ?? l.role ?? '')}${l.name ? `: ${ESC(l.name)}` : ''}${l.sku || l.code ? ` <span class="cnt">${ESC(l.sku ?? l.code)}</span>` : ''}</li>`).join('')}</ul>` : '';
    return frontChips + shade + lines;
  }
  // the finish (the library's family: prelam, laminate, high-gloss, thermo laminate, metallic ...) and its surface (matt,
  // suede, textured, soft-touch, high gloss, metallic), after the front type and before the shade (V3's surface layer)
  function finishHtml(r) {
    const F = r.layers?.finish; if (!F) return '';
    const fam = F.family ? `<div class="sub">${ESC(F.family.label)}</div><div class="chips">${F.family.options.map((o) => chip('family', o, o.value === F.family.value, o.about ? `title="${ESC(o.about)}"` : '')).join('')}</div>${whyLine('family')}` : '';
    const sur = F.surface ? `<div class="sub">${ESC(F.surface.label)}</div><div class="chips">${F.surface.options.map((o) => chip('surface', { ...o, label: o.label }, o.value === F.surface.value, o.care ? `title="${ESC(o.care)}"` : '')).join('')}</div>${whyLine('surface')}` : '';
    const now = r.surface ? `<div class="note">${ESC(r.surface.label)}${r.surface.sheen ? `, ${ESC(r.surface.sheen)}` : ''}.${r.surface.care ? ` ${ESC(r.surface.care)}` : ''}</div>${r.surface.refused ? `<div class="why">${ESC(r.surface.refused)}</div>` : ''}` : '';
    return fam + sur + now;
  }
  // a wardrobe's own chip: what it sets is in its attributes; refused ones say why under their key
  const wchip = (attrs, o, on, noKey) => (o.ok === false
    ? `<button type="button" class="no" data-no="${ESC(noKey)}" data-why="${ESC((o.why || ['not made with these choices']).join('; '))}" data-label="${ESC(o.label)}" aria-pressed="${on}">${ESC(o.label)}</button>`
    : `<button type="button" ${attrs} aria-pressed="${on}" ${o.about ? `title="${ESC(o.about)}"` : ''}>${ESC(o.label)}</button>`);

  /* ---------------- a wardrobe: the run, material, each box's fronts, the front type, each box's internals ---------------- */
  function wpanel() {
    const u = S.u, r = u.r, Ly = r.layers, st = r.state, side = $('#side');
    const W = Ly.run.W;
    const width = `<div class="sub">Width of the run</div><div class="row"><input type="range" id="w" min="${W.range[0]}" max="${W.range[1]}" step="1" value="${st.W}"><span class="num" id="wv">${st.W} mm</span></div><div class="note">${ESC(W.note)}.</div>`;
    const run = group('run', 'kind') + (st.kind === 'sliding' ? group('run', 'slide') : '') + width + (st.kind === 'hinged' ? group('run', 'doors') + group('run', 'oddAt') : '')
      + group('run', 'H') + `<div class="note">${ESC(Ly.run.H.note)}.</div>` + (Ly.run.D ? group('run', 'D') + (Ly.run.D.note ? `<div class="note">${ESC(Ly.run.D.note)}.</div>` : '') : '')
      + group('run', 'loft') + (st.loft ? group('run', 'loftH') + `<div class="note">${ESC(Ly.run.loftH.note)}.</div>` : '');
    const facade = st.kind === 'hinged'
      ? Ly.facade.boxes.map((b) => `<div class="sub">${ESC(b.label)}</div><div class="chips">${b.options.map((o) => wchip(`data-lay="${b.i}" data-v="${ESC(o.value)}"`, o, o.value === b.value, `lay${b.i}`)).join('')}</div>${whyLine(`lay${b.i}`)}`).join('')
        + '<div class="note">Each box\'s own fronts: shutters, external drawers under them, or open. The loft takes the box\'s width.</div>'
      : group('facade', 'opening') + '<div class="note">The doors slide in their own lanes on top and bottom tracks across the boxes.</div>';
    const inside = Ly.internals.boxes.map((b) => {
      const P = b.purpose;
      const purposes = `<div class="chips">${P.options.map((o) => wchip(`data-purpose="${b.i}" data-v="${ESC(o.value)}"`, o, o.value === P.value, `pur${b.i}`)).join('')}</div>${P.changed ? `<div class="why">${ESC(P.changed)}</div>` : ''}${whyLine(`pur${b.i}`)}`;
      const about = P.options.find((o) => o.value === P.value)?.about;
      const held = (b.held || []).map((h) => `<li class="${h.held ? 'ok' : 'lost'}">${h.held ? '✓' : '✗'} ${ESC(h.for)}${h.must ? ' (must)' : ''}</li>`).join('');
      const bays = b.bays.map((bay) => {
        const rows = Object.entries(bay.options).map(([k, O]) => `<div class="bayrow"><span>${ESC(O.label)}</span><div class="chips">${O.options.map((o) => wchip(`data-bay="${b.i}" data-j="${bay.i}" data-key="${k}" data-v="${ESC(JSON.stringify(o.value))}"`, o, JSON.stringify(o.value) === JSON.stringify(O.value), `bay${b.i}`)).join('')}</div></div>`).join('');
        return `<div class="bay"><div class="baytop"><b>${b.bays.length > 1 ? `Bay ${bay.i + 1}, ` : ''}${N(bay.w)} mm inside</b>${bay.changed ? ` <button type="button" class="link" data-bayreset="${b.i}" data-j="${bay.i}">Back to the purpose's</button>` : ''}</div><div class="note">${ESC(bay.words)}${bay.fit ? '' : ` · <span class="bad">${ESC(bay.why[0] || "doesn't fit")}</span>`}</div>${rows}</div>`;
      }).join('');
      return `<div class="wbox"><div class="sub">${ESC(b.label)}${b.split ? ' · split into two bays' : ''}</div>${purposes}${about ? `<div class="note">${ESC(about)}.</div>` : ''}${held ? `<ul class="held">${held}</ul>` : ''}${b.why.length ? `<div class="note">${ESC(b.why.join('; '))}</div>` : ''}${whyLine(`bay${b.i}`)}${bays}</div>`;
    }).join('');
    const musts = r.checks.filter((c) => c.severity === 'must'), failed = musts.filter((c) => !c.ok);
    side.innerHTML = `<h2>${ESC(r.label)}</h2>
      <div class="meta">Loops ${ESC(r.loops.join(', '))} · <span class="pill ${r.live ? 'live' : 'not'}">${r.live ? 'live' : 'not live yet'}</span> · ${N(r.size.W)} × ${N(r.size.H)} × ${N(r.size.D)} mm</div>
      ${r.ok ? '' : `<div class="why">${ESC(r.why.join('; '))}</div>`}
      ${sec(0, 'The run', run)}
      ${sec(1, 'Material', matHtml(Ly), 'No board to choose.')}
      ${sec(2, st.kind === 'hinged' ? 'Each box\'s fronts' : 'The doors', facade)}
      ${sec(3, 'Front and shade', frontHtml(u, r, st))}
      ${sec(4, 'Internals, box by box', inside, 'No box to fill.')}
      <div class="note">V3's checks on every box, loft and the doors: ${musts.length - failed.length} of ${musts.length} musts hold${failed.length ? ` (${ESC(failed.map((c) => `${c.where}: ${c.what || c.id}`).join('; '))})` : ''}. The purpose lays each box's internals; a bay changed by hand keeps the rest. A struck-out choice isn't made with the others; press it to see why. Not priced.</div>`;
  }

  function panel() {
    const u = S.u, side = $('#side');
    if (!u?.r) { side.innerHTML = '<p class="note">Pick a unit on the left.</p>'; return; }
    if (u.r.kind === 'wardrobe' && u.r.layers?.run) return wpanel();
    const r = u.r, Ly = r.layers, st = r.state;
    if (!Ly) { side.innerHTML = `<h2>${ESC(st?.carcass ?? '')}</h2><div class="why">${ESC((r.why || []).join('; '))}</div>`; return; }
    // the box: its size (and its own variant where it has one)
    const Hl = Ly.carcass.H, ranged = Hl?.range;
    const height = ranged ? `<div class="sub">Height</div><div class="row"><button type="button" class="step" data-h="${st.H - Hl.step}" ${st.H <= Hl.range[0] ? 'disabled' : ''} aria-label="Lower">&minus;</button><input type="range" id="h" min="${Hl.range[0]}" max="${Hl.range[1]}" step="${Hl.step}" value="${st.H}"><button type="button" class="step" data-h="${st.H + Hl.step}" ${st.H >= Hl.range[1] ? 'disabled' : ''} aria-label="Higher">+</button><span class="num" id="hv">${st.H} mm</span></div><div class="note">${Hl.range[0]} to ${Hl.range[1]} mm in ${Hl.step} mm steps, ${Hl.standard} the standard.${st.H === Hl.standard ? '' : ` <button type="button" class="link" data-h="${Hl.standard}">Back to ${Hl.standard}</button>`}</div>` : '';
    const W = Ly.carcass.W;
    const width = W?.range ? `<div class="sub">Width</div><div class="row"><input type="range" id="w" min="${W.range[0]}" max="${W.range[1]}" step="1" value="${Math.min(W.range[1], Math.max(W.range[0], st.W))}"><span class="num" id="wv">${st.W} mm</span></div><div class="note">Made ${W.range[0]} to ${W.range[1]} mm, to the millimetre.</div>` : '';
    const box = ['box', 'on', ...(ranged ? [] : ['H']), 'D', 'top'].map((k) => group('carcass', k)).join('') + height + width;
    // 1. material: the box board and the back, each with last year's homes on this kind of unit
    const mat = matHtml(Ly);
    // 2. facade: how the front is divided, its style (handle, G-profile, Gola, push), its hand
    const facade = ['layout', 'opening', 'hand', 'door'].map((k) => group('facade', k)).join('');
    // 3. the front type, then its shade (or the glass's tint)
    // 4. internals and accessories: shelves and a partition behind shutters, what goes in each drawer, the corner fitting,
    // baskets, the drawer system's maker
    const fit = Ly.accessories.fitout ? `<div class="sub">${ESC(Ly.accessories.fitout.label)}</div>${Ly.accessories.fitout.drawers.map((d) => `<div class="row drawer"><span>Drawer ${d.i + 1}</span><select data-fit="${d.i}"><option value="">Nothing</option>${d.options.map((o) => `<option value="${ESC(o)}" ${d.value === o ? 'selected' : ''}>${ESC(o.replace('basket:', 'basket, ').replace('cupsaucer', 'cups and saucers'))}</option>`).join('')}</select></div>`).join('')}` : '';
    const inside = ['shelves', 'partition', 'fitting', 'baskets'].map((k) => group('accessories', k)).join('') + fit + group('accessories', 'maker');
    const musts = r.checks.filter((c) => c.severity === 'must'), failed = musts.filter((c) => !c.ok);
    side.innerHTML = `<h2>${ESC(r.label)}</h2>
      <div class="meta">Loop ${ESC(r.loop)} · <span class="pill ${r.live ? 'live' : 'not'}">${r.live ? 'live' : 'not live yet'}</span> · ${N(r.size.W)} × ${N(r.size.H)} × ${N(r.size.D)} mm</div>
      ${r.ok ? '' : `<div class="why">${ESC(r.why.join('; '))}</div>`}
      ${sec(0, 'The box', box, 'One size.')}
      ${sec(1, 'Material', mat, 'No board to choose.')}
      ${sec(2, 'Facade', facade, 'One way only.')}
      ${sec(3, 'Front and shade', frontHtml(u, r, st))}
      ${sec(4, 'Internals and accessories', inside, 'Nothing to choose inside with this facade.')}
      <div class="note">V3's checks: ${musts.length - failed.length} of ${musts.length} musts hold${failed.length ? ` (${ESC(failed.map((c) => c.what || c.id).join('; '))})` : ''}. A struck-out choice isn't made with the others; press it to see why. Not priced.</div>`;
  }

  /* ---------------- choosing ---------------- */
  let seq = 0;
  async function recompose(st) {
    const my = ++seq, prevFront = S.u?.st?.front;
    $('#status').textContent = 'Putting it together…';
    const r = await compose(st);
    if (my !== seq) return;
    const u = S.u || (S.u = { shade: null, glassShade: null });
    u.r = r; u.st = { ...(r.state || st) };
    if (isWard(st)) { u.st.internals = st.internals ?? []; if (r.state?.carcass) u.st.carcass = r.state.carcass; }
    if (!(r.state && 'shade' in r.state) && st.shade) u.st.shade = st.shade;   // an engine that doesn't echo the shade yet; one that does drops a stale code (null)
    if (!u.shade || !shadesFor(u.st.front).some((s) => s.code === u.shade?.code)) u.shade = nearestShade(u.st.front, u.shade) ?? defaultShade(u.st.front) ?? (familyOf(u.st.front) === familyOf(prevFront) ? u.shade : null);
    if (!r.glass) u.glassShade = null;
    if (u.shade?.code && u.st.shade && u.st.shade !== u.shade.code) u.st.shade = u.shade.code;   // the colour moved with the finish: the next ask carries it
    $('#status').textContent = r.ok ? '' : 'Not made with these choices';
    const q = new URLSearchParams(location.search); q.set('unit', u.st.carcass); history.replaceState(null, '', `?${q}`);
    units(); draw(); panel(); drill();
  }
  const pick = (st) => { S.why = {}; return recompose(st); };

  $('#drill').addEventListener('click', (e) => { const b = e.target.closest('button[data-dix]'); if (!b) return; S.dix = Number(b.dataset.dix); drill(); });
  $('#units').addEventListener('click', (e) => {
    const w = e.target.closest('button[data-ward]');
    if (w) { S.dix = 0; return pick({ kind: w.dataset.ward, front: S.u?.st?.front }).then(() => frame(true)); }
    const b = e.target.closest('button[data-carcass]'); if (!b) return;
    pick({ carcass: b.dataset.carcass, front: S.u?.st?.front }).then(() => frame(true));
  });
  $('#inside').addEventListener('click', (e) => { S.inside = !S.inside; e.currentTarget.setAttribute('aria-pressed', S.inside); draw(); });
  $('#side').addEventListener('click', (e) => {
    const b = e.target.closest('button'); if (!b || b.disabled) return;
    const u = S.u; if (!u) return;
    if (b.dataset.no) { S.why = { [b.dataset.no]: `${b.dataset.label}: ${b.dataset.why}` }; return panel(); }
    if (u.r?.kind === 'wardrobe') {
      const st = u.st, ints = (st.internals ?? []).map((x) => ({ ...(x || {}), over: { ...(x?.over || {}) } }));
      const at = (i) => (ints[i] ??= { over: {} });
      if (b.dataset.lay != null) { const lay = [...(st.layouts ?? [])]; lay[Number(b.dataset.lay)] = b.dataset.v; return pick({ ...st, layouts: lay }); }
      if (b.dataset.purpose != null) { const i = Number(b.dataset.purpose); ints[i] = { purpose: b.dataset.v, over: {} }; return pick({ ...st, internals: ints }); }
      if (b.dataset.bay != null) { const x = at(Number(b.dataset.bay)); x.purpose ??= u.r.layers.internals.boxes[Number(b.dataset.bay)]?.purpose.value; const j = b.dataset.j; x.over[j] = { ...(x.over[j] || {}), [b.dataset.key]: JSON.parse(b.dataset.v) }; return pick({ ...st, internals: ints }); }
      if (b.dataset.bayreset != null) { const x = at(Number(b.dataset.bayreset)); delete x.over[b.dataset.j]; return pick({ ...st, internals: ints }); }
      if (b.dataset.k === 'kind') { S.dix = 0; return pick({ kind: JSON.parse(b.dataset.v), front: st.front, board: st.board, back: st.back }).then(() => frame(true)); }
      // a change to the run moves the boxes: each keeps its purpose, its bays go back to the purpose's
      if (['slide', 'doors', 'oddAt', 'H', 'D'].includes(b.dataset.k)) return pick({ ...st, [b.dataset.k]: JSON.parse(b.dataset.v), internals: ints.map((x) => ({ purpose: x?.purpose })) });
    }
    if (b.dataset.k === 'front') return pick({ ...u.st, front: JSON.parse(b.dataset.v), family: null, surface: null });
    if (b.dataset.k === 'family') return pick({ ...u.st, family: JSON.parse(b.dataset.v), surface: null });
    if (b.dataset.k) return pick({ ...u.st, [b.dataset.k]: JSON.parse(b.dataset.v), last: b.dataset.k, ...(b.dataset.k === 'layout' ? { fitout: null } : {}) });
    if (b.dataset.h) return pick({ ...u.st, H: Number(b.dataset.h), last: 'H' });
    if (b.dataset.glass) { u.glassShade = b.dataset.glass; draw(); return panel(); }
    if (b.dataset.shade) { u.shade = S.shades.find((s) => s.code === b.dataset.shade); draw(); panel(); return pick({ ...u.st, shade: b.dataset.shade }); }   // the server follows the colour (the lines it is bought as)
  });
  $('#side').addEventListener('change', (e) => {
    const s = e.target.closest('select[data-fit]'); const u = S.u; if (!s || !u) return;
    const n = u.r.layers.accessories.fitout.drawers.length, fit = Array.from({ length: n }, (_, i) => (Array.isArray(u.st.fitout) ? u.st.fitout[i] : null) ?? null);
    fit[Number(s.dataset.fit)] = s.value || null;
    pick({ ...u.st, fitout: fit });
  });
  let wt = null;
  $('#side').addEventListener('input', (e) => {
    const u = S.u; if (!u) return;
    if (e.target.id === 'h') { const v = Number(e.target.value); $('#hv').textContent = `${v} mm`; clearTimeout(wt); wt = setTimeout(() => pick({ ...u.st, H: v, last: 'H' }), 150); }
    if (e.target.id === 'w') { const v = Number(e.target.value); $('#wv').textContent = `${v} mm`; clearTimeout(wt); wt = setTimeout(() => pick(isWard(u.st) ? { ...u.st, W: v, layouts: [], internals: (u.st.internals ?? []).map((x) => ({ purpose: x?.purpose })) } : { ...u.st, W: v }), isWard(u.st) ? 200 : 120); }
  });

  window.SCPlayground = { state: S, pick, frame };
  (async () => {
    $('#status').textContent = 'Reading the units…';
    const [cs, sh, wd] = await Promise.all([get('/api/layers/carcasses'), get('/api/layers/shades'), get('/api/layers/wardrobes').catch(() => ({}))]);
    S.carcasses = cs.carcasses || []; S.shades = sh.shades || []; S.wardrobes = wd.wardrobes || [];
    const want = params.get('unit');
    if (/^wardrobe-/.test(want || '')) { units(); await pick({ kind: want.slice(9) }); sizeViews(); return; }
    const first = S.carcasses.find((c) => c.id === want) ?? S.carcasses.find((c) => c.id === 'base') ?? S.carcasses[0];
    units();
    if (first) await pick({ carcass: first.id });
    sizeViews();
  })();
})();
