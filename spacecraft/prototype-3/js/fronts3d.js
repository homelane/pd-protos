/* ===================== SpaceCraft Canvas: glass and mirror fronts =====================
   PD, 17 Oct 2026: take glass on SpaceCraft, a mirror, on the front of a wardrobe, and show how it looks.

   - A unit's doors in mirror, or in clear, frosted, fluted or bronze glass: picked on the selected unit's panel
     (Fronts), where SKU Creator offers that finish on the unit (its finishes.cost) and has not switched it off
     (closed_finishes). Drawers keep the unit's own finish.
   - It is a finish of its own, fr:<kind>|<the finish under it>, so it is saved with the home, undone, copied and
     priced like any finish: the unit's price in glass or mirror is its SKU Creator cost in that finish over its cost
     in its own (js/hl_catalogue.js HL_PRICE), and the visible sides stay in laminate, as the CIDs say.
   - In 3D a mirror reflects the room (a planar reflection, rendered only while the mirror is on screen), glass is
     glass in an aluminium frame (frosted blurs what is behind it, fluted ribs it, bronze tints it), and a wardrobe
     behind glass has its clothes on the rail and folded below, with a warm strip light, so the glass has something to show.
   - Look at it: the walk-through, standing in front of the unit at eye height, so the mirror shows the room behind you.
   Loaded after js/kitchen_styles.js and js/unit_tools.js; the headless engine runs it (the finishes and their prices),
   never its 3D. */
