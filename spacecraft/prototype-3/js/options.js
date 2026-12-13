/* ===================== SpaceCraft Canvas: design options, compared side by side =====================
   One floor plan, several designs. A home keeps its design options (Option A, B, C …; the canvas shows the one in
   use), each its own units, furniture, finishes, grades, room paint, wallpaper and services, and the quote they make.
   - The option button in the top bar (next to the customer) lists them: switch, rename, delete, and New option: a
     copy of the one in use, in the same or another finish and grade, to change from there (by hand, Design chat,
     Fit to budget, or Design reveal for a fresh start).
   - Compare (up to three side by side): the same view of each, whole home in 3D, the 2D plan, or each main room at
     eye level, and the quotes in columns: what the customer pays and against the budget, list, discount, by
     category and by room, units, finish and grade, with the difference from the first column. Use this option
     makes one the design on the canvas.
   Comparing lays each option on the canvas in turn and puts the one in use back; nothing is saved while it does.
   The options are kept with the home (js/homes.js: options, activeOption); a locked quotation records its option.
   Loaded after js/homes.js, js/lock.js and js/photoreal.js. */
(function(){
  const esc=s=>String(s==null?'':s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const inr=n=>(n==null||isNaN(n)) ? '-' : '₹'+Math.round(n).toLocaleString('en-IN');
  // the release an option's prices come from (js/kept_prices.js): the one on the canvas as priced now, the others as saved
  const relOf=o=>{ if(o && o.id===activeId && window.SCKeep && layer.find('.modular').length) return SCKeep.release();
    const p=((o||{}).design||{}).priced||{}; return p.release!=null ? p.release : null; };
  const toast=(h,ms)=>{ if(window.SCHomes && SCHomes.toast) SCHomes.toast(h,ms); };
  const now=()=>{ const d=new Date(); return new Date(d-d.getTimezoneOffset()*60000).toISOString().slice(0,19); };
  const LETTERS='ABCDEFGHIJ';
  const MAX=6, COMPARE=3;

  let options=[], activeId='A';
  const find=id=>options.find(o=>o.id===id);
  const active=()=>find(activeId) || options[0] || null;

  /* ---------------- an option, from a home's record and onto the canvas ---------------- */
  // what of the record is the option's own: the design, the rooms' paint, wallpaper and services, the brief's
  // grade and finish, the space notes, the quote
  const fromRec=rec=>({ design:JSON.parse(JSON.stringify(rec.design||{})),
    decor:(rec.plan.rooms||[]).map(r=>({ label:r.label, services:r.services||null, paint:r.paint||null, hlPaint:r.hlPaint||null, accent:r.accent||null })),
    params:rec.params ? Object.assign({}, rec.params) : null, notes:(rec.notes||[]).slice(), quote:Object.assign({}, rec.quote||{}) });
  // js/homes.js asks for the options when it saves: this one as the canvas has it
  function records(rec){
    if(!options.length) options=[{ id:'A', name:'Option A', at:now() }];
    const a=active(); Object.assign(a, fromRec(rec), { at:a.at || now() });
    return { options:options.map(o=>JSON.parse(JSON.stringify(o))), active:a.id };
  }
  function load(rec){
    options = (rec.options && rec.options.length) ? JSON.parse(JSON.stringify(rec.options)) : [Object.assign({ id:'A', name:'Option A', at:rec.savedAt||now() }, fromRec(rec))];
    activeId = find(rec.activeOption) ? rec.activeOption : options[0].id; paint();
  }
  function reset(){ options=[]; activeId='A'; paint(); }
  // the option as the canvas has it now
  function sync(){ if(!window.SCHomes || !layer.find('.room').length) return; const rec=SCHomes.snapshot(); records(rec); }
  // lay an option's design on the canvas (the plan stays)
  function apply(o){
    selectNode(null);
    clearDesign();
    const rooms=layer.find('.room');
    rooms.forEach((r,i)=>{ const d=(o.decor||[])[i] && (o.decor[i].label===(r.getAttr('roomLabel')||'')) ? o.decor[i] : (o.decor||[]).find(x=>x.label===(r.getAttr('roomLabel')||''));
      r.setAttrs({ services:d ? d.services : null, paint:d ? d.paint : null, hlPaint:d ? d.hlPaint : null, accent:d ? d.accent : null }); });
    if(o.params) currentParams = Object.assign({}, currentParams || {}, o.params);
    SCHomes.rebuildDesign({ design:o.design || {}, notes:o.notes || [] });
    if(SCHomes.budgetOf && SCHomes.budgetOf(o.quote)) SCHomes.setBudget(o.quote.budget);   // each option is priced at its own budget
    updateSummary(); layer.batchDraw();
  }
  const lockedNow=()=>window.SCLock && SCLock.locked();
  const announce=()=>document.dispatchEvent(new CustomEvent('sc:option', { detail:{ active:activeId } }));   // another design on the canvas (js/unit_tools.js starts its undo steps again)
  const refuseLocked=()=>{ toast(`Quotation v${(SCLock.current()||{}).version} is locked: unlock it to change the design or switch options.`, 6000); };

  /* ---------------- switch, add, rename, delete ---------------- */
  function switchTo(id){
    if(id===activeId) return; if(lockedNow()) return refuseLocked();
    sync(); const o=find(id); if(!o) return;
    activeId=id; apply(o); paint(); closeMenu(); if(SCHomes.changed) SCHomes.changed(); announce();
    toast(`${esc(o.name)} on the canvas: ${inr(quoteTotals().payable)}.`);
  }
  function create(opt){
    if(lockedNow()) return refuseLocked();
    if(!layer.find('.modular').length) return toast('Design this home first (Design reveal): an option starts as a copy of a design.');
    if(options.length>=MAX) return toast(`Up to ${MAX} options: delete one first.`);
    sync(); const base=active(), id=LETTERS.split('').find(L=>!find(L));
    const ks=opt.style && window.SCStyles ? SCStyles.get(opt.style) : null;                              // a kitchen style (js/kitchen_styles.js)
    const ws=opt.wstyle && window.SCStyles ? SCStyles.get(opt.wstyle) : null, ts=opt.tstyle && window.SCStyles ? SCStyles.get(opt.tstyle) : null;   // wardrobes, the TV wall
    const parts=[ks && ks.name+' kitchen', ws && ws.name+' wardrobes', ts && ts.name+' TV unit', opt.finish && FINISHES[opt.finish] && FINISHES[opt.finish].n, opt.grade && GRADES[opt.grade] && GRADES[opt.grade].n].filter(Boolean);
    const o=Object.assign(JSON.parse(JSON.stringify(base)), { id, name:opt.name || `Option ${id}${parts.length ? ': '+parts.join(', ') : ''}`, at:now(), from:base.id });
    options.push(o); activeId=id;
    if(opt.finish){ setAllFinish(opt.finish); if(currentParams) currentParams.finish=opt.finish; }
    if(opt.grade){ setAllGrade(opt.grade); if(currentParams) currentParams.startGrade=opt.grade; }
    if(ks) SCStyles.apply(ks.id, { quiet:true });                                                    // the kitchen in its style, after any finish for the rest
    if(ws) SCStyles.apply(ws.id, { quiet:true, all:true });                                          // every bedroom's wardrobes
    if(ts) SCStyles.apply(ts.id, { quiet:true, all:true });
    updateSummary(); layer.batchDraw(); paint(); closeMenu(); if(SCHomes.changed) SCHomes.changed(); announce();
    toast(`${esc(o.name)}: a copy of ${esc(base.name)}${parts.length ? ' in '+esc(parts.join(', ')) : ''}, ${inr(quoteTotals().payable)}. Change it from here; Compare puts them side by side.`, 7000);
  }
  function rename(id){ const o=find(id); if(!o) return; const n=prompt('Name this option', o.name); if(!n || !n.trim()) return; o.name=n.trim(); paint(); renderMenu(); if(SCHomes.changed) SCHomes.changed(); }
  function remove(id){
    if(options.length<2) return toast('A home keeps at least one design.');
    const o=find(id); if(!o || !confirm(`Delete ${o.name}? Its design goes; the other options stay.`)) return;
    if(id===activeId){ if(lockedNow()) return refuseLocked(); const next=options.find(x=>x.id!==id); activeId=next.id; apply(next); }
    else sync();
    options=options.filter(x=>x.id!==id); paint(); renderMenu(); if(SCHomes.changed) SCHomes.changed(); announce();
  }

  /* ---------------- the option button and its menu ---------------- */
  const CSS=`
  #optBtn{ display:inline-flex; align-items:center; gap:6px; white-space:nowrap; }
  #optMenu{ position:fixed; z-index:100003; width:330px; background:#fff; border:1px solid #e3e6ec; border-radius:12px; box-shadow:0 18px 50px -12px rgba(20,30,60,.45); font-family:'Lato','Inter',Arial,sans-serif; color:#1c1e24; overflow:hidden; }
  #optMenu .om-h{ padding:10px 12px 6px; font-size:10.5px; font-weight:800; letter-spacing:.05em; text-transform:uppercase; color:#8a8f96; }
  #optMenu .om-o{ display:flex; align-items:center; gap:8px; padding:8px 12px; cursor:pointer; border-top:1px solid #f2f3f6; }
  #optMenu .om-o:hover{ background:#f7f9fd; } #optMenu .om-o.on{ background:#EAF4FB; }
  #optMenu .om-l{ width:22px; height:22px; border-radius:6px; background:#284180; color:#fff; font:900 12px Lato,Arial; display:flex; align-items:center; justify-content:center; flex:none; }
  #optMenu .om-o:not(.on) .om-l{ background:#eef0f4; color:#284180; }
  #optMenu .om-n{ flex:1; min-width:0; font-size:12.5px; font-weight:700; white-space:nowrap; overflow:hidden; text-overflow:ellipsis; } #optMenu .om-n small{ display:block; font-weight:500; color:#8a8f96; font-size:11px; }
  #optMenu .om-x{ border:none; background:none; color:#8a8f96; font:700 11px Lato,Arial; cursor:pointer; padding:2px 4px; } #optMenu .om-x:hover{ color:#284180; }
  #optMenu .om-a{ display:block; width:100%; text-align:left; border:none; border-top:1px solid #eef0f4; background:#fff; padding:10px 12px; font:800 12.5px Lato,Arial; color:#284180; cursor:pointer; }
  #optMenu .om-a:hover{ background:#f7f9fd; } #optMenu .om-a:disabled{ color:#b6bac2; cursor:default; }
  #optMenu .om-f{ padding:8px 12px 12px; border-top:1px solid #eef0f4; display:grid; grid-template-columns:1fr 1fr; gap:6px; }
  #optMenu .om-f label{ font-size:10.5px; color:#646363; font-weight:700; } #optMenu .om-f select{ width:100%; border:1px solid #d8dade; border-radius:7px; padding:5px; font:600 12px Lato,Arial; }
  #optMenu .om-f button{ grid-column:1/-1; border:none; border-radius:8px; padding:8px; background:#284180; color:#fff; font:800 12.5px Lato,Arial; cursor:pointer; }`;
  let btn=null;
  function paint(){
    if(!btn){ const cb=document.getElementById('custBtn'); if(!cb) return;
      const st=document.createElement('style'); st.textContent=CSS; document.head.appendChild(st);
      btn=document.createElement('button'); btn.className='brief-btn'; btn.id='optBtn'; btn.onclick=e=>{ e.stopPropagation(); toggleMenu(); }; cb.after(btn); }
    const a=active(), has=!!(window.currentCustomer || (typeof currentCustomer!=='undefined' && currentCustomer)) && layer.find('.room').length;
    btn.style.display = has ? '' : 'none';
    btn.innerHTML = `${a ? esc(a.name.replace(/^Option ([A-Z]):.*/, 'Option $1')) : 'Option A'} <span style="opacity:.6">▾</span>`;
    btn.title = `${options.length || 1} design option${options.length>1?'s':''} for this home: switch, add one, or compare up to ${COMPARE} side by side`;
  }
  function closeMenu(){ const m=document.getElementById('optMenu'); if(m) m.remove(); document.removeEventListener('click', outside, true); }
  function outside(e){ const m=document.getElementById('optMenu'); if(m && !m.contains(e.target) && e.target!==btn) closeMenu(); }
  function toggleMenu(){ if(document.getElementById('optMenu')) return closeMenu(); renderMenu(); document.addEventListener('click', outside, true); }
  function renderMenu(){
    let m=document.getElementById('optMenu'); if(!m){ m=document.createElement('div'); m.id='optMenu'; document.body.appendChild(m); }
    const r=btn.getBoundingClientRect(); m.style.left=Math.max(8, Math.min(r.left, innerWidth-340))+'px'; m.style.top=(r.bottom+6)+'px';
    if(!options.length) sync();
    const pay=o=>o.id===activeId && layer.find('.modular').length ? quoteTotals().payable : (o.quote||{}).payable;
    m.innerHTML=`<div class="om-h">Design options · this floor plan</div>
      ${options.map(o=>`<div class="om-o ${o.id===activeId?'on':''}" data-o="${o.id}"><span class="om-l">${o.id}</span><span class="om-n">${esc(o.name)}<small>${inr(pay(o))}${relOf(o)!=null ? ` · release ${relOf(o)}` : ''}${o.id===activeId?' · on the canvas':''}</small></span>
        <button class="om-x" data-rn="${o.id}" title="Rename">Rename</button>${options.length>1?`<button class="om-x" data-del="${o.id}" title="Delete">Delete</button>`:''}</div>`).join('')}
      <button class="om-a" data-a="new" ${options.length>=MAX?'disabled':''}>+ New option, from ${esc(active() ? active().id : 'A')}</button>
      <div class="om-f" id="omForm" style="display:none">
        <div><label>Finish</label><select id="omFin"><option value="">Same</option>${FINISH_ORDER.map(k=>`<option value="${k}">${esc(FINISHES[k].n)}</option>`).join('')}</select></div>
        <div><label>Grade</label><select id="omGr"><option value="">Same</option>${GRADE_ORDER.map(k=>`<option value="${k}">${esc(GRADES[k].n)}</option>`).join('')}</select></div>
        ${window.SCStyles ? [['kitchen','omKs','Kitchen style'], ['wardrobe','omWs','Wardrobe style'], ['tv','omTs','TV unit style']].filter(([r])=>SCStyles.list(r).length).map(([r, id, label])=>
          `<div style="grid-column:1/-1"><label>${label}</label><select id="${id}"><option value="">Same</option>${SCStyles.rank(r).map(x=>`<option value="${x.s.id}">${esc(x.s.name)}${x.score>0 ? ' · suits the brief' : ''}</option>`).join('')}</select></div>`).join('') : ''}
        <button id="omGo">Create option ${esc(LETTERS.split('').find(L=>!find(L))||'')}</button></div>
      <button class="om-a" data-a="compare" ${options.length<2?'disabled':''}>⇆ Compare options${options.length>=2?` (${Math.min(COMPARE, options.length)} side by side)`:': add a second option first'}</button>`;
    m.querySelectorAll('[data-o]').forEach(el=>el.onclick=e=>{ if(e.target.closest('[data-rn],[data-del]')) return; switchTo(el.dataset.o); });
    m.querySelectorAll('[data-rn]').forEach(b=>b.onclick=e=>{ e.stopPropagation(); rename(b.dataset.rn); });
    m.querySelectorAll('[data-del]').forEach(b=>b.onclick=e=>{ e.stopPropagation(); remove(b.dataset.del); });
    m.querySelector('[data-a="new"]').onclick=()=>{ const f=document.getElementById('omForm'); f.style.display = f.style.display==='none' ? 'grid' : 'none'; };
    document.getElementById('omGo').onclick=()=>create({ finish:document.getElementById('omFin').value, grade:document.getElementById('omGr').value, style:(document.getElementById('omKs')||{}).value || null,
      wstyle:(document.getElementById('omWs')||{}).value || null, tstyle:(document.getElementById('omTs')||{}).value || null });
    m.querySelector('[data-a="compare"]').onclick=()=>{ closeMenu(); compare(); };
  }

  /* ---------------- compare ---------------- */
  const roomTotals=()=>{ const by=buildQuoteData(), out={}; Object.entries(by).forEach(([room, items])=>{ out[room]=items.filter(i=>i.kind!=='furn' || i.accepted).reduce((t,i)=>t+(i.price||0), 0); }); return out; };
  function plan2D(){
    const rs=layer.find('.room'); if(!rs.length) return null;
    const bb=rs.map(r=>r.getClientRect()).reduce((a,b)=>({ x:Math.min(a.x,b.x), y:Math.min(a.y,b.y), x2:Math.max(a.x2,b.x+b.width), y2:Math.max(a.y2,b.y+b.height) }), { x:1e9, y:1e9, x2:-1e9, y2:-1e9 });
    const w=bb.x2-bb.x, h=bb.y2-bb.y, pr=Math.min(3, 1400/Math.max(w,h));
    return layer.toDataURL({ x:bb.x-6, y:bb.y-6, width:w+12, height:h+12, pixelRatio:pr });
  }
  // lay each option, picture it and price it; the option in use goes back on the canvas
  async function shoot(ids){
    const was3D=!!(document.getElementById('v3d') && document.getElementById('v3d').classList.contains('on'));
    if(was3D) setView('2d');
    window.SC_COMPARING=true; sync();
    const home=active(), views=(window.SCPhotoreal ? SCPhotoreal.planViews() : []).filter(v=>v.kind==='hero' || /-a$/.test(v.id)), out=[];
    try{
      await (window.SCLock ? SCLock.suspend : (f=>f()))(async()=>{
        for(const id of ids){ const o=find(id); if(!o) continue;
          apply(o); await new Promise(r=>requestAnimationFrame(()=>setTimeout(r, 30)));
          if(typeof disposeScene==='function') disposeScene();
          const imgs=window.SCPhotoreal ? SCPhotoreal.captureViews(views) : {};
          const q=quoteTotals(), mods=layer.find('.modular').filter(g=>{ const d=MODULES[g.getAttr('modType')]||{}; return d.d2==='hl'; });
          const grades={}; mods.forEach(g=>{ const k=g.getAttr('grade'); grades[k]=(grades[k]||0)+1; });
          out.push({ o, imgs, plan:plan2D(), q, rooms:roomTotals(), units:mods.length, pieces:layer.find('.sku').filter(n=>!n.getAttr('prop')).length,
            finish:(currentParams||{}).finish, grades, style:window.SCStyles && SCStyles.current() }); }
        apply(home);
      });
    } finally { window.SC_COMPARING=false; if(was3D) setView('3d'); }
    return { views, cols:out };
  }
  const CCSS=`
  #cmpModal{ position:fixed; inset:0; z-index:99998; background:rgba(20,22,26,.6); overflow:auto; }
  #cmpModal .cm{ font-family:'Lato','Inter',Arial,sans-serif; background:#fff; max-width:1320px; margin:0 auto; min-height:100%; box-shadow:0 12px 44px rgba(0,0,0,.35); color:#1c1e24; }
  #cmpModal .cm-bar{ position:sticky; top:0; z-index:3; background:#fff; border-bottom:1px solid #eceef1; padding:12px 22px; display:flex; gap:10px; align-items:center; flex-wrap:wrap; }
  #cmpModal .cm-t{ flex:1; min-width:240px; } #cmpModal .cm-t b{ display:block; font-size:16px; color:#284180; } #cmpModal .cm-t span{ font-size:12px; color:#646363; }
  #cmpModal .cm-b{ border:none; border-radius:8px; padding:8px 12px; font:800 12px Lato,Arial; cursor:pointer; background:#f0f0f0; color:#33363d; }
  #cmpModal .cm-pick{ display:flex; gap:6px; flex-wrap:wrap; align-items:center; font-size:11.5px; color:#646363; }
  #cmpModal .cm-pick label{ border:1px solid #d8dade; border-radius:8px; padding:4px 8px; cursor:pointer; font-weight:700; color:#284180; } #cmpModal .cm-pick input{ margin-right:4px; }
  #cmpModal .cm-views{ display:flex; gap:4px; padding:8px 22px 0; border-bottom:1px solid #eceef1; flex-wrap:wrap; }
  #cmpModal .cm-v{ border:none; background:none; padding:8px 12px; font:700 12.5px Lato,Arial; color:#646363; cursor:pointer; border-bottom:2px solid transparent; }
  #cmpModal .cm-v.on{ color:#284180; border-color:#284180; }
  #cmpModal .cm-grid{ display:grid; gap:16px; padding:16px 22px 30px; }
  #cmpModal .cm-col{ border:1px solid #e3e6ec; border-radius:12px; overflow:hidden; display:flex; flex-direction:column; }
  #cmpModal .cm-ch{ padding:10px 12px; display:flex; align-items:center; gap:8px; border-bottom:1px solid #eef0f4; }
  #cmpModal .cm-ch .l{ width:24px; height:24px; border-radius:7px; background:#284180; color:#fff; font:900 12.5px Lato,Arial; display:flex; align-items:center; justify-content:center; }
  #cmpModal .cm-ch b{ flex:1; font-size:13.5px; } #cmpModal .cm-tag{ font-size:10.5px; font-weight:800; border-radius:6px; padding:2px 6px; background:#EAF4FB; color:#284180; }
  #cmpModal .cm-img{ background:#eef1f5; aspect-ratio:3/2; display:flex; align-items:center; justify-content:center; cursor:zoom-in; }
  #cmpModal .cm-img img{ width:100%; height:100%; object-fit:contain; display:block; } #cmpModal .cm-img.plan{ background:#fff; }
  #cmpModal .cm-pay{ padding:10px 12px; border-bottom:1px solid #eef0f4; } #cmpModal .cm-pay b{ font-size:20px; color:#284180; display:block; } #cmpModal .cm-pay span{ font-size:11.5px; color:#646363; }
  #cmpModal table{ width:100%; border-collapse:collapse; font-size:12px; } #cmpModal td{ padding:5px 12px; border-bottom:1px solid #f2f3f6; } #cmpModal td.n{ text-align:right; white-space:nowrap; font-variant-numeric:tabular-nums; }
  #cmpModal tr.h td{ background:#FAF9F5; font-size:10.5px; font-weight:800; text-transform:uppercase; letter-spacing:.04em; color:#8a8f96; }
  #cmpModal .d{ font-size:10.5px; margin-left:4px; color:#646363; } #cmpModal .d.up{ color:#b3261e; } #cmpModal .d.dn{ color:#1d7a46; }
  #cmpModal .cm-use{ margin:10px 12px 12px; border:none; border-radius:9px; padding:9px; background:#E71C24; color:#fff; font:800 12.5px Lato,Arial; cursor:pointer; } #cmpModal .cm-use:disabled{ background:#eef0f4; color:#8a8f96; cursor:default; }
  #cmpModal .cm-wait{ padding:60px; text-align:center; color:#646363; font-size:13px; }
  #cmpZoom{ position:fixed; inset:0; z-index:99999; background:rgba(10,12,16,.85); display:flex; align-items:center; justify-content:center; cursor:zoom-out; } #cmpZoom img{ max-width:94vw; max-height:92vh; background:#fff; border-radius:8px; }
  @media (max-width:900px){ #cmpModal .cm-grid{ grid-template-columns:1fr !important; } }`;
  let picked=[], view='hero', last=null;
  async function compare(ids){
    if(!layer.find('.modular').length) return toast('Design this home first: there is nothing to compare yet.');
    sync();
    picked = (ids || (picked.length ? picked.filter(find) : null) || [activeId, ...options.filter(o=>o.id!==activeId).map(o=>o.id)]).slice(0, COMPARE);
    if(picked.length<2){ const more=options.find(o=>!picked.includes(o.id)); if(more) picked.push(more.id); }
    picked.sort((a,b)=>options.findIndex(o=>o.id===a)-options.findIndex(o=>o.id===b));   // in option order: the first is what the others are measured against
    if(picked.length<2) return toast('Add a second option first (option button, + New option): then compare.');
    let m=document.getElementById('cmpModal'); if(!m){ m=document.createElement('div'); m.id='cmpModal'; document.body.appendChild(m); }
    m.innerHTML=`<style>${CCSS}</style><div class="cm"><div class="cm-wait">Laying each option on the plan and pricing it…</div></div>`;
    await new Promise(r=>setTimeout(r, 30));
    last=await shoot(picked);
    render();
  }
  function render(){
    const m=document.getElementById('cmpModal'); if(!m || !last) return;
    const { views, cols }=last, first=cols[0];
    const vlist=[{ id:'hero', name:'Whole home' }, { id:'plan', name:'2D plan' }].concat(views.filter(v=>v.kind==='room').map(v=>({ id:v.id, name:v.roomName || v.name })));
    if(!vlist.some(v=>v.id===view)) view='hero';
    // the difference from the first column: dearer in red, cheaper in green (a discount's size is neither)
    const delta=(v, base, tone=true)=>{ if(base==null || v==null || Math.round(v)===Math.round(base)) return ''; const d=v-base;
      return `<span class="d ${tone ? (d>0?'up':'dn') : ''}">${d>0?'+':'-'}${inr(Math.abs(d)).slice(1)}</span>`; };
    const rooms=[...new Set(cols.flatMap(c=>Object.keys(c.rooms)))].sort((a,b)=>(first.rooms[b]||0)-(first.rooms[a]||0));
    const gradeTxt=g=>Object.entries(g).sort((a,b)=>b[1]-a[1]).map(([k,n])=>`${(GRADES[k]||{}).n||k} ${n}`).join(', ');
    const col=(c, i)=>{ const q=c.q, b=first.q, img = view==='plan' ? c.plan : view==='hero' ? c.imgs.hero : c.imgs[view];
      const within=q.budget ? q.payable<=q.budget : null, lk=window.SCLock && SCLock.locked() && (SCLock.current()||{}).option && SCLock.current().option.id===c.o.id;
      const row=(k, v, base, tone)=>`<tr><td>${k}</td><td class="n">${inr(v)}${i && base!==undefined ? delta(v, base, tone!==false) : ''}</td></tr>`;
      return `<div class="cm-col"><div class="cm-ch"><span class="l">${c.o.id}</span><b>${esc(c.o.name)}</b>${c.o.id===activeId?'<span class="cm-tag">On the canvas</span>':''}${lk?'<span class="cm-tag">Locked</span>':''}</div>
        <div class="cm-img ${view==='plan'?'plan':''}" data-zoom="${i}">${img ? `<img src="${img}" alt="">` : '<span style="font-size:12px;color:#8a8f96">No view of this room</span>'}</div>
        <div class="cm-pay"><b>${inr(q.payable)}${i ? delta(q.payable, b.payable) : ''}</b><span>customer pays, incl. GST${relOf(c.o)!=null ? ` · prices: release ${relOf(c.o)}` : ''}${q.budget ? ` · ${within ? 'within' : 'over'} the ${inr(q.budget)} budget by ${inr(Math.abs(q.budget-q.payable))}` : ''}</span></div>
        <table>
          ${row('List price', q.listCore, b.listCore)}${row('Discount', q.discountAmt, b.discountAmt, false)}
          <tr class="h"><td colspan="2">By category (list)</td></tr>
          ${row('Modular', q.modules, b.modules)}${row('Appliances', q.appliances, b.appliances)}${row('Services', q.services, b.services)}${row('Furniture (in the quote)', q.acceptedFurn, b.acceptedFurn)}${row('Design and PM fee', q.designFee, b.designFee)}
          <tr class="h"><td colspan="2">By room (list)</td></tr>
          ${rooms.map(r=>row(esc(r), c.rooms[r]||0, first.rooms[r]||0)).join('')}
          <tr class="h"><td colspan="2">What it is</td></tr>
          <tr><td>Units</td><td class="n">${c.units}</td></tr><tr><td>Furniture pieces</td><td class="n">${c.pieces}</td></tr>
          ${c.style ? `<tr><td>Kitchen</td><td class="n" style="white-space:normal">${esc(c.style.name)}</td></tr>` : ''}<tr><td>Finish</td><td class="n">${esc((FINISHES[c.finish]||{}).n || c.finish || '-')}</td></tr><tr><td>Grades</td><td class="n" style="white-space:normal">${esc(gradeTxt(c.grades))}</td></tr>
        </table>
        <div style="flex:1"></div><button class="cm-use" data-use="${c.o.id}" ${c.o.id===activeId?'disabled':''}>${c.o.id===activeId?'On the canvas':'Use this option'}</button></div>`; };
    const home=window.SC_HOME||{}, cust=(typeof currentCustomer!=='undefined' && currentCustomer) || {};
    m.innerHTML=`<style>${CCSS}</style><div class="cm">
      <div class="cm-bar"><div class="cm-t"><b>Compare design options</b><span>${esc([cust.name, home.name].filter(Boolean).join(' · '))} · one floor plan, ${cols.length} designs side by side</span></div>
        ${options.length>2 ? `<div class="cm-pick">Compare: ${options.map(o=>`<label><input type="checkbox" data-pick="${o.id}" ${picked.includes(o.id)?'checked':''}>${o.id}</label>`).join('')} <span>(up to ${COMPARE})</span></div>` : ''}
        <button class="cm-b" data-a="close">Close</button></div>
      <div class="cm-views">${vlist.map(v=>`<button class="cm-v ${v.id===view?'on':''}" data-view="${v.id}">${esc(v.name)}</button>`).join('')}</div>
      <div class="cm-grid" style="grid-template-columns:repeat(${cols.length},1fr)">${cols.map(col).join('')}</div></div>`;
    m.querySelector('[data-a="close"]').onclick=()=>m.remove();
    m.querySelectorAll('[data-view]').forEach(b=>b.onclick=()=>{ view=b.dataset.view; render(); });
    m.querySelectorAll('[data-use]').forEach(b=>b.onclick=()=>{ switchTo(b.dataset.use); m.remove(); });
    m.querySelectorAll('[data-zoom]').forEach(d=>d.onclick=()=>{ const im=d.querySelector('img'); if(!im) return; const z=document.createElement('div'); z.id='cmpZoom'; z.innerHTML=`<img src="${im.src}">`; z.onclick=()=>z.remove(); document.body.appendChild(z); });
    m.querySelectorAll('[data-pick]').forEach(x=>x.onchange=()=>{ const on=[...m.querySelectorAll('[data-pick]:checked')].map(i=>i.dataset.pick);
      if(on.length>COMPARE){ x.checked=false; return toast(`Up to ${COMPARE} side by side.`); } if(on.length<2){ x.checked=true; return toast('Pick at least two.'); } compare(on); });
  }

  document.addEventListener('sc:home', ()=>setTimeout(paint, 0));
  window.SCOptions={ records, load, reset, active, list:()=>options, switchTo, create, rename, remove, compare, sync, apply };
  paint();
})();
