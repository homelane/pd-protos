/* ===================== SpaceCraft Canvas: the rules that complete a design =====================
   PD, 17 Oct 2026: every catalogue item usable, "and the briefs ... able to actually cover some of these items as well,
   otherwise it'll still be unused". After a design is laid (buildDesign, inside the budget fit, after kitchen styles and
   what the plan learned), this pass dresses it from what the brief says, with the kinds js/hl_complete.js makes:
     appliances   the generic hob and chimney become HomeLane ones (a brief's exact role, else by budget and kitchen
                  style); an oven in the tall oven housing and a microwave in the microwave unit when the brief asks
                  (suggestions, as the fridge is)                                          signals.appliances
     curtains     every window in the rooms the brief names: a curtain pair from the rod to the floor, or a blind in
                  the window, in the look and colour asked for, else by room and how they sleep
                                                     signals.decor.curtains, .curtainLook, .pelmet (a curtain box)
     panelling    a wall of fluted strips, grooved or printed panels, painted mouldings, a dado or the TV-wall panels,
                  on the wall named (the TV's, the bed's, the dining's, the longest); in a kitchen, glass means a
                  lacquered-glass backsplash, priced by its area                            signals.decor.panelling
     partitions   between the living and dining zones, or as an entry screen: glass, jaali, storage or carved
                                                                                             signals.decor.partition
     internals    each wardrobe's bays filled (hanging, long hanging, shelves, drawers) from how they live, kept on
                  the wardrobe and priced inside its price                                   signals.internals
     furniture    the product photos they said yes to take their kind's place (sofa, bed, coffee table, dining
                  set, TV, chair) in the quote                                               signals.liked
   A field the brief leaves out leaves the design as it was. Every step notes what it did in the Space plan box.
   Loaded after js/kitchen_styles.js and before js/budget_fit.js, so the fit prices and cuts what this adds (its
   CUT_ORDER takes curtains, then panelling and partitions, before units). The field contract is in docs/07_space_rules.md. */
(function(){
  if(!window.HL_MODE) return;
  const _build = window.buildDesign;
  if(typeof _build!=='function') return;
  const cat = window.HL_CATALOGUE || {};
  const FTpx = () => (typeof FT!=='undefined' ? FT : 26);
  const defOf = g => (typeof MODULES!=='undefined' ? MODULES : {})[g.getAttr('modType')];
  const note = t => { if(window.SpaceRules && SpaceRules.note) SpaceRules.note(t); };
  const SIDE = { 0:'T', 180:'B', 270:'L', 90:'R' };
  const sideOf = g => SIDE[((Math.round(g.rotation())%360)+360)%360];
  const along = (room, side, g) => (side==='T'||side==='B') ? g.x()-room.x() : g.y()-room.y();
  const sideLen = (room, side) => (side==='T'||side==='B') ? room.width() : room.height();
  const label = r => r.getAttr('roomLabel')||'', rtype = r => r.getAttr('rtype')||'';
  // a wall's stretches between its corners and round the doors, windows and openings on it, px along it
  const wallSegments = (room, side) => { const F=FTpx(), L=sideLen(room, side), inset=(typeof WALL_HALF!=='undefined' ? WALL_HALF : 3)+1;
    const cuts=(room.openings||[]).filter(o=>o.getAttr('side')===side).map(o=>[o.getAttr('off')-(o.getAttr('wpx')||0)/2-0.15*F, o.getAttr('off')+(o.getAttr('wpx')||0)/2+0.15*F]).sort((x,y)=>x[0]-y[0]);
    const out=[]; let cur=inset; cuts.forEach(([u,v])=>{ if(u>cur) out.push([cur, Math.min(u, L-inset)]); cur=Math.max(cur, v); }); if(cur<L-inset) out.push([cur, L-inset]);
    return out.filter(([u,v])=>v-u>=2*F); };
  // a dining set, by its id or the catalogue's category (a store set is coded HLS-FUR-..., its id has no "dining" in it: PD,
  // 22 Nov 2026, the dining sets varied home to home)
  const isDin = n => { const id=(n && n.getAttr && n.getAttr('skuId'))||''; return /dining|_din_|din_\d/i.test(id) || /dining-tables/.test(((((typeof SKU_META!=='undefined' && SKU_META[id])||{}).hl)||{}).category||''); };
  window.HL_IS_DINING = isDin;
  // a sofa, by its id or its name (the theme's sofa is a store or V2 design, its id has no "sofa" in it)
  const isSofaN = n => { const id=(n && n.getAttr && n.getAttr('skuId'))||''; return /sofa|sectional/i.test(id+' '+((typeof SKUS!=='undefined' && SKUS[id])||{}).name) && !/bed/i.test(id); };
  // a paper that sits quietly in the flow of a home: a texture, a soft marble, a weave, a chevron or a layered stripe, rich or
  // a subtle pastel, never a print (PD, 22 Nov 2026: "biased towards more rich-looking or very subtle pastel and other textures,
  // not like gregarious designs, because they don't look good in the flow ever"; his examples: linen, grasscloth, plaster,
  // a soft geometric weave, marble, a gold weave). Florals, tropical leaves, motifs, damasks, kids' papers and claddings are
  // left to a person to choose; nothing near white
  window.HL_QUIET_PAPER = w=>{ if(!w || !/^(texture|marble|basketweave|chevron|stripe|abstract)$/.test(w.pattern||'')) return false;
    const n=String(w.name||'')+' '+String(w.code||''); if(/kid|tiny tots|nursery|cladding|panel|motif|floral|damask|botanical|fern|leaf|palm|tropical|autumn rain/i.test(n)) return false;
    const h=parseInt(String(w.hex||'#808080').replace('#',''), 16), lum=(0.2126*(h>>16&255)+0.7152*(h>>8&255)+0.0722*(h&255))/255; return lum<=0.9; };
  const boxOfN = n => { const b=n.getClientRect({ relativeTo:layer }); return { x:b.x, y:b.y, w:b.width, h:b.height }; };
  const hits = (n, others) => { const b=boxOfN(n); return others.some(o=>{ if(o===n) return false; const c=boxOfN(o); return b.x<c.x+c.w-2 && b.x+b.w>c.x+2 && b.y<c.y+c.h-2 && b.y+b.h>c.y+2; }); };
  const standing = n => { if(n.hasName && n.hasName('sku')) return (!n.getAttr('prop') || !!n.getAttr('stair')) && !((n.getAttr('mountFt')||0)>1.5);   // a staircase stands (js/floors.js)
    const d=defOf(n)||{}; return (d.mountFt||0)<1.5 && d.d2!=='hlcurtain' && !/^(wallPanel|flutedPanel|wallTrim|dado|tvPanel|tvWallPanel|mirrorPanel)$/.test((d.hl||{}).role||''); };
  const sig = () => (typeof currentCustomer!=='undefined' && currentCustomer && currentCustomer.signals) || {};
  const words = s => [...(s.mustHaves||[]), ...(s.stylePrefs||[])].join(' ').toLowerCase();
  const plan = () => window.HL_PLAN || {};
  const rooms = () => layer.find('.room');
  const inRoom = (room, pred) => layer.find('.modular').filter(g=>roomOf(g)===room && pred(defOf(g)||{}, g));
  const isMaster = r => /^m\.?\.?\s*bed|master/i.test(label(r));
  const masterRoom = () => { const beds=rooms().filter(r=>rtype(r)==='bed'); return beds.find(isMaster) || beds.sort((a,b)=>b.width()*b.height()-a.width()*a.height())[0] || null; };
  const scopeRooms = scope => {
    if(!scope) return [];
    if(!window.SCEngine || typeof plainRooms!=='function') return [];
    const list=Array.isArray(scope) ? scope : null, out=SCEngine.roomsForScope(plainRooms(), list ? list.filter(x=>x!=='master') : scope).map(x=>x.ref).filter(Boolean);
    if(list && list.includes('master')){ const m=masterRoom(); if(m && !out.includes(m)) out.push(m); }
    return out;
  };
  const lastModule = () => layer.find('.modular').slice(-1)[0];
  const keepIn = (g, room) => { if(!g || roomOf(g)===room) return g; const r=g.rotation()*Math.PI/180, fx=-Math.sin(r), fy=Math.cos(r);
    for(let k=1;k<=8 && roomOf(g)!==room;k++) g.position({ x:g.x()+fx*2, y:g.y()+fy*2 }); return g; };
  // a unit made to a width inside its sizes (SKU Creator's range), as the reveal makes lofts and wardrobes
  const makeWidth = (g, wft) => { const d=defOf(g); const s=d && d.sizes && d.sizes.w; let L=wft;
    if(s){ const mm=Math.round(wft*304.8); L=Math.min(s.max, Math.max(s.min, mm))/304.8; }
    g.setAttr('wft', L); g.offsetX(L*FTpx()/2); redrawModule(g); repriceModule(g); if(window.HL_MARK) HL_MARK(g); return L; };

  window.buildDesign = function(){
    const r = _build.apply(this, arguments);
    try{ complete(); }catch(e){ console.warn('[rules] complete', e); }
    return r;
  };

  function complete(){
    if(typeof layer==='undefined') return;
    const s = sig();
    // a home's theme (v4's brief names it) lays its TV wall preset first, where the wall takes one (its unit and the glass
    // cabinets either side); the brief's panelling then clads the wall behind it, and tvWallDone finishes it: glass where
    // none stands, the TV the space takes. A TV wall they said yes to is never replaced
    const items=((window.HL_CATALOGUE||{}).items)||[], likedTv=(s.liked||[]).some(c=>items.some(x=>x.code===c && x.preset && /^tv/i.test(x.role||'')));
    let themeTv=null;
    if(s.theme && !likedTv && window.SCLivingThemes && SCLivingThemes.tvWall) try{ themeTv=SCLivingThemes.tvWall(s.theme); if(themeTv) note(`Living: the theme's TV wall: ${themeTv.did.join('; ')}.`); }catch(e){ console.warn('[rules] theme TV wall', e); }
    // a home's own theme (v3's first design: js/living_themes.js home, 16 Nov 2026): the dining make, the kitchen, each bedroom's
    // wardrobe and the TV wall in its shades, before the pieces they said yes to and the colour story (v4 for visitors paints its own)
    if(s.theme && s.themeFrom==='home' && window.SCLivingThemes && SCLivingThemes.dressHome) try{ const d=SCLivingThemes.dressHome(s); if(d && d.did.length) note(`The home's look, ${d.name}: ${d.did.join('; ')}.`); }catch(e){ console.warn('[rules] home theme', e); }
    // one treatment on the TV wall (PD, 21 Nov 2026, Aston Park E7: "The wall painting looks awful and off": the brief's fluted
    // cladding over the whole wall, in the theme's panel shade, read as stripes behind the theme's TV wall): a TV wall they
    // said yes to, or the theme's, brings its own panel and the wall takes the feature colour; the brief's TV wall panelling
    // is left off, as one treatment goes on a wall behind a bed
    appliances(s); curtains(s); panelling((likedTv || themeTv) ? Object.assign({}, s, { decor:Object.assign({}, s.decor, { panelling:((s.decor||{}).panelling||[]).filter(p=>p.wall!=='tv') }) }) : s); tvWallDone(s, likedTv); partitions(s); internals(s); liked(s); livingSet(s); story(s); if(s.theme && window.SCLivingThemes && SCLivingThemes.livingPaper) try{ const lp=SCLivingThemes.livingPaper(s.theme); if(lp && lp.did.length) note(`Living: ${lp.did.join('; ')}.`); }catch(e){ console.warn('[rules] living paper', e); } sitOnTv(); faceSitting(); bedsidesMatch(); try{ const w=wholeWall(); if(w) note(`Feature walls: carried along ${w} part${w>1 ? 's' : ''} of the same wall.`); }catch(e){ console.warn('[rules] whole wall', e); } finish(s); HL_CLOSE_JOINTS(); ceilings(s); fixtures(s); glassLooks();
    // the floor round each bed, after everything is in (PD, 22 Oct 2026: "Beds need walking space all around, and nothing
    // can block the way there"): js/space_rules.js clearBeds
    try{ SR('clearBeds'); }catch(e){ console.warn('[rules] beds', e); }
    // the wardrobe runs' lofts end to end, after everything that moves or makes a wardrobe (PD, 21 Oct 2026)
    try{ HL_LOFT_ALIGN(); }catch(e){ console.warn('[rules] lofts', e); }
    try{ fillersToDepth(); }catch(e){ console.warn('[rules] filler depth', e); }
    layer.batchDraw();
  }
  // a wardrobe's filler as deep as the wardrobe beside it, its back on the wall (PD, 16 Nov 2026, Eaton Park A2a: "The
  // filler depth and the wardrobe depth are very different": SKU Creator's inset sliding filler, INSWF, is 466 mm, the 4DSF
  // slider 641, so the filler stood 175 mm back from the doors; HWF is 578 beside a 600 hinged wardrobe). Drawn at the
  // wardrobe's depth only: its price and cut list stay SKU Creator's (a deeper dft priced its open-end side panel as a
  // wardrobe's, design cases 8 and 12)
  function fillersToDepth(){
    const F=FTpx(), role=g=>(((defOf(g)||{}).hl||{}).role||''), dOf=g=>g.getAttr('dft')||(defOf(g)||{}).depthFt||0, wOf=g=>(g.getAttr('wft')||(defOf(g)||{}).wFt||0)*F;
    const ext=(r, s, g)=>{ const a=along(r, s, g), w=wOf(g); return [a-w/2, a+w/2]; }, made=[];
    layer.find('.modular').filter(g=>/^(wardrobeFiller|slidingFiller)$/.test(role(g)) && roomOf(g)).forEach(f=>{
      const r=roomOf(f), s=sideOf(f), [a, b]=ext(r, s, f), near=5/304.8*F;
      const w=layer.find('.modular').filter(g=>g!==f && roomOf(g)===r && sideOf(g)===s && /^wardrobe/.test(role(g)) && !/Filler|Loft|loft|Panel/.test(role(g)) && ((defOf(g)||{}).mountFt||0)<0.5)
        .find(g=>{ const [c, d]=ext(r, s, g); return (Math.round(g.rotation())-Math.round(f.rotation()))%360===0 && (Math.abs(c-b)<=near || Math.abs(d-a)<=near); });
      // flush with the wardrobe's doors (PD, 22 Nov 2026, Meridian Park F2: "the filler depth is off as compared to the wardrobe
      // and the loft depth"): a handled wardrobe's depth takes in its 25 mm handles, its doors 25 mm back from it, as the loft's
      // side panel over the filler stands (js/hl_catalogue.js HL_CLOSURE, the shutter line); a push-open one's doors at its depth
      // (the 3D draws it back to its wardrobe's back too: js/view3d.js, PD 23 Nov 2026)
      if(!w) return; const D=dOf(w)-(/Push|PO\b|SPO/.test(role(w)+" "+(((defOf(w)||{}).hl||{}).code||"")) ? 0 : 25/304.8), D0=dOf(f); if(!D || Math.abs(D-D0)*304.8<=2) return;
      const q=f.rotation()*Math.PI/180, sh=(D-D0)*F/2;
      f.setAttr('dft', D); f.offsetY(D*F/2); f.position({ x:f.x()-Math.sin(q)*sh, y:f.y()+Math.cos(q)*sh }); redrawModule(f);
      made.push(`${label(r)} ${((defOf(f)||{}).hl||{}).code} ${Math.round(D0*304.8)} to ${Math.round(D*304.8)} mm`); });
    if(made.length) note(`Wardrobe fillers as deep as their wardrobes, backs on the wall: ${made.join('; ')}.`);
  }

  /* ---------------- a colour story: each room's paint, the rugs ---------------- */
  // PD, 7 Nov 2026: "keep an aesthetic and a colour combination, including paint, sofa fabric, wall panelling, dining
  // table. Everything needs to follow a colour pattern. Same in the bedrooms". A story's sofa, chairs and dining set come
  // as pieces they said yes to (signals.liked), its curtains by decor.curtainLook; here its paint and rugs:
  //   decor.paint  { '<label>' | 'master' | 'bedrooms' (a list, a shade a bedroom, the biggest first) | '<type>' | '*': a
  //                paint shade's code }, in that order, on every room painted (its painting service on), priced as that paint
  //   decor.rug    { living, bed }: the rugs' colours
  //   decor.accentPaint { '<label>' | 'master' | 'bedrooms' (a list, as paint's) | '<type>' | '*': a paint shade's code }: one feature wall in a deeper shade
  //                on every painted room (PD, 12 Nov 2026: "accompany a theme with certain wall colours ... so that the room
  //                gets an accentuation from the pale, whitish standard shade"): the TV wall in the living space (the part
  //                the TV stands in), the wall behind the bed in a bedroom; never where a wallpaper is the room's feature
  function story(s){
    const P=(s.decor && s.decor.paint) || null, R=(s.decor && s.decor.rug) || null, A=(s.decor && s.decor.accentPaint) || null; if(!P && !R && !A) return;
    const shades=[]; (cat.surfaces||[]).filter(x=>x.role==='paint').forEach(p=>(p.shades||[]).forEach(sh=>shades.push(sh)));
    // a bedroom drawn in parts (a strip by its door, an alcove: one room, js/plantrace.js) is counted once, by the part its
    // bed stands in; the biggest of those first, then any part with no bed
    const bedIn=r=>layer.find('.sku').find(n=>!n.getAttr('prop') && typeof isBedSku==='function' && isBedSku(n.getAttr('skuId')) && roomOf(n)===r) || null;
    const area=r=>r.width()*r.height(), shade=code=>shades.find(x=>x.code===code),
      beds=rooms().filter(r=>rtype(r)==='bed').sort((a,b)=>(bedIn(b) ? 1 : 0)-(bedIn(a) ? 1 : 0) || area(b)-area(a));
    const done=[], before=Math.max(0, Math.floor(+s.bedroomsBefore||0));
    // a bedroom's own parts take its colour (PD, 16 Nov 2026: "the paint is not covering the walk-in space to the bedroom ...
    // if it's part of the same bedroom, paint it with the same colour"): its dressing room, a passage named for it ("M..
    // Bedroom Lobby"), or a passage that opens only onto it and its dressing room, toilet or balcony
    const norm=l=>String(l||'').toLowerCase().replace(/[^a-z0-9]/g, '');
    const ownerOf=r=>{ const t=rtype(r); if(t==='dress') return typeof dressBedroom==='function' ? dressBedroom(r) : null; if(t!=='passage' && t!=='vestibule') return null;
      const named=beds.find(b=>norm(label(r))!==norm(label(b)) && norm(label(b)) && norm(label(r)).startsWith(norm(label(b)))); if(named) return named;
      if(typeof neighborsAll!=='function') return null; const ns=neighborsAll(r).map(n=>n.node).filter(Boolean), bs=ns.filter(n=>rtype(n)==='bed');
      return bs.length===1 && ns.every(n=>['bed', 'dress', 'toilet', 'stoilet', 'balcony'].includes(rtype(n))) ? bs[0] : null; };
    if(P) rooms().forEach(r=>{ const own=ownerOf(r), host=own || r;
      if(!(host.getAttr('services')||{}).painting && !(host.getAttr('optServices')||{}).painting) return;   // quoted, or shown as a suggestion (PD, 12 Nov 2026)
      if(own && !(r.getAttr('services')||{}).painting) r.setAttr('optServices', Object.assign({}, r.getAttr('optServices')||{}, { painting:true }));
      const bi=beds.indexOf(host), code=P[label(host)] || (host===masterRoom() && P.master) || (bi>=0 && Array.isArray(P.bedrooms) && P.bedrooms.length && P.bedrooms[(bi+before) % P.bedrooms.length]) || P[rtype(host)] || P['*'];
      const sh=code && shade(code); if(!sh) return;
      r.setAttr('paint', sh.hex); r.setAttr('hlPaint', sh.code); done.push(`${label(r)} ${String(sh.name||sh.code).replace(/^paint-/, '').replace(/-/g, ' ')}`); });
    if(R) layer.find('.rug').forEach(g=>{ const room=roomOf(g), t=room && rtype(room), col=t==='bed' ? R.bed : (t==='living' || t==='dining') ? R.living : null;
      if(!col || !/^#[0-9a-f]{6}$/i.test(col)) return; g.setAttr('rugCol', col); if(typeof drawRug==='function') drawRug(g); });
    // the catalogue's wallpapers (HL_CATALOGUE.surfaces), each by its look: its ground and its motif, 3 to 2; a children's
    // paper only in a child's room; one paper to a bedroom
    // (a villa's floor after the first: the papers its floors below have, signals.usedPapers, and how many bedrooms they
    // have, signals.bedroomsBefore, so the bedroom colours go on round the theme: v4 sends them as it designs floor by floor)
    const papers=(cat.surfaces||[]).filter(x=>x.role==='wallpaper' && x.hex && !x.closed), papered=new Set(Array.isArray(s.usedPapers) ? s.usedPapers : []);
    // (the living room's own paper, its theme's, never in a bedroom too)
    try{ const lt=s.theme && window.SCLivingThemes && SCLivingThemes.theme(s.theme), lw=lt && lt.wallpaper && papers.find(w=>w.code===lt.wallpaper.code); if(lw) papered.add(lw.id); }catch(e){}
    // a larger home: 1,500 sq ft inside or more, the line v4's classy themes start at (prototype-4/external/server/themes.mjs),
    // the whole home's when the brief gives it (v4 designs a villa floor by floor); a villa always (PD, 14 Nov 2026: "villas
    // count as large")
    const inside=r=>window.PlanEdit && PlanEdit.insideFt ? PlanEdit.insideFt(r).reduce((a,b)=>a*b, 1) : Math.max(0, r.width()/FTpx()-0.4)*Math.max(0, r.height()/FTpx()-0.4);
    const large=!!s.villa || !!(window.SCFloors && SCFloors.many && SCFloors.many()) || (+s.homeSqft || rooms().filter(r=>rtype(r)!=='balcony').reduce((t,r)=>t+inside(r), 0))>=1500;
    const rgb=h=>{ const n=parseInt(String(h).replace('#',''), 16); return [n>>16&255, n>>8&255, n&255]; };
    const lookOf=w=>{ const a=rgb(w.hex), b=w.accent ? rgb(w.accent) : a; return a.map((v,i)=>0.6*v+0.4*b[i]); };
    const paperFor=(hex, r)=>{ const c=rgb(hex), kid=/kid|child|nursery/i.test(label(r)) || (typeof HL_BED_KIND==='function' && HL_BED_KIND(r)==='single');
      const d=w=>lookOf(w).reduce((t,v,i)=>t+(v-c[i])**2, 0);
      const woody=w=>/wood|cladding|teak|oak|walnut|beech|bamboo|plank|bark/i.test(String(w.name||'')+' '+String(w.code||''));   // never a wood look (PD, 16 Nov 2026)
      return papers.filter(w=>!papered.has(w.id) && !woody(w) && (window.HL_QUIET_PAPER ? HL_QUIET_PAPER(w) : (kid || w.pattern!=='kids'))).sort((x,y)=>d(x)-d(y))[0] || null; };
    if(A) rooms().forEach(r=>{ const svc=r.getAttr('services')||{}, opt=r.getAttr('optServices')||{}; if(!svc.painting && !opt.painting) return;
      const a=r.getAttr('accent'); if(a && a.wallpaper) return;                                                  // one feature wall: the wallpaper
      // each bedroom its own feature wall, the biggest first (A.bedrooms, as P.bedrooms: a whole-home theme, 14 Nov 2026)
      const t=rtype(r), bi=beds.indexOf(r), code=A[label(r)] || (r===masterRoom() && A.master) || (bi>=0 && Array.isArray(A.bedrooms) && A.bedrooms.length && A.bedrooms[(bi+before) % A.bedrooms.length]) || A[t] || A['*'], sh=code && shade(code); if(!sh) return;
      let side=null;
      // behind the bed: the wall its head is against, from how it is turned (js/space_rules.js headOf); a part of the room
      // with no bed in it takes none (PD, 14 Nov 2026: a bedroom's strip by its door had a feature wall of its own)
      if(t==='bed'){ const b=bedIn(r); side=b ? ({ 0:'T', 90:'R', 180:'B', 270:'L' })[(((Math.round((b.rotation()||0)/90)*90)%360)+360)%360] || b.getAttr('bedSide') || null : null; }
      else if(t==='living' || t==='dining'){ const tv=layer.find('.sku').find(n=>roomOf(n)===r && !n.getAttr('prop') && /^(tv|hlf_tv)/.test(n.getAttr('skuId')||''));
        side=tv ? sideOf(tv) : null; }                                                                       // the TV wall, in the part the TV is in
      if(!side) return;
      // behind a bed, the catalogue's wallpaper nearest the bedroom's colour, its base and its motif together, a different
      // paper in each bedroom (PD, 14 Nov 2026: "Every wall that is behind a bed should get close to matching wall colour
      // based on the room theme and paint ... we have built the wallpaper module with a different set of wallpapers");
      // priced as the room's wallpaper. Its paint is kept with it: the budget fit that takes the paper leaves the paint
      // In a larger home it is in the quote; in a smaller one the wall keeps its paint and the paper is a suggestion, priced
      // but not in the payable, to add from the catalogue (PD, 14 Nov 2026: "if it's a smaller home, add the wallpaper mostly
      // as an out-of-quote thing ... For a larger home, then it's okay")
      // One treatment over one complete wall in a bedroom (PD, 16 Nov 2026, on a wood-look paper behind the bed with the
      // feature colour either side of it and mouldings over both: "Without the wall cladding in between, the side shade is
      // actually quite nice ... one treatment over one complete wall and not multiple treatments"; then "the mustard stripes
      // actually looked really nice ... do that for the entire wall ... some modern treatment instead of some bad,
      // wooden-feeling finishes"): the feature colour across the whole wall behind the bed, the paper only suggested, in every
      // home (it was laid in homes of 1,500 sq ft and more, 14 Nov 2026). Panelling the brief asks for on that wall is painted
      // with it, tone on tone, in a matt painted (PU) shade that matches the feature colour, never a wood; with none that matches it
      // comes out (olive mouldings on a charcoal wall read as a second treatment)
      if(t==='bed'){ const FLAT=/^(wallPanel|flutedPanel|wallTrim|dado|wallCladding)$/;
        const panels=layer.find('.modular').filter(g=>roomOf(g)===r && sideOf(g)===side && FLAT.test(((defOf(g)||{}).hl||{}).role||''));
        if(panels.length){ const c=rgb(sh.hex), pu=(cat.finish_library||[]).filter(f=>f.finish==='pu' && /matt/i.test(f.code||'') && /^#[0-9a-f]{6}$/i.test(f.hex||''))
            .map(f=>({ f, d:Math.sqrt(rgb(f.hex).reduce((t,v,i)=>t+(v-c[i])**2, 0)) })).sort((x,y)=>x.d-y.d)[0];
          const res=pu && pu.d<=22 && window.SCFinishes && SCFinishes.paint ? SCFinishes.paint(pu.f.code, 'selected', { quiet:true, units:panels }) : null;
          if(res && res.count) done.push(`${label(r)} the brief's panelling behind the bed painted with the wall (${pu.f.name})`);
          else { panels.forEach(g=>g.destroy()); done.push(`${label(r)} the brief's panelling behind the bed left out: no painted shade near the wall's colour`); } } }
      const wp=t==='bed' ? paperFor(sh.hex, r) : null;
      // every other bedroom (the biggest first) has that paper up over the whole wall instead of the colour, still one
      // treatment, shown with the design and suggested beside the quote as before (PD, 22 Nov 2026: "and bedrooms too, paint
      // or textured wallpaper"); the others keep the colour, the paper suggested
      if(wp && bi>=0 && (bi+before)%2===0){ papered.add(wp.id);
        r.setAttr('accent', { side, col:wp.hex, hl:wp.id, wallpaper:true, paint:sh.code, paintCol:sh.hex, shown:true });
        r.setAttr('optServices', Object.assign({}, r.getAttr('optServices')||{}, { wallpaper:true }));
        done.push(`${label(r)} ${wp.name.replace(/^Wallpaper, /, '')} over the wall behind the bed (shown, suggested beside the quote), ${String(sh.name||sh.code).replace(/^paint-/, '').replace(/-/g, ' ')} its colour`); return; }
      if(wp){ papered.add(wp.id);
        r.setAttr('accent', { side, col:sh.hex, paint:sh.code, wallpaper:false, offer:{ hl:wp.id, col:wp.hex } });
        r.setAttr('optServices', Object.assign({}, r.getAttr('optServices')||{}, { wallpaper:true }));
        done.push(`${label(r)} ${String(sh.name||sh.code).replace(/^paint-/, '').replace(/-/g, ' ')} on the wall behind the bed, ${wp.name.replace(/^Wallpaper, /, '')} suggested there`); return; }
      r.setAttr('accent', { side, col:sh.hex, paint:sh.code, wallpaper:false });
      done.push(`${label(r)} ${String(sh.name||sh.code).replace(/^paint-/, '').replace(/-/g, ' ')} on the ${t==='bed' ? 'wall behind the bed' : 'TV wall'}`); });
    if(done.length) note(`The colour story's paint: ${done.join(', ')}.`);
  }

  /* ---------------- clean joints ---------------- */
  // PD, 18 Oct 2026: "the tiny margins between different modules feels glitchy ... why don't the lines between the
  // different modules placed together feel clean?" A run laid round a centred hob, chimney or sink left gaps of 20 to
  // 42 mm between units that should meet, and a gap that narrow shows the pale carcass sides of both (an end counts as
  // open, and takes its front's colour, only past 76 mm). Closed as a kitchen is fitted: a neighbour made that much wider
  // inside its range (a filler first), else a filler made to the gap (at its narrowest, a neighbour made narrower to
  // suit). Gaps up to 100 mm, unit to unit at the same height along one wall; a loft's base or top filler follows its
  // loft. Run on a fresh design and on opening a home (not a locked one). Returns how many it closed.
  const JOINT_SKIP = /Panel$|^panel|partition|divider|jaali|^curtain|pelmet|dado|wallTrim|^blind/i;
  window.HL_CLOSE_JOINTS = function(maxMm){
    if(typeof layer==='undefined' || typeof MODULES==='undefined') return 0;
    const F=FTpx(), MAX=(maxMm||100)/304.8*F, MIN=6/304.8*F,   /* up to 6 mm is a joint, as between two doors */ HR=window.HL_ROLE||{}, mmOf=px=>Math.round(px/F*304.8); let n=0; const by={};
    const info=g=>{ const d=defOf(g)||{}, h=d.hl||{}, y0=d.mountFt||0; return { g, d, h, y0, y1:y0+(g.getAttr('hft')||d.heightFt||0), side:sideOf(g), w:(g.getAttr('wft')||d.wFt||0)*F }; };
    const band=u=>u.y0<1.5 ? 'base' : u.y0<6.4 ? 'wall' : 'loft';
    // a size it is made in (a 5 mm step), never past its neighbour; widening that moves it by less than a mm is no change
    const snapW=(u, mm)=>(window.HL_SNAP && HL_SNAP(u.d, 'w', mm, 'down')) || mm;
    const can=(u, dpx)=>{ if(/[pP]ullout$/.test(u.h.role||'')) return false;   // a pull-out keeps its width (22 Nov 2026)
      const s=(u.d.sizes||{}).w || (u.d.d2==='hlfill' ? { min:30, max:300, step:1 } : null); if(!s || (s.step||1)>10 || u.d.d2==='chimney') return false; const mm=snapW(u, mmOf(u.w+dpx));   // a filler is made to any width in its range
      return mm>=s.min && mm<=s.max && (dpx<0 || mm-mmOf(u.w)>=1); };
    const move=(g, side, d)=>{ if(side==='T'||side==='B') g.x(g.x()+d); else g.y(g.y()+d); };
    // a unit made dpx wider (narrower when negative) at one edge (+1 its high edge along the wall, -1 its low); what closes
    // over or under it at that edge (a loft base, a top filler) goes with it
    const resize=(u, room, edge, dpx)=>{
      const a0=along(room, u.side, u.g), old=edge>0 ? a0+u.w/2 : a0-u.w/2, mm=snapW(u, mmOf(u.w+dpx));
      dpx=mm/304.8*F-u.w; makeWidth(u.g, mm/304.8); u.w=(u.g.getAttr('wft')||0)*F; move(u.g, u.side, edge*dpx/2);
      layer.find('.modular').filter(c=>{ const d=defOf(c)||{}; return c!==u.g && roomOf(c)===room && sideOf(c)===u.side && (d.closureOf || /^loft(Base|TopFiller)/.test((d.hl||{}).role||'')); }).forEach(c=>{
        const ca=along(room, u.side, c), cw=(c.getAttr('wft')||defOf(c).wFt)*F, ce=edge>0 ? ca+cw/2 : ca-cw/2; if(Math.abs(ce-old)>3/304.8*F) return;
        c.setAttr('wft', (cw+dpx)/F); c.offsetX((cw+dpx)/2); move(c, u.side, edge*dpx/2); redrawModule(c); repriceModule(c); });
      return dpx; };
    layer.find('.room').forEach(room=>{
      const units=layer.find('.modular').filter(g=>roomOf(g)===room).map(info).filter(u=>u.side && ['hl','hlfill','chimney'].includes(u.d.d2) && !JOINT_SKIP.test(u.h.role||'')
        && !/Curtains|Wall panelling|Partition/.test(u.h.group||'') && !(u.d.closureOf && /^loft(Base|TopFiller)/.test(u.h.role||'')));
      const groups={}; units.forEach(u=>{ const k=u.side+band(u); (groups[k]=groups[k]||[]).push(u); });
      Object.values(groups).forEach(list=>{
        const tried=new Set();
        for(let guard=0; guard<30; guard++){
          list.sort((p, q)=>(along(room, p.side, p.g)-p.w/2)-(along(room, q.side, q.g)-q.w/2));
          let pair=null;
          for(let i=1;i<list.length;i++){ const u=list[i-1], v=list[i], g=(along(room, v.side, v.g)-v.w/2)-(along(room, u.side, u.g)+u.w/2);
            const up=Math.min(u.y1, v.y1)-Math.max(u.y0, v.y0), over=g<-1/304.8*F && g>=-30/304.8*F;   // two units in one place (1 to 30 mm): they flicker, however little
            if((!over && (g<=MIN || g>MAX)) || up<0.5*Math.min(u.y1-u.y0, v.y1-v.y0) || tried.has(u.g._id+':'+v.g._id)) continue; pair={ u, v, g }; break; }
          if(!pair) break; const { u, v, g }=pair; tried.add(u.g._id+':'+v.g._id);
          const filler=x=>x.d.d2==='hlfill' || /Filler$/.test(x.h.role||''), cands=[[u, 1], [v, -1]].filter(([x])=>can(x, g)).sort((p, q)=>(filler(q[0])-filler(p[0])) || (q[0].w-p[0].w));
          if(g<0){ if(cands.length){ const [x, edge]=cands[0], did=resize(x, room, edge, g); n++; (by[label(room)]=by[label(room)]||[]).push(`${x.h.code||x.d.n} made ${mmOf(-did)} mm narrower where it overlapped`); } continue; }
          if(cands.length){ const [x, edge]=cands[0], did=resize(x, room, edge, g); n++; (by[label(room)]=by[label(room)]||[]).push(`${x.h.code||x.d.n} made ${mmOf(did)} mm wider`); continue; }
          // no neighbour can take it: a filler made to the gap, in a kitchen only (PD, 8 Nov 2026, on journey 02's living room
          // "all over the place": a 44 mm kitchen base filler stood between two living units); elsewhere the gap stays
          if(rtype(room)!=='kitchen') continue;
          const role=band(u)==='base' ? (/^gola/i.test((u.h.role||'')+(v.h.role||'')) ? 'golaFiller' : 'kFiller') : band(u)==='wall' ? 'kWallFiller' : null; let fid=role && (HR[role]||[])[0];
          if(!fid || !MODULES[fid]) continue;
          // a wall filler hangs where the units it closes between hang (the kitchen's top line, <id>-m<mm>): placed at its
          // catalogue's 1400 mm, a 29 mm filler beside the chimney hung 130 mm under the wall units it closed (PD, 15 Nov
          // 2026: "the panel above the chimney is not clean")
          if(band(u)==='wall' && window.HL_LINE_MADE){ const by=(u.d.d2==='chimney' ? v : u).d, m=Math.round((by.mountFt||0)*304.8); if(m && Math.abs(m-Math.round((MODULES[fid].mountFt||0)*304.8))>=3) fid=HL_LINE_MADE(fid, m); }
          const s=(MODULES[fid].sizes||{}).w||{ min:30 }, extra=Math.max(0, s.min/304.8*F-g);
          if(extra>0){ const sh=[[u, 1], [v, -1]].find(([x])=>can(x, -extra)); if(!sh) continue; resize(sh[0], room, sh[1], -extra); }
          const lo=along(room, u.side, u.g)+u.w/2, hi=along(room, v.side, v.g)-v.w/2, fin=(u.d.d2==='chimney' ? v : u).g;
          const f=placeModAt(fid, room, u.side, (lo+hi)/2); if(!f) continue; f.setAttrs({ finish:fin.getAttr('finish'), grade:fin.getAttr('grade') }); makeWidth(f, (hi-lo)/F);
          list.push(info(f)); n++; (by[label(room)]=by[label(room)]||[]).push(`a ${mmOf(hi-lo)} mm filler`);
        }
      });
    });
    if(n) note(`Joints closed so units meet, as a kitchen is fitted (${Object.entries(by).map(([l, a])=>`${l}: ${a.join(', ')}`).join('; ')}).`);
    return n;
  };

  /* ---------------- lofts over a wardrobe run ---------------- */
  // PD, 18 Oct 2026: design chat laid one 1000 mm loft over the middle of the dress room's 2484 mm of wardrobes; "just
  // make one loft" over them. A room's wardrobe run on a wall (its fillers too) gets lofts end to end over its whole
  // width, as few as the loft's widest allows, equal widths; the lofts there before (their finish kept) give way.
  window.HL_LOFTS_OVER = function(room, loftId){
    if(typeof layer==='undefined' || !room) return 0; const F=FTpx(), H=window.HL_ROLE||{}; let n=0;
    const isW=g=>{ const h=(defOf(g)||{}).hl||{}; return roomOf(g)===room && h.group==='Wardrobe' && !/Loft$|^wardrobeLoft|Panel$/.test(h.role||'') && ((defOf(g).mountFt||0)<1); };
    const bySide={}; layer.find('.modular').filter(isW).forEach(g=>{ const sd=sideOf(g); if(sd) (bySide[sd]=bySide[sd]||[]).push(g); });
    Object.entries(bySide).forEach(([side, ws])=>{
      const span=ws.map(g=>{ const a=along(room, side, g), w=(g.getAttr('wft')||defOf(g).wFt)*F; return [a-w/2, a+w/2]; }), lo=Math.min(...span.map(s=>s[0])), hi=Math.max(...span.map(s=>s[1]));
      // the lofts there before (loft2, loftTall1, wardrobeLoft, ...), not their panels; the side panels that closed them go
      // too, and are laid again for the new lofts (js/hl_reveal.js HL_LOFT_CLOSURES)
      const roleOf_=g=>((defOf(g)||{}).hl||{}).role||'', mine=layer.find('.modular').filter(g=>roomOf(g)===room && sideOf(g)===side);
      const old=mine.filter(g=>/^loft|Loft$/.test(roleOf_(g)) && !/^loft(Side|Base|Top)/.test(roleOf_(g)) && !(defOf(g)||{}).closureOf);
      const panels=mine.filter(g=>((defOf(g)||{}).closureOf && old.some(o=>o.getAttr('modType')===defOf(g).closureOf)) || /^loftSide/.test(roleOf_(g)));
      const id=loftId || (old[0] && old[0].getAttr('modType')) || (H.wardrobeLoft||[])[0]; if(!id || !MODULES[id]) return;
      const fin=(old[0] && old[0].getAttr('finish')) || String(ws[0].getAttr('finish')||'').replace(/:shutter$/, ':loft'), grade=ws[0].getAttr('grade');
      // each wardrobe's loft is the one over it before, else the loft that sits on its top (a low wardrobe takes a tall
      // loft: one loft for the run left the low HW-2S's floating, and it was tidied away, journey 02's Dress)
      const spanOf=g=>{ const a=along(room, side, g), w=(g.getAttr('wft')||defOf(g).wFt)*F; return [a-w/2, a+w/2]; }, was=old.map(g=>({ id:g.getAttr('modType'), s:spanOf(g) }));
      const topOf=g=>(defOf(g).mountFt||0)+(g.getAttr('hft')||defOf(g).heightFt||0);
      const lofts=[...new Set([id].concat(...['wardrobeLoft','loftTall2','loft2','loftTall1','loft1'].map(r=>H[r]||[])))].filter(x=>MODULES[x] && !MODULES[x].closed);
      const loftFor=w=>{ if(loftId) return loftId; const [p,q]=spanOf(w), o=was.find(x=>Math.min(q, x.s[1])-Math.max(p, x.s[0])>0.5*(x.s[1]-x.s[0])); if(o && MODULES[o.id]) return o.id;
        const t=topOf(w); return lofts.slice().sort((x,y)=>Math.abs((MODULES[x].mountFt||0)-t)-Math.abs((MODULES[y].mountFt||0)-t))[0] || id; };
      old.concat(panels).forEach(g=>g.destroy());
      // a loft on each wardrobe, made to it, so lofts and wardrobes are the same size and their joints line up (PD, 21 Oct
      // 2026: "make wardrobes and lofts the same size"); a wardrobe wider than a loft can be made takes equal lofts
      ws.filter(g=>!/Filler$/.test(((defOf(g)||{}).hl||{}).role||'')).sort((x,y)=>along(room, side, x)-along(room, side, y)).forEach(w=>{
        const wmm0=(w.getAttr('wft')||defOf(w).wFt)*304.8, x0=along(room, side, w)-wmm0/304.8*F/2;
        // as the reveal lays it (js/hl_reveal.js HL_LOFTS): the loft for the unit below, made to it, in pieces in line
        // with its doors where it is wider than a loft is made (a 1185 mm HW-2S is two lofts of 592, under the two-shutter
        // loft's 600 mm least: it took none)
        // (on the wardrobe as it is made, its own height and depth, not its catalogue's: a run made to one height, 15 Nov 2026)
        const pieces=!loftId && window.HL_LOFTS ? HL_LOFTS(w.getAttr('modType'), wmm0, { topFt:topOf(w), depthFt:w.getAttr('dft')||defOf(w).depthFt }) : null;
        if(pieces && pieces.length && pieces.every(x=>x.id && MODULES[x.id])){ let p=x0;
          pieces.forEach(({ id:pid, mm })=>{ const L=mm/304.8*F, g=placeModAt(pid, room, side, p+L/2); p+=L; if(!g) return; g.setAttrs({ finish:fin, grade }); makeWidth(g, mm/304.8); n++; });
          return; }
        const lid=loftFor(w), s=(MODULES[lid].sizes||{}).w||{ max:MODULES[lid].wFt*304.8, min:300 };
        const wmm=(w.getAttr('wft')||defOf(w).wFt)*304.8, k=Math.max(1, Math.ceil(wmm/s.max-1e-6)), each=wmm/k, a0=along(room, side, w)-wmm/304.8*F/2;
        if(each<s.min) return;
        for(let i=0;i<k;i++){ const g=placeModAt(lid, room, side, a0+(i+0.5)*each/304.8*F); if(!g) continue; g.setAttrs({ finish:fin, grade }); makeWidth(g, Math.floor(each)/304.8); n++; } });
    });
    if(n) note(`${label(room)}: a loft made to each wardrobe (${n}).`);
    return n;
  };

  /* ---------------- a loft made to the ceiling ---------------- */
  // A loft's stated height takes in the Loft CID's 100 mm of filler space over its frame, closed by its top filler. Made
  // from where it sits up to the ceiling, every loft's top filler is that 100 mm, and lofts on one line are one height in
  // any room (PD, 8 Nov 2026: "The fillers are tall, but then the panels are all up and down ... We can't have differential
  // height of wardrobe shutters and loft shutters anywhere in any room": on SKU Creator V2 a 650 mm loft on an 1825 mm
  // wardrobe left 268 mm over its frame, and lofts at their SKUs' own 600, 650 and 660 left top fillers of 43 to 143 mm).
  // The ceiling is the false ceiling's underside where the room has one: it goes in first and the joinery under it (PD,
  // 14 Dec 2026; js/hl_complete.js HL_JOINERY_CEIL; from 8 Nov it ran to the slab, the ceiling cut back round it). Within
  // the loft's own range of heights; returns true when it was made.
  // (a loft that can't be made down to the underside from where it sits goes to the slab, the ceiling cut round it:
  // js/hl_catalogue.js HL_LOFT_CEIL)
  const LOFT_CEIL = room => Math.round((window.HL_JOINERY_CEIL ? HL_JOINERY_CEIL(room) : (typeof WALL_H==='number' ? WALL_H : 9))*304.8);
  const LOFT_TOP = g => Math.round((window.HL_LOFT_CEIL ? HL_LOFT_CEIL(g) : (typeof WALL_H==='number' ? WALL_H : 9))*304.8);
  function loftToCeiling(g){
    const d=defOf(g); if(!d) return false; const m=Math.round((d.mountFt||0)*304.8), h=LOFT_TOP(g)-m, sh=((d.sizes||{}).h)||null;
    if(Math.abs(Math.round((g.getAttr('hft')||d.heightFt||0)*304.8)-h)<=1) return false;
    if(sh && (h<sh.min-0.5 || h>sh.max+0.5)) return false;
    const id=window.HL_LOFT_MADE && HL_LOFT_MADE(d.src || g.getAttr('modType'), Math.round((g.getAttr('dft')||d.depthFt)*304.8), m, h);
    if(id && MODULES[id]) g.setAttr('modType', id);
    g.setAttr('hft', h/304.8); redrawModule(g); repriceModule(g); return true;
  }
  window.HL_LOFT_TO_CEILING = loftToCeiling;   // (js/wardrobe_extend.js closeFloor lays a run's lofts again)

  /* ---------------- a wardrobe run's lofts, end to end ---------------- */
  // PD, 21 Oct 2026: "If fillers are being plugged in, it must be end-to-end" (the release gate's loft-joint, loft-edge and
  // loft-line). Each loft is made to the wardrobe under it (HL_LOFTS_OVER), its joints on the wardrobes' joints and door
  // lines; at a wall the loft side panel (LSP, 118 mm, made only to height) stands over the run's filler, made to the
  // panel's width (the CID's 50 to 150 mm), the wardrobe beside it taking the difference; and a wall's lofts at one height,
  // so their tops are in one line. At an open end the end wardrobe is as it is made, its own side the run's end, and the
  // loft is closed by its side panel standing inside it, over the wardrobe, the loft's shutters stopping short of the panel
  // (Loft CID; js/hl_reveal.js loftClosures and HL_LOFT_TRIM). A filler is a front only, cut to a wall: from 22 Oct to
  // 4 Nov 2026 one was laid at an open end under the panel, the end wardrobe made narrower for it (PD, 4 Nov 2026: "the
  // loft is coming out. The wardrobe's sizes are off. The filler is sitting, so there's no side panel on the filler"). One
  // there is taken out and the wardrobe beside it made that much wider again. Wardrobe walls only (a kitchen's lofts go with
  // its wall units). opt.openEnds: only that, as a saved home opens (js/homes.js). Returns how many rooms it squared.
  window.HL_LOFT_ALIGN = function(onlyRoom, opt){
    if(typeof layer==='undefined' || !window.HL_CLOSURE || !window.HL_LOFTS_OVER) return 0;
    const openEnds=!!(opt && opt.openEnds);
    const F=FTpx(), MM=F/304.8, wh=(typeof WALL_HALF!=='undefined' ? WALL_HALF : 3), tol=30*MM, roleOf_=g=>((defOf(g)||{}).hl||{}).role||'';
    const isUnit=g=>{ const h=(defOf(g)||{}).hl||{}; return h.group==='Wardrobe' && !/Loft$|^wardrobeLoft|^loft|Panel$/.test(h.role||'') && ((defOf(g).mountFt||0)<1); };
    const isFill=g=>/Filler$/.test(roleOf_(g));
    const isLoftG=g=>{ const d=defOf(g); return !!(d && d.toWidth && /^loft|Loft$/.test(roleOf_(g)) && !d.closureOf && !/^loft(Side|Base|Top)/.test(roleOf_(g))); };
    const wOf=g=>(g.getAttr('wft')||defOf(g).wFt)*F, ext=(room, side, g)=>{ const c=along(room, side, g), w=wOf(g); return [c-w/2, c+w/2]; };
    const setAt=(room, side, g, c)=>{ if(side==='T'||side==='B') g.x(room.x()+c); else g.y(room.y()+c); };
    // a unit made `mm` wide, the edge away from the end being squared staying where it is
    // on the unit's own steps (a 4DSF slider is made at 1600 or 2400 only): within 20 mm of `mm`, else left as it is.
    // `down`: at most `mm`, a step short at the most (since 28 Oct 2026 a wardrobe comes in 50 mm steps, PD: "not 1 mm"),
    // so the filler beside it, cut to the site, is at least the panel's width and the loft over it keeps its own size; a
    // unit already at its least takes the nearest step instead (the filler a little under the panel, the panel made to it)
    const stepOf=g=>((((defOf(g)||{}).sizes||{}).w||{}).step)||1;
    // the filler a wardrobe's run takes (a sliding wardrobe's own), and whether a stretch of the wall [p, q] (px along it)
    // is clear for one: inside the wall's corners, no door or opening on it, nothing standing there but the run's own
    const fillerFor=g=>{ const H=window.HL_ROLE||{}, sl=/Sliding/.test(((defOf(g)||{}).hl||{}).role||''); return [].concat(sl ? (H.slidingFiller||[]) : [], H.wardrobeFiller||[]).find(x=>MODULES[x]) || null; };
    const clearFor=(room, side, [p, q], items)=>{ const L=sideLen(room, side), Fp=FTpx(); if(p<wh-1 || q>L-wh+1) return false;
      if((room.openings||[]).some(o=>o.getAttr('side')===side && o.getAttr('off')-(o.getAttr('wpx')||0)/2<q+0.15*Fp && o.getAttr('off')+(o.getAttr('wpx')||0)/2>p-0.15*Fp)) return false;
      const deep=2*Fp, zone=(side==='T') ? { x:room.x()+p, y:room.y(), w:q-p, h:deep } : side==='B' ? { x:room.x()+p, y:room.y()+room.height()-deep, w:q-p, h:deep } : side==='L' ? { x:room.x(), y:room.y()+p, w:deep, h:q-p } : { x:room.x()+room.width()-deep, y:room.y()+p, w:deep, h:q-p };
      return !layer.find('.modular').concat(layer.find('.sku')).some(n=>{ if(items.includes(n) || roomOf(n)!==room || !standing(n)) return false; const c=boxOfN(n); return c.x<zone.x+zone.w-1 && c.x+c.w>zone.x+1 && c.y<zone.y+zone.h-1 && c.y+c.h>zone.y+1; }); };
    const resize=(room, side, g, mm, keepLo, down)=>{ const sw=((defOf(g)||{}).sizes||{}).w; if(!sw) return false; const st=sw.step||1;
      const ok=(x, tol)=>Math.abs(x-mm)<=tol && x>=sw.min-0.5 && x<=sw.max+0.5;
      const fl=sw.min+Math.floor((mm-sw.min)/st+1e-9)*st, nr=sw.min+Math.round((mm-sw.min)/st)*st;
      const m=down && st<=50 && ok(fl, st) ? fl : nr; if(!ok(m, down && st<=50 && m===fl ? st : 20)) return false;
      const [a,b]=ext(room, side, g); makeWidth(g, m/304.8); const w=wOf(g); setAt(room, side, g, keepLo ? a+w/2 : b-w/2); return true; };
    const runsOf=(room, side)=>{ const runs=[];
      layer.find('.modular').filter(g=>roomOf(g)===room && sideOf(g)===side && isUnit(g)).sort((x,y)=>ext(room, side, x)[0]-ext(room, side, y)[0])
        .forEach(g=>{ const [a,b]=ext(room, side, g), r=runs[runs.length-1]; if(r && a-r.b<=tol){ r.items.push(g); r.b=Math.max(r.b, b); } else runs.push({ a, b, items:[g] }); });
      return runs; };
    // one height for every wardrobe in a room (PD, 8 Nov 2026: "We can't have differential height of wardrobe shutters and
    // loft shutters anywhere in any room"; on SKU Creator V2 a run had HW-1S-S at 1800 beside HW-2S-S at 1825, so its lofts,
    // top fillers and side panels stepped): the room's most common height, the taller on a tie, each wardrobe made to it
    // where its sizes allow and each filler (cut to the site) with it; one that can't be is said
    const hOf=g=>Math.round((g.getAttr('hft')||defOf(g).heightFt||0)*304.8);
    const oneHeight=room=>{
      const units=layer.find('.modular').filter(g=>roomOf(g)===room && isUnit(g)), n={}; units.forEach(g=>{ n[hOf(g)]=(n[hOf(g)]||0)+1; });
      if(Object.keys(n).length<2) return 0;
      const H=+Object.keys(n).sort((x,y)=>(n[y]-n[x]) || (y-x))[0], left=[]; let made=0;
      units.forEach(g=>{ if(hOf(g)===H) return; const d=defOf(g), sh=((d.sizes||{}).h)||null;
        const onStep=sh && H>=sh.min-0.5 && H<=sh.max+0.5 && (!sh.step || Math.abs((H-sh.min)/sh.step-Math.round((H-sh.min)/sh.step))<1e-6);
        if(!isFill(g) && !onStep){ left.push(`${(d.hl||{}).code||g.getAttr('modType')} at ${hOf(g)}`); return; }
        g.setAttr('hft', H/304.8); if(window.HL_MARK) HL_MARK(g); redrawModule(g); repriceModule(g); made++; });
      if(made || left.length) note(`${label(room)}: every wardrobe ${H} mm high, so its lofts sit on one line${made ? ` (${made} made to it)` : ''}${left.length ? `; not made at that height: ${left.join(', ')}` : ''}.`);
      return made; };
    // under a false ceiling the wardrobes stand low enough for a loft over them to have its least height up to the
    // ceiling's underside (PD, 14 Dec 2026: "the wardrobe needs to be below it"; a 2100 mm wardrobe under a 300 mm drop
    // on a 2743 mm wall left 343 mm, under the lofts' least of 400 to 410), on their own steps and within their range; a
    // wardrobe made with its loft in one piece goes up to the underside itself. Returns how many it made
    const LOFT_LEAST_MM=410;
    const underFc=room=>{ const C=LOFT_CEIL(room); if(C>=Math.round((typeof WALL_H==='number' ? WALL_H : 9)*304.8)-1) return 0; let made=0;
      // the units first, on their steps; the fillers beside them then to the units' height
      let top=null; const lower=(g, want)=>{ const d=defOf(g), sh=((d.sizes||{}).h)||null; if(hOf(g)<=want) return;
        let h=want; if(sh){ const st=sh.step||1; h=sh.min+Math.floor((want-sh.min)/st+1e-6)*st; if(h<sh.min-0.5 || h>sh.max+0.5) return; }
        g.setAttr('hft', h/304.8); if(window.HL_MARK) HL_MARK(g); redrawModule(g); repriceModule(g); made++; return h; };
      layer.find('.modular').filter(g=>roomOf(g)===room && isUnit(g) && !isFill(g)).forEach(g=>{ const oneLoft=/Lofted/.test(roleOf_(g)), h=lower(g, oneLoft ? C : C-LOFT_LEAST_MM);
        if(!oneLoft) top=Math.min(top==null ? 9e9 : top, h || hOf(g)); });
      layer.find('.modular').filter(g=>roomOf(g)===room && isFill(g) && ((defOf(g).mountFt||0)<1)).forEach(g=>lower(g, top==null ? C-LOFT_LEAST_MM : top));
      if(made) note(`${label(room)}: ${made} wardrobe unit${made>1?'s':''} made lower to stand under the false ceiling, with ${C} mm to its underside for the loft.`);
      return made; };
    let squared=0;
    rooms().filter(r=>!onlyRoom || r===onlyRoom).forEach(room=>{
      const sides=[...new Set(layer.find('.modular').filter(g=>roomOf(g)===room && isUnit(g)).map(sideOf).filter(Boolean))];
      let touched=!openEnds && (underFc(room)+oneHeight(room))>0;
      sides.forEach(side=>{
        const lofts=layer.find('.modular').filter(g=>roomOf(g)===room && sideOf(g)===side && isLoftG(g)); if(!lofts.length) return;
        const lsp=HL_CLOSURE_AT('loftSideL', lofts[0]); if(!lsp || !MODULES[lsp]) return;
        const P=Math.round(MODULES[lsp].wFt*304.8), L=sideLen(room, side);
        runsOf(room, side).forEach(run=>{
          // a wall end first (it may move the run), then an open end
          const ends=[['a', 0], ['b', run.items.length-1]].map(([end, i])=>{ const [a,b]=ext(room, side, run.items[i]); return { end, i, wall: end==='a' ? a<=wh+tol : b>=L-wh-tol }; }).sort((x,y)=>y.wall-x.wall);
          ends.forEach(({ end, i, wall })=>{
            const g=run.items[i], [a,b]=ext(room, side, g);
            if(!wall){
              // an open end (PD, 7 Nov 2026: "we have given a filler in the loft, but there is no filler in the core wardrobe
              // shutter. This way, it's off basically where the door and the handle are"): the loft's side panel stood inside
              // the end loft, over the end wardrobe, so that loft was the panel's width narrower than the door under it and
              // their joints and handles missed each other. The run ends in a filler as wide as the panel, its open side
              // closed (js/hl_catalogue.js, js/cutlist.js), the panel over it (js/hl_reveal.js loftClosures) and each loft
              // made to its wardrobe: beyond the end wardrobe where the wall is clear for it, else in its place, the wardrobe
              // a step narrower. From 4 to 7 Nov 2026 a filler there was taken out (PD, 4 Nov: "The filler is sitting, so
              // there's no side panel on the filler"); its side is now closed. A saved home keeps its open end as it is.
              if(openEnds) return;
              const out=end==='a' ? a : b, spanOf=x=>{ const bx=boxOfN(x); return (side==='T'||side==='B') ? [bx.x-room.x(), bx.x+bx.w-room.x()] : [bx.y-room.y(), bx.y+bx.h-room.y()]; };
              // a unit standing against it on this wall (a study, a dresser): not an open end
              if(layer.find('.modular').some(x=>x!==g && !run.items.includes(x) && roomOf(x)===room && sideOf(x)===side && standing(x) && (s=>end==='a' ? Math.abs(s[1]-out)<=tol : Math.abs(s[0]-out)<=tol)(spanOf(x)))) return;
              const pw=P*MM;
              if(isFill(g)){ if(Math.abs((b-a)/MM-P)<=2) return;                                 // a filler there: the panel's width
                g.setAttr('wft', pw/F); g.offsetX(pw/2); setAt(room, side, g, end==='b' ? a+pw/2 : b-pw/2); redrawModule(g); repriceModule(g); touched=true; return; }
              const fid=fillerFor(g); if(!fid) return;
              let at=end==='a' ? [out-pw, out] : [out, out+pw];
              if(!clearFor(room, side, at, run.items)){
                const st=stepOf(g), cut=Math.ceil(P/st)*st, [ga, gb]=ext(room, side, g);
                if(!resize(room, side, g, (gb-ga)/MM-cut, end==='b', false)) return;
                const [na, nb]=ext(room, side, g); at=end==='a' ? [na-pw, na] : [nb, nb+pw]; }                 // against its new edge
              const c=(at[0]+at[1])/2, f=placeModAt(fid, room, side, c); if(!f) return;
              // as high as the wardrobe it ends: at its catalogue's 2100 mm beside V2's 1825 mm wardrobes, its top 275 mm stood in
              // the loft's side panel over it and the two faces flickered (PD, 15 Nov 2026: "See the glitching in the visual for
              // the wardrobe")
              f.setAttr('wft', pw/F); f.offsetX(pw/2); setAt(room, side, f, c); f.setAttrs({ finish:g.getAttr('finish'), grade:g.getAttr('grade'), hft:g.getAttr('hft')||(defOf(g)||{}).heightFt }); redrawModule(f); repriceModule(f);
              touched=true; return; }
            if(openEnds) return;
            if(isFill(g)){                                                                     // a filler at a wall: the panel's width
              const fw=(b-a)/MM;
              const nb=run.items[end==='a' ? i+1 : i-1]; if(!nb || isFill(nb)) return; const [na, nz]=ext(room, side, nb);
              const st=stepOf(nb); if(fw>=P-2 && fw<P+(st<=50 ? st : 2)) return;               // the panel's width, or under a step over it
              if(!resize(room, side, nb, (nz-na)/MM-(P-fw), end!=='a', true)){
                // a unit not made to that width (a slider's steps): the run moves toward the wall instead, where its far end
                // is open and the wall clear for it
                const far=ext(room, side, run.items[end==='a' ? run.items.length-1 : 0]), farWall=end==='a' ? far[1]>=L-wh-tol : far[0]<=wh+tol;
                if(farWall){
                  // a wall at both ends, a filler at each: the nearest wardrobe of the run that comes in 50 mm steps steps down
                  // for it, the units between move along, and the far filler takes what is over (PD, 4 Nov 2026: a Dress room's
                  // 47 mm filler stood under its 118 mm panel, the HW2SED beside it made at 900 or 1200 only)
                  const need=P-fw, dir=end==='a' ? 1 : -1, list=end==='a' ? run.items.slice(i+1) : run.items.slice(0, i).reverse(), last=list[list.length-1];
                  if(need<=0 || list.length<3 || !isFill(last)) return;
                  const k=list.slice(0, -1).findIndex(u=>{ const sw=((defOf(u)||{}).sizes||{}).w, st=stepOf(u); return !isFill(u) && sw && st<=50 && wOf(u)/MM-Math.ceil(need/st)*st>=sw.min-0.5; });
                  if(k<0) return;
                  const u=list[k], cut=Math.ceil(need/stepOf(u))*stepOf(u), [ua, ub]=ext(room, side, u);
                  list.slice(0, k).forEach(x=>setAt(room, side, x, along(room, side, x)+dir*need*MM));
                  makeWidth(u, (wOf(u)/MM-cut)/304.8); const uw=wOf(u); setAt(room, side, u, dir>0 ? ua+need*MM+uw/2 : ub-need*MM-uw/2);
                  list.slice(k+1, -1).forEach(x=>setAt(room, side, x, along(room, side, x)+dir*(need-cut)*MM));
                  const [pa, pb]=ext(room, side, list[list.length-2]), l0=dir>0 ? pb : wh, l1=dir>0 ? L-wh : pa;
                  last.setAttr('wft', (l1-l0)/F); last.offsetX((l1-l0)/2); setAt(room, side, last, (l0+l1)/2); redrawModule(last); repriceModule(last);
                } else {
                const d=(fw-P)*MM*(end==='a' ? -1 : 1), [ca, cb]=longestClearOnSide(room, side); if(far[0]+d<ca-1 || far[1]+d>cb+1) return;
                run.items.forEach(u=>{ if(u!==g) setAt(room, side, u, along(room, side, u)+d); }); } }
              const [na2, nz2]=ext(room, side, nb), f0=end==='a' ? wh : nz2, f1=end==='a' ? na2 : L-wh;
              g.setAttr('wft', (f1-f0)/F); g.offsetX((f1-f0)/2); setAt(room, side, g, (f0+f1)/2); redrawModule(g); repriceModule(g); touched=true; return; }
            // a wardrobe to the wall: its loft goes to the wall; at an open end, its loft's side panel stands over it
          });
        });
      });
      // lofts at more than one height on a wall, or short of the ceiling: laid again too
      const loftTop=g=>Math.round(((defOf(g).mountFt||0)+(g.getAttr('hft')||defOf(g).heightFt))*304.8);
      const uneven=!openEnds && sides.some(side=>{ const l=layer.find('.modular').filter(g=>roomOf(g)===room && sideOf(g)===side && isLoftG(g)); return new Set(l.map(loftTop)).size>1 || l.some(g=>Math.abs(loftTop(g)-LOFT_TOP(g))>1); });
      if(!touched && !uneven) return;
      // the lofts again, made to the wardrobes as they are now, each up to the ceiling (loftToCeiling, above); a loft its
      // range keeps short of it, a wall's at one height (its most common, else the taller); closed with their panels over the
      // fillers (js/hl_reveal.js loftClosures)
      HL_LOFTS_OVER(room);
      layer.find('.modular').filter(g=>roomOf(g)===room && isLoftG(g)).forEach(loftToCeiling);
      sides.forEach(side=>{ const l=layer.find('.modular').filter(g=>roomOf(g)===room && sideOf(g)===side && isLoftG(g)); if(l.length<2) return;
        const top=g=>Math.round(((defOf(g).mountFt||0)+(g.getAttr('hft')||defOf(g).heightFt))*304.8), n={}; l.forEach(g=>{ n[top(g)]=(n[top(g)]||0)+1; });
        const T=+Object.keys(n).sort((x,y)=>(n[y]-n[x]) || (y-x))[0];
        l.forEach(g=>{ if(top(g)===T) return; const d=defOf(g), h=(T-(d.mountFt||0)*304.8)/304.8, sh=((d.sizes||{}).h)||null;
          if(sh && (h*304.8<sh.min-0.5 || h*304.8>sh.max+0.5)) return;
          // made to that height as a loft of its own, so its top filler and side panels are made to it (5 Nov 2026: a
          // two-door loft levelled from 600 to its run's 650 mm kept the closures of its 600, its top filler 50 mm low)
          const id=window.HL_LOFT_MADE && HL_LOFT_MADE(d.src || g.getAttr('modType'), Math.round((g.getAttr('dft')||d.depthFt)*304.8), Math.round((d.mountFt||0)*304.8), Math.round(h*304.8));
          if(id && MODULES[id]) g.setAttr('modType', id);
          g.setAttr('hft', h); redrawModule(g); repriceModule(g); }); });
      if(window.HL_LOFT_CLOSURES) HL_LOFT_CLOSURES(room);
      squared++;
    });
    // a kitchen's lofts, closed as a wardrobe run's (case 13, below)
    if(!openEnds) rooms().filter(r=>(!onlyRoom || r===onlyRoom) && rtype(r)==='kitchen').forEach(r=>{ if(kitchenLofts(r)) squared++; });
    // each unit priced with the side panels its open ends take, now the runs are laid (js/hl_complete.js)
    if(!openEnds && window.HL_SIDES) HL_SIDES('fresh', onlyRoom||null);
    if(squared) layer.batchDraw();
    return squared;
  };

  /* ---------------- a kitchen's lofts, as a wardrobe run's ---------------- */
  // PD, 7 Nov 2026, on journey 02's kitchen ("yes to the kitchen"): the Loft CID's "Incase of bottom storage loft shutter
  // is inline with the bottom shutter" holds over a kitchen's wall and tall units as over a wardrobe (case 12). Where a
  // run of lofts ended in the open over a unit, its side panel (LSP, 118 mm) stood inside the end loft, that loft made the
  // panel's width narrower than the unit under it (782 mm over a 900 mm wall unit), its joint and handle off the doors
  // below; and the one- and two-door lofts are made 650 and 660 mm high, so on one wall their shutters stopped 10 mm apart.
  // Laid again here as a wardrobe run is: each loft made to the unit under it (or, over the chimney, to its loft base);
  // at an open end over a unit, a wall filler as wide as the panel beyond the unit where the wall is clear at its height,
  // else in its place, the unit a step narrower, its side closed and priced (js/hl_catalogue.js, js/cutlist.js,
  // js/hl_complete.js), the panel over it (js/hl_reveal.js loftClosures); every loft in the kitchen at one height (its
  // most common, else the taller); then the closures laid again. A loft over no unit keeps its panel inside: nothing under
  // it to line up with. Design case 13. Returns whether it laid anything.
  function kitchenLofts(room){
    if(!window.HL_LOFT_CLOSURES) return false;
    const F=FTpx(), MM=F/304.8, tol=30*MM, wh=(typeof WALL_HALF!=='undefined' ? WALL_HALF : 3), HR=window.HL_ROLE||{};
    const roleOf=g=>((defOf(g)||{}).hl||{}).role||'', mine=()=>layer.find('.modular').filter(g=>roomOf(g)===room);
    const isLoft=g=>{ const d=defOf(g); return !!(d && d.toWidth && /^loft|Loft$/.test(roleOf(g)) && !d.closureOf && !/^loft(Side|Base|Top)/.test(roleOf(g))); };
    const isClosure=g=>!!(defOf(g)||{}).closureOf || /^loft(Side|Base|TopFiller)/.test(roleOf(g));
    const mount=g=>(defOf(g)||{}).mountFt||0, top=g=>mount(g)+(g.getAttr('hft')||(defOf(g)||{}).heightFt||0);
    const wOf=g=>(g.getAttr('wft')||defOf(g).wFt)*F, ext=(s, g)=>{ const c=along(room, s, g), w=wOf(g); return [c-w/2, c+w/2]; };
    const setSpan=(s, g, a, b)=>{ g.setAttr('wft', (b-a)/F); g.offsetX((b-a)/2); if(s==='T'||s==='B') g.x(room.x()+(a+b)/2); else g.y(room.y()+(a+b)/2); redrawModule(g); repriceModule(g); };
    const meets=(u, l)=>Math.abs(top(u)-mount(l))<=60/304.8;                          // a unit whose top a loft stands on
    const Hs=s=>s==='T' || s==='B';
    const units=()=>mine().filter(g=>(defOf(g)||{}).hl && !isLoft(g) && !isClosure(g) && !/Filler$/.test(roleOf(g)) && sideOf(g));
    if(!mine().some(isLoft)) return false;
    let filled=0, cut=0, level=0, made=0, joined=0;
    // what of a node stands within D of wall s, as [a, b] along it (a corner unit's return counts on the wall it returns along)
    // a piece's footprint by its place, size and turn (its drawing is not it: a wall filler draws its face only, and outlines
    // run a stroke wider)
    const foot=g=>{ const d=defOf(g)||{}, w=(g.getAttr('wft')||d.wFt||0)*F, dp=(g.getAttr('dft')||d.depthFt||0)*F, t=((Math.round(g.rotation())%180)+180)%180!==0, W=t ? dp : w, H=t ? w : dp; return { x:g.x()-W/2, y:g.y()-H/2, width:W, height:H }; };
    const alongWall=(s, g, D)=>{ const b=foot(g), X=room.x(), Y=room.y(), W=room.width(), H=room.height();
      const near = s==='T' ? b.y<Y+wh+D : s==='B' ? b.y+b.height>Y+H-wh-D : s==='L' ? b.x<X+wh+D : b.x+b.width>X+W-wh-D;
      return !near ? null : Hs(s) ? [b.x-X, b.x+b.width-X] : [b.y-Y, b.y+b.height-Y]; };
    // the counter's stretches along wall s (the next wall's counter reaching into the corner included), merged
    const counterOn=s=>{ const iv=mine().filter(g=>g.getAttr('modType')==='hlCounter').map(g=>alongWall(s, g, 300*MM)).filter(Boolean).sort((p,q)=>p[0]-q[0]), out=[];
      iv.forEach(([a,b])=>{ const l=out[out.length-1]; if(l && a<=l[1]+tol) l[1]=Math.max(l[1], b); else out.push([a,b]); }); return out; };
    // a wall filler beside the chimney: the loft over the chimney on over it too (its base laid to it again in 4.), so the
    // loft row has no hole over the filler; after 1., which makes each loft to its unit or base again. Never where the loft
    // beside it already runs over that filler (22 Nov 2026, Lakeside: the two lofts crossed by 49 mm)
    const isChim=g=>g.getAttr('modType')==='chimney' || (defOf(g)||{}).d2==='chimney' || /chimney/i.test(roleOf(g));
    const chimneyLofts=()=>['T','R','B','L'].forEach(s=>mine().filter(c=>isChim(c) && sideOf(c)===s).forEach(c=>{ const [ca, cb]=alongWall(s, c, 300*MM) || ext(s, c);
      const lf=mine().find(l=>isLoft(l) && sideOf(l)===s && (([p,q])=>(p+q)/2>ca && (p+q)/2<cb)(ext(s, l))); if(!lf) return;
      // (never a filler against a side wall: the loft stops over the hood's gap and the side panel, made to the filler, stands
      // over it, so every loft joint is over a joint below; PD, 6 Dec 2026, the fix loop: the loft ran on over a 66 mm filler
      // to the wall, its joint under the loft's middle)
      const atSideWall=f=>{ const [fa, fb]=ext(s, f); return fa<=wh+tol || fb>=sideLen(room, s)-wh-tol; };
      mine().filter(f=>/WallFiller$/.test(roleOf(f)) && sideOf(f)===s && !atSideWall(f) && !mine().some(l=>l!==lf && isLoft(l) && sideOf(l)===s && (([p,q], [u,v])=>Math.min(q,v)-Math.max(p,u)>tol)(ext(s, l), ext(s, f)))).sort((p,q)=>Math.abs((ext(s, p)[0]+ext(s, p)[1])/2-(ca+cb)/2)-Math.abs((ext(s, q)[0]+ext(s, q)[1])/2-(ca+cb)/2)).forEach(f=>{ const [fa, fb]=ext(s, f), [la, lb]=ext(s, lf);
        if((Math.abs(fa-cb)<=tol || Math.abs(fa-lb)<=tol) && fb>lb+MM){ setSpan(s, lf, la, fb); joined++; } else if((Math.abs(fb-ca)<=tol || Math.abs(fb-la)<=tol) && fa<la-MM){ setSpan(s, lf, fa, lb); joined++; } }); }));
    // 0. the wall row continuous over the counter (PD, 21 Nov 2026, Aston Park E7: "The entire cabinetry, wall cabinets at
    //    the top, should be continuous, right, just like the base units"): 212 mm stood open between the chimney and the
    //    corner unit's return, wider than a wall filler and under the narrowest wall unit, and 82 mm between a filler and
    //    the chimney. A gap over the counter between two things at wall-unit height (wall units, fillers, the chimney, a
    //    corner unit's return) is closed: the wall unit beside it made wider where its sizes allow (a filler between them
    //    moving over), else a wall filler beside it made wider, else a wall filler (to 200 mm; up to 25 mm more is fitting
    //    tolerance), else the kit's narrowest wall unit made to it with its loft, else two wall fillers. Its lofts follow in 1.
    (()=>{ const KRr=window.KITCHEN_RULES||{}, fMin=KRr.fillerMinMm||25, fill0=(HR.kWallFiller||[]).find(x=>MODULES[x]); if(!fill0) return;
      // the widest wall filler the library makes (KWF to 200 mm): a gap that would stand open, not the 150 mm a run is laid to
      const fMax=Math.min(200, (((MODULES[fill0].sizes||{}).w||{}).max)||200), seen=[];
      const atWall=g=>{ const m=mount(g)*304.8; return m>=1200 && m<=1900 && !isLoft(g) && !isClosure(g); };
      const isFill=g=>/WallFiller$/.test(roleOf(g)), isPlain=(g, s)=>{ const d=defOf(g)||{}; return !!(d.hl && d.sizes && d.sizes.w && sideOf(g)===s && !isChim(g) && !/Corner|Filler$|Micro/.test(roleOf(g))); };
      const gola=mine().some(g=>/^gola/.test(roleOf(g)));
      const fidAt=ref=>{ const m=Math.round(mount(ref)*304.8); if(Math.abs((MODULES[fill0].mountFt||0)*304.8-m)<3) return fill0; const id=`${fill0}-m${m}`; return window.HL_RESOLVE && HL_RESOLVE(id) ? id : null; };
      // a plain wall unit made wider by g toward its end e ('b' grows its far end, 'a' its near end), inside its sizes
      const grow=(s, u, g, e)=>{ const sw=defOf(u).sizes.w, st=sw.step||1, [ua, ub]=ext(s, u), want=(ub-ua+g)/MM, w=sw.min+Math.floor((want-sw.min)/st+1e-9)*st;
        if(w>sw.max+0.5 || w<(ub-ua)/MM+0.5 || want-w>25) return false; if(e==='b') setSpan(s, u, ua, ua+w*MM); else setSpan(s, u, ub-w*MM, ub); return true; };
      ['T','R','B','L'].forEach(s=>{ const cs=counterOn(s); if(!cs.length) return;
        for(let guard=0; guard<16; guard++){
          // the chimney takes the gap the reveal left it, the width of the loft over it (the hob unit's: js/hl_reveal.js chim),
          // not its hood's (PD, 6 Dec 2026, the fix loop: on test-1bhk-640 a wall unit was made 150 mm wider and a filler laid
          // into a 916 mm gap round a 616 mm hood, under the chimney's loft, the loft over both their joints)
          const chimIv=(g, iv)=>{ if(!iv || !isChim(g)) return iv; const lf=mine().find(l=>isLoft(l) && sideOf(l)===s && (([p,q])=>(p+q)/2>iv[0] && (p+q)/2<iv[1])(ext(s, l)));
            return lf ? [Math.min(iv[0], ext(s, lf)[0]), Math.max(iv[1], ext(s, lf)[1])] : iv; };
          const row=mine().filter(atWall).map(g=>({ g, iv:chimIv(g, sideOf(g)===s ? ext(s, g) : alongWall(s, g, 300*MM)) })).filter(x=>x.iv).sort((p,q)=>p.iv[0]-q.iv[0]);
          let gap=null; for(let i=0, end=-Infinity, last=null; i<row.length; i++){ const x=row[i];
            if(last && x.iv[0]-end>3*MM && !seen.some(q=>Math.abs(q.a-end)<MM && Math.abs(q.b-x.iv[0])<MM) && cs.some(([a,b])=>end>=a-tol && x.iv[0]<=b+tol)
              && !(room.openings||[]).some(o=>o.getAttr('side')===s && Math.abs(o.getAttr('off')-(end+x.iv[0])/2)<((o.getAttr('wpx')||0)+x.iv[0]-end)/2)){ gap={ a:end, b:x.iv[0], L:last, R:x.g }; break; }
            if(x.iv[1]>end){ end=x.iv[1]; last=x.g; } }
          if(!gap) break;
          const g=gap.b-gap.a, mm=Math.round(g/MM), nbr=n=>n && row.find(x=>x.g!==n && Math.abs(x.iv[1]-ext(s, n)[0])<=tol);
          let done=false;
          if(isPlain(gap.L, s)) done=grow(s, gap.L, g, 'b');
          if(!done && isPlain(gap.R, s)) done=grow(s, gap.R, g, 'a');
          if(!done && isFill(gap.L) && sideOf(gap.L)===s){ const u=nbr(gap.L); if(u && isPlain(u.g, s) && grow(s, u.g, g, 'b')){ const [fa, fb]=ext(s, gap.L); setSpan(s, gap.L, fa+g, fb+g); done=true; } }
          if(!done) for(const f of [gap.L, gap.R]) if(!done && isFill(f) && sideOf(f)===s){ const [fa, fb]=ext(s, f), w=Math.min(fMax, Math.round((fb-fa+g)/MM));
            if((fb-fa+g)/MM-w<=25){ if(f===gap.L) setSpan(s, f, fa, fa+w*MM); else setSpan(s, f, fb-w*MM, fb); done=true; } }
          const ref=[gap.L, gap.R].find(n=>n && (defOf(n)||{}).hl && !isFill(n) && !isChim(n)) || [gap.L, gap.R].find(n=>n && (defOf(n)||{}).hl && !isChim(n));
          const lay=(id, p, q)=>{ const n=placeModAt(id, room, s, (p+q)/2, (q-p)/F); if(!n) return null; setSpan(s, n, p, q);
            if(ref) n.setAttrs({ finish:ref.getAttr('finish'), grade:ref.getAttr('grade') }); redrawModule(n); repriceModule(n); return n; };
          const fid=!done && ref && fidAt(ref);
          if(!done && fid && mm>=Math.max(fMin, 30) && mm<=fMax){ const w=Math.min(fMax, mm)*MM, flushR=isChim(gap.L) && !isChim(gap.R);   // against the cabinet, not the chimney
            const n=flushR ? lay(fid, gap.b-w, gap.b) : lay(fid, gap.a, gap.a+w); if(n){ n.setAttr('hft', top(ref)-mount(ref)); redrawModule(n); done=true; } }
          if(!done){ const nid0=(HR[gola ? 'golaWallSmall' : 'kWallSmall']||[]).find(x=>MODULES[x]), nid=nid0 && window.HL_ON_LINE ? HL_ON_LINE(nid0, gola) : nid0, sw=nid && ((MODULES[nid]||{}).sizes||{}).w;
            if(sw && mm>=sw.min-0.5 && mm<=sw.max+0.5){ const n=lay(nid, gap.a, gap.b);
              const lf=n && mine().find(l=>isLoft(l) && sideOf(l)===s), lid=lf && window.HL_LOFT && HL_LOFT(nid, { shutters:1, depthFt:lf.getAttr('dft')||defOf(lf).depthFt, topFt:mount(lf) });
              if(lid && MODULES[lid] && !mine().some(l=>isLoft(l) && sideOf(l)===s && (([la,lb])=>Math.min(lb, gap.b)-Math.max(la, gap.a)>0.5*g)(ext(s, l)))) lay(lid, gap.a, gap.b);
              done=!!n; } }
          if(!done && fid && mm>fMax && mm<=2*fMax){ const h=g/2; [[gap.a, gap.a+h], [gap.a+h, gap.b]].forEach(([p,q])=>{ const n=lay(fid, p, q); if(n){ n.setAttr('hft', top(ref)-mount(ref)); redrawModule(n); } }); done=true; }
          if(!done){ seen.push(gap); continue; } joined++; }
      }); })();
    // 1. each loft made to what it stands on again: the unit under it, else the loft base under it (a side panel laid
    //    inside a run's end loft had made it short of it); its pieces in line, the first and last out to the edges
    mine().filter(g=>isLoft(g) && Array.isArray(g.getAttr('untrimmed'))).forEach(g=>{ const [lo, hi]=g.getAttr('untrimmed'), o=Hs(sideOf(g)) ? room.x() : room.y();   // as laid before a panel inside cut it
      setSpan(sideOf(g), g, lo-o, hi-o); g.setAttr('untrimmed', null); made++; });
    const holders=units().map(u=>({ g:u, s:sideOf(u), base:false })).concat(mine().filter(g=>/^loftBase/.test(roleOf(g))).map(b=>({ g:b, s:sideOf(b), base:true })));
    holders.forEach(h=>{ const [ua, ub]=ext(h.s, h.g), on=mine().filter(l=>isLoft(l) && sideOf(l)===h.s && (h.base ? Math.abs(mount(l)-mount(h.g))<=60/304.8 : meets(h.g, l)) && (([a,b])=>(a+b)/2>ua && (a+b)/2<ub)(ext(h.s, l)))
      .sort((p,q)=>ext(h.s, p)[0]-ext(h.s, q)[0]); if(!on.length) return;
      const f=on[0], l=on[on.length-1], [fa, fb]=ext(h.s, f), [la, lb]=ext(h.s, l);
      if(fa>ua+MM){ setSpan(h.s, f, ua, fb); made++; }
      if(lb<ub-MM){ const [a2]=ext(h.s, l); setSpan(h.s, l, a2, ub); made++; } });
    // the tall units up to the kitchen's top line (SKU Creator's rule sc.kitchen.top-line: 2110 handle, 2130 Gola; design case
    // 11): a Gola oven tower sent at 2100 stood 30 mm under the pull-out beside it and the wall units, its loft 30 mm low.
    // Made to the line where its heights allow, the loft over it moved up to sit on it, its top where it was
    { const TL=window.HL_TOP_LINE, gola=mine().some(g=>/^gola/.test(roleOf(g))), line=TL ? (gola ? TL.gola : TL.handle) : null;
      if(line) units().filter(u=>((defOf(u)||{}).hl||{}).group==='Tall' && !((defOf(u)||{}).mountFt>0.1)).forEach(u=>{ const sh=((defOf(u)||{}).sizes||{}).h, t0=top(u), want=line/304.8;
        if(!sh || Math.abs(t0-want)*304.8<3 || line<sh.min-0.5 || line>sh.max+0.5) return; const s=sideOf(u), [ua, ub]=ext(s, u);
        u.setAttr('hft', want); redrawModule(u); repriceModule(u); made++;
        mine().filter(l=>isLoft(l) && sideOf(l)===s && Math.abs(mount(l)-t0)<=60/304.8 && (([p,q])=>Math.min(q, ub)-Math.max(p, ua)>MM*20)(ext(s, l))).forEach(lf=>{
          const mt=String(lf.getAttr('modType')), src=mt.replace(/-d\d+-t\d+(-h\d+)?$/, ''), d=Math.round(((lf.getAttr('dft')||(defOf(lf)||{}).depthFt)||0)*304.8), h=Math.round((top(lf)-want)*304.8), id=`${src}-d${d}-t${line}-h${h}`;
          if(h<200 || !(window.HL_RESOLVE && HL_RESOLVE(id))) return; const [a, b]=ext(s, lf), g=placeModAt(id, room, s, (a+b)/2); if(!g) return;
          g.setAttr('wft', (b-a)/F); g.offsetX((b-a)/2); ['finish', 'grade', 'brands'].forEach(k=>{ if(lf.getAttr(k)!=null) g.setAttr(k, lf.getAttr(k)); }); redrawModule(g); repriceModule(g); lf.destroy(); }); }); }
    // a tall unit with no loft over it beside one that has (PD, 22 Nov 2026, Meridian Park F2: "The filler is only covering up
    // to the wall cabinet section. It's not covering the loft in between the tall unit and the rest of the modules"): the
    // 150 mm tall pull-out beside the oven tower stood open from its top to the ceiling; the tower's loft runs on over it
    units().filter(u=>/^(Tall)$/.test(((defOf(u)||{}).hl||{}).group||'') || /Tall/.test(roleOf(u))).forEach(u=>{ const s=sideOf(u), [ua, ub]=ext(s, u);
      if(mine().some(l=>isLoft(l) && sideOf(l)===s && (([a,b])=>Math.min(b, ub)-Math.max(a, ua)>MM*20)(ext(s, l)))) return;
      const nb=mine().filter(l=>isLoft(l) && sideOf(l)===s && Math.abs(mount(l)-top(u))<=60/304.8).find(l=>{ const [la, lb]=ext(s, l); return Math.abs(la-ub)<=tol || Math.abs(lb-ua)<=tol; }); if(!nb) return;
      const [la, lb]=ext(s, nb), sw=((defOf(nb)||{}).sizes||{}).w, a2=Math.min(la, ua), b2=Math.max(lb, ub), wNew=(b2-a2)/MM;
      if(!sw || wNew<=sw.max+0.5){ setSpan(s, nb, a2, b2); made++; return; }
      // wider than a one-shutter loft is made: the two-shutter one of its kind, at the same depth, top and height
      const r2=roleOf(nb).replace(/1$/, '2'), src2=(HR[r2]||[]).find(x=>MODULES[x]), sfx=(String(nb.getAttr('modType')).match(/-d\d+-t\d+(-h\d+)?$/)||[''])[0], id2=src2 && (src2+sfx);
      if(!id2 || !(MODULES[id2] || (window.HL_RESOLVE && HL_RESOLVE(id2)))) return; const s2=((MODULES[id2].sizes||{}).w); if(s2 && (wNew>s2.max+0.5 || wNew<s2.min-0.5)) return;
      const g=placeModAt(id2, room, s, (a2+b2)/2); if(!g) return; g.setAttr('wft', (b2-a2)/F); g.offsetX((b2-a2)/2); ['finish', 'grade', 'brands'].forEach(k=>{ if(nb.getAttr(k)!=null) g.setAttr(k, nb.getAttr(k)); }); redrawModule(g); repriceModule(g); nb.destroy(); made++; });
    chimneyLofts();
    // the loft over a chimney down to the chimney's top (PD, 22 Nov 2026, Meridian Park F2: "the depth of the cabinets - dummy
    // and actual and covering the chimney needs to be exactly the same"): 150 mm stood open between the hood and the loft line,
    // and the loft base laid there stood 100 mm into the loft; the loft is made from the hood's top to its own top, one front
    // at the loft's depth covering the duct, in line with the lofts beside it at the top
    ['T','R','B','L'].forEach(s=>mine().filter(c=>isChim(c) && sideOf(c)===s).forEach(c=>{ const [ca, cb]=alongWall(s, c, 300*MM) || ext(s, c), cTop=mount(c)+((c.getAttr('hft')||(defOf(c)||{}).heightFt)||0);
      mine().filter(l=>isLoft(l) && sideOf(l)===s && (([p,q])=>(p+q)/2>ca && (p+q)/2<cb)(ext(s, l))).forEach(lf=>{ const m0=mount(lf), t0=top(lf), gap=(m0-cTop)*304.8; if(gap<10 || gap>400) return;
        const mt=String(lf.getAttr('modType')), src=mt.replace(/-d\d+-t\d+(-h\d+)?$/, ''), d=Math.round(((lf.getAttr('dft')||(defOf(lf)||{}).depthFt)||0)*304.8), t=Math.round(cTop*304.8), h=Math.round((t0-cTop)*304.8), id=`${src}-d${d}-t${t}-h${h}`;
        if(!(window.HL_RESOLVE && HL_RESOLVE(id))) return; const [a, b]=ext(s, lf), g=placeModAt(id, room, s, (a+b)/2); if(!g) return;
        g.setAttr('wft', (b-a)/F); g.offsetX((b-a)/2); ['finish', 'grade', 'brands'].forEach(k=>{ if(lf.getAttr(k)!=null) g.setAttr(k, lf.getAttr(k)); }); redrawModule(g); repriceModule(g); lf.destroy(); }); }));
    // the closures go, and are laid again for the lofts as they are now
    mine().filter(isClosure).forEach(g=>g.destroy());
    // 2. an open end of a run of lofts over a unit: a wall filler as wide as the side panel
    const P=((MODULES[(HR.loftSideL||[])[0]]||{}).wFt||118/304.8)*F, fill0=(HR.kWallFiller||[]).find(x=>MODULES[x]);
    const fillerAt=u=>{ if(!fill0) return null; const m=Math.round(mount(u)*304.8); if(Math.abs((MODULES[fill0].mountFt||0)*304.8-m)<3) return fill0;
      const id=`${fill0}-m${m}`; return window.HL_RESOLVE && HL_RESOLVE(id) ? id : null; };
    const rectOf=(s, p, q, D)=>s==='T' ? { x:room.x()+p, y:room.y()+wh, w:q-p, h:D } : s==='B' ? { x:room.x()+p, y:room.y()+room.height()-wh-D, w:q-p, h:D }
      : s==='L' ? { x:room.x()+wh, y:room.y()+p, w:D, h:q-p } : { x:room.x()+room.width()-wh-D, y:room.y()+p, w:D, h:q-p };
    const clear=(s, p, q, D, m0, t0, but, loose)=>{ const L=sideLen(room, s); if(p<wh-1 || q>L-wh+1) return false;
      // never past the base run under it, and never into the fridge (PD, 21 Nov 2026, Aston Park E7: a filler and the loft's
      // side panel hung 118 mm beyond the base units, 45 mm into the fridge, "a cutout kind of thing" over it: the wall units
      // end where the base units do); a fridge, a tall appliance or any piece standing up to the wall units' height
      if(!loose && !counterOn(s).some(([a,b])=>p>=a-tol && q<=b+tol)) return false;
      const z=rectOf(s, p, q, D), over=(a0, a1)=>Math.min(a1, t0)-Math.max(a0, m0)>0.05;
      if(layer.find('.sku').some(n=>{ if(n.getAttr('prop') || roomOf(n)!==room) return false; const S=(typeof SKUS!=='undefined' && SKUS[n.getAttr('skuId')])||{}, hFt=+S.h||(n.getAttr('fridgeBay') ? 6 : 0);
        if(!over(+n.getAttr('mountFt')||0, (+n.getAttr('mountFt')||0)+hFt)) return false; const c=n.getClientRect({ relativeTo:layer }); return c.x<z.x+z.w-1 && c.x+c.width>z.x+1 && c.y<z.y+z.h-1 && c.y+c.height>z.y+1; })) return false;
      if((room.openings||[]).some(o=>{ if(o.getAttr('side')!==s) return false; const c=o.getAttr('off'), w=o.getAttr('wpx')||0; if(c+w/2<=p+1 || c-w/2>=q-1) return false;
        const door=o.getAttr('openType')!=='window', lo=door ? 0 : (o.getAttr('sill')||0), hi=door ? (o.getAttr('dh')||7) : (o.getAttr('head')||7); return over(lo, hi); })) return false;
      return !layer.find('.modular').some(n=>{ if(n===but || roomOf(n)!==room || isClosure(n)) return false; const d=defOf(n)||{}; if(!over(d.mountFt||0, (d.mountFt||0)+(n.getAttr('hft')||d.heightFt||0))) return false;
        const c=n.getClientRect({ relativeTo:layer }); return c.x<z.x+z.w-1 && c.x+c.width>z.x+1 && c.y<z.y+z.h-1 && c.y+c.height>z.y+1; }); };
    ['T','R','B','L'].forEach(s=>{
      const L=sideLen(room, s), ls=mine().filter(g=>isLoft(g) && sideOf(g)===s).map(g=>({ g, a:ext(s, g)[0], b:ext(s, g)[1] })).sort((p,q)=>p.a-q.a), runs=[];
      ls.forEach(x=>{ const r=runs[runs.length-1], y=r && r.items[r.items.length-1].g; if(r && Math.abs(x.a-r.b)<=tol && (Math.abs(mount(x.g)-mount(y))<0.15 || Math.abs(top(x.g)-top(y))<0.15)) { r.items.push(x); r.b=x.b; } else runs.push({ a:x.a, b:x.b, items:[x] }); });   // (one run by its top too: a loft down to a chimney's hood)
      runs.forEach(run=>[['a', run.items[0]], ['b', run.items[run.items.length-1]]].forEach(([end, x])=>{
        const at=run[end]; if(end==='a' ? at<=wh+tol : at>=L-wh-tol) return;           // at a wall
        const r=x.g.getClientRect({ relativeTo:layer }), face=Hs(s) ? { x:room.x()+at-1, y:r.y, width:2, height:r.height } : { x:r.x, y:room.y()+at-1, width:r.width, height:2 };
        const touch=q=>face.x<=q.x+q.width+tol && q.x<=face.x+face.width+tol && face.y<=q.y+q.height+tol && q.y<=face.y+face.height+tol;
        if(mine().some(o=>isLoft(o) && !run.items.some(i=>i.g===o) && Math.min(top(o), top(x.g))-Math.max(mount(o), mount(x.g))>0.15 && touch(o.getClientRect({ relativeTo:layer })))) return;   // another loft meets it
        // over a wall unit (a tall unit's deeper loft, or one over no unit, keeps its panel inside)
        let u=units().find(v=>sideOf(v)===s && mount(v)>=1000/304.8 && meets(v, x.g) && Math.abs(ext(s, v)[end==='a' ? 0 : 1]-at)<=tol); if(!u) return;
        const fl=mine().find(f=>/Filler$/.test(roleOf(f)) && sideOf(f)===s && Math.abs(top(f)-mount(x.g))<=60/304.8 && (([p,q])=>end==='a' ? Math.abs(q-at)<=tol : Math.abs(p-at)<=tol)(ext(s, f)));
        // beside a corner wall unit's return (it stands on the next wall, its second face along this one): not an open end.
        // The return takes its loft, as the reveal lays one (js/hl_reveal.js, w.ret): from the other wall's lofts to the
        // run. A filler this rule laid there before (7 Nov 2026) goes, the wall unit it narrowed made that much wider again
        // with its loft where its sizes allow (journey 02's learned kitchen: a filler and side panel beside the return and
        // 294 mm over it open, the release gate's loft-gap, 8 Nov 2026)
        const reach=n=>{ const b=n.getClientRect({ relativeTo:layer }); return Hs(s) ? [b.x-room.x(), b.x+b.width-room.x()] : [b.y-room.y(), b.y+b.height-room.y()]; };
        const edge=fl ? ext(s, fl)[end==='a' ? 0 : 1] : at;
        const cn=mine().find(n=>n!==u && /Corner/.test(roleOf(n)) && !isLoft(n) && sideOf(n)!==s && mount(n)>=1000/304.8 && (([p,q])=>end==='a' ? Math.abs(q-edge)<=tol : Math.abs(p-edge)<=tol)(reach(n)));
        if(cn){ const cl=mine().find(l=>isLoft(l) && sideOf(l)===sideOf(cn) && meets(cn, l)), dO=((cl && (cl.getAttr('dft')||defOf(cl).depthFt)) || defOf(x.g).depthFt)*F, [p,q]=reach(cn);
          let to=at;
          if(fl){ const [fa, fb]=ext(s, fl), [ua, ub]=ext(s, u), sw=((defOf(u)||{}).sizes||{}).w, mm=Math.round((ub-ua+fb-fa)/F*304.8);
            if(sw && mm>=sw.min-0.5 && mm<=sw.max+0.5){ fl.destroy(); const [na, nb]=end==='a' ? [fa, ub] : [ua, fb]; setSpan(s, u, na, nb);
              const [xa, xb]=ext(s, x.g); if(end==='a') setSpan(s, x.g, fa, xb); else setSpan(s, x.g, xa, fb); to=end==='a' ? fa : fb; cut++; }
            else to=end==='a' ? fa : fb; }
          const ra=end==='a' ? p+dO : to, rb=end==='a' ? to : q-dO; if(rb-ra<150/304.8*F) return;
          if(mine().some(l=>isLoft(l) && sideOf(l)===s && (([la,lb])=>Math.min(lb, rb)-Math.max(la, ra)>0.5*(rb-ra))(ext(s, l)))) return;   // its loft there already
          // a one-door loft, as the reveal's (HL_LOFT with one shutter), at the run's loft line; only where it is made that narrow
          const lid=(window.HL_LOFT && HL_LOFT(cn.getAttr('modType'), { shutters:1, depthFt:x.g.getAttr('dft')||defOf(x.g).depthFt, topFt:mount(x.g) })) || null, lw=lid && ((MODULES[lid].sizes||{}).w);
          if(!lid || !MODULES[lid] || (lw && (rb-ra)/F*304.8<lw.min-0.5)) return;
          const g=placeModAt(lid, room, s, (ra+rb)/2); if(!g) return;
          g.setAttrs({ finish:x.g.getAttr('finish'), grade:x.g.getAttr('grade') }); makeWidth(g, (rb-ra)/F); made++; return; }
        if(fl) return;                                                                   // a filler there already
        // a kitchen filler is 50 mm at most (PD, 6 Dec 2026: "the fillers are too wide - it needs to be 50mm at MAX"), so none is
        // laid as wide as the side panel and no unit is narrowed for one: the panel stands past the unit where the wall is clear
        // (js/hl_reveal.js loftClosures), beside the open chimney too ("the chimney should be left completely open")
        if(P/MM > ((window.KITCHEN_RULES||{}).kitchenFillerMaxMm || 50) + 0.5) return;
        const fid=fillerAt(u); if(!fid) return;
        const D=(MODULES[fid].depthFt||1)*F, [ua, ub]=ext(s, u), m0=mount(u), t0=top(u);
        let span=end==='a' ? [ua-P, ua] : [ub, ub+P];
        if(clear(s, span[0], span[1], D, m0, t0, u)){
          // what it leaves before the next thing at its height (the chimney, a unit, a window, the wall): closed by the
          // filler too, up to 60 mm (the side panel is made to a filler up to 178 mm), so nothing stands open between
          const L=sideLen(room, s), dir=end==='a' ? -1 : 1, from=end==='a' ? span[0] : span[1], m=t0-m0;
          const edges=[end==='a' ? wh : L-wh].concat(mine().filter(n=>n!==u && !isClosure(n) && sideOf(n)===s && Math.min(top(n), t0)-Math.max(mount(n), m0)>0.05).map(n=>ext(s, n)[end==='a' ? 1 : 0]))
            .concat((room.openings||[]).filter(o=>o.getAttr('side')===s).map(o=>o.getAttr('off')-dir*(o.getAttr('wpx')||0)/2));
          const next=edges.filter(e=>dir*(e-from)>=-1).sort((x,y)=>dir*(x-y))[0], gap=next!=null ? dir*(next-from) : Infinity;
          if(m>0 && gap>MM && gap<=60*MM) span=end==='a' ? [span[0]-gap, span[1]] : [span[0], span[1]+gap]; }
        else {
          // in its place: the unit a step narrower (its own steps; at its least where a full step would go under it), the
          // lofts on it with it, the filler taking what that frees (the side panel is made to a filler of 93 to 178 mm)
          const sw=((defOf(u)||{}).sizes||{}).w, st=(sw && sw.step)||1, was=Math.round((ub-ua)/MM);
          const mm=sw ? Math.max(sw.min, was-Math.ceil(P/MM/st-1e-9)*st) : was;
          if((was-mm)*MM<P-25*MM){
            // it is at its least (a glass unit, say, beside the fridge): the next unit along gives up the panel's width instead,
            // this one and its lofts moving in by as much, so the filler and its panel stand at the run's end, inside the base
            // run, never over this unit's doors (PD, 21 Nov 2026, Aston Park E7; design case 13)
            const dir=end==='a' ? 1 : -1, lofts=g=>mine().filter(l=>isLoft(l) && sideOf(l)===s && meets(g, l) && (([a,b])=>(a+b)/2>ext(s, g)[0] && (a+b)/2<ext(s, g)[1])(ext(s, l)));
            // the units along from it, end to end at its height, to the first that can be made the panel's width narrower
            const chain=[u]; let v=null, d=0;
            for(let k=0; k<8 && !v; k++){ const c=chain[chain.length-1], near=end==='a' ? ext(s, c)[1] : ext(s, c)[0];
              const x=units().find(y=>!chain.includes(y) && sideOf(y)===s && Math.abs(mount(y)-m0)<0.15 && Math.abs(ext(s, y)[end==='a' ? 0 : 1]-near)<=tol); if(!x || /Corner/.test(roleOf(x))) break;
              const xw=((defOf(x)||{}).sizes||{}).w, xst=(xw && xw.step)||1, [xa, xb]=ext(s, x), xwas=Math.round((xb-xa)/MM);
              const xmm=xw ? Math.max(xw.min, xwas-Math.ceil(P/MM/xst-1e-9)*xst) : xwas;
              if((xwas-xmm)*MM>=P-25*MM){ v=x; d=(xwas-xmm)*MM; } else chain.push(x); }
            if(!v){
              // nothing along it narrows either (two 600 mm glass units, say): in open floor the filler stands just past the base
              // run, as before; beside the fridge the unit is made plain, its glass twin's width less the panel's, so the filler
              // and panel stay inside the run and clear of the fridge
              if(clear(s, span[0], span[1], D, m0, t0, u, true)){ /* the filler past the run's end, span as it is */ }
              else {
                const G=/^gola/.test(roleOf(u)), was=Math.round((ub-ua)/MM);
                // the plain two-door unit, else the one-door unit (made from 300 mm), whichever is made that narrow
                const cand=(G ? ['golaWall', 'golaWallSmall'] : ['kWall', 'kWallSmall']).map(r=>{ const i0=(HR[r]||[]).find(x=>MODULES[x]), id=i0 && window.HL_ON_LINE ? HL_ON_LINE(i0, G) : i0, w=id && ((MODULES[id]||{}).sizes||{}).w;
                  if(!w || id===u.getAttr('modType')) return null; const st=w.step||1, mm=Math.min(w.max, was-Math.ceil(P/MM/st-1e-9)*st); return mm>=w.min-0.5 && (was-mm)*MM>=P-25*MM ? { id, mm } : null; }).find(Boolean);
                if(!cand) return; const pid=cand.id, pmm=cand.mm;
                const na=end==='a' ? ub-pmm*MM : ua, nb=end==='a' ? ub : ua+pmm*MM, g2=placeModAt(pid, room, s, (na+nb)/2); if(!g2) return;
                setSpan(s, g2, na, nb); g2.setAttrs({ finish:u.getAttr('finish'), grade:u.getAttr('grade') }); redrawModule(g2); repriceModule(g2);
                const on=lofts(u).sort((p,q)=>ext(s, p)[0]-ext(s, q)[0]), e=end==='a' ? on[0] : on[on.length-1]; if(e){ const [ea, eb]=ext(s, e); if(end==='a') setSpan(s, e, na, eb); else setSpan(s, e, ea, nb); }
                u.destroy(); u=g2; cut++; span=end==='a' ? [ua, na] : [nb, ub];
                note(`${label(room)}: a glass wall unit beside the fridge made plain and narrower, so its filler and loft panel stand inside the base run, clear of the fridge.`); }
            }
            else {
            const [va, vb]=ext(s, v), onV=lofts(v).sort((p,q)=>ext(s, p)[0]-ext(s, q)[0]), moved=chain.flatMap(c=>[c, ...lofts(c)]);
            if(end==='a') setSpan(s, v, va+d, vb); else setSpan(s, v, va, vb-d);
            const e=end==='a' ? onV[0] : onV[onV.length-1]; if(e){ const [ea, eb]=ext(s, e); if(end==='a') setSpan(s, e, ea+d, eb); else setSpan(s, e, ea, eb-d); }
            moved.forEach(g=>{ const [ga, gb]=ext(s, g); setSpan(s, g, ga+dir*d, gb+dir*d); });
            cut++; span=end==='a' ? [ua, ua+d] : [ub-d, ub]; } }
          else {
          const on=mine().filter(l=>isLoft(l) && sideOf(l)===s && meets(u, l) && (([a,b])=>(a+b)/2>ua && (a+b)/2<ub)(ext(s, l))).sort((p,q)=>ext(s, p)[0]-ext(s, q)[0]);
          const na=end==='a' ? ub-mm*MM : ua, nb=end==='a' ? ub : ua+mm*MM; setSpan(s, u, na, nb); cut++;
          const e=end==='a' ? on[0] : on[on.length-1]; if(e){ const [ea, eb]=ext(s, e); if(end==='a') setSpan(s, e, na, eb); else setSpan(s, e, ea, nb); }
          span=end==='a' ? [ua, na] : [nb, ub]; } }
        const f=placeModAt(fid, room, s, (span[0]+span[1])/2, (span[1]-span[0])/F); if(!f) return;
        f.setAttrs({ finish:u.getAttr('finish'), grade:u.getAttr('grade'), hft:t0-m0 }); redrawModule(f); repriceModule(f); filled++; })); });
    // 3. one loft line: every loft up to the ceiling (loftToCeiling, above), and any its range keeps short of it at one top
    //    (the kitchen's most common, else the taller), each made to that height
    mine().filter(isLoft).forEach(g=>{ if(loftToCeiling(g)) level++; });
    const lofts=mine().filter(isLoft), tmm=g=>Math.round(top(g)*304.8), n={}; lofts.forEach(g=>{ n[tmm(g)]=(n[tmm(g)]||0)+1; });
    const T=+Object.keys(n).sort((x,y)=>(n[y]-n[x]) || (y-x))[0];
    lofts.forEach(g=>{ if(tmm(g)===T) return; const d=defOf(g), h=(T-mount(g)*304.8)/304.8, sh=((d.sizes||{}).h)||null;
      if(sh && (h*304.8<sh.min-0.5 || h*304.8>sh.max+0.5)) return;
      const id=window.HL_LOFT_MADE && HL_LOFT_MADE(d.src || g.getAttr('modType'), Math.round((g.getAttr('dft')||d.depthFt)*304.8), Math.round(mount(g)*304.8), Math.round(h*304.8));
      if(id && MODULES[id]) g.setAttr('modType', id);
      g.setAttr('hft', h); redrawModule(g); repriceModule(g); level++; });
    // 4. the closures, laid again: side panels over the fillers, loft bases, top fillers
    HL_LOFT_CLOSURES(room);
    if(joined) note(`${label(room)}: the wall row closed over the counter, ${joined} gap${joined>1?'s':''} between wall units, fillers, the chimney or a corner unit taken by the unit beside it made wider, a wall filler or a narrow wall unit (the wall units run as continuously as the base units).`);
    if(filled || cut || level || made) note(`${label(room)}: its lofts made to the units under them${filled ? `, ${filled} open end${filled>1?'s':''} closed by a wall filler under the loft's side panel${cut ? ` (${cut} beside a window or the chimney, the unit a step narrower)` : ''}` : ''}${level ? `, every loft at one height (${level} made to it)` : ''} (Loft CID: the loft's shutters in line with the units below).`);
    return true;
  }
  // a window's blind or curtains, picked on the window (PD, 11 Dec 2026: "The window here should ideally have an option to
  // have blinds"): what dresses it now taken off, then a roller or roman blind in the window, or a curtain pair from the
  // rod to the floor (sheer, eyelet, pleated, blackout), or nothing. Priced by SKU Creator at its width, as the rule's are
  const DRESS_NOW=(room, o)=>{ const F=FTpx(), side=o.getAttr('side'), off=o.getAttr('off'), wft=(o.getAttr('wpx')||0)/F;
    return layer.find('.modular').filter(g=>roomOf(g)===room && sideOf(g)===side && Math.abs(along(room, side, g)-off)<Math.max(F, wft*F/2) && ((defOf(g)||{}).d2==='hlcurtain' || ((defOf(g)||{}).hl||{}).role==='pelmet')); };
  window.HL_WINDOW_DRESS = (o, look) => {
    const room=o && (o.room || (typeof roomOf==='function' ? roomOf(o) : null)); if(!room) return { ok:false, why:'not in a room' };
    if(look===undefined){ const g=DRESS_NOW(room, o).find(g=>(defOf(g)||{}).d2==='hlcurtain'), h=g && (defOf(g).hl||{}); return { ok:true, now:h ? (h.kind==='blind' ? h.style : (/sheer/i.test(h.name) ? 'sheer' : /blackout/i.test(h.name) ? 'blackout' : h.style || 'eyelet')) : null, name:h ? h.name : null }; }
    DRESS_NOW(room, o).forEach(g=>g.destroy());
    if(look && look!=='none'){ const id=curtainId(look); if(!id) return { ok:false, why:'none in the catalogue' };
      if(!dressWindow(room, o, { look }, id, false)) return { ok:false, why:'no room for it at this window' }; }
    if(typeof updateSummary==='function') updateSummary(); layer.batchDraw(); if(typeof refresh3DIfActive==='function') refresh3DIfActive();
    return { ok:true };
  };
  window.HL_KITCHEN_LOFTS = room => { if(!room) return false; const r=kitchenLofts(room); if(window.HL_SIDES) HL_SIDES('fresh', room); layer.batchDraw(); return r; };
  // a designer's change opens or closes the ends of what stood beside it: those units' side panels priced on them, and no
  // other unit's (js/hl_complete.js HL_SIDES 'edit'; kept prices hold for the rest)
  const sidesAfterEdit = () => { try{ if(window.HL_SIDES && !(window.SCLock && SCLock.locked()) && HL_SIDES('edit') && typeof updateSummary==='function') updateSummary(); }catch(e){ console.warn('[rules] side panels', e); } };
  if(typeof layer!=='undefined' && layer && layer.on) layer.on('dragend.sides transformend.sides', sidesAfterEdit);
  ['deleteSelected', 'applyModuleLen'].forEach(fn=>{ const f=window[fn]; if(typeof f!=='function') return;
    window[fn]=function(){ const r=f.apply(this, arguments); sidesAfterEdit(); return r; }; });

  /* ---------------- false ceilings: the design the brief asks for ---------------- */
  // decor.ceilingLook: { '<label>' or 'master' or '<type>' or '*': 'peripheral' | 'island' | 'stepped' | 'round' }, in that
  // order, for each room with a false ceiling; none named: the peripheral cove
  function ceilings(s){
    const look=(s.decor||{}).ceilingLook; if(!look || typeof look!=='object' || !(window.HL_CEILINGS||[]).length) return;
    const done=[], seen=new Set(), on=r=>!!(r.getAttr('services')||{}).falseCeiling;
    rooms().forEach(r=>{ if(seen.has(r) || !on(r)) return;
      // a room drawn in parts has one ceiling (js/hl_complete.js, PD 26 Oct 2026): the look named for its largest part first
      const parts=(window.HL_FC_PARTS ? HL_FC_PARTS(r) : [r]).filter(on).sort((a,b)=>b.width()*b.height()-a.width()*a.height()); parts.forEach(p=>seen.add(p));
      const want=parts.map(p=>look[label(p)] || (p===masterRoom() && look.master) || look[rtype(p)]).find(Boolean) || look['*']; if(!want) return;
      const c=HL_CEILINGS.find(x=>x.layout===want || x.code===want || x.id===want); if(!c) return;
      parts.forEach(p=>p.setAttr('ceilingSku', c.id)); done.push(`${label(parts[0])}: ${c.name.replace(/ false ceiling.*$/i, '').toLowerCase()}`); });
    if(done.length) note(`False ceilings as the brief asks: ${[...new Set(done)].join('; ')}.`);
  }

  /* ---------------- AC, ceiling fans and wall lights ---------------- */
  // PD, 17 Oct 2026: "add the AC, fan and some of the lighting as props in the different rooms: the bedrooms and the
  // living room". Each bedroom and the living room get: a fan at the middle of the ceiling (over the sofa and over the
  // dining table in a living and dining over 220 sq ft), the 1400 mm sweep in a room over 120 sq ft, else the 1200 mm;
  // a pair of wall lights, the single head over each bedside, the two-head either side of the TV (else of the sofa);
  // and an AC on the clearest wall that is not the bed's or the TV's, never over a door, window, curtain, tall unit,
  // art or light. Shown at their store price as suggestions, each with its wiring point; a brief's `fixtures` (ac, fan,
  // wallLight) puts those in the quote. A room keeps a fixture it has. Returns how many it placed.
  const KEY_OF = { acSplit:'ac', ceilingFan:'fan', wallLight:'wallLight' };
  const ROT_OF = { T:0, B:180, L:270, R:90 };
  const isTvPiece = n => { const id=n.getAttr('skuId')||'', m=(typeof SKU_META!=='undefined' ? SKU_META : {})[id]||{}; return m.c==='TV' || /(^|-)TV(-|$)/.test((m.hl||{}).code||'') || /^tv$|_tv_|^hlf_tv/.test(id); };
  function fixtures(s){
    const H=window.HL_FIXTURES||{}; if(!(H.acSplit||H.ceilingFan||H.wallLight) || typeof SKUS==='undefined' || !window.HL_FIXTURE) return 0;
    const F=FTpx(), wh=(typeof WALL_HALF!=='undefined' ? WALL_HALF : 3), quoted=new Set((s.fixtures||[]).map(String)), done={};
    const fixOf=n=>HL_FIXTURE(n.getAttr('skuId')), inR=(n, room)=>(window.HL_FIXTURE_ROOM ? HL_FIXTURE_ROOM(n) : roomOf(n))===room;
    const has=(room, role)=>layer.find('.sku').some(n=>{ const f=fixOf(n); return f && f.role===role && inR(n, room); });
    // (a fixture marked by_hand, SKU Creator V2's ACs and fans, is a designer's to add: the rules place the catalogue's own)
    const ids=role=>(H[role]||[]).filter(id=>SKUS[id] && !(HL_FIXTURE(id)||{}).by_hand);
    // hung on a wall at c (px along it), its back to the wall; or from the ceiling at (x, y)
    const hang=(id, room, side, c)=>{ const f=HL_FIXTURE(id); addSku(id, quoted.has(KEY_OF[f.role])); const n=layer.find('.sku').slice(-1)[0]; if(!n || n.getAttr('skuId')!==id) return null;
      const d=(SKUS[id].d||0.5)*F/2+wh; n.rotation(ROT_OF[side]);
      n.position(side==='T' ? { x:room.x()+c, y:room.y()+d } : side==='B' ? { x:room.x()+c, y:room.y()+room.height()-d } : side==='L' ? { x:room.x()+d, y:room.y()+c } : { x:room.x()+room.width()-d, y:room.y()+c });
      return n; };
    const atCeiling=(id, x, y)=>{ const f=HL_FIXTURE(id); addSku(id, quoted.has(KEY_OF[f.role])); const n=layer.find('.sku').slice(-1)[0]; if(n && n.getAttr('skuId')===id){ n.rotation(0); n.position({ x, y }); } return n; };
    // what stands or hangs on a wall where nothing more can go, [from, to] px along it: a tall unit, a loft, a TV
    // panel, a curtain, the TV, art, a light already there
    const blocked=(room, side)=>{ const out=[];
      layer.find('.modular').forEach(g=>{ if(roomOf(g)!==room || sideOf(g)!==side) return; const d=defOf(g)||{}, role=(d.hl||{}).role||'';
        const flat=/^(wallPanel|flutedPanel|wallTrim|dado|mirrorPanel)$/.test(role), top=(d.mountFt||0)+(g.getAttr('hft')||d.heightFt||0);
        if(d.d2==='hlcurtain' || (!flat && top>5.4) || /^tv(Wall)?Panel$/.test(role)){ const a=along(room, side, g), w=(g.getAttr('wft')||d.wFt||0)*F/2; out.push([a-w, a+w]); } });
      layer.find('.sku').forEach(n=>{ if(!inR(n, room) || sideOf(n)!==side) return; const id=n.getAttr('skuId')||'', mounted=(n.getAttr('mountFt')||0)>1.5;
        if(!(mounted || isTvPiece(n) || /wall_art/.test(id))) return; const a=along(room, side, n), w=((SKUS[id]||{}).w||1)*F/2; out.push([a-w, a+w]); });
      return out; };
    const clearAt=(room, side, c, half)=>{ const segs=wallSegments(room, side); if(!segs.some(([u,v])=>c-half>=u && c+half<=v)) return false;
      return !blocked(room, side).some(([u,v])=>c+half>u-0.25*F && c-half<v+0.25*F); };
    // where a split AC hangs (PD, 7 Nov 2026: "The AC is getting stuck inside the space instead of ideally having a cutout
    // in the false ceiling ... it's getting merged into the wall ... It can also come out of the window"): on a wall, its
    // back to it, at its own height, its top 150 mm under the slab, clear of whatever it would run into there, its own
    // wall's and round a corner (a loft or a wardrobe on the next wall reaches 600 mm out of that corner), a curtain, a tall
    // unit, a TV, art, a light; a false ceiling's band over it is cut out round it (js/hl_complete.js HL_AC_POCKETS); never
    // over a door; over a window whose head it clears by 100 mm. Not the bed's or the TV's wall while another will take it,
    // a plain wall before a window, the longest clear stretch. { side, c (px along), z0 (ft), window }
    const acSpot=(room, id, lv)=>{
      const S=SKUS[id], f=HL_FIXTURE(id), w=(S.w||2.9)*F, d=(S.d||0.71)*F, h=S.h||0.98, H3=typeof WALL_H==='number' ? WALL_H : 9;
      const z0=Math.min(window.HL_FIXTURE_MOUNT ? HL_FIXTURE_MOUNT(f) : 7.5, H3-0.5-h), STRIP=d+150/304.8*F, PAD=0.25*F, step=0.25*F;
      const bed=layer.find('.sku').find(n=>roomOf(n)===room && isBedSku(n.getAttr('skuId'))), tvU=lv && (layer.find('.sku').find(n=>roomOf(n)===room && isTvPiece(n)) || layer.find('.modular').find(g=>roomOf(g)===room && /^tv/.test(((defOf(g)||{}).hl||{}).role||'')));
      const avoid=new Set([bed && sideOf(bed), tvU && sideOf(tvU)].filter(Boolean));
      // what is in the room, as plan boxes (px) with the heights they take (ft): a light, art or the TV on a wall takes its
      // whole stretch of wall, and so does a TV panel; panelling, trims and a dado by their own height, flat: a wall clear of
      // them first, else over them (where every wall is panelled, curtained or taken)
      const things=[];
      layer.find('.modular').forEach(g=>{ if(roomOf(g)!==room) return; const dd=defOf(g)||{}, role=(dd.hl||{}).role||'';
        const m=dd.mountFt||0; things.push({ b:boxOfN(g), z0:m, z1:/^tv(Wall)?Panel$/.test(role) ? H3 : m+(g.getAttr('hft')||dd.heightFt||0), flat:/^(wallPanel|flutedPanel|wallTrim|dado)$/.test(role) }); });
      layer.find('.sku').forEach(n=>{ if(!inR(n, room)) return; const sid=n.getAttr('skuId')||'', q=SKUS[sid]||{}, m=n.getAttr('mountFt')||0;
        if(m>1.5 || isTvPiece(n) || /wall_art/.test(sid)) things.push({ b:boxOfN(n), z0:0, z1:H3 }); else things.push({ b:boxOfN(n), z0:m, z1:m+(q.h||0) }); });
      // a point `out` px into the room from the wall, c px along it
      const pt=(side, c, out)=>side==='T' ? [room.x()+c, room.y()+wh+out] : side==='B' ? [room.x()+c, room.y()+room.height()-wh-out] : side==='L' ? [room.x()+wh+out, room.y()+c] : [room.x()+room.width()-wh-out, room.y()+c];
      const search=overFlat=>{ let best=null;
      ['T','B','L','R'].forEach(side=>{
        const Lw=sideLen(room, side), ops=(room.openings||[]).filter(o=>o.getAttr('side')===side), ok=[];
        for(let c=wh+1+w/2; c<=Lw-wh-1-w/2; c+=step){
          const a=c-w/2, b=c+w/2; let win=false, bad=false;
          ops.forEach(o=>{ const oa=o.getAttr('off')-(o.getAttr('wpx')||0)/2-0.15*F, ob=o.getAttr('off')+(o.getAttr('wpx')||0)/2+0.15*F; if(ob<=a || oa>=b) return;
            if(o.getAttr('openType')==='window' && (o.getAttr('head')||7)+100/304.8<=z0) win=true; else bad=true; });
          if(!bad){ const p=pt(side, a-PAD, 0), q=pt(side, b+PAD, STRIP), Z=[Math.min(p[0],q[0]), Math.min(p[1],q[1]), Math.max(p[0],q[0]), Math.max(p[1],q[1])];
            bad=things.some(t=>!(overFlat && t.flat) && t.z1>z0+0.03 && t.z0<z0+h-0.03 && t.b.x<Z[2]-1 && t.b.x+t.b.w>Z[0]+1 && t.b.y<Z[3]-1 && t.b.y+t.b.h>Z[1]+1); }
          ok.push(bad ? null : { c, z0, win }); }
        // the clear stretches, each hung at its middle
        let run=[]; const flush=()=>{ if(!run.length) return; const m=run[Math.floor(run.length/2)], len=run.length*step/F;
          const score=len-(avoid.has(side) ? 100 : 0)-(m.win ? 3 : 0); if(!best || score>best.score) best={ side, c:m.c, z0:m.z0, window:m.win, score }; run=[]; };
        ok.forEach(x=>{ if(x) run.push(x); else flush(); }); flush(); });
      return best; };
      return search(false) || search(true); };
    const big=r=>r.width()*r.height(), areaFt=r=>big(r)/(F*F);
    const byLabel={}; rooms().forEach(r=>{ const l=label(r); if(!byLabel[l] || big(r)>big(byLabel[l])) byLabel[l]=r; });
    const living=Object.values(byLabel).filter(r=>rtype(r)==='living').sort((a,b)=>big(b)-big(a))[0];
    const targets=Object.values(byLabel).filter(r=>rtype(r)==='bed' && areaFt(r)>=70 && Math.min(r.width(), r.height())>=7*F).concat(living ? [living] : []);
    const fanFor=room=>{ const L=ids('ceilingFan').map(id=>({ id, w:(HL_FIXTURE(id).w_mm||1200) })).sort((a,b)=>a.w-b.w); if(!L.length) return null;
      return (areaFt(room)>120 ? L[L.length-1] : L[0]).id; };
    targets.forEach(room=>{
      const lv=room===living, put=[];
      // 1. the fan, at the middle of the ceiling (a long living and dining: one over each zone)
      if(!has(room, 'ceilingFan')){ const id=fanFor(room);
        // the living's whole open space (an L's leg is a part of its own: 13 Dec 2026, the dining set in the leg had no fan),
        // and the centre table by its name as well as its code (V2's are coded hls_fur_0103_..., so the fan hung over the sofa)
        if(id){ const sp=lv && window.SCSpace ? SCSpace.of(room) : [room], inSp=n=>sp.includes(roomOf(n)), spFt=sp.reduce((t,r)=>t+areaFt(r), 0);
          const din=lv && layer.find('.sku').find(n=>inSp(n) && isDin(n)), sofa=lv && layer.find('.sku').find(n=>inSp(n) && isSofaN(n));
          if(din && sofa && spFt>220){ const ct=layer.find('.sku').find(n=>inSp(n) && !n.getAttr('prop') && /coffee|centre table|center table|nesting/i.test((n.getAttr('skuId')||'')+' '+((SKUS[n.getAttr('skuId')]||{}).name||''))) || sofa;
            atCeiling(id, ct.x(), ct.y()); atCeiling(id, din.x(), din.y()); put.push('two fans, over the sofa and the dining table'); }
          else { atCeiling(id, room.x()+room.width()/2, room.y()+room.height()/2); put.push(`a ${HL_FIXTURE(id).w_mm} mm fan`); } } }
      // 2. wall lights, a pair: over the bedsides, else either side of the TV, else of the sofa
      if(!has(room, 'wallLight')){
        const L=ids('wallLight').map(id=>({ id, w:HL_FIXTURE(id).w_mm||200 })).sort((a,b)=>a.w-b.w), one=L[0] && L[0].id, two=L.length ? L[L.length-1].id : null;
        const pair=(id, host, gap)=>{ if(!id || !host) return false; const side=sideOf(host); if(!side) return false;
          const c=along(room, side, host), w=((host.getAttr('wft')) || (SKUS[host.getAttr('skuId')]||{}).w || (defOf(host)||{}).wFt || 4)*F/2, off=w+gap*F, half=(SKUS[id].w||0.6)*F/2;
          if(!clearAt(room, side, c-off, half) || !clearAt(room, side, c+off, half)) return false;
          hang(id, room, side, c-off); hang(id, room, side, c+off); return side; };
        const bed=layer.find('.sku').find(n=>roomOf(n)===room && isBedSku(n.getAttr('skuId')));
        const tv=lv && (layer.find('.sku').find(n=>roomOf(n)===room && isTvPiece(n)) || layer.find('.modular').find(g=>roomOf(g)===room && /^tv|tvBase|tvConsole|tvHanging|tvFloat|tvComposite/.test(((defOf(g)||{}).hl||{}).role||'')));
        const sofa=lv && layer.find('.sku').find(n=>roomOf(n)===room && isSofaN(n));
        const sofaOnWall=sofa && (()=>{ const sd=sideOf(sofa), back=sd==='T' ? sofa.y()-room.y() : sd==='B' ? room.y()+room.height()-sofa.y() : sd==='L' ? sofa.x()-room.x() : room.x()+room.width()-sofa.x(); return back<((SKUS[sofa.getAttr('skuId')]||{}).d||3)*F/2+1.5*F; })();
        const at=bed ? pair(one, bed, 0.85) : lv ? (pair(two, tv, 1.2) || (sofaOnWall && pair(two, sofa, 0.8))) : false;
        if(at) put.push(`wall lights either side of the ${bed ? 'bed' : tv ? 'TV' : 'sofa'}`); }
      // 3. the AC, on the clearest wall that is not the bed's or the TV's
      if(!has(room, 'acSplit') && ids('acSplit').length){
        const id=ids('acSplit')[0], at=acSpot(room, id, lv);
        if(at){ const n=hang(id, room, at.side, at.c); if(n) n.setAttr('mountFt', at.z0); put.push(`an AC on wall ${at.side}${at.window ? ', over the window' : ''}`); } }
      if(put.length){ done[label(room)]=put; }
    });
    const n=Object.keys(done).length;
    if(n) note(`AC, fans and wall lights from the HomeLane Store (${Object.entries(done).map(([l, p])=>`${l}: ${p.join(', ')}`).join('; ')}); ${quoted.size ? 'the ones the brief asks for are in the quote, the rest' : 'all'} suggestions, each with its wiring point.`);
    return n;
  }
  // on a design already laid (a home opened, or one a designer has changed): add what its rooms lack
  window.HL_FIXTURES_PLACE = () => { if(typeof layer==='undefined') return 0; const n=fixtures(sig()); layer.batchDraw(); if(typeof updateSummary==='function') updateSummary(); return n; };

  /* ---------------- appliances ---------------- */
  function hobRole(s){
    const A=(s.appliances||[]).map(String), U=window.HL_APPLIANCE_UNIT||{}, p=plan(), budget=s.budgetPeak||0;
    const exact=A.find(a=>/^hob\d$|^inductionHob$/.test(a) && U[a]); if(exact) return exact;
    if(A.includes('induction') && U.inductionHob) return 'inductionHob';
    return [p.premium ? 'hob3' : p.gola ? 'hob4' : budget>=1000000 ? 'hob5' : 'hob2', 'hob2', 'hob4', 'hob3', 'hob5'].find(r=>U[r]) || null;
  }
  function chimneyRole(s){
    const A=(s.appliances||[]).map(String), U=window.HL_APPLIANCE_UNIT||{}, p=plan(), budget=s.budgetPeak||0, w=words(s);
    const exact=A.find(a=>/^chimney/.test(a) && a!=='chimneyIsland' && U[a]); if(exact) return exact;   // an island chimney hangs over an island hob; a hob on a wall takes a wall chimney
    if(A.includes('chimneyIsland') && U.chimneyCurved90) return 'chimneyCurved90';
    return [/low.?maint|easy.?clean|filterless/.test(w) ? 'chimneyFilterless' : p.premium ? 'chimneyCurved90' : budget && budget<600000 ? 'chimneyStraight60' : 'chimneyCurved90', 'chimneyCurved90', 'chimneyStraight60'].find(r=>U[r]) || null;
  }
  function swapUnit(g, id){
    addModule(id); const n=lastModule(); if(!n) return null;
    n.position(g.position()); n.rotation(g.rotation()); n.setAttrs({ grade:g.getAttr('grade') });
    redrawModule(n); repriceModule(n); g.destroy(); return n;
  }
  function appliances(s){
    const U=window.HL_APPLIANCE_UNIT||{}; if(!Object.keys(U).length) return;
    const hob=hobRole(s), chim=chimneyRole(s), done=[];
    // the burners the brief asks for (signals.hobBurners, 21 Oct 2026): of the store's hobs with that many, the nearest in
    // price to the one the budget picks
    const all=window.HL_APPLIANCE_UNITS ? [].concat(...Object.keys(HL_APPLIANCE_UNITS).filter(r=>/^hob\d|^inductionHob$/.test(r)).map(r=>HL_APPLIANCE_UNITS[r])) : [];
    const burners=id=>{ const m=String((MODULES[id]||{}).n||'').match(/(\d)\s*-?\s*burner/i); return m ? +m[1] : null; };
    const hobId=hob && s.hobBurners && burners(U[hob])!==s.hobBurners ? (all.filter(id=>burners(id)===s.hobBurners).sort((x,y)=>Math.abs(MODULES[x].price-MODULES[U[hob]].price)-Math.abs(MODULES[y].price-MODULES[U[hob]].price))[0] || U[hob]) : hob && U[hob];
    layer.find('.modular').filter(g=>g.getAttr('modType')==='hob').forEach(g=>{ if(hobId && swapUnit(g, hobId)) done.push(MODULES[hobId].n); });
    // a slanted chimney (PD, 6 Dec 2026: "Instead of doing the straight chimney, you should do the slanted one"; the wall over
    // it left open): of the store's wall chimneys drawn inclined or vertical glass, the width nearest the hob unit under it,
    // then the price nearest the one the budget picks. A chimney the brief names, a filterless one asked for, stays as asked
    const chimNamed=(s.appliances||[]).map(String).some(a=>/^chimney./.test(a) && a!=="chimneyIsland");   // a plain "chimney" names no model
    const SLANT=/inclined|vertical|slant|angled|tilt/i;
    const slanted=g=>{ if(!chim || chimNamed || chim==='chimneyFilterless') return null;
      const L=[].concat(...['chimneyStraight60','chimneyCurved90'].map(r=>(window.HL_APPLIANCE_UNITS||{})[r]||[])).filter(id=>{ const d=MODULES[id], a=(d&&d.hlAppliance)||{};
        return d && SLANT.test(d.n||'') && !/\bhob\b|burner/i.test(d.n||'') && (a.glb || a.glb_url); });
      if(!L.length) return null;
      const c={ x:g.x(), y:g.y() }, hobU=layer.find('.modular').find(b=>/Hob$/.test(((defOf(b)||{}).hl||{}).role||'') && (r=>c.x>=r.x-2 && c.x<=r.x+r.w+2 && c.y>=r.y-2 && c.y<=r.y+r.h+2)(boxOfN(b)));
      const want=hobU ? Math.round((hobU.getAttr('wft')||defOf(hobU).wFt)*304.8) : 900, ref=+(MODULES[U[chim]]||{}).price||0, w=id=>Math.round(MODULES[id].wFt*304.8);
      const blk=id=>/\bblack\b|\bBK\b|\bBLK\b|\bBL\b|-MBL\b|\bEBK\b/i.test(MODULES[id].n||'') ? 1 : 0;   // no black hood by default (PD, 11 Dec 2026)
      return L.slice().sort((x,y)=>blk(x)-blk(y) || (w(x)>want+5)-(w(y)>want+5) || Math.abs(w(x)-want)-Math.abs(w(y)-want) || Math.abs(MODULES[x].price-ref)-Math.abs(MODULES[y].price-ref) || x.localeCompare(y))[0]; };
    layer.find('.modular').filter(g=>g.getAttr('modType')==='chimney').forEach(g=>{ const id=slanted(g) || (chim && U[chim]); if(id && swapUnit(g, id)) done.push(MODULES[id].n); });
    // the sink from the store too: a double bowl where the brief asks for one, else a single (21 Oct 2026)
    const sinkR=((s.appliances||[]).map(String).includes('sinkDouble') || /double bowl|two bowl|2 bowl|double sink/.test(words(s))) && U.sinkDouble ? 'sinkDouble' : U.sinkSingle ? 'sinkSingle' : null;
    // no wider than the sink unit it sits on, so its bowl stands inside the carcass (PD, 16 Nov 2026, Eaton Park A2a: an
    // 813 mm sink on a 600 mm Gola sink unit, its bowl through the unit's sides, "glitching", its rim off the cut-out): the
    // design's own sink where it fits, else the widest of the store's that does, V2's and stainless steel first
    const sinkUnitW=g=>{ const c={ x:g.x(), y:g.y() }; const u=layer.find('.modular').find(b=>b!==g && /sink/i.test(((defOf(b)||{}).hl||{}).role||'') && ((defOf(b)||{}).d2!=='sink') && (r=>c.x>=r.x && c.x<=r.x+r.w && c.y>=r.y && c.y<=r.y+r.h)(boxOfN(b)));
      return u ? Math.round((u.getAttr('wft')||defOf(u).wFt||0)*304.8) : 0; };
    const sinkFor=(g, role)=>{ const id=U[role], W=sinkUnitW(g), mmW=x=>Math.round(((MODULES[x]||{}).wFt||0)*304.8); if(!id || !W || mmW(id)<=W) return id;
      const L=((window.HL_APPLIANCE_UNITS||{})[role]||[]).filter(x=>MODULES[x] && mmW(x)<=W && mmW(x)>=W-200);
      const pick=L.sort((x,y)=>(((MODULES[x].hlAppliance||{}).source==='v2' ? 0 : 1)-((MODULES[y].hlAppliance||{}).source==='v2' ? 0 : 1)) || ((/stainless|\bss\b|304/i.test(MODULES[x].n) ? 0 : 1)-(/stainless|\bss\b|304/i.test(MODULES[y].n) ? 0 : 1)) || (mmW(y)-mmW(x)) || (Math.abs(MODULES[x].price-MODULES[id].price)-Math.abs(MODULES[y].price-MODULES[id].price)))[0];
      if(pick) note(`Kitchen: a ${mmW(pick)} mm sink on the ${W} mm sink unit (the ${mmW(id)} mm one is wider than the unit).`);
      else note(`Kitchen: no sink in the catalogue fits the ${W} mm sink unit; the ${mmW(id)} mm one runs past its sides.`);
      return pick || id; };
    layer.find('.modular').filter(g=>g.getAttr('modType')==='sink').forEach(g=>{ const id=sinkR && sinkFor(g, sinkR); if(id && swapUnit(g, id)) done.push(MODULES[id].n); });
    // an oven in the tall oven housing, a microwave in the microwave unit: suggestions, as the fridge is
    const A=(s.appliances||[]).map(String), w=words(s), APL=window.HL_APPLIANCES||{}, p=plan();
    const want=k=>A.some(a=>a===k || a.startsWith(k));
    // named in the brief: they said yes to it, so it is in the quote (else a suggestion, as the fridge)
    const named=role=>A.includes(role) || A.some(a=>role.toLowerCase().startsWith(a.toLowerCase()));
    // an appliance housing's opening, mm up from the unit's foot, read off its model's parts (the gap between its fronts:
    // T1BS1TSO's shutter to 809 and flap from 1410; the oven tower preset PRE-T1BS1TSO-APL seats its oven at 812): the oven
    // goes in it, not at a fixed 850 (it ran 35 mm into the flap above)
    const SLOTS={ 'T1BS1TSO':[809, 1410], 'GOLA-T1BS1TSO':[806, 1430], 'MOD-TOH':[850, 1440], 'MOD-TOH-600':[850, 1440], 'T2BDR1TSTWO':[459, 1350] };
    const slotOf=g=>{ const h=(defOf(g)||{}).hl||{}; return SLOTS[h.code] || SLOTS[String(h.code||'').replace(/-\d+$/, '')] || null; };
    const mountOf=g=>{ const d=defOf(g)||{}, m=g.getAttr('mountFt'); return (m!=null ? m : d.mountFt) || 0; };
    // the built-in ovens and microwaves of a role, the one the brief or the tier names first, then any that fits the opening
    const sizeOf=id=>{ const k=SKUS[id]||{}; return { w:(k.w||0)*304.8, h:(k.h||0)*304.8 }; };
    const fitsSlot=(id, g, slot)=>{ const z=sizeOf(id), W=((g.getAttr('wft')||(defOf(g)||{}).wFt||2)*304.8); return z.h>0 && z.h<=slot[1]-slot[0]+6 && z.w<=W+2; };
    const ovenFor=(g, slot, role)=>{ const first=APL[role], all=Object.keys(SKUS).filter(id=>/^ovenBuiltIn/.test((SKU_META[id]||{}).role||((SKU_META[id]||{}).hl||{}).role||''));
      return [first, APL.ovenBuiltIn, APL.ovenBuiltInPremium, ...all].filter(id=>id && SKUS[id]).find(id=>fitsSlot(id, g, slot)) || null; };
    const housed=g=>layer.find('.sku').some(n=>n.getAttr('housedIn')===g.getAttr('uid'));
    const seat=(id, host, mountFt, inQuote)=>{ addSku(id, inQuote); const n=layer.find('.sku').slice(-1)[0]; if(!n) return null;
      n.position(host.position()); n.rotation(host.rotation()); n.setAttrs({ mountFt, housedIn:host.getAttr('uid')||null }); done.push(SKUS[id].name); return n; };
    // every oven housing gets its oven (PD, 12 Nov 2026: "if we are using the tall unit with a slot for an integrated
    // appliance, we should also put the appliance there ... that needs to slot it in the space available"): the one the
    // brief named, in the quote; else the tier's, a suggestion as the fridge is
    const ovenRole=A.find(a=>/^ovenBuiltIn/.test(a) && APL[a]) || (p.premium && APL.ovenBuiltInPremium ? 'ovenBuiltInPremium' : 'ovenBuiltIn');
    let ovens=0;
    // a microwave the brief asks for, where the kitchen has no microwave unit: in the housing's opening instead of the
    // suggested oven (it hung at a fixed 1500 mm in the tall unit before 12 Nov 2026; the opening takes a built-in
    // microwave), unless the brief asks for an oven too, which keeps the housing
    const mwWant=want('microwave') || (p.premium && want('oven')), mwRole=A.find(a=>/^microwave/.test(a) && APL[a]) || 'microwaveBuiltIn', mwId=APL[mwRole];
    const ovenWanted=want('oven') || /bake|baking|oven/.test(w), mwUnit=layer.find('.modular').find(g=>((defOf(g)||{}).hl||{}).role==='kMicro' && !housed(g));
    let mwPlaced=false;
    if(mwWant && mwId && SKUS[mwId] && !mwUnit && !ovenWanted){ const g=layer.find('.modular').find(x=>slotOf(x) && !housed(x) && fitsSlot(mwId, x, slotOf(x)));
      if(g && seat(mwId, g, mountOf(g)+slotOf(g)[0]/304.8, named(mwRole))) mwPlaced=true; }
    layer.find('.modular').filter(g=>slotOf(g) && !housed(g)).forEach(g=>{ const slot=slotOf(g), id=ovenFor(g, slot, ovenRole);
      if(!id){ note(`${label(roomOf(g)||{ getAttr:()=>'' }) || 'Kitchen'}: no oven in the catalogue fits ${((defOf(g)||{}).hl||{}).code}'s ${slot[1]-slot[0]} mm opening; it is left for one by hand.`); return; }
      if(seat(id, g, mountOf(g)+slot[0]/304.8, named(ovenRole))) ovens++; });
    // a microwave in every kitchen (PD, 15 Nov 2026: "in the kitchens, you're not placing any microwaves or other
    // appliances. Given that we have the 3D for them, shouldn't we just place them also? That looks more like a functional
    // kitchen"): one the brief asks for as before; else the microwave unit's, a built-in suggestion; else a countertop one
    // on a free stretch of counter. Never in an oven housing that holds the oven, which has no second opening
    // (SKU Creator V2's own of a kind where it has any: PD, 15 Nov 2026, "place V2 [pieces] by default")
    const counter=counterSpots(), byRole=r=>{ const L=((window.HL_CATALOGUE||{}).appliances||[]).filter(a=>a.role===r && SKUS[a.id] && !/\bwhite\b/i.test(a.name||'')), v2=L.filter(a=>a.source==='v2'); return (v2.length ? v2 : L).map(a=>a.id); };
    if(mwId && SKUS[mwId] && !mwPlaced && mwUnit) seat(mwId, mwUnit, mountOf(mwUnit)+18/304.8, mwWant && named(mwRole));
    else if(!mwPlaced && !/no microwave/.test(w)){ const id=counter.choose(byRole('microwaveConvection'), 'microwave');
      if(!(id && counter.put(id, 'far'))) note(`Kitchen: no free stretch of counter for a countertop microwave (${counter.why()}).`); }
    // the water purifier inside the wall unit over the sink, else on the wall beside the sink under the wall units (PD, 15 Nov 2026)
    { const id=counter.choose(byRole('waterPurifier'), 'purifier'); if(id && !counter.wall(id)) note('Kitchen: no wall beside the sink is free for a water purifier (a window or the hob is there).'); }
    // a small appliance for how they cook (PD, 15 Nov 2026: "an OTG, kettle or air fryer on the counter, by the brief's
    // cooking habits"): they bake, an OTG (none where an oven housing holds the oven); light meals, an air fryer; else the
    // store's electric kettle in place of the styling kettle
    { const anyOf=r=>((window.HL_CATALOGUE||{}).appliances||[]).filter(a=>a.role===r && SKUS[a.id] && !/\bwhite\b/i.test(a.name||'')).map(a=>a.id);
      const nameOf=id=>String((SKUS[id]||{}).name||''), kindOf=re=>{ const v=byRole('smallAppliance').filter(id=>re.test(nameOf(id))); return v.length ? v : anyOf('smallAppliance').filter(id=>re.test(nameOf(id))); };   // (V2's own of a kind first, else any)
      const small=[...new Set([...byRole('smallAppliance'), ...anyOf('smallAppliance')])], bake=want('otg') || want('oven') || /bake|baking|oven/.test(w), light=A.includes('induction') && A.includes('chimney');
      const otgIds=[...byRole('otg'), ...byRole('otg45'), ...byRole('otg60'), ...small.filter(id=>/oven toaster|\botg\b/i.test(nameOf(id)))];
      // (an oven in its housing already bakes: the kettle then)
      const pickS = bake && !ovens ? counter.choose(otgIds, 'otg') : light ? counter.choose(kindOf(/air fryer/i), 'fryer') : counter.choose(kindOf(/kettle/i), 'kettle');
      if(pickS){ const kettle=/kettle/i.test(nameOf(pickS)), prop=kettle && layer.find('.sku').find(n=>n.getAttr('skuId')==='prop_kettle' && n.getAttr('prop'));
        if(prop){ const at=prop.position(), rot=prop.rotation(), mount=prop.getAttr('mountFt'); addSku(pickS, false); const n=layer.find('.sku').slice(-1)[0];
          if(n){ n.position(at); n.rotation(rot); n.setAttr('mountFt', mount); prop.destroy(); done.push(SKUS[pickS].name); } }
        else if(!counter.put(pickS, 'near') && !counter.put(pickS, 'far')) note(`Kitchen: no free stretch of counter for the ${String(SKUS[pickS].name||'small appliance').replace(/\s*\(.*$/, '')} (${counter.why()}).`); } }
    function counterSpots(){
      const F=FTpx(), MM=F/304.8, ct=(MODULES.hlCounter.baseFt||2.7)+(MODULES.hlCounter.heightFt||0.07), K=rooms().find(r=>rtype(r)==='kitchen'), why=[];
      const wh=(typeof WALL_HALF!=='undefined' ? WALL_HALF : 3);
      const salt=K ? `${Math.round(K.width())}x${Math.round(K.height())}|${(s.persona||'')}` : '';
      const hash=t=>{ let h=2166136261; for(const c of t) h=Math.imul(h^c.charCodeAt(0), 16777619); return h>>>0; };
      // one of the store's models of a kind, varied home to home (the same home always the same)
      const choose=(ids, kind)=>{ const list=[...new Set(ids)].filter(id=>SKUS[id]).sort(); return list.length ? list[hash(salt+kind)%list.length] : null; };
      if(!K) return { choose, put:()=>false, wall:()=>false, why:()=>'no kitchen' };
      const kind=g=>(defOf(g)||{}).d2, mine=layer.find('.modular').filter(g=>roomOf(g)===K);
      const hobs=mine.filter(g=>kind(g)==='hob'), sinks=mine.filter(g=>kind(g)==='sink'), counters=mine.filter(g=>g.getAttr('modType')==='hlCounter');
      const spanOf=(side, g, w)=>{ const c=along(K, side, g), h=(w!=null ? w : (g.getAttr('wft')||(defOf(g)||{}).wFt||0)*F)/2; return [c-h, c+h]; };
      const cut=(list, [p, q])=>list.flatMap(([a, b])=>q<=a || p>=b ? [[a, b]] : [[a, Math.max(a, p)], [Math.min(b, q), b]]).filter(([a, b])=>b-a>1);
      const L=side=>(side==='T'||side==='B') ? K.width() : K.height();
      // on a wall: what stands in the way (a window, a door, a tall unit, the fridge, the chimney's hob, the sink)
      const blocked=(side, withSink)=>{ const out=[];
        (K.openings||[]).filter(o=>o.getAttr('side')===side).forEach(o=>out.push([o.getAttr('off')-(o.getAttr('wpx')||0)/2-40*MM, o.getAttr('off')+(o.getAttr('wpx')||0)/2+40*MM]));
        mine.filter(g=>sideOf(g)===side && /^(Tall)$/.test(((defOf(g)||{}).hl||{}).group||'')).forEach(g=>out.push(spanOf(side, g)));
        layer.find('.sku').filter(n=>roomOf(n)===K && sideOf(n)===side && !n.getAttr('prop') && !((n.getAttr('mountFt')||0)>0.5)).forEach(n=>out.push(spanOf(side, n, ((SKUS[n.getAttr('skuId')]||{}).w||2)*F)));
        hobs.filter(g=>sideOf(g)===side).forEach(g=>{ const [a, b]=spanOf(side, g); out.push([a-100*MM, b+100*MM]); });
        if(withSink) sinks.filter(g=>sideOf(g)===side).forEach(g=>{ const [a, b]=spanOf(side, g); out.push([a-60*MM, b+60*MM]); });
        return out; };
      // the counter tops by wall, less the hob, the sink and what stands on them (the props), each stretch as [a, b]
      const tops=()=>{ const out=[]; ['T','B','L','R'].forEach(side=>{ let free=counters.filter(g=>sideOf(g)===side).map(g=>spanOf(side, g));
        blocked(side, true).forEach(x=>{ free=cut(free, x); });
        layer.find('.sku').filter(n=>roomOf(n)===K && sideOf(n)===side && (n.getAttr('mountFt')||0)>=ct-0.2 && (n.getAttr('mountFt')||0)<ct+1.5).forEach(n=>{ free=cut(free, spanOf(side, n, ((SKUS[n.getAttr('skuId')]||{}).w||0.6)*F+40*MM)); });
        free.forEach(([a, b])=>out.push({ side, a:Math.max(a, wh), b:Math.min(b, L(side)-wh) })); }); return out.filter(r=>r.b>r.a); };
      const away=(side, c)=>{ const hs=hobs.filter(h=>sideOf(h)===side).map(h=>along(K, side, h)); return hs.length ? Math.min(...hs.map(h=>Math.abs(h-c))) : 99*F; };
      // a piece against a wall at `c` along it, its back `gapMm` off the wall
      const onWall=(id, side, c, mount, gapMm)=>{ const S=SKUS[id]; if(!S) return null; const off=wh+((S.d||1)/2)*F+(gapMm||20)*MM, rot={ T:0, R:90, B:180, L:270 }[side];
        addSku(id, false); const n=layer.find('.sku').slice(-1)[0]; if(!n) return null; n.rotation(rot);
        n.position(side==='T' ? { x:K.x()+c, y:K.y()+off } : side==='B' ? { x:K.x()+c, y:K.y()+K.height()-off } : side==='L' ? { x:K.x()+off, y:K.y()+c } : { x:K.x()+K.width()-off, y:K.y()+c });
        n.setAttr('mountFt', mount); done.push(S.name); return n; };
      // on the counter: the free stretch farthest from the hob ('far'), or nearest it ('near'), at its end away from the hob
      const put=(id, pref)=>{ const S=SKUS[id]; if(!S) return false; const need=(S.w||1.5)*F+60*MM, list=tops().filter(r=>r.b-r.a>=need);
        if(!list.length){ why.push(`${Math.round(need/MM)} mm wanted`); return false; }
        const score=r=>away(r.side, (r.a+r.b)/2)*(pref==='near' ? -1 : 1), best=list.sort((p,q)=>score(q)-score(p))[0];
        const lo=best.a+need/2, hi=best.b-need/2, farLo=away(best.side, lo)>=away(best.side, hi), c=(pref==='near') !== farLo ? lo : hi;
        return !!onWall(id, best.side, c, ct, 30); };
      // on the wall over the counter beside the sink: the nearest clear stretch of a wall with a counter under it, under the
      // wall units (their underside less 40 mm), else 250 mm over the counter
      const wall=id=>{ const S=SKUS[id]; if(!S) return false; const w=(S.w||1)*F;
        // first inside the wall unit over the sink, on its floor, out of sight (PD, 15 Nov 2026: "The RO should generally be
        // behind the wall unit above the wash basin or sink in the kitchen. Just place it inside there"): a closed unit (not
        // glass) the purifier fits in, 18 mm boards round it
        for(const sk of sinks){ const side=sideOf(sk), cs=along(K, side, sk);
          // over the sink, else the nearest beside it, left or right, within 1200 mm of the sink's middle (PD, 11 Dec 2026:
          // "It sits behind the wall cabinet, inside a wall cabinet, which you can open and see the filter there"); never a
          // loft (mounted over the wall row) or a glass unit
          const off=g=>(([a,b])=>Math.max(0, a-cs, cs-b))(spanOf(side, g));
          const over=mine.filter(g=>sideOf(g)===side && ((defOf(g)||{}).hl||{}).group==='Wall' && !((defOf(g)||{}).hl||{}).glass && !/Filler$|^loft/i.test(((defOf(g)||{}).hl||{}).role||'') && !/LOFT/i.test(String(((defOf(g)||{}).hl||{}).code||'')) && ((defOf(g)||{}).mountFt||0)<7 && off(g)<=1200*MM)
            .sort((p, q)=>off(p)-off(q))
            .filter(g=>{ const d=defOf(g), uw=(g.getAttr('wft')||d.wFt||0)*304.8, uh=(g.getAttr('hft')||d.heightFt||0)*304.8, ud=(g.getAttr('dft')||d.depthFt||0)*304.8;
              const pw=(S.w||0)*304.8, ph=(S.h||0)*304.8, pd=(S.d||0)*304.8; if(ph>uh-36) return false;
              return (pw<=uw-36 && pd<=ud-20) || (pd<=uw-36 && pw<=ud-20); });
          for(const g of over){ const n=onWall(id, side, along(K, side, g), ((defOf(g).mountFt||0)+18/304.8), 22); if(!n) continue;
            // turned side on where it is deeper than the unit and narrower than it is deep (the catalogue's 399 mm deep RO in a
            // 371 mm wall unit)
            const d=defOf(g), ud=(g.getAttr('dft')||d.depthFt||0)*304.8;
            if((S.d||0)*304.8>ud-20){ const dl=((S.w||0)-(S.d||0))/2*F, nv={ T:[0,1], B:[0,-1], L:[1,0], R:[-1,0] }[side];
              n.rotation(n.rotation()+90); n.position({ x:n.x()+nv[0]*dl, y:n.y()+nv[1]*dl }); n.setAttr('turned', true); }
            n.setAttrs({ housedIn:g.getAttr('uid')||null }); return true; } }
        for(const sk of sinks){ const side=sideOf(sk), cs=along(K, side, sk), [sa, sb]=spanOf(side, sk);
          let free=counters.filter(g=>sideOf(g)===side).map(g=>spanOf(side, g));
          // the counter of the run that turns the corner runs under this wall too, to the corner
          const ex=free.length ? [Math.min(...free.map(x=>x[0])), Math.max(...free.map(x=>x[1]))] : null;
          if(ex){ if(ex[0]<=WALL_HALF_MM()*MM+700*MM && counters.some(g=>sideOf(g)!==side && sideOf(g)!==({T:'B',B:'T',L:'R',R:'L'})[side])) free.push([wh, ex[0]]);
            if(ex[1]>=L(side)-700*MM && counters.some(g=>sideOf(g)!==side && sideOf(g)!==({T:'B',B:'T',L:'R',R:'L'})[side])) free.push([ex[1], L(side)-wh]); }
          free=free.map(([a, b])=>[Math.max(a, wh), Math.min(b, L(side)-wh)]);
          blocked(side, true).forEach(x=>{ free=cut(free, x); });
          // never over what stands on the counter (PD, 21 Nov 2026, Aston Park E7: "why are the water purifier and the oven
          // merging into each other?": it hung 158 mm over the counter, through the microwave under it)
          layer.find('.sku').filter(n=>roomOf(n)===K && sideOf(n)===side && n.getAttr('skuId')!==id && (n.getAttr('mountFt')||0)>=ct-0.2 && (n.getAttr('mountFt')||0)<ct+1.5)
            .forEach(n=>{ free=cut(free, spanOf(side, n, ((SKUS[n.getAttr('skuId')]||{}).w||0.6)*F+60*MM)); });
          const spots=free.filter(([a, b])=>b-a>=w+40*MM).map(([a, b])=>{ const c=cs<a ? a+w/2+20*MM : cs>b ? b-w/2-20*MM : null; return c; }).filter(c=>c!=null).sort((p, q)=>Math.abs(p-cs)-Math.abs(q-cs));
          for(const c of spots){
            const n=onWall(id, side, c, ct+0.5, 25); if(!n) continue;   // 25 mm off the wall: clear of the 12 mm tiles behind the counter (PD, 22 Nov 2026: "the water purifier backend is glitching")
            // under whatever wall unit is over it, on this wall or a corner unit's return from the next: its underside less 40 mm
            const b=boxOfN(n), over=mine.filter(g=>((defOf(g)||{}).hl||{}).group==='Wall' && (r=>r.x<b.x+b.w-1 && r.x+r.w>b.x+1 && r.y<b.y+b.h-1 && r.y+r.h>b.y+1)(boxOfN(g)));
            const bottom=over.length ? Math.min(...over.map(g=>(defOf(g)||{}).mountFt||0)) : null, h=S.h||1.7, mount=bottom!=null ? bottom-h-40/304.8 : ct+250/304.8;
            if(mount<ct+50/304.8){ n.destroy(); done.pop(); continue; }                             // no room under the wall units
            n.setAttr('mountFt', mount); return true; } }
        return false; };
      const WALL_HALF_MM=()=>wh/MM;
      return { choose, put, wall, why:()=>why.join(', ') || 'every stretch carries the hob, the sink or a corner' };
    }
    if(done.length) note(`Kitchen appliances from the catalogue: ${[...new Set(done)].join(', ')} (the oven, microwave, water purifier and small appliances as suggestions, as the fridge).`);
  }

  /* ---------------- curtains and blinds ---------------- */
  const LOOK_ROLE = { sheer:'curtainSheer', blackout:'curtainBlackout', eyelet:'curtain', pleat:'curtain', roman:'blindRoman', roller:'blindRoller' };
  function lookFor(s, room){
    const L=(s.decor && s.decor.curtainLook) || {}, lbl=label(room), t=rtype(room);
    const master=room===masterRoom();
    const set=L[lbl] || (master && L.master) || L[t] || null;
    if(set && set.look) return set;
    const w=words(s);
    if(t==='bed') return { look:/sleep|nap|baby|toddler|dark|night shift/.test(w) ? 'blackout' : plan().premium ? 'pleat' : 'eyelet', colour:set && set.colour };
    if(t==='living' || t==='dining') return { look:'sheer', colour:set && set.colour };
    if(t==='kitchen' || /study/i.test(lbl)) return { look:'roller', colour:set && set.colour };
    return { look:'eyelet', colour:set && set.colour };
  }
  function curtainId(look){
    const role=LOOK_ROLE[look] || 'curtain', list=(window.HL_FURNISH||{})[role] || [];
    if(role==='curtain'){ const m=list.find(id=>String((MODULES[id].hl||{}).style||'').startsWith(look)); if(m) return m; }   // 'pleat' is the pleated one
    return list[0] || ((window.HL_FURNISH||{}).curtain||[])[0] || null;
  }
  // one window (or sliding door) dressed: its curtain pair from the rod to the floor, or a blind in the window; false when
  // it has one already or none fits
  function dressWindow(room, o, look, id, pelmet){
    const F=FTpx(), WH=(typeof WALL_H!=='undefined' ? WALL_H : 9), def=MODULES[id], blind=(def.hl||{}).kind==='blind';

        const side=o.getAttr('side'), off=o.getAttr('off'), wft=(o.getAttr('wpx')||0)/F, slide=o.getAttr('openType')==='door';
        if(wft<1) return false;
        // a window that has its curtain already (a layout the plan learned, laid before this) is not curtained again (22 Oct
        // 2026: on the WhatsApp plan the learned living kept its curtains and curtain boxes, and a second set went over them)
        const at=g=>Math.abs(along(room, side, g)-off)<Math.max(F, wft*F/2);
        if(layer.find('.modular').some(g=>roomOf(g)===room && sideOf(g)===side && at(g) && ((defOf(g)||{}).d2==='hlcurtain' || ((defOf(g)||{}).hl||{}).role==='pelmet')))return true;
        const head=slide ? (o.getAttr('dh')||7) : (o.getAttr('head')||7), sill=slide ? 0 : (o.getAttr('sill')||3);
        let g, L, mount, drop;
        if(blind && !slide){ L=wft; mount=sill; drop=Math.max(1.5, head-sill); }
        else { L=Math.min(wft+1.0, sideLen(room, side)/F-0.3); const rod=Math.min(WH-0.35, head+0.5); mount=0.06; drop=rod-mount; }
        g=keepIn(placeModAt(blind && slide ? (curtainId(rtype(room)==='bed' ? 'pleat' : 'sheer')||id) : id, room, side, off, L), room); if(!g) return false;
        // the colour the brief asked for: the store design nearest it where the SKU lists its designs, else a tint
        const near=window.HL_FABRIC_NEAR && look.colour ? HL_FABRIC_NEAR(defOf(g).hl, look.colour) : null;
        g.setAttrs({ hft:drop, mountFt:mount, finish:near ? 'fab:'+near.id : look.colour && /^#/.test(look.colour) ? look.colour : 'asis' }); redrawModule(g); repriceModule(g);
        if(pelmet && !blind){
          const pid=((window.HL_ROLE||{}).pelmet||[]).slice().sort((a,b)=>((MODULES[b].sizes||{}).w||{max:0}).max-((MODULES[a].sizes||{}).w||{max:0}).max)[0];
          const p=pid && placeModAt(pid, room, side, off);
          if(p){ makeWidth(p, L);
            // at a corner, two walls' curtain boxes meet: this one stops at the other's face, never into it (HomeLane's
            // design check, overlapping modules; 5 Nov 2026: Lakeside's master bedroom had two crossed by 180 x 139 mm)
            const H=side==='T' || side==='B', box=g=>g.getClientRect({ relativeTo:layer });
            layer.find('.modular').filter(q=>q!==p && roomOf(q)===room && ((defOf(q)||{}).hl||{}).role==='pelmet').forEach(q=>{
              const r=box(p), b=box(q), ox=Math.min(r.x+r.width, b.x+b.width)-Math.max(r.x, b.x), oy=Math.min(r.y+r.height, b.y+b.height)-Math.max(r.y, b.y);
              if(ox<=0.5 || oy<=0.5) return;
              const cut=H ? ox : oy, low=H ? b.x+b.width/2<r.x+r.width/2 : b.y+b.height/2<r.y+r.height/2, w0=p.getAttr('wft');
              const w=makeWidth(p, w0-cut/F), dc=(w0-w)*F/2*(low ? 1 : -1); if(H) p.x(p.x()+dc); else p.y(p.y()+dc); }); }
        }
    return true;
  }
  function curtains(s){
    const d=s.decor||{}; if(!d.curtains) return;
    const target=scopeRooms(d.curtains).filter(r=>!['toilet','stoilet','balcony','utility','service'].includes(rtype(r)));
    const pelmetRooms=new Set(scopeRooms(d.pelmet)), done=[], F=FTpx(), WH=(typeof WALL_H!=='undefined' ? WALL_H : 9);
    target.forEach(room=>{
      const look=lookFor(s, room), id=curtainId(look.look); if(!id) return;
      const def=MODULES[id], blind=(def.hl||{}).kind==='blind';
      (room.openings||[]).filter(o=>o.getAttr('openType')==='window' || (o.getAttr('openType')==='door' && o.getAttr('slide'))).forEach(o=>{
        if(dressWindow(room, o, look, id, pelmetRooms.has(room))) done.push(label(room));
      });
    });
    if(done.length) note(`Curtains and blinds made to ${done.length} window${done.length>1?'s':''} (${[...new Set(done)].join(', ')}), from the rod to the floor, a blind in the window; priced by SKU Creator at each width.`);
  }

  /* ---------------- glass shades ---------------- */
  // PD, 15 Nov 2026: black frames with "options for clear, tinted, and fluted, which we should try and showcase": each home
  // shows the three, by where the glass is. The kitchen's glass wall units tinted (grey or bronze), the TV wall's fluted
  // (clear or bronze fluted), a crockery or display unit's clear; the shade varies home to home, the same home always the
  // same. The frames are drawn black (js/hl_catalogue.js glassLook). A shade a unit already has (a designer's) is kept
  const GLASS={ tinted:['cfs-glass-grey-tinted-glass', 'cfs-glass-bronze-tinted-glass'], fluted:['cfs-glass-normal-fluted-glass', 'cfs-glass-bronze-tinted-fluted-glass'], clear:['cfs-glass-clear-glass'] };
  function glassLooks(){
    const K=rooms().filter(r=>rtype(r)==='kitchen')[0], salt=K ? `${Math.round(K.width())}x${Math.round(K.height())}` : 'home';
    const h=t=>{ let v=2166136261; for(const c of t) v=Math.imul(v^c.charCodeAt(0), 16777619); return v>>>0; }, pick=k=>GLASS[k][h(salt+k)%GLASS[k].length];
    const tvUnits=layer.find('.modular').filter(g=>/^tv(Float|Hanging|Base|Console|Composite)/.test(((defOf(g)||{}).hl||{}).role||''));
    const onTvWall=g=>tvUnits.some(u=>roomOf(u)===roomOf(g) && sideOf(u)===sideOf(g) && Math.abs(along(roomOf(g), sideOf(g), g)-along(roomOf(u), sideOf(u), u))<((u.getAttr('wft')||defOf(u).wFt||0)/2+4)*FTpx());
    let n=0; layer.find('.modular').forEach(g=>{ const d=defOf(g)||{}; if(!d.hl || !d.hl.glass || g.getAttr('glass') || !roomOf(g)) return;
      const kind=rtype(roomOf(g))==='kitchen' ? 'tinted' : onTvWall(g) ? 'fluted' : 'clear'; g.setAttr('glass', pick(kind)); n++; });
    if(n) note(`Glass: ${n} glass-shuttered unit${n>1?'s':''} in black aluminium frames: the kitchen's in ${pick('tinted').replace(/^cfs-glass-|-glass$/g, '').replace(/-/g, ' ')}, the TV wall's in ${pick('fluted').replace(/^cfs-glass-|-glass$/g, '').replace(/-/g, ' ')}, the rest clear (the glass shades of SKU Creator's finish library).`);
  }

  /* ---------------- the TV wall, finished ---------------- */
  // PD, 15 Nov 2026: "It needs to have cladding or a panel at the back. It needs to have a floating or floor-mounted unit.
  // It should essentially have some glass components and a nice television based on the size available. A TV unit is one
  // of the primary pieces that people get in their homes." The unit and the cladding are laid before (the theme's preset,
  // the sitting area's unit, panelling); here: glass where the wall has none (a floating glass cabinet at one end of the
  // unit, else a glass wall cabinet beside the TV), and the largest TV the unit and the sofa's distance take
  const TV_OWN=/^tv(Float|Hanging|Base|Console|Composite)/, TV_SIZES=[['hlf_tv_75_crystal', 75], ['hlf_tv_65', 65], ['hlf_tv_55', 55], ['hlf_tv_50_neoqled', 50], ['hlf_tv_43', 43]];
  // a piece standing on the floor or hung low (under 4 ft) keeps 2.5 ft clear of the dining set, chairs and all, as the
  // crockery unit does (js/space_rules.js placeCrockery; PD, 16 Nov 2026, Eaton Park A2a: a glass cabinet beside the TV
  // wall stood 0.4 ft from a dining chair: "the table should be separate")
  const nearDining = (box, room, m0) => { if((m0||0)>=4) return false; const F=FTpx(), e=2.5*F, g={ x:box.x-e, y:box.y-e, w:box.w+2*e, h:box.h+2*e };
    return layer.find('.sku').some(n=>!n.getAttr('prop') && (!room || roomOf(n)===room) && /dining|_din_|din_\d/i.test((n.getAttr('skuId')||'')+' '+((SKUS[n.getAttr('skuId')]||{}).name||'')) && (b=>b.x<g.x+g.w && b.x+b.w>g.x && b.y<g.y+g.h && b.y+b.h>g.y)(boxOfN(n))); };
  window.HL_NEAR_DINING = nearDining;
  function tvWallDone(s, likedTv){
    const F=FTpx(), did=[];
    layer.find('.modular').filter(g=>TV_OWN.test(((defOf(g)||{}).hl||{}).role||'') && roomOf(g) && /living|dining/.test(rtype(roomOf(g)))).forEach(u=>{
      const room=roomOf(u), side=sideOf(u), r=u.rotation()*Math.PI/180, fx=-Math.sin(r), fy=Math.cos(r), uw=(u.getAttr('wft')||defOf(u).wFt||0)*F, at=along(room, side, u);
      const tv=layer.find('.sku').find(n=>!n.getAttr('prop') && isTvPiece(n) && Math.hypot(n.x()-u.x(), n.y()-u.y())<uw/2+F);
      // glass: none yet on this wall within reach of the unit
      // (edge to edge: a glass crockery unit 1 ft past the TV unit's end is near, however wide: 16 Nov 2026, Eaton Park A2a)
      const near=g=>roomOf(g)===room && sideOf(g)===side && Math.abs(along(room, side, g)-at)<uw/2+(g.getAttr('wft')||(defOf(g)||{}).wFt||0)*F/2+3*F;
      const glassy=layer.find('.modular').some(g=>near(g) && /Glass|glass|AGS|WGS|GS/.test(((defOf(g)||{}).hl||{}).code+' '+((defOf(g)||{}).hl||{}).role+' '+(defOf(g).n||'')));
      // Since 22 Nov 2026 (PD: "keep glass where there's room") glass goes up wherever it fits: the feature wall's own pieces
      // (its backdrop, its fluted wood, its shelves: panels in a library finish) are pieces it must clear, as any unit is
      const feat=x=>/^(wallPanel|flutedPanel)$/.test(((defOf(x)||{}).hl||{}).role||'') && /^fl:/.test(x.getAttr('finish')||'');
      let lastOver=null;                                     // a wall glass hung over the unit's end: checked again once the TV is sized
      if(!likedTv && !glassy){ const H=window.HL_ROLE||{}, gap=20/304.8*F;
        const why_=[], lo=at-uw/2, hi=at+uw/2, put=(id, c, why)=>{ const g=placeModAt(id, room, side, c); if(!g) return false;
            // (a wall glass unit over the end of the TV unit may hang on the backdrop, as it hung on the TV panel before: a short
            // wall's only glass, Avalon Park D1, design case 23; beside the unit it clears the feature's wood and shelves)
            const over=/over the end/.test(why), mine=x=>feat(x) && !(over && ((defOf(x)||{}).hl||{}).role==='wallPanel');
            const others=layer.find('.modular').filter(x=>x!==g && roomOf(x)===room && sideOf(x)===side && (mine(x) || !/Panel$|^wallPanel|^flutedPanel|^wallTrim|^dado/.test(((defOf(x)||{}).hl||{}).role||'')) && x!==u);
            const b=g.getClientRect({ relativeTo:layer }), m0=defOf(g).mountFt||0, m1=m0+(defOf(g).heightFt||0);
            const clash=others.some(x=>{ const c=x.getClientRect({ relativeTo:layer }), x0=defOf(x).mountFt||0, x1=x0+(defOf(x).heightFt||0); return c.x<b.x+b.width-1 && c.x+c.width>b.x+1 && c.y<b.y+b.height-1 && c.y+c.height>b.y+1 && x0<m1 && x1>m0; });
            // on the wall between its doors and windows, and clear of every piece standing there at its height
            const a0=along(room, side, g)-(g.getAttr('wft')||defOf(g).wFt)*F/2, a1=a0+(g.getAttr('wft')||defOf(g).wFt)*F, segs=wallSegments(room, side);
            const swing=window.SpaceRules && (SpaceRules.inSwing || SpaceRules._inSwing), bx={ x:b.x, y:b.y, w:b.width, h:b.height };
            const inWall=segs.some(([p, q])=>a0>=p-1 && a1<=q+1) && !(swing && layer.find('.room').some(R=>(R.openings||[]).some(o=>swing(bx, R, o)))) && !layer.find('.sku').some(n=>{ if(n.getAttr('prop') || roomOf(n)!==room) return false; const c=n.getClientRect({ relativeTo:layer }), S=SKUS[n.getAttr('skuId')]||{}, z0=n.getAttr('mountFt')||0, z1=z0+(S.h||3);
              return c.x<b.x+b.width-1 && c.x+c.width>b.x+1 && c.y<b.y+b.height-1 && c.y+c.height>b.y+1 && z0<m1 && z1>m0; });
            // (over the end of the unit only clear of the TV: a wide TV on a short unit leaves no end free)
            const uTop=((defOf(u)||{}).mountFt||0)+(u.getAttr('hft')||(defOf(u)||{}).heightFt||0), tvH=n=>{ const m=((window.SKU_META||{})[n.getAttr('skuId')]||{}).hl||{}; return m.h_mm ? m.h_mm/304.8 : ((SKUS[n.getAttr('skuId')]||{}).h||3); };
            const onTv=over && layer.find('.sku').some(n=>{ if(n.getAttr('prop') || roomOf(n)!==room || !/^(tv|hlf_tv)/.test(n.getAttr('skuId')||'')) return false;   // along the wall: a TV stands forward of it on its unit
              const r=n.getClientRect({ relativeTo:layer }), w=Math.max(r.width, r.height), c=along(room, side, n), top=Math.max(uTop, n.getAttr('mountFt')||0)+tvH(n);
              return top>m0-0.05 && c-w/2<a1-1 && c+w/2>a0+1; });
            if(onTv){ why_.push(`${MODULES[id].hl.code} over the TV`); g.destroy(); return false; }
            const dine=!clash && inWall && nearDining(bx, room, m0);
            if(dine){ why_.push(`${MODULES[id].hl.code} under 2.5 ft from the dining chairs`); g.destroy(); return false; }
            if(clash || !inWall){ why_.push(`${MODULES[id].hl.code} ${clash ? 'meets '+others.filter(x=>{ const c=x.getClientRect({ relativeTo:layer }); return c.x<b.x+b.width-1 && c.x+c.width>b.x+1 && c.y<b.y+b.height-1 && c.y+c.height>b.y+1; }).map(x=>((defOf(x)||{}).hl||{}).code||x.getAttr('modType')).join(',') : 'off the wall, or a piece stands there'}`); g.destroy(); return false; }
            g.setAttrs({ finish:u.getAttr('finish'), grade:u.getAttr('grade') }); if(layer.find('.modular').some(x=>feat(x) && near(x))) g.setAttr('feature', { look:'glass' }); if(over) lastOver=g;   // a feature wall's glass, kept in every budget with it (js/budget_fit.js)
            redrawModule(g); repriceModule(g); did.push(`${label(room)}: ${MODULES[id].hl.code} ${why}`); return true; };
        const med=(H.livingGlassMedium||[]).find(x=>MODULES[x]), wall=(H.wallGlass1||[]).filter(x=>MODULES[x]).sort((x,y)=>MODULES[x].wFt-MODULES[y].wFt)[0];
        const mw=med ? MODULES[med].wFt*F : 0, ww=wall ? MODULES[wall].wFt*F : 0;
        // never a second tall glass unit in the space (the rules' one-glass, PD 8 Nov 2026: the open-kitchen 3BHK's living nook
        // had the crockery unit's glass and this one, 23 Nov 2026)
        const GT=window.HL_GLASS_TALL || /^(crockery|crockeryTall1|display)$/, sp=window.SCSpace ? SCSpace.of(room) : [room];
        const tallGlass=layer.find('.modular').some(g=>sp.includes(roomOf(g)) && GT.test(((defOf(g)||{}).hl||{}).role||''));
        const tries=[...(med && !(tallGlass && GT.test(((MODULES[med]||{}).hl||{}).role||'')) ? [[med, hi+gap+mw/2, 'beside the TV unit, floating'], [med, lo-gap-mw/2, 'beside the TV unit, floating']] : []),
          // (no glass hung over the unit's end: PD, 22 Nov 2026, "leave the glass out if it can't stand beside")
          ];
        if(!tries.some(([id, c, why])=>put(id, c, why))) did.push(`${label(room)}: no glass cabinet fits the TV wall (${why_.join('; ')})`);
        else if(why_.length) did.push(`(passed over: ${why_.join('; ')})`); }
      // the TV: as wide as the unit takes (100 mm in from its ends, or up to 300 mm past a small one) and as big as the sofa's distance takes (4K: about
      // 1.2 times the screen's diagonal), the largest of the catalogue's
      if(!tv) return;
      const sofas=layer.find('.sku').filter(n=>!n.getAttr('prop') && /sofa|sectional/i.test((n.getAttr('skuId')||'')+' '+((SKUS[n.getAttr('skuId')]||{}).name||'')) && /living|dining/.test(rtype(roomOf(n)||{ getAttr:()=>'' })));
      const dist=Math.min(...sofas.map(n=>{ const dx=n.x()-tv.x(), dy=n.y()-tv.y(), ahead=dx*fx+dy*fy, off=Math.abs(dx*-fy+dy*fx); return ahead>0 && off<6*F ? (ahead/F-((SKUS[n.getAttr('skuId')]||{}).d||3)/2) : Infinity; }));
      // the TV wholly over its unit (PD, 22 Nov 2026: "It needs to be above the base unit completely"): never past the unit's
      // ends (50 mm in from each), centred on it, hung 100 mm over its top, never down behind it (a unit floated or swapped
      // after the TV was laid left it hanging behind the unit's top, Aston Park E7)
      const uTop0=((defOf(u)||{}).mountFt||0)+(u.getAttr('hft')||(defOf(u)||{}).heightFt||0)+(((defOf(u)||{}).hl||{}).counter_top==='board' && MODULES.hlTvTop ? MODULES.hlTvTop.heightFt : 0);
      const seat=t=>{ if(!t || !t.getLayer()) return; t.setAttrs({ mountFt:uTop0+100/304.8 }); const d=at-along(room, side, t); if(Math.abs(d)>0.5){ if(side==='T'||side==='B') t.x(t.x()+d); else t.y(t.y()+d); } };
      if(!isFinite(dist)){ seat(tv); return; }
      const fitsOn=id=>SKUS[id] && SKUS[id].w*F<=uw-100/304.8*F+1;
      const fit=TV_SIZES.find(([id, inch])=>fitsOn(id) && inch*1.2<=dist*12) || null;
      const now=tv.getAttr('skuId');
      // the unit too short for every TV the sofa's distance takes: the largest that stays over it, else the smallest
      const small=!fit && !fitsOn(now) ? (TV_SIZES.find(([id])=>fitsOn(id)) || TV_SIZES.slice().reverse().find(([id])=>SKUS[id]) || null) : null;
      const pick=fit || small;
      if(!pick || pick[0]===now){ seat(tv); return; }
      const fit_=pick; addSku(fit_[0], !!tv.getAttr('accepted')); const n=layer.find('.sku').slice(-1)[0]; if(!n) return;
      n.rotation(tv.rotation()); n.position(tv.position()); n.setAttrs({ mountFt:tv.getAttr('mountFt')||0 }); tv.destroy(); seat(n);
      did.push(`${label(room)}: a ${fit_[1]}-inch TV (${dist.toFixed(1)} ft from the sofa, on a ${Math.round(uw/F*304.8)} mm unit${fitsOn(fit_[0]) ? '' : ', wider than the unit: no smaller TV in the catalogue'})`);
      // the glass over the unit's end, if the TV now reaches under it, comes out (a TV is never behind a cabinet)
      if(lastOver && lastOver.getLayer()){ const g=lastOver, m0=(defOf(g)||{}).mountFt||0, w0=(g.getAttr('wft')||defOf(g).wFt)*F, c0=along(room, side, g), r=n.getClientRect({ relativeTo:layer }), w=Math.max(r.width, r.height), c=along(room, side, n);
        const top=Math.max(((defOf(u)||{}).mountFt||0)+(u.getAttr('hft')||(defOf(u)||{}).heightFt||0), n.getAttr('mountFt')||0)+((((window.SKU_META||{})[fit_[0]]||{}).hl||{}).h_mm ? (((window.SKU_META||{})[fit_[0]]||{}).hl||{}).h_mm/304.8 : ((SKUS[fit_[0]]||{}).h||3));
        if(!(top<m0-0.05) && c-w/2<c0+w0/2-1 && c+w/2>c0-w0/2+1){
          // lifted clear of the TV where the wall has the height (50 mm over its top, 300 mm under the ceiling), else left out
          const hgt=(defOf(g)||{}).heightFt||0, wallH=(typeof WALL_H==='number' ? WALL_H : 9), up=top+50/304.8, src=(defOf(g)||{}).src || g.getAttr('modType');
          const h=up+hgt<=wallH-0.3 && typeof HL_LINE_MADE==='function' ? placeModAt(HL_LINE_MADE(src, Math.round(up*304.8)), room, side, c0) : null;
          if(h){ h.setAttrs({ finish:g.getAttr('finish'), grade:g.getAttr('grade'), feature:g.getAttr('feature') }); redrawModule(h); repriceModule(h); g.destroy(); did.push(`${label(room)}: the glass over the unit's end lifted to ${Math.round(up*304.8)} mm, clear of the ${fit_[1]}-inch TV`); }
          else { g.destroy(); did.push(`${label(room)}: the glass over the unit's end left out, the ${fit_[1]}-inch TV reaches under it`); } } }
    });
    if(did.length) note(`TV wall: ${did.join('; ')}.`);
  }

  /* ---------------- panelling and cladding ---------------- */
  const PANEL_ROLE = { fluted:['flutedPanel','wallPanel'], grooved:['wallPanel','flutedPanel'], printed:['wallPanel'], mouldings:['wallTrim','wallPanel'], dado:['dado'], tvpanel:['tvWallPanel','tvPanel'] };
  function wallFor(room, wall){
    const tv=inRoom(room, h=>/^tv|^living(Base|Top)|tvWall|tvPanel|tvComposite|tvConsole|tvHanging|tvFloat/.test((h.hl||{}).role||''));
    // the TV's own wall: its unit's, else the TV's where it hangs on the wall with no unit (21 Oct 2026)
    const tvOn=tv[0] || layer.find('.sku').find(n=>roomOf(n)===room && !n.getAttr('prop') && isTvPiece(n));
    if(wall==='tv' && tvOn) return sideOf(tvOn);
    // the bed's wall: where the bed stands, its head's wall (a bed set again after it was planned, a king they said yes to,
    // stood on another wall than planned, and the brief's mouldings went on the study table's wall: 16 Nov 2026), else as planned
    if(wall==='bed' && rtype(room)==='bed'){ const b=layer.find('.sku').find(n=>roomOf(n)===room && !n.getAttr('prop') && typeof isBedSku==='function' && isBedSku(n.getAttr('skuId')));
      const hs=b && ({ 0:'T', 90:'R', 180:'B', 270:'L' })[(((Math.round((b.rotation()||0)/90)*90)%360)+360)%360]; if(hs) return hs;
      if(typeof planBedroom==='function'){ const p=planBedroom(room); if(p && p.bedSide) return p.bedSide; } }
    if(wall==='dining'){ const t=layer.find('.sku').find(n=>roomOf(n)===room && isDin(n));
      if(t){ const dx=[['T', t.y()-room.y()], ['B', room.y()+room.height()-t.y()], ['L', t.x()-room.x()], ['R', room.x()+room.width()-t.x()]].sort((a,b)=>a[1]-b[1]);
        const ok=dx.find(([sd])=>{ const [a,b]=longestClearOnSide(room, sd); return (b-a)/FTpx()>=4; }); if(ok) return ok[0]; } }
    const best=typeof bestClearWall==='function' ? bestClearWall(room, 3) : null; return best ? best.side : 'T';
  }
  function panelling(s){
    const list=(s.decor && s.decor.panelling) || []; if(!list.length) return;
    const done=[], F=FTpx();
    list.forEach(p=>{
      const rs=scopeRooms(Array.isArray(p.room) ? p.room : [p.room]);
      [...new Set(rs.map(room=>{
        // the TV wall is the TV unit's: in an open living space the TV can hang over one part (Living) and its unit stand
        // in the next (Dining), and the panelling went on the first part's 1125 mm of the wall, short of the 1500 mm unit
        // and off its middle (Eden Park B3, 15 Nov 2026)
        if(p.wall!=='tv') return room;
        const tvS=layer.find('.sku').find(n=>roomOf(n)===room && !n.getAttr('prop') && isTvPiece(n)); if(!tvS) return room;
        const u=layer.find('.modular').filter(g=>/^tv(Float|Hanging|Base|Console|Composite)|^tvUnit|^livingBase/.test(((defOf(g)||{}).hl||{}).role||'') && roomOf(g))
          .sort((x,y)=>Math.hypot(x.x()-tvS.x(), x.y()-tvS.y())-Math.hypot(y.x()-tvS.x(), y.y()-tvS.y()))[0];
        return u && roomOf(u)!==room && Math.hypot(u.x()-tvS.x(), u.y()-tvS.y())<3*FTpx() ? roomOf(u) : room; }))].forEach(room=>{
        // a wall named by what stands at it is only in a room that has it (a TV wall where there is a TV unit, a bed
        // wall in a bedroom, a dining wall where the dining table is)
        const has=re=>layer.find('.modular').concat(layer.find('.sku')).some(n=>roomOf(n)===room && re.test(String(n.getAttr('skuId')||'')+' '+String(((defOf(n)||{}).hl||{}).role||'')));
        if(p.wall==='tv' && !has(/(^|\s)(tv|hlf_tv)|tvBase|tvConsole|tvHanging|tvFloat|tvWall|tvComposite/)) return;
        if(p.wall==='bed' && rtype(room)!=='bed') return;
        if(p.wall==='dining' && !has(/dining|_din_|din_\d/)) return;
        const look=String(p.look||'grooved').toLowerCase(), side=wallFor(room, p.wall||'longest');
        // the whole wall, corner to corner, round the doors and windows on it (PD, 17 Oct 2026: the cladding only partly on
        // the wall); the stretch with what it is for in it (the bed, the TV), else the longest
        const segs=wallSegments(room, side), anchor=p.wall==='bed' ? layer.find('.sku').find(n=>roomOf(n)===room && isBedSku(n.getAttr('skuId')))
          : p.wall==='tv' ? (layer.find('.sku').find(n=>roomOf(n)===room && !n.getAttr('prop') && isTvPiece(n)) || inRoom(room, h=>/^tv(Float|Hanging|Base|Console|Composite)/.test((h.hl||{}).role||''))[0] || null) : null;
        const at=anchor ? along(room, side, anchor) : null;
        const seg=(at!=null && segs.find(([u,v])=>at>=u && at<=v)) || segs.slice().sort((x,y)=>(y[1]-y[0])-(x[1]-x[0]))[0];
        if(!seg) return;
        const [a,b]=seg; let span=(b-a)/F, mid=(a+b)/2;
        // the TV wall's feature is the panelling the brief asks for, not the plain board the sitting area put behind the TV:
        // that board made way for nothing, so every home's TV wall was a 900 mm plain panel (PD, 15 Nov 2026: "why are our TV
        // units so basic? There is no wall panelling or cladding"). It goes, and the panelling runs across the TV's stretch
        // of wall, one feature on it; a TV wall preset they said yes to stays
        if(p.wall==='tv' && look!=='tvpanel' && (PANEL_ROLE[look]||[]).some(r=>((window.HL_ROLE||{})[r]||[]).length)){
          const plain=layer.find('.modular').filter(g=>roomOf(g)===room && sideOf(g)===side && /^tv(Back|Wall)?Panel$/.test(((defOf(g)||{}).hl||{}).role||'') && !/^PRE-/.test(((defOf(g)||{}).hl||{}).code||'') && !g.getAttr('liked'));
          plain.forEach(g=>g.destroy()); }
        // a wall already panelled over most of that stretch (a plan's learned layout, a TV wall they said yes to) keeps it;
        // else the panelling takes what of it no panel covers yet, never laid over one (HomeLane's design check, wall panel
        // overlap; 5 Nov 2026: a brief's TV-wall cladding was laid over the TV panel, and a second TV panel over the first)
        const FLAT=/^(wallPanel|flutedPanel|wallTrim|dado|tvBackPanel|tvWallPanel|tvPanel)$/, taken=layer.find('.modular').filter(g=>roomOf(g)===room && sideOf(g)===side && FLAT.test(((defOf(g)||{}).hl||{}).role||''))
          .map(g=>{ const c0=along(room, side, g), w=(g.getAttr('wft')||defOf(g).wFt)*F/2; return [c0-w, c0+w]; });
        // on the TV wall, clear of the tall units standing at it (the theme's glass cabinets): cladding hidden behind them is
        // cut and priced for nothing
        if(p.wall==='tv') layer.find('.modular').filter(g=>roomOf(g)===room && sideOf(g)===side && !((defOf(g).mountFt||0)>0.5) && (defOf(g).heightFt||0)>5 && !FLAT.test(((defOf(g)||{}).hl||{}).role||''))
          .forEach(g=>{ const c0=along(room, side, g), w=(g.getAttr('wft')||defOf(g).wFt)*F/2; taken.push([c0-w, c0+w]); });
        let free=[[a,b]]; taken.forEach(([u,v])=>{ free=free.flatMap(([x,y])=>v<=x || u>=y ? [[x,y]] : [[x, Math.min(y, u)], [Math.max(x, v), y]].filter(([p,q])=>q-p>1)); });
        const cover=(b-a)-free.reduce((t, [u,v])=>t+v-u, 0);
        if(cover>=0.5*(b-a)) return;
        // a wall with its TV panel takes no other panelling: one feature on a wall, never a piece either side of the TV's
        // panel (PD, 8 Nov 2026, on journey 02's living room: "There are some side wall panels on both ends")
        if(layer.find('.modular').some(g=>roomOf(g)===room && sideOf(g)===side && /^tv(Back|Wall)?Panel$/.test(((defOf(g)||{}).hl||{}).role||''))){
          note(`${label(room)}: wall ${side} has its TV panel, so the ${look} panelling the brief asks for is not laid beside it (one feature on a wall).`); return; }
        if(look==='glass'){
          // a lacquered-glass backsplash in a kitchen (its counter runs x 600 mm), else a panel up to 2.4 m by 2.1 m
          const runs=inRoom(room, h=>false).length, counters=layer.find('.modular').filter(g=>roomOf(g)===room && g.getAttr('modType')==='hlCounter');
          const sqft=rtype(room)==='kitchen' && counters.length ? counters.reduce((t, g)=>t+(g.getAttr('wft')||0), 0)*(600/304.8) : Math.min(span, 7.9)*(2100/304.8);
          room.setAttr('glassPanel', { sqft:Math.round(sqft*10)/10, side }); done.push(`${label(room)}: lacquered glass, ${Math.round(sqft)} sq ft`); return;
        }
        const roles=PANEL_ROLE[look] || ['wallPanel'], H=window.HL_ROLE||{};
        const role=roles.find(r=>(H[r]||[]).length); if(!role || (cover>0 && /^tv/.test(role))) return;   // a TV panel there already
        const pieces=free.filter(([u,v])=>(v-u)/F>=2); if(!pieces.length) return;
        span=Math.max(...pieces.map(([u,v])=>(v-u)/F));
        const pickW=id=>{ const sz=(MODULES[id].sizes||{}).w; return sz ? Math.min(span*304.8, sz.max) : MODULES[id].wFt*304.8; };
        const id=(look==='printed' ? H[role].find(x=>/FLORET|OVALIS/.test(MODULES[x].hl.code)) : look==='grooved' ? H[role].find(x=>/LINEA|OBLIQUE/.test(MODULES[x].hl.code)) : null)
          || H[role].slice().sort((x, y)=>pickW(y)-pickW(x))[0];
        const toW=!!(MODULES[id].sizes && MODULES[id].sizes.w);
        const laid=pieces.filter(([u,v])=>toW || MODULES[id].wFt*F<=v-u+1).map(([u,v])=>{ const g=keepIn(placeModAt(id, room, side, (u+v)/2), room); if(g && toW) makeWidth(g, (v-u)/F); return g; }).filter(Boolean);
        if(!laid.length) return;
        const ac=room.getAttr('accent'); if(ac && ac.side===side){ room.setAttr('accent', null); const sv=Object.assign({}, room.getAttr('services')||{}); delete sv.wallpaper; room.setAttr('services', sv);
          note(`${label(room)}: the panelling takes wall ${side}, so the wallpaper planned there is left out.`); }
        done.push(`${label(room)}: ${MODULES[id].n.replace(/,.*$/, '')} on wall ${side}`);
      });
    });
    if(done.length) note(`Wall panelling as the brief asks: ${done.join('; ')}.`);
  }
  // a bedroom's cladding behind its bed, wherever the bed stands now (PD, 17 Oct 2026: the master bed turned to another
  // wall, its cladding goes there): the whole stretch of that wall round its openings, as the brief's panelling makes it.
  // A panel on another wall of the room moves there (else id is placed), a wallpaper on that wall gives way, and the
  // framed art goes over the bed with it. Returns the wall, or null.
  window.HL_PANEL_BEHIND_BED = function(room, id){
    const F=FTpx(), bed=layer.find('.sku').find(n=>roomOf(n)===room && isBedSku(n.getAttr('skuId'))); if(!bed) return null;
    const side=sideOf(bed), segs=wallSegments(room, side), at=along(room, side, bed);
    const seg=segs.find(([u,v])=>at>=u && at<=v) || segs.slice().sort((x,y)=>(y[1]-y[0])-(x[1]-x[0]))[0]; if(!seg) return null;
    const old=inRoom(room, h=>/^(wallPanel|flutedPanel|wallTrim)$/.test((h.hl||{}).role||'')), H=window.HL_ROLE||{};
    const pid=id || (old[0] && old[0].getAttr('modType')) || (H.wallTrim||H.wallPanel||[])[0]; if(!pid || !MODULES[pid]) return null;
    old.forEach(g=>g.destroy());
    const g=keepIn(placeModAt(pid, room, side, (seg[0]+seg[1])/2), room); if(!g) return null;
    if(MODULES[pid].sizes && MODULES[pid].sizes.w) makeWidth(g, (seg[1]-seg[0])/F);
    const ac=room.getAttr('accent'); if(ac && ac.side===side){ room.setAttr('accent', null); const sv=Object.assign({}, room.getAttr('services')||{}); delete sv.wallpaper; room.setAttr('services', sv); }
    const r=bed.rotation()*Math.PI/180, fx=-Math.sin(r), fy=Math.cos(r), half=(bed.getAttr('dft')||6.5)/2;
    layer.find('.sku').filter(n=>roomOf(n)===room && /wall_art/.test(n.getAttr('skuId')||'')).forEach(p=>{
      p.rotation(bed.rotation()); p.position({ x:bed.x()-fx*(half-0.1)*F, y:bed.y()-fy*(half-0.1)*F }); });
    note(`${label(room)}: the cladding behind the bed, on wall ${side}, ${Math.round(g.getAttr('wft')*304.8)} mm wide.`);
    return side;
  };

  /* ---------------- partitions ---------------- */
  const PART_ROLE = { glass:['glassPartition','roomDivider','partition'], jaali:['jaaliScreen','partition'], storage:['partition','roomDivider'], carved:['roomDivider','partition'] };
  function partitions(s){
    const list=(s.decor && s.decor.partition) || []; if(!list.length) return;
    const parts=rooms().filter(r=>rtype(r)==='living'), living=parts.slice().sort((a,b)=>b.width()*b.height()-a.width()*a.height())[0]; if(!living) return;
    const F=FTpx(), done=[], H=window.HL_ROLE||{}, PASS=3*F;
    // where an opening on a room's side leads: the room just beyond it
    const beyond=(room, o)=>{ const sd=o.getAttr('side'), off=o.getAttr('off'), x=sd==='T'||sd==='B' ? room.x()+off : sd==='L' ? room.x()-6 : room.x()+room.width()+6,
      y=sd==='L'||sd==='R' ? room.y()+off : sd==='T' ? room.y()-6 : room.y()+room.height()+6; return rooms().find(r=>r!==room && x>=r.x() && x<=r.x()+r.width() && y>=r.y() && y<=r.y()+r.height()) || null; };
    const others=()=>layer.find('.modular').concat(layer.find('.sku')).filter(standing);
    list.forEach(p=>{
      const roles=PART_ROLE[String(p.look||'storage').toLowerCase()] || PART_ROLE.storage, ids=[...new Set(roles.flatMap(r=>H[r]||[]))].sort((x,y)=>MODULES[y].wFt-MODULES[x].wFt);
      if(!ids.length) return;
      let g=null;
      if(p.between==='foyer-living'){
        // on the line between the foyer and the living, at the end of the opening away from the room's corner, leaving
        // 900 mm or more to walk through; none placed where the opening is too narrow for both
        let o=null, room=null; parts.forEach(r=>(r.openings||[]).forEach(x=>{ const b=beyond(r, x); if(!o && b && rtype(b)==='vestibule') { o=x; room=r; } }));
        if(!o){ note('Partition: no opening between the foyer and the living to screen.'); return; }
        const side=o.getAttr('side'), off=o.getAttr('off'), w=o.getAttr('wpx')||0, lo=off-w/2, hi=off+w/2;
        const id=ids.find(x=>MODULES[x].wFt*F<=w-PASS); if(!id){ note(`Partition: the opening to the foyer is ${Math.round(w/F*304.8)} mm wide, too narrow for a screen and a way through.`); return; }
        const wpx=MODULES[id].wFt*F, nearLo=lo<sideLen(room, side)-hi, c=nearLo ? lo+wpx/2 : hi-wpx/2;
        // never in the way in (PD, 22 Oct 2026: "the main door is fully left open"): on the line between the foyer and the
        // living only where that keeps the main door's floor and every walkway clear, else a step into the living, past the
        // floor in front of the opening; else none
        const before=SR('levels'), why=n=>SR('inTheWay', n, before) || (hits(n, others()) ? 'it stands in another piece' : '');
        g=placeModAt(id, room, side, c); if(!g) return;
        let where='on the line between the foyer and the living, the way through left open';
        if(why(g)){ const [nX,nY]={ T:[0,1], B:[0,-1], L:[1,0], R:[-1,0] }[side], step=(1200/304.8+0.4)*F;
          g.position({ x:g.x()+nX*step, y:g.y()+nY*step }); where='a step into the living from the foyer, clear of the way in';
          if(why(g)){ const r=why(g); g.destroy(); note(`Partition: left out: by the foyer ${r}.`); return; } }
        done.push(`${MODULES[id].n.replace(/,.*$/, '')} ${where}`);
      } else {
        // between the sitting and dining zones: midway between the sofa and the dining table, standing out from a wall
        // with no door there; only where it stands clear of the furniture and units, else narrower, else none
        const piece=re=>layer.find('.sku').find(n=>parts.includes(roomOf(n)) && (re.test(n.getAttr('skuId')||'') || (/dining/.test(re.source) && isDin(n))));
        const sofa=piece(/sofa|sectional/), dine=piece(/dining|_din_|din_\d/); if(!sofa || !dine){ note('Partition: no sitting and dining zones to divide.'); return; }
        const xAxis=Math.abs(sofa.x()-dine.x())>=Math.abs(sofa.y()-dine.y()), at=xAxis ? (sofa.x()+dine.x())/2-living.x() : (sofa.y()+dine.y())/2-living.y();
        const walls=(xAxis ? ['T','B'] : ['L','R']).filter(w=>!(living.openings||[]).some(o=>o.getAttr('side')===w && Math.abs(o.getAttr('off')-at)<(o.getAttr('wpx')||0)/2+1.5*F));
        const depthPx=xAxis ? living.height() : living.width(), wh=(typeof WALL_HALF!=='undefined' ? WALL_HALF : 3), before0=SR('levels');
        outer: for(const wall of walls) for(const id of ids.filter(x=>MODULES[x].wFt*F<=depthPx*0.45)){
          addModule(id); const n=lastModule(); const wpx=MODULES[id].wFt*F;
          if(xAxis){ n.position({ x:living.x()+at, y:wall==='T' ? living.y()+wh+wpx/2 : living.y()+living.height()-wh-wpx/2 }); n.rotation(90); }
          else { n.position({ x:wall==='L' ? living.x()+wh+wpx/2 : living.x()+living.width()-wh-wpx/2, y:living.y()+at }); n.rotation(0); }
          redrawModule(n); repriceModule(n);
          if(!hits(n, others()) && !SR('inTheWay', n, before0)){ g=n; break outer; } n.destroy();
        }
        if(!g){ note('Partition: no place between the sitting and dining zones that stays clear of the furniture.'); return; }
        done.push(`${defOf(g).n.replace(/,.*$/, '')} between the sitting and dining`);
      }
    });
    if(done.length) note(`Partition: ${done.join('; ')}.`);
  }

  /* ---------------- finishing: what a walk through the home shows up (PD, 17 Oct 2026) ---------------- */
  function finish(s){
    const F=FTpx(), wh=(typeof WALL_HALF!=='undefined' ? WALL_HALF : 3), H=window.HL_ROLE||{};
    const others=()=>layer.find('.modular').concat(layer.find('.sku')).filter(standing);
    // 1. a nook in a living or foyer wall (a small part of the room, open to the rest) takes a storage unit made to it,
    //    against its back wall: a crockery or sideboard unit as deep as the nook allows
    rooms().filter(r=>/^(living|vestibule)$/.test(rtype(r))).forEach(nook=>{
      const big=rooms().find(r=>r!==nook && label(r)===label(nook) && r.width()*r.height()>nook.width()*nook.height()); if(!big) return;
      const wFt=nook.width()/F, dFt=nook.height()/F, sideways=dFt>wFt, along=Math.max(wFt, dFt), deep=Math.min(wFt, dFt);
      if(deep>3.5 || along<2.5 || along>9) return;
      const open=(nook.openings||[]).find(o=>o.getAttr('open') || o.getAttr('passage')); if(!open) return;
      const back={ T:'B', B:'T', L:'R', R:'L' }[open.getAttr('side')], [a,b]=longestClearOnSide(nook, back); if(b-a<2*F) return;
      if(layer.find('.modular').some(g=>roomOf(g)===nook)) return;
      const fits=id=>{ const d=MODULES[id], sz=(d.sizes||{}).w, w=(b-a)/F; return d.depthFt<=deep-0.15 && (sz ? sz.min<=w*304.8 : d.wFt<=w); };
      // a home that keeps a puja takes it into the nook (the usual place for one), out of the room
      // (and one the home has no puja for yet: a learned living room may have none)
      const anyPuja=layer.find('.modular').filter(g=>/^puja/.test(((defOf(g)||{}).hl||{}).role||''));
      const pujas=plan().puja ? anyPuja.filter(g=>rtype(roomOf(g)||nook)==='living') : [];
      const prefer=plan().puja ? (pujas.length ? [pujas[0].getAttr('modType')] : !anyPuja.length ? (H.puja||[]).concat(H.pujaBase||[]) : []).filter(fits) : [];
      // a crockery or display unit only where the space has no tall glass unit yet: one is enough (PD, 8 Nov 2026: "two of
      // these glass wardrobes unnecessarily kept, which just block space"); else a closed sideboard or drawers
      const GT=window.HL_GLASS_TALL || /^(crockery|crockeryTall1|display)$/, space=window.SCSpace ? SCSpace.of(nook) : [nook];
      const hasGlass=layer.find('.modular').some(g=>space.includes(roomOf(g)) && GT.test(((defOf(g)||{}).hl||{}).role||''));
      const id=prefer[0] || ['crockery','sideboard3DR','sideboard2S','livingDrawers2','livingSide1S1DR','livingTall1S','display','shoeRack'].filter(r=>!(hasGlass && GT.test(r))).flatMap(r=>H[r]||[]).find(fits); if(!id) return;
      if(prefer[0]) pujas.forEach(g=>g.destroy());
      const g=keepIn(placeModAt(id, nook, back, (a+b)/2), nook); if(!g) return;
      if(MODULES[id].sizes && MODULES[id].sizes.w) makeWidth(g, (b-a)/F); else { // fixed widths: as many as fill the nook
        const n=Math.floor(((b-a)/F)/MODULES[id].wFt); for(let i=1;i<n;i++){ const c=placeModAt(id, nook, back, a+MODULES[id].wFt*F*(i+0.5)); if(c) keepIn(c, nook); } if(n>1) g.position(placeAlong(g, nook, back, a+MODULES[id].wFt*F*0.5)); }
      note(`${label(nook)}: the nook in its wall takes a ${MODULES[id].n.replace(/,.*$/, '').toLowerCase()} made to it.`);
    });
    // 2. a chair at every desk: the study tables (a work chair, a suggestion as other loose pieces)
    const chairs=(cat.furniture||[]).filter(f=>/OFFICE/.test(f.code) && !f.closed).sort((x,y)=>(x.price||0)-(y.price||0)), budget=s.budgetPeak||0;
    const chairOf=()=>{ const f=chairs[budget>=2500000 ? chairs.length-1 : budget>=1200000 ? Math.floor(chairs.length/2) : 0]; return f ? ((window.HL_FURNITURE_IDS||{})[f.role] || f.id) : null; };
    layer.find('.modular').filter(g=>((defOf(g)||{}).hl||{}).role==='study').forEach(desk=>{
      const r=desk.rotation()*Math.PI/180, fx=-Math.sin(r), fy=Math.cos(r), off=(defOf(desk).depthFt/2+1.0)*F, x=desk.x()+fx*off, y=desk.y()+fy*off;
      // a work chair at it already, else an easy chair standing where the work chair goes comes out (PD, 16 Nov 2026: "instead
      // of a study chair, there's a sofa placed in front of it, which also doesn't make any sense"; any chair there counted)
      const near=layer.find('.sku').filter(n=>/chair|office/i.test(String(n.getAttr('skuId')||'')+' '+String((SKUS[n.getAttr('skuId')]||{}).name||'')) && Math.hypot(n.x()-x, n.y()-y)<2*F);
      const isWork=n=>/office|work|study|desk|ergonomic|mesh/i.test(String(n.getAttr('skuId')||'')+' '+String(((((typeof SKU_META!=='undefined' && SKU_META[n.getAttr('skuId')])||{}).hl)||{}).code||'')+' '+String((SKUS[n.getAttr('skuId')]||{}).name||''));
      if(near.some(isWork)) return;
      near.forEach(n=>{ note(`${label(roomOf(desk))}: the ${String((SKUS[n.getAttr('skuId')]||{}).name||'easy chair').replace(/,.*$/, '').toLowerCase()} stood where the study table's chair goes: taken out for a work chair.`); n.destroy(); });
      const id=chairOf(); if(!id || typeof SKUS==='undefined' || !SKUS[id]) return;
      addSku(id, false); const n=layer.find('.sku').slice(-1)[0]; if(!n) return; n.position({ x, y }); n.rotation(desk.rotation()+180);
      if(!clearChair(n, desk)) note(`${label(roomOf(desk))}: the chair at the study table stands in a unit beside it: move it by hand.`);
    });
    // 3. the way in: nothing stands in front of the opening from the foyer, nor beside it on that wall within 1 m; a unit
    //    there moves to a free wall of the room, else it is left out
    rooms().filter(r=>rtype(r)==='living').forEach(room=>(room.openings||[]).forEach(o=>{
      const sd=o.getAttr('side'), off=o.getAttr('off'), w=o.getAttr('wpx')||0;
      const bx=sd==='T'||sd==='B' ? room.x()+off : sd==='L' ? room.x()-6 : room.x()+room.width()+6, by=sd==='L'||sd==='R' ? room.y()+off : sd==='T' ? room.y()-6 : room.y()+room.height()+6;
      const to=rooms().find(r=>r!==room && bx>=r.x() && bx<=r.x()+r.width() && by>=r.y() && by<=r.y()+r.height());
      if(!to || rtype(to)!=='vestibule') return;
      const reach=1.0*(1000/304.8)*F, depth=1.2*(1000/304.8)*F, horiz=sd==='T'||sd==='B';
      const zone=horiz ? { x:room.x()+off-w/2-reach, y:sd==='T' ? room.y() : room.y()+room.height()-depth, w:w+2*reach, h:depth }
        : { x:sd==='L' ? room.x() : room.x()+room.width()-depth, y:room.y()+off-w/2-reach, w:depth, h:w+2*reach };
      const inZone=n=>{ const b=boxOfN(n); return b.x<zone.x+zone.w && b.x+b.w>zone.x && b.y<zone.y+zone.h && b.y+b.h>zone.y; };
      // under the living standard practice the sofa and the dining set keep the walkway's aim clear of the opening (3 ft), not
      // the 1.2 m a unit keeps: the 1 BHK's 4-seater, centred behind its sofa, was slid back against it (PD, 11 Nov 2026)
      const d2=window.SC_LIVING_STANDARD ? 3*F : depth, zone2=horiz ? Object.assign({}, zone, { y:sd==='T' ? room.y() : room.y()+room.height()-d2, h:d2 }) : Object.assign({}, zone, { x:sd==='L' ? room.x() : room.x()+room.width()-d2, w:d2 });
      const inZoneKey=n=>{ const b=boxOfN(n); return b.x<zone2.x+zone2.w && b.x+b.w>zone2.x && b.y<zone2.y+zone2.h && b.y+b.h>zone2.y; };
      // (a wall-hung TV unit keeps the floor clear: it stays, with its TV: 21 Oct 2026)
      layer.find('.modular').filter(g=>roomOf(g)===room && standing(g) && inZone(g) && !/Partition|Wall panelling|Curtains/.test(((defOf(g)||{}).hl||{}).group||'') && !(((defOf(g)||{}).mountFt||0)>0 && /^tv/.test(((defOf(g)||{}).hl||{}).role||''))).forEach(g=>{
        const id=g.getAttr('modType'), def=defOf(g); g.destroy();
        // the first free place along any wall, this one too where it is clear of the way in
        let moved=null;
        for(const x of [sd, ...['T','B','L','R'].filter(y=>y!==sd)]){ const [a, b]=longestClearOnSide(room, x); if(b-a<def.wFt*F) continue;
          for(const t of [0.5, 0.25, 0.75, 0.1, 0.9]){ const c=a+def.wFt*F/2+(b-a-def.wFt*F)*t, n=placeModAt(id, room, x, c);
            if(n && !inZone(n) && !hits(n, others())){ moved=x; break; } if(n) n.destroy(); }
          if(moved) break; }
        note(`${label(room)}: ${def.n.replace(/,.*$/, '')} ${moved ? `moved ${moved===sd ? 'along its wall' : `to wall ${moved}`}, clear of the way in from the foyer` : 'left out: it stood in the way in from the foyer, and no wall had room for it'}.`);
      });
      // (by its name and catalogue category too: the theme's sofa and the dining sets are coded HLS-FUR-..., 22 Nov 2026,
      // Evergreen B2a's sofa was left out as a loose piece)
      const isKey=n=>{ const id=n.getAttr('skuId')||'', m=((typeof SKU_META!=='undefined' && SKU_META[id])||{}).hl||{}; return /sofa|sectional|dining/i.test(id+' '+((SKUS[id]||{}).name||'')+' '+(m.category||'')) || isDin(n) || (typeof isBedSku==='function' && isBedSku(id)); };
      layer.find('.sku').filter(n=>roomOf(n)===room && standing(n) && (isKey(n) ? inZoneKey(n) : inZone(n))).forEach(n=>{ const id=n.getAttr('skuId')||'', name=(SKUS[id]||{}).name||'a piece';
        // the sofa, the dining set and a bed are never left out (21 Oct 2026: a premium living's sofa was, and the room had
        // none): slid clear along the floor where that keeps off everything else, else kept where it is, with a note
        const key=isKey(n);
        // (a tenth of a foot at a time under the standard, so the set stops right at the line: PD, 11 Nov 2026, "move the
        // dining table a little bit downwards")
        if(key){ const at={ x:n.x(), y:n.y() }, step=(window.SC_LIVING_STANDARD ? 0.1 : 0.5)*F;
          for(let k=1; k<=(window.SC_LIVING_STANDARD ? 40 : 8) && inZoneKey(n); k++) for(const [dx,dy] of [[0,1],[0,-1],[1,0],[-1,0]]){ n.position({ x:at.x+dx*k*step, y:at.y+dy*k*step });
            if(!inZoneKey(n) && roomOf(n)===room && !hits(n, layer.find('.modular').concat(layer.find('.sku')).filter(x=>x!==n && standing(x)))) break; n.position(at); }
          note(`${label(room)}: ${name} ${inZoneKey(n) ? 'stands in the way in from the foyer: move it by hand' : 'moved clear of the way in from the foyer'}.`); return; }
        // a centre table stays in front of its sofa where the floor allows (PD, 15 Nov 2026: "see if there's space. That's
        // what should determine the rule"): slid along the sofa's front, else a smaller one in its place, clear of the way in
        // (Southern Star C1: a liked centre table took ours and was then left out, and the sofa had none with 8 ft in front)
        if(/coffee|centre table|center table/i.test(id+' '+name) && !/side[- _]?table|LF-ST-/i.test(id+' '+name)){
          const sofa=layer.find('.sku').filter(x=>roomOf(x)===room && /sofa|sectional/i.test((x.getAttr('skuId')||'')+' '+((SKUS[x.getAttr('skuId')]||{}).name||'')) && !/bed/i.test(x.getAttr('skuId')||'')).sort((a,b)=>Math.hypot(a.x()-n.x(), a.y()-n.y())-Math.hypot(b.x()-n.x(), b.y()-n.y()))[0];
          if(sofa){ const area=k=>((SKUS[k]||{}).w||0)*((SKUS[k]||{}).d||0), ids=[id, 'coffeeRound', 'hlf_coffee_small'].filter((k, i, a)=>SKUS[k] && !SKUS[k].closed && a.indexOf(k)===i && area(k)<=area(id)+1e-6).sort((p, q)=>area(q)-area(p));
            const q=sofa.rotation()*Math.PI/180, ax=Math.cos(q), ay=Math.sin(q), half=((sofa.getAttr('wft')||(SKUS[sofa.getAttr('skuId')]||{}).w||6)*F)/2, at={ x:n.x(), y:n.y() };
            const rest=m=>layer.find('.modular').concat(layer.find('.sku')).filter(x=>x!==n && x!==m && standing(x));
            for(const k of ids){ const m=k===id ? n : placeSkuAt(k, at.x, at.y, n.rotation()); if(!m) continue;
              for(const s of [0, 0.5, -0.5, 1, -1, 1.5, -1.5, 2, -2, 2.5, -2.5, 3, -3]){ if(Math.abs(s)*F>half) continue; m.position({ x:at.x+ax*s*F, y:at.y+ay*s*F });
                if(roomOf(m)===room && !inZone(m) && !hits(m, rest(m))){ if(m!==n) n.destroy(); note(`${label(room)}: ${m===n ? name+' moved along the sofa' : 'a smaller centre table in front of the sofa'}, clear of the way in from the foyer.`); return; } }
              if(m!==n) m.destroy(); else n.position(at); } } }
        if(placeFree(n, /chair|ott|pouf|bench|settee|diwan/i.test(id) ? 'ottoman' : 'other') && !inZone(n)) { note(`${label(room)}: ${name} moved clear of the way in from the foyer.`); return; }
        note(`${label(room)}: ${name} left out of the way in from the foyer.`); n.destroy(); });
    }));
    // 4. wallpaper: none in a room too small to show it (a lobby or strip under 45 sq ft or 6 ft wide), so two papers
    //    never meet across a doorway
    rooms().forEach(r=>{ const a=r.getAttr('accent'); if(!a || !a.wallpaper || a.along) return; const wf=r.width()/F, hf=r.height()/F;   // (a part's paper carried along the room's wall stays: wholeWall)
      if(wf*hf<45 || Math.min(wf, hf)<6){ r.setAttr('accent', a.paintCol ? { side:a.side, col:a.paintCol, paint:a.paint, wallpaper:false } : null);   // (the colour it was matched to stays)
        const sv=Object.assign({}, r.getAttr('services')||{}); delete sv.wallpaper; r.setAttr('services', sv); note(`${label(r)}: too small for a wallpaper of its own, left painted.`); } });
    // 5. framed art: over a bed or a sofa, on a wall clear of doors and windows; none in a room with neither
    layer.find('.sku').filter(n=>/wall_art/.test(n.getAttr('skuId')||'')).forEach(n=>{
      const room=roomOf(n); const host=room && layer.find('.sku').some(x=>roomOf(x)===room && (isBedSku(x.getAttr('skuId')) || isSofaN(x)));
      if(!host){ n.destroy(); return; }
      // clear of the doors and windows on its wall: slid along it up to 1.5 ft to clear them, else left out
      const sd=sideOf(n), half=(n.getAttr('wft')||3)*F/2, gap=0.5*F, at0=along(room, sd, n);
      const clearAt=c=>!(room.openings||[]).some(o=>o.getAttr('side')===sd && Math.abs(o.getAttr('off')-c)<(o.getAttr('wpx')||0)/2+half+gap) && c-half>wh && c+half<sideLen(room, sd)-wh;
      if(clearAt(at0)) return;
      const shift=[...Array(7).keys()].slice(1).flatMap(k=>[k*0.25*F, -k*0.25*F]).find(dv=>clearAt(at0+dv));
      if(shift==null){ n.destroy(); return; }
      if(sd==='T'||sd==='B') n.x(n.x()+shift); else n.y(n.y()+shift); });
    // 6. a kitchen's cabinets stand only in a kitchen or utility (a learned layout once left a kitchen drawer unit in a bedroom)
    layer.find('.modular').filter(g=>{ const h=(defOf(g)||{}).hl; if(!h || h.room!=='Kitchen' || !/^(Base|Wall|Tall|Filler)$/.test(h.group||'')) return false; const r=roomOf(g); return r && !/^(kitchen|utility)$/.test(rtype(r)); })
      .forEach(g=>{ note(`${label(roomOf(g))}: a kitchen unit (${defOf(g).hl.code}) taken out: kitchen units stand in a kitchen.`); g.destroy(); });
    // 7. the floor in front of the TV (design case 16): the sitting area keeps 2.5 ft clear of the TV unit's front, but a
    //    console made to the wall afterwards can be deeper than the one it was planned with (Lakeside: its coffee table
    //    2.07 ft from the console). A coffee table there moves toward its sofa (offTvFloor), else a smaller one takes its
    //    place there, else it is noted
    layer.find('.sku').filter(n=>/coffee/.test(n.getAttr('skuId')||'') && standing(n) && tvFloorInto(n)>1).forEach(n=>{
      const room=roomOf(n), d=tvFloorInto(n), at={ x:n.x(), y:n.y() }; if(offTvFloor(n) || offTvFloor(n, true)) return;
      const small=['hlf_coffee_small','coffeeRound'].find(id=>id!==n.getAttr('skuId') && typeof SKUS!=='undefined' && SKUS[id] && SKUS[n.getAttr('skuId')] && SKUS[id].w*SKUS[id].d<SKUS[n.getAttr('skuId')].w*SKUS[n.getAttr('skuId')].d);
      if(small){ addSku(small, n.getAttr('accepted')); const m=layer.find('.sku').slice(-1)[0];
        if(m && m.getAttr('skuId')===small){ m.rotation(n.rotation()); m.position(at); n.remove();
          if(offTvFloor(m)){ note(`${label(room)}: a smaller coffee table, so the floor in front of the TV unit keeps its ${TV_FLOOR_FT()} ft.`); n.destroy(); return; } m.destroy(); layer.add(n); } }
      note(`${label(room)}: the coffee table stands ${(TV_FLOOR_FT()-d/F).toFixed(1)} ft from the TV unit, under the ${TV_FLOOR_FT()} ft kept in front of it; move the sofa back by hand.`); });
  }
  // the floor kept in front of a TV (design case 16; js/rules.js living.tv-front): from its unit's front (the TV's, with
  // none) 2.5 ft out into the room, across the TV's width. tvFloorInto(n): how far n stands inside it (px; 0 or less:
  // clear); offTvFloor(n): n moved straight out of it, toward the sofa, 1 ft clear of the sofa and of everything standing,
  // inside its room, else put back (returns whether it moved clear)
  const TV_FLOOR_FT = () => (((window.SPACE_RULES||{}).clear||{}).inFrontOfTv||2.5);
  const TV_UNIT_ROLE = /^tv|livingBase|tvBase|tvConsole|tvHanging|tvFloat|tvComposite/, INTO = { T:[0,1], B:[0,-1], L:[1,0], R:[-1,0] };
  function tvFloors(room){
    const F=FTpx(), keep=TV_FLOOR_FT()*F;
    return layer.find('.sku').filter(t=>roomOf(t)===room && !t.getAttr('prop') && /^(tv|hlf_tv)/.test(t.getAttr('skuId')||'') && INTO[sideOf(t)]).map(tv=>{
      const s=sideOf(tv), t=boxOfN(tv), role=g=>((defOf(g)||{}).hl||{}).role||'';
      const unit=layer.find('.modular').find(g=>roomOf(g)===room && sideOf(g)===s && TV_UNIT_ROLE.test(role(g)) && !/Panel$/.test(role(g)) && (b=>(s==='T'||s==='B') ? b.x<t.x+t.w && b.x+b.w>t.x : b.y<t.y+t.h && b.y+b.h>t.y)(boxOfN(g)));
      const c=boxOfN(unit||tv), face=s==='T' ? c.y+c.h : s==='B' ? c.y : s==='L' ? c.x+c.w : c.x;
      return { tv, s, dir:INTO[s], across:b=>(s==='T'||s==='B') ? b.x<t.x+t.w && b.x+b.w>t.x : b.y<t.y+t.h && b.y+b.h>t.y,
        into:b=>s==='T' ? face+keep-b.y : s==='B' ? b.y+b.h-(face-keep) : s==='L' ? face+keep-b.x : b.x+b.w-(face-keep) }; });
  }
  function tvFloorInto(n){ const room=roomOf(n); if(!room) return 0; const b=boxOfN(n);
    return Math.max(0, ...tvFloors(room).filter(z=>z.tv!==n && z.across(b)).map(z=>z.into(b))); }
  // withSofa: the sofa set back too, as far as keeps 1 ft between them, where the floor behind it is free, inside the room's
  // space, and the ways through the home keep their width (Lakeside: a 3-seater 5.4 ft from a console made deeper after
  // its sitting area was planned)
  function offTvFloor(n, withSofa){
    const room=roomOf(n), F=FTpx(), b0=boxOfN(n), z=room && tvFloors(room).filter(z=>z.tv!==n && z.across(b0)).sort((p,q)=>q.into(b0)-p.into(b0))[0]; if(!z) return true;
    const d=z.into(b0); if(d<=1) return true;
    const at={ x:n.x(), y:n.y() }, sofa=layer.find('.sku').find(x=>x!==n && roomOf(x)===room && isSofaN(x)), g=1.0*F, [dx, dy]=z.dir;
    if(withSofa && !sofa) return false;
    const sAt=sofa && { x:sofa.x(), y:sofa.y() }, s0=sofa && boxOfN(sofa);
    const gapNow=!s0 ? Infinity : dx>0 ? s0.x-(b0.x+b0.w) : dx<0 ? b0.x-(s0.x+s0.w) : dy>0 ? s0.y-(b0.y+b0.h) : b0.y-(s0.y+s0.h), back=withSofa ? Math.max(0, g-(gapNow-d)) : 0;
    if(withSofa && back<=0) return false;
    const before=withSofa ? SR('levels') : null, space=window.SCSpace ? SCSpace.of(room) : [room];
    if(back) sofa.position({ x:sAt.x+dx*back, y:sAt.y+dy*back });
    n.position({ x:at.x+dx*d, y:at.y+dy*d });
    const b=boxOfN(n), sb=sofa && boxOfN(sofa), others=layer.find('.modular').concat(layer.find('.sku')).filter(o=>o!==n && o!==sofa && standing(o));
    const ok=insideRoom(n, room) && !hits(n, others) && !(sb && b.x<sb.x+sb.w+g-1 && b.x+b.w>sb.x-g+1 && b.y<sb.y+sb.h+g-1 && b.y+b.h>sb.y-g+1)
      && (!back || (space.some(r=>insideRoom(sofa, r)) && !hits(sofa, others) && !SR('inTheWay', sofa, before)));
    if(ok){ if(back) note(`${label(room)}: the sofa set back ${(back/F).toFixed(1)} ft with its coffee table, so the floor in front of the TV unit keeps its ${TV_FLOOR_FT()} ft.`); return true; }
    n.position(at); if(back) sofa.position(sAt); return false;
  }
  const placeAlong=(g, room, side, c)=>{ const p={ x:g.x(), y:g.y() }; if(side==='T'||side==='B') p.x=room.x()+c; else p.y=room.y()+c; return p; };

  /* ---------------- wardrobe internals ---------------- */
  function internals(s){
    if(!window.HL_INTERNALS_OF || !(window.HL_INTERNALS && HL_INTERNALS.list.length)) return;
    let n=0, bays=0;
    layer.find('.modular').forEach(g=>{ const d=defOf(g); if(!window.HL_IS_WARDROBE(d)) return;
      g.setAttr('internals', null); const list=HL_INTERNALS_OF(g); g.setAttr('internals', list); n++; bays+=list.length;
      if(window.HL_SWAP_PRICE && typeof repriceModule==='function') repriceModule(g); });   // a bay swapped from SKU Creator's is priced by the difference
    if(n) note(`Wardrobe internals: ${bays} bay${bays>1?'s':''} in ${n} wardrobe${n>1?'s':''} (hanging, shelves${(sig().internals||[]).length || /drawer|folded|elderly/.test(words(s)) ? ', drawers' : ''}), priced inside each wardrobe's price.`);
  }

  // a liked piece with none of its kind to take the place of: a console or sideboard against a free wall of the living, an
  // ottoman or bench beside the sofa, anything else on a free spot; never on top of what is there (PD, 17 Oct 2026: the
  // sideboard and the ottoman were left in the middle of the room, against the sofa)
  function placeFree(n, kind){
    const big=rooms().filter(r=>rtype(r)===(kind==='bed' ? 'bed' : 'living')).sort((a,b)=>b.width()*b.height()-a.width()*a.height())[0]; if(!big) return false;
    // a living piece: any part of the open living space, the biggest first (PD, 22 Oct 2026)
    const spaces=kind!=='bed' && window.SCSpace ? SCSpace.of(big).slice().sort((a,b)=>b.width()*b.height()-a.width()*a.height()) : [big];
    const F=FTpx(), wh=(typeof WALL_HALF!=='undefined' ? WALL_HALF : 3), d=(n.getAttr('dft')||1.5)*F, w=(n.getAttr('wft')||3)*F;
    n.setAttr('_walkSkip', true); const before=SR('levels'); n.setAttr('_walkSkip', false);         // the ways as they are without it
    const others=()=>layer.find('.modular').concat(layer.find('.sku')).filter(x=>x!==n && standing(x));
    let room=big;
    // never in the way: the main door, the way in, a walkway it would narrow (21 Oct 2026: a sideboard by the passage
    // left 2.2 ft to the bedrooms)
    // and 2 ft clear of the dining set, to pull its chairs out (22 Oct 2026: an ottoman bench stood against the chairs)
    const around=(((window.SPACE_RULES||{}).clear||{}).aroundDining||2)*F, byDining=()=>{ const b=boxOfN(n);
      return layer.find('.sku').some(x=>x!==n && !x.getAttr('prop') && isDin(x) && (c=>b.x<c.x+c.w+around && b.x+b.w>c.x-around && b.y<c.y+c.h+around && b.y+b.h>c.y-around)(boxOfN(x))); };
    // and never on the floor in front of a TV, its unit's depth and the 2.5 ft kept in front of it (PD, 8 Nov 2026: a liked
    // ottoman bench stood against the TV wall, under the TV)
    const front=(((window.SPACE_RULES||{}).clear||{}).inFrontOfTv||2.5)*F, byTv=()=>{ const b=boxOfN(n);
      return layer.find('.sku').filter(x=>x!==n && !x.getAttr('prop') && /^(tv|hlf_tv)/.test(x.getAttr('skuId')||''))
        .concat(layer.find('.modular').filter(g=>/^tv|livingBase|tvBase|tvConsole|tvHanging|tvFloat|tvComposite/.test(((defOf(g)||{}).hl||{}).role||'') && !/Panel$/.test(((defOf(g)||{}).hl||{}).role||'')))
        .some(x=>{ const c=boxOfN(x), s=sideOf(x), z=s==='T' ? { x:c.x, y:c.y, w:c.w, h:c.h+front+2*F } : s==='B' ? { x:c.x, y:c.y-front-2*F, w:c.w, h:c.h+front+2*F } : s==='L' ? { x:c.x, y:c.y, w:c.w+front+2*F, h:c.h } : s==='R' ? { x:c.x-front-2*F, y:c.y, w:c.w+front+2*F, h:c.h } : c;
          return b.x<z.x+z.w && b.x+b.w>z.x && b.y<z.y+z.h && b.y+b.h>z.y; }); };
    const tryAt=(x, y, rot)=>{ n.position({ x, y }); n.rotation(rot); return insideRoom(n, room) && !hits(n, others()) && !byDining() && !byTv() && !SR('inTheWay', n, before); };
    for(const r of spaces){ room=r; if(placeIn(r)) return true; }
    return false;
    function placeIn(room){
    if(kind==='ottoman'){ const sofa=layer.find('.sku').find(x=>roomOf(x)===room && isSofaN(x));
      // a settee, bench or diwan (3 ft or wider) never stands in a line beside the sofa: it closes the group at right angles
      // to it round the same centre table, as the 2-seater of a 3+2, else it goes on a free wall of its own (PD, 11 Dec
      // 2026: "a settee kept next to the sofa, clustered"; docs/31_wall_treatments.md: 1 of 21 pins lined one up so).
      // A pouf or a small ottoman still sits at the sofa's end
      const settee=w>=3*F || /settee|bench|diwan/i.test((n.getAttr('skuId')||'')+' '+(n.getAttr('name')||''));
      if(sofa && settee){ const tbl=layer.find('.sku').find(x=>x!==n && roomOf(x)===room && /coffee|centre table|center table/i.test((x.getAttr('skuId')||'')+' '+(x.getAttr('name')||'')) && !/side[- _]?table|LF-ST-/i.test(x.getAttr('skuId')||''));
        if(tbl){ const sc={ x:sofa.x(), y:sofa.y() }, tc={ x:tbl.x(), y:tbl.y() };
          const L=Math.hypot(tc.x-sc.x, tc.y-sc.y)||1, ux=(tc.x-sc.x)/L, uy=(tc.y-sc.y)/L, px=-uy, py=ux;
          const half=Math.max(tbl.getAttr('wft')||3, tbl.getAttr('dft')||2)*F/2+1.5*F+d/2;   // 1.5 ft to the table, as the sofa
          for(const s of [1, -1]){ const fx=-px*s, fy=-py*s, rot=((Math.round(Math.atan2(-fx, fy)*180/Math.PI/90)*90)%360+360)%360;
            if(tryAt(tc.x+px*s*half, tc.y+py*s*half, rot)) return true; } } }
      else if(sofa){ const r=sofa.rotation()*Math.PI/180, ax=Math.cos(r), ay=Math.sin(r), half=(sofa.getAttr('wft')||6)*F/2+w/2+0.4*F;
        for(const s of [1, -1]) if(tryAt(sofa.x()+ax*half*s, sofa.y()+ay*half*s, sofa.rotation())) return true; } }
    if(kind==='console' || kind==='ottoman' || kind==='mandir'){
      for(const side of ['T','B','L','R'].sort((x, y)=>{ const [a1,b1]=longestClearOnSide(room, x), [a2,b2]=longestClearOnSide(room, y); return (b2-a2)-(b1-a1); })){
        const [a,b]=longestClearOnSide(room, side); if(b-a<w+F) continue;
        for(const t of [0.5, 0.25, 0.75]){ const c=a+(b-a)*t, rot={ T:0, B:180, L:270, R:90 }[side];
          const x=side==='T'||side==='B' ? room.x()+c : side==='L' ? room.x()+wh+d/2 : room.x()+room.width()-wh-d/2;
          const y=side==='L'||side==='R' ? room.y()+c : side==='T' ? room.y()+wh+d/2 : room.y()+room.height()-wh-d/2;
          if(tryAt(x, y, rot)) return true; } }
      return false;
    }
    for(const [fx, fy] of [[0.5,0.5],[0.3,0.3],[0.7,0.3],[0.3,0.7],[0.7,0.7]]) if(tryAt(room.x()+room.width()*fx, room.y()+room.height()*fy, 0)) return true;
    return false;
    }
  }
  // SpaceRules (js/space_rules.js), when it is loaded: SR('levels'), SR('inTheWay', node, levelsBefore), SR('atDoor', node)
  function SR(fn, ...a){ const R=window.SpaceRules; return R && typeof R[fn]==='function' ? R[fn](...a) : (fn==='levels' ? null : ''); }

  /* ---------------- a preset, laid part by part ---------------- */
  // A preset (SKU Creator's PRE-*: units, a TV, lights, made as one design) is laid as its parts, each where the preset
  // puts it (parts[].min/max, mm: x along the wall from its middle, y up from the floor, z out from the wall), so each
  // is priced as what it is (a unit as woodwork, the TV as loose furniture, a light as a fixture with its point) and can
  // be changed on its own. A TV wall (role tvWall) takes the place of the living room's TV unit and TV: the décor on the
  // unit moves onto the new console, a flat panel on that wall is cut round it, and lights there give way to its own.
  // (PD, 17 Oct 2026: "add beaded wall paneling in the catalog and actually add this in the 02 client home".)
  // a code, or a code a SKU had before it was re-coded to its family code (its aliases)
  const isCode = (h, code) => !!h && (h.code===code || (h.aliases||[]).includes(code));
  const presetOf = code => (cat.items||[]).find(x=>isCode(x, code) && x.preset && !x.closed);
  const unitOf = code => Object.keys(MODULES).find(id=>{ const d=MODULES[id]; return d && d.hl && isCode(d.hl, code) && !d.closed && !d.hl.preset; });
  const pieceOf = code => Object.keys(SKU_META).find(id=>((SKU_META[id]||{}).hl||{}).code===code && typeof SKUS!=='undefined' && SKUS[id]);
  const TV_UNIT = /^tv|livingBase|livingTop|tvBase|tvConsole|tvHanging|tvFloat|tvComposite/;
  window.HL_TV_WALL_PRESET = function(code, room, accepted){
    const P=presetOf(code); if(!P || P.role!=='tvWall' || typeof layer==='undefined') return null;
    const F=FTpx(), mm=v=>v/304.8*F, wh=(typeof WALL_HALF!=='undefined' ? WALL_HALF : 3);
    // the living room the TV is already in (the sitting rules laid it: js/space_rules.js), else the biggest; the TV wall
    // takes its place, so a home has one TV wall (open-kitchen 3 BHK's Dining is bigger than its Living cum dining, and
    // took a second TV)
    const LVs=rooms().filter(r=>rtype(r)==='living').sort((a,b)=>b.width()*b.height()-a.width()*a.height());
    const hasTv=r=>layer.find('.modular').some(g=>roomOf(g)===r && TV_UNIT.test(((defOf(g)||{}).hl||{}).role||'') && !/Panel$/.test(((defOf(g)||{}).hl||{}).role||''))
      || layer.find('.sku').some(n=>roomOf(n)===r && !n.getAttr('prop') && /^(tv|hlf_tv)/.test(n.getAttr('skuId')||''));
    room=room || LVs.find(hasTv) || LVs[0]; if(!room) return null;
    const before0=SR('levels');                                                          // the walkways with the TV unit it replaces
    const units=layer.find('.modular').filter(g=>roomOf(g)===room && TV_UNIT.test(((defOf(g)||{}).hl||{}).role||'') && !/Panel$/.test(((defOf(g)||{}).hl||{}).role||''));
    const tvs=layer.find('.sku').filter(n=>roomOf(n)===room && !n.getAttr('prop') && /^(tv|hlf_tv)/.test(n.getAttr('skuId')||''));
    // with no TV laid, the wall the sofa faces, near enough to watch from (23 Nov 2026, the compact 2BHK: laid on the clearest
    // wall, it stood beside the sofa, the TV turned away from it); none within reach, and the TV wall is a choice to add
    let faced=null; if(!units[0] && !tvs[0]){ const sp=window.SCSpace ? SCSpace.of(room) : [room];
      const so=layer.find('.sku').find(n=>!n.getAttr('prop') && sp.includes(roomOf(n)) && isSofaN(n));
      if(so){ const r=so.rotation()*Math.PI/180, fx=Math.round(-Math.sin(r)), fy=Math.round(Math.cos(r)), sd=fy<0 ? 'T' : fy>0 ? 'B' : fx<0 ? 'L' : fx>0 ? 'R' : null, b=boxOfN(so);
        const wallAt=sd==='T' ? room.y() : sd==='B' ? room.y()+room.height() : sd==='L' ? room.x() : sd==='R' ? room.x()+room.width() : null, front=sd==='T' ? b.y : sd==='B' ? b.y+b.h : sd==='L' ? b.x : b.x+b.w;
        const maxFt=((((window.HL_CATALOGUE||{}).rules||{}).space||{}).tv||{}).maxFt || 11;
        if(!sd || wallAt==null || Math.abs(wallAt-front)/F>maxFt){ note(`${label(room)}: the TV wall they said yes to (${P.name.replace(/^TV wall: /, '')}) has no wall across from the sofa within ${maxFt} ft: it is a choice to add by hand.`); return null; }
        faced=sd; } }
    const host=units[0] || tvs[0]; const side=host ? sideOf(host) : (faced || (typeof bestClearWall==='function' && bestClearWall(room, 3) || {}).side); if(!side) return null;
    // centred on the TV there, kept to the wall's clear stretch (its doors and their swings: Type B3's TV unit sits near a
    // corner, and the 2.7 m TV wall ran past the wall), else to the wall
    const L=sideLen(room, side), W=mm(P.w_mm)/2, [ca0, cb0]=typeof longestClearOnSide==='function' ? longestClearOnSide(room, side) : [wh, L-wh];
    // and off the floor kept clear in front of the main door and the ways in and out, where it fits there (PD, 22 Oct 2026):
    // the clear stretch less what that floor reaches, the piece of it the TV is in (else the longest); its console is
    // wall-hung, so where it does not fit there it keeps the whole stretch (a wall-hung TV unit keeps the floor clear, 21 Oct)
    const segsLess=cuts=>{ const segs=[[ca0, cb0]]; cuts.forEach(([a,b])=>{ for(let i=segs.length-1;i>=0;i--){ const [u,v]=segs[i]; if(b<=u || a>=v) continue; segs.splice(i, 1, ...[[u, Math.min(v, a)], [Math.max(u, b), v]].filter(([x,y])=>y-x>F)); } }); return segs.filter(([u,v])=>v-u>=2*W); };
    // (the units on that wall it doesn't replace: its console never stands over one, below)
    const onIt=layer.find('.modular').filter(g=>roomOf(g)===room && sideOf(g)===side && standing(g) && !TV_UNIT.test(((defOf(g)||{}).hl||{}).role||'') && !/Panel$|wallTrim|dado/.test(((defOf(g)||{}).hl||{}).role||'')).map(g=>{ const a=along(room, side, g), w=(g.getAttr('wft')||defOf(g).wFt)*F/2; return [a-w, a+w]; });
    const hard=SR('doorCuts', room, side, 2.5, 'ways out') || [], hostAt0=host ? along(room, side, host) : L/2;
    const fit=segsLess(SR('doorCuts', room, side, 2.5) || []), fitHard=fit.length ? fit : segsLess(hard);
    // across a way into the kitchen, a passage or a utility it never stands: there the room keeps its TV unit
    if(hard.length && !fitHard.length){ note(`${label(room)}: the TV wall they said yes to (${P.name.replace(/^TV wall: /, '')}) does not fit clear of the way out of the living: the TV unit stays; it is a choice to add by hand.`); return null; }
    // the stretch the TV the sitting rules laid is in: the TV wall stays across from the sofa (PD, 16 Nov 2026, Eaton Park
    // A2a: "If we have placed the TV unit on a wall, the sofa should be in front of it, and the table should be separate":
    // the way in from the foyer cut the wall in two, the sofa's half too short for the 2.1 m preset, and it went to the
    // longer half, behind the dining table). Too short there: the whole stretch near the TV, below, only for a wall-hung
    // console. With no TV laid yet, the longest
    // (a wall-hung console keeps the floor of the ways in clear, as the sitting rules' wall-hung TV unit does: kept off the
    // ways out only)
    const con0=(P.parts||[]).find(p=>{ const u=unitOf(p.code), r=u && ((MODULES[u].hl||{}).role||''); return u && TV_UNIT.test(r) && !/Panel$/.test(r); }), hung0=!!con0 && (MODULES[unitOf(con0.code)].mountFt||0)>0.5;
    const hungSegs=hung0 ? segsLess(hard) : [], fitHere=hungSegs.find(([u,v])=>hostAt0>=u && hostAt0<=v) ? hungSegs : fitHard;
    const inHost=fitHere.find(([u,v])=>hostAt0>=u && hostAt0<=v);
    const [ca, cb]=inHost || (host ? null : fitHere.sort((x,y)=>(y[1]-y[0])-(x[1]-x[0]))[0]) || [ca0, cb0];
    const [lo, hi]=cb-ca>=2*W ? [ca+W, cb-W] : [Math.min(wh+W, L/2), Math.max(L-wh-W, L/2)];
    const hostAt=host ? along(room, side, host) : null, sg=(side==='T'||side==='R') ? 1 : -1;
    let c=Math.max(lo, Math.min(hi, hostAt!=null ? hostAt : L/2));
    // its console never over a unit already on that wall that it doesn't replace: slid along its stretch clear of them,
    // else the TV wall is left out (22 Oct 2026: on the compact 2 BHK, with no TV yet, it was laid centred on the dining
    // wall, over the puja unit between the bedroom doors)
    const conPart=(P.parts||[]).find(p=>{ const u=unitOf(p.code); const r=u && ((MODULES[u].hl||{}).role||''); return u && TV_UNIT.test(r) && !/Panel$/.test(r); });
    // laid only with its console and every part in the catalogue: on SKU Creator V2 (8 Nov 2026) its console and panel had
    // no place, the TV unit it replaces was taken out with nothing in its place, and the TV hung on the bare wall at the
    // console's height with a liked bench set in front of it (PD: "some TV unit with a seat in front of it")
    const missing=(P.parts||[]).filter(p=>!unitOf(p.code) && !pieceOf(p.code)).map(p=>p.code);
    if(!conPart || missing.length){ note(`${label(room)}: the TV wall they said yes to (${P.name.replace(/^TV wall: /, '')}) is not all in this catalogue (${missing.length ? missing.join(', ') : 'its console'} not offered): ${host ? 'the TV unit stays' : 'no TV wall is laid'}; it is a choice to add by hand.`); return null; }
    // a console that stands on the floor never on the way in it was kept off: there the room keeps its TV unit
    const conHung=(MODULES[unitOf(conPart.code)].mountFt||0)>0.5;
    // its console centred on the sofa that faces this wall (the sitting rules centred their TV on it, give or take 9 in)
    const sofaOf=room0=>layer.find('.sku').filter(n=>!n.getAttr('prop') && roomOf(n)===room0 && /sofa|sectional/i.test((n.getAttr('skuId')||'')+' '+((SKUS[n.getAttr('skuId')]||{}).name||'')) && !/bed/i.test(n.getAttr('skuId')||''))
      .map(n=>{ const b=boxOfN(n), len=(side==='L'||side==='R') ? b.h : b.w; return { n, at:along(room, side, n), len, depth:(side==='L'||side==='R') ? b.w : b.h }; }).filter(x=>x.len>=x.depth)
      .sort((a, b)=>Math.abs(a.at-hostAt0)-Math.abs(b.at-hostAt0))[0];
    const sofa=sofaOf(room), conMid=mm((conPart.min[0]+conPart.max[0])/2), conLen=mm(conPart.max[0]-conPart.min[0]);
    if(sofa) c=Math.max(lo, Math.min(hi, sofa.at-sg*conMid));
    if(host && !inHost && !conHung){ note(`${label(room)}: the TV wall they said yes to (${P.name.replace(/^TV wall: /, '')}) does not fit across from the sofa clear of the way in, and its console stands on the floor: the TV unit stays; it is a choice to add by hand.`); return null; }
    if(conPart && onIt.length){ const ends=at=>[at+sg*mm(conPart.min[0]), at+sg*mm(conPart.max[0])].sort((a,b)=>a-b), over=at=>{ const [u,v]=ends(at); return onIt.some(([a,b])=>a<v-2 && b>u+2); };
      if(over(c)){ let best=null; for(let at=lo; at<=hi+1; at+=0.25*F) if(!over(at) && (best==null || Math.abs(at-c)<Math.abs(best-c))) best=at;
        if(best==null){ note(`${label(room)}: the TV wall they said yes to (${P.name.replace(/^TV wall: /, '')}) does not fit clear of the units on that wall: ${host ? 'the TV unit stays' : 'no TV wall is laid'}; it is a choice to add by hand.`); return null; }
        c=best; } }
    const panelPart=(P.parts||[]).find(p=>{ const u=unitOf(p.code); return u && /Panel$|wallTrim|flutedPanel/.test((MODULES[u].hl||{}).role||''); });
    const half=panelPart ? mm((panelPart.max[0]-panelPart.min[0])/2) : mm(P.w_mm/2);
    // its panel never over a window (HomeLane's design check, wall panel overlap; 5 Nov 2026: on Type B3 the 2.6 m beaded TV
    // wall, longer than the clear stretch it was centred on, ran 1 m across the living room's window): slid along the wall
    // clear of the windows on it, its console clear of the units there as above, else not laid
    const wins=(room.openings||[]).filter(o=>o.getAttr('side')===side && o.getAttr('openType')==='window').map(o=>[o.getAttr('off')-(o.getAttr('wpx')||0)/2, o.getAttr('off')+(o.getAttr('wpx')||0)/2]);
    const overWin=at=>wins.some(([u,v])=>u<at+half-2 && v>at-half+2);
    const overUnit=at=>{ if(!conPart || !onIt.length) return false; const [u,v]=[at+sg*mm(conPart.min[0]), at+sg*mm(conPart.max[0])].sort((a,b)=>a-b); return onIt.some(([a,b])=>a<v-2 && b>u+2); };
    if(overWin(c)){ let best=null; for(let at=wh+half; at<=L-wh-half+1; at+=0.25*F) if(!overWin(at) && !overUnit(at) && (best==null || Math.abs(at-c)<Math.abs(best-c))) best=at;
      if(best==null){ note(`${label(room)}: the TV wall they said yes to (${P.name.replace(/^TV wall: /, '')}) does not fit clear of the windows on that wall: ${host ? 'the TV unit stays' : 'no TV wall is laid'}; it is a choice to add by hand.`); return null; }
      c=best; }
    // and still across from the sofa after every slide: the console within the sofa's length, give or take 1.25 ft (the
    // sitting rules hold their TV to 9 in, planning for the theme's TV wall; the theme's own sofa, laid after, is shorter) (else the room keeps the TV unit they laid across from it)
    if(sofa){ const off=Math.abs(c+sg*conMid-sofa.at), tol=Math.max(0, (sofa.len-conLen)/2)+1.25*F;
      if(off>tol+1){ note(`${label(room)}: the TV wall they said yes to (${P.name.replace(/^TV wall: /, '')}) would stand ${(off/F).toFixed(1)} ft off the middle of the sofa: the TV unit stays across from it; it is a choice to add by hand.`); return null; } }
    // what it replaces: the TV unit(s) and TV on that wall, their décor (kept for the console), lights on that wall
    const onWall=n=>sideOf(n)===side && Math.abs(along(room, side, n)-c)<mm(P.w_mm/2)+2*F;
    const decor=layer.find('.sku').filter(n=>n.getAttr('prop') && units.some(u=>{ const b=boxOfN(u), x=n.x(), y=n.y(); return x>=b.x-4 && x<=b.x+b.w+4 && y>=b.y-4 && y<=b.y+b.h+4; }));
    // a TV wall carries no TV of its own since 28 Oct 2026 (SKU Creator's ps.no-tv; PD: "detach the TV ... the pricing is
    // basically just the unit itself"): the room's TV stays and is set on its console below; one that still has a TV
    // (an older catalogue) takes the room's TV's place as before
    const ownTv=(P.parts||[]).some(p=>/^(LF|HL)-TV\b/.test(p.code)), tvsHere=tvs.filter(n=>n===host || onWall(n) || (hostAt!=null && sideOf(n)===side && Math.abs(along(room, side, n)-hostAt)<2*F));
    const keepTv=ownTv ? null : tvsHere[0] || null;
    units.filter(n=>n===host || onWall(n)).forEach(g=>g.destroy()); tvsHere.filter(n=>n!==keepTv).forEach(n=>n.destroy());
    // a TV panel there before (or this TV wall's own panel, laid before and learned by the plan) gives way to its own
    const own=new Set((P.parts||[]).map(p=>p.code));
    layer.find('.modular').filter(g=>{ const h=(defOf(g)||{}).hl||{}; return roomOf(g)===room && sideOf(g)===side && (/^tv(Back|Wall)?Panel$/.test(h.role||'') || own.has(h.code)) && Math.abs(along(room, side, g)-c)<half+F; }).forEach(g=>g.destroy());
    layer.find('.sku').filter(n=>roomOf(n)===room && onWall(n) && window.HL_FIXTURE && (HL_FIXTURE(n.getAttr('skuId'))||{}).role==='wallLight').forEach(n=>n.destroy());
    // a flat panel on that wall gives way to it, whole: one feature on a wall (PD, 8 Nov 2026: "There are some side wall
    // panels on both ends"; until then it was cut round the TV wall and the stretch either side kept)
    const gone=[];
    layer.find('.modular').filter(g=>roomOf(g)===room && sideOf(g)===side && /^(flutedPanel|wallPanel|wallTrim|dado|tvWallPanel|tvPanel)$/.test(((defOf(g)||{}).hl||{}).role||'')).forEach(g=>{
      const a0=along(room, side, g), w=(g.getAttr('wft')||defOf(g).wFt)*F/2, lo=a0-w, hi=a0+w; if(hi<=c-half || lo>=c+half) return;
      if(!/^tv/.test(((defOf(g)||{}).hl||{}).role||'')) gone.push(defOf(g).n.replace(/,.*$/, '').toLowerCase()); g.destroy(); });
    if(gone.length) note(`${label(room)}: the ${[...new Set(gone)].join(' and ')} on wall ${side} gives way to the TV wall they said yes to (one feature on a wall).`);
    // its parts
    const laid=[]; let top=null, depth=null;
    (P.parts||[]).forEach(p=>{ const cx=(p.min[0]+p.max[0])/2, at=c+sg*mm(cx), z0=p.min[2], uid=unitOf(p.code), pid=!uid && pieceOf(p.code);
      if(uid){ const g=keepIn(placeModAt(uid, room, side, at), room); if(!g) return; const w=p.max[0]-p.min[0];
        if(MODULES[uid].sizes && MODULES[uid].sizes.w && Math.abs(w-MODULES[uid].wFt*304.8)>5) makeWidth(g, w/304.8);   // its drawn size, a few mm over its own: as built
        if(z0>1){ const r=g.rotation()*Math.PI/180; g.position({ x:g.x()-Math.sin(r)*mm(z0), y:g.y()+Math.cos(r)*mm(z0) }); }
        const role=(MODULES[uid].hl||{}).role||''; if(TV_UNIT.test(role) && !/Panel$/.test(role)){ top=p.max[1]; depth=(p.min[2]+p.max[2])/2; }   // the console
        laid.push(g); return; }
      if(!pid) return;
      addSku(pid, accepted!==false); const n=layer.find('.sku').slice(-1)[0]; if(!n || n.getAttr('skuId')!==pid) return;
      n.rotation(ROT_OF[side]); const out=wh+mm(z0)+((SKUS[pid].d||0.3)*F)/2;
      n.position(side==='T' ? { x:room.x()+at, y:room.y()+out } : side==='B' ? { x:room.x()+at, y:room.y()+room.height()-out } : side==='L' ? { x:room.x()+out, y:room.y()+at } : { x:room.x()+room.width()-out, y:room.y()+at });
      if(!(window.HL_FIXTURE && HL_FIXTURE(pid))) n.setAttr('mountFt', p.min[1]/304.8);
      laid.push(n); });
    // its console keeps the way in from the main door and the walkways as the TV unit it replaced kept them: made shorter
    // from one end where it narrows them (22 Oct 2026: on Type B3 the 2.7 m console ran to a foot from the opening from
    // the foyer, and the way in fell under 3 ft)
    const con=laid.find(g=>g.hasName && g.hasName('modular') && TV_UNIT.test(((defOf(g)||{}).hl||{}).role||'') && !/Panel$/.test(((defOf(g)||{}).hl||{}).role||''));
    if(con && before0 && SR('inTheWay', null, before0)){
      const d=defOf(con), min=((d.sizes||{}).w||{}).min||1200, w0=con.getAttr('wft')||d.wFt, a0=along(room, side, con), ends=[a0-w0*F/2, a0+w0*F/2], pos0={ x:con.x(), y:con.y() };
      const setAt=a=>{ if(side==='T'||side==='B') con.x(room.x()+a); else con.y(room.y()+a); };
      let ok=false;
      for(let w=Math.round(w0*304.8)-150; !ok && w>=min-0.5; w-=150) for(const keep of [0, 1]){
        const L=makeWidth(con, w/304.8); setAt(keep ? ends[1]-L*F/2 : ends[0]+L*F/2); if(!SR('inTheWay', null, before0)){ ok=true; break; } }
      if(ok) note(`${label(room)}: the TV wall's console made ${Math.round((con.getAttr('wft')||d.wFt)*304.8)} mm, so the way in from the main door and the walkways keep their width.`);
      else { makeWidth(con, w0); con.position(pos0); note(`${label(room)}: the TV wall's console narrows the way in from the main door; make it shorter or move it by hand.`); }
    }
    // the room's TV on the console, centred, against the wall (a TV the customer liked takes its place after, js/rules_complete.js liked)
    if(keepTv && keepTv.getLayer()){ const a=con ? along(room, side, con) : c, out=wh+((SKUS[keepTv.getAttr('skuId')]||{}).d||0.3)*F/2;
      keepTv.rotation(ROT_OF[side]);
      keepTv.position(side==='T' ? { x:room.x()+a, y:room.y()+out } : side==='B' ? { x:room.x()+a, y:room.y()+room.height()-out } : side==='L' ? { x:room.x()+out, y:room.y()+a } : { x:room.x()+room.width()-out, y:room.y()+a });
      if(top!=null) keepTv.setAttr('mountFt', top/304.8); }
    // the décor that stood on the old unit, on the console's top
    if(top!=null) decor.forEach(n=>{ if(!n.getLayer()) return; const a=along(room, side, n), out=wh+mm(depth);
      n.position(side==='T' ? { x:room.x()+a, y:room.y()+out } : side==='B' ? { x:room.x()+a, y:room.y()+room.height()-out } : side==='L' ? { x:room.x()+out, y:room.y()+a } : { x:room.x()+room.width()-out, y:room.y()+a });
      n.setAttr('mountFt', top/304.8); });
    // one tall glass unit a space (js/rules.js living.one-glass, PD 8 Nov 2026): a preset with its own (a statement wall's
    // tall crockery unit) takes the place of one already there (13 Dec 2026, the release gate: Rao on Lakeside, a display
    // unit and the preset's crockery unit in one living space)
    { const GT=window.HL_GLASS_TALL || /^(crockery|crockeryTall1|display)$/, roleG=g=>((defOf(g)||{}).hl||{}).role||'';
      const ps=window.SCSpace ? SCSpace.of(room) : [room], own=laid.filter(g=>g.hasName && g.hasName('modular') && GT.test(roleG(g)));
      if(own.length){ const gone=layer.find('.modular').filter(g=>!laid.includes(g) && ps.includes(roomOf(g)) && GT.test(roleG(g)));
        if(gone.length){ const names=gone.map(g=>(defOf(g)||{}).n||'a glass unit'); gone.forEach(g=>g.destroy());
          note(`${label(room)}: ${names.join(', ')} taken out: the TV wall brings its own tall glass unit, and one is enough in a living space.`); } } }
    note(`${label(room)}: ${P.name.replace(/^TV wall: /, 'the TV wall they said yes to, ')}, laid part by part on wall ${side}.`);
    return { side, parts:laid.length, codes:(P.parts||[]).map(p=>p.code) };
  };

  /* ---------------- a foyer preset, fitted to the foyer's wall ---------------- */
  // A foyer preset (SKU Creator's PRE-FOYER-*, PD 2 Nov 2026: "a set of fixed boxes in width ... we fit the number of
  // boxes based on the space available ... the presets are primarily talking about style") is fitted to the foyer's wall
  // as SKU Creator fits it (core generators/preset.ts fitPreset, the preset's `fit`): its ends as they are, as many boxes
  // of its widths as the wall takes (the most of the wall covered, then one width for all, then fewer boxes), the widest
  // in the middle, a part over the run kept over its middle, made as wide as it, or one over each box. Laid where the
  // reveal lays the shoe rack (it takes the rack's place), else on the foyer's longest clear wall, and only where it
  // leaves 900 mm to walk past it and stands clear of the doors' swings. Each part in the preset's front shade (its
  // `materials`: "Fronts: <shade>", from the finish library), priced as what it is. Laid when a visitor says yes to it.
  const FOYER_UNIT = /^(shoeRack|foyer|foyerBox|foyerTall|foyerRack)/;
  function fitFoyer(P, wallMm){
    const f=P.fit, parts=P.parts||[]; if(!f || !(f.run||[]).length) return null;
    const run=new Set(f.run), over=new Map((f.over||[]).map(o=>[o.part, o.follow]));
    const floor=p=>(p.min[1]||0)<1, ends=parts.filter(p=>!run.has(p.index) && !over.has(p.index) && floor(p));
    const endsMm=ends.reduce((a, p)=>a+(p.max[0]-p.min[0]), 0), avail=Math.min(wallMm, (f.wall_mm||{}).max||wallMm)-endsMm;
    const widths=[...new Set(f.widths)].sort((a,b)=>b-a);
    const choices=(n, from)=>{ if(n===0) return [[]]; const out=[]; for(let i=from;i<widths.length;i++) choices(n-1, i).forEach(r=>out.push([widths[i], ...r])); return out; };
    const better=(a, b)=>{ for(let i=0;i<a.length;i++) if(a[i]!==b[i]) return a[i]<b[i]; return false; };
    let best=null;
    for(let n=Math.max(1, f.min); n<=f.max; n++) choices(n, 0).forEach(bx=>{ const total=bx.reduce((a,w)=>a+w,0), left=avail-total; if(left<0) return;
      const filler=left>=50 ? Math.floor(left/50)*50 : 0; if(filler>(f.filler_max_mm||150)) return;
      const key=[left, new Set(bx).size, n]; if(!best || better(key, best.key)) best={ key, boxes:bx, left }; });
    if(!best) return null;
    const asc=best.boxes.slice().sort((a,b)=>a-b), L=[], R=[]; asc.forEach((w,i)=>(i%2 ? R : L).push(w));
    const boxes=[...L, ...R.reverse()], runMm=boxes.reduce((a,w)=>a+w,0);
    const runLo=Math.min(...parts.filter(p=>run.has(p.index)).map(p=>p.min[0]));
    const endsL=ends.filter(p=>(p.min[0]+p.max[0])/2<runLo).sort((a,b)=>a.min[0]-b.min[0]), endsR=ends.filter(p=>(p.min[0]+p.max[0])/2>=runLo).sort((a,b)=>a.min[0]-b.min[0]);
    // left to right along the wall, from 0: { part, x0, w } for the floor; then the parts over the run
    const tpl=parts.find(p=>p.index===f.run[0]), out=[]; let x=0;
    endsL.forEach(p=>{ const w=p.max[0]-p.min[0]; out.push({ p, x0:x, w }); x+=w; });
    const r0=x; boxes.forEach(w=>{ out.push({ p:tpl, x0:x, w, box:true }); x+=w; });
    endsR.forEach(p=>{ const w=p.max[0]-p.min[0]; out.push({ p, x0:x, w }); x+=w; });
    parts.filter(p=>over.has(p.index)).forEach(p=>{ const fol=over.get(p.index), w0=p.max[0]-p.min[0];
      if(fol==='each'){ let bx=r0; boxes.forEach(w=>{ out.push({ p, x0:bx, w, over:true }); bx+=w; }); }
      else if(fol==='span') out.push({ p, x0:r0, w:runMm, over:true });
      else out.push({ p, x0:r0+runMm/2-w0/2, w:w0, over:true }); });
    return { parts:out, total:x, boxes, run_mm:runMm };
  }
  window.HL_FOYER_PRESET = function(code, room){
    const P=presetOf(code); if(!P || P.role!=='foyer' || typeof layer==='undefined') return null;
    const F=FTpx(), mm=v=>v/304.8*F, wh=(typeof WALL_HALF!=='undefined' ? WALL_HALF : 3);
    room=room || rooms().find(r=>rtype(r)==='vestibule'); if(!room){ note('The foyer unit they said yes to: this home has no foyer to lay it in; it is a choice to add by hand.'); return null; }
    const racks=layer.find('.modular').filter(g=>roomOf(g)===room && FOYER_UNIT.test(((defOf(g)||{}).hl||{}).role||''));
    // the walls it can go on: the rack's first, then the longest clear stretch, each clear of the doors' swings and
    // leaving 900 mm across the foyer in front of it
    const segsLess=(ca0, cb0, cuts)=>{ const segs=[[ca0, cb0]]; (cuts||[]).forEach(([a,b])=>{ for(let i=segs.length-1;i>=0;i--){ const [u,v]=segs[i]; if(b<=u || a>=v) continue; segs.splice(i, 1, ...[[u, Math.min(v, a)], [Math.max(u, b), v]].filter(([x,y])=>y-x>F)); } }); return segs; };
    const across=s=>((s==='T'||s==='B') ? room.height() : room.width())/F*304.8;
    const walls=['T','B','L','R'].map(s=>{ const [a0,b0]=typeof longestClearOnSide==='function' ? longestClearOnSide(room, s) : [wh, sideLen(room, s)-wh];
      const seg=segsLess(a0, b0, SR('doorCuts', room, s, 2.5) || []).sort((x,y)=>(y[1]-y[0])-(x[1]-x[0]))[0]; return seg ? { s, a:seg[0], b:seg[1], len:(seg[1]-seg[0])/F*304.8 } : null; })
      .filter(w=>w && across(w.s)-(P.d_mm||450)>=900)
      .sort((x,y)=>(racks.some(g=>sideOf(g)===y.s) - racks.some(g=>sideOf(g)===x.s)) || (y.len-x.len));
    let wall=null, fit=null;
    for(const w of walls){ const k=fitFoyer(P, Math.floor(w.len)); if(k){ wall=w; fit=k; break; } }
    if(!wall){ note(`${label(room)}: the foyer unit they said yes to does not fit a wall clear of the doors with room to walk past; the foyer keeps its shoe rack.`); return null; }
    const side=wall.s, sg=(side==='T'||side==='R') ? 1 : -1, mid=(wall.a+wall.b)/2, start=mid-sg*mm(fit.total)/2;
    racks.filter(g=>sideOf(g)===side).forEach(g=>g.destroy());
    // the preset's front shade, from the finish library: every part in it, as SKU Creator draws the preset
    const front=((P.materials||'').match(/Fronts:\s*([^·]+)$/)||[])[1], shade=front && (cat.finish_library||[]).find(x=>(x.name||'').toLowerCase()===front.trim().toLowerCase());
    const fin=shade && typeof FINISHES!=='undefined' && FINISHES['fl:'+shade.code] ? 'fl:'+shade.code : null;
    const laid=[];
    fit.parts.forEach(q=>{ const uid=unitOf(q.p.code); if(!uid) return;
      const at=start+sg*mm(q.x0+q.w/2), g=keepIn(placeModAt(uid, room, side, at), room); if(!g) return;
      const d=MODULES[uid]; if(d.sizes && d.sizes.w && Math.abs(q.w-(g.getAttr('wft')||d.wFt)*304.8)>5) makeWidth(g, q.w/304.8);
      if((q.p.min[1]||0)>1) g.setAttr('mountFt', q.p.min[1]/304.8);
      const z0=q.p.min[2]||0; if(z0>1){ const r=g.rotation()*Math.PI/180; g.position({ x:g.x()-Math.sin(r)*mm(z0), y:g.y()+Math.cos(r)*mm(z0) }); }
      if(fin) g.setAttr('finish', fin);
      if(typeof redrawModule==='function') redrawModule(g); if(typeof repriceModule==='function') repriceModule(g);
      laid.push(g); });
    if(!laid.length) return null;
    note(`${label(room)}: the foyer unit they said yes to, ${fit.boxes.length} boxes (${fit.boxes.join(', ')} mm) on wall ${side}${fin ? ` in ${shade.name}` : ''}.`);
    return { side, parts:laid.length, boxes:fit.boxes, codes:(P.parts||[]).map(p=>p.code) };
  };

  /* ---------------- a panel added by hand ---------------- */
  // Where a panel added from Add or the design chat goes (PD, 21 Oct 2026: a Salvis TV panel found no free run beside
  // the console and went on another wall): a TV back panel on the TV's wall, centred on the TV, its foot behind the TV
  // unit; wall panelling in a living room the same, and in a bedroom behind the bed. { side, ctr } (px along that wall,
  // kept inside the stretch the TV or bed is on), or null: the room has neither, or it is another kind of unit.
  const TV_PANEL = /^tv(Back|Wall)?Panel$/, FLAT_PANEL = /^(wallPanel|flutedPanel)$/;
  window.HL_IS_TV_PANEL = d => TV_PANEL.test(((d||{}).hl||{}).role||'');
  window.HL_PANEL_SPOT = function(id, room){
    const d=(typeof MODULES!=='undefined' ? MODULES : {})[id], role=((d||{}).hl||{}).role||''; if(!d || !room || typeof layer==='undefined') return null;
    const tvPanel=TV_PANEL.test(role); if(!tvPanel && !FLAT_PANEL.test(role)) return null;
    const unitRole=g=>((defOf(g)||{}).hl||{}).role||'';
    const host = (tvPanel || rtype(room)==='living')
      ? layer.find('.sku').find(n=>roomOf(n)===room && !n.getAttr('prop') && isTvPiece(n))
        || layer.find('.modular').find(g=>roomOf(g)===room && TV_UNIT.test(unitRole(g)) && !/Panel$/.test(unitRole(g)))
      : rtype(room)==='bed' && typeof isBedSku==='function' ? layer.find('.sku').find(n=>roomOf(n)===room && isBedSku(n.getAttr('skuId'))) : null;
    if(!host) return null;
    const side=sideOf(host), at=along(room, side, host), half=(d.kind==='run' ? Math.max(d.minLenFt||2, Math.min(d.lenFt||4, 4)) : d.wFt)*FTpx()/2;
    const seg=wallSegments(room, side).find(([u,v])=>at>=u-1 && at<=v+1);
    const ctr=!seg ? at : seg[1]-seg[0]<=2*half ? (seg[0]+seg[1])/2 : Math.max(seg[0]+half, Math.min(seg[1]-half, at));
    return { side, ctr };
  };

  // a chair at a desk, slid along the desk's front clear of the units and furniture beside it and of the floor a wardrobe
  // needs to open (21 Oct 2026: the design check found a work chair standing in, and in front of, the wardrobe beside a
  // corner study table); false when no place along the desk is clear
  function clearChair(n, desk){
    const F=FTpx(), room=roomOf(desk), SM=(window.SPACE_RULES||{}).small||{}, tol=SM.fitTolFt||0.125;
    const units=()=>layer.find('.modular').concat(layer.find('.sku')).filter(g=>g!==desk && g!==n && standing(g) && roomOf(g)===room);
    // each wardrobe's front: hinged shutters need hingedFrontFt, sliding ones slidingFrontFt (js/space_rules.js bedroomRules)
    const fronts=layer.find('.modular').filter(g=>roomOf(g)===room && window.HL_IS_WARDROBE && HL_IS_WARDROBE(defOf(g)) && ((defOf(g)||{}).mountFt||0)<1).map(g=>{
      const b=boxOfN(g), sd=sideOf(g), d=((/sliding/i.test(((defOf(g)||{}).hl||{}).role||'') ? SM.slidingFrontFt||2 : SM.hingedFrontFt||2.5)-tol)*F;
      return sd==='T' ? { x:b.x, y:b.y+b.h, w:b.w, h:d } : sd==='B' ? { x:b.x, y:b.y-d, w:b.w, h:d } : sd==='L' ? { x:b.x+b.w, y:b.y, w:d, h:b.h } : { x:b.x-d, y:b.y, w:d, h:b.h }; });
    const clear=()=>{ const b=boxOfN(n); return !hits(n, units()) && !fronts.some(z=>Math.min(z.x+z.w, b.x+b.w)-Math.max(z.x, b.x)>2 && Math.min(z.y+z.h, b.y+b.h)-Math.max(z.y, b.y)>2) && !SR('inBedWay', n); };
    if(clear()) return true;
    // along the desk: the first place clear of everything, else the first clear of the units and furniture (in front of a
    // wardrobe is better than in it), else where it was
    const r=desk.rotation()*Math.PI/180, ax=Math.cos(r), ay=Math.sin(r), half=((desk.getAttr('wft')||(defOf(desk)||{}).wFt||3)/2)*F, at={ x:n.x(), y:n.y() }, step=0.25*F;
    const spots=[]; for(let k=1; k*step<=half+0.01; k++) for(const sg of [1,-1]) spots.push({ x:at.x+ax*sg*k*step, y:at.y+ay*sg*k*step });
    for(const p of spots){ n.position(p); if(clear()) return true; }
    for(const p of [at, ...spots]){ n.position(p); if(!hits(n, units())) return false; }
    n.position(at); return false;
  }
  /* ---------------- a liked bed or sofa, set where it belongs ---------------- */
  // A piece they said yes to takes the old one's place. One bigger than it (a king for a queen, a sectional for a 3-seater)
  // went over its bedsides, a plant beside it, or a wall (21 Oct 2026, found by the design check, js/design_check.js).
  // It is set back against its wall and inside the room, its bedsides stand either side of it again, and a loose piece it
  // now stands in comes out (a bedside or a plant that no longer fits), with a note.
  function reseat(n, room, kind, was){
    const F=FTpx(), inset=(typeof WALL_HALF!=='undefined' ? WALL_HALF : 3)+2, side=kind==='bed' ? (n.getAttr('bedSide') || sideOf(n)) : sideOf(n); if(!side) return;
    const H=side==='T'||side==='B', R={ x:room.x(), y:room.y(), w:room.width(), h:room.height() };
    // against its wall only where the old one stood against it (a sofa may stand in the room, its back to the dining)
    const gapTo=w=>side==='T' ? w.y-R.y : side==='B' ? R.y+R.h-(w.y+w.h) : side==='L' ? w.x-R.x : R.x+R.w-(w.x+w.w), against=!was || gapTo(was)<0.6*F;
    let b=boxOfN(n);
    const open=kind==='sofa' && window.SCSpace && SCSpace.of(room).length>1;               // the space's parts are one floor: no wall between them to keep to
    if(open && was){ const r=n.rotation()*Math.PI/180, fx=-Math.sin(r), fy=Math.cos(r), nb=boxOfN(n);      // its back where the old one's was
      if(fx>0.5) n.x(n.x()+(was.x-nb.x)); else if(fx<-0.5) n.x(n.x()+((was.x+was.w)-(nb.x+nb.w))); else if(fy>0.5) n.y(n.y()+(was.y-nb.y)); else if(fy<-0.5) n.y(n.y()+((was.y+was.h)-(nb.y+nb.h))); }
    // a dining set or a bed it would stand in is never set aside for it (the sofa, the dining set and a bed are never left
    // out: 7 Nov 2026, a liked sectional took a 25 x 14 ft living and dining's 6-seater, and the liked dining set then had
    // no place): it does not fit there, and the room keeps its own
    const keeps=x=>{ const id=x.getAttr('skuId')||'', m=typeof SKU_META!=='undefined' ? SKU_META[id] : null; return /dining/i.test(id+' '+String(((m && m.hl)||{}).category||'')) || (typeof isBedSku==='function' && isBedSku(id)); };
    const blocked={ out:[], moved:[], aside:[], blocked:`it would stand in the ${kind==='bed' ? 'room\'s' : 'dining set\'s'} place`, commit:()=>{}, undo:()=>{} };
    // its coffee table stays with it (PD, 8 Nov 2026: "The centre table seems like there should be one, but it is missing":
    // journey 02's liked lounger sofa set its coffee table aside to make room): a coffee table it stands in moves out in
    // front of it, 1.25 ft clear of it, of everything standing and of the floor in front of the TV, inside the room's space,
    // else a smaller one there. Only where none has a place is it set aside, and said: the sofa they chose comes first (a
    // visitor's liked L-shaped sofa on Meridian Park was refused for our coffee table), and the design check names a sofa
    // with no coffee table (js/rules.js living.coffee-table)
    // (else a smaller coffee table in its place there, swapped: sw [{ old, neu }], the old set aside on commit)
    const tableOut=(mv, sw)=>{ if(kind!=='sofa') return true; const F=FTpx(), r=n.rotation()*Math.PI/180, fx=-Math.sin(r), fy=Math.cos(r), g=1.25*F;
      const rs=window.SCSpace ? SCSpace.of(room) : [room], within=b=>rs.some(q=>b.x>=q.x()-1 && b.y>=q.y()-1 && b.x+b.w<=q.x()+q.width()+1 && b.y+b.h<=q.y()+q.height()+1);
      const sb=boxOfN(n), near=b=>b.x<sb.x+sb.w+g && b.x+b.w>sb.x-g && b.y<sb.y+sb.h+g && b.y+b.h>sb.y-g;
      const outFront=(x, at, others)=>{ for(let k=0; k<=20; k++){ x.position({ x:at.x+fx*k*0.25*F, y:at.y+fy*k*0.25*F }); const b=boxOfN(x); if(!near(b) && !hits(x, others) && within(b) && tvFloorInto(x)<=1) return true; } x.position(at); return false; };
      const area=id=>{ const s=(typeof SKUS!=='undefined' && SKUS[id])||{}; return (s.w||0)*(s.d||0); };
      return layer.find('.sku').filter(x=>x!==n && /coffee/i.test(x.getAttr('skuId')||'') && standing(x) && hits(x, [n])).every(x=>{
        const at={ x:x.x(), y:x.y() }, others=layer.find('.modular').concat(layer.find('.sku')).filter(o=>o!==x && o!==n && standing(o));
        if(outFront(x, at, others)){ mv.push([x, at]); return true; }
        const smaller=Object.keys(typeof SKUS!=='undefined' ? SKUS : {}).filter(id=>/coffee/i.test(id) && area(id)>0 && area(id)<area(x.getAttr('skuId')) && !(SKUS[id]||{}).closed).sort((p,q)=>area(q)-area(p));
        for(const id of smaller.slice(0, 4)){ addSku(id, x.getAttr('accepted')); const m=layer.find('.sku').slice(-1)[0]; if(!m || m.getAttr('skuId')!==id) continue;
          m.rotation(x.rotation()); x.remove(); if(outFront(m, at, others)){ sw.push({ old:x, neu:m }); return true; } m.destroy(); layer.add(x); }
        return false; }); };
    const unswap=sw=>sw.forEach(t=>{ t.neu.destroy(); layer.add(t.old); });
    const tableNote=(mv, sw)=>sw.length ? ': a smaller coffee table in front of it' : mv.length ? ': its coffee table moved out in front of it' : '';
    if(open){ const out=[], aside=[], mv=[], sw=[]; if(layer.find('.sku').some(x=>x!==n && window.SCSpace.same(room, roomOf(x)) && standing(x) && hits(x, [n]) && keeps(x))) return blocked;
      tableOut(mv, sw);                                                                  // a table with no place there is set aside below, and said
      layer.find('.sku').filter(x=>x!==n && window.SCSpace.same(room, roomOf(x)) && standing(x) && hits(x, [n])).forEach(x=>{ out.push(((SKUS[x.getAttr('skuId')]||{}).name||'a piece').toLowerCase()); aside.push(x); x.remove(); });
      return { out, moved:mv, aside, commit:()=>{ aside.forEach(x=>x.destroy()); sw.forEach(t=>t.old.destroy()); if(out.length || mv.length || sw.length) note(`${label(room)}: the ${((SKUS[n.getAttr('skuId')]||{}).name||kind).replace(/,.*$/, '')} they said yes to is bigger than the one it replaced${tableNote(mv, sw)}${out.length ? `${mv.length || sw.length ? ', and' : ':'} ${out.join(' and ')} came out to make room` : ''}.`); },
        undo:()=>{ aside.forEach(x=>layer.add(x)); mv.forEach(([g, at])=>g.position(at)); unswap(sw); } }; }
    if(against){ if(side==='T') n.y(n.y()+(R.y+inset-b.y)); else if(side==='B') n.y(n.y()+(R.y+R.h-inset-(b.y+b.h)));
      else if(side==='L') n.x(n.x()+(R.x+inset-b.x)); else n.x(n.x()+(R.x+R.w-inset-(b.x+b.w))); }
    b=boxOfN(n);                                                                           // and along its wall, inside the room
    if(H){ if(b.x<R.x+inset) n.x(n.x()+R.x+inset-b.x); else if(b.x+b.w>R.x+R.w-inset) n.x(n.x()-(b.x+b.w-(R.x+R.w-inset))); }
    else { if(b.y<R.y+inset) n.y(n.y()+R.y+inset-b.y); else if(b.y+b.h>R.y+R.h-inset) n.y(n.y()-(b.y+b.h-(R.y+R.h-inset))); }
    b=boxOfN(n);
    // what it moves and sets aside is kept, so the swap can be undone when the piece does not fit (fitsHere, below)
    const out=[], moved=[], aside=[], gap=2, mid=H ? b.x+b.w/2 : b.y+b.h/2, half=(H ? b.w : b.h)/2;
    if(kind==='bed') layer.find('.modular').filter(g=>roomOf(g)===room && ((defOf(g)||{}).hl||{}).role==='bedside').forEach(g=>{
      const c=boxOfN(g), at=H ? c.x+c.w/2 : c.y+c.h/2, sg=at<mid ? -1 : 1, w=H ? c.w : c.h, to=mid+sg*(half+gap+w/2);
      moved.push([g, { x:g.x(), y:g.y() }]); if(H) g.x(g.x()+to-at); else g.y(g.y()+to-at);
      if(roomOf(g)!==room || hits(g, layer.find('.modular').concat(layer.find('.sku')).filter(x=>x!==g && standing(x) && x.getAttr('skuId')!=='plantTall'))){ out.push('a bedside'); aside.push(g); g.remove(); } });
    if(layer.find('.sku').some(x=>x!==n && roomOf(x)===room && standing(x) && hits(x, [n]) && keeps(x))){ moved.forEach(([g, at])=>g.position(at)); aside.forEach(x=>layer.add(x)); return blocked; }
    const sw=[]; tableOut(moved, sw);
    layer.find('.sku').filter(x=>x!==n && roomOf(x)===room && standing(x) && hits(x, [n])).forEach(x=>{ out.push(((SKUS[x.getAttr('skuId')]||{}).name||'a piece').toLowerCase()); aside.push(x); x.remove(); });
    return { out, moved, aside,
      commit:()=>{ aside.forEach(x=>x.destroy()); sw.forEach(t=>t.old.destroy()); if(out.length || sw.length) note(`${label(room)}: the ${((SKUS[n.getAttr('skuId')]||{}).name||kind).replace(/,.*$/, '')} they said yes to is bigger than the one it replaced${tableNote([], sw)}${out.length ? `${sw.length ? ', and' : ':'} ${out.join(' and ')} came out to make room` : ''}.`); },
      undo:()=>{ aside.forEach(x=>layer.add(x)); moved.forEach(([g, at])=>g.position(at)); unswap(sw); } };
  }
  // a piece they said yes to fits where it is laid: inside its room (or the open space it is part of), standing in nothing,
  // out of the doors' swings, and shutting no one out (21 Oct 2026: a premium brief's 6-seater dining set, L-sofa and king
  // bed laid in a compact 2 BHK ran past its walls and narrowed its ways). A reason it does not, or ''
  function fitsHere(n, room, before){
    // inside the room's own parts (rooms of its name), as the design check reads it (js/rules.js fit.inside)
    // (a living or dining room: every part of its open space, PD 22 Oct 2026)
    const b=boxOfN(n), rs=window.SCSpace ? SCSpace.of(room) : rooms().filter(r=>r===room || label(r)===label(room)), t=0.25*FTpx();
    const inside=(x,y)=>rs.some(r=>x>=r.x()-1 && x<=r.x()+r.width()+1 && y>=r.y()-1 && y<=r.y()+r.height()+1);
    if(![[b.x+t,b.y+t],[b.x+b.w-t,b.y+t],[b.x+t,b.y+b.h-t],[b.x+b.w-t,b.y+b.h-t]].every(([x,y])=>inside(x,y))) return 'it runs past the walls';
    if(hits(n, layer.find('.modular').concat(layer.find('.sku')).filter(x=>x!==n && standing(x)))) return 'it stands in another piece';
    const sw=window.SpaceRules && (SpaceRules.inSwing || SpaceRules._inSwing);
    if(sw && rs.some(r=>(r.openings||[]).some(o=>sw(b, r, o)))) return 'it stands in a door\'s swing';
    if(SR('atDoor', n)) return 'it stands in front of the main door, or in the way in from the foyer';
    if(SR('inBedWay', n)) return 'it stands in the floor round a bed';                 // beds keep walking room all round (PD, 22 Oct 2026)
    if(typeof isBedSku==='function' && isBedSku(n.getAttr('skuId')) && window.SpaceRules && SpaceRules.fitBed && !SpaceRules.fitBed(room, n)) return 'it leaves under 2 ft of floor beside it or at its foot';
    if(SR('blocksBed', n)) return 'it shuts the way from the door to a bed';
    const now=window.SpaceRules && SpaceRules.unreached ? SpaceRules.unreached() : []; if(now.some(x=>!before.includes(x))) return `it narrows the way to ${now.filter(x=>!before.includes(x)).join(', ')}`;
    return '';
  }
  /* ---------------- the photos they said yes to ---------------- */
  /* ---------------- the living room as one set ---------------- */
  // PD, 21 Nov 2026, on Aston Park E7: "The sofa is the same beige two-seater or three-seater and the orange or brown one-seater.
  // Despite having made so many sofa variations, none of that ever comes up ... choose themes for the living room ... match it
  // with the sofa fabric, which needs to feel uniform ... The table also needs to match with the rest of the room from a fabric
  // and a finish material standpoint." Once the living and dining are laid, a themed home's sofa, easy chair, centre table
  // and dining set are swapped for one set from SKU Creator V2's catalogue, each about the size the rules laid (so nothing
  // moves): the sofa one of the designs in that size in a fabric of the theme's (js/living_themes.js living.fabrics), the
  // design and fabric varied home to home; the easy chair that design's one-seater in the same fabric; the centre table and
  // the dining set the nearest in finish to the theme's wood and in a top it takes, varied among the closest. A piece the
  // visitor said yes to in a photo stays (signals.ownLiked).
  // the sitting on the TV's line, once the TV wall is laid (PD, 22 Nov 2026, Eaton Park A2a: "the centre table and the sofa
  // should align with the TV unit that is there in the corner. It's okay to not have any walking space on that side because
  // it's next to a sliding window ... this also leaves more walking space on the other side of the room"): the sofa that
  // faces each TV, with what stands between it and the TV (its centre table, an easy chair, a side table) and the rug under
  // them, moved along the TV wall until the sofa's middle meets the TV's; as far as stays inside the space, clear of every
  // other piece and of the ways through the home (the main door, the ways out, the walkways' widths), else as near as does
  // a feature wall over the whole wall (PD, 22 Nov 2026: "This is the same board of the same room ... If there is one uniform
  // board, the entire team needs to be on the complete board"): where a space is drawn in parts, a part's paper or accent
  // paint goes on every other part of the space whose wall runs on in the same line from it, so one wall is one finish end
  // to end (the part's own accent first, else its second feature; a part with both on other walls keeps its own)
  function wholeWall(){
    if(typeof layer==='undefined' || !window.SCSpace) return 0; const F=FTpx(), tol=0.25*F;
    const line=(r, side)=>{ const x=r.x(), y=r.y(), w=r.width(), h=r.height();
      return side==='T' ? { at:y, a:x, b:x+w } : side==='B' ? { at:y+h, a:x, b:x+w } : side==='L' ? { at:x, a:y, b:y+h } : side==='R' ? { at:x+w, a:y, b:y+h } : null; };
    let n=0, more=true;
    for(let pass=0; more && pass<6; pass++){ more=false;
      layer.find('.room').forEach(r=>{ ['accent', 'accent2'].forEach(k=>{ const f=r.getAttr(k); if(!f || !f.side) return; const L=line(r, f.side); if(!L) return;
        // (a part of the same room: the living space's living and dining parts, or one named as it is; never an open kitchen or passage)
        // (a room's parts named alike, "M. Bedroom" and "M. Bedroom (2)", count when they touch, open to each other or not)
        const base=q=>(q.getAttr('roomLabel')||'').replace(/\s*\(\d+\)$/, ''), touch=q=>q.x()<=r.x()+r.width()+tol && r.x()<=q.x()+q.width()+tol && q.y()<=r.y()+r.height()+tol && r.y()<=q.y()+q.height()+tol;
        const parts=[...new Set([...SCSpace.of(r), ...layer.find('.room').filter(q=>base(q) && base(q)===base(r) && touch(q))])];
        parts.filter(p=>p!==r && ((SCSpace.isLiving(r) && SCSpace.isLiving(p)) || base(p)===base(r))).forEach(p=>{ const M=line(p, f.side); if(!M || Math.abs(M.at-L.at)>tol || M.a>L.b+tol || M.b<L.a-tol) return;
          const a=p.getAttr('accent'), b=p.getAttr('accent2'), same=x=>x && x.side===f.side;
          // the same wall in another finish in the other part (a bedroom's strip given a feature wall of its own): the bigger
          // part's finish goes along it
          const big=q=>q.width()*q.height(), other=same(a) ? 'accent' : same(b) ? 'accent2' : null;
          if(other){ const o=p.getAttr(other); if(o.col===f.col && o.hl===f.hl && !!o.wallpaper===!!f.wallpaper) return;
            if(big(r)>big(p)){ p.setAttr(other, Object.assign({}, f, { along:true })); n++; more=true; } return; }
          const copy=Object.assign({}, f, { along:true });
          if(!a){ p.setAttr('accent', copy); n++; more=true; } else if(!b){ p.setAttr('accent2', copy); n++; more=true; } }); }); }); }
    return n;
  }
  // every easy chair in a living space turned to the centre table it sits with (else the sofa), once the sitting is laid,
  // swapped and moved onto the TV's line (PD, 23 Nov 2026, Avalon Park G2: "the single seat is facing the other direction for
  // some reason"): HomeLane's furniture faces +Z, and the chair kept the rotation it was laid with before the table it was
  // turned to was swapped for the theme's and the sitting moved
  // each bedroom's bedsides in one finish with the room (PD, 23 Nov 2026: "the side tables that we are placing in the bedroom
  // they are all following the same standard finish ... we should adhere to, ideally, the bed, or, if it's not the bed ...
  // the wardrobes. Just keep it uniform in the room"): the bed's wood where it names one, else the room's wardrobe shutters
  function bedsidesMatch(){
    if(typeof layer==='undefined') return; const WOOD={ walnut:'laminate-dark-walnut', classic_planked_walnut:'laminate-dark-walnut', sheesham:'laminate-warm-teak', teak:'laminate-warm-teak', oak:'laminate-natural-oak', black:'cfs-lf-su-rt-1177' };
    const role=g=>(((defOf(g)||{}).hl||{}).role||''), did=[];
    rooms().filter(r=>rtype(r)==='bed').forEach(r=>{
      const sides=layer.find('.modular').filter(g=>roomOf(g)===r && role(g)==='bedside'); if(!sides.length) return;
      const bed=layer.find('.sku').find(n=>roomOf(n)===r && isBedSku(n.getAttr('skuId'))), p=bed ? (((typeof SKU_META!=='undefined' && SKU_META[bed.getAttr('skuId')])||{}).hl||{}).params||{} : {};
      const code=WOOD[String(p.wood||'').toLowerCase()] || WOOD[String(p.finish||'').toLowerCase()];
      if(code && window.SCFinishes && SCFinishes.paint){ const res=SCFinishes.paint(code, 'selected', { quiet:true, units:sides }); if(res && res.count){ did.push(`${label(r)} the bed's ${String(p.wood||p.finish).replace(/_/g, ' ')}`); return; } }
      const ward=layer.find('.modular').find(g=>roomOf(g)===r && /^wardrobe/.test(role(g)) && !/Filler|Loft|loft|Panel/.test(role(g)) && g.getAttr('finish'));
      if(!ward) return; const fin=ward.getAttr('finish');
      sides.forEach(g=>{ g.setAttr('finish', fin); redrawModule(g); repriceModule(g); }); did.push(`${label(r)} the wardrobe's shutters`); });
    if(did.length) note(`Bedsides in one finish with their room: ${did.join(', ')}.`);
  }
  function faceSitting(){
    if(typeof layer==='undefined') return; const meta=n=>((typeof SKU_META!=='undefined' && SKU_META[n.getAttr('skuId')])||{}).hl||{}, txt=n=>(n.getAttr('skuId')||'')+' '+((SKUS[n.getAttr('skuId')]||{}).name||'')+' '+(meta(n).category||'')+' '+(meta(n).name||'');
    const inLiving=n=>{ const r=roomOf(n); return r && ['living','dining'].includes(rtype(r)); };
    const pieces=layer.find('.sku').filter(n=>!n.getAttr('prop') && inLiving(n));
    const chairs=pieces.filter(n=>/accent ?chair|lounge|arm ?chair|one[- ]seater|1 seater|\b1s\b|easy chair|barrel/i.test(txt(n)) && !/dining|office|study|\bbar\b|desk/i.test(txt(n)) && (!isSofaN(n) || /one[- ]seater|1 seater/i.test(txt(n))));   // (a sofa with a lounger is a sofa)
    const tables=pieces.filter(n=>/coffee|centre table|center table|LF-CT-/i.test(txt(n))), sofas=pieces.filter(n=>isSofaN(n));
    chairs.forEach(n=>{ const sp=window.SCSpace ? SCSpace.of(roomOf(n)) : [roomOf(n)], near=list=>list.filter(t=>sp.includes(roomOf(t))).sort((p,q)=>Math.hypot(p.x()-n.x(), p.y()-n.y())-Math.hypot(q.x()-n.x(), q.y()-n.y()))[0];
      const t=near(tables) || near(sofas); if(!t) return;
      const r=Math.atan2(-(t.x()-n.x()), t.y()-n.y())*180/Math.PI; n.rotation(((Math.round(r/90)*90)%360+360)%360); });
  }
  function sitOnTv(){
    if(typeof layer==='undefined') return; const F=FTpx();
    const isSofa=n=>/sofa|sectional/i.test((n.getAttr('skuId')||'')+' '+((SKUS[n.getAttr('skuId')]||{}).name||'')) && !/bed/i.test(n.getAttr('skuId')||'');
    const tvs=layer.find('.sku').filter(t=>!t.getAttr('prop') && /^(tv|hlf_tv)/.test(t.getAttr('skuId')||'') && roomOf(t) && ['living','dining'].includes(rtype(roomOf(t))) && INTO[sideOf(t)]);
    const used=new Set();
    tvs.forEach(tv=>{
      const room=roomOf(tv), s=sideOf(tv), [dx, dy]=INTO[s], alongX=(s==='T'||s==='B'), space=window.SCSpace ? SCSpace.of(room) : [room];
      const inSpace=n=>space.includes(roomOf(n)), mid=b=>({ x:b.x+b.w/2, y:b.y+b.h/2 }), t=mid(boxOfN(tv));
      const ahead=p=>(p.x-t.x)*dx+(p.y-t.y)*dy, lat=p=>alongX ? p.x-t.x : p.y-t.y;
      const sofa=layer.find('.sku').filter(n=>!n.getAttr('prop') && !used.has(n) && inSpace(n) && isSofa(n)).filter(n=>{ const b=boxOfN(n); return (alongX ? b.w>=b.h : b.h>=b.w) && ahead(mid(b))>2*F && Math.abs(lat(mid(b)))<6*F; })
        .sort((a, b)=>Math.abs(lat(mid(boxOfN(a))))-Math.abs(lat(mid(boxOfN(b)))))[0];
      if(!sofa) return; used.add(sofa);
      const sb=boxOfN(sofa), off=-lat(mid(sb)); if(Math.abs(off)<2/12*F) return;
      const half=(alongX ? sb.w : sb.h)/2, back=ahead(mid(sb))+(alongX ? sb.h : sb.w)/2;
      // what goes with it: standing pieces between its back and the TV, beside it no further than 3.5 ft past its ends (never
      // the dining set, the TV, a staircase or the cabinetry), and the props on the floor under them (the rug)
      const near=layer.find('.sku').filter(n=>n!==sofa && n!==tv && inSpace(n) && !n.getAttr('prop') && standing(n) && !n.getAttr('stair') && !isDin(n) && !/^(tv|hlf_tv)/i.test(n.getAttr('skuId')||'')).filter(n=>{ const p=mid(boxOfN(n)); return ahead(p)>1*F && ahead(p)<=back && Math.abs(lat(p)-lat(mid(sb)))<=half+3.5*F; });
      const grp=[sofa, ...near], gb=grp.map(boxOfN), box={ x:Math.min(...gb.map(b=>b.x)), y:Math.min(...gb.map(b=>b.y)) }; box.w=Math.max(...gb.map(b=>b.x+b.w))-box.x; box.h=Math.max(...gb.map(b=>b.y+b.h))-box.y;
      const props=layer.find('.sku').filter(n=>n.getAttr('prop') && !n.getAttr('stair') && !((n.getAttr('mountFt')||0)>0.5) && inSpace(n)).filter(n=>{ const p=mid(boxOfN(n)); return p.x>box.x && p.x<box.x+box.w && p.y>box.y && p.y<box.y+box.h; });
      const moving=[...grp, ...props], at=moving.map(n=>({ x:n.x(), y:n.y() })), others=layer.find('.modular').concat(layer.find('.sku')).filter(o=>!moving.includes(o) && standing(o));
      const before=SR('levels'), put=k=>moving.forEach((n, i)=>n.position(alongX ? { x:at[i].x+k, y:at[i].y } : { x:at[i].x, y:at[i].y+k }));
      const ok=()=>grp.every(n=>space.some(r=>insideRoom(n, r)) && !hits(n, others) && !SR('inTheWay', n, before));
      for(const f of [1, 0.75, 0.5, 0.25]){ put(off*f); if(ok()){ note(`${label(room)}: the sofa${near.length ? ' and what stands with it' : ''} moved ${(Math.abs(off*f)/F).toFixed(1)} ft along to ${f===1 ? 'face the middle of the TV' : 'stand nearer the middle of the TV'}, the walkway kept on the other side.`); return; } }
      put(0);
    });
  }
  function livingSet(s){
    if(!s.theme || !window.SCLivingThemes || !SCLivingThemes.theme) return; const t=SCLivingThemes.theme(s.theme), L=t && t.living; if(!L || typeof SKUS==='undefined') return;
    const F=(cat.furniture||[]).filter(f=>!f.closed && f.live!==false && SKUS[f.id]);
    const rgb=h=>{ const n=parseInt(String(h||'#808080').replace('#',''), 16); return [n>>16&255, n>>8&255, n&255]; }, dist=(a,b)=>Math.sqrt(rgb(a).reduce((t,v,i)=>t+(v-rgb(b)[i])**2, 0));
    const themePieces=new Set([window.SC_THEME_SOFA ? SC_THEME_SOFA(t) : t.sofa, t.sofa, t.coffee, t.chair, ...Object.values(t.dining||{})].filter(Boolean));
    const own=c=>Array.isArray(s.ownLiked) ? s.ownLiked.includes(c) : ((s.liked||[]).includes(c) && !themePieces.has(c));
    const living=rooms().filter(r=>['living','dining'].includes(rtype(r))); if(!living.length) return;
    const salt=`${s.theme}|${living.map(r=>Math.round(r.width())+'x'+Math.round(r.height())).join('|')}|${(typeof currentCustomer!=='undefined' && currentCustomer && (currentCustomer.id||currentCustomer.persona))||''}`;
    const hash=k=>{ let h=2166136261; for(const c of salt+'|'+k) h=Math.imul(h^c.charCodeAt(0), 16777619); return h>>>0; };
    const metaOf=n=>((typeof SKU_META!=='undefined' && SKU_META[n.getAttr('skuId')])||{}).hl||null;
    const kindOf=f=>{ const c=String(f.category||''), n=String(f.name||'')+' '+String(f.code||'');
      return /sofas/.test(c) ? (/ottoman|lounger|sectional|recliner|cum bed|bench/i.test(n+' '+((f.line||{}).config||'')) ? null : 'sofa')
        : /chairs/.test(c) ? (/office|study|desk|bar|dining|rock/i.test(n) ? null : 'chair')
        : /coffee-tables/.test(c) ? (/console|sideboard|side table|LF-ST-|LF-CON-/i.test(n) ? null : 'coffee')
        : /dining-tables/.test(c) ? (/table only|cafe|LF-RT-/i.test(n) ? null : 'dining') : null; };
    const seats=f=>+(((f.line||{}).config||'').match(/^(\d)s$/)||[])[1] || +((String(f.name||'').match(/(\d)[ -]seater/i)||[])[1]) || 0;
    const WOOD={ walnut:'#5f4233', oak:'#c49a6c', teak:'#85593a', black:'#222222', hazel:'#9a6b45' };
    const tone=f=>{ const p=f.params||{}; if(/^#[0-9a-f]{6}$/i.test(p.top||'') && (p.top_kind||'wood')==='wood') return p.top; if(/^#[0-9a-f]{6}$/i.test(p.base||'')) return p.base;
      const w=String(p.wood||'')+' '+String(f.name||''), k=Object.keys(WOOD).find(x=>new RegExp(x, 'i').test(w)); return k ? WOOD[k] : null; };
    const topOf=f=>{ const p=f.params||{}, n=String(f.name||''); return p.top_kind==='painted' ? 'wood' : p.top_kind || (/marble/i.test(n) ? 'marble' : /glass/i.test(n) ? 'glass' : /stone|travertine|onyx/i.test(n) ? 'stone' : 'wood'); };
    const nodes=layer.find('.sku').filter(n=>!n.getAttr('prop') && living.includes(roomOf(n)) && metaOf(n));
    const swap=(n, f)=>{ if(!f || f.id===n.getAttr('skuId')) return false; const at=n.position(), rot=n.rotation(), acc=n.getAttr('accepted'), mount=n.getAttr('mountFt');
      addSku(f.id, !!acc); const g=layer.find('.sku').slice(-1)[0]; if(!g || g.getAttr('skuId')!==f.id) return false;
      g.position(at); g.rotation(rot); if(mount) g.setAttr('mountFt', mount); n.destroy(); return true; };
    // never deeper than the piece the rules laid by more than a little (the floor kept in front of the TV and round the sofa
    // was planned for it: design case 16, a larger centre table stood in front of Lakeside's TV)
    const fits=(f, m, slack)=>(f.w_mm||0)<=(m.w_mm||0)+slack && (f.d_mm||0)<=(m.d_mm||0)+Math.min(slack, 50);
    const did=[]; let sofa=null;
    // the sofa: a design in the size laid, in one of the theme's fabrics
    // on Catalogue V3 the sofa and the easy chair are V3's, as the rules laid them (PD, 15 Dec 2026: js/v3_sofas.js)
    if(!(window.SCV3Sofas && SCV3Sofas.on)) nodes.filter(n=>kindOf(metaOf(n))==='sofa' && !own(metaOf(n).code)).slice(0, 1).forEach(n=>{ const m=metaOf(n), k=seats(m) || 3;
      const c=F.filter(f=>kindOf(f)==='sofa' && f.line && f.fabric && f.line.config===k+'s' && L.fabrics.includes(f.fabric.id) && fits(f, m, 100)); if(!c.length) return;
      const designs=[...new Set(c.map(f=>f.line.design))].sort(), d=designs[hash('sofa')%designs.length], fs=c.filter(f=>f.line.design===d).sort((a,b)=>a.code.localeCompare(b.code));
      const pick=fs[hash('fabric')%fs.length]; if(swap(n, pick)){ sofa=pick; did.push(`a ${(pick.line.name||d).replace(/_/g, ' ')} ${k}-seater sofa in ${pick.fabric.name}`); } });
    // the easy chair: the sofa's own one-seater in its fabric
    if(sofa) nodes.filter(n=>n.getParent() && kindOf(metaOf(n))==='chair' && !own(metaOf(n).code)).forEach(n=>{ const m=metaOf(n);
      // its own one-seater, else another design's in the same fabric, else the easy chair nearest the sofa's colour
      const one=x=>x.line && x.fabric && x.line.config==='1s' && x.fabric.id===sofa.fabric.id && fits(x, m, 200);
      const f=F.find(x=>one(x) && x.line.design===sofa.line.design) || F.filter(one).sort((a,b)=>a.code.localeCompare(b.code))[0]
        || F.filter(x=>kindOf(x)==='chair' && fits(x, m, 200) && /^#[0-9a-f]{6}$/i.test((x.params||{}).fabric||'')).sort((a,b)=>dist(a.params.fabric, sofa.fabric.hex)-dist(b.params.fabric, sofa.fabric.hex))[0];
      if(f && swap(n, f)){ did.push(f.fabric && f.fabric.id===sofa.fabric.id ? `a one-seater in the same fabric` : `an easy chair near the sofa's colour`);
        } });
    // the centre table and the dining set: nearest the theme's wood, in a top it takes, varied among the closest three
    const near=(kind, n, more)=>{ const m=metaOf(n), a=(m.w_mm||1)*(m.d_mm||1);
      const c=F.filter(f=>kindOf(f)===kind && (more ? more(f, m) : true) && (f.w_mm||0)*(f.d_mm||0)>=0.6*a && fits(f, m, 0) && tone(f))
        .map(f=>({ f, sc:dist(tone(f), L.wood)+(L.tops.includes(topOf(f)) ? 0 : 90) })).sort((x,y)=>x.sc-y.sc || x.f.code.localeCompare(y.f.code)).slice(0, 3);
      return c.length ? c[hash(kind)%c.length].f : null; };
    nodes.filter(n=>n.getParent() && kindOf(metaOf(n))==='coffee' && !own(metaOf(n).code)).slice(0, 1).forEach(n=>{ const f=near('coffee', n), was=n.getAttr('skuId'); if(!f || !swap(n, f)) return;
      // never on the floor kept in front of the TV (23 Nov 2026: Lakeside's theme table, larger than the one laid, stood 2.2 ft from the TV unit)
      const g=layer.find('.sku').filter(x=>x.getAttr('skuId')===f.id).slice(-1)[0]; if(g && !offTvFloor(g)){ swap(g, { id:was }); return; }
      did.push(`a ${String(f.name).replace(/\s*(by|-)\s+[A-Z][^,]*$/, '').toLowerCase()}`); });
    // the dining set: any of the catalogue's sets for as many, up to 200 mm larger than the one the rules laid where the floor
    // takes it (clear of every piece and of the ways through the home), the five nearest the theme's wood and tops, varied
    // home to home, always a set with its chairs (PD, 22 Nov 2026: "the dining table is very standard ... the same thing that's getting put everywhere":
    // held to the laid set's size, a 6-seater could only be Durian's Kensington)
    nodes.filter(n=>n.getParent() && kindOf(metaOf(n))==='dining' && !own(metaOf(n).code)).slice(0, 1).forEach(n=>{ const m=metaOf(n), a=(m.w_mm||1)*(m.d_mm||1);
      const setOf=f=>/\bset\b|\bkit\b/i.test(String(f.name||'')) || /^LF-DIN-/.test(String(f.code||''));   // a set with its chairs, never a table alone
      const c=F.filter(f=>kindOf(f)==='dining' && setOf(f) && (!seats(m) || seats(f)===seats(m)) && (f.w_mm||0)*(f.d_mm||0)>=0.5*a && fits(f, m, 200) && (f.d_mm||0)<=(m.d_mm||0)+200)
        .map(f=>({ f, sc:dist(tone(f)||'#7a5a40', L.wood)+(L.tops.includes(topOf(f)) ? 0 : 60) })).sort((x,y)=>x.sc-y.sc || x.f.code.localeCompare(y.f.code)).slice(0, 5).map(x=>x.f);
      if(!c.length) return; const k=hash('dining')%c.length, order=[...c.slice(k), ...c.slice(0, k)], before=SR('levels'), at=n.position(), rot=n.rotation(), acc=n.getAttr('accepted'), room=roomOf(n);
      for(const f of order){ if(f.id===n.getAttr('skuId')) return;
        addSku(f.id, !!acc); const g=layer.find('.sku').slice(-1)[0]; if(!g || g.getAttr('skuId')!==f.id) continue;
        g.position(at); g.rotation(rot); const others=layer.find('.modular').concat(layer.find('.sku')).filter(o=>o!==n && o!==g && standing(o));
        const space=window.SCSpace ? SCSpace.of(room) : [room];
        // where the laid set stood, else the nearest spot up to 2 ft from it, half a foot at a time (PD, 11 Dec 2026: a set
        // centred in its bay, its larger 6-seater a foot off the main door's floor at Aston Park's E3a)
        const steps=[[0, 0]]; for(let r=0.5; r<=2; r+=0.5) for(const [ux, uy] of [[1,0],[-1,0],[0,1],[0,-1],[1,1],[1,-1],[-1,1],[-1,-1]]) steps.push([ux*r, uy*r]);
        const stands=()=>space.some(r=>insideRoom(g, r)) && !hits(g, others) && !SR('inTheWay', g, before);
        const ok=steps.find(([dx, dy])=>{ g.position({ x:at.x+dx*FTpx(), y:at.y+dy*FTpx() }); return stands(); });
        if(ok){ n.destroy(); did.push(`a ${String(f.name).replace(/\s*(by|-)\s+[A-Z][^,]*$/, '').toLowerCase()}${ok[0] || ok[1] ? `, ${Math.hypot(ok[0], ok[1]).toFixed(1)} ft from where the rules laid the set, clear of the ways` : ''}`); return; }
        g.destroy(); } });
    if(did.length) note(`Living: one set in the ${t.name} colours: ${did.join(', ')}.`);
  }
  function liked(s){
    let codes=s.liked||[]; if(!codes.length || typeof SKU_META==='undefined') return;
    // a TV wall they said yes to first: its own TV and lights are then not laid again
    codes.filter(c=>(presetOf(c)||{}).role==='tvWall').slice(0, 1).forEach(c=>{ const r=HL_TV_WALL_PRESET(c, null, true); if(r) codes=codes.filter(x=>x!==c && !r.codes.includes(x)); });
    // a foyer unit they said yes to: fitted to the foyer, in place of its shoe rack
    codes.filter(c=>(presetOf(c)||{}).role==='foyer').slice(0, 1).forEach(c=>{ HL_FOYER_PRESET(c, null); codes=codes.filter(x=>x!==c); });
    // on Catalogue V3 the theme's own sofa and easy chair (filled in by the theme, not said yes to) give way to V3's (PD, 15 Dec
    // 2026: js/v3_sofas.js): a sofa or a chair the customer said yes to themselves still takes its place
    if(window.SCV3Sofas && SCV3Sofas.on){ const fill=new Set(((s.themeFill||{}).liked)||[]), fc=new Map((cat.furniture||[]).map(f=>[f.code, f]));
      const seat=c=>{ const f=fc.get(c); return /sofa|chair/i.test(String((f||{}).category||'')+' '+c) && !/office|study|desk|bar|dining/i.test(String((f||{}).name||'')); };
      const v3=new Set(SCV3Sofas.list().map(x=>x.code));
      codes=codes.filter(c=>!(fill.has(c) && seat(c) && !v3.has(c))); }
    const byCode=new Map((cat.furniture||[]).map(f=>[f.code, f])), ROLE=window.HL_FURNITURE_IDS||{}, done=[];
    // a V1 HomeLane sofa they said yes to (HL-SOFA-*), closed on SKU Creator V2's catalogue, as V2 has it: the same line and
    // size (v2_line), in the fabric nearest the brief's living colour (its rug, else its living curtains), never a near-white
    // one (PD, 15 Oct 2026); with no colour, one fabric picked by the brief. Without this every brief's sofa was dropped and
    // the default sofa (one line, one fabric) stood in every home (15 Nov 2026). Beds do the same in js/hl_reveal.js HL_V2_BED
    codes=codes.map(c=>{ const f=byCode.get(c); if(!f || !f.closed || !f.v2_line) return c;
      const all=(cat.furniture||[]).filter(x=>x.source==='v2' && !x.closed && x.line && x.line.design===f.v2_line.design && x.line.config===f.v2_line.config && x.fabric && typeof SKUS!=='undefined' && SKUS[x.id]);
      const rgb=h=>{ const n=parseInt(String(h||'#808080').replace('#',''), 16); return [n>>16&255, n>>8&255, n&255]; }, lum=h=>{ const [r,g,b]=rgb(h); return (0.2126*r+0.7152*g+0.0722*b)/255; };
      const floral=/floral|flower|botanical/i.test((s.stylePrefs||[]).join(' ')), pool=all.filter(x=>lum(x.fabric.hex)<0.82 && (floral || !/floral/i.test(x.fabric.name||''))).sort((a,b)=>String(a.code).localeCompare(String(b.code)));
      if(!pool.length) return c;
      const D=s.decor||{}, col=[(D.rug||{}).living, ((D.curtainLook||{}).living||{}).colour].find(h=>/^#[0-9a-f]{6}$/i.test(String(h||'')));
      let pick;
      if(col){ const t=rgb(col), d=x=>rgb(x.fabric.hex).reduce((a,v,i)=>a+(v-t[i])**2, 0); pick=pool.slice().sort((a,b)=>d(a)-d(b))[0]; }
      else { let h=2166136261; for(const ch of String((typeof currentCustomer!=='undefined' && currentCustomer && (currentCustomer.persona||currentCustomer.id)) || c)) h=Math.imul(h^ch.charCodeAt(0), 16777619); pick=pool[(h>>>0)%pool.length]; }
      byCode.set(pick.code, pick); return pick.code; });
    // a dining set by its category first: a set with a bench (LF-DIN-4-MARBLE-BENCH) read as an ottoman, found no ottoman to
    // take the place of, and was laid as a second dining set beside the rules' (PD, 14 Nov 2026: "There are two round tables
    // in the living room")
    // a side table is a side table, though it is filed with the coffee tables (LF-ST-MARBLE): a centre table they said yes to
    // took the place of the side table the rules lay at the sofa's end where there is no floor in front of it, and stood
    // beside the sofa (PD, 14 Nov 2026: "The centre table is also sitting on the side of the sofa instead of in front of it")
    const kindOf=c=>/dining-tables/.test(c) ? 'dining' : /con-|console|sideboard/.test(c) ? 'console' : /ott-|ottoman|pouf|bench/.test(c) ? 'ottoman' : /sofa/.test(c) ? 'sofa' : /bed/.test(c) ? 'bed' : /(^|\s)lf-st-|side[- ]table/.test(c) ? 'side' : /coffee/.test(c) ? 'coffee' : /dining/.test(c) ? 'dining' : /chair/.test(c) ? 'chair' : /mandir/.test(c) ? 'mandir' : 'other';
    const pieceKind=n=>{ const m=SKU_META[n.getAttr('skuId')]; return m && m.hl ? kindOf(String(m.hl.category||'')+' '+String(m.hl.code||'').toLowerCase()) : null; };
    const used=new Set();
    // beds go room by room: a king to the biggest bedroom it fits (KING_ROOM, js/hl_reveal.js bedIdFor), queens to the
    // other bedrooms biggest first; a child's room (named so, or the one with the study) keeps its own
    const bedRooms=rooms().filter(r=>rtype(r)==='bed').sort((a,b)=>b.width()*b.height()-a.width()*a.height());
    // a child's room: named so, or its wardrobes in a children's style (a study table is in many grown-ups' rooms too)
    // (never the master bedroom, nor the only bedroom: a kids-style wardrobe there is a grown-up's look)
    const kidRoom=r=>r!==masterRoom() && bedRooms.length>1 && (/kid|child|toddler|nursery/i.test(label(r)) || inRoom(r, (h, g)=>window.HL_IS_WARDROBE(h) && /kid|child/i.test(String(g.getAttr('finish')||''))).length>0);
    const bedIn=r=>layer.find('.sku').find(n=>!used.has(n) && roomOf(n)===r && pieceKind(n)==='bed');
    const king=f=>/-K$|king/i.test(f.code+' '+f.name);
    const bedTarget=f=>{ const free=bedRooms.filter(r=>bedIn(r));
      const r=king(f) ? (free.find(r=>!window.HL_BED_KIND || HL_BED_KIND(r)==='king') || free[0]) : (free.find(r=>!kidRoom(r)) || null);
      return r ? bedIn(r) : null; };
    const kingFirst=c=>{ const f=byCode.get(c); return f && /bed/.test(String(f.category||'')) ? (/-K$|king/i.test(f.code+' '+f.name) ? 0 : 1) : 2; };
    const chairLast=c=>/OFFICE/.test(c) ? 1 : 0;                                            // a desk before its chair
    codes.slice().sort((a,b)=>kingFirst(a)-kingFirst(b) || chairLast(a)-chairLast(b)).forEach(code=>{
      const f=byCode.get(code); if(!f || f.closed) return;
      const id=ROLE[f.role] || f.id; if(typeof SKUS==='undefined' || !SKUS[id]) return;
      const kind=kindOf(String(f.category||'')+' '+String(f.code||'').toLowerCase()), tvLike=/^HL-TV|LF-TV/.test(code);
      // a work chair at the study desk, a standing desk where there is none, a mandir against the living's longest wall
      if(/OFFICE|DESK|MANDIR|HTW/.test(code) || kind==='mandir'){
        // the study table, else a desk they said yes to (laid first, below): a work chair goes at it (21 Oct 2026: with no study
        // table a liked standing desk and chair were both laid at one free place, in each other)
        const st=layer.find('.modular').find(g=>((defOf(g)||{}).hl||{}).role==='study') || (/OFFICE/.test(code) ? layer.find('.sku').find(n=>!n.getAttr('prop') && /desk/i.test(String(n.getAttr('skuId'))+' '+String((SKUS[n.getAttr('skuId')]||{}).name||''))) : null);
        if(/DESK/.test(code) && st) return;                                              // the study table is the desk
        let n=null;
        if(/OFFICE/.test(code) && st){ addSku(id, true); n=layer.find('.sku').slice(-1)[0]; const r=st.rotation()*Math.PI/180, off=2.0*FTpx();
          n.position({ x:st.x()-Math.sin(r)*off, y:st.y()+Math.cos(r)*off }); n.rotation(st.rotation()+180); clearChair(n, st); }
        else { const room=rooms().filter(r=>rtype(r)===(/MANDIR|HTW/.test(code) || kind==='mandir' ? 'living' : 'bed')).sort((a,b)=>b.width()*b.height()-a.width()*a.height())[0];
          if(room && typeof placeSkuSafe==='function') n=placeSkuSafe(id, room, 0.5, 0.12, 0, furnitureKeepouts(), true); if(n) n.setAttr('accepted', true); }
        if(n){ used.add(n); done.push(f.name); } return;
      }
      const old=kind==='bed' && !tvLike ? bedTarget(f) : layer.find('.sku').filter(n=>!used.has(n) && !n.getAttr('prop') && (tvLike ? /^(tv|hlf_tv)/.test(n.getAttr('skuId')||'') : pieceKind(n)===kind))
        .sort((x,y)=>((y.getAttr('wft')||0)*(y.getAttr('dft')||0))-((x.getAttr('wft')||0)*(x.getAttr('dft')||0)))[0];
      if(kind==='bed' && !old) return;                                                   // no bedroom left for it
      // a centre table only in front of the sofa, where the rules laid one: with no floor there, it is a choice, never laid
      // wherever there is room
      if(kind==='coffee' && !old){ note(`${f.name.replace(/,.*$/, '')}: no floor in front of the sofa for a centre table, left as a choice to add by hand.`); return; }
      // a TV only on the TV unit the rules laid: with none, it is a choice, never stood on the open floor (23 Nov 2026, the compact
      // 2BHK: a liked 50-inch TV stood 0.9 ft in front of the sofa)
      if(tvLike && !old){ note(`${f.name.replace(/,.*$/, '')}: no TV unit for it in the living room, left as a choice to add by hand.`); return; }
      // the ways reached before it comes in (22 Oct 2026: measured after it was added, where it first stood, a 6-seater that
      // shut off three bedrooms counted as shutting off nothing new)
      const before0=old && window.SpaceRules && SpaceRules.unreached ? SpaceRules.unreached() : [];
      // a V1 HomeLane bed they said yes to comes as V2's of its line and size (PD, 15 Nov 2026: V2's pieces by default)
      const put=(kind==='bed' && old && window.HL_V2_BED && HL_V2_BED(id, roomOf(old))) || id;
      addSku(put, true); const n=layer.find('.sku').slice(-1)[0]; if(!n) return;
      if(old){ const room=roomOf(old), was=boxOfN(old), before=before0;
        n.position(old.position()); n.rotation(old.rotation()); n.setAttrs({ mountFt:old.getAttr('mountFt')||0, bedSide:old.getAttr('bedSide') }); old.remove();
        const rs=room && (kind==='bed' || kind==='sofa') ? reseat(n, room, kind, was) : null;
        // the big pieces a room is laid round (a bed, a sofa, a dining set) only where they fit; else the room keeps its own,
        // and the one they said yes to is noted as a choice
        // a coffee table bigger than the one it replaces keeps the floor in front of the TV, moved toward the sofa where
        // that clears it (design case 16: a liked 2.95 ft table stood 1.6 ft from Lakeside's TV unit)
        const why=(rs && rs.blocked) || (room && ['bed','sofa','dining'].includes(kind) ? fitsHere(n, room, before) : '')
          || (room && kind==='coffee' && !offTvFloor(n) ? `it stands on the ${TV_FLOOR_FT()} ft kept in front of the TV unit` : '');
        if(why){ n.destroy(); if(rs) rs.undo(); layer.add(old);
          // a sofa line in its fabric (SKU Creator V2's catalogue: each variant says its line and fabric): the same line in the
          // same fabric a size down where the one they said yes to does not fit (15 Nov 2026: Eden Park B3's 97 sq ft sitting
          // area kept the rules' oatmeal 2-seater, not the theme's Siena in Magic Healing Aloe)
          if(kind==='sofa' && f.line && f.fabric){
            const smaller=(cat.furniture||[]).filter(x=>x.source==='v2' && !x.closed && x.line && x.line.design===f.line.design && x.fabric && x.fabric.id===f.fabric.id && x.code!==f.code && (x.w_mm||0)<(f.w_mm||0) && SKUS[x.id]).sort((a,b)=>(b.w_mm||0)-(a.w_mm||0));
            for(const x of smaller){ const before1=window.SpaceRules && SpaceRules.unreached ? SpaceRules.unreached() : [];
              addSku(x.id, true); const m=layer.find('.sku').slice(-1)[0]; if(!m) continue;
              m.position(old.position()); m.rotation(old.rotation()); m.setAttrs({ mountFt:old.getAttr('mountFt')||0 }); old.remove();
              const rs2=reseat(m, room, kind, was), why2=(rs2 && rs2.blocked) || fitsHere(m, room, before1);
              if(!why2){ if(rs2) rs2.commit(); old.destroy(); used.add(m); done.push(x.name); note(`${label(room)}: the ${f.name.replace(/,.*$/, '')} they said yes to does not fit here (${why}), so the same line a size down in the same fabric: ${x.name.replace(/,.*$/, '')}.`); return; }
              m.destroy(); if(rs2) rs2.undo(); layer.add(old); } }
          used.add(old);
          note(`${label(room)}: the ${f.name.replace(/,.*$/, '')} they said yes to does not fit here (${why}): the room keeps its ${((SKUS[old.getAttr('skuId')]||{}).name||kind).replace(/,.*$/, '').toLowerCase()}; it is a choice to add by hand.`); return; }
        if(rs) rs.commit(); old.destroy(); }
      else if(!placeFree(n, kind)){ n.destroy(); note(`${f.name}: no free place for it in the room, left as a choice to add by hand.`); return; }
      used.add(n); done.push(f.name);
    });
    if(done.length) note(`The pieces they said yes to: ${done.join(', ')}.`);
  }
})();
