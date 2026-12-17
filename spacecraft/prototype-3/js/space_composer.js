/* ===================== SpaceCraft Canvas: the space composer =====================
   PD, 13 Dec 2026, on a Japandi living room with a 3 m TV wall on a 7 m wall: "We should look at the space, analyse the
   space, apply the LLM's intelligence, and then start putting the units together, not just put them very quickly." And:
   "the same structure ... can very well apply in Japandi, Indian Classic, or Indian Minimal. Those are defined primarily
   by the colours ... the base unit (whether it's hanging or sitting on the floor) works well for every single type of
   design based on the laminate that is being used."

   Three steps, the living room's TV wall first:
   1. read()     code measures the space: the TV wall (its length, its clear stretch, the doors and windows on it, the TV),
                 the seating and how far it sits, the room and the living space, the home's size and budget, the look,
                 and the parts the catalogue can build on a TV wall (kinds, each with its sizes and its price at a few)
   2. compose()  Claude composes it on SpaceCraft's agents server (agents/composer/agent.mjs, 127.0.0.1:5294): the TV wall
                 as columns left to right, each a stack of parts, each part's finish as main, second or accent (the look
                 fills them in), the seating and the rug. Claude proposes; it never writes to the design
   3. lay(c)     code lays exactly that with the catalogue's units (placeModAt, made to measure where the unit is), paints
                 each by the look, moves the TV to its column and checks it: a part on a door's swing or narrowing a way
                 through is taken out and said. Ctrl+Z undoes it (js/unit_tools.js keeps every step)

   Since 14 Dec 2026 (PD: "Just have it pick from these 10"): Claude picks one of PD's ten TV walls (js/tv_wall_rules.js
   TEN) for the space and may edit it with the edits a laid wall takes (TVW.EDITS: shelves, the console's fronts, the panel,
   a panel on the panel, the flanks); the canvas makes the edits by the builder's rules, the backend fits and translates it,
   and it is laid as a wall from the builder (js/tv_wall_home.js), the console in V3's bays. The columns below (KINDS, lay)
   stay for a composition laid by hand and for the builder's translation.
   SCComposer.compose({ by })   all three on the open design; returns { read, pick, edits, why, did, refused, usd }
   SCComposer.read()            the measured space (what goes to Claude)
   SCComposer.lay(composition)  a composition laid (from a saved one, or by hand)
   On this Mac only, with the agents server running: never in the deployed build. */
