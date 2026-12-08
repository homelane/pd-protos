/* ===================== SpaceCraft Canvas — walk through the home in 3D =====================
   The 3D view's second mode, next to the dollhouse: stand in the home at eye level (5'3") and walk it, as the
   customer will.
   - Drag to look round. Click or tap the floor, or a piece, to walk there: round the furniture and through
     the doors. W A S D or the arrow keys walk (left and right arrows turn), Shift walks faster, the wheel steps.
   - It starts inside the main door. The room buttons and the small plan take you to any room.
   - Walls, windows, balcony parapets and whatever stands on the floor are solid; doors, sliding doors and
     openings are not, and you stay on the floor of the home.
   - Ceilings and ceiling lights are drawn for this camera only (layer 1), so the dollhouse, the quotation
     renders and the photoreal views are unchanged.
   View only, like the dollhouse. Loaded after js/view3d.js. */
(function(){
  const EYE=5.25, BODY=0.5, CELL=0.25, PACE=5.5, TURN=1.9, FOV=62, LAYER=1, LOOK=0.0045;
  const NRM={ T:[0,-1], B:[0,1], L:[-1,0], R:[1,0] };              // outward, in plan feet (2D y is 3D z)
  let on=false, cam=null, orbit=null, yaw=0, pitch=-0.06, pos=null, G=null;
  let route=null, follow=true, marker=null, extrasFor=null, last=0, dirty=false, here=null, ui=null, drag=null;
  const keys=new Set(), WALK_KEYS=new Set(['w','a','s','d','arrowup','arrowdown','arrowleft','arrowright']);
  const angDiff=(a,b)=>{ let d=(a-b)%(2*Math.PI); if(d>Math.PI) d-=2*Math.PI; if(d<-Math.PI) d+=2*Math.PI; return d; };
  const facing=(dx,dy)=>Math.atan2(-dx,-dy);                      // yaw that looks along a plan direction

  /* ---------------- the plan, and where you can stand ---------------- */
  const planRooms=()=>layer.find('.room').map(r=>({ node:r, label:r.getAttr('roomLabel')||r.getAttr('rtype')||'Room', rtype:r.getAttr('rtype')||'',
    leftover:/^Leftover/.test(r.getAttr('roomLabel')||'') && !!r.getAttr('leftover'), x:r.x()/FT, y:r.y()/FT, w:r.width()/FT, h:r.height()/FT }));
  // a grid over the home, CELL ft square: solid where a wall, window, parapet or something on the floor is
  // within BODY of you, or where there is no floor
  function buildGrid(){
    const R=planRooms(); if(!R.length || !v3_scene) return null;
    const C=_layoutCenter();
    let x0=Infinity, y0=Infinity, x1=-Infinity, y1=-Infinity;
    R.forEach(r=>{ x0=Math.min(x0,r.x); y0=Math.min(y0,r.y); x1=Math.max(x1,r.x+r.w); y1=Math.max(y1,r.y+r.h); });
    x0-=1; y0-=1; x1+=1; y1+=1;
    const nx=Math.ceil((x1-x0)/CELL), ny=Math.ceil((y1-y0)/CELL), solid=new Uint8Array(nx*ny).fill(1);
    const fill=(ax,ay,bx,by,v)=>{ const i0=Math.max(0,Math.floor((ax-x0)/CELL)), i1=Math.min(nx-1,Math.floor((bx-x0)/CELL)),
      j0=Math.max(0,Math.floor((ay-y0)/CELL)), j1=Math.min(ny-1,Math.floor((by-y0)/CELL));
      for(let j=j0;j<=j1;j++) for(let i=i0;i<=i1;i++) solid[j*nx+i]=v; };
    const T=WALL_T/2+0.05;                                          // the floor runs into the door openings in the walls
    R.forEach(r=>fill(r.x-T, r.y-T, r.x+r.w+T, r.y+r.h+T, 0));
    const box=new THREE.Box3();
    v3_scene.children.forEach(o=>{
      if(o.userData.walk) return;
      if(o.isMesh && o.userData.temp){ if(o.userData.passable) return; box.setFromObject(o); if(!(box.min.y<1 && box.max.y>1)) return; }   // walls, posts, sills, parapets
      else if(o.isGroup){ box.setFromObject(o); if(box.isEmpty() || !(box.min.y<2 && box.max.y>0.4)) return; }                         // units and furniture on the floor
      else return;
      fill(box.min.x+C.ctrX-BODY, box.min.z+C.ctrZ-BODY, box.max.x+C.ctrX+BODY, box.max.z+C.ctrZ+BODY, 1); });
    return { x0, y0, nx, ny, solid, C, rooms:R, bounds:{ x0:x0+1, y0:y0+1, x1:x1-1, y1:y1-1 } };
  }
  const cellOf=(x,y)=>[Math.floor((x-G.x0)/CELL), Math.floor((y-G.y0)/CELL)];
  const centre=(i,j)=>({ x:G.x0+(i+0.5)*CELL, y:G.y0+(j+0.5)*CELL });
  function free(x,y){ const [i,j]=cellOf(x,y); return i>=0 && j>=0 && i<G.nx && j<G.ny && !G.solid[j*G.nx+i]; }
  function nearestFree(p, maxFt){
    const [i,j]=cellOf(p.x,p.y), lim=Math.ceil((maxFt||8)/CELL);
    for(let rad=0; rad<=lim; rad++){ let best=null, bd=Infinity;
      for(let dj=-rad; dj<=rad; dj++) for(let di=-rad; di<=rad; di++){ if(Math.max(Math.abs(di),Math.abs(dj))!==rad) continue;
        const I=i+di, J=j+dj; if(I<0||J<0||I>=G.nx||J>=G.ny||G.solid[J*G.nx+I]) continue; const d=di*di+dj*dj; if(d<bd){ bd=d; best=[I,J]; } }
      if(best) return centre(best[0], best[1]); }
    return null;
  }
  const clearLine=(a,b)=>{ const n=Math.max(1, Math.ceil(Math.hypot(b.x-a.x, b.y-a.y)/(CELL*0.5)));
    for(let s=1;s<=n;s++){ if(!free(a.x+(b.x-a.x)*s/n, a.y+(b.y-a.y)*s/n)) return false; } return true; };
  // the shortest way on the grid (A*, no cutting corners), then only the turns
  function findPath(a, b){
    const { nx, ny, solid }=G, [si,sj]=cellOf(a.x,a.y), [ti,tj]=cellOf(b.x,b.y), s=sj*nx+si, t=tj*nx+ti;
    if(s===t) return [b];
    const g=new Float32Array(nx*ny).fill(Infinity), from=new Int32Array(nx*ny).fill(-1), done=new Uint8Array(nx*ny);
    const heap=[], push=(k,f)=>{ heap.push([f,k]); let i=heap.length-1; while(i){ const p=(i-1)>>1; if(heap[p][0]<=heap[i][0]) break; [heap[p],heap[i]]=[heap[i],heap[p]]; i=p; } };
    const pop=()=>{ const top=heap[0], end=heap.pop(); if(heap.length){ heap[0]=end; let i=0; for(;;){ const l=2*i+1, r=l+1; let m=i;
      if(l<heap.length && heap[l][0]<heap[m][0]) m=l; if(r<heap.length && heap[r][0]<heap[m][0]) m=r; if(m===i) break; [heap[m],heap[i]]=[heap[i],heap[m]]; i=m; } } return top[1]; };
    const H=k=>{ const dx=Math.abs(k%nx-ti), dy=Math.abs(((k/nx)|0)-tj); return dx+dy+(Math.SQRT2-2)*Math.min(dx,dy); };
    const N=[[1,0,1],[-1,0,1],[0,1,1],[0,-1,1],[1,1,Math.SQRT2],[1,-1,Math.SQRT2],[-1,1,Math.SQRT2],[-1,-1,Math.SQRT2]];
    g[s]=0; push(s, H(s));
    while(heap.length){ const k=pop(); if(k===t) break; if(done[k]) continue; done[k]=1; const i=k%nx, j=(k-i)/nx;
      for(const [di,dj,c] of N){ const I=i+di, J=j+dj; if(I<0||J<0||I>=nx||J>=ny) continue; const n=J*nx+I; if(solid[n]||done[n]) continue;
        if(di && dj && (solid[j*nx+I] || solid[J*nx+i])) continue;
        const v=g[k]+c; if(v<g[n]){ g[n]=v; from[n]=k; push(n, v+H(n)); } } }
    if(from[t]<0) return null;
    const pts=[]; for(let k=t; k!==s; k=from[k]) pts.push(centre(k%nx, (k/nx)|0)); pts.reverse(); pts[pts.length-1]=b;
    const out=[]; let cur=a, i=0;
    while(i<pts.length){ let j=pts.length-1; while(j>i && !clearLine(cur, pts[j])) j--; out.push(pts[j]); cur=pts[j]; i=j+1; }
    return out;
  }
  // a door in a room's wall: where it is, and whether another room is on the far side
  const roomAtPt=(x,y)=>G.rooms.find(r=>x>r.x-0.05 && x<r.x+r.w+0.05 && y>r.y-0.05 && y<r.y+r.h+0.05) || null;
  function doorsOf(r){
    return (r.node.openings||[]).filter(o=>o.getAttr('openType')==='door').map(o=>{
      const s=o.getAttr('side'), c=o.getAttr('off')/FT, [nx,ny]=NRM[s];
      const x=(s==='T'||s==='B') ? r.x+c : (s==='L' ? r.x : r.x+r.w), y=(s==='T'||s==='B') ? (s==='T' ? r.y : r.y+r.h) : r.y+c;
      return { x, y, nx, ny, w:(o.getAttr('wpx')||0)/FT, slide:!!o.getAttr('slide'), edge:!!o.getAttr('open') && !o.getAttr('passage'), to:roomAtPt(x+nx*1.2, y+ny*1.2) }; });
  }
  // which door from outside is the main door: the foyer's, else the living's, else a passage's; a service room's,
  // utility's, kitchen's or toilet's is the last choice (a home with a service entrance has both). Then the wider door
  const entryRank=r=>(r.rtype==='vestibule' || /foyer|entr|lobby/i.test(r.label)) ? 0 : (r.rtype==='living' || /living|drawing|hall/i.test(r.label)) ? 1
    : r.rtype==='passage' ? 2 : (/service|utility|kitchen|toilet|store/.test(r.rtype) || /\bser\b|serv|utility|maid|kitchen|toilet|wash|store/i.test(r.label)) ? 4 : 3;
  // start just inside the main door, looking into the home: towards the biggest room, unless that means
  // turning away from the door (else in the middle of the biggest room)
  function startPose(){
    const big=G.rooms.filter(r=>r.rtype!=='balcony').sort((a,b)=>b.w*b.h-a.w*a.h)[0] || G.rooms[0];
    const main=G.rooms.filter(r=>r.rtype!=='balcony').flatMap(r=>doorsOf(r).filter(d=>!d.to && !d.slide && !d.edge).map(d=>({ r, d, k:entryRank(r) })))
      .sort((a,b)=>(a.k-b.k) || (b.d.w-a.d.w))[0];
    if(main){ const { r, d }=main;
      const p={ x:d.x-d.nx*2.2, y:d.y-d.ny*2.2 }, bx=big.x+big.w/2-p.x, by=big.y+big.h/2-p.y, bl=Math.hypot(bx,by)||1;
      const into=-(d.nx*bx+d.ny*by)/bl;                               // 1: the big room is straight ahead
      return { p, yaw: r!==big && into>0.2 ? facing(bx, by) : facing(-d.nx, -d.ny) }; }
    return { p:{ x:big.x+big.w/2, y:big.y+big.h/2 }, yaw:0 };
  }
  // a room: stand in a corner (or just inside a door) and look at what is in it, as the photoreal views
  // frame a room: the units, the furniture and the feature wall in view, nothing right in front of you
  function roomPose(r){
    const ctr={ x:r.x+r.w/2, y:r.y+r.h/2 }, items=[];
    const rect=g=>{ const b=g.getClientRect({ relativeTo:layer }); return { x:(b.x+b.width/2)/FT, y:(b.y+b.height/2)/FT, a:b.width*b.height/(FT*FT) }; };
    layer.find('.modular').filter(g=>roomOf(g)===r.node).forEach(g=>{ const b=rect(g); items.push({ x:b.x, y:b.y, w:1.5*b.a }); });
    layer.find('.sku').filter(g=>roomOf(g)===r.node && !g.getAttr('prop')).forEach(g=>{ const b=rect(g); items.push({ x:b.x, y:b.y, w:b.a }); });
    const ac=r.node.getAttr('accent'); if(ac){ const s=ac.side; items.push({ x:s==='L' ? r.x : s==='R' ? r.x+r.w : ctr.x, y:s==='T' ? r.y : s==='B' ? r.y+r.h : ctr.y, w:30 }); }
    const tot=items.reduce((t,i)=>t+i.w,0), cen=tot ? { x:items.reduce((t,i)=>t+i.x*i.w,0)/tot, y:items.reduce((t,i)=>t+i.y*i.w,0)/tot } : ctr;
    const ins=Math.min(1.3, r.w/3, r.h/3), C=[[r.x+ins,r.y+ins],[r.x+r.w-ins,r.y+ins],[r.x+r.w-ins,r.y+r.h-ins],[r.x+ins,r.y+r.h-ins]], spots=[];
    C.forEach(([x,y],ci)=>{ for(let t=0; t<=0.6; t+=0.05){ const q={ x:x+(ctr.x-x)*t, y:y+(ctr.y-y)*t }; if(free(q.x,q.y)){ spots.push({ q, opp:{ x:C[(ci+2)%4][0], y:C[(ci+2)%4][1] } }); break; } } });
    doorsOf(r).filter(d=>d.to && !d.edge).forEach(d=>{ const q={ x:d.x-d.nx*1.6, y:d.y-d.ny*1.6 }; if(free(q.x,q.y)) spots.push({ q, opp:ctr }); });
    if(!spots.length){ const q=nearestFree(ctr, 6); return q ? { p:q, yaw:yaw } : null; }
    const best=spots.map(({ q, opp })=>{
      const aim={ x:cen.x*0.6+opp.x*0.2+ctr.x*0.2, y:cen.y*0.6+opp.y*0.2+ctr.y*0.2 }, dir=Math.atan2(aim.y-q.y, aim.x-q.x); let score=0;
      items.forEach(i=>{ const d=Math.hypot(i.x-q.x, i.y-q.y); let a=Math.abs(Math.atan2(i.y-q.y, i.x-q.x)-dir); if(a>Math.PI) a=2*Math.PI-a; a*=180/Math.PI;
        if(d<2.6 && a<60) score-=2*i.w; else if(a<38 && d>=3) score+=i.w*(1-a/76); });
      return { p:q, yaw:facing(aim.x-q.x, aim.y-q.y), score:score+0.5*Math.hypot(aim.x-q.x, aim.y-q.y) }; }).sort((a,b)=>b.score-a.score)[0];
    return { p:best.p, yaw:best.yaw };
  }

  /* ---------------- ceilings, lights and the walk-to marker: this camera only ---------------- */
  function addExtras(){
    if(extrasFor===v3_scene) return; extrasFor=v3_scene;
    const C=_layoutCenter(), grp=new THREE.Group(); grp.userData.walk=true;
    const ceil=new THREE.MeshStandardMaterial({ color:0xf6f4f0, roughness:0.95, emissive:0x8a8884 }); ceil.envMapIntensity=0.6;
    const lamp=new THREE.MeshBasicMaterial({ color:0xfffdf6 });
    let lights=0;
    planRooms().filter(r=>r.rtype!=='balcony').forEach(r=>{
      const cx=r.x+r.w/2-C.ctrX, cz=r.y+r.h/2-C.ctrZ;
      const c=new THREE.Mesh(new THREE.BoxGeometry(r.w+WALL_T, 0.08, r.h+WALL_T), ceil); c.position.set(cx, WALL_H+0.04, cz); grp.add(c);
      if(!(window.SCReal && SCReal.on()) && !(window.HL_FC_ROOM && HL_FC_ROOM(r.node))){   // js/real3d.js puts downlights in the ceiling instead of a panel; a false ceiling has its own
        const long=r.w*r.h>90 ? 4 : 2, lp=new THREE.Mesh(new THREE.PlaneGeometry(r.w>=r.h ? long : 2, r.w>=r.h ? 2 : long), lamp);
        lp.rotation.x=Math.PI/2; lp.position.set(cx, WALL_H-0.01, cz); grp.add(lp); }
      if(lights<16){ const L=new THREE.PointLight(0xfff3e0, 0.45, Math.max(r.w,r.h)+8, 1.5); L.position.set(cx, WALL_H-1.6, cz); grp.add(L); lights++; }
    });
    marker=new THREE.Mesh(new THREE.RingGeometry(0.32, 0.48, 40), new THREE.MeshBasicMaterial({ color:0xE71C24, transparent:true, opacity:0.85, depthWrite:false }));
    marker.rotation.x=-Math.PI/2; marker.visible=false; grp.add(marker);
    // the rooms' false ceilings, as SKU Creator makes them (js/hl_complete.js), under the slab
    if(window.HL_FALSE_CEILINGS) try{ HL_FALSE_CEILINGS(grp, C, WALL_H); }catch(e){ console.warn('[walk] false ceiling', e); }
    grp.traverse(o=>o.layers.set(LAYER));
    v3_scene.add(grp);
  }

  /* ---------------- moving ---------------- */
  function place(){ cam.position.set(pos.x-G.C.ctrX, EYE, pos.y-G.C.ctrZ); cam.rotation.set(pitch, yaw, 0); }
  function step(dx, dy){                                          // slide along whatever you walk into
    const n=Math.max(1, Math.ceil(Math.hypot(dx,dy)/(CELL*0.5)));
    for(let s=0;s<n;s++){ const sx=dx/n, sy=dy/n;
      if(free(pos.x+sx, pos.y+sy)){ pos.x+=sx; pos.y+=sy; } else if(free(pos.x+sx, pos.y)) pos.x+=sx; else if(free(pos.x, pos.y+sy)) pos.y+=sy; }
  }
  function hideMarker(){ if(marker) marker.visible=false; }
  function goTo(p){
    const q=free(p.x,p.y) ? p : nearestFree(p, 6); if(!q) return;
    if(!free(pos.x,pos.y)){ const f=nearestFree(pos, 4); if(f) pos=f; }
    const pts=findPath(pos, q);
    if(!pts){ say('No walkway to there: under 1 ft clear between the pieces. Jumped instead.'); jump({ p:q, yaw:facing(q.x-pos.x, q.y-pos.y) }); return; }
    let len=0, a=pos; pts.forEach(b=>{ len+=Math.hypot(b.x-a.x, b.y-a.y); a=b; });
    route={ pts, speed:Math.min(PACE*3, Math.max(PACE, len/4)) }; follow=true;
    if(marker){ marker.position.set(q.x-G.C.ctrX, 0.04, q.y-G.C.ctrZ); marker.visible=true; }
  }
  function jump(pose){ if(!pose) return; route=null; hideMarker();
    fade(()=>{ pos={ x:pose.p.x, y:pose.p.y }; yaw=pose.yaw; pitch=-0.1; dirty=true; }); }
  function tick(){
    const now=performance.now(), dt=Math.min(0.05, last ? (now-last)/1000 : 0); last=now;
    const k=x=>keys.has(x) ? 1 : 0;
    const fw=k('w')+k('arrowup')-k('s')-k('arrowdown'), sd=k('d')-k('a'), tn=k('arrowleft')-k('arrowright');
    if(fw || sd || tn){ route=null; hideMarker(); yaw+=tn*TURN*dt;
      const sp=PACE*(k('shift') ? 2 : 1)*dt, fx=-Math.sin(yaw), fy=-Math.cos(yaw), rx=Math.cos(yaw), ry=-Math.sin(yaw);
      step((fx*fw+rx*sd)*sp, (fy*fw+ry*sd)*sp); dirty=true; }
    else if(route){ const p=route.pts[0], dx=p.x-pos.x, dy=p.y-pos.y, d=Math.hypot(dx,dy), sp=route.speed*dt;
      if(follow && d>0.05) yaw+=angDiff(facing(dx,dy), yaw)*Math.min(1, dt*5);
      if(d<=sp){ pos={ x:p.x, y:p.y }; route.pts.shift(); if(!route.pts.length){ route=null; hideMarker(); } }
      else { pos.x+=dx/d*sp; pos.y+=dy/d*sp; }
      dirty=true; }
    if(dirty){ dirty=false; place(); drawMap(); markRoom(); }
  }

  /* ---------------- input ---------------- */
  const canvasEl=()=>v3_renderer && v3_renderer.domElement;
  function onDown(e){ if(!on || e.button>0) return; drag={ x:e.clientX, y:e.clientY, lx:e.clientX, ly:e.clientY, t:performance.now(), moved:false };
    try{ canvasEl().setPointerCapture(e.pointerId); }catch(err){} e.preventDefault(); }
  function onMove(e){ if(!on || !drag) return;
    if(!drag.moved && Math.hypot(e.clientX-drag.x, e.clientY-drag.y)<5) return;
    if(!drag.moved){ drag.moved=true; follow=false; v3_container.classList.add('dragging'); }
    yaw+=(e.clientX-drag.lx)*LOOK; pitch=Math.max(-1.1, Math.min(1.1, pitch+(e.clientY-drag.ly)*LOOK)); drag.lx=e.clientX; drag.ly=e.clientY; dirty=true; }
  function onUp(e){ if(!on || !drag) return; const d=drag; drag=null; v3_container.classList.remove('dragging');
    if(!d.moved && performance.now()-d.t<600){ if(window.SC3DEdit && SC3DEdit.click(e.clientX, e.clientY, cam, true)) return; walkToScreen(e.clientX, e.clientY); } }   // a unit or a piece clicked: selected (js/edit3d.js); else walk there
  function walkToScreen(cx, cy){
    const el=canvasEl(), b=el.getBoundingClientRect(), rc=new THREE.Raycaster();
    rc.setFromCamera(new THREE.Vector2(((cx-b.left)/b.width)*2-1, -((cy-b.top)/b.height)*2+1), cam);
    const hit=rc.intersectObjects(v3_scene.children, true).find(h=>h.object.visible!==false); if(!hit) return;
    let x=hit.point.x, z=hit.point.z;
    if(hit.point.y>0.2){ const dx=x-cam.position.x, dz=z-cam.position.z, d=Math.hypot(dx,dz)||1; x-=dx/d*0.9; z-=dz/d*0.9; }   // a wall or a piece: walk up to it
    goTo({ x:x+G.C.ctrX, y:z+G.C.ctrZ });
  }
  function onWheel(e){ if(!on) return; e.preventDefault(); route=null; hideMarker();
    const amt=-Math.sign(e.deltaY)*Math.min(1.2, Math.abs(e.deltaY)/90); step(-Math.sin(yaw)*amt, -Math.cos(yaw)*amt); dirty=true; }
  // walking keys go to the walk, not the 2D editor's tools, while the 3D view is what you are looking at
  const looking=()=>{ if(!on || !v3_container) return false; const b=v3_container.getBoundingClientRect(); if(!b.width) return false;
    const top=document.elementFromPoint(b.left+b.width/2, b.top+b.height/2); return !!top && v3_container.contains(top); };
  window.addEventListener('keydown', e=>{ if(!on || e.metaKey || e.ctrlKey || e.altKey) return;
    const t=e.target; if(t && (/INPUT|TEXTAREA|SELECT/.test(t.tagName) || t.isContentEditable)) return;
    const key=e.key.toLowerCase(); if(!WALK_KEYS.has(key) && key!=='shift') return; if(!looking()) return;
    keys.add(key); if(e.shiftKey) keys.add('shift'); e.preventDefault(); e.stopImmediatePropagation(); }, true);
  window.addEventListener('keyup', e=>{ keys.delete(e.key.toLowerCase()); if(!e.shiftKey) keys.delete('shift'); }, true);
  window.addEventListener('blur', ()=>keys.clear());

  /* ---------------- the controls on the 3D view ---------------- */
  const coarse=()=>window.matchMedia && matchMedia('(pointer:coarse)').matches;
  const HINT_WALK=()=>coarse() ? 'Drag to look · tap the floor to walk there · rooms below'
    : 'Drag to look · click the floor to walk there · W A S D or arrows to walk, Shift faster';
  let hintDoll=null;
  function ensureUI(){
    if(ui || !v3_container) return;
    const st=document.createElement('style'); st.textContent=`
      #view3d .wk-seg{position:absolute;top:12px;left:50%;transform:translateX(-50%);z-index:3;display:inline-flex;background:rgba(236,239,244,.94);border:1px solid var(--line);border-radius:11px;padding:3px;box-shadow:0 6px 18px -10px rgba(20,30,60,.45)}
      #view3d .wk-seg button{border:none;background:none;padding:6px 14px;font:700 12.5px var(--font);color:var(--grey);border-radius:8px;cursor:pointer}
      #view3d .wk-seg button.on{background:#fff;color:var(--royal);box-shadow:0 1px 3px rgba(20,30,60,.18)}
      #view3d .wk-seg button:disabled{opacity:.45;cursor:default}
      #view3d .wk-rooms{position:absolute;left:14px;bottom:14px;z-index:3;display:none;gap:6px;max-width:calc(100% - 200px);overflow-x:auto;padding:5px;background:rgba(255,255,255,.92);border:1px solid var(--line);border-radius:12px;scrollbar-width:none;box-shadow:0 6px 18px -10px rgba(20,30,60,.45)}
      #view3d .wk-rooms::-webkit-scrollbar{display:none}
      #view3d .wk-rooms button{flex:none;border:1px solid var(--line);background:#fff;border-radius:8px;padding:6px 11px;font:600 12px var(--font);color:var(--ink);cursor:pointer;white-space:nowrap}
      #view3d .wk-rooms button:hover{border-color:var(--royal)}
      #view3d .wk-rooms button.on{border-color:var(--royal);color:var(--royal);background:var(--royaltint)}
      #view3d .wk-map{position:absolute;top:12px;right:12px;z-index:3;display:none;background:rgba(255,255,255,.94);border:1px solid var(--line);border-radius:10px;cursor:pointer;box-shadow:0 6px 18px -10px rgba(20,30,60,.45)}
      #view3d .wk-fade{position:absolute;inset:0;background:#f4f2ee;opacity:0;pointer-events:none;transition:opacity .16s;z-index:2}
      #view3d.walking .wk-rooms{display:flex}
      #view3d.walking .wk-map{display:block}
      #view3d.walking .v3-hint{bottom:66px}
      #view3d.walking canvas{cursor:grab}
      #view3d.walking.dragging canvas{cursor:grabbing}
      @media (max-width:640px){ #view3d .wk-seg{top:8px} #view3d.walking .wk-map{top:52px;right:8px} #view3d .v3-hint{max-width:calc(100% - 32px);white-space:normal;text-align:center} }`;
    document.head.appendChild(st);
    const seg=document.createElement('div'); seg.className='wk-seg';
    seg.innerHTML='<button data-m="doll" class="on" title="See the whole home from above">Dollhouse</button><button data-m="walk" title="Stand in the home at eye level and walk through it">Walk through</button>';
    seg.onclick=e=>{ const b=e.target.closest('button'); if(!b || b.disabled) return; if(b.dataset.m==='walk') start(); else stop(); };
    const roomsBar=document.createElement('div'); roomsBar.className='wk-rooms';
    roomsBar.onclick=e=>{ const b=e.target.closest('button'); if(!b || !G) return; const r=G.rooms[+b.dataset.i]; if(r) jump(roomPose(r)); };
    roomsBar.addEventListener('wheel', e=>{ if(Math.abs(e.deltaY)>Math.abs(e.deltaX)){ roomsBar.scrollLeft+=e.deltaY; e.preventDefault(); } }, { passive:false });   // a mouse wheel scrolls the rooms
    const map=document.createElement('canvas'); map.className='wk-map'; map.title='Click to walk there';
    map.onclick=e=>{ if(!G || !ui.mapT) return; const b=map.getBoundingClientRect(), T=ui.mapT; goTo({ x:T.x0+(e.clientX-b.left-T.pad)/T.s, y:T.y0+(e.clientY-b.top-T.pad)/T.s }); };
    const fadeEl=document.createElement('div'); fadeEl.className='wk-fade';
    v3_container.append(fadeEl, seg, roomsBar, map);
    const el=canvasEl(); el.style.touchAction='none';
    el.addEventListener('pointerdown', onDown); el.addEventListener('pointermove', onMove); el.addEventListener('pointerup', onUp);
    el.addEventListener('pointercancel', ()=>{ drag=null; v3_container.classList.remove('dragging'); });
    el.addEventListener('wheel', onWheel, { passive:false });
    ui={ seg, roomsBar, map, fadeEl, hint:v3_container.querySelector('.v3-hint') };
    hintDoll=ui.hint ? ui.hint.textContent : '';
  }
  function setUI(){ if(!ui) return;
    v3_container.classList.toggle('walking', on);
    ui.seg.querySelectorAll('button').forEach(b=>b.classList.toggle('on', (b.dataset.m==='walk')===on));
    ui.seg.querySelector('[data-m="walk"]').disabled=!layer.find('.room').length;
    if(ui.hint) ui.hint.textContent=on ? HINT_WALK() : hintDoll;
    if(on){ const byLabel={};                                     // one button per name (four "Sit out" strips: the biggest)
      G.rooms.forEach((r,i)=>{ if(r.leftover) return; const b=byLabel[r.label]; if(b==null || r.w*r.h>G.rooms[b].w*G.rooms[b].h) byLabel[r.label]=i; });
      ui.roomsBar.innerHTML=Object.keys(byLabel).map(l=>`<button data-i="${byLabel[l]}">${l.replace(/[&<>"]/g,'')}</button>`).join('');
      sizeMap(); here=null; markRoom(); }
  }
  function fade(fn){ if(!ui){ fn(); return; } ui.fadeEl.style.opacity='1'; setTimeout(()=>{ fn(); ui.fadeEl.style.opacity='0'; }, 170); }
  function say(msg){ if(!ui || !ui.hint) return; ui.hint.textContent=msg; clearTimeout(say.t); say.t=setTimeout(()=>{ if(on && ui.hint) ui.hint.textContent=HINT_WALK(); }, 3500); }
  function markRoom(){ if(!ui || !G) return; const r=roomAtPt(pos.x, pos.y); if(r===here) return; here=r;
    ui.roomsBar.querySelectorAll('button').forEach(b=>{ const at=!!r && G.rooms[+b.dataset.i].label===r.label; b.classList.toggle('on', at);
      if(at) ui.roomsBar.scrollLeft=Math.max(0, Math.min(ui.roomsBar.scrollLeft, b.offsetLeft-8), b.offsetLeft+b.offsetWidth+8-ui.roomsBar.clientWidth); }); }

  /* ---------------- the small plan: where you are, which way you look ---------------- */
  function sizeMap(){ const B=G.bounds, bw=B.x1-B.x0, bh=B.y1-B.y0, small=v3_container.clientWidth<640;
    const maxW=small ? 130 : 200, maxH=small ? 110 : 160, pad=8, s=Math.min((maxW-2*pad)/bw, (maxH-2*pad)/bh), dpr=Math.min(2, window.devicePixelRatio||1);
    const W=Math.round(bw*s+2*pad), H=Math.round(bh*s+2*pad), cv=ui.map; cv.style.width=W+'px'; cv.style.height=H+'px'; cv.width=W*dpr; cv.height=H*dpr;
    ui.mapT={ x0:B.x0, y0:B.y0, s, pad, W, H, dpr }; }
  function drawMap(){
    if(!ui || !on || !ui.mapT) return; const T=ui.mapT, x=ui.map.getContext('2d'), X=v=>T.pad+(v-T.x0)*T.s, Y=v=>T.pad+(v-T.y0)*T.s;
    x.setTransform(T.dpr,0,0,T.dpr,0,0); x.clearRect(0,0,T.W,T.H);
    G.rooms.forEach(r=>{ x.fillStyle=r===here ? '#EAF4FB' : (r.rtype==='balcony' ? '#f6f7f9' : '#fff'); x.fillRect(X(r.x), Y(r.y), r.w*T.s, r.h*T.s);
      x.strokeStyle='#9aa6bf'; x.lineWidth=1; x.setLineDash(r.rtype==='balcony' ? [3,2] : []); x.strokeRect(X(r.x)+0.5, Y(r.y)+0.5, r.w*T.s-1, r.h*T.s-1); });
    x.setLineDash([]);
    if(route){ x.strokeStyle='rgba(231,28,36,.7)'; x.lineWidth=1.5; x.setLineDash([3,3]); x.beginPath(); x.moveTo(X(pos.x), Y(pos.y)); route.pts.forEach(p=>x.lineTo(X(p.x), Y(p.y))); x.stroke(); x.setLineDash([]); }
    const px=X(pos.x), py=Y(pos.y), fx=-Math.sin(yaw), fy=-Math.cos(yaw), a=Math.atan2(fy,fx), half=0.6, rad=22;
    x.fillStyle='rgba(231,28,36,.18)'; x.beginPath(); x.moveTo(px,py); x.arc(px, py, rad, a-half, a+half); x.closePath(); x.fill();
    x.fillStyle='#E71C24'; x.strokeStyle='#fff'; x.lineWidth=2; x.beginPath(); x.arc(px, py, 4.5, 0, 2*Math.PI); x.fill(); x.stroke();
  }

  /* ---------------- in and out of the walk ---------------- */
  function start(){
    if(on || !v3_scene || !layer.find('.room').length) return;
    addExtras(); G=buildGrid(); if(!G) return;
    if(!cam){ cam=new THREE.PerspectiveCamera(FOV, 1, 0.25, 1500); cam.rotation.order='YXZ'; cam.layers.enable(LAYER); }   // near 0.25 ft: the depth buffer keeps faces apart (nothing is nearer than the body's half-foot)
    orbit={ cam:v3_cam, controls:v3_controls }; if(v3_controls) v3_controls.enabled=false;
    v3_controls=null; v3_cam=cam; resize3D();                     // no orbit update, no cutaway: every wall stands
    const s=startPose(); pos=free(s.p.x, s.p.y) ? s.p : (nearestFree(s.p, 8) || s.p); yaw=s.yaw; pitch=-0.06;
    on=true; route=null; follow=true; last=0; keys.clear(); place(); setUI(); drawMap();
  }
  function stop(){
    if(!on) return; on=false; route=null; keys.clear(); hideMarker(); drag=null;
    if(orbit){ v3_cam=orbit.cam; v3_controls=orbit.controls; if(v3_controls) v3_controls.enabled=true; orbit=null; }
    resize3D(); setUI();
  }
  const _enter=window.enter3D, _exit=window.exit3D, _loop=window.loop3D;
  window.enter3D=function(){ if(on) stop(); const r=_enter.apply(this, arguments); ensureUI(); setUI(); return r; };
  window.exit3D=function(){ if(on) stop(); return _exit.apply(this, arguments); };
  window.loop3D=function(){ if(on && G && pos) tick(); return _loop.apply(this, arguments); };

  // the scene was rebuilt under the walk (an edit made in 3D): its ceilings, lights and walkable floor again, the pose kept
  function refresh(){ if(!on || !v3_scene) return; addExtras(); const g=buildGrid(); if(g) G=g;
    if(v3_controls){ if(orbit && orbit.controls && orbit.controls!==v3_controls) orbit.controls.dispose(); orbit={ cam:v3_cam, controls:v3_controls }; v3_controls.enabled=false; }
    v3_controls=null; v3_cam=cam; resize3D(); place(); setUI(); drawMap(); }
  window.Walk3D={ start, stop, refresh, active:()=>on, goTo, room:label=>{ const r=G && G.rooms.find(x=>x.label===label); if(r) jump(roomPose(r)); },
    // stand at p (plan ft; the nearest free spot) and face the point at (js/fronts3d.js: look at a unit)
    look:(p, at)=>{ if(!on || !G) return; const q=free(p.x, p.y) ? p : (nearestFree(p, 6) || p); jump({ p:q, yaw:facing(at.x-q.x, at.y-q.y) }); },
    state:()=>on ? { x:+pos.x.toFixed(2), y:+pos.y.toFixed(2), yaw:+yaw.toFixed(3), pitch:+pitch.toFixed(3), room:here && here.label, walking:!!route } : null,
    _grid:()=>G, _free:(x,y)=>free(x,y) };
})();
