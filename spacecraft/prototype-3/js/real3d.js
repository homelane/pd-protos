/* ===================== SpaceCraft Canvas: the 3D view as the home will be =====================
   PD, 16 and 17 Oct 2026: no rendering; make the live 3D view real and add the architecture around it, so people can
   imagine it as their home. On every scene built (after js/view3d.js, before js/light3d.js takes the light):
   - Finishes at their true size. The units' models carry no texture coordinates, so a shutter's wood grain or matte
     speckle showed as one flat colour. Every face of a unit is mapped from where it is: 600 mm to a repeat, the grain
     running up a shutter and across a top, whatever size the unit is made to.
   - Floors as a home has them: polished vitrified tiles (800 mm) in the living, dining, kitchen, foyer and passages,
     wood in the bedrooms and dressing rooms, small matt anti-skid tiles in the toilets, utility and balconies; a
     100 mm skirting along every wall, tile or wood as the floor is.
   - Doors: a frame in the wall and an architrave on each face, the leaf open into the room the plan swings it into,
     with its lever handles; the main door in teak. Sliding doors and windows: an aluminium frame and sashes, and a
     window sill on the inside.
   - Light in the corners: a soft shadow where the walls meet the floor and each other, under every unit and piece of
     furniture, and (walking through) where they meet the ceiling.
   - Walking through: a cornice and recessed downlights on the ceiling, and a view out of the windows (sky, the city
     and trees), at dusk in the Evening light.
   Wall pieces join view3d's wall list, so the dollhouse's cut-away and the room photos hide them with their wall.
   Everything here is drawn, never priced: the plan, the units and the quotation are untouched. Not loaded by the
   headless engine (engine/canvas.cjs skips it). */