(function(){
  if(window.SC_DEPLOY) return;
  const BASE='http://127.0.0.1:5294';
  const cat=()=>(typeof HL_CATALOGUE!=='undefined' && HL_CATALOGUE) || {};
  const FTpx=()=>(typeof FT!=='undefined' ? FT : 26);
  const MM=mm=>mm/304.8*FTpx(), toMm=px=>Math.round(px/FTpx()*304.8);
  const H=s=>s==='T' || s==='B';
  const defOf=g=>MODULES[g.getAttr('modType')]||{}, roleOf=g=>((defOf(g).hl)||{}).role || '';
  const along=(room, side, g)=>H(side) ? g.x()-room.x() : g.y()-room.y();
  const SIDE={ 0:'T', 180:'B', 270:'L', 90:'R' }, sideOfUnit=g=>SIDE[((Math.round(g.rotation())%360)+360)%360];
  const toast=(h, ms)=>{ if(window.SCHomes && SCHomes.toast) SCHomes.toast(h, ms); };
  const esc=s=>String(s==null?'':s).replace(/[&<>"']/g, c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const live=id=>{ const d=MODULES[id]; return d && d.hl && !d.closed && !d.discontinued && !d.src && !d.hl.preset && !d.v3tv; };   // V3's bays (js/v3_tvunit.js) are laid by their own path
  const ids=f=>Object.keys(MODULES).filter(id=>live(id) && f(MODULES[id]));
  const priceAt=(id, wMm)=>{ const d=MODULES[id]; if(typeof HL_PRICE!=='function') return d.price||null; try{ const p=HL_PRICE(d, wMm/304.8, d.heightFt, d.depthFt); return p ? Math.round(p.price) : null; }catch(e){ return null; } };

  /* ---------------- the parts a TV wall can be built from (structure, the same in every look) ---------------- */
  // each kind: its catalogue units, how it sits, its sizes. A kind made to measure takes any width in its range; one with
  // fixed widths takes the widest that fits its column
  const KINDS={
    console_floating:{ what:'a floating TV console (drawers and an open shelf), hung 400 mm off the floor', sits:'wall', pick:d=>d.hl.role==='tvHanging' },
    console_floor:{ what:'a TV console standing on the floor', sits:'floor', pick:d=>d.hl.role==='tvConsole' },
    backdrop_panel:{ what:'a backdrop panel behind the TV, made to measure, from just over the console (or 150 mm off the floor) to about 2.1 m tall; panels up to 1200 mm wide join for a wider backdrop', sits:'over the console', pick:d=>d.hl.code==='WP-VP-SQ', join:true },
    fluted_panel:{ what:'fluted panelling from the floor to the ceiling, made to measure in 125 mm steps', sits:'floor', pick:d=>d.hl.code==='E3-FLUTED-PANELLING' },
    tall_glass:{ what:'a tall glass display cabinet, 2.1 m', sits:'floor', pick:d=>d.hl.role==='livingTallGlass' && (d.heightFt*304.8)>=2000 },
    tall_open:{ what:'a tall open shelf unit, 2.1 m', sits:'floor', pick:d=>d.hl.role==='livingSideOpen' && (d.heightFt*304.8)>=2000 },
    tall_closed:{ what:'a tall closed storage unit, 2.1 m', sits:'floor', pick:d=>d.hl.role==='livingTall1S' && (d.heightFt*304.8)>=2000 },
    wall_unit_over:{ what:'a wall cabinet over the TV at 1.65 m (over a console column only)', sits:'over the console', pick:d=>d.hl.role==='tvWallUnit' },
    open_shelves:{ what:'open wall shelves at 1.7 m, made to measure', sits:'wall', pick:d=>d.hl.code==='OW-UNIT' },
  };
  function kinds(){
    const out={};
    Object.entries(KINDS).forEach(([k, K])=>{
      const list=ids(K.pick); if(!list.length) return;
      const sz=list.map(id=>HL_SIZES(MODULES[id], 'w')).find(Boolean), made=sz && sz.max>sz.min && list.length===1;
      const widths=[...new Set(list.map(id=>Math.round(MODULES[id].wFt*304.8)))].sort((a, b)=>a-b);
      const e={ what:K.what, sits:K.sits };
      if(K.join){ e.min=200; e.join=true; e.note='any width: panels of up to 1200 mm side by side'; }
      else if(made){ e.min=sz.min; e.max=sz.max; e.step=sz.step; }
      else e.widths=widths;
      const at=K.join ? [600, 1200] : made ? [sz.min, Math.round((sz.min+sz.max)/2/5)*5, sz.max] : widths;
      e.price_inr={}; at.forEach(w=>{ const id=pickId(k, w); if(id){ const p=priceAt(id, Math.min(w, (HL_SIZES(MODULES[id], 'w')||{}).max || w)); if(p) e.price_inr[w]=p; } });
      e.height_mm=Math.round(MODULES[list[0]].heightFt*304.8); if(MODULES[list[0]].mountFt) e.mount_mm=Math.round(MODULES[list[0]].mountFt*304.8);
      out[k]=e;
    });
    return out;
  }
  // the unit for a kind at a width: one made to measure across it, else the widest that fits (the cheapest of those)
  function pickId(kind, wMm){
    const K=KINDS[kind]; if(!K) return null; const list=ids(K.pick); if(!list.length) return null;
    const made=list.find(id=>{ const r=HL_SIZES(MODULES[id], 'w'); return r && r.max>r.min && wMm>=r.min-0.5 && wMm<=r.max+0.5; });
    if(made) return made;
    const fit=list.filter(id=>Math.round(MODULES[id].wFt*304.8)<=wMm+1).sort((a, b)=>(MODULES[b].wFt-MODULES[a].wFt) || ((priceAt(a, MODULES[a].wFt*304.8)||0)-(priceAt(b, MODULES[b].wFt*304.8)||0)));
    // a drawer-and-open-shelf console over a plain one (the photos' consoles), when both come at the width
    if(kind==='console_floating'){ const w=fit.length ? MODULES[fit[0]].wFt : 0, same=fit.filter(id=>MODULES[id].wFt===w); return same.find(id=>/OSPO/.test(MODULES[id].hl.code)) || same[0] || null; }
    return fit[0] || null;
  }

  /* ---------------- 1. the space ---------------- */
  function space(){
    const LVs=layer.find('.room').filter(r=>window.SCSpace && SCSpace.isLiving(r)); if(!LVs.length) return null;
    const tv=layer.find('.sku').find(n=>!n.getAttr('prop') && /^(tv|hlf_tv)/.test(n.getAttr('skuId')||'') && LVs.includes(roomOf(n)));
    const room=tv ? roomOf(tv) : SCSpace.host(LVs[0]), parts=SCSpace.of(room);
    let side=null;
    if(tv){ const b=boxOf(tv), d={ T:b.y-room.y(), B:room.y()+room.height()-(b.y+b.h), L:b.x-room.x(), R:room.x()+room.width()-(b.x+b.w) }; side=Object.keys(d).sort((p,q)=>d[p]-d[q])[0]; }
    return { room, parts, tv, side };
  }
  const homeSqft=()=>Math.round(layer.find('.room').filter(r=>!/balcony|utility|duct|shaft/i.test(r.getAttr('rtype')||'')).reduce((s, r)=>s+r.width()*r.height(), 0)/(FTpx()*FTpx()));
  const theme=()=>{ const s=(typeof currentCustomer!=='undefined' && currentCustomer && currentCustomer.signals) || {}; return s.theme && window.SCLivingThemes ? SCLivingThemes.theme(s.theme) : null; };
  const shadeName=code=>{ if(!code) return null; const f=(cat().finish_library||[]).find(x=>x.code===code); return f ? `${f.name} (${f.finish})` : code; };
  // the TV wall's own units: what a composition replaces
  const WALL_ROLE=/^tv|^livingBase|^livingTop|Panel$|^wallPanel|^flutedPanel|^wallTrim|^openWallShelf|^shelfOpen|^livingTallGlass|^livingSideOpen|^livingTall1S|^display$|^livingWall$/;
  function wallUnits(sp){ const [a, b]=longestClearOnSide(sp.room, sp.side), F=FTpx();
    return layer.find('.modular').filter(g=>sideOfUnit(g)===sp.side && WALL_ROLE.test(roleOf(g)) && (roomOf(g)===sp.room || Math.abs((H(sp.side) ? g.y()-sp.tv.y() : g.x()-sp.tv.x()))<F*3) && along(sp.room, sp.side, g)>a-F && along(sp.room, sp.side, g)<b+F); }

  // the money: the woodwork the customer pays against its budget (at most min(₹50,000, 5%) over, PD 15 Oct 2026), and so
  // what is left for the TV wall at list price once the rest of the home is paid for
  function wallMoney(sp){
    const F=window.SCBudgetFit; if(!F || !F.woodPays || !F.woodBudget) return null;
    const pays=F.woodPays(), budget=F.woodBudget(); if(!(budget>0)) return null;
    const list=layer.find('.modular').reduce((s, g)=>s+(+g.getAttr('price')||0), 0), ratio=list>0 ? Math.min(1, pays/list) : 0.75;
    const wallList=Math.round(wallUnits(sp).reduce((s, g)=>s+(+g.getAttr('price')||0), 0));
    const room=budget+(F.allowance ? F.allowance(budget) : 0)-(pays-wallList*ratio);
    return { ratio, wallList, left:Math.max(0, Math.round(room/ratio/1000)*1000), pays:Math.round(pays), budget:Math.round(budget) };
  }
  function read(){
    const sp=space(); if(!sp) return { error:'No living room in this design' };
    if(!sp.tv || !sp.side) return { error:'No TV in the living room to build a TV wall round' };
    const room=sp.room, side=sp.side, [a, b]=longestClearOnSide(room, side), L=H(side) ? room.width() : room.height();
    const rel=px=>toMm(px-a);
    const openings=(room.openings||[]).filter(o=>o.getAttr('side')===side).map(o=>{ const c=o.getAttr('off'), w=o.getAttr('wpx'); return { kind:o.getAttr('openType')||'door', from_mm:rel(c-w/2), to_mm:rel(c+w/2) }; });
    const tvB=boxOf(sp.tv), tvC=H(side) ? tvB.x+tvB.w/2-room.x() : tvB.y+tvB.h/2-room.y();
    const sofa=layer.find('.sku').find(n=>/sofa/i.test(`${n.getAttr('skuId')} ${n.getAttr('skuName')}`) && sp.parts.includes(roomOf(n)));
    let seat=null;
    if(sofa){ const s=boxOf(sofa), d=side==='T' ? s.y-room.y() : side==='B' ? room.y()+room.height()-(s.y+s.h) : side==='L' ? s.x-room.x() : room.x()+room.width()-(s.x+s.w);
      seat={ what:sofa.getAttr('skuName'), width_mm:toMm(H(side) ? s.w : s.h), from_wall_mm:toMm(d), centre_mm:rel(H(side) ? s.x+s.w/2-room.x() : s.y+s.h/2-room.y()) }; }
    const others=['T','B','L','R'].filter(s=>s!==side).map(s=>{ const [p, q]=longestClearOnSide(room, s); return { wall:s, length_mm:toMm(H(s) ? room.width() : room.height()), clear_mm:toMm(q-p), openings:(room.openings||[]).filter(o=>o.getAttr('side')===s).map(o=>o.getAttr('openType')||'door') }; });
    const now=wallUnits(sp).map(g=>({ kind:roleOf(g), code:(defOf(g).hl||{}).code, width_mm:toMm((g.getAttr('wft')||defOf(g).wFt)*FTpx()), at_mm:rel(along(room, side, g)) }));
    const t=theme(), F=window.SCBudgetFit, last=F && F.last, split=last && last.split && last.split.rooms;
    let livingShare=null; try{ const r=split && (split.living || split.livingRoom); if(r) livingShare=Math.round((r.budget || r.amount || (r.share && last.woodBudget*r.share) || 0)); }catch(e){}
    const money=wallMoney(sp);
    return {
      room:'living', home:{ sqft:homeSqft(), bhk:(currentCustomer && currentCustomer.salesforce && currentCustomer.salesforce.config) || null,
        budget_inr:F && F.budget ? F.budget() : null, woodwork_budget_inr:F && F.woodBudget ? Math.round(F.woodBudget()) : null, living_share_inr:livingShare,
        tv_wall_budget_inr:money ? money.left : null, tv_wall_budget_note:money ? `what the whole home's woodwork leaves for this TV wall, at list price (before the ${Math.round((1-money.ratio)*100)}% discount): the TV wall now costs ${money.wallList} at list; the kinds' prices below are list prices too` : null },
      living_space:sp.parts.map(r=>({ name:r.getAttr('roomLabel') || r.getAttr('rtype'), width_mm:toMm(r.width()), depth_mm:toMm(r.height()) })),
      room_mm:[toMm(room.width()), toMm(room.height())],
      wall:{ side, length_mm:toMm(L), clear_from_mm:toMm(a), clear_mm:toMm(b-a), openings, tv_centre_mm:rel(tvC), tv_width_mm:toMm(H(side) ? tvB.w : tvB.h),
        ceiling_mm:Math.round((window.HL_JOINERY_CEIL ? HL_JOINERY_CEIL(room) : (typeof WALL_H==='number' ? WALL_H : 9))*304.8), now },
      seating:seat, other_walls:others,
      look:t ? { name:t.name, words:t.words, main:shadeName(t.cabinets.tv), second:shadeName(t.cabinets.tvPanel), accent:shadeName((t.feature && (t.feature.panel || t.feature.fluted)) || null), feature:(t.feature && t.feature.look) || null } : null,
      kinds:kinds(),
    };
  }

  /* ---------------- 3. laying it ---------------- */
  // the floor each swinging door sweeps, in every room (as furnitureKeepouts has them, without the units)
  function doorSwings(){ const out=[];
    layer.find('.room').forEach(room=>(room.openings||[]).forEach(o=>{ if(o.getAttr('openType')!=='door' || o.getAttr('slide') || o.getAttr('open')) return;   // an opening with no door (an open join) swings nothing
      const s=o.getAttr('side'), c=o.getAttr('off'), w=o.getAttr('wpx'), d=w+8, rx=room.x(), ry=room.y(), rw=room.width(), rh=room.height();
      out.push(s==='T' ? { x:rx+c-w/2, y:ry, w, h:d } : s==='B' ? { x:rx+c-w/2, y:ry+rh-d, w, h:d } : s==='L' ? { x:rx, y:ry+c-w/2, w:d, h:w } : { x:rx+rw-d, y:ry+c-w/2, w:d, h:w }); }));
    return out; }
  function shadeFor(kind, finish){
    const t=theme(); if(!t) return null; const C=t.cabinets||{}, Fx=t.feature||{};
    if(finish==='main') return C.tv || null;
    if(finish==='second') return C.tvPanel || C.tv || null;
    return kind==='fluted_panel' ? (Fx.fluted || C.tv) : (Fx.panel || C.tvPanel || null);
  }
  const paint=(g, code)=>{ if(code && window.SCFinishes && SCFinishes.paint) try{ SCFinishes.paint(code, 'tv', { quiet:true, units:[g] }); }catch(e){} };
  const intoRoom=(g, room)=>{ const r0=g.rotation()*Math.PI/180, fx=-Math.sin(r0), fy=Math.cos(r0); for(let k=1;k<=8 && roomOf(g)!==room;k++) g.position({ x:g.x()+fx*2, y:g.y()+fy*2 }); };
  const sized=(g, wMm)=>{ g.setAttr('wft', wMm/304.8); g.offsetX(wMm/304.8*FTpx()/2); redrawModule(g); repriceModule(g); };

  // the seating as composed: the sofa, chair and centre table in the look's pieces, the rug at its size (a TV wall laid from
  // the builder by hand lays the wall alone)
  function seat(c, sp, did){
    const F=FTpx();
    // the seating in the look's own pieces (PD, 13 Dec 2026: the sofa and the rug in different colours): the sofa, the
    // accent chair and the centre table swapped where they stand for the theme's, when the catalogue draws them
    const t=theme();
    if(t && typeof addSku==='function' && typeof SKUS!=='undefined'){
      const F=cat().furniture||[], byCode=c=>{ const f=c && F.find(x=>x.code===c || x.id===c); return f && !f.closed && SKUS[f.id] ? f : null; };
      const want=[['sofa', /sofa/i, byCode(window.SC_THEME_SOFA ? SC_THEME_SOFA(t) : t.sofa)], ['chair', /accent chair|lounge chair|armchair/i, byCode(t.chair)], ['centre table', /centre table|coffee table/i, byCode(t.coffee)]];
      want.forEach(([what, re, f])=>{ if(!f) return;
        layer.find('.sku').filter(n=>!n.getAttr('prop') && sp.parts.includes(roomOf(n)) && re.test(n.getAttr('skuName')||'') && !/dining/i.test(n.getAttr('skuName')||'')).forEach(n=>{
          if(n.getAttr('skuId')===f.id) return; const at=n.position(), rot=n.rotation(), acc=n.getAttr('accepted');
          addSku(f.id, !!acc); const g=layer.find('.sku').slice(-1)[0]; if(!g || g.getAttr('skuId')!==f.id) return;
          g.position(at); g.rotation(rot); n.destroy(); did.push(`the ${what} in the look's ${f.name}`); }); });
    }
    // the rug as composed, in the look's colour
    const rug=c.seating && Array.isArray(c.seating.rug_mm) && layer.find('.rug').find(n=>sp.parts.includes(roomOf(n)) && !n.getAttr('bedRug'));
    if(rug){ const [rw, rd]=c.seating.rug_mm.map(Number); if(rw>900 && rd>900){ const t=theme(); rug.setAttrs({ wft:rw/304.8, dft:rd/304.8, offsetX:rw/304.8*F/2, offsetY:rd/304.8*F/2 }); if(t && t.rug) rug.setAttr('rugCol', t.rug); if(typeof redrawRug==='function') try{ redrawRug(rug); }catch(e){} did.push(`the rug ${rw} x ${rd} mm`); } }
  }

  function lay(c, opts){
    opts=opts||{};
    const sp=space(); if(!sp || !sp.tv || !sp.side) return { error:'No living room TV wall' };
    const room=sp.room, side=sp.side, F=FTpx(), [a, b]=longestClearOnSide(room, side), did=[], refused=[], made=[];
    const before=window.SpaceRules && SpaceRules.unreached ? SpaceRules.unreached() : [];
    wallUnits(sp).forEach(g=>g.destroy());
    // and what an earlier TV wall laid in this room wherever it ended up (a part pushed round the corner onto the next wall
    // stood there after the wall was laid again, in the way of the console: PD, 15 Dec 2026)
    layer.find('.modular').filter(g=>roomOf(g)===room && g.getAttr('composed')).forEach(g=>g.destroy());
    let cur=a+MM(+c.tv_wall.start_mm||0), tvAt=null;
    for(const col of c.tv_wall.columns){
      const colW=+col.width_mm, colC=cur+MM(colW)/2; cur+=MM(colW);
      if(col.role==='tv') tvAt=colC;
      if(col.role==='gap') continue;
      let consoleTop=null;
      // the floor and wall pieces first, so the backdrop knows where the console's top is
      const order=(col.layers||[]).slice().sort((p, q)=>(/^(backdrop_panel|wall_unit_over)$/.test(p.kind) ? 1 : 0)-(/^(backdrop_panel|wall_unit_over)$/.test(q.kind) ? 1 : 0));
      for(const l of order){
        // a layer may carry its own width, centre (mm from the wall's clear start) and shade (a TV wall from the builder does)
        const code=l.code || shadeFor(l.kind, l.finish), w=+l.width_mm || colW, c0=l.at_mm!=null ? a+MM(+l.at_mm) : colC;
        if(l.kind==='backdrop_panel'){
          const src=pickId('backdrop_panel', 1200); if(!src || typeof HL_LINE_MADE!=='function'){ refused.push('the backdrop panel: not in the catalogue'); continue; }
          const mountFt=l.mount_mm!=null ? Math.max(+l.mount_mm/304.8, consoleTop!=null ? consoleTop+0.15 : 0) : consoleTop!=null ? consoleTop+0.15 : 0.5, wallH=(window.HL_JOINERY_CEIL ? HL_JOINERY_CEIL(room) : (typeof WALL_H==='number' ? WALL_H : 9)), hMm=Math.min(+l.height_mm || 2100, Math.round((wallH-0.55-mountFt)*304.8));
          if(hMm<900){ refused.push('the backdrop panel: too little wall over the console'); continue; }
          const n=Math.max(1, Math.ceil(w/1200)), pw=Math.round(w/n);
          for(let i=0;i<n;i++){ const g=placeModAt(HL_LINE_MADE(src, Math.round(mountFt*304.8)), room, side, c0-MM(w)/2+MM((i+0.5)*pw)); if(!g) continue;
            g.setAttr('hft', hMm/304.8);
            // a custom back (PD, 14 Dec 2026: relative figures, the system computes): its figure over the catalogue panel, its metres shared over the panels it is laid as
            if(l.back && (l.back.factor!==1 || (l.back.metres||[]).length)) g.setAttr('customBack', { factor:l.back.factor, why:l.back.why, metres:(l.back.metres||[]).map(x=>Object.assign({}, x, { m:+(x.m/n).toFixed(3) })), estimate:true });
            sized(g, pw); paint(g, code); intoRoom(g, room);
            // a panel laid on another stands proud of it by its own thickness (PD, 14 Dec 2026: "a panel over a panel")
            if(+l.proud_mm>0){ const d0=g.getAttr('dft')||MODULES[g.getAttr('modType')].depthFt||0.1, dd=+l.proud_mm/304.8, r0=g.rotation()*Math.PI/180;
              g.setAttr('dft', d0+dd); g.position({ x:g.x()-Math.sin(r0)*dd*F/2, y:g.y()+Math.cos(r0)*dd*F/2 }); g.setAttr('onPanel', true); redrawModule(g); repriceModule(g); }
            if(l.group) g.setAttr('tvGroup', l.group); made.push(g); }
          did.push(`${+l.proud_mm>0 ? 'a panel on the panel' : 'backdrop'} ${w} mm (${n} panel${n>1?'s':''})`); continue;
        }
        let id=pickId(l.kind, w); if(!id){ refused.push(`${l.kind.replace(/_/g, ' ')} at ${w} mm: none in the catalogue fits`); continue; }
        // open wall shelves, or a tower the builder starts off the floor, hung where the wall has them (a wall from the builder
        // sends their bottom), under the ceiling, the floor under them open (PD, 15 Dec 2026)
        if(l.mount_mm!=null && /^(open_shelves|tall_open|tall_glass)$/.test(l.kind) && typeof HL_LINE_MADE==='function'){ const d0=MODULES[id], ceil=Math.round((window.HL_JOINERY_CEIL ? HL_JOINERY_CEIL(room) : (typeof WALL_H==='number' ? WALL_H : 9))*304.8), hMm=Math.round((d0.heightFt||0)*304.8);
          const m=Math.max(0, Math.min(+l.mount_mm, ceil-50-hMm)); if(Math.abs(m-Math.round((d0.mountFt||0)*304.8))>2){ const src=id; id=HL_LINE_MADE(src, Math.round(m)); MODULES[id].mat=`${MODULES[src].mat||''}, hung at ${Math.round(m)} mm`; } }
        if(l.kind==='wall_unit_over' && consoleTop==null){ refused.push('the wall cabinet over the TV: no console under it'); continue; }
        const g=placeModAt(id, room, side, c0); if(!g){ refused.push(`${l.kind.replace(/_/g, ' ')}: not placed`); continue; }
        const r=HL_SIZES(MODULES[id], 'w'); if(r && r.max>r.min) sized(g, Math.max(r.min, Math.min(r.max, Math.round(w/(r.step||1))*(r.step||1))));
        paint(g, code); if(l.group) g.setAttr('tvGroup', l.group);   // modular or non-modular, from the backend (engine/tv-wall.mjs, PD 16 Dec 2026)
        made.push(g); if(Array.isArray(l.bays) && l.bays.length) g.setAttr('wantBays', l.bays);   // its fronts as V3's bays, built after (js/tv_wall_home.js)
        const d=MODULES[id]; if(/^console/.test(l.kind)) consoleTop=(d.mountFt||0)+(g.getAttr('hft')||d.heightFt||0);
        did.push(`${l.kind.replace(/_/g, ' ')} ${toMm((g.getAttr('wft')||d.wFt)*F)} mm (${d.hl.code})`);
      }
    }
    // the TV on its column
    if(tvAt!=null){ const tb=boxOf(sp.tv), now=H(side) ? tb.x+tb.w/2-room.x() : tb.y+tb.h/2-room.y(), dd=tvAt-now;
      if(Math.abs(dd)>1){ if(H(side)) sp.tv.x(sp.tv.x()+dd); else sp.tv.y(sp.tv.y()+dd); did.push('the TV centred on its column'); } }
    // the checks: nothing on a door's swing, no way through narrowed
    const keep=doorSwings();
    made.slice().forEach(g=>{ const B=boxOf(g); if(keep.some(k=>overlapsRect({ x:B.x+1, y:B.y+1, w:B.w-2, h:B.h-2 }, k))){ refused.push(`${(defOf(g).hl||{}).code}: on a door's swing, taken out`); g.destroy(); made.splice(made.indexOf(g), 1); } });
    const after=window.SpaceRules && SpaceRules.unreached ? SpaceRules.unreached() : [], worse=after.filter(x=>!before.includes(x));
    if(worse.length) refused.push(`a way through is narrower: ${worse.join(', ')} (check)`);
    made.forEach(g=>g.setAttr('composed', { by:opts.by || 'claude', id:opts.id || null }));
    if(!opts.wallOnly) seat(c, sp, did);
    layer.find('.modular').forEach(g=>{ try{ redrawModule(g); }catch(e){} });
    if(typeof selectNode==='function') try{ selectNode(null); }catch(e){}
    if(typeof updateSummary==='function') try{ updateSummary(); }catch(e){}
    // the budget: said, never cut here (Fit to budget is the person's, and it might take the wall it was asked for)
    const BF=window.SCBudgetFit; if(BF && BF.woodPays && BF.woodBudget){ const b=BF.woodBudget(), over=BF.woodPays()-b-(BF.allowance ? BF.allowance(b) : 0);
      if(b>0 && over>1000) refused.push(`the woodwork is now ₹${Math.round(over).toLocaleString('en-IN')} past its budget's allowance: Fit to budget, or compose again for a leaner wall`); }
    if(typeof refresh3DIfActive==='function') try{ refresh3DIfActive(); }catch(e){}
    layer.batchDraw();
    const out={ did, refused, units:made.length }; Object.defineProperty(out, 'made', { value:made, enumerable:false }); return out;
  }

  /* ---------------- 2. Claude, then the laying ---------------- */
  let busy=false;
  // the ten (PD, 14 Dec 2026: "Just have it pick from these 10"): each as Claude reads it, its parts layer by layer in the
  // builder's words (TVW.sig), and the edits a laid wall takes (TVW.editable), the finishes listed once
  async function within(){
    const H=window.SCTvWallHome, T=window.TVW; if(!H || !T) return { error:'The TV wall builder is not loaded on this page' };
    const ten=(await H.walls()).filter(w=>w.ten); if(!ten.length) return { error:'PD\'s ten did not come from SpaceCraft\'s backend' };
    const parts=spec=>{ const c=T.clean(spec), o={}; ['panel', 'surface', 'overlay', 'flanks', 'console', 'storage', 'ledge', 'light', 'decor'].forEach(k=>{ const v=T.sig(c, k); if(v && v!=='none') o[k]=v; }); return o; };
    const ed=T.editable(), finishes=Object.keys(T.MATERIALS); Object.values(ed).forEach(e=>{ if(e.finishes) e.finishes='any of the finishes'; });
    return { ten, brief:{ ten:ten.map(w=>({ name:w.name, note:w.note, drawn_at_mm:[w.spec.wall.w, w.spec.wall.h], parts:parts(w.spec) })), edits:ed, finishes } };
  }
  async function compose(opts){
    opts=opts||{};
    if(busy) return { error:'Composing already' };
    if(window.SCLock && SCLock.locked && SCLock.locked()) return { error:'The quotation is locked' };
    const space=read(); if(space.error){ toast(esc(space.error)); return space; }
    const W=await within(); if(W.error){ toast(esc(W.error)); return W; }
    delete space.kinds; Object.assign(space, W.brief);   // Claude picks among the ten, not from loose parts
    busy=true; toast('Reading the living room and picking its TV wall from the ten with Claude (about a minute)…', 60000);
    try{
      const r=await fetch(BASE+'/api/compose', { method:'POST', headers:{ 'Content-Type':'application/json' },
        body:JSON.stringify({ home:(window.SC_PROJECT && (SC_PROJECT.key || SC_PROJECT.tempId)) || null, by:opts.by || null, space }) });
      const j=await r.json().catch(()=>({ error:'The agents server answered badly' }));
      if(!r.ok || !j.composition){ const e=j.error || `The agents server answered ${r.status}`; toast(`Not composed: ${esc(e)}`, 8000); return { error:e, usd:j.usd }; }
      const c=j.composition, base=W.ten.find(w=>w.name===c.pick);
      if(!base){ toast(`Not composed: Claude picked ${esc(c.pick)}, not one of the ten`, 8000); return { error:'no such wall', usd:j.usd }; }
      // its edits made by the builder's rules: an edit the form refuses, or that breaks a must, is left out and said
      let ed=window.TVW.edit(base.spec, c.edits||[]), kept=(c.edits||[]).filter(e=>ed.done.includes(e.path));
      const said=ed.refused.slice();
      if(ed.broken.length){ said.push(`its edits break a must (${ed.broken.join('; ')}), so ${c.pick} is laid as it is`); ed=window.TVW.edit(base.spec, []); kept=[]; }
      const wall={ name:kept.length ? `${c.pick}, edited` : c.pick, base:c.pick, edits:window.TVW.describe(window.TVW.clean(base.spec), ed.spec).map(x=>x.text), spec:ed.spec };
      const t=await window.SCTvWallHome.translate(wall); if(t.error){ toast(`Not laid: ${esc(t.error)}`, 8000); return { error:t.error, usd:j.usd }; }
      const laid=window.SCTvWallHome.layTranslated(wall, t, { by:'claude' }); if(laid.error){ toast(`Not laid: ${esc(laid.error)}`, 8000); return { error:laid.error, usd:j.usd }; }
      await laid.bays;
      const sp=space && space.wall ? (function(){ try{ const L=layer.find('.room').filter(r=>window.SCSpace && SCSpace.isLiving(r)); const tv=layer.find('.sku').find(n=>!n.getAttr('prop') && /^(tv|hlf_tv)/.test(n.getAttr('skuId')||'') && L.includes(roomOf(n))); const room=roomOf(tv); return { room, parts:SCSpace.of(room) }; }catch(e){ return null; } })() : null;
      if(sp) seat(c, sp, laid.did);
      layer.find('.modular').forEach(g=>{ try{ redrawModule(g); }catch(e){} }); if(typeof updateSummary==='function') try{ updateSummary(); }catch(e){} if(typeof refresh3DIfActive==='function') try{ refresh3DIfActive(); }catch(e){} layer.batchDraw();
      const refused=laid.refused.concat(said);
      if(currentParams) currentParams.composed=Object.assign({}, currentParams.composed, { living:{ id:j.id, at:new Date().toISOString(), read:c.read, why:c.why, pick:c.pick, edits:wall.edits, seating:c.seating, more:c.with_more_budget || null, did:laid.did, refused, notes:t.notes, usd:j.usd } });
      if(typeof autosave==='function') try{ autosave(); }catch(e){}
      toast(`<b>TV wall: ${esc(c.pick)}</b>${wall.edits.length ? ` with ${wall.edits.length} edit${wall.edits.length>1 ? 's' : ''}` : ''}: ${esc(laid.did.join(', '))}.${refused.length ? ` Not laid: ${esc(refused.join('; '))}.` : ''} Edit TV wall changes it; Ctrl+Z undoes it.`, 12000);
      return { id:j.id, read:c.read, why:c.why, pick:c.pick, edits:wall.edits, seating:c.seating, more:c.with_more_budget, did:laid.did, refused, notes:t.notes, usd:j.usd, composition:c };
    } catch(e){ toast(`Not composed: ${/fetch/i.test(String(e.message||e)) ? 'the agents server is not running (npm start in SpaceCraft Alterego/agents).' : esc(e.message||e)}`, 8000); return { error:String(e.message||e) }; }
    finally{ busy=false; }
  }

  /* ---------------- on the canvas: a Compose chip beside Review, and what Claude saw and why ---------------- */
  const CSS=`#scComposeChip{border:1px solid var(--line);background:#fff;border-radius:100px;padding:5px 12px;font:700 12px var(--font);color:var(--royal);cursor:pointer;white-space:nowrap;margin-left:6px}
  #scComposeChip[disabled]{color:var(--grey);cursor:wait}
  #scCompose{position:fixed;top:64px;left:50%;transform:translateX(-50%);width:min(560px,92vw);max-height:70vh;overflow:auto;background:#fff;border:1px solid var(--line);border-radius:12px;box-shadow:0 12px 40px rgba(0,0,0,.18);padding:16px 18px;z-index:60;font:13px/1.5 var(--font);color:#000}
  #scCompose h4{margin:0 0 8px;font:700 14px var(--font);color:var(--royal)} #scCompose .k{font:700 11px var(--font);color:var(--grey);text-transform:uppercase;letter-spacing:.04em;margin:10px 0 2px}
  #scCompose .x{position:absolute;top:10px;right:12px;border:0;background:none;font-size:18px;cursor:pointer;color:var(--grey)} #scCompose ul{margin:2px 0 0 18px;padding:0}`;
  let last=null, going=false;
  function chip(){
    let b=document.getElementById('scComposeChip');
    const kept=typeof currentParams!=='undefined' && currentParams && currentParams.composed && currentParams.composed.living;   // what was composed for this design, kept with it
    if(!last && kept && kept.read && layer.find('.modular').some(g=>g.getAttr('composed'))) last=Object.assign({ did:[], refused:[] }, kept);
    if(last && !layer.find('.modular').some(g=>g.getAttr('composed'))) last=null;
    const at=document.getElementById('scReviewChip') || document.getElementById('scCheck'); if(!at) return;
    if(!b){ if(!document.getElementById('scComposeCss')){ const st=document.createElement('style'); st.id='scComposeCss'; st.textContent=CSS; document.head.appendChild(st); }
      b=document.createElement('button'); b.id='scComposeChip'; b.type='button'; b.onclick=()=>last && !going ? show(last) : go(); at.insertAdjacentElement('afterend', b); }
    let ok=false; try{ const sp=space(); ok=!!(sp && sp.tv && sp.side); }catch(e){}
    b.style.display=ok ? '' : 'none'; b.disabled=going;
    b.textContent=going ? 'Composing the TV wall…' : last ? 'TV wall: composed' : 'Compose TV wall';
    b.title=last ? 'What Claude saw in the living room and why it composed the TV wall so; compose it again from there' : 'Claude reads the living room (the wall, the doors, the sofa, the budget, the look) and composes its TV wall; SpaceCraft lays and checks it. Ctrl+Z undoes it';
  }
  async function go(){ if(going) return; going=true; chip(); let r; try{ r=await compose({}); } finally{ going=false; } if(r && !r.error){ last=r; show(r); } else if(r && r.error) fail(r.error); chip(); }
  // PD, 14 Dec 2026: "the Compose TV Wall button is not working ... there's no action". It was saying why at the bottom of
  // the screen, under the design-made-ahead banner. A composition that fails now says so in the panel under the top bar,
  // where the button is, with what to do and Try again.
  function fail(e){
    let p=document.getElementById('scCompose'); if(!p){ p=document.createElement('div'); p.id='scCompose'; document.body.appendChild(p); }
    const down=/not running|fetch/i.test(e);
    p.innerHTML=`<button class="x" title="Close">×</button><h4>The TV wall was not composed</h4>
      <div>${down ? 'Compose asks Claude through SpaceCraft\'s agents server, and it is not running on this Mac. Start it in a terminal tab: <b>npm start</b> in <b>SpaceCraft Alterego/agents</b> (127.0.0.1:5294), then Try again.' : esc(e)}</div>
      <div style="margin-top:12px;display:flex;gap:8px"><button class="again" style="border:0;background:var(--royal);color:#fff;border-radius:6px;padding:6px 12px;font:700 12px var(--font);cursor:pointer">Try again</button>${window.SCTvWallHome ? '<button class="edit" style="border:1px solid var(--line);background:#fff;border-radius:6px;padding:6px 12px;font:700 12px var(--font);cursor:pointer">Edit TV wall by hand</button>' : ''}</div>`;
    p.style.display='block';
    p.querySelector('.x').onclick=()=>p.style.display='none';
    p.querySelector('.again').onclick=()=>{ p.style.display='none'; go(); };
    const ed=p.querySelector('.edit'); if(ed) ed.onclick=()=>{ p.style.display='none'; SCTvWallHome.edit(); };
  }
  function show(r){
    let p=document.getElementById('scCompose'); if(!p){ p=document.createElement('div'); p.id='scCompose'; document.body.appendChild(p); }
    p.innerHTML=`<button class="x" title="Close">×</button><h4>The TV wall, composed for this room</h4>
      <div class="k">What Claude saw</div><div>${esc(r.read)}</div>
      ${r.pick ? `<div class="k">Picked from the ten</div><div>${esc(r.pick)}${(r.edits||[]).length ? `, edited: ${esc(r.edits.join('; '))}` : ', as it is'}</div>` : ''}
      <div class="k">Why this wall</div><div>${esc(r.why)}</div>
      <div class="k">Laid</div><ul>${r.did.map(x=>`<li>${esc(x)}</li>`).join('')}</ul>
      ${r.refused.length ? `<div class="k">Not laid</div><ul>${r.refused.map(x=>`<li>${esc(x)}</li>`).join('')}</ul>` : ''}
      ${r.seating ? `<div class="k">Seating</div><div>${esc(r.seating.arrangement)}, ${Math.round(r.seating.distance_mm/100)/10} m from the TV wall</div>` : ''}
      ${r.more ? `<div class="k">With more budget</div><div>${esc(r.more)}</div>` : ''}
      <div class="k">&nbsp;</div><div style="display:flex;gap:8px;align-items:center"><button type="button" class="again" style="border:1px solid var(--line);background:#fff;border-radius:6px;padding:5px 12px;font:700 12px var(--font);color:var(--royal);cursor:pointer">Compose again</button>${window.SCTvWallHome && SCTvWallHome.edit ? `<button type="button" class="edit" style="border:1px solid var(--line);background:#fff;border-radius:6px;padding:5px 12px;font:700 12px var(--font);color:var(--royal);cursor:pointer">Edit it</button>` : ''}<span style="color:var(--grey);font-size:12px">Ctrl+Z undoes it${r.usd!=null ? ` · this one cost $${(+r.usd).toFixed(2)} of Claude` : ''}</span></div>`;
    p.querySelector('.x').onclick=()=>p.style.display='none';
    p.querySelector('.again').onclick=()=>{ p.style.display='none'; last=null; go(); };
    const ed=p.querySelector('.edit'); if(ed) ed.onclick=()=>{ p.style.display='none'; SCTvWallHome.edit(); };
    p.style.display='';
  }
  if(typeof updateSummary==='function'){ const _u=window.updateSummary; window.updateSummary=function(){ const r=_u.apply(this, arguments); try{ chip(); }catch(e){} return r; }; }
  setTimeout(chip, 1500);

  // a unit of the living room's TV wall (what a preset or a composition replaces): the selected TV unit's panel offers the presets
  function onTvWall(g){ try{ const sp=space(); return !!(sp && sp.tv && sp.side && g && wallUnits(sp).includes(g)); }catch(e){ return false; } }
  window.SCComposer={ compose, read, lay, kinds, show, onTvWall };
})();
