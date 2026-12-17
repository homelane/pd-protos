/* ===================== SpaceCraft Canvas — confirmed plans, and what designs on them teach =====================
   A floor plan is ingested once. When a plan is finalized it becomes a confirmed plan (../spacecraft-plans,
   served by ../serve-spacecraft.py), with the drawing behind it (image, scale, walls) and a fingerprint of the
   file. From then on:
   - Uploading the same plan (Plan) offers the confirmed plan instead of tracing a new draft: it arrives final.
   - Any home can use it (Homes: Confirmed plans), for any brief; the brief decides the design, the plan stays.
   - A confirmed plan edited later (Edit plan, change, Finalize) is updated for everyone, as a new version
     (the earlier versions are kept): the next home on it gets the corrected plan.
   - Designs teach rooms. After a design is placed, a room the designer then changes (moves, adds, deletes,
     swaps units or furniture, by hand or by Design chat) is remembered when the home is saved (Save, or by itself
     a few seconds after the last change), kept with the plan it was made on.
     A lesson is a kind of room, not a plan (PD, 24 Oct 2026): its type, size and where its doors and windows are.
     The next design with a room like it, on any plan and turned any way, lays it the way it was last set, in this
     brief's grade and finish, as long as the brief makes the same choices there (a handleless or handle kitchen,
     sliding or hinged wardrobes, a floor or wall-hung TV unit, read from the lesson's own units), it passes the
     design check and it keeps to the room's share of the budget; otherwise the brief's rules lay the room.
   The template homes take part the same way (plan "template-<id>"). Loaded after js/homes.js. */
