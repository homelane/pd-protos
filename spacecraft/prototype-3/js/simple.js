/* ===================== SpaceCraft Canvas: simple mode, the home and a conversation =====================
   PD, 11 Dec 2026 (docs/32_anybody.html, section 3): "Anybody basically means a salesperson or a FOCO partner dealer on
   V3 ... It is super light, and the interface is just conversation, nothing else." And: "nothing can be built without
   showing its price."
   In simple mode (js/mode.js) the canvas shows the home (its plan or its 3D view) and this conversation, nothing else:
   the tools, the furniture library and the side panel are hidden. The same engine and the same quote run underneath.
     1. Whose home: the front door (js/front_door.js) is already a conversation; it opens the home.
     2. The budget and how they live first, as chips: the budget for the whole order, then what the family does at home
        and the look they like, said in what you see, never a material.
     3. The home designed to that budget (js/budget_fit.js designTo): "₹X all in, of your ₹Y".
     4. Changes by tapping a room (its layouts as pictures, each priced against now: js/room_layouts.js) or by asking in
        words (design chat, js/chat.js: every change measured on a copy first and shown with what it adds or saves; nothing
        is applied until Apply is pressed).
     5. Hold this price (js/lock.js) and the customer's quotation.
   The price of the whole order is always on show at the top, against the budget. A designer switch on the top bar brings
   back the whole canvas (and here, "Designer view"). Not in the headless engine. */
