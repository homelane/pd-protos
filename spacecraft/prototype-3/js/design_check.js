/* ===================== SpaceCraft — the design check =====================
   PD, 21 Oct 2026: the bugs in his test home (a sofa missing in 3D, a TV panel on another wall, wardrobes without lofts)
   were found only by clicking through it. The check measures the design against the rules (js/rules.js SCRules.review:
   each must-have and good-to-have rule, on the design as it stands) after the first design and after every change,
   says in the top bar how many need fixing, and lists each with where it is, what is wrong, Show (selects it on the
   plan) and a one-click fix where the rules have one.
     SCCheck.run()       the review, measured now
     SCCheck.failing()   { room label: [rule titles] }: the layout must-haves each room fails; js/planlib.js learns a
                         room, and lays a learned room again, only when it passes them
     SCCheck.fix(issue), SCCheck.fixAll(), SCCheck.open()
   It fixes what it can on its own (PD, 21 Oct 2026): a fresh design is fixed once it is laid (firstFix, said in the Space
   plan notes), and Fix all does every fix in one go. A piece in the way is moved a little, else taken out when the home
   does without it, else the designer is told what to do, with a Delete button. The designer's own changes are fixed
   only when they ask. Loaded after js/rules.js. Headless (engine/canvas.cjs) nothing here paints; a first design fixes
   itself there too, so the engine, v5 and the release gate design as the canvas does. */
