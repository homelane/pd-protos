/* The kitchen as boxes and facades (PD, 6 Dec 2026: "once I click on the kitchen, the right side of the panel should
   basically enhance the kitchen options, like what's selected. Against each, I should be able to apply specific changes.
   The changes should always, in the new structures, be on the facade, not the structure itself").
   A kitchen unit is a box that does a job and a facade on it. The base boxes (a plain base, the sink's, the hob's) take
   the layouts homes chose on the standard box (the Base Unit Lab's: 1 shutter, 2 shutters, 3 drawers graduated ...). The
   pull-out, the cylinder, each corner, the tall (in three zones: base, middle, top), the pantry, the wall and the
   purifier's wall box are boxes of their own with their own facades (PD, 6 Dec 2026: "kept separate"). Every unit is in
   the kitchen's opening (Handle, G-profile, Gola), which the kitchen changes as one ("I should be able to apply that at a
   kitchen level"). data/kitchen_kit.js (engine/kitchen-kit.mjs) says which catalogue unit makes each.
   - SC_KITCHEN_FACADES(id): a unit's box, its facade and the box's other facades (js/unit_tools.js Replace offers only
     those, made to the space the unit stands in)
   - SC_KITCHEN_OPENING(id, grip): the same box and facade in another opening
   - the kitchen's panel: the opening for the whole kitchen; every unit by row, its box and its facade, changed in place
     for one unit or for every box of a kind at once. The box, its place, width, depth and height stay; the price follows.
   Without the kit (the deployed build, a catalogue it doesn't know) nothing changes. */
