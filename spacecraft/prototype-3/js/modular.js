/* ===================== SpaceCraft Canvas — modular kit =====================
   HomeLane's real product is modular furniture, so these units are GENERATED
   from a config (not sourced models): parametric carcass + shutters + counter,
   drawn in 2D (Konva) and 3D (Three.js) from the same spec. Finish sets the
   look; material tier sets the price (the budget-reconciliation lever).
   Exposes globals used by editor.js and view3d.js. Loaded before editor.js. */

// ---- finishes: shutter look (css colour for 2D, hex for 3D). glassTint = glass colour for alu-glass fronts ----
const FINISHES = {
  white:    { n:"White laminate",  col:"#eceef0", edge:"#c8ccd1", col3:0xeceef0, glassTint:"rgba(150,185,205,0.42)", glass3:0x8fb4c8 },
  acrylic:  { n:"Ivory acrylic",   col:"#f5f2ec", edge:"#d9d3c6", col3:0xf5f2ec, glassTint:"rgba(150,185,205,0.42)", glass3:0x8fb4c8 },
  oak:      { n:"Warm oak",        col:"#c9a36b", edge:"#a9854f", col3:0xc9a36b, glassTint:"rgba(150,185,205,0.42)", glass3:0x8fb4c8 },
  walnut:   { n:"Walnut wood",     col:"#6e4a30", edge:"#4a3120", col3:0x6e4a30, glassTint:"rgba(150,185,205,0.42)", glass3:0x8fb4c8 },
  sage:     { n:"Sage matte",      col:"#8a9a86", edge:"#6d7c69", col3:0x8a9a86, glassTint:"rgba(150,185,205,0.42)", glass3:0x8fb4c8 },
  blue:     { n:"Celestial blue",  col:"#3f5772", edge:"#2c3f55", col3:0x3f5772, glassTint:"rgba(120,160,200,0.5)",  glass3:0x3f6fa0 },
  graphite: { n:"Graphite acrylic",col:"#40444c", edge:"#2e3138", col3:0x40444c, glassTint:"rgba(120,95,60,0.5)",   glass3:0x6b5533 },
};
const FINISH_ORDER = ["white","acrylic","oak","walnut","sage","blue","graphite"];
// aluminium-glass front shows only at higher grades (it's the premium/showpiece treatment)
function isGlass(def, grade){ return !!(def && def.glassCapable) && (grade==='premium' || grade==='luxe'); }

// ---- material tiers: the price (and quality) lever for reconciliation ----
const TIERS = {
  premium:  { n:"HD ply · soft-close", mult:1.0 },
  standard: { n:"MR ply · standard",   mult:0.80 },
};

