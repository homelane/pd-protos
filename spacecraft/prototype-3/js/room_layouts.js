/* ===================== SpaceCraft Canvas: each room's layouts, and their colours =====================
   PD, 24 Oct 2026: "we should have the ability to look at different layouts for a given room and then choose one of the
   layouts over the other ... We will keep the choices per room ... in the variations that we do, let's also give some
   different colour combinations, right? Let this be seen by everybody. I mean, the designer opens it in front of the
   customer."
   A room's layouts are what the rules lay with one choice made for that room: a kitchen's walls (one wall, L, parallel,
   U, G), a bedroom's bed wall and wardrobe wall, the living space's sofa and dining arrangement. The planners read the
   choice (js/hl_reveal.js kitchen, js/editor.js planBedroom, js/space_rules.js planOpen), and a learned room never
   overrides it (js/planlib.js).
   Finding them: each choice is laid in turn, the whole design as the rules make it with the budget fit held off, and the
   room is kept. The design on the canvas then goes back as it was. Picturing and pricing them: each is put into the room
   of the design as it stands (at the room's grades, in its colours), pictured (its plan and a 3D view), priced by what
   the whole home then comes to, and taken out again. Choosing one lays it for good, in the colours picked; the choice is
   kept with the home (design.roomChoices) and every later design of the home keeps it.
   Customer-facing (the designer opens it in front of the customer): plain names, colours by their look, what the home
   comes to more or less; no codes, no material names, no white look (PD, 15 Oct 2026).
   Runs headless too: SpaceCraft v5 changes a room's layout when a visitor asks for it (pick, then a fresh design). */
