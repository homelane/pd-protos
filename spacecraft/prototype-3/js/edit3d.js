/* ===================== SpaceCraft Canvas: change the design in 3D =====================
   Select a unit or a piece of furniture in the 3D view (the dollhouse or the walkthrough) and change it there:
   - Click it: it is outlined in 3D and selected in the plan too, so the panel on the right shows it as always.
     In the walkthrough a click on a unit or a piece selects it; a click on the floor or a wall still walks there.
     In the dollhouse a click on a floor or a wall selects that room (its paint and services).
   - A card beside it: its name, size and price, and what can be done to it, there and then:
       Replace   the catalogue's alternates (js/unit_tools.js), best first, each with its size, price difference and
                 whether it fits; one click swaps it in place
       Finish    a unit's shutter finish
       Duplicate a copy beside it; Delete
     A room gets its paint shades and wallpapers, one click each.
   - The view stays where it is. A change rebuilds the 3D scene with the camera where it was, and the walkthrough
     goes on from the same spot (before, any change sent the walk back to the dollhouse and the camera home). A change
     made anywhere else (the plan, the panel, design chat) shows in 3D the same way, within a moment.
   - Esc or a click on nothing lets go. A locked quotation shows what is selected but changes nothing.
   Ctrl+Z undoes any of it (js/unit_tools.js). Loaded after js/view3d.js, js/walk3d.js, js/light3d.js, js/unit_tools.js,
   js/finder.js. */
