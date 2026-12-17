/* ===================== SpaceCraft Canvas — BOM and cut list =====================
   From a design (a locked quotation's, js/lock.js), what the factory makes and buys:
   - the cut list: every panel of every HomeLane unit (sides, top and bottom or rails, back, shelves, partitions,
     shutters, drawer fronts and drawer boxes, loft frames, fillers), with its size, board, thickness, face, grain
     and edge banding, unit by unit and labelled for the shop floor;
   - the sheets: the panels cut from 8 x 4 ft sheets (2440 x 1220 mm, the world's standard panel size: PD, 19 Oct 2026), one
     board, thickness and shade to a sheet, wood grain kept, the nest optimised for this home (js/cutopt.js: 13 nests
     tried, the fewest sheets kept, sheets bought for a few pieces flagged); every piece says which sheet it is cut from;
   - laminate (the face of the fronts, the liner of a plywood or HDHMR carcass) and edge band, by the metre;
   - the hardware each unit is priced on in the catalogue (hinges, channels, handles, Gola profile, legs, minifix …), every
     line of it (SKU Creator's bom, 18 Oct 2026; before it, the first four the materials line names);
   - aluminium glass shutters, made in-house (PD, 18 Oct 2026): each shutter's four profile lengths, mitred, and its glass
     pane cut to size, as SKU Creator builds them (45 mm profile, 5 mm glass, the pane 7 mm under the door each way);
   - the bought-out items: counter tops (the kitchen's, a vanity's own granite top). A TV unit's own top (in the shutter
     finish) is cut like any front;
   - the order list: everything else in the quote that is bought, not cut: furniture, TVs, appliances, fans, ACs and lights,
     curtains and blinds, site work (partitions, room dividers), wardrobe internals and each room's services (false ceiling,
     paint, wallpaper, panelling, wiring points), with their quantities.
   Every line carries its code, so nothing is missed in ordering: a unit's SKU code, a shade's Core Finish code, a board,
   edge band or fitting by the catalogue rate it is priced at, a bought item by its SKU code. A line with no code says so.
   The construction is CONSTRUCTION below, from HomeLane's CIDs (homelane-catalogue-kb, raw CID extracts: V4 Floor
   Standing Kitchen, V3 Float and V2 G-profile Kitchen, Blind Corner 2026, V3 Hinged Wardrobe, V3 Frame and shutter
   loft, Crockery, Storio, Suspended units SOP, Skirting, Undermount channels), where they state it; ASSUMED where
   they are silent (carcass edge band, laminate thicknesses, kitchen drawer box board, kitchen shutter reveal). The
   boards and fronts by grade are the quote's own (hl_grades.js), so the BOM is made of what was priced. Sizes in mm.
   Boards are faced before they are cut, so laminate follows the sheets: a decorative and a balancing face for each sheet of
   fronts, a liner both sides for each carcass sheet of a board that doesn't come laminated. */
