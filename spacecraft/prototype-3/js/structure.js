/* ===================== SpaceCraft Canvas: columns, beams and walls that step out =====================
   PD, 14 Dec 2026: "let's work on how to add beams and columns and change the wall undulation figures so that the
   figures can auto-adjust". His calls the same day: the units re-fit at once; every piece is a shallow solid on a wall
   (the room stays a rectangle); pieces come in by hand first, then from the site measurements.
   - One shape for all three: a box on a room's wall (side T, B, L or R), from `off` mm along the wall, `len` mm long,
     coming `depth` mm into the room. A column and a wall that steps out (a jog) stand floor to ceiling; a beam hangs
     `drop` mm down from the ceiling. A beam across the room is one whose depth is the room's.
   - Every rule finds the free wall through `openingSpans` (js/editor.js), so a column or a jog is added there: the
     kitchen, the wardrobes, the sofa and the TV wall then stay clear of it. A piece in a corner cuts the wall beside it too.
   - Re-fit (`refit`), after every change of a figure: a unit standing in a column or a jog slides along its wall to the
     nearest free place; where none is wide enough, a unit made to measure is made narrower to fit; else it is taken out
     and said. A unit under a beam whose top is above the beam's underside is made lower where it is made to measure,
     else said. Nothing else is touched.
   - Drawn in 2D (solid for columns and jogs, dashed for a beam, as plans draw them) and in 3D (js/view3d.js), saved with
     the plan (js/homes.js) and undone with Ctrl+Z.
   SCStructure.list(room)  .set(room, list)  .spans(room, side)  .draw(room)  .refit(room)  .build3D(...)  .props(room) */
