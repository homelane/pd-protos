/* ===================== SpaceCraft Canvas — live 3D view =====================
   Builds a Three.js scene from the current 2D layout: rooms -> extruded walls +
   floor, furniture -> the actual GLB models placed where you put them. View only
   (orbit / zoom / pan; js/walk3d.js adds walking through it at eye level), no editing. Reuses the models already parsed in editor.js
   (SKUS[id].proto) and the same units (FT px/ft, FT_PER_UNIT ft/model-unit). */

const WALL_H = 9;      // wall height, ft
const WALL_T = 0.42;   // wall thickness, ft
let v3_container=null, v3_renderer=null, v3_scene=null, v3_cam=null, v3_controls=null, v3_raf=null, v3_env=null;

// warm wood-plank floor texture (procedural, cached) so the floor reads as timber, not flat colour
let _v3FloorTex=null;
function floorTexture(){
  if(_v3FloorTex) return _v3FloorTex;
  const S=512, c=document.createElement('canvas'); c.width=c.height=S; const x=c.getContext('2d');
  x.fillStyle='#b8965f'; x.fillRect(0,0,S,S);
  const planks=6, ph=S/planks;
  for(let p=0;p<planks;p++){ const y=p*ph;
    const shade=18*(Math.random()-0.5); x.fillStyle=`rgb(${184+shade|0},${150+shade|0},${95+shade|0})`; x.fillRect(0,y+1,S,ph-2);
    for(let i=0;i<26;i++){ const gy=y+Math.random()*ph; x.strokeStyle=`rgba(70,45,20,${Math.random()*0.16+0.03})`; x.lineWidth=Math.random()*1.3+0.2;
      x.beginPath(); x.moveTo(0,gy); for(let xx=0;xx<=S;xx+=20) x.lineTo(xx, gy+Math.sin((xx+p*50)/60)*1.6); x.stroke(); }
    x.fillStyle='rgba(50,32,14,0.5)'; x.fillRect(0,y,S,1.4);                       // plank seam
    const off=(p%2)*S*0.5; x.fillStyle='rgba(50,32,14,0.35)'; x.fillRect(off,y,1.4,ph);   // staggered butt joints
  }
  const t=new THREE.CanvasTexture(c); t.wrapS=t.wrapT=THREE.RepeatWrapping;
  if('colorSpace' in t) t.colorSpace=THREE.SRGBColorSpace; else if('encoding' in t) t.encoding=THREE.sRGBEncoding;
  _v3FloorTex=t; return t;
}

function ensure3D(){
  if(v3_container) return;
  v3_container=document.createElement('div'); v3_container.id='view3d';
  document.getElementById('stageWrap').appendChild(v3_container);
  // any change to the view's box (a panel opening, the window) re-sizes the renderer and the camera, so the view never stretches
  if(typeof ResizeObserver!=='undefined'){ let q=0; new ResizeObserver(()=>{ if(!q) q=requestAnimationFrame(()=>{ q=0; resize3D(); }); }).observe(v3_container); }
  const hint=document.createElement('div'); hint.className='v3-hint';
  hint.textContent='Drag to orbit · scroll to zoom · right-drag to pan · view only';
  v3_container.appendChild(hint);
  v3_renderer=new THREE.WebGLRenderer({antialias:true, preserveDrawingBuffer:true});   // preserve so we can snapshot frames for the quotation
  v3_renderer.setPixelRatio(Math.min(2,window.devicePixelRatio||1));
  if('outputEncoding' in v3_renderer) v3_renderer.outputEncoding=THREE.sRGBEncoding;
  v3_renderer.toneMapping=THREE.ACESFilmicToneMapping; v3_renderer.toneMappingExposure=0.9;   // lower so textured neutrals stop clipping to white
  v3_renderer.shadowMap.enabled=true; v3_renderer.shadowMap.type=THREE.PCFSoftShadowMap;
  v3_env=makeStudioEnv(v3_renderer);      // shared IBL helper from editor.js
  v3_container.appendChild(v3_renderer.domElement);
}
function resize3D(){
  if(!v3_renderer||!v3_container) return;
  const w=v3_container.clientWidth, h=v3_container.clientHeight;
  v3_renderer.setSize(w,h,false);
  if(v3_cam){ v3_cam.aspect=w/(h||1); v3_cam.updateProjectionMatrix(); }
}
function disposeScene(){
  if(!v3_scene) return;
  const old=v3_scene;
  old.traverse(o=>{ if(o.geometry&&o.geometry.dispose&&o.userData.temp) o.geometry.dispose(); });
  v3_scene=null;
  setTimeout(()=>releaseScene(old), 0);   // once the next scene is built (callers rebuild in the same turn, or later)
}
// What the old scene drew and the next one doesn't use goes back to the GPU (10 Dec 2026: each rebuild kept about 52
// geometries and 25 textures, the doors' reveals, wall units' boxes, the walls' canvas maps and normal maps, nobody's to
// dispose). three.js uploads a disposed geometry, material or picture again if it is drawn again, so a cached model's
// parts are safe; a render target's texture is not (its maker disposes it: js/look3d.js, js/fronts3d.js), nor the light.
function sceneParts(sc){
  const G=new Set(), M=new Set(), T=new Set(); if(!sc) return { G, M, T };
  sc.traverse(o=>{ if(o.geometry) G.add(o.geometry);
    (Array.isArray(o.material) ? o.material : o.material ? [o.material] : []).forEach(m=>{ M.add(m); for(const k in m){ const v=m[k]; if(v && v.isTexture) T.add(v); } }); });
  if(sc.background && sc.background.isTexture) T.add(sc.background); if(sc.environment) T.add(sc.environment);
  return { G, M, T };
}
function releaseScene(old){
  const keep=sceneParts(v3_scene), was=sceneParts(old);
  was.G.forEach(g=>{ if(!keep.G.has(g)) g.dispose(); });
  was.M.forEach(m=>{ if(!keep.M.has(m)) m.dispose(); });
  was.T.forEach(t=>{ if(!keep.T.has(t) && t!==v3_env && !t.isRenderTargetTexture && t.image) t.dispose(); });
}

