/* ============ Persona-driven auto-fit reveal — "the wow" ============
   Orchestration only: the plan is already plotted at init. This stages the placed 2D nodes in
   room order, with narration tied to the customer's brief (the brain, made visible), animates the
   number from list down to payable, then offers a step into 3D. No new geometry — pure choreography
   over selectCustomer / roomOf / quoteTotals. Loaded after editor.js + view3d.js.
   Exposes: designReveal(id), stopReveal(). */

let _rvBusy=false, _rvRun=0, _rvTweens=[], _rvTimers=[];
const _rvWait = ms => new Promise(r=>{ const t=setTimeout(r,ms); _rvTimers.push(t); });
function _rvKill(){ _rvTweens.forEach(t=>{try{t.destroy();}catch(e){}}); _rvTweens=[]; _rvTimers.forEach(clearTimeout); _rvTimers=[]; }

// nodes whose containing room is in `labels`, in that label order
function _rvNodes(sel, labels){ const all=layer.find(sel);
  return labels.flatMap(lb=> all.filter(n=>{ const r=roomOf(n); return r && r.getAttr('roomLabel')===lb; })); }
function _rvHide(nodes){ nodes.forEach(n=>{ if(n.getAttr('_rvOpa')==null) n.setAttr('_rvOpa', n.opacity()); n.opacity(0); }); }
function _rvFadeIn(nodes, stepMs, dur){ return new Promise(res=>{
  if(!nodes.length){ res(); return; } let done=0;
  nodes.forEach((n,i)=>{ const to=n.getAttr('_rvOpa'); const target=(to==null?1:to);
    const tw=new Konva.Tween({node:n, opacity:target, duration:dur, delay:i*stepMs/1000, easing:Konva.Easings.EaseOut,
      onFinish:()=>{ if(++done===nodes.length) res(); }});
    _rvTweens.push(tw); tw.play(); });
}); }

/* ---- overlay: persona card + narration strip + controls (sits over the stage) ---- */
function _rvOverlayRemove(){ const o=document.getElementById('rvOverlay'); if(o) o.remove(); }
function _rvOverlay(){ _rvOverlayRemove();
  const wrap=document.getElementById('stageWrap'); const o=document.createElement('div'); o.id='rvOverlay';
  o.style.cssText='position:absolute;inset:0;pointer-events:none;z-index:40;font-family:Lato,Arial,sans-serif';
  o.innerHTML=`
    <div id="rvCard" style="position:absolute;top:16px;left:16px;width:248px;background:rgba(255,255,255,.97);border:1px solid #e6e8ec;border-radius:12px;box-shadow:0 10px 34px rgba(0,0,0,.16);padding:14px 15px;opacity:0;transform:translateY(-10px);transition:opacity .45s,transform .45s"></div>
    <div id="rvNarr" style="position:absolute;left:50%;bottom:26px;transform:translateX(-50%);max-width:72%;background:rgba(27,29,34,.92);color:#fff;font-size:13.5px;line-height:1.55;padding:13px 22px;border-radius:15px;opacity:0;transition:opacity .35s;text-align:center;box-shadow:0 8px 30px rgba(0,0,0,.28)">…</div>
    <button id="rvSkip" style="position:absolute;top:16px;right:16px;pointer-events:auto;border:none;background:rgba(27,29,34,.82);color:#fff;border-radius:100px;padding:7px 15px;font:700 12px Lato;cursor:pointer">Skip &#9654;</button>`;
  wrap.appendChild(o);
  document.getElementById('rvSkip').onclick=()=>stopReveal();
  return o;
}
function _rvSay(html){ const n=document.getElementById('rvNarr'); if(!n) return;
  n.style.opacity='0'; const t=setTimeout(()=>{ n.innerHTML=html; n.style.opacity='1'; },150); _rvTimers.push(t); }
