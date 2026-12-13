/* ===================== SpaceCraft Canvas — the test plans, kept by the admins =====================
   PD, 21 Oct 2026: "build an interface on the admin side where I can create or update these test plans. Based on what is
   correct or not, we need four or five of these" ... "I am going to share all of these plans with people so that they
   can continue using the same plans."
   - One shared list on the server (the testplans library: serve-spacecraft.py's spacecraft-testplans/, the deployed
     build's DATA_DIR/testplans; only admins save to it there). Until an admin first saves, it is SpaceCraft's built-in
     list (data/test_plans.js), and the first save keeps that list as the shared one.
   - Each test plan: a plan (a template, data/templates.js, or a plan in the plans library), the drawing it came from
     (test-plans/), the sample briefs that fit it (data/personas.js), whether it is offered for practice, and its status:
     verified (correct, marked by an admin, who and when), to check, needs a fix (with what is wrong), retired.
   - Check: the plan is opened as a test plan check (js/homes.js openCheck: never saved, learned from or sent), each of its
     briefs is designed from it, and what the drawn-plan rules (js/planstage.js) and the design check (js/design_check.js)
     find is kept with it: the same measure as engine/test-plans.mjs. Open and check leaves it on the canvas to look over,
     with the drawing beside it and a bar to mark it.
   - Offered: verified plans (SCTestPlans.offered), for practice (js/practice.js) and as the plans to start on; until any
     is verified, the built-in list's checked ones.
   The admins: on the deployed build those the admin console makes admins (SC_DEPLOY.me.admin); on this Mac, PD. Not in
   the headless engine. */
