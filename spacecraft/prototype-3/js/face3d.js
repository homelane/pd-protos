/* ===================== SpaceCraft Canvas: edit a wall front on, in 3D =====================
   PD, 14 Dec 2026: "3D editing is an important feature that we need to enable because it's the best way to visually edit.
   What we need to do is find ways to see the unit from the front face. Just have buttons that allow you to do that, and it
   almost feels like you're editing in two dimensions because you can move it that way." And on the TV wall: "I take the
   canvas, and I edit the pieces in it."

   - Front view: with something selected in 3D, "Face this wall" turns the view square on to the wall it stands against,
     the whole wall in frame, at eye level, the walls between cut away and only this room's pieces shown. ◀ ▶ turn to the
     room's other walls; "Back to 3D" puts the view back where it was. In the front view the view doesn't orbit (it zooms
     and pans), so a drag is an edit, as on the plan.
   - Drag a piece along the wall to move it. A unit is seated as a drag on the plan seats it (js/editor.js seatModule:
     the nearest clear stretch, or back where it was with why; a wardrobe moves as one and is made to the stretch,
     js/wardrobe_extend.js). A piece of furniture or decor (the TV, a frame) also moves up and down.
   - Drag a unit's left or right edge to make it wider or narrower: the other edge stays, the width snaps to the sizes it
     is made in and stops at the next unit, a door or a window (the units made to it, lofts and counters, follow:
     SCUnitSize.span). A wardrobe's edge pulls its run (SCWardrobeExtend.extend).
   - What a drag would do shows as it goes (the size, or how far it moved). Ctrl+Z undoes any of it.
   Everything here changes this home's copy only (PD, 14 Dec 2026: a design used in a home is that home's to edit; the
   central design in the builder's library stays as it is). Loaded after js/edit3d.js. */