(function(){
  if(typeof window==='undefined') return;
  const headless=()=>!!window.SC_HEADLESS;
  const esc=s=>String(s==null?'':s).replace(/[&<>"]/g, c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
  const busy=()=>(typeof _rvBusy!=='undefined' && _rvBusy) || !!window.SC_COMPARING;
  const locked=()=>!!(window.SCLock && SCLock.locked && SCLock.locked());
  const roomBy=label=>label ? layer.find('.room').find(r=>r.getAttr('roomLabel')===label) || null : null;
  const byId=id=>id ? layer.find('.modular').concat(layer.find('.sku')).find(n=>n.getAttr('scid')===id) || null : null;
  let last=null, shown=[];

  // each piece's id (m…, f…), as the design chat gives them (js/chat.js ensureIds), where the chat is not loaded (headless)
  function ids(){ if(window.SCChat && SCChat._ensureIds) return; let n=0; const all=[['.room','r'],['.modular','m'],['.sku','f']], seen=new Set();
    all.forEach(([sel])=>layer.find(sel).forEach(x=>{ const k=parseInt(String(x.getAttr('scid')||'').slice(1),10); if(k>n) n=k; }));
    all.forEach(([sel,p])=>layer.find(sel).forEach(x=>{ const id=x.getAttr('scid'); if(!id || seen.has(id)) x.setAttr('scid', p+(++n)); seen.add(x.getAttr('scid')); })); }
  function run(){
    if(typeof layer==='undefined' || !window.SCRules || !layer.find('.room').length) return last={ must:0, good:0, issues:[] };
    ids();
    try{ last=SCRules.review(); }catch(e){ console.warn('[check]', e); last={ must:0, good:0, issues:[], error:String(e && e.message || e) }; }
    last.at=Date.now(); return last;
  }
  // the rules about how a room is laid (not the brief, the budget, the catalogue or the walkways through the home)
  // (and the living room's limits since 8 Nov 2026, design case 16: a learned living room with two glass units, three
  // partitions and its coffee table against the TV unit was laid in every new home on Lakeside)
  const LAYOUT=/^(fit\.|tv\.panel|open\.|bed\.|kitchen\.|plan\.bedroom|living\.)/;
  function failing(){ const out={};
    (run().issues||[]).forEach(i=>{ if(i.kind!=='must-have' || !LAYOUT.test(i.rule) || !i.where) return; (out[i.where]=out[i.where]||[]).push(i.title); });
    Object.keys(out).forEach(k=>out[k]=[...new Set(out[k])]); return out; }

  /* ---------------- moving a piece, or taking it out, to clear what it is in the way of ---------------- */
  // PD, 21 Oct 2026: "If the system is giving certain errors, shouldn't it already fix it on its own? ... it moves things
  // around to make sure that the space happens or deletes unnecessary items ... or give the solution to the human user".
  // A piece in the way is moved a little (a unit along its wall, a bed or sofa along the wall it stands against), else
  // taken out when the home does without it (decor, a plant, an extra chair or table, a crockery or display unit, open
  // shelves, a partition), else left for the designer with what to do. Never moved or taken out on its own: a bed, sofa,
  // dining set, wardrobe, kitchen unit or TV unit.
  const roleOf=n=>((MODULES[n.getAttr('modType')]||{}).hl||{}).role||'';
  const nameOf=n=>(n.hasName('modular') ? (MODULES[n.getAttr('modType')]||{}).n : (SKUS[n.getAttr('skuId')]||{}).name || n.getAttr('skuName')) || 'piece';
  const short=n=>nameOf(n).replace(/,.*$/, '').replace(/\s*\(.*?\)\s*/g, ' ').trim().toLowerCase();
  // (a bed by the catalogue's own test too: V2's beds are named by their line, "Bruno - Fully Upholstered ...", with no "bed",
  // and were moved off their head wall into the room, 13 Dec 2026, the release gate on Lakeside's Bedroom 2)
  const big=n=>!n.hasName('modular') && ((typeof isBedSku==='function' && isBedSku(n.getAttr('skuId'))) || /^(w_sofa|w_bed|w_dining)/.test(n.getAttr('skuId')||'') || /sofa|sectional|\bbed\b|dining set|dining table/i.test(nameOf(n)));
  // (a bedside too: the bedroom rules take one out where it is in the way, js/space_rules.js bedroomRules)
  const optional=n=>n.hasName('modular') ? /^(crockery|display|shelfOpen|partition|bar|bookshelf|bedside)/.test(roleOf(n))
    : !big(n) && /plant|accent|lounge|arm ?chair|office|chair|side ?table|coffee|ottoman|pouf|bench|stool|console|sideboard|lamp|bean|rug/i.test(String(n.getAttr('skuId'))+' '+nameOf(n));
  const boxN=n=>{ const b=n.getClientRect({ relativeTo:layer }); return { x:b.x, y:b.y, w:b.width, h:b.height }; };
  const over=(a,b,e)=>a.x<b.x+b.w-e && a.x+a.w>b.x+e && a.y<b.y+b.h-e && a.y+a.h>b.y+e;
  const onFloor=n=>{ if((n.getAttr('prop') && !n.getAttr('stair')) || (n.getAttr('mountFt')||0)>1.5) return false;   // a staircase stands on the floor (js/floors.js) if(!n.hasName('modular')) return true;
    const d=MODULES[n.getAttr('modType')]||{}; return (d.mountFt||0)<1.5 && !['hlcurtain','hob','sink','chimney','hlslab'].includes(d.d2) && !/Panel$|^wallTrim|^dado/.test(roleOf(n)); };
  const swingOf=()=>window.SpaceRules && (SpaceRules.inSwing || SpaceRules._inSwing);
  // where it may stand: inside its room (or the open space its room is part of), on nothing else, out of every door's swing
  function clearAt(n, room){
    // inside the room as the rules judge it (js/rules.js fit.inside: its open space's parts), not its whole group: a dining set
    // moved out of a door's swing stood 0.9 ft into the kitchen beside it (23 Nov 2026, the compact 2BHK)
    const b=boxN(n), grp=room.getAttr('group'), rs=window.SCSpace ? SCSpace.of(room) : layer.find('.room').filter(r=>r===room || (grp && r.getAttr('group')===grp)), t=0.2*FT;
    const inside=(x,y)=>rs.some(r=>x>=r.x()-1 && x<=r.x()+r.width()+1 && y>=r.y()-1 && y<=r.y()+r.height()+1);
    if(![[b.x+t,b.y+t],[b.x+b.w-t,b.y+t],[b.x+t,b.y+b.h-t],[b.x+b.w-t,b.y+b.h-t]].every(([x,y])=>inside(x,y))) return false;
    if(layer.find('.modular').concat(layer.find('.sku')).some(o=>o!==n && onFloor(o) && over(b, boxN(o), 2))) return false;
    const sw=swingOf(); if(sw && rs.some(r=>(r.openings||[]).some(o=>sw(b, r, o)))) return false;
    // a loose piece moved never into a bed's floor (15 Nov 2026: a plant moved out of a wardrobe's way stood beside the bed)
    const SR_=window.SpaceRules, blocks=SR_ && (SR_.bedShort || SR_.bedBlocks);
    if(blocks && !n.hasName('modular') && !(typeof isBedSku==='function' && isBedSku(n.getAttr('skuId'))))
      return !layer.find('.sku').some(x=>x!==n && !x.getAttr('prop') && typeof isBedSku==='function' && isBedSku(x.getAttr('skuId')) && rs.includes(roomOf(x)) && blocks(roomOf(x), x).some(y=>y.by===n));
    return true;
  }
  // a small move that makes ok() true and keeps it clear: a unit along its wall, a bed or sofa along the wall it backs on
  // (and never shuts off a room that was reached: a move out of a door's swing once narrowed the way to a bedroom)
  function nudge(n, ok){
    const room=roomOf(n); if(!room) return null; const at={ x:n.x(), y:n.y() }, r=n.rotation()*Math.PI/180, along=[[Math.cos(r), Math.sin(r)], [-Math.cos(r), -Math.sin(r)]];
    const dirs=n.hasName('modular') || big(n) ? along : [[1,0],[-1,0],[0,1],[0,-1]], was=unreached(), fine=()=>unreached().every(t=>was.includes(t));
    for(const d of [0.5, 1, 1.5, 2, 2.5, 3]) for(const [dx,dy] of dirs){ n.position({ x:at.x+dx*d*FT, y:at.y+dy*d*FT }); if(clearAt(n, room) && ok() && fine()) return d; }
    n.position(at); return null;
  }
  // a unit made to width (a TV console, a crockery unit) made narrower, from its full width down to its smallest size,
  // centred where it is (21 Oct 2026: a 2.7 m TV console narrowed a compact home's way to its bedroom); mm narrower, or null
  function narrower(n, ok){
    if(!n.hasName('modular') || /^wardrobe|^k[A-Z]|^loft|^base|^wall|^tall/.test(roleOf(n))) return null;
    const def=MODULES[n.getAttr('modType')]||{}, S=window.HL_SIZES && HL_SIZES(def); if(!S || !(def.sizes||{}).w) return null;
    const w0=(n.getAttr('wft')||def.wFt)*304.8, was=unreached(), fine=()=>unreached().every(t=>was.includes(t)), set=mm=>{ n.setAttr('wft', mm/304.8); n.offsetX(mm/304.8*FT/2); redrawModule(n); };
    for(let mm=w0-150; mm>=S.min-0.5; mm-=150){ const m=window.HL_SNAP_W ? (HL_SNAP_W(def, mm, 'down') || mm) : mm; if(m<S.min) break; set(m); if(ok() && fine()){ repriceModule(n); return Math.round(w0-m); } }
    set(w0); return null;
  }
  // a bed's floor all round it: out of every door's swing and every wardrobe's front, its 2 ft clear, the way to it open
  // (js/rules.js open.swings, bed.wardrobe-front, bed.around)
  function bedFine(b){ const room=roomOf(b), sw=swingOf(), SR_=window.SpaceRules; if(!room) return false; const B=boxN(b);
    if(sw && (room.openings||[]).some(o=>sw(B, room, o))) return false;
    if(layer.find('.modular').some(g=>roomOf(g)===room && /^wardrobe/i.test(roleOf(g)) && !/Loft$|Filler$/.test(roleOf(g)) && (MODULES[g.getAttr('modType')]||{}).mountFt<1 && over(B, frontOf(g), 2))) return false;
    const bl=SR_ && (SR_.bedShort || SR_.bedBlocks) ? (SR_.bedShort || SR_.bedBlocks)(room, b) : [];
    if(bl.length) return false;
    return !(SR_ && SR_.bedReached && !SR_.bedReached(room, b)); }
  // a bed with no place nearby: a narrower one in its place (PD, 15 Nov 2026: "fix all the open items"; the design check had
  // asked the designer to choose a smaller one), the same size of bed (a king may become a queen), of a line no other
  // bedroom has, its head on the same wall, its bedsides drawn in to it; where it stands now, else moved a little
  function smallerBed(n, ok){
    if(n.hasName('modular') || typeof isBedSku!=='function' || !isBedSku(n.getAttr('skuId'))) return null;
    const room=roomOf(n), id0=n.getAttr('skuId'), s0=SKUS[id0]||{}; if(!room || !s0.w) return null;
    // (a bed's line as the bed picker reads it: SKU Creator V2's bed is its design, whatever its fabric; js/hl_reveal.js)
    const meta=id=>((typeof SKU_META!=='undefined' && SKU_META[id])||{}).hl||{}, line=id=>window.HL_BED_LINE ? HL_BED_LINE(id) : String(meta(id).code||id).replace(/-(K|Q|S)(-\d+)?$/, '');
    const size=id=>/single/i.test((SKUS[id]||{}).name||'') ? 's' : /king/i.test((SKUS[id]||{}).name||'') ? 'k' : 'q', z0=size(id0);
    const others=layer.find('.sku').filter(x=>x!==n && !x.getAttr('prop') && isBedSku(x.getAttr('skuId'))).map(x=>line(x.getAttr('skuId')));
    // (the bed picker's pool where it has one: V2's HomeLane beds first, V1's lines only where V2 has none, one fabric a line)
    const pool=window.HL_BED_POOL ? HL_BED_POOL().filter((id, i, all)=>all.findIndex(x=>line(x)===line(id) && size(x)===size(id))===i) : Object.keys(SKUS).filter(id=>/^HL-BED-/i.test(meta(id).code||''));
    const list=pool.filter(id=>id!==id0 && SKUS[id] && isBedSku(id) && !SKUS[id].closed && SKUS[id].w<s0.w-0.05 && !others.includes(line(id)) && line(id)!==line(id0)
      && (size(id)===z0 || (z0==='k' && size(id)==='q'))).sort((a,b)=>(size(a)===z0 ? 0 : 1)-(size(b)===z0 ? 0 : 1) || SKUS[b].w-SKUS[a].w).slice(0, 10);
    const r=n.rotation()*Math.PI/180, ax=Math.cos(r), ay=Math.sin(r), fx=-Math.sin(r), fy=Math.cos(r), at={ x:n.x(), y:n.y() };
    const sides=layer.find('.sku').filter(x=>x!==n && roomOf(x)===room && /bedside|night ?stand|side ?table/i.test((x.getAttr('skuId')||'')+' '+((SKUS[x.getAttr('skuId')]||{}).name||'')) && Math.hypot(x.x()-at.x, x.y()-at.y)<(s0.w/2+2)*FT);
    const sidesAt=sides.map(x=>({ x, p:{ x:x.x(), y:x.y() }, sg:Math.sign((x.x()-at.x)*ax+(x.y()-at.y)*ay)||1 }));
    for(const id of list){ const sn=SKUS[id], dd=(sn.d-(s0.d||sn.d))/2*FT, m=placeSkuAt(id, at.x+fx*dd, at.y+fy*dd, n.rotation()); if(!m) continue;
      const home={ x:m.x(), y:m.y() };
      const fine=()=>ok(m) && bedFine(m), pull=()=>{ const sh=(s0.w-sn.w)/2*FT, mv={ x:m.x()-home.x, y:m.y()-home.y }; sidesAt.forEach(({ x, p, sg })=>x.position({ x:p.x-sg*sh*ax+mv.x, y:p.y-sg*sh*ay+mv.y })); };
      n.position({ x:-1e4, y:-1e4 });                                                   // out of the way while the new one is tried
      const d=clearAt(m, room) && fine() ? 0 : nudge(m, ()=>fine());
      if(d!=null){ pull(); m.setAttr('scid', n.getAttr('scid')); n.destroy(); return { id, d }; }
      m.destroy(); n.position(at); sidesAt.forEach(({ x, p })=>x.position(p)); }
    return null; }
  // a bed that keeps no floor where it is: its head against another wall of the room (the one it is on first), along it from
  // the middle out, clear of windows, where it keeps its floor all round; its bedsides laid again beside it and the feature
  // wall moved behind its head (15 Nov 2026: ordinary 11 to 14 ft bedrooms had the bed by a door or in a wardrobe's front)
  function rehomeBed(b){
    const room=roomOf(b); if(!room || typeof isBedSku!=='function' || !isBedSku(b.getAttr('skuId'))) return null;
    const s0=SKUS[b.getAttr('skuId')]||{}, w=(s0.w||5)*FT, d=(s0.d||6.5)*FT, inset=(typeof WALL_HALF==='number' ? WALL_HALF : 3)+2, X=room.x(), Y=room.y(), W=room.width(), Hh=room.height();
    const ROT={ T:0, R:90, B:180, L:270 }, head=()=>({ 0:'T', 90:'R', 180:'B', 270:'L' })[(((Math.round(b.rotation()/90)*90)%360)+360)%360];
    const at={ x:b.x(), y:b.y(), rot:b.rotation() }, h0=head(), was=unreached(), fine=()=>unreached().every(t=>was.includes(t));
    const sides=layer.find('.sku').filter(x=>x!==b && roomOf(x)===room && /bedside|night ?stand/i.test((x.getAttr('skuId')||'')+' '+((SKUS[x.getAttr('skuId')]||{}).name||'')));
    const kept=sides.map(x=>({ x, p:x.position() })); kept.forEach(k=>k.x.position({ x:-1e4, y:-1e4 }));
    for(const sd of [h0, ...['T','B','L','R'].filter(x=>x!==h0)]){ const Hs=sd==='T'||sd==='B', L=Hs ? W : Hh, wins=(room.openings||[]).filter(o=>o.getAttr('side')===sd && o.getAttr('openType')==='window');
      const cs=[]; for(let c=inset+w/2; c<=L-inset-w/2; c+=0.5*FT) cs.push(c); cs.sort((p,q)=>Math.abs(p-L/2)-Math.abs(q-L/2));
      for(const c of cs){ if(wins.some(o=>Math.abs(o.getAttr('off')-c)<(o.getAttr('wpx')+w)/2)) continue;
        const off=inset+d/2, x=Hs ? X+c : sd==='L' ? X+off : X+W-off, y=Hs ? (sd==='T' ? Y+off : Y+Hh-off) : Y+c;
        b.rotation(ROT[sd]); b.position({ x, y });
        { const bb=b.getClientRect({ relativeTo:layer });                               // its head flush to the wall, centred at c, by its drawn box
          if(sd==='T') b.y(b.y()+(Y+inset-bb.y)); else if(sd==='B') b.y(b.y()+(Y+Hh-inset-(bb.y+bb.height))); else if(sd==='L') b.x(b.x()+(X+inset-bb.x)); else b.x(b.x()+(X+W-inset-(bb.x+bb.width)));
          if(Hs) b.x(b.x()+(X+c-(bb.x+bb.width/2))); else b.y(b.y()+(Y+c-(bb.y+bb.height/2))); }
        if(clearAt(b, room) && bedFine(b) && fine()){
          kept.forEach(k=>k.x.destroy()); if(typeof placeNightstands==='function'){ try{ placeNightstands(room, b); }catch(_){} }
          layer.find('.sku').filter(x=>x!==b && (roomOf(x)===room || !roomOf(x)) && /bedside|night ?stand/i.test((x.getAttr('skuId')||'')+' '+((SKUS[x.getAttr('skuId')]||{}).name||''))).forEach(x=>{ if(roomOf(x)!==room || !clearAt(x, room) || !bedFine(b)) x.destroy(); });   // (one laid outside the room, too)
          const a=room.getAttr('accent'); if(a && sd!==h0) room.setAttr('accent', Object.assign({}, a, { side:sd }));
          return sd===h0 ? `moved along its wall` : `turned to wall ${sd}`; } } }
    b.rotation(at.rot); b.position({ x:at.x, y:at.y }); kept.forEach(k=>k.x.position(k.p)); return null; }
  // a fridge with nowhere to go: a narrower one where it stands, else moved a little (15 Nov 2026)
  function smallerFridge(n, ok){ if(n.hasName('modular') || !/refrigerator|fridge/i.test((n.getAttr('skuId')||'')+' '+((SKUS[n.getAttr('skuId')]||{}).name||''))) return null;
    const s0=SKUS[n.getAttr('skuId')]||{}, at={ x:n.x(), y:n.y() }, list=Object.keys(SKUS).filter(id=>/refrigerator/i.test((SKUS[id]||{}).name||'') && !SKUS[id].closed && (SKUS[id].w||9)<(s0.w||0)-0.05).sort((a,b)=>SKUS[b].w-SKUS[a].w).slice(0, 6);
    for(const id of list){ const m=placeSkuAt(id, at.x, at.y, n.rotation(), n.getAttr('mountFt')||0); if(!m) continue; m.setAttr('fridgeBay', n.getAttr('fridgeBay')); n.position({ x:-1e4, y:-1e4 });
      const d=clearAt(m, roomOf(m)||roomOf(n)) && ok(m) ? 0 : nudge(m, ()=>ok(m)); if(d!=null){ m.setAttr('scid', n.getAttr('scid')); n.destroy(); return { id, d }; } m.destroy(); n.position(at); }
    // else on a free wall of the kitchen or the utility beside it (js/space_rules.js, as a small kitchen's fridge)
    const K=roomOf(n); if(K && K.getAttr('rtype')==='kitchen' && window.SpaceRules && SpaceRules._fridgeElsewhere){ n.position({ x:-1e4, y:-1e4 }); const g=SpaceRules._fridgeElsewhere(K);
      if(g){ g.setAttr('scid', n.getAttr('scid')); n.destroy(); return { id:g.getAttr('skuId'), d:0, wall:true }; } n.position(at); }
    return null; }
  // move it, else take it out if the home does without it, else say what the designer can do
  function resolve(n, ok, why){
    if(!n || !n.getLayer()) return null; const room=roomOf(n), where=room ? room.getAttr('roomLabel')+': ' : '', nm=short(n);
    const d=nudge(n, ok); if(d!=null) return { done:`${where}moved the ${nm} ${d} ft ${why}` };
    const mm=narrower(n, ok); if(mm!=null) return { done:`${where}made the ${nm} ${mm} mm narrower ${why}` };
    if(optional(n)){ n.destroy(); return { done:`${where}took out the ${nm} ${why}` }; }
    const sb=smallerBed(n, ()=>true);   // (its own floor all round, bedFine, covers the door's swing and the wardrobe's front)
    if(sb) return { done:`${where}put a narrower ${short(layer.find('.sku').find(x=>x.getAttr('skuId')===sb.id) || n)} in place of the ${nm}${sb.d ? `, moved ${sb.d} ft` : ''} ${why}` };
    const rh=rehomeBed(n); if(rh) return { done:`${where}${rh==='moved along its wall' ? 'moved' : 'turned'} the ${nm} ${rh==='moved along its wall' ? 'along its wall' : rh.replace('turned ', '')} ${why}` };
    const sf=smallerFridge(n, m=>{ const r=roomOf(m), sw=swingOf(); return !(sw && r && (r.openings||[]).some(o=>sw(boxN(m), r, o))); });
    if(sf) return { done:sf.wall ? `${where}the fridge on a free wall instead, ${why}` : `${where}put a narrower ${short(layer.find('.sku').find(x=>x.getAttr('skuId')===sf.id) || n)} in place of the ${nm} ${why}` };
    // a bed, sofa or dining set is the room's, not to delete: a smaller one (Replace) or another place
    if(big(n)) return { user:`${where}the ${nm} has no place nearby ${why}: choose a smaller one (Replace), or move it by hand`, ids:[n.getAttr('scid')], keep:true };
    return { user:`${where}the ${nm} has no place nearby ${why}: delete it, or move it by hand`, ids:[n.getAttr('scid')] };
  }
  // the places a path reaches now, and whether a change opened the way to `to` without shutting off anywhere else
  const unreached=()=>window.SpaceRules && SpaceRules.unreached ? SpaceRules.unreached() : [];
  const opens=(to, before)=>()=>{ const u=unreached(); return to.every(t=>!u.includes(t)) && u.every(t=>before.includes(t)); };
  // the floor a wardrobe needs to open (js/rules.js bed.wardrobe-front)
  function frontOf(g){ const SM=(window.SPACE_RULES||{}).small||{}, b=boxN(g), sd=modSide(g), d=((/sliding/i.test(roleOf(g)) ? SM.slidingFrontFt||2 : SM.hingedFrontFt||2.5)-(SM.fitTolFt||0.125))*FT;
    return sd==='T' ? { x:b.x, y:b.y+b.h, w:b.w, h:d } : sd==='B' ? { x:b.x, y:b.y-d, w:b.w, h:d } : sd==='L' ? { x:b.x+b.w, y:b.y, w:d, h:b.h } : { x:b.x-d, y:b.y, w:d, h:b.h }; }

  /* ---------------- the fixes, one click each ---------------- */
  const FIX={
    // a loft with nothing under it, a loft panel with no loft (js/hl_reveal.js)
    // a piece standing outside every room (a stray copy, 13 Dec 2026), taken out by its id alone
    takeOut:{ label:'Take it out', go:i=>{ const ns=(i.ids||[]).map(byId).filter(n=>n && n.getLayer() && typeof roomOf==='function' && !roomOf(n)); ns.forEach(n=>{ if(typeof selected!=='undefined' && selected===n) selectNode(null); n.destroy(); }); return ns.length>0; } },
    tidy:{ label:'Take it out', go:i=>!!(window.HL_TIDY && HL_TIDY(roomBy(i.room) || undefined)) },
    // lofts over the whole wardrobe run, closed and trimmed to their side panels (js/rules_complete.js, js/hl_reveal.js)
    lofts:{ label:'Lay the lofts', go:i=>{ const r=roomBy(i.room); if(!r || !window.HL_LOFTS_OVER) return false; const n=HL_LOFTS_OVER(r);
      if(n){ if(window.HL_LOFT_CLOSURES) HL_LOFT_CLOSURES(r); if(window.HL_LOFT_TRIM) HL_LOFT_TRIM(r); } return n>0; } },
    // the TV panel to the TV's wall, centred on it (js/rules_complete.js HL_PANEL_SPOT), as it was otherwise
    tvPanel:{ label:'Move it behind the TV', go:i=>{ const g=byId((i.ids||[])[0]); if(!g || !window.HL_PANEL_SPOT) return false;
      const room=roomOf(g), id=g.getAttr('modType'), def=MODULES[id], spot=room && HL_PANEL_SPOT(id, room); if(!spot) return false;
      const w=g.getAttr('wft')||def.wFt, n=placeModAt(id, room, spot.side, spot.ctr, w); if(!n) return false;
      n.setAttrs({ finish:g.getAttr('finish'), grade:g.getAttr('grade'), brands:g.getAttr('brands')||{}, scid:g.getAttr('scid') });
      if(Math.abs(w-(n.getAttr('wft')||def.wFt))>0.01){ n.setAttr('wft', w); n.offsetX(w*FT/2); }
      g.destroy(); redrawModule(n); repriceModule(n); return true; } },
    // the TV at the back of its unit's top, as the sitting rules set it (js/space_rules.js furnishSitting); over a
    // wall-hung unit it hangs 100 mm above it
    tvOnUnit:{ label:'Put the TV on its unit', go:i=>{ const t=byId((i.ids||[])[0]), u=byId((i.ids||[])[1]); if(!t || !u) return false;
      const d=MODULES[u.getAttr('modType')]||{}, r=u.rotation()*Math.PI/180, fx=-Math.sin(r), fy=Math.cos(r), back=((u.getAttr('dft')||d.depthFt||1.5)/2-0.3)*FT;
      const hung=/tvHanging|tvFloat/.test((d.hl||{}).role||'');
      t.position({ x:u.x()-fx*back, y:u.y()-fy*back }); t.rotation(u.rotation());
      t.setAttr('mountFt', (d.mountFt||0)+(u.getAttr('hft')||d.heightFt||0)+(hung ? 100/304.8 : 0)); return true; } },
    // optional pieces in the way out, least needed first (js/space_rules.js checkWalkways)
    walkways:{ label:'Clear the walkways', go:()=>{ if(!(window.SpaceRules && SpaceRules.check)) return false; const n0=layer.find('.sku').length; SpaceRules.check(); return layer.find('.sku').length<n0; } },   // true only when something came out
    // the piece that narrows the way to some rooms: moved, else taken out if optional, else left for the designer
    // (two or more together: each in turn, the ones the home does without first, until the way is clear)
    clearWay:{ label:'Clear the way', go:i=>{ const to=i.to||[], ok=opens(to, unreached().filter(t=>!to.includes(t))), why=`to clear the way to ${to.join(', ')}`;
      const ns=(i.ids||[]).map(byId).filter(Boolean).sort((a,b)=>(optional(b)-optional(a)) || ((big(a) ? 1 : 0)-(big(b) ? 1 : 0)));
      if(ns.length<2) return resolve(ns[0], ok, why);
      const done=[]; let user=null;
      for(const n of ns){ const r=resolve(n, ok, why); if(r && r.done) done.push(r.done); if(r && r.user) user=user || r; if(ok()) break; }   // a move only where it opens the way; else out if optional
      return done.length && ok() ? { done:done.join('; ') } : done.length ? { done:done.join('; '), ...(user ? { user:user.user, ids:user.ids, keep:user.keep } : {}) } : user; } },
    // a piece in front of the main door or in the way in from the foyer (PD, 22 Oct 2026): moved clear, else out if the home
    // does without it, else left for the designer
    clearDoor:{ label:'Clear the door', go:i=>{ const n=byId((i.ids||[])[0]); if(!n || !(window.SpaceRules && SpaceRules.atDoor)) return null;
      return resolve(n, ()=>!SpaceRules.atDoor(n), 'to keep the main door and the way in clear'); } },
    // the floor round a bed (js/space_rules.js clearBeds): the bed slid along its wall, a hinged wardrobe beside it made
    // sliding, what stands there moved off it or taken out
    bedWays:{ label:'Clear round the bed', go:i=>{ const r=roomBy(i.room); if(!r || !(window.SpaceRules && SpaceRules.clearBeds)) return null; const n0=SpaceRules.notes().length;
      SpaceRules.clearBeds(r); const said=SpaceRules.notes().slice(n0);
      const bed=layer.find('.sku').find(n=>roomOf(n)===r && !n.getAttr('prop') && typeof isBedSku==='function' && isBedSku(n.getAttr('skuId')));
      // a loose piece the home does without (a plant, a chair) that still stands in the bed's floor comes out first
      if(bed && window.SpaceRules && (SpaceRules.bedShort || SpaceRules.bedBlocks)) (SpaceRules.bedShort || SpaceRules.bedBlocks)(r, bed).forEach(x=>{ if(x.by!=='wall' && x.by.getLayer && x.by.getLayer() && optional(x.by)){ said.push(`${r.getAttr('roomLabel')}: took out the ${short(x.by)}, so the bed keeps its floor all round.`); x.by.destroy(); } });
      if(bed && !bedFine(bed)){ const nm=short(bed), sb=smallerBed(bed, ()=>true); if(sb) said.push(`${r.getAttr('roomLabel')}: put a narrower ${short(layer.find('.sku').find(x=>x.getAttr('skuId')===sb.id) || bed)} in place of the ${nm}${sb.d ? `, moved ${sb.d} ft` : ''}, so it keeps its floor all round.`); }
      // then a bedside comes out, the one nearer the door first (PD, 22 Oct 2026: "then a bedside comes out")
      const bd=layer.find('.sku').find(n=>roomOf(n)===r && !n.getAttr('prop') && typeof isBedSku==='function' && isBedSku(n.getAttr('skuId')));
      if(bd && !bedFine(bd)){ const door=(r.openings||[]).find(o=>o.getAttr('openType')==='door'), dp=door ? (()=>{ const sd=door.getAttr('side'), c=door.getAttr('off'); return /^[TB]$/.test(sd) ? { x:r.x()+c, y:sd==='T' ? r.y() : r.y()+r.height() } : { x:sd==='L' ? r.x() : r.x()+r.width(), y:r.y()+c }; })() : { x:bd.x(), y:bd.y() };
        const sides=layer.find('.sku').filter(n=>roomOf(n)===r && /bedside|night ?stand|side ?table/i.test((n.getAttr('skuId')||'')+' '+((SKUS[n.getAttr('skuId')]||{}).name||''))).sort((a,b)=>Math.hypot(a.x()-dp.x, a.y()-dp.y)-Math.hypot(b.x()-dp.x, b.y()-dp.y));
        for(const n of sides){ const was=n.position(); n.position({ x:-1e4, y:-1e4 }); if(bedFine(bd)){ said.push(`${r.getAttr('roomLabel')}: took out the ${short(n)}, so the way to the bed keeps its 2 ft.`); n.destroy(); break; } n.position(was); }
        if(!bedFine(bd)){ const rh=rehomeBed(bd); if(rh) said.push(`${r.getAttr('roomLabel')}: the ${short(bd)} ${rh}, so it keeps its floor all round.`); } }
      return said.length ? { done:said.join(' ') } : null; } },
    // a piece in a door's swing
    swing:{ label:'Move it clear of the door', go:i=>{ const n=byId((i.ids||[])[0]), sw=swingOf(); if(!n || !sw) return null; const room=roomOf(n);
      return resolve(n, ()=>!(room.openings||[]).some(o=>sw(boxN(n), room, o)), 'out of the door\'s swing'); } },
    // two pieces in each other: the one that moves or the home does without
    clash:{ label:'Move one clear', go:i=>{ const [a,b]=(i.ids||[]).map(byId); if(!a || !b) return null;
      // two units of one wall a little over each other where they meet (two curtain boxes, 76 mm): the one made to width is
      // made that much shorter, at that end
      if(a.hasName('modular') && b.hasName('modular') && modSide(a)===modSide(b)){
        const H=/^[TB]$/.test(modSide(a)), lo=x=>H ? x.x : x.y, hi=x=>H ? x.x+x.w : x.y+x.h, A=boxN(a), B=boxN(b), ov=Math.min(hi(A), hi(B))-Math.max(lo(A), lo(B));
        const t=[a,b].find(g=>((MODULES[g.getAttr('modType')]||{}).sizes||{}).w), o=t===a ? b : a;
        if(t && ov>0 && ov<=150/304.8*FT){ const T=boxN(t), O=boxN(o), sg=(lo(T)+hi(T))/2<(lo(O)+hi(O))/2 ? -1 : 1, w=(t.getAttr('wft')||MODULES[t.getAttr('modType')].wFt)*FT, nw=w-ov-1;
          t.setAttr('wft', nw/FT); t.offsetX(nw/2); if(H) t.x(t.x()+sg*(ov+1)/2); else t.y(t.y()+sg*(ov+1)/2); redrawModule(t); repriceModule(t);
          return { done:`${roomOf(t) ? roomOf(t).getAttr('roomLabel')+': ' : ''}made the ${short(t)} ${Math.round((ov+1)/FT*304.8)} mm shorter where it met the ${short(o)}` }; } }
      const m=[a,b].sort((x,y)=>(optional(y)-optional(x)) || ((x.hasName('modular') ? 1 : 0)-(y.hasName('modular') ? 1 : 0)))[0], o=m===a ? b : a;
      return resolve(m, ()=>!over(boxN(m), boxN(o), 2), `out of the ${short(o)}`); } },
    // a piece in the floor a wardrobe needs to open
    // (every wardrobe the finding names: one finding a wall of them, js/rules.js)
    front:{ label:'Clear the wardrobe', go:i=>{ const [n, ...gs]=(i.ids||[]).map(byId); if(!n || !gs.length || gs.some(g=>!g)) return null;
      return resolve(n, ()=>gs.every(g=>{ const z=frontOf(g), b=boxN(n), H=/^[TB]$/.test(modSide(g)), ox=Math.min(z.x+z.w, b.x+b.w)-Math.max(z.x, b.x), oy=Math.min(z.y+z.h, b.y+b.h)-Math.max(z.y, b.y);
        return !((H ? ox : oy)>0.5*FT && (H ? oy : ox)>2); }), 'out of the wardrobe\'s way'); } },
    // the TV panel behind the TV, as wide as its unit at most (js/hl_reveal.js HL_TV_PANEL_LAY)
    // centred on the TV where it is on that wall (two base units under one TV: Lakeside), as wide as the TV units there at most
    addTvPanel:{ label:'Lay the TV panel', go:i=>{ const u=byId((i.ids||[])[0]); if(!u || !window.HL_TV_PANEL_LAY) return false; const room=roomOf(u); if(!room) return false;
      const sd=modSide(u), H=sd==='T'||sd==='B', at=n=>H ? n.x()-room.x() : n.y()-room.y(), tv=layer.find('.sku').find(n=>roomOf(n)===room && !n.getAttr('prop') && /^(tv|hlf_tv)/.test(n.getAttr('skuId')||''));
      const role=g=>((MODULES[g.getAttr('modType')]||{}).hl||{}).role||'', units=layer.find('.modular').filter(g=>roomOf(g)===room && modSide(g)===sd && !/Panel$/.test(role(g)) && /^tv|livingBase|livingTop/.test(role(g)));
      const wide=units.reduce((t,g)=>t+(g.getAttr('wft')||(MODULES[g.getAttr('modType')]||{}).wFt||0)*304.8, 0) || (u.getAttr('wft')||(MODULES[u.getAttr('modType')]||{}).wFt||5)*304.8;
      const onWall=tv && Math.abs((H ? tv.y()-u.y() : tv.x()-u.x()))<3*FT;
      return !!HL_TV_PANEL_LAY(room, sd, onWall ? at(tv) : at(u), wide, tv ? ((SKUS[tv.getAttr('skuId')]||{}).w||3.6)*304.8 : 0); } },
    // a small bedroom's hinged wardrobes made sliding, wall by wall, with their lofts (js/space_rules.js toSliding)
    // a wardrobe's or loft's open side closed: its filler and the loft's side panel over it (js/wardrobe_extend.js closeEnds)
    closeSides:{ label:'Close the side', go:i=>{ if(!(window.SCWardrobeExtend && SCWardrobeExtend.closeSide)) return false; return (i.ids||[]).map(byId).filter(Boolean).reduce((t, g)=>t+SCWardrobeExtend.closeSide(g).length, 0)>0; } },
    toSliding:{ label:'Make the wardrobes sliding', go:i=>{ if(!(window.SpaceRules && SpaceRules._toSliding)) return false; const ns=(i.ids||[]).map(byId).filter(Boolean); if(!ns.length) return false;
      const room=roomOf(ns[0]), by={}; ns.forEach(g=>{ (by[modSide(g)]=by[modSide(g)]||[]).push(g); });
      return Object.values(by).filter(ws=>SpaceRules._toSliding(room, ws)).length>0; } },
    // a study table in a bedroom too small for one: it goes, with the chair at it
    removeStudy:{ label:'Take the study table out', go:i=>{ const g=byId((i.ids||[])[0]); if(!g) return false; const room=roomOf(g), b=boxN(g), near=1.5*FT;
      layer.find('.sku').filter(n=>roomOf(n)===room && /chair/i.test(((SKUS[n.getAttr('skuId')]||{}).name||'')+' '+(n.getAttr('skuId')||'')) && (()=>{ const c=boxN(n);
        return c.x<=b.x+b.w+near && b.x<=c.x+c.w+near && c.y<=b.y+b.h+near && b.y<=c.y+c.h+near; })()).forEach(n=>n.destroy());
      g.destroy(); return true; } },
    // what the designer was told to do: delete the piece (undo brings it back)
    del:{ label:'Delete it', go:i=>{ const n=byId((i.ids||[])[0]); if(!n) return false; if(typeof selectNode==='function') selectNode(n);
      if(typeof deleteSelected==='function') deleteSelected(); else n.destroy(); return true; } },
  };
  // a fix's result: { done:'what it did' } | { user:'what the designer can do', ids } | null (nothing to do)
  function apply(i){
    const f=FIX[i.act]; if(!f) return null; let r=null;
    try{ r=f.go(i); }catch(e){ console.warn('[check] fix', i.rule, e); return null; }
    return r===true ? { done:`${i.where && !/^the /.test(i.where) ? i.where+': ' : ''}${f.label.toLowerCase()}` } : r || null;
  }
  function after(){
    if(typeof selectNode==='function') selectNode(null);
    layer.batchDraw(); if(typeof updateSummary==='function') updateSummary(); if(window.refresh3DIfActive) refresh3DIfActive();
  }
  let told={}, keep={};                                          // what the designer was told to do, by the piece (keep: no Delete)
  function fix(i){ if(!i || !FIX[i.act] || locked()) return false;
    const r=apply(i); if(r && r.user){ told[(r.ids||[])[0]]=r.user; if(r.keep) keep[(r.ids||[])[0]]=true; } after(); run(); if(r && r.done) say([r.done], []); return !!(r && r.done); }
  // everything that has a fix, in passes: each fix measures what it needs as it goes (a walkway the whole open space), and
  // the check is measured again after each pass, for what a move cleared or caused; at most three passes (a full check
  // after every fix froze the page for seconds). The must-haves, the lofts and the TV on its unit. { done:[...], left:[...] }
  function fixAll(opts){
    opts=opts||{}; if(locked()) return { done:[], left:[] };
    const done=[], left=[], tried=new Set(), key=x=>x.rule+'|'+(x.ids||[]).join(',')+'|'+(x.to||[]).join(',')+'|'+(x.room||'');
    for(let pass=0; pass<3; pass++){
      const todo=(run().issues||[]).filter(x=>FIX[x.act] && x.act!=='del' && (x.kind==='must-have' || ['wardrobe.loft','tv.on-unit','lofts.to-units'].includes(x.rule)) && !tried.has(key(x)));
      if(!todo.length) break; let moved=false;
      todo.forEach(i=>{ tried.add(key(i)); const r=apply(i); if(r && r.done){ done.push(r.done); moved=true; }
        if(r && r.user){ const id=(r.ids||[])[0]; if(!told[id] || !left.includes(told[id])) left.push(r.user); else left[left.indexOf(told[id])]=r.user; told[id]=r.user; if(r.keep) keep[id]=true; } });   // once a piece
      if(!moved) break;
    }
    // a fix that takes out or moves a unit can open another's end: its side panels priced again, as a designer's own edit
    // does (js/rules_complete.js sidesAfterEdit; 8 Nov 2026: journey 02's TV console kept no side panel at an end a fix
    // had opened, so the design priced ₹… under what it comes to when opened again, and AICore's price check failed)
    if(done.length && window.HL_SIDES) HL_SIDES('edit');
    if(!opts.quiet){ after(); run(); say(done, left); }
    return { done, left };
  }
  function say(done, left){
    if(headless() || !(window.SCHomes && SCHomes.toast)) return;
    SCHomes.toast(`${done.length ? `Fixed ${done.length}: ${esc(done.slice(0, 4).join('; '))}${done.length>4 ? '; …' : ''}.` : 'Nothing more it can fix on its own.'}${left.length ? ` ${left.length} need${left.length>1 ? '' : 's'} you: see Design check.` : ''}`, 7000);
  }
  // the first design fixes itself (PD, 21 Oct 2026): once it is laid, its budget fitted and the reveal done, every fix
  // is made, said in the Space plan notes, and what the designer still has to decide is in Design check. The plan's
  // record of the design as laid is taken again, so a plan does not learn these as the designer's edits
  function firstFix(){
    told={}; keep={}; const r=fixAll({ quiet:true });
    // a fix that adds a unit (the TV panel, a loft) can take a fitted first design over its budget: it is fitted again
    // (js/budget_fit.js), which says if it cannot get there. Only a design the fit fitted when it was laid
    const F=window.SCBudgetFit, fitted=F && F.last && F.last.what==='First cut' && Date.parse(F.last.at)>=builtAt;
    if(r.done.length && fitted && typeof F.fit==='function'){ const again=F.fit({ what:'First cut' }); if(again && again.steps && again.steps.length) r.done.push(`fitted to the budget again (${again.steps.map(s=>s.what).join(', ')})`); }
    if(window.PlanLib && PlanLib.markBaseline) PlanLib.markBaseline();
    if((r.done.length || r.left.length) && window.SpaceRules && SpaceRules.setNotes)
      SpaceRules.setNotes(SpaceRules.notes().concat(r.done.length ? [`Design check fixed ${r.done.length}: ${r.done.join('; ')}.`] : [], r.left.length ? [`Design check, for the designer: ${r.left.join('; ')}.`] : []));
    if(!headless()){ after(); run(); paint(); }
    return r;
  }

  /* ---------------- the top bar and the list ---------------- */
  const CSS=`
  #scCheck{border:1px solid var(--line);background:#fff;border-radius:100px;padding:5px 12px 5px 10px;font:700 12px var(--font);color:var(--grey);display:inline-flex;align-items:center;gap:7px;cursor:pointer;white-space:nowrap}
  #scCheck::before{content:'';width:8px;height:8px;border-radius:50%;background:#c3c8d2}
  #scCheck.ok{color:var(--royal)} #scCheck.ok::before{background:#3777B6}
  #scCheck.warn{color:#9a5a12;border-color:#f3d2a6;background:#fff8ee} #scCheck.warn::before{background:#F18E48}
  #scCheck.bad{color:var(--crimson);border-color:#f5c2c4;background:#fff5f5} #scCheck.bad::before{background:var(--crimson)}
  #scCheckPanel{position:fixed;top:64px;right:16px;width:400px;max-width:calc(100vw - 32px);max-height:72vh;overflow:auto;z-index:70;background:#fff;border:1px solid var(--line);border-radius:14px;box-shadow:0 18px 40px -18px rgba(20,30,60,.45);font:13px var(--font);color:var(--ink)}
  #scCheckPanel .ck-h{display:flex;align-items:center;gap:8px;padding:12px 14px;border-bottom:1px solid var(--line-soft);position:sticky;top:0;background:#fff}
  #scCheckPanel .ck-h b{font-size:14px;flex:1}
  #scCheckPanel .ck-n{font-weight:700;font-size:11.5px;border-radius:100px;padding:2px 9px;background:var(--royaltint);color:var(--royal)}
  #scCheckPanel .ck-n.m{background:#fff0f0;color:var(--crimson)} #scCheckPanel .ck-n.g{background:#fff4e6;color:#9a5a12}
  #scCheckPanel button{border:1px solid var(--line);background:#fff;border-radius:8px;padding:4px 10px;font:700 12px var(--font);color:var(--royal);cursor:pointer}
  #scCheckPanel button.fx{background:var(--royal);border-color:var(--royal);color:#fff}
  #scCheckPanel .ck-x{border:none;font-size:18px;line-height:1;color:var(--grey);padding:0 4px}
  #scCheckPanel .ck-g{padding:10px 14px 2px;font-weight:700;font-size:11px;letter-spacing:.04em;text-transform:uppercase;color:var(--grey)}
  #scCheckPanel .ck-i{margin:6px 10px;padding:9px 11px;border:1px solid var(--line-soft);border-left:3px solid #F18E48;border-radius:9px}
  #scCheckPanel .ck-i.m{border-left-color:var(--crimson)}
  #scCheckPanel .ck-t{display:flex;gap:8px;align-items:baseline} #scCheckPanel .ck-t b{flex:1} #scCheckPanel .ck-t span{font-size:11.5px;color:var(--grey);white-space:nowrap}
  #scCheckPanel .ck-w{margin:4px 0 7px;color:#3b4252;line-height:1.4}
  #scCheckPanel .ck-b{display:flex;gap:6px;align-items:center;flex-wrap:wrap} #scCheckPanel .ck-f{font-size:12px;color:var(--grey)}
  #scCheckPanel .ck-u{margin:-2px 0 7px;font-size:12px;color:var(--crimson);font-weight:600}
  #scCheckPanel button.dl{background:#fff;border-color:var(--crimson);color:var(--crimson)}
  #scCheckPanel .ck-ok{padding:18px 14px;color:var(--grey)}`;
  function chip(){
    if(headless() || typeof document==='undefined') return null;
    let b=document.getElementById('scCheck'); if(b) return b;
    const seg=document.querySelector('.ed-top .view-seg'); if(!seg) return null;
    const st=document.createElement('style'); st.textContent=CSS; document.head.appendChild(st);
    b=document.createElement('button'); b.id='scCheck'; b.type='button'; b.onclick=toggle; seg.insertAdjacentElement('afterend', b); return b;
  }
  function paint(){
    const b=chip(); if(!b) return;
    const r=last||{ must:0, good:0 }, has=typeof layer!=='undefined' && (layer.find('.modular').length+layer.find('.sku').length)>0;
    b.className=!has ? '' : r.must ? 'bad' : r.good ? 'warn' : 'ok';
    b.textContent=!has ? 'Design check' : r.must ? `${r.must} to fix` : r.good ? `${r.good} to look at` : 'Design checked';
    b.title='The design measured against the rules after every change: click for the list';
    if(document.getElementById('scCheckPanel')) list();
  }
  function toggle(){ const p=document.getElementById('scCheckPanel'); if(p){ p.remove(); return; } run(); list(); paint(); }
  function list(){
    let p=document.getElementById('scCheckPanel');
    if(!p){ p=document.createElement('div'); p.id='scCheckPanel'; document.body.appendChild(p); p.addEventListener('click', onClick); }
    const r=last||run(), lk=locked();
    shown=(r.issues||[]).filter(i=>!i.agreed).sort((a,b)=>(FIX[b.act] ? 1 : 0)-(FIX[a.act] ? 1 : 0));   // what has a fix first
    const must=shown.filter(i=>i.kind==='must-have'), good=shown.filter(i=>i.kind!=='must-have'), fixable=shown.filter(i=>FIX[i.act] && !told[(i.ids||[])[0]]).length;   // not what it already tried and left to the designer
    const row=i=>{ const k=shown.indexOf(i), ids=(i.ids||[]).filter(Boolean);
      return `<div class="ck-i ${i.kind==='must-have' ? 'm' : 'g'}"><div class="ck-t"><b>${esc(i.title)}</b><span>${esc(i.where||'')}</span></div>
        <div class="ck-w">${esc(i.what)}</div>${told[ids[0]] ? `<div class="ck-u">Needs you: ${esc(told[ids[0]].replace(/^[^:]*: /, ''))}.</div>` : ''}
        <div class="ck-b">${ids.length ? `<button data-ck="show" data-k="${k}">Show</button>` : ''}${lk ? `<span class="ck-f">${esc(i.fix||'')}</span>`
          : told[ids[0]] && !keep[ids[0]] ? `<button class="dl" data-ck="del" data-k="${k}">Delete the ${esc(short(byId(ids[0])||{ hasName:()=>false, getAttr:()=>'' }))}</button>` : told[ids[0]] ? ''
          : FIX[i.act] ? `<button class="fx" data-ck="fix" data-k="${k}">${esc(FIX[i.act].label)}</button>` : `<span class="ck-f">${esc(i.fix||'')}</span>`}</div></div>`; };
    const n=window.SCRules && SCRules.all ? SCRules.all().filter(x=>!x.lens).length : 0;
    p.innerHTML=`<div class="ck-h"><b>Design check</b>${must.length ? `<span class="ck-n m">${must.length} to fix</span>` : ''}${good.length ? `<span class="ck-n g">${good.length} to look at</span>` : ''}
        ${fixable && !lk ? `<button class="fx" data-ck="all">Fix ${fixable>1 ? `all ${fixable}` : 'it'}</button>` : ''}${window.SCQuality && SCQuality.available() ? `<button data-ck="qc" title="The quality checker: every rule and DQC check, where each miss is, why, and how to correct it">Quality checker</button>` : ''}<button class="ck-x" data-ck="close" title="Close">&times;</button></div>
      ${r.error ? `<div class="ck-ok">The check could not run: ${esc(r.error)}</div>` : !shown.length ? `<div class="ck-ok">Nothing to fix: the design passes the ${n} rules checked.</div>` : ''}
      ${lk && shown.length ? `<div class="ck-ok">The quotation is locked: unlock it to fix these.</div>` : ''}
      ${must.length ? `<div class="ck-g">Must fix</div>${must.map(row).join('')}` : ''}${good.length ? `<div class="ck-g">To look at</div>${good.map(row).join('')}` : ''}
      ${(window.SPACE_NOTES||[]).length ? `<details style="margin-top:10px"><summary class="ck-g" style="cursor:pointer">How the first design was planned · ${SPACE_NOTES.length} notes</summary>${SPACE_NOTES.map(t=>`<div class="ck-w" style="padding:3px 0;border-top:1px solid #eef0f4">${esc(t)}</div>`).join('')}</details>` : ''}`;   // the Space plan notes, moved here from the right panel (PD, 14 Dec 2026)
  }
  function onClick(e){
    const b=e.target.closest('[data-ck]'); if(!b) return; const what=b.getAttribute('data-ck'), i=shown[+b.getAttribute('data-k')];
    if(what==='close'){ document.getElementById('scCheckPanel').remove(); return; }
    if(what==='all'){ fixAll(); paint(); return; }
    if(what==='qc'){ document.getElementById('scCheckPanel').remove(); if(window.SCQuality) SCQuality.open(); return; }   // the quality checker (js/quality_agent.js, PD 12 Nov 2026)
    if(what==='fix' && i){ fix(i); paint(); return; }
    if(what==='del' && i){ if(!locked()){ const id=(i.ids||[])[0]; FIX.del.go(i); delete told[id]; after(); run(); } paint(); return; }
    if(what==='show' && i){ const n=(i.ids||[]).map(byId).find(Boolean); if(!n) return;
      if(typeof setView==='function' && document.getElementById('v3d') && document.getElementById('v3d').classList.contains('on')) setView('2d');
      if(typeof selectNode==='function') selectNode(n); }
  }

  /* ---------------- when it runs: after the first design and every change ---------------- */
  let T=null;
  function soon(ms){ if(headless()) return; clearTimeout(T); T=setTimeout(()=>{ if(busy()){ soon(1500); return; } run(); paint(); }, ms||1200); }
  const _sum=window.updateSummary; if(typeof _sum==='function') window.updateSummary=function(){ const r=_sum.apply(this, arguments); soon(); return r; };
  // a fresh design fixes itself once it is laid, its budget fitted (a timer after it) and its reveal done (js/reveal.js)
  let fixT=null; const firstSoon=ms=>{ clearTimeout(fixT); fixT=setTimeout(()=>{ if(!headless() && busy()){ firstSoon(800); return; } if(!locked()) firstFix(); }, ms||0); };
  let builtAt=0;
  const _build=window.buildDesign; if(typeof _build==='function') window.buildDesign=function(){ builtAt=Date.now(); const r=_build.apply(this, arguments); told={}; firstSoon(0); soon(2500); return r; };
  // the furniture's models load after the design is laid: the 3D rule is measured again once they have
  const _need=window.needModels; if(typeof _need==='function') window.needModels=function(){ const p=_need.apply(this, arguments); Promise.resolve(p).then(()=>soon(600)); return p; };
  if(typeof layer!=='undefined' && layer.on) layer.on('dragend.check transformend.check', ()=>soon());
  if(!headless() && typeof document!=='undefined'){ if(document.readyState==='loading') document.addEventListener('DOMContentLoaded', paint); else paint(); }

  window.SCCheck={ run, failing, fix, fixAll, firstFix, open:()=>{ if(!document.getElementById('scCheckPanel')) toggle(); }, last:()=>last, fixes:Object.keys(FIX), fixLabel:act=>FIX[act] ? FIX[act].label : null, told:id=>told[id]||null, _bedFine:bedFine };
})();