function build3DScene(){
  // a piece whose model is a file and not here yet is asked for, and drawn when it comes (js/editor.js needModels draws
  // the view again): a role's piece (coffeeRound, tv, w_dining) placed when a home opened can be pointed at another model
  // as the catalogue comes in, and nothing asked for that one (10 Dec 2026: TMP-LAKESIDE's centre table, dining table
  // and TV were missing in 3D)
  if(typeof needModels==='function' && typeof SKUS!=='undefined') try{ const want=[...new Set(layer.find('.sku').map(g=>g.getAttr('skuId')))].filter(id=>SKUS[id] && SKUS[id].lazy && !SKUS[id].proto && !(window.SC_MODEL_FAILS && SC_MODEL_FAILS[id]));
    if(want.length) needModels(want); }catch(e){}
  // ---- read the current 2D layout (px -> ft; 2D y maps to 3D z) ----
  const rooms = layer.find('.room').map(r=>({ node:r,                 // node: the plan's own item, so a click in 3D selects it (js/edit3d.js)
    x:r.x()/FT, y:r.y()/FT, w:r.width()/FT, h:r.height()/FT, rtype:r.getAttr('rtype')||null, accent:r.getAttr('accent')||null, accent2:r.getAttr('accent2')||null, paint:r.getAttr('paint')||null,
    ops:(r.openings||[]).map(o=>({
      side:o.getAttr('side'), c:o.getAttr('off')/FT, w:o.getAttr('wpx')/FT,
      type:o.getAttr('openType'), dh:o.getAttr('dh'), sill:o.getAttr('sill'), head:o.getAttr('head'), slide:!!o.getAttr('slide'), open:!!o.getAttr('open')
    }))
  }));
  const rugs = layer.find('.rug').map(g=>({cx:g.x()/FT, cy:g.y()/FT, rot:g.rotation()||0, w:g.getAttr('wft'), d:g.getAttr('dft'), col:g.getAttr('rugCol')}));
  const skus  = layer.find('.sku').map(g=>({node:g, id:g.getAttr('skuId'), cx:g.x()/FT, cy:g.y()/FT, rot:g.rotation()||0, mount:g.getAttr('mountFt')||0, bedSide:g.getAttr('bedSide')||null}));
  const mods  = layer.find('.modular').map(g=>({node:g, modType:g.getAttr('modType'), cx:g.x()/FT, cy:g.y()/FT, rot:g.rotation()||0,
    wft:g.getAttr('wft'), dft:g.getAttr('dft'), hft:g.getAttr('hft'), finish:g.getAttr('finish'), grade:g.getAttr('grade'), brands:g.getAttr('brands')||{}}));
  // a loft is made short of its side panel (js/hl_reveal.js HL_LOFT_TRIM); a quotation locked before that still has the
  // loft under the panel's 118 mm, so it is drawn as it is made, short of the panel: two solids in one place showed
  // through each other (PD, 16 Oct 2026: the loft "showing inside and outside both")
  (function loftsShortOfPanels(){
    const D=m=>MODULES[m.modType]||{}, roleOf=m=>(D(m).hl||{}).role||'', rot=m=>((Math.round(m.rot)%360)+360)%360, turned=m=>rot(m)%180!==0;
    const box=m=>{ const t=turned(m), w=m.wft||D(m).wFt||0, d=m.dft||D(m).depthFt||0, y0=D(m).mountFt||0;
      return { lo:(t?m.cy:m.cx)-w/2, hi:(t?m.cy:m.cx)+w/2, a0:(t?m.cx:m.cy)-d/2, a1:(t?m.cx:m.cy)+d/2, y0, y1:y0+(m.hft||D(m).heightFt||0) }; };
    const lofts=mods.filter(m=>D(m).toWidth && !D(m).closureOf && /^loft|Loft$/.test(roleOf(m)));
    mods.filter(p=>/^loftSide/.test(roleOf(p))).forEach(p=>{ const P=box(p);
      lofts.filter(m=>rot(m)===rot(p)).forEach(m=>{ const L=box(m);
        if(Math.min(L.hi,P.hi)-Math.max(L.lo,P.lo)<=0.004 || Math.min(L.a1,P.a1)-Math.max(L.a0,P.a0)<=0 || Math.min(L.y1,P.y1)-Math.max(L.y0,P.y0)<=0) return;
        const atHi=(P.lo+P.hi)/2>(L.lo+L.hi)/2, a=atHi ? L.lo : Math.max(L.lo, P.hi), b=atHi ? Math.min(L.hi, P.lo) : L.hi; if(b-a<150/304.8) return;
        m.wft=b-a; if(turned(m)) m.cy=(a+b)/2; else m.cx=(a+b)/2; }); });
  })();
  let minX=Infinity,maxX=-Infinity,minZ=Infinity,maxZ=-Infinity;
  const acc=(x,z)=>{ if(x<minX)minX=x; if(x>maxX)maxX=x; if(z<minZ)minZ=z; if(z>maxZ)maxZ=z; };
  rooms.forEach(r=>{ acc(r.x,r.y); acc(r.x+r.w,r.y+r.h); });
  if(!rooms.length) skus.forEach(s=>acc(s.cx,s.cy));
  if(minX===Infinity){ minX=0;maxX=12;minZ=0;maxZ=12; }
  const ctrX=(minX+maxX)/2, ctrZ=(minZ+maxZ)/2;
  const ox=x=>x-ctrX, oz=z=>z-ctrZ;

  const span=Math.max(maxX-minX, maxZ-minZ, 8);

  const scene=new THREE.Scene();
  scene.userData.ctr={ x:ctrX, z:ctrZ };   // the plan's centre in feet: a piece placed from the plan is at (x-ctr.x, z-ctr.z)
  scene.background=new THREE.Color(0xeef1f5);
  scene.environment=v3_env;                                   // image-based lighting (PBR)
  // lighting: a strong directional KEY (for grounding shadows) over a restrained ambient, so forms read
  // and white pieces separate from white walls instead of washing out.
  scene.add(new THREE.HemisphereLight(0xffffff,0x9aa0aa,0.22));
  const sun=new THREE.DirectionalLight(0xffffff,1.75); sun.position.set(span*0.6,span*1.6,span*0.5);
  sun.castShadow=true; sun.shadow.mapSize.set(2048,2048);
  sun.shadow.bias=-0.0004; sun.shadow.normalBias=0.02; sun.shadow.radius=3;   // soft contact shadows
  const sc=sun.shadow.camera, ext=span*0.9;
  sc.left=-ext; sc.right=ext; sc.top=ext; sc.bottom=-ext; sc.near=0.5; sc.far=span*4; sc.updateProjectionMatrix();
  scene.add(sun);
  const fill=new THREE.DirectionalLight(0xffffff,0.13); fill.position.set(-span*0.5,span*0.7,-span*0.5); scene.add(fill);

  // warm wood floor gives white furniture a ground to read against; walls stay warm off-white.
  // envMapIntensity < 1 keeps the bright IBL from flattening the big neutral surfaces.
  const wallMat =new THREE.MeshStandardMaterial({color:0xe7e1d6, roughness:0.94, metalness:0}); wallMat.envMapIntensity=0.55;
  const _floorTex=floorTexture();
  const _floorMatCache={};
  const floorMatFor=(w,h)=>{ const kx=Math.max(1,Math.round(w/5)), kz=Math.max(1,Math.round(h/5)); const key=kx+'x'+kz;
    if(!_floorMatCache[key]){ const t=_floorTex.clone(); t.needsUpdate=true; t.repeat.set(kx,kz);
      const m=new THREE.MeshStandardMaterial({map:t, roughness:0.72, metalness:0}); m.envMapIntensity=0.55; _floorMatCache[key]=m; }
    return _floorMatCache[key]; };
  const glassMat=new THREE.MeshStandardMaterial({color:0x9fc4dd, transparent:true, opacity:0.28, roughness:0.08, metalness:0});
  const _accentCache={}, _paintCache={}, _wpCache={};
  const accentMat=col=>{ if(!_accentCache[col]) _accentCache[col]=new THREE.MeshStandardMaterial({color:new THREE.Color(col), roughness:0.9}); return _accentCache[col]; };
  const paintMat =col=>{ if(!_paintCache[col]){ const m=new THREE.MeshStandardMaterial({color:new THREE.Color(col), roughness:0.95}); m.envMapIntensity=0.55; _paintCache[col]=m; } return _paintCache[col]; };
  // wallpaper: a premium procedural pattern (subtle vertical reeding + tone-on-tone damask diamonds),
  // tinted by the accent colour with a soft top-to-bottom sheen.
  function wallpaperMat(col){ if(_wpCache[col]) return _wpCache[col];
    if(window.HL_WALLPAPER_MAT){ const hm=window.HL_WALLPAPER_MAT(col); if(hm){ _wpCache[col]=hm; return hm; } }   // a catalogue wallpaper draws its own design
    const S=256, c=document.createElement('canvas'); c.width=c.height=S; const x=c.getContext('2d');
    const base=new THREE.Color(col); const hx=n=>('0'+Math.round(Math.max(0,Math.min(1,n))*255).toString(16)).slice(-2);
    const shade=k=>`#${hx(base.r*(1+k))}${hx(base.g*(1+k))}${hx(base.b*(1+k))}`;
    const grd=x.createLinearGradient(0,0,0,S); grd.addColorStop(0,shade(0.07)); grd.addColorStop(1,shade(-0.07));
    x.fillStyle=grd; x.fillRect(0,0,S,S);
    for(let i=0;i<S;i+=8){ x.strokeStyle='rgba(255,255,255,0.045)'; x.lineWidth=1; x.beginPath(); x.moveTo(i,0); x.lineTo(i,S); x.stroke();
      x.strokeStyle='rgba(0,0,0,0.045)'; x.beginPath(); x.moveTo(i+4,0); x.lineTo(i+4,S); x.stroke(); }   // fine reeding
    const motif=(cx,cy,r)=>{ x.save(); x.translate(cx,cy); x.rotate(Math.PI/4);
      x.fillStyle='rgba(255,255,255,0.08)'; x.fillRect(-r,-r,2*r,2*r);
      x.fillStyle='rgba(0,0,0,0.05)'; x.fillRect(-r*0.45,-r*0.45,r*0.9,r*0.9); x.restore(); };
    for(let gy=0;gy<=S;gy+=64) for(let gx=0;gx<=S;gx+=64){ motif(gx+(((gy/64)%2)?32:0), gy, 9); }   // damask grid, offset rows
    const t=new THREE.CanvasTexture(c); t.wrapS=t.wrapT=THREE.RepeatWrapping; t.repeat.set(2.4,2.4);
    if('colorSpace' in t) t.colorSpace=THREE.SRGBColorSpace; else if('encoding' in t) t.encoding=THREE.sRGBEncoding;
    const m=new THREE.MeshStandardMaterial({map:t, roughness:0.9}); m.envMapIntensity=0.5; _wpCache[col]=m; return m;
  }
  const addBox=(w,hh,d,x,y,z,mat,shadow)=>{
    const m=new THREE.Mesh(new THREE.BoxGeometry(w,hh,d),mat); m.position.set(x,y,z); m.userData.temp=true;
    if(shadow!=='no'){ m.receiveShadow=true; m.castShadow=(shadow==='cast'); }
    scene.add(m); return m;
  };
  // solid [a,b] intervals of a wall of length L minus its openings [{c,w}]
  const intervals=(L,cuts)=>{
    const gaps=cuts.map(o=>[Math.max(0,o.c-o.w/2),Math.min(L,o.c+o.w/2)]).sort((p,q)=>p[0]-q[0]);
    const out=[]; let cur=0; for(const [a,b] of gaps){ if(a>cur) out.push([cur,a]); cur=Math.max(cur,b); }
    if(cur<L) out.push([cur,L]); return out;
  };
  // Walls, one half on each side of the line. Each room builds the half of each wall on its own side (WALL_T/2 in from
  // its edge), in its own paint. Where two rooms share a wall the two halves sit back to back: before, each room built
  // the whole wall centred on the line, so a shared wall was two identical boxes in one place, and their faces fought
  // for the same pixels (z-fighting: the checkered blocks on walls, worst in the walkthrough). Where no room is on the
  // other side, the outer half is added in the plain wall finish, so outside walls keep their full thickness. The top
  // and bottom walls own the corners; an outside corner gets a post to close it.
  const HT=WALL_T/2, TOL=0.2, OPP={ T:'B', B:'T', L:'R', R:'L' };
  // a room side's line, and where along it (ft from its start corner) other rooms stand on the far side: [a, b, room index]
  function covers(r, side, keep){
    const H=side==='T'||side==='B', line=side==='T' ? r.y : side==='B' ? r.y+r.h : side==='L' ? r.x : r.x+r.w, start=H ? r.x : r.y, L=H ? r.w : r.h, o=OPP[side], out=[];
    rooms.forEach((q, qi)=>{ if(q===r || (keep && !keep(q))) return; const ql=o==='T' ? q.y : o==='B' ? q.y+q.h : o==='L' ? q.x : q.x+q.w; if(Math.abs(ql-line)>TOL) return;
      const a=Math.max(0, (H ? q.x : q.y)-start), b=Math.min(L, (H ? q.x+q.w : q.y+q.h)-start); if(b-a>0.05) out.push([a, b, qi]); });
    return out;
  }
  const minus=(a, b, cuts)=>{ let segs=[[a, b]]; cuts.forEach(([c, d])=>{ segs=segs.flatMap(([p, q])=> d<=p || c>=q ? [[p, q]] : [[p, Math.max(p, c)], [Math.min(q, d), q]].filter(([u, v])=>v-u>0.02)); }); return segs; };
  const NRM={ T:new THREE.Vector3(0,0,-1), B:new THREE.Vector3(0,0,1), L:new THREE.Vector3(-1,0,0), R:new THREE.Vector3(1,0,0) };
  const wallMeshes=[]; scene.userData.walls=wallMeshes;
  // every piece of wall a room's face shows, short ones too (over a door, above and below a window), for a look to repaint
  // the room's walls in one go: the look took only the tall pieces, and the strip over a door kept the room's own paint, a
  // different colour from the walls round it (PD, 14 Dec 2026: "the paint over the door seems to be a whole different
  // colour than the room ... There's something off in the logic")
  const faceMeshes=[]; scene.userData.faces=faceMeshes;
  const shellBoxes=[];   // every wall piece built, for the seamless shell below
  // one panel from a..b (ft from the side's start corner), y0..y1 high: 'in' the room's half, 'out' the outer half, 'full' centred (glass, balconies)
  function panel(r, side, a, b, y0, y1, mat, mode){
    mode=mode||'in'; const len=b-a, hgt=y1-y0, cy=(y0+y1)/2, t=mode==='full' ? WALL_T : HT, k=mode==='in' ? 1 : mode==='out' ? -1 : 0; let m;
    if(side==='T'||side==='B'){ const z=(side==='T' ? r.y+k*HT/2 : r.y+r.h-k*HT/2); m=addBox(len, hgt, t, ox(r.x+(a+b)/2), cy, oz(z), mat,'cast'); }
    else { const x=(side==='L' ? r.x+k*HT/2 : r.x+r.w-k*HT/2); m=addBox(t, hgt, len, ox(x), cy, oz(r.y+(a+b)/2), mat,'cast'); }
    if(mat!==glassMat && hgt>WALL_H*0.5){ m.userData.nrm=NRM[side]; wallMeshes.push(m); }   // tall opaque segments only
    m.userData.room=r.node; shellBoxes.push(new THREE.Box3().setFromObject(m)); if(mode==='in' && mat!==glassMat) faceMeshes.push(m); return m;
  }
  const solid=q=>q.rtype!=='balcony';                                                  // a balcony is open: it doesn't stand for a wall's other half
  // a door or an open way in a T or B wall at one of its ends (end: the far one): that wall is not there to own the corner
  const openAt=(r, s, end)=>{ const L=r.w, a0=end ? L-HT-0.02 : 0, b0=end ? L : HT+0.02;
    return r.ops.some(o=>o.side===s && o.type==='door' && o.c-o.w/2<b0 && o.c+o.w/2>a0); };
  function buildSide(r, side, ri){
    const L=(side==='T'||side==='B') ? r.w : r.h, ops=r.ops.filter(o=>o.side===side), cov=covers(r, side, solid), lower=cov.filter(c=>c[2]<ri);
    // T and B own the corners, so the halves never overlap there; where the wall that owns a corner is open at it (an open
    // way or a door at the end of the wall), this side runs into the corner instead: before, the corner stood empty, a slot
    // 64 mm wide from floor to ceiling in the walkthrough (PD, 4 Nov 2026: "the gaps between different rooms and spaces")
    const vert=side==='L'||side==='R', trimA=vert && !openAt(r, 'T', side==='R') ? HT : 0, trimB=vert && !openAt(r, 'B', side==='R') ? HT : 0;
    let wm = r.paint ? paintMat(r.paint) : wallMat;                                     // wall paint colour
    if(r.accent && r.accent.side===side) wm = r.accent.wallpaper ? wallpaperMat(r.accent.col) : accentMat(r.accent.col);   // feature wall: wallpaper or accent paint
    else if(r.accent2 && r.accent2.side===side) wm = r.accent2.wallpaper ? wallpaperMat(r.accent2.col) : accentMat(r.accent2.col);   // a living room's second feature, its paper (living_themes accent)
    // which paint this side shows, for v4 for visitors to repaint it in another look in the browser: the room's colour, its
    // feature colour, or a paper (kept as it is)
    const pk=(r.accent && r.accent.side===side) ? (r.accent.wallpaper ? 'paper' : 'accent') : (r.accent2 && r.accent2.side===side) ? (r.accent2.wallpaper ? 'paper' : 'accent') : (r.paint ? 'body' : null);
    const put=(a, b, y0, y1)=>{ const A=Math.max(a, trimA), B=Math.min(b, L-trimB); if(B-A>0.02){ const m=panel(r, side, A, B, y0, y1, wm, 'in'); if(m && pk) m.userData.paint=pk; }
      minus(a, b, cov).forEach(([p, q])=>panel(r, side, p, q, y0, y1, wallMat, 'out')); };          // the outer half where no room is beyond
    const glass=(a, b, y0, y1, o)=>minus(a, b, lower).forEach(([p, q])=>{ const g=panel(r, side, p, q, y0, y1, glassMat, 'full'); if(o) Object.assign(g.userData, o); });   // drawn once, by the first room
    intervals(L, ops).forEach(([a,b])=>put(a, b, 0, WALL_H));                          // solid segments, full height
    ops.forEach(o=>{
      const a=o.c-o.w/2, b=o.c+o.w/2;
      if(o.type==='door'){ if(o.dh<WALL_H) put(a, b, o.dh, WALL_H);                     // lintel above door
        if(o.slide) glass(a, b, 0, o.dh, { passable:true }); }                          // sliding door: full-height glass to door height (walk-through opens it)
      else {
        if(o.sill>0)      put(a, b, 0, o.sill);                                        // wall below window
        if(o.head<WALL_H) put(a, b, o.head, WALL_H);                                   // wall above window
        glass(a, b, o.sill, o.head);                                                   // glass pane
      }
    });
  }
  // an outside corner: where neither side meeting there has a room beyond, a post closes the notch between the outer halves
  function cornerPosts(r){
    const near=(side, end)=>{ const L=(side==='T'||side==='B') ? r.w : r.h, a=end ? L-0.3 : 0, b=end ? L : 0.3; return covers(r, side, solid).some(([p, q])=>q>a && p<b); };
    [['T','L',r.x,r.y,0,0],['T','R',r.x+r.w,r.y,1,0],['B','L',r.x,r.y+r.h,0,1],['B','R',r.x+r.w,r.y+r.h,1,1]].forEach(([h, v, cx, cz, xe, ze])=>{
      if(near(h, xe) || near(v, ze)) return;
      shellBoxes.push(new THREE.Box3().setFromObject(addBox(HT, WALL_H, HT, ox(cx+(xe ? HT/2 : -HT/2)), WALL_H/2, oz(cz+(ze ? HT/2 : -HT/2)), wallMat,'cast'))); });
  }

  const RAIL_H=3.3;   // balcony parapet/railing height, ft
  rooms.forEach((r, ri)=>{
    addBox(r.w, 0.1, r.h, ox(r.x+r.w/2), -0.05, oz(r.y+r.h/2), floorMatFor(r.w,r.h)).userData.room=r.node;   // floor slab (wood-plank texture)
    if(r.rtype==='balcony'){
      // OPEN balcony: a low parapet + glass rail on its open sides, NOT full-height walls (you can see over it); where it
      // meets the home, the home's wall stands there instead
      ['T','B','L','R'].forEach(side=>{ const L=(side==='T'||side==='B')?r.w:r.h, home=covers(r, side, solid);
        intervals(L, r.ops.filter(o=>o.side===side && o.type==='door')).forEach(([a0,b0])=> minus(a0, b0, home).forEach(([a,b])=>{   // open where a door or sliding door steps out onto it
          panel(r, side, a, b, 0, RAIL_H*0.6, wallMat, 'full');       // solid low parapet
          panel(r, side, a, b, RAIL_H*0.6, RAIL_H, glassMat, 'full'); }));     // glass balustrade above it
      });
    } else {
      ['T','B','L','R'].forEach(side=> buildSide(r, side, ri));
      cornerPosts(r);
    }
  });
  // its columns, beams and walls that step out, in the room's paint (js/structure.js, PD 14 Dec 2026)
  // each a face of its room's walls, so a look repaints it with them (js/style3d.js roomLook finds them by their room)
  // (a beam is the ceiling's, never a wall face)
  if(window.SCStructure) try{ const made=[]; SCStructure.build3D(rooms, (...a)=>{ const m=addBox(...a); if(m){ m.userData.structure=true; made.push(m); } return m; }, ox, oz, r=>r.paint ? paintMat(r.paint) : wallMat, WALL_H);
    made.filter(m=>!m.userData.beam).forEach(m=>{ m.userData.paint='body'; faceMeshes.push(m); }); }catch(e){ console.warn('[3D] structure', e); }

  // ---- one seamless shell (PD, 13 Dec 2026: "the corner of the wall is basically breaking apart ... make the entire house in
  // one seam, across all the walls, or joints, corners"). Each room builds its half of each wall, so where rooms meet
  // unevenly (an opening as wide as the passage beyond it, a T-junction, a room a little short of its neighbour) a notch or
  // a step was left. The home's wall mass is worked out once: every room's edge widened by half a wall, less every room's
  // inside; an opening cuts it only as wide as the clear way through it (an opening is a way, not a wall end: it never
  // stops the walls beside it). What no piece built above covers is filled, in the paint of the room it faces.
  (function seamless(){
    const home=rooms.filter(r=>r.rtype!=='balcony'), xs=new Set(), zs=new Set(), q3=v=>Math.round(v*1000)/1000;
    rooms.forEach(r=>{ [r.x-HT, r.x+HT, r.x+r.w-HT, r.x+r.w+HT].forEach(v=>xs.add(q3(v))); [r.y-HT, r.y+HT, r.y+r.h-HT, r.y+r.h+HT].forEach(v=>zs.add(q3(v))); });
    const cuts=[];
    rooms.forEach(r=>r.ops.forEach(o=>{
      const H=o.side==='T'||o.side==='B', L=H ? r.w : r.h, start=H ? r.x : r.y, line=o.side==='T' ? r.y : o.side==='B' ? r.y+r.h : o.side==='L' ? r.x : r.x+r.w;
      (H ? xs : zs).add(q3(start+o.c-o.w/2)); (H ? xs : zs).add(q3(start+o.c+o.w/2));                    // the pieces above end there
      let a=Math.max(o.c-o.w/2, HT), b=Math.min(o.c+o.w/2, L-HT);
      rooms.forEach(q=>{ if(q===r) return; const os=OPP[o.side], ql=os==='T' ? q.y : os==='B' ? q.y+q.h : os==='L' ? q.x : q.x+q.w; if(Math.abs(ql-line)>TOL) return;
        const qa=(H ? q.x : q.y)-start+HT, qb=(H ? q.x+q.w : q.y+q.h)-start-HT; if(qb<=a || qa>=b) return; a=Math.max(a, qa); b=Math.min(b, qb); });
      if(b-a<0.05) return;
      (H ? xs : zs).add(q3(start+a)); (H ? xs : zs).add(q3(start+b));
      const solidY=o.type==='door' ? [[Math.min(o.dh||7, WALL_H), WALL_H]] : [[0, o.sill||0], [Math.min(o.head||WALL_H, WALL_H), WALL_H]];
      cuts.push({ box:H ? { x0:start+a, x1:start+b, z0:line-HT, z1:line+HT } : { x0:line-HT, x1:line+HT, z0:start+a, z1:start+b }, solidY });
    }));
    const X=[...xs].sort((p, q)=>p-q), Z=[...zs].sort((p, q)=>p-q), inR=(r, x, z, e)=>x>r.x-e && x<r.x+r.w+e && z>r.y-e && z<r.y+r.h+e;
    const minusY=(need, cov)=>{ let out=need; cov.forEach(([c, d])=>{ out=out.flatMap(([p, q])=>d<=p || c>=q ? [[p, q]] : [[p, Math.max(p, c)], [Math.min(q, d), q]].filter(([u, v])=>v-u>0.03)); }); return out; };
    const sideOf=(r, x, z)=>{ const d={ T:Math.abs(z-r.y), B:Math.abs(z-(r.y+r.h)), L:Math.abs(x-r.x), R:Math.abs(x-(r.x+r.w)) }; return Object.keys(d).sort((p, q)=>d[p]-d[q])[0]; };
    const matOf=(r, side)=>r.accent && r.accent.side===side ? (r.accent.wallpaper ? wallpaperMat(r.accent.col) : accentMat(r.accent.col)) : r.accent2 && r.accent2.side===side ? (r.accent2.wallpaper ? wallpaperMat(r.accent2.col) : accentMat(r.accent2.col)) : r.paint ? paintMat(r.paint) : wallMat;
    const fills=[];
    for(let i=0;i<X.length-1;i++) for(let j=0;j<Z.length-1;j++){
      const x0=X[i], x1=X[i+1], z0=Z[j], z1=Z[j+1]; if(x1-x0<0.004 || z1-z0<0.004) continue;
      const cx=(x0+x1)/2, cz=(z0+z1)/2;
      if(!home.some(r=>inR(r, cx, cz, HT)) || rooms.some(r=>inR(r, cx, cz, -HT))) continue;          // not wall: outside the home, or a room's inside
      const cut=cuts.find(k=>cx>k.box.x0 && cx<k.box.x1 && cz>k.box.z0 && cz<k.box.z1);
      const sx=ox(cx), sz=oz(cz), cov=shellBoxes.filter(b=>sx>b.min.x-0.002 && sx<b.max.x+0.002 && sz>b.min.z-0.002 && sz<b.max.z+0.002).map(b=>[b.min.y, b.max.y]);
      minusY(cut ? cut.solidY.filter(([p, q])=>q-p>0.03) : [[0, WALL_H]], cov).forEach(([p, q])=>fills.push({ x0, x1, z0, z1, p, q, cx, cz }));
    }
    // cells side by side at the same heights made one piece, then each laid in its room's paint, with its wall for the cut-away
    fills.sort((a, b)=>a.z0-b.z0 || a.p-b.p || a.q-b.q || a.x0-b.x0);
    const merged=[]; fills.forEach(f=>{ const m=merged[merged.length-1]; if(m && Math.abs(m.z0-f.z0)<1e-4 && Math.abs(m.z1-f.z1)<1e-4 && Math.abs(m.p-f.p)<1e-4 && Math.abs(m.q-f.q)<1e-4 && Math.abs(m.x1-f.x0)<1e-4){ m.x1=f.x1; m.cx=(m.x0+m.x1)/2; } else merged.push(Object.assign({}, f)); });
    let n=0;
    merged.forEach(f=>{ const cx=(f.x0+f.x1)/2, cz=(f.z0+f.z1)/2, own=home.find(r=>inR(r, cx, cz, 0)) || home.find(r=>inR(r, cx, cz, HT)), side=own ? sideOf(own, cx, cz) : 'T';
      const m=addBox(f.x1-f.x0, f.q-f.p, f.z1-f.z0, ox(cx), (f.p+f.q)/2, oz(cz), own ? matOf(own, side) : wallMat, 'cast');
      m.userData.shell=true; if(own){ m.userData.room=own.node; if(f.q-f.p>WALL_H*0.5){ m.userData.nrm=NRM[side]; wallMeshes.push(m); } } n++;
      // each face of it on a room's wall (the same plane, beside that wall's end) shows that wall's paint, and a look repaints it:
      // at an outside corner where a wall ends at an open way, the half wall past the room's edge was the other room's colour
      // (PD, 14 Dec 2026: a white strip down the corner of Living's papered wall by the passage)
      const faces=[['R', 'x', f.x0, -1], ['L', 'x', f.x1, 1], ['B', 'z', f.z0, -1], ['T', 'z', f.z1, 1]];
      faces.forEach(([s, ax, v, k])=>{ const r=home.find(q=>{ const plane=s==='R' ? q.x+q.w-HT : s==='L' ? q.x+HT : s==='B' ? q.y+q.h-HT : q.y+HT; if(Math.abs(plane-v)>0.003) return false;
          return ax==='x' ? f.z0>q.y-HT-0.003 && f.z1<q.y+q.h+HT+0.003 : f.x0>q.x-HT-0.003 && f.x1<q.x+q.w+HT+0.003; });
        if(!r) return; const mm=matOf(r, s);
        const t=0.004, w=ax==='x' ? t : f.x1-f.x0, d=ax==='x' ? f.z1-f.z0 : t, sx=ax==='x' ? v+k*t/2 : cx, sz=ax==='x' ? cz : v+k*t/2;
        const skin=addBox(w, f.q-f.p, d, ox(sx), (f.p+f.q)/2, oz(sz), mm, 'no'); skin.userData.shell=true; skin.userData.room=r.node; faceMeshes.push(skin);
        skin.userData.paint=(r.accent && r.accent.side===s) ? (r.accent.wallpaper ? 'paper' : 'accent') : (r.accent2 && r.accent2.side===s) ? (r.accent2.wallpaper ? 'paper' : 'accent') : (r.paint ? 'body' : null);
        if(f.q-f.p>WALL_H*0.5){ skin.userData.nrm=NRM[s]; wallMeshes.push(skin); } }); });
    scene.userData.shellFilled=n;
  })();

  // The 3D wall is WALL_T thick on the room's edge; the 2D plan draws it thinner and lays what stands against it there,
  // so here it sat about 26 mm into the wall, and a thin piece vanished in it: a TV's screen, the wall panel behind it
  // (PD, 14 Oct 2026). Each unit and piece is set out to the wall's face, along the wall it backs onto only (so a run
  // stays in line), and a piece on the wall clears the thin panels already there (a TV in front of its panel)
  // The back is read from the 2D footprint, not the 3D model: a loft or a top filler is modelled as its front only, so
  // measured by its model it would stay put while the full-depth wall units beside it moved, and the run would step
  // 26 mm (a loft's side panel stood proud of its shutters, 14 Oct 2026). From the footprint, everything on a wall moves
  // by the same amount and stays in line as the plan has it
  const BACK={0:'T',180:'B',270:'L',90:'R'}, FACE=WALL_T/2, bx=new THREE.Box3(), placedThin=[];
  const standOff=(grp, node, cx, cy, rot, dft, clearThin)=>{
    const side=BACK[((Math.round(rot)%360)+360)%360]; if(!side) return;
    const R=rooms.find(r=>cx>=r.x-0.1 && cx<=r.x+r.w+0.1 && cy>=r.y-0.1 && cy<=r.y+r.h+0.1); if(!R) return;
    const H=side==='T'||side==='B', dir=side==='T'||side==='L' ? 1 : -1;            // +1: the room is toward +z / +x from this wall
    let back2d;                                                                     // its back, ft in from the wall line, as the plan lays it
    if(dft) back2d = side==='T' ? cy-dft/2-R.y : side==='B' ? R.y+R.h-(cy+dft/2) : side==='L' ? cx-dft/2-R.x : R.x+R.w-(cx+dft/2);
    else { const b=node.getClientRect({ relativeTo:layer }); back2d = side==='T' ? b.y/FT-R.y : side==='B' ? R.y+R.h-(b.y+b.height)/FT : side==='L' ? b.x/FT-R.x : R.x+R.w-(b.x+b.width)/FT; }
    let pen=FACE-back2d;
    if(clearThin){ bx.setFromObject(grp);                                           // a piece on the wall: in front of the thin panels already there
      const wallAt=side==='T' ? oz(R.y)+FACE : side==='B' ? oz(R.y+R.h)-FACE : side==='L' ? ox(R.x)+FACE : ox(R.x+R.w)-FACE;
      placedThin.filter(t=>t.side===side && t.R===R).forEach(t=>{ const b=t.box;
        const over=H ? Math.min(b.max.x,bx.max.x)-Math.max(b.min.x,bx.min.x) : Math.min(b.max.z,bx.max.z)-Math.max(b.min.z,bx.min.z), up=Math.min(b.max.y,bx.max.y)-Math.max(b.min.y,bx.min.y);
        if(over>0.1 && up>0.1){ const front=H ? (dir>0 ? b.max.z : b.min.z) : (dir>0 ? b.max.x : b.min.x); pen=Math.max(pen, FACE-back2d+(front-wallAt)*dir); } }); }
    // more than that is not a piece against the wall; a piece (its centre in the room) may stand into the wall line by up
    // to half its depth, as a TV on its unit does (PD, 17 Oct 2026: most TVs not seen in the walkthrough, inside the wall)
    if(!(pen>0.001 && pen<(clearThin ? 0.6 : 0.45)) || back2d<(clearThin && dft ? -0.1-dft/2 : -0.1)) return;
    if(H) grp.position.z+=dir*pen; else grp.position.x+=dir*pen;
  };
  skus.forEach(s=>{
    const proto = SKUS[s.id] && SKUS[s.id].proto;
    if(!proto) return;
    const obj = proto.clone(true);
    // a TV shows its screen, dark and glossy: a Frame TV's model carries the art it shows when off, which read as a
    // painting, not a TV (PD, 17 Oct 2026: "put the TV ... which is missing")
    const tvMeta=(typeof SKU_META!=='undefined' ? SKU_META : {})[s.id]||{};
    if(tvMeta.c==='TV' || /(^|-)TV(-|$)/.test((tvMeta.hl||{}).code||'') || /^tv$|_tv_/.test(s.id||'')) try{ const tb=new THREE.Box3().setFromObject(obj), tw=tb.max.x-tb.min.x, td=tb.max.z-tb.min.z;
      const screen=new THREE.MeshStandardMaterial({ color:0x0c0e12, roughness:0.12, metalness:0.3 }); screen.userData.look='own';
      const scr=[]; obj.traverse(o=>{ if(!o.isMesh) return; const b=new THREE.Box3().setFromObject(o), w=b.max.x-b.min.x, d=b.max.z-b.min.z;
        if(w>tw*0.5 && d<td*0.2 && b.max.z>=tb.max.z-td*0.25){ o.material=screen; scr.push(b); } });
      // and the art laid on the screen's face (a Frame TV's picture in its own pieces: a dot stayed, 17 Oct 2026)
      if(scr.length) obj.traverse(o=>{ if(!o.isMesh || o.material===screen) return; const b=new THREE.Box3().setFromObject(o);
        if(scr.some(S=>b.min.x>=S.min.x-1e-3 && b.max.x<=S.max.x+1e-3 && b.min.y>=S.min.y-1e-3 && b.max.y<=S.max.y+1e-3 && b.min.z>=S.min.z-td*0.1)) o.visible=false; }); }catch(e){}
    const S=SKUS[s.id]||{}; obj.scale.set(S.unitX||S.unit||FT_PER_UNIT, S.unitY||S.unit||FT_PER_UNIT, S.unitZ||S.unit||FT_PER_UNIT);   // non-uniform for exact-footprint items (bed)
    obj.traverse(o=>{ if(o.isMesh){ o.castShadow=true; o.receiveShadow=true; } });
    const bb=new THREE.Box3().setFromObject(obj), c=bb.getCenter(new THREE.Vector3());
    obj.position.x -= c.x; obj.position.z -= c.z; obj.position.y -= bb.min.y;   // centre + sit on floor
    const grp=new THREE.Group(); grp.add(obj);
    grp.position.set(ox(s.cx), s.mount||0, oz(s.cy));   // mount>0 lifts a piece onto a unit (e.g. TV on its cabinet)
    // a ceiling fan hangs from the ceiling over it: a false ceiling's underside where there is one (js/hl_complete.js)
    const fx=window.HL_FIXTURE && HL_FIXTURE(s.id); if(fx && fx.mount==='ceiling' && window.HL_CEILING_AT) grp.position.y=HL_CEILING_AT(s.cx, s.cy, WALL_H)-(bb.max.y-bb.min.y);
    // an AC near the ceiling stays under the ceiling over it, a false ceiling's band too, by 150 mm, along its whole length
    // (7 Nov 2026: under the band at its middle, an end still ran up into a band that turned the corner)
    if(fx && fx.role==='acSplit' && window.HL_CEILING_AT){ const r=s.rot*Math.PI/180, hw=((SKUS[s.id]||{}).w||2.9)*0.48, ax=Math.cos(r), ay=Math.sin(r);
      const top=Math.min(...[-1, 0, 1].map(k=>HL_CEILING_AT(s.cx+ax*k*hw, s.cy+ay*k*hw, WALL_H)));
      grp.position.y=Math.min(grp.position.y, top-0.5-(bb.max.y-bb.min.y)); }
    grp.userData.node=s.node;
    grp.rotation.y = -THREE.MathUtils.degToRad(s.rot);
    scene.add(grp); s._grp=grp;
  });

  mods.forEach(m=>{
    const def = MODULES[m.modType]; if(!def) return;
    const grp = buildModule3D(def, m.wft, m.dft, m.hft, m.finish, m.grade, m);   // parametric, vertical position baked in; m: where it is and its brands (a sink's material, the counter's cut-out)
    grp.position.set(ox(m.cx), 0, oz(m.cy));
    grp.rotation.y = -THREE.MathUtils.degToRad(m.rot);
    grp.userData.node=m.node; scene.add(grp); m._grp=grp;
  });
  // a washroom's WC and shower area as its builder's sheet draws them, placeholders the vanity keeps clear of (js/hl_complete.js)
  if(window.HL_WASHROOM_3D) try{ HL_WASHROOM_3D(scene, ox, oz); }catch(e){ console.warn('[3d] washroom', e); }
  // a filler and a loft's closures (its side panels, top filler and base) are all face: each stands with its face on the
  // plane of the shutters it closes beside, its own loft's or the nearest unit's on the same wall (that unit's model's
  // front, its handles left out), wherever the plan's settling put it (PD, 4 Nov 2026: "the filler in the wardrobes is just
  // not aligning with the loft and the core wardrobe": a 50 mm filler stood 5 mm proud of the doors beside it)
  const faceOnly=d=>!!d && (d.d2==='hlfill' || !!d.closureOf || /^loftSide|^loftBase|^loftTopFiller/.test((d.hl||{}).role||''));
  const rotOf=m=>((Math.round(m.rot)%360)+360)%360;
  const frontOf=(grp, Hz, dir)=>{ let f=null; grp.updateMatrixWorld(true);
    grp.traverse(o=>{ if(!o.isMesh || !o.material || o.material.transparent || o.material.metalness>0.5) return; bx.setFromObject(o);
      const v=Hz ? (dir>0 ? bx.max.z : bx.min.z) : (dir>0 ? bx.max.x : bx.min.x); if(f==null || (dir>0 ? v>f : v<f)) f=v; });
    return f; };
  mods.forEach(m=>{ const d=MODULES[m.modType]; if(!m._grp || !faceOnly(d)) return; const side=BACK[rotOf(m)]; if(!side) return;
    const Hz=side==='T'||side==='B', dir=side==='T'||side==='L' ? 1 : -1, back=o=>(Hz ? o.cy : o.cx)-dir*(o.dft||0)/2, at=o=>Hz ? o.cx : o.cy;
    const mount=o=>{ const e=MODULES[o.modType]||{}; return [e.mountFt||e.baseFt||0, (e.mountFt||e.baseFt||0)+(o.hft||e.heightFt||0)]; };
    // (never a corner unit: its return arm stands out along the other run, so its front is not the run's face)
    const wall=o=>o!==m && o._grp && rotOf(o)===rotOf(m) && Math.abs(back(o)-back(m))<0.5 && !faceOnly(MODULES[o.modType]) && (MODULES[o.modType]||{}).d2==='hl' && !/orner/.test(((MODULES[o.modType]||{}).hl||{}).role||'');
    const gapTo=o=>Math.max(0, Math.abs(at(o)-at(m))-((o.wft||0)+(m.wft||0))/2);
    const [m0, m1]=mount(m), beside=o=>{ const [o0, o1]=mount(o); return Math.min(o1, m1)-Math.max(o0, m0)>0.2; };
    const ref=(d.closureOf && mods.filter(o=>wall(o) && o.modType===d.closureOf).sort((a,b)=>gapTo(a)-gapTo(b))[0])
      || mods.filter(o=>wall(o) && beside(o) && gapTo(o)<0.25).sort((a,b)=>gapTo(a)-gapTo(b))[0];
    if(!ref) return;
    const want=frontOf(ref._grp, Hz, dir), now=frontOf(m._grp, Hz, dir); if(want==null || now==null) return;
    const delta=want-now; if(Math.abs(delta)>0.001 && Math.abs(delta)<0.35){ if(Hz) m._grp.position.z+=delta; else m._grp.position.x+=delta; }
    // a filler drawn back to its neighbour's back, its face kept on the doors (PD, 23 Nov 2026: "The filler depth in the
    // wardrobes is also less than the wardrobe itself": made to the shutter line, 25 mm short of a handled wardrobe's depth,
    // it stood off the wall once its face was on the doors). The plan's footprint, the price and the cut list are SKU Creator's
    if(d.d2==='hlfill'){ const box=g=>new THREE.Box3().setFromObject(g), lo=b=>Hz ? b.min.z : b.min.x, hi=b=>Hz ? b.max.z : b.max.x;
      const rb=box(ref._grp), mb=box(m._grp), back=b=>dir>0 ? lo(b) : hi(b), face=b=>dir>0 ? hi(b) : lo(b);
      const gap=(back(mb)-back(rb))*dir, depth=Math.abs(face(mb)-back(mb));
      if(gap>0.005 && gap<0.3 && depth>0.01){ const f0=face(mb); m._grp.scale.z*=(depth+gap)/depth; m._grp.updateMatrixWorld(true);
        const d1=f0-face(box(m._grp)); if(Hz) m._grp.position.z+=d1; else m._grp.position.x+=d1; } } });
  // out of the wall: only what vanished in it, the thin wall panels, then the pieces (a TV), clear of those panels.
  // A cabinet stays where the plan lays it: its back a little into the wall never shows, while moving it broke the
  // plan's alignment at a corner (a corner unit's return stood 26 mm inside the unit on the next wall, 14 Oct 2026)
  mods.forEach(m=>{ if(!m._grp || !((m.dft||1)<0.25)) return; standOff(m._grp, m.node, m.cx, m.cy, m.rot, m.dft, false);
    const side=BACK[((Math.round(m.rot)%360)+360)%360], R=rooms.find(r=>m.cx>=r.x-0.1 && m.cx<=r.x+r.w+0.1 && m.cy>=r.y-0.1 && m.cy<=r.y+r.h+0.1);
    if(side && R) placedThin.push({ side, R, box:new THREE.Box3().setFromObject(m._grp) }); });
  // a piece's back from its model's depth: its 2D symbol is drawn deeper than a TV or a frame (half a foot), so read
  // from the plan it seemed 60 mm into the wall and stayed inside the 3D wall, behind any panel there
  skus.forEach(s=>{ if(!s._grp) return; const side=BACK[((Math.round(s.rot)%360)+360)%360]; bx.setFromObject(s._grp);
    const d=side ? (side==='T'||side==='B' ? bx.max.z-bx.min.z : bx.max.x-bx.min.x) : 0;
    standOff(s._grp, s.node, s.cx, s.cy, s.rot, d>0.01 ? d : null, true); });
  // a glass-front unit (an aluminium glass shutter, a glass front) stands with its back in the wall line like any
  // cabinet, which its glass shows: through it you saw the wall and its soft shadow, not the cabinet (PD, 18 Oct 2026:
  // the cabinet over the basin). Its back panel is brought out to the wall's face; the unit stays in line with its run
  mods.forEach(m=>{ const G=m._grp; if(!G) return; let glass=false; G.traverse(o=>{ const q=o.isMesh && [].concat(o.material)[0]; if(q && q.transparent && q.opacity<0.6) glass=true; }); if(!glass) return;
    const side=BACK[((Math.round(m.rot)%360)+360)%360], R=rooms.find(r=>m.cx>=r.x-0.1 && m.cx<=r.x+r.w+0.1 && m.cy>=r.y-0.1 && m.cy<=r.y+r.h+0.1), dft=m.dft||(MODULES[m.modType]||{}).depthFt;
    if(!side || !R || !dft) return;
    const back2d=side==='T' ? m.cy-dft/2-R.y : side==='B' ? R.y+R.h-(m.cy+dft/2) : side==='L' ? m.cx-dft/2-R.x : R.x+R.w-(m.cx+dft/2), pen=FACE-back2d+0.01;
    if(!(pen>0.005 && pen<0.4)) return;
    G.updateMatrixWorld(true); const inv=G.matrixWorld.clone().invert(), fw=new THREE.Vector3(0, 0, 1).applyQuaternion(G.quaternion).normalize(), all=new THREE.Box3();
    const local=o=>new THREE.Box3().setFromObject(o).applyMatrix4(inv); G.traverse(o=>{ if(o.isMesh) all.union(local(o)); });
    G.traverse(o=>{ if(!o.isMesh || !o.parent) return; const b=local(o);
      if(b.max.z-b.min.z>0.1 || b.min.z-all.min.z>0.04 || (b.max.x-b.min.x)*(b.max.y-b.min.y)<0.25*(all.max.x-all.min.x)*(all.max.y-all.min.y)) return;   // its back: thin, at the back, most of its face
      const w=o.getWorldPosition(new THREE.Vector3()).addScaledVector(fw, pen); o.position.copy(o.parent.worldToLocal(w)); }); });

  // ---- a kitchen's backsplash: on the wall behind each counter run, from the counter up to the underside of the wall
  // units over that wall (else 600 mm), cut down to the sill under a window. A kitchen style's backsplash where it names
  // one (js/kitchen_styles.js), else a tile dado matched to the kitchen's wall units (PD, 15 Nov 2026: "Can we also add a
  // tile dado specifically between where the kitchen base unit ends and where the wall cabinet at the bottom starts, and
  // the wall behind that space?"; drawn, not priced: no dado tile is in the catalogue yet). One tile over the whole kitchen
  // (PD, 11 Dec 2026: "We don't have unified tiling in the dado in some design"): every wall's dado in the kitchen's one
  // material, its style's backsplash where a counter in it names one, else the dado matched to its wall units ----
  const dadoOf=new Map();   // a kitchen room: its one dado material
  if(window.SCStyles) mods.forEach(m=>{
    const def=MODULES[m.modType]; if(!def || def.d2!=='hlslab') return; const FN=(typeof FINISHES!=='undefined' ? FINISHES : {}), f=FN[m.finish] || null;   // FINISHES is not on window
    const r=((Math.round(m.rot)%360)+360)%360, side=r===0 ? 'T' : r===180 ? 'B' : r===90 ? 'R' : r===270 ? 'L' : null; if(!side) return;
    const inR=(R, x)=>x.cx>=R.x-0.1 && x.cx<=R.x+R.w+0.1 && x.cy>=R.y-0.1 && x.cy<=R.y+R.h+0.1, room=rooms.find(R=>inR(R, m)); if(!room) return;
    if(!(f && f.splash) && room.rtype && room.rtype!=='kitchen') return;                              // a dado in a kitchen only (a utility's counter keeps its wall)
    const sideOfM=x=>{ const q=((Math.round(x.rot)%360)+360)%360; return q===0 ? 'T' : q===180 ? 'B' : q===90 ? 'R' : q===270 ? 'L' : null; };
    const H=side==='T'||side==='B', D=def.depthFt||2, L=m.wft||0, along=H ? m.cx-room.x : m.cy-room.y;
    const under=window.HL_TOP_UNDER ? HL_TOP_UNDER(m) : null, top=(under!=null ? under : (def.baseFt||0))+(def.heightFt||0), t=0.04;   // on the base units as they are made
    // into the corner where the next wall's counter turns it: that run's counter covers the corner, and the dado stopped at
    // this one's end, the paint showing in the corner between the two
    const len=H ? room.w : room.h, near=D+0.35, lowSide=H ? 'L' : 'T', highSide=H ? 'R' : 'B';
    const turns=sd=>mods.some(x=>{ const d=MODULES[x.modType]; if(!d || d.d2!=='hlslab' || !inR(room, x) || sideOfM(x)!==sd) return false;
      const xa=(H ? x.cy-room.y : x.cx-room.x), xl=(x.wft||0)/2; return side===(H ? 'T' : 'L') ? xa-xl<near : xa+xl>(H ? room.h : room.w)-near; });
    let a=along-L/2, b=along+L/2; if(a<near && turns(lowSide)) a=WALL_T/2; if(b>len-near && turns(highSide)) b=len-WALL_T/2;
    const walls=mods.filter(x=>{ const d=MODULES[x.modType]; return d && d.hl && d.hl.group==='Wall' && (d.mountFt||0)>top && sideOfM(x)===side && inR(room, x); });
    // up to the kitchen's wall-unit line on every wall (PD, 22 Nov 2026, Eaton Park A2: "The tile dado is missing in a small section
    // of this kitchen": a wall with no wall unit of its own, under the next wall's corner unit, stopped at 600 mm and showed paint)
    const allW=mods.filter(x=>{ const d=MODULES[x.modType]; return d && d.hl && d.hl.group==='Wall' && (d.mountFt||0)>top && inR(room, x); });
    const hMax=(walls.length ? Math.min(...walls.map(x=>MODULES[x.modType].mountFt)) : allW.length ? Math.min(...allW.map(x=>MODULES[x.modType].mountFt)) : top+600/304.8)-top;
    const wallFin=walls.map(x=>FN[x.finish]).find(F=>F && F.col);
    // on the wall's inner face (the 3D wall is WALL_T thick on the room's edge; the counter's back sits in it)
    const sx=side==='L' ? room.x+WALL_T/2+t/2 : room.x+room.w-WALL_T/2-t/2, sy=side==='T' ? room.y+WALL_T/2+t/2 : room.y+room.h-WALL_T/2-t/2;
    const cuts=room.ops.filter(o=>o.side===side && o.type==='window').map(o=>[o.c-o.w/2, o.c+o.w/2, Math.max(0, (o.sill||3)-top)]);
    const pts=[...new Set([a, b, ...cuts.flatMap(([p,q])=>[p,q]).filter(v=>v>a && v<b)])].sort((p,q)=>p-q);
    if(!dadoOf.has(room)){
      // the counters' style backsplash, the one most of the kitchen's counters name; else the wall units' commonest colour
      const tally=xs=>{ const n=new Map(); xs.filter(Boolean).forEach(x=>n.set(x, (n.get(x)||0)+1)); return [...n.entries()].sort((a, b)=>b[1]-a[1]).map(e=>e[0])[0]; };
      const slabs=mods.filter(x=>{ const d=MODULES[x.modType]; return d && d.d2==='hlslab' && inR(room, x); }).map(x=>FN[x.finish]).filter(Boolean);
      const sp=tally(slabs.map(F=>F.splash).filter(Boolean).map(v=>JSON.stringify(v))), st=tally(slabs.map(F=>F.style));
      const wcol=tally(allW.map(x=>(FN[x.finish]||{}).col));
      const c0=sp ? SCStyles.splashMat(JSON.parse(sp)) : SCStyles.dadoMat(wcol || (wallFin && wallFin.col), st || (f && f.style)), b0=c0 && c0.clone();
      if(b0) b0.userData=Object.assign({}, c0.userData, { dado:true });   // the look finds every piece of it (js/style3d.js); a copy, the shared one left as it is
      dadoOf.set(room, b0); }
    const base=dadoOf.get(room); if(!base) return; const tile=base.userData.tile, tX=base.userData.tileX||tile, tY=base.userData.tileY||tile;
    for(let i=0;i<pts.length-1;i++){
      const p=pts[i], q=pts[i+1], mid=(p+q)/2, cut=cuts.find(([u,v])=>mid>u && mid<v), h=Math.min(hMax, cut ? cut[2] : hMax), len=q-p; if(h<0.05 || len<0.05) continue;
      const mat=base.clone(); if(tile && base.map){ mat.map=base.map.clone(); mat.map.needsUpdate=true; mat.map.repeat.set(len/tX, h/tY); }
      addBox(H ? len : t, h, H ? t : len, ox(H ? room.x+mid : sx), top+h/2, oz(H ? sy : room.y+mid), mat, 'recv');
    }
  });

  // ---- a kitchen's skirting closed round its inside corners: each run's strip stops at its last unit, 84 mm short of the
  // next wall's strip, and the floor showed in the corner under the counter (PD, 16 Nov 2026: "There should also be no gaps,
  // especially in the corners of the base unit"). Where two strips on facing-in walls end within 200 mm of each other's
  // line, each is run on to meet the other, in its own material ----
  (function skirtingCorners(){
    const strips=[]; scene.updateMatrixWorld(true);
    scene.traverse(o=>{ if(!o.isMesh || !o.material || o.userData.cornerSkirt) return; const b=new THREE.Box3().setFromObject(o), h=b.max.y-b.min.y, dx=b.max.x-b.min.x, dz=b.max.z-b.min.z;
      if(b.min.y>0.07 || b.max.y>0.45 || h<0.13) return;                                                          // floor to about 100-130 mm
      const metal=o.userData.skirting || o.userData.plinthReturn || (o.material.metalness>0.5);
      if(!metal) return;
      let n=null; for(let p=o; p && !n; p=p.parent) n=p.userData && p.userData.node; const room=n && typeof roomOf==='function' ? roomOf(n) : null;
      if(!room || room.getAttr('rtype')!=='kitchen') return;                                                     // a kitchen's, both in one room
      o.userData._room=room;
      if(dz<=0.07 && dx>0.3) strips.push({ o, b, along:'x' }); else if(dx<=0.07 && dz>0.3) strips.push({ o, b, along:'z' }); });
    // a stretch another strip on that line already covers is left alone (two strips in one place flicker)
    const covered=(x0, x1, z0, z1)=>{ const alongX=(x1-x0)>(z1-z0), segs=strips.filter(t=>alongX ? t.along==='x' && t.b.min.z<z1 && t.b.max.z>z0 : t.along==='z' && t.b.min.x<x1 && t.b.max.x>x0)
        .map(t=>alongX ? [t.b.min.x, t.b.max.x] : [t.b.min.z, t.b.max.z]).sort((p,q)=>p[0]-q[0]); let need=alongX ? [x0, x1] : [z0, z1], at=need[0];
      for(const [a,b] of segs){ if(a>at+0.01) break; at=Math.max(at, b); } return at>=need[1]-0.01; };
    const reach=200/304.8, add=(m, x0, x1, z0, z1, y0, y1)=>{ if(x1-x0<0.004 || z1-z0<0.004 || covered(x0, x1, z0, z1)) return; const k=new THREE.Mesh(new THREE.BoxGeometry(x1-x0, y1-y0, z1-z0), m);
      k.position.set((x0+x1)/2, (y0+y1)/2, (z0+z1)/2); k.receiveShadow=true; k.userData.cornerSkirt=true; k.userData.skirting=true; scene.add(k); };
    strips.filter(s=>s.along==='x').forEach(A=>strips.filter(s=>s.along==='z').forEach(B=>{
      const xb=[B.b.min.x, B.b.max.x], za=[A.b.min.z, A.b.max.z], y0=Math.max(A.b.min.y, B.b.min.y), y1=Math.min(A.b.max.y, B.b.max.y);
      // A runs along x at za; B along z at xb. They meet where A's x reaches B's line and B's z reaches A's line
      const gapA = xb[1]<A.b.min.x ? A.b.min.x-xb[1] : xb[0]>A.b.max.x ? xb[0]-A.b.max.x : 0, gapB = za[1]<B.b.min.z ? B.b.min.z-za[1] : za[0]>B.b.max.z ? za[0]-B.b.max.z : 0;
      if(A.o.userData._room!==B.o.userData._room || gapA>reach || gapB>reach || (gapA<0.004 && gapB<0.004) || y1-y0<0.1) return;
      // only an inside corner: B's run stands on the side of A's line its strip ends toward
      if(gapA>=0.004){ if(xb[1]<A.b.min.x) add(A.o.material, xb[0], A.b.min.x, za[0], za[1], y0, y1); else add(A.o.material, A.b.max.x, xb[1], za[0], za[1], y0, y1); }
      if(gapB>=0.004){ if(za[1]<B.b.min.z) add(B.o.material, xb[0], xb[1], za[0], B.b.min.z, y0, y1); else add(B.o.material, xb[0], xb[1], B.b.max.z, za[1], y0, y1); } })); })();

  // ---- lofts closed to the ceiling (Frame and Shutter Loft CID V3) ----
  // A frame-and-shutter loft is a 100 mm front frame with its shutters, standing on the unit below: the wall, its side
  // panels and the ceiling make the rest of the box. The dollhouse has no ceiling, so it is drawn over every loft (and
  // its side panels and top filler), and the filler space from the frame top to the ceiling is closed with an 18 mm
  // strip in the shutter finish, flush with the shutters, wherever no Loft Top Filler unit is laid (until that SKU is
  // live; the cut list counts the same strip as the ceiling filler).
  (function loftsToCeiling(){
    const MMF=304.8, T=18/MMF, roleOf=d=>(d && d.hl && d.hl.role)||'';
    const isLoft=d=>/^loft|Loft$/.test(roleOf(d)) && !d.closureOf && !/^loft(Side|Base|TopFiller)/.test(roleOf(d));
    const placed=mods.map(m=>({ m, d:MODULES[m.modType] })).filter(x=>x.d);
    const turned=m=>((Math.round(m.rot)%180)+180)%180!==0;
    const rect=(m,d)=>{ const w=m.wft||d.wFt, dp=m.dft||d.depthFt, t=turned(m); return { x0:m.cx-(t?dp:w)/2, x1:m.cx+(t?dp:w)/2, z0:m.cy-(t?w:dp)/2, z1:m.cy+(t?w:dp)/2 }; };
    const over=(a,b)=>Math.min(a.x1,b.x1)-Math.max(a.x0,b.x0)>0.05 && Math.min(a.z1,b.z1)-Math.max(a.z0,b.z0)>0.01;
    const capMat=new THREE.MeshStandardMaterial({color:0xf4f2ee, roughness:0.95}); capMat.envMapIntensity=0.6;
    // the ceiling over a unit: under a false ceiling its underside, which the joinery stops at (PD, 14 Dec 2026: "The false
    // ceiling needs to be built correctly, and the wardrobe needs to be below it"; js/hl_complete.js HL_JOINERY_CEIL)
    const ceilOf=m=>{ if(!window.HL_JOINERY_CEIL || typeof layer==='undefined') return WALL_H; const F=typeof FT==='number' ? FT : 26;
      const r=layer.find('.room').find(q=>m.cx*F>=q.x() && m.cx*F<=q.x()+q.width() && m.cy*F>=q.y() && m.cy*F<=q.y()+q.height());
      return r ? Math.min(WALL_H, HL_JOINERY_CEIL(r)) : WALL_H; };
    // the loft's own shutter material: its largest flat panel
    const shutterMat=m=>{ let best=null, area=0;
      // (its finish, never the black plane that draws the shutters' joints, 'reveals': PD, 13 Dec 2026, "at the top, the filler
      // is black for some reason")
      let fin=null; if(m._grp) m._grp.traverse(o=>{ if(!fin && o.isMesh && o.material && !Array.isArray(o.material) && o.material.userData && o.material.userData.fin) fin=o.material; });
      if(fin) return fin;
      if(m._grp) m._grp.traverse(o=>{ if(!o.isMesh || !o.geometry || o.name==='reveals' || (o.material && o.material.color && o.material.color.getHex()===0)) return; o.geometry.computeBoundingBox(); const s=o.geometry.boundingBox.getSize(new THREE.Vector3()).multiply(o.scale);
        const dims=[Math.abs(s.x),Math.abs(s.y),Math.abs(s.z)].sort((p,q)=>p-q), a=dims[1]*dims[2]; if(a>area){ area=a; best=o.material; } });
      return best || new THREE.MeshStandardMaterial({ color:new THREE.Color(((window.FINISHES||{})[m.finish]||{}).col || '#eceef0'), roughness:0.6 }); };
    placed.forEach(({m,d})=>{
      const role=roleOf(d); if(!(isLoft(d) || /^loftSide|^loftTopFiller/.test(role))) return;
      const R=rect(m,d);
      // the ceiling over it, 3 mm inside the footprint: flush with the panels' faces, its edge flickered through them
      // (a loft that can't be made down to it from where it sits, and its closures, go to the slab: js/hl_catalogue.js HL_LOFT_CEIL)
      const CEIL=(()=>{ const c=ceilOf(m); if(c>=WALL_H-1e-6) return WALL_H; const L=(d.closureOf && MODULES[d.closureOf]) || d;
        return (c-(L.mountFt||0))*MMF>=((((L.sizes||{}).h)||{}).min||400)-0.5 ? c : WALL_H; })();
      addBox(R.x1-R.x0-0.02, 0.03, R.z1-R.z0-0.02, ox((R.x0+R.x1)/2), CEIL-0.015, oz((R.z0+R.z1)/2), capMat, 'no');
      if(!isLoft(d)) return;
      const frameTop=(d.mountFt||0)+(m.hft||d.heightFt)-100/MMF, gap=CEIL-frameTop;
      if(gap<25/MMF || placed.some(x=>roleOf(x.d)==='loftTopFiller' && over(rect(x.m,x.d), R))) return;
      // between its side panels: they run up to the ceiling at the ends of the run
      const t=turned(m); let lo=t?R.z0:R.x0, hi=t?R.z1:R.x1;
      placed.filter(x=>/^loftSide/.test(roleOf(x.d)) && over(rect(x.m,x.d), R)).forEach(x=>{ const P=rect(x.m,x.d), plo=t?P.z0:P.x0, phi=t?P.z1:P.x1;
        if(plo<=lo+0.05) lo=Math.max(lo, phi); else if(phi>=hi-0.05) hi=Math.min(hi, plo); });
      if(hi-lo<0.1) return;
      const r=m.rot*Math.PI/180, fx=-Math.sin(r), fz=Math.cos(r), off=(m.dft||d.depthFt)/2-T/2, w=hi-lo, mid=(lo+hi)/2;
      const cx=(t?m.cx:mid)+fx*off, cz=(t?mid:m.cy)+fz*off;
      const strip=addBox(t?T:w, gap, t?w:T, ox(cx), frameTop+gap/2, oz(cz), shutterMat(m), 'cast');
      strip.userData.loftFiller=true;
      // and round an open end (PD, 13 Dec 2026: "the top filler is missing on the sides"): where no loft carries on in line
      // and no side panel stands, the strip turns the corner and closes the side up to the ceiling, the loft's depth
      const dp=m.dft||d.depthFt, ends=[[lo, t?R.z0:R.x0], [hi, t?R.z1:R.x1]];
      ends.forEach(([e, edge], i)=>{ if(Math.abs(e-edge)>0.05) return;                                       // a side panel took this end
        const along=x=>{ const P=rect(x.m, x.d); return t ? [P.z0, P.z1, P.x0, P.x1] : [P.x0, P.x1, P.z0, P.z1]; }, me=along({ m, d });
        const goesOn=placed.some(x=>x.m!==m && (isLoft(x.d) || /^loftSide|^loftTopFiller/.test(roleOf(x.d))) && (()=>{ const P=along(x);
          return Math.min(P[3], me[3])-Math.max(P[2], me[2])>0.1 && (i ? Math.abs(P[0]-e)<0.05 || (P[0]<e && P[1]>e) : Math.abs(P[1]-e)<0.05 || (P[0]<e && P[1]>e)); })());
        if(goesOn) return;
        const at=i ? e-T/2 : e+T/2, sx=t?m.cx:at, sz=t?at:m.cy;
        const side=addBox(t?dp:T, gap, t?T:dp, ox(sx), frameTop+gap/2, oz(sz), shutterMat(m), 'cast');
        side.userData.loftFiller=true; });
    });
  })();

  // (a feature wallpaper behind every bed, crockery unit and display unit was drawn here as a free prop, not in the quote:
  // one brown damask paper in every bedroom over the room's own feature wall, its accent paint showing round it. PD, 14 Nov
  // 2026: "It is again showing the same wallpaper everywhere ... there is also blue paint behind the wallpaper, which again
  // doesn't make any sense". A wall shows only what the design puts on it: buildSide above draws the room's paint, its
  // accent paint or its wallpaper, each priced)

  rugs.forEach(rz=>{
    const m=new THREE.MeshStandardMaterial({color:new THREE.Color(rz.col), roughness:0.98});
    const b=new THREE.Mesh(new THREE.BoxGeometry(rz.w, 0.05, rz.d), m);
    b.position.set(ox(rz.cx), 0.03, oz(rz.cy)); b.rotation.y=-THREE.MathUtils.degToRad(rz.rot); b.receiveShadow=true;
    b.userData.temp=true; scene.add(b);
  });

  const cam=new THREE.PerspectiveCamera(42, (v3_container.clientWidth||1)/(v3_container.clientHeight||1), 0.1, 4000);
  cam.position.set(span*0.55, span*1.5, span*0.9);   // high dollhouse angle, looks down into the room
  const controls=new THREE.OrbitControls(cam, v3_renderer.domElement);
  controls.target.set(0,0,0); controls.enableDamping=true; controls.dampingFactor=0.09;
  controls.maxPolarAngle=Math.PI*0.492;   // stay above the floor
  controls.minDistance=span*0.35; controls.maxDistance=span*4;
  controls.update();

  v3_scene=scene; v3_cam=cam; v3_controls=controls;
}
// ---- offscreen snapshots for the quotation: one dollhouse hero + a few angled per-room shots ----
function _layoutCenter(){
  let a=Infinity,b=-Infinity,c=Infinity,d=-Infinity;
  layer.find('.room').forEach(r=>{ const x=r.x()/FT,y=r.y()/FT,w=r.width()/FT,h=r.height()/FT;
    a=Math.min(a,x); b=Math.max(b,x+w); c=Math.min(c,y); d=Math.max(d,y+h); });
  if(a===Infinity){ a=0;b=12;c=0;d=12; }
  return {ctrX:(a+b)/2, ctrZ:(c+d)/2, span:Math.max(b-a,d-c,8)};
}
// returns { hero:dataURL, 'Kitchen':dataURL, ... } — safe to call from 2D or 3D. Renders to the buffer
// (which stays valid even while the canvas is hidden) and reads it back as JPEG data URLs.
// the rooms the quotation, the email and the presentation show, by what they are, whatever the plan calls them (a
// traced plan says "Kitchen-1", "M.. Bedroom"): every main room with something in it (PD, 18 Oct 2026): the living and
// a separate dining room, the kitchen, every bedroom (the master first; a wardrobe alone is enough, the bed need not be in
// the quote), the dressing room, the study, the foyer and the puja room. Bathrooms, balconies and the utility are not
// shot. A room in parts shows its biggest part. [{ key: its label, cap, room }]
function quoteRooms(){
  const rooms=layer.find('.room'), area=r=>r.width()*r.height(), lab=r=>r.getAttr('roomLabel')||'', t=r=>r.getAttr('rtype')||'';
  const has=(r, f)=>layer.find('.modular').some(g=>roomOf(g)===r && f(g)) || layer.find('.sku').some(n=>!n.getAttr('prop') && roomOf(n)===r && f(n));
  const furnished=r=>has(r, ()=>true), biggest=list=>list.slice().sort((a,b)=>area(b)-area(a))[0];
  const named=r=>lab(r).replace(/[-_]+/g, ' ').replace(/\.+/g, '.').replace(/\s+/g, ' ').trim();
  const out=[], seen=new Set(), add=(r, cap)=>{ if(!r || seen.has(lab(r))) return; seen.add(lab(r)); out.push({ key:lab(r), cap, room:r }); };
  const lived=rooms.filter(r=>t(r)==='living' && furnished(r)), dining=rooms.filter(r=>t(r)==='dining' && furnished(r)), living=biggest(lived);
  add(living, dining.length ? 'The living room' : 'Living & dining');
  dining.concat(lived.filter(r=>r!==living)).forEach(r=>add(r, t(r)==='dining' || /dining/i.test(lab(r)) ? 'The dining room' : named(r)));
  add(biggest(rooms.filter(r=>t(r)==='kitchen' && furnished(r))), 'The kitchen');
  const beds=rooms.filter(r=>t(r)==='bed' && furnished(r));
  const master=beds.find(r=>/^m\b|^m\.|master/i.test(lab(r))) || biggest(beds.filter(r=>has(r, n=>isBedSku(n.getAttr('skuId'))))) || biggest(beds);
  add(master, 'The master bedroom');
  beds.filter(r=>r!==master).sort((a,b)=>lab(a).localeCompare(lab(b))).forEach(r=>add(r, named(r)));
  rooms.filter(r=>t(r)==='dress' && furnished(r)).forEach((r, i)=>add(r, i ? named(r) : 'The dressing room'));
  rooms.filter(r=>['study','foyer','vestibule','puja'].includes(t(r)) && furnished(r)).sort((a,b)=>area(b)-area(a)).forEach(r=>add(r, named(r)));
  return out;
}
window.quoteRooms = quoteRooms;
// a room from above, at an angle, from its least crowded side, with the walls and the high cabinets between the camera
// and the room cut away: everything in it in view (a full-height wall in front made the old shot a grey blank)
function roomShot(room, cam){
  const { ctrX, ctrZ }=_layoutCenter(), x=room.x()/FT, y=room.y()/FT, w=room.width()/FT, h=room.height()/FT, kc={ x:x+w/2-ctrX, z:y+h/2-ctrZ };
  const occ={ T:0, B:0, L:0, R:0 };
  layer.find('.modular').filter(g=>roomOf(g)===room).forEach(g=>{ const s=modSide(g); occ[s]+=g.getAttr('wft')||0; });
  layer.find('.sku').filter(n=>!n.getAttr('prop') && roomOf(n)===room && ((SKUS[n.getAttr('skuId')]||{}).h||0)>4).forEach(n=>{ const b=n.getClientRect({ relativeTo:layer }), cx=(b.x+b.width/2)/FT-x, cy=(b.y+b.height/2)/FT-y, d={ T:cy, B:h-cy, L:cx, R:w-cx }, s=Object.keys(d).sort((p,q)=>d[p]-d[q])[0]; if(d[s]<2.5) occ[s]+=Math.max(b.width,b.height)/FT; });
  const long=s=>(s==='T'||s==='B') ? w>=h : h>w, side=Object.keys(occ).sort((p,q)=>(occ[p]-occ[q]) || (long(q)-long(p)))[0];
  const N={ T:[0,-1], B:[0,1], L:[-1,0], R:[1,0] }[side], half=(N[0] ? w : h)/2, span=Math.max(w,h);
  const D=span*0.55+6, eye=new THREE.Vector3(kc.x+N[0]*D, Math.max(15, span*0.8+6), kc.z+N[1]*D);
  const hidden=[], box=new THREE.Box3(), c=new THREE.Vector3(), walls=v3_scene.userData.walls||[];
  const near=(along, across, lo, reach)=>along>lo && along<D+2 && across<reach;
  walls.forEach(m=>{ if(!m.visible) return; box.setFromObject(m); box.getCenter(c); const dx=c.x-kc.x, dz=c.z-kc.z;
    if(near(dx*N[0]+dz*N[1], Math.abs(dx*N[1]-dz*N[0]), half*0.4, span*0.9+3)){ m.visible=false; hidden.push(m); } });
  v3_scene.children.forEach(o=>{ if(!o.visible || !(o.isGroup || o.isMesh) || walls.includes(o)) return; box.setFromObject(o); if(box.isEmpty()) return; box.getCenter(c);
    const dx=c.x-kc.x, dz=c.z-kc.z, along=dx*N[0]+dz*N[1], across=Math.abs(dx*N[1]-dz*N[0]);
    if((box.min.y>3 && box.max.y<WALL_H+0.5 && near(along, across, -half*0.1, (N[0] ? h : w)/2+1.5))   // hung high on the camera's half
      || (box.max.y-box.min.y>0.5 && near(along, across, half-0.8, span*0.9+3))){ o.visible=false; hidden.push(o); } });   // on the near wall (its wallpaper) or past it; floors and rugs stay
  cam.fov=50; cam.position.copy(eye); cam.lookAt(new THREE.Vector3(kc.x, 1.5, kc.z)); cam.updateProjectionMatrix();
  return ()=>hidden.forEach(m=>m.visible=true);
}
// the same design, the same pictures: the quotation, the presentation and the email share one capture while nothing in
// the 3D view has changed (units, pieces, rooms, their finishes and services, doors and windows), for ten minutes
let _shots=null;
const _shotKey=()=>JSON.stringify([layer.find('.modular').map(g=>[g.getAttr('modType'), g.x(), g.y(), g.rotation(), g.getAttr('wft'), g.getAttr('dft'), g.getAttr('hft'), g.getAttr('mountFt'), g.getAttr('finish'), g.getAttr('grade'), g.getAttr('internals')]),
  layer.find('.sku').map(n=>[n.getAttr('skuId'), n.x(), n.y(), n.rotation(), n.getAttr('mountFt')]), layer.find('.rug').map(g=>[g.x(), g.y(), g.getAttr('rugCol')]),
  layer.find('.room').map(r=>[r.getAttr('roomLabel'), r.x(), r.y(), r.width(), r.height(), r.getAttr('paint'), r.getAttr('hlPaint'), r.getAttr('accent'), r.getAttr('services'), r.getAttr('ceilingSku'), r.getAttr('glassPanel'),
    (r.openings||[]).map(o=>[o.getAttr('side'), o.getAttr('off'), o.getAttr('wpx'), o.getAttr('openType')])])]);