(function(){
  if(typeof THREE==='undefined') return;
  const MM=1/304.8, LAYER=1;                                  // the walkthrough's own layer (js/walk3d.js)
  const TILE=600*MM;                                          // a finish's repeat on a unit
  const OPP={ T:'B', B:'T', L:'R', R:'L' };
  const AX={ T:[1,0], B:[1,0], L:[0,1], R:[0,1] }, IN={ T:[0,1], B:[0,-1], L:[1,0], R:[-1,0] };   // along the wall, into the room (plan x, y)
  const NRM={ T:new THREE.Vector3(0,0,-1), B:new THREE.Vector3(0,0,1), L:new THREE.Vector3(-1,0,0), R:new THREE.Vector3(1,0,0) };
  const S={ on:true };
  try{ S.on=localStorage.getItem('sc.real')!=='off'; }catch(e){}

  /* ---------------- textures, drawn once ---------------- */
  const TEX={};
  function canvasTex(key, w, h, draw, srgb){
    if(TEX[key]) return TEX[key];
    const c=document.createElement('canvas'); c.width=w; c.height=h; draw(c.getContext('2d'), w, h);
    const t=new THREE.CanvasTexture(c); t.wrapS=t.wrapT=THREE.RepeatWrapping;
    if(srgb!==false){ if('colorSpace' in t) t.colorSpace=THREE.SRGBColorSpace; else if('encoding' in t) t.encoding=THREE.sRGBEncoding; }
    const r=typeof v3_renderer!=='undefined' && v3_renderer; if(r && r.capabilities) t.anisotropy=Math.min(8, r.capabilities.getMaxAnisotropy());
    return (TEX[key]=t);
  }
  const rnd=(()=>{ let s=7; return ()=>((s=(s*16807)%2147483647)/2147483647); })();   // the same floors every time
  // polished vitrified tiles, 2 x 2 to a texture: warm ivory with soft veins, fine grout
  const tileTex=()=>canvasTex('tile', 1024, 1024, (x, W)=>{
    const T=W/2;
    for(let i=0;i<2;i++) for(let j=0;j<2;j++){
      const g=x.createLinearGradient(i*T, j*T, i*T+T, j*T+T), k=(rnd()-0.5)*10;
      g.addColorStop(0, `rgb(${222+k|0},${214+k|0},${199+k|0})`); g.addColorStop(1, `rgb(${212+k|0},${203+k|0},${187+k|0})`);   // a light ivory marble (PD, 14 Nov 2026)
      x.fillStyle=g; x.fillRect(i*T, j*T, T, T);
      x.save(); x.beginPath(); x.rect(i*T, j*T, T, T); x.clip();
      for(let v=0;v<6;v++){ x.strokeStyle=`rgba(122,102,78,${0.08+rnd()*0.12})`; x.lineWidth=0.8+rnd()*2.6;
        x.beginPath(); let px=i*T+rnd()*T, py=j*T; x.moveTo(px, py); for(let s=0;s<14;s++){ px+=(rnd()-0.35)*T*0.16; py+=T/12; x.lineTo(px, py); } x.stroke(); }
      for(let n=0;n<900;n++){ x.fillStyle=`rgba(120,100,80,${rnd()*0.05})`; x.fillRect(i*T+rnd()*T, j*T+rnd()*T, 1.5, 1.5); }
      x.restore();
    }
    x.fillStyle='rgba(118,104,86,0.95)'; [0, T].forEach(p=>{ x.fillRect(p, 0, 3, W); x.fillRect(0, p, W, 3); });
  });
  // small matt tiles (300 mm), 4 x 4 to a texture: anti-skid, for wet floors
  const smallTileTex=(key, rgb)=>canvasTex('small:'+key, 512, 512, (x, W)=>{
    const T=W/4;
    for(let i=0;i<4;i++) for(let j=0;j<4;j++){ const k=(rnd()-0.5)*12; x.fillStyle=`rgb(${rgb[0]+k|0},${rgb[1]+k|0},${rgb[2]+k|0})`; x.fillRect(i*T, j*T, T, T);
      for(let n=0;n<500;n++){ const d=rnd()<0.5; x.fillStyle=`rgba(${d?'0,0,0':'255,255,255'},${rnd()*0.07})`; x.fillRect(i*T+rnd()*T, j*T+rnd()*T, 1.6, 1.6); } }
    x.fillStyle='rgba(90,84,76,0.75)'; for(let p=0;p<W;p+=T){ x.fillRect(p, 0, 2.5, W); x.fillRect(0, p, W, 2.5); }
  });
  // a wood leaf or frame: the grain drawn along the texture's width, which the mapping runs up a face (as js/modular.js's)
  const woodTex=(key, base)=>canvasTex('wood:'+key, 512, 256, (x, W, H)=>{
    x.fillStyle=base; x.fillRect(0, 0, W, H);
    for(let i=0;i<70;i++){ const py=rnd()*H; x.strokeStyle=`rgba(40,22,10,${0.04+rnd()*0.12})`; x.lineWidth=0.4+rnd()*1.8;
      x.beginPath(); x.moveTo(0, py); for(let px=0;px<=W;px+=16) x.lineTo(px, py+Math.sin((px+i*41)/47)*2.2); x.stroke(); }
    for(let i=0;i<20;i++){ const py=rnd()*H; x.strokeStyle=`rgba(255,240,220,${rnd()*0.05})`; x.lineWidth=0.8; x.beginPath(); x.moveTo(0, py); x.lineTo(W, py); x.stroke(); }
  });
  // a soft edge: dark at v = 0, clear by v = 1 (the canvas is drawn upside down: three flips it)
  const fadeTex=()=>canvasTex('fade', 4, 128, (x, W, H)=>{ for(let y=0;y<H;y++){ const t=1-y/H; x.fillStyle=`rgba(0,0,0,${Math.pow(1-t, 2.4)})`; x.fillRect(0, y, W, 1); } }, false);
  // a soft footprint: the shadow a unit or a sofa leaves on the floor round its base
  // a soft shadow, dark in the middle and gone well inside its edges on every side (PD, 22 Nov 2026: "the shadow of the modules
  // is looking boxy and weird": the old one filled a solid black rectangle and only blurred its rim, a hard box in every shadow)
  let _blob=null;
  const blobTex=()=>_blob || (_blob=softTex(64, (u, v)=>smooth(0, 0.45, Math.min(u, 1-u))*smooth(0, 0.45, Math.min(v, 1-v))));
  // the sky, horizon to zenith, and the city: blocks and their windows in the haze, trees in front
  const skyTex=eve=>canvasTex('sky:'+eve, 4, 512, (x, W, H)=>{ const g=x.createLinearGradient(0, 0, 0, H);
    if(eve){ g.addColorStop(0, '#1b2440'); g.addColorStop(0.42, '#46496e'); g.addColorStop(0.5, '#c27a5c'); g.addColorStop(0.56, '#2a2633'); g.addColorStop(1, '#141619'); }
    else { g.addColorStop(0, '#7fa7d6'); g.addColorStop(0.45, '#cfdff0'); g.addColorStop(0.5, '#eef0ec'); g.addColorStop(0.53, '#b9bdb6'); g.addColorStop(1, '#8b9188'); }
    x.fillStyle=g; x.fillRect(0, 0, W, H); });
  const cityTex=eve=>canvasTex('city:'+eve, 4096, 512, (x, W, H)=>{
    const rows=[{ y:0.62, h:[0.1, 0.42], c:eve ? [44,46,62] : [178,188,200], lit:0.25 }, { y:0.7, h:[0.06, 0.3], c:eve ? [30,32,44] : [150,160,170], lit:0.35 }, { y:0.8, h:[0.03, 0.16], c:eve ? [22,24,30] : [126,134,138], lit:0.4 }];
    rows.forEach(r=>{ let px=0; while(px<W){ const bw=40+rnd()*150, bh=H*(r.h[0]+rnd()*(r.h[1]-r.h[0])), top=H*r.y-bh, k=(rnd()-0.5)*14;
      x.fillStyle=`rgb(${r.c[0]+k|0},${r.c[1]+k|0},${r.c[2]+k|0})`; x.fillRect(px, top, bw, H-top);
      for(let wy=top+8; wy<H*r.y-6; wy+=13) for(let wx=px+6; wx<px+bw-8; wx+=11){ if(rnd()<(eve ? r.lit : 0.5)){ x.fillStyle=eve ? `rgba(255,${190+rnd()*40|0},120,${0.5+rnd()*0.5})` : 'rgba(90,104,122,0.35)'; x.fillRect(wx, wy, 5, 7); } }
      px+=bw+rnd()*30; } });
    for(let px=0;px<W;px+=10){ const th=H*(0.06+rnd()*0.07), cx=px+rnd()*10; x.fillStyle=eve ? `rgba(14,20,16,${0.8+rnd()*0.2})` : `rgba(${74+rnd()*20|0},${96+rnd()*20|0},${70+rnd()*14|0},0.95)`;
      x.beginPath(); x.ellipse(cx, H*0.86-th*0.4, 14+rnd()*16, th*0.6, 0, 0, Math.PI*2); x.fill(); }
    x.fillStyle=eve ? '#101214' : '#7f8a78'; x.fillRect(0, H*0.86, W, H*0.14);
  });

  /* ---------------- geometry, batched: one mesh per material and wall, not one per piece ---------------- */
  // a batch collects boxes and quads in world (scene) coordinates and makes one mesh of them
  function Batch(){ this.parts=[]; }
  Batch.prototype.box=function(w, h, d, x, y, z){ if(w<=0.002 || h<=0.002 || d<=0.002) return; const g=new THREE.BoxGeometry(w, h, d).toNonIndexed(); g.translate(x, y, z); this.parts.push(g); };
  // a quad from four corners (counter-clockwise seen from where it faces), its v running from the first edge (0) to the far one (1)
  Batch.prototype.quad=function(a, b, c, d){
    const g=new THREE.BufferGeometry(), P=[a,b,c, a,c,d].flatMap(p=>[p.x,p.y,p.z]);
    g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute([0,0, 1,0, 1,1, 0,0, 1,1, 0,1], 2)); g.computeVertexNormals(); this.parts.push(g); };
  Batch.prototype.geo=function(g, m4){ const n=g.index ? g.toNonIndexed() : g.clone(); if(m4) n.applyMatrix4(m4); if(!n.attributes.normal) n.computeVertexNormals(); this.parts.push(n); g.dispose(); };
  Batch.prototype.mesh=function(mat){
    if(!this.parts.length) return null;
    let n=0; this.parts.forEach(g=>n+=g.attributes.position.count);
    const pos=new Float32Array(n*3), nrm=new Float32Array(n*3), uv=new Float32Array(n*2); let o=0;
    this.parts.forEach(g=>{ pos.set(g.attributes.position.array, o*3); nrm.set(g.attributes.normal.array, o*3); if(g.attributes.uv) uv.set(g.attributes.uv.array, o*2); o+=g.attributes.position.count; g.dispose(); });
    const G=new THREE.BufferGeometry(); G.setAttribute('position', new THREE.BufferAttribute(pos, 3)); G.setAttribute('normal', new THREE.BufferAttribute(nrm, 3)); G.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    G.computeBoundingBox(); const c=G.boundingBox.getCenter(new THREE.Vector3()); G.translate(-c.x, -c.y, -c.z);
    const m=new THREE.Mesh(G, mat); m.position.copy(c); m.userData.real=true; return m;   // not a view3d temp: the walk's grid would read a face's pieces as one solid across its doors
  };

  // a curtain panel hanging in soft folds: w wide, h tall, its folds a fold to 0.35 ft, hung from its top (y = 0), facing +z
  // (PD, 21 Nov 2026: "Fix the curtains ... increase the realism ... so that it feels like somebody's actual home": they read
  // as flat strips) folds of uneven width, deeper towards the hem than at the gathered heading, the hem swinging out a little
  // a shaped plane as plain geometry: a PlaneGeometry is saved by its size alone (v4 for visitors packs the scene with
  // toJSON), so its folds or drape came back flat
  function plainGeo(g){ const b=new THREE.BufferGeometry(); ['position', 'normal', 'uv'].forEach(k=>{ if(g.attributes[k]) b.setAttribute(k, g.attributes[k]); }); if(g.index) b.setIndex(g.index); return b; }
  window.SC_PLAIN_GEO = plainGeo;
  function cloth(w, h, depth){
    const folds=Math.max(3, Math.round(w/0.3)), nx=folds*10, ny=16, g=new THREE.PlaneGeometry(w, h, nx, ny); g.translate(0, -h/2, 0);
    const P=g.attributes.position, jit=k=>0.75+0.5*Math.abs(Math.sin(k*12.9898+w*78.233)%1);
    for(let i=0;i<P.count;i++){ const x=P.getX(i), y=P.getY(i), t=(x+w/2)/w, d=-y/h, k=Math.floor(t*folds), ph=t*folds*Math.PI*2;
      const amp=depth*1.6*jit(k)*(0.7+0.6*d), sway=0.03*d*d*Math.sin(t*3.1+w);
      P.setZ(i, Math.sin(ph)*amp + depth*1.6 + sway); P.setX(i, x*(1+0.06*d)); }
    g.computeVertexNormals(); return plainGeo(g);
  }

  /* ---------------- finishes at their true size ---------------- */
  // each face of a textured part mapped from its position in the scene (it never moves after the scene is built):
  // a vertical face takes the texture with its rows up the face (a shutter's grain runs up it), a top or bottom flat
  function trueScale(root, tile){
    root.updateMatrixWorld(true);
    const p=new THREE.Vector3(), n=new THREE.Vector3(), nm=new THREE.Matrix3();
    root.traverse(o=>{
      if(!o.isMesh || !o.geometry || !o.geometry.attributes.position || o.userData.keepUV) return;
      const mats=Array.isArray(o.material) ? o.material : [o.material];
      if(!mats.some(m=>m && m.map && !m.normalMap && !m.transparent)) return;              // a fabric or wood surface from SKU Creator keeps its own
      const g0=o.geometry; if(g0.attributes.uv && g0.type!=='BoxGeometry' && !o.userData.real) return;   // a model with its own mapping (Poly Haven)
      const g=g0.clone(); if(!g.attributes.normal) g.computeVertexNormals();
      const P=g.attributes.position, N=g.attributes.normal, uv=new Float32Array(P.count*2);
      nm.getNormalMatrix(o.matrixWorld);
      for(let i=0;i<P.count;i++){
        p.fromBufferAttribute(P, i).applyMatrix4(o.matrixWorld); n.fromBufferAttribute(N, i).applyMatrix3(nm);
        const ax=Math.abs(n.x), ay=Math.abs(n.y), az=Math.abs(n.z);
        const u=ay>=ax && ay>=az ? p.x : p.y, v=ay>=ax && ay>=az ? p.z : ax>=az ? p.z : p.x;
        uv[2*i]=u/tile; uv[2*i+1]=v/tile;
      }
      g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); o.geometry=g; own(g);
    });
  }

  /* ---------------- what is made for a scene, to let go of when it goes ---------------- */
  let made=[];
  const own=x=>{ made.push(x); return x; };
  const mat=(o, base)=>{ const m=own(new THREE.MeshStandardMaterial(o)); if(base!=null) m.envMapIntensity=base; return m; };
  const veil=(opacity, map)=>own(new THREE.MeshBasicMaterial({ color:0x000000, map:map||fadeTex(), transparent:true, opacity, depthWrite:false, toneMapped:false, side:THREE.DoubleSide,
    polygonOffset:true, polygonOffsetFactor:-2, polygonOffsetUnits:-2 }));
  const _dispose=window.disposeScene;
  if(typeof _dispose==='function') window.disposeScene=function(){ made.forEach(x=>{ try{ x.dispose(); }catch(e){} }); made=[]; return _dispose.apply(this, arguments); };

  /* ---------------- the plan, as the scene has it ---------------- */
  function plan(){
    const C=_layoutCenter(), HT=WALL_T/2;
    const rooms=layer.find('.room').map(r=>({ node:r, x:r.x()/FT, y:r.y()/FT, w:r.width()/FT, h:r.height()/FT, rtype:r.getAttr('rtype')||'', label:r.getAttr('roomLabel')||'' }));
    rooms.forEach(R=>{ R.ops=(R.node.openings||[]).filter(o=>o.getLayer && o.getLayer()).map(o=>({ node:o, R, side:o.getAttr('side'), c:(o.getAttr('off')||0)/FT, w:(o.getAttr('wpx')||0)/FT,
      type:o.getAttr('openType'), dh:+o.getAttr('dh')||7, sill:o.getAttr('sill')!=null ? +o.getAttr('sill') : 3, head:+o.getAttr('head')||7, slide:!!o.getAttr('slide'),
      open:!!o.getAttr('open'), passage:!!o.getAttr('passage'), leaf:o.getAttr('leaf'), hinge:o.getAttr('hinge')||'start', twin:o.twin && o.twin.getLayer && o.twin.getLayer() ? o.twin : null })); });
    const roomAt=(x, y, not)=>rooms.find(q=>q!==not && x>q.x+0.05 && x<q.x+q.w-0.05 && y>q.y+0.05 && y<q.y+q.h-0.05);
    // a point on a side, ft along it from its start corner, s ft into the room (negative: out of it)
    const at=(R, side, along, s)=>{ const [ax, ay]=AX[side], [nx, ny]=IN[side];
      const x0=side==='R' ? R.x+R.w : R.x, y0=side==='B' ? R.y+R.h : R.y;
      return { x:x0+ax*along+nx*s-C.ctrX, z:y0+ay*along+ny*s-C.ctrZ }; };
    return { C, HT, rooms, roomAt, at };
  }
  // one standard floor in every home (PD, 14 Nov 2026: "We should just pick one standard light marble or tile flooring, and
  // that's what should be used throughout all the homes we do"; the flooring is the builder's, never part of a design): the
  // light marble-look vitrified tile in every dry room, bedrooms and study too (they were wood), and the small matt
  // anti-skid tiles where a floor gets wet (toilets, utility, balconies). js/look3d.js finishes them; the rule is in
  // docs/25_baseline_rules.md
  const floorKind=R=>{ const t=`${R.rtype} ${R.label}`.toLowerCase();
    if(/toilet|bath|powder|wash|wc\b/.test(t)) return 'wet';
    if(/balcony|utility|terrace|sit ?out|deck/.test(t)) return 'out';
    return 'tile'; };

  /* ---------------- build ---------------- */
  function build(scene){
    const P=plan(), { HT, rooms, at }=P, H=WALL_H; if(!rooms.length) return;
    // the wall mass as js/view3d.js builds it (each room's edge widened by half a wall, less every room's inside, an open
    // way cut only as wide as its clear way), for the cornice and skirting to find a wall's real end: where a wall ends at an
    // open way it stands half a wall past its room's edge, an outside corner the cornice turns (PD, 14 Dec 2026: "There is
    // no continuity in the top thing, and there's simply a cutout gap", the Dining to Living corner by the passage)
    const inR=(r, x, y, e)=>x>r.x-e && x<r.x+r.w+e && y>r.y-e && y<r.y+r.h+e, home=rooms.filter(r=>r.rtype!=='balcony');
    const clearWays=[]; rooms.forEach(r=>r.ops.forEach(o=>{ if(!o.open) return;
      const hz=o.side==='T'||o.side==='B', L=hz ? r.w : r.h, start=hz ? r.x : r.y, line=o.side==='T' ? r.y : o.side==='B' ? r.y+r.h : o.side==='L' ? r.x : r.x+r.w;
      let a=Math.max(o.c-o.w/2, HT), b=Math.min(o.c+o.w/2, L-HT);
      rooms.forEach(q=>{ if(q===r) return; const os=OPP[o.side], ql=os==='T' ? q.y : os==='B' ? q.y+q.h : os==='L' ? q.x : q.x+q.w; if(Math.abs(ql-line)>0.05) return;
        const qa=(hz ? q.x : q.y)-start+HT, qb=(hz ? q.x+q.w : q.y+q.h)-start-HT; if(qb<=a || qa>=b) return; a=Math.max(a, qa); b=Math.min(b, qb); });
      if(b-a>0.05) clearWays.push(hz ? { x0:start+a, x1:start+b, y0:line-HT, y1:line+HT } : { x0:line-HT, x1:line+HT, y0:start+a, y1:start+b }); }));
    const wallAt=(x, y)=>home.some(r=>inR(r, x, y, HT)) && !rooms.some(r=>inR(r, x, y, -HT)) && !clearWays.some(k=>x>k.x0 && x<k.x1 && y>k.y0 && y<k.y1);
    const walls=scene.userData.walls || (scene.userData.walls=[]), leaves=scene.userData.realLeaves=[];
    const tileF=mat({ map:tileTex(), roughness:0.34, metalness:0 }, 0.4), wetF=mat({ map:smallTileTex('wet', [176,170,160]), roughness:0.7 }, 0.45), outF=mat({ map:smallTileTex('out', [168,150,128]), roughness:0.8 }, 0.4);
    const skirtTile=mat({ color:0xc4b394, roughness:0.34 }, 0.4), skirtWood=mat({ color:0x6e5039, roughness:0.55 }, 0.5);
    const frameM=mat({ map:woodTex('frame', '#5c3f2b'), roughness:0.5 }, 0.5), leafM=mat({ map:woodTex('leaf', '#9b7656'), roughness:0.45 }, 0.55), mainM=mat({ map:woodTex('teak', '#5e3a20'), roughness:0.38 }, 0.6);
    const steel=mat({ color:0xc9ccd0, roughness:0.22, metalness:0.92 }, 1), alu=mat({ color:0x4b4e53, roughness:0.42, metalness:0.65 }, 0.8), sillM=mat({ color:0x3b3633, roughness:0.2, metalness:0.05 }, 0.9);
    const sheer=mat({ color:0xdcd2c2, roughness:0.95, transparent:true, opacity:0.62, side:THREE.DoubleSide, depthWrite:false }, 0.4);
    const drape=mat({ color:0x8c8172, roughness:0.97, side:THREE.DoubleSide }, 0.35), rod=mat({ color:0x6b6b6b, roughness:0.35, metalness:0.8 }, 0.8);
    const plate=mat({ color:0xe9e6e0, roughness:0.4 }, 0.6), rocker=mat({ color:0xcfccc6, roughness:0.45 }, 0.6);
    const curtained=R=>/living|bed|dress|study|dining|hall|drawing|guest|kid|master/i.test(`${R.rtype} ${R.label}`) && !/kitchen|toilet|bath|utility|balcony|wash|store|pooja|service|passage|foyer|vestibule/i.test(`${R.rtype} ${R.label}`);
    const solids=[]; { const b=new THREE.Box3(); scene.children.forEach(g=>{ if(g.isGroup && g.userData.node){ b.setFromObject(g); if(!b.isEmpty()) solids.push(b.clone()); } }); }
    const blocked=box=>solids.some(b=>b.intersectsBox(box));
    const aoFloor=veil(0.42), aoWall=veil(0.3), aoCorner=veil(0.26), aoCeil=veil(0.3), blob=veil(0.5, blobTex());

    // per wall face: the pieces that go when the dollhouse cuts that wall away
    const faces=new Map();
    const face=(R, side)=>{ const k=R.node._id+side; if(!faces.has(k)) faces.set(k, { R, side, by:new Map() }); return faces.get(k); };
    const onFace=(R, side, m)=>{ const f=face(R, side); if(!f.by.has(m)) f.by.set(m, new Batch()); return f.by.get(m); };
    const free=new Map(), loose=(m, R)=>{ const k=(R ? R.node._id : '')+':'+m.uuid; if(!free.has(k)) free.set(k, { m, B:new Batch() }); return free.get(k).B; };   // floors, leaves, shadows
    const walk=new Map(), up=m=>{ if(!walk.has(m)) walk.set(m, new Batch()); return walk.get(m); };       // the ceiling: walking through only

    // a box on a side: along a..b, s0..s1 into the room (negative: into the wall), y0..y1 high
    const sbox=(B, R, side, a, b, s0, s1, y0, y1)=>{ const p=at(R, side, (a+b)/2, (s0+s1)/2), hz=side==='T'||side==='B';
      B.box(hz ? b-a : s1-s0, y1-y0, hz ? s1-s0 : b-a, p.x, (y0+y1)/2, p.z); };
    const V=(p, y)=>new THREE.Vector3(p.x, y, p.z);

    rooms.forEach(R=>{
      // ---- the floor: tiles, wood or wet-floor tiles (the slab view3d made, refinished) ----
      const kind=floorKind(R);
      scene.traverse(o=>{ if(o.isMesh && o.userData.room===R.node && o.geometry && o.geometry.parameters && o.geometry.parameters.height===0.1){
        if(kind==='wood'){ if(o.material.map) o.material.map.anisotropy=TEX.tile ? TEX.tile.anisotropy : 4; return; }
        const m=own((kind==='tile' ? tileF : kind==='wet' ? wetF : outF).clone()), t=own(m.map.clone()); t.needsUpdate=true;
        const rep=kind==='tile' ? 1600*MM : 1200*MM; t.repeat.set(R.w/rep, R.h/rep); m.map=t; o.material=m; } });
      if(R.rtype==='balcony') return;
      // the wall that meets a side at a corner: not there where a door or an open way runs into the corner, and then this
      // side's skirting and cornice run into it, with no corner shadow (js/view3d.js runs the wall in the same way; PD,
      // 4 Nov 2026: a notch in the skirting and a dark stripe down an open corner read as a gap between the rooms)
      const openAt=(s, end)=>{ const Ls=(s==='T'||s==='B') ? R.w : R.h, a=end ? Ls-HT-0.02 : 0, b=end ? Ls : HT+0.02;
        return R.ops.some(o=>o.side===s && o.type==='door' && o.c-o.w/2<b && o.c+o.w/2>a); };
      const PERP={ T:[['L', false], ['R', false]], B:[['L', true], ['R', true]], L:[['T', false], ['B', false]], R:[['T', true], ['B', true]] };
      ['T','B','L','R'].forEach(side=>{
        const hz=side==='T'||side==='B', L=hz ? R.w : R.h, meets=PERP[side].map(([s, e])=>!openAt(s, e)), inset=HT+(hz ? 0 : 0.045);
        const a0=meets[0] ? inset : 0, b0=L-(meets[1] ? inset : 0);
        const ops=R.ops.filter(o=>o.side===side);
        // where the wall stands at the floor: not across a door, a sliding door, an opening or a window down to the floor
        const cuts=ops.filter(o=>o.type==='door' || o.sill<0.3).map(o=>[o.c-o.w/2, o.c+o.w/2]).sort((p,q)=>p[0]-q[0]);
        const runs=[]; let cur=a0; cuts.forEach(([p,q])=>{ if(p>cur) runs.push([cur, Math.min(p, b0)]); cur=Math.max(cur, q); }); if(cur<b0) runs.push([cur, b0]);
        const solid=runs.filter(([p,q])=>q-p>0.05);
        // a run that ends at an open way, or at a side's end where the side across is open, where the wall stands on half a
        // wall past the room's edge and then turns: an outside corner. The cornice and the skirting run to it and round it,
        // each past the corner by as far as it stands off the wall, so the two walls' pieces meet (where the wall runs on
        // straight, the next room's run meets this one and nothing is added)
        const openEnds=ops.filter(o=>o.open).flatMap(o=>[o.c-o.w/2, o.c+o.w/2]), near=(u, v)=>Math.abs(u-v)<0.03;
        const wallP=(t, s)=>{ const q=at(R, side, t, s); return wallAt(q.x+P.C.ctrX, q.z+P.C.ctrZ); };
        const turns=(e, dir)=>((near(e, 0) && !meets[0]) || (near(e, L) && !meets[1]) || openEnds.some(v=>near(v, e))) && wallP(e+dir*HT/2, HT/2) && !wallP(e+dir*(HT+0.06), HT/2);
        const wrap=(p, q, off)=>[turns(p, -1) ? p-HT-off : p, turns(q, 1) ? q+HT+off : q];
        // a wall that ends at an open way (it stops there, the open way beyond): its end face is the corner. The cornice and
        // the skirting turn across it, and the face is one finish, this room's wall's, not half each room's (PD, 14 Dec 2026:
        // the Dining wall ending at the open way into the kitchen, its cornice stopping short of a bare strip)
        const ends=(e, dir)=>openEnds.some(v=>near(v, e)) && wallP(e-dir*0.08, 0) && !wallP(e+dir*0.06, 0);
        const ret=(B, e, dir, off, y0, y1)=>sbox(B, R, side, Math.min(e, e+dir*off), Math.max(e, e+dir*off), -HT-off, HT+off, y0, y1);
        const reveal=(e, dir)=>{ const q=at(R, side, e-dir*0.1, HT/2), pt=new THREE.Vector3(q.x, H/2, q.z);
          const src=(scene.userData.faces||[]).find(o=>o.userData.room===R.node && new THREE.Box3().setFromObject(o).expandByScalar(0.01).containsPoint(pt)); if(!src) return;
          const c=at(R, side, e+dir*0.003, 0); if(scene.userData.faces.some(o=>o.userData.reveal && Math.abs(o.position.x-c.x)<0.05 && Math.abs(o.position.z-c.z)<0.05)) return;   // the room beyond made it: one finish, never two in one place
          const m=new THREE.Mesh(own(new THREE.BoxGeometry(hz ? 0.006 : 2*HT+0.004, H, hz ? 2*HT+0.004 : 0.006)), src.material);
          m.position.set(c.x, H/2, c.z); m.receiveShadow=true; Object.assign(m.userData, { room:R.node, paint:src.userData.paint, reveal:true, temp:true }); scene.add(m); scene.userData.faces.push(m); };
        const sk=kind==='wood' ? skirtWood : skirtTile;
        solid.forEach(([p,q])=>{
          [[p, -1], [q, 1]].forEach(([e, dir])=>{ if(!ends(e, dir)) return; reveal(e, dir); ret(onFace(R, side, sk), e, dir, 0.04, 0.002, 0.33); });
          const [sp, sq]=wrap(p, q, 0.04);
          sbox(onFace(R, side, sk), R, side, sp, sq, HT+0.003, HT+0.04, 0.002, 0.33);                           // the skirting
          const f0=at(R, side, p, HT+0.04), f1=at(R, side, q, HT+0.04), g0=at(R, side, p, HT+0.95), g1=at(R, side, q, HT+0.95);
          loose(aoFloor).quad(V(f0, 0.004), V(f1, 0.004), V(g1, 0.004), V(g0, 0.004));                         // the floor darkens toward the wall
          const w0=at(R, side, p, HT+0.045), w1=at(R, side, q, HT+0.045);
          onFace(R, side, aoWall).quad(V(w0, 0), V(w1, 0), V(w1, 0.75), V(w0, 0.75));                           // and the wall toward the floor
        });
        // at the ceiling the wall runs on over doors, sliding doors and windows (their lintels): the cornice and the ceiling's
        // shade stop only where no wall reaches the ceiling, an open edge or a full-height opening (PD, 13 Dec 2026: the
        // cornice broke over every door and window, and the wall above a sliding door showed as a lighter band)
        const topCuts=ops.filter(o=>(o.open && !o.passage) || (o.type==='door' ? (o.dh||7)>=H-0.3 : (o.head||0)>=H-0.3)).map(o=>[o.c-o.w/2, o.c+o.w/2]).sort((p,q)=>p[0]-q[0]);
        const tops=[]; let tc=a0; topCuts.forEach(([p,q])=>{ if(p>tc) tops.push([tc, Math.min(p, b0)]); tc=Math.max(tc, q); }); if(tc<b0) tops.push([tc, b0]);
        tops.filter(([p,q])=>q-p>0.05).forEach(([p,q])=>{
          const w0=at(R, side, p, HT+0.045), w1=at(R, side, q, HT+0.045);
          up(aoCeil).quad(V(w0, H), V(w1, H), V(w1, H-0.75), V(w0, H-0.75));                                   // the wall darkens toward the ceiling
          up(aoCeil).quad(V(at(R, side, p, HT), H-0.005), V(at(R, side, q, HT), H-0.005), V(at(R, side, q, HT+0.9), H-0.005), V(at(R, side, p, HT+0.9), H-0.005));
          // the cornice: two steps where the wall meets the ceiling
          const [c1p, c1q]=wrap(p, q, 0.12), [c2p, c2q]=wrap(p, q, 0.22);
          sbox(up(cornice()), R, side, c1p, c1q, HT+0.003, HT+0.12, H-0.26, H-0.004);
          sbox(up(cornice()), R, side, c2p, c2q, HT+0.003, HT+0.22, H-0.08, H-0.004);
          [[p, -1], [q, 1]].forEach(([e, dir])=>{ if(!ends(e, dir)) return; ret(up(cornice()), e, dir, 0.12, H-0.26, H-0.004); ret(up(cornice()), e, dir, 0.22, H-0.08, H-0.004); });
        });
        // a corner of the room in soft shadow, on this wall, where the wall it meets stands
        [[a0, 1, meets[0]], [b0, -1, meets[1]]].forEach(([e, dir, wall])=>{ if(!wall || !solid.some(([p,q])=>Math.abs(p-e)<0.1 || Math.abs(q-e)<0.1)) return;
          const c0=at(R, side, e, HT+0.046), c1=at(R, side, e+dir*0.7, HT+0.046);
          onFace(R, side, aoCorner).quad(V(c0, 0), V(c0, H), V(c1, H), V(c1, 0)); });                         // dark along the corner
        // ---- doors and windows on this side, each drawn once (a pair's leaf half, or a door with no twin) ----
        ops.forEach(o=>{
          if(o.open && !o.passage) return;                                                // an open edge: no wall, nothing to frame
          // a door onto a balcony is drawn from the home's side: the balcony draws none (above), and the leaf half a slider
          // was given there left the living room's sliding doors with no frame or glass (21 Oct 2026)
          const ontoBalcony=!!(o.twin && (rooms.find(q=>q.node===o.twin.room)||{}).rtype==='balcony');
          if(o.twin && !ontoBalcony && (o.type!=='door' ? o.twin._id<o.node._id : (o.leaf===false || (o.leaf==null && o.twin._id<o.node._id)))) return;
          const other=o.twin ? rooms.find(q=>q.node===o.twin.room) : null, back=other || R, bside=other ? OPP[side] : side;   // the wall's far face: the twin's room, or outside
          const a=o.c-o.w/2, b=o.c+o.w/2;
          if(o.type==='door' && !o.slide && !o.passage) door(o, R, side, a, b, back, bside);
          else if(o.type==='door' && o.slide) slider(o, R, side, a, b, 0, o.dh, back, bside);
          else if(o.type!=='door') slider(o, R, side, a, b, o.sill, o.head, back, bside, true);
          // curtains, on the room's side of a window or a sliding door in a living room or a bedroom (and the twin's, when it is one)
          // (a window that already has a priced curtain or blind from the catalogue gets none of these: js/hl_catalogue.js HL_CURTAIN_AT)
          if(o.type!=='door' || o.slide) [[R, side, 1], [back, bside, -1]].forEach(([Q, qs, k])=>{ if(Q===R && k<0) return; if(!curtained(Q)) return;
            if(window.HL_CURTAIN_AT && HL_CURTAIN_AT(Q.node, o.node)) return; curtains(R, side, a, b, o.type==='door' ? o.dh : o.head, k, Q, qs); });
        });
      });
      // ---- the ceiling's downlights, walking through (a false ceiling has its own: js/hl_complete.js) ----
      if(window.HL_FC_ROOM && HL_FC_ROOM(R.node)) return;
      const nx=Math.max(1, Math.round((R.w-2)/5)), nz=Math.max(1, Math.round((R.h-2)/5));
      for(let i=0;i<nx;i++) for(let j=0;j<nz;j++){ const x=R.x+R.w*(i+0.5)/nx-P.C.ctrX, z=R.y+R.h*(j+0.5)/nz-P.C.ctrZ;
        const disc=new THREE.Mesh(downlight().geometry, downlight().material); disc.position.set(x, H-0.006, z); disc.rotation.x=Math.PI/2; disc.layers.set(LAYER); scene.add(disc);
        const ring=new THREE.Mesh(bezel().geometry, bezel().material); ring.position.set(x, H-0.004, z); ring.rotation.x=Math.PI/2; ring.layers.set(LAYER); scene.add(ring); }
    });

    // a door: its frame in the wall, the architrave on both faces, the leaf open into the room, its handles
    function door(o, R, side, a, b, back, bside){
      const jw=0.13, dh=Math.min(o.dh, H), aw=0.25, ap=0.05, main=isMain(o, R);
      const F=frameM, s0=-HT-0.01, s1=HT+0.01;
      sbox(onFace(R, side, F), R, side, a, a+jw, s0, s1, 0, dh); sbox(onFace(R, side, F), R, side, b-jw, b, s0, s1, 0, dh);   // the jambs
      if(dh<H) sbox(onFace(R, side, F), R, side, a, b, s0, s1, dh-jw, dh);                                                  // the head
      [[R, side, 1], [back, bside, -1]].forEach(([Q, qs, k])=>{                                                             // the architrave, each face
        const f=k>0 ? [HT, HT+ap] : [-HT-ap, -HT], B=k>0 ? onFace(R, side, F) : onFace(Q, qs, F);
        sbox(B, R, side, a-aw+0.02, a+0.02, f[0], f[1], 0, Math.min(H, dh+aw-0.02)); sbox(B, R, side, b-0.02, b+aw-0.02, f[0], f[1], 0, Math.min(H, dh+aw-0.02));
        if(dh+aw<H) sbox(B, R, side, a-aw+0.02, b+aw-0.02, f[0], f[1], dh-0.02, dh+aw-0.02); });
      // the leaf, open at right angles into its room from its hinge jamb
      const lt=main ? 0.15 : 0.115, lw=b-a-2*jw-0.02, lh=dh-jw-0.04, hs=o.hinge==='end' ? 1 : -1, hx=hs>0 ? b-jw-lt/2-0.01 : a+jw+lt/2+0.01;
      const L=new Batch(), K=new Batch(); sbox(L, R, side, hx-lt/2, hx+lt/2, HT, HT+lw, 0.03, 0.03+lh);
      if(main) [0.25, 0.5, 0.75].forEach(f=>{ sbox(L, R, side, hx-lt/2-0.012, hx+lt/2+0.012, HT+0.25, HT+lw-0.25, lh*f-0.01, lh*f+0.01); });   // the main door's grooves
      const hy=3.3, far=HT+lw-0.28;
      [-1, 1].forEach(k=>{ const x=hx+k*(lt/2+0.05); sbox(K, R, side, x-0.02, x+0.02, far-0.03, far+0.03, hy-0.12, hy+0.12);   // the rose
        sbox(K, R, side, x-0.03, x+0.03, far-0.36, far, hy-0.025, hy+0.025); });                                          // the lever, toward the hinge
      // one leaf, one thing: the walk steps round it, and hides it when you stand right at it
      const G=new THREE.Group(), lm=L.mesh(main ? mainM : leafM), km=K.mesh(steel);
      [lm, km].forEach(m=>{ if(!m) return; own(m.geometry); m.castShadow=m.receiveShadow=true; G.add(m); });
      G.userData.real=G.userData.leaf=true; scene.add(G); trueScale(G, 2.5); leaves.push({ G, box:new THREE.Box3().setFromObject(G) });
      switchPlate(o, R, side, a, b);
    }
    // a sliding door or a window: the aluminium frame round the glass, its sashes, and a sill inside
    function slider(o, R, side, a, b, y0, y1, back, bside, sill){
      const fw=0.16, fd=0.22, n=(b-a)>9 ? 4 : (b-a)>5 ? 3 : 2, s0=-fd/2, s1=fd/2, A=onFace(R, side, alu);
      sbox(A, R, side, a, a+fw, s0, s1, y0, y1); sbox(A, R, side, b-fw, b, s0, s1, y0, y1);
      sbox(A, R, side, a, b, s0, s1, y0, y0+fw); sbox(A, R, side, a, b, s0, s1, y1-fw, y1);
      for(let i=1;i<n;i++){ const x=a+(b-a)*i/n; sbox(A, R, side, x-0.06, x+0.06, s0-0.02, s1+0.02, y0, y1); }               // where the sashes meet
      if(sill && y0>0.3){ sbox(onFace(R, side, sillM), R, side, a-0.15, b+0.15, 0, HT+0.13, y0-0.07, y0+0.01);                // the sill, inside
        if(back!==R) sbox(onFace(back, bside, sillM), R, side, a-0.15, b+0.15, -HT-0.13, 0, y0-0.07, y0+0.01); }
    }
    // curtains: a rod over the opening and a sheer and a drape parked at each side, floor length; a side where a unit
    // or a piece stands is left bare (k: which face of the wall, Q/qs: that face's room and side)
    function curtains(R, side, a, b, top, k, Q, qs){
      const yR=Math.min(H-0.35, top+0.45), ext=0.55, f=k>0 ? HT : -HT, hz=side==='T'||side==='B';
      const by=new Map(), part=m=>{ if(!by.has(m)) by.set(m, new Batch()); return by.get(m); };   // one curtain, its own meshes: hidden when you stand at it
      sbox(part(rod), R, side, a-ext, b+ext, k>0 ? f+0.2 : f-0.24, k>0 ? f+0.24 : f-0.2, yR-0.035, yR+0.035);
      const pw=Math.min(2.2, Math.max(1.1, (b-a)*0.22)), h=yR-0.08;
      [[a-ext+0.05, 1], [b+ext-0.05, -1]].forEach(([edge, dir])=>{
        const x0=dir>0 ? edge : edge-pw, x1=x0+pw, mid=(x0+x1)/2;
        const c0=at(R, side, x0, k*(HT+0.05)), c1=at(R, side, x1, k*(HT+0.42)), box=new THREE.Box3(new THREE.Vector3(Math.min(c0.x, c1.x), 0.2, Math.min(c0.z, c1.z)), new THREE.Vector3(Math.max(c0.x, c1.x), h, Math.max(c0.z, c1.z)));
        if(blocked(box)) return;
        [[sheer, HT+0.17, pw*0.95, 0.05], [drape, HT+0.3, pw*0.75, 0.08]].forEach(([m, s0, w, dep])=>{
          const cx=dir>0 ? x0+w/2 : x1-w/2, p=at(R, side, cx, k*s0), M=new THREE.Matrix4();
          const facing=hz ? (side==='T' ? (k>0 ? 0 : Math.PI) : (k>0 ? Math.PI : 0)) : (side==='L' ? (k>0 ? Math.PI/2 : -Math.PI/2) : (k>0 ? -Math.PI/2 : Math.PI/2));
          M.makeRotationY(facing).setPosition(p.x, yR-0.06, p.z);
          part(m).geo(cloth(w, h, dep), M); });
      });
      by.forEach((B, m)=>{ const mesh=B.mesh(m); if(!mesh) return; own(mesh.geometry); mesh.castShadow=!m.transparent; mesh.receiveShadow=true;
        mesh.userData.room=Q.node; mesh.userData.nrm=NRM[qs]; scene.add(mesh); walls.push(mesh); leaves.push({ G:mesh, box:new THREE.Box3().setFromObject(mesh) }); });
    }
    // a switch plate inside the door's room, on the side away from its hinge, at 4 ft
    function switchPlate(o, R, side, a, b){
      const hs=o.hinge==='end' ? 1 : -1, x=hs>0 ? a-0.6 : b+0.6; if(x<HT+0.4 || x>(side==='T'||side==='B' ? R.w : R.h)-HT-0.4) return;
      sbox(onFace(R, side, plate), R, side, x-0.25, x+0.25, HT+0.003, HT+0.035, 3.85, 4.2);
      [-0.13, 0, 0.13].forEach(d=>sbox(onFace(R, side, rocker), R, side, x+d-0.045, x+d+0.045, HT+0.035, HT+0.05, 3.95, 4.1));
    }
    // the main door: a door to outside from the foyer, else the living, else any other room (as js/walk3d.js starts the walk)
    function isMain(o, R){ if(o.twin) return false;
      if(!build._main){ const rank=r=>(r.rtype==='vestibule' || /foyer|entr|lobby/i.test(r.label)) ? 0 : (r.rtype==='living' || /living|drawing|hall/i.test(r.label)) ? 1 : r.rtype==='passage' ? 2 : 3;
        const outs=[]; rooms.forEach(Q=>Q.ops.filter(x=>x.type==='door' && !x.slide && !x.open && !x.twin).forEach(x=>{ const p=at(Q, x.side, x.c, -1.2);
          if(!P.roomAt(p.x+P.C.ctrX, p.z+P.C.ctrZ, Q)) outs.push({ x, k:rank(Q) }); }));
        build._main=(outs.sort((p,q)=>p.k-q.k || q.x.w-p.x.w)[0]||{}).x || null; }
      return build._main===o; }

    // ---- glass as thin as glass (view3d makes each pane the wall's whole thickness, which hid the frame inside it) ----
    scene.children.forEach(o=>{ const g=o.geometry, p=g && g.parameters; if(!o.isMesh || !o.userData.temp || !o.material || !o.material.transparent || !p) return;
      if(Math.abs(p.depth-WALL_T)<1e-6) o.scale.z=0.05/WALL_T; else if(Math.abs(p.width-WALL_T)<1e-6) o.scale.x=0.05/WALL_T;
      o.castShadow=false; });                                                                  // and the sun comes through it

    // ---- under every unit and piece standing on the floor a soft shadow round its base, and on the wall behind
    //      whatever stands or hangs against it (a wall unit, a wardrobe, a bed's headboard, a sofa) a soft halo ----
    const bx=new THREE.Box3(), BACK={ 0:'T', 180:'B', 270:'L', 90:'R' }, halo=veil(0.16, blobTex());
    scene.children.forEach(g=>{ if(!g.isGroup || !g.userData.node) return; bx.setFromObject(g); if(bx.isEmpty() || bx.max.y-bx.min.y<0.3) return;
      if(bx.min.y<=0.3 && bx.max.y-bx.min.y>=0.6){ const m=0.35, y=0.006, x0=bx.min.x-m, x1=bx.max.x+m, z0=bx.min.z-m, z1=bx.max.z+m;
        loose(blob).quad(new THREE.Vector3(x0, y, z1), new THREE.Vector3(x1, y, z1), new THREE.Vector3(x1, y, z0), new THREE.Vector3(x0, y, z0)); }
      const node=g.userData.node, rot=((Math.round(node.rotation ? node.rotation() : 0)%360)+360)%360, side=BACK[rot];
      const cx=(bx.min.x+bx.max.x)/2+P.C.ctrX, cz=(bx.min.z+bx.max.z)/2+P.C.ctrZ, R=rooms.find(q=>cx>=q.x-0.1 && cx<=q.x+q.w+0.1 && cz>=q.y-0.1 && cz<=q.y+q.h+0.1);
      if(!side || !R || R.rtype==='balcony') return;
      const wf=side==='T' ? R.y+HT-P.C.ctrZ : side==='B' ? R.y+R.h-HT-P.C.ctrZ : side==='L' ? R.x+HT-P.C.ctrX : R.x+R.w-HT-P.C.ctrX;
      const gap=side==='T' ? bx.min.z-wf : side==='B' ? wf-bx.max.z : side==='L' ? bx.min.x-wf : wf-bx.max.x;
      if(gap>0.4 || gap<-0.5) return;                                                          // not against that wall
      const hz=side==='T'||side==='B', m=0.4, a=(hz ? bx.min.x : bx.min.z)-m, b=(hz ? bx.max.x : bx.max.z)+m, y0=Math.max(0, bx.min.y-0.3), y1=Math.min(H, bx.max.y+0.3);
      const f=wf+(side==='T'||side==='L' ? 0.047 : -0.047), p=(u, y)=>hz ? new THREE.Vector3(u, y, f) : new THREE.Vector3(f, y, u);
      onFace(R, side, halo).quad(p(a, y0), p(b, y0), p(b, y1), p(a, y1)); });

    // ---- out of the windows, walking through: the sky, the city and trees ----
    const C=_layoutCenter(), Rr=Math.max(260, C.span*5), eve=evening();
    const sky=new THREE.Mesh(own(new THREE.SphereGeometry(Rr, 32, 16)), own(new THREE.MeshBasicMaterial({ map:skyTex(eve), side:THREE.BackSide, depthWrite:false, toneMapped:false, fog:false })));
    const city=new THREE.Mesh(own(new THREE.CylinderGeometry(Rr*0.7, Rr*0.7, Rr*0.32, 96, 1, true)), own(new THREE.MeshBasicMaterial({ map:cityTex(eve), side:THREE.BackSide, transparent:true, depthWrite:false, toneMapped:false })));
    city.material.map.repeat.set(3, 1); city.position.y=-Rr*0.06; sky.renderOrder=-2; city.renderOrder=-1;
    [sky, city].forEach(m=>{ m.layers.set(LAYER); m.userData.real=m.userData.view=true; scene.add(m); });
    scene.userData.realView={ sky, city };

    // ---- the batches, as meshes: a wall face's pieces join view3d's walls (the cut-away hides them with it) ----
    faces.forEach(({ R, side, by })=>by.forEach((B, m)=>{ const mesh=B.mesh(m); if(!mesh) return; own(mesh.geometry);
      mesh.castShadow=!m.transparent; mesh.receiveShadow=!m.transparent; mesh.userData.room=R.node; mesh.userData.nrm=NRM[side]; scene.add(mesh); walls.push(mesh); if(m.map && !m.transparent) trueScale(mesh, 2.5); }));
    free.forEach(({ m, B })=>{ const mesh=B.mesh(m); if(!mesh) return; own(mesh.geometry); mesh.castShadow=!m.transparent; mesh.receiveShadow=true; scene.add(mesh); if(m.map && !m.transparent) trueScale(mesh, 2.5); });
    walk.forEach((B, m)=>{ const mesh=B.mesh(m); if(!mesh) return; own(mesh.geometry); mesh.layers.set(LAYER); scene.add(mesh); });
    try{ dressBeds(scene); }catch(e){ console.warn('[real3d] beds', e); }
    try{ featureWall(scene); }catch(e){ console.warn('[real3d] feature wall', e); }
    try{ bedsidesIn(scene); }catch(e){ console.warn('[real3d] bedsides', e); }
    try{ dressPlants(scene); }catch(e){ console.warn('[real3d] plants', e); }
    delete build._main;
  }
  // each bed's throw in its bedroom's own colour, the colour of the wall behind it (its feature wall), else its paint: every
  // bed model comes made up in the same sheets, pillows and grey-brown throw, so one bed read as the next (PD, 14 Nov 2026:
  // "We're still sticking to the same bed ... everywhere"). Styling only: the bedding is no part of the bed or its price
  // a floor plant as a plant (PD, 22 Nov 2026: "fix the plant": the catalogue's model was a stack of green balls on a stick):
  // a tapered ceramic planter with its soil, three stems and some sixty broad leaves, each its own curve, drooping a little
  // at the tip, in greens a leaf apart, on the stems' upper two thirds; one mesh for the leaves, one for the planter. Styling
  // only, as the throw on a bed: the same piece, its place and price
  function dressPlants(scene){
    scene.children.forEach(g=>{ const n=g.userData && g.userData.node; if(!n || !n.getAttr) return; const id=String(n.getAttr('skuId')||'');
      const meta=((window.SKU_META||{})[id]||{}).hl||{}; if(!(id==='plantTall' || /plant/i.test(meta.role||'') || /^LF-PLANT/.test(meta.code||'') || /floor plant/i.test(meta.name||''))) return;
      g.updateMatrixWorld(true); const B=new THREE.Box3().setFromObject(g), P=new THREE.Group();   // built in the room's feet, then attached to the piece
      const H=B.max.y-B.min.y, c=B.getCenter(new THREE.Vector3()), R=Math.max(0.35, Math.min(B.max.x-B.min.x, B.max.z-B.min.z)/2); if(H<1) return;
      g.traverse(o=>{ if(o.isMesh) o.visible=false; });
      let seed=7; for(const ch of id+String(n._id||'')) seed=(seed*31+ch.charCodeAt(0))%2147483647; const rnd=()=>{ seed=(seed*16807)%2147483647; return seed/2147483647; };
      const potH=Math.min(1.25, H*0.24), potR=Math.min(0.62, R*0.55), y0=B.min.y;
      const pot=new THREE.Mesh(own(new THREE.CylinderGeometry(potR, potR*0.78, potH, 32, 1)), own(mat({ color:new THREE.Color('#d9d2c7').convertSRGBToLinear(), roughness:0.7 }, 0.5)));
      pot.position.set(c.x, y0+potH/2, c.z); pot.castShadow=pot.receiveShadow=true; P.add(pot);
      const soil=new THREE.Mesh(own(new THREE.CircleGeometry(potR*0.94, 24)), own(mat({ color:new THREE.Color('#3b2e24').convertSRGBToLinear(), roughness:1 }, 0.3)));
      soil.rotation.x=-Math.PI/2; soil.position.set(c.x, y0+potH-0.05, c.z); P.add(soil);
      const pos=[], col=[], stemP=[];
      const greens=['#2f5a2c', '#3b6a33', '#284a26', '#45763b', '#24421f'].map(h=>new THREE.Color(h).convertSRGBToLinear());
      const stems=[0, 1, 2].map(i=>{ const a=i*2.1+rnd(), lean=0.12+rnd()*0.18, top=H*(0.82+rnd()*0.16); return { a, lean, top }; });
      const stemAt=(s, t)=>new THREE.Vector3(c.x+Math.cos(s.a)*s.lean*t*t*R*1.6, y0+potH-0.05+(s.top-potH)*t, c.z+Math.sin(s.a)*s.lean*t*t*R*1.6);
      stems.forEach(s=>{ for(let k=0;k<12;k++){ const p0=stemAt(s, k/12), p1=stemAt(s, (k+1)/12); stemP.push(p0, p1); } });
      for(let i=0;i<64;i++){ const s=stems[i%3], t=0.3+0.7*Math.pow(rnd(), 0.7), base=stemAt(s, t), az=rnd()*6.283, up=0.25+rnd()*0.6;
        const L=(0.55+rnd()*0.45)*Math.min(1.1, H/6), W=L*(0.42+rnd()*0.12), droop=0.25+rnd()*0.35, colr=greens[Math.floor(rnd()*greens.length)].clone().multiplyScalar(0.85+rnd()*0.3);
        const dir=new THREE.Vector3(Math.cos(az)*Math.cos(up), Math.sin(up), Math.sin(az)*Math.cos(up)), side=new THREE.Vector3(-Math.sin(az), 0, Math.cos(az));
        const pt=(u, v)=>{ const w=Math.sin(Math.PI*Math.min(1, u*1.05))*W/2*v, curl=-droop*u*u*L; return base.clone().addScaledVector(dir, u*L).addScaledVector(side, w).add(new THREE.Vector3(0, curl+Math.abs(v)*0.02, 0)); };
        const N=6; for(let k=0;k<N;k++){ const u0=k/N, u1=(k+1)/N; for(const v of [-1, 1]){ const a=pt(u0, 0), b=pt(u1, 0), d=pt(u0, v), e=pt(u1, v);
          [a, d, b, b, d, e].forEach(p=>{ pos.push(p.x, p.y, p.z); col.push(colr.r, colr.g, colr.b); }); } } }
      const lg=new THREE.BufferGeometry(); lg.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); lg.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); lg.computeVertexNormals(); own(lg);
      const leaves=new THREE.Mesh(lg, own(mat({ vertexColors:true, roughness:0.85, side:THREE.DoubleSide, flatShading:false }, 0.15)));   // matt leaves: a shine washed them pale leaves.castShadow=true; P.add(leaves);
      const sg=new THREE.BufferGeometry().setFromPoints(stemP); own(sg);
      P.add(new THREE.LineSegments(sg, own(new THREE.LineBasicMaterial({ color:new THREE.Color('#5a4632').convertSRGBToLinear() }))));
      scene.add(P); g.attach(P);
    });
  }
  // soft shadowing, drawn in once (PD, 22 Nov 2026: "add the soft shadowing ... The non-rendered view looks very bland"):
  // what a renderer's ambient occlusion gives, baked as shaded planes so the viewer does no more work: a soft shadow on the
  // floor under every unit and piece, the walls darker where they meet the floor and the ceiling, a soft shadow on the wall
  // under each wall-hung unit. Three meshes in all (floor, walls, under units), no light, no shadow of their own
  let _aoRect=null, _aoFade=null;
  // soft, never a box: drawn per pixel, dark under the piece's middle, gone well inside the plane's edge on every side
  // (PD, 22 Nov 2026: "the shadow of the modules is looking boxy and weird")
  function softTex(N, f){ const c=document.createElement('canvas'); c.width=c.height=N; const x=c.getContext('2d'), im=x.createImageData(N, N);
    for(let j=0;j<N;j++) for(let i=0;i<N;i++){ const a=Math.max(0, Math.min(1, f(i/(N-1), j/(N-1)))); im.data[(j*N+i)*4+3]=Math.round(a*255); }
    x.putImageData(im, 0, 0); return new THREE.CanvasTexture(c); }
  const smooth=(e0, e1, v)=>{ const t=Math.max(0, Math.min(1, (v-e0)/(e1-e0))); return t*t*(3-2*t); };
  function aoRect(){ return _aoRect || (_aoRect=softTex(64, (u, v)=>0.55*smooth(0, 0.42, Math.min(u, 1-u))*smooth(0, 0.42, Math.min(v, 1-v)))); }
  let _aoUnder=null;
  function aoUnder(){ return _aoUnder || (_aoUnder=softTex(64, (u, v)=>0.5*smooth(0, 0.3, Math.min(u, 1-u))*Math.pow(v, 2.2))); }   // dark at the canvas foot: the uv that meets the unit underside (the canvas is flipped onto the plane)
  function aoFade(){ if(_aoFade) return _aoFade; const c=document.createElement('canvas'); c.width=4; c.height=128; const x=c.getContext('2d'), g=x.createLinearGradient(0, 128, 0, 0);
    g.addColorStop(0, 'rgba(0,0,0,0.55)'); g.addColorStop(0.35, 'rgba(0,0,0,0.18)'); g.addColorStop(1, 'rgba(0,0,0,0)'); x.fillStyle=g; x.fillRect(0, 0, 4, 128); return (_aoFade=new THREE.CanvasTexture(c)); }
  function softShadows(scene){
    const H=typeof WALL_H==='number' ? WALL_H : 9, F=[], FU=[], W=[], WU=[], U2=[], UU=[];
    const quad=(P, U, a, b, c, d, flip)=>{ P.push(...a, ...b, ...c, ...a, ...c, ...d); U.push(...(flip ? [0,1, 1,1, 1,0, 0,1, 1,0, 0,0] : [0,0, 1,0, 1,1, 0,0, 1,1, 0,1])); };
    // the walls: a band at the floor and one under the ceiling, on the room's face of each wall
    (scene.userData.walls||[]).forEach(m=>{ const n=m.userData && m.userData.nrm; if(!n) return; const b=new THREE.Box3().setFromObject(m), y0=b.min.y, y1=b.max.y, lo=0.85, hi=0.6;
      if(Math.abs(n.z)>0.5){ const z=(n.z<0 ? b.max.z : b.min.z)-n.z*0.012, x0=b.min.x, x1=b.max.x;
        quad(W, WU, [x0,y0,z], [x1,y0,z], [x1,y0+lo,z], [x0,y0+lo,z]); quad(W, WU, [x0,y1-hi,z], [x1,y1-hi,z], [x1,y1,z], [x0,y1,z], true); }
      else { const x=(n.x<0 ? b.max.x : b.min.x)-n.x*0.012, z0=b.min.z, z1=b.max.z;
        quad(W, WU, [x,y0,z0], [x,y0,z1], [x,y0+lo,z1], [x,y0+lo,z0]); quad(W, WU, [x,y1-hi,z0], [x,y1-hi,z1], [x,y1,z1], [x,y1,z0], true); } });
    // the floor under each unit and piece, and the wall under each wall-hung unit
    const walls=new Set(scene.userData.walls||[]);
    scene.children.forEach(g=>{ const nd=g.userData && g.userData.node; if(!nd || !nd.getAttr || walls.has(g) || !g.visible) return;
      const d=(typeof MODULES!=='undefined' && MODULES[nd.getAttr('modType')])||{}; if(d.d2==='hlcurtain' || /curtain|rug/i.test(String(nd.getAttr('skuId')||''))) return;
      const b=new THREE.Box3().setFromObject(g); if(b.isEmpty()) return; const sx=b.max.x-b.min.x, sz=b.max.z-b.min.z, sy=b.max.y-b.min.y; if(sy<0.15 || sx>16 || sz>16) return;
      if(b.min.y<0.6){ const e=0.3, y=0.012; quad(F, FU, [b.min.x-e,y,b.max.z+e], [b.max.x+e,y,b.max.z+e], [b.max.x+e,y,b.min.z-e], [b.min.x-e,y,b.min.z-e]); return; }
      if(!d.hl || b.min.y<1.2) return;                                                                         // a wall-hung unit
      const r=nd.rotation()*Math.PI/180, fx=-Math.sin(r), fz=Math.cos(r), y1=b.min.y+0.05, y0=Math.max(0.1, y1-0.8), e=0.25;
      if(Math.abs(fz)>0.5){ const z=(fz>0 ? b.min.z : b.max.z)+fz*0.015; quad(U2, UU, [b.min.x-e,y1,z], [b.max.x+e,y1,z], [b.max.x+e,y0,z], [b.min.x-e,y0,z]); }
      else { const x=(fx>0 ? b.min.x : b.max.x)+fx*0.015; quad(U2, UU, [x,y1,b.min.z-e], [x,y1,b.max.z+e], [x,y0,b.max.z+e], [x,y0,b.min.z-e]); } });
    const add=(P, U, tex, op)=>{ if(!P.length) return; const g=new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); own(g);
      const m=own(new THREE.MeshBasicMaterial({ map:tex, transparent:true, opacity:op, depthWrite:false, side:THREE.DoubleSide, toneMapped:false, polygonOffset:true, polygonOffsetFactor:-2, polygonOffsetUnits:-2 }));
      const mesh=new THREE.Mesh(g, m); mesh.userData.view=false; mesh.renderOrder=1; scene.add(mesh); };
    add(F, FU, aoRect(), 1); add(W, WU, aoFade(), 0.8); add(U2, UU, aoUnder(), 1);
  }
  // each bedside table beside its bed as drawn (PD, 22 Nov 2026, Meridian Park F2: "the side tables are far from the bed"):
  // a bed's model is narrower than the catalogue's width the plan lays it at (its frame and headboard inside it), so a
  // bedside laid 25 mm from the plan's bed stood a hand's width and more from the bed you see; it is drawn 25 mm from the
  // bed's own outline, along the bed's width, its place in the plan as it is
  function bedsidesIn(scene){
    const isBed=n=>typeof isBedSku==='function' && isBedSku(n.getAttr('skuId')), isSide=n=>/bedside|side_?table|night/i.test(String(n.getAttr('skuId')||'')+' '+String(((window.SKU_META||{})[n.getAttr('skuId')]||{}).hl?.name||'')+' '+String((MODULES[n.getAttr('modType')]||{}).hl?.role||''));
    const kids=scene.children.filter(g=>g.userData && g.userData.node && g.userData.node.getAttr);
    kids.filter(g=>isBed(g.userData.node)).forEach(bg=>{ const bn=bg.userData.node, room=typeof roomOf==='function' ? roomOf(bn) : null;
      const B=new THREE.Box3(); bg.updateMatrixWorld(true); bg.traverse(o=>{ if(o.isMesh && o.visible && !(o.userData && o.userData.styling)) B.expandByObject(o); }); if(B.isEmpty()) return;   // (the bed itself, not the comforter over its sides)
      const r=bn.rotation()*Math.PI/180, ax=new THREE.Vector3(Math.cos(r), 0, Math.sin(r)), c=B.getCenter(new THREE.Vector3());
      const halfB=Math.abs(ax.x)>0.5 ? (B.max.x-B.min.x)/2 : (B.max.z-B.min.z)/2;
      kids.filter(g=>g!==bg && isSide(g.userData.node) && (!room || roomOf(g.userData.node)===room)).forEach(sg=>{ const S=new THREE.Box3().setFromObject(sg), sc=S.getCenter(new THREE.Vector3()), d=sc.clone().sub(c);
        const along=d.dot(ax), across=Math.abs(Math.abs(ax.x)>0.5 ? d.z : d.x), halfS=Math.abs(ax.x)>0.5 ? (S.max.x-S.min.x)/2 : (S.max.z-S.min.z)/2;
        if(across>(Math.abs(ax.x)>0.5 ? (B.max.z-B.min.z) : (B.max.x-B.min.x))/2+0.5) return;          // beside the bed's head, not across the room
        const gap=Math.abs(along)-halfB-halfS; if(gap<=0.12 || gap>2) return;
        sg.position.addScaledVector(ax, -Math.sign(along)*(gap-0.08)); }); });
  }
  function dressBeds(scene){
    scene.children.forEach(g=>{ const n=g.userData && g.userData.node; if(!n || !n.getAttr || typeof isBedSku!=='function' || !isBedSku(n.getAttr('skuId'))) return;
      const room=typeof roomOf==='function' ? roomOf(n) : null, a=room && room.getAttr('accent'), hex=(a && (a.paintCol || (!a.wallpaper && a.col))) || (room && room.getAttr('paint')) || null;   // a papered wall: the paint the paper was matched to if(!hex) return;
      const linen=[]; g.traverse(o=>{ if(o.isMesh && o.material && !Array.isArray(o.material) && /\|linen\b/.test(o.material.name||'') && o.material.color) linen.push(o); });
      if(linen.length<2) return;
      const lum=o=>{ const c=o.material.color; return 0.2126*c.r+0.7152*c.g+0.0722*c.b; }, dark=Math.min(...linen.map(lum));
      const col=new THREE.Color(hex).convertSRGBToLinear();
      const throws=linen.filter(o=>lum(o)<=dark+1e-6);
      throws.forEach(o=>{ const m=o.material.clone(); m.color.copy(col); m.userData=Object.assign({}, o.material.userData, { dressed:true }); o.material=own(m); });   // the throw: the darkest of its linen
      try{ comforter(g, linen, throws, hex, room); }catch(e){ console.warn('[real3d] comforter', e); }
    });
  }
  // a TV wall's marble backdrop (js/living_themes.js feature): thin metal strips at its panels' joints, as in the photos PD
  // sent (22 Nov 2026), and a warm glow from behind its edges. Drawn to show the look, not priced, as the tile dado is
  let _glowTex=null;
  function glowTex(){ if(_glowTex) return _glowTex; const N=256, c=document.createElement('canvas'); c.width=c.height=N; const x=c.getContext('2d');
    for(let i=0;i<N/2;i++){ const a=Math.pow(1-i/(N/2), 3.2)*0.22; x.strokeStyle=`rgba(255,184,110,${a.toFixed(3)})`; x.lineWidth=2; x.strokeRect(i, i, N-2*i, N-2*i); }
    _glowTex=new THREE.CanvasTexture(c); return _glowTex; }
  // the backdrop's light on the wall round it (W x H feet, m feet past its edges): warm at its edge, gone at the margin's end,
  // so it reads as light from behind the panels, never a band (PD, 22 Nov 2026: "fix the glow")
  function glowFor(W, H, m){ const cw=512, ch=Math.max(64, Math.round(512*H/W)), c=document.createElement('canvas'); c.width=cw; c.height=ch; const x=c.getContext('2d');
    const mx=m/W*cw, my=m/H*ch, steps=48;
    for(let k=0;k<steps;k++){ const t=k/(steps-1), a=0.16*Math.pow(t, 2.2), ix=t*mx, iy=t*my;
      x.strokeStyle=`rgba(255,196,130,${a.toFixed(3)})`; x.lineWidth=Math.max(mx, my)/steps*1.6; x.strokeRect(ix, iy, cw-2*ix, ch-2*iy); }
    return new THREE.CanvasTexture(c); }
  function featureWall(scene){
    const defOf=n=>(typeof MODULES!=='undefined' && MODULES[n.getAttr('modType')])||{}, isMarble=n=>/marble/i.test(((typeof FINISHES!=='undefined' && FINISHES[n.getAttr('finish')])||{}).n||'');
    const runs=new Map();
    scene.children.forEach(g=>{ const n=g.userData && g.userData.node; if(!n || !n.getAttr) return; const d=defOf(n); if(((d.hl||{}).role)!=='wallPanel' || !isMarble(n)) return;
      const room=typeof roomOf==='function' ? roomOf(n) : null, k=`${room ? room._id : ''}|${Math.round(n.rotation())}`; if(!runs.has(k)) runs.set(k, []); runs.get(k).push({ g, n, b:new THREE.Box3().setFromObject(g) }); });
    runs.forEach(list=>{ if(!list.length) return;
      const B=list.reduce((a, x)=>a.union(x.b), new THREE.Box3()), alongX=(B.max.x-B.min.x)>(B.max.z-B.min.z);
      const room=typeof roomOf==='function' ? roomOf(list[0].n) : null, rc=room ? { x:(room.x()+room.width()/2)/FT, z:(room.y()+room.height()/2)/FT } : null;
      // which face is the room's: the thin axis, towards the room's middle (the scene's frame: plan feet less the layout's middle)
      const C=typeof _layoutCenter==='function' ? _layoutCenter() : { ctrX:0, ctrZ:0 }, mid=B.getCenter(new THREE.Vector3());
      const toRoom=rc ? (alongX ? Math.sign((rc.z-C.ctrZ)-mid.z) : Math.sign((rc.x-C.ctrX)-mid.x)) || 1 : 1;
      const front=alongX ? (toRoom>0 ? B.max.z : B.min.z) : (toRoom>0 ? B.max.x : B.min.x), back=alongX ? (toRoom>0 ? B.min.z : B.max.z) : (toRoom>0 ? B.min.x : B.max.x);
      const Fx=Object.assign({}, themeFeature(), list.map(x=>x.n.getAttr('feature')).find(Boolean)||{}), look=Fx.look || 'marble';   // the piece's own look (saved with it), else the theme's
      const metal=mat({ color:new THREE.Color(Fx.metal || '#b08d57').convertSRGBToLinear(), metalness:0.85, roughness:0.28 }, 1.2);
      const h=B.max.y-B.min.y, len=alongX ? B.max.x-B.min.x : B.max.z-B.min.z, sorted=list.slice().sort((p, q)=>(alongX ? p.b.min.x-q.b.min.x : p.b.min.z-q.b.min.z));
      // a metal strip: at a point along the wall (vertical, the backdrop's height) or at a height (across its length)
      const vStrip=(at, y0, hh, wd)=>{ const m=new THREE.Mesh(new THREE.BoxGeometry(alongX ? wd : 0.025, hh, alongX ? 0.025 : wd), metal); own(m.geometry);
        m.position.set(alongX ? at : front+toRoom*0.012, y0+hh/2, alongX ? front+toRoom*0.012 : at); m.userData.view=false; scene.add(m); };
      const hStrip=(y, a0, ll, wd)=>{ const m=new THREE.Mesh(new THREE.BoxGeometry(alongX ? ll : 0.025, wd, alongX ? 0.025 : ll), metal); own(m.geometry);
        m.position.set(alongX ? a0+ll/2 : front+toRoom*0.012, y, alongX ? front+toRoom*0.012 : a0+ll/2); m.userData.view=false; scene.add(m); };
      const a0=alongX ? B.min.x : B.min.z, a1=a0+len;
      for(let i=1;i<sorted.length;i++) vStrip(alongX ? sorted[i].b.min.x : sorted[i].b.min.z, B.min.y, h, 0.04);   // a strip at each joint, 12 mm wide, a little proud
      if(look==='grid'){ [1/3, 2/3].forEach(f=>hStrip(B.min.y+h*f, a0, len, 0.04)); }                                  // two rows across: the grid
      if(look==='grid' || look==='frame'){ const fw=look==='frame' ? 0.13 : 0.06;                                         // a frame round it
        hStrip(B.min.y+fw/2, a0, len, fw); hStrip(B.max.y-fw/2, a0, len, fw); vStrip(a0+fw/2, B.min.y, h, fw); vStrip(a1-fw/2, B.min.y, h, fw); }
      if(look==='frame') return;                                                                                          // a framed panel on a paper: no glow behind it
      // the glow from behind its edges: a soft warm frame on the wall, a little larger than the backdrop
      const W=len+1.2, H2=h+1.2, gt=glowFor(W, H2, 0.6); own(gt); const gm=new THREE.MeshBasicMaterial({ map:gt, transparent:true, depthWrite:false, toneMapped:false, blending:THREE.AdditiveBlending }); own(gm);
      const plane=new THREE.Mesh(new THREE.PlaneGeometry(W, H2), gm); own(plane.geometry);
      plane.position.set(alongX ? mid.x : back+toRoom*0.01, B.min.y+h/2, alongX ? back+toRoom*0.01 : mid.z);
      plane.rotation.y=alongX ? (toRoom>0 ? 0 : Math.PI) : (toRoom>0 ? Math.PI/2 : -Math.PI/2); scene.add(plane);
    });
    // the lit open shelves of a wood feature wall (OW-UNIT): a warm LED line under each shelf's top, its glow on the wood behind
    // (the shelves say so themselves: saved with their look; the theme's as before)
    const led=new THREE.MeshBasicMaterial({ color:0xffd9a0, toneMapped:false }); own(led);
    scene.children.forEach(g=>{ const n=g.userData && g.userData.node; if(!n || !n.getAttr) return; const d=defOf(n); if(((d.hl||{}).code)!=='OW-UNIT' && ((MODULES[d.src]||{}).hl||{}).code!=='OW-UNIT') return; if(((n.getAttr('feature')||themeFeature()).look)!=='wood') return;
      const b=new THREE.Box3().setFromObject(g), r=n.rotation()*Math.PI/180, alongX=Math.abs(Math.cos(r))>0.5, fx=-Math.sin(r), fz=Math.cos(r);
      const wd=(alongX ? b.max.x-b.min.x : b.max.z-b.min.z)-0.12, c=b.getCenter(new THREE.Vector3()), dep=alongX ? b.max.z-b.min.z : b.max.x-b.min.x;
      const m=new THREE.Mesh(new THREE.BoxGeometry(alongX ? wd : 0.02, 0.015, alongX ? 0.02 : wd), led); own(m.geometry);
      m.position.set(c.x+fx*dep*0.3, b.max.y-0.08, c.z+fz*dep*0.3); m.userData.view=false; scene.add(m);
      const gm=new THREE.MeshBasicMaterial({ map:glowTex(), transparent:true, opacity:0.55, depthWrite:false, toneMapped:false, blending:THREE.AdditiveBlending }); own(gm);
      const pl=new THREE.Mesh(new THREE.PlaneGeometry(wd+0.3, (b.max.y-b.min.y)+0.2), gm); own(pl.geometry);
      pl.position.set(c.x-fx*(dep/2-0.07), c.y, c.z-fz*(dep/2-0.07)); pl.rotation.y=Math.atan2(fx, fz); scene.add(pl); });
  }
  // the home's theme's feature wall (js/living_themes.js feature): its look and metal
  function themeFeature(){ try{ const id=currentCustomer && currentCustomer.signals && currentCustomer.signals.theme, t=id && window.SCLivingThemes && SCLivingThemes.theme(id); return (t && t.feature) || {}; }catch(e){ return {}; } }
  // a comforter over each bed (PD, 21 Nov 2026: "add comforters over the beds ... so that the bed feels more real"): the
  // bed's flat cover sheet gives way to a quilted comforter laid over its mattress from the foot to just short of the
  // pillows, hanging over the sides and the foot in soft folds, its head end turned down; in a warm neutral drawn towards
  // the bedroom's own colour, the throw over it. Styling only, as the throw: no part of the bed or its price
  function comforter(g, linen, throws, hex, room){
    g.updateMatrixWorld(true);
    const inv=new THREE.Matrix4().copy(g.matrixWorld).invert(), box=o=>new THREE.Box3().setFromObject(o).applyMatrix4(inv);
    const L=linen.map(o=>({ o, b:box(o) })), size=b=>b.getSize(new THREE.Vector3()), area=b=>{ const z=size(b); return z.x*z.z; };
    const mat0=L.filter(x=>size(x.b).y>0.25).sort((a,b)=>area(b.b)-area(a.b))[0]; if(!mat0) return;
    const M=mat0.b, top=M.max.y, MA=area(M);
    const pills=L.filter(x=>x!==mat0 && !throws.includes(x.o) && size(x.b).y>0.2 && area(x.b)<0.3*MA && x.b.min.y>=top-0.3); if(!pills.length) return;
    const pc=pills.reduce((v,x)=>v.add(x.b.getCenter(new THREE.Vector3())), new THREE.Vector3()).multiplyScalar(1/pills.length), mc=M.getCenter(new THREE.Vector3());
    const alongX=Math.abs(pc.x-mc.x)>Math.abs(pc.z-mc.z), headSign=Math.sign(alongX ? pc.x-mc.x : pc.z-mc.z)||1;
    // the flat cover sheets the model is made up in go (a wide, thin linen part over the mattress)
    // (and its folded sheet edge: every linen part but the mattress, the pillows and the throw, under the comforter now)
    L.forEach(x=>{ if(x!==mat0 && !throws.includes(x.o) && !pills.includes(x) && size(x.b).y<0.25) x.o.visible=false; });
    const hw=(alongX ? M.max.z-M.min.z : M.max.x-M.min.x)/2+0.04;                          // across, half
    const footE=headSign>0 ? (alongX ? M.min.x : M.min.z) : (alongX ? M.max.x : M.max.z);
    const pillowFront=Math.min(...pills.map(x=>headSign>0 ? (alongX ? x.b.min.x : x.b.min.z) : -(alongX ? x.b.max.x : x.b.max.z)))*headSign;
    const len=Math.abs(pillowFront-footE)-0.05; if(len<2) return;
    const hang=Math.min(0.9, Math.max(0.35, top-(M.min.y)+0.15)), th=0.16;              // over the sides, to about the mattress's foot
    const ca=alongX ? (M.min.z+M.max.z)/2 : (M.min.x+M.max.x)/2;
    // a point of the cloth: u across, v from the foot's edge (v<0: over the foot). Past the mattress's edge (d) it rolls
    // over a soft edge and falls, its folds deepening as it falls; round the foot's corners it falls as a cone, not as a
    // mitred box; what is left past its hem lies out a little. off: a layer over it (the throw), that much higher and out
    // (PD, 11 Dec 2026: the blankets "running flat on top of the bed instead of just laying down and forming that natural
    // texturized flow")
    const q=0.75, r0=0.12, fold=(a, k)=>0.045*Math.sin(a*3.7+k)+0.02*Math.sin(a*8.3+2*k);   // a few broad folds, not a frill
    const cloth=(u, v, off, hem, ph)=>{ const du=Math.max(0, Math.abs(u)-hw), dv=Math.max(0, -v), d=Math.hypot(du, dv), r=r0+off;
      const quilt=d===0 ? 0.06*(1+Math.cos(2*Math.PI*u/q))*(1+Math.cos(2*Math.PI*v/q))/4+0.03 : 0.03*Math.max(0, 1-d/0.15);
      const turn=v>len-0.9 ? 0.03 : 0;                                                       // the turned-down band, a little higher
      let out, drop; const R2=r*Math.PI/2; if(d<=R2){ out=r*Math.sin(d/r); drop=r*(1-Math.cos(d/r)); } else { out=r+0.05*(d-R2); drop=r+(d-R2)*0.98; }
      if(drop>hem){ out+=(drop-hem)*0.85; drop=hem+(drop-hem)*0.15; }
      const fd=d>0 ? Math.min(1, drop/0.35) : 0;                                            // folds: none on top, deepening as it falls
      out+=fd*(du>=dv ? fold(v, ph) : fold(u, ph+2))*1.3; drop+=fd*0.012*Math.sin((du>=dv ? v : u)*4.3+ph);   // and the hem a little uneven
      const nx=d>0 ? du/d : 0, nz=d>0 ? dv/d : 0;
      const a=Math.sign(u)*(Math.min(Math.abs(u), hw)+out*nx), b=Math.max(v, 0)-out*nz, y=top+th*0.5+quilt+turn+off*(d===0 ? 1 : 0.4)-drop;
      return [footE+headSign*b, y, ca+a]; };
    const put=(P, i, [along, y, across])=>P.setXYZ(i, alongX ? along : across, y, alongX ? across : along);
    const nu=60, nv=70, U=2*(hw+hang), V=len+hang, gg=new THREE.PlaneGeometry(1, 1, nu, nv), P=gg.attributes.position;
    for(let i=0;i<P.count;i++) put(P, i, cloth((P.getX(i)+0.5)*U-(hw+hang), (P.getY(i)+0.5)*V-hang, 0, hang, 1));
    gg.computeVertexNormals();
    const geo=plainGeo(gg);
    const base=new THREE.Color('#e7ddcf'), tintC=hex ? new THREE.Color(hex) : base, c=base.clone().lerp(tintC, 0.28).convertSRGBToLinear();
    const m=mat({ color:c, roughness:0.92, side:THREE.DoubleSide }, 0.4); m.userData.dressed=true;
    const mesh=new THREE.Mesh(geo, m); own(geo); mesh.castShadow=true; mesh.receiveShadow=true; mesh.userData.styling='comforter'; g.add(mesh);
    // the throw: a runner across the bed where the model has its own flat one, laid over the comforter and falling over both
    // sides in soft folds (the model's own, a stiff slab, goes)
    // One cloth per bed, by the look (docs/31_wall_treatments.md, part 3, 35 beds): a runner in the warm and Indian looks,
    // about 500 mm wide, its near edge 300 mm from the foot, 300 to 400 mm over each side; a throw folded across the foot
    // in the calm looks (japandi, minimal, modern), 600 mm deep from the foot's edge, softer and a little thicker
    const look=(window.SCStyle3D && SCStyle3D.current && SCStyle3D.current()) || '', calm=/japandi|minimal|modern/.test(look), MM=1/304.8;
    throws.forEach((o, k)=>{ if(k>0){ o.visible=false; return; }
      const dep=calm ? 600*MM : 500*MM, vc=calm ? dep/2+0.05 : 300*MM+dep/2, hr=Math.min(calm ? 300*MM : 380*MM, hang);
      const rg=new THREE.PlaneGeometry(1, 1, 50, 18), R=rg.attributes.position, RU=2*(hw+hr);
      for(let i=0;i<R.count;i++) put(R, i, cloth((R.getX(i)+0.5)*RU-(hw+hr), vc+R.getY(i)*dep, calm ? 0.06 : 0.035, hr, 4+k));
      rg.computeVertexNormals(); const rgeo=plainGeo(rg);
      const rm=o.material.clone(); rm.side=THREE.DoubleSide; rm.userData=Object.assign({}, o.material.userData, { dressed:true });
      const rmesh=new THREE.Mesh(rgeo, own(rm)); own(rgeo); rmesh.castShadow=true; rmesh.receiveShadow=true; g.add(rmesh); o.visible=false; });
  }
  let _cornice=null, _down=null, _bezel=null;
  function cornice(){ return _cornice || (_cornice=mat({ color:0xefeae2, roughness:0.9 }, 0.5)); }
  function downlight(){ return _down || (_down={ geometry:new THREE.CircleGeometry(0.2, 24), material:new THREE.MeshBasicMaterial({ color:0xfff6e6, toneMapped:false }) }); }
  function bezel(){ return _bezel || (_bezel={ geometry:new THREE.RingGeometry(0.2, 0.27, 24), material:new THREE.MeshStandardMaterial({ color:0xd8d6d0, roughness:0.4, metalness:0.5 }) }); }
  const evening=()=>{ try{ return window.SCLight && SCLight.current().preset==='eve'; }catch(e){ return false; } };

  /* ---------------- hooks ---------------- */
  const _build=window.build3DScene;
  if(typeof _build==='function') window.build3DScene=function(){
    const r=_build.apply(this, arguments);
    const scene=typeof v3_scene!=='undefined' ? v3_scene : null;
    hookRenderer();
    if(scene && S.on) try{
      // every unit and piece first: its finish at its true size
      scene.children.forEach(g=>{ if(g.isGroup && g.userData.node) trueScale(g, TILE); });
      build(scene);
    }catch(e){ console.warn('[real3d]', e); }
    return r;
  };
  // every frame: walking through, the sun comes in by the windows (below)
  const _loop=window.loop3D, near=new THREE.Vector3();
  if(typeof _loop==='function') window.loop3D=function(){
    try{ const sc=typeof v3_scene!=='undefined' ? v3_scene : null, w=!!(window.Walk3D && Walk3D.active && Walk3D.active());
      if(sc && (w || sunWas)) sunIndoors(sc, w && S.on);                                     // with room detail off, the sun as it was
    }catch(e){}
    return _loop.apply(this, arguments); };
  // after view3d's cut-away has set which walls show (every frame): a door leaf or a curtain you stand right at is not drawn
  // (a room's start view is often just inside its door, or in a corner by its window)
  const _cull=window.cullWalls;
  if(typeof _cull==='function') window.cullWalls=function(){
    const r=_cull.apply(this, arguments);
    try{ const sc=typeof v3_scene!=='undefined' ? v3_scene : null, L=sc && sc.userData.realLeaves, cam=typeof v3_cam!=='undefined' ? v3_cam : null;
      const w=!!(window.Walk3D && Walk3D.active && Walk3D.active());
      if(L && L.length && cam && w) L.forEach(l=>{ l.box.clampPoint(cam.position, near); if(Math.hypot(near.x-cam.position.x, near.z-cam.position.z)<=1.6) l.G.visible=false; else if(!l.G.userData.nrm) l.G.visible=true; });
      else if(L && !w) L.forEach(l=>{ if(!l.G.userData.nrm) l.G.visible=true; }); }catch(e){}   // a wall's piece: the cut-away decides
    return r; };
  // walking through, the sun comes in by the windows: the ceilings stop it (js/walk3d.js draws them for its camera only,
  // so the sun's shadow camera is let see that layer), and it stands lower, as it does in the morning or the afternoon,
  // so it falls through a window onto the floor. Leaving the walk puts it back.
  let sunWas=null;
  function sunIndoors(sc, walking){
    let sun=null; sc.traverse(n=>{ if(!sun && n.isDirectionalLight && n.castShadow && !n.userData.scLamp) sun=n; }); if(!sun) return;
    if(walking && !sunWas){ const C=_layoutCenter(), sp=C.span, c=sun.shadow.camera;
      sunWas={ sun, pos:sun.position.clone(), cam:[c.left, c.right, c.top, c.bottom, c.far] };
      sun.position.set(sp*0.95, sp*0.62, sp*0.45); const e=sp*1.2; c.left=-e; c.right=e; c.top=e; c.bottom=-e; c.far=sp*5; c.layers.enable(LAYER); c.updateProjectionMatrix(); }
    else if(!walking && sunWas){ const c=sunWas.sun.shadow.camera; sunWas.sun.position.copy(sunWas.pos); [c.left, c.right, c.top, c.bottom, c.far]=sunWas.cam; c.layers.disable(LAYER); c.updateProjectionMatrix(); sunWas=null; }
    if(walking) sc.traverse(n=>{ if(n.isMesh && n.parent && n.parent.userData.walk && n.geometry && n.geometry.parameters && n.geometry.parameters.height===0.08) n.castShadow=true; });   // the ceilings
  }
  // the view out of the windows follows the light: dusk in the Evening
  function retint(){ const sc=typeof v3_scene!=='undefined' ? v3_scene : null, v=sc && sc.userData.realView; if(!v) return;
    const eve=evening(); v.sky.material.map=skyTex(eve); v.city.material.map=cityTex(eve); v.city.material.map.repeat.set(3, 1); v.sky.material.needsUpdate=v.city.material.needsUpdate=true; }
  window.addEventListener('load', ()=>{ if(window.SCLight && SCLight.set && !SCLight.set.__real){ const set=SCLight.set; SCLight.set=function(){ const r=set.apply(this, arguments); retint(); return r; }; SCLight.set.__real=true; } });

  /* ---------------- soft shadow where things meet: ambient occlusion, each frame, from the scene's depth ----------------
     After the view is drawn, the scene's depth is drawn again at half size, and each pixel is darkened by how much of
     the space just above its surface the things near it fill: under a bed and a sofa, between units, in a room's
     corners and where a wall unit meets the wall. Core three.js only (a depth pass and three small shaders). It
     follows the view: the dollhouse, the walkthrough, the quotation's pictures. If a frame takes too long (a slow
     graphics card), it turns itself off for the session. */
  const AO={ on:S.on, rtD:null, rtA:null, rtB:null, w:0, h:0, slow:0, quad:null, cam:new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1) };
  try{ AO.on=S.on && localStorage.getItem('sc.ao')!=='off'; }catch(e){}
  const QV='varying vec2 vUv; void main(){ vUv=uv; gl_Position=vec4(position.xy, 0.0, 1.0); }';
  function aoSetup(){
    if(AO.mats) return;
    const U=()=>({ tDepth:{ value:null }, tAO:{ value:null }, size:{ value:new THREE.Vector2() }, invProj:{ value:new THREE.Matrix4() }, cameraNear:{ value:0.1 }, cameraFar:{ value:100 },
      radius:{ value:0.6 }, intensity:{ value:1.05 }, bias:{ value:0.14 }, projScale:{ value:500 }, strength:{ value:0.8 } });   // a foot round a wall cabinet read as a dirty halo (PD, 18 Oct 2026): a corner's shadow, not a smudge
    const sm=(frag)=>new THREE.ShaderMaterial({ uniforms:U(), vertexShader:QV, fragmentShader:frag, depthTest:false, depthWrite:false, toneMapped:false, extensions:{ derivatives:true } });
    const pos=`vec3 viewPos(vec2 uv){ float d=texture2D(tDepth, uv).x; vec4 v=invProj*vec4(uv*2.0-1.0, d*2.0-1.0, 1.0); return v.xyz/v.w; }`;
    AO.mats={
      ao:sm(`#include <packing>
        uniform sampler2D tDepth; uniform vec2 size; uniform mat4 invProj; uniform float radius, intensity, bias, projScale; varying vec2 vUv; ${pos}
        void main(){
          float d=texture2D(tDepth, vUv).x; if(d>=0.99999){ gl_FragColor=vec4(1.0); return; }
          vec2 tx=vec2(1.0/size.x, 0.0), ty=vec2(0.0, 1.0/size.y);
          vec3 P=viewPos(vUv), X1=viewPos(vUv+tx), X0=viewPos(vUv-tx), Y1=viewPos(vUv+ty), Y0=viewPos(vUv-ty);
          vec3 dx=abs(X1.z-P.z)<abs(P.z-X0.z) ? X1-P : P-X0, dy=abs(Y1.z-P.z)<abs(P.z-Y0.z) ? Y1-P : P-Y0;   // the flatter neighbour each way: no step across an edge
          vec3 N=normalize(cross(dx, dy));
          float rPx=clamp(radius*projScale/max(0.2, -P.z), 3.0, 56.0), occ=0.0;
          vec2 px=mod(floor(vUv*size), 4.0); float a0=(px.x*4.0+px.y)/16.0*6.2831853, j0=(mod(px.x+px.y*2.0, 4.0)+0.5)/4.0;   // 16 rotations in a 4 x 4 tile, which the blur averages away
          for(int i=0;i<14;i++){ float t=(float(i)+j0)/14.0, a=a0+float(i)*2.3999632;
            vec3 v=viewPos(vUv+vec2(cos(a), sin(a))*rPx*t/size)-P; float vv=dot(v, v);
            occ+=(1.0-smoothstep(0.0, radius*radius, vv))*smoothstep(0.006, 0.012, vv)*max(0.0, dot(v, N)/sqrt(vv+1e-4)-bias); }   // nothing nearer than 30 mm: a shutter's gap is not a corner
          gl_FragColor=vec4(vec3(pow(clamp(1.0-intensity*occ/14.0*2.8, 0.0, 1.0), 1.2)), 1.0); }`),
      blur:sm(`#include <packing>
        uniform sampler2D tAO, tDepth; uniform vec2 size; uniform float cameraNear, cameraFar; varying vec2 vUv;
        float lin(vec2 uv){ return -perspectiveDepthToViewZ(texture2D(tDepth, uv).x, cameraNear, cameraFar); }
        void main(){ float z0=lin(vUv), s=0.0, w=0.0;
          for(int x=-2;x<2;x++) for(int y=-2;y<2;y++){ vec2 uv=vUv+(vec2(float(x), float(y))+0.5)/size; float k=exp(-abs(lin(uv)-z0)/(0.02*z0+0.03));
            s+=texture2D(tAO, uv).r*k; w+=k; }
          gl_FragColor=vec4(vec3(mix(1.0, s/max(w, 1e-4), clamp(w/6.0, 0.0, 1.0))), 1.0); }`),   // too few like it near an edge: lighter, not a pattern
      mix:sm(`uniform sampler2D tAO; uniform float strength; varying vec2 vUv;
        void main(){ gl_FragColor=vec4(vec3(mix(1.0, texture2D(tAO, vUv).r, strength)), 1.0); }`),
    };
    Object.assign(AO.mats.mix, { transparent:true, blending:THREE.CustomBlending, blendEquation:THREE.AddEquation, blendSrc:THREE.DstColorFactor, blendDst:THREE.ZeroFactor });
    AO.quad=new THREE.Mesh(new THREE.PlaneGeometry(2, 2), AO.mats.ao); AO.quad.frustumCulled=false;
    AO.qscene=new THREE.Scene(); AO.qscene.add(AO.quad);
    AO.depthOnly=new THREE.MeshBasicMaterial({ colorWrite:false });
  }
  function aoTargets(r){
    const s=r.getDrawingBufferSize(new THREE.Vector2()), w=Math.max(2, Math.round(s.x/2)), h=Math.max(2, Math.round(s.y/2));
    if(AO.rtD && AO.w===w && AO.h===h) return;
    [AO.rtD, AO.rtA, AO.rtB].forEach(t=>t && t.dispose());
    AO.rtD=new THREE.WebGLRenderTarget(w, h, { depthBuffer:true }); AO.rtD.depthTexture=new THREE.DepthTexture(w, h); AO.rtD.depthTexture.type=THREE.UnsignedIntType;
    AO.rtA=new THREE.WebGLRenderTarget(w, h, { depthBuffer:false }); AO.rtB=new THREE.WebGLRenderTarget(w, h, { depthBuffer:false }); AO.w=w; AO.h=h;
  }
  function aoPass(r, render, scene, cam){
    aoSetup(); aoTargets(r);
    const t0=performance.now(), hide=[];
    scene.traverse(o=>{ if(o.visible && (o.isMesh || o.isPoints || o.isLine) && o.material && (Array.isArray(o.material) ? o.material[0] : o.material).transparent){ o.visible=false; hide.push(o); } });   // glass, veils, the sky: not solid
    const shadows=r.shadowMap.autoUpdate, auto=r.autoClear, bg=scene.background;
    r.shadowMap.autoUpdate=false; scene.overrideMaterial=AO.depthOnly; scene.background=null;
    const span=(typeof _layoutCenter==='function' ? _layoutCenter().span : 60), dc=AO.dcam || (AO.dcam=new THREE.PerspectiveCamera());
    dc.copy(cam); dc.near=Math.max(cam.near, 0.3); dc.far=Math.min(cam.far, Math.max(span*2.6, 80)); dc.updateProjectionMatrix();   // the home's depth, not the sky's: finer steps
    r.setRenderTarget(AO.rtD); r.clear(); render(scene, dc);
    scene.overrideMaterial=null; scene.background=bg; r.shadowMap.autoUpdate=shadows; hide.forEach(o=>o.visible=true);
    const M=AO.mats, near=dc.near, far=dc.far, fov=(cam.fov||50)*Math.PI/180;
    [M.ao, M.blur].forEach(m=>{ m.uniforms.tDepth.value=AO.rtD.depthTexture; m.uniforms.size.value.set(AO.w, AO.h); m.uniforms.cameraNear.value=near; m.uniforms.cameraFar.value=far; });
    M.ao.uniforms.invProj.value.copy(dc.projectionMatrixInverse); M.ao.uniforms.projScale.value=AO.h/(2*Math.tan(fov/2));
    AO.quad.material=M.ao; r.setRenderTarget(AO.rtA); render(AO.qscene, AO.cam);
    M.blur.uniforms.tAO.value=AO.rtA.texture; AO.quad.material=M.blur; r.setRenderTarget(AO.rtB); render(AO.qscene, AO.cam);
    M.mix.uniforms.tAO.value=AO.rtB.texture; AO.quad.material=M.mix; r.setRenderTarget(null); r.autoClear=false; render(AO.qscene, AO.cam); r.autoClear=auto;
    const dt=performance.now()-t0; AO.slow=dt>28 ? AO.slow+1 : Math.max(0, AO.slow-1);
    if(AO.slow>45){ AO.on=false; console.info('[real3d] soft shadows off: frames were too slow on this machine'); }
  }
  // the 3D view's renderer draws the view, then the soft shadow over it (only for the 3D scene, drawn to the screen)
  function hookRenderer(){
    const r=typeof v3_renderer!=='undefined' ? v3_renderer : null; if(!r || r.__real) return; r.__real=true;
    const render=r.render.bind(r);
    r.render=function(scene, cam){
      render(scene, cam);
      if(AO.on && S.on && scene && scene===(typeof v3_scene!=='undefined' ? v3_scene : null) && r.getRenderTarget()===null && cam && cam.isPerspectiveCamera)
        try{ aoPass(r, render, scene, cam); }catch(e){ AO.on=false; console.warn('[real3d] soft shadows', e); }
    };
  }

  // (the sky's bounce a little lower than before, so a room has light and shade, not one even light: js/look3d.js)
  const INDOOR={ day:{ sun:1.05, hemi:0.7 }, eve:{ sun:0.6, hemi:0.85 }, neutral:{ sun:0.9, hemi:1 } };
  window.SCReal={ on:()=>S.on, indoor:k=>S.on ? INDOOR[k] : null,
    _ao:()=>AO,
    ao:on=>{ if(on===undefined) return AO.on; AO.on=!!on; AO.slow=0; try{ localStorage.setItem('sc.ao', on ? 'on' : 'off'); }catch(e){} }, set:on=>{ S.on=!!on; try{ localStorage.setItem('sc.real', on ? 'on' : 'off'); }catch(e){}
    if(typeof window.refresh3DIfActive==='function') window.refresh3DIfActive(); } };   // js/edit3d.js rebuilds it as an edit does: the view kept, and the walk
})();
