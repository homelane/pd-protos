/* ===================== SpaceCraft — the design review agent, in the canvas =====================
   PD, 12 Dec 2026: "Build the review agent into v3" (asked: "can it go and sit on top of the spacecraft application itself
   and work as a proactive agent?"). The agent itself runs on SpaceCraft's agents server (agents/, 127.0.0.1:5294), which
   holds the Claude key, opens the saved design read-only in a browser of its own, runs the code checks, and has Claude
   look at each room's plan and 3D against the written rules and its own eye. This file is its face in v3:
     the chip beside the design check   Review · 3 must, Reviewing…, clear; a click opens the panel
     the panel                          the findings with the picture Claude saw, Show (rings the units on the plan) and
                                        Accept, Fixed, Dismiss by a named person; Review now; the agent's summary
     by itself                          once the design has settled (agents.js review.auto.settleSec with no change) and
                                        differs from what was last reviewed, it saves the home and asks for a review of the
                                        rooms changed since the last one; the server holds the limits (one per home every
                                        15 min, $10 a day of automatic reviews; Claude's picks, PD's to change)
   It never changes the design: it points and recommends, and a person acts. The rules are acknowledged or put down on the
   agents' own page (127.0.0.1:5294, Rules). On this Mac only: never in the deployed build, never headless, never in a
   browser driven by a script (the release gate's), never when the agents server is down (the chip doesn't show). */
