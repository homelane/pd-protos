/* ===================== SpaceCraft Canvas: the living room TV switched on, with a soundbar, in 3D =====================
   PD, 13 Dec 2026: "We'd also spoken about having a Netflix or a Google TV screen open on the TV, just to give it some more
   depth. We should also put a soundbar in 3D."

   The living room's TV (a .sku whose skuId starts tv or hlf_tv) shows a lit home screen on its face: the TV wall builder's
   own generic screens (js/tv_wall_art.js: a smart TV's home screen or a streaming app's, no maker's or service's name or
   logo), drawn to a canvas and laid on the screen unlit, so it reads as switched on. A laid TV wall preset sets which
   (currentParams.tvWallBuilder.fittedSpec.tv.screen: off keeps it dark); otherwise the home screen.

   A soundbar sits under it: a slim dark bar with a fabric grille, 60 x 80 mm in section, three quarters of the TV's width
   (600 to 1100). On the console's top when the TV stands over a unit, else on the wall 40 mm under the TV. A laid preset
   says whether there is one and where (props.soundbar / soundbarAt, placed by TVW.geo); otherwise there is one.
   Drawn in 3D only: never priced, never in the quote or the plan. */
(function(){
  if(typeof THREE==='undefined') return;
  const MM=1/304.8;

  // ---- the screen's picture: the builder's SVG, drawn once per kind onto a canvas
  const texCache={};
  function screenTex(kind){
    if(texCache[kind]) return texCache[kind];
    const c=document.createElement('canvas'); c.width=1600; c.height=900; const x=c.getContext('2d');
    x.fillStyle=kind==='stream' ? '#0c0c0f' : '#101622'; x.fillRect(0, 0, 1600, 900);
    const t=new THREE.CanvasTexture(c); if('colorSpace' in t) t.colorSpace=THREE.SRGBColorSpace; else if('encoding' in t) t.encoding=THREE.sRGBEncoding;
    t.anisotropy=4; texCache[kind]=t;
    const A=window.TVW_ART; if(!A || !A.screen) return t;
    // the builder's screen() lays its 1600 x 900 picture inside a 10 mm bezel: a box 10 larger each way fills the canvas
    const svg=`<svg xmlns="http://www.w3.org/2000/svg" width="1600" height="900" viewBox="0 0 1600 900">${A.screen(kind, { x0:-10, x1:1610, y0:-10, y1:910 }, v=>900-v)}</svg>`;
    const img=new Image();
    img.onload=()=>{ try{ x.drawImage(img, 0, 0, 1600, 900); t.needsUpdate=true; t.userData={ drawn:true }; }catch(e){ console.warn('[tv screen 3d]', e); } };
    img.src='data:image/svg+xml;charset=utf-8,'+encodeURIComponent(svg);
    return t;
  }
  const screenMat={};
  function litMat(kind){ return screenMat[kind] || (screenMat[kind]=(()=>{ const m=new THREE.MeshBasicMaterial({ map:screenTex(kind), color:0xe6e6e6, toneMapped:false }); m.userData.look='own'; return m; })()); }

  // ---- the soundbar: a dark body, a fabric grille on its front, a small light
  let SB=null;
  function sbMats(){ if(SB) return SB;
    const c=document.createElement('canvas'); c.width=256; c.height=32; const x=c.getContext('2d'); x.fillStyle='#1d1e21'; x.fillRect(0, 0, 256, 32);
    x.fillStyle='#2e2f33'; for(let i=0;i<256;i+=3) for(let j=(i/3)%2 ? 1 : 2;j<32;j+=3) x.fillRect(i, j, 1.4, 1.4);
    const t=new THREE.CanvasTexture(c); t.wrapS=THREE.RepeatWrapping; t.repeat.set(4, 1); if('colorSpace' in t) t.colorSpace=THREE.SRGBColorSpace; else if('encoding' in t) t.encoding=THREE.sRGBEncoding;
    const body=new THREE.MeshStandardMaterial({ color:0x18191b, roughness:0.45, metalness:0.2 }), grille=new THREE.MeshStandardMaterial({ map:t, roughness:0.95 }), led=new THREE.MeshBasicMaterial({ color:0xffffff, toneMapped:false });
    [body, grille, led].forEach(m=>{ m.userData.look='own'; });
    return (SB={ body, grille, led }); }
  // w, h, d in mm; the bar's own frame: centred on x, its bottom at y=0, its back at z=0
  function soundbar(w, h, d){
    const M=sbMats(), G=new THREE.Group();
    const b=new THREE.Mesh(new THREE.BoxGeometry(w, h, d), M.body); b.position.set(0, h/2, d/2); b.castShadow=true; b.receiveShadow=true; G.add(b);
    const g=new THREE.Mesh(new THREE.PlaneGeometry(w-24, h-14), M.grille); g.position.set(0, h/2, d+0.6); G.add(g);
    const l=new THREE.Mesh(new THREE.PlaneGeometry(14, 3), M.led); l.position.set(w*0.42, 6, d+0.9); G.add(l);
    G.scale.set(MM, MM, MM); G.userData.soundbar=true; G.userData.view=false; return G;
  }

  // a box in another object's frame
  function boxIn(o, frame){ o.updateMatrixWorld(true); const b=new THREE.Box3().setFromObject(o); if(b.isEmpty()) return b; return b.applyMatrix4(new THREE.Matrix4().copy(frame.matrixWorld).invert()); }

  function dress(scene){
    const B=(typeof currentParams!=='undefined' && currentParams) ? currentParams.tvWallBuilder : null;
    const preset=!!(B && B.fittedSpec && scene.userData.tvPreset && scene.userData.tvPreset.name===B.name);   // laid and drawn (js/tv_wall_3d.js)
    const spec=preset ? B.fittedSpec : null, kind=spec ? ((spec.tv||{}).screen||'off') : 'home';
    const tvs=layer.find('.sku').filter(n=>!n.getAttr('prop') && /^(tv|hlf_tv)/.test(n.getAttr('skuId')||'') && (!window.SCSpace || SCSpace.isLiving(roomOf(n))));
    const out=[];
    tvs.forEach(tv=>{
      const grp=scene.children.find(o=>o.isGroup && o.userData.node===tv); if(!grp || !grp.visible) return;
      const obj=grp.children[0]; if(!obj) return;
      grp.updateMatrixWorld(true);
      // the screen: the face view3d gave its dark glossy screen material
      const faces=[]; obj.traverse(o=>{ if(o.isMesh && o.visible && o.material && o.material.userData && o.material.userData.look==='own' && !o.material.map && o.material.roughness===0.12 && o.material.metalness===0.3) faces.push(o); });   // view3d's screen: 0x0c0e12, roughness 0.12, metalness 0.3
      const tvB=boxIn(obj, grp); if(tvB.isEmpty()) return;
      let scr=null; faces.forEach(f=>{ const b=boxIn(f, grp); scr=scr ? scr.union(b) : b; });
      if(!scr) scr=tvB.clone();   // no face found: the TV's front as a whole
      const info={ skuId:tv.getAttr('skuId'), screen:kind, faces:faces.length, soundbar:null };
      if(kind!=='off'){
        const w=scr.max.x-scr.min.x, h=scr.max.y-scr.min.y, inset=Math.min(w, h)*0.015;
        const p=new THREE.Mesh(new THREE.PlaneGeometry(w-2*inset, h-2*inset), litMat(kind));
        p.position.set((scr.min.x+scr.max.x)/2, (scr.min.y+scr.max.y)/2, scr.max.z+1.2*MM); p.userData.tvScreen=kind; p.userData.view=false;
        grp.add(p); }
      // the soundbar
      let want=true, at='console', dx=0, yAbs=null, wB=null;
      if(spec){ const pr=spec.props||{}; want=!!pr.soundbar; at=pr.soundbarAt||'console';
        try{ const g=window.TVW && TVW.geo(spec), sb=g && (g.props||[]).find(q=>q.k==='soundbar');
          if(want && g && g.props && !sb) want=false;   // the builder left it out (no console to stand on, too short): so does the 3D
          if(sb){ dx=((sb.x0+sb.x1)/2-(g.tv.x0+g.tv.x1)/2)*MM; yAbs=sb.y0*MM; wB=sb.x1-sb.x0; at=sb.wall ? 'wall' : 'console'; } }catch(e){} }
      if(want){
        const tvW=(tvB.max.x-tvB.min.x)/MM, sw=wB || Math.max(600, Math.min(1100, Math.round(tvW*0.75/10)*10)), sh=60, sd=80;
        // what the TV stands over: the highest unit under it, its top below the TV's bottom
        const gb=new THREE.Box3().setFromObject(grp); let con=null, conB=null;
        if(!spec) scene.children.forEach(o=>{ if(o===grp || !o.isGroup || !o.visible || !o.userData.node || o.userData.soundbar) return;
          const nm=(o.userData.node.name && o.userData.node.name())||''; if(!/modular|sku/.test(nm)) return;
          const b=new THREE.Box3().setFromObject(o); if(b.isEmpty()) return;
          const ox=Math.min(b.max.x, gb.max.x)-Math.max(b.min.x, gb.min.x), oz=Math.min(b.max.z, gb.max.z)-Math.max(b.min.z, gb.min.z);
          if(ox<0.3 || oz<=-0.05 || b.max.y<0.3 || b.max.y>gb.min.y+0.15) return;
          if(!conB || b.max.y>conB.max.y){ con=o; conB=b; } });
        if(!spec) at=con ? 'console' : 'wall';
        const S=soundbar(sw, sh, sd);
        if(at==='wall'){ const top=(yAbs!=null ? yAbs-grp.position.y+sh*MM : scr.min.y-40*MM); S.position.set(dx, top-sh*MM, tvB.min.z); }
        else { let y, z;
          if(con){ const cb=boxIn(con, grp); y=cb.max.y; z=Math.min(Math.max(tvB.max.z+40*MM, cb.min.z+40*MM), cb.max.z-(sd+40)*MM); }
          else { y=yAbs!=null ? yAbs-grp.position.y : tvB.min.y; z=tvB.min.z+(Math.max(0, (+(spec && spec.console && spec.console.d)||400)-sd-60))*MM; }
          S.position.set(dx, y, z); }
        grp.add(S); info.soundbar={ at, w:sw, over:con ? ((con.userData.node.getAttr && (con.userData.node.getAttr('skuId')||con.userData.node.getAttr('code')))||con.userData.node.name()) : null }; }
      out.push(info);
    });
    scene.userData.tvScreen=out;
  }

  const _build=window.build3DScene;
  if(typeof _build==='function') window.build3DScene=function(){ const r=_build.apply(this, arguments);
    try{ const sc=typeof v3_scene!=='undefined' ? v3_scene : null; if(sc) dress(sc); }catch(e){ console.warn('[tv screen 3d]', e); }
    return r; };
  window.SCTvScreen3D={ dress, screenTex };
})();
