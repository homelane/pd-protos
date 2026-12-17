/* ===================== js/wardrobe_extend.js: pull a wardrobe longer, along its wall or round the corner =====================
   PD, 13 Dec 2026: "I would love to have a feature where I can just pull the existing wardrobe into more width
   horizontally, and it adjusts based on the number of shutter rules given to it ... In any shape or direction I want,
   almost like an extrude capability or a duplicate capability."
   A wardrobe selected on the 2D plan shows a handle at each end of its run (the wardrobes, lofts and fillers in a row on
   one wall). Drag a handle along the wall and let go: the run is laid again from its far end to where the handle is, made
   to the space as a first design lays one (js/hl_reveal.js HL_WARDROBE_RUN: equal shutters inside each wardrobe's width
   range, a loft on each, fillers where it meets a wall), in the wardrobe's own finish and grade. Drag it past the end of
   the wall into the room and the run goes to the corner and turns it: an L, the second leg laid on the next wall from
   behind the first up to the handle. Drag it back into the run and the run is made shorter. It never runs over a door,
   its swing or a window, nor over a unit standing on the other wall; it stops there and says so. Ctrl+Z undoes it (the
   canvas's undo sees the change). The design chat lays the same runs (js/chat.js run_wardrobe).
   SCWardrobeExtend.run(g) the run a wardrobe stands in   .free(room, side) the clear spans of a wall   .extend(g, at, end)
   .turn(g, end, to) */