(function(){
  const KK=()=>window.SC_KITCHEN_KIT;
  const LAB=new Set(['base', 'sink', 'hob']);                       // the Base Unit Lab's box: its layouts carry no job
  const looksOf=job=>(KK().looks||[]).filter(l=>l.job ? l.job===job : LAB.has(job));
  const lookOf=(job, key)=>looksOf(job).find(l=>l.key===key) || {};
  const boxName=job=>((KK().boxes||{})[job]) || ({ base:'Base box', sink:'Sink box', hob:'Hob box' })[job] || 'Box';
  window.SC_KITCHEN_FACADES=function(id){
    const K=KK(); if(!K) return null; const me=K.items[id]; if(!me) return null;
    const [job, grip, look]=me, pre=`${job}::${grip}::`, L=lookOf(job, look);
    const others=looksOf(job).map(l=>({ look:l.key, label:l.label, zones:l.zones, id:K.pick[pre+l.key] })).filter(o=>o.id && o.look!==look && o.id!==id);
    return { job, grip, look, label:L.label || look, zones:L.zones, box:boxName(job), others };
  };
  // { id, label, exact }: the same box and facade in another opening; when that opening has no such facade (no glass
  // wall corner in G-profile), the nearest plain one it has (glass and aluminium frames dropped), said as such
  window.SC_KITCHEN_OPENING=function(id, grip){
    const K=KK(); if(!K) return null; const me=K.items[id]; if(!me) return null;
    const [job, , look]=me, at=key=>K.pick[`${job}::${grip}::${key}`];
    if(at(look)) return { id:at(look), label:lookOf(job, look).label || look, exact:true };
    const plain=t=>String(t||'').toLowerCase().replace(/aluminium |glass |, glass front| \(glass\)|, glass/g, '').replace(/ +/g, ' ').trim();
    const want=plain(lookOf(job, look).label), ls=looksOf(job).filter(l=>at(l.key));
    const l=ls.find(x=>plain(x.label)===want) || ls[0];
    return l ? { id:at(l.key), label:l.label, exact:false } : null;
  };
  const defOf=g=>MODULES[g.getAttr('modType')]||{};
  const isKitchen=r=>r && r.getAttr && r.getAttr('rtype')==='kitchen';
  const ROW={ Base:1, Tall:2, Wall:3 };
  const unitsOf=room=>layer.find('.modular').filter(g=>{ const h=(defOf(g)||{}).hl; return h && ROW[h.group] && roomOf(g)===room && !/Filler|Panel|^loft|Loft$/.test(h.role||''); })
    .sort((p,q)=>(ROW[defOf(p).hl.group]-ROW[defOf(q).hl.group]) || (((p.rotation()%360)+360)%360-((q.rotation()%360)+360)%360) || (p.x()+p.y())-(q.x()+q.y()));
  const mm=g=>Math.round((g.getAttr('wft')||defOf(g).wFt)*304.8);
  const toastIt=(h, ms)=>{ if(window.SCHomes && SCHomes.toast) SCHomes.toast(h, ms); };
  const esc=s=>String(s==null?'':s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/"/g,'&quot;');

  // the facade changed on one unit: the box's unit for that facade, made to the space it stands in (Replace's own swap),
  // at the height the old one stood at where the new one can be made that high (a wall row keeps its line)
  function swap(g, id){
    const T=window.SC_UNIT_TOOLS; if(!T) return { ok:false, why:'no unit tools' };
    const hft=g.getAttr('hft');
    const kf=SC_KITCHEN_FACADES(defOf(g).hl.id), pool=(T.alternates(g).list||[]);
    let a=pool.find(x=>x.id===id);
    if(!a && kf) a=(T.alternates(g, [{ id, label:kf.label }]).list||[]).find(x=>x.id===id);     // another opening: the same facade there
    if(!a) return { ok:false, why:'not a facade of this box' };
    if(a.fits===false) return { ok:false, why:String(a.fit||'no room for it').toLowerCase() };
    T.replace(g, a);
    const n=typeof selected!=='undefined' ? selected : null, d=n && n.getAttr && defOf(n);     // Replace selects the new unit
    if(n && d && hft && window.HL_SIZES && HL_SIZES(d, 'h')){ const want=Math.round(hft*304.8), s=HL_SNAP(d, 'h', want);
      if(s && Math.abs(s-want)<=25 && Math.abs(s-Math.round(n.getAttr('hft')*304.8))>1){ n.setAttr('hft', s/304.8); redrawModule(n); repriceModule(n); } }
    return { ok:true, delta:a.delta||0 };
  }
  // the unit card (js/unit_card.js) changes a unit's facade and opening with the same swap, and puts the kitchen back on
  // its lines after (without selecting the room, as the panel does)
  window.SC_KITCHEN_SWAP=(g, id)=>swap(g, id);
  window.SC_KITCHEN_SETTLE=function(room){ if(!room) return; const keep=typeof selected!=='undefined' ? selected : null;
    if(window.HL_LEVEL) try{ HL_LEVEL(room); }catch(e){}
    try{ HL_KITCHEN_LINES(room); }catch(e){ console.warn('[kitchen lines]', e); }
    if(keep && keep.getLayer && keep.getLayer() && typeof selectNode==='function' && selected!==keep) selectNode(keep); };
  // the kitchen's lines (PD, 6 Dec 2026, after a swap: "the wall units are still off, and they're moved down ... The tall
  // unit is also slightly protruding out as compared to the rest of the other units in the base and the side tall filler"):
  // - every wall unit hangs to the wall row's top line: the line the row's units the planner hung already keep (a wall
  //   filler, an untouched unit), else the catalogue's line for the kitchen's opening. A unit swapped in came in at the
  //   catalogue's own 1400 mm mount, under its neighbours and its loft
  // - every tall unit made to the base row's depth, its front in line with the base units' (SCUnitSize remakes the loft
  //   over it to its depth); one that can't be made that deep is said
  // { wall:[...], tall:[...], stuck:[...] }
  const isWallish=d=>d && d.d2==='hl' && d.hl && d.hl.room==='Kitchen' && (d.hl.group==='Wall' || /WallFiller$/.test(d.hl.role||''));
  // a kitchen's loft is a wall-unit box hung over the wall row, up to the ceiling (PD, 6 Dec 2026, boxLofts below): a kitchen
  // wall unit or wall filler hung at 1900 mm or over is a loft, never a wall unit hung down to the row's line
  const LOFT_AT=1900/304.8, highUp=g=>((defOf(g)||{}).mountFt||0)>=LOFT_AT;
  window.HL_KITCHEN_LOFT_BOX=g=>{ const d=g && defOf(g), h=d && d.hl; return !!(h && h.room==='Kitchen' && h.group==='Wall' && !d.closureOf && !/Filler$/.test(h.role||'') && (d.mountFt||0)>=LOFT_AT); };   // (a filler at a loft's height is a filler, not a loft)
  const topMm=g=>Math.round(((defOf(g).mountFt||0)+(g.getAttr('hft')||defOf(g).heightFt||0))*304.8);
  const mode0=xs=>{ const n={}; xs.forEach(x=>n[x]=(n[x]||0)+1); return Object.keys(n).sort((a,b)=>n[b]-n[a])[0] || null; };
  const mode=xs=>{ const n={}; xs.forEach(x=>n[x]=(n[x]||0)+1); const k=Object.keys(n).sort((a,b)=>n[b]-n[a] || b-a)[0]; return k==null ? null : +k; };
  let inLines=false;
  window.HL_KITCHEN_LINES=function(room){
    const out={ wall:[], tall:[], stuck:[] }; if(!room || typeof layer==='undefined' || inLines) return out;
    inLines=true; try{ return lines(room, out); } finally { inLines=false; } };
  function lines(room, out){
    const mods=layer.find('.modular').filter(g=>roomOf(g)===room);
    const walls=mods.filter(g=>isWallish(defOf(g)) && !highUp(g));
    const base=mods.filter(g=>{ const h=defOf(g).hl; return h && h.group==='Base' && h.counter_top==='kitchen'; });
    const gola=base.filter(g=>/^gola/.test(defOf(g).hl.role||'')).length > base.length/2;
    // the line: the row's units hung on it already, else the lofts over the row (each made to the top of the unit under
    // it: -t2110), else the tall units' tops (one top line, PD's kitchens), else the catalogue's for the opening
    const lofts=mods.map(g=>((g.getAttr('modType')||'').match(/^hl_lf_.*-d(\d+)-t(\d+)/)||[])).filter(m=>m.length && +m[1]<450).map(m=>+m[2]);
    const talls=mods.filter(g=>{ const h=defOf(g).hl; return h && h.group==='Tall' && h.room==='Kitchen'; }).map(topMm);
    const line=mode(walls.filter(g=>defOf(g).onLine).map(topMm)) || mode(lofts) || mode(talls) || (window.HL_TOP_LINE ? HL_TOP_LINE[gola ? 'gola' : 'handle'] : null);
    if(line && window.HL_LINE_MADE) walls.forEach(g=>{ const d=defOf(g), top=topMm(g); if(Math.abs(top-line)<=2) return;
      const hMm=Math.round((g.getAttr('hft')||d.heightFt)*304.8), id=HL_LINE_MADE(d.src||d.id, line-hMm);
      g.setAttr('modType', id); redrawModule(g); repriceModule(g); out.wall.push(`${d.hl.code} ${top} → ${line} mm`); });
    const bd=mode(base.filter(g=>!/Corner/.test(defOf(g).hl.role||'')).map(g=>Math.round((g.getAttr('dft')||defOf(g).depthFt)*304.8)));
    // the kitchen's opening, as most of its base units have it on the kit
    const grips=base.map(g=>((KK()||{}).items||{})[defOf(g).hl.id]).filter(Boolean).map(x=>x[1]), grip=mode0(grips);
    if(bd && window.SCUnitSize) mods.filter(g=>{ const h=defOf(g).hl; return h && h.group==='Tall' && h.room==='Kitchen'; }).forEach(g0=>{
      let g=g0; const d0=defOf(g0), now0=Math.round((g0.getAttr('dft')||d0.depthFt)*304.8); if(Math.abs(now0-bd)<=2) return;
      // a tall in another opening than the kitchen's (a Handle janitor pull-out left in a Gola kitchen): the kitchen's own first
      const me=((KK()||{}).items||{})[d0.hl.id], to=me && grip && me[1]!==grip && SC_KITCHEN_OPENING(d0.hl.id, grip);
      if(to && to.exact){ const r=swap(g0, to.id); if(r.ok && typeof selected!=='undefined' && selected){ g=selected; out.tall.push(`${d0.hl.code} to ${grip}`); } }
      const d=defOf(g), now=Math.round((g.getAttr('dft')||d.depthFt)*304.8); if(Math.abs(now-bd)<=2) return;
      const can=window.HL_SIZES && HL_SIZES(d, 'd') && HL_SNAP(d, 'd', bd)===bd;
      if(!can){ out.stuck.push(`${d.hl.code} is ${now} deep, made no shallower`); return; }
      SCUnitSize.size(g, 'd', bd); const after=Math.round(g.getAttr('dft')*304.8);
      if(after===bd) out.tall.push(`${d.hl.code} ${now} → ${bd} mm deep`); else out.stuck.push(`${d.hl.code} stays ${now} deep`); });
    merges(room, out); chimneyOpen(room, out); fillers(room, out); loftsTo(room, out);
    if(out.merge || out.fill || out.loft || out.loftGone || out.chimney) closeLofts(room);
    boxLofts(room, out); loftFillers(room, out); tallSide(room, out); hinges(room, out);          // lofts made wider or one: their closures on them, the top filler on their joints again
    return out;
  }
  // ---- along a run: where a unit stands on its wall (ft), and the units side by side with it
  const ax=g=>{ const r=g.rotation()*Math.PI/180; return { x:Math.cos(r), y:Math.sin(r) }; };
  const along=g=>{ const a=ax(g); return (g.x()*a.x+g.y()*a.y)/FT; }, across=g=>{ const a=ax(g); return (-g.x()*a.y+g.y()*a.x)/FT; };
  const ends=g=>{ const c=along(g), w=g.getAttr('wft')||defOf(g).wFt; return [c-w/2, c+w/2]; };
  const rotOf=g=>((Math.round(g.rotation())%360)+360)%360;
  const tier=g=>{ const d=defOf(g), m=d.mountFt||0; return m>=1900/304.8 ? 'loft' : m>2.5 ? 'wall' : 'base'; };   // a loft box a row of its own
  const sameRow=(p, q)=>rotOf(p)===rotOf(q) && tier(p)===tier(q) && Math.abs(across(p)-across(q))<1;
  const moveAlong=(g, dFt)=>{ const a=ax(g); g.position({ x:g.x()+a.x*dFt*FT, y:g.y()+a.y*dFt*FT }); };
  // two single-door units side by side made one two-door box (PD, 6 Dec 2026: "merging the two single boxes into one
  // two-shutter box wherever possible"; "Can't we put two boxes together ... to create more space inside"): along each
  // run, two plain single-door wall units touching, at one height and depth, whose widths together are a width the
  // two-door box of their kind is made at (W1S + W1S as W2S, 600 to 900 mm; Gola the same) become that box, on the line
  // they hung on, the lofts over them laid again as the wider loft it takes. The catalogue has no plain single-door base
  // box (its single doors are the sink's, the blind corners' and the pull-outs', each a box of its own), so only the
  // wall row merges.
  // (the run's side panels and its top filler stand as they were: its lofts still meet end to end)
  const SMALL=/^(k|gola)WallSmall$/;
  const twinOf=g=>{ const d=defOf(g), h=d.hl; if(!h || !SMALL.test(h.role||'') || !/1S\b/.test(h.code||'')) return null;
    const code=h.code.replace(/1S\b/, '2S'), role=h.role.replace(/Small$/, ''), id=(HL_ROLE[role]||[]).find(x=>MODULES[x] && MODULES[x].hl && MODULES[x].hl.code===code && !MODULES[x].closed);
    if(!id) return null; return d.onLine && window.HL_LINE_MADE ? HL_LINE_MADE(id, Math.round((d.mountFt||0)*304.8)) : id; };
  // the two-door box's single-door kind (W2S as W1S; Gola the same), on the line the unit hung on
  const singleOf=g=>{ const d=defOf(g), h=d.hl; if(!h || !/^(k|gola)Wall$/.test(h.role||'') || !/2S\b/.test(h.code||'')) return null;
    const code=h.code.replace(/2S\b/, '1S'), id=(HL_ROLE[h.role+'Small']||[]).find(x=>MODULES[x] && MODULES[x].hl && MODULES[x].hl.code===code && !MODULES[x].closed);
    if(!id) return null; return d.onLine && window.HL_LINE_MADE ? HL_LINE_MADE(id, Math.round((d.mountFt||0)*304.8)) : id; };
  // what takes need mm where a wall unit can't (at most cap): { id, k, mm }
  function nextUp(g, need, cap){
    const two=twinOf(g), one=!two && singleOf(g);
    const fit=(id, k)=>{ const r=MODULES[id] && window.HL_SIZES && HL_SIZES(MODULES[id], 'w'); if(!r) return null;
      const each=HL_SNAP(MODULES[id], 'w', need/k, 'up'); if(!each || each<r.min-0.5 || each>r.max+0.5 || each*k>cap+0.5) return null; return { id, k, mm:each*k }; };
    return (two && fit(two, 1)) || (one && fit(one, 2)) || null; }
  function merges(room, out){
    if(!window.SCUnitSize || !SCUnitSize.merge) return;
    const smalls=layer.find('.modular').filter(g=>roomOf(g)===room && twinOf(g)), pairs=[], used=new Set();
    const hOf=g=>Math.round((g.getAttr('hft')||defOf(g).heightFt)*304.8), dOf=g=>Math.round((g.getAttr('dft')||defOf(g).depthFt)*304.8);
    smalls.slice().sort((p, q)=>rotOf(p)-rotOf(q) || across(p)-across(q) || along(p)-along(q)).forEach(p=>{ if(used.has(p)) return;
      const q=smalls.filter(u=>u!==p && !used.has(u) && sameRow(u, p) && Math.abs(ends(u)[0]-ends(p)[1])<0.05)[0]; if(!q) return;
      if(Math.abs(hOf(p)-hOf(q))>2 || Math.abs(dOf(p)-dOf(q))>2 || Math.abs(topMm(p)-topMm(q))>2) return;
      const id=twinOf(p), sum=Math.round((ends(q)[1]-ends(p)[0])*304.8), r=MODULES[id] && window.HL_SIZES && HL_SIZES(MODULES[id], 'w');
      if(!r || sum<r.min-3 || sum>r.max+3) return;
      used.add(p); used.add(q); pairs.push([p, q, id, sum]); });
    pairs.forEach(([p, q, id, sum])=>{ const a=defOf(p).hl.code, b=defOf(q).hl.code, wa=mm(p), wb=mm(q);
      const m=SCUnitSize.merge(p, q, id); if(m){ (out.merge=out.merge||[]).push(`${a} ${wa} + ${b} ${wb} → ${defOf(m).hl.code} ${mm(m)}`); } });
  }
  // a filler no wider than the CID asks (PD, 6 Dec 2026: "Filler width is too much. It's 120 mm ... We should limit it to
  // 50 mm"; Floor Standing Kitchen CID: 50 mm at least, 100 beside a tall unit): a wider one is cut to it and the unit
  // beside it made wider by what it gave up (its loft follows it); where the unit can't grow (its steps, its range) the
  // filler keeps what is left
  // and never wider than 50 mm, beside a tall unit too (PD, 6 Dec 2026: "the fillers are too wide - it needs to be 50mm at
  // MAX"; SKU Creator's kitchenFillerMaxMm): the unit on either side takes the rest, the second where the first can't
  const MAXF=()=>(window.KITCHEN_RULES||{}).kitchenFillerMaxMm || 50;
  const LEAST=()=>Math.min((window.KITCHEN_RULES||{}).fillerLeastMm || 50, MAXF()), LEAST_TALL=()=>Math.min((window.KITCHEN_RULES||{}).fillerLeastTallMm || 100, MAXF());
  let avoidG=null;
  function fillers(room, out){
    if(!window.SCUnitSize) return;
    const mods=layer.find('.modular').filter(g=>roomOf(g)===room);
    const isFill=g=>{ const h=defOf(g).hl; return h && /Filler$/.test(h.role||'') && h.room==='Kitchen'; };
    const talls=mods.filter(g=>{ const h=defOf(g).hl; return h && h.group==='Tall'; });
    const isSide=g=>{ const d=defOf(g); return d.closureOf && /^loftSide/.test((d.hl||{}).role||''); };
    const put=(g, a, b)=>{ g.setAttr('wft', b-a); g.offsetX((b-a)*FT/2); moveAlong(g, (a+b)/2-along(g)); redrawModule(g); repriceModule(g); };
    mods.filter(isFill).forEach(f=>{
      const [fa, fb]=ends(f), wMm=Math.round((fb-fa)*304.8), defOf0=defOf(f);
      // the loft's side panel made to this filler, over it (js/hl_reveal.js loftClosures): it goes with the filler
      const over=mods.filter(g=>isSide(g) && rotOf(g)===rotOf(f) && Math.abs(across(g)-across(f))<2.5 && (e=>Math.min(e[1], fb)-Math.max(e[0], fa)>0.5*(e[1]-e[0]))(ends(g)));
      const byTall=talls.some(t=>rotOf(t)===rotOf(f) && Math.abs(across(t)-across(f))<2.5 && ends(t).some(e=>Math.abs(e-fa)<0.05 || Math.abs(e-fb)<0.05));
      const fw=((defOf(f).sizes||{}).w||{}), least=Math.max(byTall ? LEAST_TALL() : LEAST(), Math.min(fw.min||0, MAXF()));
      if(wMm<=MAXF()+0.5) return;
      // the units beside it on its run (catalogue units made to measure, not another filler), the wider first
      const ns=mods.filter(u=>u!==f && !isFill(u) && sameRow(u, f) && defOf(u).hl && window.HL_SIZES && HL_SIZES(defOf(u), 'w') && ends(u).some(e=>Math.abs(e-fa)<0.05 || Math.abs(e-fb)<0.05))
        .sort((p, q)=>{ const fx=g=>window.SC_SIZE_RULE && SC_SIZE_RULE(g.getAttr('modType')).fixed ? 1 : 0; return (p===avoidG)-(q===avoidG) || fx(p)-fx(q) || mm(q)-mm(p); });   // a shutter unit first; the unit a person just sized last (refill below)
      const grown=[];
      ns.forEach(n=>{ const [ga, gb]=ends(f), w=Math.round((gb-ga)*304.8); if(w<=least+5) return;
        const plus=Math.abs(ends(n)[0]-gb)<0.05;                        // n stands past the filler's far end
        if(!plus && Math.abs(ends(n)[1]-ga)>=0.05) return;
        const nw0=mm(n), tiny=0.5/304.8;
        // the filler drawn in to a sliver at its far side while n widens (n's reach stops at whatever stands beside it),
        // then made to what is left between n and that side: its least, or what n couldn't take
        put(f, plus ? ga : gb-tiny, plus ? ga+tiny : gb); over.forEach(g=>put(g, plus ? ga : gb-tiny, plus ? ga+tiny : gb));   // (its side panel too: it stood in n's way)
        // n made into the filler's space (free: the filler stood there), on its steps rounded so the filler comes out at
        // its least or under, within n's range (its reach test stops short of what stands beside it, the sliver too)
        const need=nw0+(w-least), r=HL_SIZES(defOf(n), 'w'), [oa, ob]=ends(n), code0=defOf(n).hl.code;
        // n at its widest: the next kind up takes the width (a single door as the two-door box, a two-door box as two
        // single doors hinged as a pair), so the filler still comes out at 50 mm
        const up=need>r.max+0.5 && !(window.SC_SIZE_RULE && SC_SIZE_RULE(n.getAttr('modType')).fixed) && nextUp(n, need, nw0+w-1);
        if(up && SCUnitSize.remake){ const tot=up.mm/304.8, ms=SCUnitSize.remake(n, up.id, up.k, (plus ? ob-tot : oa)*FT, (plus ? ob : oa+tot)*FT);
          if(ms.length){ const e=ms.map(ends), lo=Math.min(...e.map(x=>x[0])), hi=Math.max(...e.map(x=>x[1])); put(f, plus ? ga : hi, plus ? lo : gb);
            grown.push(`${code0} ${nw0} → ${ms.map(m=>defOf(m).hl.code+' '+mm(m)).join(' + ')}`); return; } }
        // a drawer, pull-out or basket unit only to one of its standard widths (js/hl_reveal.js SC_SIZE_RULE; PD, 11 Dec
        // 2026: standard sizes for the dearer units), the filler left between its least and 50 mm; else it stays as it is
        const rule=window.SC_SIZE_RULE && SC_SIZE_RULE(n.getAttr('modType'));
        const want=rule && rule.fixed ? (rule.std.filter(x=>x>nw0 && w-(x-nw0)>=least-0.5 && w-(x-nw0)<=MAXF()+0.5).sort((p, q)=>q-p)[0] || nw0) : HL_SNAP(defOf(n), 'w', need, 'up'), cap=Math.min(want||nw0, nw0+w-1)/304.8;
        if(cap*304.8>nw0+0.5) SCUnitSize.span(n, (plus ? ob-cap : oa)*FT, (plus ? ob : oa+cap)*FT);
        const [na, nb]=ends(n); put(f, plus ? ga : nb, plus ? na : gb);
        if(mm(n)!==nw0) grown.push(`${code0} ${nw0} → ${mm(n)}`); });
      // a few mm over with nothing beside it to grow (by the chimney's gap, a hob unit, a wall): within the fitting
      // tolerance (fillerMinMm) the filler is cut to 50 mm on the side that meets something, the gap left at the wall
      { const [ha, hb]=ends(f), over0=Math.round((hb-ha)*304.8)-MAXF(), tolMm=(window.KITCHEN_RULES||{}).fillerMinMm || 25;
        if(over0>0.5 && over0<=tolMm){ const vs=g=>{ const m=(defOf(g).mountFt||0); return [m, m+(g.getAttr('hft')||defOf(g).heightFt||0)]; }, fv=vs(f);
          const meets=e=>layer.find('.modular').some(g=>g!==f && !defOf(g).closureOf && rotOf(g)===rotOf(f) && Math.abs(across(g)-across(f))<2.5
            && Math.min(vs(g)[1], fv[1])-Math.max(vs(g)[0], fv[0])>0.1 && ends(g).some(x=>Math.abs(x-e)<0.05));
          const lo=meets(ha), hi=meets(hb), keepLo=lo || !hi, M=MAXF()/304.8;
          put(f, keepLo ? ha : hb-M, keepLo ? ha+M : hb); grown.push(`${over0} mm left at the wall as fitting tolerance`); } }
      { const [ga2, gb2]=ends(f); over.forEach(g=>put(g, ga2, gb2)); }
      // a filler the units took all of (under 3 mm left): it goes, with its side panel, rather than stand as a sliver
      if(mm(f)<3){ over.forEach(g=>g.destroy()); f.destroy(); out.fill=(out.fill||[]); out.fill.push(`${defOf0.hl.code} ${wMm} → none, ${grown.join(', ')}`); return; }
      const fNow=mm(f); if(fNow>=wMm-1) return;                         // (nothing given up: said nothing)
      out.fill=(out.fill||[]); out.fill.push(`${defOf(f).hl.code} ${wMm} → ${fNow} mm, ${grown.join(', ')}`);
      if(fNow>MAXF()+5) out.stuck.push(`${defOf(f).hl.code} stays ${fNow} mm: the units beside it are made no wider`);
    });
  }
  // every loft made to the box under it (PD, 6 Dec 2026: "The loft is fixed size which should not be the case"): on each
  // wall, a wall unit's or tall unit's loft is its width and stands on its joints (HL_LOFTS: one loft, or equal ones in
  // line with its doors); a box narrower than its loft is made (a 150 mm pull-out) shares its neighbour's. Lofts over a
  // box laid otherwise (two boxes under one loft, a loft short of its box, one past it) are laid again from the one there;
  // a loft at the row's line past the last box (over nothing) goes. Lofts off the line (over the chimney or the fridge)
  // and a box with no loft are left as they are; the side panels and top filler are made again to the lofts after
  function loftsTo(room, out){
    if(!window.HL_LOFTS || !window.SCUnitSize || !SCUnitSize.loftsOver) return;
    const role=g=>(defOf(g).hl||{}).role||'', mods=()=>layer.find('.modular').filter(g=>roomOf(g)===room), tol=3/304.8;
    const isLoft=g=>{ const d=defOf(g); return (d.toWidth && !d.closureOf && /^loft|Loft$/.test(role(g))) || HL_KITCHEN_LOFT_BOX(g); };
    const isBox=g=>{ const d=defOf(g), h=d.hl; return h && h.room==='Kitchen' && /^(Wall|Tall)$/.test(h.group||'') && !/Filler|Panel|^loft|Loft$/.test(h.role||'') && !d.closureOf && !HL_KITCHEN_LOFT_BOX(g); };
    const onWall=(p, q)=>rotOf(p)===rotOf(q) && Math.abs(across(p)-across(q))<2.5;
    const lap=(p, q)=>Math.min(ends(p)[1], ends(q)[1])-Math.max(ends(p)[0], ends(q)[0]);
    const bottom=l=>Math.round((defOf(l).mountFt||0)*304.8);
    const all=mods(), boxes=all.filter(isBox), lofts=all.filter(isLoft);
    // a box of any wall under most of it on the plan (a corner wall unit's return carries a loft on the next wall)
    const rect=g=>g.getClientRect({ relativeTo:layer });
    const onPlan=l=>{ const r=rect(l); return boxes.some(b=>{ const q=rect(b), ox=Math.min(r.x+r.width, q.x+q.width)-Math.max(r.x, q.x), oy=Math.min(r.y+r.height, q.y+q.height)-Math.max(r.y, q.y);
      return ox>0 && oy>0 && ox*oy>=0.5*r.width*r.height; }); };
    const kill=new Set(), lay=[], gone=[];
    const walls=[]; boxes.forEach(b=>{ let w=walls.find(x=>onWall(x[0], b)); if(!w) walls.push(w=[]); w.push(b); });
    walls.forEach(W=>{
      W.sort((p, q)=>ends(p)[0]-ends(q)[0]);
      const on=lofts.filter(l=>onWall(l, W[0]) && W.some(b=>Math.abs(topMm(b)-bottom(l))<=30));   // the lofts on the row's line
      if(!on.length) return;
      // the boxes a loft is laid over: each its own, a narrow one with the box it touches
      const groups=[]; W.forEach(b=>{ const k=HL_LOFTS(b.getAttr('modType'), mm(b), {})[0], min=k && MODULES[k.id] && ((MODULES[k.id].sizes||{}).w||{}).min || 0;
        const q=groups[groups.length-1], touch=q && Math.abs(ends(q[q.length-1])[1]-ends(b)[0])<0.05 && Math.abs(topMm(q[q.length-1])-topMm(b))<=30;
        const thin=mm(b)<min-1; if(touch && (thin || q.narrow)){ q.push(b); q.narrow=false; } else { const g=[b]; g.narrow=thin; groups.push(g); } });
      const spanOf=G=>[ends(G[0])[0], ends(G[G.length-1])[1]];
      const over=G=>{ const [a, b]=spanOf(G); return on.filter(l=>Math.min(ends(l)[1], b)-Math.max(ends(l)[0], a)>20/304.8); };
      const bad=new Set(groups.filter(G=>{ const ls=over(G); if(!ls.length) return false; const [a, b]=spanOf(G);
        if(ls.some(l=>ends(l)[0]<a-tol || ends(l)[1]>b+tol)) return true;
        const want=HL_LOFTS(G.slice().sort((p, q)=>mm(q)-mm(p))[0].getAttr('modType'), Math.round((b-a)*304.8), { depthFt:defOf(ls[0]).depthFt, topFt:defOf(ls[0]).mountFt||0, heightFt:ls[0].getAttr('hft')||defOf(ls[0]).heightFt });
        const cov=ls.reduce((t, l)=>t+(ends(l)[1]-ends(l)[0]), 0);
        return Math.abs(cov-(b-a))>tol || want.length!==ls.length; }));
      for(let more=true; more;){ more=false; groups.forEach(G=>{ if(bad.has(G)) return; if(over(G).some(l=>[...bad].some(B=>over(B).includes(l)))){ bad.add(G); more=true; } }); }
      bad.forEach(G=>{ const ls=over(G), [a, b]=spanOf(G), below=G.slice().sort((p, q)=>mm(q)-mm(p))[0];
        lay.push([below, ls[0], a, b, G.map(x=>defOf(x).hl.code).join('+')]); ls.forEach(l=>kill.add(l)); });
      // a loft on the line past the row's last box, over nothing
      const lo=ends(W[0])[0], hi=ends(W[W.length-1])[1];
      on.filter(l=>!kill.has(l) && !W.some(b=>lap(l, b)>20/304.8) && (ends(l)[1]<=lo+tol || ends(l)[0]>=hi-tol) && !onPlan(l)).forEach(l=>{ kill.add(l); gone.push(`${defOf(l).hl.code} ${mm(l)} over nothing`); });
    });
    // a loft on the kitchen's line on a wall with no box at all, with nothing under it on the plan
    const line=mode(boxes.map(topMm));
    if(line) lofts.filter(l=>!kill.has(l) && !boxes.some(b=>onWall(b, l)) && Math.abs(bottom(l)-line)<=30 && !onPlan(l)).forEach(l=>{ kill.add(l); gone.push(`${defOf(l).hl.code} ${mm(l)} over nothing`); });
    if(!kill.size) return;
    const laid=[]; lay.forEach(([below, tpl, a, b, codes])=>{ const was=[...kill].filter(l=>onWall(l, tpl) && Math.min(ends(l)[1], b)-Math.max(ends(l)[0], a)>20/304.8).map(l=>mm(l));
      const made=SCUnitSize.loftsOver(below, tpl, a*FT, b*FT); if(made.length) laid.push(`${codes} ${Math.round((b-a)*304.8)}: ${was.join('+')} → ${made.map(mm).join('+')}`); });
    // a closure of a loft laid again keeps its place; one over a box now under a loft goes (a side panel there closed a loft short of its box)
    kill.forEach(l=>l.destroy());
    const now=mods(), boxed=now.filter(isBox), left=now.filter(isLoft);
    // the closures of a loft taken out, on a wall left with no loft: they go with it
    now.filter(g=>defOf(g).closureOf && !left.some(l=>onWall(l, g))).forEach(g=>g.destroy());
    mods().filter(g=>defOf(g).closureOf && /^loftSide/.test(role(g)) && boxed.some(b=>onWall(b, g) && lap(b, g)>20/304.8 && Math.abs(topMm(b)-Math.round((defOf(g).mountFt||0)*304.8))<=30)).forEach(g=>{ gone.push(`${defOf(g).hl.code} over a box`); g.destroy(); });
    if(laid.length) out.loft=laid; if(gone.length) out.loftGone=gone;
  }
  // the chimney left open (PD, 6 Dec 2026: "the chimney should be left completely open. That's what a lot of modern homes
  // do"; "Fix the chimney gap filler too"): over the hob, between the wall units either side of it (or the side wall), no
  // loft, no loft base, no top filler and no wall filler; the lofts beside it get their side panels at the open ends
  function chimneyOpen(room, out){
    const mods=layer.find('.modular').filter(g=>roomOf(g)===room), role=g=>(defOf(g).hl||{}).role||'';
    const chims=mods.filter(g=>defOf(g).d2==='chimney'); if(!chims.length) return;
    const isLoft=g=>{ const d=defOf(g); return d.toWidth && !d.closureOf && /^loft|Loft$/.test(role(g)); };
    const isBox=g=>{ const h=defOf(g).hl; return h && h.room==='Kitchen' && /^(Wall|Tall)$/.test(h.group||'') && !/Filler|Panel|^loft|Loft$/.test(h.role||'') && !defOf(g).closureOf; };
    const isWallFill=g=>{ const d=defOf(g); return /Filler$/.test(role(g)) && !/TopFiller/.test(role(g)) && (d.mountFt||0)>2.5; };
    const gone=[];
    chims.forEach(c=>{ const cc=along(c), on=g=>rotOf(g)===rotOf(c) && Math.abs(across(g)-across(c))<2.5;
      const boxes=mods.filter(g=>isBox(g) && on(g)), lo=Math.max(-Infinity, ...boxes.map(g=>ends(g)[1]).filter(b=>b<=cc+0.05)), hi=Math.min(Infinity, ...boxes.map(g=>ends(g)[0]).filter(a=>a>=cc-0.05));
      const inGap=g=>{ const [a, b]=ends(g); return a>=lo-0.05 && b<=hi+0.05; };
      mods.filter(g=>on(g) && g.getAttr && (isLoft(g) || isWallFill(g)) && inGap(g)).forEach(g=>{ gone.push(`${defOf(g).hl.code} ${mm(g)}`); g.destroy(); }); });
    if(gone.length) out.chimney=gone;
  }
  // a kitchen's loft closures laid again from its lofts as they stand (js/hl_reveal.js loftClosures: a side panel at each
  // open end, over a filler where one stands there; a base under a loft with no unit below; the top filler on the lofts'
  // joints): after lofts were made wider, merged, laid again or taken off the chimney. Without it, made again in place
  // each kitchen loft the same cabinetry as the wall unit under it (PD, 6 Dec 2026: "why is the loft not following the same
  // structure as the wall unit? Same cabinetry with the doors in a similar manner, right to the top, with minimum filler";
  // "why we can not just get rid of these whole 118 mm ... fillers"): the catalogue's frame-and-shutter loft (its shutters
  // 100 mm under its top, a top filler over them, a 118 mm side panel at each open end) laid again as the wall-unit box of
  // its doors (a one-door loft a W1S, a two-door one a W2S; G-profile's under a Gola kitchen's wall row), at its width,
  // from the wall row's top to the loft's top (the ceiling), closed at an open end by its own visible side as a wall unit
  // is (priced by HL_SIDES); its doors hinged as the row's below (hinges, after). Where the box isn't made that low (450 mm
  // at least) the frame loft stays. Its top filler, side panels and base go: a box needs none
  function boxLofts(room, out){
    if(!window.HL_LINE_MADE || !window.SCUnitSize || !SCUnitSize.remake) return;
    const R=window.HL_ROLE||{}, role=g=>(defOf(g).hl||{}).role||'', mods=()=>layer.find('.modular').filter(g=>roomOf(g)===room);
    const frame=g=>{ const d=defOf(g); return d && d.toWidth && !d.closureOf && /^loft/.test(role(g)) && !/^loft(Side|Base|TopFiller)/.test(role(g)); };
    const lofts=mods().filter(frame);
    const gola=mods().filter(g=>isWallish(defOf(g)) && !highUp(g) && !/Filler/.test(role(g))).some(g=>/^gola/.test(role(g)));
    const src=k=>(R[k]||[]).find(x=>MODULES[x] && !MODULES[x].src);
    // the deep loft over tall units: on the V3 catalogue V3's own tall loft (W1, as deep as the tall units), never the old
    // catalogue's wardrobe loft (PD, 12 Dec 2026: the old catalogue sunset); else the wardrobe loft as before
    const deepSrc=()=>(window.SCV3_SUNSET && (src('loftTall2') || src('loftTall1'))) || src('wardrobeLoft');
    const made=[];
    // the wall boxes under a loft (their tops on its bottom), and a loft over an L corner wall unit made the corner's own L
    // box on its span (PD, 11 Dec 2026: "the loft is running straight onto the wall, but there's not an L. It should be
    // covering the exact same space as the wall unit below it")
    const lapF=(p, q)=>Math.min(ends(p)[1], ends(q)[1])-Math.max(ends(p)[0], ends(q)[0]), sameWall=(p, q)=>rotOf(p)===rotOf(q) && Math.abs(across(p)-across(q))<2.5;
    const under=(l, m0)=>mods().filter(g=>{ const h=defOf(g).hl; return g!==l && h && /^(Wall|Tall)$/.test(h.group||'') && !defOf(g).closureOf && !HL_KITCHEN_LOFT_BOX(g) && !/Filler|Panel|^loft/.test(h.role||'') && Math.abs(topMm(g)-m0)<=30; });
    function cornerLoft(l, m0, top, boxes){
      const d=defOf(l), corner=boxes.find(b=>sameWall(b, l) && /WallCorner/.test(role(b)) && lapF(b, l)>=0.5*(ends(l)[1]-ends(l)[0])); if(!corner) return false;
      // the corner's L in its plain box, never its glass or open one: a loft takes plain doors gripped from below
      const cd=defOf(corner), cb=src(gola ? 'golaWallCorner' : 'kWallCorner') || cd.src || cd.id, chs=(MODULES[cb] && MODULES[cb].sizes||{}).h||{}, cst=chs.step||5;
      let ch=Math.floor((top-m0)/cst)*cst; if(chs.max) ch=Math.min(ch, chs.max); if(chs.min && ch<chs.min) return false;
      const cid=HL_LINE_MADE(cb, m0); if(!cid || !MODULES[cid]) return false;
      const [ca, cz]=ends(corner), g=SCUnitSize.remake(l, cid, 1, ca*FT, cz*FT)[0]; if(!g) return false;
      g.setAttr('hft', ch/304.8); if(corner.getAttr('finish')) g.setAttr('finish', corner.getAttr('finish')); redrawModule(g); repriceModule(g);
      // a loft on the next wall over the corner's return goes: the L covers it
      const R0=g.getClientRect({ relativeTo:layer }), ov=q=>{ const r=q.getClientRect({ relativeTo:layer }), ox=Math.min(r.x+r.width, R0.x+R0.width)-Math.max(r.x, R0.x), oy=Math.min(r.y+r.height, R0.y+R0.height)-Math.max(r.y, R0.y); return ox>0 && oy>0 ? ox*oy/(r.width*r.height) : 0; };
      mods().filter(q=>q!==g && !sameWall(q, g) && (HL_KITCHEN_LOFT_BOX(q) || frame(q)) && Math.abs(Math.round((defOf(q).mountFt||0)*304.8)-m0)<=30 && ov(q)>0.5).forEach(q=>{ made.push(`${(defOf(q).hl||{}).code} ${mm(q)} over the corner's return taken out`); q.destroy(); });
      made.push(`${(d.hl||{}).code} ${Math.round((cz-ca)*304.8)} → ${cd.hl.code} x ${ch} (an L over the corner)`); return true;
    }
    // a loft already a box, straight over an L corner: the corner's L
    mods().filter(g=>HL_KITCHEN_LOFT_BOX(g) && !/WallCorner/.test(role(g))).forEach(l=>{ const m0=Math.round((defOf(l).mountFt||0)*304.8);
      cornerLoft(l, m0, m0+Math.round((l.getAttr('hft')||defOf(l).heightFt)*304.8), under(l, m0)); });
    lofts.forEach(l=>{ if(!l.getLayer || !l.getLayer()) return; const d=defOf(l), two=/2$/.test(role(l).replace(/Tall/, '')) || /-2S/.test((d.hl||{}).code||''), base=src(gola ? (two ? 'golaWall' : 'golaWallSmall') : (two ? 'kWall' : 'kWallSmall'));
      if(!base) return; const m0=Math.round((d.mountFt||0)*304.8), top=m0+Math.round((l.getAttr('hft')||d.heightFt)*304.8);
      const boxes=under(l, m0);
      if(cornerLoft(l, m0, top, boxes)) return;
      // a box takes the place its frame loft left for a side panel at an open end, where a wall box is under that place
      // (PD, 11 Dec 2026: the loft "just smaller in size for no rhyme or reason": 118 mm short of the unit under it)
      let [la, lb]=ends(l);
      const panels=mods().filter(g=>defOf(g).closureOf && /^loftSide/.test(role(g)) && sameWall(g, l));
      panels.forEach(p=>{ const [pa, pb]=ends(p), over=boxes.some(b=>sameWall(b, p) && lapF(b, p)>15/304.8);
        if(!over) return; if(Math.abs(pb-la)<0.05) la=pa; else if(Math.abs(pa-lb)<0.05) lb=pb; });
      // a loft deeper than a wall box is made (over the tall units, 603 mm) is the deep loft box, as deep as they are
      // (PD, 11 Dec 2026: "The loft over the tall unit is also off": made a 371 mm wall box, it stood 230 mm back from them)
      const tallsUnder=boxes.filter(b=>(defOf(b).hl||{}).group==='Tall' && sameWall(b, l) && lapF(b, l)>=0.5*(ends(l)[1]-ends(l)[0]));
      const deepMm=Math.max(Math.round((d.depthFt||0)*304.8), ...tallsUnder.map(t=>Math.round((t.getAttr('dft')||defOf(t).depthFt||0)*304.8))), wsrc=deepSrc(), deep=!!wsrc && deepMm>(((MODULES[base].sizes||{}).d||{}).max || MODULES[base].depthFt*304.8)+20;
      const B=deep ? wsrc : base;
      const hs=(MODULES[B].sizes||{}).h||{}, st=hs.step||5;
      let h=Math.floor((top-m0)/st)*st; if(hs.max) h=Math.min(h, hs.max); if(hs.min && h<hs.min) return;
      const ws=(MODULES[B].sizes||{}).w||{};
      if(ws.max && (lb-la)*304.8>ws.max+0.5){ [la, lb]=ends(l); }
      const w=Math.round((lb-la)*304.8);
      // narrower than any wall box is made (a corner unit's return, 279 mm): it goes rather than keep a frame loft and its
      // 118 mm panel for so little
      if(ws.min && w<ws.min-0.5){ l.destroy(); made.push(`${(d.hl||{}).code} ${w} taken out (no box is made that narrow)`); return; }
      if(ws.max && w>ws.max+0.5) return;
      const id=deep ? (window.HL_LOFT_MADE ? HL_LOFT_MADE(wsrc, deepMm, m0, h) : null) : HL_LINE_MADE(base, m0); if(!id || !MODULES[id]) return;
      const g=SCUnitSize.remake(l, id, 1, la*FT, lb*FT)[0]; if(!g) return;
      g.setAttr('hft', h/304.8); redrawModule(g); repriceModule(g); made.push(`${(d.hl||{}).code} ${w} → ${MODULES[B].hl.code} ${w} x ${h}${deep ? ` x ${deepMm} deep` : ''}`); });
    // a loft already a wall box over the tall units, shallower than they are: the deep loft box, as deep as they are
    { const wsrc=deepSrc(); if(wsrc) mods().filter(g=>HL_KITCHEN_LOFT_BOX(g) && !/WallCorner/.test(role(g))).forEach(l=>{ const m0=Math.round((defOf(l).mountFt||0)*304.8);
      const talls=mods().filter(t=>(defOf(t).hl||{}).group==='Tall' && sameWall(t, l) && Math.abs(topMm(t)-m0)<=30 && lapF(t, l)>=0.5*(ends(l)[1]-ends(l)[0]));
      if(!talls.length) return; const dMm=Math.max(...talls.map(t=>Math.round((t.getAttr('dft')||defOf(t).depthFt||0)*304.8))), have=Math.round((l.getAttr('dft')||defOf(l).depthFt||0)*304.8);
      if(dMm-have<50) return; const h=Math.round((l.getAttr('hft')||defOf(l).heightFt)*304.8), ws=(MODULES[wsrc].sizes||{}).w||{}, [la, lb]=ends(l), w=Math.round((lb-la)*304.8);
      if((ws.min && w<ws.min-0.5) || (ws.max && w>ws.max+0.5)) return;
      const id=window.HL_LOFT_MADE && HL_LOFT_MADE(wsrc, dMm, m0, h); if(!id || !MODULES[id]) return;
      const fin=l.getAttr('finish'), g=SCUnitSize.remake(l, id, 1, la*FT, lb*FT)[0]; if(!g) return;
      g.setAttr('hft', h/304.8); if(fin) g.setAttr('finish', fin); redrawModule(g); repriceModule(g);
      made.push(`${(defOf(g).hl||{}).code} ${w} x ${h} x ${dMm} deep over the tall units (was ${have} deep)`); }); }
    if(!made.length) return;
    // a box needs no loft closures: those of the lofts now boxes go (a frame loft left keeps its own)
    const left=mods().filter(frame), near=(p, q)=>rotOf(p)===rotOf(q) && Math.abs(across(p)-across(q))<2.5 && Math.min(ends(p)[1], ends(q)[1])-Math.max(ends(p)[0], ends(q)[0])>-0.5;
    mods().filter(g=>defOf(g).closureOf && /^loft(Side|Base|TopFiller)/.test(role(g)) && !left.some(l=>near(l, g))).forEach(g=>g.destroy());
    if(window.HL_SIDES) HL_SIDES('edit', room);                       // each box's own visible side at an open end, priced as a wall unit's
    // the design's notes counted the side panels and top fillers these lofts had: said again as the home now stands
    if(window.SpaceRules && SpaceRules.notes && SpaceRules.setNotes){ const all=layer.find('.modular'), n=re=>all.filter(g=>defOf(g).closureOf && re.test(role(g))).length;
      const sides=n(/^loftSide/), tops=n(/^loftTopFiller/), kept=SpaceRules.notes().filter(t=>!/^Lofts: \d+ loft (side panels?|top fillers?) /.test(t) && !/^Kitchen: each loft the wall unit's box/.test(t));
      if(sides) kept.push(`Lofts: ${sides} loft side panel${sides>1?'s':''} close the open ends of the loft runs, up to the ceiling (Loft CID).`);
      if(tops) kept.push(`Lofts: ${tops} loft top filler${tops>1?'s':''} close the space from the shutters to the ceiling (Loft CID: filler space).`);
      kept.push(`Kitchen: each loft the wall unit's box under it, its doors as below, up to the ceiling, gripped from below, its sides its own (no loft side panels or top filler).`);
      SpaceRules.setNotes(kept); }
    out.loftBox=made;
  }
  // the loft row follows the wall row, filler for filler (PD, 12 Dec 2026: "in the loft, there is no filler, while it is
  // there in the wall unit. Need to correct this rule"): a wall filler with a loft box beside it over the wall row gets a
  // filler of its own over it, at the loft's height and as tall as that loft, so the loft row stands as closed as the row
  // under it. A box needs no side panels (js/kitchen_kit.js boxLofts), so before this nothing stood over the wall filler:
  // the wall and the ceiling showed between the lofts.
  function loftFillers(room, out){
    if(!window.HL_LINE_MADE || typeof placeModAt!=='function' || !window.SCUnitSize || !SCUnitSize.remake) return;
    const mods=()=>layer.find('.modular').filter(g=>roomOf(g)===room), role=g=>(defOf(g).hl||{}).role||'';
    const mount=g=>Math.round((defOf(g).mountFt||0)*304.8), wide=(g, q)=>Math.min(ends(g)[1], ends(q)[1])-Math.max(ends(g)[0], ends(q)[0]);
    const sameWall=(p, q)=>rotOf(p)===rotOf(q) && Math.abs(across(p)-across(q))<2.5, near=0.05;
    const made=[];
    mods().filter(f=>/WallFiller$/.test(role(f)) && !defOf(f).closureOf && tier(f)==='wall').forEach(f=>{
      const [fa, fb]=ends(f), top=topMm(f);
      // a loft box on the wall row's top, ending at the filler's side
      const loft=mods().find(l=>HL_KITCHEN_LOFT_BOX(l) && sameWall(l, f) && Math.abs(mount(l)-top)<=30 && (Math.abs(ends(l)[1]-fa)<near || Math.abs(ends(l)[0]-fb)<near));
      if(!loft) return;
      // nothing there already at the loft's height (a filler laid before, a loft made wider over it)
      if(mods().some(q=>q!==f && sameWall(q, f) && tier(q)==='loft' && wide(q, f)>near)) return;
      const d=defOf(f), src=d.src || String(f.getAttr('modType')).replace(/-m\d+$/, ''), id=HL_LINE_MADE(src, mount(loft)); if(!id || !MODULES[id]) return;
      const hMm=Math.round((loft.getAttr('hft')||defOf(loft).heightFt)*304.8), hs=(MODULES[id].sizes||{}).h||{};
      if((hs.max && hMm>hs.max+0.5) || (hs.min && hMm<hs.min-0.5)) return;   // the filler isn't made that tall: left as it is
      const r=f.getClientRect({ relativeTo:layer }), side=typeof modSide==='function' ? modSide(f) : 'T';
      const c=side==='T' || side==='B' ? r.x+r.width/2-room.x() : r.y+r.height/2-room.y();
      const g0=placeModAt(id, room, side, c); if(!g0) return;
      const g=SCUnitSize.remake(g0, id, 1, fa*FT, fb*FT)[0] || g0;
      g.setAttr('hft', hMm/304.8); ['finish', 'grade', 'brands'].forEach(k=>{ const v=f.getAttr(k)!=null ? f.getAttr(k) : loft.getAttr(k); if(v!=null) g.setAttr(k, v); });
      redrawModule(g); repriceModule(g);
      made.push(`${(d.hl||{}).code} ${Math.round((fb-fa)*304.8)} x ${hMm} over the wall filler`); });
    if(made.length) out.loftFill=made;
  }
  // around the tall units, the kitchen's own lines (PD, 12 Dec 2026: "the units around the tall unit, like an open shelf or
  // the loft, are following their own design and pattern without adherence to the rest of the space ... It has to start
  // and end where the tall unit ends ... why does it need this thick a filler at all"):
  // - the loft over the tall units as wide as they are, its own sides closing it: no loft side panel past its ends (the
  //   118 mm panel laid past an open end to keep a frame loft's width, js/hl_reveal.js loftClosures), in the tall units'
  //   finish, as each loft box is in the finish of the box under it
  // - an open wall shelf (beside the tall unit, js/hl_reveal.js) in the wall row's finish, and the row over the wall units
  //   carried on over it, a wall box as tall as the loft boxes either side, so the row doesn't stop at the shelf
  function tallSide(room, out){
    const mods=()=>layer.find('.modular').filter(g=>g.getLayer && g.getLayer() && roomOf(g)===room), role=g=>(defOf(g).hl||{}).role||'';
    const sameWall=(p, q)=>rotOf(p)===rotOf(q) && Math.abs(across(p)-across(q))<2.5, lap=(p, q)=>Math.min(ends(p)[1], ends(q)[1])-Math.max(ends(p)[0], ends(q)[0]);
    const mount=g=>Math.round((defOf(g).mountFt||0)*304.8), hMm=g=>Math.round((g.getAttr('hft')||defOf(g).heightFt||0)*304.8), near=0.05, done=[];
    const paint=(g, from)=>{ let ch=false; ['finish', 'grade'].forEach(k=>{ const v=from.getAttr(k); if(v!=null && g.getAttr(k)!==v){ g.setAttr(k, v); ch=true; } }); if(ch){ redrawModule(g); repriceModule(g); } return ch; };
    const isLoftish=g=>{ const d=defOf(g); return !d.closureOf && (HL_KITCHEN_LOFT_BOX(g) || (d.toWidth && /^loft|Loft$/.test(role(g)))); };
    mods().filter(isLoftish).forEach(l0=>{ let l=l0;
      const m0=mount(l), talls=mods().filter(t=>(defOf(t).hl||{}).group==='Tall' && sameWall(t, l) && Math.abs(topMm(t)-m0)<=30 && lap(t, l)>20/304.8);
      if(!talls.length) return;
      const a=Math.min(...talls.map(t=>ends(t)[0])), b=Math.max(...talls.map(t=>ends(t)[1])), [la, lb]=ends(l);
      // a side panel standing over the tall units, beside the loft (it was made short of them for it: 118 mm short of a
      // 616 mm tall unit, PD 12 Dec 2026 "It has to start and end where the tall unit ends"): it goes and the loft runs on
      // over its place, to the tall units' ends
      mods().filter(c=>defOf(c).closureOf && /^loftSide/.test(role(c)) && sameWall(c, l) && ends(c)[0]>=a-near && ends(c)[1]<=b+near).forEach(c=>{
        const [ca, cb]=ends(c), [xa, xb]=ends(l); if(!(Math.abs(cb-xa)<near || Math.abs(ca-xb)<near)) return;
        const na=Math.min(xa, ca), nb=Math.max(xb, cb), id=l.getAttr('modType'); c.destroy();
        const g=window.SCUnitSize && SCUnitSize.remake ? SCUnitSize.remake(l, id, 1, na*FT, nb*FT)[0] : null;
        if(g){ if(g!==l) l=g; done.push(`the loft over the tall unit run on over its side panel's place (${Math.round((nb-na)*304.8)} mm)`); } });
      // a side panel inside the loft (made to the old loft's width, short of the tall units) goes; its top filler runs the
      // loft's width
      { const [xa, xb]=ends(l), put=(g, p, q)=>{ g.setAttr('wft', q-p); g.offsetX((q-p)*FT/2); moveAlong(g, (p+q)/2-along(g)); redrawModule(g); repriceModule(g); };
        mods().filter(c=>defOf(c).closureOf && /^loftSide/.test(role(c)) && sameWall(c, l) && lap(c, l)>0.5*(ends(c)[1]-ends(c)[0])).forEach(c=>{ c.destroy(); done.push(`the loft side panel inside the loft over the tall unit`); });
        mods().filter(c=>defOf(c).closureOf && /^loftTopFiller/.test(role(c)) && sameWall(c, l) && lap(c, l)>near && (Math.abs(ends(c)[0]-xa)>near || Math.abs(ends(c)[1]-xb)>near)).forEach(c=>{ put(c, xa, xb); done.push(`the loft's top filler to the loft's width`); }); }
      // its side panels past the tall units' ends go: the loft's own side closes it, as the tall unit's does below
      mods().filter(c=>defOf(c).closureOf && /^loftSide/.test(role(c)) && sameWall(c, l) && (ends(c)[1]<=a+near || ends(c)[0]>=b-near) && (Math.abs(ends(c)[1]-la)<near || Math.abs(ends(c)[0]-lb)<near || Math.abs(ends(c)[1]-a)<near || Math.abs(ends(c)[0]-b)<near))
        .forEach(c=>{ c.destroy(); done.push(`the loft side panel past the tall unit (${(defOf(l).hl||{}).code})`); });
      // the tall units' finish, on the loft and what closes it (its top filler)
      const t0=talls.slice().sort((p, q)=>lap(q, l)-lap(p, l))[0];
      if(paint(l, t0)) done.push(`${(defOf(l).hl||{}).code} in the tall unit's finish`);
      mods().filter(c=>defOf(c).closureOf && /^loftTopFiller/.test(role(c)) && sameWall(c, l) && lap(c, l)>near).forEach(c=>paint(c, t0));
    });
    // the open wall shelves: the wall row's finish, and the loft row carried on over them
    const wallRow=mods().filter(g=>{ const h=defOf(g).hl; return h && h.room==='Kitchen' && h.group==='Wall' && tier(g)==='wall' && !/Filler$|Corner/.test(h.role||'') && !/glass|ags/i.test(g.getAttr('modType')+' '+(h.code||'')); });
    mods().filter(g=>/^(openWallShelf|shelfOpen)$/.test(role(g)) && tier(g)==='wall').forEach(o=>{
      const by=wallRow.filter(w=>sameWall(w, o)), ref=(by.length ? by : wallRow).slice().sort((p, q)=>Math.abs(along(p)-along(o))-Math.abs(along(q)-along(o)))[0];
      if(ref && paint(o, ref)) done.push(`the open shelf in the wall units' finish`);
      // the boxes over the wall row on this wall, at the top of the shelf's row
      const top=topMm(o), row=mods().filter(q=>HL_KITCHEN_LOFT_BOX(q) && sameWall(q, o) && Math.abs(mount(q)-top)<=30);
      if(!row.length || mods().some(q=>q!==o && sameWall(q, o) && tier(q)==='loft' && lap(q, o)>near)) return;
      const [oa, ob]=ends(o), w=Math.round((ob-oa)*304.8), r0=row.filter(q=>!/WallCorner/.test(role(q))).sort((p, q)=>Math.abs(along(p)-along(o))-Math.abs(along(q)-along(o)))[0] || row[0];
      // the row's own family first (V3's wall boxes where the row is V3's), one made at the shelf's width
      const R=window.HL_ROLE||{}, gola=/^gola/.test(role(r0)), fit=x=>{ const ws=((MODULES[x]||{}).sizes||{}).w||{}; return !!MODULES[x] && !(ws.min && w<ws.min-0.5) && !(ws.max && w>ws.max+0.5); };
      const srcOf=q=>String(q.getAttr('modType')).replace(/-m\d+$/, '');
      const boxes=q=>HL_KITCHEN_LOFT_BOX(q) && !/WallCorner/.test(role(q)) && Math.abs(mount(q)-top)<=30;
      const fams=[...new Set(row.filter(q=>!/WallCorner/.test(role(q))).concat(mods().filter(boxes)).map(srcOf))].concat((R[gola ? (w>600 ? 'golaWall' : 'golaWallSmall') : (w>600 ? 'kWall' : 'kWallSmall')]||[]).filter(x=>MODULES[x] && !MODULES[x].src));
      const id=fams.map(f=>window.HL_LINE_MADE && HL_LINE_MADE(f, mount(r0))).find(x=>x && fit(x)); if(!id) return;
      const side=typeof modSide==='function' ? modSide(o) : 'T', rc=o.getClientRect({ relativeTo:layer }), c=side==='T' || side==='B' ? rc.x+rc.width/2-room.x() : rc.y+rc.height/2-room.y();
      const g0=placeModAt(id, room, side, c); if(!g0) return; const g=SCUnitSize.remake(g0, id, 1, oa*FT, ob*FT)[0] || g0;
      g.setAttr('hft', hMm(r0)/304.8); paint(g, r0); redrawModule(g); repriceModule(g);
      done.push(`a ${w} mm box over the open shelf, the row over the wall units carried on`); });
    if(done.length) out.tallSide=done;
  }
  function closeLofts(room){
    if(!window.HL_LOFT_CLOSURES){ reattach(room); recut(room); return; }
    layer.find('.modular').filter(g=>roomOf(g)===room && defOf(g).closureOf && /^loft(Side|Base|TopFiller)/.test(((defOf(g).hl||{}).role)||'')).forEach(g=>g.destroy());
    HL_LOFT_CLOSURES(room);
  }
  // a loft's closures (side panels, top filler) name the loft they were made to (HL_CLOSURE: <closure>@<loft>); a loft laid
  // again under another id (made wider: LF-SPO-1S as LF-SPO-2S) left its own pointing at a loft no longer there, and the
  // tidy-up took them out as orphans (js/hl_reveal.js HL_ORPHANS): each is made again to the loft it stands beside
  function reattach(room){
    const role=g=>(defOf(g).hl||{}).role||'', near=150/304.8;
    const mods=layer.find('.modular').filter(g=>roomOf(g)===room);
    const lofts=mods.filter(g=>{ const d=defOf(g); return d.toWidth && !d.closureOf && /^loft|Loft$/.test(role(g)); });
    const by=(c, l)=>rotOf(l)===rotOf(c) && Math.abs(across(l)-across(c))<2.5 && Math.min(ends(l)[1], ends(c)[1])-Math.max(ends(l)[0], ends(c)[0])>-near;
    mods.filter(g=>defOf(g).closureOf).forEach(c=>{ const d=defOf(c);
      if(lofts.some(l=>l.getAttr('modType')===d.closureOf && by(c, l))) return;
      const l=lofts.filter(x=>by(c, x)).sort((p, q)=>Math.abs(along(p)-along(c))-Math.abs(along(q)-along(c)))[0]; if(!l || !window.HL_CLOSURE) return;
      const id=HL_CLOSURE_AT(d.hl.role, l, d.src); if(!id || id===c.getAttr('modType')) return;
      c.setAttr('modType', id); redrawModule(c); repriceModule(c); });
  }
  // a run's loft top filler cut again on its lofts' joints, as the lofts were laid (js/hl_reveal.js loftClosures: each
  // piece up to the last loft joint within 2300 mm, LTF's longest; HomeLane's design check, the top filler's width on the
  // lofts under it): a loft made wider beside a filler, or two made one, moved the joints under a top filler cut before
  function recut(room){
    const role=g=>(defOf(g).hl||{}).role||'', MAX=2300/304.8, tol=40/304.8;
    const mods=layer.find('.modular').filter(g=>roomOf(g)===room);
    const lofts=mods.filter(g=>{ const d=defOf(g); return d.toWidth && !d.closureOf && /^loft|Loft$/.test(role(g)); });
    const tops=mods.filter(g=>role(g)==='loftTopFiller').sort((p, q)=>rotOf(p)-rotOf(q) || across(p)-across(q) || along(p)-along(q));
    const groups=[]; tops.forEach(t=>{ const q=groups[groups.length-1], l=q && q[q.length-1];
      if(l && rotOf(l)===rotOf(t) && Math.abs(across(l)-across(t))<0.2 && Math.abs((defOf(l).mountFt||0)-(defOf(t).mountFt||0))<5/304.8 && ends(t)[0]-ends(l)[1]<=tol) q.push(t); else groups.push([t]); });
    groups.forEach(G=>{
      const a0=ends(G[0])[0], b0=ends(G[G.length-1])[1], t0=G[0], m=defOf(t0).mountFt||0;
      const row=lofts.filter(g=>rotOf(g)===rotOf(t0) && Math.abs(across(g)-across(t0))<2.5 && Math.abs((defOf(g).mountFt||0)+(g.getAttr('hft')||defOf(g).heightFt)-100/304.8-m)<5/304.8);
      // its ends where its lofts now end (one made wider moved its end), short of a side panel standing there
      const under=row.filter(g=>Math.min(ends(g)[1], b0-tol)-Math.max(ends(g)[0], a0+tol)>0); if(!under.length) return;
      let a=Math.min(...under.map(g=>ends(g)[0])), b=Math.max(...under.map(g=>ends(g)[1]));
      mods.filter(g=>defOf(g).closureOf && /^loftSide/.test(role(g)) && rotOf(g)===rotOf(t0) && Math.abs(across(g)-across(t0))<2.5).forEach(g=>{ const [p, q]=ends(g);
        if(q>a-tol && p<a0+tol && q<(a0+b0)/2) a=Math.max(a, q); if(p<b+tol && q>b0-tol && p>(a0+b0)/2) b=Math.min(b, p); });
      if(b-a<100/304.8) return;
      const joints=row.map(g=>ends(g)[1]).filter(j=>j>a+tol && j<b-tol).sort((x, y)=>x-y);
      const cuts=[a]; while(b-cuts[cuts.length-1]>MAX+tol){ const c=cuts[cuts.length-1], j=joints.filter(x=>x>c+tol && x<=c+MAX+tol).pop(); cuts.push(j!=null ? j : c+(b-c)/Math.ceil((b-c)/MAX)); }
      cuts.push(b);
      const want=cuts.slice(1).map((e, i)=>[cuts[i], e]);
      if(want.length===G.length && want.every(([p, q], i)=>Math.abs(ends(G[i])[0]-p)<0.01 && Math.abs(ends(G[i])[1]-q)<0.01)) return;
      const side={ 0:'T', 180:'B', 270:'L', 90:'R' }[rotOf(t0)];
      want.forEach(([p, q], i)=>{ let g=G[i];
        if(!g && typeof placeModAt==='function'){ g=placeModAt(t0.getAttr('modType'), room, side, 0); if(g) g.setAttrs({ finish:t0.getAttr('finish'), grade:t0.getAttr('grade') }); }
        if(!g) return; g.setAttr('wft', q-p); g.offsetX((q-p)*FT/2); moveAlong(g, (p+q)/2-along(g)); redrawModule(g); repriceModule(g); });
      G.slice(want.length).forEach(g=>g.destroy());
    });
  }
  // single doors side by side open away from each other, in pairs (PD, 6 Dec 2026: "all the shutters are facing one
  // direction. Can't we put two boxes together, and each basically faces against each other"): along each run, the
  // second of every two single-door units next to each other is hinged on its other side (its model drawn mirrored,
  // hand 'L'), so their handles meet and the pair opens as one wide front
  function hinges(room, out){
    const K=KK();
    // a single door: the kit's facade says so; without the kit (the deployed build), a plain single-door code (W1S, SB1S)
    const single=g=>{ const h=defOf(g).hl; if(!h || h.room!=='Kitchen') return false; const me=K && K.items[h.id];
      if(!me) return !K && /^(GOLA-|GP-)?(W|WAQ|SB|S)1S\b/.test(h.code||''); const L=lookOf(me[0], me[2]).label||'';
      return /^1 (shutter|glass shutter|aluminium glass shutter)$/.test(L) || /^Base: none · Middle: 1 door/.test(L); };
    const us=layer.find('.modular').filter(g=>roomOf(g)===room && single(g));
    const seen=new Set(); let n=0;
    us.forEach(g=>{ if(seen.has(g)) return;
      const run=[g]; seen.add(g);                                       // every single door touching this one on its run
      for(let grew=true; grew;){ grew=false; us.forEach(u=>{ if(seen.has(u) || !sameRow(u, g)) return;
        if(run.some(r=>{ const [a,b]=ends(r), [c,d]=ends(u); return Math.abs(b-c)<0.05 || Math.abs(d-a)<0.05; })){ run.push(u); seen.add(u); grew=true; } }); }
      run.sort((p, q)=>along(p)-along(q));
      run.forEach((u, i)=>{ const want=i%2===1 && i<run.length-(run.length%2) ? 'L' : null;   // an odd one out keeps its hinge
        if((u.getAttr('hand')||null)!==want){ u.setAttr('hand', want); n++; } }); });
    if(n) out.hinge=n;
  }
  const sayLines=r=>{ const parts=[]; if(r.wall.length) parts.push(`${r.wall.length} wall unit${r.wall.length>1?'s':''} hung on the row's top line`);
    if(r.tall.length) parts.push(`tall units to the base row's depth: ${r.tall.join(', ')}`);
    if(r.merge) parts.push(`one two-door box for two single doors: ${r.merge.join('; ')}`);
    if(r.fill) parts.push(`fillers to 50 mm at most: ${r.fill.join('; ')}`);
    if(r.chimney) parts.push(`the chimney left open: ${r.chimney.join(', ')} taken off it`);
    if(r.loft) parts.push(`lofts made to the box under each: ${r.loft.join('; ')}`); if(r.loftBox) parts.push(`each loft the wall unit's box up to the ceiling, no side panels or top filler: ${r.loftBox.join('; ')}`); if(r.loftGone) parts.push(`taken out: ${r.loftGone.join(', ')}`); if(r.loftFill) parts.push(`a filler in the loft row over each wall filler: ${r.loftFill.join('; ')}`); if(r.hinge) parts.push(`${r.hinge} single door${r.hinge>1?'s':''} hinged to open in pairs`); if(r.stuck.length) parts.push(`left as they were: ${r.stuck.join(', ')}`);
    if(parts.length) toastIt(esc(parts.join('; '))+'.', 8000); };
  function back(room){ if(window.HL_LEVEL) try{ HL_LEVEL(room); }catch(e){}
    try{ sayLines(HL_KITCHEN_LINES(room)); }catch(e){ console.warn('[kitchen lines]', e); }
    if(room && typeof selectNode==='function') selectNode(room); if(typeof renderProps==='function') renderProps(); if(typeof updateSummary==='function') updateSummary(); }

  // every fresh design's kitchens squared up before the budget fit prices them (js/budget_fit.js SC_BEFORE_FIT): on its
  // line, its tall units as deep as its base row, its fillers to the CID, single doors in two-door boxes, the rest in pairs
  (window.SC_BEFORE_FIT=window.SC_BEFORE_FIT||[]).push(()=>{ if(typeof layer==='undefined') return;
    layer.find('.room').filter(isKitchen).forEach(r=>{ try{ HL_KITCHEN_LINES(r); }catch(e){ console.warn('[kitchen lines]', e); } }); });
  // two wall units in aluminium-framed glass in every kitchen (PD, 12 Dec 2026: "some wall cabinets in aluminium plus glass
  // shutters, the rest in laminate"; a must-have since 15 Nov 2026): the planner lays the pair (js/hl_reveal.js), then the
  // merges above make two single doors one two-door box; a first design left short of its pair takes it here, on its plain
  // wall units that the line makes in aluminium glass at their width (W2S as W2AGS, W1S as W1AGS where the line has one), the
  // widest first, never a corner. Fresh designs only (this hook), so a person's own change is never undone
  function glassPair(room){
    const T=defOf, wall=layer.find('.modular').filter(g=>{ const h=(T(g)||{}).hl; return h && h.group==='Wall' && roomOf(g)===room && !/Filler$|Panel|^loft|Loft$/.test(h.role||'') && !T(g).closureOf && !(window.HL_KITCHEN_LOFT_BOX && HL_KITCHEN_LOFT_BOX(g)); });
    const isGlass=g=>{ const h=T(g).hl; return !!(h.glass || /AGS/.test(h.code||'')); };
    let n=wall.filter(isGlass).length; if(n>=2 || !window.SCUnitSize || !SCUnitSize.remake) return null;
    const glassFor=g=>{ const d=T(g), h=d.hl, m=(h.code||'').match(/^(.*?)W([12])S$/); if(!m || /Corner/.test(h.role||'')) return null;
      const want=m[1]+'W'+m[2]+'AGS', w=mm(g);
      const id=Object.keys(MODULES).find(id=>{ const x=MODULES[id], k=x.hl; if(!k || k.code!==want || k.group!=='Wall' || x.discontinued || (window.SCV3_SUNSET && SCV3_SUNSET.old(id))) return false;
        const S=(k.sizes||{}).w||{}; return (S.min||0)<=w+1 && (S.max||1e9)>=w-1; });
      return id && d.onLine && window.HL_LINE_MADE ? HL_LINE_MADE(id, Math.round((d.mountFt||0)*304.8)) : id; };
    const made=[];
    wall.filter(g=>!isGlass(g)).map(g=>({ g, id:glassFor(g) })).filter(x=>x.id && MODULES[x.id]).sort((p, q)=>mm(q.g)-mm(p.g)).forEach(({ g, id })=>{ if(n>=2) return;
      const [a, b]=ends(g), hft=g.getAttr('hft'), fin=g.getAttr('finish'), grade=g.getAttr('grade'), was=T(g).hl.code, w=mm(g);
      const m=SCUnitSize.remake(g, id, 1, a*FT, b*FT)[0]; if(!m) return;
      if(hft && window.HL_SIZES && HL_SIZES(T(m), 'h') && HL_SNAP(T(m), 'h', Math.round(hft*304.8))===Math.round(hft*304.8)) m.setAttr('hft', hft);
      if(fin) m.setAttr('finish', fin); if(grade) m.setAttr('grade', grade); redrawModule(m); repriceModule(m); n++; made.push(`${was} ${w} → ${T(m).hl.code}`); });
    return made.length ? made : null;
  }
  window.SC_BEFORE_FIT.push(()=>{ if(typeof layer==='undefined') return;
    layer.find('.room').filter(isKitchen).forEach(r=>{ try{ glassPair(r); }catch(e){ console.warn('[kitchen glass]', e); } }); });
  if(window.SC_HEADLESS) return;

  const CSS=`#prop .kk{ margin:10px 0 6px; border:1px solid #e3e6ec; border-radius:10px; overflow:hidden; }
    #prop .kk-h{ padding:8px 10px; font-size:10.5px; font-weight:800; letter-spacing:.04em; text-transform:uppercase; color:#8a8f96; background:#FAF9F5; border-bottom:1px solid #eef0f4; display:flex; justify-content:space-between; }
    #prop .kk-g{ padding:6px 10px 4px; font-size:10px; font-weight:800; letter-spacing:.04em; text-transform:uppercase; color:#284180; background:#fcfcfd; border-bottom:1px solid #f2f3f6; }
    #prop .kk-sub{ padding:6px 10px; font-size:11px; color:#646363; border-bottom:1px solid #f2f3f6; }
    #prop .kk-r{ display:flex; gap:8px; align-items:center; padding:6px 10px; border-bottom:1px solid #f2f3f6; font-size:11.5px; }
    #prop .kk-r:last-child{ border-bottom:none; }
    #prop .kk-b{ flex:1; min-width:0; font-weight:700; color:#1c1e24; line-height:1.25; cursor:pointer; }
    #prop .kk-b small{ display:block; font-weight:500; color:#646363; font-size:10.5px; }
    #prop .kk-s{ max-width:56%; font:600 11px Lato,Arial,sans-serif; padding:4px 6px; border:1px solid #d8dade; border-radius:7px; background:#fff; color:#1c1e24; }
    #prop .kk-f{ max-width:56%; font-size:11px; color:#33363d; text-align:right; }
    #prop .kk-all, #prop .kk-open{ background:#EAF4FB; }
    #prop .kk-z{ display:block; font-weight:500; color:#284180; font-size:10.5px; }`;
  const st=document.createElement('style'); st.textContent=CSS; document.head.appendChild(st);

  function panel(room){
    const el=document.getElementById('prop'); if(!el || el.querySelector('.kk')) return;
    const units=unitsOf(room); if(!units.length) return;
    const rows=units.map(g=>{ const h=defOf(g).hl, kf=SC_KITCHEN_FACADES(h.id); return { g, h, kf }; });
    const kitRows=rows.filter(r=>r.kf), grips=[...new Set(kitRows.map(r=>r.kf.grip))];
    const opening=grips.length===1 ? grips[0] : '';
    const sel=(opts, now, cls)=>`<select class="kk-s${cls?' '+cls:''}">${opts.map(o=>`<option value="${esc(o.v)}" ${o.v===now?'selected':''}>${esc(o.t)}</option>`).join('')}</select>`;
    // the boxes with two or more units here: each gets one change for all of them
    const jobs={}; kitRows.forEach(r=>{ (jobs[r.kf.job]=jobs[r.kf.job]||[]).push(r); });
    const bulk=job=>{ const rs=jobs[job]; if(!rs || rs.length<2) return '';
      const common=looksOf(job).filter(l=>rs.some(r=>r.kf.look===l.key || r.kf.others.some(o=>o.look===l.key)));
      if(common.length<2) return '';
      return `<div class="kk-r kk-all" data-job="${esc(job)}"><span class="kk-b">Every ${esc(boxName(job).toLowerCase())}<small>${rs.length} units</small></span>${sel([{ v:'', t:'Change all to…' }].concat(common.map(l=>({ v:l.key, t:l.label }))), '')}</div>`; };
    const box=document.createElement('div'); box.className='kk';
    let html=`<div class="kk-h"><span>Kitchen units: box and facade</span><span>${units.length}</span></div>`
      + `<div class="kk-sub">Each unit keeps its box, place, width, depth and height; only its facade changes.</div>`
      + `<div class="kk-r kk-open"><span class="kk-b">Opening, whole kitchen<small>${opening ? esc(opening) : grips.length ? `Mixed: ${esc(grips.join(', '))}` : 'Not on the kit'}</small></span>`
      + sel([{ v:'', t:opening ? 'Change to…' : 'Make all…' }].concat((KK().grips||[]).filter(x=>x!==opening).map(x=>({ v:x, t:x==='Handle' ? 'Handles' : x }))), '', 'kk-os') + `</div>`;
    // the changes over the whole kitchen shown; each unit's own row folded behind one line (PD, 12 Dec 2026: the right side
    // "only has the elements that are required. Everything else is more or less hidden"; a unit is changed by selecting it too)
    const gname=grp=>grp==='Base' ? 'Base row' : grp==='Wall' ? 'Wall row' : 'Tall units';
    [...new Set(rows.map(r=>r.h.group))].forEach(grp=>{ const seen=new Set(); let b='';
      rows.filter(x=>x.h.group===grp && x.kf).forEach(x=>{ if(!seen.has(x.kf.job)){ seen.add(x.kf.job); b+=bulk(x.kf.job); } });
      if(b) html+=`<div class="kk-g">${esc(gname(grp))}</div>`+b; });
    const fo=typeof scFoldOpen==='function' && scFoldOpen('kk-each');
    html+=`<details class="fold" data-fold="kk-each" ${fo?'open':''} ontoggle="typeof scFold==='function' && scFold(this)"><summary>Each unit<span class="fold-n">${units.length}</span></summary>`;
    let lastGroup='';
    rows.forEach((r, i)=>{
      const grp=r.h.group;
      if(grp!==lastGroup){ lastGroup=grp; html+=`<div class="kk-g">${esc(gname(grp))}</div>`; }
      const w=mm(r.g);
      if(r.kf) html+=`<div class="kk-r" data-i="${i}"><span class="kk-b" data-go="${i}">${esc(r.kf.box)} · ${w}<small>${esc(r.h.code)}</small></span>`
        + sel([{ v:r.h.id, t:r.kf.label }].concat(r.kf.others.map(o=>({ v:o.id, t:o.label }))), r.h.id) + `</div>`;
      else html+=`<div class="kk-r"><span class="kk-b" data-go="${i}">${esc(grp)} · ${w}<small>${esc(r.h.code)}</small></span><span class="kk-f">${esc(r.h.name)}<span class="kk-z">Not a standard box</span></span></div>`;
    });
    html+=`</details>`;
    box.innerHTML=html;
    const after=[...el.querySelectorAll('button.btn')].find(b=>/Layouts and colours/.test(b.textContent));
    if(after) after.insertAdjacentElement('afterend', box); else el.insertBefore(box, el.firstChild);
    box.querySelectorAll('[data-go]').forEach(s=>s.onclick=()=>{ const r=rows[+s.dataset.go]; if(r && typeof selectNode==='function'){ selectNode(r.g); renderProps(); } });
    box.querySelectorAll('.kk-r[data-i] .kk-s').forEach(s=>s.onchange=()=>{ const r=rows[+s.closest('.kk-r').dataset.i]; const res=swap(r.g, s.value);
      if(!res.ok) toastIt(`${esc(r.kf.box)} ${mm(r.g)}: that facade ${esc(res.why)}.`, 6000);
      back(room); });
    box.querySelectorAll('.kk-all').forEach(row=>{ const s=row.querySelector('.kk-s'), job=row.dataset.job; s.onchange=()=>{ const look=s.value; if(!look) return; let n=0, same=0; const skip=[];
      jobs[job].forEach(r=>{ if(r.kf.look===look){ same++; return; } const o=r.kf.others.find(x=>x.look===look); if(!o){ skip.push(`${mm(r.g)} (not in ${r.kf.grip})`); return; }
        const res=swap(r.g, o.id); if(res.ok) n++; else skip.push(`${mm(r.g)} (${res.why})`); });
      toastIt(`Every ${esc(boxName(job).toLowerCase())} to ${esc(lookOf(job, look).label || look)}: ${n} changed${same ? `, ${same} already` : ''}${skip.length ? `; left as they were: ${esc(skip.join(', '))}` : ''}.`, 8000);
      back(room); }; });
    const os=box.querySelector('.kk-os');
    if(os) os.onchange=()=>{ const grip=os.value; if(!grip) return; let n=0, same=0; const skip=[];
      const near=[];
      kitRows.forEach(r=>{ if(r.kf.grip===grip){ same++; return; } const to=SC_KITCHEN_OPENING(r.h.id, grip);
        if(!to){ skip.push(`${r.kf.box.toLowerCase()} ${mm(r.g)} (no such box in ${grip})`); return; }
        const res=swap(r.g, to.id); if(res.ok){ n++; if(!to.exact) near.push(`${r.kf.box.toLowerCase()} ${mm(r.g)} as ${to.label.toLowerCase()} (no ${r.kf.label.toLowerCase()} in ${grip})`); }
        else skip.push(`${r.kf.box.toLowerCase()} ${mm(r.g)} (${res.why})`); });
      const off=rows.length-kitRows.length;
      toastIt(`Kitchen opening to ${esc(grip)}: ${n} changed${same ? `, ${same} already` : ''}${near.length ? `; nearest facade: ${esc(near.join('; '))}` : ''}${skip.length ? `; left as they were: ${esc(skip.join('; '))}` : ''}${off ? `; ${off} not on a standard box` : ''}.`, 10000);
      back(room); };
  }

  // a door hinged on its other side: the unit's model mirrored across its width (its handles and hinges with it)
  const _b3=window.buildModule3D;
  if(typeof _b3==='function') window.buildModule3D=function(def, L, D, H, fk, grade, m){ const G=_b3.apply(this, arguments);
    try{ if(G && m && m.node && m.node.getAttr && m.node.getAttr('hand')==='L'){ G.scale.x*=-1; G.updateMatrixWorld && G.updateMatrixWorld(true); } }catch(e){} return G; };
  // one skirting under the kitchen (PD, 12 Dec 2026: "skirting is missing from the footer of all the base units"): each
  // model brought its own plinth, the catalogue's 100 mm board about 60 mm behind its fronts in the carcass's tone (a dark gap
  // in the 3D) and V3's 33 mm behind in aluminium, so the line stepped and vanished from unit to unit. Every kitchen unit
  // standing on legs (a base, a tall, a base filler) now has its own plinth hidden and one board drawn: floor to the box,
  // its whole width, its face SKIRT_SET behind its fronts, in one aluminium. An L corner keeps its own (it follows the L).
  // Drawing only: the BOM's PVC skirting by the metre is js/cutlist.js's. SKIRT_SET is SpaceCraft's pick, not a CID number
  const SKIRT_SET=25, SKIRT_T=16, MMK=1/304.8;
  let _skirt=null;
  const skirtMat=()=>_skirt || (_skirt=new THREE.MeshStandardMaterial({ color:new THREE.Color('#b4b8be').convertSRGBToLinear(), metalness:0.15, roughness:0.5, name:'skirting aluminium' }));
  function skirt(G, def){
    const h=def && def.hl; if(!h || h.room!=='Kitchen' || (def.mountFt||0)>0.5) return;
    const filler=/^(k|gola)\w*Filler$/.test(h.role||'') && !/Wall/.test(h.role||'');
    if(!(h.group==='Base' || h.group==='Tall' || filler)) return;
    const lCorner=/^(kCorner|golaCorner)$/.test(h.role||'');                                  // its own plinth hidden, no board: the run's runner passes it
    G.updateMatrixWorld(true); const inv=new THREE.Matrix4().copy(G.matrixWorld).invert(), list=[], all=new THREE.Box3();
    G.traverse(o=>{ if(!o.isMesh || !o.visible || o.name==='reveals' || o.userData.openInside) return; const b=new THREE.Box3().setFromObject(o).applyMatrix4(inv); list.push({ o, b }); all.union(b); });
    if(all.isEmpty()) return;
    const tallParts=list.filter(x=>x.b.max.y-x.b.min.y>300*MMK); if(!tallParts.length) return;
    const metal=m=>{ const mm=[].concat(m)[0]; return !mm || mm.metalness>0.5 || mm.transparent; };
    // a cylinder unit (PD, 12 Dec 2026: "It's supposed to have a skirting, but with a removable skirting"): no bottom, its
    // sides to the floor, so its model's shutters ran to the floor over its skirting. Its shutters now stop at the plinth
    // like every base unit's, and the skirting is drawn in front, removable (userData.removable, a joint at each end)
    const cylinder=h.group==='Base' && /cylinder/i.test(`${h.name||''} ${def.n||''}`);
    if(cylinder){ const P=(h.plinth_mm||100)*MMK, zMax=all.max.z;
      list.forEach(x=>{ if(metal(x.o.material) || x.b.min.y>=P || x.b.max.y-x.b.min.y<=300*MMK || x.b.max.z-x.b.min.z>=30*MMK || x.b.max.z<zMax-40*MMK) return;   // a shutter to the floor
        const g=x.o.geometry; if(!g || !g.boundingBox && (g.computeBoundingBox(), !g.boundingBox)) return; g.computeBoundingBox();
        const lb=g.boundingBox, k=(x.b.max.y-(P+3*MMK))/(x.b.max.y-x.b.min.y); if(!(k>0.5 && k<1)) return;
        const geo=g.clone(); geo.translate(0, -lb.max.y, 0); geo.scale(1, k, 1); geo.translate(0, lb.max.y, 0); x.o.geometry=geo;   // its top kept, its foot at the plinth
        x.b=new THREE.Box3().setFromObject(x.o).applyMatrix4(inv); });
      all.makeEmpty(); list.forEach(x=>all.union(x.b)); }
    const bottom=cylinder ? (h.plinth_mm||100)*MMK : Math.min(...tallParts.map(x=>x.b.min.y)); if(bottom<40*MMK || bottom>200*MMK) return;              // to the floor: no plinth
    const faces=list.filter(x=>!metal(x.o.material) && x.b.min.y>=bottom-2*MMK && x.b.max.y-x.b.min.y>80*MMK && x.b.max.z-x.b.min.z<30*MMK);
    const zF=faces.length ? Math.max(...faces.map(x=>x.b.max.z)) : all.max.z;
    const W=all.max.x-all.min.x;
    list.forEach(x=>{ if(x.b.max.y<=bottom+3*MMK && x.b.max.x-x.b.min.x>=0.25*W && x.b.max.z-x.b.min.z<40*MMK) x.o.visible=false; });   // its own plinth
    if(lCorner) return;
    const geo=new THREE.BoxGeometry(W, bottom-1*MMK, SKIRT_T*MMK), k=new THREE.Mesh(geo, skirtMat());
    const at=new THREE.Vector3((all.min.x+all.max.x)/2, 1*MMK+(bottom-1*MMK)/2, zF-(SKIRT_SET+SKIRT_T/2)*MMK).applyMatrix4(G.matrixWorld);
    k.position.copy(G.worldToLocal(at)); k.scale.x=Math.sign(G.scale.x)||1; k.castShadow=k.receiveShadow=true; k.name='skirting'; k.userData.skirting=true; k.userData.unitSkirt=true; k.userData.openInside=true; G.add(k);
    if(cylinder){ k.name='skirting (removable)'; k.userData.removable=true;   // a dark joint at each end: it lifts off, the run's skirting doesn't
      [-1, 1].forEach(e=>{ const j=new THREE.Mesh(new THREE.BoxGeometry(2*MMK, bottom-1*MMK, 1*MMK), new THREE.MeshBasicMaterial({ color:0x3a3d42 }));
        j.position.set(e*(W/2-1*MMK), 0, (SKIRT_T/2+0.6)*MMK); j.userData.skirting=true; j.userData.openInside=true; k.add(j); }); }
  }
  // the skirting as one runner (PD, 12 Dec 2026: "can we make sure that this skirting is applied universally? We place the
  // modules, and this skirting gets applied across the entire surface of it ... Skirting is basically in the form of a
  // runner"). Each unit's own board left gaps: none under an L corner, a step where a unit's front stood apart, legs at
  // the joins. Now, as the 3D is built, every kitchen run of units on legs against a wall (base, tall, base fillers, the
  // corners) gets one board along its front line, SKIRT_SET behind the fronts, from end to end; two runs meeting in a
  // corner meet in it, an L corner's second leg carries the other wall's runner to the corner, a run's free end turns
  // back to the wall, a unit whose front stands apart is stepped to. The units' own boards are hidden under it; a unit
  // standing off the walls (an island) keeps its own. A cylinder unit's length is marked removable (a joint at each end).
  // Drawing only: the BOM's skirting by the metre is js/cutlist.js's.
  function runners(sc){
    if(!sc || typeof layer==='undefined' || typeof _layoutCenter!=='function') return;
    const old=sc.getObjectByName('kitchen skirting'); if(old && old.parent) old.parent.remove(old);
    const { ctrX, ctrZ }=_layoutCenter(), PX=FT/304.8, TH=SKIRT_T, SET=SKIRT_SET, NEAR=150, G=new THREE.Group(); G.name='kitchen skirting';
    const covered=new Set(), rooms=new Map();
    layer.find('.modular').forEach(g=>{ const d=defOf(g), h=d && d.hl; if(!h || h.room!=='Kitchen' || (d.mountFt||0)>=0.5 || h.plinth_mm===0) return;
      const role=h.role||'', fill=/^(k|gola)\w*Filler$/.test(role) && !/Wall/.test(role); if(!(h.group==='Base' || h.group==='Tall' || fill)) return;
      const K=roomOf(g); if(!K) return; (rooms.get(K) || rooms.set(K, []).get(K)).push(g); });
    rooms.forEach((us, K)=>{
      const W=K.width()/PX, H=K.height()/PX, sides={ T:[], B:[], L:[], R:[] }, heights=[];
      us.forEach(g=>{ const d=defOf(g), h=d.hl, s=modSide(g), r=g.getClientRect({ relativeTo:layer, skipStroke:true, skipShadow:true });
        const x0=(r.x-K.x())/PX, x1=(r.x+r.width-K.x())/PX, y0=(r.y-K.y())/PX, y1=(r.y+r.height-K.y())/PX;
        const e=s==='T' ? { a:x0, b:x1, back:y0, f:y1 } : s==='B' ? { a:x0, b:x1, back:H-y1, f:H-y0 } : s==='L' ? { a:y0, b:y1, back:x0, f:x1 } : { a:y0, b:y1, back:W-x1, f:W-x0 };
        if(e.back>NEAR) return;                                                                      // off the wall: its own board
        covered.add(g); heights.push(h.plinth_mm||100);
        const corner=/^(kCorner|golaCorner)$/.test(h.role||''), cyl=/cylinder/i.test(`${h.name||''} ${d.n||''}`);
        sides[s].push({ a:e.a, b:e.b, f:corner ? null : e.f, cyl });
        if(corner){ const L=s==='T'||s==='B' ? H : W, perp=s==='T'||s==='B' ? (e.a<NEAR ? 'L' : e.b>W-NEAR ? 'R' : null) : (e.a<NEAR ? 'T' : e.b>H-NEAR ? 'B' : null);
          // its second leg, along the wall at that end: as deep as the unit goes from its wall
          if(perp){ const from=(s==='T'||s==='L') ? 0 : L-e.f, to=(s==='T'||s==='L') ? e.f : L; sides[perp].push({ a:Math.max(0, from), b:to, f:null }); } } });
      const P=mode(heights) || 100, len={ T:W, B:W, L:H, R:H };
      // each wall's runs: units touching (within 60 mm: a filler of 50 mm at most may stand at the front between them), at the run's usual front (to 5 mm), a unit 30 mm or more apart stepped to
      const runs={}; Object.keys(sides).forEach(s=>{ const xs=sides[s].sort((p, q)=>p.a-q.a), out=[]; let cur=null;
        xs.forEach(e=>{ if(cur && e.a<=cur.b+60){ cur.b=Math.max(cur.b, e.b); cur.us.push(e); } else out.push(cur={ a:e.a, b:e.b, us:[e] }); });
        out.forEach(run=>{ const F=mode(run.us.filter(e=>e.f!=null).map(e=>Math.round(e.f/5)*5)) || 600; const pc=[];
          run.us.forEach(e=>{ const f=e.f==null || Math.abs(e.f-F)<30 ? F : e.f, last=pc[pc.length-1];
            if(last && last.f===f && e.a<=last.b+60) last.b=Math.max(last.b, e.b); else pc.push({ a:last ? Math.max(e.a, last.b) : e.a, b:e.b, f }); });
          run.pc=pc; run.cyl=run.us.filter(e=>e.cyl); run.ja=run.jb=false; });
        runs[s]=out; });
      // two runs meeting in a corner meet in it, each carried to the other's back face
      const join=(s1, end1, s2, end2)=>{ const r1=end1==='a' ? runs[s1][0] : runs[s1][runs[s1].length-1], r2=end2==='a' ? runs[s2][0] : runs[s2][runs[s2].length-1]; if(!r1 || !r2) return;
        const p1=end1==='a' ? r1.pc[0] : r1.pc[r1.pc.length-1], p2=end2==='a' ? r2.pc[0] : r2.pc[r2.pc.length-1];
        const at1=end1==='a' ? p1.a : len[s1]-p1.b, at2=end2==='a' ? p2.a : len[s2]-p2.b; if(at1>p2.f+NEAR || at2>p1.f+NEAR) return;
        const c1=p2.f-SET-TH, c2=p1.f-SET-TH;
        if(end1==='a') p1.a=c1; else p1.b=len[s1]-c1; if(end2==='a') p2.a=c2; else p2.b=len[s2]-c2;
        r1['j'+end1]=true; r2['j'+end2]=true; };
      join('T', 'a', 'L', 'a'); join('T', 'b', 'R', 'a'); join('B', 'a', 'L', 'b'); join('B', 'b', 'R', 'b');
      const box=(s, a, b, d0, d1, mat, y0, y1)=>{ if(b-a<1 || d1-d0<0.5) return null;
        const [x0, x1, z0, z1]=s==='T' ? [a, b, d0, d1] : s==='B' ? [a, b, H-d1, H-d0] : s==='L' ? [d0, d1, a, b] : [W-d1, W-d0, a, b];
        const m=new THREE.Mesh(new THREE.BoxGeometry((x1-x0)*MMK, (y1-y0)*MMK, (z1-z0)*MMK), mat);
        m.position.set(K.x()/FT+(x0+x1)/2*MMK-ctrX, (y0+y1)/2*MMK, K.y()/FT+(z0+z1)/2*MMK-ctrZ);
        m.castShadow=m.receiveShadow=true; m.userData.skirting=true; m.userData.openInside=true; G.add(m); return m; };
      const joint=new THREE.MeshBasicMaterial({ color:0x3a3d42 });
      Object.entries(runs).forEach(([s, list])=>list.forEach(run=>{
        const pc=run.pc, L=len[s];
        if(!run.ja && pc[0].a<40) pc[0].a=0; if(!run.jb && pc[pc.length-1].b>L-40) pc[pc.length-1].b=L;   // to the wall
        pc.forEach((p, i)=>{ box(s, p.a, p.b, p.f-SET-TH, p.f-SET, skirtMat(), 1, P);
          const n=pc[i+1]; if(n && n.f!==p.f) box(s, n.a-TH/2, n.a+TH/2, Math.min(p.f, n.f)-SET-TH, Math.max(p.f, n.f)-SET, skirtMat(), 1, P); });   // a step
        // a free end turns back to the wall, flush with the unit's side
        if(!run.ja && pc[0].a>0) box(s, pc[0].a, pc[0].a+TH, 0, pc[0].f-SET-TH, skirtMat(), 1, P);
        const z=pc[pc.length-1]; if(!run.jb && z.b<L) box(s, z.b-TH, z.b, 0, z.f-SET-TH, skirtMat(), 1, P);
        // a cylinder unit's length lifts off: a joint at each of its ends
        run.cyl.forEach(c=>{ const p=pc.find(q=>c.a<q.b && c.b>q.a) || pc[0]; [c.a, c.b].forEach(e=>{ const j=box(s, e-1, e+1, p.f-SET, p.f-SET+1, joint, 1, P); if(j){ j.userData.removable=true; j.castShadow=false; } }); });
      })); });
    if(!G.children.length) return;
    sc.add(G);
    // the covered units' own boards and returns, under the runner
    sc.children.forEach(o=>{ const n=o.userData && o.userData.node; if(!n || !covered.has(n)) return;
      o.traverse(x=>{ if(x.isMesh && (x.userData.unitSkirt || x.userData.plinthReturn)) x.visible=false; }); });
  }
  const _b3k=window.build3DScene;
  if(typeof _b3k==='function') window.build3DScene=function(){ const r=_b3k.apply(this, arguments);
    try{ if(typeof v3_scene!=='undefined') runners(v3_scene); }catch(e){ console.warn('[kitchen skirting] runner', e); } return r; };
  window.SC_KITCHEN_RUNNERS=runners;

  /* ---- the fillers made again after every change of size (PD, 13 Dec 2026: "if I'm changing the width of any of the
     items, the filler should readjust after it has done my work. Every time I change any dimension, width, the pull,
     anything, the filler analysis should run again and make sure it's consumed exactly as required").
     HL_KITCHEN_BEFORE(g) notes g's row before a change (its pieces, the gaps between them, its ends and whether each
     meets a wall, a corner unit or a tall unit, the fillers there, the counter and skirting over it);
     HL_KITCHEN_REFILL(snap, g) after the change: the row laid end to end again (a gap that stood there before stays, a
     gap the change left closes), each closed end's filler back at its own width (50 mm), what a widening took out of the
     fillers taken nearest it first, and space a narrowing freed given to the filler at the far end, which the unit
     beside it (never the one just sized, unless it is the only one) is made wider to take (fillers above); the counter
     and skirting follow the row's ends, the lofts are made to the boxes under them again. Returns what it did, said. */
  const isFillK=g=>{ const h=(defOf(g)||{}).hl; return !!(h && /Filler$/.test(h.role||'') && h.room==='Kitchen' && !/^loft/.test(h.role||'')); };
  const riderK=g=>{ const d=defOf(g)||{}, r=((d.hl||{}).role)||''; return ['hlslab', 'hlvtop', 'hlboard'].includes(d.d2) || /skirt|plinth/i.test(r); };
  const applK=g=>((defOf(g)||{}).kind)==='appliance';                // a hob, sink or chimney on or in the row: not one of its pieces
  const rowOf=g=>layer.find('.modular').filter(n=>roomOf(n)===roomOf(g) && !riderK(n) && !applK(n) && !(defOf(n)||{}).closureOf && sameRow(n, g));
  const vband=g=>{ const d=defOf(g)||{}, m=d.mountFt||0; return [m, m+(g.getAttr('hft')||d.heightFt||0)]; };
  window.HL_KITCHEN_BEFORE=function(g){
    try{
      const d=g && defOf(g), h=d && d.hl; if(!h || h.room!=='Kitchen' || isFillK(g) || riderK(g) || applK(g) || tier(g)==='loft' || d.closureOf) return null;
      const room=roomOf(g); if(!room) return null;
      const row=rowOf(g).sort((p, q)=>along(p)-along(q)); if(!row.length) return null;
      const A=Math.min(...row.map(n=>ends(n)[0])), B=Math.max(...row.map(n=>ends(n)[1])), tol=15/304.8;
      // the wall's inner lines on this axis, and what else stands in the row's band (a corner unit, a tall unit)
      const a=ax(g), wh=(typeof WALL_HALF==='number' ? WALL_HALF : 3)/FT;
      const cs=[[room.x(), room.y()], [room.x()+room.width(), room.y()], [room.x(), room.y()+room.height()], [room.x()+room.width(), room.y()+room.height()]].map(([x, y])=>(x*a.x+y*a.y)/FT);
      const wLo=Math.min(...cs)+wh, wHi=Math.max(...cs)-wh;
      const acr=row.map(n=>{ const D=(n.getAttr('dft')||defOf(n).depthFt||0)/2; return [across(n)-D, across(n)+D]; }), cLo=Math.min(...acr.map(x=>x[0])), cHi=Math.max(...acr.map(x=>x[1]));
      const vb=row.map(vband), vLo=Math.min(...vb.map(x=>x[0])), vHi=Math.max(...vb.map(x=>x[1]));
      const others=layer.find('.modular').filter(n=>roomOf(n)===room && !row.includes(n) && !riderK(n) && !applK(n) && !(defOf(n)||{}).closureOf && tier(n)!=='loft').filter(n=>{
        const [p, q]=vband(n); if(Math.min(q, vHi)-Math.max(p, vLo)<0.2) return false;
        const b=n.getClientRect({ relativeTo:layer, skipStroke:true, skipShadow:true }), pts=[[b.x, b.y], [b.x+b.width, b.y], [b.x, b.y+b.height], [b.x+b.width, b.y+b.height]];
        const c=pts.map(([x, y])=>(-x*a.y+y*a.x)/FT); return Math.min(cHi, Math.max(...c))-Math.max(cLo, Math.min(...c))>0.3; })
        .map(n=>{ const b=n.getClientRect({ relativeTo:layer, skipStroke:true, skipShadow:true }), al=[[b.x, b.y], [b.x+b.width, b.y+b.height]].map(([x, y])=>(x*a.x+y*a.y)/FT); return [Math.min(...al), Math.max(...al)]; });
      const closedA=Math.abs(A-wLo)<tol || others.some(([p, q])=>Math.abs(q-A)<tol), closedB=Math.abs(B-wHi)<tol || others.some(([p, q])=>Math.abs(p-B)<tol);
      const fA=row[0]!==g && isFillK(row[0]) ? row[0] : null, fB=row[row.length-1]!==g && isFillK(row[row.length-1]) ? row[row.length-1] : null;
      const gaps=new Map(); row.forEach((n, i)=>{ const m=row[i+1]; if(m){ const gp=ends(m)[0]-ends(n)[1]; if(gp>5/304.8) gaps.set(n._id+'|'+m._id, gp); } });
      const riders=layer.find('.modular').filter(n=>roomOf(n)===room && riderK(n) && rotOf(n)===rotOf(g) && Math.abs(across(n)-across(g))<2.5).map(n=>({ n, e:ends(n) }));
      return { room, g, rot:rotOf(g), A, B, closedA, closedB, fA, fB, wA:fA ? ends(fA)[1]-ends(fA)[0] : 0, wB:fB ? ends(fB)[1]-ends(fB)[0] : 0, gaps, riders };
    }catch(e){ console.warn('[kitchen refill] before', e); return null; }
  };
  // the filler a closed end needs and had none: the row's own kind (a Gola kitchen's, a wall row's), in its finish
  function fillerFor(S, nb){
    const one=layer.find('.modular').find(n=>roomOf(n)===S.room && isFillK(n) && tier(n)===tier(nb));
    const role=tier(nb)==='wall' ? 'kWallFiller' : /^gola/.test(((defOf(nb).hl||{}).role)||'') ? 'golaFiller' : 'kFiller';
    const id=one ? one.getAttr('modType') : Object.keys(MODULES).find(k=>((MODULES[k].hl||{}).role)===role);
    if(!id || typeof placeModAt!=='function') return null;
    const f=placeModAt(id, S.room, modSide(nb), 0); if(!f) return null;
    f.setAttrs({ finish:nb.getAttr('finish'), grade:nb.getAttr('grade') }); return f;
  }
  window.HL_KITCHEN_REFILL=function(S, g){
    if(!S || !S.room || !S.room.getLayer || !S.room.getLayer()) return '';
    try{
      const put=(n, a, b)=>{ n.setAttr('wft', b-a); n.offsetX((b-a)*FT/2); moveAlong(n, (a+b)/2-along(n)); redrawModule(n); repriceModule(n); };
      const ref=g && g.getLayer && g.getLayer() ? g : S.g; if(!ref || !ref.getLayer || !ref.getLayer()) return '';
      const live=n=>n && n.getLayer && n.getLayer();
      const all=rowOf(ref).sort((p, q)=>along(p)-along(q));
      const fA=live(S.fA) && all.includes(S.fA) ? S.fA : null, fB=live(S.fB) && all.includes(S.fB) ? S.fB : null;
      const body=all.filter(n=>n!==fA && n!==fB); if(!body.length) return '';
      const W=n=>ends(n)[1]-ends(n)[0], gapOf=(p, q)=>S.gaps.get(p._id+'|'+q._id) || 0;
      let T=0; body.forEach((n, i)=>{ T+=W(n); if(i) T+=gapOf(body[i-1], n); });
      const was=all.map(n=>n._id+':'+Math.round(ends(n)[0]*304.8)+':'+Math.round(W(n)*304.8)).join(',');
      let wA=S.closedA ? S.wA : 0, wB=S.closedB ? S.wB : 0, start;
      const gc=along(ref), nearA=gc-S.A <= S.B-gc;
      if(S.closedA && S.closedB){
        let E=(S.B-S.A)-T-wA-wB;                                     // + space freed, - space a widening took
        if(E<0){ const L0=LEAST()/304.8, take=(w, e)=>Math.max(Math.min(w, L0), w+e);   // out of the filler nearest it first, never under 50 mm (PD, 13 Dec 2026: "Stop at 50 mm")
          if(nearA){ const n=take(wA, E); E+=wA-n; wA=n; wB=take(wB, E); } else { const n=take(wB, E); E+=wB-n; wB=n; wA=take(wA, E); } }
        else if(E>0){ if(nearA) wB+=E; else wA+=E; }                 // to the far end: the unit beside it grows into it
        start=S.A+wA; }
      else if(S.closedA) start=S.A+wA;
      else if(S.closedB) start=S.B-wB-T;
      else { let x=ends(ref)[0]; for(let i=body.indexOf(ref); i>0; i--) x-=W(body[i-1])+gapOf(body[i-1], body[i]); start=x; }
      // the appliances on the row (a hob, a sink, a chimney in its gap) go with the unit under them, else the one before them
      const apps=layer.find('.modular').filter(n=>roomOf(n)===S.room && applK(n) && rotOf(n)===rotOf(ref) && tier(n)===tier(ref) && Math.abs(across(n)-across(ref))<2.5).map(n=>{
        const c=along(n), host=body.find(p=>ends(p)[0]-0.01<=c && c<=ends(p)[1]+0.01) || body.filter(p=>ends(p)[1]<=c+0.01).pop(); return { n, host, at:host ? ends(host)[0] : 0 }; }).filter(x=>x.host);
      // the row end to end
      let x=start; body.forEach((n, i)=>{ if(i) x+=gapOf(body[i-1], n); const w=W(n); if(Math.abs(ends(n)[0]-x)>0.5/304.8) moveAlong(n, x-ends(n)[0]); x+=w; });
      apps.forEach(({ n, host, at })=>{ const dx=ends(host)[0]-at; if(Math.abs(dx)>0.5/304.8){ moveAlong(n, dx); redrawModule(n); } });
      const end=x, tiny=3/304.8;
      // the fillers at the closed ends
      const lay=(f, a, b, nb)=>{ if(b-a<tiny){ if(f) f.destroy(); return null; } f=f || fillerFor(S, nb); if(f) put(f, a, b); return f; };
      let FA=S.closedA ? lay(fA, S.A, start, body[0]) : (fA && (fA.destroy(), null));
      let FB=S.closedB ? lay(fB, end, S.closedA ? S.B : end+wB, body[body.length-1]) : (fB && (fB.destroy(), null));
      // an end that stood flush with no filler: the unit there (not the one just sized) made wider into the space, on its
      // steps, rather than a filler where there was none; what it can't take stays as a filler
      const grew=[], into=(F, nb, atA)=>{ if(!F || nb===g || !window.HL_SIZES || !HL_SIZES(defOf(nb), 'w') || !window.SCUnitSize) return F;
        const fw=Math.round(W(F)*304.8), now=mm(nb), want=HL_SNAP(defOf(nb), 'w', now+fw, 'down'); if(!(want>now)) return F;
        const [na, nz]=ends(nb), add=(want-now)/304.8; SCUnitSize.span(nb, (atA ? na-add : na)*FT, (atA ? nz : nz+add)*FT);
        const [fa, fz]=ends(F); if(atA) put(F, fa, fz-add); else put(F, fa+add, fz); grew.push(`${(defOf(nb).hl||{}).code||'the unit'} ${now} → ${want}`);
        if(W(F)<tiny){ F.destroy(); return null; } return F; };
      if(FA && !fA) FA=into(FA, body[0], true);
      if(FB && !fB) FB=into(FB, body[body.length-1], false);
      // the counter and skirting to the row's new ends (each end that stood at the row's end before)
      const now=rowOf(ref), A1=Math.min(...now.map(n=>ends(n)[0])), B1=Math.max(...now.map(n=>ends(n)[1])), near=40/304.8;
      S.riders.forEach(({ n, e })=>{ if(!live(n)) return; let [a, b]=e;
        if(Math.abs(a-S.A)<near) a=A1+(a-S.A); if(Math.abs(b-S.B)<near) b=B1+(b-S.B);
        if(Math.abs(a-ends(n)[0])>0.5/304.8 || Math.abs(b-ends(n)[1])>0.5/304.8) put(n, a, b); });
      // a filler wider than 50 mm: the unit beside it made wider (fillers above), then the lofts to their boxes again
      const out={ wall:[], tall:[], stuck:[] };
      avoidG=g; try{ fillers(S.room, out); } finally { avoidG=null; }
      // never a filler over 100 mm (PD, 13 Dec 2026: "nothing goes above 100 at most"): what no other unit could take, the
      // unit just sized takes back, on its steps, the pieces between sliding with it; it is said
      const HARD=((window.KITCHEN_RULES||{}).fillerHardMaxMm || 100)/304.8, back=[];
      const shift=(n, d)=>{ moveAlong(n, d); apps.filter(a=>a.host===n).forEach(a=>{ moveAlong(a.n, d); redrawModule(a.n); }); redrawModule(n); };
      [[FA, true], [FB, false]].forEach(([F, atA])=>{
        if(!live(F) || !live(g) || !window.SCUnitSize || !window.HL_SIZES || !HL_SIZES(defOf(g), 'w')) return;
        const ex=W(F)-HARD; if(ex<=0.5/304.8) return;
        const now=mm(g), want=HL_SNAP(defOf(g), 'w', now+Math.ceil(ex*304.8), 'up'); if(!(want>now)) return;
        const add=Math.min((want-now)/304.8, W(F)-tiny), cur=rowOf(ref).filter(n=>n!==FA && n!==FB).sort((p, q)=>along(p)-along(q)), gi=cur.indexOf(g); if(gi<0) return;
        const [ga, gz]=ends(g), [fa, fz]=ends(F);
        if(atA){ cur.slice(0, gi).forEach(n=>shift(n, -add)); SCUnitSize.span(g, (ga-add)*FT, gz*FT); put(F, fa, fz-add); }
        else { cur.slice(gi+1).forEach(n=>shift(n, add)); SCUnitSize.span(g, ga*FT, (gz+add)*FT); put(F, fa+add, fz); }
        back.push(`${(defOf(g).hl||{}).code||'the unit'} made ${mm(g)}, not ${now}: narrower would leave a filler over ${Math.round(HARD*304.8)} mm`); });
      loftsTo(S.room, out); if(out.fill || out.loft || out.loftGone) closeLofts(S.room);
      boxLofts(S.room, out); loftFillers(S.room, out); tallSide(S.room, out);
      const after=rowOf(ref).sort((p, q)=>along(p)-along(q)).map(n=>n._id+':'+Math.round(ends(n)[0]*304.8)+':'+Math.round(W(n)*304.8)).join(',');
      if(after===was && !out.fill) return '';
      const fw=f=>f && f.getLayer() ? Math.round(W(f)*304.8) : 0, said=[];
      const fs=[FA, FB].filter(f=>f && f.getLayer()).map(fw);
      said.push(fs.length ? `the filler${fs.length>1 ? 's' : ''} made again (${fs.join(' and ')} mm)` : 'the row closed up'); grew.forEach(t=>said.push(t)); back.forEach(t=>said.push(t));
      // over 50 mm is an exception, said for a person to check (PD, 13 Dec 2026: "call it out to the human in the loop")
      const big=fs.filter(w=>w>LEAST()+0.5);
      if(big.length) said.push(`check: ${big.map(w=>w+' mm').join(' and ')} is over the 50 mm filler, an exception the units beside it couldn't take (at most 100 mm)`);
      (out.fill||[]).forEach(t=>said.push(t.replace(/^[^,]*, /, '')));
      out.stuck.forEach(t=>said.push(t));
      return said.join('; ');
    }catch(e){ console.warn('[kitchen refill]', e); return ''; }
  };
  // how far a unit may widen past its neighbours by taking the filler at that end of its row down to 50 mm (px), sd: +1 its end, -1 its start
  window.HL_KITCHEN_SLACK=function(g, sd){
    const S=window.HL_KITCHEN_BEFORE(g); if(!S) return 0;
    const L0=LEAST()/304.8, sp=w=>Math.max(0, w-L0)*FT;          // only what is over 50 mm: a widening stops at it (PD, 13 Dec 2026)
    if(sd>0) return S.closedB ? sp(S.wB) : 0; if(sd<0) return S.closedA ? sp(S.wA) : 0;
    return (S.closedA ? sp(S.wA) : 0)+(S.closedB ? sp(S.wB) : 0);
  };
  const _b3s=window.buildModule3D;
  if(typeof _b3s==='function') window.buildModule3D=function(def){ const G=_b3s.apply(this, arguments); try{ if(G && G.isObject3D) skirt(G, def); }catch(e){ console.warn('[kitchen skirting]', e); } return G; };
  let lining=false;
  const _rp=window.renderProps;
  if(typeof _rp==='function') window.renderProps=function(){ const r=_rp.apply(this, arguments);
    try{ if(isKitchen(selected) && !lining){ lining=true; try{ const room=selected, res=HL_KITCHEN_LINES(room);            // a kitchen off its lines is put back as it opens
        if(res.wall.length || res.tall.length || res.fill || res.hinge || res.merge || res.loft || res.loftGone || res.chimney || res.loftBox || res.loftFill){ sayLines(res); if((res.hinge || res.merge || res.loft || res.loftGone || res.fill || res.chimney || res.loftBox || res.loftFill) && typeof refresh3DIfActive==='function') refresh3DIfActive(); if(typeof updateSummary==='function') updateSummary(); if(selected!==room) selectNode(room); } } finally { lining=false; } }
      if(KK() && isKitchen(selected) && !document.querySelector('#prop .kk')) panel(selected); }catch(e){ console.warn('[kitchen kit]', e); } return r; };
})();
