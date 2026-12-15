/* ===================== js/style3d.js: the home dressed in its look =====================
   PD, 10 Dec 2026, on his Pinterest boards of Indian homes: "for each style, try building living, dining, bedroom, at least
   kitchen ... along with the props and with all the realism and the roundedness"; then "even if you don't render, build the
   canvas view with the props and details and everything ... that's a good starting point for us". Five looks from his seven
   boards: Japandi Indian, Indian Classic, Indian Modern, Indian Minimal and Indian Simple (the kitchens from his Kitchen
   modern and Kitchen simple boards). A look dresses what the design has, once it is laid, on every scene built (after
   js/real3d.js, before js/light3d.js takes the light):
   - the living room: three to five cushions on the sofa, plain ones at the back and patterned ones in front, a throw over
     its arm, a rug before it in the look's weave (a Persian, a kilim, a dhurrie, jute or flat wool), the centre table never
     bare, art over the sofa (a Pichwai, a Tanjore, ink, an abstract, a gallery wall, family photos), a floor lamp at the
     sofa's end, plants in the corners, the look's brass, clay or stoneware on the TV unit, and in the Simple look a wall
     clock and a tube light
   - the dining table: the look's light over it (a paper lantern, a brass lantern, a linen drum, a brass dome), a bowl of
     fruit or an urli, a runner on a classic table
   - each bedroom: the comforter and throw in the look's colours (a block print on the Classic and Simple quilts), cushions
     before the pillows, a rug under the foot of the bed, art over the headboard, a lamp and a book on each bedside table
   - the kitchen: a runner before the longest counter, and what an Indian kitchen keeps out: steel or stoneware jars, a
     masala dabba, chopping boards, brass and copper vessels, herbs, a pressure cooker on the hob
   Everything is rounded and soft: cushions stuffed and seamed, a throw that folds over the arm, turned brass and clay, the
   rugs' and prints' patterns drawn at their true size. Each thing sits on what it stands on, found by a ray (the model's own
   seat, table top, quilt or counter, never a guessed height), and none stands where a piece, a door or another prop is.
   Styling only, as js/real3d.js's comforters and plants: no node, no price, no change to the plan, the units or the
   quotation. The design's own things out (js/hl_reveal.js placeProps: a kettle, books, a vase, a lamp, art; never priced)
   give way to the look's in the rooms it dresses, and come back with No styling. The look is the home's own (its living
   theme's nearest), or one picked from the 3D view's Style menu (remembered by the browser). Off in v4 for visitors' bake
   (server/bake-page.js sets window.SC4X_BAKE), the engine run headless and the deployed build (window.SC_DEPLOY): a trial,
   so not before PD's colleagues until he says. The five looks are not SpaceCraft themes (js/living_themes.js, which v4 for
   visitors reads too): making them themes is PD's call.
   Since PD's second word the same day ("None of the designs are looking like any style ... Let's see the elegance"), a look
   makes the living room its own before it dresses it (ROOM, roomLook below): its floor, plaster walls, ceiling, curtains,
   skirting, the units' shade, its sofa, chair and centre table as catalogue pieces, every piece in its colours, its pendant
   for the fans, lamps lit and a warm light; and Photo of the living room puts the walk's camera in a front corner at eye
   height. A preview: the plan, the design and its quote keep their own. Then the TV wall (tvWall, below), and the kitchen
   (PD: "Let's do kitchens now ... be mindful of what you see ... from the images in the pinterest"; KIT, kitchenLook
   below): its units in two tones, its counter and backsplash, its pulls, its light and open shelves, and Photo of the
   kitchen from just inside its door. Bedrooms later (PD).
   SCStyle3D.list() [{ id, name }]   .current() the look drawn   .set(id) 'auto', 'off' or a look's id   .photo() .photoTv()
   .photoKitchen() .endPhoto() */