(function(){
  if(typeof Konva==='undefined' || typeof layer==='undefined') return;
  const H=s=>s==='T'||s==='B';
  const mm=p=>Math.round(p/FT*304.8), px=v=>v/304.8*FT;
  const defOf=g=>(typeof MODULES!=='undefined' && MODULES[g.getAttr('modType')])||{};
  const roleOf=g=>{ const d=defOf(g); return ((d.hl||{}).role||'')+' '+(d.n||''); };
  const isWr=g=>{ const r=roleOf(g); return /wardrobe|loft|sliding/i.test(r) && !/table|tv|dresser|study|kitchen/i.test(r); };
  const isSideG=g=>!!defOf(g).v3side;   // V3's side shutter (sideShutter below): beside a run, never one of its pieces
  const isMain=g=>isWr(g) && !isSideG(g) && !/loft|filler|side panel/i.test(roleOf(g));
  const lenOf=(room, side)=>H(side) ? room.width() : room.height();
  const alongOf=(g, room, side)=>H(side) ? g.x()-room.x() : g.y()-room.y();
  const half=g=>(g.getAttr('wft')||0)*FT/2;
  const toast=(h, ms)=>{ if(window.SCHomes && SCHomes.toast) SCHomes.toast(h, ms||6000); };
  const roomName=r=>r.getAttr('roomLabel')||'the room';

  // the run a wardrobe stands in: the wardrobe pieces on its wall touching it, one after another
  function run(g){
    const room=roomOf(g), side=modSide(g); if(!room) return null;
    const all=layer.find('.modular').filter(x=>x.getAttr('modType') && roomOf(x)===room && modSide(x)===side && isWr(x) && !isSideG(x));
    const span=x=>{ const c=alongOf(x, room, side), h=half(x); return [c-h, c+h]; };
    let [a, b]=span(g), parts=[g], grew=true;
    while(grew){ grew=false; all.forEach(x=>{ if(parts.includes(x)) return; const [p, q]=span(x); if(q>=a-px(8) && p<=b+px(8)){ parts.push(x); a=Math.min(a, p); b=Math.max(b, q); grew=true; } }); }
    const depth=Math.max(...parts.map(x=>(x.getAttr('dft')||defOf(x).depthFt||2)*FT));
    return { room, side, a, b, parts, depth };
  }
  // the clear spans of a wall for a wardrobe: between its corners, doors, their swings and windows (as a first design
  // finds them), less any unit on another wall standing in front of it (a wardrobe in the corner)
  function free(room, side, skip){
    if(!window.HL_WARDROBE_STRETCHES) return [];
    const depth=px(650), rx=room.x(), ry=room.y(), rw=room.width(), rh=room.height();
    const band=side==='T' ? { x:rx, y:ry, w:rw, h:depth } : side==='B' ? { x:rx, y:ry+rh-depth, w:rw, h:depth } : side==='L' ? { x:rx, y:ry, w:depth, h:rh } : { x:rx+rw-depth, y:ry, w:depth, h:rh };
    let out=backed(room, side, HL_WARDROBE_STRETCHES(room, side).map(x=>x.slice()));
    layer.find('.modular').filter(g=>roomOf(g)===room && modSide(g)!==side && !(skip||[]).includes(g)).forEach(g=>{
      const d=defOf(g); if(typeof isAppliance==='function' && isAppliance(d)) return;
      const b=g.getClientRect({ relativeTo:layer, skipStroke:true, skipShadow:true });
      if(b.x>=band.x+band.w || b.x+b.width<=band.x || b.y>=band.y+band.h || b.y+b.height<=band.y) return;
      const lo=H(side) ? b.x-rx : b.y-ry, hi=lo+(H(side) ? b.width : b.height);
      out=out.flatMap(([p, q])=>hi<=p || lo>=q ? [[p, q]] : [[p, Math.min(q, lo)], [Math.max(p, hi), q]]).filter(([p, q])=>q-p>px(300)); });
    return out;
  }
  // an open join with a unit standing right behind it is a back too (PD, 13 Dec 2026, the corner of his L-shaped master
  // bedroom: "even for a corner shaped like this, there's still a back, right? It should be technically allowed"): where a
  // unit in the room beyond stands against the join line (its back, end or side within 120 mm of it), that stretch of the
  // join takes a wardrobe as a wall would; stretches that meet across a join's edge are one
  function backed(room, side, out){
    const rx=room.x(), ry=room.y(), rw=room.width(), rh=room.height(), near=px(120), line=side==='T' ? ry : side==='B' ? ry+rh : side==='L' ? rx : rx+rw;
    const joins=(room.openings||[]).filter(o=>o.getAttr('side')===side && (o.getAttr('open') || o.getAttr('openType')==='opening')).map(o=>[o.getAttr('off')-o.getAttr('wpx')/2, o.getAttr('off')+o.getAttr('wpx')/2]);
    if(!joins.length) return out;
    const add=[];
    layer.find('.modular').filter(g=>roomOf(g)!==room && !(typeof isAppliance==='function' && isAppliance(defOf(g)))).forEach(g=>{
      const b=g.getClientRect({ relativeTo:layer, skipStroke:true, skipShadow:true });
      const gap=side==='T' ? line-(b.y+b.height) : side==='B' ? b.y-line : side==='L' ? line-(b.x+b.width) : b.x-line;   // how far behind the line it stands
      if(gap<-px(10) || gap>near) return;
      const lo=H(side) ? b.x-rx : b.y-ry, hi=lo+(H(side) ? b.width : b.height);
      joins.forEach(([p, q])=>{ const a=Math.max(p, lo), z=Math.min(q, hi); if(z-a>px(100)) add.push([a, z]); }); });
    if(!add.length) return out;
    const all=out.concat(add).sort((x, y)=>x[0]-y[0]), merged=[];
    all.forEach(([p, q])=>{ const m=merged[merged.length-1]; if(m && p<=m[1]+px(130)) m[1]=Math.max(m[1], q); else merged.push([p, q]); });
    return merged;
  }
  // lay a wardrobe run over [a, b] of a wall, in place of the wardrobe pieces there; the look of `look`
  function lay(room, side, a, b, look, drop){
    if(!window.HL_WARDROBE_RUN) return [];
    const gone=new Set(drop||[]);
    layer.find('.modular').filter(x=>roomOf(x)===room && modSide(x)===side && isWr(x)).forEach(x=>{ const c=alongOf(x, room, side), h=half(x); if(c+h>a+px(2) && c-h<b-px(2)) gone.add(x); });
    gone.forEach(x=>x.remove());   // taken off, put back if nothing is laid (a run is never lost to a failed plan)
    const before=new Set(layer.find('.modular'));
    // an end with no door, swing or window near it stands against a unit (a wardrobe round the corner): laid flush to it
    const obs=(typeof openingSpans==='function' ? openingSpans(room, side) : [])
      .concat(typeof swingSpansOnSide==='function' ? swingSpansOnSide(room, side, 2.3*FT) : []);
    const joinAt=e=>(room.openings||[]).some(o=>o.getAttr('side')===side && (o.getAttr('open') || o.getAttr('openType')==='opening') && Math.abs(e-(o.getAttr('off')-o.getAttr('wpx')/2))>px(130) && Math.abs(e-(o.getAttr('off')+o.getAttr('wpx')/2))>px(130) && e>o.getAttr('off')-o.getAttr('wpx')/2 && e<o.getAttr('off')+o.getAttr('wpx')/2);
    const clearOf=e=>joinAt(e) || !obs.some(([p, q])=>e>p-px(150) && e<q+px(150));
    HL_WARDROBE_RUN(room, side, a, b, { flushLo:clearOf(a), flushHi:clearOf(b) });
    const made=layer.find('.modular').filter(x=>!before.has(x));
    if(!made.length){ gone.forEach(x=>layer.add(x)); return made; }
    gone.forEach(x=>x.destroy());
    // each piece keeps its own part's look: a loft (and the side panel and frame over a loft) the loft's, the rest the
    // wardrobe's (PD, 14 Dec 2026: dragged a little, "it just changed the laminate automatically": the loft took the
    // wardrobe's finish); a look given as one { finish, grade } goes on everything, as before
    const lk=look && (look.main || look.loft) ? look : look ? { main:look } : null;
    if(lk) made.forEach(x=>{ const up=/loft|\bLTF\b|\bLSP\b/i.test(roleOf(x)+' '+x.getAttr('modType')) && !/hw|wardrobe filler/i.test(roleOf(x)), L=(up ? lk.loft : null) || lk.main;
      if(!L || (/filler|side panel/i.test(roleOf(x)) && !L.finish)) return; x.setAttrs(L); redrawModule(x); repriceModule(x); });
    return made;
  }
  // a run's end against a wardrobe standing across it (PD, 13 Dec 2026, his L-shaped master bedroom: the nook's wardrobe
  // stopped short of the back of the one in the main part, then, made wider to close it, its filler was left inside it:
  // "there's basically a gap, and the loft looks useless. We need to be able to build this more continuously"; then: "just
  // place the wardrobes and ask fillers to come in the open gaps ... a clean run ... completely uniform in surface"; "fillers
  // need to be at the sides ... a loft filler over a wall filler to make it look more uniform"). Where a wardrobe run's end
  // unit stands within 200 mm of another wardrobe across it (its back or side), the gap is closed as at a wall: the end unit
  // stays a standard size, made a step wider or narrower only so the gap left is the 50 mm filler (at most 100 mm, said);
  // one filler fills it, at the side, in the wardrobe's finish; and over it the loft's side panel, made to the filler's
  // width, in the loft's finish, so the face runs even to the ceiling. Fillers and panels are found by where they stand,
  // not by room (the end of a nook's run stands over the line in the room beyond). Said in `said`.
  const isFillG=g=>/^(wardrobeFiller|slidingFiller)$/.test((defOf(g).hl||{}).role||'');
  const isLsp=g=>/^loftSide/.test((defOf(g).hl||{}).role||'');
  const isLoftG=g=>{ const d=defOf(g); return !!(d.toWidth && (d.mountFt||0)>=1 && /loft/i.test((d.hl||{}).role||'') && !d.closureOf); };
  // a wardrobe's or a loft's side open where no wall closes it (PD, 13 Dec 2026: "Is a loft supposed to have some opening
  // on the side? Only if there's a wall, right? If there's no wall on the side, then it can't be open. It has to be
  // rule-based"): runs of wardrobe pieces at the floor, and of lofts and their side panels, by line (rotation and back) and
  // touch, in any room; an end is open when its last piece is not a filler or a side panel, and 60 mm past it, at the run's
  // mid-depth, is inside a room (not beyond a wall) with nothing standing there at that height. [{ level, end, sd, f, back, D, e }]
  function openEnds(){
    const all=layer.find('.modular').filter(x=>x.getLayer() && x.getAttr('modType'));
    const top=x=>((defOf(x).mountFt||0)+(x.getAttr('hft')||defOf(x).heightFt||0))*304.8, mount=x=>(defOf(x).mountFt||0)*304.8;
    const floorP=x=>isWr(x) && !isSideG(x) && mount(x)<300 && !isLoftG(x) && !isLsp(x), loftP=x=>(isLoftG(x) || isLsp(x)) && mount(x)>=1500 && !/kitchen/i.test(roomName(roomOf(x)||{ getAttr:()=>'' }));
    const rooms=layer.find('.room'), inRoom=p=>rooms.some(r=>p.x>r.x() && p.x<r.x()+r.width() && p.y>r.y() && p.y<r.y()+r.height());
    const out=[];
    [['floor', floorP, x=>mount(x)<1500], ['loft', loftP, x=>top(x)>2150]].forEach(([level, isP, atLevel])=>{
      const seen=new Set();
      all.filter(x=>isP(x) && roomOf(x)).forEach(g=>{ if(seen.has(g)) return;   // never a unit just laid and not yet placed (it sits at the view's centre)
        const f=FR(g), fx=-f.ay, fy=f.ax, acr=p=>p[0]*fx+p[1]*fy, D=(g.getAttr('dft')||defOf(g).depthFt||2)*FT, back=acr([g.x(), g.y()])-D/2, rot=g.rotation();
        const line=x=>Math.abs(((x.rotation()-rot)%360+360)%360)<1 && Math.abs(acr([x.x(), x.y()])-(x.getAttr('dft')||defOf(x).depthFt||0)*FT/2-back)<px(40);
        const sp=x=>{ const c=al(x, f), h=half(x); return [c-h, c+h]; };
        const mates=all.filter(x=>isP(x) && line(x)); let parts=[g], a=sp(g)[0], b=sp(g)[1], grew=true;
        while(grew){ grew=false; mates.forEach(x=>{ if(parts.includes(x)) return; const [p, q]=sp(x); if(q>=a-px(8) && p<=b+px(8)){ parts.push(x); a=Math.min(a, p); b=Math.max(b, q); grew=true; } }); }
        parts.forEach(x=>seen.add(x));
        [[a, -1], [b, 1]].forEach(([e, sd])=>{
          const end=parts.filter(x=>Math.abs((sd>0 ? sp(x)[1] : sp(x)[0])-e)<px(3)).sort((p, q)=>(isFillG(q)||isLsp(q))-(isFillG(p)||isLsp(p)))[0];
          if(!end || isFillG(end) || isLsp(end)) return;                                          // closed by its filler or side panel
          const k=back+D/2, along=e+sd*px(60), p={ x:f.ax*along+fx*k, y:f.ay*along+fy*k };
          // a wall closes it: past the run's own room and the parts open to it (PD, 15 Dec 2026: the master's slider stops
          // 13 mm short of its side wall, and the 60 mm probe landed in the balcony beyond that wall and read as open floor)
          const own=roomOf(g), space=own ? (window.SCSpace && SCSpace.of ? SCSpace.of(own) : [own]) : null;
          if(space && space.length ? !space.some(r=>p.x>r.x() && p.x<r.x()+r.width() && p.y>r.y() && p.y<r.y()+r.height()) : !inRoom(p)) return;
          if(all.some(x=>!parts.includes(x) && atLevel(x) && (r=>p.x>r.x && p.x<r.x+r.width && p.y>r.y && p.y<r.y+r.height)(x.getClientRect({ relativeTo:layer, skipStroke:true, skipShadow:true })))) return;   // a unit stands there
          out.push({ level, end, sd, f, fx, fy, back, D, e, parts }); }); }); });
    return out;
  }
  // the loft's side panel standing inside the loft over a wardrobe's open end (js/rules_complete.js HL_LOFT_ALIGN, where
  // the wall was not clear for a panel-wide filler beyond it): once the 50 mm filler goes in beyond the end, the lofts are
  // laid again to the wardrobe's full width and the panel moves out over the filler, made to its width (js/hl_reveal.js
  // loftClosures), so the wardrobes and lofts end together and no loft joint stands mid-door (15 Dec 2026, kapoor on
  // type-b3: a door 153 mm past a 4DSF slider; the release gate's loft-edge and loft-joint)
  function panelInside(o){ const fx=-o.f.ay, fy=o.f.ax, acr=x=>x.x()*fx+x.y()*fy, rot=o.end.rotation();
    return layer.find('.modular').some(x=>{ if(!isLsp(x) || Math.abs(((x.rotation()-rot)%360+360)%360)>=1 || Math.abs(acr(x)-acr(o.end))>px(500)) return false;
      const c=al(x, o.f), h=half(x), edge=o.sd>0 ? c+h : c-h; return Math.abs(edge-o.e)<px(12); }); }
  // one open wardrobe end closed: a 50 mm filler beyond it, in the unit's finish, where the floor is free for it
  function closeFloor(o, said){
    const { f, fx, fy, back, sd, e, end:u }=o, W=px(50), id=((window.HL_ROLE||{}).wardrobeFiller||[]).find(x=>MODULES[x]); if(!id) return false;
    const k=back+o.D/2, q=e+sd*(W+px(5)), p={ x:f.ax*q+fx*k, y:f.ay*q+fy*k };
    if(layer.find('.modular').some(x=>x!==u && (defOf(x).mountFt||0)<5 && (r=>p.x>r.x && p.x<r.x+r.width && p.y>r.y && p.y<r.y+r.height)(x.getClientRect({ relativeTo:layer, skipStroke:true, skipShadow:true })))) return false;
    const inside=panelInside(o);
    addModule(id); const fl=layer.find('.modular').slice(-1)[0];
    fl.setAttrs({ finish:u.getAttr('finish'), grade:u.getAttr('grade'), hft:u.getAttr('hft')||defOf(u).heightFt }); fl.rotation(u.rotation());
    fl.setAttr('wft', W/FT); fl.offsetX(W/2); const D2=(fl.getAttr('dft')||defOf(fl).depthFt)*FT, c=e+sd*W/2, kk=back+D2/2;
    fl.position({ x:f.ax*c+fx*kk, y:f.ay*c+fy*kk }); redrawModule(fl); repriceModule(fl);
    if(inside && window.HL_LOFTS_OVER && window.HL_LOFT_CLOSURES){ const rm=roomOf(u); HL_LOFTS_OVER(rm);
      if(window.HL_LOFT_TO_CEILING) layer.find('.modular').filter(x=>roomOf(x)===rm && isLoftG(x)).forEach(x=>HL_LOFT_TO_CEILING(x));   // up to the ceiling, as the loft rules lay them
      HL_LOFT_CLOSURES(rm); }
    if(said) said.push(`${roomName(roomOf(u))}: the wardrobe's open side closed with a 50 mm filler`); return true;
  }
  // one open loft end closed with the loft's own side panel, laid just beyond it (no filler under it to stand on)
  function closeLoft(o, said){
    const { f, fx, fy, back, sd, e, end:loft }=o; if(!window.HL_CLOSURE) return false;
    const id=HL_CLOSURE_AT(sd>0 ? 'loftSideR' : 'loftSideL', loft) || HL_CLOSURE_AT('loftSideL', loft);
    if(!id || !MODULES[id]) return false;
    addModule(id); const sp=layer.find('.modular').slice(-1)[0], w=px(18);   // the panel's own board, no filler under it
    sp.setAttrs({ finish:loft.getAttr('finish'), grade:loft.getAttr('grade'), hft:loft.getAttr('hft')||defOf(sp).heightFt });
    sp.rotation(loft.rotation()); sp.setAttr('wft', w/FT); sp.offsetX(w/2); const D2=(sp.getAttr('dft')||defOf(sp).depthFt)*FT, c=e+sd*w/2, k=back+D2/2;
    sp.position({ x:f.ax*c+fx*k, y:f.ay*c+fy*k }); redrawModule(sp); repriceModule(sp);
    if(said) said.push(`${roomName(roomOf(loft))}: the loft's open side closed with its side panel`); return true;
  }
  // the open sides of the runs a unit stands in (its wardrobe and the loft over it, or the loft and the wardrobe under it)
  // closed: the wardrobe's with a filler and the loft's side panel over it, a loft's alone with its side panel. Design chat's
  // close_side step and the design check's "Close the side" button call it. Returns what it did, [] when nothing was open.
  function closeSide(g, said){
    said=said||[]; const f=FR(g), c=al(g, f), h=half(g), near=o=>{ const of=o.f; return Math.abs(((o.end.rotation()-g.rotation())%360+360)%360)<1 && o.parts.some(x=>{ const k=al(x, of); return k+half(x)>c-h-px(5) && k-half(x)<c+h+px(5); }); };
    const ends=openEnds().filter(o=>o.parts.includes(g) || near(o));
    ends.filter(o=>o.level==='floor').forEach(o=>closeFloor(o, said));
    closeEnds(said);   // the loft's side panel over each new filler
    openEnds().filter(o=>o.level==='loft' && (o.parts.includes(g) || near(o))).forEach(o=>closeLoft(o, said));
    return said;
  }
  // never inside itself: laying a filler selects it, and selecting a wardrobe closes its run (below), which mid-way stacked
  // copies at the view's centre (13 Dec 2026: 355 strays in test-anybody)
  let closing=false;
  function closeEnds(said){ if(closing) return 0; closing=true; try{ return closeEndsNow(said); } finally { closing=false; } }
  function closeEndsNow(said){
    const all=layer.find('.modular'), mains=all.filter(g=>isMain(g) && (defOf(g).mountFt||0)<1 && roomOf(g));
    const box=g=>{ const b=g.getClientRect({ relativeTo:layer, skipStroke:true, skipShadow:true }); return [[b.x, b.y], [b.x+b.width, b.y], [b.x, b.y+b.height], [b.x+b.width, b.y+b.height]]; };
    const seen=new Set(); let n=0;
    mains.forEach(g=>{ if(!g.getLayer() || seen.has(g)) return; const R=run(g); if(!R) return; R.parts.forEach(x=>seen.add(x));
      const f=FR(g), fx=-f.ay, fy=f.ax, acr=p=>p[0]*fx+p[1]*fy, alg=p=>p[0]*f.ax+p[1]*f.ay, rot=g.rotation();
      const span=x=>{ const c=al(x, f), h=half(x); return [c-h, c+h]; }, ms=R.parts.filter(isMain);
      const D=(g.getAttr('dft')||2)*FT, back=acr([g.x(), g.y()])-D/2, band=[back, back+D];
      const inLine=x=>Math.abs(((x.rotation()-rot)%360+360)%360)<1 && Math.abs(acr([x.x(), x.y()])-(back+(x.getAttr('dft')||0)*FT/2))<px(40);
      [1, -1].forEach(sd=>{
        const u=ms.slice().sort((p, q)=>sd>0 ? span(q)[1]-span(p)[1] : span(p)[0]-span(q)[0])[0]; if(!u) return;
        const ue=sd>0 ? span(u)[1] : span(u)[0];
        let face=null;
        mains.forEach(h=>{ if(R.parts.includes(h) || !h.getLayer() || Math.abs(((h.rotation()-rot)%180+180)%180)<1) return;   // across the run
          const P=box(h), C=P.map(acr), c0=Math.max(band[0], Math.min(...C)), c1=Math.min(band[1], Math.max(...C));
          if(c1-c0<D*0.6) return;
          const A=P.map(alg), near=sd>0 ? Math.min(...A) : Math.max(...A), gap=(near-ue)*sd;
          if(gap>-px(5) && gap<=px(200) && (face==null || gap<(face-ue)*sd)) face=near; });
        if(face==null) return;
        // the end unit to a step that leaves the 50 mm filler
        const z=window.SCUnitSize && SCUnitSize.sizes ? SCUnitSize.sizes(u) : null, w0=mm(u.getAttr('wft')*FT), st=(z && z.step>1) ? z.step : 1;
        let d=Math.floor((mm((face-ue)*sd)-50)/st)*st, w1=w0+d;
        if(z){ w1=Math.max(z.min||w1, Math.min(z.max||w1, w1)); d=w1-w0; }
        if(d && window.SCUnitSize){ const [a0, b0]=span(u); SCUnitSize.span(u, sd>0 ? a0 : a0-px(d), sd>0 ? b0+px(d) : b0); }
        const e=sd>0 ? span(u)[1] : span(u)[0], lo=Math.min(e, face), hi=Math.max(e, face), fw=hi-lo;
        // the fillers and loft side panels at this end, wherever they stand: those in the gap or in the end unit's last 150 mm
        const zone=[Math.min(e-sd*px(150), face), Math.max(e-sd*px(150), face)];
        const at=x=>{ const c=al(x, f); return inLine(x) && c>zone[0]-px(2) && c<zone[1]+px(2); };
        const fills=layer.find('.modular').filter(x=>isFillG(x) && at(x)), lsps=layer.find('.modular').filter(x=>isLsp(x) && at(x));
        let moved=!!d;
        const put=(x, w, D2)=>{ const was=[x.x(), x.y(), x.getAttr('wft')||0, x.rotation()]; x.rotation(rot); x.setAttr('wft', w/FT); x.offsetX(w/2); const c=(lo+hi)/2, k=back+D2/2;
          x.position({ x:f.ax*c+fx*k, y:f.ay*c+fy*k });
          if(Math.abs(was[0]-x.x())>0.5 || Math.abs(was[1]-x.y())>0.5 || Math.abs(was[2]*FT-w)>0.5 || Math.abs(was[3]-rot)>0.5){ moved=true; redrawModule(x); repriceModule(x); } };
        if(fw<px(3)){ if(fills.length+lsps.length || d){ fills.concat(lsps).forEach(x=>x.destroy()); n++; } return; }
        // the filler, at the side
        let fl=fills.shift(); if(fills.length) moved=true; fills.forEach(x=>x.destroy());
        if(!fl){ const id=((window.HL_ROLE||{}).wardrobeFiller||[]).find(x=>MODULES[x]); if(!id) return; addModule(id); fl=layer.find('.modular').slice(-1)[0]; moved=true; }
        fl.setAttrs({ finish:u.getAttr('finish'), grade:u.getAttr('grade'), hft:u.getAttr('hft')||defOf(u).heightFt });
        put(fl, fw, (fl.getAttr('dft')||defOf(fl).depthFt)*FT);
        // the loft filler over it: the loft's side panel, made to the filler's width
        const loft=layer.find('.modular').filter(x=>isLoftG(x) && inLine(x)).sort((p, q)=>Math.abs(al(p, f)-e)-Math.abs(al(q, f)-e))[0];
        let sp=lsps.shift(); if(lsps.length) moved=true; lsps.forEach(x=>x.destroy());
        if(loft && window.HL_CLOSURE){
          const id=HL_CLOSURE_AT(sd>0 ? 'loftSideR' : 'loftSideL', loft) || HL_CLOSURE_AT('loftSideL', loft);
          if(id && MODULES[id]){
            if(sp && sp.getAttr('modType')!==id){ sp.destroy(); sp=null; }
            if(!sp){ addModule(id); sp=layer.find('.modular').slice(-1)[0]; moved=true; }
            sp.setAttrs({ finish:loft.getAttr('finish'), grade:loft.getAttr('grade'), hft:loft.getAttr('hft')||defOf(sp).heightFt });
            put(sp, fw, (sp.getAttr('dft')||defOf(sp).depthFt)*FT); } }
        if(!moved) return; n++; if(said) said.push(`${roomName(roomOf(u))}: ${(defOf(u).hl||{}).code||'the wardrobe'}${d ? ` ${w0} → ${w1} mm,` : ''} a ${mm(fw)} mm filler at its side against the wardrobe across its end${loft ? ', the loft filler over it' : ''}${mm(fw)>100 ? ` (check: over 100 mm, the wardrobe could not take more)` : mm(fw)>55 ? ` (check: over the 50 mm filler)` : ''}`); });
    });
    // a wardrobe run's open side, where no wall closes it: a 50 mm filler with its side closed beyond the end, where the
    // floor is free for it (the pass below puts the loft's side panel over it)
    openEnds().filter(o=>o.level==='floor' && isMain(o.end)).forEach(o=>{ if(closeFloor(o, said)) n++; });
    // and over every other wardrobe filler beside a loft (at a wall too), the loft's side panel to its width (PD, 13 Dec
    // 2026: "a loft filler over a wall filler to make it look more uniform")
    layer.find('.modular').filter(x=>isFillG(x) && (defOf(x).mountFt||0)<1 && x.getLayer()).forEach(fl=>{
      const f=FR(fl), fx=-f.ay, fy=f.ax, acr=p=>p[0]*fx+p[1]*fy, rot=fl.rotation(), Df=(fl.getAttr('dft')||defOf(fl).depthFt)*FT, back=acr([fl.x(), fl.y()])-Df/2;
      const c=al(fl, f), w=fl.getAttr('wft')*FT, lo=c-w/2, hi=c+w/2;
      const line=x=>Math.abs(((x.rotation()-rot)%360+360)%360)<1 && Math.abs(acr([x.x(), x.y()])-(back+(x.getAttr('dft')||defOf(x).depthFt||0)*FT/2))<px(40);
      const loft=layer.find('.modular').filter(x=>isLoftG(x) && line(x)).find(x=>{ const k=al(x, f), h=half(x); return Math.abs(k-h-hi)<px(10) || Math.abs(k+h-lo)<px(10); });
      if(!loft || !window.HL_CLOSURE) return;
      if(layer.find('.modular').some(x=>isLsp(x) && line(x) && Math.abs(al(x, f)-c)<w/2+px(2))) return;
      const toLo=Math.abs(al(loft, f)-half(loft)-hi)<px(10), id=HL_CLOSURE_AT(toLo ? 'loftSideL' : 'loftSideR', loft);
      if(!id || !MODULES[id]) return;
      addModule(id); const sp=layer.find('.modular').slice(-1)[0];
      sp.setAttrs({ finish:loft.getAttr('finish'), grade:loft.getAttr('grade'), hft:loft.getAttr('hft')||defOf(sp).heightFt });
      sp.rotation(rot); sp.setAttr('wft', w/FT); sp.offsetX(w/2); const D2=(sp.getAttr('dft')||defOf(sp).depthFt)*FT, k=back+D2/2;
      sp.position({ x:f.ax*c+fx*k, y:f.ay*c+fy*k }); redrawModule(sp); repriceModule(sp);
      n++; if(said) said.push(`${roomName(roomOf(fl))}: a ${mm(w)} mm loft filler over the wardrobe's filler`); });
    return n;
  }
  const lookOf=g=>({ finish:g.getAttr('finish'), grade:g.getAttr('grade') });
  // a run's looks: its wardrobes' and its lofts'
  const looksOf=(parts, g)=>{ const m=parts.find(isMain) || g, l=parts.find(x=>/loft/i.test(roleOf(x)) && !/filler|side panel/i.test(roleOf(x)));
    return { main:lookOf(m), loft:l ? lookOf(l) : null }; };
  const words=made=>{ const m=made.filter(isMain); return `${m.length} wardrobe${m.length!==1?'s':''} (${mm(m.reduce((t, x)=>t+x.getAttr('wft')*FT, 0))} mm)`; };
  const done=()=>{ try{ closeEnds(); }catch(e){ console.warn('[wardrobe ends]', e); } if(typeof restackFloor==='function') restackFloor(); layer.batchDraw(); if(typeof renderProps==='function') renderProps(); if(window.SCHomes && SCHomes.changed) SCHomes.changed(); };

  // the run pulled (or pushed) to `at` (px along its wall) from the end `end` ('a' or 'b')
  function extend(g, at, end){
    const R=run(g); if(!R) return false;
    const { room, side }=R, L=lenOf(room, side);
    let lo=end==='a' ? Math.min(at, R.b-px(350)) : R.a, hi=end==='b' ? Math.max(at, R.a+px(350)) : R.b;
    lo=Math.max(0, lo); hi=Math.min(L, hi);
    const mid=(R.a+R.b)/2, st=free(room, side, R.parts).find(([p, q])=>mid>=p && mid<=q);   // the clear stretch the run stands in
    if(!st){ toast(`No clear wall to run this wardrobe along.`); return false; }
    const edge=px(150), cut=[end==='a' && at<st[0]-px(5) && st[0]>edge && st[0], end==='b' && at>st[1]+px(5) && st[1]<L-edge && st[1]].filter(Boolean);   // the pulled end held short of the wall
    lo=Math.max(lo, st[0]); hi=Math.min(hi, st[1]);
    const look=looksOf(R.parts, g), was=R.b-R.a;
    const made=lay(room, side, lo, hi, look, R.parts);
    if(!made.length){ toast(`No wardrobe fits ${mm(hi-lo)} mm here.`); done(); return false; }
    done();
    toast(`${roomName(room)}: the wardrobe run made ${mm(hi-lo)} mm (was ${mm(was)} mm), ${words(made)} with lofts and fillers${cut.length ? `; it stops at ${mm(cut[0])} mm along the wall, where a door, its swing, a window, an opening or a unit is` : ''}. Ctrl+Z undoes it.`, 7000);
    return true;
  }
  // the run taken to the corner at its end `end`, and on round it along the next wall to `to` (px along that wall)
  function turn(g, end, to){
    const R=run(g); if(!R) return false;
    const { room, side }=R, L=lenOf(room, side);
    const next=H(side) ? (end==='a' ? 'L' : 'R') : (end==='a' ? 'T' : 'B');
    const fromStart=H(side) ? side==='T' : side==='L';      // the corner is at the start of the next wall (its top or left end)
    if(!extend(g, end==='a' ? 0 : L, end)) return false;
    const N=lenOf(room, next), want=fromStart ? [0, Math.min(N, to)] : [Math.max(0, to), N];
    const st=free(room, next).filter(([p, q])=>q>want[0]+px(300) && p<want[1]-px(300)).sort((x, y)=>fromStart ? x[0]-y[0] : y[1]-x[1])[0];
    if(!st){ toast(`The run reaches the corner; the ${({ T:'top', B:'bottom', L:'left', R:'right' })[next]} wall has no clear space beside it for the next leg.`); return true; }
    const lo=Math.max(want[0], st[0]), hi=Math.min(want[1], st[1]);
    if(hi-lo<px(350)){ toast(`The run reaches the corner; only ${mm(hi-lo)} mm is clear on the next wall, too short for a wardrobe.`); return true; }
    const made=lay(room, next, lo, hi, run(g) ? looksOf(run(g).parts, g) : lookOf(g));
    done();
    toast(`${roomName(room)}: an L, the run taken to the corner and ${words(made)} on round it (${mm(hi-lo)} mm)${(fromStart ? want[1]>hi : want[0]<lo) ? ', up to the door, its swing, a window or a unit' : ''}. Ctrl+Z undoes it.`, 7000);
    return true;
  }

  // a wardrobe's L into the next part of the same room (an L-shaped bedroom drawn as two rooms joined by an open wall,
  // PD 13 Dec 2026: "run from the side of the entrance door up to where it is right now, so the entire L shape"): the run's
  // end meets the other part's wall standing at right angles; the second leg goes up that wall to the handle
  function turnInto(g, end, p, q){
    const R=run(g); if(!R) return false;
    const { room, side }=R, rx=room.x(), ry=room.y(), at=end==='a' ? R.a : R.b, tol=px(120);
    const E=side==='T' ? { x:rx+at, y:ry } : side==='B' ? { x:rx+at, y:ry+room.height() } : side==='L' ? { x:rx, y:ry+at } : { x:room.x()+room.width(), y:ry+at };
    const cands=(H(side) ? ['L', 'R'] : ['T', 'B']).map(s=>{ const line=s==='L' ? q.x() : s==='R' ? q.x()+q.width() : s==='T' ? q.y() : q.y()+q.height();
      const d=H(side) ? Math.abs(line-E.x) : Math.abs(line-E.y); return { s, d }; }).filter(c=>c.d<=tol).sort((x, y)=>x.d-y.d);
    if(!cands.length){ toast(`The handle is in ${roomName(q)}, but no wall there meets this wardrobe's end: pull it along a wall of ${roomName(room)}, or past the end of its wall for an L.`); return false; }
    const s=cands[0].s, N=lenOf(q, s), t0=H(s) ? E.x-q.x() : E.y-q.y(), t1=H(s) ? p.x-q.x() : p.y-q.y();
    let lo=Math.max(0, Math.min(t0, t1)), hi=Math.min(N, Math.max(t0, t1));
    const st=free(q, s).filter(([a, b])=>b>lo+px(300) && a<hi-px(300)).sort((x, y)=>Math.abs((x[0]+x[1])/2-t0)-Math.abs((y[0]+y[1])/2-t0))[0];
    if(!st){ toast(`${roomName(q)}: no clear wall from this wardrobe's end to the handle (a door, its swing or a window is there).`); return false; }
    const want=[lo, hi]; lo=Math.max(lo, st[0]); hi=Math.min(hi, st[1]);
    if(hi-lo<px(350)){ toast(`${roomName(q)}: only ${mm(hi-lo)} mm clear there, too short for a wardrobe.`); return false; }
    const made=lay(q, s, lo, hi, looksOf(R.parts, g));
    if(!made.length){ toast(`No wardrobe fits ${mm(hi-lo)} mm there.`); return false; }
    done();
    toast(`${roomName(q)}: an L with the wardrobe in ${roomName(room)}, ${words(made)} on its ${({ T:'top', B:'bottom', L:'left', R:'right' })[s]} wall (${mm(hi-lo)} mm)${(want[0]<lo-px(5) || want[1]>hi+px(5)) ? ', held short where a door, its swing or a window is' : ''}. Ctrl+Z undoes it.`, 7000);
    return true;
  }

  /* ---------------- pulling any other unit: wider inside its sizes, then more of it (PD, 13 Dec 2026) ----------------
     PD: "give me the same capabilities ... in the kitchen units and other units too. As long as it's within the size, it's
     not a problem at all, and if it's outside the size, you should add an additional unit and pull it out." A unit pulled
     at one end grows into the free space on that side up to its largest size (js/unit_tools.js: nothing is pushed along);
     past that, more of the same unit go beside it, made to share what is left equally inside their sizes, in its finish,
     grade and fronts; what is too short for one more is left and said. Pushed in, it is made narrower, to its least. A
     counter over a kitchen's base units follows them to the new end. One carcass at a time, as resizing is: the units
     added are new carcasses beside it, never another unit moved. */
  const FR=g=>{ const r=g.rotation()*Math.PI/180; return { ax:Math.cos(r), ay:Math.sin(r) }; };
  const al=(g, f)=>g.x()*f.ax+g.y()*f.ay;
  const MMF=304.8, toMm=p=>p/FT*MMF;
  const pullable=g=>{ if(!g || !g.getAttr || !g.getAttr('isModular') || isWr(g)) return false; const d=defOf(g);
    if(!d.hl || /^(hlslab|hlvtop|hlboard)$/.test(d.d2) || d.kind==='run' || d.toWidth || d.closureOf) return false;
    if(typeof isAppliance==='function' && isAppliance(d)) return false; return !/filler|skirting|plinth|side panel|end panel|counter/i.test(roleOf(g)); };
  const SKIP=['x', 'y', 'id', 'scid', 'uid', 'name', 'offsetX', 'offsetY', 'rotation', 'wft', 'price', 'draggable', 'scaleX', 'scaleY', 'visible', 'opacity'];
  function copyBeside(g, wPx, centreAlong){
    addModule(g.getAttr('modType')); const n=layer.find('.modular').slice(-1)[0], f=FR(g), A=g.getAttrs(), keep={};
    Object.keys(A).forEach(k=>{ if(!SKIP.includes(k) && !n.hasName(k)) keep[k]=(A[k] && typeof A[k]==='object') ? JSON.parse(JSON.stringify(A[k])) : A[k]; });
    n.setAttrs(keep); n.setAttr('wft', wPx/FT); n.offsetX(wPx/2); n.offsetY(g.offsetY()); n.rotation(g.rotation());
    const d=centreAlong-al(g, f); n.position({ x:g.x()+f.ax*d, y:g.y()+f.ay*d }); redrawModule(n); repriceModule(n); return n;
  }
  // the counter over a kitchen's base units taken on to the run's new end `to`, keeping its overhang there: its end near
  // the unit's end before the pull or after it (js/unit_tools.js spanTo moves a counter that ends with the unit)
  function counterFollow(g, ends, to, sd){
    if(!((defOf(g).hl||{}).counter_top)) return 0; const f=FR(g), room=roomOf(g); let n=0;
    layer.find('.modular').filter(c=>defOf(c).d2==='hlslab' && roomOf(c)===room && Math.round(c.rotation())===Math.round(g.rotation())).forEach(c=>{
      const cc=al(c, f), w=c.getAttr('wft')*FT/2, a=cc-w, b=cc+w, e=sd>0 ? b : a, near=ends.map(x=>sd*(e-x)).filter(o=>o>-px(5) && o<px(40));
      if(!near.length) return; const over=Math.max(0, Math.min(...near)), ne=to+sd*over, na=sd>0 ? a : ne, nb=sd>0 ? ne : b;
      if(Math.abs((nb-na)-2*w)<px(1)) return;
      c.setAttr('wft', (nb-na)/FT); c.offsetX((nb-na)/2); const d=(na+nb)/2-cc; c.position({ x:c.x()+f.ax*d, y:c.y()+f.ay*d }); redrawModule(c); repriceModule(c); n++; });
    return n;
  }
  // how far a pull would go: what this unit grows by and the units it adds (no change made)
  function plan(g, end, T){
    const f=FR(g), d=defOf(g), sd=end==='b' ? 1 : -1, c=al(g, f), W=g.getAttr('wft')*FT, edge=c+sd*W/2, want=sd*(T-edge), cur=Math.round(toMm(W));
    const r=window.SCUnitSize && SCUnitSize.sizes ? SCUnitSize.sizes(g) : null, fixed=!r || !(r.max>r.min);
    if(want<0){ if(fixed) return { kind:'fixed', cur }; const to=HL_SNAP_W(d, Math.max(r.min, cur+toMm(want)), 'down') || r.min; return { kind:'shrink', cur, to, min:r.min, sd, f, c, W, edge }; }
    const fr=SCUnitSize.reachExact(g, want/FT+0.5), freePx=(sd>0 ? fr.plus : fr.minus)*FT+px(1.5)+(window.HL_KITCHEN_SLACK ? HL_KITCHEN_SLACK(g, sd) : 0), avail=Math.min(want, freePx);   // a kitchen unit may take its row's filler at that end too (HL_KITCHEN_REFILL after)
    let grow=0, adds=[], rem=0; const max=fixed ? cur : r.max, min=fixed ? cur : r.min, total=cur+toMm(avail);
    if(fixed){ const k=Math.floor((toMm(avail)+0.5)/cur); for(let i=0; i<k; i++) adds.push(cur); rem=toMm(avail)-k*cur; }
    else if(total<=max+0.5){ const to=HL_SNAP_W(d, total, 'down'); grow=Math.max(0, to-cur); rem=total-cur-grow; }
    else {                                                                                    // shared out equally, as a wardrobe's doors are
      let k=Math.ceil(total/max), each=HL_SNAP_W(d, total/k, 'down'); if(each<min){ k=Math.max(1, Math.floor(total/max)); each=max; }   // can't share it inside the sizes: the largest, the rest left
      grow=each-cur; for(let i=1; i<k; i++) adds.push(each); rem=total-each*k; }
    return { kind:'grow', cur, grow, adds, left:Math.max(0, Math.round(rem)), short:want>freePx+px(5) ? Math.round(toMm(freePx)) : null, sd, f, c, W, edge, max, min, fixed };
  }
  function pull(g, end, T){
    if(window.SCHomes && SCHomes.locked && SCHomes.locked()) return false;
    const P=plan(g, end, T), d=defOf(g), name=(d.hl||{}).code || d.n || 'the unit';
    const snap=window.HL_KITCHEN_BEFORE ? HL_KITCHEN_BEFORE(g) : null, refill=()=>{ const t=snap && window.HL_KITCHEN_REFILL ? HL_KITCHEN_REFILL(snap, g) : ''; return t ? ` In the run, ${t}.` : ''; };   // the fillers made again after (PD, 13 Dec 2026)
    if(P.kind==='fixed'){ toast(`${name} is made at one size only: it can't be made narrower.`); return false; }
    if(P.kind==='shrink'){ if(P.to>=P.cur){ toast(`${name} is ${P.cur} mm, its least: it can't be made narrower.`); return false; }
      const cut=(P.cur-P.to)/MMF*FT, a=P.c-P.W/2, b=P.c+P.W/2; SCUnitSize.span(g, P.sd>0 ? a : a+cut, P.sd>0 ? b-cut : b);
      const rf=refill(); done(); toast(`${name} made ${P.to} mm (was ${P.cur})${P.to===P.min ? ', its least' : ''}.${rf} Ctrl+Z undoes it.`); return true; }
    if(!P.grow && !P.adds.length){ toast(P.short!=null ? `No room to pull ${name} that way: ${P.short} mm free beside it before the next unit, a wall or a door.` : `Pull it further to make it wider.`); return false; }
    const a=P.c-P.W/2, b=P.c+P.W/2, gp=P.grow/MMF*FT;
    if(Math.abs(gp)>0.01) SCUnitSize.span(g, P.sd>0 ? a : a-gp, P.sd>0 ? b+gp : b);
    let at=P.edge+P.sd*gp; const made=[];
    P.adds.forEach(w=>{ const wp=w/MMF*FT; made.push(copyBeside(g, wp, at+P.sd*wp/2)); at+=P.sd*wp; });
    counterFollow(g, [P.edge, P.edge+P.sd*gp], at, P.sd);                                                   // the counter (made to this unit's new end already) on over the new ones
    const rf=refill(); done();
    toast(`${name}: ${P.grow ? `made ${P.cur+P.grow} mm (was ${P.cur})${P.cur+P.grow>=P.max && !P.fixed ? ', its largest' : ''}` : `kept at ${P.cur} mm`}${made.length ? `, and ${made.length} more beside it (${P.adds.join(' + ')} mm)` : ''}${P.left>=20 ? `; ${P.left} mm left over, too short for another (its least is ${P.min} mm)` : ''}${P.short!=null ? `; it stops ${P.short} mm along, at the next unit, a wall or a door` : ''}.${rf} Ctrl+Z undoes it.`, 7000);
    return true;
  }

  /* ---------------- the handles on the plan ---------------- */
  const UI=typeof uiLayer!=='undefined' ? uiLayer : null; if(!UI) return;
  let handles=[], ghost=null, sel=null;
  function clear(){ handles.forEach(h=>h.destroy()); handles=[]; if(ghost){ ghost.destroy(); ghost=null; } sel=null; UI.batchDraw(); }
  const handle=(at, s)=>{ const h=new Konva.Group({ draggable:true, name:'wrExtend' }); h.position(at); h.scale({ x:1/s, y:1/s });
    h.add(new Konva.Circle({ radius:11, fill:'#284180', stroke:'#fff', strokeWidth:2, shadowColor:'#000', shadowOpacity:0.25, shadowBlur:4 }));
    h.add(new Konva.Text({ text:'⟷', fontSize:13, fill:'#fff', fontStyle:'700', x:-8, y:-7, listening:false }));
    h.on('mouseenter', ()=>{ stage.container().style.cursor='grab'; }); h.on('mouseleave', ()=>{ stage.container().style.cursor=''; });
    h.on('mousedown touchstart', e=>{ e.cancelBubble=true; }); return h; };
  function ghostOn(s){ if(ghost) return ghost; ghost=new Konva.Group({ listening:false });
    ghost.add(new Konva.Line({ points:[0, 0, 0, 0], closed:true, stroke:'#E71C24', dash:[6, 4], strokeWidth:1.5/s, fill:'rgba(231,28,36,0.07)' }));
    const lab=new Konva.Label(); lab.add(new Konva.Tag({ fill:'#1b1d22', cornerRadius:4 })); lab.add(new Konva.Text({ fontFamily:'Lato', fontSize:12, fontStyle:'700', fill:'#fff', padding:5 })); ghost.add(lab); UI.add(ghost); return ghost; }
  function ghostSet(s, quad, text, p){ const G=ghostOn(s), [ln, lab]=G.getChildren(); ln.points(quad ? quad.flatMap(q=>[q.x, q.y]) : [0, 0, 0, 0]);
    lab.getText().text(text); lab.scale({ x:1/s, y:1/s }); lab.position({ x:p.x+14/s, y:p.y-30/s }); UI.batchDraw(); }
  const roomAtPt=p=>layer.find('.room').find(r=>p.x>r.x() && p.x<r.x()+r.width() && p.y>r.y() && p.y<r.y()+r.height()) || null;
  function show(g){
    clear(); if(!g || !g.hasName || !g.hasName('modular') || (window.PlanStage && PlanStage.status && PlanStage.status()==='draft')) return;
    if(window.SC_LOCKED || (window.SCHomes && SCHomes.locked && SCHomes.locked())) return;
    if(isWr(g)) return showRun(g);
    if(pullable(g)) return showUnit(g);
  }
  function showUnit(g){
    sel=g; const s=stage.scaleX(), f=FR(g), W=g.getAttr('wft')*FT, D=(g.getAttr('dft')||2)*FT, fx=-f.ay, fy=f.ax;
    ['a', 'b'].forEach(end=>{ const sd=end==='b' ? 1 : -1, h=handle({ x:g.x()+f.ax*sd*W/2, y:g.y()+f.ay*sd*W/2 }, s);
      h.on('dragmove', ()=>{ const p=h.position(), T=p.x*f.ax+p.y*f.ay, P=plan(g, end, T), c=al(g, f), e0=c-sd*W/2;
        let e1, text;
        if(P.kind==='fixed'){ e1=c+sd*W/2; text='Made at one size only'; }
        else if(P.kind==='shrink'){ e1=c+sd*(W/2-(P.cur-P.to)/MMF*FT); text=`${P.to} mm${P.to===P.min ? ' (its least)' : ''}`; }
        else { const tot=P.grow+P.adds.reduce((t, x)=>t+x, 0); e1=c+sd*(W/2+tot/MMF*FT);
          text=`${P.cur+P.grow} mm${P.adds.length ? ` + ${P.adds.length} more (${P.adds.join(' + ')})` : ''}${P.short!=null ? ` · stops: ${P.short} mm free` : ''}`; }
        const lo=Math.min(e0, e1), hi=Math.max(e0, e1), pt=(t, k)=>{ const dd=t-c; return { x:g.x()+f.ax*dd+fx*k*D/2, y:g.y()+f.ay*dd+fy*k*D/2 }; };
        ghostSet(s, [pt(lo, -1), pt(hi, -1), pt(hi, 1), pt(lo, 1)], text, p); });
      h.on('dragend', ()=>{ const p=h.position(), T=p.x*f.ax+p.y*f.ay, g0=sel; clear(); stage.container().style.cursor=''; pull(g0, end, T); if(g0.getLayer() && typeof selectNode==='function') selectNode(g0); });
      UI.add(h); handles.push(h); });
    UI.batchDraw();
  }
  function showRun(g){
    const R=run(g); if(!R) return; sel=g;
    const { room, side, depth }=R, rx=room.x(), ry=room.y(), rw=room.width(), rh=room.height(), W=typeof WALL_HALF==='number' ? WALL_HALF : 3;
    const across=side==='T' ? ry+W+depth/2 : side==='B' ? ry+rh-W-depth/2 : side==='L' ? rx+W+depth/2 : rx+rw-W-depth/2;
    const pt=t=>H(side) ? { x:rx+t, y:across } : { x:across, y:ry+t };
    const s=stage.scaleX(), L=lenOf(room, side), mid=(R.a+R.b)/2, st=free(room, side, R.parts).find(([p, q])=>mid>=p && mid<=q) || [R.a, R.b];
    // which way a drop goes: along the wall; past the wall's end into the room, an L round the corner; into the next part of
    // the room (an open join), an L there
    const mode=(p, t)=>{ const off=H(side) ? Math.abs(p.y-across) : Math.abs(p.x-across); if(off<=depth/2+px(450)) return 'along';
      const q=roomAtPt(p); if(q && q!==room) return 'into'; return (t<depth+px(300) || t>L-depth-px(300)) ? 'turn' : 'along'; };
    ['a', 'b'].forEach(end=>{ const h=handle(pt(end==='a' ? R.a : R.b), s);
      h.on('dragmove', ()=>{ const p=h.position(), t=H(side) ? p.x-rx : p.y-ry, from=end==='a' ? R.b : R.a, m=mode(p, t);
        let lo=Math.max(0, Math.min(t, from)), hi=Math.min(L, Math.max(t, from)), text;
        if(m==='along'){ const held=lo<st[0]-px(5) || hi>st[1]+px(5); lo=Math.max(lo, st[0]); hi=Math.min(hi, st[1]);
          text=`${mm(hi-lo)} mm${held ? ` · the most this wall takes (a ${(end==='a' ? st[0] : st[1])>px(150) && (end==='a' ? st[0] : st[1])<L-px(150) ? 'door, window or opening' : 'wall'} there)${(end==='a' ? st[0]<depth : st[1]>L-depth) ? '; pull into the room to turn the corner' : ''}` : ''}`; }
        else text=m==='into' ? `An L into ${roomName(roomAtPt(p))}` : 'Round the corner: an L';
        const a0=pt(lo), b0=pt(hi), q=H(side) ? [{ x:a0.x, y:across-depth/2 }, { x:b0.x, y:across-depth/2 }, { x:b0.x, y:across+depth/2 }, { x:a0.x, y:across+depth/2 }]
          : [{ x:across-depth/2, y:a0.y }, { x:across+depth/2, y:a0.y }, { x:across+depth/2, y:b0.y }, { x:across-depth/2, y:b0.y }];
        ghostSet(s, q, text, p); });
      h.on('dragend', ()=>{ const p=h.position(), t=H(side) ? p.x-rx : p.y-ry, m=mode(p, t), g0=sel; clear(); stage.container().style.cursor='';
        if(m==='turn'){ const nextSide=H(side) ? (t<L/2 ? 'L' : 'R') : (t<L/2 ? 'T' : 'B'), to=H(nextSide) ? p.x-rx : p.y-ry; turn(g0, t<L/2 ? 'a' : 'b', to); }
        else if(m==='into') turnInto(g0, end, p, roomAtPt(p));
        else { const before=R.b-R.a, lo=Math.max(st[0], Math.min(t, end==='a' ? R.b : R.a)), hi=Math.min(st[1], Math.max(t, end==='a' ? R.b : R.a));
          const pulledOut=sd0=>sd0; if((hi-lo)<=before+px(30) && (end==='a' ? t<R.a : t>R.b)) toast(`This wardrobe already runs ${mm(before)} mm, as far as this wall's clear space goes. Pull the handle into the room past the wall's end, or into the next part of the room, to make an L.`, 7000);
          else extend(g0, Math.max(0, Math.min(L, t)), end); }
        const mains=layer.find('.modular').filter(x=>x.getAttr('modType') && isMain(x) && roomOf(x)===room), n=mains.find(x=>modSide(x)===side) || mains[0] || null; if(n && typeof selectNode==='function') selectNode(n); });
      UI.add(h); handles.push(h); });
    UI.batchDraw();
  }
  // follow the selection (js/editor.js selectNode) and the zoom
  if(typeof window.selectNode==='function'){ const _sel=window.selectNode; window.selectNode=function(node){ const r=_sel.apply(this, arguments); try{ show(node); }catch(e){ console.warn('[pull]', e); } return r; }; }
  stage.on('wheel.wrx dragend.wrx', ()=>{ if(sel && sel.getLayer && sel.getLayer()) setTimeout(()=>show(sel), 30); });
  layer.on('dragmove.wrx', e=>{ if(sel && e.target===sel) clear(); });

  // A click only selects (PD, 14 Dec 2026, of the canvas: "a lot of things are just unnecessary"; selecting a wardrobe closed its
  // run's ends, said so and moved the selection to a loft panel). The ends are closed by Plan the wardrobes (planRuns).
  /* ---------------- the whole wardrobe dragged (PD, 14 Dec 2026) ----------------
     PD, on his test home's master bedroom: "this M bedroom wardrobe is still not dragging"; "when an element is resized, it
     should just freely resize the structure and then recalculate the front facade and everything else based on that";
     "Either I can drag it out without a back and then drag it into that L side after that, or I should be able to just drag
     it, and it just takes shape in the ... stretch of dragging". A wardrobe was its pieces (boxes, lofts, fillers, side
     panels), and a box dragged alone was held by the ones beside it and went back. Now any piece drags the whole run.
     Let go against a wall (within 450 mm of it) and the run is laid again there, centred where it was dropped, made to that
     wall's clear stretch: its width where the stretch takes it, else the stretch's own (shutters, lofts and fillers worked out
     again as a first design lays them, each piece in its own part's finish). Let go in the open and it stays there, as it
     is, to be dragged onto a wall after. Made shorter by a short wall, it keeps its width to go back to on a longer one (until
     a handle sets a new one). js/editor.js seatModule asks SC_WR_DROP first. */
  let dragRun=null;
  layer.on('dragstart.wrrun', e=>{ const g=e.target; dragRun=null; if(!g || !g.getAttr || !g.getAttr('isModular') || !isWr(g)) return;
    if(window.SCHomes && SCHomes.locked && SCHomes.locked()) return;
    const R=run(g); if(!R) return; R.parts=R.parts.concat(sidesOf(R)); dragRun={ g, R, w:Math.max(R.b-R.a, ...R.parts.map(x=>+x.getAttr('wrWant')||0)), at:R.parts.map(x=>({ x, p:x.position() })), g0:g.position(), looks:looksOf(R.parts, g) }; });
  layer.on('dragmove.wrrun', e=>{ if(!dragRun || e.target!==dragRun.g) return; const d={ x:dragRun.g.x()-dragRun.g0.x, y:dragRun.g.y()-dragRun.g0.y };
    dragRun.at.forEach(({ x, p })=>{ if(x!==dragRun.g && x.getLayer()) x.position({ x:p.x+d.x, y:p.y+d.y }); }); layer.batchDraw(); });
  // PD, 14 Dec 2026, on the same home, after the drop above: "I wanted to push it back by just a little bit so that it fits and
  // it feels uniform, and then it went back to that original position ... let me drag freely, and once my dragging is
  // complete and the space is covered, then I ask it to be planned. It plans the wardrobes with uniformity across the
  // board." So a dropped run stays exactly where it is let go, its pieces marked wrFree, and nothing lays, closes or
  // snaps it (the ends are closed only by Plan the wardrobes, plan() below, from the wardrobe's panel).
  window.SC_WR_DROP=function(g){
    const D=dragRun; dragRun=null; if(!D || D.g!==g) return null;
    const d={ x:g.x()-D.g0.x, y:g.y()-D.g0.y };
    if(Math.hypot(d.x, d.y)<px(10)){ D.at.forEach(({ x, p })=>{ if(x.getLayer()) x.position(p); }); return { side:modSide(g), put:true }; }   // a click, not a drag
    D.at.forEach(({ x })=>{ if(x.getLayer()) x.setAttr('wrFree', true); });
    const turned=turnToWall(D.at.map(o=>o.x).filter(x=>x.getLayer()), modSide(g), d);
    if(typeof restackFloor==='function') restackFloor(); layer.batchDraw();
    if(typeof renderProps==='function') renderProps(); if(window.SCHomes && SCHomes.changed) SCHomes.changed();
    if(turned) toast(`The wardrobe turned to stand against the ${turned} wall, where you let it go. Plan the wardrobes in its panel when the space is covered. Ctrl+Z undoes it.`, 6500);
    else if(!D.told){ toast('The wardrobe stays where you let it go. When the space is covered, press Plan the wardrobes in its panel: each run is made to its wall, evenly, with its lofts and fillers. Ctrl+Z undoes a drag.', 6500); }
    return { side:modSide(g), put:true, free:true };
  };
  // a run let go near another wall turns to stand against it (PD, 14 Dec 2026: "make the wardrobe turn when dragged to another
  // wall"): where the wall nearest the run's dropped outline (within 450 mm of it) is not the one its back was on, every piece
  // is turned about the run's middle to face the room from that wall, its back put against the wall's face, kept where it was
  // dropped along it (inside the room). Returns the wall's name, or '' when it stays as it is.
  const ROT={ T:0, R:90, B:180, L:270 }, WNAME={ T:'top', B:'bottom', L:'left', R:'right' };
  function turnToWall(ps, from, moved){
    if(!ps.length) return '';
    const bbOf=()=>{ const b=ps.map(x=>x.getClientRect({ relativeTo:layer, skipStroke:true, skipShadow:true })); const x0=Math.min(...b.map(r=>r.x)), y0=Math.min(...b.map(r=>r.y));
      return { x:x0, y:y0, w:Math.max(...b.map(r=>r.x+r.width))-x0, h:Math.max(...b.map(r=>r.y+r.height))-y0 }; };
    let b=bbOf(); const c={ x:b.x+b.w/2, y:b.y+b.h/2 }, room=roomAtPt(c); if(!room) return '';
    const rx=room.x(), ry=room.y(), rw=room.width(), rh=room.height(), WH=typeof WALL_HALF==='number' ? WALL_HALF : 3;
    const gap={ T:b.y-(ry+WH), B:ry+rh-WH-(b.y+b.h), L:b.x-(rx+WH), R:rx+rw-WH-(b.x+b.w) };
    // PD, 14 Dec 2026: "I am also unable to move the selected wardrobe towards the other one ... If I place the carcase
    // straight or in an L, it doesn't matter, right? I should be able to place it." Slid along its own wall, a run never turns;
    // and the dashed line where two parts of one room meet is no wall to turn to.
    if(from && gap[from]!=null && gap[from]<px(150)) return '';
    const parts=window.SCSpace ? SCSpace.of(room).filter(r=>r!==room) : [], m=WH+px(40);
    const open=sd=>{ const lo=H(sd) ? Math.max(b.x, rx) : Math.max(b.y, ry), hi=H(sd) ? Math.min(b.x+b.w, rx+rw) : Math.min(b.y+b.h, ry+rh); if(hi<=lo) return false;
      const t=(lo+hi)/2, p=sd==='T' ? { x:t, y:ry-m } : sd==='B' ? { x:t, y:ry+rh+m } : sd==='L' ? { x:rx-m, y:t } : { x:rx+rw+m, y:t };
      return parts.some(r=>p.x>r.x() && p.x<r.x()+r.width() && p.y>r.y() && p.y<r.y()+r.height()); };
    const to=Object.keys(gap).filter(sd=>!open(sd)).sort((p, q)=>gap[p]-gap[q])[0];
    if(!to || to===from || gap[to]>px(450)) return '';
    // only where it was taken there: moved more toward that wall than away from its own (a run pulled a little off its wall,
    // its end near the next one, stays as it is)
    if(moved){ const toward={ T:-moved.y, B:moved.y, L:-moved.x, R:moved.x }, away={ T:moved.y, B:-moved.y, L:moved.x, R:-moved.x };
      if(toward[to]<=Math.max(px(150), away[from])) return ''; }
    const d=((ROT[to]-ROT[from])%360+360)%360, t=d*Math.PI/180, co=Math.round(Math.cos(t)), si=Math.round(Math.sin(t));
    ps.forEach(x=>{ const dx=x.x()-c.x, dy=x.y()-c.y; x.position({ x:c.x+dx*co-dy*si, y:c.y+dx*si+dy*co }); x.rotation(((x.rotation()||0)+d)%360); });
    b=bbOf();
    let mx=to==='L' ? rx+WH-b.x : to==='R' ? rx+rw-WH-(b.x+b.w) : 0, my=to==='T' ? ry+WH-b.y : to==='B' ? ry+rh-WH-(b.y+b.h) : 0;
    if(H(to)) mx=Math.max(rx+WH-b.x, Math.min(rx+rw-WH-(b.x+b.w), 0)); else my=Math.max(ry+WH-b.y, Math.min(ry+rh-WH-(b.y+b.h), 0));
    ps.forEach(x=>{ x.position({ x:x.x()+mx, y:x.y()+my }); if(typeof redrawModule==='function') redrawModule(x); });
    return WNAME[to];
  }
  /* ---------------- a side shutter, only when asked (PD, 14 Dec 2026) ----------------
     PD: "the thinnest that we can do ... we also do those side panels, which open from the side? You hang clothes, and you
     put the iron rod and all of that in. It is not a standard size; it's a different, separate size by design"; "Side
     shutter only when I ask". SKU Creator V3's loop W2 layout SS: "Side shutter (shallow, screwed to the wardrobe beside it)",
     400 to 600 mm wide (usually 500, 510) and 150 to 300 deep (data/wardrobe-layouts.json). It stands at a run's open end,
     its back on the end wardrobe's side and its door facing away along the wall, as wide as the wardrobe is deep (within
     400 to 600) and as deep as the floor beyond the end allows (300, down to 150; refused under that). It replaces the
     floor filler at that end; the loft's side panel stays. Drawn and priced for now as the catalogue's one-shutter wardrobe
     at its size (a ballpark, as V3's TV unit): V3 builds it, SpaceCraft doesn't yet ask V3 for its parts. */
  const SIDE={ w:[400, 600], d:[150, 300], id:'v3_side_shutter' };
  (function sideDef(){
    if(typeof MODULES==='undefined' || MODULES[SIDE.id]) return;
    const b=Object.keys(MODULES).map(k=>MODULES[k]).filter(d=>d && d.d2==='hl' && d.hl && /^wardrobe1(Low)?$/.test(d.hl.role||'') && !d.discontinued && !d.v3side).sort((x, y)=>x.wFt-y.wFt)[0];
    if(!b) return;
    const S=b.sizes||{}, ft=v=>v/304.8;
    MODULES[SIDE.id]=Object.assign({}, b, { id:SIDE.id, n:'Side shutter (shallow, opens from the side)', v3side:{ loop:'W2', layout:'SS', of:b.id }, wFt:ft(560), depthFt:ft(300),
      sizes:Object.assign({}, S, { w:{ min:SIDE.w[0], max:SIDE.w[1], step:5, built:S.w ? S.w.built : 560 }, d:{ min:SIDE.d[0], max:SIDE.d[1], step:5, built:300 } }),
      hl:Object.assign({}, b.hl, { glb:null, glb_url:null, v3:{ loop:'W2', layout:'SS' } }) });
  })();
  const WN={ T:'top', B:'bottom', L:'left', R:'right' };
  const endName=(side, e)=>H(side) ? (e==='a' ? 'left' : 'right') : (e==='a' ? 'top' : 'bottom');
  // a run's ends at the floor: its wardrobe boxes and floor fillers, not a loft's side panel overhead
  function floorEnds(R){ const fl=R.parts.filter(x=>!isSideG(x) && (defOf(x).mountFt||0)<3).map(x=>{ const c=alongOf(x, R.room, R.side), h=half(x); return [c-h, c+h]; });
    return fl.length ? [Math.min(...fl.map(v=>v[0])), Math.max(...fl.map(v=>v[1]))] : [R.a, R.b]; }
  // the side shutters standing at a run's ends
  function sidesOf(R){
    const fe=floorEnds(R), ends=['a', 'b'].map(e=>{ const t=e==='a' ? fe[0] : fe[1]; return H(R.side) ? { x:R.room.x()+t } : { y:R.room.y()+t }; });
    return layer.find('.modular').filter(x=>isSideG(x)).filter(x=>{ const c=x.getClientRect({ relativeTo:layer, skipStroke:true, skipShadow:true });
      return ends.some(q=>q.x!=null ? (Math.abs(c.x-q.x)<px(15) || Math.abs(c.x+c.width-q.x)<px(15)) : (Math.abs(c.y-q.y)<px(15) || Math.abs(c.y+c.height-q.y)<px(15)))
        && roomOf(x) && (SCSpace ? SCSpace.of(R.room).includes(roomOf(x)) : roomOf(x)===R.room); });
  }
  // the open floor ends of the run g stands in ('a' and/or 'b')
  function openFloorEnds(g){ const R=run(g); if(!R) return [];
    const { room, side }=R, WH=typeof WALL_HALF==='number' ? WALL_HALF : 3, k=WH+R.depth/2, rooms=layer.find('.room');
    const ptAt=t=>side==='T' ? { x:room.x()+t, y:room.y()+k } : side==='B' ? { x:room.x()+t, y:room.y()+room.height()-k } : side==='L' ? { x:room.x()+k, y:room.y()+t } : { x:room.x()+room.width()-k, y:room.y()+t };
    const within=(p, r)=>p.x>r.x && p.x<r.x+r.width && p.y>r.y && p.y<r.y+r.height;
    return ['a', 'b'].filter(e=>{ const p=ptAt(e==='a' ? R.a-px(60) : R.b+px(60));
      if(!rooms.some(r=>p.x>r.x()+WH && p.x<r.x()+r.width()-WH && p.y>r.y()+WH && p.y<r.y()+r.height()-WH)) return false;   // a wall closes it (its own thickness is no floor)
      return !layer.find('.modular').some(x=>!R.parts.includes(x) && (defOf(x).mountFt||0)<5 && within(p, x.getClientRect({ relativeTo:layer, skipStroke:true, skipShadow:true }))); }); }
  // put n (a side shutter) at end e of the run g stands in
  function placeSide(n, g, e){
    // the floor filler at that end goes: the side shutter closes it
    let R=run(g); if(!R) return { ok:false, why:'no wardrobe run there' };
    R.parts.filter(x=>isFillG(x) && (defOf(x).mountFt||0)<1).forEach(x=>{ const c=alongOf(x, R.room, R.side), h=half(x); if(Math.abs((e==='a' ? c-h : c+h)-(e==='a' ? R.a : R.b))<px(3)) x.destroy(); });
    R=run(g); if(!R) return { ok:false, why:'no wardrobe run there' };
    const { room, side }=R, rx=room.x(), ry=room.y(), rw=room.width(), rh=room.height(), WH=typeof WALL_HALF==='number' ? WALL_HALF : 3;
    // the end at the floor: the wardrobe boxes and floor fillers, not a loft's side panel overhead
    const [fa, fb]=floorEnds(R);
    const m=R.parts.find(isMain) || g, end=e==='a' ? fa : fb, W=Math.min(SIDE.w[1], Math.max(SIDE.w[0], Math.round((m.getAttr('dft')||defOf(m).depthFt||2)*304.8/5)*5));   // flush with the wardrobe's front (not the loft's)
    // the floor it needs beyond the end: inside the room (or the next part of it, past an open join: it hangs on the
    // wardrobe's side, it needs no wall behind), clear of every unit and piece standing on the floor and of a door's swing;
    // 300 deep, less in 10 mm steps down to 150
    const parts=window.SCSpace ? SCSpace.of(room) : [room], SR=window.SpaceRules||{}, inSwing=SR.inSwing || SR._inSwing;
    const rectFor=d=>{ const lo=e==='a' ? end-px(d) : end, hi=lo+px(d), a0=WH, a1=WH+px(W);
      return side==='T' ? { x:rx+lo, y:ry+a0, w:hi-lo, h:a1-a0 } : side==='B' ? { x:rx+lo, y:ry+rh-a1, w:hi-lo, h:a1-a0 } : side==='L' ? { x:rx+a0, y:ry+lo, w:a1-a0, h:hi-lo } : { x:rx+rw-a1, y:ry+lo, w:a1-a0, h:hi-lo }; };
    const inside=q=>parts.some(P=>q.x>=P.x()+WH-1 && q.y>=P.y()+WH-1 && q.x<=P.x()+P.width()-WH+1 && q.y<=P.y()+P.height()-WH+1);
    const over=(p, q)=>p.x<q.x+q.w-1 && p.x+p.w>q.x+1 && p.y<q.y+q.h-1 && p.y+p.h>q.y+1;
    const floorThings=[...layer.find('.modular'), ...layer.find('.sku')].filter(x=>x!==n && !R.parts.includes(x) && x.getLayer() && (x.hasName('sku') ? !x.getAttr('prop') : (defOf(x).mountFt||0)<5))
      .map(x=>{ const c=x.getClientRect({ relativeTo:layer, skipStroke:true, skipShadow:true }); return { x:c.x, y:c.y, w:c.width, h:c.height, n:x }; });
    let D=0, why='';
    for(let d=SIDE.d[1]; d>=SIDE.d[0]; d-=10){ const q=rectFor(d), pts=[{ x:q.x, y:q.y }, { x:q.x+q.w, y:q.y }, { x:q.x, y:q.y+q.h }, { x:q.x+q.w, y:q.y+q.h }];
      if(!pts.every(inside)){ why='a wall'; continue; }
      const hit=floorThings.find(t=>over(t, q)); if(hit){ why=`the ${hit.n.getAttr('skuName') || defOf(hit.n).n || 'unit'}`; continue; }
      if(inSwing && parts.some(P=>(P.openings||[]).some(o=>o.getAttr('openType')==='door' && !o.getAttr('slide') && inSwing(q, P, o)))){ why="a door's swing"; continue; }
      D=d; break; }
    if(!D) return { ok:false, why:`it needs ${SIDE.d[0]} mm of clear floor beyond the ${endName(side, e)} end, and ${why || 'a wall'} stands within that` };
    n.setAttrs({ wft:W/304.8, dft:D/304.8, hft:m.getAttr('hft')||defOf(m).heightFt, finish:m.getAttr('finish'), grade:m.getAttr('grade') });
    const along=e==='a' ? end-px(D)/2 : end+px(D)/2, across=WH+px(W)/2;
    n.rotation(H(side) ? (e==='b' ? 270 : 90) : (e==='b' ? 0 : 180));
    n.position(side==='T' ? { x:rx+along, y:ry+across } : side==='B' ? { x:rx+along, y:ry+rh-across } : side==='L' ? { x:rx+across, y:ry+along } : { x:rx+rw-across, y:ry+along });
    if(typeof redrawModule==='function') redrawModule(n);
    // its back on the wardrobe's back line, so its face is flush with the wardrobe's
    { const bx=x=>x.getClientRect({ relativeTo:layer, skipStroke:true, skipShadow:true }), q=bx(n), w=bx(m);
      const d=side==='T' ? w.y-q.y : side==='B' ? (w.y+w.height)-(q.y+q.height) : side==='L' ? w.x-q.x : (w.x+w.width)-(q.x+q.width);
      if(H(side)) n.y(n.y()+d); else n.x(n.x()+d); }
    if(typeof repriceModule==='function') repriceModule(n);
    return { ok:true, W, D, end:endName(side, e), wall:WN[side] };
  }
  // a side shutter added at the open end `want` ('a', 'b', a plan word, or 'auto') of the run g stands in
  function sideShutter(g, want){
    if(!MODULES[SIDE.id]) return { ok:false, why:'the side shutter is not in this catalogue' };
    if(window.SCHomes && SCHomes.locked && SCHomes.locked()) return { ok:false, why:'the quotation is locked' };
    const R=run(g); if(!R) return { ok:false, why:'select a wardrobe first' };
    const open=openFloorEnds(g), w=String(want||'auto').toLowerCase(), byWord=['a', 'b'].find(e=>endName(R.side, e)===w);
    const e=w==='a' || w==='b' ? w : byWord || (w==='auto' ? open[0] : null);
    if(!e) return { ok:false, why:`say which end: ${open.map(x=>endName(R.side, x)).join(' or ') || 'neither end is open'}` };
    if(!open.includes(e)) return { ok:false, why:`the ${endName(R.side, e)} end stands against a wall or a unit` };
    const before=new Set(layer.find('.modular')); addModule(SIDE.id); const n=layer.find('.modular').find(x=>!before.has(x));
    if(!n) return { ok:false, why:'it could not be added' };
    const r=placeSide(n, g, e); if(!r.ok){ n.destroy(); if(typeof selectNode==='function') selectNode(g); if(typeof updateSummary==='function') updateSummary(); layer.batchDraw(); return r; }
    done(); if(typeof selectNode==='function') selectNode(n);
    return { ok:true, n, text:`A side shutter at the ${r.end} end of the wardrobe on the ${r.wall} wall: ${r.W} mm wide, ${r.D} mm deep, opening from the side (V3's W2 side shutter; drawn and priced as a one-shutter wardrobe for now, a ballpark). Ctrl+Z undoes it.` };
  }
  // Plan the wardrobes: every wardrobe run in the room (and its other parts), as it was dragged, laid again on the wall its back
  // is nearest, over the stretch it covers (an end within 150 mm of a wall, door or the next run taken to it), all in the look
  // of the selected one, then its open ends closed; the longest first, so a shorter run meeting it in a corner stops at it
  function planRuns(g){
    const room0=roomOf(g) || roomAtPt(g.position()); if(!room0) return { ok:false, why:'the wardrobe is in no room' };
    const rooms=window.SCSpace ? SCSpace.of(room0) : [room0], looks=looksOf(run(g) ? run(g).parts : [g], g);
    // a dragged piece pushed past a wall (outside every room) still belongs to the room it was dragged in, within 600 mm of it
    const nearRooms=x=>{ const c=x.position(), m=px(600); return rooms.some(r=>c.x>r.x()-m && c.x<r.x()+r.width()+m && c.y>r.y()-m && c.y<r.y()+r.height()+m); };
    let all=layer.find('.modular').filter(x=>x.getAttr('modType') && isWr(x) && (rooms.includes(roomOf(x)) || rooms.includes(roomAtPt(x.position())) || (x.getAttr('wrFree') && !roomOf(x) && nearRooms(x))));
    // the fillers and side panels go and are made again (laid at the walls, the open ends closed): standing across a run, they
    // would read as runs of their own
    const shut=x=>isFillG(x) || isLsp(x) || /loftTopFiller|side ?panel/i.test(roleOf(x));
    all.filter(shut).forEach(x=>x.destroy()); all=all.filter(x=>x.getLayer());
    const sides=all.filter(isSideG).map(n=>({ n, c:n.getClientRect({ relativeTo:layer }) })); all=all.filter(x=>!isSideG(x));
    const runs=[], seen=new Set();
    all.forEach(x=>{ if(seen.has(x)) return; const R=run(x), parts=(R ? R.parts : [x]).filter(p=>all.includes(p)); parts.forEach(p=>seen.add(p)); runs.push(parts); });
    const bb=ps=>{ const b=ps.map(x=>x.getClientRect({ relativeTo:layer, skipStroke:true, skipShadow:true })); const x0=Math.min(...b.map(r=>r.x)), y0=Math.min(...b.map(r=>r.y));
      return { x:x0, y:y0, w:Math.max(...b.map(r=>r.x+r.width))-x0, h:Math.max(...b.map(r=>r.y+r.height))-y0 }; };
    const len=ps=>{ const b=bb(ps); return H(modSide(ps[0])) ? b.w : b.h; };
    runs.sort((a, b)=>len(b)-len(a));
    const said=[], left=runs.map(r=>r.slice());
    runs.forEach((ps, i)=>{
      // the wall its back is on, in the part of the room whose wall that is (a run slid past the dashed line where two parts
      // meet keeps its wall, PD 14 Dec 2026)
      const b=bb(ps), side=modSide(ps[0]), horiz=H(side);
      const back=side==='T' ? b.y : side==='B' ? b.y+b.h : side==='L' ? b.x : b.x+b.w;
      const lineOf=r=>side==='T' ? r.y() : side==='B' ? r.y()+r.height() : side==='L' ? r.x() : r.x()+r.width();
      const spans=r=>horiz ? Math.min(b.x+b.w, r.x()+r.width())-Math.max(b.x, r.x()) : Math.min(b.y+b.h, r.y()+r.height())-Math.max(b.y, r.y());
      const room=rooms.filter(r=>spans(r)>0).sort((p, q)=>Math.abs(back-lineOf(p))-Math.abs(back-lineOf(q)))[0] || roomOf(ps[0]) || room0;
      const rx=room.x(), ry=room.y(), rw=room.width(), rh=room.height();
      let lo=horiz ? b.x-rx : b.y-ry, hi=lo+(horiz ? b.w : b.h);
      const skip=ps.concat(...left.slice(i+1)), stretches=free(room, side, skip);
      const st=stretches.map(([p, q])=>({ p, q, o:Math.min(q, hi)-Math.max(p, lo) })).sort((x, y)=>y.o-x.o)[0];
      if(!st || st.o<=0){ said.push(`${roomName(room)}: one run left as it is, no clear wall behind it`); return; }
      const lo0=lo, hi0=hi; lo=Math.max(lo, st.p); hi=Math.min(hi, st.q);
      if(lo-st.p<px(150)) lo=st.p; if(st.q-hi<px(150)) hi=st.q;
      // PD, 14 Dec 2026: "I am also unable to move the selected wardrobe towards the other one ... If I place the carcase
      // straight or in an L, it doesn't matter, right? I should be able to place it." A run dragged past the end of its part of
      // the room, onto the floor of the part beyond (an L with the run there), keeps what it was dropped at, as far as the
      // floor is clear and a wall or a unit is behind its back (within 120 mm).
      const Lw=horiz ? rw : rh, WH=typeof WALL_HALF==='number' ? WALL_HALF : 3, dep=horiz ? b.h : b.w;
      const ptAt=(t, k)=>side==='T' ? { x:rx+t, y:ry+WH+k } : side==='B' ? { x:rx+t, y:ry+rh-WH-k } : side==='L' ? { x:rx+WH+k, y:ry+t } : { x:rx+rw-WH-k, y:ry+t };
      const inPart=q=>rooms.some(r=>q.x>r.x()+WH && q.x<r.x()+r.width()-WH && q.y>r.y()+WH && q.y<r.y()+r.height()-WH);
      const inUnit=q=>layer.find('.modular').some(x=>!ps.includes(x) && (defOf(x).mountFt||0)<5 && (()=>{ const c=x.getClientRect({ relativeTo:layer, skipStroke:true, skipShadow:true }); return q.x>c.x && q.x<c.x+c.width && q.y>c.y && q.y<c.y+c.height; })());
      const onFloor=q=>rooms.some(r=>q.x>r.x() && q.x<r.x()+r.width() && q.y>r.y() && q.y<r.y()+r.height());   // the join between parts is floor
      const ok=t=>{ const f=ptAt(t, dep/2); if(!onFloor(f) || inUnit(f)) return false;
        return [px(30), px(110)].some(k=>{ const q=ptAt(t, -k); return !inPart(q) || inUnit(q); }); };
      const reach=(from, to)=>{ const st=px(50)*Math.sign(to-from); let t=from; while(Math.abs(to-t)>px(1)){ const n=Math.abs(to-t)<px(50) ? to : t+st; if(!ok((t+n)/2)) break; t=n; } return t; };
      if(hi0>Lw && hi>=Lw-px(150)) hi=Math.max(hi, reach(hi, hi0));   // only where it was dropped past its part's end
      if(lo0<0 && lo<=px(150)) lo=Math.min(lo, reach(lo, lo0));
      if(hi-lo<px(300)){ said.push(`${roomName(room)}: one run left as it is, no clear wall behind it`); return; }
      const made=lay(room, side, lo, hi, looks, ps);
      if(!made.length){ said.push(`${roomName(room)}: no wardrobe fits ${mm(hi-lo)} mm there`); return; }
      made.forEach(x=>x.setAttr('wrFree', false));
      said.push(`${roomName(room)}, ${({ T:'top', B:'bottom', L:'left', R:'right' })[side]} wall: ${words(made)}`); });
    layer.find('.modular').forEach(x=>{ if(x.getAttr('wrFree') && rooms.includes(roomOf(x))) x.setAttr('wrFree', false); });
    // each side shutter back at the end of the run nearest it, or taken out (said) where there is no room for it now
    sides.forEach(({ n, c })=>{ const p={ x:c.x+c.width/2, y:c.y+c.height/2 }; let best=null;
      layer.find('.modular').filter(x=>isMain(x) && rooms.includes(roomOf(x))).forEach(m=>{ const R=run(m); if(!R) return;
        ['a', 'b'].forEach(e=>{ const t=e==='a' ? R.a : R.b, q=H(R.side) ? { x:R.room.x()+t, y:p.y } : { x:p.x, y:R.room.y()+t }, d=Math.hypot(q.x-p.x, q.y-p.y);
          if(!best || d<best.d) best={ d, m, e }; }); });
      const r=best && best.d<px(900) ? placeSide(n, best.m, best.e) : { ok:false, why:'no run near it' };
      if(!r.ok){ said.push(`the side shutter taken out: ${r.why}`); n.destroy(); } else n.setAttr('wrFree', false); });
    done();
    const n=layer.find('.modular').find(x=>isMain(x) && rooms.includes(roomOf(x))); if(n && typeof selectNode==='function') setTimeout(()=>selectNode(n), 0);
    return { ok:true, text:`Planned: ${said.join('; ')}. Lofts and fillers made, the ends closed. Ctrl+Z undoes it.` };
  }
  // the wardrobe's panel: Plan the wardrobes
  { const _rp=window.renderProps;
    if(typeof _rp==='function') window.renderProps=function(){ const r=_rp.apply(this, arguments);
      try{ const n=typeof selected!=='undefined' ? selected : null, el=document.getElementById('prop');
        if(n && n.getAttr && n.getAttr('modType') && isWr(n) && el && !el.querySelector('[data-wrplan]')){
          const loose=layer.find('.modular').some(x=>x.getAttr('wrFree'));
          const row=document.createElement('div'); row.style.cssText='display:flex;gap:6px;margin:10px 0 4px;flex-wrap:wrap'; row.setAttribute('data-wrplan', '1');
          row.innerHTML=`<span style="font-size:12px;color:#646363;width:100%">${loose ? 'Dragged into place? Plan them: each run made to its wall, evenly, with lofts and fillers' : 'Drag the wardrobes freely, then plan them'}</span><button class="btn${loose ? ' primary' : ''}" title="Lay every wardrobe run in this room again where it stands, made to its wall in one look, its ends closed">Plan the wardrobes</button>`;
          row.querySelector('button').onclick=()=>{ if(window.SCHomes && SCHomes.locked && SCHomes.locked()) return toast('The quotation is locked.');
            const res=planRuns(n); toast(res.ok ? res.text : `Can't plan the wardrobes: ${res.why}.`, 8000); };
          // a side shutter, only when asked: one button per open end of this run
          if(!isSideG(n) && MODULES[SIDE.id]){ const R=run(n); if(R) openFloorEnds(n).forEach(e=>{ const bt=document.createElement('button'); bt.className='btn';
            bt.textContent=`Side shutter, ${endName(R.side, e)} end`; bt.title='A shallow unit at this open end, opening from the side (hanging, an ironing board): 400 to 600 wide, 150 to 300 deep';
            bt.onclick=()=>{ const res=sideShutter(n, e); toast(res.ok ? res.text : `No side shutter there: ${res.why}.`, 8000); }; row.appendChild(bt); }); }
          const del=el.querySelector('.btn.danger'); if(del) el.insertBefore(row, del); else el.appendChild(row); } }catch(e){ console.warn('[plan wardrobes]', e); }
      return r; }; }
  // what a wardrobe leaves behind when it goes (PD, 15 Dec 2026: the master's hinged wardrobes were taken out by the chat and
  // their filler and loft side panel stood on alone, painted blue): near where units were taken out (boxes, in layer px), a
  // loft with no wardrobe under it, then a filler or side panel touching neither a wardrobe nor a loft, goes too. Returns
  // the names of what went.
  function sweep(boxes){
    const pad=px(150), near=b=>boxes.some(o=>b.x<o.x+o.width+pad && b.x+b.width>o.x-pad && b.y<o.y+o.height+pad && b.y+b.height>o.y-pad);
    const box=g=>g.getClientRect({ relativeTo:layer, skipStroke:true, skipShadow:true });
    const over=(p, q)=>Math.max(0, Math.min(p.x+p.width, q.x+q.width)-Math.max(p.x, q.x))*Math.max(0, Math.min(p.y+p.height, q.y+q.height)-Math.max(p.y, q.y));
    const touch=(p, q, t)=>p.x<q.x+q.width+t && p.x+p.width>q.x-t && p.y<q.y+q.height+t && p.y+p.height>q.y-t;
    const live=()=>layer.find('.modular').filter(g=>g.getLayer() && g.getAttr('modType'));
    const isLoft=g=>/loft/i.test(roleOf(g)) && !/side panel|filler/i.test(roleOf(g)) && !/^hl_lsp_/.test(g.getAttr('modType'));
    const isBit=g=>/filler|side panel/i.test(roleOf(g)) || /^hl_lsp_/.test(g.getAttr('modType'));
    const gone=[], drop=g=>{ gone.push(defOf(g).n || g.getAttr('modType')); g.destroy(); };
    const mains=()=>live().filter(g=>isMain(g) && !isLoft(g)).map(box);
    live().filter(g=>isWr(g) && isLoft(g)).forEach(g=>{ const b=box(g); if(!near(b)) return; const a=b.width*b.height||1; if(!mains().some(m=>over(b, m)/a>0.3)) drop(g); });
    const keep=()=>live().filter(g=>(isMain(g) || isLoft(g)) && !isBit(g)).map(box);
    live().filter(g=>isWr(g) && isBit(g)).forEach(g=>{ const b=box(g); if(!near(b)) return; if(!keep().some(m=>touch(b, m, px(20)))) drop(g); });
    return gone;
  }
  window.SCWardrobeExtend={ run, free, backed, closeEnds, openEnds, closeSide, extend, turn, turnInto, show, clear, plan, pull, planRuns, sideShutter, sweep };
  window.SCPull=window.SCWardrobeExtend;
})();
