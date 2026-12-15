/* ===================== js/props3d.js: kitchen props, as real as the live view can draw them =====================
   PD, 11 Dec 2026, on the reworked kitchens: the props "as photoreal as possible ... jars, things that typically we are
   seeing in those images". What an Indian kitchen keeps out, each at its true size and made the way it is made: glass
   jars of dal, rice, rajma, pasta, sugar, coffee and cookies with their grains drawn at size, steel dabbas and a masala
   dabba, brass and copper vessels, glazed and stoneware canisters, oil and vinegar bottles, a spice rack, a utensil crock,
   a knife block, chopping boards, a bowl of fruit, potted herbs, a tea tray, cookbooks, a hand towel and a dish rack.

   SCProps3D.make(kind, opts)  a THREE.Group in SpaceCraft's world units (feet, 304.8 mm to a unit), its base on y=0,
                               centred on its footprint, its front to +z. opts: { variant, seed, contact } and each kind's
                               own (a jar's fill, level, shape, lid and label; a set's fills; a towel's cloth)
   SCProps3D.kinds()           [{ id, name, group, budget, variants:[{ id, name }] }]
   SCProps3D.stats(group)      { tris, meshes, materials, w, h, d } (sizes in mm)
   SCProps3D.glass(mode)       'transmission' (the default: glass that bends what is behind it) or 'clear' (lighter on the
                               frame: see-through, no bending). Props made after the call take it
   Made the way the canvas draws (three.js r137, plain script, no network): turned shapes from their profiles with rounded
   rims and feet, MeshPhysicalMaterial (transmission for glass, a clear coat on glaze, brushed steel, brass and hammered
   copper), and textures drawn on a canvas once a session (labels, wood grain, a jar's grains). A prop's parts are merged
   by material, so a set of jars is three draws (the glass, what they hold, the lids); every material, texture and
   geometry is made once and shared. Each kind has a triangle budget (kinds()), held by the preview page and its check.
   Colours are linear already (userData.lin: js/light3d.js leaves them), and js/look3d.js leaves the materials as they are
   (userData.look). A soft contact shadow sits under each prop (opts.contact=false leaves it out).
   Styling only, as js/style3d.js's props: no node, no price, nothing in the quote. The preview is props.html. */
