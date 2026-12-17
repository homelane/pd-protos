/* ===================== SpaceCraft: does the home look like one home ("looks right") =====================
   PD, 11 Dec 2026 (docs/32_anybody.html): a design passed the 78 rules with a black wardrobe, a different wood in every
   room and a living room at 6% of its budget against about 15% in homes like it. The rules measured how a home is built
   and laid, not whether it looks right. These rules do, in words a sales person can act on.
   "Let's start with all rules as good-to-haves. Let's review the set of rules and then determine what can move into
   must-haves" (PD, 11 Dec 2026): every rule here is a good-to-have until PD moves one. They are rows in js/rules.js (the
   register: look.no-black, look.no-white, look.one-wood, money.room-share); the checks are here, called by its review.
     look.no-black      no black front unless it was asked for (PD, 11 Dec 2026: black makes a space smaller)
     look.no-white      no white front unless it was asked for (PD, 15 Oct 2026: no brief or design carries white)
     look.one-wood      one wood among a room's built-in fronts: two woods side by side fight; a wood with a plain colour is fine
     money.room-share   the kitchen, the bedrooms and the living room each near the share of the budget homes like this one
                        gave it (engine/room_budget.js): under half of it, the room looks bare; over its cap, it takes from the others
   "Asked for": the colour is in what the family said (the brief's words, their own lines in the meeting, the notes), or the
   unit wears a look the brief chose (signals.styles). A picked colour is kept.
   Headless-safe: only reads the canvas; nothing runs at load. */