// ---- module catalogue ----
// kind: 'run' = length-parametric (price/ft), 'unit'/'appliance' = fixed footprint (flat price)
// d2 = how it draws; depthFt/heightFt = footprint + height; mountFt/baseFt = vertical offset in 3D
const MODULES = {
  kBaseRun:   { n:"Kitchen base + counter", room:"Kitchen", kind:"run",  d2:"counterCab", depthFt:2.0, heightFt:3.0, lenFt:8, minLenFt:2, shutterFt:1.7, pricePerFt:14000, counter:true, finish:"white" },
  kWallRun:   { n:"Wall cabinets",          room:"Kitchen", kind:"run",  d2:"cab",        depthFt:1.2, heightFt:2.4, mountFt:4.6, lenFt:6, minLenFt:2, shutterFt:1.5, pricePerFt:8000,  finish:"white" },
  tallOven:   { n:"Oven + microwave tower", room:"Kitchen", kind:"unit", d2:"tower",      depthFt:2.0, heightFt:7.0, wFt:2.0, price:68000, shutterFt:2.0, finish:"graphite" },
  crockery:   { n:"Crockery unit",          room:"Kitchen", kind:"unit", d2:"crockery",   depthFt:1.6, heightFt:7.0, wFt:3.0, price:52000, shutterFt:1.5, glassCapable:true, finish:"oak" },
  glassDisplay:{n:"Aluminium-glass display",room:"Living",  kind:"unit", d2:"crockery",   depthFt:1.4, heightFt:7.0, wFt:3.2, price:64000, shutterFt:1.6, glassCapable:true, finish:"graphite" },
  hob:        { n:"Cooktop / hob",          room:"Kitchen", kind:"appliance", d2:"hob",   depthFt:1.8, heightFt:0.1, wFt:2.5, price:18000, baseFt:3.05 },
  sink:       { n:"Sink",                   room:"Kitchen", kind:"appliance", d2:"sink",  depthFt:1.6, heightFt:0.1, wFt:2.7, price:14000, baseFt:3.05 },
  chimney:    { n:"Chimney",                room:"Kitchen", kind:"appliance", d2:"chimney",depthFt:1.4, heightFt:1.5, wFt:2.5, price:24000, mountFt:5.0 },
  wardrobeRun:{ n:"Wardrobe",               room:"Bedroom", kind:"run",  d2:"wardrobe",   depthFt:2.0, heightFt:7.0, lenFt:6, minLenFt:3, shutterFt:1.6, pricePerFt:13000, finish:"oak" },
  tvCabinet:  { n:"TV cabinet",             room:"Living",  kind:"unit", d2:"tv",         depthFt:1.6, heightFt:1.8, wFt:6.0, price:42000, shutterFt:2.0, finish:"graphite" },
  dresser:    { n:"Dresser + mirror",       room:"Bedroom", kind:"unit", d2:"dresser",    depthFt:1.5, heightFt:4.0, wFt:3.5, price:38000, shutterFt:1.5, finish:"oak" },
  vanity:     { n:"Bathroom vanity",        room:"Toilet",  kind:"unit", d2:"counterCab", depthFt:1.5, heightFt:2.8, wFt:2.5, price:26000, shutterFt:1.3, counter:true, finish:"white" },
  studyDesk:  { n:"Study desk unit",        room:"Bedroom", kind:"unit", d2:"tv",         depthFt:2.0, heightFt:2.5, wFt:4.0, price:34000, shutterFt:1.6, finish:"oak" },
  shoeCabinet:{ n:"Foyer shoe cabinet",     room:"Foyer",   kind:"unit", d2:"cab",        depthFt:1.2, heightFt:3.5, wFt:3.0, price:22000, shutterFt:1.4, finish:"walnut" },
  poojaUnit:  { n:"Pooja unit",             room:"Living",  kind:"unit", d2:"crockery",   depthFt:1.2, heightFt:5.0, wFt:2.5, price:36000, shutterFt:1.25, finish:"oak" },
};
const MOD_ORDER = ["kBaseRun","kWallRun","tallOven","crockery","glassDisplay","hob","sink","chimney","wardrobeRun","tvCabinet","dresser","vanity","studyDesk","shoeCabinet","poojaUnit"];

function modPrice(def, lenFt, tier){
  const base = def.pricePerFt ? def.pricePerFt*lenFt : def.price;
  return Math.round(base * (TIERS[tier]||TIERS.premium).mult);
}

