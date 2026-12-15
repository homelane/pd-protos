/* ===================== SpaceCraft Canvas: the wall's schedule, in the one-wall view =====================
   PD, 14 Dec 2026, of the one-wall view (js/wall_view.js): "let's get the detail to extreme levels, all of it covered. This
   also covers smaller items like handles, and we also need to cover the facade and the finish, the laminates, etc., for the
   wardrobes, kitchen, TV unit, everything."

   Beside the wall, the wall's schedule, as a site drawing has it, for every kind of unit on it (kitchen, wardrobe, TV unit,
   vanity, a piece of furniture):
     - on the wall, each unit's tag, the same as the PM's drawings (js/drawings_export.js SCDrawings.extract: K-01, MB-01)
     - at the top, what the wall is made of: each finish (its swatch, shade name, finish, HomeLane code, maker, surface) with
       the units in it, the front types and the handles, each with its count. "Change" on a finish opens the finish library
       (js/finish_library.js) on exactly those units; "Every unit on this wall" on all of them
     - then unit by unit: its tag, name and size; its front type (js/front_picker.js); its finish; its handle (Gola, a
       G-profile, push to open, or the bar its catalogue unit is built with, by size and count); its fittings (hinges, drawer
       runners, lifts, by make and model where SKU Creator names them); its carcass board
     - a row in hand lights its unit on the wall; a click on it picks the unit, and its card has every control it takes
       (a kitchen unit's size, layout, opening, front and finish: js/unit_card.js; a TV wall's parts: js/tv_wall_edit3d.js)
   ☰ on the wall's bar shows or hides it; the wall is framed in the room left beside it. Nothing here is priced on its own:
   the finish library says what a change does to the price. SCWallDetail.overlay() is wall_view's, each frame. */