(function(){
  if(typeof FINISHES==='undefined') return;
  const KINDS={
    mirror:  { n:'Mirror',        fam:'mirror' },
    clear:   { n:'Clear glass',   fam:'glass' },
    frosted: { n:'Frosted glass', fam:'glass' },
    fluted:  { n:'Fluted glass',  fam:'glass' },
    bronze:  { n:'Bronze glass',  fam:'glass' },
  };
  const ORDER=['mirror','clear','frosted','fluted','bronze'];
  const parse=fk=>{ const m=/^fr:([a-z]+)\|(.+)$/.exec(fk||''); return m && KINDS[m[1]] ? { kind:m[1], base:m[2] } : null; };
  const baseOf=fk=>{ const p=parse(fk); return p ? p.base : fk; };
  const keyOf=(kind, fk)=>`fr:${kind}|${baseOf(fk)}`;
  // the finish: the one under it (its colour for the plan, the sides and drawers), priced in glass or mirror
  function ensure(fk){
    const p=parse(fk); if(!p) return false; if(FINISHES[fk]) return true;
    const b=FINISHES[p.base] || FINISHES.oak || {}, K=KINDS[p.kind];
    FINISHES[fk]=Object.assign({}, b, { n:`${K.n}, on ${b.n || 'its finish'}`, fcode:K.fam, fronts:p.kind, frontsBase:p.base, mirror:p.kind==='mirror', tex:null });
    return true;
  }
  // anything that reads a finish: make sure a glass or mirror one is there first (a home opened, a step undone)
  const _redraw=window.redrawModule;
  if(typeof _redraw==='function') window.redrawModule=function(g){ try{ ensure(g && g.getAttr && g.getAttr('finish')); }catch(e){} return _redraw.apply(this, arguments); };
  const _fam=window.HL_FAMILY;
  if(typeof _fam==='function') window.HL_FAMILY=fk=>{ ensure(fk); return _fam(fk); };

  // what a unit can take: the finishes SKU Creator offers it in, not switched off
  const defOf=g=>(typeof MODULES!=='undefined' && MODULES[g.getAttr('modType')]) || {};
  function offered(g){
    const h=defOf(g).hl;
    // on Catalogue V3 a hinged or sliding wardrobe takes V3's glass and mirror fronts (SKU Creator V3 loop WF, live 11 Dec
    // 2026), priced or not: V3's placement before its pricing (PD, 11 Dec 2026); PD, 15 Dec 2026: "a fluted glass wardrobe
    // in the master bedroom"
    if(h && window.SC_CATALOGUE_PICK==='v3' && h.group==='Wardrobe' && /^(wardrobe|sliding)/i.test(h.role||'') && !/Filler|Loft|Panel/i.test(h.role||'')) return ORDER.slice();
    if(!h || !h.finishes || !h.finishes.cost) return [];
    const off=new Set(h.closed_finishes || []);
    return ORDER.filter(k=>h.finishes.cost[KINDS[k].fam] && !off.has(KINDS[k].fam));
  }
  // doors to put glass on: a unit whose fronts include a door (not a run of drawers, not a filler or a panel)
  const hasDoors=g=>{ const d=defOf(g), h=d.hl||{}; return d.d2==='hl' && !/Filler|Panel|panel|loft/i.test(h.role||'') && !/Drawer$|3DR|2DR/.test(h.code||'') && offered(g).length>0; };
  function setFronts(g, kind){
    const fk=g.getAttr('finish'), next=kind ? keyOf(kind, fk) : baseOf(fk);
    if(next===fk) return;
    ensure(next); g.setAttr('finish', next);
    redrawModule(g); repriceModule(g);
    if(typeof updateSummary==='function') updateSummary();
    if(typeof renderProps==='function') renderProps();
    if(typeof layer!=='undefined') layer.batchDraw();
    if(window.SCUnitTools && SCUnitTools.check) try{ SCUnitTools.check(); }catch(e){}
    if(typeof refresh3DIfActive==='function') refresh3DIfActive();
  }

  /* ---------------- the unit's panel: Fronts, and Look at it ---------------- */
  const CSS=`#prop .fr{ margin:8px 0 10px; padding:9px 10px; border:1px solid #e5e5e5; border-radius:10px; background:#fafaf8; }
  #prop .fr-h{ font-size:11px; font-weight:700; color:#284180; text-transform:uppercase; letter-spacing:.04em; margin-bottom:6px; display:flex; align-items:center; gap:6px; }
  #prop .fr-h small{ text-transform:none; letter-spacing:0; font-weight:400; color:#646363; }
  #prop .fr-o{ display:flex; flex-wrap:wrap; gap:4px; }
  #prop .fr-o button{ font:inherit; font-size:11.5px; padding:4px 9px; border-radius:999px; border:1px solid #d2d2d2; background:#fff; cursor:pointer; display:inline-flex; align-items:center; gap:5px; }
  #prop .fr-o button.on{ background:#284180; border-color:#284180; color:#fff; }
  #prop .fr-o i{ width:11px; height:11px; border-radius:3px; display:inline-block; border:1px solid rgba(0,0,0,.15); }
  #prop .fr-look{ margin-top:7px; font:inherit; font-size:12px; font-weight:700; color:#284180; background:#eaf4fb; border:1px solid #8cc0e5; border-radius:8px; padding:6px 10px; cursor:pointer; width:100%; }`;
  const st=document.createElement('style'); st.textContent=CSS; document.head.appendChild(st);
  const SWATCH={ mirror:'linear-gradient(135deg,#eef3f5,#a9b8bf 55%,#eef3f5)', clear:'linear-gradient(135deg,#f3fbf9,#cfe6e1)', frosted:'#e9efef', fluted:'repeating-linear-gradient(90deg,#d7e7e4 0 3px,#f2f8f7 3px 6px)', bronze:'linear-gradient(135deg,#d3b48f,#9c7a55)' };
  function panel(){
    const g=typeof selected!=='undefined' ? selected : null, el=document.getElementById('prop');
    if(!el || !g || !g.getAttr || !g.getAttr('isModular') || !defOf(g).hl) return;
    if(el.querySelector('.fr')) return;
    const can=hasDoors(g), now=parse(g.getAttr('finish'));
    const box=document.createElement('div'); box.className='fr';
    box.innerHTML=(can ? `<div class="fr-h">Fronts <small>${now ? 'drawers keep its finish' : 'the doors in glass or a mirror'}</small></div>`
        + `<div class="fr-o"><button data-fr="" class="${now ? '' : 'on'}">Its finish</button>`
        + offered(g).map(k=>`<button data-fr="${k}" class="${now && now.kind===k ? 'on' : ''}"><i style="background:${SWATCH[k]}"></i>${KINDS[k].n}</button>`).join('') + `</div>` : '')
      + `<button class="fr-look" data-look title="Walk up to it in 3D, at eye height">Look at it in 3D</button>`;
    const anchor=el.querySelector('.ut') || el.querySelector('.btn.danger'); if(!anchor) return;
    el.insertBefore(box, anchor);
    box.querySelectorAll('[data-fr]').forEach(b=>b.onclick=()=>setFronts(g, b.dataset.fr || null));
    box.querySelector('[data-look]').onclick=()=>look(g);
  }
  const _rp=window.renderProps;
  if(typeof _rp==='function') window.renderProps=function(){ const r=_rp.apply(this, arguments); try{ panel(); }catch(e){ console.warn('[fronts] panel', e); } return r; };

  // stand in front of the unit at eye height, facing it, and a little to the side the room opens to: a mirror seen
  // straight on shows only the wall behind you, at an angle it shows the room (its front is +z in its own frame, turned
  // by its rotation)
  function look(g){
    if(typeof setView==='function') setView('3d');
    setTimeout(()=>{
      if(!window.Walk3D) return;
      if(!Walk3D.active()) Walk3D.start();
      const r=(g.rotation()||0)*Math.PI/180, fx=-Math.sin(r), fy=Math.cos(r), sx=-fy, sy=fx;
      const x=g.x()/FT, y=g.y()/FT, d=(g.getAttr('dft')||2)/2 + Math.max(4.5, (g.getAttr('wft')||3)*1.1);
      const room=typeof roomOf==='function' ? roomOf(g) : null;
      const side=room ? (((room.x()+room.width()/2)/FT-x)*sx+((room.y()+room.height()/2)/FT-y)*sy>=0 ? 1 : -1) : 1;
      const at=k=>({ x:x+fx*d*0.84+sx*side*d*k, y:y+fy*d*0.84+sy*side*d*k });
      const p=[0.55, 0.35, 0].map(at).find(q=>!Walk3D._free || Walk3D._free(q.x, q.y)) || at(0);
      if(Walk3D.look) Walk3D.look(p, { x, y });
    }, 120);
  }

  /* ---------------- 3D: the doors in mirror or glass ---------------- */
  const FT3=1/304.8;                                                     // mm to the scene's feet
  const mirrors=new Set();
  let inMirror=false;
  // a mirror: a plane that shows the scene seen from the camera's reflection in it (three.js r137 Reflector's maths)
  function mirrorPlane(w, h){
    const rt=new THREE.WebGLRenderTarget(512, 512, { minFilter:THREE.LinearFilter, magFilter:THREE.LinearFilter, format:THREE.RGBAFormat });
    const tm=new THREE.Matrix4(), vcam=new THREE.PerspectiveCamera();
    const mat=new THREE.ShaderMaterial({
      uniforms:{ tDiffuse:{ value:rt.texture }, textureMatrix:{ value:tm }, tint:{ value:new THREE.Color(0.9, 0.93, 0.94) } },
      vertexShader:`uniform mat4 textureMatrix; varying vec4 vUv;
        void main(){ vUv=textureMatrix*modelMatrix*vec4(position,1.0); gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }`,
      fragmentShader:`uniform sampler2D tDiffuse; uniform vec3 tint; varying vec4 vUv;
        void main(){ vec4 c=texture2DProj(tDiffuse, vUv); gl_FragColor=vec4(c.rgb*tint, 1.0);
          #include <tonemapping_fragment>
          #include <encodings_fragment>
        }`,
    });
    const m=new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat);
    m.userData.mirror={ rt, tm, vcam };
    const P=new THREE.Vector3(), C=new THREE.Vector3(), N=new THREE.Vector3(), R=new THREE.Matrix4(), V=new THREE.Vector3(), L=new THREE.Vector3(), T=new THREE.Vector3(),
      plane=new THREE.Plane(), clip=new THREE.Vector4(), q=new THREE.Vector4(), size=new THREE.Vector2();
    m.onBeforeRender=(renderer, scene, camera)=>{
      if(inMirror || !camera.isPerspectiveCamera) return;
      P.setFromMatrixPosition(m.matrixWorld); C.setFromMatrixPosition(camera.matrixWorld);
      R.extractRotation(m.matrixWorld); N.set(0, 0, 1).applyMatrix4(R);
      V.subVectors(P, C); if(V.dot(N)>0) return;                       // seen from behind
      V.reflect(N).negate().add(P);
      R.extractRotation(camera.matrixWorld); L.set(0, 0, -1).applyMatrix4(R).add(C);
      T.subVectors(P, L).reflect(N).negate().add(P);
      vcam.position.copy(V); vcam.up.set(0, 1, 0).applyMatrix4(R).reflect(N); vcam.lookAt(T);
      vcam.far=camera.far; vcam.near=camera.near; vcam.layers.mask=camera.layers.mask; vcam.updateMatrixWorld(); vcam.projectionMatrix.copy(camera.projectionMatrix);
      tm.set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1); tm.multiply(vcam.projectionMatrix); tm.multiply(vcam.matrixWorldInverse);
      // only what is in front of the mirror: an oblique near plane on it
      plane.setFromNormalAndCoplanarPoint(N, P); plane.applyMatrix4(vcam.matrixWorldInverse);
      clip.set(plane.normal.x, plane.normal.y, plane.normal.z, plane.constant);
      const e=vcam.projectionMatrix.elements;
      q.x=(Math.sign(clip.x)+e[8])/e[0]; q.y=(Math.sign(clip.y)+e[9])/e[5]; q.z=-1; q.w=(1+e[10])/e[14];
      clip.multiplyScalar(2/clip.dot(q)); e[2]=clip.x; e[6]=clip.y; e[10]=clip.z+1-0.003; e[14]=clip.w;
      renderer.getDrawingBufferSize(size); const w=Math.max(256, Math.round(size.x*0.6)), hh=Math.max(256, Math.round(size.y*0.6));
      if(rt.width!==w || rt.height!==hh) rt.setSize(w, hh);
      const was=renderer.getRenderTarget(), auto=renderer.shadowMap.autoUpdate;
      m.visible=false; inMirror=true; renderer.shadowMap.autoUpdate=false;
      try{ renderer.setRenderTarget(rt); renderer.state.buffers.depth.setMask(true); if(renderer.autoClear===false) renderer.clear(); renderer.render(scene, vcam); }
      finally{ renderer.setRenderTarget(was); renderer.shadowMap.autoUpdate=auto; inMirror=false; m.visible=true; }
      if(camera.viewport) renderer.state.viewport(camera.viewport);
    };
    mirrors.add(m);
    return m;
  }
  const _dispose=window.disposeScene;
  if(typeof _dispose==='function') window.disposeScene=function(){ mirrors.forEach(m=>{ try{ m.userData.mirror.rt.dispose(); }catch(e){} }); mirrors.clear(); return _dispose.apply(this, arguments); };

  // fluted glass: ribs 25 mm apart, as a normal map
  let _flute=null;
  function fluteTex(){
    if(_flute) return _flute;
    const W=64, data=new Uint8Array(W*4*4);
    for(let x=0;x<W;x++){ const nx=Math.cos(2*Math.PI*x/W)*0.75, nz=Math.sqrt(1-nx*nx);
      for(let y=0;y<4;y++){ const i=(y*W+x)*4; data[i]=(nx*0.5+0.5)*255; data[i+1]=128; data[i+2]=(nz*0.5+0.5)*255; data[i+3]=255; } }
    _flute=new THREE.DataTexture(data, W, 4, THREE.RGBAFormat); _flute.wrapS=_flute.wrapT=THREE.RepeatWrapping; _flute.magFilter=THREE.LinearFilter; _flute.needsUpdate=true;
    return _flute;
  }
  const _glass={};
  function glassMat(kind, wFt){
    const k=kind==='fluted' ? `fluted:${Math.round(wFt*20)}` : kind;
    if(_glass[k]) return _glass[k];
    const o={ metalness:0, roughness:0.04, transmission:1, thickness:0.02, ior:1.5, envMapIntensity:1, color:0xf3f9f7, transparent:true, opacity:1, side:THREE.DoubleSide };
    if(kind==='frosted') Object.assign(o, { roughness:0.5, color:0xf6f9f9 });
    if(kind==='bronze') Object.assign(o, { color:0xc59f74, transmission:0.88, roughness:0.05 });
    if(kind==='fluted'){ const t=fluteTex().clone(); t.needsUpdate=true; t.repeat.set(Math.max(1, Math.round(wFt/(25*FT3))), 1); Object.assign(o, { roughness:0.12, normalMap:t, normalScale:new THREE.Vector2(1.4, 1.4) }); }
    const m=new THREE.MeshPhysicalMaterial(o); m.userData.glass=true;
    return (_glass[k]=m);
  }
  let _alu=null;
  const aluMat=()=>_alu || (_alu=new THREE.MeshStandardMaterial({ color:0x9aa0a6, metalness:0.85, roughness:0.32 }));

  // clothes on the rail and folded below, a strip light under the top: what a glass wardrobe shows
  const CLOTH=[0x2f3e55, 0x8c7b6b, 0x5b6b4f, 0x9a5b4f, 0x3d3d42, 0xb7a58a, 0x6d7f91, 0x7a4a5a, 0xa68a64, 0x4e5f6e];
  function contents(G, box){
    const W=box.max.x-box.min.x, H=box.max.y-box.min.y, D=box.max.z-box.min.z;
    if(W<1.2 || H<5.5 || D<1.3) return;
    const x0=box.min.x+0.12, x1=box.max.x-0.12, zc=box.min.z+D*0.46, floor=box.min.y+0.38, top=Math.min(box.max.y-0.25, box.min.y+7.1);
    const rail=Math.min(top-0.25, floor+5.6), g=new THREE.Group();
    const chrome=new THREE.MeshStandardMaterial({ color:0xb8bcc2, metalness:0.9, roughness:0.25 });
    const bar=new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, x1-x0, 12), chrome); bar.rotation.z=Math.PI/2; bar.position.set((x0+x1)/2, rail, zc); g.add(bar);
    let seed=Math.round(W*97+H*13);
    const rnd=()=>{ seed=(seed*16807)%2147483647; return seed/2147483647; };
    for(let x=x0+0.12; x<x1-0.08; x+=0.2+rnd()*0.12){
      const len=2.4+rnd()*1.3, c=CLOTH[Math.floor(rnd()*CLOTH.length)];
      const coat=new THREE.Mesh(new THREE.BoxGeometry(0.07+rnd()*0.05, len, 1.35+rnd()*0.12), new THREE.MeshStandardMaterial({ color:c, roughness:0.92 }));
      coat.position.set(x, rail-0.12-len/2, zc); coat.rotation.y=(rnd()-0.5)*0.14; coat.castShadow=true; g.add(coat);
      const hanger=new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.08, 1.25), chrome); hanger.position.set(x, rail-0.06, zc); g.add(hanger);
    }
    // folded stacks on the bottom shelf
    for(let x=x0+0.15; x<x1-0.9; x+=1.05){
      let y=floor+0.02;
      for(let i=0;i<3+Math.floor(rnd()*3);i++){ const t=0.12+rnd()*0.06;
        const f=new THREE.Mesh(new THREE.BoxGeometry(0.9, t, 1.05), new THREE.MeshStandardMaterial({ color:CLOTH[Math.floor(rnd()*CLOTH.length)], roughness:0.95 }));
        f.position.set(x+0.45+(rnd()-0.5)*0.05, y+t/2, zc); f.castShadow=true; g.add(f); y+=t; }
    }
    const strip=new THREE.Mesh(new THREE.BoxGeometry(x1-x0, 0.03, 0.06), new THREE.MeshBasicMaterial({ color:0xffe2b0 }));
    strip.position.set((x0+x1)/2, top-0.05, box.max.z-0.35); g.add(strip);
    G.add(g);
  }

  function dress(G, def, fk, p){
    const f=FINISHES[fk]; if(!f || !window.HL_shutterMat) return;
    const shut=HL_shutterMat(fk, f), base=FINISHES[p.base] ? HL_shutterMat(p.base, FINISHES[p.base]) : null;
    G.updateMatrixWorld(true);
    const parts=[]; G.traverse(o=>{ if(o.isMesh && o.material===shut) parts.push({ o, b:new THREE.Box3().setFromObject(o) }); });
    if(!parts.length) return;
    const DRAWER=450*FT3, doors=parts.filter(q=>q.b.max.y-q.b.min.y>=DRAWER);
    parts.filter(q=>!doors.includes(q)).forEach(q=>{ if(base) q.o.material=base; });     // drawers keep the unit's finish
    if(!doors.length) return;
    const add=(m, x, y, z)=>{ m.position.set(x, y, z); m.castShadow=false; m.receiveShadow=true; G.add(m); return m; };
    doors.forEach(({ o, b })=>{
      const w=b.max.x-b.min.x, h=b.max.y-b.min.y, t=b.max.z-b.min.z, cx=(b.min.x+b.max.x)/2, cy=(b.min.y+b.max.y)/2;
      if(p.kind==='mirror'){
        // a mirror glued on the shutter: the shutter in its finish round a 3 mm reveal
        if(base) o.material=base;
        add(mirrorPlane(w-6*FT3, h-6*FT3), cx, cy, b.max.z+0.004);
        return;
      }
      // glass in an aluminium frame, 22 mm wide, the depth of the shutter
      o.visible=false;
      const fw=22*FT3, alu=aluMat(), bar=(bw, bh, x, y)=>{ const m=new THREE.Mesh(new THREE.BoxGeometry(bw, bh, t), alu); m.castShadow=true; add(m, x, y, (b.min.z+b.max.z)/2); };
      bar(fw, h, b.min.x+fw/2, cy); bar(fw, h, b.max.x-fw/2, cy); bar(w-2*fw, fw, cx, b.min.y+fw/2); bar(w-2*fw, fw, cx, b.max.y-fw/2);
      add(new THREE.Mesh(new THREE.BoxGeometry(w-2*fw, h-2*fw, 5*FT3), glassMat(p.kind, w)), cx, cy, (b.min.z+b.max.z)/2);
    });
    if(p.kind!=='mirror' && (def.hl||{}).group==='Wardrobe' && !/loft/i.test((def.hl||{}).role||'')){
      const all=new THREE.Box3().setFromObject(G), frontZ=Math.min(...doors.map(d=>d.b.min.z));
      contents(G, new THREE.Box3(all.min.clone(), new THREE.Vector3(all.max.x, all.max.y, frontZ)));
    }
  }
  const _b3=window.buildModule3D;
  if(typeof _b3==='function') window.buildModule3D=function(def, L, D, H, fk, grade, rec){
    const p=parse(fk); if(p) ensure(fk);
    const G=_b3.apply(this, arguments);
    try{ if(p && G && typeof THREE!=='undefined' && THREE.WebGLRenderTarget) dress(G, def, fk, p); }catch(e){ console.warn('[fronts] 3D', e); }
    return G;
  };

  window.SCFronts={ KINDS, ORDER, parse, baseOf, keyOf, ensure, offered, set:setFronts, look, mirrors:()=>mirrors.size };
})();