// aluminium-glass front (2D top view): black profile frame + tinted/fluted glass bays + slim handles
function drawAluGlass2D(g, def, Lpx, Dpx, f){
  g.destroyChildren();
  g.add(new Konva.Rect({x:0,y:0,width:Lpx,height:Dpx,fill:"#23252b",stroke:"#111318",strokeWidth:1.6,cornerRadius:1}));
  const n=Math.max(2,Math.round((Lpx/FT)/(def.shutterFt||1.6))), pad=3.5;
  for(let i=0;i<n;i++){ const x0=Lpx*i/n+pad, w=Lpx/n-pad*2;
    g.add(new Konva.Rect({x:x0,y:pad,width:w,height:Dpx-pad*2,fill:f.glassTint||"rgba(150,185,205,0.45)",stroke:"#3a3d44",strokeWidth:1}));
    for(let k=1;k<4;k++){ const fx=x0+w*k/4; g.add(new Konva.Line({points:[fx,pad+1,fx,Dpx-pad-1],stroke:"rgba(255,255,255,0.18)",strokeWidth:0.8})); }  // fluted glass
  }
  for(let i=1;i<n;i++){ const x=Lpx*i/n; g.add(new Konva.Rect({x:x-1,y:0,width:2,height:Dpx,fill:"#15171b"})); }   // aluminium mullions
  g.add(new Konva.Rect({x:0,y:Dpx-3,width:Lpx,height:3,fill:"#15171b"}));
  for(let i=0;i<n;i++){ const x=Lpx*(i+0.5)/n; g.add(new Konva.Rect({x:x-5,y:Dpx-7,width:10,height:2,fill:"#c8ccd1"})); }
}
// ---- 2D top-view (Konva) : draw into a group, local coords [0..Lpx] x [0..Dpx] ----
function drawModule2D(g, def, Lpx, Dpx, fk){
  const f = FINISHES[fk] || FINISHES.white;
  if(isGlass(def, g.getAttr('grade'))){ drawAluGlass2D(g, def, Lpx, Dpx, f); return; }   // premium/luxe glass front
  g.destroyChildren();
  const add = n => g.add(n);
  if(def.d2==="hob"){
    add(new Konva.Rect({x:0,y:0,width:Lpx,height:Dpx,fill:"#26282c",cornerRadius:2}));
    [[0.28,0.34],[0.72,0.34],[0.28,0.66],[0.72,0.66]].forEach(([px,py])=>
      add(new Konva.Circle({x:Lpx*px,y:Dpx*py,radius:Math.min(Lpx,Dpx)*0.14,stroke:"#6a6f77",strokeWidth:2})));
    return;
  }
  if(def.d2==="sink"){
    add(new Konva.Rect({x:0,y:0,width:Lpx,height:Dpx,fill:"#c7ccd2",stroke:"#9aa0a6",strokeWidth:1.4,cornerRadius:2}));
    add(new Konva.Rect({x:Lpx*0.12,y:Dpx*0.22,width:Lpx*0.52,height:Dpx*0.56,fill:"#aeb4bb",cornerRadius:3}));
    add(new Konva.Circle({x:Lpx*0.82,y:Dpx*0.3,radius:3.2,fill:"#7a7f86"}));
    return;
  }
  if(def.d2==="chimney"){
    add(new Konva.Rect({x:0,y:0,width:Lpx,height:Dpx,fill:"#4a4e55",stroke:"#2e3138",strokeWidth:1.4,cornerRadius:2}));
    add(new Konva.Rect({x:Lpx*0.32,y:Dpx*0.3,width:Lpx*0.36,height:Dpx*0.4,fill:"#2e3138",cornerRadius:2}));
    return;
  }
  // generic cabinet body + shutters + handles (front = +y edge)
  add(new Konva.Rect({x:0,y:0,width:Lpx,height:Dpx,fill:f.col,stroke:f.edge,strokeWidth:1.4,cornerRadius:1}));
  if(def.d2==="crockery") add(new Konva.Rect({x:3,y:3,width:Lpx-6,height:Dpx*0.42,fill:"rgba(180,210,225,0.45)"}));
  if(def.d2==="tower")    add(new Konva.Rect({x:Lpx*0.2,y:Dpx*0.3,width:Lpx*0.6,height:Dpx*0.4,fill:"#26282c",cornerRadius:2}));
  if(def.d2==="dresser")  add(new Konva.Rect({x:2,y:0,width:Lpx-4,height:4.5,fill:"#cfe0e6",stroke:"#9fb6bf",strokeWidth:1}));  // mirror at back
  add(new Konva.Rect({x:0,y:Dpx-3.5,width:Lpx,height:3.5,fill:f.edge}));            // front edge
  const n = Math.max(1, Math.round((Lpx/FT)/(def.shutterFt||1.7)));
  for(let i=1;i<n;i++){ const x=Lpx*i/n; add(new Konva.Line({points:[x,0,x,Dpx],stroke:f.edge,strokeWidth:1})); }
  // each door's handle mark, never wider than the door (PD, 6 Dec 2026, the fix loop: on a loft side panel made to a 50 mm
  // filler the 10 px mark stood 117 mm wide, and the plan and the design check read the panel that wide)
  const hw=Math.min(10, Lpx/n*0.6);
  for(let i=0;i<n;i++){ const x=Lpx*(i+0.5)/n; add(new Konva.Rect({x:x-hw/2,y:Dpx-8,width:hw,height:2.4,fill:f.edge})); }
  if(def.counter) add(new Konva.Rect({x:-3,y:-3,width:Lpx+6,height:Dpx+6,stroke:"#8a8f96",strokeWidth:1,dash:[5,3]}));
}

