/* ===================== SpaceCraft Canvas — designs made ahead, so a plan never opens blank =====================
   PD, 21 Oct 2026: "We need a great idea to make designs ahead of time. If a brief is available, you make a design for
   that. If not, make a generic line. Let's say they have the opportunity to connect a brief at some point ... Then the
   design can be updated. They can manually update the design based on that."
   - Never blank: a home that opens on a final plan with no design (a temporary home the first time, a Homebook customer on
     their plan, a plan put in place, a traced plan made final) gets its first design at once: from its brief, or on the
     baseline when it has none (js/brain.js HL_BASELINE_BRIEF: the essentials for its bedrooms, an assumed budget).
   - Made ahead: engine/ahead.mjs designs the test plans and the temporary homes' plans ahead, for their sample briefs,
     their temporary homes and the baseline, into data/ahead/. One is laid as it was made (js/homes.js rebuildDesign, about
     half the time of designing it) only when it was made by these scripts on this rule set (stamp), on this plan as it
     stands, its rooms, openings and what it learned (planSig), and for this brief (briefSig), and every unit and piece in
     it is still in the catalogue and open to new designs; else the home is designed then and there. It keeps the prices
     it was made with, on a later release too (PD, 22 Oct 2026: "The customer should get the older price"; js/kept_prices.js),
     so a release alone doesn't make it stale: remaking them (engine/ahead.mjs) is done by hand.
   - Redesign from the brief: a first design laid on the baseline or a temporary home's starting budget keeps what it was
     laid from (SC_PROJECT.first, saved with the home); once the customer has a brief of their own, Redesign from the brief
     designs again from it, and the design before is kept as an option (js/options.js).
   - A design made on older rules (PD, 26 Oct 2026): a saved home opens with its saved design and keeps it, so a fix to the
     rules never reaches it on its own (the live TMP-OPEN-KITCHEN kept its dining set of 21 Oct beside the sofa). Each design
     notes the scripts that made it (SC_PROJECT.made: their stamp, when, saved with the home); a home whose design older
     scripts made says so as it opens and offers today's first design, the one there kept as an option, or to keep it.
   Loaded headless too: engine/ahead.mjs uses its signatures. What draws is inside functions. */