(function(){
  const esc=s=>String(s==null?'':s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const inr=n=>'₹'+Math.round(Math.abs(n)).toLocaleString('en-IN');
  const MM=ft=>Math.round((ft||0)*304.8);
  const R=()=>typeof v3_renderer!=='undefined' ? v3_renderer : null, SC=()=>typeof v3_scene!=='undefined' ? v3_scene : null,
    CAM=()=>typeof v3_cam!=='undefined' ? v3_cam : null, CTL=()=>typeof v3_controls!=='undefined' ? v3_controls : null, BOX=()=>typeof v3_container!=='undefined' ? v3_container : null;
  const on3D=()=>{ const b=document.getElementById('v3d'); return !!(b && b.classList.contains('on') && SC() && BOX() && BOX().style.display!=='none'); };
  const walking=()=>!!(window.Walk3D && Walk3D.active && Walk3D.active());
  const locked=()=>!!(window.SCLock && SCLock.locked());
  const sel=()=>(typeof selected!=='undefined' && selected && selected.getLayer && selected.getLayer()) ? selected : null;
  const isMod=n=>!!(n && n.hasName && n.hasName('modular')), isSku=n=>!!(n && n.hasName && n.hasName('sku')), isRoom=n=>!!(n && n.hasName && n.hasName('room'));

  /* ---------------- what a click hits ---------------- */
  const shown=o=>{ for(let n=o; n; n=n.parent) if(n.visible===false) return false; return true; };
  function hitAt(cx, cy, cam){
    const el=R() && R().domElement, sc=SC(); if(!el || !sc || !cam) return null;
    const b=el.getBoundingClientRect(), rc=new THREE.Raycaster();
    rc.setFromCamera(new THREE.Vector2(((cx-b.left)/b.width)*2-1, -((cy-b.top)/b.height)*2+1), cam);
    let glass=null;
    for(const h of rc.intersectObjects(sc.children, true)){
      const o=h.object; if(!shown(o) || o.userData.ui) continue;
      const m=Array.isArray(o.material) ? o.material[0] : o.material; if(m && m.transparent && m.opacity<0.5){ if(!glass) glass=o; continue; }   // glass: look through it (but a glass shutter is still a part)
      let n=o; while(n && !n.userData.node && !n.userData.room) n=n.parent;
      if(!n) return null;                                                                // something else stands in front
      return { node:n.userData.node || null, room:n.userData.room || null, obj:o, glass };
    }
    return null;
  }
  // a click in 3D: true when it selected something (the walk then doesn't walk)
  function click(cx, cy, cam, inWalk){
    if(!on3D()) return false;
    if(window.SCOpen && SCOpen.click(cx, cy, cam || CAM())) return true;            // Click to open is on: a front opens or closes (js/open3d.js)
    const h=hitAt(cx, cy, cam || CAM());
    if(window.SCTvEdit3D) try{ SCTvEdit3D.pick(h && h.obj); }catch(e){}                  // a part of a laid TV wall (js/tv_wall_edit3d.js)
    if(h && h.node && h.node.getLayer()){
      if(h.node===sel() && window.SCSelect && window.SCOpen && SCOpen.frontOf){                 // the selected unit again: one drawer or shutter of it
        const f=(h.glass && SCOpen.frontOf(h.glass)) || SCOpen.frontOf(h.obj);
        if(f){ open=null; SCSelect.setPart(h.node, f); show(); return true; }
        if(SCSelect.part()){ SCSelect.clear(); show(); return true; }                          // its body: back to the whole unit
      }
      choose(h.node); return true; }
    // a column, beam or wall step (js/structure.js): picked, its figures on the card, in the walk too
    if(h && h.room && h.room.getLayer() && h.obj.userData.structId && window.SCStructure && !locked()){ SCStructure.pick(h.room, h.obj.userData.structId); choose(h.room); return true; }
    if(window.SCStructure && SCStructure.picked()) SCStructure.pick(SCStructure.picked().room, null);
    if(inWalk) return false;
    if(h && h.room && h.room.getLayer()){ choose(h.room); return true; }
    selectNode(null); return true;
  }
  function choose(n){ open=null; selectNode(n); if(typeof renderProps==='function') renderProps(); show(); }
  // the dollhouse: a click (not a drag to orbit) picks
  let down=null, bound=null;
  function bind(){
    const el=R() && R().domElement; if(!el || bound===el) return; bound=el;
    el.addEventListener('pointerdown', e=>{ if(e.button===0) down={ x:e.clientX, y:e.clientY, t:performance.now() }; });
    el.addEventListener('pointerup', e=>{ const d=down; down=null; if(!d || walking() || e.button!==0) return;
      if(Math.hypot(e.clientX-d.x, e.clientY-d.y)<5 && performance.now()-d.t<500) click(e.clientX, e.clientY, CAM(), false); });
  }

  /* ---------------- the outline ---------------- */
  function groupOf(n){ let g=null; const sc=SC(); if(!sc || !n) return null;
    sc.traverse(o=>{ if(g) return; if(isRoom(n) ? (o.userData.room===n && o.geometry && o.geometry.parameters && o.geometry.parameters.height===0.1) : o.userData.node===n) g=o; }); return g; }
  function clearMarks(){ const sc=SC(); if(!sc) return; sc.children.filter(c=>c.userData.ui).forEach(c=>{ sc.remove(c); c.traverse(o=>{ if(o.geometry) o.geometry.dispose(); }); }); }
  let anchor=null;
  function highlight(){
    clearMarks(); anchor=null; const sc=SC(), n=sel(); if(!sc || !n) return;
    const po=window.SCSelect && SCSelect.obj(), g=po || groupOf(n); if(!g) return;
    const bb=new THREE.Box3().setFromObject(g); if(bb.isEmpty()) return;
    if(isRoom(n)){ bb.min.y=0; bb.max.y=0.06; }
    const size=bb.getSize(new THREE.Vector3()), c=bb.getCenter(new THREE.Vector3()), grp=new THREE.Group(); grp.userData.ui=true;
    const pad=isRoom(n) ? 0 : po ? 0.02 : 0.06, geo=new THREE.BoxGeometry(size.x+pad, size.y+pad, size.z+pad);
    const fill=new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color:0x284180, transparent:true, opacity:isRoom(n) ? 0.12 : po ? 0.16 : 0.07, depthWrite:false }));
    const edge=new THREE.LineSegments(new THREE.EdgesGeometry(geo), new THREE.LineBasicMaterial({ color:0xE71C24, depthTest:false, transparent:true }));
    edge.renderOrder=999; fill.position.copy(c); edge.position.copy(c); grp.add(fill, edge);
    grp.traverse(o=>{ o.layers.enable(1); o.userData.ui=true; }); sc.add(grp);                   // seen by the walk's camera too
    anchor=new THREE.Vector3(c.x, bb.max.y, c.z);
  }

  /* ---------------- the card beside it ---------------- */
  let card=null, open=null;
  const CSS=`
  #e3Card.e3-docked{ position:static !important; width:auto !important; max-height:none !important; box-shadow:none; border:none; border-bottom:1px solid #e3e6ec; border-radius:0; margin:-2px -4px 10px; }
  #e3Card{ position:absolute; z-index:6; width:286px; background:#fff; border:1px solid #e3e6ec; border-radius:13px; box-shadow:0 16px 40px -14px rgba(20,30,60,.5); font:13px Lato,Arial; color:#1b2230; display:none; }
  #e3Card .e3-h{ display:flex; gap:8px; align-items:flex-start; padding:10px 11px 8px; }
  #e3Card .e3-h b{ display:block; font-size:13px; line-height:1.3; } #e3Card .e3-h small{ display:block; color:#4a4f59; font-size:11.5px; margin-top:2px; }
  #e3Card .e3-x{ margin-left:auto; border:none; background:#f1f3f7; color:#4a4f59; border-radius:7px; width:24px; height:24px; cursor:pointer; flex:none; font-size:14px; line-height:1; }
  #e3Card .e3-a{ display:flex; gap:5px; padding:0 11px 10px; flex-wrap:wrap; }
  #e3Card .e3-a button{ border:1px solid #dfe3eb; background:#fff; border-radius:8px; padding:6px 9px; font:700 12px Lato,Arial; color:#284180; cursor:pointer; }
  #e3Card .e3-a button.on{ background:#284180; border-color:#284180; color:#fff; } #e3Card .e3-a button.del{ color:#b3261e; } #e3Card .e3-a button:disabled{ opacity:.4; cursor:default; }
  #e3Card .e3-l{ border-top:1px solid #eef0f4; max-height:260px; overflow:auto; }
  #e3Card .e3-r{ display:flex; align-items:center; gap:9px; width:100%; border:none; border-bottom:1px solid #f2f3f6; background:#fff; padding:7px 11px; cursor:pointer; text-align:left; font:inherit; color:#1b2230; }
  #e3Card .e3-r:hover{ background:#f5f8fe; } #e3Card .e3-r.no{ opacity:.7; }
  #e3Card .e3-t{ width:38px; height:32px; flex:none; border-radius:6px; background:#f4f5f7; display:grid; place-items:center; overflow:hidden; } #e3Card .e3-t svg{ width:36px; height:30px; } #e3Card .e3-t img{ max-width:38px; max-height:32px; }
  #e3Card .e3-n{ flex:1; min-width:0; font-size:12px; font-weight:700; line-height:1.3; } #e3Card .e3-n small{ display:block; font-weight:500; color:#4a4f59; font-size:11px; }
  #e3Card .e3-p{ font-size:11.5px; font-weight:800; white-space:nowrap; } #e3Card .e3-p.up{ color:#b3261e; } #e3Card .e3-p.dn{ color:#1d6b43; }
  #e3Card .e3-g{ display:inline-block; font-size:9.5px; font-weight:800; border-radius:4px; padding:0 4px; background:#E71C24; color:#fff; margin-left:4px; }
  #e3Card .e3-sw{ display:grid; grid-template-columns:repeat(6, 1fr); gap:6px; padding:10px 11px; }
  #e3Card .e3-sw button{ height:30px; border-radius:7px; border:2px solid #fff; box-shadow:0 0 0 1px #dfe3eb; cursor:pointer; padding:0; }
  #e3Card .e3-sw button.on{ box-shadow:0 0 0 2px #284180; }
  #e3Card .e3-note{ padding:8px 11px 10px; font-size:11.5px; color:#646363; line-height:1.45; border-top:1px solid #eef0f4; }
  #e3Card .e3-more{ padding:0 11px 11px; display:flex; flex-direction:column; gap:6px; }
  #e3Card .e3-more span{ font-size:11.5px; color:#646363; }
  #e3Card .e3-more button{ border:1px solid #284180; background:#284180; color:#fff; border-radius:9px; padding:8px 10px; font:700 12.5px Lato,Arial; cursor:pointer; text-align:left; }
  #e3Card .e3-more button small{ display:block; font-weight:400; font-size:11px; opacity:.85; margin-top:2px; }`;
  // with the design chat open, the card sits at the top of what is selected, in the chat's column (js/lean_side.js), not
  // over the 3D: one place for what you click (PD, 15 Dec 2026)
  const slot=()=>document.querySelector('#scChatDock #scSelCard');
  function mount(){
    const box=BOX(); if(!box) return null; const sl=slot(), host=sl || box;
    if(card && host.contains(card)){ card.classList.toggle('e3-docked', !!sl); return card; }
    if(card){ if(sl) sl.prepend(card); else box.appendChild(card); card.classList.toggle('e3-docked', !!sl); return card; }
    if(!document.getElementById('e3Css')){ const st=document.createElement('style'); st.id='e3Css'; st.textContent=CSS; document.head.appendChild(st); }
    card=document.createElement('div'); card.id='e3Card'; if(sl) sl.prepend(card); else box.appendChild(card); card.classList.toggle('e3-docked', !!sl);
    ['pointerdown','pointerup','wheel','keydown','click'].forEach(t=>card.addEventListener(t, e=>e.stopPropagation()));
    card.addEventListener('click', e=>{ const b=e.target.closest('[data-e3]'); if(!b || b.disabled) return; act(b.dataset.e3, b.dataset.v); });
    return card;
  }
  const thumb=a=>a.icon ? a.icon : a.img ? `<img src="${a.img}" alt="" loading="lazy">` : '';
  function nameOf(n){ if(isMod(n)){ const d=MODULES[n.getAttr('modType')]||{}; return (d.hl && d.hl.name) || d.n || 'Unit'; } if(isSku(n)) return n.getAttr('skuName') || 'Piece'; return n.getAttr('roomLabel') || 'Room'; }
  function lineOf(n){
    if(isRoom(n)) return `${Math.round(n.width()/FT*n.height()/FT)} sq ft · paint and services in the panel`;
    const w=isMod(n) ? MM(n.getAttr('wft')) : MM((SKUS[n.getAttr('skuId')]||{}).w), d=isMod(n) ? MM(n.getAttr('dft'))-(n.getAttr('dft') && !(MODULES[n.getAttr('modType')]||{}).v3 && ((MODULES[n.getAttr('modType')]||{}).hl||{}).counter_top && window.SCV3_FRONT_GAP && window.SCV3 && SCV3.on ? SCV3_FRONT_GAP(MODULES[n.getAttr('modType')]) : 0) : MM((SKUS[n.getAttr('skuId')]||{}).d);   // a V2 base unit's depth to its front, as V3's (js/v3_units.js)
    const p=n.getAttr('prop') && !n.getAttr('accepted') ? 'styling, not quoted' : (n.getAttr('price') ? inr(n.getAttr('price')) : '');
    return [w ? `${w} × ${d} mm` : '', p, isSku(n) && !n.getAttr('prop') && !n.getAttr('accepted') ? 'an option, not in the price' : isSku(n) && n.getAttr('accepted') ? 'in the quote' : ''].filter(Boolean).join(' · ');
  }
  function show(){
    if(window.SCSelect) SCSelect.render();
    const n=sel(); if(!on3D() || !n){ if(card) card.style.display='none'; clearMarks(); return; }
    if(!mount()) return; highlight();
    const pi=window.SCSelect && SCSelect.info();
    if(pi){ showPart(n, pi); return; }
    // a part of a TV wall laid from the builder: that part's edits, checked and laid again (js/tv_wall_edit3d.js)
    if(window.SCTvEdit3D && SCTvEdit3D.covers(n)){ card.classList.remove('uc-wide'); card.innerHTML=SCTvEdit3D.html(n); card.style.display='block'; follow(); return; }
    // a kitchen unit: every control for it on this card (js/unit_card.js; PD, 11 Dec 2026: "Either I get all the controls
    // at the side, or I would rather get all the controls here itself")
    card.classList.toggle('uc-wide', !!(window.SCUnitCard && SCUnitCard.covers(n)));
    // with the selection card (js/lean_side.js) the unit's card is there, whole: one card, never two
    if(window.SCLean && window.SCUnitCard && SCUnitCard.covers(n)){ card.style.display='none'; return; }
    if(window.SCUnitCard && SCUnitCard.covers(n)){
      card.innerHTML=`<div class="e3-h"><span><b>${esc(nameOf(n))}</b><small>${esc(lineOf(n))}</small></span><button class="e3-x" data-e3="close" title="Let go (Esc)">×</button></div><div class="e3-uc"></div>`;
      SCUnitCard.mount(card.querySelector('.e3-uc'), n, {});
      card.style.display='block'; follow(); return;
    }
    const lk=locked(), alt=(isMod(n) || isSku(n)) && window.SCUnitTools ? SCUnitTools.alternates(n) : { list:[] }, na=alt.list.length;
    const fin=isMod(n) && !['hob','sink','chimney','hlslab','hlcurtain'].includes((MODULES[n.getAttr('modType')]||{}).d2);
    // a curtain: its fabric (the store's designs for it) or another curtain at this width (js/room_finish.js)
    const fab=isMod(n) && (MODULES[n.getAttr('modType')]||{}).d2==='hlcurtain' && window.HL_CURTAIN_CHOICES ? HL_CURTAIN_CHOICES(n) : null, nowP=n.getAttr('price')||0;
    // a HomeLane hob or chimney: the catalogue's others of its kind (js/room_finish.js)
    const apl=isMod(n) && (MODULES[n.getAttr('modType')]||{}).hlAppliance && window.HL_APPLIANCE_CHOICES ? HL_APPLIANCE_CHOICES(n) : null;
    let body='';
    if(open==='apl' && apl && apl.length) body=`<div class="e3-l">${apl.map(o=>`<button class="e3-r" data-e3="apl" data-v="${esc(o.id)}"><span class="e3-n">${esc(o.d.n)}<small>${esc(((o.d.hlAppliance||{}).brand)||'')}</small></span><span class="e3-p ${o.p>nowP?'up':o.p<nowP?'dn':''}">${o.p===nowP ? 'Same' : (o.p>nowP?'+':'−')+inr(o.p-nowP)}</span></button>`).join('')}</div>`;
    if(open==='fab' && fab){ const cur=fab.now ? fab.now.id : /^#/.test(n.getAttr('finish')||'') ? null : (fab.fabrics[0]||{}).id;
      body=(fab.fabrics.length ? `<div class="e3-note" style="border:none;padding-bottom:0">Fabric, ${fab.fabrics.length} designs from the HomeLane Store</div><div class="e3-sw">${fab.fabrics.map(x=>`<button data-e3="fab" data-v="${esc(x.id)}" class="${x.id===cur?'on':''}" title="${esc(x.name)} · ${esc(x.pattern)} · ${inr(x.price)}" style="background:${x.photo ? `url(${esc(x.photo)}) center/cover,` : ''}${x.colour}"></button>`).join('')}</div>` : '')
        + (fab.others.length ? `<div class="e3-l">${fab.others.slice(0, 8).map(o=>`<button class="e3-r" data-e3="cur" data-v="${esc(o.id)}"><span class="e3-t" style="background:${(o.d.hl||{}).color||'#cfc6b8'}"></span><span class="e3-n">${esc(o.d.n)}<small>made to this window</small></span><span class="e3-p ${o.p>nowP?'up':o.p<nowP?'dn':''}">${o.p===nowP ? 'Same' : (o.p>nowP?'+':'−')+inr(o.p-nowP)}</span></button>`).join('')}</div>` : ''); }
    if(open==='rep' && na) body=`<div class="e3-l">${alt.list.map((a,i)=>`<button class="e3-r ${a.fits?'':'no'}" data-e3="swap" data-v="${i}" title="${esc(a.fit)}"><span class="e3-t">${thumb(a)}</span>
        <span class="e3-n">${esc(a.name)}${a.rec?'<span class="e3-g">BEST</span>':''}<small>${a.w ? `${a.w} × ${a.d} mm · ` : ''}${esc(a.fit)}</small></span><span class="e3-p ${a.delta>0?'up':a.delta<0?'dn':''}">${a.delta===0 ? 'Same' : (a.delta>0?'+':'−')+inr(a.delta)}</span></button>`).join('')}</div>`;
    // the seven base finishes, and every laminate, PU, membrane, acrylic, glass and stainless shade SKU Creator sends, in
    // the finish library (js/finish_library.js) for this unit (PD, 21 Oct 2026: "why are we seeing only six finishes")
    const lib=fin && window.SCFinishes ? SCFinishes.library().length : 0, curF=FINISHES[n.getAttr('finish')]||{};
    if(open==='fin' && fin) body=`<div class="e3-sw">${FINISH_ORDER.map(k=>`<button data-e3="fin" data-v="${k}" class="${n.getAttr('finish')===k?'on':''}" title="${esc(FINISHES[k].n)}" style="background:${FINISHES[k].col}"></button>`).join('')}</div>`
      + (lib ? `<div class="e3-more">${curF.lib ? `<span>Now: ${esc(curF.n)}${curF.code ? ' · '+esc(curF.code) : ''}</span>` : ''}<button data-e3="lib">All finishes · ${lib.toLocaleString('en-IN')}<small>laminate, PU, membrane, acrylic, glass, stainless</small></button></div>` : '');
    const piece=isRoom(n) && window.SCStructure ? SCStructure.card3D(n) : '';
    if(piece){ card.innerHTML=`<div class="e3-h"><span><b>${esc(nameOf(n))}</b><small>Change a figure and the units re-fit</small></span><button class="e3-x" data-e3="close" title="Let go (Esc)">×</button></div>${piece}`; card.style.display='block'; follow(); return; }
    if(isRoom(n)){
      const surf=window.SCFinder ? SCFinder.index().filter(e=>e.kind==='surface') : [], paints=surf.filter(e=>e.group==='Paint'), wps=surf.filter(e=>e.group==='Wallpaper');
      body=(paints.length ? `<div class="e3-note" style="border:none;padding-bottom:0">Paint</div><div class="e3-sw">${paints.map(e=>`<button data-e3="surf" data-v="${esc(e.key)}" title="${esc(e.name)}" class="${n.getAttr('hlPaint')===e.id?'on':''}" style="background:${e.hex}"></button>`).join('')}</div>` : '')
        + (wps.length ? `<div class="e3-note" style="border:none;padding:0 11px">Wallpaper, on the feature wall</div><div class="e3-sw">${wps.map(e=>`<button data-e3="surf" data-v="${esc(e.key)}" title="${esc(e.name)}" style="background:${e.wp ? `url(${e.wp}) center/50px` : e.hex}"></button>`).join('')}</div>` : '');
    }
    const acts=isRoom(n) ? '' : `<div class="e3-a">
      ${na ? `<button data-e3="open" data-v="rep" class="${open==='rep'?'on':''}" ${lk?'disabled':''}>⇄ Replace · ${na}</button>` : ''}
      ${fin ? `<button data-e3="open" data-v="fin" class="${open==='fin'?'on':''}" ${lk?'disabled':''}>◐ Finish</button>` : ''}
      ${fab ? `<button data-e3="open" data-v="fab" class="${open==='fab'?'on':''}" ${lk?'disabled':''}>◐ ${fab.fabrics.length ? `Fabric · ${fab.fabrics.length}` : 'Curtain'}</button>` : ''}
      ${apl && apl.length ? `<button data-e3="open" data-v="apl" class="${open==='apl'?'on':''}" ${lk?'disabled':''}>⇄ Others · ${apl.length}</button>` : ''}
      ${isSku(n) ? `<button data-e3="inq" class="${n.getAttr('accepted')?'on':''}" ${lk?'disabled':''} title="In the quote: in the price of the home. Option: listed with the additional options, not in the price">${n.getAttr('accepted') ? '✓ In quote' : '○ Option'}</button>` : ''}
      <button data-e3="dup" ${lk?'disabled':''}>Duplicate</button><button data-e3="del" class="del" ${lk?'disabled':''}>Delete</button></div>`;
    card.innerHTML=`<div class="e3-h"><span><b>${esc(nameOf(n))}</b><small>${esc(lineOf(n))}</small></span><button class="e3-x" data-e3="close" title="Let go (Esc)">×</button></div>${acts}${body}`
      + (lk ? `<div class="e3-note">The quotation is locked: unlock it to change the design.</div>` : '');
    card.style.display='block'; follow();
    if(window.SC_LIST_SEARCH) card.querySelectorAll('.e3-l').forEach(l=>SC_LIST_SEARCH(l, { rows:'.e3-r', key:'e3:'+open, outside:true }));   // a long list takes a search box (js/unit_tools.js)
  }
  // one drawer, shutter or other front of the selected unit (js/select_trail.js)
  function showPart(n, p){
    const line=[p.w && p.h ? `${p.w} × ${p.h} mm` : '', p.hinge, p.where && p.of>1 ? `the ${p.where} of ${p.of} ${p.plural}` : ''].filter(Boolean).join(' · ');
    card.innerHTML=`<div class="e3-h"><span><b>${esc(p.name)}</b><small>${esc(line)}</small></span><button class="e3-x" data-e3="close" title="Back to the whole unit (Esc)">×</button></div>
      <div class="e3-a"><button data-e3="ptog">${p.open ? 'Close it' : 'Open it'}</button><button data-e3="punit">The whole unit</button></div>
      <div class="e3-note">In ${esc(nameOf(n))}. Click another front of it to move to that one, or the unit's side to go back to the whole unit.</div>`;
    card.style.display='block'; follow();
  }
  // the card stays beside the item as the view moves
  function follow(){
    if(!card || card.style.display==='none' || !anchor || !CAM() || card.classList.contains('e3-docked')) return;
    const box=BOX(), W=box.clientWidth, H=box.clientHeight, v=anchor.clone().project(CAM()), cw=card.offsetWidth||286;
    // below the selection trail (js/select_trail.js) and the view's own controls; a tall card (a kitchen unit's, js/unit_card.js) scrolls
    const tr=document.getElementById('scTrail'), bt=box.getBoundingClientRect(), tb=tr && tr.offsetParent ? tr.getBoundingClientRect().bottom-bt.top+8 : 0, top0=Math.max(56, tb);
    card.style.maxHeight=Math.max(160, H-top0-16)+'px'; card.style.overflowY='auto';
    const ch=Math.min(card.offsetHeight||120, H-top0-16);
    let x, y; if(v.z>1 || v.z<-1){ x=16; y=top0; } else { x=(v.x+1)/2*W+18; y=(1-v.y)/2*H-ch/2; if(x+cw>W-12) x=(v.x+1)/2*W-cw-18; }
    card.style.left=Math.max(12, Math.min(W-cw-12, x))+'px'; card.style.top=Math.max(top0, Math.min(H-ch-16, y))+'px';
  }
  function act(a, v){
    const n=sel(); if(!n) return;
    if(a==='close'){ if(window.SCSelect && SCSelect.part()){ SCSelect.clear(); show(); return; } selectNode(null); return; }
    if(a==='punit'){ if(window.SCSelect) SCSelect.clear(); show(); return; }
    if(a==='ptog'){ const o=window.SCSelect && SCSelect.obj(); if(o && window.SCOpen) SCOpen.toggle(o); show(); setTimeout(show, 750); return; }   // the outline follows it once it has moved
    if(a==='open'){ open=open===v ? null : v; show(); return; }
    if(locked()) return;
    if(a==='swap'){ SCUnitTools.replace(n, +v); open='rep'; refresh(); return; }
    if(a==='fin'){ if(typeof setModuleFinish==='function'){ setModuleFinish(v); } refresh(); return; }
    if(a==='lib'){ if(window.SCFinishes) SCFinishes.open({ target:'selected', finish:(FINISHES[n.getAttr('finish')]||{}).lib }); return; }   // the card's unit is the plan's selection
    if(a==='dup'){ if(SCUnitTools.copy(true)) SCUnitTools.paste(); refresh(); return; }
    if(a==='inq'){ if(typeof setInQuote==='function') setInQuote(n, !n.getAttr('accepted')); refresh(); return; }   // in the quote or an option (PD, 17 Oct 2026)
    if(a==='del'){ if(typeof deleteSelected==='function') deleteSelected(); open=null; refresh(); return; }
    if(a==='apl'){ if(window.HL_SWAP_APPLIANCE) HL_SWAP_APPLIANCE(v); open='apl'; refresh(); return; }
    if(a==='fab'){ if(window.HL_SET_FABRIC) HL_SET_FABRIC(v); open='fab'; refresh(); return; }
    if(a==='cur'){ if(window.HL_SWAP_CURTAIN) HL_SWAP_CURTAIN(v); open='fab'; refresh(); return; }
    if(a==='surf'){ if(window.SCFinder) SCFinder.add(v, { room:n, quiet:true }); if(sel()!==n) selectNode(n); refresh(); return; }
  }

  /* ---------------- the view stays where it is ---------------- */
  const sigNow=()=>{ const r=v=>Math.round(v);
    return layer.find('.modular').map(g=>[g.getAttr('modType'), r(g.x()), r(g.y()), g.rotation(), g.getAttr('finish'), g.getAttr('grade'), Math.round((g.getAttr('wft')||0)*20)].join(',')).join('|')
      +'#'+layer.find('.sku').map(n=>[n.getAttr('skuId'), r(n.x()), r(n.y()), n.rotation(), n.getAttr('mountFt')||0].join(',')).join('|')
      +'#'+layer.find('.room').map(x=>[r(x.x()), r(x.y()), r(x.width()), r(x.height()), x.getAttr('paint'), JSON.stringify(x.getAttr('accent')||null), JSON.stringify(x.getAttr('accent2')||null)].join(',')).join('|'); };
  let lastSig=null;
  function refresh(){
    if(!on3D()){ return; }
    const w=walking(), cam=CAM(), ctl=CTL(), keep=!w && cam && ctl ? { pos:cam.position.clone(), tgt:ctl.target.clone() } : null;
    if(ctl && !w) ctl.dispose();
    disposeScene(); build3DScene();
    if(keep && CAM() && CTL()){ CAM().position.copy(keep.pos); CTL().target.copy(keep.tgt); CTL().update(); }
    if(w && window.Walk3D && Walk3D.refresh) Walk3D.refresh();
    resize3D(); bind(); lastSig=sigNow(); show();
  }
  // a change made anywhere (the plan, the panel, design chat, Ctrl+Z) reaches the 3D view without moving it
  setInterval(()=>{ try{ if(!on3D()) return; const s=sigNow(); if(lastSig!==null && s!==lastSig) refresh(); else lastSig=s; }catch(e){} }, 700);
  window.refresh3DIfActive=function(){ if(on3D()) refresh(); };
  const _build=window.build3DScene;
  if(typeof _build==='function') window.build3DScene=function(){ const r=_build.apply(this, arguments); try{ lastSig=sigNow(); }catch(e){} return r; };
  const _enter=window.enter3D;
  if(typeof _enter==='function') window.enter3D=function(){ const r=_enter.apply(this, arguments); try{ bind(); show(); }catch(e){} return r; };
  const _exit=window.exit3D;
  if(typeof _exit==='function') window.exit3D=function(){ if(card) card.style.display='none'; return _exit.apply(this, arguments); };
  const _loop=window.loop3D;
  if(typeof _loop==='function') window.loop3D=function(){ const r=_loop.apply(this, arguments); try{ follow(); }catch(e){} return r; };
  // the plan's selection is the 3D's: selecting in 2D outlines it in 3D, and letting go hides the card
  const _sel=window.selectNode;
  window.selectNode=function(n){ const p=window.SCSelect && SCSelect.part(); if(p && p.node!==n) SCSelect.clear();
    const r=_sel.apply(this, arguments); try{ if(on3D()){ if(!n) open=null; show(); } }catch(e){} return r; };
  // in 3D, Esc goes up one level (one drawer to its unit, the unit to its room, the room to the home: js/select_trail.js),
  // ahead of the plan's own Esc, which lets go of everything; Delete on one drawer does nothing (it would take the unit)
  window.addEventListener('keydown', e=>{
    if(!on3D() || !sel() || (e.target && (/INPUT|TEXTAREA|SELECT/.test(e.target.tagName) || e.target.isContentEditable))) return;
    if(e.key==='Escape'){ e.stopImmediatePropagation(); e.preventDefault(); open=null; if(window.SCSelect) SCSelect.up(); else selectNode(null); }
    else if((e.key==='Delete' || e.key==='Backspace') && window.SCSelect && SCSelect.part()){ e.stopImmediatePropagation(); e.preventDefault(); }
  }, true);

  window.SC3DEdit={ click, refresh, show, highlight, hitAt, nameOf };
})();