function captureQuoteRenders(){
  let key=null;
  try{ key=_shotKey(); if(_shots && _shots.key===key && Date.now()-_shots.at<600000) return Object.assign({}, _shots.shots); }catch(e){ key=null; }
  const out=_captureQuoteRenders();
  if(key && out && out.hero) _shots={ key, at:Date.now(), shots:Object.assign({}, out) };
  return out;
}
function _captureQuoteRenders(){
  try{
    if(!layer.find('.room').length) return {};
    ensure3D();
    const rebuilt = !v3_scene;
    if(rebuilt) build3DScene();
    if(!v3_scene) return {};
    (v3_scene.userData.walls||[]).forEach(m=>m.visible=true);   // quote renders show full walls, but for the room shots' cutaway
    // 2400 x 1500 whatever the screen: sharp full screen in the presentation (a 2560 px display, a retina laptop) and in
    // print; a room about 0.3 to 0.5 MB as a JPEG (PD, 18 Oct 2026: images of sufficient quality in the presentation)
    const CW=2400, CH=1500, pr=v3_renderer.getPixelRatio();
    const prev=new THREE.Vector2(); v3_renderer.getSize(prev);
    v3_renderer.setPixelRatio(1); v3_renderer.setSize(CW,CH,false);
    const cam=new THREE.PerspectiveCamera(40, CW/CH, 0.1, 6000);
    const {span}=_layoutCenter();
    const shots={};
    const shot=key=>{ v3_renderer.render(v3_scene,cam); shots[key]=v3_renderer.domElement.toDataURL('image/jpeg',0.9); };
    // hero: the whole home from a steep dollhouse angle, looking into the rooms
    cam.fov=40; cam.position.set(span*0.18, span*1.05, span*0.62); cam.lookAt(0, -2, span*0.02); cam.updateProjectionMatrix(); shot('hero');
    // each room it shows, from above with the near walls cut away (quoteRooms)
    const list=quoteRooms();
    list.forEach(({ key, room })=>{ const back=roomShot(room, cam); try{ shot(key); } finally { back(); } });
    shots.__rooms=list.map(({ key, cap })=>({ key, cap }));
    v3_renderer.setPixelRatio(pr); v3_renderer.setSize(prev.x||300, prev.y||300, false);
    if(rebuilt) disposeScene();   // built only for capture; drop it so live 3D rebuilds cleanly next time
    return shots;
  }catch(e){ console.warn('render capture failed', e); return {}; }
}
window.captureQuoteRenders = captureQuoteRenders;

