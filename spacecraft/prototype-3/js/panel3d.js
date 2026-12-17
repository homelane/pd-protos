/* ===================== js/panel3d.js: drawn wall panels in 3D =====================
   The wall panels a designer draws on a wall's elevation (js/panel_draw.js, PD 11 Dec 2026) built for real in the live 3D
   view, on every scene built (after js/style3d.js, so a look's styling never hides them):
   - the board: the outline cut from a board of its thickness, in its catalogue shade, standing off the wall as built
   - vertical or horizontal beads: half-round solids side by side, each cut where the outline ends
   - curved beads: half-round beads bent along the outline, ring inside ring
   - flutes: rounded ridges on a darker ground, so the grooves read in the room's light
   - a frame in brass or black along the outline, and a cove light: a warm strip behind the lit edges washing the wall
   Drawing only: the plan, the quote and the design are panel_draw.js's. Off where panel_draw.js is (the deployed build),
   in the engine run headless and in v4 for visitors' bake. */
(function(){
  if(typeof THREE==='undefined' || window.SC_DEPLOY || window.SC_HEADLESS) return;
  const MMF=304.8, MM=1/MMF;
  const away=()=>typeof window.SC4X_BAKE==='function' || !window.SCPanels;
  const _mats={};
  function finMat(fk, darker){
    const key=(fk||'')+(darker ? ':ground' : ''); if(_mats[key]) return _mats[key];
    const FN=typeof FINISHES!=='undefined' ? FINISHES : {}, f=FN[fk];
    let m=null; try{ if(f && window.HL_shutterMat) m=HL_shutterMat(fk, f); }catch(e){ m=null; }
    if(!m) m=new THREE.MeshStandardMaterial({ color:new THREE.Color((f||{}).col||'#7a5a3e'), roughness:0.6 });
    if(darker){ m=m.clone(); m.color=(m.color||new THREE.Color(1, 1, 1)).clone().multiplyScalar(0.55); m.userData=Object.assign({}, m.userData, { panelGround:true }); }
    return (_mats[key]=m); }
  const METAL={ brass:()=>new THREE.MeshStandardMaterial({ color:0xb8913f, metalness:0.85, roughness:0.32 }), black:()=>new THREE.MeshStandardMaterial({ color:0x1d1d1f, metalness:0.5, roughness:0.45 }) };
  const glowMat=()=>new THREE.MeshBasicMaterial({ vertexColors:true, transparent:true, depthWrite:false, blending:THREE.AdditiveBlending, side:THREE.DoubleSide });
  const stripMat=()=>new THREE.MeshBasicMaterial({ color:0xffd49a });

  // a room's wall face, as the scene lays the room (js/style3d.js rooms): the inside corner on the left as you face the
  // wall, x along it, y up, z out into the room (ft)
  function frame(room, side){
    const C=typeof _layoutCenter==='function' ? _layoutCenter() : { ctrX:0, ctrZ:0 }, HT=(typeof WALL_T==='number' ? WALL_T : 0.42)/2;
    const x=room.x()/FT-C.ctrX, z=room.y()/FT-C.ctrZ, w=room.width()/FT, h=room.height()/FT;
    return side==='T' ? { p:[x+HT, z+HT], r:0 } : side==='B' ? { p:[x+w-HT, z+h-HT], r:Math.PI } : side==='L' ? { p:[x+HT, z+h-HT], r:Math.PI/2 } : { p:[x+w-HT, z+HT], r:-Math.PI/2 }; }

  function panelMesh(p){
    const G=SCPanels.geom, P=G.poly(p.pts); if(P.length<3) return null;
    const g=new THREE.Group(), f=p.fill||{}, kind=f.kind||'plain', bead=f.bead||20, b=G.build(p), z0=b.off, face=b.off+b.board;
    const shape=new THREE.Shape(P.map(q=>new THREE.Vector2(q[0], q[1])));
    // the board, its faces mapped at the size the finishes are drawn for (600 mm a repeat, as the units' are)
    const boardMat=finMat(p.fin, kind==='flutes'), beadMat=finMat(p.bfin||p.fin);
    const bg=new THREE.ExtrudeGeometry(shape, { depth:kind==='flutes' ? b.board-b.relief : b.board, bevelEnabled:false, curveSegments:1 });
    const uv=bg.attributes.uv; for(let i=0;i<uv.count;i++) uv.setXY(i, uv.getX(i)/600, uv.getY(i)/600);
    const board=new THREE.Mesh(bg, boardMat); board.position.z=z0; board.castShadow=true; board.receiveShadow=true; g.add(board);
    const top=kind==='flutes' ? z0+b.board-b.relief : face;
    // straight beads and flutes' ridges: one solid each, all of a panel in one draw
    const lines=G.fillLines(p, P);
    if(lines.length && kind!=='curved'){
      const horiz=kind==='hbeads', cyl=new THREE.CylinderGeometry(bead/2, bead/2, 1, 14, 1, false), im=new THREE.InstancedMesh(cyl, beadMat, lines.length);
      const q=new THREE.Quaternion(); if(horiz) q.setFromAxisAngle(new THREE.Vector3(0, 0, 1), Math.PI/2);
      const M=new THREE.Matrix4(), flat=kind==='flutes' ? b.relief/(bead/2) : 1;
      lines.forEach((L, i)=>{ const a=L[0], c=L[L.length-1], len=Math.max(1, horiz ? c[0]-a[0] : c[1]-a[1]);
        M.compose(new THREE.Vector3((a[0]+c[0])/2, (a[1]+c[1])/2, top), q, new THREE.Vector3(1, len, flat)); im.setMatrixAt(i, M); });
      im.instanceMatrix.needsUpdate=true; im.castShadow=true; im.receiveShadow=true; g.add(im); }
    // curved beads: bent along each ring
    if(kind==='curved') lines.forEach(L=>{ if(L.length<2) return; const pts=L.map(q=>new THREE.Vector3(q[0], q[1], top)), closed=L.length>3 && L[0][0]===L[L.length-1][0] && L[0][1]===L[L.length-1][1];
      if(closed) pts.pop(); const curve=new THREE.CatmullRomCurve3(pts, closed, 'centripetal');
      const tg=new THREE.TubeGeometry(curve, Math.min(600, Math.max(24, pts.length*3)), bead/2, 10, closed), m=new THREE.Mesh(tg, beadMat); m.castShadow=true; m.receiveShadow=true; g.add(m); });
    // the frame along the outline
    if(p.frame && p.frame!=='none' && METAL[p.frame]){ const pts=P.map(q=>new THREE.Vector3(q[0], q[1], face+2));
      const tg=new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts, true, 'catmullrom', 0.05), Math.min(800, pts.length*3), 7, 8, true), m=new THREE.Mesh(tg, METAL[p.frame]()); m.castShadow=true; g.add(m); }
    // the cove: a warm strip behind each lit edge and its light on the wall around it
    const lit=G.litEdges(p, P);
    if(lit.edges.length){ const pos=[], col=[], R=170, strips=[], top=(typeof WALL_H==='number' ? WALL_H : 9)*MMF-4, clampV=v=>Math.max(1, Math.min(top, v));   // the wash stays on the wall
      lit.edges.forEach(([a, c, n])=>{ const o=[n[0]*R, n[1]*R];
        // the wash: bright at the panel's edge, gone 170 mm out (the inner edge a little under the panel, so no seam shows)
        const A=[a[0]-n[0]*25, a[1]-n[1]*25], C=[c[0]-n[0]*25, c[1]-n[1]*25];
        [[A, 1], [C, 1], [[c[0]+o[0], c[1]+o[1]], 0], [A, 1], [[c[0]+o[0], c[1]+o[1]], 0], [[a[0]+o[0], a[1]+o[1]], 0]].forEach(([q, k])=>{ pos.push(q[0], clampV(q[1]), 1.5); col.push(1, 0.8, 0.52, k*0.55); });
        strips.push([a, c, n]); });
      const gg=new THREE.BufferGeometry(); gg.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); gg.setAttribute('color', new THREE.Float32BufferAttribute(col, 4));
      const wash=new THREE.Mesh(gg, glowMat()); wash.renderOrder=2; g.add(wash);
      strips.forEach(([a, c, n])=>{ const len=Math.hypot(c[0]-a[0], c[1]-a[1]); if(len<2) return; const s=new THREE.Mesh(new THREE.BoxGeometry(len, 8, Math.max(4, z0*0.6)), stripMat());
        s.position.set((a[0]+c[0])/2-n[0]*12, (a[1]+c[1])/2-n[1]*12, Math.max(2, z0*0.5)); s.rotation.z=Math.atan2(c[1]-a[1], c[0]-a[0]); g.add(s); }); }
    g.userData.panel=p.id; g.userData.cove=lit.len; g.userData.top=G.bbox(P);
    return g; }

  function addAll(scene){
    const all=SCPanels.all(); if(!all.length) return 0; let lights=0;
    all.forEach(({ room, p })=>{ try{ const m=panelMesh(p); if(!m) return; const F=frame(room, p.side), w=new THREE.Group();
      m.scale.setScalar(MM); w.add(m); w.position.set(F.p[0], 0, F.p[1]); w.rotation.y=F.r; w.userData.drawnPanel=p.id; w.userData.styling='panel';
      // a little real light from a lit panel's top, for the room around it (two at most: every light costs the whole frame)
      if(m.userData.cove && lights<2){ const B=m.userData.top, L=new THREE.PointLight(0xffc98c, 0.5, 9, 2); L.position.set((B.u0+B.u1)/2*MM, B.v1*MM+0.15, 0.45); w.add(L); lights++; }
      scene.add(w); }catch(e){ console.warn('[panel3d]', e); } });
    return all.length; }

  const _build=(window.SCPanel3D && SCPanel3D._raw) || window.build3DScene;
  if(typeof _build==='function') window.build3DScene=function(){
    const r=_build.apply(this, arguments);
    if(away()) return r;
    const scene=typeof v3_scene!=='undefined' ? v3_scene : null;
    if(scene) try{ scene.userData.drawnPanels=addAll(scene); }catch(e){ console.warn('[panel3d]', e); }
    return r; };
  window.SCPanel3D={ _raw:_build, mesh:panelMesh };
})();
