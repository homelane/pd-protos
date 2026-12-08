/* ===================== SpaceCraft Canvas — the practice home and its guided tour =====================
   PD, 21 Oct 2026: "give a dummy or training flow of Spacecraft to new users on this screen ... they can just pick up a
   floor plan and make edits to it. There is a ready-made brief available there ... It just helps guide them on how best
   to use the system."
   - Practice home, any time (PD, 21 Oct 2026: "it can be done at any point in time"): Practice on the tool rail, the
     start screen, the empty canvas and Homes open it (js/homes.js openPractice). The designer picks a
     ready plan (the template plans) and a sample brief that fits it (data/personas.js, each its own colours, no white),
     and Design reveal builds the first design from the brief.
   - The tour: fifteen steps over the real controls (the plan, the brief, the first design, its notes and the design check, Replace and its
     search, Add, design chat, the 3D walk-through, the quotation, design options, lock and send). Each points at the
     control and can show it working; Back, Next and Skip, and Tour on the practice bar starts it again.
   - Marked as practice wherever it shows: the bar over the plan, a red frame, the customer button, the quotation.
   - Never a customer: it stays in this browser under the signed-in designer (js/homes.js), the plans library learns
     nothing from it (js/planlib.js), and it is never sent: not to Homebook or for production (js/lock.js), not to a
     customer (the quotation's Send), and it makes no 2D drawings for a PM. Start again replaces it.
   Loaded after the scripts whose controls it points at. Not in the headless engine. */