(function(){
  'use strict';
  if(typeof THREE==='undefined') return;
  const FT=304.8, TAU=Math.PI*2, DOC=typeof document!=='undefined' && !!document.createElement;
  const lin=hex=>new THREE.Color(hex).convertSRGBToLinear();
  const clamp=(v, a, b)=>Math.max(a, Math.min(b, v)), mix=(a, b, t)=>a+(b-a)*t;
  const WHITE=new THREE.Color(1, 1, 1);
  // a seeded random: the same prop drawn twice is the same prop
  function rng(seed){ let s=(seed>>>0)||0x9e3779b9; return ()=>{ s=(s+0x6D2B79F5)>>>0; let t=s; t=Math.imul(t^(t>>>15), t|1); t^=t+Math.imul(t^(t>>>7), t|61); return ((t^(t>>>14))>>>0)/4294967296; }; }
  const hash=str=>{ let h=2166136261; str=String(str); for(let i=0;i<str.length;i++){ h^=str.charCodeAt(i); h=Math.imul(h, 16777619); } return h>>>0; };
  const S={ glass:'transmission' };

  /* ---------------- textures, drawn once a session ---------------- */
  const TEX=new Map();
  const css=(c, a)=>`rgba(${Math.round(clamp(c.r, 0, 1)*255)},${Math.round(clamp(c.g, 0, 1)*255)},${Math.round(clamp(c.b, 0, 1)*255)},${a==null ? 1 : a})`;
  const rgba=(hex, a)=>css(new THREE.Color(hex), a);
  function canvasOf(w, h){ const c=document.createElement('canvas'); c.width=w; c.height=h; return c; }
  function texOf(key, cv, srgb){ const t=new THREE.CanvasTexture(cv); t.wrapS=t.wrapT=THREE.RepeatWrapping; t.anisotropy=8; if(srgb) t.encoding=THREE.sRGBEncoding; t.name='prop:'+key; TEX.set(key, t); return t; }
  // one texture: draw(ctx, w, h); srgb for a colour map (bump, roughness and normal maps are data)
  function one(key, w, h, draw, srgb){ if(TEX.has(key)) return TEX.get(key); if(!DOC){ TEX.set(key, null); return null; } const c=canvasOf(w, h); draw(c.getContext('2d'), w, h); return texOf(key, c, srgb); }
  // a colour map and its height (for a bump map) drawn together: draw(colour ctx, height ctx, w, h)
  function pair(key, w, h, draw){ if(TEX.has(key+':c')) return { map:TEX.get(key+':c'), bump:TEX.get(key+':h') }; if(!DOC){ TEX.set(key+':c', null); TEX.set(key+':h', null); return { map:null, bump:null }; }
    const c=canvasOf(w, h), hh=canvasOf(w, h), cx=c.getContext('2d'), hx=hh.getContext('2d'); hx.fillStyle='#000'; hx.fillRect(0, 0, w, h); draw(cx, hx, w, h);
    return { map:texOf(key+':c', c, true), bump:texOf(key+':h', hh, false) }; }
  // drawn where it is and wherever it wraps over the tile's edge, so the texture repeats without a seam
  function wrapped(W, H, x, y, r, fn){ for(let dx=-1; dx<=1; dx++) for(let dy=-1; dy<=1; dy++){ const X=x+dx*W, Y=y+dy*H; if(X+r<0 || X-r>W || Y+r<0 || Y-r>H) continue; fn(X, Y); } }
  // a normal map from a height drawn in grey (wrapping at the edges)
  function normalFrom(hc, W, H, out, k){ const d=hc.getImageData(0, 0, W, H).data, o=out.createImageData(W, H), O=o.data, at=(i, j)=>d[4*(((j+H)%H)*W+((i+W)%W))]/255;
    for(let j=0;j<H;j++) for(let i=0;i<W;i++){ const dx=(at(i+1, j)-at(i-1, j))*k, dy=(at(i, j+1)-at(i, j-1))*k, l=1/Math.sqrt(dx*dx+dy*dy+1), p=4*(j*W+i);
      O[p]=(-dx*l*0.5+0.5)*255; O[p+1]=(dy*l*0.5+0.5)*255; O[p+2]=(l*0.5+0.5)*255; O[p+3]=255; }
    out.putImageData(o, 0, 0); }

  // brushed metal: fine streaks round a turned piece, as a roughness map (a little shinier along each streak)
  const brushed=()=>one('brushed', 512, 512, (x, W, H)=>{ const R=rng(7); x.fillStyle='rgb(222,222,222)'; x.fillRect(0, 0, W, H);
    for(let i=0;i<2200;i++){ const y=R()*H, g=140+R()*115|0, x0=R()*W, L=30+R()*420, t=0.5+R()*1.3; x.fillStyle=`rgba(${g},${g},${g},${0.25+R()*0.55})`; x.fillRect(x0, y, L, t); if(x0+L>W) x.fillRect(x0-W, y, L, t); } });
  // hammered copper: overlapping shallow dimples, as a normal map
  const hammered=()=>one('hammered', 512, 512, (x, W, H)=>{ const R=rng(11), hc=canvasOf(W, H), h=hc.getContext('2d'); h.fillStyle='#fff'; h.fillRect(0, 0, W, H); h.globalCompositeOperation='darken';
    for(let i=0;i<520;i++){ const r=13+R()*20, cx=R()*W, cy=R()*H; wrapped(W, H, cx, cy, r, (X, Y)=>{ const g=h.createRadialGradient(X, Y, 0, X, Y, r); g.addColorStop(0, '#a4a4a4'); g.addColorStop(0.55, '#d4d4d4'); g.addColorStop(1, '#ffffff'); h.fillStyle=g; h.beginPath(); h.arc(X, Y, r, 0, TAU); h.fill(); }); }
    normalFrom(h, W, H, x, 3.2); });
  // a glaze or stoneware's speckle (iron spots, the glaze pooling): near white, so it takes the material's colour
  const speckle=()=>one('speckle', 512, 512, (x, W, H)=>{ const R=rng(5); x.fillStyle='#f7f5f1'; x.fillRect(0, 0, W, H);
    for(let i=0;i<70;i++){ const r=30+R()*90, cx=R()*W, cy=R()*H, lt=R()<0.5; wrapped(W, H, cx, cy, r, (X, Y)=>{ const g=x.createRadialGradient(X, Y, 0, X, Y, r); g.addColorStop(0, lt ? 'rgba(255,255,255,0.18)' : 'rgba(150,135,120,0.12)'); g.addColorStop(1, 'rgba(0,0,0,0)'); x.fillStyle=g; x.fillRect(X-r, Y-r, 2*r, 2*r); }); }
    for(let i=0;i<1100;i++){ const r=0.35+R()*R()*2.2; x.fillStyle=`rgba(${70+R()*30|0},${46+R()*20|0},${30},${0.3+R()*0.55})`; x.beginPath(); x.arc(R()*W, R()*H, r, 0, TAU); x.fill(); } }, true);
  // the soft dark under a thing standing on a counter
  // the shade round a built-in's fascia on the unit it is fitted in: darkest at its edge, deeper under it (the light is
  // from above); the plane runs 35 mm past its sides, 20 over it and 50 under, its middle hidden behind the fascia
  const AO={ side:35, top:20, bottom:50 };
  const aoFrame=()=>one('ao-frame', 256, 256, (x, W, H)=>{ x.clearRect(0, 0, W, H); x.filter='blur(9px)'; x.fillStyle='#fff'; x.fillRect(W*0.1, H*0.06, W*0.8, H*0.78); x.filter='none'; });
  const blob=()=>one('blob', 128, 128, (x, W)=>{ const g=x.createRadialGradient(W/2, W/2, 0, W/2, W/2, W/2); g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.45, 'rgba(255,255,255,0.65)'); g.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle=g; x.fillRect(0, 0, W, W); }, false);

  // wood, the grain along v: one board, or strips glued edge to edge (acacia, bamboo); a tile is 160 mm square
  const WOODS={
    acacia:{ cols:['#9a6438', '#7b4a27', '#b37b48', '#6b3d1f', '#a8703f'], line:'#3e2210', strips:true },
    walnut:{ cols:['#6a4630', '#5f3d29', '#74503a'], line:'#22130a' },
    mango:{ cols:['#b98d5e', '#a87c4f', '#c49a6a'], line:'#5a3c22', spalt:true },
    teak:{ cols:['#a26c38', '#965f2f', '#ad7642'], line:'#4a2a12' },
    bamboo:{ cols:['#c9a679', '#c19d6f', '#d0b085'], line:'#86653f', strips:true, nodes:true, soft:true },
    sheesham:{ cols:['#7a4628', '#6c3b22', '#87512f'], line:'#2e160a' },
    oak:{ cols:['#bf9663', '#b48a58', '#c9a170'], line:'#6a4a2a' },
  };
  function woodTex(sp){ const D=WOODS[sp]||WOODS.acacia; return pair('wood:'+sp, 512, 512, (x, h, W, H)=>{ const R=rng(hash(sp)), strips=[];
    if(D.strips){ let X=0; while(X<W-1){ const w=D.nodes ? 64 : 44+R()*70; strips.push([X, Math.min(w, W-X), D.cols[Math.floor(R()*D.cols.length)]]); X+=w; } } else strips.push([0, W, D.cols[0]]);
    strips.forEach(([x0, w, c])=>{ x.fillStyle=c; x.fillRect(x0, 0, w, H); });
    h.fillStyle='#909090'; h.fillRect(0, 0, W, H);
    // the grain: long wavy lines down the board, a few dark (the late wood), most faint; whole waves down the tile so it repeats
    for(let i=0;i<220;i++){ const x0=R()*W, A=1+R()*3.5, f=(1+Math.floor(R()*2))*TAU/H, ph=R()*TAU, dark=R()<(D.soft ? 0.06 : 0.12), lw=dark ? 1+R()*1.6 : 0.6+R()*1.2, al=dark ? 0.1+R()*0.14 : 0.04+R()*0.07;
      [x, h].forEach((c, k)=>{ c.strokeStyle=k ? `rgba(0,0,0,${Math.min(1, al*1.6)})` : rgba(D.line, al); c.lineWidth=lw; c.beginPath();
        for(let y=0;y<=H;y+=8){ const xx=x0+A*Math.sin(y*f+ph)+1.2*Math.sin(y*f*3+ph*2); y ? c.lineTo(xx, y) : c.moveTo(xx, y); } c.stroke(); }); }
    // the pores: short dashes along the grain
    for(let i=0;i<500;i++){ const px=R()*W, py=R()*H, L=3+R()*8; x.fillStyle=rgba(D.line, 0.05+R()*0.08); x.fillRect(px, py, 0.9, L); h.fillStyle='rgba(0,0,0,0.45)'; h.fillRect(px, py, 0.9, L); }
    if(D.spalt) for(let i=0;i<5;i++){ const y0=R()*H, x0=R()*W; x.strokeStyle=rgba('#3a2614', 0.35); x.lineWidth=1.2; x.beginPath(); x.moveTo(x0, y0); for(let k=1;k<12;k++) x.lineTo(x0+(R()-0.5)*60+k*4, y0+k*14); x.stroke(); }
    strips.forEach(([x0, w])=>{ const g=x.createLinearGradient(x0, 0, x0+w, 0); g.addColorStop(0, 'rgba(0,0,0,0.07)'); g.addColorStop(0.5, 'rgba(255,255,255,0.05)'); g.addColorStop(1, 'rgba(0,0,0,0.09)'); x.fillStyle=g; x.fillRect(x0, 0, w, H);
      if(strips.length>1){ x.fillStyle='rgba(30,15,5,0.28)'; x.fillRect(x0, 0, 1, H); h.fillStyle='#303030'; h.fillRect(x0, 0, 1, H); } });
    if(D.nodes) strips.forEach(([x0, w], k)=>{ const y=(k*157)%H; x.fillStyle=rgba(D.line, 0.4); x.fillRect(x0, y, w, 3); h.fillStyle='#fff'; h.fillRect(x0, y, w, 3); }); }); }

  // what a jar holds, drawn grain by grain at its true size: tile is the texture's width in mm, L and W a grain's size
  const FILL={
    rice:{ name:'Basmati rice', tile:34, gap:'#d3c7ad', shape:'rice', L:7.2, W:1.7, cols:['#f1e9d7', '#ebe1c9', '#f5efe1', '#e4d9c1'], rough:0.5, bump:1, n:3.2 },
    dal:{ name:'Toor dal', tile:30, gap:'#8a5a12', shape:'split', L:4.8, W:4.5, cols:['#eab637', '#e2a92e', '#efc24c', '#d99c25'], rough:0.6, bump:1.4, n:1.7 },
    moong:{ name:'Moong', tile:30, gap:'#33401a', shape:'oval', L:4.7, W:3.5, cols:['#6f8b37', '#5f7c2f', '#7e9843', '#55702a'], rough:0.42, bump:1.6, n:1.8 },
    masoor:{ name:'Masoor dal', tile:26, gap:'#7d3514', shape:'split', L:3.9, W:3.9, cols:['#de7b3e', '#d67034', '#e68b4c', '#cc6630'], rough:0.6, bump:1.2, n:1.7 },
    chana:{ name:'Kabuli chana', tile:70, gap:'#6a4c28', shape:'round', L:9.5, W:8.8, cols:['#d6b175', '#cba269', '#ddbc82', '#c0965c'], rough:0.55, bump:2.4, n:1.5 },
    rajma:{ name:'Rajma', tile:90, gap:'#1d0807', shape:'kidney', L:15.5, W:9, cols:['#6e1f1d', '#5f1918', '#7a2723', '#521312'], rough:0.32, bump:2.2, n:2.1 },
    pasta:{ name:'Penne', tile:130, gap:'#7a5a22', shape:'penne', L:36, W:9.5, cols:['#f0d18a', '#e9c679', '#f4da99', '#e1ba69'], rough:0.55, bump:2.6, n:1.45 },
    sugar:{ name:'Sugar', tile:14, gap:'#bdb6aa', shape:'crystal', L:0.9, W:0.8, cols:['#f6f3ec', '#efebe2', '#fbf9f4', '#e3ddd1'], rough:0.24, bump:0.9, n:2.4 },
    coffee:{ name:'Coffee beans', tile:56, gap:'#140804', shape:'bean', L:11, W:8.2, cols:['#53301c', '#472716', '#5c3721', '#3a1f10'], rough:0.36, bump:2.2, n:1.6 },
    // in grey, to take a spice's colour (masala dabba, spice jars: one material, the colour per bowl)
    'seed-long':{ name:'Seeds', tile:22, gap:'#4a4a4a', shape:'rice', L:5, W:1.35, cols:['#e2e2e2', '#cfcfcf', '#eeeeee', '#c2c2c2'], rough:0.7, bump:1.4, n:2 },
    'seed-round':{ name:'Seeds', tile:12, gap:'#3a3a3a', shape:'split', L:1.8, W:1.8, cols:['#e0e0e0', '#cccccc', '#f0f0f0', '#bdbdbd'], rough:0.55, bump:1.2, n:1.8 },
  };
  const tint=(hex, k)=>{ const c=new THREE.Color(hex); c.r=clamp(c.r*k, 0, 1); c.g=clamp(c.g*k, 0, 1); c.b=clamp(c.b*k, 0, 1); return c; };
  function drawGrain(x, h, shape, X, Y, a, b, ang, col, v){
    const C=tint(col, 0.92+v*0.16), lum=C.r*0.3+C.g*0.59+C.b*0.11, dk=css(tint(col, 0.66)), lt=css(lum<0.3 ? tint(col, 1.45) : C.clone().lerp(WHITE, 0.28)), c0=css(C);
    const path=c=>{ c.beginPath();
      if(shape==='kidney'){ c.moveTo(-a, 0); c.bezierCurveTo(-a, -b*1.35, a, -b*1.35, a, 0); c.bezierCurveTo(a, b*1.25, a*0.3, b*1.0, 0, b*0.62); c.bezierCurveTo(-a*0.3, b*1.0, -a, b*1.25, -a, 0); }
      else if(shape==='penne'){ const s=b*1.7; c.moveTo(-a+s, -b); c.lineTo(a, -b); c.lineTo(a-s, b); c.lineTo(-a, b); c.closePath(); }
      else if(shape==='crystal'){ c.rect(-a, -b, 2*a, 2*b); }
      else if(shape==='round'){ for(let k=0;k<=14;k++){ const t=k/14*TAU, rr=a*(1+0.06*Math.sin(t*3+v*9))*(k===3 ? 1.12 : 1); k ? c.lineTo(Math.cos(t)*rr, Math.sin(t)*rr) : c.moveTo(Math.cos(t)*rr, Math.sin(t)*rr); } c.closePath(); }
      else c.ellipse(0, 0, a, b, 0, 0, TAU); };
    x.save(); h.save(); x.translate(X, Y); x.rotate(ang); h.translate(X, Y); h.rotate(ang);
    path(x); const round=shape==='split' || shape==='round' || shape==='crystal';
    const g=round ? x.createRadialGradient(-a*0.3, -b*0.35, 0, 0, 0, Math.max(a, b)*1.05) : x.createLinearGradient(0, -b, 0, b);
    if(round){ g.addColorStop(0, lt); g.addColorStop(0.55, c0); g.addColorStop(1, dk); } else { g.addColorStop(0, dk); g.addColorStop(0.3, lt); g.addColorStop(0.62, c0); g.addColorStop(1, dk); }
    x.fillStyle=g; x.fill();
    if(shape==='bean'){ x.strokeStyle='rgba(18,7,2,0.9)'; x.lineWidth=Math.max(1, b*0.16); x.beginPath(); x.moveTo(-a*0.82, 0); x.bezierCurveTo(-a*0.3, -b*0.4, a*0.3, b*0.4, a*0.82, 0); x.stroke(); }
    if(shape==='penne'){ x.strokeStyle='rgba(130,85,20,0.35)'; x.lineWidth=1; for(let i=-3;i<=3;i++){ const yy=i*b/3.6, s=b*1.7*(0.5-yy/(2*b)); x.beginPath(); x.moveTo(-a+s+2, yy); x.lineTo(a-b*1.7+s-2, yy); x.stroke(); }
      if(v<0.35){ x.fillStyle='rgba(70,45,10,0.75)'; x.beginPath(); x.ellipse(a-b*0.85, 0, b*0.38, b*0.7, 0.5, 0, TAU); x.fill(); } }
    if(shape==='split' && v<0.55){ x.fillStyle='rgba(255,236,170,0.22)'; x.beginPath(); x.ellipse(a*0.05, b*0.05, a*0.7, b*0.7, 0, 0, TAU); x.fill(); x.strokeStyle='rgba(120,70,10,0.25)'; x.lineWidth=0.8; x.beginPath(); x.moveTo(-a*0.5, 0); x.lineTo(a*0.5, 0); x.stroke(); }
    if(shape==='oval' && v<0.6){ x.fillStyle='rgba(240,240,220,0.75)'; x.fillRect(-a*0.32, -b*0.1, a*0.64, b*0.2); }
    if(shape==='kidney'){ x.fillStyle='rgba(255,255,255,0.14)'; x.beginPath(); x.ellipse(-a*0.15, -b*0.55, a*0.55, b*0.16, 0, 0, TAU); x.fill(); if(v<0.4){ x.fillStyle='rgba(240,230,210,0.7)'; x.beginPath(); x.ellipse(0, b*0.5, a*0.08, b*0.07, 0, 0, TAU); x.fill(); } }
    if(shape==='round'){ x.strokeStyle='rgba(90,60,25,0.3)'; x.lineWidth=0.8; x.beginPath(); x.arc(a*0.2, 0, a*0.6, 2.2, 4); x.stroke(); }
    if(shape==='crystal' && v>0.86){ x.fillStyle='rgba(255,255,255,0.95)'; x.fillRect(-a*0.4, -b*0.4, a*0.5, b*0.5); }
    path(h); const hg=round ? h.createRadialGradient(0, 0, 0, 0, 0, Math.max(a, b)) : h.createLinearGradient(0, -b, 0, b);
    if(round){ hg.addColorStop(0, '#fff'); hg.addColorStop(0.65, '#bbb'); hg.addColorStop(1, '#444'); } else { hg.addColorStop(0, '#444'); hg.addColorStop(0.45, '#fff'); hg.addColorStop(1, '#444'); }
    h.fillStyle=hg; h.fill();
    x.restore(); h.restore(); }
  function fillTex(id){ const F=FILL[id]; return pair('fill:'+id, 512, 512, (x, h, W, H)=>{ const R=rng(hash(id)), k=W/F.tile;
    x.fillStyle=F.gap; x.fillRect(0, 0, W, H);
    const n=Math.round(F.n*F.tile*F.tile/(F.L*F.W));
    for(let i=0;i<n;i++){ const X=R()*W, Y=R()*H, a=R()*Math.PI, col=F.cols[Math.floor(R()*F.cols.length)], s=0.85+R()*0.3, L=F.L*k*s/2, B=F.W*k*s/2, v=R();
      wrapped(W, H, X, Y, L+2, (px, py)=>drawGrain(x, h, F.shape, px, py, L, B, a, col, v)); } }); }
  // a spice ground fine: grey, to take the spice's colour
  function powderTex(){ return pair('powder', 256, 256, (x, h, W, H)=>{ const R=rng(3); x.fillStyle='#ececec'; x.fillRect(0, 0, W, H); h.fillStyle='#808080'; h.fillRect(0, 0, W, H);
    for(let i=0;i<70;i++){ const r=3+R()*9, cx=R()*W, cy=R()*H; wrapped(W, H, cx, cy, r, (X, Y)=>{ const g=h.createRadialGradient(X, Y, 0, X, Y, r); g.addColorStop(0, 'rgba(255,255,255,0.55)'); g.addColorStop(1, 'rgba(255,255,255,0)'); h.fillStyle=g; h.fillRect(X-r, Y-r, 2*r, 2*r);
      const g2=x.createRadialGradient(X-r*0.3, Y-r*0.3, 0, X, Y, r); g2.addColorStop(0, 'rgba(255,255,255,0.3)'); g2.addColorStop(1, 'rgba(0,0,0,0.1)'); x.fillStyle=g2; x.beginPath(); x.arc(X, Y, r, 0, TAU); x.fill(); }); }
    for(let i=0;i<6000;i++){ const g=175+R()*80|0, px=R()*W, py=R()*H, r=0.6+R()*1.3; x.fillStyle=`rgb(${g},${g},${g})`; x.fillRect(px, py, r, r); h.fillStyle=R()<0.5 ? 'rgba(0,0,0,0.3)' : 'rgba(255,255,255,0.3)'; h.fillRect(px, py, r, r); } }); }

  // labels: every name on one sheet per style (4 across, 8 down), so a set's labels are one material
  const LABELS=['RICE', 'TOOR DAL', 'RAJMA', 'PENNE', 'SUGAR', 'COFFEE', 'COOKIES', 'MOONG', 'MASOOR', 'CHANA', 'HALDI', 'JEERA', 'RAI', 'MIRCH', 'DHANIA', 'GARAM MASALA',
    'METHI', 'AJWAIN', 'HING', 'SAUNF', 'ELAICHI', 'LAUNG', 'TEA', 'ATTA', 'POHA', 'OATS', 'SOOJI', 'BESAN', 'JAGGERY', 'SALT', 'KALONJI', 'DALCHINI'];
  const LSTYLE={
    kraft:{ bg:'#c9a879', ink:'#2b2118', font:'600 {s}px "Avenir Next", "Helvetica Neue", Arial, sans-serif', tear:true },
    black:{ bg:'#24211f', ink:'#ece3d3', font:'500 {s}px "Avenir Next Condensed", "Avenir Next", "Helvetica Neue", Arial, sans-serif', rule:true },
    print:{ bg:'#ece3d2', ink:'#3b3430', font:'italic 600 {s}px Georgia, "Times New Roman", serif', border:true },
  };
  function labelTex(style){ const L=LSTYLE[style]||LSTYLE.kraft; return one('label:'+style, 1024, 1024, (x, W, H)=>{ const cw=W/4, ch=H/8, R=rng(hash(style));
    LABELS.forEach((t, i)=>{ const X=(i%4)*cw, Y=Math.floor(i/4)*ch; x.save(); x.beginPath(); x.rect(X, Y, cw, ch); x.clip();
      x.fillStyle=L.bg; x.fillRect(X, Y, cw, ch);
      for(let k=0;k<260;k++){ x.fillStyle=`rgba(${R()<0.5 ? '0,0,0' : '255,255,255'},${0.03+R()*0.05})`; x.fillRect(X+R()*cw, Y+R()*ch, 1+R()*2, 1+R()*2); }
      if(L.border){ x.strokeStyle=L.ink; x.lineWidth=2; x.strokeRect(X+8, Y+8, cw-16, ch-16); x.lineWidth=0.8; x.strokeRect(X+13, Y+13, cw-26, ch-26); }
      if(L.rule){ x.fillStyle=L.ink; x.globalAlpha=0.6; x.fillRect(X+cw*0.3, Y+ch*0.78, cw*0.4, 1.5); x.globalAlpha=1; }
      let s=t.length>8 ? 26 : 34; x.font=L.font.replace('{s}', s); while(x.measureText(t).width>cw-40 && s>14){ s-=2; x.font=L.font.replace('{s}', s); }
      x.fillStyle=L.ink; x.textAlign='center'; x.textBaseline='middle'; if('letterSpacing' in x) x.letterSpacing='2px'; x.fillText(t, X+cw/2, Y+ch/2+1); if('letterSpacing' in x) x.letterSpacing='0px';
      x.restore(); }); }, true); }
  const labelCell=name=>{ const i=Math.max(0, LABELS.indexOf(name)); return [(i%4)/4, 1-(Math.floor(i/4)+1)/8, 1/4, 1/8]; };

  /* ---------------- materials, made once and shared ---------------- */
  const MATS=new Map();
  const PHYS=['clearcoat', 'transmission', 'sheen', 'ior', 'specularIntensity', 'thickness'];
  function mat(key, o){ if(MATS.has(key)) return MATS.get(key);
    const opt=Object.assign({ envMapIntensity:1 }, o); ['color', 'emissive', 'sheenColor', 'specularColor', 'attenuationColor'].forEach(k=>{ if(typeof opt[k]==='string') opt[k]=lin(opt[k]); });
    Object.keys(opt).forEach(k=>{ if(opt[k]===null || opt[k]===undefined) delete opt[k]; });
    const m=PHYS.some(k=>opt[k]!=null) ? new THREE.MeshPhysicalMaterial(opt) : new THREE.MeshStandardMaterial(opt);
    m.name='prop:'+key; m.userData.lin=true; m.userData.look='prop'; m.userData.prop=key; MATS.set(key, m); return m; }
  const V2=(a, b)=>new THREE.Vector2(a, b==null ? a : b);
  // the materials by name; some take what follows a colon (a colour, a wood, a fill)
  function matFor(k){
    if(k==='glass') return S.glass==='clear' ? mat('glass-clear', { color:'#f2f8f6', roughness:0.04, metalness:0, transparent:true, opacity:0.2, depthWrite:false, clearcoat:1, clearcoatRoughness:0.03, envMapIntensity:2.2 })
      : mat('glass', { color:'#ffffff', roughness:0.035, metalness:0, transmission:1, thickness:3, ior:1.5, attenuationColor:'#dcebe4', attenuationDistance:0.4, specularIntensity:1, envMapIntensity:1.7 });
    if(k==='glass-amber') return S.glass==='clear' ? mat('glass-amber-clear', { color:'#a8681e', roughness:0.05, transparent:true, opacity:0.55, depthWrite:false, clearcoat:1, envMapIntensity:2 })
      : mat('glass-amber', { color:'#ffffff', roughness:0.05, transmission:1, thickness:3, ior:1.5, attenuationColor:'#a35a12', attenuationDistance:0.012, specularIntensity:1, envMapIntensity:1.7 });
    if(MATS.has(k)) return MATS.get(k);
    const [kind, a, b]=k.split(':');
    switch(kind){
      case 'steel': return mat(k, { color:'#d5d8db', metalness:1, roughness:0.3, roughnessMap:brushed(), envMapIntensity:1.8 });
      case 'mirror': return mat(k, { color:'#dfe2e5', metalness:1, roughness:0.1, roughnessMap:brushed(), envMapIntensity:1.9 });
      case 'steel-in': return mat(k, { color:'#a4a8ac', metalness:1, roughness:0.36, roughnessMap:brushed(), envMapIntensity:0.7 });
      case 'black-steel': return mat(k, { color:'#232323', metalness:0.6, roughness:0.42, envMapIntensity:1.2 });
      case 'brass': return mat(k, { color:'#dcb76c', metalness:1, roughness:0.24, roughnessMap:brushed(), envMapIntensity:1.8 });
      case 'brass-in': return mat(k, { color:'#a5833f', metalness:1, roughness:0.38, roughnessMap:brushed(), envMapIntensity:0.6 });
      case 'copper': return mat(k, { color:'#e5a07a', metalness:1, roughness:0.26, normalMap:hammered(), normalScale:V2(0.7), envMapIntensity:1.8 });
      case 'copper-plain': return mat(k, { color:'#e5a07a', metalness:1, roughness:0.22, roughnessMap:brushed(), envMapIntensity:1.8 });
      case 'copper-in': return mat(k, { color:'#a8633f', metalness:1, roughness:0.4, envMapIntensity:0.6 });
      case 'glaze': return mat(k, { color:'#'+a, roughness:0.4, map:speckle(), clearcoat:1, clearcoatRoughness:0.06, envMapIntensity:1.25 });
      case 'matte-glaze': return mat(k, { color:'#'+a, roughness:0.72, map:speckle(), envMapIntensity:0.9 });
      case 'clay': return mat(k, { color:'#'+(a||'c9ae8f'), roughness:0.9, map:speckle(), envMapIntensity:0.8 });
      case 'wood': { const t=woodTex(a); return mat(k, { color:'#ffffff', map:t.map, bumpMap:t.bump, bumpScale:0.05, roughness:0.58, envMapIntensity:1 }); }
      case 'wood-oiled': { const t=woodTex(a); return mat(k, { color:'#ffffff', map:t.map, bumpMap:t.bump, bumpScale:0.04, roughness:0.42, clearcoat:0.35, clearcoatRoughness:0.3, envMapIntensity:1.1 }); }
      case 'fill': { const F=FILL[a], t=fillTex(a); return mat(k, { color:'#ffffff', map:t.map, bumpMap:t.bump, bumpScale:F.bump, roughness:F.rough, envMapIntensity:0.9 }); }
      case 'spice': { if(a==='powder'){ const t=powderTex(); return mat(k, { color:'#ffffff', map:t.map, bumpMap:t.bump, bumpScale:0.8, roughness:0.92, vertexColors:true, envMapIntensity:0.7 }); }
        const t=fillTex(a); return mat(k, { color:'#ffffff', map:t.map, bumpMap:t.bump, bumpScale:FILL[a].bump, roughness:FILL[a].rough, vertexColors:true, envMapIntensity:0.8 }); }
      case 'label': return mat(k, { color:'#ffffff', map:labelTex(a), roughness:0.72, envMapIntensity:0.8 });
      case 'cookie': { const t=cookieTex(); return mat(k, { color:'#ffffff', map:t.map, bumpMap:t.bump, bumpScale:1.4, roughness:0.78, envMapIntensity:0.8 }); }
      case 'stoneware': return mat(k, { color:'#ffffff', map:dipTex(a), roughness:0.66, clearcoat:0.15, clearcoatRoughness:0.5, envMapIntensity:0.95 });
      case 'terracotta': return mat(k, { color:'#b5653e', map:speckle(), roughness:0.88, envMapIntensity:0.75 });
      case 'oil': return mat(k, { color:'#'+a, roughness:0.08, clearcoat:1, clearcoatRoughness:0.04, emissive:'#'+a, emissiveIntensity:0.06, envMapIntensity:1.4 });
      case 'chai': return mat(k, { color:'#b07a4a', roughness:0.12, clearcoat:1, clearcoatRoughness:0.05, envMapIntensity:1.2 });
      case 'chai-dark': return mat(k, { color:'#5a2f17', roughness:0.08, clearcoat:1, clearcoatRoughness:0.04, envMapIntensity:1.3 });
      case 'perf': { const m=mat(k, { color:'#d5d8db', metalness:1, roughness:0.3, roughnessMap:brushed(), alphaMap:perfTex(), alphaTest:0.5, side:THREE.DoubleSide, envMapIntensity:1.8 }); return m; }
      case 'endgrain': { const t=endTex(); return mat(k, { color:'#ffffff', map:t.map, bumpMap:t.bump, bumpScale:0.05, roughness:0.5, clearcoat:0.3, clearcoatRoughness:0.35, envMapIntensity:1 }); }
      case 'cork': { const t=corkTex(); return mat(k, { color:'#ffffff', map:t.map, bumpMap:t.bump, bumpScale:0.08, roughness:0.9, envMapIntensity:0.7 }); }
      case 'soil': { const t=soilTex(); return mat(k, { color:'#ffffff', map:t.map, bumpMap:t.bump, bumpScale:0.15, roughness:0.96, envMapIntensity:0.5 }); }
      case 'peel': { const t=peelTex(); return mat(k, { color:'#ffffff', map:t.map, bumpMap:t.bump, bumpScale:0.06, roughness:0.42, clearcoat:0.3, clearcoatRoughness:0.25, vertexColors:true, envMapIntensity:1 }); }
      case 'fruit': return mat(k, { color:'#ffffff', map:fruitTex(a), roughness:a==='pomegranate' ? 0.5 : 0.38, clearcoat:0.35, clearcoatRoughness:0.2, envMapIntensity:1 });
      case 'leaf': return mat(k, { color:'#ffffff', map:leafTex(a), alphaTest:0.5, side:THREE.DoubleSide, roughness:LEAF[a].gloss ? 0.35 : 0.6, vertexColors:true, envMapIntensity:0.8 });
      case 'cloth': { if(!a) return mat(k, { color:'#ffffff', roughness:0.85, sheen:0.6, sheenRoughness:0.8, sheenColor:'#ffffff', vertexColors:true, envMapIntensity:0.7 });
        const t=clothTex(a); return mat(k, { color:'#ffffff', map:t.map, bumpMap:t.bump, bumpScale:0.08, roughness:0.92, sheen:0.8, sheenRoughness:0.7, sheenColor:'#ffffff', side:THREE.DoubleSide, envMapIntensity:0.6 }); }
      case 'cover': return mat(k, { color:'#ffffff', map:coverTex(), roughness:0.7, envMapIntensity:0.8 });
      case 'spine': return mat(k, { color:'#ffffff', map:spineTex(), roughness:0.7, envMapIntensity:0.8 });
      case 'pages': return mat(k, { color:'#ffffff', map:pagesTex(), roughness:0.9, envMapIntensity:0.6 });
      case 'print': return mat(k, { color:'#ffffff', map:printTex(), roughness:0.85, side:THREE.DoubleSide, envMapIntensity:0.6 });
      case 'silicone': return mat(k, { color:'#b9b2a6', roughness:0.55, envMapIntensity:0.8 });
      case 'plain': return mat(k, { color:'#'+a, roughness:b!=null ? +b : 0.6 });
      case 'ao-frame': { const m=new THREE.MeshBasicMaterial({ color:0x000000, map:aoFrame(), transparent:true, opacity:0.6, depthWrite:false, polygonOffset:true, polygonOffsetFactor:-2, polygonOffsetUnits:-2 }); m.name='prop:'+k; m.userData.lin=true; m.userData.look='prop'; MATS.set(k, m); return m; }
      case 'contact': { const m=new THREE.MeshBasicMaterial({ color:0x000000, map:blob(), transparent:true, opacity:a==='far' ? 0.22 : 0.5, depthWrite:false, polygonOffset:true, polygonOffsetFactor:-2, polygonOffsetUnits:-2 }); m.name='prop:'+k; m.userData.lin=true; m.userData.look='prop'; MATS.set(k, m); return m; }
    }
    { const am=applMat(kind, a, k); if(am) return am; }
    return mat(k, { color:'#b0a090', roughness:0.6 });
  }
  const NOCAST=new Set(['glass', 'glass-amber', 'label:kraft', 'label:black', 'label:print']);

  /* ---------------- shapes, in mm ---------------- */
  // a turned shape from its profile, foot to top: [r, y] in mm; a third item true makes that point a sharp edge (its own
  // normals each side). UVs at true size (o.tile mm a repeat: round the shape and up its profile, flat across a face that
  // looks up or down), or 0 to 1 round and up (o.fit: 'y' by height, else along the profile). o.rf(r, y, a) moves a point
  // in or out of round (a jug's spout, a fluted glass, a mango fuller on one side); its normals are then worked out
  function revolve(prof, o){ o=o||{}; const n=o.n||32, a0=o.a0||0, a1=o.a1!=null ? o.a1 : TAU, tile=o.tile||0, runs=[], rows=[]; let cur=[prof[0]];
    for(let i=1;i<prof.length;i++){ cur.push(prof[i]); if(prof[i][2] && i<prof.length-1){ runs.push(cur); cur=[prof[i]]; } } runs.push(cur);
    let total=0; for(let i=1;i<prof.length;i++) total+=Math.hypot(prof[i][0]-prof[i-1][0], prof[i][1]-prof[i-1][1]);
    const ys=prof.map(p=>p[1]), y0=Math.min(...ys), y1=Math.max(...ys), pos=[], nor=[], uv=[], idx=[]; let s0=0;
    runs.forEach(run=>{ const base=pos.length/3, L=[0]; for(let i=1;i<run.length;i++) L.push(L[i-1]+Math.hypot(run[i][0]-run[i-1][0], run[i][1]-run[i-1][1]));
      run.forEach((p, i)=>{ const pa=run[Math.max(0, i-1)], pb=run[Math.min(run.length-1, i+1)]; let tx=pb[0]-pa[0], ty=pb[1]-pa[1]; const tl=Math.hypot(tx, ty)||1; tx/=tl; ty/=tl;
        const nx=ty, ny=-tx, r0=Math.max(0, p[0]); rows.push(pos.length/3);
        for(let j=0;j<=n;j++){ const a=a0+(a1-a0)*j/n, sa=Math.sin(a), ca=Math.cos(a), r=o.rf && r0>0 ? Math.max(0, o.rf(r0, p[1], a)) : r0; pos.push(r*sa, p[1], r*ca); nor.push(nx*sa, ny, nx*ca);
          if(o.fit) uv.push(j/n, o.fit==='y' ? (p[1]-y0)/((y1-y0)||1) : (s0+L[i])/(total||1));
          else if(tile){ if(Math.abs(ny)>0.7) uv.push(0.5+r*sa/tile, 0.5-r*ca/tile); else uv.push(a*(o.R||r||1)/tile, (s0+L[i])/tile); }
          else uv.push(j/n, (s0+L[i])/(total||1)); } });
      for(let i=0;i<run.length-1;i++) for(let j=0;j<n;j++){ const A=base+i*(n+1)+j, B=A+n+1; if(run[i][0]>0) idx.push(A, A+1, B); if(run[i+1][0]>0) idx.push(B, A+1, B+1); }
      s0+=L[L.length-1]; });
    const g=geo(pos, o.rf ? null : nor, uv, idx);
    if(o.rf && a1-a0>=TAU-1e-6){ const N=g.attributes.normal, v=new THREE.Vector3(); rows.forEach(s=>{ v.set(N.getX(s)+N.getX(s+n), N.getY(s)+N.getY(s+n), N.getZ(s)+N.getZ(s+n)).normalize(); N.setXYZ(s, v.x, v.y, v.z); N.setXYZ(s+n, v.x, v.y, v.z); }); }
    return g; }
  function geo(pos, nor, uv, idx){ const g=new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); if(nor) g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); if(idx) g.setIndex(idx); if(!nor) g.computeVertexNormals(); return g; }
  // the same swept round a rounded rectangle: cx, cz the half lengths of its straight sides; a profile radius r is the
  // corner's radius there (so r=0 is the core rectangle, filled where the profile starts or ends on it). o.fitTop maps a
  // flat face 0 to 1 across (a book's cover), else at true size by o.tile
  function rrevolve(prof, cx, cz, o){ o=o||{}; const nc=o.nc||6, tile=o.tile||100, pos=[], nor=[], uv=[], idx=[];
    const C=[[cx, cz, 0], [cx, -cz, Math.PI/2], [-cx, -cz, Math.PI], [-cx, cz, Math.PI*1.5]], ring=[];
    C.forEach(([x, z, a0])=>{ for(let k=0;k<=nc;k++) ring.push([x, z, a0+Math.PI/2*k/nc]); }); ring.push([cx, cz, TAU]);
    const per=[0]; for(let j=1;j<ring.length;j++){ const p=ring[j-1], q=ring[j], r=Math.max(...prof.map(p=>p[0])); per.push(per[j-1]+Math.hypot(q[0]+r*Math.sin(q[2])-p[0]-r*Math.sin(p[2]), q[1]+r*Math.cos(q[2])-p[1]-r*Math.cos(p[2]))); }
    const runs=[]; let cur=[prof[0]]; for(let i=1;i<prof.length;i++){ cur.push(prof[i]); if(prof[i][2] && i<prof.length-1){ runs.push(cur); cur=[prof[i]]; } } runs.push(cur);
    const M=ring.length, W=2*(cx+Math.max(...prof.map(p=>p[0]))), D=2*(cz+Math.max(...prof.map(p=>p[0]))); let s0=0;
    runs.forEach(run=>{ const base=pos.length/3, L=[0]; for(let i=1;i<run.length;i++) L.push(L[i-1]+Math.hypot(run[i][0]-run[i-1][0], run[i][1]-run[i-1][1]));
      run.forEach((p, i)=>{ const pa=run[Math.max(0, i-1)], pb=run[Math.min(run.length-1, i+1)]; let tx=pb[0]-pa[0], ty=pb[1]-pa[1]; const tl=Math.hypot(tx, ty)||1; tx/=tl; ty/=tl; const nx=ty, ny=-tx, r=Math.max(0, p[0]);
        ring.forEach(([x, z, a], j)=>{ const sa=Math.sin(a), ca=Math.cos(a), X=x+r*sa, Z=z+r*ca; pos.push(X, p[1], Z); nor.push(nx*sa, ny, nx*ca);
          if(Math.abs(ny)>0.7) uv.push(o.fitTop ? 0.5+X/W : 0.5+X/tile, o.fitTop ? 0.5-Z/D : 0.5-Z/tile); else uv.push(per[j]/tile, (s0+L[i])/tile); }); });
      for(let i=0;i<run.length-1;i++) for(let j=0;j<M-1;j++){ const A=base+i*M+j, B=A+M; idx.push(A, A+1, B, B, A+1, B+1); }
      // the core rectangle, filled where the profile starts or ends on it, facing as the profile does there
      [0, run.length-1].forEach(i=>{ if(run[i][0]>0 || cx<=0 || cz<=0 || run.length<2) return; const pa=run[Math.max(0, i-1)], pb=run[Math.min(run.length-1, i+1)], up=-(pb[0]-pa[0])>0, y=run[i][1], q=pos.length/3;
        [[cx, cz], [cx, -cz], [-cx, -cz], [-cx, cz]].forEach(([x, z])=>{ pos.push(x, y, z); nor.push(0, up ? 1 : -1, 0); uv.push(o.fitTop ? 0.5+x/W : 0.5+x/tile, o.fitTop ? 0.5-z/D : 0.5-z/tile); });
        if(up) idx.push(q, q+1, q+2, q, q+2, q+3); else idx.push(q, q+2, q+1, q, q+3, q+2); });
      s0+=L[L.length-1]; });
    return geo(pos, nor, uv, idx); }
  // a rounded box w by h by d, its base on y=0, centred in x and z, its edges rounded at e
  function rbox(w, h, d, e, o){ e=Math.min(e, w/2-0.01, h/2-0.01, d/2-0.01); const k=(o && o.seg)||3, prof=[[0, 0]];
    for(let i=1;i<=k;i++){ const t=i/k*Math.PI/2; prof.push([e*Math.sin(t), e-e*Math.cos(t)]); }
    for(let i=0;i<k;i++){ const t=i/k*Math.PI/2; prof.push([e*Math.cos(t), h-e+e*Math.sin(t)]); } prof.push([0, h]);
    return rrevolve(prof, w/2-e, d/2-e, Object.assign({ nc:k }, o||{})); }
  // a tube along a path of points [x, y, z] (corners rounded first by roundPath): r a number or r(t) along it, o.n round,
  // o.flat squashes it across (a ladle's flat handle), o.caps closes its ends
  function roundPath(pts, rad, k){ k=k||3; const out=[pts[0]];
    for(let i=1;i<pts.length-1;i++){ const P=new THREE.Vector3(...pts[i]), A=new THREE.Vector3(...pts[i-1]), B=new THREE.Vector3(...pts[i+1]), da=A.clone().sub(P), db=B.clone().sub(P), ra=Math.min(rad, da.length()*0.45), rb=Math.min(rad, db.length()*0.45);
      const p0=P.clone().add(da.normalize().multiplyScalar(ra)), p1=P.clone().add(db.normalize().multiplyScalar(rb));
      for(let j=0;j<=k;j++){ const t=j/k, q=p0.clone().multiplyScalar((1-t)*(1-t)).add(P.clone().multiplyScalar(2*t*(1-t))).add(p1.clone().multiplyScalar(t*t)); out.push([q.x, q.y, q.z]); } }
    out.push(pts[pts.length-1]); return out; }
  function tube(pts, rad, o){ o=o||{}; const n=o.n||8, P=pts.map(p=>new THREE.Vector3(...p)), M=P.length, pos=[], nor=[], uv=[], idx=[];
    const T=P.map((p, i)=>P[Math.min(M-1, i+1)].clone().sub(P[Math.max(0, i-1)]).normalize());
    let N=o.up ? new THREE.Vector3(...o.up) : new THREE.Vector3(0, 1, 0); if(Math.abs(N.dot(T[0]))>0.95) N=new THREE.Vector3(1, 0, 0); N.sub(T[0].clone().multiplyScalar(N.dot(T[0]))).normalize();
    const Ns=[N]; for(let i=1;i<M;i++){ const q=Ns[i-1].clone(); q.sub(T[i].clone().multiplyScalar(q.dot(T[i]))); if(q.lengthSq()<1e-8) q.copy(Ns[i-1]); Ns.push(q.normalize()); }
    const len=[0]; for(let i=1;i<M;i++) len.push(len[i-1]+P[i].distanceTo(P[i-1])); const total=len[M-1]||1, fl=o.flat||1;
    for(let i=0;i<M;i++){ const B=new THREE.Vector3().crossVectors(T[i], Ns[i]).normalize(), t=len[i]/total, r=typeof rad==='function' ? rad(t) : rad;
      for(let j=0;j<=n;j++){ const a=j/n*TAU, c=Math.cos(a), s=Math.sin(a), d=Ns[i].clone().multiplyScalar(c*fl).add(B.clone().multiplyScalar(s)), nn=Ns[i].clone().multiplyScalar(c/fl).add(B.clone().multiplyScalar(s)).normalize();
        pos.push(P[i].x+d.x*r, P[i].y+d.y*r, P[i].z+d.z*r); nor.push(nn.x, nn.y, nn.z); uv.push(j/n, len[i]/(o.tile||total)); } }
    for(let i=0;i<M-1;i++) for(let j=0;j<n;j++){ const A=i*(n+1)+j, B=A+n+1; idx.push(A, A+1, B, B, A+1, B+1); }
    if(o.caps) [0, M-1].forEach((i, e)=>{ const c=pos.length/3, d=e ? T[i] : T[i].clone().negate(); pos.push(P[i].x, P[i].y, P[i].z); nor.push(d.x, d.y, d.z); uv.push(0.5, 0.5);
      for(let j=0;j<n;j++){ const A=i*(n+1)+j; if(e) idx.push(c, A, A+1); else idx.push(c, A+1, A); } });
    return geo(pos, nor, uv, idx); }
  // smooth a flat-shaded geometry's normals where faces meet at less than `deg` (an extruded board's bevels)
  function smooth(g, deg){ g=g.index ? g.toNonIndexed() : g; const P=g.attributes.position, n=P.count, fn=[], key=i=>`${Math.round(P.getX(i)*100)},${Math.round(P.getY(i)*100)},${Math.round(P.getZ(i)*100)}`, by=new Map(), a=new THREE.Vector3(), b=new THREE.Vector3(), c=new THREE.Vector3();
    for(let f=0;f<n/3;f++){ a.fromBufferAttribute(P, 3*f); b.fromBufferAttribute(P, 3*f+1); c.fromBufferAttribute(P, 3*f+2); fn.push(b.clone().sub(a).cross(c.clone().sub(a)).normalize()); }
    for(let i=0;i<n;i++){ const k=key(i); if(!by.has(k)) by.set(k, []); by.get(k).push(i); }
    const out=new Float32Array(n*3), cos=Math.cos(deg*Math.PI/180);
    for(let i=0;i<n;i++){ const f=fn[Math.floor(i/3)], s=new THREE.Vector3(); by.get(key(i)).forEach(j=>{ const q=fn[Math.floor(j/3)]; if(q.dot(f)>=cos) s.add(q); }); s.normalize(); out.set([s.x, s.y, s.z], i*3); }
    g.setAttribute('normal', new THREE.BufferAttribute(out, 3)); return g; }
  // UVs from where each face looks, at true size (boards, blocks): the grain along y on a face that looks along z
  function boxUV(g, tile){ const P=g.attributes.position, N=g.attributes.normal, uv=new Float32Array(P.count*2);
    for(let i=0;i<P.count;i++){ const nx=Math.abs(N.getX(i)), ny=Math.abs(N.getY(i)), nz=Math.abs(N.getZ(i)), x=P.getX(i), y=P.getY(i), z=P.getZ(i);
      if(nz>=nx && nz>=ny){ uv[2*i]=x/tile; uv[2*i+1]=y/tile; } else if(nx>=ny){ uv[2*i]=z/tile; uv[2*i+1]=y/tile; } else { uv[2*i]=x/tile; uv[2*i+1]=z/tile; } }
    g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); return g; }
  // a flat shape (THREE.Shape, mm, in x and y) made solid t thick with its edges rounded: a board, a spatula
  function slab(shape, t, e, o){ const g=new THREE.ExtrudeGeometry(shape, { depth:Math.max(0.1, t-2*e), bevelEnabled:true, bevelThickness:e, bevelSize:e*0.9, bevelSegments:(o && o.seg)||2, curveSegments:(o && o.curve)||10 });
    g.translate(0, 0, -(t-2*e)/2); return boxUV(smooth(g, 40), (o && o.tile)||160); }
  const rrect=(s, x0, y0, w, h, r)=>{ s.moveTo(x0+r, y0); s.lineTo(x0+w-r, y0); s.quadraticCurveTo(x0+w, y0, x0+w, y0+r); s.lineTo(x0+w, y0+h-r); s.quadraticCurveTo(x0+w, y0+h, x0+w-r, y0+h); s.lineTo(x0+r, y0+h); s.quadraticCurveTo(x0, y0+h, x0, y0+h-r); s.lineTo(x0, y0+r); s.quadraticCurveTo(x0, y0, x0+r, y0); return s; };

  // where a part goes: x, y, z in mm, then turned about y (ry), tipped about its own x (rx) and z (rz), and scaled
  const _e=new THREE.Euler(), _q=new THREE.Quaternion();
  function M(x, y, z, ry, rx, rz, sx, sy, sz){ _e.set(rx||0, ry||0, rz||0, 'YXZ'); _q.setFromEuler(_e); const s=sx==null ? 1 : sx;
    return new THREE.Matrix4().compose(new THREE.Vector3(x||0, y||0, z||0), _q.clone(), new THREE.Vector3(s, sy==null ? s : sy, sz==null ? s : sz)); }
  const MUL=(a, b)=>new THREE.Matrix4().multiplyMatrices(a, b);

  // a prop's parts, each a geometry, a material's name, where it goes, a colour (for a material that takes one) and a
  // window on its texture; built as one geometry per material
  function Kit(){ this.parts=[]; this.at=null; }
  Kit.prototype.add=function(g, mk, m4, o){ const m=this.at ? (m4 ? MUL(this.at, m4) : this.at.clone()) : m4||null; this.parts.push({ geo:g, mk, m4:m, col:o && o.col || null, uvT:o && o.uvT || null }); return this; };
  // what is added inside fn goes where m4 puts it (a jar in a set, a set on a tray)
  Kit.prototype.within=function(m4, fn){ const was=this.at; this.at=was ? MUL(was, m4) : m4; try{ fn(); } finally { this.at=was; } return this; };
  function merge(parts){ let nv=0, ni=0; parts.forEach(p=>{ nv+=p.geo.attributes.position.count; ni+=p.geo.index ? p.geo.index.count : p.geo.attributes.position.count; });
    const pos=new Float32Array(nv*3), nor=new Float32Array(nv*3), uv=new Float32Array(nv*2), col=parts.some(p=>p.col) ? new Float32Array(nv*3) : null, idx=nv>65535 ? new Uint32Array(ni) : new Uint16Array(ni);
    const v=new THREE.Vector3(), nm=new THREE.Matrix3(); let ov=0, oi=0;
    parts.forEach(p=>{ const g=p.geo, P=g.attributes.position, N=g.attributes.normal, U=g.attributes.uv, m=p.m4, T=p.uvT, c=p.col||WHITE; if(m) nm.getNormalMatrix(m);
      for(let i=0;i<P.count;i++){ const q=ov+i; v.fromBufferAttribute(P, i); if(m) v.applyMatrix4(m); pos[q*3]=v.x; pos[q*3+1]=v.y; pos[q*3+2]=v.z;
        if(N){ v.fromBufferAttribute(N, i); if(m) v.applyMatrix3(nm).normalize(); nor[q*3]=v.x; nor[q*3+1]=v.y; nor[q*3+2]=v.z; }
        if(U){ let a=U.getX(i), b=U.getY(i); if(T){ a=T[0]+a*T[2]; b=T[1]+b*T[3]; } uv[q*2]=a; uv[q*2+1]=b; }
        if(col){ col[q*3]=c.r; col[q*3+1]=c.g; col[q*3+2]=c.b; } }
      if(g.index) for(let i=0;i<g.index.count;i++) idx[oi++]=g.index.getX(i)+ov; else for(let i=0;i<P.count;i++) idx[oi++]=ov+i;
      ov+=P.count; });
    const g=new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    if(col) g.setAttribute('color', new THREE.BufferAttribute(col, 3)); g.setIndex(new THREE.BufferAttribute(idx, 1)); return g; }

  // shapes cached by what they are, so a hundred jars share one
  const SHAPES=new Map();
  const shape=(key, make)=>{ if(!SHAPES.has(key)) SHAPES.set(key, make()); return SHAPES.get(key); };
  const P=(name, prof, o)=>shape(name+'|'+JSON.stringify(o||{})+(o && o.rf ? String(o.rf) : '')+'|'+JSON.stringify(prof), ()=>revolve(prof, o));

  /* ================= the props ================= */
  const KINDS=[], KIND={};
  function kind(id, name, group, budget, variants, build){ const K={ id, name, group, budget, variants, build }; KINDS.push(K); KIND[id]=K; }
  const SPICE={ haldi:'#e2a118', mirch:'#b2291b', dhania:'#9d8a4c', garam:'#6b3f23', jeera:'#8a6a43', rai:'#3c2b25', methi:'#c79a3f', hing:'#d6c69d', ajwain:'#9a8b69', saunf:'#7d8c4b', kalonji:'#1f1b1a', elaichi:'#8a9a5b' };
  const SPICE_TEX={ jeera:'seed-long', ajwain:'seed-long', saunf:'seed-long', elaichi:'seed-long', rai:'seed-round', methi:'seed-round', kalonji:'seed-round' };
  const spiceMat=s=>'spice:'+(SPICE_TEX[s]||'powder');
  const segs=R=>R>45 ? 44 : R>28 ? 36 : 28;

  /* ---------------- glass jars ---------------- */
  // shapes in mm: R the body's radius, H to the rim, neck the mouth's outer radius, sh the shoulder's height (0: straight)
  const JAR={ tall:{ R:50, H:192, neck:50, sh:0, lid:'wood' }, squat:{ R:62, H:118, neck:62, sh:0, lid:'wood' }, apothecary:{ R:58, H:172, neck:41, sh:32, lid:'glass' },
    screw:{ R:46, H:166, neck:40, sh:12, lid:'steel' }, mini:{ R:36, H:112, neck:36, sh:0, lid:'wood' }, spice:{ R:23, H:92, neck:20, sh:6, lid:'black' } };
  const GLASS_T=2.6, BASE_T=7;
  function jarGlass(J){ const R=J.R, H=J.H, nk=J.neck, t=J.R<30 ? 1.8 : GLASS_T, b=J.R<30 ? 4.5 : BASE_T, out=[[0, 0], [R-7, 0], [R-3, 0.6], [R-0.9, 2.6], [R, 6.5]], inn=[]; let y0=H;
    if(J.sh>0){ y0=H-J.sh-12; out.push([R, y0], [R-0.2*(R-nk), y0+J.sh*0.34], [R-0.58*(R-nk), y0+J.sh*0.72], [nk+1.2, y0+J.sh*0.96], [nk, y0+J.sh+1.5], [nk, H-2.2]);
      inn.push([nk-t, y0+J.sh+1.5], [nk-t+1.2, y0+J.sh*0.96-t*0.6], [R-t-0.58*(R-nk), y0+J.sh*0.72-t*0.8], [R-t-0.2*(R-nk), y0+J.sh*0.34-t*0.9], [R-t, y0-t*0.5]); }
    else out.push([R, H-2.2]);
    return out.concat([[nk-0.35, H-0.5], [nk-t*0.5, H], [nk-t+0.35, H-0.5], [nk-t, H-2.2]], inn, [[R-t, b+5], [R-t-1.4, b+1.4], [R-t-5, b], [0, b]]); }
  // what a jar holds, up to `level` of its body, a little heaped
  function jarFill(kit, J, fill, level, x, z){ const t=J.R<30 ? 1.8 : GLASS_T, b=J.R<30 ? 4.5 : BASE_T, rf=J.R-t-0.5, top=J.sh>0 ? J.H-J.sh-12 : J.H-16, hf=b+3+clamp(level, 0.08, 1)*(top-b-3), heap=fill==='sugar' ? 2 : fill==='pasta' ? 7 : 4, n=segs(J.R);
    if(fill==='cookies') return cookies(kit, rf, b, hf, x, z);
    const prof=[[0, b+0.3], [rf-4, b+0.3], [rf-0.9, b+1.6], [rf, b+5], [rf, hf, true], [rf-2.5, hf+heap*0.3], [rf*0.55, hf+heap*0.8], [0, hf+heap]];
    const isSpice=!!SPICE[fill];
    kit.add(P('fill', prof, { n, tile:isSpice ? FILL[SPICE_TEX[fill]||'seed-long'].tile*1.6 : FILL[fill].tile, R:rf }), isSpice ? spiceMat(fill) : 'fill:'+fill, M(x, 0, z), isSpice ? { col:lin(SPICE[fill]) } : null); }
  // round biscuits stacked, a few leant at the side (golden, with chips and cracks)
  const cookieTex=()=>pair('cookie', 256, 256, (x, h, W, H)=>{ const R=rng(21); x.fillStyle='#c58b45'; x.fillRect(0, 0, W, H); h.fillStyle='#808080'; h.fillRect(0, 0, W, H);
    for(let i=0;i<900;i++){ const r=1+R()*3, px=R()*W, py=R()*H; x.fillStyle=R()<0.5 ? 'rgba(232,180,110,0.35)' : 'rgba(140,85,35,0.3)'; x.beginPath(); x.arc(px, py, r, 0, TAU); x.fill(); h.fillStyle=R()<0.5 ? 'rgba(255,255,255,0.3)' : 'rgba(0,0,0,0.3)'; h.beginPath(); h.arc(px, py, r, 0, TAU); h.fill(); }
    for(let i=0;i<26;i++){ const r=5+R()*8, px=R()*W, py=R()*H; wrapped(W, H, px, py, r, (X, Y)=>{ x.fillStyle='#3b2112'; x.beginPath(); for(let k=0;k<7;k++){ const a=k/7*TAU, rr=r*(0.75+R()*0.35); k ? x.lineTo(X+Math.cos(a)*rr, Y+Math.sin(a)*rr) : x.moveTo(X+Math.cos(a)*rr, Y+Math.sin(a)*rr); } x.fill(); h.fillStyle='#fff'; h.beginPath(); h.arc(X, Y, r*0.9, 0, TAU); h.fill(); }); }
    x.strokeStyle='rgba(110,65,25,0.5)'; x.lineWidth=1.4; for(let i=0;i<14;i++){ let px=R()*W, py=R()*H; x.beginPath(); x.moveTo(px, py); for(let k=0;k<5;k++){ px+=(R()-0.5)*30; py+=(R()-0.5)*30; x.lineTo(px, py); } x.stroke(); } });
  function cookies(kit, rf, b, hf, x, z){ const R=rng(hash('cookies'+rf)), cr=Math.min(31, rf*0.62), th=8.5, prof=[[0, 0], [cr-3, 0], [cr-0.6, 1.4], [cr, 3.6], [cr-0.4, th-2.4], [cr-2.5, th-0.4], [cr-6, th], [0, th+0.6]];
    const g=P('cookie', prof, { n:20, tile:62, R:cr }); let y=b+0.5; const cx=x-(rf-cr)*0.35;
    while(y+th<hf){ kit.add(g, 'cookie', M(cx+(R()-0.5)*4, y, z+(R()-0.5)*4, R()*TAU, (R()-0.5)*0.06, (R()-0.5)*0.06)); y+=th+0.4; }
    // and one stood on its edge against the glass, where there is room
    if(rf-cr*2>-cr && hf-b>cr*2+6) kit.add(g, 'cookie', M(x+rf-th-1.2, b+cr+1, z, Math.PI/2+0.3, 0, -Math.PI/2+0.08)); }
  const LID_H={ wood:17, glass:30, steel:19, black:12 };
  function jarLid(kit, J, lid, wood, x, z){ const H=J.H, nk=J.neck, t=J.R<30 ? 1.8 : GLASS_T, ri=nk-t-1.4, Rl=nk+1.4, n=segs(J.R), m=M(x, 0, z);
    if(lid==='wood'){ kit.add(P('lid-wood', [[0, H-13], [ri-1, H-13], [ri, H-12], [ri, H+0.5, true], [Rl-2.5, H+0.5], [Rl-0.6, H+1.6], [Rl, H+4], [Rl, H+12.5], [Rl-1, H+15], [Rl-3.5, H+16.4], [0, H+16.8]], { n, tile:160 }), 'wood-oiled:'+(wood||'bamboo'), m);
      kit.add(P('seal', [[ri, H-10.5], [ri+1.2, H-10], [ri+1.2, H-2.5], [ri, H-2]], { n }), 'silicone', m); return; }
    if(lid==='glass'){ const r=nk-t-0.8; kit.add(P('lid-glass', [[0, H-9], [r-1, H-9], [r, H-8], [r, H, true], [Rl+1, H+0.2], [Rl+1.8, H+1.6], [Rl+1.4, H+4.2], [Rl-3, H+6.2], [14, H+8], [7, H+10, true], [7, H+15], [12, H+18], [14, H+23], [11.5, H+28], [6, H+30], [0, H+30.4]], { n }), 'glass', m); return; }
    if(lid==='steel'){ kit.add(P('lid-steel', [[nk-t+0.3, H-3], [Rl+0.8, H-3, true], [Rl+1.2, H-1.8], [Rl+1.2, H+15], [Rl+0.4, H+17.5], [Rl-2, H+18.6, true], [Rl-4, H+18.6], [Rl-5, H+18.2], [0, H+18.4]], { n }), 'steel', m); return; }
    if(lid==='black'){ kit.add(P('lid-black', [[nk-t+0.2, H-2], [Rl+0.6, H-2, true], [Rl+0.8, H-1], [Rl+0.8, H+9.5], [Rl, H+11.5], [Rl-2, H+12, true], [0, H+12]], { n }), 'black-steel', m); } }
  function jar(kit, o, x, z){ const J=Object.assign({}, JAR[o.shape||'tall']); if(o.scale){ J.R*=o.scale; J.neck*=o.scale; J.H*=o.scale; }
    kit.add(P('glass', jarGlass(J), { n:segs(J.R) }), 'glass', M(x, 0, z));
    jarFill(kit, J, o.fill, o.level==null ? 0.7 : o.level, x, z);
    jarLid(kit, J, o.lid||J.lid, o.wood, x, z);
    if(o.label){ const span=J.R<30 ? 0.78 : 0.6, h=J.R*span*1.0, y0=J.sh>0 ? (J.H-J.sh-12)*0.42 : J.H*0.42;
      kit.add(P('label', [[J.R+0.2, y0], [J.R+0.2, y0+h]], { n:16, a0:-span, a1:span, fit:'y' }), 'label:'+o.label, M(x, 0, z), { uvT:labelCell(o.name||NAMES[o.fill]||'RICE') }); }
    return J; }
  const NAMES={ rice:'RICE', dal:'TOOR DAL', rajma:'RAJMA', pasta:'PENNE', sugar:'SUGAR', coffee:'COFFEE', cookies:'COOKIES', moong:'MOONG', masoor:'MASOOR', chana:'CHANA', haldi:'HALDI', jeera:'JEERA', rai:'RAI', mirch:'MIRCH', dhania:'DHANIA', garam:'GARAM MASALA', methi:'METHI', ajwain:'AJWAIN', hing:'HING', saunf:'SAUNF', elaichi:'ELAICHI', kalonji:'KALONJI' };
  kind('glass-jar', 'Glass jar', 'Jars and canisters', 6000, [
    { id:'rice', name:'Basmati rice, tall, bamboo lid', opts:{ fill:'rice', level:0.72, shape:'tall' } },
    { id:'dal', name:'Toor dal, squat', opts:{ fill:'dal', level:0.62, shape:'squat', wood:'acacia' } },
    { id:'rajma', name:'Rajma, apothecary jar', opts:{ fill:'rajma', level:0.8, shape:'apothecary' } },
    { id:'pasta', name:'Penne, tall', opts:{ fill:'pasta', level:0.55, shape:'tall', wood:'acacia', label:'black' } },
    { id:'sugar', name:'Sugar, screw top', opts:{ fill:'sugar', level:0.6, shape:'screw' } },
    { id:'coffee', name:'Coffee beans, small', opts:{ fill:'coffee', level:0.68, shape:'mini', wood:'walnut' } },
    { id:'cookies', name:'Cookies, apothecary jar', opts:{ fill:'cookies', level:0.75, shape:'apothecary' } },
    { id:'moong', name:'Moong, squat, kraft label', opts:{ fill:'moong', level:0.48, shape:'squat', label:'kraft' } },
  ], (kit, o)=>jar(kit, o, 0, 0));
  // jars in a row, each its own fill, size and level
  function jarRow(kit, list, gap){ let x=0; const placed=list.map(o=>{ const J=Object.assign({}, JAR[o.shape||'tall']), R=J.R*(o.scale||1); const at=x+R; x+=2*R+(gap||14); return [o, at]; }); const mid=(x-(gap||14))/2;
    placed.forEach(([o, at], i)=>jar(kit, o, at-mid, (i%2 ? -6 : 4))); }
  kind('glass-jars', 'Glass jars, a set', 'Jars and canisters', 15000, [
    { id:'pulses', name:'Dal, moong, rajma', opts:{ set:[{ fill:'dal', shape:'tall', level:0.7 }, { fill:'moong', shape:'mini', level:0.6 }, { fill:'rajma', shape:'squat', level:0.55 }] } },
    { id:'breakfast', name:'Coffee, sugar, cookies', opts:{ set:[{ fill:'coffee', shape:'mini', level:0.7, wood:'walnut' }, { fill:'sugar', shape:'mini', level:0.5, wood:'walnut', scale:0.86 }, { fill:'cookies', shape:'apothecary', level:0.7 }] } },
    { id:'pantry', name:'Rice, penne, chana (labelled)', opts:{ set:[{ fill:'rice', shape:'tall', level:0.78, label:'black' }, { fill:'pasta', shape:'tall', level:0.5, label:'black', scale:0.86 }, { fill:'chana', shape:'squat', level:0.6, label:'black' }] } },
    { id:'apothecary', name:'Three apothecary jars', opts:{ set:[{ fill:'masoor', shape:'apothecary', level:0.7 }, { fill:'rice', shape:'apothecary', level:0.55, scale:0.85 }, { fill:'coffee', shape:'apothecary', level:0.6, scale:0.72 }] } },
  ], (kit, o)=>jarRow(kit, o.set, 16));

  /* ---------------- steel ---------------- */
  // a stainless steel dabba: a tin with a cap lid down over its top, two rings pressed round it, mirror polished
  function dabba(kit, R, H, x, y, z, mk){ const L=clamp(H*0.18, 14, 24), lr=R+1.3, n=48;
    kit.add(P('dabba', [[0, 0], [R-4, 0], [R-1.2, 0.7], [R, 3], [R, 14], [R-0.7, 15.2], [R, 16.4], [R, H-L-12], [R-0.7, H-L-10.8], [R, H-L-9.6], [R, H-L-1], [R-0.5, H-L],
      [lr, H-L, true], [lr+0.35, H-L+1.4], [lr+0.35, H-1.6], [lr, H-0.4], [lr-1.6, H+0.3], [lr-4, H+0.6, true], [lr-6.5, H+1.6], [lr-9, H+2.1], [0, H+3]], { n }), mk||'mirror', M(x, y||0, z)); return H+3; }
  // a tiffin: tiers stacked in a frame, a handle over the top
  function tiffin(kit, R, tiers, th){ let y=0; const n=44;
    for(let i=0;i<tiers;i++){ kit.add(P('tier', [[0, 0], [R-6, 0], [R-2, 0.8], [R-0.6, 2.6], [R-0.6, 5, true], [R, 5.4], [R, th-6], [R+1.4, th-5], [R+1.6, th-3.4], [R+0.6, th-2], [R-2, th-2.6, true], [R-2, th-0.6], [R-6, th], [0, th]], { n }), 'mirror', M(0, y, 0)); y+=th-1.2; }
    kit.add(P('tiffin-lid', [[0, y-2], [R+1.8, y-2, true], [R+2.2, y-0.5], [R+1.8, y+3], [R-6, y+7], [R-24, y+10], [0, y+11]], { n }), 'mirror', null);
    [-1, 1].forEach(sx=>{ kit.add(tube([[sx*(R+4), 8, 0], [sx*(R+4), y+18, 0]], 2.2, { n:8, flat:3.4, up:[0, 0, 1], caps:true }), 'steel', null); });
    kit.add(tube(roundPath([[-(R+4), y+14, 0], [-(R+4), y+40, 0], [R+4, y+40, 0], [R+4, y+14, 0]], 14, 4), 3.2, { n:10 }), 'steel', null); }
  kind('steel-dabba', 'Steel dabbas', 'Steel and brass', 9000, [
    { id:'trio', name:'Three dabbas, tall to short', opts:{ set:[[56, 180], [62, 132], [70, 92]] } },
    { id:'stack', name:'Two stacked, one beside', opts:{ stack:true } },
    { id:'tall', name:'One tall dabba', opts:{ set:[[58, 196]] } },
    { id:'tiffin', name:'A three-tier tiffin', opts:{ tiffin:3 } },
  ], (kit, o)=>{ if(o.tiffin) return tiffin(kit, 68, o.tiffin, 68);
    if(o.stack){ const h1=dabba(kit, 74, 86, -40, 0, 0); dabba(kit, 74, 74, -40, h1, 0); dabba(kit, 54, 150, 80, 0, -10); return; }
    let x=0; const xs=o.set.map(([R])=>{ const at=x+R; x+=2*R+12; return at; }); o.set.forEach(([R, H], i)=>dabba(kit, R, H, xs[i]-(x-12)/2, 0, i%2 ? -8 : 0)); });

  /* ---------------- the masala dabba ---------------- */
  const MASALA=['haldi', 'mirch', 'jeera', 'rai', 'dhania', 'garam', 'methi'];
  function katori(kit, r0, r1, h, x, z, mk, inMk){ kit.add(P('katori', [[0, 0], [r0-2, 0], [r0, 1.2], [r1, h-1.4], [r1+0.7, h-0.4], [r1+0.2, h+0.3], [r1-0.7, h-0.6, true], [r0-1, 1.6], [0, 1.6]], { n:28 }), mk||'mirror', M(x, 0, z)); }
  // a spice heaped in a katori r0 at its foot to r1 at its rim kh up, filled to yt
  function mound(kit, r0, r1, kh, yt, spice, x, z){ const at=y=>r0+(r1-r0)*clamp(y/kh, 0, 1)-1.2, r=at(yt); kit.add(P('mound', [[0, 2], [at(2), 2], [at(yt*0.5), yt*0.5], [r, yt, true], [r*0.85, yt+1.3], [r*0.45, yt+3.4], [0, yt+4.4]], { n:24, tile:FILL[SPICE_TEX[spice]||'seed-long'].tile*1.6, R:r }), spiceMat(spice), M(x, 0, z), { col:lin(SPICE[spice]) }); }
  function spoon(kit, mk, len, br, x, y, z, ry, rx){ const m=M(x, y, z, ry, rx); kit.within(m, ()=>{
    kit.add(P('spoon-bowl', [[0, 0], [br*0.7, 0.3], [br, 2.4], [br+0.3, 3.4, true], [br-0.6, 3.1], [br*0.65, 1.2], [0, 0.9]], { n:16 }), mk, M(0, 0, 0, 0, 0, 0, 1, 1, 0.72));
    kit.add(tube([[0, 3, -br*0.62], [0, 6, -br-len*0.35], [0, 9, -br-len]], (t)=>mix(1.6, 2.6, t), { n:6, flat:2.4, caps:true }), mk, null); }); }
  kind('masala-dabba', 'Masala dabba', 'Steel and brass', 12000, [
    { id:'steel', name:'Steel, open, its spoon', opts:{ box:'steel' } },
    { id:'glass-lid', name:'Steel with a glass lid', opts:{ box:'steel', glassLid:true } },
    { id:'wood', name:'Acacia wood', opts:{ box:'wood' } },
  ], (kit, o)=>{ const R0=112, H=64, wood=o.box==='wood', mk=wood ? 'wood-oiled:acacia' : 'mirror', inMk=wood ? 'wood-oiled:acacia' : 'steel-in';
    if(wood){ kit.add(P('mbox-wood', [[0, 0], [R0-4, 0], [R0-0.8, 1.4], [R0, 5], [R0, H-4], [R0-1.2, H-0.8], [R0-4.5, H], [R0-8, H-1.2, true], [R0-8, 7], [R0-10, 5], [0, 5]], { n:56, tile:160 }), mk, null); }
    else { kit.add(P('mbox', [[0, 0], [R0-5, 0], [R0-1.2, 0.8], [R0, 4], [R0, H-2], [R0+1.3, H-0.6], [R0+1.2, H+0.9], [R0-0.2, H+1.1], [R0-0.9, H, true]], { n:56 }), mk, null);
      kit.add(P('mbox-in', [[R0-0.9, H], [R0-0.9, 4], [R0-4, 1.6], [0, 1.6]], { n:56 }), inMk, null); }
    const pos=[[0, 0]].concat([0, 1, 2, 3, 4, 5].map(k=>[Math.sin(k*TAU/6)*70, Math.cos(k*TAU/6)*70])), base=wood ? 5 : 1.6;
    pos.forEach(([x, z], i)=>{ kit.within(M(0, base, 0), ()=>{ const kh=wood ? H-11 : H-8; katori(kit, 22, 33, kh, x, z, wood ? 'wood-oiled:mango' : 'mirror'); mound(kit, 22, 33, kh, kh-13-(i%3)*3, MASALA[i], x, z); }); });
    spoon(kit, wood ? 'wood-oiled:teak' : 'mirror', 58, 11, 18, base+H-14, 20, 0.6, -0.05);
    if(o.glassLid) kit.add(P('mlid', [[0, H+1], [R0+2, H+1, true], [R0+2.6, H+2], [R0+2.6, H+4.5], [R0+1.6, H+5.4, true], [0, H+5.4]], { n:56 }), 'glass', null); });

  /* ---------------- brass and copper ---------------- */
  const sc=(prof, s, sy)=>prof.map(p=>p[2] ? [p[0]*s, p[1]*(sy||s), true] : [p[0]*s, p[1]*(sy||s)]);
  const inOf=mk=>/^brass/.test(mk) ? 'brass-in' : /^copper/.test(mk) ? 'copper-in' : 'steel-in';
  // a lota: a round belly on a turned foot, a neck and a lip flared out; darker inside, where the room's light does not reach
  const LOTA=[[0, 0], [40, 0], [42, 1.2], [41, 4, true], [37, 6], [44, 15], [57, 33], [63, 52], [59, 72], [49, 88], [37, 100], [31, 108], [32, 115], [38, 121], [43, 124], [43.4, 125.6], [41.6, 126.2, true]];
  const LOTA_IN=[[41.6, 126.2], [36, 122.5], [30.3, 116], [29.4, 108], [0, 100]];
  function lota(kit, s, x, z, mk){ const m=M(x, 0, z); kit.add(P('lota', sc(LOTA, s), { n:40 }), mk, m); kit.add(P('lota-in', sc(LOTA_IN, s), { n:40 }), inOf(mk), m); }
  // a handi: a cooking pot with a rolled rim and a domed lid with a knob
  const HANDI=[[0, 0], [62, 0], [66, 1], [66, 3, true], [72, 5], [86, 16], [94, 38], [95, 62], [91, 82], [88, 91], [90, 96], [94, 99], [95, 100.6], [93.4, 101.6], [90.4, 100.6, true]];
  const HANDI_IN=[[90.4, 100.6], [86.6, 92], [89.6, 82], [92.6, 62], [91.6, 38], [84, 18], [0, 8]];
  const HANDI_LID=[[0, 99.5], [90, 99.5, true], [92.6, 100.6], [91.4, 103.4, true], [86, 106.5], [68, 115], [40, 121.5], [17, 124, true], [11, 125.5], [11.5, 130], [16, 134], [15.4, 138.5], [9, 141.4], [0, 142]];
  function handi(kit, s, x, z, mk, knob){ const m=M(x, 0, z); kit.add(P('handi', sc(HANDI, s), { n:48 }), mk, m); kit.add(P('handi-in', sc(HANDI_IN, s), { n:48 }), inOf(mk), m);
    kit.add(P('handi-lid', sc(HANDI_LID.slice(0, 8), s), { n:48 }), mk, m); kit.add(P('handi-knob', sc(HANDI_LID.slice(7), s), { n:24 }), knob||mk, m); }
  // a tumbler, a little wider at its mouth; out and in
  const TUMBLER=[[0, 0], [29, 0], [30.5, 1.2], [30.5, 4, true], [31, 8], [35.5, 104], [36.2, 107], [35.6, 108.6], [34.6, 108.2, true]];
  const TUMBLER_IN=[[34.6, 108.2], [33.8, 104], [29.6, 10], [0, 9]];
  function tumbler(kit, s, x, z, mk, sy){ const m=M(x, 0, z); kit.add(P('tumbler', sc(TUMBLER, s, sy), { n:36 }), mk, m); kit.add(P('tumbler-in', sc(TUMBLER_IN, s, sy), { n:36 }), inOf(mk), m); }
  kind('brass-vessels', 'Brass vessels', 'Steel and brass', 9000, [
    { id:'lotas', name:'Two lotas', opts:{ v:'lotas' } }, { id:'handi', name:'A handi with its lid', opts:{ v:'handi' } },
    { id:'tumblers', name:'Three tumblers', opts:{ v:'tumblers' } }, { id:'set', name:'Lota, handi, tumbler', opts:{ v:'set' } },
  ], (kit, o)=>{ const B='brass';
    if(o.v==='lotas'){ lota(kit, 1.1, -42, 0, B); lota(kit, 0.78, 66, 18, B); }
    else if(o.v==='handi') handi(kit, 1, 0, 0, B);
    else if(o.v==='tumblers'){ tumbler(kit, 1, -76, 0, B); tumbler(kit, 1, 0, -6, B); tumbler(kit, 0.86, 72, 10, B, 0.8); }
    else { handi(kit, 0.78, -70, -10, B); lota(kit, 0.95, 64, -14, B); tumbler(kit, 0.85, 40, 74, B); } });
  // a copper jug: hammered, its lip drawn into a spout, a strap handle
  const JUG=[[0, 0], [48, 0], [50, 1.5], [50, 4, true], [55, 14], [64, 42], [66, 62], [62, 92], [53, 122], [47, 146], [47, 165], [51, 182], [55, 192], [56.6, 195], [55.6, 196.6], [54, 196, true]];
  const JUG_IN=[[54, 196], [50, 186], [44.5, 166], [45, 146], [0, 138]];
  const spout=(r, y, a)=>r+18*Math.pow(Math.max(0, Math.cos(a-Math.PI/2)), 8)*Math.max(0, Math.min(1, (y-160)/36));
  function jug(kit, x, z, mk){ const m=M(x, 0, z); kit.add(P('jug', JUG, { n:48, rf:spout }), mk, m); kit.add(P('jug-in', JUG_IN, { n:48, rf:spout }), 'copper-in', m);
    kit.add(tube(roundPath([[-50, 182, 0], [-84, 176, 0], [-94, 128, 0], [-78, 82, 0], [-62, 70, 0]], 24, 5), 4.2, { n:8, flat:2.2, up:[0, 0, 1], caps:true }), 'copper-plain', m); }
  const BOTTLE=[[0, 0], [33, 0], [35, 1.5], [36, 5], [36, 186], [34, 204], [27, 218], [19.5, 227], [18, 234, true]];
  const BOTTLE_CAP=[[0, 232], [19.6, 232, true], [20, 233.5], [20, 254], [19, 256.6], [16.4, 257.6], [0, 258]];
  kind('copper-vessels', 'Copper vessels', 'Steel and brass', 8000, [
    { id:'jug', name:'A hammered jug', opts:{ v:'jug' } }, { id:'bottle', name:'A water bottle and a tumbler', opts:{ v:'bottle' } },
    { id:'handi', name:'A handi, brass knob', opts:{ v:'handi' } }, { id:'set', name:'Jug and two tumblers', opts:{ v:'set' } },
  ], (kit, o)=>{
    if(o.v==='jug') jug(kit, 0, 0, 'copper');
    else if(o.v==='bottle'){ kit.add(P('cbottle', BOTTLE, { n:40 }), 'copper', M(-30, 0, 0)); kit.add(P('cbottle-cap', BOTTLE_CAP, { n:32 }), 'copper-plain', M(-30, 0, 0)); tumbler(kit, 0.85, 52, 22, 'copper'); }
    else if(o.v==='handi') handi(kit, 0.9, 0, 0, 'copper-plain', 'brass');
    else { jug(kit, -40, 0, 'copper'); tumbler(kit, 0.82, 74, 24, 'copper'); tumbler(kit, 0.82, 66, -48, 'copper'); } });

  /* ---------------- canisters: glazed, and stoneware dipped ---------------- */
  // a glazed canister: an unglazed foot ring, glaze up and over the rim and inside; a wooden plug lid or one in its glaze
  function canister(kit, R, H, glaze, lid, x, z, wood){ const m=M(x, 0, z), t=6.5;
    kit.add(P('can-foot', [[0, 2.4], [R-9, 2.4], [R-7, 0, true], [R-3, 0.2], [R-0.6, 3], [R, 7]], { n:44 }), 'clay', m);
    kit.add(P('can', [[R, 7], [R+0.4, H*0.5], [R, H-5], [R-1.6, H-0.8], [R-t*0.55, H], [R-t, H-1.4, true], [R-t, 12], [R-t-4, 8], [0, 8]], { n:44 }), glaze, m);
    if(lid==='wood'){ const ri=R-t-0.6; kit.add(P('can-lid', [[0, H-12], [ri, H-12], [ri, H+0.4, true], [R-0.8, H+0.4], [R+0.4, H+2], [R+0.4, H+11], [R-1, H+13.4], [R-4, H+14.6], [0, H+15]], { n:44, tile:160 }), 'wood-oiled:'+(wood||'acacia'), m); }
    else { const ri=R-t-0.8; kit.add(P('can-lid-c', [[0, H-9], [ri, H-9], [ri, H+0.6, true], [R+0.4, H+0.6], [R+0.8, H+3], [R-2, H+7.5], [R*0.45, H+12], [11, H+13, true], [11, H+17], [16, H+22], [13.5, H+27], [0, H+28]], { n:44 }), glaze, m); } }
  function canisterSet(kit, glaze, lid, sizes, wood){ let x=0; const xs=sizes.map(([R])=>{ const at=x+R; x+=2*R+14; return at; }); sizes.forEach(([R, H], i)=>canister(kit, R, H, glaze, lid, xs[i]-(x-14)/2, i%2 ? -10 : 0, wood)); }
  const CAN3=[[60, 158], [54, 124], [47, 94]];
  kind('ceramic-canisters', 'Glazed canisters', 'Jars and canisters', 9000, [
    { id:'sage', name:'Sage, acacia lids', opts:{ glaze:'9aa88d', lid:'wood' } }, { id:'terracotta', name:'Terracotta, own lids', opts:{ glaze:'b8693f', lid:'ceramic' } },
    { id:'indigo', name:'Indigo, walnut lids', opts:{ glaze:'3e5172', lid:'wood', wood:'walnut' } }, { id:'mustard', name:'Mustard, own lids', opts:{ glaze:'c8973b', lid:'ceramic' } },
    { id:'charcoal', name:'Charcoal, oak lids', opts:{ glaze:'3d3a38', lid:'wood', wood:'oak' } },
  ], (kit, o)=>canisterSet(kit, 'glaze:'+o.glaze, o.lid, CAN3, o.wood));
  // stoneware dipped: the raw speckled clay below, a matte glaze above with its edge and a drip or two; cork or wood lids
  function dipTex(hex){ return one('dip:'+hex, 512, 512, (x, W, H)=>{ const R=rng(hash(hex)), edge=H*(1-0.4);
    x.fillStyle='#bfa27e'; x.fillRect(0, 0, W, H);
    x.fillStyle='#'+hex; x.beginPath(); x.moveTo(0, 0); x.lineTo(W, 0); for(let i=24;i>=0;i--){ const X=i/24*W; x.lineTo(X, edge+Math.sin(i*0.9+1)*5+Math.sin(i*2.3)*3); } x.closePath(); x.fill();
    for(let i=0;i<4;i++){ const X=R()*W, L=14+R()*34, w=5+R()*6; x.beginPath(); x.moveTo(X-w, edge-2); x.quadraticCurveTo(X-w*0.6, edge+L*0.8, X, edge+L); x.quadraticCurveTo(X+w*0.6, edge+L*0.8, X+w, edge-2); x.fill(); }
    // the glaze breaking thin at its edge, and the speckle through both
    x.strokeStyle='rgba(255,255,255,0.18)'; x.lineWidth=3; x.beginPath(); for(let i=0;i<=24;i++){ const X=i/24*W; x.lineTo(X, edge-3+Math.sin(i*0.9+1)*5+Math.sin(i*2.3)*3); } x.stroke();
    for(let i=0;i<2200;i++){ const r=0.4+R()*R()*2, y=R()*H; x.fillStyle=`rgba(${60+R()*30|0},${42+R()*16|0},28,${y>edge ? 0.5+R()*0.4 : 0.2+R()*0.35})`; x.beginPath(); x.arc(R()*W, y, r, 0, TAU); x.fill(); }
    for(let i=0;i<40;i++){ const r=20+R()*60, cx=R()*W, cy=R()*edge; const g=x.createRadialGradient(cx, cy, 0, cx, cy, r); g.addColorStop(0, R()<0.5 ? 'rgba(255,255,255,0.1)' : 'rgba(0,0,0,0.06)'); g.addColorStop(1, 'rgba(0,0,0,0)'); x.fillStyle=g; x.fillRect(cx-r, cy-r, 2*r, 2*r); } }, true); }
  const corkTex=()=>pair('cork', 256, 256, (x, h, W, H)=>{ const R=rng(31); x.fillStyle='#b48a58'; x.fillRect(0, 0, W, H); h.fillStyle='#888'; h.fillRect(0, 0, W, H);
    for(let i=0;i<2600;i++){ const r=0.8+R()*2.6, px=R()*W, py=R()*H, d=R(); x.fillStyle=d<0.3 ? `rgba(110,75,40,${0.15+R()*0.2})` : d<0.6 ? `rgba(205,170,120,${0.15+R()*0.2})` : `rgba(160,115,70,0.2)`; x.beginPath(); x.arc(px, py, r, 0, TAU); x.fill(); h.fillStyle=d<0.3 ? '#222' : '#ddd'; h.beginPath(); h.arc(px, py, r, 0, TAU); h.fill(); } });
  function crock(kit, R, H, mk, x, z, lid){ const m=M(x, 0, z), t=6;
    kit.add(P('crock', [[0, 2], [R-8, 2], [R-6, 0, true], [R-2, 0.4], [R-0.4, 4], [R, 10], [R+1.2, H*0.45], [R, H-6], [R-1.2, H-1], [R-t*0.5, H], [R-t, H-1.5, true], [R-t+1, H*0.45], [R-t, 12], [R-t-4, 8], [0, 8]], { n:44, fit:'y' }), mk, m);
    if(lid==='cork'){ const ri=R-t-0.4; kit.add(P('cork', [[0, H-14], [ri-1.5, H-14], [ri, H-12], [ri+0.6, H+6, true], [ri-0.6, H+8], [0, H+8.5]], { n:40, tile:50 }), 'cork', m); }
    else if(lid==='wood'){ const ri=R-t-0.6; kit.add(P('can-lid', [[0, H-12], [ri, H-12], [ri, H+0.4, true], [R-0.8, H+0.4], [R+0.4, H+2], [R+0.4, H+11], [R-1, H+13.4], [R-4, H+14.6], [0, H+15]], { n:44, tile:160 }), 'wood-oiled:acacia', m); } }
  kind('stoneware-canisters', 'Stoneware canisters', 'Jars and canisters', 9000, [
    { id:'oat', name:'Oat glaze, cork lids', opts:{ glaze:'cdbb98', lid:'cork' } }, { id:'sage', name:'Sage grey, cork lids', opts:{ glaze:'7f8b79', lid:'cork' } },
    { id:'charcoal', name:'Charcoal, acacia lids', opts:{ glaze:'47433f', lid:'wood' } }, { id:'rust', name:'Rust, cork lids', opts:{ glaze:'8f4b2f', lid:'cork' } },
  ], (kit, o)=>{ let x=0; const sizes=[[62, 150], [55, 118], [48, 90]], xs=sizes.map(([R])=>{ const at=x+R; x+=2*R+14; return at; }); sizes.forEach(([R, H], i)=>crock(kit, R, H, 'stoneware:'+o.glaze, xs[i]-(x-14)/2, i%2 ? -10 : 0, o.lid)); });

  /* ---------------- oil and vinegar ---------------- */
  // a glass bottle with its oil (amber, the light through it) and a steel pourer in a stopper
  function oilBottle(kit, x, z, o){ const m=M(x, 0, z), R=o.R||36, Hb=o.H||150, nk=13, t=2.4, top=Hb+66, prof=[[0, 0], [R-6, 0], [R-2, 0.8], [R-0.4, 3], [R, 7], [R, Hb], [R-3, Hb+12], [R-12, Hb+26], [nk+3, Hb+40], [nk, Hb+48], [nk, top-3], [nk+1.4, top-1.6], [nk+1.2, top], [nk-t+0.3, top-0.3], [nk-t, top-2],
      [nk-t, Hb+48], [nk+3-t, Hb+40], [R-12-t, Hb+26-t*0.5], [R-3-t, Hb+12-t*0.8], [R-t, Hb-2], [R-t, 10], [R-t-4, 6], [0, 6]];
    kit.add(P('oilb', prof, { n:36 }), o.amber ? 'glass-amber' : 'glass', m);
    const rf=R-t-0.5, hf=6+(o.level||0.7)*(Hb-8);
    kit.add(P('oil', [[0, 6.3], [rf-4, 6.3], [rf, 10], [rf, hf, true], [rf-1, hf+0.6], [0, hf+0.6]], { n:28 }), 'oil:'+(o.oil||'c99319'), m);
    // the stopper and its spout
    kit.add(P('stopper', [[0, top-16], [nk-t-0.2, top-16], [nk-t+0.3, top-2, true], [nk+1.8, top-1], [nk+2, top+6], [nk-1, top+9], [0, top+9.5]], { n:20 }), 'black-steel', m);
    kit.add(tube([[0, top+6, 0], [0, top+22, 6], [0, top+30, 22]], (t2)=>mix(4.2, 3, t2), { n:10 }), 'steel', MUL(m, M(0, 0, 0, o.spin||0.6))); }
  // the Indian steel oil pot: a strainer lid, a spout low on the body rising in front, a handle behind
  function oilPot(kit, x, z){ const m=M(x, 0, z), R=66, H=118;
    kit.add(P('opot', [[0, 0], [R-6, 0], [R-1.6, 1], [R, 5], [R+4, 40], [R+1, 88], [R-6, 106], [R-10, H-2], [R-9, H, true], [R-12, H]], { n:48 }), 'mirror', m);
    kit.add(P('opot-lid', [[0, H-4], [R-12.5, H-4], [R-12.5, H+1, true], [R-8, H+1.5], [R-8.4, H+5], [R-14, H+11], [10, H+16, true], [9, H+18], [12, H+24], [9, H+28], [0, H+29]], { n:40 }), 'mirror', m);
    kit.add(tube(roundPath([[R-4, 26, 0], [R+30, 44, 0], [R+52, 92, 0], [R+60, 120, 0]], 30, 6), t2=>mix(8, 4.2, t2), { n:12, caps:true }), 'mirror', m);
    kit.add(tube(roundPath([[-R-2, 92, 0], [-R-34, 96, 0], [-R-36, 50, 0], [-R-2, 34, 0]], 18, 5), 4.5, { n:8, flat:1.7, up:[0, 0, 1] }), 'mirror', m); }
  function cruet(kit, x, z, glaze){ const m=M(x, 0, z);
    kit.add(P('cruet', [[0, 2], [26, 2], [28, 0, true], [33, 0.6], [36, 6], [38, 50], [36, 92], [28, 116], [17, 136], [12, 150], [13, 168], [16, 174], [15, 176], [11, 175, true], [10, 160], [0, 158]], { n:36 }), glaze, m);
    kit.add(P('cork-top', [[0, 166], [10.6, 166], [11, 176, true], [12.5, 178], [12.6, 186], [11, 188], [0, 188]], { n:24, tile:50 }), 'cork', m); }
  kind('oil-bottles', 'Oil and vinegar', 'Bottles and racks', 7000, [
    { id:'oil', name:'Glass oil bottle, pourer', opts:{ v:'oil' } }, { id:'vinegar', name:'Vinegar, amber glass', opts:{ v:'vinegar' } },
    { id:'pair', name:'Oil and vinegar on a board', opts:{ v:'pair' } }, { id:'steel-pot', name:'Steel oil pot', opts:{ v:'pot' } }, { id:'ceramic', name:'Ceramic oil pourer', opts:{ v:'cruet' } },
  ], (kit, o)=>{
    if(o.v==='oil') oilBottle(kit, 0, 0, { level:0.72, oil:'9a6c14' });
    else if(o.v==='vinegar') oilBottle(kit, 0, 0, { level:0.6, oil:'4a1b0e', amber:true, R:30, H:126 });
    else if(o.v==='pair'){ kit.add(rbox(240, 18, 130, 5), 'wood-oiled:acacia', null); kit.within(M(0, 18, 0), ()=>{ oilBottle(kit, -52, 0, { level:0.7, oil:'9a6c14' }); oilBottle(kit, 56, 0, { level:0.55, oil:'4a1b0e', R:30, H:126, spin:-0.5 }); }); }
    else if(o.v==='pot') oilPot(kit, 0, 0);
    else cruet(kit, 0, 0, 'glaze:6f7f6c'); });

  /* ---------------- the spice rack ---------------- */
  const RACK_SPICES=['haldi', 'mirch', 'jeera', 'dhania', 'rai', 'garam', 'methi', 'ajwain', 'saunf', 'kalonji', 'hing', 'elaichi'];
  function spiceJar(kit, x, y, z, spice, lid, label){ const J=JAR.spice, n=18; kit.within(M(x, y, z), ()=>{
    kit.add(P('sglass', [[0, 0], [J.R-3, 0], [J.R-0.6, 1.6], [J.R, 4], [J.R, J.H-J.sh-10], [J.R-2, J.H-J.sh-6], [J.neck, J.H-8], [J.neck, J.H-1], [J.neck-1, J.H], [J.neck-1.8, J.H-1.2], [J.neck-1.8, J.H-8], [J.R-3.6, J.H-J.sh-10], [J.R-1.8, 6], [J.R-4, 3.5], [0, 3.5]], { n }), 'glass', null);
    const rf=J.R-2.3, hf=J.H*0.62;
    kit.add(P('sfill', [[0, 3.8], [rf-2, 3.8], [rf, 6], [rf, hf, true], [rf*0.6, hf+1.6], [0, hf+2.2]], { n:14, tile:FILL[SPICE_TEX[spice]||'seed-long'].tile*1.6, R:rf }), spiceMat(spice), null, { col:lin(SPICE[spice]) });
    kit.add(P('slid', [[J.neck-1.4, J.H-6], [J.neck+1.4, J.H-6, true], [J.neck+1.6, J.H-5], [J.neck+1.6, J.H+6], [J.neck+0.6, J.H+7.4], [J.neck-1.4, J.H+7.8, true], [0, J.H+7.8]], { n }), lid, null);
    if(label){ const span=0.8, h=J.R*span*0.95; kit.add(P('slabel', [[J.R+0.2, 26], [J.R+0.2, 26+h]], { n:8, a0:-span, a1:span, fit:'y' }), 'label:'+label, null, { uvT:labelCell(NAMES[spice]) }); } }); }
  kind('spice-rack', 'Spice rack', 'Bottles and racks', 16000, [
    { id:'wood-tiers', name:'Acacia, two tiers, kraft labels', opts:{ v:'wood' } }, { id:'black-steel', name:'Black steel, three steps', opts:{ v:'steps' } }, { id:'carousel', name:'A turning stand', opts:{ v:'carousel' } },
  ], (kit, o)=>{
    if(o.v==='wood'){ const W=300, Dd=110, wd='wood-oiled:acacia';
      kit.add(rbox(W, 14, Dd, 3), wd, M(0, 0, 0)); kit.add(rbox(W, 12, Dd*0.5, 3), wd, M(0, 92, -Dd*0.25));
      [-1, 1].forEach(sx=>{ const sh=new THREE.Shape(); sh.moveTo(-Dd/2, 0); sh.lineTo(Dd/2, 0); sh.lineTo(Dd/2, 42); sh.lineTo(4, 42); sh.lineTo(4, 136); sh.lineTo(-Dd/2, 136); sh.closePath();
        kit.add(slab(sh, 14, 2.5), wd, M(sx*(W/2+7), 0, 0, -Math.PI/2)); });
      [[34, Dd/2-8], [128, 6]].forEach(([y, z])=>kit.add(tube([[-W/2, y, z], [W/2, y, z]], 4, { n:10 }), wd, null));
      RACK_SPICES.slice(0, 5).forEach((s, i)=>spiceJar(kit, -W/2+31+i*59.5, 14, Dd*0.2, s, 'black-steel', 'kraft'));
      RACK_SPICES.slice(5, 10).forEach((s, i)=>spiceJar(kit, -W/2+31+i*59.5, 104, -Dd*0.25, s, 'black-steel', 'kraft')); }
    else if(o.v==='steps'){ const W=330, st=[[0, 0, 60], [1, 46, -2], [2, 92, -64]];
      st.forEach(([i, y, z])=>{ kit.add(rbox(W, 3, 62, 1.2), 'black-steel', M(0, y+40-3, z)); if(i) kit.add(rbox(W, y+40, 3, 1.2), 'black-steel', M(0, 0, z+31-1.5)); });
      [-1, 1].forEach(sx=>kit.add(rbox(3, 132, 188, 1.2), 'black-steel', M(sx*(W/2+1.5), 0, -2)));
      st.forEach(([i, y, z])=>RACK_SPICES.slice(i*4, i*4+4).forEach((s, k)=>spiceJar(kit, -W/2+44+k*80.5, y+40, z, s, 'steel', 'black'))); }
    else { kit.add(P('turntable', [[0, 0], [146, 0], [150, 2, true], [150, 12], [147, 15], [0, 15]], { n:56, tile:160 }), 'wood-oiled:acacia', null);
      kit.add(P('post', [[0, 15], [9, 15, true], [9, 205], [14, 214], [12, 224], [0, 226]], { n:20 }), 'wood-oiled:acacia', null);
      for(let i=0;i<9;i++){ const a=i/9*TAU; kit.within(M(Math.sin(a)*108, 15, Math.cos(a)*108, a), ()=>spiceJar(kit, 0, 0, 0, RACK_SPICES[i], 'black-steel', 'kraft')); } } });

  /* ---------------- the utensil crock ---------------- */
  function spatula(kit, L){ const s=new THREE.Shape(), hw=10.5, bw=31; s.moveTo(-hw, L); s.quadraticCurveTo(-hw, L+hw*1.1, 0, L+hw*1.1); s.quadraticCurveTo(hw, L+hw*1.1, hw, L); s.lineTo(hw+1.5, 130); s.quadraticCurveTo(bw, 96, bw, 72); s.lineTo(bw, 8); s.quadraticCurveTo(bw, 0, bw-8, 0); s.lineTo(-bw+8, 0); s.quadraticCurveTo(-bw, 0, -bw, 8); s.lineTo(-bw, 72); s.quadraticCurveTo(-bw, 96, -hw-1.5, 130); s.closePath();
    return shape('spatula:'+L, ()=>slab(s, 7, 2.2, { tile:160 })); }
  function spoonW(kit, L){ const s=new THREE.Shape(), hw=9; s.moveTo(-hw, 60); s.lineTo(-hw+1, L); s.quadraticCurveTo(0, L+12, hw-1, L); s.lineTo(hw, 60); s.quadraticCurveTo(hw+2, 52, 0, 50); s.quadraticCurveTo(-hw-2, 52, -hw, 60);
    return [shape('wspoon-h:'+L, ()=>slab(s, 8, 2.6, { tile:160 })), shape('wspoon-b', ()=>revolve([[0, 0], [24, 3], [27, 8, true], [24, 9], [0, 5]], { n:20, tile:160 }))]; }
  const perfTex=()=>one('perf', 256, 256, (x, W)=>{ x.fillStyle='#fff'; x.fillRect(0, 0, W, W); x.fillStyle='#000'; for(let r=0;r<6;r++){ const n=r ? r*6 : 1, rr=r*W*0.075; for(let k=0;k<n;k++){ const a=k/n*TAU+r*0.3; x.beginPath(); x.arc(W/2+Math.cos(a)*rr, W/2+Math.sin(a)*rr, W*0.016, 0, TAU); x.fill(); } } }, false);
  function utensils(kit, set, R, y0){ // each stood in the crock, leaning out from its middle, fanned
    set.forEach((u, i)=>{ const a=(i/set.length)*TAU+0.4, lean=0.16+0.08*(i%2), m=M(Math.sin(a)*R*0.35, y0, Math.cos(a)*R*0.35, a, lean*0.9, 0);
      kit.within(m, ()=>{
        if(u==='spatula') kit.add(spatula(kit, 300), 'wood-oiled:teak', M(0, 311, 0, 0, 0, Math.PI));
        else if(u==='spatula2') kit.add(spatula(kit, 280), 'wood-oiled:acacia', M(0, 291, 0, Math.PI/2, 0, Math.PI));
        else if(u==='spoon'){ const [h, b]=spoonW(kit, 290); kit.add(h, 'wood-oiled:sheesham', M(0, 302, 0, 0, 0, Math.PI)); kit.add(b, 'wood-oiled:sheesham', M(0, 278, 2, 0, Math.PI/2, 0, 0.7, 1, 1)); }
        else if(u==='ladle'){ kit.add(tube(roundPath([[0, 0, 0], [0, 262, 0], [0, 272, 10]], 14, 4), 2.4, { n:8, flat:2.6, up:[1, 0, 0], caps:true }), 'steel', null);
          kit.add(P('ladle', [[0, 0], [20, 2.5], [33, 12], [38, 26, true], [37.2, 27], [32, 13.6], [19.4, 3.9], [0, 1.4]], { n:24 }), 'steel', M(0, 244, 38, 0, 0.2)); }
        else if(u==='jhara'){ kit.add(tube([[0, 0, 0], [0, 262, 0]], 2.4, { n:8, flat:2.6, up:[1, 0, 0], caps:true }), 'steel', null);
          kit.add(P('jhara', [[0, 0], [44, 4], [50, 7, true], [49, 8], [43, 5], [0, 1]], { n:28, fit:'p' }), 'perf', M(0, 306, 6, 0, Math.PI/2-0.15)); }
        else if(u==='whisk'){ kit.add(P('whisk-h', [[0, 0], [11, 2], [13, 20], [13, 140], [11, 152], [0, 154]], { n:16 }), 'steel', null);
          for(let k=0;k<6;k++){ const b=k/6*Math.PI; kit.add(tube(roundPath([[0, 150, 0], [Math.cos(b)*32, 240, Math.sin(b)*32], [0, 300, 0], [-Math.cos(b)*32, 240, -Math.sin(b)*32], [0, 150, 0]], 40, 6), 1.1, { n:5 }), 'steel', null); } }
      }); }); }
  kind('utensil-crock', 'Utensil crock', 'Tools', 12000, [
    { id:'stoneware', name:'Stoneware, wood and steel', opts:{ crock:'stoneware', set:['spatula', 'ladle', 'spoon', 'jhara', 'spatula2'] } },
    { id:'steel', name:'Steel, ladles and a whisk', opts:{ crock:'steel', set:['ladle', 'whisk', 'spatula', 'jhara'] } },
    { id:'terracotta', name:'Terracotta, wooden tools', opts:{ crock:'terracotta', set:['spatula', 'spoon', 'spatula2'] } },
  ], (kit, o)=>{ const R=62, H=150;
    if(o.crock==='steel'){ kit.add(P('scrock', [[0, 0], [R-4, 0], [R-1, 1], [R, 4], [R, H-2], [R+1.2, H-0.6], [R+1, H+0.8], [R-1, H+0.6, true], [R-1, 6], [R-4, 4], [0, 4]], { n:44 }), 'steel', null); }
    else crock(kit, R, H, o.crock==='terracotta' ? 'terracotta' : 'stoneware:cdbb98', null, 0, 0);
    utensils(kit, o.set, R, 10); });

  /* ---------------- the knife block ---------------- */
  function knifeHandles(kit, list, top, slope, mk){ // each handle out of its slot, along the block's lean, a steel bolster and rivets
    list.forEach(([x, z, len, w], i)=>{ kit.within(M(x, top(z), z, 0, slope), ()=>{
      kit.add(rbox(w, 9, 20, 3, { seg:2 }), 'steel', M(0, 0, 0));
      kit.add(rbox(w-1, len, 19, 6.5, { seg:3 }), mk, M(0, 9, 0));
      [0.3, 0.55, 0.8].forEach(t=>[-1, 1].forEach(sx=>kit.add(P('rivet', [[0, 0], [2.6, 0], [2.6, 0.8, true], [1.8, 1.3], [0, 1.4]], { n:10 }), 'steel', M(sx*(w-1)/2, 9+len*t, 0, 0, 0, -sx*Math.PI/2)))); }); }); }
  kind('knife-block', 'Knife block', 'Tools', 9000, [
    { id:'walnut', name:'Walnut, black handles', opts:{ wood:'walnut', handle:'plain:1c1b1a:0.32' } }, { id:'bamboo', name:'Bamboo, steel and wood', opts:{ wood:'bamboo', handle:'wood-oiled:teak' } },
    { id:'round', name:'Round acacia, five knives', opts:{ round:true, wood:'acacia', handle:'plain:1c1b1a:0.32' } },
  ], (kit, o)=>{ const wd='wood-oiled:'+o.wood;
    if(o.round){ kit.add(P('kround', [[0, 0], [58, 0], [60, 2, true], [60, 178], [58, 182], [52, 183, true], [0, 183]], { n:44, tile:160 }), wd, null);
      [[-22, 4, 98, 20], [16, -18, 112, 22], [24, 22, 92, 19], [-8, -30, 86, 18], [-30, -12, 104, 20]].forEach(([x, z, len, w], i)=>kit.within(M(0, 0, 0, i*1.3), ()=>knifeHandles(kit, [[x*0.6, z*0.6, len, w]], ()=>181, -0.22+0.1*(i%2), o.handle)));
      return; }
    // the block seen from its side: a lean back, its top sloping to the front, made as one bevelled solid
    const sh=new THREE.Shape(); sh.moveTo(62, 0); sh.lineTo(-62, 0); sh.lineTo(-62, 236); sh.lineTo(14, 214); sh.closePath();
    kit.add(slab(sh, 112, 4, { tile:160 }), wd, M(0, 0, 0, -Math.PI/2));
    const slope=-Math.atan2(22, 76), top=z=>236-(z+62)/76*22;
    [[-36, -40, 4], [-14, -30, 3], [8, -20, 3], [30, -10, 3]].forEach(([x, z, w])=>kit.add(rbox(w, 2, 36, 0.8), 'plain:120b07:0.9', M(x, top(z)-1.2, z, 0, slope)));
    knifeHandles(kit, [[-36, -40, 118, 24], [-14, -30, 104, 21], [8, -20, 96, 20], [30, -10, 88, 19]], top, slope, o.handle); });

  /* ---------------- chopping boards ---------------- */
  function boardShape(kind){ const s=new THREE.Shape();
    if(kind==='rect'){ rrect(s, -140, 0, 280, 420, 22); const h=new THREE.Path(); rrect(h, -36, 352, 72, 24, 12); s.holes.push(h); }
    else if(kind==='paddle'){ s.moveTo(-15, 520); s.quadraticCurveTo(-15, 536, 0, 536); s.quadraticCurveTo(15, 536, 15, 520); s.lineTo(15, 410); s.quadraticCurveTo(18, 380, 60, 370); s.quadraticCurveTo(118, 352, 120, 300); s.lineTo(120, 30); s.quadraticCurveTo(120, 0, 90, 0); s.lineTo(-90, 0); s.quadraticCurveTo(-120, 0, -120, 30); s.lineTo(-120, 300); s.quadraticCurveTo(-118, 352, -60, 370); s.quadraticCurveTo(-18, 380, -15, 410); s.closePath(); const h=new THREE.Path(); h.absarc(0, 500, 8, 0, TAU, true); s.holes.push(h); }
    else if(kind==='round'){ s.absarc(0, 140, 140, 0, TAU, false); const h=new THREE.Path(); h.absarc(0, 250, 9, 0, TAU, true); s.holes.push(h); }
    else { const W=kind==='small' ? 220 : 330, H=kind==='small' ? 160 : 230; rrect(s, -W/2, 0, W, H, 14); }
    return s; }
  const boardGeo=(k, t)=>shape('board:'+k+':'+t, ()=>slab(boardShape(k), t, Math.min(4, t*0.25), { tile:160, curve:16 }));
  const endTex=()=>pair('endgrain', 512, 512, (x, h, W, H)=>{ const R=rng(41), n=6, s=W/n, cols=['#9a6438', '#7d4c28', '#b07646', '#8a5a32', '#a87240', '#6e4022']; h.fillStyle='#808080'; h.fillRect(0, 0, W, H);
    for(let j=0;j<n;j++) for(let i=0;i<n;i++){ const X=i*s+(j%2 ? s/2 : 0), Y=j*s; [X, X-W].forEach(xx=>{ x.fillStyle=cols[Math.floor(R()*cols.length)]; x.fillRect(xx, Y, s, s);
      const cx=xx+(R()<0.5 ? -s*0.4 : s*1.4), cy=Y+(R()<0.5 ? -s*0.3 : s*1.3); x.save(); x.beginPath(); x.rect(xx, Y, s, s); x.clip(); for(let r=6;r<s*2;r+=4+R()*5){ x.strokeStyle=`rgba(50,25,10,${0.12+R()*0.18})`; x.lineWidth=1+R()*1.5; x.beginPath(); x.arc(cx, cy, r, 0, TAU); x.stroke(); } x.restore();
      x.strokeStyle='rgba(30,15,5,0.4)'; x.strokeRect(xx+0.5, Y+0.5, s-1, s-1); h.strokeStyle='#202020'; h.strokeRect(xx+0.5, Y+0.5, s-1, s-1); }); }
    for(let i=0;i<5000;i++){ x.fillStyle=`rgba(40,20,8,${0.15+R()*0.25})`; x.fillRect(R()*W, R()*H, 1.2, 1.2); } });
  kind('chopping-boards', 'Chopping boards', 'Tools', 6000, [
    { id:'lean-pair', name:'Two leant on the wall', opts:{ v:'pair' } }, { id:'paddle', name:'A long acacia paddle', opts:{ v:'paddle' } },
    { id:'end-grain', name:'An end-grain block', opts:{ v:'end' } }, { id:'stack', name:'Three stacked flat', opts:{ v:'stack' } },
  ], (kit, o)=>{
    if(o.v==='pair'){ kit.add(boardGeo('rect', 20), 'wood-oiled:acacia', M(-30, 0, -30, 0, -0.2)); kit.add(boardGeo('round', 18), 'wood-oiled:mango', M(70, 0, 8, -0.1, -0.13)); }
    else if(o.v==='paddle') kit.add(boardGeo('paddle', 20), 'wood-oiled:acacia', M(0, 0, 0, 0, -0.18));
    else if(o.v==='end') kit.add(rbox(380, 42, 280, 5, { tile:160 }), 'endgrain', null);
    else { kit.add(boardGeo('big', 22), 'wood-oiled:teak', M(0, 11, 0, 0.04, -Math.PI/2)); kit.add(boardGeo('mid', 18), 'wood-oiled:acacia', M(8, 22+9, -20, -0.08, -Math.PI/2)); kit.add(boardGeo('small', 16), 'wood-oiled:mango', M(-4, 40+8, -40, 0.12, -Math.PI/2)); } });

  /* ---------------- fruit ---------------- */
  const fruitTex=(k)=>one('fruit:'+k, 256, 256, (x, W, H)=>{ const R=rng(hash(k));
    if(k==='mango'){ let g=x.createLinearGradient(0, H, 0, 0); g.addColorStop(0, '#e8931f'); g.addColorStop(0.5, '#eda52a'); g.addColorStop(0.85, '#d6a531'); g.addColorStop(1, '#7f9432'); x.fillStyle=g; x.fillRect(0, 0, W, H);
      g=x.createRadialGradient(W*0.5, H*0.25, 0, W*0.5, H*0.3, W*0.5); g.addColorStop(0, 'rgba(200,62,34,0.85)'); g.addColorStop(1, 'rgba(200,62,34,0)'); x.fillStyle=g; x.fillRect(0, 0, W, H);
      for(let i=0;i<500;i++){ x.fillStyle=`rgba(${R()<0.5 ? '250,235,180' : '150,110,40'},0.45)`; x.fillRect(R()*W, R()*H, 1.2, 1.2); } }
    else if(k==='apple'){ x.fillStyle='#d9c24a'; x.fillRect(0, 0, W, H); for(let i=0;i<180;i++){ const X=R()*W, w=2+R()*6; x.fillStyle=`rgba(${160+R()*40|0},${20+R()*25|0},${25},${0.35+R()*0.4})`; x.fillRect(X, H*0.05, w, H*0.9); }
      const g=x.createLinearGradient(0, 0, W, 0); g.addColorStop(0, 'rgba(150,20,25,0.6)'); g.addColorStop(0.5, 'rgba(150,20,25,0.15)'); g.addColorStop(1, 'rgba(150,20,25,0.6)'); x.fillStyle=g; x.fillRect(0, 0, W, H);
      for(let i=0;i<300;i++){ x.fillStyle='rgba(240,220,170,0.5)'; x.fillRect(R()*W, R()*H, 1, 1); } }
    else if(k==='banana'){ x.fillStyle='#e8c33a'; x.fillRect(0, 0, W, H); for(let i=0;i<120;i++){ x.fillStyle=`rgba(90,55,20,${0.2+R()*0.5})`; x.beginPath(); x.arc(R()*W, H*0.1+R()*H*0.8, 0.8+R()*2.2, 0, TAU); x.fill(); }
      for(let i=0;i<5;i++){ x.fillStyle='rgba(150,120,40,0.25)'; x.fillRect(i/5*W, 0, 2, H); }
      let g=x.createLinearGradient(0, 0, 0, H); g.addColorStop(0, '#5d4a2a'); g.addColorStop(0.07, 'rgba(120,140,50,0.8)'); g.addColorStop(0.16, 'rgba(232,195,58,0)'); g.addColorStop(0.93, 'rgba(232,195,58,0)'); g.addColorStop(1, '#2e2216'); x.fillStyle=g; x.fillRect(0, 0, W, H); }
    else if(k==='pomegranate'){ x.fillStyle='#9e1f24'; x.fillRect(0, 0, W, H); for(let i=0;i<30;i++){ const r=15+R()*40, cx=R()*W, cy=R()*H; const g=x.createRadialGradient(cx, cy, 0, cx, cy, r); g.addColorStop(0, R()<0.4 ? 'rgba(220,150,90,0.35)' : 'rgba(110,10,20,0.35)'); g.addColorStop(1, 'rgba(0,0,0,0)'); x.fillStyle=g; x.fillRect(cx-r, cy-r, 2*r, 2*r); } }
    for(let i=0;i<40;i++){ const cx=R()*W, cy=R()*H, r=10+R()*30; const g=x.createRadialGradient(cx, cy, 0, cx, cy, r); g.addColorStop(0, 'rgba(255,255,255,0.06)'); g.addColorStop(1, 'rgba(0,0,0,0)'); x.fillStyle=g; x.fillRect(cx-r, cy-r, 2*r, 2*r); } }, true);
  // a citrus peel's pores, in grey to take an orange's, lemon's or lime's colour
  const peelTex=()=>pair('peel', 256, 256, (x, h, W, H)=>{ const R=rng(51); x.fillStyle='#f2f2f2'; x.fillRect(0, 0, W, H); h.fillStyle='#c0c0c0'; h.fillRect(0, 0, W, H);
    for(let i=0;i<2600;i++){ const px=R()*W, py=R()*H, r=0.8+R()*1.6; wrapped(W, H, px, py, r, (X, Y)=>{ x.fillStyle=`rgba(${R()<0.5 ? '255,255,255' : '120,120,120'},0.1)`; x.beginPath(); x.arc(X, Y, r, 0, TAU); x.fill(); h.fillStyle='#4a4a4a'; h.beginPath(); h.arc(X, Y, r, 0, TAU); h.fill(); }); } });
  const sphereProf=(R, sy, k)=>{ const p=[]; for(let i=0;i<=k;i++){ const t=i/k*Math.PI; p.push([Math.sin(t)*R, (1-Math.cos(t))*R*sy]); } return p; };
  const FRUIT={
    mango:{ R:40, L:118, make:()=>P('mango', (()=>{ const p=[]; for(let i=0;i<=14;i++){ const t=i/14, y=t*118; p.push([42*Math.pow(Math.sin(Math.PI*Math.pow(t, 0.9)), 0.62)*(1-0.12*t), y]); } return p; })(), { n:22, fit:'p', rf:(r, y, a)=>r*(1+0.1*Math.cos(a))*(1+0.16*Math.max(0, Math.sin(a))*(1-y/118)) }), mk:'fruit:mango', lie:true, sz:0.85 },
    apple:{ R:38, make:()=>P('apple', [[0, 6], [12, 1.5], [24, 2.5], [33, 10], [38, 24], [37, 38], [31, 49], [20, 55], [10, 54], [4, 50], [0, 47]], { n:22, fit:'p' }), mk:'fruit:apple', stem:true, c:28, top:50 },
    orange:{ R:37, make:()=>P('orange', sphereProf(37, 0.94, 12), { n:22, tile:60, R:37 }), mk:'peel', col:'#e98a1c', c:35 },
    lemon:{ R:28, make:()=>P('lemon', [[0, 0], [4, 2.5], [6, 5], [14, 9], [24, 20], [28, 35], [26, 50], [18, 61], [8, 66], [5, 69], [0, 71]], { n:18, tile:60, R:28 }), mk:'peel', col:'#e8c63a', lie:true, L:71 },
    lime:{ R:25, make:()=>P('lime', sphereProf(25, 1.08, 10), { n:16, tile:60, R:25 }), mk:'peel', col:'#7fa43a', c:27 },
    pomegranate:{ R:43, make:()=>P('pome', [[0, 0], [20, 2], [36, 12], [43, 32], [40, 52], [30, 66], [17, 72], [11, 74, true], [13, 82], [10, 84], [7, 78], [0, 76]], { n:22, fit:'p' }), mk:'fruit:pomegranate', c:38 },
  };
  // a bunch of bananas: four, curved, joined at the crown
  function bananas(kit, m){ kit.within(m, ()=>{ for(let i=0;i<4;i++){ const a=(i-1.5)*0.22, pts=[]; for(let k=0;k<=12;k++){ const t=k/12, th=t*1.15; pts.push([Math.sin(a)*t*40, 150*(1-Math.cos(th))*0.55+(i%2)*4, -150*Math.sin(th)*0.95+Math.cos(a)*t*6]); }
      kit.add(tube(pts, t=>18*Math.pow(Math.sin(Math.PI*Math.min(1, 0.06+t*0.96)), 0.5)+2.5, { n:5 }), 'fruit:banana', M(0, 0, 0, a*0.6)); }
    kit.add(P('crown', [[0, 0], [9, 0], [9, 28, true], [0, 28]], { n:8 }), 'plain:4a3a22:0.8', M(0, 6, 8, 0, 1.2)); }); }
  // fruit dropped one by one into the bowl: each rests on the bowl's inside or on fruit already there (as a sphere)
  function pile(kit, bowlIn, list, R){ const yb=rr=>{ for(let i=1;i<bowlIn.length;i++){ const [r0, y0]=bowlIn[i-1], [r1, y1]=bowlIn[i]; if(rr<=r1 && rr>=r0) return y0+(y1-y0)*(rr-r0)/((r1-r0)||1); } return bowlIn[bowlIn.length-1][1]+(rr-bowlIn[bowlIn.length-1][0])*2; };
    const placed=[]; list.forEach(([k, px, pz], i)=>{ const F=FRUIT[k], rr=F.R*0.95; let y=-1e9;
      for(const ph of [0, 0.35, 0.7, 1.05, 1.4]) for(let t=0;t<8;t++){ const th=t/8*TAU, dx=Math.sin(ph)*Math.cos(th)*rr, dz=Math.sin(ph)*Math.sin(th)*rr; y=Math.max(y, yb(Math.hypot(px+dx, pz+dz))+rr*Math.cos(ph)); }
      placed.forEach(q=>{ const d=Math.hypot(px-q.x, pz-q.z), s=(rr+q.r)*0.86; if(d<s) y=Math.max(y, q.y+Math.sqrt(s*s-d*d)); });
      placed.push({ x:px, y, z:pz, r:rr });
      const ry=R()*TAU, g=F.make(), opt=F.col ? { col:lin(F.col) } : null;
      // lying on its side, centred on its axis; else stood, its middle where the sphere's is
      if(F.lie) kit.within(M(px, y, pz, ry, 0, (R()-0.5)*0.3), ()=>kit.add(g, F.mk, M((F.L||100)/2*(F.sz||1), 0, 0, 0, 0, Math.PI/2, F.sz||1), opt));
      else kit.add(g, F.mk, M(px, y-F.c, pz, ry, (R()-0.5)*0.4, (R()-0.5)*0.4), opt);
      if(F.stem) kit.add(tube([[0, 0, 0], [1, 10, 0], [3, 18, 1]], 1.6, { n:5 }), 'plain:4a3520:0.8', M(px, y-F.c+F.top-4, pz, ry)); });
    return placed; }
  const BOWLS={
    wood:{ out:[[0, 0], [70, 0], [72, 2, true], [70, 6], [112, 30], [138, 62], [146, 78], [145, 81], [141, 81, true]], inn:[[141, 81], [132, 64], [106, 32], [60, 12], [0, 10]], mk:'wood-oiled:mango' },
    ceramic:{ out:[[0, 2], [56, 2], [58, 0, true], [64, 0.4], [68, 5], [104, 28], [128, 56], [134, 70], [133, 72], [129, 71.5, true]], inn:[[129, 71.5], [121, 56], [97, 30], [60, 12], [0, 10]], mk:'glaze:5b6f86', foot:true },
    brass:{ out:[[0, 0], [60, 0], [62, 2, true], [60, 5], [110, 18], [150, 38], [166, 56], [170, 60], [168, 62], [163, 60, true]], inn:[[163, 60], [146, 42], [108, 23], [58, 9], [0, 7]], mk:'brass' },
  };
  kind('fruit-bowl', 'Fruit bowl', 'Fruit and herbs', 9000, [
    { id:'mangoes', name:'Mangoes in a mango-wood bowl', opts:{ bowl:'wood', fruit:[['mango', 0, -30], ['mango', -52, 26], ['mango', 54, 22], ['mango', -2, 52], ['mango', 10, -4]] } },
    { id:'mixed', name:'Apples, oranges, a pomegranate, bananas', opts:{ bowl:'ceramic', fruit:[['apple', -44, -30], ['orange', 40, -36], ['pomegranate', 0, 40], ['apple', 52, 34], ['orange', -50, 36], ['apple', 0, -2]], bananas:true } },
    { id:'citrus', name:'Lemons and limes in brass', opts:{ bowl:'brass', fruit:[['lemon', -60, 10], ['lime', 52, -30], ['lemon', 40, 50], ['lime', -20, -56], ['lime', 70, 22], ['lemon', -6, 14], ['lime', -66, 60], ['lemon', 6, -20]] } },
    { id:'pomegranates', name:'Pomegranates in brass', opts:{ bowl:'brass', fruit:[['pomegranate', -48, -18], ['pomegranate', 44, -28], ['pomegranate', 0, 46], ['pomegranate', 2, 2]] } },
  ], (kit, o, R)=>{ const B=BOWLS[o.bowl]; kit.add(P('bowl-'+o.bowl, B.out, { n:48, tile:160 }), B.mk, null); kit.add(P('bowl-in-'+o.bowl, B.inn, { n:48, tile:160 }), B.mk==='brass' ? 'brass-in' : B.mk, null);
    const inner=B.inn.slice().reverse(); pile(kit, inner, o.fruit, R);
    if(o.bananas) bananas(kit, M(-30, 92, 40, 0.5, -0.15, 0.1)); });

  /* ---------------- herbs in pots ---------------- */
  // a leaf drawn with its veins, its edge serrated or plain, on a clear ground (the leaf's shape is its texture's alpha)
  const LEAF={ tulsi:{ col:['#4f7a34', '#3f6a2c'], vein:'#86a860', w:0.52, serr:10, tip:'#5a4a5a' }, mint:{ col:['#5f9a3e', '#4d8834'], vein:'#9bc27a', w:0.6, serr:12, wrinkle:true },
    curry:{ col:['#2f5a26', '#234a1e'], vein:'#5f8a4a', w:0.34, serr:0, gloss:true }, coriander:{ col:['#5d9440', '#4d8236'], vein:'#88b868', w:0.95, lobes:3 } };
  const leafTex=k=>one('leaf:'+k, 128, 256, (x, W, H)=>{ const D=LEAF[k], R=rng(hash(k)), cx=W/2, half=t=>D.lobes ? 0 : (W*0.46*D.w/0.6)*Math.pow(Math.sin(Math.PI*Math.min(1, t*1.05)), 0.75)*(1-0.25*t);
    x.beginPath();
    if(D.lobes){ for(let l=0;l<3;l++){ const a=(l-1)*0.75, lx=cx+Math.sin(a)*W*0.28, ly=H*0.42-Math.cos(a)*H*0.26; x.moveTo(cx, H*0.98); x.quadraticCurveTo(lx-W*0.28, ly+H*0.1, lx, ly-H*0.15); x.quadraticCurveTo(lx+W*0.28, ly+H*0.1, cx, H*0.98); } }
    else { x.moveTo(cx, H); for(let i=0;i<=40;i++){ const t=i/40, y=H-t*H, s=D.serr && t>0.15 && t<0.95 ? (i%2 ? 0.9 : 1.04) : 1; x.lineTo(cx+half(t)*s, y); } for(let i=40;i>=0;i--){ const t=i/40, y=H-t*H, s=D.serr && t>0.15 && t<0.95 ? (i%2 ? 0.9 : 1.04) : 1; x.lineTo(cx-half(t)*s, y); } }
    x.closePath(); const g=x.createLinearGradient(0, 0, W, 0); g.addColorStop(0, D.col[1]); g.addColorStop(0.5, D.col[0]); g.addColorStop(1, D.col[1]); x.fillStyle=g; x.fill();
    x.save(); x.clip(); x.strokeStyle=D.vein; x.globalAlpha=0.65; x.lineWidth=2.2; x.beginPath(); x.moveTo(cx, H); x.lineTo(cx, H*0.04); x.stroke(); x.lineWidth=1;
    for(let i=1;i<9;i++){ const y=H-i/9*H*0.95; x.beginPath(); x.moveTo(cx, y); x.quadraticCurveTo(cx+W*0.18, y-H*0.05, cx+W*0.42, y-H*0.11); x.moveTo(cx, y); x.quadraticCurveTo(cx-W*0.18, y-H*0.05, cx-W*0.42, y-H*0.11); x.stroke(); }
    if(D.wrinkle){ x.globalAlpha=0.12; for(let i=0;i<120;i++){ x.fillStyle=R()<0.5 ? '#000' : '#fff'; x.beginPath(); x.arc(R()*W, R()*H, 2+R()*5, 0, TAU); x.fill(); } }
    if(D.tip){ x.globalAlpha=0.25; const t=x.createLinearGradient(0, 0, 0, H*0.4); t.addColorStop(0, D.tip); t.addColorStop(1, 'rgba(0,0,0,0)'); x.fillStyle=t; x.fillRect(0, 0, W, H*0.4); }
    x.restore(); }, true);
  // one leaf: a bent quad 2 across, 3 along, folded at its midrib and drooping toward its tip; base at the origin along +y
  function leafGeo(L, W, fold, droop){ const pos=[], uv=[], idx=[];
    for(let j=0;j<=3;j++) for(let i=0;i<=2;i++){ const t=j/3, u=i-1; pos.push(u*W/2, t*L*(1-droop*0.25*t), Math.abs(u)*fold*W*0.3-droop*t*t*L*0.55); uv.push(i/2, t); }
    for(let j=0;j<3;j++) for(let i=0;i<2;i++){ const a=j*3+i, b=a+1, c=a+3, d=c+1; idx.push(a, b, c, b, d, c); }
    return geo(pos, null, uv, idx); }
  function plant(kit, k, R, soilY, spread){ const mk='leaf:'+k, D=LEAF[k], stems=k==='curry' ? 3 : k==='coriander' ? 18 : k==='mint' ? 13 : 10;
    for(let s=0;s<stems;s++){ const a=s/stems*TAU+R()*0.6, lean=k==='coriander' ? 0.35+R()*0.35 : 0.12+R()*0.3, H=k==='curry' ? 190+R()*40 : k==='coriander' ? 100+R()*50 : 95+R()*60, r0=R()*spread*0.45;
      const base=[Math.sin(a)*r0, soilY, Math.cos(a)*r0], pts=[base]; for(let i=1;i<=6;i++){ const t=i/6; pts.push([base[0]+Math.sin(a)*Math.sin(lean)*H*t*(0.7+t*0.5), soilY+H*t*Math.cos(lean*t), base[2]+Math.cos(a)*Math.sin(lean)*H*t*(0.7+t*0.5)]); }
      kit.add(tube(pts, t=>mix(k==='curry' ? 3.2 : 1.8, 0.9, t), { n:4 }), 'plain:'+(k==='tulsi' ? '5a4a3a' : '4a6a2e')+':0.7', null);
      const leafAt=(p, dir, L, W, tilt, size)=>{ const g=shape(`leafg:${k}:${Math.round(L)}`, ()=>leafGeo(L, W, k==='curry' ? 0.6 : 0.35, k==='mint' ? 0.35 : 0.25)), v=0.78+R()*0.4;
        kit.add(g, mk, M(p[0], p[1], p[2], dir, -tilt, 0, size), { col:new THREE.Color(v, v*(0.96+R()*0.08), v*0.92) }); };
      if(k==='coriander'){ leafAt(pts[6], a+(R()-0.5), 40, 40, 0.9+R()*0.5, 0.8+R()*0.5); leafAt(pts[4], a+2+(R()-0.5), 32, 32, 1, 0.8); leafAt(pts[3], a-2+(R()-0.5), 30, 30, 1.1, 0.75); continue; }
      if(k==='curry'){ for(let c=0;c<4;c++){ const P0=pts[2+c], ca=a+c*1.9+R(), cl=80+R()*30, rach=[P0]; for(let i=1;i<=5;i++) rach.push([P0[0]+Math.sin(ca)*cl*i/5, P0[1]+cl*0.35*i/5-cl*0.25*Math.pow(i/5, 2), P0[2]+Math.cos(ca)*cl*i/5]);
          kit.add(tube(rach, 1.1, { n:3 }), 'plain:4a6a2e:0.7', null);
          for(let i=1;i<=5;i++) [-1, 1].forEach(sd=>leafAt(rach[i], ca+sd*1.25, 34, 15, 0.45+R()*0.3, 0.85+R()*0.3)); leafAt(rach[5], ca, 34, 15, 0.3, 1); }
        continue; }
      // tulsi and mint: opposite pairs at each node, a quarter turn between pairs, smaller toward the tip
      for(let i=1;i<=6;i++){ const L0=(k==='mint' ? 48 : 44)*(1.1-i*0.09); [0, Math.PI].forEach(o2=>leafAt(pts[i], a+o2+i*Math.PI/2, L0, L0*D.w, 0.8+R()*0.6, 0.85+R()*0.3)); }
      if(k==='tulsi') kit.add(tube([pts[6], [pts[6][0], pts[6][1]+34, pts[6][2]]], 2.2, { n:5, caps:true }), 'plain:6c4f63:0.8', null); } }
  const soilTex=()=>pair('soil', 256, 256, (x, h, W, H)=>{ const R=rng(61); x.fillStyle='#3b2a1e'; x.fillRect(0, 0, W, H); h.fillStyle='#777'; h.fillRect(0, 0, W, H);
    for(let i=0;i<3000;i++){ const r=0.6+R()*2.4, px=R()*W, py=R()*H, d=R(); x.fillStyle=d<0.5 ? `rgba(20,12,8,0.5)` : d<0.8 ? `rgba(95,70,48,0.5)` : 'rgba(170,150,120,0.5)'; x.beginPath(); x.arc(px, py, r, 0, TAU); x.fill(); h.fillStyle=d<0.5 ? '#333' : '#ccc'; h.beginPath(); h.arc(px, py, r, 0, TAU); h.fill(); } });
  function pot(kit, R0, R1, H, mk, x, z, herb, R){ kit.within(M(x, 0, z), ()=>{
    kit.add(P('pot', [[0, 0], [R0-3, 0], [R0, 2, true], [R1-6, H-20], [R1, H-19, true], [R1+1, H-17], [R1+1, H-2], [R1, H], [R1-5, H, true], [R1-5, H-14], [R0-4, 8], [0, 8]], { n:36, tile:120, R:R1 }), mk, null);
    kit.add(P('soil', [[0, H-26], [R1-7, H-26, true], [R1-7, H-18], [R1*0.5, H-15], [0, H-14.5]], { n:24, tile:80 }), 'soil', null);
    plant(kit, herb, R, H-15, R1); }); }
  kind('herbs', 'Herbs in pots', 'Fruit and herbs', 11000, [
    { id:'tulsi', name:'Tulsi in terracotta', opts:{ v:['tulsi'] } }, { id:'mint', name:'Mint in a glazed pot', opts:{ v:['mint'], pot:'glaze:8b9a7e' } },
    { id:'curry-leaf', name:'Curry leaf', opts:{ v:['curry'] } }, { id:'coriander', name:'Coriander', opts:{ v:['coriander'], pot:'glaze:c8973b' } },
    { id:'trio', name:'Three on a wooden tray', opts:{ v:['tulsi', 'mint', 'coriander'], small:true } },
  ], (kit, o, R)=>{ if(o.small){ kit.add(rbox(400, 16, 130, 4), 'wood-oiled:teak', null); kit.within(M(0, 16, 0), ()=>o.v.forEach((h, i)=>pot(kit, 38, 52, 100, i===1 ? 'glaze:8b9a7e' : 'terracotta', (i-1)*128, 0, h, R))); return; }
    pot(kit, 48, 66, 128, o.pot||'terracotta', 0, 0, o.v[0], R); });

  /* ---------------- a tea tray ---------------- */
  // a tray swept round a rounded rectangle: its floor, a rim, a rolled lip
  function tray(kit, w, d, h, mk, m){ kit.add(rrevolve([[0, 0], [26, 0], [29, 1.5], [30, 4], [31, h-2], [32, h], [30.4, h+0.6], [29, h-1, true], [28, 6], [25, 3.2], [0, 3.2]], w/2-30, d/2-30, { nc:6, tile:160 }), mk, m); }
  const fluted=(r, y, a)=>r+(y<60 ? 0.9*Math.cos(a*14) : 0);
  function chaiGlass(kit, x, z, mk){ const m=M(x, 0, z); kit.add(P('chai-glass', [[0, 0], [23, 0], [24.4, 1.4], [24.6, 4], [29, 72], [29.6, 76], [28.4, 77], [27.6, 75.6, true], [27.1, 72], [22.8, 6.5], [20, 4.5], [0, 4.5]], { n:28, rf:fluted }), 'glass', m);
    kit.add(P('chai', [[0, 4.8], [21.8, 4.8], [22.6, 7], [26.2, 60, true], [24, 60.6], [0, 60.8]], { n:24 }), mk||'chai', m); }
  function kulhad(kit, x, z){ const m=M(x, 0, z); kit.add(P('kulhad', [[0, 0], [20, 0], [22, 2, true], [24, 6], [30, 52], [33, 70], [32, 72], [29, 71, true], [27.4, 52], [20, 9], [0, 8]], { n:28, tile:120, R:30 }), 'terracotta', m); kit.add(P('kchai', [[0, 8.2], [19.6, 8.2], [27, 56, true], [24, 56.6], [0, 56.8]], { n:22 }), 'chai', m); }
  function teapot(kit, glaze, m){ kit.within(m, ()=>{ kit.add(P('teapot', [[0, 2], [40, 2], [42, 0, true], [48, 0.5], [56, 8], [72, 40], [72, 62], [62, 86], [44, 98], [40, 99, true], [38, 96], [0, 96]], { n:44 }), glaze, null);
    kit.add(P('teapot-lid', [[0, 95.5], [38.5, 95.5, true], [42, 97], [40, 103], [28, 110], [10, 112, true], [8, 116], [12, 122], [8, 127], [0, 128]], { n:36 }), glaze, null);
    kit.add(tube([[60, 30, 0], [84, 42, 0], [100, 68, 0], [112, 90, 0]], t=>mix(13, 6, t), { n:12 }), glaze, null);
    kit.add(tube(roundPath([[-62, 82, 0], [-102, 78, 0], [-104, 34, 0], [-66, 22, 0]], 22, 5), 6.5, { n:10, flat:1.5, up:[0, 0, 1] }), glaze, null); }); }
  function cup(kit, glaze, m, empty){ kit.within(m, ()=>{ kit.add(P('saucer', [[0, 1.5], [40, 1.5], [42, 0, true], [46, 0.4], [62, 8], [74, 13], [73.2, 14.6], [60, 10], [44, 5], [0, 4]], { n:36 }), glaze, null);
    kit.add(P('cup', [[0, 4], [24, 4], [26, 6, true], [30, 12], [40, 48], [41, 58], [39.4, 59], [38.4, 56, true], [37, 46], [27, 14], [0, 11]], { n:32 }), glaze, null);
    if(!empty) kit.add(P('cup-tea', [[0, 11.2], [27.4, 11.2], [36.4, 46, true], [33, 46.4], [0, 46.6]], { n:24 }), 'chai-dark', null);
    kit.add(tube(roundPath([[38, 48, 0], [58, 46, 0], [58, 24, 0], [34, 22, 0]], 9, 4), 3.6, { n:8, flat:1.6, up:[0, 0, 1] }), glaze, null); }); }
  function biscuits(kit, m, n){ kit.within(m, ()=>{ kit.add(P('plate-s', [[0, 0], [44, 0], [46, 1.5, true], [70, 9], [74, 12], [73, 13.6], [70, 11.4], [46, 4], [0, 3.4]], { n:36 }), 'mirror', null);
    for(let i=0;i<n;i++) kit.add(rbox(56, 6, 42, 2.2, { seg:2, tile:62 }), 'cookie', M((i%2)*6-3, 3.6+i*6.2, (i%3)*3-3, 0.25*i)); }); }
  kind('tea-tray', 'Tea tray', 'Serving', 13000, [
    { id:'chai', name:'Cutting chai on a steel tray', opts:{ v:'chai' } }, { id:'teapot', name:'A teapot and two cups', opts:{ v:'teapot' } }, { id:'kulhad', name:'Kulhads on wood', opts:{ v:'kulhad' } },
  ], (kit, o)=>{
    if(o.v==='chai'){ tray(kit, 320, 220, 20, 'mirror', null); kit.within(M(0, 3.2, 0), ()=>{ [[-104, -46], [-44, -52], [-98, 24], [-34, 18]].forEach(([x, z])=>chaiGlass(kit, x, z)); biscuits(kit, M(76, 0, 2), 4); }); }
    else if(o.v==='teapot'){ tray(kit, 380, 250, 22, 'wood-oiled:acacia', null); kit.within(M(0, 3.2, 0), ()=>{ teapot(kit, 'glaze:4e6a73', M(-70, 0, -10, 0.3)); cup(kit, 'glaze:4e6a73', M(88, 0, -42, 0.4)); cup(kit, 'glaze:4e6a73', M(96, 0, 58, -0.2)); }); }
    else { tray(kit, 340, 220, 18, 'wood-oiled:sheesham', null); kit.within(M(0, 3.2, 0), ()=>{ [[-110, -40], [-44, -48], [-104, 34], [-38, 26], [26, -36]].forEach(([x, z])=>kulhad(kit, x, z)); biscuits(kit, M(98, 0, 30), 3); }); } });

  /* ---------------- cookbooks ---------------- */
  // made-up titles (no real book's), each its own cloth and cover
  const BOOKS=[['The Indian Pantry', '#7a3b2e', '#efe2c8'], ['Dal, Rice & Roti', '#2f4a3f', '#e8d9b4'], ['Everyday Chai', '#c9a24a', '#2a2420'], ['Masala Notes', '#283a5c', '#ead8b0'], ['Monsoon Kitchen', '#6b6f5a', '#f1e6cf'], ['Small Plates', '#a85a3c', '#f3e5cc']];
  const coverTex=()=>one('covers', 1024, 1024, (x, W, H)=>{ const cw=W/3, ch=H/2;
    BOOKS.forEach(([t, bg, ink], i)=>{ const X=(i%3)*cw, Y=Math.floor(i/3)*ch, R=rng(hash(t)); x.fillStyle=bg; x.fillRect(X, Y, cw, ch);
      for(let k=0;k<900;k++){ x.fillStyle=`rgba(${R()<0.5 ? '0,0,0' : '255,255,255'},0.04)`; x.fillRect(X+R()*cw, Y+R()*ch, 2, 2); }
      x.strokeStyle=ink; x.fillStyle=ink; x.globalAlpha=0.85;
      const cx=X+cw/2, cy=Y+ch*0.44, k=i%3;
      if(k===0){ x.lineWidth=3; x.beginPath(); x.arc(cx, cy, 70, 0, TAU); x.stroke(); for(let j=0;j<6;j++){ const a=j/6*TAU; x.beginPath(); x.arc(cx+Math.cos(a)*44, cy+Math.sin(a)*44, 16, 0, TAU); x.stroke(); } x.beginPath(); x.arc(cx, cy, 18, 0, TAU); x.stroke(); }
      else if(k===1){ for(let j=0;j<5;j++){ x.save(); x.translate(cx, cy+40); x.rotate((j-2)*0.42); x.beginPath(); x.ellipse(0, -60, 16, 52, 0, 0, TAU); x.fill(); x.restore(); } }
      else { x.lineWidth=4; x.beginPath(); x.moveTo(cx-50, cy-30); x.lineTo(cx-40, cy+50); x.quadraticCurveTo(cx, cy+66, cx+40, cy+50); x.lineTo(cx+50, cy-30); x.closePath(); x.stroke(); x.beginPath(); x.arc(cx+58, cy+8, 22, -1.2, 1.2); x.stroke(); for(let j=0;j<3;j++){ x.beginPath(); x.moveTo(cx-20+j*20, cy-44); x.quadraticCurveTo(cx-30+j*20, cy-64, cx-18+j*20, cy-84); x.stroke(); } }
      x.globalAlpha=1; x.textAlign='center'; x.font='600 34px Georgia, "Times New Roman", serif'; const words=t.split(' '), lines=words.length>2 ? [words.slice(0, Math.ceil(words.length/2)).join(' '), words.slice(Math.ceil(words.length/2)).join(' ')] : [t];
      lines.forEach((l, j)=>x.fillText(l, cx, Y+ch*0.74+j*40)); x.font='500 15px "Avenir Next", "Helvetica Neue", Arial, sans-serif'; x.globalAlpha=0.75; if('letterSpacing' in x) x.letterSpacing='3px'; x.fillText('RECIPES FROM HOME', cx, Y+ch*0.92); if('letterSpacing' in x) x.letterSpacing='0px'; x.globalAlpha=1; }); }, true);
  const spineTex=()=>one('spines', 512, 1024, (x, W, H)=>{ const sw=W/6; BOOKS.forEach(([t, bg, ink], i)=>{ const X=i*sw; x.fillStyle=bg; x.fillRect(X, 0, sw, H); x.fillStyle=ink; x.globalAlpha=0.5; x.fillRect(X+8, 40, sw-16, 2); x.fillRect(X+8, H-42, sw-16, 2); x.globalAlpha=1;
    x.save(); x.translate(X+sw/2, H/2); x.rotate(Math.PI/2); x.font='600 30px Georgia, "Times New Roman", serif'; x.textAlign='center'; x.textBaseline='middle'; x.fillText(t, 0, 0); x.restore(); }); }, true);
  const pagesTex=()=>one('pages', 256, 256, (x, W, H)=>{ x.fillStyle='#efe7d6'; x.fillRect(0, 0, W, H); for(let i=0;i<H;i+=2){ x.fillStyle=`rgba(120,100,70,${0.06+((i*37)%7)/70})`; x.fillRect(0, i, W, 1); } }, true);
  // a hardcover lying on its back, its spine to -x: the page block, the boards (the cover on top), the spine (its strip)
  function book(kit, b, W, T, D, m){ kit.within(m, ()=>{ const col={ col:lin(BOOKS[b][1]) }, cell=[(b%3)/3, 1-(Math.floor(b/3)+1)/2, 1/3, 1/2];
    kit.add(rbox(W-5, T-4.4, D-6, 1.2, { seg:1, tile:60 }), 'pages', M(1.5, 2.2, 0));
    kit.add(rbox(W, 2.4, D, 0.9, { seg:1, fitTop:true }), 'cover', M(0, T-2.4, 0), { uvT:cell });
    kit.add(rbox(W, 2.4, D, 0.9, { seg:1 }), 'cloth', M(0, 0, 0), col);
    kit.add(P('spine', [[0, 0], [T/2+1, 0], [T/2+1, D, true], [0, D]].map(p=>p), { n:8, a0:Math.PI, a1:TAU, fit:'y' }), 'spine', M(-W/2+1, T/2, -D/2, 0, Math.PI/2, 0), { uvT:[b/6, 0, 1/6, 1] }); }); }
  function openBook(kit, m){ kit.within(m, ()=>{ const W=170, D=230, pos=[], uv=[], idx=[], nx=16;
    for(let j=0;j<=1;j++) for(let i=0;i<=nx*2;i++){ const u=i/nx-1, x=u*W, y=12*Math.pow(1-Math.abs(u), 0.35)*Math.min(1, Math.abs(u)*8)+4*(1-Math.abs(u)); pos.push(x, y, (j-0.5)*D); uv.push(i/(nx*2), 1-j); }
    for(let i=0;i<nx*2;i++){ const a=i, b=i+1, c=i+nx*2+1, d=c+1; idx.push(a, c, b, b, c, d); }
    kit.add(geo(pos, null, uv, idx), 'print', null); kit.add(rbox(2*W+8, 3, D+8, 1, { seg:1 }), 'cloth', M(0, -3, 0), { col:lin(BOOKS[4][1]) }); }); }
  const printTex=()=>one('print', 1024, 512, (x, W, H)=>{ const R=rng(71); x.fillStyle='#f1eadb'; x.fillRect(0, 0, W, H);
    [0, 1].forEach(p=>{ const X=p*W/2; if(p===0){ x.fillStyle='#7a5a3a'; x.fillRect(X+50, 40, W/2-100, 200); const g=x.createRadialGradient(X+W/4, 140, 10, X+W/4, 140, 110); g.addColorStop(0, '#e0a040'); g.addColorStop(0.6, '#b86a2a'); g.addColorStop(1, '#5a3a22'); x.fillStyle=g; x.beginPath(); x.arc(X+W/4, 140, 82, 0, TAU); x.fill(); }
      x.fillStyle='#3a3430'; x.font='600 22px Georgia, serif'; x.fillText(p ? 'Method' : 'Dal tadka', X+50, p ? 70 : 280);
      for(let i=0;i<(p ? 16 : 7);i++){ const y=(p ? 100 : 310)+i*22; x.fillStyle='rgba(60,52,48,0.55)'; x.fillRect(X+50, y, (W/2-100)*(0.6+R()*0.4), 6); } });
    const g=x.createLinearGradient(W/2-40, 0, W/2+40, 0); g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(0.5, 'rgba(60,40,20,0.25)'); g.addColorStop(1, 'rgba(0,0,0,0)'); x.fillStyle=g; x.fillRect(W/2-40, 0, 80, H); }, true);
  kind('cookbooks', 'Cookbooks', 'Serving', 6000, [
    { id:'stack', name:'Three, lying', opts:{ v:'stack' } }, { id:'upright', name:'Four standing, one leant', opts:{ v:'upright' } }, { id:'stand', name:'One open on a stand', opts:{ v:'stand' } },
  ], (kit, o)=>{
    if(o.v==='stack'){ let y=0; [[0, 240, 26, 190, 0.05], [3, 225, 20, 176, -0.12], [2, 205, 24, 160, 0.2]].forEach(([b, D, T, W, r])=>{ book(kit, b, W, T, D, M(0, y, 0, r)); y+=T; }); }
    else if(o.v==='upright'){ let x=-90; [[0, 250, 28, 190], [1, 236, 22, 180], [3, 244, 30, 186], [5, 228, 20, 172]].forEach(([b, D, T, W])=>{ book(kit, b, W, T, D, M(x+T/2, D/2, 0, Math.PI/2, -Math.PI/2)); x+=T+1; });
      book(kit, 2, 176, 22, 232, M(x+60, 116*Math.cos(0.32)+12, 0, Math.PI/2, -Math.PI/2, 0.32)); }
    else { const tilt=-0.42; kit.add(rbox(300, 230, 12, 4), 'wood-oiled:sheesham', M(0, 30, -18, 0, tilt)); kit.add(rbox(300, 26, 34, 4), 'wood-oiled:sheesham', M(0, 0, 40, 0)); kit.add(rbox(300, 10, 12, 3), 'wood-oiled:sheesham', M(0, 26, 52));
      openBook(kit, M(0, 50+86*Math.cos(-tilt), -18+22, 0, Math.PI/2+tilt, 0, 0.82)); } });

  /* ---------------- a hand towel ---------------- */
  const CLOTH={ check:{ a:'#b3322a', b:'#e8dac2', k:'check' }, stripe:{ a:'#2f3e5c', b:'#e2d6c1', k:'stripe' }, waffle:{ a:'#8f9b80', b:'#8f9b80', k:'waffle' }, mustard:{ a:'#c4923a', b:'#e2d2b2', k:'border' } };
  const clothTex=c=>pair('cloth:'+c, 512, 512, (x, h, W, H)=>{ const C=CLOTH[c], R=rng(hash(c)); x.fillStyle=C.b; x.fillRect(0, 0, W, H);
    if(C.k==='check'){ x.fillStyle=C.a; x.globalAlpha=0.85; for(let i=0;i<4;i++){ x.fillRect(i*W/4, 0, W/8, H); x.fillRect(0, i*H/4, W, H/8); } x.globalAlpha=1; x.fillStyle='rgba(30,10,10,0.35)'; for(let i=0;i<4;i++){ x.fillRect(i*W/4+W/16-1, 0, 2, H); x.fillRect(0, i*H/4+H/16-1, W, 2); } }
    else if(C.k==='stripe'){ x.fillStyle=C.a; [0.1, 0.16, 0.6, 0.63, 0.66].forEach(t=>x.fillRect(0, t*H, W, t<0.2 ? 16 : 6)); }
    else if(C.k==='border'){ x.fillStyle=C.a; x.fillRect(0, 0, W, H); x.fillStyle=C.b; [0.05, 0.12].forEach(t=>x.fillRect(0, t*H, W, 8)); }
    else { x.fillStyle=C.a; x.fillRect(0, 0, W, H); }
    // the weave: fine threads each way (a waffle's cells deeper)
    for(let i=0;i<W;i+=3){ x.fillStyle=`rgba(0,0,0,${0.04+R()*0.05})`; x.fillRect(i, 0, 1, H); x.fillStyle=`rgba(255,255,255,${0.03+R()*0.04})`; x.fillRect(0, i, W, 1); }
    h.fillStyle='#888'; h.fillRect(0, 0, W, H); if(C.k==='waffle'){ const s=W/24; for(let j=0;j<24;j++) for(let i=0;i<24;i++){ h.fillStyle='#333'; h.fillRect(i*s+2, j*s+2, s-4, s-4); x.fillStyle='rgba(0,0,0,0.1)'; x.fillRect(i*s+2, j*s+2, s-4, s-4); } }
    else for(let j=0;j<H;j+=4) for(let i=0;i<W;i+=4){ h.fillStyle=(i+j)%8 ? '#aaa' : '#666'; h.fillRect(i, j, 4, 4); } });
  // a towel over a bar: one sheet down the front, round the bar, down the back, its folds deeper toward its hem
  function towelOver(kit, c, W, Lf, Lb, rb, R){ const nx=18, ns=34, pos=[], uv=[], idx=[], total=Lf+Lb+Math.PI*rb, folds=[0.8+R()*0.6, 1.6+R()];
    for(let j=0;j<=ns;j++){ const s=j/ns*total; let y, z; if(s<Lf){ y=-(Lf-s); z=rb; } else if(s<Lf+Math.PI*rb){ const a=(s-Lf)/rb; y=Math.sin(a)*rb; z=Math.cos(a)*rb; } else { y=-(s-Lf-Math.PI*rb); z=-rb; }
      const hang=Math.max(0, -y)/Math.max(Lf, Lb);
      for(let i=0;i<=nx;i++){ const u=i/nx-0.5, f=Math.sin(u*TAU*folds[0]+1)*5+Math.sin(u*TAU*folds[1])*3; pos.push(u*W*(1+0.04*hang), y, z+Math.sign(z||1)*f*hang); uv.push(u*W/120, s/120); } }
    for(let j=0;j<ns;j++) for(let i=0;i<nx;i++){ const a=j*(nx+1)+i, b=a+1, cc=a+nx+1, d=cc+1; idx.push(a, cc, b, b, cc, d); }
    kit.add(geo(pos, null, uv, idx), 'cloth:'+c, null); }
  kind('hand-towel', 'Hand towel', 'Serving', 5000, [
    { id:'folded-check', name:'Folded, red check', opts:{ cloth:'check' } }, { id:'folded-waffle', name:'Folded, sage waffle', opts:{ cloth:'waffle', second:'mustard' } },
    { id:'bar-stripe', name:'Over a steel bar, indigo stripe', opts:{ cloth:'stripe', hang:true } }, { id:'bar-check', name:'Over a steel bar, check', opts:{ cloth:'check', hang:true } },
  ], (kit, o, R)=>{
    if(!o.hang){ kit.add(rbox(250, 22, 150, 9, { tile:120 }), 'cloth:'+o.cloth, M(0, 0, 0, 0.04)); kit.add(rbox(236, 20, 140, 9, { tile:120 }), 'cloth:'+(o.second||o.cloth), M(6, 21, -4, -0.1)); return; }
    // the bar, its posts back to the wall (at -z)
    kit.add(tube([[-200, 0, 0], [200, 0, 0]], 8, { n:16, caps:true }), 'steel', null);
    [-1, 1].forEach(sx=>{ kit.add(tube(roundPath([[sx*200, 0, 0], [sx*212, 0, 0], [sx*212, 0, -46]], 10, 4), 6, { n:12 }), 'steel', null); kit.add(P('rose', [[0, 0], [20, 0], [21, 2, true], [21, 8], [18, 10], [0, 10]], { n:24 }), 'steel', M(sx*212, 0, -56, 0, Math.PI/2)); });
    towelOver(kit, o.cloth, 280, 300, 330, 10.5, R); kit.meta={ hang:'bar' }; });

  /* ---------------- a dish rack ---------------- */
  // steel wire: a base frame, prongs the plates stand in, a rail for cups, on a drip tray; plates, katoris and tumblers in it
  function wire(kit, pts, r, mk, round){ kit.add(tube(round===false ? pts : roundPath(pts, 10, 3), r||2.2, { n:5 }), mk||'steel', null); }
  function plate(kit, mk, R, m){ m=MUL(m, M(0, 0, -R*0.98)); kit.add(P('plate:'+R, [[0, 0], [R*0.62, 0], [R*0.64, 1.6, true], [R*0.95, 9], [R, 12], [R-0.6, 13.4], [R*0.94, 11], [R*0.64, 4], [0, 3.2]], { n:40 }), mk, m); }
  function katoriUp(kit, mk, m){ kit.add(P('katori-out', [[0, 0], [30, 0], [32, 1.5, true], [40, 38], [40.8, 39.4], [40, 40], [39, 38.6, true], [31, 3], [0, 2.6]], { n:28 }), mk, m); }
  kind('dish-rack', 'Dish rack', 'Serving', 16000, [
    { id:'steel', name:'Steel, thalis, katoris, tumblers', opts:{ v:'steel' } }, { id:'ceramic', name:'Steel, glazed plates and mugs', opts:{ v:'ceramic' } }, { id:'bamboo', name:'Bamboo, plates', opts:{ v:'bamboo' } },
  ], (kit, o)=>{ const W=440, D=290, H=150, bamboo=o.v==='bamboo', wd='wood-oiled:bamboo';
    if(!bamboo){ tray(kit, W+40, D+40, 22, 'steel', null);
      kit.within(M(0, 22, 0), ()=>{
        [[-W/2, -D/2], [W/2, -D/2], [W/2, D/2], [-W/2, D/2]].forEach(([x, z])=>wire(kit, [[x, 0, z], [x, H, z]], 2.6, 'steel', false));
        [8, 60].forEach(y=>wire(kit, [[-W/2, y, -D/2], [W/2, y, -D/2], [W/2, y, D/2], [-W/2, y, D/2], [-W/2, y, -D/2]], 2.4));
        wire(kit, [[-W/2, H, -D/2], [W/2, H, -D/2]], 2.4, 'steel', false);
        for(let i=0;i<9;i++){ const x=-W/2+20+i*(W-40)/8; wire(kit, [[x, 8, -D/2], [x, 8, D/2]], 1.8, 'steel', false); }
        for(let i=0;i<10;i++){ const x=-W/2+70+i*22; wire(kit, [[x, 8, -80], [x, 70, -80], [x+6, 74, -80], [x+12, 70, -80], [x+12, 8, -80]], 1.6); }
        wire(kit, [[-W/2, 100, 90], [W/2, 100, 90]], 2.2, 'steel', false); for(let i=0;i<4;i++){ const x=-W/2+60+i*100; wire(kit, [[x, 100, 90], [x, 40, 90]], 1.8, 'steel', false); }
        if(o.v==='steel'){ [0, 1, 2, 3].forEach(i=>plate(kit, 'mirror', 150, M(-W/2+92+i*44, 10, -80, Math.PI/2, Math.PI/2-0.14+i*0.04)));
          [[-120, 70], [-30, 60]].forEach(([x, z])=>katoriUp(kit, 'mirror', M(x, 10+40.6, z, 0, Math.PI)));
          [[-W/2+60, 0], [-W/2+160, 1]].forEach(([x])=>tumbler(kit, 0.75, x, 90, 'mirror', 0.9)); }
        else { const G=['glaze:8e9c86', 'glaze:c9b69a', 'glaze:8e9c86', 'glaze:6c7f93']; G.forEach((g, i)=>plate(kit, g, 130, M(-W/2+92+i*44, 10, -80, Math.PI/2, Math.PI/2-0.12+i*0.04)));
          [[-60, 70, 'glaze:6c7f93'], [60, 60, 'glaze:c88a5a']].forEach(([x, z, g])=>cup(kit, g, M(x, 10, z, 0.6), true)); } }); return; }
    kit.add(rbox(W, 14, D, 3), wd, null); for(let i=0;i<7;i++) kit.add(rbox(W-20, 4, 20, 1.5), wd, M(0, 14, -D/2+30+i*38));
    for(let i=0;i<10;i++){ const x=-W/2+70+i*30; [-1, 1].forEach(s2=>kit.add(P('dowel', [[0, 0], [4.5, 0], [4.5, 90, true], [3.2, 95], [0, 96]], { n:8 }), wd, M(x, 14, -60+s2*26))); }
    ['glaze:8e9c86', 'glaze:c9b69a', 'glaze:6c7f93', 'glaze:c88a5a'].forEach((g, i)=>plate(kit, g, 130, M(-W/2+85+i*60, 18, -60, Math.PI/2, Math.PI/2-0.1+i*0.05))); });


  /* ================= appliances: chimneys, built-in ovens, microwaves, fridges ================= */
  // (PD, 12 Dec 2026: "the straight and the inclined one, in black and in chrome ... the integrated oven with the glass,
  // such that it's visible inside ... two microwaves, one black and one white ... one two-door and one four-door
  // refrigerator in black or grey ... as photoreal as possible") Drawn at a maker's usual sizes; o.w, o.h and o.d (mm)
  // draw one at a catalogue SKU's own. Front to +z, as every prop. kit.meta.mount says where it goes: 'wall' (a chimney,
  // its hood's underside at y 0 and its stack whole up to o.h), 'built-in' (an oven or microwave in a housing: its fascia
  // at the front, its body behind), 'counter' or 'floor' (it stands, with its contact shadow)

  // a brushed finish with its streaks up and down (a fridge door), a smudged gloss (black glass: roughness a little up
  // where a hand has been), a baffle filter's louvres
  const brushedV=()=>one('brushed-v', 512, 512, (x, W, H)=>{ const R=rng(17); x.fillStyle='rgb(222,222,222)'; x.fillRect(0, 0, W, H);
    for(let i=0;i<2400;i++){ const X=R()*W, g=185+R()*60|0, y0=R()*H, L=40+R()*460, t=0.5+R()*1.2; x.fillStyle=`rgba(${g},${g},${g},${0.15+R()*0.35})`; x.fillRect(X, y0, t, L); if(y0+L>H) x.fillRect(X, y0-H, t, L); } });
  const smudge=()=>one('smudge', 512, 512, (x, W, H)=>{ const R=rng(23); x.fillStyle='rgb(58,58,58)'; x.fillRect(0, 0, W, H);
    for(let i=0;i<40;i++){ const r=24+R()*80, cx=R()*W, cy=R()*H, a=0.1+R()*0.16; wrapped(W, H, cx, cy, r, (X, Y)=>{ const g=x.createRadialGradient(X, Y, 0, X, Y, r); g.addColorStop(0, `rgba(160,160,160,${a})`); g.addColorStop(1, 'rgba(160,160,160,0)'); x.fillStyle=g; x.fillRect(X-r, Y-r, 2*r, 2*r); }); }
    for(let i=0;i<300;i++){ const X=R()*W, Y=R()*H, a=R()*TAU, L=6+R()*34; x.strokeStyle=`rgba(130,130,130,${0.04+R()*0.08})`; x.lineWidth=0.6+R()*1.4; x.beginPath(); x.moveTo(X, Y); x.lineTo(X+Math.cos(a)*L, Y+Math.sin(a)*L); x.stroke(); } });
  const baffleTex=()=>one('baffle', 256, 64, (x, W, H)=>{ x.fillStyle='#c4c4c4'; x.fillRect(0, 0, W, H); const n=8, s=W/n;
    for(let i=0;i<n;i++){ const g=x.createLinearGradient(i*s, 0, (i+1)*s, 0); g.addColorStop(0, '#f4f4f4'); g.addColorStop(0.42, '#cfcfcf'); g.addColorStop(0.5, '#6e6e6e'); g.addColorStop(0.58, '#9a9a9a'); g.addColorStop(1, '#e2e2e2'); x.fillStyle=g; x.fillRect(i*s, 0, s, H); } }, true);

  // the controls, drawn: a colour map and a glow map (only what lights up), each panel its own
  function uiPair(key, W, H, draw){ if(TEX.has(key+':c')) return { map:TEX.get(key+':c'), glow:TEX.get(key+':g') }; if(!DOC){ TEX.set(key+':c', null); TEX.set(key+':g', null); return { map:null, glow:null }; }
    const a=canvasOf(W, H), b=canvasOf(W, H); draw(a.getContext('2d'), W, H, false); draw(b.getContext('2d'), W, H, true);
    const m=texOf(key+':c', a, true), g=texOf(key+':g', b, true); [m, g].forEach(t=>{ t.wrapS=t.wrapT=THREE.ClampToEdgeWrapping; }); return { map:m, glow:g }; }
  const FONT='-apple-system, "Helvetica Neue", Arial, sans-serif';
  // a touch key's mark: power, fan, light, clock, plus, minus, start, stop, a wave (microwave), a grill, snowflake
  function icon(x, k, cx, cy, r, col, lw){ x.save(); x.strokeStyle=col; x.fillStyle=col; x.lineWidth=lw||Math.max(1.5, r*0.16); x.lineCap='round'; x.beginPath();
    if(k==='power'){ x.arc(cx, cy, r*0.8, -Math.PI/2+0.7, -Math.PI/2-0.7+TAU); x.moveTo(cx, cy-r); x.lineTo(cx, cy-r*0.15); x.stroke(); }
    else if(k==='fan'){ for(let i=0;i<3;i++){ const a=i*TAU/3; x.ellipse(cx+Math.cos(a)*r*0.45, cy+Math.sin(a)*r*0.45, r*0.5, r*0.22, a, 0, TAU); } x.stroke(); }
    else if(k==='light'){ x.arc(cx, cy-r*0.2, r*0.55, Math.PI*0.8, Math.PI*2.2); x.lineTo(cx+r*0.25, cy+r*0.6); x.lineTo(cx-r*0.25, cy+r*0.6); x.closePath(); x.stroke(); x.beginPath(); x.moveTo(cx-r*0.25, cy+r*0.85); x.lineTo(cx+r*0.25, cy+r*0.85); x.stroke(); }
    else if(k==='clock'){ x.arc(cx, cy, r*0.8, 0, TAU); x.moveTo(cx, cy); x.lineTo(cx, cy-r*0.5); x.moveTo(cx, cy); x.lineTo(cx+r*0.38, cy); x.stroke(); }
    else if(k==='plus' || k==='minus'){ x.moveTo(cx-r*0.6, cy); x.lineTo(cx+r*0.6, cy); if(k==='plus'){ x.moveTo(cx, cy-r*0.6); x.lineTo(cx, cy+r*0.6); } x.stroke(); }
    else if(k==='start'){ x.moveTo(cx-r*0.4, cy-r*0.6); x.lineTo(cx+r*0.6, cy); x.lineTo(cx-r*0.4, cy+r*0.6); x.closePath(); x.fill(); }
    else if(k==='stop'){ x.rect(cx-r*0.5, cy-r*0.5, r, r); x.fill(); }
    else if(k==='wave'){ for(let j=-1;j<=1;j++){ x.moveTo(cx-r*0.7, cy+j*r*0.45); x.bezierCurveTo(cx-r*0.3, cy+j*r*0.45-r*0.3, cx+r*0.1, cy+j*r*0.45+r*0.3, cx+r*0.7, cy+j*r*0.45); } x.stroke(); }
    else if(k==='grill'){ x.moveTo(cx-r*0.7, cy-r*0.55); x.lineTo(cx+r*0.7, cy-r*0.55); for(let i=0;i<3;i++){ const X=cx-r*0.45+i*r*0.45; x.moveTo(X, cy-r*0.3); x.lineTo(X-r*0.15, cy); x.lineTo(X+r*0.1, cy+r*0.25); x.lineTo(X-r*0.05, cy+r*0.6); } x.stroke(); }
    else if(k==='snow'){ for(let i=0;i<3;i++){ const a=i*Math.PI/3; x.moveTo(cx-Math.cos(a)*r*0.8, cy-Math.sin(a)*r*0.8); x.lineTo(cx+Math.cos(a)*r*0.8, cy+Math.sin(a)*r*0.8); } x.stroke(); }
    x.restore(); }
  // digits as a display shows them, with a faint halo in the glow
  function digits(x, s, cx, cy, size, col, lit){ x.save(); x.font=`300 ${size}px ${FONT}`; x.textAlign='center'; x.textBaseline='middle'; if(lit){ x.shadowColor=col; x.shadowBlur=size*0.25; } x.fillStyle=col; x.fillText(s, cx, cy); x.restore(); }
  const UI={
    // an oven's panel between its knobs: the clock in amber, the touch keys round it
    oven:(x, W, H, lit)=>{ x.fillStyle='#000'; x.fillRect(0, 0, W, H); const keys=['fan', 'light', 'clock', 'minus', 'plus', 'power'], dim=lit ? '#2a1a08' : '#8a8f96';
      digits(x, '12:30', W/2, H*0.52, H*0.52, lit ? '#ffb347' : '#ff9a2a', lit);
      keys.forEach((k, i)=>{ const cx=i<3 ? W*0.08+i*W*0.105 : W*0.71+(i-3)*W*0.105; icon(x, k, cx, H*0.52, H*0.2, k==='power' && lit ? '#ffb347' : dim); });
},
    // a microwave's strip: the display in a dark window, then its keys in pairs
    mw:(x, W, H, lit, white, open)=>{ x.fillStyle=lit ? '#000' : white ? '#dcdcd8' : '#060607'; x.fillRect(0, 0, W, H);
      if(!lit){ x.fillStyle='#0b0c0e'; x.beginPath(); x.roundRect ? x.roundRect(W*0.1, H*0.05, W*0.8, H*0.13, 10) : x.rect(W*0.1, H*0.05, W*0.8, H*0.13); x.fill(); }
      digits(x, '10:45', W/2, H*0.115, H*0.07, lit ? '#d8ecff' : '#a9d4ff', lit);
      const keys=['wave', 'grill', 'fan', 'clock', 'minus', 'plus', 'stop', 'start'], ink=white ? '#4a4a4a' : '#9aa0a8';
      keys.forEach((k, i)=>{ const cx=W*(i%2 ? 0.7 : 0.3), cy=H*(0.29+Math.floor(i/2)*0.15); if(lit){ if(k==='start') icon(x, k, cx, cy, W*0.11, '#3a6a2a'); return; }
        x.strokeStyle=white ? 'rgba(0,0,0,0.12)' : 'rgba(255,255,255,0.1)'; x.lineWidth=2; x.beginPath(); x.arc(cx, cy, W*0.19, 0, TAU); x.stroke(); icon(x, k, cx, cy, W*0.1, k==='start' ? (white ? '#3d7a2a' : '#6fbf4e') : ink); });
      // a counter one opens by its key (a built-in one by its handle)
      if(open && !lit){ x.strokeStyle=white ? 'rgba(0,0,0,0.22)' : 'rgba(255,255,255,0.18)'; x.lineWidth=2; x.beginPath(); x.roundRect ? x.roundRect(W*0.16, H*0.86, W*0.68, H*0.08, 8) : x.rect(W*0.16, H*0.86, W*0.68, H*0.08); x.stroke();
        x.font=`600 ${W*0.07}px ${FONT}`; x.textAlign='center'; x.textBaseline='middle'; x.fillStyle=ink; x.fillText('OPEN', W/2, H*0.902); } },
    // a chimney's touch strip
    hood:(x, W, H, lit)=>{ x.fillStyle='#000'; x.fillRect(0, 0, W, H); const keys=['power', 'minus', 'fan', 'plus', 'light', 'clock'];
      keys.forEach((k, i)=>{ const cx=W*(0.08+i*0.168); icon(x, k, cx, H/2, H*0.26, lit ? (k==='power' ? '#7fc4ff' : '#1a1f26') : '#c9ced4'); });
      if(!lit) { x.fillStyle='rgba(255,255,255,0.5)'; for(let i=0;i<3;i++) x.fillRect(W*0.5-W*0.03+i*W*0.025, H*0.75, W*0.012, H*0.08); } },
    // a fridge's display: the fridge and the freezer's temperatures
    fridge:(x, W, H, lit)=>{ x.fillStyle='#000'; x.fillRect(0, 0, W, H); const c=lit ? '#e8f4ff' : '#cfe4ff';
      digits(x, '3°', W*0.3, H*0.44, H*0.36, c, lit); digits(x, '-18°', W*0.72, H*0.44, H*0.36, c, lit);
      if(!lit){ x.font=`600 ${H*0.09}px ${FONT}`; x.textAlign='center'; x.fillStyle='#7d8590'; x.fillText('FRIDGE', W*0.3, H*0.78); x.fillText('FREEZER', W*0.72, H*0.78); }
      icon(x, 'snow', W*0.92, H*0.15, H*0.08, lit ? '#2b3540' : '#7d8590'); },
  };
  const uiTex=k=>{ const [id, v, o]=k.split('-'); const S={ oven:[1024, 200], mw:[256, 768], hood:[512, 72], fridge:[384, 256] }[id]||[256, 256]; return uiPair('ui:'+k, S[0], S[1], (x, W, H, lit)=>UI[id](x, W, H, lit, v==='white', o==='open')); };

  // the appliances' own reflection (PD: "add a little bit more shine to the space"): a bright room round them, windows
  // each way and panels over, in half floats so a window is far brighter than a wall. Black glass and steel then catch a
  // highlight whichever wall they stand on (the canvas's room reflection lights a front only by its dim back wall). The
  // canvas's light still scales it, as every surface's (SCLight's env). r137 turns it into its blurred mips itself
  const studio=()=>{ if(TEX.has('studio')) return TEX.get('studio'); if(!DOC || !THREE.DataUtils){ TEX.set('studio', null); return null; }
    const W=512, H=256, c=canvasOf(W, H), x=c.getContext('2d'), m=canvasOf(W, H), y=m.getContext('2d');
    const g=x.createLinearGradient(0, 0, 0, H); [[0, '#efebe4'], [0.3, '#ddd6cb'], [0.5, '#c9c0b3'], [0.53, '#b8ab98'], [0.58, '#d9cdb9'], [0.66, '#c7b9a3'], [0.75, '#8a7f71'], [1, '#6e665c']].forEach(([s, k])=>g.addColorStop(s, k)); x.fillStyle=g; x.fillRect(0, 0, W, H);
    y.fillStyle='#000'; y.fillRect(0, 0, W, H);
    // u 0.75 looks to +z (what a front faces), 0.25 to -z, 0.5 to +x, 0 and 1 to -x; v from the top, the horizon at half
    const win=(u, w, v0, v1, k)=>[0, -W, W].forEach(o=>{ const X=u*W+o-w/2, Y=v0*H, h=(v1-v0)*H; x.fillStyle='#29292b'; x.fillRect(X-3, Y-3, w+6, h+6);
      x.fillStyle='#fdfcf9'; x.fillRect(X, Y, w, h); y.fillStyle=`rgb(${k},${k},${k})`; y.fillRect(X, Y, w, h); });
    // tall narrow lights, as a photographer's strips: a flat front then carries a band of shine across part of it, never
    // a whole window over its glass, and the band slides as the eye moves; none straight ahead of a front
    [[0.705, 12, 255], [0.6, 8, 180], [0.9, 10, 170], [0.5, 12, 150], [0.25, 12, 150], [0, 12, 150]].forEach(([u, w, k])=>win(u, w, 0.18, 0.62, k));
    win(0.835, 40, 0.25, 0.39, 255);                                                   // a softbox, front right and up
    x.fillStyle='#fffdf8'; x.fillRect(0, 0.44*H, W, 3); y.fillStyle='rgb(110,110,110)'; y.fillRect(0, 0.44*H, W, 3);   // a line of light, 10 degrees up
    for(let i=0;i<6;i++){ const X=i*W/6+18; x.fillStyle='#ffffff'; x.fillRect(X, 6, W/6-36, 14); y.fillStyle='rgb(140,140,140)'; y.fillRect(X, 6, W/6-36, 14); }
    const A=x.getImageData(0, 0, W, H).data, B=y.getImageData(0, 0, W, H).data, d=new Uint16Array(W*H*4), half=THREE.DataUtils.toHalfFloat, lin=v=>{ v/=255; return v<=0.04045 ? v/12.92 : Math.pow((v+0.055)/1.055, 2.4); };
    for(let j=0;j<H;j++) for(let i=0;i<W;i++){ const s=(j*W+i)*4, q=((H-1-j)*W+i)*4, k=1+4.5*B[s]/255; for(let n=0;n<3;n++) d[q+n]=half(lin(A[s+n])*k); d[q+3]=half(1); }
    const t=new THREE.DataTexture(d, W, H, THREE.RGBAFormat, THREE.HalfFloatType); t.mapping=THREE.EquirectangularReflectionMapping; t.magFilter=t.minFilter=THREE.LinearFilter; t.generateMipmaps=false; t.needsUpdate=true; t.name='prop:studio'; TEX.set('studio', t); return t; };
  // the appliances' materials (matFor asks here before its fallback), each with the studio's reflection
  function applMat(kind, a, k){ const am=(key, o)=>mat(key, Object.assign({ envMap:studio() }, o));
    switch(kind){
      case 'chrome': return am(k, { color:'#e6e8eb', metalness:1, roughness:0.12, roughnessMap:brushed(), envMapIntensity:1 });
      case 'dark-chrome': return am(k, { color:'#5c5e62', metalness:1, roughness:0.15, envMapIntensity:1.1 });
      // brushed stainless, its grain across (a hood, an oven's panel) or up and down (a chimney's stack)
      case 'inox': return am(k, { color:'#b9bbbd', metalness:1, roughness:a==='hip' ? 0.5 : 0.36, roughnessMap:a==='v' || a==='hip' ? brushedV() : brushed(), envMapIntensity:a==='hip' ? 0.6 : 0.95 });
      case 'alu': return am(k, { color:'#cfd1d3', metalness:1, roughness:0.3, roughnessMap:brushed(), envMapIntensity:1 });
      // black steel: a coated metal, its grain under a clear coat (a chimney's body, a fridge's door)
      case 'black-steel': return am(k, { color:'#1e1f21', metalness:0.9, roughness:0.36, roughnessMap:a==='v' ? brushedV() : brushed(), clearcoat:1, clearcoatRoughness:0.12, envMapIntensity:1 });
      case 'black-paint': return am(k, { color:'#18191b', metalness:0.3, roughness:0.38, clearcoat:0.8, clearcoatRoughness:0.15, envMapIntensity:1 });
      // a black hood's body: painted steel, softer than its glass so the two part
      case 'hood-black': return am(k, { color:'#1c1c1c', metalness:0.5, roughness:a==='hip' ? 0.5 : 0.42, roughnessMap:a==='v' || a==='hip' ? brushedV() : brushed(), clearcoat:0.3, clearcoatRoughness:0.2, envMapIntensity:1 });
      case 'black-glass': return am(k, { color:'#050505', roughness:0.3, roughnessMap:smudge(), clearcoat:1, clearcoatRoughness:0.03, specularIntensity:1, envMapIntensity:1.3 });
      case 'white-glass': return am(k, { color:'#dededa', roughness:0.22, roughnessMap:smudge(), clearcoat:1, clearcoatRoughness:0.04, envMapIntensity:1 });
      case 'gloss-white': return am(k, { color:'#d9d9d5', roughness:0.5, clearcoat:0.2, clearcoatRoughness:0.3, envMapIntensity:0.8 });
      // a window's glass: a dark tint over what is behind, and its reflection laid on by adding (so a dark glass keeps a
      // bright window in it, where a see-through material would fade it with its opacity)
      case 'smoke': return am(k, { color:'#120e0b', roughness:0.05, transparent:true, opacity:a==='in' ? 0.14 : 0.42, depthWrite:false, envMapIntensity:0.6 });
      case 'sheen': return am(k, { color:'#000000', roughness:0.03, metalness:0, clearcoat:1, clearcoatRoughness:0.02, transparent:true, depthWrite:false, blending:THREE.AdditiveBlending, envMapIntensity:a==='in' ? 0.2 : 0.5 });
      case 'enamel': return am(k, { color:'#ffffff', map:enamelTex(), roughness:0.3, clearcoat:0.6, clearcoatRoughness:0.18, emissive:a==='lit' ? '#ffb060' : '#000000', emissiveIntensity:a==='lit' ? 0.1 : 0, envMapIntensity:0.7 });
      // a bake's crust: browned in patches, darker where it caught
      case 'crust': return mat(k, { color:'#ffffff', map:crustTex(), roughness:0.7, emissive:'#ff9a40', emissiveIntensity:0.05, envMapIntensity:0.6 });
      case 'cavity': return am(k, { color:'#8c9094', metalness:0.3, roughness:0.4, emissive:a==='lit' ? '#5a4428' : '#000000', emissiveIntensity:a==='lit' ? 0.3 : 0, envMapIntensity:0.7 });
      case 'element': return am(k, { color:'#2a2a2a', metalness:0.6, roughness:0.5, envMapIntensity:0.6 });
      case 'lamp': return mat(k, { color:'#ffffff', emissive:'#fff0d2', emissiveIntensity:1.6, roughness:0.3 });
      case 'led': return mat(k, { color:'#ffffff', emissive:'#fff3df', emissiveIntensity:1.8, roughness:0.3 });
      case 'rubber': return mat(k, { color:'#0a0a0a', roughness:0.9, envMapIntensity:0.3 });
      case 'plastic-dark': return am(k, { color:'#1b1c1e', roughness:0.5, envMapIntensity:0.6 });
      case 'baffle': return am(k, { color:'#ffffff', map:baffleTex(), metalness:1, roughness:0.32, envMapIntensity:1 });
      // a door's perforated screen as it reads at a kitchen's distance: an even dark veil (its holes drawn alias into bands)
      case 'screen': return mat(k, { color:'#151515', transparent:true, opacity:0.55, depthWrite:false, roughness:0.5, metalness:0.2, side:THREE.DoubleSide });
      case 'pane': return am(k, { color:'#1a1d1d', transparent:true, opacity:0.4, depthWrite:false, roughness:0.05, clearcoat:1, envMapIntensity:0.8 });
      case 'fridge': return a==='grey' ? am(k, { color:'#575a5e', metalness:1, roughness:0.36, roughnessMap:brushedV(), envMapIntensity:1 })
        : am(k, { color:'#1e1e1e', metalness:0.85, roughness:0.42, roughnessMap:brushedV(), clearcoat:1, clearcoatRoughness:0.06, envMapIntensity:1 });
      // its sides painted, matte against the doors
      case 'fridge-side': return a==='grey' ? am(k, { color:'#3a3c3f', metalness:0.3, roughness:0.6, envMapIntensity:0.8 }) : am(k, { color:'#1e1e1e', metalness:0.2, roughness:0.6, envMapIntensity:0.8 });
      // a tambour's aluminium (anodised, its grain across) and its slats (aluminium-PVC), black or silver
      case 'tb-alu': return a==='silver' ? am(k, { color:'#c3c6c9', metalness:1, roughness:0.32, roughnessMap:brushed(), envMapIntensity:0.9 })
        : am(k, { color:'#18191c', metalness:0.7, roughness:0.38, roughnessMap:brushed(), envMapIntensity:0.9 });
      case 'tb-slat': return a==='silver' ? am(k, { color:'#b6b9bd', metalness:0.9, roughness:0.34, roughnessMap:brushed(), envMapIntensity:0.85 })
        : am(k, { color:'#151619', metalness:0.55, roughness:0.4, roughnessMap:brushed(), clearcoat:0.25, clearcoatRoughness:0.3, envMapIntensity:0.85 });
      // a cabinet's board: its inside (pre-laminated, a warm off-white, never a pure white) and its outside in a shade
      case 'tb-in': return mat(k, { color:'#e4dfd5', roughness:0.62, envMapIntensity:0.6 });
      case 'tb-board': return mat(k, { color:'#'+(a||'b9ab97'), roughness:0.52, envMapIntensity:0.7 });
      case 'ui': { const t=uiTex(a); return am(k, { color:'#ffffff', map:t.map, emissiveMap:t.glow, emissive:'#ffffff', emissiveIntensity:1.5, roughness:0.28, roughnessMap:smudge(), clearcoat:1, clearcoatRoughness:0.03, envMapIntensity:1.2 }); }
    }
    return null; }
  const crustTex=()=>one('crust', 256, 256, (x, W)=>{ const R=rng(31); x.fillStyle='#c98f4e'; x.fillRect(0, 0, W, W);
    for(let i=0;i<220;i++){ const r=6+R()*26, cx=R()*W, cy=R()*W, dk=R()<0.6; wrapped(W, W, cx, cy, r, (X, Y)=>{ const g=x.createRadialGradient(X, Y, 0, X, Y, r); g.addColorStop(0, dk ? `rgba(110,58,22,${0.25+R()*0.35})` : `rgba(236,190,120,${0.2+R()*0.3})`); g.addColorStop(1, 'rgba(0,0,0,0)'); x.fillStyle=g; x.fillRect(X-r, Y-r, 2*r, 2*r); }); }
    for(let i=0;i<900;i++){ x.fillStyle=`rgba(${R()<0.5 ? '70,35,12' : '245,215,160'},${0.2+R()*0.3})`; x.fillRect(R()*W, R()*W, 1+R()*2, 1+R()*2); } }, true);
  // an oven's enamel: a deep blue-grey with its fine fleck
  const enamelTex=()=>one('enamel', 256, 256, (x, W)=>{ const R=rng(29); x.fillStyle='#23272e'; x.fillRect(0, 0, W, W); for(let i=0;i<2600;i++){ const g=R()<0.5; x.fillStyle=g ? `rgba(120,130,150,${0.2+R()*0.3})` : `rgba(5,6,8,${0.3+R()*0.4})`; x.fillRect(R()*W, R()*W, 1, 1); } }, true);
  ['smoke', 'smoke:in', 'sheen', 'sheen:in', 'screen', 'pane', 'lamp', 'led'].forEach(k=>NOCAST.add(k));

  // the parts: a rounded box (its base at y), a flat panel facing +z (its UVs 0 to 1, or a window on them), a board with
  // a window cut in it (a door), a knob turned to face +z, a bar handle on two stand-offs
  const bx=(kit, w, h, d, e, mk, x, y, z, o)=>{ o=o||{}; const seg=o.seg||2, tile=o.tile||300; kit.add(shape(`rb|${w}|${h}|${d}|${e}|${seg}|${tile}`, ()=>rbox(w, h, d, e, { seg, tile })), mk, M(x, y, z, o.ry, o.rx, o.rz)); };
  // a box open at its front: top, bottom, sides and back, t thick (the body round an oven's or a microwave's cavity)
  function shell(kit, mk, W, H, y0, zb, zf, t, e){ const d=zf-zb, zc=(zb+zf)/2; bx(kit, W, t, d, e, mk, 0, y0+H-t, zc); bx(kit, W, t, d, e, mk, 0, y0, zc);
    [-1, 1].forEach(sx=>bx(kit, t, H-2*t, d, e, mk, sx*(W/2-t/2), y0+t, zc)); bx(kit, W-2*t, H-2*t, t, e, mk, 0, y0+t, zb+t/2); }
  const qd=(kit, w, h, mk, m, uvT)=>kit.add(shape(`q|${w}|${h}`, ()=>new THREE.PlaneGeometry(w, h)), mk, m, uvT ? { uvT } : null);
  const doorSlab=(w, h, t, e, hx, hy, hw, hh, hr)=>shape(`ds|${[w, h, t, e, hx, hy, hw, hh, hr].join('|')}`, ()=>{ const s=rrect(new THREE.Shape(), -w/2, 0, w, h, Math.max(3, e*2)); s.holes.push(rrect(new THREE.Path(), hx, hy, hw, hh, hr));
    // a narrow chamfer, its faces kept flat (a rounder bevel bent the big glass face's normals into streaks)
    const g=new THREE.ExtrudeGeometry(s, { depth:Math.max(0.1, t-2*e), bevelEnabled:true, bevelThickness:e, bevelSize:e*0.9, bevelSegments:1, curveSegments:6 }); g.translate(0, 0, -(t-2*e)/2); return boxUV(smooth(g, 20), 600); });
  const KNOB=[[0, 0], [24, 0], [24.5, 2, true], [23.5, 5], [22, 21], [20.5, 24.5, true], [17, 26], [0, 26.5]], KNOB_RING=[[21, 0], [28, 0], [28.5, 1.2, true], [28, 3.4], [21, 3.4]];
  function knob(kit, mk, x, y, z){ const m=M(x, y, z, 0, Math.PI/2); kit.add(P('knob', KNOB, { n:32 }), mk, m); kit.add(P('knob-ring', KNOB_RING, { n:32 }), 'chrome', m);
    bx(kit, 3, 13, 1.2, 0.4, 'plastic-dark', x, y+5, z+26.4); }
  function barHandle(kit, mk, a, b, out, r, z0){ const dir=new THREE.Vector3(b[0]-a[0], b[1]-a[1], 0).normalize(), pts=[[a[0], a[1], z0], [a[0], a[1], z0+out], [b[0], b[1], z0+out], [b[0], b[1], z0]];
    kit.add(tube(roundPath(pts, Math.min(18, out*0.45), 4), r, { n:16, caps:true }), mk, null); [a, b].forEach(p=>kit.add(P('rose-a', [[0, 0], [r*1.5, 0], [r*1.5, 3, true], [r*1.2, 5], [0, 5]], { n:16 }), mk, M(p[0], p[1], z0, 0, Math.PI/2))); return dir; }

  /* ---------------- a chimney: straight (a T-shaped box), inclined (a glass face leaning back), pyramid (a hood sloping in
     to its stack) or curved glass (a bent glass canopy over a slim base) ---------------- */
  // two baffle filters under a hood W wide and D deep, their lamps in front
  function baffles(kit, W, D){ [-1, 1].forEach(sx=>{ const fw=W/2-70, fd=D-130, fx=sx*(W/4-5); qd(kit, fw, fd, 'baffle', M(fx, -1.3, -14, 0, Math.PI/2), [0, 0, 2.2, 1]);
      [[0, fd/2+4, fw+16, 8], [0, -fd/2-4, fw+16, 8]].forEach(([dx, dz, w, d])=>bx(kit, w, 3, d, 1, 'inox', fx+dx, -2.6, -14-dz)); [-1, 1].forEach(s=>bx(kit, 8, 3, fd, 1, 'inox', fx+s*(fw/2+4), -2.6, -14));
      bx(kit, 22, 3, 9, 1, 'inox', fx, -5, -14+fd/2+10);
      kit.add(P('hood-lamp', [[0, -1.6], [26, -1.6], [27, 0, true], [0, 0]], { n:24 }), 'led', M(sx*(W/2-95), 0, D/2-48)); });
    bx(kit, W-30, 4, D-90, 1, 'plastic-dark', 0, -0.2, -10); }
  // a pyramid hood's sloping sides: from the band's top (w0 wide, d0 deep) to the stack's foot (w1, d1), its back on the wall
  function hipped(w0, d0, w1, d1, h){ const P3=(x, y, z)=>new THREE.Vector3(x, y, z), b=[P3(-w0/2, 0, d0), P3(w0/2, 0, d0), P3(w0/2, 0, 0), P3(-w0/2, 0, 0)], t=[P3(-w1/2, h, d1), P3(w1/2, h, d1), P3(w1/2, h, 0), P3(-w1/2, h, 0)];
    const faces=[[b[0], b[1], t[1], t[0], P3(0, 0, 1)], [b[1], b[2], t[2], t[1], P3(1, 0, 0)], [b[3], b[0], t[0], t[3], P3(-1, 0, 0)]], pos=[];
    faces.forEach(([a, b2, c, d, out])=>[[a, b2, c], [a, c, d]].forEach(tri=>{ const n=new THREE.Vector3().subVectors(tri[1], tri[0]).cross(new THREE.Vector3().subVectors(tri[2], tri[0]));
      (n.dot(out)<0 ? [tri[0], tri[2], tri[1]] : tri).forEach(v=>pos.push(v.x, v.y, v.z)); }));
    const g=new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.computeVertexNormals(); return boxUV(g, 500); }
  function chimney(kit, o){ const W=o.w||900, Ht=o.h||1500, black=o.fin==='black', body=black ? 'hood-black' : 'inox', stack=body+':v'; let top, zw;
    // (PD: "chimneys have gotten sleeker and sleeker over time") a slim body and stack, flat against the wall at the back
    if(o.style==='inclined'){ const Dt=o.d||360, Db=Math.round(Dt*0.47), Hh=400, phi=Math.atan2(Dt-Db, Hh), L=Math.hypot(Dt-Db, Hh); zw=-Dt/2;
      const s=new THREE.Shape(); s.moveTo(0, 0); s.lineTo(Db, 0); s.lineTo(Dt, Hh); s.lineTo(0, Hh); s.lineTo(0, 0);
      kit.add(shape(`hood-side|${W}|${Db}|${Dt}|${Hh}`, ()=>slab(s, W, 3, { seg:2, tile:400 })), body, M(0, 0, zw, -Math.PI/2));
      // the face: black glass edge to edge on the black one; on the chrome, glass between chrome bands, a chrome trim over it
      const gw=W-16;
      kit.within(M(0, 0, zw+Db, 0, phi), ()=>{ bx(kit, gw, L-46, 5, 2, 'black-glass', 0, 34, 3);
        bx(kit, W-30, 18, 2, 0.6, 'rubber', 0, 8, 1.2);                             // the slot it draws the air in by
        qd(kit, 236, 34, 'ui:hood', M(gw/2-150, L-58, 5.85));
        if(!black) bx(kit, W-6, 10, 4, 1.5, 'chrome', 0, L-12, 2.5); });
      qd(kit, W-40, Db-40, 'plastic-dark', M(0, -0.2, zw+Db/2, 0, Math.PI/2));   // underneath
      [-1, 1].forEach(sx=>kit.add(P('hood-lamp', [[0, -1.6], [26, -1.6], [27, 0, true], [0, 0]], { n:24 }), 'led', M(sx*W*0.22, -0.4, zw+Db*0.55))); top=Hh; }
    else if(o.style==='pyramid'){ const D=o.d||500, hb=64, Hp=Math.round(Math.min(500, Math.max(400, W*0.5))), sw=W>750 ? 250 : 220, sd=250; zw=-D/2;
      // the band the filters sit in, its controls on the front; the hood sloping in from it to the stack
      bx(kit, W, hb, D, 5, body, 0, 0, 0, { seg:3, tile:500 });
      kit.add(shape(`hood-hip|${W}|${D}|${sw}|${sd}|${Hp}`, ()=>hipped(W-6, D-5, sw, sd, Hp)), body+':hip', M(0, hb-1, zw));
      if(black){ bx(kit, W-4, hb-18, 3, 1.2, 'black-glass', 0, 9, D/2+1); qd(kit, 236, 30, 'ui:hood', M(W/2-190, hb/2, D/2+2.7)); }
      else { bx(kit, 280, 38, 3, 1.2, 'black-glass', W/2-190, 13, D/2+1.1); qd(kit, 236, 28, 'ui:hood', M(W/2-190, hb/2, D/2+2.7)); }
      baffles(kit, W, D); top=hb+Hp-2; }
    else if(o.style==='curved'){ const D=o.d||480, hb=42, Hc=Math.round(Math.min(330, Math.max(260, W*0.34))), sd=190, gw=W-24; zw=-D/2;
      // a slim base with the filters, a sheet of glass bent up from its front edge and back to the stack
      bx(kit, W, hb, D, 5, body, 0, 0, 0, { seg:3, tile:500 }); qd(kit, 236, 26, 'ui:hood', M(W/2-190, hb/2, D/2+0.6));
      const g=new THREE.Shape(), u0=D-10, u1=sd+4, t=6; g.moveTo(u0, 0); g.quadraticCurveTo(u0, Hc, u1, Hc); g.lineTo(u1, Hc-t); g.quadraticCurveTo(u0-t, Hc-t, u0-t, 0); g.lineTo(u0, 0);
      kit.add(shape(`hood-curve|${gw}|${D}|${Hc}`, ()=>slab(g, gw, 1, { curve:28, tile:600 })), black ? 'black-glass' : 'smoke', M(0, hb, zw, -Math.PI/2));
      if(!black) [-1, 1].forEach(s=>bx(kit, 8, 14, 60, 2, 'chrome', s*(gw/2-30), hb, zw+u0-40));   // the glass's two clamps
      baffles(kit, W, D); top=hb; }
    else { const D=o.d||480, h=50; zw=-D/2; bx(kit, W, h, D, 6, body, 0, 0, 0, { seg:3, tile:500 });
      if(black){ bx(kit, W-4, 44, 4, 1.5, 'black-glass', 0, 13, D/2+1.4); qd(kit, 236, 32, 'ui:hood', M(W/2-190, 35, D/2+3.5)); }
      else { bx(kit, 280, 40, 3, 1.2, 'black-glass', W/2-190, 15, D/2+1.1); qd(kit, 236, 30, 'ui:hood', M(W/2-190, 35, D/2+2.7)); }
      // two baffle filters underneath, the lamps in front of them
      [-1, 1].forEach(sx=>{ const fw=W/2-70, fd=D-130, fx=sx*(W/4-5); qd(kit, fw, fd, 'baffle', M(fx, -1.3, -14, 0, Math.PI/2), [0, 0, 2.2, 1]);
        // its frame round it, its pull tab at the front
        [[0, fd/2+4, fw+16, 8], [0, -fd/2-4, fw+16, 8]].forEach(([dx, dz, w, d])=>bx(kit, w, 3, d, 1, 'inox', fx+dx, -2.6, -14-dz)); [-1, 1].forEach(s=>bx(kit, 8, 3, fd, 1, 'inox', fx+s*(fw/2+4), -2.6, -14));
        bx(kit, 22, 3, 9, 1, 'inox', fx, -5, -14+fd/2+10);
        kit.add(P('hood-lamp', [[0, -1.6], [26, -1.6], [27, 0, true], [0, 0]], { n:24 }), 'led', M(sx*(W/2-95), 0, D/2-48)); });
      bx(kit, W-30, 4, D-90, 1, 'plastic-dark', 0, -0.2, -10); top=h; }
    // the stack whole to o.h, in two lengths, the upper 4 mm inside the lower as it slides; vents at its top
    const sw=W>750 ? 240 : 210, sd=190, sh=Ht-top;
    if(sh>60){ const lo=Math.min(620, sh/2); bx(kit, sw, lo, sd, 3, stack, 0, top, zw+sd/2, { tile:500 }); bx(kit, sw-6, sh-lo, sd-3, 3, stack, 0, top+lo, zw+(sd-3)/2, { tile:500 });
      for(let i=0;i<5;i++){ const y=Ht-80-i*16; if(y<top+lo+40) break; bx(kit, 150, 5, 1.4, 0.5, 'plastic-dark', 0, y, zw+sd-6+0.4); } }
    kit.meta={ hang:'wall', mount:'wall' }; }

  /* ---------------- a built-in oven: the glass door you see in through, the cavity lit ---------------- */
  function oven(kit, o){ const W=o.w||595, H=o.h||595, D=o.d||560, steel=o.fin==='steel', T=22, ph=Math.round(H*0.19), dh=H-ph-5, en=o.lit===false ? 'enamel' : 'enamel:lit';
    shell(kit, 'plastic-dark', W-36, H-20, 10, -(D-T), 0, 6, 1);                    // its body, into the housing
    // the panel: the clock between two knobs
    bx(kit, W, ph, T, 3, steel ? 'inox' : 'black-glass', 0, H-ph, T/2, { tile:600 });
    if(steel) bx(kit, 310, 58, 2, 1, 'black-glass', 0, H-ph/2-29, T+0.6);
    qd(kit, 296, 56, 'ui:oven', M(0, H-ph/2, T+(steel ? 1.75 : 0.35)));
    [-1, 1].forEach(sx=>knob(kit, steel ? 'inox' : 'dark-chrome', sx*(W/2-78), H-ph/2, T));
    // the door: black glass with its window, two panes of smoked glass in it, the bar handle over it
    const hw=W-150, hh=Math.round(dh*0.5), hy=Math.round(dh*0.2);
    kit.add(doorSlab(W, dh, T, 2.5, -hw/2, hy, hw, hh, 14), 'black-glass', M(0, 0, T/2));
    bx(kit, hw+24, hh+24, 3, 1, 'smoke', 0, hy-12, T-4); bx(kit, hw+24, hh+24, 3, 1, 'smoke:in', 0, hy-12, 3);
    qd(kit, hw, hh, 'sheen', M(0, hy+hh/2, T-2.2)); qd(kit, hw, hh, 'sheen:in', M(0, hy+hh/2, 5));
    // the window's tunnel through the door, dark, so its edge reads as depth and not as a bright frame
    bx(kit, hw, 3, T-5, 1, 'rubber', 0, hy, T/2-1); bx(kit, hw, 3, T-5, 1, 'rubber', 0, hy+hh-3, T/2-1); [-1, 1].forEach(s=>bx(kit, 3, hh, T-5, 1, 'rubber', s*(hw/2-1.5), hy, T/2-1));
    bx(kit, W-40, 5, 3, 1, 'rubber', 0, dh, T-10);                                     // the cooling slot under the panel
    if(steel) bx(kit, W-4, 26, 3, 1, 'inox', 0, dh-34, T+1.5);
    barHandle(kit, steel ? 'inox' : 'chrome', [-W/2+44, dh-48], [W/2-44, dh-48], 34, 8.5, T+(steel ? 3 : 0));
    // the cavity: enamel, the rails each side, two racks, the fan's cover at the back, its lamp, a dish on the rack
    const cw=hw+70, ch=hh+80, cy=hy-40, cd=Math.min(430, D-T-90);
    bx(kit, cw, ch, 4, 1, en, 0, cy, -cd+2); bx(kit, cw, 4, cd, 1, en, 0, cy, -cd/2); bx(kit, cw, 4, cd, 1, en, 0, cy+ch-4, -cd/2);
    [-1, 1].forEach(sx=>{ bx(kit, 4, ch, cd, 1, en, sx*(cw/2-2), cy, -cd/2); for(let i=0;i<4;i++){ const y=cy+ch*(0.18+0.2*i); kit.add(tube([[sx*(cw/2-11), y, -cd+30], [sx*(cw/2-11), y, -16]], 3, { n:8, caps:true }), 'inox', null); } });
    const rw=cw-34; [0, 2].forEach(i=>{ const y=cy+ch*(0.18+0.2*i)+4, z0=-cd+34, z1=-24;
      kit.add(tube(roundPath([[-rw/2, y, z0], [rw/2, y, z0], [rw/2, y, z1], [-rw/2, y, z1], [-rw/2, y, z0+0.1]], 12, 3), 3.2, { n:8 }), 'chrome', null);
      for(let k=1;k<14;k++){ const x=-rw/2+k*rw/14; kit.add(tube([[x, y, z0], [x, y, z1]], 2, { n:6 }), 'chrome', null); } });
    // the grill element under its roof, in a zig-zag
    { const ey=cy+ch-20, ex=cw/2-50, pts=[]; for(let i=0;i<=5;i++){ const z=-cd+40+i*(cd-80)/5; pts.push([i%2 ? ex : -ex, ey, z]); if(i<5) pts.push([i%2 ? ex : -ex, ey, z+(cd-80)/10]); }
      kit.add(tube(roundPath(pts, 18, 4), 4, { n:8, caps:true }), 'element', null); }
    const fy=cy+ch/2; kit.add(P('oven-fan', [[0, 0], [104, 0], [107, 2, true], [107, 6], [100, 8], [0, 9]], { n:40 }), en, M(0, fy, -cd+4, 0, Math.PI/2));
    for(let i=0;i<24;i++){ const a=i/24*TAU; bx(kit, 4, 28, 1.6, 0.6, 'plastic-dark', Math.cos(a)*60, fy+Math.sin(a)*60, -cd+13.2, { rz:a-Math.PI/2 }); }
    kit.add(P('oven-lamp', [[0, 0], [17, 0], [17, 3, true], [12, 5], [0, 5.5]], { n:20 }), 'lamp', M(cw/2-6, cy+ch-46, -cd+60, -Math.PI/2, Math.PI/2));
    kit.add(P('oven-dish', [[0, 0], [92, 0], [95, 2, true], [104, 38], [108, 41], [106, 43], [100, 40, true], [92, 6], [0, 5]], { n:40 }), 'glaze:b65a36', M(0, cy+ch*0.18+7, -cd/2-10));
    kit.add(P('oven-bake', [[94, 30], [96, 36], [80, 44], [40, 48], [0, 49]], { n:40 }), 'crust', M(0, cy+ch*0.18+7, -cd/2-10));
    kit.meta={ hang:'built-in', mount:'built-in', face:0 }; }

  /* ---------------- a microwave: built in (its door and a key strip) or on the counter ---------------- */
  function microwave(kit, o){ const white=o.fin==='white', steel=o.fin==='steel', face=white ? 'white-glass' : steel ? 'inox' : 'black-glass', cav=o.lit===false ? 'cavity' : 'cavity:lit';
    const counter=!!o.counter, W=o.w||(counter ? 485 : 595), H=o.h||(counter ? 290 : 388), D=o.d||(counter ? 380 : 400), T=counter ? 16 : 20, pw=counter ? 112 : 120, base=counter ? 10 : 0, fh=H-base-(counter ? 14 : 0);
    let zf;
    if(counter){ zf=D/2-T; shell(kit, white ? 'gloss-white' : steel ? 'inox' : 'black-paint', W, H-base, base, -D/2, zf, 12, 4);
      [[-1, -1], [1, -1], [-1, 1], [1, 1]].forEach(([sx, sz])=>kit.add(P('mw-foot', [[0, 0], [13, 0], [14, 2, true], [14, base+1], [0, base+1]], { n:16 }), 'rubber', M(sx*(W/2-40), 0, sz*(D/2-60)))); }
    else { shell(kit, 'plastic-dark', W-36, H-20, 10, -(D-T), 0, 6, 1); zf=0; }
    const y0=counter ? base+7 : 0, dw=W-pw-3, dx=-W/2+dw/2;
    // the key strip
    bx(kit, pw-3, fh, T, 2.5, face, W/2-pw/2+1.5, y0, zf+T/2, { tile:500 });
    if(steel) bx(kit, pw-18, Math.min(fh-30, (pw-22)*3+14), 1.5, 0.5, 'black-glass', W/2-pw/2+1.5, y0+fh/2-Math.min(fh-30, (pw-22)*3+14)/2, zf+T+0.4);
    qd(kit, pw-22, Math.min(fh-40, (pw-22)*3), 'ui:mw-'+(white ? 'white' : 'black')+(counter ? '-open' : ''), M(W/2-pw/2+1.5, y0+fh/2, zf+T+(steel ? 1.55 : 0.35)));
    // the door: its window, the screen behind the glass, the handle
    const ml=44, mr=counter ? 70 : 100, hw=dw-ml-mr, hh=fh-50-58, hx=-dw/2+ml, hy=58;
    kit.add(doorSlab(dw, fh, T, 2.5, hx, hy, hw, hh, 10), face, M(dx, y0, zf+T/2));
    bx(kit, hw+20, hh+20, 2.5, 1, 'smoke:in', dx+hx+hw/2, y0+hy-10, zf+T-3.5);
    qd(kit, hw+16, hh+16, 'screen', M(dx+hx+hw/2, y0+hy+hh/2, zf+5));
    qd(kit, hw, hh, 'sheen', M(dx+hx+hw/2, y0+hy+hh/2, zf+T-1.8));
    bx(kit, hw, 3, T-6, 1, 'rubber', dx+hx+hw/2, y0+hy, zf+T/2); bx(kit, hw, 3, T-6, 1, 'rubber', dx+hx+hw/2, y0+hy+hh-3, zf+T/2); [0, 1].forEach(s=>bx(kit, 3, hh, T-6, 1, 'rubber', dx+hx+1.5+s*(hw-3), y0+hy, zf+T/2));
    // a counter one breathes out of its side, by its keys
    if(counter) for(let r=0;r<2;r++) for(let i=0;i<10;i++) bx(kit, 3, 6, 40, 1, 'rubber', W/2+0.3, base+50+i*14, -D/2+70+r*52);
    if(!counter) barHandle(kit, 'inox', [dx+dw/2-46, y0+64], [dx+dw/2-46, y0+fh-64], 30, 7.5, zf+T);
    // inside: its walls, the glass turntable on its ring, the lamp
    const cx0=dx+hx-10, cx1=dx+hx+hw+30, cw=cx1-cx0, cxc=(cx0+cx1)/2, cy0=y0+hy-24, ch=hh+50, cd=Math.min(D-T-60, 300), zc=zf-2-cd/2;
    bx(kit, cw, ch, 3, 1, cav, cxc, cy0, zf-2-cd+1.5); bx(kit, cw, 3, cd, 1, cav, cxc, cy0, zc); bx(kit, cw, 3, cd, 1, cav, cxc, cy0+ch-3, zc);
    [cx0+1.5, cx1-1.5].forEach(x=>bx(kit, 3, ch, cd, 1, cav, x, cy0, zc));
    const tr=Math.min(cw, cd)/2-12; kit.add(P('mw-ring:'+tr, [[tr*0.55, 3], [tr*0.6, 3], [tr*0.6, 9], [tr*0.55, 9]], { n:28 }), 'plastic-dark', M(cxc, cy0, zc));
    kit.add(P('mw-plate:'+tr, [[0, 9], [tr-8, 9], [tr-2, 12], [tr, 17, true], [tr-1.5, 18], [tr-5, 14], [0, 12]], { n:40 }), 'pane', M(cxc, cy0, zc));
    kit.add(P('mw-lamp', [[0, 0], [11, 0], [11, 2, true], [0, 3.5]], { n:16 }), 'lamp', M(cx1-3, cy0+ch-30, zc-cd*0.25, -Math.PI/2, Math.PI/2));
    kit.meta={ hang:counter ? null : 'built-in', mount:counter ? 'counter' : 'built-in', face:counter ? null : 0 }; }

  /* ---------------- a fridge: two doors (freezer over) or four (French doors over two) ---------------- */
  function fridge(kit, o){ const four=o.doors===4, W=o.w||(four ? 910 : 700), H=o.h||(four ? 1780 : 1750), D=o.d||700, fin=o.fin==='grey' ? 'grey' : 'black';
    const dm='fridge:'+fin, hm=fin==='grey' ? 'alu' : 'dark-chrome', T=62, G=11, B=D-T-G, zd=G+T/2, g=2.5;
    bx(kit, W-6, H-14, B, 6, 'fridge-side:'+fin, 0, 12, -B/2, { tile:600 });
    bx(kit, W-14, H-84, G, 1, 'rubber', 0, 70, G/2);                                    // the gaskets, dark between the doors
    bx(kit, W-30, 62, 20, 2, 'rubber', 0, 6, -24);                                     // the toe grille, set back under the doors
    for(let i=0;i<3;i++) bx(kit, W-50, 8, 4, 1.5, 'plastic-dark', 0, 16+i*16, -12);
    const door=(x0, x1, y0, y1)=>bx(kit, x1-x0, y1-y0, T, 9, dm, (x0+x1)/2, y0, zd, { seg:3, tile:600 });
    // (PD, 12 Dec 2026: "What refrigerator has a handle like this?") a French-door fridge's slim flat bar on two short feet;
    // a two-door's grip channel down its door's edge (below), as the fridges sold in India have them
    const bar=(x, ya, yb)=>{ const z0=G+T; [ya+30, yb-30].forEach(y=>bx(kit, 16, 26, 22, 3, hm, x, y-13, z0+11)); bx(kit, 14, yb-ya, 10, 4, hm, x, ya, z0+27, { seg:2 }); };
    const panel=(x, y)=>{ bx(kit, 84, 54, 1.2, 0.5, 'black-glass', x, y-27, G+T+0.8); qd(kit, 78, 50, 'ui:fridge', M(x, y, G+T+1.45)); };
    if(four){ const ys=Math.round(70+(H-70)*0.4);
      [[-W/2+3, -g], [g, W/2-3]].forEach(([a, b])=>{ door(a, b, 70, ys-g); door(a, b, ys+g, H-6); });
      [-1, 1].forEach(sx=>{ bar(sx*40, ys+120, H-160); bar(sx*40, ys-300, ys-60); });
      panel(-W/4-20, ys+(H-ys)*0.6); }
    else { const ys=Math.round(H*0.7), cw=28, x0=-W/2+3+cw; door(x0, W/2-3, 70, ys-g); door(x0, W/2-3, ys+g, H-6);
      // the grip: a dark channel the depth of the door, a slim lip at its front edge to pull by
      bx(kit, cw-2, H-6-70, T-14, 2, 'plastic-dark', -W/2+3+cw/2, 70, zd-7); [[70, ys-g], [ys+g, H-6]].forEach(([a, b])=>bx(kit, 10, b-a, T-2, 2.5, 'alu', -W/2+8, a, zd-1));
      panel(x0+130, ys-150); }
    [-1, 1].forEach(sx=>bx(kit, 70, 10, 46, 3, 'plastic-dark', sx*(W/2-45), H-6, zd-8));   // the hinge caps
    kit.meta={ mount:'floor' }; }

  /* ---------------- an OTG (oven toaster grill) on the counter: a wrapped box, a glass door with its handle along the top,
     three knobs down its right side, its racks and the elements inside ---------------- */
  function otg(kit, o){ const black=o.fin==='black', W=o.w||525, H=o.h||335, D=o.d||380, base=12, pw=Math.round(W*0.22), T=14, zf=D/2-T, wrap=black ? 'black-paint' : 'inox', en=o.lit===false ? 'cavity' : 'cavity:lit';
    shell(kit, wrap, W, H-base, base, -D/2, zf, 10, 4);
    [[-1, -1], [1, -1], [-1, 1], [1, 1]].forEach(([sx, sz])=>kit.add(P('mw-foot', [[0, 0], [13, 0], [14, 2, true], [14, base+1], [0, base+1]], { n:16 }), 'rubber', M(sx*(W/2-36), 0, sz*(D/2-50))));
    // its control side: a panel, three knobs (heat, function, timer), its lamp
    bx(kit, pw, H-base-8, T, 2, black ? 'black-glass' : 'inox', W/2-pw/2-4, base+4, zf+T/2, { tile:500 });
    [0.25, 0.5, 0.75].forEach(f=>knob(kit, black ? 'dark-chrome' : 'inox', W/2-pw/2-4, base+4+(H-base-8)*(1-f), zf+T));
    qd(kit, 8, 8, 'led', M(W/2-pw/2-4, base+18, zf+T+0.4));
    // the door: glass in a frame, the handle along its top
    const dw=W-pw-12, dh=H-base-14, dx=-W/2+6+dw/2, hw=dw-48, hh=dh-72, hx=-dw/2+24, hy=26;
    kit.add(doorSlab(dw, dh, T, 2, hx, hy, hw, hh, 6), black ? 'black-glass' : 'inox', M(dx, base+7, zf+T/2));
    bx(kit, hw+14, hh+14, 2.5, 1, 'smoke:in', dx+hx+hw/2, base+7+hy-7, zf+T-3); qd(kit, hw, hh, 'sheen', M(dx+hx+hw/2, base+7+hy+hh/2, zf+T-1.5));
    barHandle(kit, black ? 'chrome' : 'inox', [dx-dw/2+40, base+7+dh-22], [dx+dw/2-40, base+7+dh-22], 26, 6.5, zf+T);
    // inside: its walls, two racks, the heating rods top and bottom, a tray
    const cw=hw+16, ch=hh+10, cy=base+7+hy-6, cd=D-T-50, cx=dx+hx+hw/2;
    bx(kit, cw, ch, 3, 1, en, cx, cy, zf-cd); bx(kit, cw, 3, cd, 1, en, cx, cy, zf-cd/2); bx(kit, cw, 3, cd, 1, en, cx, cy+ch-3, zf-cd/2); [-1, 1].forEach(s=>bx(kit, 3, ch, cd, 1, en, cx+s*(cw/2-1.5), cy, zf-cd/2));
    [0.12, ch-0.12*ch].forEach((y, i)=>{ for(let k=0;k<2;k++){ const z=zf-cd*(0.3+0.4*k); kit.add(tube([[cx-cw/2+6, cy+(i ? y-10 : 14), z], [cx+cw/2-6, cy+(i ? y-10 : 14), z]], 3.5, { n:8, caps:true }), 'element', null); } });
    const rw=cw-24, ry=cy+ch*0.42; kit.add(tube(roundPath([[cx-rw/2, ry, zf-cd+16], [cx+rw/2, ry, zf-cd+16], [cx+rw/2, ry, zf-20], [cx-rw/2, ry, zf-20], [cx-rw/2, ry, zf-cd+16.1]], 8, 3), 2.5, { n:8 }), 'chrome', null);
    for(let k=1;k<10;k++){ const x=cx-rw/2+k*rw/10; kit.add(tube([[x, ry, zf-cd+16], [x, ry, zf-20]], 1.8, { n:6 }), 'chrome', null); }
    bx(kit, rw-10, 8, cd-50, 1, 'dark-chrome', cx, cy+14, zf-cd/2);
    kit.meta={ mount:'counter' }; }

  /* ---------------- a tambour unit: a cabinet on the counter with a rolling aluminium shutter ----------------
     PD, 12 Dec 2026: "This tambour unit is also something that we need in the kitchens. It's used quite frequently,
     especially in the black colour, in the HomeLane and DesignCafe kitchens." Nucleus's Wall Tambour Unit (WTMB-v1,
     WTMB-v1-DC, DW-WTMB-v1: many homes last year): 450, 600 or 900 wide, 1200 to 1300 high, 330 to 560 deep. Tyrox's
     (tyrox.in, the maker HomeLane's page names): slats of aluminium-PVC in aluminium tracks, anodised black or silver,
     rolled by hand. The slat pitch (25 mm), the tracks and the head are drawn by eye from Tyrox's photo. opts: w, h, d,
     fin ('black' or 'silver'), open (0 shut to 1 rolled away), shade (the cabinet's outside, a hex), shelf */
  // the shutter's face: slats p apart, each a shallow crown with a groove between, len high and w wide, its face to +z
  const slats=(w, len, p)=>shape(`tb-slats|${w}|${Math.round(len)}|${p}`, ()=>{ const pos=[], nor=[], uv=[], idx=[];
    const prof=[[0, -2.2], [0.8, -0.6], [2, 0.4], [p*0.3, 1.5], [p*0.5, 1.8], [p*0.7, 1.5], [p-2, 0.4], [p-0.8, -0.6], [p, -2.2]];
    for(let y0=0; y0<len-0.5; y0+=p){ const pts=prof.map(([y, z])=>[Math.min(y0+y, len), z]).filter((q, i, a)=>i===0 || q[0]>a[i-1][0]+0.01), n=pts.length, base=pos.length/3;
      pts.forEach(([y, z], i)=>{ const a=pts[Math.max(0, i-1)], b=pts[Math.min(n-1, i+1)], dy=b[0]-a[0], dz=b[1]-a[1], l=Math.hypot(dy, dz)||1;
        [-w/2, w/2].forEach((x, s)=>{ pos.push(x, y, z); nor.push(0, -dz/l, dy/l); uv.push(s, y/300); }); });
      for(let i=0;i<n-1;i++){ const a=base+2*i; idx.push(a, a+1, a+3, a, a+3, a+2); } }
    const g=new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); return g; });
  function tambour(kit, o){ const W=o.w||600, H=o.h||1250, D=o.d||330, T=16, fin=o.fin==='silver' ? 'silver' : 'black', al='tb-alu:'+fin, sl='tb-slat:'+fin;
    const sh='tb-board:'+String(o.shade||'b9ab97').replace('#', '').toLowerCase(), inn='tb-in', open=clamp(o.open==null ? 0 : +o.open, 0, 1);
    const iw=W-2*T, ph=64, yp=H-T-ph, span=yp-T;                      // the opening, and the pelmet over it where the shutter rolls in
    // the cabinet: its sides in its shade outside and laminate inside, a top, a bottom, a 6 mm back
    [-1, 1].forEach(sx=>{ bx(kit, T, H, D, 1, sh, sx*(W/2-T/2), 0, D/2); qd(kit, D-8, H-2*T, inn, M(sx*(W/2-T-0.3), H/2, D/2+4, -sx*Math.PI/2)); });
    bx(kit, iw, T, D, 1, sh, 0, H-T, D/2); bx(kit, iw, T, D, 1, inn, 0, 0, D/2); bx(kit, iw, H-2*T, 6, 0.5, inn, 0, T, 8);
    // the tracks: a U of aluminium up each side, its front flange showing, the shutter's ends running in it
    const tl=yp-T, zf=D-2;
    [-1, 1].forEach(sx=>{ const x=sx*(iw/2); bx(kit, 3, tl, 22, 0.8, al, x-sx*1.5, T, zf-11); bx(kit, 13, tl, 3, 0.8, al, x-sx*6.5, T, zf-1.5); bx(kit, 10, tl, 3, 0.8, al, x-sx*5, T, zf-20.5); });
    // the head: the pelmet across the top of the opening, its brush underneath, the shutter rolled up behind it on its drum
    bx(kit, iw, ph, 3, 1, al, 0, yp, zf-1.5, { tile:600 }); bx(kit, iw, 3, 24, 0.8, al, 0, yp, zf-12); bx(kit, iw-6, 4, 6, 1, 'rubber', 0, yp-3, zf-12);
    const rc=Math.round(16+open*16), sw=iw-26;                        // the coil thickens as more of the shutter rolls on, under the top
    kit.add(shape(`tb-coil|${rc}|${sw}`, ()=>{ const g=new THREE.CylinderGeometry(rc, rc, sw, 40, 1); g.rotateZ(Math.PI/2); return g; }), sl, M(0, H-T-4-rc, zf-26-rc));
    // the shutter: slats from its handle rail up to the pelmet; open, the rail rises and the slats go up behind the pelmet
    const rh=38, yb=T+2+open*(span-rh-6), sx0=iw-10, zs=zf-12;
    if(yp-(yb+rh)>2) kit.add(slats(sx0, yp-(yb+rh)+3, 25), sl, M(0, yb+rh, zs));
    // the handle rail: a deeper aluminium profile with a lip to pull it by and a dark groove along it
    bx(kit, sx0, rh, 12, 1.5, al, 0, yb, zs-4, { tile:600 }); bx(kit, sx0-30, 5, 16, 1.5, al, 0, yb, zs+2); bx(kit, sx0-60, 5, 1.2, 0.4, 'plastic-dark', 0, yb+24, zs+2.4);
    // inside: a shelf, a twin socket on the back for the appliances it keeps, a light under the head
    if(o.shelf!==false){ const ys=T+Math.round(span*0.46/10)*10; bx(kit, iw-2, T, D-40, 1, inn, 0, ys, (D-40)/2+10); bx(kit, iw-2, 1.2, 1, 0.3, inn, 0, ys+T-1.2, D-30.5); }
    const sxp=iw/2-110, syp=T+170; bx(kit, 150, 86, 8, 2, 'gloss-white', sxp, syp, 15);
    [-38, 38].forEach(dx=>{ bx(kit, 46, 46, 1.2, 1, 'gloss-white', sxp+dx-6, syp+20, 19.4); [[-8, 8], [8, 8], [0, -9]].forEach(([hx, hy])=>kit.add(shape('tb-hole', ()=>new THREE.CircleGeometry(2.6, 10)), 'plastic-dark', M(sxp+dx-6+hx, syp+43+hy, 20.2))); bx(kit, 12, 22, 4, 1.5, 'gloss-white', sxp+dx+24, syp+32, 20); });
    bx(kit, sw, 5, 10, 1, al, 0, yp-9, zf-50); qd(kit, sw-10, 6, 'led', M(0, yp-9.2, zf-50, 0, Math.PI/2));
    kit.meta={ mount:'counter' }; }
  kind('tambour', 'Tambour unit', 'Kitchen units', 14000, [
    { id:'black', name:'Black, shut', opts:{ fin:'black', open:0 } }, { id:'silver', name:'Silver, shut', opts:{ fin:'silver', open:0 } },
    { id:'black-open', name:'Black, rolled up', opts:{ fin:'black', open:0.78 } }, { id:'silver-open', name:'Silver, rolled up', opts:{ fin:'silver', open:0.78 } },
  ], (kit, o)=>tambour(kit, o));

  kind('chimney', 'Chimney', 'Appliances', 9000, [
    { id:'straight-black', name:'Straight, black', opts:{ style:'straight', fin:'black' } }, { id:'straight-chrome', name:'Straight, chrome', opts:{ style:'straight', fin:'chrome' } },
    { id:'inclined-black', name:'Inclined glass, black', opts:{ style:'inclined', fin:'black' } }, { id:'inclined-chrome', name:'Inclined glass, chrome', opts:{ style:'inclined', fin:'chrome' } },
    { id:'pyramid-black', name:'Pyramid, black', opts:{ style:'pyramid', fin:'black' } }, { id:'pyramid-chrome', name:'Pyramid, chrome', opts:{ style:'pyramid', fin:'chrome' } },
    { id:'curved-black', name:'Curved glass, black', opts:{ style:'curved', fin:'black' } }, { id:'curved-chrome', name:'Curved glass, chrome', opts:{ style:'curved', fin:'chrome' } },
  ], (kit, o)=>chimney(kit, o));
  kind('oven', 'Built-in oven', 'Appliances', 20000, [
    { id:'black', name:'Black glass', opts:{ fin:'black' } }, { id:'steel', name:'Steel and black glass', opts:{ fin:'steel' } },
  ], (kit, o)=>oven(kit, o));
  kind('microwave', 'Microwave', 'Appliances', 12000, [
    { id:'black', name:'Built in, black', opts:{ fin:'black' } }, { id:'white', name:'Built in, white', opts:{ fin:'white' } },
    { id:'counter-black', name:'On the counter, black', opts:{ fin:'black', counter:true } }, { id:'counter-white', name:'On the counter, white', opts:{ fin:'white', counter:true } },
    { id:'steel', name:'Built in, steel', opts:{ fin:'steel' } }, { id:'counter-steel', name:'On the counter, steel', opts:{ fin:'steel', counter:true } },
  ], (kit, o)=>microwave(kit, o));
  kind('otg', 'Oven toaster grill', 'Appliances', 9000, [
    { id:'steel', name:'Steel', opts:{ fin:'steel' } }, { id:'black', name:'Black', opts:{ fin:'black' } },
  ], (kit, o)=>otg(kit, o));
  kind('fridge', 'Refrigerator', 'Appliances', 9000, [
    { id:'two-door-black', name:'Two door, black steel', opts:{ doors:2, fin:'black' } }, { id:'two-door-grey', name:'Two door, graphite grey', opts:{ doors:2, fin:'grey' } },
    { id:'four-door-black', name:'Four door, black steel', opts:{ doors:4, fin:'black' } }, { id:'four-door-grey', name:'Four door, graphite grey', opts:{ doors:4, fin:'grey' } },
  ], (kit, o)=>fridge(kit, o));

  /* ================= make, list, measure ================= */
  const BUILT=new Map();
  const stable=o=>JSON.stringify(Object.keys(o).sort().reduce((a, k)=>{ a[k]=o[k]; return a; }, {}));
  const _B=new THREE.Box3(), _v=new THREE.Vector3();
  function build(K, o){ const key=K.id+'|'+stable(o); if(BUILT.has(key)) return BUILT.get(key);
    const kit=new Kit(); kit.meta=null; K.build(kit, o, rng(o.seed)); const by=new Map(); kit.parts.forEach(p=>{ if(!by.has(p.mk)) by.set(p.mk, []); by.get(p.mk).push(p); });
    const G=[...by.entries()].map(([mk, ps])=>{ const g=merge(ps); g.name='prop:'+K.id+':'+o.variant+':'+mk; return [mk, g]; });
    // its box, and where it touches what it stands on (the contact shadow's size)
    const B=new THREE.Box3(); G.forEach(([, g])=>{ g.computeBoundingBox(); g.computeBoundingSphere(); B.union(g.boundingBox); });
    const F=new THREE.Box3(); G.forEach(([mk, g])=>{ const Pp=g.attributes.position; for(let i=0;i<Pp.count;i++){ if(Pp.getY(i)<B.min.y+6){ _v.fromBufferAttribute(Pp, i); F.expandByPoint(_v); } } });
    const out={ G, B, F, meta:kit.meta }; BUILT.set(key, out); return out; }
  let plane=null;
  function make(id, opts){ const K=KIND[id]; if(!K) throw new Error('SCProps3D: no prop called '+id); opts=opts||{};
    const V=K.variants.find(v=>v.id===opts.variant) || K.variants[0], o=Object.assign({}, V.opts, opts, { variant:V.id }); if(o.seed==null) o.seed=hash(id+':'+V.id); delete o.contact;
    const { G, B, F, meta }=build(K, o), hang=meta && meta.hang, outer=new THREE.Group(), inner=new THREE.Group(), c=B.getCenter(new THREE.Vector3());
    inner.scale.setScalar(1/FT); inner.position.set(-c.x/FT, -B.min.y/FT, -c.z/FT); outer.add(inner);
    G.forEach(([mk, g])=>{ const m=new THREE.Mesh(g, matFor(mk)); m.castShadow=!NOCAST.has(mk); m.receiveShadow=true; m.userData.prop=id; m.name=g.name; inner.add(m); });
    // a soft shadow where it stands and a fainter one round it: the live view's sun shadow is a home's, too coarse for a jar
    if(opts.contact!==false && !hang){ if(!plane){ plane=new THREE.PlaneGeometry(1, 1); plane.rotateX(-Math.PI/2); }
      const f=F.isEmpty() ? B : F, fw=f.max.x-f.min.x, fd=f.max.z-f.min.z, fc=f.getCenter(new THREE.Vector3());
      [['near', 1.18, 14], ['far', 1.6, 40]].forEach(([k, s, add])=>{ const q=new THREE.Mesh(plane, matFor('contact:'+k)); q.scale.set(fw*s+add, 1, fd*s+add); q.position.set(fc.x, B.min.y+0.35, fc.z); q.castShadow=q.receiveShadow=false; q.renderOrder=1; q.userData.contactShadow=true; inner.add(q); }); }
    // a built-in: its shade on the housing's face round the fascia (outside its box, so it moves nothing)
    if(opts.contact!==false && meta && meta.mount==='built-in' && meta.face!=null){ const w=B.max.x-B.min.x+2*AO.side, h=B.max.y-B.min.y+AO.top+AO.bottom;
      const q=new THREE.Mesh(new THREE.PlaneGeometry(w, h), matFor('ao-frame')); q.position.set((B.min.x+B.max.x)/2, (B.min.y+B.max.y)/2+(AO.top-AO.bottom)/2, meta.face+0.4); q.castShadow=q.receiveShadow=false; q.renderOrder=1; q.userData.contactShadow=true; inner.add(q); }
    outer.name='prop:'+id+':'+V.id; outer.userData.prop={ kind:id, variant:V.id, mm:{ w:Math.round(B.max.x-B.min.x), h:Math.round(B.max.y-B.min.y), d:Math.round(B.max.z-B.min.z) } };
    if(hang) outer.userData.prop.hang=hang; if(meta && meta.mount) outer.userData.prop.mount=meta.mount; if(meta && meta.face!=null) outer.userData.prop.face=Math.round((meta.face-c.z)*10)/10;   // where a built-in's fascia meets the housing's front, mm from its centre
    return outer; }
  function stats(g){ let tris=0, meshes=0; const ms=new Set(); g.traverse(o=>{ if(!o.isMesh || o.userData.contactShadow) return; meshes++; ms.add(o.material); const gg=o.geometry; tris+=(gg.index ? gg.index.count : gg.attributes.position.count)/3; });
    _B.makeEmpty(); g.updateMatrixWorld(true); g.traverse(o=>{ if(o.isMesh && !o.userData.contactShadow){ if(!o.geometry.boundingBox) o.geometry.computeBoundingBox(); _B.union(o.geometry.boundingBox.clone().applyMatrix4(o.matrixWorld)); } });
    const s=_B.getSize(new THREE.Vector3()).multiplyScalar(FT); return { tris:Math.round(tris), meshes, materials:ms.size, w:Math.round(s.x), h:Math.round(s.y), d:Math.round(s.z) }; }
  // a catalogue appliance (HL_CATALOGUE.appliances: a store item with its name, price and size) drawn with these models
  // (PD, 12 Dec 2026: "the most high-resolution, most detailed one is what should go in as default ... if I select the
  // chimney, I need to be able to know that this is the version I've selected"): its kind by its role, its look by its
  // name (black where it says black, else steel; an inclined or glass hood inclined; a quad, French or side-by-side door
  // fridge four door), at its own width and height. A chimney keeps these slim depths (PD: "chimneys have gotten
  // sleeker"). Null for what these don't draw (an island hood, a sink, a hob, a TV): its store model stays
  function forAppliance(a){ a=a||{}; const role=String(a.role||''), n=String(a.name||''), black=/\bblack\b|\bBK\b|\bBLK\b|\bEBK\b|\bBL\)|-B\)|-MBL\b|\bBL\b/i.test(n), white=/\bwhite\b/i.test(n);
    const mm=v=>+v>0 ? Math.round(+v) : undefined, w=mm(a.w_mm), h=mm(a.h_mm), d=mm(a.d_mm);
    let kind=null, variant=null, opts={};
    if(/^chimney/.test(role) && role!=='chimneyIsland' && !/\bisland\b|\bhob\b|burner/i.test(n)){ const inc=/inclin|\bincl\b|vertical|slant|angled|tilt|curv|glass|filterless|auto ?clean/i.test(n) || role==='chimneyFilterless';
      const cm=n.match(/\b(60|75|90)\s*cm\b|\b(60|75|90)\b(?=\D*(?:wall|hood|chimney|ducted|ductless|bldc|m3))/i), wn=cm ? 10*+(cm[1]||cm[2]) : w;   // its width as its name says (the store's stated width is often its box's)
      kind='chimney'; variant=(inc ? 'inclined-' : 'straight-')+(black ? 'black' : 'chrome'); opts={ w:wn>=860 ? 900 : wn>=700 ? 750 : 600 }; }
    else if(/^otg/.test(role) || /oven toaster|\bOTG\b/i.test(n)){ kind='otg'; variant=black ? 'black' : 'steel'; opts={ w, h, d }; }
    else if(/^oven/.test(role) && !/free ?standing|place setting|\d+ place/i.test(n)){ kind='oven'; variant=black ? 'black' : 'steel'; opts={ w:Math.min(w||595, 600), h:h && h>=440 && h<=620 ? h : 595 }; }
    else if(/^microwave/.test(role)){ const counter=role==='microwaveConvection' || /countertop|free ?standing/i.test(n); kind='microwave';
      variant=(counter ? 'counter-' : '')+(black ? 'black' : white ? 'white' : 'steel'); opts=counter ? { w, h, d } : { w:Math.min(w||595, 600), h:h && h>=360 && h<=460 ? h : 388 }; }
    else if(/^fridge/.test(role) && !/^fridge1D$/.test(role)){ const four=/^fridge(4D|SxS)/.test(role) || /quad|french|side.?by.?side|four door|4 door|almirah/i.test(n);
      kind='fridge'; variant=(four ? 'four-door-' : 'two-door-')+(black ? 'black' : 'grey'); opts={ w, h, d }; }
    if(!kind) return null;
    const K=KIND[kind], V=K && K.variants.find(v=>v.id===variant); if(!V) return null;
    Object.keys(opts).forEach(k=>{ if(opts[k]==null) delete opts[k]; });
    return { kind, variant, opts, label:K.name+', '+V.name.charAt(0).toLowerCase()+V.name.slice(1) }; }
  // the store's appliances placed as pieces (SKU_META 'Appliances': ovens, microwaves, OTGs, fridges) take these models once
  // the store's pieces are read (js/editor.js loadSKUs), in place of the store's simpler ones; their names, prices and photos
  // stay the store's. A built-in is drawn without its shade frame (the piece is placed by its box)
  function storeAppliances(){ if(typeof SKUS==='undefined' || typeof SKU_META==='undefined') return 0; let n=0;
    Object.keys(SKU_META).forEach(id=>{ const def=SKU_META[id], S=SKUS[id]; if(!S || !def || !def.hl || def.c!=='Appliances') return;
      let own=null; try{ own=forAppliance(def.hl); }catch(e){ own=null; } if(!own || own.kind==='chimney') return;
      const builtIn=own.kind==='oven' || (own.kind==='microwave' && !/^counter/.test(own.variant));
      const g=make(own.kind, Object.assign({ variant:own.variant }, own.opts, builtIn ? { contact:false } : {})), mm=g.userData.prop.mm;
      Object.assign(S, { proto:g, unit:1, unitX:1, unitY:1, unitZ:1, lazy:null, w:+(mm.w/FT).toFixed(2), d:+(mm.d/FT).toFixed(2), h:+(mm.h/FT).toFixed(2), drawnAs:own.label }); def.drawnAs=own.label; n++; });
    if(n && typeof refresh3DIfActive==='function') setTimeout(refresh3DIfActive, 50);
    return n; }
  if(window.SKUS_READY && SKUS_READY.then) SKUS_READY.then(()=>{ try{ storeAppliances(); }catch(e){ console.warn('[props3d] store appliances', e); } });
  window.SCProps3D={
    make, stats, forAppliance, storeAppliances,
    kinds:()=>KINDS.map(K=>({ id:K.id, name:K.name, group:K.group, budget:K.budget, variants:K.variants.map(v=>({ id:v.id, name:v.name })) })),
    glass:mode=>{ if(mode===undefined) return S.glass; S.glass=mode==='clear' ? 'clear' : 'transmission'; return S.glass; },
    // what is held, for the preview and the check: every material, texture and shape made so far
    held:()=>({ materials:MATS.size, textures:[...TEX.values()].filter(Boolean).length, shapes:SHAPES.size, built:BUILT.size }),
    fills:()=>Object.keys(FILL).filter(k=>!/^seed/.test(k)), spices:()=>Object.keys(SPICE), labels:()=>LABELS.slice(),
    _:{ revolve, rrevolve, rbox, tube, slab, matFor, FT },
  };
})();