// ---- procedural textures (cached): give shutters real grain and counters a stone speckle,
//      so 3D snapshots read as materials, not flat colour. No external images (file:// safe). ----
const _texCache={};
function _hx(c){ return '0'+Math.round(Math.max(0,Math.min(1,c))*255).toString(16); }
function _colHex(hex){ const c=new THREE.Color(hex); return '#'+_hx(c.r).slice(-2)+_hx(c.g).slice(-2)+_hx(c.b).slice(-2); }
function _canvasTex(key, draw){
  if(_texCache[key]) return _texCache[key];
  const S=256, c=document.createElement('canvas'); c.width=c.height=S; draw(c.getContext('2d'), S);
  const t=new THREE.CanvasTexture(c); t.wrapS=t.wrapT=THREE.RepeatWrapping;
  if('colorSpace' in t) t.colorSpace=THREE.SRGBColorSpace; else if('encoding' in t) t.encoding=THREE.sRGBEncoding;
  _texCache[key]=t; return t;
}
// wood grain tinted to a finish colour (oak / walnut): seamless both ways (PD, 22 Nov 2026, on a wardrobe's fronts: the old
// tile's wavy lines met at its edge out of step, a seam every 600 mm; "it should always be visually appealing"). Long, nearly
// straight grain with soft colour bands and fine pores, each line drawn again a tile over so it wraps; its waves whole cycles
// across the tile, so the edges meet
function _woodTex(fk, f){
  const key='wood2:'+fk; if(_texCache[key]) return _texCache[key];
  const S=512, c=document.createElement('canvas'); c.width=c.height=S; const x=c.getContext('2d');
  let seed=0; for(const ch of String(fk)) seed=(seed*31+ch.charCodeAt(0))>>>0; seed=seed||7;
  const rnd=()=>{ seed=(seed*16807)%2147483647; return seed/2147483647; };
  x.fillStyle=_colHex(f.col3); x.fillRect(0,0,S,S);
  const band=(y, h, col, a)=>{ for(const o of [-S, 0, S]){ const g=x.createLinearGradient(0, y+o-h, 0, y+o+h); g.addColorStop(0, 'rgba('+col+',0)'); g.addColorStop(0.5, 'rgba('+col+','+a+')'); g.addColorStop(1, 'rgba('+col+',0)'); x.fillStyle=g; x.fillRect(0, y+o-h, S, 2*h); } };
  for(let i=0;i<14;i++) band(rnd()*S, 10+rnd()*30, rnd()<0.5 ? '0,0,0' : '255,255,255', (0.03+rnd()*0.05).toFixed(3));
  for(let i=0;i<90;i++){ const y=rnd()*S, k=1+Math.floor(rnd()*2), amp=0.3+rnd()*1.1, ph=rnd()*6.283, dark=rnd()<0.8;
    x.strokeStyle=dark ? 'rgba(40,24,10,'+(0.04+rnd()*0.12).toFixed(3)+')' : 'rgba(255,240,220,'+(0.03+rnd()*0.05).toFixed(3)+')'; x.lineWidth=0.5+rnd()*1.8;
    for(const o of [-S, 0, S]){ x.beginPath(); for(let xx=0;xx<=S;xx+=16){ const yy=y+o+amp*Math.sin(6.283*k*xx/S+ph); if(xx===0) x.moveTo(xx, yy); else x.lineTo(xx, yy); } x.stroke(); } }
  for(let i=0;i<2500;i++){ x.fillStyle='rgba(30,18,8,'+(rnd()*0.08).toFixed(3)+')'; x.fillRect(rnd()*S, rnd()*S, 1+rnd()*3, 0.6); }   // pores along the grain
  const t=new THREE.CanvasTexture(c); t.wrapS=t.wrapT=THREE.RepeatWrapping; t.anisotropy=8;
  if('colorSpace' in t) t.colorSpace=THREE.SRGBColorSpace; else if('encoding' in t) t.encoding=THREE.sRGBEncoding;
  return (_texCache[key]=t);
}
// faint speckle for solid / matte / gloss finishes (adds surface depth without a wrong pattern)
function _matteTex(fk, f){ return _canvasTex('matte:'+fk, (x,S)=>{
  x.fillStyle=_colHex(f.col3); x.fillRect(0,0,S,S);
  for(let i=0;i<1600;i++){ const dark=Math.random()<0.5; x.fillStyle=`rgba(${dark?'0,0,0':'255,255,255'},${Math.random()*0.035})`; x.fillRect(Math.random()*S,Math.random()*S,1,1); }
}); }
// light engineered-quartz counter: warm grey with fine speckle + a few darker flecks
function _stoneTex(){ return _canvasTex('stone', (x,S)=>{
  x.fillStyle='#d3cfc6'; x.fillRect(0,0,S,S);
  for(let i=0;i<4200;i++){ const g=205+Math.random()*46; x.fillStyle=`rgba(${g|0},${(g-3)|0},${(g-11)|0},${Math.random()*0.5})`; x.fillRect(Math.random()*S,Math.random()*S,Math.random()*2+0.5,Math.random()*2+0.5); }
  for(let i=0;i<380;i++){ x.fillStyle=`rgba(96,90,80,${Math.random()*0.28})`; x.fillRect(Math.random()*S,Math.random()*S,1.2,1.2); }
}); }

