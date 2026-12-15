/* ===================== SpaceCraft Canvas — template homes =====================
   A gallery of real floor plans (data/templates.js). Picking one replaces the plan on the canvas and
   designs it straight away with the HomeLane catalogue (the same rules as the design reveal: kitchen
   runs, wardrobes, TV wall, vanities ... from the live HomeLane SKUs, plus furniture), for the customer
   that's selected. Design reveal on a template re-runs it with the staged narration.
   Also keeps window.SC_HOME (which home is on the canvas) for the quotation's masthead and the
   photoreal renders. Loaded after editor.js and js/plantrace.js. */
(function(){
  if(typeof HOME_TEMPLATES==='undefined') return;
  const ORIG_LAYOUT = JSON.parse(JSON.stringify(typeof ROOM_LAYOUT!=='undefined' ? ROOM_LAYOUT : {}));   // the sample plan's own overrides
  const SAMPLE = HOME_TEMPLATES.find(t=>t.builtin);
  window.SC_HOME = SAMPLE ? { id:SAMPLE.id, name:SAMPLE.name, line:SAMPLE.line } : { id:'home', name:'Home', line:'' };
  window.SC_PLAN_ID = SAMPLE ? SAMPLE.id : null;   // which template plan is on the canvas; null once the plan is traced, drawn or opened from a home
  const esc = s => String(s==null?'':s).replace(/[&<>"]/g, c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
  const COL = { bed:'#EAF4FB', living:'#FFF3E3', kitchen:'#FDEBD9', toilet:'#E8EEF5', dress:'#EEF2F7', utility:'#F1F1EF', passage:'#F6F6F4',
    balcony:'#EAF2E6', vestibule:'#F6F1E7', service:'#F1F1EF', stoilet:'#E8EEF5' };

  // rooms of a template in feet (the built-in sample is read from its builder)
  const SAMPLE_ROOMS = [["M. Bedroom",0,0,12,16,'bed'],["Toilet 1",12,0,6,8,'toilet'],["Dress",12,8,6,8,'dress'],["Bedroom 3",18,0,11,16,'bed'],
    ["Living cum dining",29,0,23,24,'living'],["Passage",0,16,29,3.5,'passage'],["Bedroom 2",0,19.5,12,14.5,'bed'],["Powder",12,19.5,6,8,'toilet'],
    ["Toilet 2",12,27.5,6,6.5,'toilet'],["Kitchen",18,19.5,11,14.5,'kitchen'],["Utility",29,24,5,10,'utility'],["Service",34,24,7.5,10,'service'],
    ["S. Toilet",41.5,24,4,10,'stoilet'],["Vestibule",45.5,24,6.5,10,'vestibule'],["Sit out",0,-5,17,5,'balcony'],["Sit out",-5,0,5,6.5,'balcony'],
    ["Sit out",29,-5,23,5,'balcony'],["Sit out",-3.6,19.5,3.6,10.2,'balcony']];
  const roomsOf = t => t.builtin ? SAMPLE_ROOMS.map(([l,x,y,w,h,rt])=>({label:l, rtype:rt, x, y, w, h}))
    : t.rooms.map(([label, rtype, x, y, w, h, role, group])=>({label, rtype, x, y, w, h, role:role||null, group:group||null}));
  function stats(t){
    const rs=roomsOf(t), inner=rs.filter(r=>r.rtype!=='balcony');
    const carpet=inner.reduce((s,r)=>s+Math.max(0,r.w-0.4)*Math.max(0,r.h-0.4),0);
    return { rooms:inner.length, carpet:Math.round(carpet/10)*10, beds:rs.filter(r=>r.rtype==='bed').length, baths:rs.filter(r=>/toilet/.test(r.rtype)).length };
  }
  function thumbSVG(t){
    const rs=roomsOf(t), x0=Math.min(...rs.map(r=>r.x)), y0=Math.min(...rs.map(r=>r.y)), x1=Math.max(...rs.map(r=>r.x+r.w)), y1=Math.max(...rs.map(r=>r.y+r.h));
    const pad=1.2, vw=x1-x0+pad*2, vh=y1-y0+pad*2;
    const cells=rs.map(r=>`<rect x="${(r.x-x0+pad).toFixed(2)}" y="${(r.y-y0+pad).toFixed(2)}" width="${r.w.toFixed(2)}" height="${r.h.toFixed(2)}" fill="${COL[r.rtype]||'#F4F4F2'}" stroke="#2b2f36" stroke-width="${r.rtype==='balcony'?0.18:0.34}"/>`).join('');
    const labels=rs.filter(r=>r.w>=7&&r.h>=6&&/bed|living|kitchen/.test(r.rtype)).map(r=>`<text x="${(r.x-x0+pad+r.w/2).toFixed(2)}" y="${(r.y-y0+pad+r.h/2).toFixed(2)}" font-size="1.25" font-family="Inter,Arial" font-weight="700" fill="#5b6270" text-anchor="middle" dominant-baseline="middle">${esc(r.label.replace('Living cum dining','Living'))}</text>`).join('');
    return `<svg viewBox="0 0 ${vw.toFixed(2)} ${vh.toFixed(2)}" preserveAspectRatio="xMidYMid meet">${cells}${labels}</svg>`;
  }

  // corrections to the rule-based doors for one template
  function nodesNamed(l){ return layer.find('.room').filter(r=>r.getAttr('roomLabel')===l); }
  function removeDoors(a, b){
    nodesNamed(a).forEach(A=>{ nodesNamed(b).forEach(B=>{
      const nb=neighborsAll(A).filter(n=>n.node===B);
      nb.forEach(n=>{ (A.openings||[]).filter(o=>o.getAttr('openType')==='door' && !o.getAttr('open') && o.getAttr('side')===n.side).forEach(o=>{
        const c=((n.side==='T'||n.side==='B')?A.x():A.y())+o.getAttr('off'); if(c<n.a-2||c>n.b+2) return;   // on the stretch they share
        const twin=(B.openings||[]).find(q=>q.getAttr('openType')==='door' && Math.abs((((q.getAttr('side')==='T'||q.getAttr('side')==='B')?B.x():B.y())+q.getAttr('off'))-c)<3);
        [[A,o],[B,twin]].forEach(([R,op])=>{ if(!op) return; op.destroy(); R.openings=(R.openings||[]).filter(x=>x!==op); renderWalls(R); }); }); }); }); });
  }
  // a solid wall where the drawing has one (PD, 13 Dec 2026: "the south wall, where the main door is, will be just a
  // wall, and you will place a TV unit there"): the windows autoOpenings put on that side of the room come off
  function removeWindows(a, side){
    nodesNamed(a).forEach(A=>{ (A.openings||[]).filter(o=>o.getAttr('openType')==='window' && o.getAttr('side')===side).forEach(o=>{
      o.destroy(); A.openings=(A.openings||[]).filter(x=>x!==o); }); renderWalls(A); });
  }
  // the main door on a room's own outside wall, where a home has no foyer (PD, 13 Dec 2026: "A lot of homes don't have
  // foyers ... The door opens to the living room"); at: feet along the wall from its start to the door's middle, else the middle
  function mainDoor(a, side, at){
    nodesNamed(a).slice(0, 1).forEach(A=>{ const len=(side==='T'||side==='B') ? A.width() : A.height();
      const og=createOpening(A, side, at!=null ? at*FT : len/2, 'door'); og.setAttr('wpx', DOOR_MAIN*FT); buildOpeningVisual(og); renderWalls(A); });
  }
  function addDoor(a, b, widthFt, end){
    let best=null;
    nodesNamed(a).forEach(A=>neighborsAll(A).forEach(n=>{ if(n.node.getAttr('roomLabel')!==b) return; if(!best || n.b-n.a>best.n.b-best.n.a) best={A,n}; }));
    if(best) addDoorPair(best.A, best.n.side, best.n, widthFt||2.9, false, end||null);
  }

  // opts: confirm:false skips the question; design:false lays the plan only (a Homebook journey's plan, designed by the
  // designer with Design reveal); keepHome:true keeps window.SC_HOME (a Homebook project names its own home)
  async function loadTemplate(id, opts={}){
    const t=HOME_TEMPLATES.find(x=>x.id===id); if(!t) return false;
    const hasDesign = layer.find('.modular').length || layer.find('.sku').length;
    if(opts.confirm!==false && hasDesign && !confirm(`Switch to ${t.name}? The current plan and its design are replaced.`)) return false;
    closeGallery();
    if(typeof stopReveal==='function') try{ stopReveal(); }catch(e){}
    if(t.builtin){
      PlanTrace.clearPlan();
      Object.keys(ORIG_LAYOUT).forEach(k=>{ ROOM_LAYOUT[k]=JSON.parse(JSON.stringify(ORIG_LAYOUT[k])); });
      buildPlan3BHK(); autoOpenings();
    } else {
      PlanTrace.replacePlan({ id:t.id, rooms:roomsOf(t) });
      ((t.doors||{}).remove||[]).forEach(([a,b])=>removeDoors(a,b));
      ((t.doors||{}).add||[]).forEach(([a,b,w,end])=>addDoor(a,b,w,end));
      ((t.windows||{}).remove||[]).forEach(([a,side])=>removeWindows(a,side));
      if((t.doors||{}).main) mainDoor(...t.doors.main);
    }
    window.SC_PLAN_ID = t.id;
    if(!opts.keepHome) window.SC_HOME = { id:t.id, name:t.name, line:t.line };
    if(window.PlanStage) PlanStage.setFinal(t.builtin ? 'sample' : 'template');      // a template's plan is checked already: it arrives final
    if(opts.design===false){
      if(typeof clearDesign==='function') clearDesign();
      restackFloor(); selectNode(null); updateSummary(); layer.batchDraw(); zoomFit();
      if(typeof refresh3DIfActive==='function') refresh3DIfActive();
      if(!opts.keepHome) showHint(`${t.name}: this customer's floor plan. Design reveal designs it with the HomeLane catalogue.`, 6000);
      document.dispatchEvent(new CustomEvent('sc:home', { detail:window.SC_HOME }));
      return true;
    }
    showHint(`Designing ${t.name} with the HomeLane catalogue…`);
    try{ if(window.SKUS_READY) await window.SKUS_READY; }catch(e){}
    buildDesign();                                       // HomeLane modules + furniture, at the selected customer's grade/finish
    restackFloor(); selectNode(null); updateSummary(); layer.batchDraw(); zoomFit();
    if(typeof refresh3DIfActive==='function') refresh3DIfActive();
    showHint(`${t.name}: ${layer.find('.modular').length} HomeLane units placed. Open the quotation or ask the design chat for changes.`, 6000);
    document.dispatchEvent(new CustomEvent('sc:home', { detail:window.SC_HOME }));
  }

  /* ---------------- gallery ---------------- */
  const CSS=`
  #tplModal{ position:fixed; inset:0; z-index:100004; background:rgba(20,22,26,.55); display:flex; align-items:center; justify-content:center; padding:24px; font-family:Inter,Arial,sans-serif; color:#1b2230; }
  #tplModal .tp-card{ background:#fff; width:min(1120px,100%); max-height:100%; overflow:auto; border-radius:18px; box-shadow:0 26px 80px rgba(0,0,0,.4); }
  #tplModal .tp-hd{ display:flex; align-items:center; gap:12px; padding:18px 22px; border-bottom:1px solid #eceef1; background:linear-gradient(180deg,#f8faff,#fff); position:sticky; top:0; z-index:1; }
  #tplModal .tp-hd .t{ flex:1; } #tplModal .tp-hd b{ font-family:Fraunces,Georgia,serif; font-weight:600; font-size:21px; color:#284180; display:block; } #tplModal .tp-hd span{ font-size:12.5px; color:#8a8f96; }
  #tplModal .tp-x{ border:none; background:#eef0f3; color:#33363d; border-radius:9px; padding:8px 14px; font:800 12px Inter,Arial; cursor:pointer; }
  #tplModal .tp-grid{ display:grid; grid-template-columns:repeat(auto-fill,minmax(250px,1fr)); gap:16px; padding:20px 22px 24px; }
  #tplModal .tp{ border:1px solid #e6e9f0; border-radius:15px; overflow:hidden; background:#fff; display:flex; flex-direction:column; transition:box-shadow .15s, transform .15s; }
  #tplModal .tp:hover{ box-shadow:0 14px 34px -14px rgba(40,65,128,.45); transform:translateY(-2px); }
  #tplModal .tp.cur{ border-color:#284180; box-shadow:0 0 0 2px rgba(40,65,128,.2); }
  #tplModal .tp-th{ height:170px; background:#fafbfd; border-bottom:1px solid #eef0f4; padding:12px; }
  #tplModal .tp-th svg{ width:100%; height:100%; }
  #tplModal .tp-b{ padding:13px 14px 14px; display:flex; flex-direction:column; gap:5px; flex:1; }
  #tplModal .tp-n{ font-weight:800; font-size:15px; color:#1b2230; display:flex; align-items:center; gap:8px; }
  #tplModal .tp-tag{ font-size:9.5px; font-weight:800; letter-spacing:.04em; text-transform:uppercase; color:#284180; background:#EAF4FB; border-radius:100px; padding:3px 8px; }
  #tplModal .tp-l{ font-size:12px; color:#4a4f59; }
  #tplModal .tp-f{ display:flex; gap:12px; font-size:11.5px; color:#6b7280; margin-top:2px; } #tplModal .tp-f b{ color:#1b2230; }
  #tplModal .tp-s{ font-size:11px; color:#a0a4aa; line-height:1.45; margin-top:2px; flex:1; }
  #tplModal .tp-go{ margin-top:8px; border:none; background:#284180; color:#fff; border-radius:10px; padding:10px; font:800 12.5px Inter,Arial; cursor:pointer; }
  #tplModal .tp-go:hover{ background:#1F3466; }
  #tplModal .tp-note{ padding:0 22px 20px; font-size:12px; color:#6b7280; line-height:1.55; }`;
  let modal=null;
  function openGallery(){
    if(!document.getElementById('tplCss')){ const st=document.createElement('style'); st.id='tplCss'; st.textContent=CSS; document.head.appendChild(st); }
    closeGallery();
    const c=(typeof currentCustomer!=='undefined'&&currentCustomer)||null, ready=!!(c&&c.signals&&c.persona);
    modal=document.createElement('div'); modal.id='tplModal';
    modal.innerHTML=`<div class="tp-card"><div class="tp-hd"><div class="t"><b>Template homes</b><span>Real floor plans, designed with the HomeLane catalogue the moment you pick one</span></div><button class="tp-x" data-a="close">Close</button></div>
      <div class="tp-grid">${HOME_TEMPLATES.map(t=>{ const s=stats(t), cur=window.SC_HOME&&window.SC_HOME.id===t.id;
        return `<div class="tp${cur?' cur':''}"><div class="tp-th">${thumbSVG(t)}</div><div class="tp-b">
          <div class="tp-n">${esc(t.name)}${cur?'<span class="tp-tag">On the canvas</span>':''}</div>
          <div class="tp-l">${esc(t.line)}</div>
          <div class="tp-f"><span><b>${s.beds}</b> bedrooms</span><span><b>${s.baths}</b> baths</span><span>about <b>${s.carpet.toLocaleString('en-IN')}</b> sq ft inside</span></div>
          <div class="tp-s">${esc(t.source)}</div>
          <button class="tp-go" data-id="${t.id}">${cur?'Redesign this home':'Use this home'}</button></div></div>`; }).join('')}</div>
      <div class="tp-note">${ready?`Designed for <b>${esc(c.name)}</b>, at their grade and finish. Pick another customer first to design it for them.`:'Pick a design-ready customer (store visit done) to design the home for their grade, finish and brief; otherwise it is designed at the standard defaults.'} Doors and windows follow the plan's room types (a rule-based guess); move any of them on the canvas.</div></div>`;
    document.body.appendChild(modal);
    modal.addEventListener('click', e=>{ if(e.target===modal || (e.target.closest('[data-a=close]'))) return closeGallery(); const b=e.target.closest('[data-id]'); if(b) loadTemplate(b.dataset.id); });
    document.addEventListener('keydown', esc_);
  }
  function esc_(e){ if(e.key==='Escape') closeGallery(); }
  function closeGallery(){ if(modal) modal.remove(); modal=null; document.removeEventListener('keydown', esc_); }

  /* ---------------- furnishing on any plan: dining in the dining space, then a tidy pass ----------------
     The furnishing rules were written for the sample plan. On other plans: when the open living space
     has a separate dining part, the dining set goes there; then any loose piece that sits on cabinetry,
     pokes through a wall or sits on another piece is nudged to clear space, rugs are kept inside their
     room, and small extras that genuinely don't fit are left out. On a layout that's already clean,
     nothing moves. */
  const box = g => { const b=g.getClientRect({relativeTo:layer}); return {x:b.x, y:b.y, w:b.width, h:b.height}; };
  const inter = (a,b) => Math.max(0, Math.min(a.x+a.w,b.x+b.w)-Math.max(a.x,b.x)) * Math.max(0, Math.min(a.y+a.h,b.y+b.h)-Math.max(a.y,b.y));
  const roomRect = r => ({x:r.x()+3, y:r.y()+3, w:r.width()-6, h:r.height()-6});
  function relocateDining(){
    if(window.SPACE_PLAN && SPACE_PLAN.recipe!=='standard') return;    // js/space_rules.js placed the dining set in its zone
    const rooms=layer.find('.room'), LV=rooms.find(r=>r.getAttr('roomLabel')==='Living cum dining'); if(!LV) return;
    const g=LV.getAttr('group'), DN=rooms.find(r=>r!==LV && /dining/i.test(r.getAttr('roomLabel')||'') && (!g || r.getAttr('group')===g)); if(!DN) return;
    const table=layer.find('.sku').find(s=>s.getAttr('skuId')==='w_dining'); if(!table) return;
    const tb=box(table), cx=tb.x+tb.w/2, cy=tb.y+tb.h/2;
    const set=[table, ...layer.find('.sku').filter(s=>s.getAttr('skuId')==='diningChair' && Math.hypot(s.x()-cx, s.y()-cy)<7*FT)];
    const dx=DN.x()+DN.width()/2-cx, dy=DN.y()+DN.height()/2-cy;
    set.forEach(s=>s.position({x:s.x()+dx, y:s.y()+dy}));
  }
  const ESSENTIAL = { w_bed:1, bedFrame:1, w_sofa3:1, sofa3:1, sofa2:1, w_sectional:1, w_dining:1, dining:1, tv:1, hlf_sofa_2s:1, hlf_dining_4:1, hlf_dining_2:1, hlf_tv_43:1 };
  function tidyFurniture(){
    const mods=layer.find('.modular').map(box), all=layer.find('.sku').filter(s=>!s.getAttr('prop'));   // styling props are placed after this, by js/hl_reveal.js
    const pairOK=(a,b)=>{ const s=new Set([a.getAttr('skuId'), b.getAttr('skuId')]);
      return (s.has('diningChair') && (s.has('w_dining')||s.has('dining')||s.size===1)) || s.has('nightstand') || s.has('tv'); };
    // a living or dining room's parts are one floor (js/space_rules.js SCSpace, PD 22 Oct 2026): a sofa standing across the
    // line between two of them is in its room, not through a wall
    const partsOf=room=>window.SCSpace ? SCSpace.of(room) : [room], e=0.3*FT;
    const within=(x, y, room)=>partsOf(room).some(r=>{ const R=roomRect(r); return x>=R.x-e && x<=R.x+R.w+e && y>=R.y-e && y<=R.y+R.h+e; });
    const bad=(s, room)=>{ const b=box(s), A=b.w*b.h||1;
      if(![[b.x,b.y],[b.x+b.w,b.y],[b.x,b.y+b.h],[b.x+b.w,b.y+b.h]].every(([x,y])=>within(x, y, room))) return true;   // through a wall
      if(!s.getAttr('mountFt') && mods.some(m=>inter(b,m)>0.12*A)) return true;                               // sitting on cabinetry
      return all.some(o=>o!==s && o.getLayer() && !pairOK(s,o) && inter(b,box(o))>0.15*Math.min(A, box(o).w*box(o).h)); };   // on another piece
    // a piece moved to clear a wall or another piece never goes in the way: the main door, the way in, a walkway (PD, 22 Oct 2026)
    const SR=window.SpaceRules, before=SR && SR.levels ? SR.levels() : null, inWay=s=>!!(SR && SR.inTheWay && SR.inTheWay(s, before));
    const same=(a, b)=>a===b || !!(window.SCSpace && SCSpace.same(a, b));
    all.forEach(s=>{ if(!s.getLayer()) return; const room=roomOf(s); if(!room) return;
      if(!bad(s, room)) return;
      const x0=s.x(), y0=s.y(), tries=[];
      for(let r=0.5; r<=4; r+=0.5) for(let k=0;k<8;k++){ const a=k*Math.PI/4; tries.push([Math.cos(a)*r*FT, Math.sin(a)*r*FT]); }
      for(const [dx,dy] of tries){ s.position({x:x0+dx, y:y0+dy}); if(same(roomOf(s), room) && !bad(s, room) && !inWay(s)) return; }
      s.position({x:x0, y:y0});
      if(!ESSENTIAL[s.getAttr('skuId')]) s.destroy(); });                                                    // a small extra that doesn't fit
    layer.find('.rug').forEach(g=>{ const room=roomOf(g); if(!room) return; const R=roomRect(room), m=0.6*FT;
      const w=Math.min(g.getAttr('wft')*FT, R.w-2*m), d=Math.min(g.getAttr('dft')*FT, R.h-2*m); if(w<2*FT||d<2*FT){ g.destroy(); return; }
      const rot=((Math.round(g.rotation())%180)+180)%180===90, bw=rot?d:w, bh=rot?w:d;
      g.setAttrs({wft:w/FT, dft:d/FT, offsetX:w/2, offsetY:d/2});
      g.position({ x:Math.max(R.x+m+bw/2, Math.min(R.x+R.w-m-bw/2, g.x())), y:Math.max(R.y+m+bh/2, Math.min(R.y+R.h-m-bh/2, g.y())) });
      drawRug(g); });
  }
  const _ps=window.plotStyling;
  window.plotStyling=function(){ const r=_ps.apply(this, arguments); try{ relocateDining(); tidyFurniture(); }catch(e){ console.warn('tidy', e); } return r; };

  // the quotation's masthead names the home that's on the canvas
  const _bq=window.buildQuoteHTML;
  window.buildQuoteHTML=function(){ const h=_bq.apply(this, arguments);
    return (window.SC_HOME && window.SC_HOME.line) ? h.replace('3 BHK · 2037 sq.ft · Prestige Lakeside Habitat', esc(window.SC_HOME.line)) : h; };
  // a traced plan is its own home
  document.addEventListener('sc:traced', e=>{ window.SC_HOME={ id:'traced-'+Date.now(), name:(e.detail&&e.detail.name)||'Traced plan', line:(e.detail&&e.detail.line)||'' }; });

  // tool rail: Homes (next to Plan)
  (function(){
    const rail=document.getElementById('tools'); if(!rail) return;
    const b=document.createElement('button'); b.className='tool'; b.id='homesTool'; b.title='Template homes';
    b.innerHTML='<svg viewBox="0 0 24 24" fill="none"><path d="M3.5 11.5L12 4l8.5 7.5M6 10v9.5h12V10" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/><path d="M10 19.5v-5h4v5" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"/></svg>Homes';
    b.onclick=openGallery;
    const plan=document.getElementById('planTool'); rail.insertBefore(b, plan ? plan.nextSibling : rail.querySelector('.tool-sep'));
  })();

  // loadPlan is the plain loader: other files wrap load (resume a saved design, an edited version), not loadPlan,
  // so a Homebook journey's own plan is laid exactly as asked
  // a customer's own plan, laid without a design (Homebook homes and the picker). The plan library is told which
  // plan is now on the canvas, so laying it is not taken for an edit of the plan before it; an edited version wins.
  async function loadPlan(id, opts={}){
    const t=HOME_TEMPLATES.find(x=>x.id===id); if(!t) return loadLibraryPlan(id, opts);
    let p=null; try{ if(window.PlanLib) p=await PlanLib.get('template-'+id); }catch(e){}
    if(window.PlanLibQuiet) PlanLibQuiet(true);
    let r=false;
    try{
      if(p && p.version>1 && p.plan){
        const hasDesign = layer.find('.modular').length || layer.find('.sku').length;
        if(opts.confirm!==false && hasDesign && !confirm(`Switch to ${t.name}? The current plan and its design are replaced.`)) return false;
        SCHomes.rebuildPlan({ plan:Object.assign({ status:'final' }, p.plan) });
        if(typeof clearDesign==='function') clearDesign();
        window.SC_PLAN_ID = t.id;
        if(!opts.keepHome) window.SC_HOME = { id:t.id, name:t.name, line:t.line };
        restackFloor(); selectNode(null); updateSummary(); layer.batchDraw(); zoomFit();
        document.dispatchEvent(new CustomEvent('sc:home', { detail:window.SC_HOME }));
        r=true;
      } else r=await loadTemplate(id, Object.assign({}, opts, { design:false }));
    } finally { if(window.PlanLibQuiet) PlanLibQuiet(false); }
    if(r && window.PlanLib && PlanLib.setCurrent) await PlanLib.setCurrent('template-'+id);
    return r;
  }
  // a plan traced or drawn here and kept in the plan library (spacecraft-plans), by its library id
  async function loadLibraryPlan(id, opts={}){
    const p=window.PlanLib ? await PlanLib.get(id) : null; if(!p || !p.plan) return false;
    const hasDesign = layer.find('.modular').length || layer.find('.sku').length;
    if(opts.confirm!==false && hasDesign && !confirm(`Switch to ${p.name}? The current plan and its design are replaced.`)) return false;
    if(window.PlanLibQuiet) PlanLibQuiet(true);
    try{
      SCHomes.rebuildPlan({ plan:Object.assign({ status:'final' }, p.plan) });
      if(typeof clearDesign==='function') clearDesign();
    } finally { if(window.PlanLibQuiet) PlanLibQuiet(false); }
    window.SC_PLAN_ID = p.id;
    if(!opts.keepHome) window.SC_HOME = { id:p.id, name:p.name, line:[p.bhk, p.sqft ? p.sqft+' sq ft inside' : ''].filter(Boolean).join(' · ') };
    restackFloor(); selectNode(null); updateSummary(); layer.batchDraw(); zoomFit();
    if(PlanLib.setCurrent) await PlanLib.setCurrent(p.id);
    document.dispatchEvent(new CustomEvent('sc:home', { detail:window.SC_HOME }));
    return true;
  }
  window.SCTemplates={ open:openGallery, close:closeGallery, load:loadTemplate, loadPlan, roomsOf };
})();
