/* The space planner's hands and eyes inside the canvas (engine/planner/planner.mjs runs it headless; the browser
   can load it too). Three calls on window.SCPlanner:
     sheet()   the living space as words and numbers: its parts, every wall (length, doors, windows, openings, what
               is on the other side) and every piece in it (kind, size, where, which way it faces, which wall it backs on)
     check()   the principles a placement can be checked on by code (engine/planner/principles.md), each pass or fail
     act(op)   one move: move, to_wall, remove, resize, add_storage, add_table, fit_rug. Kept only if the piece stays inside
               the space, hits nothing and keeps every walkway and the main door clear; else undone, with the reason.
   Feet throughout, from the space's top-left corner; x to the right (east), y down (south). Facing N/E/S/W.
   (PD, 11 Dec 2026: "a space planning agent, which comes alive once the floor plan is built and extruded. It looks at
   the different walls and allocates different elements to them ... then reviews it visually".) */
(function(){
  const F=()=>FT, r1=v=>Math.round(v*10)/10;
  const SKIP=/fan|_ac_|light|lamp_ceiling|cur_|curtain|pelmet|blind|switch|wiring|_fc_|ceiling/i;
  const SEAT_X=/ottoman|bench|settee|diwan|pouf/i, CHAIR=/chair|armchair|swivel|lounger|recliner(?!.*seater)/i, SOFA=/sofa|sectional|seater/i;
  const UNIT_TV=/^(tvConsole|tvBase|tvFloat|tvHanging|tvComposite|tvConsoleSliding|tvConsoleDrawerOpen|livingBase|livingBase1S)$/;
  const PANEL_TV=/^(tvWallPanel|tvPanel|tvBackPanel)$/, STORE=/^(display|crockery|crockeryTall1|living\w+|sideboard\w+|puja|shoeRack)$/;
  let seq=0;
  const ref=n=>{ let s=n.getAttr('scid'); if(!s){ s='p'+(++seq); n.setAttr('scid', s); } return s; };
  const roleOf=g=>((((MODULES[g.getAttr('modType')]||{}).hl)||{}).role)||'';
  const nameOf=n=>n.getAttr('isRug') ? 'rug' : n.getAttr('isModular') ? ((((MODULES[n.getAttr('modType')]||{}).hl)||{}).code||'')+' '+(n.getAttr('label')||'') : (n.getAttr('skuName')||((SKUS[n.getAttr('skuId')]||{}).name)||n.getAttr('skuId')||'');
  function kindOf(n){
    if(n.getAttr('isRug')) return 'rug';
    if(n.getAttr('isModular')){ const r=roleOf(n); return UNIT_TV.test(r) ? 'tv_unit' : PANEL_TV.test(r) ? 'tv_panel' : r==='partition' ? 'partition' : STORE.test(r) ? (/Tall|display|crockery|puja/.test(r) ? 'tall_storage' : 'low_storage') : 'unit:'+r; }
    const id=n.getAttr('skuId')||'', t=id+' '+nameOf(n);
    if(/^(tv|hlf_tv)|_tv_\d|\btv\b.*inch|-inch/i.test(t) && !/unit|console|panel/i.test(t)) return 'tv';
    if(/dining/i.test(t)) return 'dining_set';
    if(SEAT_X.test(t)) return 'extra_seat';
    if(/coffee|centre table|center table|nesting/i.test(t) && !/side[- _]?table/i.test(t)) return 'centre_table';
    if(/side[- _]?table|end table/i.test(t)) return 'side_table';
    if(SOFA.test(t) && !CHAIR.test(t.replace(/seater/ig,''))) return 'sofa';
    if(CHAIR.test(t)) return 'chair';
    if(/plant/i.test(t)) return 'plant';
    if(/lamp/i.test(t)) return 'floor_lamp';
    if(/console|sideboard|cabinet|bookshelf|shelf/i.test(t)) return 'loose_storage';
    if(/fridge|refrigerator|washing/i.test(t)) return 'appliance';
    return 'other';
  }
  // the living space: the biggest living room and every room open to it
  function space(){
    const all=layer.find('.room'), lv=all.filter(r=>r.getAttr('rtype')==='living').sort((a,b)=>b.width()*b.height()-a.width()*a.height())[0];
    if(!lv) return null;
    const parts=window.SCSpace ? SCSpace.of(lv) : [lv];
    const x0=Math.min(...parts.map(p=>p.x())), y0=Math.min(...parts.map(p=>p.y()));
    return { lv, parts, x0, y0, all };
  }
  const R=p=>({ x:p.x(), y:p.y(), w:p.width(), h:p.height() });
  const box=n=>n.getClientRect({ relativeTo:layer, skipShadow:true, skipStroke:true });
  const WAY_IN_KEY='the way in';   // as js/space_rules.js names it
  const facingOf=n=>{ const t=((n.rotation()%360)+360)%360, a=Math.round(t/90)%4; return ['S','W','N','E'][a]; };   // rot 0 faces south (down), 90 west, 180 north, 270 east
  const ROT={ S:0, W:90, N:180, E:270 }, DIR={ N:[0,-1], S:[0,1], E:[1,0], W:[-1,0] };
  const SIDES=['T','B','L','R'], SIDE_FACE={ T:'S', B:'N', L:'E', R:'W' };
  const inParts=(n, S)=>{ const b=box(n), cx=b.x+b.width/2, cy=b.y+b.height/2; return S.parts.some(p=>cx>=p.x()-2 && cx<=p.x()+p.width()+2 && cy>=p.y()-2 && cy<=p.y()+p.height()+2); };
  const pieces=S=>layer.find('.sku').filter(n=>!n.getAttr('prop') && !SKIP.test(n.getAttr('skuId')||'') && inParts(n, S))
    .concat(layer.find('.modular').filter(g=>inParts(g, S) && !/curtain|pelmet|blind/i.test(roleOf(g)) && (UNIT_TV.test(roleOf(g)) || PANEL_TV.test(roleOf(g)) || STORE.test(roleOf(g)) || roleOf(g)==='partition')))
    .concat(layer.find('.rug').filter(n=>n.getAttr('isRug') && inParts(n, S)));
  // the wall a piece backs on: its back within 0.75 ft of a wall's inner face
  function backWall(n, S){
    const b=box(n), f=facingOf(n), k=0.75*F(), wh=(typeof WALL_HALF!=='undefined' ? WALL_HALF : 3);
    for(const p of S.parts){ const q=R(p);
      const side={ S:'T', N:'B', E:'L', W:'R' }[f];
      const back={ T:b.y, B:b.y+b.height, L:b.x, R:b.x+b.width }[side], face={ T:q.y+wh, B:q.y+q.h-wh, L:q.x+wh, R:q.x+q.w-wh }[side];
      const within=(side==='T'||side==='B') ? (b.x+b.width/2>=q.x && b.x+b.width/2<=q.x+q.w) : (b.y+b.height/2>=q.y && b.y+b.height/2<=q.y+q.h);
      if(within && Math.abs(back-face)<=k) return p.getAttr('roomLabel')+':'+side; }
    return null;
  }
  function wallsOf(S){
    const out=[];
    S.parts.forEach(p=>{ const q=R(p), label=p.getAttr('roomLabel');
      SIDES.forEach(side=>{
        const horiz=side==='T'||side==='B', len=(horiz?q.w:q.h)/F(), line=side==='T'?q.y:side==='B'?q.y+q.h:side==='L'?q.x:q.x+q.w;
        const from=horiz ? [r1((q.x-S.x0)/F()), r1((line-S.y0)/F())] : [r1((line-S.x0)/F()), r1((q.y-S.y0)/F())];
        const to=horiz ? [r1((q.x+q.w-S.x0)/F()), from[1]] : [from[0], r1((q.y+q.h-S.y0)/F())];
        const ops=(p.openings||[]).filter(o=>o.getAttr('side')===side).map(o=>{ const t=o.getAttr('openType'), wide=(o.getAttr('wpx')||0)/F();
          // open: an opening with no door in it; off: its centre along the wall
          const kind=t==='window' ? (o.getAttr('slide') ? 'sliding window or balcony door' : 'window') : o.getAttr('open') || o.getAttr('passage') ? 'open passage' : o.getAttr('slide') ? 'sliding door' : 'door';
          return { kind, at:r1(((o.getAttr('off')||0)-(o.getAttr('wpx')||0)/2)/F()), width:r1(wide) }; });
        // what is on the other side: a room whose edge lies on this line and overlaps along it
        const other=S.all.filter(o=>o!==p).filter(o=>{ const u=R(o), e=side==='T'?u.y+u.h:side==='B'?u.y:side==='L'?u.x+u.w:u.x;
          if(Math.abs(e-line)>0.6*F()) return false; return horiz ? (u.x<q.x+q.w-F() && u.x+u.w>q.x+F()) : (u.y<q.y+q.h-F() && u.y+u.h>q.y+F()); })
          .map(o=>o.getAttr('roomLabel')+(S.parts.includes(o) ? ' (same open space)' : ''));
        out.push({ id:label+':'+side, room:label, side:{ T:'north', B:'south', L:'west', R:'east' }[side], from, to, length:r1(len), openings:ops, beyond:other.length ? other : ['outside or a shaft'] });
      }); });
    return out;
  }
  function describe(n, S){
    const b=box(n), k=kindOf(n);
    const o={ ref:ref(n), kind:k, name:nameOf(n).slice(0,80), x:r1((b.x+b.width/2-S.x0)/F()), y:r1((b.y+b.height/2-S.y0)/F()), w:r1(b.width/F()), d:r1(b.height/F()) };
    if(k!=='rug'){ o.facing=facingOf(n); o.back_on=backWall(n, S); }
    if(n.getAttr('isModular')){ o.unit_width_mm=Math.round((n.getAttr('wft')||0)*304.8); o.role=roleOf(n); }
    if(n.getAttr('accepted') || n.getAttr('liked')) o.customer_liked=true;
    return o;
  }
  function sheet(){
    const S=space(); if(!S) return { error:'no living room' };
    const area=S.parts.reduce((a,p)=>a+p.width()*p.height(), 0)/F()/F();
    const land=window.SpaceRules && SpaceRules.landing ? SpaceRules.landing() : null;
    return { units:'feet, from the space\'s north-west corner; x east, y south; facing is the way the front of a piece looks',
      space:{ parts:S.parts.map(p=>({ name:p.getAttr('roomLabel'), x:r1((p.x()-S.x0)/F()), y:r1((p.y()-S.y0)/F()), w:r1(p.width()/F()), h:r1(p.height()/F()) })), area_sqft:Math.round(area) },
      main_door_landing: land && land.x!=null ? { x:r1((land.x-S.x0)/F()), y:r1((land.y-S.y0)/F()), w:r1((land.w||0)/F()), h:r1((land.h||0)/F()) } : null,
      origin_ft:{ x:S.x0/F(), y:S.y0/F() },   // the space's north-west corner on the canvas, in ft
      clearances_ft:(c=>({ walkway_aim:c.walkway, walkway_minimum:c.minWalkway, sofa_to_table:c.sofaToTable, in_front_of_tv_unit:c.inFrontOfTv, around_dining:c.aroundDining, in_front_of_a_sliding_door:c.minWalkway, in_front_of_a_window:0 }))(((window.SPACE_RULES||{}).clear)||{}),
      walls:wallsOf(S), pieces:pieces(S).map(n=>describe(n, S)) };
  }
  // ---------------- the checks code can make ----------------
  function check(){
    const S=space(); if(!S) return [];
    const P=pieces(S), D=P.map(n=>({ n, d:describe(n, S) })), get=k=>D.filter(x=>x.d.kind===k);
    const out=[], add=(id, ok, what)=>out.push({ id, ok, what });
    const sofas=get('sofa').sort((a,b)=>b.d.w*b.d.d-a.d.w*a.d.d), sofa=sofas[0], tv=get('tv')[0], tbl=get('centre_table')[0];
    const vec=(a,b)=>{ const x=b.x-a.x, y=b.y-a.y, l=Math.hypot(x,y)||1; return [x/l, y/l, l]; };
    const dot=(f,v)=>DIR[f][0]*v[0]+DIR[f][1]*v[1];
    const TV=(window.SPACE_RULES||{}).tv||{ minFt:6, maxFt:12 };
    if(sofa && tv){ const v=vec(sofa.d, tv.d), along=dot(sofa.d.facing, v);
      add('sofa_faces_tv', along>0.82, `the sofa ${sofa.d.ref} faces ${sofa.d.facing}; the TV ${tv.d.ref} is ${r1(v[2])} ft from its centre, ${along>0.82 ? 'straight ahead' : 'off to one side or behind'}`);
      const front=v[2]-Math.max(sofa.d.w, sofa.d.d)*0+((sofa.d.facing==='N'||sofa.d.facing==='S') ? sofa.d.d/2 : sofa.d.w/2)*-1;
      add('tv_distance', front>=7 && front<=12, `the TV is ${r1(front)} ft from the sofa's front (7 to 10 ft is comfortable; at least 2,100 mm is a proposal)`); }
    else add('sofa_and_tv', false, `${sofa ? '' : 'no sofa'}${!sofa && !tv ? ' and ' : ''}${tv ? '' : 'no TV'} in the living space`);
    if(tv) D.filter(x=>['sofa','chair','extra_seat'].includes(x.d.kind)).forEach(x=>{ const v=vec(x.d, tv.d), a=dot(x.d.facing, v);
      if(a<-0.5) add('back_to_tv', false, `${x.d.kind} ${x.d.ref} has its back to the TV`); });
    if(sofa) D.filter(x=>x!==sofa && ['extra_seat','sofa'].includes(x.d.kind)).forEach(x=>{
      const same=x.d.facing===sofa.d.facing, horiz=sofa.d.facing==='N'||sofa.d.facing==='S', across=Math.abs(horiz ? x.d.y-sofa.d.y : x.d.x-sofa.d.x), gap=Math.abs(horiz ? x.d.x-sofa.d.x : x.d.y-sofa.d.y)-((horiz ? x.d.w+sofa.d.w : x.d.d+sofa.d.d)/2);
      if(same && across<2 && gap<3) add('seat_in_line', false, `${x.d.kind} ${x.d.ref} stands in a line beside the sofa, facing the same way (${r1(gap)} ft from its end)`); });
    if(tbl) D.filter(x=>['chair','extra_seat'].includes(x.d.kind) || (x.d.kind==='sofa' && x!==sofa)).forEach(x=>{
      const gx=Math.max(0, Math.abs(x.d.x-tbl.d.x)-(x.d.w+tbl.d.w)/2), gy=Math.max(0, Math.abs(x.d.y-tbl.d.y)-(x.d.d+tbl.d.d)/2), g=Math.hypot(gx, gy), turned=dot(x.d.facing, vec(x.d, tbl.d))>0.5;
      if(!(g<=2.5 && turned) && !x.d.back_on) add('seat_loose', false, `${x.d.kind} ${x.d.ref} is neither round the centre table (${r1(g)} ft off it${turned ? '' : ', not turned to it'}) nor against a wall`); });
    get('tv_unit').forEach(u=>{ const wall=u.d.back_on && sheetWall(S, u.d.back_on), sw=sofa ? Math.max(sofa.d.w, sofa.d.d) : 0, w=u.d.unit_width_mm/304.8;
      if(sofa && w>sw+2) add('tv_unit_size', false, `the TV unit ${u.d.ref} is ${u.d.unit_width_mm} mm, ${r1(w-sw)} ft wider than the sofa${wall ? ` on a ${wall.length} ft wall` : ''}: size it to the seating and use the rest for storage, or leave it plain`); });
    D.filter(x=>['tall_storage','low_storage','partition','loose_storage'].includes(x.d.kind) && !x.d.back_on).forEach(x=>add('free_standing', x.d.kind==='partition' ? null : false, `${x.d.kind} ${x.d.ref} stands free of any wall at (${x.d.x}, ${x.d.y})`));
    // the walkways, read only (SpaceRules.check would take pieces out): 3 = the aim (3 ft), 2 = the minimum, 1 = tight, 0 = none
    if(window.SpaceRules && SpaceRules.levels){ try{ const L=SpaceRules.levels()||{}, W=['no clear way', 'a tight way (under 2.5 ft)', 'the minimum (2.5 to 3 ft)', '3 ft clear'];
      const short=Object.keys(L).filter(k=>L[k]<3); add('walkways', !Object.keys(L).some(k=>L[k]<2), short.length ? 'walkways: '+short.map(k=>`to ${k}: ${W[L[k]]}`).join('; ') : 'every walkway 3 ft clear, the main door clear'); }catch(e){} }
    const rug=get('rug')[0];
    if(sofa && rug){ const sb=box(sofa.n), rb=box(rug.n), f=sofa.d.facing, k=0.3*F();
      const frontLine={ S:sb.y+sb.height, N:sb.y, E:sb.x+sb.width, W:sb.x }[f], into=DIR[f], under=(f==='S'||f==='N') ? (into[1]>0 ? rb.y<=frontLine-k && rb.y+rb.height>frontLine : rb.y+rb.height>=frontLine+k && rb.y<frontLine) : (into[0]>0 ? rb.x<=frontLine-k && rb.x+rb.width>frontLine : rb.x+rb.width>=frontLine+k && rb.x<frontLine);
      add('rug_under_sofa', under, under ? 'the rug runs under the sofa\'s front legs' : 'the rug does not reach under the sofa\'s front legs'); }
    return out;
  }
  const sheetWall=(S, id)=>wallsOf(S).find(w=>w.id===id);
  // what stops chairs being pulled out round a table: a wall or a piece within e ft of a side ('' when nothing does)
  function chairRoom(g, e){
    const S=space(), b=box(g), k=e*F(), t=0.35*F(), inn=(x, y)=>S.parts.some(p=>x>=p.x()-t && x<=p.x()+p.width()+t && y>=p.y()-t && y<=p.y()+p.height()+t) && S.parts.some(p=>x>=p.x()+2-t && x<=p.x()+p.width()-2+t && y>=p.y()+2-t && y<=p.y()+p.height()-2+t) && (S.parts.some(p=>x>=p.x()+2 && x<=p.x()+p.width()-2 && y>=p.y()+2 && y<=p.y()+p.height()-2) || S.parts.filter(p=>x>=p.x()-t && x<=p.x()+p.width()+t && y>=p.y()-t && y<=p.y()+p.height()+t).length>1);   // the thin wall line between two parts of one open space counts as floor
    const sides={ north:{ x:b.x, y:b.y-k, w:b.width, h:k }, south:{ x:b.x, y:b.y+b.height, w:b.width, h:k }, west:{ x:b.x-k, y:b.y, w:k, h:b.height }, east:{ x:b.x+b.width, y:b.y, w:k, h:b.height } };
    for(const [nm, z] of Object.entries(sides)){
      const pts=[0.1, 0.5, 0.9].flatMap(t=>[[z.x+z.w*t, z.y+z.h*0.1], [z.x+z.w*t, z.y+z.h*0.5], [z.x+z.w*t, z.y+z.h*0.9]]);
      if(!pts.every(([x, y])=>inn(x, y))) return `no room to pull the chairs out on its ${nm} side (a wall within ${e} ft)`;
      const hit=pieces(S).find(m=>m!==g && !m.getAttr('isRug') && (c=>c.x<z.x+z.w && c.x+c.width>z.x && c.y<z.y+z.h && c.y+c.height>z.y)(box(m)));
      if(hit) return `no room to pull the chairs out on its ${nm} side (${kindOf(hit)} ${ref(hit)} within ${e} ft)`;
    }
    return '';
  }
  // ---------------- one move ----------------
  function act(op){
    const S=space(); if(!S) return { ok:false, why:'no living room' };
    const find=r=>pieces(S).find(n=>ref(n)===r) || layer.find('.sku').concat(layer.find('.modular'), layer.find('.rug')).find(n=>n.getAttr('scid')===r);
    const before=window.SpaceRules && SpaceRules.levels ? (()=>{ try{ return SpaceRules.levels(); }catch(e){ return null; } })() : null;
    // how much of the main door's and the ways' clear floor each piece takes now, before this move
    const zones=(sp=>[sp.landing, ...(sp.wayZones||[]), ...(sp.mouthZones||[])].filter(Boolean))(window.SPACE_PLAN||{});
    const blockArea=n=>{ const b=box(n); return zones.reduce((a,z)=>a+Math.max(0, Math.min(b.x+b.width, z.x+z.w)-Math.max(b.x, z.x))*Math.max(0, Math.min(b.y+b.height, z.y+z.h)-Math.max(b.y, z.y)), 0); };
    const wasBlock=new Map(pieces(S).map(n=>[n, blockArea(n)]));
    const fits=n=>{ const b=box(n), cx=b.x+b.width/2, cy=b.y+b.height/2, inner=S.parts.some(p=>cx>=p.x() && cx<=p.x()+p.width() && cy>=p.y() && cy<=p.y()+p.height());
      if(!inner) return 'it would stand outside the living space';
      const tol=0.15*F(), hit=pieces(S).filter(m=>m!==n && !m.getAttr('isRug') && !n.getAttr('isRug') && kindOf(m)!=='tv_panel' && !(kindOf(n)==='tv' && /tv_unit|tv_panel/.test(kindOf(m))) && !(kindOf(m)==='tv' && kindOf(n)==='tv_unit')).find(m=>{ const c=box(m); return b.x<c.x+c.width-tol && b.x+b.width>c.x+tol && b.y<c.y+c.height-tol && b.y+b.height>c.y+tol; });
      if(hit) return `it would hit ${kindOf(hit)} ${ref(hit)}`;
      // inside the walls: no part of it past a part's edge unless into another part of the space
      const corners=[[b.x+tol,b.y+tol],[b.x+b.width-tol,b.y+tol],[b.x+tol,b.y+b.height-tol],[b.x+b.width-tol,b.y+b.height-tol]];
      if(!corners.every(([x,y])=>S.parts.some(p=>x>=p.x()+2 && x<=p.x()+p.width()-2 && y>=p.y()+2 && y<=p.y()+p.height()-2))) return 'it would go into a wall';
      if(window.SpaceRules && SpaceRules.inTheWay && !n.getAttr('isRug')){ try{ const w=SpaceRules.inTheWay(n, before); if(w){
        // a piece that already stood in a door's zone may move if it takes no more of it than it did (11 Dec 2026: on a
        // 2 BHK the TV unit sat in the foyer opening's zone, and every move to fix it was refused for being there); the
        // walkways are still checked
        if(!/stands in front of/.test(w) || !(blockArea(n) <= (wasBlock.get(n)||0) + 0.05*F()*F())) return w;
        const after=SpaceRules.levels()||{}, shut=Object.keys(before||{}).filter(k=>k===WAY_IN_KEY ? before[k]>=3 && (after[k]||0)<3 : (before[k]>=2 && (after[k]||0)<2) || (before[k]<2 && (after[k]||0)<before[k]));
        if(shut.length) return `it narrows ${shut.map(k=>k===WAY_IN_KEY ? 'the way in from the main door' : 'the way to '+k).join(', ')}`;
      } }catch(e){} }
      return '';
    };
    const toCentre=(n, x, y)=>{ const b=box(n), cx=b.x+b.width/2, cy=b.y+b.height/2; n.position({ x:n.x()+(S.x0+x*F()-cx), y:n.y()+(S.y0+y*F()-cy) }); };
    const keep=(n, undo, what)=>{ const why=fits(n); if(why){ undo(); return { ok:false, why }; } if(n.getAttr('isModular') && typeof redrawModule==='function') redrawModule(n); return { ok:true, did:what, piece:describe(n, S) }; };
    try{
      if(op.op==='move' || op.op==='to_wall'){
        const n=find(op.ref); if(!n) return { ok:false, why:'no piece '+op.ref };
        // a TV unit carries its TV and the panel behind it (held where they sit on it, turned with it)
        const rides=kindOf(n)==='tv_unit' ? pieces(S).filter(m=>/^(tv|tv_panel)$/.test(kindOf(m)) && (c=>{ const u=box(n), k=1.2*F(); return c.x+c.width/2>=u.x-k && c.x+c.width/2<=u.x+u.width+k && c.y+c.height/2>=u.y-k && c.y+c.height/2<=u.y+u.height+k; })(box(m))) : [];
        const t0=n.rotation()*Math.PI/180, local=rides.map(m=>{ const dx=m.x()-n.x(), dy=m.y()-n.y(); return { m, r:m.rotation()-n.rotation(), lx:dx*Math.cos(-t0)-dy*Math.sin(-t0), ly:dx*Math.sin(-t0)+dy*Math.cos(-t0), was:{ x:m.x(), y:m.y(), r:m.rotation() } }; });
        const carry=()=>{ const t=n.rotation()*Math.PI/180; local.forEach(o=>{ o.m.rotation(n.rotation()+o.r); o.m.position({ x:n.x()+o.lx*Math.cos(t)-o.ly*Math.sin(t), y:n.y()+o.lx*Math.sin(t)+o.ly*Math.cos(t) }); }); };
        const was={ x:n.x(), y:n.y(), r:n.rotation() }, undo=()=>{ n.rotation(was.r); n.position({ x:was.x, y:was.y }); local.forEach(o=>{ o.m.rotation(o.was.r); o.m.position({ x:o.was.x, y:o.was.y }); }); };
        if(op.op==='move'){ if(op.facing && ROT[op.facing]!=null) n.rotation(ROT[op.facing]); toCentre(n, +op.x, +op.y); carry(); return keep(n, undo, `moved to (${op.x}, ${op.y}) facing ${facingOf(n)}${rides.length ? ', its TV and panel with it' : ''}`); }
        const [rl, side]=String(op.wall||'').split(':'), p=S.parts.find(q=>q.getAttr('roomLabel')===rl) || S.all.find(q=>q.getAttr('roomLabel')===rl);
        if(!p || !SIDES.includes(side)) return { ok:false, why:'no wall '+op.wall };
        n.rotation(ROT[SIDE_FACE[side]]); const b=box(n), q=R(p), wh=(typeof WALL_HALF!=='undefined' ? WALL_HALF : 3), horiz=side==='T'||side==='B';
        const along=(horiz ? q.x : q.y)+(+op.along)*F(), depth=horiz ? b.height : b.width;
        const cx=horiz ? along : side==='L' ? q.x+wh+depth/2 : q.x+q.w-wh-depth/2, cy=horiz ? (side==='T' ? q.y+wh+depth/2 : q.y+q.h-wh-depth/2) : along;
        toCentre(n, (cx-S.x0)/F(), (cy-S.y0)/F()); carry(); return keep(n, undo, `against ${op.wall} at ${op.along} ft, facing ${facingOf(n)}${rides.length ? ', its TV and panel with it' : ''}`);
      }
      if(op.op==='remove'){ const n=find(op.ref); if(!n) return { ok:false, why:'no piece '+op.ref };
        if(n.getAttr('accepted') || n.getAttr('liked')) return { ok:false, why:'the customer liked this piece: suggest it instead' };
        const k=kindOf(n), nm=nameOf(n); n.destroy(); return { ok:true, did:`took out ${k} ${op.ref} (${nm.slice(0,60)})` }; }
      if(op.op==='resize'){ const n=find(op.ref); if(!n || !n.getAttr('isModular')) return { ok:false, why:'only a unit can be resized' };
        const def=MODULES[n.getAttr('modType')]||{}, mm=Math.round(+op.width_mm), lo=Math.round((def.minWft||def.wFt*0.5||1.5)*304.8), was=n.getAttr('wft');
        if(!(mm>=300)) return { ok:false, why:'width_mm must be 300 or more' };
        const w=mm/304.8; n.setAttr('wft', w); n.offsetX(w*F()/2); if(typeof redrawModule==='function') redrawModule(n); if(typeof repriceModule==='function') repriceModule(n);
        const why=fits(n); if(why){ n.setAttr('wft', was); n.offsetX(was*F()/2); redrawModule(n); repriceModule(n); return { ok:false, why }; }
        // the TV and its panel stay centred on the unit
        return { ok:true, did:`made ${op.ref} ${mm} mm wide (it was ${Math.round(was*304.8)} mm)${mm<lo ? '; under the size the catalogue makes it, so it is made to order' : ''}`, piece:describe(n, S) }; }
      if(op.op==='add_storage'){
        const ROLE={ tall:'livingTall1S', tall_glass:'livingTallGlass', display:'display', low_drawers:'livingDrawers2', low_unit:'livingSide1S1DR', sideboard:'sideboard2S', crockery:'crockery' }[op.kind];
        const id=ROLE && Object.keys(MODULES).find(k=>((MODULES[k].hl||{}).role===ROLE) && !MODULES[k].closed);
        if(!id) return { ok:false, why:'no catalogue unit for '+op.kind };
        const [rl, side]=String(op.wall||'').split(':'), p=S.parts.find(q=>q.getAttr('roomLabel')===rl); if(!p || !SIDES.includes(side)) return { ok:false, why:'no wall '+op.wall };
        const g=placeModAt(id, p, side, (+op.along)*F()); if(!g) return { ok:false, why:'the unit could not be placed' };
        if(op.width_mm){ const w=op.width_mm/304.8; g.setAttr('wft', w); g.offsetX(w*F()/2); }
        if(typeof redrawModule==='function') redrawModule(g); if(typeof repriceModule==='function') repriceModule(g);
        return keep(g, ()=>g.destroy(), `added ${op.kind} (${(MODULES[id].hl||{}).code}) on ${op.wall} at ${op.along} ft`);
      }
      // a centre table in front of the sofa, its gap the rules' (sofa_to_table); the small one for a 2-seater (as js/space_rules.js picks)
      if(op.op==='add_table'){
        const P=pieces(S), sofa=op.sofa ? find(op.sofa) : P.filter(n=>kindOf(n)==='sofa').sort((a,b)=>box(b).width*box(b).height-box(a).width*box(a).height)[0];
        if(!sofa) return { ok:false, why:'no sofa to put a table in front of' };
        if(P.some(n=>kindOf(n)==='centre_table')) return { ok:false, why:'there is a centre table already: move it instead' };
        const two=/2 ?seat|hlf_sofa_2s/i.test((sofa.getAttr('skuId')||'')+' '+nameOf(sofa)), ids=op.size==='small' || two ? ['hlf_coffee_small','coffeeRound'] : ['coffeeRound','hlf_coffee_small'];
        const id=ids.find(k=>SKUS[k]); if(!id) return { ok:false, why:'no centre table in the catalogue' };
        addSku(id, false); const g=layer.find('.sku').slice(-1)[0]; if(!g || g.getAttr('skuId')!==id) return { ok:false, why:'the table could not be placed' };
        const f=facingOf(sofa), [nx, ny]={ N:[0,-1], S:[0,1], E:[1,0], W:[-1,0] }[f]||[0,1], sb=box(sofa), tb=box(g), gap=(((window.SPACE_RULES||{}).clear||{}).sofaToTable||1.5)*F();
        const off=(nx ? sb.width : sb.height)/2+gap+(nx ? tb.width : tb.height)/2, cx=sb.x+sb.width/2+nx*off, cy=sb.y+sb.height/2+ny*off;
        toCentre(g, op.x!=null ? +op.x : (cx-S.x0)/F(), op.y!=null ? +op.y : (cy-S.y0)/F());
        return keep(g, ()=>g.destroy(), `added a centre table (${nameOf(g).slice(0,50)}) in front of ${ref(sofa)}`);
      }
      // a dining set of 6 (2 + 2 + 1 + 1), 4 or 2 seats, centred at (x, y), its long side facing as asked
      if(op.op==='add_dining'){
        const sets=(((window.SPACE_RULES||{}).dining||{}).sets)||[['w_dining',6],['hlf_dining_4',4],['hlf_dining_2',2]], hit=op.sku && SKUS[op.sku] ? [op.sku, +op.seats] : sets.find(([, n])=>n===+op.seats);
        if(!hit || !SKUS[hit[0]]) return { ok:false, why:'no '+op.seats+'-seater dining set in the catalogue' };
        if(!op.extra && pieces(S).some(n=>kindOf(n)==='dining_set')) return { ok:false, why:'there is a dining set already: move or remove it first' };
        addSku(hit[0], false); const g=layer.find('.sku').slice(-1)[0]; if(!g || g.getAttr('skuId')!==hit[0]) return { ok:false, why:'the set could not be placed' };
        if(op.facing && ROT[op.facing]!=null) g.rotation(ROT[op.facing]);
        toCentre(g, +op.x, +op.y);
        // room for the chairs: a table's footprint is often the table alone (the store's 6-seaters: 5.9 x 3.3 ft), so the floor
        // round it, chairs_ft on every side (a 6-seater is 2 + 2 + 1 + 1, PD 11 Dec 2026: a chair at each end too), stays inside
        // the walls and clear of other pieces; walkways may pass through it. 3 ft (about 900 mm, a chair pulled out to sit) is
        // assumed, not a rule yet
        const ring=chairRoom(g, op.chairs_ft!=null ? +op.chairs_ft : 3);
        if(ring){ g.destroy(); return { ok:false, why:ring }; }
        return keep(g, ()=>g.destroy(), `added a ${op.seats}-seater dining set (${nameOf(g).slice(0,50)}) at (${op.x}, ${op.y}), chairs all round`);
      }
      if(op.op==='fit_rug'){
        const P=pieces(S), sofa=P.filter(n=>kindOf(n)==='sofa').sort((a,b)=>box(b).width*box(b).height-box(a).width*box(a).height)[0], tbl=P.find(n=>kindOf(n)==='centre_table');
        if(!sofa || !tbl) return { ok:false, why:'a rug needs a sofa and a centre table' };
        const sb=box(sofa), tb=box(tbl), f=facingOf(sofa), horiz=f==='N'||f==='S', seats=P.filter(n=>/chair|extra_seat/.test(kindOf(n))).map(box);
        const len=(horiz ? sb.width : sb.height)+0.3/0.3048*F()*1;   // the sofa's length and 300 mm
        const s0={ S:sb.y+sb.height-1*F(), N:sb.y+1*F(), E:sb.x+sb.width-1*F(), W:sb.x+1*F() }[f], t1={ S:tb.y+tb.height+1.5*F(), N:tb.y-1.5*F(), E:tb.x+tb.width+1.5*F(), W:tb.x-1.5*F() }[f];
        const deep=Math.abs(t1-s0), mid=(s0+t1)/2, c=horiz ? sb.x+sb.width/2 : sb.y+sb.height/2;
        const old=P.filter(n=>n.getAttr('isRug')), room=roomOf(sofa)||S.lv, col=old[0] ? old[0].getAttr('rugCol') : '#b9c2cc';
        let wFt=(horiz ? len : deep)/F(), dFt=(horiz ? deep : len)/F(), cx=horiz ? c : mid, cy=horiz ? mid : c;
        // kept inside the space: each edge pulled in, 3 inches at a time, while any of it lies past a wall (11 Dec 2026: on
        // Eden Park A1 the rug ran half a foot through the east wall)
        { const inn=(x, y)=>S.parts.some(p=>x>=p.x()+3 && x<=p.x()+p.width()-3 && y>=p.y()+3 && y<=p.y()+p.height()-3), st=0.25*F();
          let x0=cx-wFt*F()/2, x1=cx+wFt*F()/2, y0=cy-dFt*F()/2, y1=cy+dFt*F()/2;
          const edgeOk=(ax, ay, bx, by)=>[0.1, 0.3, 0.5, 0.7, 0.9].every(t=>inn(ax+(bx-ax)*t, ay+(by-ay)*t));
          for(let k=0; k<40; k++){ let moved=false;
            if(!edgeOk(x0, y0, x0, y1) && x1-x0>3*F()){ x0+=st; moved=true; } if(!edgeOk(x1, y0, x1, y1) && x1-x0>3*F()){ x1-=st; moved=true; }
            if(!edgeOk(x0, y0, x1, y0) && y1-y0>3*F()){ y0+=st; moved=true; } if(!edgeOk(x0, y1, x1, y1) && y1-y0>3*F()){ y1-=st; moved=true; }
            if(!moved) break; }
          cx=(x0+x1)/2; cy=(y0+y1)/2; wFt=(x1-x0)/F(); dFt=(y1-y0)/F(); }
        const g=addRugIn(room, (cx-room.x())/room.width(), (cy-room.y())/room.height(), wFt, dFt, col);
        if(!g) return { ok:false, why:'no rug placed' };
        old.forEach(n=>n.destroy()); if(g.moveToBottom) g.moveToBottom();
        return { ok:true, did:`rug ${r1(wFt)} x ${r1(dFt)} ft under the sofa's front legs and the table`, piece:describe(g, S) }; }
      return { ok:false, why:'unknown op '+op.op };
    }catch(e){ return { ok:false, why:'error: '+String(e && e.message || e).slice(0,200) }; }
  }
  function prepare(){ const S=space(); if(!S) return false; if(window.SpaceRules && SpaceRules.plan && !window.SPACE_PLAN){ try{ window.SPACE_PLAN=SpaceRules.plan(S.lv); }catch(e){} } return !!window.SPACE_PLAN; }
  // the plan as a designer draws it: walls with their doors and windows, each piece a labelled box with an arrow on its
  // front, a foot grid (an SVG; the planner makes it a picture for Claude's review)
  const PX = 34, M = 70
  const COL = { sofa: '#6b8fbf', extra_seat: '#c0504d', chair: '#d08b4a', centre_table: '#a08060', side_table: '#a08060', tv: '#d6336c',
    tv_unit: '#8a6d3b', tv_panel: '#bfa27a', tall_storage: '#7a5c99', low_storage: '#9a7cb9', partition: '#5c8a5c', loose_storage: '#9a7cb9',
    dining_set: '#b5835a', plant: '#5aa05a', floor_lamp: '#c9b458', rug: '#cfd8e3', appliance: '#999', other: '#aaa' }
  const OPEN = { window: '#4aa3df', 'sliding window or balcony door': '#4aa3df', door: '#8b5a2b', 'sliding door': '#2f9e9e', 'open passage': '#ffffff' }
  const esc = (s) => String(s).replace(/[<&>"]/g, (c) => ({ '<': '&lt;', '&': '&amp;', '>': '&gt;', '"': '&quot;' }[c]))

  function svg(sheet, title = '') {
    const parts = sheet.space.parts, W = Math.max(...parts.map((p) => p.x + p.w)), H = Math.max(...parts.map((p) => p.y + p.h))
    const w = Math.ceil(W * PX + 2 * M + 90), h = Math.ceil(H * PX + 2 * M + 30), X = (v) => M + v * PX, Y = (v) => M + 30 + v * PX
    const out = [`<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" font-family="Helvetica, Arial" font-size="12">`, `<rect width="${w}" height="${h}" fill="#fff"/>`,
      `<text x="${M}" y="24" font-size="16" font-weight="bold">${esc(title)}</text><text x="${w - M}" y="24" text-anchor="end" font-size="14">N ↑ · grid 1 ft</text>`]
    parts.forEach((p) => out.push(`<rect x="${X(p.x)}" y="${Y(p.y)}" width="${p.w * PX}" height="${p.h * PX}" fill="#f7f3ec"/>`))
    for (let gx = 0; gx <= W; gx++) out.push(`<line x1="${X(gx)}" y1="${Y(0)}" x2="${X(gx)}" y2="${Y(H)}" stroke="#eee"/>`)
    for (let gy = 0; gy <= H; gy++) out.push(`<line x1="${X(0)}" y1="${Y(gy)}" x2="${X(W)}" y2="${Y(gy)}" stroke="#eee"/>`)
    parts.forEach((p) => out.push(`<text x="${X(p.x + p.w / 2)}" y="${Y(p.y + p.h / 2)}" text-anchor="middle" fill="#bbb" font-size="15">${esc(p.name)}</text>`))
    const pcs = sheet.pieces.slice().sort((a, b) => (a.kind === 'rug' ? -1 : 0) - (b.kind === 'rug' ? -1 : 0))
    pcs.forEach((p) => {
      const x = X(p.x - p.w / 2), y = Y(p.y - p.d / 2), c = COL[p.kind] || COL.other
      if (p.kind === 'rug') { out.push(`<rect x="${x}" y="${y}" width="${p.w * PX}" height="${p.d * PX}" fill="${c}" fill-opacity="0.5" stroke="#8899aa" stroke-dasharray="6 4"/>`); out.push(`<text x="${x + 4}" y="${y + 14}" fill="#667">${p.ref} rug</text>`); return }
      out.push(`<rect x="${x}" y="${y}" width="${p.w * PX}" height="${p.d * PX}" fill="${c}" fill-opacity="0.85" stroke="#333"/>`)
      const f = { N: [0, -1], S: [0, 1], E: [1, 0], W: [-1, 0] }[p.facing] || [0, 0], cx = X(p.x) + f[0] * p.w * PX / 2, cy = Y(p.y) + f[1] * p.d * PX / 2
      if (p.facing) { const a = 9, px = -f[1], py = f[0]; out.push(`<polygon points="${cx + f[0] * a},${cy + f[1] * a} ${cx + px * a},${cy + py * a} ${cx - px * a},${cy - py * a}" fill="#111"/>`) }
      out.push(`<text x="${X(p.x)}" y="${Y(p.y) + 4}" text-anchor="middle" font-weight="bold" fill="#111">${esc(p.ref)} ${esc(p.kind.replace('_', ' '))}</text>`)
    })
    sheet.walls.forEach((wl) => {
      const [x1, y1] = wl.from, [x2, y2] = wl.to, horiz = y1 === y2
      out.push(`<line x1="${X(x1)}" y1="${Y(y1)}" x2="${X(x2)}" y2="${Y(y2)}" stroke="#333" stroke-width="5"/>`)
      wl.openings.forEach((o) => { const a = o.at, b = o.at + o.width, c = OPEN[o.kind] || '#999'
        const [ax, ay, bx, by] = horiz ? [x1 + a, y1, x1 + b, y1] : [x1, y1 + a, x1, y1 + b]
        out.push(`<line x1="${X(ax)}" y1="${Y(ay)}" x2="${X(bx)}" y2="${Y(by)}" stroke="${c}" stroke-width="${o.kind === 'open passage' ? 7 : 6}"${o.kind === 'open passage' ? '' : ''}/>`)
        if (o.kind !== 'open passage') out.push(`<text x="${X((ax + bx) / 2) + (horiz ? 0 : 8)}" y="${Y((ay + by) / 2) + (horiz ? -6 : 4)}" font-size="10" fill="${c}" text-anchor="${horiz ? 'middle' : 'start'}">${esc(o.kind)}</text>`) })
      const mx = X((x1 + x2) / 2), my = Y((y1 + y2) / 2), off = 16, dx = { north: 0, south: 0, west: -off, east: off }[wl.side], dy = { north: -off, south: off + 8, west: 0, east: 0 }[wl.side]
      out.push(`<text x="${mx + dx}" y="${my + dy}" font-size="10" fill="#555" text-anchor="${wl.side === 'west' ? 'end' : wl.side === 'east' ? 'start' : 'middle'}">${esc(wl.id)} ${wl.length} ft</text>`)
    })
    out.push('</svg>')
    return { svg: out.join('\n'), w, h }
  }
  window.SCPlanner={ sheet, check, act, prepare, kindOf, svg };
})();