// ---- 3D (Three.js): build a THREE.Group, centred in X/Z, vertical position baked in ----
function buildModule3D(def, L, D, H, fk, grade){
  const f = FINISHES[fk] || FINISHES.white;
  const G = new THREE.Group();
  const mat = (hex,rough,metal)=> new THREE.MeshStandardMaterial({color:hex, roughness:rough==null?0.6:rough, metalness:metal||0});
  const _woody=(fk==='oak'||fk==='walnut');
  const _gloss=(fk==='acrylic'||fk==='graphite');
  const shutTex=_woody?_woodTex(fk,f):_matteTex(fk,f);
  const shut=new THREE.MeshStandardMaterial({map:shutTex, roughness:_gloss?0.32:0.62, metalness:0.04});
  shut.envMapIntensity=_gloss?0.9:0.55;
  const counter=new THREE.MeshStandardMaterial({map:_stoneTex(), roughness:0.34, metalness:0.06}); counter.envMapIntensity=0.75;
  const car=mat(0xdedad2,0.9),
        metalM=mat(0x9aa0a6,0.35,0.6), dark=mat(0x1e2024,0.3,0.2),
        aluFrame=mat(0x23252b,0.35,0.75),
        glass=new THREE.MeshStandardMaterial({color:0xbcd4e0,transparent:true,opacity:0.35,roughness:0.1}),
        glassTint=new THREE.MeshStandardMaterial({color:(f.glass3||0x8fb4c8),transparent:true,opacity:0.42,roughness:0.08,metalness:0.1});
  const box=(w,h,d,x,y,z,m)=>{ const b=new THREE.Mesh(new THREE.BoxGeometry(Math.max(w,0.02),Math.max(h,0.02),Math.max(d,0.02)),m); b.position.set(x,y,z); b.castShadow=true; b.receiveShadow=true; G.add(b); return b; };
  const shutters=(y0,hh,z)=>{ const n=Math.max(1,Math.round(L/(def.shutterFt||1.7))), sw=L/n, gap=0.03;
    for(let i=0;i<n;i++){ const cx=-L/2+sw*(i+0.5); box(sw-gap,hh-gap,0.04,cx,y0+hh/2,z,shut);
      box(0.04,Math.min(0.6,hh*0.5),0.04, cx+(sw/2-0.14)*(i%2?1:-1), y0+hh*0.5, z+0.03, metalM); } };
  const mount=def.mountFt||0, base=def.baseFt||0, d=def.d2;
  if(d==="counterCab"){ const toe=0.35, cH=H-0.5;
    box(L,toe,D-0.1,0,toe/2,0,dark); box(L,cH,D,0,toe+cH/2,0,car); shutters(toe,cH,D/2);
    box(L+0.06,0.12,D+0.06,0,H+0.06,0,counter);
  } else if(d==="cab"){ box(L,H,D,0,mount+H/2,0,car); shutters(mount,H,D/2);
  } else if(d==="wardrobe"){ const p=0.2; box(L,p,D,0,p/2,0,dark); box(L,H-p,D,0,p+(H-p)/2,0,car); shutters(p,H-p,D/2);
  } else if(d==="tower"){ box(L,H,D,0,H/2,0,car);
    box(L-0.06,H*0.32,0.04,0,H*0.16,D/2,shut); box(L-0.06,H*0.18,0.04,0,H*0.9,D/2,shut);
    box(L-0.14,H*0.15,0.05,0,H*0.44,D/2+0.01,dark); box(L-0.14,H*0.12,0.05,0,H*0.62,D/2+0.01,dark);
  } else if(d==="crockery"){ const lo=H*0.42, up=H-lo;
    box(L,lo,D,0,lo/2,0,car); shutters(0,lo,D/2);                                   // solid lower base
    if(isGlass(def, grade)){                                                         // aluminium-glass display above
      box(L,up,D,0,lo+up/2,0,aluFrame);                                              // black alu carcass
      box(L-0.08,up-0.08,0.02,0,lo+up/2,D/2+0.01,glassTint);                         // tinted glass pane
      const bays=Math.max(2,Math.round(L/1.6));
      for(let i=1;i<bays;i++) box(0.03,up-0.08,0.06,-L/2+L*i/bays,lo+up/2,D/2,metalM);   // mullions
      box(L-0.1,0.03,0.06,0,lo+up*0.5,D/2,metalM);                                   // glass shelf
    } else { box(L,up,D,0,lo+up/2,0,car); box(L-0.1,up-0.1,0.03,0,lo+up/2,D/2,glass); }
  } else if(d==="dresser"){ const ch=H*0.5; box(L,ch,D,0,ch/2,0,car); shutters(0,ch,D/2);   // low chest
    box(L*0.9,H-ch-0.1,0.03,0,ch+(H-ch)/2,-D/2+0.03, mat(0xd0e2e8,0.05,0.7));                // wall mirror above, facing the room
  } else if(d==="tv"){ box(L,H,D,0,H/2,0,car); shutters(0,H,D/2);
  } else if(d==="hob"){ box(L,0.08,D,0,base+0.04,0,dark);
    [[-0.25,-0.2],[0.25,-0.2],[-0.25,0.2],[0.25,0.2]].forEach(([px,pz])=> box(0.04,0.03,0.04,px*L,base+0.09,pz*D,metalM));
  } else if(d==="sink"){ box(L,0.1,D,0,base+0.05,0,mat(0xc7ccd2,0.3,0.4)); box(L*0.5,0.12,D*0.6,-L*0.1,base+0.02,0,mat(0x9aa0a6,0.3,0.3));
  } else if(d==="chimney"){ box(L*0.7,0.25,D,0,mount,0,mat(0x3a3d42,0.4,0.2)); box(L*0.32,H,D*0.4,0,mount+H/2,0,mat(0x3a3d42,0.4,0.2));
  } else { box(L,H,D,0,H/2,0,car); shutters(0,H,D/2); }
  return G;
}