(function(){
  const API='/api/plans';
  const esc=s=>String(s==null?'':s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const slug=s=>String(s||'').toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-+|-+$/g,'').slice(0,70) || 'plan';
  const F=px=>+(px/FT).toFixed(3), R2=v=>Math.round(v*20)/20;
  const toast=(h,ms)=>{ if(window.SCHomes && SCHomes.toast) SCHomes.toast(h,ms); };

  /* ---------------- store ---------------- */
  let index=null;                                       // the plans' summaries
  // a plan retired from the library (PD, 21 Oct 2026: the traced Type B3 kept breaking) is not listed or matched on
  // upload; a home already on it still opens it (get)
  async function list(){ try{ const r=await fetch(API, { cache:'no-store' }); if(r.ok){ index=((await r.json()).plans||[]).filter(p=>!p.retired); return index; } }catch(e){} index=index||[]; return index; }
  async function get(id){ try{ const r=await fetch(API+'/'+encodeURIComponent(id), { cache:'no-store' }); if(r.ok) return await r.json(); }catch(e){} return null; }
  async function put(rec){ rec.summary=summarise(rec); const r=await fetch(API, { method:'POST', headers:{ 'Content-Type':'application/json' }, body:JSON.stringify(rec) }); index=null; return r.ok ? r.json() : null; }
  function summarise(p){
    const learned=Object.keys(p.learned||{}), rooms=(p.plan.rooms||[]).map(r=>r.label);
    return { name:p.name, bhk:p.bhk||null, society:p.society||null, city:p.city||null, sqft:p.sqft||null, version:p.version||1, source:p.source,
      homes:(p.homes||[]).length, learned, rooms:rooms.length, retired:p.retired||null,
      hay:[p.name, p.bhk, p.society, p.city, p.source, 'plan', 'confirmed', rooms.join(' '), learned.join(' '), (p.trace||{}).fileName].join(' ').toLowerCase() };
  }

  /* ---------------- the plan on the canvas ---------------- */
  window.SC_PLAN=null;                                  // { id, version } of the confirmed plan on the canvas
  let current=null;                                     // that plan in full (learned layouts included)
  let loadedSig=null;                                   // the plan as it was put on the canvas
  async function setCurrent(id){ window.SC_PLAN = id ? { id } : null; current=null; loadedSig=null; if(!id){ paintTag(); return null; }
    try{ loadedSig=geometry().sig; }catch(e){}
    const p=await get(id); if(p && SC_PLAN && SC_PLAN.id===id){ current=p; SC_PLAN.version=p.version; }
    await loadPool(); if(p && pool) pool=pool.filter(x=>x.plan!==p.id).concat(lessonsOf(p));   // as this plan stands now
    paintTag(); return p; }
  function geometry(){                                  // the plan as homes.js keeps it, and a signature of it
    const rec=SCHomes.snapshot(); const plan={ rooms:rec.plan.rooms, openings:rec.plan.openings, sqft:rec.plan.sqft };
    const sig=JSON.stringify([plan.rooms.map(r=>[r.label, r.rtype, R2(r.x), R2(r.y), R2(r.w), R2(r.h), r.group||'']),
      plan.openings.map(o=>[o.room, o.side, R2(o.off), R2(o.w), o.type, !!o.slide, !!o.open, !!o.passage])]);
    return { plan, sig };
  }
  // a real project's society and city name the plan (a sample customer's don't)
  const projectInfo=()=>{ const c=currentCustomer||{}, sf=c.salesforce||{}, ro=c.roster||{}, real=window.SC_PROJECT && ['roster','clean'].includes(SC_PROJECT.source);
    const beds=new Set(layer.find('.room').filter(r=>r.getAttr('rtype')==='bed').map(r=>(r.getAttr('roomLabel')||'').toLowerCase().trim())).size;   // a bedroom in parts is one
    return { bhk:(real && (sf.config||(ro.site||{}).config)) || (beds ? beds+' BHK' : null), society:real ? (sf.project||(ro.site||{}).project||null) : null, city:real ? (sf.city||ro.city||null) : null }; };

  // finalized: a new confirmed plan, or a new version of the one on the canvas
  let quiet=false;                                      // plans being loaded (a template, a home, a confirmed plan) are not finalized by hand
  window.PlanLibQuiet=v=>{ quiet=!!v; };
  document.addEventListener('sc:plan', e=>{ if(!e.detail || e.detail.status!=='final' || quiet) return; setTimeout(confirmPlan, 50); });
  // a practice home (js/practice.js) teaches the library nothing: its plan, however edited, is never confirmed, and its
  // design is never learned (PD, 21 Oct 2026)
  const practice=()=>!!(window.SC_PROJECT && /^(practice|check)$/.test(SC_PROJECT.source||''));   // a practice home, or a test plan being checked (js/test_plans.js)
  async function confirmPlan(){
    if(practice() || !layer.find('.room').length) return;
    const { plan, sig }=geometry(), now=new Date().toISOString().slice(0,19);
    if(SC_PLAN && SC_PLAN.id){
      const p=current && current.id===SC_PLAN.id ? current : await get(SC_PLAN.id);
      if(p){ if(p.sig===sig) return;                     // finalized unchanged
        (p.versions=p.versions||[]).push({ version:p.version||1, at:p.at||now, sig:p.sig, rooms:p.plan.rooms, openings:p.plan.openings });
        p.versions=p.versions.slice(-10); Object.assign(p, { version:(p.version||1)+1, at:now, sig, plan:Object.assign({ missed:[] }, plan), sqft:Math.round(plan.sqft) });
        // traced again (a test plan's plan, js/plan_edit.js): the new drawing and its walls go with this version
        const tr=window.PlanTrace && PlanTrace._state && PlanTrace._state.applied ? PlanTrace.exportTrace() : null;
        if(tr && tr.fp!==((p.trace||{}).fp)) Object.assign(p, { trace:tr, fp:tr.fp||p.fp||null });
        dropStaleLearning(p);
        const r=await put(p); if(r){ current=p; SC_PLAN.version=p.version; paintTag(); toast(`${esc(p.name)}: plan updated to version ${p.version}. The next home on it gets this.`, 6000); }
        return; }
      if(/^template-/.test(SC_PLAN.id)){ if(sig===loadedSig) return;
        await createPlan(plan, sig, { id:SC_PLAN.id, source:'template', name:(window.SC_HOME||{}).name||SC_PLAN.id, version:2 }); return; }
    }
    await createPlan(plan, sig, {});
  }
  async function createPlan(plan, sig, o){
    const tr=window.PlanTrace && PlanTrace._state && PlanTrace._state.applied ? PlanTrace.exportTrace() : null;
    const info=projectInfo(), file=tr && tr.fileName ? tr.fileName.replace(/\.[^.]+$/,'').replace(/[-_]+/g,' ') : '';
    const name=o.name || [file || (window.SC_HOME||{}).name, info.society].filter(Boolean).join(', ') || 'Plan';
    const id=o.id || slug('plan-'+name)+'-'+Date.now().toString(36).slice(-5);
    const now=new Date().toISOString().slice(0,19);
    const p={ v:1, id, name, version:o.version||1, at:now, sig, source:o.source || (tr ? 'trace' : 'drawn'), templateId:o.source==='template' ? id.replace(/^template-/,'') : null,
      bhk:info.bhk, society:info.society, city:info.city, sqft:Math.round(plan.sqft), fp:tr && tr.fp || null, trace:tr,
      plan:Object.assign({ missed:[] }, plan), versions:[], learned:{}, homes:[] };
    const r=await put(p);
    if(r){ window.SC_PLAN={ id, version:p.version }; current=p; paintTag();
      // the deployed build says who sees it: every designer signed in (21 Oct 2026)
      toast(`Plan confirmed: ${esc(name)}. ${tr ? 'Uploading this plan again brings this version, final. ' : ''}${window.SC_DEPLOY ? 'It is shared: every designer here finds it in Homes, Confirmed plans, for their own homes on it.' : 'Homes, Confirmed plans, uses it for any brief.'}`, 8000); }
  }
  // a room whose size changed in the new version forgets what it learned
  function dropStaleLearning(p){
    Object.keys(p.learned||{}).forEach(label=>{ const L=p.learned[label], r=p.plan.rooms.find(x=>x.label===label);
      if(!r || Math.abs(r.w-L.room.w)>0.3 || Math.abs(r.h-L.room.h)>0.3) delete p.learned[label]; });
  }

  /* ---------------- recognising a plan when it is uploaded again ---------------- */
  const hex=buf=>[...new Uint8Array(buf)].map(b=>b.toString(16).padStart(2,'0')).join('');
  async function fingerprint(canvas, file){
    let sha=null; try{ sha=hex(await crypto.subtle.digest('SHA-256', await file.arrayBuffer())); }catch(e){}
    const W=33, H=32, c=document.createElement('canvas'); c.width=W; c.height=H; const x=c.getContext('2d'); x.drawImage(canvas, 0, 0, W, H);
    const d=x.getImageData(0,0,W,H).data, g=[]; for(let i=0;i<d.length;i+=4) g.push(0.299*d[i]+0.587*d[i+1]+0.114*d[i+2]);
    let bits=''; for(let r=0;r<H;r++) for(let k=0;k<W-1;k++) bits+= g[r*W+k] < g[r*W+k+1] ? '1' : '0';   // difference hash, 1024 bits
    return { sha, dhash:bits, aspect:+(canvas.width/canvas.height).toFixed(3) };
  }
  const hamming=(a,b)=>{ let n=0; for(let i=0;i<a.length;i++) if(a[i]!==b[i]) n++; return n; };
  window.PlanTraceHooks={
    async onImage(canvas, file){
      const fp=await fingerprint(canvas, file), rows=await list();
      // the plans that have a drawing: an identical file, or the same drawing saved again (resized, re-exported)
      let best=null;
      for(const s of rows){ if(s.source!=='trace') continue; const p=await get(s.id); if(!p || !p.fp) continue;
        const same = fp.sha && p.fp.sha===fp.sha, d = fp.dhash && p.fp.dhash ? hamming(fp.dhash, p.fp.dhash)/fp.dhash.length : 1;
        if((same || (d<=0.06 && Math.abs(fp.aspect-p.fp.aspect)<0.03)) && (!best || same || d<best.d)) best={ p, d:same?0:d }; }
      // a plan confirmed without its drawing's fingerprint (drawn over it by hand): the customer's file name, as Homebook
      // files it ("<ID> · Floor plan, <their name>") or as it came, without the extension
      if(!best){ const nm=String((file||{}).name||'').replace(/^.*·\s*Floor plan,\s*/i, '').replace(/\.[a-z0-9]{2,5}$/i, '').trim().toLowerCase();
        const row=nm && rows.find(s=>String(s.name||'').trim().toLowerCase()===nm); const p=row && await get(row.id); if(p) best={ p, d:0 }; }
      return { fp, plan:best ? { id:best.p.id, name:best.p.name, version:best.p.version, homes:(best.p.homes||[]).length, learned:Object.keys(best.p.learned||{}) } : null };
    },
    useMatch(m){ use(m.id); },
  };

  /* ---------------- a plan seen before, by its rooms ---------------- */
  // PD, 21 Oct 2026: "If it's one of the existing plans, map against it. If it's a new plan, then ask them to verify it."
  // The same drawing is known by its file (above); a new photo or page of the same plan by its rooms: a trace whose rooms
  // are the same kinds at the same sizes (within a foot all told, either way round) as three quarters of a confirmed
  // plan's or a template's rooms (the test plans, data/templates.js) is offered in its place (js/planstage.js), else it is
  // a new plan for the designer to check against the drawing and finalize.
  let match=null;
  const KIND={ stoilet:'toilet', dining:'living' }, kindOf=t=>KIND[t]||t;
  function same(A, B){
    const used=new Set(); let m=0;
    A.forEach(a=>{ let bi=-1, bd=1e9;
      B.forEach((b,i)=>{ if(used.has(i) || kindOf(b.t)!==kindOf(a.t)) return; const d=Math.min(Math.abs(a.w-b.w)+Math.abs(a.h-b.h), Math.abs(a.w-b.h)+Math.abs(a.h-b.w)); if(d<bd){ bd=d; bi=i; } });
      if(bi>=0 && bd<=1){ used.add(bi); m++; } });
    return m;
  }
  async function matchRooms(){
    const R=layer.find('.room').map(r=>({ t:r.getAttr('rtype')||'room', w:r.width()/FT, h:r.height()/FT }));
    if(R.length<4) return match={ checked:true, plan:null };
    const C=[];
    for(const s of (await list())){ const p=await get(s.id); if(!p || !p.plan || p.retired) continue;
      C.push({ kind:'library', id:p.id, name:p.name, version:p.version, homes:(p.homes||[]).length, rooms:(p.plan.rooms||[]).map(r=>({ t:r.rtype, w:r.w, h:r.h })) }); }
    (typeof HOME_TEMPLATES!=='undefined' ? HOME_TEMPLATES : []).forEach(t=>{ if(Array.isArray(t.rooms)) C.push({ kind:'template', id:t.id, name:t.name, rooms:t.rooms.map(r=>({ t:r[1], w:r[4], h:r[5] })) }); });
    let best=null;
    C.forEach(c=>{ const m=same(R, c.rooms), total=Math.max(R.length, c.rooms.length), sc=m/total; if(sc>=0.75 && (!best || sc>best.sc)) best={ sc, matched:m, total, plan:c }; });
    return match=Object.assign({ checked:true, plan:null }, best||{});
  }
  // the plan seen before, in place of the trace: final, with its first design to follow (js/ahead.js)
  async function useMatch(){
    const M=match && match.plan; if(!M) return;
    if(M.kind==='library') await use(M.id);
    else if(window.SCTemplates){ await SCTemplates.loadPlan(M.id, { design:false, confirm:false }); window.SC_PLAN_ID=M.id; }
    match=null;
    if(window.PlanStage) PlanStage.close();
    if(window.SCAhead && SCAhead.nextStep) setTimeout(()=>SCAhead.nextStep(), 300);              // a plan made final waits for Design this home (PD, 13 Dec 2026)
  }
  document.addEventListener('sc:traced', ()=>setTimeout(async()=>{ try{ await matchRooms(); if(window.PlanStage && PlanStage.render) PlanStage.render(); }catch(e){ console.warn('[planlib] match', e); } }, 400));
  document.addEventListener('sc:home', ()=>{ match=null; });
  document.addEventListener('sc:plan-final', ()=>{ match=null; });

  /* ---------------- using a confirmed plan ---------------- */
  async function use(id){
    if(window.SCLock && SCLock.locked()) return toast('This quotation is locked. Unlock it first to lay a plan again: a new plan replaces the design.');
    const p=await get(id); if(!p) return toast('That plan is no longer in the library.');
    if(p.source==='template' && window.SCTemplates){ await SCTemplates.load(p.templateId); return; }
    quiet=true;
    try{ SCHomes.rebuildPlan({ plan:Object.assign({ status:'final' }, p.plan) }); } finally { quiet=false; }
    if(p.trace && window.PlanTrace) await PlanTrace.restoreTrace(p.trace);
    window.SC_HOME={ id:p.id, name:p.name, line:[p.bhk, p.sqft ? p.sqft+' sq ft inside' : '', p.society].filter(Boolean).join(' · ') };
    if(window.SC_PROJECT && SC_PROJECT.source==='sample'){ SC_PROJECT.source='library'; SC_PROJECT.key=null; }
    await setCurrent(p.id);
    document.dispatchEvent(new CustomEvent('sc:home', { detail:window.SC_HOME }));
    if(SCHomes.close) SCHomes.close();
    const c=currentCustomer, ready=!!(c && c.signals && c.persona);
    toast(`${esc(p.name)} (version ${p.version}) in place, final.${Object.keys(p.learned||{}).length ? ` What designs on it taught (${esc(Object.keys(p.learned).join(', '))}) is used where the brief allows.` : ''} ${ready ? 'Design reveal designs it for '+esc(c.name)+'.' : 'Pick a customer, then Design reveal.'}`, 8000);
  }
  // the template homes: an edited version of one replaces it; either way it is the plan the designs learn on
  if(window.SCTemplates){
    const _load=SCTemplates.load;
    SCTemplates.load=async function(tid){
      if(window.SCHomes && SCHomes.resumeTemplate && await SCHomes.resumeTemplate(tid)) return;   // designed for this customer before: as it was left
      let p=null; try{ p=await get('template-'+tid); }catch(e){}
      quiet=true;
      try{
        if(p && p.version>1){                              // edited since: lay that version, then design it as the template would
          const confirmed = !(layer.find('.modular').length || layer.find('.sku').length) || confirm('Load this home? The current design will be replaced.');
          if(!confirmed) return;
          SCHomes.rebuildPlan({ plan:Object.assign({ status:'final' }, p.plan) });
          const t=(typeof HOME_TEMPLATES!=='undefined' ? HOME_TEMPLATES : []).find(x=>x.id===tid) || {};
          window.SC_HOME={ id:t.id||tid, name:t.name||p.name, line:t.line||'' };
          await setCurrent(p.id);
          try{ if(window.SKUS_READY) await SKUS_READY; }catch(e){}
          if(currentCustomer && currentCustomer.signals && currentCustomer.persona) buildDesign();
          document.dispatchEvent(new CustomEvent('sc:home', { detail:window.SC_HOME }));
          return;
        }
        const r=await _load.apply(this, arguments); await setCurrent('template-'+tid); return r;
      } finally { quiet=false; }
    };
  }

  /* ---------------- learning from designs ---------------- */
  const roomOfNode=n=>(typeof roomOf==='function' ? roomOf(n) : null);
  const DERIVED=new Set(['hob','sink','chimney','hlCounter']);   // follow the units they sit on
  // each room's design, as a comparable signature: units and furniture, by place (grade and finish are the brief's)
  function sigByRoom(){
    const out={};
    const add=(r, s)=>{ if(!r) return; const k=r.getAttr('roomLabel')||''; (out[k]=out[k]||[]).push(s); };
    layer.find('.modular').forEach(g=>{ if(DERIVED.has(g.getAttr('modType'))) return; const r=roomOfNode(g); if(!r) return;
      add(r, [g.getAttr('modType'), R2((g.x()-r.x())/FT), R2((g.y()-r.y())/FT), Math.round(g.rotation()||0), R2(g.getAttr('wft')||0)].join(',')); });
    layer.find('.sku').forEach(n=>{ if(n.getAttr('prop')) return; const r=roomOfNode(n); if(!r) return;
      add(r, [n.getAttr('skuId'), R2((n.x()-r.x())/FT), R2((n.y()-r.y())/FT), Math.round(n.rotation()||0)].join(',')); });
    Object.keys(out).forEach(k=>out[k]=out[k].sort().join('|'));
    return out;
  }
  let baseline=null;                                    // each room as the rules (and what was learned) laid it
  const flagsNow=()=>{ const P=window.HL_PLAN||{}; return { kit:P.gola ? 'gola' : 'handle', sliding:!!P.sliding, tv:P.hangingTv ? 'hanging' : 'floor' }; };
  // the rule set a layout was learned under (SKU Creator's, sent in the catalogue): kept with it, to say why one fails later
  const RULES_NOW=()=>((window.HL_CATALOGUE||{}).rules||{}).version||null;
  // the brief makes the same choice in this room: the kitchen's line, the wardrobes' doors, the TV unit on the floor or
  // wall-hung (a layout learned before the TV choice was recorded had floor units)
  // a unit the catalogue has discontinued, or closed to new designs while its role has another (SKU Creator's Control
  // page): the room is laid by the rules instead, so a fresh design never brings it back
  const offNow=d=>!!d && (d.discontinued || (d.closed && (HL_ROLE[(d.hl||{}).role]||[]).some(id=>MODULES[id] && !MODULES[id].closed)));

  /* ---------------- a lesson is a kind of room, not a plan (PD, 24 Oct 2026) ----------------
     PD: "the way we learn rooms should be about this dimension and where the fenestrations are ... I don't think we
     should learn an exact plan right now because this is too small a volume". A lesson is a room: its type, its size and
     where its doors, windows and open sides are (its own, and those the room beside it draws on their shared line). It
     lays any room of that type, of about that size (SIZE_TOL each way) with its doors and windows in the same places
     (OPEN_TOL), on any plan and turned any way (never mirrored: a corner unit has a hand). Never by the room's name. */
  const SIZE_TOL=0.3, OPEN_TOL=0.5, SLIVER=0.5;           // ft; an opening narrower than SLIVER is a drawing's sliver
  const openKind=o=>o.type==='window' ? 'w' : (o.passage || o.open) ? 'o' : 'd';
  const OPP={ T:'B', B:'T', L:'R', R:'L' }, Hz=s=>s==='T' || s==='B';
  // a room of a plan record (the plan as homes.js keeps it): { t, w, h, open:[{ s, o, w, k }] } in ft
  function shapeOf(plan, i){
    const R=plan.rooms||[], O=plan.openings||[], A=R[i]; if(!A) return null;
    const open=O.filter(o=>o.room===i).map(o=>({ s:o.side, o:+o.off, w:+o.w, k:openKind(o) }));
    O.forEach(o=>{ const B=R[o.room]; if(o.room===i || !B) return; const s=OPP[o.side];
      const line=o.side==='T' ? B.y : o.side==='B' ? B.y+B.h : o.side==='L' ? B.x : B.x+B.w, mine=s==='T' ? A.y : s==='B' ? A.y+A.h : s==='L' ? A.x : A.x+A.w;
      if(Math.abs(line-mine)>0.6) return;
      const c=(Hz(o.side) ? B.x : B.y)+(+o.off), a0=Hz(s) ? A.x : A.y, a1=a0+(Hz(s) ? A.w : A.h), u=Math.max(a0, c-o.w/2), v=Math.min(a1, c+o.w/2);
      if(v-u<SLIVER) return; const off=(u+v)/2-a0, w=v-u;
      if(open.some(x=>x.s===s && Math.abs(x.o-off)<Math.max(0.25, Math.min(w, x.w)/2))) return;
      open.push({ s, o:off, w, k:openKind(o) }); });
    return { t:A.rtype, w:+A.w, h:+A.h, open:open.filter(x=>x.w>=SLIVER) };
  }
  // a quarter turn clockwise (as the canvas turns things): a point (x, y) of a room h high goes to (h - y, x)
  const turnPt=(x, y, h)=>[h-y, x];
  const turn=S=>({ t:S.t, w:S.h, h:S.w, open:S.open.map(x=>({ k:x.k, w:x.w, s:{ T:'R', R:'B', B:'L', L:'T' }[x.s], o:(x.s==='R' || x.s==='L') ? S.h-x.o : x.o })) });
  const sameOpen=(a, b)=>a.length===b.length && a.every(x=>b.some(y=>y.k===x.k && y.s===x.s && Math.abs(y.o-x.o)<=OPEN_TOL && Math.abs(y.w-x.w)<=OPEN_TOL));
  // the quarter turns that lay a lesson's room on this one, or -1
  function turnsTo(L, R){ if(!L || !R || L.t!==R.t) return -1; let S=L;
    for(let k=0;k<4;k++){ if(Math.abs(S.w-R.w)<=SIZE_TOL && Math.abs(S.h-R.h)<=SIZE_TOL && sameOpen(S.open, R.open) && sameOpen(R.open, S.open)) return k; S=turn(S); }
    return -1; }
  // where a lesson's unit goes in this room: turned k times, then kept to its nearest walls in a room a little larger or smaller
  const placer=(L, k, room)=>(x, y, rot)=>{ let a=x, b=y, w=L.room.w, h=L.room.h;
    for(let i=0;i<k;i++){ [a, b]=turnPt(a, b, h); [w, h]=[h, w]; }
    if(a>w/2) a+=room.width()/FT-w; if(b>h/2) b+=room.height()/FT-h;
    return { x:room.x()+a*FT, y:room.y()+b*FT, rot:((rot||0)+90*k)%360 }; };

  // every plan's lessons, read once and kept up to date as designs teach: [{ plan, name, label, L, shape }]
  let pool=null, pooling=null;
  function lessonsOf(p){ const g=p.plan||{}, R=g.rooms||[];
    return Object.keys(p.learned||{}).map(label=>{ const L=p.learned[label]; if(!L || !L.room) return null;
      // a lesson from before 24 Oct 2026 has no shape: its room on the plan it was learned on gives it
      let shape=L.shape;
      if(!shape){ const i=R.findIndex(r=>r.label===label && Math.abs(r.w-L.room.w)<=0.05 && Math.abs(r.h-L.room.h)<=0.05); if(i<0) return null; shape=shapeOf(g, i); }
      return { plan:p.id, name:p.name, label, L, shape }; }).filter(Boolean); }
  function loadPool(){ return pooling=pooling||(async()=>{ const all=[];
    try{ for(const s of (await list())){ if(!(s.learned||[]).length) continue; const p=await get(s.id); if(p && !p.retired) all.push(...lessonsOf(p)); } }
    catch(e){ console.warn('[planlib] lessons', e); }
    return pool=all; })(); }

  const roleOf=t=>(((MODULES[t]||{}).hl)||{}).role||'';
  // the brief makes the same choice in this room as the lesson did, read from the lesson's own units (02's Gola kitchen was
  // recorded as a handle one, the brief open when it was learned): the kitchen's line, the wardrobes' doors (sliding where
  // the brief asks or the bedroom is small, js/editor.js wardrobeSlides), the TV unit on the floor or wall-hung
  const suits=(room, L)=>{ const u=(L.units||[]).filter(x=>MODULES[x.t]), P=window.HL_PLAN||{}, t=room.getAttr('rtype');
    if((L.units||[]).some(x=>offNow(MODULES[x.t]))) return false;
    // a unit this catalogue doesn't have (6 Dec 2026: Lakeside's kitchen learned in G-profile, whose units the engine's
    // catalogue leaves out, came back as a tall unit and its fillers alone): the rules lay the room
    if((L.units||[]).some(x=>!MODULES[x.t] && !(window.HL_RESOLVE && HL_RESOLVE(x.t)) && !(typeof SKUS!=='undefined' && SKUS[x.t]))) return false;
    // no microwave unit in a kitchen's wall row (PD, 22 Nov 2026: one depth for the row; js/hl_reveal.js lays none): a lesson
    // learned before then (test-1bhk-640's, from journey 04 on 11 Oct) is left, and the rules lay the kitchen
    if(t==='kitchen' && u.some(x=>roleOf(x.t)==='kMicro')) return false;
    if(t==='kitchen' && u.length && u.some(x=>/^gola/.test(roleOf(x.t)))!==!!P.gola) return false;
    const wr=u.filter(x=>/^wardrobe/.test(roleOf(x.t)) && !/(Loft|Filler)$/.test(roleOf(x.t)));
    if(wr.length && wr.some(x=>/Sliding$/.test(roleOf(x.t)))!==!!(P.sliding || (typeof wardrobeSlides==='function' && wardrobeSlides(room)))) return false;
    const tv=u.filter(x=>/^tv/.test(roleOf(x.t)));
    if(tv.length && tv.some(x=>(HL_ROLE.tvHanging||[]).includes(x.t) || (HL_ROLE.tvFloat||[]).includes(x.t))!==!!P.hangingTv) return false;
    return true; };
  const learnedHere=x=>!!(SC_PLAN && x.plan===SC_PLAN.id);
  function applyLearned(){
    const lessons=pool || (current ? lessonsOf(current) : []); if(!lessons.length) return [];
    const used=[], skipped=[], failed=[], over=[], P=(typeof currentParams!=='undefined' && currentParams) || {};   // this brief's grade and finish
    const all=()=>layer.find('.modular').concat(layer.find('.sku'));
    const g=geometry().plan;
    layer.find('.room').forEach((room, i)=>{
      const S=shapeOf(g, i), label=room.getAttr('roomLabel')||'a room'; if(!S) return;
      if(window.SCLayouts && SCLayouts.choice(room)) return;                                // a layout chosen for the room is laid by the rules
      // the lessons for a room like this one: this plan's first (it is this very room), then the newest
      const cands=lessons.map(x=>({ x, k:turnsTo(x.shape, S) })).filter(c=>c.k>=0)
        .sort((a,b)=>(learnedHere(b.x)-learnedHere(a.x)) || String(b.x.L.at||'').localeCompare(String(a.x.L.at||'')));
      if(!cands.length) return;
      const c=cands.find(c=>suits(room, c.x.L)); if(!c){ skipped.push(label); return; }
      const l=c.x.L, at=placer(l, c.k, room);
      // the room as the rules laid it is kept aside, and laid again if the learned layout fails today's rules
      const was=all().filter(n=>roomOfNode(n)===room); was.forEach(n=>n.remove());
      const before=new Set(all());
      (l.units||[]).forEach(u=>{ if(!MODULES[u.t]) return; addModule(u.t); const m=layer.find('.modular').slice(-1)[0], p=at(u.x, u.y, u.rot);
        m.setAttrs({ wft:u.wft, dft:u.dft, hft:u.hft, brands:u.brands||{}, grade:P.startGrade||u.grade, finish:P.finish||u.finish });
        m.offsetX(u.wft*FT/2); m.offsetY(u.dft*FT/2); m.position({ x:p.x, y:p.y }); m.rotation(p.rot);
        if(window.HL_SETTLE && MODULES[u.t].closureOf) HL_SETTLE(m);                              // a loft's closure learned at another depth: at the shutter line
        redrawModule(m); repriceModule(m); });
      (l.skus||[]).forEach(s=>{ if(!SKUS[s.id]) return; addSku(s.id, s.accepted); const n=layer.find('.sku').slice(-1)[0], p=at(s.x, s.y, s.rot);
        n.position({ x:p.x, y:p.y }); n.rotation(p.rot); n.setAttrs({ mountFt:s.mount||0, prop:s.prop, fridgeBay:s.fridgeBay }); });
      if(window.HL_TIDY) HL_TIDY(room);                                                     // a lesson learned before the strays were known
      if(window.HL_LOFT_TRIM) HL_LOFT_TRIM(room);                                           // or before a loft stopped short of its side panel
      // a learned layout is used only while it passes the design check's layout must-haves (js/design_check.js; PD, 21 Oct
      // 2026: a layout learned with a TV panel on another wall laid it there in every new home on the plan), and while the
      // room keeps to its share of the budget (js/budget_fit.js HL_SHARE; PD, 24 Oct 2026: 02's ₹32L kitchen was laid
      // into a ₹12L home)
      const bad=window.SCCheck ? SCCheck.failing()[room.getAttr('roomLabel')] : null, cap=window.HL_SHARE ? HL_SHARE.over(room) : null;
      if(bad || cap){ all().filter(n=>!before.has(n)).forEach(n=>n.destroy()); was.forEach(n=>layer.add(n));
        if(bad) failed.push(`${label} (${bad.join(', ').toLowerCase()}${l.rules && l.rules!==RULES_NOW() ? '; learned under an older rule set' : ''})`); else over.push(`${label} (${cap})`); return; }
      was.forEach(n=>n.destroy());
      used.push(learnedHere(c.x) ? label : `${label} (as ${c.x.label} on ${c.x.name || 'another plan'})`);
    });
    selectNode(null);
    if(window.SpaceRules && SpaceRules.setNotes){ const add=[];
      if(used.length) add.push(`Learned rooms: ${used.join(', ')} laid as a designer last set a room of that size with its doors and windows there, in this brief's grade and finish.`);
      if(skipped.length) add.push(`Not used from what was learned: ${skipped.join(', ')} (this brief chooses differently there, e.g. a handleless kitchen, sliding wardrobes or a wall-hung TV unit).`);
      if(failed.length) add.push(`Not used from what was learned, as it fails today's rules: ${failed.join('; ')}. Laid by the rules instead.`);
      if(over.length) add.push(`Not used from what was learned, as it is over the room's share of the budget: ${over.join('; ')}. Laid by the rules instead.`);
      if(add.length) SpaceRules.setNotes(add.concat(SpaceRules.notes()));
    }
    return used;
  }
  const _build=window.buildDesign;
  window.buildDesign=function(){
    const r=_build.apply(this, arguments);
    try{ applyLearned(); }catch(e){ console.warn('learned layouts', e); }
    // the budget fit (js/budget_fit.js) cuts the first design after this returns: what it cuts is the fit, not a
    // designer's edit, so the baseline is taken again once it is done (else the plan learns rooms cut to a budget, as
    // 02's did on 15 Oct: an empty foyer and living room, wardrobes without their lofts)
    setTimeout(()=>{ baseline=sigByRoom(); }, 0);
    if(typeof rugsAtBeds==='function') rugsAtBeds();                                          // a learned bedroom moves its bed: its rug follows
    if(window.HL_dropStrayTops) HL_dropStrayTops();                                           // a learned layout from before its units carried their own tops
    baseline=sigByRoom(); updateSummary(); layer.batchDraw();
    return r;
  };
  // the rooms the designer changed since the design was placed
  function editedRooms(){ if(!baseline) return []; const now=sigByRoom(); return Object.keys(Object.assign({}, now, baseline)).filter(k=>k && (now[k]||'')!==(baseline[k]||'')); }
  // a design on a final plan, settled (not mid-reveal): what the designer changes in it can be learned
  const designing=()=>!!(baseline && window.PLAN_STATE && PLAN_STATE.status==='final' && layer.find('.modular').length && !(typeof _rvBusy!=='undefined' && _rvBusy));
  const _clear=window.clearDesign;
  window.clearDesign=function(){ baseline=null; return _clear.apply(this, arguments); };   // nothing placed: nothing to compare with
  // no Save needed: js/homes.js saves every home a few seconds after its last change, and each save teaches the
  // plan what the designer changed (learn, below)
  // a home saved: the plan learns the rooms the designer changed, and counts the home
  async function learn(homeRec){
    if(practice() || !SC_PLAN || !SC_PLAN.id) return;
    // designers and admins teach the plans; a sales person or a FOCO partner in simple mode never does (PD, 11 Dec 2026:
    // one person's try-out became the next home's first design; js/mode.js)
    if(window.SCMode && !SCMode.canTeach()) return;
    const p=current && current.id===SC_PLAN.id ? current : await get(SC_PLAN.id);
    // the deployed build learns only from a locked quotation (PD, 21 Oct 2026): many designers share its plans, and one
    // home's unfinished design taught the plan two beds and a removed loft. A design someone locked teaches the next one;
    // a save on the way there doesn't. On this Mac every save teaches, as before
    const settled=!window.SC_DEPLOY || !!(window.SCLock && SCLock.locked && SCLock.locked());
    const changedRooms=designing() && settled ? editedRooms() : [];  // a plan being edited, or a design cleared, teaches nothing
    // a room teaches only a layout that passes the design check's layout must-haves (js/design_check.js; PD, 21 Oct 2026:
    // the open kitchen plan learned a TV panel on another wall): one that fails is not learned, and the designer is told
    const failing=changedRooms.length && window.SCCheck ? SCCheck.failing() : {};
    const edited=changedRooms.filter(l=>!failing[l]), held=changedRooms.filter(l=>failing[l]);
    if(held.length) toast(`${esc((p && p.name)||'This plan')} did not learn ${esc(held.map(l=>`${l} (${failing[l].join(', ').toLowerCase()})`).join('; '))}: fix it in Design check and it will.`, 7000);
    if(!p){ if(/^template-/.test(SC_PLAN.id) && edited.length){ const g=geometry(); await createPlan(g.plan, g.sig, { id:SC_PLAN.id, source:'template', name:(window.SC_HOME||{}).name||SC_PLAN.id, version:1 }); return learn(homeRec); } return; }
    let changed=false;
    if(homeRec && homeRec.id && !(p.homes||[]).includes(homeRec.id)){ (p.homes=p.homes||[]).push(homeRec.id); changed=true; }
    const now=new Date().toISOString().slice(0,19), f=flagsNow();
    // what a plan learns is a designer's layout: a room emptied (cleared, or cut to a budget) teaches nothing, and a stray
    // loft or loft panel (js/hl_reveal.js HL_ORPHANS) is left out, so the next design never lays it
    const stray=new Set(window.HL_ORPHANS ? HL_ORPHANS().map(o=>o.g) : []), rooms=layer.find('.room'), geo=geometry().plan;
    edited.forEach(label=>{ const room=rooms.find(r=>r.getAttr('roomLabel')===label); if(!room) return;
      if(!layer.find('.modular').some(g=>roomOfNode(g)===room)) return;
      const units=layer.find('.modular').filter(g=>roomOfNode(g)===room && !stray.has(g)).map(g=>({ t:g.getAttr('modType'), x:F(g.x()-room.x()), y:F(g.y()-room.y()), rot:g.rotation()||0,
        wft:g.getAttr('wft'), dft:g.getAttr('dft'), hft:g.getAttr('hft'), grade:g.getAttr('grade'), finish:g.getAttr('finish'), brands:g.getAttr('brands')||{} }));
      const skus=layer.find('.sku').filter(n=>roomOfNode(n)===room).map(n=>({ id:n.getAttr('skuId'), x:F(n.x()-room.x()), y:F(n.y()-room.y()), rot:n.rotation()||0,
        mount:n.getAttr('mountFt')||0, prop:!!n.getAttr('prop'), accepted:!!n.getAttr('accepted'), fridgeBay:!!n.getAttr('fridgeBay') }));
      // its shape (type, size, doors and windows) is what lays it again, in any room like it on any plan
      (p.learned=p.learned||{})[label]={ at:now, home:homeRec && homeRec.id, customer:(currentCustomer||{}).name||null, flags:f, rules:RULES_NOW(),
        room:{ w:F(room.width()), h:F(room.height()) }, shape:shapeOf(geo, rooms.indexOf(room)), units, skus };
      changed=true; });
    if(!changed) return;
    const r=await put(p);
    if(r){ current=p; baseline=sigByRoom(); if(pool) pool=pool.filter(x=>x.plan!==p.id).concat(lessonsOf(p));
      if(edited.length) toast(`${esc(p.name)} learned: ${esc(edited.join(', '))}. The next design on this plan lays ${edited.length>1?'them':'it'} this way.`, 6000); }
  }

  /* ---------------- the top bar: which confirmed plan this is ---------------- */
  function paintTag(){ const t=document.querySelector('.ed-top .tag'); if(!t) return;
    const old=t.querySelector('.pl-v'); if(old) old.remove();
    if(SC_PLAN && SC_PLAN.version && PLAN_STATE && PLAN_STATE.status==='final'){ const s=document.createElement('span'); s.className='pl-v';
      s.style.cssText='display:block;font-size:9.5px;font-weight:700;opacity:.8'; s.textContent=`confirmed v${SC_PLAN.version}`; t.appendChild(s);
      t.title=`Confirmed plan ${current ? current.name : ''}, version ${SC_PLAN.version}${current && (current.homes||[]).length ? `, used in ${current.homes.length} homes` : ''}`; } }
  document.addEventListener('sc:plan', ()=>setTimeout(paintTag, 0));
  // a new trace, a clean start or a drawn plan is not the confirmed plan any more
  document.addEventListener('sc:traced', ()=>{ window.SC_PLAN=null; current=null; baseline=null; });
  // name a confirmed plan (and where it is), for search
  async function describe(id, o){ const p=await get(id); if(!p) return null; ['name','bhk','society','city'].forEach(k=>{ if(k in o) p[k]=o[k]; }); const r=await put(p); if(r && current && current.id===id) current=p; return r; }
  window.PlanLib={ list, get, use, setCurrent, learn, editedRooms, sigByRoom, current:()=>current, confirm:confirmPlan, describe,
    matchRooms, lastMatch:()=>match, useMatch, dropMatch:()=>{ match=Object.assign({}, match||{}, { plan:null, checked:true, dropped:true }); },
    markBaseline:()=>{ baseline=sigByRoom(); }, ready:loadPool, lessons:()=>pool||[] };
  loadPool();
  // the sample home on the canvas at start is the Lakeside template's plan
  if(window.SC_HOME && SC_HOME.id && !window.SC_PLAN) setCurrent('template-'+SC_HOME.id);
})();