// SketchUp-style cutaway: when the view tilts down to look horizontally INTO the home (not top/isometric),
// hide the walls whose outer face points at the camera, so you can see into the rooms.
function cullWalls(){
  if(!v3_scene||!v3_cam) return;
  const walls=v3_scene.userData.walls; if(!walls||!walls.length) return;
  const polar=v3_controls?v3_controls.getPolarAngle():0;   // 0 = top-down, ~1.55 = horizontal
  const cut = polar>1.0;                                    // only cut away on a fairly horizontal, into-the-room view
  const cam=v3_cam.position, d=new THREE.Vector3();
  for(const m of walls){
    if(!cut){ m.visible=true; continue; }
    d.copy(cam).sub(m.position);
    m.visible = m.userData.nrm.dot(d) <= 0;                 // outer face toward camera -> it's between us and the interior -> hide
  }
}
function loop3D(){ v3_raf=requestAnimationFrame(loop3D); if(v3_controls) v3_controls.update(); cullWalls(); if(v3_renderer&&v3_scene&&v3_cam) v3_renderer.render(v3_scene,v3_cam); }

let v3_wrapW=0;
function enter3D(){
  ensure3D();
  const app=document.querySelector('.ed-app'), wrap=document.getElementById('stageWrap');
  v3_wrapW=wrap ? wrap.clientWidth : 0; if(app) app.classList.add('v3-on');   // the furniture panel floats over the view (js/finder.js)
  v3_container.style.display='block';
  document.getElementById('cvstage').style.display='none';
  const zb=document.querySelector('.ed-zoombar'); if(zb) zb.style.display='none';
  resize3D();
  disposeScene();
  build3DScene();
  resize3D();
  if(!v3_raf) loop3D();
}
function exit3D(){
  if(v3_raf){ cancelAnimationFrame(v3_raf); v3_raf=null; }
  if(v3_container) v3_container.style.display='none';
  document.getElementById('cvstage').style.display='';
  const zb=document.querySelector('.ed-zoombar'); if(zb) zb.style.display='';
  disposeScene();
  const app=document.querySelector('.ed-app'), wrap=document.getElementById('stageWrap'); if(app) app.classList.remove('v3-on');
  // the plan's box is what it was unless the panel was opened or closed in 3D: then the plan is fitted to its new width
  if(typeof resize==='function' && wrap){ resize(); if(wrap.clientWidth!==v3_wrapW && typeof zoomFit==='function') zoomFit(); }
}
function setView(mode){
  const b2=document.getElementById('v2d'), b3=document.getElementById('v3d');
  if(mode==='3d'){ if(b3)b3.classList.add('on'); if(b2)b2.classList.remove('on'); enter3D(); }
  else { if(b2)b2.classList.add('on'); if(b3)b3.classList.remove('on'); exit3D(); }
}
window.addEventListener('resize', resize3D);
