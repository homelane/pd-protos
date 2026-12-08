/* ===================== SpaceCraft — the quality checker =====================
   PD, 12 Nov 2026: "a quality check agent whose job is to apply all the quality rules in the system and then point out to
   people specifically where they're going wrong and help them correct it." Its settings are its row in js/agents.js.
   1. Collect, in the page, with no Claude: every miss of the design check (js/rules.js SCRules.review, as
      js/design_check.js runs it) and of HomeLane's DQC rules SpaceCraft holds (engine/dqc.js, linked as js/engine_dqc.js),
      each with its rule's reason and source and the pieces it is about (id, name, code, room, wall, size).
   2. Review, one Claude call (js/claude_client.js): the misses in the order to work through, misses that are one problem
      folded together, each said where it is, what is wrong, why the rule exists, and how to correct it. Claude may only
      use the keys it was given; a must-have it leaves out is shown as SpaceCraft wrote it, so nothing is dropped.
   3. Correct: Show selects the pieces on the plan and rings them; Fix runs the rule's own one-click fix (SCCheck.fix);
      after any change the misses are collected again in the page and each finding says whether it is cleared.
   It never changes the design by itself and never says a design passes that SpaceCraft did not measure as passing.
     SCQuality.collect()  the misses now { items, at }      SCQuality.review()  the agent's review (Claude)
     SCQuality.open()     the panel                         SCQuality.available()  the agent is on
   Headless-safe: nothing runs at load; collect() works in the engine (DQC there only when window.SC_DQC is given). */