(function(){
  if(typeof THREE==='undefined') return;
  const MM=1/304.8, KEY='sc.style';
  // the styling picked is the home's own (PD, 13 Dec 2026: a look picked for one home showed its red rug in every other): kept
  // per home in this browser; a home with none picked takes its own look ('auto')
  const S={ pick:'auto', homes:{} }; try{ S.homes=JSON.parse(localStorage.getItem(KEY+'.homes')||'{}')||{}; }catch(e){}
  const homeKey=()=>(window.SC_PROJECT && (SC_PROJECT.key || SC_PROJECT.tempId)) || '';
  const pickNow=()=>(S.pick=S.homes[homeKey()] || 'auto');
  const c=(hex, cloth, print)=>({ hex, cloth:cloth||'linen', print:print||null });

  /* ---------------- the five looks (PD's boards, 10 Dec 2026) ---------------- */
  const LOOKS={
    'japandi-in':{ name:'Japandi Indian', note:'Oak, linen, jute, paper lights, calm ink art',
      living:{ cushions:[c('#e4dccd'), c('#a9b49c'), c('#efe7d9', 'linen', { kind:'stripe', on:'#3a3633' }), c('#c47a5a')], throw:'#cbbda4', rug:{ kind:'jute', cols:['#c2a77f', '#8a6e4b'] },
        table:['stoneware', 'books', 'bowl'], art:'ink', lamp:'paper', plants:2, tv:['stoneware'], wood:'#c49a6c' },
      dining:{ light:'paper', centre:'bowl' },
      bed:{ duvet:'#e6ddcd', throw:'#a99272', cushions:[c('#a9b49c'), c('#c47a5a')], rug:{ kind:'jute', cols:['#cdb592', '#8a6e4b'] }, art:'ink', lamp:'paper', plants:1 },
      kitchen:{ runner:{ kind:'jute', cols:['#c2a77f', '#8a6e4b'] }, props:['boards', 'stoneware-jars', 'herbs', 'fruit'] } },
    'classic-in':{ name:'Indian Classic', note:'Carved teak, brass, a Persian rug, Pichwai and Tanjore',
      living:{ cushions:[c('#c9a04a', 'velvet'), c('#1d4a36', 'velvet'), c('#efe3c8', 'linen', { kind:'block', on:'#9a2b22' }), c('#7a2321', 'velvet')], throw:null, rug:{ kind:'persian', cols:['#7a2321', '#1f2d4a', '#e0cfa8'] },
        table:['urli'], art:'pichwai', lamp:'samai', plants:2, tv:['brass-pots', 'diyas'], wood:'#4a2c1f' },
      dining:{ light:'brass-lantern', centre:'urli', runner:['#7a2321', '#c9a04a', '#e0cfa8'] },
      bed:{ duvet:'#efe3c8', print:{ kind:'block', on:'#9a2b22' }, throw:'#1d4a36', cushions:[c('#c9a04a', 'velvet'), c('#7a2321', 'velvet'), c('#1d4a36', 'velvet')], rug:{ kind:'persian', cols:['#7a2321', '#1f2d4a', '#e0cfa8'] }, art:'tanjore', lamp:'brass', plants:1 },
      kitchen:{ runner:{ kind:'persian', cols:['#7a2321', '#1f2d4a', '#e0cfa8'] }, props:['brass-vessels', 'copper', 'spice-box', 'fruit', 'herbs'] } },
    'modern-in':{ name:'Indian Modern', note:'One bold wall, jewel cushions, cane, a gallery of Indian art',
      living:{ cushions:[c('#b5542f', 'velvet'), c('#2f5d50', 'velvet'), c('#ece4d6', 'linen', { kind:'ikat', on:'#2f3d55' }), c('#c9a04a', 'velvet'), c('#ece4d6', 'linen', { kind:'stripe', on:'#b5542f' })], throw:'#c9a04a', rug:{ kind:'kilim', cols:['#e6dccb', '#b5542f', '#6b4f3a'] },
        table:['books', 'brass-bowl', 'plant'], art:'gallery', lamp:'arc', plants:3, tv:['brass-pots'], wood:'#5f4233' },
      dining:{ light:'dome', centre:'bowl' },
      bed:{ duvet:'#ece4d6', throw:'#b5542f', cushions:[c('#2f5d50', 'velvet'), c('#ece4d6', 'linen', { kind:'ikat', on:'#b5542f' }), c('#c9a04a', 'velvet')], rug:{ kind:'kilim', cols:['#e6dccb', '#b5542f', '#6b4f3a'] }, art:'madhubani', lamp:'dome', plants:1 },
      kitchen:{ runner:{ kind:'kilim', cols:['#e6dccb', '#b5542f', '#6b4f3a'] }, props:['brass-vessels', 'stoneware-jars', 'boards', 'herbs', 'fruit'] } },
    'minimal-in':{ name:'Indian Minimal', note:'Few things, chosen: light wood, one muted colour, one artwork',
      living:{ cushions:[c('#a9b49c'), c('#d8cdb9')], throw:'#d6ccb8', rug:{ kind:'plain', cols:['#d3c6af', '#b7a688'] },
        table:['books', 'bowl'], art:'abstract', lamp:null, plants:1, tv:['stoneware'], wood:'#d4b07f' },
      dining:{ light:'drum', centre:'bowl' },
      bed:{ duvet:'#e8e0d2', throw:'#a9b49c', cushions:[c('#a9b49c')], rug:{ kind:'plain', cols:['#d3c6af', '#b7a688'] }, art:'abstract', lamp:'ceramic', plants:1 },
      kitchen:{ runner:{ kind:'plain', cols:['#b8a78a', '#8c7c62'] }, props:['boards', 'herbs'] } },
    'simple-in':{ name:'Indian Simple', note:'As most flats are: a floral rug, family photos, a clock, steel in the kitchen',
      living:{ cushions:[c('#b0403f', 'velvet'), c('#efe1d2', 'linen', { kind:'floral', on:'#b0403f' }), c('#3f6a4a'), c('#efe1d2', 'linen', { kind:'floral', on:'#2f3d6a' })], throw:'#8e4a3a', rug:{ kind:'floral', cols:['#9a2b26', '#2f3d6a', '#e3cf9e'] },
        table:['fruit', 'remote'], art:'family', lamp:null, plants:1, tv:['photo', 'diyas', 'plant'], wood:'#6b4228', clock:true, batten:true },
      dining:{ light:'none', centre:'bowl' },
      bed:{ duvet:'#efe1d2', print:{ kind:'floral', on:'#b0403f' }, throw:'#8e4a3a', cushions:[c('#b0403f', 'velvet'), c('#3f6a4a')], rug:{ kind:'floral', cols:['#9a2b26', '#2f3d6a', '#e3cf9e'] }, art:'family', lamp:null, plants:0, clock:true },
      kitchen:{ runner:{ kind:'dhurrie', cols:['#9a2b26', '#d9a43a', '#2f3d6a'] }, props:['steel-jars', 'spice-box', 'cooker', 'fruit', 'brass-vessels'] } },
  };
  // the home's own look: its living theme's nearest (js/living_themes.js), else the Simple look most flats are in
  const FROM_THEME={ japandi:'japandi-in', 'sage-cane':'modern-in', heritage:'classic-in', luxe:'modern-in', terracotta:'modern-in', retro:'modern-in', coastal:'minimal-in', industrial:'minimal-in' };
  function themeId(){ try{ return (currentCustomer && currentCustomer.signals && currentCustomer.signals.theme) || null; }catch(e){ return null; } }
  function lookId(){ pickNow(); if(S.pick==='off') return null; if(LOOKS[S.pick]) return S.pick; return FROM_THEME[themeId()] || 'simple-in'; }

  /* ---------------- what a look makes of a living room (PD, 10 Dec 2026) ----------------
     PD on the first try: "None of the designs are looking like any style that we were discussing ... Let's see the elegance
     most of the designs have". Props alone left every home as it was (the same blue sofa, the marble floor, flat paint), so
     a look now chooses the living room itself, as his boards do: the floor (PD: the marble may go for this trial), the walls'
     paint as a soft plaster, the ceiling, the curtains, the skirting, the TV unit's finish (a catalogue shade), the sofa,
     the lounge chair and the centre table (catalogue pieces, found by name), every piece's fabric and wood in the look's
     colours, and its light: a pendant over the seating where the fan was, and the lamps lit. Living rooms first, then
     bedrooms and kitchens (PD). A preview: the 2D plan, the design and its quote keep their own pieces, finishes and paint.
     The Simple look is the home as most flats are, so it keeps the design's pieces, floor and fans. */
  const ROOM={
    'japandi-in':{ walls:'#dccfb9', ceiling:'#f1ebe1', floor:{ kind:'oak', hex:'#c49b6d' }, skirting:'#a8805a', curtain:'#e6ddcc', sheer:'#f3eee6',
      fabric:['#c2b293', '#9c8f74'], wood:'#a77a50', units:'ks:ws_w_tinge_of_earth:shutter', pendant:'paper',
       tv:{ run:'hang', code:'FES-3DRPO', unit:'cfs-mpw-mt-i-d15', back:{ kind:'fluted', fin:'cfs-mpw-mt-i-d15' }, beads:{ form:'flank', kind:'beads', bead:25, fin:'cfs-mpw-mt-i-d15', cove:'topsides', strings:{ bead:60, n:3, wood:'#c9a173' } }, cols:{ more:'shelves', less:'closed' } },   // Artisan Oak
      sofa:/^Valora 3 seater wooden frame Sofa - Magic Mesa/i, chair:/^Brenton rocker/i, coffee:/^Tirawa Kintsugi/i },
    'classic-in':{ walls:'#eadbc0', ceiling:'#f3eadb', floor:{ kind:'marble', hex:'#d4c09e' }, skirting:'#5a3523', curtain:'#6b2522', sheer:'#efe5d2',
      fabric:['#6e2224', '#c9a04a'], wood:'#5a3523', units:'ks:ks_moody_modish:base', pendant:'brass-lantern',
       tv:{ run:'stand', code:'FEB-2DR2SOSPO-S', unit:'cfs-plhgp-w-1121', beads:{ form:'arch', kind:'curved', bead:25, fin:'cfs-plhgp-w-1121', frame:'brass', cove:'all', strings:{ bead:45, n:2, brass:true } }, back:{ kind:'panel', fin:'cfs-ls-su-s-1712sd', metal:'#c09a5b', grid:true }, cols:{ more:'display', less:'display', bridge:true, inner:'cfs-ls-su-s-1712sd' } },   // Tectona Teak, Mazo Beige in brass, teak glass displays either side, a teak canopy
      sofa:/^Royal Chester 3 seater sofa/i, chair:/^Royal Chester 1 seater sofa/i, coffee:/^Belmont Brown Veneer Coffee/i },
    'modern-in':{ walls:'#e6dccd', feature:'#b5654a', ceiling:'#f2ece3', floor:{ kind:'tile', hex:'#d8cfc1' }, skirting:'#cbbfae', curtain:'#cbbca4', sheer:'#efe9df',
      fabric:['#d6c8b1', '#2f5d50'], wood:'#5f4233', units:'ks:ws_w_cream_wood_grain:second', pendant:'dome',
       tv:{ run:'hang', code:'FES-6DROSPO', unit:'cfs-mpq-mt-i-lfg', beads:{ form:'capsule', kind:'beads', bead:20, fin:'cfs-mpq-mt-i-lfg', cove:'all', strings:{ bead:70, n:2, wood:'#7a5236' } }, back:{ kind:'panel', fin:'cfs-mps-mt-i-d59', metal:'#a8865a' }, cols:{ more:'glass', less:'shelves', bridge:true } },   // Urban Walnut, River Stone, a bronze glass display, lit shelves, a lit canopy
      sofa:/^Elara 3 Seater Sofa - JB Oak/i, chair:/^Venus Accent Chair/i, coffee:/^Round coffee table, marble top, fluted/i },
    'minimal-in':{ walls:'#ddd5c7', ceiling:'#f2efe9', floor:{ kind:'cement', hex:'#bdb3a4' }, skirting:'#c1b8aa', curtain:'#e2dbcf', sheer:'#f1eee8',
      fabric:['#bfb39f', '#8f9a83'], wood:'#c6a57b', units:'ks:ws_w_grand_millennial_ash:shutter', pendant:'drum',
       tv:{ run:'stand', code:'FEB-5DROSPO-S', unit:'cfs-pu-18-matt-t-150-80-20', beads:{ form:'side', kind:'beads', bead:20, fin:'cfs-mpw-mt-i-d15', cove:'none' }, back:{ kind:'panel', fin:'cfs-mps-tx-i-dh2' }, cols:{ more:'niche' } },   // Pastel Mint drawers, Stone Dust, a lit niche in the stone (PD's photo)
      sofa:/^Sereno 3 seater sofa$/i, chair:/^Accent chair, barrel back on legs/i, coffee:/^Asahi Coffee Table/i },
    'simple-in':{ walls:'#eedfca', ceiling:'#f4efe6', curtain:'#94573b', sheer:'#efe4d4',
       tv:{ run:'hang', code:'FES-3DRPO', unit:'cfs-mpq-mt-i-q48', beads:{ form:'rect', kind:'beads', bead:20, fin:'cfs-mpq-mt-i-q48', cove:'top' }, back:{ kind:'panel', fin:'cfs-pu-18-matt-t-1019' }, tiers:['standard', 'compact'], light:false } },   // Natural Teak, Grey Beige: plain, unlit
  };

  /* ---------------- what is made for a scene, let go of when it goes ---------------- */
  let made=[];
  const own=x=>{ made.push(x); return x; };
  const _dispose=window.disposeScene;
  if(typeof _dispose==='function') window.disposeScene=function(){ made.forEach(x=>{ try{ x.dispose(); }catch(e){} }); made=[]; return _dispose.apply(this, arguments); };
  const lin=hex=>new THREE.Color(hex).convertSRGBToLinear();
  const MATS=new Map();
  function mat(key, o, physical){ if(MATS.has(key)) return MATS.get(key);
    const opt=Object.assign({}, o); if(typeof opt.color==='string') opt.color=lin(opt.color); if(typeof opt.emissive==='string') opt.emissive=lin(opt.emissive); if(typeof opt.sheenColor==='string') opt.sheenColor=lin(opt.sheenColor);
    // its colours are linear already: js/light3d.js converts a colour it has not been told is (lin), and did so a second
    // time to every colour here, so cushions, rugs and art came out darker and muddier than chosen (10 Dec 2026)
    const m=own(physical ? new THREE.MeshPhysicalMaterial(opt) : new THREE.MeshStandardMaterial(opt)); m.userData.style=true; m.userData.lin=true; MATS.set(key, m); return m; }
  const BRASS=()=>mat('brass', { color:'#c09a5b', metalness:0.85, roughness:0.3 });
  const COPPER=()=>mat('copper', { color:'#b86a40', metalness:0.85, roughness:0.3 });
  const STEEL=()=>mat('steel', { color:'#c4c7ca', metalness:0.9, roughness:0.22 });
  const CLAY=()=>mat('clay', { color:'#a8603d', roughness:0.8 });
  // a lit shade: paper or linen with the bulb behind it, warm and not blown out to white (each at about half what it was)
  const GLOW=(k, hex, i)=>mat('glow:'+k, { color:'#e9dcc6', emissive:hex||'#ffb872', emissiveIntensity:(i||1.2)*0.5, roughness:0.85, side:THREE.DoubleSide });
  const FLAME=()=>mat('flame', { color:'#ffcf7a', emissive:'#ffb347', emissiveIntensity:3 });
  const plainC=(hex, r, extra)=>mat('c:'+hex+':'+r+':'+JSON.stringify(extra||{}), Object.assign({ color:hex, roughness:r }, extra||{}));
  const woodM=hex=>mat('wood:'+hex, { color:'#ffffff', map:woodTex(hex), roughness:0.55 });

  /* ---------------- textures, drawn once a session ---------------- */
  const TEX={};
  function tex(key, w, h, draw, rep){
    if(TEX[key]) return TEX[key];
    const cv=document.createElement('canvas'); cv.width=w; cv.height=h; draw(cv.getContext('2d'), w, h);
    const t=new THREE.CanvasTexture(cv); if('colorSpace' in t) t.colorSpace=THREE.SRGBColorSpace; else t.encoding=THREE.sRGBEncoding;
    if(rep){ t.wrapS=t.wrapT=THREE.RepeatWrapping; }
    const r=typeof v3_renderer!=='undefined' && v3_renderer; if(r && r.capabilities) t.anisotropy=Math.min(8, r.capabilities.getMaxAnisotropy());
    return (TEX[key]=t);
  }
  let seed=11; const rnd=()=>((seed=(seed*16807)%2147483647)/2147483647);
  const shade=(hex, k)=>{ const h=hex.replace('#', ''), v=[0, 2, 4].map(i=>Math.max(0, Math.min(255, Math.round(parseInt(h.slice(i, i+2), 16)*k)))); return '#'+v.map(x=>x.toString(16).padStart(2, '0')).join(''); };
  const mixHex=(a, b, t)=>{ const A=new THREE.Color(a), B=new THREE.Color(b); return '#'+A.lerp(B, t).getHexString(); };
  // wool, cotton or paper: each pixel a little lighter or darker, in soft blotches and fine grain
  function grain(x, W, H, k, blot){
    const im=x.getImageData(0, 0, W, H), d=im.data;
    for(let j=0;j<H;j++) for(let i=0;i<W;i++){ const p=(j*W+i)*4, f=1+(Math.random()-0.5)*k+(blot ? Math.sin(i*0.021+Math.sin(j*0.013)*2)*Math.sin(j*0.017)*blot : 0);
      d[p]=Math.min(255, d[p]*f); d[p+1]=Math.min(255, d[p+1]*f); d[p+2]=Math.min(255, d[p+2]*f); }
    x.putImageData(im, 0, 0);
  }
  function woodTex(hex){ return tex('wood:'+hex, 256, 256, (x, W, H)=>{ x.fillStyle=hex; x.fillRect(0, 0, W, H);
    for(let i=0;i<70;i++){ const y=rnd()*H, a=0.04+rnd()*0.08; x.strokeStyle=rnd()<0.5 ? `rgba(0,0,0,${a})` : `rgba(255,255,255,${a*0.7})`; x.lineWidth=0.6+rnd()*1.6;
      x.beginPath(); for(let px=0;px<=W;px+=16) x.lineTo(px, y+Math.sin(px*0.02+i)*3); x.stroke(); } grain(x, W, H, 0.05); }, true); }
  // a woven cloth: fine warp and weft, to multiply a colour by
  function weaveTex(){ return tex('weave', 128, 128, (x, W, H)=>{ x.fillStyle='#f2f2f2'; x.fillRect(0, 0, W, H);
    for(let i=0;i<W;i+=2){ x.fillStyle=`rgba(0,0,0,${0.04+((i/2)%2)*0.05})`; x.fillRect(i, 0, 1, H); x.fillRect(0, i, W, 1); } grain(x, W, H, 0.12); }, true); }
  // a chunky knit: rows of V stitches
  function knitTex(){ return tex('knit', 128, 128, (x, W, H)=>{ x.fillStyle='#e9e9e9'; x.fillRect(0, 0, W, H);
    const s=16; for(let r=0;r<H/s;r++) for(let k=0;k<W/s;k++){ const X=k*s, Y=r*s; x.fillStyle='rgba(255,255,255,0.55)';
      x.beginPath(); x.ellipse(X+s*0.3, Y+s*0.5, s*0.2, s*0.45, 0.5, 0, 7); x.fill(); x.beginPath(); x.ellipse(X+s*0.7, Y+s*0.5, s*0.2, s*0.45, -0.5, 0, 7); x.fill();
      x.strokeStyle='rgba(0,0,0,0.22)'; x.lineWidth=1.2; x.beginPath(); x.moveTo(X+s*0.5, Y); x.lineTo(X+s*0.5, Y+s); x.stroke(); }
    grain(x, W, H, 0.1); }, true); }
  // a print on cotton, tiling: block (a buti, a dot in a ring, row on row), stripe, ikat (a feathered diamond), floral
  function printTex(kind, base, on){ return tex(`print:${kind}:${base}:${on}`, 256, 256, (x, W, H)=>{ x.fillStyle=base; x.fillRect(0, 0, W, H); x.fillStyle=on; x.strokeStyle=on;
    if(kind==='stripe'){ for(let i=0;i<W;i+=64){ x.fillRect(i+6, 0, 14, H); x.fillRect(i+28, 0, 4, H); } }
    else if(kind==='block'){ [[64, 64], [192, 192], [192, 64], [64, 192]].forEach(([cx, cy], k)=>{ if(k<2){ for(let p=0;p<8;p++){ const a=p*Math.PI/4; x.beginPath(); x.ellipse(cx+Math.cos(a)*16, cy+Math.sin(a)*16, 9, 5, a, 0, 7); x.fill(); }
      x.beginPath(); x.arc(cx, cy, 7, 0, 7); x.fill(); } else { x.lineWidth=3; x.beginPath(); x.arc(cx, cy, 12, 0, 7); x.stroke(); x.beginPath(); x.arc(cx, cy, 4, 0, 7); x.fill(); } }); }
    else if(kind==='ikat'){ for(let r=0;r<2;r++) for(let k=0;k<2;k++){ const cx=64+k*128, cy=64+r*128; for(let s=0;s<3;s++){ x.globalAlpha=0.85-s*0.2; const R=52-s*16;
      x.beginPath(); for(let a=0;a<=40;a++){ const t=a/40*Math.PI*2, j=(Math.random()-0.5)*6; x.lineTo(cx+Math.cos(t)*R*0.7+j, cy+Math.sin(t)*R+j*0.3); }
      x.lineWidth=7-s*2; x.stroke(); } x.globalAlpha=1; } }
    else { for(let k=0;k<7;k++){ const cx=rnd()*W, cy=rnd()*H, R=12+rnd()*12; x.fillStyle=on;
      for(let p=0;p<5;p++){ const a=p*Math.PI*2/5; x.beginPath(); x.ellipse(cx+Math.cos(a)*R*0.6, cy+Math.sin(a)*R*0.6, R*0.5, R*0.32, a, 0, 7); x.fill(); }
      x.fillStyle='#e3c46a'; x.beginPath(); x.arc(cx, cy, R*0.25, 0, 7); x.fill(); x.fillStyle='#5f7a4a'; x.beginPath(); x.ellipse(cx+R*1.1, cy+R*0.4, R*0.45, R*0.18, 0.6, 0, 7); x.fill(); } }
    grain(x, W, H, 0.1); }, true); }
  // a rug w by d feet in its kind: persian (a field, a medallion, corner pieces, a wide border with its running motif and
  // guard lines), floral (flowers on a field in a border), kilim (stepped diamonds), dhurrie (cotton stripes), jute (a flat
  // weave, a darker edge), plain (flat wool, a fine line in from the edge). The border the same width whatever the size
  function rugTex(kind, cols, w, d){
    const W=1024, H=Math.max(256, Math.min(2048, Math.round(1024*d/w)));
    return tex(`rug:${kind}:${cols.join()}:${w.toFixed(1)}x${d.toFixed(1)}`, W, H, (x)=>{
      const ppf=W/w, c0=cols[0], c1=cols[1]||shade(c0, 0.7), c2=cols[2]||shade(c0, 1.3);
      x.fillStyle=c0; x.fillRect(0, 0, W, H);
      const lozenge=(cx, cy, rx, ry, fill)=>{ x.fillStyle=fill; x.beginPath(); x.moveTo(cx, cy-ry); x.lineTo(cx+rx, cy); x.lineTo(cx, cy+ry); x.lineTo(cx-rx, cy); x.closePath(); x.fill(); };
      const rosette=(cx, cy, R, a, b)=>{ x.fillStyle=a; for(let p=0;p<8;p++){ const t=p*Math.PI/4; x.beginPath(); x.ellipse(cx+Math.cos(t)*R*0.55, cy+Math.sin(t)*R*0.55, R*0.42, R*0.2, t, 0, 7); x.fill(); } x.fillStyle=b; x.beginPath(); x.arc(cx, cy, R*0.28, 0, 7); x.fill(); };
      if(kind==='persian' || kind==='floral'){
        const bw=Math.min(0.75, Math.min(w, d)*0.13)*ppf;
        x.fillStyle=c1; x.fillRect(0, 0, W, H); x.fillStyle=c0; x.fillRect(bw, bw, W-2*bw, H-2*bw);
        x.strokeStyle=c2; x.lineWidth=Math.max(2, 0.05*ppf); x.strokeRect(bw*0.16, bw*0.16, W-bw*0.32, H-bw*0.32); x.strokeRect(bw-0.07*ppf, bw-0.07*ppf, W-2*bw+0.14*ppf, H-2*bw+0.14*ppf);
        const step=0.55*ppf, R=bw*0.27;
        for(let px=bw;px<W-bw;px+=step){ rosette(px, bw*0.55, R, c2, c0); rosette(px, H-bw*0.55, R, c2, c0); }
        for(let py=bw;py<H-bw;py+=step){ rosette(bw*0.55, py, R, c2, c0); rosette(W-bw*0.55, py, R, c2, c0); }
        if(kind==='persian'){
          for(let k=0;k<160;k++){ const px=bw+rnd()*(W-2*bw), py=bw+rnd()*(H-2*bw); x.globalAlpha=0.5; lozenge(px, py, 0.07*ppf, 0.1*ppf, c2); x.globalAlpha=1; }
          x.strokeStyle=shade(c1, 1.25); x.lineWidth=0.035*ppf;
          for(let k=0;k<14;k++){ x.beginPath(); const y0=bw+rnd()*(H-2*bw); for(let px=bw;px<=W-bw;px+=8) x.lineTo(px, y0+Math.sin(px/ppf*2.2+k)*0.35*ppf); x.globalAlpha=0.35; x.stroke(); x.globalAlpha=1; }
          const cx=W/2, cy=H/2, rx=(W-2*bw)*0.3, ry=(H-2*bw)*0.36;
          lozenge(cx, cy, rx, ry, c1); lozenge(cx, cy, rx*0.9, ry*0.9, c2); lozenge(cx, cy, rx*0.8, ry*0.8, c1); rosette(cx, cy, Math.min(rx, ry)*0.5, c2, c0); rosette(cx, cy, Math.min(rx, ry)*0.22, c0, c2);
          [[bw, bw], [W-bw, bw], [bw, H-bw], [W-bw, H-bw]].forEach(([qx, qy])=>{ lozenge(qx, qy, rx*0.45, ry*0.45, c1); lozenge(qx, qy, rx*0.36, ry*0.36, c2); });
          x.fillStyle=c1; x.fillRect(0, 0, W, bw*0.08); x.fillRect(0, H-bw*0.08, W, bw*0.08);
        } else {
          for(let k=0;k<Math.round(w*d*1.6);k++){ const px=bw*1.3+rnd()*(W-2.6*bw), py=bw*1.3+rnd()*(H-2.6*bw), R=(0.2+rnd()*0.18)*ppf;
            x.fillStyle='#6b7d4a'; x.beginPath(); x.ellipse(px+R*1.1, py+R*0.5, R*0.5, R*0.2, 0.5, 0, 7); x.fill(); x.beginPath(); x.ellipse(px-R*1.0, py-R*0.4, R*0.45, R*0.18, -0.6, 0, 7); x.fill();
            rosette(px, py, R, k%3 ? c2 : c1, k%3 ? c1 : c2); }
        }
      } else if(kind==='kilim'){
        const dx=1.25*ppf, dy=1.6*ppf;
        for(let r=-1;r*dy<H+dy;r++) for(let k=-1;k*dx<W+dx;k++){ const cx=k*dx+(r%2 ? dx/2 : 0), cy=r*dy;
          for(let s=0;s<4;s++){ const f=1-s*0.24, col=[c1, c2, c1, c0][s]; x.fillStyle=col; x.beginPath();   // a stepped diamond
            const rx=dx*0.48*f, ry=dy*0.48*f, n=5; for(let i=0;i<=n;i++){ x.lineTo(cx+rx*i/n, cy-ry+ry*i/n); x.lineTo(cx+rx*(i+1)/n, cy-ry+ry*i/n); }
            for(let i=0;i<=n;i++){ x.lineTo(cx+rx-rx*i/n, cy+ry*i/n); x.lineTo(cx+rx-rx*(i+1)/n, cy+ry*i/n); }
            for(let i=0;i<=n;i++){ x.lineTo(cx-rx*i/n, cy+ry-ry*i/n); x.lineTo(cx-rx*(i+1)/n, cy+ry-ry*i/n); }
            for(let i=0;i<=n;i++){ x.lineTo(cx-rx+rx*i/n, cy-ry*i/n); x.lineTo(cx-rx+rx*(i+1)/n, cy-ry*i/n); } x.closePath(); x.fill(); } }
        const e=0.28*ppf; x.fillStyle=c2; x.fillRect(0, 0, W, e); x.fillRect(0, H-e, W, e); x.fillRect(0, 0, e, H); x.fillRect(W-e, 0, e, H);
        x.fillStyle=c1; for(let px=0;px<W;px+=0.2*ppf){ x.beginPath(); x.moveTo(px, e); x.lineTo(px+0.1*ppf, e+0.1*ppf); x.lineTo(px+0.2*ppf, e); x.fill(); x.beginPath(); x.moveTo(px, H-e); x.lineTo(px+0.1*ppf, H-e-0.1*ppf); x.lineTo(px+0.2*ppf, H-e); x.fill(); }
      } else if(kind==='runner'){   // a table runner: woven bands down its long edges, a row of small motifs, its ends banded
        const along=W>=H, L=along ? W : H, S=along ? H : W, band=(p, sz, col)=>{ x.fillStyle=col; if(along) x.fillRect(0, p, W, sz); else x.fillRect(p, 0, sz, H); };
        band(S*0.06, S*0.07, c1); band(S*0.87, S*0.07, c1); band(S*0.15, S*0.02, c2); band(S*0.83, S*0.02, c2);
        for(let q=0.3*ppf;q<L-0.2*ppf;q+=0.42*ppf){ const cx=along ? q : S/2, cy=along ? S/2 : q; lozenge(cx, cy, S*0.14, S*0.14, c1); lozenge(cx, cy, S*0.07, S*0.07, c2); }
        for(const e of [0, L-0.18*ppf]){ x.fillStyle=c1; if(along) x.fillRect(e, 0, 0.18*ppf, H); else x.fillRect(0, e, W, 0.18*ppf); }
      } else if(kind==='dhurrie'){
        const along=W>=H, L=along ? W : H, band=(p, s, col)=>{ x.fillStyle=col; if(along) x.fillRect(p, 0, s, H); else x.fillRect(0, p, W, s); };
        for(let p=0;p<L;p+=1.7*ppf){ band(p+0.05*ppf, 0.32*ppf, c1); band(p+0.45*ppf, 0.06*ppf, c2); band(p+0.95*ppf, 0.1*ppf, c2); band(p+1.12*ppf, 0.05*ppf, c1); }
      } else if(kind==='jute'){
        for(let k=0;k<26000;k++){ const px=rnd()*W, py=rnd()*H, l=4+rnd()*7, a=rnd()<0.5 ? 0.25 : 1.85; x.strokeStyle=rnd()<0.5 ? shade(c0, 0.82) : shade(c0, 1.12); x.lineWidth=1.4;
          x.beginPath(); x.moveTo(px, py); x.lineTo(px+Math.cos(a)*l, py+Math.sin(a)*l); x.stroke(); }
        const e=0.22*ppf; x.strokeStyle=c1; x.lineWidth=e; x.strokeRect(e/2, e/2, W-e, H-e);
      } else {
        const e=0.28*ppf; x.strokeStyle=c1; x.lineWidth=0.05*ppf; x.strokeRect(e, e, W-2*e, H-2*e);
      }
      grain(x, W, H, kind==='jute' ? 0.12 : 0.16, 0.035);
    });
  }
  // art, drawn on its paper or board (fw by fh feet): pichwai (lotus pond on dark green, a great lotus, a red and gold
  // border), tanjore (gold relief on deep red: an arch, a figure in blue, gems), ink (an enso, a red seal), abstract (a
  // terracotta sun over a sage arch), madhubani (a sun in rings of red, ochre and black), botanical, line, photo
  function artTex(kind, fw, fh, k){ const W=512, H=Math.max(128, Math.round(512*fh/fw));
    return tex(`art:${kind}:${k||0}:${W}x${H}`, W, H, (x)=>{
      const cx=W/2, cy=H/2, s=Math.min(W, H);
      if(kind==='pichwai'){ x.fillStyle='#17321f'; x.fillRect(0, 0, W, H);
        for(let r=0;r<H/56+1;r++) for(let q=0;q<W/56+1;q++){ const px=q*56+(r%2 ? 28 : 0)+10, py=r*56+14; x.fillStyle='#4f7a3a'; x.beginPath(); x.ellipse(px+14, py+16, 16, 8, 0.2, 0, 7); x.fill();
          x.fillStyle='#e7a3ae'; for(let p=0;p<6;p++){ const a=-Math.PI/2+(p-2.5)*0.34; x.beginPath(); x.ellipse(px+Math.cos(a)*9, py+Math.sin(a)*9, 9, 4, a, 0, 7); x.fill(); } }
        x.fillStyle='#e8a5b1'; for(let p=0;p<12;p++){ const a=p*Math.PI/6; x.beginPath(); x.ellipse(cx+Math.cos(a)*s*0.16, cy+Math.sin(a)*s*0.16, s*0.13, s*0.05, a, 0, 7); x.fill(); }
        x.fillStyle='#c25a72'; x.beginPath(); x.arc(cx, cy, s*0.1, 0, 7); x.fill(); x.fillStyle='#f4e3bd'; x.beginPath(); x.arc(cx, cy, s*0.05, 0, 7); x.fill();
        x.strokeStyle='#a3302a'; x.lineWidth=s*0.06; x.strokeRect(s*0.03, s*0.03, W-s*0.06, H-s*0.06); x.strokeStyle='#d8b25a'; x.lineWidth=s*0.012; x.strokeRect(s*0.07, s*0.07, W-s*0.14, H-s*0.14); x.strokeRect(s*0.006, s*0.006, W-s*0.012, H-s*0.012);
      } else if(kind==='tanjore'){ x.fillStyle='#6e1a17'; x.fillRect(0, 0, W, H);
        x.fillStyle='#c9a24a'; x.beginPath(); x.moveTo(W*0.18, H*0.88); x.lineTo(W*0.18, H*0.38); x.ellipse(cx, H*0.38, W*0.32, H*0.28, 0, Math.PI, 0); x.lineTo(W*0.82, H*0.88); x.closePath(); x.fill();
        x.fillStyle='#7a1d1a'; x.beginPath(); x.moveTo(W*0.26, H*0.86); x.lineTo(W*0.26, H*0.4); x.ellipse(cx, H*0.4, W*0.24, H*0.2, 0, Math.PI, 0); x.lineTo(W*0.74, H*0.86); x.closePath(); x.fill();
        x.fillStyle='#24418a'; x.beginPath(); x.ellipse(cx, H*0.6, W*0.12, H*0.22, 0, 0, 7); x.fill(); x.fillStyle='#2a5aa8'; x.beginPath(); x.arc(cx, H*0.33, W*0.07, 0, 7); x.fill();
        x.fillStyle='#c9a24a'; x.beginPath(); x.ellipse(cx, H*0.26, W*0.09, H*0.05, 0, Math.PI, 0); x.fill();
        x.fillStyle='#1d6b3f'; for(let p=0;p<15;p++){ const a=Math.PI+p*Math.PI/14; x.beginPath(); x.arc(cx+Math.cos(a)*W*0.28, H*0.38+Math.sin(a)*H*0.24, s*0.014, 0, 7); x.fill(); }
        x.strokeStyle='#c9a24a'; x.lineWidth=s*0.025; x.strokeRect(s*0.04, s*0.04, W-s*0.08, H-s*0.08);
      } else if(kind==='ink'){ x.fillStyle='#ece3d1'; x.fillRect(0, 0, W, H);
        for(let k2=0;k2<260;k2++){ const t=k2/260, a=-0.4+t*Math.PI*1.85, R=s*0.27+Math.sin(t*11)*s*0.006; x.fillStyle=`rgba(40,37,35,${0.85-t*0.55})`;
          x.beginPath(); x.ellipse(cx+Math.cos(a)*R, cy*0.92+Math.sin(a)*R, s*0.035*(1-t*0.6), s*0.02, a, 0, 7); x.fill(); }
        x.fillStyle='#a8322b'; x.fillRect(W*0.68, H*0.76, s*0.06, s*0.06);
      } else if(kind==='abstract'){ x.fillStyle='#e3d8c4'; x.fillRect(0, 0, W, H);
        x.fillStyle='#9aa58c'; x.beginPath(); x.moveTo(W*0.42, H*0.86); x.lineTo(W*0.42, H*0.5); x.arc(W*0.6, H*0.5, W*0.18, Math.PI, 0); x.lineTo(W*0.78, H*0.86); x.closePath(); x.fill();
        x.fillStyle='#b5654a'; x.beginPath(); x.arc(W*0.36, H*0.36, s*0.17, 0, 7); x.fill(); x.fillStyle='#3a3633'; x.fillRect(W*0.12, H*0.86, W*0.76, 2);
      } else if(kind==='madhubani'){ x.fillStyle='#efe1c2'; x.fillRect(0, 0, W, H);
        for(let r=8;r>0;r--){ x.fillStyle=['#b8322a', '#e2a72e', '#1c1a18', '#efe1c2'][r%4]; x.beginPath(); x.arc(cx, cy, s*0.045*r, 0, 7); x.fill(); }
        x.strokeStyle='#1c1a18'; x.lineWidth=3; for(let p=0;p<16;p++){ const a=p*Math.PI/8; x.beginPath(); x.moveTo(cx+Math.cos(a)*s*0.38, cy+Math.sin(a)*s*0.38); x.lineTo(cx+Math.cos(a)*s*0.45, cy+Math.sin(a)*s*0.45); x.stroke(); }
        x.fillStyle='#1c1a18'; for(let px=0;px<W;px+=18){ x.beginPath(); x.moveTo(px, 0); x.lineTo(px+9, 14); x.lineTo(px+18, 0); x.fill(); x.beginPath(); x.moveTo(px, H); x.lineTo(px+9, H-14); x.lineTo(px+18, H); x.fill(); }
      } else if(kind==='botanical'){ x.fillStyle='#ece4d4'; x.fillRect(0, 0, W, H); x.save(); x.translate(cx, cy); x.rotate(-0.5);
        x.fillStyle='#5d7a4c'; x.beginPath(); x.ellipse(0, 0, s*0.36, s*0.15, 0, 0, 7); x.fill(); x.strokeStyle='#3f5634'; x.lineWidth=3; x.beginPath(); x.moveTo(-s*0.42, 0); x.lineTo(s*0.36, 0); x.stroke();
        for(let p=-4;p<=4;p++){ x.beginPath(); x.moveTo(p*s*0.07, 0); x.lineTo(p*s*0.07+s*0.05, -s*0.1); x.moveTo(p*s*0.07, 0); x.lineTo(p*s*0.07+s*0.05, s*0.1); x.stroke(); } x.restore();
      } else if(kind==='line'){ x.fillStyle='#efe8da'; x.fillRect(0, 0, W, H); x.strokeStyle='#2b2826'; x.lineWidth=3;
        x.beginPath(); for(let t=0;t<=1;t+=0.01){ const a=t*Math.PI*3; x.lineTo(cx+Math.sin(a)*s*0.25*(1-t*0.3), H*0.15+t*H*0.7); } x.stroke(); x.beginPath(); x.arc(cx+s*0.12, H*0.3, s*0.08, 0, 7); x.stroke();
      } else {   // photo: a family photograph, soft
        const g=x.createLinearGradient(0, 0, 0, H); g.addColorStop(0, '#9bb3c9'); g.addColorStop(0.55, '#d9d2c4'); g.addColorStop(1, '#5f6b4a'); x.fillStyle=g; x.fillRect(0, 0, W, H);
        const n=1+(k||0)%3; for(let p=0;p<n;p++){ const px=W*(0.5+(p-(n-1)/2)*0.28), col=['#7a3b3b', '#3b4f7a', '#c9a04a'][(p+(k||0))%3];
          x.fillStyle=col; x.beginPath(); x.ellipse(px, H*0.82, W*0.13, H*0.3, 0, 0, 7); x.fill(); x.fillStyle='#b98a6a'; x.beginPath(); x.arc(px, H*0.44, W*0.07, 0, 7); x.fill(); x.fillStyle='#2b2320'; x.beginPath(); x.arc(px, H*0.41, W*0.07, Math.PI, 0); x.fill(); }
      }
      grain(x, W, H, 0.08);
    });
  }
  function clockTex(){ return tex('clock', 256, 256, (x, W)=>{ x.fillStyle='#efe6d4'; x.beginPath(); x.arc(W/2, W/2, W/2, 0, 7); x.fill(); x.fillStyle='#1b1a19';
    x.font='bold 26px Lato, Arial'; x.textAlign='center'; x.textBaseline='middle'; for(let h=1;h<=12;h++){ const a=h*Math.PI/6-Math.PI/2; x.fillText(String(h), W/2+Math.cos(a)*W*0.38, W/2+Math.sin(a)*W*0.38); }
    x.lineCap='round'; x.lineWidth=7; x.beginPath(); x.moveTo(W/2, W/2); x.lineTo(W/2+Math.cos(-1.1)*W*0.2, W/2+Math.sin(-1.1)*W*0.2); x.stroke();
    x.lineWidth=4; x.beginPath(); x.moveTo(W/2, W/2); x.lineTo(W/2+Math.cos(0.9)*W*0.32, W/2+Math.sin(0.9)*W*0.32); x.stroke(); }); }

  /* ---------------- shapes, rounded ---------------- */
  function plain(g){ const b=new THREE.BufferGeometry(); ['position', 'normal', 'uv'].forEach(k=>{ if(g.attributes[k]) b.setAttribute(k, g.attributes[k]); }); if(g.index) b.setIndex(g.index); return own(b); }
  // a box with its edges rounded at r: each face's grid has s rows in each rounding, pushed out onto the round
  function rbox(w, h, d, r, s){ s=s||3; r=Math.max(0.002, Math.min(r, w/2-1e-4, h/2-1e-4, d/2-1e-4)); const K=2*s+1, g=new THREE.BoxGeometry(1, 1, 1, K, K, K), P=g.attributes.position, N=g.attributes.normal;
    const hx=w/2-r, hy=h/2-r, hz=d/2-r, at=(t, hh)=>{ const i=Math.round((t+0.5)*K); return i<=s ? -hh-r+r*i/s : hh+r*(i-s-1)/s; }, cl=(v, hh)=>Math.max(-hh, Math.min(hh, v));
    const v=new THREE.Vector3(), q=new THREE.Vector3(), U=g.attributes.uv;
    for(let i=0;i<P.count;i++){ const nx=N.getX(i), ny=N.getY(i), nz=N.getZ(i);                 // the face it was on, for its texture
      v.set(at(P.getX(i), hx), at(P.getY(i), hy), at(P.getZ(i), hz)); q.set(cl(v.x, hx), cl(v.y, hy), cl(v.z, hz)); v.sub(q); if(v.lengthSq()<1e-12) v.set(nx, ny, nz); v.normalize();
      const px=q.x+v.x*r, py=q.y+v.y*r, pz=q.z+v.z*r; P.setXYZ(i, px, py, pz); N.setXYZ(i, v.x, v.y, v.z);
      // each face's texture across the whole face as it is now (the grid's lines crowd into the rounding)
      if(Math.abs(ny)>0.5) U.setXY(i, (px+w/2)/w, ny>0 ? (d/2-pz)/d : (pz+d/2)/d); else if(Math.abs(nx)>0.5) U.setXY(i, nx>0 ? (d/2-pz)/d : (pz+d/2)/d, (py+h/2)/h); else U.setXY(i, nz>0 ? (px+w/2)/w : (w/2-px)/w, (py+h/2)/h); }
    const out=plain(g); g.dispose(); return out; }
  // a texture repeated k times across a surface (its own copy: the cached one stays as it is)
  function rep(t, kx, ky){ const c2=own(t.clone()); c2.wrapS=c2.wrapT=THREE.RepeatWrapping; c2.repeat.set(kx, ky); c2.needsUpdate=true; return c2; }
  // a turned shape: [radius, height] from the foot up, in feet
  function lathe(pts, n){ return own(new THREE.LatheGeometry(pts.map(p=>new THREE.Vector2(Math.max(0.0005, p[0]), p[1])), n||32)); }
  // a stuffed cushion w by h, t thick at its middle, facing +z: two faces puffed to a seam, the sides drawn in between the
  // corners as a filled cushion's are, and a soft dent across the top
  function pillowGeo(w, h, t){ const N=16, pos=[], uv=[], idx=[];
    [1, -1].forEach(s=>{ const o=pos.length/3;
      for(let j=0;j<=N;j++) for(let i=0;i<=N;i++){ const u=i/N*2-1, v=j/N*2-1, au=Math.abs(u), av=Math.abs(v);
        const f=Math.pow(Math.max(0, (1-Math.pow(au, 2.8))*(1-Math.pow(av, 2.8))), 0.55), dent=0.05*h*(1-u*u)*Math.max(0, v)*Math.max(0, v);
        pos.push(u*w/2*(1-0.075*(1-v*v)), v*h/2*(1-0.075*(1-u*u))-dent, s*(t/2)*f); uv.push(s>0 ? i/N : 1-i/N, j/N); }
      for(let j=0;j<N;j++) for(let i=0;i<N;i++){ const a=o+j*(N+1)+i, b=a+1, cc=a+N+1, d=cc+1; if(s>0) idx.push(a, b, d, a, d, cc); else idx.push(a, d, b, a, cc, d); } });
    const g=new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals(); return own(g); }
  function cushionMat(cu){ const k=`cush:${cu.hex}:${cu.cloth}:${cu.print ? cu.print.kind+cu.print.on : ''}`;
    if(cu.print){ return mat(k, { color:'#ffffff', map:rep(printTex(cu.print.kind, cu.hex, cu.print.on), 1.6, 1.6), roughness:0.9 }); }
    if(cu.cloth==='velvet') return mat(k, { color:cu.hex, roughness:0.75, sheen:1, sheenColor:mixHex(cu.hex, '#ffffff', 0.45), sheenRoughness:0.35 }, true);
    return mat(k, { color:cu.hex, map:rep(weaveTex(), 4, 4), roughness:0.92 }); }
  const mesh=(geo, m, parent, x, y, z)=>{ const o=new THREE.Mesh(geo, m); o.position.set(x||0, y||0, z||0); o.castShadow=true; o.receiveShadow=true; o.userData.styling='look'; if(parent) parent.add(o); return o; };
  const group=(parent, x, y, z, ry)=>{ const g=new THREE.Group(); g.position.set(x||0, y||0, z||0); if(ry) g.rotation.y=ry; g.userData.styling='look'; if(parent) parent.add(g); return g; };

  /* ---------------- props ---------------- */
  function urli(p, x, z, y, r){ const R=r||0.75;
    mesh(lathe([[0, 0], [R*0.5, 0], [R*0.82, 0.11], [R, 0.28], [R*1.05, 0.31], [R*0.98, 0.31], [R*0.93, 0.26], [R*0.76, 0.12], [0.001, 0.04]], 48), BRASS(), p, x, y, z).material.side=THREE.DoubleSide;
    const w=mesh(own(new THREE.CircleGeometry(R*0.9, 40)), plainC('#24302d', 0.05, { metalness:0.1 }), p, x, y+0.22, z); w.rotation.x=-Math.PI/2;
    const cols=['#e8891c', '#e9b52b', '#d9661a', '#c23a2a'];
    for(let k=0;k<9;k++){ const a=k*2.4+0.3, rr=R*(0.2+0.6*((k*37)%10)/10); mesh(own(new THREE.SphereGeometry(0.075, 12, 8)), plainC(cols[k%4], 0.75), p, x+Math.cos(a)*rr, y+0.24, z+Math.sin(a)*rr).scale.y=0.55; }
    for(let k=0;k<3;k++){ const a=k*2.1+1, px=x+Math.cos(a)*R*0.6, pz=z+Math.sin(a)*R*0.6; mesh(lathe([[0.065, 0], [0.065, 0.05], [0.001, 0.05]], 16), plainC('#efe9dd', 0.5), p, px, y+0.22, pz); mesh(own(new THREE.ConeGeometry(0.014, 0.06, 8)), FLAME(), p, px, y+0.3, pz); } }
  function diya(p, x, z, y){ mesh(lathe([[0.001, 0], [0.08, 0.012], [0.12, 0.06], [0.115, 0.068], [0.065, 0.04], [0.001, 0.035]], 18), CLAY(), p, x, y, z).material.side=THREE.DoubleSide; mesh(own(new THREE.ConeGeometry(0.016, 0.07, 8)), FLAME(), p, x+0.06, y+0.09, z); }
  function lota(p, x, z, y, s, m){ s=s||1; return mesh(lathe([[0.13*s, 0], [0.23*s, 0.1*s], [0.28*s, 0.26*s], [0.23*s, 0.42*s], [0.11*s, 0.52*s], [0.1*s, 0.62*s], [0.16*s, 0.67*s], [0.001, 0.68*s]], 32), m||BRASS(), p, x, y, z); }
  function samai(p, x, z){ const H=3.7, prof=[[0.001, 0], [0.55, 0], [0.52, 0.1], [0.3, 0.26], [0.13, 0.45]];
    for(let k=0;k<6;k++){ const y0=0.45+k*(H-1)/6; prof.push([0.09, y0+0.06], [0.15, y0+0.16], [0.09, y0+0.26]); }
    prof.push([0.08, H-0.3], [0.2, H-0.18], [0.5, H-0.05], [0.48, H], [0.001, H-0.04]); mesh(lathe(prof, 40), BRASS(), p, x, 0, z);
    mesh(lathe([[0.001, 0], [0.06, 0.1], [0.12, 0.38], [0.001, 0.62]], 24), BRASS(), p, x, H, z);
    for(let k=0;k<5;k++){ const a=k*Math.PI*2/5; mesh(own(new THREE.ConeGeometry(0.02, 0.09, 8)), FLAME(), p, x+Math.cos(a)*0.42, H+0.05, z+Math.sin(a)*0.42); } }
  function stoneware(p, x, z, y, k){ const cols=['#b4643d', '#cdbfae', '#8a7a68', '#d9cdb8'];
    mesh(lathe([[0.09, 0], [0.19, 0.2], [0.18, 0.66], [0.1, 0.88], [0.11, 0.98]], 32), plainC(cols[(k||0)%4], 0.45, { metalness:0.05 }), p, x, y, z);
    mesh(lathe([[0.13, 0], [0.24, 0.16], [0.23, 0.33], [0.13, 0.43], [0.14, 0.46]], 32), plainC(cols[((k||0)+1)%4], 0.55), p, x+0.42, y, z+0.08);
    const pts=[], col=new THREE.Color('#c9b38a'); for(let i=0;i<9;i++){ const a=i*0.7, L=1.0+rnd()*0.5; pts.push(new THREE.Vector3(x, y+0.9, z), new THREE.Vector3(x+Math.cos(a)*0.28*L, y+0.9+L, z+Math.sin(a)*0.28*L)); }
    const g=own(new THREE.BufferGeometry().setFromPoints(pts)), ln=new THREE.LineSegments(g, own(new THREE.LineBasicMaterial({ color:col }))); ln.userData.styling='look'; p.add(ln);
    for(let i=0;i<9;i++){ const t=pts[i*2+1]; mesh(own(new THREE.SphereGeometry(0.05, 8, 6)), plainC('#e2d3b4', 0.9), p, t.x, t.y, t.z).scale.set(0.7, 1.8, 0.7); } }
  function books(p, x, z, y, n, sc){ const cols=['#6f5a46', '#c8bba8', '#3b4a52', '#8a3b2c'], k=sc||1;
    for(let i=0;i<(n||2);i++){ const b=mesh(rbox((0.85-i*0.08)*k, 0.09, (0.62-i*0.05)*k, 0.012, 2), plainC(cols[i%4], 0.6), p, x, y+0.045+i*0.09, z); b.rotation.y=(i%2 ? 0.12 : -0.07); } return y+(n||2)*0.09; }
  function bowl(p, x, z, y, hex, R){ R=R||0.42; mesh(lathe([[0.001, 0], [R*0.45, 0], [R*0.85, 0.1], [R, 0.2], [R*0.96, 0.2], [R*0.8, 0.1], [0.001, 0.03]], 40), hex==='wood' ? woodM('#8a6440') : hex==='brass' ? BRASS() : plainC(hex||'#a39584', 0.45, { metalness:0.05 }), p, x, y, z).material.side=THREE.DoubleSide; }
  function fruit(p, x, z, y){ bowl(p, x, z, y, 'wood', 0.48); const F=[['#e8891c', 0.11], ['#e8891c', 0.11], ['#b8322a', 0.1], ['#7a9a3a', 0.09], ['#e8891c', 0.11], ['#b8322a', 0.1]];
    F.forEach(([col, r], i)=>{ const a=i*1.1, d=i<5 ? 0.2 : 0; mesh(own(new THREE.SphereGeometry(r, 16, 12)), plainC(col, 0.5), p, x+Math.cos(a)*d, y+0.12+r*0.5+(i>=5 ? 0.12 : 0), z+Math.sin(a)*d); }); }
  function tealPlant(p, x, z, y){ mesh(lathe([[0.001, 0], [0.13, 0], [0.16, 0.24], [0.17, 0.26], [0.001, 0.26]], 24), plainC('#d9cdb8', 0.5), p, x, y, z); leaves(p, x, z, y+0.24, 0.55, 22, 0.5); }
  // a plant's leaves: n broad leaves on a few stems up to h feet, each its own curve
  function leaves(p, x, z, y, h, n, size){ const pos=[], col=[], greens=['#2f5a2c', '#3b6a33', '#284a26', '#45763b', '#24421f'].map(lin);
    for(let i=0;i<n;i++){ const t=0.25+0.75*Math.pow(rnd(), 0.7), az=rnd()*6.283, up=0.25+rnd()*0.7, L=(0.5+rnd()*0.5)*size, W=L*0.45, droop=0.25+rnd()*0.35, cc=greens[i%5].clone().multiplyScalar(0.85+rnd()*0.3);
      const base=new THREE.Vector3(x+Math.cos(az)*0.05*t, y+h*t*0.85, z+Math.sin(az)*0.05*t), dir=new THREE.Vector3(Math.cos(az)*Math.cos(up), Math.sin(up), Math.sin(az)*Math.cos(up)), side=new THREE.Vector3(-Math.sin(az), 0, Math.cos(az));
      const pt=(u, v)=>base.clone().addScaledVector(dir, u*L).addScaledVector(side, Math.sin(Math.PI*Math.min(1, u*1.05))*W/2*v).add(new THREE.Vector3(0, -droop*u*u*L, 0));
      for(let k=0;k<5;k++){ const u0=k/5, u1=(k+1)/5; for(const v of [-1, 1]){ [pt(u0, 0), pt(u0, v), pt(u1, 0), pt(u1, 0), pt(u0, v), pt(u1, v)].forEach(q=>{ pos.push(q.x, q.y, q.z); col.push(cc.r, cc.g, cc.b); }); } } }
    const g=new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.computeVertexNormals(); own(g);
    mesh(g, mat('leaves', { vertexColors:true, roughness:0.8, side:THREE.DoubleSide }), p); }
  function plant(p, x, z, big, potHex){ const H=big ? 5.2 : 3.2, pr=big ? 0.62 : 0.45, ph=big ? 1.2 : 0.95; p.userData.plant=true;
    mesh(lathe([[0.001, 0], [pr*0.78, 0], [pr, ph], [pr*1.03, ph+0.03], [pr*0.95, ph+0.03], [0.001, ph-0.05]], 36), plainC(potHex||'#d9d2c7', 0.65), p, x, 0, z);
    leaves(p, x, z, ph-0.05, H-ph, big ? 70 : 40, big ? 1.1 : 0.8); }
  function paperLantern(p, x, y, z, R){ const pts=[]; for(let i=0;i<=24;i++){ const a=Math.PI*i/24; pts.push([R*Math.sin(a)*(1-0.012*(i%2))+0.001, -R*0.92*Math.cos(a)]); }
    pts[0][0]=0.12; pts[24][0]=0.12; mesh(lathe(pts, 48), GLOW('paper', '#ffcf94', 1.1), p, x, y, z).castShadow=false; }
  function cord(p, x, z, y0, y1){ if(y1-y0<0.05) return; mesh(own(new THREE.CylinderGeometry(0.012, 0.012, y1-y0, 6)), plainC('#7a6650', 0.4), p, x, (y0+y1)/2, z).castShadow=false; }
  function pendant(p, kind, x, z, yb, ceil){
    if(!kind || kind==='none') return;
    bulb(p, x, yb+(kind==='paper' ? 0.8 : 0.35), z, 1.1, 18);
    if(kind==='paper'){ paperLantern(p, x, yb+0.8, z, 0.8); cord(p, x, z, yb+1.55, ceil); return; }
    if(kind==='brass-lantern'){ const pierced=tex('pierced', 128, 128, (q, W)=>{ q.fillStyle='#000'; q.fillRect(0, 0, W, W); q.fillStyle='#ffcf94'; for(let i=0;i<8;i++) for(let j=0;j<8;j++){ q.beginPath(); q.arc(i*16+8+(j%2)*8, j*16+8, 3.6, 0, 7); q.fill(); } }, true);
      const m=mat('lantern', { color:'#a8834e', metalness:0.8, roughness:0.32, emissive:'#ffb060', emissiveMap:pierced, emissiveIntensity:2.4 }); pierced.repeat.set(4, 2);
      mesh(lathe([[0.15, 0], [0.4, 0.14], [0.55, 0.55], [0.5, 1.0], [0.3, 1.3], [0.1, 1.45]], 40), m, p, x, yb, z); mesh(lathe([[0.001, -0.3], [0.08, -0.15], [0.15, 0]], 16), BRASS(), p, x, yb, z); cord(p, x, z, yb+1.45, ceil); return; }
    if(kind==='drum'){ const m=mat('drum', { color:'#e9e0cf', map:weaveTex(), emissive:'#ffd9a0', emissiveIntensity:0.9, roughness:0.9, side:THREE.DoubleSide });
      mesh(lathe([[0.95, 0], [0.95, 0.8]], 48), m, p, x, yb+0.4, z).castShadow=false; cord(p, x, z, yb+1.2, ceil); return; }
    mesh(lathe([[0.85, 0], [0.82, 0.2], [0.62, 0.48], [0.26, 0.63], [0.06, 0.66]], 48), BRASS(), p, x, yb+0.4, z).material.side=THREE.DoubleSide;
    const d=mesh(own(new THREE.CircleGeometry(0.8, 40)), GLOW('dome', '#ffd9a0', 1.6), p, x, yb+0.46, z); d.rotation.x=Math.PI/2; cord(p, x, z, yb+1.06, ceil); }
  function floorLamp(p, kind, x, z, toward){
    if(kind==='paper'){ for(const a of [0.4, 2.5, 4.6]){ const l=mesh(rbox(0.07, 2.1, 0.07, 0.02, 2), woodM('#c49a6c'), p, x+Math.cos(a)*0.2, 1.0, z+Math.sin(a)*0.2); l.rotation.set(Math.sin(a)*0.1, 0, -Math.cos(a)*0.1); }
      mesh(lathe([[0.5, 0], [0.56, 0.6], [0.56, 1.95], [0.5, 2.6]], 40), GLOW('floor-paper', '#ffcf94', 1.0), p, x, 1.8, z).castShadow=false; bulb(p, x, 3.1, z, 0.7, 12); return; }
    if(kind==='samai'){ samai(p, x, z); return; }
    // arc: a marble foot, a brass arc out over the sofa, a dome at its end
    mesh(lathe([[0.001, 0], [0.55, 0], [0.55, 0.16], [0.001, 0.16]], 40), plainC('#e2dcd2', 0.2, { metalness:0.05 }), p, x, 0, z);
    const tx=toward ? toward.x-x : 2.6, tz=toward ? toward.z-z : 0, L=Math.hypot(tx, tz)||1, ux=tx/L, uz=tz/L, reach=Math.min(3.1, L);
    const curve=new THREE.CatmullRomCurve3([new THREE.Vector3(x, 0.15, z), new THREE.Vector3(x+ux*reach*0.2, 5.8, z+uz*reach*0.2), new THREE.Vector3(x+ux*reach*0.75, 6.6, z+uz*reach*0.75), new THREE.Vector3(x+ux*reach, 5.9, z+uz*reach)]);
    mesh(own(new THREE.TubeGeometry(curve, 48, 0.035, 8, false)), BRASS(), p);
    const ex=x+ux*reach, ez=z+uz*reach; mesh(lathe([[0.62, 0], [0.6, 0.15], [0.45, 0.36], [0.18, 0.48], [0.04, 0.5]], 40), BRASS(), p, ex, 5.35, ez).material.side=THREE.DoubleSide;
    const d=mesh(own(new THREE.CircleGeometry(0.58, 32)), GLOW('arc', '#ffd9a0', 1.6), p, ex, 5.4, ez); d.rotation.x=Math.PI/2; }
  function tableLamp(p, kind, x, z, y){
    if(!kind) return;
    if(kind==='paper'){ mesh(lathe([[0.001, 0], [0.2, 0], [0.2, 0.06], [0.001, 0.06]], 24), woodM('#c49a6c'), p, x, y, z); paperLantern(p, x, y+0.62, z, 0.55); return; }
    if(kind==='dome'){ mesh(lathe([[0.001, 0], [0.26, 0], [0.26, 0.03], [0.06, 0.06], [0.06, 0.9], [0.48, 0.96], [0.52, 1.05], [0.26, 1.36], [0.001, 1.42]], 40), BRASS(), p, x, y, z); return; }
    const base=kind==='brass' ? BRASS() : plainC('#cdbfae', 0.35, { metalness:0.05 }), prof=kind==='brass' ? [[0.26, 0], [0.26, 0.06], [0.1, 0.16], [0.08, 0.66], [0.2, 0.78], [0.1, 0.98], [0.04, 1.25]] : [[0.2, 0], [0.3, 0.16], [0.33, 0.52], [0.23, 0.85], [0.07, 0.98], [0.04, 1.25]];
    mesh(lathe(prof, 32), base, p, x, y, z);
    mesh(lathe([[0.56, 0], [0.5, 0.78]], 40), mat('shade', { color:'#efe6d6', map:weaveTex(), emissive:'#ffd9a0', emissiveIntensity:0.8, roughness:0.9, side:THREE.DoubleSide }), p, x, y+1.05, z).castShadow=false; }
  // framed art on a wall: fw by fh feet, its face toward +z of the parent (the room), its back at z = 0
  function framed(p, x, y, fw, fh, kind, frame, k, mount){
    const fm={ gold:()=>mat('gilt', { color:'#b08d57', metalness:0.85, roughness:0.3 }), black:()=>plainC('#1b1a19', 0.4), oak:()=>woodM('#c49a6c'), thin:()=>plainC('#3a2c22', 0.4) }[frame||'oak']();
    const t=frame==='gold' ? 0.16 : 0.08, dep=frame==='gold' ? 0.16 : 0.1;
    mesh(rbox(fw, fh, dep, frame==='gold' ? 0.03 : 0.012, 2), fm, p, x, y, dep/2);
    let iw=fw-2*t, ih=fh-2*t; if(mount){ mesh(own(new THREE.PlaneGeometry(iw, ih)), plainC('#f1ede5', 0.9), p, x, y, dep+0.004); iw-=2*mount; ih-=2*mount; }
    mesh(own(new THREE.PlaneGeometry(iw, ih)), mat(`art:${kind}:${k||0}`, { color:'#ffffff', map:artTex(kind, iw, ih, k), roughness:kind==='photo' ? 0.3 : 0.8, metalness:kind==='tanjore' ? 0.25 : 0 }), p, x, y, dep+0.008).castShadow=false; }
  // the look's art over a sofa or a bed: span the width it sits over, y0 its lowest edge; returns false where it can't go
  function artWall(p, kind, span, y0){
    const top=(typeof WALL_H==='number' ? WALL_H : 9)-0.7;
    if(kind==='pichwai'){ const fw=Math.min(span*0.7, 4.2), fh=fw*0.62; if(y0+fh>top) return; framed(p, 0, y0+fh/2, fw, fh, 'pichwai', 'gold'); }
    else if(kind==='tanjore'){ const fw=1.9, fh=2.4; if(y0+fh>top) return; framed(p, 0, y0+fh/2, fw, fh, 'tanjore', 'gold'); }
    else if(kind==='ink'){ const fw=1.4, fh=1.85; [-0.85, 0.85].forEach((x, i)=>framed(p, x, y0+fh/2, fw, fh, 'ink', 'oak', i, 0.16)); }
    else if(kind==='abstract'){ const fw=Math.min(span*0.55, 3.3), fh=fw*0.72; framed(p, 0, y0+fh/2, fw, fh, 'abstract', 'oak', 0, 0.13); }
    else if(kind==='madhubani'){ const fw=2.2, fh=2.2; framed(p, 0, y0+fh/2, fw, fh, 'madhubani', 'oak', 0, 0.12); }
    else if(kind==='gallery'){ const kinds=['botanical', 'madhubani', 'line', 'abstract', 'ink', 'botanical'], fr=['oak', 'gold', 'thin', 'oak', 'gold', 'oak'];
      const rows=[[[1.2, 1.5], [1.0, 1.0], [1.2, 1.5]], [[1.0, 1.0], [1.5, 1.1], [1.0, 1.0]]], gap=0.24, mid=y0+1.35;
      rows.forEach((row, r)=>{ const tw=row.reduce((a, s)=>a+s[0], 0)+gap*2; let x=-tw/2; row.forEach(([fw, fh], i)=>{ const k=r*3+i; framed(p, x+fw/2, r ? mid-0.1-fh/2 : mid+0.1+fh/2, fw, fh, kinds[k], fr[k], k, 0.1); x+=fw+gap; }); }); }
    else if(kind==='family'){ [[-1.4, 0.35, 0.85, 1.05], [-0.3, 0.55, 1.0, 0.75], [0.8, 0.2, 0.72, 0.92], [1.7, 0.45, 0.66, 0.82]].forEach(([x, dy, fw, fh], i)=>framed(p, x, y0+0.6+dy, fw, fh, 'photo', 'thin', i, 0.06)); }
  }
  function clock(p, x, y){ mesh(lathe([[0.001, 0], [0.56, 0], [0.57, 0.1], [0.53, 0.14], [0.001, 0.14]], 40), woodM('#6b4228'), p, x, y, 0).rotation.x=Math.PI/2;   // its rim from the wall out to 0.14
    const f=mesh(own(new THREE.CircleGeometry(0.5, 40)), mat('clockface', { color:'#ffffff', map:clockTex(), roughness:0.5 }), p, x, y, 0.145); f.castShadow=false; }
  function batten(p, x, y, L){ mesh(rbox(L, 0.1, 0.13, 0.03, 2), plainC('#e9e7e2', 0.4), p, x, y, 0.065); const t=mesh(rbox(L-0.15, 0.07, 0.06, 0.03, 2), GLOW('tube', '#f2f6ff', 2.2), p, x, y-0.01, 0.15); t.castShadow=false; }
  // a throw: folded over a sofa's arm (its cross-section over the arm, cw across, along the sofa's depth), or laid flat
  function throwOver(p, x0, x1, armTop, seatY, z0, z1, hex){
    const W=x1-x0, cx=(x0+x1)/2, R=W/2+0.05, path=[];
    path.push([x0-0.05, seatY+0.05], [x0-0.06, armTop-0.2]); for(let i=0;i<=12;i++){ const a=Math.PI-i*Math.PI/12; path.push([cx+Math.cos(a)*R, armTop-0.2+Math.sin(a)*0.25]); }
    path.push([x1+0.06, armTop-0.2], [x1+0.08, armTop-1.3]);
    const L=[0]; for(let i=1;i<path.length;i++) L.push(L[i-1]+Math.hypot(path[i][0]-path[i-1][0], path[i][1]-path[i-1][1]));
    const NS=60, NZ=28, pos=[], uv=[], idx=[], tot=L[L.length-1], at=s=>{ let i=1; while(i<L.length-1 && L[i]<s) i++; const t=(s-L[i-1])/((L[i]-L[i-1])||1); return [path[i-1][0]+(path[i][0]-path[i-1][0])*t, path[i-1][1]+(path[i][1]-path[i-1][1])*t, path[i][0]-path[i-1][0], path[i][1]-path[i-1][1]]; };
    for(let j=0;j<=NZ;j++) for(let i=0;i<=NS;i++){ const s=tot*i/NS, z=z0+(z1-z0)*j/NZ, [px, py, dx, dy]=at(s), n=Math.hypot(dx, dy)||1, nx=dy/n, ny=-dx/n;
      const hang=Math.max(0, 1-Math.abs((s/tot)-0.5)*2.2), fold=(0.04+0.06*(1-hang))*Math.sin(z*7.5+s*1.3)*Math.sin(z*2.3+1), off=0.05+Math.max(0, fold);
      pos.push(px-nx*off, py-ny*off, z); uv.push(s*1.4, z*1.4); }
    for(let j=0;j<NZ;j++) for(let i=0;i<NS;i++){ const a=j*(NS+1)+i, b=a+1, cc=a+NS+1, d=cc+1; idx.push(a, cc, b, b, cc, d); }
    const g=new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals(); own(g);
    mesh(g, mat('throw:'+hex, { color:hex, map:knitTex(), roughness:0.95, side:THREE.DoubleSide }), p); }
  function kitchenProp(p, kind, x, z, y){
    const m=KPROP[kind]; if(m && placeProp(p, m[0], m[1], x, z, y)) return;   // js/props3d.js's, where it is loaded; else drawn here as before
    if(kind==='brass-vessels'){ lota(p, x-0.22, z, y, 1.1); mesh(lathe([[0.001, 0], [0.24, 0], [0.3, 0.14], [0.29, 0.36], [0.31, 0.39], [0.001, 0.39]], 32), BRASS(), p, x+0.3, y, z); }
    else if(kind==='copper'){ [[0.32, 0.36], [0.26, 0.3]].forEach(([r, h], i)=>mesh(lathe([[0.001, 0], [r, 0], [r, h], [r+0.02, h+0.01], [0.001, h]], 32), COPPER(), p, x-0.1, y+i*0.37, z)); lota(p, x+0.5, z, y, 0.9, COPPER()); }
    else if(kind==='steel-jars'){ [[0.2, 0.66], [0.18, 0.52], [0.16, 0.4]].forEach(([r, h], i)=>mesh(lathe([[0.001, 0], [r, 0], [r, h], [r+0.01, h+0.01], [r+0.01, h+0.07], [0.001, h+0.07]], 32), STEEL(), p, x-0.42+i*0.4, y, z)); }
    else if(kind==='spice-box'){ mesh(lathe([[0.001, 0], [0.39, 0], [0.39, 0.22], [0.37, 0.22], [0.37, 0.015], [0.001, 0.015]], 40), STEEL(), p, x, y, z).material.side=THREE.DoubleSide;
      ['#d9a21b', '#b3261e', '#6b4a2b', '#2a2320', '#8a7a3a', '#c25a1c', '#a8853c'].forEach((col, k)=>{ const a=k*Math.PI/3, px=k===6 ? x : x+Math.cos(a)*0.24, pz=k===6 ? z : z+Math.sin(a)*0.24;
        mesh(lathe([[0.001, 0.015], [0.1, 0.015], [0.105, 0.19], [0.001, 0.19]], 20), STEEL(), p, px, y, pz); mesh(own(new THREE.CircleGeometry(0.095, 20)), plainC(col, 0.95), p, px, y+0.175, pz).rotation.x=-Math.PI/2; }); }
    else if(kind==='stoneware-jars'){ [[0.22, 0.58, '#d6cbb8'], [0.19, 0.46, '#b9ad9a'], [0.16, 0.36, '#cfc6b8']].forEach(([r, h, col], i)=>{ const px=x-0.45+i*0.42;
      mesh(lathe([[0.001, 0], [r, 0], [r+0.01, h*0.5], [r, h], [0.001, h]], 32), plainC(col, 0.4, { metalness:0.05 }), p, px, y, z); mesh(lathe([[0.001, 0], [r*0.95, 0], [r*0.95, 0.09], [0.001, 0.1]], 32), woodM('#a07a52'), p, px, y+h, z); }); }
    else if(kind==='herbs'){ for(let i=0;i<3;i++){ const px=x-0.4+i*0.4; mesh(lathe([[0.001, 0], [0.14, 0], [0.18, 0.32], [0.19, 0.35], [0.001, 0.35]], 24), CLAY(), p, px, y, z); leaves(p, px, z, y+0.32, 0.35, 16, 0.3); } }
    else if(kind==='boards'){ [[1.3, 0.85, '#b88a5a', -0.1], [1.0, 0.7, '#8a6440', 0.12]].forEach(([h, w, col, dx], i)=>{ const b=mesh(rbox(w, h, 0.06, 0.03, 2), woodM(col), p, x+dx+i*0.25, y+h/2, z-0.12+i*0.07); b.rotation.x=-0.16; }); }
    else if(kind==='fruit'){ fruit(p, x, z, y); }
    else if(kind==='crock'){ mesh(lathe([[0.001, 0], [0.18, 0], [0.19, 0.55], [0.2, 0.57], [0.001, 0.57]], 28), plainC('#d8d0c2', 0.4), p, x, y, z);
      for(let i=0;i<5;i++){ const u=mesh(rbox(0.06, 0.95, 0.035, 0.015, 2), woodM('#9a7048'), p, x+(i-2)*0.05, y+0.75, z+((i%2) ? 0.04 : -0.04)); u.rotation.z=(i-2)*0.1; } }
  }
  function cooker(p, x, z, y){ mesh(lathe([[0.001, 0], [0.36, 0], [0.38, 0.06], [0.38, 0.5], [0.39, 0.52], [0.001, 0.52]], 36), STEEL(), p, x, y, z);
    mesh(lathe([[0.001, 0.52], [0.33, 0.52], [0.24, 0.58], [0.001, 0.6]], 32), STEEL(), p, x, y, z); mesh(lathe([[0.001, 0], [0.04, 0], [0.04, 0.1], [0.001, 0.13]], 12), plainC('#1b1a19', 0.4), p, x, y+0.6, z);
    mesh(rbox(0.9, 0.08, 0.1, 0.04, 2), plainC('#1b1a19', 0.4), p, x+0.75, y+0.5, z); }
  /* ---------------- the kitchen's things as js/props3d.js makes them (11 Dec 2026) ----------------
     PD, on the reference study (docs/28_reference_study.md: 43 Indian kitchens on Pinterest): "Start building this". What
     those kitchens keep out, and so what a look puts on its counters (COUNTER, dressCounter below):
       how many   4 to 8 things in 2 or 3 groups in most (24 of 43), 3 or fewer in a few (9, the minimal look), more in the
                  busy ones (10, the simple look); all at the back against the backsplash, the front half of the counter clear
       by the hob boards leaning on the backsplash (30 of 43) with a crock of spoons in front of them (19) and two or three
                  oil bottles on a tray (15)
       a row      jars tall to short, 3 to 5 (glass 25, ceramic 12, steel 4), or brass; a masala dabba in the Indian kitchens
       the end    a plant (33 of 43) at the end of a run, away from the hob, a bowl of fruit (13) beside it
       the sink   a dish rack beside it in the simple kitchen (2 of 43: the busy Indian ones)
     A prop is SCProps3D.make(kind, { variant }) (js/props3d.js: feet, its base on y 0, centred, its front to +z), every part
     marked a look's (so the rays that find a counter skip it and a restyle takes it away); its geometry, materials and
     textures are the library's, shared by every prop, so never own()ed here. Without js/props3d.js the looks' own props
     stand as before. Styling only: nothing here is a node, a price or a line of the quote. */
  const KPROP={ 'brass-vessels':['brass-vessels', 'set'], copper:['copper-vessels', 'jug'], 'steel-jars':['steel-dabba', 'trio'], 'spice-box':['masala-dabba', 'steel'],
    'stoneware-jars':['stoneware-canisters', 'oat'], herbs:['herbs', 'trio'], boards:['chopping-boards', 'lean-pair'], fruit:['fruit-bowl', 'mangoes'], crock:['utensil-crock', 'stoneware'] };
  function placeProp(p, kind, variant, x, z, y, ry){ if(!window.SCProps3D) return null; let g=null; try{ g=SCProps3D.make(kind, { variant }); }catch(e){ return null; } if(!g) return null;
    g.position.set(x, y, z); if(ry) g.rotation.y=ry; g.traverse(o=>{ o.userData.styling='look'; }); p.add(g); return g; }
  // a prop's size in feet (w along the counter, d deep, h tall), from the library's own measure
  const propSize=(kind, variant)=>{ const k=kind+':'+variant; if(propSize.c[k]) return propSize.c[k]; let s=null;
    try{ const g=SCProps3D.make(kind, { variant, contact:false }), mm=g.userData.prop && g.userData.prop.mm; if(mm) s={ w:mm.w/304.8, d:mm.d/304.8, h:mm.h/304.8 }; }catch(e){}
    return (propSize.c[k]=s); }; propSize.c={};
  // each look's counter: by the hob (the first leaning at the back, ahead: in front of the one before), a row of jars, the
  // run's far end, beside the sink
  const COUNTER={
    'japandi-in':{ hob:[['chopping-boards', 'lean-pair'], ['utensil-crock', 'stoneware', 'ahead'], ['oil-bottles', 'pair']], row:[['stoneware-canisters', 'oat']], end:[['herbs', 'trio'], ['fruit-bowl', 'citrus']] },
    'classic-in':{ hob:[['chopping-boards', 'paddle'], ['utensil-crock', 'terracotta', 'ahead'], ['oil-bottles', 'steel-pot']], row:[['brass-vessels', 'set'], ['masala-dabba', 'wood']], end:[['herbs', 'tulsi'], ['fruit-bowl', 'mangoes']] },
    'modern-in':{ hob:[['chopping-boards', 'lean-pair'], ['utensil-crock', 'stoneware', 'ahead'], ['oil-bottles', 'pair']], row:[['glass-jars', 'pulses'], ['spice-rack', 'wood-tiers']], end:[['herbs', 'curry-leaf'], ['fruit-bowl', 'mixed']] },
    'minimal-in':{ hob:[['chopping-boards', 'paddle'], ['utensil-crock', 'stoneware', 'ahead']], row:[], end:[['herbs', 'mint']] },
    'simple-in':{ hob:[['utensil-crock', 'steel'], ['oil-bottles', 'steel-pot']], row:[['steel-dabba', 'trio'], ['masala-dabba', 'steel']], end:[['fruit-bowl', 'mangoes'], ['herbs', 'tulsi']], sink:[['dish-rack', 'steel']] },
  };
  // the look's things on a kitchen's counters, in their groups: bases the counter's units (base, sink, hob and corner units),
  // busy what stands on the counter (the sink, the hob); returns how many went down (0: none could, the caller's own stand)
  function dressCounter(scene, C, bases, busy){
    const BACK=0.08, GAP=0.06, clearOf=(P, B, m)=>Math.abs(P.clone().sub(B.c).dot(B.ax))>B.hw+m || Math.abs(P.clone().sub(B.c).dot(B.fw))>B.hd+0.4;
    // the counter, run by run: a point every 0.1 ft along each unit's back, kept where the worktop is (a ray down finds it at a
    // counter's height) and clear of the sink and the hob; t its place along the run
    const runs=new Map(); bases.forEach(F=>{ const k=Math.round(F.r*100)+':'+Math.round(Math.abs(F.fw.z)>0.7 ? F.c.z*2 : F.c.x*2); if(!runs.has(k)) runs.set(k, { F0:F, pts:[], used:[] }); const Rn=runs.get(k);
      for(let lx=-F.hw+0.05; lx<=F.hw-0.05+1e-6; lx+=0.1){ const P=F.P(lx, -F.hd+0.35); if(!busy.every(B=>clearOf(P, B, B.kind==='sink' ? 0.3 : B.kind==='counterapp' ? 0.06 : 0.25))) continue;
        const y=topIn(scene, P.x, P.z, 3.6); if(y==null || y<2.4 || y>3.5) continue; Rn.pts.push({ F, lx, P, y, t:P.clone().sub(Rn.F0.c).dot(Rn.F0.ax) }); } });
    // its free stretches: points no more than 0.15 ft apart
    const all=[]; runs.forEach(Rn=>{ Rn.pts.sort((a, b)=>a.t-b.t); let s=null; Rn.spans=[]; Rn.pts.forEach(q=>{ if(s && q.t-s.t1<=0.15){ s.t1=q.t; s.pts.push(q); } else { s={ Rn, t0:q.t, t1:q.t, pts:[q] }; Rn.spans.push(s); } }); all.push(...Rn.spans); });
    const placed=[], missed=[], world=[];
    const freeAt=(sp, t, w)=>t-w/2>=sp.t0-0.05 && t+w/2<=sp.t1+0.05 && !sp.Rn.used.some(([a, b])=>t+w/2>a-GAP && t-w/2<b+GAP);
    const near=(sp, t)=>sp.pts.reduce((b, q)=>Math.abs(q.t-t)<Math.abs(b.t-t) ? q : b, sp.pts[0]);
    // one thing at t on a stretch, its back z0 from the backsplash; false where it can't go
    function put(sp, t, kind, variant, z0){ const s=propSize(kind, variant); if(!s) return null; const q=near(sp, t), F=q.F, lx=q.lx+(t-q.t), z=-F.hd+(z0||BACK)+s.d/2;
      const W=F.P(lx, z); if(world.some(o=>Math.hypot(o.x-W.x, o.z-W.z)<o.r+Math.max(s.w, s.d)/2+0.02 && o.sp!==sp)) return null;
      const p=local(F, scene, true), g=placeProp(p, kind, variant, lx, z, q.y); if(!g) return null;
      sp.Rn.used.push([t-s.w/2, t+s.w/2]); world.push({ x:W.x, z:W.z, r:Math.max(s.w, s.d)/2, sp }); placed.push(kind); return { t, s, z0:z0||BACK }; }
    // a group laid from t along dir: each after the one before, or ahead of it (in front of it, at its outer end)
    function lay(sp, t, dir, list){ let prev=null, n=0;
      for(const [kind, variant, how] of list){ const s=propSize(kind, variant); if(!s) continue;
        // ahead: in front of the one before, at its outer end, within its length (the crock before the leaning boards)
        if(how==='ahead'){ const tt=prev && Math.min(Math.max(prev.t+dir*(prev.s.w/2-s.w/2), sp.t0+s.w/2-0.05), sp.t1-s.w/2+0.05);
          if(prev && tt-s.w/2>=sp.t0-0.05 && tt+s.w/2<=sp.t1+0.05 && put(sp, tt, kind, variant, prev.z0+prev.s.d+0.04)) n++; else missed.push(kind); continue; }
        const tt=prev ? prev.t+dir*(prev.s.w/2+GAP+s.w/2) : t+dir*s.w/2; if(!freeAt(sp, tt, s.w)){ missed.push(kind); continue; } const r=put(sp, tt, kind, variant); if(r){ prev=r; n++; } else missed.push(kind); }
      return n; }
    // by an anchor (the hob, the sink): on the side of it with the longer free stretch, from its edge outward (a stretch of
    // a foot or more within 1.2 ft of it; else, past a microwave beside it, the nearest within 4 ft)
    let reach=1.2;
    function by(A, list){ if(!A || !list || !list.length) return; let best=null;
      all.forEach(sp=>{ const ta=A.c.clone().sub(sp.Rn.F0.c).dot(sp.Rn.F0.ax), off=Math.abs(A.c.clone().sub(sp.Rn.F0.c).dot(sp.Rn.F0.fw)); if(off>1.6 || Math.abs(A.fw.dot(sp.Rn.F0.fw))<0.9) return;
        const gapL=ta-sp.t1, gapR=sp.t0-ta, d=gapL>=0 ? gapL : gapR>=0 ? gapR : null; if(d==null || d>A.hw+reach) return;
        const len=sp.t1-sp.t0; if(len<0.9 && reach<4) return; if(!best || len>best.len) best={ sp, len, t:gapL>=0 ? sp.t1 : sp.t0, dir:gapL>=0 ? -1 : 1 }; });
      if(best) lay(best.sp, best.t, best.dir, list); else if(reach<4){ reach=4; by(A, list); reach=1.2; } else missed.push(...list.map(x=>x[0])); }
    const hob=busy.find(F=>F.kind==='hob') || busy.find(F=>F.kind==='hobunit'), sink=busy.find(F=>F.kind==='sink');
    by(hob, C.hob); by(sink, C.sink);
    // the row of jars: in the middle of the longest stretch left, clear of the hob
    if(C.row && C.row.length){ const w=C.row.reduce((a, [k, v])=>a+((propSize(k, v)||{ w:0 }).w)+GAP, -GAP); let best=null;
      all.forEach(sp=>{ const used=sp.Rn.used, segs=[]; let a=sp.t0-0.05; used.filter(([u0, u1])=>u1>sp.t0-0.05 && u0<sp.t1+0.05).sort((x, y)=>x[0]-y[0]).forEach(([u0, u1])=>{ segs.push([a, u0-GAP]); a=u1+GAP; }); segs.push([a, sp.t1+0.05]);
        segs.forEach(([s0, s1])=>{ const room=s1-s0; if(room<w+0.6) return; const mid=(s0+s1)/2, dh=hob ? Math.hypot(sp.Rn.F0.P(mid, 0).x-hob.c.x, sp.Rn.F0.P(mid, 0).z-hob.c.z) : 0;
          const score=Math.min(room, 6)+Math.min(dh, 4)*0.3; if(!best || score>best.score) best={ sp, t:mid-w/2, score }; }); });
      if(best) lay(best.sp, best.t, 1, C.row); else missed.push(...C.row.map(x=>x[0])); }
    // the end: the free end of a stretch farthest from the hob, the plant at the very end, then inward
    if(C.end && C.end.length){ const ends=[]; all.forEach(sp=>[[sp.t1, -1], [sp.t0, 1]].forEach(([t, dir])=>{ const W=sp.Rn.F0.c.clone().addScaledVector(sp.Rn.F0.ax, t);
        ends.push({ sp, t, dir, d:hob ? Math.hypot(W.x-hob.c.x, W.z-hob.c.z) : sp.t1-sp.t0 }); }));
      ends.sort((a, b)=>b.d-a.d); const m0=missed.length; let ok=false;
      for(const e of ends){ missed.length=m0; if(lay(e.sp, e.t, e.dir, C.end)){ ok=true; break; } } if(!ok){ missed.length=m0; missed.push(...C.end.map(x=>x[0])); } }
    scene.userData.lookCounterWhat={ placed, missed };   // what went down and what found no room (the check reads it)
    return placed.length; }

  /* ---------------- the scene, read ---------------- */
  const ray=new THREE.Raycaster(), DOWN=new THREE.Vector3(0, -1, 0);
  const shown=o=>{ for(let n=o; n; n=n.parent) if(n.visible===false) return false; return true; };
  // the height of what g has at (x, z), seen from above (its seat, top, quilt or counter); null where it has nothing
  function topAt(g, x, z, below){ ray.set(new THREE.Vector3(x, below!=null ? below : 30, z), DOWN); ray.far=60;
    const h=ray.intersectObject(g, true).find(i=>shown(i.object) && !(i.object.userData && i.object.userData.styling==='look') && !(i.object.material && i.object.material.transparent && i.object.material.opacity<0.3));
    return h ? h.point.y : null; }
  function topIn(scene, x, z, from){ ray.set(new THREE.Vector3(x, from, z), DOWN); ray.far=from+1;
    const h=ray.intersectObjects(scene.children, true).find(i=>shown(i.object) && !(i.object.userData && i.object.userData.styling==='look') && i.object.isMesh && !(i.object.material && i.object.material.transparent));
    return h ? h.point.y : null; }
  // how far along dir from (x, y, z) g's surface is; null where it has none within reach
  function hitAlong(g, from, dir, reach){ ray.set(from, dir); ray.far=reach;
    const h=ray.intersectObject(g, true).find(i=>shown(i.object) && !(i.object.userData && i.object.userData.styling==='look')); return h ? h.distance : null; }
  function meta(n){ const id=String(n.getAttr('skuId')||''), m=((typeof SKU_META!=='undefined' && SKU_META[id])||{}), h=m.hl||{};
    return { id, h, name:String((typeof SKUS!=='undefined' && SKUS[id] && SKUS[id].name) || m.n || h.name || ''), cat:String(h.category||''), role:String(h.role||'') }; }
  function kindOf(n){
    if(n.hasName && n.hasName('modular')){ const d=(typeof MODULES!=='undefined' && MODULES[n.getAttr('modType')])||{}, h=d.hl||{};
      if(h.room==='Kitchen' && h.group==='Base') return /sink/i.test(h.role||'') ? 'sink' : /hob/i.test(h.role||'') ? 'hobunit' : /corner/i.test(h.role||'') ? 'corner' : 'base';
      if(h.room==='Living' && h.group==='TV unit') return 'tvunit';
      if(h.group==='Bedside') return 'side';
      if(h.group==='Curtains') return 'curtain';
      return null; }
    if(n.getAttr('prop')) return 'prop';
    if(typeof isBedSku==='function' && isBedSku(n.getAttr('skuId'))) return 'bed';
    const M=meta(n), t=`${M.cat} ${M.role} ${M.name}`;
    if(/rug|carpet|dhurrie/i.test(M.id+' '+M.name)) return 'rug';
    if(/^hob/i.test(M.role) || /\bhob\b|cooktop/i.test(M.name)) return 'hob';
    if(/^(microwaveConvection|otg\d*|smallAppliance|hotPlate)$/.test(M.role) || /countertop|\botg\b|oven toaster|air fryer|kettle|toaster/i.test(M.name)) return 'counterapp';   // stands on the counter
    if(M.h.group==='Curtains' || /\bblind\b|curtain/i.test(M.cat)) return 'curtain';
    if(/bedside|side[-_ ]?table|night ?stand/i.test(M.id+' '+t)) return 'side';
    if(/dining/i.test(t) && !/chair/i.test(M.name)) return 'dining';
    if(/coffee|centre table|center table/i.test(t)) return 'coffee';
    if(/^tv/i.test(M.role) || /\btv\b|television/i.test(M.name) && !/unit|cabinet|console/i.test(M.name)) return 'tvset';
    if(/furniture\.sofas/i.test(M.cat) || /^sofa/i.test(M.role) || /\bsofa\b|seater|sectional/i.test(M.name)) return /chair|1 ?s(eater)?\b|single/i.test(M.name) ? 'chair' : 'sofa';
    if(/furniture\.chairs/i.test(M.cat) && !/dining|office|bar|stool|study/i.test(M.name)) return 'chair';   // a lounge or accent chair
    return null; }
  // the plan's rooms in the scene's frame, their openings, and which is which
  function rooms(){ const C=_layoutCenter(), HT=(typeof WALL_T==='number' ? WALL_T : 0.42)/2;
    return layer.find('.room').map(r=>{ const R={ node:r, x:r.x()/FT-C.ctrX, z:r.y()/FT-C.ctrZ, w:r.width()/FT, h:r.height()/FT, t:`${r.getAttr('rtype')||''} ${r.getAttr('roomLabel')||''}`.toLowerCase(), HT };
      R.ops=(r.openings||[]).filter(o=>o.getLayer && o.getLayer()).map(o=>({ side:o.getAttr('side'), c:(o.getAttr('off')||0)/FT, w:(o.getAttr('wpx')||0)/FT, type:o.getAttr('openType') }));
      R.kind=/kitchen/.test(R.t) ? 'kitchen' : /bed|master|guest|kid/.test(R.t) && !/bath|toilet/.test(R.t) ? 'bed' : /dining/.test(R.t) ? 'dining' : /living|drawing|hall|family/.test(R.t) ? 'living' : 'other';
      return R; }); }
  // a living room, or a living and dining room in one ('Living Cum Dining' is a dining room to R.kind)
  const isLiving=R=>/living|drawing|family|\bhall\b|lounge/.test(R.t) && !/kitchen|toilet|bath|bed/.test(R.t);
  const inRoom=(R, x, z, m)=>x>R.x+R.HT+m && x<R.x+R.w-R.HT-m && z>R.z+R.HT+m && z<R.z+R.h-R.HT-m;
  // a door's swing and the way through it, in the scene's frame: the door's width (and a little) along its wall, as far
  // into the rooms on both sides as the door is wide (a passage's 3 feet at most for a wide opening), to keep clear
  function doorways(Rs){ const out=[]; Rs.forEach(R=>R.ops.filter(o=>o.type!=='window').forEach(o=>{ const hz=o.side==='T'||o.side==='B', a=o.w/2+0.3, dp=Math.min(o.w, 3)+0.3;
    const x=hz ? R.x+o.c : (o.side==='L' ? R.x : R.x+R.w), z=hz ? (o.side==='T' ? R.z : R.z+R.h) : R.z+o.c;
    out.push(hz ? { x0:x-a, x1:x+a, z0:z-dp, z1:z+dp } : { x0:x-dp, x1:x+dp, z0:z-a, z1:z+a }); })); return out; }
  // the wall behind a piece facing (fx, fz): the room's side, the wall's face, and along it the piece's middle
  function wallBehind(R, cx, cz, fx, fz, back){
    const side=Math.abs(fz)>0.7 ? (fz>0 ? 'T' : 'B') : Math.abs(fx)>0.7 ? (fx>0 ? 'L' : 'R') : null; if(!side) return null;
    const face=side==='T' ? R.z+R.HT : side==='B' ? R.z+R.h-R.HT : side==='L' ? R.x+R.HT : R.x+R.w-R.HT;
    const gap=side==='T' ? back-face : side==='B' ? face-back : side==='L' ? back-face : face-back; if(gap>1.6 || gap<-0.6) return null;
    const along=side==='T'||side==='B' ? cx-R.x : cz-R.z;
    return { side, face, along, nrm:{ T:new THREE.Vector3(0, 0, -1), B:new THREE.Vector3(0, 0, 1), L:new THREE.Vector3(-1, 0, 0), R:new THREE.Vector3(1, 0, 0) }[side] }; }
  const openingOn=(R, side, a, b)=>R.ops.some(o=>o.side===side && o.c-o.w/2<b && o.c+o.w/2>a);
  // is the wall bare from along a to b, y0 to y1: rays from a foot and a half into the room reach the wall's face
  function bareWall(scene, R, W, a, b, y0, y1){ const hz=W.side==='T'||W.side==='B', into=W.nrm.clone().negate(), d=1.5;
    for(let i=0;i<=4;i++) for(let j=0;j<=2;j++){ const al=a+(b-a)*i/4, y=y0+(y1-y0)*j/2, x=hz ? R.x+al : W.face, z=hz ? W.face : R.z+al;
      const from=new THREE.Vector3(x, y, z).addScaledVector(into, d); ray.set(from, W.nrm); ray.far=d-0.05;
      if(ray.intersectObjects(scene.children, true).some(h=>shown(h.object) && h.object.isMesh && !(h.object.userData && h.object.userData.styling))) return false; }
    return true; }
  // a group on the wall's face, its +z into the room, at along on the wall (the scene's frame)
  function onWall(scene, R, W, along, room){
    const p=new THREE.Group(), hz=W.side==='T'||W.side==='B';
    p.position.set(hz ? R.x+along : W.face, 0, hz ? W.face : R.z+along); p.rotation.y={ T:0, B:Math.PI, L:Math.PI/2, R:-Math.PI/2 }[W.side];
    p.userData.styling='look'; p.userData.room=room; p.userData.nrm=W.nrm; scene.add(p); (scene.userData.walls||(scene.userData.walls=[])).push(p); return p; }
  // a piece's own frame: +x along its width, +z out of its front, its middle on the floor; hw, hd its half width and depth
  function frameOf(g){ const n=g.userData.node, r=(n.rotation ? n.rotation() : 0)*Math.PI/180, B=new THREE.Box3();
    g.updateMatrixWorld(true); g.traverse(o=>{ if(o.isMesh && shown(o) && !(o.userData && o.userData.styling)) B.expandByObject(o); }); if(B.isEmpty()) return null;
    const c=B.getCenter(new THREE.Vector3()), ax=new THREE.Vector3(Math.cos(r), 0, Math.sin(r)), fw=new THREE.Vector3(-Math.sin(r), 0, Math.cos(r)), X=Math.abs(ax.x)>0.5;
    const hw=(X ? B.max.x-B.min.x : B.max.z-B.min.z)/2, hd=(X ? B.max.z-B.min.z : B.max.x-B.min.x)/2;
    const P=(lx, lz)=>new THREE.Vector3(c.x+ax.x*lx+fw.x*lz, 0, c.z+ax.z*lx+fw.z*lz);
    return { g, n, r, B, c, ax, fw, hw, hd, P, top:B.max.y, bottom:B.min.y }; }
  // a frame's own group, on the piece (a click on a cushion selects its sofa), or alone in the scene (a rug, a lamp)
  function local(F, scene, onPiece){ const p=new THREE.Group(); p.position.set(F.c.x, 0, F.c.z); p.rotation.y=-F.r; p.userData.styling='look'; scene.add(p); p.updateMatrixWorld(true); if(onPiece) F.g.attach(p); return p; }

  /* ---------------- dressing ---------------- */
  function dress(scene, id){
    const L=LOOKS[id]; if(!L) return; seed=11;
    const Rs=rooms(), doors=doorways(Rs), H=(typeof WALL_H==='number' ? WALL_H : 9);
    // the living rooms first, as the look makes them (their floor, walls, curtains, units, pieces and light), then dressed
    const RM=ROOM[id]; S.lit=RM && RM.pendant ? { n:0 } : null; scene.userData.lookRooms=[]; scene.userData.lookTv=[]; scene.userData.lookTvWhy=[]; scene.userData.lookKitchen=[];
    if(RM) Rs.filter(isLiving).forEach(R=>{ try{ roomLook(scene, R, RM); scene.userData.lookRooms.push({ R, RM }); }catch(e){ console.warn('[style3d] room', e); } });
    const KM=KIT[id]; if(KM) Rs.filter(R=>R.kind==='kitchen').forEach(R=>{ try{ kitchenLook(scene, R, KM, RM); }catch(e){ console.warn('[style3d] kitchen', e); } });
    // each bedroom's wardrobes and the lofts over them in the look's wardrobe style (PD, 13 Dec 2026: "The Japandi style
    // scheme did not change the wardrobe colours much"): shutters and lofts in its shades, the carcass and the design kept
    const WS=WARD[id]; if(WS) Rs.filter(R=>R.kind==='bed').forEach(R=>{ try{ wardrobeLook(scene, R, WS); }catch(e){ console.warn('[style3d] wardrobe', e); } });
    const pieces=[]; scene.children.forEach(g=>{ if(!g.isGroup || !g.userData.node || !g.userData.node.getAttr) return; const k=kindOf(g.userData.node); if(!k) return; const F=frameOf(g); if(!F) return; F.kind=k;
      F.room=Rs.find(R=>F.c.x>=R.x-0.1 && F.c.x<=R.x+R.w+0.1 && F.c.z>=R.z-0.1 && F.c.z<=R.z+R.h+0.1) || null; pieces.push(F); });
    // the design's own things out (a kettle, books, a vase, a lamp, art: js/hl_reveal.js placeProps, never priced) give way to
    // the look's in the rooms it dresses; a bathroom's or a foyer's stay
    pieces.filter(F=>F.kind==='prop' && F.room && F.room.kind!=='other').forEach(F=>{ F.g.visible=false; F.hidden=true; });
    const taken=[]; scene.children.forEach(g=>{ if(!g.userData.node || g.visible===false) return; const B=new THREE.Box3(); g.traverse(o=>{ if(o.isMesh && shown(o) && !(o.userData && o.userData.styling)) B.expandByObject(o); });
      if(!B.isEmpty() && B.min.y<2.5 && B.max.y>0.3) taken.push({ x0:B.min.x, x1:B.max.x, z0:B.min.z, z1:B.max.z }); });
    // the look's own TV wall (its tall units beside the console) stands there too
    (scene.userData.lookTv||[]).forEach(t=>(t.parts||[]).forEach(h=>{ const B=new THREE.Box3().setFromObject(h); if(!B.isEmpty() && B.min.y<2.5 && B.max.y>0.3) taken.push({ x0:B.min.x, x1:B.max.x, z0:B.min.z, z1:B.max.z }); }));
    const hit=(b, x, z, r)=>x+r>b.x0 && x-r<b.x1 && z+r>b.z0 && z-r<b.z1;
    const why=(R, x, z, r)=>!R ? 'no room' : !inRoom(R, x, z, r) ? 'outside' : taken.some(b=>hit(b, x, z, r)) ? 'taken' : doors.some(d=>hit(d, x, z, r)) ? 'door' : '';
    // a room's spots for a plant: its corners first, then along its walls a foot or so in, nearest a corner first
    const wallSpots=(R, inset)=>{ const pts=[];
      for(let t=inset; t<=R.w-inset+1e-6; t+=1.25){ pts.push([R.x+t, R.z+inset], [R.x+t, R.z+R.h-inset]); } for(let t=inset+1.25; t<R.h-inset-0.6; t+=1.25){ pts.push([R.x+inset, R.z+t], [R.x+R.w-inset, R.z+t]); }
      [[R.x+R.w-inset, R.z+inset], [R.x+R.w-inset, R.z+R.h-inset]].forEach(p2=>pts.push(p2));
      const corner=([x, z])=>Math.min(x-R.x, R.x+R.w-x)+Math.min(z-R.z, R.z+R.h-z);   // the nearer a corner, the smaller
      return pts.sort((a2, b2)=>corner(a2)-corner(b2)).map(([x, z])=>new THREE.Vector3(x, 0, z)); };
    S.tries=[]; const free=(R, x, z, r)=>{ const w=why(R, x, z, r); S.tries.push([R && R.t, +x.toFixed(1), +z.toFixed(1), w||'ok']); return !w; };
    const take=(x, z, r)=>taken.push({ x0:x-r, x1:x+r, z0:z-r, z1:z+r });
    const alone=(x, z)=>{ const p=new THREE.Group(); p.position.set(x, 0, z); p.userData.styling='look'; scene.add(p); return p; };
    const designRugs=new Set();
    // the design's own rugs (a plan's rug, or a rug piece) take the look's weave
    scene.children.forEach(o=>{ const pr=o.isMesh && o.userData.temp && o.geometry && o.geometry.parameters; if(!pr || Math.abs(pr.height-0.05)>1e-6 || Math.abs(o.position.y-0.03)>1e-3) return;
      const R=Rs.find(q=>o.position.x>q.x && o.position.x<q.x+q.w && o.position.z>q.z && o.position.z<q.z+q.h); if(!R) return; const spec=R.kind==='bed' ? L.bed.rug : R.kind==='kitchen' ? L.kitchen.runner : L.living.rug; if(!spec) return;
      o.material=own(new THREE.MeshStandardMaterial({ map:rugTex(spec.kind, spec.cols, pr.width, pr.depth), roughness:0.95 })); designRugs.add(R); });
    pieces.filter(F=>F.kind==='rug').forEach(F=>{ if(!F.room) return; designRugs.add(F.room); const spec=F.room.kind==='bed' ? L.bed.rug : L.living.rug; if(!spec) return;
      F.g.traverse(o=>{ if(o.isMesh && !(o.userData && o.userData.styling)) o.visible=false; });
      const p=local(F, scene, true), w=F.hw*2, d=F.hd*2; mesh(rbox(w, 0.04, d, 0.015, 2), mat(`rug:${spec.kind}:${w}:${d}`, { map:rugTex(spec.kind, spec.cols, w, d), roughness:0.95 }), p, 0, 0.02, 0); });
    const rugAt=(spec, R, x0, z0, x1, z1, parent)=>{ // in parent's frame (a piece's), kept inside the room
      if(!spec) return; const w=x1-x0, d=z1-z0; if(w<2 || d<2) return; const g=mesh(rbox(w, 0.04, d, 0.015, 2), mat(`rug:${spec.kind}:${w.toFixed(1)}:${d.toFixed(1)}`, { map:rugTex(spec.kind, spec.cols, w, d), roughness:0.95 }), parent, (x0+x1)/2, 0.02, (z0+z1)/2); g.castShadow=false; return g; };
    const fitRug=(F, R, x0, z0, x1, z1)=>{ // shrink a rug (F's frame) to the room, by halves of a foot, until its corners are in
      for(let k=0;k<12;k++){ const cs=[F.P(x0, z0), F.P(x1, z0), F.P(x0, z1), F.P(x1, z1)]; if(cs.every(p=>inRoom(R, p.x, p.z, 0.15))) return [x0, z0, x1, z1];
        const bad=s=>cs.filter((p, i)=>!inRoom(R, p.x, p.z, 0.15) && s(i)).length; if(bad(i=>i%2===0)) x0+=0.5; if(bad(i=>i%2===1)) x1-=0.5; if(bad(i=>i<2)) z0+=0.25; if(bad(i=>i>=2)) z1-=0.5; }
      return null; };

    // ---- the living room: the sofa (the widest in its room), its cushions, throw, rug, art and lamp ----
    const sofas=new Map(); pieces.filter(F=>F.kind==='sofa' && F.room).forEach(F=>{ const k=F.room.node._id, o=sofas.get(k); if(!o || F.hw>o.hw) sofas.set(k, F); });
    sofas.forEach(F=>{ const R=F.room, LV=L.living, g=F.g;
      const seat=topAt(g, F.P(0, F.hd*0.3).x, F.P(0, F.hd*0.3).z); if(seat==null) return;
      const back=hitAlong(g, new THREE.Vector3(F.P(0, F.hd+1).x, seat+0.9, F.P(0, F.hd+1).z), F.fw.clone().negate(), F.hd*2+1); const backZ=back!=null ? F.hd+1-back : -F.hd+0.55;
      let armTop=topAt(g, F.P(F.hw-0.18, 0).x, F.P(F.hw-0.18, 0).z), aw=0;
      if(armTop!=null && armTop-seat>0.35){ for(let x=F.hw-0.12; x>F.hw-1.3; x-=0.05){ const y=topAt(g, F.P(x, 0).x, F.P(x, 0).z); if(y==null || y<armTop-0.25){ aw=F.hw-x; break; } } } else armTop=null;
      const p=local(F, scene, true);
      const inner=F.hw-aw-0.15, cs=LV.cushions||[], slots=inner>2.3 ? [-inner+0.85, inner-0.85, -inner+1.95, inner-1.95, 0] : [-inner+0.75, inner-0.75, 0];
      cs.slice(0, slots.length).forEach((cu, i)=>{ const front=i>=2, s=front ? 1.3 : 1.5, t=front ? 0.42 : 0.5, tilt=front ? 0.32 : 0.24;
        const m=mesh(pillowGeo(s, s, t), cushionMat(cu), p, slots[i], seat+s/2*Math.cos(tilt)-0.05, backZ+t/2+s/2*Math.sin(tilt)+(front ? 0.28 : 0.04)+(i===4 ? 0.12 : 0));
        m.rotation.set(-tilt, (slots[i]<0 ? 0.18 : -0.18)*(front ? -0.7 : 1), (slots[i]<0 ? 0.06 : -0.05)); });
      if(LV.throw){ if(armTop!=null && aw>0.25) throwOver(p, F.hw-aw, F.hw, armTop, seat, -F.hd*0.2, F.hd*0.75, LV.throw);
        else mesh(rbox(1.5, 0.12, 1.1, 0.05, 3), mat('throw:'+LV.throw, { color:LV.throw, map:knitTex(), roughness:0.95 }), p, inner-0.6, seat+0.06, F.hd*0.2).rotation.y=0.2; }
      // the rug before the sofa (unless the design has one), under its front legs and the centre table
      if(!designRugs.has(R)){ const half=Math.min(F.hw+0.8, 4.4), fit=fitRug(F, R, -half, F.hd-0.7, half, F.hd+5.3);
        if(fit){ const rp=alone(F.c.x, F.c.z); rp.rotation.y=-F.r; rugAt(LV.rug, R, ...fit, rp); designRugs.add(R); } }
      // art over the sofa, where the wall behind it is a wall
      const bk=F.P(0, -F.hd); const W=wallBehind(R, F.c.x, F.c.z, F.fw.x, F.fw.z, Math.abs(F.fw.z)>0.7 ? bk.z : bk.x);
      if(W && LV.art){ const span=F.hw*2, a=W.along-span*0.45, b=W.along+span*0.45, y0=Math.max(F.top+0.9, 4.2); if(!openingOn(R, W.side, a, b) && bareWall(scene, R, W, a, b, y0, y0+2)){ const wp=onWall(scene, R, W, W.along, R.node); artWall(wp, LV.art, span, y0); } }
      // the floor lamp at the sofa's end, away from the wall it stands on
      if(LV.lamp && LV.lamp!=='samai'){ for(const s of [1, -1]){ const q=F.P(s*(F.hw+0.75), -F.hd+0.9); if(free(R, q.x, q.z, 0.6)){ const lp=alone(0, 0); floorLamp(lp, LV.lamp, q.x, q.z, F.P(s*(F.hw-1.6), F.hd*0.2)); take(q.x, q.z, 0.7); break; } } }
      // plants: by the sofa's other end, then the room's corners
      let n=LV.plants||0; const spots=[F.P(F.hw+0.9, -F.hd+0.7), F.P(-F.hw-0.9, -F.hd+0.7), ...wallSpots(R, 1.3)];
      for(const q of spots){ if(n<=0) break; if(!free(R, q.x, q.z, 0.7)) continue; plant(alone(0, 0), q.x, q.z, n===LV.plants, LV.wood==='#4a2c1f' ? '#a8603d' : null); take(q.x, q.z, 1.4); n--; }
    });
    // ---- the centre table: never bare ----
    pieces.filter(F=>F.kind==='coffee').forEach(F=>{ const y=topAt(F.g, F.c.x, F.c.z); if(y==null) return; const p=local(F, scene, true), list=L.living.table||[], xs=[-F.hw*0.55, F.hw*0.1, F.hw*0.6];
      list.forEach((k, i)=>{ const x=list.length===1 ? 0 : xs[i]||0, yy=topAt(F.g, F.P(x, 0).x, F.P(x, 0).z); if(yy==null) return;
        if(k==='urli') urli(p, 0, 0, yy, Math.min(0.75, F.hw*0.5)); else if(k==='stoneware') stoneware(p, x, -0.05, yy, i); else if(k==='books') books(p, x, 0.05, yy, 2, list.length>2 ? 0.7 : 1);
        else if(k==='bowl') bowl(p, x, 0, yy, '#a39584'); else if(k==='brass-bowl') bowl(p, x, 0, yy, 'brass', 0.4); else if(k==='fruit') fruit(p, x, 0, yy); else if(k==='plant') tealPlant(p, x, 0, yy);
        else if(k==='remote') mesh(rbox(0.16, 0.06, 0.55, 0.02, 2), plainC('#1d1d1e', 0.4), p, x, yy+0.03, 0).rotation.y=0.3; }); });
    // ---- the TV unit: the look's brass, clay or stoneware at one end; a samai beside it; a clock and a tube light ----
    const tvs=new Map(); pieces.filter(F=>F.kind==='tvunit' && F.room).forEach(F=>{ const k=F.room.node._id, o=tvs.get(k); if(!o || F.hw>o.hw) tvs.set(k, F); });
    tvs.forEach(F=>{ const R=F.room, LV=L.living, p=local(F, scene, true), end=-F.hw+0.55, y=topAt(F.g, F.P(end, -F.hd*0.2).x, F.P(end, -F.hd*0.2).z);
      if(y!=null && y<4.5){ (LV.tv||[]).forEach(k=>{ if(k==='stoneware') stoneware(p, end, -F.hd*0.15, y, 2); else if(k==='brass-pots'){ lota(p, end, -F.hd*0.1, y, 1.35); lota(p, end+0.55, -F.hd*0.05, y, 0.95); }
        else if(k==='diyas'){ const yc=topAt(F.g, F.c.x, F.c.z); if(yc!=null && yc<4.5) [-0.4, 0, 0.4].forEach(x=>diya(p, x, F.hd*0.3, yc)); }
        else if(k==='photo'){ const f=group(p, end+0.1, y, -F.hd*0.1); f.rotation.x=-0.12; framed(f, 0, 0.42, 0.7, 0.85, 'photo', 'thin', 3, 0.05); }
        else if(k==='plant'){ const e2=F.hw-0.5, y2=topAt(F.g, F.P(e2, -F.hd*0.2).x, F.P(e2, -F.hd*0.2).z); if(y2!=null && y2<4.5) tealPlant(p, e2, -F.hd*0.15, y2); } }); }
      if(LV.lamp==='samai'){ for(const s of [-1, 1]){ const q=F.P(s*(F.hw+0.8), -F.hd+0.8); if(free(R, q.x, q.z, 0.6)){ floorLamp(alone(0, 0), 'samai', q.x, q.z); take(q.x, q.z, 0.7); break; } } }
      if(LV.clock || LV.batten){ const bk=F.P(0, -F.hd), W=wallBehind(R, F.c.x, F.c.z, F.fw.x, F.fw.z, Math.abs(F.fw.z)>0.7 ? bk.z : bk.x); if(W){ const wp=onWall(scene, R, W, W.along, R.node), tv=pieces.find(q=>q.kind==='tvset' && q.room===R);
        const sg={ T:1, B:-1, L:-1, R:1 }[W.side], hz=W.side==='T'||W.side==='B', mid=tv ? (hz ? tv.c.x-R.x : tv.c.z-R.z) : W.along, tw=Math.max(tv ? tv.hw : 2.2, 1.6), len=hz ? R.w : R.h;   // the wall group's +x runs sg along the wall
        if(LV.clock) for(const off of [tw+1.0, -tw-1.0, tw+2.0, -tw-2.0]){ const a=mid+off; if(a>1 && a<len-1 && !openingOn(R, W.side, a-0.7, a+0.7) && bareWall(scene, R, W, a-0.6, a+0.6, 6.0, 7.2)){ clock(wp, (a-W.along)*sg, 6.6); break; } }
        if(LV.batten) batten(wp, 0, H-0.9, 4); } } });
    // ---- the dining table: the look's light over it, fruit or an urli, a runner on a classic table ----
    pieces.filter(F=>F.kind==='dining').forEach(F=>{ const D=L.dining, y=topAt(F.g, F.c.x, F.c.z); if(y==null || y>3.6) return; const p=local(F, scene, true);
      if(D.runner){ const w=Math.max(F.hw, F.hd)*2-1.2, alongX=F.hw>=F.hd, rm=mat('runner:'+D.runner.join(), { map:rugTex('runner', D.runner, alongX ? w : 1.1, alongX ? 1.1 : w), roughness:0.85 });
        mesh(rbox(alongX ? w : 1.1, 0.02, alongX ? 1.1 : w, 0.008, 2), rm, p, 0, y+0.01, 0).castShadow=false; }
      if(D.centre==='urli') urli(p, 0, 0, y+(D.runner ? 0.02 : 0), 0.6); else fruit(p, 0, 0, y+(D.runner ? 0.02 : 0));
      const lp=alone(F.c.x, F.c.z); pendant(lp, D.light, 0, 0, y+2.3, H); });
    // ---- each bedroom: the bed's quilt and throw in the look's colours, cushions, rug, art, bedside lamps ----
    pieces.filter(F=>F.kind==='bed').forEach(F=>{ const B=L.bed, R=F.room, g=F.g;
      // a bed model whose own cover stands above js/real3d.js's comforter keeps the quilt under it: the quilt (and the throw on
      // it) comes up over the cover, so the look's quilt is the one seen
      let quilt=null, throwsOn=[]; g.traverse(o=>{ if(o.isMesh && o.userData.styling==='comforter') quilt=o; else if(o.isMesh && o.material && o.material.userData && o.material.userData.dressed) throwsOn.push(o); });
      if(quilt){ const q0=F.P(0, F.hd*0.15); ray.set(new THREE.Vector3(q0.x, 30, q0.z), DOWN); ray.far=60;
        const hs=ray.intersectObject(g, true).filter(h=>shown(h.object)), own0=hs.find(h=>h.object!==quilt && !throwsOn.includes(h.object) && !(h.object.userData && h.object.userData.styling)), qh=hs.find(h=>h.object===quilt);
        if(own0 && qh && own0.point.y>qh.point.y-0.01){ const dy=own0.point.y-qh.point.y+0.05, k=1/(quilt.parent.getWorldScale(new THREE.Vector3()).y||1); quilt.position.y+=dy*k;
          throwsOn.forEach(o=>{ o.position.y+=dy/((o.parent && o.parent.getWorldScale(new THREE.Vector3()).y)||1); }); g.updateMatrixWorld(true); } }
      g.traverse(o=>{ if(!o.isMesh || !o.material || Array.isArray(o.material)) return;
        if(o.userData.styling==='comforter'){ o.material=B.print ? mat('quilt:'+B.duvet+B.print.on, { color:'#ffffff', map:rep(printTex(B.print.kind, B.duvet, B.print.on), 2.5, 2.5), roughness:0.92, side:THREE.DoubleSide }) : mat('quilt:'+B.duvet, { color:B.duvet, map:rep(weaveTex(), 24, 24), roughness:0.92, side:THREE.DoubleSide }); }
        else if(o.material.userData && o.material.userData.dressed && B.throw){ o.material=mat('bedthrow:'+B.throw, { color:B.throw, map:knitTex(), roughness:0.95 }); } });
      const p=local(F, scene, true), zc=-F.hd+2.45, q=F.P(0, zc), y=topAt(g, q.x, q.z);
      if(y!=null){ const cs=B.cushions||[], xs=cs.length===1 ? [0] : cs.length===2 ? [-0.55, 0.55] : [-0.95, 0, 0.95];
        cs.forEach((cu, i)=>{ const s=i===1 && cs.length===3 ? 1.05 : 1.3, m=mesh(pillowGeo(s*(i===1 && cs.length===3 ? 1.6 : 1), s, 0.4), cushionMat(cu), p, xs[i], y+s/2*0.94-0.04, zc-0.1-(i===1 && cs.length===3 ? -0.2 : 0)); m.rotation.set(-0.3, (xs[i]>0 ? -0.12 : xs[i]<0 ? 0.12 : 0), 0); }); }
      if(R && !designRugs.has(R)){ const fit=fitRug(F, R, -F.hw-1.7, -F.hd*0.15, F.hw+1.7, F.hd+1.8); if(fit){ const rp=alone(F.c.x, F.c.z); rp.rotation.y=-F.r; rugAt(B.rug, R, ...fit, rp); designRugs.add(R); } }
      if(R && B.art){ const bk=F.P(0, -F.hd), W=wallBehind(R, F.c.x, F.c.z, F.fw.x, F.fw.z, Math.abs(F.fw.z)>0.7 ? bk.z : bk.x);
        const y0=Math.max(F.top+0.7, 4.6); if(W && !openingOn(R, W.side, W.along-F.hw, W.along+F.hw) && bareWall(scene, R, W, W.along-F.hw*0.8, W.along+F.hw*0.8, y0, Math.min(y0+2, H-0.5))){ const wp=onWall(scene, R, W, W.along, R.node); artWall(wp, B.art, F.hw*2, y0); } }
      if(R && B.plants){ const q2=wallSpots(R, 1.2).find(s2=>free(R, s2.x, s2.z, 0.6)); if(q2){ plant(alone(0, 0), q2.x, q2.z, false); take(q2.x, q2.z, 1.2); } } });
    pieces.filter(F=>F.kind==='side' && F.room && F.room.kind==='living').forEach(F=>{ const y=topAt(F.g, F.c.x, F.c.z); if(y==null || y>3.2) return; const p=local(F, scene, true), LV=L.living;
      if(LV.lamp==='samai' || LV.wood==='#4a2c1f') lota(p, 0, 0, y, 1.1); else if((LV.table||[]).includes('stoneware')) stoneware(p, -0.1, 0, y, 1); else tealPlant(p, 0, 0, y); });
    pieces.filter(F=>F.kind==='side').forEach(F=>{ const R=F.room; if(!R || R.kind!=='bed') return; const y=topAt(F.g, F.c.x, F.c.z); if(y==null || y>3.5) return; const p=local(F, scene, true), B=L.bed;
      // the lamp at the back, toward the bed's side away from the wall's corner; a book or a photo before it
      const lx=B.lamp ? -F.hw*0.2 : 0; tableLamp(p, B.lamp, lx, -F.hd*0.25, y);
      if(B.art==='family'){ const f=group(p, B.lamp ? F.hw*0.4 : 0, y, F.hd*0.1); f.rotation.x=-0.12; framed(f, 0, 0.36, 0.6, 0.75, 'photo', 'thin', 7, 0.04); }
      else books(p, F.hw*0.35, F.hd*0.38, y, 2, Math.min(1, F.hw*1.1)); });
    // ---- the kitchen: a runner before the longest counter, the look's things on the counters, a cooker on the hob ----
    const K=L.kitchen, bases=pieces.filter(F=>F.room && F.room.kind==='kitchen' && ['base', 'sink', 'hobunit', 'corner'].includes(F.kind));
    const busy=pieces.filter(F=>F.room && F.room.kind==='kitchen' && ['sink', 'hobunit', 'hob', 'counterapp'].includes(F.kind));   // (a microwave or OTG on the counter: nothing laid behind it)
    if(K && bases.length){ const runs=new Map(); bases.forEach(F=>{ const k=Math.round(F.r*100)+':'+Math.round(Math.abs(F.fw.z)>0.7 ? F.c.z*2 : F.c.x*2); if(!runs.has(k)) runs.set(k, []); runs.get(k).push(F); });
      const run=[...runs.values()].sort((a, b)=>b.reduce((s, F)=>s+F.hw, 0)-a.reduce((s, F)=>s+F.hw, 0))[0];
      if(run && K.runner && !designRugs.has(run[0].room)){ const F0=run[0], along=F=>F.c.clone().sub(F0.c).dot(F0.ax), lo=Math.min(...run.map(F=>along(F)-F.hw)), hi=Math.max(...run.map(F=>along(F)+F.hw));
        const len=Math.min(hi-lo-0.8, 7.5), mid=(lo+hi)/2, R=F0.room, fit=len>2.5 ? fitRug(F0, R, mid-len/2, F0.hd+0.45, mid+len/2, F0.hd+2.45) : null;
        if(fit){ const rp=alone(F0.c.x, F0.c.z); rp.rotation.y=-F0.r; rugAt(K.runner, R, ...fit, rp); } }
      // the counter's free spots: along every base unit at the back, clear of the sink's bowl and the hob, a counter's height
      // (the worktop over the units, found by a ray), then each thing at the spot farthest from those taken
      const clearOf=(P, B, m)=>Math.abs(P.clone().sub(B.c).dot(B.ax))>B.hw+m || Math.abs(P.clone().sub(B.c).dot(B.fw))>B.hd+0.4;
      const spots=[]; bases.filter(F=>F.kind==='base' || F.kind==='corner').forEach(F=>{ for(let lx=-F.hw+0.4; lx<=F.hw-0.4+1e-6; lx+=0.25){ const P=F.P(lx, -F.hd*0.35);
        if(!busy.every(B=>clearOf(P, B, B.kind==='sink' ? 0.35 : 0.3))) continue; const y=topIn(scene, P.x, P.z, 3.6); if(y==null || y<2.4 || y>3.5) continue; spots.push({ F, lx, P, y }); } });
      // the look's counter in its groups, as js/props3d.js makes its things (dressCounter); else the look's own, spread out
      const CK=window.SCProps3D && COUNTER[id], nk=CK ? dressCounter(scene, CK, bases, busy) : 0; scene.userData.lookCounter=nk;
      const list=nk ? [] : ['crock', ...(K.props||[]).filter(k=>k!=='cooker')], used=[];
      list.forEach(k=>{ let best=null, bd=-1; spots.forEach(s2=>{ const d=used.length ? Math.min(...used.map(u=>Math.hypot(u.x-s2.P.x, u.z-s2.P.z))) : 99-Math.abs(s2.lx); if(d>bd){ bd=d; best=s2; } });
        if(!best || bd<1.25) return; const p=local(best.F, scene, true); kitchenProp(p, k, best.lx, -best.F.hd*0.35+(k==='boards' ? -0.1 : 0), best.y); used.push(best.P); });
      if((K.props||[]).includes('cooker')){ const hob=busy.find(F=>F.kind==='hob') || busy.find(F=>F.kind==='hobunit'); if(hob){ const q=hob.P(-0.45, -0.1), y=topIn(scene, q.x, q.z, 3.6); if(y!=null && y>2.4 && y<3.6) cooker(local(hob, scene, true), -0.45, -0.1, y); } } }
    // the kitchen's blinds and curtains in a light linen of the look's (the design's own blind was dark and made the kitchen
    // heavy; styling only, the quote keeps the design's)
    { const lin=new THREE.Color((ROOM[id]||{}).sheer||'#efe7da').multiplyScalar(0.93).getStyle();
      pieces.filter(F=>F.kind==='curtain' && F.room && F.room.kind==='kitchen').forEach(F=>F.g.traverse(o=>{ const m=o.isMesh && o.material; if(!m || Array.isArray(m) || o.userData.styling) return;
        if(m.userData && m.userData.look==='own') o.material=mat('kblind:'+lin, { color:lin, roughness:0.95, side:THREE.DoubleSide });
        else if(m.color && m.color.getHex()===0x3e3a36) o.material=mat('kblind-head', { color:'#d9d4cc', metalness:0.3, roughness:0.45 }); })); }
    // a rug, lamp or plant standing alone answers a click as its room's floor does (js/edit3d.js hitAt): the room
    scene.children.forEach(o=>{ if(o.userData.styling!=='look' || o.userData.room || o.userData.node) return; const c2=new THREE.Box3().setFromObject(o).getCenter(new THREE.Vector3());
      const R=Rs.find(q=>c2.x>=q.x && c2.x<=q.x+q.w && c2.z>=q.z && c2.z<=q.z+q.h); if(R) o.userData.room=R.node; });
  }

  /* ---------------- the living room in the look: floor, walls, ceiling, curtains, units, pieces, light ---------------- */
  // a floor's drawing, six feet square, repeated across the room: oak planks half a foot wide and 2.5 to 6 feet long with
  // their ends staggered, each its own tone and grain; marble slabs two feet square with a soft cloud and veins; large warm
  // porcelain tiles two by four; a cement floor's clouds and specks
  function floorTex(F){ const k=F.kind, hex=F.hex;
    return tex(`floor:${k}:${hex}`, 1024, 1024, (x, W, H)=>{ const ppf=W/6; x.fillStyle=hex; x.fillRect(0, 0, W, H);
      const cloud=(n, r0, r1, a0, a1)=>{ for(let i=0;i<n;i++){ const cx=rnd()*W, cy=rnd()*H, r=r0+rnd()*(r1-r0), a=a0+rnd()*(a1-a0), lt=rnd()<0.5;
        for(const ox of [-W, 0, W]) for(const oy of [-H, 0, H]){ const g=x.createRadialGradient(cx+ox, cy+oy, 0, cx+ox, cy+oy, r); g.addColorStop(0, lt ? `rgba(255,252,245,${a})` : `rgba(60,45,30,${a})`); g.addColorStop(1, 'rgba(0,0,0,0)'); x.fillStyle=g; x.fillRect(cx+ox-r, cy+oy-r, 2*r, 2*r); } } };
      if(k==='oak'){ const n=9, pw=W/n;
        for(let i=0;i<n;i++){ let y=-rnd()*5*ppf;
          while(y<H){ const L=(2.5+rnd()*3.5)*ppf, y0=Math.max(0, y), y1=Math.min(H, y+L); x.fillStyle=shade(hex, 0.93+rnd()*0.12); x.fillRect(i*pw, y0, pw, y1-y0);
            for(let g=0;g<16;g++){ const gx=i*pw+2+rnd()*(pw-4), a=0.025+rnd()*0.05, ph=rnd()*6; x.strokeStyle=rnd()<0.65 ? `rgba(70,42,20,${a})` : `rgba(255,236,205,${a})`; x.lineWidth=0.6+rnd()*1.6;
              x.beginPath(); for(let py=y0;py<=y1;py+=10) x.lineTo(Math.min(i*pw+pw-1, Math.max(i*pw+1, gx+Math.sin(py*0.008+ph)*3)), py); x.stroke(); }
            if(rnd()<0.2){ const kx=i*pw+pw*(0.3+rnd()*0.4), ky=y0+(y1-y0)*rnd(); x.fillStyle='rgba(80,48,22,0.22)'; x.beginPath(); x.ellipse(kx, ky, pw*0.07, pw*0.16, 0, 0, 7); x.fill(); }
            x.fillStyle='rgba(45,28,14,0.3)'; x.fillRect(i*pw, y0, pw, 1.4); y+=L; }
          x.fillStyle='rgba(45,28,14,0.26)'; x.fillRect(i*pw, 0, 1.4, H); }
        grain(x, W, H, 0.035); }
      else if(k==='marble'){ cloud(60, 60, 260, 0.03, 0.07);
        for(let v=0;v<9;v++){ let px=rnd()*W, py=rnd()*H, ang=rnd()*6.283; const w0=0.8+rnd()*2.2, a0=0.12+rnd()*0.2;
          for(let s=0;s<150;s++){ const nx=px+Math.cos(ang)*8, ny=py+Math.sin(ang)*8; ang+=(rnd()-0.5)*0.4; x.strokeStyle=`rgba(120,100,80,${a0*(0.6+0.4*Math.sin(s*0.2))})`; x.lineWidth=w0*(0.5+rnd());
            for(const ox of [-W, 0, W]) for(const oy of [-H, 0, H]){ x.beginPath(); x.moveTo(px+ox, py+oy); x.lineTo(nx+ox, ny+oy); x.stroke(); } px=nx; py=ny; } }
        x.strokeStyle='rgba(120,105,90,0.35)'; x.lineWidth=1.4; for(let i=0;i<=3;i++){ x.beginPath(); x.moveTo(i*W/3, 0); x.lineTo(i*W/3, H); x.stroke(); x.beginPath(); x.moveTo(0, i*H/3); x.lineTo(W, i*H/3); x.stroke(); }
        grain(x, W, H, 0.02); }
      else if(k==='tile'){ cloud(40, 80, 220, 0.025, 0.05);
        x.strokeStyle='rgba(110,98,84,0.45)'; x.lineWidth=1.6; for(let i=0;i<=3;i++){ x.beginPath(); x.moveTo(i*W/3, 0); x.lineTo(i*W/3, H); x.stroke(); }
        for(let j=0;j<=1;j++){ for(let i=0;i<3;i++){ const y=(j+(i%2)*0.5)*H/1.5; x.beginPath(); x.moveTo(i*W/3, y%H); x.lineTo((i+1)*W/3, y%H); x.stroke(); } }
        grain(x, W, H, 0.03); }
      else { cloud(120, 40, 200, 0.03, 0.08); for(let i=0;i<5000;i++){ x.fillStyle=rnd()<0.5 ? 'rgba(70,60,50,0.18)' : 'rgba(255,255,250,0.2)'; x.fillRect(rnd()*W, rnd()*H, 1+rnd()*1.5, 1+rnd()*1.5); } grain(x, W, H, 0.05, 0.02); }
    }, true); }
  const FLOOR_R={ oak:0.5, marble:0.2, tile:0.42, cement:0.72 };
  // a wall's soft plaster: limewash clouds a little lighter and darker than its paint, the same drawing its relief
  function plasterTex(){ return tex('plaster', 512, 512, (x, W, H)=>{ x.fillStyle='#eeeeee'; x.fillRect(0, 0, W, H);
    for(let i=0;i<90;i++){ const cx=rnd()*W, cy=rnd()*H, r=60+rnd()*160, a=0.015+rnd()*0.03, lt=rnd()<0.5;
      for(const ox of [-W, 0, W]) for(const oy of [-H, 0, H]){ const g=x.createRadialGradient(cx+ox, cy+oy, 0, cx+ox, cy+oy, r); g.addColorStop(0, lt ? `rgba(255,255,255,${a})` : `rgba(0,0,0,${a})`); g.addColorStop(1, 'rgba(0,0,0,0)'); x.fillStyle=g; x.fillRect(cx+ox-r, cy+oy-r, 2*r, 2*r); } }
    grain(x, W, H, 0.015); }, true); }
  function plaster(hex, len, hgt){ const kx=Math.max(0.2, len/7), ky=Math.max(0.2, hgt/7), k=`plaster:${hex}:${kx.toFixed(1)}:${ky.toFixed(1)}`; if(MATS.has(k)) return MATS.get(k);
    const t=rep(plasterTex(), kx, ky), m=mat(k, { color:hex, map:t, bumpMap:t, bumpScale:0.02, roughness:0.95 }); m.userData.look='wall'; return m; }
  // a model's own material in the look's colour (its fabric, its wood): a copy, the model's own kept for every other room
  function tinted(m, hex, wood){ const k='tint:'+m.uuid+':'+hex; if(MATS.has(k)) return MATS.get(k);
    const t=own(m.clone()); t.color=lin(hex); t.userData=Object.assign({}, m.userData, { style:true, lin:true, gltf:true });
    if(wood){ t.map=null; t.roughness=Math.min(t.roughness, 0.6); } MATS.set(k, t); return t; }
  // a model's fabric and wood take the look's (its material's name says which: '#hex|fabric|1|linen', '#hex|satin|1|wood');
  // the fabric used most is the look's main one, any other its second
  function tintPiece(g, RM){
    // the piece as drawn (a swapped piece's hidden original is not counted: its own fabric once outnumbered the new one's,
    // so a Classic sofa took the second colour); leather is upholstery as fabric is
    const cloth=m=>{ const nm=String(m.name||'').split('|'); return nm[1]==='fabric' || nm[3]==='leather'; };
    const each=f=>g.traverseVisible(o=>{ if(o.isMesh && o.material && !Array.isArray(o.material) && !(o.userData && o.userData.styling)) f(o, o.material); });
    // the main fabric is the one that covers most (a Chesterfield's buttons are many meshes and little cloth)
    const count=new Map(), sz=new THREE.Vector3(); each((o, m)=>{ if(!cloth(m)) return; new THREE.Box3().setFromObject(o).getSize(sz); count.set(m, (count.get(m)||0)+sz.x*sz.y+sz.y*sz.z+sz.z*sz.x); });
    const main=[...count.entries()].sort((a, b)=>b[1]-a[1])[0];
    each((o, m)=>{ const to=cloth(m) && RM.fabric ? RM.fabric[main && m===main[0] ? 0 : 1] : String(m.name||'').split('|')[3]==='wood' && RM.wood ? RM.wood : null;
      if(to) o.material=tinted(m, to, !cloth(m)); }); }
  // the catalogue piece a look names, by its name, among those this canvas has
  function pieceFor(re){ if(!re || typeof SKUS==='undefined') return null; const F=(window.HL_CATALOGUE && HL_CATALOGUE.furniture)||[];
    const f=F.find(x=>re.test(x.name||'') && SKUS[x.id]); return f ? f.id : null; }
  // a piece drawn as the look's: its own model hidden, the look's in its place (its back where the other's was), once
  // the model is here (fetched the first time, then the room drawn again)
  const WAIT=new Set();
  // (K, the catalogue piece: S is the look's own state, whose pick draws the room again once the model is in)
  function swapPiece(F, id, R, back){
    const K=SKUS[id]; if(!K) return false; if(F.g.userData.node && F.g.userData.node.getAttr('skuId')===id) return true;
    if(!K.proto){ if(K.lazy && !WAIT.has(id) && typeof needModels==='function'){ WAIT.add(id); needModels([id]).then(()=>{ if(SKUS[id].proto && lookId() && !away()) set(S.pick); }).catch(()=>{}); } return false; }
    const u=typeof FT_PER_UNIT==='number' ? FT_PER_UNIT : 1, obj=K.proto.clone(true); obj.scale.set(K.unitX||K.unit||u, K.unitY||K.unit||u, K.unitZ||K.unit||u);
    obj.traverse(o=>{ if(o.isMesh){ o.castShadow=true; o.receiveShadow=true; } });
    const bb=new THREE.Box3().setFromObject(obj), c=bb.getCenter(new THREE.Vector3()), w=bb.max.x-bb.min.x, d=bb.max.z-bb.min.z, shift=back ? (d-F.hd*2)/2 : 0;
    if(![[-1, -1], [1, -1], [-1, 1], [1, 1]].every(([sx, sz])=>{ const q=F.P(sx*w/2, sz*d/2+shift); return inRoom(R, q.x, q.z, 0.1); })) return false;   // it fits the room where the other stood
    obj.position.set(-c.x, -bb.min.y, -c.z+shift); obj.userData.lookPiece=id;
    F.g.children.forEach(ch=>{ if(!(ch.userData && ch.userData.styling)) ch.visible=false; }); F.g.add(obj); return true; }
  // a warm light where a lamp or a lantern glows (a few: every light costs the whole frame)
  function bulb(p, x, y, z, i, reach){ if(!S.lit || S.lit.n>=4) return; S.lit.n++; const L=new THREE.PointLight(0xffc98c, i, reach||16, 2); L.position.set(x, y, z); L.userData.styling='look'; p.add(L); }
  // the wardrobe style each look puts on the bedrooms (catalogue wardrobe styles; the Simple look keeps the design's own)
  const WARD={ 'japandi-in':'ws_w_tinge_of_earth', 'classic-in':'ws_w_cream_wood_grain', 'modern-in':'ws_w_floral_escape', 'minimal-in':'ws_w_grand_millennial_ash' };
  function wardrobeLook(scene, R, ws){
    const st=window.SCStyles && SCStyles.get && SCStyles.get(ws); if(!st || typeof FINISHES==='undefined' || !window.HL_shutterMat) return;
    if(SCStyles.register) try{ SCStyles.register(st); }catch(e){}
    const matFor=role=>{ const k=`ks:${ws}:${role}`; return FINISHES[k] ? HL_shutterMat(k, FINISHES[k]) : null; };
    const shut=matFor('shutter'), loft=matFor('loft') || shut, second=matFor('second'); if(!shut) return;
    const inside=(x, z)=>x>R.x && x<R.x+R.w && z>R.z && z<R.z+R.h;
    scene.children.forEach(g=>{ const n=g.userData.node; if(!g.isGroup || !n || !n.hasName || !n.hasName('modular') || g.visible===false) return;
      const d=(typeof MODULES!=='undefined' && MODULES[n.getAttr('modType')])||{}, role=((d.hl||{}).role||'')+' '+(d.n||'');
      if(!/wardrobe|loft|sliding/i.test(role) || /table|tv|dresser|study/i.test(role)) return;
      // a finish a person picked stays as picked (PD, 14 Dec 2026, Irish Cream put on a whole wardrobe wall from its schedule:
      // "I'm trying to apply the finish ... to all of the wardrobe ... but it's not applying"): the look paints only the design's own
      if(n.getAttr('finishBy')==='hand') return;
      const c=new THREE.Box3().setFromObject(g).getCenter(new THREE.Vector3()); if(!inside(c.x, c.z)) return;
      // a filler beside the doors in the doors' shade, a loft's side panel or top filler in the loft's: one even face to the
      // ceiling (PD, 13 Dec 2026: "completely uniform in surface"; the look's second shade on a 50 mm filler read as a wood
      // stripe between white doors)
      const m=/loft/i.test(role) ? loft : shut;
      // a front shows its finish (fin), or is a door leaf a unit builder tagged (userData.front) with a shade of its own
      g.traverse(o=>{ if(!o.isMesh || !o.material || Array.isArray(o.material) || o.material.userData.back || o.material.transparent || o.material.metalness>0.5) return;
        if(o.material.userData.fin || (o.userData.front && o.material.map)) o.material=m; }); });
    // the strip the 3D draws over a loft to the ceiling (js/view3d.js) in the loft's shade too
    scene.children.forEach(o=>{ if(o.isMesh && o.userData.loftFiller){ const c=new THREE.Box3().setFromObject(o).getCenter(new THREE.Vector3()); if(inside(c.x, c.z)) o.material=loft; } });
  }
  function roomLook(scene, R, RM){
    const inside=(x, z)=>x>R.x && x<R.x+R.w && z>R.z && z<R.z+R.h, H=(typeof WALL_H==='number' ? WALL_H : 9);
    const centre=o=>new THREE.Box3().setFromObject(o).getCenter(new THREE.Vector3());
    // the floor, the walls (the room's half of each, a feature wall in its own colour), the skirting and the curtains
    // the floor stays the home's one standard light marble tile (docs/25_baseline_rules.md, PD 14 Nov 2026): a look's own floor
    // (RM.floor) is kept for when PD says otherwise, never laid
    if(RM.floor && LOOK_FLOORS) scene.children.forEach(o=>{ if(o.isMesh && o.userData.room===R.node && o.geometry.parameters && o.geometry.parameters.height===0.1){
      const m=mat(`floor:${RM.floor.kind}:${RM.floor.hex}:${R.w.toFixed(1)}x${R.h.toFixed(1)}`, { map:rep(floorTex(RM.floor), R.w/6, R.h/6), roughness:FLOOR_R[RM.floor.kind]||0.5 }); m.envMapIntensity=RM.floor.kind==='marble' ? 0.5 : 0.3;
      if(RM.floor.kind==='marble'){ m.envMapIntensity=0.35; m.roughness=0.3; } m.userData.look='floor'; o.material=m; } });   // the look's own (js/look3d.js's polish turned a warm marble white)
    // every piece of the room's walls, the strips over its doors and windows and the corners' faces too (js/view3d.js faces),
    // found by the room the 3D gave it when it made it, never by where it stands: a corner's face runs half a wall past the
    // room's outline, so a test of its centre left it in neither room and in the bare paint under the look (PD, 14 Dec 2026,
    // a green strip down the corner of the living room's wall by the passage: "I think our layout foundations themselves
    // are broken. That's why it keeps breaking every time"). The look's own panels (styling) are left as the look made them
    const panels=(scene.userData.faces||scene.userData.walls||[]).filter(o=>o.isMesh && o.userData.room===R.node && !o.userData.styling && o.geometry.parameters);
    let featured=false; panels.forEach(o=>{ const p=o.geometry.parameters, f=RM.feature && o.userData.paint==='accent'; if(f) featured=true;
      o.material=plaster(f ? RM.feature : RM.walls, Math.max(p.width, p.depth), p.height); });
    // a beam the plan has over this room (js/structure.js): the look's ceiling, as the walk's ceilings are below
    if(RM.ceiling) scene.traverse(o=>{ if(o.isMesh && o.userData.beam && o.userData.room===R.node) o.material=mat('ceil:'+RM.ceiling, { color:RM.ceiling, emissive:shade(RM.ceiling, 0.42), emissiveIntensity:1, roughness:0.96 }); });
    scene.traverse(o=>{ if(!o.isMesh || !o.material || Array.isArray(o.material) || o.userData.styling) return; const m=o.material, hx=m.color && m.color.getHex();
      if(hx===0xc4b394 && m.roughness===0.34 && RM.skirting){ if(inside(...(c=>[c.x, c.z])(centre(o)))) o.material=plainC(RM.skirting, 0.5); return; }   // js/real3d.js's skirting
      if(hx===0x8c8172 && m.roughness===0.97 && RM.curtain){ if(inside(...(c=>[c.x, c.z])(centre(o)))) o.material=mat('curtain:'+RM.curtain, { color:RM.curtain, roughness:0.96, side:THREE.DoubleSide }); return; }
      if(hx===0xdcd2c2 && m.transparent && RM.sheer){ if(inside(...(c=>[c.x, c.z])(centre(o)))) o.material=mat('sheer:'+RM.sheer, { color:RM.sheer, roughness:0.95, transparent:true, opacity:0.5, side:THREE.DoubleSide, depthWrite:false }); } });
    // the units' fronts in the look's catalogue shade
    const fin=RM.units && typeof FINISHES!=='undefined' && FINISHES[RM.units] && window.HL_shutterMat ? HL_shutterMat(RM.units, FINISHES[RM.units]) : null;
    const mine=[]; scene.children.forEach(g=>{ const n=g.userData.node; if(!g.isGroup || !n || !n.getAttr || g.visible===false) return; const c=centre(g); if(inside(c.x, c.z)) mine.push(g); });
    try{ const tw=tvWall(scene, R, RM, mine); if(tw) (scene.userData.lookTv=scene.userData.lookTv||[]).push(tw); }catch(e){ console.warn('[style3d] tv wall', e); }
    if(fin) mine.filter(g=>g.userData.node.hasName && g.userData.node.hasName('modular') && g.visible!==false).forEach(g=>g.traverse(o=>{ if(o.isMesh && o.material && !Array.isArray(o.material) && o.material.userData.fin && !o.material.userData.back) o.material=fin; }));
    // the pieces: the sofa (the widest), the lounge chairs and the centre tables as the look's, then every piece in its colours
    const frames=mine.map(g=>{ const k=kindOf(g.userData.node); if(!k) return null; const F=frameOf(g); if(F) F.kind=k; return F; }).filter(Boolean);
    const sofa=frames.filter(F=>F.kind==='sofa').sort((a, b)=>b.hw-a.hw)[0], v3s=!!(window.SCV3Sofas && SCV3Sofas.on), sid=v3s ? null : pieceFor(RM.sofa), cid=v3s ? null : pieceFor(RM.chair),   // V3's sofas stay as placed (PD, 15 Dec 2026)
      tid=pieceFor(RM.coffee);
    if(sofa && sid) swapPiece(sofa, sid, R, true);
    if(cid) frames.filter(F=>F.kind==='chair').forEach(F=>swapPiece(F, cid, R, true));
    if(tid) frames.filter(F=>F.kind==='coffee').forEach(F=>swapPiece(F, tid, R, false));
    if(RM.fabric || RM.wood) mine.filter(g=>!(g.userData.node.hasName && g.userData.node.hasName('modular'))).forEach(g=>tintPiece(g, RM));
    // a look with a feature wall and a room with no accent of its own: the whole wall behind the sofa in it
    if(RM.feature && !featured && sofa){ const b=sofa.P(0, -sofa.hd-0.4), at=new THREE.Vector3(b.x, 3, b.z);
      const near=panels.map(o=>({ o, d:new THREE.Box3().setFromObject(o).distanceToPoint(at) })).sort((x, y)=>x.d-y.d)[0];
      if(near && near.d<1.5){ const B=new THREE.Box3().setFromObject(near.o), alongZ=(B.max.x-B.min.x)<(B.max.z-B.min.z), c=alongZ ? (B.min.x+B.max.x)/2 : (B.min.z+B.max.z)/2;
        panels.forEach(o=>{ const Q=new THREE.Box3().setFromObject(o), thin=alongZ ? (Q.max.x-Q.min.x)<(Q.max.z-Q.min.z) : (Q.max.z-Q.min.z)<(Q.max.x-Q.min.x), m=alongZ ? (Q.min.x+Q.max.x)/2 : (Q.min.z+Q.max.z)/2;
          if(thin && Math.abs(m-c)<0.3){ const p=o.geometry.parameters; o.material=plaster(RM.feature, Math.max(p.width, p.depth), p.height); } }); } }
    // the fans give way to the look's pendant over the seating (and js/style3d.js's over the dining table, below)
    if(RM.pendant){ let at=null; mine.forEach(g=>{ const id=String(g.userData.node.getAttr('skuId')||''), fx=window.HL_FIXTURE && HL_FIXTURE(id); if(!fx || fx.role!=='ceilingFan') return; g.visible=false; });
      const table=frames.find(F=>F.kind==='coffee'); if(table) at=table.c; else if(sofa) at=sofa.P(0, sofa.hd+2.5);
      if(at){ const lp=new THREE.Group(); lp.userData.styling='look'; lp.userData.room=R.node; scene.add(lp); pendant(lp, RM.pendant, at.x, at.z, RM.pendant==='paper' ? 6.3 : 6.4, H); } }
  }
  /* ---------------- the kitchen in the look (PD, 10 Dec 2026) ----------------
     PD: "Let's do kitchens now. They're the most complex. Just be mindful of what you see ... from the images in the
     pinterest" (his searches: indian kitchens modern, indian kitchens simple). What those kitchens share, and so what a look
     makes of the design's kitchen, its units, their sizes and places kept:
       two tones   the base units in a wood or a deep colour, the wall units and lofts light (an ivory, a sand, a pale ash),
                   the tall units with the base or in a third wood (KIT[...].base, wall, tall: catalogue shades)
       the counter a pale quartz run up the wall as the backsplash (modern, minimal), a pale quartz under greige finger
                   tiles (japandi), or a beige granite under blue and cream encaustic (classic) or plain ivory squares with
                   a printed band and a patterned panel behind the hob (simple)
       the pulls   the gola profile or the handles in brushed steel or brass, or in the base's own tone (never black by default: PD, 11 Dec 2026) (handleless); the plinth in
                   the base's shade
       the light   a warm line under every wall unit washing the backsplash and the counter, and along the plinth in the
                   modern kitchen (none in the simple one)
       the rest    open wood shelves, lit, where a wall over a counter has no wall unit; a utensil rail beside the hob (steel
                   in the simple kitchen, brass in the classic); the walls in the look's paint
     Drawn, not priced, as the living room is: the design, its shades and its quote keep their own. */
  const KIT={
    'japandi-in':{ base:'fl:cfs-mpw-mt-i-d15', wall:'fl:cfs-pu-18-matt-t-1015', tall:'fl:cfs-mpw-mt-i-d15', stone:{ kind:'quartz', hex:'#e2d9c8' }, splash:{ kind:'style', style:'ks_dark_phoenix' }, pulls:'tone', plinth:'base', led:true, shelf:'#b88a5a', jars:'stoneware', uppers:'budget', glass:{ at:'ends', kind:'fluted', metal:'champagne' }, sink:'quartz', hood:{ kind:'box', fin:'steel' }, inner:'#b88a5a' },   // Artisan Oak, Light Ivory, greige finger tiles
    'classic-in':{ base:'fl:cfs-mpq-mt-i-lfg', wall:'fl:cfs-pu-18-matt-t-1015', tall:'fl:cfs-mpq-mt-i-lfg', stone:{ kind:'granite', hex:'#b9a88e' }, splash:{ kind:'style', style:'ks_burnt_umber' }, pulls:'brass', plinth:'base', led:true, rail:'brass', shelf:'#5a3523', jars:'brass', uppers:'budget', glass:{ at:'hood', kind:'clear', metal:'champagne' }, sink:'steel', hood:{ kind:'curved', fin:'chrome' }, inner:'#7a4a2c' },   // Tectona Teak, Light Ivory, a beige granite, blue and cream encaustic
    'modern-in':{ base:'fl:cfs-pu-18-matt-t-190-30-20', wall:'fl:laminate-sand', tall:'fl:cfs-mpq-mt-i-lfg', stone:{ kind:'quartz', hex:'#e6dfd2', vein:true }, splash:{ kind:'slab' }, pulls:'brass', plinth:'base', led:true, toe:true, shelf:'#5f4233', jars:'glass', uppers:'budget', glass:{ at:'hood', kind:'tinted', metal:'bronze' }, sink:'quartz', hood:{ kind:'inclined', fin:'chrome' }, inner:'#5f4233' },   // Stockade Green, Sand, Urban Walnut talls, a veined quartz up the wall
    'minimal-in':{ base:'fl:cfs-pu-18-matt-t-150-80-20', wall:'ks:ws_w_grand_millennial_ash:shutter', tall:'ks:ws_w_grand_millennial_ash:shutter', stone:{ kind:'quartz', hex:'#d8d2c6' }, splash:{ kind:'slab' }, pulls:'tone', plinth:'base', led:true, shelf:'#c6a57b', jars:'stoneware', uppers:'wall', glass:{ at:'none', kind:'frosted', metal:'champagne' }, sink:'steel', hood:{ kind:'box', fin:'chrome' }, inner:'#c6a57b' },   // Pastel Mint, pale ash, greige quartz, handleless
    'simple-in':{ base:'fl:laminate-sand', wall:'fl:cfs-mpq-mt-i-q48', tall:'fl:cfs-mpq-mt-i-q48', stone:{ kind:'granite', hex:'#a39d94' }, splash:{ kind:'tile', hex:'#e4d6bb', band:'#8a2a24', panel:'ks_burnt_umber' }, pulls:'steel', plinth:null, led:false, rail:'steel', shelf:'#8a5a36', jars:'steel', uppers:'budget', glass:{ at:'row', kind:'frosted', metal:'silver' }, sink:'steel', hood:{ kind:'pyramid', fin:'chrome' }, inner:'#8a5a36' },   // Sand laminate, Natural Teak, a grey granite, ivory tiles
  };
  // a counter's stone, four feet to a drawing and seamless: granite a dark ground flecked with mica, quartz and feldspar; a
  // quartz a fine even grain and a few soft clouds, and with vein a few long grey veins (a Calacatta quartz)
  function stoneTex(st){ return tex(`kstone:${st.kind}:${st.hex}:${st.vein ? 1 : 0}`, 1024, 1024, (x, W, H)=>{ x.fillStyle=st.hex; x.fillRect(0, 0, W, H);
    const wrap=f=>{ for(const ox of [-W, 0, W]) for(const oy of [-H, 0, H]) f(ox, oy); };
    if(st.kind==='granite'){ for(let i=0;i<30000;i++){ const r=rnd(), a=(0.3+rnd()*0.6).toFixed(2), sz=0.8+rnd()*2.6;
        x.fillStyle=r<0.45 ? `rgba(78,74,70,${a})` : r<0.75 ? `rgba(128,122,114,${a})` : r<0.93 ? `rgba(12,11,10,${a})` : `rgba(196,168,118,${a})`; x.fillRect(rnd()*W, rnd()*H, sz, sz*(0.5+rnd())); } return; }
    for(let i=0;i<40;i++){ const cx=rnd()*W, cy=rnd()*H, r=80+rnd()*220, a=(0.02+rnd()*0.04).toFixed(3), lt=rnd()<0.5;
      wrap((ox, oy)=>{ const g=x.createRadialGradient(cx+ox, cy+oy, 0, cx+ox, cy+oy, r); g.addColorStop(0, lt ? `rgba(255,253,248,${a})` : `rgba(120,105,90,${a})`); g.addColorStop(1, 'rgba(0,0,0,0)'); x.fillStyle=g; x.fillRect(cx+ox-r, cy+oy-r, 2*r, 2*r); }); }
    for(let i=0;i<9000;i++){ x.fillStyle=rnd()<0.5 ? 'rgba(255,255,255,0.18)' : 'rgba(110,98,86,0.12)'; x.fillRect(rnd()*W, rnd()*H, 1.2, 1.2); }
    if(st.vein) for(let v=0;v<5;v++){ let px=rnd()*W, py=rnd()*H, ang=rnd()*Math.PI; const w0=0.8+rnd()*2.2, a0=0.18+rnd()*0.22; x.lineCap='round';
      for(let s2=0;s2<140;s2++){ const nx=px+Math.cos(ang)*10, ny=py+Math.sin(ang)*10; ang+=(rnd()-0.5)*0.28; x.strokeStyle=`rgba(128,118,108,${(a0*(0.55+0.45*Math.sin(s2*0.17))).toFixed(3)})`; x.lineWidth=w0*(0.6+rnd()*0.8);
        wrap((ox, oy)=>{ x.beginPath(); x.moveTo(px+ox, py+oy); x.lineTo(nx+ox, ny+oy); x.stroke(); }); px=((nx%W)+W)%W; py=((ny%H)+H)%H; } }
  }, true); }
  // the stone's repeat on a counter piece: the canvas draws a counter's top in the room's own units (its texture
  // coordinates run with the floor, js/view3d.js), not 0 to 1 across the piece, so the repeat comes from its coordinates,
  // the stone four feet to a drawing whatever the piece's size (it was by the piece's size, and a long or a thin piece's
  // grain was squeezed: 11 Dec 2026)
  function topRep(o){ const g=o.geometry, uv=g && g.attributes.uv, P=g && g.attributes.position, N=g && g.attributes.normal; if(!uv || !N) return null; const t=[];
    for(let i=0;i<uv.count && t.length<4;i++) if(N.getY(i)>0.9) t.push(i); if(t.length<3) return null; let du=0, dv=0;
    for(const i of t) for(const j of t){ const dx=Math.abs(P.getX(i)-P.getX(j)), dz=Math.abs(P.getZ(i)-P.getZ(j)), d=Math.max(dx, dz); if(d<1e-3 || Math.min(dx, dz)>1e-4) continue;
      du=Math.max(du, Math.abs(uv.getX(i)-uv.getX(j))/d); dv=Math.max(dv, Math.abs(uv.getY(i)-uv.getY(j))/d); }
    const sc=o.getWorldScale ? o.getWorldScale(new THREE.Vector3()) : { x:1 }; return du>1e-6 && dv>1e-6 ? [sc.x/(4*du), sc.x/(4*dv)] : null; }
  function stoneM(st, kx, ky){ const k=`kstoneM:${st.kind}:${st.hex}:${st.vein ? 1 : 0}:${kx.toFixed(2)}:${ky.toFixed(2)}`; if(MATS.has(k)) return MATS.get(k);
    const m=mat(k, { map:rep(stoneTex(st), kx, ky), roughness:st.kind==='granite' ? 0.2 : 0.28, metalness:0.02 }); m.envMapIntensity=0.45; return m; }
  // the simple kitchen's tiles: 300 mm glazed squares, a drawing two by two; its printed band, 75 mm by 600
  function tileTex(hex){ return tex('ktile:'+hex, 512, 512, (x, W, H)=>{ const n=2, s=W/n; x.fillStyle='#b9b0a2'; x.fillRect(0, 0, W, H);
    for(let i=0;i<n;i++) for(let j=0;j<n;j++){ const X=i*s+2, Y=j*s+2, w=s-4, k=(rnd()-0.5)*0.05, c=new THREE.Color(hex).offsetHSL(0, 0, k); x.fillStyle='#'+c.getHexString(); x.fillRect(X, Y, w, w);
      const g=x.createLinearGradient(X, Y, X+w, Y+w); g.addColorStop(0, 'rgba(255,255,255,0.16)'); g.addColorStop(0.5, 'rgba(255,255,255,0)'); g.addColorStop(1, 'rgba(0,0,0,0.05)'); x.fillStyle=g; x.fillRect(X, Y, w, w); } }, true); }
  function bandTex(hex, on){ return tex(`kband:${hex}:${on}`, 512, 64, (x, W, H)=>{ x.fillStyle=hex; x.fillRect(0, 0, W, H); x.fillStyle=on; x.fillRect(0, 0, W, 6); x.fillRect(0, H-6, W, 6);
    for(let i=0;i<4;i++){ const cx=i*W/4+W/8, cy=H/2; x.fillStyle=on; x.beginPath(); for(let k=0;k<8;k++){ const a=k*Math.PI/4, r=k%2 ? 8 : 20; x.lineTo(cx+Math.cos(a)*r, cy+Math.sin(a)*r*0.85); } x.closePath(); x.fill();
      x.fillStyle='#d9a43a'; x.beginPath(); x.arc(cx, cy, 5, 0, Math.PI*2); x.fill(); x.fillStyle=on; x.beginPath(); x.arc(i*W/4, cy, 5, 0, Math.PI*2); x.fill(); } }, true); }
  // a backsplash's face in the look: the counter's stone up the wall, the simple squares, or a kitchen style's tile drawn to
  // its true size (js/kitchen_styles.js dadoMat)
  function splashFor(KM, len, h, which){ const s=which ? { kind:'style', style:which } : KM.splash, k=`ksplash:${s.kind}:${s.style||s.hex||''}:${len.toFixed(2)}:${h.toFixed(2)}`; if(MATS.has(k)) return MATS.get(k);
    if(s.kind==='slab') return stoneM(KM.stone, len/4, h/4);
    if(s.kind==='tile'){ const T=600/MMF, m=mat(k, { map:rep(tileTex(s.hex), len/T, h/T), roughness:0.16 }); m.envMapIntensity=0.7; return m; }
    if(s.kind==='style' && window.SCStyles && SCStyles.dadoMat){ const b=SCStyles.dadoMat(null, s.style); if(!b || !b.map) return null;
      const m=own(b.clone()); m.map=own(b.map.clone()); m.map.repeat.set(len/(b.userData.tileX||1), h/(b.userData.tileY||1)); m.map.needsUpdate=true; m.userData=Object.assign({}, b.userData, { style:true, lin:true }); MATS.set(k, m); return m; }
    return null; }
  // glass jars of dal, rice and masala with wooden lids
  // the look's jars on an open shelf or in a niche (js/props3d.js), and the canisters' colour beside them
  const SHELF_JARS={ glass:['glass-jars', 'apothecary', 'charcoal'], steel:['steel-dabba', 'trio', 'mustard'], brass:['brass-vessels', 'set', 'terracotta'], stoneware:['stoneware-canisters', 'oat', 'sage'] };
  function glassJars(p, x, z, y){ if(placeProp(p, 'glass-jars', 'pulses', x, z, y)) return; [['#e9c46a', 0.5], ['#c2562f', 0.42], ['#d8cfb8', 0.36]].forEach(([fill, h], i)=>{ const px=x-0.3+i*0.3;
    mesh(lathe([[0.001, 0], [0.12, 0], [0.12, h], [0.001, h]], 24), mat('jarglass', { color:'#dfe8e6', roughness:0.05, transparent:true, opacity:0.28 }), p, px, y, z);
    mesh(lathe([[0.001, 0.01], [0.105, 0.01], [0.105, h*0.7], [0.001, h*0.7]], 20), plainC(fill, 0.85), p, px, y, z);
    mesh(lathe([[0.001, h], [0.125, h], [0.125, h+0.05], [0.001, h+0.06]], 20), woodM('#9a7048'), p, px, y, z); }); }
  // a utensil rail on the backsplash: a rod on two posts, ladles, a spatula and a strainer hanging from it (in p's frame, the
  // wall's face at z)
  function rail(p, x, y, z, metal){ const M=metal==='brass' ? BRASS() : STEEL(), L=1.9;
    const rod=mesh(own(new THREE.CylinderGeometry(0.022, 0.022, L, 12)), M, p, x, y, z+0.13); rod.rotation.z=Math.PI/2;
    [-1, 1].forEach(sd=>{ const b=mesh(own(new THREE.CylinderGeometry(0.02, 0.02, 0.13, 10)), M, p, x+sd*L*0.48, y, z+0.065); b.rotation.x=Math.PI/2; });
    for(let i=0;i<5;i++){ const lx=x-L/2+0.3+i*0.33, kind=i%3, hl=0.55+(i%2)*0.12, y1=y-0.07-hl;
      mesh(own(new THREE.TorusGeometry(0.035, 0.008, 6, 12)), M, p, lx, y-0.035, z+0.13);
      mesh(own(new THREE.BoxGeometry(0.035, hl, 0.012)), M, p, lx, y-0.07-hl/2, z+0.13);
      if(kind===0){ const b=mesh(own(new THREE.SphereGeometry(0.1, 16, 8, 0, Math.PI*2, Math.PI/2, Math.PI/2)), M, p, lx, y1, z+0.15); b.material=M; }
      else if(kind===1) mesh(own(new THREE.BoxGeometry(0.16, 0.2, 0.015)), M, p, lx, y1-0.08, z+0.13);
      else { const h=mesh(own(new THREE.SphereGeometry(0.075, 12, 8)), M, p, lx, y1-0.04, z+0.13); h.scale.z=0.35; } } }
  /* ---------------- the kitchen as it is built (PD, 10 Dec 2026) ----------------
     PD, on the first kitchens: "Our kitchens are very basic right now. Plus, the shutter frames, everything is so off. The
     fillers are off ... See how tiny the fillers are ... what's happening in the space above the chimney. Can we keep it
     open? ... what if somebody doesn't want to do the lofts? What if somebody just does wall cabinets? What if there are
     some cabinets with tinted, frosted, or plain glass and aluminium shutters? ... The sink can be the silent, detailed
     stainless steel sink ... or it could be a quartz one ... learn exactly how to construct the most elegant kitchen in a
     person's given budget. If there are items that don't exist in the catalogue, you should find ways to make sure that
     they exist now". What the kitchens on his boards do, and so what a look does with the design's kitchen:
       the joints   3 to 5 mm between fronts, read as a line of shadow: the carcass seen through a joint takes the front's
                    shade in shadow, never the white of the board's edge (that was the frame round every front); the
                    underside of a wall unit is laminated in its shade, as it is seen from below
       the fillers  a filler is a front: flush, in the fronts' shade, as thin as the wall allows (the design's are 32 mm)
       the uppers   to the ceiling in two tiers, or wall units only with the wall over them painted (the upper tier and the
                    tall units' lofts come out of the quote), by the budget: two tiers while the kitchen's woodwork after
                    the offer is within its share of the budget, else the wall units only (KIT[...].uppers, the menu)
       the hood     nothing over it (PD, 6 Dec 2026): the backsplash carried up behind it to the uppers' top line where the
                    wall is solid, so the hood stands in a panel of the stone or the tile between the wall units
       the glass    slim aluminium frames (20 mm) in the look's metal, the glass clear, tinted, fluted or frosted, lit
                    inside, wood behind: beside the hood, at the runs' ends or the whole lower row, each the catalogue's
                    aluminium glass unit at its size (GOLA-W2AGS, W1AGS, GOLA-WLC2AGS) in place of the design's
       the sink     a square satin steel bowl under the stone (Futura's Dura square series) or a grey quartz sink on it
                    (Franke's Tectonite), with a pull-down tap; each the largest of its kind the sink unit takes
       the chimney  whole (PD, 11 Dec 2026: "This chimney that we have ending here needs to be a complete pipe at the top
                    ... find a chimney model from the catalogue which is complete, or we build a new one ... three or four
                    different types of chimneys that are typically available"): every chimney model in the catalogue (V2's,
                    about 200) is the hood with a stub of its stack, so the stack is drawn whole, its cover in two telescopic
                    lengths from the hood to the ceiling (or a false ceiling over it), as the makers ship it; the hood as
                    designed (its stack made whole) or one of the kinds sold most: inclined glass (filterless, auto clean),
                    a straight box, a pyramid (baffle) or curved glass, in chrome or brushed steel with smoked grey glass, black only if picked (KIT[...].hood, the menu)
     Drawn as the look; each change priced against the design's own lines (SCStyle3D.kitchen()), never put in the quote. */
  const LOOK_FLOORS=false;   // the baseline's one floor in every home, so no look lays its own
  const KKEY='sc.style.kitchen', KOPT={ uppers:['budget', 'ceiling', 'wall'], glass:['none', 'hood', 'ends', 'row'], kind:['clear', 'tinted', 'fluted', 'frosted'], sink:['steel', 'quartz'], chimney:['design', 'inclined', 'box', 'pyramid', 'curved'], hoodfin:['chrome', 'steel', 'black'], niche:['end', 'none'] };
  S.kit={}; try{ S.kit=JSON.parse(localStorage.getItem(KKEY)||'{}')||{}; }catch(e){}
  const kitPick=(KM, k)=>KOPT[k].includes(S.kit[k]) ? S.kit[k] : k==='glass' ? KM.glass.at : k==='kind' ? KM.glass.kind : k==='chimney' ? KM.hood.kind : k==='hoodfin' ? KM.hood.fin : k==='niche' ? (KM.niche || (KM.led ? 'end' : 'none')) : KM[k];
  function kitSet(k, v){ if(k==='look' || v==='look') S.kit={}; else S.kit[k]=v; try{ localStorage.setItem(KKEY, JSON.stringify(S.kit)); }catch(e){}
    if(window.SC3DEdit && SC3DEdit.refresh) SC3DEdit.refresh(); else if(typeof window.refresh3DIfActive==='function') window.refresh3DIfActive(); ui(); }
  // the aluminium of a glass shutter's frame, anodised in the look's metal
  const METAL={ black:['#1d1c1b', 0.6, 0.4], bronze:['#5b4331', 0.75, 0.36], champagne:['#b49d78', 0.85, 0.3], silver:['#bfc3c7', 0.9, 0.32] };
  const aluM=k=>{ const v=METAL[k]||METAL.champagne; return mat('kalu:'+k, { color:v[0], metalness:v[1], roughness:v[2] }); };
  // the glass, as the catalogue's glass finishes are: clear, bronze tinted, fluted (reeded, 22 mm) or frosted (satin)
  const GL={ clear:{ col:'#e3ecea', op:0.14, r:0.04 }, tinted:{ col:'#4e3d2f', op:0.6, r:0.06 }, fluted:{ col:'#d9dfdc', op:0.5, r:0.14, reed:true }, frosted:{ col:'#d6d0c2', op:0.6, r:0.75 } };   // frosted a warm translucent, the wood and light behind it showing: never a white panel
  const GL_NAME={ clear:'clear', tinted:'bronze tinted', fluted:'fluted', frosted:'frosted' }, GL_FIN={ clear:'cfs-glass-clear-glass', tinted:'cfs-glass-bronze-tinted-glass', fluted:'cfs-glass-normal-fluted-glass', frosted:'cfs-glass-frosted-glass' };   // the catalogue's glass finishes
  function reedTex(){ return tex('kreed', 256, 64, (x, W, H)=>{ const n=16, w=W/n; for(let i=0;i<n;i++){ const g=x.createLinearGradient(i*w, 0, (i+1)*w, 0);
    g.addColorStop(0, '#7f8a8c'); g.addColorStop(0.35, '#fbfdfc'); g.addColorStop(0.65, '#e2e8e8'); g.addColorStop(1, '#7f8a8c'); x.fillStyle=g; x.fillRect(i*w, 0, w, H); } }, true); }
  function paneM(kind, w){ const L=GL[kind]||GL.clear, k=`kpane:${kind}:${L.reed ? w.toFixed(2) : ''}`; if(MATS.has(k)) return MATS.get(k);
    const o={ color:L.col, transparent:true, opacity:L.op, roughness:L.r, metalness:0.05, depthWrite:false }; if(L.reed) o.map=rep(reedTex(), Math.max(1, w*MMF/(16*22)), 1);
    return mat(k, o); }
  // a box in the world from a span along a face (a), up (y) and through it (t): ax is the axis the face looks along
  const span=(par, ax, a0, a1, y0, y1, t0, t1, m)=>{ const o=ax==='z' ? board(par, null, a0, a1, y0, y1, Math.min(t0, t1), Math.max(t0, t1), m) : board(par, null, Math.min(t0, t1), Math.max(t0, t1), y0, y1, a0, a1, m); if(o){ o.castShadow=o.receiveShadow=true; } return o; };
  // a glass shutter over a front's place (b, its box in the world; ax, the axis it faces along): four 20 mm aluminium
  // members 1.5 mm in from its edges (a 3 mm joint between two) and the pane between them
  // drawn by the glass library (js/glass3d.js) where it is loaded: real glass that tints, blurs or breaks into strips what
  // is behind it, in a slim anodised frame; the look's kind as the catalogue sells it (bronze tinted, clear fluted, a warm
  // satin); else as before
  const GLASS_AS={ clear:['clear', 'clear'], tinted:['tinted', 'bronze'], fluted:['fluted', 'clear'], frosted:['frosted', 'warm'] };
  function glassDoor(par, b, ax, metal, kind, s, lit){ if(window.SCGlass3D && s){ try{ const k=GLASS_AS[kind]||GLASS_AS.clear;
      const d=SCGlass3D.place(par, b, ax, s, { kind:k[0], shade:k[1], frame:'slim', metal:metal==='black' ? 'black' : (metal||'champagne'), lit:!!lit, handle:'none' });
      if(d){ d.userData.styling='look'; d.traverse(o=>{ if(o.isMesh){ o.castShadow=false; o.receiveShadow=true; } }); return d; } }catch(e){ console.warn('[style3d] glass', e); } }
    const u=ax==='x' ? 'z' : 'x', g=1.5/MMF, fw=20/MMF, a0=b.min[u]+g, a1=b.max[u]-g, y0=b.min.y+g, y1=b.max.y-g, t0=b.min[ax], t1=b.max[ax], fm=aluM(metal);
    span(par, ax, a0, a0+fw, y0, y1, t0, t1, fm); span(par, ax, a1-fw, a1, y0, y1, t0, t1, fm); span(par, ax, a0+fw, a1-fw, y0, y0+fw, t0, t1, fm); span(par, ax, a0+fw, a1-fw, y1-fw, y1, t0, t1, fm);
    const tm=(t0+t1)/2, pn=span(par, ax, a0+fw, a1-fw, y0+fw, y1-fw, tm-2/MMF, tm+2/MMF, paneM(kind, a1-a0-2*fw)); if(pn){ pn.castShadow=false; pn.renderOrder=3; } return pn; }
  // the sink in the look, in the counter's cut-out (b, the design's sink deck in the world; ax and s, the axis the sink
  // unit faces along and its sign): a square satin steel bowl under the stone, the stone closing the cut-out round it,
  // or a grey quartz sink on the stone; a pull-down tap behind the bowl in brushed steel (no black: PD, 11 Dec 2026)
  function sinkLook(par, b, ax, s, top, kind, stone){ const u=ax==='x' ? 'z' : 'x', mm=v=>v/MMF, tf=s>0 ? b.max[ax] : b.min[ax], dep=b.max[ax]-b.min[ax], T=v=>tf-s*v;
    const quartz=kind==='quartz', body=quartz ? plainC('#8f8a83', 0.6) : mat('ksteel-satin', { color:'#b9bdc1', metalness:0.85, roughness:0.42 }), ui=mm(quartz ? 40 : 30), back=mm(quartz ? 85 : 90), front=mm(quartz ? 40 : 30);
    const a0=b.min[u]+ui, a1=b.max[u]-ui, t0=T(front), t1=T(dep-back), yb=top-mm(quartz ? 210 : 220), w=mm(quartz ? 10 : 1.5);
    if(quartz){ // on the stone: a deck 8 mm thick over the cut-out and 12 mm past it, the bowl in it
      const l=mm(12), A0=b.min[u]-l, A1=b.max[u]+l, P0=T(-l), P1=T(dep+l), y1=top+mm(8);
      span(par, ax, A0, a0, top, y1, P0, P1, body); span(par, ax, a1, A1, top, y1, P0, P1, body); span(par, ax, a0, a1, top, y1, P0, t0, body); span(par, ax, a0, a1, top, y1, t1, P1, body); }
    else { // under the stone: the stone closes the cut-out to the bowl's edge
      // each piece the stone at the counter's own scale (a drawing four feet to a side)
      const y0=top-mm(20), fill=(p0, p1, q0, q1)=>{ const da=Math.abs(p1-p0)/4, dt=Math.abs(q1-q0)/4; span(par, ax, p0, p1, y0, top, q0, q1, stoneM(stone, ax==='z' ? da : dt, ax==='z' ? dt : da)); };
      fill(b.min[u], a0, b.min[ax], b.max[ax]); fill(a1, b.max[u], b.min[ax], b.max[ax]); fill(a0, a1, T(0), t0); fill(a0, a1, t1, T(dep)); }
    // the bowl: four walls and its floor, a drain in it
    span(par, ax, a0, a1, yb-w, yb, t0, t1, body); span(par, ax, a0, a0+w, yb, top, t0, t1, body); span(par, ax, a1-w, a1, yb, top, t0, t1, body);
    span(par, ax, a0, a1, yb, top, t0, T(front)-s*w, body); span(par, ax, a0, a1, yb, top, t1+s*w, t1, body);
    const am=(a0+a1)/2, tmid=(t0+t1)/2, at=(a, t, y)=>ax==='z' ? new THREE.Vector3(a, y, t) : new THREE.Vector3(t, y, a);
    const dr=mesh(own(new THREE.CylinderGeometry(mm(42), mm(42), mm(3), 28)), quartz ? STEEL() : plainC('#4c4f53', 0.4, { metalness:0.7 }), par); dr.position.copy(at(am, tmid, yb+mm(1.5)));
    // the tap: a base, a pillar 330 mm, an arc of 110 mm over the bowl and the spout down from it
    const tm=mat('ksteel-brushed', { color:'#c9ccd0', metalness:0.9, roughness:0.3 }), tt=T(dep-back/2), ph=mm(330), r=mm(110), base=quartz ? top+mm(8) : top;
    const cyl=(rd, h, a, t, y)=>{ const o=mesh(own(new THREE.CylinderGeometry(rd, rd, h, 24)), tm, par); o.position.copy(at(a, t, y)); return o; };
    cyl(mm(26), mm(16), am, tt, base+mm(8)); cyl(mm(15), ph, am, tt, base+mm(16)+ph/2);
    const arc=mesh(own(new THREE.TorusGeometry(r, mm(14), 14, 36, Math.PI)), tm, par); arc.position.copy(at(am, tt+s*r, base+mm(16)+ph)); if(ax==='z') arc.rotation.y=Math.PI/2;
    cyl(mm(17), mm(70), am, tt+2*s*r, base+mm(16)+ph-mm(35));
    const lever=mesh(own(new THREE.BoxGeometry(mm(12), mm(12), mm(80))), tm, par); lever.position.copy(at(am+mm(22), tt, base+mm(16)+ph*0.55)); if(ax==='x') lever.rotation.y=Math.PI/2; }
  // the catalogue's own unit for a code, its price at a size (ft) in no shade (a glass unit's frame and glass are its own)
  const priceAt=(code, w, h, d)=>{ const id=unitFor(code); if(!id) return null; try{ const r=n=>Math.round(n); const v=unitPrice(MODULES[id], fit(id, 'w', w*MMF)/MMF, fit(id, 'h', h*MMF)/MMF, fit(id, 'd', d*MMF)/MMF, 'premium', {}); return isFinite(v) ? { id, code, price:r(v) } : null; }catch(e){ return null; } };
  // the catalogue's sink of the look's kind: the largest that the sink unit takes (its width less 40 mm), single bowl
  function sinkFor(kind, unitW){ const pat=kind==='quartz' ? /Franke Tectonite.*Single Bowl/i : /Futura Sink Dura Single Bowl Square Series/i; let best=null;
    Object.keys(MODULES).forEach(id=>{ const d=MODULES[id]; if(d.d2!=='sink' || d.closed || !pat.test(String(d.n||''))) return; const w=(d.wFt||0)*MMF; if(!w || w>unitW-40) return;
      const p=d.price||((d.hl||{}).price)||0; if(!best || w>best.w || (w===best.w && p<best.price)) best={ id, name:String(d.n).replace(/\s*\(.*$/, ''), w:Math.round(w), price:Math.round(p) }; });
    return best; }
  // a solid from its corners and faces (each face its corners' indices, turned to face out from the solid's middle)
  function solid(V, faces){ const pos=[], c=new THREE.Vector3(); V.forEach(v=>c.add(new THREE.Vector3(...v))); c.multiplyScalar(1/V.length);
    faces.forEach(f=>{ let P=f.map(i=>new THREE.Vector3(...V[i])); const m=new THREE.Vector3(); P.forEach(q=>m.add(q)); m.multiplyScalar(1/P.length);
      if(P[1].clone().sub(P[0]).cross(P[2].clone().sub(P[0])).dot(m.sub(c))<0) P=P.reverse();
      for(let i=1;i<P.length-1;i++) pos.push(...P[0].toArray(), ...P[i].toArray(), ...P[i+1].toArray()); });
    const g=new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.computeVertexNormals(); return own(g); }
  // between two rectangles across (x) and out from the wall (z), [x0, x1, z0, z1], one at ya and one at yb: a pyramid, an inclined hood
  const FR=[[0, 1, 2, 3], [4, 5, 6, 7], [0, 1, 5, 4], [3, 2, 6, 7], [0, 3, 7, 4], [1, 2, 6, 5]];
  function frustum(p, b, t, ya, yb, m){ const V=[[b[0], ya, b[2]], [b[1], ya, b[2]], [b[1], ya, b[3]], [b[0], ya, b[3]], [t[0], yb, t[2]], [t[1], yb, t[2]], [t[1], yb, t[3]], [t[0], yb, t[3]]];
    const o=new THREE.Mesh(solid(V, FR), m); o.castShadow=o.receiveShadow=true; p.add(o); return o; }
  const HOODK={ design:'As designed', inclined:'Inclined glass', box:'Straight box', pyramid:'Pyramid', curved:'Curved glass' };
  const HOODRE={ inclined:/inclin|angul|filterless|auto ?clean/i, box:/straight|box|t[- ]?shape/i, pyramid:/pyramid/i, curved:/curv/i };
  // chrome or brushed steel with a smoked grey glass (PD, 11 Dec 2026: no black unless somebody really likes it: it makes a
  // space smaller); black only when picked
  function hoodFin(fin){ const smoke=mat('khood-glass-smoke', { color:'#9aa2a8', metalness:0.55, roughness:0.07 });   // a light smoked silver: the darker smoke read black
    if(fin==='black') return { body:plainC('#1c1c1e', 0.48, { metalness:0.45 }), glass:mat('khood-glass', { color:'#0f1012', metalness:0.55, roughness:0.07 }), visor:mat('khood-visor-b', { color:'#1d1f21', transparent:true, opacity:0.7, roughness:0.05, metalness:0.3, depthWrite:false, side:THREE.DoubleSide }) };
    const body=fin==='steel' ? mat('khood-steel', { color:'#b3b7ba', metalness:0.92, roughness:0.34 }) : mat('khood-chrome', { color:'#bfc4c9', metalness:1, roughness:0.12 });
    return { body, glass:smoke, visor:mat('khood-visor-s', { color:'#6b7277', transparent:true, opacity:0.45, roughness:0.05, metalness:0.3, depthWrite:false, side:THREE.DoubleSide }) }; }
  // a chimney of a kind in its own frame (x across, z out from the wall at z0, up from its underside at y0) and its stack whole to the
  // ceiling at yc: the hood, its lamps, then the stack's cover in two lengths, the upper 4 mm inside the lower as it slides, vents at its top.
  // The sizes are a 90 cm (or 60 cm) chimney's as the makers list them; drawn, its price the catalogue's
  function chimneyLook(p, kind, fin, W, z0, y0, yc){ const mm=v=>v/MMF, F=hoodFin(fin), x=W/2, wide=W*MMF>750;
    const box=(x0, x1, ya, yb, za, zb, m)=>board(p, null, x0, x1, ya, yb, za, zb, m), led=mat('khood-led', { color:'#ffffff', emissive:'#fff3dc', emissiveIntensity:0.9 });
    const sw=mm(wide ? 280 : 240), sd=mm(240); let top=y0, lamps=true;
    if(kind==='inclined'){ // deep at the top, the glass leaning back to the wall at the bottom, where it draws the air in (PD, 11 Dec 2026:
      // "They slant outwards as they move up"), so the head clears it at the hob: 230 mm out at the bottom, 440 at the top, 480 high
      const Db=mm(230), Dt=mm(440), Hh=mm(480), zf=y=>z0+Db+(Dt-Db)*(y-y0)/Hh;
      frustum(p, [-x, x, z0, z0+Db], [-x, x, z0, z0+Dt], y0, y0+Hh, F.body);
      const ya=y0+mm(40), yb=y0+Hh-mm(14); frustum(p, [-x+mm(5), x-mm(5), zf(ya)-mm(2), zf(ya)+mm(2)], [-x+mm(5), x-mm(5), zf(yb)-mm(2), zf(yb)+mm(2)], ya, yb, F.glass);
      box(-x+mm(12), x-mm(12), y0+mm(8), y0+mm(30), zf(y0+mm(19))-mm(1), zf(y0+mm(19))+mm(1), plainC('#0b0b0c', 0.9));   // the slot it draws the air in by
      box(-mm(90), mm(90), yb-mm(18), yb-mm(15), zf(yb-mm(16))+mm(2), zf(yb-mm(16))+mm(3), led); top=y0+Hh; lamps=false; }
    else if(kind==='box'){ const D=mm(500), h=mm(78); box(-x, x, y0, y0+h, z0, z0+D, F.body);
      box(-x+mm(10), x-mm(10), y0+mm(24), y0+mm(54), z0+D, z0+D+mm(2), F.glass); box(x-mm(190), x-mm(70), y0+mm(38), y0+mm(40), z0+D+mm(2), z0+D+mm(3), led); top=y0+h; }
    else if(kind==='pyramid'){ const D=mm(500), h=mm(55); box(-x, x, y0, y0+h, z0, z0+D, F.body);
      frustum(p, [-x+mm(4), x-mm(4), z0, z0+D-mm(4)], [-sw/2-mm(25), sw/2+mm(25), z0, z0+sd+mm(25)], y0+h, y0+h+mm(250), F.body);
      for(let i=0;i<4;i++) box(-mm(105)+i*mm(55), -mm(70)+i*mm(55), y0+mm(16), y0+mm(39), z0+D, z0+D+mm(5), F.glass); top=y0+h+mm(250); }
    else { const D=mm(480), h=mm(55), hz=mm(290), r=D-hz, yc0=y0+h, xv=x-mm(20), n=14, P=[];   // curved glass: a plate, the motor's housing, the glass visor curving up to it
      box(-x, x, y0, y0+h, z0, z0+D, F.body); box(-mm(160), mm(160), y0+h, y0+h+mm(300), z0, z0+hz, F.body);
      for(let i=0;i<n;i++){ const a0=i/n*Math.PI/2, a1=(i+1)/n*Math.PI/2, A=[z0+hz+r*Math.cos(a0), yc0+r*Math.sin(a0)], B=[z0+hz+r*Math.cos(a1), yc0+r*Math.sin(a1)];
        P.push(-xv, A[1], A[0], xv, A[1], A[0], xv, B[1], B[0], -xv, A[1], A[0], xv, B[1], B[0], -xv, B[1], B[0]); }
      const g=new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.computeVertexNormals(); const v=new THREE.Mesh(own(g), F.visor); v.renderOrder=3; p.add(v);
      box(x-mm(200), x-mm(80), y0+mm(18), y0+mm(38), z0+D, z0+D+mm(2), F.glass); top=y0+h+mm(300); }
    if(lamps) [-1, 1].forEach(sg=>{ const l=mesh(own(new THREE.CylinderGeometry(mm(28), mm(28), mm(2), 20)), led, p); l.position.set(sg*W/4, y0-mm(1), z0+mm(kind==='curved' ? 300 : 320)); });
    const st=stack(p, fin, sw, sd, z0, top, yc); return { top, stack:st }; }
  // a chimney's stack whole, in two lengths: the lower fixed on the hood, the upper sliding 4 mm inside it to the ceiling, vents at its top
  function stack(p, fin, sw, sd, z0, y0, yc){ const mm=v=>v/MMF, F=hoodFin(fin), dark=plainC('#2c2d2f', 0.6, { metalness:0.3 }); if(yc-y0<mm(60)) return 0;
    const mid=y0+Math.min(mm(620), (yc-y0)/2); board(p, null, -sw/2, sw/2, y0, mid, z0, z0+sd, F.body); board(p, null, -sw/2+mm(4), sw/2-mm(4), mid, yc, z0, z0+sd-mm(4), F.body);
    for(let i=0;i<5;i++){ const y=yc-mm(70)-i*mm(16); if(y-mm(5)<mid+mm(40)) break; board(p, null, -mm(75), mm(75), y-mm(5), y, z0+sd-mm(4), z0+sd-mm(3), dark); }
    return Math.round((yc-y0)*MMF); }
  // the catalogue's chimney of a kind at a width: the one nearest the design's price whose name says the kind (the catalogue files its
  // chimneys by width alone, 60 and 90 cm, so a kind it doesn't name has none); a wall chimney, never an island or ceiling one
  function chimneyFor(kind, w, ref){ const re=HOODRE[kind]; if(!re) return null; let best=null;
    Object.keys(MODULES).forEach(id=>{ const d=MODULES[id], a=d.hlAppliance; if(d.d2!=='chimney' || !a || d.closed || !re.test(String(d.n||'')) || /\bhob\b|island|ceiling/i.test(String(d.n||'')) || Math.abs((a.w_mm||0)-w)>60) return;
      const p=+d.price||0; if(p && (!best || Math.abs(p-ref)<Math.abs(best.price-ref))) best={ id, name:String(d.n).replace(/\s*\(.*$/, '').replace(/Â/g, ''), price:Math.round(p) }; });
    return best; }
  function kitchenLook(scene, R, KM, RM){
    // (11 Dec 2026) the kitchen's fronts, counter, backsplash, glass, sink, chimney and upper tier are the design's own: a
    // look's kitchen is built into the design as a priced kitchen style (js/kitchen_build.js, the menu's "Build it into the
    // design"), and the look repaints none of them, so what is shown is what is quoted. It adds only what is drawn: the
    // things on the counter (dressCounter), a utensil rail, the warm light under the wall units and along the plinth, and the
    // camera; the joints and a wall unit's underside read in each unit's own shade. Its walls keep the design's paint
    const inside=(x, z)=>x>R.x && x<R.x+R.w && z>R.z && z<R.z+R.h;
    const centre=o=>new THREE.Box3().setFromObject(o).getCenter(new THREE.Vector3());
    const lookOf=o=>{ o.userData.styling='look'; o.userData.room=R.node; return o; };
    const units=[]; scene.children.forEach(g=>{ const n=g.userData.node; if(!g.isGroup || !n || !n.hasName || !n.hasName('modular') || g.visible===false) return; const c=centre(g); if(!inside(c.x, c.z)) return;
      const d=(typeof MODULES!=='undefined' && MODULES[n.getAttr('modType')])||{}, h=d.hl||{};
      units.push({ g, d, h, place:d.d2==='hlslab' ? 'counter' : h.group==='Wall' || h.group==='Loft' || (h.group==='Filler' && /wall/i.test(h.role||'')) ? 'wall' : h.group==='Tall' ? 'tall' : h.group==='Base' || h.group==='Filler' ? 'base' : null }); });
    // the backsplash as the core draws it (js/view3d.js, js/kitchen_styles.js): found, never repainted
    const splash=[]; scene.children.forEach(o=>{ const m=o.isMesh && !o.userData.styling && o.material, p=m && o.geometry && o.geometry.parameters; if(!p || Array.isArray(m) || o.geometry.type!=='BoxGeometry' || !(m.userData.dado || 'tile' in m.userData)) return;
      if(inside(o.position.x, o.position.z)) splash.push(o); });
    // a splash's face toward the room: its normal, and its length, thickness and height
    const face=o=>{ const p=o.geometry.parameters, alongX=p.width>=p.depth, n=alongX ? new THREE.Vector3(0, 0, o.position.z<R.z+R.h/2 ? 1 : -1) : new THREE.Vector3(o.position.x<R.x+R.w/2 ? 1 : -1, 0, 0);
      return { n, len:Math.max(p.width, p.depth), th:Math.min(p.width, p.depth), y0:o.position.y-p.height/2, y1:o.position.y+p.height/2 }; };
    const pieces=units.map(u=>{ const F=frameOf(u.g); if(F){ F.u=u; F.kind=kindOf(u.g.userData.node); } return F; }).filter(Boolean);
    const hobU=units.find(u=>u.d.d2==='hob') || units.find(u=>/hob/i.test(u.h.role||'')), hob=hobU ? pieces.find(F=>F.u===hobU) : null;
    // where the splash is behind a point in front of it: the splash, and the hit
    const behind=(F, lx, y)=>{ const P=F.P(lx, 0); ray.set(new THREE.Vector3(P.x, y, P.z), F.fw.clone().negate()); ray.far=4; const h=ray.intersectObjects(splash, false)[0]; return h ? { o:h.object, d:h.distance, pt:h.point } : null; };
    // what the design's kitchen is (the menu says it): its built style, else its catalogue style, as quoted
    const P=(typeof currentParams!=='undefined' && currentParams) || {}, B=P.kitchenBuild || null, FN=typeof FINISHES!=='undefined' ? FINISHES : {};
    const KB={ room:R.t.trim(), build:B ? B.look : null, name:B ? B.name : null, style:P.kitchenStyle || null }; scene.userData.lookKitchen=(scene.userData.lookKitchen||[]).concat([KB]);
    const price=u=>+u.g.userData.node.getAttr('price')||0, boxOf=u=>u.B||(u.B=new THREE.Box3().setFromObject(u.g));
    // the reveals: what of the carcass shows through a joint in the unit's own front shade in shadow, a wall unit's underside
    // in its shade (a glass unit's inside is its own, seen through its glass)
    units.forEach(u=>{ if(!['base', 'wall', 'tall'].includes(u.place) || u.g.userData.node.getAttr('glass') || /AGS/.test(u.g.userData.node.getAttr('modType')||'')) return; const fk=u.g.userData.node.getAttr('finish'), f=FN[fk], gb=boxOf(u);
      const c=new THREE.Color((f||{}).col||'#8a8178').multiplyScalar(0.42), rv=plainC('#'+c.getHexString(), 0.85), sh=f && window.HL_shutterMat ? HL_shutterMat(fk, f) : null;
      u.g.traverse(o=>{ const mm=o.isMesh && o.material; if(!mm || Array.isArray(mm) || o.userData.styling || o.userData.skirting || mm.userData.style) return;
        if(mm.userData.fin || mm.transparent || /metal|glass|mirror|anodised|chrome|steel|wicker|fitting/i.test(mm.name||'')) return;   // a basket's wicker and a corner fitting's trays stay as made
        const b=new THREE.Box3().setFromObject(o), th=b.max.y-b.min.y;
        if(u.place==='wall' && th<0.1 && b.min.y-gb.min.y<0.1){ if(sh) o.material=sh; return; }
        o.material=rv; }); });
    const sinkU=units.find(u=>u.d.d2==='sink'); if(sinkU) KB.sink={ name:String(sinkU.d.n||'').replace(/\s*\(.*$/, ''), price:Math.round(price(sinkU)) };
    // the chimney as designed, its stack whole to the ceiling (the core draws it whole: js/hl_complete.js chimneyWhole), its
    // underside on the wall units' bottom line beside it or above it, never below (PD, 11 Dec 2026: "It starts above or at the same
    // height as the wall cabinet ... Not below it. Unless it is one of those slanting ones")
    const hoodU=units.find(u=>u.d.d2==='chimney'), hood=hoodU && pieces.find(F=>F.u===hoodU);
    if(hood){ const fin=(B && B.chimney && B.chimney.fin) || 'chrome', W=2*hood.hw, was=Math.round(price(hoodU)), wasName=String(hoodU.d.n||'').replace(/\s*\(.*$/, '').replace(/Â/g, '');
      const hb=behind(hood, 0, hood.bottom-0.35), z0=hb ? -hb.d+0.012 : -hood.hd, Hc=typeof WALL_H==='number' ? WALL_H : 9;
      const inHood=o=>{ for(let n=o;n;n=n.parent) if(n===hoodU.g) return true; return false; };
      const up=(()=>{ const P0=hood.P(0, z0+0.4); ray.set(new THREE.Vector3(P0.x, hood.top+0.05, P0.z), new THREE.Vector3(0, 1, 0)); ray.far=Hc;
        const h=ray.intersectObjects(scene.children, true).find(q=>q.object.isMesh && shown(q.object) && !inHood(q.object) && !(q.object.material && q.object.material.transparent));
        return h ? h.point.y : Hc; })();
      const yc=Math.min(up, Hc)-0.003, p=lookOf(local(hood, scene));
      const beside=pieces.filter(F=>F.u.place==='wall' && F.fw.dot(hood.fw)>0.9 && Math.abs(F.c.clone().sub(hood.c).dot(hood.fw))<1.5 && Math.abs(F.c.clone().sub(hood.c).dot(hood.ax))<hood.hw+F.hw+1);
      const wl=beside.length ? Math.min(...beside.map(F=>F.bottom)) : null, slant=HOODRE.inclined.test(wasName);
      // and 100 mm over the wall units' line where the gap between them takes the hood, never more than 750 mm over the hob
      const al=F=>F.c.clone().sub(hood.c).dot(hood.ax), lo=Math.max(-Infinity, ...beside.filter(F=>al(F)<0).map(F=>al(F)+F.hw)), hi=Math.min(Infinity, ...beside.filter(F=>al(F)>0).map(F=>al(F)-F.hw));
      const fits=hi-lo>=W-10/MMF, hobY=(()=>{ const P0=hood.P(0, 0); ray.set(new THREE.Vector3(P0.x, hood.bottom-0.02, P0.z), DOWN); ray.far=8;
        const h=ray.intersectObjects(scene.children, true).find(q=>q.object.isMesh && shown(q.object) && !(q.object.userData && q.object.userData.styling) && !inHood(q.object));
        return h ? h.point.y : null; })();
      let y0=hood.bottom; if(wl!=null){ y0=Math.max(hood.bottom, wl); if(fits) y0=Math.max(y0, Math.min(wl+100/MMF, hobY!=null ? hobY+750/MMF : Infinity)); }   // a slanting one too, never under the line (PD, 11 Dec 2026)
      const lift=y0-hood.bottom;
      if(lift){ hoodU.g.children.forEach(c=>{ if(!(c.userData && c.userData.styling)) c.position.y+=lift; }); hoodU.g.updateMatrixWorld(true); }
      const parts=[]; hoodU.g.traverse(o=>{ if(o.isMesh && shown(o) && !o.userData.styling) parts.push({ o, b:new THREE.Box3().setFromObject(o) }); });
      let st=0; if(parts.length){ const tp=Math.max(...parts.map(q=>q.b.max.y)), stub=parts.filter(q=>q.b.max.y>tp-0.03), sb=new THREE.Box3(); stub.forEach(q=>sb.union(q.b));
        const X=Math.abs(hood.ax.x)>0.5, sw=X ? sb.max.x-sb.min.x : sb.max.z-sb.min.z, wm=stub[0] && stub[0].o.material;
        if(sw<0.7*W && yc-tp>0.2 && wm){ const g=lookOf(new THREE.Group()); scene.add(g); board(g, null, sb.min.x, sb.max.x, tp, yc, sb.min.z, sb.max.z, Array.isArray(wm) ? wm[0] : wm); st=Math.round((yc-tp)*MMF); }
        else if(yc-tp>0.2) st=stack(p, fin, 280/MMF, 240/MMF, z0, tp, yc); }
      KB.chimney={ name:wasName, price:was, stack:st || ((hoodU.g.userData.chimney||{}).stack||0), overLine:wl!=null ? Math.round((y0-wl)*MMF) : null, overHob:hobY!=null ? Math.round((y0-hobY)*MMF) : null, fits }; }
    // a utensil rail on the splash beside the hob, on the side clear of the sink, 1.25 ft over the counter (a prop: never sold)
    if(KM.rail && hob){ const sink=pieces.find(F=>F.kind==='sink' || /sink/i.test(F.u.h.role||'') || F.u.d.d2==='sink');
      for(const dx of [hob.hw+1.4, -(hob.hw+1.4), hob.hw+2.4, -(hob.hw+2.4)]){ const P0=hob.P(dx, 0); if(sink && Math.hypot(P0.x-sink.c.x, P0.z-sink.c.z)<sink.hw+1.2) continue;
        const hit=behind(hob, dx, hob.top+1.1); if(!hit || hit.d>3) continue; const f=face(hit.o), y=f.y0+1.25; if(f.y1<y+0.25) continue;
        const p=local(hob, scene, false); lookOf(p); rail(p, dx, y, hit.pt.clone().sub(hob.c).dot(hob.fw), KM.rail); break; } }
    // the look's light: a warm line under every wall unit, its wash down the backsplash and a pool of it on the counter
    // (drawn as light: no LED profile is in the catalogue, so the quote has none; js/kitchen_build.js says so)
    const walls=pieces.filter(F=>F.u.h.group==='Wall' && !/corner/i.test(F.u.h.role||''));   // a corner unit's frame is its box, not its faces: no line of its own
    const stoneKind=(()=>{ const c=units.find(u=>u.place==='counter'); const f=c && FN[c.g.userData.node.getAttr('finish')]; return (f && f.stone) || 'quartz'; })();
    if(KM.led) walls.forEach(F=>{ const p=lookOf(local(F, scene, false)), w=Math.max(0.2, 2*F.hw-0.12);
      mesh(own(new THREE.BoxGeometry(w, 0.025, 0.06)), ledMat(), p, 0, F.bottom-0.014, F.hd-0.2);
      const hit=behind(F, 0, F.bottom-0.3), zf=hit && hit.d<3 ? hit.pt.clone().sub(F.c).dot(F.fw) : -F.hd+0.05;
      const P0=F.P(0, zf+0.4), top=topIn(scene, P0.x, P0.z, F.bottom-0.05), real=top!=null && F.bottom-top>0.8 && F.bottom-top<3.2, gh=real ? F.bottom-top : 1.8;
      [[washMat(0.45), 0.012], [glowMat('up', 0.8), 0.016]].forEach(([m, z], i)=>{ const wash=mesh(own(new THREE.PlaneGeometry(w, gh)), m, p, 0, F.bottom-gh/2, zf+z); wash.renderOrder=2+i; wash.castShadow=wash.receiveShadow=false; });
      if(real){ const pool=mesh(own(new THREE.PlaneGeometry(w, 1.3)), stoneKind==='granite' ? glowMat('up', 0.8) : washMat(0.35), p, 0, top+0.006, zf+0.65); pool.rotation.x=-Math.PI/2; pool.renderOrder=2; pool.castShadow=pool.receiveShadow=false; } });
    // a glow along the plinth (the modern kitchen)
    if(KM.toe) pieces.filter(F=>F.u.h.group==='Base').forEach(F=>{ const p=lookOf(local(F, scene, false));
      mesh(own(new THREE.BoxGeometry(2*F.hw-0.05, 0.016, 0.04)), ledMat(), p, 0, F.bottom+0.03, F.hd-0.12);
      const gl=mesh(own(new THREE.PlaneGeometry(2*F.hw, 1.1)), glowMat('up', 0.45), p, 0, F.bottom+0.008, F.hd+0.3); gl.rotation.x=-Math.PI/2; gl.renderOrder=2; gl.castShadow=gl.receiveShadow=false; });
  }
  /* ---------------- the TV wall: what we sell in the living room, made for the wall and the home (PD, 10 Dec 2026) ----------------
     PD on the five living rooms: "What about the main thing, which is the TV unit in this case, which is what we actually
     sell? It's not a decor; it's an item that matters the most." The first answer laid one of the catalogue's TV-wall
     presets (1.8 to 2.7 m) on any wall; PD: "if the budget is small, the home will also be smaller. For larger homes, you
     need to have the ability to have larger units", with a Pinterest search (tv unit design) and a photo of a whole-wall
     TV wall. What those photos share: a long low unit, floating over a line of warm light or standing; behind the TV a
     backdrop far taller than the TV, to near the ceiling, in a material set against the wall (stone, marble, fluted wood),
     lit at its edges; on a large wall one tall piece to one side (a lit glass display, or lit open niches on the unit);
     little on it. So the TV wall is composed for the wall and the home, from catalogue units at their own sizes (a run is
     several units side by side, as one is made: a stretched unit keeps its price; the backdrop is the made-to-measure
     vertical panel, WP-VP-SQ, or fluted panelling by area, E3-FLUTED-PANELLING):
       whole wall  the run along the wall's clear stretch (4.8 m at most), a column standing on it either side of the
                   backdrop up to one top line 150 mm under the ceiling, a lit canopy over the TV where the look has one
       standard    a run of 2.4 to 3 m, the backdrop to near the ceiling, the look's main column on the side with more run
                   (without it where the budget cannot carry it)
       compact     a run of up to 2.4 m, a backdrop a little wider and taller than the TV
     the richest the wall takes (a whole wall on 12 ft of clear wall, standard on 9; a home under 900 sq ft or of two
     bedrooms or fewer stops at standard) whose price after the offer is within the living room's share of the budget
     (js/budget_fit.js HL_SHARE, engine/room_budget.js: what homes like it spend there) less what the design already has
     in the living room besides its TV wall; the plainest when none is. The TV stays where the design has it, before the
     sofa; the backdrop is centred on it. Each look has its grammar (ROOM[...].tv): the run floating or standing, the unit's
     and the backdrop's shades, its columns (open shelves, a glass display, a closed unit, a niche in the backdrop's
     material) and a canopy over the TV. Then PD: "the wall cabinet ... feels more integrated instead of a separate unit. It gets built
     along with this because the model of furniture is mostly made to order ... the heights can be variable. There can be
     shelves on the side ... if it's not in the catalogue, then we are able to create it." So the columns and canopy are
     built in, in the run's shade to one top line (COLS), each the catalogue unit where one is made at that size and
     otherwise made to order and priced from the nearest one (partPrice), said as an estimate. And PD, on the first cut: "less
     like a random wardrobe that we have put on top of the base unit": so a column stands back on the run, shallower than it
     (COL_D), a display is glass from the run to the top in slim frames with no shutters under it, a closed column is faced as
     the backdrop (fluted where it is fluted), and over the TV a slim canopy, not a closed loft. The light (a line under a
     floating run, a halo round the backdrop or a wash under the canopy, a line under each lit shelf) is drawn, not priced. A preview, as the rest of the look: the design and its quote keep their
     own TV wall until a "Use this look" lays it. */
  const TV_CON=/^tv|livingBase|livingTop|tvBase|tvConsole|tvHanging|tvFloat|tvComposite/, TV_ANY=/^tv|livingBase|livingTop|Panel$|wallPanel|fluted/;
  const roleOf=g=>{ const d=typeof MODULES!=='undefined' && MODULES[g.userData.node.getAttr('modType')]; return ((d||{}).hl||{}).role||''; };
  const unitFor=code=>typeof MODULES==='undefined' ? null : Object.keys(MODULES).find(id=>{ const d=MODULES[id], h=d && d.hl; return h && !d.closed && !h.preset && !d.src && (h.code===code || (h.aliases||[]).includes(code)); });
  const finKey=c=>c && typeof FINISHES!=='undefined' && FINISHES['fl:'+c] ? 'fl:'+c : null;
  const MMF=304.8;
  // the runs: one unit side by side, as the photos keep one rhythm of fronts the length of the wall (floating: the suspended
  // Fusion units on a 400 mm mount; standing: the Fusion bases); the look names its unit (ROOM[...].tv.code), else the first
  // of its kind. Every part at a size it is made at: the catalogue's own range and step for it (hl.sizes: FES-3DRPO at 1200
  // or 1500, WP-VP-SQ any width to 1200 and height to 2100, fluted panelling in 125 mm steps)
  const RUNS={ hang:{ codes:['FES-3DRPO', 'FES-4DROSPO', 'FES-2DROSPO'], mount:400 }, stand:{ codes:['FEB-5DROSPO-S', 'FEB-2DR2SOSPO-S', 'FEB-4DROS1RSPO-S'], mount:0 } };
  // the columns that stand on the run either side of the backdrop, up to the wall's one top line, and the bridge over the TV
  // (PD, 10 Dec 2026: "the wall cabinet that you have feels more integrated instead of a separate unit. It gets built along
  // with this because the model of furniture is mostly made to order ... the heights can be variable. There can be shelves on
  // the side ... if it's not in the catalogue, then we are able to create it"). Each is the catalogue unit of its kind where
  // one is made at its size (width, or two side by side, and height in the unit's own range and step), else made to order at
  // its size and priced at the nearest catalogue unit's rate by its front's area (an estimate, and said so). All drawn the
  // same way, as one built-in: the run's shade (a niche the backdrop's), the run's depth, one top line.
  const COLS={ shelves:['TO1FS3RSB-S', 'TO1FS3RSB-900MM-S'], niche:['TO1FS3RSB-S', 'TO1FS3RSB-900MM-S'], display:['T1WGS-S', 'T2WGS-S'], glass:['T1AGS-S', 'T2AGS-S'], closed:['CES-T-2WS-S', 'CES-T-4WS-S'], bridge:['WP-VP-SQ'] };
  const COL_NAME={ shelves:'lit open shelves', niche:'a lit open niche', display:'a lit glass display', glass:'a lit glass display', closed:'a closed unit faced as the backdrop', bridge:'a lit canopy over the TV' };
  // a column stands back on the run, shallower than it, so the run reads as one long unit with the display over it, not a
  // tall cupboard stood on a base (PD, 10 Dec 2026: "less like a random wardrobe that we have put on top of the base unit"):
  // 330 mm, the shallowest the catalogue's tall shelves are made at, or the nearest a catalogue unit comes (a glass display's
  // 371); a catalogue unit no shallower than 380 mm is not used, the column is made
  const COL_D=330, COL_DMAX=380;
  const BACKS={ panel:{ code:'WP-VP-SQ', d:18 }, fluted:{ code:'E3-FLUTED-PANELLING', d:11, tile:1250 } };
  // the catalogue's fluted panelling is drawn as 30 flutes whatever its width, so it is laid in panels of the width it is
  // built at (1,250 mm: 30 mm flutes 38 mm apart, the grooves its own colour in shadow), as it is fixed on the wall, and a front faced in it
  // is drawn the same way
  const FLUTE=38, FLUTE_W=30;   // the grooves in the board's own colour, deeper (never a black ground: PD, 11 Dec 2026)
  const sizeOf=id=>{ const h=MODULES[id].hl; return { w:h.w_mm, h:h.h_mm, d:h.d_mm }; };
  const range=(id, ax)=>{ const h=MODULES[id].hl, z=(h.sizes||{})[ax], b=h[ax+'_mm']; return z && z.max ? { min:z.min, max:z.max, step:z.step||1 } : { min:b, max:b, step:1 }; };
  const fit=(id, ax, v)=>{ const r=range(id, ax); return Math.max(r.min, Math.min(r.max, r.min+Math.floor((Math.max(v, r.min)-r.min)/r.step+1e-9)*r.step)); };
  const onStep=(r, v)=>v>=r.min && v<=r.max && Math.abs((v-r.min)/r.step-Math.round((v-r.min)/r.step))<1e-6;
  // the catalogue unit of a kind made at w mm wide (one, or two side by side) and h high, or null
  function colCat(kind, w, h){ for(const bays of [1, 2]) for(const c of COLS[kind]||[]){ const id=unitFor(c); if(!id || !onStep(range(id, 'h'), h) || range(id, 'd').min>COL_DMAX) continue;
      const bw=w/bays; if(Number.isInteger(bw) && onStep(range(id, 'w'), bw)) return { id, bays }; } return null; }
  // the look's unit, or the next of its kind that makes need (a standard wall's 2.4 m) where the look's sizes cannot
  function runOf(kind, len, code, need){ const K=RUNS[kind]; if(!K) return null; let first=null;
    for(const c of [code].concat(K.codes)){ const id=c && unitFor(c); if(!id) continue; const r=runOne(K, kind, id, len); if(!r) continue; if(!first) first=r; if(r.len>=(need||0)) return r; }
    return first; }
  function runOne(K, kind, id, len){
    const z=sizeOf(id), r=range(id, 'w'); let ws;
    if(r.step>=100){ const opts=[]; for(let v=r.min; v<=r.max; v+=r.step) opts.push(v); let best=null;
      const go=(i, left, pick)=>{ const t=pick.reduce((a, v)=>a+v, 0); if(pick.length && (!best || t>best.t || t===best.t && pick.length<best.p.length)) best={ t, p:pick.slice() };
        if(pick.length<5) opts.forEach((v, j)=>{ if(j>=i && v<=left) go(j, left-v, pick.concat([v])); }); };
      go(0, len, []); if(!best) return null; ws=best.p; }
    else { const n=Math.ceil(len/r.max); if(len/n<r.min) return null; ws=Array(n).fill(fit(id, 'w', len/n)); }
    const order=[]; ws.sort((a, b)=>b-a).forEach((w, i)=>{ if(i%2) order.push(w); else order.unshift(w); });
    const us=order.map(w=>({ id, w, h:z.h, d:z.d })); return { kind, mount:K.mount, len:ws.reduce((a, v)=>a+v, 0), us, h:z.h, d:z.d }; }
  const lakh=v=>'₹'+(v/1e5).toFixed(2).replace(/\.?0+$/, '')+'L';
  // what the living room has left for its TV wall: its share of the budget (after the offer, as the budget is counted) less
  // what the design has in the living rooms besides its TV wall; null with no budget
  function tvBudget(skip){ try{ const q=window.HL_SHARE && HL_SHARE.home(); if(!q || !q.budget || !window.SCRoomBudget) return null;
    const liv=((SCRoomBudget.split(q)||{}).rooms||{}).living; if(!liv || !(liv.rs>0)) return null;
    const T=typeof quoteTotals==='function' ? quoteTotals() : {}, d=((T.bands||{}).mod||[])[0]!=null ? T.bands.mod[0] : (T.dMod!=null ? T.dMod : 0.25);
    const nodes=new Set(rooms().filter(isLiving).map(R=>R.node));
    const others=layer.find('.modular').filter(g=>!skip.has(g) && nodes.has(typeof roomOf==='function' ? roomOf(g) : null)).reduce((a, g)=>a+(+g.getAttr('price')||0)*(1-d), 0);
    return { living:Math.round(liv.rs), share:liv.share, others:Math.round(others), left:Math.round(liv.rs-others), d, bhk:q.bhk, sqft:q.sqft }; }catch(e){ return null; } }
  // one composition along the wall (mm, a: along the side from the room's corner), or null where the wall cannot take it
  function compose(T, tier, s0, s1, c0, tv, wallH, bare){
    const m=150, clear=s1-s0, back=BACKS[T.back.kind], bid=back && unitFor(back.code); if(!bid) return null; c0=Math.round(c0);
    const parts=[], add=(id, a, w, h, d, mount, fin, role, x)=>parts.push(Object.assign({ id, a, w, h, d, mount, fin, role }, x||{}));
    const want=tier==='whole' ? Math.min(4800, clear-2*m) : tier==='standard' ? Math.max(2400, Math.min(3000, clear*0.7)) : Math.min(2400, clear-2*m), least=tier==='compact' ? 1200 : 2400;
    const run=runOf(T.run, want, T.code, least); if(!run || run.len<least) return null;
    const r0=Math.round(Math.max(s0+m, Math.min(s1-m-run.len, c0-run.len/2))), rEnd=r0+run.len;
    let x=r0; run.us.forEach(u=>{ add(u.id, x+u.w/2, u.w, u.h, u.d, run.mount, T.unit, 'run'); x+=u.w; });
    const top=run.mount+run.h, line=Math.round(wallH-150), colH=Math.floor((line-top)/5)*5, roomL=c0-r0, roomR=rEnd-c0;
    // the columns: the look's main one on the side with more run, on a whole wall its other one on the other side
    const C=tier==='compact' || bare ? null : T.cols||null, moreL=roomL>=roomR;
    const kinds={ L:C ? (moreL ? C.more : tier==='whole' ? C.less : null) : null, R:C ? (moreL ? (tier==='whole' ? C.less : null) : C.more) : null };
    // the backdrop, centred on the TV, at a width its panels are made at; the columns fill the run from its ends to it, and it
    // gives or takes up to 400 mm a side so that each column is a size the catalogue makes where it can be
    const backW=bw=>{ const n=Math.ceil(bw/Math.min(range(bid, 'w').max, back.tile||Infinity)), pw=fit(bid, 'w', bw/n); return { n, pw, w:pw*n }; };
    const zones=bw=>{ const B=backW(bw); return { B, L:Math.round(roomL-B.w/2), R:Math.round(roomR-B.w/2) }; };
    let bw0=tier==='compact' ? tv.w+600 : tier==='standard' ? Math.max(1500, tv.w+500) : Math.max(2100, tv.w+800);
    bw0=Math.min(bw0, 2*Math.min(roomL, roomR)-(kinds.L||kinds.R ? 0 : 300));
    const fits=(k, z)=>!k || z<300 || colCat(k, z, colH);
    let dl=0; if(kinds.L||kinds.R){ const hi=Math.max(0, (bw0-(tv.w+400))/2); find: for(let k=0;k<=80;k++) for(const t of k ? [k*5, -k*5] : [0]){ if(t>hi) continue; const Z=zones(bw0-2*t); if(Z.L<0 || Z.R<0) continue; if(fits(kinds.L, Z.L) && fits(kinds.R, Z.R)){ dl=t; break find; } } }
    const Z=zones(bw0-2*dl), bw=Z.B.w; if(bw<tv.w+300) return null;
    ['L', 'R'].forEach(sd=>{ const k=kinds[sd], z=sd==='L' ? Z.L : Z.R; if(!k || z<300) return; const cat=colCat(k, z, colH), id=cat ? cat.id : unitFor(COLS[k][0]); if(!id) return;
      const d=cat ? fit(id, 'd', COL_D) : COL_D;
      add(id, sd==='L' ? r0+z/2 : rEnd-z/2, z, colH, d, top, k==='niche' ? T.back.fin : (C.fin||T.unit), 'col', { kind:k, made:!cat, bays:cat ? cat.bays : Math.max(1, Math.ceil(z/900)), inner:k==='niche' ? T.back.fin : (C.inner||null),
        front:k==='closed' ? (T.back.kind==='fluted' ? 'fluted' : 'flat') : null, ffin:T.back.fin }); });
    // each column at the nearest depth its unit is made at (they stand either side of the backdrop, so a few mm apart in
    // depth does not show); the canopy as deep as the deepest
    const cdep=Math.max(COL_D, ...parts.filter(q=>q.role==='col').map(q=>q.d));
    // the bridge: a canopy over the backdrop between the columns, flush with their fronts, lit under; made of the
    // made-to-measure wall panel (a fascia and a soffit), so priced by its panels' area
    let bt=line, bridge=null;
    if(tier==='whole' && C && C.bridge){ const bh=200, id=unitFor(COLS.bridge[0]), cd=cdep;
      if(id){ add(id, c0, bw, bh, cd, line-bh, C.fin||T.unit, 'col', { kind:'bridge', made:true, bays:1, area:bw*(bh+cd) }); bridge=line-bh; bt=bridge; } }
    const bb=tier==='compact' ? top+120 : top-20; if(tier==='compact') bt=Math.min(wallH-300, Math.max(bb+tv.h+450, 1900));
    const ph=fit(bid, 'h', bt-bb);
    for(let i=0;i<Z.B.n;i++) add(bid, c0-bw/2+(i+0.5)*Z.B.pw, Z.B.pw, ph, back.d, bb, T.back.fin, 'back');
    bt=bb+ph;
    const a0=Math.min(...parts.map(q=>q.a-q.w/2)), a1=Math.max(...parts.map(q=>q.a+q.w/2));
    return { tier, parts, run, r0, top, line, bridge, back:{ a:c0, w:bw, b:bb, t:bt, n:Z.B.n }, a0, a1 }; }
  // its price: each part at its size and shade, as js/editor.js repriceModule prices a unit; a part made to order at the
  // catalogue unit's price at the nearest size it is made at, by its front's area
  function partPrice(q, grade){ const d=MODULES[q.id], fk=finKey(q.fin), b=q.bays||1;
    if(!q.made) return unitPrice(d, q.w/b/MMF, q.h/MMF, q.d/MMF, grade, {}, fk)*b;
    const w=fit(q.id, 'w', q.w/b), h=fit(q.id, 'h', q.h); return unitPrice(d, w/MMF, h/MMF, sizeOf(q.id).d/MMF, grade, {}, fk)*(q.area||q.w*q.h)/(w*h); }
  function priced(C, grade){ let list=0, made=0; C.parts.forEach(q=>{ try{ const p=partPrice(q, grade||'premium'); q.price=Math.round(p); list+=p; if(q.made) made+=p; }catch(e){} }); C.made=Math.round(made); return Math.round(list); }

  // a board of a finish filling a box (ft, in par's space: x along, y up, z out from the wall): the catalogue's wall panel
  // (WP-VP-SQ) built in the shade, turned to the board's thin side, so a made part takes the shade as the catalogue's do; a
  // material in place of the shade for glass, metal and light
  function board(par, fk, x0, x1, y0, y1, z0, z1, m, code){ const dx=x1-x0, dy=y1-y0, dz=z1-z0; if(dx<=0.002 || dy<=0.002 || dz<=0.002) return null;
    if(m){ const g=new THREE.Mesh(new THREE.BoxGeometry(dx, dy, dz), m); own(g.geometry); g.position.set((x0+x1)/2, (y0+y1)/2, (z0+z1)/2); par.add(g); return g; }
    const pid=unitFor(code||'WP-VP-SQ'), t=Math.min(dx, dy, dz), rot=t===dz ? '' : t===dx ? 'y' : 'x', w=rot==='y' ? dz : dx, h=rot==='x' ? dz : dy; let G=null;
    try{ if(pid) G=buildModule3D(MODULES[pid], Math.max(w, 0.66), 18/MMF, Math.max(h, 0.66), fk, 'premium', { node:{ getAttr:()=>null } }); }catch(e){ G=null; }
    if(!G) return code ? board(par, fk, x0, x1, y0, y1, z0, z1) : board(par, fk, x0, x1, y0, y1, z0, z1, plainC((FINISHES[fk]||{}).col||'#a8835c', 0.6));
    const o=new THREE.Group(); o.add(G); if(rot==='y') G.rotation.y=Math.PI/2; else if(rot==='x') G.rotation.x=-Math.PI/2; o.updateMatrixWorld(true);
    const B=new THREE.Box3().setFromObject(o), sc=new THREE.Vector3(dx/Math.max(1e-4, B.max.x-B.min.x), dy/Math.max(1e-4, B.max.y-B.min.y), dz/Math.max(1e-4, B.max.z-B.min.z));
    o.scale.copy(sc); o.position.set(x0-B.min.x*sc.x, y0-B.min.y*sc.y, z0-B.min.z*sc.z); o.traverse(n=>{ if(n.isMesh){ n.castShadow=true; n.receiveShadow=true; } }); par.add(o); worldUV(o); return o; }
  // a board's finish mapped from where it sits, as the canvas maps a unit's (js/real3d.js trueScale, a repeat every 600 mm):
  // that pass runs as the scene is built, before a look adds its boards, and a board without it showed its finish as one flat
  // colour (11 Dec 2026: a redrawn upper front plain beside its grained neighbours)
  function worldUV(root){ root.updateMatrixWorld(true); const tile=600/MMF, p=new THREE.Vector3(), n=new THREE.Vector3(), nm=new THREE.Matrix3();
    root.traverse(o=>{ if(!o.isMesh || !o.geometry || !o.geometry.attributes.position) return; const ms=Array.isArray(o.material) ? o.material : [o.material];
      if(!ms.some(m=>m && m.map && !m.transparent)) return; const g=o.geometry.clone(); if(!g.attributes.normal) g.computeVertexNormals();
      const P=g.attributes.position, N=g.attributes.normal, uv=new Float32Array(P.count*2); nm.getNormalMatrix(o.matrixWorld);
      for(let i=0;i<P.count;i++){ p.fromBufferAttribute(P, i).applyMatrix4(o.matrixWorld); n.fromBufferAttribute(N, i).applyMatrix3(nm);
        const ax=Math.abs(n.x), ay=Math.abs(n.y), az=Math.abs(n.z), top=ay>=ax && ay>=az;
        uv[2*i]=(top ? p.x : p.y)/tile; uv[2*i+1]=(top ? p.z : ax>=az ? p.z : p.x)/tile; }
      g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); o.geometry=own(g); }); }
  const glassM=hex=>mat('glass:'+hex, { color:hex, transparent:true, opacity:0.2, roughness:0.05, metalness:0.1, depthWrite:false }, true);
  // shutters across a box: cols by rows, 3 mm apart, handleless (push to open)
  function fronts(par, fk, x0, x1, y0, y1, z, cols, rows){ const g=3/MMF, t=18/MMF;
    for(let i=0;i<cols;i++) for(let j=0;j<rows;j++){ const xa=x0+(x1-x0)*i/cols, xb=x0+(x1-x0)*(i+1)/cols, ya=y0+(y1-y0)*j/rows, yb=y0+(y1-y0)*(j+1)/rows; board(par, fk, xa+g, xb-g, ya+g, yb-g, z, z+t); } }
  // a column (or the bridge) as it is built: its carcass in the shade, its back in the inner shade, then its shelves, glass or
  // shutters, and the light under each shelf. Nothing in it says wardrobe: no shutters over a display's lower part (the run
  // under it is the storage), glass from the run to the top in slim frames, a closed unit faced as the backdrop beside it
  function drawCol(q, par, lit){ const w=q.w/MMF, h=q.h/MMF, d=q.d/MMF, y0=q.mount/MMF, x0=-w/2, x1=w/2, t=18/MMF, g=3/MMF, fk=finKey(q.fin), ik=finKey(q.inner)||fk, k=q.kind, bays=q.bays||1;
    // the canopy: a fascia and a soffit, a line of light under it washing the backdrop
    if(k==='bridge'){ board(par, fk, x0, x1, y0, y0+h, d-t, d); board(par, fk, x0, x1, y0, y0+t, 0, d-t);
      if(lit) board(par, null, x0+0.1, x1-0.1, y0-0.012, y0, d*0.35, d*0.35+0.03, ledMat()); return; }
    board(par, fk, x0, x0+t, y0, y0+h, 0, d); board(par, fk, x1-t, x1, y0, y0+h, 0, d);
    board(par, fk, x0+t, x1-t, y0+h-t, y0+h, 0, d); board(par, fk, x0+t, x1-t, y0, y0+t, 0, d);
    board(par, ik, x0+t, x1-t, y0+t, y0+h-t, 0, t*0.6);
    for(let b=1;b<bays;b++){ const xm=x0+w*b/bays; board(par, fk, xm-t/2, xm+t/2, y0+t, y0+h-t, t*0.6, d-0.01); }
    // closed: tall fronts the height of the column, handleless, faced as the backdrop (fluted where it is), so it reads as
    // the wall's panelling with storage behind it
    if(k==='closed'){ const doors=bays*(w/bays>2 ? 2 : 1), ff=q.front==='fluted' ? finKey(q.ffin)||fk : fk;
      for(let i=0;i<doors;i++){ const xa=x0+w*i/doors+g, xb=x0+w*(i+1)/doors-g; if(q.front!=='fluted'){ board(par, ff, xa, xb, y0+g, y0+h-g, d, d+t); continue; }
        // the door on the panelling's dark ground, its flutes at the backdrop's pitch
        board(par, null, xa, xb, y0+g, y0+h-g, d, d+t*0.6, mat('flute-ground:'+ff, { color:new THREE.Color((FINISHES[ff]||{}).col||'#7a5a3e').multiplyScalar(0.45).getStyle(), roughness:0.7 })); const p=FLUTE/MMF, fw=FLUTE_W/MMF, k=Math.max(1, Math.floor((xb-xa)/p)), m=((xb-xa)-k*p+(p-fw))/2;
        for(let j=0;j<k;j++){ const u=xa+m+j*p; board(par, ff, u, u+fw, y0+g, y0+h-g, d+t*0.6, d+t*1.2); } } return; }
    // shelves: open (shelves, a niche) or behind glass (a display), from the run to the top
    const glassy=k==='display' || k==='glass', lower=y0+t, n=Math.max(4, Math.round((y0+h-lower)/1.1)), sh=[];
    for(let i=1;i<n;i++) sh.push(lower+(y0+h-t-lower)*i/n);
    sh.forEach(y=>board(par, glassy ? null : fk, x0+t, x1-t, y-t/2, y+t/2, t*0.6, d-0.03, glassy ? glassM('#dfe8e6') : null));
    if(glassy){ const fm=k==='glass' ? mat('alu-bronze', { color:'#6c4d37', metalness:0.75, roughness:0.35 }) : null, gm=glassM(k==='glass' ? '#9a7a5a' : '#e3ece9'), doors=bays*(w/bays>2 ? 2 : 1), fw=35/MMF;
      for(let i=0;i<doors;i++){ const xa=x0+w*i/doors+g, xb=x0+w*(i+1)/doors-g, ya=y0+g, yb=y0+h-g;
        board(par, fk, xa, xa+fw, ya, yb, d, d+t, fm); board(par, fk, xb-fw, xb, ya, yb, d, d+t, fm); board(par, fk, xa+fw, xb-fw, ya, ya+fw, d, d+t, fm); board(par, fk, xa+fw, xb-fw, yb-fw, yb, d, d+t, fm);
        board(par, null, xa+fw, xb-fw, ya+fw, yb-fw, d+t*0.35, d+t*0.55, gm); } }
    // the light: a line under the top and each shelf, and its glow down the back
    const ys=[y0+h-t].concat(sh.slice().reverse()), floor=lower+(glassy ? t/2 : 0);
    if(lit) ys.forEach((y, i)=>{ const below=i+1<ys.length ? ys[i+1] : floor, gap=y-t/2-below; if(gap<0.3) return;
      board(par, null, x0+t+0.04, x1-t-0.04, y-t/2-0.012, y-t/2, d-0.14, d-0.11, ledMat());
      const gh=Math.min(1.2, gap*0.95), pl=new THREE.Mesh(new THREE.PlaneGeometry(w-2*t, gh), glowMat('up', 0.6)); own(pl.geometry); pl.position.set(0, y-t/2-gh/2, t*0.6+0.012); pl.renderOrder=2; pl.userData.styling='look'; par.add(pl); });
    // and on its shelves a few things, one to a shelf (behind glass, brass and stoneware), as the photos keep them
    const tops=[lower].concat(sh.map(y=>y+t/2)); tops.forEach((y, i)=>{ if(y>y0+h-1) return; const bx=(i%2 ? 0.25 : -0.25)*w/bays+(bays>1 ? (i%bays-(bays-1)/2)*w/bays : 0), z=d*0.45, f=i%4;
      if(glassy){ if(f===1) return; if(f===2) lota(par, bx, z, y, 0.8); else stoneware(par, bx, z, y, f===3 ? 1 : 2); return; }
      if(f===0) stoneware(par, bx, z, y, 2); else if(f===1) lota(par, bx, z, y, 0.85); else if(f===2) tealPlant(par, bx, z, y); else stoneware(par, bx, z, y, 1); }); }

  // its light, drawn, not priced: a soft warm glow (additive), from a texture drawn once
  function glowTex(kind){ return tex('glow:'+kind, 256, 256, (x, w, h)=>{
    if(kind==='up'){ const g=x.createLinearGradient(0, 0, 0, h); g.addColorStop(0, 'rgba(255,196,130,0.9)'); g.addColorStop(0.35, 'rgba(255,190,120,0.3)'); g.addColorStop(1, 'rgba(255,190,120,0)'); x.fillStyle=g; x.fillRect(0, 0, w, h);
      const s=x.createLinearGradient(0, 0, w, 0); s.addColorStop(0, 'rgba(0,0,0,1)'); s.addColorStop(0.12, 'rgba(0,0,0,0)'); s.addColorStop(0.88, 'rgba(0,0,0,0)'); s.addColorStop(1, 'rgba(0,0,0,1)'); x.globalCompositeOperation='destination-out'; x.fillStyle=s; x.fillRect(0, 0, w, h); return; }
    // a frame of light: brightest at the edge of what stands before it (the middle 70% by 80%), fading out
    const ix=w*0.15, iy=h*0.1; for(let k=0;k<40;k++){ const t=k/39, a=0.22*Math.pow(1-t, 2.4); x.strokeStyle=`rgba(255,196,130,${a.toFixed(3)})`; x.lineWidth=ix/40*1.8; x.strokeRect(ix-t*ix, iy-t*iy, w-2*(ix-t*ix), h-2*(iy-t*iy)); } }); }
  function glowMat(kind, o){ const k='glowpl:'+kind+':'+(o||1); if(MATS.has(k)) return MATS.get(k);
    const m=own(new THREE.MeshBasicMaterial({ map:glowTex(kind), transparent:true, opacity:o||1, depthWrite:false, toneMapped:false, blending:THREE.AdditiveBlending })); m.userData.style=true; m.userData.lin=true; MATS.set(k, m); return m; }
  // the same light on a pale face (a quartz, a cream tile): added light does not show on what is near white already, so a
  // warm cast over it, strongest at the line
  function washMat(o){ const k='washpl:'+(o||1); if(MATS.has(k)) return MATS.get(k);
    const m=own(new THREE.MeshBasicMaterial({ map:glowTex('up'), transparent:true, opacity:o||1, depthWrite:false, toneMapped:false })); m.userData.style=true; m.userData.lin=true; MATS.set(k, m); return m; }
  const ledMat=()=>mat('led', { color:'#ffd9a0', emissive:'#ffc985', emissiveIntensity:2.2, toneMapped:false });

  // a side that shows is laminated in the unit's shade on site, not left in the carcass's white board: the model's white parts
  // (never its glass, mirror, metal or light) take the unit's colour
  function tintWhite(holder, fk){ const ucol=(FINISHES[fk||'']||{}).col; if(!ucol) return;
    holder.traverse(o=>{ const m=o.isMesh && o.material; if(!m || Array.isArray(m) || !m.color || m.userData.style || /glass|mirror|metal|chrome|steel/i.test(String(m.name||'')) || m.transparent) return;
      const hsl={}; new THREE.Color(m.color).convertLinearToSRGB().getHSL(hsl); if(hsl.l>0.8 && hsl.s<0.25) o.material=tinted(m, ucol, true); }); }
  // a look's beaded panels on its TV wall, drawn by the drawn panels' 3D (js/panel3d.js) from an outline made here: beads
  // either side of the TV (flank), on one side (side), or behind it as an arch of curved beads, a capsule or a panel with
  // rounded corners, at the reference study's sizes (docs/28_reference_study.md: 20 to 25 mm beads, a 20 mm LED cove).
  // Styling only: the quote keeps the design's (a panel drawn on the wall is priced, js/panel_draw.js; this is not)
  function beadPanels(B, pick, tv, grp, C, wallAt, N, outN){ if(!window.SCPanel3D || !window.SCPanels || !SCPanels.geom) return null;
    const bk=pick.back, top=pick.bridge ? Math.min(bk.t, pick.bridge-40) : bk.t, v0=Math.max(bk.b, pick.top)+120, v1=top-70, H=v1-v0; if(H<900) return null;
    const K=0.41421356, rr=(u0, u1, a, b, r)=>{ r=Math.max(1, Math.min(r, (u1-u0)/2-1, (b-a)/2-1));
      return [[u0+r, a, 0], [u1-r, a, K], [u1, a+r, 0], [u1, b-r, K], [u1-r, b, 0], [u0+r, b, K], [u0, b-r, 0], [u0, a+r, K]].map(([u, v, b])=>({ u, v, b })); };
    const arch=(u0, u1, a, b)=>{ const r=(u1-u0)/2; return [{ u:u0, v:a, b:0 }, { u:u1, v:a, b:0 }, { u:u1, v:b-r, b:1 }, { u:u0, v:b-r, b:0 }]; };
    const out=[], half=bk.w/2, tw=tv.w/2, fin=finKey(B.fin), add=pts=>out.push({ id:'look-bead-'+out.length, side:'T', shape:'outline', pts, fill:{ kind:B.kind, bead:B.bead||20, gap:5 }, fin, bfin:null, cove:B.cove||'none', frame:B.frame||'none', off:null });
    let behind=false, said='';
    const room=half-tw-120, fw=Math.min(600, room-60), form=(B.form==='flank' || B.form==='side') && fw<240 ? 'rect' : B.form;   // too narrow beside the TV: one panel behind it
    if(form==='flank' || form==='side'){ const w=fw;
      const u0=tw+120+(room-60-w)/2; (form==='side' ? [1] : [-1, 1]).forEach(sg=>add(rr(sg>0 ? u0 : -u0-w, sg>0 ? u0+w : -u0, v0, v1, w/2)));
      said=`${form==='side' ? 'a beaded panel' : 'beaded panels'} ${Math.round(w)} mm wide beside the TV`; }
    else { behind=true; const w=Math.min(bk.w-240, tv.w+(form==='rect' ? 500 : 800));
      add(form==='arch' ? arch(-w/2, w/2, v0, v1) : rr(-w/2, w/2, v0, v1, form==='capsule' ? Math.min(450, w/2) : 60));
      said=`${form==='arch' ? 'an arch of curved beads' : form==='capsule' ? 'a beaded capsule' : 'a beaded panel'} ${(w/1000).toFixed(1)} m wide behind the TV`; }
    out.forEach(p=>{ let m=null; try{ m=SCPanel3D.mesh(p); }catch(e){ console.warn('[style3d] beads', e); } if(!m) return;
      const h=new THREE.Group(); m.scale.setScalar(1/MMF); h.add(m); h.rotation.y=C.g.rotation.y; h.position.copy(wallAt(bk.a/MMF, 0)).addScaledVector(N, outN); h.userData.styling='look';
      h.traverse(o=>{ if(o.isMesh && !o.material.blending) o.castShadow=true; }); grp.add(h); });
    if(!out.length) return null;
    const G=SCPanels.geom.build(out[0]), front=behind ? G.off+G.board+G.relief+15 : 0;
    // strings of big beads hung beside the TV (the reference study's other beaded walls: 60 to 70 mm spheres on strings from the
    // ceiling, or brass), in front of the panel, from its top to just over the TV unit; only where there is room for them
    const S=B.strings; if(S){ const r=S.bead/2, pitch=S.bead+45, lim=behind ? Math.min(half-60, (Math.min(bk.w-240, tv.w+(form==='rect' ? 500 : 800)))/2-30) : half-60,
        gap=lim-(tw+110), n=Math.min(S.n||3, Math.floor((gap+45)/pitch));
      if(n>=1){ const vb=Math.max(v0, pick.top+180), k=Math.floor((v1-vb)/(S.bead*1.08)), zc=front+r+12, M=S.brass ? BRASS() : woodM(S.wood||'#c9a173');
        const sph=own(new THREE.SphereGeometry(r, 18, 12)), cord=own(new THREE.CylinderGeometry(1.4, 1.4, 1, 6)), cm=mat('bead-cord', { color:'#c8b496', roughness:0.9 });
        const h=new THREE.Group(), im=new THREE.InstancedMesh(sph, M, 2*n*k), m4=new THREE.Matrix4(); let i=0;
        [-1, 1].forEach(sg=>{ for(let j=0;j<n;j++){ const u=sg*(tw+110+r+j*pitch);
          const c=new THREE.Mesh(cord, cm); c.scale.y=bk.t-vb; c.position.set(u, (bk.t+vb)/2, zc); h.add(c);
          for(let q=0;q<k;q++){ m4.makeTranslation(u, vb+r+q*S.bead*1.08, zc); im.setMatrixAt(i++, m4); } } });
        im.castShadow=true; h.add(im); h.scale.setScalar(1/MMF); const w0=new THREE.Group(); w0.add(h); w0.rotation.y=C.g.rotation.y; w0.position.copy(wallAt(bk.a/MMF, 0)).addScaledVector(N, outN);
        w0.traverse(o=>{ o.userData.styling='look'; }); grp.add(w0); said+=`, with ${2*n} strings of ${S.bead} mm ${S.brass ? 'brass' : 'wooden'} beads beside the TV`; } }
    return { front:front/MMF, said:said+(B.cove && B.cove!=='none' ? ', lit' : '') }; }
  function tvWall(scene, R, RM, mine){
    const T=RM.tv; if(typeof buildModule3D!=='function') return null;
    // why a room has no TV wall of the look's (SCStyle3D.tvWhy())
    const no=w=>{ (scene.userData.lookTvWhy=scene.userData.lookTvWhy||[]).push(R.t.trim()+': '+w); return null; };
    const cons=mine.filter(g=>g.userData.node.hasName && g.userData.node.hasName('modular') && TV_CON.test(roleOf(g)) && !/Panel$/.test(roleOf(g)))
      .map(g=>frameOf(g)).filter(Boolean).sort((a, b)=>b.hw-a.hw); const C=cons[0]; if(!C) return no('no TV unit');
    const side=C.fw.z>0.7 ? 'T' : C.fw.z<-0.7 ? 'B' : C.fw.x>0.7 ? 'L' : C.fw.x<-0.7 ? 'R' : null; if(!side) return no('TV unit not on a wall');
    const hz=side==='T'||side==='B', U=new THREE.Vector3(hz ? 1 : 0, 0, hz ? 0 : 1), N=C.fw.clone().setY(0).normalize();
    const face=side==='T' ? R.z+R.HT : side==='B' ? R.z+R.h-R.HT : side==='L' ? R.x+R.HT : R.x+R.w-R.HT, L=hz ? R.w : R.h, at=v=>hz ? v.x-R.x : v.z-R.z;
    const wallAt=(a, y)=>hz ? new THREE.Vector3(R.x+a, y||0, face) : new THREE.Vector3(face, y||0, R.z+a);
    const c0=at(C.c);
    const tvs=mine.filter(g=>/^(tv|hlf_tv)/.test(String(g.userData.node.getAttr('skuId')||'')) && g.visible!==false);
    // a TV wall composed for this room (js/space_composer.js, PD 13 Dec 2026: from the space, not a stock wall) stays as laid
    const composed=mine.filter(g=>{ const n=g.userData.node; return n.hasName && n.hasName('modular') && n.getAttr('composed') && TV_ANY.test(roleOf(g)); }).map(frameOf).filter(Boolean);
    if(composed.length){ const lo=Math.min(...composed.map(F=>at(F.c)-F.hw)), hi=Math.max(...composed.map(F=>at(F.c)+F.hw));   // framed whole for its photo
      return { code:'', name:'the TV wall composed for this room', unit:'', panel:'', price:0, mid:wallAt((lo+hi)/2), N, A:U, W:(hi-lo)/2, side, room:R, own:true }; }
    // a look that keeps the design's TV wall: only where it is, for its photo
    if(!T) return { code:'', name:'the design\'s own TV unit', unit:'', panel:'', price:0, mid:wallAt(c0), N, A:U, W:C.hw, side, room:R, own:true };
    // the wall's clear stretch round the TV unit: the room's corners, its doors and windows, and what stands near the wall
    // (a dining chair, a sofa's end) that is not the TV wall's own
    const cuts=R.ops.filter(o=>o.side===side).map(o=>[o.c-o.w/2-0.25, o.c+o.w/2+0.25]);
    mine.forEach(g=>{ if(g===C.g || tvs.includes(g) || g.visible===false) return; const n=g.userData.node; if(n.hasName && n.hasName('modular') && TV_ANY.test(roleOf(g))) return;
      if(n.hasName && n.hasName('modular') && (+n.getAttr('wft')||((MODULES[n.getAttr('modType')]||{}).wFt)||0)<1) return;   // a filler gives way
      const B=new THREE.Box3().setFromObject(g); if(B.isEmpty() || B.max.y<0.3) return;
      if(B.min.y>0.3) return;   // what sits on a unit (the design's vases and books on its TV unit) goes with it
      if(Math.max(B.max.x-B.min.x, B.max.z-B.min.z)<1.6 && B.max.y<4) return;   // a floor vase or a plant is moved
      const near=hz ? Math.min(Math.abs(B.min.z-face), Math.abs(B.max.z-face)) : Math.min(Math.abs(B.min.x-face), Math.abs(B.max.x-face));
      if(near<2.2){ const k=hz ? [B.min.x-R.x-0.25, B.max.x-R.x+0.25] : [B.min.z-R.z-0.25, B.max.z-R.z+0.25]; k.who=String(n.getAttr('skuName')||n.getAttr('modType')||n.getAttr('skuId')||n.name()); cuts.push(k); } });
    let s0=R.HT, s1=L-R.HT; cuts.forEach(([u, v])=>{ if(v<=c0) s0=Math.max(s0, v); else if(u>=c0) s1=Math.min(s1, u); });
    if(s1-s0<6) return no(`clear wall ${(s1-s0).toFixed(1)} ft at ${c0.toFixed(1)} of ${L.toFixed(1)}: `+cuts.map(k=>(k.who||'opening')+' '+k[0].toFixed(1)+'-'+k[1].toFixed(1)).join(', '));
    const tvB=tvs.length ? new THREE.Box3().setFromObject(tvs[0]) : null, tv={ w:tvB ? (hz ? tvB.max.x-tvB.min.x : tvB.max.z-tvB.min.z)*MMF : 1450, h:tvB ? (tvB.max.y-tvB.min.y)*MMF : 900 };
    const wallH=(typeof WALL_H==='number' ? WALL_H : 9)*MMF;
    // the design's TV wall (what this one takes the place of) is not counted against the living room's budget
    const ownTv=new Set(layer.find('.modular').filter(g=>{ const G=mine.find(x=>x.userData.node===g); if(!G) return false; const F=frameOf(G); return F && F.fw.dot(N)>0.7 && TV_ANY.test(roleOf(G)); }));
    const B=tvBudget(ownTv), small=B && (B.bhk<=2 || B.sqft<900);
    const tiers=(T.tiers||['whole', 'standard', 'compact']).filter(t=>!(t==='whole' && ((s1-s0)<12 || small)) && !(t==='standard' && (s1-s0)<9));
    const grade=C.n.getAttr('grade')||'premium'; let pick=null;
    // a standard wall that cannot carry its column on the budget is tried without it before a compact one
    const tries=[]; tiers.forEach(t=>{ tries.push([t, false]); if(t==='standard' && T.cols) tries.push([t, true]); });
    for(const [t, bare] of tries){ const K=compose(T, t, s0*MMF, s1*MMF, c0*MMF, tv, wallH, bare); if(!K) continue; K.list=priced(K, grade); K.net=Math.round(K.list*(1-(B ? B.d : 0.25)));
      if(!pick) pick=K; if(!B || K.net<=B.left){ pick=K; break; } pick=K; }
    if(!pick) return no(`nothing fits ${(s1-s0).toFixed(1)} ft (${tiers.join(', ')})`);
    window.HL_UNITS && HL_UNITS.need([...new Set(pick.parts.map(q=>q.id))]);
    // the design's units on that stretch give way (its console, panels, fillers, and any unit the wall now covers)
    const A0=pick.a0/MMF, A1=pick.a1/MMF, hidden=[]; mine.forEach(g=>{ if(!(g.userData.node.hasName && g.userData.node.hasName('modular'))) return; const F=frameOf(g); if(!F) return;
      const same=F.fw.dot(N)>0.7, back=F.P(0, -F.hd), near=Math.abs(hz ? back.z-face : back.x-face)<1.2, a=at(F.c);
      if(same && near && (a+F.hw>A0-0.3 && a-F.hw<A1+0.3 || TV_ANY.test(roleOf(g)))){ g.visible=false; hidden.push(g); } });
    // and what the design had on them (its vases, books, a plant): the look dresses the run itself
    const lo=Math.min(A0, ...hidden.map(g=>{ const F=frameOf(g)||{}; return F.c ? at(F.c)-F.hw : A0; })), hi=Math.max(A1, ...hidden.map(g=>{ const F=frameOf(g)||{}; return F.c ? at(F.c)+F.hw : A1; }));
    mine.forEach(g=>{ if(g.visible===false || tvs.includes(g) || (g.userData.node.hasName && g.userData.node.hasName('modular'))) return; const B=new THREE.Box3().setFromObject(g); if(B.isEmpty() || B.min.y<0.3) return;
      const near=hz ? Math.min(Math.abs(B.min.z-face), Math.abs(B.max.z-face)) : Math.min(Math.abs(B.min.x-face), Math.abs(B.max.x-face)), a=hz ? (B.min.x+B.max.x)/2-R.x : (B.min.z+B.max.z)/2-R.z;
      if(near<2.2 && a>lo-0.2 && a<hi+0.2 && B.max.y<wallH/MMF-0.4){ g.visible=false; hidden.push(g); } });
    const grp=new THREE.Group(); grp.userData.styling='look'; grp.userData.room=R.node; scene.add(grp);
    // the run stands for the design's TV unit (its node): a click selects that, and the look's things go on its top
    const runG=new THREE.Group(); runG.userData.node=C.g.userData.node; scene.add(runG);
    const v=new THREE.Vector3(), holders=[];
    pick.parts.forEach(q=>{ const d=MODULES[q.id], fk=finKey(q.fin)||C.n.getAttr('finish');
      if(q.role==='col'){ const holder=new THREE.Group(); holder.rotation.y=C.g.rotation.y; holder.position.copy(wallAt(q.a/MMF)); holder.userData.styling='look';
        try{ drawCol(q, holder, T.light!==false); }catch(e){ console.warn('[style3d] tv column', q.kind, e); } tintWhite(holder, fk); grp.add(holder); holders.push({ q, holder }); return; }
      let G; try{ G=buildModule3D(d, q.w/MMF, q.d/MMF, q.h/MMF, fk, grade, { node:{ getAttr:k=>k==='mountFt' ? q.mount/MMF : null } }); }catch(e){ console.warn('[style3d] tv part', q.id, e); return; }
      if(!G) return; const Bx=new THREE.Box3().setFromObject(G), bc=Bx.getCenter(v.clone());
      const holder=new THREE.Group(); holder.add(G); G.position.set(-bc.x, q.mount/MMF-Bx.min.y, -Bx.min.z); holder.rotation.y=C.g.rotation.y; holder.position.copy(wallAt(q.a/MMF));
      holder.traverse(o=>{ if(o.isMesh){ o.castShadow=true; o.receiveShadow=true; } });
      // a side that shows is laminated in the unit's shade on site, not left in the carcass's white board: the model's white
      // parts (never its glass, mirror or metal) take the unit's colour
      tintWhite(holder, fk);
      (q.role==='run' ? runG : grp).add(holder); holders.push({ q, holder }); });
    // the backdrop's joints in the look's metal (a grid for a classic wall), as js/real3d.js draws a feature wall's
    const bk=pick.back, bz=face, outN=(BACKS[T.back.kind].d+4)/MMF;
    const strip=(a, y, w, h)=>{ const mm=new THREE.Mesh(new THREE.BoxGeometry(hz ? w : 0.03, h, hz ? 0.03 : w), mat('metal:'+T.back.metal, { color:T.back.metal, metalness:0.85, roughness:0.3 })); own(mm.geometry);
      mm.position.copy(wallAt(a, y)).addScaledVector(N, outN); mm.userData.styling='look'; grp.add(mm); };
    if(T.back.metal){ const a0=(bk.a-bk.w/2)/MMF, w=bk.w/MMF, yb=bk.b/MMF, h=(bk.t-bk.b)/MMF;
      for(let i=1;i<bk.n;i++) strip(a0+w*i/bk.n, yb+h/2, 0.04, h);
      if(T.back.grid){ [1/3, 2/3].forEach(f=>strip(a0+w/2, yb+h*f, w, 0.04)); [[a0+0.03, yb+h/2, 0.06, h], [a0+w-0.03, yb+h/2, 0.06, h], [a0+w/2, yb+0.03, w, 0.06], [a0+w/2, yb+h-0.03, w, 0.06]].forEach(z=>strip(...z)); } }
    // light: a line under a floating run, washing the wall below it; a halo round the backdrop; a line under each lit shelf
    const plane=(w, h, m, a, y, off)=>{ const pl=new THREE.Mesh(new THREE.PlaneGeometry(w, h), m); own(pl.geometry); pl.position.copy(wallAt(a, y)).addScaledVector(N, off);
      pl.lookAt(pl.position.clone().add(N)); pl.userData.styling='look'; pl.renderOrder=2; grp.add(pl); return pl; };
    if(T.light!==false){
      if(pick.run.mount>0){ const a=(pick.r0+pick.run.len/2)/MMF, w=pick.run.len/MMF, y=pick.run.mount/MMF;
        const led=new THREE.Mesh(new THREE.BoxGeometry(hz ? w-0.2 : 0.02, 0.012, hz ? 0.02 : w-0.2), ledMat()); own(led.geometry); led.position.copy(wallAt(a, y-0.01)).addScaledVector(N, pick.run.d/MMF*0.75); led.userData.styling='look'; grp.add(led);
        plane(w+0.6, y+0.2, glowMat('up', 0.85), a, (y+0.2)/2, 0.012); }
      // under the canopy (its line of light drawn with it), a wash down the backdrop; else a halo round the backdrop
      if(pick.bridge){ const y=pick.bridge/MMF, w=bk.w/MMF; plane(w, 2.8, glowMat('up', 0.95), bk.a/MMF, y-1.4, 0.03); }
      else if(pick.tier!=='compact') plane(bk.w/MMF/0.7, (bk.t-bk.b)/MMF/0.8, glowMat('frame', 1), bk.a/MMF, (bk.b+bk.t)/2/MMF, 0.006); }
    // the TV hung on the backdrop: centred on it along the wall, its middle at about 1.2 m (a seated eye), its soundbar clear
    // of the run's top, before the backdrop
    const bead=T.beads && pick.tier!=='compact' ? beadPanels(T.beads, pick, tv, grp, C, wallAt, N, outN) : null, front=bead ? bead.front : 0;
    tvs.forEach(g=>{ const Bx=new THREE.Box3().setFromObject(g), bc=Bx.getCenter(v.clone()), h=Bx.max.y-Bx.min.y, lo=pick.top/MMF+0.2;
      const want=pick.tier==='compact' ? Math.max(lo, (bk.b+bk.t)/2/MMF-h/2) : Math.max(lo, 4.1-h/2), dy=want-Bx.min.y;
      const off=hz ? (side==='T' ? Bx.min.z-face : face-Bx.max.z) : (side==='L' ? Bx.min.x-face : face-Bx.max.x), push=Math.max(0, outN+front+0.04-off);
      const tc=wallAt(bk.a/MMF); g.position.x+=(hz ? tc.x-bc.x : 0)+N.x*push; g.position.z+=(hz ? 0 : tc.z-bc.z)+N.z*push; g.position.y+=dy; });
    const lib=(window.HL_CATALOGUE && HL_CATALOGUE.finish_library)||[], nm=code=>((lib.find(x=>x.code===code)||{}).name||code||'').replace(/ \((Laminate|Membrane|PU|Prelam|High Gloss)\)$/, '');
    const TIER={ whole:'Whole wall', standard:'Standard', compact:'Compact' }, m=x=>(x/1000).toFixed(1).replace(/\.0$/, '')+' m';
    const cols=pick.parts.filter(q=>q.role==='col'), said=q=>`${q.kind==='closed' && q.front==='fluted' ? 'a closed unit in the fluting' : COL_NAME[q.kind]}${q.kind==='bridge' ? '' : ' '+Math.round(q.w)+' mm'}${q.made ? ' (made to order)' : ''}`;
    const name=`${TIER[pick.tier]}, ${m(pick.a1-pick.a0)}: a ${m(pick.run.len)} ${pick.run.mount ? 'floating' : 'standing'} run in ${nm(T.unit)}, ${nm(T.back.fin)} ${T.back.kind==='fluted' ? 'fluted panelling' : 'panels'} behind the TV${pick.tier==='compact' ? '' : pick.bridge ? '' : ' to near the ceiling'}${cols.length ? ', '+cols.map(said).join(', ') : ''}${bead ? ', '+bead.said : ''}`;
    const mid=wallAt((pick.a0+pick.a1)/2/MMF);
    return { code:pick.parts.map(q=>(q.made ? 'made to order from ' : '')+MODULES[q.id].hl.code).join(' + '), made:pick.made||0, parts_:pick.parts.map(q=>({ code:MODULES[q.id].hl.code, role:q.role, kind:q.kind, w:Math.round(q.w), h:Math.round(q.h), d:Math.round(q.d), made:!!q.made, bays:q.bays||1, price:q.price })), name, tier:pick.tier, unit:nm(T.unit), panel:nm(T.back.fin), price:pick.list, net:pick.net, budget:B,
      mid, N, A:U, W:(pick.a1-pick.a0)/MMF/2, side, room:R, hidden:hidden.length, parts:holders.filter(h=>h.q.role!=='run').map(h=>h.holder).concat([runG]) }; }

  // the walk's ceilings (js/walk3d.js draws them for its camera, once it starts) over a look's room: the look's, and less grey
  function ceilings(scene){ const L=scene.userData.lookRooms; if(!L || !L.length) return;
    scene.traverse(o=>{ if(!o.isMesh || !o.parent || !o.parent.userData.walk || !o.geometry.parameters || o.geometry.parameters.height!==0.08 || o.userData.looked) return; o.userData.looked=true;
      const x=o.position.x, z=o.position.z, hit=L.find(({ R })=>x>R.x && x<R.x+R.w && z>R.z && z<R.z+R.h); if(!hit) return;
      o.material=mat('ceil:'+hit.RM.ceiling, { color:hit.RM.ceiling, emissive:shade(hit.RM.ceiling, 0.42), emissiveIntensity:1, roughness:0.96 }); }); }

  /* ---------------- a photo of the living room: at eye height across the room, the sofa and its table before you ---------------- */
  const PH={ on:false, hid:[] };
  function quiet(on, R){
    if(!on){ PH.hid.forEach(o=>{ o.visible=true; }); PH.hid=[]; return; }
    const sc=v3_scene; if(!sc) return; sc.children.forEach(g=>{ const n=g.userData.node; if(!n || !n.getAttr || g.visible===false) return; const fx=window.HL_FIXTURE && HL_FIXTURE(String(n.getAttr('skuId')||''));
      if(!fx || (fx.role!=='acSplit' && fx.role!=='ceilingFan')) return; const c=new THREE.Box3().setFromObject(g).getCenter(new THREE.Vector3());
      if(c.x>R.x && c.x<R.x+R.w && c.z>R.z && c.z<R.z+R.h){ g.visible=false; PH.hid.push(g); } }); }
  function endPhoto(){ if(!PH.on) return; PH.on=false; quiet(false); if(v3_cam && v3_cam.isPerspectiveCamera){ v3_cam.fov=62; v3_cam.updateProjectionMatrix(); } }
  function photo(){
    const sc=typeof v3_scene!=='undefined' ? v3_scene : null; if(!sc || !window.Walk3D) return false;
    const Rs=rooms(), sofas=[]; sc.children.forEach(g=>{ const n=g.userData.node; if(!g.isGroup || !n || !n.getAttr || kindOf(n)!=='sofa') return; const F=frameOf(g); if(!F) return;
      F.room=Rs.find(R=>F.c.x>=R.x && F.c.x<=R.x+R.w && F.c.z>=R.z && F.c.z<=R.z+R.h); if(F.room && isLiving(F.room)) sofas.push(F); });
    const F=sofas.sort((a, b)=>b.hw-a.hw)[0]; if(!F) return false;
    if(!Walk3D.active()) Walk3D.start(); endPhoto();
    const C=_layoutCenter(), free=(x, z)=>Walk3D._free(x+C.ctrX, z+C.ctrZ), R=F.room, ok=q=>inRoom(R, q.x, q.z, 1.0) && free(q.x, q.z);
    // from a front corner, about 37 degrees off the sofa's face, as far back as the room allows; straight on if no corner is free
    const at=F.P(0, F.hd+0.8);
    // a piece in the first few feet of the view stands in the photo's corner: the side with fewer such, then the farther
    const near=q=>{ const L=Math.hypot(at.x-q.x, at.z-q.z), ux=(at.x-q.x)/L, uz=(at.z-q.z)/L; let n=0;
      for(let t=1; t<=5; t+=0.5) for(let o=-0.5*t; o<=0.5*t; o+=0.5){ if(!free(q.x+ux*t-uz*o, q.z+uz*t+ux*o)) n++; } return n; };
    const spots=[]; [1, -1].forEach(s=>{ for(let d=12; d>=5; d-=0.5){ const q=F.P(s*0.75*d, F.hd+d); if(ok(q)){ spots.push({ q, d, n:near(q) }); break; } } });
    if(!spots.length) for(let d=11; d>=4.5; d-=0.4){ const q=F.P(0, F.hd+d); if(ok(q)){ spots.push({ q, d, n:near(q) }); break; } }
    const best=spots.sort((a, b)=>(b.d-0.4*b.n)-(a.d-0.4*a.n))[0]; if(!best) return false;
    const dist=Math.hypot(at.x-best.q.x, at.z-best.q.z), eye=4.4, pitch=Math.atan2(2.2-eye, dist);
    const el=v3_renderer && v3_renderer.domElement, aspect=el && el.clientHeight ? el.clientWidth/el.clientHeight : 1.5;
    const hf=2*Math.atan((F.hw+3)/dist), vf=Math.min(60, Math.max(42, 2*Math.atan(Math.tan(hf/2)/aspect)*180/Math.PI));
    Walk3D.look({ x:best.q.x+C.ctrX, y:best.q.z+C.ctrZ }, { x:at.x+C.ctrX, y:at.z+C.ctrZ });
    setTimeout(()=>{ if(!v3_cam || !v3_cam.isPerspectiveCamera) return; v3_cam.position.y=eye; v3_cam.rotation.x=pitch; v3_cam.fov=vf; v3_cam.updateProjectionMatrix(); PH.on=true; quiet(true, R); }, 450);
    return true; }
  // a photo of the TV wall: across the room from it, a little to one side, the whole wall and a foot or two either side in
  // the frame (over the sofa, as a photographer stands behind it)
  function photoTv(){
    const sc=typeof v3_scene!=='undefined' ? v3_scene : null, T=sc && (sc.userData.lookTv||[])[0]; if(!T || !window.Walk3D) return false;
    if(!Walk3D.active()) Walk3D.start(); endPhoto();
    const C=_layoutCenter(), free=(x, z)=>Walk3D._free(x+C.ctrX, z+C.ctrZ), R=T.room;
    const el=v3_renderer && v3_renderer.domElement, aspect=el && el.clientHeight ? el.clientWidth/el.clientHeight : 1.5;
    const spot=(D, k)=>T.mid.clone().addScaledVector(T.N, D).addScaledVector(T.A, k*D);
    // standing behind the sofa is fine (the camera is above its back): only the room's walls and the tall pieces stop it
    const tall=(x, z)=>v3_scene.children.some(g=>{ const n=g.userData.node; if(!g.visible || !n || !n.getAttr) return false; const B=new THREE.Box3().setFromObject(g);
      return B.max.y>4.2 && x>B.min.x-0.4 && x<B.max.x+0.4 && z>B.min.z-0.4 && z<B.max.z+0.4; });
    let best=null; for(const k of [0.2, -0.2, 0]) for(let D=Math.min(16, (T.W+5)*1.8); D>=5; D-=0.5){ const q=spot(D, k); if(inRoom(R, q.x, q.z, 0.6) && !tall(q.x, q.z)){ if(!best || D>best.D) best={ q, D }; break; } }
    if(!best) return false;
    const at=T.mid.clone().addScaledVector(T.N, 0.8), dist=Math.hypot(at.x-best.q.x, at.z-best.q.z), eye=4.4, pitch=Math.atan2(3.3-eye, dist);
    const hf=2*Math.atan((T.W+4.5)/dist), vf=Math.min(62, Math.max(40, 2*Math.atan(Math.tan(hf/2)/aspect)*180/Math.PI));
    Walk3D.look({ x:best.q.x+C.ctrX, y:best.q.z+C.ctrZ }, { x:at.x+C.ctrX, y:at.z+C.ctrZ });
    setTimeout(()=>{ if(!v3_cam || !v3_cam.isPerspectiveCamera) return; v3_cam.position.y=eye; v3_cam.rotation.x=pitch; v3_cam.fov=vf; v3_cam.updateProjectionMatrix(); PH.on=true; quiet(true, R); clearView(T); }, 450);
    return true; }
  // a photo of the kitchen as the boards take one: from its way in (the door, else its most open side), at a standing eye,
  // looking across to the far wall, wide enough for the runs either side and the floor before them
  function photoKitchen(){
    const sc=typeof v3_scene!=='undefined' ? v3_scene : null; if(!sc || !window.Walk3D) return false;
    const Rs=rooms().filter(R=>R.kind==='kitchen').sort((a, b)=>b.w*b.h-a.w*a.h), R=Rs[0]; if(!R) return false;
    if(!Walk3D.active()) Walk3D.start(); endPhoto();
    const C=_layoutCenter(), free=(x, z)=>Walk3D._free(x+C.ctrX, z+C.ctrZ);
    const ins={ T:[0, 1], B:[0, -1], L:[1, 0], R:[-1, 0] }, wallOf=(sd, a)=>sd==='T' ? [R.x+a, R.z] : sd==='B' ? [R.x+a, R.z+R.h] : sd==='L' ? [R.x, R.z+a] : [R.x+R.w, R.z+a];
    // the units along each side: the photo is taken from the side with the fewest, through its door where it has one
    const units=sd=>sc.children.filter(g=>{ const n=g.userData.node; if(!g.isGroup || !n || !n.hasName || !n.hasName('modular') || g.visible===false) return false; const B=new THREE.Box3().setFromObject(g), c=B.getCenter(new THREE.Vector3());
      if(!(c.x>R.x && c.x<R.x+R.w && c.z>R.z && c.z<R.z+R.h)) return false; return sd==='T' ? c.z<R.z+2.2 : sd==='B' ? c.z>R.z+R.h-2.2 : sd==='L' ? c.x<R.x+2.2 : c.x>R.x+R.w-2.2; }).length;
    const doors=R.ops.filter(o=>o.type!=='window' && ins[o.side]), sides=['T', 'B', 'L', 'R'].map(sd=>({ sd, n:units(sd), door:doors.find(o=>o.side===sd) }))
      .sort((a, b)=>(a.door ? 0 : 1)-(b.door ? 0 : 1) || a.n-b.n);
    const S=sides[0], along=S.sd==='T'||S.sd==='B' ? R.w : R.h, a=S.door ? S.door.c : along/2, [ix, iz]=ins[S.sd], [wx, wz]=wallOf(S.sd, a);
    // just inside the way in (the door's frame out of the picture), else as near it as is free, looking at the far wall's middle
    let q=null; for(const k of [-0.8, -0.5, -1.1, -1.5, -2.0, 0.3, 1.0]){ const x=wx-ix*k, z=wz-iz*k; if(free(x, z)){ q={ x, z }; break; } } if(!q) q={ x:wx+ix*1.2, z:wz+iz*1.2 };
    const deep=S.sd==='T'||S.sd==='B' ? R.h : R.w, at={ x:S.sd==='T'||S.sd==='B' ? R.x+R.w/2 : R.x+(S.sd==='L' ? deep-1 : 1), z:S.sd==='T'||S.sd==='B' ? R.z+(S.sd==='T' ? deep-1 : 1) : R.z+R.h/2 };
    const dist=Math.hypot(at.x-q.x, at.z-q.z), eye=5.1, pitch=Math.atan2(2.9-eye, dist), wide=S.sd==='T'||S.sd==='B' ? R.w : R.h;
    const el=v3_renderer && v3_renderer.domElement, aspect=el && el.clientHeight ? el.clientWidth/el.clientHeight : 1.5;
    const hf=2*Math.atan((wide/2+0.6)/Math.max(2, dist*0.55)), vf=Math.min(74, Math.max(52, 2*Math.atan(Math.tan(hf/2)/aspect)*180/Math.PI));
    Walk3D.look({ x:q.x+C.ctrX, y:q.z+C.ctrZ }, { x:at.x+C.ctrX, y:at.z+C.ctrZ });
    setTimeout(()=>{ if(!v3_cam || !v3_cam.isPerspectiveCamera) return; v3_cam.position.y=eye; v3_cam.rotation.x=pitch; v3_cam.fov=vf; v3_cam.updateProjectionMatrix(); PH.on=true; quiet(true, R); }, 450);
    return true; }
  // what stands between the camera and the TV wall at eye height (a tall plant, a floor lamp) is out of the photo: rays from
  // the camera to the wall, and the small thing each meets first
  function clearView(T){ const sc=v3_scene, cam=v3_cam.position.clone(), mine=new Set(); (T.parts||[]).forEach(p=>p.traverse(o=>mine.add(o)));
    const size=o=>{ const B=new THREE.Box3().setFromObject(o); return { B, w:Math.max(B.max.x-B.min.x, B.max.z-B.min.z) }; };
    [-0.4, -0.15, 0.15, 0.4].forEach(f=>[3.4, 4.6].forEach(y=>{ const t=T.mid.clone().addScaledVector(T.A, f*T.W*2).setY(y), d=t.clone().sub(cam), far=d.length()*0.8;
      ray.set(cam, d.normalize()); ray.far=far; const h=ray.intersectObjects(sc.children, true).find(i=>shown(i.object) && !mine.has(i.object) && i.object.isMesh && !(i.object.material && (i.object.material.transparent || i.object.material.blending===THREE.AdditiveBlending)));
      if(!h) return; let o=h.object; while(o.parent && o.parent!==sc && size(o.parent).w<3.5) o=o.parent; const z=size(o);
      if(z.w<3.5 && z.B.max.y>2.6 && z.B.min.y<1){ o.visible=false; PH.hid.push(o); } }));
    // and the look's floor plants within a few steps before it (one fills the photo's corner)
    const fw=new THREE.Vector3(); v3_cam.getWorldDirection(fw); fw.setY(0).normalize();
    sc.traverse(o=>{ if(!(o.userData && o.userData.plant) || !o.visible) return; const q=new THREE.Box3().setFromObject(o).getCenter(new THREE.Vector3()), dx=q.x-cam.x, dz=q.z-cam.z, along=dx*fw.x+dz*fw.z;
      if(along>-0.5 && Math.hypot(dx, dz)<8){ o.visible=false; PH.hid.push(o); } }); }
  // a look's light: the sky's and the bounce's colour warm, as the boards' rooms are lit (the light's strength stays js/light3d.js's)
  const WARM={ sky:0xf7e7cf, ground:0xb8936a, fill:0xf3e2c8 };
  function warm(sc){ if(!sc.userData.lookRooms || !sc.userData.lookRooms.length) return; let w=sc.userData.lookWarm;
    if(!w){ w=sc.userData.lookWarm={ h:[], d:[] }; sc.traverse(n=>{ if(n.isHemisphereLight) w.h.push(n); else if(n.isDirectionalLight && !n.castShadow) w.d.push(n); }); }
    w.h.forEach(n=>{ if(n.color.getHex()!==WARM.sky) n.color.setHex(WARM.sky); if(n.groundColor.getHex()!==WARM.ground) n.groundColor.setHex(WARM.ground); });
    w.d.forEach(n=>{ if(n.color.getHex()!==WARM.fill) n.color.setHex(WARM.fill); }); }

  /* ---------------- the Style menu, beside Light ---------------- */
  const BOX=()=>typeof v3_container!=='undefined' ? v3_container : null;
  function place(el){ const lt=document.getElementById('v3Light'), box=BOX(); if(!box) return;
    if(lt && lt.offsetWidth){ el.style.left=(lt.offsetLeft+(lt.querySelector('.lt-b')||lt).offsetWidth+8)+'px'; el.style.top=lt.offsetTop+'px'; } else { el.style.left='12px'; el.style.top='56px'; } }
  function ui(){ const box=BOX(); if(!box) return; let el=document.getElementById('v3Style');
    if(!el){ el=document.createElement('div'); el.id='v3Style'; box.appendChild(el);
      const st=document.createElement('style'); st.textContent=`
      #v3Style{ position:absolute; z-index:4; font:700 12.5px Lato,Arial; color:#33363d; }
      #v3Style .st-b{ display:flex; align-items:center; gap:6px; background:rgba(236,239,244,.94); border:1px solid #e3e6ec; border-radius:11px; padding:3px; box-shadow:0 6px 18px -10px rgba(20,30,60,.45); cursor:pointer; }
      #v3Style .st-b span{ background:#fff; border-radius:8px; padding:6px 11px; color:#284180; box-shadow:0 1px 3px rgba(20,30,60,.18); white-space:nowrap; }
      #v3Style .st-b i{ font-style:normal; color:#8a8f96; padding-right:6px; font-size:10px; }
      #v3Style .st-m{ position:absolute; top:calc(100% + 6px); left:0; width:268px; background:#fff; border:1px solid #e3e6ec; border-radius:12px; padding:6px; box-shadow:0 14px 34px -12px rgba(20,30,60,.45); display:none; }
      #v3Style.open .st-m{ display:block; }
      #v3Style .st-o{ display:block; width:100%; border:none; background:none; border-radius:8px; padding:7px 8px; cursor:pointer; text-align:left; font:700 12.5px Lato,Arial; color:#1b2230; }
      #v3Style .st-o:hover{ background:#f5f8fe; } #v3Style .st-o.on{ background:#EAF4FB; color:#284180; }
      #v3Style .st-o small{ display:block; font-weight:500; color:#646363; font-size:11px; margin-top:1px; }
      #v3Style .st-p{ border-top:1px solid #eef0f4; margin-top:4px; border-radius:0 0 8px 8px; }
      #v3Style .st-h{ padding:6px 8px 4px; color:#646363; font-weight:500; font-size:11px; border-bottom:1px solid #eef0f4; margin-bottom:4px; }
      #v3Style .st-m{ max-height:calc(100vh - 150px); overflow:auto; }
      #v3Style .st-k{ border-top:1px solid #eef0f4; margin-top:4px; padding:6px 0 2px; }
      #v3Style .st-kh{ padding:0 8px 4px; color:#1b2230; } #v3Style .st-kh small{ display:block; font-weight:500; color:#646363; font-size:11px; margin-top:2px; }
      #v3Style .st-kr{ display:flex; flex-wrap:wrap; gap:4px; padding:4px 8px; } #v3Style .st-kr span{ width:100%; color:#646363; font-weight:500; font-size:11px; }
      #v3Style .st-kr b, #v3Style .st-kx{ font-weight:700; font-size:11px; border:1px solid #e3e6ec; border-radius:7px; padding:3px 7px; cursor:pointer; color:#1b2230; background:#fff; }
      #v3Style .st-kr b.on{ background:#EAF4FB; border-color:#8CC0E5; color:#284180; } #v3Style .st-kx{ display:inline-block; margin:4px 8px 2px; color:#284180; }`;
      document.head.appendChild(st);
      el.addEventListener('click', e=>{ const kb=e.target.closest('[data-k]'); if(kb){ const [k, v]=kb.dataset.k.split(':'); kitSet(k, v||'look'); return; } const o=e.target.closest('[data-s]'); if(o){ if(o.dataset.s==='photo-match'){ el.classList.remove('open'); if(window.SCKitchenPhoto) SCKitchenPhoto.open(); return; } if(o.dataset.s==='build-kitchen'){ const B=KBUILD(), id=lookId(); if(B && id) B.apply(id); el.classList.remove('open'); return; } if(o.dataset.s==='photo') photo(); else if(o.dataset.s==='photo-tv') photoTv(); else if(o.dataset.s==='photo-kitchen') photoKitchen(); else { set(o.dataset.s); lookKitchen(o.dataset.s); } el.classList.remove('open'); return; } if(e.target.closest('.st-b')) el.classList.toggle('open'); });
      // a photo lasts until you look round or walk: the walk's own eye and lens back
      ['pointerdown', 'wheel'].forEach(t=>box.addEventListener(t, ()=>endPhoto())); document.addEventListener('keydown', ()=>endPhoto());
      ['pointerdown', 'wheel', 'keydown'].forEach(t=>el.addEventListener(t, e=>e.stopPropagation()));
      document.addEventListener('pointerdown', e=>{ if(!el.contains(e.target)) el.classList.remove('open'); });
      window.addEventListener('resize', ()=>place(el));
      const lt=document.getElementById('v3Light'); if(lt && typeof MutationObserver!=='undefined') new MutationObserver(()=>place(el)).observe(lt, { attributes:true, attributeFilter:['style'] }); }
    const id=lookId(), auto=LOOKS[FROM_THEME[themeId()] || 'simple-in'], open=el.classList.contains('open');
    el.innerHTML=`<div class="st-b" title="Styling: cushions, rugs, art, lamps, plants and things out (drawn only, never in the quote)"><span>${S.pick==='off' ? 'No styling' : id ? LOOKS[id].name : 'Style'}</span><i>▾</i></div>
      <div class="st-m"><div class="st-h">Styling, drawn only: never in the quote</div>
      <button class="st-o ${S.pick==='auto' ? 'on' : ''}" data-s="auto">The home's own look<small>${auto.name}, from its theme</small></button>
      ${Object.entries(LOOKS).map(([k, v])=>`<button class="st-o ${S.pick===k ? 'on' : ''}" data-s="${k}">${v.name}<small>${v.note}</small></button>`).join('')}
      <button class="st-o ${S.pick==='off' ? 'on' : ''}" data-s="off">No styling<small>The design as it is, nothing added</small></button>
      ${id && tvNow() ? `<button class="st-o st-p" data-s="photo-tv">Photo of the TV wall<small>${esc(tvNow())}</small></button>` : ''}
      ${id ? `<button class="st-o${tvNow() ? '' : ' st-p'}" data-s="photo">Photo of the seating<small>At eye height across the room, its lamps lit</small></button>` : ''}
      ${id && KIT[id] && kitchenNow() ? `<button class="st-o" data-s="photo-kitchen">Photo of the kitchen<small>${esc(kitchenNow())}</small></button>${kitMenu(id)}` : ''}</div>`;
    el.classList.toggle('open', open); place(el); requestAnimationFrame(()=>place(el)); }
  function set(id){ if(id!=='auto' && id!=='off' && !LOOKS[id]) return; S.pick=id; const h=homeKey(); if(id==='auto') delete S.homes[h]; else S.homes[h]=id; try{ localStorage.setItem(KEY+'.homes', JSON.stringify(S.homes)); }catch(e){}
    if(window.SC3DEdit && SC3DEdit.refresh) SC3DEdit.refresh(); else if(typeof window.refresh3DIfActive==='function') window.refresh3DIfActive(); ui(); }

  /* ---------------- the hook ---------------- */
  // not where the page is drawn for someone else: v4 for visitors' bake (its first cuts stay as they are), the engine run
  // headless, or the deployed build (a trial, so its colleagues see it only when PD switches it on there)
  const away=()=>typeof window.SC4X_BAKE==='function' || window.SC_HEADLESS || window.SC_DEPLOY;
  // the page's own build and loop, not this script's wrappers round them, when it is loaded again in place (a test reload)
  const _build=(window.SCStyle3D && SCStyle3D._raw && SCStyle3D._raw.build) || window.build3DScene;
  if(typeof _build==='function') window.build3DScene=function(){
    const r=_build.apply(this, arguments);
    if(away()) return r;
    const scene=typeof v3_scene!=='undefined' ? v3_scene : null;
    if(scene && !(window.SCReal && !SCReal.on())){ MATS.clear(); const id=lookId(); if(id) try{ dress(scene, id); scene.userData.look=id; }catch(e){ console.warn('[style3d]', e); } }
    try{ ui(); }catch(e){}
    return r;
  };
  const _loop=(window.SCStyle3D && SCStyle3D._raw && SCStyle3D._raw.loop) || window.loop3D;
  if(typeof _loop==='function') window.loop3D=function(){
    try{ const sc=typeof v3_scene!=='undefined' ? v3_scene : null; if(sc && sc.userData.lookRooms){ warm(sc); if(sc.userData.lookCeil!==sc.children.length){ sc.userData.lookCeil=sc.children.length; ceilings(sc); } } }catch(e){}
    return _loop.apply(this, arguments); };
  // the look's TV wall as the menu names it: the preset, its unit and panel shades
  // the kitchen in the menu: what the design's kitchen is (its built or catalogue style, as quoted) and a button that builds
  // the look's kitchen into the design (js/kitchen_build.js: priced, in the quote and the BOM). The look draws no kitchen of
  // its own: only the light, the things on the counter and the camera (11 Dec 2026)
  const KBUILD=()=>window.SCKitchenBuild || null;
  // a look picked builds the design's kitchen in it (PD, 11 Dec 2026: "Changing into any of these styles is not changing
  // anything in the kitchen except for the lighting ... that doesn't, again, make sense"): its fronts, counter, backsplash,
  // glass, chimney and sink into the design and its quote, as Build the kitchen did (Ctrl+Z undoes it). A look with no
  // kitchen of its own, the home's own look or no styling, leaves the kitchen as it is
  function lookKitchen(id){ try{ const B=KBUILD(), cur=B && B.current(); if(!B || !KIT[id] || !(B.ready && B.ready(id)) || (cur && cur.look===id)) return;
    if(!rooms().some(R=>R.kind==='kitchen')) return; B.apply(id); }catch(e){ console.warn('[style3d] look kitchen', e); } }
  function kitMenu(id){ const sc=typeof v3_scene!=='undefined' ? v3_scene : null, K=((sc && sc.userData.lookKitchen)||[])[0]||null, B=KBUILD(), L=B && B.ready && B.ready(id) && B.look(id), cur=B && B.current(), built=!!(cur && cur.look===id);
    return `<div class="st-k"><div class="st-kh">The kitchen${K ? `<small>${esc(kitLine(K))}</small>` : ''}</div>
      ${L ? `<button class="st-o${built ? ' on' : ''}" data-s="build-kitchen">${built ? `The design's kitchen is ${esc(L.name)}` : `Build the kitchen in ${esc(L.name)}`}<small>${built ? 'Built: its fronts in the two tones, the counter and the backsplash are in the quote. Press again to lay it again' : 'Into the design and its quote: the two tones, the counter and the backsplash, priced as the catalogue sells them. Ctrl+Z undoes it'}</small></button>` : ''}${window.SCKitchenPhoto ? '<button class="st-o" data-s="photo-match">Match a kitchen photo<small>The fronts and counter in the nearest shades we sell to a photo\'s; nothing else changes</small></button>' : ''}</div>`; }
  const money=v=>Math.abs(v)>=1e5 ? lakh(Math.abs(v)) : '₹'+Math.round(Math.abs(v)).toLocaleString('en-IN');
  function kitLine(K){ const p=[];
    p.push(K.name ? `The design's kitchen is ${K.name}` : K.style ? 'The design\'s kitchen is in its own catalogue style' : 'The design\'s kitchen as designed');
    if(K.sink && K.sink.name) p.push(`${K.sink.name} ${money(K.sink.price)}`);
    if(K.chimney) p.push(`${K.chimney.name || 'its chimney'}, its stack whole to the ceiling`);
    return p.join('; ')+'. The look adds the light and the things on the counter only.'; }
  function kitchenNow(){ const id=lookId(), B=KBUILD(), cur=B && B.current(); if(!id || !KIT[id] || !rooms().some(R=>R.kind==='kitchen')) return '';
    return cur ? `The design's kitchen, ${cur.name}, in the look's light` : 'The design\'s kitchen as quoted, in the look\'s light'; }
  function tvNow(){ const sc=typeof v3_scene!=='undefined' ? v3_scene : null, T=sc && (sc.userData.lookTv||[])[0]; return T ? (T.own ? 'The design\'s own TV unit' : `${T.name}. ${lakh(T.price)}${T.made ? ` (${lakh(T.made)} of it made to order, estimated)` : ''}, ${lakh(T.net)} after the offer${T.budget ? `, of the ${lakh(T.budget.left)} the living room has for it` : ''}`) : ''; }
  function esc(t){ return String(t).replace(/[&<>"]/g, c=>({ '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;' })[c]); }
  window.SCStyle3D={ photo, photoTv, photoKitchen, endPhoto, tv:()=>{ const sc=typeof v3_scene!=='undefined' ? v3_scene : null; return ((sc && sc.userData.lookTv)||[]).map(t=>({ code:t.code, name:t.name, tier:t.tier, unit:t.unit, panel:t.panel, price:t.price, made:t.made, net:t.net, budget:t.budget, parts:t.parts_ })); }, tvWhy:()=>{ const sc=typeof v3_scene!=='undefined' ? v3_scene : null; return (sc && sc.userData.lookTvWhy)||[]; }, tries:()=>S.tries, list:()=>Object.entries(LOOKS).map(([id, v])=>({ id, name:v.name })), current:lookId, pick:()=>S.pick, set, looks:()=>LOOKS, kitchen:()=>{ const sc=typeof v3_scene!=='undefined' ? v3_scene : null; return (sc && sc.userData.lookKitchen)||[]; }, kitSet, _raw:{ build:_build, loop:_loop } };
})();