(function(){
  const fnv=s=>{ let h=0x811c9dc5; for(let i=0;i<s.length;i++){ h^=s.charCodeAt(i); h=Math.imul(h, 0x01000193)>>>0; } return h.toString(16).padStart(8,'0'); };
  const sorted=v=>Array.isArray(v) ? v.map(sorted) : (v && typeof v==='object') ? Object.keys(v).sort().reduce((o,k)=>{ if(v[k]!==undefined) o[k]=sorted(v[k]); return o; }, {}) : v;
  const toast=(h,ms)=>{ if(window.SCHomes && SCHomes.toast) SCHomes.toast(h,ms); };
  const esc=s=>String(s==null?'':s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const lakh=n=>'₹'+(Math.round((n||0)/1e4)/10).toString().replace(/\.0$/,'')+'L';

  /* ---------------- the signatures ---------------- */
  // the scripts the canvas runs, with their versions (both editors bump a script's ?v= with each change), and the
  // catalogue's rule set. Not its release: a design made ahead keeps the prices it was made with (PD, 22 Oct 2026). The
  // catalogue file's own version and the deploy switches are left out
  // scripts that only draw the screen or talk (the chat, the plan agent, the plan check panel, the 3D finish) never change what a
  // design holds, so a new version of one leaves the designs made ahead as they are (13 Dec 2026: each bump made them all stale)
  const SCRIPT=/^(js|data)\//, NOT=/^(data\/(hl_catalogue|ahead)|js\/(chat|plan_agent|planstage|real3d|wardrobe_props3d|agent_learnings)\.js)/;
  function stampOf(srcs){
    const C=typeof HL_CATALOGUE!=='undefined' ? HL_CATALOGUE : {};
    return fnv([(C.rules||{}).version||'', (srcs||[]).filter(x=>SCRIPT.test(x) && !NOT.test(x)).join('|')].join('#'));
  }
  // what in a design made ahead the catalogue no longer has, or has closed to new designs (a later release may)
  function gone(d){
    const mods=((d||{}).modules||[]).filter(m=>{ if(typeof MODULES==='undefined') return false;
      if(!MODULES[m.t] && window.HL_RESOLVE) try{ HL_RESOLVE(m.t); }catch(e){}
      const def=MODULES[m.t]; return !def || !!def.closed; }).map(m=>m.t);
    const skus=((d||{}).skus||[]).filter(s=>typeof SKUS!=='undefined' && (!SKUS[s.id] || !!SKUS[s.id].closed)).map(s=>s.id);
    return [...new Set(mods.concat(skus))];
  }
  const stamp=()=>stampOf([...document.querySelectorAll('script[src]')].map(x=>x.getAttribute('src')));
  // the plan as it stands: its rooms and openings, and what its library plan learned (a deployed library learns its own)
  function planSig(){
    const F=v=>Math.round((v||0)/FT*100)/100;
    const rooms=layer.find('.room').map(r=>[r.getAttr('roomLabel')||'', r.getAttr('rtype')||'', F(r.x()), F(r.y()), F(r.width()), F(r.height()),
      (r.openings||[]).map(o=>[o.getAttr('side'), o.getAttr('openType'), F(o.getAttr('off')), F(o.getAttr('wpx')), !!o.getAttr('slide')])]);
    const cur=window.PlanLib && PlanLib.current ? PlanLib.current() : null;
    return fnv(JSON.stringify(sorted({ rooms, learned:(cur && cur.learned) || null })));
  }
  // what of the customer a design follows (what the design scripts read of them): the brief's signals, persona, params and
  // text, and the lead's BHK and intent; not who they are or how they are shown
  function briefSig(c){
    if(!c) return null; const sf=c.salesforce||{};
    return fnv(JSON.stringify(sorted({ signals:c.signals||null, persona:c.persona||null, params:c.params||null, brief:c.brief||null, config:sf.config||null, intent:sf.intent||null })));
  }
  // the plan's id: a library plan's, or its template's
  function planId(){
    const id=(window.SC_PLAN||{}).id || null;
    if(id) return /^template-/.test(id) ? id.replace(/^template-/, '') : id;
    return window.SC_PLAN_ID || null;
  }
  // what the first design was laid from: the brief, a temporary home's starting budget, or the baseline
  const fromOf=c=>!c || !c.signals ? 'baseline' : (window.HL_ON_BASELINE && HL_ON_BASELINE(c)) ? 'baseline' : c.signals.derived==='temp' ? 'temp' : 'brief';

  /* ---------------- the designs made ahead ---------------- */
  let index=null; const files={};
  async function made(pid){
    if(!pid || window.SC_HEADLESS) return null;
    try{ if(!index){ const r=await fetch('data/ahead/index.json', { cache:'no-cache' }); index=r.ok ? await r.json() : { plans:{} }; } }catch(e){ index={ plans:{} }; }
    const f=(index.plans||{})[pid]; if(!f) return null;
    if(!(f in files)){ try{ const r=await fetch('data/ahead/'+f, { cache:'no-cache' }); files[f]=r.ok ? await r.json() : null; }catch(e){ files[f]=null; } }
    return files[f];
  }
  // the design made ahead for the home open now, if it holds: these scripts and rules, this plan, this brief
  async function find(){
    const d=await made(planId()); if(!d || d.stamp!==stamp()) return null;
    const c=typeof currentCustomer!=='undefined' ? currentCustomer : null, b=briefSig(c), p=planSig();
    const hit=(d.designs||[]).find(x=>x.briefSig===b && x.planSig===p) || null;
    return hit && !gone(hit.design).length ? hit : null;
  }

  /* ---------------- never blank ---------------- */
  let laying=false;
  const ready=()=>{
    if(typeof layer==='undefined' || !layer.find('.room').length || layer.find('.modular').length) return false;
    if(window.PLAN_STATE && PLAN_STATE.status && PLAN_STATE.status!=='final') return false;            // a plan still drawn or traced
    if(window.SCLock && SCLock.locked && SCLock.locked()) return false;
    const src=(window.SC_PROJECT||{}).source || '';
    return !/^(practice|check|planedit|playground|none)$/.test(src) && typeof currentCustomer!=='undefined' && !!currentCustomer;   // practice and checks design themselves; a plan edited on its own is never designed (js/plan_edit.js)
  };
  // o: { say } what to say first (the home just opened). Resolves { from, ahead } or null (nothing to lay)
  async function lay(o){
    o=o||{};
    if(laying || window.SC_HEADLESS || !ready()) return null;
    laying=true;
    try{
      // on Catalogue V3 a design made ahead is not laid (PD, 15 Dec 2026: "The system just ignored everything that I had
      // done"): they were made on V2, with V2's furniture and the looks' own kitchen colours; V3's first design is made then
      // and there, in the house kitchen scheme (js/kitchen_build.js), the bedrooms' wardrobe fronts (js/v3_bedrooms.js)
      const v3=window.SC_CATALOGUE_PICK==='v3';
      const c=currentCustomer, from=fromOf(c), hit=v3 ? null : await find();
      if(!ready()) return null;                                                                     // something else laid it meanwhile
      if(hit && window.SCHomes && SCHomes.rebuildDesign){ SCHomes.rebuildDesign({ design:hit.design, notes:hit.notes||[] }); }   // at the prices it was made with (js/kept_prices.js)
      else { if(typeof clearDesign==='function') clearDesign(); buildDesign(); }                      // the budget fit and the first fixes follow on their own
      window.SC_PROJECT.first={ from, briefSig:briefSig(c), ahead:!!hit, at:new Date().toISOString().slice(0,19) };
      window.SC_PROJECT.made={ stamp:stamp(), at:new Date().toISOString().slice(0,19) };            // one made ahead holds only for these scripts
      if(window.PlanLib && PlanLib.markBaseline) PlanLib.markBaseline();                            // the plan learns only the designer's edits from here
      const what=from==='brief' ? `from ${esc(String(c.name||'the customer').replace(/\s*\(.*$/,''))}'s brief` : from==='temp' ? `on the starting budget of ${lakh((c.signals||{}).budgetPeak)}` : `on the baseline, with no brief yet (the essentials, an assumed ${lakh((c.signals||{}).budgetPeak)})`;
      toast(`${o.say ? o.say+' ' : ''}Its first design is laid ${what}${hit ? ', made ahead' : ''}. Change anything; Design reveal plays it for the customer.`, 9000);
      if(window.SCHomes && SCHomes.changed) SCHomes.changed();
      offer();
      return { from, ahead:!!hit };
    } catch(e){ console.warn('[ahead] lay', e); return null; }
    finally { laying=false; }
  }

  /* ---------------- redesign from the brief ---------------- */
  // a first design laid on the baseline or a starting budget, and a brief of the customer's own since
  const due=()=>{ const f=(window.SC_PROJECT||{}).first, c=typeof currentCustomer!=='undefined' ? currentCustomer : null;
    return !!(f && f.from!=='brief' && c && fromOf(c)==='brief' && layer.find('.modular').length && !(window.SCLock && SCLock.locked && SCLock.locked())); };
  function offer(){
    if(window.SC_HEADLESS) return; let b=document.getElementById('scAheadOffer');
    if(!due()){ if(b) b.remove(); return; }
    if(!b){ b=document.createElement('div'); b.id='scAheadOffer'; document.body.appendChild(b);
      b.style.cssText='position:fixed;left:50%;bottom:22px;transform:translateX(-50%);z-index:65;background:#fff;border:1px solid #cfdcf0;border-radius:100px;box-shadow:var(--sh-md);padding:7px 8px 7px 16px;display:flex;gap:10px;align-items:center;font:12.5px var(--font);white-space:nowrap'; }
    const f=SC_PROJECT.first;
    b.innerHTML=`<span>This design was laid ${f.from==='temp' ? 'on a starting budget' : 'on the baseline'}; the customer has a brief now.</span><button data-a="go" style="font:700 12px var(--font);border:none;background:var(--royal);color:#fff;border-radius:100px;padding:6px 12px;cursor:pointer">Redesign from the brief</button><button data-a="x" title="Keep this design" style="font:700 12px var(--font);border:1px solid var(--line);background:#fff;border-radius:100px;padding:6px 10px;cursor:pointer">Keep this one</button>`;
    b.querySelector('[data-a="go"]').onclick=redesign;
    b.querySelector('[data-a="x"]').onclick=()=>{ SC_PROJECT.first=Object.assign({}, SC_PROJECT.first, { from:'brief', kept:true }); b.remove(); if(window.SCHomes && SCHomes.changed) SCHomes.changed(); };
  }
  // the design before is kept as an option; the new one is the brief's, as Design reveal would lay it (without the show)
  async function redesign(){
    const b=document.getElementById('scAheadOffer'); if(b) b.remove();
    const before=(window.SCOptions && SCOptions.list) ? SCOptions.list().length : 0;
    if(window.SCOptions && SCOptions.create) SCOptions.create({ name:`Option ${'ABCDEFGHIJ'[Math.max(1, before)]}: from the brief` });
    const c=currentCustomer;
    if(typeof clearDesign==='function') clearDesign(); buildDesign();
    SC_PROJECT.first={ from:'brief', briefSig:briefSig(c), ahead:false, at:new Date().toISOString().slice(0,19), redesigned:true };
    if(window.SCHomes && SCHomes.changed) SCHomes.changed();
    toast(`Designed again from ${esc(String(c.name||'the customer').replace(/\s*\(.*$/,''))}'s brief${window.SCOptions && SCOptions.list && SCOptions.list().length>before ? '; the design before is kept as the option before this one' : ''}.`, 8000);
  }

  /* ---------------- a design made on older rules ---------------- */
  // made by scripts other than these, never kept as it is for them, and not locked: a home saved before designs noted their
  // scripts (26 Oct 2026) counts as older too
  const older=()=>{
    if(typeof layer==='undefined' || !layer.find('.modular').length || (window.SCLock && SCLock.locked && SCLock.locked())) return false;
    const P=window.SC_PROJECT||{}; if(/^(practice|check|planedit|playground|none)$/.test(P.source||'')) return false;
    const m=P.made, now=stamp(); return !m || (m.stamp!==now && m.kept!==now); };
  const dayOf=at=>{ const d=new Date(/(Z|[+-]\d\d:?\d\d)$/.test(at||'') ? at : at+'Z'); return isNaN(d) ? null : d.toLocaleDateString('en-IN', { day:'numeric', month:'short' }); };   // kept in UTC
  function olderOffer(){
    if(window.SC_HEADLESS) return; let b=document.getElementById('scOlderOffer');
    if(!older()){ if(b) b.remove(); return; }
    if(!b){ b=document.createElement('div'); b.id='scOlderOffer'; document.body.appendChild(b); }
    b.style.cssText=`position:fixed;left:50%;bottom:${document.getElementById('scAheadOffer') ? 64 : 22}px;transform:translateX(-50%);z-index:65;background:#fff;border:1px solid #cfdcf0;border-radius:100px;box-shadow:var(--sh-md);padding:7px 8px 7px 16px;display:flex;gap:10px;align-items:center;font:12.5px var(--font);color:var(--ink,#1c1c1c);max-width:calc(100vw - 32px)`;
    const m=(SC_PROJECT||{}).made, when=m && dayOf(m.at);
    b.innerHTML=`<span>This design was made ${when ? 'on '+esc(when) : 'before 26 Oct'}; SpaceCraft's design rules have changed since.</span><button data-a="go" style="font:700 12px var(--font);border:none;background:var(--royal);color:#fff;border-radius:100px;padding:6px 12px;cursor:pointer;white-space:nowrap">Lay today's first design</button><button data-a="x" title="Keep this design as it is" style="font:700 12px var(--font);border:1px solid var(--line);background:#fff;border-radius:100px;padding:6px 10px;cursor:pointer;white-space:nowrap">Keep this one</button>`;
    b.querySelector('[data-a="go"]').onclick=relay;
    b.querySelector('[data-a="x"]').onclick=()=>{ SC_PROJECT.made=Object.assign({}, SC_PROJECT.made||{}, { kept:stamp() }); b.remove(); if(window.SCHomes && SCHomes.changed) SCHomes.changed(); };
  }
  // today's first design for this home's customer, as a fresh home lays it (one made ahead where it holds); the design
  // there is kept as the option before it
  async function relay(){
    const b=document.getElementById('scOlderOffer'); if(b) b.remove();
    const before=(window.SCOptions && SCOptions.list) ? SCOptions.list().length : 0;
    if(window.SCOptions && SCOptions.create) SCOptions.create({ name:`Option ${'ABCDEFGHIJ'[Math.max(1, before)]}: today's rules` });
    if(typeof clearDesign==='function') clearDesign();
    const kept=window.SCOptions && SCOptions.list && SCOptions.list().length>before ? '; the design before is kept as the option before this one' : '';
    const r=await lay({ say:`Laid again on today's rules${kept}.` });
    if(!r){ buildDesign(); SC_PROJECT.made={ stamp:stamp(), at:new Date().toISOString().slice(0,19) }; if(window.SCHomes && SCHomes.changed) SCHomes.changed(); toast(`Designed again on today's rules${kept}.`, 8000); }
  }

  window.SCAhead={ stamp, stampOf, gone, planSig, briefSig, planId, made, find, lay, offer, redesign, fromOf, older, olderOffer, relay };
  if(window.SC_HEADLESS) return;
  // every design laid notes the scripts that made it (Design reveal, Design to this budget, Redesign from the brief)
  if(typeof window.buildDesign==='function'){ const _b=window.buildDesign;
    window.buildDesign=function(){ const out=_b.apply(this, arguments); try{ if(window.SC_PROJECT) SC_PROJECT.made={ stamp:stamp(), at:new Date().toISOString().slice(0,19) }; }catch(e){} return out; }; }
  // a traced or drawn plan made final (js/planstage.js), with a customer and no design yet
  // and it waits (PD, 13 Dec 2026: "as soon as I finalised the plan, it just laid the furniture on top of it ... the system should
  // wait"): finalizing locks the plan only; the design starts when the person asks, from a bar that says so
  function nextStep(){ if(window.SCChat && SCChat.isOpen && SCChat.isOpen() && window.SCPlanAgent) return;   // the chat offers it (js/plan_agent.js); this bar is the manual way when the chat is closed

    let b=document.getElementById('scNextStep'); if(b) b.remove();
    if(!(window.PlanStage && PlanStage.status()==='final') || layer.find('.modular').length || layer.find('.sku').length) return;
    b=document.createElement('div'); b.id='scNextStep'; document.body.appendChild(b);
    b.style.cssText='position:fixed;left:50%;bottom:22px;transform:translateX(-50%);z-index:66;background:#fff;border:1px solid #cfdcf0;border-radius:100px;box-shadow:var(--sh-md);padding:7px 8px 7px 18px;display:flex;gap:10px;align-items:center;font:600 12.5px var(--font);color:#1b2230';
    b.innerHTML=`<span><b>Plan final.</b> Next, when you are ready: its first design.</span><button data-a="go" style="font:700 12.5px var(--font);border:none;background:#E71C24;color:#fff;border-radius:100px;padding:8px 16px;cursor:pointer">Design this home</button><button data-a="x" title="Not now" style="border:none;background:none;font-size:18px;color:#8a93a3;cursor:pointer;padding:0 6px">&times;</button>`;
    b.querySelector('[data-a="go"]').onclick=async()=>{ b.remove(); const r=await lay({ say:'' }); if(!r && typeof buildDesign==='function'){ clearDesign(); buildDesign(); if(window.SCHomes && SCHomes.changed) SCHomes.changed(); } };
    b.querySelector('[data-a="x"]').onclick=()=>b.remove();
  }
  window.SCAhead.nextStep=nextStep;
  document.addEventListener('sc:plan-final', ()=>setTimeout(nextStep, 300));
  document.addEventListener('sc:home', ()=>setTimeout(nextStep, 1500));                     // a final plan opened with nothing on it: the same next step
  document.addEventListener('sc:plan', e=>{ if(!(e.detail && e.detail.status==='final')){ const b=document.getElementById('scNextStep'); if(b) b.remove(); } });
  // the brief may come in while the home is open (the Brief, Homebook's meetings): the offer follows it
  document.addEventListener('sc:home', ()=>{ setTimeout(offer, 500); setTimeout(olderOffer, 900); });
  setInterval(offer, 4000);
})();