(function(){
  if(typeof THREE==='undefined') return;
  const R=()=>typeof v3_renderer!=='undefined' ? v3_renderer : null, SC=()=>typeof v3_scene!=='undefined' ? v3_scene : null,
    CAM=()=>typeof v3_cam!=='undefined' ? v3_cam : null, CTL=()=>typeof v3_controls!=='undefined' ? v3_controls : null, BOX=()=>typeof v3_container!=='undefined' ? v3_container : null;
  const on3D=()=>{ const b=document.getElementById('v3d'); return !!(b && b.classList.contains('on') && SC() && BOX() && BOX().style.display!=='none'); };
  const walking=()=>!!(window.Walk3D && Walk3D.active && Walk3D.active());
  const locked=()=>!!(window.SCLock && SCLock.locked()) || !!(window.SCHomes && SCHomes.locked && SCHomes.locked());
  const sel=()=>(typeof selected!=='undefined' && selected && selected.getLayer && selected.getLayer()) ? selected : null;
  const isMod=n=>!!(n && n.hasName && n.hasName('modular')), isSku=n=>!!(n && n.hasName && n.hasName('sku')), isRoom=n=>!!(n && n.hasName && n.hasName('room'));
  const MM=ft=>Math.round(ft*304.8), toast=(h, ms)=>{ if(window.SCHomes && SCHomes.toast) SCHomes.toast(h, ms); };   // v3's toast (there is no window.toast: until 14 Dec 2026 every word from a 3D drag went nowhere)
  const H=s=>s==='T' || s==='B', ORDER=['T', 'R', 'B', 'L'];

  /* ---------------- which wall ---------------- */
  // the wall a piece stands against: a unit's own side; furniture, the wall it is nearest
  function wallOf(n){
    const room=roomOf(n); if(!room) return null;
    if(isMod(n) && typeof modSide==='function'){ const s=modSide(n); if(s) return { room, side:s }; }
    const rx=room.x(), ry=room.y(), d={ T:n.y()-ry, B:ry+room.height()-n.y(), L:n.x()-rx, R:rx+room.width()-n.x() };
    return { room, side:Object.keys(d).sort((a, b)=>d[a]-d[b])[0] };
  }
  // the wall in the 3D's terms (feet, the scene's origin at the home's centre): a point on it, along it, into the room
  function geo(room, side){
    const { ctrX, ctrZ }=_layoutCenter(), rx=room.x()/FT, ry=room.y()/FT, rw=room.width()/FT, rh=room.height()/FT;
    const line=side==='T' ? ry : side==='B' ? ry+rh : side==='L' ? rx : rx+rw;
    const mid=H(side) ? new THREE.Vector3(rx+rw/2-ctrX, 0, line-ctrZ) : new THREE.Vector3(line-ctrX, 0, ry+rh/2-ctrZ);
    const n=new THREE.Vector3(side==='L' ? 1 : side==='R' ? -1 : 0, 0, side==='T' ? 1 : side==='B' ? -1 : 0);
    const a=H(side) ? new THREE.Vector3(1, 0, 0) : new THREE.Vector3(0, 0, 1);
    // a 3D point's place along the wall, in plan px from the room's corner (the plan's own measure along a wall)
    const t=p=>H(side) ? (p.x+ctrX)*FT-room.x() : (p.z+ctrZ)*FT-room.y();
    return { mid, n, a, L:H(side) ? rw : rh, t, ctrX, ctrZ };
  }

  /* ---------------- the front view ---------------- */
  let face=null;              // { room, side, keep:{ pos, tgt } }
  function hideOthers(){
    const sc=SC(); if(!sc || !face) return;
    // other rooms' pieces, and this room's that stand away from the wall (a sofa, a pendant light, the other walls' units)
    const r=face.room, off=n=>({ T:n.y()-r.y(), B:r.y()+r.height()-n.y(), L:n.x()-r.x(), R:r.x()+r.width()-n.x() })[face.side];
    const away=n=>roomOf(n)!==r || (isMod(n) ? (wallOf(n)||{}).side!==face.side : off(n)>3.5*FT);
    sc.traverse(o=>{ const n=o.userData && o.userData.node; if(!n || !n.getLayer || !n.getLayer() || isRoom(n)) return; if(away(n)){ o.visible=false; o.userData.faceHid=true; } });
  }
  // no orbiting in the front view (a drag is an edit), and near enough to frame one wall; the dollhouse's own limits back after
  function lockOrbit(){ const c=CTL(); if(!c) return; c.enableRotate=!face; c.minDistance=face ? 1 : _layoutCenter().span*0.35; c.maxPolarAngle=face ? Math.PI*0.5 : Math.PI*0.492; }
  function aim(animate){
    const cam=CAM(), ctl=CTL(); if(!cam || !ctl || !face) return;
    const g=geo(face.room, face.side), Hh=typeof WALL_H==='number' ? WALL_H : 9, tan=Math.tan(THREE.MathUtils.degToRad(cam.fov/2));
    const dist=Math.max((Hh/2*1.15)/tan, (g.L/2*1.15)/(tan*(cam.aspect||1.5)));
    const tgt=g.mid.clone().setY(Hh/2), pos=tgt.clone().add(g.n.clone().multiplyScalar(dist));
    if(!animate){ cam.position.copy(pos); ctl.target.copy(tgt); ctl.update(); return; }
    const p0=cam.position.clone(), t0=ctl.target.clone(), T0=performance.now();
    const step=()=>{ const k=Math.min(1, (performance.now()-T0)/450), e=k<0.5 ? 2*k*k : 1-Math.pow(-2*k+2, 2)/2;
      cam.position.lerpVectors(p0, pos, e); ctl.target.lerpVectors(t0, tgt, e); ctl.update(); if(k<1) requestAnimationFrame(step); };
    requestAnimationFrame(step);
  }
  function enter(room, side){
    const cam=CAM(), ctl=CTL(); if(!cam || !ctl || walking()) return;
    if(!face) face={ keep:{ pos:cam.position.clone(), tgt:ctl.target.clone() } };
    face.room=room; face.side=side;
    // the pieces of other rooms come back first, then this room's others go
    const sc=SC(); sc.traverse(o=>{ if(o.userData && o.userData.faceHid){ o.visible=true; o.userData.faceHid=false; } });
    hideOthers(); lockOrbit(); aim(true); bar();
  }
  function leave(){
    if(!face) return; const k=face.keep; face=null;
    const sc=SC(); if(sc) sc.traverse(o=>{ if(o.userData && o.userData.faceHid){ o.visible=true; o.userData.faceHid=false; } });
    lockOrbit(); const cam=CAM(), ctl=CTL();
    if(k && cam && ctl){ const p0=cam.position.clone(), t0=ctl.target.clone(), T0=performance.now();
      const step=()=>{ const e=Math.min(1, (performance.now()-T0)/450); cam.position.lerpVectors(p0, k.pos, e); ctl.target.lerpVectors(t0, k.tgt, e); ctl.update(); if(e<1) requestAnimationFrame(step); }; requestAnimationFrame(step); }
    bar();
  }
  function turn(d){ if(!face) return; const i=ORDER.indexOf(face.side); enter(face.room, ORDER[(i+d+4)%4]); }
  // the scene is built again after every change (js/edit3d.js keeps the camera): the front view holds
  const _build=window.build3DScene;
  if(typeof _build==='function') window.build3DScene=function(){ const r=_build.apply(this, arguments);
    try{ if(face && (!face.room.getLayer || !face.room.getLayer())) face=null; if(face){ hideOthers(); } lockOrbit(); bind(); bar(); }catch(e){ console.warn('[face3d]', e); } return r; };
  // in the front view the walls between the camera and the wall faced go (other rooms' too), so the wall is seen whole
  const _cull=window.cullWalls;
  if(typeof _cull==='function') window.cullWalls=function(){ const r=_cull.apply(this, arguments);
    try{ if(face){ const sc=SC(), G=geo(face.room, face.side); (sc.userData.walls||[]).forEach(m=>{ if(m.position.clone().sub(G.mid).dot(G.n)>0.6) m.visible=false; });
      // and whatever hangs between (a pendant light, a fan): nothing nearer the camera than 4 ft out from the wall is drawn
      const cam=CAM(), d=cam.position.clone().sub(G.mid).dot(G.n), near=Math.max(0.1, d-4); if(Math.abs(cam.near-near)>0.05){ cam.near=near; cam.updateProjectionMatrix(); } }
      else { const cam=CAM(); if(cam && cam.near!==0.1){ cam.near=0.1; cam.updateProjectionMatrix(); } } }catch(e){} return r; };
  const _exit=window.exit3D;
  if(typeof _exit==='function') window.exit3D=function(){ face=null; if(barEl) barEl.style.display='none'; return _exit.apply(this, arguments); };

  /* ---------------- the buttons ---------------- */
  let barEl=null;
  const CSS=`#f3Bar{ position:absolute; z-index:7; left:50%; transform:translateX(-50%); bottom:64px; display:none; gap:6px; align-items:center; background:#fff; border:1px solid #e3e6ec; border-radius:12px; padding:5px; box-shadow:0 10px 28px -12px rgba(20,30,60,.45); font:13px Lato,Arial; }
  #f3Bar button{ border:1px solid #dfe3eb; background:#fff; border-radius:8px; padding:6px 11px; font:700 12.5px Lato,Arial; color:#284180; cursor:pointer; white-space:nowrap; }
  #f3Bar button.pri{ background:#284180; border-color:#284180; color:#fff; } #f3Bar span{ font-weight:700; color:#1b2230; padding:0 6px; white-space:nowrap; }
  #f3Bar small{ color:#646363; font-size:11.5px; padding-right:6px; white-space:nowrap; }
  #f3Tip{ position:absolute; z-index:8; pointer-events:none; background:#1b1d22; color:#fff; font:700 12px Lato,Arial; padding:5px 8px; border-radius:6px; display:none; white-space:nowrap; }`;
  const NAME={ T:'the top wall', B:'the bottom wall', L:'the left wall', R:'the right wall' };   // as the plan draws it
  function bar(){
    const box=BOX(); if(!box) return;
    if(!barEl || !box.contains(barEl)){
      if(!document.getElementById('f3Css')){ const st=document.createElement('style'); st.id='f3Css'; st.textContent=CSS; document.head.appendChild(st); }
      barEl=document.createElement('div'); barEl.id='f3Bar'; box.appendChild(barEl);
      ['pointerdown','pointerup','wheel','click'].forEach(t=>barEl.addEventListener(t, e=>e.stopPropagation()));
      barEl.addEventListener('click', e=>{ const b=e.target.closest('[data-f3]'); if(!b) return; const a=b.dataset.f3;
        if(a==='face'){ const w=wallOf(sel()); if(w) enter(w.room, w.side); } else if(a==='prev') turn(-1); else if(a==='next') turn(1); else if(a==='back') leave(); });
    }
    const n=sel(), w=n && !isRoom(n) ? wallOf(n) : null;
    // the one-wall view (js/wall_view.js) already looks square on at the wall: no second way in from there
    if(!on3D() || walking() || (!face && !w) || (!face && window.SCWallView && SCWallView.active())){ barEl.style.display='none'; return; }
    barEl.innerHTML=face
      ? `<button data-f3="prev" title="The room's next wall to the left">◀</button><span>${esc(face.room.getAttr('roomLabel')||'Room')}, ${NAME[face.side]}</span><button data-f3="next" title="The room's next wall to the right">▶</button><small>Drag a piece to move it, an edge to size it</small><button data-f3="back" class="pri">Back to 3D</button>`
      : `<button data-f3="face" class="pri" title="Turn the view square on to the wall this stands against, to move and size its pieces as on a drawing">⬚ Face this wall</button>`;
    barEl.style.display='flex';
  }
  const esc=s=>String(s==null?'':s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const _sel=window.selectNode;
  if(typeof _sel==='function') window.selectNode=function(){ const r=_sel.apply(this, arguments); try{ bar(); }catch(e){} return r; };

  /* ---------------- dragging on the wall ---------------- */
  let tip=null;
  function tipAt(x, y, text){ const box=BOX(); if(!box) return; if(!tip || !box.contains(tip)){ tip=document.createElement('div'); tip.id='f3Tip'; box.appendChild(tip); }
    if(!text){ tip.style.display='none'; return; } const b=box.getBoundingClientRect(); tip.textContent=text; tip.style.left=(x-b.left+14)+'px'; tip.style.top=(y-b.top-34)+'px'; tip.style.display='block'; }
  function ray(cx, cy){ const el=R().domElement, b=el.getBoundingClientRect(), rc=new THREE.Raycaster();
    rc.setFromCamera(new THREE.Vector2(((cx-b.left)/b.width)*2-1, -((cy-b.top)/b.height)*2+1), CAM()); return rc.ray; }
  function onWall(cx, cy, plane){ const p=new THREE.Vector3(); return ray(cx, cy).intersectPlane(plane, p) ? p : null; }
  function groupOf(n){ let g=null; const sc=SC(); sc.traverse(o=>{ if(!g && o.userData.node===n && o.parent===sc) g=o; }); return g; }
  // the wall a drag works on: the front view's, or the one-wall view's (js/wall_view.js), which already looks square on at it:
  // there a piece is moved and a unit sized by its edges the same way (PD, 14 Dec 2026, of the TV unit in the one-wall view:
  // "the moment I place the cursor on, trying to pull the left-side unit ... it just automatically becomes a mirror image")
  function fc(){ if(face) return face; const W=window.SCWallView && SCWallView.active() && SCWallView.current(); return W ? { room:W.room, side:W.side } : null; }
  // may this piece be dragged on the wall faced? a unit on it, or furniture within 3 ft of it
  function movable(n){
    if(!fc() || !n || !n.getLayer() || roomOf(n)!==fc().room) return false;
    const w=wallOf(n); if(!w || w.side!==fc().side) return false;
    if(isSku(n)){ const r=fc().room, d={ T:n.y()-r.y(), B:r.y()+r.height()-n.y(), L:n.x()-r.x(), R:r.x()+r.width()-n.x() }[fc().side]; return d<3*FT; }
    return isMod(n);
  }
  // what is under the pointer in the front view: the first piece of the design, past what the view clips away (the near
  // plane) and past lights and fittings that are no piece (js/edit3d.js hitAt stops at those)
  const shown=o=>{ for(let n=o; n; n=n.parent) if(n.visible===false) return false; return true; };
  // the unit under the pointer: a TV wall's part made of several units (two backdrop panels, two shelves) answers with the one
  // the pointer is over along the wall, so its edges are its own
  function pick(h, cx, cy){ if(!h) return null; let pa=h.obj; while(pa && !pa.userData.tvUnits) pa=pa.parent;
    const us=pa ? pa.userData.tvUnits.filter(u=>u.getLayer()) : []; if(us.length<2 || !fc()) return h.node;
    const G=geo(fc().room, fc().side), p=onWall(cx, cy, new THREE.Plane().setFromNormalAndCoplanarPoint(G.n, G.mid)); if(!p) return h.node;
    const at=p.dot(G.a); let best=h.node, bd=Infinity;
    us.forEach(u=>{ const b=box3(u); if(!b) return; const lo=Math.min(b.min.dot(G.a), b.max.dot(G.a)), hi=Math.max(b.min.dot(G.a), b.max.dot(G.a)), dd=at<lo ? lo-at : at>hi ? at-hi : 0; if(dd<bd){ bd=dd; best=u; } });
    return best; }
  function hit(cx, cy){
    const el=R().domElement, b=el.getBoundingClientRect(), rc=new THREE.Raycaster(), cam=CAM();
    rc.setFromCamera(new THREE.Vector2(((cx-b.left)/b.width)*2-1, -((cy-b.top)/b.height)*2+1), cam); rc.near=cam.near;
    for(const h of rc.intersectObjects(SC().children, true)){ const o=h.object; if(!shown(o) || o.userData.ui) continue;
      let n=o; while(n && !n.userData.node && !n.userData.room) n=n.parent; if(!n || !n.userData.node) continue;
      return { node:n.userData.node, obj:o }; }
    return null;
  }
  // the box a drag's edges are read from: a piece's own, or a wardrobe's whole run (its boxes, lofts, fillers and panels)
  function box3(n){ const bb=new THREE.Box3(), parts=isWr(n) ? SCWardrobeExtend.run(n).parts : [n];
    parts.forEach(p=>{ const g=groupOf(p); if(g) bb.union(new THREE.Box3().setFromObject(g)); }); return bb.isEmpty() ? null : bb; }
  // a piece of a wardrobe run (its boxes, lofts, fillers, side panels): SCWardrobeExtend.run also reads other runs
  const isWr=n=>!!(window.SCWardrobeExtend && isMod(n) && (((MODULES[n.getAttr('modType')]||{}).hl||{}).group==='Wardrobe') && SCWardrobeExtend.run(n));
  let drag=null, bound=null;
  function bind(){
    const el=R() && R().domElement; if(!el || bound===el) return; bound=el;
    el.addEventListener('pointerdown', e=>{
      if(!fc() || e.button!==0 || walking() || !window.SC3DEdit) return;
      const h=hit(e.clientX, e.clientY), n=pick(h, e.clientX, e.clientY); if(!movable(n)) return;
      e.stopImmediatePropagation(); e.preventDefault();
      const G=geo(fc().room, fc().side), grp=groupOf(n), bb=box3(n);
      // the wall's own plane, moved out to the piece's front
      const plane=new THREE.Plane().setFromNormalAndCoplanarPoint(G.n, G.mid);
      if(bb){ const front=Math.max(...[bb.min, bb.max].map(v=>v.clone().sub(G.mid).dot(G.n))); plane.setFromNormalAndCoplanarPoint(G.n, G.mid.clone().add(G.n.clone().multiplyScalar(front))); }
      const p0=onWall(e.clientX, e.clientY, plane); if(!p0) return;
      // an edge: within a sixth of its width (at most 1 ft) of its left or right end, for a unit made in more than one width
      let edge=null;
      if(bb && isMod(n) && !locked()){ const lo=Math.min(bb.min.dot(G.a), bb.max.dot(G.a)), hi=Math.max(bb.min.dot(G.a), bb.max.dot(G.a)), at=p0.dot(G.a), k=Math.min(1, (hi-lo)/6);
        const sized=isWr(n) || (window.SCUnitSize && SCUnitSize.range(n, 'w') && SCUnitSize.range(n, 'w').max>SCUnitSize.range(n, 'w').min);
        if(sized){ if(at-lo<k) edge='lo'; else if(hi-at<k) edge='hi'; } }
      // everything drawn for it: its own model, and a TV wall's part it makes (js/tv_wall_3d.js), moved together as it is dragged
      const views=[]; SC().traverse(o=>{ if(o.userData.node===n && o.parent) views.push({ o, w:o.getWorldPosition(new THREE.Vector3()), p:o.position.clone() }); });
      // a TV wall's part made of several units (the panel behind the TV as two backdrop panels): they move together
      let pa=h.obj; while(pa && !pa.userData.tvUnits) pa=pa.parent; const units=pa && !edge ? pa.userData.tvUnits.filter(u=>u.getLayer()) : null;
      if(units) units.forEach(u=>{ if(u!==n) SC().traverse(o=>{ if(o.userData.node===u && o.parent) views.push({ o, w:o.getWorldPosition(new THREE.Vector3()), p:o.position.clone() }); }); });
      drag={ n, grp, G, plane, p0, edge, x0:e.clientX, y0:e.clientY, moved:false, views, bb, ghost:null, units, obj:h && h.obj };
      if(!edge && !(units && units.length>1)) try{ drag.reach=reach(n); }catch(_){ drag.reach=null; }
      try{ el.setPointerCapture(e.pointerId); }catch(_){}
    }, true);
    el.addEventListener('pointermove', e=>{
      if(!drag){ if(fc() && !walking()){ const h=hit(e.clientX, e.clientY), n=pick(h, e.clientX, e.clientY); el.style.cursor=movable(n) ? (edgeNear(n, e) ? 'ew-resize' : 'grab') : ''; } return; }
      e.stopImmediatePropagation();
      if(!drag.moved && Math.hypot(e.clientX-drag.x0, e.clientY-drag.y0)<5) return;
      if(locked()){ tipAt(e.clientX, e.clientY, 'The quotation is locked: unlock it to change the design'); return; }
      drag.moved=true; const p=onWall(e.clientX, e.clientY, drag.plane); if(!p) return;
      const d=p.clone().sub(drag.p0), da=d.dot(drag.G.a), dy=isSku(drag.n) ? d.y : 0;
      if(drag.edge){ show(drag, da); tipAt(e.clientX, e.clientY, sizeText(drag, da)); return; }
      const K=clampTo(drag.reach, da), db=K.da;
      const dv=drag.G.a.clone().multiplyScalar(db).add(new THREE.Vector3(0, dy, 0)); drag.views.forEach(v=>{ v.o.position.copy(v.o.parent.worldToLocal(v.w.clone().add(dv))); });
      tipAt(e.clientX, e.clientY, K.at ? `As far as it goes: ${K.at} is in the way${offTv(drag.reach, db)}`
        : `${MM(Math.abs(db))} mm ${db<0 ? 'one way' : 'the other way'}${dy ? `, ${MM(Math.abs(dy))} mm ${dy>0 ? 'up' : 'down'}` : ''}${offTv(drag.reach, db)}`);
    }, true);
    el.addEventListener('pointerup', e=>{
      if(!drag) return; e.stopImmediatePropagation(); const D=drag; drag=null; tipAt(0, 0, null); if(D.ghost){ SC().remove(D.ghost); D.ghost=null; }
      if(!D.moved){ if(window.SCTvEdit3D) try{ SCTvEdit3D.pick(D.obj); }catch(_){} selectNode(D.n); if(typeof renderProps==='function') renderProps(); if(window.SC3DEdit) SC3DEdit.show(); bar(); return; }                  // a click: select, as ever
      const back=()=>D.views.forEach(v=>v.o.position.copy(v.p));
      if(locked()){ back(); return; }
      const p=onWall(e.clientX, e.clientY, D.plane); if(!p){ back(); return; }
      const d=p.clone().sub(D.p0), da=d.dot(D.G.a);
      const K=D.edge ? { da, at:null } : clampTo(D.reach, da);
      const S3=window.SCStack, bk=K.at ? (K.da<=D.reach.min+1e-6 ? D.reach.loU : D.reach.hiU) : null, offer=bk && S3 ? S3.offerHtml(bk, D.n) : '';
      if(K.at && Math.abs(K.da)*304.8<5){ back(); toast(`It can't go that way: ${esc(K.at)} is in the way.${offer || ' Move or narrow that first.'}`, 9000); return; }
      if(K.at) toast(`Moved as far as it goes: ${esc(K.at)} is in the way${offTv(D.reach, K.da)}.${offer}`, 9000);
      try{ if(D.edge) resize(D, da); else move(D, K.da, isSku(D.n) ? d.y : 0); }catch(err){ console.warn('[face3d]', err); if(window.SC3DEdit) SC3DEdit.refresh(); }
    }, true);
  }
  function edgeNear(n, e){ if(!isMod(n) || locked()) return false; const G=geo(fc().room, fc().side), bb=box3(n); if(!bb) return false;
    const front=Math.max(...[bb.min, bb.max].map(v=>v.clone().sub(G.mid).dot(G.n))), pl=new THREE.Plane().setFromNormalAndCoplanarPoint(G.n, G.mid.clone().add(G.n.clone().multiplyScalar(front)));
    const p=onWall(e.clientX, e.clientY, pl); if(!p) return false; const lo=Math.min(bb.min.dot(G.a), bb.max.dot(G.a)), hi=Math.max(bb.min.dot(G.a), bb.max.dot(G.a)), at=p.dot(G.a), k=Math.min(1, (hi-lo)/6);
    const r=window.SCUnitSize && SCUnitSize.range(n, 'w'); if(!isWr(n) && !(r && r.max>r.min)) return false; return at-lo<k || hi-at<k; }

  /* ---------------- what a drag does ---------------- */
  // a unit's span along the wall, in plan px from the room's corner
  function spanOf(n){ if(isWr(n)){ const R=SCWardrobeExtend.run(n); return [R.a, R.b]; } const r=fc().room, w=n.getAttr('wft')*FT, c=H(fc().side) ? n.x()-r.x() : n.y()-r.y(); return [c-w/2, c+w/2]; }
  // which plan end a 3D end is: the 3D's along axis and the plan's run the same way (x for the top and bottom walls, y for the sides)
  function edgeWant(D, da){
    const [a0, b0]=spanOf(D.n), lo=D.edge==='lo', fixed=lo ? b0 : a0, moved=(lo ? a0 : b0)+da*FT;
    const st=((isWr(D.n) ? SCWardrobeExtend.free(fc().room, fc().side, SCWardrobeExtend.run(D.n).parts) : freeAlong(D.n, fc().room, fc().side).free).find(([p, q])=>(a0+b0)/2>=p-1 && (a0+b0)/2<=q+1)) || [a0, b0];
    let e=Math.max(st[0], Math.min(st[1], moved)); const held=Math.abs(e-moved)>1;
    let mm=Math.round(Math.abs(e-fixed)/FT*304.8);
    const def=MODULES[D.n.getAttr('modType')]||{}, r=window.SCUnitSize && SCUnitSize.range(D.n, 'w');
    if(r && !isWr(D.n)){ const s=window.HL_SNAP_W ? HL_SNAP_W(def, mm, mm>Math.round(D.n.getAttr('wft')*304.8) && held ? 'down' : undefined) : mm; mm=Math.max(r.min, Math.min(r.max, s||mm)); }
    e=fixed+(lo ? -1 : 1)*mm/304.8*FT;
    return { a:Math.min(e, fixed), b:Math.max(e, fixed), mm, held, r };
  }
  function sizeText(D, da){ const w=edgeWant(D, da), sp=spanOf(D.n), now=Math.round((sp[1]-sp[0])/FT*304.8);
    return `${w.mm} mm${w.mm!==now ? ` (was ${now})` : ''}${w.held ? ' · as far as the clear wall goes' : ''}${w.r && !isWr(D.n) && (w.mm===w.r.min || w.mm===w.r.max) ? ` · made ${w.r.min} to ${w.r.max}` : ''}`; }
  function show(D, da){
    const sc=SC(); if(D.ghost){ sc.remove(D.ghost); D.ghost=null; } if(!D.bb) return;
    const w=edgeWant(D, da), G=D.G, r=fc().room, toA=t=>(H(fc().side) ? (r.x()+t)/FT-G.ctrX : (r.y()+t)/FT-G.ctrZ);
    const a=toA(w.a), b=toA(w.b), size=D.bb.getSize(new THREE.Vector3()), c=D.bb.getCenter(new THREE.Vector3()), len=b-a;
    const geo3=H(fc().side) ? new THREE.BoxGeometry(len, size.y+0.04, size.z+0.04) : new THREE.BoxGeometry(size.x+0.04, size.y+0.04, len);
    const m=new THREE.Mesh(geo3, new THREE.MeshBasicMaterial({ color:0xE71C24, transparent:true, opacity:0.18, depthWrite:false }));
    const ed=new THREE.LineSegments(new THREE.EdgesGeometry(geo3), new THREE.LineBasicMaterial({ color:0xE71C24, depthTest:false, transparent:true }));
    const g=new THREE.Group(); g.add(m, ed); g.userData.ui=true; g.position.copy(c); if(H(fc().side)) g.position.x=(a+b)/2; else g.position.z=(a+b)/2;
    ed.renderOrder=999; sc.add(g); D.ghost=g;
  }
  function done(n){ if(typeof updateSummary==='function') updateSummary(); layer.batchDraw(); if(window.SCHomes && SCHomes.changed) SCHomes.changed();
    if(n && n.getLayer && n.getLayer()) selectNode(n); if(window.SC3DEdit) SC3DEdit.refresh(); }
  // how far a unit can go along its wall before it meets the next unit, a door or the wall's end, and what that is, so a drag
  // stops where it will land and says why (PD, 14 Dec 2026, the TV console against the tall shelf: "I'm trying to move the base
  // to the centre of the TV, but it's not applying ... we will never be able to unless we don't know exactly what's wrong").
  // Before, the piece followed the cursor past the shelf and went back to the nearest clear place on release, saying nothing.
  // A TV's console also says how far it is off the TV's centre
  function reach(n){
    if(!isMod(n) || isWr(n) || typeof freeAlong!=='function') return null;
    const room=fc().room, side=fc().side, h=H(side), rx=room.x(), ry=room.y(), along=g=>h ? g.x()-rx : g.y()-ry;
    const c=along(n), w=n.getAttr('wft')*FT, { free, L, inset }=freeAlong(n, room, side);
    const f=free.find(([a, b])=>a<=c-w/2+1 && b>=c+w/2-1); if(!f) return null;
    const tag=g=>{ try{ const r=window.SCWallDetail && SCWallDetail.rows().find(x=>x.n===g); return r && r.tag ? r.tag+' ' : ''; }catch(_){ return ''; } };
    const name=g=>{ const d=MODULES[g.getAttr('modType')]||{}; return tag(g)+String(d.n||'a unit').replace(/\s*\(.*$/, '').split(/\s+/).slice(0, 5).join(' '); };
    const unitAt=end=>layer.find('.modular').find(g=>g!==n && roomOf(g)===room && modSide(g)===side && Math.abs(along(g)-(end<c ? end-g.getAttr('wft')*FT/2 : end+g.getAttr('wft')*FT/2))<3) || null;
    const by=end=>{ if(Math.abs(end-inset)<2 || Math.abs(end-(L-inset))<2) return 'the end of the wall';
      const u=unitAt(end); return u ? `the ${name(u)}` : 'a door or its swing'; };
    const tv=layer.find('.sku').find(k=>roomOf(k)===room && /(^|_)tv(_|$)/i.test(k.getAttr('skuId')||'') && Math.abs((h ? k.y()-(side==='T' ? ry : ry+room.height()) : k.x()-(side==='L' ? rx : rx+room.width())))<2.5*FT);
    const role=(((MODULES[n.getAttr('modType')]||{}).hl||{}).role||'')+' '+((MODULES[n.getAttr('modType')]||{}).n||'');
    return { min:(f[0]+w/2-c)/FT, max:(f[1]-w/2-c)/FT, lo:by(f[0]), hi:by(f[1]), loU:unitAt(f[0]), hiU:unitAt(f[1]), tv:tv && /tv|entertain|console/i.test(role) ? (along(tv)-c)/FT : null };
  }
  const clampTo=(R, da)=>!R ? { da, at:null } : da<R.min ? { da:R.min, at:R.lo } : da>R.max ? { da:R.max, at:R.hi } : { da, at:null };
  const offTv=(R, da)=>R && R.tv!=null ? (Math.abs(R.tv-da)*304.8<10 ? ' · centred under the TV' : ` · ${MM(Math.abs(R.tv-da))} mm off the TV's centre`) : '';
  function move(D, da, dy){
    const n=D.n, px=da*FT;
    if(isMod(n) && D.units && D.units.length>1){
      // the units of one part, the one leading the way first, each seated as a drag on the plan seats it
      const al=u=>H(fc().side) ? u.x() : u.y(), us=D.units.slice().sort((p, q)=>(al(q)-al(p))*Math.sign(px));
      const lead=us[0], was=al(lead);
      lead._exact=true; try{ lead.fire('dragstart', {}, true); lead.position(H(fc().side) ? { x:lead.x()+px, y:lead.y() } : { x:lead.x(), y:lead.y()+px }); lead.fire('dragmove', {}, true); lead.fire('dragend', {}, true); } finally{ lead._exact=false; }
      const got=al(lead)-was;   // as far as the leading unit was seated, the rest the same, so the part keeps its joints
      us.slice(1).forEach(u=>{ u.position(H(fc().side) ? { x:u.x()+got, y:u.y() } : { x:u.x(), y:u.y()+got }); if(typeof redrawModule==='function') try{ redrawModule(u); }catch(e){} });
      if(typeof clearSnapGuides==='function') clearSnapGuides();
      done(null); return;
    }
    if(isMod(n)){
      // as a drag on the plan: its own dragstart, the move, its dragmove and dragend (seated on the wall, or back with why;
      // a wardrobe moves whole and is made to the stretch)
      // exactly as far as it was dragged: the plan's edge snap is for a hand on the plan (a move inside its reach was pulled back)
      n._exact=true; try{ n.fire('dragstart', {}, true);
        n.position(H(fc().side) ? { x:n.x()+px, y:n.y() } : { x:n.x(), y:n.y()+px });
        n.fire('dragmove', {}, true); n.fire('dragend', {}, true); } finally{ n._exact=false; }
      if(typeof clearSnapGuides==='function') clearSnapGuides();
      done(null); return;
    }
    n.position(H(fc().side) ? { x:n.x()+px, y:n.y() } : { x:n.x(), y:n.y()+px });
    if(dy){ const m=Math.max(0, (n.getAttr('mountFt')||0)+dy), ceil=typeof WALL_H==='number' ? WALL_H : 9, h=((SKUS[n.getAttr('skuId')]||{}).h)||0;
      n.setAttr('mountFt', Math.round(Math.min(m, Math.max(0, ceil-h))*304.8/10)*10/304.8); n.setAttr('mountByHand', true); }
    if(typeof updateSelLabel==='function') updateSelLabel(); done(n);
  }
  function resize(D, da){
    const n=D.n, w=edgeWant(D, da), now=Math.round(n.getAttr('wft')*304.8);
    if(isWr(n)){ SCWardrobeExtend.extend(n, D.edge==='lo' ? w.a : w.b, D.edge==='lo' ? 'a' : 'b'); done(null); return; }
    // held by a unit that could stand on this one (js/stack.js): offered, so this one can run on under it
    let offer=''; if(w.held && window.SCStack) try{ const R=reach(n), bk=R ? (D.edge==='lo' ? R.loU : R.hiU) : null; if(bk) offer=SCStack.offerHtml(bk, n); }catch(_){}
    if(w.mm===now){ toast(`Kept at ${now} mm${w.held ? ': that is as far as the clear wall goes.' : '.'}${offer}`, offer ? 9000 : 3500); if(window.SC3DEdit) SC3DEdit.refresh(); return; }
    // the new span in the unit's own frame along its wall (js/unit_tools.js spanTo), its units made to it following
    const r=fc().room, P=t=>H(fc().side) ? { x:r.x()+t, y:n.y() } : { x:n.x(), y:r.y()+t }, rot=n.rotation()*Math.PI/180, ax=Math.cos(rot), ay=Math.sin(rot);
    const A=P(w.a), B=P(w.b), ta=A.x*ax+A.y*ay, tb=B.x*ax+B.y*ay;
    // a kitchen unit: the run's fillers worked out again after, as the width box does (js/unit_tools.js setWidth)
    const snap=window.HL_KITCHEN_BEFORE ? HL_KITCHEN_BEFORE(n) : null;
    SCUnitSize.span(n, Math.min(ta, tb), Math.max(ta, tb));
    const refill=snap && window.HL_KITCHEN_REFILL ? HL_KITCHEN_REFILL(snap, n) : '', got=n.getLayer() ? Math.round(n.getAttr('wft')*304.8) : w.mm;
    toast(`${esc((MODULES[n.getAttr('modType')]||{}).n || 'The unit')} made ${got} mm wide (was ${now})${w.held ? ', as far as the clear wall goes' : ''}${refill ? `. In the run, ${refill}` : ''}. Ctrl+Z undoes it.${offer}`, offer ? 9000 : 6000);
    done(n);
  }

  // the bar follows the 3D view's coming and going
  const _enter=window.enter3D;
  if(typeof _enter==='function') window.enter3D=function(){ const r=_enter.apply(this, arguments); try{ bind(); bar(); }catch(e){} return r; };
  window.SCFace3D={ enter, leave, turn, on:()=>face ? { room:face.room, side:face.side } : null, wallOf, hit, movable, bound:()=>bound };
})();