(function(){
  if(window.SC_HEADLESS || !window.SCMode) return;
  const esc=s=>String(s==null?'':s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const inr=n=>'₹'+Math.round(n||0).toLocaleString('en-IN');
  const lakh=n=>'₹'+(Math.round((n||0)/1e4)/10).toString().replace(/\.0$/,'')+'L';
  const signed=n=>Math.abs(n)<500 ? 'no change in price' : `${n>0 ? 'adds' : 'saves'} ${inr(Math.abs(n))}`;
  const rooms=()=>typeof layer!=='undefined' ? layer.find('.room') : [];
  const units=()=>typeof layer!=='undefined' ? layer.find('.modular') : [];
  const cust=()=>typeof currentCustomer!=='undefined' ? currentCustomer : null;
  const homeId=()=>(window.SC_HOME||{}).id || null;
  const pays=()=>{ try{ return quoteTotals().payable; }catch(e){ return 0; } };
  const budget=()=>window.SCBudgetFit ? SCBudgetFit.budget() : 0;
  const locked=()=>!!(window.SCLock && SCLock.locked && SCLock.locked());

  // how they live, in their words, as the brief's must-haves the planner reads (js/hl_reveal.js planFor, js/rules.js brief.covered)
  const LIVE=[['They cook every day', 'storage'], ['They host family often', 'host family'], ['Small children at home', 'toddler-safe'],
    ['Elders at home', 'elders'], ['Someone works from home', 'work from home'], ['A puja corner', 'pooja'], ['Lots of storage', 'storage']];
  // the look, by what you see (PD, 11 Dec 2026: "named by what you see ... It makes no sense to name it by the material"), as
  // the brief's style words (js/brain.js deriveParams); no white, no black by default
  // the looks are the five from PD's Pinterest boards (10-11 Dec 2026): js/kitchen_build.js builds and prices each one's
  // kitchen (fronts, counter, backsplash, glass, chimney, sink), js/style3d.js dresses the home in it in 3D
  const LOOK_IDS=['japandi-in', 'classic-in', 'modern-in', 'minimal-in', 'simple-in'];
  const lookOf=id=>window.SCKitchenBuild && SCKitchenBuild.look(id);
  const noteOf=id=>{ try{ return ((window.SCStyle3D && SCStyle3D.looks()[id])||{}).note || ''; }catch(e){ return ''; } };
  const GLASS={ fluted:'fluted glass', clear:'clear glass', tinted:'tinted glass', frosted:'frosted glass' }, GLASS_AT={ ends:'at the ends of the run', hood:'beside the chimney', row:'the whole wall row' };
  const BUDGETS=[8e5, 12e5, 18e5, 25e5, 35e5];

  const S={ home:undefined, log:[], step:null, live:new Set(), look:null, busy:false, said:new Set() };

  const CSS=`
  body.sc-simple .ed-tools, body.sc-simple .ed-lib, body.sc-simple .ed-side, body.sc-simple .cust-ctl, body.sc-simple .ed-top .tag,
  body.sc-simple #scChat, body.sc-simple #chatFab, body.sc-simple #scChatFab, body.sc-simple .ideas-panel, body.sc-simple #scIdeas{display:none !important}
  body.sc-simple .ed-main{display:grid !important;grid-template-columns:minmax(0,1fr) 400px !important}
  .scs{display:none}
  body.sc-simple .scs{display:flex;flex-direction:column;min-height:0;border-left:1px solid var(--line);background:var(--warm,#faf8f5)}
  .scs-top{padding:14px 16px 10px;border-bottom:1px solid var(--line-soft,#eee);background:#fff}
  .scs-home{font:800 13px var(--font);color:var(--grey);display:flex;justify-content:space-between;gap:8px;align-items:center}
  .scs-home button{border:1px solid var(--line);background:#fff;border-radius:100px;padding:4px 10px;font:700 11.5px var(--font);color:var(--royal);cursor:pointer}
  .scs-pay{margin-top:6px;font:900 22px var(--font);color:var(--royal)}
  .scs-pay small{font:600 12.5px var(--font);color:var(--grey);margin-left:6px}
  .scs-pay .over{color:#E71C24} .scs-pay .ok{color:#256c3a}
  .scs-log{flex:1;overflow:auto;padding:12px 16px;display:flex;flex-direction:column;gap:10px}
  .scs-sc{align-self:flex-start;max-width:94%;font:400 14.5px/1.5 var(--disp,var(--font));color:var(--ink)}
  .scs-sc small{display:block;font:600 12px var(--font);color:var(--grey);margin-top:3px}
  .scs-me{align-self:flex-end;max-width:85%;background:var(--royaltint,#e9eef8);color:var(--royal);border-radius:14px 14px 4px 14px;padding:7px 12px;font:700 12.5px var(--font)}
  .scs-card{align-self:stretch;background:#fff;border:1px solid var(--line);border-radius:14px;padding:10px 12px;display:flex;flex-direction:column;gap:6px}
  .scs-card .st{font-size:12.5px;color:var(--ink)} .scs-card .st.err{color:#9a5a12}
  .scs-card .pr{font:800 13px var(--font);color:var(--royal)}
  .scs-row{display:flex;gap:8px;flex-wrap:wrap}
  .scs-chips{display:flex;flex-wrap:wrap;gap:7px}
  .scs-looks{display:flex;flex-direction:column;gap:8px;align-self:stretch}
  .scs-look{text-align:left;border:1px solid #cfd8e8;background:#fff;border-radius:14px;padding:10px 12px;cursor:pointer;font:inherit;color:var(--ink)}
  .scs-look:hover,.scs-look.on{border-color:var(--royal)} .scs-look.on{background:var(--royaltint,#e9eef8)}
  .scs-look b{font:800 13.5px var(--font);display:block} .scs-look b em{font:700 11px var(--font);color:var(--royal);font-style:normal;margin-left:6px}
  .scs-look>small{display:block;color:var(--grey);font-size:11.5px;margin:1px 0 7px}
  .scs-sws{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:6px 8px;min-width:0}
  .scs-fin{display:flex;gap:7px;align-items:center;font-size:11.5px;line-height:1.2;min-width:0}
  .scs-fin i{flex:0 0 26px;height:26px;border-radius:6px;border:1px solid rgba(0,0,0,.12)}
  .scs-fin small{display:block;color:var(--grey);font-size:10.5px}
  .scs-chip{border:1px solid #cfd8e8;background:#fff;border-radius:100px;padding:7px 12px;font:700 12.5px var(--font);color:var(--ink);cursor:pointer}
  .scs-chip:hover{border-color:var(--royal);color:var(--royal)}
  .scs-chip.on{background:var(--royaltint,#e9eef8);border-color:var(--royal);color:var(--royal)}
  .scs-chip.pri{background:var(--royal);border-color:var(--royal);color:#fff}
  .scs-chip small{font-weight:600;color:var(--grey);margin-left:4px} .scs-chip.pri small{color:#dfe6f5}
  .scs-in{display:flex;gap:8px;padding:12px 16px 16px;border-top:1px solid var(--line-soft,#eee);background:#fff}
  .scs-in input{flex:1;font:14px var(--font);border:1px solid #cfd8e8;border-radius:12px;padding:10px 12px;outline:none}
  .scs-in input:focus{border-color:var(--royal)}
  .scs-in button{border:none;background:var(--royal);color:#fff;border-radius:12px;padding:0 16px;font:800 13px var(--font);cursor:pointer}
  .scs-sw{border:1px solid var(--line);background:#fff;border-radius:100px;padding:5px 12px;font:800 12px var(--font);color:var(--royal);cursor:pointer;margin-left:8px;white-space:nowrap}
  body.sc-simple .scs-sw{background:var(--royal);color:#fff;border-color:var(--royal)}`;

  /* ---------------- the conversation ---------------- */
  const say=(html, sub)=>{ S.log.push({ who:'sc', html, sub }); };
  const me=t=>{ S.log.push({ who:'me', html:esc(t) }); };
  const card=c=>{ S.log.push(Object.assign({ who:'card' }, c)); };

  // what comes next, from where the home is: no home, no budget or brief yet, or designed
  function next(){
    const id=homeId();
    if(id!==S.home){ S.home=id; S.log=[]; S.said=new Set(); S.live=new Set(); S.look=null; S.step=null; S.briefed=false; S.lastPays=null; }
    if(!rooms().length){ S.step='open'; if(!S.said.has('open')){ S.said.add('open'); say('Open the customer\'s home to begin: their ID, or a new home with its floor plan.'); } return; }
    if(units().length && (S.step==='live' || S.step==='look')){
      if(S.step==='look' && !S.said.has('look')){ S.said.add('look'); say('And the look they like?', 'Tap one; its kitchen is built and priced in it, and the home dressed in it.'); }
      return; }
    if(!units().length){
      if(!budget() || S.step==='budget'){ S.step='budget'; if(!S.said.has('budget')){ S.said.add('budget'); say('What is the budget for the whole home? Everything they will pay: the woodwork, appliances, decor and the design fee.', 'Tap one, or type it, as 15L.'); } return; }
      if(S.step!=='live' && S.step!=='look'){ S.step='live'; }
      if(S.step==='live' && !S.said.has('live')){ S.said.add('live'); say(`${lakh(budget())} for the whole home. How do they live?`, 'Tap all that fit, then Next.'); }
      if(S.step==='look' && !S.said.has('look')){ S.said.add('look'); say('And the look they like?', 'Tap one; its kitchen is built and priced in it, and the home dressed in it. You can change any room later.'); }
      return;
    }
    if(S.step!=='rebudget') S.step='designed';
    if(!S.said.has('designed')){ S.said.add('designed'); overview(); }
    // a change made anywhere (a layout picked, a look, an undo): the new price said, against what it was
    else { const p=pays(); if(S.lastPays!=null && Math.abs(p-S.lastPays)>=500) say(`Now <b>${inr(p)} all in</b> (${p>S.lastPays ? 'up' : 'down'} ${inr(Math.abs(p-S.lastPays))})${budget() ? `, of ${lakh(budget())}` : ''}.`); }
    S.lastPays=pays();
  }
  function overview(){
    const b=budget(), p=pays(), R=window.SCQuote ? SCQuote.rooms() : [];
    say(`The home is designed: <b>${inr(p)} all in</b>${b ? `, of their ${lakh(b)} budget` : ''}.`, R.length ? R.map(r=>`${esc(r.key)} ${lakh(r.total)}`).join(' · ') : '');
    say('Tap a room to see its other layouts and colours, each priced against now, or tell me what to change.');
  }

  /* ---------------- actions ---------------- */
  function setBudget(n){
    if(!(n>0)) return say('Type the budget for the whole home, as 15L or 1500000.');
    if(n<1000) n*=1e5;
    const bi=document.getElementById('budgetInput'); if(bi) bi.value=Math.round(n).toLocaleString('en-IN');
    const c=cust(); if(c) c.signals=Object.assign({}, c.signals||{}, { budgetPeak:Math.round(n), budgetFrom:'sales' });
    me(lakh(n));
    if(units().length){ S.step='designed'; redesign(n); return; }
    S.step='live'; next(); paint();
  }
  function brief(){
    const c=cust(); if(!c) return;
    const sg=c.signals=Object.assign({}, c.signals||{});
    const must=new Set(sg.mustHaves||[]); LIVE.filter(x=>S.live.has(x[0])).forEach(x=>must.add(x[1])); sg.mustHaves=[...must];
    const L=S.look && lookOf(S.look); if(L) sg.stylePrefs=[...new Set([...(sg.stylePrefs||[]), ...(L.words||[])])];
  }
  function design(){
    brief(); S.briefed=true;
    const b=budget(); if(!b){ S.step='budget'; return paint(); }
    S.busy=true; paint();
    setTimeout(()=>{ try{ SCBudgetFit.designTo(b, { replace:!units().length }); }catch(e){ say('The home could not be designed: '+esc(e.message)); }
      if(S.look) try{ wearLook(S.look, true); }catch(e){}
      S.busy=false; S.step=null; S.said.delete('designed'); S.lastPays=null; next(); paint(); }, 30);
  }
  function redesign(b){
    if(locked()) return say('This price is held. Unlock it from the top bar to change the home.'), paint();
    S.busy=true; paint();
    setTimeout(()=>{ try{ SCBudgetFit.designTo(b); S.lastPays=pays(); say(`Designed again to ${lakh(b)}: <b>${inr(pays())} all in</b>. The design before is kept as an option.`); }catch(e){ say(esc(e.message)); }
      S.busy=false; paint(); }, 30);
  }
  function openRoom(label){
    const r=rooms().find(x=>(x.getAttr('roomLabel')||'')===label); if(!r) return;
    me(label);
    if(window.SCLayouts && SCLayouts.kind(r)){ say(`${esc(label)}: its layouts and colours, each priced against the room now. Pick one to lay it.`); paint(); SCLayouts.open(r); return; }
    say(`${esc(label)} has no other layouts. Tell me what to change in it, as "add a shoe rack" or "a lighter wardrobe".`); paint();
  }
  async function ask(text){
    text=String(text||'').trim(); if(!text || S.busy) return;
    const n=/^(?:budget\s*)?₹?\s*(\d+(?:\.\d+)?)\s*(l|lakh|lakhs|lac)?$/i.exec(text.replace(/,/g,''));
    if(n && (S.step==='budget' || S.step==='rebudget' || /budget/i.test(text))) return setBudget(+n[1]*(n[2] ? 1e5 : 1));
    me(text);
    if(!units().length){ say('Let\'s design the home first: tap the budget and how they live above.'); return paint(); }
    if(locked()){ say('This price is held. Unlock it from the top bar to change the home.'); return paint(); }
    if(!window.SCChat || !window.SCClaude || !SCClaude.hasKey()){ say('I can\'t take changes in words here yet (Claude isn\'t connected). Tap a room to change its layout and colours.'); return paint(); }
    S.busy=true; paint();
    try{ await SCChat.send(text); }catch(e){}
    S.busy=false;
    const T=SCChat._state.turns, i=T.length-1, t=T[i];
    if(!t) { paint(); return; }
    if(t.state==='error') say(esc(t.error||'That did not work.'));
    else if(t.state==='pending') card({ kind:'edit', turn:i, reply:t.reply, steps:t.steps, d:(t.after||{}).payable-(t.before||{}).payable });
    else if(t.state==='choose') card({ kind:'choose', turn:i, reply:t.reply, options:t.options.list.filter(c=>!c.error) });
    else say(esc(t.reply || 'I could not make that change.'), (t.steps||[]).filter(s=>s.error).map(s=>esc(s.error)).join(' '));
    paint();
  }
  function apply(i){ SCChat._apply(i); const t=SCChat._state.turns[i]; S.lastPays=pays();
    if(t && t.state==='applied') say(`Done: <b>${inr(pays())} all in</b>${budget() ? ` of ${lakh(budget())}` : ''}.`, 'Undo it from the top bar\'s undo if they change their mind.');
    else say(esc((t && t.error) || 'It could not be applied.'));
    S.log.forEach(x=>{ if(x.turn===i) x.done=true; }); paint(); }
  function discard(i){ const t=SCChat._state.turns[i]; if(t && (t.state==='pending' || t.state==='choose')) t.state='discarded';
    S.log.forEach(x=>{ if(x.turn===i) x.done=true; }); say('Left as it was.'); paint(); }
  function choose(i, j){ SCChat._choose(j, i); S.lastPays=pays(); S.log.forEach(x=>{ if(x.turn===i) x.done=true; });
    say(`Done: <b>${inr(pays())} all in</b>.`); paint(); }
  async function hold(){
    me('Hold this price');
    if(!window.SCLock) return;
    if(locked()){ say('This price is already held.'); return paint(); }
    try{ await SCLock.lock(); }catch(e){}
    say(locked() ? `Held: <b>${inr(pays())} all in</b>. The quotation is ready to send; a change from now on needs the price unlocked.` : 'It can\'t be held yet: the message above says why.');
    paint();
  }

  /* ---------------- the panel ---------------- */
  let el=null;
  function mount(){
    if(!document.getElementById('scSimpleCss')){ const st=document.createElement('style'); st.id='scSimpleCss'; st.textContent=CSS; document.head.appendChild(st); }
    const top=document.querySelector('.ed-top .sp'); if(top && !document.getElementById('scModeSw')){
      const b=document.createElement('button'); b.id='scModeSw'; b.className='scs-sw';
      b.onclick=()=>SCMode.set(SCMode.simple() ? 'designer' : 'simple'); top.insertAdjacentElement('afterend', b); }
    const main=document.querySelector('.ed-main'); if(main && !document.getElementById('scSimple')){
      el=document.createElement('aside'); el.id='scSimple'; el.className='scs'; main.appendChild(el);
      el.addEventListener('click', onClick); el.addEventListener('keydown', e=>{ if(e.key==='Enter' && e.target.id==='scsIn'){ const v=e.target.value; e.target.value=''; ask(v); } }); }
    apply_mode();
  }
  function apply_mode(){
    const on=SCMode.simple(); document.body.classList.toggle('sc-simple', on);
    const b=document.getElementById('scModeSw'); if(b){ b.textContent=on ? 'Designer view' : 'Simple view'; b.title=on ? 'The whole canvas, for designers' : 'The home and a conversation, for sales and partners'; }
    if(on){ next(); paint(); }
    try{ if(typeof resizeStage==='function') resizeStage(); else window.dispatchEvent(new Event('resize')); }catch(e){}
  }
  // a look on the design: its kitchen built and priced, the home dressed in it in 3D (styling: cushions, rugs, art, lamps)
  function wearLook(id, quiet){
    const L=lookOf(id); if(!L) return null;
    const before=units().length ? pays() : 0;
    const did=window.SCKitchenBuild ? SCKitchenBuild.apply(id, { full:true, quiet:true }) : null;
    try{ if(window.SCStyle3D) SCStyle3D.set(id); }catch(e){}
    S.look=id; if(typeof updateSummary==='function') try{ updateSummary(); }catch(e){}
    const d=pays()-before;
    if(!quiet){
      if(!did) say(`${esc(L.name)} could not be laid on this kitchen${locked() ? ': the price is held' : ''}.`);
      else say(`The kitchen is built in <b>${esc(L.name)}</b>: ${signed(d)}, now <b>${inr(pays())} all in</b>.`,
        `${esc(swLine(L))}. The rest of the home is dressed in it in 3D (${esc(noteOf(id).toLowerCase())}); styling only, not in the price.${(did.unpriced||[]).length ? ' The catalogue does not sell '+esc(did.unpriced.map(u=>String(u).split(':')[0].replace(/ where a wall.*| at a run.*/,'')).join(', '))+', so they are left out.' : ''}`);
    }
    return did;
  }
  const finOf=k=>(typeof FINISHES!=='undefined' && FINISHES[k]) || {};
  const swLine=L=>`${finOf(L.base).n||'?'} base, ${finOf(L.wall).n||'?'} wall units, ${L.counter.name} counter`;
  function swatch(bg, img, label, sub){
    return `<div class="scs-fin"><i style="background:${esc(bg||'#ddd')}${img ? ` url('${esc(img)}') center/cover` : ''}"></i><span>${esc(label)}${sub ? `<small>${esc(sub)}</small>` : ''}</span></div>`; }
  function finSw(k, part){ const f=finOf(k); return swatch(f.col, f.tex, f.n || k, part); }
  function lookCards(after){
    return `<div class="scs-looks">${LOOK_IDS.map(id=>{ const L=lookOf(id); if(!L) return '';
      const g=L.glass||{}, cur=S.look===id;
      return `<button class="scs-look${cur ? ' on' : ''}" data-a="look" data-v="${id}"><b>${esc(L.name)}${cur ? ' <em>this home</em>' : ''}</b><small>${esc(noteOf(id))}</small>
        <div class="scs-sws">${finSw(L.base, 'base units')}${L.wall!==L.base ? finSw(L.wall, 'wall units') : ''}${L.tall!==L.base && L.tall!==L.wall ? finSw(L.tall, 'tall units') : ''}
        ${swatch(L.counter.hex, null, L.counter.name, 'counter')}${swatch('#e9e4da', null, L.splash, 'backsplash')}
        ${g.at && g.at!=='none' ? swatch('#cfd9d6', null, `${GLASS[g.kind]||g.kind} in a ${g.metal} frame`, GLASS_AT[g.at]||'') : ''}</div></button>`; }).join('')}</div>
      ${after ? '' : `<div class="scs-chips"><button class="scs-chip pri" data-a="design">Design the home</button></div>`}`;
  }
  // the 3D view at the look's own camera: once the scene is built (switching from the plan builds it), never before
  function shoot(fn){
    const built=()=>typeof v3_scene!=='undefined' && !!v3_scene;
    try{ if(!in3d()) setView('3d'); }catch(e){}
    let n=0; const t=setInterval(()=>{ n++;
      if(in3d() && built() && !designing()){ clearInterval(t); setTimeout(()=>{ try{ SCStyle3D[fn](); }catch(e){} paint(); }, 700); }
      else if(n>60) clearInterval(t); }, 250);
    setTimeout(paint, 60);
  }
  function in3d(){ const b=document.getElementById('v3d'); return !!(b && b.classList.contains('on')); }
  function chips(){
    if(S.busy) return '<div class="scs-sc"><small>Working…</small></div>';
    if(S.step==='open') return `<div class="scs-chips"><button class="scs-chip pri" data-a="start">Open a home</button></div>`;
    if(S.step==='budget' || S.step==='rebudget') return `<div class="scs-chips">${BUDGETS.map(b=>`<button class="scs-chip" data-a="budget" data-v="${b}">${lakh(b)}</button>`).join('')}</div>`;
    if(S.step==='live') return `<div class="scs-chips">${LIVE.map(([t])=>`<button class="scs-chip${S.live.has(t) ? ' on' : ''}" data-a="live" data-v="${esc(t)}">${esc(t)}</button>`).join('')}<button class="scs-chip pri" data-a="next">Next</button></div>`;
    if(S.step==='look') return lookCards(false);
    if(S.step==='relook') return lookCards(true)+`<div class="scs-chips"><button class="scs-chip" data-a="done">Keep it as it is</button></div>`;
    if(S.step==='designed'){
      if(!S.look) try{ const kb=window.SCKitchenBuild && SCKitchenBuild.current(); if(kb && kb.look) S.look=kb.look; }catch(e){}
      const R=window.SCQuote ? SCQuote.rooms() : [];
      return `<div class="scs-chips">${R.map(r=>`<button class="scs-chip" data-a="room" data-v="${esc(r.key)}">${esc(r.key)}<small>${lakh(r.total)}</small></button>`).join('')}</div>
        <div class="scs-chips" style="margin-top:6px">${S.briefed ? '' : '<button class="scs-chip" data-a="family">How they live</button>'}<button class="scs-chip" data-a="relook">The look${S.look && lookOf(S.look) ? `<small>${esc(lookOf(S.look).name)}</small>` : ''}</button><button class="scs-chip" data-a="view">${in3d() ? 'The plan' : 'See it in 3D'}</button>${S.look ? '<button class="scs-chip" data-a="kphoto">The kitchen</button><button class="scs-chip" data-a="lphoto">The living room</button>' : ''}<button class="scs-chip" data-a="rebudget">Change the budget</button><button class="scs-chip" data-a="quote">The quotation</button>${locked() ? '' : '<button class="scs-chip pri" data-a="hold">Hold this price</button>'}</div>`;
    }
    return '';
  }
  function cardHtml(c){
    if(c.kind==='edit') return `<div class="scs-card"><div class="st">${esc(c.reply||'')}</div>${(c.steps||[]).map(s=>`<div class="st${s.error ? ' err' : ''}">${esc(s.text||'')}${s.error ? ': '+esc(s.error) : ''}</div>`).join('')}
      <div class="pr">This ${signed(c.d||0)}: ${inr(pays()+(c.done ? 0 : (c.d||0)))} all in</div>${c.done ? '' : `<div class="scs-row"><button class="scs-chip pri" data-a="apply" data-v="${c.turn}">Apply</button><button class="scs-chip" data-a="discard" data-v="${c.turn}">Leave it</button></div>`}</div>`;
    if(c.kind==='choose') return `<div class="scs-card"><div class="st">${esc(c.reply||'')}</div>${c.done ? '' : `<div class="scs-chips">${c.options.map(o=>`<button class="scs-chip" data-a="choose" data-v="${c.turn}" data-j="${c.options.indexOf(o)}">${esc((o.entry||{}).name||o.text||'This one')}<small>${signed(o.dPay||0)}</small></button>`).join('')}<button class="scs-chip" data-a="discard" data-v="${c.turn}">None</button></div>`}</div>`;
    return '';
  }
  function paint(){
    if(!el || !SCMode.simple()) return;
    const c=cust(), b=budget(), p=units().length ? pays() : 0, over=b && p>b+(SCBudgetFit.allowance ? SCBudgetFit.allowance(b) : 0);
    const name=(c && (c.name || c.id)) || 'No home open';
    el.innerHTML=`<div class="scs-top"><div class="scs-home"><span>${esc(name)}${(window.SC_HOME||{}).id ? ` · ${esc(SC_HOME.id)}` : ''}</span><button data-a="start">Open another</button></div>
      <div class="scs-pay">${p ? inr(p) : '₹0'}<small>${p ? 'all in' : 'nothing designed yet'}${b ? `, budget ${lakh(b)} <span class="${over ? 'over' : 'ok'}">${over ? inr(p-b)+' over' : p ? 'within' : ''}</span>` : ''}${locked() ? ' · price held' : ''}</small></div></div>
      <div class="scs-log">${S.log.map(m=>m.who==='me' ? `<div class="scs-me">${m.html}</div>` : m.who==='card' ? cardHtml(m) : `<div class="scs-sc">${m.html}${m.sub ? `<small>${m.sub}</small>` : ''}</div>`).join('')}${chips()}</div>
      <div class="scs-in"><input id="scsIn" placeholder="${S.step==='budget' || S.step==='rebudget' ? 'The budget, as 15L' : 'Tell me what to change'}" autocomplete="off"><button data-a="send">Send</button></div>`;
    const lg=el.querySelector('.scs-log'); if(lg) lg.scrollTop=lg.scrollHeight;
  }
  function onClick(e){
    const b=e.target.closest('[data-a]'); if(!b) return; const a=b.dataset.a, v=b.dataset.v;
    if(a==='start'){ if(window.SCHomes) SCHomes.open('start'); }
    else if(a==='budget') setBudget(+v);
    else if(a==='live'){ S.live.has(v) ? S.live.delete(v) : S.live.add(v); paint(); }
    else if(a==='next'){ me(S.live.size ? [...S.live].join(', ') : 'Nothing special'); S.step='look'; next(); paint(); }
    else if(a==='look'){
      if(S.step==='relook'){ me(lookOf(v) ? lookOf(v).name : v); S.step='designed';
        if(locked()){ say('This price is held. Unlock it from the top bar to change the look.'); return paint(); }
        S.busy=true; paint(); setTimeout(()=>{ try{ wearLook(v); }catch(e){ say(esc(e.message)); } S.lastPays=pays(); S.busy=false; paint(); }, 30); }
      else { S.look=v; paint(); } }
    else if(a==='relook'){ me('The look'); S.step='relook'; say('The five looks. Each builds the kitchen in its fronts, counter, backsplash and glass, priced; the rest of the home is dressed in it in 3D.', 'Tap one to lay it on this home.'); paint(); }
    else if(a==='done'){ S.step='designed'; paint(); }
    else if(a==='kphoto' || a==='lphoto') shoot(a==='kphoto' ? 'photoKitchen' : 'photo');
    else if(a==='family'){ me('How they live'); S.step='live'; S.said.delete('live'); S.said.delete('look'); say('How do they live? The home is designed again to the same budget with it; this design is kept as an option.', 'Tap all that fit, then Next.'); S.said.add('live'); paint(); }
    else if(a==='design'){ me(S.look && lookOf(S.look) ? lookOf(S.look).name : 'Design it'); design(); }
    else if(a==='room') openRoom(v);
    else if(a==='view'){ try{ setView(in3d() ? '2d' : '3d'); }catch(err){} setTimeout(paint, 50); }
    else if(a==='rebudget'){ me('Change the budget'); S.step='rebudget'; say('The new budget for the whole home? The home is designed again to it; this design is kept as an option.'); paint(); }
    else if(a==='quote'){ me('The quotation'); try{ openQuote(); }catch(err){} }
    else if(a==='hold') hold();
    else if(a==='apply') apply(+v);
    else if(a==='discard') discard(+v);
    else if(a==='choose') choose(+v, +b.dataset.j);
    else if(a==='send'){ const i=el.querySelector('#scsIn'); const t=i ? i.value : ''; if(i) i.value=''; ask(t); }
  }

  // the price on show after every change, wherever it was made
  // (a design is laid in many steps, each calling updateSummary: the panel speaks once it has settled, never mid-design)
  const designing=()=>(typeof _rvBusy!=='undefined' && !!_rvBusy) || !!window.SC_COMPARING;
  let settle=null;
  const later=()=>{ clearTimeout(settle); settle=setTimeout(()=>{ if(designing() || S.busy) return later(); try{ next(); paint(); }catch(e){} }, 600); };
  const _upd=window.updateSummary;
  if(typeof _upd==='function') window.updateSummary=function(){ const r=_upd.apply(this, arguments); if(SCMode.simple()) later(); return r; };
  document.addEventListener('sc:mode', apply_mode);
  if(document.readyState==='loading') document.addEventListener('DOMContentLoaded', mount); else setTimeout(mount, 0);
  window.SCSimple={ paint, ask, state:S };
})();