(function(){
  if(typeof window==='undefined' || typeof document==='undefined' || window.SC_HEADLESS || window.SC_DEPLOY) return;
  if(!/^(localhost|127\.0\.0\.1)$/.test(location.hostname)) return;
  const A=window.SCAgents && SCAgents.get('review'); if(!A || !SCAgents.on('review')) return;
  const BASE=A.server || 'http://127.0.0.1:5294', AUTO=A.auto || { settleSec:120 };
  const esc=s=>String(s==null?'':s).replace(/[&<>"]/g, c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
  const md=t=>esc(t).replace(/\*\*(.+?)\*\*/g, '<b>$1</b>').replace(/^\s*[*-] /gm, '• ');
  const ls={ get:(k,d)=>{ try{ const v=localStorage.getItem('spacecraft.review.'+k); return v==null ? d : v; }catch(e){ return d; } }, set:(k,v)=>{ try{ localStorage.setItem('spacecraft.review.'+k, v); }catch(e){} } };
  const scripted=()=>!!(navigator.webdriver || window.__scReadOnly || /HeadlessChrome/.test(navigator.userAgent));   // a browser a script drives (the release gate's, the agent's own: headless) never asks
  const S={ base:null, up:false, home:null, info:null, es:null, live:[], changed:0, t:null, retry:null, note:'', showDone:false };

  /* ---------------- the home and what is on it ---------------- */
  const project=()=>{ try{ return typeof SC_PROJECT!=='undefined' ? SC_PROJECT : {}; }catch(e){ return {}; } };
  const homeId=()=>{ const P=project(); return P.tempId || P.rosterId || P.libraryId || null; };
  const hasLayer=()=>typeof layer!=='undefined' && layer && layer.find;
  function designSig(){   // what the design holds now, as one short string
    if(!hasLayer()) return '';
    const parts=layer.find('.modular').map(g=>[g.getAttr('modType'), Math.round(g.x()), Math.round(g.y()), g.rotation()|0, g.getAttr('wft')||'', g.getAttr('hft')||'', g.getAttr('finish')||'', g.getAttr('grade')||''].join(':'))
      .concat(layer.find('.sku').filter(n=>!n.getAttr('prop')).map(n=>[n.getAttr('skuId'), Math.round(n.x()), Math.round(n.y()), n.rotation()|0].join(':'))).sort().join('|');
    let h=0; for(let i=0;i<parts.length;i++) h=(h*31+parts.charCodeAt(i))|0; return (h>>>0).toString(36)+'-'+parts.length;
  }
  const units=()=>hasLayer() ? layer.find('.modular').length+layer.find('.sku').filter(n=>!n.getAttr('prop')).length : 0;

  /* ---------------- the server ---------------- */
  async function api(p, body){
    const r=await fetch(BASE+p, body ? { method:'POST', headers:{ 'Content-Type':'application/json' }, body:JSON.stringify(body) } : {});
    const j=await r.json().catch(()=>({})); if(!r.ok){ const e=new Error(j.error || ('HTTP '+r.status)); e.status=r.status; e.body=j; throw e; } return j;
  }
  async function refresh(){
    const id=homeId(); S.home=id;
    if(!id){ S.info=null; chip(); paint(); return; }
    try{ S.info=await api('/api/home?id='+encodeURIComponent(id)); S.up=true; }catch(e){ S.up=false; S.info=null; }
    chip(); paint();
    if(S.info && S.info.running && !S.es) follow(S.info.running.id);
  }
  function follow(runId){
    if(S.es) S.es.close(); S.live=[]; S.es=new EventSource(BASE+'/api/events?run='+encodeURIComponent(runId));
    S.es.onmessage=m=>{ let e; try{ e=JSON.parse(m.data); }catch(x){ return; }
      if(e.kind==='done'){ S.es.close(); S.es=null; refresh().then(()=>{ const n=open('must'); if(e.status==='done' && typeof toast==='function') toast(`Design review: ${n ? n+' must fix' : 'nothing that must be fixed'}${openAll()-n ? `, ${openAll()-n} more to look at` : ''}.`); }); return; }
      S.live.push(e); if(S.live.length>60) S.live.shift(); paintLive(); };
    S.es.onerror=()=>{ if(S.es){ S.es.close(); S.es=null; } setTimeout(refresh, 4000); };
  }
  async function ask(trigger){
    const id=homeId(); if(!id || !units()) { S.note='Nothing to review yet: place the design first.'; paint(); return; }
    // the agent reviews the saved home, so save it first (as autosave would)
    let saved=null; try{ saved=window.SCHomes && SCHomes.save ? await SCHomes.save({ quiet:true }) : null; }catch(e){}
    if(!saved || !saved.ok || saved.practice || saved.check){ S.note=saved && saved.practice ? 'A practice home is kept in this browser only, so the agent can\'t open it.' : saved && saved.check ? 'A test plan being checked is never saved, so it isn\'t reviewed.' : 'The home could not be saved, so it wasn\'t reviewed.'; paint(); return; }
    ls.set('sig.'+id, designSig());
    try{ const r=await api('/api/reviews', { home:id, trigger, by:ls.get('name','')||null }); S.note=''; await refresh(); follow(r.id); }
    catch(e){
      S.note=e.message;
      if(e.status===409 && trigger==='auto'){ clearTimeout(S.retry); S.retry=setTimeout(()=>settled(true), 5*60000); }   // another home's review is running: try again
      paint(); }
  }

  /* ---------------- by itself: after the design settles ---------------- */
  const autoOn=()=>ls.get('auto','on')!=='off';
  function changed(){ S.changed=Date.now(); clearTimeout(S.t); S.t=setTimeout(()=>settled(false), (AUTO.settleSec||120)*1000); }
  function settled(retry){
    if(!autoOn() || scripted() || !S.up || document.hidden) return;
    if(S.info && S.info.running) return;
    if(Date.now()-S.changed < (AUTO.settleSec||120)*1000-500 && !retry) return;
    const id=homeId(); if(!id || !units()) return;
    const sig=designSig(); if(sig===S.base || ls.get('sig.'+id,'')===sig) return;   // as it was opened (a person changed nothing), or reviewed as it is
    ask('auto');
  }
  const _sum=window.updateSummary;
  if(typeof _sum==='function') window.updateSummary=function(){ const r=_sum.apply(this, arguments); try{ chip(); if(homeId()!==S.home) refresh(); else changed(); }catch(e){} return r; };
  const opened=()=>{ clearTimeout(S.t); S.base=designSig(); refresh(); };   // a home opened: only what a person changes after this starts a review
  document.addEventListener('sc:home', ()=>setTimeout(opened, 800));

  /* ---------------- findings ---------------- */
  const SEV={ must:0, should:1, check:2 }, LAYER={ harness:'code', tool:'rule, by eye', free:'its own eye' };
  const live=()=>(S.info && S.info.findings || []).filter(f=>f.status==='open' || f.status==='accepted');
  const open=sev=>live().filter(f=>f.status==='open' && (!sev || f.severity===sev)).length, openAll=()=>open();
  function byScid(id){ return hasLayer() ? layer.find('.modular').concat(layer.find('.sku')).find(n=>n.getAttr('scid')===id) || null : null; }
  function show(ids){
    const ns=(ids||[]).map(byScid).filter(Boolean); if(!ns.length){ if(typeof toast==='function') toast('Those units are no longer on the plan.'); return; }
    if(typeof setView==='function' && document.getElementById('v3d') && document.getElementById('v3d').classList.contains('on')) setView('2d');
    if(typeof selectNode==='function') try{ selectNode(ns[0]); }catch(e){}
    if(typeof stage!=='undefined'){ const bs=ns.map(n=>n.getClientRect({ relativeTo:layer })), x0=Math.min(...bs.map(b=>b.x)), y0=Math.min(...bs.map(b=>b.y)), x1=Math.max(...bs.map(b=>b.x+b.width)), y1=Math.max(...bs.map(b=>b.y+b.height));
      const P=document.getElementById('scReview'), C=stage.container().getBoundingClientRect(), free=Math.max(200, (P ? P.getBoundingClientRect().left : C.right)-C.left-12), sc=Math.max(stage.scaleX(), Math.min(0.9, 0.5*free/Math.max(1, x1-x0)));
      stage.scale({ x:sc, y:sc }); stage.position({ x:free/2-(x0+x1)/2*sc, y:Math.min(stage.height(), C.height)/2-(y0+y1)/2*sc });
      if(typeof drawGrid==='function') drawGrid(); if(typeof updateZoomLabel==='function') updateZoomLabel(); }
    layer.find('.rv-ring').forEach(r=>r.destroy());
    if(typeof Konva!=='undefined') ns.forEach(n=>{ const b=n.getClientRect({ relativeTo:layer }), pad=6;
      const ring=new Konva.Rect({ x:b.x-pad, y:b.y-pad, width:b.width+2*pad, height:b.height+2*pad, stroke:'#E71C24', strokeWidth:3, dash:[8,5], cornerRadius:6, listening:false, name:'rv-ring' });
      layer.add(ring); ring.moveToTop(); setTimeout(()=>{ if(ring.getLayer()){ ring.destroy(); layer.batchDraw(); } }, 6000); });
    layer.batchDraw();
  }
  async function decide(id, status, why){
    const by=(document.getElementById('rvName')||{}).value || ls.get('name','');
    if(!String(by).trim()){ S.note='Type your name at the bottom first: a finding is accepted, fixed or dismissed by a named person.'; paint(); const n=document.getElementById('rvName'); if(n) n.focus(); return; }
    ls.set('name', by.trim());
    try{ await api('/api/findings/'+id, { status, by:by.trim(), why:why||'' }); S.note=''; }catch(e){ S.note=e.message; }
    refresh();
  }

  /* ---------------- the chip ---------------- */
  const CSS=`
  #scReviewChip{border:1px solid var(--line);background:#fff;border-radius:100px;padding:5px 12px 5px 10px;font:700 12px var(--font);color:var(--grey);display:inline-flex;align-items:center;gap:7px;cursor:pointer;white-space:nowrap;margin-left:6px}
  #scReviewChip::before{content:'';width:8px;height:8px;border-radius:50%;background:#c3c8d2}
  #scReviewChip.ok{color:var(--royal)} #scReviewChip.ok::before{background:#3777B6}
  #scReviewChip.warn{color:#9a5a12;border-color:#f3d2a6;background:#fff8ee} #scReviewChip.warn::before{background:#F18E48}
  #scReviewChip.bad{color:var(--crimson);border-color:#f5c2c4;background:#fff5f5} #scReviewChip.bad::before{background:var(--crimson)}
  #scReviewChip.run::before{background:#3777B6;animation:rvPulse 1.1s ease-in-out infinite}
  @keyframes rvPulse{50%{opacity:.25}}
  #scReview{position:fixed;top:64px;right:16px;width:460px;max-width:calc(100vw - 32px);max-height:80vh;overflow:auto;z-index:72;background:#fff;border:1px solid var(--line);border-radius:14px;box-shadow:0 18px 40px -18px rgba(20,30,60,.45);font:13px var(--font);color:#1d2433}
  #scReview .rv-h{display:flex;align-items:center;gap:8px;padding:12px 14px;border-bottom:1px solid var(--line-soft);position:sticky;top:0;background:#fff;z-index:1}
  #scReview .rv-h b{font-size:14px;flex:1}
  #scReview button{border:1px solid var(--line);background:#fff;border-radius:8px;padding:4px 10px;font:700 12px var(--font);color:var(--royal);cursor:pointer}
  #scReview button.pri{background:var(--royal);border-color:var(--royal);color:#fff}
  #scReview button:disabled{opacity:.5;cursor:default}
  #scReview .rv-x{border:none;font-size:18px;line-height:1;color:var(--grey);padding:0 4px}
  #scReview .rv-sub{margin:10px 14px 0;color:var(--grey);font-size:12px;line-height:1.45}
  #scReview .rv-sub label{display:inline-flex;gap:5px;align-items:center;margin-top:6px;color:#1d2433;font-weight:700;cursor:pointer}
  #scReview .rv-note{margin:10px 14px;padding:8px 10px;border-radius:9px;background:#fff8ee;color:#7a4a10;font-size:12px}
  #scReview .rv-live{margin:10px 14px;padding:10px 12px;border-radius:10px;background:var(--royaltint);font-size:12px;line-height:1.5;max-height:170px;overflow:auto}
  #scReview .rv-live .th{color:var(--grey);font-style:italic}
  #scReview .rv-sum{margin:10px 14px;padding:10px 12px;border-radius:10px;background:#f6f7f9;line-height:1.5;white-space:pre-wrap;max-height:120px;overflow:hidden;position:relative;cursor:pointer}
  #scReview .rv-sum.all{max-height:none}
  #scReview .rv-sum:not(.all)::after{content:'more';position:absolute;right:8px;bottom:6px;background:#f6f7f9;color:var(--royal);font-weight:700;font-size:11px;padding-left:16px}
  #scReview .rv-n{display:flex;gap:6px;flex-wrap:wrap;margin:6px 14px}
  #scReview .rv-n span{font-weight:700;font-size:11.5px;border-radius:100px;padding:2px 9px;background:#f1f2f5;color:#3b4252}
  #scReview .rv-n .m{background:#fff0f0;color:var(--crimson)}
  #scReview .rv-f{margin:8px 10px;padding:10px 12px;border:1px solid var(--line-soft);border-left:3px solid #F18E48;border-radius:9px}
  #scReview .rv-f.must{border-left-color:var(--crimson)} #scReview .rv-f.check{border-left-color:#8CC0E5} #scReview .rv-f.done{opacity:.65}
  #scReview .rv-t{display:flex;gap:8px;align-items:baseline} #scReview .rv-t b{flex:1}
  #scReview .rv-k{font-size:10.5px;font-weight:800;text-transform:uppercase;letter-spacing:.05em;color:var(--grey);white-space:nowrap}
  #scReview .rv-f.must .rv-k{color:var(--crimson)}
  #scReview .rv-w{font-size:12px;color:var(--grey);margin:2px 0 6px}
  #scReview .rv-what{line-height:1.42} #scReview .rv-why{margin-top:4px;font-size:12px;color:#5b6272;line-height:1.4}
  #scReview .rv-act{margin:7px 0;padding:7px 9px;border-radius:8px;background:var(--royaltint);line-height:1.4}
  #scReview .rv-shots{display:flex;gap:6px;flex-wrap:wrap;margin:6px 0}
  #scReview .rv-shots img{width:96px;height:66px;object-fit:cover;border-radius:6px;border:1px solid var(--line-soft);cursor:zoom-in}
  #scReview .rv-b{display:flex;gap:6px;align-items:center;flex-wrap:wrap}
  #scReview .rv-st{font-size:12px;font-weight:700;color:#2f6b35}
  #scReview .rv-foot{position:sticky;bottom:0;background:#fff;border-top:1px solid var(--line-soft);padding:9px 14px;display:flex;gap:8px;align-items:center;font-size:12px;color:var(--grey)}
  #scReview .rv-foot input{flex:1;border:1px solid var(--line);border-radius:8px;padding:5px 8px;font:12px var(--font)}
  #scReview .rv-foot a{color:var(--royal);font-weight:700;text-decoration:none;white-space:nowrap}
  #scReview .rv-more{margin:4px 14px 10px;color:var(--royal);font-weight:700;font-size:12px;cursor:pointer}
  #rvZoom{position:fixed;inset:0;z-index:90;background:rgba(15,20,35,.75);display:flex;align-items:center;justify-content:center;cursor:zoom-out}
  #rvZoom img{max-width:92vw;max-height:90vh;border-radius:8px;background:#fff}`;
  function css(){ if(document.getElementById('scReviewCss')) return; const st=document.createElement('style'); st.id='scReviewCss'; st.textContent=CSS; document.head.appendChild(st); }
  function chip(){
    let b=document.getElementById('scReviewChip');
    if(!S.up || !homeId()){ if(b) b.remove(); return; }
    if(!b){ const ck=document.getElementById('scCheck'); if(!ck) return; css(); b=document.createElement('button'); b.id='scReviewChip'; b.type='button'; b.onclick=toggle; ck.insertAdjacentElement('afterend', b); }
    const run=S.info && S.info.running, m=open('must'), n=openAll(), last=S.info && S.info.last;
    b.className=run ? 'run' : m ? 'bad' : n ? 'warn' : last ? 'ok' : '';
    b.textContent=run ? 'Reviewing…' : m ? `Review · ${m} must fix` : n ? `Review · ${n} to look at` : last ? 'Review · clear' : 'Review';
    b.title=run ? 'The design review agent is looking at this design' : last ? `Last reviewed ${String(last.started||'').slice(0,16).replace('T',' ')}${last.trigger==='auto'?' (by itself)':''}. Click for the findings.` : 'The design review agent: click to ask for a review';
  }

  /* ---------------- the panel ---------------- */
  const when=s=>{ const d=new Date(s); return isNaN(d) ? '' : d.toLocaleString('en-IN', { day:'numeric', month:'short', hour:'2-digit', minute:'2-digit' }); };
  function card(f){
    const done=f.status!=='open', where=[f.room, f.wall ? f.wall+' wall' : '', (f.units||[]).length ? (f.units||[]).join(', ') : ''].filter(Boolean).join(' · ');
    const shots=(f.evidence||[]).map(x=>`<img src="${esc(BASE)}/api/runs/${encodeURIComponent(f.lastRun)}/shots/${encodeURIComponent(x)}" alt="${esc(x)}" data-z="1">`).join('');
    const st=f.status==='accepted' ? 'Accepted' : f.status==='fixed' ? 'Marked fixed' : f.status==='dismissed' ? 'Dismissed' : '';
    const by=done && (f.history||[]).length ? ' by '+f.history[f.history.length-1].by : '';
    return `<div class="rv-f ${esc(f.severity)}${done && f.status!=='accepted' ? ' done' : ''}">
      <div class="rv-t"><b>${esc(f.title)}</b><span class="rv-k">${esc(f.severity==='must' ? 'Must fix' : f.severity==='should' ? 'Should' : 'Check')} · ${esc(LAYER[f.layer]||f.layer)}</span></div>
      ${where ? `<div class="rv-w">${esc(where)}</div>` : ''}<div class="rv-what">${esc(f.what)}</div>${f.why ? `<div class="rv-why">Why: ${esc(f.why)}</div>` : ''}
      ${f.action ? `<div class="rv-act"><b>Recommended:</b> ${esc(f.action)}</div>` : ''}${shots ? `<div class="rv-shots">${shots}</div>` : ''}
      <div class="rv-b">${(f.units||[]).length ? `<button data-r="show" data-id="${esc(f.id)}">Show</button>` : ''}
        ${st ? `<span class="rv-st">${esc(st+by)}</span>${f.status!=='open' ? `<button data-r="reopen" data-id="${esc(f.id)}">Reopen</button>` : ''}`
             : `<button data-r="accepted" data-id="${esc(f.id)}" title="Agree it needs fixing">Accept</button><button data-r="fixed" data-id="${esc(f.id)}" title="Fixed on the canvas">Fixed</button><button data-r="dismissed" data-id="${esc(f.id)}" title="Not a problem here">Dismiss</button>`}
        ${f.status==='accepted' ? `<button data-r="fixed" data-id="${esc(f.id)}">Fixed</button>` : ''}</div></div>`;
  }
  function liveHtml(){ return S.live.map(e=>e.kind==='note' ? `<div class="${e.thinking?'th':''}">${esc(e.text)}</div>` : e.kind==='finding' ? `<div><b>● ${esc(e.severity)}</b> ${esc(e.title)}</div>` : e.kind==='tool' ? `<div class="th">→ ${esc(e.name)}${e.input && e.input.room ? ' '+esc(e.input.room) : ''}${e.input && e.input.wall ? ' '+esc(e.input.wall) : ''}</div>` : '').join(''); }
  function paintLive(){ const b=document.getElementById('rvLive'); if(!b) return paint(); b.innerHTML=liveHtml(); b.scrollTop=1e9; chip(); }
  function paint(){
    chip();
    const p=document.getElementById('scReview'); if(!p) return;
    const I=S.info, run=I && I.running, last=I && I.last, F=(I && I.findings || []).slice().sort((a,b)=>(a.status!=='open')-(b.status!=='open') || (SEV[a.severity]-SEV[b.severity]));
    const act=F.filter(f=>f.status==='open' || f.status==='accepted'), rest=F.filter(f=>f.status==='fixed' || f.status==='dismissed');
    const head=`<div class="rv-h"><b>${esc(A.name||'Design review')}</b><button class="pri" data-r="now" ${run || !S.up || (I && I.busy) ? 'disabled' : ''} title="Review every room of the saved design now">${run ? 'Reviewing…' : 'Review now'}</button><button class="rv-x" data-r="close" title="Close">&times;</button></div>`;
    const sub=`<div class="rv-sub">Looks at the saved design by eye, checks it against the written rules, and recommends what a person should fix. It never changes the design.
      <br><label><input type="checkbox" data-r="auto" ${autoOn() ? 'checked' : ''}> Review by itself</label> ${autoOn() ? `${Math.round((AUTO.settleSec||120)/60)} min after you stop changing the design, only the rooms you changed.` : ''}</div>`;
    const note=!S.up ? `<div class="rv-note">The agents server isn't running (127.0.0.1:5294). Start it with npm start in SpaceCraft Alterego/agents.</div>`
      : I && !I.key ? `<div class="rv-note">No Claude key on this Mac.</div>` : I && I.busy ? `<div class="rv-note">The agent is reviewing another home; this one waits.</div>` : S.note ? `<div class="rv-note">${esc(S.note)}</div>` : '';
    const lastLine=last ? `<div class="rv-sub">Last review ${esc(when(last.started))}${last.trigger==='auto' ? ', by itself' : ''}${last.scope ? ' ('+esc(last.scope.join(', ')||'nothing changed')+')' : ''}: ${esc(last.status==='done' ? `${last.turns} turns, $${(+last.usd||0).toFixed(2)}` : last.status+(last.why ? ', '+last.why : ''))}.</div>` : '';
    const sum=last && last.summary && !run ? `<div class="rv-sum" data-r="sum">${md(last.summary)}</div>` : '';
    const counts=act.length ? `<div class="rv-n">${open('must') ? `<span class="m">${open('must')} must fix</span>` : ''}${openAll()-open('must') ? `<span>${openAll()-open('must')} to look at</span>` : ''}${F.filter(f=>f.status==='accepted').length ? `<span>${F.filter(f=>f.status==='accepted').length} accepted</span>` : ''}</div>` : '';
    const body=run ? `<div class="rv-live" id="rvLive">${liveHtml() || 'Starting…'}</div>` : (!F.length && last && last.status==='done' ? `<div class="rv-sub">No findings on this design.</div>` : !last ? `<div class="rv-sub">Not reviewed yet.</div>` : '');
    p.innerHTML=head+sub+note+lastLine+body+sum+counts+act.map(card).join('')
      +(rest.length ? `<div class="rv-more" data-r="done">${S.showDone ? 'Hide' : 'Show'} ${rest.length} fixed or dismissed</div>${S.showDone ? rest.map(card).join('') : ''}` : '')
      +`<div class="rv-foot">Your name <input id="rvName" value="${esc(ls.get('name',''))}" placeholder="who accepts or dismisses"><a href="${esc(BASE)}/" target="_blank" rel="noopener" title="The rules (acknowledge or put down), every run and its cost">Rules and runs</a></div>`;
    const lv=document.getElementById('rvLive'); if(lv) lv.scrollTop=1e9;
  }
  function onClick(e){
    const z=e.target.closest('[data-z]'); if(z){ const o=document.createElement('div'); o.id='rvZoom'; o.innerHTML=`<img src="${esc(z.src)}">`; o.onclick=()=>o.remove(); document.body.appendChild(o); return; }
    const b=e.target.closest('[data-r]'); if(!b) return; const r=b.getAttribute('data-r'), id=b.getAttribute('data-id'), f=id && S.info && S.info.findings.find(x=>x.id===id);
    if(r==='close') return document.getElementById('scReview').remove();
    if(r==='now'){ b.disabled=true; b.textContent='Saving…'; return ask('asked'); }
    if(r==='auto'){ ls.set('auto', b.checked ? 'on' : 'off'); if(b.checked) changed(); return paint(); }
    if(r==='sum') return b.classList.toggle('all');
    if(r==='done'){ S.showDone=!S.showDone; return paint(); }
    if(r==='show' && f) return show(f.units);
    if(r==='reopen') return decide(id, 'open');
    if(r==='dismissed'){ const why=window.prompt('Why is this not a problem here? (kept with the finding)'); if(why==null) return; return decide(id, 'dismissed', why); }
    if(r==='accepted' || r==='fixed') return decide(id, r);
  }
  function toggle(){
    let p=document.getElementById('scReview'); if(p){ p.remove(); return; }
    css(); p=document.createElement('div'); p.id='scReview'; document.body.appendChild(p);
    p.addEventListener('click', onClick); p.addEventListener('change', e=>{ if(e.target.id==='rvName') ls.set('name', e.target.value.trim()); else onClick(e); });
    paint(); refresh();
  }

  // the server's state now and then (another tab, the agents' page, a review by itself all change it)
  setTimeout(opened, 1500); setInterval(()=>{ if(!document.hidden && !S.es) refresh(); }, 60000);
  window.SCReviewAgent={ open:()=>{ if(!document.getElementById('scReview')) toggle(); }, ask:()=>ask('asked'), refresh, state:()=>S, sig:designSig };
})();
