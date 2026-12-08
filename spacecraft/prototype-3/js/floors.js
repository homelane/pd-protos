// SpaceCraft floors (PD, 2 Nov 2026: "We also need to be able to add a staircase as a prop so that we can do two-level
// floor plans seamlessly, along with cutouts on the above floor"; v3 holds the floors, his choice). A home has a ground
// floor and floors above it. One floor is on the canvas at a time and the others are parked (their nodes taken off the
// layer and kept as they are), so every plan tool, rule and design step works on the floor in front of you as on a home
// of one floor. A save keeps the ground floor where it always was (plan, design) and the floors above in floors[]; the
// price is the whole home's, every floor's units and pieces priced together (one discount, one design fee).
//
// A staircase is a SKU Creator prop with its layout at every floor height (hl.stair, SKU Creator core stair.ts). It
// stands on a floor, drawn step by step, and nothing else stands where it is; the floor above is cut out over it (the slab
// kept only where there is headroom), with a guard rail on the open edges and nothing placed in the opening. In 3D the
// floors below stand under the one you look at, the stair rising through the opening.
//
// Headless (engine/canvas.cjs) this loads with the rest; everything that touches the page stays inside functions.
(function(){
  'use strict';
  const SLAB_FT = 0.5;                                        // the slab between floors (152 mm)
  const NAMES = ['Ground floor', 'First floor', 'Second floor', 'Third floor'];
  const MMFT = 304.8;
  const S = { floors:[{ level:0, name:NAMES[0], nodes:null, state:null }], active:0, loading:false, cut:null };
  const has = () => typeof layer !== 'undefined' && !!layer;
  const many = () => S.floors.length > 1;
  const floorOf = l => S.floors.find(f => f.level === l);
  const floorFt = () => (typeof WALL_H !== 'undefined' ? WALL_H : 9) + SLAB_FT;
  const px = () => (typeof FT !== 'undefined' ? FT : 20);

  /* ---------------- a floor's own state: its plan's status, its notes, what its design keeps aside ---------------- */
  function grab(){ const P = window.PLAN_STATE || {};
    return { plan:{ status:P.status, source:P.source, missed:(P.missed||[]).slice(), notes:P.notes||'' },
      addBack:window.SC_ADDBACK || [], undrawn:window.SC_UNDRAWN || { modules:[], skus:[] }, notes:(window.SPACE_NOTES||[]).slice(), spacePlan:window.SPACE_PLAN || null }; }
  function put(st, quiet){
    st = st || { plan:{ status:'draft', source:'floor', missed:[], notes:'' }, addBack:[], undrawn:{ modules:[], skus:[] }, notes:[], spacePlan:null };
    if(window.PLAN_STATE) Object.assign(PLAN_STATE, st.plan);
    window.SC_ADDBACK = st.addBack; window.SC_UNDRAWN = st.undrawn; window.SPACE_PLAN = st.spacePlan;
    if(quiet || !(window.SpaceRules && SpaceRules.setNotes)) window.SPACE_NOTES = st.notes.slice(); else SpaceRules.setNotes(st.notes);
  }

  /* ---------------- parking: a floor's nodes off the layer and back ---------------- */
  const derived = () => has() ? layer.find('.floorDerived') : [];
  function park(){ derived().forEach(n => n.destroy()); const kids = layer.getChildren().slice(); kids.forEach(n => n.remove()); return kids; }
  function unpark(nodes){ (nodes||[]).forEach(n => layer.add(n)); }
  // to another floor; quiet: no redraw, no notes panel, no events (a save, the price, the 3D go floor by floor and back)
  function switchTo(l, opt){
    opt = opt || {};
    const cur = floorOf(S.active), nxt = floorOf(l);
    if(!nxt || l === S.active || !has()) return false;
    if(!opt.quiet && typeof selectNode === 'function') selectNode(null);
    cur.state = grab(); cur.nodes = park();
    S.active = l; unpark(nxt.nodes); nxt.nodes = null; put(nxt.state, opt.quiet);
    if(!opt.quiet) settle();
    return true;
  }
  // run fn on each floor in turn (quietly) and come back to the one in front of you
  function eachFloor(fn){
    const back = S.active, out = [];
    S.floors.slice().sort((a, b) => a.level - b.level).forEach(f => { switchTo(f.level, { quiet:true }); out.push({ level:f.level, name:f.name, value:fn(f) }); });
    switchTo(back, { quiet:true }); drawDerived();
    return out;
  }
  // every floor's nodes on the layer for one synchronous reading (the whole home's price), then parked again
  function withAll(fn){
    if(!many() || !has()) return fn();
    const extra = S.floors.filter(f => f.level !== S.active && f.nodes).flatMap(f => f.nodes);
    extra.forEach(n => layer.add(n));
    try { return fn(); } finally { extra.forEach(n => n.remove()); }
  }
  function settle(){
    drawDerived();
    if(typeof restackFloor === 'function') restackFloor();
    if(typeof updateSummary === 'function') updateSummary();
    layer.batchDraw(); paintBar();
    if(window.PlanStage && PlanStage.render) try { PlanStage.render(); } catch(e){}
    document.dispatchEvent(new CustomEvent('sc:floor', { detail:{ level:S.active } }));
  }

  /* ---------------- floors added, removed, loaded, cleared ---------------- */
  function addFloor(){
    if(!has()) return;
    const l = Math.max(...S.floors.map(f => f.level)) + 1;
    if(l >= NAMES.length){ say(`A home here takes up to ${NAMES.length} floors.`); return; }
    S.floors.push({ level:l, name:NAMES[l], nodes:[], state:null });
    switchTo(l);
    if(typeof zoomFit === 'function') zoomFit();
    const stairs = stairsOn(l - 1).length;
    say(`${NAMES[l]}: draw its rooms (Room) over the outline of the floor below, or trace its plan (Plan).${stairs ? ' The stairs come up through the opening.' : ' Place a staircase on the floor below (Add, Props, Staircase) to come up to it.'}`, 8000);
  }
  function removeFloor(l){
    const f = floorOf(l); if(!f || l === 0 || l !== Math.max(...S.floors.map(x => x.level))) return false;
    if(S.active === l) switchTo(l - 1);
    (f.nodes||[]).forEach(n => n.destroy());
    S.floors = S.floors.filter(x => x !== f);
    paintBar(); if(typeof updateSummary === 'function') updateSummary();
    return true;
  }
  // a new plan laid (another home, a library plan, a clean start): back to one floor
  function reset(){
    if(!has()) return;
    S.floors.filter(f => f.level !== S.active).forEach(f => (f.nodes||[]).forEach(n => n.destroy()));
    derived().forEach(n => n.destroy());
    S.floors = [{ level:0, name:NAMES[0], nodes:null, state:null }]; S.active = 0;
    paintBar();
  }
  // a saved home's floors above the ground floor, each rebuilt on its own, then back on the ground floor
  function load(rec){
    const fl = (rec && rec.floors || []).slice().sort((a, b) => a.level - b.level);
    if(!fl.length || !has() || !window.SCHomes) { paintBar(); return; }
    S.loading = true;
    try {
      fl.forEach(f => {
        S.floors.push({ level:f.level, name:f.name || NAMES[f.level] || `Floor ${f.level}`, nodes:[], state:null });
        switchTo(f.level, { quiet:true });
        SCHomes.rebuildPlan({ plan:f.plan || { rooms:[], openings:[] } });
        SCHomes.rebuildDesign({ design:f.design || {}, notes:f.notes || [], locks:[] });
      });
      switchTo(0, { quiet:true });
      // the prices kept and the layouts chosen, for every floor's units and rooms
      const all = [rec.design || {}].concat(fl.map(f => f.design || {}));
      if(window.SCKeep) SCKeep.begin({ modules:all.flatMap(d => d.modules || []), skus:all.flatMap(d => d.skus || []), priced:(rec.design || {}).priced });
      if(window.SCLayouts) SCLayouts.load(Object.assign({}, ...all.map(d => d.roomChoices || {})));
    } finally { S.loading = false; }
    const want = rec.floorActive != null ? rec.floorActive : 0;
    if(want) switchTo(want); else settle();
  }

  /* ---------------- the staircase ---------------- */
  const metaOf = id => ((typeof SKU_META !== 'undefined' ? SKU_META : {})[id] || {}).hl || {};
  const isStairId = id => !!metaOf(id).stair;
  const isStair = n => !!(n && n.hasName && n.hasName('sku') && isStairId(n.getAttr('skuId')));
  // its layout at this home's floor height: the nearest it is made for
  function planOf(id){
    const st = metaOf(id).stair; if(!st || !(st.variants || []).length) return null;
    const want = floorFt() * MMFT;
    return st.variants.reduce((a, v) => Math.abs(v.floor_mm - want) < Math.abs(a.floor_mm - want) ? v : a);
  }
  // a point of the stair's own layout (mm, x centred, z from the back) on the canvas (px, the layer's)
  function toLayer(n, x, z){
    const p = planOf(n.getAttr('skuId')), w = p.w_mm / MMFT * px(), mx = n.getAttr('turn') === 'left' ? -x : x;
    return n.getTransform().point({ x:mx / MMFT * px() + w / 2, y:z / MMFT * px() });
  }
  const rectIn = (n, q) => { const a = toLayer(n, q.x0, q.z0), b = toLayer(n, q.x1, q.z1);
    return { x:Math.min(a.x, b.x), y:Math.min(a.y, b.y), w:Math.abs(b.x - a.x), h:Math.abs(b.y - a.y) }; };
  // drawn as plans draw a staircase: its treads, the landings, a line up the middle with an arrow and UP
  function dress(g){
    const id = g.getAttr('skuId'), p = planOf(id); if(!p) return;
    const F = px(), w = p.w_mm / MMFT * F, d = p.d_mm / MMFT * F, left = g.getAttr('turn') === 'left';
    g.setAttrs({ prop:true, stair:true, accepted:false, price:0, wft:p.w_mm / MMFT, dft:p.d_mm / MMFT, mountFt:0 });
    g.offsetX(w / 2); g.offsetY(d / 2);
    g.destroyChildren();
    const X = x => (left ? -x : x) / MMFT * F + w / 2, Z = z => z / MMFT * F;
    g.add(new Konva.Rect({ x:0, y:0, width:w, height:d, fill:'#efe9df', stroke:'#7b6f60', strokeWidth:1.2 }));
    const steps = p.steps.slice().sort((a, b) => a.y - b.y);
    steps.forEach(s => { const x0 = Math.min(X(s.x0), X(s.x1)), x1 = Math.max(X(s.x0), X(s.x1));
      g.add(new Konva.Rect({ x:x0, y:Z(s.z0), width:x1 - x0, height:Z(s.z1) - Z(s.z0), fill:s.landing ? '#e4dccd' : '#f6f1e8', stroke:'#9a8d7c', strokeWidth:0.8 })); });
    // the walking line, from the first tread to the last, an arrow at the top end
    const pts = steps.map(s => [(X(s.x0) + X(s.x1)) / 2, (Z(s.z0) + Z(s.z1)) / 2]).flat();
    g.add(new Konva.Arrow({ points:pts, stroke:'#284180', fill:'#284180', strokeWidth:1.4, pointerLength:7, pointerWidth:6, tension:0.2, listening:false }));
    g.add(new Konva.Text({ x:pts[0] - 10, y:pts[1] - 6, text:'UP', fontFamily:'Lato', fontSize:10, fontStyle:'700', fill:'#284180', listening:false }));
  }
  function stairsOn(l){ const f = floorOf(l); if(!f) return [];
    const nodes = l === S.active ? (has() ? layer.find('.sku') : []) : (f.nodes || []).filter(n => n.hasName && n.hasName('sku'));
    return nodes.filter(isStair); }
  // what the floor above has cut out of it over the stairs on this floor: rectangles on the canvas, and the open edges
  function cutsFrom(l){
    return stairsOn(l).flatMap(n => { const p = planOf(n.getAttr('skuId')); if(!p) return [];
      return [{ node:n, rects:p.cutout.map(q => rectIn(n, q)), edges:p.edges.map(e => ({ kind:e.kind, a:toLayer(n, e.a[0], e.a[1]), b:toLayer(n, e.b[0], e.b[1]) })) }]; });
  }
  // on a floor above: the outline of the floor below (to draw over) and the opening over its stairs, a rail on its open
  // edges; neither is part of the floor's plan or design (named floorDerived: drawn again on every switch)
  function drawDerived(){
    if(!has()) return;
    derived().forEach(n => n.destroy());
    if(S.active === 0) { layer.batchDraw(); return; }
    const below = floorOf(S.active - 1), F = px();
    const ghost = new Konva.Group({ name:'floorDerived floorghost', listening:false });
    (below && below.nodes || []).filter(n => n.hasName && n.hasName('room')).forEach(r => ghost.add(new Konva.Rect({ x:r.x(), y:r.y(), width:r.width(), height:r.height(), stroke:'#6b7585', strokeWidth:1.6, dash:[7, 5], fill:'rgba(107,117,133,0.04)' })));
    layer.add(ghost); ghost.moveToBottom();
    cutsFrom(S.active - 1).forEach(c => {
      const g = new Konva.Group({ name:'floorDerived stairvoid', listening:false });
      c.rects.forEach(q => {
        g.add(new Konva.Rect({ x:q.x, y:q.y, width:q.w, height:q.h, fill:'rgba(40,65,128,0.07)', stroke:'#284180', strokeWidth:1, dash:[4, 3] }));
        // hatched, as plans draw an opening in the floor: diagonals clipped to it
        const hatch = new Konva.Group({ clip:{ x:q.x, y:q.y, width:q.w, height:q.h } });
        for(let t = 0; t < q.w + q.h; t += 0.6 * F) hatch.add(new Konva.Line({ points:[q.x + t, q.y, q.x + t - q.h, q.y + q.h], stroke:'rgba(40,65,128,0.25)', strokeWidth:0.8 }));
        g.add(hatch);
      });
      c.edges.filter(e => e.kind === 'open').forEach(e => g.add(new Konva.Line({ points:[e.a.x, e.a.y, e.b.x, e.b.y], stroke:'#3d4552', strokeWidth:3, lineCap:'round' })));
      const big = c.rects.reduce((a, q) => q.w * q.h > a.w * a.h ? q : a);
      g.add(new Konva.Text({ x:big.x + 4, y:big.y + 4, width:Math.max(40, big.w - 8), text:'Open to below (stairs)', fontFamily:'Lato', fontSize:10, fontStyle:'700', fill:'#284180' }));
      layer.add(g);
    });
    layer.batchDraw();
  }
  // where nothing else may stand on the floor in front of you: its staircases and the openings over the stairs below
  function keepouts(){
    if(!has()) return [];
    const out = layer.find('.sku').filter(isStair).map(n => { const b = n.getClientRect({ relativeTo:layer }); return { x:b.x, y:b.y, w:b.width, h:b.height }; });
    if(S.active > 0) cutsFrom(S.active - 1).forEach(c => c.rects.forEach(q => out.push(q)));
    return out;
  }

  /* ---------------- 3D: the floors below under the one you look at, the stair in steps, the slab cut ---------------- */
  function stair3D(n, ox, oz){
    const p = planOf(n.getAttr('skuId')); if(!p || typeof THREE === 'undefined') return null;
    const grp = new THREE.Group(), left = n.getAttr('turn') === 'left', D = p.d_mm / MMFT;
    const stone = new THREE.MeshStandardMaterial({ color:0xb9a58c, roughness:0.85 }), glass = new THREE.MeshStandardMaterial({ color:0xbcd4d8, transparent:true, opacity:0.35, roughness:0.1 }),
      steel = new THREE.MeshStandardMaterial({ color:0xc9ccd1, metalness:0.6, roughness:0.35 });
    const X = x => (left ? -x : x) / MMFT, Z = z => z / MMFT - D / 2;
    const box = (w, h, d, x, y, z, m) => { const b = new THREE.Mesh(new THREE.BoxGeometry(Math.max(w, 0.01), Math.max(h, 0.01), Math.max(d, 0.01)), m);
      b.position.set(x, y, z); b.castShadow = true; b.receiveShadow = true; b.userData.temp = true; grp.add(b); };
    p.steps.forEach(s => { const x0 = Math.min(X(s.x0), X(s.x1)), x1 = Math.max(X(s.x0), X(s.x1)), y = s.y / MMFT;
      box(x1 - x0, y, Z(s.z1) - Z(s.z0), (x0 + x1) / 2, y / 2, (Z(s.z0) + Z(s.z1)) / 2, stone); });
    const hr = 900 / MMFT;
    (p.rails || []).forEach(q => { const x0 = Math.min(X(q.x0), X(q.x1)), x1 = Math.max(X(q.x0), X(q.x1)), z0 = Math.min(Z(q.z0), Z(q.z1)), z1 = Math.max(Z(q.z0), Z(q.z1)), y = q.y / MMFT;
      const alongX = Math.abs(z1 - z0) < 0.01, l = alongX ? x1 - x0 : z1 - z0, cx = (x0 + x1) / 2, cz = (z0 + z1) / 2;
      box(alongX ? l : 0.04, hr, alongX ? 0.04 : l, cx, y + hr / 2, cz, glass); box(alongX ? l : 0.13, 0.13, alongX ? 0.13 : l, cx, y + hr, cz, steel); });
    grp.position.set(ox(n.x() / px()), 0, oz(n.y() / px())); grp.rotation.y = -THREE.MathUtils.degToRad(n.rotation() || 0);
    grp.userData.node = n; grp.userData.stair = true;
    return grp;
  }
  // the scene's own stair models swapped for its steps at this home's floor height
  function stairsInto(scene, ctr){
    if(!scene || typeof THREE === 'undefined') return;
    const ox = x => x - ctr.ctrX, oz = z => z - ctr.ctrZ, nodes = layer.find('.sku').filter(isStair);
    if(!nodes.length) return;
    const gone = []; scene.traverse(o => { if(o.userData && nodes.includes(o.userData.node) && !o.userData.stair) gone.push(o); });
    gone.forEach(o => o.parent && o.parent.remove(o));
    nodes.forEach(n => { const g = stair3D(n, ox, oz); if(g) scene.add(g); });
  }
  // a floor slab split around the openings over the stairs below, and a glass guard rail on their open edges
  function cutSlabs(scene, ctr){
    if(!scene || S.active === 0 || typeof THREE === 'undefined') return;
    const F = px(), cuts = cutsFrom(S.active - 1); if(!cuts.length) return;
    const holes = cuts.flatMap(c => c.rects).map(q => ({ x0:q.x / F - ctr.ctrX, z0:q.y / F - ctr.ctrZ, x1:(q.x + q.w) / F - ctr.ctrX, z1:(q.y + q.h) / F - ctr.ctrZ }));
    const minus = (a, h) => { if(h.x0 >= a.x1 || h.x1 <= a.x0 || h.z0 >= a.z1 || h.z1 <= a.z0) return [a];
      const out = [];
      if(h.z0 > a.z0) out.push({ x0:a.x0, z0:a.z0, x1:a.x1, z1:h.z0 });
      if(h.z1 < a.z1) out.push({ x0:a.x0, z0:h.z1, x1:a.x1, z1:a.z1 });
      const z0 = Math.max(a.z0, h.z0), z1 = Math.min(a.z1, h.z1);
      if(h.x0 > a.x0) out.push({ x0:a.x0, z0, x1:h.x0, z1 });
      if(h.x1 < a.x1) out.push({ x0:h.x1, z0, x1:a.x1, z1 });
      return out; };
    const slabs = []; scene.traverse(o => { if(o.isMesh && o.userData && o.userData.room && o.geometry && o.geometry.parameters && Math.abs((o.geometry.parameters.height || 0) - 0.1) < 1e-6) slabs.push(o); });
    slabs.forEach(o => {
      const p = o.geometry.parameters, a = { x0:o.position.x - p.width / 2, x1:o.position.x + p.width / 2, z0:o.position.z - p.depth / 2, z1:o.position.z + p.depth / 2 };
      let parts = [a]; holes.forEach(h => { parts = parts.flatMap(q => minus(q, h)); });
      if(parts.length === 1 && parts[0] === a) return;
      parts.filter(q => q.x1 - q.x0 > 0.02 && q.z1 - q.z0 > 0.02).forEach(q => { const m = new THREE.Mesh(new THREE.BoxGeometry(q.x1 - q.x0, 0.1, q.z1 - q.z0), o.material);
        m.position.set((q.x0 + q.x1) / 2, o.position.y, (q.z0 + q.z1) / 2); m.receiveShadow = true; m.userData = Object.assign({}, o.userData, { temp:true }); o.parent.add(m); });
      o.parent.remove(o);
    });
    const glass = new THREE.MeshStandardMaterial({ color:0xbcd4d8, transparent:true, opacity:0.35, roughness:0.1 }), H = 1000 / MMFT;
    cuts.forEach(c => c.edges.filter(e => e.kind === 'open').forEach(e => {
      const ax = e.a.x / F - ctr.ctrX, az = e.a.y / F - ctr.ctrZ, bx = e.b.x / F - ctr.ctrX, bz = e.b.y / F - ctr.ctrZ, l = Math.hypot(bx - ax, bz - az);
      const m = new THREE.Mesh(new THREE.BoxGeometry(Math.abs(bx - ax) > 0.01 ? l : 0.05, H, Math.abs(bz - az) > 0.01 ? l : 0.05), glass);
      m.position.set((ax + bx) / 2, H / 2, (az + bz) / 2); m.userData.temp = true; scene.add(m); }));
  }
  function install3D(){
    const _b3 = window.build3DScene;
    if(typeof _b3 !== 'function' || _b3.__floors) return;
    const wrapped = function(){
      if(!has() || (!many() && !layer.find('.sku').some(isStair))) return _b3.apply(this, arguments);
      // the floors below, each built as it is drawn, to stand under this one (their controls let go: one set drives the view)
      const back = S.active, below = [];
      for(let l = 0; l < back; l++){
        switchTo(l, { quiet:true });
        _b3.apply(this, arguments);
        const sc = typeof v3_scene !== 'undefined' ? v3_scene : null, ctr = typeof _layoutCenter === 'function' ? _layoutCenter() : { ctrX:0, ctrZ:0 };
        stairsInto(sc, ctr);
        if(typeof v3_controls !== 'undefined' && v3_controls && v3_controls.dispose) v3_controls.dispose();
        below.push({ l, ctr, keep:sc ? sc.children.filter(o => !o.isLight) : [] });
      }
      if(back > 0) switchTo(back, { quiet:true });
      const r = _b3.apply(this, arguments);
      const sc = typeof v3_scene !== 'undefined' ? v3_scene : null, ctr = typeof _layoutCenter === 'function' ? _layoutCenter() : { ctrX:0, ctrZ:0 };
      stairsInto(sc, ctr); cutSlabs(sc, ctr);
      below.forEach(b => { const g = new THREE.Group(); g.position.set(b.ctr.ctrX - ctr.ctrX, (b.l - S.active) * floorFt(), b.ctr.ctrZ - ctr.ctrZ);
        b.keep.forEach(o => { o.traverse(x => { if(x.userData){ delete x.userData.node; delete x.userData.room; x.userData.below = true; } }); g.add(o); });
        sc.add(g); });
      drawDerived();
      return r;
    };
    wrapped.__floors = true;
    window.build3DScene = wrapped;
  }

  /* ---------------- the floor bar: which floor is on the canvas, a floor above, a floor taken away ---------------- */
  let bar = null, asked = null;
  function paintBar(){
    if(typeof document === 'undefined') return;
    const wrap = document.getElementById('stageWrap'); if(!wrap) return;
    if(!bar){ bar = document.createElement('div'); bar.id = 'floorBar';
      bar.style.cssText = 'position:absolute;left:12px;top:12px;z-index:5;display:flex;gap:4px;align-items:center;background:#fff;border:1px solid #e3e6ea;border-radius:10px;padding:4px;box-shadow:0 2px 8px rgba(28,30,36,.08);font:600 12px Lato,Arial,sans-serif';
      wrap.appendChild(bar); }
    const top = Math.max(...S.floors.map(f => f.level)), sel = has() ? layer.find('.sku').filter(isStair) : [];
    const btn = (label, on, act, title) => `<button data-act="${act}" title="${title || ''}" style="border:0;border-radius:7px;padding:5px 10px;cursor:pointer;font:inherit;${on ? 'background:#284180;color:#fff' : 'background:transparent;color:#284180'}">${label}</button>`;
    bar.innerHTML = S.floors.slice().sort((a, b) => a.level - b.level).map(f => btn(f.name, f.level === S.active, 'go:' + f.level, `${f.name} on the canvas`)).join('')
      + btn('+ Floor above', false, 'add', 'Add a floor above the top one')
      + (S.active > 0 && S.active === top ? (asked === S.active ? btn(`Delete ${floorOf(S.active).name}?`, false, 'del', 'Its rooms and design go') + btn('Keep it', false, 'keep') : btn('&#8943;', false, 'ask', 'Delete this floor')) : '')
      + (sel.length ? btn('Stairs: climb ' + (sel[0].getAttr('turn') === 'left' ? 'left' : 'right') + ' &#8644;', false, 'turn', 'Which way the staircase on this floor climbs') : '');
    bar.querySelectorAll('button').forEach(b => b.onclick = () => {
      const a = b.dataset.act;
      if(a.startsWith('go:')){ asked = null; switchTo(+a.slice(3)); }
      else if(a === 'add'){ asked = null; addFloor(); }
      else if(a === 'ask'){ asked = S.active; paintBar(); }
      else if(a === 'keep'){ asked = null; paintBar(); }
      else if(a === 'del'){ const n = floorOf(asked).name; asked = null; if(removeFloor(S.active)) say(`${n} taken away.`); }
      else if(a === 'turn'){ sel.forEach(n => { n.setAttr('turn', n.getAttr('turn') === 'left' ? 'right' : 'left'); dress(n); }); layer.batchDraw(); paintBar(); if(typeof updateSummary === 'function') updateSummary(); }
    });
    bar.style.display = has() && (many() || layer.find('.room').length) ? 'flex' : 'none';
  }
  function note(){
    if(typeof document === 'undefined') return;
    const k = document.getElementById('sumRooms'), sec = k && k.closest('.side-sec'); if(!sec) return;
    let el = document.getElementById('floorNote');
    if(!many()){ if(el) el.remove(); return; }
    if(!el){ el = document.createElement('div'); el.id = 'floorNote'; el.style.cssText = 'font-size:11.5px;color:#646363;margin:2px 0 8px;line-height:1.4';
      const kp = sec.querySelector('.kpis'); (kp && kp.parentNode === sec ? kp : sec.firstChild).after(el); }
    const rooms = S.floors.reduce((t, f) => t + (f.level === S.active ? layer.find('.room').length : (f.nodes || []).filter(n => n.hasName && n.hasName('room')).length), 0);
    el.textContent = `These counts are the ${floorOf(S.active).name.toLowerCase()}'s. The whole home: ${S.floors.length} floors, ${rooms} rooms; the price is for every floor.`;
  }
  const say = (t, ms) => { if(window.SCHomes && SCHomes.toast) SCHomes.toast(t, ms || 6000); else if(typeof toast === 'function') toast(t, ms || 6000); };

  /* ---------------- hooks into the canvas ---------------- */
  function install(){
    // a staircase placed (by hand, or as a saved home opens) is drawn as one, and stands on the floor
    if(typeof window.addSku === 'function' && !window.addSku.__floors){
      const _add = window.addSku;
      const w = function(id){ const r = _add.apply(this, arguments); if(isStairId(id) && has()){ const g = layer.find('.sku').slice(-1)[0]; if(g && g.getAttr('skuId') === id){ dress(g); layer.batchDraw(); if(typeof updateSummary === 'function') updateSummary(); paintBar(); } } return r; };
      w.__floors = true; window.addSku = w;
    }
    // the price is the whole home's: every floor's units and pieces together
    if(typeof window.quoteTotals === 'function' && !window.quoteTotals.__floors){
      const _q = window.quoteTotals;
      const w = function(){ return withAll(() => _q.apply(this, arguments)); };
      w.__floors = true; window.quoteTotals = w;
    }
    install3D();
    // the side panel's counts are the floor on the canvas; the price is the whole home's: a line says so
    if(typeof window.updateSummary === 'function' && !window.updateSummary.__floors){
      const _u = window.updateSummary;
      const w = function(){ const r = _u.apply(this, arguments); try { note(); } catch(e){} return r; };
      w.__floors = true; window.updateSummary = w;
    }
    if(typeof document !== 'undefined'){
      document.addEventListener('sc:home', () => setTimeout(paintBar, 0));
      ['sc:plan', 'sc:floor'].forEach(e => document.addEventListener(e, () => setTimeout(paintBar, 0)));
    }
  }
  if(typeof document !== 'undefined' && document.readyState === 'loading') document.addEventListener('DOMContentLoaded', install); else install();

  window.SCFloors = { many, level:() => S.active, floorFt, list:() => S.floors.map(f => ({ level:f.level, name:f.name })), switchTo, eachFloor, withAll,
    add:addFloor, remove:removeFloor, reset, load, loading:() => S.loading, keepouts, isStair, dress, stairPlan:planOf, cuts:cutsFrom, redraw:drawDerived, paint:paintBar };
  window.SC_STAIR_KEEPOUTS = keepouts;
})();
