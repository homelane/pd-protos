/* A bed pushed against a wall (PD, 13 Dec 2026: "A lot of Indian homes are small ... a lot of times, people like to push the
   beds against the wall, so we'll have to also enable that as a flow").
   SCBed.toWall(bed, wall): the bed slid sideways, its head where it is, until one long side stands at the wall ('left',
   'right', 'top' or 'bottom' as the plan shows it, or 'auto' for the side that leaves the way to the bed and moves it
   least), stopping at a unit or a piece standing there. The bedside on that side goes to the other side when that side
   has none, else it is taken out; the rug goes with the bed. Refused, with why, when the bed would stand in a door's swing
   or keep no clear way to it (one long side or its foot, js/space_rules.js bedShort). A bed's long side at the wall is
   allowed by the rules (bed.around: one way is enough). The bed's own panel has a "Push to the wall" button; the design
   chat's bed_to_wall step calls the same. */
(function(){
  if(typeof layer==='undefined') return;
  const MMF=304.8, mmOf=p=>Math.round(p/FT*MMF);
  const box=n=>{ const b=n.getClientRect({ relativeTo:layer, skipStroke:true, skipShadow:true }); return { x:b.x, y:b.y, w:b.width, h:b.height }; };
  const headOf=bed=>({ 0:'T', 90:'R', 180:'B', 270:'L' })[(((Math.round((bed.rotation()||0)/90)*90)%360)+360)%360] || 'T';
  const isBed=n=>n && n.hasName && n.hasName('sku') && typeof isBedSku==='function' && isBedSku(n.getAttr('skuId'));
  const roleOf=n=>(((MODULES[n.getAttr('modType')]||{}).hl||{}).role)||'';
  const isBedside=n=>(n.hasName('modular') && roleOf(n)==='bedside') || n.getAttr('skuId')==='nightstand';
  const onFloor=n=>{ if(n.hasName('sku')) return !n.getAttr('prop') && !((n.getAttr('mountFt')||0)>1.5);
    const d=MODULES[n.getAttr('modType')]||{}; return (d.mountFt||0)<1.5 && d.d2!=='hlcurtain' && !/Panel$|^wallTrim|^dado/.test(roleOf(n)); };
  const WALL={ left:'L', right:'R', top:'T', bottom:'B' }, NAME={ L:'left', R:'right', T:'top', B:'bottom' };
  const say=h=>{ if(window.SCHomes && SCHomes.toast) SCHomes.toast(h, 6500); };

  // the move to one wall: { ok, d, axis, gone, swap, why }
  function plan(bed, side){
    const room=roomOf(bed); if(!room) return { ok:false, why:'the bed is in no room' };
    const parts=window.SCSpace ? SCSpace.of(room) : [room], b=box(bed), cx=b.x+b.w/2, cy=b.y+b.h/2;
    const P=parts.find(p=>cx>=p.x() && cx<=p.x()+p.width() && cy>=p.y() && cy<=p.y()+p.height()) || room;
    const WH=typeof WALL_HALF==='number' ? WALL_HALF : 3, X=side==='L'||side==='R', axis=X ? 'x' : 'y';
    const near=X ? { x:b.x-3*FT, y:b.y, w:b.w+6*FT, h:b.h } : { x:b.x, y:b.y-3*FT, w:b.w, h:b.h+6*FT };
    const over=(p, q)=>p.x<q.x+q.w-1 && p.x+p.w>q.x+1 && p.y<q.y+q.h-1 && p.y+p.h>q.y+1;
    const all=[...layer.find('.modular'), ...layer.find('.sku')].filter(n=>n!==bed && parts.includes(roomOf(n)) && onFloor(n));
    const sides=all.filter(n=>isBedside(n) && over(box(n), near));
    // what stands there, a wardrobe with the floor its shutters open into (hinged 2.5 ft, sliding 2: bed.wardrobe-front)
    const SM=((window.SpaceRules && SpaceRules.rules && SpaceRules.rules().small) || (window.SPACE_RULES||{}).small || {});
    const reach=n=>{ const o=box(n), r=roleOf(n); if(!n.hasName('modular') || !/^wardrobe/i.test(r) || /Loft$|Filler$/.test(r)) return o;
      const f=(/sliding/i.test(r) ? SM.slidingFrontFt||2 : SM.hingedFrontFt||2.5)*FT, sd=typeof modSide==='function' ? modSide(n) : 'T';
      return sd==='T' ? { x:o.x, y:o.y, w:o.w, h:o.h+f } : sd==='B' ? { x:o.x, y:o.y-f, w:o.w, h:o.h+f } : sd==='L' ? { x:o.x, y:o.y, w:o.w+f, h:o.h } : { x:o.x-f, y:o.y, w:o.w+f, h:o.h }; };
    const named=n=>n.getAttr('skuName') || (MODULES[n.getAttr('modType')]||{}).n || 'a unit';
    const obs=all.filter(n=>!isBedside(n)).map(n=>Object.assign(reach(n), { n })).filter(o=>X ? (o.y<b.y+b.h-1 && o.y+o.h>b.y+1) : (o.x<b.x+b.w-1 && o.x+o.w>b.x+1));
    const stop=(lim, wallAt, edge)=>{ const o=obs.find(o=>Math.abs(edge(o)-lim)<1); return Math.abs(lim-wallAt)<1 || !o ? 'the wall' : /^wardrobe/i.test(roleOf(o.n)) ? `the floor in front of the ${named(o.n)}` : `the ${named(o.n)}`; };
    // how far it can go: to the wall's face, short of what stands between
    let d, by;
    if(side==='L'){ const w=P.x()+WH, lim=Math.max(w, ...obs.filter(o=>o.x+o.w<=b.x+1).map(o=>o.x+o.w)); d=lim-b.x; by=stop(lim, w, o=>o.x+o.w); }
    else if(side==='R'){ const w=P.x()+P.width()-WH, lim=Math.min(w, ...obs.filter(o=>o.x>=b.x+b.w-1).map(o=>o.x)); d=lim-(b.x+b.w); by=stop(lim, w, o=>o.x); }
    else if(side==='T'){ const w=P.y()+WH, lim=Math.max(w, ...obs.filter(o=>o.y+o.h<=b.y+1).map(o=>o.y+o.h)); d=lim-b.y; by=stop(lim, w, o=>o.y+o.h); }
    else { const w=P.y()+P.height()-WH, lim=Math.min(w, ...obs.filter(o=>o.y>=b.y+b.h-1).map(o=>o.y)); d=lim-(b.y+b.h); by=stop(lim, w, o=>o.y); }
    const atWall=Math.abs(d)<0.05*FT;
    // the bedside between the bed and that wall: to the other side if it has none, else out
    const between=sides.filter(n=>{ const s=box(n); return side==='L' ? s.x+s.w<=b.x+2 : side==='R' ? s.x>=b.x+b.w-2 : side==='T' ? s.y+s.h<=b.y+2 : s.y>=b.y+b.h-2; });
    const other=sides.filter(n=>!between.includes(n));
    // recompute the reach with the bedside out of the way: it stood in the gap
    return { ok:true, room, parts, d, by, axis, atWall:atWall && by==='the wall', between, other, b, P };
  }
  function apply(bed, side, p){
    const rug=layer.find('.rug').filter(u=>{ const r=box(u), b=p.b; return r.x<b.x+b.w && r.x+r.w>b.x && r.y<b.y+b.h && r.y+r.h>b.y; });
    const moved=[bed, ...p.other, ...rug], undo=[];
    moved.forEach(n=>{ undo.push(()=>n[p.axis](n[p.axis]()-p.d)); n[p.axis](n[p.axis]()+p.d); });
    // the bedside that stood on the wall side: mirrored to the far side, by its own gap, or taken out
    const gone=[], swapped=[];
    p.between.forEach(n=>{
      if(!p.other.length && !swapped.length){ const s=box(n), b=box(bed), X=p.axis==='x';
        const gap=side==='L' ? p.b.x-(s.x+s.w) : side==='R' ? s.x-(p.b.x+p.b.w) : side==='T' ? p.b.y-(s.y+s.h) : s.y-(p.b.y+p.b.h);
        const to=side==='L' ? b.x+b.w+gap : side==='R' ? b.x-gap-s.w : side==='T' ? b.y+b.h+gap : b.y-gap-s.h;
        const dd=to-(X ? s.x : s.y); n[p.axis](n[p.axis]()+dd); undo.push(()=>n[p.axis](n[p.axis]()-dd)); swapped.push(n); }
      else gone.push(n); });
    return { undo:()=>undo.reverse().forEach(f=>f()), gone, swapped };
  }
  // checks after the move: no door swing on the bed, a clear way to it, nothing it now stands on
  function holds(bed, room){
    const SR=window.SpaceRules||{}, inSwing=SR.inSwing || SR._inSwing, parts=window.SCSpace ? SCSpace.of(room) : [room], b=box(bed);
    if(inSwing && parts.some(P=>(P.openings||[]).some(o=>o.getAttr('openType')==='door' && !o.getAttr('slide') && inSwing(b, P, o)))) return 'it would stand in a door\'s swing';
    if(SR.bedShort && SR.bedShort(room, bed).length) return 'no long side or foot of it would keep clear floor to walk to it';
    if(SR.bedReached && !SR.bedReached(room, bed)) return 'the way to it from the door would close';
    return '';
  }
  function toWall(bed, wall){
    if(!isBed(bed)) return { ok:false, why:'select a bed first' };
    if(window.SCHomes && SCHomes.locked && SCHomes.locked()) return { ok:false, why:'the quotation is locked' };
    const head=headOf(bed), long=(head==='T'||head==='B') ? ['L', 'R'] : ['T', 'B'];
    let want=wall && wall!=='auto' ? [WALL[wall] || wall] : long;
    if(want.some(s=>!long.includes(s))) return { ok:false, why:`its head is on the ${NAME[head]} wall: it can be pushed ${long.map(s=>NAME[s]).join(' or ')}` };
    // each side tried; the one that holds and moves it least
    const tries=want.map(side=>{ const p=plan(bed, side); if(!p.ok) return { side, why:p.why };
      if(p.atWall && !p.between.length) return { side, at:true };
      if(Math.abs(p.d)<0.05*FT && !p.between.length) return { side, why:`${p.by} is right beside it already` };
      const a=apply(bed, side, p), bad=holds(bed, p.room), r={ side, p, bad, dist:Math.abs(p.d), sides:p.between.length }; a.undo(); return r; });
    if(tries.some(t=>t.at)) return { ok:true, already:true, text:`The bed already stands against the ${NAME[tries.find(t=>t.at).side]} wall.` };
    const good=tries.filter(t=>t.p && !t.bad).sort((x, y)=>(x.p.by!=='the wall')-(y.p.by!=='the wall') || x.dist-y.dist)[0];   // a wall first: that is the push
    if(!good){ const t=tries.find(t=>t.bad || t.why); return { ok:false, why:t ? `pushed ${NAME[t.side]}, ${t.bad || t.why}` : 'no wall to push it to' }; }
    const p=plan(bed, good.side), a=apply(bed, good.side, p);
    a.gone.forEach(n=>n.destroy());
    if(typeof restackFloor==='function') restackFloor(); layer.batchDraw(); if(typeof renderProps==='function') renderProps();
    if(window.SCHomes && SCHomes.changed) SCHomes.changed();
    const text=`The bed pushed ${NAME[good.side]}, ${p.by==='the wall' ? 'against the wall' : `up to ${p.by}`} (moved ${mmOf(Math.abs(p.d))} mm)${a.swapped.length ? '; its bedside moved to the other side' : ''}${a.gone.length ? `; ${a.gone.length>1 ? 'the bedsides' : 'the bedside'} on that side taken out` : ''}. Its other side and foot keep the way to it.`;
    return { ok:true, side:NAME[good.side], text };
  }
  window.SCBed={ toWall, headOf };

  // the bed's panel: a "Push to the wall" button under its sizes
  const _rp=window.renderProps;
  if(typeof _rp==='function') window.renderProps=function(){ const r=_rp.apply(this, arguments);
    try{ const n=typeof selected!=='undefined' ? selected : null, el=document.getElementById('prop');
      if(isBed(n) && el && !el.querySelector('[data-bedwall]')){ const head=headOf(n), long=(head==='T'||head==='B') ? ['L', 'R'] : ['T', 'B'];
        const row=document.createElement('div'); row.style.cssText='display:flex;gap:6px;margin:10px 0 4px;flex-wrap:wrap'; row.setAttribute('data-bedwall', '1');
        row.innerHTML=`<span style="font-size:12px;color:#646363;width:100%">Push to the wall (small rooms: one side and the foot keep the way)</span>`
          + long.map(s=>`<button class="btn" data-side="${NAME[s]}" title="Slide the bed until its long side meets the ${NAME[s]} wall">${{ L:'⇤ Left', R:'Right ⇥', T:'⤒ Top', B:'Bottom ⤓' }[s]}</button>`).join('');
        row.querySelectorAll('button').forEach(b=>b.onclick=()=>{ const r=toWall(n, b.dataset.side); say(r.ok ? r.text : `Can't push the bed ${b.dataset.side}: ${r.why}.`); });
        const del=el.querySelector('.btn.danger'); if(del) el.insertBefore(row, del); else el.appendChild(row); } }catch(e){ console.warn('[bed to wall]', e); }
    return r; };
})();
