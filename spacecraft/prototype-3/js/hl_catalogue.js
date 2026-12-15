/* ===================== SpaceCraft Canvas — HomeLane catalogue =====================
   Runs the canvas on HomeLane's own SKUs (data/hl_catalogue.js, exported from SKU Creator)
   instead of the generated demo kit. Each SKU becomes a modular unit (d2 'hl') that carries
   its real 3D model, size, price and materials, so wall snapping, the quotation, finishes and
   fit-to-budget all work unchanged. Loose furniture (sofas, beds, decor) stays as before.

   Loaded after modular.js + materials.js and before editor.js. Add ?catalogue=demo to the URL
   to run the original demo kit. */
(function(){
  const cat = window.HL_CATALOGUE;
  window.HL_MODE = !!(cat && cat.items && cat.items.length) && !/[?&]catalogue=demo\b/.test(location.search);
  if(!window.HL_MODE) return;

  const MM_FT = 1/304.8;
  window.HL_ROLE = {};                       // role -> [module ids], narrowest last
  window.HL_PROTO = {};                      // module id -> parsed GLB scene
  const ids = [];
  const closedRole = {};                     // role -> closed module ids (below)
  cat.items.forEach(it=>{
    // a kitchen unit's plinth where the catalogue leaves it out: the skirting it stands on, as the catalogue sends it
    // (SKU Creator V2's units from Nucleus carry their skirting, 100 mm, and no plinth_mm), so the cut list sets every
    // unit's legs at one plinth and HomeLane's filler and skirting checks have a plinth to read (PD, 6 Dec 2026; case 10)
    if(it.plinth_mm==null && /^(Base|Tall)$/.test(it.group||'') && /^(k|gola)/.test(it.role||'') && it.skirting && +it.skirting.h_mm>0) it.plinth_mm=+it.skirting.h_mm;
    const def = {
      id: it.id, n: it.name, room: it.room, kind: 'unit', d2: 'hl',
      wFt: it.w_mm*MM_FT, depthFt: it.d_mm*MM_FT, heightFt: it.h_mm*MM_FT, mountFt: (it.mount_mm||0)*MM_FT,
      price: it.price, finish: 'asis', shutterFt: 1.5,
      hl: it, mat: it.materials + ' · ' + it.code + (it.price_basis ? ' · price: '+it.price_basis : ''),
    };
    // a filler stretches to the gap it closes (25 to 150 mm) and is quoted as one piece
    if(/Filler$/.test(it.role)) Object.assign(def, { kind:'run', d2:'hlfill', lenFt:def.wFt, minLenFt:25*MM_FT });
    else if(it.sizes) def.sizes = it.sizes;                                              // made to measure inside its ranges (below)
    // a made-to-measure wardrobe the catalogue gives shallower than a wardrobe is (SKU Creator V2's hinged wardrobes, from
    // Nucleus: 371 mm with shutters, made 371 to 601) is laid at a wardrobe's depth, 600 mm or its deepest, priced at it
    // (HL_PRICE by its depth) and its loft made to it (15 Nov 2026: on V2 every bedroom's lofts were 371 mm deep, the
    // wardrobes' fronts bare under them)
    const dr=it.sizes && it.sizes.d;
    if(it.group==='Wardrobe' && /^wardrobe/i.test(it.role||'') && !/Loft|Filler|Panel|Lofted/.test(it.role||'') && dr && dr.built<560 && dr.max>=560){
      const step=dr.step||5, mm=Math.floor(Math.min(dr.max, 600)/step)*step; def.depthFt=mm*MM_FT; def.deepened={ from:dr.built, to:mm }; }
    MODULES[it.id] = def; ids.push(it.id);
    // closed to new designs (SKU Creator's catalogue): a saved design keeps it and it is quoted as before; a fresh
    // design takes it only when its role has nothing else (the catalogue warns of that before anyone closes it).
    // SKU Creator V2's patch (?catalogue=v2, PD 7 Nov 2026: follow V2 fully) sends two more: a unit V2 closed or doesn't
    // hold is in no fresh design even then (no_stand_in), and a family V2 placed by rule is the designer's to add, in
    // the finder and on the canvas, never in a fresh design (offer_only). This release sends neither
    if(it.closed){ def.closed = true; if(!it.no_stand_in) (closedRole[it.role] = closedRole[it.role] || []).push(it.id); }
    else if(!it.offer_only) (HL_ROLE[it.role] = HL_ROLE[it.role] || []).push(it.id);
  });
  // a kitchen's base filler stands on its line's plinth, as the fronts beside it do (the load rules of 28 Oct 2026: 110 mm
  // under the handle line, 130 under Gola, the counter at 850). SKU Creator still sends it from 100 mm, the legs before
  // them, so it stood 10 or 30 mm below the fronts (HomeLane's design check, filler height: 5 Nov 2026). Its top stays
  // where SKU Creator puts it, the fronts' top.
  [['kFiller', /^k/], ['golaFiller', /^gola/]].forEach(([role, line])=>{
    const n={}; cat.items.forEach(it=>{ if(it.plinth_mm && it.group==='Base' && line.test(it.role||'')) n[it.plinth_mm]=(n[it.plinth_mm]||0)+1; });
    const p=+Object.keys(n).sort((a,b)=>n[b]-n[a] || b-a)[0]; if(!p) return;
    cat.items.filter(it=>it.role===role && (it.mount_mm||0)<p && (it.mount_mm||0)+it.h_mm>p).forEach(it=>{ const d=MODULES[it.id];
      d.heightFt=((it.mount_mm||0)+it.h_mm-p)*MM_FT; d.mountFt=p*MM_FT; });
  });
  // one top line in a kitchen (SKU Creator's rule sc.kitchen.top-line, release 59: rules.kitchen.topLineMm): the tall
  // units' tops, the plinth and the 2000 mm tall carcass (2110 mm handle, 2130 Gola). A fresh kitchen hangs its wall row
  // with its tops on its kit's line, the microwave unit and the wall filler moving with it (HL_ON_LINE), so the lofts
  // made to the units below (HL_LOFT) sit in one line over tall and wall units alike (HomeLane's design check, the loft
  // line). The row is made at the line as modules of their own, <id>-m<mm>, found again by their id: the catalogue's
  // own wall units keep the height it sends (1400 mm), so a home saved before keeps its wall units under its lofts.
  // A catalogue from before release 59 sends no line, and a fresh kitchen hangs them there too
  const LINE = ((cat.rules||{}).kitchen||{}).topLineMm || null;
  window.HL_TOP_LINE = LINE;
  const sentTop = role => { const it=cat.items.find(x=>x.role===role); return it ? (it.mount_mm||0)+it.h_mm : null; };
  const lift = LINE ? { handle:LINE.handle-(sentTop('kWall')||LINE.handle), gola:LINE.gola-(sentTop('golaWall')||sentTop('kWall')||LINE.gola) } : null;
  const lineMade = (src, mMm) => { const S=MODULES[src], id=`${src}-m${mMm}`;
    if(!MODULES[id]) MODULES[id] = Object.assign({}, S, { id, src, onLine:true, mountFt:mMm*MM_FT, mat:S.mat+`, hung at ${mMm} mm (the kitchen's top line)` });
    return id; };
  window.HL_LINE_MADE = lineMade;
  window.HL_ON_LINE = (id, gola) => { const d=MODULES[id], it=d && !d.src && d.hl;
    if(!lift || !it || it.room!=='Kitchen' || !(it.group==='Wall' || it.role==='kWallFiller')) return id;
    const up = gola ? lift.gola : lift.handle;
    return up ? lineMade(id, Math.round((it.mount_mm||0)+up)) : id; };
  Object.entries(closedRole).forEach(([role, list])=>{ if(!(HL_ROLE[role]||[]).length) HL_ROLE[role] = list; });
  Object.values(HL_ROLE).forEach(list=> list.sort((a,b)=> MODULES[b].wFt-MODULES[a].wFt));

  // ---- retired SKUs (SKU Creator's catalogue release: discontinued, or off the canvas), at the version they last
  //      went out at: a saved home designed with one still shows it, marked discontinued (def.discontinued), so its
  //      designer can replace it (js/catalogue_sync.js). Never offered for a new design: no role, not in the palette.
  const retiredIds = [];
  (cat.retired||[]).forEach(it=>{
    if(MODULES[it.id]) return;
    MODULES[it.id] = {
      id: it.id, n: it.name+' (discontinued)', room: it.room, kind: 'unit', d2: 'hl', discontinued: true,
      wFt: it.w_mm*MM_FT, depthFt: it.d_mm*MM_FT, heightFt: it.h_mm*MM_FT, mountFt: (it.mount_mm||0)*MM_FT,
      price: it.price, finish: 'asis', shutterFt: 1.5, hl: it, mat: it.materials + ' · ' + it.code,
    };
    retiredIds.push(it.id);
  });
  window.HL_RETIRED = retiredIds;

  // ---- lofts are made to the unit under them. Per the Loft CID a loft is a frame and shutters in line with the
  //      wardrobe, wall-unit or tall-unit shutters below, so it takes that unit's width (and depth and top): the loft
  //      SKU with the same number of shutters, its model drawn to that width, priced pro rata by width. Where the unit
  //      needs another depth or fitting height than the SKU, the loft is that SKU made to it (a module derived from it,
  //      the same model and price basis, its id naming the depth and height, so a saved design finds it again).
  //      Over a handleless (Gola) unit the loft opens by a push, as the Gola units do (PD, 14 Oct 2026): the push-to-open
  //      lofts (LF&SPO) where the catalogue has them live, else the handle lofts as before.
  const handleLoftIds = [...new Set(['loft1','loft2','loftTall1','loftTall2','wardrobeLoft'].flatMap(r=>HL_ROLE[r]||[]))];
  const pushLoftIds = [...new Set(['loftPush1','loftPush2','loftPushTall1','loftPushTall2'].flatMap(r=>HL_ROLE[r]||[]))];
  const loftIds = [...handleLoftIds, ...pushLoftIds];
  const handleless = u => /^gola/.test((u && u.hl && u.hl.role) || '');
  const shuttersOf = def => { const n=def.n||'', code=(def.hl && def.hl.code)||'';
    if(/Blind|Corner|Microwave|Aqua/i.test(n)) return 1;                                  // one shutter shows on these
    const m = n.match(/(\d)\s*(?:Aluminium\s+)?(?:Glass\s+)?Shutter/i) || code.match(/(\d)S\b/);
    return m ? +m[1] : (def.wFt*304.8>=750 ? 2 : 1); };
  loftIds.forEach(id=>{ const d=MODULES[id]; d.toWidth=true;
    d.n = d.n.replace(/,\s*\d+ wide/, '') + ', made to width';
    d.mat += ' · made to the width of the unit below (Loft CID: shutters in line with it), priced pro rata by width from ' + d.hl.code; });
  // a loft made to a depth and fitting height (and a height of its own, under a ceiling a taller unit below leaves it)
  const loftMade = (src, dMm, tMm, hMm) => { const S=MODULES[src], hOwn=hMm && Math.abs(hMm-S.heightFt*304.8)>=3 ? hMm : null, id=`${src}-d${dMm}-t${tMm}${hOwn ? '-h'+hOwn : ''}`;
    if(!MODULES[id]) MODULES[id] = Object.assign({}, S, { id, src, depthFt:dMm*MM_FT, mountFt:tMm*MM_FT, ...(hOwn ? { heightFt:hOwn*MM_FT } : {}),
      mat:S.mat+`, made ${dMm} mm deep${hOwn ? `, ${hOwn} mm high` : ''} and fitted at ${tMm} mm` });
    return id; };
  window.HL_LOFT_MADE = loftMade;
  // a cabinet or open shelf hung over a WC set in the wall (its cistern concealed, the flush plate on the wall): the
  // vanity wall cabinet or open wall shelf made to the recess over it, <id>-wc<mount>-d<depth>[-h<height>], found again
  // by its id (js/hl_reveal.js wcCupboard; PD, 9 Nov 2026)
  const overWc = (src, tMm, dMm, hMm) => { const S=MODULES[src]; if(!S) return null; const id=`${src}-wc${tMm}-d${dMm}${hMm ? '-h'+hMm : ''}`;
    if(!MODULES[id]) MODULES[id] = Object.assign({}, S, { id, src, overWc:true, depthFt:dMm*MM_FT, mountFt:tMm*MM_FT, ...(hMm ? { heightFt:hMm*MM_FT } : {}),
      mat:S.mat+`, made ${dMm} mm deep${hMm ? `, ${hMm} mm high` : ''} and hung at ${tMm} mm, over the WC` });
    return id; };
  window.HL_OVER_WC = overWc;
  // the loft for a unit: { shutters, depthFt, topFt, heightFt } override what the unit itself says (a kitchen's loft
  // line keeps the wall units' depth and top over the microwave and corner units too; a loft over a unit made taller
  // is made lower, to fit under the ceiling)
  window.HL_LOFT = function(belowId, o){
    o = o||{}; const u=MODULES[belowId]; if(!u || !loftIds.length) return null;
    const n = o.shutters || shuttersOf(u), depth = o.depthFt || u.depthFt, top = o.topFt!=null ? o.topFt : (u.mountFt||0)+(u.heightFt||0);
    const kind = handleless(u) && pushLoftIds.length ? pushLoftIds : handleLoftIds.length ? handleLoftIds : loftIds;
    const same = kind.filter(id=>shuttersOf(MODULES[id])===n), pool = same.length ? same : kind;
    const src = pool.slice().sort((a,b)=> Math.abs(MODULES[a].depthFt-depth)-Math.abs(MODULES[b].depthFt-depth) || Math.abs(MODULES[a].mountFt-top)-Math.abs(MODULES[b].mountFt-top))[0];
    const S=MODULES[src], dMm=Math.round(depth*304.8), tMm=Math.round(top*304.8), hMm=o.heightFt ? Math.round(o.heightFt*304.8) : null;
    return (Math.abs(S.depthFt*304.8-dMm)<3 && Math.abs(S.mountFt*304.8-tMm)<3 && (!hMm || Math.abs(S.heightFt*304.8-hMm)<3)) ? src : loftMade(src, dMm, tMm, hMm);
  };
  // a unit id a saved home names that is made from another (a loft made to a unit: <loft>-d<mm>-t<mm>[-h<mm>]; a
  // closure on a loft: <closure>@<loft>) is made again from its id, so the home finds it whatever size it was made at
  window.HL_RESOLVE = function(id){
    if(MODULES[id]) return true;
    const at=String(id).indexOf('@');
    if(at>0){ const src=id.slice(0, at), rest=id.slice(at+1), mc=/^(.*)~c(\d+)$/.exec(rest), loft=mc ? mc[1] : rest, role=((MODULES[src]||{}).hl||{}).role;
      return !!(role && HL_RESOLVE(loft) && HL_CLOSURE(role, loft, src, mc ? +mc[2]/MMF : null)===id); }
    const ml=/^(.*)-m(\d+)$/.exec(id); if(ml && MODULES[ml[1]]) return lineMade(ml[1], +ml[2])===id;
    const mw=/^(.*)-wc(\d+)-d(\d+)(?:-h(\d+))?$/.exec(id); if(mw && MODULES[mw[1]]) return overWc(mw[1], +mw[2], +mw[3], mw[4] ? +mw[4] : null)===id;
    const m=/^(.*)-d(\d+)-t(\d+)(?:-h(\d+))?$/.exec(id); if(!m || !MODULES[m[1]]) return false;
    return loftMade(m[1], +m[2], +m[3], m[4] ? +m[4] : null)===id;
  };
  // the lofts a unit's width takes ([{ id, mm }]): one loft made to it when the loft SKU's width range allows (its own
  // number of shutters, else the other), else equal one-shutter lofts, in line with the doors below (a 1170 mm
  // two-door wardrobe takes two 585 mm one-shutter lofts: the two-shutter loft is made up to 1000)
  const maxOf = id => { const d=MODULES[id]; return d && d.sizes && d.sizes.w ? d.sizes.w.max : Infinity; };
  window.HL_LOFTS = function(belowId, mm, o){
    o = o||{}; const first=HL_LOFT(belowId, o); if(!first) return [];
    if(mm <= maxOf(first)+0.5) return [{ id:first, mm }];
    const other=HL_LOFT(belowId, Object.assign({}, o, { shutters:shuttersOf(MODULES[first])===1 ? 2 : 1 }));
    if(other && mm <= maxOf(other)+0.5) return [{ id:other, mm }];
    // in line with the doors below: the fewest equal lofts whose joints stand on its door lines (a 3-door 2400 slider
    // takes three 800 two-shutter lofts, not four 600s with joints mid-door; PD, 21 Oct 2026: "make wardrobes and lofts
    // the same size")
    const doors=doorsOf(MODULES[belowId]);
    for(let k=2;k<=doors;k++){ if(doors%k) continue; const each=mm/k, per=doors/k;
      const id=[per===1 ? 1 : 2, per===1 ? 2 : 1].map(n=>HL_LOFT(belowId, Object.assign({}, o, { shutters:n }))).find(x=>x && each<=maxOf(x)+0.5 && each>=minOf(x)-0.5);
      if(id) return Array.from({ length:k }, ()=>({ id, mm:each })); }
    const one=HL_LOFT(belowId, Object.assign({}, o, { shutters:1 })) || first, k=Math.ceil(mm/maxOf(one)-1e-9);
    return Array.from({ length:k }, ()=>({ id:one, mm:mm/k }));
  };
  const minOf = id => { const d=MODULES[id]; return d && d.sizes && d.sizes.w ? d.sizes.w.min : 0; };
  // a unit's doors: a sliding wardrobe's from its code (INSW-3DR, 4DSF), else its shutters
  const doorsOf = def => { if(!def) return 1; const code=(def.hl && def.hl.code)||'', m=code.match(/(\d)DR\b/) || code.match(/^(\d)D/) || String(def.n||'').match(/(\d)\s*Door/i); return m ? +m[1] : shuttersOf(def); };
  // every loft a unit in this catalogue can carry exists from the start (wall, tall and wardrobe units under 2.2 m)
  cat.items.forEach(it=>{ const top=(it.mount_mm||0)+it.h_mm; if(/^loft|Loft$/.test(it.role) || top<1800 || top>2200 || it.d_mm<300) return;
    [1, 2].forEach(n=>HL_LOFT(it.id, { shutters:n })); });

  // ---- loft closures (Frame and Shutter Loft CID V3), each made to the loft it closes: a side panel at an open end
  //      of a loft run (the loft's depth, from its underside up to the ceiling; shutter material), and a
  //      loft base under a loft with no unit below (the loft's depth, made to the run's width and priced pro rata; its
  //      visible panel under it; 1800 to 2300 wide, the one with a vertical at the door joint, also up to the ceiling).
  //      The CID: "Side visible panel is fixed on the frame and extends to the ceiling"; the loft's shutters stop short
  //      of it (at least 50 mm of filler space). The ceiling is the 3D view's wall height (9 ft).
  //      That filler space takes a loft top filler (the library's LTF: an 18 mm strip in the shutter material, 30 to 300
  //      high): from the loft's frame top to the ceiling, flush with its shutters, made to the run's width. A frame-and-
  //      shutter loft's frame is 100 mm short of its stated height (its shutter is H-100-2 in the library).
  //      An id names its loft (`<closure>@<loft>`), and every one a loft here can take exists from the start, so a
  //      saved design finds it again.
  const MMF = 304.8;
  // a unit's depth runs to its handles; its shutters stand 25 mm short of that. The catalogue's fillers are made to the
  // shutter line (HWF 578 deep beside 603 wardrobes, KWF 348 beside 373 wall units), and so are a loft's closures:
  // made to the loft's full depth they stood 25 mm proud of its shutters (PD, 13 Oct 2026). A push-to-open loft has no
  // handles, its shutters stand at its full depth, so its closures are made to that
  const SHUTTER_LINE = 25/MMF;
  // from: the closure a saved design names (<closure>@<loft>), made again from that unit even when it is closed now (8 Nov
  // 2026: on SKU Creator V2, which has no loft top filler yet, a saved home lost its own); else the role's first open one
  // ceilFt: how high joinery goes in its room (js/hl_complete.js HL_JOINERY_CEIL: under a false ceiling, its underside),
  // in the id as ~c<mm> where it isn't the wall's height
  window.HL_CLOSURE = function(role, loftId, from, ceilFt){
    const src=from && MODULES[from] ? from : (HL_ROLE[role]||[])[0], L=MODULES[loftId]; if(!src || !L) return null;
    const wallH=(typeof WALL_H==='number' ? WALL_H : 9), cMm=ceilFt ? Math.round(ceilFt*MMF) : null, own=cMm && Math.abs(cMm-wallH*MMF)>=3;
    const id=`${src}@${loftId}${own ? '~c'+cMm : ''}`; if(MODULES[id]) return id;
    const S=MODULES[src], base=/^loftBase/.test(role), vertical=role==='loftBaseKV', top=role==='loftTopFiller', thick=36/MMF;
    const line=/^loftPush/.test((L.hl||{}).role||'') ? 0 : SHUTTER_LINE;
    const ceil=own ? cMm/MMF : wallH, frameTop=(L.mountFt||0)+L.heightFt-100/MMF;
    if(top && ceil-frameTop < 30/MMF) return null;                                     // no filler space to close
    const mount=base ? (L.mountFt||0)-thick : top ? frameTop : (L.mountFt||0);
    // a side panel, and a base's vertical, runs up to the ceiling and not past it (7 Nov 2026: made to the loft's stated
    // height, which takes in the filler space, a 650 mm loft's panel at 2100 stood 7 mm into a 2743 mm ceiling and a kitchen
    // loft's at 2130 up to 47 mm); short of it only where the ceiling is lower than the loft's frame
    MODULES[id]=Object.assign({}, S, { id, src, fit:true, closureOf:loftId, depthFt:Math.max(L.depthFt-line, 100/MMF), mountFt:mount,
      heightFt: top ? Math.min(ceil-frameTop, 300/MMF) : base && !vertical ? S.heightFt : Math.max(ceil-mount, frameTop-mount),
      fitY: !base || vertical, fitZ: !top,                                             // a top filler stays 18 mm thick
      toWidth: base || top,                                                            // a base or top filler is made to the run's width
      mat: S.mat + ` · made to ${L.hl ? L.hl.code : 'the loft'} it closes (${Math.round(L.depthFt*MMF)} mm deep)` });
    return id;
  };
  // how high a loft goes (ft): under its room's false ceiling where it can be made down to it from where it sits, else to
  // the slab, the false ceiling then cut round it (js/hl_complete.js fcPlan; a sliding wardrobe made at 2100 or 2250 only,
  // a kitchen's wall row at 2130, leave a loft less than its least under a 2443 mm underside)
  window.HL_LOFT_CEIL_FOR = (room, d, mountFt) => { const H=(typeof WALL_H==='number' ? WALL_H : 9), c=window.HL_JOINERY_CEIL && room ? HL_JOINERY_CEIL(room) : H;
    if(c>=H-1e-6) return H; const sh=((d||{}).sizes||{}).h, least=sh ? sh.min : 400; return (c-(mountFt||0))*MMF>=least-0.5 ? c : H; };
  window.HL_LOFT_CEIL = g => { const d=MODULES[g.getAttr('modType')]||{}; return HL_LOFT_CEIL_FOR(typeof roomOf==='function' ? roomOf(g) : null, d, d.mountFt); };
  // a closure for a loft laid in a room, made to how high the loft goes
  window.HL_CLOSURE_AT = (role, loftG, from) => HL_CLOSURE(role, loftG.getAttr('modType'), from, HL_LOFT_CEIL(loftG));
  Object.keys(MODULES).filter(id=>{ const d=MODULES[id]; return d.toWidth && d.hl && /^loft|Loft$/.test(d.hl.role||'') && !d.closureOf; })
    .forEach(id=>['loftSideL','loftSideR','loftBaseK','loftBaseKV','loftTopFiller'].forEach(r=>HL_CLOSURE(r, id)));

  // counter top over each base run (HomeLane quotes carry it as its own line, ~₹700 a running foot)
  const baseTop = Math.max(...cat.items.filter(i=>i.role==='kBase'||i.role==='kHob').map(i=>i.h_mm)) || 820;
  MODULES.hlCounter = { n:'Counter top', room:'Kitchen', kind:'run', d2:'hlslab', depthFt:600*MM_FT, heightFt:20*MM_FT,
                        baseFt: baseTop*MM_FT, lenFt:6, minLenFt:1, pricePerFt:700, finish:'asis', mat:'Counter top, 18-20 mm over the base run' };
  // the tops over units built open-topped to stand under one (SKU Creator exports counter_top on them):
  // a vanity's 20 mm granite top, 40 mm past its shutters, with its counter-mount basin (Suspended Vanity CID,
  // New Suspended Vanity Modules 2025: top-mount sinks only), priced as the quote's counter top beside a vanity
  // (618 x 582 mm, Rs 3,534); a TV unit's counter top in its shutter finish, one piece over the run (Entertainment
  // Unit CID V4), priced as the quote's 900 x 452 mm counter top (Rs 1,751). The basin and tap are sanitaryware:
  // drawn, not quoted. baseFt is set where each is laid (hl_reveal), from the unit under it.
  MODULES.hlVanityTop = { n:'Vanity counter top with basin', room:'Bathroom', kind:'run', d2:'hlvtop', depthFt:618*MM_FT, heightFt:20*MM_FT,
                          baseFt:850*MM_FT, lenFt:2.6, minLenFt:1, pricePerFt:1743, finish:'asis',
                          mat:'Vanity counter top, 20 mm granite, 40 mm past the shutters (Suspended Vanity CID) · priced as the quote\'s counter top beside a vanity (618 x 582 mm, Rs 3,534) · counter-mount basin and tap drawn for the design, not quoted (sanitaryware)' };
  MODULES.hlTvTop = { n:'TV unit counter top', room:'Living', kind:'run', d2:'hlboard', depthFt:578*MM_FT, heightFt:18*MM_FT,
                      baseFt:500*MM_FT, lenFt:6, minLenFt:1, pricePerFt:593, finish:'asis',
                      mat:'Counter top, 18 mm in the shutter finish, one piece over the TV units (Entertainment Unit CID V4) · priced as the quote\'s 900 x 452 mm counter top (Rs 1,751)' };
  // appliances sit on that counter, not on the demo kit's 3.05 ft one
  if(MODULES.hob)  MODULES.hob.baseFt  = MODULES.hlCounter.baseFt + MODULES.hlCounter.heightFt;
  if(MODULES.sink) MODULES.sink.baseFt = MODULES.hlCounter.baseFt + MODULES.hlCounter.heightFt;

  // Modern loose furniture from SKU Creator replaces the external demo models. Each piece takes the
  // id the design rules already place (w_bed, tv, w_sofa3 ...), so every layout rule keeps working;
  // the alternates (king bed, 65" TV, sectional, marble table, 4-seater) are swapped in per brief.
  // Prices: the piece's live SKU Creator price (from the comparable HomeLane Store product); a piece with no
  // store match keeps SpaceCraft's placeholder for the same role (sets = table + its chairs).
  const OLD = Object.assign({}, SKU_META);
  const ROLE_ID = { bed:'w_bed', bedPremium:'hlf_bed_king', tv:'tv', tvPremium:'hlf_tv_65', sofa:'w_sofa3', sofaPremium:'w_sectional',
                    accentChair:'accentChair', coffee:'coffeeRound', coffeePremium:'hlf_coffee_round', dining6:'w_dining', dining4:'hlf_dining_4',
                    plant:'plantTall', island:'w_island' };
  const PRICE = { bed: OLD.w_bed && OLD.w_bed.p, bedPremium: OLD.w_bed && OLD.w_bed.p, tv: OLD.tv && OLD.tv.p, tvPremium: OLD.tv && OLD.tv.p,
                  sofa: OLD.w_sofa3 && OLD.w_sofa3.p, sofaPremium: OLD.w_sectional && OLD.w_sectional.p, accentChair: OLD.accentChair && OLD.accentChair.p,
                  coffee: OLD.coffee && OLD.coffee.p, coffeePremium: OLD.coffeeRound && OLD.coffeeRound.p,
                  dining6: OLD.w_dining && OLD.diningChair && OLD.w_dining.p + 6*OLD.diningChair.p, dining4: OLD.dining && OLD.diningChair && OLD.dining.p + 4*OLD.diningChair.p,
                  plant: OLD.plantTall && OLD.plantTall.p, island: OLD.w_island && OLD.w_island.p,
                  // compact homes: the demo 2-seater and side table; the rest scaled from the same role
                  sofaCompact: OLD.sofa2 && OLD.sofa2.p, coffeeCompact: OLD.coffeeRound && OLD.coffeeRound.p, sideTable: OLD.sideTable && OLD.sideTable.p,
                  dining2: OLD.dining && OLD.diningChair && Math.round(OLD.dining.p*0.5) + 2*OLD.diningChair.p, tvCompact: OLD.tv && Math.round(OLD.tv.p*0.6/1000)*1000 };
  const CAT = { bed:'Beds', bedPremium:'Beds', tv:'TV', tvPremium:'TV', sofa:'Seating', sofaPremium:'Seating', accentChair:'Seating',
                coffee:'Tables', coffeePremium:'Tables', dining6:'Dining', dining4:'Dining', plant:'Decor', island:'Kitchen',
                sofaCompact:'Seating', coffeeCompact:'Tables', sideTable:'Tables', dining2:'Dining', tvCompact:'TV' };
  const MAT = { bed:'Bouclé upholstery, channel-tufted headboard, floating base', bedPremium:'Walnut platform and slatted headboard, padded band',
                tv:'55-inch LED TV, wall-mounted, soundbar', tvPremium:'65-inch LED TV, wall-mounted, soundbar', sofa:'Bouclé upholstery, black metal legs',
                sofaPremium:'Charcoal upholstery, chaise, black metal legs', accentChair:'Solid walnut frame, upholstered', coffee:'Walnut top and shelf, black metal sleds',
                coffeePremium:'Marble top, fluted travertine base', dining6:'Walnut table, black metal legs, 6 upholstered chairs', dining4:'Oak table, black metal legs, 4 upholstered chairs',
                plant:'Planter with a tall plant', island:'Oak island, quartz top, breakfast overhang, 2 stools',
                sofaCompact:'Bouclé upholstery, black metal legs', coffeeCompact:'Walnut top, black metal pedestal', sideTable:'Marble top, black metal pedestal',
                dining2:'Oak table, black metal legs, 2 upholstered chairs', tvCompact:'43-inch LED TV, wall-mounted' };
  // a piece with no store match keeps a placeholder, scaled to its live sibling so the two stay in proportion
  const live = role => { const f=(cat.furniture||[]).find(x=>x.role===role); return f && f.live && f.price; };
  if(live('dining4') && PRICE.dining4 && PRICE.dining2) PRICE.dining2 = Math.round(live('dining4') * PRICE.dining2 / PRICE.dining4 / 100) * 100;
  // a piece approved in SKU Creator with no role here (an uploaded model) takes its category's shelf: furniture.sofas is Seating
  window.HL_CAT_OF = f => CAT[f.role] || (c => /bed|headboard|mattress/.test(c) ? 'Beds' : /sofa|chair|seat|bench|ottoman|recliner/.test(c) ? 'Seating' : /dining/.test(c) ? 'Dining'
    : /table|desk/.test(c) ? 'Tables' : /tv|television/.test(c) ? 'TV' : /light|lamp/.test(c) ? 'Lighting' : /kitchen|island/.test(c) ? 'Kitchen' : /decor/.test(c) ? 'Decor' : 'Storage')(String(f.category||'').toLowerCase());
  if((cat.furniture||[]).length){
    Object.keys(SKU_META).forEach(k=>{ if(k!=='nightstand') delete SKU_META[k]; });   // the old external models leave the catalogue
    if(SKU_META.nightstand) SKU_META.nightstand.c = '_placement';                    // kept only to mark bedside spots; swapped for the HL bedside
    cat.furniture.forEach(f=>{
      const id = ROLE_ID[f.role] || f.id;
      SKU_META[id] = { n: f.name, c: HL_CAT_OF(f), p: (f.live && f.price) || PRICE[f.role] || 0, hl: f, rotY: f.rot_y || 0 };
      // the piece's own model: inline, or a file beside the catalogue (glb_url) loaded when it is placed (js/editor.js);
      // either way never the demo model a role id (w_bed, tv) had before
      if(f.glb) window.SKU_GLB[id] = f.glb; else if(f.glb_url) delete window.SKU_GLB[id];
      if(window.LOOSE_MATERIAL) LOOSE_MATERIAL[id] = (MAT[f.role] || f.name) + (f.live ? ' · priced as its HomeLane Store match: ' + f.price_basis : ' · placeholder price');
    });
    window.HL_FURNITURE_IDS = ROLE_ID;
    CAT_ORDER.splice(0, CAT_ORDER.length, 'Modular', 'Beds', 'Seating', 'Tables', 'Dining', 'TV', 'Kitchen', 'Decor');
  }

  // ready-made appliances (live fridges from SKU Creator): loose items under Valence > Appliances, quoted at their store
  // price; HL_APPLIANCES maps each role (fridge1D, fridge2D, fridge2DLarge, fridgeSxS, fridge4D, fridge4DPremium) to its id
  window.HL_APPLIANCES = {};
  (cat.appliances||[]).forEach(a=>{
    SKU_META[a.id] = { n: a.name, c: 'Appliances', p: (a.live && a.price) || 0, hl: a, rotY: a.rot_y || 0 };
    window.SKU_GLB[a.id] = a.glb;
    if(window.LOOSE_MATERIAL) LOOSE_MATERIAL[a.id] = `${a.type} · ${a.brand}${a.price_basis ? ' · priced as ' + a.price_basis : ''}`;
    HL_APPLIANCES[a.role] = a.id;
  });
  // SKU Creator V2's own by default (PD, 15 Nov 2026: "Make the design place V2 [pieces] by default"): for each role V2 has
  // an appliance with its 3D for, the one nearest in price to the one the catalogue had, so a budget's tier still holds
  const v1Pick={ ...HL_APPLIANCES }, v2By={};
  (cat.appliances||[]).filter(a=>a.source==='v2' && a.role && !a.closed && a.price && (a.glb || a.glb_url) && !/\bwhite\b/i.test(a.name||'')).forEach(a=>{ (v2By[a.role]=v2By[a.role]||[]).push(a); });
  Object.keys(v2By).forEach(r=>{ const ref=+((SKU_META[v1Pick[r]]||{}).p)||0;
    HL_APPLIANCES[r]=v2By[r].slice().sort((x,y)=>(ref ? Math.abs(x.price-ref)-Math.abs(y.price-ref) : x.price-y.price) || String(x.id).localeCompare(String(y.id)))[0].id; });
  // every fridge with a model, by its kind read from its name (V2 sends most of the store's under fridge2D: its 653 L
  // side-by-side and 609 L French door among them), for a kitchen to take one of its kind's models, varied home to home
  // (PD, 15 Nov 2026: "We should have more 3D of the refrigerators, so let's plug those"; js/hl_reveal.js)
  const fridgeKind = a => { const n=String(a.name||'').toLowerCase(), w=a.w_mm||0;
    if(/single door/.test(n)) return 'fridge1D'; if(/side.?by.?side|almirah/.test(n)) return 'fridgeSxS'; if(/french door/.test(n)) return 'fridge4DPremium';
    if(/quad door|four door|\b4.?door/.test(n)) return 'fridge4D'; if(/double door|top freezer|convertible/.test(n)) return w>=690 ? 'fridge2DLarge' : 'fridge2D'; return a.role; };
  window.HL_FRIDGES = {};
  (cat.appliances||[]).filter(a=>/^fridge/.test(a.role||'') && (a.glb || a.glb_url) && !a.closed && (a.h_mm||0)>=1000 && (a.d_mm||0)<1000)   /* (V2 sends a few Samsung fridges 1780 mm deep and 716 high: their sizes swapped, left out) */.forEach(a=>{ const k=fridgeKind(a); (HL_FRIDGES[k]=HL_FRIDGES[k]||[]).push(a.id); });
  // V2's own fridges of a kind first, where it has any (15 Nov 2026)
  Object.keys(HL_FRIDGES).forEach(k=>{ const v2=HL_FRIDGES[k].filter(id=>((SKU_META[id]||{}).hl||{}).source==='v2'); if(v2.length) HL_FRIDGES[k]=v2; });

  // styling props (SKU Creator decor props): loose items for staging, not quoted (a store-priced prop shows its price in the palette)
  window.HL_PROP_NAMES = new Set();
  // a model uploaded in SKU Creator may face another way: rot_y (degrees) turns it to face front (+Z) here
  (cat.props||[]).forEach(p=>{ SKU_META[p.id] = {n:p.name, c:'Props', p:0, hl:p, rotY:p.rot_y||0}; window.SKU_GLB[p.id] = p.glb; HL_PROP_NAMES.add(p.name); });
  if((cat.props||[]).length && !CAT_ORDER.includes('Props')) CAT_ORDER.push('Props');

  // palette: the HomeLane SKUs by room, then the appliances that sit on them
  const ROOM_ORDER = ['Kitchen','Bedroom','Living','Bathroom'];
  ids.sort((a,b)=> ROOM_ORDER.indexOf(MODULES[a].room)-ROOM_ORDER.indexOf(MODULES[b].room));
  MOD_ORDER.splice(0, MOD_ORDER.length, ...ids, 'hob', 'sink', 'chimney');

  // ---- made to measure (SKU Creator's sizes): a unit is made to the space it stands in, inside its SKU's width,
  //      height and depth ranges and on their steps (a Nucleus module's ranges are the module library's). It is drawn
  //      part by part at that size (sizes.shape: doors grow, handles and side panels keep their size) and priced from its
  //      own published price, scaled by its cut-list cost at each size against its catalogue size (SKU Creator, market
  //      rates; pro rata when it has no cut list) and by its cost in the shutter finish it has (finishes). Lofts and
  //      closures are made to the unit they sit on instead, fillers to their gap; a discontinued unit stays as it was.
  // (a unit hung over a WC is its source made to measure, hung lower: js/hl_reveal.js wcCupboard)
  const sizedOf = def => def && def.d2==='hl' && def.sizes && !def.toWidth && !def.fit && !def.closureOf && !def.discontinued && (!def.src || def.overWc || def.onLine) ? def.sizes : null;
  // its range on an axis ('w', 'h', 'd': { min, max, step, built } in mm), or null when it is one size that way
  window.HL_SIZES = (def, axis) => { const s=sizedOf(def); return s ? (s[axis||'w'] || null) : null; };
  // the sizes it may be made at (mm): its steps from the min, the max and its catalogue size; null when too many to list
  const allowed = w => { if((w.max-w.min)/w.step>200) return null; const o=new Set([w.max, w.built]);
    for(let x=w.min; x<=w.max+1e-6; x+=w.step) o.add(Math.round(x)); return [...o].filter(x=>x>=w.min && x<=w.max).sort((a,b)=>a-b); };
  // the size it is made at for a wish (mm): the nearest allowed, or the largest that fits (down) or the smallest that covers (up)
  window.HL_SNAP = function(def, axis, mm, how){
    const w=HL_SIZES(def, axis); if(!w) return null; const all=allowed(w);
    if(all){ const ok=how==='down' ? all.filter(x=>x<=mm+0.5) : how==='up' ? all.filter(x=>x>=mm-0.5) : all;
      if(!ok.length) return how==='down' ? null : w.max;
      return how==='down' ? ok[ok.length-1] : how==='up' ? ok[0] : ok.reduce((b,x)=>Math.abs(x-mm)<Math.abs(b-mm) ? x : b, ok[0]); }
    const r=how==='down' ? Math.floor : how==='up' ? Math.ceil : Math.round, x=w.min+r((mm-w.min)/w.step-1e-9*(how==='up'?1:-1))*w.step;
    if(how==='down' && x<w.min) return null;
    return Math.min(w.max, Math.max(w.min, Math.round(x)));
  };
  window.HL_SNAP_W = (def, mm, how) => HL_SNAP(def, 'w', mm, how);
  // its cost at a size (mm), read off the line between the two sizes SKU Creator costed either side of it
  // past the sizes it was costed at (a V3 unit made wider than the code it is priced as, PD 14 Dec 2026: 1 mm steps over V3's
  // own range): pro rata from the nearest costed size, never flat at it; an estimate until V3 prices by material
  const costAt = (at, mm) => { if(mm<at[0][0]) return at[0][1]*mm/at[0][0]; for(let i=1;i<at.length;i++){ const [x1,y1]=at[i-1], [x2,y2]=at[i];
    if(mm<=x2) return y1+(y2-y1)*(mm-x1)/(x2-x1); } const [xl, yl]=at[at.length-1]; return yl*mm/xl; };
  const pastCosted = (at, mm) => at && at.length>1 && (mm<at[0][0]-1 || mm>at[at.length-1][0]+1);
  const pct = k => `${k>=1?'+':''}${Math.round((k-1)*1000)/10}%`;
  // the shutter finish a finish key is (SKU Creator's finish codes): a style's shade says it; SpaceCraft's own are
  // laminates and acrylics
  const BASE_FAMILY = { white:'laminate', oak:'laminate', walnut:'laminate', sage:'laminate', blue:'laminate', acrylic:'acrylic', graphite:'acrylic' };
  const FAM_NAME = { laminate:'laminate', 'high-gloss':'high-gloss laminate', acrylic:'acrylic', pu:'PU', glass:'lacquered glass', mirror:'mirror', membrane:'membrane', veneer:'veneer', prelam:'prelam' };
  window.HL_FAMILY = fk => { const f=fk && fk!=='asis' ? FINISHES[fk] : null; return f && !f.gone ? (f.fcode || BASE_FAMILY[fk] || null) : null; };
  // { price, k, lines, unoffered }: its price at its size (ft) and in its finish, and how (lines: for the designer)
  window.HL_PRICE = function(def, L, H, D, fk){
    const lines=[]; let k=1;
    if(def.toWidth && L && def.wFt){ k*=L/def.wFt; }                                                   // a loft or closure made to width: pro rata
    // a loft side panel made to the filler under it, narrower or wider than its 118 mm (PD, 6 Dec 2026: "Price the panel by
    // its width"; js/hl_reveal.js loftClosures): pro rata, as a closure made to width is (it has no cut list of its own)
    else if(def.closureOf && /^loftSide/.test((def.hl||{}).role||'') && L && def.wFt && Math.abs(L-def.wFt)*304.8>1){ const x=L/def.wFt; k*=x;
      lines.push(`${Math.round(L*304.8)} wide, made to the filler under it (catalogue ${Math.round(def.wFt*304.8)}): ${pct(x)} pro rata`); }
    const lh=def.toWidth && !def.closureOf && def.src && def.sizes && def.sizes.h, lmm=lh ? Math.round(def.heightFt*304.8) : 0;
    if(lh && Math.abs(lmm-lh.built)>1){ const at=def.sizes.at_h, ok=at && at.length>1, x=ok ? costAt(at, lmm)/costAt(at, lh.built) : lmm/lh.built; k*=x;   // a loft made lower or higher
      lines.push(`loft ${lmm} high (catalogue ${lh.built}): ${pct(x)} ${ok ? 'by its cut-list cost' : 'pro rata'}`); }
    const s=sizedOf(def);
    if(s) [['w',L,'wide'],['h',H,'high'],['d',D,'deep']].forEach(([a, ft, word])=>{
      const r=s[a]; if(!r || !ft) return; const mm=Math.round(ft*304.8); if(Math.abs(mm-r.built)<=1) return;
      const at=s[a==='w' ? 'at' : 'at_'+a], ok=at && at.length>1, x=ok ? costAt(at, mm)/costAt(at, r.built) : mm/r.built; k*=x;
      lines.push(`${mm} ${word} (catalogue ${r.built}): ${pct(x)} ${ok ? (pastCosted(at, mm) ? `past the sizes it was costed at (${at[0][0]} to ${at[at.length-1][0]}): pro rata from the nearest, an estimate` : 'by its cut-list cost (SKU Creator, market rates)') : 'pro rata, no cut list to cost it'}`); });
    const fam=HL_FAMILY(fk), F=def.hl && def.hl.finishes; let unoffered=null;
    if(fam && F && F.cost && fam!==F.base){
      if(F.cost[fam] && F.cost[F.base]){ const x=F.cost[fam]/F.cost[F.base]; k*=x; lines.push(`${FAM_NAME[fam]||fam} shutters (its price is in ${FAM_NAME[F.base]||F.base}): ${pct(x)} by its cost`); }
      else { unoffered=fam; lines.push(`${FAM_NAME[fam]||fam} shutters are not offered on ${def.hl.code} in SKU Creator: priced as ${FAM_NAME[F.base]||F.base}`); } }
    // to the rupee, past float noise: a width saved as px/FT and the same width as whole mm must price the same at a half rupee
    return { price:Math.round(Math.round(def.price*k*1e6)/1e6), k, lines, unoffered };
  };
  // which of its sizes are made to measure (made: { w, h, d }), kept with the home: a size that is not the catalogue's
  // was made to measure (the designer, the reveal), and stays; recorded each time it is priced
  const AXES = [['w','wft','wFt'], ['h','hft','heightFt'], ['d','dft','depthFt']];
  window.HL_MARK = function(g){
    const d=MODULES[g.getAttr('modType')]; if(!sizedOf(d)) return;
    const m={}; AXES.forEach(([a, at, df])=>{ const v=g.getAttr(at); if(v && Math.abs(v-d[df])*304.8>0.5) m[a]=true; });
    g.setAttr('made', Object.keys(m).length ? m : null);
  };
  // a unit opened from a saved home: what was made to measure stays; any other size is the catalogue's now (a home
  // saved under an older release keeps no stale size), its back still on the wall
  window.HL_SETTLE = function(g){
    const d=MODULES[g.getAttr('modType')];
    if(d && d.closureOf){ const D0=g.getAttr('dft');                                  // a loft's closure saved at another depth (before it stood at the
      if(D0==null || Math.abs(D0-d.depthFt)*304.8<=0.5) return;                       // shutter line): made to its depth now, its back still on the wall
      const r=g.rotation()*Math.PI/180, sh=(d.depthFt-D0)*FT/2; g.setAttr('dft', d.depthFt); g.offsetY(d.depthFt*FT/2);
      g.position({ x:g.x()-Math.sin(r)*sh, y:g.y()+Math.cos(r)*sh }); return; }
    if(!sizedOf(d)) return;
    const made=g.getAttr('made')||{}, D0=g.getAttr('dft');
    AXES.forEach(([a, at, df])=>{ if(!made[a] && g.getAttr(at)!=null && Math.abs(g.getAttr(at)-d[df])*304.8>0.5) g.setAttr(at, d[df]); });
    const D1=g.getAttr('dft'), r=g.rotation()*Math.PI/180, sh=(D1-D0)*FT/2;
    g.offsetX(g.getAttr('wft')*FT/2); g.offsetY(D1*FT/2);
    if(Math.abs(sh)>1e-6) g.position({ x:g.x()-Math.sin(r)*sh, y:g.y()+Math.cos(r)*sh });
  };
  // width alone, as before (the panel's note)
  window.HL_SIZED_PRICE = (def, Lft) => { const r=HL_PRICE(def, Lft, null, null, null); return { price:r.price, basis:r.lines[0] || null }; };
  // its name at the width it is made (a catalogue name says its width: "…, 1000 wide")
  window.HL_NAME = function(def, wft){
    const s=sizedOf(def); if(!s || !s.w || !wft) return def.n; const mm=Math.round(wft*304.8); if(Math.abs(mm-s.w.built)<=1) return def.n;
    return /\b\d+ wide\b/.test(def.n) ? def.n.replace(/\b\d+ wide\b/, `${mm} wide`) : `${def.n}, ${mm} wide`;
  };
  // the model at another size, part by part (sizes.shape): each part's extent on an axis read off the lines between the
  // sizes SKU Creator sampled, so a door grows with the unit while a handle, hinge or side panel keeps its size and
  // moves with its edge. An axis it has no shape for is scaled as a whole. tgt: { x, y, z } in mm (null: as built)
  const extentAt = (sh, i, x) => { const v=sh.v, e=sh.e[i]; let j=1; while(j<v.length-1 && x>v[j]) j++;
    const a=j-1, t=Math.min(v[v.length-1], Math.max(v[0], x)), f=v[j]===v[a] ? 0 : (t-v[a])/(v[j]-v[a]);
    return [e[2*a]+(e[2*j]-e[2*a])*f, e[2*a+1]+(e[2*j+1]-e[2*a+1])*f]; };
  function reshape(obj, def, tgt){
    const S=def.sizes||{}, sh=S.shape||{}, parts=[]; obj.traverse(o=>{ if(o.isMesh) parts.push(o); });
    const built={ x:(S.w||{}).built || def.wFt*304.8, y:(S.h||{}).built || def.heightFt*304.8, z:(S.d||{}).built || def.depthFt*304.8 };
    ['x','y','z'].forEach(a=>{ const t=tgt[a]; if(!t || Math.abs(t-built[a])<0.5) return;
      const s=sh[a];
      if(!s || s.e.length!==parts.length){ obj.scale[a]*=t/built[a]; return; }                         // no shape that way: scaled whole
      parts.forEach((m, i)=>{ const [b0,b1]=extentAt(s, i, built[a]), [n0,n1]=extentAt(s, i, t);
        if(!m.geometry.boundingBox) m.geometry.computeBoundingBox();
        const gb=m.geometry.boundingBox, gc=(gb.min[a]+gb.max[a])/2, k=b1-b0>0.05 ? (n1-n0)/(b1-b0) : 1;
        m.position[a]+=((n0+n1)-(b0+b1))/2000-gc*(k-1)*m.scale[a]; m.scale[a]*=k; }); });
  }

  // ---- pricing + materials: a HomeLane SKU has one price, at its size and in its finish (grade doesn't re-cost it)
  const _unitPrice = window.unitPrice, _unitMaterials = window.unitMaterials;
  window.unitPrice = function(def, L, H, D, grade, brands, fk){
    if(def.d2==='hl' || def.d2==='hlfill') return HL_PRICE(def, L, H, D, fk).price;                  // its size and finish (above)
    if(def.d2==='hlslab' || def.d2==='hlvtop' || def.d2==='hlboard') return Math.round(L*def.pricePerFt);
    return _unitPrice(def, L, H, D, grade, brands);
  };
  window.unitMaterials = function(def, grade, brands){
    if(/^hl/.test(def.d2||'')) return def.mat;
    return _unitMaterials(def, grade, brands);
  };

  // ---- what a unit costs us, ex GST (SKU Creator's cost: its cut list at market rates, delivery and fitting at Roster's
  //      assumed rates, as a cabinet or as a piece), at its size and in its finish: its make cost moves with its price's
  //      size factor (the same cut-list cost curves), in another finish by its make cost in that finish, and its transport
  //      with its packed volume. { make, deliver, full, kind, est }: est when it has no SKU cost and is read off its price.
  //      Internal: it steers the discount (quoteTotals) and goes to Roster with the design; never shown to a customer.
  const FT3_M3 = 0.0283168, POLICY = cat.pricing_policy || null;
  window.HL_POLICY = POLICY;
  // a cost to the rupee; the deployed build's catalogue carries its costs on a larger step (cost_unit, deploy/src/catalogue.mjs),
  // so they round exactly as here
  window.HL_ROUND_COST = x => { const u=(POLICY && POLICY.cost_unit) || 1; return u===1 ? Math.round(x) : Math.round(x/u)*u; };
  window.HL_COST = function(def, L, H, D, fk){
    const c=def.hl && def.hl.cost; if(!c) return null;
    let make=c.make*HL_PRICE(def, L, H, D, null).k;
    const fam=HL_FAMILY(fk), F=def.hl.finishes;
    if(fam && F && F.make && fam!==F.base && F.make[fam] && F.make[F.base]) make*=F.make[fam]/F.make[F.base];
    const m3=(L||def.wFt)*(H||def.heightFt)*(D||def.depthFt)*FT3_M3;
    const deliver=c.deliver+(c.per_m3||0)*(m3-(c.m3||m3));
    return { make:HL_ROUND_COST(make), deliver:HL_ROUND_COST(deliver), full:HL_ROUND_COST(make+deliver), kind:c.kind, est:false };
  };
  window.unitCost = function(def, L, H, D, fk, price){
    if(!POLICY) return null;
    const dl=POLICY.delivery||{}, m3=(L||def.wFt||0)*(H||def.heightFt||0)*(D||def.depthFt||0)*FT3_M3;
    const out=(make, kind, est)=>{ const deliver=(dl['packing_'+kind]||0)+(dl['install_'+kind]||0)+(dl['consumables_'+kind]||0)+(dl.transport_m3||0)*m3;
      return { make:HL_ROUND_COST(make), deliver:HL_ROUND_COST(deliver), full:HL_ROUND_COST(make+deliver), kind, est }; };
    if(def.d2==='hl' || def.d2==='hlfill'){ const c=HL_COST(def, L, H, D, fk); if(c) return c; }
    // a top laid over a run: its area at the market rate a sq ft (granite on a kitchen or vanity, board on a TV unit)
    if(def.d2==='hlslab' || def.d2==='hlvtop' || def.d2==='hlboard'){ const t=POLICY.tops||{};
      return out((L||0)*(D||def.depthFt||0)*(def.d2==='hlboard' ? t.board_sqft : t.stone_sqft), 'piece', false); }
    // anything else: SpaceCraft's own module, priced at its material cost x MARGIN (materials.js)
    // (the deployed build's catalogue gives its own divisor, est_cost_divisor, to match its costs: SpaceCraft Alterego/deploy)
    return out((price||0)/(POLICY.est_cost_divisor || window.MARGIN || 4.7), 'unit', true);
  };
  window.moduleCost = g => { const def=MODULES[g.getAttr('modType')]; return def ? unitCost(def, g.getAttr('wft'), g.getAttr('hft'), g.getAttr('dft'), g.getAttr('finish'), g.getAttr('price')) : null; };

  // ---- palette icon: the SKU's own elevation drawing
  const _icon = window.moduleSvgIcon;
  window.moduleSvgIcon = function(def, fk){
    if(def.d2==='hl' || def.d2==='hlfill') return def.hl.icon.replace(/<text[^>]*>[^<]*<\/text>/g, '').replace('<svg ', '<svg style="width:100%;height:100%" preserveAspectRatio="xMidYMid meet" ');
    return _icon(def, fk);
  };

  // ---- 2D: glass units read as glass; counters as a dashed outline over the base run
  const _draw2D = window.drawModule2D;
  window.drawModule2D = function(g, def, Lpx, Dpx, fk){
    if(def.d2==='hlslab' || def.d2==='hlvtop' || def.d2==='hlboard'){
      g.destroyChildren();
      g.add(new Konva.Rect({x:0,y:0,width:Lpx,height:Dpx,fill:'rgba(211,207,198,0.35)',stroke:'#8a8f96',strokeWidth:1,dash:[5,3]}));
      if(def.d2==='hlvtop') g.add(new Konva.Ellipse({x:Lpx/2,y:Dpx*0.55,radiusX:Math.min(Lpx*0.3,230*MM_FT*FT),radiusY:Dpx*0.28,stroke:'#8a8f96',strokeWidth:1}));
      return;
    }
    if(def.d2==='hlfill'){ g.destroyChildren(); g.add(new Konva.Rect({x:0,y:Dpx-18*MM_FT*FT,width:Lpx,height:18*MM_FT*FT,fill:'#d9d6cf',stroke:'#8a8f96',strokeWidth:1})); return; }
    if(def.d2==='hl' && def.hl.glass){ drawAluGlass2D(g, def, Lpx, Dpx, FINISHES[fk]||FINISHES.white); return; }
    return _draw2D(g, def, Lpx, Dpx, fk);
  };

  // ---- 3D: the SKU's own model; fronts take the chosen finish ('asis' keeps the SKU's default shade)
  const b64buf = b64=>{ const s=atob(b64), u=new Uint8Array(s.length); for(let i=0;i<s.length;i++) u[i]=s.charCodeAt(i); return u.buffer; };
  const loader = new THREE.GLTFLoader();
  window.HL_READY = Promise.all(ids.concat(retiredIds).map(id=> new Promise(res=>{
    const b64=MODULES[id].hl.glb; if(!b64) return res();   // its model comes when it is placed (SKU Creator V2's patch fetches it)
    // a bad model falls back to a box; one that throws as it is read too, so the finishes, styles and furniture waiting
    // on HL_READY still come (8 Nov 2026: V2's empty models stopped them, and a saved design lost pieces and prices)
    try{ loader.parse(b64buf(b64), '', g=>{ HL_PROTO[id]=g.scene; res(); }, ()=>res()); }catch(e){ res(); }
  })));
  // a unit whose model is a file beside the catalogue (glb_url: SKU Creator V2's units placed by rule, written by its
  // spacecraft:export) is loaded when it is placed, once, and an open 3D view drawn again with it; until then it stands as
  // a box (15 Nov 2026: with no loader they all did, V2's wardrobes with no skirting). HL_UNITS.need() for the bake and gate
  const _unitLoad = {}; let _unitRefresh = null;
  function needUnits(ids){
    return Promise.all([...new Set(ids)].map(id=>{ const h=MODULES[id] && MODULES[id].hl, url=h && h.glb_url;
      if(!url || HL_PROTO[id] || window.SC_HEADLESS) return null;
      return _unitLoad[id] || (_unitLoad[id]=fetch(url).then(r=>{ if(!r.ok) throw new Error(r.status); return r.arrayBuffer(); })
        .then(buf=>new Promise((res,rej)=>loader.parse(buf, '', res, rej))).then(g=>{ HL_PROTO[id]=g.scene;
          clearTimeout(_unitRefresh); _unitRefresh=setTimeout(()=>{ if(typeof refresh3DIfActive==='function') refresh3DIfActive(); }, 150); })
        .catch(e=>{ delete _unitLoad[id]; console.warn('[hl] unit model', id, e); })); }).filter(Boolean));
  }
  const placedUnits = ()=>typeof layer==='undefined' ? [] : layer.find('.modular').map(g=>{ const d=MODULES[g.getAttr('modType')]; return d && (d.src || d.id); }).filter(Boolean);
  window.HL_UNITS = { need:ids=>needUnits(ids || placedUnits()), pending:()=>placedUnits().filter(id=>MODULES[id] && MODULES[id].hl && MODULES[id].hl.glb_url && !HL_PROTO[id]) };
  // the same textured front SpaceCraft's own modules use, so a finish looks identical on both
  const _shut = {}, _img = {};
  const _marble={}; let _reveal=null; const _backOf={};
  function marbleTex(col){
    const base=(!col || col==='#b9b4ab') ? '#efe9df' : col; if(_marble[base]) return _marble[base];
    const N=1024, c=document.createElement('canvas'); c.width=c.height=N; const x=c.getContext('2d');
    let seed=7; const rnd=()=>{ seed=(seed*16807)%2147483647; return seed/2147483647; };
    const n=parseInt(base.slice(1), 16), r=n>>16&255, g=n>>8&255, b=n&255, dark=(0.2126*r+0.7152*g+0.0722*b)<110;
    x.fillStyle=base; x.fillRect(0, 0, N, N);
    for(let i=0;i<0;i++){ const gx=rnd()*N, gy=rnd()*N, rad=N*(0.25+rnd()*0.4), gr=x.createRadialGradient(gx, gy, 0, gx, gy, rad);   // the stone's cloud, faint
      const k=dark ? 1.15 : 0.97; gr.addColorStop(0, `rgba(${Math.round(r*k)},${Math.round(g*k)},${Math.round(b*k)},0.14)`); gr.addColorStop(1, 'rgba(0,0,0,0)'); x.fillStyle=gr; for(const ox of [-N, 0, N]) for(const oy of [-N, 0, N]){ x.save(); x.translate(ox, oy); x.fillRect(-ox, -oy, N, N); x.restore(); } }   // drawn wrapped, so the stone repeats without a seam
    const vein=dark ? [235, 228, 215] : [Math.round(r*0.62), Math.round(g*0.6), Math.round(b*0.6)];
    for(let v=0;v<8;v++){ let px=rnd()*N, py=-20, ang=Math.PI/2+(rnd()-0.5)*0.9; const w0=1.2+rnd()*2.6, a0=0.25+rnd()*0.3;
      x.lineCap='round';
      for(let s2=0;s2<160 && py<N+20;s2++){ const nx=px+Math.cos(ang)*9, ny=py+Math.sin(ang)*9; ang+=(rnd()-0.5)*0.35;
        x.strokeStyle=`rgba(${vein[0]},${vein[1]},${vein[2]},${a0*(0.6+0.4*Math.sin(s2*0.21))})`; x.lineWidth=w0*(0.5+rnd());
        for(const ox of [-N, 0, N]) for(const oy of [-N, 0, N]){ x.beginPath(); x.moveTo(px+ox, py+oy); x.lineTo(nx+ox, ny+oy); x.stroke(); }
        if(rnd()<0.04){ let bx=nx, by=ny, ba=ang+(rnd()-0.5)*1.6; for(let k=0;k<25;k++){ const qx=bx+Math.cos(ba)*7, qy=by+Math.sin(ba)*7; ba+=(rnd()-0.5)*0.4; x.lineWidth=w0*0.4; x.beginPath(); x.moveTo(bx, by); x.lineTo(qx, qy); x.stroke(); bx=qx; by=qy; } }
        px=nx; py=ny; } }
    const t=new THREE.CanvasTexture(c); t.wrapS=t.wrapT=THREE.RepeatWrapping; t.anisotropy=8; t.repeat.set(0.35, 0.35);   // one drawing across about 1.7 m: a slab, not a tile
    if('colorSpace' in t) t.colorSpace=THREE.SRGBColorSpace; else if('encoding' in t) t.encoding=THREE.sRGBEncoding;
    return (_marble[base]=t);
  }
  function shutterMat(fk, f){
    if(_shut[fk]) return _shut[fk];
    // a kitchen style's shade (js/kitchen_styles.js) says itself whether it is wood or high gloss
    // (a shade named for a wood is grained: PD, 22 Nov 2026, a wardrobe's oak lofts read flat)
    const woody=(fk==='oak'||fk==='walnut'||!!f.wood||(!f.tex && /\b(oak|walnut|teak|pine|wood|ash|maple|cherry|wenge|elm)\b/i.test(String(f.n||'')+' '+String(fk||'')) && !/marble|stone|concrete|metal/i.test(String(f.n||'')))),  gloss=(fk==='acrylic'||fk==='graphite'||!!f.gloss), high=!!f.gloss;
    const m=new THREE.MeshStandardMaterial({map: woody?_woodTex(fk,f):_matteTex(fk,f), roughness: high?0.14:gloss?0.32:0.62, metalness:0.04});
    m.envMapIntensity = high?1.15:gloss?0.9:0.55;
    m.userData.fin=String(fk).replace(/:side$/, '');   // the finish it shows: v4 for visitors swaps it in the browser by this (prototype-4/external/server/bake-page.js)
    // a Core Finish Sheet shade with HomeLane's image of it: the image, once loaded, in place of the drawn texture, at its
    // size (texMm of finish across it; the 3D view maps a unit's faces at 600 mm a repeat, js/real3d.js)
    // a marble shade with no image of its own: polished stone, drawn (PD, 22 Nov 2026, the TV walls he wants: a large
    // light marble panel behind the TV): a soft cloud and veins on the shade's ground, a little gloss
    if(!f.tex && /marble|statuario|onyx/i.test(f.n||'') && typeof document!=='undefined'){ m.map=marbleTex(f.col); m.roughness=0.24; m.envMapIntensity=0.35; }   // a soft sheen: a strong mirror of the room reads as grey clouds on it
    if(f.tex && THREE.TextureLoader){
      let t=_img[f.tex];
      if(!t){ t=_img[f.tex]=new THREE.TextureLoader().load(f.tex, ()=>{ t.ok=true; (t.wait||[]).forEach(fn=>fn()); t.wait=[]; }, undefined, ()=>console.warn('[hl] no finish image', f.tex));
        const k=600/(f.texMm||600); t.wrapS=t.wrapT=THREE.RepeatWrapping; t.repeat.set(k, k); t.anisotropy=8;
        if('colorSpace' in t) t.colorSpace=THREE.SRGBColorSpace; else if('encoding' in t) t.encoding=THREE.sRGBEncoding; }
      const use=()=>{ m.map=t; m.needsUpdate=true; };
      if(t.ok) use(); else (t.wait=t.wait||[]).push(use);
    }
    return (_shut[fk]=m);
  }
  window.HL_shutterMat = shutterMat;
  // ---- visible faces. The Floor Standing Kitchen CIDs: "Max 3 colours per product (shutter, visible side, filler)";
  //      "Fillers and visible sides are not possible in lacquered glass — use laminate or acrylic"; the Hinged Wardrobe
  //      CID: "fillers and visible sides in laminate or acrylic", "skirting running below". A filler and a loft's closures
  //      (side panels, top filler, loft base) are all face; a unit's side where nothing stands beside it (an open end, not
  //      a wall a filler closes) and a wardrobe's skirting take its front's colour, in laminate when its fronts are glass
  //      or mirror. (SKU Creator draws those parts in the carcass shade.)
  const allFaceOf = def => def.d2==='hlfill' || !!def.closureOf || /^loftSide|^loftBase|^loftTopFiller/.test((def.hl||{}).role||'');
  const _side = {};
  function visibleMat(fk, f, shut){
    if(!shut) return null;
    if(!f || !(f.glass || f.mirror || /^(glass|mirror)$/.test(f.fcode||''))) return shut;
    const k=fk+':side'; return _side[k] || (_side[k]=shutterMat(k, Object.assign({}, f, { gloss:false, glass:false, mirror:false })));
  }
  // which ends of a unit nothing stands beside, along its wall ({ lo, hi }: its own -x and +x): not a wall (a filler
  // closes that), not another unit or panel at its height. Where the room's edge has no wall (a doorway, or the open edge
  // between two parts of one room: js/plantrace.js openEdge) the end shows, as at open floor (PD, 14 Nov 2026: a wardrobe
  // run ending at the open edge of a bedroom's door strip had its loft's side panel and no side of its own)
  const DOOR_TOL = 0.05;                                                              // ft: an opening this close to the end still counts
  // whether a room's edge is open where an end reaches past it: [side, ft along that side, the room's openings as { side,
  // type, c, w } ft] (js/cutlist.js asks the same of a saved plan)
  window.HL_WALL_OPEN = ([side, p, ops]) => ops.some(o=>o.side===side && o.type==='door' && p>=o.c-o.w/2-DOOR_TOL && p<=o.c+o.w/2+DOOR_TOL);
  function openEnds(rec){
    const g=rec && rec.node; if(!g || !g.getLayer || !g.getLayer() || typeof layer==='undefined') return { lo:false, hi:false };
    const d=MODULES[g.getAttr('modType')]||{}, r=g.rotation()*Math.PI/180, ax=Math.cos(r), ay=Math.sin(r), W=g.getAttr('wft')*FT, D=g.getAttr('dft')*FT;
    const m=d.mountFt||0, top=m+(g.getAttr('hft')||d.heightFt||0), room=typeof roomOf==='function' ? roomOf(g) : null, turned=(Math.round(g.rotation())%180)!==0;
    const wh=typeof WALL_HALF==='number' ? WALL_HALF : 3, reach=0.25*FT;
    // the room's doorways and open edges, ft along each side from its start corner
    const ops=room ? (room.openings||[]).map(o=>({ side:o.getAttr('side'), type:o.getAttr('openType'), c:(o.getAttr('off')||0)/FT, w:(o.getAttr('wpx')||0)/FT })) : [];
    const open=sd=>{
      const k=W/2+reach/2, cx=g.x()+ax*sd*k, cy=g.y()+ay*sd*k;
      const bx=turned ? { x:cx-D*0.4, y:cy-reach/2, w:D*0.8, h:reach } : { x:cx-reach/2, y:cy-D*0.4, w:reach, h:D*0.8 };
      if(room){ const out=[];                                                         // the room's edges the end reaches past: [side, ft along it, its openings]
        if(bx.x<room.x()+wh) out.push(['L', (cy-room.y())/FT, ops]); if(bx.x+bx.w>room.x()+room.width()-wh) out.push(['R', (cy-room.y())/FT, ops]);
        if(bx.y<room.y()+wh) out.push(['T', (cx-room.x())/FT, ops]); if(bx.y+bx.h>room.y()+room.height()-wh) out.push(['B', (cx-room.x())/FT, ops]);
        if(out.length && !out.every(HL_WALL_OPEN)) return false; }
      return !layer.find('.modular').some(n=>{ if(n===g) return false; const e=MODULES[n.getAttr('modType')]||{};
        if(['hlslab','hlvtop','hlboard','hob','sink','chimney'].includes(e.d2)) return false;
        const em=e.mountFt||0, et=em+(n.getAttr('hft')||e.heightFt||0); if(et<=m+0.05 || em>=top-0.05) return false;
        // its footprint, from its centre, width and depth (5 Nov 2026: a filler is drawn in plan as a strip at its face, so
        // the wardrobe beside it read as open there; the cut list finds them the same way: js/cutlist.js openEndsOf)
        const ew=(n.getAttr('wft')||e.wFt||0)*FT, ed=(n.getAttr('dft')||e.depthFt||0)*FT, nt=(Math.round(n.rotation())%180)!==0;
        const b=nt ? { x:n.x()-ed/2, y:n.y()-ew/2, width:ed, height:ew } : { x:n.x()-ew/2, y:n.y()-ed/2, width:ew, height:ed };
        const t=0.01*FT; return b.x<bx.x+bx.w-t && b.x+b.width>bx.x+t && b.y<bx.y+bx.h-t && b.y+b.height>bx.y+t; });   // 3 mm in, not touching
    };
    return { lo:open(-1), hi:open(1) };
  }
  window.HL_OPEN_ENDS = g => openEnds({ node:g });                                     // the cut list's visible sides follow it (engine/cases.mjs checks)
  function visibleSides(G, def, rec, side){
    const ends=openEnds(rec), skirt=(def.hl||{}).group==='Wardrobe';
    if(!ends.lo && !ends.hi && !skirt) return;
    G.updateMatrixWorld(true); const all=new THREE.Box3().setFromObject(G), h=all.max.y-all.min.y, w=all.max.x-all.min.x, t=0.12;   // ft: 36 mm
    const solid=o=>o.isMesh && o.material && !o.material.transparent && !(o.material.metalness>0.5), low=[];
    // an inset sliding wardrobe's doors slide inside its carcass, so its front edges show all round them (both sides, the
    // top and the base) with the slot over the doors where they run: in the carcass colour, that slot open, the frame read
    // as a gap round the doors (PD, 11 Nov 2026: "There seems to be a gap in the sliding wardrobe door"). Its frame is in
    // the shutter finish and the slot closed, flush with the front door
    const inset=(def.hl||{}).role==='wardrobeSliding';
    // a part already in the face colour counts too: since 12 Nov every part outside the shutters takes it before this runs,
    // a wardrobe's own skirting with them, and skipped here that skirting stayed 93 mm back with the sides' edges showing
    // under the doors as legs (PD, 14 Nov 2026: "the skirting is still missing in wardrobes in 3d view")
    G.traverse(o=>{ if(!solid(o)) return;
      const b=new THREE.Box3().setFromObject(o), bw=b.max.x-b.min.x, bh=b.max.y-b.min.y;
      if(bw<=t && bh>=0.5*h){ if(inset || (ends.lo && b.min.x-all.min.x<t) || (ends.hi && all.max.x-b.max.x<t)) o.material=side; return; }   // its side, at an open end
      if(inset && bh<=t && bw>=0.5*w && (all.max.y-b.max.y<t || (b.min.y-all.min.y>=0.1 && b.min.y-all.min.y<0.5))){ o.material=side; return; }   // its top and base
      if(skirt && bh<=0.45 && b.min.y-all.min.y<0.1 && bw>=0.5*w && all.max.z-b.max.z<0.45){ o.material=side; low.push({ o, b }); } });   // a wardrobe's skirting (set back under its doors)
    if(inset){   // the slot over its doors, from their top to the underside of its top, across their tracks
      let top=-Infinity, cap=Infinity, x0=Infinity, x1=-Infinity, z0=Infinity, z1=-Infinity;
      G.traverse(o=>{ if(!solid(o)) return; const b=new THREE.Box3().setFromObject(o), bw=b.max.x-b.min.x, bh=b.max.y-b.min.y;
        if(bh>=0.5*h && bw>t && all.max.z-b.max.z<0.3){ top=Math.max(top, b.max.y); x0=Math.min(x0, b.min.x); x1=Math.max(x1, b.max.x); z0=Math.min(z0, b.min.z); z1=Math.max(z1, b.max.z); }   // a door
        else if(o.material===side && bh<=t && bw>=0.5*w && all.max.y-b.max.y<t) cap=Math.min(cap, b.min.y); });   // its top
      const gap=cap-top;
      if(isFinite(gap) && gap>1/304.8 && gap<0.3){ const k=new THREE.Mesh(new THREE.BoxGeometry(x1-x0, gap, z1-z0), side);
        k.position.set((x0+x1)/2, top+gap/2, (z0+z1)/2); k.castShadow=k.receiveShadow=true; G.add(k); }
    }
    // a standing wardrobe's skirting at its doors' face, the unit's whole width (PD, 4 Nov 2026: "if we just put a simple
    // skirting, then we are able to hide the entire leg"): the models set it 50 mm back between their sides, which run to
    // the floor, so below the doors each joint showed two sides' edges as a leg, and an open end its finished side
    if(!skirt || def.mountFt>0 || /Loft$|^wardrobeLoft|^loft/.test((def.hl||{}).role||'')) return;
    let face=-Infinity; G.traverse(o=>{ if(!solid(o)) return; const b=new THREE.Box3().setFromObject(o); if(b.max.y-b.min.y>=0.5*h) face=Math.max(face, b.max.z); });   // the doors' face
    if(!isFinite(face)) return;
    // a model drawn with no skirting of its own (SKU Creator V2's, from Nucleus's bill: its sides run to the floor, 15 Nov
    // 2026): one at the doors' face, the plinth's height, the whole width, as the others are set
    if(!low.some(s=>s.b.max.y-s.b.min.y>=0.15)){ const hk=Math.max(75, +((def.hl||{}).plinth_mm)||100)/304.8, dk=18/304.8, k=new THREE.Mesh(new THREE.BoxGeometry(w, hk, dk), side);
      k.position.set((all.min.x+all.max.x)/2, all.min.y+hk/2, face-5/304.8-dk/2); k.castShadow=k.receiveShadow=true; k.userData.skirting=true; G.add(k); return; }
    low.filter(s=>s.b.max.y-s.b.min.y>=0.15).forEach(({ o, b })=>{ const d=b.max.z-b.min.z, back=5/304.8;      // 5 mm behind the doors
      const k=new THREE.Mesh(new THREE.BoxGeometry(w, b.max.y-b.min.y, d), o.material); k.position.set((all.min.x+all.max.x)/2, (b.min.y+b.max.y)/2, face-back-d/2);
      k.castShadow=k.receiveShadow=true; k.userData.skirting=true; o.parent.remove(o); G.add(k); });
  }
  // ---- one counter height in a kitchen: the catalogue units under its counter are made to the height most of them
  //      have (ties: the lower), each inside its range; { target, moved:[...], stuck:[...] }. A sink unit quoted taller
  //      (SB2S-V1 at 750, Q2) would otherwise lift the counter over its run. Kept on opening a home, in the reveal and after
  //      every change (js/unit_tools.js), so a unit added later takes the kitchen's height.
  window.HL_LEVEL = function(room){
    if(typeof layer==='undefined' || !room) return null;
    const us=layer.find('.modular').filter(g=>{ const d=MODULES[g.getAttr('modType')]||{}; return d.d2==='hl' && d.hl && d.hl.counter_top==='kitchen' && roomOf(g)===room; });
    if(us.length<2) return null;
    const n={}; us.forEach(g=>{ const h=Math.round(g.getAttr('hft')*304.8); n[h]=(n[h]||0)+1; });
    const target=+Object.keys(n).sort((a,b)=>n[b]-n[a] || a-b)[0], moved=[], stuck=[];
    us.forEach(g=>{ const d=MODULES[g.getAttr('modType')], h=Math.round(g.getAttr('hft')*304.8); if(h===target) return;
      if(HL_SNAP(d, 'h', target)===target){ g.setAttr('hft', target/304.8); redrawModule(g); repriceModule(g); moved.push(`${d.hl.code} ${h} → ${target} mm`); } else stuck.push(d.hl.code); });
    return { target, moved, stuck };
  };
  window.HL_LEVEL_ALL = function(){
    if(typeof layer==='undefined') return 0; let n=0;
    layer.find('.room').forEach(r=>{ const x=HL_LEVEL(r); if(x) n+=x.moved.length; });                  // any room with a kitchen counter (an open kitchen too)
    return n;
  };                                // js/kitchen_styles.js paints a wardrobe's doors by its style's pattern
  const near = (a,b)=> Math.abs(a.r-b.r)+Math.abs(a.g-b.g)+Math.abs(a.b-b.b) < 0.03;
  // a stone in its colour: granite flecked, quartz finely speckled, marble veined
  function stoneTexOf(f){ return _canvasTex('stone:'+f.stone+':'+f.col, (x,S)=>{
    x.fillStyle=f.col; x.fillRect(0,0,S,S); const dark=new THREE.Color(f.col).getHSL({}).l<0.4;
    if(f.stone==='marble'){ for(let i=0;i<16;i++){ x.strokeStyle=dark ? `rgba(230,225,215,${0.1+Math.random()*0.2})` : `rgba(120,110,100,${0.08+Math.random()*0.16})`; x.lineWidth=0.5+Math.random()*1.6;
      x.beginPath(); let y=Math.random()*S; x.moveTo(0,y); for(let xx=0;xx<=S;xx+=12){ y+=(Math.random()-0.5)*16; x.lineTo(xx,y); } x.stroke(); } return; }
    const n=f.stone==='granite' ? 2600 : 4200, sz=f.stone==='granite' ? 2.6 : 1.4;
    for(let i=0;i<n;i++){ const lite=Math.random()<0.5; x.fillStyle=`rgba(${lite?'255,255,255':'0,0,0'},${Math.random()*(f.stone==='granite' ? 0.35 : 0.12)})`; x.fillRect(Math.random()*S,Math.random()*S,Math.random()*sz+0.5,Math.random()*sz+0.5); }
  }); }
  // ---- the kitchen sink: a top-mount sink set into the counter, its bowl dropping through a cut-out, with a
  //      gooseneck tap on its back deck. Stainless steel (a brushed bowl and a ribbed drainboard) or quartz (matte
  //      black, a smaller drainer), as the quote's sink choice says. The sink's footprint starts at the wall; the
  //      deck stops 60 mm short of the counter's front edge. All sizes in ft, in the sink's own frame (front +z).
  const sinkLayout = (L, D)=>{
    const ft=v=>v*MM_FT, wall=-D/2, front=wall+((MODULES.hlCounter && MODULES.hlCounter.depthFt) || 600*MM_FT)+0.03;
    const deck={ x0:-L/2, x1:L/2, z1:front-ft(60) }; deck.z0=Math.max(wall+ft(30), deck.z1-ft(500));
    return { deck, bowl:(quartz)=>{ const bw=L*(quartz ? 0.6 : 0.52), x0=-L/2+ft(40);
      return { x0, x1:x0+bw, z0:deck.z0+ft(75), z1:deck.z1-ft(25), depth:ft(quartz ? 210 : 200) }; } };
  };
  const sinkRec = rec => ((rec && rec.brands) || {}).sink === 'quartz';
  function buildSink(def, L, D, rec){
    const quartz=sinkRec(rec), top=def.baseFt||0, ft=v=>v*MM_FT, G=new THREE.Group();
    const lay=sinkLayout(L, D), d=lay.deck, b=lay.bowl(quartz), t=ft(quartz ? 8 : 1.5);
    const body = quartz ? new THREE.MeshStandardMaterial({color:0x2a2c2f, roughness:0.62, metalness:0.04})
      : new THREE.MeshStandardMaterial({color:0xc9cdd2, roughness:0.3, metalness:0.86});
    const inner = quartz ? body : new THREE.MeshStandardMaterial({color:0xb8bdc3, roughness:0.38, metalness:0.82});
    const chrome=new THREE.MeshStandardMaterial({color:0xe4e7eb, roughness:0.12, metalness:0.95}), dark=new THREE.MeshStandardMaterial({color:0x55595f, roughness:0.4, metalness:0.7});
    const box=(x0,x1,y0,y1,z0,z1,m)=>{ if(x1-x0<0.003||y1-y0<0.002||z1-z0<0.003) return; const o=new THREE.Mesh(new THREE.BoxGeometry(x1-x0,y1-y0,z1-z0), m);
      o.position.set((x0+x1)/2,(y0+y1)/2,(z0+z1)/2); o.castShadow=o.receiveShadow=true; G.add(o); return o; };
    // the deck on the counter, round the bowl's opening
    const y0=top, y1=top+t;
    box(d.x0, b.x0, y0, y1, d.z0, d.z1, body); box(b.x1, d.x1, y0, y1, d.z0, d.z1, body);
    box(b.x0, b.x1, y0, y1, d.z0, b.z0, body); box(b.x0, b.x1, y0, y1, b.z1, d.z1, body);
    // the bowl, down through the counter's cut-out: its floor, four walls and a drain
    const w=ft(quartz ? 10 : 1.2), fl=top-b.depth;
    box(b.x0, b.x1, fl-w, fl, b.z0, b.z1, inner);
    box(b.x0, b.x0+w, fl, y1, b.z0, b.z1, inner); box(b.x1-w, b.x1, fl, y1, b.z0, b.z1, inner);
    box(b.x0, b.x1, fl, y1, b.z0, b.z0+w, inner); box(b.x0, b.x1, fl, y1, b.z1-w, b.z1, inner);
    const cx=(b.x0+b.x1)/2, cz=(b.z0+b.z1)/2;
    const drain=new THREE.Mesh(new THREE.CylinderGeometry(ft(45), ft(45), ft(3), 32), quartz ? chrome : dark); drain.position.set(cx, fl+ft(1.5), cz); G.add(drain);
    // the drainer beside the bowl: shallow ribs pressed into the deck
    const dx0=b.x1+ft(quartz ? 40 : 30), dx1=d.x1-ft(quartz ? 40 : 30), rib=ft(quartz ? 8 : 5);
    const n=Math.max(3, Math.floor((dx1-dx0)/ft(quartz ? 60 : 38)));
    for(let i=0;i<n;i++){ const x=dx0+(i+0.5)*(dx1-dx0)/n; box(x-rib/2, x+rib/2, y1, y1+ft(1.2), b.z0+ft(20), b.z1-ft(20), quartz ? new THREE.MeshStandardMaterial({color:0x232528, roughness:0.7}) : inner); }
    // the tap on the back deck, behind the bowl: a base, a pillar, a gooseneck over the bowl, its nozzle and lever
    const tz=d.z0+ft(38), ph=ft(300), r=ft(85);
    const cyl=(rad, h, x, y, z, m)=>{ const o=new THREE.Mesh(new THREE.CylinderGeometry(rad, rad, h, 28), m); o.position.set(x, y, z); o.castShadow=true; G.add(o); return o; };
    cyl(ft(27), ft(18), cx, y1+ft(9), tz, chrome);
    cyl(ft(15), ph, cx, y1+ft(18)+ph/2, tz, chrome);
    const neck=new THREE.Mesh(new THREE.TorusGeometry(r, ft(14), 16, 40, Math.PI), chrome);
    neck.rotation.y=Math.PI/2; neck.position.set(cx, y1+ft(18)+ph, tz+r); neck.castShadow=true; G.add(neck);
    cyl(ft(12), ft(40), cx, y1+ft(18)+ph-ft(20), tz+2*r, chrome);
    box(cx+ft(15), cx+ft(75), y1+ft(150), y1+ft(162), tz-ft(6), tz+ft(6), chrome);
    return G;
  }
  // the counter's cut-out under each sink on it, in the counter's own frame: [x0, x1, z0, z1] (ft)
  function sinkHoles(rec, L, D){
    if(!rec || typeof layer==='undefined') return [];
    const frame=(x, y, rot)=>{ const o=new THREE.Object3D(); o.position.set(x, 0, y); o.rotation.y=-THREE.MathUtils.degToRad(rot||0); o.updateMatrixWorld(true); return o; };
    const cf=frame(rec.cx, rec.cy, rec.rot), z0=0.03-D/2, z1=0.03+D/2, out=[];
    layer.find('.modular').forEach(g=>{ const sd=MODULES[g.getAttr('modType')]; if(!sd || sd.d2!=='sink') return;
      // a store sink drawn from its own model (SKU Creator's, centred on its place) is set into the stone flush, its rim
      // filling the cut-out: the hole is its whole outline. The drawn sink's hole is its bowl (PD, 16 Nov 2026, Eaton Park
      // A2a: the drawn sink's narrow left-hand hole under a store sink's wide bowl showed the stone through it, and its rim
      // flickered against the stone)
      const sL=g.getAttr('wft')||sd.wFt, store=!!sd.hlAppliance, b=store ? { x0:-sL/2, x1:sL/2, z0:-sd.depthFt/2, z1:sd.depthFt/2 } : sinkLayout(sL, sd.depthFt).bowl(sinkRec({ brands:g.getAttr('brands') })), m=(store ? 1 : 4)*MM_FT;
      const sf=frame(g.x()/FT, g.y()/FT, g.rotation());
      const pts=[[b.x0-m,b.z0-m],[b.x1+m,b.z0-m],[b.x0-m,b.z1+m],[b.x1+m,b.z1+m]].map(([x,z])=>cf.worldToLocal(sf.localToWorld(new THREE.Vector3(x,0,z))));
      const hx0=Math.max(-L/2, Math.min(...pts.map(p=>p.x))), hx1=Math.min(L/2, Math.max(...pts.map(p=>p.x)));
      const hz0=Math.max(z0, Math.min(...pts.map(p=>p.z))), hz1=Math.min(z1, Math.max(...pts.map(p=>p.z)));
      if(hx1-hx0>0.05 && hz1-hz0>0.05) out.push([hx0, hx1, hz0, hz1]); });
    return out.sort((a,b)=>a[0]-b[0]);
  }

  // the top of the base units a counter (or the hob or sink on it) stands over, at the height they are made (ft);
  // null where none are under it. rec: a 3D record ({ node }) or a plan node
  window.HL_TOP_UNDER = function(rec){
    const n=rec && (rec.node || rec); if(!n || !n.getClientRect || typeof layer==='undefined') return null;
    const b=n.getClientRect({ relativeTo:layer }); let top=null;
    layer.find('.modular').forEach(g=>{ const d=MODULES[g.getAttr('modType')]; if(!d || !d.hl || !d.hl.counter_top || g===n) return;
      const r=g.getClientRect({ relativeTo:layer });
      if(Math.min(r.x+r.width, b.x+b.width)-Math.max(r.x, b.x)>2 && Math.min(r.y+r.height, b.y+b.height)-Math.max(r.y, b.y)>2){
        const t=(d.mountFt||0)+(g.getAttr('hft')||d.heightFt); if(top==null || t>top) top=t; } });
    return top;
  };
  const _build3D = window.buildModule3D;
  window.buildModule3D = function(def, L, D, H, fk, grade, rec){
    // a counter, and the hob and sink on it, sit on the base units under them, at the height those are made
    if(def.d2==='hlslab' || def.d2==='sink' || def.d2==='hob'){ const t=HL_TOP_UNDER(rec);
      if(t!=null) def=Object.assign({}, def, { baseFt:def.d2==='hlslab' ? t : t+MODULES.hlCounter.heightFt }); }
    if(def.d2==='sink') return buildSink(def, L, def.depthFt||D, rec);
    if(def.d2==='hlslab'){
      // the counter in pieces round each sink's cut-out
      const G=new THREE.Group(), sf=FINISHES[fk];
      // the counter in a kitchen style's stone (granite, quartz, marble, in its colour), else the light quartz
      const m=new THREE.MeshStandardMaterial({map:sf && sf.stone ? stoneTexOf(sf) : _stoneTex(), roughness:sf && sf.stone==='marble' ? 0.22 : 0.34, metalness:0.06});
      const z0=0.03-D/2, z1=0.03+D/2, y=def.baseFt+H/2;
      const piece=(xa,xb,za,zb)=>{ if(xb-xa<0.01 || zb-za<0.01) return; const b=new THREE.Mesh(new THREE.BoxGeometry(xb-xa, H, zb-za), m); b.position.set((xa+xb)/2, y, (za+zb)/2); b.castShadow=b.receiveShadow=true; G.add(b); };
      let x=-L/2;
      sinkHoles(rec, L, D).forEach(([hx0,hx1,hz0,hz1])=>{ if(hx0<x) return; piece(x, hx0, z0, z1); piece(hx0, hx1, z0, hz0); piece(hx0, hx1, hz1, z1); x=hx1; });
      piece(x, L/2, z0, z1);
      return G;
    }
    if(def.d2==='hlvtop' || def.d2==='hlboard'){
      const G=new THREE.Group(), f=FINISHES[fk];
      const m = def.d2==='hlvtop' ? new THREE.MeshStandardMaterial({map:_stoneTex(), roughness:0.34, metalness:0.06})
        : (f ? shutterMat(fk, f) : new THREE.MeshStandardMaterial({color:0xe9e6df, roughness:0.6}));
      const b=new THREE.Mesh(new THREE.BoxGeometry(L, H, D), m); b.position.set(0, def.baseFt+H/2, 0); b.castShadow=b.receiveShadow=true; G.add(b);
      if(def.d2==='hlvtop'){
        // a counter-mount basin, set forward of its tap; left of centre on a short top, so the right side stays free
        const top=def.baseFt+H, bw=Math.min(L*0.48, 420*MM_FT), bd=Math.min(D*0.6, 360*MM_FT), bh=140*MM_FT, z=D*0.08, x=L<1000*MM_FT ? -L*0.13 : 0;
        const ceramic=new THREE.MeshStandardMaterial({color:0xf7f7f4, roughness:0.18, metalness:0}), chrome=new THREE.MeshStandardMaterial({color:0xd7dbe0, roughness:0.15, metalness:0.9});
        const outer=new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.42, bh, 48), ceramic); outer.scale.set(bw, 1, bd); outer.position.set(x, top+bh/2, z); outer.castShadow=true; G.add(outer);
        const inner=new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.3, bh*0.85, 48), new THREE.MeshStandardMaterial({color:0xe9ecee, roughness:0.25})); inner.scale.set(bw, 1, bd); inner.position.set(x, top+bh-bh*0.85/2+0.002, z); G.add(inner);
        const post=new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.04, 0.75, 20), chrome); post.position.set(x, top+0.375, z-bd/2-0.18); G.add(post);
        const spout=new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.42, 16), chrome); spout.rotation.x=Math.PI/2; spout.position.set(x, top+0.72, z-bd/2-0.02); G.add(spout);
      }
      return G;
    }
    if(def.d2!=='hl' && def.d2!=='hlfill') return _build3D(def, L, D, H, fk, grade);
    const proto = HL_PROTO[def.src || def.id];                      // a loft made to a unit: its SKU's model
    if(!proto){ needUnits([def.src || def.id]); const G=_build3D(Object.assign({}, def, {d2:'cab'}), L, D, H, fk, grade); return G; }
    const obj = proto.clone(true);
    obj.scale.setScalar(3.28084);                                   // metres -> feet
    const made=sizedOf(def), mm=v=>v ? v*304.8 : null;
    if(made) reshape(obj, def, { x:mm(L), y:mm(H), z:mm(D) });                                    // made to measure: part by part
    // a loft made to its unit, and to the height it is made where that isn't its catalogue's (up to the ceiling, design
    // case 15): drawn at its catalogue height, its frame and shutters stopped 43 mm under its top filler, an open slot
    // along every such run (PD, 11 Nov 2026: "There also seems to be a gap in the loft above")
    else if(def.toWidth && L && def.sizes && def.sizes.shape && def.sizes.shape.x) reshape(obj, def, { x:mm(L), y:def.sizes.shape.y ? mm(H) : null });
    else if(def.d2==='hlfill' || (def.toWidth && L)) obj.scale.x *= L/def.wFt;   // a filler stretched to its gap; a loft to its unit
    // a model far shallower than the unit is sold (SKU Creator V2's wardrobe loft LF-S-2S is drawn 143 mm deep, sold 603
    // mm; over the kitchen's tall units it sat 460 mm back from their faces: PD, 11 Dec 2026, "The loft over the tall unit
    // is also off"): its box made to the depth, back from its front 60 mm, which stay as drawn (the shutters, their handles)
    if(D && !(def.sizes && def.sizes.shape && def.sizes.shape.z)){ obj.updateMatrixWorld(true); const bb=new THREE.Box3().setFromObject(obj), dep=bb.max.z-bb.min.z;
      if(isFinite(dep) && dep>0 && dep<D*0.6){ const inv=new THREE.Matrix4().copy(obj.matrixWorld).invert(), keep=0.06, zf0=new THREE.Vector3(0, 0, bb.max.z).applyMatrix4(inv).z, zb0=new THREE.Vector3(0, 0, bb.min.z).applyMatrix4(inv).z, zf=zf0-keep, k=(D/3.28084-keep)/((zf0-zb0)-keep);
        if(k>1) obj.traverse(o=>{ if(!o.isMesh || !o.geometry || !o.geometry.attributes.position) return; const M=new THREE.Matrix4().multiplyMatrices(inv, o.matrixWorld), Mi=new THREE.Matrix4().copy(M).invert(), g=o.geometry.clone(), P=g.attributes.position, v=new THREE.Vector3();
          for(let i=0;i<P.count;i++){ v.fromBufferAttribute(P, i).applyMatrix4(M); if(v.z<zf) v.z=zf-(zf-v.z)*k; v.applyMatrix4(Mi); P.setXYZ(i, v.x, v.y, v.z); }
          P.needsUpdate=true; g.computeBoundingBox(); g.computeBoundingSphere(); o.geometry=g; }); } }
    // a loft's frame and shutters stop the Loft CID's 100 mm under the top it is made to, where its top filler starts
    // (js/hl_catalogue.js HL_CLOSURE); SKU Creator V2's loft models are a box the whole stated height, so a kitchen's
    // push-to-open lofts ran 100 mm into their top filler (PD, 6 Dec 2026; the gate's 3D joinery check, design case 18)
    if(def.toWidth && !def.closureOf && /^loft|Loft$/.test((def.hl||{}).role||'') && H){ obj.updateMatrixWorld(true); const bb=new THREE.Box3().setFromObject(obj), want=H-100/304.8;
      if(isFinite(bb.max.y) && bb.max.y-bb.min.y > want+3/304.8){ const k=want/(bb.max.y-bb.min.y); obj.scale.y*=k; obj.position.y += (bb.min.y-obj.position.y)*(1-k); } }
    if(def.fit && def.src){ const S=MODULES[def.src];                       // a loft closure made to its loft
      if(def.fitY) obj.scale.y *= def.heightFt/S.heightFt; if(def.fitZ!==false) obj.scale.z *= def.depthFt/S.depthFt;
      // a loft's side panel over a wall's filler is made to the filler (js/hl_reveal.js loftClosures): drawn at its own
      // 118 mm, centred over a 164 mm filler, it left a gap at the loft and one at the wall (PD, 4 Nov 2026: "the inner
      // side filler at the top still has a gap")
      if(/^loftSide/.test(def.hl.role||'') && L && Math.abs(L-def.wFt)>0.003) obj.scale.x *= L/def.wFt; }
    if(def.d2==='hlfill' && H && def.heightFt && Math.abs(H-def.heightFt)>0.003) obj.scale.y *= H/def.heightFt;   // a filler as high as what it closes beside
    const f = FINISHES[fk];
    let tint = def.hl.shutter_hex ? new THREE.Color(def.hl.shutter_hex).convertSRGBToLinear() : null;
    // a unit sent with no shutter colour (the blind corners still open to new designs): its fronts by their material, which
    // SKU Creator's models name "<colour>|satin|..."; such a unit stayed off-white in a blue kitchen (21 Oct 2026)
    const FRONT=/\|(satin|gloss|matte?)\|/i; let byName=false;                  // (its carcass is the same colour: only the named fronts)
    if(!tint){ let hx=null; obj.traverse(o=>{ if(!hx && o.isMesh && o.material && FRONT.test(o.material.name||'')) hx=(String(o.material.name).match(/^#[0-9a-f]{6}/i)||[])[0]; });
      if(hx){ tint=new THREE.Color(hx).convertSRGBToLinear(); byName=true; } }
    let shut = f ? shutterMat(fk, f) : null;
    if(!shut && tint) obj.traverse(o=>{ if(!shut && o.isMesh && o.material && o.material.color && near(o.material.color, tint)) shut=o.material; });   // 'asis': its own front
    const side = visibleMat(fk, f, shut), allFace = def.hl.role==='tvPanel' || allFaceOf(def);
    obj.traverse(o=>{
      if(!o.isMesh) return;
      o.castShadow = o.receiveShadow = true;
      if(!o.material || !o.material.color) return;
      // a wall panel, a filler and a loft's closures are all face: every face takes the finish (a filler and a closure
      // as the visible side does); otherwise the fronts take it
      if(allFace){ if(side && !o.material.transparent && !(o.material.metalness>0.5)) o.material = def.hl.role==='tvPanel' ? shut : side; return; }
      if(f && shut && tint && near(o.material.color, tint) && (!byName || FRONT.test(o.material.name||''))) o.material = shut;   // (site work and panelling carry no shutter colour)
    });
    // the carcass's own colour is for inside closed shutters only: what shows with no shutter in front of it (an open
    // shelf unit whole, the inside of an open bay, its shelves) takes the unit's face colour (PD, 12 Nov 2026: "if it's an
    // open shelf, it can't be internal carcase colour. It has to be the external or the exterior-facing colour. Internal
    // carcase only applies for closed shutters"). A part is behind a shutter where its middle, seen from the front, falls
    // within a shutter's outline
    if(f && shut && side && !allFace){
      obj.updateMatrixWorld(true);
      // a panel in the shutter's material at the unit's back is its back, not a front (SKU Creator's open units name their
      // back so: OW-UNIT): in a darker tone of the same wood, as the inside of an open shelf reads (PD, 22 Nov 2026: "The back
      // panel is still missing in open volume units": its grain through the opening read as the fluted panel behind it)
      { const BB=new THREE.Box3().setFromObject(obj); obj.traverse(o=>{ if(!o.isMesh || o.material!==shut) return; const b=new THREE.Box3().setFromObject(o);
          const dz=BB.max.z-BB.min.z; if(dz>0 && (b.max.z-b.min.z)<0.12*dz && b.max.z<BB.min.z+0.3*dz){ const k=shut.uuid; let m=_backOf[k]; if(!m){ m=_backOf[k]=shut.clone(); m.color=(shut.color||new THREE.Color(1,1,1)).clone().multiplyScalar(0.62); m.roughness=Math.max(0.7, shut.roughness||0); m.envMapIntensity=0.2; m.userData=Object.assign({}, shut.userData, { back:true }); } o.material=m; } }); }
      // an open part closed behind and under (PD, 23 Nov 2026, on a bedside's open shelf over its drawer: "the back panel and
      // the base panel for the open drawer are both missing. This also is universal and needs a universal fix"): where a
      // unit's fronts stop short of its top (HLJ-ST1DR's drawer front reaches 274 mm of its 509) and its model has no board
      // behind or under that opening, a back panel in the back's tone and a base in the face colour are drawn there (drawing
      // only: the cut list and the price are SKU Creator's). A wardrobe's shutters cover it whole, so it takes none
      // (nor a vanity, whose open top is the basin's; a Gola unit's channel; a loft; a trim or a panel)
      if(!/^wardrobe|^vanity|^gola|^kLoft|^loft|Loft$|^wallTrim|^dado|Panel$/i.test(def.hl.role||'') && !/wardrobe|vanity/i.test(def.hl.group||'')) try{
        obj.updateMatrixWorld(true);
        const B=new THREE.Box3().setFromObject(obj), u=1/304.8, W=B.max.x-B.min.x, Dp=B.max.z-B.min.z, boxes=[];
        obj.traverse(o=>{ if(o.isMesh && o.material && !o.material.transparent && o.name!=='reveals') boxes.push({ o, b:new THREE.Box3().setFromObject(o) }); });
        const fr=boxes.filter(x=>x.o.material===shut && (x.b.max.z-x.b.min.z)<Math.min(x.b.max.x-x.b.min.x, x.b.max.y-x.b.min.y) && x.b.max.z>B.max.z-0.3*Dp).map(x=>x.b);
        const tops=boxes.filter(x=>(x.b.max.y-x.b.min.y)<=30*u && x.b.max.y>=B.max.y-3*u && (x.b.max.x-x.b.min.x)>=0.6*W).map(x=>x.b.min.y);
        const ceil=tops.length ? Math.min(...tops) : B.max.y;
        if(fr.length){ const y0=Math.max(...fr.map(b=>b.max.y)), zF=Math.min(...fr.map(b=>b.min.z));
          if(ceil-y0>=80*u && y0>B.min.y+50*u){
            const sideT=Math.min(18*u, 0.05*W), x0=B.min.x+sideT, x1=B.max.x-sideT, over=(a0, a1, b0, b1)=>Math.max(0, Math.min(a1, b1)-Math.max(a0, b0));
            const hasBack=boxes.some(x=>(x.b.max.z-x.b.min.z)<=25*u && x.b.max.z<B.min.z+0.4*Dp && over(x.b.min.x, x.b.max.x, x0, x1)>=0.6*(x1-x0) && over(x.b.min.y, x.b.max.y, y0, ceil)>=0.6*(ceil-y0));
            const hasBase=boxes.some(x=>(x.b.max.y-x.b.min.y)<=30*u && Math.abs(x.b.max.y-y0)<=25*u && over(x.b.min.x, x.b.max.x, x0, x1)>=0.6*(x1-x0) && over(x.b.min.z, x.b.max.z, B.min.z, zF)>=0.5*(zF-B.min.z));
            const add=(m, xa, xb, ya, yb, za, zb)=>{ const g=new THREE.Mesh(new THREE.BoxGeometry(xb-xa, yb-ya, zb-za), m); g.position.set((xa+xb)/2, (ya+yb)/2, (za+zb)/2); g.castShadow=g.receiveShadow=true; g.userData.closed=true; g.updateMatrixWorld(true); obj.attach(g); };
            if(!hasBack){ let m=_backOf[shut.uuid]; if(!m){ m=_backOf[shut.uuid]=shut.clone(); m.color=(shut.color||new THREE.Color(1,1,1)).clone().multiplyScalar(0.62); m.roughness=Math.max(0.7, shut.roughness||0); m.envMapIntensity=0.2; m.userData=Object.assign({}, shut.userData, { back:true }); }
              add(m, x0, x1, y0, ceil, B.min.z, B.min.z+8*u); }
            if(!hasBase) add(side, x0, x1, y0, y0+18*u, B.min.z+(hasBack ? 0 : 8*u), zF);
          } }
      }catch(e){ console.warn('[hl] open part closed', e); }
      const fronts=[]; obj.traverse(o=>{ if(o.isMesh && o.material===shut) fronts.push(new THREE.Box3().setFromObject(o)); });
      const tol=0.03;                                                                                     // ft: 9 mm
      obj.traverse(o=>{ if(!o.isMesh || !o.material || o.material===shut || (o.material.userData||{}).back || !o.material.color || o.material.transparent || o.material.metalness>0.5) return;
        const b=new THREE.Box3().setFromObject(o), cx=(b.min.x+b.max.x)/2, cy=(b.min.y+b.max.y)/2;
        if(!fronts.some(s=>cx>=s.min.x-tol && cx<=s.max.x+tol && cy>=s.min.y-tol && cy<=s.max.y+tol)) o.material=side; });
      // a TV wall's units stand in the living room, seen from every side: no carcass board shows white (PD, 21 Nov 2026, Aston
      // Park E7: "The wall unit looks funny, with an internal carcase visible on one side": the Fusion console's open top
      // storage and its end boards, which line up with the drawers, stayed in the carcass's white)
      // no internals (PD, 22 Nov 2026: "Make sure that we're not adding any internals in the 3D of these homes because,
      // logically, we don't need to"): behind solid fronts, a part wholly inside the carcass (a shelf, a drawer box, a rail,
      // a divider) is never seen, and every one was a mesh to draw, pack and send. Its sides, top, base, back and fronts
      // stay; a glass-fronted or open unit keeps what shows through it
      if(fronts.length && !def.hl.glass && !/glass|mirror/.test(fk||'')){
        const B=new THREE.Box3().setFromObject(obj), t=0.05, drop=[], wardrobe=/^wardrobe/i.test(def.hl.role||'') || /wardrobe/i.test(def.hl.group||'');
        obj.traverse(o=>{ if(!o.isMesh || o.material===shut || o.material.transparent || o.userData.closed) return; const b=new THREE.Box3().setFromObject(o), cx=(b.min.x+b.max.x)/2, cy=(b.min.y+b.max.y)/2;
          const inside=b.min.x>B.min.x+t && b.max.x<B.max.x-t && b.min.y>B.min.y+t && b.max.y<B.max.y-t && b.min.z>B.min.z+0.03 && b.max.z<B.max.z-0.03;
          // a back panel stays on every unit but a wardrobe (PD, 22 Nov 2026: "add back panels to visible units ... in
          // wardrobes, you can take out back panels, but need to keep it everywhere else ... Especially the TV unit")
          const back=(b.max.z-b.min.z)<0.1 && b.max.z<B.min.z+0.15 && !wardrobe;
          if(inside && !back && fronts.some(s=>cx>=s.min.x-tol && cx<=s.max.x+tol && cy>=s.min.y-tol && cy<=s.max.y+tol)) drop.push(o); });
        drop.forEach(o=>o.parent && o.parent.remove(o));
      }
      // the reveals (PD, 22 Nov 2026: "our base units in our 3D model look really bad ... A drawer should feel like a drawer"):
      // the models' fronts stand 2 mm apart and the view draws no shadow in so fine a gap, so a run of drawers read as one
      // slab. Each front is made 1.5 mm smaller all round and a dark shadow line drawn just behind it, as a real 3 to 4 mm
      // reveal looks: each door and drawer reads as its own, and a unit apart from the next. One mesh a unit
      if(fronts.length){
        obj.updateMatrixWorld(true);
        const B=new THREE.Box3().setFromObject(obj), u=(B.max.x-B.min.x)/Math.max(1, def.wFt*304.8), inv=new THREE.Matrix4().copy(obj.matrixWorld).invert();
        const pos=[], quad=(x0, y0, x1, y1, z)=>{ pos.push(x0,y0,z, x1,y0,z, x1,y1,z, x0,y0,z, x1,y1,z, x0,y1,z); };
        obj.traverse(o=>{ if(!o.isMesh || o.material!==shut) return; const b=new THREE.Box3().setFromObject(o);
          const sx=Math.max(1e-6, b.max.x-b.min.x), sy=Math.max(1e-6, b.max.y-b.min.y), sz=b.max.z-b.min.z; if(sz>Math.min(sx, sy)) return;   // a front faces forward
          o.scale.x*=Math.max(0.9, 1-3*u/sx); o.scale.y*=Math.max(0.9, 1-3*u/sy);   // 1.5 mm in all round: a 5 mm reveal reads across a room
          const lo=new THREE.Vector3(b.min.x-2*u, b.min.y-2*u, b.min.z-0.5*u).applyMatrix4(inv), hi=new THREE.Vector3(b.max.x+2*u, b.max.y+2*u, b.min.z-0.5*u).applyMatrix4(inv);
          quad(Math.min(lo.x, hi.x), Math.min(lo.y, hi.y), Math.max(lo.x, hi.x), Math.max(lo.y, hi.y), lo.z); });
        if(pos.length){ const g=new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.computeVertexNormals();
          const m=_reveal || (_reveal=new THREE.MeshStandardMaterial({ color:new THREE.Color('#1c1916').convertSRGBToLinear(), roughness:1, metalness:0 }));
          const mesh=new THREE.Mesh(g, m); mesh.name='reveals'; obj.add(mesh); }
      }
      if((def.hl.group==='TV unit' || /^tv|^living/i.test(def.hl.role||'')) && !def.hl.glass)
        obj.traverse(o=>{ if(o.isMesh && o.name!=='reveals' && o.material && !(o.material.userData||{}).back && o.material!==shut && o.material.color && !o.material.transparent && !(o.material.metalness>0.5)) o.material=side; });
    }
    if(def.hl.glass) try{ glassLook(obj, def, rec); }catch(e){ console.warn('[hl] glass look', e); }
    // a filler or a closing panel 3 mm short at its top (PD, 22 Nov 2026: "the top part of the fillers is glitching"): a
    // wardrobe's filler and the loft side panel over it met face to face at one height, and the two faces flickered
    if(allFace || def.d2==='hlfill'){ const b0=new THREE.Box3().setFromObject(obj), hh=b0.max.y-b0.min.y, mmU=hh/Math.max(1, ((H||def.heightFt)||1)*304.8); if(hh>0) obj.scale.y*=Math.max(0.95, 1-3*mmU/hh); }
    const bb = new THREE.Box3().setFromObject(obj), c = bb.getCenter(new THREE.Vector3());
    // front face on the front of the footprint (not the model's own centre): a frame-and-shutter loft is
    // only a frame and shutters at the front of its bay, in line with the unit below
    const Dft=(made && D) || def.depthFt;                           // made to a depth: its front where that depth puts it
    obj.position.x -= c.x; obj.position.z -= Dft ? bb.max.z - Dft/2 : c.z; obj.position.y += (def.mountFt||0) - bb.min.y;
    const G = new THREE.Group(); G.add(obj); G.userData.hl = def.hl.code;
    // (a model whose fronts no finish or name gives a material, as SKU Creator V2's Nucleus-drawn units: its own largest
    // opaque surface, its doors, for its visible sides and skirting; 15 Nov 2026, V2's wardrobes stood with no skirting)
    const sideOr = side || (()=>{ let best=null, area=0; obj.traverse(o=>{ if(!o.isMesh || !o.material || o.material.transparent || o.material.metalness>0.5) return;
      const b=new THREE.Box3().setFromObject(o), a=(b.max.x-b.min.x)*(b.max.y-b.min.y); if(a>area){ area=a; best=o.material; } }); return best; })();
    if(sideOr && !allFace) try{ visibleSides(G, def, rec, sideOr); }catch(e){ console.warn('[hl] visible sides', e); }
    if(side && !allFace && /^(Base|Tall)$/.test(def.hl.group||'') && /^(k|gola)/.test(def.hl.role||'') && !((def.mountFt||0)>0.1)) try{ plinthReturns(G, rec); }catch(e){ console.warn('[hl] plinth returns', e); }
    if(shut && /Blind/.test(def.hl.role||'')) try{ blindFlush(G, shut); }catch(e){ console.warn('[hl] blind corner', e); }
    if(side && def.d2==='hlfill' && def.hl.group==='Wardrobe' && (def.mountFt||0)<1) try{ fillerOnSkirting(G, obj, rec, side, Dft); }catch(e){ console.warn('[hl] filler skirting', e); }
    else if(side && def.d2==='hlfill' && def.hl.role==='kWallFiller') try{ fillerSides(G, obj, rec, side, Dft); }catch(e){ console.warn('[hl] filler sides', e); }
    else if(def.d2==='hlfill' && /^(golaFiller|kFiller)$/.test(def.hl.role||'') && (def.mountFt||0)>0.1) try{ baseFillerSkirt(G, obj, def); }catch(e){ console.warn('[hl] base filler skirting', e); }
    return G;
  };
  // a kitchen unit's plinth at an open end of its run, turned back to the wall under its visible side: the models run their
  // skirting along the front only, set back between the legs, so an open end showed its legs and the floor under the
  // carcass (PD, 14 Nov 2026: "the kitchen base units' sides don't have fillers at the bottom"). js/cutlist.js counts the
  // return in the room's PVC skirting, and engine/dqc.js checks the two agree
  function plinthReturns(G, rec){
    const ends=openEnds(rec); if(!ends.lo && !ends.hi) return;
    G.updateMatrixWorld(true); const all=new THREE.Box3().setFromObject(G), w=all.max.x-all.min.x; let sk=null, sb=null;
    G.traverse(o=>{ if(sk || !o.isMesh || !o.material || o.userData.plinthReturn) return;
      const b=new THREE.Box3().setFromObject(o), h=b.max.y-b.min.y;
      if(b.min.y-all.min.y<0.05 && h>0.2 && h<=0.5 && b.max.x-b.min.x>=0.5*w && b.max.z-b.min.z<0.15 && all.max.z-b.max.z<0.6){ sk=o; sb=b; } });   // its skirting, along the front
    // (an L corner's skirting runs along its front leg only, under half its width: the front-most low strip then, so its open
    // end is closed too; 7 Dec 2026, a corner unit at the end of a short run stood on its legs)
    if(!sk) G.traverse(o=>{ if(!o.isMesh || !o.material || o.userData.plinthReturn) return; const b=new THREE.Box3().setFromObject(o), h=b.max.y-b.min.y;
      if(b.min.y-all.min.y<0.05 && h>0.2 && h<=0.5 && b.max.x-b.min.x>=0.25*w && b.max.z-b.min.z<0.15 && (!sb || b.max.z>sb.max.z)){ sk=o; sb=b; } });
    if(!sk) return;
    const t=Math.max(0.03, sb.max.z-sb.min.z), back=all.min.z, len=sb.min.z-back; if(len<0.3) return;
    [['lo', all.min.x+t/2], ['hi', all.max.x-t/2]].forEach(([k, x])=>{ if(!ends[k]) return;
      const m=new THREE.Mesh(new THREE.BoxGeometry(t, sb.max.y-sb.min.y, len), sk.material); m.position.set(x, (sb.min.y+sb.max.y)/2, back+len/2);
      m.castShadow=m.receiveShadow=true; m.userData.skirting=true; m.userData.plinthReturn=true; G.add(m); });
  }
  // a blind corner's second filler (Nucleus sets it a board forward of the first, "-D-T") came drawn 18 mm proud of the
  // fronts and over the edge of the corner unit's shutter: a strip standing out of the run at every blind corner (PD, 14
  // Nov 2026: "the middle fillers, which are the narrow striped ones, are actually protruding out instead of aligning with
  // the base units"). It is drawn in the fronts' plane, beside the shutter over the blind part; the cut list still cuts it
  function blindFlush(G, shut){
    G.updateMatrixWorld(true); const all=new THREE.Box3().setFromObject(G), h=all.max.y-all.min.y, fr=[];
    G.traverse(o=>{ if(o.isMesh && o.material===shut) fr.push({ o, b:new THREE.Box3().setFromObject(o) }); });
    const wide=fr.filter(f=>f.b.max.x-f.b.min.x>=0.6 && f.b.max.y-f.b.min.y>=0.4*h); if(!wide.length) return;
    const face=Math.max(...wide.map(f=>f.b.max.z));                                  // the fronts' face
    fr.filter(f=>!wide.includes(f) && f.b.max.z>face+0.02 && f.b.max.x-f.b.min.x<0.5 && f.b.max.y-f.b.min.y>=0.4*h).forEach(({ o, b })=>{
      const cx=(b.min.x+b.max.x)/2, sw=b.max.x-b.min.x, P=wide.find(f=>b.min.x<f.b.max.x-0.01 && b.max.x>f.b.min.x+0.01);   // the shutter it stood over
      let nx=cx; if(P){ const pc=(P.b.min.x+P.b.max.x)/2, Q=wide.find(f=>f!==P && Math.abs((f.b.min.x+f.b.max.x)/2-pc)>0.1);   // the blind panel beside it
        const toHi=Q ? (Q.b.min.x+Q.b.max.x)/2>pc : cx>pc; nx=toHi ? P.b.max.x+sw/2 : P.b.min.x-sw/2; }
      const p=o.getWorldPosition(new THREE.Vector3()); p.x+=nx-cx; p.z+=face+0.0016-b.max.z; o.parent.worldToLocal(p); o.position.copy(p); o.userData.blindFlush=true; });
  }
  // a wardrobe's filler stands on the run's skirting, which runs on under it (PD, 7 Nov 2026: "shouldn't the filler also
  // come above the skirting, right? The skirting covers end to end"; it ran to the floor and the skirting stopped at it), in
  // the face's colour as a wardrobe's skirting is (visibleSides, above); and at a run's open end its side is closed by a
  // board the run's depth, in the same face (PD, 4 Nov 2026: "The filler is sitting, so there's no side panel on the
  // filler"). Its model is its front board alone, 18 mm at the face (the Hinged Wardrobe Filler, HWF). js/cutlist.js cuts
  // the same: the filler a skirting shorter, a skirting under it, the side panel at an open end
  const FILL_SKIRT = 100/304.8, BOARD = 18/304.8;
  window.HL_FILLER_SKIRT_MM = 100;
  function fillerOnSkirting(G, obj, rec, side, D){
    G.updateMatrixWorld(true); const b0=new THREE.Box3().setFromObject(obj), h=b0.max.y-b0.min.y; if(h<3*FILL_SKIRT) return;
    obj.scale.y *= (h-FILL_SKIRT)/h; obj.updateMatrixWorld(true); const b1=new THREE.Box3().setFromObject(obj); obj.position.y += b0.min.y+FILL_SKIRT-b1.min.y;
    const face=b0.max.z, w=b0.max.x-b0.min.x, add=(m, x, y, z)=>{ m.position.set(x, y, z); m.castShadow=m.receiveShadow=true; G.add(m); return m; };
    add(new THREE.Mesh(new THREE.BoxGeometry(w, FILL_SKIRT, BOARD), side), (b0.min.x+b0.max.x)/2, b0.min.y+FILL_SKIRT/2, face-5/304.8-BOARD/2).userData.skirting=true;
    const ends=openEnds(rec), dep=Math.max(BOARD, (D||1.9)-BOARD);
    [['lo', b0.min.x+BOARD/2], ['hi', b0.max.x-BOARD/2]].forEach(([k, x])=>{ if(ends[k]) add(new THREE.Mesh(new THREE.BoxGeometry(BOARD, h, dep), side), x, b0.min.y+h/2, face-BOARD-dep/2).userData.fillerSide=true; });
  }
  // a glass-shuttered unit's frame and glass (PD, 15 Nov 2026: "instead of making it steelish or aluminium-coloured, let's
  // make it black because black looks nice ... we actually do have options for clear, tinted, and fluted, which we should
  // try and showcase"): an aluminium frame (its code ...AGS) drawn black anodised; its glass as the unit's glass shade
  // (its attr glass: a finish library code, js/rules_complete.js glassLooks), clear, tinted grey or bronze, or fluted
  const GLASS_LOOK = {
    'cfs-glass-clear-glass':            { col:0xdfeef2, op:0.22, rough:0.04 },
    'cfs-glass-grey-tinted-glass':      { col:0x4a5257, op:0.62, rough:0.06 },
    'cfs-glass-bronze-tinted-glass':    { col:0x6b4f3a, op:0.6, rough:0.06 },
    'cfs-glass-brown-tinted-glass':     { col:0x5a4232, op:0.62, rough:0.06 },
    'cfs-glass-normal-fluted-glass':    { col:0xe6eef0, op:0.8, rough:0.25, fluted:true },
    'cfs-glass-bronze-tinted-fluted-glass': { col:0x9a7458, op:0.85, rough:0.25, fluted:true },
    'cfs-glass-frosted-glass':          { col:0xeef2f3, op:0.78, rough:0.6 },
  };
  const _glassMat={}, _blackAlu=new THREE.MeshStandardMaterial({ color:0x17181a, metalness:0.55, roughness:0.38, name:'#17181a|black anodised|1|' });
  const flutedTex=()=>_canvasTex('fluted-glass2', (x, S)=>{ const n=16, w=S/n; for(let i=0;i<n;i++){ const g=x.createLinearGradient(i*w, 0, (i+1)*w, 0);
    g.addColorStop(0, 'rgba(120,132,138,1)'); g.addColorStop(0.35, 'rgba(250,252,252,1)'); g.addColorStop(0.65, 'rgba(225,232,234,1)'); g.addColorStop(1, 'rgba(120,132,138,1)'); x.fillStyle=g; x.fillRect(i*w, 0, w, S); } });
  function glassMatOf(code){ const L=GLASS_LOOK[code] || GLASS_LOOK['cfs-glass-clear-glass']; if(_glassMat[code]) return _glassMat[code];
    const m=new THREE.MeshStandardMaterial({ color:L.col, transparent:true, opacity:L.op, roughness:L.rough, metalness:0.1, depthWrite:false, name:'glass|'+code });
    if(L.fluted){ const t=flutedTex().clone(); t.needsUpdate=true; t.repeat.set(3, 1); m.map=t; }
    m.envMapIntensity=1; return (_glassMat[code]=m); }
  // a kitchen style's glass unit (js/kitchen_build.js, 11 Dec 2026) carries its frame's metal (attr frame: champagne, bronze,
  // silver, gold, black; PD, 11 Dec 2026: no black unless picked) and its glass is drawn by the glass library (js/glass3d.js),
  // real glass that tints, blurs or breaks into ribs what is behind it; a unit with no frame named keeps the black frame
  const _frameMat={};
  const frameMatOf=k=>window.SCGlass3D && SCGlass3D.metal ? SCGlass3D.metal(k) : (_frameMat[k] || (_frameMat[k]=new THREE.MeshStandardMaterial({ color:({ champagne:0xc6ae86, bronze:0x6c4d37, silver:0xc4c8cb, gold:0xd1a85c })[k] || 0x17181a, metalness:0.85, roughness:0.3, name:'#metal|'+k+' anodised|1|' })));
  function libGlass(code, o){ if(!window.SCGlass3D || !SCGlass3D.fromFinish || !SCGlass3D.material) return null; const g=SCGlass3D.fromFinish(code); if(!g) return null;
    const b=new THREE.Box3().setFromObject(o), sz=b.getSize(new THREE.Vector3()), w=Math.max(sz.x, sz.z);
    try{ return SCGlass3D.material(g.kind, g.shade, { far:true, w, lit:true }); }catch(e){ return null; } }
  function glassLook(obj, def, rec){
    const node=rec && rec.node, code=(node && node.getAttr && node.getAttr('glass')) || null, alu=/AGS/.test(def.hl.code||'') || /alumin/i.test(def.hl.name||def.n||'');
    const frame=(node && node.getAttr && node.getAttr('frame')) || null, fm=frame ? frameMatOf(frame) : _blackAlu;
    const gm0=code ? glassMatOf(code) : null;
    obj.traverse(o=>{ if(!o.isMesh || !o.material) return; const m=o.material;
      if(m.transparent || /glass/i.test(m.name||'')){ const gm=(frame && code && libGlass(code, o)) || gm0; if(gm){
          // a pane drawn with no texture coordinates (SKU Creator's models) takes flat ones across its face, else a fluted
          // texture draws nothing and the pane is not there
          if((gm.map || gm.normalMap) && o.geometry && !o.geometry.attributes.uv && o.geometry.attributes.position){ const g=o.geometry=o.geometry.clone(), P=g.attributes.position; g.computeBoundingBox();
            const b=g.boundingBox, sz=b.getSize(new THREE.Vector3()), ax=['x','y','z'].sort((p,q)=>sz[q]-sz[p]), u=ax.includes('x') && sz.x>=sz.z*0.5 ? 'x' : 'z', v='y', uv=new Float32Array(P.count*2);
            for(let i=0;i<P.count;i++){ uv[2*i]=(P['get'+u.toUpperCase()](i)-b.min[u])/(sz[u]||1); uv[2*i+1]=(P.getY(i)-b.min.y)/(sz.y||1); }
            g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); }
          o.material=gm; o.castShadow=false; } return; }
      if(alu && m.metalness>0.5) o.material=fm; });
  }

  // a kitchen base filler stands on the plinth, as the units beside it do: their models carry an aluminium skirting 100 mm
  // high, 66 mm behind their fronts, and the filler none, so the skirting stopped at it (PD, 15 Nov 2026: "There's also a
  // gap in the skirting"). The same strip runs under it
  const SKIRT_BACK=66/304.8, SKIRT_T=16/304.8;
  function baseFillerSkirt(G, obj, def){
    G.updateMatrixWorld(true); const b=new THREE.Box3().setFromObject(obj), mount=def.mountFt||0; if(!isFinite(b.min.x)) return;
    const m=new THREE.Mesh(new THREE.BoxGeometry(b.max.x-b.min.x, mount, SKIRT_T), new THREE.MeshStandardMaterial({ color:0xc9ccd1, metalness:1, roughness:0.35, name:'#c9ccd1|metal|1|' }));
    m.position.set((b.min.x+b.max.x)/2, mount/2, b.max.z-SKIRT_BACK-SKIRT_T/2);   // its front face on the units' (it stood 16 mm proud of them)
    m.castShadow=m.receiveShadow=true; m.userData.skirting=true; G.add(m);
  }
  // a kitchen's wall filler at a run's open end under its lofts (js/rules_complete.js kitchenLofts, case 13): its side
  // closed by a board the run's depth in the same face, as a wardrobe filler's (above); no skirting on the wall
  function fillerSides(G, obj, rec, side, D){
    G.updateMatrixWorld(true); const b0=new THREE.Box3().setFromObject(obj), h=b0.max.y-b0.min.y, face=b0.max.z, ends=openEnds(rec), dep=Math.max(BOARD, (D||1.1)-BOARD);
    [['lo', b0.min.x+BOARD/2], ['hi', b0.max.x-BOARD/2]].forEach(([k, x])=>{ if(!ends[k]) return;
      const m=new THREE.Mesh(new THREE.BoxGeometry(BOARD, h, dep), side); m.position.set(x, b0.min.y+h/2, face-BOARD-dep/2); m.castShadow=m.receiveShadow=true; m.userData.fillerSide=true; G.add(m); });
  }
})();
