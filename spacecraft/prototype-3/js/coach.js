/* ===================== SpaceCraft v3: the stage coach in the design chat (PD, 14 Dec 2026) =====================
   PD: "bring the chat in as a proactive chat, which just tells the user what to do, what not to do ... since this is with
   an internal goal, the objective will be to get the customer closer to booking an order if the order is not booked. Once
   the order is booked, we should then focus on getting to design finalisation so that it can be pushed to production.
   Everything that's done here as a stage is towards that drive."
   PD's calls (14 Dec 2026): booked is Homebook's order stage, else a person presses Mark as booked; a pinned Next step card
   always, and a message in the chat only at key moments (a step done, a blocker, a new stage); the stage and the next step
   by these rules, Claude only when the person asks the chat why or what else.

   Four stages since 15 Dec 2026 (PD: "The chat is proactive, it knows the stage, and it is all dependent on the stage ...
   pre-OB, OB to measurement, measurement to masking, masking to R2P"), each one goal:
     1 Pre-OB                  plan, brief, first design, budget, design check, services offered, customer named,
                               quotation shown, booked
     2 OB to measurement       the walkthrough video sent to the customer, 2D drawings made, the site measured
     3 Measurement to masking  site changes settled, columns, beams and wall undulations marked, services finalised, every
                               room signed off, review findings cleared
     4 Masking to R2P          lock the quotation (BOM and cut list), send it for production
   Proactive: it speaks first when a home opens (where it stands and what to do), when a stage starts, when a step is done,
   and at a blocker; the card is pinned at the top of the chat always.
   Each step is read from what the canvas already knows; nothing here guesses. What the coach keeps of its own (booked
   when Homebook doesn't say, rooms signed off, a site with no columns) is on the home (SC_HOME.coach), saved with it. */