(function(){
  if(window.SC_HEADLESS) return;
  const esc=s=>String(s==null?'':s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const lakh=n=>n ? '₹'+(Math.round(n/1e4)/10).toString().replace(/\.0$/,'')+'L' : '';
  const toast=(h,ms)=>{ if(window.SCHomes && SCHomes.toast) SCHomes.toast(h,ms); };
  const PROD=!!(window.SC_DEPLOY && window.SC_DEPLOY.homebook===false);             // the deployed build sends for production
  const on=()=>!!(window.SC_PROJECT && SC_PROJECT.source==='practice');
  const $=s=>document.querySelector(s);
  const sel=()=>typeof selected!=='undefined' ? selected : null, cust=()=>(typeof currentCustomer!=='undefined' && currentCustomer) || null;   // the editor's own (let, not on window)
  const store=(k, v)=>{ try{ if(v===undefined) return localStorage.getItem(k); if(v===null) localStorage.removeItem(k); else localStorage.setItem(k, v); }catch(e){ return null; } };
  const tourKey=()=>'sc-practice-tour:'+(SCHomes.practice ? SCHomes.practice.id() : 'practice-home');

  /* ---------------- the plans and the briefs ---------------- */
  // each plan with the sample briefs that fit its bedrooms, the first one suggested (the journey its brief comes from)
  // the test plans offered for practice: the verified ones the admins keep (js/test_plans.js), else the built-in list's
  // checked ones (data/test_plans.js), else these. A template plan only (openPractice lays a template)
  const listed=()=>(window.SCTestPlans ? SCTestPlans.offered({ practice:true }) : (window.TEST_PLANS||[]).filter(p=>p.practice && p.status==='checked'))
    .filter(p=>p.kind==='template').map(p=>({ id:p.id, briefs:p.briefs }));
  const FALLBACK=[
    { id:'open-kitchen-3bhk', briefs:['mehta','rao','kapoor','reddy'] },
    { id:'lakeside-3bhk',     briefs:['kapoor','rao','mehta','reddy'] },
    { id:'test-2bhk-1180',    briefs:['menon'] },
    { id:'test-1bhk-640',     briefs:['rahul'] },
  ];
  const tplOf=id=>(typeof HOME_TEMPLATES!=='undefined' ? HOME_TEMPLATES : []).find(t=>t.id===id) || null;
  const plans=()=>{ const L=listed(); return (L.length ? L : FALLBACK).map(p=>Object.assign({ t:tplOf(p.id) }, p)).filter(p=>p.t && p.briefs.some(k=>briefOf(k))); };
  function briefOf(k){
    const c=(window.CUSTOMERS||{})[k], s=c && c.signals; if(!s || !c.persona) return null;
    const st=window.SCStyles && s.styles && s.styles.kitchen ? SCStyles.get(s.styles.kitchen) : null;
    return { key:k, head:(c.purpose||{}).head || c.name, who:(c.salesCall||{}).occupants || '', budget:lakh(s.budgetPeak),
      looks:[s.finish && typeof FINISHES!=='undefined' && FINISHES[s.finish] ? FINISHES[s.finish].n : null, st ? st.name+' kitchen' : null].filter(Boolean) };
  }
  const planLine=t=>String(t.line||t.bhk||'').replace(/\s*·\s*Roster test journey.*$/i, '').replace(/\s*·\s*Prestige Lakeside Habitat/, '');
  // a small drawing of the plan: the plans library's version where it has one (the plan the practice home gets)
  const PCOL={ bed:'#EAF4FB', living:'#FFF3E3', kitchen:'#FDEBD9', toilet:'#E8EEF5', stoilet:'#E8EEF5', balcony:'#EAF2E6' };
  function thumb(rooms){
    if(!rooms || !rooms.length) return '';
    const x0=Math.min(...rooms.map(r=>r.x)), y0=Math.min(...rooms.map(r=>r.y)), x1=Math.max(...rooms.map(r=>r.x+r.w)), y1=Math.max(...rooms.map(r=>r.y+r.h)), pad=1;
    return `<svg viewBox="0 0 ${(x1-x0+pad*2).toFixed(1)} ${(y1-y0+pad*2).toFixed(1)}" preserveAspectRatio="xMidYMid meet">${rooms.map(r=>
      `<rect x="${(r.x-x0+pad).toFixed(2)}" y="${(r.y-y0+pad).toFixed(2)}" width="${r.w.toFixed(2)}" height="${r.h.toFixed(2)}" fill="${PCOL[r.rtype]||'#F4F4F2'}" stroke="#2b2f36" stroke-width="0.22"/>`).join('')}</svg>`;
  }
  const thumbs={};
  async function loadThumbs(){
    await Promise.all(plans().map(async p=>{ if(thumbs[p.id]) return;
      let rooms=null; try{ const L=window.PlanLib ? await PlanLib.get('template-'+p.id) : null; if(L && L.version>1 && L.plan) rooms=L.plan.rooms; }catch(e){}
      if(!rooms && window.SCTemplates && SCTemplates.roomsOf) rooms=SCTemplates.roomsOf(p.t);
      thumbs[p.id]=thumb(rooms); }));
  }

  /* ---------------- the picker ---------------- */
  const CSS=`
  #scPracticePick{ position:fixed; inset:0; z-index:100006; background:rgba(20,22,26,.55); display:flex; align-items:flex-start; justify-content:center; overflow:auto; padding:6vh 18px 24px; font-family:Lato,Inter,Arial,sans-serif; }
  #scPracticePick .pp{ background:#fff; width:100%; max-width:860px; border-radius:16px; box-shadow:0 22px 70px rgba(0,0,0,.4); color:#1c1e24; padding:24px 26px 22px; }
  #scPracticePick .pp-top{ display:flex; gap:16px; align-items:flex-start; }
  #scPracticePick .pp-top b{ display:block; font:900 20px Lato,Arial; color:#284180; } #scPracticePick .pp-top span{ display:block; font-size:13px; color:#646363; margin-top:4px; line-height:1.5; max-width:640px; }
  #scPracticePick .pp-x{ margin-left:auto; border:none; background:#eef0f3; color:#33363d; border-radius:9px; padding:8px 12px; font:800 11px Lato,Arial; cursor:pointer; }
  #scPracticePick .pp-own{ display:flex; align-items:center; gap:12px; margin-top:16px; border:1px dashed #E71C24; background:#fff8f7; border-radius:11px; padding:10px 13px; font-size:12.5px; color:#646363; }
  #scPracticePick .pp-own span{ flex:1; } #scPracticePick .pp-own b{ color:#E71C24; }
  #scPracticePick .pp-h{ font-size:10.5px; font-weight:800; text-transform:uppercase; letter-spacing:.06em; color:#8a8f96; margin:18px 2px 8px; }
  #scPracticePick .pp-plans{ display:grid; grid-template-columns:repeat(auto-fill,minmax(180px,1fr)); gap:10px; }
  #scPracticePick .pp-p{ border:1px solid #e3e6ec; border-radius:12px; background:#fff; padding:0; cursor:pointer; text-align:left; overflow:hidden; font:inherit; }
  #scPracticePick .pp-p .th{ height:104px; background:#fafbfd; border-bottom:1px solid #eef0f4; padding:8px; } #scPracticePick .pp-p .th svg{ width:100%; height:100%; }
  #scPracticePick .pp-p .tx{ padding:8px 10px 10px; } #scPracticePick .pp-p b{ display:block; font:800 13px Lato,Arial; color:#1c1e24; } #scPracticePick .pp-p small{ font-size:11.5px; color:#646363; }
  #scPracticePick .pp-p.on, #scPracticePick .pp-b.on{ border-color:#284180; box-shadow:0 0 0 2px rgba(40,65,128,.22); }
  #scPracticePick .pp-briefs{ display:grid; grid-template-columns:repeat(auto-fill,minmax(240px,1fr)); gap:10px; }
  #scPracticePick .pp-b{ border:1px solid #e3e6ec; border-radius:12px; background:#fff; padding:10px 12px; cursor:pointer; text-align:left; font:500 12px Lato,Arial; color:#646363; line-height:1.45; }
  #scPracticePick .pp-b b{ display:block; font:800 13px Lato,Arial; color:#1c1e24; margin-bottom:3px; }
  #scPracticePick .pp-c{ display:inline-block; font-size:10.5px; font-weight:700; background:#EAF4FB; color:#284180; border-radius:6px; padding:2px 7px; margin:5px 4px 0 0; }
  #scPracticePick .pp-go{ display:flex; align-items:center; gap:12px; margin-top:20px; font-size:12px; color:#8a8f96; } #scPracticePick .pp-go span{ flex:1; }
  #scPracticePick .pp-t{ display:flex; align-items:center; gap:6px; font:700 12px Lato,Arial; color:#33363d; cursor:pointer; white-space:nowrap; }
  #scPracticePick .pp-own .pp-o + .pp-o{ margin-left:-4px; }
  #scPracticePick .pp-s{ border:none; border-radius:10px; padding:11px 22px; background:#E71C24; color:#fff; font:800 13.5px Lato,Arial; cursor:pointer; }
  #scPracticePick .pp-s:disabled{ opacity:.6; cursor:default; }
  #scPracticePick .pp-o{ border:1px solid #E71C24; border-radius:9px; padding:7px 13px; background:#fff; color:#E71C24; font:800 12px Lato,Arial; cursor:pointer; }
  #scPractice{ position:absolute; top:12px; left:14px; z-index:33; display:flex; align-items:center; gap:8px; max-width:calc(100% - 28px); background:#fff; border:1px dashed #E71C24; border-radius:11px; padding:5px 6px 5px 10px; box-shadow:0 8px 22px -12px rgba(20,30,60,.45); font:600 12px Lato,Inter,Arial,sans-serif; color:#646363; }
  #scPractice .pb-tag{ font:900 10.5px Lato,Arial; letter-spacing:.06em; text-transform:uppercase; color:#E71C24; white-space:nowrap; }
  #scPractice .pb-t{ min-width:0; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; max-width:330px; }
  #scPractice.compact .pb-t{ display:none; }                                        /* in 3D: clear of Dollhouse | Walk through */
  #scPractice button{ border:none; border-radius:8px; padding:6px 10px; background:#eef3fb; color:#284180; font:800 11.5px Lato,Arial; cursor:pointer; white-space:nowrap; }
  #scPractice button:hover{ background:#284180; color:#fff; }
  #stageWrap.sc-practice{ box-shadow:inset 0 0 0 3px rgba(231,28,36,.32); }
  .cust-btn .sc-pr-chip{ font-size:9px; font-weight:900; letter-spacing:.05em; text-transform:uppercase; border-radius:100px; padding:2px 8px; background:#E71C24; color:#fff; }
  .sc-pr-stamp{ background:#fff8f7; border-bottom:1px dashed #E71C24; color:#E71C24; font:800 12px Lato,Inter,Arial; padding:8px 26px; }
  #scTourHi{ position:fixed; z-index:100009; pointer-events:none; border-radius:12px; box-shadow:0 0 0 3px #E71C24, 0 0 0 9999px rgba(12,18,32,.5); transition:all .2s ease; display:none; }
  #scTourHi.nodim{ box-shadow:0 0 0 3px #E71C24; }
  #scTour{ position:fixed; z-index:100010; width:340px; max-width:calc(100vw - 24px); background:#fff; border-radius:14px; box-shadow:0 20px 50px -10px rgba(10,16,30,.55); font:500 13px Lato,Inter,Arial,sans-serif; color:#33363d; line-height:1.5; padding:14px 16px 12px; }
  #scTour .tr-n{ font:800 10.5px Lato,Arial; letter-spacing:.06em; text-transform:uppercase; color:#E71C24; } #scTour .tr-n span{ color:#8a8f96; }
  #scTour .tr-t{ font:900 16px Lato,Arial; color:#284180; margin:3px 0 6px; } #scTour .tr-b b{ color:#1c1e24; }
  #scTour .tr-a{ margin-top:10px; border:1px solid #284180; border-radius:9px; padding:7px 13px; background:#fff; color:#284180; font:800 12px Lato,Arial; cursor:pointer; }
  #scTour .tr-a:hover{ background:#284180; color:#fff; }
  #scTour .tr-f{ display:flex; align-items:center; gap:6px; margin-top:12px; padding-top:10px; border-top:1px solid #eef0f4; }
  #scTour .tr-f .sp{ flex:1; } #scTour .tr-f button{ border:none; border-radius:8px; padding:7px 12px; font:800 12px Lato,Arial; cursor:pointer; }
  #scTour .tr-back{ background:#eef0f3; color:#33363d; } #scTour .tr-next{ background:#284180; color:#fff; } #scTour .tr-skip{ background:none; color:#8a8f96; padding-left:0 !important; text-decoration:underline; }
  #scTour .tr-back:disabled{ opacity:.4; cursor:default; }`;
  (function(){ const st=document.createElement('style'); st.textContent=CSS; document.head.appendChild(st); })();

  let pick=null;                                       // { plan, brief } chosen in the picker
  function closePick(){ const m=document.getElementById('scPracticePick'); if(m) m.remove(); document.removeEventListener('keydown', pickEsc); }
  function pickEsc(e){ if(e.key==='Escape') cancel(); }
  function cancel(){ closePick(); if(window.SC_PROJECT && SC_PROJECT.source==='none' && window.SCHomes) SCHomes.open('start'); }
  async function openPick(o){
    o=o||{};
    if(window.SCHomes && SCHomes.close) SCHomes.close();
    await (SCHomes.practice ? SCHomes.practice.ready() : Promise.resolve());
    const own=SCHomes.practice ? SCHomes.practice.get() : null, ownP=own && (own.customer||{}).practice;
    const P=plans();
    if(!P.length){ toast('No practice plans in this SpaceCraft.'); return; }
    if(!pick || !P.some(p=>p.id===pick.plan)){ const p=(ownP && P.find(x=>x.id===ownP.plan)) || P[0]; pick={ plan:p.id, brief:ownP && p.briefs.includes(ownP.brief) ? ownP.brief : p.briefs[0] }; }
    let m=document.getElementById('scPracticePick'); if(!m){ m=document.createElement('div'); m.id='scPracticePick'; document.body.appendChild(m); }
    m.onclick=e=>{ if(e.target===m) cancel(); };
    document.addEventListener('keydown', pickEsc);
    const when=s=>String(s||'').replace('T',' ').slice(0,16);
    let stage=o.stage || 'plan';                                                   // the plan first, then the family (PD, 21 Oct 2026)
    const draw=()=>{
      const p=P.find(x=>x.id===pick.plan), briefs=p.briefs.map(briefOf).filter(Boolean);
      if(!briefs.some(b=>b.key===pick.brief)) pick.brief=briefs[0].key;
      m.innerHTML=`<div class="pp">
        <div class="pp-top"><div><b>Practice home</b><span>Practise any time, as often as you like. Pick a plan and a brief: SpaceCraft designs the home from the brief, and the tour shows you round the canvas. It is yours alone: it is never a customer, never sent anywhere, and the plans library learns nothing from it.</span></div><button class="pp-x" data-a="close">Close</button></div>
        ${saved().length ? `<div class="pp-own" style="display:block"><b>Your saved practice homes</b><div style="display:grid;gap:6px;margin-top:6px">${saved().map(x=>`<div style="display:flex;justify-content:space-between;gap:8px;align-items:center"><span>${esc(x.name)} <span style="color:var(--grey)">· ${esc(when(x.at))}</span></span><span><button class="pp-o" data-saved="${esc(x.id)}">Open</button> <button class="pp-o" data-drop="${esc(x.id)}" title="Delete it">Delete</button></span></div>`).join('')}</div></div>` : ''}
        ${stage==='plan' ? `<div class="pp-h">1 of 3 · Pick a plan</div>
        <div class="pp-plans">${P.map(x=>`<button class="pp-p ${x.id===pick.plan?'on':''}" data-plan="${esc(x.id)}"><div class="th">${thumbs[x.id]||''}</div><div class="tx"><b>${esc(x.t.name)}</b><small>${esc(planLine(x.t))}</small></div></button>`).join('')}</div>
        <div class="pp-go"><span>Next, the family it is for; then SpaceCraft designs it while you watch, and five things to try.</span><button class="pp-s" data-a="next">Next: the family</button></div>` : `<div class="pp-h">2 of 3 · Pick the family, for ${esc(((P.find(x=>x.id===pick.plan)||{}).t||{}).name||'')} <button class="pp-o" data-a="back" style="margin-left:8px">Change the plan</button></div>
        <div class="pp-briefs">${briefs.map(b=>`<button class="pp-b ${b.key===pick.brief?'on':''}" data-brief="${esc(b.key)}"><b>${esc(b.head)}</b>${esc(b.who)}<div>${[b.budget && b.budget+' budget'].concat(b.looks).filter(Boolean).map(t=>`<span class="pp-c">${esc(t)}</span>`).join('')}</div></button>`).join('')}</div>
        <div class="pp-go"><span>${own ? 'Starting replaces the practice home you have open now: Save it from the practice bar first to keep it.' : 'The first design takes a few seconds.'}</span><label class="pp-t"><input type="checkbox" id="ppTour" ${pickTour ? 'checked' : ''}> Also take the full tour</label><button class="pp-s" data-a="start">${own ? 'Start again' : 'Start practice'}</button></div>`}</div>`;
      m.querySelector('[data-a="close"]').onclick=cancel;
      const on_=(a, fn)=>{ const b=m.querySelector(`[data-a="${a}"]`); if(b) b.onclick=fn; };
      on_('open', ()=>openOwn(false)); on_('opentour', ()=>openOwn(true)); on_('tour', ()=>{ closePick(); tour(0); });
      m.querySelectorAll('[data-saved]').forEach(b=>b.onclick=()=>openSaved(b.dataset.saved));
      m.querySelectorAll('[data-drop]').forEach(b=>b.onclick=()=>{ if(confirm('Delete this saved practice home?')){ dropSaved(b.dataset.drop); draw(); } });
      const tb=m.querySelector('#ppTour'); if(tb) tb.onchange=()=>{ pickTour=tb.checked; };
      m.querySelectorAll('[data-plan]').forEach(b=>b.onclick=()=>{ const x=P.find(q=>q.id===b.dataset.plan); pick={ plan:x.id, brief:x.briefs.includes(pick.brief) ? pick.brief : x.briefs[0] }; stage='brief'; draw(); });
      on_('next', ()=>{ stage='brief'; draw(); }); on_('back', ()=>{ stage='plan'; draw(); });
      m.querySelectorAll('[data-brief]').forEach(b=>b.onclick=()=>{ pick.brief=b.dataset.brief; draw(); });
      on_('start', start);
    };
    draw();
    loadThumbs().then(()=>{ if(document.getElementById('scPracticePick')) draw(); });
  }
  let pickTour=false;                                  // the five things to try lead (below); the full tour is a tick away, and on the practice bar
  async function openOwn(withTour){ closePick(); const r=await SCHomes.practice.open(); if(!r || !r.ok) toast(esc((r && r.reason) || 'That practice home did not open.')); if(withTour && r && r.ok && on()) tour(0); }

  /* ---------------- practice homes saved by name ---------------- */
  // PD, 22 Oct 2026: practice starts from scratch each time, and "allow people to save their plan so that they can save
  // and call that plan back whenever required". Kept in this browser with the practice home (never a customer, never
  // sent), up to eight; opening one puts it back as the practice home, with its five things as they were
  const SLOTS=()=>'sc-practice-saved:'+(SCHomes.practice ? SCHomes.practice.id() : 'practice-home'), MAXS=8;
  const saved=()=>{ try{ return JSON.parse(store(SLOTS())||'[]'); }catch(e){ return []; } };
  const keep=list=>{ try{ localStorage.setItem(SLOTS(), JSON.stringify(list)); return true; }catch(e){ toast('This browser has no room left for another saved practice home: delete one first.'); return false; } };
  function saveAs(){
    if(!on() || !window.SCHomes || !SCHomes.snapshot) return;
    const c=cust()||{}, P=c.practice||{}, def=`${P.planName || 'Practice home'}, ${String(c.name||'').replace(/ \(practice\)$/, '')}`;
    const name=prompt('Save this practice home as', def); if(name===null) return;
    const list=saved().filter(x=>x.name!==name.trim());
    if(list.length>=MAXS){ toast(`Up to ${MAXS} saved practice homes: delete one first (Practice, on the tool rail).`); return; }
    const d=new Date(), at=new Date(d-d.getTimezoneOffset()*60000).toISOString().slice(0,19);
    list.unshift({ id:Date.now().toString(36), name:name.trim() || def, at, plan:P.planName || '', rec:SCHomes.snapshot(), tasks:store('sc-practice-tasks:'+SCHomes.practice.id()) });
    if(keep(list)) toast(`Saved: ${esc(name.trim() || def)}. Practice, on the tool rail, opens it again.`, 6000);
  }
  async function openSaved(id){
    const s=saved().find(x=>x.id===id); if(!s) return;
    closePick(); endTour(true);
    SCHomes.practice.put(s.rec); if(s.tasks) store('sc-practice-tasks:'+SCHomes.practice.id(), s.tasks);
    const r=await SCHomes.practice.open(); if(!r || !r.ok) toast(esc((r && r.reason) || 'That practice home did not open.'));
    paint();
  }
  function dropSaved(id){ keep(saved().filter(x=>x.id!==id)); }
  async function start(){
    const b=document.querySelector('#scPracticePick [data-a="start"]'); if(b){ b.disabled=true; b.textContent='Designing…'; }
    endTour(true);
    closePick();
    let r=null; try{ r=await SCHomes.openPractice({ plan:pick.plan, brief:pick.brief }); }catch(e){ console.warn('[practice] open', e); }
    if(!r || !r.ok){ toast(esc((r && r.reason) || 'The practice home did not open.')); return; }
    tasks.reset(); paint();
    if(pickTour) tour(0); else toast('Your practice home is ready. Try the five things on the right; <b>Tour</b>, on the practice bar, shows you round any time.', 7000);
  }

  /* ---------------- marked as practice wherever it shows ---------------- */
  function paint(){
    const wrap=document.getElementById('stageWrap'); if(!wrap) return;
    let bar=document.getElementById('scPractice');
    wrap.classList.toggle('sc-practice', on());
    const pt=document.getElementById('practiceTool'); if(pt) pt.classList.toggle('on', on());
    tasks.paint();
    if(!on()){ if(bar) bar.remove(); return; }
    const c=cust() || {}, P=c.practice || {}, text=`${P.planName || (window.SC_HOME||{}).name || ''}${c.name ? ' · '+String(c.name).replace(/ \(practice\)$/, '')+'\'s brief' : ''}`;
    if(!bar){ bar=document.createElement('div'); bar.id='scPractice'; wrap.appendChild(bar);
      bar.title='Yours alone, in this browser: never a customer, never sent to Homebook, for production or to a customer, and the plans library learns nothing from it.';
      bar.innerHTML='<span class="pb-tag">Practice home</span><span class="pb-t"></span><button data-a="save" title="Keep this practice home by name, to open again from Practice">Save</button><button data-a="tour">Tour</button><button data-a="again">Start again</button>';
      bar.querySelector('[data-a="save"]').onclick=saveAs;
      bar.querySelector('[data-a="tour"]').onclick=()=>tour(0);
      bar.querySelector('[data-a="again"]').onclick=()=>openPick(); }
    const t=bar.querySelector('.pb-t'); if(t.textContent!==text) t.textContent=text;
    bar.classList.toggle('compact', in3d());
  }
  // on the tool rail, whatever home is open: the practice home and its tour any time (PD, 21 Oct 2026)
  (function rail(){
    const tools=document.getElementById('tools'); if(!tools || document.getElementById('practiceTool')) return;
    const b=document.createElement('button'); b.className='tool'; b.id='practiceTool';
    b.title='Practice home: a ready plan and brief with a guided tour, any time. Yours alone, never a customer.';
    b.innerHTML='<svg viewBox="0 0 24 24" fill="none"><path d="M2.5 9.5L12 5l9.5 4.5L12 14 2.5 9.5z" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"/><path d="M6.5 11.6v4.2c0 1.3 2.5 2.7 5.5 2.7s5.5-1.4 5.5-2.7v-4.2M21.5 9.5v5" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg>Practice';
    b.onclick=()=>openPick();
    const sep=document.createElement('div'); sep.className='tool-sep';
    tools.append(sep, b); tools.style.overflowY='auto';                                        // a short screen: the rail scrolls, no tool is cut off
  })();
  document.addEventListener('sc:home', ()=>setTimeout(()=>{ paint(); if(T.on && !on()) endTour(); }, 0));
  setInterval(paint, 1000);                                                                   // another home opened, or none
  const _view=window.setView; if(typeof _view==='function') window.setView=function(){ const r=_view.apply(this, arguments); paint(); return r; };
  // the customer button: Practice, and whose brief
  const _sync=window.syncCustBtn;
  if(typeof _sync==='function') window.syncCustBtn=function(c){
    const r=_sync.apply(this, arguments), b=document.getElementById('custBtn');
    // short: the family name only (the bar over the plan has the rest), so the top bar still fits a laptop's screen
    if(b && c && /^practice-/.test(c.__key||'')){ const full=String(c.name||'').replace(/ \(practice\)$/, '');
      b.innerHTML=`<span class="sc-pr-chip">Practice</span><span class="cust-nm">${esc(full.split(' ').pop())}</span>`; b.title=`Practice home: ${full}'s brief`; }
    return r; };
  // the quotation says it is practice, and is never sent to a customer
  const _quote=window.openQuote;
  if(typeof _quote==='function') window.openQuote=function(){
    const r=_quote.apply(this, arguments);
    if(on()) setTimeout(()=>{ const s=document.querySelector('#quoteModal .scq-controls'); if(s && !document.querySelector('#quoteModal .sc-pr-stamp')){ const d=document.createElement('div'); d.className='sc-pr-stamp';
      d.textContent='Practice home: this quotation is for practice. It is never sent to a customer.'; s.after(d); } }, 0);
    return r; };
  const refuse=(where)=>{ const h='A practice home is never sent to a customer. On a customer\'s home this '+where+'.';
    const st=document.getElementById('quoteSendStatus') || document.getElementById('emailStatus'); if(st){ st.style.color='#E71C24'; st.style.padding='8px 26px'; st.textContent=h; }
    toast(esc(h), 6000); };
  ['sendQuote', 'sendViaZepto'].forEach(fn=>{ const f=window[fn]; if(typeof f!=='function') return;
    window[fn]=function(){ if(on()) return refuse(fn==='sendQuote' ? 'opens your mail app with the quotation for them' : 'emails them the presentation'); return f.apply(this, arguments); }; });
  // the 2D drawings go to the PM for a customer's home: a practice home makes none (they would sit in the drawings library)
  if(window.SCDrawings && SCDrawings.open){ const o=SCDrawings.open;
    SCDrawings.open=function(){ if(on()){ toast('The 2D drawings are made for a customer\'s home and go to its PM, so a practice home has none. Open a customer\'s home to make them.', 7000); return; } return o.apply(this, arguments); }; }

  /* ---------------- five things to try ---------------- */
  // PD, 21 Oct 2026: practice as plan first, then the family, then the design, then things to do rather than read. Each is
  // ticked when it is done on the practice home (kept in this browser with it); Show me points at it (the tour's own step)
  const tasks=(function(){
    const key=()=>'sc-practice-tasks:'+(SCHomes.practice ? SCHomes.practice.id() : 'practice-home');
    let S=null; const load=()=>{ if(!S){ try{ S=JSON.parse(store(key())||'null'); }catch(e){} S=S||{ done:{}, base:null }; } return S; };
    const save=()=>store(key(), JSON.stringify(S));
    const ids=()=>layer.find('.modular').map(g=>g.getAttr('modType')).concat(layer.find('.sku').filter(n=>!n.getAttr('prop')).map(n=>n.getAttr('skuId')));
    let fixed=false, quoted=false;
    if(window.SCCheck){ ['fix','fixAll'].forEach(f=>{ const o=SCCheck[f]; if(typeof o==='function') SCCheck[f]=function(){ const r=o.apply(this, arguments); if(on()) fixed=true; return r; }; }); }
    const _q=window.openQuote; if(typeof _q==='function') window.openQuote=function(){ if(on()) quoted=true; return _q.apply(this, arguments); };
    const LIST=[
      { id:'3d', t:'Walk through it in 3D', step:10, done:()=>in3d() },
      { id:'fix', t:'Fix one design check item', step:6, done:()=>fixed },
      { id:'swap', t:'Swap a unit or a piece with Replace', step:7, done:()=>{ const b=load().base; if(!b) return false; const was=new Set(b); return ids().some(x=>!was.has(x)); } },
      { id:'option', t:'Make a second option, a grade up', step:12, done:()=>!!(window.SCOptions && SCOptions.list && SCOptions.list().length>1) },
      { id:'lock', t:'Lock it and open the quotation', step:13, done:()=>!!(window.SCLock && SCLock.locked && SCLock.locked()) && quoted },
    ];
    function reset(){ S={ done:{}, base:ids() }; save(); fixed=false; quoted=false; }
    function paint(){
      let el=document.getElementById('scPracticeTasks'); const side=document.querySelector('.ed-side');
      if(!on() || !side){ if(el) el.remove(); return; }
      load(); if(!S.base && layer.find('.modular').length){ S.base=ids(); save(); }
      let changed=false; LIST.forEach(x=>{ if(!S.done[x.id] && x.done()){ S.done[x.id]=true; changed=true; } }); if(changed) save();
      const n=LIST.filter(x=>S.done[x.id]).length, c=cust()||{}, P=c.practice||{};
      const html=`<div class="side-h" style="display:flex;justify-content:space-between"><span>Five things to try</span><span style="color:var(--royal)">${n} of ${LIST.length}</span></div>
        <div style="font-size:12px;color:var(--grey);margin:-6px 0 8px">${esc(P.planName || '')}${c.name ? ', for '+esc(String(c.name).replace(/ \(practice\)$/, '')) : ''}</div>
        <div style="height:5px;background:var(--bg);border-radius:3px;margin-bottom:8px"><div style="width:${Math.round(n/LIST.length*100)}%;height:5px;background:var(--royal);border-radius:3px"></div></div>
        ${LIST.map(x=>`<div style="display:grid;grid-template-columns:20px 1fr auto;gap:8px;align-items:center;padding:7px 0;border-top:1px solid var(--line-soft);font-size:12.5px">
          <span style="color:${S.done[x.id] ? '#1a7a4d' : '#c3c8d2'};font-weight:900">${S.done[x.id] ? '&#10003;' : '&#9675;'}</span><span style="${S.done[x.id] ? 'color:var(--grey)' : 'font-weight:700'}">${esc(x.t)}</span>
          ${S.done[x.id] ? '<span style="font-size:11px;color:var(--grey)">done</span>' : `<button data-step="${x.step}" style="border:none;background:none;padding:0;font:800 12px var(--font);color:var(--royal);cursor:pointer">Show me</button>`}</div>`).join('')}
        ${n===LIST.length ? `<div style="margin-top:8px;background:#e8f5ec;color:#256c3a;border-radius:10px;padding:9px 10px;font-size:12.5px;line-height:1.45"><b>All five done.</b> You are ready for a customer's home.<br><button data-a="go" style="margin-top:6px;border:none;background:var(--royal);color:#fff;border-radius:8px;padding:6px 12px;font:800 12px var(--font);cursor:pointer">Open a customer's home</button></div>` : ''}`;
      if(!el){ el=document.createElement('div'); el.className='side-sec'; el.id='scPracticeTasks'; side.insertBefore(el, side.firstChild); }
      if(el._h!==html){ el._h=html; el.innerHTML=html;
        el.querySelectorAll('[data-step]').forEach(b=>b.onclick=()=>tour(+b.dataset.step));
        const g=el.querySelector('[data-a="go"]'); if(g) g.onclick=()=>SCHomes.open('start'); }
    }
    return { reset, paint, list:()=>LIST.map(x=>({ id:x.id, t:x.t, done:!!(load().done||{})[x.id] })) };
  })();

  /* ---------------- the tour ---------------- */
  const shown=el=>{ if(!el) return false; const r=el.getBoundingClientRect(); return r.width>2 && r.height>2 && getComputedStyle(el).visibility!=='hidden' && r.bottom>0 && r.right>0 && r.top<innerHeight && r.left<innerWidth; };
  const briefBtn=()=>[...document.querySelectorAll('.cust-ctl .brief-btn')].find(b=>b.textContent.trim()==='Brief');
  const in3d=()=>{ const v=document.getElementById('view3d'); return !!(v && v.style.display && v.style.display!=='none'); };
  const roomOfType=t=>{ const rs=layer.find('.room').filter(r=>r.getAttr('rtype')===t && !r.getAttr('leftover')); return rs.find(r=>new RegExp(t, 'i').test(r.getAttr('roomLabel')||'')) || rs[0] || null; };
  const pickRoom=t=>{ const r=roomOfType(t); if(r && typeof selectNode==='function'){ selectNode(r); layer.batchDraw(); } return r; };
  const defOf=g=>(typeof MODULES!=='undefined' && MODULES[g.getAttr('modType')]) || {};
  // a unit the catalogue has alternates for: a wardrobe first, then a kitchen base unit, then the rest
  function unitWithAlternates(){
    if(!window.SCUnitTools) return null;
    const rank=g=>{ const role=((defOf(g).hl)||{}).role||''; return /wardrobe/i.test(role) ? 0 : /^base/i.test(role) ? 1 : /tv/i.test(role) ? 2 : 3; };
    const units=layer.find('.modular').filter(g=>defOf(g).hl).sort((a,b)=>rank(a)-rank(b));
    for(const g of units.slice(0, 40)){ try{ if(SCUnitTools.alternates(g).list.length) return g; }catch(e){} }
    return null;
  }
  const closeReveal=()=>{ if(document.getElementById('rvOverlay') && typeof stopReveal==='function') stopReveal(); };
  const gone=id=>{ const m=document.getElementById(id); if(m) m.remove(); };
  let libOpened=false;
  const STEPS=[
    { at:'#scPractice', t:'Your practice home', b:()=>`Designed a moment ago from a ready brief, on a ready plan. Everything works as it does on a customer's home, but this one is <b>yours alone</b>: it is never a customer, never sent anywhere, and the plans library learns nothing from it.<br>Next walks you round. Skip any time; <b>Tour</b>, here, starts it again.` },
    { at:'#stageWrap', side:'inside', t:'The plan and its rooms', b:()=>`The floor plan, every room named, with its doors and windows. <b>Click a room</b> to select it. Scroll to zoom, hold Space and drag to move round, and <b>Fit</b> (bottom left) shows it all again. Drag a unit to move it: it keeps to the walls.`,
      act:['Select the kitchen', ()=>pickRoom('kitchen')] },
    { at:'#prop', side:'left', t:'What you selected', enter:()=>{ if(!sel()) pickRoom('kitchen'); },
      b:()=>`This panel shows what is selected: a room's name, kind and size, or a unit's size, finish, grade and price, with <b>Replace</b>, <b>Duplicate</b> and <b>Delete</b>. Below it, <b>This home</b> adds up the rooms, the area and the price.` },
    { at:briefBtn, t:'The brief', b:()=>`What the family told the designer: who lives there, how they cook, the looks they said yes to, and the budget. The design follows it. On a customer's home you paste their call notes and photos here, and SpaceCraft writes the brief.`,
      act:['Open the brief', ()=>openBrief()], leave:()=>gone('briefModal') },
    { at:'.cust-ctl .reveal-btn', t:'The first design', b:()=>`<b>Design reveal</b> laid every room from this brief, in its looks and grade, and fitted it to the budget: never more than ₹50,000 or 5% over. Running it again starts the design over from the brief, so your changes go.` },
    { at:()=>shown($('#spaceNotes')) ? '#spaceNotes' : '.ed-side .side-sec:nth-child(2)', side:'left', t:'Why each room is laid this way', enter:()=>{ const n=$('#spaceNotes'); if(n) n.scrollIntoView({ block:'nearest' }); },
      b:()=>`The <b>Space plan</b> notes say how each room was planned: the kitchen's shape and run, the walking space kept, and what was left out to meet the budget. Read them before you change a room.`,
      act:['Open the notes', ()=>{ const d=$('#spaceNotes details'); if(d){ d.open=true; $('#spaceNotes').scrollIntoView({ block:'nearest' }); } }] },
    { at:()=>shown($('#scCheckPanel')) ? '#scCheckPanel' : '#scCheck', t:'The design check', b:()=>`The chip beside 2D plan and 3D view measures the design against the rules after every change, and says how many need fixing. Open it for the list: <b>Show</b> finds each on the plan, and many have a one-click fix.`,
      act:['Open the design check', ()=>{ if(window.SCCheck) SCCheck.open(); }], leave:()=>gone('scCheckPanel') },
    { at:()=>$('#prop .ut') ? '#prop .ut' : '#prop', side:'left', t:'Swap a unit with Replace', enter:()=>{ const s=sel(); if(!(s && s.hasName && s.hasName('modular') && defOf(s).hl)){ const g=unitWithAlternates(); if(g){ selectNode(g); layer.batchDraw(); } } },
      b:()=>{ const s=sel(), n=s && s.hasName && s.hasName('modular') ? (defOf(s).n || 'A unit') : null; return `${n ? `<b>${esc(n)}</b> is selected.` : 'Select a unit on the plan.'} <b>Replace</b> lists what the catalogue has in its place, with the price difference. Type in its search to narrow a long list ("sliding", "walnut", "1800"), then click one to swap it in place. Ctrl+Z undoes.`; },
      act:['Open Replace', ()=>{ const b=$('#prop [data-ut="rep"]'); if(b && !$('#prop .ut-list')) b.click(); }] },
    { at:()=>shown($('#lib')) ? '#lib' : '#libToggle', side:'right', t:'Add a piece', enter:()=>{ libOpened=false; pickRoom('living'); },
      b:()=>{ const r=sel(), n=r && r.hasName && r.hasName('room') ? r.getAttr('roomLabel') : null; return `<b>Add</b> puts anything in the catalogue into the room you selected${n ? `: the ${esc(n)}, now` : ''}. Describe what you need ("a coffee table under 20k", "a 3-seater sofa"), then click an item to add it, or drag it onto the plan. The <b>Furniture</b> button on the left, or the / key, opens it.`; },
      act:['Find a coffee table', ()=>{ const a=$('.ed-app'); if(a && a.classList.contains('lib-off')) libOpened=true; if(window.SCFinder) SCFinder.open('coffee table'); }],
      leave:()=>{ const a=$('.ed-app'); if(libOpened && a && !a.classList.contains('lib-off') && typeof toggleLib==='function') toggleLib(); libOpened=false; } },
    { at:()=>shown($('#scChat')) ? '#scChat' : '#scChatFab', side:'left', t:'Design chat', b:()=>`Ask for changes in plain words: "a study table in Bedroom 2", "make the wardrobes sliding", "what does the kitchen come to?". It changes the design and tells you what it did.`,
      act:['Open the chat', ()=>{ if(window.SCChat) SCChat.open(); }], leave:()=>{ if(window.SCChat && SCChat.close) SCChat.close(); } },
    { at:()=>in3d() ? '#view3d .wk-seg' : '#v3d', t:'Walk through it in 3D', b:()=>`<b>3D view</b> shows the home as it will be built. <b>Walk through</b> stands you in it at eye level: drag to look round, click the floor to walk there, or use the arrow keys. <b>2D plan</b> brings you back.`,
      act:['Walk through', ()=>{ if(typeof setView==='function') setView('3d'); setTimeout(()=>{ const w=$('#view3d .wk-seg [data-m="walk"]'); if(w) w.click(); }, 600); }],
      leave:()=>{ if(in3d() && typeof setView==='function') setView('2d'); } },
    { at:'.ed-side .btn.cta', side:'left', t:'The quotation', enter:()=>{ const b=$('.ed-side .btn.cta'); if(b) b.scrollIntoView({ block:'nearest' }); },
      b:()=>`What the customer pays, room by room and then every item, with the 3D views. Above it is the <b>budget</b>: type another and <b>Fit to budget</b> re-grades the design to meet it.`,
      act:['Open the quotation', ()=>openQuote()], leave:()=>gone('quoteModal') },
    { at:()=>shown($('#optMenu')) ? '#optMenu' : '#optBtn', t:'Design options', b:()=>`Keep this design as Option A and make <b>Option B</b> in another finish, grade or kitchen style. <b>Compare</b> puts up to three side by side for the customer.`,
      act:['Open the options', ()=>{ const b=$('#optBtn'); if(b && !$('#optMenu')) b.click(); }], leave:()=>{ if($('#optMenu')){ const b=$('#optBtn'); if(b) b.click(); else gone('optMenu'); } } },
    { at:()=>shown($('#sendRoster')) ? '#sendRoster' : '#lockBtn', side:'left', t:'Lock and send', b:()=>`When the customer agrees, <b>Lock quote</b> freezes the design as v1, with its BOM and cut list for the factory. Then <b>${PROD ? 'Send for production' : 'Send to Homebook'}</b> sends that version ${PROD ? 'to the Production page' : 'to the customer\'s Homebook home'}. A practice home is never sent: Send tells you so. <b>Unlock</b>, in the BOM window, lets you change the design again.`,
      act:['Lock it', ()=>{ if(window.SCLock && !SCLock.locked()) SCLock.lock(); else if(window.SCLock) SCLock.openBom(); }], leave:()=>gone('bomModal') },
    { at:'#scPractice', t:'That is the tour', b:()=>`Keep practising: change rooms, swap units, add pieces, try options, even upload a plan of your own. <b>Start again</b> gives you another plan or brief, and <b>Tour</b> runs this again. <b>Practice</b>, at the foot of the tool rail, brings you back here from any home, any time. When you are ready, the customer button (top left) opens a customer's home by its ID.` },
  ];
  const T={ on:false, i:0 };
  let card=null, hi=null, posT=null;
  function tour(i){
    if(!on()){ toast('The tour runs on your practice home: <b>Practice</b>, on the tool rail, opens it.'); openPick(); return; }
    closeReveal(); gone('scPracticePick');
    if(!card){ card=document.createElement('div'); card.id='scTour'; document.body.appendChild(card); }
    if(!hi){ hi=document.createElement('div'); hi.id='scTourHi'; document.body.appendChild(hi); }
    T.on=true; T.i=-1; go(i||0);
    clearInterval(posT); posT=setInterval(place, 250);                                       // what it points at moves: panels redraw, 3D comes and goes
  }
  function go(i){
    const prev=STEPS[T.i]; if(prev && prev.leave && T.i!==i) try{ prev.leave(); }catch(e){ console.warn('[practice] leave', e); }
    T.i=Math.max(0, Math.min(STEPS.length-1, i)); const s=STEPS[T.i];
    if(s.enter) try{ s.enter(); }catch(e){ console.warn('[practice] enter', e); }
    inView(target(s));
    store(tourKey(), String(T.i));
    draw();
  }
  function draw(){
    const s=STEPS[T.i], last=T.i===STEPS.length-1;
    card.innerHTML=`<div class="tr-n">Practice tour <span>· ${T.i+1} of ${STEPS.length}</span></div><div class="tr-t">${esc(s.t)}</div><div class="tr-b">${s.b()}</div>
      ${s.act ? `<button class="tr-a" data-a="act">${esc(s.act[0])}</button>` : ''}
      <div class="tr-f"><button class="tr-skip" data-a="skip">${last ? 'Close' : 'Skip tour'}</button><span class="sp"></span><button class="tr-back" data-a="back" ${T.i ? '' : 'disabled'}>Back</button><button class="tr-next" data-a="next">${last ? 'Finish' : 'Next'}</button></div>`;
    card.querySelector('[data-a="next"]').onclick=()=>last ? endTour(false, 'done') : go(T.i+1);
    card.querySelector('[data-a="back"]').onclick=()=>go(T.i-1);
    card.querySelector('[data-a="skip"]').onclick=()=>endTour(false, last ? 'done' : 'skipped');
    const a=card.querySelector('[data-a="act"]');
    if(a) a.onclick=()=>{ try{ s.act[1](); }catch(e){ console.warn('[practice] act', e); } setTimeout(()=>{ if(T.on && STEPS[T.i]===s){ const b=card.querySelector('.tr-b'); if(b) b.innerHTML=s.b(); inView(target(s)); } place(); }, 350); };
    place();
  }
  // the highlight on the control, the card beside it (or in a corner when a window is open over the page)
  const MODALS=['briefModal','quoteModal','bomModal','cmpModal','scHub','tplModal','ptModal'];
  // a control in a panel the last step scrolled away (or below the fold of a long one) is brought into view
  const inView=el=>{ if(el && el.closest && el.closest('.ed-side, #lib')) el.scrollIntoView({ block:el.id==='prop' ? 'start' : 'nearest' }); };
  const target=s=>{ const at=typeof s.at==='function' ? s.at() : s.at; return typeof at==='string' ? $(at) : at || null; };
  // the ring round the control, kept on the screen (a long panel runs below it)
  function ring(el){ const r=el.getBoundingClientRect(), L=Math.max(4, r.left-5), T=Math.max(4, r.top-5), R=Math.min(innerWidth-4, r.right+5), B=Math.min(innerHeight-4, r.bottom+5);
    Object.assign(hi.style, { left:L+'px', top:T+'px', width:Math.max(0, R-L)+'px', height:Math.max(0, B-T)+'px' }); }
  function place(){
    if(!T.on || !card) return;
    const s=STEPS[T.i], el=target(s);
    const modal=MODALS.some(id=>document.getElementById(id)), W=card.offsetWidth || 340, H=card.offsetHeight || 220, M=12;
    let x, y;
    if(modal || !shown(el)){
      hi.style.display = modal && shown(el) ? 'block' : 'none';
      if(modal && shown(el)){ ring(el); hi.classList.add('nodim'); }
      x=modal ? innerWidth-W-18 : (innerWidth-W)/2; y=modal ? innerHeight-H-18 : (innerHeight-H)/2;
    } else {
      const r=el.getBoundingClientRect(); hi.classList.remove('nodim'); hi.style.display='block'; ring(el);
      if(s.side==='inside'){ x=r.right-W-20; y=r.top+60; }
      else {
        const room={ below:innerHeight-r.bottom, above:r.top, right:innerWidth-r.right, left:r.left };
        const side=s.side && room[s.side]>=(s.side==='left'||s.side==='right' ? W : H)+2*M ? s.side
          : room.below>=H+2*M ? 'below' : room.right>=W+2*M ? 'right' : room.left>=W+2*M ? 'left' : 'above';
        if(side==='below'){ x=r.left; y=r.bottom+M; } else if(side==='above'){ x=r.left; y=r.top-H-M; }
        else if(side==='right'){ x=r.right+M; y=r.top; } else { x=r.left-W-M; y=r.top; }
      }
    }
    card.style.left=Math.round(Math.max(M, Math.min(innerWidth-W-M, x)))+'px';
    card.style.top=Math.round(Math.max(M, Math.min(innerHeight-H-M, y)))+'px';
  }
  window.addEventListener('resize', place);
  function endTour(quiet, how){
    if(!T.on) return;
    const s=STEPS[T.i]; if(s && s.leave) try{ s.leave(); }catch(e){}
    T.on=false; clearInterval(posT);
    if(card){ card.remove(); card=null; } if(hi){ hi.remove(); hi=null; }
    if(how) store(tourKey(), how);
    if(!quiet && how==='skipped') toast('Tour closed. <b>Tour</b> on the practice bar starts it again.', 5000);
    if(!quiet && how==='done') toast('Tour done. Keep practising, or <b>Start again</b> for another plan or brief.', 5000);
  }

  window.SCPractice={ tasks:()=>tasks.list(), saved, saveAs, openSaved, pick:openPick, start:o=>{ pick=o; return start(); }, tour, endTour:()=>endTour(false, 'skipped'), on, steps:()=>STEPS.map(s=>s.t), step:()=>T.on ? T.i : null, go:i=>{ if(T.on) go(i); } };
})();
