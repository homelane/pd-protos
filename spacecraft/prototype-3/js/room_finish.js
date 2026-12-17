/* ===================== SpaceCraft Canvas: the room's finishing touches =====================
   PD, 17 Oct 2026: "add one air conditioner in the catalogue and add that in the floor plans; 1-2 ceiling fans; some
   fancy lights along with wiring ... I want to be able to change the curtain colours and patterns from the option.
   Also need the ability to change the paint colour of the walls through some way in SpaceCraft." Then: "add the AC,
   fan and some of the lighting as props in the bedrooms and the living room. Also enable the ability to change the
   curtains."
   - AC, ceiling fans and wall lights (js/hl_complete.js makes them pieces from SKU Creator's fixtures): placed, each
     hangs where it is fixed (attr mountFt: an AC or a wall light on the wall at its height, a fan from the ceiling) and
     a fan's plan symbol is drawn faint, as it is overhead. Each takes its wiring point, at the HomeLane Store service's
     rate a point: in the quote with a fixture that is in it, a suggestion with a suggested one (plainRooms: points,
     recPoints, priced by engine/quote.js). js/rules_complete.js places them.
   - Curtains: the curtain's panel offers its fabrics (the store's designs SKU Creator lists for it: colour, pattern,
     its photo and price) and the other curtains and blinds at the same width. A fabric is the curtain's finish
     ('fab:<id>'), so it is saved, undone, copied and priced like any finish.
   - Paint walls: a Paint button on the tool rail opens the wall colours over the page: pick the rooms (the selected
     one, any others, or every room), then a colour. The same catalogue paint the room panel and Nucleus > Surfaces
     offer (js/hl_reveal.js hlSetPaint), priced as wall painting at its SKU's rate.
   Loaded after js/rules_complete.js; what draws or reads the page runs inside a function, so it loads headless too
   (engine/canvas.cjs). */
