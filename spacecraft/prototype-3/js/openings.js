/* ===================== SpaceCraft Canvas — doors and windows, made easy =====================
   - One door is one thing. A door or window on a wall two rooms share cuts both walls: the two halves
     (one per room) are linked as twins and move, resize, flip and delete together. Only one half draws
     the swing (the `leaf`): by default it swings into the bedroom, bathroom, kitchen or utility, not into
     the passage or living.
   - Placing (Door / Window tool, or D / W): a ghost follows the nearest wall, snapping to 3 in steps, to
     the corner (with a 6 in return) and to the middle; the label says how far it is from the corner.
     Its width suits the spot: 2'6" into a bathroom, 3'6" for the main door, a sliding door onto a
     balcony, 3 ft otherwise; a window takes up to 4'6" of the wall.
   - Moving: drag a door or window anywhere. It follows the pointer along its wall and jumps to another
     wall when you drag it there; the twin follows.
   - The selected door or window gets a small toolbar: Flip swing (F), Hinge (H), width minus and plus
     ([ and ]), Door / Sliding door / Window / Opening (T cycles them), Delete. The arrow keys nudge it 3 in along its wall.
   - An opening is a gap in a wall with no door (an open kitchen onto the living): placed with the Opening tool (O)
     or switched from any door or window; full height or with a lintel at 7 ft; "Whole wall" opens all of the wall
     the two rooms share. It joins the rooms like a door, keeps the floor in front clear, and the rule-based doors
     leave the pair alone.
   Loaded after js/planstage.js. */
