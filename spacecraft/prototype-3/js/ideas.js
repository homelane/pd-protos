/* ===================== SpaceCraft Canvas — ideas for the home open now =====================
   PD, 21 Oct 2026: "Instead of being blank, you can actually offer people ideas or thoughts on what can be done" ...
   "All ideas on the right panel. Absolutely. Claude sits behind as on demand."
   A card in the right panel, after This home, from the rules, kept up to date as the design changes:
   - Add back: what the budget fit took out (js/budget_fit.js addBacks), at its list price.
   - Better by the rules: the design check's good-to-haves it can fix by itself (js/design_check.js).
   - Pieces the family said yes to that found no place (the Space plan notes): Find a place opens Add with the piece.
   - A TV wall from the catalogue's TV wall presets that fits the living room's TV wall (js/rules_complete.js
     HL_TV_WALL_PRESET), cheapest first.
   - The designs made ahead on this plan for other briefs (data/ahead/, js/ahead.js).
   - Ask Claude for more: the design chat (js/chat.js), only when asked.
   An idea that changes the design is tried as a new design option (js/options.js): the design before stays as it was,
   one click away. Each says what it adds and what it costs, and whether that still fits the budget.
   Not in the headless engine. */
(function(){
  if(window.SC_HEADLESS) return;
  const esc=s=>String(s==null?'':s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const lakh=n=>(n<0 ? '−' : '')+'₹'+(Math.round(Math.abs(n)/1e4)/10).toString().replace(/\.0$/,'')+'L';
  const inr=n=>'₹'+Math.round(n).toLocaleString('en-IN');
  const toast=(h,ms)=>{ if(window.SCHomes && SCHomes.toast) SCHomes.toast(h,ms); };
  const pays=()=>typeof quoteTotals==='function' ? Math.round(quoteTotals().payable||0) : 0;
  const budget=()=>{ const v=parseFloat(String((document.getElementById('budgetInput')||{}).value||'').replace(/[^\d.]/g,'')); return v>0 ? (v<1000 ? v*1e5 : v) : 0; };
  const locked=()=>!!(window.SCLock && SCLock.locked && SCLock.locked());
  const open=()=>typeof layer!=='undefined' && layer.find('.modular').length>0 && !!(window.SC_PROJECT && SC_PROJECT.source && SC_PROJECT.source!=='none');

  /* ---------------- trying an idea as an option ---------------- */
  async function tryOption(name, apply){
    if(locked()){ toast('The quotation is locked: unlock it to try ideas.'); return; }
    const before=pays(), n=(window.SCOptions && SCOptions.list) ? SCOptions.list().length : 0;
    if(window.SCOptions && SCOptions.create) SCOptions.create({ name:`Option ${'ABCDEFGHIJ'[Math.max(1, n)]}: ${name}` });
    try{ await apply(); }catch(e){ console.warn('[ideas]', e); toast('That idea did not lay.'); }
    if(typeof updateSummary==='function') updateSummary(); if(window.refresh3DIfActive) refresh3DIfActive();
    const d=pays()-before;
    toast(`${esc(name)}, as a new option: ${d>=0 ? '+' : '−'}${inr(Math.abs(d))}. The design before is the option before this one (the option button, top bar).`, 8000);
    soon(400);
  }

  /* ---------------- the ideas ---------------- */
  async function collect(){
    const out=[], P=pays(), B=budget();
    const fits=add=>B ? (P+add<=B+Math.min(50000, B*0.05) ? 'fits the budget' : `${lakh(P+add-B)} over the budget`) : '';
    // what the budget fit took out
    ((window.SCBudgetFit && SCBudgetFit.addBacks) ? SCBudgetFit.addBacks() : []).forEach(g=>out.push({ rooms:g.rooms||[], kind:'Add back', title:`Add back the ${g.what}`,
      why:`${g.units} unit${g.units>1?'s':''} the budget fit took out${(g.rooms||[]).length ? ' ('+g.rooms.join(', ')+')' : ''}`, cost:g.list_price, note:fits(g.list_price), btn:'Add back',
      go:()=>{ const r=SCBudgetFit.addBack(g.index); if(r && r.error) toast(esc(r.error)); else toast(`The ${esc(g.what)} are back${r && r.after ? `: the customer pays ${inr(r.after)}` : ''}.`); soon(300); } }));
    // the good-to-haves the design check fixes by itself
    const C=window.SCCheck && SCCheck.last ? SCCheck.last() : null, fx=(window.SCCheck && SCCheck.fixes) || [];
    const seen=new Set();
    ((C && C.issues) || []).filter(i=>i.kind==='good-to-have' && i.act && i.act!=='del' && fx.includes(i.act)).forEach(i=>{ const k=i.rule+'|'+(i.where||''); if(seen.has(k) || seen.size>=4) return; seen.add(k);
      out.push({ rooms:i.where ? [i.where] : [], kind:'By the rules', title:i.title + (i.where ? ` · ${i.where}` : ''), why:i.what, cost:null, btn:'Fix', go:()=>{ SCCheck.fix(i); soon(300); } }); });
    // pieces they said yes to that found no place
    const notes=(window.SpaceRules && SpaceRules.notes) ? SpaceRules.notes() : [];
    notes.forEach(n=>{ const t=String(n).replace(/<[^>]+>/g,'');
      let m=t.match(/^(.+?): no free place for it in the room, left as a choice to add by hand/);
      if(m) return out.push({ types:typesOf(m[1]), kind:'They said yes', title:m[1], why:'No free place for it when the design was laid', cost:null, btn:'Find a place', go:()=>{ if(window.SCFinder) SCFinder.open(m[1]); } });
      m=t.match(/the (.+?) they said yes to does not fit here \(([^)]+)\)/i);
      if(m) out.push({ types:typesOf(m[1]), kind:'They said yes', title:m[1].replace(/^./, c=>c.toUpperCase()), why:`Does not fit as laid (${m[2]})`, cost:null, btn:'Find a place', go:()=>{ if(window.SCFinder) SCFinder.open(m[1]); } }); });
    // a TV wall that fits the living room's TV wall
    try{ tvWalls(out, fits); }catch(e){ console.warn('[ideas] tv', e); }
    // the designs made ahead on this plan, for other briefs
    try{ await aheadOn(out, P); }catch(e){ console.warn('[ideas] ahead', e); }
    // none for a kind of room the home doesn't have (a sofa they said yes to, in a kitchen-only home)
    const have=new Set(layer.find('.room').map(r=>r.getAttr('rtype')).filter(Boolean));
    return out.filter(x=>!(x.types||[]).length || x.types.some(t=>have.has(t)) || (x.rooms||[]).length);
  }
  // the kind of room a piece they said yes to goes in, by its name
  function typesOf(name){ const n=String(name||'').toLowerCase();
    if(/dining/.test(n)) return ['dining', 'living'];
    if(/\bbed\b|bedside|wardrobe|dresser|nightstand|study/.test(n)) return ['bedroom'];
    if(/sofa|chair|lounge|recliner|coffee|centre table|center table|\btv\b|ottoman|pouf|bookshel|console|rug/.test(n)) return ['living'];
    if(/kitchen|fridge|microwave|chimney|hob|sink/.test(n)) return ['kitchen'];
    return []; }
  // the room selected on the canvas, or the room of the unit selected: its ideas first, the rest behind one line (PD,
  // 12 Dec 2026: "I have this fixed living room recommendation here in this flow, whereas I'm in the kitchen again")
  function focusRoom(){ if(typeof selected==='undefined' || !selected || !selected.getAttr) return null;
    if(selected.hasName && selected.hasName('room')) return selected; return typeof roomOf==='function' ? roomOf(selected) || null : null; }
  const forRoom=(x, R)=>{ const lab=R.getAttr('roomLabel'), rt=R.getAttr('rtype'); return (x.rooms||[]).includes(lab) || (x.types||[]).includes(rt); };
  function tvWalls(out, fits){
    const LV=layer.find('.room').filter(r=>r.getAttr('rtype')==='living');
    const role=g=>((MODULES[g.getAttr('modType')]||{}).hl||{}).role||'';
    const unit=layer.find('.modular').find(g=>LV.includes(roomOf(g)) && /^tv(Base|Console|Hanging|Float|Composite)?$|^tv(Console|Hanging|Float|Base)/.test(role(g)) && !/Panel$/.test(role(g)));
    if(!unit || !window.HL_TV_WALL_PRESET) return;
    const R=roomOf(unit), SIDE={0:'T',180:'B',270:'L',90:'R'}, sd=SIDE[((Math.round(unit.rotation())%360)+360)%360];
    const [a,b]=typeof longestClearOnSide==='function' ? longestClearOnSide(R, sd) : [0, 0], room=(b-a)/FT*304.8;
    const laid=new Set(layer.find('.modular').map(g=>((MODULES[g.getAttr('modType')]||{}).hl||{}).code).filter(Boolean));
    const P=((typeof HL_CATALOGUE!=='undefined' ? HL_CATALOGUE.items : [])||[]).filter(x=>x.preset && x.role==='tvWall' && !x.closed && (x.w_mm||0)<=room-200
      && !(x.parts||[]).every(p=>laid.has(p.code))).sort((x,y)=>(x.price||0)-(y.price||0)).slice(0, 2);
    // its short name before the colon (else before the first comma), what it is made of after
    const split=n=>{ const i=n.indexOf(':'), j=n.indexOf(','), k=i>0 ? i : j>0 ? j : -1; return k>0 ? [n.slice(0,k).trim(), n.slice(k+1).trim()] : [n, '']; };
    P.forEach(x=>{ let [t, rest]=split(x.name); if(/^tv wall$/i.test(t)){ const r2=split(rest); t='TV wall: '+r2[0]; rest=r2[1]; }
      out.push({ rooms:[R.getAttr('roomLabel')], types:['living'], kind:'From the catalogue', title:t.replace(/^./, c=>c.toUpperCase()), why:`${rest ? rest.replace(/^./, c=>c.toUpperCase())+'. ' : ''}${x.w_mm} mm wide; the ${R.getAttr('roomLabel')||'living room'}'s TV wall has ${Math.round(room)} mm clear`,
      cost:x.price||null, note:x.price ? fits(x.price) : '', btn:'Try', go:()=>tryOption(t, ()=>HL_TV_WALL_PRESET(x.code, R, true)) }); });
  }
  async function aheadOn(out, P){
    if(!(window.SCAhead && SCAhead.made)) return;
    const d=await SCAhead.made(SCAhead.planId()); if(!d || d.stamp!==SCAhead.stamp()) return;
    const ps=SCAhead.planSig(), mine=SCAhead.briefSig(typeof currentCustomer!=='undefined' ? currentCustomer : null);
    (d.designs||[]).filter(x=>x.planSig===ps && x.briefSig!==mine && x.from==='brief').slice(0, 3).forEach(x=>out.push({ kind:'On this plan', title:`${x.label}'s design`,
      why:`${x.units} units, made by the rules for their brief`, cost:x.payable, rel:(d.made||{}).release, note:`${x.payable>=P ? '+' : '−'}${lakh(Math.abs(x.payable-P))} on this design`, btn:'Try',
      go:()=>tryOption(`${x.label}'s design`, ()=>{ if(typeof clearDesign==='function') clearDesign(); SCHomes.rebuildDesign({ design:x.design, notes:x.notes||[] }); }) }));   // laid at the prices it was made with (js/kept_prices.js)
  }

  /* ---------------- the card ---------------- */
  let all=false, others=false, lastFocus=null;
  async function paint(){
    const side=document.querySelector('.ed-side'); if(!side) return;
    let sec=document.getElementById('scIdeas');
    if(!open()){ if(sec) sec.remove(); return; }
    if(!sec){ sec=document.createElement('div'); sec.className='side-sec'; sec.id='scIdeas';
      const after=[...side.querySelectorAll('.side-sec')].find(s=>/this home/i.test((s.querySelector('.side-h')||{}).textContent||''));
      if(after && after.nextSibling) side.insertBefore(sec, after.nextSibling); else side.appendChild(sec); }
    const R=focusRoom(); if(R!==lastFocus){ lastFocus=R; others=false; }
    const L0=await collect(), mine=R ? L0.filter(x=>forRoom(x, R)) : L0, rest=L0.length-mine.length;
    // a room with no ideas of its own: one line, the rest a click away
    if(R && !mine.length && !others){
      sec.innerHTML=`<div class="side-h" style="display:flex;justify-content:space-between;margin-bottom:0"><span>Ideas for the ${esc((R.getAttr('roomLabel')||'room').toLowerCase())}</span>${rest ? `<button data-others style="border:none;background:none;padding:0;font:800 11px var(--font);color:var(--royal);cursor:pointer;text-transform:none;letter-spacing:0">None · ${rest} for other rooms ▸</button>` : '<span style="text-transform:none;letter-spacing:0;font-weight:700">None</span>'}</div>`;
      const o=sec.querySelector('[data-others]'); if(o) o.onclick=()=>{ others=true; paint(); };
      return; }
    const L=R && !others ? mine : L0, show=all ? L : L.slice(0, 5);
    sec.innerHTML=`<div class="side-h" style="display:flex;justify-content:space-between"><span>${R && !others ? `Ideas for the ${esc((R.getAttr('roomLabel')||'room').toLowerCase())}` : 'Ideas for this home'}</span><span style="color:var(--royal)">${L.length || ''}</span></div>
      ${R && !others && rest ? `<button data-others style="margin:-6px 0 8px;border:none;background:none;padding:0;font:800 11px var(--font);color:var(--royal);cursor:pointer">${rest} for other rooms ▸</button>` : ''}
      ${L.length ? '' : '<div style="font-size:12px;color:var(--grey);line-height:1.5">Nothing the rules would add. Ask Claude for ideas, or change anything on the canvas.</div>'}
      <div style="display:grid;gap:8px">${show.map((x,i)=>`<div style="border:1px solid var(--line-soft);border-radius:11px;padding:8px 10px;display:grid;grid-template-columns:1fr auto;gap:2px 8px;align-items:center">
        <div style="font:800 10px var(--font);color:var(--grey);text-transform:uppercase;letter-spacing:.06em">${esc(x.kind)}</div>
        <button data-i="${i}" style="grid-row:span 3;border:1px solid #cfd8e8;background:#fff;border-radius:9px;padding:6px 10px;font:800 11.5px var(--font);color:var(--royal);cursor:pointer;white-space:nowrap">${esc(x.btn)}</button>
        <div style="font:800 12.5px var(--font);color:var(--ink);line-height:1.35">${esc(x.title)}</div>
        <div style="font-size:11.5px;color:var(--grey);line-height:1.4">${esc(x.why)}${x.cost ? ` · <b style="color:var(--ink)">${lakh(x.cost)}</b>${x.rel!=null ? ` on release ${esc(String(x.rel))}` : ''}` : ''}${x.note ? ` · ${esc(x.note)}` : ''}</div></div>`).join('')}</div>
      ${L.some(x=>x.cost && x.rel==null) && window.SCKeep ? `<div style="font-size:11px;color:var(--grey);margin-top:6px">Prices: ${esc(SCKeep.label())}</div>` : ''}
      ${L.length>5 ? `<button data-more style="margin-top:8px;border:none;background:none;padding:0;font:800 12px var(--font);color:var(--royal);cursor:pointer">${all ? 'Fewer' : `All ${L.length} ideas`}</button>` : ''}
      <button data-ask style="margin-top:10px;width:100%;border:1px dashed #cfd8e8;background:var(--warm);border-radius:10px;padding:8px;font:800 12px var(--font);color:var(--royal);cursor:pointer">Ask Claude for more ideas</button>`;
    sec.querySelectorAll('[data-i]').forEach(b=>b.onclick=()=>show[+b.dataset.i].go());
    const m=sec.querySelector('[data-more]'); if(m) m.onclick=()=>{ all=!all; paint(); };
    const o=sec.querySelector('[data-others]'); if(o) o.onclick=()=>{ others=true; paint(); };
    sec.querySelector('[data-ask]').onclick=ask;
  }
  // Claude, on demand: the design chat with the ask, its answers as edits to apply or not
  function ask(){
    if(!window.SCChat){ toast('The design chat is not on this page.'); return; }
    SCChat.open();
    SCChat.send(`Suggest three ideas for this home that would delight this customer${budget() ? ` and stay within the ${lakh(budget())} budget` : ''}: for each, what it adds, where, and what it costs. Make them edits I can apply.`);
  }
  let t=null; const soon=ms=>{ clearTimeout(t); t=setTimeout(()=>paint().catch(e=>console.warn('[ideas]', e)), ms||1200); };
  const _sum=window.updateSummary; if(typeof _sum==='function') window.updateSummary=function(){ const r=_sum.apply(this, arguments); soon(); return r; };
  document.addEventListener('sc:home', ()=>soon(800));
  // and as the selection moves to another room
  const _rp=window.renderProps; if(typeof _rp==='function') window.renderProps=function(){ const r=_rp.apply(this, arguments); try{ if(focusRoom()!==lastFocus) soon(120); }catch(e){} return r; };
  window.SCIdeas={ paint, collect, ask };
})();