(function(){
  if(!window.HL_MODE) return;
  const esc=s=>String(s==null?'':s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const inr=n=>'₹'+Math.round(Math.abs(n)).toLocaleString('en-IN');
  const MM=ft=>Math.round((ft||0)*304.8);
  const FTpx=()=>(typeof FT!=='undefined' ? FT : 26);

  /* ---------------- fixtures: hung where they are fixed ---------------- */
  if(typeof window.addSku==='function'){
    const _add=window.addSku;
    window.addSku=function(id){
      const r=_add.apply(this, arguments), f=window.HL_FIXTURE && HL_FIXTURE(id); if(!f) return r;
      const n=layer.find('.sku').slice(-1)[0];
      if(n && n.getAttr('skuId')===id){ n.setAttrs({ mountFt:HL_FIXTURE_MOUNT(f), fixture:f.role });
        if(f.mount==='ceiling'){ const im=n.findOne('Image'); if(im) im.opacity(0.45); } }
      return r;
    };
  }
  // the room a piece is in: a wall fixture's centre can sit on the room's edge
  const roomAt=n=>{ const r=typeof roomOf==='function' ? roomOf(n) : null; if(r) return r; const F=FTpx(), x=n.x(), y=n.y();
    return layer.find('.room').find(R=>x>=R.x()-0.6*F && x<=R.x()+R.width()+0.6*F && y>=R.y()-0.6*F && y<=R.y()+R.height()+0.6*F) || null; };
  window.HL_FIXTURE_ROOM=roomAt;
  if(typeof window.plainRooms==='function'){
    const _plain=window.plainRooms;
    window.plainRooms=function(){
      const rs=_plain.apply(this, arguments), by=new Map();
      layer.find('.sku').forEach(n=>{ if(n.getAttr('prop')) return; const f=window.HL_FIXTURE && HL_FIXTURE(n.getAttr('skuId')), w=f && HL_WIRING_OF(f); if(!w) return;
        const r=roomAt(n); if(!r) return; const e=by.get(r) || { points:[], recPoints:[] };
        (n.getAttr('accepted') ? e.points : e.recPoints).push({ code:w.code, rate:w.rate||w.price||0, role:f.role }); by.set(r, e); });
      rs.forEach(x=>{ const e=by.get(x.ref); if(e){ x.points=e.points; x.recPoints=e.recPoints; } });
      return rs;
    };
  }

  /* ---------------- curtains: their fabric, or another curtain ---------------- */
  const isCurtain=g=>!!(g && g.getAttr && g.getAttr('isModular') && ((MODULES[g.getAttr('modType')]||{}).d2==='hlcurtain'));
  const priceAs=(g, id, fk)=>{ const d=MODULES[id]; return d ? unitPrice(d, g.getAttr('wft'), g.getAttr('hft'), g.getAttr('dft'), g.getAttr('grade'), g.getAttr('brands')||{}, fk) : 0; };
  // the other curtains (or blinds) made to this window, nearest its price first
  function others(g){
    const d=MODULES[g.getAttr('modType')], kind=(d.hl||{}).kind, now=g.getAttr('price')||0;
    return Object.keys(MODULES).filter(id=>{ const m=MODULES[id]; return m.d2==='hlcurtain' && id!==g.getAttr('modType') && !m.closed && (m.hl||{}).kind===kind; })
      .map(id=>({ id, d:MODULES[id], p:priceAs(g, id, 'asis') })).sort((a, b)=>Math.abs(a.p-now)-Math.abs(b.p-now));
  }
  window.HL_SET_FABRIC=function(id){ if(!isCurtain(selected)) return; if(typeof setModuleFinish==='function') setModuleFinish(id ? 'fab:'+id : 'asis'); if(typeof refresh3DIfActive==='function') refresh3DIfActive(); };
  window.HL_SWAP_CURTAIN=function(id){
    const g=selected; if(!isCurtain(g) || !MODULES[id] || (window.SCLock && SCLock.locked())) return;
    g.setAttrs({ modType:id, finish:'asis' }); redrawModule(g); repriceModule(g);
    if(typeof updateSummary==='function') updateSummary(); if(typeof renderProps==='function') renderProps(); layer.batchDraw();
    if(window.SCUnitTools && SCUnitTools.check) try{ SCUnitTools.check(); }catch(e){}                 // a step Ctrl+Z takes back
    if(typeof refresh3DIfActive==='function') refresh3DIfActive();
  };
  window.HL_CURTAIN_CHOICES=g=>{ const d=MODULES[g.getAttr('modType')], f=(d && d.hl)||{};
    return { fabrics:(f.fabrics||[]).map(x=>({ id:x.id, name:x.name, colour:x.colour, accent:x.accent, pattern:x.pattern, photo:x.photo, url:x.url, price:priceAs(g, g.getAttr('modType'), 'fab:'+x.id) })),
      now:(window.HL_FABRIC && HL_FABRIC(f, g.getAttr('finish'))) || null, others:others(g) }; };
  if(typeof window.modularProps==='function'){
    const _mp=window.modularProps;
    window.modularProps=function(g){
      if(!isCurtain(g)) return _mp.apply(this, arguments);
      const d=MODULES[g.getAttr('modType')], f=d.hl||{}, ch=HL_CURTAIN_CHOICES(g), now=g.getAttr('price')||0, fk=g.getAttr('finish');
      const lv=ftStr(g.getAttr('wft')*FT).replace(/"/g,'&quot;'), diff=p=>p===now ? 'Same price' : (p>now ? '+' : '−')+inr(p-now);
      let rows=`<div class="pn">${esc(d.n)}</div>`
        + `<div class="prop-row"><span class="k">Width</span><input class="pf" value="${lv}" onkeydown="if(event.key==='Enter')this.blur()" onchange="applyModuleLen(this.value)"></div>`
        + `<div class="prop-row"><span class="k">Drop</span><span class="v">${MM(g.getAttr('hft'))} mm</span></div>`;
      if(ch.fabrics.length){
        // its own design (no fabric chosen) is the first; a colour the brief tinted it is shown as it is until one is picked
        const tint=!ch.now && /^#/.test(fk||'') ? fk : null, cur=ch.now ? ch.now.id : tint ? null : ch.fabrics[0].id;
        rows+=`<div class="rf-h">Fabric <small>${ch.fabrics.length} designs from the HomeLane Store · ${tint ? 'now tinted to the colour the brief asked for' : esc(ch.now ? ch.now.name : ch.fabrics[0].name)}</small></div>`
          + `<div class="rf-g">${tint ? `<button class="rf-s on" title="Tinted to the brief's colour: pick a design to make it one the store sells"><span style="background:${tint}"></span></button>` : ''}${ch.fabrics.map(x=>`<button class="rf-s${x.id===cur?' on':''}" onclick="HL_SET_FABRIC('${esc(x.id)}')" title="${esc(x.name)} · ${x.pattern} · ${inr(x.price)} (${diff(x.price)})"><span style="background:${x.photo ? `url(${esc(x.photo)}) center/cover,` : ''}${x.colour}"></span></button>`).join('')}</div>`;
      } else rows+=`<div class="rf-h">Colour <small>this curtain comes in one colour; other curtains below</small></div><div class="rf-g"><button class="rf-s on" title="${esc(f.name||d.n)}"><span style="background:${/^#/.test(fk||'') ? fk : (f.color||'#cfc6b8')}"></span></button></div>`;
      if(ch.others.length) rows+=`<div class="rf-h">Other ${f.kind==='blind' ? 'blinds' : 'curtains'} <small>made to this window</small></div>`
        + `<div class="rf-l">${ch.others.slice(0, 8).map(o=>`<button onclick="HL_SWAP_CURTAIN('${esc(o.id)}')"><i style="background:${(o.d.hl||{}).color||'#cfc6b8'}"></i><span>${esc(String(o.d.n).replace(/^(Curtains?|Blinds?),?\s*/i, ''))}</span><b>${diff(o.p)}</b></button>`).join('')}</div>`;
      rows+=`<div class="prop-row" style="border-bottom:none"><span class="k">Materials</span></div><div style="font-size:11px;color:var(--grey);line-height:1.45;margin:-3px 0 8px">${esc(d.mat||'')}${ch.now ? ` · in ${esc(ch.now.name)}, ${esc(ch.now.pattern)}` : ''}</div>`
        + `<div class="prop-row"><span class="k">Price</span><span class="v">₹${now.toLocaleString('en-IN')}</span></div>`
        + `<button class="btn danger" onclick="deleteSelected()"><svg viewBox="0 0 24 24" fill="none"><path d="M5 7h14M9 7V5h6v2M6 7l1 13h10l1-13" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg> Delete</button>`;
      return rows;
    };
  }

  /* ---------------- false ceilings: the design ---------------- */
  // the room panel prices a false ceiling as the quote does, by the catalogue's own design in a room that size (it showed
  // the rate card's sq ft rate); a room with one picks its design there: the peripheral cove, an island raft, two steps, or
  // a round cove (SKU Creator's FC-*, drawn in the walkthrough by js/hl_complete.js HL_FALSE_CEILINGS)
  // A room drawn in parts has one false ceiling (PD, 26 Oct 2026: "when the rooms have the same category or name, they
  // should be treated as the same room"): this room's share of it here, as the quote prices it (js/hl_complete.js HL_FC_SHARE)
  if(typeof window.roomServiceCost==='function'){ const _rsc=window.roomServiceCost;
    window.roomServiceCost=function(room, key){ if(key==='falseCeiling' && window.HL_CEILING_PRICE){ const s=window.HL_FC_SHARE && HL_FC_SHARE(room);
      const v=s ? Math.round(HL_CEILING_PRICE(s.w, s.h, room.getAttr('ceilingSku'))*s.share) : HL_CEILING_PRICE(room.width()/FTpx(), room.height()/FTpx(), room.getAttr('ceilingSku')); if(v) return v; } return _rsc.apply(this, arguments); }; }
  // switched on, off or to an option in one part, it is in every part, with the same design
  const fcParts=r=>(window.HL_FC_PARTS ? HL_FC_PARTS(r) : [r]);
  function fcSpread(r){ if(!r || !r.getAttr) return; const parts=fcParts(r); if(parts.length<2) return;
    const on=!!(r.getAttr('services')||{}).falseCeiling, opt=!!(r.getAttr('optServices')||{}).falseCeiling, sku=r.getAttr('ceilingSku')||null;
    parts.forEach(p=>{ if(p===r) return; p.setAttr('services', Object.assign({}, p.getAttr('services')||{}, { falseCeiling:on }));
      const o=Object.assign({}, p.getAttr('optServices')||{}); if(opt) o.falseCeiling=true; else delete o.falseCeiling; p.setAttr('optServices', Object.keys(o).length ? o : null);
      p.setAttr('ceilingSku', sku); });
    if(typeof updateSummary==='function') updateSummary(); if(typeof refresh3DIfActive==='function') refresh3DIfActive(); }
  // designer paint the same, on every part of the room's space (js/space_rules.js SCSpace.paint, PD 28 Oct 2026), its shade with it
  function paintSpread(r){ if(!r || !r.getAttr || !window.SCSpace || !SCSpace.paint) return; const parts=SCSpace.paint(r); if(parts.length<2) return;
    const on=!!(r.getAttr('services')||{}).painting, opt=!!(r.getAttr('optServices')||{}).painting, hex=r.getAttr('paint'), code=r.getAttr('hlPaint')||null;
    parts.forEach(p=>{ if(p===r) return; p.setAttr('services', Object.assign({}, p.getAttr('services')||{}, { painting:on }));
      const o=Object.assign({}, p.getAttr('optServices')||{}); if(opt) o.painting=true; else delete o.painting; p.setAttr('optServices', Object.keys(o).length ? o : null);
      if((on || opt) && code){ p.setAttr('paint', hex); p.setAttr('hlPaint', code); } });
    if(typeof updateSummary==='function') updateSummary(); if(typeof refresh3DIfActive==='function') refresh3DIfActive(); }
  // the joinery under it again, in every part: a false ceiling goes in before the joinery, so lofts, their panels and top
  // fillers stop at its underside, and go back up to the slab when it is taken off (PD, 14 Dec 2026; HL_JOINERY_CEIL)
  function underCeiling(r){ if(!r || !r.getAttr) return; fcParts(r).forEach(p=>{
      try{ if(window.HL_LOFT_ALIGN) HL_LOFT_ALIGN(p); }catch(e){ console.warn('[ceiling] wardrobe lofts', e); }
      try{ if(window.HL_KITCHEN_LOFTS && /kitchen/i.test((p.getAttr('rtype')||'')+' '+(p.getAttr('roomLabel')||''))) HL_KITCHEN_LOFTS(p); }catch(e){ console.warn('[ceiling] kitchen lofts', e); } });
    if(typeof updateSummary==='function') updateSummary(); if(typeof layer!=='undefined') layer.batchDraw(); }
  window.HL_UNDER_CEILING = underCeiling;
  const spread=(key, r)=>{ if(key==='falseCeiling'){ fcSpread(r); underCeiling(r); } else if(key==='painting') paintSpread(r); };
  if(typeof window.toggleRoomService==='function'){ const _t=window.toggleRoomService;
    window.toggleRoomService=function(key){ const r=typeof selected!=='undefined' ? selected : null, out=_t.apply(this, arguments); spread(key, r); return out; }; }
  if(typeof window.setRoomService==='function'){ const _s=window.setRoomService;
    window.setRoomService=function(key, state, room){ const r=room || (typeof selected!=='undefined' ? selected : null), out=_s.apply(this, arguments); spread(key, r); return out; }; }
  const LAYOUT_N={ peripheral:'Peripheral cove', island:'Island raft', stepped:'Two steps', round:'Round cove' };
  window.HL_SET_CEILING=function(id){
    const r=typeof selected!=='undefined' ? selected : null; if(!r || !r.hasName || !r.hasName('room') || (window.SCLock && SCLock.locked())) return;
    r.setAttr('ceilingSku', id || null); const sv=Object.assign({}, r.getAttr('services')||{}); sv.falseCeiling=true; r.setAttr('services', sv); fcSpread(r); underCeiling(r);
    if(typeof updateSummary==='function') updateSummary(); if(typeof renderProps==='function') renderProps(); if(typeof refresh3DIfActive==='function') refresh3DIfActive();
    if(window.SCUnitTools && SCUnitTools.check) try{ SCUnitTools.check(); }catch(e){}
  };
  function ceilingRow(){
    const r=typeof selected!=='undefined' ? selected : null, el=typeof document!=='undefined' && document.getElementById('prop');
    if(!el || !r || !r.hasName || !r.hasName('room') || !(window.HL_CEILINGS||[]).length || el.querySelector('.rf-fc')) return;
    const svc=r.getAttr('services')||{}; if(!svc.falseCeiling) return;
    const row=[...el.querySelectorAll('.prop-row')].find(x=>/toggleRoomService\('falseCeiling'\)/.test(x.getAttribute('onclick')||'')); if(!row) return;
    const now=HL_CEILING_OF(r.getAttr('ceilingSku')), parts=fcParts(r), price=id=>window.HL_FC_PRICE_OF ? HL_FC_PRICE_OF(r, id) : HL_CEILING_PRICE(r.width()/FTpx(), r.height()/FTpx(), id);
    const names=[...new Set(parts.map(p=>p.getAttr('roomLabel')||'a part'))];
    const box=document.createElement('div'); box.className='rf-fc';
    box.innerHTML=`<div class="rf-l">${HL_CEILINGS.map(c=>`<button data-fc="${esc(c.id)}" class="${now && now.id===c.id ? 'on' : ''}" title="${esc(c.name)}"><span>${esc(LAYOUT_N[c.layout]||c.name)}</span><b>${inr(price(c.id)||0)}</b></button>`).join('')}</div>`
      + (parts.length>1 ? `<div style="font-size:11px;color:#8a8f98;margin:4px 2px 0">One ceiling over ${parts.length} parts (${esc(names.join(', '))}), to the walls round them. These prices are for all of it; each part's row shows its share.</div>` : '');
    row.parentNode.insertBefore(box, row.nextSibling);
    box.querySelectorAll('[data-fc]').forEach(b=>b.onclick=()=>HL_SET_CEILING(b.dataset.fc));
  }
  if(typeof window.renderProps==='function'){ const _rp=window.renderProps; window.renderProps=function(){ const r=_rp.apply(this, arguments); try{ ceilingRow(); }catch(e){ console.warn('[ceiling] panel', e); } return r; }; }

  /* ---------------- appliances: picked, and changed for another ---------------- */
  // PD, 18 Oct 2026: "in the kitchen, I'm unable to select and edit gas hob, and chimney". On the plan the hob unit
  // under them was stacked over both, so a click took the cabinet; the panel then offered generic brands. Now a hob, a
  // sink and a chimney stand over the cabinets on the plan, a second click on the same spot takes what is under the
  // one selected, and a HomeLane appliance's panel (and its card in 3D) offers the catalogue's others of its kind.
  const isAppl=g=>!!(g && g.getAttr && g.getAttr('isModular') && ['hob','sink','chimney'].includes((MODULES[g.getAttr('modType')]||{}).d2));
  if(typeof window.restackFloor==='function'){ const _rs=window.restackFloor;
    window.restackFloor=function(){ const r=_rs.apply(this, arguments); try{ layer.find('.modular').filter(isAppl).forEach(g=>g.moveToTop()); }catch(e){} return r; }; }
  if(typeof stage!=='undefined' && stage && stage.on && !window.SC_HEADLESS){
    // what was selected before this press: read on pointerdown, before any shape's own mousedown handler runs (a door or
    // a window selects itself on mousedown, and read after that, its first click counted as a second and gave the room)
    let before=null;
    stage.on('pointerdown.cycle', ()=>{ before=typeof selected!=='undefined' ? selected : null; });
    stage.on('click.cycle tap.cycle', e=>{
      if(typeof tool!=='undefined' && tool!=='select') return; if(!before || !e.target || !e.target.findAncestor) return;
      const pos=stage.getPointerPosition(); if(!pos) return;
      // everything at that spot, top first: a click where the selected one is takes the one under it (round to the top)
      // never down to the room (a click on its open floor takes it), and a door is one door, not it and its twin in the next room
      const under=[...new Set(stage.getAllIntersections(pos).map(s=>s.findAncestor && s.findAncestor('.selectable', true)).filter(Boolean))]
        .filter(n=>n.getLayer()===layer && !n.hasName('room') && (n===before || n!==before.twin)).sort((a, b)=>b.zIndex()-a.zIndex());
      const i=under.indexOf(before); if(i<0 || under.length<2) return;
      const next=under[(i+1)%under.length]; if(next && next!==selected && typeof selectNode==='function'){ selectNode(next); if(typeof renderProps==='function') renderProps(); }
    });
  }
  // the catalogue's other appliances of its kind (a hob, a chimney: an island chimney only where there is an island)
  window.HL_APPLIANCE_CHOICES=g=>{ const d=MODULES[g.getAttr('modType')]||{}, now=g.getAttr('price')||0, isl=(d.hlAppliance||{}).role==='chimneyIsland';
    const pool=window.HL_APPLIANCE_UNITS ? [].concat(...Object.values(HL_APPLIANCE_UNITS)) : Object.values(window.HL_APPLIANCE_UNIT||{});   // every one of its kind, not one a role
    return [...new Set(pool)].filter(id=>id!==g.getAttr('modType') && MODULES[id] && MODULES[id].d2===d.d2 && (((MODULES[id].hlAppliance||{}).role==='chimneyIsland')===isl))
      .map(id=>({ id, d:MODULES[id], p:Math.round(MODULES[id].price||0) })).sort((a, b)=>Math.abs(a.p-now)-Math.abs(b.p-now)); };
  window.HL_SWAP_APPLIANCE=function(id){
    const g=selected; if(!isAppl(g) || !MODULES[id] || (window.SCLock && SCLock.locked())) return;
    g.setAttr('modType', id); const w=MODULES[id].wFt; g.setAttr('wft', w); g.offsetX(w*FTpx()/2); redrawModule(g); repriceModule(g);
    if(typeof updateSummary==='function') updateSummary(); if(typeof renderProps==='function') renderProps(); layer.batchDraw();
    if(typeof refresh3DIfActive==='function') refresh3DIfActive(); if(window.SCUnitTools && SCUnitTools.check) try{ SCUnitTools.check(); }catch(e){}
  };
  if(typeof window.modularProps==='function'){ const _mp2=window.modularProps;
    window.modularProps=function(g){
      const d=MODULES[g.getAttr('modType')]||{}; if(!d.hlAppliance) return _mp2.apply(this, arguments);
      const a=d.hlAppliance, now=g.getAttr('price')||0, alt=HL_APPLIANCE_CHOICES(g), kind=d.d2==='hob' ? 'hobs' : d.d2==='chimney' ? 'chimneys' : 'sinks';
      const diff=p=>p===now ? 'Same price' : (p>now ? '+' : '−')+inr(p-now);
      return `<div class="pn">${esc(d.n)}</div>`
        + `<div class="prop-row"><span class="k">Width</span><span class="v">${MM(g.getAttr('wft'))} mm</span></div>`
        + `<div class="prop-row"><span class="k">Brand</span><span class="v">${esc(a.brand||'')}</span></div>`
        + (alt.length ? `<div class="rf-h">Other ${kind} <small>HomeLane Store, ${alt.length}</small></div><div class="rf-l">${alt.map(o=>`<button onclick="HL_SWAP_APPLIANCE('${esc(o.id)}')"><span>${esc(o.d.n)}</span><b>${diff(o.p)}</b></button>`).join('')}</div>` : '')
        + `<div class="prop-row" style="border-bottom:none"><span class="k">Materials</span></div><div style="font-size:11px;color:var(--grey);line-height:1.45;margin:-3px 0 8px">${esc(d.mat||'')}</div>`
        + `<div class="prop-row"><span class="k">Price</span><span class="v">₹${now.toLocaleString('en-IN')}</span></div>`
        + `<button class="btn danger" onclick="deleteSelected()"><svg viewBox="0 0 24 24" fill="none"><path d="M5 7h14M9 7V5h6v2M6 7l1 13h10l1-13" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg> Delete</button>`;
    };
  }

  /* ---------------- paint walls ---------------- */
  const lum=h=>{ const n=parseInt(String(h||'').replace('#',''), 16); return (0.2126*(n>>16&255)+0.7152*(n>>8&255)+0.0722*(n&255))/255; };
  // the catalogue's wall colours (Nucleus > Surfaces), a near-white last: never offered first (PD, 15 Oct 2026)
  const paints=()=>(window.SCFinder ? SCFinder.index().filter(e=>e.kind==='surface' && e.group==='Paint') : []).slice().sort((a, b)=>(lum(a.hex)>0.9)-(lum(b.hex)>0.9));
  let pick=new Set(), box=null;
  const ORDER={ living:0, bed:1, dress:2, vestibule:3, kitchen:4 }, rank=r=>ORDER[r.getAttr('rtype')] ?? 9;
  const wallRooms=()=>{ const seen=new Set(); return layer.find('.room').filter(r=>r.getAttr('rtype')!=='balcony' && !/toilet|powder|bath/.test(r.getAttr('rtype')||'')).filter(r=>{ const l=r.getAttr('roomLabel'); if(seen.has(l)) return false; seen.add(l); return true; })
    .sort((a, b)=>rank(a)-rank(b) || String(a.getAttr('roomLabel')).localeCompare(String(b.getAttr('roomLabel')))); };
  const partsOf=label=>layer.find('.room').filter(r=>r.getAttr('roomLabel')===label);
  function paintPanel(){
    if(!box) return; const rooms=wallRooms(), list=paints();
    if(!pick.size){ const s=typeof selected!=='undefined' && selected && selected.hasName && selected.hasName('room') ? selected : null; if(s) pick.add(s.getAttr('roomLabel')); }
    const first=[...pick].map(l=>partsOf(l)[0]).find(Boolean), cur=first && first.getAttr('hlPaint');
    const rate=list[0] && window.SCEngine ? SCEngine.rateFor({ hlPaint:list[0].id }, 'painting', window) : 0;
    box.innerHTML=`<div class="rp-h"><b>Paint walls</b><button class="rp-x" data-rp="close" title="Close">×</button></div>`
      + `<div class="rp-k">Rooms</div><div class="rp-c"><button data-rp="all" class="${pick.size && pick.size===rooms.length ? 'on' : ''}">Every room</button>${rooms.map(r=>{ const l=r.getAttr('roomLabel'), p=r.getAttr('paint');
          return `<button data-rp="room" data-v="${esc(l)}" class="${pick.has(l)?'on':''}">${p ? `<i style="background:${p}"></i>` : ''}${esc(l)}</button>`; }).join('')}</div>`
      + `<div class="rp-k">Colour <small>${list.length} catalogue paints${rate ? ` · ${inr(rate)} a sq ft of wall, putty, primer and 2 coats` : ''}</small></div>`
      + (list.length ? `<div class="rp-g">${list.map(e=>`<button data-rp="paint" data-v="${esc(e.key)}" class="${cur===e.id?'on':''}" title="${esc(e.name)}"${pick.size ? '' : ' disabled'}><span style="background:${e.hex}"></span><em>${esc(String(e.name).replace(/ paint$/,''))}</em></button>`).join('')}</div>` : `<div class="rp-n">No paint in this catalogue release.</div>`)
      + `<div class="rp-n">${pick.size ? `On the walls of ${[...pick].map(esc).join(', ')}. ` : 'Pick a room first. '}In 3D, a click on a room's floor or wall shows its colours too.</div>`;
  }
  function applyPaint(key){
    if(window.SCLock && SCLock.locked()){ if(window.showHint) showHint('The quotation is locked: unlock it to repaint.', 3000); return; }
    const was=typeof selected!=='undefined' ? selected : null;
    [...pick].forEach(l=>partsOf(l).forEach(r=>{ if(window.SCFinder) SCFinder.add(key, { room:r, quiet:true }); }));
    if(typeof selectNode==='function') selectNode(was && was.getLayer && was.getLayer() ? was : null);
    if(typeof updateSummary==='function') updateSummary(); if(typeof refresh3DIfActive==='function') refresh3DIfActive(); paintPanel();
  }
  function togglePaint(){
    if(box && box.style.display!=='none'){ box.style.display='none'; return; }
    if(!box){ box=document.createElement('div'); box.id='rpPanel'; document.body.appendChild(box);
      box.addEventListener('click', e=>{ const b=e.target.closest('[data-rp]'); if(!b || b.disabled) return; const a=b.dataset.rp;
        if(a==='close'){ box.style.display='none'; return; }
        if(a==='all'){ const rs=wallRooms(); pick=pick.size===rs.length ? new Set() : new Set(rs.map(r=>r.getAttr('roomLabel'))); paintPanel(); return; }
        if(a==='room'){ const l=b.dataset.v; pick.has(l) ? pick.delete(l) : pick.add(l); paintPanel(); return; }
        if(a==='paint') applyPaint(b.dataset.v); }); }
    pick=new Set(); box.style.display='block'; paintPanel();
    const t=document.getElementById('rfPaint'), r=t && t.getBoundingClientRect(); box.style.left=((r ? r.right : 64)+8)+'px'; box.style.top='64px';   // over the page, under its header
  }
  window.HL_PAINT_WALLS=togglePaint;

  /* ---------------- the page ---------------- */
  const CSS=`#prop .rf-h{ font-size:11px; font-weight:700; color:#284180; text-transform:uppercase; letter-spacing:.04em; margin:10px 0 6px; }
  #prop .rf-h small{ text-transform:none; letter-spacing:0; font-weight:400; color:#646363; }
  #prop .rf-g{ display:grid; grid-template-columns:repeat(5, 1fr); gap:6px; margin-bottom:6px; }
  #prop .rf-s{ height:34px; padding:2px; border-radius:8px; border:1px solid #dfe3eb; background:#fff; cursor:pointer; }
  #prop .rf-s span{ display:block; width:100%; height:100%; border-radius:6px; }
  #prop .rf-s.on{ border-color:#284180; box-shadow:0 0 0 1.5px #284180; }
  #prop .rf-l{ display:flex; flex-direction:column; gap:4px; margin-bottom:8px; }
  #prop .rf-l button{ display:flex; align-items:center; gap:7px; font:inherit; font-size:11.5px; text-align:left; padding:5px 8px; border-radius:8px; border:1px solid #e3e6ec; background:#fff; cursor:pointer; }
  #prop .rf-l button:hover{ background:#f5f8fe; } #prop .rf-l i{ width:14px; height:14px; border-radius:4px; flex:none; border:1px solid rgba(0,0,0,.12); }
  #prop .rf-l span{ flex:1; min-width:0; } #prop .rf-l b{ font-size:11px; white-space:nowrap; color:#284180; }
  #prop .rf-fc{ margin:2px 0 8px; } #prop .rf-fc .rf-l button.on{ background:#284180; border-color:#284180; color:#fff; } #prop .rf-fc .rf-l button.on b{ color:#fff; }
  #rpPanel{ position:fixed; z-index:60; width:340px; max-height:calc(100vh - 80px); overflow:auto; background:#fff; border:1px solid #e3e6ec; border-radius:13px;
    box-shadow:0 18px 44px -16px rgba(20,30,60,.5); font:13px Lato,Arial,sans-serif; color:#1b2230; padding:0 0 10px; display:none; }
  #rpPanel .rp-h{ display:flex; align-items:center; padding:11px 12px 6px; } #rpPanel .rp-h b{ font-size:14px; color:#284180; }
  #rpPanel .rp-x{ margin-left:auto; border:none; background:#f1f3f7; color:#4a4f59; border-radius:7px; width:26px; height:26px; cursor:pointer; font-size:15px; }
  #rpPanel .rp-k{ padding:8px 12px 5px; font-size:11px; font-weight:700; color:#284180; text-transform:uppercase; letter-spacing:.04em; }
  #rpPanel .rp-k small{ text-transform:none; letter-spacing:0; font-weight:400; color:#646363; }
  #rpPanel .rp-c{ display:flex; flex-wrap:wrap; gap:5px; padding:0 12px; }
  #rpPanel .rp-c button{ display:inline-flex; align-items:center; gap:5px; font:inherit; font-size:12px; padding:4px 9px; border-radius:999px; border:1px solid #d6dae2; background:#fff; cursor:pointer; }
  #rpPanel .rp-c button.on{ background:#284180; border-color:#284180; color:#fff; } #rpPanel .rp-c i{ width:10px; height:10px; border-radius:3px; border:1px solid rgba(0,0,0,.15); }
  #rpPanel .rp-g{ display:grid; grid-template-columns:repeat(4, 1fr); gap:7px; padding:0 12px; }
  #rpPanel .rp-g button{ font:inherit; border:1px solid #e3e6ec; border-radius:9px; background:#fff; padding:3px 3px 4px; cursor:pointer; text-align:center; }
  #rpPanel .rp-g button span{ display:block; height:34px; border-radius:6px; border:1px solid rgba(0,0,0,.08); }
  #rpPanel .rp-g button em{ display:block; font-style:normal; font-size:10.5px; color:#4a4f59; margin-top:3px; line-height:1.2; }
  #rpPanel .rp-g button.on{ border-color:#284180; box-shadow:0 0 0 1.5px #284180; } #rpPanel .rp-g button:disabled{ opacity:.45; cursor:default; }
  #rpPanel .rp-n{ padding:9px 12px 0; font-size:11.5px; color:#646363; line-height:1.45; }`;
  function mountPage(){
    if(window.SC_HEADLESS || typeof document==='undefined' || !document.body || document.getElementById('rfCss')) return;
    const st=document.createElement('style'); st.id='rfCss'; st.textContent=CSS; document.head.appendChild(st);
    const lib=document.getElementById('libToggle'); if(!lib || document.getElementById('rfPaint')) return;
    const b=document.createElement('button'); b.className='tool'; b.id='rfPaint'; b.title='Paint the walls: pick the rooms, then a colour';
    b.innerHTML='<svg viewBox="0 0 24 24" fill="none"><path d="M5 4h12v5H5zM17 6.5h2v5h-8v3M10 14.5h2V20h-2z" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"/></svg>Paint';
    b.onclick=togglePaint; lib.parentNode.insertBefore(b, lib.nextSibling);
  }
  if(typeof document!=='undefined' && !window.SC_HEADLESS){ if(document.readyState==='loading') document.addEventListener('DOMContentLoaded', mountPage); else mountPage(); }
  // the HomeLane logo, embedded once: a quotation or drawing sheet that leaves SpaceCraft keeps it (its path was relative);
  // where the brand setting is loaded (js/brand.js), it embeds the brand's own logo instead
  if(!window.SC_HEADLESS && !window.HL_LOGO_URI && !window.SC_BRAND && typeof fetch==='function') fetch('assets/hl_logo.svg').then(r=>r.ok ? r.text() : null).then(t=>{ if(t) window.HL_LOGO_URI='data:image/svg+xml;base64,'+btoa(unescape(encodeURIComponent(t))); }).catch(()=>{});
  // the panel follows the design: a room renamed, painted elsewhere, a home opened
  if(typeof window.updateSummary==='function'){ const _sum=window.updateSummary; window.updateSummary=function(){ const r=_sum.apply(this, arguments); try{ if(box && box.style.display!=='none') paintPanel(); }catch(e){} return r; }; }
})();