(function(){
  const CEIL_MM=2743, HUNG_MIN=850+600;                                                 // a wall unit's lowest: the counter and 600 clear                                                                    // the 9 ft walls (js/view3d.js WALL_H)
  const px=mm=>mm/304.8*FT, mmOf=p=>p/FT*304.8, R0=Math.round;
  const H=s=>s==='T' || s==='B';
  const KIND={ column:{ name:'Column', len:300, depth:300 }, jog:{ name:'Wall that steps out', len:1200, depth:100 }, beam:{ name:'Beam', len:0, depth:230, drop:300 } };   // 300 down (PD, 15 Dec 2026)
  const full=p=>p.kind!=='beam';
  const list=room=>(room && room.getAttr && room.getAttr('structure')) || [];
  const sideLen=(room, s)=>H(s) ? room.width() : room.height();
  const id=()=>'st-'+Math.random().toString(36).slice(2, 8);

  // a piece's footprint on the plan, in canvas px
  function rect(room, p){
    // inset: how far from its wall the piece starts (a beam passing through a room, js/beam_runs.js)
    const x=room.x(), y=room.y(), w=room.width(), h=room.height(), o=px(p.off), l=px(p.len), i=px(p.inset||0), d=Math.min(px(p.depth), (H(p.side) ? h : w)-i);
    return p.side==='T' ? { x:x+o, y:y+i, w:l, h:d } : p.side==='B' ? { x:x+o, y:y+h-d-i, w:l, h:d } : p.side==='L' ? { x:x+i, y:y+o, w:d, h:l } : { x:x+w-d-i, y:y+o, w:d, h:l };
  }
  // keep a piece inside its wall and room
  function clamp(room, p){
    const L=mmOf(sideLen(room, p.side)), D=mmOf(H(p.side) ? room.height() : room.width());
    p.len=Math.max(50, Math.min(R0(+p.len||0), R0(L))); p.off=Math.max(0, Math.min(R0(+p.off||0), R0(L-p.len)));
    p.inset=Math.max(0, Math.min(R0(+p.inset||0), R0(D-20))); if(!p.inset) delete p.inset;
    p.depth=Math.max(20, Math.min(R0(+p.depth||0), R0(D-(p.inset||0)))); if(p.kind==='beam') p.drop=Math.max(50, Math.min(R0(+p.drop||0), 1200)); return p;
  }
  // the stretches of a wall (local px, from the side's start corner) a column or a jog stands on: its own, and a piece in
  // a corner of the wall beside it, by how far that comes out
  function spans(room, side){
    const out=[], e=px(60);
    list(room).filter(full).forEach(p=>{ const r=rect(room, p);
      const a=H(side) ? r.x-room.x() : r.y-room.y(), b=a+(H(side) ? r.w : r.h);
      const band=side==='T' ? r.y<=room.y()+e : side==='B' ? r.y+r.h>=room.y()+room.height()-e : side==='L' ? r.x<=room.x()+e : r.x+r.w>=room.x()+room.width()-e;
      if(p.side===side || band) out.push([a, b]); });
    return out;
  }

  /* ---------------- drawn on the plan, and changed there by hand ---------------- */
  // PD, 14 Dec 2026: "placing the columns, beams, and the undulations manually on the canvas itself, in 2D and 3D ... It
  // should be part of the edit function: edit the floor plan." Each piece is drawn on the layer over its room and can be
  // picked: dragged along its wall, its two ends dragged to its length, its face dragged to its depth (a beam's too); a
  // beam's drop is a figure on its card. Every change goes through set(), so the units re-fit as before.
  let sel=null;                                                                          // { room, id }: the piece picked
  const editable=()=>!(window.SCLock && SCLock.locked()) && (typeof tool==='undefined' || tool==='select');
  const snapMm=v=>Math.round(v/10)*10;
  function draw(room){
    if(!room || !room.getLayer || !room.getLayer()) return;
    if(room.structGroup) room.structGroup.destroy(); room.structGroup=null;
    const L=list(room); if(!L.length) return;
    const g=new Konva.Group({ name:'structure' }); room.structGroup=g; layer.add(g);
    L.forEach(p=>{ const r=rect(room, p), on=sel && sel.room===room && sel.id===p.id;
      const pg=new Konva.Group({ x:r.x, y:r.y, draggable:editable() }); g.add(pg);
      const est=p.from==='estimate' || p.from==='example';   // an example of a wall's waviness drawn the same way   // estimated from the shell (js/structure_guess.js): lighter and dashed until a person sets it
      if(full(p)){ pg.add(new Konva.Rect({ width:r.w, height:r.h, fill:est ? '#b9bfc8' : '#7d848f', stroke:on ? '#E71C24' : est ? '#646363' : '#2f3542', strokeWidth:on ? 2 : 1.2, dash:est && !on ? [4, 3] : null }));
        const n=Math.max(1, Math.floor((r.w+r.h)/8)); for(let i=1; i<n; i++){ const t=i/n; pg.add(new Konva.Line({ points:[r.w*t, 0, 0, r.h*t], stroke:'#6b7280', strokeWidth:0.6, listening:false })); } }
      // a beam's middle lets clicks through to the room and its units: only its outline is picked
      else pg.add(new Konva.Rect({ width:r.w, height:r.h, stroke:on ? '#E71C24' : '#4b5160', strokeWidth:on ? 2 : 1.2, dash:[6, 4], fillEnabled:false, hitStrokeWidth:10 }));
      const tag=p.kind==='beam' ? `Beam ${p.depth}×${p.drop}` : p.kind==='column' ? `C ${p.len}×${p.depth}` : `Step ${p.depth}`;
      pg.add(new Konva.Text({ x:2, y:2, text:(on ? tag : p.kind==='beam' ? `B ${p.drop}` : p.kind==='column' ? 'C' : '')+(est && (on || p.kind==='beam') ? ' est.' : ''), fontSize:9, fill:on ? '#E71C24' : '#1f2937', listening:false }));
      // the press only keeps the click off the room beneath; picking (which redraws the piece) waits for the click, so a drag
      // that starts on the press is never cut off
      const pick=e=>{ if(!editable()) return; e.cancelBubble=true; sel={ room, id:p.id }; if(typeof selectNode==='function') selectNode(room); draw(room); if(typeof rerender==='function') rerender(); };
      pg.on('mousedown touchstart', e=>{ if(editable()) e.cancelBubble=true; }); pg.on('click tap', pick);
      pg.on('dragstart', ()=>{ sel={ room, id:p.id }; });
      pg.on('mouseenter', ()=>{ if(editable()) stage.container().style.cursor='move'; }); pg.on('mouseleave', ()=>{ stage.container().style.cursor='default'; });
      // along its wall only, inside it
      const Lw=sideLen(room, p.side);
      pg.dragBoundFunc(pos=>{ const t=layer.getAbsoluteTransform(), a=t.copy().invert().point(pos), q={ x:r.x, y:r.y };
        if(H(p.side)) q.x=Math.max(room.x(), Math.min(room.x()+Lw-r.w, a.x)); else q.y=Math.max(room.y(), Math.min(room.y()+Lw-r.h, a.y));
        return t.point(q); });
      pg.on('dragend', ()=>{ const off=H(p.side) ? pg.x()-room.x() : pg.y()-room.y();
        if(p.run && window.SCBeamRun){ SCBeamRun.shift(p.run.id, snapMm(mmOf(off))-p.off); rerender(); return; }   // a beam across rooms moves whole
        set(room, list(room).map(x=>x.id===p.id ? Object.assign({}, x, { off:snapMm(mmOf(off)), from:'hand' }) : x)); rerender(); });
      if(on && editable()){ if(p.run && window.SCBeamRun) SCBeamRun.handles(room, p, g); else handles(room, p, r, g); }
    });
    g.moveToTop(); layer.batchDraw();
  }
  // the picked piece's handles: its two ends along the wall, and its face into the room
  function handles(room, p, r, g){
    const k=7/(stage.scaleX()||1), mk=(x, y, cur, move, done)=>{ const h=new Konva.Rect({ x:x-k/2, y:y-k/2, width:k, height:k, fill:'#fff', stroke:'#E71C24', strokeWidth:1.5/(stage.scaleX()||1), draggable:true });
      h.on('mouseenter', ()=>{ stage.container().style.cursor=cur; }); h.on('mouseleave', ()=>{ stage.container().style.cursor='default'; });
      h.on('mousedown touchstart', e=>{ e.cancelBubble=true; });
      h.on('dragmove', ()=>{ const c=move(h.x()+k/2, h.y()+k/2); h.position({ x:c.x-k/2, y:c.y-k/2 }); }); h.on('dragend', ()=>{ done(h.x()+k/2, h.y()+k/2); rerender(); }); g.add(h); };
    const X0=room.x(), Y0=room.y(), W=room.width(), Hh=room.height(), clampV=(v, a, b)=>Math.max(a, Math.min(b, v)), upd=o=>set(room, list(room).map(x=>x.id===p.id ? Object.assign({}, x, o, { from:'hand' }) : x));
    if(H(p.side)){
      const yM=r.y+r.h/2, a=r.x, b=r.x+r.w;
      mk(a, yM, 'ew-resize', (x)=>({ x:clampV(x, X0, b-px(50)), y:yM }), x=>{ const na=clampV(x, X0, b-px(50)); upd({ off:snapMm(mmOf(na-X0)), len:snapMm(mmOf(b-na)) }); });
      mk(b, yM, 'ew-resize', (x)=>({ x:clampV(x, a+px(50), X0+W), y:yM }), x=>{ upd({ len:snapMm(mmOf(clampV(x, a+px(50), X0+W)-a)) }); });
      const face=p.side==='T' ? r.y+r.h : r.y, wall=p.side==='T' ? Y0 : Y0+Hh;
      mk(r.x+r.w/2, face, 'ns-resize', (x, y)=>({ x:r.x+r.w/2, y:p.side==='T' ? clampV(y, Y0+px(20), Y0+Hh) : clampV(y, Y0, Y0+Hh-px(20)) }), (x, y)=>{ upd({ depth:snapMm(mmOf(Math.abs(clampV(y, Y0, Y0+Hh)-wall))) }); });
    } else {
      const xM=r.x+r.w/2, a=r.y, b=r.y+r.h;
      mk(xM, a, 'ns-resize', (x, y)=>({ x:xM, y:clampV(y, Y0, b-px(50)) }), (x, y)=>{ const na=clampV(y, Y0, b-px(50)); upd({ off:snapMm(mmOf(na-Y0)), len:snapMm(mmOf(b-na)) }); });
      mk(xM, b, 'ns-resize', (x, y)=>({ x:xM, y:clampV(y, a+px(50), Y0+Hh) }), (x, y)=>{ upd({ len:snapMm(mmOf(clampV(y, a+px(50), Y0+Hh)-a)) }); });
      const face=p.side==='L' ? r.x+r.w : r.x, wall=p.side==='L' ? X0 : X0+W;
      mk(face, r.y+r.h/2, 'ew-resize', (x)=>({ x:p.side==='L' ? clampV(x, X0+px(20), X0+W) : clampV(x, X0, X0+W-px(20)), y:r.y+r.h/2 }), (x)=>{ upd({ depth:snapMm(mmOf(Math.abs(clampV(x, X0, X0+W)-wall))) }); });
    }
  }
  const drawAll=()=>layer.find('.room').forEach(draw);

  /* ---------------- the units re-fit ---------------- */
  const D=g=>(typeof MODULES!=='undefined' && MODULES[g.getAttr('modType')]) || {};
  const box=g=>g.getClientRect({ relativeTo:layer });
  const vert=g=>{ const d=D(g), m=(g.getAttr('mountFt')!=null ? +g.getAttr('mountFt') : (d.mountFt||d.baseFt||0))*304.8; return [m, m+(+g.getAttr('hft')||d.heightFt||0)*304.8]; };
  const over=(a, b)=>a.x<b.x+b.w-0.5 && a.x+a.w>b.x+0.5 && a.y<b.y+b.h-0.5 && a.y+a.h>b.y+0.5;
  const inRoom=(room, b)=>{ const cx=b.x+b.width/2, cy=b.y+b.height/2; return cx>=room.x() && cx<=room.x()+room.width() && cy>=room.y() && cy<=room.y()+room.height(); };
  // the wall a unit stands against, if any
  // (in a corner it is against two: its wall is the one its back faces, where its depth runs out from the wall)
  function wallOf(room, b, g){
    const t=WALL_HALF+0.35*FT, d={ T:b.y-room.y(), B:room.y()+room.height()-(b.y+b.height), L:b.x-room.x(), R:room.x()+room.width()-(b.x+b.width) };
    const near=Object.keys(d).filter(s=>d[s]<=t); if(near.length<2) return near[0] || null;
    const back=g && { 0:'T', 90:'R', 180:'B', 270:'L' }[(((Math.round(g.rotation()||0))%360)+360)%360]; if(back && near.includes(back)) return back;   // a unit's back is on its wall: 0 the top, 90 the right
    const dep=g ? (+g.getAttr('dft')||D(g).depthFt||0)*FT : 0;
    return near.sort((p, q)=>Math.abs((H(p) ? b.height : b.width)-dep)-Math.abs((H(q) ? b.height : b.width)-dep) || d[p]-d[q])[0];
  }
  const minus=(a, b, cuts)=>cuts.reduce((segs, [c, d])=>segs.flatMap(([p, q])=>d<=p || c>=q ? [[p, q]] : [[p, Math.min(q, c)], [Math.max(p, d), q]].filter(([u, v])=>v-u>1)), [[a, b]]);
  const name=g=>(D(g).n || g.getAttr('modType') || 'a unit').replace(/\s+/g, ' ');

  function refit(room){
    const notes=[]; if(typeof MODULES==='undefined') return notes;
    const P=list(room), all=layer.find('.modular').filter(g=>inRoom(room, box(g)));
    // a hob or a sink rides on its unit and moves with it; a counter is cut around a column, never moved
    const rider=g=>['hob', 'sink'].includes(D(g).d2), slab=g=>D(g).d2==='hlslab', units=all.filter(g=>!rider(g) && !slab(g));
    const rode=new Set(), ridersOn=g=>{ if(vert(g)[1]>1000) return []; const b=box(g); return all.filter(o=>rider(o) && !rode.has(o) && over({ x:b.x, y:b.y, w:b.width, h:b.height }, (c=>({ x:c.x, y:c.y, w:c.width, h:c.height }))(box(o)))); };
    const solids=P.filter(full).map(p=>rect(room, p)), beams=P.filter(p=>!full(p));
    // columns and jogs
    units.forEach(g=>{
      let b=box(g); if(!solids.some(s=>over(s, { x:b.x, y:b.y, w:b.width, h:b.height }))) return;
      const side=wallOf(room, b, g), nm=name(g);
      if(!side){ notes.push(`${nm} stands in a column: move it by hand`); return; }
      const hz=H(side), start=hz ? room.x() : room.y(), L=sideLen(room, side), [v0, v1]=vert(g);
      const band=hz ? { x:room.x(), y:b.y, w:room.width(), h:b.height } : { x:b.x, y:room.y(), w:b.width, h:room.height() };
      const cuts=solids.filter(s=>over(s, band)).map(s=>hz ? [s.x-start, s.x+s.w-start] : [s.y-start, s.y+s.h-start]);
      units.forEach(o=>{ if(o===g) return; const c=box(o), [o0, o1]=vert(o); if(o1<=v0+1 || o0>=v1-1) return;
        if(!over(band, { x:c.x, y:c.y, w:c.width, h:c.height })) return; cuts.push(hz ? [c.x-start, c.x+c.width-start] : [c.y-start, c.y+c.height-start]); });
      (room.openings||[]).forEach(o=>{ if(o.getAttr('side')!==side || o.getAttr('open')) return; if(o.getAttr('openType')==='window' && v0<900) return;   // base units go under a window
        const c=o.getAttr('off'), w=o.getAttr('wpx'); cuts.push([c-w/2, c+w/2]); });
      const free=minus(WALL_HALF, L-WALL_HALF, cuts), a=(hz ? b.x : b.y)-start, len=hz ? b.width : b.height;
      const near=(sp, w)=>{ const at=Math.max(sp[0], Math.min(sp[1]-w, a)); return { at, d:Math.abs(at-a) }; };
      const fits=free.filter(sp=>sp[1]-sp[0]>=len-0.5).map(sp=>Object.assign(near(sp, len), { sp })).sort((p, q)=>p.d-q.d)[0];
      const riding=ridersOn(g); riding.forEach(n=>rode.add(n)); const move=at=>{ const dd=at-a; [g].concat(riding).forEach(n=>{ if(hz) n.x(n.x()+dd); else n.y(n.y()+dd); }); };
      if(fits){ move(fits.at); notes.push(`${nm} moved ${R0(mmOf(Math.abs(fits.at-a)))} mm along the wall, clear of the ${P.find(p=>full(p) && over(rect(room, p), { x:b.x, y:b.y, w:b.width, h:b.height })).kind==='jog' ? 'wall that steps out' : 'column'}`); return; }
      const z=window.HL_SIZES && HL_SIZES(D(g), 'w'), minMm=z && z.min;
      const ok=minMm && free.filter(sp=>mmOf(sp[1]-sp[0])>=minMm).map(sp=>({ sp, d:Math.abs((sp[0]+sp[1])/2-(a+len/2)) })).sort((p, q)=>p.d-q.d)[0];
      if(ok){ const wmm=Math.min(mmOf(len), Math.floor(mmOf(ok.sp[1]-ok.sp[0])/(z.step||1))*(z.step||1)), wft=wmm/304.8;
        const turned=Math.abs(((g.rotation()||0)%180))===90; g.setAttr('wft', wft); if(D(g).kind==='run') g.offsetX(wft*FT/2);
        const made=Object.assign({}, g.getAttr('made')||{}, { w:true }); g.setAttr('made', made);
        if(typeof redrawModule==='function') redrawModule(g); if(typeof repriceModule==='function') repriceModule(g);
        b=box(g); const a2=(hz ? b.x : b.y)-start, l2=hz ? b.width : b.height, at=Math.max(ok.sp[0], Math.min(ok.sp[1]-l2, a2)); if(hz) g.x(g.x()+at-a2); else g.y(g.y()+at-a2);
        const c2=at+l2/2; riding.forEach(n=>{ const q=box(n), m=(hz ? q.x+q.width/2 : q.y+q.height/2)-start; if(hz) n.x(n.x()+c2-m); else n.y(n.y()+c2-m); });
        notes.push(`${nm} made ${R0(wmm)} mm wide to fit beside the column`); return; }
      notes.push(`${nm} taken out${riding.length ? ` with the ${riding.map(name).join(' and ')} on it` : ''}: no room for it on this wall beside the column`); riding.forEach(n=>n.destroy()); g.destroy(); });
    // a counter: moved whole, like its units, where it fits clear; else cut around the column, the longest piece kept
    all.filter(slab).forEach(g=>{ const b=box(g), r0={ x:b.x, y:b.y, w:b.width, h:b.height }; if(!solids.some(q=>over(q, r0))) return;
      const hz=b.width>=b.height, a=hz ? b.x : b.y, len=hz ? b.width : b.height, st=hz ? room.x() : room.y(), Lw=hz ? room.width() : room.height();
      const band=hz ? { x:room.x(), y:b.y, w:room.width(), h:b.height } : { x:b.x, y:room.y(), w:b.width, h:room.height() };
      const fit=minus(st+WALL_HALF, st+Lw-WALL_HALF, solids.filter(q=>over(q, band)).map(q=>hz ? [q.x, q.x+q.w] : [q.y, q.y+q.h])).filter(sp=>sp[1]-sp[0]>=len-0.5)
        .map(sp=>{ const at=Math.max(sp[0], Math.min(sp[1]-len, a)); return { at, d:Math.abs(at-a) }; }).sort((p, q)=>p.d-q.d)[0];
      if(fit && fit.d<=2*FT){ if(hz) g.x(g.x()+fit.at-a); else g.y(g.y()+fit.at-a); notes.push(`the counter moved ${R0(mmOf(fit.d))} mm with its units`); return; }
      const keep=minus(a, a+len, solids.filter(q=>over(q, r0)).map(q=>hz ? [q.x, q.x+q.w] : [q.y, q.y+q.h])).sort((p, q)=>(q[1]-q[0])-(p[1]-p[0]))[0];
      if(!keep || keep[1]-keep[0]<0.5*FT){ notes.push('the counter taken out: a column stands over all of it'); g.destroy(); return; }
      g.setAttr('wft', (keep[1]-keep[0])/FT); if(D(g).kind==='run') g.offsetX((keep[1]-keep[0])/2);
      if(typeof redrawModule==='function') redrawModule(g); if(typeof repriceModule==='function') repriceModule(g);
      const q=box(g), m=hz ? q.x : q.y; if(hz) g.x(g.x()+keep[0]-m); else g.y(g.y()+keep[0]-m);
      notes.push(`the counter cut around the column: ${R0(mmOf(keep[1]-keep[0]))} mm kept`); });
    // beams
    beams.forEach(p=>{ const r=rect(room, p), under=CEIL_MM-p.drop;
      layer.find('.modular').filter(g=>inRoom(room, box(g))).forEach(g=>{ const b=box(g); if(!over(r, { x:b.x, y:b.y, w:b.width, h:b.height })) return;
        const [v0, v1]=vert(g); if(v1<=under+1) return; const nm=name(g), z=window.HL_SIZES && HL_SIZES(D(g), 'h'), hmm=under-v0;
        if(z && z.min && hmm>=z.min){ const step=z.step||1, h2=Math.floor(hmm/step)*step; g.setAttr('hft', h2/304.8); g.setAttr('made', Object.assign({}, g.getAttr('made')||{}, { h:true }));
          if(typeof redrawModule==='function') redrawModule(g); if(typeof repriceModule==='function') repriceModule(g); notes.push(`${nm} made ${R0(h2)} mm high to clear the beam`); }
        // a hung unit made at one height (a V3 wall unit) hangs lower instead, as long as it stays 600 mm clear of the counter
        // (850 high): PD, 15 Dec 2026, the units adjust themselves to the site
        else if(v0>1000 && under-(v1-v0)>=HUNG_MIN){ const m2=under-(v1-v0); g.setAttr('mountFt', m2/304.8);
          if(typeof redrawModule==='function') redrawModule(g); notes.push(`${nm} hung ${R0(v0-m2)} mm lower to clear the beam`); }
        else notes.push(`${nm} rises ${R0(v1-under)} mm into the beam: it is not made lower, so change it by hand`); }); });
    if(typeof updateSummary==='function') updateSummary(); layer.batchDraw();
    return notes;
  }

  function set(room, L, quiet){
    room.setAttr('structure', L && L.length ? L.map(p=>clamp(room, Object.assign({}, p))) : null);
    if(typeof renderWalls==='function') renderWalls(room); else draw(room);
    const notes=refit(room);
    if(window.SCBeamRun) SCBeamRun.loose(L);   // a beam is one run over the plan (js/beam_runs.js)
    if(typeof refresh3DIfActive==='function') try{ refresh3DIfActive(); }catch(e){}
    if(!quiet && notes.length && typeof toast==='function') toast(`<b>Re-fitted</b>: ${notes.join('; ')}.`, 7000);
    return notes;
  }

  /* ---------------- in 3D (js/view3d.js calls this) ---------------- */
  let BEAM_MAT=null;   // the walk's ceiling (js/walk3d.js)
  const beamMat=()=>BEAM_MAT || (BEAM_MAT=Object.assign(new THREE.MeshStandardMaterial({ color:0xf6f4f0, roughness:0.95, emissive:0x8a8884 }), { envMapIntensity:0.6 }));
  function build3D(rooms, addBox, ox, oz, matOf, WALL_H){
    rooms.forEach(r=>{ const room=r.node; list(room).forEach(p=>{ const q=rect(room, p), w=q.w/FT, d=q.h/FT, cx=(q.x+q.w/2)/FT, cz=(q.y+q.h/2)/FT;
      const hgt=full(p) ? WALL_H : p.drop/304.8, y=full(p) ? WALL_H/2 : WALL_H-hgt/2;
      // a beam is plastered and painted with the ceiling it hangs from; a column and a wall step with the walls
      const m=addBox(w, hgt, d, ox(cx), y, oz(cz), full(p) ? matOf(r) : beamMat(), 'cast'); if(m){ m.userData.room=room; m.userData.beam=!full(p); m.userData.structId=p.id; } }); });
  }

  /* ---------------- the room's panel ---------------- */
  const SIDES={ T:'top', B:'bottom', L:'left', R:'right' };
  function props(room){
    const L=list(room), sel=(p, i)=>`<select data-st="${i}" data-k="side" style="font:12px var(--font)">${Object.keys(SIDES).map(s=>`<option value="${s}"${p.side===s ? ' selected' : ''}>${SIDES[s]} wall</option>`).join('')}</select>`;
    const num=(p, i, k, label)=>`<label style="display:inline-flex;gap:4px;align-items:center;margin:2px 8px 2px 0">${label} <input type="number" step="10" data-st="${i}" data-k="${k}" value="${p[k]}" style="width:64px;font:12px var(--font)"> mm</label>`;
    const runRow=(p, i)=>window.SCBeamRun ? SCBeamRun.row(room, p, i, sel && sel.room===room && sel.id===p.id) : '';
    const rows=L.map((p, i)=>p.run ? runRow(p, i) : `<div style="border:${sel && sel.room===room && sel.id===p.id ? '2px solid #E71C24' : '1px solid var(--line)'};border-radius:8px;padding:6px 8px;margin:6px 0"><b>${KIND[p.kind].name}</b>${p.from==='estimate' || p.from==='example' ? ` <span style="color:var(--grey);font-weight:400">(${p.from==='example' ? 'an example' : 'estimated'})</span>` : ''} on the ${sel(p, i)}
      <button type="button" data-stdel="${i}" style="float:right;border:none;background:none;color:var(--grey);cursor:pointer">Remove</button><br>
      ${num(p, i, 'off', 'from the corner')}${num(p, i, 'len', p.kind==='beam' ? 'its width' : 'along the wall')}${num(p, i, 'depth', p.kind==='beam' ? 'runs from the wall' : 'into the room')}${p.kind==='beam' ? num(p, i, 'drop', 'down from the ceiling') : ''}
      ${p.kind==='beam' ? `<button type="button" data-stacross="${i}" style="border:1px solid var(--line);background:#fff;border-radius:100px;padding:2px 8px;font:11px var(--font);cursor:pointer">Across the room</button>` : ''}</div>`).join('');
    return `<div id="scStruct" data-stroom data-room="${room._id}" style="margin-top:10px"><div class="pn" style="font-size:13px">Columns, beams and walls that step out</div>
      <div style="font-size:12px;color:var(--grey)">Change a figure and the units on that wall re-fit at once.</div>${rows}
      <div style="display:flex;gap:6px;flex-wrap:wrap;margin-top:6px">${Object.keys(KIND).map(k=>`<button type="button" data-stadd="${k}" style="border:1px solid var(--line);background:#fff;border-radius:100px;padding:4px 10px;font:700 12px var(--font);color:var(--royal);cursor:pointer">+ ${KIND[k].name}</button>`).join('')}</div></div>`;
  }
  // the picked piece alone, for the 3D card (js/edit3d.js): its figures and Remove, the same inputs as the room's panel
  function card3D(room){
    const L=list(room), i=sel && sel.room===room ? L.findIndex(p=>p.id===sel.id) : -1; if(i<0) return '';
    if(L[i].run && window.SCBeamRun) return SCBeamRun.card(room, L[i], i);
    const p=L[i], num=(k, label)=>`<label style="display:flex;justify-content:space-between;align-items:center;gap:8px;padding:3px 0;font-size:12px">${label}<span><input type="number" step="10" data-st="${i}" data-k="${k}" value="${p[k]}" style="width:70px;font:12px var(--font)"> mm</span></label>`;
    return `<div data-stroom data-room="${room._id}"><div style="padding:8px 11px;border-bottom:1px solid var(--line)">
      <div style="font-weight:800;font-size:12.5px;margin-bottom:4px">${KIND[p.kind].name} on the ${SIDES[p.side]} wall</div>
      ${num('off', 'From the corner')}${num('len', p.kind==='beam' ? 'Its width' : 'Along the wall')}${num('depth', p.kind==='beam' ? 'How far it runs from the wall' : 'Into the room')}${p.kind==='beam' ? num('drop', 'Down from the ceiling') : ''}
      </div><div class="e3-a"><button type="button" data-stdel="${i}" class="del">Remove</button></div></div>`;
  }
  const roomFor=el=>{ const host=el.closest('[data-stroom]'); if(!host) return null; const want=+host.getAttribute('data-room'); return layer.find('.room').find(r=>r._id===want) || null; };
  function add(room, kind){
    const K=KIND[kind], side='T', L=mmOf(sideLen(room, side));
    const p={ id:id(), kind, side, off:kind==='beam' ? 0 : R0((L-K.len)/2), len:kind==='beam' ? R0(L) : K.len, depth:K.depth };
    if(kind==='beam') p.drop=K.drop; if(kind==='column') p.off=0;   // a column most often stands in a corner
    p.from='hand'; set(room, list(room).concat([p]));
  }
  const rerender=()=>{ if(sel && sel.room && typeof selectNode==='function' && (typeof selected==='undefined' || selected!==sel.room)) selectNode(sel.room); else if(typeof renderProps==='function') renderProps(); };
  document.addEventListener('click', e=>{
    const a=e.target.closest('[data-stadd]'), d=e.target.closest('[data-stdel]'), x=e.target.closest('[data-stacross]'); if(!a && !d && !x) return;
    const room=roomFor(e.target); if(!room) return;
    if(a) add(room, a.getAttribute('data-stadd'));
    if(d){ const L=list(room).slice(), gone=L.splice(+d.getAttribute('data-stdel'), 1)[0]; if(gone && sel && sel.id===gone.id) sel=null; if(gone && gone.run && window.SCBeamRun) SCBeamRun.remove(gone.run.id); else set(room, L); }
    if(x){ const L=list(room).map(p=>Object.assign({}, p)), p=L[+x.getAttribute('data-stacross')]; p.depth=R0(mmOf(H(p.side) ? room.height() : room.width())); p.len=230; p.off=R0((mmOf(sideLen(room, p.side))-230)/2); set(room, L); }
    rerender(); if(window.SC3DEdit) try{ SC3DEdit.show(); }catch(e){} });
  document.addEventListener('change', e=>{ const t=e.target.closest('[data-st]'); if(!t) return; const room=roomFor(t); if(!room) return;
    const L=list(room).map(p=>Object.assign({}, p)), p=L[+t.getAttribute('data-st')], k=t.getAttribute('data-k'); if(!p) return;
    if(p.run && window.SCBeamRun){ SCBeamRun.edit(p.run.id, k, +t.value); rerender(); return; }
    p[k]=k==='side' ? t.value : +t.value; p.from='hand'; set(room, L); rerender(); });   // a person's figure: no longer an estimate (js/structure_guess.js)

  // the room's panel carries the section; the walls redraw carry the pieces
  if(typeof renderProps==='function'){ const _rp=window.renderProps; window.renderProps=function(){ const r=_rp.apply(this, arguments);
    try{ if(typeof selected!=='undefined' && selected && selected.hasName && selected.hasName('room')){ const el=document.getElementById('prop'); if(el && !el.querySelector('#scStruct')) el.insertAdjacentHTML('beforeend', props(selected)); } }catch(e){ console.warn('[structure]', e); }
    return r; }; }
  if(typeof renderWalls==='function'){ const _rw=window.renderWalls; window.renderWalls=function(room){ const r=_rw.apply(this, arguments); try{ draw(room); }catch(e){} return r; }; }

  /* ---------------- the plan's tools: Column, Beam, Wall step ---------------- */
  // beside Door, Window and Opening on the tool rail. Click on a wall: a column or a step there, a beam along that wall;
  // click inside a room away from its walls: a beam across the room there, from the nearest wall to the one across
  const TOOL={ column:{ n:'Column', svg:'<rect x="8" y="4" width="8" height="16" stroke="currentColor" stroke-width="1.7"/><path d="M8 9l8-4M8 14l8-4M8 19l8-4" stroke="currentColor" stroke-width="1.1"/>' },
    beam:{ n:'Beam', svg:'<path d="M3 8h18v5H3z" stroke="currentColor" stroke-width="1.7" stroke-dasharray="3 2"/><path d="M5 13v7M19 13v7" stroke="currentColor" stroke-width="1.5"/>' },
    jog:{ n:'Wall step', svg:'<path d="M4 18V6h7v4h9v8" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/>' } };
  let placing=null, placedAt=0;
  (function(){ const rail=document.getElementById('tools'); if(!rail) return; const after=[...rail.querySelectorAll('.tool[data-tool]')].pop(); if(!after) return; let at=after;
    Object.keys(TOOL).forEach(k=>{ const b=document.createElement('button'); b.className='tool'; b.dataset.tool='st-'+k; b.title=`${TOOL[k].n}: click on a wall${k==='beam' ? ', or inside a room for one across it' : ''}`;
      b.innerHTML=`<svg viewBox="0 0 24 24" fill="none">${TOOL[k].svg}</svg>${TOOL[k].n}`; b.onclick=()=>setTool('st-'+k); at.after(b); at=b; }); })();
  const _setTool=window.setTool;
  window.setTool=function(t){ const k=/^st-/.test(t||'') ? t.slice(3) : null;
    if(k && window.SCLock && SCLock.locked()){ if(window.SCHomes && SCHomes.toast) SCHomes.toast('The quotation is locked: unlock it to change the plan.', 4000); return _setTool.call(this, 'select'); }
    const r=_setTool.call(this, k ? 'select' : t); placing=k;
    if(k){ document.querySelectorAll('.tool[data-tool]').forEach(b=>b.classList.toggle('on', b.dataset.tool===t)); stage.container().style.cursor='crosshair';
      if(typeof showHint==='function') showHint(k==='beam' ? 'Click on a wall for a beam along it, or inside a room for a beam across it' : `Click on a wall to place a ${TOOL[k].n.toLowerCase()}`, 2200); }
    layer.find('.room').forEach(draw); return r; };
  function place(pt){
    const hit=typeof pickWall==='function' ? pickWall(pt) : null;
    const inside=layer.find('.room').filter(r=>pt.x>r.x() && pt.x<r.x()+r.width() && pt.y>r.y() && pt.y<r.y()+r.height()).sort((a, b)=>a.width()*a.height()-b.width()*b.height())[0];
    let room, side, at, across=false;
    if(hit){ room=hit.room; side=hit.side; at=hit.off; }
    else if(inside){ room=inside; const d={ T:pt.y-room.y(), B:room.y()+room.height()-pt.y, L:pt.x-room.x(), R:room.x()+room.width()-pt.x };
      side=Object.keys(d).sort((a, b)=>d[a]-d[b])[0]; at=H(side) ? pt.x-room.x() : pt.y-room.y(); across=placing==='beam'; if(placing!=='beam' && d[side]>px(900)) room=null; }
    if(!room){ if(typeof showHint==='function') showHint(`Click on a wall to place a ${TOOL[placing].n.toLowerCase()}`, 1600); return; }
    const K=KIND[placing], Lmm=mmOf(sideLen(room, side)), atMm=mmOf(at);
    const p={ id:id(), kind:placing, side, from:'hand', depth:K.depth };
    if(placing==='beam' && !across){ p.off=0; p.len=R0(Lmm); p.drop=K.drop; }
    else if(placing==='beam'){ p.len=230; p.off=snapMm(atMm-115); p.depth=R0(mmOf(H(side) ? room.height() : room.width())); p.drop=K.drop; }
    else { p.len=K.len; p.off=snapMm(atMm-K.len/2); if(placing==='column'){ if(atMm<K.len) p.off=0; else if(Lmm-atMm<K.len) p.off=R0(Lmm-K.len); } }   // a column near a corner goes into it
    placedAt=Date.now(); sel={ room, id:p.id }; set(room, list(room).concat([p])); setTool('select'); if(typeof selectNode==='function') selectNode(room); rerender();
  }
  // taken before the canvas sees the press, so nothing under the click (a fan, a unit) is picked as well
  // (the press places the piece; the rest of that gesture, mouse, pointer or touch, is swallowed with it)
  let swallow=false;
  if(typeof stage!=='undefined'){ const box=stage.container();
    ['pointerdown', 'mousedown', 'touchstart'].forEach(ev=>box.addEventListener(ev, e=>{
      if(placing){ e.stopPropagation(); e.preventDefault(); swallow=true; stage.setPointersPositions(e); const pt=typeof worldPointer==='function' ? worldPointer() : null; if(pt) place(pt); return; }
      if(swallow){ e.stopPropagation(); e.preventDefault(); } }, true));
    ['pointerup', 'mouseup', 'touchend', 'click'].forEach(ev=>box.addEventListener(ev, e=>{ if(!swallow) return; e.stopPropagation(); if(ev==='click' || ev==='touchend') setTimeout(()=>{ swallow=false; }, 0); }, true));
    window.addEventListener('pointerup', ()=>setTimeout(()=>{ swallow=false; }, 50), true); }
  // a beam across rooms goes whole (js/beam_runs.js)
  const takeOut=(room, pid)=>{ const p=list(room).find(x=>x.id===pid); if(p && p.run && window.SCBeamRun) SCBeamRun.remove(p.run.id); else set(room, list(room).filter(x=>x.id!==pid)); };
  // Delete or Backspace takes out the picked piece (before the editor's own Delete, which would take the room)
  window.addEventListener('keydown', e=>{ if(!sel || !(e.key==='Delete' || e.key==='Backspace') || (e.target && /INPUT|TEXTAREA|SELECT/.test(e.target.tagName))) return;
    if(!sel.room.getLayer || !sel.room.getLayer()){ sel=null; return; }
    e.preventDefault(); e.stopImmediatePropagation(); const room=sel.room, idd=sel.id; sel=null; takeOut(room, idd); rerender(); }, true);
  if(typeof deleteSelected==='function'){ const _del=window.deleteSelected; window.deleteSelected=function(){ if(sel && sel.room.getLayer && sel.room.getLayer()){ const room=sel.room, idd=sel.id; sel=null; takeOut(room, idd); rerender(); return; } return _del.apply(this, arguments); }; }
  // picking anything else lets the piece go
  if(typeof selectNode==='function'){ const _sn=window.selectNode; window.selectNode=function(n){ const was=sel; if(sel && n!==sel.room) sel=null; const r=_sn.apply(this, arguments); if(was && !sel) draw(was.room); return r; }; }
  if(typeof stage!=='undefined') stage.on('mousedown.structsel', e=>{ if(placing || !sel || Date.now()-placedAt<300) return; if(e.target===stage || (e.target.getParent && !e.target.findAncestor('.structure'))){ const was=sel; sel=null; draw(was.room); } });

  window.SCStructure={ KIND, list, set, px, mmOf, snapMm, editable, rerender:()=>rerender(), spans, draw, drawAll, refit, rect, build3D, props, card3D, CEIL_MM, picked:()=>sel, pick:(room, pid)=>{ sel=pid ? { room, id:pid } : null; draw(room); } };
})();