// The card is a CUSTOMER-FACING surface: it presents the DESIGNER (the human expert) and the
// customer's own words back to them. No persona-mix %, no grade jargon — the platform stays invisible.
function _rvCardFill(c,p){ const el=document.getElementById('rvCard'); if(!el) return;
  const chips=(c.signals.mustHaves||[]).slice(0,4).map(s=>`<span style="display:inline-block;background:#eef3fb;color:#284180;border-radius:6px;padding:2px 8px;font-size:10.5px;margin:3px 4px 0 0">${s}</span>`).join('');
  const fname=(FINISHES[p.finish]||{}).n||p.finish;
  const dz=c.designer||'Your designer', initial=dz.charAt(0).toUpperCase();
  el.innerHTML=`<div style="display:flex;align-items:center;gap:9px">
      <div style="width:34px;height:34px;border-radius:50%;background:#284180;color:#fff;display:grid;place-items:center;font:800 15px Lato">${initial}</div>
      <div><div style="font:800 13.5px Lato;color:#1b1d22;line-height:1.15">${dz}</div><div style="font-size:10.5px;color:#8a8f96">Your design expert · HomeLane</div></div>
    </div>
    <div style="height:1px;background:#eef0f2;margin:11px 0"></div>
    <div style="font:900 14.5px Lato;color:#284180">${c.name||'This home'}</div>
    <div style="font-size:10.5px;color:#8a8f96;margin-bottom:8px">${c.salesforce.config} · ${fname}</div>
    ${chips ? `<div style="font-size:10px;color:#a0a4aa;text-transform:uppercase;letter-spacing:.06em;margin-bottom:3px">What you told me</div>
    <div>${chips}</div>` : ''}`;   // nothing told yet (no brief): no empty heading
  el.style.opacity='1'; el.style.transform='translateY(0)';
}
// count the headline from list DOWN to payable (the discount, happening live)
function _rvNumber(q){ return new Promise(res=>{
  const within=q.payable<=q.budget;
  _rvSay(`Your home, designed around you<div id="rvNum" style="font:900 30px Lato;margin-top:6px;letter-spacing:.01em">&#8377;0</div><div style="font-size:11.5px;opacity:.82;margin-top:3px">${Math.round(q.disc*100)}% HomeLane saving &middot; ${within?'on budget':'within your range'} &middot; incl. GST${typeof priceVersion==='function' && priceVersion() ? ` &middot; price version: ${priceVersion()}` : ''}</div>`);
  const t=setTimeout(()=>{ const node=document.getElementById('rvNum'); if(!node){ res(); return; }
    const start=q.listCore, end=q.payable, t0=performance.now(), dur=1500;
    (function step(now){ const k=Math.min(1,(now-t0)/dur), e=1-Math.pow(1-k,3);
      node.textContent='₹'+Math.round(start+(end-start)*e).toLocaleString('en-IN');
      if(k<1) requestAnimationFrame(step); else res(); })(t0);
  },300); _rvTimers.push(t);
}); }
// Closing: keep the counted-down number, then hand off to the quotation IN THE DESIGNER'S VOICE.
// The primary step flows straight into the world-class quote (renders are captured on open), so to the
// customer it reads as the designer presenting their finished work — never "the tool generated this".
function _rvDone(id){ const skip=document.getElementById('rvSkip'); if(skip){ skip.innerHTML='Replay &#8635;'; skip.onclick=()=>designReveal(id); }
  const c=currentCustomer, dz=(c&&c.designer)||'Your designer';
  const n=document.getElementById('rvNarr'); if(!n) return;
  const cta=document.createElement('div'); cta.style.cssText='margin-top:12px';
  cta.innerHTML=`<div style="font-size:11.5px;opacity:.82;margin-bottom:9px">${dz} has your full quotation ready — let's walk through it together.</div>`;
  const wrap=document.createElement('div'); wrap.style.cssText='display:flex;gap:10px;justify-content:center;flex-wrap:wrap';
  const bq=document.createElement('button'); bq.innerHTML='See your quotation &#9654;';
  bq.style.cssText='pointer-events:auto;border:none;background:#e71c24;color:#fff;border-radius:100px;padding:9px 18px;font:800 12.5px Lato;cursor:pointer';
  bq.onclick=()=>{ _rvOverlayRemove(); _rvBusy=false; if(typeof openQuote==='function') openQuote(); };
  const b3=document.createElement('button'); b3.innerHTML='Walk through in 3D';
  b3.style.cssText='pointer-events:auto;border:1px solid rgba(255,255,255,.5);background:transparent;color:#fff;border-radius:100px;padding:9px 16px;font:700 12.5px Lato;cursor:pointer';
  b3.onclick=()=>{ _rvOverlayRemove(); _rvBusy=false; setView('3d'); };
  wrap.appendChild(bq); wrap.appendChild(b3); cta.appendChild(wrap); n.appendChild(cta);
}

// Skip = "stop the animation, show me the finished design." Build it instantly if the reveal
// hadn't placed it yet, then reveal everything at full opacity and refresh the panel.
function stopReveal(){ _rvRun++; _rvKill();
  if(!layer.find('.modular').length && Object.keys(SKUS).length && currentCustomer && typeof buildDesign==='function') buildDesign();
  layer.find('.modular').concat(layer.find('.sku')).concat(layer.find('.rug')).forEach(n=>{ const o=n.getAttr('_rvOpa'); n.opacity(o==null?1:o); n.visible(true); });
  layer.batchDraw(); if(typeof updateSummary==='function') updateSummary(); _rvOverlayRemove(); _rvBusy=false;
}