(function(){
  const HEADLESS=!!window.SC_HEADLESS;
  let CH={}, held=false;                                 // the choice for each room, by its id (or '@x,y', where it is: v5's rooms)
  const cache=new Map();                                 // a room's layouts found this session, by its id
  let undoStep=null;                                     // the room as it was before the last layout chosen
  const esc=s=>String(s==null?'':s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const toast=(h,ms)=>{ if(window.SCHomes && SCHomes.toast) SCHomes.toast(h,ms); };
  const ridOf=r=>r ? (r.getAttr('rid')||null) : null;
  const idxOf=r=>'@'+Math.round(r.x()/FT*2)+','+Math.round(r.y()/FT*2);   // a room by where it is (its id changes when v5 lays the plan again)
  const kindOf=room=>{ if(!room) return null; const t=room.getAttr('rtype'); if(t==='kitchen') return 'kitchen'; if(t==='bed') return 'bed';
    return window.SCSpace && SCSpace.isLiving(room) ? 'living' : null; };
  const hostOf=room=>kindOf(room)==='living' && window.SCSpace ? SCSpace.host(room) : room;
  const partsOf=room=>kindOf(room)==='living' && window.SCSpace ? SCSpace.of(hostOf(room)) : [room];
  const FAMILY={ kitchen:'kitchen', bed:'wardrobe', living:'tv' };
  const locked=()=>!!(window.SCLock && SCLock.locked && SCLock.locked());

  /* ---------------- the choice for each room ---------------- */
  function choice(room){ if(held || !room) return null; const h=hostOf(room); return CH[ridOf(h)] || CH[idxOf(h)] || null; }
  // a bedroom keeps its plan once made (js/editor.js planBedroom): one whose choice changed plans again
  const forget=h=>{ if(h && h.getAttr('rtype')==='bed') h.setAttr('bedPlan', null); };
  function set(room, c){ const h=hostOf(room), id=ridOf(h) || idxOf(h); if(c) CH[id]=JSON.parse(JSON.stringify(c)); else delete CH[id]; forget(h); }
  function load(m){
    const next=m && typeof m==='object' ? JSON.parse(JSON.stringify(m)) : {};
    layer.find('.room').forEach(r=>{ const a=CH[ridOf(r)] || CH[idxOf(r)], b=next[ridOf(r)] || next[idxOf(r)]; if(JSON.stringify(a||null)!==JSON.stringify(b||null)) forget(r); });
    CH=next; cache.clear(); undoStep=null;
  }
  // what a home saves: the choices for its own rooms
  function dump(){ const ids=new Set(layer.find('.room').map(ridOf).filter(Boolean)), out={};
    Object.keys(CH).forEach(k=>{ if(ids.has(k) || /^@/.test(k)) out[k]=CH[k]; }); return Object.keys(out).length ? out : undefined; }

  /* ---------------- the choices a room takes ---------------- */
  const H=s=>s==='T' || s==='B', OPP={ T:'B', B:'T', L:'R', R:'L' };
  const sideLen=(room, s)=>(H(s) ? room.width() : room.height())/FT;
  const isAppl=g=>{ const d=MODULES[g.getAttr('modType')]||{}; return ['hob','sink','chimney','hlcurtain'].includes(d.d2); };
  const floorUnit=g=>{ const d=MODULES[g.getAttr('modType')]||{}; return !isAppl(g) && !(d.mountFt>0) && !d.closureOf && d.d2==='hl'; };
  // a kitchen's shape from the walls its base units stand on
  function shapeOf(walls){ const w=[...new Set(walls)];
    return w.length>=4 ? 'G' : w.length===3 ? 'U' : w.length===2 ? (OPP[w[0]]===w[1] ? 'parallel' : 'L') : w.length===1 ? 'one' : null; }
  const SHAPE_NAME={ G:'G-shaped kitchen', U:'U-shaped kitchen', L:'L-shaped kitchen', parallel:'Parallel kitchen', one:'One-wall kitchen' };
  const laidWalls=K=>[...new Set(layer.find('.modular').filter(g=>roomOf(g)===K && floorUnit(g) && !/tall/i.test(((MODULES[g.getAttr('modType')]||{}).hl||{}).group||'')).map(modSide))];
  function kitchenChoices(K){
    const av=(K.getAttr('kitchenWalls')||[]).slice(); if(!av.length) return [];
    const subsets=[]; for(let m=1;m<(1<<av.length);m++) subsets.push(av.filter((s,i)=>m&(1<<i)));
    const run=ws=>ws.reduce((t,s)=>t+sideLen(K, s), 0), seen=new Set(), out=[];
    const add=(ws, tall)=>{ const k=ws.slice().sort().join(''); if(seen.has(k+(tall||''))) return; seen.add(k+(tall||'')); out.push(Object.assign({ walls:k, shape:shapeOf(ws) }, tall ? { tall } : {})); };
    // the tall pieces together is the rule; the same walls with the fridge kept apart from the tall units is always the
    // second choice (PD, 11 Dec 2026: "there should always be a second option to keep them separate"; js/hl_reveal.js)
    const now=laidWalls(K), cur=choice(K), curTall=cur && cur.tall==='apart' ? 'apart' : null;
    if(now.length){ add(now, curTall); add(now, curTall ? null : 'apart'); }
    // each shape once or twice, the longest runs first: L, U, parallel, one wall, G
    ['L','U','parallel','one','G'].forEach(sh=>subsets.filter(ws=>shapeOf(ws)===sh).sort((a,b)=>run(b)-run(a)).slice(0, sh==='L' ? 2 : 1).forEach(ws=>add(ws)));
    return out.slice(0, 6);
  }
  function bedChoices(room){
    const opts=window.bedroomOptions ? bedroomOptions(room) : [], now=window.planBedroom ? planBedroom(room) : null, out=[], seen=new Set();
    const add=o=>{ const k=o.side+'|'+(o.wardrobeSide||''); if(seen.has(k)) return; seen.add(k); out.push({ bed:o.side, ward:o.wardrobeSide||null }); };
    if(now) add({ side:now.bedSide, wardrobeSide:now.wardrobeSide });
    // each bed wall once first, then the other wardrobe walls
    const byBed=new Set(out.map(o=>o.bed)); opts.forEach(o=>{ if(!byBed.has(o.side)){ byBed.add(o.side); add(o); } }); opts.forEach(add);
    return out.slice(0, 4);
  }
  // a room's choices, each with what the planner needs; the living space's come from laying it (SpaceRules.alts)
  function choices(room){ const k=kindOf(room), h=hostOf(room);
    return k==='kitchen' ? kitchenChoices(h) : k==='bed' ? bedChoices(h) : k==='living' ? ((window.SpaceRules && SpaceRules.alts) ? SpaceRules.alts() : []).map(a=>({ sig:a.sig, name:a.name })) : []; }

  /* ---------------- names a customer reads ---------------- */
  function bedName(room, c){
    const os=room.openings||[], has=(s, t)=>os.some(o=>o.getAttr('side')===s && o.getAttr('openType')===t && !(t==='door' && o.getAttr('slide')));
    const doorWall=['T','B','L','R'].find(s=>has(s, 'door')), b=c.bed;
    const bed = has(b, 'window') ? 'Bed under the window' : doorWall && OPP[doorWall]===b ? 'Bed facing the door' : doorWall===b ? 'Bed on the door wall'
      : sideLen(room, b)>=Math.max(sideLen(room, 'T'), sideLen(room, 'L'))-0.5 ? 'Bed on the long wall' : 'Bed on the short wall';
    const P=window.planBedroom ? planBedroom(room) : {};
    const ward = (P && P.hasDress) ? 'wardrobes in the dress' : !c.ward ? 'no wardrobe' : c.ward===OPP[b] ? 'wardrobe facing the bed'
      : has(c.ward, 'door') ? 'wardrobe on the door wall' : has(c.ward, 'window') ? 'wardrobe on the window wall' : 'wardrobe beside the bed';
    return `${bed}, ${ward}`;
  }
  // a layout's name, from its own units: the walls a kitchen's cabinets stand on, a bed's head and its wardrobe's wall
  const SIDE_OF={ 0:'T', 180:'B', 270:'L', 90:'R' }, sideOfRot=r=>SIDE_OF[((Math.round(r||0)%360)+360)%360];
  const BED_SIDE={ 0:'T', 180:'B', 270:'L', 90:'R' };          // js/editor.js BED_ROT, the other way round
  function nameOf(room, c, rec){ const k=kindOf(room), h=hostOf(room), U=(rec && rec.units)||[], role=u=>(((MODULES[u.t]||{}).hl)||{}).role||'', grp=u=>(((MODULES[u.t]||{}).hl)||{}).group||'';
    if(k==='kitchen'){ const base=U.filter(u=>{ const d=MODULES[u.t]||{}; return d.d2==='hl' && !(d.mountFt>0) && !d.closureOf && !/tall/i.test(grp(u)); });
      const sh=shapeOf(base.map(u=>sideOfRot(u.rot))) || (c && c.shape), talls=U.filter(u=>/tall/i.test(grp(u))), tall=talls.length;
      // the fridge beside a tall unit on the same wall (their sides within 150 mm), or not
      const fr=((rec && rec.pieces)||[]).find(p=>p.fridgeBay), S=fr && typeof SKUS!=='undefined' && SKUS[fr.id];
      const by=fr && S && talls.some(u=>{ const hz=sideOfRot(u.rot)==='T' || sideOfRot(u.rot)==='B';     // (both centred; along the tall unit's wall)
        const along=Math.abs(hz ? u.x-fr.x : u.y-fr.y), across=Math.abs(hz ? u.y-fr.y : u.x-fr.x); return across<1.5 && along <= (u.wft||1)/2 + (S.w||2)/2 + 0.5; });
      return (SHAPE_NAME[sh] || 'Kitchen')+(!tall ? '' : !fr ? ', with a tall unit' : by ? ', the fridge beside the tall units' : ', the fridge apart from the tall units'); }
    if(k==='bed'){ const bed=((rec && rec.pieces)||[]).find(p=>window.isBedSku && isBedSku(p.id)), w=U.find(u=>/^wardrobe/.test(role(u)) && !/(Loft|Filler)$/.test(role(u)));
      const cc=bed ? { bed:BED_SIDE[((Math.round(bed.rot||0)%360)+360)%360], ward:w ? sideOfRot(w.rot) : null } : c;
      return cc && cc.bed ? bedName(h, cc) : 'As it is now'; }
    return (c && c.name) || 'Another arrangement'; }

  /* ---------------- a room's units, as records, and back ---------------- */
  const F=px=>+(px/FT).toFixed(3);
  const recM=g=>({ t:g.getAttr('modType'), x:F(g.x()), y:F(g.y()), rot:g.rotation()||0, wft:g.getAttr('wft'), dft:g.getAttr('dft'), hft:g.getAttr('hft'), finish:g.getAttr('finish'),
    grade:g.getAttr('grade'), brands:g.getAttr('brands')||{}, made:g.getAttr('made')||null, mount:g.getAttr('mountFt')!=null ? g.getAttr('mountFt') : undefined, internals:g.getAttr('internals')||null, price:g.getAttr('price') });
  const recS=n=>({ id:n.getAttr('skuId'), x:F(n.x()), y:F(n.y()), rot:n.rotation()||0, mount:n.getAttr('mountFt')||0, prop:!!n.getAttr('prop'), accepted:!!n.getAttr('accepted'), fridgeBay:!!n.getAttr('fridgeBay') });
  const recR=g=>({ x:F(g.x()), y:F(g.y()), rot:g.rotation()||0, wft:g.getAttr('wft'), dft:g.getAttr('dft'), col:g.getAttr('rugCol') });
  const inParts=(parts, x, y)=>parts.find(r=>x>=r.x() && x<=r.x()+r.width() && y>=r.y() && y<=r.y()+r.height());
  function take(parts){
    const mine=n=>parts.includes(roomOf(n));
    return { units:layer.find('.modular').filter(mine).map(recM), pieces:layer.find('.sku').filter(mine).map(recS),
      rugs:layer.find('.rug').filter(g=>inParts(parts, g.x(), g.y())).map(recR), accents:parts.map(r=>r.getAttr('accent')||null), accents2:parts.map(r=>r.getAttr('accent2')||null) };
  }
  function clearParts(parts){ const mine=n=>parts.includes(roomOf(n));
    layer.find('.modular').filter(mine).forEach(g=>g.destroy()); layer.find('.sku').filter(mine).forEach(n=>n.destroy());
    layer.find('.rug').filter(g=>inParts(parts, g.x(), g.y())).forEach(g=>g.destroy()); }
  // a room's records laid on the canvas (as js/homes.js rebuildDesign lays a saved home's), at the grade given, if any
  function put(parts, rec, grade){
    (rec.units||[]).forEach(m=>{ if(!MODULES[m.t]) return; addModule(m.t); const g=layer.find('.modular').slice(-1)[0];
      g.setAttrs({ wft:m.wft, dft:m.dft, hft:m.hft, finish:m.finish, grade:(grade && !['hob','sink','chimney','hlcurtain'].includes((MODULES[m.t]||{}).d2)) ? grade : m.grade,
        brands:m.brands||{}, made:m.made||null, mountFt:m.mount!=null ? m.mount : undefined, internals:m.internals||null });
      g.offsetX(m.wft*FT/2); g.offsetY(m.dft*FT/2); g.position({ x:m.x*FT, y:m.y*FT }); g.rotation(m.rot||0);
      if(window.HL_SETTLE) HL_SETTLE(g); redrawModule(g); repriceModule(g); });
    (rec.pieces||[]).forEach(s=>{ if(!SKUS[s.id]) return; addSku(s.id, s.accepted); const n=layer.find('.sku').slice(-1)[0];
      n.position({ x:s.x*FT, y:s.y*FT }); n.rotation(s.rot||0); n.setAttrs({ mountFt:s.mount||n.getAttr('mountFt')||0, prop:s.prop, fridgeBay:s.fridgeBay }); });
    (rec.rugs||[]).forEach(u=>{ const x=u.x*FT, y=u.y*FT, r=inParts(parts, x, y); if(r) addRugIn(r, (x-r.x())/r.width(), (y-r.y())/r.height(), u.wft, u.dft, u.col, u.rot); });
    (rec.accents||[]).forEach((a, i)=>{ if(parts[i]) parts[i].setAttr('accent', a); }); (rec.accents2||[]).forEach((a, i)=>{ if(parts[i]) parts[i].setAttr('accent2', a); });
    if(window.HL_LEVEL_ALL) HL_LEVEL_ALL();
    layer.find('.rug').forEach(g=>g.moveToBottom()); layer.find('.room').forEach(r=>r.moveToBottom());
    if(typeof restackFloor==='function') restackFloor();
  }
  // the grade most of a room's own units are at now (the budget fit may have stepped them), for a layout put into it
  function gradeOf(parts){ const n={}; layer.find('.modular').filter(g=>parts.includes(roomOf(g)) && floorUnit(g)).forEach(g=>{ const k=g.getAttr('grade'); n[k]=(n[k]||0)+1; });
    return Object.keys(n).sort((a,b)=>n[b]-n[a])[0] || null; }
  // the look a room is in now: the style most of its units carry (ks:<style>:<place>)
  function styleOf(parts){ const n={}; layer.find('.modular').filter(g=>parts.includes(roomOf(g))).forEach(g=>{ const m=String(g.getAttr('finish')||'').match(/^ks:([^:]+):/); if(m) n[m[1]]=(n[m[1]]||0)+1; });
    return Object.keys(n).sort((a,b)=>n[b]-n[a])[0] || null; }
  const sigOf=rec=>(rec.units||[]).map(u=>[u.t, Math.round(u.x*2), Math.round(u.y*2), Math.round(u.rot||0)].join(',')).concat((rec.pieces||[]).filter(p=>!p.prop).map(p=>[p.id, Math.round(p.x*2), Math.round(p.y*2)].join(','))).sort().join('|');

  /* ---------------- which layout is best, and why (PD, 13 Dec 2026) ---------------- */
  // "The recommendation should be that this is most ideal according to the system, and here are the lesser ideal
  // options": each layout is judged as it is laid (js/space_rules.js judgeSpace: the living space; kitchens and bedrooms
  // not judged yet), the best marked recommended, the rest ranked under it, each with its reasons
  const judge=room=>kindOf(room)==='living' && window.SpaceRules && SpaceRules.judge ? SpaceRules.judge(room) : null;
  function rank(list){
    const scored=list.filter(v=>v.judge); if(scored.length<2) return list;
    const order=scored.slice().sort((a,b)=>b.judge.score-a.judge.score);
    order.forEach((v,i)=>{ v.rank=i+1; v.best=i===0; });
    return list;
  }

  /* ---------------- finding a room's layouts ---------------- */
  // the design on the canvas, to put back as it was (as an option is laid: js/options.js apply)
  function hold_(){ const r=SCHomes.snapshot();
    return { design:JSON.parse(JSON.stringify(r.design||{})), decor:(r.plan.rooms||[]).map(x=>({ label:x.label, services:x.services||null, paint:x.paint||null, hlPaint:x.hlPaint||null, accent:x.accent||null, accent2:x.accent2||null })),
      params:r.params ? Object.assign({}, r.params) : null, notes:(r.notes||[]).slice(), quote:Object.assign({}, r.quote||{}) }; }
  function lay(){ clearDesign(); buildDesign(); }
  const pause=()=>HEADLESS ? Promise.resolve() : new Promise(r=>setTimeout(r, 30));
  /** A room's layouts: [{ choice, name, rec, sig, now, plan, view }], the room as it is first.
      opt.step(i, n) as each is laid; opt.found(v) as each is found (pictured as it is laid, in the browser). */
  async function find(room, opt){
    opt=opt||{}; const k=kindOf(room); if(!k || !layer.find('.modular').length) return [];
    const h=hostOf(room), id=ridOf(h) || idxOf(h); if(!opt.fresh && cache.has(id)) return cache.get(id);
    const parts=partsOf(h), base=hold_(), was=JSON.parse(JSON.stringify(CH)), nowRec=take(parts), nowSig=sigOf(nowRec), out=[];
    // the room as it is: its own choice, named from the canvas now, pictured as it stands
    let list=choices(h);
    const first={ choice:list[0] || choice(h) || null, name:k==='living' ? null : nameOf(h, list[0], nowRec), rec:nowRec, sig:nowSig, now:true };
    if(!HEADLESS && opt.pictures!==false){ first.plan=planPic(parts); first.view=viewPic(h); }
    first.judge=judge(h);
    window.SC_COMPARING=true;                            // each laid as a first design is, the budget fit too: the layout as it would be chosen
    try{
      // the living space's arrangements: laid once with the scan on, as the rules lay it without a choice
      if(k==='living' || !list.length){ delete CH[id]; forget(h); window.SC_LAYOUT_SCAN=true; try{ lay(); } finally { window.SC_LAYOUT_SCAN=false; } list=choices(h);
        if(k==='living'){ first.choice=choice(h) || null; first.name=(list[0]||{}).name || 'As it is now'; } }
      out.push(first); if(opt.found) opt.found(first);
      const key=c=>JSON.stringify(c||{}), mine=key(first.choice);
      const rest=list.filter((c,i)=>(k==='living' || i>0) && key(c)!==mine);
      for(let i=0;i<rest.length;i++){
        if(opt.step) opt.step(i, rest.length); await pause();
        CH=Object.assign({}, was, { [id]:rest[i] }); forget(h); lay();
        const rec=take(parts);
        if(k==='kitchen' && !rec.units.some(u=>['hob','sink'].includes((MODULES[u.t]||{}).d2) || /hob|sink/i.test(((MODULES[u.t]||{}).hl||{}).role||''))) continue;   // no place for the hob and sink
        if(k==='bed' && !rec.pieces.some(p=>window.isBedSku && isBedSku(p.id))) continue;
        const sig=sigOf(rec); if(out.some(v=>v.sig===sig)) continue;
        const v={ choice:rest[i], name:nameOf(h, rest[i], rec), rec, sig, judge:judge(h) };
        if(!HEADLESS && opt.pictures!==false){ v.plan=planPic(parts); v.view=viewPic(h); }
        out.push(v); if(opt.found) opt.found(v);
      }
    } finally {
      CH=was; forget(h);
      if(window.SCOptions && SCOptions.apply) SCOptions.apply(base); else { clearDesign(); SCHomes.rebuildDesign(base); }
      window.SC_COMPARING=false;
    }
    rank(out);
    const names=new Map(); out.forEach(v=>{ const n=names.get(v.name)||0; names.set(v.name, n+1); if(n) v.name+=n===1 ? ', another way' : `, way ${n+1}`; });
    cache.set(id, out); return out;
  }

  /* ---------------- trying one, and choosing it ---------------- */
  // a layout put into the room of the design as it stands, at its grade and in its colours (or the colours given)
  function place(room, v, style){
    const h=hostOf(room), parts=partsOf(h), grade=gradeOf(parts), look=style || styleOf(parts);
    clearParts(parts); put(parts, v.rec, grade);
    paintIn(parts, look, true);
    updateSummary(); layer.batchDraw();
  }
  // a look on a room's units (each part of an open space that has them); keep: a preview, not remembered as the room's
  function paintIn(parts, look, keep){
    if(!look || !window.SCStyles || !SCStyles.get(look)) return;
    if(SCStyles.roomOf(SCStyles.get(look))==='kitchen') return SCStyles.apply(look, { quiet:true, keep });
    parts.forEach(r=>SCStyles.apply(look, { room:r, strict:true, quiet:true, keep }));
  }
  // what a room comes to at the discounts every customer gets, with its part of the design fee (js/budget_fit.js): the home's
  // own total is steered to its budget, so a layout's price is the room's
  const roomPrice=parts=>window.SCBudgetFit && SCBudgetFit.roomsPay ? SCBudgetFit.roomsPay(parts) : quoteTotals().payable;
  /** What the room comes to with each layout (v.pays, v.delta against the room as it is); opt.style: in those colours, pictured again (v.plan, v.view). */
  async function picture(room, list, opt){
    opt=opt||{}; const h=hostOf(room), parts=partsOf(h), now=take(parts), pays0=roomPrice(parts);
    window.SC_COMPARING=true;
    try{
      for(let i=0;i<list.length;i++){ const v=list[i]; if(opt.step) opt.step(i, list.length); await pause();
        // the room as it stands is pictured as it is; another layout is put into it, and taken out again
        const asIs=v.now && !opt.style; if(!asIs) place(h, v, opt.style);
        v.pays=asIs ? pays0 : roomPrice(parts); v.delta=v.pays-pays0;
        if(!HEADLESS && (opt.style || !v.plan)){ v.plan=planPic(parts); v.view=viewPic(h); }
        if(!asIs){ clearParts(parts); put(parts, now); } }
    } finally { updateSummary(); layer.batchDraw(); window.SC_COMPARING=false; }
    return list;
  }
  /** Chooses a layout for a room: laid as it was, in the colours picked; kept with the home. */
  function use(room, v, style){
    if(locked()){ toast('This quotation is locked: unlock it to change a room\'s layout.', 5000); return null; }
    const h=hostOf(room), parts=partsOf(h);
    undoStep={ id:ridOf(h) || idxOf(h), rec:take(parts), choice:choice(h) };
    place(h, v, style); set(h, v.choice);
    if(style) paintIn(parts, style, false);                                                   // the colours picked are the room's from now on
    selectNode(null); updateSummary(); layer.batchDraw();
    if(window.SCHomes && SCHomes.changed) SCHomes.changed();
    return { name:v.name, pays:quoteTotals().payable };
  }
  /** Puts back the room as it was before the last layout chosen. */
  function undo(){
    if(!undoStep) return null; const h=layer.find('.room').find(r=>(ridOf(r) || idxOf(r))===undoStep.id); if(!h) return null;
    const parts=partsOf(h); clearParts(parts); put(parts, undoStep.rec); set(h, undoStep.choice); undoStep=null;
    selectNode(null); updateSummary(); layer.batchDraw(); if(window.SCHomes && SCHomes.changed) SCHomes.changed(); return true;
  }
  /** v5: the choice for a room that answers a word (a kitchen's shape: 'L', 'U', 'parallel', 'one', 'G'; or 'next'). The
      caller lays the design again. Returns { name }, { already } when the kitchen is that shape now, or null when the room
      takes no such layout. */
  function pick(room, want){
    const k=kindOf(room); if(!k) return null; const h=hostOf(room);
    if(k==='living' && (!window.SpaceRules || SpaceRules.alts().length<2)){ window.SC_LAYOUT_SCAN=true; try{ lay(); } finally { window.SC_LAYOUT_SCAN=false; } }
    const list=choices(h); if(!list.length) return null;
    let c=null;
    if(k==='kitchen' && want && want!=='next'){ if(shapeOf(laidWalls(h))===want) return { already:true };
      c=list.find(x=>x.shape===want && x.walls!==laidWalls(h).sort().join('')); }
    else { const cur=k==='kitchen' ? laidWalls(h).sort().join('') : k==='bed' ? (p=>p ? p.bedSide+'|'+(p.wardrobeSide||'') : '')(window.planBedroom && planBedroom(h)) : ((window.SpaceRules && SpaceRules.alts()[0])||{}).sig;
      const keyOf=x=>k==='kitchen' ? x.walls : k==='bed' ? x.bed+'|'+(x.ward||'') : x.sig, at=list.findIndex(x=>keyOf(x)===cur);
      c=list[(at+1)%list.length]; if(c && keyOf(c)===cur) c=null; }
    if(!c) return null;
    set(h, c); return { name:k==='living' ? c.name : k==='kitchen' ? SHAPE_NAME[c.shape] : null };
  }

  /* ---------------- pictures (the browser only) ---------------- */
  function planPic(parts){
    try{ const bb=parts.map(r=>r.getClientRect()).reduce((a,b)=>({ x:Math.min(a.x,b.x), y:Math.min(a.y,b.y), x2:Math.max(a.x2,b.x+b.width), y2:Math.max(a.y2,b.y+b.height) }), { x:1e9, y:1e9, x2:-1e9, y2:-1e9 });
      const w=bb.x2-bb.x, h=bb.y2-bb.y, pr=Math.min(3, 560/Math.max(w,h,1));
      return layer.toDataURL({ x:bb.x-8, y:bb.y-8, width:w+16, height:h+16, pixelRatio:pr }); }catch(e){ return null; }
  }
  function viewPic(room){
    try{ if(!window.SCPhotoreal || !SCPhotoreal.roomViews) return null; const v=SCPhotoreal.roomViews(room, 'layout', room.getAttr('roomLabel')||'Room')[0]; if(!v) return null;
      if(typeof disposeScene==='function') disposeScene();
      return (SCPhotoreal.captureViews([v])||{})[v.id] || null; }catch(e){ return null; }
  }

  /* ---------------- colour combinations a room is offered: its own, then the brief's best, never white ---------------- */
  function looks(room, n){
    const h=hostOf(room), fam=FAMILY[kindOf(h)]; if(!fam || !window.SCStyles) return [];
    const cur=styleOf(partsOf(h)), ranked=(SCStyles.rank(fam)||[]).map(x=>x.s).filter(s=>!SCStyles.isWhite(s));
    const list=[SCStyles.get(cur)].concat(ranked).filter((s,i,l)=>s && !SCStyles.isWhite(s) && l.findIndex(x=>x && x.id===s.id)===i).slice(0, n||3);
    return list.map(s=>({ id:s.id, name:s.name, hex:(SCStyles.places(s)||[]).map(p=>p.shade && p.shade.hex).filter(Boolean).filter((x,i,l)=>l.indexOf(x)===i).slice(0, 4), now:s.id===cur }));
  }

  /* ---------------- the panel: a room's layouts, over the page ---------------- */
  const inr=n=>'₹'+Math.round(n).toLocaleString('en-IN');
  const diff=d=>Math.abs(d)<1000 ? 'Same price' : `${inr(Math.round(Math.abs(d)/1000)*1000)} ${d>0 ? 'more' : 'less'}`;
  const CSS=`
  #rlModal{ position:fixed; inset:0; z-index:99998; background:rgba(20,22,26,.6); overflow:auto; }
  #rlModal .rl{ font-family:'Lato','Inter',Arial,sans-serif; background:#fff; max-width:1320px; margin:0 auto; min-height:100%; box-shadow:0 12px 44px rgba(0,0,0,.35); color:#1c1e24; }
  #rlModal .rl-bar{ position:sticky; top:0; z-index:3; background:#fff; border-bottom:1px solid #eceef1; padding:12px 22px; display:flex; gap:10px; align-items:center; }
  #rlModal .rl-t{ flex:1; } #rlModal .rl-t b{ display:block; font-size:16px; color:#284180; } #rlModal .rl-t span{ font-size:12px; color:#646363; }
  #rlModal .rl-b{ border:none; border-radius:8px; padding:8px 12px; font:800 12px Lato,Arial; cursor:pointer; background:#f0f0f0; color:#33363d; }
  #rlModal .rl-b.go{ background:#E71C24; color:#fff; } #rlModal .rl-b:disabled{ opacity:.5; cursor:default; }
  #rlModal .rl-grid{ display:grid; grid-template-columns:repeat(auto-fill, minmax(290px, 1fr)); gap:16px; padding:16px 22px 30px; }
  #rlModal .rl-card{ border:1px solid #e3e6ec; border-radius:12px; overflow:hidden; display:flex; flex-direction:column; }
  #rlModal .rl-card.now{ border-color:#284180; box-shadow:0 0 0 1px #284180 inset; }
  #rlModal .rl-img{ position:relative; background:#eef1f5; aspect-ratio:3/2; display:flex; align-items:center; justify-content:center; color:#646363; font-size:12px; }
  #rlModal .rl-img img.v{ width:100%; height:100%; object-fit:cover; display:block; }
  #rlModal .rl-img img.p{ position:absolute; right:8px; bottom:8px; width:34%; max-height:52%; object-fit:contain; background:#fff; border-radius:6px; box-shadow:0 2px 8px rgba(0,0,0,.25); }
  #rlModal .rl-img.plan-only img.p{ position:static; width:100%; height:100%; max-height:none; box-shadow:none; border-radius:0; }
  #rlModal .rl-c{ padding:10px 12px; display:flex; flex-direction:column; gap:8px; flex:1; }
  #rlModal .rl-n{ font-weight:800; font-size:13.5px; } #rlModal .rl-tag{ font-size:10.5px; font-weight:800; border-radius:6px; padding:2px 6px; background:#EAF4FB; color:#284180; margin-left:6px; }
  #rlModal .rl-p{ font-size:18px; font-weight:900; color:#284180; } #rlModal .rl-p span{ font-size:11.5px; font-weight:700; color:#646363; margin-left:6px; }
  #rlModal .rl-tag.rec{ background:#E71C24; color:#fff; margin-left:0; } #rlModal .rl-tag.alt{ background:#f0f0f0; color:#646363; margin-left:0; }
  #rlModal .rl-card.best{ border-color:#E71C24; box-shadow:0 0 0 1px #E71C24 inset; }
  #rlModal .rl-why{ font-size:12px; line-height:1.4; display:flex; flex-direction:column; gap:3px; } #rlModal .rl-why b{ font-size:11px; color:#284180; }
  #rlModal .rl-why div{ padding-left:14px; position:relative; color:#33363d; } #rlModal .rl-why div:before{ position:absolute; left:0; font-weight:900; }
  #rlModal .rl-why .g:before{ content:'+'; color:#284180; } #rlModal .rl-why .b:before{ content:'-'; color:#E71C24; }
  #rlModal .rl-looks{ display:flex; gap:6px; flex-wrap:wrap; }
  #rlModal .rl-look{ display:flex; align-items:center; gap:6px; border:1px solid #d8dade; border-radius:999px; padding:3px 9px 3px 4px; cursor:pointer; font:700 11px Lato,Arial; color:#33363d; background:#fff; }
  #rlModal .rl-look.on{ border-color:#284180; color:#284180; box-shadow:0 0 0 1px #284180 inset; }
  #rlModal .rl-sw{ display:flex; } #rlModal .rl-sw i{ width:14px; height:14px; border-radius:50%; border:1px solid rgba(0,0,0,.15); margin-left:-4px; } #rlModal .rl-sw i:first-child{ margin-left:0; }
  #rlModal .rl-act{ margin-top:auto; display:flex; gap:8px; }
  #rlModal .rl-wait{ padding:40px 22px; text-align:center; color:#646363; font-size:13px; }`;
  function ensureCss(){ if(document.getElementById('rlCss')) return; const st=document.createElement('style'); st.id='rlCss'; st.textContent=CSS; document.head.appendChild(st); }
  async function open(room){
    if(HEADLESS) return; room=room || (typeof selected!=='undefined' && selected && selected.hasName && selected.hasName('room') ? selected : null);
    if(!room || !kindOf(room)) return toast('Select a kitchen, a bedroom or the living space to see its layouts.');
    if(!layer.find('.modular').length) return toast('Design this home first: the layouts are of a designed room.');
    if(locked()) return toast('This quotation is locked: unlock it to change a room\'s layout.', 5000);
    ensureCss(); const h=hostOf(room), name=h.getAttr('roomLabel')||'This room', kind=kindOf(h);
    const old=document.getElementById('rlModal'); if(old) old.remove();
    const m=document.createElement('div'); m.id='rlModal'; document.body.appendChild(m);
    const title=kind==='living' ? `${esc(name)} and its open space: layouts` : `${esc(name)}: layouts`;
    let ranked=0;
    const frame=body=>{ m.innerHTML=`<div class="rl"><div class="rl-bar"><div class="rl-t"><b>${title}</b><span>${ranked ? `SpaceCraft laid ${ranked} layouts of this space and judged each: the sofa's view of the TV, the floor between them, the dining's own place, the walkways and the floor left unused. The first is its recommendation; the rest follow, best first, each with why it ranks lower.` : "Each layout as it would be built, in this home's colours. Pick a layout and its colours; each price is the room's."}</span></div>${undoStep ? '<button class="rl-b" data-a="undo">Put back the last layout</button>' : ''}<button class="rl-b" data-a="close">Close</button></div>${body}</div>`;
      m.querySelector('[data-a="close"]').onclick=()=>m.remove();
      const u=m.querySelector('[data-a="undo"]'); if(u) u.onclick=()=>{ if(undo()){ toast('The room is back as it was.'); m.remove(); } }; };
    frame(`<div class="rl-wait">Laying out the room's layouts…</div>`);
    const say=t=>{ const w=m.querySelector('.rl-wait'); if(w) w.textContent=t; };
    let list;
    try{ list=await find(h, { step:(i,n)=>say(`Laying layout ${i+1} of ${n}…`) }); }catch(e){ console.warn('[layouts]', e); return frame(`<div class="rl-wait">The layouts could not be laid: ${esc(e.message||e)}</div>`); }
    if(list.length<2){ return frame(`<div class="rl-wait">This room takes only the layout it has: its walls, doors and windows leave no other way that keeps the walking room.</div>`); }
    try{ await picture(h, list, { step:(i,n)=>say(`Picturing layout ${i+1} of ${n}…`) }); }catch(e){ console.warn('[layouts] pictures', e); }
    // best first, as judged (the room as it is keeps its Now tag wherever it ranks)
    if(list.some(v=>v.rank)){ list.sort((a,b)=>(a.rank||99)-(b.rank||99)); ranked=list.filter(v=>v.rank).length; }
    const why=v=>{ const J=v.judge; if(!J) return '';
      const items=v.best ? J.good.slice(0, 3).map(t=>['+', t]).concat(J.bad.slice(0, 1).map(t=>['-', t])) : J.bad.slice(0, 2).map(t=>['-', t]).concat(J.good.slice(0, 1).map(t=>['+', t]));
      return `<div class="rl-why"><b>${v.best ? 'Why SpaceCraft recommends it' : 'Why it ranks lower'}</b>${items.map(([k,t])=>`<div class="${k==='+' ? 'g' : 'b'}">${esc(t)}</div>`).join('')}</div>`; };
    const L=looks(h, 3), pick={};                       // the colours picked on each card
    const card=(v, i)=>{ const lk=pick[i] || (L.find(x=>x.now)||L[0]||{}).id;
      const img=v.view ? `<img class="v" src="${v.view}" alt="">${v.plan ? `<img class="p" src="${v.plan}" alt="">` : ''}` : v.plan ? `<img class="p" src="${v.plan}" alt="">` : 'No picture';
      return `<div class="rl-card${v.best ? ' best' : v.now ? ' now' : ''}" data-i="${i}">
        <div class="rl-img${v.view ? '' : ' plan-only'}">${img}</div>
        <div class="rl-c"><div class="rl-n">${v.best ? '<span class="rl-tag rec">Recommended</span> ' : v.rank ? `<span class="rl-tag alt">Option ${v.rank}</span> ` : ''}${esc(v.name)}${v.now ? '<span class="rl-tag">Laid now</span>' : ''}</div>
        ${why(v)}
        <div class="rl-p">${v.now ? esc(inr(Math.round((v.pays||0)/1000)*1000)) : esc(diff(v.delta||0))}<span>${v.now ? (kind==='living' ? 'the space now' : 'the room now') : 'than now'}</span></div>
        <div class="rl-looks">${L.map(x=>`<button class="rl-look${x.id===lk ? ' on' : ''}" data-look="${esc(x.id)}" title="${esc(x.name)}"><span class="rl-sw">${x.hex.map(c=>`<i style="background:${esc(c)}"></i>`).join('')}</span>${esc(x.name)}</button>`).join('')}</div>
        <div class="rl-act"><button class="rl-b go" data-use="${i}">${v.now ? 'Keep this, in these colours' : 'Use this layout'}</button></div></div></div>`; };
    const paint=()=>{ frame(`<div class="rl-grid">${list.map(card).join('')}</div>`);
      m.querySelectorAll('[data-look]').forEach(b=>b.onclick=async()=>{ const i=+b.closest('[data-i]').dataset.i; pick[i]=b.dataset.look; const v=list[i];
        b.closest('.rl-card').querySelector('.rl-img').innerHTML='<span>Painting…</span>'; await pause();
        const one=[v]; try{ await picture(h, one, { style:pick[i] }); }catch(e){} paint(); });
      m.querySelectorAll('[data-use]').forEach(b=>b.onclick=()=>{ const i=+b.dataset.use, v=list[i], lk=pick[i] || null;
        if(v.now && !lk){ m.remove(); return; }
        const r=use(h, v, lk); if(r){ cache.delete(ridOf(h) || idxOf(h)); m.remove(); toast(`${esc(name)}: ${esc(v.name)}${lk ? ' in '+esc((L.find(x=>x.id===lk)||{}).name||'') : ''}. The home comes to ${esc(inr(r.pays))}.`, 6000); } }); };
    paint();
  }
  // a Layouts button in the room panel of a kitchen, a bedroom or the living space (js/editor.js roomProps)
  if(!HEADLESS && typeof window.roomProps==='function'){
    const _rp=window.roomProps;
    window.roomProps=function(room){ const html=_rp.apply(this, arguments);
      if(!room || !kindOf(room) || !layer.find('.modular').length) return html;
      const btn=`<button class="btn" style="width:100%;margin:8px 0 4px;background:#284180;color:#fff;border-color:#284180" onclick="SCLayouts.open(selected)">Layouts and colours</button>`;
      if(typeof html!=='string') return html;
      const m=html.match(/<div class="pn">[\s\S]*?<\/div>/); return m ? html.replace(m[0], m[0]+btn) : btn+html; };
  }
  document.addEventListener('sc:home', ()=>{ cache.clear(); undoStep=null; });

  window.SCLayouts={ choice, set, load, dump, hold:v=>{ held=!!v; }, kind:kindOf, choices, find, picture, use, undo, pick, looks, open, shape:shapeOf };
})();