(function(){
  if(window.SC_HEADLESS) return;
  const API='/api/testplans';
  const STATUS=[['verified','Verified'],['check','To check'],['fix','Needs a fix'],['retired','Retired']];
  const esc=s=>String(s==null?'':s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const slug=s=>String(s||'').toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-+|-+$/g,'');
  const toast=(h,ms)=>{ if(window.SCHomes && SCHomes.toast) SCHomes.toast(h,ms); };
  const now=()=>{ const d=new Date(); return new Date(d-d.getTimezoneOffset()*60000).toISOString().slice(0,19); };
  const when=t=>t ? new Date(t).toLocaleString('en-IN', { day:'numeric', month:'short', hour:'2-digit', minute:'2-digit' }) : '';
  const admin=()=>!window.SC_DEPLOY || !!(SC_DEPLOY.me && SC_DEPLOY.me.admin);
  const me=()=>(window.SC_DEPLOY && SC_DEPLOY.me) ? (SC_DEPLOY.me.name || SC_DEPLOY.me.email) : 'PD';
  const BUILT=(window.TEST_PLANS||[]).slice();                                   // data/test_plans.js, as this build has it
  const templates=()=>typeof HOME_TEMPLATES!=='undefined' ? HOME_TEMPLATES : [];
  // the sample briefs (data/personas.js), not a customer registered since (a home opened, a practice or a check)
  const sampleKeys=()=>Object.keys(window.CUSTOMERS||{}).filter(k=>{ const c=window.CUSTOMERS[k]; return c && !c.__made && (c.signals || c.persona); });
  const briefName=k=>{ const c=(window.CUSTOMERS||{})[k]; return c ? String(c.name||k).replace(/\s*\(.*$/,'') : k; };

  /* ---------------- the list ---------------- */
  let rows=null, shared=false, loading=null;
  // the built-in list as test plans: what passed the checks is still to be checked by an admin
  const fromBuilt=()=>BUILT.filter(p=>p.id && p.kind!=='drawing').map((p,i)=>({ id:'tp-'+slug(p.id).slice(0,60), name:p.name||p.id,
    plan:{ kind:p.kind==='template' ? 'template' : 'library', id:p.id }, image:p.image||null, traced:p.traced||null, briefs:(p.briefs||[]).slice(),
    practice:!!p.practice, status:p.status==='fix' ? 'fix' : p.status==='retired' ? 'retired' : 'check', note:p.fault || p.note || '', order:i+1, verified:null, checks:null }));
  async function load(force){
    if(rows && !force) return rows;
    if(loading && !force) return loading;
    loading=(async()=>{
      let got=null;
      try{ const r=await fetch(API, { cache:'no-store' });
        if(r.ok){ const idx=(await r.json()).testplans||[];
          got=(await Promise.all(idx.map(x=>fetch(API+'/'+encodeURIComponent(x.id), { cache:'no-store' }).then(q=>q.ok ? q.json() : null).catch(()=>null)))).filter(Boolean); } }catch(e){}
      shared=!!(got && got.length); rows=shared ? got : fromBuilt();
      rows.sort((a,b)=>(a.order||99)-(b.order||99) || String(a.name).localeCompare(String(b.name)));
      loading=null; return rows; })();
    return loading;
  }
  const summaryOf=r=>{ const c=r.checks||{}; return { name:r.name, status:r.status, practice:!!r.practice, plan:(r.plan||{}).id||null, rooms:c.rooms||null, sqft:c.sqft||null,
    must:(c.designs||[]).reduce((t,d)=>t+(d.must||0), 0), checkedAt:c.at||null, verifiedBy:(r.verified||{}).by||null }; };
  async function put(r){
    const rec=Object.assign({}, r, { summary:summaryOf(r) });
    try{ const q=await fetch(API, { method:'POST', headers:{ 'Content-Type':'application/json' }, body:JSON.stringify(rec) });
      if(q.ok) return true;
      const j=await q.json().catch(()=>({})); toast(`Not saved: ${esc(j.reason || 'the server did not take it')}.`); }catch(e){ toast('Not saved: no server for the test plans (serve-spacecraft.py, or the deployed SpaceCraft).'); }
    return false;
  }
  // a change: the first one keeps the built-in list as the shared one
  async function save(r){
    if(!admin()){ toast('Only SpaceCraft\'s admins change the test plans.'); return false; }
    if(!shared){ for(const x of rows) if(x!==r && !(await put(x))) return false; shared=true; }
    return put(r);
  }
  // what is offered to designers: the verified ones; until any is verified, the built-in list's checked ones
  function offered(o){
    o=o||{}; const L=(rows||[]).filter(r=>r.status==='verified' && (!o.practice || r.practice));
    if(L.length) return L.map(r=>({ id:r.plan.id, kind:r.plan.kind, name:r.name, image:r.image, traced:r.traced, briefs:r.briefs, practice:!!r.practice, status:'verified', tp:r.id }));
    return BUILT.filter(p=>p.status==='checked' && (!o.practice || p.practice));
  }

  /* ---------------- a check: each brief designed on the plan ---------------- */
  const busy=()=>(typeof _rvBusy!=='undefined' && _rvBusy);
  const settle=async(ms)=>{ const t0=Date.now(); while(busy() && Date.now()-t0<20000) await new Promise(r=>setTimeout(r, 200)); await new Promise(r=>setTimeout(r, ms||1200)); };
  const strip=t=>String(t||'').replace(/<[^>]+>/g,'').replace(/&quot;/g,'"').replace(/&amp;/g,'&');
  function planNow(){
    const R=layer.find('.room'), c=(window.PlanStage && PlanStage.checks) ? PlanStage.checks() : [];
    const inside=r=>window.PlanEdit && PlanEdit.insideFt ? PlanEdit.insideFt(r).reduce((a,b)=>a*b, 1) : (r.width()/FT)*(r.height()/FT);
    return { rooms:R.length, bedrooms:R.filter(x=>x.getAttr('rtype')==='bed').length, kitchens:R.filter(x=>x.getAttr('rtype')==='kitchen').length,
      sqft:Math.round(R.filter(x=>x.getAttr('rtype')!=='balcony').reduce((t,r)=>t+inside(r), 0)),
      errors:c.filter(x=>x.lvl==='err').map(x=>strip(x.text)), warnings:c.filter(x=>x.lvl==='warn').map(x=>strip(x.text)) };
  }
  function designNow(k){
    const c=window.SCCheck ? SCCheck.run() : { must:0, good:0, issues:[] }, musts=(c.issues||[]).filter(i=>i.kind==='must-have');
    return { brief:k, units:layer.find('.modular').length, must:c.must||0, good:c.good||0, rules:[...new Set(musts.map(i=>i.rule))],
      musts:musts.slice(0, 8).map(i=>`${i.where ? i.where+': ' : ''}${strip(i.what)}`), payable:typeof quoteTotals==='function' ? Math.round(quoteTotals().payable||0) : null,
      release:window.SCKeep ? SCKeep.release() : null };   // the release that payable's prices come from
  }
  // a fault in the plan itself, as engine/test-plans.mjs reads it: a plan rule broken, no kitchen, no design laid, or a
  // plan.* must-have (a room typed a bedroom too small for a bed)
  const passes=c=>!!c && !(c.errors||[]).length && c.kitchens>0 && (c.designs||[]).every(d=>d.units>0 && !(d.rules||[]).some(x=>/^plan\./.test(x)));
  async function checkOne(r, o){
    o=o||{}; const briefs=(r.briefs||[]).filter(k=>(window.CUSTOMERS||{})[k]); if(!briefs.length) briefs.push(Object.keys(window.CUSTOMERS||{})[0]);
    const out={ at:now(), by:me(), designs:[] };
    for(const k of briefs){
      if(o.progress) o.progress(`${r.name}: designing for ${briefName(k)}…`);
      const x=await SCHomes.openCheck({ tp:r.id, name:r.name, plan:r.plan, brief:k });
      if(!x || !x.ok){ out.error=(x && x.reason) || 'could not open'; break; }
      await settle();
      if(!out.rooms) Object.assign(out, planNow());
      out.designs.push(designNow(k));
    }
    out.ok=passes(out); r.checks=out;
    return out;
  }

  /* ---------------- the panel ---------------- */
  const CSS=`
  #scTP{position:fixed;inset:0;z-index:100010;background:rgba(18,24,40,.42);display:flex;align-items:flex-start;justify-content:center;padding:4vh 2vw;overflow:auto;font:13px var(--font)}
  #scTP .tp{background:#fff;border-radius:16px;width:min(1180px,96vw);box-shadow:var(--sh-lg);padding:18px 20px 22px}
  #scTP .tp-top{display:flex;align-items:center;gap:10px;flex-wrap:wrap}
  #scTP .tp-top h2{margin:0;font:800 18px var(--font);color:var(--royal);flex:1;min-width:160px}
  #scTP button{font:700 12px var(--font);border:1px solid var(--line);background:#fff;border-radius:9px;padding:7px 12px;cursor:pointer;color:var(--ink)}
  #scTP button.pri{background:var(--royal);border-color:var(--royal);color:#fff}
  #scTP .tp-n{display:flex;gap:8px;margin:10px 0 4px;flex-wrap:wrap}
  #scTP .chip{font:700 11.5px var(--font);border-radius:100px;padding:3px 10px;background:var(--royaltint);color:var(--royal)}
  #scTP .chip.ok{background:#e8f5ec;color:#256c3a} #scTP .chip.wa{background:#fff4e6;color:#9a5a12} #scTP .chip.no{background:#fff0f0;color:var(--crimson)} #scTP .chip.re{background:#f1f2f5;color:var(--grey)}
  #scTP .hint{color:var(--grey);font-size:12px;margin:2px 0 12px}
  #scTP .grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(340px,1fr));gap:14px}
  #scTP .card{border:1px solid var(--line);border-radius:14px;padding:12px;display:flex;flex-direction:column;gap:8px}
  #scTP .card.retired{opacity:.62}
  #scTP .head{display:grid;grid-template-columns:112px 1fr;gap:10px}
  #scTP .img{width:112px;height:84px;border-radius:9px;background:var(--bg) center/cover no-repeat;border:1px solid var(--line-soft);cursor:pointer;display:flex;align-items:center;justify-content:center;color:var(--grey);font-size:11px;text-align:center}
  #scTP input.nm{font:800 14px var(--font);color:var(--ink);border:1px solid transparent;border-radius:7px;padding:3px 5px;width:100%;box-sizing:border-box}
  #scTP input.nm:hover,#scTP input.nm:focus{border-color:var(--line)}
  #scTP .meta{color:var(--grey);font-size:11.5px;padding:0 5px}
  #scTP .seg{display:flex;border:1px solid var(--line);border-radius:9px;overflow:hidden}
  #scTP .seg button{border:none;border-radius:0;flex:1;padding:6px 4px;font-size:11.5px;color:var(--grey)}
  #scTP .seg button+button{border-left:1px solid var(--line)}
  #scTP .seg button.on.verified{background:#e8f5ec;color:#256c3a} #scTP .seg button.on.check{background:#fff4e6;color:#9a5a12} #scTP .seg button.on.fix{background:#fff0f0;color:var(--crimson)} #scTP .seg button.on.retired{background:#f1f2f5;color:var(--ink)}
  #scTP .row{display:flex;align-items:center;gap:6px;flex-wrap:wrap;font-size:12px}
  #scTP .bf{font:700 11.5px var(--font);border-radius:100px;padding:3px 4px 3px 10px;background:var(--bg);display:inline-flex;align-items:center;gap:4px}
  #scTP .bf b{cursor:pointer;color:var(--grey);font-weight:700;padding:0 5px}
  #scTP select{font:12px var(--font);border:1px solid var(--line);border-radius:8px;padding:4px 6px}
  #scTP .ck{background:var(--warm);border-radius:10px;padding:8px 10px;font-size:12px;line-height:1.5}
  #scTP .ck .d{display:flex;justify-content:space-between;gap:8px} #scTP .ck .bad{color:var(--crimson)} #scTP .ck .ml{color:var(--grey);font-size:11.5px;margin:2px 0 0 10px}
  #scTP textarea{font:12px var(--font);border:1px solid var(--line);border-radius:9px;padding:6px 8px;resize:vertical;min-height:34px}
  #scTP .acts{display:flex;gap:6px;flex-wrap:wrap}
  #scTP .busy{position:sticky;top:0;background:var(--royal);color:#fff;border-radius:10px;padding:8px 12px;margin:8px 0;font-weight:700}
  #scTPpick{position:fixed;inset:0;z-index:100012;background:rgba(18,24,40,.42);display:flex;align-items:center;justify-content:center;font:13px var(--font)}
  #scTPpick .pk{background:#fff;border-radius:14px;width:min(560px,94vw);max-height:80vh;overflow:auto;padding:16px 18px;box-shadow:var(--sh-lg)}
  #scTPpick .pk h3{margin:0 0 8px;font:800 15px var(--font);color:var(--royal)}
  #scTPpick .it{display:flex;justify-content:space-between;gap:10px;padding:9px 6px;border-top:1px solid var(--line-soft);cursor:pointer;border-radius:8px}
  #scTPpick .it:hover{background:var(--royaltint)} #scTPpick .it span{color:var(--grey);font-size:12px;text-align:right}
  #scTPdraw{position:fixed;left:50%;top:50%;transform:translate(-50%,-50%);z-index:100008;background:#fff;border-radius:14px;box-shadow:var(--sh-lg);padding:10px;width:min(980px,90vw);max-height:90vh;overflow:auto;font:12px var(--font)}
  #scTPdraw img{width:100%;border-radius:9px;display:block} #scTPdraw .t{display:flex;justify-content:space-between;align-items:center;padding:2px 4px 6px;font-weight:700;color:var(--royal)}
  #scTPdraw button{font:700 11px var(--font);border:1px solid var(--line);background:#fff;border-radius:8px;padding:4px 9px;cursor:pointer}
  #scTPbar{margin-bottom:14px;background:#fff;border:1px solid #f3d2a6;border-radius:15px;box-shadow:var(--sh-sm);padding:12px 14px;display:flex;flex-direction:column;gap:8px;font:12.5px var(--font)}
  #scTPbar .h{display:flex;justify-content:space-between;gap:8px} #scTPbar .k{color:#9a5a12;font:800 10.5px var(--font);text-transform:uppercase;letter-spacing:.06em} #scTPbar .st{color:var(--grey);font-weight:700;font-size:11.5px}
  #scTPbar b{color:var(--ink);font-size:14px}
  #scTPbar .th{height:120px;border-radius:10px;border:1px solid var(--line-soft);background:var(--bg) center/contain no-repeat;cursor:zoom-in}
  #scTPbar .row{display:flex;gap:6px;align-items:center;flex-wrap:wrap} #scTPbar .row span{color:var(--grey);font-size:12px}
  #scTPbar button{flex:1;font:700 12px var(--font);border:1px solid var(--line);background:#fff;border-radius:9px;padding:7px 10px;cursor:pointer}
  #scTPbar button.ok{border-color:#bfe3c9;color:#256c3a} #scTPbar button.no{border-color:#f5c2c4;color:var(--crimson)}
  #scTPbar select{flex:1;font:12px var(--font);border:1px solid var(--line);border-radius:8px;padding:5px 8px}`;
  const css=()=>{ if(!document.getElementById('scTPcss')){ const st=document.createElement('style'); st.id='scTPcss'; st.textContent=CSS; document.head.appendChild(st); } };
  let working=null;                                                              // what a check is doing, said at the top
  const imgUrl=f=>f ? 'test-plans/'+String(f).split('/').map(x=>encodeURIComponent(x).replace(/%2C/gi, ',')).join('/') : null;   // commas as they are: the deployed server does not decode them

  async function open(){
    css(); await load();
    let m=document.getElementById('scTP'); if(!m){ m=document.createElement('div'); m.id='scTP'; document.body.appendChild(m); }
    m.onclick=e=>{ if(e.target===m && !working) close(true); };
    render();
  }
  function close(byHand){ const m=document.getElementById('scTP'); if(m) m.remove();
    // closed by hand with nothing open behind it (the admin console's link, or back from a plan edited on its own): the
    // start, the core flow. Not when a check closes it to open its plan (openAndCheck)
    if(m && byHand && window.SCHomes && SCHomes.open && typeof layer!=='undefined' && !layer.find('.room').length) setTimeout(()=>SCHomes.open('start'), 0); }
  function render(){
    const m=document.getElementById('scTP'); if(!m) return;
    const n=s=>rows.filter(r=>r.status===s).length, A=admin();
    m.innerHTML=`<div class="tp">
      <div class="tp-top"><h2>Test plans</h2>
        ${A ? `<button data-a="all">Check all</button><button data-a="here">Add the plan open now</button><button data-a="add">Add a plan</button>` : ''}<button data-a="close">Close</button></div>
      <div class="tp-n"><span class="chip ok">${n('verified')} verified</span><span class="chip wa">${n('check')} to check</span><span class="chip no">${n('fix')} need a fix</span><span class="chip re">${n('retired')} retired</span></div>
      <div class="hint">${shared ? 'Everyone practises and tests on the verified plans.' : 'SpaceCraft\'s built-in list: the first change you make keeps it as the list everyone shares.'} Check designs each brief on the plan and keeps what the plan rules and the design check find. ${A ? 'Mark a plan verified only once it matches its drawing.' : 'Only admins change this list.'}</div>
      ${working ? `<div class="busy">${esc(working)}</div>` : ''}
      <div class="grid">${rows.map(card).join('')}</div></div>`;
    m.querySelector('[data-a="close"]').onclick=()=>close(true);
    if(A){ m.querySelector('[data-a="all"]').onclick=checkAll; m.querySelector('[data-a="here"]').onclick=addHere; m.querySelector('[data-a="add"]').onclick=()=>pick('Add a plan', p=>add(p)); }
    m.querySelectorAll('.card').forEach(el=>wire(el, rows.find(r=>r.id===el.dataset.id)));
  }
  function card(r){
    const c=r.checks, A=admin(), dis=A ? '' : 'disabled';
    const chk=!c ? '<div class="ck">Not checked yet.</div>' : `<div class="ck">
      <div class="d"><span>Checked ${esc(when(c.at))}${c.by ? ' by '+esc(c.by) : ''}</span><span class="${c.ok ? '' : 'bad'}">${c.ok ? 'passes' : 'fails'}</span></div>
      ${c.error ? `<div class="bad">${esc(c.error)}</div>` : ''}
      <div class="d"><span>Plan: ${c.rooms||0} rooms, ${c.bedrooms||0} bedrooms, ${c.kitchens||0} kitchen${c.kitchens===1?'':'s'}</span><span class="${(c.errors||[]).length ? 'bad' : ''}">${(c.errors||[]).length} errors, ${(c.warnings||[]).length} warnings</span></div>
      ${(c.errors||[]).slice(0,3).map(e=>`<div class="ml bad">${esc(e)}</div>`).join('')}
      ${(c.designs||[]).map(d=>`<div class="d"><span>${esc(briefName(d.brief))}: ${d.units} units${d.payable ? ', ₹'+(Math.round(d.payable/1e4)/10)+'L' : ''}${d.payable && d.release!=null ? ' on release '+esc(String(d.release)) : ''}</span><span class="${d.must ? 'bad' : ''}">${d.must} must-have${d.must===1?'':'s'} left</span></div>${(d.musts||[]).slice(0,2).map(x=>`<div class="ml">${esc(x)}</div>`).join('')}`).join('')}</div>`;
    const kind=r.plan.kind==='template' ? 'Template' : 'Library plan';
    const others=sampleKeys().filter(k=>!(r.briefs||[]).includes(k));
    return `<div class="card ${r.status==='retired' ? 'retired' : ''}" data-id="${esc(r.id)}">
      <div class="head"><div class="img" data-a="draw" style="${r.image ? `background-image:url('${imgUrl(r.image)}')` : ''}">${r.image ? '' : 'No drawing'}</div>
        <div><input class="nm" value="${esc(r.name)}" ${dis} title="Its name, as designers see it">
          <div class="meta">${kind} · ${esc(r.plan.id)}${c ? ` · ${c.sqft||0} sq ft inside` : ''}</div>
          ${r.verified ? `<div class="meta" style="color:#256c3a">Verified by ${esc(r.verified.by)}, ${esc(when(r.verified.at))}</div>` : ''}</div></div>
      <div class="seg">${STATUS.map(([k,l])=>`<button data-st="${k}" class="${k} ${r.status===k ? 'on' : ''}" ${dis}>${l}</button>`).join('')}</div>
      <div class="row"><label><input type="checkbox" data-a="practice" ${r.practice ? 'checked' : ''} ${dis}> Offered for practice</label></div>
      <div class="row">Briefs: ${(r.briefs||[]).map(k=>`<span class="bf">${esc(briefName(k))}${A ? `<b data-rm="${esc(k)}" title="Take this brief off">×</b>` : ''}</span>`).join('')}
        ${A && others.length ? `<select data-a="brief"><option value="">Add a brief</option>${others.map(k=>`<option value="${esc(k)}">${esc(briefName(k))}</option>`).join('')}</select>` : ''}</div>
      ${chk}
      <textarea data-a="note" placeholder="What is wrong with it, or what was fixed" ${dis}>${esc(r.note||'')}</textarea>
      <div class="acts"><button class="pri" data-a="open">Open and check</button>${A ? '<button data-a="edit" title="The plan alone, its drawing under it: rooms, doors and windows, nothing designed">Edit the plan</button><button data-a="check">Check</button><button data-a="repoint" title="A retraced or corrected version of this plan">Use another plan</button>' : ''}</div></div>`;
  }
  function wire(el, r){
    if(!r) return;
    const q=s=>el.querySelector(s), A=admin();
    q('[data-a="draw"]').onclick=()=>drawing(r);
    q('[data-a="open"]').onclick=()=>openAndCheck(r);
    if(!A) return;
    q('input.nm').onchange=e=>{ r.name=e.target.value.trim()||r.name; save(r); };
    el.querySelectorAll('[data-st]').forEach(b=>b.onclick=()=>setStatus(r, b.dataset.st));
    q('[data-a="practice"]').onchange=e=>{ r.practice=e.target.checked; save(r); };
    el.querySelectorAll('[data-rm]').forEach(b=>b.onclick=()=>{ r.briefs=(r.briefs||[]).filter(k=>k!==b.dataset.rm); save(r); render(); });
    const bs=q('[data-a="brief"]'); if(bs) bs.onchange=e=>{ if(!e.target.value) return; r.briefs=(r.briefs||[]).concat(e.target.value); save(r); render(); };
    q('[data-a="note"]').onchange=e=>{ r.note=e.target.value; save(r); };
    q('[data-a="check"]').onclick=()=>checkMany([r]);
    if(q('[data-a="edit"]')) q('[data-a="edit"]').onclick=()=>window.SCPlanEdit && SCPlanEdit.go(r);   // js/plan_edit.js: a fresh page, the plan alone
    q('[data-a="repoint"]').onclick=()=>pick(`A plan for ${r.name}`, p=>{ r.plan={ kind:p.kind, id:p.id }; r.checks=null; if(r.status==='verified'){ r.status='check'; r.verified=null; } save(r); render(); toast(`${esc(r.name)} now uses ${esc(p.name)}: check it again before marking it verified.`); }, r);
  }
  async function setStatus(r, st){
    if(st==='verified' && r.checks && !r.checks.ok && !confirm(`${r.name} failed its last check. Mark it verified anyway?`)) return;
    if(st==='verified' && !r.checks && !confirm(`${r.name} has not been checked. Mark it verified anyway?`)) return;
    r.status=st; r.verified=st==='verified' ? { by:me(), at:now() } : null;
    if(await save(r)) toast(`${esc(r.name)}: ${esc(STATUS.find(s=>s[0]===st)[1].toLowerCase())}.`);
    render(); bar();
  }

  /* ---------------- add, update ---------------- */
  // the plans to choose from: the templates and the plans library, those already in the list marked
  async function choices(){
    const lib=window.PlanLib ? await PlanLib.list() : [];
    const t=templates().map(x=>({ kind:'template', id:x.id, name:x.name, bhk:x.bhk||'', line:`Template${x.bhk ? ', '+x.bhk : ''}` }));
    const l=lib.map(p=>({ kind:'library', id:p.id, name:p.name||p.id, bhk:p.bhk||p.config||'', line:`Library plan${p.bhk ? ', '+p.bhk : ''}${p.version ? ', version '+p.version : ''}${p.homes ? `, ${p.homes} home${p.homes>1?'s':''}` : ''}` }));
    return t.concat(l).map(x=>Object.assign(x, { used:rows.some(r=>r.plan.id===x.id && r.status!=='retired') }));
  }
  async function pick(title, then, current){
    css(); const list=await choices();
    const m=document.createElement('div'); m.id='scTPpick';
    m.innerHTML=`<div class="pk"><h3>${esc(title)}</h3>${list.map((x,i)=>`<div class="it" data-i="${i}"><b>${esc(x.name)}</b><span>${esc(x.line)}${x.used ? ' · in the list' : ''}${current && current.plan.id===x.id ? ' · now' : ''}</span></div>`).join('')}
      <div style="margin-top:10px;text-align:right"><button style="font:700 12px var(--font);border:1px solid var(--line);background:#fff;border-radius:9px;padding:7px 12px;cursor:pointer" data-a="x">Cancel</button></div></div>`;
    document.body.appendChild(m);
    m.onclick=e=>{ if(e.target===m) m.remove(); };
    m.querySelector('[data-a="x"]').onclick=()=>m.remove();
    m.querySelectorAll('[data-i]').forEach(el=>el.onclick=()=>{ m.remove(); then(list[+el.dataset.i]); });
  }
  // sample briefs that fit a plan: as many bedrooms as the brief asks for, the first few
  function briefsFor(beds){
    const C=window.CUSTOMERS||{}, bhk=k=>{ const s=(C[k]||{}).salesforce||{}; return parseInt(String(s.config||'').match(/\d/)||[0], 10)||0; };
    const fit=sampleKeys().filter(k=>!beds || !bhk(k) || bhk(k)===beds);
    return (fit.length ? fit : sampleKeys()).slice(0, 3);
  }
  async function add(p){
    if(rows.some(r=>r.plan.id===p.id && r.status!=='retired') && !confirm(`${p.name} is in the list already. Add it again?`)) return;
    const beds=parseInt(String(p.bhk||'').match(/\d/)||[0], 10)||0;
    const r={ id:'tp-'+slug(p.id).slice(0,52)+'-'+Date.now().toString(36).slice(-4), name:p.name, plan:{ kind:p.kind, id:p.id }, image:null, traced:null,
      briefs:briefsFor(beds), practice:false, status:'check', note:'', order:rows.length+1, verified:null, checks:null };
    rows.push(r); if(await save(r)) toast(`${esc(p.name)} added, to check. Check it, then mark it verified once it matches its drawing.`, 7000);
    render();
  }
  // the plan on the canvas now: its library plan or template; a plan not in the library yet is confirmed into it first
  async function addHere(){
    if(typeof layer==='undefined' || !layer.find('.room').length){ toast('No plan on the canvas: open a home or a plan first.'); return; }
    let id=(window.SC_PLAN||{}).id || null, kind='library';
    if(id && /^template-/.test(id)) { id=id.replace(/^template-/, ''); kind='template'; }
    if(!id && window.SC_PLAN_ID && templates().some(t=>t.id===SC_PLAN_ID)){ id=SC_PLAN_ID; kind='template'; }
    if(!id && window.PlanLib && !(window.SCHomes && SCHomes.checking())){ await PlanLib.confirm(); id=(window.SC_PLAN||{}).id || null; }
    if(!id){ toast('This plan is not in the plans library: confirm it first (the plan bar), then add it.'); return; }
    const t=templates().find(x=>x.id===id), cur=(window.PlanLib && PlanLib.current()) || {};
    await add({ kind, id, name:kind==='template' ? ((t||{}).name||id) : (cur.name || (window.SC_HOME||{}).name || id), bhk:kind==='template' ? (t||{}).bhk : (cur.bhk||'') });
  }

  /* ---------------- checking ---------------- */
  async function checkMany(list){
    if(working) return;
    if(!confirm(`Check ${list.length===1 ? list[0].name : list.length+' test plans'}? Each brief is designed on the canvas in turn (nothing is saved); the home open now is saved and closed first.`)) return;
    let n=0;
    try{
      for(const r of list){ n++;
        const say=t=>{ working=`${list.length>1 ? `${n} of ${list.length}: ` : ''}${t}`; render(); };
        say(`${r.name}…`); await checkOne(r, { progress:say }); await save(r); }
    } finally { working=null; render(); bar(); }
    const bad=list.filter(r=>!(r.checks||{}).ok).length;
    toast(bad ? `Checked: ${bad} of ${list.length} fail; see what they found.` : `Checked: ${list.length===1 ? 'it passes' : 'all '+list.length+' pass'}. Mark each verified once it matches its drawing.`, 7000);
  }
  const checkAll=()=>checkMany(rows.filter(r=>r.status!=='retired'));
  let viewing=null;                                                              // the test plan open on the canvas, being checked
  async function openAndCheck(r, brief){
    close(); viewing=r;
    const k=brief || (r.briefs||[])[0];
    const x=await SCHomes.openCheck({ tp:r.id, name:r.name, plan:r.plan, brief:k, reveal:true });
    if(!x || !x.ok){ viewing=null; toast(`Could not open ${esc(r.name)}: ${esc((x && x.reason) || 'no plan')}.`); return; }
    viewing.brief=k; await settle(800);
    bar();
  }
  // the card while a test plan is checked, at the top of the right panel, never over the plan (PD, 21 Oct 2026): its brief,
  // its drawing (open it large), mark it, back to the list, close
  function bar(){
    css(); const side=document.querySelector('.ed-side'); let b=document.getElementById('scTPbar');
    const on=window.SCHomes && SCHomes.checking && SCHomes.checking() && viewing;
    if(!on){ if(b) b.remove(); return; }
    const made=!b; if(!b){ b=document.createElement('div'); b.id='scTPbar'; if(side) side.insertBefore(b, side.firstChild); else document.body.appendChild(b); }
    const r=viewing, A=admin(), st=(STATUS.find(s=>s[0]===r.status)||[])[1]||'';
    b.innerHTML=`<div class="h"><span class="k">Checking a test plan</span><span class="st">${esc(st)}</span></div><b>${esc(r.name)}</b>
      ${r.image ? `<div class="th" data-a="draw" title="Open the drawing large" style="background-image:url('${imgUrl(r.image)}')"></div>` : ''}
      <div class="row"><span>Brief</span><select data-a="brief">${(r.briefs||[]).map(k=>`<option value="${esc(k)}" ${k===r.brief ? 'selected' : ''}>${esc(briefName(k))}</option>`).join('')}</select></div>
      ${(()=>{ const c=window.SCCheck && SCCheck.last ? SCCheck.last() : null; return c ? `<div class="row"><span>${c.must||0} must-have${c.must===1?'':'s'} left, ${c.good||0} to look at</span><button data-a="check">Design check</button></div>` : ''; })()}
      ${A ? '<div class="row"><button class="ok" data-a="ok">Verified</button><button class="no" data-a="fix">Needs a fix</button><button data-a="edit" title="The plan alone, its drawing under it">Edit the plan</button></div>' : ''}
      <div class="row"><button data-a="list">Test plans</button><button data-a="done">Close the check</button></div>`;
    const q=s=>b.querySelector(s);
    q('[data-a="brief"]').onchange=e=>openAndCheck(r, e.target.value);
    if(q('[data-a="draw"]')) q('[data-a="draw"]').onclick=()=>drawing(r);
    if(q('[data-a="check"]')) q('[data-a="check"]').onclick=()=>{ if(window.SCCheck && SCCheck.open) SCCheck.open(); };
    if(A){ q('[data-a="ok"]').onclick=()=>setStatus(r, 'verified');
      q('[data-a="fix"]').onclick=async()=>{ const w=prompt(`What is wrong with ${r.name}?`, r.note||''); if(w===null) return; r.note=w; await setStatus(r, 'fix'); }; }
    q('[data-a="list"]').onclick=open;
    if(q('[data-a="edit"]')) q('[data-a="edit"]').onclick=()=>window.SCPlanEdit && SCPlanEdit.go(r);
    q('[data-a="done"]').onclick=()=>{ viewing=null; location.assign(location.pathname); };   // a clean start: nothing of the check stays
    if(made && side) side.scrollTo({ top:0, behavior:'smooth' });
  }
  // the drawing the plan came from, beside it (the trace too, where there is one)
  function drawing(r){
    css(); let d=document.getElementById('scTPdraw');
    if(d && d.dataset.id===r.id && d.dataset.v==='image'){ d.remove(); return; }
    if(!r.image){ toast('No drawing kept for this plan.'); return; }
    if(!d){ d=document.createElement('div'); d.id='scTPdraw'; document.body.appendChild(d); }
    const show=v=>{ d.dataset.id=r.id; d.dataset.v=v; d.innerHTML=`<div class="t"><span>${esc(r.name)}: ${v==='image' ? 'the drawing' : 'the plan reader\'s trace'}</span><span>${r.traced ? `<button data-v="${v==='image' ? 'traced' : 'image'}">${v==='image' ? 'Trace' : 'Drawing'}</button> ` : ''}<button data-a="x">Close</button></span></div><img alt="" src="${imgUrl(v==='image' ? r.image : r.traced)}">`;
      d.querySelector('[data-a="x"]').onclick=()=>d.remove(); const t=d.querySelector('[data-v]'); if(t) t.onclick=()=>show(t.dataset.v); };
    show('image');
  }

  window.SCTestPlans={ open, close, load, save, list:()=>rows, offered, admin, check:checkMany, openAndCheck };
  load().catch(()=>{});
  // the admin console's link (/admin): editor.html#testplans opens the list
  const fromLink=()=>{ if(location.hash!=='#testplans') return; history.replaceState(history.state, '', location.pathname+location.search); open(); };
  if(window.SC_DEPLOY && !SC_DEPLOY.me) document.addEventListener('sc:me', fromLink, { once:true }); else if(document.readyState==='loading') document.addEventListener('DOMContentLoaded', fromLink); else setTimeout(fromLink, 0);
  document.addEventListener('sc:home', ()=>setTimeout(bar, 0));
  setInterval(()=>{ if(viewing && document.getElementById('scTPbar')) bar(); }, 5000);
})();
