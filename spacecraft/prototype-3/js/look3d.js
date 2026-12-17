/* ===================== SpaceCraft Canvas: the 3D view as the eye sees a room =====================
   PD, 17 Oct 2026: the live 3D view still read as clean 3D, not a room. No rendering pass (PD, 16 Oct): the live view
   itself is made to behave like light and surfaces do. On every scene built (loaded after js/fronts3d.js, so it sees
   the doors as they are dressed; js/real3d.js has laid the floors, skirting, doors and windows by then):
   - Light from a room, not a studio. The reflection light (the scene's environment) was a studio box, a grid of white
     panels, which every gloss shutter, tap and polished floor reflected. It is now a room's: a sky and a city through a
     window wall, a pale ceiling, a warm floor. Dusk, with lamps, in the Evening light.
   - Surfaces with a surface. Every drawn finish gets a normal map made from its own texture, so light rakes across it:
     the grain stands up on a wood shutter, the grout sits back between the tiles, a laminate keeps its fine speckle, a
     painted wall its roller stipple. High-gloss and acrylic fronts and polished stone take a clear coat; window glass
     reflects the room.
   - Polished floors reflect the room, a little (since 14 Nov 2026 at most 18% of the floor, less glossy). The home is drawn once a frame mirrored in the floor, small and so soft, and the
     floor shows it by its gloss and the angle you see it at: clearly on vitrified tiles, faintly on wood, hardly on a
     wet-room floor. If frames run slow it turns itself off for the session, as the soft shadows do.
   - Softer shadows. The sun's shadow map is blurred (VSM), so the sun's patch on a floor has a penumbra; in the
     dollhouse the sun stands lower, so walls take light and shade instead of one even top light.
   Room detail off (the Light menu, js/real3d.js) turns this off with it; 'sc.look' = 'off' in localStorage turns off
   only this. Nothing here is priced. Not loaded by the headless engine (engine/canvas.cjs). */
