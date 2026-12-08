/* ===================== SpaceCraft Canvas: the 2D drawing set =====================
   What the PM measures and masks against on site: each room's plan, and an elevation of every wall with units on it.
   This file reads the home on the canvas into a drawing set, in mm: the rooms and their parts, the doors and windows
   with their sill and head, and every unit with its tag, the quotation line it belongs to, its size, fitting height,
   front (shutters, drawers, glass) and finish. It saves the set to the drawings library (serve-spacecraft.py,
   /api/drawings/<home id>), keeping what the PM has measured, and opens drawings.html, which draws it.
   The set says which locked version it was made from; made from an unlocked design it is a draft.
   Loaded after js/quote_summary.js and js/lock.js. */
(function(){
  const MM=304.8, mmOf=ft=>Math.round((ft||0)*MM), pxMm=px=>Math.round(px/FT*MM);
  const roleOf=d=>(d && d.hl && d.hl.role) || '';

  // a room's short code, from its own name: Kitchen-1 K1, M.. Bedroom MB, Bedroom-2 B2, Pow Rm. PR, Living Cum Dining LCD
  function codeOf(label, used){
    const words=String(label||'Room').replace(/[^A-Za-z0-9 -]/g, ' ').split(/[\s-]+/).filter(Boolean);
    let c=words.map(w=>/^\d+$/.test(w) ? w : w[0].toUpperCase()).join('').slice(0, 4) || 'R';
    let out=c, n=2; while(used.has(out)) out=c+(n++); used.add(out); return out;
  }
  // what the front shows: shutters, drawers, glass, open shelves (from the catalogue's name and code)
  function frontOf(d, name){
    const code=(d.hl && d.hl.code) || '', n=name || d.n || '';
    const dr=code.match(/(\d)DR\b/) || n.match(/(\d)\s*Drawer/i);
    const sh=code.match(/(\d)A?G?S(?:PO)?\b/) || n.match(/(\d)\s*(?:Aluminium\s+)?(?:Glass\s+)?(?:Shutter|Door)/i);
    return { shutters:sh ? +sh[1] : (dr ? 0 : (/Open|Shelf/i.test(n) ? 0 : (mmOf(d.wFt)>=750 ? 2 : 1))), drawers:dr ? +dr[1] : 0,
      glass:!!(d.hl && d.hl.glass), open:/^Open|Open Wall|shelfOpen/i.test(n+' '+roleOf(d)), lift:/Lift/i.test(n), sliding:/Sliding/i.test(n),
      handleless:/^gola/.test(roleOf(d)), push:/Push.?Open|push.?to.?open/i.test(n) || /^loftPush/.test(roleOf(d)) };
  }
  const KIND=d=>['hob','sink','chimney'].includes(d.d2) ? 'appliance' : ['hlslab','hlvtop','hlboard'].includes(d.d2) ? 'top'
    : (d.closureOf || d.d2==='hlfill' || /Filler|^loftSide|^loftBase|^loftTopFiller/.test(roleOf(d))) ? 'filler' : 'unit';
  // a unit's height off the floor: a counter, hob and sink sit on the base units under them, as the 3D view lays them
  function mountOf(g, d){
    if(['hlslab','hob','sink'].includes(d.d2) && window.HL_TOP_UNDER){ const t=HL_TOP_UNDER(g); if(t!=null) return d.d2==='hlslab' ? t : t+MODULES.hlCounter.heightFt; }
    return d.mountFt||0;
  }
  // the sizes it can be made at (SKU Creator's ranges, mm), so a change on site can be judged: { w, h } each
  // { min, max, step } or null for one size; a loft follows the unit under it, a closure the loft it closes
  function sizesOf(d){
    const one=ax=>{ const s=window.HL_SIZES && HL_SIZES(d, ax); return s ? { min:Math.round(s.min), max:Math.round(s.max), step:Math.round(s.step)||1 } : null; };
    return { w:one('w'), h:one('h'), follows:d.closureOf ? 'loft' : d.toWidth ? 'unit' : null };
  }
  // the footprint on the plan, mm: the group sits on its centre, turned by its rotation
  function footprint(g, wFt, dFt){
    const r=((Math.round(g.rotation())%360)+360)%360, turned=r===90 || r===270, W=(turned ? dFt : wFt)*FT, D=(turned ? wFt : dFt)*FT;
    return { x0:pxMm(g.x()-W/2), y0:pxMm(g.y()-D/2), x1:pxMm(g.x()+W/2), y1:pxMm(g.y()+D/2) };
  }

  function extract(){
    if(typeof layer==='undefined') return null;
    const used=new Set(), rooms=[], byNode=new Map();
    const order=(window.SCQuote && SCQuote.rooms) ? SCQuote.rooms().map(r=>r.key) : [];
    // rooms by name, each in its parts (a traced room can be more than one rectangle)
    layer.find('.room').forEach(r=>{ if(r.getAttr('rtype')==='balcony') return;
      const label=r.getAttr('roomLabel') || 'Room'; let R=rooms.find(x=>x.label===label);
      if(!R){ R={ label, type:r.getAttr('rtype')||'', parts:[], units:[], furniture:[] }; rooms.push(R); }
      R.parts.push({ x:pxMm(r.x()), y:pxMm(r.y()), w:pxMm(r.width()), h:pxMm(r.height()),
        openings:(r.openings||[]).map(o=>{ const t=o.getAttr('openType');
          return { type:t, side:o.getAttr('side'), at:pxMm(o.getAttr('off')), w:pxMm(o.getAttr('wpx')), slide:!!o.getAttr('slide'),
            hinge:o.getAttr('hinge')||null, swing:o.getAttr('swing')||null,
            sill:t==='door' ? 0 : mmOf(o.getAttr('sill')), head:t==='door' ? mmOf(o.getAttr('dh')||7) : mmOf(o.getAttr('head')) }; }) });
      byNode.set(r, { R, part:R.parts.length-1 }); });
    rooms.sort((a,b)=>{ const ia=order.indexOf(a.label), ib=order.indexOf(b.label); return (ia<0?99:ia)-(ib<0?99:ib); });
    rooms.forEach(R=>{ R.code=codeOf(R.label, used); });
    // the quotation line each unit is part of (js/quote_summary.js), so the drawing and the quote name it alike
    const lineOf=new Map();
    if(window.SCQuote && SCQuote._items){ const items=SCQuote._items(), lines=SCQuote.rooms();
      Object.keys(items).forEach(k=>{ const L=lines.find(x=>x.key===k), t={}; (L ? L.lines : []).forEach(l=>{ t[l.asm]=l.title; });
        items[k].items.forEach(it=>lineOf.set(it.g, t[it.asm] || '')); }); }
    const FIN=typeof FINISHES!=='undefined' ? FINISHES : {};
    layer.find('.modular').forEach(g=>{
      const d=MODULES[g.getAttr('modType')]; if(!d) return;
      const room=roomOf(g), at=room && byNode.get(room); if(!at) return;
      const wFt=g.getAttr('wft')||d.wFt||d.lenFt, dFt=g.getAttr('dft')||d.depthFt, hFt=g.getAttr('hft')||d.heightFt;
      const name=(window.HL_NAME ? HL_NAME(d, g.getAttr('wft')) : d.n) || d.n, fk=g.getAttr('finish'), F=FIN[fk];
      at.R.units.push({ kind:KIND(d), role:roleOf(d), code:(d.hl && d.hl.code) || '', name, line:lineOf.get(g) || '', part:at.part,
        side:modSide(g), rot:((Math.round(g.rotation())%360)+360)%360, ...footprint(g, wFt, dFt),
        w:mmOf(wFt), d:mmOf(dFt), h:mmOf(hFt), mount:mmOf(mountOf(g, d)), d2:d.d2,
        front:frontOf(d, name), finish:F ? { name:F.n, col:F.col || null } : null, sizes:sizesOf(d),
        uid:g.getAttr('uid') || null, fk:fk || null });                     // the unit and its finish key, for the material deck (js/material_deck.js)
    });
    // the loose furniture, faint on the plan so the PM can find his way round the room
    layer.find('.sku').forEach(n=>{ if(n.getAttr('prop')) return; const S=SKUS[n.getAttr('skuId')]; if(!S) return;
      const room=roomOf(n), at=room && byNode.get(room); if(!at) return;
      at.R.furniture.push({ name:n.getAttr('skuName') || S.name, accepted:!!n.getAttr('accepted'), ...footprint(n, S.w, S.d) }); });
    // tags: units numbered round the room, wall by wall (top, right, bottom, left), then panels, tops and appliances
    const SIDE=['T','R','B','L'];
    rooms.forEach(R=>{
      const along=u=>u.side==='T' ? u.x0 : u.side==='R' ? u.y0 : u.side==='B' ? -u.x1 : -u.y1;
      R.units.sort((a,b)=>SIDE.indexOf(a.side)-SIDE.indexOf(b.side) || along(a)-along(b) || a.mount-b.mount);
      const n={ unit:0, filler:0, top:0, appliance:0 }, pre={ unit:'', filler:'F', top:'CT', appliance:'AP' };
      R.units.forEach(u=>{ n[u.kind]++; u.tag=`${R.code}-${pre[u.kind]}${String(n[u.kind]).padStart(u.kind==='unit' ? 2 : 1, '0')}`; });
    });
    const lk=window.SCLock && SCLock.current ? SCLock.current() : null, locked=!!(window.SCLock && SCLock.locked && SCLock.locked());
    const c=typeof currentCustomer!=='undefined' ? currentCustomer : null;
    return {
      home:{ id:(window.SCHomes && SCHomes.projectKey) ? SCHomes.projectKey() : null, name:(lk && lk.home) || (c && c.home) || '',
        customer:(lk && lk.customer) || (c && c.name) || (c && c.id) || '', customerKey:(c && c.id) || '' },
      version:{ locked, n:lk ? lk.version : null, at:lk ? lk.at : null, option:lk && lk.option ? lk.option.name : null },
      madeAt:new Date().toISOString().slice(0, 19), wallH:mmOf(typeof WALL_H==='number' ? WALL_H : 9), wallT:mmOf(typeof WALL_T==='number' ? WALL_T : 0.42),
      wallHalf:pxMm(typeof WALL_HALF==='number' ? WALL_HALF : 3),            // units stand at a wall's inner face, half its stroke in
      rules:{ fillerMinMm:(window.KITCHEN_RULES||{}).fillerMinMm || 25, fillerMaxMm:(window.KITCHEN_RULES||{}).fillerMaxMm || 150, fillerLeastMm:(window.KITCHEN_RULES||{}).fillerLeastMm || 50, topFillerMaxMm:300 },
      rooms:rooms.filter(R=>R.units.length)                                // a passage with doors and nothing to fit is not drawn
    };
  }

  // save the set to the drawings library, keeping what the PM measured on site
  async function save(set){
    const id=set && set.home.id; if(!id) return { ok:false, reason:'This home has no id yet: save it first.' };
    let prev=null; try{ const r=await fetch('/api/drawings/'+encodeURIComponent(id)); if(r.ok) prev=await r.json(); }catch(e){}
    const units=set.rooms.reduce((t,R)=>t+R.units.filter(u=>u.kind==='unit').length, 0);
    const rec={ id, set, site:(prev && prev.site) || { walls:{} },
      summary:{ customer:set.home.customer, home:set.home.name, version:set.version.n, locked:set.version.locked, rooms:set.rooms.length, units } };
    const r=await fetch('/api/drawings', { method:'POST', headers:{ 'Content-Type':'application/json' }, body:JSON.stringify(rec) });
    return r.ok ? { ok:true, id } : { ok:false, reason:'The drawings library did not take it ('+r.status+'). Restart serve-spacecraft.py.' };
  }
  async function open(){
    const set=extract(); if(!set || !set.rooms.length){ alert('Nothing to draw yet: add units to the plan first.'); return; }
    const w=window.open('', '_blank');                                    // opened now, so the browser lets it through
    const r=await save(set);
    if(!r.ok){ if(w) w.close(); alert(r.reason); return; }
    const url='drawings.html?home='+encodeURIComponent(r.id);
    if(w) w.location.href=url; else location.href=url;
  }
  // the checker's side in SpaceCraft: what the PM changed on site that the assistant could not settle waits for the
  // designer; the panel says so under 2D drawings, and opens the drawings as the designer
  async function watch(){
    const id=(window.SC_PROJECT||{}).key, b=document.getElementById('drSite'); if(!b) return;
    if(!id){ b.style.display='none'; return; }
    try{ const r=await fetch('/api/drawings/'+encodeURIComponent(id)); if(!r.ok){ b.style.display='none'; return; }
      const rec=await r.json(), log=(rec.site && rec.site.log) || [], n=log.filter(e=>e.state==='review').length, sent=log.filter(e=>e.state==='sentback').length;
      b.textContent=n ? `Site check: ${n} change${n>1 ? 's' : ''} for you to review` : sent ? `Site check: ${sent} sent back to the PM` : '';
      b.style.display=n || sent ? 'block' : 'none'; b.dataset.home=id;
    }catch(e){ b.style.display='none'; }
  }
  document.addEventListener('sc:home', ()=>setTimeout(watch, 800));
  setInterval(watch, 20000); setTimeout(watch, 3000);
  window.SCDrawings={ extract, save, open, watch,
    review(){ const b=document.getElementById('drSite'), id=b && b.dataset.home; if(id) window.open('drawings.html?home='+encodeURIComponent(id)+'&as=designer', '_blank'); } };
})();