// ---- tiny palette preview ----
function moduleSvgIcon(def, fk){
  const f = FINISHES[fk] || FINISHES.white;
  let s = `<svg viewBox="0 0 60 44" width="100%" height="100%" preserveAspectRatio="xMidYMid meet">`;
  if(def.glassCapable){   // aluminium-glass display: black frame + tinted glass bays
    s += `<rect x="5" y="7" width="50" height="33" rx="2" fill="#23252b" stroke="#111318"/>`;
    for(let i=0;i<3;i++){ const x=7+16*i; s += `<rect x="${x}" y="9" width="13" height="29" fill="${f.glassTint||'rgba(150,185,205,0.45)'}"/>`; }
    for(let i=1;i<3;i++) s += `<rect x="${5+50*i/3-1}" y="7" width="2" height="33" fill="#15171b"/>`;
    s += `</svg>`; return s;
  }
  s += `<rect x="5" y="9" width="50" height="31" rx="2" fill="${f.col}" stroke="${f.edge}"/>`;
  for(let i=1;i<3;i++) s += `<line x1="${5+50*i/3}" y1="9" x2="${5+50*i/3}" y2="40" stroke="${f.edge}" stroke-width="1"/>`;
  if(def.counter) s += `<rect x="3" y="6" width="54" height="4" rx="1" fill="#8a8f96"/>`;
  s += `</svg>`;
  return s;
}
