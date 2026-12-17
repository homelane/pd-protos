/* ===================== js/open3d.js: open the units in 3D =====================
   PD, 11 Dec 2026: "I also want to be able to enable the functionality of pulling out shutters, wardrobe, etc., or opening
   and sliding things, so that you can see what that unit looks like." In the 3D view (the dollhouse and the walk), the
   Open menu turns on Click to open: a click on a front opens or closes it, as the unit does in the home: a hinged shutter
   swings out on its hinge side, a drawer or a pull-out (a bottle pull-out, a tall pull-out) runs out with its box and what
   is in it, a sliding door runs over the next one, a sliding folding wardrobe's leaves fold to the sides, a lift-up flap
   lifts, and an L corner's folding door folds flat and swings open (the motion SKU Creator V3's page plays, from Hettich's
   own videos). Open every unit in this room, and Close them all. Drawn only: the plan, the design and the quote never
   change; nothing here is saved, sent or priced. Off in v4 for visitors' bake (window.SC4X_BAKE), the engine run headless
   (window.SC_HEADLESS) and the deployed build (window.SC_DEPLOY).

   The contract: every front that moves carries userData.front, plain data (it is copied with its mesh and exported):
     { kind:   'hinged' | 'drawer' | 'pullout' | 'slide' | 'lift' | 'flap' | 'leaf',
       hinge:  'L' | 'R' | 'auto'   a hinged front's hinge side, as you stand in front of it ('auto': the side nearer the
                                    unit's own edge, so a pair opens from the middle)
       out:    [x, 0, z]            the way its face looks, in its frame (default [0, 0, 1]; x-facing: an L corner's leaf)
       frame:  'unit' | 'parent'    the frame out, hinge and travel are in: 'unit', the unit's group (the group
                                    buildModule3D returns, marked userData.openUnit); 'parent' (the default), its parent
       unit:   a uuid               the unit's group, where the front is not inside it (a look's glass door drawn apart)
       id:     n                    its number in the unit (the open fronts are kept by it when the scene is built again)
       leaf:   n, fold:'flat'|'accordion'   a hinged leaf carrying another (an L corner's folding door: the leaf folds
                                    flat on it, then the pair swings; a sliding folding wardrobe: the two fold together)
       on:     n                    a 'leaf': the hinged front it folds on
       angle:  degrees              a hinged front 100 (95 in a corner), a lift 95, a flap 32
       travel: frame units          a drawer's or pull-out's run (its box's depth), a sliding door's (its width)
       slide:  -1 | 1               a sliding door's way along its face (to the right as you face it is 1)
       inside: false                draw nothing inside on opening }
   A front is a mesh or a group. What lies on its face (its handle, a look's inlay, a glass front's frame and pane) moves
   with it. The units' own fronts are tagged here, as buildModule3D draws them (js/hl_catalogue.js and the wrappers after
   it, which this one runs after); a front drawn elsewhere (js/style3d.js's glass uppers and aligned rows, js/v3kitchen3d.js's
   V3 units) carries its own tag, and a front hidden for one drawn in its place stays shut.
   Inside, on a unit's first opening: a drawer's box (tandem sides, its back and bottom) and what a kitchen keeps in it,
   a pull-out's wire rack with bottles, a shutter unit's shelves where its model has none, a wardrobe's bays as it is
   planned (js/hl_complete.js HL_INTERNALS_OF: hanging, long hanging, shelves, drawers) with clothes in them. Another
   script can fill an inside instead: SCOpen.fill(fn), fn({ kind, unit, node, def, group, box, right, out, up }) adds to
   group (it moves with a drawer) and returns true to keep this file's own things out.
   SCOpen.mode(on) .openRoom(room?) .closeAll() .toggle(obj) .state() .click(x, y, cam)
   Loaded after js/kitchen_kit.js (the last buildModule3D wrapper), js/edit3d.js (whose click asks it first), js/walk3d.js. */
