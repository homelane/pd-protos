/* ===================== SpaceCraft Canvas — lock the quotation; BOM and cut list; to Homebook =====================
   When the quotation is ready, Lock quotation freezes it as a numbered version (v1, v2 …): the design, the quote
   and the BOM with its cut list (js/cutlist.js) are kept with the home (its record in Homes done). While a version
   is locked nothing in the design changes: units don't move, nothing is added, deleted, re-graded or re-finished,
   Design reveal, Fit to budget and Design chat wait. Unlock to change it; the next lock is the next version.
   From a locked version:
   - BOM and cut list: the materials (boards by sheet, laminate, edge band), the hardware, the bought-out items
     (appliances, counter tops) and every panel the factory cuts, unit by unit; printable, and CSV for the factory.
   - Send to Homebook: on the customer's Homebook home, design.version (the rooms and units), quote.version (the money),
     quote.used (this quote is the one) and bom.version (the BOM and the cut list), numbered after Homebook's own.
   Loaded after js/homes.js, js/cutlist.js and js/roster_link.js. */
(function(){
  const esc=s=>String(s==null?'':s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const inr=n=>(n==null||isNaN(n)) ? '' : '₹'+Math.round(n).toLocaleString('en-IN');
  const toast=(h,ms)=>{ if(window.SCHomes && SCHomes.toast) SCHomes.toast(h,ms); };
  const now=()=>{ const d=new Date(); return new Date(d-d.getTimezoneOffset()*60000).toISOString().slice(0,19); };   // local time
  const when=s=>String(s||'').replace('T',' ').slice(0,16);
  // the release a locked version's prices come from (js/kept_prices.js): its design's, else the catalogue it was locked on
  const relOf=L=>{ const p=((L||{}).design||{}).priced||{}; return p.release!=null ? p.release : ((L||{}).catalogue||{}).release!=null ? L.catalogue.release : null; };

  let locks=[], locked=false;
  const PROD=!!(window.SC_DEPLOY && window.SC_DEPLOY.homebook===false);             // the deployed build sends for production, not to Homebook
  const last=()=>locks[locks.length-1] || null;
  // the design on the canvas, as a lock compares it
  // what was locked, by content: a unit's id (its uid) is who it is, not what it is, and locks made before units had ids still hold
  // nor its prices (a saved design carries them since 22 Oct 2026, js/kept_prices.js)
  const sigOfDesign=d=>JSON.stringify([d.modules.map(({ uid, price, ...m })=>m), (d.skus||[]).map(({ price, ...s })=>s)]);
  const sigNow=()=>sigOfDesign(SCHomes.snapshot().design);
  // the same units in another order are the same design: a home opened again lays its units in another order than the
  // one they were locked in (a replaced unit goes last), and showed its locked quotation as unlocked (21 Oct 2026)
  const canon=sig=>{ try{ const [m, s]=JSON.parse(sig); return JSON.stringify([m.map(x=>JSON.stringify(x)).sort(), (s||[]).map(x=>JSON.stringify(x)).sort()]); }catch(e){ return String(sig); } };
  const sameDesign=(a, b)=>a===b || canon(a)===canon(b);

  /* ---------------- locked: nothing in the design changes ---------------- */
  function editable(on){ layer.find('.modular').forEach(g=>g.draggable(on)); layer.find('.sku').forEach(n=>n.draggable(on)); layer.batchDraw();
    const bi=document.getElementById('budgetInput'); if(bi){ bi.readOnly=!on; bi.title=on ? '' : 'The budget this quotation was locked at. Unlock it to change the budget.'; } }   // the budget sets the discount, so it is part of the locked quote
  // the locked quote is priced at the budget it was locked at, whatever the customer's budget says now
  function lockBudget(L){ if(L && L.quote && L.quote.budget && window.SCHomes && SCHomes.setBudget) SCHomes.setBudget(L.quote.budget); }
  function refuse(){ const L=last(); toast(`Quotation v${L ? L.version : ''} is locked: the design can't change. Unlock it to change the design (the next lock is v${(L ? L.version : 0)+1}).`, 6000); }
  const guard=name=>{ const f=window[name]; if(typeof f!=='function') return;
    window[name]=function(){ if(locked){ refuse(); return; } return f.apply(this, arguments); }; };
  ['designReveal','fitToBudget','resetPremium','deleteSelected','setModuleFinish','setModuleGrade','setModuleBrand','applyModuleLen','addModule','addSku',
   'setRoomDecor','setRoomPaint','setRoomWallpaper','toggleService','setService'].forEach(guard);
  if(window.PlanStage && PlanStage.edit){ const e=PlanStage.edit; PlanStage.edit=function(){ if(locked){ refuse(); return; } return e.apply(this, arguments); }; }
  // importing a floor plan replaces the plan, and the design and quotation versions with it: not while one is locked
  if(window.PlanTrace) ['open','openWith'].forEach(k=>{ const f=PlanTrace[k]; if(typeof f==='function') PlanTrace[k]=function(){ if(locked){ refuse(); return; } return f.apply(this, arguments); }; });
  if(window.SCChat && SCChat.open){ const o=SCChat.open; SCChat.open=function(){ if(locked){ refuse(); return; } return o.apply(this, arguments); }; }
  // another customer, another template, another home: that one's own locks (js/homes.js loads them)
  const _sel=window.selectCustomer;
  window.selectCustomer=function(id){ if(locked && CUSTOMERS[id]!==currentCustomer) clear(); return _sel.apply(this, arguments); };
  if(window.SCTemplates && SCTemplates.load){ const l=SCTemplates.load; SCTemplates.load=function(){ clear(); return l.apply(this, arguments); }; }

  function load(rec){ locks=JSON.parse(JSON.stringify((rec && rec.locks) || [])); const L=last(); locked=!!(L && !L.unlockedAt && sameDesign(L.sig, sigNow())); if(locked) lockBudget(L); paint(); editable(!locked); }
  function clear(){ locks=[]; if(locked){ locked=false; editable(true); } paint(); }
  const records=()=>locks;

  async function lockNow(){
    if(locked) return openBom();
    if(!layer.find('.modular').length) return toast('Nothing to lock yet: design the home first.');
    if(window.PLAN_STATE && PLAN_STATE.status!=='final') return toast('Finalize the plan before locking the quotation.');
    // a home on more than one floor: its price is the whole home's, but the BOM, cut list and Send are still made floor by
    // floor, so locking one would order only the floor on the canvas (js/floors.js; the next step)
    if(window.SCFloors && SCFloors.many()) return toast('A home on more than one floor can\'t be locked yet: its price covers every floor, but the BOM and Send still go floor by floor. Design it now; locking comes next.', 9000);
    // the factory can't make what the catalogue has discontinued (js/catalogue_sync.js), nor what it no longer knows
    const blk=(window.SCCatalogue && SCCatalogue.blocking) ? (SCCatalogue.blocking()||[]) : [], gone=window.SC_UNDRAWN ? SC_UNDRAWN.modules.length+SC_UNDRAWN.skus.length : 0;
    if(blk.length || gone){
      const names=[...new Set(blk.map(b=>`${b.count>1 ? b.count+' x ' : ''}${b.name || b.code || 'an item'}`))];
      const first=blk.flatMap(b=>b.nodes || (b.node ? [b.node] : [])).find(n=>n && n.getLayer && n.getLayer()); if(first) selectNode(first);
      return toast(`Replace ${names.length ? `the discontinued item${names.length>1?'s':''} first (${esc(names.join(', '))})` : 'the units first'}${gone ? `${names.length ? ', and ' : ': '}${gone} saved item${gone>1?'s':''} the catalogue no longer has` : ''}. A quotation can't be locked with units the factory no longer makes.${first ? ' The first is selected: Replace lists what can stand in for it.' : ''}`, 9000);
    }
    const q=quoteTotals(), snap=SCHomes.snapshot(), prev=last(), v=(prev ? prev.version : 0)+1, c=currentCustomer||{};
    const bom=SCBom.compute(snap);
    const op=window.SCOptions && SCOptions.active();
    const L={ version:v, at:now(), customer:c.name||null, home:(window.SC_HOME||{}).name||null, rosterId:rosterId(), option:op ? { id:op.id, name:op.name } : null,
      quote:{ list:q.listCore, payable:q.payable, discount:q.discountAmt, discountPct:q.disc, gst:q.gst, modules:q.modules, appliances:q.appliances,
        services:q.services, furniture:q.acceptedFurn, designFee:q.designFee, budget:q.budget },
      plan:snap.plan, design:snap.design, params:snap.params, catalogue:snap.catalogue||null, sig:sigOfDesign(snap.design),
      bom:bom.summary, roster:null };
    locks.push(L); locked=true; editable(false);
    if(window.SCChat && SCChat.close) try{ SCChat.close(); }catch(e){}
    paint();
    await SCHomes.save({ quiet:true });
    toast(`Quotation v${v} locked at ${inr(q.payable)}: its BOM and cut list are ready (${bom.summary.units} units, ${bom.summary.panels} panels, ${bom.summary.sheets} sheets).`, 7000);
    openBom(v);
  }
  function unlock(){
    const L=last(); if(!locked || !L) return;
    if(!confirm(`Unlock quotation v${L.version}? It stays on record as it was locked${L.roster ? ' (and in Homebook)' : ''}; the design can change again, and the next lock is v${L.version+1}.`)) return;
    L.unlockedAt=now(); locked=false; editable(true); paint(); SCHomes.save({ quiet:true });
    const m=document.getElementById('bomModal'); if(m) m.remove();
    toast(`Quotation v${L.version} unlocked: the design can change. Lock again for v${L.version+1}.`);
  }

  /* ---------------- the top bar ---------------- */
  let btn=null;
  function paint(){
    if(!btn){ const ctl=document.querySelector('.cust-ctl'); if(!ctl) return; btn=document.createElement('button'); btn.className='brief-btn'; btn.id='lockBtn';
      const homes=[...ctl.querySelectorAll('button')].find(b=>/^Homes$/.test(b.textContent)); if(homes) homes.after(btn); else ctl.append(btn);
      btn.onclick=()=>{ if(locked) openBom(); else lockNow(); }; }
    const L=last();
    btn.textContent = locked ? `🔒 v${L.version} · BOM` : 'Lock quote';
    btn.title = locked ? `Quotation v${L.version} locked ${when(L.at)}: its BOM and cut list, CSV, ${PROD ? 'Send for production' : 'Send to Homebook'}. Unlock it there to change the design.`
      : `Lock the quotation as v${(L ? L.version : 0)+1}: the design freezes and its BOM and cut list are made.${L ? ` (v${L.version} was locked ${when(L.at)}.)` : ''}`;
    btn.style.cssText = locked ? 'background:#284180;color:#fff;border-color:#284180' : '';
    const send=document.getElementById('sendRoster'); if(send){ send.textContent = locked ? (PROD ? `Send v${L.version} for production` : `Send v${L.version} to Homebook`) : (PROD ? 'Send for production' : 'Send to Homebook'); send.style.display = locked ? '' : 'none'; }   // only a locked quotation goes to Homebook, or for production
  }

  /* ---------------- Homebook ---------------- */
  function rosterId(){ const c=currentCustomer||{};
    return (window.SC_PROJECT && SC_PROJECT.rosterId) || c.rosterId || (c.roster && c.roster.id) || (window.ROSTER_IDS && ROSTER_IDS[c.__key || '']) || null; }
  // a practice home (js/practice.js) is never sent: Send says what it would do on a customer's home
  const practice=()=>!!(window.SC_PROJECT && /^(practice|check)$/.test(SC_PROJECT.source||''));   // a practice home, or a test plan being checked (js/test_plans.js)
  function practiceNo(){
    const h=`${SC_PROJECT.source==='check' ? 'A test plan being checked' : 'A practice home'} is never sent. On a customer's home this sends the locked version ${PROD ? 'for production, with its BOM, cut list, order list and plan (the Production page)' : 'to their Homebook home, with its BOM and cut list'}.`;
    const out=document.getElementById('rosterResult'); if(out) out.innerHTML=h; const s=document.getElementById('bomRoster'); if(s) s.innerHTML=h;
    toast(h, 8000); return { ok:false, practice:true, reason:h };
  }
  async function send(){
    if(practice()) return practiceNo();
    if(PROD) return sendForProduction();                                               // the deployed build: no Homebook there
    const out=document.getElementById('rosterResult'), say=h=>{ if(out) out.innerHTML=h; const s=document.getElementById('bomRoster'); if(s) s.innerHTML=h; };
    const L=last();
    if(!locked || !L){ say('Lock the quotation first: Homebook gets the locked version, with its BOM and cut list.'); toast('Lock the quotation first (Lock quote, top bar).'); return { ok:false }; }
    const id=rosterId(); if(!id){ say('This project is not a Homebook home: start it from its Homebook customer ID to send it.'); return { ok:false }; }
    say('Sending to Homebook…');
    try{
      const version=await RosterLink.nextVersion(id);
      // Homebook gets the money as it was locked: the rooms and the split by category priced at the lock's budget,
      // the totals the lock's own (so a budget typed since, or the customer's, never changes what is sent)
      lockBudget(L);
      const { rooms, totals:t }=RosterLink.fromCanvas(), Q=L.quote;
      const totals=Object.assign({}, t, { modules:Q.modules, appliances:Q.appliances, services:Q.services, furniture:Q.furniture, designFee:Q.designFee,
        list:Q.list, payable:Q.payable, discount:Q.discount, discountPct:Q.discountPct, gst:Q.gst, valueExGst:Math.round(Q.payable/1.18) });
      const c=currentCustomer||{}, sf=c.salesforce||{}, site=(c.roster||{}).site||{}, label=(L.option||{}).name || 'The design';
      const bom=SCBom.compute(SCHomes.snapshot());
      const events=RosterLink.eventsFor({ customerId:id, customerName:nameFor(id), property:{ name:sf.project||site.project||null, config:sf.config||site.config||null, city:sf.city||(c.roster||{}).city||'Bengaluru' },
        designer:c.designer, version, rooms, totals, overview:RosterLink.overview(), note:`${label}, final: locked quotation v${L.version} in SpaceCraft` });   // the overview at the lock's budget, as every Send
      events.push({ type:'quote.used', data:{ version, note:`Locked in SpaceCraft as v${L.version}` } });
      events.push({ type:'bom.version', data:Object.assign({ version:String(version), designVersion:version, source:'spacecraft', fileStatus:'accepted', lockedVersion:L.version }, SCBom.forRoster(bom)) });
      const r=await RosterLink.post(id, events), bad=r.find(x=>!x.ok);
      if(bad){ say(`Homebook refused it: ${esc(bad.reason||'unknown reason')}.`); return { ok:false }; }
      L.roster={ id, version, at:now() }; await SCHomes.save({ quiet:true });
      await fileDrawing(id, version, label, `${label}, final: the 2D plan of locked quotation v${L.version}`);
      await fileRenders(id, version, label);
      say(`Sent to Homebook (${esc(id)}): design, quote and BOM <b>v${version}</b>, the quote marked as the one, ${bom.summary.units} units, ${bom.summary.panels} panels, ${inr(totals.valueExGst)} ex GST.`);
      paint(); return { ok:true, version };
    }catch(e){ say(e instanceof TypeError ? 'Homebook is not running on this machine (OMS Alterego, oms-console/server: npm run sandbox).' : esc(e.message)); return { ok:false }; }
  }
  /* ---------------- the deployed build: send for production (deploy/src/production.mjs) ---------------- */
  // PD, 21 Oct 2026: "be able to also send that for production, procurement, and so on". With no Homebook there, a
  // locked version goes to the server's production queue: its BOM (procurement), cut list (factory) and order list
  // (buying), as the BOM window makes them, its 2D plan and the money as it was locked. The Production page lists what
  // was sent and where it stands; sending a version again replaces its files.
  const csvCell=v=>{ const t=String(v==null?'':v); return /[",\n]/.test(t) ? '"'+t.replace(/"/g,'""')+'"' : t; };
  function orderCsv(bom){ const rows=[['Section','Item','Code','Room','Qty','Unit','Note']];
    (bom.order||[]).forEach(o=>rows.push([o.section, o.item, o.code||'', o.room||'', o.qty, o.unit||'', o.note||'']));
    return rows.map(r=>r.map(csvCell).join(',')).join('\n'); }
  async function sendForProduction(){
    const out=document.getElementById('rosterResult'), say=h=>{ if(out) out.innerHTML=h; const s=document.getElementById('bomRoster'); if(s) s.innerHTML=h; };
    const L=last();
    if(!locked || !L){ say('Lock the quotation first: production gets the locked version, with its BOM and cut list.'); toast('Lock the quotation first (Lock quote, top bar).'); return { ok:false }; }
    say('Sending for production…');
    try{
      const bom=SCBom.compute({ plan:L.plan, design:L.design, params:L.params }), c=currentCustomer||{}, Q=L.quote||{};
      const body={ home:SCHomes.projectKey ? SCHomes.projectKey() : (window.SC_PROJECT||{}).key, homeName:L.home||'', customer:L.customer||c.name||'', version:L.version, lockedAt:L.at, option:(L.option||{}).name||'',
        quote:{ payable:Q.payable, list:Q.list, gst:Q.gst, discount:Q.discount, budget:Q.budget, release:relOf(L) },   // the release its prices come from
        summary:{ units:bom.summary.units, panels:bom.summary.panels, sheets:bom.summary.sheets, hardwareItems:bom.summary.hardwareItems, orderLines:bom.summary.orderLines, uncoded:(bom.uncoded||[]).length },
        files:{ 'bom.csv':'\ufeff'+SCBom.bomCsv(bom, L), 'cut-list.csv':'\ufeff'+SCBom.cutCsv(bom, L), 'order-list.csv':'\ufeff'+orderCsv(bom), 'plan.png':planPng()||'' } };
      const r=await fetch('/api/production', { method:'POST', headers:{ 'Content-Type':'application/json' }, body:JSON.stringify(body) }), j=await r.json().catch(()=>({}));
      if(!r.ok || !j.ok){ say(`Not sent: ${esc(j.reason || ('the server answered '+r.status))}`); return { ok:false }; }
      L.production={ id:j.send.id, at:j.send.sentAt, by:j.send.sentBy }; await SCHomes.save({ quiet:true });
      say(`${j.again ? 'Sent again' : 'Sent'} for production: v${L.version}, ${bom.summary.units} units, ${bom.summary.panels} panels, ${bom.summary.sheets} sheets, ${inr(Q.payable)}. <a href="/production" target="_blank" rel="noopener">See it on Production</a>`);
      toast(`Quotation v${L.version} ${j.again ? 'sent again' : 'sent'} for production: its BOM, cut list, order list and plan.`, 6000);
      paint(); return { ok:true, id:j.send.id };
    }catch(e){ say(esc(e.message||String(e))); return { ok:false }; }
  }
  // a Homebook test journey is known by its ID only (data/roster_ids.js): the sample customer's name stays in SpaceCraft
  const nameFor=id=>{ const c=currentCustomer||{}; return window.ROSTER_IDS && ROSTER_IDS[c.__key || '']===id ? id : (c.name || id); };
  // the 2D plan as a PNG on white: the version's drawing on the Homebook home, which Homebook and the customer app show
  // as the design's thumbnail
  function planPng(){
    if(typeof selectNode==='function') selectNode(null);
    const rooms=layer.find('.room'); if(!rooms.length || typeof stage==='undefined') return null;
    const bx=rooms.map(r=>r.getClientRect()), x0=Math.min(...bx.map(b=>b.x)), y0=Math.min(...bx.map(b=>b.y));
    const x1=Math.max(...bx.map(b=>b.x+b.width)), y1=Math.max(...bx.map(b=>b.y+b.height)), pad=24;
    const box={ x:x0-pad, y:y0-pad, width:x1-x0+2*pad, height:y1-y0+2*pad }, k=Math.min(3, 1800/Math.max(box.width, box.height));
    const src=stage.toCanvas(Object.assign({ pixelRatio:k }, box)), c=document.createElement('canvas'); c.width=src.width; c.height=src.height;
    const g=c.getContext('2d'); g.fillStyle='#fff'; g.fillRect(0, 0, c.width, c.height); g.drawImage(src, 0, 0);
    return c.toDataURL('image/png').split(',')[1];
  }
  async function fileDrawing(id, version, label, note){
    const data=planPng(); if(!data) return { ok:false, reason:'no plan to draw' };
    try{ const r=await fetch(`${RosterLink.url}/api/files`, { method:'POST', headers:{ 'Content-Type':'application/json' },
        body:JSON.stringify({ orderId:id, name:`${id} · Design v${version}, ${label} (plan).png`, kind:'drawing', mime:'image/png', data, source:'spacecraft', about:{ type:'design', version }, note }) });
      return r.ok ? await r.json() : { ok:false, reason:'Homebook '+r.status }; }catch(e){ return { ok:false, reason:e.message }; }
  }
  // the version in 3D, kind 'render': the whole home and each room as the quotation shows them (view3d.js
  // captureQuoteRenders), for the customer app's Design tab, which reads them by about.version and about.view
  async function fileRenders(id, version, label){
    const R=(typeof captureQuoteRenders==='function') ? captureQuoteRenders() : {};
    const views=[{ key:'hero', cap:'The whole home' }].concat(R.__rooms||[]).filter(v=>typeof R[v.key]==='string');
    let n=0;
    for(const v of views){
      try{ const r=await fetch(`${RosterLink.url}/api/files`, { method:'POST', headers:{ 'Content-Type':'application/json' },
          body:JSON.stringify({ orderId:id, name:`${id} · Design v${version}, ${label} (3D, ${v.cap}).jpg`, kind:'render', mime:'image/jpeg', data:R[v.key].split(',')[1],
            source:'spacecraft', about:{ type:'design', version, view:v.key, cap:v.cap }, note:`${label}: ${v.cap}, in 3D` }) });
        if(r.ok) n++; }catch(e){}
    }
    return n;
  }
  // a design not locked, for the customer to see (each option its own version): design.version and quote.version, and
  // its plan as a drawing. quote.used and the BOM go only with a locked version (send)
  async function sendDesign(){
    if(practice()) return { ok:false, practice:true, reason:'A practice home is never sent.' };
    if(window.SC_DEPLOY && window.SC_DEPLOY.homebook===false) return { ok:false, reason:'Homebook is not connected to this SpaceCraft.' };
    if(locked) return send();
    const id=rosterId(); if(!id) return { ok:false, reason:'This project is not a Homebook home: start it from its Homebook customer ID to send it.' };
    if(!layer.find('.modular').length) return { ok:false, reason:'Nothing designed to send yet: Design reveal first.' };
    try{
      const version=await RosterLink.nextVersion(id), op=window.SCOptions && SCOptions.active(), label=op ? op.name : 'The design';
      const { rooms, totals }=RosterLink.fromCanvas(), c=currentCustomer||{}, sf=c.salesforce||{}, site=(c.roster||{}).site||{};
      const events=RosterLink.eventsFor({ customerId:id, customerName:nameFor(id), property:{ name:sf.project||site.project||null, config:sf.config||site.config||null, city:sf.city||(c.roster||{}).city||'Bengaluru' },
        designer:c.designer, version, rooms, totals, overview:RosterLink.overview(), note:`${label} in SpaceCraft` });
      const r=await RosterLink.post(id, events), bad=r.find(x=>!x.ok);
      if(bad) return { ok:false, reason:bad.reason || 'Homebook refused it' };
      const f=await fileDrawing(id, version, label, `${label}: the 2D plan`);
      await fileRenders(id, version, label);
      toast(`${esc(label)} sent to Homebook as design and quote v${version}, ${inr(totals.payable)}${f.ok ? ', with its plan' : ''}.`, 6000);
      return { ok:true, version, option:op ? op.id : null, name:label, payable:totals.payable, drawing:!!f.ok };
    }catch(e){ return { ok:false, reason:e instanceof TypeError ? 'Homebook is not running on this machine (OMS Alterego, oms-console/server: npm run sandbox).' : e.message }; }
  }

  /* ---------------- the BOM and cut list ---------------- */
  const CSS=`
  #bomModal{ position:fixed; inset:0; z-index:99999; background:rgba(20,22,26,.6); display:flex; align-items:flex-start; justify-content:center; overflow:auto; }
  #bomModal .bm{ font-family:'Lato','Inter',Arial,sans-serif; background:#fff; width:100%; max-width:1100px; min-height:100%; box-shadow:0 12px 44px rgba(0,0,0,.35); color:#1c1e24; }
  #bomModal .bm-bar{ position:sticky; top:0; z-index:5; background:#fff; border-bottom:1px solid #eceef1; padding:12px 26px; display:flex; gap:8px; align-items:center; flex-wrap:wrap; }
  #bomModal .bm-t{ flex:1; min-width:220px; } #bomModal .bm-t b{ font-size:16px; color:#284180; display:block; } #bomModal .bm-t span{ font-size:12px; color:#646363; }
  #bomModal .bm-b{ border:none; border-radius:8px; padding:9px 13px; font:800 12px Lato,Arial; cursor:pointer; background:#eef3fb; color:#284180; }
  #bomModal .bm-b.pri{ background:#284180; color:#fff; } #bomModal .bm-b.red{ background:#E71C24; color:#fff; } #bomModal .bm-b.grey{ background:#f0f0f0; color:#33363d; }
  #bomModal .bm-tabs{ display:flex; gap:4px; padding:0 26px; border-bottom:1px solid #eceef1; }
  #bomModal .bm-tab{ border:none; background:none; padding:10px 14px; font:700 13px Lato,Arial; color:#646363; cursor:pointer; border-bottom:2px solid transparent; }
  #bomModal .bm-tab.on{ color:#284180; border-color:#284180; }
  #bomModal .bm-body{ padding:16px 26px 40px; }
  #bomModal .bm-kpis{ display:grid; grid-template-columns:repeat(6,1fr); gap:10px; margin-bottom:16px; }
  #bomModal .bm-k{ background:#FAF9F5; border-radius:10px; padding:10px 12px; } #bomModal .bm-k span{ display:block; font-size:10.5px; color:#646363; text-transform:uppercase; letter-spacing:.04em; } #bomModal .bm-k b{ font-size:17px; color:#284180; }
  #bomModal h3{ font-size:14px; color:#284180; margin:18px 0 8px; }
  #bomModal table{ width:100%; border-collapse:collapse; font-size:12px; }
  #bomModal th{ text-align:left; background:#EAF4FB; color:#284180; font-weight:800; padding:7px 8px; position:sticky; top:52px; }
  #bomModal td{ padding:6px 8px; border-bottom:1px solid #f0f1f4; vertical-align:top; } #bomModal td.n{ text-align:right; font-variant-numeric:tabular-nums; white-space:nowrap; }
  #bomModal tr.unit td{ background:#FAF9F5; font-weight:700; color:#1c1e24; border-top:1px solid #e3e6ec; }
  #bomModal .bm-note{ font-size:11.5px; color:#646363; line-height:1.5; margin-top:12px; }
  #bomModal .bm-roster{ font-size:12px; color:#284180; margin:0 26px; padding:6px 0; min-height:18px; }
  #bomModal select{ border:1px solid #d8dade; border-radius:8px; padding:7px 8px; font:700 12px Lato,Arial; color:#284180; }
  @media print{ body>*:not(#bomModal){ display:none!important } #bomModal{ position:static!important; background:#fff!important; overflow:visible!important } #bomModal .bm-bar button, #bomModal .bm-tabs, #bomModal select{ display:none!important } #bomModal .bm-pane{ display:block!important } #bomModal th{ position:static } }
  @media (max-width:760px){ #bomModal .bm-kpis{ grid-template-columns:repeat(2,1fr); } }`;
  let tab='summary';
  function openBom(version){
    const L=(version && locks.find(x=>x.version===version)) || last(); if(!L){ toast('Lock the quotation first: the BOM and cut list are made from a locked version.'); return; }
    const isCurrent=locked && L===last();
    const bom=SCBom.compute({ plan:L.plan, design:L.design, params:L.params });
    let m=document.getElementById('bomModal'); if(!m){ m=document.createElement('div'); m.id='bomModal'; document.body.appendChild(m); }
    const vSel=locks.length>1 ? `<select id="bmVer">${locks.map(x=>`<option value="${x.version}" ${x===L?'selected':''}>v${x.version}, ${when(x.at)}${x.unlockedAt?' (unlocked)':''}</option>`).join('')}</select>` : '';
    m.innerHTML=`<div class="bm"><style>${CSS}</style>
      <div class="bm-bar"><div class="bm-t"><b>BOM and cut list · quotation v${L.version}</b><span>${esc([L.home, L.customer, L.rosterId].filter(Boolean).join(' · '))} · locked ${esc(when(L.at))} at ${inr(L.quote.payable)}${relOf(L)!=null ? ` · prices: release ${relOf(L)}` : ''}${L.unlockedAt ? ` · unlocked ${esc(when(L.unlockedAt))}` : ''}${L.roster ? ` · in Homebook as v${L.roster.version}` : ''}${L.production ? ` · sent for production ${esc(when(L.production.at))}` : ''}</span></div>
        ${vSel}
        <button class="bm-b" data-a="cut">Cut list CSV</button><button class="bm-b" data-a="bom">BOM CSV</button><button class="bm-b" data-a="print">Print</button>
        ${isCurrent ? `<button class="bm-b red" data-a="send">${PROD ? (L.production ? 'Send for production again' : 'Send for production') : L.roster ? 'Send to Homebook again' : 'Send to Homebook'}</button><button class="bm-b" data-a="unlock">Unlock</button>` : ''}
        <button class="bm-b grey" data-a="close">Close</button></div>
      <div class="bm-roster" id="bomRoster"></div>
      <div class="bm-tabs">${(SCBom.TABS || [['summary','Summary'],['sheets','Sheets'],['cut','Cut list'],['hw','Hardware'],['bought','Bought out']]).map(([k,n])=>`<button class="bm-tab ${tab===k?'on':''}" data-tab="${k}">${n}</button>`).join('')}</div>
      <div class="bm-body">${SCBom.html(bom, tab)}</div></div>`;
    const file=k=>`${(L.home||'home').replace(/[^a-z0-9]+/gi,'-').toLowerCase()}-${(L.customer||'').replace(/[^a-z0-9]+/gi,'-').toLowerCase()}-v${L.version}-${k}.csv`.replace(/-+/g,'-');
    m.querySelector('[data-a="close"]').onclick=()=>m.remove();
    m.querySelector('[data-a="print"]').onclick=()=>{ const t=tab; tab='all'; openBom(L.version); setTimeout(()=>{ window.print(); tab=t; openBom(L.version); }, 80); };
    m.querySelector('[data-a="cut"]').onclick=()=>download(file('cut-list'), SCBom.cutCsv(bom, L));
    m.querySelector('[data-a="bom"]').onclick=()=>download(file('bom'), SCBom.bomCsv(bom, L));
    const s=m.querySelector('[data-a="send"]'); if(s) s.onclick=send;
    const u=m.querySelector('[data-a="unlock"]'); if(u) u.onclick=unlock;
    const vs=m.querySelector('#bmVer'); if(vs) vs.onchange=()=>openBom(+vs.value);
    m.querySelectorAll('[data-tab]').forEach(b=>b.onclick=()=>{ tab=b.dataset.tab; openBom(L.version); });
  }
  function download(name, text){
    const a=document.createElement('a'); a.href=URL.createObjectURL(new Blob(['﻿'+text], { type:'text/csv;charset=utf-8' })); a.download=name;
    document.body.appendChild(a); a.click(); setTimeout(()=>{ URL.revokeObjectURL(a.href); a.remove(); }, 500);
  }

  // the quotation: lock it from there too
  if(typeof window.openQuote==='function'){ const oq=window.openQuote; window.openQuote=function(){ const r=oq.apply(this, arguments);
    const bar=document.querySelector('#quoteModal .scq-controls > div:last-child'); if(bar){ const b=document.createElement('button'); const L=last();
      b.textContent = locked ? `🔒 v${L.version} locked · BOM and cut list` : 'Lock quotation';
      b.style.cssText='border:none;border-radius:8px;padding:9px 15px;font:800 12.5px Inter,Arial;cursor:pointer;background:'+(locked?'#284180':'#E71C24')+';color:#fff';
      b.onclick=()=>{ document.getElementById('quoteModal').remove(); if(locked) openBom(); else lockNow(); }; bar.prepend(b); }
    return r; }; }

  // a new home on the canvas starts with no locks (js/homes.js clears them, and loads a saved home's own)
  // run something that lays other designs on the canvas and puts this one back (comparing options), lock or no lock
  async function suspend(fn){ const was=locked; locked=false; try{ return await fn(); } finally { locked=was; editable(!locked); paint(); } }
  window.SCLock={ lock:lockNow, unlock, load, clear, records, locked:()=>locked, send, sendDesign, planPng, openBom, current:last, suspend };
  paint();
})();