(function(){
  if(typeof THREE==='undefined') return;
  // the floor mirrors the room a little (PD, 14 Nov 2026: "if the floor is a little light colour, we can turn on floor
  // reflection, but keep it to some small amount and less glossy"): at most 18% of a floor's colour, so a reflection that
  // comes out dark on some screens can no longer turn a floor black (it was up to 85%)
  const S={ on:true, refl:true, vsm:true, slow:0 };
  try{ S.on=localStorage.getItem('sc.look')!=='off'; S.refl=localStorage.getItem('sc.look.refl')!=='off'; }catch(e){}
  const R=()=>typeof v3_renderer!=='undefined' ? v3_renderer : null, SC=()=>typeof v3_scene!=='undefined' ? v3_scene : null;
  const realOn=()=>!(window.SCReal && SCReal.on && !SCReal.on());
  const evening=()=>{ try{ return window.SCLight && SCLight.current().preset==='eve'; }catch(e){ return false; } };
  const walking=()=>!!(window.Walk3D && Walk3D.active && Walk3D.active());

  /* ---------------- the room the surfaces reflect: a sky and a city through a window wall, a ceiling, a floor ---------------- */
  const _env={};
  function roomEnv(renderer, eve){
    const k=eve ? 'eve' : 'day'; if(_env[k]) return _env[k];
    const sc=new THREE.Scene();
    // the dome: zenith to horizon to ground, as vertex colours (linear light; brighter than 1 is daylight)
    const g=new THREE.SphereGeometry(50, 48, 24), P=g.attributes.position, col=new Float32Array(P.count*3);
    const top=eve ? [0.04, 0.06, 0.13] : [0.36, 0.56, 0.98], hor=eve ? [0.55, 0.3, 0.22] : [0.95, 0.97, 1.0], gnd=eve ? [0.06, 0.05, 0.05] : [0.46, 0.4, 0.34];
    const kTop=eve ? 0.5 : 1.05, kHor=eve ? 0.7 : 0.95, kGnd=eve ? 0.3 : 0.6;
    for(let i=0;i<P.count;i++){ const y=P.getY(i)/50; let c, s;
      if(y>=0){ const t=Math.pow(y, 0.6); c=[0,1,2].map(j=>hor[j]*kHor*(1-t)+top[j]*kTop*t); }
      else { const t=Math.min(1, -y*4); c=[0,1,2].map(j=>hor[j]*kHor*(1-t)+gnd[j]*kGnd*t); }
      col[3*i]=c[0]; col[3*i+1]=c[1]; col[3*i+2]=c[2]; }
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    sc.add(new THREE.Mesh(g, new THREE.MeshBasicMaterial({ vertexColors:true, side:THREE.BackSide })));
    const lit=(w, h, x, y, z, ry, c, k)=>{ const m=new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color:new THREE.Color(c[0]*k, c[1]*k, c[2]*k), side:THREE.DoubleSide })); m.position.set(x, y, z); m.rotation.y=ry; sc.add(m); return m; };
    // a ceiling, pale and even, and a warm floor near by
    lit(40, 40, 0, 9, 0, 0, eve ? [0.5, 0.42, 0.34] : [1, 0.99, 0.97], eve ? 0.22 : 0.85).rotation.set(Math.PI/2, 0, 0);
    lit(40, 40, 0, -8, 0, 0, eve ? [0.3, 0.22, 0.16] : [0.55, 0.47, 0.4], eve ? 0.25 : 0.65).rotation.set(-Math.PI/2, 0, 0);
    // the window wall: three tall windows to the sky, each in a dark frame so a gloss front reflects a window, not a
    // blur of light; and a smaller one round the corner
    [-6, 0, 6].forEach(x=>{ lit(4.8, 7.1, x, 1.6, -13.9, 0, [0.08, 0.08, 0.09], 1); lit(4.2, 6.5, x, 1.6, -13.8, 0, eve ? [1, 0.75, 0.5] : [1, 0.98, 0.94], eve ? 1.6 : 3.6); });
    lit(3.2, 5.5, 14, 1.4, 3, Math.PI/2, eve ? [0.9, 0.7, 0.5] : [0.96, 0.98, 1], eve ? 1.1 : 2.6);
    // the walls of the room themselves, dim, so a gloss front shows a room's edges, not only the sky
    [[0, 14, 0], [-14, -3, Math.PI/2]].forEach(([x, z, ry])=>lit(30, 12, x, 3, z, ry, eve ? [0.2, 0.17, 0.14] : [0.86, 0.84, 0.8], eve ? 0.3 : 0.42));
    if(eve) [[-5, 8.9, -4], [5, 8.9, -4], [-5, 8.9, 5], [5, 8.9, 5]].forEach(([x, y, z])=>{ const m=new THREE.Mesh(new THREE.CircleGeometry(0.6, 16), new THREE.MeshBasicMaterial({ color:new THREE.Color(16, 12, 7), side:THREE.DoubleSide })); m.position.set(x, y, z); m.rotation.x=Math.PI/2; sc.add(m); });
    const pm=new THREE.PMREMGenerator(renderer), env=pm.fromScene(sc, 0.035).texture; pm.dispose();
    sc.traverse(o=>{ if(o.geometry) o.geometry.dispose(); if(o.material) o.material.dispose(); });
    return (_env[k]=env);
  }

  /* ---------------- a normal map from a texture: its light and dark as height ---------------- */
  const _nrm={};
  function normalFrom(tex, gain){
    if(!tex || !tex.image) return null;
    const img=tex.image, w=img.width||img.naturalWidth, h=img.height||img.naturalHeight; if(!w || !h) return null;
    const key=tex.uuid+':'+(gain||1); if(_nrm[key]) return _nrm[key];
    const W=Math.min(512, w), H=Math.min(512, h), c=document.createElement('canvas'); c.width=W; c.height=H; const x=c.getContext('2d');
    try{ x.drawImage(img, 0, 0, W, H); }catch(e){ return null; }
    let d; try{ d=x.getImageData(0, 0, W, H).data; }catch(e){ return null; }
    const lum=new Float32Array(W*H); for(let i=0;i<W*H;i++) lum[i]=(0.299*d[4*i]+0.587*d[4*i+1]+0.114*d[4*i+2])/255;
    const out=x.createImageData(W, H), o=out.data, k=(gain||1)*5, at=(i, j)=>lum[((j+H)%H)*W+((i+W)%W)];
    for(let j=0;j<H;j++) for(let i=0;i<W;i++){
      const dx=(at(i+1, j)-at(i-1, j))*k, dy=(at(i, j+1)-at(i, j-1))*k, l=1/Math.sqrt(dx*dx+dy*dy+1), p=4*(j*W+i);
      o[p]=(-dx*l*0.5+0.5)*255; o[p+1]=(dy*l*0.5+0.5)*255; o[p+2]=(l*0.5+0.5)*255; o[p+3]=255; }   // canvas y runs down: dy flips
    x.putImageData(out, 0, 0);
    const t=new THREE.CanvasTexture(c); t.wrapS=t.wrapT=THREE.RepeatWrapping; t.repeat.copy(tex.repeat); t.offset.copy(tex.offset);
    const r=R(); if(r && r.capabilities) t.anisotropy=Math.min(8, r.capabilities.getMaxAnisotropy());
    return (_nrm[key]=t);
  }
  // a painted wall's roller stipple, and a polished tile's faint undulation, drawn once
  let _stipple=null;
  function stippleTex(){
    if(_stipple) return _stipple;
    const S=256, c=document.createElement('canvas'); c.width=c.height=S; const x=c.getContext('2d'); x.fillStyle='#808080'; x.fillRect(0, 0, S, S);
    let s=11; const rnd=()=>((s=(s*16807)%2147483647)/2147483647);
    for(let i=0;i<9000;i++){ x.fillStyle=`rgba(${rnd()<0.5 ? '0,0,0' : '255,255,255'},${0.05+rnd()*0.12})`; const r=0.6+rnd()*1.4; x.beginPath(); x.arc(rnd()*S, rnd()*S, r, 0, Math.PI*2); x.fill(); }
    const t=new THREE.CanvasTexture(c); t.wrapS=t.wrapT=THREE.RepeatWrapping; return (_stipple=normalFrom(t, 0.35));   // the normal map, not the speckle it is made from
  }

  /* ---------------- world-space mapping for a plain box (a wall): one repeat to `tile` ft ---------------- */
  const _p=new THREE.Vector3(), _n=new THREE.Vector3(), _nm=new THREE.Matrix3();
  function worldUV(o, tile){
    const g0=o.geometry; if(!g0 || !g0.attributes.position || o.userData.lookUV) return; o.userData.lookUV=true;
    const g=g0.clone(); if(!g.attributes.normal) g.computeVertexNormals();
    o.updateMatrixWorld(true); _nm.getNormalMatrix(o.matrixWorld);
    const P=g.attributes.position, N=g.attributes.normal, uv=new Float32Array(P.count*2);
    for(let i=0;i<P.count;i++){ _p.fromBufferAttribute(P, i).applyMatrix4(o.matrixWorld); _n.fromBufferAttribute(N, i).applyMatrix3(_nm);
      const ax=Math.abs(_n.x), ay=Math.abs(_n.y), az=Math.abs(_n.z), flat=ay>=ax && ay>=az;
      uv[2*i]=(flat ? _p.x : ax>=az ? _p.z : _p.x)/tile; uv[2*i+1]=(flat ? _p.z : _p.y)/tile; }
    g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); o.geometry=g; if(o.userData.temp) g0.dispose();
  }

  /* ---------------- materials, derived from the ones the scene was built with (never changed in place) ---------------- */
  let derived=new Map(), made=[];
  const own=x=>{ made.push(x); return x; };
  function derive(m, how){
    if(derived.has(m)) return derived.get(m);
    let d=null;
    try{ d=how(m); }catch(e){ console.warn('[look3d]', e); d=null; }
    if(d){ d.userData=Object.assign({}, m.userData, d.userData||{}); own(d); }
    derived.set(m, d || m); return d || m;
  }
  // a physical material with the drawn one's colour, texture and light (built, not copied: a copy would take undefined
  // for every physical value the drawn one lacks, and the specular goes wrong on an undefined ior)
  const physical=(m, extra)=>new THREE.MeshPhysicalMaterial(Object.assign({ color:m.color.clone(), map:m.map||null, roughness:m.roughness, metalness:m.metalness, envMapIntensity:m.envMapIntensity==null ? 1 : m.envMapIntensity,
    side:m.side, transparent:m.transparent, opacity:m.opacity, emissive:m.emissive ? m.emissive.clone() : undefined, polygonOffset:m.polygonOffset, polygonOffsetFactor:m.polygonOffsetFactor, polygonOffsetUnits:m.polygonOffsetUnits }, extra));
  // a room's floor as js/real3d.js lays it: tiles, wood, or the small matt tiles of a wet room or a balcony
  const floorOf=node=>{ const t=`${node.getAttr ? node.getAttr('rtype')||'' : ''} ${node.getAttr ? node.getAttr('roomLabel')||'' : ''}`.toLowerCase();
    if(/toilet|bath|powder|wash|wc\b/.test(t)) return 'wet'; if(/balcony|utility|terrace|sit ?out|deck/.test(t)) return 'out'; return 'tile'; };   // one standard floor: js/real3d.js floorKind
  const withNormal=(m, gain, scale, extra)=>{ const n=normalFrom(m.map, gain); if(!n) return null; const d=m.clone(); d.normalMap=n; d.normalScale=new THREE.Vector2(scale, scale); if(extra) Object.assign(d, extra); return d; };
  // how glossy a drawn finish is, from the roughness js/hl_catalogue.js gave it (0.14 high gloss, 0.32 gloss, 0.62 matte)
  const kind=m=>m.transparent ? 'glass' : m.metalness>0.5 ? 'metal' : m.map ? (m.roughness<=0.2 ? 'highgloss' : m.roughness<=0.36 ? 'gloss' : 'matte') : 'plain';

  function surfaces(scene){
    const walls=(scene.userData.walls||[]).concat(scene.userData.faces||[]), floors=[];   // the strips over doors and windows too (js/view3d.js faces)
    scene.traverse(o=>{
      if(!o.isMesh || !o.material || Array.isArray(o.material)) return;
      const m=o.material; if(m.userData.gltf || m.userData.look || m.userData.glass || m.userData.mirror) return;
      if(m.isShaderMaterial || m.isMeshBasicMaterial || m.isSpriteMaterial) return;
      // a floor slab (js/view3d.js lays one per room; js/real3d.js refinishes it)
      if(o.userData.room && o.geometry.parameters && o.geometry.parameters.height===0.1 && m.map){
        const fk=floorOf(o.userData.room), tile=fk==='tile', wood=fk==='wood', wet=fk==='wet';
        // a polished tile with a soft sheen: at roughness 0.16 under a 0.55 clear coat it showed the reflection light's window as
        // a hot spot and, with the mirrored room below, read as a black glass floor (PD, 14 Nov 2026: "less glossy")
        o.material=derive(m, x=>{ const n=normalFrom(x.map, tile ? 1 : wood ? 0.8 : 0.6); const d=physical(x, tile ? { roughness:0.3, clearcoat:0.2, clearcoatRoughness:0.25 } : wood ? { roughness:0.46 } : { roughness:x.roughness });
          if(n){ d.normalMap=n; d.normalScale=new THREE.Vector2(tile ? 0.7 : 0.45, tile ? 0.7 : 0.45); } d.userData.look='floor'; d.userData.refl=tile ? 0.35 : wood ? 0.16 : wet ? 0.08 : 0; return d; });
        floors.push(o); return;
      }
      const k=kind(m);
      if(k==='glass'){ if(m.opacity<0.5 && !m.map) o.material=derive(m, x=>{ const d=x.clone(); Object.assign(d, { roughness:0.03, metalness:0, envMapIntensity:1.6, opacity:Math.min(0.42, x.opacity+0.1) }); d.color.set(0xe8f1f6); if(!d.userData.lin) d.color.convertSRGBToLinear(); d.userData.lin=true; d.userData.look='glass'; return d; }); return; }
      if(k==='metal'){ o.material=derive(m, x=>{ const d=x.clone(); d.roughness=Math.max(0.12, Math.min(x.roughness, 0.45)); d.envMapIntensity=(x.envMapIntensity||1)*1.15; d.userData.look='metal'; return d; }); return; }
      if(k==='highgloss' || k==='gloss'){ o.material=derive(m, x=>{ const d=physical(x, k==='highgloss' ? { roughness:0.05, clearcoat:1, clearcoatRoughness:0.02 } : { roughness:0.2, clearcoat:0.7, clearcoatRoughness:0.08 }); const n=normalFrom(x.map, 0.5); if(n){ d.normalMap=n; d.normalScale=new THREE.Vector2(k==='highgloss' ? 0.12 : 0.22, k==='highgloss' ? 0.12 : 0.22); } d.userData.look=k; return d; }); return; }
      if(k==='matte'){ o.material=derive(m, x=>{ const d=withNormal(x, 1, 0.55, { roughness:Math.min(x.roughness, 0.58) }); if(d) d.userData.look='matte'; return d; }); return; }
      // a plain wall panel (js/view3d.js: a box per wall face in the room's paint): the roller's stipple, mapped on the wall
      if(k==='plain' && walls.includes(o) && o.userData.temp && !o.userData.real && m.roughness>=0.9){
        worldUV(o, 1.5);
        o.material=derive(m, x=>{ const d=x.clone(); d.normalMap=stippleTex(); d.normalScale=new THREE.Vector2(0.35, 0.35); d.roughness=0.88; d.userData.look='wall'; return d; }); return; }
    });
    return floors;
  }

  /* ---------------- the home mirrored in its polished floors: one small pass a frame, blended by gloss and angle ---------------- */
  const RF={ rt:null, cam:new THREE.PerspectiveCamera(), tm:new THREE.Matrix4(), frame:-1, busy:false, floors:[], u:{ tReflect:{ value:null }, reflMatrix:{ value:null }, reflStrength:{ value:0 } } };
  RF.u.reflMatrix.value=RF.tm;
  const P=new THREE.Vector3(), C=new THREE.Vector3(), N=new THREE.Vector3(0, 1, 0), V=new THREE.Vector3(), L=new THREE.Vector3(), T=new THREE.Vector3(), Rm=new THREE.Matrix4(), plane=new THREE.Plane(), clip=new THREE.Vector4(), q=new THREE.Vector4(), size=new THREE.Vector2();
  function reflShader(d, strength){
    d.onBeforeCompile=sh=>{
      sh.uniforms.tReflect=RF.u.tReflect; sh.uniforms.reflMatrix=RF.u.reflMatrix; sh.uniforms.reflStrength={ value:strength };
      sh.vertexShader='uniform mat4 reflMatrix; varying vec4 vReflUv;\n'+sh.vertexShader.replace('#include <project_vertex>', '#include <project_vertex>\n vReflUv = reflMatrix * modelMatrix * vec4( transformed, 1.0 );');
      sh.fragmentShader='uniform sampler2D tReflect; uniform float reflStrength; varying vec4 vReflUv;\n'+sh.fragmentShader.replace('#include <output_fragment>',
        `if( reflStrength > 0.0 && vReflUv.w > 0.0 ){ vec3 refl = texture2DProj( tReflect, vReflUv ).rgb;
           float f = pow( 1.0 - clamp( dot( normalize( vViewPosition ), normal ), 0.0, 1.0 ), 3.0 );
           float k = clamp( reflStrength * ( 0.3 + 0.7 * f ) * ( 1.0 - clamp( roughnessFactor * 1.6, 0.0, 0.85 ) ), 0.0, 0.18 );
           outgoingLight = mix( outgoingLight, refl * ( 0.75 + 0.25 * diffuseColor.rgb ), k ); }
         #include <output_fragment>`);
    };
    d.customProgramCacheKey=()=>'look-refl';
  }
  // once per frame drawn to the screen (the renderer is wrapped below to count those; the nested pass here and the soft
  // shadow's own passes draw to targets), from the first floor the frame reaches: the whole home, from under the floor,
  // into a small target
  function reflect(renderer, scene, camera){
    if(!S.refl || RF.busy || !camera.isPerspectiveCamera) return;
    if(RF.frame===RF.tick) return; RF.frame=RF.tick;
    // seen from high above (the dollhouse looked down into) a floor shows next to nothing of the room: no pass, and the
    // floors show none. A pass costs a second drawing of the home, so a camera that has not moved keeps its last one
    const high=!walking() && typeof v3_controls!=='undefined' && v3_controls && v3_controls===(typeof v3_controls!=='undefined' ? v3_controls : null) && v3_controls.getPolarAngle && v3_controls.getPolarAngle()<0.8;
    if(high){ RF.u.tReflect.value=null; return; }
    const pose=camera.matrixWorld.elements.map(v=>v.toFixed(3)).join(',')+'|'+camera.projectionMatrix.elements[0].toFixed(4)+'|'+camera.projectionMatrix.elements[5].toFixed(4);
    if(RF.u.tReflect.value && pose===RF.pose) return; RF.pose=pose;
    const t0=performance.now();
    renderer.getDrawingBufferSize(size); const w=Math.max(160, Math.round(size.x*0.5)), h=Math.max(120, Math.round(size.y*0.5));   // half size: smaller came out jagged
    if(!RF.rt) RF.rt=new THREE.WebGLRenderTarget(w, h, { minFilter:THREE.LinearFilter, magFilter:THREE.LinearFilter, type:THREE.UnsignedByteType });   // (half float drew black on some machines)
    else if(RF.rt.width!==w || RF.rt.height!==h) RF.rt.setSize(w, h);
    const vc=RF.cam; C.setFromMatrixPosition(camera.matrixWorld); if(C.y<=0.02) return;
    P.set(0, 0, 0); V.subVectors(P, C); V.reflect(N).negate().add(P);
    Rm.extractRotation(camera.matrixWorld); L.set(0, 0, -1).applyMatrix4(Rm).add(C); T.subVectors(P, L).reflect(N).negate().add(P);
    vc.position.copy(V); vc.up.set(0, 1, 0).applyMatrix4(Rm).reflect(N); vc.lookAt(T);
    vc.near=camera.near; vc.far=camera.far; vc.layers.mask=camera.layers.mask; vc.updateMatrixWorld(); vc.projectionMatrix.copy(camera.projectionMatrix);
    RF.tm.set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1); RF.tm.multiply(vc.projectionMatrix); RF.tm.multiply(vc.matrixWorldInverse);
    plane.setFromNormalAndCoplanarPoint(N, P); plane.applyMatrix4(vc.matrixWorldInverse);
    clip.set(plane.normal.x, plane.normal.y, plane.normal.z, plane.constant);
    const e=vc.projectionMatrix.elements; q.x=(Math.sign(clip.x)+e[8])/e[0]; q.y=(Math.sign(clip.y)+e[9])/e[5]; q.z=-1; q.w=(1+e[10])/e[14];
    clip.multiplyScalar(2/clip.dot(q)); e[2]=clip.x; e[6]=clip.y; e[10]=clip.z+1-0.003; e[14]=clip.w;
    const was=renderer.getRenderTarget(), auto=renderer.shadowMap.autoUpdate, hid=[];
    RF.floors.forEach(f=>{ if(f.visible){ f.visible=false; hid.push(f); } });
    RF.busy=true; renderer.shadowMap.autoUpdate=false;
    try{ renderer.setRenderTarget(RF.rt); renderer.clear(); renderer.render(scene, vc); }
    finally{ renderer.setRenderTarget(was); renderer.shadowMap.autoUpdate=auto; RF.busy=false; hid.forEach(f=>f.visible=true); }
    if(camera.viewport) renderer.state.viewport(camera.viewport);
    RF.u.tReflect.value=RF.rt.texture;
    const dt=performance.now()-t0; S.slow=dt>24 ? S.slow+1 : Math.max(0, S.slow-1);
    if(S.slow>45){ S.refl=false; RF.u.tReflect.value=null; console.info('[look3d] floor reflections off: frames were too slow on this machine'); }
  }
  /* ---------------- as a camera sees it: the bright things glare a little (bloom), and the frame darkens toward its edges ----------------
     After the view is drawn (and js/real3d.js has laid its soft shadow over it), the screen is copied, its bright parts
     (the sky in a window, a downlight, the sun on a floor, a highlight on gloss) taken out at a quarter of the size,
     blurred, and added back softly. Core three.js only, like the soft shadow. */
  const PP={ on:true, tex:null, w:0, h:0, rtA:null, rtB:null, quad:null, qscene:null, cam:new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1), pos:new THREE.Vector2(0, 0), slow:0 };
  try{ PP.on=localStorage.getItem('sc.look.glow')!=='off'; }catch(e){}
  const QV='varying vec2 vUv; void main(){ vUv=uv; gl_Position=vec4(position.xy, 0.0, 1.0); }';
  function ppSetup(){
    if(PP.mats) return;
    const sm=(frag, blend)=>{ const m=new THREE.ShaderMaterial({ uniforms:{ tex:{ value:null }, dir:{ value:new THREE.Vector2(1, 0) }, size:{ value:new THREE.Vector2() }, threshold:{ value:0.9 }, strength:{ value:0.35 }, vig:{ value:0.12 } },
      vertexShader:QV, fragmentShader:frag, depthTest:false, depthWrite:false, toneMapped:false }); if(blend) Object.assign(m, blend); return m; };
    PP.mats={
      // only what is near white on screen glares (a window's sky, a lamp, the sun on a floor, a highlight): a white wall
      // in a room's light sits below the threshold, so the room stays crisp
      bright:sm(`uniform sampler2D tex; uniform float threshold; varying vec2 vUv;
        void main(){ vec3 c=texture2D(tex, vUv).rgb; float l=dot(c, vec3(0.2126, 0.7152, 0.0722)); gl_FragColor=vec4(c*smoothstep(threshold, 1.0, l), 1.0); }`),
      blur:sm(`uniform sampler2D tex; uniform vec2 dir, size; varying vec2 vUv;
        void main(){ vec2 px=dir/size; vec3 s=texture2D(tex, vUv).rgb*0.227;
          s+=(texture2D(tex, vUv+px*1.385).rgb+texture2D(tex, vUv-px*1.385).rgb)*0.316; s+=(texture2D(tex, vUv+px*3.231).rgb+texture2D(tex, vUv-px*3.231).rgb)*0.07;
          gl_FragColor=vec4(s, 1.0); }`),
      add:sm(`uniform sampler2D tex; uniform float strength; varying vec2 vUv; void main(){ gl_FragColor=vec4(texture2D(tex, vUv).rgb*strength, 1.0); }`,
        { transparent:true, blending:THREE.CustomBlending, blendEquation:THREE.AddEquation, blendSrc:THREE.OneFactor, blendDst:THREE.OneFactor }),
      vig:sm(`uniform float vig; varying vec2 vUv; void main(){ float d=length((vUv-0.5)*vec2(1.25, 1.0)); gl_FragColor=vec4(vec3(1.0-vig*smoothstep(0.45, 0.95, d)), 1.0); }`,
        { transparent:true, blending:THREE.CustomBlending, blendEquation:THREE.AddEquation, blendSrc:THREE.DstColorFactor, blendDst:THREE.ZeroFactor }),
    };
    PP.quad=new THREE.Mesh(new THREE.PlaneGeometry(2, 2), PP.mats.bright); PP.quad.frustumCulled=false; PP.qscene=new THREE.Scene(); PP.qscene.add(PP.quad);
  }
  function ppTargets(r){
    r.getDrawingBufferSize(size); const w=Math.round(size.x), h=Math.round(size.y); if(PP.tex && PP.w===w && PP.h===h) return;
    [PP.tex, PP.rtA, PP.rtB].forEach(t=>t && t.dispose());
    PP.tex=new THREE.FramebufferTexture(w, h, THREE.RGBAFormat); PP.tex.minFilter=PP.tex.magFilter=THREE.LinearFilter;
    const qw=Math.max(2, Math.round(w/4)), qh=Math.max(2, Math.round(h/4));
    PP.rtA=new THREE.WebGLRenderTarget(qw, qh, { depthBuffer:false }); PP.rtB=new THREE.WebGLRenderTarget(qw, qh, { depthBuffer:false }); PP.w=w; PP.h=h; PP.qw=qw; PP.qh=qh;
  }
  function post(r, render){
    ppSetup(); ppTargets(r);
    const t0=performance.now(), auto=r.autoClear, M=PP.mats;
    r.copyFramebufferToTexture(PP.pos, PP.tex);
    const pass=(mat, to, tex, dir)=>{ mat.uniforms.tex.value=tex; mat.uniforms.size.value.set(PP.qw, PP.qh); if(dir) mat.uniforms.dir.value.set(dir[0], dir[1]); PP.quad.material=mat; r.setRenderTarget(to); render(PP.qscene, PP.cam); };
    pass(M.bright, PP.rtA, PP.tex); pass(M.blur, PP.rtB, PP.rtA.texture, [1, 0]); pass(M.blur, PP.rtA, PP.rtB.texture, [0, 1]); pass(M.blur, PP.rtB, PP.rtA.texture, [1.6, 0]); pass(M.blur, PP.rtA, PP.rtB.texture, [0, 1.6]);
    r.setRenderTarget(null); r.autoClear=false;
    PP.quad.material=M.add; M.add.uniforms.tex.value=PP.rtA.texture; render(PP.qscene, PP.cam);
    PP.quad.material=M.vig; render(PP.qscene, PP.cam);
    r.autoClear=auto;
    const dt=performance.now()-t0; PP.slow=dt>12 ? PP.slow+1 : Math.max(0, PP.slow-1);
    if(PP.slow>45){ PP.on=false; console.info('[look3d] glow off: frames were too slow on this machine'); }
  }
  function hookRenderer(){
    const r=R(); if(!r || r.__look) return; r.__look=true;
    const render=r.render.bind(r);
    r.render=function(scene, cam){
      const top=r.getRenderTarget()===null; if(top) RF.tick=(RF.tick||0)+1;
      render(scene, cam);
      if(top && PP.on && S.on && realOn() && scene===SC() && cam && cam.isPerspectiveCamera) try{ post(r, render); }catch(e){ PP.on=false; console.warn('[look3d] glow', e); }
    };
  }
  function floorsReflect(scene, floors){
    RF.floors=floors; hookRenderer();
    floors.forEach(f=>{ const d=f.material; if(!d.userData.look || d.userData.reflSet) return; d.userData.reflSet=true;
      reflShader(d, d.userData.refl||0); d.needsUpdate=true;
      f.onBeforeRender=(renderer, sc, camera)=>{ if(S.on && S.refl && realOn()) reflect(renderer, sc, camera); }; });
  }

  /* ---------------- the light: a blurred shadow, and a lower sun over the dollhouse ---------------- */
  function light(scene){
    const r=R(); if(r && S.vsm && r.shadowMap.type!==THREE.VSMShadowMap){ r.shadowMap.type=THREE.VSMShadowMap; scene.traverse(o=>{ if(o.isMesh && o.material) (Array.isArray(o.material) ? o.material : [o.material]).forEach(m=>m.needsUpdate=true); }); }
    let sun=null; scene.traverse(n=>{ if(!sun && n.isDirectionalLight && n.castShadow && !n.userData.scLamp) sun=n; }); if(!sun) return;
    sun.shadow.bias=-0.00015; sun.shadow.normalBias=0.03; sun.shadow.radius=Math.max(sun.shadow.radius, 5); if('blurSamples' in sun.shadow) sun.shadow.blurSamples=14;
    if(!walking() && !sun.userData.lookLow){ const sp=(typeof _layoutCenter==='function' ? _layoutCenter().span : 40);
      sun.position.set(sp*0.8, sp*1.0, sp*0.55); sun.userData.lookLow=true; }   // about 50 degrees up: walls take light and shade
  }

  /* ---------------- hooks ---------------- */
  function apply(){
    const scene=SC(), r=R(); if(!scene || !r || !S.on || !realOn()) return;
    try{
      scene.environment=roomEnv(r, evening());
      const floors=surfaces(scene);
      floorsReflect(scene, floors);
      light(scene);
      if(window.SCLight && SCLight.prepare) SCLight.prepare(scene);   // the new materials take the preset's reflection light and true colours too
    }catch(e){ console.warn('[look3d]', e); }
  }
  const _build=window.build3DScene;
  if(typeof _build==='function') window.build3DScene=function(){ const r=_build.apply(this, arguments); derived=new Map(); apply(); return r; };
  const _dispose=window.disposeScene;
  if(typeof _dispose==='function') window.disposeScene=function(){ made.forEach(x=>{ try{ x.dispose(); }catch(e){} }); made=[]; derived=new Map(); RF.floors=[]; return _dispose.apply(this, arguments); };
  // the light changes: the room outside the windows changes with it
  window.addEventListener('load', ()=>{ if(window.SCLight && SCLight.set && !SCLight.set.__look){ const set=SCLight.set; SCLight.set=function(){ const r=set.apply(this, arguments); try{ const sc=SC(), rr=R(); if(sc && rr && S.on && realOn()) sc.environment=roomEnv(rr, evening()); }catch(e){} return r; }; SCLight.set.__look=true; } });

  window.SCLook={ on:()=>S.on, set:on=>{ S.on=!!on; try{ localStorage.setItem('sc.look', on ? 'on' : 'off'); }catch(e){} if(typeof window.refresh3DIfActive==='function') window.refresh3DIfActive(); },
    refl:on=>{ if(on===undefined) return S.refl; S.refl=!!on; S.slow=0; if(!on) RF.u.tReflect.value=null; try{ localStorage.setItem('sc.look.refl', on ? 'on' : 'off'); }catch(e){} },
    glow:on=>{ if(on===undefined) return PP.on; PP.on=!!on; PP.slow=0; try{ localStorage.setItem('sc.look.glow', on ? 'on' : 'off'); }catch(e){} },
    _rf:()=>RF, _pp:()=>PP, _env:()=>_env, apply };
})();