(function(){
  if(typeof THREE==='undefined') return;
  const away=()=>!!(window.SC4X_BAKE || window.SC_HEADLESS || window.SC_DEPLOY);
  const MM=1/304.8, KEY='spacecraft.open3d';
  const S={ mode:false, fills:[], kept:new Map(), anim:new Set(), states:new WeakMap(), insides:new WeakMap() };
  try{ S.mode=localStorage.getItem(KEY)==='1'; }catch(e){}
  const SC=()=>typeof v3_scene!=='undefined' ? v3_scene : null, BOX=()=>typeof v3_container!=='undefined' ? v3_container : null;
  const ease=x=>x*x*(3-2*x), phase=(t, a, b)=>Math.min(1, Math.max(0, (t-a)/(b-a)));
  const UP=new THREE.Vector3(0, 1, 0);

  /* ---------------- which fronts a unit has, and how each moves ---------------- */
  const NONE=/Filler$|^loftSide|^loftBase|^loftTopFiller|Panel$|^wallTrim|^dado|^tvBackPanel|^openWallShelf|^shelfOpen|^partition|^jaali|^glassPartition|^roomDivider|^mirrorPanel|^pelmet|^bedBase|^kidsBed|^curtain|^blind/;
  function kinds(def){
    const h=def.hl||{}, role=h.role||'', words=`${h.name||''} ${def.n||''} ${h.code||''}`;
    return { role, words,
      slide:/sliding/i.test(words) || /Sliding/.test(role), fold:/folding/i.test(words),
      lift:/lift ?up/i.test(words) || role==='kWallLift', flap:/\bflap\b|tilt/i.test(words) || /\d+FD\d*/.test(h.code||''),
      pull:/pull ?out|janitor/i.test(words) || /Pullout/i.test(role),
      drawers:/drawer|\d+DR\b|-DR\b|\dDR|DRW/i.test(words) || /Drawer/.test(role),
      corner:/^(kCorner|golaCorner|kWallCorner|golaWallCorner|kWallCornerGlass|golaWallCornerGlass)$/.test(role),
      blind:/BlindL$/.test(role) ? 'L' : /BlindR$/.test(role) ? 'R' : null };
  }
  const isMetal=m=>!!m && (m.metalness>0.5 || /\|metal\||anodised|chrome|steel/i.test(m.name||''));
  // a unit's fronts, tagged in its own group's frame (buildModule3D's group: x along its width, +z its face, y up)
  function tagUnit(G, def){
    if(!G || !def || !def.hl || def.d2!=='hl' || def.closureOf || NONE.test(def.hl.role||'')) return;
    // a unit whose drawing says what each front is (SKU Creator V3's units, js/v3_units.js): opened as it says
    const said=tagged(G); if(said.some(o=>o.userData.front.v3)){ G.userData.openUnit={ fronts:said.length };
      // behind glass, what it holds shows while it is shut (PD, 12 Dec 2026: first hazy, then after an open and a close "it
      // starts showing detailing inside, like containers": a unit was filled only when first opened)
      const gl=said.find(o=>o.userData.front.glass && o.userData.front.kind!=='drawer');
      if(gl){ let n=0; const fill=()=>{ if(!G.parent){ if(++n<20) setTimeout(fill, 50); return; } try{ const st=prep(gl); if(st) inside(st); }catch(e){ console.warn('[open3d] glass inside', e); } }; setTimeout(fill, 0); }
      return; }
    const K=kinds(def); G.updateMatrixWorld(true);
    const inv=new THREE.Matrix4().copy(G.matrixWorld).invert(), all=new THREE.Box3(), list=[];
    const u=Math.abs(MM);                                                         // the group's units are feet
    G.traverse(o=>{ if(!o.isMesh || o.name==='reveals' || o.userData.closed) return; const m=[].concat(o.material)[0]; if(!m) return;
      const b=boxIn(o, inv); if(b.isEmpty()) return;
      if(!isMetal(m) && !m.transparent) all.union(b); list.push({ o, b, m }); });
    if(all.isEmpty()) return;
    const W=all.max.x-all.min.x, cx=(all.min.x+all.max.x)/2;
    // an L corner (PD, 11 Dec 2026: "the corner unit in the wall cabinet is a dead unit. It's not opening up"): its two
    // doors meet at the inside of the L, the leaf facing across (along x) away from both ends of the unit, and the door
    // facing out (along z) beside it, its edge at the leaf's front. Found by where they meet, not by which board is
    // foremost: the end panel of the L's other leg stands further forward than either door
    if(K.corner){
      const minH0=120*u, ok=q=>!(isMetal(q.m) && !q.m.transparent) && !q.o.userData.skirting && q.o.visible!==false && (q.b.max.y-q.b.min.y)>=minH0;
      const thinX=q=>{ const b=q.b, sx=b.max.x-b.min.x, sz=b.max.z-b.min.z; return sx<=30*u && sz>=100*u && sx<sz; };
      const thinZ0=q=>{ const b=q.b, sx=b.max.x-b.min.x, sz=b.max.z-b.min.z; return sz<=30*u && sx>=100*u && sz<sx; };
      const mid=b=>(b.min.x+b.max.x)/2, inner=q=>mid(q.b)-all.min.x>40*u && all.max.x-mid(q.b)>40*u;
      const B=list.filter(q=>ok(q) && thinX(q) && inner(q)).sort((a, b)=>(b.b.max.z-b.b.min.z)-(a.b.max.z-a.b.min.z))[0];
      const A=B && list.filter(q=>ok(q) && thinZ0(q) && Math.abs(q.b.max.z-B.b.min.z)<=40*u && (Math.abs(q.b.min.x-B.b.max.x)<=40*u || Math.abs(q.b.max.x-B.b.min.x)<=40*u))
        .sort((a, b)=>(b.b.max.x-b.b.min.x)-(a.b.max.x-a.b.min.x))[0];
      if(A && B){
        let id=0; const tag=(o, t)=>{ o.userData.front=Object.assign({ id:id++, frame:'unit' }, t); return o.userData.front; };
        const a=tag(A.o, { out:[0, 0, 1], kind:'hinged', hinge:mid(B.b)<mid(A.b) ? 'R' : 'L', angle:95, fold:'flat' });
        const b=tag(B.o, { out:[mid(A.b)>mid(B.b) ? 1 : -1, 0, 0], kind:'leaf', on:a.id }); a.leaf=b.id;
        G.userData.openUnit={ fronts:id }; return;
      }
    }
    // a front: a board under 30 mm thick across its face, at least 100 mm wide and 80 high, on the unit's face (an
    // L corner's second leaf faces across, along x); glass counts (a glass front's pane), metal doesn't (handles, plinths)
    // (a skirting, a trim over an oven: under 120 mm high; a unit named with drawers keeps a shallow one, a shoe rack's 95 mm)
    const cand=[], minH=(K.drawers ? 80 : 120)*u, thinZ=q=>{ const b=q.b, sx=b.max.x-b.min.x, sy=b.max.y-b.min.y, sz=b.max.z-b.min.z; return sz<=30*u && sz<Math.min(sx, sy) && sx>=100*u && sy>=minH; };
    // the face: the foremost such board (a vanity's top reaches past its fronts, so the unit's own box won't do)
    const faceZ=Math.max(-Infinity, ...list.filter(q=>!(isMetal(q.m) && !q.m.transparent) && !q.o.userData.skirting && thinZ(q)).map(q=>q.b.max.z));
    list.forEach(q=>{ const { b, m }=q, sx=b.max.x-b.min.x, sy=b.max.y-b.min.y, sz=b.max.z-b.min.z;
      if(isMetal(m) && !m.transparent) return; if(sy<minH || q.o.userData.skirting) return;
      if(thinZ(q) && b.max.z>=faceZ-30*u) cand.push(Object.assign(q, { ax:'z', s:1, w:sx, h:sy }));
      else if(K.corner && sx<=30*u && sx<Math.min(sy, sz) && sz>=100*u) cand.push(Object.assign(q, { ax:'x', s:0, w:sz, h:sy })); });
    // what lies inside another front's outline is on it (a look's inlay, a glass front's pane), not a front of its own
    cand.sort((a, b)=>b.w*b.h-a.w*a.h);
    const fronts=[], within=(a, b, t)=>a.min.x>=b.min.x-t && a.max.x<=b.max.x+t && a.min.y>=b.min.y-t && a.max.y<=b.max.y+t && a.min.z>=b.min.z-t && a.max.z<=b.max.z+t+30*u;
    cand.forEach(q=>{ if(!fronts.some(f=>f.ax===q.ax && within(q.b, f.b, 6*u))) fronts.push(q); });
    // a hidden front stays only where something drawn lies on it (a glass front's pane); one hidden for good is no front
    const onIt=f=>cand.some(q=>q!==f && q.o.visible!==false && q.ax===f.ax && within(q.b, f.b, 6*u));
    for(let i=fronts.length-1;i>=0;i--) if(fronts[i].o.visible===false && !onIt(fronts[i])) fronts.splice(i, 1);
    let F=fronts;
    if(K.blind) F=F.filter(f=>f.ax==='z' && (K.blind==='L' ? (f.b.min.x+f.b.max.x)/2>cx : (f.b.min.x+f.b.max.x)/2<cx));   // the blind panel stays
    F=F.filter(f=>f.w>=100*u);
    // an x-facing leaf looks toward the z-facing front it folds on
    const zf=F.filter(f=>f.ax==='z'), xf=F.filter(f=>f.ax==='x');
    if(xf.length && !zf.length) return;
    xf.forEach(f=>{ const A=zf[0]; f.s=(A.b.min.x+A.b.max.x)/2>(f.b.min.x+f.b.max.x)/2 ? 1 : -1; });
    // a handle on each front: the side it is on says the hinge is on the other
    const handles=list.filter(q=>isMetal(q.m) && !q.m.transparent && (q.b.max.y-q.b.min.y)<1400*u && Math.min(q.b.max.x-q.b.min.x, q.b.max.z-q.b.min.z)<60*u);
    const handleOn=f=>handles.find(q=>{ const c=q.b.getCenter(new THREE.Vector3()); return f.ax==='z' && c.x>f.b.min.x-5*u && c.x<f.b.max.x+5*u && c.y>f.b.min.y-5*u && c.y<f.b.max.y+5*u && q.b.min.z>=f.b.max.z-4*u && q.b.max.z<=f.b.max.z+80*u; });
    let id=0; const tag=(f, t)=>{ f.o.userData.front=Object.assign({ id:id++, frame:'unit', out:f.ax==='z' ? [0, 0, 1] : [f.s, 0, 0] }, t, f.o.visible===false ? { via:'face' } : {}); f.tag=f.o.userData.front; };
    const hingeOf=f=>{ const c=(f.b.min.x+f.b.max.x)/2, hd=handleOn(f);
      if(hd){ const hx=(hd.b.min.x+hd.b.max.x)/2; if(Math.abs(hx-c)>0.15*f.w) return hx>c ? 'L' : 'R'; }
      return Math.abs(c-cx)<0.08*W ? 'L' : c<cx ? 'L' : 'R'; };
    const leftToRight=zf.slice().sort((a, b)=>a.b.min.x-b.b.min.x);
    if(K.corner && xf.length){                                                    // an L corner's folding door
      const A=zf.sort((a, b)=>b.w-a.w)[0], B=xf[0], bx=(B.b.min.x+B.b.max.x)/2, ac=(A.b.min.x+A.b.max.x)/2;
      tag(A, { kind:'hinged', hinge:bx<ac ? 'R' : 'L', angle:95, fold:'flat' }); tag(B, { kind:'leaf', on:A.tag.id }); A.tag.leaf=B.tag.id;
      zf.filter(f=>f!==A).forEach(f=>tag(f, { kind:'hinged', hinge:hingeOf(f) }));
    }
    else if(K.slide && K.fold && leftToRight.length>=2){                          // a sliding folding wardrobe: its leaves in pairs from each end
      const n=leftToRight.length, half=Math.floor(n/2);
      const pair=(A, B, hinge)=>{ tag(A, { kind:'hinged', hinge, angle:84, fold:'accordion' }); tag(B, { kind:'leaf', on:A.tag.id }); A.tag.leaf=B.tag.id; };
      if(n===2) pair(leftToRight[0], leftToRight[1], 'L');
      for(let i=0;n>2 && i+1<=half-1;i+=2) pair(leftToRight[i], leftToRight[i+1], 'L');
      for(let i=n-1;n>2 && i-1>=half;i-=2){ const A=leftToRight[i], B=leftToRight[i-1]; if(B.tag) break; pair(A, B, 'R'); }
      leftToRight.filter(f=>!f.tag).forEach(f=>tag(f, { kind:'slide', slide:(f.b.min.x+f.b.max.x)/2<cx ? 1 : -1 }));
    }
    else if(K.slide){                                                             // sliding doors: each runs over the next, toward the middle
      const lanes=[...new Set(zf.map(f=>Math.round(f.b.max.z/(4*u))))].sort((a, b)=>b-a);
      zf.forEach(f=>{ const c=(f.b.min.x+f.b.max.x)/2; tag(f, { kind:'slide', slide:Math.abs(c-cx)<0.1*W ? -1 : c<cx ? 1 : -1, travel:+(f.w-40*u).toFixed(4), lane:lanes.indexOf(Math.round(f.b.max.z/(4*u))) }); });
    }
    else zf.forEach(f=>{
      const fh=f.h, wide=f.w>=0.45*W;
      if(K.lift) tag(f, { kind:'lift', angle:95 });
      else if(K.pull && fh>=300*u) tag(f, { kind:'pullout' });
      else if(K.flap && fh>=200*u && fh<700*u && wide) tag(f, { kind:'flap', angle:32 });
      else if(K.drawers && fh<470*u && (wide || f.w>fh)) tag(f, { kind:'drawer' });
      else if(fh<300*u && f.w>1.4*fh && f.b.max.y<1100*u) tag(f, { kind:'drawer' });     // a low front wider than it is high: a drawer, whatever the name says
      else tag(f, { kind:'hinged', hinge:hingeOf(f), angle:K.corner ? 95 : 100 });
    });
    // a front the unit's own drawing tagged (js/v3_units.js: a wicker basket on its runners) counts as one of its fronts
    const own=tagged(G).length-id; if(id || own>0) G.userData.openUnit={ fronts:id+Math.max(0, own) };
  }
  const _b3=window.buildModule3D;
  if(typeof _b3==='function') window.buildModule3D=function(def){ const G=_b3.apply(this, arguments);
    try{ if(G && !away()) tagUnit(G, def); }catch(e){ console.warn('[open3d] tag', e); } return G; };

  /* ---------------- a front made ready to move: its pivot, what rides on it ---------------- */
  const up=o=>{ for(let n=o; n; n=n.parent) if(n.userData.openUnit) return n; return null; };
  const nodeGroup=o=>{ for(let n=o; n; n=n.parent) if(n.userData.node) return n; return null; };
  const shownAbove=o=>{ for(let n=o.parent; n; n=n.parent) if(n.visible===false) return false; return true; };
  function unitOf(o){ const t=o.userData.front; if(t && t.unit){ const sc=SC(); const g=sc && sc.getObjectByProperty('uuid', t.unit); if(g) return g; } return nodeGroup(o); }
  function frameOf(o){ const t=o.userData.front||{}; return (t.frame==='unit' && up(o)) || o.parent; }
  const vec=a=>new THREE.Vector3(a[0], a[1], a[2]).normalize();
  // a box in the frame
  // a box in the frame, from each mesh's own bounding box (three r137's setFromObject walks every vertex: a kitchen's worth of
  // fronts took seconds); the world matrices are brought up to date by the caller (prep, the tagging)
  const _m4=new THREE.Matrix4(), _bx3=new THREE.Box3();
  const boxIn=(o, inv)=>{ const b=new THREE.Box3(); o.traverse(x=>{ const g=(x.isMesh || x.isLine) && x.geometry; if(!g || !g.attributes || !g.attributes.position) return;
    if(!g.boundingBox) g.computeBoundingBox(); if(g.boundingBox.isEmpty()) return; _m4.multiplyMatrices(inv, x.matrixWorld); b.union(_bx3.copy(g.boundingBox).applyMatrix4(_m4)); }); return b; };
  const dot=(b, v, end)=>{ // the box's least or greatest along v (an axis vector, either sign)
    const lo=new THREE.Vector3(v.x>0 ? b.min.x : b.max.x, v.y>0 ? b.min.y : b.max.y, v.z>0 ? b.min.z : b.max.z).dot(v);
    const hi=new THREE.Vector3(v.x>0 ? b.max.x : b.min.x, v.y>0 ? b.max.y : b.min.y, v.z>0 ? b.max.z : b.min.z).dot(v);
    return end ? hi : lo; };
  function tagged(root){ const r=[]; root.traverse(o=>{ if(o.userData.front) r.push(o); }); return r; }
  function prep(o){
    let st=S.states.get(o); if(st) return st;
    const t=o.userData.front, frame=frameOf(o); if(!t || !frame) return null;
    frame.updateWorldMatrix(true, true);
    const inv=new THREE.Matrix4().copy(frame.matrixWorld).invert(), ws=new THREE.Vector3(); frame.getWorldScale(ws);
    const u=MM/Math.max(1e-9, Math.abs(ws.y));                                   // a millimetre in the frame
    const out=vec(t.out||[0, 0, 1]), right=new THREE.Vector3().crossVectors(UP, out).normalize(), fb=boxIn(o, inv);
    const face=dot(fb, out, true), back=dot(fb, out, false), r0=dot(fb, right, false), r1=dot(fb, right, true);
    const unitG=unitOf(o), host=up(o) || unitG || frame;
    if(host!==frame) host.updateWorldMatrix(true, true);
    // what rides on it: within its outline across, from just behind its face to 90 mm before it, never another front
    const others=new Set(); tagged(host).forEach(x=>{ if(x!==o) x.traverse(y=>others.add(y)); });
    const mine=new Set(); o.traverse(y=>mine.add(y));
    const riders=[];
    host.traverse(m=>{ if(!m.isMesh || mine.has(m) || others.has(m) || m.name==='reveals' || m.userData.openInside) return;
      for(let p=m.parent; p && p!==host; p=p.parent) if(mine.has(p) || others.has(p) || p.userData.openPivot || p.userData.openInside) return;
      const b=boxIn(m, inv); if(b.isEmpty()) return; const c=b.getCenter(new THREE.Vector3()), cr=c.dot(right);
      if(cr<r0-5*u || cr>r1+5*u || c.y<fb.min.y-5*u || c.y>fb.max.y+5*u) return;
      const mb=dot(b, out, false), mf=dot(b, out, true); if(mb<back-14*u || mf>face+90*u || mf-mb>70*u) return;
      riders.push(m); });
    // its pivot, in the frame: a hinge on its face at its hinge edge, a lift at its top, a flap at its foot
    let lead=null;
    if(t.kind==='leaf'){ const A=tagged(up(o) || unitOf(o) || frame).find(x=>x.userData.front.id===t.on && x!==o); lead=A && prep(A); st=S.states.get(o); if(st) return st; }
    let hinge=t.hinge||'L';
    if(lead){ const ac=lead.fb.getCenter(new THREE.Vector3()).dot(right); hinge=Math.abs(ac-r0)<Math.abs(ac-r1) ? 'L' : 'R'; }
    if(hinge==='auto'){ const hb=boxIn(host, new THREE.Matrix4().copy(frame.matrixWorld).invert()), mid=(dot(hb, right, false)+dot(hb, right, true))/2; hinge=(r0+r1)/2<mid-0.02 ? 'L' : (r0+r1)/2>mid+0.02 ? 'R' : 'L'; }
    // a door with no handle to say its side (a Gola door), beside a corner unit: hinged away from the corner, as a fitter
    // hangs it, so the corner's folding door and this one don't swing into each other (PD, 13 Dec 2026)
    if(t.hinge==='auto' && t.kind==='hinged'){ try{ const sc=SC(), own=unitG;
      const corners=[]; sc && sc.traverse(g=>{ const n=g.userData && g.userData.node; if(!n || g===own || (g.parent && g.parent.userData && g.parent.userData.node)) return;
        const d=(typeof MODULES!=='undefined' && MODULES[n.getAttr('modType')])||{}; if(/corner/i.test(`${d.n||''} ${(d.hl||{}).role||''}`)) corners.push(new THREE.Box3().setFromObject(g)); });
      if(corners.length){ const c=fb.getCenter(new THREE.Vector3()), at=e=>frame.localToWorld(c.clone().addScaledVector(right, e-c.dot(right)).addScaledVector(out, back-c.dot(out)-60*u));
        const nearL=corners.some(b=>b.containsPoint(at(r0-40*u))), nearR=corners.some(b=>b.containsPoint(at(r1+40*u)));
        if(nearL && !nearR) hinge='R'; else if(nearR && !nearL) hinge='L'; } }catch(e){} }
    const P=fb.getCenter(new THREE.Vector3()), along=(v, k)=>P.addScaledVector(v, k-P.dot(v));
    along(out, face);
    if(t.kind==='hinged' || t.kind==='leaf') along(right, hinge==='L' ? r0 : r1);
    if(t.kind==='lift') P.y=fb.max.y; if(t.kind==='flap') P.y=fb.min.y;
    const pv=new THREE.Group(); pv.name='open3d-pivot'; pv.userData.openPivot=true; pv.position.copy(P);
    let par=frame;
    if(lead){ par=lead.pv; lead.pv.updateMatrixWorld(true); pv.position.copy(lead.pv.worldToLocal(frame.localToWorld(P.clone()))); }   // on the leaf it folds with
    par.add(pv); pv.updateMatrixWorld(true); pv.attach(o); riders.forEach(m=>pv.attach(m));
    st={ o, t, pv, frame, host, unitG, out, right, u, P:pv.position.clone(), fb, face, back, r0, r1, hinge, cur:0, to:0, riders };
    S.states.set(o, st); S.states.set(pv, st);
    // how far: a drawer's box runs nearly its depth, a sliding door its width
    const hb=boxIn(host, inv), depth=Math.max(200*u, back-dot(hb, out, false));
    st.depth=depth; st.travel=t.travel || (t.kind==='slide' ? Math.max(0, r1-r0-40*u) : Math.min(depth*0.92, 560*u));
    if(t.kind==='hinged' && t.leaf!=null){ const B=tagged(host).find(x=>x.userData.front.id===t.leaf && x!==o); if(B){ const sb=prep(B); st.leafSt=sb; sb.lead=st; foldAngle(st, sb); } }
    return st;
  }
  // a leaf's turn on its leaf: an L corner's folds flat on the face beside it (its length onto that face, toward that
  // face's hinge); a sliding folding pair's turns back twice the lead's angle, so its far edge runs along the track
  function foldAngle(A, B){
    if(A.t.fold==='accordion'){ B.foldA=(A.hinge==='L' ? 1 : -1)*2*(A.t.angle||84)*Math.PI/180; return; }
    const bb=B.fb, joint=B.pv.parent.localToWorld(B.pv.position.clone()); A.frame.worldToLocal(joint);
    const c=bb.getCenter(new THREE.Vector3()), d=c.clone().sub(joint); d.y=0; d.normalize();
    const e=A.right.clone().multiplyScalar(A.hinge==='L' ? -1 : 1).negate(); // from the joint toward A's hinge edge
    const toHinge=new THREE.Vector3().copy(A.P).sub(joint); toHinge.y=0; if(toHinge.lengthSq()>1e-8) e.copy(toHinge.normalize());
    B.foldA=Math.atan2(d.z*e.x-d.x*e.z, d.x*e.x+d.z*e.z);
  }
  // the pose at an open amount (0 shut, 1 open)
  function pose(st, k){
    const t=st.t, pv=st.pv; st.cur=k;
    if(t.kind==='leaf') return;                                                 // its lead moves it
    const movers=()=>{ if(st.movers===undefined){ st.movers=[]; (st.unitG || st.host).traverse(o=>{ if(o.userData && Array.isArray(o.userData.movers)) st.movers.push(...o.userData.movers); }); }
      st.movers.forEach(fn=>{ try{ fn(k); }catch(e){} }); };
    if(t.own){ movers(); return; }                                              // a front its drawing moves (js/v3_units.js: an L corner's folding door)
    if(t.kind==='hinged'){ const a=Math.min(t.angle||100, st.clearA==null ? 999 : st.clearA)*Math.PI/180*(st.hinge==='L' ? -1 : 1);
      const fold=st.leafSt && t.fold==='flat', ka=fold ? ease(phase(k, 0.3, 1)) : ease(k);
      pv.quaternion.setFromAxisAngle(UP, a*ka);
      if(st.leafSt){ const L=st.leafSt; L.cur=k; L.pv.quaternion.setFromAxisAngle(UP, L.foldA*(fold ? ease(phase(k, 0, 0.36)) : ease(k))); }
      // a fitting the unit's drawing moves with its door (js/v3_units.js: a Magic Corner's trays, CargoMan's shelves), the
      // door first, as Hettich's videos show them
      movers(); }
    else if(t.kind==='lift') pv.quaternion.setFromAxisAngle(st.right, -(t.angle||95)*Math.PI/180*ease(k));
    else if(t.kind==='flap') pv.quaternion.setFromAxisAngle(st.right, (t.angle||32)*Math.PI/180*ease(k));
    else if(t.kind==='slide') pv.position.copy(st.P).addScaledVector(st.right, (t.slide||1)*st.travel*ease(k));
    else pv.position.copy(st.P).addScaledVector(st.out, st.travel*ease(k));      // a drawer, a pull-out
  }
  // the reveals' shadow line behind a unit's fronts stays out while any of them is open (it would stand in the opening)
  function reveals(st){ const host=st.host; let any=false; tagged(host).forEach(x=>{ const s=S.states.get(x); if(s && (s.cur>0 || s.to>0)) any=true; });
    host.traverse(o=>{ if(o.name==='reveals') o.visible=!any; }); }

  /* ---------------- moving ---------------- */
  // how far a door can swing before it would pass into a unit beside it or a wall (PD, 12 Dec 2026: "Opening this cylinder
  // door is basically merging that door into the next drawer and becoming invisible ... It needs to sit on top of the other
  // unit of the drawer and be visible"): its open angle, down from its own in 5 degree steps, the first at which points
  // along it, front and back at its middle height, stand in no other unit and no wall. A door turns on its front edge, so
  // at 90 degrees it stands just in front of its neighbour's face; past that it went into it
  const _wb=new WeakMap(), _id=new THREE.Matrix4();
  const worldBox=o=>{ let b=_wb.get(o); if(!b){ o.updateWorldMatrix(true, true); b=boxIn(o, _id); _wb.set(o, b); } return b; };
  function clearAngle(st){
    const sc=SC(); if(!sc || !st.pv || !st.pv.parent || st.lead) return null;
    const own=nodeGroup(st.o), host=st.host, obst=[];
    sc.traverse(o=>{ if(!o.userData || !o.userData.node || (o.parent && o.parent.userData && o.parent.userData.node) || o===own || o===host) return;
      if(o.visible===false || !shownAbove(o)) return; const b=worldBox(o); if(!b.isEmpty()) obst.push(b); });
    ((sc.userData||{}).walls||[]).forEach(w=>{ if(w.visible!==false){ const b=worldBox(w); if(!b.isEmpty()) obst.push(b); } });
    if(!obst.length) return null;
    const par=st.pv.parent; par.updateWorldMatrix(true, false);
    const W=st.r1-st.r0, dir=st.right.clone().multiplyScalar(st.hinge==='L' ? 1 : -1), T=Math.max(0, st.face-st.back), y=(st.fb.min.y+st.fb.max.y)/2-st.P.y, sh=4*MM;
    const inside=p=>obst.some(b=>p.x>b.min.x+sh && p.x<b.max.x-sh && p.y>b.min.y+sh && p.y<b.max.y-sh && p.z>b.min.z+sh && p.z<b.max.z-sh);
    // a unit right beside its hinge edge: it stops at 90 degrees, where it stays within its own width; past that it leans
    // over the neighbour's front and into a door that opens toward it (PD, 13 Dec 2026: "the doors are ramming into each other")
    let want=st.t.angle||100;
    { const hp=par.localToWorld(st.P.clone().addScaledVector(dir, -30*st.u).addScaledVector(st.out, -40*st.u).setY(st.P.y+y));
      if(inside(hp)) want=Math.min(want, 90); }
    for(let ang=want; ang>=40; ang-=5){ const q=new THREE.Quaternion().setFromAxisAngle(UP, ang*Math.PI/180*(st.hinge==='L' ? -1 : 1));
      let hit=false;
      for(const f of [0.3, 0.6, 1]){ for(const z of [0, -T]){ const v=dir.clone().multiplyScalar(W*f).addScaledVector(st.out, z); v.y=y; v.applyQuaternion(q);
        const p=par.localToWorld(st.P.clone().add(v)); if(inside(p)){ hit=true; break; } } if(hit) break; }
      if(!hit) return ang; }
    return 40;
  }
  const DUR={ hinged:0.62, leaf:0.62, lift:0.6, flap:0.4, slide:0.7, drawer:0.48, pullout:0.52 };
  function go(st, to, now){
    if(st.t.kind==='leaf' && st.lead) st=st.lead;
    st.to=to; if(to>0) inside(st);
    if(to>0 && st.t.kind==='hinged' && !st.t.own && st.clearA===undefined){ try{ st.clearA=clearAngle(st); }catch(e){ st.clearA=null; console.warn('[open3d] clear angle', e); } }
    if(now){ pose(st, to); reveals(st); return st; }
    st.t0=performance.now(); st.from=st.cur; S.anim.add(st); reveals(st); return st;
  }
  function tick(){ if(!S.anim.size) return; const now=performance.now();
    S.anim.forEach(st=>{ const d=(DUR[st.t.kind]||0.55)*1000*(st.leafSt && st.t.fold==='flat' ? 1.6 : 1), k=Math.min(1, (now-st.t0)/d);
      pose(st, st.from+(st.to-st.from)*k); if(k>=1){ S.anim.delete(st); reveals(st); } }); }
  const _loop=window.loop3D;
  if(typeof _loop==='function') window.loop3D=function(){ try{ tick(); }catch(e){ console.warn('[open3d] tick', e); S.anim.clear(); } return _loop.apply(this, arguments); };

  // a front that can move now: tagged, drawn (a front hidden for another drawn in its place stays shut), in the scene
  const movable=o=>!!(o && o.userData.front && shownAbove(o) && (o.visible!==false || o.userData.front.via==='face'));
  function toggle(o, want){
    if(!movable(o)) return null; const st=prep(o); if(!st) return null;
    const lead=st.t.kind==='leaf' && st.lead ? st.lead : st, to=want==null ? (lead.to>0 ? 0 : 1) : want;
    go(lead, to); remember(lead); return lead;
  }
  // which fronts are open, by the plan's item and the front's number: kept while the scene is built again
  function remember(st){ const g=st.unitG, n=g && g.userData.node; if(!n) return;
    const k=S.kept.get(n) || new Set(), id=st.t.id+':'+(st.t.unit ? 'u' : '');
    if(st.to>0) k.add(id); else k.delete(id); if(k.size) S.kept.set(n, k); else S.kept.delete(n); }
  function restore(){ const sc=SC(); if(!sc || !S.kept.size) return;
    sc.children.forEach(g=>{ const k=g.userData.node && S.kept.get(g.userData.node); if(!k) return;
      tagged(g).forEach(o=>{ const id=o.userData.front.id+':'; if(k.has(id) && movable(o)){ const st=prep(o); if(st) go(st, 1, true); } }); });
    sc.traverse(o=>{ const t=o.userData.front; if(!t || !t.unit) return; const g=unitOf(o), k=g && g.userData.node && S.kept.get(g.userData.node);
      if(k && k.has(t.id+':u') && movable(o)){ const st=prep(o); if(st) go(st, 1, true); } }); }
  const _build=window.build3DScene;
  if(typeof _build==='function') window.build3DScene=function(){ S.anim.clear(); const r=_build.apply(this, arguments);
    try{ if(!away()) restore(); }catch(e){ console.warn('[open3d] restore', e); } setTimeout(ui, 0); return r; };

  /* ---------------- what is inside ---------------- */
  const MAT={}, mat=(k, o)=>MAT[k] || (MAT[k]=Object.assign(new THREE.MeshStandardMaterial(Object.assign({ roughness:0.7, metalness:0 }, o)), { name:'open3d-'+k }));
  const lin=h=>new THREE.Color(h).convertSRGBToLinear();
  const M={ tandem:()=>mat('tandem', { color:lin('#c9ccd0'), metalness:0.55, roughness:0.38 }), tandemDark:()=>mat('tandemd', { color:lin('#5d6166'), metalness:0.5, roughness:0.45 }),
    board:()=>mat('board', { color:lin('#ebe7df'), roughness:0.78 }), boardEdge:()=>mat('boarde', { color:lin('#dcd6cb'), roughness:0.8 }),
    chrome:()=>mat('chrome', { color:lin('#d3d7dc'), metalness:0.92, roughness:0.2 }), steel:()=>mat('steel', { color:lin('#b8bcc1'), metalness:0.85, roughness:0.32 }),
    tray:()=>mat('tray', { color:lin('#d9d6d0'), roughness:0.55 }), white:()=>mat('ceramic', { color:lin('#f4f2ee'), roughness:0.25 }),
    glassB:()=>mat('bottle', { color:lin('#5b7a3a'), roughness:0.1, transparent:true, opacity:0.72 }), oil:()=>mat('oil', { color:lin('#d9a933'), roughness:0.15, transparent:true, opacity:0.8 }),
    wood:()=>mat('wood', { color:lin('#b38b5d'), roughness:0.6 }) };
  const CLOTH=['#3d4a5c', '#8a6f5a', '#c9bfae', '#6b2f2a', '#2f3a33', '#d8d2c4', '#9aa3ad', '#4f3b52', '#b9895b', '#22262c', '#a35f45', '#e6dfd2', '#5a6b4a', '#7b8794'];
  const cloth=i=>mat('cloth'+i, { color:lin(CLOTH[i%CLOTH.length]), roughness:0.95 });
  // what was drawn inside, one mesh per material (a unit's contents can be hundreds of small pieces: drawn one by one, a room of
  // open units loses the WebGL context). Not cast into the shadow pass. A piece with userData.keep (from SCOpen.fill) stays as it is.
  function bake(par){
    if(!par) return; par.updateMatrixWorld(true);
    const inv=new THREE.Matrix4().copy(par.matrixWorld).invert(), by=new Map(), drop=[];
    par.traverse(o=>{ if(!o.isMesh || o===par || Array.isArray(o.material) || o.userData.keep || o.userData.openBaked) return; for(let p=o.parent; p && p!==par; p=p.parent) if(p.userData.keep) return;
      const g=o.geometry; if(!g || !g.attributes.position || !g.attributes.normal || !g.attributes.uv || (g.morphAttributes && g.morphAttributes.position)) return;
      const m=new THREE.Matrix4().multiplyMatrices(inv, o.matrixWorld), ng=g.index ? g.toNonIndexed() : g.clone(); ng.applyMatrix4(m);
      if(m.determinant()<0){ ['position', 'normal', 'uv'].forEach(k=>{ const a=ng.attributes[k], n=a.itemSize, v=a.array; for(let i=0;i+2*n<v.length;i+=3*n) for(let j=0;j<n;j++){ const t=v[i+n+j]; v[i+n+j]=v[i+2*n+j]; v[i+2*n+j]=t; } }); }
      if(!by.has(o.material)) by.set(o.material, []); by.get(o.material).push(ng); drop.push(o); });
    drop.forEach(o=>{ o.parent.remove(o); o.geometry.dispose(); });
    by.forEach((gs, mt)=>{ const geo=new THREE.BufferGeometry();
      [['position', 3], ['normal', 3], ['uv', 2]].forEach(([k, n])=>{ let len=0; gs.forEach(g=>len+=g.attributes[k].array.length); const arr=new Float32Array(len); let off=0; gs.forEach(g=>{ arr.set(g.attributes[k].array, off); off+=g.attributes[k].array.length; }); geo.setAttribute(k, new THREE.BufferAttribute(arr, n)); });
      gs.forEach(g=>g.dispose()); geo.computeBoundingSphere(); geo.computeBoundingBox();
      const mesh=new THREE.Mesh(geo, mt); mesh.name='open3d-inside'; mesh.receiveShadow=true; mesh.castShadow=false; mesh.userData.openInside=true; mesh.userData.openBaked=true; par.add(mesh); });
  }
  // a builder in the frame: a box across (a..b along right), up (y), and through (c..d along out)
  function builder(st, par){
    if(S.made) S.made.push(par);
    const { right, out }=st, ax=v=>Math.abs(v.x)>0.5 ? 'x' : 'z';
    const box=(a, b, y0, y1, c, d, m)=>{ if(b-a<=0 || y1-y0<=0 || d-c<=0) return null; const sz={ x:0, y:y1-y0, z:0 }; sz[ax(right)]=b-a; sz[ax(out)]=d-c;
      const g=new THREE.Mesh(new THREE.BoxGeometry(sz.x, sz.y, sz.z), m); g.position.copy(right.clone().multiplyScalar((a+b)/2)).addScaledVector(out, (c+d)/2); g.position.y=(y0+y1)/2;
      g.castShadow=g.receiveShadow=true; g.userData.openInside=true; par.add(g); return g; };
    const cyl=(r, h, x, y, z, m, seg)=>{ const g=new THREE.Mesh(new THREE.CylinderGeometry(r, r, h, seg||18), m); g.position.copy(right.clone().multiplyScalar(x)).addScaledVector(out, z); g.position.y=y+h/2; g.castShadow=true; g.userData.openInside=true; par.add(g); return g; };
    return { box, cyl };
  }
  // the unit's box in its frame, without its fronts and what rides on them
  function bodyOf(st){
    if(st.body) return st.body; const inv=new THREE.Matrix4().copy(st.frame.matrixWorld).invert(), b=new THREE.Box3(), skip=new Set();
    tagged(st.host).forEach(x=>x.traverse(y=>skip.add(y))); [].concat(...tagged(st.host).map(x=>{ const s=S.states.get(x); return s ? s.riders : []; })).forEach(r=>skip.add(r));
    st.host.traverse(o=>{ if(!o.isMesh || skip.has(o) || o.name==='reveals' || o.userData.openInside || o.userData.openPivot) return; for(let p=o.parent; p; p=p.parent) if(p.userData.openPivot) return; const m=[].concat(o.material)[0]; if(!m || isMetal(m) || m.transparent || !o.visible) return; b.union(boxIn(o, inv)); });
    st.body=b.isEmpty() ? boxIn(st.host, inv) : b; return st.body; }
  function fill(kind, st, group, extra){ const def=defOf(st); for(const fn of S.fills){ try{ if(fn(Object.assign({ kind, unit:st.unitG, node:st.unitG && st.unitG.userData.node, def, group, right:st.right.clone(), out:st.out.clone(), up:UP.clone(), u:st.u }, extra||{}))) return true; }catch(e){ console.warn('[open3d] fill', e); } } return false; }
  const defOf=st=>{ const n=st.unitG && st.unitG.userData.node; try{ return n && n.getAttr && (typeof MODULES!=='undefined' ? MODULES[n.getAttr('modType')] : null); }catch(e){ return null; } };
  function inside(st){
    if(st.t.inside===false) return;
    const k=st.t.kind;
    if(k==='drawer' || k==='pullout'){ if(!st.box){ st.box=true; try{ (k==='drawer' ? drawerBox : pullRack)(st); }catch(e){ console.warn('[open3d] inside', e); } } return; }
    const host=st.host; if(S.insides.get(host)) return; S.insides.set(host, true);
    // a unit with its own fitting inside (a corner fitting, a carousel, baskets: js/v3_units.js) is shown as made, never
    // given shelves or things on them
    let fitted=false; host.traverse(o=>{ if(o.userData.fitted) fitted=true; }); if(fitted) return;
    S.made=[]; try{ shelves(st); }catch(e){ console.warn('[open3d] shelves', e); }
    const made=S.made; S.made=null; made.forEach(p=>{ if(p.parent) try{ bake(p); }catch(e){ console.warn('[open3d] bake', e); } });
  }
  // a drawer's box behind its front: tandem sides and back, its bottom, and what a kitchen keeps in it
  function drawerBox(st){
    const u=st.u, B=bodyOf(st), bR0=dot(B, st.right, false), bR1=dot(B, st.right, true), bBack=dot(B, st.out, false);
    const a=Math.max(st.r0, bR0)+31*u, b=Math.min(st.r1, bR1)-31*u, d=st.back-3*u, c=Math.max(bBack+20*u, d-560*u);
    const fh=st.fb.max.y-st.fb.min.y, y0=st.fb.min.y+24*u, h=Math.min(Math.max(70*u, fh-60*u), 250*u), y1=y0+h;
    if(b-a<60*u || d-c<120*u) return;
    const g=new THREE.Group(); g.userData.openInside=true; st.pv.add(g); g.position.set(0, 0, 0);
    // built in the frame, then carried on the pivot as it stands shut
    const tmp=new THREE.Group(); st.frame.add(tmp); const { box, cyl }=builder(st, tmp), T=13*u, defn=defOf(st)||{}, role=((defn.hl||{}).role||'');
    box(a, a+T, y0, y1, c, d, M.tandem()); box(b-T, b, y0, y1, c, d, M.tandem());             // the sides
    box(a+T, b-T, y0, y1-10*u, c, c+16*u, M.board());                                           // the back
    box(a+T, b-T, y0, y0+16*u, c+16*u, d, M.board());                                           // the bottom
    box(a, a+T, y1-12*u, y1, c, d, M.tandemDark()); box(b-T, b, y1-12*u, y1, c, d, M.tandemDark());   // the sides' top caps
    const floor=y0+16*u, W=b-a-2*T, D=d-c-16*u, x0=a+T, z0=c+16*u;
    const said=fill('drawer', st, tmp, { box:{ r0:x0, r1:x0+W, y0:floor, y1, o0:z0, o1:z0+D } });
    if(!said && /^(k|gola)/.test(role)){
      // the top drawer of a stack its cutlery, the next its plates and bowls, a deep one its pots
      const host=st.host, ds=tagged(host).filter(x=>x.userData.front.kind==='drawer').map(x=>{ const s=prep(x); return s ? s.fb.max.y : 0; }).sort((p, q)=>q-p);
      const rank=ds.indexOf(st.fb.max.y), deep=y1-floor>170*u;
      if(rank===0 && !deep){ box(x0+8*u, x0+W-8*u, floor, floor+45*u, z0+10*u, z0+D-10*u, M.tray());   // a cutlery tray, its divisions
        for(let i=1;i<5;i++){ const x=x0+8*u+(W-16*u)*i/5; box(x-2*u, x+2*u, floor+45*u-1*u, floor+50*u, z0+10*u, z0+D-10*u, M.boardEdge()); }
        for(let i=0;i<5;i++){ const xc=x0+8*u+(W-16*u)*(i+0.5)/5; for(let j=0;j<4;j++) box(xc-3*u+j*2*u, xc-1*u+j*2*u, floor+46*u, floor+50*u, z0+60*u, z0+Math.min(D-30*u, 230*u), M.steel()); } }
      else if(!deep || rank===1){ // plates in a rack, bowls stacked
        const n=Math.max(1, Math.floor(W/(300*u)));
        for(let i=0;i<n;i++){ const xc=x0+W*(i+0.5)/n; for(let j=0;j<6;j++) cyl(120*u, 9*u, xc, floor+j*11*u, z0+D*0.35, M.white(), 28); cyl(80*u, 22*u, xc, floor, z0+D*0.75, M.white(), 24); cyl(70*u, 22*u, xc, floor+20*u, z0+D*0.75, M.white(), 24); } }
      else { const n=Math.max(1, Math.floor(W/(280*u))); for(let i=0;i<n;i++){ const xc=x0+W*(i+0.5)/n, r=Math.min(110*u, W/n/2-10*u), hh=Math.min(160*u, y1-floor-20*u);
        cyl(r, hh, xc, floor, z0+D*0.33, M.steel(), 30); cyl(r*1.02, 6*u, xc, floor+hh, z0+D*0.33, M.steel(), 30); cyl(r*0.8, hh*0.8, xc, floor, z0+D*0.75, M.steel(), 30); } } }
    else if(!said && /wardrobe|dresser|bedside|study|living|tv/i.test(role)){ const n=Math.max(1, Math.floor(W/(320*u)));
      for(let i=0;i<n;i++){ let y=floor; for(let j=0;j<3 && y<y1-45*u;j++){ const t=35*u; box(x0+W*i/n+15*u, x0+W*(i+1)/n-15*u, y, y+t, z0+20*u, z0+Math.min(D, 330*u), cloth(i*3+j)); y+=t; } } }
    tmp.updateMatrixWorld(true); [...tmp.children].forEach(m=>g.attach(m)); st.frame.remove(tmp); bake(g);
  }
  // a pull-out's wire rack: posts front and back, its tiers, bottles on a base one, jars and cleaning things on a tall one
  function pullRack(st){
    const u=st.u, B=bodyOf(st), bR0=dot(B, st.right, false), bR1=dot(B, st.right, true), bBack=dot(B, st.out, false);
    const a=Math.max(st.r0, bR0)+28*u, b=Math.min(st.r1, bR1)-28*u, d=st.back-6*u, c=Math.max(bBack+25*u, d-520*u);
    if(b-a<50*u || d-c<150*u) return;
    const y0=st.fb.min.y+30*u, y1=st.fb.max.y-40*u, tall=y1-y0>1000*u, n=tall ? Math.max(4, Math.round((y1-y0)/(380*u))) : 2;
    const tmp=new THREE.Group(); st.frame.add(tmp); const { box, cyl }=builder(st, tmp), r=6*u;
    [c, d-r].forEach(z=>{ box(a, a+r, y0, y1, z, z+r, M.chrome()); box(b-r, b, y0, y1, z, z+r, M.chrome()); });
    const step=(y1-y0-60*u)/n, W=b-a, D=d-c;
    for(let k=0;k<n;k++){ const y=y0+10*u+k*step; box(a, b, y, y+4*u, c, d, M.chrome());
      [y+50*u, y+95*u].forEach(yy=>{ box(a, a+3*u, yy, yy+3*u, c, d, M.chrome()); box(b-3*u, b, yy, yy+3*u, c, d, M.chrome()); });
      if(fill('pullout', st, tmp, { tier:k, box:{ r0:a, r1:b, y0:y+4*u, y1:y+step-10*u, o0:c, o1:d } })) continue;
      const m=Math.max(1, Math.floor(D/(85*u))), rr=Math.min(34*u, W/2-6*u);
      for(let j=0;j<m;j++){ const z=c+D*(j+0.5)/m, hh=tall ? Math.min(step-60*u, 200*u) : Math.min(step-60*u, 250*u);
        if(hh<60*u) continue;
        if(tall && (j+k)%2){ box((a+b)/2-rr, (a+b)/2+rr, y+4*u, y+4*u+hh*0.7, z-30*u, z+30*u, cloth(j+k)); continue; }
        cyl(rr, hh*0.72, (a+b)/2, y+4*u, z, (j+k)%3===0 ? M.glassB() : M.oil(), 20); cyl(rr*0.35, hh*0.22, (a+b)/2, y+4*u+hh*0.72, z, (j+k)%3===0 ? M.glassB() : M.oil(), 14); } }
    const g=new THREE.Group(); g.userData.openInside=true; st.pv.add(g); tmp.updateMatrixWorld(true); [...tmp.children].forEach(m=>g.attach(m)); st.frame.remove(tmp); bake(g);
  }
  // a shutter unit's inside, where its model has none: its shelves, a wardrobe's bays
  function shelves(st){
    const u=st.u, host=st.host, frame=up(st.o) || st.frame, inv=new THREE.Matrix4().copy(frame.matrixWorld).invert();
    const sts=tagged(host).map(x=>S.states.get(x) || prep(x)).filter(Boolean), sameFrame=sts.filter(s=>s.frame===frame);
    if(!sameFrame.length) return;
    const B=bodyOf(st), right=st.right, out=st.out, R0=dot(B, right, false)+18*u, R1=dot(B, right, true)-18*u, Oback=dot(B, out, false)+12*u;
    const front=Math.min(...sameFrame.filter(s=>s.out.equals(out)).map(s=>s.back).concat([dot(B, out, true)]))-20*u;
    const fy0=Math.min(...sameFrame.map(s=>s.fb.min.y)), fy1=Math.max(...sameFrame.map(s=>s.fb.max.y)), Y0=fy0+18*u, Y1=fy1-18*u;
    if(R1-R0<120*u || front-Oback<120*u || Y1-Y0<200*u) return;
    // a board already there (a glass unit keeps its shelves): its own
    let has=false; const own=[]; host.traverse(o=>{ if(!o.isMesh || o.userData.openInside) return; const m=[].concat(o.material)[0]; if(!m || isMetal(m)) return; const b=boxIn(o, inv);
      if(b.max.y-b.min.y<=26*u && b.min.y>Y0+40*u && b.max.y<Y1-40*u && dot(b, right, true)-dot(b, right, false)>=0.6*(R1-R0) && dot(b, out, true)-dot(b, out, false)>0.4*(front-Oback)){ has=true; own.push([b.min.y, b.max.y]); } });
    const def=defOf(st)||{}, h=def.hl||{}, role=h.role||'', words=`${h.name||''} ${def.n||''}`;
    const tmp=new THREE.Group(); tmp.userData.openInside=true; frame.add(tmp);
    const { box, cyl }=builder(Object.assign({}, st, { right, out }), tmp), T=18*u;
    const box0={ r0:R0, r1:R1, y0:Y0, y1:Y1, o0:Oback, o1:front };
    const wardrobe=(window.HL_IS_WARDROBE && HL_IS_WARDROBE(def)) || /^wardrobe|^dresser/i.test(role);
    if(fill(wardrobe ? 'wardrobe' : 'shelves', st, tmp, { box:box0, has })){ tmp.updateMatrixWorld(true); return; }
    if(wardrobe){ let back=false; host.traverse(o=>{ if(back || !o.isMesh || o.userData.openInside) return; const b=boxIn(o, inv); if(dot(b, out, true)-dot(b, out, false)<=25*u && dot(b, out, false)<Oback+20*u && dot(b, right, true)-dot(b, right, false)>0.6*(R1-R0)) back=true; });
      if(!back) box(R0-T, R1+T, Y0-T, Y1+T, Oback-12*u, Oback-4*u, M.board());
      return bays(st, box, cyl, box0, def); }
    // a cylinder unit (PD, 12 Dec 2026: "It should basically have a cylinder and no shelves"): its model's shelves hidden,
    // a domestic gas cylinder on the floor behind its shutter (below)
    if(/cylinder/i.test(words)){
      host.traverse(o=>{ if(!o.isMesh || o.userData.openInside) return; const m=[].concat(o.material)[0]; if(!m || isMetal(m)) return; const b=boxIn(o, inv);
        if(b.max.y-b.min.y<=26*u && b.min.y>Y0+40*u && b.max.y<Y1-40*u && dot(b, right, true)-dot(b, right, false)>=0.6*(R1-R0)) o.visible=false; });
      const fr=sameFrame.filter(s=>s.out.equals(out)), d0=fr.length ? Math.min(...fr.map(s=>dot(s.fb, right, false))) : R0, d1=fr.length ? Math.max(...fr.map(s=>dot(s.fb, right, true))) : R1;
      const r=Math.min(160*u, (R1-R0)/2-10*u, (front-Oback)/2-10*u); if(r<80*u) return;
      const x=Math.min(R1-r-10*u, Math.max(R0+r+10*u, (d0+d1)/2)), z=(Oback+front)/2, floor=Math.min(Y0, fy0, B.min.y), Hc=Math.min(600*u, Y1-floor-20*u);
      // the cylinder as India's 14.2 kg domestic ones are (PD, 12 Dec 2026, with a photo: "a typical LPG cylinder in India"): about
      // 320 across and 600 high, weathered matte red steel with a raised weld seam round its middle, a foot ring with its slots, a
      // round shoulder, the guard ring held over it on three flat straps, and a brass valve with its cap. Its materials are named
      // steel or fitting, so the looks (js/style3d.js) leave them as made.
      const k=Hc/(600*u), s=r/(160*u), R=v=>v*s*u, Y=v=>v*k*u, rnd=(n=>()=>(n=(n*16807)%2147483647)/2147483647)(7);
      const tex=(w, h, f, srgb)=>{ const c=document.createElement('canvas'); c.width=w; c.height=h; f(c.getContext('2d'), w, h); const t=new THREE.CanvasTexture(c); t.wrapS=THREE.RepeatWrapping; t.anisotropy=4; if(srgb) t.encoding=THREE.sRGBEncoding; return t; };
      const once=(key, f)=>MAT[key] || mat(key, f());
      const coat=(x, w, h)=>{ x.fillStyle='#9a2a1b'; x.fillRect(0, 0, w, h);                                                       // red paint, worn: dark patches, paler scuffs, scratches
        for(let i=0;i<w*h/1800;i++){ const cx=rnd()*w, cy=rnd()*h, rr=8+rnd()*w/7, g=x.createRadialGradient(cx, cy, 0, cx, cy, rr), dark=rnd()<0.6;
          g.addColorStop(0, dark ? `rgba(55,20,12,${0.12+0.2*rnd()})` : `rgba(215,115,85,${0.08+0.12*rnd()})`); g.addColorStop(1, 'rgba(0,0,0,0)'); x.fillStyle=g; x.fillRect(cx-rr, cy-rr, 2*rr, 2*rr); }
        for(let i=0;i<w*h/90;i++){ x.fillStyle=`rgba(${rnd()<0.5 ? '60,18,10' : '235,170,140'},${0.04+0.08*rnd()})`; x.fillRect(rnd()*w, rnd()*h, 1+rnd()*4, 1+rnd()*2); }
        x.strokeStyle='rgba(215,160,130,0.22)'; x.lineWidth=1; for(let i=0;i<w/8;i++){ const a=rnd()*w, b=rnd()*h; x.beginPath(); x.moveTo(a, b); x.lineTo(a+(rnd()-0.5)*40, b+(rnd()-0.5)*10); x.stroke(); } };
      const look={ roughness:0.72, metalness:0.06 }, MAP=()=>MAT['lpg-steel'] ? MAT['lpg-steel'].map : tex(512, 512, coat, true);
      const paint=once('lpg-steel', ()=>Object.assign({ map:MAP() }, look)), ring=once('lpg-steel-ring', ()=>Object.assign({ map:MAP(), side:THREE.DoubleSide }, look));
      const foot=once('lpg-steel-foot', ()=>Object.assign({ side:THREE.DoubleSide, map:tex(512, 64, (x, w, h)=>{ coat(x, w, h); x.fillStyle='#1d0e0a';   // its slots, dark inside
          for(let i=0;i<7;i++){ const cx=w*(i+0.5)/7; x.fillRect(cx-w*0.022, h*0.36, w*0.044, h*0.2); } x.beginPath(); x.arc(w*0.07, h*0.68, h*0.05, 0, 7); x.fill(); }, true) }, look));
      const brass=mat('lpg-brass-fitting', { color:lin('#9c7a3e'), metalness:0.85, roughness:0.4 }), cap=mat('lpg-cap-fitting', { color:lin('#4d4840'), metalness:0.6, roughness:0.45 });
      const G=new THREE.Group(); G.position.copy(right.clone().multiplyScalar(x)).addScaledVector(out, z); G.position.y=floor; G.rotation.y=Math.atan2(out.x, out.z); tmp.add(G);
      const add=(geo, m, y, rx)=>{ const g=new THREE.Mesh(geo, m); g.position.y=y; if(rx) g.rotation.x=rx; G.add(g); return g; };
      add(new THREE.LatheGeometry([[0, 44], [60, 45], [104, 51], [134, 62], [151, 78], [159, 98], [160, 120], [160, 278], [163.5, 282], [163.5, 290], [160, 294], [160, 425],
        [158, 446], [152, 463], [141, 478], [125, 491], [104, 501], [80, 508], [54, 513], [36, 515], [30, 518], [30, 528], [0, 528]].map(([a, b])=>new THREE.Vector2(R(a), Y(b))), 48), paint, 0);   // the body, its seam
      add(new THREE.CylinderGeometry(R(142), R(142), Y(62), 56, 1, true), foot, Y(31)); [3, 60].forEach(y=>add(new THREE.TorusGeometry(R(142), R(3.5), 6, 56), paint, Y(y), Math.PI/2));   // the foot ring, its rolled edges
      add(new THREE.CylinderGeometry(R(100), R(100), Y(24), 48, 1, true), ring, Y(588)); [576, 600].forEach(y=>add(new THREE.TorusGeometry(R(100), R(4.5), 6, 48), paint, Y(y), Math.PI/2));   // the guard ring
      [Math.PI/3, Math.PI, -Math.PI/3].forEach(a=>{ const g=add(new THREE.BoxGeometry(R(38), Y(100), R(6)), paint, Y(530)); g.rotation.y=a; g.position.x=Math.sin(a)*R(96); g.position.z=Math.cos(a)*R(96); });   // its three straps
      add(new THREE.CylinderGeometry(R(17), R(17), Y(30), 6), brass, Y(543)); add(new THREE.CylinderGeometry(R(9), R(11), Y(12), 14), brass, Y(564));        // the valve
      { const o=add(new THREE.CylinderGeometry(R(7), R(7), R(26), 10), brass, Y(546)); o.rotation.z=Math.PI/2; o.position.x=R(24); }                          // its outlet
      add(new THREE.CylinderGeometry(R(14), R(14), Y(12), 16), cap, Y(576)); add(new THREE.CylinderGeometry(R(15), R(15), Y(3), 16), cap, Y(571));                // its cap
      G.traverse(o=>{ if(o.isMesh){ o.castShadow=o.receiveShadow=true; o.userData.openInside=true; } });
      return; }
    // a wall unit with the water purifier inside it (js/rules_complete.js puts it there, PD 15 Nov and 11 Dec 2026: "inside a
    // wall cabinet, which you can open and see the filter there"): no shelf or jar through it (PD, 13 Dec 2026: "AquaGuard is
    // against shelves, which doesn't make sense"); its shelves under the purifier's top are taken out, things only above it
    { const node=st.unitG && st.unitG.userData && st.unitG.userData.node, uid=node && node.getAttr && node.getAttr('uid');
      const ro=uid && typeof layer!=='undefined' ? layer.find('.sku').find(n=>n.getAttr('housedIn')===uid) : null;
      if(ro){ const S=(typeof SKUS!=='undefined' && SKUS[ro.getAttr('skuId')])||{}, topY=Y0+((S.h||1.4)*304.8+40)*u;
        host.traverse(o=>{ if(!o.isMesh || o.userData.openInside) return; const m=[].concat(o.material)[0]; if(!m || isMetal(m)) return; const b=boxIn(o, inv);
          if(b.max.y-b.min.y<=26*u && b.min.y>Y0+40*u && b.min.y<topY && dot(b, right, true)-dot(b, right, false)>=0.6*(R1-R0)) o.visible=false; });
        const lv=own.filter(x=>x[0]>=topY).sort((p, q)=>p[0]-q[0]), tops=lv.map(x=>x[1]), bots=lv.slice(1).map(x=>x[0]).concat([Y1]);
        if(!has && Y1-topY>260*u){ const y=topY+10*u; box(R0, R1, y, y+T, Oback, front, M.board()); tops.push(y+T); bots.push(Y1); }
        tops.forEach((y, i)=>{ const y1=bots[i]-30*u; if(y1-y>90*u) things(box, cyl, R0, R1, y, y1, Oback, front, i+5, u); });
        tmp.updateMatrixWorld(true); return; } }
    // its own shelves (a V3 unit's, a glass unit's): a kitchen's things on each and on its bottom, so a glass unit shows
    // them shut as it does open (PD, 12 Dec 2026: the containers showed only after an open and a close)
    if(has && /^(k|gola)/.test(role) && !/sink|oven|micro|chimney|^loft|Loft$/i.test(role+' '+words)){
      const lv=own.sort((p, q)=>p[0]-q[0]).filter((x, i, a)=>!i || x[0]-a[i-1][1]>30*u), tops=[Y0].concat(lv.map(x=>x[1])), bots=lv.map(x=>x[0]).concat([Y1]);
      tops.forEach((y, i)=>{ const y1=bots[i]-30*u; if(y1-y>90*u) things(box, cyl, R0, R1, y, y1, Oback, front, i+(h.group==='Wall' ? 5 : 2), u); });
      tmp.updateMatrixWorld(true); return; }
    if(has || /sink|oven|micro|chimney|^loft|Loft$/i.test(role+' '+words)) return;
    const H=Y1-Y0, n=/^k?Tall|^golaTall|pantry|crockery|Tall/i.test(role) ? Math.max(2, Math.round(H/(380*u))-1) : H>520*u ? (h.group==='Wall' ? 2 : 1) : H>330*u ? 1 : 0;
    const kitchen=/^(k|gola)/.test(role);
    for(let i=1;i<=n;i++){ const y=Y0+H*i/(n+1); box(R0, R1, y-T/2, y+T/2, Oback, front, M.board());
      if(kitchen) things(box, cyl, R0, R1, y+T/2, Math.min(Y1, y+T/2+H/(n+1)-30*u), Oback, front, i+(h.group==='Wall' ? 5 : 0), u); }
    if(kitchen) things(box, cyl, R0, R1, Y0, Y0+H/(n+1)-30*u, Oback, front, h.group==='Wall' ? 9 : 2, u);
  }
  // a few of what a kitchen keeps on a shelf: steel dabbas and jars on a base shelf, cups and glass jars in a wall unit
  function things(box, cyl, a, b, y0, y1, c, d, seed, u){
    const room=y1-y0; if(room<90*u) return; const n=Math.max(1, Math.floor((b-a)/(150*u)));
    for(let i=0;i<n;i++){ const x=a+(b-a)*(i+0.5)/n, kind=(i+seed)%4, h=Math.min(room-20*u, [180, 120, 220, 95][kind]*u), r=[55, 45, 50, 60][kind]*u;
      if(kind===3){ for(let j=0;j<3;j++) cyl(r, 30*u, x, y0+j*28*u, c+(d-c)*0.55, M.white(), 24); continue; }
      cyl(r, h, x, y0, c+(d-c)*(0.35+0.25*((i+seed)%2)), kind===2 ? M.glassB() : M.steel(), 22); }
  }
  // a wardrobe's bays, as it is planned: a partition between them; hanging (a rail, a shelf over it, clothes on hangers),
  // long hanging, shelves (folded stacks), drawers (three inside, at the foot, shelves over them)
  function bays(st, box, cyl, b0, def){
    const u=st.u, n=st.unitG && st.unitG.userData.node, T=18*u, W=b0.r1-b0.r0;
    let list=[]; try{ list=(n && window.HL_INTERNALS_OF ? HL_INTERNALS_OF(n) : []) || []; }catch(e){}
    if(!list.length){ const k=Math.max(1, Math.round(W/(900*u))); list=Array.from({ length:k }, (_, i)=>({ role:['hanging', 'shelves'][i%2], w:W/u/k })); }
    const tot=list.reduce((s, x)=>s+(x.w||1), 0); let x=b0.r0, seed=Math.round(W*1000)%97;
    const rnd=()=>{ seed=(seed*16807+11)%2147483647; return (seed%1000)/1000; };
    const D=b0.o1-b0.o0, zc=b0.o0+D*0.5;
    list.forEach((bay, i)=>{ const w=W*(bay.w||1)/tot, a=x+(i ? T/2 : 0), b=x+w-(i<list.length-1 ? T/2 : 0); x+=w;
      if(i<list.length-1) box(x-T/2, x+T/2, b0.y0, b0.y1, b0.o0, b0.o1-6*u, M.board());
      const top=b0.y1, foot=b0.y0, H=top-foot, role=bay.role;
      const shelf=y=>box(a, b, y-T/2, y+T/2, b0.o0, b0.o1-6*u, M.board());
      const stacks=(y, k)=>{ const m=Math.max(1, Math.floor((b-a)/(330*u))); for(let j=0;j<m;j++){ let yy=y; const sw=(b-a)/m-30*u; for(let q=0;q<k;q++){ const t=(32+rnd()*20)*u; box(a+(b-a)*j/m+15*u, a+(b-a)*j/m+15*u+sw, yy, yy+t, b0.o0+30*u, b0.o0+Math.min(D-20*u, 360*u), cloth(Math.floor(rnd()*99))); yy+=t; } } };
      const hang=(rail, lenMax)=>{ const r=box(a+5*u, b-5*u, rail-12*u, rail+12*u, zc-12*u, zc+12*u, M.chrome());
        for(let xx=a+40*u; xx<b-30*u; xx+=(55+rnd()*45)*u){ const len=Math.min(rail-foot-60*u, (lenMax*(0.55+rnd()*0.45))*u), th=(22+rnd()*26)*u, dep=Math.min(D-50*u, (430+rnd()*60)*u);
          box(xx-th/2, xx+th/2, rail-40*u-len, rail-40*u, zc-dep/2, zc+dep/2, cloth(Math.floor(rnd()*99)));
          box(xx-3*u, xx+3*u, rail-40*u, rail+6*u, zc-dep*0.42, zc+dep*0.42, M.chrome()); }
        return r; };
      if(role==='shelves'){ const k=Math.max(3, Math.round(H/(360*u))); for(let j=1;j<k;j++){ const y=foot+H*j/k; shelf(y); stacks(y+T/2, 3+Math.floor(rnd()*3)); } stacks(foot, 3); }
      else if(role==='drawers'){ const dh=Math.min(220*u, H/8); for(let j=0;j<3;j++){ const y=foot+j*(dh+6*u); box(a+4*u, b-4*u, y, y+dh, b0.o1-40*u, b0.o1-22*u, M.boardEdge()); box((a+b)/2-60*u, (a+b)/2+60*u, y+dh*0.7, y+dh*0.7+12*u, b0.o1-22*u, b0.o1-14*u, M.steel()); }
        const y=foot+3*(dh+6*u)+T; shelf(y); const k=Math.max(2, Math.round((top-y)/(380*u))); for(let j=1;j<k;j++){ const yy=y+(top-y)*j/k; shelf(yy); stacks(yy+T/2, 3); } stacks(y+T/2, 4); }
      else { const long=role==='longHang', railY=long ? top-150*u : Math.min(top-380*u, foot+1650*u); shelf(railY+120*u); stacks(railY+120*u+T/2, 3);
        if(!long && top-railY>800*u){ shelf(railY+480*u); stacks(railY+480*u+T/2, 2); }
        hang(railY, long ? 1500 : 1000);
        if(!long){ const y=foot+260*u; shelf(y); stacks(y+T/2, 2); } }
    });
  }

  /* ---------------- a click ---------------- */
  function frontAt(cx, cy, cam){
    const R=typeof v3_renderer!=='undefined' ? v3_renderer : null, sc=SC(); if(!R || !sc || !cam) return null;
    const b=R.domElement.getBoundingClientRect(), rc=new THREE.Raycaster(); rc.setFromCamera(new THREE.Vector2(((cx-b.left)/b.width)*2-1, -((cy-b.top)/b.height)*2+1), cam);
    rc.layers.enableAll && rc.layers.enableAll();
    for(const h of rc.intersectObjects(sc.children, true)){
      const o=h.object; let vis=true; for(let n=o; n; n=n.parent) if(n.visible===false){ vis=false; break; } if(!vis || o.userData.ui) continue;
      for(let n=o; n; n=n.parent){ const st=S.states.get(n); if(st) return st.o; if(n.userData.front) return n; if(n.userData.node || n.userData.room) break; }
      // a unit's own part, not a front: one open front of it closes when its inside is clicked
      let g=o; while(g && !g.userData.node && !g.userData.room) g=g.parent; if(!g || !g.userData.node) return null;
      return null;
    }
    return null;
  }
  function click(cx, cy, cam){
    if(!S.mode || away()) return false; const o=frontAt(cx, cy, cam || (typeof v3_cam!=='undefined' ? v3_cam : null)); if(!o) return false;
    return !!toggle(o);
  }

  /* ---------------- a room's units ---------------- */
  function roomNow(){
    const sel=(typeof selected!=='undefined' && selected && selected.getLayer && selected.getLayer()) ? selected : null;
    if(sel && sel.hasName && sel.hasName('room')) return sel;
    if(sel && typeof roomOf==='function'){ const r=roomOf(sel); if(r) return r; }
    // where the walk stands, else what the dollhouse looks at
    let p=null; const ws=window.Walk3D && Walk3D.state && Walk3D.state();
    const sc=SC(); if(!sc) return null;
    const floors=[]; sc.traverse(o=>{ if(o.userData.room && o.geometry && o.geometry.parameters && o.geometry.parameters.height===0.1) floors.push(o); });
    if(ws && typeof v3_cam!=='undefined') p=v3_cam.getWorldPosition(new THREE.Vector3());
    else if(typeof v3_controls!=='undefined' && v3_controls && v3_controls.target) p=v3_controls.target.clone();
    if(!p) return null;
    let best=null, bd=Infinity; floors.forEach(f=>{ const b=new THREE.Box3().setFromObject(f); if(p.x>=b.min.x && p.x<=b.max.x && p.z>=b.min.z && p.z<=b.max.z){ const a=(b.max.x-b.min.x)*(b.max.z-b.min.z); if(a<bd){ bd=a; best=f.userData.room; } } });
    return best;
  }
  function frontsIn(room){
    const sc=SC(); if(!sc) return []; const r=[];
    sc.traverse(o=>{ if(!o.userData.front || !movable(o)) return; const g=unitOf(o), n=g && g.userData.node;
      if(room && !(n && typeof roomOf==='function' && roomOf(n)===room)) return; r.push(o); });
    return r;
  }
  function openRoom(room){
    room=room===undefined ? roomNow() : room; const list=frontsIn(room); let n=0;
    list.forEach(o=>{ const t=o.userData.front; if(t.kind==='leaf') return;
      // a sliding door: those on the front track only, each bay behind them shows
      if(t.kind==='slide' && t.lane>0) return;
      if(toggle(o, 1)) n++; });
    return { room:room ? (room.getAttr('roomLabel')||room.getAttr('rtype')||'room') : 'the home', fronts:n };
  }
  function closeAll(){ const sc=SC(); if(!sc) return 0; let n=0; sc.traverse(o=>{ const st=o.userData.front && S.states.get(o); if(st && st.t.kind!=='leaf' && st.to>0){ toggle(o, 0); n++; } }); S.kept.clear(); return n; }

  /* ---------------- the menu ---------------- */
  function place(el){
    const box=BOX(); if(!box) return; const ids=['v3Kit', 'v3Style', 'v3Light'];
    const ref=ids.map(id=>document.getElementById(id)).find(e=>e && e.offsetWidth);
    if(ref){ const b=ref.querySelector('.vk-b, .st-b, .lt-b')||ref, x=ref.offsetLeft+b.offsetWidth+8, bw=(el.querySelector('.op-b')||el).offsetWidth||110;
      if(x+bw>box.clientWidth-8){ el.style.left=Math.max(8, Math.min(ref.offsetLeft, box.clientWidth-bw-8))+'px'; el.style.top=(ref.offsetTop+b.offsetHeight+6)+'px'; }
      else { el.style.left=x+'px'; el.style.top=ref.offsetTop+'px'; } }
    else { el.style.left='12px'; el.style.top='140px'; }
    const m=el.querySelector('.op-m'); if(m){ const over=el.offsetLeft+270-(box.clientWidth-8); m.style.left=over>0 ? -Math.min(over, el.offsetLeft-8)+'px' : '0'; } }
  function ui(){
    const box=BOX(); if(!box || away()) return; let el=document.getElementById('v3Open');
    if(!el){ el=document.createElement('div'); el.id='v3Open'; box.appendChild(el);
      const st=document.createElement('style'); st.textContent=`
      #v3Open{ position:absolute; z-index:4; font:700 12.5px Lato,Arial; color:#33363d; }
      #v3Open .op-b{ display:flex; align-items:center; gap:6px; background:rgba(236,239,244,.94); border:1px solid #e3e6ec; border-radius:11px; padding:3px; box-shadow:0 6px 18px -10px rgba(20,30,60,.45); cursor:pointer; }
      #v3Open .op-b span{ background:#fff; border-radius:8px; padding:6px 11px; color:#284180; box-shadow:0 1px 3px rgba(20,30,60,.18); white-space:nowrap; }
      #v3Open.on .op-b span{ background:#284180; color:#fff; } #v3Open .op-b i{ font-style:normal; color:#8a8f96; padding-right:6px; font-size:10px; }
      #v3Open .op-m{ position:absolute; top:calc(100% + 6px); left:0; width:262px; background:#fff; border:1px solid #e3e6ec; border-radius:12px; padding:6px; box-shadow:0 14px 34px -12px rgba(20,30,60,.45); display:none; }
      #v3Open.open .op-m{ display:block; }
      #v3Open .op-o{ display:block; width:100%; border:none; background:none; border-radius:8px; padding:7px 8px; cursor:pointer; text-align:left; font:700 12.5px Lato,Arial; color:#1b2230; }
      #v3Open .op-o:hover{ background:#f5f8fe; } #v3Open .op-o.on{ background:#EAF4FB; color:#284180; }
      #v3Open .op-o small{ display:block; font-weight:500; color:#646363; font-size:11px; margin-top:1px; }
      #v3Open .op-n{ padding:6px 8px 3px; color:#646363; font-weight:500; font-size:11px; border-top:1px solid #eef0f4; margin-top:4px; line-height:1.4; }`;
      document.head.appendChild(st);
      el.addEventListener('click', e=>{ const o=e.target.closest('[data-op]'); if(o){ act(o.dataset.op); return; } if(e.target.closest('.op-b')) el.classList.toggle('open'); });
      ['pointerdown', 'pointerup', 'wheel', 'keydown'].forEach(t=>el.addEventListener(t, e=>e.stopPropagation()));
      document.addEventListener('pointerdown', e=>{ if(!el.contains(e.target)) el.classList.remove('open'); });
      window.addEventListener('resize', ()=>place(el));
      ['v3Kit', 'v3Style', 'v3Light'].forEach(id=>{ const r=document.getElementById(id); if(r && typeof MutationObserver!=='undefined') new MutationObserver(()=>place(el)).observe(r, { attributes:true, attributeFilter:['style'] }); }); }
    const open=el.classList.contains('open'), r=roomNow(), rn=r ? (r.getAttr('roomLabel')||'this room') : 'the home';
    el.classList.toggle('on', S.mode);
    el.innerHTML=`<div class="op-b" title="Open the units: shutters, drawers, pull-outs, sliding doors (drawn only: the design and the quote stay as they are)"><span>${S.mode ? 'Open: click a front' : 'Open units'}</span><i>▾</i></div>
      <div class="op-m">
        <button class="op-o ${S.mode ? 'on' : ''}" data-op="mode">${S.mode ? '✓ ' : ''}Click to open<small>A click on a shutter, drawer or sliding door opens it, and again closes it. Off: a click selects, as before.</small></button>
        <button class="op-o" data-op="room">Open every unit in ${esc(rn)}<small>Shutters swing, drawers and pull-outs come out, sliding doors run aside.</small></button>
        <button class="op-o" data-op="close">Close them all</button>
        <div class="op-n">Drawn only: the plan, the design and the quote stay as they are.</div>
      </div>`;
    el.classList.toggle('open', open); place(el); requestAnimationFrame(()=>place(el));
  }
  const esc=t=>String(t).replace(/[&<>"]/g, c=>({ '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;' })[c]);
  function setMode(on){ S.mode=!!on; try{ localStorage.setItem(KEY, S.mode ? '1' : '0'); }catch(e){} ui(); return S.mode; }
  function act(a){
    const el=document.getElementById('v3Open');
    if(a==='mode') setMode(!S.mode);
    else if(a==='room'){ if(!S.mode) setMode(true); openRoom(); if(el) el.classList.remove('open'); }
    else if(a==='close'){ closeAll(); if(el) el.classList.remove('open'); }
  }
  const _enter=window.enter3D;
  if(typeof _enter==='function') window.enter3D=function(){ const r=_enter.apply(this, arguments); setTimeout(ui, 0); return r; };
  const _sel=window.selectNode;
  if(typeof _sel==='function') window.selectNode=function(){ const r=_sel.apply(this, arguments); try{ const el=document.getElementById('v3Open'); if(el && el.offsetWidth && !el.classList.contains('open')) ui(); }catch(e){} return r; };

  window.SCOpen={ mode:v=>v===undefined ? S.mode : setMode(v), click, toggle:(o, w)=>!!toggle(o, w), openRoom, closeAll, fill:fn=>{ if(typeof fn==='function') S.fills.push(fn); },
    tag:tagUnit, roomNow,
    // the front a mesh belongs to (js/select_trail.js: one drawer or shutter selected), whether it stands open
    frontOf:o=>{ for(let n=o; n; n=n.parent){ const st=S.states.get(n); if(st) return st.o; if(n.userData.front) return n; if(n.userData.node || n.userData.room) break; } return null; },
    isOpen:o=>{ const st=o && S.states.get(o); return !!(st && st.to>0); },
    state:()=>{ const sc=SC(), r={ mode:S.mode, fronts:0, open:0, kinds:{} }; if(!sc) return r; sc.traverse(o=>{ const t=o.userData.front; if(!t) return; r.fronts++; r.kinds[t.kind]=(r.kinds[t.kind]||0)+1; const st=S.states.get(o); if(st && st.to>0 && t.kind!=='leaf') r.open++; }); return r; } };
})();
