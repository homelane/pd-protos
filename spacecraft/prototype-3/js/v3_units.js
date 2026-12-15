/* ===================== js/v3_units.js =====================
   SpaceCraft designs kitchens with SKU Creator V3's live units, for real (PD, 11 Dec 2026: V3's work ingested into
   SpaceCraft, toward "a system which literally anybody can use to design a home"; SpaceCraft plans kitchens to V3's
   sizes). Not a preview: the first design places them, the plan and the counter follow V3's line, the 3D draws them from
   V3's own parts, the cut list and BOM carry V3's parts, and the quote prices them. The 3D preview of every loop (the "V3
   kitchen" menu, js/v3kitchen3d.js) stays for the loops PD hasn't made live.

   data/v3_catalogue.js (engine/v3-catalogue.mjs, read-only from V3): for each SpaceCraft kitchen code a live V3 loop makes
   (K1, the standard base box; K2, the base box with a full top, as of 11 Dec 2026), the V3 unit it is, with a stable id
   (loop, V3's rules version, its configuration key and settings), V3's sizes, the widths both make it at, and its parts,
   fronts and hardware at every width.

   - A V3 unit is a module of its own, v3_<the code's module id>: the same code, name and role, so it is placed, replaced
     and quoted as that code is; made to V3's sizes (box 752 on 100 mm legs, 852 to its top; 560 deep and an 18 mm front,
     578). The code's own module stays, so a home saved before keeps its units, sizes and prices (js/kept_prices.js).
     The roles a first design picks from, the palette and the kitchen kit's boxes and facades offer the V3 unit in its place.
   - Priced as the code it stands for (V3 has no price yet), on the one price version: SKU Creator V2's price for the code,
     at the size it is made (its cost at each width, height and depth, js/hl_catalogue.js HL_PRICE): V3's height at the
     code's tallest priced height where V3's is over it (852 against 850).
   - The kitchen's line: in a kitchen with a V3 unit, every unit under the counter is made to V3's line, 852 to the top and
     578 deep, a unit V3 doesn't make yet as near as its own sizes allow (its legs take up the rest: V2's legs are -10 to
     +20 mm); the counter, hob and sink sit on it (HL_TOP_UNDER). A kitchen with none keeps its own line (a home saved before).
   - Drawn from V3's parts, in the unit's finish; a side at an open end in the face colour, a skirting in the catalogue's aluminium clipped to the front of the legs (about 33 mm behind the fronts).
   - The cut list and BOM: V3's parts, fronts and hardware at the unit's width (js/cutlist.js asks SCV3.panels). Drilling
     stays V3's (typical, never a CID, never machine-ready) and is not sent.
   Without the data (a copy without it), or with ?v3=off on the page, nothing changes. Loaded after js/hl_complete.js, before the scripts that place units. */
