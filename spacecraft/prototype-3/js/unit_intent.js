/* SpaceCraft: what each kitchen unit is for, and where one asked for in plain words goes (PD, 12 Dec 2026: "have
   descriptions for different units. If a question is asked in natural language, pass it through the LLM, convert it
   into what the person means, and then search the unit using rules and place it based on rules and heuristics").

   Three parts, the design chat (js/chat.js) calling them:
     describe(id)          a unit family in words: its row, what it holds or does, where it goes, its fronts and widths.
                           Read from the unit itself (its role, layout and name, as SKU Creator V3 and the catalogue
                           give them) by the FACETS below, so a new unit is described as it arrives
     find(ask, room)       Claude turns the request into an ask ({ need, row, place }: find_units); the kitchen's unit
                           families ranked against it by those words, each with where it would go in this kitchen
     spot(id, room, place) where it goes, by the PLACE_RULES below: the unit it takes the place of, the variant that
                           fits that spot (a blind corner's own hand, the kitchen's opening) and the width it is made at
   The placing is a swap at the spot (the new unit at the old one's width, where it is made that wide), so a fitted run
   stays fitted; the chat shows it before the designer applies it, and the design check runs after.

   The rules are proposals (src 'assumed'), PD's to confirm, as the baseline rules are. */
(function(){
  const defOf=g=>(g && g.getAttr && MODULES[g.getAttr('modType')]) || {};
  const ROLE=d=>String((d.hl||{}).role||'');
  const mmw=ft=>Math.round((ft||0)*304.8);
  const lc=s=>String(s||'').toLowerCase();

  /* ---------------- what a unit holds or does ---------------- */
  // each: when it applies (a unit's role, layout, name), what it says, the words a person uses for it, and where it goes
  const FACETS=[
    { id:'cylinder', on:(d, t)=>/cylinder/.test(t), says:'holds an LPG gas cylinder', words:['cylinder', 'gas', 'lpg', 'gas cylinder', 'gas bottle'], place:['beside_hob', 'corner'] },
    { id:'sink', on:d=>/Sink/.test(ROLE(d)), says:'takes the sink, its plumbing behind the doors', words:['sink', 'wash', 'plumbing', 'dustbin', 'bin'], place:['under_sink'], only:true },
    { id:'hob', on:d=>/Hob/.test(ROLE(d)), says:'goes under the hob, drawers for pots and pans', words:['hob', 'stove', 'cooktop'], place:['under_hob'], only:true },
    { id:'bottle', on:(d, t)=>/bottle/.test(t), says:'a slim pull-out for bottles, oils and spices', words:['bottle', 'oil', 'spice', 'masala', 'sauce', 'condiment'], place:['beside_hob'] },
    { id:'grain', on:(d, t)=>/grain/.test(t), says:'a pull-out for grains, rice and flour', words:['grain', 'rice', 'flour', 'atta', 'dal', 'pulses'], place:['beside_hob', 'anywhere'] },
    { id:'drawers', on:(d, t)=>/\[D/.test(String((d.v3||{}).layout||'')) || /\bdrawer/.test(t), says:'drawers for pots, pans, plates and cutlery', words:['drawer', 'cutlery', 'pots', 'pans', 'tandem', 'plates', 'utensils'], place:['beside_hob', 'anywhere'] },
    { id:'basket', on:(d, t)=>/wicker|basket/.test(t), says:'wicker baskets, airy, for vegetables and onions', words:['wicker', 'basket', 'vegetable', 'onion', 'potato'], place:['anywhere'] },
    { id:'blindCorner', on:d=>/CornerBlind|WallBlind/.test(ROLE(d)) || (/Sink/.test(ROLE(d)) && /blind corner/i.test(d.n||'')), says:'fills a corner: one door, a blind part reaching into the corner behind the next run (Hettich Magic Corner or CargoMan can go inside: the unit card\'s Inside)', words:['corner', 'blind corner', 'magic corner', 'cargoman', 'corner fitting'], place:['corner'] },
    { id:'lCorner', on:d=>/^(kCorner|golaCorner|kWallCorner|golaWallCorner)$/.test(ROLE(d)), says:'fills a corner where two runs meet, L shaped, with a folding door (Hettich Cargo 3/4 carousel or L shelves inside)', words:['corner', 'l corner', 'carousel', 'lazy susan', 'revolving'], place:['corner'] },
    { id:'aqua', on:d=>/Aqua/.test(ROLE(d)), says:'a wall unit over the sink with a dish drainer: wet plates and glasses drip into the sink', words:['drainer', 'dish rack', 'plate rack', 'wet', 'drying', 'aqua'], place:['over_sink'], only:true },
    { id:'lift', on:d=>/Lift/.test(ROLE(d)), says:'a wall unit whose door lifts up and stays open', words:['lift', 'lift up', 'flap', 'aventos'], place:['anywhere', 'over_hob'] },
    { id:'micro', on:d=>/Micro/.test(ROLE(d)) || /microwave/i.test(d.n||''), says:'an open wall shelf that holds a microwave', words:['microwave', 'micro', 'otg'], place:['anywhere'] },
    { id:'oven', on:(d, t)=>/oven/.test(t), says:'a tall unit that houses a built-in oven', words:['oven', 'built in oven', 'otg'], place:['run_end'] },
    { id:'pantry', on:d=>/Pantry|Tall/.test(ROLE(d)) && !/oven/i.test(d.n||''), says:'a tall pantry for groceries and dry stock', words:['tall', 'pantry', 'larder', 'groceries', 'storage', 'stock'], place:['run_end'] },
    { id:'glass', on:(d, t)=>/glass/.test(t) || /A/.test(String((d.v3||{}).layout||'').replace(/[^A-Z]/g, '')), says:'glass fronts in an aluminium frame, to show crockery', words:['glass', 'display', 'crockery', 'show'], place:['anywhere'] },
    { id:'open', on:(d, t)=>/open/.test(t) && !/microwave/.test(t), says:'open, no door: things to hand or on show', words:['open', 'shelf', 'display'], place:['anywhere'] },
    { id:'noBottom', on:(d, t)=>/no bottom|without bottom/.test(t), says:'no bottom (and no back), for pipes or a floor-standing bin', words:['no bottom', 'pipes', 'bin'], place:['under_sink'] },
    { id:'loft', on:d=>/^loft/i.test(ROLE(d)), says:'a loft at the top, for what is used seldom', words:['loft', 'top', 'seldom', 'overhead storage'], place:['loft'] },
    { id:'push', on:(d, t)=>/push to open|pushed open/.test(t), says:'opened by a push, no handle', words:['push', 'push to open', 'handleless', 'no handle'], place:[] },
    { id:'shutters', on:(d, t)=>/shutter/.test(t) && !/drawer|bottle|cylinder|glass|wicker|sink|hob|lift|corner|oven/.test(t), says:'doors and a shelf, for everyday storage', words:['shutter', 'door', 'cabinet', 'storage', 'cupboard'], place:['anywhere'] },
  ];
  const rowOf=d=>{ const r=ROLE(d), g=(d.hl||{}).group||''; return /^loft/i.test(r) ? 'loft' : g==='Tall' || /Pantry|Tall/.test(r) ? 'tall' : g==='Wall' || /^(kWall|golaWall|kAqua|golaAqua|kMicro)/.test(r) ? 'wall' : 'base'; };
  const facetsOf=d=>{ const t=lc(d.n); return FACETS.filter(F=>{ try{ return F.on(d, t); }catch(e){ return false; } }); };
  const opening=d=>(d.v3 && d.v3.opening) || (/^gola/i.test(ROLE(d)) || /^GOLA/.test((d.hl||{}).code||'') ? 'Gola' : /^GP-/.test((d.hl||{}).code||'') ? 'G-profile' : 'Handle');
  const handOf=d=>{ const r=ROLE(d), t=lc(d.n); return /BlindL$|L$/.test(r) && /blind/i.test(r) ? 'L' : /BlindR$/.test(r) ? 'R' : /\bleft\b/.test(t) ? 'L' : /\bright\b/.test(t) ? 'R' : null; };
  const isPart=(id, d)=>/@/.test(id) || /Filler|Panel|^loft(Side|TopFiller|Base)|Skirting/.test(ROLE(d)) || d.d2==='hlslab' || ['hob', 'sink', 'chimney'].includes(d.d2);
  const offered=id=>{ const d=MODULES[id]; return !!(d && d.hl && d.room==='Kitchen' && !d.discontinued && !(window.SCV3_SUNSET && SCV3_SUNSET.old(id)) && !isPart(id, d)); };
  const famKey=d=>String((d.hl||{}).code||d.n).replace(/-\d{3,4}(?=$|-)/, '');

  // the kitchen's unit families as offered now: { key, ids:[id..] by width, d (the first), row, facets }
  let FAM=null, FAM_N=-1;
  function families(){
    const order=window.MOD_ORDER || Object.keys(MODULES);
    if(FAM && FAM_N===order.length) return FAM;
    const m=new Map();
    order.forEach(id=>{ if(!offered(id)) return; const d=MODULES[id], k=famKey(d); if(!m.has(k)) m.set(k, { key:k, ids:[], d, row:rowOf(d), facets:facetsOf(d) }); m.get(k).ids.push(id); });
    m.forEach(f=>f.ids.sort((a, b)=>MODULES[a].wFt-MODULES[b].wFt));
    FAM=[...m.values()]; FAM_N=order.length; return FAM;
  }
  const famOf=id=>families().find(f=>f.ids.includes(id)) || null;
  const placesOf=f=>{ const o=f.facets.find(F=>F.only); return o ? o.place.slice() : [...new Set(f.facets.flatMap(F=>F.place))]; };

  function widthsOf(f){
    const d=f.d, S=window.HL_SIZES && HL_SIZES(d, 'w'), R=window.SC_SIZE_RULE ? SC_SIZE_RULE(f.ids[0]) : { fixed:false };
    if(R.fixed && R.std && R.std.length) return `${R.std.join(', ')} mm`;
    if(S && S.min!=null) return `${Math.round(S.min)} to ${Math.round(S.max)} mm`;
    return [...new Set(f.ids.map(id=>mmw(MODULES[id].wFt)))].join(', ')+' mm';
  }
  const PLACE_WORDS={ beside_hob:'beside the hob', beside_sink:'beside the sink', under_sink:'under the sink', under_hob:'under the hob', over_sink:'over the sink', over_hob:'over the hob', corner:'in a corner', run_end:'at the end of a run', loft:'in the loft row', anywhere:'anywhere in its row' };
  const PLACES=Object.keys(PLACE_WORDS);
  function describe(id){
    const f=typeof id==='string' ? famOf(id) : id; if(!f) return '';
    const d=f.d, says=f.facets.filter(F=>F.id!=='shutters' || f.facets.length===1).map(F=>F.says);
    const where=placesOf(f).filter(p=>p!=='loft' || f.row==='loft').map(p=>PLACE_WORDS[p]);
    return `${f.row} unit; ${says.join('; ') || 'storage'}; ${opening(d)}; goes ${where.length ? where.join(' or ') : 'anywhere in its row'}; made ${widthsOf(f)} wide${d.v3 ? '; SKU Creator V3' : ''}`;
  }

  /* ---------------- where it goes ---------------- */
  // the rules a spot is picked by (assumed, PD's to confirm)
  const PLACE_RULES=[
    { id:'place.swap', rule:'A unit asked for in a fitted kitchen takes the place of the unit at the spot, made at its width where it is made that wide, so the run stays fitted', src:'assumed' },
    { id:'place.keep', rule:'The sink, hob, corner and tall units and the appliances stay where they are unless the ask is for that very spot', src:'assumed' },
    { id:'place.plain-first', rule:'Of the units at a spot, a plain shutter unit is replaced before drawers, pull-outs or baskets', src:'assumed' },
    { id:'cyl.near-hob', rule:'A gas cylinder stands beside the hob unit, so its pipe stays short', src:'assumed' },
    { id:'cyl.not-sink', rule:'A gas cylinder never goes under the sink', src:'assumed' },
    { id:'corner.hand', rule:'In a corner, the asked unit\'s blind corner version of the same hand as the corner box there', src:'assumed' },
    { id:'corner.l', rule:'An L corner box keeps its place: a blind corner unit needs one run butting into it, so the ask goes beside the corner instead', src:'assumed' },
    { id:'place.opening', rule:'The new unit opens as the one it replaces (handle, G-profile or Gola) where that version is made', src:'assumed' },
  ];
  const kitchenUnits=room=>layer.find('.modular').filter(g=>roomOf(g)===room && !isPart(g.getAttr('modType'), defOf(g)) && defOf(g).hl);
  const ax=g=>{ const r=g.rotation()*Math.PI/180; return { x:Math.cos(r), y:Math.sin(r) }; };
  const alongOf=g=>{ const a=ax(g); return (g.x()*a.x+g.y()*a.y)/FT; }, acrossOf=g=>{ const a=ax(g); return (-g.x()*a.y+g.y()*a.x)/FT; };
  const wOf=g=>g.getAttr('wft') || defOf(g).wFt || 0;
  const sameLine=(p, q)=>((Math.round(p.rotation())%360)+360)%360===((Math.round(q.rotation())%360)+360)%360 && Math.abs(acrossOf(p)-acrossOf(q))<0.6;
  const touching=(p, q)=>sameLine(p, q) && Math.abs(Math.abs(alongOf(p)-alongOf(q))-(wOf(p)+wOf(q))/2)<0.25;
  const KEEP=/Sink|Hob|Corner|Blind|Pantry|Tall|Aqua|Micro/;
  const PLAIN=/^(kBase|golaBase2S|kWall|kWallSmall|golaWall|golaWallSmall)$/;
  const anchor=(units, re, d2)=>units.find(g=>re.test(ROLE(defOf(g)))) || layer.find('.modular').find(g=>units.length && roomOf(g)===roomOf(units[0]) && defOf(g).d2===d2) || null;

  // the units a place offers, best first
  function slots(room, row, place){
    const all=kitchenUnits(room), inRow=all.filter(g=>rowOf(defOf(g))===row);
    const free=g=>row==='tall' ? true : !KEEP.test(ROLE(defOf(g)));
    const plainFirst=l=>l.sort((p, q)=>(PLAIN.test(ROLE(defOf(q))) ? 1 : 0)-(PLAIN.test(ROLE(defOf(p))) ? 1 : 0));
    const hob=anchor(all.filter(g=>rowOf(defOf(g))==='base'), /Hob/, 'hob'), sink=anchor(all.filter(g=>rowOf(defOf(g))==='base'), /Sink/, 'sink');
    const over=a=>a ? inRow.filter(g=>sameLine(g, a) || (((Math.round(g.rotation())%360)+360)%360===((Math.round(a.rotation())%360)+360)%360 && Math.abs(alongOf(g)-alongOf(a))<(wOf(g)+wOf(a))/2)) : [];
    const beside=a=>a ? plainFirst(inRow.filter(g=>g!==a && free(g) && (touching(g, a) || (row!=='base' && over(a).includes(g))))) : [];
    switch(place){
      case 'under_sink': return inRow.filter(g=>/Sink/.test(ROLE(defOf(g))));
      case 'under_hob': return inRow.filter(g=>/Hob/.test(ROLE(defOf(g))));
      case 'over_sink': return over(sink).filter(g=>!/Corner|Blind/.test(ROLE(defOf(g))));
      case 'over_hob': return over(hob).filter(g=>!/Corner|Blind/.test(ROLE(defOf(g))));
      case 'beside_hob': { const l=beside(hob); if(l.length || !hob) return l;
        // nothing free touches the hob unit: the nearest free unit on its line
        return inRow.filter(g=>free(g) && sameLine(g, hob)).sort((p, q)=>Math.abs(alongOf(p)-alongOf(hob))-Math.abs(alongOf(q)-alongOf(hob))); }
      case 'beside_sink': return beside(sink);
      case 'corner': return inRow.filter(g=>/Corner|Blind/.test(ROLE(defOf(g))));
      case 'run_end': return plainFirst(inRow.filter(g=>free(g) && inRow.filter(o=>o!==g && touching(o, g)).length<2));
      case 'loft': return all.filter(g=>window.HL_KITCHEN_LOFT_BOX && HL_KITCHEN_LOFT_BOX(g));
      default: return plainFirst(inRow.filter(free));
    }
  }
  // the version of a family for a spot: the same thing in the spot's own kind (a blind corner of the corner's hand),
  // in the opening the old unit has where it is made so
  function variantFor(id, at, place){
    const want=famOf(id); if(!want) return null;
    const main=want.facets.find(F=>!['shutters', 'push', 'glass', 'blindCorner', 'lCorner'].includes(F.id)) || want.facets[0];
    const od=defOf(at), corner=place==='corner', hand=handOf(od);
    let pool=families().filter(f=>f.row===rowOf(od) && (!main || f.facets.some(F=>F.id===main.id)));
    if(corner){
      if(want.facets.some(F=>F.id==='blindCorner' || F.id==='lCorner') && !main) pool=[want];
      const kind=/Blind/.test(ROLE(od)) ? 'blindCorner' : 'lCorner';
      pool=pool.filter(f=>f.facets.some(F=>F.id===kind) && (!hand || handOf(f.d)===hand));
    } else pool=pool.filter(f=>!f.facets.some(F=>F.id==='blindCorner' || F.id==='lCorner'));
    if(!pool.length) return null;
    const op=opening(od), score=f=>(opening(f.d)===op ? 4 : 0)+(f===want ? 2 : 0)+(!!f.d.v3===!!want.d.v3 ? 1 : 0);
    return pool.sort((p, q)=>score(q)-score(p))[0];
  }
  // a width it is made at for the slot: the slot's own where the family is made that wide, else null with why
  function widthFor(f, slotFt){
    const want=mmw(slotFt), R=window.SC_SIZE_RULE ? SC_SIZE_RULE(f.ids[0]) : { fixed:false };
    const exact=f.ids.find(id=>Math.abs(mmw(MODULES[id].wFt)-want)<=2);
    if(R.fixed){ if(R.std.some(w=>Math.abs(w-want)<=2)) return { id:exact || f.ids[0], ft:slotFt }; return { why:`it is made only ${R.std.join(', ')} mm wide, and the spot is ${want} mm` }; }
    const S=window.HL_SIZES && HL_SIZES(f.d, 'w');
    if(S && S.min!=null && (want<S.min-2 || want>S.max+2)) return { why:`it is made ${Math.round(S.min)} to ${Math.round(S.max)} mm wide, and the spot is ${want} mm` };
    if(!S && !exact) return { why:`it is made ${widthsOf(f)} wide, and the spot is ${want} mm` };
    return { id:exact || f.ids[0], ft:slotFt };
  }
  const dist=(p, q)=>Math.hypot(p.x()-q.x(), p.y()-q.y())/FT*304.8;
  // { ok, at (the unit it replaces), id, ft, rules:[ids], notes:[...] } or { ok:false, why, rules }
  function spot(id, room, place){
    const f0=famOf(id); if(!f0) return { ok:false, why:'that unit is not offered for this kitchen' };
    place=PLACES.includes(place) ? place : (f0.facets.flatMap(F=>F.place)[0] || 'anywhere');
    const row=place==='loft' ? 'loft' : /^(over_sink|over_hob)$/.test(place) ? 'wall' : f0.row;
    const isCyl=f0.facets.some(F=>F.id==='cylinder'), rules=['place.swap', 'place.keep', 'place.opening'], notes=[], misses=[];
    let list=slots(room, row==='loft' ? 'loft' : row, place);
    if(place==='corner' && list.length && list.every(g=>/^(kCorner|golaCorner)$/.test(ROLE(defOf(g))))){
      // an L corner keeps its place: beside it instead
      rules.push('corner.l'); const L=list[0]; list=kitchenUnits(room).filter(g=>rowOf(defOf(g))===row && g!==L && touching(g, L) && !KEEP.test(ROLE(defOf(g))));
      notes.push('the corner is an L corner box, which stays: placed beside it'); place='beside_corner';
    }
    if(isCyl){ rules.push('cyl.not-sink'); list=list.filter(g=>!/Sink/.test(ROLE(defOf(g))));
      // of the spots, the one nearest the hob first (cyl.near-hob)
      const hob=anchor(kitchenUnits(room).filter(g=>rowOf(defOf(g))==='base'), /Hob/, 'hob'); if(hob) list.sort((p, q)=>dist(p, hob)-dist(q, hob)); }
    if(!list.length) return { ok:false, why:row==='tall' ? 'this kitchen has no tall unit to put it in place of; a new tall unit takes the place of a base unit, a wall unit and the loft over them, which is not placed by rule yet: place it on the plan' : `no unit ${PLACE_WORDS[place] || 'beside the corner'} in this kitchen to put it in place of`, rules };
    // one of its kind already at the spot: said, not swapped for itself
    const main=f0.facets.find(F=>!['shutters', 'push', 'glass', 'open'].includes(F.id));
    const has=g=>main && facetsOf(defOf(g)).some(F=>F.id===main.id);
    const already=list.filter(has); list=list.filter(g=>!has(g));
    if(!list.length && already.length) return { ok:false, why:`there is one already ${PLACE_WORDS[place] || 'there'}: ${defOf(already[0]).n} (${already[0].getAttr('scid') || 'in the design'})${/blind|corner/i.test(main && main.id) ? '; a corner fitting goes in through Inside on its unit card' : ''}`, rules };
    for(const at of list){
      const f=place==='corner' ? variantFor(id, at, 'corner') : (variantFor(id, at, place) || f0);
      if(!f){ misses.push(`${defOf(at).n}: ${f0.d.n} is not made in a version for this spot`); continue; }
      if(place==='corner') rules.push('corner.hand');
      const w=widthFor(f, wOf(at)); if(!w.id){ misses.push(`${defOf(at).n} (${mmw(wOf(at))} mm): ${w.why}`); continue; }
      if(isCyl){ rules.push('cyl.near-hob'); const hob=anchor(kitchenUnits(room).filter(g=>rowOf(defOf(g))==='base'), /Hob/, 'hob');
        if(hob && !touching(at, hob)) notes.push(`the hob is ${Math.round(dist(at, hob)/10)*10} mm away, centre to centre: a longer pipe`); }
      return { ok:true, at, id:w.id, ft:w.ft, family:f, place, rules:[...new Set(rules)], notes };
    }
    return { ok:false, why:(already.length ? `there is one already ${PLACE_WORDS[place] || 'there'}: ${defOf(already[0]).n} (${already[0].getAttr('scid') || 'in the design'}); ` : '')+(misses.join('; ') || 'no spot fits'), rules };
  }

  /* ---------------- the search ---------------- */
  const stem=w=>w.replace(/(ies)$/, 'y').replace(/(es|s)$/, '');
  const STOP=new Set(['the', 'and', 'with', 'for', 'unit', 'units', 'one', 'some', 'kitchen', 'add', 'put', 'want', 'need', 'please', 'where', 'here', 'there', 'this', 'that', 'cabinet', 'module', 'can', 'any', 'all', 'our', 'from', 'into', 'near', 'next', 'beside']);
  function find(ask, room){
    ask=ask||{}; const words=lc(ask.need).split(/[^a-z0-9]+/).filter(w=>w.length>2 && !STOP.has(w)).map(stem);
    const text=lc(ask.need);
    const scored=families().filter(f=>!ask.row || ask.row==='any' || f.row===ask.row).map(f=>{
      const fw=f.facets.flatMap(F=>F.words), name=lc(f.d.n);
      let s=0; f.facets.forEach(F=>{ if(F.words.some(w=>w.includes(' ') ? text.includes(w) : words.includes(stem(w)))) s+=10; });
      words.forEach(w=>{ if(name.includes(w)) s+=3; });
      const pl=placesOf(f); if(ask.place && ask.place!=='anywhere' && pl.includes(ask.place)) s+=4;
      if(ask.place && f.facets.some(F=>F.only) && !pl.includes(ask.place)) s-=12;          // a sink or hob unit only where its job is
      if(ask.place==='corner' && f.facets.some(F=>F.id==='blindCorner' || F.id==='lCorner')) s+=2;
      if(f.d.v3) s+=1;
      return [s, f]; }).filter(([s])=>s>0).sort((p, q)=>q[0]-p[0]);
    // one family a kind (handle, G-profile and Gola versions of the same thing count once: the spot picks the opening)
    const seen=new Set(), top=[];
    for(const [s, f] of scored){ const k=f.facets.map(F=>F.id).join('+')+'|'+f.row+'|'+(handOf(f.d)||''); if(seen.has(k)) continue; seen.add(k); top.push(f); if(top.length>=6) break; }
    return top.map(f=>{ const sp=room ? spot(f.ids[0], room, ask.place) : null;
      return { family:f, describe:describe(f), spot:sp }; });
  }

  window.SCUnitIntent={ FACETS, PLACE_RULES, PLACES, PLACE_WORDS, describe, families, find, spot, rowOf };
})();