(function(){
  if(typeof window==='undefined') return;
  const esc=s=>String(s==null?'':s).replace(/[&<>"]/g, c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
  const agent=()=>window.SCAgents ? SCAgents.get('quality') : null;
  const available=()=>!!(window.SCAgents && SCAgents.on('quality') && window.SCCheck);
  const locked=()=>!!(window.SCLock && SCLock.locked && SCLock.locked());
  const byId=id=>id ? layer.find('.modular').concat(layer.find('.sku')).find(n=>n.getAttr('scid')===id) || null : null;
  const SIDE={ T:'top', B:'bottom', L:'left', R:'right' };

  // HomeLane's DQC sheet rules SpaceCraft holds (engine/dqc.js), by the sheet's number, in words
  const DQC={ 1:'Exposed sides have a finished side panel', 24:'A standing wardrobe has its skirting, full width', 22:'The skirting runs the whole zone of units on legs',
    5:'A kitchen\'s base filler stands on the plinth beside it', 17:'One plinth and skirting height in a room', 12:'Wardrobe internals as quoted, and only those in the cut list',
    32:'No wall panel over a window, door or another panel', 3:'No two units in one another\'s space', 16:'A loft top filler sits on the lofts under it',
    38:'Tall units, wall units and lofts on one line', 'gola-slim':'A Gola kitchen uses the Gola slim pull-out', inserts:'Glass and mirror inserts priced, each pane in the order' };
  let dqcFn=null;
  async function dqc(){
    if(window.SC_DQC) return window.SC_DQC;
    if(dqcFn) return dqcFn;
    if(typeof fetch!=='function') return null;
    try{ const src=await (await fetch('js/engine_dqc.js?v=1')).text(); dqcFn=(0, eval)(src); }catch(e){ console.warn('[quality] DQC not loaded', e); dqcFn=null; }
    return dqcFn;
  }

  // a piece as the designer sees it on the canvas
  function piece(id){
    const n=byId(id); if(!n) return null;
    const mod=n.hasName('modular'), d=mod ? (MODULES[n.getAttr('modType')]||{}) : (typeof SKUS!=='undefined' ? SKUS[n.getAttr('skuId')]||{} : {});
    const room=typeof roomOf==='function' && roomOf(n), side=mod && typeof modSide==='function' ? modSide(n) : null;
    const w=mod ? (n.getAttr('wft')||d.wFt) : d.w;
    return { id, name:String((mod ? d.n : d.name) || n.getAttr('skuName') || 'piece').replace(/\s+/g,' ').slice(0, 80), code:mod ? ((d.hl||{}).code || n.getAttr('modType')) : n.getAttr('skuId'),
      room:room ? room.getAttr('roomLabel') : null, wall:side ? SIDE[side]+' wall' : null, width_mm:w ? Math.round(w*304.8) : null };
  }
  const sig=i=>[i.rule, (i.ids||[]).join(','), (i.to||[]).join(','), i.room||'', i.source==='dqc' ? i.what : ''].join('|');

  // every miss now, in the page
  async function collect(){
    if(typeof layer==='undefined' || !window.SCCheck) return { items:[], at:Date.now() };
    const r=SCCheck.run(), items=[];
    (r.issues||[]).filter(i=>!i.agreed).forEach(i=>{
      const rule=window.SCRules && SCRules.get(i.rule);
      items.push({ source:'rules', rule:i.rule, kind:i.kind, title:i.title, where:i.where||'', what:i.what, fix:i.fix||'', act:i.act||null, ids:(i.ids||[]).filter(Boolean), to:i.to, room:i.room,
        oneClick:SCCheck.fixLabel && i.act ? SCCheck.fixLabel(i.act) : null, told:SCCheck.told && i.ids ? SCCheck.told(i.ids[0]) : null,
        says:rule ? rule.says : '', why:rule ? rule.why : '', source_doc:rule ? rule.source : '', raw:i });
    });
    const f=await dqc();
    if(f) Object.keys(DQC).forEach(k=>{ let x=null; try{ x=f(isNaN(+k) ? k : +k); }catch(e){ x={ ok:false, found:'the check failed: '+String(e && e.message || e).slice(0, 120) }; }
      if(!x || x.ok || /^nothing to check|^no check for/.test(x.found||'')) return;
      items.push({ source:'dqc', rule:'dqc.'+k, kind:'DQC', title:DQC[k], where:'', what:x.found, fix:'', ids:[], why:'HomeLane\'s design quality check (the DQC sheet, rule '+k+'): the factory and site work from these papers.', source_doc:'DQC sheet, rule '+k });
    });
    items.forEach((x, n)=>{ x.key='q'+(n+1); x.sig=sig(x); });
    return { items, at:Date.now() };
  }

  /* ---------------- the review: one Claude call ---------------- */
  const SCHEMA={ type:'object', additionalProperties:false, required:['summary','ready','findings'], properties:{
    summary:{ type:'string', description:'Two or three sentences: can the design go out as it is, and what matters most.' },
    ready:{ type:'boolean', description:'true only if there are no must-have or DQC misses.' },
    findings:{ type:'array', items:{ type:'object', additionalProperties:false, required:['keys','headline','where','what','why','steps'], properties:{
      keys:{ type:'array', items:{ type:'string' }, description:'The keys (q1, q2, ...) this finding covers.' },
      headline:{ type:'string', description:'At most eight words.' },
      where:{ type:'string', description:'The room, wall and piece with its id, as on the canvas.' },
      what:{ type:'string', description:'What is wrong, one plain sentence.' },
      why:{ type:'string', description:'Why the rule exists, one sentence.' },
      steps:{ type:'array', items:{ type:'string' }, description:'How to correct it. If a one-click fix exists, one step saying what it does; else two to four canvas steps with numbers.' } } } } } };
  function brief(c){
    const rooms=layer.find('.room').map(r=>({ name:r.getAttr('roomLabel'), type:r.getAttr('rtype'), size_ft:`${(r.width()/FT).toFixed(1)} x ${(r.height()/FT).toFixed(1)}` }));
    return { home:{ rooms }, misses:c.items.map(x=>({ key:x.key, kind:x.kind, rule:x.rule, title:x.title, where:x.where, found:x.what, rule_says:x.says, why:x.why, source:x.source_doc,
      one_click_fix:x.oneClick || null, fix_hint:x.fix || null, already_told_designer:x.told || null, pieces:x.ids.map(piece).filter(Boolean) })) };
  }
  let S={ busy:false, err:'', review:null, base:null, now:null, done:{} };
  async function review(){
    const a=agent(); if(!a || !available()) throw new Error('The quality checker is switched off.');
    const c=await collect(); S.base=c; S.now=c; S.done={};
    if(!c.items.length){ S.review={ summary:'SpaceCraft found nothing to fix: every rule and DQC check it holds passes on this design.', ready:true, findings:[] }; return S.review; }
    if(!(window.SCClaude && SCClaude.hasKey())) throw Object.assign(new Error('Claude is not connected to this SpaceCraft.'), { code:'no_key' });
    const res=await SCClaude.json({ system:a.instructions, effort:a.effort, maxTokens:12000, schema:SCHEMA,
      messages:[{ role:'user', content:'The design and what SpaceCraft found, as JSON:\n'+JSON.stringify(brief(c))+'\n\nReview it for the designer.' }] });
    S.review=ground(res.data, c); return S.review;
  }
  // only the keys it was given; every must-have and DQC miss shown, Claude's words or SpaceCraft's own
  function ground(d, c){
    const keys=new Set(c.items.map(x=>x.key)), seen=new Set();
    const findings=((d && d.findings)||[]).map(f=>({ ...f, keys:(f.keys||[]).filter(k=>keys.has(k) && !seen.has(k) && seen.add(k)) })).filter(f=>f.keys.length);
    c.items.filter(x=>!seen.has(x.key)).forEach(x=>findings.push({ keys:[x.key], headline:x.title, where:x.where, what:x.what, why:x.why, steps:[x.oneClick ? `${x.oneClick} (one click).` : x.fix || 'Correct it on the canvas.'], own:true }));
    const hard=c.items.some(x=>x.kind!=='good-to-have');
    return { summary:String((d && d.summary)||''), ready:!hard, findings };
  }

  /* ---------------- correcting: show, fix, check again ---------------- */
  const itemOf=k=>(S.base && S.base.items.find(x=>x.key===k)) || null;
  const cleared=f=>!!S.now && f.keys.every(k=>{ const x=itemOf(k); return x && !S.now.items.some(y=>y.sig===x.sig); });
  function flash(ids){
    const ns=ids.map(byId).filter(Boolean); if(!ns.length || typeof Konva==='undefined') return;
    if(typeof setView==='function' && document.getElementById('v3d') && document.getElementById('v3d').classList.contains('on')) setView('2d');
    if(typeof selectNode==='function') selectNode(ns[0]);
    // the pieces brought into view, left of the panel (a loft or a unit on a far wall was off screen)
    if(typeof stage!=='undefined'){ const bs=ns.map(n=>n.getClientRect({ relativeTo:layer })), x0=Math.min(...bs.map(b=>b.x)), y0=Math.min(...bs.map(b=>b.y)), x1=Math.max(...bs.map(b=>b.x+b.width)), y1=Math.max(...bs.map(b=>b.y+b.height));
      const P=document.getElementById('scQuality'), C=stage.container().getBoundingClientRect(), free=Math.max(200, (P ? P.getBoundingClientRect().left : C.right)-C.left-12), sc=Math.max(stage.scaleX(), Math.min(0.9, 0.5*free/Math.max(1, x1-x0)));
      stage.scale({ x:sc, y:sc }); stage.position({ x:free/2-(x0+x1)/2*sc, y:Math.min(stage.height(), C.height)/2-(y0+y1)/2*sc });
      if(typeof drawGrid==='function') drawGrid(); if(typeof updateZoomLabel==='function') updateZoomLabel(); }
    layer.find('.qc-ring').forEach(r=>r.destroy());
    ns.forEach(n=>{ const b=n.getClientRect({ relativeTo:layer }), pad=6;
      const ring=new Konva.Rect({ x:b.x-pad, y:b.y-pad, width:b.width+2*pad, height:b.height+2*pad, stroke:'#E71C24', strokeWidth:3, dash:[8,5], cornerRadius:6, listening:false, name:'qc-ring' });
      layer.add(ring); ring.moveToTop(); layer.batchDraw(); setTimeout(()=>{ if(ring.getLayer()){ ring.destroy(); layer.batchDraw(); } }, 6000); });
  }
  async function recheck(){ S.now=await collect(); paint(); }
  async function fixOne(f){
    if(locked()) return;
    for(const k of f.keys){ const x=itemOf(k); if(!x || !x.act) continue;
      const live=(SCCheck.run().issues||[]).find(i=>sig({ ...i, source:'rules' })===x.sig); if(live && SCCheck.fix(live)) S.done[k]=true; }
    await recheck();
  }

  /* ---------------- the panel ---------------- */
  const CSS=`
  #scQuality{position:fixed;top:64px;right:16px;width:440px;max-width:calc(100vw - 32px);max-height:78vh;overflow:auto;z-index:71;background:#fff;border:1px solid var(--line);border-radius:14px;box-shadow:0 18px 40px -18px rgba(20,30,60,.45);font:13px var(--font)}
  #scQuality .q-h{display:flex;align-items:center;gap:8px;padding:12px 14px;border-bottom:1px solid var(--line-soft);position:sticky;top:0;background:#fff;z-index:1}
  #scQuality .q-h b{font-size:14px;flex:1}
  #scQuality button{border:1px solid var(--line);background:#fff;border-radius:8px;padding:4px 10px;font:700 12px var(--font);color:var(--royal);cursor:pointer}
  #scQuality button.fx{background:var(--royal);border-color:var(--royal);color:#fff}
  #scQuality button:disabled{opacity:.5;cursor:default}
  #scQuality .q-x{border:none;font-size:18px;line-height:1;color:var(--grey);padding:0 4px}
  #scQuality .q-s{margin:12px 14px;padding:10px 12px;border-radius:10px;background:var(--royaltint);color:#1f2a44;line-height:1.45}
  #scQuality .q-s.ok{background:#eef6ee}
  #scQuality .q-n{display:flex;gap:6px;flex-wrap:wrap;margin:0 14px 6px}
  #scQuality .q-n span{font-weight:700;font-size:11.5px;border-radius:100px;padding:2px 9px;background:#f1f2f5;color:#3b4252}
  #scQuality .q-n .m{background:#fff0f0;color:var(--crimson)} #scQuality .q-n .d{background:#eef0fb;color:var(--royal)} #scQuality .q-n .c{background:#eef6ee;color:#2f6b35}
  #scQuality .q-i{margin:8px 10px;padding:10px 12px;border:1px solid var(--line-soft);border-left:3px solid #F18E48;border-radius:9px}
  #scQuality .q-i.m{border-left-color:var(--crimson)} #scQuality .q-i.d{border-left-color:var(--royal)} #scQuality .q-i.c{border-left-color:#4c9a52;opacity:.7}
  #scQuality .q-t{display:flex;gap:8px;align-items:baseline} #scQuality .q-t b{flex:1} #scQuality .q-k{font-size:11px;font-weight:700;color:var(--grey);white-space:nowrap}
  #scQuality .q-w{font-size:12px;color:var(--grey);margin:2px 0 6px}
  #scQuality .q-what{color:#1f2a44;line-height:1.4}
  #scQuality .q-why{margin:5px 0 0;font-size:12px;color:#5b6272;line-height:1.4}
  #scQuality ol{margin:7px 0 8px 18px;padding:0;line-height:1.45}
  #scQuality .q-b{display:flex;gap:6px;align-items:center;flex-wrap:wrap}
  #scQuality .q-ok{color:#2f6b35;font-weight:700;font-size:12px}
  #scQuality .q-e{margin:12px 14px;color:var(--crimson)}
  #scQuality .q-wait{margin:18px 14px;color:var(--grey)}`;
  function panel(){
    let p=document.getElementById('scQuality'); if(p) return p;
    if(!document.getElementById('scQualityCss')){ const st=document.createElement('style'); st.id='scQualityCss'; st.textContent=CSS; document.head.appendChild(st); }
    p=document.createElement('div'); p.id='scQuality'; document.body.appendChild(p); p.addEventListener('click', onClick); return p;
  }
  const kindOf=f=>{ const ks=f.keys.map(itemOf).filter(Boolean).map(x=>x.kind); return ks.includes('must-have') ? 'm' : ks.includes('DQC') ? 'd' : 'g'; };
  const LABEL={ m:'Must fix', d:'DQC', g:'To look at' };
  function paint(){
    const p=document.getElementById('scQuality'); if(!p) return;
    const R=S.review, lk=locked(), a=agent()||{};
    const head=`<div class="q-h"><b>${esc(a.name||'Quality checker')}</b>${R && !S.busy ? `<button data-q="again" title="Ask the quality checker again, on the design as it is now">Review again</button>` : ''}<button class="q-x" data-q="close" title="Close">&times;</button></div>`;
    if(S.busy){ p.innerHTML=head+`<div class="q-wait">Checking every rule and DQC check, then working out where each miss is and how to correct it…</div>`; return; }
    if(S.err){ p.innerHTML=head+`<div class="q-e">${esc(S.err)}</div>`; return; }
    if(!R){ p.innerHTML=head; return; }
    const F=R.findings, left=F.filter(f=>!cleared(f)), c=k=>left.filter(f=>kindOf(f)===k).length;
    const nowReady=S.now && !S.now.items.some(x=>x.kind!=='good-to-have');
    const row=(f, n)=>{ const k=kindOf(f), done=cleared(f), xs=f.keys.map(itemOf).filter(Boolean), ids=[...new Set(xs.flatMap(x=>x.ids))], fixable=xs.some(x=>x.oneClick && !x.told);
      return `<div class="q-i ${done ? 'c' : k}"><div class="q-t"><b>${esc(f.headline)}</b><span class="q-k">${done ? 'Cleared' : LABEL[k]}</span></div>
        ${f.where ? `<div class="q-w">${esc(f.where)}</div>` : ''}<div class="q-what">${esc(f.what)}</div>${f.why ? `<div class="q-why">Why: ${esc(f.why)}</div>` : ''}
        ${!done && (f.steps||[]).length ? `<ol>${f.steps.map(s=>`<li>${esc(String(s).replace(/^\s*\d+[.)]\s*/, ''))}</li>`).join('')}</ol>` : ''}
        <div class="q-b">${done ? `<span class="q-ok">Cleared: SpaceCraft no longer finds it.</span>` : `${ids.length ? `<button data-q="show" data-n="${n}">Show</button>` : ''}${fixable && !lk ? `<button class="fx" data-q="fix" data-n="${n}">${esc(xs.find(x=>x.oneClick && !x.told).oneClick)}</button>` : ''}<button data-q="check" data-n="${n}" title="Measure the design again, after you change it">Check again</button>`}</div></div>`; };
    p.innerHTML=head+`<div class="q-s ${nowReady ? 'ok' : ''}">${esc(R.summary)}${nowReady && !R.ready ? ' <b>Now: no must-have or DQC misses left.</b>' : ''}</div>
      <div class="q-n">${c('m') ? `<span class="m">${c('m')} must fix</span>` : ''}${c('d') ? `<span class="d">${c('d')} DQC</span>` : ''}${c('g') ? `<span>${c('g')} to look at</span>` : ''}${F.length-left.length ? `<span class="c">${F.length-left.length} cleared</span>` : ''}</div>
      ${lk ? `<div class="q-e">The quotation is locked: unlock it to correct these.</div>` : ''}${F.map(row).join('')}`;
  }
  async function start(){
    S.busy=true; S.err=''; paint();
    try{ await review(); }catch(e){ S.err=window.SCClaude && SCClaude.explain ? SCClaude.explain(e) : String(e && e.message || e); }
    S.busy=false; paint();
  }
  function onClick(e){
    const b=e.target.closest('[data-q]'); if(!b) return; const q=b.getAttribute('data-q'), f=S.review && S.review.findings[+b.getAttribute('data-n')];
    if(q==='close'){ document.getElementById('scQuality').remove(); return; }
    if(q==='again'){ start(); return; }
    if(q==='show' && f) flash([...new Set(f.keys.map(itemOf).filter(Boolean).flatMap(x=>x.ids))]);
    if(q==='fix' && f){ b.disabled=true; b.textContent='Fixing…'; fixOne(f); }
    if(q==='check'){ b.disabled=true; b.textContent='Checking…'; recheck(); }
  }
  function open(){ if(!available()) return; const was=!!document.getElementById('scQuality'); panel(); if(!was || !S.review) start(); else paint(); }
  // after the designer changes the design, each finding says whether it is cleared (the design check's own timer)
  const _sum=window.updateSummary;
  if(typeof _sum==='function') window.updateSummary=function(){ const r=_sum.apply(this, arguments); if(S.review && document.getElementById('scQuality')){ clearTimeout(S.t); S.t=setTimeout(recheck, 1500); } return r; };

  window.SCQuality={ available, collect, review, open, ground, state:()=>S };
})();