(function(){
  const V=window.V3_CATALOGUE;
  window.SCV3={ on:false, of:()=>null, idFor:id=>id, isV3:()=>false, ids:()=>[], at:()=>null, panels:()=>null, line:()=>null, unitOf:()=>null };
  if(!V || typeof MODULES==='undefined' || !V.line || !V.units) return;
  // ?v3=off: this page on SpaceCraft's own units, to see a design both ways (a reference design's review)
  try{ if(/[?&]v3=off\b/.test(String((window.location||{}).search||''))) return; }catch(e){}
  const MMF=304.8, ft=mm=>mm/MMF, norm=s=>String(s||'').toUpperCase().replace(/[\s_]+/g, '-').replace(/-{2,}/g, '-');
  const LINE=V.line, LEGS_TAKE=20, BASE=new Set(['K1', 'K2', 'K3', 'K4', 'K5', 'K6']);   // the loops on the floor at the counter's line   // mm a V2 unit's legs make up to V3's line (its legs: 100 mm, -10 to +20)

  /* ---------------- a V3 unit at a width ---------------- */
  // its straight run of widths holding that width; between two runs (where V3's make-up changes) the nearer run carried to
  // it; outside what V3 makes, its nearest made width
  function at(U, W){
    const segs=U.segs, step=V.step||10; let s=segs.find(q=>W>=q.w0-0.01 && W<=q.w1+0.01), w=W, near=false;
    if(!s){ let bd=Infinity; segs.forEach(q=>{ const d=W<q.w0 ? q.w0-W : W-q.w1; if(d<bd){ bd=d; s=q; } });
      if(!(W>U.range[0] && W<U.range[1] && s.b && bd<=step)){ w=W<s.w0 ? s.w0 : s.w1; near=true; } }
    const f=s.b && s.w1>s.w0 ? (w-s.w0)/(s.w1-s.w0) : 0, n=s.b ? s.a.map((v, i)=>v+(s.b[i]-v)*f) : s.a;
    let i=0; const fill=o=>typeof o==='number' ? n[i++] : Array.isArray(o) ? o.map(fill) : o && typeof o==='object' ? Object.fromEntries(Object.entries(o).map(([k, v])=>[k, fill(v)])) : o;
    return { m:fill(V.shapes[s.s]), w:Math.round(w), near };
  }

  /* ---------------- the V3 modules ---------------- */
  const toV3={}, made=[];
  Object.keys(MODULES).forEach(id=>{
    const d=MODULES[id]; if(!d || d.d2!=='hl' || !d.hl || d.closureOf || d.discontinued || d.src || d.v3) return;
    const e=V.codes[norm(d.hl.code)], U=e && V.units[e.u]; if(!U) return;
    const nid='v3_'+id; if(MODULES[nid]) return;
    const S=d.sizes, wB=Math.round(d.wFt*MMF), wMm=Math.min(e.w[1], Math.max(e.w[0], wB));
    // made to V3's height and depth, priced at them by the code's own cost (its built size stays the basis HL_PRICE scales
    // from); its widths those both make
    const fix=(ax, mm)=>{ const r=S && S[ax]; return { min:mm, max:mm, step:1, built:r ? r.built : mm }; };
    // its height and depth: a base unit's the kitchen's line; a wall unit, a tall unit or a loft its own V3 box (every loop
    // live since 12 Dec 2026: the wall row, the lift-ups, the talls and the lofts come in as well), a wall unit's or a
    // loft's without legs, from the code's own mount
    const bx=U.box || { H:LINE.box, legs:LINE.legs, D:LINE.D, tf:LINE.tf }, m0=at(U, wMm).m, hung=!!m0.wall || (d.mountFt||0)>0.5;
    const HT=BASE.has(U.loop) ? LINE.top : Math.round(bx.H+(hung ? 0 : bx.legs));
    // an L corner (K6, K10) stands on a square: its depth is its other arm, along the next wall (V3's side arm, the code's
    // own depth), never a counter's (12 Dec 2026: at 578 and 348 mm its side arm stood out past its plan)
    const isL=m0.t==='L', DP=isL ? Math.round((d.hl && d.hl.d_mm) || wMm) : BASE.has(U.loop) ? LINE.depth : Math.round(bx.D+bx.tf);
    const sizes=S ? Object.assign({}, S, { w:{ min:e.w[0], max:e.w[1], step:1, built:S.w ? S.w.built : wB },   // V3's own widths, 1 mm steps (PD, 14 Dec 2026)
     
      h:fix('h', HT), d:fix('d', DP) }) : null;
    const v3={ L:isL, u:e.u, id:U.id, ref:U.ref, loop:U.loop, rules:U.rules, layout:U.layout, opening:U.opening, label:U.label, code:d.hl.code, of:id, w:e.w };
    MODULES[nid]=Object.assign({}, d, { id:nid, v3, wFt:ft(wMm), heightFt:ft(HT), depthFt:ft(DP), sizes,
      hl:Object.assign({}, d.hl, { glb:null, glb_url:null, v3:{ id:U.id, ref:U.ref, loop:U.loop, rules:U.rules } }),
      mat:`${d.mat} · made as SKU Creator V3's ${U.ref} (${U.loop}, ${U.label}, rules ${U.rules}), priced as ${d.hl.code}` });
    if(!sizes) delete MODULES[nid].sizes;
    if(window.SKU_IMG && SKU_IMG[id]) SKU_IMG[nid]=SKU_IMG[id];
    if(window.SKU_META && SKU_META[id]) SKU_META[nid]=SKU_META[id];
    toV3[id]=nid; made.push(nid);
  });
  if(!made.length) return;
  // a first design, the palette and the kitchen kit offer the V3 unit in the code's place, only on the V3 catalogue (PD,
  // 11 Dec 2026: "pass V3 catalogue as a separate catalogue altogether", picked from the top bar's Catalogue menu, so V1
  // and V2 stay as they were). On V1 or V2, and headless, the V3 modules are only there for a home made on V3: drawn,
  // cut and priced as they were made, never offered.
  const OFFER=window.SC_CATALOGUE_PICK==='v3';
  const swap=list=>{ if(Array.isArray(list)) for(let i=0;i<list.length;i++) if(toV3[list[i]]) list[i]=toV3[list[i]]; };
  if(OFFER && window.HL_ROLE) Object.values(HL_ROLE).forEach(swap);
  if(OFFER && typeof MOD_ORDER!=='undefined') swap(MOD_ORDER);
  // the old catalogue's kitchen sunset on V3 (PD, 12 Dec 2026: "We need to sunset everything from the old catalogue so that
  // it doesn't show up. We have to get everything from the new catalogue here"; the kitchen first, the rest of the home
  // after, PD's pick): on the V3 catalogue a kitchen unit V3 doesn't make is no longer offered, placed by a first design or
  // shown in the palette or the kit. A role with nothing V3 makes takes V3's nearest unit that does its job (a tall
  // pull-out or a tall drawer unit the pantry; an open wall shelf a wall unit, so the row runs on; a glass or open wall
  // corner the wall corner; a Gola L corner or a corner with drawers the L corner). The run's own parts (fillers, end
  // panels, a loft's side panels and top filler) stay: they are V3's run loop K13's parts, cut to the site. A home saved
  // with an old unit keeps it, drawn and priced as it was made (js/kept_prices.js)
  const RUN_PART=/^(kFiller|golaFiller|kWallFiller|loftSideL|loftSideR|loftBaseK|loftBaseKV|loftTopFiller)$/;
  const kitchenRole=r=>/^(k[A-Z]|gola[A-Z]|shelfOpen$|openWallShelf$|loftBox$)/.test(r||'') && !RUN_PART.test(r||'');
  const oldKitchen=id=>{ const d=MODULES[id]; return !!(d && d.hl && !d.v3 && !d.closureOf && d.d2==='hl' && (d.room==='Kitchen' || kitchenRole(d.hl.role)) && !RUN_PART.test(d.hl.role||'')); };
  const SUNSET_AS={ golaCorner:'kCorner', kCornerDrawer:'kCorner', golaTall:'kPantry', golaTallPullout:'kPantry', kTallPullout:'kPantry', kTallDrawers:'kPantry',
    shelfOpen:'kWall', openWallShelf:'kWall', kWallCornerGlass:'kWallCorner', kWallCornerOpen:'kWallCorner', golaWallCornerGlass:'golaWallCorner' };
  const sunset={ roles:{}, hidden:0 };
  if(OFFER && window.HL_ROLE){
    Object.keys(HL_ROLE).forEach(r=>{ if(!kitchenRole(r) || !Array.isArray(HL_ROLE[r])) return; const keep=HL_ROLE[r].filter(id=>!oldKitchen(id));
      if(keep.length<HL_ROLE[r].length) sunset.hidden+=HL_ROLE[r].length-keep.length; HL_ROLE[r].splice(0, HL_ROLE[r].length, ...keep); });
    Object.entries(SUNSET_AS).forEach(([r, as])=>{ const L=HL_ROLE[as]; if(Array.isArray(HL_ROLE[r]) && !HL_ROLE[r].length && Array.isArray(L) && L.length){ HL_ROLE[r].push(...L); sunset.roles[r]=as; } });
  }
  if(OFFER && typeof MOD_ORDER!=='undefined'){ const keep=MOD_ORDER.filter(id=>!oldKitchen(id)); sunset.hidden+=MOD_ORDER.length-keep.length; MOD_ORDER.splice(0, MOD_ORDER.length, ...keep); }
  window.SCV3_SUNSET=OFFER ? Object.assign(sunset, { old:oldKitchen }) : null;
  function patchKit(K){
    if(!K || K._v3) return K; K._v3=true;
    if(K.items) Object.keys(toV3).forEach(id=>{ if(K.items[id]) K.items[toV3[id]]=K.items[id]; });
    if(K.pick) Object.keys(K.pick).forEach(k=>{ const id=K.pick[k]; if(toV3[id]) K.pick[k]=toV3[id]; });
    // the old kitchen units out of the kit on V3: its boxes and facades are V3's alone (the sunset above)
    // (an old unit's entry stays while a V3 unit stands for it: a V3 unit's hl.id is the old id, and the card finds its
    // facades and openings by it. PD, 12 Dec 2026: "I can't change the accessory option from handle to push-to-open")
    if(K.items) Object.keys(K.items).forEach(id=>{ if(oldKitchen(id) && !toV3[id]) delete K.items[id]; });
    if(K.pick) Object.keys(K.pick).forEach(k=>{ if(oldKitchen(K.pick[k])) delete K.pick[k]; });
    return K;
  }
  // the kit's data loads later on the page (data/kitchen_kit.js): taken in as it arrives
  let KIT=OFFER ? patchKit(window.SC_KITCHEN_KIT) : null;
  if(OFFER) try{ Object.defineProperty(window, 'SC_KITCHEN_KIT', { configurable:true, enumerable:true, get:()=>KIT, set:v=>{ KIT=patchKit(v); } }); }catch(e){}

  const of=g=>{ const d=g && g.getAttr && MODULES[g.getAttr('modType')]; return d && d.v3 ? d : null; };

  /* ---------------- the kitchen's line ---------------- */
  // in a kitchen with a V3 unit, every unit under its counter to V3's line (852 to its top, 578 deep), its back on the
  // wall; { target, moved, stuck, v3:true }. A kitchen with none keeps js/hl_catalogue.js's own (one height, most units')
  const back=(g, D1)=>{ const D0=g.getAttr('dft'); if(D0==null || Math.abs(D1-D0)*MMF<0.5) return false;
    const r=g.rotation()*Math.PI/180, sh=(D1-D0)*FT/2; g.setAttr('dft', D1); g.offsetY(D1*FT/2);
    g.position({ x:g.x()-Math.sin(r)*sh, y:g.y()+Math.cos(r)*sh }); return true; };
  const frontGap=d=>/^gola/i.test((d.hl||{}).role||'') ? 0 : 25;            // mm from a V2 unit's front to the tip of its handles
  window.SCV3_FRONT_GAP=frontGap;
  const _level=window.HL_LEVEL;
  if(typeof _level==='function') window.HL_LEVEL=function(room){
    if(typeof layer==='undefined' || !room) return _level.apply(this, arguments);
    const us=layer.find('.modular').filter(g=>{ const d=MODULES[g.getAttr('modType')]||{}; return d.d2==='hl' && d.hl && d.hl.counter_top==='kitchen' && roomOf(g)===room; });
    if(!us.some(of)) return _level.apply(this, arguments);
    const moved=[], stuck=[];
    us.forEach(g=>{ const d=MODULES[g.getAttr('modType')], h0=Math.round(g.getAttr('hft')*MMF), d0=Math.round(g.getAttr('dft')*MMF);
      // its depth to the line only where it is a counter unit's depth: an L corner's (950) is its other leg, along the next
      // wall, and keeps it (11 Dec 2026: levelled to 720, the corner pushed the next wall's run along and left a gap)
      // and its fronts on V3's front line: a V2 unit's depth runs to its handles, its fronts 25 mm short of it
      // (js/hl_catalogue.js SHUTTER_LINE), where V3's 578 is to its front. Levelled to 578 as a number, a V2 sink unit stood
      // 27 mm behind the V3 units beside it (PD, 11 Dec 2026: "Some units are set as 2 ft depth, and some ... 1 ft 11 in.
      // Looks very odd"). A Gola unit has no handle to stand out: its depth is its front's (assumed: V2's Gola models)
      const want=d.v3 ? LINE.depth : LINE.depth+frontGap(d);
      const h=d.v3 ? LINE.top : (HL_SNAP(d, 'h', LINE.top) || h0), dp=d.v3 ? (d.v3.L ? d0 : LINE.depth) : Math.abs(d0-want)>100 ? d0 : (HL_SNAP(d, 'd', want) || d0);
      let ch=false;
      if(Math.abs(h-h0)>0.5){ g.setAttr('hft', h/MMF); ch=true; }
      if(back(g, dp/MMF)) ch=true;
      if(ch){ redrawModule(g); repriceModule(g); moved.push(`${d.hl.code} ${h0} x ${d0} → ${h} x ${dp} mm`); }
      if(Math.abs(h-LINE.top)>LEGS_TAKE || (Math.abs(d0-want)<=100 && Math.abs(dp-want)>10)) stuck.push(d.hl.code); });
    return { target:LINE.top, moved, stuck, v3:true };
  };

  /* ---------------- drawing: V3's millimetres in the unit's own frame ---------------- */
  const lin=hex=>new THREE.Color(hex).convertSRGBToLinear();
  let MAT=null;
  const std=(hex, o)=>new THREE.MeshStandardMaterial(Object.assign({ color:lin(hex), roughness:0.6, metalness:0 }, o||{}));
  const mats=()=>MAT || (MAT={ carcass:std('#e9e4db'), edge:std('#d6cfc2'), back:std('#d9d2c6', { roughness:0.8 }), alu:std('#cfd3d8', { metalness:0.8, roughness:0.35, name:'anodised aluminium' }), aluDark:std('#60656c', { metalness:0.6, roughness:0.4, name:'anodised aluminium' }),
    steel:std('#b9bec5', { metalness:0.6, roughness:0.32, name:'brushed steel' }), leg:std('#34363a', { roughness:0.5, metalness:0.1, name:'leg metal' }), wicker:std('#b98d4f', { roughness:0.85, name:'wicker' }), wickerDark:std('#8a6634', { roughness:0.9, name:'wicker' }),
    tray:std('#a3a8ae', { roughness:0.5, metalness:0.35, name:'fitting grey' }), trayWhite:std('#f2f0ec', { roughness:0.5, name:'fitting tray' }), chrome:std('#c9ced4', { metalness:0.85, roughness:0.25, name:'chrome' }),
    glass:std('#bcd6dc', { transparent:true, opacity:0.32, roughness:0.05, name:'glass' }) });
  // the hardware's materials are named for what they are: a kitchen look (js/style3d.js) paints a unit's carcass as the
  // joints' shadow and keeps a material named metal, steel, anodised or glass, so V3's handles, profiles, legs and skirting
  // stay as made
  const GEO=new Map();
  const boxGeo=(a, b, c)=>{ const k=a.toFixed(1)+'|'+b.toFixed(1)+'|'+c.toFixed(1); let g=GEO.get(k); if(!g){ if(GEO.size>4000) GEO.clear(); g=new THREE.BoxGeometry(a, b, c); GEO.set(k, g); } return g; };
  function box(g, x0, y0, z0, x1, y1, z1, mat){
    if(x1<x0) [x0, x1]=[x1, x0]; if(y1<y0) [y0, y1]=[y1, y0]; if(z1<z0) [z0, z1]=[z1, z0];
    if(x1-x0<0.05 || y1-y0<0.05 || z1-z0<0.05) return null;
    const m=new THREE.Mesh(boxGeo(x1-x0, y1-y0, z1-z0), mat); m.position.set((x0+x1)/2, (y0+y1)/2, (z0+z1)/2); m.castShadow=m.receiveShadow=true; g.add(m); return m;
  }
  function bar(g, a, b, r, mat){ const va=new THREE.Vector3(...a), vb=new THREE.Vector3(...b), len=va.distanceTo(vb); if(len<0.1) return;
    const m=new THREE.Mesh(new THREE.CylinderGeometry(r, r, len, 12), mat); m.position.copy(va).add(vb).multiplyScalar(0.5);
    m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), vb.clone().sub(va).normalize()); m.castShadow=true; g.add(m); }
  // a handle as V3 draws it: two posts out of the front and a bar across them, 20 mm past each
  function handle(g, h, zf){ const M=mats(), o=26;
    if(h[0]==='h'){ const [, x0, x1, y]=h; bar(g, [x0, y, zf], [x0, y, zf+o], 4.5, M.steel); bar(g, [x1, y, zf], [x1, y, zf+o], 4.5, M.steel); bar(g, [x0-20, y, zf+o], [x1+20, y, zf+o], 6, M.steel); return; }
    if(h[0]==='v'){ const [, x, y0, y1]=h; bar(g, [x, y0, zf], [x, y0, zf+o], 4.5, M.steel); bar(g, [x, y1, zf], [x, y1, zf+o], 4.5, M.steel); bar(g, [x, y0-20, zf+o], [x, y1+20, zf+o], 6, M.steel); } }
  // the unit: its box, its fronts in the finish (each a mesh of its own, which js/open3d.js opens), its handles, profiles,
  // legs and baskets; a side at an open end in the face colour; the skirting clipped to the front of its legs
  const OPENS={ d:'hinged', r:'drawer', p:'pullout', l:'lift', F:'flap' };   // F: a flap-down (V3's W5 TV unit bays, 13 Dec 2026)       // V3's front kinds (engine/v3-units.mjs KIND) as js/open3d.js moves them
  // a glass front's look: the glass and frame metal picked on the unit card (attrs glass, frame: js/unit_card.js), drawn by
  // the glass library as the catalogue's glass units are (js/glass3d.js, js/hl_catalogue.js glassLook); with none picked,
  // the card's own first choice. PD, 12 Dec 2026: "It's hazy, so you can't see inside ... You want to change the colours,
  // but it's not changing colours": V3's glass was one fixed milky pane in a fixed frame
  const GLASS0='cfs-glass-bronze-tinted-glass', FRAME0='champagne';               // (js/unit_card.js glassDefault)
  function glassOf(rec){ const n=rec && rec.node && rec.node.getAttr ? rec.node : null, G=window.SCGlass3D;
    const code=(n && n.getAttr('glass')) || GLASS0, frame=(n && n.getAttr('frame')) || FRAME0, M=mats();
    let glass=M.glass, alu=M.alu;
    try{ if(G && G.metal) alu=G.metal(frame); }catch(e){}
    const k=G && G.fromFinish ? G.fromFinish(code) : null;
    // each pane's glass at its own width (a fluted pane's ribs are counted across it)
    const pane=wMm=>{ try{ if(k) return G.material(k.kind, k.shade, { far:true, w:wMm/304.8, lit:true }); }catch(e){} return glass; };
    return { glass:pane(500), pane, alu, code, frame }; }
  function drawUnit(g, m, fin, face, ends, look, push){
    const M=mats(), { W, D, tf }=m, lift=m.lift||0;
    m.p.forEach(([r, x0, y0, z0, x1, y1, z1])=>{
      const open=r==='s' && ((ends.lo && x0<1) || (ends.hi && x1>W-1));
      box(g, x0, y0, z0, x1, y1, z1, open ? face : r==='b' ? M.back : M.carcass);
      // the box's front edge band stays with the box when a door opens (PD, 12 Dec 2026: "I can see a profile coming out ...
      // That used to be sealed and fixed": js/open3d.js carried it out on the front in the same plane, as js/v3kitchen3d.js marks it)
      if(!open && r!=='b' && z1>=D-0.5){ const e=box(g, x0, y0, z1-0.6, x1, y1, z1+0.01, M.edge); if(e) e.userData.openInside=true; } });
    // the reveals as the catalogue's own units have them (js/hl_catalogue.js, PD 22 Nov 2026), so a run reads the same from
    // unit to unit (PD, 12 Dec 2026: "cutting missing or non-uniform across the base ... All the inner surface cutting should
    // basically adhere to the same standards at the front"): V3's fronts stand 2 mm apart (1 mm in from each unit's edge);
    // each is drawn 1.5 mm smaller all round with a dark shadow line just behind it, so every joint reads as the catalogue's 5 mm.
    // Drawing only: the cut list and sizes stay V3's. One mesh a unit, named as js/open3d.js hides it while a front is open
    const RV=1.5, pos=[], quad=(xa, ya, xb, yb, z)=>{ pos.push(xa,ya,z, xb,ya,z, xb,yb,z, xa,ya,z, xb,yb,z, xa,yb,z); };
    // behind a glass front only a ring round its edge: a whole dark sheet there stood behind the glass and the unit read
    // black and hazy shut (PD, 12 Dec 2026: "It's hazy, so you can't see inside")
    m.f.forEach(([k, glass, x0, y0, w, h])=>{ if(k==='R') return; const xa=x0-0.5, ya=y0-0.5, xb=x0+w+0.5, yb=y0+h+0.5;
      if(!glass){ quad(xa, ya, xb, yb, D+0.3); return; } const e=12; quad(xa, ya, xb, ya+e, D+0.3); quad(xa, yb-e, xb, yb, D+0.3); quad(xa, ya+e, xa+e, yb-e, D+0.3); quad(xb-e, ya+e, xb, yb-e, D+0.3); });
    if(pos.length){ const gq=new THREE.BufferGeometry(); gq.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); gq.computeVertexNormals();
      const rv=new THREE.Mesh(gq, M.reveal || (M.reveal=new THREE.MeshStandardMaterial({ color:new THREE.Color('#1c1916').convertSRGBToLinear(), roughness:1, metalness:0 }))); rv.name='reveals'; g.add(rv); }
    // each front in a group of its own, tagged with what V3 says it is (a door, a drawer, a pull-out, a lift-up), a door's
    // hinge on the side away from its handle: js/open3d.js opens it so, never guessing from the code's name or the front's
    // shape (PD, 12 Dec 2026: an open unit's basket was opened as a drawer "because some of the rules are still persisting")
    m.f.forEach(([k, glass, x0, y0, w, h], i)=>{ const fx0=x0, fw=w, fy0=y0, fh=h;
      if(k!=='R' && w>2*RV+1 && h>2*RV+1){ x0+=RV; y0+=RV; w-=2*RV; h-=2*RV; }
      const kind=OPENS[k], fg=kind ? new THREE.Group() : g; if(kind) g.add(fg);
      if(glass){ const a=45, L=look || glassOf(null), fa=L.alu;
        box(fg, x0, y0, D, x0+a, y0+h, D+tf, fa); box(fg, x0+w-a, y0, D, x0+w, y0+h, D+tf, fa); box(fg, x0+a, y0, D, x0+w-a, y0+a, D+tf, fa); box(fg, x0+a, y0+h-a, D, x0+w-a, y0+h, D+tf, fa);
        const p=box(fg, x0+a, y0+a, D+6, x0+w-a, y0+h-a, D+11, L.pane ? L.pane(w-2*a) : L.glass); if(p){ p.castShadow=false; p.receiveShadow=false; p.renderOrder=3; p.name='scglass-pane'; } }
      else box(fg, x0, y0, D, x0+w, y0+h, D+tf, fin);
      if(!kind) return;
      let hinge='auto';
      if(kind==='hinged'){ const hd=(m.hd||[]).find(q=>q[0]==='v' && q[1]>=fx0-1 && q[1]<=fx0+fw+1 && q[3]>=fy0 && q[2]<=fy0+fh); if(hd) hinge=hd[1]>fx0+fw/2 ? 'L' : 'R'; }
      fg.userData.front=Object.assign({ id:800+i, frame:'unit', out:[0, 0, 1], kind, v3:true }, kind==='hinged' ? { hinge } : {}, kind==='lift' ? { angle:95 } : {}, kind==='flap' ? { angle:88 } : {}, glass ? { glass:true } : {}); });
    if(!push) (m.hd||[]).forEach(h=>handle(g, h, D+tf));
    (m.gp||[]).forEach(([x0, y0, x1, y1])=>{ box(g, x0, y0, D, x1, y1, D+tf+2, M.alu); box(g, x0+0.5, y0+5, D-0.2, x1-0.5, y1-6, D+tf-7, M.aluDark); });
    (m.ch||[]).forEach(([full, y0, y1, d])=>{ const x0=full ? 0 : 16, x1=full ? W : W-16; box(g, x0, y0, D-d, x1, y1, D, M.alu); box(g, x0+0.5, y0+5, D-d+6, x1-0.5, y1-3, D+0.3, M.aluDark); });
    (m.lg||[]).forEach(([x, z, h])=>{ bar(g, [x, -h, z], [x, -h+20, z], 22, M.leg); bar(g, [x, -h+20, z], [x, 0, z], 14, M.leg); });
    // a wicker basket on its runners (PD, 12 Dec 2026: "I kept this unit open, and there's still a drawer inside ... Why
    // will an open unit have a drawer like this?": js/open3d.js took its front wall for a drawer's front and put a drawer box
    // and a cutlery tray behind it). Its weave in bands, a runner on each side; tagged as a front of its own that slides
    // out with nothing added inside (inside:false), its meshes kept out of open3d's search for fronts
    (m.bk||[]).forEach(([x0, y0, z0, x1, y1, z1], i)=>{ const bg=new THREE.Group(); g.add(bg);
      box(bg, x0, y0, z0, x1, y0+8, z1, M.wickerDark);
      const h=y1-y0, bands=Math.max(2, Math.round(h/45)), bh=h/bands;
      for(let k=0;k<bands;k++){ const a=y0+8+k*bh, b=Math.min(y1, a+bh-6);
        box(bg, x0, a, z0, x0+8, b, z1, M.wicker); box(bg, x1-8, a, z0, x1, b, z1, M.wicker); box(bg, x0, a, z0, x1, b, z0+8, M.wicker); box(bg, x0, a, z1-8, x1, b, z1, M.wicker); }
      box(bg, x0+20, y1-26, z1-4, x1-20, y1-14, z1+4, M.wickerDark);                          // its grip along the front
      bg.traverse(o=>{ if(o.isMesh) o.userData.closed=true; });
      bg.userData.front={ id:900+i, frame:'unit', out:[0, 0, 1], kind:'drawer', inside:false, basket:true };
      box(g, x0-12.7, y0+18, z0, x0, y0+36, z1, M.steel); box(g, x1, y0+18, z0, x1+12.7, y0+36, z1, M.steel); });
    if(m.cf) cornerFitting(g, m, M);
    if((m.bk||[]).length || m.cf) g.userData.fitted=true;
    // the skirting in the catalogue's aluminium (js/hl_catalogue.js), clipped to the front of V3's legs: they stand 50 mm in
    // from the box (V3's legInset), so it sits about 33 mm behind the fronts, where the catalogue's own stand 66 mm back
    if(lift>20 && !m.wall){ const lf=(m.lg||[]).reduce((z, l)=>Math.max(z, l[1]+22), 0), z0=Math.min(D+tf-20-12, Math.max(D+tf-66-12, lf+2));
      const k=box(g, 0, -lift, z0, W, -2, z0+12, M.alu); if(k) k.userData.skirting=true; }
  }
  // ---- a corner fitting's trays, laid flat: a plan outline as [x, z] points (V3's web/view3d.js shapes)
  const roundRect=(x0, z0, x1, z1, r)=>{ const out=[], q=6; [[x1-r, z0+r, -90], [x1-r, z1-r, 0], [x0+r, z1-r, 90], [x0+r, z0+r, 180]].forEach(([cx, cz, a0])=>{ for(let i=0;i<=q;i++){ const a=(a0+90*i/q)*Math.PI/180; out.push([cx+r*Math.cos(a), cz+r*Math.sin(a)]); } }); return out; };
  const kidney=(L, wd, k)=>{ const n=40, out=[], half=u=>(wd/2)*(1-(1-k)*Math.exp(-((u/(0.2*L))**2))), r=wd/2, a=L/2-r;
    for(let i=0;i<=n;i++){ const u=-a+2*a*i/n; out.push([u, -half(u)]); }
    for(let i=1;i<12;i++){ const t=-Math.PI/2+Math.PI*i/12; out.push([a+r*Math.cos(t), r*Math.sin(t)*(half(a)/r)]); }
    for(let i=n;i>=0;i--){ const u=-a+2*a*i/n; out.push([u, half(u)]); }
    for(let i=1;i<12;i++){ const t=Math.PI/2+Math.PI*i/12; out.push([-a+r*Math.cos(t), r*Math.sin(t)*(half(-a)/r)]); }
    return out; };
  const threeQuarter=(R, inset=0)=>{ const out=[[inset ? -inset : 0, inset ? -inset : 0]], r=R-inset, d=inset ? Math.asin(Math.min(0.99, inset/r)) : 0; for(let i=0;i<=54;i++){ const a=Math.PI/2+d+(1.5*Math.PI-2*d)*i/54; out.push([r*Math.cos(a), r*Math.sin(a)]); } return out; };
  function slab(g, pts, hole, y, h, mat){
    const sh=new THREE.Shape(pts.map(([x, z])=>new THREE.Vector2(x, -z))); if(hole) sh.holes.push(new THREE.Path(hole.map(([x, z])=>new THREE.Vector2(x, -z))));
    const m=new THREE.Mesh(new THREE.ExtrudeGeometry(sh, { depth:h, bevelEnabled:false, curveSegments:4 }), mat); m.rotation.x=-Math.PI/2; m.position.y=y; m.castShadow=m.receiveShadow=true; m.userData.closed=true; g.add(m); return m; }
  function tray(g, [x0, z0, x1, z1, r], y, rim, mat){ slab(g, roundRect(x0, z0, x1, z1, r), null, y, 8, mat); slab(g, roundRect(x0, z0, x1, z1, r), roundRect(x0+5, z0+5, x1-5, z1-5, r-5), y+8, rim, mat); }
  // a blind corner's fitting, where V3's page draws it shut (web/view3d.js; its motion, as Hettich's videos show it, is V3's
  // page's for now): Hettich's Magic Corner, its front pair of trays in the opening and its rear pair in the blind part, its
  // posts and grab bar; or CargoMan, two S-shaped shelves with a chrome rail round each, their waists at the blind edge
  function cornerFitting(g, m, M){
    const c=m.cf, { H, D }=m, t=c.t||16, away=c.side==='R' ? 1 : -1, ow=c.ox1-c.ox0, ys=[t+70, t+(H-2*t)*0.5], W=m.W, fg=new THREE.Group(); g.add(fg);
    // they move as V3's page moves them (web/view3d.js, from Hettich's videos), once the door has swung: js/open3d.js runs
    // the unit's userData.movers with the door's open amount (PD, 13 Dec 2026: "in the magic corners of the Cargo Man, the
    // modular element has not come out")
    const ease=x=>x<0.5 ? 2*x*x : 1-Math.pow(-2*x+2, 2)/2, phase=(k, a, b)=>Math.max(0, Math.min(1, (k-a)/(b-a)));
    const movers=g.userData.movers || (g.userData.movers=[]);
    if(c.fit==='magic'){
      const fw=ow-50, fd=300, fx0=c.ox0+25, rw=ow-70, rd=380, bx0=c.side==='R' ? t+20 : W-t-20-rw;
      const front=new THREE.Group(), rear=new THREE.Group(), turn=new THREE.Group(); fg.add(turn, rear); turn.add(front);
      const px=c.side==='R' ? fx0+fw : fx0, pz=D-40-fd; turn.position.set(px, 0, pz); front.position.set(-px, 0, -pz);   // the front frame turns on its hinge-side back corner once out
      ys.forEach(y=>{ tray(front, [fx0, D-40-fd, fx0+fw, D-40, 28], y, 55, M.tray); tray(rear, [bx0, 40, bx0+rw, 40+rd, 40], y, 55, M.tray); });
      const hx=c.side==='R' ? fx0+fw-8 : fx0+8, top=ys[1]+120;
      [D-40-fd+10, D-50].forEach(z=>bar(front, [hx, ys[0], z], [hx, top, z], 9, M.tray));
      bar(front, [hx, top, D-40-fd+10], [hx, top, D-50], 9, M.tray); bar(front, [fx0+20, top-40, D-30], [fx0+fw-20, top-40, D-30], 8, M.tray);
      const rx=c.side==='R' ? bx0+10 : bx0+rw-10; [70, 30+rd].forEach(z=>bar(rear, [rx, ys[0], z], [rx, ys[1]+70, z], 8, M.tray));
      const sx=c.side==='R' ? W-t : t; box(fg, sx, ys[0]-20, D-40-fd, sx-away*14, ys[0]+20, D-4, M.steel);   // the runner on the hinge-side panel stays
      const out=fd+70, mx=(fx0+fw/2)-(bx0+rw/2), mz=(D-25)-(40+rd);
      movers.push(op=>{ const a=ease(phase(op, 0.28, 0.55)), b=ease(phase(op, 0.5, 0.64)), cx=ease(phase(op, 0.62, 0.82)), dz=ease(phase(op, 0.8, 1));
        turn.position.set(px, 0, pz+out*a); turn.rotation.y=away*b*(12*Math.PI/180); rear.position.set(mx*cx, 0, mz*dz); });
    } else if(c.fit==='cargoman'){
      const Lk=Math.min(760, W-2*t-40), wd=380, shape=kidney(Lk, wd, 0.62), inner=kidney(Lk-14, wd-14, 0.62), x0=c.ox1-away*(15+Lk/2), z0=D-45-wd/2;
      const edge=c.side==='R' ? c.ox0 : c.ox1;                                                   // the blind panel's edge
      const keys=[[x0, z0, 0], [edge+away*40, D-170, -away*0.35], [edge+away*175, D+95, -away*0.75]];
      const at=s=>{ const k=s<0.5 ? 0 : 1, u=ease(s<0.5 ? s/0.5 : (s-0.5)/0.5), A=keys[k], B=keys[k+1]; return [A[0]+(B[0]-A[0])*u, A[1]+(B[1]-A[1])*u, A[2]+(B[2]-A[2])*u]; };
      ys.forEach((y, i)=>{ const pv=new THREE.Group(); pv.position.set(x0, 0, z0); fg.add(pv); const loc=new THREE.Group(); loc.scale.x=away; pv.add(loc);
        slab(loc, shape, null, y, 8, M.trayWhite); [y+35, y+70].forEach(yy=>slab(loc, shape, inner, yy, 5, M.chrome));
        shape.filter((_, k)=>k%6===0).forEach(([u, v])=>bar(loc, [u, y+8, v], [u, y+75, v], 3, M.chrome));
        const [p0, p1]=i===0 ? [0.3, 0.68] : [0.55, 0.95];                                         // bottom shelf first
        movers.push(op=>{ const [x, z, r]=at(phase(op, p0, p1)); pv.position.set(x, 0, z); pv.rotation.y=r; }); });
    }
    fg.traverse(o=>{ if(o.isMesh) o.userData.closed=true; });
  }
  // an L corner: its L-shaped boards extruded, its folding door (leaf A on the back arm, hung on its end panel; leaf B on the
  // side arm, folding on A), as V3 builds it (src/lunit.mjs) and js/v3kitchen3d.js draws it; tagged for js/open3d.js, which
  // folds B flat on A, then swings the pair
  function drawL(g, m, fin){
    const M=mats(), { D, tf }=m, RV=1.5;
    m.p.forEach(p=>{
      if(p[0]==='L'){ const [, y0, y1, ...xy]=p, pts=[]; for(let i=0;i<xy.length;i+=2) pts.push(new THREE.Vector2(xy[i], -xy[i+1]));
        const mesh=new THREE.Mesh(new THREE.ExtrudeGeometry(new THREE.Shape(pts), { depth:y1-y0, bevelEnabled:false }), M.carcass); mesh.rotation.x=-Math.PI/2; mesh.position.y=y0; mesh.castShadow=mesh.receiveShadow=true; g.add(mesh); return; }
      const [r, x0, y0, z0, x1, y1, z1]=p; box(g, x0, y0, z0, x1, y1, z1, r==='b' ? M.back : M.carcass); });
    const A=m.f.find(f=>f[0]==='z'), B=m.f.find(f=>f[0]==='x'), ia=m.f.indexOf(A), ib=m.f.indexOf(B);
    const tag=(o, t, i)=>{ if(o && t) o.userData.front=Object.assign({ id:1000+i, v3:true }, t); return o; };
    // the folding door as V3 hangs it (its web/view3d.js): leaf A on its hinges at the back arm's end panel, leaf B on A's
    // fold hinges at the inside corner; B folds a quarter onto A, then the pair swings 95 degrees on A's hinges. Moved by
    // the drawing (userData.movers), js/open3d.js only says how far open (PD, 13 Dec 2026: the corner wall unit's door
    // "detaching", its leaves folded into each other, put together there by a guess at its joints)
    if(A && B){
      const ease=x=>x<0.5 ? 2*x*x : 1-Math.pow(-2*x+2, 2)/2, phase=(k, a, b)=>Math.max(0, Math.min(1, (k-a)/(b-a)));
      const W=m.W || (A[1]+A[3]+2), pivA=new THREE.Group(), innA=new THREE.Group(), pivB=new THREE.Group(), innB=new THREE.Group();
      g.add(pivA); pivA.add(innA); pivA.position.set(W, 0, D); innA.position.set(-W, 0, -D);
      innA.add(pivB); pivB.add(innB); pivB.position.set(D+tf, 0, D+tf); innB.position.set(-(D+tf), 0, -(D+tf));
      { const [, x0, y0, w, h]=A; box(innA, x0+RV, y0+RV, D, x0+w-RV, y0+h-RV, D+tf, fin); }
      { const [, z0, y0, w, h]=B; box(innB, D, y0+RV, z0+RV, D+tf, y0+h-RV, z0+w-RV, fin); }
      m.f.forEach((f, i)=>{ if(f===A || f===B) return; const fg=new THREE.Group(); g.add(fg); const [, x0, y0, w, h]=f; box(fg, x0+RV, y0+RV, D, x0+w-RV, y0+h-RV, D+tf, fin); tag(fg, { kind:'hinged', hinge:'auto' }, i); });
      pivA.userData.front={ id:1000+ia, v3:true, kind:'hinged', own:true, hinge:'R', out:[0, 0, 1] };
      (g.userData.movers || (g.userData.movers=[])).push(op=>{ pivB.rotation.y=(Math.PI/2)*ease(phase(op, 0, 0.22)); pivA.rotation.y=(95*Math.PI/180)*ease(phase(op, 0.16, 0.45)); });
      (m.hd||[]).forEach(h=>{ if(h[0]==='x'){ const [, z, y0, y1]=h, xf=D+tf, o=26; bar(innB, [xf, y0, z], [xf+o, y0, z], 4.5, M.steel); bar(innB, [xf, y1, z], [xf+o, y1, z], 4.5, M.steel); bar(innB, [xf+o, y0-20, z], [xf+o, y1+20, z], 6, M.steel); } else handle(innA, h, D+tf); });
      (m.gp||[]).forEach(([pl, y0, y1])=>{ if(pl==='z') box(innA, A[1], y0, D, A[1]+A[3], y1, D+tf+2, M.alu); else box(innB, D, y0, B[1], D+tf+2, y1, B[1]+B[3], M.alu); });
    } else {
    m.f.forEach((f, i)=>{ const fg=new THREE.Group(); g.add(fg);
        if(f[0]==='z'){ const [, x0, y0, w, h]=f; box(fg, x0+RV, y0+RV, D, x0+w-RV, y0+h-RV, D+tf, fin); tag(fg, B ? { kind:'hinged', hinge:'R', leaf:1000+ib, fold:'flat', angle:95 } : { kind:'hinged', hinge:'auto' }, i); }
        else { const [, z0, y0, w, h]=f; box(fg, D, y0+RV, z0+RV, D+tf, y0+h-RV, z0+w-RV, fin); tag(fg, A ? { kind:'leaf', on:1000+ia, out:[1, 0, 0] } : null, i); } });
      (m.hd||[]).forEach(h=>{ if(h[0]==='x'){ const [, z, y0, y1]=h, xf=D+tf, o=26; bar(g, [xf, y0, z], [xf+o, y0, z], 4.5, M.steel); bar(g, [xf, y1, z], [xf+o, y1, z], 4.5, M.steel); bar(g, [xf+o, y0-20, z], [xf+o, y1+20, z], 6, M.steel); } else handle(g, h, D+tf); });
      (m.gp||[]).forEach(([pl, y0, y1])=>{ const F=pl==='z' ? A : B; if(!F) return; if(pl==='z') box(g, F[1], y0, D, F[1]+F[3], y1, D+tf+2, M.alu); else box(g, D, y0, F[1], D+tf+2, y1, F[1]+F[3], M.alu); });
    }
    (m.lg||[]).forEach(([x, z, h])=>{ bar(g, [x, -h, z], [x, -h+20, z], 22, M.leg); bar(g, [x, -h+20, z], [x, 0, z], 14, M.leg); });
    // Hettich's Cargo three-quarter carousel: two trays, each on its own bearing (V3's page turns them once the door is open)
    if(m.cr){ const c=m.cr, r=c.dia/2, cg=new THREE.Group(); g.add(cg); g.userData.fitted=true;
      (c.bases||[]).forEach(b=>{ const k=new THREE.Mesh(new THREE.CylinderGeometry(45, 45, c.bearing, 20), M.tray); k.position.set(c.cx, b+c.bearing/2, c.cz); cg.add(k); });
      const outer=threeQuarter(r), innerP=threeQuarter(r, 8);
      (c.trays||[]).forEach(y=>{ const pv=new THREE.Group(); pv.position.set(c.cx, 0, c.cz); cg.add(pv);
        slab(pv, outer, null, y, 8, M.trayWhite); [y+30, y+62].forEach(yy=>slab(pv, outer, innerP, yy, 5, M.chrome));
        outer.filter((_, k)=>k%6===0).forEach(([x, z])=>bar(pv, [x, y+8, z], [x, y+67, z], 3, M.chrome)); });
      cg.traverse(o=>{ if(o.isMesh) o.userData.closed=true; }); }
  }
  // which way the code's own model opens: its open quarter on the right as you face it
  function openRight(grp){
    grp.updateMatrixWorld(true); const inv=new THREE.Matrix4().copy(grp.matrixWorld).invert(), all=new THREE.Box3(), bs=[];
    grp.traverse(o=>{ if(o.isMesh && o.visible){ const b=new THREE.Box3().setFromObject(o).applyMatrix4(inv); all.union(b); bs.push(b); } });
    if(all.isEmpty()) return true;
    const cx=(all.min.x+all.max.x)/2, cz=(all.min.z+all.max.z)/2, y0=all.min.y+(all.max.y-all.min.y)*0.3, y1=all.min.y+(all.max.y-all.min.y)*0.7;
    const fill=(xa, xb)=>bs.reduce((s, b)=>s+Math.max(0, Math.min(b.max.x, xb)-Math.max(b.min.x, xa))*Math.max(0, Math.min(b.max.z, all.max.z)-Math.max(b.min.z, cz))*Math.max(0, Math.min(b.max.y, y1)-Math.max(b.min.y, y0)), 0);
    return fill(cx, all.max.x)<=fill(all.min.x, cx);
  }
  // what the 3D view shows on its fronts: the finish (a kitchen style's shade among them), else the code's own colour
  function finishOf(def, fk){
    const F=typeof FINISHES!=='undefined' && fk && fk!=='asis' ? FINISHES[fk] : null;
    if(F && !F.gone && window.HL_shutterMat){ try{ const m=HL_shutterMat(fk, F); if(m) return m; }catch(e){} }
    return std(def.hl.shutter_hex || '#9aa3ab', { roughness:0.5 });
  }
  /* ---------------- the counter top, as V3's run loop K13 lays it ---------------- */
  // PD, 12 Dec 2026: "We have to get everything from the new catalogue here, including countertops". V3's run loop K13 lays a
  // kitchen's counter (src/run.mjs there, its numbers data/v3_catalogue.js run.counter): 600 deep over the base units, in
  // slabs at most 3,000 mm long, no piece under 300, each joint at a unit's edge and at least 100 mm clear of a cut-out (a
  // sink's 50 mm in from its unit's sides, a hob's 560 wide centred on its unit). On a kitchen with a V3 unit under it,
  // SpaceCraft's counter is that counter: its joints drawn, its pieces in the cut list. Records as a saved design keeps them
  // (feet, centred: { t, x, y, rot, wft, dft }); the counter's own, and the modules beside it.
  function counterPlan(c, mods){
    const C=V.run && V.run.counter, cd=MODULES[c.t]; if(!C || !cd || cd.d2!=='hlslab') return null;
    const L=Math.round((c.wft||cd.wFt||0)*MMF), Dc=(c.dft||cd.depthFt||0)*MMF, r=(c.rot||0)*Math.PI/180, ax=Math.cos(r), ay=Math.sin(r);
    const units=[];
    (mods||[]).forEach(o=>{ const d=MODULES[o.t]; if(!d || !d.hl || d.hl.counter_top!=='kitchen' || o===c) return;
      const w=o.wft||d.wFt||0, dd=o.dft||d.depthFt||0, q=(o.rot||0)*Math.PI/180, ux=Math.cos(q), uy=Math.sin(q), ss=[], tt=[];
      [[-1, -1], [1, -1], [1, 1], [-1, 1]].forEach(([i, j])=>{ const px=o.x+ux*w/2*i-uy*dd/2*j, py=o.y+uy*w/2*i+ux*dd/2*j, dx=px-c.x, dy=py-c.y;
        ss.push((dx*ax+dy*ay)*MMF+L/2); tt.push((-dx*ay+dy*ax)*MMF); });
      const u0=Math.max(0, Math.min(...ss)), u1=Math.min(L, Math.max(...ss));
      if(u1-u0<20 || Math.min(Dc/2, Math.max(...tt))-Math.max(-Dc/2, Math.min(...tt))<20) return;
      units.push({ x0:Math.round(u0), x1:Math.round(u1), role:d.hl.role||'', v3:!!d.v3, code:d.hl.code }); });
    if(!units.some(u=>u.v3)) return null;                                          // an old kitchen keeps its own counter
    units.sort((p, q)=>p.x0-q.x0);
    const cut=[];
    units.forEach(u=>{ const W=u.x1-u.x0;
      if(/sink/i.test(u.role)) cut.push({ kind:'sink', x0:u.x0+C.sinkIn, x1:u.x1-C.sinkIn });
      else if(/hob/i.test(u.role)) cut.push({ kind:'hob', x0:u.x0+(W-C.hob.w)/2, x1:u.x0+(W+C.hob.w)/2 }); });
    const edges=[...new Set(units.map(u=>u.x0))].filter(e=>e>=C.minPiece && e<=L-C.minPiece && cut.every(k=>e<=k.x0-C.jointClear || e>=k.x1+C.jointClear));
    const joints=[], notes=[]; let from=0;
    while(L-from>C.piece){ const e=edges.filter(x=>x>from && x-from<=C.piece).pop(); if(e==null){ notes.push(`no joint fits in the counter from ${from} mm`); break; } joints.push(e); from=e; }
    const pieces=[0, ...joints, L].slice(1).map((e, i, a)=>e-(i ? a[i-1] : 0));
    return { L, depth:Math.round(Dc), joints, pieces, cutouts:cut.map(k=>({ kind:k.kind, x0:Math.round(k.x0), x1:Math.round(k.x1) })), loop:V.run.loop, rules:V.run.rules, notes };
  }
  const recOf=g=>({ t:g.getAttr('modType'), x:g.x()/FT, y:g.y()/FT, rot:g.rotation(), wft:g.getAttr('wft'), dft:g.getAttr('dft') });
  function counterOf(n){ if(!n || !n.getAttr || typeof layer==='undefined') return null;
    const all=layer.find('.modular'), c=recOf(n); return counterPlan(c, all.filter(g=>g!==n).map(recOf)); }

  let M_SEAM=null; const _b3=window.buildModule3D;
  window.buildModule3D=function(def, L, D, H, fk, grade, rec){
    // a V3 kitchen's counter: its slab joints, a fine dark line across the top at each (V3's K13)
    if(def && def.d2==='hlslab' && rec && rec.node){ const G=_b3.apply(this, arguments); let P=null; try{ P=counterOf(rec.node); }catch(e){}
      if(G && P && P.joints.length){ const bb=new THREE.Box3().setFromObject(G); if(!bb.isEmpty()){ const Ld=L||def.wFt, Dd=bb.max.z-bb.min.z, zc=(bb.max.z+bb.min.z)/2;
        const sm=M_SEAM || (M_SEAM=new THREE.MeshStandardMaterial({ color:new THREE.Color('#2a2622').convertSRGBToLinear(), roughness:0.6, metalness:0 }));
        P.joints.forEach(j=>{ const b=new THREE.Mesh(new THREE.BoxGeometry(2/MMF, 0.6/MMF, Dd+0.4/MMF), sm); b.position.set(j/MMF-Ld/2, bb.max.y-0.2/MMF, zc); b.name='v3-counter-joint'; G.add(b); }); }
        G.userData.v3counter={ joints:P.joints, pieces:P.pieces }; }
      return G; }
    const U=def && def.v3 && unitFor(def.v3, rec && rec.node && rec.node.getAttr ? rec.node.getAttr('inside') : null);
    if(!U) return _b3.apply(this, arguments);
    const { m }=at(U, Math.round((L||def.wFt)*MMF));
    // hung lower than its catalogue mount where the site asks (a beam: js/structure.js refit keeps it on the unit)
    const MT=rec && rec.node && rec.node.getAttr && rec.node.getAttr('mountFt')!=null ? +rec.node.getAttr('mountFt') : (def.mountFt||0);
    if(m.t==='L'){ // an L corner (K6, K10): V3 builds it with its corner at the back left; turned as the code's own model
      // opens (its open quarter), its corner in the unit's corner (js/v3kitchen3d.js's preview, made real)
      let right=true; try{ const own=_b3.apply(this, [MODULES[def.v3.of] || def].concat([].slice.call(arguments, 1))); if(own) right=openRight(own); }catch(e){}
      const G=new THREE.Group(), v=new THREE.Group(), fin=finishOf(def, fk), Wft=L || def.wFt, Dft=D || def.depthFt, mirror=!right;
      v.scale.set((mirror ? -1 : 1)/MMF, 1/MMF, 1/MMF);
      v.position.set(mirror ? Wft/2 : -Wft/2, MT+(m.wall || MT>0.5 ? 0 : (m.lift||0)/MMF), -Dft/2);
      v.userData.v3=def.v3.ref; v.name='v3unit'; drawL(v, m, fin);
      G.add(v); G.userData.v3=def.v3.ref; return G; }
    let ends={ lo:false, hi:false }; try{ if(rec && rec.node && window.HL_OPEN_ENDS) ends=HL_OPEN_ENDS(rec.node) || ends; }catch(e){}
    const G=new THREE.Group(), v=new THREE.Group(), fin=finishOf(def, fk), Dft=D || def.depthFt;
    v.scale.set(1/MMF, 1/MMF, 1/MMF);
    // its width centred on the unit, its back on the unit's back line, on its legs on the floor (a wall unit from its mount)
    v.position.set(-m.W/2/MMF, MT+(m.wall ? 0 : (m.lift||0)/MMF), -Dft/2);
    v.userData.v3=def.v3.ref; v.name='v3unit';
    drawUnit(v, m, fin, fin, ends, (m.f||[]).some(f=>f[1]) ? glassOf(rec) : null, !!(rec && rec.node && rec.node.getAttr && rec.node.getAttr('push')));
    G.add(v); G.userData.v3=def.v3.ref;
    return G;
  };

  /* ---------------- what goes inside: a corner fitting, baskets or shelves ---------------- */
  // PD, 12 Dec 2026: "I am not able to use any of the accessories we built in SKU Creator V3, like Magic Corners and all
  // of those units, plus the Wicker Basket". Each V3 unit lists its alternatives inside (engine/v3-catalogue.mjs: the same
  // box, layout, opening, size and hand with shelves, Hettich's Magic Corner or CargoMan, the Cargo ¾ carousel, or 1 to 3
  // wicker baskets, each a unit V3 builds and checks). A placed unit keeps its pick as 'inside' (saved with the home);
  // its 3D, cut list and BOM are the picked unit's. Priced as the code it stands for: a fitting isn't priced yet
  function unitFor(v3, inside){ const U0=v3 && V.units[v3.u]; if(!U0) return null;
    const a=inside && (U0.alts||[]).find(x=>x.v===inside); return (a && V.units[a.u]) || U0; }
  // the choices for a placed unit at its width: [{ v, label, ok, why, on }] (null when it has none)
  function insideOf(g){
    const d=of(g); if(!d) return null; const U0=V.units[d.v3.u]; if(!U0 || !U0.alts) return null;
    const w=Math.round((g.getAttr('wft')||d.wFt)*MMF), cur=g.getAttr('inside') || U0.alts[0].v;
    return U0.alts.map(a=>{ const U=V.units[a.u], ok=!!U && w>=U.range[0]-0.5 && w<=U.range[1]+0.5;
      return { v:a.v, label:a.label, on:a.v===cur, ok, why:ok ? null : `made ${U.range[0]} to ${U.range[1]} mm wide` }; });
  }
  function setInside(g, v){
    const d=of(g); if(!d) return false; const U0=V.units[d.v3.u], a=U0 && (U0.alts||[]).find(x=>x.v===v); if(!a) return false;
    g.setAttr('inside', a.v===U0.alts[0].v ? null : a.v);
    if(typeof redrawModule==='function') redrawModule(g); if(typeof repriceModule==='function') repriceModule(g);
    return true;
  }

  /* ---------------- the cut list and BOM: V3's own parts ---------------- */
  // js/cutlist.js panelsOf asks, for a unit made as V3's: its parts (sides, bottom, rails, back, shelves: board and size),
  // its fronts (shutters and drawer fronts at V3's sizes, in the unit's fronts) and its hardware (hinges, drawer systems,
  // legs, handles, profiles, baskets, fittings), V3's at the unit's width. o: { add, eFront, eOne, BACK }
  function panels(u, o){
    const U=u && u.v3 && unitFor(u.v3, u.inside); if(!U || !o || typeof o.add!=='function') return null;
    const { m, w, near }=at(U, u.w); if(m.t!=='u') return null;
    const note=`V3 ${U.ref} (${U.loop}, rules ${U.rules})${near ? `, drawn at V3's ${w}` : ''}`;
    m.p.forEach((p, i)=>{ const [r, x0, y0, z0, x1, y1, z1]=p, [name, board]=(m.pn||[])[i] || ['Part', 16];
      const ds=[x1-x0, y1-y0, z1-z0].map(v=>Math.round(Math.abs(v)*10)/10).sort((a, b)=>a-b), L=ds[2], Wd=ds[1];
      if(r==='b') o.add(name, L, Wd, { t:board, material:o.BACK, mat:'back', face:'Liner', note });
      else o.add(name, L, Wd, { t:board, edges:o.eOne, note }); });
    m.f.forEach(([k, glass, x0, y0, fw, fh], i)=>{ o.add((m.fn||[])[i] || 'Front', fw, fh, { t:m.tf, front:true, edges:o.eFront, note }); });
    // a side nothing stands beside (an open end): a visible side panel over its carcass side, the box's height and to the
    // fronts' face, in the fronts' shade, as the catalogue's units take one (the cut list above), so the quote prices it on
    // the unit as it does theirs (js/hl_complete.js HL_SIDE_PANELS) and HomeLane's checks find it, until V3's own end
    // panels (K13, the run's parts) are live
    if(u.ends) o.add('Visible side panel', m.H, m.D+m.tf, { qty:u.ends, front:true, edges:o.eFront, note });
    const hw=(m.hw||[]).map(([item, qty])=>({ item, qty:Math.round(qty), unit:'no', code:null, v3:U.ref }));
    return hw;
  }
  // the maker's fitting picked inside a unit whose parts stay SpaceCraft's own (an L corner's carousel)
  function fittings(u){ const U=u && u.v3 && unitFor(u.v3, u.inside); if(!U) return [];
    const { m }=at(U, u.w); return (m.hw||[]).filter(([item])=>/carousel|Magic Corner|CargoMan/i.test(item)).map(([item, qty])=>({ item, qty:Math.round(qty), unit:'no', code:null, v3:U.ref })); }

  window.SCV3={ on:OFFER, made:true, data:V, line:()=>Object.assign({}, LINE), of:g=>{ const d=of(g); return d ? d.v3 : null; },
    idFor:id=>toV3[id] || id, isV3:id=>!!(MODULES[id] && MODULES[id].v3), ids:()=>made.slice(), at:(u, W)=>at(typeof u==='string' ? V.units[u] : u, W), panels, fittings, inside:insideOf, setInside, unitFor,
    unitOf:id=>{ const d=MODULES[id]; return d && d.v3 ? V.units[d.v3.u] : null; }, counter:counterOf, counterPlan, run:V.run || null,
    // a V3 drawing (engine/v3-units.mjs drawn) into a group, in V3's millimetres: the TV unit's bays use it (js/v3_tvunit.js)
    draw:(g, m, fin, push)=>drawUnit(g, m, fin, fin, { lo:true, hi:true }, null, !!push), finishOf };
})();