(function(){
  // an open edge: where two parts of one room meet (made by the trace, the templates or a split); no wall, nothing to edit.
  // An opening placed by hand (`passage`) is a gap in a wall between rooms, and is edited like a door.
  const isOpen = o => !!(o && o.getAttr && o.getAttr('open') && !o.getAttr('passage'));
  const isPassage = o => !!(o && o.getAttr && o.getAttr('open') && o.getAttr('passage'));
  const OPEN_DH = 12;                                                   // above the 9 ft walls: no lintel in 3D
  const H = s => s==='T'||s==='B';
  const STEP = FT/4, RETURN = 0.5*FT;                                  // 3 in steps; 6 in of wall left at a corner
  const final = () => !!(window.PLAN_STATE && PLAN_STATE.status==='final');
  const ftIn = px => { const ft=px/FT; let w=Math.floor(ft+1e-6), i=Math.round((ft-w)*12); if(i===12){ w++; i=0; } return i ? `${w}'${i}"` : `${w}'`; };
  const ops = () => layer.find('.opening').filter(o=>!isOpen(o));
  const centre = o => openingPos(o.room, o.getAttr('side'), o.getAttr('off'));
  const PRIVATE = ['bed','toilet','stoilet','powder','dress','kitchen','utility','study','pooja','store','service'];
  const alive = o => !!(o && o.getLayer && o.getLayer());

  /* ---------------- twins: the two halves of one door or window ---------------- */
  // which half draws the swing: the private room, else the smaller one
  function pickLeaf(a, b){
    const pa=PRIVATE.includes(a.room.getAttr('rtype')), pb=PRIVATE.includes(b.room.getAttr('rtype'));
    if(pa!==pb) return pa ? a : b;
    return a.room.width()*a.room.height() <= b.room.width()*b.room.height() ? a : b;
  }
  function link(a, b){ a.twin=b; b.twin=a;
    if(a.getAttr('openType')==='door' && a.getAttr('leaf')==null && b.getAttr('leaf')==null){ const l=pickLeaf(a,b); l.setAttr('leaf', true); (l===a?b:a).setAttr('leaf', false); }
    [a,b].forEach(o=>{ if(o.getAttr('leaf') && o.getAttr('swing')!=='in') o.setAttr('swing','in'); buildOpeningVisual(o); });
  }
  // pair up halves already on the plan: same kind, opposite faces of one wall line, same centre
  function relink(){
    const list=ops(); list.forEach(o=>{ if(o.twin && !alive(o.twin)) o.twin=null; });
    list.forEach(a=>{ if(a.twin) return; const sa=a.getAttr('side'), ca=centre(a);
      const b=list.find(o=>o!==a && !o.twin && o.room!==a.room && o.getAttr('openType')===a.getAttr('openType') && o.getAttr('side')===oppSide(sa)
        && Math.hypot(centre(o).x-ca.x, centre(o).y-ca.y)<4);
      if(b) link(a, b); });
    layer.batchDraw();
  }
  // the room on the other side of a wall at a point on it
  function across(room, side, off){
    const at=(H(side)?room.x():room.y())+off;
    const n=neighborsAll(room).find(x=>x.side===side && at>=x.a+2 && at<=x.b-2); return n ? n.node : null;
  }
  // give an opening its other half when its wall is shared at that point (and drop a stale one)
  let making=false;
  function syncTwin(o){
    const side=o.getAttr('side'), B=across(o.room, side, o.getAttr('off'));
    if(o.twin && alive(o.twin) && o.twin.room!==B){ dropOpening(o.twin); o.twin=null; }
    if(!B){ if(o.getAttr('openType')==='door') o.setAttr('leaf', true); buildOpeningVisual(o); return; }
    const c=centre(o), offB=H(side) ? c.x-B.x() : c.y-B.y();
    let t=o.twin && alive(o.twin) ? o.twin : null;
    if(!t){ making=true; try{ t=createOpening(B, oppSide(side), offB, o.getAttr('openType')); } finally { making=false; }
      t.twin=o; o.twin=t; if(o.getAttr('openType')==='door' && o.getAttr('leaf')==null){ const l=pickLeaf(o,t); o.setAttr('leaf', l===o); } t.setAttr('leaf', !o.getAttr('leaf')); }
    ['openType','wpx','dh','hinge','slide','sill','head','open','passage'].forEach(k=>t.setAttr(k, o.getAttr(k)));
    t.setAttr('off', offB); t.setAttr('swing','in'); if(o.getAttr('leaf')) o.setAttr('swing','in');
    t.draggable(o.draggable()); t.position(openingPos(B, t.getAttr('side'), offB));
    buildOpeningVisual(o); buildOpeningVisual(t); renderWalls(B);
  }
  function dropOpening(o){ if(!alive(o)) return; const r=o.room; if(r){ r.openings=(r.openings||[]).filter(x=>x!==o); renderWalls(r); } o.destroy(); }

  /* ---------------- drawing: only the leaf half draws the swing; a bigger grab area ---------------- */
  const _vis=window.buildOpeningVisual;
  window.buildOpeningVisual=function(og){
    const r=_vis.apply(this, arguments);
    if(isOpen(og)) return r;
    const side=og.getAttr('side'), w=og.getAttr('wpx'), pad=Math.max(10, 16/stage.scaleX());
    const grab=og.getChildren()[0];
    if(grab){ grab.setAttrs(H(side) ? { y:-pad, height:2*pad } : { x:-pad, width:2*pad });
      // the grab area is measured on screen when a click is tested, not when the opening was drawn (that was often
      // before the plan was zoomed to fit, so at 35% it was a few pixels wide and a click just off the wall took the
      // room): 16 screen px either side of the wall and 6 beyond each jamb, at any zoom
      grab.hitFunc((ctx, shape)=>{ const k=stage.scaleX()||1, p=Math.max(10, 16/k), a=6/k, ox=shape.x(), oy=shape.y();   // drawn from the rect's own corner
        ctx.beginPath(); if(H(side)) ctx.rect(-w/2-a-ox, -p-oy, w+2*a, 2*p); else ctx.rect(-p-ox, -w/2-a-oy, 2*p, w+2*a); ctx.closePath(); ctx.fillStrokeShape(shape); }); }
    if(isPassage(og)) drawPassage(og);
    else if(og.twin && alive(og.twin) && og.getAttr('openType')==='door' && !og.getAttr('slide') && og.getAttr('leaf')===false){
      og.getChildren().slice(2).forEach(c=>c.destroy());                       // keep the grab area and the wall notch; the other half swings
    }
    if(selected===og) markSel();
    return r;
  };
  // an opening: the wall stops either side (jambs), a dashed line across the gap; with a lintel above
  // (door height, not the full wall), dashed lines on both faces of the wall, as plans draw a beam
  function drawPassage(og){
    og.getChildren().slice(1).forEach(c=>c.destroy());
    const side=og.getAttr('side'), w=og.getAttr('wpx'), t=WALL_PX/2+2, lintel=(og.getAttr('dh')||OPEN_DH)<9;
    const along=(a0,a1,b)=> H(side) ? [a0,b,a1,b] : [b,a0,b,a1];                 // a line along the wall at depth b
    const jamb=(a)=> H(side) ? [a,-t,a,t] : [-t,a,t,a];                          // a jamb across the wall at a
    [-w/2, w/2].forEach(a=>og.add(new Konva.Line({ points:jamb(a), stroke:'#284180', strokeWidth:2 })));
    (lintel ? [-WALL_PX/2+1, WALL_PX/2-1] : [0]).forEach(b=>og.add(new Konva.Line({ points:along(-w/2,w/2,b), stroke:'#3777B6', strokeWidth:1.2, dash:[6,4] })));
  }
  // the half that doesn't swing still keeps its clear space: you walk up to a door from both sides
  const passive = o => o.twin && alive(o.twin) && o.getAttr('openType')==='door' && !o.getAttr('slide') && !o.getAttr('open') && o.getAttr('leaf')===false;
  window.OPENING_PASSIVE=passive;

  /* ---------------- where a door or window goes: the nearest wall, snapped ---------------- */
  // the nearest wall to a point, within `tolPx` screen pixels
  function nearestWall(p, tolPx){
    let best=null; const tol=tolPx/stage.scaleX();
    layer.find('.room').forEach(room=>{ const x=room.x(), y=room.y(), w=room.width(), h=room.height();
      [['T',Math.abs(p.y-y),p.x>=x-2&&p.x<=x+w+2,p.x-x],['B',Math.abs(p.y-y-h),p.x>=x-2&&p.x<=x+w+2,p.x-x],
       ['L',Math.abs(p.x-x),p.y>=y-2&&p.y<=y+h+2,p.y-y],['R',Math.abs(p.x-x-w),p.y>=y-2&&p.y<=y+h+2,p.y-y]].forEach(([side,d,ok,off])=>{
        if(ok && d<=tol && (!best || d<best.d - 0.01)) best={ room, side, d, off }; }); });
    return best;
  }
  // the wall stretch an opening of width w can sit on (between corners and other walls meeting it), and the snapped centre
  // (`stay`: keep it where it is unless it now runs into another opening)
  function snapOff(room, side, off, w, self, stay){
    const L=H(side)?room.width():room.height(), lo=w/2+RETURN, hi=L-w/2-RETURN;
    let c=stay ? off : Math.round(off/STEP)*STEP, label='';
    if(stay){} else if(Math.abs(c-lo)<=FT){ c=lo; label='at the corner'; } else if(Math.abs(c-hi)<=FT){ c=hi; label='at the corner'; } else if(Math.abs(c-L/2)<=0.5*FT){ c=L/2; label='in the middle'; }
    c=Math.max(Math.min(lo, L/2), Math.min(Math.max(hi, L/2), c));
    // never on top of another door or window on this wall (or on the other face of it): slide to the nearest free spot
    const start=H(side)?room.x():room.y(), others=[];
    const add=(r, sd)=>(r.openings||[]).forEach(o=>{ if(o===self || (self && o===self.twin) || o.getAttr('side')!==sd) return; const oc=(H(sd)?r.x():r.y())+o.getAttr('off')-start, ow=o.getAttr('wpx'); others.push([oc-ow/2-2, oc+ow/2+2]); });
    add(room, side); const B=across(room, side, c); if(B) add(B, oppSide(side));
    const clash=x=>others.some(([a,b])=>x-w/2<b && x+w/2>a);
    if(clash(c)){ let best=null;
      for(let d=STEP; d<=L; d+=STEP) for(const x of [c-d, c+d]) if(!best && x>=Math.min(lo,L/2) && x<=Math.max(hi,L/2) && !clash(x)) best=x;
      if(best==null) return null; c=best; label=''; }
    const fromCorner=Math.min(c-w/2, L-c-w/2);
    return { off:c, label: label || `${ftIn(Math.max(0,fromCorner))} from the corner` };
  }
  // the free stretch of its wall an opening may grow into, [a, b] along the wall: the corners less the 6 in return (or where it
  // already is, if it sits closer), and the other doors and windows on this wall or the other face of it
  function freeSpan(o){
    const room=o.room, side=o.getAttr('side'), L=H(side)?room.width():room.height(), off=o.getAttr('off'), w=o.getAttr('wpx'), l=off-w/2, r=off+w/2;
    let a=Math.min(RETURN, Math.max(0, l)), b=Math.max(L-RETURN, Math.min(L, r));
    const start=H(side)?room.x():room.y();
    const add=(rm, sd)=>(rm.openings||[]).forEach(q=>{ if(q===o || q===o.twin || isOpen(q) || q.getAttr('side')!==sd) return;
      const qc=(H(sd)?rm.x():rm.y())+q.getAttr('off')-start, qw=q.getAttr('wpx');
      if(qc+qw/2<=l+0.5) a=Math.max(a, qc+qw/2+2); else if(qc-qw/2>=r-0.5) b=Math.min(b, qc-qw/2-2); });
    add(room, side); const B=across(room, side, off); if(B) add(B, oppSide(side));
    return [a, b];
  }
  // the width that suits a spot
  function widthFor(type, room, side, off){
    const L=H(side)?room.width():room.height(), B=across(room, side, off), t=room.getAttr('rtype'), tb=B&&B.getAttr('rtype');
    if(type==='window') return Math.max(2*FT, Math.min(4.5*FT, L-1.4*FT));
    if(type==='open') return Math.max(2*FT, Math.min(4*FT, L-1.2*FT));
    if(t==='balcony' || tb==='balcony') return Math.min(6*FT, L-1.2*FT);
    if(!B && ['vestibule','living','passage'].includes(t)) return 3.5*FT;
    if([t,tb].some(x=>['toilet','stoilet','powder'].includes(x))) return 2.5*FT;
    return Math.min(3*FT, L-1.2*FT);
  }
  const slidingSpot = (room, side, off) => { const B=across(room, side, off); return room.getAttr('rtype')==='balcony' || (B && B.getAttr('rtype')==='balcony'); };

  /* ---------------- placing: a ghost on the nearest wall, click to place ---------------- */
  let ghost=null, ghostHit=null, placeOpen=false;                      // placeOpen: the Opening tool (the door flow, no door)
  function clearGhost(){ if(ghost){ ghost.destroy(); ghost=null; uiLayer.batchDraw(); } ghostHit=null; }
  let hinted=false;
  function drawGhost(){
    if(final() || (tool!=='door' && tool!=='window')){ clearGhost(); return; }
    const p=worldPointer(), hit=nearestWall(p, 40);
    const kind = tool==='door' && placeOpen ? 'open' : tool;
    if(!hit){ clearGhost(); showHint(kind==='open' ? 'Move to a wall to place an opening' : tool==='door' ? 'Move to a wall to place a door' : 'Move to a wall to place a window'); return; }
    // the width for the spot, narrowed (to 2 ft at the least) where that is all the free wall there is
    let w=widthFor(kind, hit.room, hit.side, hit.off), s=snapOff(hit.room, hit.side, hit.off, w);
    while(!s && w-STEP>=2*FT-0.5){ w-=STEP; s=snapOff(hit.room, hit.side, hit.off, w); }
    if(!s){ clearGhost(); showHint('No room for it on this wall.'); hinted=true; return; }
    const c=openingPos(hit.room, hit.side, s.off), k=1/stage.scaleX();
    ghostHit={ room:hit.room, side:hit.side, off:s.off, w };
    if(!ghost){ ghost=new Konva.Group({ listening:false }); uiLayer.add(ghost); }
    ghost.destroyChildren(); ghost.position(c);
    const t=WALL_PX+6*k, col=kind==='open'?'#3777B6':tool==='door'?'#E71C24':'#284180';
    ghost.add(H(hit.side) ? new Konva.Rect({ x:-w/2, y:-t/2, width:w, height:t, fill:col, opacity:0.35, stroke:col, strokeWidth:1.5*k })
                          : new Konva.Rect({ x:-t/2, y:-w/2, width:t, height:w, fill:col, opacity:0.35, stroke:col, strokeWidth:1.5*k }));
    const sliding=kind==='door' && slidingSpot(hit.room, hit.side, s.off);
    const what = kind==='open' ? 'Opening' : tool==='window' ? 'Window' : sliding ? 'Sliding door' : 'Door';
    const B=across(hit.room, hit.side, s.off), between = B ? ` between ${hit.room.getAttr('roomLabel')||'room'} and ${B.getAttr('roomLabel')||'room'}` : '';
    showHint(`${what} ${ftIn(w)}${between}, ${s.label}. Click to place.`); hinted=true;
    uiLayer.batchDraw();
  }
  stage.on('mousemove.openings', ()=>{ if(tool==='door'||tool==='window') drawGhost(); else if(ghost) clearGhost(); });
  stage.on('mouseleave.openings', clearGhost);
  // the editor places at pickWall's hit: hand it the snapped spot instead, with a wider reach
  const _pick=window.pickWall;
  window.pickWall=function(pt){
    if((tool==='door'||tool==='window') && !final()){ drawGhost(); if(ghostHit) return { room:ghostHit.room, side:ghostHit.side, off:ghostHit.off, dist:0 }; return null; }
    return _pick.apply(this, arguments);
  };
  // a door or window placed by hand: the width for its spot, sliding onto a balcony, and its other half
  const _create=window.createOpening;
  window.createOpening=function(room, side, off, type){
    const placing=!making && (tool==='door'||tool==='window') && ghostHit && ghostHit.room===room;
    const og=_create.apply(this, arguments);
    if(placing){
      og.setAttr('wpx', ghostHit.w); og.setAttr('off', ghostHit.off);
      if(type==='door' && placeOpen) og.setAttrs({ open:true, passage:true, slide:false, dh:OPEN_DH });
      else if(type==='door' && slidingSpot(room, side, ghostHit.off)) og.setAttr('slide', true);
      // hinge toward the nearer corner, so the door folds back against the wall
      const L=H(side)?room.width():room.height(); og.setAttr('hinge', ghostHit.off < L/2 ? 'start' : 'end');
      og.position(openingPos(room, side, ghostHit.off)); syncTwin(og); renderWalls(room); clearGhost();
      setTimeout(()=>{ updateSummary(); if(window.PlanStage) PlanStage.render(); }, 0);
    }
    return og;
  };

  /* ---------------- moving: follow the pointer, jump to another wall ---------------- */
  const _drag=window.onOpeningDrag;
  window.onOpeningDrag=function(og){
    if(isOpen(og)) return _drag.apply(this, arguments);
    const p=worldPointer(), side=og.getAttr('side'), w=og.getAttr('wpx');
    const R0=og.room, wall = side==='T'?R0.y():side==='B'?R0.y()+R0.height():side==='L'?R0.x():R0.x()+R0.width();
    const here = H(side) ? Math.abs(p.y-wall) : Math.abs(p.x-wall);                 // how far the pointer has left its wall
    const hit=nearestWall(p, 60), same = hit && (hit.room===og.room && hit.side===side || (og.twin && alive(og.twin) && hit.room===og.twin.room && hit.side===og.twin.getAttr('side')));
    if(hit && !same && hit.d < here-0.5*FT){                                   // dragged onto another wall: move there
      const old=og.room; old.openings=(old.openings||[]).filter(x=>x!==og);
      og.room=hit.room; og.setAttr('side', hit.side); (hit.room.openings||(hit.room.openings=[])).push(og);
      if(og.twin && alive(og.twin)){ dropOpening(og.twin); og.twin=null; }
      og.setAttr('leaf', null); renderWalls(old);
    }
    const r=og.room, sd=og.getAttr('side'), along = H(sd) ? p.x-r.x() : p.y-r.y();
    const s=snapOff(r, sd, along, w, og) || { off:Math.max(w/2, Math.min((H(sd)?r.width():r.height())-w/2, along)), label:'overlapping another opening' };
    og.setAttr('off', s.off); og.position(openingPos(r, sd, s.off));
    syncTwin(og); renderWalls(r); placeBar(); layer.batchDraw();
    showHint(`${s.label.charAt(0).toUpperCase()+s.label.slice(1)}.`, 900);
  };

  /* ---------------- door, sliding door or window ---------------- */
  // A sliding door is a door with no swing: full-height glass panels, the usual way onto a balcony. Any
  // opening can be switched between the three; the width changes to suit what it became.
  const KINDS=['door','slide','window','open'], KIND_NAME={ door:'Door', slide:'Sliding door', window:'Window', open:'Opening' };
  const kindOf = o => isPassage(o) ? 'open' : o.getAttr('openType')==='window' ? 'window' : o.getAttr('slide') ? 'slide' : 'door';
  function setKind(o, k){
    const was=kindOf(o); if(was===k || !KINDS.includes(k)) return;
    const room=o.room, side=o.getAttr('side'), off=o.getAttr('off'), L=H(side)?room.width():room.height();
    if(was==='open') o.setAttrs({ open:false, passage:false, dh:DOOR_H });
    if(k==='open'){
      // no door: a gap in the wall, the full height of the room (a lintel above it is an option)
      o.setAttrs({ openType:'door', open:true, passage:true, slide:false, dh:OPEN_DH, leaf:null });
      if(o.twin && alive(o.twin)) o.twin.setAttr('leaf', null);
      o.setAttr('wpx', Math.max(o.getAttr('wpx'), widthFor('open', room, side, off)));
    } else if(k==='window'){
      o.setAttrs({ openType:'window', slide:false, sill:o.getAttr('sill')!=null ? o.getAttr('sill') : WIN_SILL, head:o.getAttr('head')||WIN_HEAD });
      if(was==='door' || was==='open') o.setAttr('wpx', widthFor('window', room, side, off));
    } else {
      o.setAttrs({ openType:'door', slide:k==='slide', dh:o.getAttr('dh')||DOOR_H, hinge:o.getAttr('hinge')||(off<L/2 ? 'start' : 'end'), swing:o.getAttr('swing')||'in' });
      if(k==='door') o.setAttr('wpx', slidingSpot(room, side, off) ? Math.min(3*FT, L-1.2*FT) : widthFor('door', room, side, off));   // a swing door's usual width
      else o.setAttr('wpx', Math.max(o.getAttr('wpx'), Math.min(5*FT, L-1.2*FT)));                                                  // at least two 2'6" panels where the wall takes it
      if(o.twin && alive(o.twin) && o.getAttr('leaf')==null){ const l=pickLeaf(o, o.twin); o.setAttr('leaf', l===o); o.twin.setAttr('leaf', l!==o); }
    }
    // wider now: clear of the doors and windows beside it, narrowed (to 2 ft at the least) where the wall is full
    let w=o.getAttr('wpx'), s=snapOff(room, side, off, w, o, true);
    while(!s && w-STEP>=2*FT-0.5){ w-=STEP; s=snapOff(room, side, off, w, o, true); }
    if(s) o.setAttrs({ wpx:w, off:s.off });
    showHint(`${KIND_NAME[k]}. ${k==='slide' ? 'No swing, so the floor in front stays free.' : k==='door' ? 'F flips the swing, H the hinge.' : k==='open' ? 'No door: a gap in the wall. "Whole wall" opens all of it.' : ''} T switches door, sliding door, window and opening.`, 2600);
  }

  /* ---------------- one door: changes and deletes reach both halves ---------------- */
  const sel = () => (selected && selected.hasName && selected.hasName('opening') && !isOpen(selected)) ? selected : null;
  function edit(fn){ const o=sel(); if(!o || final()) return; fn(o); const t=o.twin && alive(o.twin) ? o.twin : null;
    const L=H(o.getAttr('side'))?o.room.width():o.room.height(); o.setAttr('wpx', Math.max(1.5*FT, Math.min(L-0.4*FT, o.getAttr('wpx'))));
    clampOpenings(o.room); o.position(openingPos(o.room, o.getAttr('side'), o.getAttr('off')));
    if(t || across(o.room, o.getAttr('side'), o.getAttr('off'))) syncTwin(o); else buildOpeningVisual(o);
    renderWalls(o.room); updateSummary(); renderProps(); placeBar(); layer.batchDraw(); }
  const A = {
    flip:  ()=>edit(o=>{ if(kindOf(o)!=='door') return;
             if(o.twin && alive(o.twin)){ const l=o.getAttr('leaf')!==false; o.setAttr('leaf', !l); o.twin.setAttr('leaf', l); }
             else o.setAttr('swing', o.getAttr('swing')==='out' ? 'in' : 'out'); }),
    hinge: ()=>edit(o=>{ if(kindOf(o)==='door') o.setAttr('hinge', o.getAttr('hinge')==='end' ? 'start' : 'end'); }),
    // an opening across the whole wall the two rooms share (or the whole side, on an outside wall)
    whole: ()=>edit(o=>{ if(kindOf(o)!=='open') return; const r=o.room, sd=o.getAttr('side'), start=H(sd)?r.x():r.y(), L=H(sd)?r.width():r.height();
             const n=neighborsAll(r).find(x=>x.side===sd && start+o.getAttr('off')>=x.a-2 && start+o.getAttr('off')<=x.b+2);
             const a=n ? Math.max(n.a, start) : start, b=n ? Math.min(n.b, start+L) : start+L;
             // a door or window on that stretch has nothing left to hang in: it goes
             (r.openings||[]).filter(q=>q!==o && q.getAttr('side')===sd && !isOpen(q) && (()=>{ const c=start+q.getAttr('off'); return c>a && c<b; })()).forEach(q=>{ if(q.twin && alive(q.twin) && q.twin!==o.twin) dropOpening(q.twin); dropOpening(q); });
             o.setAttrs({ off:(a+b)/2-start, wpx:Math.min(b-a, L-0.4*FT) }); }),
    lintel: on=>edit(o=>{ if(kindOf(o)==='open') o.setAttr('dh', on ? DOOR_H : OPEN_DH); }),
    wider: ()=>A.width(o=>o.getAttr('wpx')+STEP),
    narrower: ()=>edit(o=>o.setAttr('wpx', o.getAttr('wpx')-STEP)),
    // a width, from the toolbar's box or [ and ] (PD, 13 Dec 2026: at a corner, or against the next door or window, it still grows
    // on the side that has room, as far as that side goes; and the width can be typed, not only stepped by 3 in): its centre moves
    // by at most what it grows, so it never jumps to another spot on the wall
    width: f=>edit(o=>{ const was=o.getAttr('wpx'), off=o.getAttr('off'), want=Math.max(1.5*FT, typeof f==='function' ? f(o) : f);
             if(want<=was){ o.setAttr('wpx', want); return; }
             // the stretch of wall it may take: from the corner (less its 6 in return) or the next door or window on one side, to the
             // same on the other; it grows into whichever side has room, its centre moving only as far as it must
             const [a, b]=freeSpan(o), w=Math.min(want, b-a), c=Math.max(a+w/2, Math.min(b-w/2, off));
             if(w<=was+0.5){ showHint('No room to widen it here: a corner or the next door or window on both sides.', 2200); return; }
             if(w<want-0.5) showHint(`As wide as this wall allows here: ${ftIn(w)}. A corner or the next door or window stops it.`, 2200);
             o.setAttrs({ wpx:w, off:c }); }),
    setKind: k=>edit(o=>setKind(o, k)),
    kind:  ()=>{ const o=sel(); if(o) A.setKind(KINDS[(KINDS.indexOf(kindOf(o))+1)%KINDS.length]); },   // T: door, sliding door, window, opening, round again
    slide: ()=>{ const o=sel(); if(o) A.setKind(kindOf(o)==='slide' ? 'door' : 'slide'); },
    nudge: k=>edit(o=>o.setAttr('off', o.getAttr('off')+k*STEP)),
    remove: ()=>{ const o=sel(); if(!o || final()) return; deleteSelected(); },
  };
  // after a room moves or changes size: each door or window keeps its other half (or loses it) where it now is
  function resyncRoom(room){ (room.openings||[]).filter(o=>!isOpen(o)).forEach(o=>{ if(o.twin && alive(o.twin)) o.twin.draggable(o.draggable()); syncTwin(o); }); }
  window.Openings = Object.assign({ relink, resyncRoom }, A);
  const _del=window.deleteSelected;
  window.deleteSelected=function(){ const o=sel(); const t=o && o.twin && alive(o.twin) && !final() ? o.twin : null;
    const r=_del.apply(this, arguments); if(t){ dropOpening(t); updateSummary(); layer.batchDraw(); } hideBar(); return r; };
  // the panel says what it is and where it swings
  const _props=window.openingProps;
  window.openingProps=function(op){ if(isOpen(op)) return _props.apply(this, arguments);
    // an opening has no door: the editor's door panel doesn't fit it, so it gets its own
    let h = isPassage(op) ? `<div class="pn">Opening</div>`
        + `<div class="prop-row"><span class="k">Width</span><input class="pf" value="${ftStr(op.getAttr('wpx')).replace(/"/g,'&quot;')}" onkeydown="if(event.key==='Enter')this.blur()" onchange="applyOpeningDim('w',this.value)"></div>`
        + (final() ? '' : `<div class="prop-row"><span class="k">Height</span><span class="seg"><button class="sb ${(op.getAttr('dh')||OPEN_DH)>=9?'on':''}" onclick="Openings.lintel(false)">Full height</button><button class="sb ${(op.getAttr('dh')||OPEN_DH)<9?'on':''}" onclick="Openings.lintel(true)">Lintel at 7'</button></span></div>`
          + `<div class="prop-row"><span class="k">Across</span><span class="seg"><button class="sb" onclick="Openings.whole()">Whole wall</button></span></div>`)
        + `<button class="btn danger" onclick="deleteSelected()">Put the wall back</button>`
      : _props.apply(this, arguments);
    const t=op.twin && alive(op.twin) ? op.twin : null, a=op.room.getAttr('roomLabel')||'Room', b=t ? (t.room.getAttr('roomLabel')||'Room') : 'outside';
    const leafRoom = kindOf(op)==='door' ? (t ? (op.getAttr('leaf')===false ? b : a) : (op.getAttr('swing')==='out' ? 'outside' : a)) : null;
    const line=`<div class="prop-row" style="border-bottom:none"><span class="k" style="font-weight:400">Between <b>${a}</b> and <b>${b}</b>${leafRoom?`; swings into <b>${leafRoom}</b>`:''}.</span></div>`
      + (final() ? '' : `<div class="prop-row"><span class="k">Type</span><span class="seg">${KINDS.map(k=>`<button class="sb ${kindOf(op)===k?'on':''}" onclick="Openings.setKind('${k}')">${k==='slide'?'Sliding':KIND_NAME[k]}</button>`).join('')}</span></div>`
        + `<div class="empty" style="margin:2px 0 8px;font-size:11.5px">Drag it along the wall, or onto another wall. T switches door, sliding door, window and opening; ${kindOf(op)==='door' ? 'F flips the swing, H the hinge, ' : ''}[ and ] change the width, arrows nudge it.</div>`);
    return h.replace(/<div class="prop-row"><span class="k">Type<\/span><span class="v"[^>]*>Sliding glass · no swing<\/span><\/div>/, '')
            .replace(/(<div class="pn">[\s\S]*?<\/div>)/, '$1'+line); };

  const _dim=window.applyOpeningDim;
  window.applyOpeningDim=function(){ const r=_dim.apply(this, arguments), o=sel();
    if(o && (o.twin && alive(o.twin) || across(o.room, o.getAttr('side'), o.getAttr('off')))){ syncTwin(o); layer.batchDraw(); } placeBar(); return r; };

  /* ---------------- the toolbar on the selected door or window ---------------- */
  const CSS=`#opBar{ position:absolute; z-index:44; display:flex; gap:4px; align-items:center; background:#1b2230; color:#fff; border-radius:11px; padding:5px; box-shadow:0 8px 24px rgba(20,30,60,.3); font:600 11.5px Inter,Arial,sans-serif; transform:translate(-50%,-100%); white-space:nowrap; }
  #opBar button{ border:none; background:rgba(255,255,255,.1); color:#fff; border-radius:7px; padding:5px 8px; font:700 11.5px Inter,Arial,sans-serif; cursor:pointer; }
  #opBar button:hover{ background:rgba(255,255,255,.22); } #opBar .w{ width:58px; text-align:center; font:700 11.5px ui-monospace,Menlo,monospace; color:#fff; background:rgba(255,255,255,.1); border:1px solid rgba(255,255,255,.25); border-radius:6px; padding:4px 2px; } #opBar .w:focus{ outline:none; background:#fff; color:#1b2230; }
  #opBar .del{ background:#E71C24; } #opBar .sep{ width:1px; align-self:stretch; background:rgba(255,255,255,.18); margin:0 2px; }
  #opBar .kinds{ display:flex; gap:2px; background:rgba(255,255,255,.08); border-radius:8px; padding:2px; } #opBar .kinds button{ background:transparent; padding:4px 8px; }
  #opBar .kinds button.on{ background:#fff; color:#1b2230; }`;
  let bar=null, mark=null;
  function hideBar(){ if(bar) bar.style.display='none'; if(mark){ mark.destroy(); mark=null; uiLayer.batchDraw(); } }
  function markSel(){ const o=sel(); if(mark){ mark.destroy(); mark=null; } if(!o) return;
    const k=1/stage.scaleX(), w=o.getAttr('wpx'), t=WALL_PX+10*k, c=centre(o);
    mark=new Konva.Rect(H(o.getAttr('side')) ? { x:c.x-w/2-3*k, y:c.y-t/2, width:w+6*k, height:t } : { x:c.x-t/2, y:c.y-w/2-3*k, width:t, height:w+6*k });
    mark.setAttrs({ stroke:'#E71C24', strokeWidth:2*k, dash:[6*k,4*k], cornerRadius:3*k, listening:false }); uiLayer.add(mark); uiLayer.batchDraw(); }
  function placeBar(){
    const o=sel(); if(!o){ hideBar(); return; }
    if(!bar){ bar=document.createElement('div'); bar.id='opBar'; document.getElementById('stageWrap').appendChild(bar);
      bar.addEventListener('mousedown', e=>e.stopPropagation());
      bar.addEventListener('click', e=>{ const k=e.target.closest('[data-k]'); if(k){ A.setKind(k.dataset.k); return; }
        const b=e.target.closest('[data-a]'); if(b && A[b.dataset.a]) A[b.dataset.a](); }); 
      // the width typed in the toolbar: Enter or leaving the box sets it; Esc puts the old one back
      bar.addEventListener('keydown', e=>{ if(!e.target.matches('input.w')) return; e.stopPropagation();
        if(e.key==='Enter') e.target.blur(); else if(e.key==='Escape'){ e.target.dataset.cancel='1'; e.target.blur(); } });
      bar.addEventListener('focusout', e=>{ const i=e.target; if(!i.matches || !i.matches('input.w')) return;
        if(i.dataset.cancel){ delete i.dataset.cancel; placeBar(); return; }
        const ft=parseFt(i.value); if(isNaN(ft) || !(ft>0)){ showHint('Type a width, such as 4\'2" or 4.5', 1800); placeBar(); return; } A.width(ft*FT); }); }
    if(final()){ bar.innerHTML=`<span style="padding:2px 8px">Plan is final</span><button onclick="PlanStage.edit()">Edit plan</button>`; }
    else { const kd=kindOf(o);
      bar.innerHTML = (kd==='door' ? `<button data-a="flip" title="Flip which way it swings (F)">&#8645; Swing</button><button data-a="hinge" title="Hinge on the other side (H)">&#8644; Hinge</button><span class="sep"></span>` : '')
        + `<button data-a="narrower" title="Narrower ([)">&minus;</button><input class="w" value="${ftIn(o.getAttr('wpx')).replace(/"/g,'&quot;')}" title="Type a width (4'2&quot;, 4.5 or 50&quot;) and press Enter"><button data-a="wider" title="Wider (])">+</button><span class="sep"></span>`
        + `<span class="kinds" title="Door, sliding door, window or opening (T)">${KINDS.map(k=>`<button data-k="${k}" class="${kd===k?'on':''}">${k==='slide'?'Sliding door':KIND_NAME[k]}</button>`).join('')}</span><span class="sep"></span>`
        + (kd==='open' ? `<button data-a="whole" title="Open the whole wall between the two rooms">Whole wall</button><span class="sep"></span>` : '')
        + `<button class="del" data-a="remove" title="Delete (Del)">Delete</button>`; }
    // above the opening (above its top end on an up-and-down wall), kept inside the canvas
    const c=centre(o), up = H(o.getAttr('side')) ? c : { x:c.x, y:c.y-o.getAttr('wpx')/2 }, t=stage.getAbsoluteTransform().point(up);
    bar.style.display='flex'; const wrap=document.getElementById('stageWrap').getBoundingClientRect(), bw=bar.offsetWidth, bh=bar.offsetHeight;
    const x=Math.max(bw/2+8, Math.min(wrap.width-bw/2-8, t.x)), y=t.y-14 < bh+8 ? t.y+bh+28 : t.y-14;
    bar.style.left=x+'px'; bar.style.top=y+'px'; markSel();
  }
  const _select=window.selectNode;
  window.selectNode=function(n){ const r=_select.apply(this, arguments); placeBar(); return r; };
  stage.on('wheel.openings dragmove.openings', ()=>requestAnimationFrame(placeBar));
  window.addEventListener('resize', ()=>requestAnimationFrame(placeBar));
  // keys for the selected door or window
  window.addEventListener('keydown', e=>{
    const o=sel(); if(!o || final() || (e.target && /INPUT|TEXTAREA|SELECT/.test(e.target.tagName))) return;
    const h=H(o.getAttr('side')), k=e.key; let fn=null;
    if(k==='f'||k==='F') fn=A.flip; else if(k==='h'||k==='H') fn=A.hinge; else if(k==='t'||k==='T') fn=A.kind; else if(k==='['||k==='-') fn=A.narrower; else if(k===']'||k==='='||k==='+') fn=A.wider;
    else if((h && k==='ArrowLeft') || (!h && k==='ArrowUp')) fn=()=>A.nudge(-1); else if((h && k==='ArrowRight') || (!h && k==='ArrowDown')) fn=()=>A.nudge(1);
    if(fn){ fn(); e.preventDefault(); e.stopImmediatePropagation(); }
  }, true);

  /* ---------------- keep the halves paired whatever made them ---------------- */
  const _auto=window.autoOpenings;
  window.autoOpenings=function(){ const r=_auto.apply(this, arguments); relink(); return r; };
  // the rule-based doors leave alone two rooms an opening already joins (an open kitchen gets no door to the living)
  const _pair=window.addDoorPair;
  window.addDoorPair=function(A, sideA, nb){
    if(A && nb && (A.openings||[]).some(o=>isPassage(o) && o.getAttr('side')===sideA && (()=>{ const at=(H(sideA)?A.x():A.y())+o.getAttr('off'); return at>=nb.a-2 && at<=nb.b+2; })())) return;
    const r=_pair.apply(this, arguments); relink(); return r; };
  // nothing stands in an opening: the floor in front of it (3 ft, both sides) stays clear like a door's
  const _ko=window.furnitureKeepouts;
  window.furnitureKeepouts=function(){ const rects=_ko.apply(this, arguments), d=3*FT;
    layer.find('.room').forEach(r=>(r.openings||[]).filter(isPassage).forEach(o=>{ const s=o.getAttr('side'), c=o.getAttr('off'), w=o.getAttr('wpx'), x=r.x(), y=r.y(), rw=r.width(), rh=r.height();
      rects.push(s==='T' ? { x:x+c-w/2, y, w, h:d } : s==='B' ? { x:x+c-w/2, y:y+rh-d, w, h:d } : s==='L' ? { x, y:y+c-w/2, w:d, h:w } : { x:x+rw-d, y:y+c-w/2, w:d, h:w }); }));
    return rects; };

  /* ---------------- the Opening tool: an opening in a wall, no door ---------------- */
  // it is the Door tool's placing (ghost, snapping, other half) with no door in it; O picks it
  const _tool=window.setTool;
  window.setTool=function(t){
    placeOpen = t==='opening';
    const r=_tool.call(this, placeOpen ? 'door' : t);
    if(placeOpen){ document.querySelectorAll('.tool[data-tool]').forEach(b=>b.classList.toggle('on', b.dataset.tool==='opening')); showHint('Click on a wall to place an opening: a gap in the wall, no door', 1800); }
    if(t!=='door' && t!=='window' && t!=='opening'){ clearGhost(); if(hinted){ hideHint(); hinted=false; } }
    return r; };
  (function(){
    const win=document.querySelector('.tool[data-tool="window"]'); if(!win) return;
    const b=document.createElement('button'); b.className='tool'; b.dataset.tool='opening'; b.title='An opening in a wall, with no door (O)'; b.onclick=()=>setTool('opening');
    b.innerHTML='<svg viewBox="0 0 24 24" fill="none"><path d="M3 12h5M16 12h5M8 8v8M16 8v8" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/><path d="M9.5 12h5" stroke="currentColor" stroke-width="1.4" stroke-dasharray="1.6 1.6"/></svg>Opening';
    win.after(b);
  })();
  window.addEventListener('keydown', e=>{ if((e.key==='o'||e.key==='O') && !e.metaKey && !e.ctrlKey && !(e.target && /INPUT|TEXTAREA|SELECT/.test(e.target.tagName)) && !(e.target && e.target.isContentEditable)) setTool('opening'); });

  const st=document.createElement('style'); st.textContent=CSS; document.head.appendChild(st);
  relink();
})();
