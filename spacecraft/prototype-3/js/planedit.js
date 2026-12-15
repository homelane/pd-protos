/* ===================== SpaceCraft Canvas — precise plan editing =====================
   Fixing a traced plan by hand (the plan stage) needs rooms that land exactly on walls:
   - Snapping: a room's edge snaps to other rooms' walls, the traced walls, and the wall lines in the plan
     drawing itself (where the trace made no edge, e.g. a light partition); with nothing near, it moves in
     1 in steps. (The editor used to round every position and size to a 6 in grid, so a room never sat on
     a traced wall and sizes like 4'11" jumped to 5'.)
   - Resizing by a handle snaps the edge you drag the same way, and the size is kept as dropped. A handle
     on a wall the room shares moves that wall: the room next door follows.
   - Inside sizes: a traced room shows and takes its inside size, as plans print it (4'11" x 5'9"), the
     walls added from the plan's own wall thickness. Typing a size (or "Use" the printed size) moves the
     side that costs the plan least, never an outside wall if something else can move.
   - Dragging a wall between rooms moves it and resizes the rooms on both sides; it also snaps to the
     size each room's plan prints.
   - A room drawn over part of another cuts that space out of it; a leftover piece becomes its own room
     to name, or delete if it is a duct.
   Doors, windows and open edges follow. Only while the plan is a draft. Loaded after js/openings.js. */
