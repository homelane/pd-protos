/* ===================== SpaceCraft Canvas: a TV wall preset drawn as itself in 3D =====================
   PD, 13 Dec 2026: "I laid T13, and it ends up looking like this, which is not at all close to a T13 ... there's something
   fundamentally wrong in how the presets are translating in the space". A preset was laid only as the catalogue's nearest
   parts (a square backdrop panel, a standard console, a tall open unit), and the 3D drew those parts' own models, so a
   half round of oak flutes came out as a plain laminate rectangle.

   Now the preset's own design, fitted to the wall by the TV wall rules (TVW.fit, as the backend fitted it), is drawn in 3D
   from the builder's geometry (TVW.geo and the builder's panel outlines): the panel in its shape with its flutes, the
   console on its mount with its fronts, the flanks, the storage (niches lit where the design lights them), the shelf, the
   ceiling box. The catalogue units laid for it stay in the plan and the quote (the price is a ballpark until V3), and are
   hidden in 3D, each drawn as its part of the design where it stands now (the TV wall as pieces, below: moved, resized or
   taken out by hand, its part follows).

   Its data: currentParams.tvWallBuilder { name, fittedSpec, usable } (js/tv_wall_home.js). Drawn, never priced. */
(function(){
  if(typeof THREE==='undefined') return;
  const MM=1/304.8;
  const T=()=>window.TVW;
  const matCache={};
  function mat(m, o){ const T0=T(), col=T0 ? T0.colour(m) : '#cccccc', key=col+JSON.stringify(o||{});
    if(!matCache[key]){ const wood=/walnut|oak|teak/.test(m||''); matCache[key]=new THREE.MeshStandardMaterial(Object.assign({ color:new THREE.Color(col).convertSRGBToLinear(), roughness:wood ? 0.55 : 0.8, metalness:/brass/.test(m||'') ? 0.8 : 0 }, o||{})); matCache[key].envMapIntensity=0.55; }
    return matCache[key]; }
  // a front's face, drawn: cane weave, flutes, drawers, an inset panel
  const texCache={};
  function faceTex(kind, col, w, h){
    const key=kind+col+Math.round(w/100)+'x'+Math.round(h/100); if(texCache[key]) return texCache[key];
    const c=document.createElement('canvas'), S=512; c.width=S; c.height=Math.max(64, Math.round(S*h/Math.max(w, 1))); const x=c.getContext('2d'), hx=parseInt(String(col).slice(1), 16), base={ r:(hx>>16&255)/255, g:(hx>>8&255)/255, b:(hx&255)/255 };
    const sh=k=>`rgb(${Math.min(255, Math.round(base.r*255*k))},${Math.min(255, Math.round(base.g*255*k))},${Math.min(255, Math.round(base.b*255*k))})`;
    x.fillStyle=sh(1); x.fillRect(0, 0, c.width, c.height);
    const pxmm=S/w;
    if(kind==='cane'){ const cane='#d9bf8c', m=Math.round(40*pxmm); x.fillStyle=cane; x.fillRect(m, m, c.width-2*m, c.height-2*m);
      x.strokeStyle='rgba(120,90,40,0.55)'; x.lineWidth=1; const st=Math.max(4, Math.round(12*pxmm));
      for(let i=-c.height;i<c.width;i+=st){ x.beginPath(); x.moveTo(i+m, m); x.lineTo(i+m+c.height, m+c.height); x.stroke(); x.beginPath(); x.moveTo(i+m+c.height, m); x.lineTo(i+m, m+c.height); x.stroke(); }
      x.strokeStyle=sh(0.7); x.lineWidth=2; x.strokeRect(m, m, c.width-2*m, c.height-2*m); }
    else if(kind==='flutes'){ const st=Math.max(4, Math.round(30*pxmm)); for(let i=0;i<c.width;i+=st){ x.fillStyle=sh(0.78); x.fillRect(i, 0, Math.max(1, st*0.25), c.height); x.fillStyle=sh(1.06); x.fillRect(i+st*0.3, 0, Math.max(1, st*0.25), c.height); } }
    else if(kind==='drawers'){ x.fillStyle=sh(0.6); x.fillRect(0, Math.round(c.height/2)-1, c.width, 3); }
    else if(kind==='flapdown' || kind==='liftup'){ const m=Math.round(30*pxmm), y=kind==='flapdown' ? Math.round(36*pxmm) : c.height-Math.round(46*pxmm); x.fillStyle=sh(0.55); x.fillRect(m, y, c.width-2*m, Math.max(2, Math.round(10*pxmm))); }   // the pull along its top (hinged at the bottom) or its bottom (hinged at the top)
    else if(kind==='inset'){ const m=Math.round(60*pxmm); x.fillStyle=sh(0.88); x.fillRect(m, m, c.width-2*m, c.height-2*m); }
    else if(kind==='open'){ x.fillStyle=sh(0.45); x.fillRect(Math.round(20*pxmm), Math.round(20*pxmm), c.width-Math.round(40*pxmm), c.height-Math.round(40*pxmm)); }
    const t=new THREE.CanvasTexture(c); if('colorSpace' in t) t.colorSpace=THREE.SRGBColorSpace; else if('encoding' in t) t.encoding=THREE.sRGBEncoding; return (texCache[key]=t);
  }
  const box=(G, w, h, d, x, y, z, m)=>{ if(w<=0 || h<=0 || d<=0) return null; const b=new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); b.position.set(x, y, z); b.castShadow=true; b.receiveShadow=true; G.add(b); return b; };
  // where a vertical line at x crosses a closed outline: [lowest, highest] y, or null
  function spanAt(pts, x){ let lo=Infinity, hi=-Infinity;
    for(let i=0;i<pts.length;i++){ const [x1, y1]=pts[i], [x2, y2]=pts[(i+1)%pts.length]; if((x1<=x && x2>=x) || (x2<=x && x1>=x)){ const y=x2===x1 ? Math.max(y1, y2) : y1+(y2-y1)*(x-x1)/(x2-x1); lo=Math.min(lo, y); hi=Math.max(hi, y); if(x2===x1){ lo=Math.min(lo, y1, y2); } } }
    return hi>lo ? [lo, hi] : null; }
  // flutes as the builder draws them (PD, 14 Dec 2026: the canvas drew round rods where the builder shows flat flutes): flat
  // battens, slightly bevelled, with a dark groove between each, the groove the material at 0.6 of its colour
  const grooveCache={};
  function grooveOf(m){ const k=m.uuid; if(!grooveCache[k]){ grooveCache[k]=m.clone(); grooveCache[k].color=m.color.clone().multiplyScalar(0.45); } return grooveCache[k]; }
  function flutes(G, pts, x0, x1, fw, gap, z, m){ fw=Math.max(8, +fw||20); gap=Math.max(2, +gap||8); const gm=grooveOf(m), dep=Math.min(14, fw*0.6);
    for(let x=x0;x+fw<=x1+0.5;x+=fw+gap){ const s=spanAt(pts, x+fw/2); if(!s || s[1]-s[0]<20) continue;
      const r=new THREE.Mesh(new THREE.BoxGeometry(fw-1, s[1]-s[0], dep), m); r.position.set(x+fw/2, (s[0]+s[1])/2, z+dep/2); r.castShadow=true; r.receiveShadow=true; G.add(r);
      const gs=spanAt(pts, Math.min(x+fw+gap/2, x1-1)); if(gs && x+fw+gap<=x1){ const q=new THREE.Mesh(new THREE.BoxGeometry(gap+1, gs[1]-gs[0], 2), gm); q.position.set(x+fw+gap/2, (gs[0]+gs[1])/2, z+1); G.add(q); } } }

  // the preset in the group's own frame: x along the wall as one faces it (mm, left to right), y up, z out of the wall
  function draw(s){
    const G=new THREE.Group(), g=T().geo(s), W=g.W, H=g.H;
    // each part drawn is marked with the part it is (PD, 14 Dec 2026: the TV wall as pieces): what is added from here is k's
    let upto=0; const part=k=>{ for(let i=upto;i<G.children.length;i++) if(!G.children[i].userData.part) G.children[i].userData.part=k; upto=G.children.length; };
    // the wall's own finish, where the design gives it one
    if(s.wall && (s.wall.material && s.wall.material!=='plaster' || (s.wall.texture && s.wall.texture!=='none'))){ const m=s.wall.texture==='flute' ? new THREE.MeshStandardMaterial({ map:faceTex('flutes', T().colour(s.wall.material), W, H), roughness:0.85 }) : mat(s.wall.material);
      box(G, W, H, 4, W/2, H/2, 2, m); }
    if(g.soffit) box(G, g.soffit.x1-g.soffit.x0, g.soffit.y1-g.soffit.y0, 450, (g.soffit.x0+g.soffit.x1)/2, (g.soffit.y0+g.soffit.y1)/2, 225, mat('offwhite'));
    // the panel behind the TV, in its outline, raised off the wall, with its surface
    part('wall'); const p=s.panel; let z=4;
    if(g.panel && window.TVW_OUTLINE){ const pts=TVW_OUTLINE(p.shape, g.panel), sh=new THREE.Shape(pts.map(([x, y])=>new THREE.Vector2(x, y))), dep=Math.max(18, +p.raised||25);
      const geom=new THREE.ExtrudeGeometry(sh, { depth:dep, bevelEnabled:false, curveSegments:24 }), pm=mat(p.material), pan=new THREE.Mesh(geom, pm); pan.position.z=z; pan.castShadow=true; pan.receiveShadow=true; G.add(pan);
      const sf=p.surface||{}, top=z+dep;
      if(/flute|groove|rib|slat/.test(sf.kind||'')) flutes(G, pts, g.panel.x0, g.panel.x1, sf.fw, sf.gap, top, pm);
      if(sf.kind==='inlay'){ const lm=mat(sf.inlayMat||'brass'), step=+sf.inlayW||600, cxp=(g.panel.x0+g.panel.x1)/2;   // metal lines set in the panel: upright every step from the middle, one across two thirds up
        for(let k=0;cxp+k*step/2<g.panel.x1;k+=2) [cxp+k*step/2, cxp-k*step/2].forEach((x, j)=>{ if((k===0 && j) || x<g.panel.x0+30 || x>g.panel.x1-30) return; const sp=spanAt(pts, x); if(sp) box(G, 10, sp[1]-sp[0], 3, x, (sp[0]+sp[1])/2, top+1.5, lm); });
        if(sf.inlayCross==='one'){ const y=g.panel.y0+(g.panel.y1-g.panel.y0)*2/3; box(G, g.panel.x1-g.panel.x0, 10, 3, (g.panel.x0+g.panel.x1)/2, y, top+1.5, lm); } }
      if(p.frame && p.frame!=='none'){ const fw=+p.frameW||60, fm=mat(p.frameMat); [[g.panel.x0-fw/2], [g.panel.x1+fw/2]].forEach(([x])=>{ const sp=spanAt(pts, Math.min(Math.max(x, g.panel.x0+1), g.panel.x1-1)); if(sp) box(G, fw, sp[1]-sp[0], dep+10, x, (sp[0]+sp[1])/2, z+(dep+10)/2, fm); }); }
      part('panel'); if(g.shelf) box(G, g.shelf.x1-g.shelf.x0, 45, 250, (g.shelf.x0+g.shelf.x1)/2, (g.shelf.y0+g.shelf.y1)/2, top+125, mat(sf.shelfMat||'walnut'));
      part('shelf'); z=top;
      // a panel on the panel: its own outline, raised off the first, with its surface
      if(g.overlay){ const ov=s.overlay, opts=TVW_OUTLINE(ov.shape, g.overlay), od=Math.max(10, +ov.raised||20), om=mat(ov.material);
        const og=new THREE.Mesh(new THREE.ExtrudeGeometry(new THREE.Shape(opts.map(([x, y])=>new THREE.Vector2(x, y))), { depth:od, bevelEnabled:false, curveSegments:24 }), om); og.position.z=z; og.castShadow=true; og.receiveShadow=true; G.add(og);
        if(ov.surface && ov.surface!=='plain') flutes(G, opts, g.overlay.x0, g.overlay.x1, ov.fw, ov.gap, z+od, om);
        z+=od; part('overlay'); } }
    // the flanks
    (g.flanks||[]).forEach((f, fi)=>{ const fm=s.flanks.kind==='onyx' ? mat('onyx', { color:new THREE.Color('#f6e3bd'), emissive:new THREE.Color('#e9b864'), emissiveIntensity:0.55 }) : mat(s.flanks.material), w=f.x1-f.x0, h=f.y1-f.y0;   // backlit onyx glows box(G, w, h, 25, (f.x0+f.x1)/2, (f.y0+f.y1)/2, 4+12, fm);
      if(/flute|rib|slat/.test(s.flanks.kind||'')) flutes(G, [[f.x0, f.y0], [f.x1, f.y0], [f.x1, f.y1], [f.x0, f.y1]], f.x0, f.x1, 22, 6, 29, fm); part('flank'+fi); });
    if(g.band){ const b=g.band, fm=mat(s.flanks.material); box(G, b.x1-b.x0, b.y1-b.y0, 25, (b.x0+b.x1)/2, (b.y0+b.y1)/2, 16, fm);   // the band joining the flanks over the panel
      if(/flute|slat/.test(s.flanks.kind||'')) flutes(G, [[b.x0, b.y0], [b.x1, b.y0], [b.x1, b.y1], [b.x0, b.y1]], b.x0, b.x1, 25, 8, 30, fm); }
    part('wall'); if(g.ledge){ const b=g.ledge; box(G, b.x1-b.x0, 45, 250, (b.x0+b.x1)/2, (b.y0+b.y1)/2, z+125, mat(s.ledge.material));   // the shelf over the TV
      if(s.light && s.light.shelves) box(G, b.x1-b.x0-40, 6, 6, (b.x0+b.x1)/2, b.y0-4, z+220, new THREE.MeshBasicMaterial({ color:0xffd38a })); }
    part('ledge'); if(s.light && s.light.tv){ const t=g.tv, gm=new THREE.MeshBasicMaterial({ color:0xffd38a, transparent:true, opacity:0.55 }); box(G, t.w+140, t.h+140, 2, (t.x0+t.x1)/2, (t.y0+t.y1)/2, z+2, gm); }   // a glow behind the TV, on the wall or panel
    part('wall'); if(s.decor && s.decor.kind==='rings') (g.decor||[]).forEach(q=>{ const y0=Math.max(g.consoleTop+150, 700), y1=g.H-250, rm=mat(s.decor.material);   // lit rings on a lit line
      box(G, 14, y1-y0, 6, q.x, (y0+y1)/2, 7, new THREE.MeshBasicMaterial({ color:0xffd38a }));
      [[0.86, 150, -40], [0.66, 110, -90], [0.46, 240, 0], [0.24, 110, -60], [0.08, 140, 30]].forEach(([f2, r, dx])=>{ const ring=new THREE.Mesh(new THREE.TorusGeometry(r, 13, 10, 48), rm); ring.position.set(q.x+dx, y0+(y1-y0)*f2, 30); G.add(ring); }); });
    // the console on its mount, its fronts drawn as the design has them
    part('wall'); if(g.console){ const c=s.console, cm=mat(c.material), d=+c.d||400, w=g.console.x1-g.console.x0, h=g.console.y1-g.console.y0, cx=(g.console.x0+g.console.x1)/2, cy=(g.console.y0+g.console.y1)/2;
      box(G, w, h, d, cx, cy, d/2, cm);
      if(c.top) box(G, w+10, 18, d+10, cx, g.console.y1+9, d/2, mat(c.top));
      const n=T().fronts(c), sw=w/n;   // the builder's own count and kinds (TVW.fronts, frontAt, frontMatAt)
      for(let i=0;i<n;i++){ const k=T().frontAt(c, i, n)||'plain', fm=T().frontMatAt(c, i, n)||c.material;
        const face=new THREE.Mesh(new THREE.PlaneGeometry(sw-16, h-16), (()=>{ const m=new THREE.MeshStandardMaterial({ map:faceTex(k, T().colour(k==='inset' && c.insetMat ? c.insetMat : k==='open' ? c.material : fm), sw, h), roughness:0.75 }); m.envMapIntensity=0.45; return m; })());
        face.position.set(g.console.x0+sw*(i+0.5), cy, d+0.6); G.add(face); }
      if(c.mount==='legs'){ const lm=mat(c.material); [[g.console.x0+60, 60], [g.console.x1-60, 60], [g.console.x0+60, d-60], [g.console.x1-60, d-60]].forEach(([x, zz])=>box(G, 40, g.console.y0, 40, x, g.console.y0/2, zz, lm)); }
      if(c.mount==='plinth') box(G, w-40, g.console.y0, d-60, cx, g.console.y0/2, (d-60)/2, mat('charcoal'));
      if(s.light && s.light.console) box(G, w-40, 8, 8, cx, g.console.y0-6, d-30, new THREE.MeshBasicMaterial({ color:0xffd38a }));
      if(g.tier) box(G, g.tier.x1-g.tier.x0, g.tier.y1-g.tier.y0, d*0.8, (g.tier.x0+g.tier.x1)/2, (g.tier.y0+g.tier.y1)/2, d*0.4, mat(c.tierMat)); }
    // the storage beside it: niches, shelves or a tall unit, lit where the design lights the shelves
    part('console'); (g.storage||[]).forEach((st, si)=>{ const S=s.storage, sm=mat(S.material), fm=mat(S.material), w=st.x1-st.x0, h=st.y1-st.y0, d=S.kind==='niche' ? 300 : 350, cx=(st.x0+st.x1)/2, t=18;
      box(G, t, h, d, st.x0+t/2, (st.y0+st.y1)/2, d/2, fm); box(G, t, h, d, st.x1-t/2, (st.y0+st.y1)/2, d/2, fm);
      box(G, w, t, d, cx, st.y1-t/2, d/2, fm); box(G, w, t, d, cx, st.y0+t/2, d/2, fm); box(G, w-2*t, h-2*t, 6, cx, (st.y0+st.y1)/2, 3, s.light && s.light.shelves ? mat(S.material, { emissive:new THREE.Color(0xe9b864), emissiveIntensity:0.55 }) : sm);   // lit niches glow warm at the back, as the builder draws them
      const n=Math.max(1, +S.count||3); for(let i=1;i<n;i++){ const y=st.y0+h*i/n; box(G, w-2*t, t, d-10, cx, y, d/2, fm);
        if(s.light && s.light.shelves) box(G, w-2*t-20, 6, 6, cx, y-t/2-4, d-40, new THREE.MeshBasicMaterial({ color:0xffd38a })); }
      if(s.light && s.light.shelves) box(G, w-2*t-20, 6, 6, cx, st.y1-t-4, d-40, new THREE.MeshBasicMaterial({ color:0xffd38a })); part('storage'+si); });
    try{ dress(G, s, g, z); }catch(e){ console.warn('[tv wall 3d] lights and props', e); }
    part('wall');
    G.scale.set(MM, MM, MM); G.userData.view=false; return G;
  }

  // PD, 14 Dec 2026, of his wall on the canvas: "it ends up looking quite different in the actual canvas than it was looking in
  // the visual ... the elegance of the unit that's visible there is gone here". The builder lights the wall and dresses the
  // console; the 3D drew neither. Now it draws what the builder draws: the panel's LED cove, the ceiling's LED line, the spots
  // in the ceiling washing the panel, the pendant, the wall lights, and the props the rulebook placed (TVW.geo's g.props), as
  // simple shapes at the builder's sizes. A few real lights, warm and soft, so the wall reads lit (at most 4 a wall).
  const LED=0xffd38a, glow=(o)=>new THREE.MeshBasicMaterial(Object.assign({ color:LED, transparent:true, opacity:0.5, depthWrite:false }, o||{}));
  function dress(G, s, g, zTop){
    const L=s.light||{}, H=g.H; let lit=0, upto=G.children.length; const part=k=>{ for(let i=upto;i<G.children.length;i++) if(!G.children[i].userData.part) G.children[i].userData.part=k; upto=G.children.length; };
    const bulb=(x, y, z, i, reach)=>{ if(lit>=4) return; lit++; const P=new THREE.PointLight(0xffc98c, i, reach, 2); P.position.set(x, y, z); P.userData.scLamp=true; G.add(P); };
    const disc=(r, h, m, x, y, z)=>{ const c=new THREE.Mesh(new THREE.CylinderGeometry(r, r, h, 24), m); c.position.set(x, y, z); c.castShadow=true; G.add(c); return c; };
    // the panel's cove: its outline glowing behind it, a halo round the edge
    if(L.cove && g.panel && window.TVW_OUTLINE){ const pts=TVW_OUTLINE(s.panel.shape, g.panel), cx=(g.panel.x0+g.panel.x1)/2, cy=(g.panel.y0+g.panel.y1)/2;
      [[120, 0.22], [45, 0.45], [14, 1]].forEach(([e, op], i)=>{ const kx=(g.panel.x1-g.panel.x0+2*e)/(g.panel.x1-g.panel.x0), ky=(g.panel.y1-g.panel.y0+2*e)/Math.max(1, g.panel.y1-g.panel.y0);
        const sh=new THREE.Shape(pts.map(([x, y])=>new THREE.Vector2(cx+(x-cx)*kx, cy+(y-cy)*ky))), m=new THREE.Mesh(new THREE.ShapeGeometry(sh, 24), glow({ opacity:op })); m.position.z=1+i; G.add(m); });
      bulb(cx, g.panel.y1-200, 300, 0.5, 7); part('panel'); }
    // the ceiling's LED line, under the ceiling box or along the top of the wall
    if(L.ceiling){ const y=g.soffit ? g.soffit.y0 : H-150, x0=g.soffit ? g.soffit.x0 : 0, x1=g.soffit ? g.soffit.x1 : g.W;
      const strip=new THREE.Mesh(new THREE.BoxGeometry(x1-x0-40, 10, 10), new THREE.MeshBasicMaterial({ color:LED })); strip.position.set((x0+x1)/2, y-6, g.soffit ? 440 : 8); G.add(strip);
      const wash=new THREE.Mesh(new THREE.PlaneGeometry(x1-x0, 420), glow({ opacity:0.22 })); wash.position.set((x0+x1)/2, y-210, 3); G.add(wash); }
    // spots in the ceiling over the panel, each a pool of light down it
    if(L.spots){ const n=Math.max(1, +L.spotsN||3), x0=g.panel ? g.panel.x0 : g.tv.x0, x1=g.panel ? g.panel.x1 : g.tv.x1, foot=Math.max(g.consoleTop, 800);
      for(let i=0;i<n;i++){ const x=x0+(x1-x0)*(i+1)/(n+1), top=g.ceilingAt(x);
        disc(40, 20, new THREE.MeshBasicMaterial({ color:0xfff1d6 }), x, top-10, 350);
        const pool=new THREE.Shape([new THREE.Vector2(x-25, top-30), new THREE.Vector2(x+25, top-30), new THREE.Vector2(x+260, foot), new THREE.Vector2(x-260, foot)]);
        const m=new THREE.Mesh(new THREE.ShapeGeometry(pool), glow({ opacity:0.16 })); m.position.z=zTop+2; G.add(m); }
      bulb((x0+x1)/2, H-350, 450, 0.45, 8); }
    // a pendant beside the panel
    if(L.pendant){ const x=Math.max(250, (g.panel ? g.panel.x0 : g.tv.x0)-450), y=1850;
      const cord=new THREE.Mesh(new THREE.CylinderGeometry(3, 3, H-y-110, 6), mat('charcoal')); cord.position.set(x, (H+y+110)/2, 500); G.add(cord);
      const shade=new THREE.Mesh(new THREE.SphereGeometry(110, 24, 16), new THREE.MeshStandardMaterial({ color:0xf3ecdf, emissive:0xffd9a0, emissiveIntensity:0.7, roughness:0.6 })); shade.position.set(x, y, 500); G.add(shade);
      const ring=new THREE.Mesh(new THREE.TorusGeometry(110, 8, 8, 32), mat('brass')); ring.rotation.x=Math.PI/2; ring.position.set(x, y, 500); G.add(ring);
      bulb(x, y-150, 500, 0.4, 6); }
    // wall lights
    if(L.wall) (g.lamps||[]).forEach(q=>{ const x=(q.x0+q.x1)/2; disc(25, 110, mat('brass'), x, 1750, 40);
      const h=new THREE.Mesh(new THREE.CircleGeometry(160, 32), glow({ opacity:0.3 })); h.position.set(x, 1750, 3); G.add(h); });
    // the props the rulebook placed, simple shapes at the builder's sizes, standing on the console (or the floor, the wall)
    const d=s.console ? +s.console.d||400 : 400, zc=g.console ? d/2 : 250;
    part('wall'); (g.props||[]).forEach(q=>{ const w=q.x1-q.x0, h=q.y1-q.y0, x=(q.x0+q.x1)/2, y0=q.y0, zz=q.wall ? zTop+50 : q.k==='speakers' || q.k==='floorplant' ? 300 : zc;
      if(q.k==='soundbar' && window.SCTvScreen3D) return;   // drawn under the TV, with its grille, by js/tv_screen_3d.js
      if(q.k==='soundbar' || q.k==='settop') box(G, w, h, q.k==='soundbar' ? 90 : 160, x, y0+h/2, zz, mat('charcoal'));
      else if(q.k==='speakers') box(G, w, h, 280, x, y0+h/2, zz, mat('charcoal'));
      else if(q.k==='plant' || q.k==='floorplant'){ const ph=h*0.32, pot=disc(w*0.32, ph, mat('terracotta'), x, y0+ph/2, zz);
        const leaf=new THREE.MeshStandardMaterial({ color:0x5f7d4a, roughness:0.8 });
        [[0, 0.62, 0.42], [-0.18, 0.5, 0.3], [0.2, 0.52, 0.3], [0.05, 0.8, 0.28]].forEach(([dx, fy, fr])=>{ const b=new THREE.Mesh(new THREE.SphereGeometry(w*fr, 14, 10), leaf); b.position.set(x+dx*w, y0+h*fy, zz); b.castShadow=true; G.add(b); }); }
      else if(q.k==='vases'){ disc(w*0.18, h, mat('cream'), x-w*0.2, y0+h/2, zz); disc(w*0.15, h*0.6, mat('terracotta'), x+w*0.22, y0+h*0.3, zz); }
      else if(q.k==='books'){ ['oxblood', 'sage', 'cream', 'teal'].forEach((c, i)=>box(G, w, h/4, 200, x, y0+h/8+i*h/4, zz, mat(c))); }
      else if(q.k==='frame'){ const f=box(G, w, h, 18, x, y0+h/2, zz-60, mat('walnut')); if(f) f.rotation.x=-0.12; box(G, w-40, h-40, 2, x, y0+h/2, zz-50, mat('beige')); }
      else if(q.k==='lamp'){ disc(w*0.12, h*0.55, mat('brass'), x, y0+h*0.275, zz); const sh=new THREE.Mesh(new THREE.CylinderGeometry(w*0.3, w*0.45, h*0.45, 24, 1, true), new THREE.MeshStandardMaterial({ color:0xf3ecdf, emissive:0xffd9a0, emissiveIntensity:0.5, side:THREE.DoubleSide })); sh.position.set(x, y0+h*0.775, zz); G.add(sh); }
      else if(q.k==='bowl'){ const b=new THREE.Mesh(new THREE.SphereGeometry(w/2, 24, 12, 0, Math.PI*2, Math.PI/2, Math.PI/2), mat('brass')); b.scale.y=h/(w/2); b.position.set(x, y0+h, zz); G.add(b); }
      else if(q.k==='candles'){ [-0.3, 0, 0.3].forEach((dx, i)=>disc(w*0.12, h*(0.6+i*0.15), mat('cream'), x+dx*w, y0+h*(0.3+i*0.075), zz)); }
      else box(G, w, h, 150, x, y0+h/2, zz, mat('beige'));
      // a prop goes with the part it stands on: a niche or shelf of the storage, a flank, the shelf over the TV, the console
      const on=[...(g.storage||[]).map((r, i)=>['storage'+i, r]), ['ledge', g.ledge], ['shelf', g.shelf], ...(g.flanks||[]).map((r, i)=>['flank'+i, r]), ['console', g.console]]
        .find(([k, r])=>r && x>=r.x0-5 && x<=r.x1+5 && (k==='console' ? !q.wall && y0>=g.consoleTop-20 : y0>=(r.y0||0)-20 && y0<=(r.y1||0)+20));
      part(on ? on[0] : 'wall'); });
  }

  // the preset on the home's TV wall, its units hidden in 3D (they stay in the plan and the quote)
  function place(scene){
    const B=(typeof currentParams!=='undefined' && currentParams) ? currentParams.tvWallBuilder : null; if(!B || !B.fittedSpec || !T() || !window.SCComposer) return;
    const mine=layer.find('.modular').filter(g=>{ const c=g.getAttr('composed'); return c && ['builder', 'edit', '3d'].includes(c.by) && c.id===B.name; });   // laid from the builder, or again from an edit (the form, js/tv_wall_home.js, or the 3D card, js/tv_wall_edit3d.js) if(!mine.length) return;   // taken off by hand: the preset is gone
    const R=SCComposer.read(); if(!R || R.error) return; const side=R.wall.side;
    const tv=layer.find('.sku').find(n=>!n.getAttr('prop') && /^(tv|hlf_tv)/.test(n.getAttr('skuId')||'') && window.SCSpace && SCSpace.isLiving(roomOf(n))); if(!tv) return;
    const room=roomOf(tv), F=FT, [a]=longestClearOnSide(room, side), from=((B.usable||{}).from)||0, W=B.fittedSpec.wall.w;
    // the scene's offset from the plan, read off the room's floor
    const c=scene.userData.ctr; if(!c) return; const off={ x:-c.x, z:-c.z };
    const U=B.usable||{}, len=+U.len||W, HT=0.21+0.005, rx=room.x()/F, ry=room.y()/F, rw=room.width()/F, rh=room.height()/F;
    const a0=a/F+(from+Math.max(0, (len-W)/2))*MM, a1=a0+W*MM;
    const G=draw(B.fittedSpec);
    if(side==='T'){ G.position.set(rx+a0+off.x, 0, ry+HT+off.z); G.rotation.y=0; }
    else if(side==='R'){ G.position.set(rx+rw-HT+off.x, 0, ry+a0+off.z); G.rotation.y=-Math.PI/2; }
    else if(side==='B'){ G.position.set(rx+a1+off.x, 0, ry+rh-HT+off.z); G.rotation.y=Math.PI; }
    else { G.position.set(rx+HT+off.x, 0, ry+a1+off.z); G.rotation.y=Math.PI/2; }
    G.userData.tvPreset=B.name; scene.add(G);
    // the home's TV at the height the design sets it (its centre, tv.centre), unless a person has set its height
    if(!tv.getAttr('mountByHand')) scene.children.forEach(o=>{ if(!(o.isGroup && o.userData.node===tv)) return; const bb=new THREE.Box3().setFromObject(o); if(bb.isEmpty()) return;
      o.position.y+=(+B.fittedSpec.tv.centre||1000)*MM-(bb.min.y+bb.max.y)/2; });
    const used=pieces(G, B, mine, room, side, a0/1, a1/1);
    scene.children.forEach(o=>{ if(o.isGroup && o.userData.node && used.has(o.userData.node)) o.visible=false; });
    scene.userData.tvPreset={ name:B.name, side, units:mine.length };
  }
  /* ---------------- the TV wall as pieces (PD, 14 Dec 2026) ----------------
     PD: "why haven't we converted the entire TV unit into a set of items ... a back panel, a base drawer, side fluted panels,
     the other side shelves ... a TV in the middle"; "I take the canvas, and I edit the pieces in it". The design is drawn
     part by part (the panel, the panel on it, the floating shelf, each flank, the shelf over the TV, the console, each storage),
     and each part is the catalogue unit that makes it: drawn where that unit stands now and at its size. Moved, made wider
     or narrower, hung higher, the part goes with it; taken out, the part goes; a unit added by hand shows as itself. What no
     unit makes (the wall's light, the ceiling box, the decor) stays where the design put it. Each unit's place when the
     wall was laid is kept with the home's copy of the design (currentParams.tvWallBuilder.pieces, by the unit's id), so a
     part is drawn by how far its unit has moved from there. Clicking or dragging a part is the unit's (js/edit3d.js,
     js/face3d.js). */
  function pieces(G, B, mine, room, side, a0, a1){
    const F=FT, g=T().geo(B.fittedSpec), dir=(side==='T' || side==='R') ? 1 : -1, used=new Set();
    const xOf=t=>dir>0 ? (t-a0)/MM : (a1-t)/MM;                                           // ft along the wall to the drawing's mm
    const xs={}; const add=(k, q)=>{ if(q) xs[k]=q; };
    add('panel', g.panel); add('overlay', g.overlay); add('shelf', g.shelf); add('ledge', g.ledge); add('console', g.console);
    (g.flanks||[]).forEach((q, i)=>add('flank'+i, q)); (g.storage||[]).forEach((q, i)=>add('storage'+i, q));
    // where each unit stands now (ft along the wall, its height band)
    const now=n=>{ const d=MODULES[n.getAttr('modType')]||{}, c=(side==='T' || side==='B') ? (n.x()-room.x())/F : (n.y()-room.y())/F, w=n.getAttr('wft')||d.wFt||0, y0=n.getAttr('mountFt')!=null ? +n.getAttr('mountFt') : (d.mountFt||d.baseFt||0);
      return { c, w, y0, h:n.getAttr('hft')||d.heightFt||0 }; };
    B.pieces=B.pieces||{}; const base=n=>{ const id=uidOf(n); if(!B.pieces[id]) B.pieces[id]=now(n); return B.pieces[id]; };
    // each unit to the part it makes: the most overlap where it was laid (a panel on the panel to the overlay first). The units
    // run along the wall either way round from the drawing (a wall laid before 14 Dec 2026 on a bottom or left wall runs
    // mirrored), so both ways are tried, the drawing's parts spread over the units' run, and the better fit kept
    const ks=Object.keys(xs), X0=Math.min(...ks.map(k=>xs[k].x0)), X1=Math.max(...ks.map(k=>xs[k].x1)), bs=mine.map(base);
    const U0=Math.min(...bs.map(b=>b.c-b.w/2)), U1=Math.max(...bs.map(b=>b.c+b.w/2)), k1=(U1-U0)/Math.max(1, X1-X0);
    const fit=o=>{ const tOf=x=>o>0 ? U0+(x-X0)*k1 : U1-(x-X0)*k1, of={}; let total=0;
      mine.forEach((n, i)=>{ const b=bs[i], u0=b.c-b.w/2, u1=b.c+b.w/2, d=MODULES[n.getAttr('modType')]||{}, flat=((d.hl||{}).group==='Wall panelling') || /^(wallPanel|flutedPanel)$/.test((d.hl||{}).role||''); let best=null, sc=0;
        ks.forEach(k=>{ if(/^(panel|overlay|flank)/.test(k)!==flat) return;   // a panel makes the panel, the panel on it or a flank; a shelf, the console or storage the rest
          const q=xs[k], t0=Math.min(tOf(q.x0), tOf(q.x1)), t1=Math.max(tOf(q.x0), tOf(q.x1)), ov=Math.min(u1, t1)-Math.max(u0, t0); if(ov<=0.01) return;
          const vy=Math.max(0, Math.min(b.y0+b.h, (q.y1||0)*MM)-Math.max(b.y0, (q.y0||0)*MM)), v=(ov/Math.max(0.1, u1-u0))*(vy+0.05)*(n.getAttr('onPanel') ? (k==='overlay' ? 10 : 0.1) : 1);
          if(v>sc){ sc=v; best=k; } });
        if(best){ (of[best]=of[best]||[]).push(n); total+=sc; } });
      return { of, total }; };
    const fa=fit(1), fb=fit(-1), of=(fa.total>=fb.total ? fa : fb).of;
    // the parts into their own groups, drawn where their units are now
    const groups={}; G.children.slice().forEach(o=>{ const k=o.userData.part; if(!k || k==='wall' || !xs[k]) return; (groups[k]=groups[k]||new THREE.Group()).add(o); });
    Object.keys(groups).forEach(k=>{ const P=groups[k], us=(of[k]||[]).filter(n=>n.getLayer());
      if(!us.length){ P.traverse(o=>{ if(o.geometry) o.geometry.dispose(); }); return; }       // its unit taken out: the part goes
      const B0=us.map(base), N=us.map(now), lo=a=>Math.min(...a.map(x=>x.c-x.w/2)), hi=a=>Math.max(...a.map(x=>x.c+x.w/2));
      const nl=lo(N), nh=hi(N), q=xs[k], pb=(q.x0+q.x1)/2, sx=((nh-nl)/MM)/Math.max(1, q.x1-q.x0), pn=xOf((nl+nh)/2);   // at its unit's width and middle, now
      P.scale.x=sx; P.position.x=pn-pb*sx;
      const by=Math.min(...B0.map(x=>x.y0)), ny=Math.min(...N.map(x=>x.y0)), bH=Math.max(...B0.map(x=>x.y0+x.h))-by, nH=Math.max(...N.map(x=>x.y0+x.h))-ny;
      const sy=bH>0.05 && nH>0.05 && Math.abs(nH-bH)>0.01 ? nH/bH : 1; P.scale.y=sy; P.position.y=(ny-by*sy)/MM;
      P.userData.node=us[0]; P.userData.tvUnits=us; P.userData.tvPart=k; G.add(P); us.forEach(n=>used.add(n)); });
    return used;
  }
  const _build=window.build3DScene;
  if(typeof _build==='function') window.build3DScene=function(){ const r=_build.apply(this, arguments);
    try{ const sc=typeof v3_scene!=='undefined' ? v3_scene : null; if(sc) place(sc); }catch(e){ console.warn('[tv wall 3d]', e); }
    return r; };
  // each unit's place as laid (js/tv_wall_home.js calls it when a wall is laid), so a part is drawn by how far it moved
  const uidOf=n=>n.getAttr('uid') || (n.setAttr('uid', 'u-'+Date.now().toString(36)+'-'+Math.random().toString(36).slice(2, 7)), n.getAttr('uid'));
  function remember(B, made){ if(!B || !made) return; B.pieces={}; made.forEach(n=>{ const id=n.getLayer() ? uidOf(n) : null, room=id ? roomOf(n) : null; if(!id || !room) return;
    const d=MODULES[n.getAttr('modType')]||{}, side=n.getAttr('wallSide') || (typeof modSide==='function' ? modSide(n, room) : 'T'), F=FT;
    B.pieces[id]={ c:(side==='T' || side==='B') ? (n.x()-room.x())/F : (n.y()-room.y())/F, w:n.getAttr('wft')||d.wFt||0, y0:n.getAttr('mountFt')!=null ? +n.getAttr('mountFt') : (d.mountFt||d.baseFt||0), h:n.getAttr('hft')||d.heightFt||0 }; }); }
  window.SCTvWall3D={ draw, place, pieces, remember };
})();