// Build the design FROM THE EMPTY SHELL, staged + narrated. The canvas starts blank; this is what
// places everything, tuned to the customer's brief.
async function designReveal(id){
  // a locked quotation is not designed over: the reveal starts from an empty home (02's locked v11 was, 15 Oct 2026)
  if(window.SCLock && SCLock.locked()){ const L=SCLock.current()||{}; if(window.SCHomes && SCHomes.toast) SCHomes.toast(`${L.version ? `Quotation v${L.version} is` : 'This quotation is'} locked. Unlock it first to design this home again.`); else alert('This quotation is locked. Unlock it first to design again.'); return; }
  id=id||(document.getElementById('custSelect')||{}).value||CUSTOMER_ORDER[0];
  const c0=CUSTOMERS[id];
  // no brief yet: designed on the baseline (js/brain.js), up to date with the plan's bedrooms and a budget the designer typed
  if(c0 && window.HL_BASELINE_BRIEF && (!c0.signals || !c0.persona || window.HL_ON_BASELINE(c0))){
    const bi=document.getElementById('budgetInput'), typed=bi ? parseInt(String(bi.value||'').replace(/\D/g,''), 10) || 0 : 0;
    HL_BASELINE_BRIEF(c0, { typed: (c0.signals && typed && typed!==c0.signals.budgetPeak) ? typed : 0 });
  }
  if(!c0 || !c0.signals || !c0.persona){   // earlier-stage lead: no brief yet, nothing to reveal
    if(typeof selectCustomer==='function') selectCustomer(id);
    const fr=document.getElementById('fitResult'); if(fr) fr.innerHTML=`<b>${(c0&&c0.name)||'This lead'}</b> hasn’t had a store visit yet — no brief to reveal. Book the visit, then the design reveal runs from the captured brief.`;
    return;
  }
  _rvKill(); const my=++_rvRun; _rvBusy=true;
  setView('2d');
  clearDesign();                            // strip back to the empty shell (walls/doors/windows)
  selectCustomer(id);                       // set the persona, params, budget
  const c=currentCustomer, p=currentParams, nar=c.narrate||{};
  _rvOverlay(); _rvCardFill(c,p);
  _rvSay(window.HL_ON_BASELINE && HL_ON_BASELINE(c)
    ? `A first design for <b>${String(c.name||'this customer').replace(/[&<>]/g, ch=>({ '&':'&amp;', '<':'&lt;', '>':'&gt;' })[ch])}</b>'s home: the essentials for a ${(window.HL_BEDROOMS && HL_BEDROOMS()) || 3} BHK. Tell us how you live, and we'll make it yours.`   // the card is the customer's: the baseline's notes stay in the brief
    : `${c.designer||'Your designer'} has designed <b>${String(c.name||'this customer').split(' ')[0].replace('&','and')}</b>'s home around everything you talked through. Let me show you.`);
  try{ if(window.SKUS_READY) await SKUS_READY; }catch(e){}   // catalogue ready for the loose props
  if(my!==_rvRun) return;
  buildDesign();                            // place the whole design at the persona's grade/finish
  const kMod=_rvNodes('.modular',['Kitchen']);
  const bMod=_rvNodes('.modular',['M. Bedroom','Dress','Bedroom 2','Bedroom 3']);
  const lMod=_rvNodes('.modular',['Living cum dining']);
  const loose=layer.find('.rug').concat(layer.find('.sku'));
  _rvHide(kMod.concat(bMod, lMod, loose)); layer.batchDraw(); zoomFit();
  await _rvWait(1500); if(my!==_rvRun) return;
  _rvSay(nar.kitchen||'Kitchen first — the anchor of the home.'); await _rvFadeIn(kMod,95,0.5); if(my!==_rvRun) return; await _rvWait(700); if(my!==_rvRun) return;
  _rvSay(nar.bedrooms||'Wardrobes and beds across the bedrooms.'); await _rvFadeIn(bMod,90,0.5); if(my!==_rvRun) return; await _rvWait(600); if(my!==_rvRun) return;
  _rvSay(nar.living||'The living–dining takes shape.'); await _rvFadeIn(lMod,95,0.5); if(my!==_rvRun) return; await _rvWait(600); if(my!==_rvRun) return;
  _rvSay(nar.loose||'Styling on top — optional, phase-able.'); await _rvFadeIn(loose,55,0.45); if(my!==_rvRun) return; await _rvWait(500); if(my!==_rvRun) return;
  updateSummary();
  await _rvNumber(quoteTotals()); if(my!==_rvRun) return;
  _rvDone(id); _rvBusy=false;
}