(function(){
  const H = s => s==='T'||s==='B';
  const INCH = FT/12, MIN = MIN_FT*FT;
  const draft = () => !(window.PLAN_STATE && PLAN_STATE.status==='final');
  const rooms = () => layer.find('.room');
  const isOpen = o => !!(o && o.getAttr && o.getAttr('open') && !o.getAttr('passage'));   // an open edge; an opening placed by hand moves like a door
  const tolW = px => px/stage.scaleX();
  // free by default (PD, 13 Dec 2026: "when I'm altering an existing floor plan, I need complete free rein to even make the
  // smallest edit"): an edge goes where it is dragged, in quarter inches; holding Shift snaps it to walls, the drawing's
  // lines and the printed sizes, as it always did (10 screen px reached a foot at 35%, so walls moved in jumps)
  const fine = v => Math.round(v/(INCH/4))*(INCH/4);
  let shiftHeld=false;
  ['keydown','keyup'].forEach(t=>window.addEventListener(t, e=>{ shiftHeld=!!e.shiftKey; }, true));
  ['pointerdown','pointermove'].forEach(t=>window.addEventListener(t, e=>{ shiftHeld=!!e.shiftKey; }, true));
  const snapping = () => shiftHeld;
  const ftIn = ft => { let w=Math.floor(ft+1e-6), i=Math.round((ft-w)*12); if(i===12){ w++; i=0; } return i ? `${w}'${i}"` : `${w}'`; };

  /* ---------------- what a room edge snaps to ---------------- */
  function lines(except){
    const xs=[], ys=[];
    rooms().forEach(r=>{ if(except && except.includes(r)) return; const x=r.x(), y=r.y(), w=r.width(), h=r.height();
      xs.push({ v:x, lo:y, hi:y+h, kind:'room' }, { v:x+w, lo:y, hi:y+h, kind:'room' }); ys.push({ v:y, lo:x, hi:x+w, kind:'room' }, { v:y+h, lo:x, hi:x+w, kind:'room' }); });
    if(window.PlanTrace && PlanTrace.wallLines){ const t=PlanTrace.wallLines(); t.xs.forEach(l=>xs.push(Object.assign({ kind:'plan' }, l))); t.ys.forEach(l=>ys.push(Object.assign({ kind:'plan' }, l))); }
    return { xs, ys };
  }
  // the line an edge snaps to (vertical edge at v spanning lo..hi), or null: walls running alongside win,
  // then any wall line it lines up with, then the wall lines of the drawing
  function snapEdge(vertical, v, lo, hi, except, extra){
    if(!snapping()) return null;
    const tol=tolW(10), L=lines(except), list=(vertical?L.xs:L.ys).concat(extra||[]); let best=null;
    list.forEach(l=>{ const d=Math.abs(l.v-v); if(d>tol) return; const along=Math.min(hi,l.hi)-Math.max(lo,l.lo);
      if(l.kind!=='room' && l.kind!=='printed' && along<=0) return;
      const score=d - (along>0 ? tol*0.6 : 0) - (l.kind==='printed' ? tol : 0);
      if(!best || score<best.score) best={ v:l.v, score, kind:l.kind }; });
    if(!best && window.PlanTrace && PlanTrace.snapInk){ const ink=PlanTrace.snapInk(vertical, v, lo, hi, tol); if(ink!=null) best={ v:ink, kind:'ink' }; }
    return best;
  }
  window.PlanEdit = { snapLine:(vertical, v, lo, hi, except)=>{ const s=snapEdge(vertical, v, lo, hi, except); return s ? s.v : fine(v); } };

  /* ---------------- inside sizes ---------------- */
  // half the wall on one side of a room, in feet: the plan's own walls when it was traced
  function halfWall(room, side){
    const outside=!neighborsAll(room).some(n=>n.side===side), w=window.PlanTrace && PlanTrace.wallFt && PlanTrace.wallFt();
    if(w) return (outside ? w.outer : w.inner)/2;
    return outside ? 0.375 : 0.2;
  }
  const insideMode = r => !!(r && (r.getAttr('traced') || r.getAttr('printed')));
  const insideFt = r => [ r.width()/FT-halfWall(r,'L')-halfWall(r,'R'), r.height()/FT-halfWall(r,'T')-halfWall(r,'B') ];
  window.PlanEdit.insideFt = insideFt;
  // half the wall on a room's side (no side: half an inside wall), for the plan check's splits
  window.PlanEdit.halfWall = (room, side) => { if(side) return halfWall(room, side); const w=window.PlanTrace && PlanTrace.wallFt && PlanTrace.wallFt(); return w ? w.inner/2 : 0.2; };
  const _urd=window.updateRoomDims;
  window.updateRoomDims=function(){
    const r=_urd.apply(this, arguments); const room=selected;
    if(!room || !room.hasName || !room.hasName('room') || !insideMode(room)) return r;
    const [iw,ih]=insideFt(room), s=stage.scaleX();
    dimW.getText().text(ftIn(iw)+' inside'); dimH.getText().text(ftIn(ih)+' inside');
    dimW.position({ x:room.x()+room.width()/2 - dimW.width()/(2*s), y:room.y() - 26/s });
    dimH.position({ x:room.x() - dimH.width()/s - 12/s, y:room.y()+room.height()/2 - dimH.height()/(2*s) });
    return r;
  };
  window.openRoomDimEditor=function(which){
    if(!selected || !selected.hasName('room')) return; if(!draft()) return showHint('The plan is final. Edit it from "Final plan" at the top.', 2600);
    const r=selected, s=stage.scaleX(), label = which==='w' ? dimW : dimH, [iw,ih]=insideFt(r);
    const val = insideMode(r) ? ftIn(which==='w'?iw:ih) : ftStr(which==='w' ? r.width() : r.height());
    showFloatInput(stage.x()+label.x()*s, stage.y()+label.y()*s, val, v=>applyRoomDim(which, v));
  };
  // does a room's side sit on a wall (another room or a traced wall)?
  function tied(r, side){ const v = side==='L'?r.x():side==='R'?r.x()+r.width():side==='T'?r.y():r.y()+r.height(), vertical=!H(side);
    const lo=vertical?r.y():r.x(), hi=lo+(vertical?r.height():r.width()), L=lines([r]);
    return (vertical?L.xs:L.ys).some(l=>Math.abs(l.v-v)<2 && Math.min(hi,l.hi)-Math.max(lo,l.lo)>FT); }
  // move a room's origin without moving its doors and windows
  function shiftOrigin(r, dx, dy){ (r.openings||[]).forEach(o=>{ const s=o.getAttr('side'); if(H(s) && dx) o.setAttr('off', o.getAttr('off')-dx); if(!H(s) && dy) o.setAttr('off', o.getAttr('off')-dy); }); }

  /* ---------------- a wall between rooms ---------------- */
  // the rooms on each side of the line at v (vertical: x=v), grown from the given ones along the line for as
  // long as rooms face each other across it. A wall runs on past the rooms you started from: moving the
  // kitchen's wall moves it for the utility and the duct beside it alike, so no gap or overlap opens up.
  const spanOf = (r, vertical) => vertical ? [r.y(), r.y()+r.height()] : [r.x(), r.x()+r.width()];
  const startOf = (r, vertical) => vertical ? r.x() : r.y();
  const endOf = (r, vertical) => vertical ? r.x()+r.width() : r.y()+r.height();
  function wallAt(vertical, v, before, after){
    const face=(a,b)=>{ const [a0,a1]=spanOf(a,vertical), [b0,b1]=spanOf(b,vertical); return Math.min(a1,b1)-Math.max(a0,b0) > FT/4; };
    const B=new Set(before), A=new Set(after); let grew=true;
    while(grew){ grew=false;
      rooms().forEach(r=>{
        if(!B.has(r) && !A.has(r) && Math.abs(endOf(r,vertical)-v)<2 && [...A].some(a=>face(r,a))){ B.add(r); grew=true; }
        if(!A.has(r) && !B.has(r) && Math.abs(startOf(r,vertical)-v)<2 && [...B].some(b=>face(r,b))){ A.add(r); grew=true; } }); }
    return { before:[...B], after:[...A] };
  }
  // put the wall at v: rooms before it end there, rooms after it start there
  function setWall(vertical, v, w){
    w.before.forEach(r=>{ if(vertical) r.width(v-r.x()); else r.height(v-r.y()); });
    w.after.forEach(r=>{ const end=endOf(r,vertical), cur=startOf(r,vertical);
      shiftOrigin(r, vertical?v-cur:0, vertical?0:v-cur); if(vertical){ r.x(v); r.width(end-v); } else { r.y(v); r.height(end-v); } });
  }
  const sizeOf = (r, vertical) => insideMode(r) ? insideFt(r)[vertical?0:1] : (vertical?r.width():r.height())/FT;
  const say = (r, vertical) => `${r.getAttr('roomLabel')||'Room'} ${ftIn(sizeOf(r, vertical))}${insideMode(r)?' inside':''}`;
  // how far a room is from the size its plan prints, along one direction (the printed size turned to fit the room)
  const offPrinted = (r, vertical, ft) => { const p=printedFit(r); return p ? Math.abs(ft-p[vertical?0:1]) : 0; };

  // typing a size: the room grows or shrinks on one side, whichever costs the plan least:
  // - a side shared with other rooms moves the wall between them, and the rooms there give or take the space.
  //   Preferred when that brings them nearer their printed sizes; each further room the wall runs past costs more;
  // - a loose side of a hand-drawn room moves freely;
  // - shrinking away from a shared wall leaves the strip between as its own room ("Leftover": name it, or
  //   delete it if it is a duct), e.g. a utility printed shallower than the kitchen beside it;
  // - an outside wall moves only when nothing else can.
  const isLeftover = o => !!o.getAttr('leftover') && /^Leftover/.test(o.getAttr('roomLabel')||'');   // until it is named
  const faces = (o, r, vertical) => { const [a0,a1]=spanOf(o,vertical), [b0,b1]=spanOf(r,vertical); return Math.min(a1,b1)-Math.max(a0,b0) > FT/4; };
  function dropRoom(o){ (o.openings||[]).forEach(q=>q.destroy()); if(o.wallsGroup) o.wallsGroup.destroy(); if(o.labelNode) o.labelNode.destroy(); o.destroy(); }
  // the strip from..to beside a room that shrank away from a wall: a leftover room (or the one already there, widened)
  function leftoverAt(r, vertical, atEnd, from, to){
    const [lo,hi]=spanOf(r,vertical);
    const old=rooms().find(o=>o!==r && isLeftover(o) && Math.abs((atEnd?startOf(o,vertical):endOf(o,vertical))-(atEnd?to:from))<2 && Math.abs(spanOf(o,vertical)[0]-lo)<2 && Math.abs(spanOf(o,vertical)[1]-hi)<2);
    if(old){ setWall(vertical, atEnd?from:to, atEnd ? { before:[], after:[old] } : { before:[old], after:[] }); return old; }
    const n = vertical ? makeRoom(from, lo, to-from, hi-lo, 'Leftover') : makeRoom(lo, from, hi-lo, to-from, 'Leftover');
    n.setAttrs({ rtype:'room', traced:!!r.getAttr('traced'), leftover:true }); return n;
  }
  window.applyRoomDim=function(which, val){
    const r=selected; if(!r || !r.hasName('room')) return;
    if(!draft()){ showHint('The plan is final. Edit it from "Final plan" at the top.', 2600); renderProps(); return; }
    const ft=parseFt(val); if(isNaN(ft)){ renderProps(); return; }
    const vertical = which==='w', s0 = vertical?'L':'T', s1 = vertical?'R':'B';
    const add = insideMode(r) ? halfWall(r,s0)+halfWall(r,s1) : 0, size = Math.max(MIN, (ft+add)*FT);
    const a=startOf(r,vertical), b=endOf(r,vertical), grow = size>b-a;
    if(Math.abs(size-(b-a))<0.5){ renderProps(); return; }
    const alone = atEnd => ({ before: atEnd?[r]:[], after: atEnd?[]:[r] });
    const plans=[];
    [s1, s0].forEach(side=>{
      const atEnd = side===s1, v = atEnd ? a+size : b-size, move = atEnd ? v-b : v-a;
      const w = atEnd ? wallAt(vertical, b, [r], []) : wallAt(vertical, a, [], [r]);
      const others = atEnd ? w.after : w.before;
      // nothing beyond: on a traced plan (or on a wall line) that is an outside wall
      if(!others.length){ plans.push({ side, v, w:alone(atEnd), others, cost: tied(r, side) || insideMode(r) ? 5 : 0.5 }); return; }
      // the wall moves; a leftover strip may close up entirely
      const keeps = o => isLeftover(o) ? true : (w.before.includes(o) ? v-startOf(o,vertical)>=MIN : endOf(o,vertical)-v>=MIN);
      const inRange = w.before.every(o=>v>startOf(o,vertical)-0.5) && w.after.every(o=>v<endOf(o,vertical)+0.5);
      if(inRange && w.before.concat(w.after).every(keeps)){
        let cost = others.reduce((c,o)=>{ if(isLeftover(o)) return c-0.2; const now=sizeOf(o,vertical), next=now-(atEnd?1:-1)*move/FT; return c+offPrinted(o,vertical,next)-offPrinted(o,vertical,now); }, 0);
        cost += Math.max(0, w.before.concat(w.after).filter(o=>!isLeftover(o)).length-1-others.filter(o=>faces(o,r,vertical) && !isLeftover(o)).length);   // each further room it disturbs
        const [r0,r1]=spanOf(r,vertical), shared=others.reduce((t,o)=>{ const [o0,o1]=spanOf(o,vertical); return t+Math.max(0, Math.min(r1,o1)-Math.max(r0,o0)); }, 0);
        if(shared < (r1-r0)/2) cost += 0.5;                                                      // a wall it only touches at a corner
        plans.push({ side, v, w, others, cost });
      }
      if(!grow) plans.push({ side, v, w:alone(atEnd), others:[], cost: Math.abs(move)>=MIN ? 1 : 3, gap:{ atEnd, from:atEnd?v:a, to:atEnd?b:v } });   // a sliver only as a last resort
    });
    plans.sort((p,q)=>p.cost-q.cost);
    if(!plans.length){ showHint(`That leaves a room next door under ${MIN_FT} ft. Make it smaller first.`, 3000); renderProps(); return; }
    const p=plans[0]; setWall(vertical, p.v, p.w);
    const moved=p.w.before.concat(p.w.after);
    // a leftover strip that closed up goes; a new gap becomes a leftover room (or widens the one already there)
    const gone=moved.filter(o=>o!==r && isLeftover(o) && (vertical?o.width():o.height())<FT/2);
    gone.forEach(o=>{ moved.splice(moved.indexOf(o),1); dropRoom(o); });
    let left=null;
    if(p.gap){ left=leftoverAt(r, vertical, p.gap.atEnd, p.gap.from, p.gap.to); moved.push(left); }
    settle(moved); tr.forceUpdate(); updateSelLabel(); renderProps(); if(window.PlanStage) PlanStage.render();
    const told=[r].concat(p.others.filter(o=>!gone.includes(o)));
    showHint(told.map(o=>say(o,vertical)).join(' · ') + (gone.length ? '. The leftover strip closed up' : '')
      + (left ? `. The strip beside it is left over: name it, or delete it if it is a duct.` : ''), left ? 5000 : 3200);
  };
  // the room panel's Width and Depth: inside sizes for a traced room
  const _rp=window.roomProps;
  window.roomProps=function(room){ let h=_rp.apply(this, arguments); if(!insideMode(room)) return h; const [iw,ih]=insideFt(room);
    h=h.replace(/<span class="k">Width<\/span><input class="pf" value="[^"]*"/, `<span class="k">Width inside</span><input class="pf" value="${ftIn(iw).replace(/"/g,'&quot;')}"`)
       .replace(/<span class="k">Depth<\/span><input class="pf" value="[^"]*"/, `<span class="k">Depth inside</span><input class="pf" value="${ftIn(ih).replace(/"/g,'&quot;')}"`);
    const want=printedFit(room);
    if(want && (Math.abs(want[0]-iw)>1/24 || Math.abs(want[1]-ih)>1/24))
      h=h.replace(/(<span class="k">Depth inside<\/span>[^\n]*\n?)/, `$1<div class="prop-row"><span class="k">Plan prints</span><span style="display:flex;gap:8px;align-items:center"><b>${ftIn(want[0])} x ${ftIn(want[1])}</b><button class="btn" style="padding:3px 10px;font-size:12px" onclick="PlanEdit.usePrinted()">Use</button></span></div>`);
    return h; };
  // the printed size, turned to match the room (width x depth)
  function printedFit(r){ const p=r && r.getAttr('printed'); if(!p || !(p.w>0) || !(p.d>0)) return null; const [iw,ih]=insideFt(r);
    return Math.abs(iw-p.w)+Math.abs(ih-p.d) <= Math.abs(iw-p.d)+Math.abs(ih-p.w) ? [p.w, p.d] : [p.d, p.w]; }
  // (twice over: moving one side can change which walls are outside walls, and so the inside size of the other)
  // one edge of a room to a line (px): the plan check's Line them up (PD, 13 Dec 2026: walls that don't fully overlap draw a
  // thicker wall); the room keeps its other three edges and its doors and windows where they were on the wall
  window.PlanEdit.setEdge=function(r, side, v){ if(!r) return;
    if(side==='L'){ const d=v-r.x(); shiftOrigin(r, d, 0); r.x(v); r.width(r.width()-d); }
    else if(side==='T'){ const d=v-r.y(); shiftOrigin(r, 0, d); r.y(v); r.height(r.height()-d); }
    else if(side==='R') r.width(v-r.x()); else r.height(v-r.y());
    refresh(r); reopen(r.getAttr('group')); };
  window.PlanEdit.usePrinted=function(){ const r=selected, want=printedFit(r); if(!want) return;
    for(let pass=0; pass<2 && selected===r; pass++){ const [iw,ih]=insideFt(r);
      if(Math.abs(iw-want[0])>1/24) applyRoomDim('w', ftIn(want[0]));
      if(selected===r && Math.abs(insideFt(r)[1]-want[1])>1/24) applyRoomDim('h', ftIn(want[1])); } };

  /* ---------------- after a room changes: walls, doors, open edges ---------------- */
  function refresh(r){ clampOpenings(r); layoutOpenings(r); renderWalls(r); positionRoomLabel(r); }
  function reopen(group){
    if(!group || !window.PlanTrace || !PlanTrace.openEdge) return;
    const rs=rooms().filter(r=>r.getAttr('group')===group);
    rs.forEach(r=>{ (r.openings||[]).filter(isOpen).forEach(o=>o.destroy()); r.openings=(r.openings||[]).filter(o=>!isOpen(o)); });
    const eps=2, minOpen=3*FT;
    for(let i=0;i<rs.length;i++) for(let j=i+1;j<rs.length;j++){ const A=rs[i], B=rs[j];
      const ax0=A.x(), ax1=A.x()+A.width(), ay0=A.y(), ay1=A.y()+A.height(), bx0=B.x(), bx1=B.x()+B.width(), by0=B.y(), by1=B.y()+B.height();
      const vy=[Math.max(ay0,by0), Math.min(ay1,by1)], hx=[Math.max(ax0,bx0), Math.min(ax1,bx1)];
      if(Math.abs(ax1-bx0)<eps && vy[1]-vy[0]>=minOpen){ PlanTrace.openEdge(A,'R',vy[0],vy[1]); PlanTrace.openEdge(B,'L',vy[0],vy[1]); }
      else if(Math.abs(bx1-ax0)<eps && vy[1]-vy[0]>=minOpen){ PlanTrace.openEdge(B,'R',vy[0],vy[1]); PlanTrace.openEdge(A,'L',vy[0],vy[1]); }
      else if(Math.abs(ay1-by0)<eps && hx[1]-hx[0]>=minOpen){ PlanTrace.openEdge(A,'B',hx[0],hx[1]); PlanTrace.openEdge(B,'T',hx[0],hx[1]); }
      else if(Math.abs(by1-ay0)<eps && hx[1]-hx[0]>=minOpen){ PlanTrace.openEdge(B,'B',hx[0],hx[1]); PlanTrace.openEdge(A,'T',hx[0],hx[1]); } }
    rs.forEach(r=>renderWalls(r));
  }
  // a set of rooms has settled: their walls, doors (and the other halves next door) and open edges
  function settle(rs){
    rs.forEach(refresh);
    const near=new Set(rs); rs.forEach(r=>neighborsAll(r).forEach(n=>near.add(n.node)));
    if(window.Openings && Openings.resyncRoom) near.forEach(r=>Openings.resyncRoom(r));
    new Set(rs.map(r=>r.getAttr('group')).filter(Boolean)).forEach(reopen);
    near.forEach(r=>renderWalls(r));
    restackFloor(); updateSummary(); layer.batchDraw();
  }

  /* ---------------- moving and resizing a room ---------------- */
  function guides(gx, gy){ drawSnapGuides({ gx, gy }); }
  function onDrag(room){
    const x=room.x(), y=room.y(), w=room.width(), h=room.height(), ex=[room];
    const l=snapEdge(true, x, y, y+h, ex), r=snapEdge(true, x+w, y, y+h, ex), t=snapEdge(false, y, x, x+w, ex), b=snapEdge(false, y+h, x, x+w, ex);
    let nx=fine(x), ny=fine(y), gx=null, gy=null;
    if(l && (!r || Math.abs(l.v-x)<=Math.abs(r.v-x-w))){ nx=l.v; gx=l.v; } else if(r){ nx=r.v-w; gx=r.v; }
    if(t && (!b || Math.abs(t.v-y)<=Math.abs(b.v-y-h))){ ny=t.v; gy=t.v; } else if(b){ ny=b.v-h; gy=b.v; }
    room.position({ x:nx, y:ny }); guides(gx, gy); refresh(room); updateSelLabel();
  }
  // A handle on a wall the room shares moves that wall: the room next door follows (the kitchen shrinks as the
  // utility grows). Not when the wall runs on past several rooms: then the room alone changes, and a strip it
  // leaves behind becomes a leftover room.
  let tstart=null;
  const SIDES=['L','R','T','B'];
  function startHandles(room){
    const t={ x:room.x(), y:room.y(), offs:new Map((room.openings||[]).map(o=>[o, o.getAttr('off')])), walls:{}, orig:new Map(), pf:printedFit(room), hw:Object.fromEntries(SIDES.map(sd=>[sd, halfWall(room, sd)])) };   // the walls as they were: a strip left over keeps them
    SIDES.forEach(side=>{ const vertical=!H(side), atEnd=side==='R'||side==='B', v=atEnd?endOf(room,vertical):startOf(room,vertical);
      const w = atEnd ? wallAt(vertical, v, [room], []) : wallAt(vertical, v, [], [room]), others = atEnd ? w.after : w.before;
      const follow = others.length>0 && w.before.concat(w.after).filter(o=>o!==room && !isLeftover(o)).length<=2;
      t.walls[side]={ vertical, atEnd, v0:v, w, others, follow };
      if(follow) w.before.concat(w.after).forEach(o=>{ if(o!==room && !t.orig.has(o)) t.orig.set(o, { s:{ true:startOf(o,true), false:startOf(o,false) }, e:{ true:endOf(o,true), false:endOf(o,false) }, offs:new Map((o.openings||[]).map(q=>[q, q.getAttr('off')])) }); }); });
    return t;
  }
  // the rooms on a following wall, put to the wall's new place v
  function follow(t, side, v){ const W=t.walls[side], vertical=W.vertical;
    W.w.before.forEach(o=>{ if(!t.orig.has(o)) return; const g=t.orig.get(o); if(vertical) o.width(v-g.s[true]); else o.height(v-g.s[false]); refresh(o); });
    W.w.after.forEach(o=>{ if(!t.orig.has(o)) return; const g=t.orig.get(o), d=v-g.s[vertical];
      (o.openings||[]).forEach(q=>{ const s=q.getAttr('side'), o0=g.offs.get(q); if(o0!=null && H(s)===vertical) q.setAttr('off', o0-d); });
      if(vertical){ o.x(v); o.width(g.e[true]-v); } else { o.y(v); o.height(g.e[false]-v); } refresh(o); });
  }
  function wire(room){
    room.off('dragmove'); room.off('dragend'); room.off('transformstart'); room.off('transform'); room.off('transformend');
    room.on('dragmove', ()=>onDrag(room));
    room.on('dragend', ()=>{ clearSnapGuides(); settle([room]); updateSelLabel(); });
    room.on('transformstart', ()=>{ tstart=startHandles(room); });
    room.on('transform', ()=>{
      room.setAttrs({ width:Math.max(MIN, room.width()*room.scaleX()), height:Math.max(MIN, room.height()*room.scaleY()), scaleX:1, scaleY:1 });
      if(tstart){ const dx=room.x()-tstart.x, dy=room.y()-tstart.y;                 // doors stay where they are on the wall
        (room.openings||[]).forEach(o=>{ const s=o.getAttr('side'), o0=tstart.offs.get(o); if(o0==null) return; o.setAttr('off', H(s) ? o0-dx : o0-dy); });
        SIDES.forEach(side=>{ const W=tstart.walls[side]; if(!W.follow) return; const v=W.atEnd?endOf(room,W.vertical):startOf(room,W.vertical); if(Math.abs(v-W.v0)>0.01) follow(tstart, side, v); }); }
      refresh(room); updateSelLabel(); });
    room.on('transformend', ()=>{
      const t=tstart; tstart=null; if(!t){ settle([room]); updateSelLabel(); return; }
      const moved=[room].concat([...t.orig.keys()]);
      // a leftover strip that closed up goes; a strip opened away from a wall that didn't follow becomes one
      moved.slice().forEach(o=>{ if(o!==room && isLeftover(o) && Math.min(o.width(), o.height())<FT/2){ moved.splice(moved.indexOf(o),1); dropRoom(o); } });
      SIDES.forEach(side=>{ const W=t.walls[side]; if(W.follow || !W.others.length) return; const v=W.atEnd?endOf(room,W.vertical):startOf(room,W.vertical);
        if(W.atEnd ? W.v0-v>=FT : v-W.v0>=FT) moved.push(W.atEnd ? leftoverAt(room, W.vertical, true, v, W.v0) : leftoverAt(room, W.vertical, false, W.v0, v)); });
      settle(moved.filter(o=>o.getLayer())); updateSelLabel(); renderProps(); if(window.PlanStage) PlanStage.render(); });
  }
  rooms().forEach(wire);
  // the handles: the edge being dragged snaps (to walls, the drawing, and the printed size of this room or of
  // the room that follows); every room on a following wall keeps its minimum size; nothing is rounded afterwards
  tr.boundBoxFunc((oldBox, newBox)=>{
    const n=tr.nodes()[0]; if(!n || !n.hasName || !n.hasName('room') || Math.abs(newBox.rotation||0)>0.001) return newBox;
    const s=stage.scaleX(), sx=stage.x(), sy=stage.y(), X=v=>(v-sx)/s, Y=v=>(v-sy)/s;
    let L=X(newBox.x), T=Y(newBox.y), R=X(newBox.x+newBox.width), B=Y(newBox.y+newBox.height);
    const oL=X(oldBox.x), oT=Y(oldBox.y), oR=X(oldBox.x+oldBox.width), oB=Y(oldBox.y+oldBox.height);
    const t=tstart, ex=[n].concat(t ? [...t.orig.keys()] : []);
    const pf=t ? t.pf : printedFit(n);
    const hw=sd=>t ? t.hw[sd] : halfWall(n, sd);
    const sizeLine=(vertical, from, sign)=>{ if(!pf) return []; const add=vertical ? hw('L')+hw('R') : hw('T')+hw('B');
      return [{ v:from+sign*(pf[vertical?0:1]+add)*FT, lo:-1e9, hi:1e9, kind:'printed' }]; };
    // the printed size of each room that follows, measured from its far wall
    const theirs=side=>{ const W=t && t.walls[side]; if(!W || !W.follow) return []; const vertical=W.vertical;
      return W.others.map(o=>{ const p=printedFit(o); if(!p) return null; const g=t.orig.get(o), add=vertical ? halfWall(o,'L')+halfWall(o,'R') : halfWall(o,'T')+halfWall(o,'B');
        return { v: W.atEnd ? g.e[vertical]-(p[vertical?0:1]+add)*FT : g.s[vertical]+(p[vertical?0:1]+add)*FT, lo:-1e9, hi:1e9, kind:'printed' }; }).filter(Boolean); };
    // how far a following wall may go: every room on it keeps its minimum (a leftover strip may close up)
    const clampSide=(side, v)=>{ const W=t && t.walls[side]; if(!W || !W.follow) return v;
      W.w.before.forEach(o=>{ if(o===n || !t.orig.has(o)) return; const g=t.orig.get(o); v=Math.max(v, g.s[W.vertical]+(isLeftover(o)?0:MIN)); });
      W.w.after.forEach(o=>{ if(o===n || !t.orig.has(o)) return; const g=t.orig.get(o); v=Math.min(v, g.e[W.vertical]-(isLeftover(o)?0:MIN)); });
      return v; };
    let hint='';
    const edge=(side, v, vertical, lo, hi, from, sign)=>{ const t2=snapEdge(vertical, v, lo, hi, ex, sizeLine(vertical, from, sign).concat(theirs(side)));
      if(t2 && t2.kind==='printed'){ hint='printed size'; } return clampSide(side, t2 ? t2.v : fine(v)); };
    if(Math.abs(L-oL)>0.01) L=edge('L', L, true, T, B, R, -1);
    if(Math.abs(R-oR)>0.01) R=edge('R', R, true, T, B, L, 1);
    if(Math.abs(T-oT)>0.01) T=edge('T', T, false, L, R, B, -1);
    if(Math.abs(B-oB)>0.01) B=edge('B', B, false, L, R, T, 1);
    if(R-L<MIN || B-T<MIN) return oldBox;
    if(insideMode(n)){ const iw=(R-L)/FT-hw('L')-hw('R'), ih=(B-T)/FT-hw('T')-hw('B');
      const fol=t ? SIDES.filter(sd=>t.walls[sd].follow && (sd==='L'?Math.abs(L-oL)>0.01:sd==='R'?Math.abs(R-oR)>0.01:sd==='T'?Math.abs(T-oT)>0.01:Math.abs(B-oB)>0.01)).flatMap(sd=>t.walls[sd].others.filter(o=>!isLeftover(o))) : [];
      showHint(`${ftIn(iw)} x ${ftIn(ih)} inside${fol.length?' · '+[...new Set(fol)].map(o=>(o.getAttr('roomLabel')||'Room')+' follows').join(', '):''}${hint?' · '+hint:''}`, 1200); }
    return { x:L*s+sx, y:T*s+sy, width:(R-L)*s, height:(B-T)*s, rotation:0 };
  });

  /* ---------------- dragging a wall: the rooms on both sides follow ---------------- */
  let hover=null, wdrag=null;
  const overAnchor = () => { const p=stage.getPointerPosition(); const n=p && stage.getIntersection(p); return !!(n && n.getParent && n.getParent()===tr); };
  function release(){ if(hover){ hover.locked.forEach(([r,d])=>r.draggable(d)); hover=null; stage.container().style.cursor='default'; } }
  function findWall(p){
    const tol=tolW(6), out=[];
    rooms().forEach(r=>{ const x=r.x(), y=r.y(), w=r.width(), h=r.height();
      if(p.y>y+tol && p.y<y+h-tol){ if(Math.abs(p.x-x)<tol) out.push({ r, side:'L', v:x }); if(Math.abs(p.x-x-w)<tol) out.push({ r, side:'R', v:x+w }); }
      if(p.x>x+tol && p.x<x+w-tol){ if(Math.abs(p.y-y)<tol) out.push({ r, side:'T', v:y }); if(Math.abs(p.y-y-h)<tol) out.push({ r, side:'B', v:y+h }); } });
    if(!out.length) return null;
    const vertical=!H(out[0].side), v=out[0].v, at=vertical?p.y:p.x;
    // not on a door or window: those drag themselves
    const onOpening=layer.find('.opening').some(o=>{ if(isOpen(o)) return false; const s=o.getAttr('side'); if(H(s)===vertical) return false; const c=openingPos(o.room, s, o.getAttr('off')), w=o.getAttr('wpx');
      return Math.abs((vertical?c.x:c.y)-v)<tol*2 && Math.abs((vertical?c.y:c.x)-at)<w/2+tol; });
    if(onOpening) return null;
    const same=out.filter(e=>(!H(e.side))===vertical && Math.abs(e.v-v)<2);
    return Object.assign({ vertical, v }, wallAt(vertical, v, same.filter(e=>e.side==='R'||e.side==='B').map(e=>e.r), same.filter(e=>e.side==='L'||e.side==='T').map(e=>e.r)));
  }
  // the wall under the pointer, ready to drag (the rooms on it stop dragging as rooms)
  function arm(){
    if(tool!=='select' || panning || !draft() || overAnchor() || window.__splitting){ release(); return null; }
    // a door, window or opening under the pointer takes the click: the wall it sits in is dragged from elsewhere along it
    const pp=stage.getPointerPosition(), over=pp && stage.getIntersection(pp);
    if(over && over.findAncestor && over.findAncestor('.opening', true)){ release(); return null; }
    const w=findWall(worldPointer());
    if(!w){ release(); return null; }
    if(!hover || hover.v!==w.v || hover.vertical!==w.vertical){ release();
      const all=w.before.concat(w.after); hover=Object.assign({ locked:all.map(r=>[r, r.draggable()]) }, w); all.forEach(r=>r.draggable(false)); }
    stage.container().style.cursor = w.vertical ? 'col-resize' : 'row-resize';
    return hover;
  }
  stage.on('mousemove.planedit', ()=>{ if(wdrag){ moveWall(); return; } arm(); });
  // (a press straight onto a wall, with no hover first, takes the wall too, not the room under it)
  stage.on('mousedown.planedit', ()=>{ if(!draft() || !(hover || arm())) return;
    wdrag=Object.assign({ orig:new Map(hover.before.concat(hover.after).map(r=>[r,{ x:r.x(), y:r.y(), w:r.width(), h:r.height() }])) }, hover); });
  function moveWall(){
    const p=worldPointer(), d=wdrag, vertical=d.vertical, all=d.before.concat(d.after);
    const lo=Math.min(...all.map(r=>vertical?d.orig.get(r).y:d.orig.get(r).x)), hi=Math.max(...all.map(r=>{ const o=d.orig.get(r); return vertical?o.y+o.h:o.x+o.w; }));
    // the size each room's plan prints, as places to stop
    const extra=[]; all.forEach(r=>{ const pr=r.getAttr('printed'), o=d.orig.get(r); if(!pr || !(pr.w>0)) return;
      const fixed = d.before.includes(r) ? (vertical?o.x:o.y) : (vertical?o.x+o.w:o.y+o.h), sign = d.before.includes(r) ? 1 : -1, add=vertical ? halfWall(r,'L')+halfWall(r,'R') : halfWall(r,'T')+halfWall(r,'B');
      [pr.w, pr.d].forEach(f=>extra.push({ v:fixed+sign*(f+add)*FT, lo:-1e9, hi:1e9, kind:'printed' })); });
    const t=snapEdge(vertical, vertical?p.x:p.y, lo, hi, all, extra); let v=t ? t.v : fine(vertical?p.x:p.y);
    // every room keeps its minimum size
    d.before.forEach(r=>{ const o=d.orig.get(r); v=Math.max(v, (vertical?o.x:o.y)+MIN); });
    d.after.forEach(r=>{ const o=d.orig.get(r); v=Math.min(v, (vertical?o.x+o.w:o.y+o.h)-MIN); });
    d.before.forEach(r=>{ const o=d.orig.get(r); if(vertical) r.width(v-o.x); else r.height(v-o.y); refresh(r); });
    d.after.forEach(r=>{ const o=d.orig.get(r), cur=vertical?r.x():r.y(), end=vertical?o.x+o.w:o.y+o.h;
      shiftOrigin(r, vertical?v-cur:0, vertical?0:v-cur); if(vertical){ r.x(v); r.width(end-v); } else { r.y(v); r.height(end-v); } refresh(r); });
    if(vertical) guides(v, null); else guides(null, v);
    showHint(all.map(r=>say(r, vertical)).join(' · ')+(t&&t.kind==='printed'?' · printed size':t&&t.kind!=='room'?' · on the drawing':'')+(snapping()?'':' · hold Shift to snap'));
    if(selected && selected.hasName && selected.hasName('room')) tr.forceUpdate();
    updateSelLabel(); layer.batchDraw();
  }
  window.addEventListener('mouseup', ()=>{ if(!wdrag) return; const all=wdrag.before.concat(wdrag.after); wdrag=null; clearSnapGuides(); hideHint(); settle(all); if(window.PlanStage) PlanStage.render(); });

  /* ---------------- drawing a room: snap it, and cut it out of the room it was drawn over ---------------- */
  const _mk=window.makeRoom;
  window.makeRoom=function(x, y, w, h, label){
    const drawn = tool==='room';
    const r=_mk.apply(this, arguments); wire(r);
    if(drawn) setTimeout(()=>placeDrawn(r), 0);
    return r;
  };
  function placeDrawn(r){
    // edges onto the walls near them
    const ex=[r]; let L=r.x(), T=r.y(), R=L+r.width(), B=T+r.height();
    const sl=snapEdge(true,L,T,B,ex), sr=snapEdge(true,R,T,B,ex), st=snapEdge(false,T,L,R,ex), sb=snapEdge(false,B,L,R,ex);
    if(sl) L=sl.v; if(sr) R=sr.v; if(st) T=st.v; if(sb) B=sb.v;
    if(R-L>=MIN && B-T>=MIN){ r.position({ x:L, y:T }); r.width(R-L); r.height(B-T); }
    const made=[r], cut=[];
    rooms().forEach(o=>{ if(o===r) return;
      const ox=o.x(), oy=o.y(), ow=o.width(), oh=o.height(), e=3;
      const ix=Math.min(R,ox+ow)-Math.max(L,ox), iy=Math.min(B,oy+oh)-Math.max(T,oy); if(ix<=e || iy<=e || ix*iy<FT*FT) return;
      const fullH = T<=oy+e && B>=oy+oh-e, fullW = L<=ox+e && R>=ox+ow-e, atL = L<=ox+e, atR = R>=ox+ow-e, atT = T<=oy+e, atB = B>=oy+oh-e;
      let left=null;                                                                     // a leftover piece of `o`
      if(fullH && atL && R<ox+ow-MIN){ shiftOrigin(o, R-ox, 0); o.x(R); o.width(ox+ow-R); }
      else if(fullH && atR && L>ox+MIN){ o.width(L-ox); }
      else if(fullW && atT && B<oy+oh-MIN){ shiftOrigin(o, 0, B-oy); o.y(B); o.height(oy+oh-B); }
      else if(fullW && atB && T>oy+MIN){ o.height(T-oy); }
      else if((atL||atR) && (atT||atB) && !fullH && !fullW){
        // drawn in a corner: `o` keeps the full-depth part beside it; the strip beside the new room is left over
        if(atL && R<ox+ow-MIN){ left={ x:ox, y: atT ? B : oy, w:R-ox, h:oh-(B-T) }; shiftOrigin(o, R-ox, 0); o.x(R); o.width(ox+ow-R); }
        else if(atR && L>ox+MIN){ left={ x:L, y: atT ? B : oy, w:ox+ow-L, h:oh-(B-T) }; o.width(L-ox); }
      } else return;
      cut.push(o);
      if(left && left.w>=FT && left.h>=FT){ const n=makeRoom(left.x, left.y, left.w, left.h, 'Leftover'); n.setAttrs({ rtype:'room', traced:!!o.getAttr('traced'), leftover:true }); made.push(n); }
      // doors and windows of `o` now on the new room's walls go with it
      (o.openings||[]).slice().forEach(op=>{ if(isOpen(op)) return; const c=openingPos(o, op.getAttr('side'), op.getAttr('off')), s=op.getAttr('side');
        const onR = (s==='T'&&Math.abs(c.y-T)<3 || s==='B'&&Math.abs(c.y-B)<3) && c.x>L && c.x<R || (s==='L'&&Math.abs(c.x-L)<3 || s==='R'&&Math.abs(c.x-R)<3) && c.y>T && c.y<B;
        const stillO = c.x>=o.x()-2 && c.x<=o.x()+o.width()+2 && c.y>=o.y()-2 && c.y<=o.y()+o.height()+2;
        if(onR && !stillO){ o.openings=o.openings.filter(q=>q!==op); op.room=r; op.setAttr('off', H(s) ? c.x-r.x() : c.y-r.y()); (r.openings||(r.openings=[])).push(op); buildOpeningVisual(op); } });
    });
    if(cut.some(o=>o.getAttr('traced')) || (window.PlanTrace && PlanTrace._state && PlanTrace._state.applied)) r.setAttr('traced', true);   // inside sizes, like the traced rooms
    settle(made.concat(cut)); selectNode(r);
    if(cut.length) showHint(`${cut.map(o=>o.getAttr('roomLabel')||'Room').join(', ')} made smaller to fit the new room${made.length>1?'; the piece left over is its own room: name it, or delete it if it is a duct':''}. Name and type the new room in the room panel.`, 6000);
  }

  // with the Room, Door or Window tool on, rooms can't be grabbed: a press on a room starts the new room
  // (or places the door) instead of dragging the room under it
  const drawingTool = () => ['room','door','window'].includes(tool);
  const _setTool=window.setTool;
  window.setTool=function(){ const r=_setTool.apply(this, arguments); layer.listening(!drawingTool() && !panning); return r; };
  const _setPan=window.setPan;
  window.setPan=function(on){ const r=_setPan.apply(this, arguments); layer.listening(!on && !drawingTool()); return r; };

  // the split line in the plan check snaps the same way
  window.__planSnapAlong = (room, vertical, v) => window.PlanEdit.snapLine(vertical, v, vertical?room.y():room.x(), vertical?room.y()+room.height():room.x()+room.width(), [room]);
})();