(function(){
  if(typeof window==='undefined') return;
  const FIN=()=>(typeof FINISHES!=='undefined' ? FINISHES : {});
  const def=g=>(typeof MODULES!=='undefined' ? MODULES : {})[g.getAttr('modType')]||{};
  const role=g=>(def(g).hl||{}).role||'';
  const lab=r=>(r && r.getAttr && r.getAttr('roomLabel'))||'the home';
  const lakh=n=>'₹'+(Math.round(n/1e4)/10).toString().replace(/\.0$/,'')+'L';
  // a built-in's front: units with a catalogue front, not appliances, counters, curtains or wall cladding
  const isFront=g=>{ const d=def(g); return !!d.hl && !['hob','sink','chimney','hlcurtain','hlslab'].includes(d.d2) && !d.closureOf
    && !/Panel$|^wallPanel|^flutedPanel|^wallTrim|^dado|[Ff]iller|^loftSide|^loftBase|^loftTop/.test(role(g)); };
  const lum=hex=>{ const c=parseInt(String(hex||'').replace('#',''),16); if(isNaN(c)) return null; return (0.2126*((c>>16)&255)+0.7152*((c>>8)&255)+0.0722*(c&255))/255; };
  const finishOf=g=>{ const k=g.getAttr('finish'); if(!k) return null; if(/^#[0-9a-f]{6}$/i.test(k)) return { key:k, name:`a ${lum(k)<0.1 ? 'black' : lum(k)>0.93 ? 'white' : 'painted'} colour (${k})`, hex:k, wood:false }; const F=FIN()[k]; return F ? { key:k, name:String(F.n||k).replace(/\s*\([^)]*\)\s*$/,''), hex:F.col||null, wood:!!F.wood } : { key:k, name:String(k), hex:null, wood:false }; };
  const WOOD=/wood|oak|walnut|teak|wenge|maple|ash\b|pine|cherry|beech|elm|acacia|veneer|timber|rosewood|sheesham/i;
  const isWood=f=>!!f && (f.wood || WOOD.test(f.name));
  const isBlack=f=>!!f && (/\b(black|jet|ebony|onyx)\b/i.test(f.name) || (lum(f.hex)!=null && lum(f.hex)<0.1 && !isWood(f)));
  const isWhite=f=>!!f && (/\b(white|whitewash|white-?wash)\b/i.test(f.name) || (lum(f.hex)!=null && lum(f.hex)>0.93 && !isWood(f)));
  // what the family said, for a colour they asked for (never what they want to avoid): the brief's words, the customer's own
  // lines in the meeting (not the options shown to them, in brackets), and the notes; "not the white" says nothing for white
  const NEG=/\b(no|not|avoid|never|nothing|without|hate|dislike)\s+(?:\w+\s+){0,2}?(black|white)\b/gi;
  function said(){
    const cu=(typeof currentCustomer!=='undefined' && currentCustomer) || {}, sg=cu.signals||{}, out=[];
    Object.keys(sg).forEach(k=>{ if(/avoid|dislike|never|not/i.test(k)) return; const v=sg[k]; if(typeof v==='string') out.push(v); else if(Array.isArray(v)) out.push(...v.filter(x=>typeof x==='string')); });
    out.push(String((cu.transcript||{}).text||'').replace(/\[[^\]]*\]/g, ''), String((cu.salesCall||{}).notes||''), String(cu.briefNotes||''));
    return out.join(' ').replace(NEG, ' ').toLowerCase();
  }
  // a look the brief chose (signals.styles: its kitchen, wardrobe and TV styles) is the family's pick, colours and all
  function picked(){
    const st=(((typeof currentCustomer!=='undefined' && currentCustomer) || {}).signals||{}).styles||{}, ids=[];
    const walk=v=>{ if(typeof v==='string') ids.push(v); else if(v && typeof v==='object') Object.values(v).forEach(walk); }; walk(st);
    return ids.filter(Boolean);
  }
  const fromPick=(f, pk)=>pk.some(id=>String(f.key).includes(id));
  const ids=list=>list.map(g=>g.getAttr('scid')).filter(Boolean);

  // the rooms of each share, as js/budget_fit.js counts them
  const isKitchen=r=>!!r && r.getAttr('rtype')==='kitchen', isBedroom=r=>!!r && ['bed','dress'].includes(r.getAttr('rtype'));
  const isLiving=r=>!!r && !isKitchen(r) && !isBedroom(r) && (r.getAttr('rtype')==='vestibule' || (window.SCSpace ? SCSpace.isLiving(r) : /^(living|dining)$/.test(r.getAttr('rtype')||'')));
  function shares(){
    const S=window.SCBudgetFit, H=window.HL_SHARE; if(!S || !H || !H.whole || !H.whole()) return [];
    const b=S.woodBudget ? S.woodBudget() : S.budget(); if(!(b>0)) return [];
    const sp=S.split ? S.split() : null; if(!sp) return [];
    const R=layer.find('.room'), out=[];
    if(sp.kitchenTarget) out.push({ key:'kitchen', label:'the kitchen', rooms:R.filter(isKitchen), share:sp.kitchenTarget, max:sp.kitchenMax||sp.kitchenTarget+0.05 });
    const hr=sp.home && !sp.home.fallback && sp.home.rooms;
    if(hr && hr.bedrooms && hr.bedrooms.share>0) out.push({ key:'bedrooms', label:'the bedrooms', rooms:R.filter(isBedroom), share:hr.bedrooms.share, max:hr.bedrooms.max });
    if(hr && hr.living && hr.living.share>0) out.push({ key:'living', label:'the living room', rooms:R.filter(isLiving), share:hr.living.share, max:hr.living.max });
    return out.filter(g=>g.rooms.length).map(g=>Object.assign(g, { budget:b, pays:S.roomsPay(g.rooms, undefined, true) }));
  }

  /** The looks-right checks, as issues of the review (js/rules.js reviewNow passes its own issue()). */
  function check(issue){
    const mods=layer.find('.modular').filter(isFront); if(!mods.length) return;
    const words=said(), pk=picked(), byRoom=new Map();
    mods.forEach(g=>{ const r=typeof roomOf==='function' ? roomOf(g) : null, f=finishOf(g); if(!f) return; if(!byRoom.has(r)) byRoom.set(r, []); byRoom.get(r).push({ g, f }); });
    byRoom.forEach((list, r)=>{
      const black=list.filter(x=>isBlack(x.f) && !fromPick(x.f, pk)), white=list.filter(x=>isWhite(x.f) && !fromPick(x.f, pk));
      if(black.length && !/\bblack\b/.test(words)) issue('look.no-black', lab(r), `${lab(r)} has ${black.length} front${black.length>1?'s':''} in ${[...new Set(black.map(x=>x.f.name))].join(', ')}, and nobody asked for black.`, 'Change them to a warmer or lighter shade, unless the family wants black.', { ids:ids(black.map(x=>x.g)) });
      if(white.length && !/\bwhite\b/.test(words)) issue('look.no-white', lab(r), `${lab(r)} has ${white.length} front${white.length>1?'s':''} in ${[...new Set(white.map(x=>x.f.name))].join(', ')}, and nobody asked for white.`, 'Pick a colour of the home\'s look instead, unless the family wants white.', { ids:ids(white.map(x=>x.g)) });
      const woods=[...new Set(list.filter(x=>isWood(x.f)).map(x=>x.f.name))];
      if(woods.length>1) issue('look.one-wood', lab(r), `${lab(r)} has ${woods.length} different woods side by side: ${woods.join(', ')}.`, 'Keep one wood in the room and pair it with a plain colour.', { ids:ids(list.filter(x=>isWood(x.f)).map(x=>x.g)) });
    });
    shares().forEach(G=>{ const pct=G.pays/G.budget;
      if(pct<G.share/2) issue('money.room-share', G.label, `${G.label[0].toUpperCase()+G.label.slice(1)} ${G.key==='bedrooms'?'come':'comes'} to ${lakh(G.pays)}, ${Math.round(100*pct)}% of the ${lakh(G.budget)} the budget leaves for woodwork; homes like this one give it about ${Math.round(100*G.share)}%. It will look bare next to the rest.`, `Add to ${G.label} (a fuller layout, its main piece, storage) or move budget from the other rooms.`);
      else if(pct>G.max) issue('money.room-share', G.label, `${G.label[0].toUpperCase()+G.label.slice(1)} ${G.key==='bedrooms'?'come':'comes'} to ${lakh(G.pays)}, ${Math.round(100*pct)}% of the ${lakh(G.budget)} the budget leaves for woodwork, over the ${Math.round(100*G.max)}% homes like this one give it at most.`, `Make ${G.label} simpler, or the other rooms will be short.`); });
  }
  window.SCLooksRight={ check, isBlack, isWhite, isWood, finishOf };
})();