(function(){
  const MM=304.8;
  const CONSTRUCTION = {
    t:18,                 // sides, tops, rippers, bottoms, shutters: 18 mm (FSK, FLT, GPK, BC; wardrobes, vanities)
    back:{ t:8 },         // kitchen base, wall and tall backs 8 mm, in a groove (FSK, GPK, BC); none on sink and aqua
                          // units (FSV, FLT); an open unit's back is 18 mm, (W-36) x (H-36), fitted from the front (SOP)
    legs:100,             // PVC legs, 4 a cabinet, 6 under a blind corner (FSK, BC); skirting 100 mm over them (SKU)
    skirt:100,            // a standing wardrobe's skirting board: 100 mm (Hinged Wardrobe CID: 0, 100 or 120 mm), at most
                          // 2300 mm a length (wider runs get a break), fixed with keku
    railW:100,            // a base unit's top: front and back rippers under the counter (FSK) [width ASSUMED]
    depth:{ kitchen:560, wall:330, wallOpen:330, wallGola:310 },   // carcass depths (FSK; Kitchen Accessories); a wall carcass 330, the module library's and SKU Creator's (W1S, W2S: 175 to 330), not 350 (28 Oct 2026)
    gap:2,                // between shutters (HW: 2 mm between profile shutters) [kitchen reveal ASSUMED the same]
    shelfSetback:20,      // shelves 20 mm back from the shutter (HL Junior, vanity, NSV, Pantheon, WFH)
    drawer:{ side:13, bottom:16, back:16, slide:13, backOff:50, clearTop:40 },   // a drawer on a metal-sided system (Hettich
                          // InnoTech, CID V4): its sides are the system's (13 mm a side), its board a 16 mm bottom and back
                          // (Blum, Hettich; PD, 28 Oct 2026: as made in India, to the makers), the front fixed to the sides
    loft:{ frame:100, ceiling:2743, minFiller:50 },   // frame-and-shutter loft: a 100 mm frame, no carcass; a filler to the
                          // ceiling of at least 50 mm (FSL) [ceiling at the 9 ft walls SpaceCraft draws]
    edge:{ front:2, carcass:0.8 },   // shutters 2 mm, internal fascias 0.8 mm (FSK, HLJ) [carcass 0.8 mm ASSUMED]
    glass:5,              // glass in an aluminium-frame shutter: 4 or 5 mm (AL Profile Designs CID); 5 mm as SKU Creator prices it
    alu:{ frame:45, pane:7 },   // an aluminium shutter: a 45 mm profile, mitred, each piece the door's full width or height;
                          // the pane 7 mm under the door each way, its edges in the profile's groove (Storage CID "Aluminium:
                          // 45mm thk. frame, 19mm sleek profile"; SKU Creator's generator, the Nucleus infill "W-7")
    sheet:{ L:2440, W:1220, kerf:4, trim:10 },   // 8 x 4 ft, the world's standard (PD, 19 Oct 2026); js/cutopt.js sets it
  };
  const C=CONSTRUCTION;
  const SHEET_SQFT=C.sheet.L*C.sheet.W/92903;
  const sqft=mm2=>mm2/92903;
  // boards by the names HomeLane's SKUs use
  const BOARD={ prelam:'Pre-laminated particle board', mr:'MR plywood', hdhmr:'HDHMR', bwp:'BWR plywood' };
  const BACK='HDHMR (backs, drawer bottoms)';
  // each board by the catalogue rate SKU Creator prices it at (its material code and thickness); MR plywood has none yet
  const BOARD_KEY={ prelam:'particle-board', hdhmr:'hdhmr', bwp:'bwr-plywood', back:'hdhmr' };
  const boardCode=(mat, t)=>BOARD_KEY[mat] ? `boards.${BOARD_KEY[mat]}.${t}` : null;
  const r1=v=>Math.round(v*10)/10;
  const NO_CODE='no code yet';

  /* ---------------- the units of a design ---------------- */
  const ROOM_CODE=label=>{ const w=String(label||'Other').replace(/[^A-Za-z0-9 ]/g,' ').trim().split(/\s+/);
    return (w.length===1 ? w[0].slice(0,3) : w.map(x=>/^\d+$/.test(x) ? x : x[0]).join('')).toUpperCase(); };
  const roomAt=(rooms, x, y, tol)=>{ const t=tol==null ? 0.05 : tol; return rooms.find(r=>x>=r.x-t && x<=r.x+r.w+t && y>=r.y-t && y<=r.y+r.h+t); };
  // a wall fixture's centre can sit on its room's edge (js/room_finish.js roomAt); a saved home is in feet
  const roomNear=(rooms, x, y)=>roomAt(rooms, x, y) || roomAt(rooms, x, y, 0.6);
  // site work SKU Creator has no cut list for (a glass partition, a room divider, panelling priced by the sq ft): made
  // and fitted by its vendor, so it is ordered, not cut
  const siteWork=hl=>!!hl && !(hl.bom && hl.bom.length) && (hl.ready_made || hl.catalogue==='valence' || !!hl.cost_basis) && !/^PRE-/.test(hl.code || '');   // ready-made or site work (catalogues before 20 Oct 2026 said Valence)
  // how many ends of a unit nothing stands beside, along its wall, as the 3D finds them (js/hl_catalogue.js openEnds): not
  // at a wall, no other unit or panel at its height within 75 mm (a counter, a hob, a sink or a chimney is not beside it)
  const NOT_BESIDE=['hlslab','hlvtop','hlboard','hob','sink','chimney'];
  // a kitchen unit standing on legs, whose plinth turns round an open end (js/hl_catalogue.js plinthReturns)
  const PLINTH_RETURN=u=>/^(Base|Tall)$/.test(u.group) && /^(k|gola)/.test(u.role) && u.mount<50;
  // a room's edge with no wall where an end reaches past it (a doorway, the open edge between two parts of one room), as the
  // 3D finds it (js/hl_catalogue.js HL_WALL_OPEN): [side, ft along that side, the room's openings]
  const wallOpen=e=>window.HL_WALL_OPEN ? HL_WALL_OPEN(e) : e[2].some(o=>o.side===e[0] && o.type==='door' && e[1]>=o.c-o.w/2-0.05 && e[1]<=o.c+o.w/2+0.05);
  function openEndsOf(m, def, mods, rooms, openings){
    const px=typeof FT==='number' ? FT : 20, wh=(typeof WALL_HALF==='number' ? WALL_HALF : 3)/px, reach=0.25, room=roomAt(rooms, m.x, m.y);
    const ri=rooms.indexOf(room), ops=(openings||[]).filter(o=>o.room===ri).map(o=>({ side:o.side, type:o.type, c:+o.off||0, w:+o.w||0 }));
    const r=(m.rot||0)*Math.PI/180, ax=Math.cos(r), ay=Math.sin(r), W=m.wft||def.wFt||0, D=m.dft||def.depthFt||0, turned=(Math.round(m.rot||0)%180)!==0;
    const lo=def.mountFt||0, top=lo+(m.hft||def.heightFt||0);
    const rect=(o, e)=>{ const w=o.wft||e.wFt||0, d=o.dft||e.depthFt||0; return (Math.round(o.rot||0)%180)!==0 ? { x:o.x-d/2, y:o.y-w/2, w:d, h:w } : { x:o.x-w/2, y:o.y-d/2, w, h:d }; };
    const open=sd=>{ const k=W/2+reach/2, cx=m.x+ax*sd*k, cy=m.y+ay*sd*k;
      const b=turned ? { x:cx-D*0.4, y:cy-reach/2, w:D*0.8, h:reach } : { x:cx-reach/2, y:cy-D*0.4, w:reach, h:D*0.8 };
      if(room){ const out=[];                                                           // a wall: a filler closes it; an opening in it doesn't
        if(b.x<room.x+wh) out.push(['L', cy-room.y, ops]); if(b.x+b.w>room.x+room.w-wh) out.push(['R', cy-room.y, ops]);
        if(b.y<room.y+wh) out.push(['T', cx-room.x, ops]); if(b.y+b.h>room.y+room.h-wh) out.push(['B', cx-room.x, ops]);
        if(out.length && !out.every(wallOpen)) return false; }
      return !mods.some(o=>{ if(o===m) return false; const e=MODULES[o.t]; if(!e || NOT_BESIDE.includes(e.d2)) return false;
        const em=e.mountFt||0, et=em+(o.hft||e.heightFt||0); if(et<=lo+0.05 || em>=top-0.05) return false;
        const q=rect(o, e), t=0.01; return q.x<b.x+b.w-t && q.x+q.w>b.x+t && q.y<b.y+b.h-t && q.y+q.h>b.y+t; }); };   // 3 mm in, not touching
    return (open(-1) ? 1 : 0)+(open(1) ? 1 : 0);
  }
  function unitsOf(snap){
    const rooms=(snap.plan && snap.plan.rooms) || [], units=[], counters=[], appliances=[], curtains=[], site=[], internals=[], seq={};
    const mods=(snap.design && snap.design.modules) || [];
    mods.forEach(m=>{
      const def=MODULES[m.t]; if(!def) return;
      const room=(roomAt(rooms, m.x, m.y)||{}).label || 'Other', wMm=Math.round((m.wft||def.wFt)*MM);
      // the hob, sink and chimney are priced from the brand list (MATERIALS.appliances), which has no catalogue codes
      // (the brand picked, else the first, as js/materials.js prices it)
      // a store one (a hob, chimney or sink from the catalogue: def.hlAppliance) is ordered by its own code (21 Oct 2026)
      if(['hob','sink','chimney'].includes(def.d2)){ const a=def.hlAppliance, k=(m.brands||{})[def.d2]||null, list=(typeof MATERIALS!=='undefined' && (MATERIALS.appliances||{})[def.d2]) || [], B=list.find(o=>o.k===k) || list[0];
        appliances.push({ room, kind:def.d2, name:def.n, brand:a ? a.brand : B ? B.n : k, code:a ? (a.code||null) : null }); return; }
      // curtains and blinds: made to the window by the furnishing vendor
      if(def.d2==='hlcurtain'){ const hl=def.hl||{}; curtains.push({ room, code:hl.code||null, name:def.n, w:wMm, h:Math.round((m.hft||def.heightFt)*MM) }); return; }
      if(siteWork(def.hl)){ site.push({ room, code:def.hl.code||null, name:window.HL_NAME ? HL_NAME(def, m.wft) : def.n, w:wMm, h:Math.round((m.hft||def.heightFt)*MM) }); return; }
      const S=def.d2==='hlslab' && typeof FINISHES!=='undefined' && FINISHES[m.finish], stone=S && S.stone && !S.gone ? `, ${S.n}${S.ballpark ? ` (ballpark, market sources: ₹${S.ballpark.counter_per_rft.typical.toLocaleString('en-IN')} a running ft${S.splashMarble ? `; marble backsplash 580 mm high along it, ₹${S.ballpark.wall_per_sqft.typical.toLocaleString('en-IN')}/sq ft` : ''})` : ''}` : '';   // a kitchen style's stone
      // a V3 kitchen's counter in V3's slabs (its run loop K13: js/v3_units.js SCV3.counterPlan)
      const v3c=def.d2==='hlslab' && window.SCV3 && SCV3.counterPlan ? SCV3.counterPlan(m, mods) : null;
      if(def.d2==='hlslab' || def.d2==='hlvtop'){ counters.push({ room, kind:def.d2==='hlvtop' ? 'Vanity counter top with basin' : 'Kitchen counter top'+stone+(v3c ? `, as SKU Creator V3's ${v3c.loop} lays it (${v3c.rules})` : ''), L:wMm, D:Math.round(def.depthFt*MM), t:Math.round(def.heightFt*MM), code:(S && S.code) || (def.hl||{}).code || null,
        ...(v3c ? { pieces:v3c.pieces, joints:v3c.joints, cutouts:v3c.cutouts, notes:v3c.notes } : {}) }); return; }
      if(!def.hl && def.d2!=='hlboard') return;
      const code=ROOM_CODE(room); seq[code]=(seq[code]||0)+1;
      const hl=def.hl || {}, bom=hl.bom && hl.bom.length ? hl.bom : null;
      const spec=def.hl && window.hlSpecOf ? hlSpecOf(def, m.grade, m.brands, m.finish) : { grade:m.grade, board:'bwp', lam:'premium', fronts:'laminate', wet:false };   // its boards as chosen (js/hl_grades.js)
      const glassLine=(bom||[]).find(l=>l[0]==='Glass');
      units.push({ id:`${code}-${String(seq[code]).padStart(2,'0')}`, uid:m.uid || null, room, t:m.t, code:hl.code || (def.d2==='hlboard' ? 'TV-TOP' : m.t), name:window.HL_NAME ? HL_NAME(def, m.wft) : def.n, role:hl.role || '', group:hl.group || '',
        w:wMm, d:Math.round((m.dft||def.depthFt)*MM), h:Math.round((m.hft||def.heightFt)*MM),   // as made
        mount:Math.round((def.mountFt||0)*MM), glass:!!hl.glass, plinth:hl.plinth_mm || null,   // its plinth, as SKU Creator sends it (110 handle, 130 Gola: the counter at 850)
        grade:spec.grade, board:spec.board, boardName:spec.boardLabel || BOARD[spec.board] || spec.board, frontBoard:spec.frontBoard || null, frontBoardName:spec.frontBoardLabel || null, fronts:spec.fronts, wet:spec.wet, plainHinges:!!spec.plainHinges,
        face:faceOf(def, m.finish), faceCode:faceCodeOf(m.finish, hl), linerCode:(hl.shade_codes||{}).carcass || null, family:window.HL_FAMILY ? HL_FAMILY(m.finish) : null,
        woody:/oak|walnut/i.test(m.finish||'') || !!(/^ks:/.test(m.finish||'') && typeof FINISHES!=='undefined' && (FINISHES[m.finish]||{}).wood), materials:(hl.materials || ''),
        // what the catalogue prices it on, and at what width (its fittings by the metre run its made width)
        bom, builtW:hl.w_mm || null, alu:!!(bom && bom.some(l=>l[0]==='Profile' && /^Aluminium/i.test(l[1]))), glassName:glassLine ? glassLine[1] : null,
        stretched:!!((def.toWidth || (window.HL_SIZES && HL_SIZES(def))) && Math.abs(wMm-(def.wFt*MM))>2) || !!(window.HL_SIZES && HL_SIZES(def) && (Math.abs((m.hft||def.heightFt)-def.heightFt)*MM>2 || Math.abs((m.dft||def.depthFt)-def.depthFt)*MM>2)), d2:def.d2, ownTop:hl.own_top || null, basin:hl.basin || null,
        ends:openEndsOf(m, def, mods, rooms, snap.plan && snap.plan.openings), skirting:!!(bom && bom.some(l=>l[4]==='hardware.skirting_m')),
        sk:hl.skirting || null, skSent:'skirting' in hl, inserts:m.inserts || null, v3:def.v3 || null, inside:m.inside || null });   // the skirting its module stands on (release 59); its priced inserts   // its open ends; whether the catalogue prices it on a skirting
      // a vanity closes with its own granite top (SKU Creator's own-top versions): bought out, like the kitchen counter
      if(hl.own_top==='vanity') counters.push({ room, kind:`Vanity top, 20 mm granite${hl.basin ? ', cut out for a counter-mount basin' : ''}`, L:wMm, D:Math.round(def.depthFt*MM), t:20, code:hl.code || null });   // its depth: 40 mm past the shutters, as the unit is stated
      // a wardrobe's internals: the catalogue's fittings in its bays, as kept on it or as the brief plans them (js/hl_complete.js);
      // none for one whose module holds its own (SKU Creator's empty bay list: HW2SED's drawers and fixed shelves), as the
      // quote prices it (5 Nov 2026: the split-drawer wardrobe in journey 02's Dress room was ordered two internals more)
      if(window.HL_IS_WARDROBE && window.HL_INTERNALS && HL_IS_WARDROBE(def)){
        const bays=Array.isArray(m.internals) && m.internals.length ? m.internals : window.HL_INTERNALS_FOR ? HL_INTERNALS_FOR(def, wMm, room) : [];
        bays.forEach(b=>{ const it=HL_INTERNALS.byRole[b.role] || HL_INTERNALS.list.find(x=>x.role===b.role); if(it) internals.push({ room, unit:units[units.length-1].id, code:it.code || null, name:it.name, w:b.w }); });
      }
    });
    return { units, counters, appliances, curtains, site, internals };
  }
  function faceOf(def, finish){ const F=typeof FINISHES!=='undefined' && FINISHES[finish];   // a page const: never on window
    // a kitchen style's shade (js/kitchen_styles.js): its name and laminate code, a code SKU Creator has still to confirm said so
    const K=/^ks:/.test(finish||'') && typeof FINISHES!=='undefined' && FINISHES[finish];
    if(K) return K.n;                                                                 // its laminate code: faceCodeOf
    if(F && finish!=='asis') return F.n;
    const m=String(def.mat||'').match(/Fronts:\s*([^·(]+)/); return m ? m[1].trim() : 'shutter finish'; }
  // the code a front's shade is ordered by: a style's laminate code, or the shade the catalogue builds the unit in when it
  // is left as built; a sample finish (oak, walnut …) has none
  function faceCodeOf(finish, hl){
    const K=/^ks:/.test(finish||'') && typeof FINISHES!=='undefined' && FINISHES[finish];
    if(K) return K.code ? K.code+(K.pending ? ' (to confirm)' : '') : null;
    if(!finish || finish==='asis') return (hl.shade_codes||{}).shutter || null;
    return null; }

  /* ---------------- one unit, its panels ---------------- */
  const BOARD_T=k=>k==='back' ? C.back.t : C.t;
  const UNIT_OF={ piece:'no', 'no.':'no', set:'set', pair:'pair', m:'m' };
  function hardwareOf(u){
    // every fitting the catalogue prices the unit on (SKU Creator's bom): a fitting by the metre (a Gola channel, skirting)
    // runs the unit's made width; the aluminium shutter profiles are the shutters' own (panelsOf), the skirting the room's
    // (compute: over every base and tall unit on legs)
    if(u.bom){
      const k=u.builtW ? u.w/u.builtW : 1, out=[];
      u.bom.forEach(([grp, item, qty, unit, key])=>{
        if(grp!=='Hardware' && grp!=='Profile') return;
        if(grp==='Profile' && /^Aluminium/i.test(item)) return;
        if(key==='hardware.skirting_m') return;
        let name=item; if(u.plainHinges) name=name.replace(/^Soft-close concealed hinge/i, 'Concealed hinge');
        const per=UNIT_OF[unit] || unit;
        out.push({ item:name, qty:per==='m' ? r1(qty*(/gola|skirting/.test(key) ? k : 1)) : qty, unit:per, code:key });
      });
      return out;
    }
    const seg=String(u.materials).split(' · ').slice(2).join(', '), out=[];
    seg.split(/,\s*(?![^(]*\))/).map(x=>x.trim()).filter(Boolean).forEach(x=>{
      const m=x.match(/^(.*?)\s+x(\d+)\s*$/); let name=(m ? m[1] : x).trim(); const q=m ? +m[2] : 1;
      if(/^glass$/i.test(name) || /^\d+(\.\d+)?\s*mm$/i.test(name)) return;              // glass (and its "5 mm"): the glass shutters are bought out, below
      if(u.plainHinges) name=name.replace(/^Soft-close concealed hinge/i, 'Concealed hinge');
      if(/Handleless channel/i.test(name)) out.push({ item:name, qty:r1(u.w/1000), unit:'m' });
      else out.push({ item:name, qty:q, unit:'no' });
    });
    return out;
  }
  // how many shutters, drawers, shelves: the name and code first, then what the unit states
  function frontsOf(u, hw){
    const n=u.name, code=u.code, num=re=>{ const m=n.match(re); return m ? +m[1] : null; };
    let drawers=num(/(\d+)\s*Drawer/i); if(drawers==null){ const m=code.match(/(\d)DR\b/); drawers=m ? +m[1] : 0; }
    let leaves=num(/(\d+)\s*(?:Aluminium\s+|Wooden\s+)?(?:Glass\s+)?Shutter/i); if(leaves==null){ const m=code.match(/(\d)S\b/) || code.match(/W(\d)/); leaves=m ? +m[1] : null; }
    // glass shutters: "2 Aluminium Glass Shutter", "1 Wooden Glass Shutter"; a crockery unit's "2 Glass Shutter 2 Shutter" has
    // two plain ones beside them
    let glassLeaves=num(/(\d+)\s*(?:Aluminium\s+|Wooden\s+)?Glass\s+Shutter/i);
    const more=num(/Glass\s+Shutter\S*\s+(\d+)\s*Shutter/i); if(glassLeaves!=null && more) leaves=glassLeaves+more;
    const hinges=hw.filter(h=>/hinge/i.test(h.item)).reduce((t,h)=>t+h.qty,0);
    if(leaves==null) leaves = hinges ? Math.max(1, Math.round(hinges/(u.h>1800 ? 4 : u.h>1000 ? 3 : 2))) : (drawers || /open|microwave/i.test(n)) ? 0 : (u.w>=750 ? 2 : 1);
    if(/open|microwave/i.test(n) && !/shutter/i.test(n)) leaves=0;
    if(glassLeaves==null) glassLeaves = u.alu || (u.glass && /glass shutter/i.test(n)) ? leaves : 0;
    const pins=hw.filter(h=>/shelf support/i.test(h.item)).reduce((t,h)=>t+h.qty,0);
    return { leaves, drawers, shelves:Math.round(pins/4), lift:/lift up|top lift/i.test(n), sliding:/sliding/i.test(n), glass:glassLeaves>0, glassLeaves:Math.min(glassLeaves, leaves) };
  }
  function panelsOf(u){
    const P=[], T=C.t, hw=hardwareOf(u), f=frontsOf(u, hw);
    const add=(part, L, W, opt)=>{ opt=opt||{}; const qty=opt.qty==null ? 1 : opt.qty; if(qty<=0 || L<=0 || W<=0) return;
      P.push({ part, L:Math.round(Math.max(L,W)), W:Math.round(Math.min(L,W)), T:opt.t || T, material:opt.material || (opt.front && u.frontBoardName) || u.boardName, mat:opt.mat || (opt.front && u.frontBoard) || u.board,
        face:opt.face || (opt.front ? u.face : 'Liner'), grain:opt.front && u.woody ? (L>=W ? 'Along length' : 'Along width') : '',
        edges:opt.edges || [0,0,0,0], front:!!opt.front, qty, bought:!!opt.bought, stock:opt.stock || null, stockCode:opt.code || null, note:opt.note || '' }); };
    const eFront=[C.edge.front, C.edge.front, C.edge.front, C.edge.front], eOne=[C.edge.carcass,0,0,0], eFascia=[C.edge.carcass,C.edge.carcass,C.edge.carcass,C.edge.carcass];
    const role=u.role, grp=u.group, name=u.name;
    const extra=(item, qty, unit)=>hw.push({ item, qty, unit:unit||'no', derived:true });
    // a unit made as SKU Creator V3's (js/v3_units.js): V3's own parts, fronts and hardware at its width
    if(u.v3 && window.SCV3 && (SCV3.on || SCV3.made)){ const v3hw=SCV3.panels(u, { add, eFront, eOne, BACK }); if(v3hw) return { P, hw:v3hw, f };
      // an L corner keeps SpaceCraft's own parts; the fitting picked inside it (the Cargo ¾ carousel) is V3's
      if(u.inside && SCV3.fittings) SCV3.fittings(u).forEach(h=>hw.push(h)); }
    // a glass shutter, made in-house. Aluminium: four lengths of 45 mm profile, mitred, each the door's full width or
    // height (the hinge stile drilled for the hinges), and its pane 7 mm under the door each way. Wooden: a frame of the
    // shutter board, its pane in a 10 mm groove (SKU Creator's generator: 70 mm frame [ASSUMED there: no CID states it]).
    const glassKind=u.glassName || `Glass, ${C.glass} mm`, glassCode='finishes.glass';
    const glassShutters=(w, h, n, what)=>{ if(n<=0) return;
      if(u.alu){ const pr={ stock:'profile', material:`Aluminium shutter profile, ${C.alu.frame} mm`, mat:'alu', face:'Aluminium', t:C.alu.frame, code:'hardware.alu_profile_m', note:'mitred 45°' };
        add(`${what}, aluminium hinge stile`, h, C.alu.frame, Object.assign({ qty:n }, pr));
        add(`${what}, aluminium stile`, h, C.alu.frame, Object.assign({ qty:n }, pr));
        add(`${what}, aluminium rails`, w, C.alu.frame, Object.assign({ qty:2*n }, pr));
        add(`${what}, glass pane`, w-C.alu.pane, h-C.alu.pane, { qty:n, stock:'glass', material:glassKind, mat:'glass', face:'Glass', t:C.glass, code:glassCode, note:'cut to size' });
        return; }
      const fr=70, gr=10;
      add(`${what} frame, stiles`, h, fr, { qty:2*n, front:true, edges:eFront });
      add(`${what} frame, rails`, w-2*fr, fr, { qty:2*n, front:true, edges:eFront });
      add(`${what}, glass pane`, w-2*fr+2*gr, h-2*fr+2*gr, { qty:n, stock:'glass', material:glassKind, mat:'glass', face:'Glass', t:C.glass, code:glassCode, note:'cut to size' }); };
    // a panel unit: a filler, a wall or TV panel, a counter in the shutter finish, a loft's side or base
    if(role==='loftTopFiller'){ add('Loft top filler', u.w, u.h, { front:true, edges:eFront }); return { P, hw, f }; }
    // a filler is its face, at the height it stands (5 Nov 2026: a kitchen's was cut a plinth short, its height already over
    // the plinth; a wardrobe's ran to the floor, the skirting not running onto it, as the Skirting CID's inline skirting,
    // until PD, 7 Nov 2026: "shouldn't the filler also come above the skirting, right? The skirting covers end to end")
    // a wardrobe's: a skirting shorter, on its own length of the run's skirting, and at a run's open end its side closed by a
    // panel the run's depth in the face (PD, 7 Nov 2026); a kitchen wall filler at a run's open end too (case 13)
    if(/Filler$/.test(role)){ const k=u.fsk||0;
      add('Filler', u.h-k, u.w, { front:true, edges:eFront }); add('Filler support', u.h-k, 54, { edges:eOne });
      if(k) add('Skirting', u.w, k, { front:true, edges:[C.edge.front,0,0,0] });
      if(u.ends && /^(wardrobe|sliding|kWall)Filler$/.test(role)) add('Filler side panel', u.h, u.d-T, { qty:u.ends, front:true, edges:eFront });
      return { P, hw, f }; }
    if(/Panel$|^wallPanel|^tvPanel|^tvWallPanel/.test(role) || u.d<60){ add('Panel', u.w, u.h, { front:true, edges:eFront, t:Math.max(12, u.d||18) }); return { P, hw, f }; }
    // a curtain box (pelmet): its front and top, in the fronts' finish, and an end where it stops short of a wall (it was
    // cut as a cabinet, with a back, a partition and two shutters)
    if(role==='pelmet'){ add('Pelmet front', u.w, u.h, { front:true, edges:eFront }); add('Pelmet top', u.w, u.d-T, { edges:eOne });
      if(u.ends) add('Pelmet end', u.h, u.d, { qty:u.ends, front:true, edges:eFront }); return { P, hw, f }; }
    if(u.d2==='hlboard'){ add('Counter (shutter finish)', u.w, u.d, { front:true, edges:[C.edge.front,0,C.edge.front,C.edge.front] }); return { P, hw, f }; }
    if(/^loftSide/.test(role)){ add('Loft side panel', u.h, u.d, { front:true, edges:[C.edge.front,0,0,0] }); return { P, hw, f }; }
    if(/^loftBase/.test(role)){ add('Loft base', u.w, u.d, { edges:eOne }); if(/V$/.test(role)) add('Loft base vertical', u.mount, u.d, { edges:eOne }); return { P, hw, f }; }
    const kitchenBox = /^(Base|Tall)$/.test(grp) && /^(k|gola)/.test(role);
    const onLegs = kitchenBox;
    const loft = /^loft|Loft$/.test(role) || /^Loft /.test(name);
    const open = /open|microwave/i.test(name) && !/shutter/i.test(name);
    // a TV unit or vanity that closes with its own top stands on rippers under it; its height includes that top
    const ownT = u.ownTop==='board' ? C.t : u.ownTop==='vanity' ? 20 : 0;
    const legsMm = u.plinth || C.legs, H = u.h-(onLegs ? legsMm : 0)-ownT, W=u.w;
    const dBody = u.ownTop==='vanity' ? u.d-40 : u.d;                                      // a vanity's stated depth takes in its top's 40 mm overhang
    const Dc = kitchenBox ? Math.min(u.d-18, C.depth.kitchen) : grp==='Wall' ? (open ? C.depth.wallOpen : /^gola/.test(role) ? C.depth.wallGola : Math.min(u.d-18, C.depth.wall)) : Math.max(100, dBody-18-5);
    const inW=W-2*T;
    if(onLegs && !hw.some(h=>/\bleg\b/i.test(h.item))) extra(`Adjustable leg, set at ${u.legs || legsMm} mm`, /Blind/.test(role) ? 6 : 4);   // where the SKU doesn't list its own
    if(onLegs && u.legs && u.legs!==legsMm) hw.forEach(h=>{ if(/\bleg\b/i.test(h.item) && !/set at/.test(h.item)) h.item+=`, set at ${u.legs} mm (the kitchen's plinth; its top ${u.legs-legsMm} mm higher)`; });
    if(grp==='Wall' || (u.mount>1000 && !loft)) extra('Wall hanging bracket set (Atlas)', /Corner/.test(role) && !/Blind/.test(role) ? 3 : 1, 'set');

    // a frame-and-shutter loft: a 100 mm frame, no carcass (it sits on the unit below, or on a loft base), the
    // shutters on the frame, and a filler up to the ceiling
    if(loft){
      add('Loft frame, vertical', u.h, C.loft.frame, { qty:2, edges:eOne });
      add('Loft frame, horizontal', W-2*T, C.loft.frame, { qty:2, edges:eOne });
      const n=Math.max(1, f.leaves||1); add('Loft shutter', W/n-C.gap, u.h-C.loft.frame-2, { qty:n, front:true, edges:eFront });   // H-100-2, as the loft SKUs are built
      // the filler up to the ceiling: the Loft Top Filler SKU (role loftTopFiller, laid by loftClosures over each run of
      // lofts, cut above as its own unit) once it is live; until then one here, per loft. Both start at the shutter
      // top (mount + H - 100), where the CID measures its "minimum 50 mm filler space from ceiling to shutter level"
      const fill=C.loft.ceiling-(u.mount+u.h-C.loft.frame);
      if(!((window.HL_ROLE||{}).loftTopFiller||[]).length && fill>=25)
        add(`Ceiling filler${fill<C.loft.minFiller ? ' (under the 50 mm the CID asks)' : ''}`, W, fill, { front:true, edges:[C.edge.front,0,0,0] });
      return { P, hw, f };
    }
    // an L-shaped corner unit: two boxes on one corner post, each the kitchen depth, a shutter on each face
    if(/Corner/.test(role) && !/Blind|Open/.test(role) && u.d>=W*0.8){
      const dep=Dc, leg=W, shut=leg-dep-C.gap;
      add('Side', H, dep, { qty:2, edges:eOne });
      if(u.ends) add('Visible side panel', H, dep+T, { qty:u.ends, front:true, edges:eFront });   // an open end, as below
      add('Bottom (L, two pieces)', leg-T, dep, { qty:2, edges:eOne });
      if(onLegs) add('Top ripper', leg-T, C.railW, { qty:4, edges:eOne }); else add('Top (L, two pieces)', leg-T, dep, { qty:2, edges:eOne });
      add('Back', leg-T, H-T, { qty:2, t:C.back.t, material:BACK, mat:'back', face:'Liner' });
      add('Corner post', H, 100, { edges:eOne });
      add('Shelf (L, two pieces)', leg-dep-T, dep-C.shelfSetback-10, { qty:2*Math.max(1, f.shelves||1), edges:eOne });
      if(f.glassLeaves) glassShutters(shut, H-C.gap, 2, 'Glass shutter');
      else add('Shutter', shut, H-C.gap, { qty:2, front:true, edges:eFront });
      return { P, hw, f };
    }
    // the carcass: sides; a bottom and two top rippers under the counter (base), or a top and a bottom
    add('Side', H, Dc, { qty:2, edges:eOne });
    // a side nothing stands beside (an open end, not a wall) shows: a visible side panel over it in the fronts' shade, the
    // carcass's height and to the shutters' face (the Hinged Wardrobe and Topline CIDs: "additional panel, height equal to
    // carcass, depth aligned to shutter"; laminate where the fronts are glass or mirror), as the 3D colours it (5 Nov 2026:
    // the cut list made every side in the carcass liner)
    if(u.ends) add('Visible side panel', H, Dc+T, { qty:u.ends, front:true, edges:eFront });
    // its skirting. A standing wardrobe's: one plain board along its front, its whole width, in the fronts' shade (case 9,
    // PD 4 Nov 2026, as the 3D draws it; the Hinged Wardrobe CID's at most 2300 mm a length), at the height its module stands
    // on (SKU Creator's item.skirting since release 59, else 100 mm). Any other unit whose module stands on an inset skirting
    // (release 59; PD, 6 Nov 2026: skirting under every floor unit, in the module and its price) takes that board: between
    // its sides in the carcass colour (Skirting Update CID). PVC over legs is the room's own line (below)
    const sk=u.sk;
    if(grp==='Wardrobe' && u.mount<50 && !(u.skSent && !sk)){ const n=Math.ceil(W/2300); add('Skirting', W/n, sk ? sk.h_mm : C.skirt, { qty:n, front:true, edges:[C.edge.front,0,0,0] }); }
    else if(sk && sk.kind==='inset' && u.mount<50){ const n=Math.ceil(inW/2300); add('Skirting (inset)', inW/n, sk.h_mm, { qty:n, edges:eOne }); }
    // its glass or mirror inserts, as priced on it (js/kitchen_styles.js insertsOf): each pane cut to size, fixed on its door,
    // and in a framed style its 15 mm aluminium frame, four lengths mitred
    ((u.inserts||{}).panes||[]).forEach(([iw, ih])=>{ const x=u.inserts, glass=x.mirror ? 'finishes.mirror' : 'finishes.glass-lacquered';
      add(`Insert, ${x.mirror ? 'mirror' : 'glass'}`, iw, ih, { stock:'glass', material:x.name, mat:'glass', face:x.mirror ? 'Mirror' : 'Glass', t:4, code:glass, note:'cut to size, fixed on the door' });
      if(x.framed){ const pr={ stock:'profile', material:'Aluminium insert profile, 15 mm', mat:'alu', face:'Aluminium', t:15, code:'hardware.alu_profile_m', note:'mitred 45°' };
        add('Insert frame, rails', iw, 15, Object.assign({ qty:2 }, pr)); add('Insert frame, stiles', ih, 15, Object.assign({ qty:2 }, pr)); } });
    if((onLegs && grp==='Base') || ownT){ add('Bottom', inW, Dc, { edges:eOne }); add('Top ripper', inW, C.railW, { qty:2, edges:eOne }); }
    else { add('Top', inW, Dc, { edges:eOne }); add('Bottom', inW, Dc, { edges:eOne }); }
    if(u.ownTop==='board') add('Counter top (shutter finish)', W, u.d, { front:true, edges:[C.edge.front,0,C.edge.front,C.edge.front] });   // over the unit and its shutters (Entertainment Unit CID V4)
    // the back: none on a sink or aqua unit; an open unit's is 18 mm from the front; else 8 mm in a groove
    if(/Sink|^kAqua|^golaAqua|^vanity$/.test(role) || /Sink/.test(name)) {}
    else if(open) add('Back (from the front)', W-36, H-36, { edges:eOne });
    else add('Back', W-T, H-T, { t:C.back.t, material:BACK, mat:'back', face:'Liner' });
    // partitions: a wide unit is in bays of up to 900 mm
    const bays = W>1200 && !f.sliding ? Math.ceil(inW/900) : 1, bayW=(inW-(bays-1)*T)/bays;
    if(bays>1) add('Partition', H-2*T, Dc-C.back.t-2, { qty:bays-1, edges:eOne });
    // shelves: as many as the unit's shelf pins hold (four a shelf); tall units and wardrobes have two fixed shelves too
    const fixed = (grp==='Tall' || /Wardrobe|Crockery|Display|Puja|Shoe/i.test(grp+' '+name)) && H>1500 ? 2 : 0;
    const shelves = (f.drawers && !f.leaves) ? 0 : Math.max(f.shelves, open ? 1 : 0) + fixed;
    if(shelves) add('Shelf', bayW-2, Dc-C.back.t-2-C.shelfSetback, { qty:shelves*bays, edges:eOne });
    // the fronts
    if(f.sliding){ const doors=f.leaves || (W>1800 ? 3 : 2); add('Sliding shutter', W/doors+25, H-100-36-30, { qty:doors, front:true, edges:eFront }); return { P, hw, f }; }
    let blind=0;
    if(/Blind/.test(role)){ blind = grp==='Wall' ? C.depth.wall+T : C.depth.kitchen+T+20;   // the blind part, behind the other run
      add('Blind panel', blind-C.gap, H-C.gap, { front:true, edges:eFront }); }
    const fw=W-blind;
    const drawerH = f.drawers ? (f.leaves ? 180 : (H-C.gap*(f.drawers))/f.drawers) : 0;
    if(f.drawers){
      add('Drawer front', fw-C.gap, drawerH-C.gap/2, { qty:f.drawers, front:true, edges:eFront });
      // the drawer box on its metal-sided system: the sides are the system's; the board is a 16 mm back and bottom
      const bw=inW-2*C.drawer.slide, bd=Dc-C.drawer.backOff, bh=Math.max(80, drawerH-C.drawer.clearTop-40);
      add('Drawer back', bw-2*C.drawer.side, bh-C.drawer.bottom, { qty:f.drawers, t:C.drawer.back, edges:[C.edge.carcass,0,0,0] });
      add('Drawer bottom', bw-2*C.drawer.side, bd-2, { qty:f.drawers, t:C.drawer.bottom, edges:[C.edge.carcass,0,0,0] });
    }
    if(/Built In Oven/i.test(name)){                                                  // an oven tower: a shutter under the oven, the oven's
      const below=Math.round(H*0.36), oven=600, above=H-below-oven;                   // opening, a shutter over it, and the shelf it stands on
      add('Shutter, under the oven', fw-C.gap, below-C.gap, { front:true, edges:eFront });
      add('Oven shelf', inW, Dc-C.back.t-2, { edges:eOne });
      if(above>150) add('Shutter, over the oven', fw-C.gap, above-C.gap, { front:true, edges:eFront });
      return { P, hw, f };
    }
    if(f.leaves){
      const leafH=(f.drawers ? H-f.drawers*drawerH : H)-C.gap, leafW=fw/f.leaves-C.gap, plain=f.leaves-f.glassLeaves;
      glassShutters(leafW, leafH, f.glassLeaves, 'Glass shutter');
      if(plain>0) add(f.lift ? 'Lift-up shutter' : 'Shutter', leafW, leafH, { qty:plain, front:true, edges:eFront });
    }
    return { P, hw, f };
  }
  // glass the catalogue prices a unit with that isn't a shutter's pane (a partition's fluted glass, a mirror front): ordered
  // cut to size by the sq ft it is priced at, at the unit's made width
  function glassOf(u, P){
    if(!u.bom) return [];
    const k=u.builtW ? u.w/u.builtW : 1, panes=P.some(p=>p.stock==='glass');
    return u.bom.filter(l=>(l[0]==='Glass' && !panes) || (l[0]==='Finish' && /mirror|membrane|pu$/.test(l[4].replace(/^finishes\./, ''))))
      .map(([grp, item, qty, unit, key])=>({ item:item.replace(/,? outer face of fronts$/i, ''), qty:r1(qty*k), unit, code:key, unitId:u.id, room:u.room }));
  }

  /* ---------------- a plain shelf nest on the stock sheet (the fallback without js/cutopt.js) ---------------- */
  function nest(pieces){
    const L0=C.sheet.L-2*C.sheet.trim, W0=C.sheet.W-2*C.sheet.trim, K=C.sheet.kerf;
    const list=pieces.flatMap(p=>Array.from({ length:p.qty }, ()=>({ L:p.L, W:p.W }))).sort((a,b)=>b.W-a.W || b.L-a.L);
    const sheets=[]; let oversize=0;
    for(const p of list){
      if((p.L>L0 || p.W>W0) && (p.W>L0 || p.L>W0)){ oversize++; sheets.push({ shelves:[], used:W0, area:Math.min(p.L*p.W, L0*W0) }); continue; }
      let best=null;
      for(const sh of sheets) for(const s of sh.shelves) for(const [a,b] of [[p.L,p.W],[p.W,p.L]])
        if(b<=s.h && s.x+a<=L0){ const waste=s.h-b; if(!best || waste<best.waste) best={ sh, s, a, waste }; }
      if(best){ best.s.x+=best.a+K; best.sh.area+=p.L*p.W; continue; }
      const along=p.L<=L0, h=along ? p.W : p.L, x=along ? p.L : p.W;
      let sh=sheets.filter(s=>s.used+h<=W0).sort((a,b)=>b.used-a.used)[0];
      if(!sh){ sh={ shelves:[], used:0, area:0 }; sheets.push(sh); }
      sh.shelves.push({ h, x:x+K }); sh.used+=h+K; sh.area+=p.L*p.W;
    }
    const area=sheets.reduce((a,s)=>a+s.area,0);
    return { sheets:sheets.length, pieces:list.length, areaSqft:r1(sqft(area)), yieldPct:sheets.length ? Math.round(area/(sheets.length*C.sheet.L*C.sheet.W)*100) : 0, oversize };
  }

  /* ---------------- the order list: in the quote, bought, not cut ---------------- */
  const catalogueItem=id=>{ const H=typeof HL_CATALOGUE!=='undefined' ? HL_CATALOGUE : window.HL_CATALOGUE; if(!H) return null;
    for(const k of ['furniture','appliances','fixtures','props']){ const x=(H[k]||[]).find(i=>i.id===id); if(x) return x; } return null; };
  // each room's services in the quote, as the engine prices them (engine/quote.js services: its items, with their codes),
  // from the saved rooms; the wiring point each AC, fan or wall light in the quote takes (js/room_finish.js)
  function servicesOf(snap){
    const E=typeof SCEngine!=='undefined' ? SCEngine : window.SCEngine; if(!E || !E.services) return [];
    const rooms=(snap.plan && snap.plan.rooms) || [];
    const plain=rooms.map(r=>({ label:r.label, rtype:r.rtype, wft:r.w, hft:r.h, services:r.services || null, accent:r.accent || null, hlPaint:r.hlPaint || null,
      glassPanel:r.glassPanel || null, ceilingSku:r.ceilingSku || null, fc:r.fc || null, points:[] }));
    (snap.design && snap.design.skus || []).forEach(s=>{ if(s.prop || !s.accepted) return;
      const f=window.HL_FIXTURE && HL_FIXTURE(s.id), w=f && window.HL_WIRING_OF && HL_WIRING_OF(f); if(!w) return;
      const r=roomNear(rooms, s.x, s.y), p=r && plain[rooms.indexOf(r)]; if(p) p.points.push({ code:w.code, rate:w.rate || w.price || 0 }); });
    return E.services(plain, window).items || [];
  }
  const SVC_NAME={ falseCeiling:'False ceiling', painting:'Painting', wallpaper:'Wallpaper', lighting:'Lighting', electrical:'Electrical work', glassPanel:'Lacquered glass panelling', wiring:'Wiring point' };
  function orderOf(snap, x){
    const rooms=(snap.plan && snap.plan.rooms) || [], out=[], at={};
    const push=(section, code, item, room, qty, unit, note)=>{ const k=[section, code, item, room, unit, note].join('|');
      if(at[k]){ at[k].qty=r1(at[k].qty+qty); return; } out.push(at[k]={ section, code:code || null, item, room, qty:r1(qty), unit, note:note || '' }); };
    // furniture, TVs, appliances, fans, ACs and lights in the quote: an option (not in the price) is not ordered
    (snap.design && snap.design.skus || []).forEach(s=>{ if(!s.accepted) return;
      const M=(typeof SKU_META!=='undefined' && SKU_META[s.id]) || {}, S=(typeof SKUS!=='undefined' && SKUS[s.id]) || {}, hl=M.hl || catalogueItem(s.id) || {};
      const fx=window.HL_FIXTURE && HL_FIXTURE(s.id);
      const c=hl.code || '', sec=fx ? 'Fans, ACs and lights' : /^APL-/.test(c) ? 'Appliances' : /^LF-TV/.test(c) ? 'TVs' : /^PROP-/.test(c) ? 'Decor' : 'Furniture';
      push(sec, hl.code, M.n || S.name || hl.name || s.id, (roomNear(rooms, s.x, s.y)||{}).label || 'Other', 1, 'no', hl.code ? '' : 'a sample item, not in the catalogue'); });
    x.appliances.forEach(a=>push('Appliances', a.code, a.name+(a.brand ? `, ${a.brand}` : ''), a.room, 1, 'no', a.code ? '' : 'priced from the brand list: no catalogue item'));
    x.curtains.forEach(c=>push('Curtains and blinds', c.code, c.name, c.room, 1, 'no', `${c.w} x ${c.h} mm, made to the window`));
    x.site.forEach(c=>push('Site work', c.code, c.name, c.room, 1, 'no', `${c.w} x ${c.h} mm, made and fitted by its vendor`));
    x.internals.forEach(c=>push('Wardrobe internals', c.code, c.name, c.room, 1, 'no', `in ${c.unit}, a ${c.w} mm bay`));
    x.glass.forEach(g=>push('Glass, mirror and finished fronts', g.code, g.item, g.room, g.qty, g.unit, `${g.unitId}, cut to size`));
    servicesOf(snap).forEach(it=>push('Services', it.code, SVC_NAME[it.cat] || it.cat, it.lbl, it.qty || 1, it.unit || 'no', it.code ? '' : 'priced off the rate card'));
    return out;
  }

  /* ---------------- the BOM ---------------- */
  // a coastal city's wet units take stainless hinges of 96 h salt spray (ISO 9227; EN 1670 grade 3; Hettich Veosys 120 h)
  const COAST=/mumbai|thane|chennai|kochi|cochin|ernakulam|goa|panaji|vizag|visakhapatnam|kolkata|mangalore|mangaluru/i;
  // a unit at heat (a deflector beside it where membrane fronts are), and at water, steam or heat (PUR edge glue)
  const HEAT=/\boven\b|microwave|\botg\b|dish ?washer/i, HOT=/\bsink\b|\bhob\b|\boven\b|microwave|\botg\b|dish ?washer|vanity|utility|wash ?basin/i;
  let COASTAL=false;
  // the panel a unit takes at one open end, as cut here ({ part, L, W } mm), or null when it takes none: its visible side
  // panel, or a wardrobe filler's side panel. The quote prices them on the unit (js/hl_complete.js HL_SIDE_PANELS)
  function sidePanelOf(m){
    const u=unitsOf({ plan:{ rooms:[] }, design:{ modules:[m] } }).units[0]; if(!u) return null;
    u.ends=1; const p=panelsOf(u).P.find(x=>/^(Visible|Filler) side panel$/.test(x.part));
    return p ? { part:p.part, L:p.L, W:p.W } : null;
  }
  function compute(snap){
    const city=(snap.project||{}).city || ((window.currentCustomer||{}).roster||{}).city || ((window.currentCustomer||{}).salesforce||{}).city || '';
    COASTAL=COAST.test(city);
    const { units, counters, appliances, curtains, site, internals }=unitsOf(snap);
    // one plinth along a kitchen: its units on legs set at its own line's plinth (most of its units', ties the higher), so
    // one skirting runs under them all (HomeLane's design check, skirting heights; 5 Nov 2026: the handle line's slim tall
    // pull-out, on 110 mm, stood beside Gola units on 130). A unit of the other line keeps its carcass, its legs set to it
    const kitchenBox=u=>/^(Base|Tall)$/.test(u.group) && /^(k|gola)/.test(u.role) && u.plinth, kit={};
    units.filter(kitchenBox).forEach(u=>{ const r=kit[u.room]||(kit[u.room]={}); r[u.plinth]=(r[u.plinth]||0)+1; });
    units.filter(kitchenBox).forEach(u=>{ const r=kit[u.room]; u.legs=+Object.keys(r).sort((a,b)=>r[b]-r[a] || b-a)[0]; });
    // a wardrobe's filler stands on the skirting of the wardrobes beside it, which runs on under it (PD, 7 Nov 2026, as the
    // 3D draws it: js/hl_catalogue.js fillerOnSkirting); where they stand on none, it runs to the floor as before
    const wardSk=u=>u.group==='Wardrobe' && u.mount<50 && !/Filler$|Loft$|^wardrobeLoft|^loft/.test(u.role) && !(u.skSent && !u.sk) ? (u.sk ? u.sk.h_mm : C.skirt) : 0;
    units.filter(u=>/^(wardrobe|sliding)Filler$/.test(u.role) && u.mount<50).forEach(u=>{ u.fsk=Math.max(0, ...units.filter(w=>w.room===u.room).map(wardSk)); });
    const panels=[], hardware={}, glass=[];
    units.forEach(u=>{ const { P, hw }=panelsOf(u);
      P.forEach((p,i)=>{ Object.assign(p, { unit:u.id, room:u.room, code:u.code, unitName:u.name, label:`${u.id}-P${String(i+1).padStart(2,'0')}`,
        faceCode:p.stock ? null : p.front ? u.faceCode : u.linerCode }); panels.push(p); });
      u.panels=P.reduce((t,p)=>t+p.qty,0);
      glass.push(...glassOf(u, P));
      hw.forEach(h=>{ const item=COASTAL && u.wet && /hinge/i.test(h.item) ? `${h.item}, stainless (96 h salt spray: a coastal city)` : h.item;   // ISO 9227, EN 1670 grade 3
        const k=item+'|'+h.unit; (hardware[k]=hardware[k]||{ item, unit:h.unit, code:h.code || null, qty:0, units:[] }).qty+=h.qty; hardware[k].units.push(u.id); if(!hardware[k].code && h.code) hardware[k].code=h.code; }); });
    // a membrane (foil) front lifts in heat: beside an oven, microwave or dishwasher in a kitchen with membrane fronts, a
    // pair of metal heat-deflector strips (polytec; Hafele 563.80.950 and 951; PD, 28 Oct 2026)
    units.filter(u=>HEAT.test(`${u.name} ${u.role}`) && units.some(o=>o.room===u.room && o.family==='membrane')).forEach(u=>{
      const k='Heat-deflector strips, beside an oven, microwave or dishwasher (membrane fronts)|pair';
      (hardware[k]=hardware[k]||{ item:k.split('|')[0], unit:'pair', code:'Hafele 563.80.950/951', qty:0, units:[] }).qty+=1; hardware[k].units.push(u.id); });
    Object.values(hardware).forEach(h=>{ h.qty=r1(h.qty); });
    // the sheets: one board, thickness and shade to a sheet, the nest optimised for this home (js/cutopt.js); aluminium
    // profile and glass are not cut from sheets
    const cut=panels.filter(p=>!p.bought && !p.stock);
    let cutPlan=null, boards;
    if(window.SCCutOpt){
      cutPlan=SCCutOpt.plan(cut);
      let n=0; cutPlan.groups.forEach(g=>{ g.first=n+1; n+=g.sheets; });                                       // the sheets numbered S1, S2 … across the home
      cut.forEach(p=>{ const at=cutPlan.where[p.label]||[]; p.sheet=[...new Set(at.map(a=>'S'+(cutPlan.groups[a.group].first+a.sheet-1)))].join(', '); });
      boards=cutPlan.groups.map(g=>({ material:g.board, t:g.t, shade:g.shade, front:g.front, sheets:g.sheets, pieces:g.pieces, areaSqft:g.areaSqft, yieldPct:g.yieldPct, generic:g.generic,
        grain:g.grain, joined:g.joined, oversize:g.oversize, first:g.first }));
    } else {
      const keyOf=p=>`${p.material}|${p.T}`;
      boards=[...new Set(cut.map(keyOf))].map(k=>{ const [material, t]=k.split('|'); const n=nest(cut.filter(p=>keyOf(p)===k)); return { material, t:+t, ...n }; }).sort((a,b)=>b.sheets-a.sheets);
    }
    // each board's code: the catalogue rate its material and thickness are priced at; a shade's, its Core Finish code
    const matKey={}; cut.forEach(p=>{ matKey[p.material]=p.mat; });
    const shadeCode={}; cut.forEach(p=>{ if(p.faceCode && !shadeCode[p.face]) shadeCode[p.face]=p.faceCode; });
    const linerCodes=[...new Set(cut.filter(p=>!p.front).map(p=>p.faceCode).filter(Boolean))];
    boards.forEach(x=>{ x.code=boardCode(matKey[x.material], x.t); x.shadeCode=x.front ? (shadeCode[x.shade] || null) : x.shade==='Liner' ? (linerCodes.join(', ') || null) : null; });
    // laminate: boards are faced before they are cut, so it follows the sheets: a decorative face and a balancing face for
    // each sheet of fronts (by shade), a liner on both faces of each carcass sheet of a board that doesn't come laminated
    const laminate=[], frontB=boards.filter(x=>x.front), linedB=boards.filter(x=>!x.front && x.shade==='Liner' && !/Pre-laminated/i.test(x.material));
    const sz=SHEET_SQFT;
    frontB.forEach(x=>{ const o=laminate.find(l=>l.shade===x.shade); if(o){ o.sheets+=x.sheets; o.areaSqft=r1(o.sheets*sz); return; }
      laminate.push({ item:`Decorative laminate, ${x.shade}`, shade:x.shade, code:shadeCode[x.shade] || null, sheets:x.sheets, areaSqft:r1(x.sheets*sz) }); });
    if(frontB.length){ const n=frontB.reduce((a,x)=>a+x.sheets, 0); laminate.push({ item:'Balancing laminate, 0.8 mm (inside of fronts)', code:'liner', sheets:n, areaSqft:r1(n*sz) }); }
    if(linedB.length){ const n=linedB.reduce((a,x)=>a+x.sheets, 0)*2; laminate.push({ item:'Liner laminate, 0.8 mm, both faces (carcass)', code:linerCodes.join(', ') || 'liner', sheets:n, areaSqft:r1(n*sz) }); }
    // edge band, by the metre, in each front's shade (ordered by shade) and the carcass's
    const edge={ front:0, carcass:0, byShade:[] }, eb={};
    // the glue (PD, 28 Oct 2026; Henkel, Jowat, Egger): PUR on a unit at water, steam or heat, EVA hot melt elsewhere
    const hotUnit=id=>{ const u=units.find(x=>x.id===id); return !!u && (u.wet || HOT.test(`${u.name} ${u.role}`)); };
    cut.forEach(p=>{ const e=p.edges; const m=((e[0] ? p.L : 0)+(e[1] ? p.L : 0)+(e[2] ? p.W : 0)+(e[3] ? p.W : 0))*p.qty/1000; if(!m) return;
      const thick=e.some(x=>x>=2), shade=thick ? p.face : 'Carcass', glue=hotUnit(p.unit) ? 'PUR' : 'EVA', k=(thick ? 'f|' : 'c|')+shade+'|'+glue;
      if(thick) edge.front+=m; else edge.carcass+=m;
      const o=eb[k]||(eb[k]={ item:`PVC edge band, ${thick ? C.edge.front : C.edge.carcass} mm, ${thick ? shade : 'carcass'}, ${glue} glue`, t:thick ? C.edge.front : C.edge.carcass, shade, glue,
        code:`${thick ? 'edge_band.thick' : 'edge_band.thin'}${(thick ? shadeCode[shade] : linerCodes[0]) ? ' · '+(thick ? shadeCode[shade] : linerCodes.join(', ')) : ''}`, m:0 }); o.m+=m; });
    edge.byShade=Object.values(eb).map(o=>Object.assign(o, { m:Math.round(o.m) })).sort((a,b)=>b.t-a.t || b.m-a.m);
    // aluminium and wooden glass shutters, made in-house: the profile lengths and the panes they take
    const prof=panels.filter(p=>p.stock==='profile'), panes=panels.filter(p=>p.stock==='glass');
    const glassBy={}; panes.forEach(p=>{ const o=glassBy[p.material]||(glassBy[p.material]={ item:p.material, code:p.stockCode, panes:0, areaSqft:0 }); o.panes+=p.qty; o.areaSqft=r1(o.areaSqft+sqft(p.L*p.W)*p.qty); });
    const shutters={ count:panes.reduce((t,p)=>t+p.qty,0), aluminium:panes.filter(p=>units.find(u=>u.id===p.unit && u.alu)).reduce((t,p)=>t+p.qty,0),
      profile:prof.length ? { item:prof[0].material, code:prof[0].stockCode, pieces:prof.reduce((t,p)=>t+p.qty,0), m:r1(prof.reduce((t,p)=>t+p.L*p.qty,0)/1000) } : null,
      glass:Object.values(glassBy), units:[...new Set(panes.map(p=>p.unit))].map(id=>{ const u=units.find(x=>x.id===id); return { unit:id, room:u.room, code:u.code, name:u.name, alu:u.alu, panes:panes.filter(p=>p.unit===id).reduce((t,p)=>t+p.qty,0) }; }) };
    const bought=[
      ...counters.map(c=>({ item:c.kind, code:c.code || null, room:c.room, qty:r1(sqft(c.L*c.D)), unit:'sq ft', note:`${c.L} x ${c.D} mm, ${c.t} mm`+(c.pieces ? `; ${c.pieces.length} ${c.pieces.length>1 ? 'slabs' : 'slab'} ${c.pieces.join(' + ')} mm${c.joints.length ? `, joints at ${c.joints.join(', ')} mm` : ''}${c.cutouts.length ? `; cut-outs: ${c.cutouts.map(k=>`${k.kind} ${k.x0} to ${k.x1}`).join(', ')}` : ''}${c.notes && c.notes.length ? `; ${c.notes.join('; ')}` : ''}` : '') })),
    ];
    // the PVC skirting over the legs, room by room: under every unit on legs (the kitchen's base and tall units, and any unit
    // the catalogue prices on a skirting: a puja unit, a shoe rack) and the floor fillers between them, one height to a room
    // (5 Nov 2026: the fillers and the puja and foyer units were left out of its length)
    // and round a kitchen run's open end, back to the wall under its visible side (PD, 14 Nov 2026: "the kitchen base units'
    // sides don't have fillers at the bottom"; the 3D draws it: js/hl_catalogue.js plinthReturns)
    const onLegs=units.filter(u=>/^(Base|Tall)$/.test(u.group) || u.skirting), floorFill=units.filter(u=>/^(k|gola)\w*Filler$/.test(u.role) && !/Wall/.test(u.role) && u.mount<300 && onLegs.some(o=>o.room===u.room)), skirt={}, rets={};
    onLegs.concat(floorFill).forEach(u=>{ const r=PLINTH_RETURN(u) ? (u.ends||0) : 0; skirt[u.room]=(skirt[u.room]||0)+u.w+r*u.d; if(r) rets[u.room]=(rets[u.room]||0)+r; });
    // a cylinder unit's length of it is removable (PD, 12 Dec 2026: "It's supposed to have a skirting, but with a removable
    // skirting"): clipped on, not fixed, so the gas cylinder can be got at; the catalogue has no line for the clips yet, so
    // they are said on the line, never priced
    const CYL=u=>/cylinder/i.test(u.name||'');
    Object.entries(skirt).forEach(([room, mm])=>{ const on=onLegs.filter(u=>u.room===room), fl=floorFill.filter(u=>u.room===room), cyl=on.filter(CYL);
      bought.push({ item:`Skirting (PVC), ${Math.max(...on.map(u=>u.legs || u.plinth || C.legs))} mm, over the legs`, code:'hardware.skirting_m', room, qty:r1(mm/1000), unit:'m', note:`${on.length} unit${on.length>1 ? 's' : ''} on legs${fl.length ? ` and ${fl.length} filler${fl.length>1 ? 's' : ''}` : ''}${rets[room] ? `, returned at ${rets[room]} open end${rets[room]>1 ? 's' : ''}` : ''}${cyl.length ? `; removable (clipped on, not fixed) in front of ${cyl.map(u=>u.id).join(', ')}, the cylinder unit${cyl.length>1 ? 's' : ''}: clips not in the catalogue yet, not priced` : ''}` }); });
    const order=orderOf(snap, { appliances, curtains, site, internals, glass });
    const hw=Object.values(hardware).sort((a,b)=>a.item.localeCompare(b.item));
    const sheets=boards.reduce((t,b)=>t+b.sheets,0);
    // every line with no code, so ordering can see what it must look up by hand
    const uncoded=[...units.filter(u=>!u.code).map(u=>u.name), ...laminate.filter(l=>!l.code).map(l=>l.item), ...hw.filter(h=>!h.code).map(h=>h.item), ...order.filter(o=>!o.code).map(o=>o.item)];
    const summary={ units:units.length, panels:panels.filter(p=>!p.stock).reduce((t,p)=>t+p.qty,0), sheets, genericSheets:cutPlan ? cutPlan.genericSheets : null, boards:boards.map(b=>({ material:b.material, t:b.t, shade:b.shade || null, sheets:b.sheets })),
      edgeFrontM:Math.round(edge.front), edgeCarcassM:Math.round(edge.carcass), hardwareItems:hw.reduce((t,h)=>t+(h.unit==='no' ? h.qty : 0),0), bought:bought.length,
      glassShutters:shutters.count, aluShutters:shutters.aluminium, profileM:shutters.profile ? shutters.profile.m : 0, orderLines:order.length, uncoded:[...new Set(uncoded)].length };
    return { construction:C, units, panels, boards, laminate, edge, hardware:hw, bought, shutters, order, uncoded:[...new Set(uncoded)], summary, cutPlan };
  }

  /* ---------------- on screen, CSV, Homebook ---------------- */
  const esc=s=>String(s==null?'':s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const code=c=>c ? `<code style="font-size:10.5px;background:#f1f3f7;border-radius:4px;padding:1px 5px;white-space:nowrap">${esc(c)}</code>` : `<span style="color:#b45309;font-size:11px">${NO_CODE}</span>`;
  const STOCK={ profile:'aluminium shop', glass:'glass, cut to size' };
  const TABS=[['summary','Summary'],['sheets','Sheets'],['cut','Cut list'],['shutters','Glass shutters'],['hw','Hardware'],['bought','Bought out'],['order','Order list']];
  const edgeTxt=e=>{ const n=['L1','L2','W1','W2']; const on=e.map((x,i)=>x ? `${n[i]} ${x}` : '').filter(Boolean); return on.length ? on.join(', ') : '-'; };
  function html(b, tab){
    const k=(n,v)=>`<div class="bm-k"><span>${n}</span><b>${v}</b></div>`;
    const plan=b.cutPlan, saves=plan && plan.saved>0 ? ` <span style="font-size:11px;color:#1d6b43">${plan.saved} fewer than a plain nest</span>` : '';
    const advice=plan && plan.advice.length ? `<div class="bm-note" style="background:#fff8ec;border:1px solid #f1dfbd;border-radius:9px;padding:9px 11px;color:#5b4310"><b>Sheets bought for a few pieces</b><br>${plan.advice.map(a=>esc(a)).join('<br>')}</div>` : '';
    const summary=`<div class="bm-kpis">${k('Units', b.summary.units)}${k('Panels', b.summary.panels)}${k('Sheets (8 x 4)', b.summary.sheets+saves)}${k('Edge band, fronts', b.summary.edgeFrontM+' m')}${k('Edge band, carcass', b.summary.edgeCarcassM+' m')}${k('Hardware pieces', b.summary.hardwareItems)}${b.summary.glassShutters ? k('Glass shutters, made here', b.summary.glassShutters) : ''}${k('To order', b.summary.orderLines+' lines')}</div>
      ${b.uncoded && b.uncoded.length ? `<div class="bm-note" style="background:#fff8ec;border:1px solid #f1dfbd;border-radius:9px;padding:9px 11px;color:#5b4310"><b>${b.uncoded.length} line${b.uncoded.length>1?'s':''} with no code yet</b>, to look up by hand when ordering: ${b.uncoded.map(x=>esc(x)).join(', ')}</div>` : ''}
      ${advice}
      <h3>Sheets, 8 x 4 ft: one board, thickness and shade to a sheet</h3><table><tr><th>Board</th><th>Code</th><th class="n">Thickness</th><th>Shade</th><th>Shade code</th><th class="n">Sheets</th><th class="n">Pieces</th><th class="n">Panel area</th><th class="n">Yield</th><th>Notes</th></tr>
        ${b.boards.map(x=>`<tr><td>${esc(x.material)}</td><td>${code(x.code)}</td><td class="n">${x.t} mm</td><td>${esc(x.shade==='Liner' ? 'Carcass (liner)' : x.shade==='plain' ? 'Plain' : x.shade || '')}</td><td>${code(x.shadeCode)}</td><td class="n">${x.sheets}${x.first ? ` <span style="color:#8a8f96">S${x.first}${x.sheets>1 ? '-'+(x.first+x.sheets-1) : ''}</span>` : ''}</td><td class="n">${x.pieces}</td><td class="n">${x.areaSqft} sq ft</td><td class="n">${x.yieldPct}%</td>
          <td>${esc([x.grain ? 'grain kept' : '', x.joined ? `${x.joined} joined lengths` : '', x.oversize ? `${x.oversize} too big for a sheet` : '', x.generic!=null && x.generic>x.sheets ? `a plain nest needs ${x.generic}` : ''].filter(Boolean).join(', '))}</td></tr>`).join('')}</table>
      <h3>Laminate</h3><table><tr><th>Laminate</th><th>Code</th><th class="n">Sheets (8 x 4)</th><th class="n">Area</th></tr>${b.laminate.map(x=>`<tr><td>${esc(x.item)}</td><td>${code(x.code)}</td><td class="n">${x.sheets}</td><td class="n">${x.areaSqft} sq ft</td></tr>`).join('')}</table>
      <h3>Edge band, by shade</h3><table><tr><th>Edge band</th><th>Code</th><th class="n">Metres</th></tr>${(b.edge.byShade||[]).map(x=>`<tr><td>${esc(x.item)}</td><td>${code(x.code)}</td><td class="n">${x.m}</td></tr>`).join('')}<tr><td><b>Fronts, all four edges</b> · carcass, front edges</td><td></td><td class="n">${Math.round(b.edge.front)} · ${Math.round(b.edge.carcass)}</td></tr></table>
      <h3>Units</h3><table><tr><th>Unit</th><th>Room</th><th>SKU</th><th>Name</th><th class="n">W x D x H</th><th>Board</th><th>Fronts</th><th>Shade code</th><th class="n">Panels</th></tr>
        ${b.units.map(u=>`<tr><td>${u.id}</td><td>${esc(u.room)}</td><td>${code(u.code)}</td><td>${esc(u.name)}${u.stretched ? ' <i>(made to measure)</i>' : ''}${u.alu ? ' <i>(aluminium glass shutters)</i>' : ''}</td><td class="n">${u.w} x ${u.d} x ${u.h}</td><td>${esc(u.boardName)}</td><td>${esc(u.face)}</td><td>${code(u.faceCode)}</td><td class="n">${u.panels}</td></tr>`).join('')}</table>
      <div class="bm-note">Construction, from HomeLane's CIDs: ${C.t} mm board for carcass and shutters; ${C.back.t} mm backs in a groove (none on sink and aqua units, 18 mm from the front on open units); kitchen carcass ${C.depth.kitchen} mm deep, wall units ${C.depth.wall} mm (${C.depth.wallOpen} open, ${C.depth.wallGola} Gola); base and tall units on adjustable legs (6 under a blind corner) behind a skirting, the plinth 110 mm under the handle line and 130 under Gola so the counter is at 850 mm (EN 1116); shelves ${C.shelfSetback} mm back from the shutters; drawers on a metal-sided system (Hettich InnoTech), a ${C.drawer.bottom} mm bottom and a ${C.drawer.back} mm back, ${C.drawer.slide} mm a side for the system; lofts a ${C.loft.frame} mm frame with shutters, no carcass, a filler to the ceiling; aluminium glass shutters made here: a ${C.alu.frame} mm profile, mitred, each piece the door's full width or height, the ${C.glass} mm pane ${C.alu.pane} mm under the door each way (Storage CID; SKU Creator); a wooden glass shutter's frame 70 mm (SKU Creator's, ASSUMED). Edge band glued with PUR on sink, hob, oven, microwave, dishwasher and utility units, EVA elsewhere (Henkel, Jowat, Egger). Assumed where the CIDs are silent: ${C.gap} mm between kitchen shutters, ${C.railW} mm rippers. Boards and fronts are each unit's grade, as quoted. Sheets: ${plan ? `8 x 4 ft (2440 x 1220 mm), a ${plan.kerf} mm kerf and ${plan.trim} mm trim; the best of 13 nests for this home (MaxRects three ways, four orders, and a shelf nest); a wood-grain front keeps its grain along the sheet; a piece longer than a sheet is cut in lengths and joined (${plan.joint} mm a joint). Laminate follows the sheets: boards are faced before they are cut.` : `a shelf nest with a ${C.sheet.kerf} mm kerf and ${C.sheet.trim} mm trim.`}</div>`;
    let lastU=null;
    const cutRows=b.panels.map(p=>{ const head = p.unit!==lastU ? `<tr class="unit"><td colspan="11">${p.unit} · ${esc(p.room)} · ${esc(p.code)} · ${esc(p.unitName)}</td></tr>` : ''; lastU=p.unit;
      return head+`<tr><td>${p.label}</td><td>${esc(p.part)}</td><td class="n">${p.L}</td><td class="n">${p.W}</td><td class="n">${p.T}</td><td>${esc(p.material)}</td><td>${esc(p.face)}</td><td>${code(p.stock ? p.stockCode : p.faceCode)}</td><td>${esc(edgeTxt(p.edges))}${p.grain ? ` · grain ${esc(p.grain.toLowerCase())}` : ''}${p.note ? ` · ${esc(p.note)}` : ''}</td><td class="n">${p.qty}</td><td>${esc(p.sheet || STOCK[p.stock] || (p.bought ? 'bought' : ''))}</td></tr>`; }).join('');
    const cut=`<table><tr><th>Label</th><th>Part</th><th class="n">Length</th><th class="n">Width</th><th class="n">Thick</th><th>Board</th><th>Face</th><th>Code</th><th>Edge band (mm)</th><th class="n">Qty</th><th>Sheet</th></tr>${cutRows}</table>`;
    const hw=`<table><tr><th>Item</th><th>Code</th><th class="n">Qty</th><th>Unit</th><th>On units</th></tr>${b.hardware.map(h=>`<tr><td>${esc(h.item)}</td><td>${code(h.code)}</td><td class="n">${h.qty}</td><td>${h.unit}</td><td>${esc([...new Set(h.units)].join(', '))}</td></tr>`).join('')}</table>
      <div class="bm-note">Every fitting each unit is priced on in the catalogue (the quote's own list, held to its grade: Pre-lam takes plain hinges). A fitting by the metre runs the unit's made width. Codes are the catalogue rates the fittings are priced at; HomeLane's ERP item codes are not mapped to them yet.</div>`;
    const bought=`<table><tr><th>Item</th><th>Code</th><th>Room</th><th class="n">Qty</th><th>Unit</th><th>Note</th></tr>${b.bought.map(x=>`<tr><td>${esc(x.item)}</td><td>${code(x.code)}</td><td>${esc(x.room)}</td><td class="n">${x.qty}</td><td>${x.unit}</td><td>${esc(x.note)}</td></tr>`).join('')}</table>`;
    // glass shutters, made in-house: the profile and the glass to buy, unit by unit
    const S=b.shutters||{ count:0, glass:[], units:[] };
    const shut=!S.count ? '<div class="bm-note">No glass shutters in this design.</div>' : `<div class="bm-kpis">${k('Glass shutters', S.count)}${k('Aluminium', S.aluminium)}${S.profile ? k('Profile', S.profile.m+' m') : ''}${k('Glass', S.glass.reduce((t,g)=>t+g.areaSqft,0).toFixed(1)+' sq ft')}</div>
      <h3>To buy</h3><table><tr><th>Item</th><th>Code</th><th class="n">Pieces</th><th class="n">Qty</th></tr>${S.profile ? `<tr><td>${esc(S.profile.item)}, mitred 45°</td><td>${code(S.profile.code)}</td><td class="n">${S.profile.pieces}</td><td class="n">${S.profile.m} m</td></tr>` : ''}${S.glass.map(g=>`<tr><td>${esc(g.item)}, cut to size</td><td>${code(g.code)}</td><td class="n">${g.panes}</td><td class="n">${g.areaSqft} sq ft</td></tr>`).join('')}</table>
      <h3>By unit</h3><table><tr><th>Unit</th><th>Room</th><th>SKU</th><th>Name</th><th>Frame</th><th class="n">Shutters</th></tr>${S.units.map(x=>`<tr><td>${x.unit}</td><td>${esc(x.room)}</td><td>${code(x.code)}</td><td>${esc(x.name)}</td><td>${x.alu ? `Aluminium, ${C.alu.frame} mm` : 'Wood, 70 mm'}</td><td class="n">${x.panes}</td></tr>`).join('')}</table>
      <div class="bm-note">Made here: each aluminium shutter is four lengths of ${C.alu.frame} mm profile, mitred, each the door's full width or height (the hinge stile drilled for the hinges), with a ${C.glass} mm pane ${C.alu.pane} mm under the door each way. The cut list has every length and pane; the hinges and handles are in Hardware.</div>`;
    // the order list: what is in the quote and bought, not cut
    const secs=[...new Set((b.order||[]).map(o=>o.section))];
    const order=!secs.length ? '<div class="bm-note">Nothing to order beyond the factory\'s materials.</div>' : secs.map(sec=>`<h3>${esc(sec)}</h3><table><tr><th>Item</th><th>Code</th><th>Room</th><th class="n">Qty</th><th>Unit</th><th>Note</th></tr>${b.order.filter(o=>o.section===sec).map(o=>`<tr><td>${esc(o.item)}</td><td>${code(o.code)}</td><td>${esc(o.room)}</td><td class="n">${o.qty}</td><td>${esc(o.unit)}</td><td>${esc(o.note)}</td></tr>`).join('')}</table>`).join('')
      + `<div class="bm-note">Everything in the quote that is bought rather than made: options the customer has not taken are not here. Services are each room's, at the quantities they are priced on.</div>`;
    // every sheet drawn, with the pieces on it (hover: label, part, size)
    const sheetsH=!plan ? '<div class="bm-note">The sheet plan needs js/cutopt.js.</div>' : advice + plan.groups.map(g=>`<h3>${esc(g.board)} ${g.t} mm · ${esc(g.shade==='Liner' ? 'carcass (liner)' : g.shade==='plain' ? 'plain' : g.shade)} · ${g.sheets} sheet${g.sheets>1?'s':''}, ${g.yieldPct}% yield${g.grain ? ' · grain kept along the sheet' : ''}</h3>
      <div style="display:flex;flex-wrap:wrap;gap:12px">${g.layouts.map((L, i)=>`<div style="font-size:11px;color:#646363"><div style="margin-bottom:3px"><b style="color:#284180">S${g.first+i}</b> · ${L.placed.length} pieces · ${L.used}% used</div>${SCCutOpt.sheetSvg(g, i, 260)}</div>`).join('')}</div>`).join('')
      + `<div class="bm-note">Each sheet 8 x 4 ft (2440 x 1220 mm) with a ${plan.trim} mm trim and ${plan.kerf} mm kerf. Hatched: wood grain, kept along the sheet's length. The cut list says which sheet each piece is cut from.</div>`;
    const pane=(k, h)=>`<div class="bm-pane" style="display:${tab===k || tab==='all' ? 'block' : 'none'}">${tab==='all' ? `<h3>${TABS.find(t=>t[0]===k)[1]}</h3>` : ''}${h}</div>`;
    return pane('summary', summary)+pane('sheets', sheetsH)+pane('cut', cut)+pane('shutters', shut)+pane('hw', hw)+pane('bought', bought)+pane('order', order);
  }
  const csv=rows=>rows.map(r=>r.map(v=>{ const s=v==null ? '' : String(v); return /[",\n]/.test(s) ? `"${s.replace(/"/g,'""')}"` : s; }).join(',')).join('\n');
  function cutCsv(b, L){
    // every piece made here: board panels by sheet, aluminium profile lengths and glass panes (Stock says which shop)
    return csv([['Home','Customer','Version','Room','Unit','SKU','Unit name','Label','Part','Length mm','Width mm','Thickness mm','Board','Face','Code','Grain','Edge L1 mm','Edge L2 mm','Edge W1 mm','Edge W2 mm','Qty','Stock','Sheet (8x4)','Note'],
      ...b.panels.filter(p=>!p.bought).map(p=>[L.home, L.customer, 'v'+L.version, p.room, p.unit, p.code, p.unitName, p.label, p.part, p.L, p.W, p.T, p.material, p.face, (p.stock ? p.stockCode : p.faceCode) || NO_CODE, p.grain, ...p.edges, p.qty, p.stock ? STOCK[p.stock] : 'sheet', p.sheet || '', p.note || ''])]);
  }
  function bomCsv(b, L){
    const rows=[['Section','Item','Code','Thickness mm','Qty','Unit','Detail']], c=x=>x || NO_CODE;
    b.boards.forEach(x=>rows.push(['Board', `${x.material}${x.shade ? ', '+(x.shade==='Liner' ? 'carcass' : x.shade) : ''}`, [x.code, x.shadeCode].filter(Boolean).join(' · ') || NO_CODE, x.t, x.sheets, 'sheet 8x4', `${x.areaSqft} sq ft of panels, ${x.yieldPct}% yield, ${x.pieces} pieces${x.first ? `, sheets S${x.first}${x.sheets>1 ? '-S'+(x.first+x.sheets-1) : ''}` : ''}`]));
    b.laminate.forEach(x=>rows.push(['Laminate', x.item, c(x.code), '', x.sheets, 'sheet 8x4', `${x.areaSqft} sq ft`]));
    if(b.cutPlan) b.cutPlan.advice.forEach(a=>rows.push(['Advice', a, '', '', '', '', '']));
    (b.edge.byShade||[]).forEach(x=>rows.push(['Edge band', x.item, c(x.code), x.t, x.m, 'm', '']));
    const S=b.shutters||{ glass:[] };
    if(S.profile) rows.push(['Glass shutters, made here', `${S.profile.item}, mitred 45°`, c(S.profile.code), '', S.profile.m, 'm', `${S.profile.pieces} lengths for ${S.aluminium} aluminium shutters`]);
    S.glass.forEach(g=>rows.push(['Glass shutters, made here', `${g.item}, cut to size`, c(g.code), '', g.areaSqft, 'sq ft', `${g.panes} panes`]));
    b.hardware.forEach(h=>rows.push(['Hardware', h.item, c(h.code), '', h.qty, h.unit, [...new Set(h.units)].join(' ')]));
    b.bought.forEach(x=>rows.push(['Bought out', x.item, c(x.code), '', x.qty, x.unit, [x.room, x.note].filter(Boolean).join(', ')]));
    (b.order||[]).forEach(o=>rows.push([`To order: ${o.section}`, o.item, c(o.code), '', o.qty, o.unit, [o.room, o.note].filter(Boolean).join(', ')]));
    return csv([[`BOM: ${L.home || ''}, ${L.customer || ''}, quotation v${L.version}, locked ${String(L.at).replace('T',' ').slice(0,16)}`], ...rows]);
  }
  // what Homebook keeps with bom.version: the totals, and the cut list itself
  function forRoster(b){
    const P=b.cutPlan;
    return { records:b.summary.panels, modules:b.summary.units, sheets:b.summary.sheets,
      boards:b.boards.map(x=>({ material:x.material, thickness:x.t, shade:x.shade || null, sheets:x.sheets, areaSqft:x.areaSqft, yieldPct:x.yieldPct })),
      // the sheet plan as SpaceCraft made it (js/cutopt.js): Homebook's file maker reads it instead of nesting again
      cutPlan:P ? { stock:P.stock, kerf:P.kerf, trim:P.trim, joint:P.joint, sheets:P.sheets, genericSheets:P.genericSheets, saved:P.saved, advice:P.advice, source:'spacecraft',
        groups:P.groups.map(g=>({ board:g.board, thickness:g.t, shade:g.shade, pieces:g.pieces, sheets:g.sheets, first:g.first, yieldPct:g.yieldPct, method:g.method, grain:g.grain,
          layouts:g.layouts.map(L=>({ used:L.used, placed:L.placed.map(q=>[q.label, Math.round(q.x), Math.round(q.y), Math.round(q.w), Math.round(q.h), q.rot ? 1 : 0, q.joined ? 1 : 0]) })) })) } : null,
      laminate:b.laminate.map(x=>({ item:x.item, sheets:x.sheets, areaSqft:x.areaSqft })),
      edgeBand:{ frontM:Math.round(b.edge.front), carcassM:Math.round(b.edge.carcass), byShade:(b.edge.byShade||[]).map(x=>({ item:x.item, code:x.code, m:x.m })) },
      hardware:b.hardware.map(h=>({ item:h.item, code:h.code || null, qty:h.qty, unit:h.unit })), boughtOut:b.bought,
      // glass shutters made here (18 Oct 2026), and everything in the quote that is bought, not cut, with its code
      glassShutters:b.shutters ? { count:b.shutters.count, aluminium:b.shutters.aluminium, profile:b.shutters.profile, glass:b.shutters.glass } : null,
      order:(b.order||[]).map(o=>({ section:o.section, code:o.code, item:o.item, room:o.room, qty:o.qty, unit:o.unit, note:o.note || undefined })), uncoded:b.uncoded || [],
      cutList:b.panels.map(p=>({ label:p.label, unit:p.unit, room:p.room, code:p.code, part:p.part, L:p.L, W:p.W, T:p.T, board:p.material, face:p.face, faceCode:(p.stock ? p.stockCode : p.faceCode) || undefined, grain:p.grain || null, edges:p.edges, qty:p.qty, sheet:p.sheet || undefined, stock:p.stock || undefined, bought:p.bought || undefined })) };
  }

  window.SCBom={ compute, html, cutCsv, bomCsv, forRoster, panelsOf, sidePanelOf, nest, CONSTRUCTION, TABS };
})();
