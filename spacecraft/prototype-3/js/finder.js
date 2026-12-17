/* ===================== SpaceCraft Canvas: the Add panel, find anything to add =====================
   Everything the catalogue holds, organised like SketchUp's Components panel and searched in plain words:
   - Folders by room, then by kind (Kitchen > Base units, Living > Seating, Walls > Wallpaper ...), with a path to
     step back up; In this design (what is placed, room by room, click to select it); Recent (what was added lately).
   - A list that reads: each item's name, its size in mm, its price and whether it can be had (store price, estimate,
     styling, made to fit, new, discontinued, no room here), with an icon for its kind. Pictures are one click away
     (the grid view), never needed to tell one item from another.
   - Search says what it understood: "a 2-seater under 40k for the living room" becomes Living, under Rs 40,000 and
     the words left (2-seater); also sizes (under 6 ft wide, 1800 wide), "fits", "new", "cheapest", "compact", kinds
     (props, units, styles) and everyday words (couch, almirah, telly, cooktop). Each understood part is a chip to take
     off. What it can't answer goes to design chat, in one click, with the same words.
   - Adding goes where the designer is working: a room selected, furniture on a free spot of its floor, a unit on the
     wall with the most free run, a prop on the selected unit (a lamp on a bedside) or on a surface that suits it; or
     drag an item onto the plan: it lands where it is dropped (a unit on the nearest wall, a piece backed to a wall it
     is near, a prop on what it is dropped on). "/" opens the panel with the cursor in the search.
   Design chat (js/chat.js) offers its choices from the same index and places the chosen one with the same add.
   Loaded after js/hl_reveal.js (whose palette this replaces), js/catalogue_sync.js, js/unit_tools.js and js/kitchen_styles.js. */