(function(){
  if(window.SC_HEADLESS || typeof document==='undefined') return;
  const $=s=>document.querySelector(s), esc=s=>String(s==null ? '' : s).replace(/[&<>"]/g, c=>({ '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;' })[c]);
  const inr=n=>'₹'+Math.round(Math.abs(n)).toLocaleString('en-IN');
  const cust=()=>(typeof currentCustomer!=='undefined' && currentCustomer) || null;
  // kept on the home (SC_HOME, saved with every home and put back when it opens; a sample customer isn't saved), never carried into a new home made from this one's plan
  const mem=()=>{ const H=window.SC_HOME || (window.SC_HOME={}); return H.coach || (H.coach={}); };
  // the customer's name or ID on the home that is open, never through Start (which opens another home)
  function nameHome(){
    const c=cust(); if(!c){ return; }
    let box=document.getElementById('scNameHome'); if(box) box.remove();
    const b=document.getElementById('custBtn'), r=b ? b.getBoundingClientRect() : { left:300, bottom:60 };
    box=document.createElement('div'); box.id='scNameHome';
    box.style.cssText=`position:fixed;left:${Math.round(r.left)}px;top:${Math.round(r.bottom+6)}px;z-index:90;background:#fff;border:1px solid #e3e6ec;border-radius:10px;box-shadow:0 12px 30px rgba(20,30,60,.2);padding:12px;width:280px;font:13px Lato,Arial`;
    box.innerHTML=`<div style="font-weight:800;color:#284180;margin-bottom:6px">This home's customer</div><input id="scNameIn" placeholder="Their name or customer ID (Ben-P-…)" style="width:100%;box-sizing:border-box;border:1px solid #cfd6e2;border-radius:7px;padding:7px 9px;font:13px Lato,Arial">
      <div style="display:flex;gap:6px;justify-content:flex-end;margin-top:8px"><button data-a="x" style="border:none;background:none;color:#646363;cursor:pointer;font:700 12px Lato,Arial">Cancel</button><button data-a="ok" style="border:none;background:#284180;color:#fff;border-radius:7px;padding:6px 12px;cursor:pointer;font:700 12px Lato,Arial">Save</button></div>`;
    document.body.appendChild(box);
    const inp=box.querySelector('#scNameIn'); inp.value=c.name && !/^No name/i.test(c.name) ? c.name : ''; inp.focus();
    const ok=()=>{ const v=inp.value.trim(); if(!v){ inp.focus(); return; } c.name=v; try{ if(typeof syncCustBtn==='function') syncCustBtn(c); }catch(e){} box.remove(); mem().named={ v, at:new Date().toISOString().slice(0,19) }; saveMem();   // in the coach's marks, so the home saves refresh();
      say(`This home is ${v}'s now.`); };
    box.addEventListener('click', e=>{ const a=e.target.dataset && e.target.dataset.a; if(a==='ok') ok(); else if(a==='x') box.remove(); });
    inp.addEventListener('keydown', e=>{ if(e.key==='Enter') ok(); else if(e.key==='Escape') box.remove(); });
  }
  const saveMem=()=>{ try{ window.SCHomes && SCHomes.changed && SCHomes.changed(); }catch(e){} };
  const click=sel=>{ const b=typeof sel==='string' ? $(sel) : sel; if(b){ b.click(); return true; } return false; };
  const btnText=t=>[...document.querySelectorAll('button')].find(b=>b.offsetParent && b.innerText.trim().replace(/\s+/g, ' ')===t);
  const rooms=()=>typeof layer!=='undefined' ? layer.find('.room').filter(r=>!/balcony|toilet|bath|utility|passage|wash/i.test(r.getAttr('roomLabel')||'')) : [];
  const roomNames=()=>[...new Set(rooms().map(r=>String(r.getAttr('roomLabel')||'').replace(/\s*\(\d+\)$/, '')).filter(Boolean))];

  // Homebook's order stage (js/homes.js STAGE_RANK): booked and on
  const HB_BOOKED=/^(booked|production|installing|handed_over)$/, HB_PROD=/^(production|installing|handed_over)$/;
  // the site's drawings (js/drawings_export.js): measured walls and changes waiting, read now and then, not on every change
  let site={ id:null, walls:0, review:0, at:0 };
  let pinned=false;   // the test hook's site stays until the page reloads
  async function readSite(){ if(pinned) return; const id=(window.SC_PROJECT||{}).key; if(!id){ site={ id:null, walls:0, review:0, at:Date.now() }; return; }
    try{ const r=await fetch('/api/drawings/'+encodeURIComponent(id)); if(!r.ok){ site={ id, walls:0, review:0, none:true, at:Date.now() }; return; }
      const j=await r.json(), s=j.site||{}; site={ id, walls:Object.keys(s.walls||{}).length, review:(s.log||[]).filter(e=>e.state==='review').length, at:Date.now() }; }
    catch(e){ site={ id, walls:0, review:0, at:Date.now() }; } }

  function read(){
    const c=cust()||{}, M=(window.SC_HOME||{}).coach||{}, ro=c.roster||{}, hb=String(ro.stage||'').toLowerCase();
    const mods=typeof layer!=='undefined' ? layer.find('.modular').length : 0;
    let over=0, q=null; try{ const F=window.SCBudgetFit; if(F && F.woodPays && F.woodBudget && F.woodBudget()>0) over=F.woodPays()-F.woodBudget()-(F.allowance ? F.allowance(F.woodBudget()) : 0); }catch(e){}
    try{ q=mods ? quoteTotals() : null; }catch(e){}
    let must=0; try{ const L=window.SCCheck && (SCCheck.last() || SCCheck.run()); must=(L && L.must) || 0; }catch(e){}
    let svc=0; rooms().forEach(r=>{ const a=Object.assign({}, r.getAttr('services')||{}, r.getAttr('optServices')||{}); if(Object.values(a).some(Boolean)) svc++; });
    const brief=c.brief||{}, briefN=Object.values(brief).filter(v=>Array.isArray(v) ? v.length : v).length;
    let budget=0; try{ budget=(window.SCBudgetFit && SCBudgetFit.budget()) || 0; }catch(e){}
    const L=window.SCLock, locks=L ? L.records() : [], last=locks[locks.length-1]||null;
    let findings=0; try{ const R=window.SCReviewAgent && SCReviewAgent.state(); findings=R && R.findings ? R.findings.filter(f=>!f.status || f.status==='open').length : 0; }catch(e){}
    const struct=rooms().reduce((n, r)=>n+((r.getAttr('structure')||[]).length), 0);
    const names=roomNames(), signed=M.signed||{};
    return { c, M, hb, mods, over, q, must, svc, briefN, budget, findings, struct, names, signed,
      plan:window.PlanStage ? PlanStage.status()==='final' : true,
      named:!!(c.name || c.rosterId || ro.id), linked:!!ro.id,
      booked:HB_BOOKED.test(hb) || !!M.booked,
      shown:!!M.quoteAt, locked:!!(L && L.locked()), lastLock:last,
      sent:!!(last && (last.production || last.roster)) || HB_PROD.test(hb),
      measured:site.walls>0 || !!M.measured, video:!!M.videoAt, svcFinal:!!M.servicesFinal, roomsN:rooms().length,
      site };
  }

  // the steps: done(x), what to do now, why it moves the goal, and the button that does it
  const STEPS=[
    { id:'plan', stage:1, t:'Finish the floor plan', why:'Every design, price and drawing is laid on it.', done:x=>x.plan,
      go:['Open the plan', ()=>window.PlanStage && PlanStage.open()] },
    { id:'brief', stage:1, t:'Take the brief: budget, family, must-haves', why:'The first design is laid from it and the budget is held to it.', done:x=>x.budget>0 && x.briefN>=2,
      go:['Open the brief', ()=>click(btnText('Brief'))] },
    { id:'design', stage:1, t:'Make the first design', why:'The customer books on a design they can see and walk through.', done:x=>x.mods>0,
      go:['Design reveal', ()=>click(btnText('✨ Design reveal') || btnText('Design reveal'))] },
    { id:'budget', stage:1, t:'Bring the design within budget', why:x=>`The woodwork is ${inr(x.over)} over what the budget allows. A quote over budget rarely books.`, done:x=>x.over<=0,
      go:['Fit to budget', ()=>click(btnText('Fit to budget'))] },
    { id:'check', stage:1, t:'Clear the design check', why:x=>`${x.must} must-fix ${x.must===1 ? 'item' : 'items'}: the customer should never see a design that breaks a rule.`, done:x=>x.must===0,
      go:['Open the design check', ()=>window.SCCheck && SCCheck.open()] },
    { id:'services', stage:1, t:'Offer the services', why:'False ceiling, paint, wallpaper and lighting, in the quote or as options: a whole home books more easily than its woodwork alone.', done:x=>x.svc>0,
      go:['Open Services', ()=>window.SCServices && SCServices.open('ceiling')] },
    { id:'named', stage:1, t:'Give the home its customer', why:'A quotation goes to a named customer: give this home their name or customer ID.', done:x=>x.named,
      go:['Name the customer', ()=>nameHome()] },   // on this home, in place (PD, 15 Dec 2026: Start "is going to start a new home. How does that make sense?")
    { id:'shown', stage:1, t:'Walk the customer through the quotation', why:'Room by room, with the services and the offer: this is the moment to ask for the booking.', done:x=>x.shown,
      go:['View customer quotation', ()=>typeof openQuote==='function' && openQuote()] },
    { id:'booked', stage:1, t:'Book the order', why:x=>x.linked ? 'Homebook records the booking; this moves on by itself when it does.' : 'When the customer has paid the booking amount, mark it here.', done:x=>x.booked,
      go:x=>x.linked ? null : ['Mark as booked', ()=>{ const M=mem(); M.booked={ at:new Date().toISOString().slice(0,19) }; saveMem(); refresh(); }] },   // the stage change says the rest
    { id:'video', stage:2, t:'Send the customer a walkthrough video', why:'Everything they chose, walked through room by room: it keeps them close while the site is measured.', done:x=>x.video,
      go:['Record the walkthrough', ()=>window.SCWalkVideo && SCWalkVideo.record()] },
    { id:'drawings', stage:2, t:'Make the 2D drawings for the site measure', why:'The PM measures every wall against them, so the design fits the walls as built.', done:x=>x.measured || !!x.M.drawingsAt,
      go:['2D drawings', ()=>{ const M=mem(); M.drawingsAt=new Date().toISOString().slice(0,19); saveMem(); return window.SCDrawings && SCDrawings.open(); }] },
    { id:'site', stage:2, t:'Bring in the site measurement', why:'The walls as built: lengths, columns, beams and undulations. The design is adjusted to them in the next stage.', done:x=>x.measured, wait:x=>!x.site.none && !!x.site.id && x.site.walls===0 && !x.M.measured, waitT:'the PM\'s site measure',
      go:['Open the drawings', ()=>window.SCDrawings && SCDrawings.open()],
      alt:['Measurement is in', ()=>{ const M=mem(); M.measured={ at:new Date().toISOString().slice(0,19) }; saveMem(); refresh(); }] },
    { id:'sitechanges', stage:3, t:'Settle what the site changed', why:x=>`${x.site.review} site ${x.site.review===1 ? 'change waits' : 'changes wait'} for you: the design follows the walls as measured.`, done:x=>!x.site.review,
      go:['Review the site changes', ()=>window.SCDrawings && SCDrawings.review()] },
    { id:'structure', stage:3, t:'Mark columns, beams and wall undulations', why:'The units adjust to them: a unit over a column or under a beam is a remake at installation.', done:x=>x.struct>0 || !!x.M.noStructure,
      go:['Select a room', ()=>{ const r=rooms().sort((a,b)=>b.width()*b.height()-a.width()*a.height())[0]; if(r && typeof selectNode==='function') selectNode(r); window.SCHomes && SCHomes.toast('Columns and beams are in the room\'s panel.'); }],
      alt:['None on this site', ()=>{ const M=mem(); M.noStructure={ at:new Date().toISOString().slice(0,19) }; saveMem(); refresh(); }] },
    { id:'svcfinal', stage:3, t:'Finalise the services', why:x=>`False ceiling, paint and lighting, room by room, as the customer chose them: ${x.svc} of ${x.roomsN} rooms have services.`, done:x=>x.svcFinal,
      go:['Open Services', ()=>window.SCServices && SCServices.open('ceiling')],
      alt:['Services are final', ()=>{ const M=mem(); M.servicesFinal={ at:new Date().toISOString().slice(0,19) }; saveMem(); refresh(); }] },
    { id:'signoff', stage:3, t:'Get every room signed off', why:x=>{ const left=x.names.filter(n=>!x.signed[n]); return `Finishes, handles and insides agreed with the customer, room by room. ${left.length} to go: ${left.join(', ')}.`; },
      done:x=>x.names.length>0 && x.names.every(n=>x.signed[n]), rooms:true },
    { id:'review', stage:3, t:'Clear the review findings', why:x=>`${x.findings} ${x.findings===1 ? 'finding is' : 'findings are'} open from the design review.`, done:x=>!x.findings,
      go:['Open the review', ()=>window.SCReviewAgent && SCReviewAgent.open()] },
    { id:'lock', stage:4, t:'Lock the final quotation', why:'Locking makes the BOM and cut list the factory works from.', done:x=>x.locked,
      go:['Lock quote', ()=>window.SCLock && SCLock.lock()] },
    { id:'send', stage:4, t:'Send it for production', why:'The locked version, its BOM and cut list go on.', done:x=>x.sent,
      go:()=>[(($('#sendRoster')||{}).textContent||'').trim() || 'Send for production', ()=>click('#sendRoster') || (window.SCLock && SCLock.send())] },
  ];
  const STAGE=[null, { n:'Pre-OB', goal:'the customer books the order' }, { n:'OB to measurement', goal:'the site measured, the customer kept close' },
    { n:'Measurement to masking', goal:'the design fitted to the site, every room agreed' }, { n:'Masking to R2P', goal:'ready to produce: the factory has it' }];
  const LAST=4, DONE=5;

  // what not to do, now
  function donts(x, st){ const out=[];
    if(x.locked) out.push(`Don't change the design: quotation v${(x.lastLock||{}).version||''} is locked. Unlock it from Lock quote, and the next lock is a new version.`);
    if(x.over>0) out.push('Don\'t discount the woodwork to close the gap: Fit to budget cuts by the rule and holds the margin.');
    if(x.over>0) out.push('Don\'t take out a kitchen essential (sink, hob, chimney, pull-out, cylinder) to fit the budget.');
    if(st===1 && x.must && x.mods) out.push('Don\'t show the quotation while the design check has must-fix items.');
    if(st>=2 && !x.locked) out.push('Don\'t change a signed-off room without the customer\'s yes.');
    if(st===LAST && (x.must || x.findings)) out.push('Don\'t send for production with must-fix items or open findings.');
    return out.slice(0, 2); }

  function where(){ const x=read(); let st=1;
    if(x.booked) st=2;
    for(let k=2;k<LAST;k++) if(st===k && STEPS.filter(s=>s.stage===k).every(s=>s.done(x))) st=k+1;
    if(x.sent) st=DONE;
    const steps=STEPS.filter(s=>s.stage===Math.min(st, LAST)), waiting=steps.filter(s=>!s.done(x) && s.wait && s.wait(x)),
      next=st===DONE ? null : (steps.find(s=>!s.done(x) && !waiting.includes(s)) || waiting[0]);   // a step waiting on someone else lets the next one go first
    return { x, st, steps, next, waiting, doneN:steps.filter(s=>s.done(x)).length }; }

  /* ---------------- the card, at the top of the chat ---------------- */
  const CSS=`#scCoach{ border-bottom:1px solid #eef0f4; padding:11px 14px 12px; background:#fbfcfe; font:13px Lato,Arial; }
  #scCoach .k{ display:flex; align-items:center; gap:8px; font-size:11px; color:#646363; text-transform:uppercase; letter-spacing:.05em; font-weight:700; }
  #scCoach .k .bar{ flex:1; height:4px; border-radius:4px; background:#e9edf3; overflow:hidden; } #scCoach .k .bar i{ display:block; height:100%; background:#284180; }
  #scCoach .nx{ margin-top:8px; font-weight:800; color:#284180; font-size:14px; } #scCoach .wy{ color:#646363; font-size:12px; margin-top:3px; line-height:1.4; }
  #scCoach .bt{ display:flex; gap:6px; flex-wrap:wrap; margin-top:8px; }
  #scCoach .bt button{ border:none; border-radius:6px; padding:7px 12px; font:700 12px Lato,Arial; cursor:pointer; background:#E71C24; color:#fff; }
  #scCoach .bt button.alt{ background:#fff; color:#284180; border:1px solid #cfd6e2; }
  #scCoach .rm{ display:flex; gap:5px; flex-wrap:wrap; margin-top:8px; } #scCoach .rm button{ border:1px solid #cfd6e2; background:#fff; color:#284180; border-radius:14px; padding:4px 9px; font:700 11.5px Lato,Arial; cursor:pointer; }
  #scCoach .rm button.on{ background:#EAF4FB; border-color:#8CC0E5; } #scCoach .rm button.on:before{ content:'✓ '; }
  #scCoach .dn{ margin-top:8px; font-size:11.5px; color:#646363; line-height:1.4; } #scCoach .dn div:before{ content:'✕ '; color:#E71C24; font-weight:800; }
  #scCoach details{ margin-top:7px; font-size:12px; } #scCoach summary{ cursor:pointer; color:#3777B6; font-weight:700; list-style:none; } #scCoach summary::-webkit-details-marker{ display:none; }
  #scCoach ol{ margin:6px 0 0; padding-left:18px; color:#646363; } #scCoach li.ok{ color:#284180; } #scCoach li.ok:after{ content:' ✓'; } #scCoach li.now{ color:#000; font-weight:700; }`;
  let open=false;
  function paint(){
    const dock=document.getElementById('scChatDock'), root=document.getElementById('scChat');
    if(!dock || !cust() || typeof layer==='undefined' || !layer.find('.room').length){ const c=document.getElementById('scCoach'); if(c) c.remove(); return; }
    // under the chat's header while the chat is open; else (a locked quotation) at the top of the dock, under its note
    let el=document.getElementById('scCoach'); if(!el){ el=document.createElement('div'); el.id='scCoach'; }
    const live=root && root.parentElement===dock && root.style.display!=='none', h=live && root.querySelector('.h'), w=document.getElementById('scChatWait');
    if(h){ if(h.nextElementSibling!==el) h.after(el); } else if(w){ if(w.nextElementSibling!==el) w.after(el); } else if(dock.firstElementChild!==el) dock.prepend(el);
    const W=where(), x=W.x, n=W.next, S=STAGE[Math.min(W.st, LAST)];
    if(W.st===DONE){ el.innerHTML=`<div class="k">In production</div><div class="nx">Sent for production</div><div class="wy">The locked version, its BOM and cut list have gone on. A change now is a new version.</div>`; return; }
    const why=n && (typeof n.why==='function' ? n.why(x) : n.why), go=n && (typeof n.go==='function' ? n.go(x) : n.go);
    const pct=Math.round(100*W.doneN/W.steps.length);
    el.innerHTML=`<div class="k"><span>Stage ${W.st} of ${LAST} · ${esc(S.n)}</span><span class="bar"><i style="width:${pct}%"></i></span><span>${W.doneN}/${W.steps.length}</span></div>
      <div class="nx">${n ? 'Next: '+esc(n.t) : 'Every step is done'}</div><div class="wy">${esc(n ? why : 'Goal: '+S.goal+'.')}</div>
      ${n && n.rooms ? `<div class="rm">${x.names.map(r=>`<button data-room="${esc(r)}" class="${x.signed[r] ? 'on' : ''}" title="${x.signed[r] ? 'Signed off '+esc(x.signed[r].at.slice(0,10))+': click to take it back' : 'The customer agreed this room: mark it signed off'}">${esc(r)}</button>`).join('')}</div>` : ''}
      ${go || (n && n.alt) ? `<div class="bt">${go ? `<button data-go>${esc(go[0])}</button>` : ''}${n.alt ? `<button class="alt" data-alt>${esc(n.alt[0])}</button>` : ''}</div>` : ''}
      ${W.waiting.filter(s=>s!==n).map(s=>`<div class="wy">Waiting on ${esc(s.waitT)}.</div>`).join('')}
      ${(()=>{ const d=donts(x, W.st); return d.length ? `<div class="dn">${d.map(t=>`<div>${esc(t)}</div>`).join('')}</div>` : ''; })()}
      <details${open ? ' open' : ''}><summary>All steps in this stage</summary><ol>${W.steps.map(s=>`<li class="${s.done(x) ? 'ok' : s===n ? 'now' : ''}">${esc(s.t)}</li>`).join('')}</ol></details>`;
    const b=el.querySelector('[data-go]'); if(b) b.onclick=()=>{ let r; try{ r=go[1](); }catch(e){ console.warn('[coach]', e); } Promise.resolve(r).finally(()=>setTimeout(refresh, 400)); };   // a lock finishes later
    const a=el.querySelector('[data-alt]'); if(a) a.onclick=()=>{ try{ n.alt[1](); }catch(e){ console.warn('[coach]', e); } };
    el.querySelectorAll('[data-room]').forEach(r=>r.onclick=()=>{ const M=mem(), s=M.signed||(M.signed={}), k=r.dataset.room; if(s[k]) delete s[k]; else s[k]={ at:new Date().toISOString().slice(0,19) }; saveMem(); refresh(); });
    el.querySelector('details').ontoggle=e=>{ open=e.target.open; };
  }

  /* ---------------- a message in the chat at the moments that matter ---------------- */
  let was=null, home=null, quietUntil=0, greet=null;
  // force: the chat opens itself to say it (a home opened, a new stage): proactive, PD 15 Dec 2026
  function say(text, force){ if(!window.SCChat) return; if(!SCChat.isOpen()){ if(!force) return; try{ SCChat.open(); }catch(e){ return; } }
    setTimeout(()=>{ try{ SCChat.post({ reply:text, coach:true }); }catch(e){} }, SCChat.isOpen() ? 0 : 300); }
  function moments(){
    const W=where(), x=W.x, key=(window.SC_PROJECT||{}).key || (cust()||{}).name || '';
    const now={ st:W.st, next:W.next && W.next.id, over:x.over>0, must:x.must };
    if(home!==key || !was){ home=key; was=now; greet=key; return; }
    if(Date.now()<quietUntil){ was=now; return; }
    // a home just opened and settled: the chat speaks first, where it stands and what to do (PD, 15 Dec 2026: proactive)
    if(greet===key){ greet=null; const S=STAGE[Math.min(W.st, LAST)];
      say(W.st===DONE ? 'This home has gone for production. A change now is a new version.'
        : `This home is at stage ${W.st} of ${LAST}, ${S.n}: the goal is ${S.goal}. ${W.doneN} of ${W.steps.length} steps done.${W.next ? ` Next, ${W.next.t.toLowerCase()}: ${String(typeof W.next.why==='function' ? W.next.why(x) : W.next.why)}` : ''}`, true); was=now; return; }
    if(now.st<was.st){ say(`Back to stage ${now.st}: ${STAGE[now.st].n.toLowerCase()}. ${W.next ? 'Next, '+W.next.t.toLowerCase()+'.' : ''}`); }
    else if(now.st!==was.st){ say(now.st===2 ? 'The order is booked: stage 2, OB to measurement. Send the customer a walkthrough video of everything they chose, make the 2D drawings, and bring in the site measurement.'
      : now.st===3 ? 'The measurement is in: stage 3, measurement to masking. Mark the columns, beams and wall undulations (the units adjust to them), finalise the services, and get every room signed off.'
      : now.st===4 ? 'Masking is done: stage 4, masking to R2P. Lock the quotation to make its BOM and cut list, then send it for production.'
      : now.st===DONE ? 'Sent for production: the home is ready to produce.' : 'Back to getting the order booked.', true); }
    else if(now.over && !was.over) say(`That took the woodwork ${inr(x.over)} over the budget. Fit to budget brings it back by the rule; or move a service to Options.`);
    else if(now.must>was.must && now.must) say(`That change broke a design rule: ${now.must} must-fix ${now.must===1 ? 'item' : 'items'} now. The design check has ${now.must===1 ? 'it' : 'them'}, with a fix.`);
    else if(was.next && now.next!==was.next && W.next){ const done=STEPS.find(s=>s.id===was.next); if(done && done.done(x)) say(`Done: ${done.t.toLowerCase()}. Next, ${W.next.t.toLowerCase()}.`); }
    was=now;
  }

  let t=0;
  function refresh(){ clearTimeout(t); t=setTimeout(()=>{ try{ paint(); moments(); }catch(e){ console.warn('[coach]', e); } }, 400); }
  // a quotation shown to the customer is a step: kept on the customer
  function hook(){
    if(typeof window.openQuote==='function' && !window.openQuote.__coach){ const o=window.openQuote; window.openQuote=function(){ const r=o.apply(this, arguments); try{ const M=mem(); if(!M.quoteAt){ M.quoteAt=new Date().toISOString().slice(0,19); saveMem(); refresh(); } }catch(e){} return r; }; window.openQuote.__coach=true; }
    if(typeof window.updateSummary==='function' && !window.updateSummary.__coach){ const u=window.updateSummary; window.updateSummary=function(){ const r=u.apply(this, arguments); refresh(); return r; }; window.updateSummary.__coach=true; }
    // a lock or a send finishes after the press: look again when it has
    if(window.SCLock) ['lock', 'send', 'unlock'].forEach(k=>{ const f=SCLock[k]; if(typeof f==='function' && !f.__coach){ SCLock[k]=function(){ const r=f.apply(this, arguments); Promise.resolve(r).finally(()=>setTimeout(refresh, 300)); return r; }; SCLock[k].__coach=true; } });
    { const lb=document.getElementById('lockBtn'); if(lb && !lb.__coach){ lb.__coach=true; new MutationObserver(refresh).observe(lb, { attributes:true, attributeFilter:['title'], childList:true, characterData:true, subtree:true }); } }   // the top bar's Lock quote
    if(window.SCChat && !SCChat.open.__coach){ const o=SCChat.open; SCChat.open=function(){ const r=o.apply(this, arguments); refresh(); return r; }; SCChat.open.__coach=true; }
  }
  document.addEventListener('sc:home', ()=>{ home=null; quietUntil=Date.now()+12000;   /* a home settles (3D, the check, prices) before the coach speaks */ setTimeout(()=>{ hook(); if(window.SCChat && SCChat.isOpen()){ SCChat.open(); const f=document.activeElement; if(f && f.closest && f.closest('#scChat')) f.blur(); }   /* the chat's own empty screen drawn again with the home's units */ readSite().then(refresh); }, 900); });
  setInterval(()=>{ readSite().then(refresh); }, 30000);
  const go=()=>setTimeout(()=>{ const st=document.createElement('style'); st.textContent=CSS; document.head.appendChild(st); hook(); readSite().then(refresh); }, 800);
  if(document.readyState==='loading') document.addEventListener('DOMContentLoaded', go); else go();
  window.SCCoach={ where, refresh, steps:STEPS, _site:v=>{ pinned=true; site=Object.assign({}, site, v); refresh(); } };   // _site: a test hook for the site's measures
})();