(function(){
  if(typeof THREE==='undefined' || window.SC_HEADLESS) return;
  const esc=s=>String(s==null ? '' : s).replace(/[&<>"']/g, c=>({ '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;' }[c]));
  const WV=()=>window.SCWallView;
  const locked=()=>!!(window.SCLock && SCLock.locked());
  const defOf=n=>(typeof MODULES!=='undefined' && MODULES[n.getAttr('modType')]) || {};
  const libOf=F=>F && F.lib && window.SCFinishes ? (SCFinishes.library().find(f=>f.code===F.lib) || null) : null;
  const PANEL=330;
  let el=null, lastR=0, shown=true, tags={}, recs={}, tagSig='', sig='', hover=null, W=null;

  /* ---------------- what each unit is ---------------- */
  // the PM's tags and the drawing's reading of each unit (its front: shutters, drawers, glass, handleless, push), by uid
  function readTags(){
    tags={}; recs={}; if(!window.SCDrawings || !SCDrawings.extract) return;
    try{ (SCDrawings.extract().rooms||[]).forEach(r=>(r.units||[]).forEach(u=>{ if(u.uid){ tags[u.uid]=u.tag; recs[u.uid]=u; } })); }catch(e){ console.warn('[wall detail] tags', e); }
  }
  const SKIP=/minifix|dowel|screw|leg\b|adjustable leg|skirting|fixing|pin|cam\b|connector|bracket|handle|knob|gola|profile/i;
  const FIT=/hinge|channel|runner|drawer|tandem|lift|pull.?out|basket|damper|sliding|track|carousel|corner/i;
  function handleOf(n, rec){
    const h=defOf(n).hl||{}, f=(rec && rec.front)||{}, name=(h.name||defOf(n).n||'');
    if(f.handleless || /gola/i.test(name) || /^gola/i.test(h.role||'')) return { k:'gola', t:/g.?profile/i.test(name) ? 'G-profile, handleless' : 'Gola channel, handleless' };
    if(f.push || n.getAttr('push')) return { k:'push', t:'Push to open, no handle' };
    const L=(h.bom||[]).filter(l=>l[0]==='Hardware' && /handle|knob/i.test(l[1]));
    if(L.length) return { k:/knob/i.test(L[0][1]) ? 'knob' : 'bar', t:L.map(l=>`${l[1]}${+l[2]>1 ? ' ×'+(+l[2]) : ''}`).join(', ') };
    if(/channel \(G|handleless/i.test(h.materials||'')) return { k:'gola', t:'Handleless channel' };
    return null;
  }
  // a model as the module library writes it ("ONSYS 25MM SOFTCLOSE 0 CRANK HINGE-90+MOUNTING PLATE"), in plain words
  // (as the material deck says it, js/material_deck.js)
  const tidy=s=>{ let t=String(s||'').trim(); if(t===t.toUpperCase()) t=t.toLowerCase().replace(/^\w/, c=>c.toUpperCase());
    return t.replace(/\s+-\s+/g, ', ').replace(/-(\d)/g, ' $1').replace(/\bkgs\b/gi, 'kg').replace(/(\d)\s*(mm|kg)\b/gi, (m, d, u)=>`${d} ${u.toLowerCase()}`)
      .replace(/\bsoft\s?close\b/gi, 'soft-close').replace(/\+/g, ' and ').replace(/\s+/g, ' ').trim(); };
  const kindOf=t=>/hinge/i.test(t) ? 'hinge' : /runner|channel|drawer|tandem/i.test(t) ? 'runner' : /lift/i.test(t) ? 'lift' : t;
  // by make and model where SKU Creator names them, else as the unit is priced (its BOM), never the same kind twice
  function fittingsOf(n){
    const h=defOf(n).hl||{}, out=[], done=new Set();
    (h.fittings||[]).forEach(f=>{ if(!f.model) return; done.add(kindOf(`${f.component||''} ${f.model}`)); const m=tidy(f.model).replace(new RegExp('^'+(f.make||'@@')+'\\s*', 'i'), ''); out.push(`${f.make ? f.make+' ' : ''}${m}`); });
    (h.bom||[]).forEach(l=>{ if(l[0]==='Hardware' && FIT.test(l[1]) && !SKIP.test(l[1]) && !done.has(kindOf(l[1]))) out.push(`${l[1]}${+l[2]>1 ? ' ×'+(+l[2]) : ''}`); });
    return [...new Set(out)];
  }
  const carcassOf=n=>(((defOf(n).hl||{}).materials||'').match(/Carcass:\s*([^·]+)/)||[])[1] || '';
  function frontOf(n){
    if(!window.SCFrontPicker || !defOf(n).hl) return '';
    let t=null; try{ t=SCFrontPicker.typeNow(n); }catch(e){}
    const L=t && SCFrontPicker.LOOK && SCFrontPicker.LOOK[t]; return L ? `${L[0]} (${L[1]})` : '';
  }
  // one line of the schedule a unit
  function rowOf(u){
    const n=u.n, d=defOf(n), uid=n.getAttr('uid'), rec=recs[uid]||{}, F=(typeof FINISHES!=='undefined' && FINISHES[n.getAttr('finish')]) || {}, L=libOf(F);
    const wmm=rec.w || Math.round((u.a1-u.a0)*304.8), hmm=rec.h || Math.round((u.h||0)*304.8), dmm=rec.d || Math.round((u.depth||0)*304.8);
    const filler=/filler|side panel|skirting|plinth|counter/i.test(d.n||'') || rec.kind==='filler' || rec.kind==='top';
    return { n, uid, tag:tags[uid] || '', name:(d.hl && d.hl.name) || d.n || n.getAttr('skuName') || u.name || 'Piece', size:`${wmm} × ${hmm}${dmm ? ' × '+dmm : ''} mm`,
      modular:u.modular, F, L, fk:n.getAttr('finish')||'', front:u.modular && !filler ? frontOf(n) : '', handle:u.modular && !filler ? handleOf(n, rec) : null,
      fits:u.modular ? fittingsOf(n) : [], carcass:u.modular ? carcassOf(n) : '', paintable:!!(u.modular && d.hl && d.d2!=='hlslab' && !['hob','sink','chimney','hlcurtain'].includes(d.d2)),
      price:n.getAttr('price')||0, accepted:n.getAttr('accepted'), prop:n.getAttr('prop') };
  }
  const swatch=(F, L)=>{ const bg=L && L.tex ? `${esc(F.col||'#ccc')} url('${esc(L.tex)}') center/cover` : esc(F.col||'#ddd'); return `<span class="wd-sw" style="background:${bg}"></span>`; };
  const finishLine=(F, L)=>L ? [L.name, L.finish_name||L.finish, L.hl_code, L.vendor, L.surface].filter(Boolean).join(' · ') : (F.n || '');

  /* ---------------- the panel ---------------- */
  const CSS=`
  .wd-p{ position:absolute; left:12px; top:54px; bottom:64px; width:${PANEL-24}px; z-index:4; background:rgba(255,255,255,.97); border:1px solid #dfe3eb; border-radius:12px; box-shadow:0 10px 28px -14px rgba(20,30,60,.45); font:12px Lato,Arial; color:#1b2230; display:none; flex-direction:column; overflow:hidden; }
  .wd-p .wd-h{ padding:10px 12px 8px; border-bottom:1px solid #eef0f4; } .wd-p .wd-h b{ font-size:13.5px; color:#284180; display:block; } .wd-p .wd-h small{ color:#646363; font-size:11.5px; }
  .wd-p .wd-b{ overflow:auto; flex:1; }
  .wd-p .wd-sec{ padding:8px 12px 4px; font-size:10.5px; font-weight:800; letter-spacing:.06em; text-transform:uppercase; color:#646363; }
  .wd-p .wd-g{ display:flex; align-items:center; gap:8px; padding:5px 12px; }
  .wd-p .wd-g .wd-n{ flex:1; min-width:0; line-height:1.35; } .wd-p .wd-g .wd-n b{ display:block; font-size:12px; } .wd-p .wd-g .wd-n small{ display:block; color:#646363; font-size:11px; }
  .wd-p .wd-sw{ width:30px; height:30px; border-radius:6px; flex:none; border:1px solid rgba(0,0,0,.1); display:inline-block; }
  .wd-p .wd-c{ border:1px solid #284180; background:#fff; color:#284180; border-radius:7px; padding:4px 8px; font:700 11px Lato,Arial; cursor:pointer; flex:none; }
  .wd-p .wd-c:disabled{ opacity:.4; cursor:default; }
  .wd-p .wd-all{ margin:4px 12px 8px; width:calc(100% - 24px); border:none; background:#284180; color:#fff; border-radius:8px; padding:7px 10px; font:700 12px Lato,Arial; cursor:pointer; text-align:left; }
  .wd-p .wd-all:disabled{ opacity:.4; cursor:default; }
  .wd-p .wd-chips{ display:flex; flex-wrap:wrap; gap:5px; padding:2px 12px 6px; } .wd-p .wd-chips span{ background:#f1f3f7; border-radius:10px; padding:3px 8px; font-size:11px; }
  .wd-p .wd-u{ border-top:1px solid #eef0f4; padding:8px 12px; cursor:pointer; } .wd-p .wd-u:hover, .wd-p .wd-u.on{ background:#f5f8fe; }
  .wd-p .wd-u .wd-t{ display:flex; align-items:baseline; gap:7px; } .wd-p .wd-u .wd-t b{ font-size:12.5px; flex:1; min-width:0; } .wd-p .wd-u .wd-t i{ font-style:normal; color:#646363; font-size:11px; white-space:nowrap; }
  .wd-p .wd-tag{ display:inline-block; min-width:34px; text-align:center; background:#284180; color:#fff; border-radius:5px; padding:1px 5px; font:800 10.5px Lato,Arial; flex:none; }
  .wd-p .wd-k{ display:grid; grid-template-columns:62px 1fr; gap:2px 8px; margin-top:5px; font-size:11.3px; line-height:1.35; } .wd-p .wd-k span:nth-child(odd){ color:#646363; }
  .wd-p .wd-k .wd-fin{ display:flex; gap:6px; align-items:center; } .wd-p .wd-k .wd-fin .wd-sw{ width:16px; height:16px; border-radius:4px; }
  .wd-p .wd-none{ padding:14px 12px; color:#646363; line-height:1.5; }`;
  function mount(){
    const box=WV() && WV().box && WV().box(); if(!box) return null;
    if(!document.getElementById('wdCss')){ const st=document.createElement('style'); st.id='wdCss'; st.textContent=CSS; document.head.appendChild(st); }
    if(!el || !box.contains(el)){ el=document.createElement('div'); el.className='wd-p'; box.appendChild(el);
      ['click', 'pointerdown', 'pointerup', 'mousedown', 'mouseup', 'dblclick', 'wheel'].forEach(ev=>el.addEventListener(ev, e=>e.stopPropagation()));
      el.addEventListener('click', onClick);
      el.addEventListener('mouseover', e=>{ const r=e.target.closest('[data-wdu]'); hover=r ? r.dataset.wdu : null; });
      el.addEventListener('mouseleave', ()=>{ hover=null; }); }
    return el;
  }
  function toggleBtn(){
    const bar=document.querySelector('.wv-bar'); if(!bar || bar.querySelector('[data-wdt]')) return;
    const b=document.createElement('button'); b.dataset.wdt='1'; b.title='The wall unit by unit: fronts, finishes, handles, fittings'; b.textContent='☰ Details';
    b.style.cssText='border:1px solid #284180;border-radius:7px;height:28px;padding:0 9px;cursor:pointer;font:700 12px Lato,Arial';
    b.onclick=e=>{ e.stopPropagation(); shown=!shown; render(true); };
    bar.insertBefore(b, bar.firstChild);
  }
  function groups(rows){
    const fin=new Map(), fr=new Map(), hd=new Map();
    rows.forEach(r=>{ if(r.paintable && r.fk){ const g=fin.get(r.fk) || { F:r.F, L:r.L, rows:[] }; g.rows.push(r); fin.set(r.fk, g); }
      if(r.front) fr.set(r.front, (fr.get(r.front)||0)+1);
      if(r.handle) hd.set(r.handle.t, (hd.get(r.handle.t)||0)+1); });
    return { fin:[...fin.values()].sort((a, b)=>b.rows.length-a.rows.length), fr:[...fr], hd:[...hd] };
  }
  let rows=[];
  function render(force){
    const wv=WV(); W=wv && wv.active() ? wv.current() : null;
    if(!W){ if(el) el.style.display='none'; if(wv) wv.pad(0); return; }
    if(!mount()) return; toggleBtn();
    const tb=document.querySelector('.wv-bar [data-wdt]'); if(tb){ tb.style.background=shown ? '#284180' : '#fff'; tb.style.color=shown ? '#fff' : '#284180'; }
    if(!shown){ el.style.display='none'; wv.pad(0); return; }
    el.style.display='flex'; wv.pad(PANEL);
    // below the selection trail (js/select_trail.js), which sits at the top left of the view
    { const tr=document.getElementById('scTrail'), bx=wv.box(), bt=bx.getBoundingClientRect(); el.style.top=Math.max(54, tr && tr.offsetParent ? tr.getBoundingClientRect().bottom-bt.top+8 : 54)+'px'; }
    const U=wv.units(), uids=U.map(u=>u.n.getAttr('uid')).join(',');
    if(uids!==tagSig || force){ readTags(); tagSig=uids; }
    rows=U.map(rowOf);
    const s=W.id+'|'+rows.map(r=>[r.uid, r.fk, r.front, r.handle && r.handle.t, r.size, Math.round(r.price)].join(':')).join('|')+'|'+(locked() ? 1 : 0);
    if(s===sig && !force) return; sig=s;
    const G=groups(rows), lk=locked(), paintable=rows.filter(r=>r.paintable);
    const len=(W.len*304.8/1000).toFixed(2);
    let h=`<div class="wd-h"><b>${esc(W.label)}: ${esc(W.kind.n)}</b><small>${len} m wall · ${rows.length} piece${rows.length===1 ? '' : 's'} · tags as on the site drawings</small></div><div class="wd-b">`;
    if(!rows.length) h+=`<div class="wd-none">Nothing stands on this wall yet. Add a unit in the plan, or pick another wall from the list.</div>`;
    if(G.fin.length){
      h+=`<div class="wd-sec">Finishes on this wall</div>`;
      h+=G.fin.map((g, i)=>`<div class="wd-g">${swatch(g.F, g.L)}<span class="wd-n"><b>${esc(g.L ? g.L.name : g.F.n || 'Its own finish')}</b><small>${esc(finishLine(g.F, g.L).replace(/^[^·]*·\s*/, ''))}${g.L ? '' : ''} · ${g.rows.map(r=>r.tag).filter(Boolean).join(', ') || g.rows.length+' units'}</small></span><button class="wd-c" data-wdf="${i}" ${lk ? 'disabled' : ''} title="Change this finish on these ${g.rows.length} unit${g.rows.length>1?'s':''}: the finish library, every shade">Change</button></div>`).join('');
      h+=`<button class="wd-all" data-wdall ${lk || !paintable.length ? 'disabled' : ''}>One finish on every unit of this wall · ${paintable.length}</button>`;
    }
    if(G.fr.length) h+=`<div class="wd-sec">Fronts</div><div class="wd-chips">${G.fr.map(([t, c])=>`<span>${esc(t)} · ${c}</span>`).join('')}</div>`;
    if(G.hd.length) h+=`<div class="wd-sec">Handles</div><div class="wd-chips">${G.hd.map(([t, c])=>`<span>${esc(t)} · ${c}</span>`).join('')}</div>`;
    if(rows.length) h+=`<div class="wd-sec">Unit by unit, left to right</div>`;
    const selN=typeof selected!=='undefined' ? selected : null;
    h+=rows.map(r=>{ const k=[];
      if(r.front) k.push(['Front', esc(r.front)]);
      if(r.fk && (r.F.n || r.L)) k.push(['Finish', `<span class="wd-fin">${swatch(r.F, r.L)}<span>${esc(finishLine(r.F, r.L))}</span></span>`]);
      if(r.handle) k.push(['Handle', esc(r.handle.t)]);
      if(r.fits.length) k.push(['Fittings', esc(r.fits.join(', '))]);
      if(r.carcass) k.push(['Carcass', esc(r.carcass.trim())]);
      if(!r.modular) k.push(['In quote', r.prop && !r.accepted ? 'Styling, not quoted' : r.accepted ? 'Yes' : 'An option, not in the price']);
      return `<div class="wd-u ${selN===r.n ? 'on' : ''}" data-wdu="${esc(r.uid)}"><div class="wd-t">${r.tag ? `<span class="wd-tag">${esc(r.tag)}</span>` : ''}<b>${esc(r.name)}</b><i>${esc(r.size)}</i></div>${k.length ? `<div class="wd-k">${k.map(([a, b])=>`<span>${a}</span><span>${b}</span>`).join('')}</div>` : ''}</div>`; }).join('');
    h+='</div>';
    el.innerHTML=h; el._groups=G;
  }
  function onClick(e){
    const f=e.target.closest('[data-wdf]'), all=e.target.closest('[data-wdall]'), u=e.target.closest('[data-wdu]');
    if(f && !f.disabled){ const g=(el._groups||{ fin:[] }).fin[+f.dataset.wdf]; if(!g || !window.SCFinishes) return;
      SCFinishes.open({ units:g.rows.map(r=>r.n), label:`This wall: ${g.rows.map(r=>r.tag).filter(Boolean).join(', ') || g.rows.length+' units'}`, finish:g.F.lib, fam:g.L && g.L.finish }); return; }
    if(all && !all.disabled){ const U=rows.filter(r=>r.paintable).map(r=>r.n); if(U.length && window.SCFinishes) SCFinishes.open({ units:U, label:`This wall: all ${U.length} units` }); return; }
    if(u){ const r=rows.find(x=>x.uid===u.dataset.wdu); if(!r || !r.n.getLayer()) return;
      if(window.SCSelect && SCSelect.part && SCSelect.part()) SCSelect.clear();
      selectNode(r.n); if(typeof renderProps==='function') renderProps(); if(window.SC3DEdit) SC3DEdit.show(); render(true); }
  }

  /* ---------------- on the wall: each unit's tag ---------------- */
  function overlay(U, P, T){
    const now=performance.now(); if(now-lastR>400){ lastR=now; render(false); }   // a change made on the card, the plan or Ctrl+Z reaches the list
    const selN=typeof selected!=='undefined' ? selected : null;
    let g='';
    U.forEach(u=>{ const uid=u.n.getAttr('uid'), tag=tags[uid]; if(!tag) return;
      const t0=Math.min(T(u.a0), T(u.a1)), t1=Math.max(T(u.a0), T(u.a1)), y=Math.max(0, u.y0), h=u.h||1;
      if((t1-t0)<0.35) return;                                       // a filler too thin to carry its tag: it is in the list
      const p=P((t0+t1)/2, y+h*0.5), on=hover===uid || selN===u.n, w=tag.length*6.6+10;
      if(on){ const a=P(t0, y), b=P(t1, y+h); g+=`<rect x="${Math.min(a.x, b.x)}" y="${Math.min(a.y, b.y)}" width="${Math.abs(b.x-a.x)}" height="${Math.abs(b.y-a.y)}" fill="rgba(231,28,36,.08)" stroke="#E71C24" stroke-width="2" rx="2"/>`; }
      g+=`<rect x="${p.x-w/2}" y="${p.y-9}" width="${w}" height="18" rx="5" fill="${on ? '#E71C24' : '#284180'}" opacity=".93"/><text x="${p.x}" y="${p.y+4}" text-anchor="middle" font-size="11" font-weight="800" fill="#fff" font-family="Lato,Arial">${esc(tag)}</text>`; });
    return g;
  }
  window.addEventListener('sc:wallview', e=>{ if(!e.detail.on){ W=null; sig=''; if(el) el.style.display='none'; } else { sig=''; tagSig=''; render(true); } });
  window.SCWallDetail={ overlay, render, rows:()=>rows };
})();