(function(){
  const esc=s=>String(s==null?'':s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const inr=n=>'₹'+Math.round(n).toLocaleString('en-IN');
  const toast=(h,ms)=>{ if(window.SCHomes && SCHomes.toast) SCHomes.toast(h,ms); };
  const MM=ft=>Math.round((ft||0)*304.8);
  const locked=()=>window.SCLock && SCLock.locked();
  const KINDS=[['furniture','Furniture'],['prop','Props'],['style','Styles'],['unit','Units'],['appliance','Appliances'],['surface','Paint and wallpaper']];
  const KIND_N=Object.fromEntries(KINDS);
  const ROOMS=['Kitchen','Living','Dining','Bedroom','Bathroom','Foyer','Walls'];
  // the finder's room for a room on the plan (what is made for it comes first when it is selected)
  const roomKind=r=>{ const t=(r && r.getAttr('rtype'))||'', n=((r && r.getAttr('roomLabel'))||'').toLowerCase();
    return /kitchen|utility/.test(t) || /kitchen|utility/.test(n) ? ['Kitchen'] : /living|dining/.test(t) || /living|dining/.test(n) ? ['Living','Dining'] : /bed|dress/.test(t) || /bed|dress/.test(n) ? ['Bedroom']
      : /toilet|bath|powder/.test(t) || /toilet|bath|pow/.test(n) ? ['Bathroom'] : /vestibule|foyer|passage/.test(t) || /foyer|passage/.test(n) ? ['Foyer','Living'] : []; };

  /* ---------------- the index: one entry for everything that can be added ---------------- */
  // everyday words for catalogue words (each also matches itself)
  const SYN={ couch:'sofa', settee:'sofa', sectional:'sofa sectional', telly:'tv', television:'tv', cot:'bed', almirah:'wardrobe', closet:'wardrobe', cupboard:'wardrobe cabinet',
    fridge:'refrigerator', stove:'hob', cooktop:'hob', gas:'hob', hood:'chimney', basin:'vanity sink', washbasin:'vanity', pooja:'puja', mandir:'puja', temple:'puja',
    desk:'study desk', dressing:'dresser', centre:'coffee', center:'coffee', dinner:'dining', greenery:'plant', light:'lamp', painting:'art', picture:'art frame', poster:'art',
    bar:'crockery', books:'books', bookshelf:'shelf display', shelves:'shelf', pantry:'tall', microwave:'microwave', otg:'oven', drawers:'drawer', mirror:'mirror',
    counter:'counter', countertop:'counter', worktop:'counter', panel:'panelling panel', shoes:'shoe', entry:'foyer', entrance:'foyer', chair:'chair', armchair:'chair lounge',
    table:'table', bedside:'bedside bedroom', nightstand:'bedside bedroom', towel:'towels', soap:'soap', plants:'plant', vase:'vase', kettle:'kettle', candle:'candles', handleless:'handleless gola', glass:'glass' };
  const words=s=>String(s||'').replace(/([a-z])([A-Z])/g,'$1 $2').toLowerCase().replace(/[^a-z0-9₹]+/g,' ').split(' ').filter(Boolean);
  const stem=w=>w.length>4 && /ies$/.test(w) ? w.slice(0,-3)+'y' : w.length>3 && /[^s]s$/.test(w) ? w.slice(0,-1) : w;
  const roomOfZone={ kitchen:'Kitchen', living:'Living', wall:'Walls', bedroom:'Bedroom', bath:'Bathroom' };
  const roomOfCat={ Beds:'Bedroom', Seating:'Living', Tables:'Living', TV:'Living', Decor:'Living', Dining:'Dining', Kitchen:'Kitchen', Storage:'Living', Lighting:'Living', Appliances:'Kitchen' };
  const fixedRole=role=>/Filler|^loft|Loft$|loftSide|loftBase/.test(role||'');
  const UNIT_TAGS=h=>[h.glass ? 'glass' : '', /^gola/.test(h.role||'') ? 'handleless gola' : '', /Lift/.test(h.role||'') ? 'lift up' : '', /Sliding/.test(h.role||'') ? 'sliding' : '',
    /Drawer/.test(h.role||'') ? 'drawers' : '', /Corner|Blind/.test(h.role||'') ? 'corner' : '', h.own_top ? 'own top' : '', h.basin ? 'basin' : ''].join(' ');
  let INDEX=[], NEW=new Set();
  // a kit box's unit with the front homes chose most on it, in an opening (Handle, G-profile, Gola), V3's when V3 makes it
  const looksOfJob=job=>((window.SC_KITCHEN_KIT||{}).looks||[]).filter(l=>l.job ? l.job===job : ['base','sink','hob'].includes(job));
  function boxUnit(job, grip){ const KK=window.SC_KITCHEN_KIT; if(!KK) return null;
    const l=looksOfJob(job).find(x=>KK.pick[`${job}::${grip}::${x.key}`]); if(!l) return null; const id=KK.pick[`${job}::${grip}::${l.key}`];
    const v=window.SCV3 && SCV3.on && SCV3.idFor ? SCV3.idFor(id) : id; return v && MODULES[v] ? v : (MODULES[id] ? id : null); }
  // the opening most of a kitchen's units are in
  function gripOf(room){ const KK=window.SC_KITCHEN_KIT; if(!KK || !room) return 'Handle'; const n={};
    layer.find('.modular').filter(g=>roomOf(g)===room).forEach(g=>{ const m=MODULES[g.getAttr('modType')]||{}, it=KK.items[(m.v3 && m.v3.of) || (m.hl && m.hl.id) || g.getAttr('modType')]; if(it) n[it[1]]=(n[it[1]]||0)+1; });
    return Object.keys(n).sort((a,b)=>n[b]-n[a])[0] || 'Handle'; }
  function build(){
    const out=[], rel=(window.SCCatalogue && SCCatalogue.release && SCCatalogue.release()) || null;
    NEW=new Set(((rel && rel.added) || []).map(a=>a.code));
    // made-to-measure units, and the hob, sink and chimney
    const items=new Set([...(((window.HL_CATALOGUE||{}).items)||[]), ...(((window.HL_CATALOGUE||{}).furnishings)||[])].map(x=>x.id));   // units, and curtains and blinds made to a window
    (typeof MOD_ORDER!=='undefined' ? MOD_ORDER : Object.keys(MODULES)).forEach(id=>{ const m=MODULES[id]; if(!m) return;
      const h=m.hl || null, appl=['hob','sink','chimney'].includes(m.d2); if(window.HL_MODE && !appl && !(h && items.has(id))) return;   // catalogue units, not the closures made for them
      if(h && /Preset$/.test(h.group||'')) return;                                                   // the presets come with a reveal, not one by one
      const room=h ? (h.room==='living' ? 'Living' : h.group==='Foyer' ? 'Foyer' : h.room) : (m.room || 'Kitchen');
      const price=m.pricePerFt ? m.pricePerFt : (m.price || (typeof unitPrice==='function' ? unitPrice(m, m.wFt, m.heightFt, m.depthFt, 'premium', {}) : 0));
      out.push({ key:'m:'+id, id, kind:appl ? 'appliance' : 'unit', name:h ? h.name : m.n, room, group:h ? h.group : (m.kind||''), code:h ? h.code : '',
        w:h ? h.w_mm : MM(m.wFt), d:h ? h.d_mm : MM(m.depthFt), h:h ? h.h_mm : MM(m.heightFt), run:m.kind==='run',
        price, per:m.pricePerFt ? 'ft' : null, pk:appl ? 'brand' : 'unit', basis:h ? (h.price_basis||'') : '',
        status:(m.discontinued || (h && h.closed)) ? 'gone' : (h && fixedRole(h.role)) ? 'fixed' : 'live', closed:!!(h && h.closed && !m.discontinued), because:h && h.closed_because,
        isNew:!!(h && NEW.has(h.code)), mat:h ? (h.materials||'') : (m.mat||''),
        text:[h&&h.name, m.n, h&&h.code, h&&h.group, h&&h.role, room, appl ? 'appliance '+m.d2 : 'unit cabinet', h ? UNIT_TAGS(h) : '', h&&h.materials].join(' ') });
    });
    // SKU Creator V3's units (js/v3_units.js) with V3 picked: each stands in for the code it makes, whose own entry is
    // kept off the list (PD, 12 Dec 2026: "I don't think it is showing V3. It's still showing V2, so it's hard to get started")
    // One entry a V3 unit (one box and front layout stands for several of the old codes: B3DR, DW-B3DR, B3DR-REGULAR ...),
    // shown by the plainest of its codes and named by what it is
    if(window.SCV3 && SCV3.on && SCV3.ids){ const twins=new Set(), byU={};
      SCV3.ids().forEach(id=>{ const m=MODULES[id], h=m && m.hl; if(!h || !m.v3) return; if(m.v3.of) twins.add(m.v3.of); (byU[m.v3.u]=byU[m.v3.u]||[]).push(id); });
      const plain=id=>{ const c=String(MODULES[id].hl.code||''); return (/^(GP-)?DW-/.test(c) ? 4 : 0)+(/REGULAR/.test(c) ? 2 : 0)+(/-V\d|-SE|-WB/.test(c) ? 1 : 0)+c.length/100; };
      Object.values(byU).forEach(ids=>{ const id=ids.slice().sort((p,q)=>plain(p)-plain(q))[0], m=MODULES[id], h=m.hl, gola=/^G/i.test(m.v3.opening||'');
        const price=m.price || (typeof unitPrice==='function' ? unitPrice(m, m.wFt, m.heightFt, m.depthFt, 'premium', {}) : 0);
        const what=m.v3.label.charAt(0).toUpperCase()+m.v3.label.slice(1), codes=ids.map(x=>MODULES[x].hl.code);
        out.push({ key:'m:'+id, id, kind:'unit', v3:m.v3, gola, name:`${what}${gola ? ', G-profile' : m.v3.opening==='None' ? '' : ', handle'}`, about:`${h.code}${codes.length>1 ? ` and ${codes.length-1} more code${codes.length>2?'s':''}` : ''}`,
          room:h.room, group:h.group, code:h.code, codes, w:h.w_mm, d:h.d_mm, h:h.h_mm,
          price, pk:'unit', basis:h.price_basis||'', status:'live', isNew:false, mat:h.materials||'',
          text:[h.name, ...codes, h.group, h.role, h.room, m.v3.label, m.v3.opening, m.v3.loop, 'v3 unit cabinet', UNIT_TAGS(h)].join(' ') }); });
      out.forEach(e=>{ if(e.kind==='unit' && !e.v3 && twins.has(e.id)) e.twin=true; });
    }
    // the kitchen's boxes (data/kitchen_kit.js): one entry a box, placed with the front homes chose most on it, its
    // front, opening and colour then picked on the unit (PD, 12 Dec 2026: "our entire set of units should just be the
    // base unit, the fundamental piece. We should be able to build out all the different facades and fascia after
    // selecting it. Similarly, for the corner, L corner, it's just about placing that piece and then figuring it out")
    const KK=window.SC_KITCHEN_KIT;
    if(KK && KK.boxes && KK.pick){ let n=0;
      Object.entries(KK.boxes).forEach(([job, name])=>{ const ls=looksOfJob(job), on=ls.filter(l=>KK.pick[`${job}::Handle::${l.key}`]); if(!on.length) return;
        const id=boxUnit(job, 'Handle'), m=id && MODULES[id], h=m && m.hl; if(!h) return;
        const price=m.price || (typeof unitPrice==='function' ? unitPrice(m, m.wFt, m.heightFt, m.depthFt, 'premium', {}) : 0), fr=on.map(l=>l.label);
        out.push({ key:'b:'+job, id, job, box:true, boxN:n++, kind:'unit', v3:m.v3||null, name, about:fr.length>1 ? `${fr.length} fronts to pick after: ${fr.slice(0, 3).join(', ')}${fr.length>3 ? ' ...' : ''}` : fr[0],
          room:'Kitchen', group:h.group, code:'', w:h.w_mm, d:h.d_mm, h:h.h_mm, price, pk:'unit', basis:'', status:'live', isNew:false, mat:h.materials||'',
          text:[name, 'box', job.replace(/-/g, ' '), ...fr, h.group, h.role, 'kitchen unit cabinet'].join(' ') }); });
    }
    // ready-made pieces, appliances and props (one entry a piece: the reveal may point one id at another)
    const seen=new Set();
    const META=typeof SKU_META!=='undefined' ? SKU_META : (window.SKU_META||{});
    Object.keys(META).forEach(k=>{ const s=META[k], c=String(s.c||''); if(c.startsWith('_')) return;
      const o=SKUS[k]; if(!o) return; const id=o.id||k; if(id!==k && SKUS[id]) return; if(seen.has(id)) return; seen.add(id);
      const hl=s.hl||{}, kind=c==='Props' ? 'prop' : c==='Appliances' ? 'appliance' : 'furniture';
      if(hl.notV3) return;   // on Catalogue V3 only V3's furniture is offered (js/v3_sofas.js; PD, 15 Dec 2026: "Just V3 stays here")
      // an appliance goes where SKU Creator says it is used (a geyser the bathroom, a washing machine the utility)
      const room=kind==='prop' ? (roomOfZone[hl.zone] || 'Living') : (kind==='appliance' && hl.room) || roomOfCat[c] || 'Living';
      const live=!!(hl.live && hl.price);
      out.push({ key:'s:'+k, id:k, kind, name:o.name || s.n, room, group:c, code:hl.code || '', w:hl.w_mm || MM(o.w), d:hl.d_mm || MM(o.d), h:hl.h_mm || MM(o.h),
        price:kind==='prop' ? (live ? hl.price : 0) : (o.price || 0), pk:kind==='prop' ? 'styling' : live ? 'store' : 'estimate', basis:hl.price_basis || '',
        status:(o.discontinued || hl.closed) ? 'gone' : 'live', closed:!!(hl.closed && !o.discontinued), because:hl.closed_because,
        isNew:!!(hl.code && NEW.has(hl.code)), img:o.perspURL, zone:hl.zone || null, mat:(window.LOOSE_MATERIAL||{})[k] || '',
        text:[o.name, s.n, hl.code, c, room, kind, hl.category, hl.prop, hl.role, hl.type, hl.brand, Object.values(hl.params||{}).join(' '), kind==='prop' ? 'decor styling accessory' : ''].join(' ') });
    });
    // paint shades and wallpapers: applied to the selected room
    // paint: the one-colour paint SKUs when there are any (an older many-colour SKU otherwise), each colour once
    const SF=((window.HL_CATALOGUE||{}).surfaces)||[], PT=SF.filter(x=>x.role==='paint'), PT1=PT.filter(x=>(x.shades||[]).length===1), seenPaint=new Set();
    SF.forEach(sf=>{
      if(sf.role==='paint' && (!PT1.length || PT1.includes(sf))) (sf.shades||[]).filter(sh=>!seenPaint.has(sh.code) && seenPaint.add(sh.code)).forEach(sh=>out.push({ key:'p:'+sh.code, id:sh.code, kind:'surface', name:`${sh.name} paint`, room:'Walls', group:'Paint', hex:sh.hex,
        price:sf.rate_per_sqft, per:'sq ft', pk:'rate', status:'live', text:[sh.name, sf.name, 'paint wall colour color shade'].join(' ') }));
      if(sf.role==='wallpaper') out.push({ key:'w:'+sf.id, id:sf.id, kind:'surface', name:sf.name.replace(/^Wallpaper, /,'')+' wallpaper', room:'Walls', group:'Wallpaper', hex:sf.hex,
        wp:(typeof wallpaperURL==='function' ? wallpaperURL(sf) : null), price:sf.rate_per_sqft, per:'sq ft', pk:'rate', status:'live', isNew:NEW.has(sf.code), text:[sf.name, sf.code, 'wallpaper feature wall'].join(' ') });
    });
    // kitchen, wardrobe and TV unit styles (js/kitchen_styles.js): adding one paints the kitchen, the bedroom's
    // wardrobes (the one being worked in, else every bedroom) or the TV wall in it
    if(window.SCStyles) SCStyles.list('all').forEach(st=>{ const sr=SCStyles.roomOf(st), K=sr==='kitchen', W=sr==='wardrobe', pl=SCStyles.places(st);
      const two=W ? !!(st.second && st.second.hex && SCStyles.PATTERN[st.pattern]) : !!(st.base && st.wall && st.base.hex!==st.wall.hex), pend=pl.some(p=>p.shade.code_pending);
      out.push({ key:'k:'+st.id, id:st.id, kind:'style', styleRoom:sr, name:st.name, room:K ? 'Kitchen' : W ? 'Bedroom' : 'Living', group:K ? 'Kitchen style' : W ? 'Wardrobe style' : 'TV unit style',
        status:st.closed ? 'gone' : 'live', closed:!!st.closed, because:st.closed_because, pk:'look', style:st, two, pend, isNew:NEW.has('style:'+st.code),
        text:[st.name, st.description, (st.moods||[]).join(' '), st.backsplash, two ? 'two tone two-tone 2 tone dual' : 'one colour single colour',
          K ? 'kitchen style colour scheme' : W ? 'wardrobe style colour scheme bedroom shutters' : 'tv unit style entertainment unit colour scheme living tv wall',
          W && SCStyles.PATTERN[st.pattern] ? SCStyles.PATTERN[st.pattern] : '', ...pl.map(p=>`${p.shade.name} ${p.shade.finish} ${p.shade.stone||''}`)].join(' ') }); });
    out.forEach(e=>{ e.path=folderOf(e); e.text+=' '+e.path.join(' '); e.hay=[...new Set(words(e.text).map(stem))]; e.nameW=words(e.name).map(stem); });
    INDEX=out; return out;
  }

  /* ---------------- search ---------------- */
  function tokens(q){ return words(q).map(t=>({ t:stem(t), alts:[stem(t), ...words(SYN[t]||'').map(stem)] })); }
  const hit=(alt, list)=>list.some(w=>w===alt || w.startsWith(alt) || (alt.length>=4 && w.includes(alt)));
  // every word must match (AND); with none that match them all, the items that match most of them (closest)
  function search(q, f){
    f=f||{}; const T=tokens(q), pool=INDEX.filter(e=>(!f.kind || e.kind===f.kind) && (!f.room || e.room===f.room) && (f.gone || e.status!=='gone' || T.length));
    if(!T.length) return { list:pool, exact:true };
    const score=e=>{ let n=0, s=0; T.forEach(({t, alts})=>{ const inName=alts.some(a=>hit(a, e.nameW)), inAny=inName || alts.some(a=>hit(a, e.hay)) || (/^\d+$/.test(t) && [e.w,e.d,e.h].includes(+t));
      if(inAny){ n++; s+=inName ? 3 : 1; } }); if(e.name.toLowerCase().includes(String(q).toLowerCase().trim())) s+=5; return { n, s }; };
    const scored=pool.map(e=>Object.assign({ e }, score(e))).filter(x=>x.n);
    const all=scored.filter(x=>x.n===T.length);
    const rank=(a,b)=>(b.s-a.s) || ((a.e.status==='gone')-(b.e.status==='gone')) || a.e.name.localeCompare(b.e.name);
    if(all.length) return { list:all.sort(rank).map(x=>x.e), exact:true };
    return { list:scored.sort((a,b)=>(b.n-a.n) || rank(a,b)).slice(0, 12).map(x=>x.e), exact:false };
  }

  /* ---------------- where it would go: the target, and whether it fits ---------------- */
  const isRoom=n=>!!(n && n.hasName && n.hasName('room'));
  const isHost=n=>!!(n && n.hasName && (n.hasName('modular') || (n.hasName('sku') && !n.getAttr('prop'))));
  function target(){
    const n=(typeof selected!=='undefined') ? selected : null; if(!n || !n.getLayer || !n.getLayer()) return { room:null, host:null };
    if(isRoom(n)) return { room:n, host:null };
    if(isHost(n)) return { room:roomOf(n), host:n };
    return { room:null, host:null };
  }
  const ov=(a,b,e)=>{ e=e||1; return a.x<b.x+b.w-e && a.x+a.w>b.x+e && a.y<b.y+b.h-e && a.y+a.h>b.y+e; };
  // floor spots: door sweeps and units (furnitureKeepouts), the furniture on the floor; against a wall for the pieces
  // that stand against one (beds, sofas, TVs, storage, fridges), else nearest the middle of the room
  const WALLWARD=/^(Beds|Seating|TV|Storage|Appliances|Kitchen)$/;
  const keepouts=()=>furnitureKeepouts().concat(layer.find('.sku').filter(n=>!n.getAttr('prop') && !((n.getAttr('mountFt')||0)>1.5)).map(boxOf));
  function freeSpot(room, sku, against, KO){
    const o=SKUS[sku]; if(!o || !room) return null;
    KO=KO || keepouts();
    const R={ x:room.x()+WALL_HALF, y:room.y()+WALL_HALF, w:room.width()-2*WALL_HALF, h:room.height()-2*WALL_HALF }, step=FT/2, best=[];
    // rot 0: the front faces +y, so its back is on the top wall; 180 bottom; 90 right; 270 left
    [[0,'T'],[180,'B'],[90,'R'],[270,'L']].forEach(([rot, side])=>{ const t=rot%180!==0, W=(t?o.d:o.w)*FT, D=(t?o.w:o.d)*FT;
      if(W>R.w+1 || D>R.h+1) return;
      for(let x=R.x; x<=R.x+R.w-W+0.5; x+=step) for(let y=R.y; y<=R.y+R.h-D+0.5; y+=step){
        const b={ x, y, w:W, h:D }; if(KO.some(k=>ov(b, k, 2))) continue;
        const gap=side==='T' ? y-R.y : side==='B' ? R.y+R.h-(y+D) : side==='L' ? x-R.x : R.x+R.w-(x+W);
        const mid=Math.hypot(x+W/2-(R.x+R.w/2), y+D/2-(R.y+R.h/2));
        best.push({ cx:x+W/2, cy:y+D/2, rot, score:against ? gap*4+mid*0.2 : mid });
      } });
    best.sort((a,b)=>a.score-b.score); return best[0] || null;
  }
  // a unit: the widest free run on a wall at its own height (units below a wall unit don't count against it)
  const band=d=>{ const lo=d.mountFt||d.baseFt||0; return [lo, lo+(d.heightFt||0)]; };
  // the units in a room, by wall, with the height each takes (measured once a render: roomOf is not cheap)
  const unitsIn=room=>layer.find('.modular').filter(g=>roomOf(g)===room).map(g=>{ const side=modSide(g), [a,b]=band(MODULES[g.getAttr('modType')]||{});
    const c=(side==='T'||side==='B') ? g.x()-room.x() : g.y()-room.y(), h=g.getAttr('wft')*FT/2; return { side, a, b, s:[c-h, c+h] }; })
    // and loose furniture within a unit's depth (2 ft) of a wall takes that stretch of it from the floor up (a bed's head on
    // the wall: a dresser is never laid into it; PD, 14 Dec 2026)
    .concat(layer.find('.sku').filter(n=>!n.getAttr('prop') && roomOf(n)===room).flatMap(n=>{ const b=n.getClientRect({ relativeTo:layer }), x0=room.x(), y0=room.y(), W=room.width(), H=room.height(), near=2*FT;
      const S=SKUS[n.getAttr('skuId')]||{}, top=S.h||3, out=[];
      if(b.y-y0<near) out.push({ side:'T', a:0, b:top, s:[b.x-x0, b.x+b.width-x0] }); if(y0+H-(b.y+b.height)<near) out.push({ side:'B', a:0, b:top, s:[b.x-x0, b.x+b.width-x0] });
      if(b.x-x0<near) out.push({ side:'L', a:0, b:top, s:[b.y-y0, b.y+b.height-y0] }); if(x0+W-(b.x+b.width)<near) out.push({ side:'R', a:0, b:top, s:[b.y-y0, b.y+b.height-y0] });
      return out; }));
  function wallGaps(room, id, units){
    const def=MODULES[id], [lo,hi]=band(def), out=[]; units=units || unitsIn(room);
    ['T','B','L','R'].forEach(side=>{ const [c0,c1]=longestClearOnSide(room, side, { ignoreWindows:hi<3.2 });
      const occ=units.filter(u=>u.side===side && u.a<hi-0.05 && u.b>lo+0.05).map(u=>u.s).sort((p,q)=>p[0]-q[0]);
      let cur=c0; occ.forEach(([a,b])=>{ if(a>cur) out.push({ side, a:cur, b:Math.min(a,c1), occ }); cur=Math.max(cur,b); }); if(cur<c1) out.push({ side, a:cur, b:c1, occ });
    });
    return out.filter(g=>g.b>g.a);
  }
  function fits(e, room, cx){
    if(!room || e.status==='gone') return null;
    if(e.kind==='unit' || (e.kind==='appliance' && e.key[0]==='m')){ const def=MODULES[e.id], need=(def.kind==='run' ? (def.minLenFt||2) : def.wFt)*FT-1; return wallGaps(room, e.id, cx && cx.units).some(g=>g.b-g.a>=need); }
    if(e.kind==='furniture' || e.kind==='appliance') return !!freeSpot(room, e.id, false, cx && cx.KO);
    return null;
  }

  /* ---------------- adding ---------------- */
  const last=sel=>layer.find(sel).slice(-1)[0];
  // the wall of a room nearest a point, and how far along it the point is
  function nearestWall(room, at){
    const d={ T:at.y-room.y(), B:room.y()+room.height()-at.y, L:at.x-room.x(), R:room.x()+room.width()-at.x }, side=Object.keys(d).sort((a,b)=>d[a]-d[b])[0];
    return { side, gap:d[side], along:(side==='T'||side==='B') ? at.x-room.x() : at.y-room.y(), len:(side==='T'||side==='B') ? room.width() : room.height() };
  }
  const ROT={ T:0, B:180, L:270, R:90 };                                                      // the back on that wall, the front into the room
  function addUnit(id, room, at){
    const def=MODULES[id], n0=layer.find('.modular').length;
    if(!room){ addModule(id); return layer.find('.modular').length>n0 ? { node:last('.modular') } : null; }
    const wpx=(def.kind==='run' ? Math.max(def.minLenFt||2, Math.min(def.lenFt||4, 4)) : def.wFt)*FT; let best=null;
    // a TV panel behind the TV wherever it is dropped, wall panelling behind the TV or the bed unless dropped at a wall
    // (js/rules_complete.js HL_PANEL_SPOT; PD, 21 Oct 2026: it took the longest free run, on another wall)
    const spot=window.HL_PANEL_SPOT && (!at || (window.HL_IS_TV_PANEL && HL_IS_TV_PANEL(def))) && HL_PANEL_SPOT(id, room);
    if(spot){ at=null; best={ side:spot.side, ctr:spot.ctr }; }
    if(at){ const w=nearestWall(room, at), c=Math.max(wpx/2+WALL_HALF, Math.min(w.len-wpx/2-WALL_HALF, w.along));
      const n=placeModAt(id, room, w.side, c, wpx/FT);
      const peers=layer.find('.modular').filter(g=>g!==n && roomOf(g)===room && (MODULES[g.getAttr('modType')]||{}).hl);
      if(peers.length && def.hl){ n.setAttrs({ finish:peers[0].getAttr('finish'), grade:peers[0].getAttr('grade') }); redrawModule(n); repriceModule(n); }
      return { node:n }; }
    if(!spot) wallGaps(room, id).filter(g=>g.b-g.a>=wpx-1).forEach(g=>{
      const touchL=g.occ.some(o=>Math.abs(o[1]-g.a)<2), touchR=g.occ.some(o=>Math.abs(o[0]-g.b)<2);         // butt up to a run already there
      const ctr=touchL ? g.a+wpx/2 : touchR ? g.b-wpx/2 : (g.a+g.b)/2, score=(g.b-g.a)+(touchL||touchR ? 1e5 : 0);
      if(!best || score>best.score) best={ side:g.side, ctr, score }; });
    if(!best){ const [a,b]=longestClearOnSide(room, 'T'); const n=placeModAt(id, room, 'T', (a+b)/2, wpx/FT); return n ? { node:n, note:`No wall in ${room.getAttr('roomLabel')} has a free run for it: it overlaps, so move it into place.` } : null; }
    const n=placeModAt(id, room, best.side, best.ctr, wpx/FT);
    const peers=layer.find('.modular').filter(g=>g!==n && roomOf(g)===room && (MODULES[g.getAttr('modType')]||{}).hl);
    if(peers.length && def.hl){ n.setAttrs({ finish:peers[0].getAttr('finish'), grade:peers[0].getAttr('grade') }); redrawModule(n); repriceModule(n); }
    return { node:n };
  }
  function addPiece(id, room, inQuote, at){
    const n0=layer.find('.sku').length; addSku(id, inQuote!==false); if(layer.find('.sku').length===n0) return null;
    const n=last('.sku');
    if(at){ n.position(at);
      if(room && WALLWARD.test((SKU_META[id]||{}).c||'')){ const w=nearestWall(room, at), o=SKUS[id]||{};
        if(w.gap<3*FT){ n.rotation(ROT[w.side]); const half=(o.d||2)*FT/2+WALL_HALF;                       // dropped near a wall: its back on it
          n.position(w.side==='T' ? { x:at.x, y:room.y()+half } : w.side==='B' ? { x:at.x, y:room.y()+room.height()-half } : w.side==='L' ? { x:room.x()+half, y:at.y } : { x:room.x()+room.width()-half, y:at.y }); } }
      return { node:n }; }
    if(!room) return { node:n };
    const sp=freeSpot(room, id, WALLWARD.test((SKU_META[id]||{}).c||''));
    if(sp){ n.rotation(sp.rot); n.position({ x:sp.cx, y:sp.cy }); return { node:n }; }
    n.position({ x:room.x()+room.width()/2, y:room.y()+room.height()/2 });
    return { node:n, note:`No free floor in ${room.getAttr('roomLabel')} is big enough: it is in the middle, to move.` };
  }
  // a host's top (ft above the floor), as the reveal puts props on it
  function topOf(n){
    if(n.hasName('modular')){ const d=MODULES[n.getAttr('modType')]||{}, c=d.hl && d.hl.counter_top;
      if(c==='kitchen' && MODULES.hlCounter){ const t=window.HL_TOP_UNDER ? HL_TOP_UNDER(n) : null; return (t!=null ? t : MODULES.hlCounter.baseFt)+MODULES.hlCounter.heightFt; }   // the counter on it, as made
      return (d.mountFt||0)+(n.getAttr('hft')||d.heightFt||0)+(c==='vanity' && MODULES.hlVanityTop ? MODULES.hlVanityTop.heightFt : c==='board' && MODULES.hlTvTop ? MODULES.hlTvTop.heightFt : 0); }
    return (n.getAttr('mountFt')||0)+((SKUS[n.getAttr('skuId')]||{}).h||2.5);
  }
  const front=g=>{ const r=g.rotation()*Math.PI/180; return { fx:-Math.sin(r), fy:Math.cos(r), ax:Math.cos(r), ay:Math.sin(r) }; };
  const solidUnit=g=>{ const d=MODULES[g.getAttr('modType')]||{}; return !['hob','sink','chimney','hlslab','hlvtop','hlboard'].includes(d.d2); };
  const propsOn=h=>{ const b=boxOf(h); return layer.find('.sku').filter(p=>p.getAttr('prop') && (()=>{ const pb=boxOf(p), cx=pb.x+pb.w/2, cy=pb.y+pb.h/2; return cx>b.x && cx<b.x+b.w && cy>b.y && cy<b.y+b.h; })()); };
  // hosts in a room that suit a prop's zone: the counter for the kitchen, the vanity for the bath, a bedside for the bedroom,
  // the TV unit or a table in the living; the one with least on it
  const HOST_ROLE={ kitchen:/^(kBase|golaBase|kDrawer|golaDrawer|kCorner|golaCorner|kBlind|golaBlind)/, bath:/^vanity/, bedroom:/^(bedside|study|dresser)/, living:/^(tv|crockery|display|shoeRack|consol)/i };
  function hostIn(room, zone){
    const reach=h=>{ const t=topOf(h); return t>=1.2 && t<=4.6; };
    const mods=layer.find('.modular').filter(g=>roomOf(g)===room && solidUnit(g) && reach(g) && (MODULES[g.getAttr('modType')]||{}).hl);
    const pieces=layer.find('.sku').filter(n=>!n.getAttr('prop') && roomOf(n)===room && /^(Tables|Dining|Storage)$/.test((SKU_META[n.getAttr('skuId')]||{}).c||'') && reach(n));
    const re=HOST_ROLE[zone];
    const pref=re ? mods.filter(g=>re.test((MODULES[g.getAttr('modType')].hl||{}).role||'')) : [];
    const pool=pref.length ? pref : (zone==='living' || !zone) ? pieces.concat(mods) : mods.concat(pieces);
    return pool.sort((a,b)=>propsOn(a).length-propsOn(b).length)[0] || null;
  }
  // what a prop can stand on: a catalogue unit with a top in reach, or a table, dining table, storage piece; wall art hangs over anything
  function surfaceFor(h, zone){
    if(!h) return false; if(zone==='wall') return true;
    if(h.hasName('modular')){ const t=topOf(h); return solidUnit(h) && !!(MODULES[h.getAttr('modType')]||{}).hl && t>=1.2 && t<=4.6; }
    return /^(Tables|Dining|Storage|Kitchen)$/.test((SKU_META[h.getAttr('skuId')]||{}).c||'');
  }
  function addProp(id, room, host, at){
    const o=SKUS[id], zone=((SKU_META[id]||{}).hl||{}).zone;
    if(zone==='stair') host=null;                                                    // a staircase stands on the floor, never on a piece (js/floors.js)
    if(at && !host){ const n0=layer.find('.sku').length; addSku(id, false); if(layer.find('.sku').length===n0) return null;   // dropped on the floor: there
      const p=last('.sku'); p.setAttr('prop', true); p.position(at); return { node:p }; }
    if(host && !surfaceFor(host, zone)){ toast(`The ${esc(hostName(host))} has no top to stand the ${esc(o.name)} on: it goes on a surface in the room.`, 5000); host=null; }
    if(!host && room && zone!=='stair'){
      if(zone==='wall') host=layer.find('.sku').find(n=>roomOf(n)===room && /^(Beds|Seating)$/.test((SKU_META[n.getAttr('skuId')]||{}).c||'')) || layer.find('.modular').find(g=>roomOf(g)===room && /^tv/i.test(((MODULES[g.getAttr('modType')]||{}).hl||{}).role||'')) || null;
      else host=hostIn(room, zone);
    }
    const n0=layer.find('.sku').length; addSku(id, false); if(layer.find('.sku').length===n0) return null;
    const p=last('.sku'); p.setAttr('prop', true);
    if(!host){ if(room) p.position({ x:room.x()+room.width()/2, y:room.y()+room.height()/2 });
      return { node:p, note:room ? `Nothing in ${room.getAttr('roomLabel')} to stand it on: it is on the floor, to move.` : null }; }
    const { fx,fy,ax,ay }=front(host), half=(host.getAttr('dft')||1)/2, w=host.hasName('modular') ? (host.getAttr('wft')||1) : (SKUS[host.getAttr('skuId')]||{}).w||1;
    p.rotation(host.rotation());
    if(zone==='wall'){ p.position({ x:host.x()-fx*(half-0.1)*FT, y:host.y()-fy*(half-0.1)*FT }); p.setAttr('mountFt', Math.max(4.3, topOf(host)+0.4)); return { node:p, on:host }; }
    const back=host.hasName('modular') ? Math.min(half, Math.max((o.d||0.5)/2+0.15, 0.55)) : half, taken=propsOn(host).filter(x=>x!==p).map(boxOf);
    const spots=[0, -0.3, 0.3, -0.15, 0.15, -0.42, 0.42].map(f=>f*w);
    let off=spots[0];
    for(const s of spots){ p.position({ x:host.x()+(ax*s+fx*(half-back))*FT, y:host.y()+(ay*s+fy*(half-back))*FT }); if(!taken.some(t=>ov(boxOf(p), t, 0.5))){ off=s; break; } }
    p.position({ x:host.x()+(ax*off+fx*(half-back))*FT, y:host.y()+(ay*off+fy*(half-back))*FT }); p.setAttr('mountFt', topOf(host));
    return { node:p, on:host };
  }
  const hostName=h=>h ? (h.hasName('modular') ? ((MODULES[h.getAttr('modType')]||{}).hl||{}).name || (MODULES[h.getAttr('modType')]||{}).n : h.getAttr('skuName')) : '';
  // add an index entry where the designer is working (or where design chat says): { node, note } or null
  function add(key, where){
    const e=INDEX.find(x=>x.key===key) || build().find(x=>x.key===key); if(!e) return null;
    if(locked()){ toast('The quotation is locked: unlock it to add to the design.', 4500); return null; }
    if(e.status==='gone'){ toast(e.closed ? `${esc(e.name)} is closed to new designs in the catalogue${e.because ? ` (with ${esc(e.because)})` : ''}: designs that have it keep it.` : `${esc(e.name)} is discontinued: it can't be added.`, 4500); return null; }
    const T=where || target(), room=T.room || null;
    let r=null;
    if(e.kind==='style'){ const a=window.SCStyles && SCStyles.apply(e.id, { quiet:!!(where && where.quiet), room:e.styleRoom!=='kitchen' ? room : null }); return a ? { node:null, style:a } : null; }
    if(e.kind==='surface'){
      if(!room){ toast('Select a room on the plan first: paint and wallpaper go on its walls.', 4000); return null; }
      if(typeof selectNode==='function' && selected!==room) selectNode(room);
      if(e.key[0]==='p' && window.hlSetPaint) hlSetPaint(e.id); else if(window.hlSetWallpaper) hlSetWallpaper(e.id);
      return { node:room };
    }
    if(e.box) r=addUnit((room && boxUnit(e.job, gripOf(room))) || e.id, room, T.at);
    else if(e.key[0]==='m') r=addUnit(e.id, room, T.at);
    // a corner unit into a free corner (js/editor.js seatModule)
    if(r && r.node && room && !T.at && typeof cornerEnd==='function' && cornerEnd(r.node) && typeof seatModule==='function') seatModule(r.node);
    else if(e.kind==='prop') r=addProp(e.id, room, T.host || null, T.at);
    else r=addPiece(e.id, room, T.inQuote, T.at);
    if(!r) return null;
    // an appliance that hangs (a geyser, a purifier, a TV) or stands on the counter goes up to its height (SKU Creator's mount_mm)
    if(e.kind==='appliance' && r.node && r.node.hasName && r.node.hasName('sku')){ const h=(SKU_META[e.id]||{}).hl||{}; if(h.mount_mm && !r.node.getAttr('mountFt')) r.node.setAttr('mountFt', h.mount_mm/304.8); }
    restackFloor(); selectNode(r.node); updateSummary(); layer.batchDraw();
    if(typeof refresh3DIfActive==='function') refresh3DIfActive();
    remember(e.key);
    if(!(where && where.quiet)) toast(`${esc(e.name)} added${r.on ? ` on the ${esc(hostName(r.on))}` : room ? ` to ${esc(room.getAttr('roomLabel'))}` : ''}${e.kind==='prop' ? ' (styling, not in the quote)' : ''}.${r.note ? ' '+esc(r.note) : ''} Ctrl+Z undoes it.`, 5000);
    return r;
  }

  /* ---------------- folders: by room, then by kind (SketchUp's collections) ---------------- */
  const TREE=[
    ['Kitchen', 'Kitchen styles, base, wall and tall units, lofts, appliances', ['Kitchen styles','Base units','Wall units','Tall units','Lofts and fillers','Islands','Appliances','Styling props']],
    ['Living', 'TV unit styles, seating, tables, TV units, storage, puja, plants and decor', ['TV unit styles','Seating','Tables','TV units and panels','Storage and display','Puja units','Plants and decor','Styling props']],
    ['Dining', 'Dining sets and crockery units', ['Dining sets','Crockery units']],
    ['Bedroom', 'Wardrobe styles, beds, wardrobes, lofts, bedside, dresser and study', ['Wardrobe styles','Beds','Wardrobes','Lofts','Bedside, dresser and study','Styling props']],
    ['Bathroom', 'Vanities, geysers and bath styling', ['Vanities','Appliances','Styling props']],
    ['Utility', 'Washing machines', ['Appliances']],
    ['Foyer', 'Shoe racks and foyer units', ['Shoe racks and foyer units']],
    ['Walls', 'Panelling, partitions, paint, wallpaper, wall art', ['Wall panelling','Partitions','Paint','Wallpaper','Wall art']],
    ['Electrical', 'AC, ceiling fans and wall lights, each with its wiring point', ['AC and fans','Wall lights']],
  ];
  const UNIT_FOLDER={ 'Kitchen/Base':['Kitchen','Base units'], 'Kitchen/Wall':['Kitchen','Wall units'], 'Kitchen/Tall':['Kitchen','Tall units'], 'Kitchen/Loft':['Kitchen','Lofts and fillers'], 'Kitchen/Filler':['Kitchen','Lofts and fillers'],
    'Bedroom/Wardrobe':['Bedroom','Wardrobes'], 'Bedroom/Loft':['Bedroom','Lofts'], 'Bedroom/Study':['Bedroom','Bedside, dresser and study'], 'Bedroom/Bedside':['Bedroom','Bedside, dresser and study'],
    'Living/TV unit':['Living','TV units and panels'], 'Living/Display':['Living','Storage and display'], 'Living/Storage':['Living','Storage and display'], 'Living/Crockery':['Dining','Crockery units'],
    'Living/Puja':['Living','Puja units'], 'Living/Foyer':['Foyer','Shoe racks and foyer units'], 'Bathroom/Vanity':['Bathroom','Vanities'], 'Walls/Wall panelling':['Walls','Wall panelling'], 'Walls/Partition':['Walls','Partitions'],
    // SKU Creator V2's units with a place of their own (sc.place.own, 15 Nov 2026)
    'Bedroom/Kids':['Bedroom','Kids units'], 'Bedroom/Bed':['Bedroom','Bed units'], 'Living/Bar':['Dining','Bar units'] };
  const PIECE_FOLDER={ Beds:['Bedroom','Beds'], Seating:['Living','Seating'], Tables:['Living','Tables'], TV:['Living','TV units and panels'], Dining:['Dining','Dining sets'], Kitchen:['Kitchen','Islands'],
    Decor:['Living','Plants and decor'], Storage:['Living','Storage and display'], Lighting:['Living','Plants and decor'] };
  const APPL_FOLDER={ Kitchen:['Kitchen','Appliances'], Living:['Living','TV units and panels'], Bathroom:['Bathroom','Appliances'], Utility:['Utility','Appliances'] };
  const PROP_FOLDER={ kitchen:['Kitchen','Styling props'], living:['Living','Styling props'], bedroom:['Bedroom','Styling props'], bath:['Bathroom','Styling props'], wall:['Walls','Wall art'] };
  function folderOf(e){
    if(e.kind==='style') return e.styleRoom==='wardrobe' ? ['Bedroom','Wardrobe styles'] : e.styleRoom==='tv' ? ['Living','TV unit styles'] : ['Kitchen','Kitchen styles'];
    if(e.kind==='surface') return ['Walls', e.group==='Paint' ? 'Paint' : 'Wallpaper'];
    if(e.kind==='prop') return PROP_FOLDER[e.zone] || ['Living','Styling props'];
    if(e.kind==='appliance') return APPL_FOLDER[e.room] || ['Kitchen','Appliances'];
    if(e.key[0]==='m' || e.box){ const h=(MODULES[e.id]||{}).hl||{}; return UNIT_FOLDER[`${h.room}/${h.group}`] || [/^living$/i.test(e.room) ? 'Living' : (e.room || 'Living'), h.group || 'Units']; }
    if(e.group==='Electrical'){ const f=window.HL_FIXTURE && HL_FIXTURE(e.id); return ['Electrical', f && f.role==='wallLight' ? 'Wall lights' : f && /Light$/.test(f.role||'') ? 'Ceiling lights' : 'AC and fans']; }   // js/hl_complete.js; ceiling and track lights (25 Oct 2026)
    return PIECE_FOLDER[e.group] || ['Living','Plants and decor'];
  }
  // an icon for the kind of thing (a list you can read; the pictures are in the grid view)
  const P={ cab:'<rect x="4" y="8" width="16" height="11" rx="1"/><path d="M4 11h16M12 11v8"/>', wall:'<rect x="4" y="4" width="16" height="8" rx="1"/><path d="M12 4v8M4 20h16"/>',
    tall:'<rect x="7" y="3" width="10" height="18" rx="1"/><path d="M7 10h10M15 6v2M15 13v2"/>', loft:'<path d="M3 4h18M4 4v5h16V4M12 4v5"/>', robe:'<rect x="5" y="3" width="14" height="18" rx="1"/><path d="M12 3v18M10 11v2M14 11v2"/>',
    bed:'<path d="M3 18v-6h18v6M3 12V8a2 2 0 0 1 2-2h4v6M3 18v2M21 18v2"/>', sofa:'<path d="M4 11V8a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2v3M3 11h18v6H3zM5 17v2M19 17v2"/>',
    table:'<path d="M3 9h18M6 9v10M18 9v10M5 13h14"/>', dining:'<path d="M5 10h14M8 10v8M16 10v8M3 7v11M21 7v11"/>', tv:'<rect x="3" y="5" width="18" height="11" rx="1"/><path d="M8 20h8M12 16v4"/>',
    plant:'<path d="M8 15h8l-1 6H9zM12 15V9M12 9c0-3 3-5 6-5 0 3-3 5-6 5zM12 11c0-2-2-4-5-4 0 2 2 4 5 4z"/>', prop:'<path d="M9 4h6M10 4c0 3-3 4-3 9a5 5 0 0 0 10 0c0-5-3-6-3-9"/>',
    appl:'<rect x="6" y="3" width="12" height="18" rx="1.5"/><path d="M6 10h12M9 6v2M9 13v3"/>', vanity:'<path d="M4 11h16v8H4zM8 11c0-3 1.5-4 4-4s4 1 4 4M12 7V4"/>',
    panel:'<rect x="4" y="3" width="16" height="18" rx="1"/><path d="M8 3v18M12 3v18M16 3v18"/>', shoe:'<rect x="4" y="5" width="16" height="14" rx="1"/><path d="M4 10h16M4 14.5h16"/>',
    puja:'<path d="M12 3l7 6v12H5V9zM9 21v-6h6v6"/>', art:'<rect x="4" y="5" width="16" height="13" rx="1"/><path d="M4 15l5-5 4 4 2-2 5 5"/>', folder:'<path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/>' };
  const SUB_ICON={ 'Base units':'cab', 'Wall units':'wall', 'Tall units':'tall', 'Lofts and fillers':'loft', 'Lofts':'loft', 'Islands':'table', 'Appliances':'appl', 'Styling props':'prop', 'Seating':'sofa', 'Tables':'table',
    'TV units and panels':'tv', 'Storage and display':'shoe', 'Puja units':'puja', 'Plants and decor':'plant', 'Dining sets':'dining', 'Crockery units':'tall', 'Beds':'bed', 'Wardrobes':'robe',
    'Bedside, dresser and study':'cab', 'Vanities':'vanity', 'Shoe racks and foyer units':'shoe', 'Wall panelling':'panel', 'Partitions':'panel', 'Wall art':'art', 'Wardrobe styles':'robe', 'TV unit styles':'tv' };
  const svg=k=>`<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round">${P[k]||P.cab}</svg>`;
  // a V3 unit's front view, from V3's fronts at its width (PD, 12 Dec 2026: "with the images we have of the units, it's
  // hard to understand what unit is where"): shutters with their handle on the opening side, drawers with a bar,
  // a pull-out, fillers shaded, a blind corner's blind part hatched, on its legs
  let elevN=0;
  function elev(e){
    const U=window.SCV3 && SCV3.unitOf && SCV3.unitOf(e.id), a=U && SCV3.at(U, e.w); const m=a && a.m; if(!m || !m.f) return '';
    const W=m.W, H=m.H, L=m.lift||0, T=H+L, sw=Math.max(W, T)/40, y=(y0, fh)=>H-y0-fh, pid='bl'+(++elevN);
    let out=`<rect x="0" y="0" width="${W}" height="${H}" fill="#e9edf5" stroke="#3a4560" stroke-width="${sw}"/>`;
    const covered=[]; m.f.forEach(([k,, x0,, fw])=>covered.push([x0, x0+fw])); covered.sort((p,q)=>p[0]-q[0]);
    // a part with no front: a blind corner's blind part (hatched: it goes behind the next run) or an open unit's shelves
    const blind=/^B/.test(String((e.v3||{}).layout||'')), gap=(x, w, y0, h)=>blind ? `<rect x="${x}" y="${y0}" width="${w}" height="${h}" fill="url(#${pid})"/>`
      : `<rect x="${x}" y="${y0}" width="${w}" height="${h}" fill="#fbfcfe"/><line x1="${x}" y1="${y0+h/2}" x2="${x+w}" y2="${y0+h/2}" stroke="#3a4560" stroke-width="${sw}"/>`;
    let at=0; covered.forEach(([p,q])=>{ if(p-at>W*0.08) out+=gap(at, p-at, 0, H); at=Math.max(at, q); });
    if(W-at>W*0.08) out+=gap(at, W-at, 0, H);
    // a drawer over open (or open over a drawer): the open part's shelf
    if(!blind && m.f.length){ const top=Math.max(...m.f.map(f=>f[3]+f[5])), bot=Math.min(...m.f.map(f=>f[3]));
      if(H-top>H*0.15) out+=gap(0, W, 0, H-top); if(bot>H*0.15) out+=gap(0, W, H-bot, bot); }
    m.f.forEach(([k, glass, x0, y0, fw, fh], i)=>{ const Y=y(y0, fh), name=String((m.fn||[])[i]||'');
      const fill=k==='f' || k==='R' ? '#c9cfdb' : glass ? '#d8e8f3' : '#3d5a9e';
      out+=`<rect x="${x0}" y="${Y}" width="${fw}" height="${fh}" fill="${fill}" stroke="#fff" stroke-width="${sw*0.8}"/>`;
      const hw=sw*1.6, hc='#f2f4f8';
      if(k==='r' || k==='p') out+=`<rect x="${x0+fw*0.3}" y="${Y+Math.min(fh*0.12, 70)}" width="${fw*0.4}" height="${hw}" rx="${hw/2}" fill="${hc}"/>`;
      else if(k==='d'){ const right=/left/i.test(name) || (!/right/i.test(name) && x0+fw/2<W/2); const hx=right ? x0+fw-fw*0.1-hw : x0+fw*0.1;
        out+=`<rect x="${hx}" y="${Y+fh*0.06}" width="${hw}" height="${Math.min(fh*0.22, 160)}" rx="${hw/2}" fill="${hc}"/>`; } });
    if(L) out+=`<rect x="${W*0.06}" y="${H}" width="${W*0.06}" height="${L}" fill="#3a4560"/><rect x="${W*0.88}" y="${H}" width="${W*0.06}" height="${L}" fill="#3a4560"/>`;
    const pad=sw*2;
    return `<svg viewBox="${-pad} ${-pad} ${W+2*pad} ${T+2*pad}" preserveAspectRatio="xMidYMid meet"><defs><pattern id="${pid}" width="${sw*6}" height="${sw*6}" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="${sw*6}" height="${sw*6}" fill="#f6f7fa"/><line x1="0" y1="0" x2="0" y2="${sw*6}" stroke="#aab2c3" stroke-width="${sw}"/></pattern></defs>${out}</svg>`;
  }
  function icon(e){
    if(e.v3){ const v=elev(e); if(v) return `<span class="fx-ic el">${v}</span>`; }
    if(e.kind==='style' && window.SCStyles) return `<span class="fx-ic sw">${SCStyles.swatch(e.style)}</span>`;
    if(e.kind==='surface') return `<span class="fx-ic sw" style="background:${e.wp ? `url(${e.wp}) center/60px` : e.hex}"></span>`;
    return `<span class="fx-ic">${svg(SUB_ICON[e.path[1]] || (e.kind==='prop' ? 'prop' : 'cab'))}</span>`;
  }

  /* ---------------- plain words: what the search understood ---------------- */
  const NUM={ one:1, two:2, three:3, four:4, five:5, six:6, eight:8 };
  const ROOM_WORDS=[[/\b(kitchen|kitchens)\b/, 'Kitchen'], [/\b(living|hall|lounge|drawing room)\b/, 'Living'], [/\bdining\b/, 'Dining'], [/\b(bedroom|bedrooms|master|kids|kid's|guest room)\b/, 'Bedroom'],
    [/\b(bathroom|bathrooms|toilet|washroom|powder room)\b/, 'Bathroom'], [/\b(foyer|entrance|entryway)\b/, 'Foyer']];
  const KIND_WORDS=[[/\b(props?|decor|accessor(y|ies)|styling)\b/, 'prop'], [/\b(styles?|colour schemes?|color schemes?)\b/, 'style'], [/\bappliances?\b/, 'appliance'],
    [/\b(modular|cabinets?|units?)\b/, 'unit'], [/\bfurniture\b/, 'furniture']];
  const STOP=new Set('a an the for in on of with and to me show find need want i my we our some something any please that which is are it its this these those have has get give looking look like can could would should room'.split(' '));
  const money=(n,u)=>{ n=parseFloat(String(n).replace(/,/g,'')); u=(u||'').toLowerCase(); return Math.round(n*(/^k/.test(u) ? 1e3 : /^(l|lakh|lac)/.test(u) ? 1e5 : /^cr/.test(u) ? 1e7 : 1)); };
  const lengthMm=(n,u)=>{ n=parseFloat(n); u=(u||'').toLowerCase(); return Math.round(/^(ft|feet|foot|')/.test(u) ? n*304.8 : /^(in|inch|")/.test(u) ? n*25.4 : /^cm/.test(u) ? n*10 : /^m$/.test(u) ? n*1000 : n); };
  function understand(q){
    let t=' '+String(q||'').toLowerCase().replace(/₹/g,' rs ').replace(/\s+/g,' ')+' '; const U={ chips:[] }, chip=(id, label)=>U.chips.push({ id, label });
    const take=re=>{ const m=t.match(re); if(m) t=t.replace(m[0], ' '); return m; };
    let m;
    if((m=take(/\b(under|below|less than|upto|up to|within|max|maximum|cheaper than|<)\s*(rs\.?|inr)?\s*([\d.,]+)\s*(k|l|lakh|lakhs|lac|lacs|cr)?\b(?!\s*(ft|feet|foot|mm|cm|m|inch|in)\b)/))){ U.maxPrice=money(m[3], m[4]); chip('maxPrice', `Under ${inr(U.maxPrice)}`); }
    if((m=take(/\b(over|above|more than|at least|min|minimum|>)\s*(rs\.?|inr)?\s*([\d.,]+)\s*(k|l|lakh|lakhs|lac|lacs|cr)\b/))){ U.minPrice=money(m[3], m[4]); chip('minPrice', `Over ${inr(U.minPrice)}`); }
    if((m=take(/\b(under|below|less than|upto|up to|within|max|no more than|narrower than)\s*([\d.]+)\s*(ft|feet|foot|'|mm|cm|m|inches|inch|in)\b\s*(wide|long|width|length)?/))){ U.maxW=lengthMm(m[2], m[3]); chip('maxW', `Up to ${U.maxW} mm wide`); }
    if((m=take(/\b(over|above|more than|at least|wider than)\s*([\d.]+)\s*(ft|feet|foot|'|mm|cm|m|inches|inch|in)\b\s*(wide|long|width|length)?/))){ U.minW=lengthMm(m[2], m[3]); chip('minW', `At least ${U.minW} mm wide`); }
    if((m=take(/\b([\d.]+)\s*(ft|feet|foot|'|mm|cm|m)\s*(wide|long|width|length)\b/) || take(/\b(\d{3,4})()\s*(wide|width|long)\b/))){ const w=lengthMm(m[1], m[2]||'mm'); U.minW=Math.round(w*0.9); U.maxW=Math.round(w*1.1); chip('aboutW', `About ${w} mm wide`); }
    t=t.replace(/\b(one|two|three|four|five|six|eight)[ -]?(seater|door|shutter|drawer)s?\b/g, (x,n,w)=>` ${NUM[n]} ${w} `);
    if(take(/\b(that )?(fits?|fitting)( here| in)?\b/)){ U.fit=true; chip('fit', 'Fits the room selected'); }
    if(take(/\b(new|latest)\b/)){ U.isNew=true; chip('isNew', 'New in this release'); }
    if(take(/\b(in store|store price|available|live)\b/)){ U.store=true; chip('store', 'Store price'); }
    if(take(/\b(cheap|cheapest|budget|affordable|low cost|economical)\b/)){ U.sort='price'; chip('sort', 'Cheapest first'); }
    else if(take(/\b(premium|luxury|luxurious|expensive|high end)\b/)){ U.sort='-price'; chip('sort', 'Dearest first'); }
    if(take(/\b(compact|small|smaller|narrow|slim|tiny)\b/)){ U.size='small'; chip('size', 'Smallest first'); }
    else if(take(/\b(large|big|bigger|wide|spacious|huge)\b/)){ U.size='large'; chip('size', 'Largest first'); }
    for(const [re, room] of ROOM_WORDS){ if(take(re)){ U.room=room; chip('room', room); break; } }
    if(/\btwo[ -]?tone\b/.test(t)){ U.kind='style'; chip('kind', KIND_N.style); }                     // the words stay: they pick the two-tone styles
    else for(const [re, kind] of KIND_WORDS){ const k=t.match(re); if(k && !(kind==='unit' && /\b\d+\s*(door|shutter|drawer)/.test(t))){ U.kind=kind; t=t.replace(k[0], ' '); chip('kind', KIND_N[kind]); break; } }
    U.text=t.split(/\s+/).filter(w=>w && !STOP.has(w) && !/^(rs|inr)$/.test(w)).join(' ');
    return U;
  }
  function query(q, drop){
    const U=understand(q), on=id=>U.chips.some(c=>c.id===id) && !drop.has(id);
    const base=U.text ? search(U.text, {}) : { list:INDEX.filter(e=>e.status!=='gone'), exact:true };
    const T=target(), room=T.room;
    let list=base.list.filter(e=>(!on('room') || e.path[0]===U.room || (U.room==='Living' && e.path[0]==='Dining'))
      && (!on('kind') || e.kind===U.kind) && (!on('maxPrice') || (e.price && e.price<=U.maxPrice && e.pk!=='rate')) && (!on('minPrice') || e.price>=U.minPrice)
      && (!(on('maxW') || on('aboutW')) || (e.w && e.w<=U.maxW)) && (!(on('minW') || on('aboutW')) || (e.w && e.w>=U.minW))
      && (!on('isNew') || e.isNew) && (!on('store') || e.pk==='store') && (!on('fit') || !room || fitOf(e, room)!==false));
    if(on('sort')) list=list.slice().sort((a,b)=>U.sort==='price' ? (a.price||9e9)-(b.price||9e9) : (b.price||0)-(a.price||0));
    else if(on('size')) list=list.slice().sort((a,b)=>U.size==='small' ? (a.w*a.d||9e9)-(b.w*b.d||9e9) : (b.w*b.d||0)-(a.w*a.d||0));
    return { U, list, exact:base.exact };
  }

  /* ---------------- the panel ---------------- */
  const CSS=`
  .ed-main{ grid-template-columns:66px 312px 1fr 380px; position:relative; }
  /* in the 3D view the panel floats over the view instead of narrowing it: the view keeps its size and its field (PD, 18 Oct 2026) */
  .ed-app.v3-on .ed-main{ grid-template-columns:66px 1fr 380px; }
  .ed-app.v3-on #lib{ position:absolute; top:0; bottom:0; left:66px; width:312px; box-sizing:border-box; z-index:20; box-shadow:10px 0 28px rgba(20,30,60,.16); }
  .ed-app.v3-on:not(.lib-off) #view3d .wk-rooms{ left:326px; max-width:calc(100% - 512px); }
  .ed-app.v3-on:not(.lib-off) #view3d .wk-seg, .ed-app.v3-on:not(.lib-off) #view3d .v3-hint{ left:calc(50% + 156px); }
  #lib{ padding:14px 13px; }
  #lib .fx-q{ position:relative; }
  #lib .fx-q textarea{ width:100%; box-sizing:border-box; resize:none; border:1.5px solid #d6dbe4; border-radius:11px; padding:9px 30px 9px 33px; font:600 13px var(--font,Lato),Arial; line-height:1.35; color:#1b2230; background:#fff; outline:none; min-height:40px; max-height:96px; overflow:hidden; }
  #lib .fx-q textarea:focus{ border-color:#284180; box-shadow:0 0 0 3px rgba(40,65,128,.12); }
  #lib .fx-q > svg{ position:absolute; left:11px; top:12px; width:15px; height:15px; color:#646363; }
  #lib .fx-q .fx-k{ position:absolute; right:9px; top:11px; font:700 10.5px var(--mono,monospace); color:#646363; border:1px solid #dfe3eb; border-radius:5px; padding:1px 5px; }
  #lib .fx-hint{ font-size:11.5px; color:#646363; margin:5px 2px 0; line-height:1.4; }
  #lib .fx-chips{ display:flex; flex-wrap:wrap; gap:5px; margin:8px 0 2px; align-items:center; }
  #lib .fx-chip{ display:inline-flex; align-items:center; gap:5px; border:none; background:#EAF4FB; color:#284180; border-radius:100px; padding:4px 6px 4px 10px; font:700 11.5px var(--font,Lato),Arial; cursor:pointer; }
  #lib .fx-chip i{ font-style:normal; width:16px; height:16px; border-radius:50%; background:rgba(40,65,128,.14); display:grid; place-items:center; font-size:11px; line-height:1; }
  #lib .fx-chip.off{ background:#f1f3f7; color:#8a8f96; text-decoration:line-through; } #lib .fx-chip.off i{ background:#e3e6ec; }
  #lib .fx-lab{ font-size:11px; font-weight:800; color:#646363; margin-right:2px; }
  #lib .fx-ctx{ display:flex; align-items:center; gap:8px; flex-wrap:wrap; font-size:12px; color:#284180; background:#EAF4FB; border-radius:9px; padding:7px 10px; margin:9px 0 0; line-height:1.4; }
  #lib .fx-ctx label{ display:flex; align-items:center; gap:4px; color:#33363d; font-weight:700; cursor:pointer; margin-left:auto; }
  #lib .fx-ctx.none{ background:#FAF9F5; color:#4a4f59; }
  #lib .fx-tabs{ display:flex; align-items:center; gap:2px; margin:11px 0 8px; border-bottom:1px solid #eceef1; }
  #lib .fx-tab{ border:none; background:none; padding:7px 9px; font:700 12.5px var(--font,Lato),Arial; color:#646363; cursor:pointer; border-bottom:2px solid transparent; margin-bottom:-1px; }
  #lib .fx-tab.on{ color:#284180; border-color:#284180; } #lib .fx-tab b{ font-weight:800; color:#8a8f96; margin-left:3px; font-size:11px; }
  #lib .fx-view{ margin-left:auto; display:flex; gap:2px; }
  #lib .fx-view button{ border:none; background:none; width:26px; height:26px; border-radius:7px; color:#8a8f96; cursor:pointer; display:grid; place-items:center; }
  #lib .fx-view button.on{ background:#EAF4FB; color:#284180; } #lib .fx-view svg{ width:15px; height:15px; }
  #lib .fx-path{ display:flex; align-items:center; flex-wrap:wrap; gap:3px; font-size:12px; color:#646363; margin:0 0 6px; }
  #lib .fx-path a{ color:#284180; font-weight:700; text-decoration:none; cursor:pointer; } #lib .fx-path span{ color:#b6bac2; }
  #lib .fx-path b{ color:#1b2230; }
  #skuGrid.fx-list{ display:block; }
  #lib .fx-fold{ display:flex; align-items:center; gap:10px; width:100%; text-align:left; border:none; border-bottom:1px solid #f0f1f4; background:#fff; padding:10px 6px; cursor:pointer; font-family:inherit; color:#1b2230; }
  #lib .fx-fold:hover{ background:#f7f9fd; } #lib .fx-fold .fx-ic{ color:#284180; background:#EAF4FB; }
  #lib .fx-fold b{ display:block; font-size:13px; } #lib .fx-fold small{ display:block; font-size:11.5px; color:#646363; margin-top:1px; line-height:1.35; }
  #lib .fx-fold em{ font-style:normal; margin-left:auto; font-size:12px; font-weight:800; color:#646363; white-space:nowrap; } #lib .fx-fold em:after{ content:' ›'; color:#b6bac2; }
  #lib .fx-fold.here{ background:#fffaf0; } #lib .fx-fold.here small{ color:#8a5a00; }
  #lib .fx-h{ font-size:11px; font-weight:800; letter-spacing:.04em; text-transform:uppercase; color:#646363; margin:12px 2px 4px; display:flex; justify-content:space-between; }
  #lib .fx-h a{ text-transform:none; letter-spacing:0; color:#284180; cursor:pointer; font-weight:700; }
  #lib .fx-ic{ width:30px; height:30px; flex:none; border-radius:8px; background:#f3f4f7; color:#4a4f59; display:grid; place-items:center; overflow:hidden; }
  #lib .fx-ic svg{ width:18px; height:18px; } #lib .fx-ic.el{ width:40px; height:40px; background:#fff; border:1px solid #e3e7ef; } #lib .fx-ic.el svg{ width:36px; height:36px; } #lib .sku-sw:has(.v3el){ position:relative; } #lib .sku-sw .v3el{ position:absolute; inset:0; display:flex; align-items:center; justify-content:center; padding:6px; box-sizing:border-box; background:#fff; } #lib .sku-sw .v3el svg{ height:100%; width:auto; max-width:100%; } #lib .fx-v3{ font-size:10px; font-weight:700; color:#284180; background:#EAF4FB; border-radius:4px; padding:1px 5px; margin-left:6px; } #lib .fx-ic.sw{ background-size:cover; } #lib .fx-ic.sw .ks-sw{ height:30px !important; border-radius:0 !important; }
  #lib .fx-row{ display:flex; align-items:center; gap:9px; width:100%; text-align:left; border:none; border-bottom:1px solid #f0f1f4; background:#fff; padding:8px 4px 8px 6px; cursor:pointer; font-family:inherit; color:#1b2230; }
  #lib .fx-row:hover, #lib .fx-row.kb{ background:#f5f8fe; } #lib .fx-row.gone{ cursor:not-allowed; opacity:.6; }
  #lib .fx-main{ flex:1; min-width:0; } #lib .fx-main b{ display:block; font-size:12.5px; font-weight:700; line-height:1.3; }
  #lib .fx-main small{ display:block; font-size:11.5px; color:#4a4f59; margin-top:2px; line-height:1.35; }
  #lib .fx-p{ font-size:12px; font-weight:800; color:#1b2230; white-space:nowrap; text-align:right; } #lib .fx-p small{ display:block; font-size:10.5px; font-weight:700; margin-top:1px; }
  #lib .fx-s{ color:#1d6b43; } #lib .fx-s.est{ color:#8a5a00; } #lib .fx-s.sty{ color:#284180; } #lib .fx-s.gone{ color:#b3261e; } #lib .fx-s.no{ color:#9a4a12; } #lib .fx-s.fix{ color:#646363; }
  #lib .fx-new{ display:inline-block; background:#E71C24; color:#fff; font-size:9.5px; font-weight:900; border-radius:4px; padding:0 4px; margin-left:4px; vertical-align:1px; }
  #lib .fx-i{ border:none; background:none; color:#8a8f96; width:24px; height:24px; border-radius:6px; cursor:pointer; font:700 13px Lato,Arial; flex:none; } #lib .fx-i:hover{ background:#eef0f4; color:#284180; }
  #lib .fx-more{ background:#FAF9F5; border-bottom:1px solid #eceae4; padding:9px 10px 10px 45px; font-size:12px; color:#33363d; line-height:1.5; }
  #lib .fx-more dt{ font-weight:800; color:#646363; font-size:11px; margin-top:4px; } #lib .fx-more dd{ margin:0; }
  #lib .fx-more .fx-go{ margin-top:8px; display:flex; gap:6px; }
  #lib .fx-more .fx-go button{ border:none; border-radius:8px; padding:7px 11px; font:800 12px Lato,Arial; cursor:pointer; background:#284180; color:#fff; } #lib .fx-more .fx-go button.alt{ background:#eef3fb; color:#284180; }
  #lib .fx-none{ font-size:12.5px; color:#33363d; background:#FAF9F5; border-radius:10px; padding:11px 12px; line-height:1.55; margin-top:6px; }
  #lib .fx-none a{ color:#284180; font-weight:700; cursor:pointer; }
  #lib .fx-ask{ display:flex; align-items:center; gap:8px; width:100%; margin-top:8px; border:1px dashed #cfdcf1; background:#f7faff; color:#284180; border-radius:10px; padding:9px 11px; font:700 12.5px Lato,Arial; cursor:pointer; text-align:left; }
  #lib .fx-ask:hover{ background:#EAF4FB; } #lib .fx-ask svg{ width:18px; height:18px; flex:none; }
  #lib .fx-sum{ font-size:11.5px; color:#646363; margin:6px 2px 0; }
  #lib .fx-grid{ display:grid; grid-template-columns:1fr 1fr; gap:9px; margin-top:4px; }
  #lib .sku-btn{ position:relative; cursor:pointer; font-family:inherit; } #lib .sku-btn .sku-n{ font-size:12px; } #lib .sku-btn .sku-d{ font-family:inherit; font-size:11px; color:#4a4f59; }
  #lib .sku-btn.gone{ opacity:.55; cursor:not-allowed; } #lib .sku-sw svg{ width:100%; height:100%; }
  #stageWrap.fx-drop{ outline:3px dashed #284180; outline-offset:-6px; }`;
  const ICON_Q='<svg viewBox="0 0 24 24" fill="none"><circle cx="11" cy="11" r="6.5" stroke="currentColor" stroke-width="2"/><path d="M16 16l4 4" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>';
  const ICON_LIST='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M9 6h11M9 12h11M9 18h11M4 6h.01M4 12h.01M4 18h.01"/></svg>';
  const ICON_GRID='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="4" y="4" width="7" height="7" rx="1"/><rect x="13" y="4" width="7" height="7" rx="1"/><rect x="4" y="13" width="7" height="7" rx="1"/><rect x="13" y="13" width="7" height="7" rx="1"/></svg>';
  const pref=(k, v)=>{ try{ if(v===undefined) return localStorage.getItem('sc.finder.'+k); localStorage.setItem('sc.finder.'+k, v); }catch(e){ return null; } };
  // a search that finds nothing goes to SKU Creator's Next page (catalogue_ask): the words and the room kind only,
  // once the designer stops typing; never the customer or the home
  let missTimer=null;
  function reportMiss(q, room){
    clearTimeout(missTimer);
    missTimer=setTimeout(()=>{
      const text=String(q||'').trim().slice(0, 200); if(text.length<2) return;
      const app=location.port==='5210' ? 'spacecraft-v4' : 'spacecraft-v3';
      if(window.SC_DEPLOY) return;                                   // SKU Creator's Next page is on PD's Mac only
      try { fetch('http://localhost:4100/api/next/asks', { method:'POST', headers:{ 'content-type':'application/json' },
        body: JSON.stringify({ app, kind:'search', text, room: room ? String(room).replace(/[^A-Za-z .-]/g,'').slice(0,40) || null : null, found:0 }) }).catch(()=>{}); } catch(e){}
    }, 1500);
  }
  const F={ q:'', path:[], tab:'catalogue', view:pref('view')==='grid' ? 'grid' : 'list', fitOnly:false, drop:new Set(), more:null, kb:0 };
  let RECENT=[]; try{ RECENT=JSON.parse(pref('recent')||'[]'); }catch(e){ RECENT=[]; }
  function remember(key){ RECENT=[key, ...RECENT.filter(k=>k!==key)].slice(0, 12); pref('recent', JSON.stringify(RECENT)); }
  let mounted=false;
  function mount(){
    const lib=document.getElementById('lib'); if(!lib || mounted) return; mounted=true;
    const st=document.createElement('style'); st.textContent=CSS; document.head.appendChild(st);
    const t=lib.querySelector('.lib-h .t'); if(t) t.textContent='Add to the design';
    const box=document.createElement('div'); box.id='fdTop';
    box.innerHTML=`<div class="fx-q">${ICON_Q}<textarea id="fdQ" rows="1" autocomplete="off" placeholder="Describe what you need"></textarea><span class="fx-k">/</span></div><div id="fdCtl"></div>`;
    lib.insertBefore(box, document.getElementById('skuTabs'));
    document.getElementById('skuTabs').style.display='none';
    const q=document.getElementById('fdQ'), grow=()=>{ q.style.height='auto'; q.style.height=Math.min(96, q.scrollHeight)+'px'; };
    q.addEventListener('input', ()=>{ F.q=q.value; F.drop.clear(); F.more=null; F.kb=0; grow(); render(); });
    q.addEventListener('keydown', e=>{ e.stopPropagation();
      if(e.key==='Escape'){ if(q.value){ q.value=''; F.q=''; F.drop.clear(); grow(); render(); } else q.blur(); return; }
      const rows=[...document.querySelectorAll('#skuGrid [data-add]:not(.gone)')];
      if(e.key==='ArrowDown' || e.key==='ArrowUp'){ e.preventDefault(); F.kb=Math.max(0, Math.min(rows.length-1, F.kb+(e.key==='ArrowDown' ? 1 : -1))); rows.forEach((r,i)=>r.classList.toggle('kb', i===F.kb)); if(rows[F.kb]) rows[F.kb].scrollIntoView({ block:'nearest' }); return; }
      if(e.key==='Enter' && !e.shiftKey){ e.preventDefault(); const r=rows[F.kb] || rows[0]; if(r) add(r.dataset.add); else if(F.q.trim()) askChat(F.q); } });
    lib.addEventListener('click', e=>{
      const a=e.target.closest('[data-act]'); if(!a) return; e.preventDefault(); const v=a.dataset.v, act=a.dataset.act;
      if(act==='add'){ if(!a.classList.contains('gone')) add(v); return; }
      if(act==='go'){ F.path=v ? v.split('/') : []; F.wide=!v; F.tab='catalogue'; F.more=null; render(); lib.scrollTop=0; return; }
      if(act==='v2more'){ F.v2more=!F.v2more; render(); return; }
      if(act==='tab'){ F.tab=v; F.more=null; render(); return; }
      if(act==='view'){ F.view=v; pref('view', v); render(); return; }
      if(act==='chip'){ F.drop.has(v) ? F.drop.delete(v) : F.drop.add(v); render(); return; }
      if(act==='more'){ F.more=F.more===v ? null : v; render(); return; }
      if(act==='ask'){ askChat(F.q || v); return; }
      if(act==='sel'){ const n=placedNodes[+v]; if(n && n.getLayer()){ selectNode(n); layer.batchDraw(); } return; }
      if(act==='q'){ q.value=v; F.q=v; F.drop.clear(); grow(); render(); return; }
    });
    lib.addEventListener('change', e=>{ if(e.target && e.target.id==='fdFit'){ F.fitOnly=e.target.checked; render(); } });
    // drag an item onto the plan: it lands where it is dropped
    lib.addEventListener('dragstart', e=>{ const r=e.target.closest && e.target.closest('[data-add]'); if(!r || r.classList.contains('gone')){ e.preventDefault(); return; }
      e.dataTransfer.setData('text/sc-add', r.dataset.v); e.dataTransfer.effectAllowed='copy'; });
    const wrap=document.getElementById('stageWrap');
    if(wrap){
      wrap.addEventListener('dragover', e=>{ if([...(e.dataTransfer.types||[])].includes('text/sc-add')){ e.preventDefault(); e.dataTransfer.dropEffect='copy'; wrap.classList.add('fx-drop'); } });
      wrap.addEventListener('dragleave', e=>{ if(e.target===wrap || !wrap.contains(e.relatedTarget)) wrap.classList.remove('fx-drop'); });
      wrap.addEventListener('drop', e=>{ const key=e.dataTransfer.getData('text/sc-add'); wrap.classList.remove('fx-drop'); if(!key) return; e.preventDefault(); dropAt(key, e.clientX, e.clientY); });
    }
  }
  // the plan point under the cursor, the room there and what stands there
  function dropAt(key, cx, cy){
    if(typeof stage==='undefined') return;
    const b=stage.container().getBoundingClientRect(), s=stage.scaleX(), p={ x:(cx-b.left-stage.x())/s, y:(cy-b.top-stage.y())/s };
    const inside=(n)=>{ const r=boxOf(n); return p.x>=r.x && p.x<=r.x+r.w && p.y>=r.y && p.y<=r.y+r.h; };
    const room=layer.find('.room').filter(inside).sort((a,b)=>a.width()*a.height()-b.width()*b.height())[0] || null;
    const host=layer.find('.modular').concat(layer.find('.sku').filter(n=>!n.getAttr('prop'))).find(inside) || null;
    const e=INDEX.find(x=>x.key===key); if(!e) return;
    if((e.kind==='surface' || e.kind==='style') && room) selectNode(room);
    add(key, { room, host:e.kind==='prop' ? host : null, at:(e.kind==='surface' || e.kind==='style') ? null : p });
  }
  function askChat(text){
    if(!window.SCChat) return toast('Design chat is not loaded.');
    if(window.SCLock && SCLock.locked()) return toast('The quotation is locked: unlock it to change the design.', 4500);
    SCChat.open(); setTimeout(()=>SCChat.send(`Show me options: ${text}`), 60);
  }
  const sizeOf=e=>e.kind==='style' ? [e.two ? 'Two-tone' : 'One colour', e.style.counter && e.style.counter.stone ? e.style.counter.stone+' counter' : '', e.style.backsplash].filter(Boolean).join(' · ')
    : e.kind==='surface' ? (e.group==='Paint' ? 'Wall paint, by area' : 'Feature wall, by area') : e.run ? `Runs to the wall, ${e.d} mm deep` : (e.w ? `W ${e.w} · D ${e.d} · H ${e.h} mm` : '');
  function status(e, fit){
    if(e.kind==='style') return e.pend ? ['est','Codes to confirm'] : ['sty','Colours only'];
    if(e.status==='gone') return ['gone', e.closed ? 'Closed to new designs' : 'Discontinued'];
    if(fit===false) return ['no','No room here'];
    if(e.status==='fixed') return ['fix','Made to fit'];
    if(e.pk==='store') return ['', 'Store price'];
    if(e.pk==='estimate') return ['est', e.price ? 'Estimate' : 'No price yet'];
    if(e.pk==='styling') return ['sty','Styling, not quoted'];
    if(e.pk==='rate') return ['', 'Rate a sq ft'];
    return ['', ''];
  }
  const priceOf=e=>e.kind==='style' ? (e.style.counter && e.style.counter.stone==='marble' ? 'Marble' : '') : e.pk==='styling' ? (e.price ? inr(e.price) : '') : e.pk==='brand' ? 'By brand' : e.per ? `${inr(e.price)}/${e.per}` : (e.price ? inr(e.price) : '');
  function row(e, fit){
    const [sc, st]=status(e, fit), more=F.more===e.key;
    const r=`<div class="fx-row ${e.status==='gone'?'gone':''}" data-act="add" data-add="${esc(e.key)}" data-v="${esc(e.key)}" draggable="${e.status==='gone'?'false':'true'}" title="Click to add${e.status==='gone'?'':', or drag onto the plan'}">${icon(e)}
      <span class="fx-main"><b>${esc(e.name)}${e.v3?'<span class="fx-v3">V3</span>':''}${e.isNew?'<span class="fx-new">NEW</span>':''}</b><small>${esc([e.about, sizeOf(e)].filter(Boolean).join(' · '))}</small></span>
      <span class="fx-p">${esc(priceOf(e))}<small class="fx-s ${sc}">${esc(st)}</small></span><button class="fx-i" data-act="more" data-v="${esc(e.key)}" title="Details">ⓘ</button></div>`;
    if(!more) return r;
    const s=e.kind==='style' ? e.style : null;
    return r + `<div class="fx-more"><dl>
      <dt>Where it is</dt><dd>${esc(e.path.join(' › '))}</dd>
      ${e.w ? `<dt>Size</dt><dd>${e.w} mm wide, ${e.d} mm deep, ${e.h} mm high</dd>` : ''}
      ${s ? `<dt>Colours</dt><dd>${esc(SCStyles.places(s).map(p=>`${p.label.toLowerCase()}: ${p.shade.name}`).join(' · '))}${s.pattern && SCStyles.PATTERN[s.pattern] && s.second ? esc(` · ${s.second.name} on ${SCStyles.PATTERN[s.pattern]}`) : ''}</dd>` : ''}
      ${s && s.description ? `<dt>About</dt><dd>${esc(s.description)}</dd>` : ''}
      ${e.mat ? `<dt>Made of</dt><dd>${esc(e.mat)}</dd>` : ''}
      ${e.basis ? `<dt>Price</dt><dd>${esc(e.basis)}</dd>` : ''}
      ${e.code ? `<dt>Code</dt><dd>${esc(e.code)}</dd>` : ''}
      </dl><div class="fx-go">${e.status==='gone' ? '' : `<button data-act="add" data-v="${esc(e.key)}">Add</button>`}<button class="alt" data-act="ask" data-v="${esc('alternatives to '+e.name)}">Ask design chat for alternatives</button></div></div>`;
  }
  function card(e, fit){
    const tip=[e.name, sizeOf(e), status(e, fit)[1]].filter(Boolean).join(' · ');
    const sw=e.kind==='surface' ? ` style="background:${e.wp ? `url(${e.wp}) center/110px` : e.hex}"` : '';
    const pic=e.v3 && elev(e) ? `<span class="v3el">${elev(e)}</span>` : e.kind==='style' && window.SCStyles ? SCStyles.swatch(e.style) : e.img ? `<img src="${e.img}" alt="" loading="lazy">` : (e.kind==='surface' ? '' : (()=>{ const m=MODULES[e.id]; try{ return m && typeof moduleSvgIcon==='function' ? moduleSvgIcon(m, m.finish||'white') : ''; }catch(err){ return ''; } })());
    return `<button class="sku-btn ${e.status==='gone'?'gone':''}" data-act="add" data-add="${esc(e.key)}" data-v="${esc(e.key)}" draggable="${e.status==='gone'?'false':'true'}" title="${esc(tip)}">
      <div class="sku-sw"${sw}>${pic}</div><div class="sku-n">${esc(e.name)}${e.isNew?'<span class="fx-new">NEW</span>':''}</div><div class="sku-d">${esc([priceOf(e), status(e, fit)[1]].filter(Boolean).join(' · '))}</div></button>`;
  }
  const items=(list, room)=>F.view==='grid' ? `<div class="fx-grid">${list.map(e=>card(e, fitOf(e, room))).join('')}</div>` : list.map(e=>row(e, fitOf(e, room))).join('');
  let fitCache={ room:null, sig:null, map:new Map(), cx:null };
  const fitSig=()=>layer.find('.modular').length+':'+layer.find('.sku').length+':'+layer.find('.modular').concat(layer.find('.sku')).reduce((s,n)=>s+Math.round(n.x()*3+n.y()+n.rotation()),0);
  function fitOf(e, room){
    if(!room) return null;
    const sig=fitSig(); if(fitCache.room!==room || fitCache.sig!==sig) fitCache={ room, sig, map:new Map(), cx:{ units:unitsIn(room), KO:keepouts() } };
    if(!fitCache.map.has(e.key)) fitCache.map.set(e.key, fits(e, room, fitCache.cx));
    return fitCache.map.get(e.key);
  }
  const live=()=>INDEX.filter(e=>e.status!=='gone' && !e.twin);
  // a folder in a line: its sizes and prices from and to (what a designer weighs), not a list of names
  function range(l){
    if(l[0] && l[0].kind==='style'){ const two=l.filter(e=>e.two).length; return `${two} two-tone, ${l.length-two} one colour`; }
    if(l[0] && l[0].kind==='surface') return `${l.length} ${l[0].group==='Paint' ? 'shades' : 'designs'}, ${inr(l[0].price)} a sq ft`;
    const w=l.map(e=>e.w).filter(Boolean), p=l.filter(e=>e.pk!=='styling' && e.pk!=='brand' && !e.per).map(e=>e.price).filter(Boolean);
    const span=(a, f)=>!a.length ? '' : Math.min(...a)===Math.max(...a) ? f(Math.min(...a)) : `${f(Math.min(...a))} to ${f(Math.max(...a))}`;
    return [w.length ? span(w, v=>v)+' mm wide' : '', p.length ? span(p, inr) : (l.some(e=>e.pk==='styling') ? 'styling, not quoted' : '')].filter(Boolean).join(' · ');
  }
  const subsOf=room=>{ const t=TREE.find(x=>x[0]===room), extra=[...new Set(live().filter(e=>e.path[0]===room).map(e=>e.path[1]))].filter(x=>!(t ? t[2] : []).includes(x)); return (t ? t[2] : []).concat(extra); };
  // what is placed, room by room (In this design)
  let placedNodes=[];
  function placedHtml(){
    placedNodes=[]; const by={};
    const put=(n, name, size, price, note)=>{ const r=roomOf(n), k=r ? r.getAttr('roomLabel') : 'Outside a room'; (by[k]=by[k]||[]).push({ i:placedNodes.push(n)-1, name, size, price, note }); };
    layer.find('.modular').forEach(g=>{ const d=MODULES[g.getAttr('modType')]||{}; put(g, (d.hl && d.hl.name) || d.n || g.getAttr('modType'), `${MM(g.getAttr('wft'))} mm wide`, g.getAttr('price')||0, d.discontinued ? 'Discontinued' : ''); });
    layer.find('.sku').forEach(n=>{ const o=SKUS[n.getAttr('skuId')]||{}; put(n, n.getAttr('skuName') || o.name, o.w ? `${MM(o.w)} × ${MM(o.d)} mm` : '', n.getAttr('prop') ? 0 : (n.getAttr('price')||0),
      n.getAttr('prop') ? 'Styling' : n.getAttr('accepted') ? '' : 'Suggestion, outside the quote'); });
    const rooms=Object.keys(by).sort();
    if(!rooms.length) return `<div class="fx-none">Nothing is placed yet. Design reveal lays a whole design, or add from the catalogue.</div>`;
    return rooms.map(k=>{ const l=by[k], tot=l.reduce((s,x)=>s+(x.note==='Styling' || /^Suggestion/.test(x.note) ? 0 : x.price), 0);
      return `<div class="fx-h"><span>${esc(k)} · ${l.length}</span><span>${tot ? inr(tot) : ''}</span></div>` + l.map(x=>`<div class="fx-row" data-act="sel" data-v="${x.i}" title="Select it on the plan"><span class="fx-ic">${svg('cab')}</span>
        <span class="fx-main"><b>${esc(x.name)}</b><small>${esc([x.size, x.note].filter(Boolean).join(' · '))}</small></span><span class="fx-p">${x.price && x.note!=='Styling' ? inr(x.price) : ''}</span></div>`).join(''); }).join('');
  }
  function render(){
    const lib=document.getElementById('lib'), grid=document.getElementById('skuGrid'), ctl=document.getElementById('fdCtl'); if(!lib || !grid || !ctl) return;
    if(!INDEX.length) build();
    grid.className='sku-grid fx-list';
    const T=target(), room=T.room, rn=room ? room.getAttr('roomLabel') : '', rk=roomKind(room);
    const searching=!!F.q.trim(), Q=searching ? query(F.q, F.drop) : null;
    // what the search understood, each part a chip to take off
    const chips=searching && Q.U.chips.length ? `<div class="fx-chips"><span class="fx-lab">Understood:</span>${Q.U.chips.map(c=>`<button class="fx-chip ${F.drop.has(c.id)?'off':''}" data-act="chip" data-v="${c.id}" title="${F.drop.has(c.id)?'Use it again':'Leave it out'}">${esc(c.id==='fit' && rn ? 'Fits '+rn : c.label)}<i>${F.drop.has(c.id)?'+':'×'}</i></button>`).join('')}${Q.U.text ? `<span class="fx-lab" style="margin-left:4px">Words: ${esc(Q.U.text)}</span>` : ''}</div>` : '';
    const hint=!searching ? `<div class="fx-hint">Try “a 2-seater sofa under 40k”, “wardrobe 1800 wide”, “lamp for the bedside”, “green kitchen”.</div>` : '';
    const ctx=room ? `<div class="fx-ctx">${T.host && surfaceFor(T.host) ? `Props go on the <b>${esc(hostName(T.host))}</b>, the rest into <b>${esc(rn)}</b>` : `Adding into <b>${esc(rn)}</b>`}<label><input type="checkbox" id="fdFit" ${F.fitOnly?'checked':''}> Only what fits</label></div>`
      : `<div class="fx-ctx none">Select a room to add straight into it, or drag an item onto the plan.</div>`;
    const placedCount=layer.find('.modular').length+layer.find('.sku').length;
    const tabs=`<div class="fx-tabs">${[['catalogue','Catalogue'],['design','Placed', placedCount],['recent','Recent', RECENT.length]].map(([k,n,c])=>`<button class="fx-tab ${F.tab===k && !searching?'on':''}" data-act="tab" data-v="${k}">${n}${c!=null ? `<b>${c}</b>` : ''}</button>`).join('')}
      <span class="fx-view"><button class="${F.view==='list'?'on':''}" data-act="view" data-v="list" title="List: names, sizes and prices">${ICON_LIST}</button><button class="${F.view==='grid'?'on':''}" data-act="view" data-v="grid" title="Pictures">${ICON_GRID}</button></span></div>`;
    ctl.innerHTML=chips + hint + ctx + tabs;
    const rel=(window.SCCatalogue && SCCatalogue.release && SCCatalogue.release()) || null;
    let html='';
    if(searching){
      let list=Q.list.filter(e=>e.status!=='gone' || Q.U.text);
      if(F.fitOnly && room) list=list.filter(e=>fitOf(e, room)!==false);
      if(rk.length && !Q.U.room) list=list.map((e,i)=>[e,i]).sort((a,b)=>(rk.includes(b[0].path[0])-rk.includes(a[0].path[0])) || a[1]-b[1]).map(x=>x[0]);
      if(!list.length){
        reportMiss(F.q, rk[0] || null);
        const near=Q.U.text ? search(Q.U.text.split(/\s+/)[0], {}).list.slice(0,4) : [];
        html=`<div class="fx-none">Nothing in the catalogue for <b>“${esc(F.q)}”</b>${Q.U.chips.length ? ' with what it understood (take a chip off to widen it)' : ''}.${near.length ? `<br>Nearest: ${near.map(e=>`<a data-act="q" data-v="${esc(e.name)}">${esc(e.name)}</a>`).join(', ')}.` : ''}
          <br>A piece the catalogue doesn't have is added in SKU Creator; it reaches SpaceCraft with the next release.</div>`;
      } else {
        const groups={}; list.slice(0, 120).forEach(e=>{ const k=e.path.join(' › '); (groups[k]=groups[k]||[]).push(e); });
        html=(Q.exact ? '' : `<div class="fx-none">Nothing has all of <b>“${esc(Q.U.text)}”</b>. The closest:</div>`)
          + `<div class="fx-sum"><b>${list.length}</b> found${list.length>120 ? ', the first 120 shown' : ''}</div>`
          + Object.entries(groups).map(([k,l])=>`<div class="fx-h"><span>${esc(k)} · ${l.length}</span><a data-act="go" data-v="${esc(l[0].path.join('/'))}">Open folder</a></div>${items(l, room)}`).join('');
      }
      html+=`<button class="fx-ask" data-act="ask" data-v="">${svg('folder').replace(P.folder, '<path d="M4 6.5A2.5 2.5 0 0 1 6.5 4h11A2.5 2.5 0 0 1 20 6.5v7a2.5 2.5 0 0 1-2.5 2.5H10l-4.5 4v-4A1.5 1.5 0 0 1 4 14.5z"/>')}<span>Ask design chat: it suggests options to pick from, for the room you are in</span></button>`;
    } else if(F.tab==='design'){
      html=placedHtml();
    } else if(F.tab==='recent'){
      const l=RECENT.map(k=>INDEX.find(e=>e.key===k)).filter(Boolean);
      html=l.length ? `<div class="fx-sum">What you added lately, newest first</div>${items(l, room)}` : `<div class="fx-none">Nothing added yet in this browser. What you add shows here.</div>`;
    } else {
      // the catalogue, folder by folder, with the path back up
      // with a room selected, its own folder; Catalogue (the crumb) shows every room until another room is selected
      if(F.roomKey!==rn){ F.roomKey=rn; F.wide=false; }
      let [r0, s0]=F.path;
      if(!r0 && rk[0] && !F.wide && TREE.some(t=>t[0]===rk[0])) r0=rk[0];
      const crumbs=`<div class="fx-path"><a data-act="go" data-v="">Catalogue</a>${r0 ? `<span>›</span>${s0 ? `<a data-act="go" data-v="${esc(r0)}">${esc(r0)}</a><span>›</span><b>${esc(s0)}</b>` : `<b>${esc(r0)}</b>`}` : ''}</div>`;
      if(!r0){
        const news=live().filter(e=>e.isNew);
        const here=rk[0] ? `<button class="fx-fold here" data-act="go" data-v="${esc(rk[0])}"><span class="fx-ic">${svg('folder')}</span><span><b>${esc(rk[0])}</b><small>For ${esc(rn)}, selected on the plan</small></span><em>${live().filter(e=>e.path[0]===rk[0]).length}</em></button>` : '';
        html=crumbs + here + TREE.map(([r, about])=>{ const n=live().filter(e=>e.path[0]===r).length; return n ? `<button class="fx-fold" data-act="go" data-v="${esc(r)}"><span class="fx-ic">${svg('folder')}</span><span><b>${esc(r)}</b><small>${esc(about)}</small></span><em>${n}</em></button>` : ''; }).join('')
          + (news.length ? `<div class="fx-h"><span>New in release ${rel ? rel.id : ''} · ${news.length}</span></div>${items(news, room)}` : '')
          + `<div class="fx-sum">${live().length} items in the catalogue${rel ? `, release ${rel.id}` : ''}. Click to add, drag onto the plan, or describe what you need above.</div>`;
      } else if(!s0){
        html=crumbs + subsOf(r0).map(sub=>{ const l=live().filter(e=>e.path[0]===r0 && e.path[1]===sub); if(!l.length) return '';
          return `<button class="fx-fold" data-act="go" data-v="${esc(r0+'/'+sub)}"><span class="fx-ic">${svg(SUB_ICON[sub]||'cab')}</span><span><b>${esc(sub)}</b><small>${esc(range(l))}</small></span><em>${l.length}</em></button>`; }).join('');
      } else {
        let l=live().filter(e=>e.path[0]===r0 && e.path[1]===s0);
        if(F.fitOnly && room) l=l.filter(e=>fitOf(e, room)!==false);
        l=l.slice().sort((a,b)=>(a.w||0)-(b.w||0) || a.name.localeCompare(b.name));
        // the kitchen's own opening first (a Gola kitchen's G-profile units, else the handle ones)
        const golaK=!!(room && layer.find('.modular').some(g=>roomOf(g)===room && /^gola/.test((((MODULES[g.getAttr('modType')]||{}).hl)||{}).role||'')));
        const v3l=l.filter(e=>e.v3).sort((p,q)=>((p.gola===golaK) ? 0 : 1)-((q.gola===golaK) ? 0 : 1) || (p.w||0)-(q.w||0)), rest=l.filter(e=>!e.v3);
        // the boxes first: place one, then its front on the right; every made unit one click away
        const boxes=l.filter(e=>e.box).sort((p,q)=>p.boxN-q.boxN), made=v3l.filter(e=>!e.box), old=rest.filter(e=>!e.box);
        if(boxes.length) html=crumbs + `<div class="fx-sum"><b>${boxes.length}</b> box${boxes.length>1?'es':''}: place one, then pick its front, opening and colour on the right</div>${items(boxes, room)}`
          + `<button class="fx-ask" data-act="v2more">${F.v2more ? 'Hide' : 'Show'} every made unit (${made.length+old.length})</button>${F.v2more ? items(made, room)+items(old, room) : ''}`;
        else if(v3l.length) html=crumbs + `<div class="fx-sum"><b>${v3l.length}</b> V3 unit${v3l.length>1?'s':''}, ${golaK ? 'G-profile' : 'handle'} ones first, each with its front</div>${items(v3l, room)}`
          + (rest.length ? `<button class="fx-ask" data-act="v2more">${F.v2more ? 'Hide' : 'Show'} ${rest.length} more from V2 (units V3 doesn't make yet)</button>${F.v2more ? items(rest, room) : ''}` : '');
        else html=crumbs + (l.length ? `<div class="fx-sum">${l.length} item${l.length>1?'s':''}, narrowest first</div>${items(l, room)}` : `<div class="fx-none">Nothing here fits ${esc(rn)} as it stands.</div>`);
      }
    }
    grid.innerHTML=html;
  }
  // replaces the old palette (Nucleus and Valence tabs): js/editor.js and js/hl_reveal.js call buildPalette()
  window.buildPalette=function(){ mount(); build(); render(); };
  window.setSkuCat=function(c){ F.path=/Surfaces/.test(c) ? ['Walls'] : []; render(); };
  function open(q){
    const app=document.querySelector('.ed-app'); if(app && app.classList.contains('lib-off')) toggleLib();
    mount(); build();
    const i=document.getElementById('fdQ'); if(i){ if(q!=null){ i.value=q; F.q=q; F.drop.clear(); } render(); setTimeout(()=>{ i.focus(); i.select(); }, 40); }
  }
  // "/" opens the panel with the cursor in the search (not while typing somewhere)
  window.addEventListener('keydown', e=>{
    if(e.key!=='/' || e.ctrlKey || e.metaKey || e.altKey) return; const t=e.target, tag=(t && t.tagName) || '';
    if(/INPUT|TEXTAREA|SELECT/.test(tag) || (t && t.isContentEditable)) return;
    e.preventDefault(); open();
  });
  // the selection says where things go: the panel follows it
  let rt=null; const later=()=>{ clearTimeout(rt); rt=setTimeout(()=>{ const app=document.querySelector('.ed-app'); if(app && !app.classList.contains('lib-off')) render(); }, 60); };
  const _sel=window.selectNode; window.selectNode=function(){ const r=_sel.apply(this, arguments); later(); return r; };
  document.addEventListener('sc:catalogue', ()=>{ build(); later(); });

  window.SCFinder={ open, search:(q,f)=>{ if(!INDEX.length) build(); return search(q, f); }, understand, query:q=>{ if(!INDEX.length) build(); return query(q, new Set()); }, add, dropAt,
    fits:(key, room)=>{ const e=INDEX.find(x=>x.key===key); return e ? fits(e, room) : null; },
    entry:key=>{ if(!INDEX.length) build(); return INDEX.find(x=>x.key===key) || null; }, index:()=>{ if(!INDEX.length) build(); return INDEX; }, rebuild:build, render, tree:()=>TREE };
  if(window.SKUS_READY) Promise.resolve(window.SKUS_READY).then(()=>{ build(); window.buildPalette(); }).catch(()=>{});
})();
