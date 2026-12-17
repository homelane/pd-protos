/* ===================== SpaceCraft v3: services, the whole home on one panel (PD, 14 Dec 2026) =====================
   PD: "start working on the false ceiling capabilities. We also want to add some other widgets, like painting and more.
   The idea is that we should be able to get the modular, as well as the non-modular and the services component, all
   done through the same interface. Once the thing is closed, we're able to get the complete quote for people, and all
   of that happens seamlessly."

   One panel over the page, from the left rail's Services: every room, and for each its false ceiling (the catalogue's
   designs, priced for that room), its wall paint, its feature-wall wallpaper, its lighting and its electrical. Each line
   is Off, an Option (listed with the additional options, outside the price) or In quote, as on the room's own panel,
   through the same calls (setRoomService, SCFinder.add, HL_CEILING_PRICE), so the quote, the lock and the quotation are
   the ones the rest of the canvas uses. The false ceiling tab also shows the ceilings on the plan (a reflected ceiling
   view, dashed): the band, raft, steps or circle of each, as the walkthrough draws them (js/hl_complete.js).
   Nothing here prices anything itself. */
(function(){
  if(window.SC_HEADLESS || typeof document==='undefined') return;
  const esc=s=>String(s==null?'':s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const inr=n=>'₹'+Math.round(Math.abs(n||0)).toLocaleString('en-IN');
  const F=()=>(typeof FT!=='undefined' ? FT : 26);
  const locked=()=>!!(window.SCLock && SCLock.locked());
  const LAYOUT_N={ peripheral:'Peripheral cove', island:'Island raft', stepped:'Two steps', round:'Round cove' };
  const TABS=[['ceiling', 'False ceiling'], ['paint', 'Paint'], ['wallpaper', 'Wallpaper'], ['power', 'Lighting and electrical']];
  let box=null, tab='ceiling', rcp=false, rcpLayer=null;

  // the rooms with walls, one row a name (a room drawn in parts is one row), the living rooms and bedrooms first
  const ORDER={ living:0, bed:1, dress:2, vestibule:3, kitchen:4, study:5 };
  function rooms(){ const seen=new Map();
    layer.find('.room').filter(r=>r.getAttr('rtype')!=='balcony' && !/toilet|powder|bath/.test(r.getAttr('rtype')||'')).forEach(r=>{ const l=r.getAttr('roomLabel')||'Room'; if(!seen.has(l)) seen.set(l, []); seen.get(l).push(r); });
    return [...seen.entries()].map(([label, parts])=>({ label, parts, r:parts.slice().sort((a,b)=>b.width()*b.height()-a.width()*a.height())[0] }))
      .sort((a,b)=>(ORDER[a.r.getAttr('rtype')] ?? 9)-(ORDER[b.r.getAttr('rtype')] ?? 9) || a.label.localeCompare(b.label)); }
  // for the false ceiling, the rooms that share one (a living and dining open to each other, a room drawn in parts): one row
  function ceilingRooms(){ const out=[], used=new Set();
    rooms().forEach(R=>{ if(used.has(R.label)) return; const space=window.HL_FC_PARTS ? HL_FC_PARTS(R.r) : [R.r];
      const mates=rooms().filter(X=>!used.has(X.label) && X.parts.some(p=>space.includes(p)));
      if(!mates.length) mates.push(R); mates.forEach(X=>used.add(X.label));
      const parts=[...new Set([].concat(...mates.map(X=>X.parts)))];
      out.push({ label:mates.map(X=>X.label).join(' + '), parts, r:parts.slice().sort((a,b)=>b.width()*b.height()-a.width()*a.height())[0] }); });
    return out; }
  const state=(r, k)=>(r.getAttr('services')||{})[k] ? 'quote' : (r.getAttr('optServices')||{})[k] ? 'option' : 'off';
  const cost=(R, k)=>R.parts.reduce((s, p)=>s+(typeof roomServiceCost==='function' ? roomServiceCost(p, k) : 0), 0);
  const area=R=>Math.round(R.parts.reduce((s, p)=>s+p.width()*p.height(), 0)/(F()*F()));
  // the catalogue's ceilings, one a layout (twins in the catalogue share a layout and a price)
  const designs=()=>{ const seen=new Set(); return (window.HL_CEILINGS||[]).filter(c=>!seen.has(c.layout) && seen.add(c.layout)); };
  const layoutOf=R=>{ const c=window.HL_CEILING_OF && HL_CEILING_OF(R.r.getAttr('ceilingSku')); return c ? c.layout : null; };

  function set(R, k, st){ if(locked()){ toast('The quotation is locked: unlock it to change the services.'); return; }
    R.parts.forEach(p=>setRoomService(k, st, p)); after(); }
  function ceiling(R, id){ if(locked()){ toast('The quotation is locked: unlock it to change the services.'); return; }
    if(!id){ R.parts.forEach(p=>setRoomService('falseCeiling', 'off', p)); after(); return; }
    const was=state(R.r, 'falseCeiling');
    R.parts.forEach(p=>p.setAttr('ceilingSku', id));
    R.parts.forEach(p=>setRoomService('falseCeiling', was==='option' ? 'option' : 'quote', p)); after(); }
  function surface(R, key){ if(locked()){ toast('The quotation is locked: unlock it to change the services.'); return; }
    const was=typeof selected!=='undefined' ? selected : null;
    R.parts.forEach(p=>{ if(window.SCFinder) SCFinder.add(key, { room:p, quiet:true }); });
    if(typeof selectNode==='function') selectNode(was && was.getLayer && was.getLayer() ? was : null); after(); }
  function after(){ if(typeof updateSummary==='function') updateSummary(); if(typeof refresh3DIfActive==='function') refresh3DIfActive();
    if(typeof renderProps==='function') renderProps(); if(window.SCHomes && SCHomes.changed) SCHomes.changed(); paint(); drawRcp(); }
  const toast=h=>{ if(window.SCHomes && SCHomes.toast) SCHomes.toast(h, 4000); };

  const seg=(R, k)=>{ const st=state(R.r, k), b=(v, t)=>`<button data-sv="st" data-k="${k}" data-v="${v}" class="${st===v ? 'on' : ''}">${t}</button>`;
    return `<span class="sv-seg">${b('off', 'Off')}${b('option', 'Option')}${b('quote', 'In quote')}</span>`; };
  const priceOf=(R, k)=>{ const st=state(R.r, k); return st==='off' ? '' : `<b class="sv-p${st==='option' ? ' o' : ''}">${inr(cost(R, k))}${st==='option' ? ' option' : ''}</b>`; };

  function body(list){
    if(!list.length) return '<div class="sv-n">Draw the rooms first: services go on their ceilings and walls.</div>';
    if(tab==='ceiling'){ const D=designs();
      if(!D.length) return '<div class="sv-n">This catalogue has no false ceilings.</div>';
      return `<div class="sv-all"><span>Every room</span>${D.map(c=>`<button data-sv="fcall" data-v="${esc(c.id)}">${esc(LAYOUT_N[c.layout]||c.name)}</button>`).join('')}<button data-sv="fcall" data-v="">None</button></div>`
        + list.map((R, i)=>{ const lay=state(R.r, 'falseCeiling')!=='off' ? layoutOf(R) : null;
          return `<div class="sv-r"><div class="sv-h"><b>${esc(R.label)}</b><small>${area(R)} sq ft</small>${lay ? seg(R, 'falseCeiling').replace('<button data-sv="st" data-k="falseCeiling" data-v="off" class="">Off</button>', '') : ''}${priceOf(R, 'falseCeiling')}</div>
            <div class="sv-c">${D.map(c=>`<button data-sv="fc" data-i="${i}" data-v="${esc(c.id)}" class="${lay===c.layout ? 'on' : ''}" title="${esc(c.name)}">${esc(LAYOUT_N[c.layout]||c.name)}<em>${inr(window.HL_FC_PRICE_OF ? HL_FC_PRICE_OF(R.r, c.id) : 0)}</em></button>`).join('')}<button data-sv="fc" data-i="${i}" data-v="" class="${lay ? '' : 'on'}">None</button></div></div>`; }).join('')
        + `<label class="sv-t"><input type="checkbox" data-sv="rcp" ${rcp ? 'checked' : ''}> Show the ceilings on the plan</label>`
        + '<div class="sv-n">Each design is the catalogue\'s, priced at the room\'s size: gypsum, its cove and downlights, painted. A room drawn in parts has one ceiling over them all. Walk through in 3D to see it.</div>'; }
    if(tab==='paint'){ const P=window.SCFinder ? SCFinder.index().filter(e=>e.kind==='surface' && e.group==='Paint') : [];
      const sw=(i, now)=>P.map(e=>`<button data-sv="paint" data-i="${i}" data-v="${esc(e.key)}" class="${now===e.id ? 'on' : ''}" title="${esc(e.name)}" style="background:${e.hex}"></button>`).join('');
      return `<div class="sv-all"><span>Every room</span><span class="sv-sw">${sw(-1, null)}</span></div>`
        + list.map((R, i)=>`<div class="sv-r"><div class="sv-h"><b>${esc(R.label)}</b><small>${esc((P.find(e=>e.id===R.r.getAttr('hlPaint'))||{}).name||'not painted yet')}</small>${seg(R, 'painting')}${priceOf(R, 'painting')}</div>
          <div class="sv-sw">${sw(i, R.r.getAttr('hlPaint'))}</div></div>`).join('')
        + '<div class="sv-n">Putty, primer and two coats on the walls, at the paint\'s catalogue rate; the feature wall\'s wallpaper is left out of it.</div>'; }
    if(tab==='wallpaper'){ const W=window.SCFinder ? SCFinder.index().filter(e=>e.kind==='surface' && e.group==='Wallpaper') : [];
      return list.map((R, i)=>{ const a=R.r.getAttr('accent')||{}, on=state(R.r, 'wallpaper')!=='off', now=on && a.hl;
        return `<div class="sv-r"><div class="sv-h"><b>${esc(R.label)}</b>${on ? seg(R, 'wallpaper') : ''}${priceOf(R, 'wallpaper')}</div>
          <select data-sv="wp" data-i="${i}"><option value="">No wallpaper</option>${W.map(e=>`<option value="${esc(e.key)}" ${now===e.id ? 'selected' : ''}>${esc(e.name.replace(/ wallpaper$/i, ''))} · ${inr(e.price)}/sq ft</option>`).join('')}</select></div>`; }).join('')
        + '<div class="sv-n">On the feature wall: the wall behind the bed, the TV wall\'s or the longest one, to 7 ft.</div>'; }
    return list.map(R=>`<div class="sv-r"><div class="sv-h"><b>${esc(R.label)}</b><small>${area(R)} sq ft</small></div>
      <div class="sv-l"><span>Lighting</span>${seg(R, 'lighting')}${priceOf(R, 'lighting')}</div>
      <div class="sv-l"><span>Electrical</span>${seg(R, 'electrical')}${priceOf(R, 'electrical')}</div></div>`).join('')
      + '<div class="sv-n">The AC, fans and wall lights placed in a room bring their own wiring points into the quote.</div>';
  }
  function totals(list){ let q=0, o=0; list.forEach(R=>['falseCeiling', 'painting', 'wallpaper', 'lighting', 'electrical'].forEach(k=>{ const st=state(R.r, k); if(st==='quote') q+=cost(R, k); else if(st==='option') o+=cost(R, k); })); return { q, o }; }
  let list=[];
  function paint(){ if(!box || box.style.display==='none') return; list=tab==='ceiling' ? ceilingRooms() : rooms(); const t=totals(rooms()), top=box.scrollTop;
    // the header is the quote's own figure (with the wiring points and panels the rooms' lines leave out)
    try{ const q=quoteTotals(); if(q && q.services!=null){ t.q=q.services; if(q.recServicesBreakdown && q.recServicesBreakdown.total!=null) t.o=q.recServicesBreakdown.total; } }catch(e){}
    box.innerHTML=`<div class="sv-hd"><b>Services</b><span>${inr(t.q)} in quote${t.o ? ` · ${inr(t.o)} as options` : ''}</span><button class="sv-x" data-sv="close" title="Close">×</button></div>
      <div class="sv-tabs">${TABS.map(([k, n])=>`<button data-sv="tab" data-v="${k}" class="${tab===k ? 'on' : ''}">${n}</button>`).join('')}</div>
      <div class="sv-b">${locked() ? '<div class="sv-n">The quotation is locked: unlock it to change the services.</div>' : ''}${body(list)}</div>`;
    box.scrollTop=top; }
  function onClick(e){ const b=e.target.closest('[data-sv]'); if(!b || b.tagName==='SELECT') return; const a=b.dataset.sv, R=list[+b.dataset.i];
    if(a==='close'){ box.style.display='none'; return; }
    if(a==='tab'){ tab=b.dataset.v; paint(); return; }
    if(a==='rcp'){ rcp=b.checked; drawRcp(); return; }
    if(a==='st'){ const row=b.closest('.sv-r'), i=[...box.querySelectorAll('.sv-r')].indexOf(row); if(list[i]) set(list[i], b.dataset.k, b.dataset.v); return; }
    if(a==='fc' && R){ ceiling(R, b.dataset.v); return; }
    if(a==='fcall'){ list.forEach(x=>{ if(b.dataset.v) x.parts.forEach(p=>p.setAttr('ceilingSku', b.dataset.v)); x.parts.forEach(p=>setRoomService('falseCeiling', b.dataset.v ? (state(x.r, 'falseCeiling')==='option' ? 'option' : 'quote') : 'off', p)); }); after(); return; }
    if(a==='paint'){ const i=+b.dataset.i; (i<0 ? list : [list[i]]).forEach(x=>surface(x, b.dataset.v)); return; } }
  function onChange(e){ const s=e.target.closest('select[data-sv="wp"]'); if(!s) return; const R=list[+s.dataset.i]; if(!R) return;
    if(s.value) surface(R, s.value); else set(R, 'wallpaper', 'off'); }

  function open(which){ if(which) tab=which;
    if(!box){ box=document.createElement('div'); box.id='svPanel'; document.body.appendChild(box); box.addEventListener('click', onClick); box.addEventListener('change', onChange);
      ['pointerdown', 'wheel', 'keydown'].forEach(t=>box.addEventListener(t, e=>e.stopPropagation())); }
    if(box.style.display==='block' && !which){ box.style.display='none'; return; }
    box.style.display='block'; const t=document.getElementById('svTool'), r=t && t.getBoundingClientRect(); box.style.left=((r ? r.right : 64)+8)+'px'; paint(); }
  window.SCServices={ open, refresh:paint, rcp:on=>{ rcp=!!on; drawRcp(); } };
  window.HL_PAINT_WALLS=()=>open('paint');   // the Paint tool and the 3D card's paint open the same panel

  /* ---------------- the ceilings on the plan (a reflected ceiling view) ---------------- */
  function drawRcp(){
    if(typeof stage==='undefined' || !stage || typeof Konva==='undefined') return;
    if(!rcpLayer){ rcpLayer=new Konva.Layer({ listening:false }); stage.add(rcpLayer); }
    rcpLayer.destroyChildren(); rcpLayer.visible(rcp);
    if(rcp){ rcpLayer.position(layer.position()); rcpLayer.scale(layer.scale());   // the stage's pan and zoom apply to both layers
      const done=new Set(), mm=v=>v/304.8*F(), C='#284180';
      layer.find('.room').forEach(r=>{ if(done.has(r) || !(window.HL_FC_ROOM && HL_FC_ROOM(r))) return;
        const parts=(window.HL_FC_PARTS ? HL_FC_PARTS(r) : [r]).filter(p=>window.HL_FC_ROOM(p)); parts.forEach(p=>done.add(p));
        const x0=Math.min(...parts.map(p=>p.x())), y0=Math.min(...parts.map(p=>p.y())), x1=Math.max(...parts.map(p=>p.x()+p.width())), y1=Math.max(...parts.map(p=>p.y()+p.height()));
        const c=HL_CEILING_OF(r.getAttr('ceilingSku')), band=mm(c.band_mm||600), w=x1-x0, h=y1-y0, opt=state(r, 'falseCeiling')==='option';
        const line={ stroke:C, strokeWidth:1.4, dash:[6, 4], opacity:opt ? 0.45 : 0.85, listening:false };
        const rect=(ins)=>w>2*ins && h>2*ins && rcpLayer.add(new Konva.Rect(Object.assign({ x:x0+ins, y:y0+ins, width:w-2*ins, height:h-2*ins }, line)));
        parts.forEach(p=>rcpLayer.add(new Konva.Rect({ x:p.x(), y:p.y(), width:p.width(), height:p.height(), fill:C, opacity:opt ? 0.04 : 0.08, listening:false })));
        if(c.layout==='round'){ const d=c.round_d_mm ? mm(c.round_d_mm) : Math.min(w, h)-2*band; if(d>0) rcpLayer.add(new Konva.Circle(Object.assign({ x:x0+w/2, y:y0+h/2, radius:d/2 }, line))); rect(0); }
        else if(c.layout==='stepped'){ rect(band); rect(band+mm(c.step_mm||300)); }
        else rect(band);
        rcpLayer.add(new Konva.Text({ x:x0+6, y:y0+h-18, text:`${LAYOUT_N[c.layout]||'False ceiling'}${opt ? ' (option)' : ''}`, fontSize:11, fontStyle:'bold', fill:C, opacity:0.9, listening:false }));
      }); }
    rcpLayer.batchDraw();
  }
  if(typeof stage!=='undefined' && stage && stage.on) stage.on('xChange.svr yChange.svr scaleXChange.svr scaleYChange.svr dragmove.svr wheel.svr', ()=>{ if(rcp) requestAnimationFrame(drawRcp); });
  if(typeof window.updateSummary==='function'){ const _u=window.updateSummary; window.updateSummary=function(){ const r=_u.apply(this, arguments); try{ paint(); if(rcp) drawRcp(); }catch(e){ console.warn('[services]', e); } return r; }; }

  /* ---------------- the page ---------------- */
  const CSS=`#svPanel{ position:fixed; top:64px; z-index:60; width:480px; max-height:calc(100vh - 84px); overflow:auto; background:#fff; border:1px solid #e3e6ec; border-radius:13px; box-shadow:0 18px 44px -16px rgba(20,30,60,.5); font:13px Lato,Arial,sans-serif; color:#1b2230; display:none; }
  #svPanel .sv-hd{ position:sticky; top:0; background:#fff; display:flex; align-items:center; gap:10px; padding:11px 12px 6px; z-index:2; } #svPanel .sv-hd b{ font-size:15px; color:#284180; } #svPanel .sv-hd span{ font-size:12px; color:#646363; }
  #svPanel .sv-x{ margin-left:auto; border:none; background:#f1f3f7; color:#4a4f59; border-radius:7px; width:26px; height:26px; cursor:pointer; font-size:15px; }
  #svPanel .sv-tabs{ position:sticky; top:42px; background:#fff; display:flex; gap:4px; padding:0 12px 8px; border-bottom:1px solid #eef0f4; z-index:2; }
  #svPanel .sv-tabs button{ border:1px solid #d6dae2; background:#fff; border-radius:999px; padding:5px 11px; font:700 12px Lato,Arial; color:#4a4f59; cursor:pointer; } #svPanel .sv-tabs button.on{ background:#284180; border-color:#284180; color:#fff; }
  #svPanel .sv-b{ padding:4px 12px 12px; } #svPanel .sv-r{ padding:9px 0; border-bottom:1px solid #f0f2f6; }
  #svPanel .sv-h{ display:flex; align-items:center; gap:8px; flex-wrap:wrap; } #svPanel .sv-h b{ font-size:13px; } #svPanel .sv-h small{ color:#8a8f96; font-size:11.5px; }
  #svPanel .sv-p{ margin-left:auto; font-size:12px; color:#284180; } #svPanel .sv-p.o{ color:#8a8f96; font-weight:600; }
  #svPanel .sv-seg{ display:inline-flex; border:1px solid #e3e6ec; border-radius:8px; overflow:hidden; } #svPanel .sv-seg button{ border:none; background:#fff; padding:3px 8px; font:700 11px Lato,Arial; color:#646363; cursor:pointer; } #svPanel .sv-seg button.on{ background:#EAF4FB; color:#284180; }
  #svPanel .sv-c{ display:flex; flex-wrap:wrap; gap:5px; margin-top:6px; } #svPanel .sv-c button{ border:1px solid #e3e6ec; background:#fff; border-radius:8px; padding:5px 8px; font:700 11.5px Lato,Arial; color:#1b2230; cursor:pointer; text-align:left; }
  #svPanel .sv-c button em{ display:block; font-style:normal; font-weight:600; color:#284180; font-size:11px; } #svPanel .sv-c button.on{ background:#284180; border-color:#284180; color:#fff; } #svPanel .sv-c button.on em{ color:#fff; }
  #svPanel .sv-all{ display:flex; align-items:center; flex-wrap:wrap; gap:5px; padding:8px 0; border-bottom:1px solid #eef0f4; } #svPanel .sv-all>span:first-child{ font-size:11px; font-weight:700; color:#284180; text-transform:uppercase; letter-spacing:.04em; margin-right:4px; }
  #svPanel .sv-all button{ border:1px solid #d6dae2; background:#fff; border-radius:999px; padding:4px 9px; font:700 11.5px Lato,Arial; cursor:pointer; }
  #svPanel .sv-sw{ display:flex; flex-wrap:wrap; gap:5px; margin-top:6px; } #svPanel .sv-sw button{ width:26px; height:26px; border-radius:6px; border:1px solid rgba(0,0,0,.12); cursor:pointer; padding:0; } #svPanel .sv-sw button.on{ box-shadow:0 0 0 2px #fff, 0 0 0 3.5px #284180; }
  #svPanel select{ width:100%; margin-top:6px; padding:5px; border:1px solid #d6dae2; border-radius:8px; font:12px Lato,Arial; }
  #svPanel .sv-l{ display:flex; align-items:center; gap:8px; margin-top:6px; } #svPanel .sv-l>span:first-child{ width:74px; font-size:12px; color:#4a4f59; }
  #svPanel .sv-t{ display:flex; align-items:center; gap:7px; margin:10px 0 2px; font-size:12.5px; font-weight:700; color:#284180; cursor:pointer; }
  #svPanel .sv-n{ font-size:11.5px; color:#646363; line-height:1.45; margin-top:8px; }`;
  function mount(){ if(document.getElementById('svCss')) return; const st=document.createElement('style'); st.id='svCss'; st.textContent=CSS; document.head.appendChild(st);
    const rail=document.getElementById('tools'), at=document.getElementById('rfPaint') || document.getElementById('libToggle'); if(!rail || !at || document.getElementById('svTool')) return;
    const b=document.createElement('button'); b.className='tool'; b.id='svTool'; b.title='Services for the whole home: false ceilings, paint, wallpaper, lighting and electrical, room by room, into the quote';
    b.innerHTML='<svg viewBox="0 0 24 24" fill="none"><path d="M3 6h18M5 6v3h14V6M8 9v2h8V9" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"/><path d="M6 14h12v6H6z" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"/></svg>Services';
    b.onclick=()=>open(); at.insertAdjacentElement('afterend', b); }
  if(document.readyState==='loading') document.addEventListener('DOMContentLoaded', mount); else setTimeout(mount, 0);
})();
