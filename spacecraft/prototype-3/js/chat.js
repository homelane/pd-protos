/* ===================== SpaceCraft Canvas — design chat =====================
   Talk to the design: "make the kitchen walnut", "swap the master wardrobe for a sliding one",
   "add a sideboard to the living room as a suggestion".

   Each turn, Claude gets a snapshot of the current design (rooms, every modular unit and loose
   piece with an id, services, totals) plus the catalogue, and answers with a short reply and a
   list of edits (structured output, see ACTION_SCHEMA). The tool never applies them blind:
     1. every edit is validated against the live canvas and catalogue,
     2. a dry run measures what each edit does to the quote (then the canvas is put back),
     3. the designer sees the edits with their price impact and clicks Apply or Discard,
     4. every Apply can be undone.
   Edits go through the engine's own functions (placeModAt, addSku, repriceModule ...), so the
   2D plan, 3D view, quotation and fit-to-budget all stay in step. Loaded after editor.js and the
   catalogue glue; needs js/claude_client.js. */
(function(){
  const WALL_NAME = { T:'top', B:'bottom', L:'left', R:'right' };
  const WALL_SIDE = { top:'T', bottom:'B', left:'L', right:'R' };
  const SERVICES_LIST = [['falseCeiling','false ceiling'],['lighting','lighting'],['wallpaper','wallpaper on the feature wall'],['painting','designer paint'],['electrical','electrical']];
  // the catalogue's paint colours [code, name] (js/hl_reveal.js; PD 12 Nov 2026: the chat painted with five colours of its
  // own, outside the catalogue and unpriced); the old five only before the catalogue is in
  const OLD_PAINTS = [['#f2efe6','builder white'],['#e7e1d6','linen'],['#e6ddcf','sand'],['#dfe3e0','sage mist'],['#d9dee6','cloud grey']];
  const PAINTS_NOW = () => { const L = window.HL_PAINT_SHADES ? HL_PAINT_SHADES() : []; return L.length ? L.map(x=>[x.code, x.name]) : OLD_PAINTS; };
  const APPLIANCE_D2 = { hob:'hob', sink:'sink', chimney:'chimney' };

  const S = { history:[], system:null, busy:false, turns:[], pendingTurn:null, lastApplied:null };
  const esc = s => String(s==null?'':s).replace(/[&<>"]/g, c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
  const rs = n => '₹' + Math.round(Math.abs(n)).toLocaleString('en-IN');
  const signed = n => (n>0?'+':n<0?'−':'') + rs(n);
  const hl = () => !!window.HL_MODE;

  /* ---------------- stable ids for everything the chat can talk about ---------------- */
  // r = room, m = modular unit, f = loose furniture. Ids live in the node attrs, so they survive
  // the snapshot/restore used by dry runs and undo.
  let SEQ = 0;
  function ensureIds(){
    const all = [['.room','r'],['.modular','m'],['.sku','f']], seen = new Set();
    all.forEach(([sel])=> layer.find(sel).forEach(n=>{ const k=parseInt(String(n.getAttr('scid')||'').slice(1),10); if(k>SEQ) SEQ=k; }));
    all.forEach(([sel,p])=> layer.find(sel).forEach(n=>{ const id=n.getAttr('scid');
      if(!id || seen.has(id)) n.setAttr('scid', p + (++SEQ));
      seen.add(n.getAttr('scid')); }));
  }
  function byId(id){
    if(!id || typeof id!=='string') return null;
    const sel = id[0]==='m' ? '.modular' : id[0]==='f' ? '.sku' : id[0]==='r' ? '.room' : null;
    return sel ? (layer.find(sel).find(n=>n.getAttr('scid')===id) || null) : null;
  }
  const roomName = r => r ? (r.getAttr('roomLabel') || 'Room') : 'no room';
  const isAppliance = def => !!(def && APPLIANCE_D2[def.d2]);
  const modName = g => { const d=MODULES[g.getAttr('modType')]||{}; return d.n || g.getAttr('modType'); };

  /* ---------------- snapshot of the live design ---------------- */
  function designSnapshot(){
    ensureIds();
    const rid = n => { const r=roomOf(n); return r ? r.getAttr('scid') : null; };
    const rooms = layer.find('.room').map(r=>{ const sv=r.getAttr('services')||{};
      return { id:r.getAttr('scid'), name:roomName(r), type:r.getAttr('rtype')||'room',
        size_ft:(r.width()/FT).toFixed(1)+' x '+(r.height()/FT).toFixed(1),
        services:Object.keys(sv).filter(k=>sv[k]), paint:r.getAttr('paint')||null, walls:wallsOf(r) }; });
    // one room drawn as parts joined by an open wall (an L-shaped bedroom: "M. Bedroom" and "M. Bedroom (2)")
    rooms.forEach(o=>{ const j=new Set(); Object.values(o.walls).forEach(w=>w.openings.forEach(e=>{ if(/^open/.test(e.type) && e.to_room && e.to_room!==o.name) j.add(e.to_room); })); if(j.size) o.joined_with=[...j]; });
    const modular = layer.find('.modular').map(g=>{ const def=MODULES[g.getAttr('modType')]||{};
      const o = { id:g.getAttr('scid'), module_id:g.getAttr('modType'), name:def.n, room_id:rid(g), wall:WALL_NAME[modSide(g)],
        width_mm:Math.round(g.getAttr('wft')*304.8), price:Math.round(g.getAttr('price')||0) };
      { const r=roomOf(g), sd=modSide(g); if(r && sd){ const c=along(g, r, sd), h=halfLen(g); o.from_mm=Math.round(Math.max(0, c-h)/FT*304.8); o.to_mm=Math.round((c+h)/FT*304.8); } }
      if(def.hl) o.code = def.hl.code;
      if(isAppliance(def)) o.brand = (g.getAttr('brands')||{})[def.d2] || null;
      else { o.finish = g.getAttr('finish'); if(!(hl() && def.d2==='hlslab')) o.grade = g.getAttr('grade'); }
      return o; });
    const loose = layer.find('.sku').filter(g=>!g.getAttr('prop')).map(g=>({ id:g.getAttr('scid'), sku:g.getAttr('skuId'), name:g.getAttr('skuName'),
      room_id:rid(g), in_quote:!!g.getAttr('accepted'), price:Math.round(g.getAttr('price')||0) }));
    const props = layer.find('.sku').filter(g=>g.getAttr('prop')).map(g=>({ id:g.getAttr('scid'), sku:g.getAttr('skuId'), name:g.getAttr('skuName'), room_id:rid(g) }));
    const q = quoteTotals();
    const sel = (typeof selected!=='undefined' && selected && selected.getAttr) ? (selected.getAttr('scid')||null) : null;
    const c = (typeof currentCustomer!=='undefined' && currentCustomer) || null;
    return {
      customer: c ? { name:c.name, budget_target:(typeof currentParams!=='undefined'&&currentParams&&currentParams.budgetPeak)||null } : null,
      selected_item_id: sel,
      rooms, modular, loose, styling_props: props,
      totals: { list_before_discount:q.listCore, customer_pays:q.payable, suggestions_outside_quote:q.recTotal },
    };
  }

  // each wall of a room: its length and its doors, windows and openings, measured along it (top and bottom walls from their
  // left end, left and right walls from their top end), a door kept on the room next door that stands in this wall too
  // (PD, 13 Dec 2026: "We just want to even identify where the door is": the chat asked which wall the bedroom's door was on)
  function wallsOf(r){
    const rx=r.x(), ry=r.y(), rw=r.width(), rh=r.height(), tol=2*(typeof WALL_HALF==='number' ? WALL_HALF : 3)+2, mm=p=>Math.round(p/FT*304.8), out={};
    const line={ T:['y', ry, 'x', rx, rw], B:['y', ry+rh, 'x', rx, rw], L:['x', rx, 'y', ry, rh], R:['x', rx+rw, 'y', ry, rh] };
    const all=[]; layer.find('.room').forEach(q=>(q.openings||[]).forEach(o=>{ const sd=o.getAttr('side'), off=o.getAttr('off'), w=o.getAttr('wpx');
      const pt=sd==='T' ? { x:q.x()+off, y:q.y() } : sd==='B' ? { x:q.x()+off, y:q.y()+q.height() } : sd==='L' ? { x:q.x(), y:q.y()+off } : { x:q.x()+q.width(), y:q.y()+off };
      all.push({ o, q, horiz:sd==='T' || sd==='B', pt, w }); }));
    Object.keys(line).forEach(sd=>{ const [ax, v, al, a0, len]=line[sd], horiz=sd==='T' || sd==='B';
      const ops=all.filter(x=>x.horiz===horiz && Math.abs(x.pt[ax]-v)<=tol && x.pt[al]>a0-1 && x.pt[al]<a0+len+1).map(x=>{ const c=x.pt[al]-a0, t0=x.o.getAttr('openType')||'door', t=t0==='door' && x.o.getAttr('open') ? 'open (no door: the room goes on)' : t0;
        const e={ type:t, from_mm:mm(Math.max(0, c-x.w/2)), to_mm:mm(Math.min(len, c+x.w/2)) }; if(x.q!==r) e.to_room=roomName(x.q);
        else { const nb=layer.find('.room').find(z=>z!==r && Math.abs((horiz ? (sd==='T' ? z.y()+z.height() : z.y()) : (sd==='L' ? z.x()+z.width() : z.x()))-v)<=tol
          && (horiz ? (x.pt.x>z.x() && x.pt.x<z.x()+z.width()) : (x.pt.y>z.y() && x.pt.y<z.y()+z.height()))); if(nb) e.to_room=roomName(nb); }
        if(t==='door' && x.o.getAttr('slide')) e.sliding=true; return e; })
        .filter((e, i, A)=>A.findIndex(f=>f.type===e.type && Math.abs(f.from_mm-e.from_mm)<20 && Math.abs(f.to_mm-e.to_mm)<20)===i);   // one opening kept on both rooms: once
      out[WALL_NAME[sd]]={ length_mm:mm(len), openings:ops }; });
    return out;
  }

  /* ---------------- the catalogue + instructions (frozen per conversation) ---------------- */
  function catalogueText(){
    const mm = ft => Math.round(ft*304.8);
    const mods = (window.MOD_ORDER||Object.keys(MODULES)).filter(id=>MODULES[id] && !MODULES[id].discontinued && !(window.SCV3_SUNSET && SCV3_SUNSET.old(id))).map(id=>{ const d=MODULES[id];
      const fam = d.hl ? (d.hl.group+' / '+d.hl.role) : (d.kind||'');
      const size = d.kind==='run' ? ('run, sized to the wall, depth '+mm(d.depthFt)) : (mm(d.wFt||0)+' x '+mm(d.depthFt||0)+' x '+mm(d.heightFt||0));
      const price = d.d2==='hl' ? (rs(d.price)+' at premium') : d.pricePerFt ? (rs(d.pricePerFt)+'/ft by grade') : d.price ? (rs(d.price)+' by grade') : 'by grade';
      return `${id} | ${d.n} | ${d.room||''} | ${fam} | ${size} | ${price}`; }).join('\n');
    const fin = FINISH_ORDER.map(k=>`${k}: ${FINISHES[k].n}`).join(', ');
    const gr = GRADE_ORDER.map(k=>`${k}: ${(GRADES[k]||{}).n||k}`).join(', ');
    const app = Object.keys(MATERIALS.appliances).map(cat=> cat+': '+MATERIALS.appliances[cat].map(o=>`${o.k} (${o.n})`).join(', ')).join('\n');
    // furniture, appliances and styling props the designer can add (internal placement-only entries, category starting "_", left out),
    // with whether each can be had: its store price, an estimate, or styling (a prop: placed, not quoted)
    const META = Object.keys(SKU_META).filter(id=>!String(SKU_META[id].c||'').startsWith('_') && !(SKUS[id] && SKUS[id].discontinued) && !(SKU_META[id].hl && SKU_META[id].hl.closed));
    const tag = id=>{ const s=SKU_META[id], h=s.hl||{}; return s.c==='Props' ? 'styling, not quoted' : (h.live && h.price) ? 'store price' : 'price estimate'; };
    const dims = id=>{ const o=SKUS[id]; return o ? `${Math.round(o.w*304.8)} x ${Math.round(o.d*304.8)} x ${Math.round(o.h*304.8)}` : ''; };
    const loose = META.filter(id=>SKU_META[id].c!=='Props')
      .map(id=>{ const s=SKU_META[id]; return `${id} | ${(SKUS[id]&&SKUS[id].name)||s.n} | ${s.c} | ${dims(id)} | ${rs(s.p)} | ${tag(id)}`; }).join('\n');
    const props = META.filter(id=>SKU_META[id].c==='Props')
      .map(id=>{ const s=SKU_META[id]; return `${id} | ${(SKUS[id]&&SKUS[id].name)||s.n} | ${(s.hl||{}).zone||''} | ${dims(id)}`; }).join('\n');
    return `Modular modules (id | name | room | family | width x depth x height mm | price):\n${mods}\n\n`
      + `Finishes (id: name): ${fin}\n\nMaterial grades (id: name): ${gr}\n`
      + (window.MATERIAL_RULES ? `Material rules (a unit is never below these; a lower grade asked for is held at the rule's grade, so say so):\n${MATERIAL_RULES.map(r=>`- ${r.what}: ${r.least} at the least, never ${r.never} (grade ${r.minGrade} or above), because ${r.why}`).join('\n')}\n` : '')
      + `\nAppliance brands (id (name)):\n${app}\n\n`
      + `Loose furniture and appliances (sku | name | category | width x depth x height mm | price | how it is priced):\n${loose}\n\n`
      + (window.SCStyles && SCStyles.offered('kitchen').length ? `Kitchen styles (style_id | name | moods | base / wall / counter | backsplash). Applying one repaints the kitchen units by role and the counter, colour only: the units stay as they are, with their prices (a marble counter is dearer):\n${SCStyles.offered('kitchen').map(k=>`${k.id} | ${k.name} | ${(k.moods||[]).join(', ')} | ${(k.base||{}).name||'-'} / ${(k.wall||{}).name||'-'} / ${(k.counter||{}).name||'-'} | ${k.backsplash||'-'}`).join('\n')}\n\n` : '')
      + (window.SCStyles && SCStyles.offered('wardrobe').length ? `Wardrobe styles (style_id | name | moods | shutters / second colour on / insert | loft). Applying one repaints a bedroom's wardrobes and the lofts over them, colour only:\n${SCStyles.offered('wardrobe').map(k=>`${k.id} | ${k.name} | ${(k.moods||[]).join(', ')} | ${(k.shutter||{}).name||'-'} / ${k.second && SCStyles.PATTERN[k.pattern] ? k.second.name+' on '+SCStyles.PATTERN[k.pattern] : '-'} / ${(k.insert||{}).name||'-'} | ${(k.loft||{}).name||'-'}`).join('\n')}\n\n` : '')
      + (window.SCStyles && SCStyles.offered('tv').length ? `TV unit styles (style_id | name | moods | console / cabinets / back panel / shelves and top). Applying one repaints the TV wall of a living room, colour only:\n${SCStyles.offered('tv').map(k=>`${k.id} | ${k.name} | ${(k.moods||[]).join(', ')} | ${(k.base||{}).name||'-'} / ${(k.tall||{}).name||'-'} / ${(k.wall||{}).name||'-'} / ${(k.accent||{}).name||'-'}`).join('\n')}\n\n` : '')
      + (props ? `Styling props (sku | name | where it goes: kitchen, living, bedroom, bath, wall | width x depth x height mm). Placed for the look, never in the quote:\n${props}\n\n` : '')
      + `Services: ${SERVICES_LIST.map(([k,n])=>k+' ('+n+')').join(', ')}\n`
      + `Wall paint colours (code name): ${PAINTS_NOW().map(([h,n])=>h+' '+n).join(', ')}`;
  }
  /* ---------------- the catalogue each request needs (PD, 21 Oct 2026) ----------------
     The whole catalogue went to Claude with every new chat: 1,866 loose items and 918 modules, about 247,000 tokens to
     start one. Now the system prompt carries only what never changes in a chat (the instructions, finishes, grades,
     material rules, the looks, services, paints and an index of the catalogue by kind with counts and price ranges),
     and each request carries the lines it needs, by rules:
       what it names     words in the request pick kinds (KINDS): "a king bed" the beds, "a darker TV unit" the TV units
       this or it        the selected item's own kind, and its room
       where             a room named ("the master", "kitchen", "Bedroom 3") or the selected item's room narrows the units
       a follow-up       naming nothing new ("a cheaper one", "make it walnut") keeps the last request's kinds and rooms
       how many          loose pieces at most 40 a kind (25 when three or more), ranked: what is in the design, those that
                         fit the room, near the price of what is there, store prices first; units one line a family with
                         the ids of its widths, never the parts the canvas adds itself (loft sides, top fillers)
       anything else     Claude asks find_items (words, a size, a price); the tool searches the whole catalogue here and
                         sends up to 25 lines back, at most twice a request, and then Claude answers
     The tool still checks every id against the live catalogue (planSteps), so a slice never lets a wrong id through. */
  const mmOf = ft => Math.round((ft||0)*304.8);
  const KINDS = [
    { k:'sofa',      ask:/sofa|couch|sectional|seater|recliner|settee|lounger/,                                     item:/\bsofas?\b|sectional|recliner|settee/ },
    { k:'bed',       ask:/\bbeds?\b|\bking\b|\bqueen\b|bunk|headboard|single bed|double bed|daybed/,                   item:/\bbeds?\b|furniture\.beds|daybed|bunk/ },
    { k:'chair',     ask:/chair|stool|ottoman|pouf|bench|armchair/,                                                    item:/chair|stool|ottoman|pouf|bench/ },
    { k:'table',     ask:/coffee table|cent(re|er) table|side table|end table|nightstand|bedside|console table/,        item:/coffee|side.?table|nightstand|bedside|console table/ },
    { k:'dining',    ask:/dining|dinner table/,                                                                        item:/dining/ },
    { k:'study',     ask:/study|desk|work from home|\bwfh\b|office|work table/,                                        item:/study|desk|office/, mod:/study/ },
    { k:'storage',   ask:/shoe|crockery|book ?(shelf|case)|shelf|shelves|display|sideboard|chest|drawers|storage unit/, item:/furniture\.storage|shoe|crockery|book ?shelf|display|sideboard|chest of/, mod:/storage|display|shoe|crockery|shelf|drawers|sideboard/ },
    { k:'puja',      ask:/puja|pooja|mandir|temple|prayer/,                                                            item:/mandir|puja|pooja|shrine/, mod:/puja|pooja|shrine|mandir/ },
    { k:'tv',        ask:/\btv\b|television|entertainment|media unit|tv wall/,                                         item:/\btv\b|television|led tv|qled|oled/, mod:/tv unit|tvwall|tv wall|tvpanel|tv panel|preset/ },
    { k:'wardrobe',  ask:/wardrobe|almirah|closet|\bloft|cupboard/,                                                     mod:/wardrobe|^loft\/loft[12]|loft frame/ },
    // a kitchen unit asked for by what it holds or does (PD, 12 Dec 2026: "where is the cylinder unit here?" brought no
    // kitchen units, and the chat said the catalogue had none, though V3 makes them)
    { k:'kitchen',   ask:/kitchen|base (unit|cabinet)|wall (unit|cabinet)|tall unit|pantry|pull.?out|corner|drawer unit|counter|backsplash|handleless|gola|shutter|cylinder|\bgas\b|\blpg\b|blind corner|carousel|magic corner|cargo|wicker|basket|bottle|cutlery|tandem|lift.?up|loft|sink unit|hob unit|janitor|larder/, room:'Kitchen' },
    { k:'appliance', ask:/fridge|refrigerator|\bhob\b|stove|cooktop|chimney|oven|microwave|\botg\b|dishwasher|washing machine|dryer|geyser|water heater|purifier|\bsink\b|induction/,
                     item:/appliances|fridge|refrigerator|\bhob\b|cooktop|chimney|oven|microwave|\botg\b|dishwasher|washing machine|dryer|geyser|purifier|\bsink\b|induction/, appl:true },
    { k:'lights',    ask:/light|lamp|chandelier|pendant|\bfans?\b|\bac\b|air ?con/,                                     item:/lighting|light|lamp|chandelier|pendant|ceiling fan|\bfan\b|air condition|split ac|\bac\b/ },
    { k:'decor',     ask:/curtain|blind|drape|rug|carpet|plant|art\b|painting|mirror|vase|decor|cushion|panell?ing|partition|jaali/, item:/curtain|blind|rug|carpet|plant|wall art|painting|mirror|vase|decor/, mod:/curtain|partition|panelling|jaali|divider/ },
    { k:'bath',      ask:/vanity|bathroom|toilet|washroom|wash basin/,                                                  mod:/vanity/, room:'Toilet' },
  ];
  const ROOMS_ASKED = [ [/kitchen/, 'Kitchen'], [/master|bedroom|kids|child|guest|parents/, 'Bedroom'], [/living|hall\b|lounge/, 'Living'],
    [/foyer|entrance|entry/, 'Foyer'], [/bath|toilet|washroom/, 'Toilet'], [/wall panel|partition|curtain/, 'Walls'] ];
  const isPart = (id, d) => /@/.test(id) || /^(loftSide|loftTopFiller|loftBase)/.test(((d.hl||{}).role)||'');      // pieces the canvas adds itself
  const modText = (id, d) => `${(d.hl||{}).group||''}/${(d.hl||{}).role||''} ${d.n||''} ${d.room||''} ${id}`.toLowerCase();
  const looseText = id => { const s=SKU_META[id]||{}, h=s.hl||{}; return `${h.category||s.c||''} ${(SKUS[id]&&SKUS[id].name)||s.n||''} ${h.role||''} ${h.code||''}`.toLowerCase(); };
  const looseOk = id => { const s=SKU_META[id]; return s && !String(s.c||'').startsWith('_') && s.c!=='Props' && !(SKUS[id] && SKUS[id].discontinued) && !(s.hl && s.hl.closed); };
  const looseLine = id => { const s=SKU_META[id], o=SKUS[id]; const h=s.hl||{};
    return `${id} | ${(o&&o.name)||s.n} | ${h.category||s.c} | ${o ? `${mmOf(o.w)} x ${mmOf(o.d)} x ${mmOf(o.h)}` : ''} | ${rs(s.p)} | ${(h.live && h.price) ? 'store price' : 'price estimate'}`; };
  const modPrice = d => d.d2==='hl' ? (rs(d.price)+' at premium') : d.pricePerFt ? (rs(d.pricePerFt)+'/ft by grade') : d.price ? (rs(d.price)+' by grade') : 'by grade';
  // a family a line: its name, room and kind, and the id of each width (swap_module takes an id)
  function moduleLines(pick){
    const fam = new Map();
    // never what the catalogue no longer offers: a discontinued unit, or on V3 an old kitchen unit (js/v3_units.js sunset).
    // (MOD_ORDER is the page's own constant, not on window: so every module is read here, and those filtered)
    (window.MOD_ORDER||Object.keys(MODULES)).forEach(id=>{ const d=MODULES[id]; if(!d || d.discontinued || (window.SCV3_SUNSET && SCV3_SUNSET.old(id)) || isPart(id, d) || !pick(id, d)) return;
      const key=((d.hl||{}).code ? String(d.hl.code).replace(/-\d{3,4}(?=$|-)/,'') : d.n)+'|'+(d.room||'');
      if(!fam.has(key)) fam.set(key, []); fam.get(key).push([id, d]); });
    return [...fam.values()].map(list=>{ const [id0, d0]=list[0], f=d0.hl ? (d0.hl.group+' / '+d0.hl.role) : (d0.kind||'');
      const sizes = d0.kind==='run' ? `run, sized to the wall, depth ${mmOf(d0.depthFt)}` : list.slice(0,10).map(([id, d])=>`${mmOf(d.wFt)} (${id})`).join(', ') + (list.length>10 ? `, and ${list.length-10} more widths` : '');
      return `${d0.n} | ${d0.room||''} | ${f} | ${d0.kind==='run' ? id0+' | ' : ''}${sizes} | depth ${mmOf(d0.depthFt)}, height ${mmOf(d0.heightFt)} | ${modPrice(d0)}`; });
  }
  function kindsOf(text){ const t=String(text||'').toLowerCase(); return KINDS.filter(K=>K.ask.test(t)); }
  function kindsOfItem(n){
    if(!n || !n.getAttr) return [];
    if(n.getAttr('modType')){ const id=n.getAttr('modType'), d=MODULES[id]||{}, t=modText(id, d);
      return KINDS.filter(K=>(K.mod && K.mod.test(t)) || (K.room && K.room===d.room && !K.mod && !(K.appl)) || (K.appl && isAppliance(d))); }
    const t=looseText(n.getAttr('skuId')); return KINDS.filter(K=>K.item && K.item.test(t));
  }
  function roomsAsked(text){ const t=String(text||'').toLowerCase(); return ROOMS_ASKED.filter(([re])=>re.test(t)).map(([,r])=>r); }
  const roomType = r => { const t=(r && r.getAttr('rtype'))||''; return t==='bed' ? 'Bedroom' : t==='kitchen' ? 'Kitchen' : t==='living' ? 'Living' : t==='vestibule' ? 'Foyer' : /toilet/.test(t) ? 'Toilet' : null; };
  // the lines for one request
  function catalogueFor(text){
    const sel=(typeof selected!=='undefined' && selected && selected.getAttr) ? selected : null, selRoom=sel && roomOf(sel);
    let kinds=[...new Set([...kindsOf(text), ...(/\b(this|it|that|the selected)\b/i.test(text) || !kindsOf(text).length ? kindsOfItem(sel) : [])])];
    let rooms=[...new Set([...roomsAsked(text), roomType(selRoom)].filter(Boolean))];
    // a follow-up that refers back ("make it walnut", "a cheaper one", "show me others"): what the last request was about.
    // A question that names nothing ("what is the total?") gets no lines
    const refers=/\b(it|this|that|one|ones|them|those|these|instead|another|others?|cheaper|bigger|smaller|wider|narrower|darker|lighter|more|else|same)\b/i.test(text);
    if(!kinds.length && S.scope && refers){ kinds=S.scope.kinds; if(!rooms.length) rooms=S.scope.rooms; }
    if(!kinds.length) return { kinds, rooms, text:'' };
    S.scope={ kinds, rooms };                                                    // a question in between keeps the last scope
    const per = kinds.length>=3 ? 25 : 40, inDesign=new Set(layer.find('.sku').map(n=>n.getAttr('skuId')));
    const out=[];
    kinds.forEach(K=>{
      // units: the kind's families, in the rooms asked for (a kitchen request: the kitchen's units)
      if(K.mod || K.room || K.appl){
        const lines=moduleLines((id, d)=>{ const t=modText(id, d);
          if(K.appl) return isAppliance(d) && K.item.test(t);
          if(K.mod && !K.mod.test(t)) return false;
          if(K.room && d.room!==K.room) return false;
          if(K.k==='kitchen' && isAppliance(d)) return false;
          return !rooms.length || !d.room || rooms.includes(d.room) || d.room==='Walls' || K.room===d.room; });
        // the families that carry the words asked first, so a long kitchen list never cuts the one asked for
        const ws=String(text||'').toLowerCase().split(/[^a-z0-9]+/).filter(w=>w.length>3 && !/^(where|what|which|here|there|this|that|with|unit|units|kitchen|please|show|want|need|have|corner|corners)$/.test(w)).map(w=>w.replace(/s$/, ''));
        const hit=l=>{ const t=l.toLowerCase(); return ws.filter(w=>t.includes(w)).length; };
        if(ws.length) lines.sort((p, q)=>hit(q)-hit(p));
        if(lines.length) out.push(`${K.k} units (name | room | family | widths in mm (id) | size | price):\n${lines.slice(0, 60).join('\n')}${lines.length>60 ? `\n(${lines.length-60} more families: find_items)` : ''}`);
      }
      // loose pieces: ranked, at most `per`
      if(K.item){
        const all=Object.keys(SKU_META).filter(id=>looseOk(id) && K.item.test(looseText(id)));
        const ref=layer.find('.sku').filter(n=>K.item.test(looseText(n.getAttr('skuId')))).map(n=>+((SKU_META[n.getAttr('skuId')]||{}).p)||0).filter(Boolean)[0] || 0;
        const fits=id=>{ const o=SKUS[id]; if(!o || !selRoom) return 1; return (o.w*FT<selRoom.width() && o.d*FT<selRoom.height()) || (o.d*FT<selRoom.width() && o.w*FT<selRoom.height()) ? 1 : 0; };
        const score=id=>{ const s=SKU_META[id], h=s.hl||{}; return (inDesign.has(id) ? 1000 : 0) + fits(id)*100 + ((h.live && h.price) ? 50 : 0) - (ref ? Math.min(40, Math.abs((+s.p||0)-ref)/Math.max(ref,1)*40) : 0); };
        const top=all.sort((a,b)=>score(b)-score(a)).slice(0, per);
        if(top.length) out.push(`${K.k} (sku | name | category | width x depth x height mm | price | how it is priced), ${top.length} of ${all.length}${all.length>top.length ? '; find_items for the rest, by words, a size or a price' : ''}:\n${top.map(looseLine).join('\n')}`);
      }
    });
    return { kinds, rooms, text:out.join('\n\n') };
  }
  // what the catalogue holds, by kind: the index in the system prompt
  function catalogueIndex(){
    const lines=KINDS.map(K=>{ const loose=K.item ? Object.keys(SKU_META).filter(id=>looseOk(id) && K.item.test(looseText(id))) : [];
      const ps=loose.map(id=>+SKU_META[id].p||0).filter(Boolean).sort((a,b)=>a-b);
      const mods=(K.mod||K.room||K.appl) ? moduleLines((id, d)=>{ const t=modText(id, d); return K.appl ? isAppliance(d) && K.item.test(t) : (!K.mod || K.mod.test(t)) && (!K.room || d.room===K.room) && !(K.k==='kitchen' && isAppliance(d)); }).length : 0;
      return `${K.k}: ${loose.length ? `${loose.length} pieces${ps.length ? `, ${rs(ps[0])} to ${rs(ps[ps.length-1])}` : ''}` : ''}${loose.length && mods ? '; ' : ''}${mods ? `${mods} unit families` : ''}`; });
    return lines.join('\n');
  }
  // find_items: the whole catalogue searched here, by words, a size and a price
  function findItems(a){
    const q=String(a.query||'').toLowerCase(), K=KINDS.find(k=>k.k===a.kind);
    const maxP=(()=>{ const m=q.match(/(?:under|below|less than|upto|up to|max(?:imum)?)\s*(?:rs\.?|₹)?\s*([\d.,]+)\s*(k|l|lakh|lac)?/); if(!m) return 0; const n=parseFloat(m[1].replace(/,/g,'')); return m[2]==='k' ? n*1e3 : m[2] ? n*1e5 : n; })();
    const words=q.replace(/(?:under|below|less than|upto|up to|max(?:imum)?)\s*(?:rs\.?|₹)?\s*[\d.,]+\s*(k|l|lakh|lac)?/g,' ').split(/[^a-z0-9]+/).filter(w=>w.length>2 && !/^(the|and|with|for|one|some|show|find|any|that|this|room|please)$/.test(w));
    const hits=[];
    Object.keys(SKU_META).forEach(id=>{ if(!looseOk(id)) return; const t=looseText(id); if(K && K.item && !K.item.test(t)) return; if(maxP && (+SKU_META[id].p||0)>maxP) return;
      const n=words.filter(w=>t.includes(w)).length; if(words.length && !n) return; hits.push([n, looseLine(id)]); });
    const mods=moduleLines((id, d)=>{ const t=modText(id, d); if(K && K.mod && !K.mod.test(t)) return false; if(K && K.room && d.room!==K.room) return false; if(K && !K.mod && !K.room && !K.appl) return false;
      return !words.length || words.some(w=>t.includes(w)); }).map(l=>[1, 'unit: '+l]);
    const all=hits.concat(mods).sort((x,y)=>y[0]-x[0]).slice(0, 25).map(x=>x[1]);
    return `find_items "${a.query}"${a.kind && a.kind!=='any' ? ` (${a.kind})` : ''}: ${all.length ? all.length+' found' : 'nothing found'}${all.length ? '\n'+all.join('\n') : ''}`;
  }
  // find_units: the kitchen's unit families matched to what the designer means (js/unit_intent.js), each with where its
  // rules would put it in this kitchen: the unit it takes the place of (its id here), or why it cannot go there
  // a search Claude asked for: a kitchen unit sought by where it goes to the unit rules, anything else to the catalogue
  const look = a => (a.kind==='kitchen' && a.place && window.SCUnitIntent && SCUnitIntent.PLACES.includes(a.place)) ? findUnits(a) : findItems(a);
  function findUnits(a){
    const U=window.SCUnitIntent; if(!U) return 'find_units: not available here';
    if(a.need==null){ const q=String(a.query||''); a=Object.assign({}, a, { need:q, row:/\bwall\b|overhead|over the/i.test(q) ? 'wall' : /\btall\b|pantry|larder|oven/i.test(q) ? 'tall' : /\bloft\b/i.test(q) ? 'loft' : 'any' }); }
    let room=null; try{ room=need(a.room_id, 'room'); }catch(e){}
    if(!room) room=layer.find('.room').find(r=>r.getAttr('rtype')==='kitchen') || null;
    const hits=U.find({ need:a.need, row:a.row, place:a.place }, room);
    const lines=hits.map(h=>{ const f=h.family, sp=h.spot, ids=f.ids.slice(0, 6).map(id=>`${Math.round(MODULES[id].wFt*304.8)} (${id})`).join(', ');
      const at=!sp ? '' : sp.ok ? `here ${U.PLACE_WORDS[sp.place] || 'beside the corner'}: place_unit module_id ${sp.id} takes the place of ${MODULES[sp.at.getAttr('modType')].n} (${sp.at.getAttr('scid')}, ${Math.round(sp.ft*304.8)} mm) as ${sp.family.d.n}${sp.notes.length ? `; ${sp.notes.join('; ')}` : ''} (rules ${sp.rules.join(', ')})`
        : `here ${U.PLACE_WORDS[a.place] || a.place}: cannot, ${sp.why}`;
      return `${f.d.n} | ${ids} | ${h.describe}${at ? ' | '+at : ''}`; });
    return `find_units "${a.need}" (${a.row}, ${a.place})${room ? ` in ${roomName(room)}` : ''}: ${lines.length ? lines.length+' families\n'+lines.join('\n') : 'nothing matches; the nearest by name: '+findItems({ query:a.need, kind:'kitchen' })}`;
  }
  // the system prompt's catalogue: what stays the same through a chat
  function catalogueBase(){
    const fin = FINISH_ORDER.map(k=>`${k}: ${FINISHES[k].n}`).join(', ');
    const gr = GRADE_ORDER.map(k=>`${k}: ${(GRADES[k]||{}).n||k}`).join(', ');
    const app = Object.keys(MATERIALS.appliances).map(cat=> cat+': '+MATERIALS.appliances[cat].map(o=>`${o.k} (${o.n})`).join(', ')).join('\n');
    const props = Object.keys(SKU_META).filter(id=>SKU_META[id].c==='Props' && !String(SKU_META[id].c||'').startsWith('_'))
      .map(id=>{ const s=SKU_META[id], o=SKUS[id]; return `${id} | ${(o&&o.name)||s.n} | ${(s.hl||{}).zone||''}`; }).join('\n');
    return `The catalogue, by kind (each request below carries the lines it needs; find_items searches the rest):\n${catalogueIndex()}\n\n`
      + `Finishes (id: name): ${fin}\n\nMaterial grades (id: name): ${gr}\n`
      + (window.MATERIAL_RULES ? `Material rules (a unit is never below these; a lower grade asked for is held at the rule's grade, so say so):\n${MATERIAL_RULES.map(r=>`- ${r.what}: ${r.least} at the least, never ${r.never} (grade ${r.minGrade} or above), because ${r.why}`).join('\n')}\n` : '')
      + `\nAppliance brands (id (name)):\n${app}\n\n`
      + (window.SCStyles && SCStyles.offered('kitchen').length ? `Kitchen styles (style_id | name | moods | base / wall / counter | backsplash). Applying one repaints the kitchen units by role and the counter, colour only:\n${SCStyles.offered('kitchen').map(k=>`${k.id} | ${k.name} | ${(k.moods||[]).join(', ')} | ${(k.base||{}).name||'-'} / ${(k.wall||{}).name||'-'} / ${(k.counter||{}).name||'-'} | ${k.backsplash||'-'}`).join('\n')}\n\n` : '')
      + (window.SCStyles && SCStyles.offered('wardrobe').length ? `Wardrobe styles (style_id | name | moods | shutters / second colour on / insert | loft):\n${SCStyles.offered('wardrobe').map(k=>`${k.id} | ${k.name} | ${(k.moods||[]).join(', ')} | ${(k.shutter||{}).name||'-'} / ${k.second && SCStyles.PATTERN[k.pattern] ? k.second.name+' on '+SCStyles.PATTERN[k.pattern] : '-'} / ${(k.insert||{}).name||'-'} | ${(k.loft||{}).name||'-'}`).join('\n')}\n\n` : '')
      + (window.SCStyles && SCStyles.offered('tv').length ? `TV unit styles (style_id | name | moods | console / cabinets / back panel / shelves and top):\n${SCStyles.offered('tv').map(k=>`${k.id} | ${k.name} | ${(k.moods||[]).join(', ')} | ${(k.base||{}).name||'-'} / ${(k.tall||{}).name||'-'} / ${(k.wall||{}).name||'-'} / ${(k.accent||{}).name||'-'}`).join('\n')}\n\n` : '')
      + (props ? `Styling props (sku | name | where it goes). Placed for the look, never in the quote:\n${props}\n\n` : '')
      + `Services: ${SERVICES_LIST.map(([k,n])=>k+' ('+n+')').join(', ')}\n`
      + `Wall paint colours (code name): ${PAINTS_NOW().map(([h,n])=>h+' '+n).join(', ')}`;
  }
  function systemPrompt(){
    return `You are the design assistant inside SpaceCraft, HomeLane's home-interiors design tool. A HomeLane designer is chatting with you while working on a customer's home. Each message gives you the current design as JSON (rooms, modular units, loose furniture, services, totals) followed by the designer's request.

Turn the request into edits the tool can apply, using only the operations in the response schema:
- swap_module: change a unit's facade on the same carcass (PD's rule, 13 Dec 2026). The carcass a person laid stays: the new module must be the same kind of unit (base for base, wall for wall, tall for tall, wardrobe for wardrobe) and made at exactly the old one's width. Drawers to shutters, a 2-shutter to a 1-shutter, a plain door to glass: all facade changes. A module not made at that width is not offered; the tool refuses it.
- resize_unit: change one carcass's width (mm), a separate step from a facade change. One carcass at a time, never pushing another unit along: to make a 400 and a 600 side by side into 500 and 500, first shrink the 600 to 500 with toward_id the 400 (so the freed space is on its side), then widen the 400 to 500. The tool refuses a widening with no free space beside it and says to shrink the neighbour first. Only resize when the person asks for sizes to change.
- run_wardrobe: lay a wardrobe run along one wall of a room, made to the space, with its lofts and the fillers where it
  meets a wall, the way a first design lays one (hinged, or sliding where the room is small or the brief asks). from_mm and
  to_mm are along that wall as each room's "walls" gives them (top and bottom walls from their left end, left and right from
  their top end); -1 for either means the clear end on that side: a corner, a door, its swing or a window, or a unit on the
  next wall standing in the corner. It never runs over a door or its swing. Wardrobes, lofts and fillers already on that wall
  inside the span are replaced; the rest of the room stays. For an L: keep the wardrobe on the one wall and run_wardrobe the
  other from the corner to the door (e.g. from_mm -1, to_mm -1 on the wall with the door: it stops beside the door and at the
  wardrobe in the corner). Each room's "walls" lists its doors and windows (to_room says where a door leads), and every unit has
  from_mm and to_mm along its wall: read them to find where a door is, never ask the person which wall a door is on. A room
  drawn in parts ("M. Bedroom" and "M. Bedroom (2)", joined_with each other by an open wall) is one room to the person: its
  entrance door may be on either part, and an L-shaped run may go on both (one run_wardrobe per wall, the corner first).
  kind "sliding" lays sliding doors made to the span (PD, 15 Dec 2026: "convert the hinged wardrobe to a sliding door
  wardrobe, floor to ceiling"), "hinged" hinged ones, "auto" as a first design would. Every run has its loft up to the
  ceiling, so a run is floor to ceiling already: to turn a hinged wardrobe into a sliding one, floor to ceiling, run_wardrobe
  the same wall over the same span with kind "sliding" (it replaces the whole run there, lofts, fillers and side panels
  included; never remove the units one by one first). front puts a glass or mirror front on the wardrobe's doors ("fluted"
  for fluted glass), "plain" its finish alone, "keep" the doors as the run's other wardrobes have them.
- set_front: a wardrobe's door fronts (Catalogue V3's front types): mirror, clear, frosted, fluted or bronze glass, or plain
  (its finish alone). Use it for "fluted glass", "frosted glass" or "mirror" on wardrobes, never a finish: the finishes are
  colours on the board under the glass. A unit that can't take it is said, not changed.
- move_item: move a piece already in the design, a loose piece or a unit (PD, 14 Dec 2026: the chat must do the work on
  the screen, never tell the person to drag). how "line_up": target is another item's id; the piece slides along the
  target's wall until their centres line up ("centre the sofa on the TV": item_id the sofa, target the TV or the TV
  console), mm 0. how "shift": target is the plan's "left", "right", "up" or "down", mm how far. A unit moved either way is
  seated on its wall as a drag on the plan seats it. Refused, with why, where the piece would leave its room, stand in a
  door's swing or on another piece. how "to_wall": a bed pushed sideways until one long side stands at a wall (target: the
  plan's left, right, top or bottom, or "auto"), its head where it is, mm 0. Small Indian bedrooms often have the bed against a wall:
  a bed needs clear floor along only one long side or its foot (PD, 13 Dec 2026). Its bedside on that side moves across or
  comes out. Refused where it would stand in a door's swing or keep no way to it.
- set_tv_wall: replace the living room's whole TV wall (console, panel, flanks, storage, shelves) with one of the TV wall
  presets by its name, as "TV walls on offer" lists them: fitted to this wall by the TV wall rules, laid with the catalogue's
  parts, priced. Use it when the person asks to replace the TV unit or TV wall with a preset or names one. Asked to
  choose without a name, name three or four fitting ones in the reply and lay none. Never assemble a TV wall from add_module
  for this; a TV unit style (set_room_style) only recolours the units already there.
- side_shutter: only when the person asks for one: a side shutter at an open end of a wardrobe run (item_id: any unit in it):
  the shallow unit screwed to the end wardrobe's side, opening from the side, for hanging or an ironing board (V3's W2 side
  shutter, 400 to 600 wide, 150 to 300 deep). end: the end as the plan shows it (left or right on a top or bottom wall, top or
  bottom on a left or right wall), or auto for its open end. Never add one unasked (PD, 14 Dec 2026).
- close_side: close the open side of a wardrobe or loft run (item_id: any unit in it, usually the selected one): a 50 mm
  filler with its side closed beside the wardrobe and the loft's side panel over it, or a loft's side panel alone. A
  wardrobe or loft side is left open only where a wall closes it (PD, 13 Dec 2026). Use it whenever the person asks for a
  filler, a side panel or a loft filler at a unit's side; never add_module for those (add_module looks for a free wall).
- add_module: add a catalogue module to a room, on a wall named as seen on the 2D plan (top, bottom, left, right) or "auto" to let the tool pick the wall with the most free space.
- remove: remove any modular unit or loose piece.
- set_finish / set_grade: change the shutter finish or the material grade. item_ids can list unit ids, room ids (meaning every unit in that room) or the single word "all".
- set_appliance_brand: the brand of a hob, chimney, oven or sink.
- swap_loose / add_loose / set_in_quote: loose furniture. in_quote true means the customer asked for it and it is in the quote. false means it is a recommendation shown outside the quote.
- set_service / set_paint: home decor services per room, and the wall paint colour.
- set_room_style: paint a bedroom's wardrobes (a wardrobe style, ws_ ids) or a living room's TV wall (a TV unit style, ts_ ids) in one of the catalogue's styles. room_id is that room's id, or "all" for every bedroom with wardrobes (or every TV wall). It changes the look only; the units stay.
- set_kitchen_style: paint the kitchen in one of the catalogue's kitchen styles (two-tone or one colour): base units, wall units, lofts, tall units, open shelves and the counter each take the style's shade. It changes the look only; the units stay.
- offer_options: show the designer 2 to 4 catalogue choices to pick from; the one they click is placed. mode "add" puts it in target_id, a room id, or for a styling prop the id of the unit or piece it stands on (a lamp on a bedside, a vase on the TV unit). mode "swap" replaces target_id, an item in the design, with the chosen one. choices are module ids, skus or kitchen style ids from the catalogue, best first (for kitchen styles, mode "add" and target_id the kitchen's room id). question is a short line over the choices, e.g. "Which sofa for the living room?".

When to offer choices:
- The designer asks for kitchen colours or styles without naming one ("a two-tone kitchen", "something warmer for the kitchen", "show me green kitchens"): offer_options with kitchen style ids that match.
- The same for wardrobes or the TV unit ("a mirror wardrobe", "two-tone wardrobes for the kids room", "a darker TV unit"): offer_options with wardrobe or TV unit style ids, mode "add" and target_id the bedroom's or living room's id.
- The designer asks to find, see, suggest or choose a piece, prop or unit ("show me sofas", "what lamps do we have", "a smaller coffee table", "something to put on the bedside"), or asks to add or swap one without naming exactly which: use offer_options, with no other action for that item. Pick choices that suit the room and its size (the catalogue gives each size), and say in reply what sets them apart in a few words.
- They name exactly one item, or say to just do it: make the direct edit (add_loose, swap_loose, add_module, swap_module).
- Nothing in the catalogue matches: say so plainly, name the nearest there is, and return no actions. New items are added in SKU Creator, not here.

Rules:
- Use only ids that appear in the current design, in the catalogue lines a request carries, or in find_items results. Never invent ids, modules or skus.
- find_items: when the lines a request carries don't hold what the designer wants (another size, a price, a kind not sent), ask for it with find_items (query: plain words, a size or "under 40k"; kind: the kind from the index, or "any"), with no other action. The tool sends the results back and you answer then. At most twice for one request.
- Kitchen units asked for by what they hold, do or where they go ("a cylinder unit in a corner", "somewhere for oil bottles by the hob", "a drainer over the sink", "more drawers"): first find_items with kind "kitchen", no other action. query: what the unit should hold or do in plain words, with "wall", "tall" or "loft" if it is one; place: where it should go, one of corner, beside_hob, beside_sink, under_sink, under_hob, over_sink, over_hob, run_end, loft, anywhere. The tool sends back the unit families that match, each described, with where each would go in this kitchen by its rules (the unit it would take the place of) or why it cannot. Then place the one that fits the ask with place_unit (module_id from those results, room_id the kitchen, the same place), or offer_options when several fit equally. Never say the catalogue has no such unit before that search has answered. For any other find_items, place is "".
- place_unit puts a kitchen unit where the rules say for that place: it takes the place of the unit there, made at its width, in the kitchen's opening. Use it rather than add_module or swap_module for kitchen units asked for by place. When find_units says it cannot go there, say why in plain words and offer the nearest place it can.
- "this", "it" or "the selected one" means selected_item_id when it is set.
- If the request could mean several items and you cannot tell which, ask one short question and return no actions. If it cannot be done with these operations, say so plainly and return no actions.
- If the designer asks a question rather than for a change, answer it from the snapshot and return no actions.
- Talk like a designer to a colleague: name each thing by what it is and where it is ("the upper cabinets on the kitchen's left wall", "the master bedroom's sliding wardrobe", "the chimney"). Never write an id, a module id, a code or a catalogue number in reply (no m144, r3, hl_..., f12): those are for the actions only. Keep reply to one or two sentences; the cards show the detail.
- Bringing the cost down ("cheaper", "save", "reduce the cost", "over budget", "what else can I change"): do not list ideas in words; make them, as actions the tool prices one by one, and the designer unticks any to keep. Work in this order, and stop once the saving asked for (or about the gap to the budget) is reached:
  1. the same job done by a cheaper build: kitchen drawer units to shutter units of the same width where the catalogue has one (fewer drawers, more shutters), a sliding or folding wardrobe to a hinged one, glass or profile shutters to plain ones, a tall unit to a base and wall unit pair; use find_items kind "kitchen" or "wardrobe" first to get the cheaper units, then swap_module.
  2. a cheaper material grade on the same units (set_grade), room by room.
  3. appliances and loose furniture out of the quote: set_in_quote false (a chimney, hob or sink the customer may already own stays on the plan as optional); never remove an appliance for cost.
  4. only then optional units (a second row of wall units, crockery units, wall panels, wallpaper); never a kitchen's base units, a bedroom's wardrobe or the living room's TV unit.
  reply then says, in one sentence, what kind of savings these are and that each can be unticked.
- Do not quote prices or totals for your edits. The tool calculates and shows the price impact.
- reply: one or two short sentences to the designer, in plain words, saying what you are changing (or asking your question). No em dashes.
${hl() ? '- HomeLane sells from one catalogue, Nucleus: the made-to-measure cabinetry (the modular units, module ids starting hl_, with their counter tops) and everything ready-made (loose furniture, decor, and the hob, sink and chimney). If the designer says Valence, they mean the ready-made pieces: it is all Nucleus now.\n' : ''}${hl() ? '- This design runs on the HomeLane catalogue. Each HomeLane unit (module ids starting hl_) is priced as quoted at the premium grade (BWR plywood, laminate fronts); economy (Pre-lam) and standard cost less, luxe (Signature, acrylic fronts) more. A finish change only changes the look. Counter tops have one price per foot. To cut cost, lower the grade or swap units.\n' : ''}
${catalogueBase()}`;
  }

  /* ---------------- response schema (strict structured output) ---------------- */
  const STR = { type:'string' }, BOOL = { type:'boolean' }, IDS = { type:'array', items:{ type:'string' } };
  const op = (name, props) => ({ type:'object', additionalProperties:false,
    required:['op', ...Object.keys(props)], properties:Object.assign({ op:{ type:'string', enum:[name] } }, props) });
  function actionSchema(){
    return { type:'object', additionalProperties:false, required:['reply','actions'], properties:{
      reply: STR,
      actions: { type:'array', items:{ anyOf:[
        op('swap_module', { item_id:STR, module_id:STR }),
        op('resize_unit', { item_id:STR, width_mm:{ type:'number' }, toward_id:STR }),
        op('close_side', { item_id:STR }),
        op('side_shutter', { item_id:STR, end:{ type:'string', enum:['auto','left','right','top','bottom'] } }),
        op('set_tv_wall', { name:STR }),
        op('add_module', { module_id:STR, room_id:STR, wall:{ type:'string', enum:['top','bottom','left','right','auto'] } }),
        op('run_wardrobe', { room_id:STR, wall:{ type:'string', enum:['top','bottom','left','right'] }, from_mm:{ type:'number' }, to_mm:{ type:'number' }, kind:{ type:'string', enum:['auto','hinged','sliding'] }, front:{ type:'string', enum:['keep','plain','mirror','clear','frosted','fluted','bronze'] } }),
        op('set_front', { item_ids:IDS, front:{ type:'string', enum:['plain','mirror','clear','frosted','fluted','bronze'] } }),
        op('move_item', { item_id:STR, how:{ type:'string', enum:['line_up','shift','to_wall'] }, target:STR, mm:{ type:'number' } }),
        op('remove', { item_id:STR }),
        op('set_finish', { item_ids:IDS, finish:{ type:'string', enum:FINISH_ORDER.slice() } }),
        op('set_grade', { item_ids:IDS, grade:{ type:'string', enum:GRADE_ORDER.slice() } }),
        op('set_appliance_brand', { item_id:STR, appliance:{ type:'string', enum:['hob','chimney','oven','sink'] }, brand:STR }),
        op('swap_loose', { item_id:STR, sku:STR }),
        op('add_loose', { sku:STR, room_id:STR, in_quote:BOOL }),
        op('set_in_quote', { item_id:STR, in_quote:BOOL }),
        op('set_service', { room_id:STR, service:{ type:'string', enum:SERVICES_LIST.map(s=>s[0]) }, on:BOOL }),
        op('set_paint', { room_id:STR, colour:{ type:'string', enum:PAINTS_NOW().map(p=>p[0]) } }),
        op('offer_options', { question:STR, mode:{ type:'string', enum:['add','swap'] }, target_id:STR, choices:IDS }),
        op('set_kitchen_style', { style_id:STR }),
        op('set_room_style', { style_id:STR, room_id:STR }),
        // find_items carries a place for kitchen units sought by where they go (js/unit_intent.js), and place_unit puts
        // one there by rule; both as plain words, since a separate search op or fixed lists made the answer's grammar
        // too large for Claude's strict output (12 Dec 2026: two more ops tipped it over)
        op('find_items', { query:STR, kind:{ type:'string', enum:['any', ...KINDS.map(K=>K.k)] }, place:STR }),
        ...(window.SCUnitIntent ? [op('place_unit', { module_id:STR, room_id:STR, place:STR })] : []),
      ] } },
    } };
  }

  /* ---------------- snapshot / restore of the design layer (dry runs + undo) ---------------- */
  const cloneAttrs = n => JSON.parse(JSON.stringify(n.getAttrs()));
  function snapDesign(){
    return {
      mods: layer.find('.modular').map(cloneAttrs),
      skus: layer.find('.sku').map(cloneAttrs),
      rooms: layer.find('.room').map(r=>({ node:r, services:JSON.parse(JSON.stringify(r.getAttr('services')||null)),
        paint:r.getAttr('paint')||null, accent:JSON.parse(JSON.stringify(r.getAttr('accent')||null)) })),
    };
  }
  function restoreDesign(s){
    layer.find('.modular').forEach(g=>g.destroy());
    layer.find('.sku').forEach(g=>g.destroy());
    s.mods.forEach(a=>{ if(!MODULES[a.modType]) return; addModule(a.modType); const g=layer.find('.modular').slice(-1)[0]; g.setAttrs(a); redrawModule(g); });
    s.skus.forEach(a=>{ if(!SKUS[a.skuId]) return; addSku(a.skuId, !!a.accepted); const g=layer.find('.sku').slice(-1)[0]; g.setAttrs(a); });
    s.rooms.forEach(x=>{ if(!x.node || !x.node.getLayer()) return; x.node.setAttr('services', x.services); x.node.setAttr('paint', x.paint); x.node.setAttr('accent', x.accent); });
    restackFloor(); selectNode(null); updateSummary(); layer.batchDraw();
  }
  // a fingerprint of the design, to know whether anything changed since an apply
  function designSig(){
    const r = v => Math.round(v*10)/10, js = a => a.map(x=>JSON.stringify(x)).sort();   // order-free
    return JSON.stringify([
      js(layer.find('.modular').map(g=>[g.getAttr('modType'), r(g.x()), r(g.y()), g.rotation(), r(g.getAttr('wft')), g.getAttr('finish'), g.getAttr('grade'), g.getAttr('brands'), g.getAttr('price')])),
      js(layer.find('.sku').map(g=>[g.getAttr('skuId'), r(g.x()), r(g.y()), g.rotation(), !!g.getAttr('accepted')])),
      js(layer.find('.room').map(n=>[n.getAttr('scid'), n.getAttr('services'), n.getAttr('paint'), n.getAttr('accent')])),
    ]);
  }

  /* ---------------- edit operations: validate (plan) + run against the live canvas ---------------- */
  const fail = msg => { throw new Error(msg); };
  const need = (id, kind) => { const n=byId(id); if(!n) fail(`can't find ${id} in the design`);
    if(kind==='modular' && !n.hasName('modular')) fail(`${id} is not a modular unit`);
    if(kind==='sku' && !n.hasName('sku')) fail(`${id} is not a loose piece`);
    if(kind==='room' && !n.hasName('room')) fail(`${id} is not a room`);
    return n; };
  // vertical band a module occupies in 3D (ft), so a wall cabinet never "collides" with the base unit under it
  const vband = def => { const lo=def.mountFt||def.baseFt||0; return [lo, lo+(def.heightFt||0)]; };
  const along = (g, room, side) => (side==='T'||side==='B') ? g.x()-room.x() : g.y()-room.y();
  const halfLen = g => g.getAttr('wft')*FT/2;
  // occupied intervals (px along the wall) of units on a wall that share a vertical band with `def`
  function occupied(room, side, def, except){
    const [lo,hi] = vband(def);
    return layer.find('.modular').filter(g=> g!==except && roomOf(g)===room && modSide(g)===side).filter(g=>{
      const [a,b] = vband(MODULES[g.getAttr('modType')]||{}); return a<hi-0.05 && b>lo+0.05; })
      .map(g=>{ const c=along(g,room,side), h=halfLen(g); return [c-h, c+h, g]; });
  }
  function overlapNote(g){
    const room=roomOf(g); if(!room) return null; const side=modSide(g), c=along(g,room,side), h=halfLen(g);
    // a TV panel stands behind the TV unit, its foot behind the unit's top: not in its way
    const tvPanel = n => !!(window.HL_IS_TV_PANEL && HL_IS_TV_PANEL(MODULES[n.getAttr('modType')]));
    const tvUnit = n => !tvPanel(n) && /^tv|livingBase|livingTop/.test(((MODULES[n.getAttr('modType')]||{}).hl||{}).role||'');
    const hit = occupied(room, side, MODULES[g.getAttr('modType')]||{}, g).find(([a,b,o])=> a < c+h-3 && b > c-h+3 && !((tvPanel(g) && tvUnit(o)) || (tvUnit(g) && tvPanel(o))));
    return hit ? `overlaps the ${modName(hit[2])}; nudge it on the plan` : null;
  }
  // which units an item_ids list means (unit ids, room ids, or "all"); appliances never take a finish/grade
  function unitsFor(ids){
    const out = new Set(), mods = layer.find('.modular');
    (ids||[]).forEach(id=>{
      if(id==='all') mods.forEach(g=>out.add(g));
      else if(id && id[0]==='r'){ const r=need(id,'room'); mods.filter(g=>roomOf(g)===r).forEach(g=>out.add(g)); }
      else out.add(need(id,'modular'));
    });
    return [...out].filter(g=>!isAppliance(MODULES[g.getAttr('modType')]));
  }
  // a finish never re-costs a HomeLane unit; a grade does (js/hl_grades.js), except counter tops (one price per foot)
  const fixedPrice = g => ['hl','hlslab'].includes((MODULES[g.getAttr('modType')]||{}).d2);
  const fixedGrade = g => (MODULES[g.getAttr('modType')]||{}).d2==='hlslab' || (!window.HL_GRADED && fixedPrice(g));
  const accentColour = () => { const f=(typeof currentParams!=='undefined'&&currentParams&&currentParams.finish)||'white';
    return ({graphite:'#3a3d44',walnut:'#6e4a30',blue:'#3f5772',sage:'#8a9a86',white:'#b7a794',oak:'#b7a794',acrylic:'#c9b9a6'})[f]||'#b7a794'; };

  const OPS = {
    swap_module(a){
      const g=need(a.item_id,'modular'), def=MODULES[a.module_id]; if(!def) fail(`${a.module_id} is not in the catalogue`);
      const room=roomOf(g); if(!room) fail('that unit is not inside a room');
      const oldDef=MODULES[g.getAttr('modType')]||{};
      // a facade change on the same carcass (PD, 13 Dec 2026: "if I have laid out a certain carcase structure, all the changes
      // I do must be within that structure. The facade change on the same carcase needs to happen. To change carcase is a
      // separate flow"): the same kind of unit, made at exactly the old one's width; resizing is resize_unit, one at a time
      const oldMM=Math.round(g.getAttr('wft')*304.8);
      const KIND=[[/wardrobe/i,'wardrobe'],[/loft/i,'loft'],[/wall (unit|cabinet)|wall\b/i,'wall unit'],[/tall|pantry|larder/i,'tall unit'],[/vanity/i,'vanity'],[/filler/i,'filler'],
        [/base|hob|sink|drawer|pull ?out|corner|cylinder/i,'base unit'],[/tv|crockery|shoe|study|dresser|sideboard/i,'living unit']];
      const kindOf=d=>{ const n=String((d&&d.n)||''); const k=KIND.find(([re])=>re.test(n)); return k ? k[1] : (d&&d.d2)||'unit'; };
      if(!isAppliance(def) && !isAppliance(oldDef) && kindOf(def)!==kindOf(oldDef)) fail(`a ${kindOf(def)} can't take a ${kindOf(oldDef)}'s place: that is a different carcass`);
      let wFt=def.kind==='run' ? g.getAttr('wft') : def.wFt;
      if(def.kind!=='run' && !isAppliance(def)){
        const sized=window.HL_SIZES && def.hl && HL_SIZES(def, 'w');
        const mm=sized ? HL_SNAP_W(def, oldMM) : Math.round(def.wFt*304.8);
        if(!(mm>0) || Math.abs(mm-oldMM)>5) fail(`${def.n} is not made at ${oldMM} mm, this carcass's width (its sizes ${sized ? sized.min+' to '+sized.max+' mm' : mm+' mm'}): a facade change keeps the carcass; resize the carcass first if the size should change`);
        wFt=oldMM/304.8; }
      const dw = def.kind==='run' || isAppliance(def) ? 0 : Math.round(wFt*304.8) - oldMM;
      return { icon:'⇄', text:`${roomName(room)}: ${oldDef.n} → ${def.n}`, note: isAppliance(def) ? null : 'the same carcass, a new facade',
        run(){ const g=need(a.item_id,'modular'), room=roomOf(g), side=modSide(g);
          const n=placeModAt(a.module_id, room, side, along(g,room,side), wFt);
          if(!isAppliance(def)) n.setAttrs({ finish:g.getAttr('finish')||n.getAttr('finish'), grade:g.getAttr('grade')||n.getAttr('grade') });
          if(isAppliance(def) && def.d2===oldDef.d2) n.setAttr('brands', JSON.parse(JSON.stringify(g.getAttr('brands')||{})));
          if(def.kind!=='run' && !isAppliance(def)){ n.setAttr('wft', wFt); n.offsetX(wFt*FT/2); }   // made at its carcass's width
          if(def.kind!=='run' && !isAppliance(def) && Math.abs(n.getAttr('wft')-g.getAttr('wft'))>2/304.8){ const got=Math.round(n.getAttr('wft')*304.8); n.destroy(); fail(`${def.n} came out ${got} mm, not its carcass's ${oldMM} mm`); }
          n.setAttr('scid', g.getAttr('scid')); g.destroy(); redrawModule(n); repriceModule(n);
          this.placed=n; return overlapNote(n); } };
    },
    // a carcass made wider or narrower: its own step, one carcass at a time (PD, 13 Dec 2026: "If I want to change the sizes,
    // I have to first change the first one to 500, the next one to 500, and then reapply the validations again"). It never
    // pushes another unit along: widening takes only the free space beside it, so the neighbour is shrunk first
    resize_unit(a){
      const g=need(a.item_id,'modular'), def=MODULES[g.getAttr('modType')]||{}, U=window.SCUnitSize;
      if(!U || !def.hl) fail('this unit is not made to measure');
      const w=HL_SIZES(def, 'w'); if(!w) fail(`${def.n} comes in one width only`);
      const now0=Math.round(g.getAttr('wft')*304.8), want=HL_SNAP_W(def, +a.width_mm);
      if(!(want>0)) fail('give the width in mm');
      if(want===now0) fail(`${def.n} is ${now0} mm already${Math.round(+a.width_mm)!==want ? ` (its steps: ${w.step} mm, ${w.min} to ${w.max})` : ''}`);
      return { icon:'↔', text:`${roomName(roomOf(g))}: ${def.n} ${now0} → ${want} mm`, note:want>now0 ? 'into the free space beside it, nothing pushed' : 'the space it frees left beside it',
        // checked as it runs, after the steps before it: a shrink then a widening is one carcass after the other
        run(){ const g=need(a.item_id,'modular'), now=Math.round(g.getAttr('wft')*304.8);
          if(want>now){ // widened on one side only, into space no other unit in its row (floor or wall) stands on, inside the room
            const rad=(g.rotation()||0)*Math.PI/180, ax=Math.cos(rad), ay=Math.sin(rad), grow=want-now, addPx=grow/304.8*FT, tol=1.5;
            const row=n=>{ let m=n.getAttr('mountFt'); if(m==null) m=(MODULES[n.getAttr('modType')]||{}).mountFt; return m!=null && m>0.5 ? 'wall' : 'floor'; }, rowG=row(g);
            const others=layer.find('.modular').filter(n=>{ if(n===g || row(n)!==rowG) return false; const d=MODULES[n.getAttr('modType')]||{};
              return !(d.d2==='hob' || d.d2==='sink' || d.d2==='chimney' || d.d2==='hlslab'); }).map(n=>n.getClientRect({ relativeTo:layer }));
            const r0=g.getClientRect({ relativeTo:layer }), room=roomOf(g);
            const fits=k=>{ const r=Object.assign({}, r0), dx=k*ax*addPx, dy=k*ay*addPx;
              if(Math.abs(dx)>0.01){ if(dx>0) r.width+=dx; else { r.x+=dx; r.width-=dx; } } if(Math.abs(dy)>0.01){ if(dy>0) r.height+=dy; else { r.y+=dy; r.height-=dy; } }
              if(room && (r.x<room.x()+WALL_HALF-tol || r.y<room.y()+WALL_HALF-tol || r.x+r.width>room.x()+room.width()-WALL_HALF+tol || r.y+r.height>room.y()+room.height()-WALL_HALF+tol)) return false;
              return !others.some(o=>Math.min(r.x+r.width, o.x+o.width)-Math.max(r.x, o.x)>tol && Math.min(r.y+r.height, o.y+o.height)-Math.max(r.y, o.y)>tol); };
            const side=fits(1) ? 1 : fits(-1) ? -1 : 0;
            if(!side) fail(`no room to widen it by ${grow} mm: the units beside it stand there. Shrink the unit beside it first, one carcass at a time`);
            const add=grow/304.8*FT; g.setAttr('wft', want/304.8); g.offsetX(g.getAttr('wft')*FT/2); g.x(g.x()+side*ax*add/2); g.y(g.y()+side*ay*add/2); redrawModule(g); repriceModule(g); }
          else { // keep the edge away from the unit that will take the space (toward_id), else the edge against a wall or neighbour
            const rad=(g.rotation()||0)*Math.PI/180, ax=Math.cos(rad), ay=Math.sin(rad), cut=(now-want)/304.8*FT; let dir=0;
            const o=a.toward_id && byId(a.toward_id); if(o){ const d=(o.x()-g.x())*ax+(o.y()-g.y())*ay; dir=d>0 ? 1 : -1; }
            else { const r=U.reach(g, 0.02); dir=r.plus>=0.01 && r.minus<0.01 ? 1 : r.minus>=0.01 && r.plus<0.01 ? -1 : 0; }
            g.setAttr('wft', want/304.8); g.offsetX(g.getAttr('wft')*FT/2); g.x(g.x()-dir*ax*cut/2); g.y(g.y()-dir*ay*cut/2); redrawModule(g); repriceModule(g); }
          this.placed=g; return overlapNote(g); } };
    },
    place_unit(a){
      const U=window.SCUnitIntent; if(!U) fail('placing by rule is not available here');
      const room=need(a.room_id,'room'), sp=U.spot(a.module_id, room, a.place);
      if(!sp.ok) fail(`it cannot go ${U.PLACE_WORDS[a.place]||a.place}: ${sp.why}`);
      const def=MODULES[sp.id], old=sp.at, oldDef=MODULES[old.getAttr('modType')]||{};
      return { icon:'⇄', text:`${roomName(room)}: ${def.n} ${U.PLACE_WORDS[sp.place] || 'beside the corner'}, in place of ${oldDef.n}`, note:[`${Math.round(sp.ft*304.8)} mm`, ...sp.notes].join('; '),
        run(){ const room=need(a.room_id,'room'), s=U.spot(a.module_id, room, a.place); if(!s.ok) fail(s.why);
          const g=s.at, side=modSide(g), mount=g.getAttr('mountFt');
          const n=placeModAt(s.id, room, side, along(g,room,side), s.ft);
          n.setAttrs({ finish:g.getAttr('finish')||n.getAttr('finish'), grade:g.getAttr('grade')||n.getAttr('grade') });
          if(mount!=null && (MODULES[s.id]||{}).mountFt>0.5) n.setAttr('mountFt', mount);
          n.setAttr('scid', g.getAttr('scid')); g.destroy(); redrawModule(n); repriceModule(n);
          if(window.SC_KITCHEN_SETTLE) try{ SC_KITCHEN_SETTLE(room); }catch(e){}
          this.placed=n; return overlapNote(n); } };
    },
    // a wardrobe run along a wall (js/hl_reveal.js HL_WARDROBE_RUN, as a first design lays one; PD, 13 Dec 2026: "run
    // wardrobes from the start of the door, from the space that's next to the door, up to where it is right now")
    run_wardrobe(a){
      const side=WALL_SIDE[a.wall]; if(!side) fail('unknown wall');
      if(!window.HL_WARDROBE_RUN || !window.HL_WARDROBE_STRETCHES) fail('laying a wardrobe run is not available here');
      const room=need(a.room_id,'room'), px=v=>v/304.8*FT, mm=p=>Math.round(p/FT*304.8);
      const len=(side==='T'||side==='B') ? room.width() : room.height();
      const isWr=g=>{ const d=MODULES[g.getAttr('modType')]||{}, r=(d.hl||{}).role||''; return (window.HL_IS_WARDROBE && HL_IS_WARDROBE(d)) || /wardrobe|^loft|Loft$/i.test(r+' '+(d.n||'')) || (/Filler/i.test(r) && /wardrobe|sliding/i.test(r+' '+(d.n||''))); };
      // where it can go: the wall's clear stretches, less a unit on another wall standing in its corner (a wardrobe there)
      const span=()=>{ const depth=px(650), rx=room.x(), ry=room.y(), rw=room.width(), rh=room.height();
        const band=side==='T' ? { x:rx, y:ry, w:rw, h:depth } : side==='B' ? { x:rx, y:ry+rh-depth, w:rw, h:depth } : side==='L' ? { x:rx, y:ry, w:depth, h:rh } : { x:rx+rw-depth, y:ry, w:depth, h:rh };
        let free=HL_WARDROBE_STRETCHES(room, side).map(x=>x.slice()); if(window.SCPull && SCPull.backed) free=SCPull.backed(room, side, free);   // an open join backed by a unit (js/wardrobe_extend.js)
        layer.find('.modular').filter(g=>roomOf(g)===room && modSide(g)!==side && !isAppliance(MODULES[g.getAttr('modType')])).forEach(g=>{ const b=g.getClientRect({ relativeTo:layer, skipStroke:true, skipShadow:true });
          if(b.x>=band.x+band.w || b.x+b.width<=band.x || b.y>=band.y+band.h || b.y+b.height<=band.y) return;
          const lo=(side==='T'||side==='B') ? b.x-rx : b.y-ry, hi=lo+((side==='T'||side==='B') ? b.width : b.height);
          free=free.flatMap(([p,q])=>hi<=p || lo>=q ? [[p,q]] : [[p, Math.min(q, lo)], [Math.max(p, hi), q]]).filter(([p,q])=>q-p>px(300)); });
        const want=[a.from_mm>=0 ? px(a.from_mm) : null, a.to_mm>=0 ? px(a.to_mm) : null];
        const pick=want[0]!=null || want[1]!=null ? free.map(([p,q])=>[Math.max(p, want[0]!=null ? want[0] : p), Math.min(q, want[1]!=null ? want[1] : q)]).filter(([p,q])=>q-p>px(300)).sort((x,y)=>(y[1]-y[0])-(x[1]-x[0]))[0]
          : free.sort((x,y)=>(y[1]-y[0])-(x[1]-x[0]))[0];
        return { pick, free }; };
      const { pick, free }=span();
      if(!pick) fail(`the ${a.wall} wall of ${roomName(room)} has no clear stretch for a wardrobe${free.length ? ` there (clear: ${free.map(([p,q])=>`${mm(p)} to ${mm(q)} mm`).join(', ')})` : ': doors, their swings, windows or units take it'}`);
      const old=()=>layer.find('.modular').filter(g=>roomOf(g)===room && modSide(g)===side && isWr(g)).filter(g=>{ const c=along(g, room, side), h=halfLen(g); return c+h>pick[0]+2 && c-h<pick[1]-2; });
      const kind=a.kind==='sliding' || a.kind==='hinged' ? a.kind : 'auto', front=a.front && a.front!=='keep' ? a.front : null;
      // asked to slide where no live slider is made that narrow: refused before anything is taken out, with the walls a
      // slider does fit (PD, 15 Dec 2026: the run came back hinged twice)
      if(kind==='sliding'){
        const sizes=(HL_ROLE.wardrobeSliding||[]).concat(HL_ROLE.wardrobeOverlaySliding||[]).filter(id=>MODULES[id] && !MODULES[id].closed).concat(window.HL_V3_SLIDERS ? HL_V3_SLIDERS() : []).map(id=>window.HL_SIZES && HL_SIZES(MODULES[id]) || { min:Math.round(MODULES[id].wFt*304.8) });
        const least=sizes.length ? Math.min(...sizes.map(z=>z.min)) : Infinity;
        const FILL=50;   // the 50 mm filler at each wall a wardrobe meets (Hinged Wardrobe CID; js/hl_reveal.js WARDROBE_FILLER_MM)
        if(mm(pick[1]-pick[0])<least+2*FILL-1){
          const names={ T:'top', B:'bottom', L:'left', R:'right' }, other=[];
          // a wall's clear stretches less what stands on it that isn't a wardrobe (a bed's side tables, a dresser, a bed)
          const onWall=sd=>layer.find('.modular').filter(g=>roomOf(g)===room && modSide(g)===sd && !isWr(g)).map(g=>[along(g, room, sd)-halfLen(g), along(g, room, sd)+halfLen(g)])
            .concat(layer.find('.sku').filter(n=>!n.getAttr('prop') && roomOf(n)===room && /bed/i.test(n.getAttr('skuName')||'') && window.SCBedWall && SCBedWall.sideOf && SCBedWall.sideOf(n)===sd).map(n=>{ const b=n.getClientRect({ relativeTo:layer }), h=(sd==='T'||sd==='B'); return h ? [b.x-room.x(), b.x+b.width-room.x()] : [b.y-room.y(), b.y+b.height-room.y()]; }));
          ['T','B','L','R'].forEach(sd=>{ const occ=onWall(sd); (HL_WARDROBE_STRETCHES(room, sd)||[]).forEach(([p,q])=>{
            let parts=[[p,q]]; occ.forEach(([x,y])=>{ parts=parts.flatMap(([u,v])=>y<=u || x>=v ? [[u,v]] : [[u, Math.min(v, x)], [Math.max(u, y), v]]); });
            parts.forEach(([u,v])=>{ if(mm(v-u)>=least+2*FILL) other.push(`the ${names[sd]} wall, ${mm(u)} to ${mm(v)} mm`); }); }); });
          fail(`no sliding wardrobe fits the ${a.wall} wall's ${mm(pick[1]-pick[0])} mm: the narrowest made now is ${least} mm, and ${least+2*FILL} mm with its fillers at the walls${other.length ? `; one fits on ${other.join(' or ')}` : ''}`);
        }
      }
      return { icon:'▥', text:`${roomName(room)}: a ${kind==='auto' ? '' : kind+' '}wardrobe run on the ${a.wall} wall, ${mm(pick[0])} to ${mm(pick[1])} mm (${mm(pick[1]-pick[0])} mm)${front && front!=='plain' ? `, ${(window.SCFronts && SCFronts.KINDS[front] || { n:front }).n.toLowerCase()} fronts` : ''}${old().length ? `, in place of ${old().length} unit${old().length>1?'s':''} there` : ''}`,
        note:'made to the space with its lofts up to the ceiling and its fillers, never over a door or its swing',
        run(){ const room=need(a.room_id,'room'), { pick }=span(); if(!pick) fail('no clear stretch for it now');
          const main=g=>isWr(g) && !/loft|filler/i.test(((MODULES[g.getAttr('modType')]||{}).hl||{}).role||'');
          const peer=old().find(main) || layer.find('.modular').find(g=>roomOf(g)===room && main(g));
          const look=peer ? { finish:peer.getAttr('finish'), grade:peer.getAttr('grade') } : null;
          // the whole run goes, and what it leaves (a filler or side panel past the room's edge) with it
          const gone=old(), boxes=gone.map(g=>g.getClientRect({ relativeTo:layer, skipStroke:true, skipShadow:true }));
          gone.forEach(g=>{ if(typeof selected!=='undefined' && selected===g) selectNode(null); g.destroy(); });
          if(boxes.length && window.SCWardrobeExtend && SCWardrobeExtend.sweep) SCWardrobeExtend.sweep(boxes);
          const before=new Set(layer.find('.modular'));
          HL_WARDROBE_RUN(room, side, pick[0], pick[1], kind==='auto' ? {} : { sliding:kind==='sliding', hinged:kind==='hinged' });
          const made=layer.find('.modular').filter(g=>!before.has(g));
          if(!made.length) fail('no wardrobe fits that stretch');
          const slid=made.some(g=>/sliding/i.test(((MODULES[g.getAttr('modType')]||{}).hl||{}).role||''));
          // a look carried over is its colour; the glass or mirror front is the run's own (front), else the peer's
          const SF=window.SCFronts, baseFk=look && SF ? SF.baseOf(look.finish) : look && look.finish, peerFront=look && SF && SF.parse(look.finish);
          if(look) made.forEach(g=>{ g.setAttrs({ finish:baseFk, grade:look.grade }); redrawModule(g); repriceModule(g); });
          const want=front ? (front==='plain' ? null : front) : (peerFront ? peerFront.kind : null), refused=[];
          if(SF && (want || front==='plain')) made.filter(main).forEach(g=>{ if(!want){ SF.set(g, null); return; } if(SF.offered(g).includes(want)) SF.set(g, want); else refused.push(modName(g)); });
          this.placed=made[0];
          const live=(HL_ROLE.wardrobeSliding||[]).concat(HL_ROLE.wardrobeOverlaySliding||[]).concat(window.HL_V3_SLIDERS ? HL_V3_SLIDERS() : []).map(id=>window.HL_SIZES && HL_SIZES(MODULES[id])).filter(Boolean), least=live.length ? Math.min(...live.map(z=>z.min)) : 0;
          const notes=[kind==='sliding' && !slid ? `no sliding wardrobe fits this stretch (${mm(pick[1]-pick[0])} mm; the narrowest made now starts at ${least} mm), so it is hinged` : null, refused.length ? `${refused.join(', ')} can't take ${want} fronts` : null, made.map(overlapNote).find(Boolean)].filter(Boolean);
          // said on the step itself: the overlap check after the turn redoes a step's warning
          const said=notes.filter(n=>n!==made.map(overlapNote).find(Boolean)); if(said.length) this.note=said.join('; ');
          return notes.join('; ') || null; } };
    },
    // a wardrobe's door fronts as Catalogue V3 makes them (js/fronts3d.js; PD, 15 Dec 2026: the chat said "the library has no
    // fluted glass front", while the master's wardrobe wore fluted glass)
    set_front(a){
      if(!window.SCFronts) fail('glass and mirror fronts are not available here');
      const units=unitsFor(a.item_ids); if(!units.length) fail('no units to change');
      const can=units.filter(g=>a.front==='plain' || SCFronts.offered(g).includes(a.front)), cant=units.filter(g=>!can.includes(g));
      if(!can.length) fail(`${describeUnits(units)} can't take ${a.front} fronts`);
      const n=a.front==='plain' ? 'plain, its finish alone' : (SCFronts.KINDS[a.front]||{ n:a.front }).n;
      return { icon:'▤', text:`${describeUnits(can)}: fronts → ${n}`, note:cant.length ? `${describeUnits(cant)} can't take it and stay as they are` : null,
        run(){ unitsFor(a.item_ids).filter(g=>can.includes(g) || a.front==='plain' || SCFronts.offered(g).includes(a.front)).forEach(g=>SCFronts.set(g, a.front==='plain' ? null : a.front)); } };
    },
    // a bed against a wall (js/bed_wall.js; PD, 13 Dec 2026: "people like to push the beds against the wall")
    side_shutter(a){
      if(!window.SCWardrobeExtend || !SCWardrobeExtend.sideShutter) fail('side shutters are not available here');
      const g=need(a.item_id,'modular'), room=roomOf(g);
      return { icon:'▯', text:`${room ? roomName(room)+': ' : ''}a side shutter at the ${a.end==='auto' ? 'open' : a.end} end of the wardrobe`, note:'opens from the side; drawn and priced as a one-shutter wardrobe for now',
        run(){ const r=SCWardrobeExtend.sideShutter(need(a.item_id,'modular'), a.end); if(!r.ok) fail(r.why); this.placed=r.n; return null; } };
    },
    // a piece moved (PD, 14 Dec 2026, of the chat telling him to drag the sofa: "Why is the AI chat not able to do actual
    // work on the screen?"): lined up on another piece along its wall, shifted by a distance, or a bed pushed to a wall
    move_item(a){
      if(a.how==='to_wall'){
        if(!window.SCBed) fail('pushing a bed to a wall is not available here');
        const bed=need(a.item_id,'sku'), room=roomOf(bed), wall=String(a.target||'auto').toLowerCase();
        return { icon:'⇤', text:`${room ? roomName(room)+': ' : ''}the ${bed.getAttr('skuName')||'bed'} pushed against the ${wall==='auto' ? 'nearer' : wall} wall`,
          note:'one long side at the wall; the other side and the foot keep the way to it',
          run(){ const r=SCBed.toWall(need(a.item_id,'sku'), wall); if(!r.ok) fail(r.why); this.placed=bed; return null; } };
      }
      const n=byId(a.item_id); if(!n || !(n.hasName('sku') || n.hasName('modular'))) fail(`${a.item_id} is not a unit or loose piece in the design`);
      const isMod=n.hasName('modular'), name=isMod ? modName(n) : (n.getAttr('skuName')||'piece'), room=roomOf(n);
      const box=x=>{ const b=x.getClientRect({ relativeTo:layer, skipStroke:true, skipShadow:true }); return { x:b.x, y:b.y, w:b.width, h:b.height }; };
      const mid=x=>{ const b=box(x); return { x:b.x+b.w/2, y:b.y+b.h/2 }; };
      let dx=0, dy=0, what;
      if(a.how==='line_up'){
        const t=byId(a.target); if(!t || t===n) fail(`${a.target} is not another item in the design`);
        // the target's wall: a unit's own side, a loose piece's facing (0 or 180 degrees: it runs along x)
        const along=t.hasName('modular') ? (/^[TB]$/.test(modSide(t)) ? 'x' : 'y') : ((((Math.round((t.rotation()||0)/90)*90)%180)+180)%180===0 ? 'x' : 'y');
        const m0=mid(n), m1=mid(t); if(along==='x') dx=m1.x-m0.x; else dy=m1.y-m0.y;
        what=`lined up on the ${t.hasName('modular') ? modName(t) : (t.getAttr('skuName')||'piece')}`;
      } else if(a.how==='shift'){
        const d=(+a.mm||0)/304.8*FT, dir=String(a.target||'').toLowerCase(); if(!d) fail('say how far to move it, in mm');
        if(dir==='left') dx=-d; else if(dir==='right') dx=d; else if(dir==='up') dy=-d; else if(dir==='down') dy=d; else fail('shift it left, right, up or down as the plan shows');
        what=`moved ${Math.round(+a.mm)} mm ${dir}`;
      } else fail('move it by line_up, shift or to_wall');
      const mm=Math.round(Math.hypot(dx, dy)/FT*304.8);
      return { icon:'↔', text:`${room ? roomName(room)+': ' : ''}the ${name} ${what}`, note:mm<5 ? 'already there' : `${mm} mm`,
        run(){
          // the canvas as it is now (a dry run restores the design, so the nodes planned on are gone), the move worked out again
          const n=byId(a.item_id); if(!n) fail(`can't find ${a.item_id} in the design`);
          let dx=0, dy=0;
          if(a.how==='line_up'){ const t=byId(a.target); if(!t) fail(`can't find ${a.target} in the design`);
            const along=t.hasName('modular') ? (/^[TB]$/.test(modSide(t)) ? 'x' : 'y') : ((((Math.round((t.rotation()||0)/90)*90)%180)+180)%180===0 ? 'x' : 'y');
            const m0=mid(n), m1=mid(t); if(along==='x') dx=m1.x-m0.x; else dy=m1.y-m0.y; }
          else { const d=(+a.mm||0)/304.8*FT, dir=String(a.target||'').toLowerCase(); if(dir==='left') dx=-d; else if(dir==='right') dx=d; else if(dir==='up') dy=-d; else dy=d; }
          const room=roomOf(n), mm=Math.round(Math.hypot(dx, dy)/FT*304.8);
          if(Math.hypot(dx, dy)<0.05*FT){ this.placed=n; return 'it was already there'; }
          if(isMod){
            // as a drag on the plan: seated on its wall, or sent back with why
            const was={ x:n.x(), y:n.y() }; n.fire('dragstart', {}, true); n.position({ x:n.x()+dx, y:n.y()+dy }); n.fire('dragmove', {}, true); n.fire('dragend', {}, true);
            if(typeof clearSnapGuides==='function') clearSnapGuides();
            const got=Math.round(Math.hypot(n.x()-was.x, n.y()-was.y)/FT*304.8); this.placed=n;
            if(got<5) fail(`the ${name} has no clear wall there`);
            return Math.abs(got-mm)>10 ? `seated ${got} mm along, as far as the clear wall goes` : null;
          }
          // a loose piece: moved, then checked; back where it was if it breaks a rule
          const was={ x:n.x(), y:n.y() }; n.position({ x:n.x()+dx, y:n.y()+dy });
          const b=box(n), parts=window.SCSpace && room ? SCSpace.of(room) : (room ? [room] : []), SR=window.SpaceRules||{}, inSwing=SR.inSwing||SR._inSwing;
          const inside=parts.some(P=>b.x>=P.x()-1 && b.y>=P.y()-1 && b.x+b.w<=P.x()+P.width()+1 && b.y+b.h<=P.y()+P.height()+1)
            || (parts.length>1 && b.x>=Math.min(...parts.map(P=>P.x()))-1 && b.x+b.w<=Math.max(...parts.map(P=>P.x()+P.width()))+1 && b.y>=Math.min(...parts.map(P=>P.y()))-1 && b.y+b.h<=Math.max(...parts.map(P=>P.y()+P.height()))+1);
          const over=(p, q)=>p.x<q.x+q.w-2 && p.x+p.w>q.x+2 && p.y<q.y+q.h-2 && p.y+p.h>q.y+2;
          const floor=x=>x.hasName('sku') ? !x.getAttr('prop') && !((x.getAttr('mountFt')||0)>1.5) : ((MODULES[x.getAttr('modType')]||{}).mountFt||0)<1.5;
          const hitBy=[...layer.find('.modular'), ...layer.find('.sku')].find(x=>x!==n && floor(x) && floor(n) && parts.includes(roomOf(x)) && over(box(x), b));
          const swing=inSwing && parts.some(P=>(P.openings||[]).some(o=>o.getAttr('openType')==='door' && !o.getAttr('slide') && inSwing(b, P, o)));
          const why=!inside ? 'it would stand outside the room' : swing ? 'it would stand in a door\'s swing' : hitBy ? `it would stand on the ${hitBy.hasName('modular') ? modName(hitBy) : (hitBy.getAttr('skuName')||'piece')}` : '';
          if(why){ n.position(was); fail(`the ${name} not moved: ${why}`); }
          this.placed=n; return null; } };
    },
    // a wardrobe's or loft's open side closed (js/wardrobe_extend.js closeSide; PD, 13 Dec 2026: "If there's no wall on the
    // side, then it can't be open")
    // the living room's TV wall replaced by a preset (js/tv_wall_home.js; translated ahead in send, laid here at once)
    set_tv_wall(a){
      if(!window.SCTvWallHome || !window.SCComposer) fail('TV wall presets are not available here');
      const t=a._t; if(!t) fail(a._err || `no TV wall preset called ${a.name}`); if(t.error) fail(t.error);
      return { icon:'▭', text:`Living room: the TV wall as ${t.name}${t.wall && t.wall.note ? ` (${t.wall.note})` : ''}`, note:((SCTvWallHome.others ? SCTvWallHome.others() : []).length ? `the ${SCTvWallHome.others().map(g=>(MODULES[g.getAttr('modType')]||{}).n).join(' and the ')} on that wall go too; ` : '')+(t.laidAs||[]).slice(0,4).join('; ')+((t.notes||[]).length ? `; not as drawn: ${t.notes.slice(0,2).join('; ')}` : ''),
        run(){ const r=SCTvWallHome.layTranslated(t.wall, t); if(r.error) fail(r.error); return (r.refused||[]).length ? `not laid: ${r.refused.join('; ')}` : null; } };
    },
    close_side(a){
      if(!window.SCWardrobeExtend || !SCWardrobeExtend.closeSide) fail('closing a side is not available here');
      const g=need(a.item_id,'modular'), room=roomOf(g);
      const open=SCWardrobeExtend.openEnds().filter(o=>o.parts.includes(g));
      return { icon:'▕', text:`${room ? roomName(room)+': ' : ''}close the open side of ${modName(g)}`,
        note: open.length ? (open.some(o=>o.level==='floor') ? 'a 50 mm filler beside the wardrobe, the loft\'s side panel over it' : 'the loft\'s side panel at its open end') : 'no open side found: a wall, a unit or a filler closes each end already',
        run(){ const said=SCWardrobeExtend.closeSide(need(a.item_id,'modular')); this.placed=g; return said.length ? said.join('; ') : null; } };
    },
    add_module(a){
      const room=need(a.room_id,'room'), def=MODULES[a.module_id]; if(!def) fail(`${a.module_id} is not in the catalogue`);
      const wall = a.wall==='auto' ? 'auto' : WALL_SIDE[a.wall]; if(!wall) fail('unknown wall');
      // a filler or side panel belongs at a unit's open side, never on a free wall: closed there instead
      if(/filler|side ?panel|^loftSide|^loftTopFiller/i.test(((def.hl||{}).role||'')+' '+(def.n||'')) && window.SCWardrobeExtend && SCWardrobeExtend.closeSide){
        const sel=(typeof selected!=='undefined' && selected && selected.hasName && selected.hasName('modular')) ? selected : null;
        const g=sel || SCWardrobeExtend.openEnds().map(o=>o.end).find(x=>roomOf(x)===room);
        if(g) return OPS.close_side({ item_id:g.getAttr('scid') }); }
      return { icon:'+', text:`${roomName(room)}: add ${def.n}${a.wall!=='auto'?' on the '+a.wall+' wall':''}`,
        run(){ const room=need(a.room_id,'room');
          const wpx = (def.kind==='run' ? Math.max(def.minLenFt||2, Math.min(def.lenFt||4, 4)) : def.wFt)*FT;
          // a TV panel behind the TV, whichever wall was named; wall panelling behind the TV or the bed unless a wall
          // was named (js/rules_complete.js HL_PANEL_SPOT; PD, 21 Oct 2026)
          const spot=window.HL_PANEL_SPOT && (wall==='auto' || (window.HL_IS_TV_PANEL && HL_IS_TV_PANEL(def))) && HL_PANEL_SPOT(a.module_id, room);
          let best=spot ? { side:spot.side, ctr:spot.ctr } : null;
          if(!spot) (wall==='auto' ? ['T','B','L','R'] : [wall]).forEach(side=>{
            const [c0,c1]=longestClearOnSide(room, side);
            const occ=occupied(room, side, def).map(([x,y])=>[x,y]).sort((p,q)=>p[0]-q[0]);
            let cur=c0; const gaps=[];
            occ.forEach(([x,y])=>{ if(x>cur) gaps.push([cur, Math.min(x,c1)]); cur=Math.max(cur,y); }); if(cur<c1) gaps.push([cur,c1]);
            gaps.filter(([x,y])=>y-x>=wpx-1).forEach(([x,y])=>{
              const touchL=occ.some(o=>Math.abs(o[1]-x)<2), touchR=occ.some(o=>Math.abs(o[0]-y)<2);   // butt up to an existing run
              const ctr = touchL ? x+wpx/2 : touchR ? y-wpx/2 : (x+y)/2;
              const score = (y-x) + (touchL||touchR ? 1e5 : 0);
              if(!best || score>best.score) best={side, ctr, score};
            });
          });
          if(!best) fail(`no free wall in ${roomName(room)} is wide enough`);
          const n=placeModAt(a.module_id, room, best.side, best.ctr, wpx/FT);
          const peers=layer.find('.modular').filter(g=>g!==n && roomOf(g)===room && !isAppliance(MODULES[g.getAttr('modType')]));
          if(peers.length && !isAppliance(def)){ n.setAttrs({ finish:peers[0].getAttr('finish'), grade:peers[0].getAttr('grade') }); redrawModule(n); repriceModule(n); }
          this.placed=n; return overlapNote(n); } };
    },
    remove(a){
      const n=need(a.item_id); const isMod=n.hasName('modular');
      const label = isMod ? modName(n) : n.hasName('sku') ? n.getAttr('skuName') : fail('only units and loose pieces can be removed');
      return { icon:'−', text:`${roomName(roomOf(n))}: remove ${label}`,
        run(){ const n=need(a.item_id); if(typeof selected!=='undefined' && selected===n) selectNode(null);
          if(n.hasName('modular')) REMOVED.push(n.getClientRect({ relativeTo:layer, skipStroke:true, skipShadow:true })); n.destroy(); } };
    },
    set_finish(a){
      const units=unitsFor(a.item_ids), f=FINISHES[a.finish]; if(!f) fail(`${a.finish} is not a finish`); if(!units.length) fail('no units to change');
      return { icon:'◐', text:`${describeUnits(units)}: finish → ${f.n}`, note: hl() && units.every(fixedPrice) ? 'look only, HomeLane units keep their price' : null,
        run(){ unitsFor(a.item_ids).forEach(g=>{ g.setAttr('finish', a.finish); redrawModule(g); repriceModule(g); }); } };
    },
    set_grade(a){
      const units=unitsFor(a.item_ids), gr=GRADES[a.grade]; if(!gr) fail(`${a.grade} is not a grade`); if(!units.length) fail('no units to change');
      const fixed = hl() && units.every(fixedGrade);
      return { icon:'▤', text:`${describeUnits(units)}: material → ${gr.n}`, note: fixed ? 'these have one fixed price, so this changes nothing' : null,
        run(){ unitsFor(a.item_ids).forEach(g=>{ g.setAttr('grade', a.grade); repriceModule(g); redrawModule(g); }); } };
    },
    set_appliance_brand(a){
      const g=need(a.item_id,'modular'), def=MODULES[g.getAttr('modType')]||{};
      const list=MATERIALS.appliances[a.appliance]; if(!list) fail(`${a.appliance} is not an appliance`);
      const opt=list.find(o=>o.k===a.brand); if(!opt) fail(`${a.brand} is not a ${a.appliance} brand`);
      const ok = def.d2===a.appliance || (a.appliance==='oven' && (def.d2==='tower' || /oven/i.test(def.n||'')));
      if(!ok) fail(`${def.n} is not a ${a.appliance}`);
      return { icon:'⚙', text:`${roomName(roomOf(g))}: ${a.appliance} → ${opt.n}`,
        run(){ const g=need(a.item_id,'modular'); const b=Object.assign({}, g.getAttr('brands')||{}); b[a.appliance]=a.brand; g.setAttr('brands', b); repriceModule(g); } };
    },
    swap_loose(a){
      const g=need(a.item_id,'sku'); if(!SKU_META[a.sku]) fail(`${a.sku} is not in the furniture catalogue`);
      return { icon:'⇄', text:`${roomName(roomOf(g))}: ${g.getAttr('skuName')} → ${SKU_META[a.sku].n}`,
        run(){ const g=need(a.item_id,'sku'); if(!SKUS[a.sku]) fail('furniture models are still loading');
          addSku(a.sku, !!g.getAttr('accepted')); const n=layer.find('.sku').slice(-1)[0];
          n.position(g.position()); n.rotation(g.rotation()); n.setAttr('scid', g.getAttr('scid'));
          if(g.getAttr('prop')){ n.setAttr('prop', true); n.setAttr('accepted', false); }                       // a prop stays a prop, on what it stood on
          if(g.getAttr('mountFt')) n.setAttr('mountFt', g.getAttr('mountFt'));
          g.destroy(); this.placed=null; } };
    },
    add_loose(a){
      const room=need(a.room_id,'room'); if(!SKU_META[a.sku]) fail(`${a.sku} is not in the furniture catalogue`);
      const prop=SKU_META[a.sku].c==='Props';
      return { icon:'+', text:`${roomName(room)}: add ${SKU_META[a.sku].n}${prop ? ' (styling)' : a.in_quote ? '' : ' (suggestion)'}`,
        run(){ const room=need(a.room_id,'room'); if(!SKUS[a.sku]) fail('furniture models are still loading');
          // the finder places it as the panel does: a free spot on the floor against a wall, a prop on a surface that suits it
          if(window.SCFinder){ const r=SCFinder.add('s:'+a.sku, { room, quiet:true, inQuote:!!a.in_quote }); if(!r) fail('no room for it'); return r.note || null; }
          const KO=furnitureKeepouts().concat(layer.find('.sku').map(boxOf));
          const n=placeSkuSafe(a.sku, room, 0.5, 0.5, 0, KO, true); if(!n) fail('no room for it');
          n.setAttr('accepted', !!a.in_quote); } };
    },
    set_in_quote(a){
      const m=byId(a.item_id);
      if(m && m.hasName('modular')){ const def=MODULES[m.getAttr('modType')]||{}; if(!isAppliance(def)) fail('only appliances and loose pieces can go in or out of the quote');
        return { icon:a.in_quote?'✓':'○', text:`${roomName(roomOf(m))}: ${def.n} ${a.in_quote ? 'back in the quote' : 'optional, out of the quote (stays on the plan)'}`,
          run(){ const n=need(a.item_id,'modular'); n.setAttr('optional', a.in_quote ? undefined : true); n.opacity(a.in_quote ? 1 : .5); } }; }
      const g=need(a.item_id,'sku');
      return { icon: a.in_quote?'✓':'○', text:`${g.getAttr('skuName')}: ${a.in_quote?'move into the quote':'make it a suggestion (outside the quote)'}`,
        run(){ need(a.item_id,'sku').setAttr('accepted', !!a.in_quote); } };
    },
    set_service(a){
      const room=need(a.room_id,'room'); const nm=(SERVICES_LIST.find(s=>s[0]===a.service)||[])[1]; if(!nm) fail(`${a.service} is not a service`);
      return { icon:'✦', text:`${roomName(room)}: ${nm} ${a.on?'on':'off'}`,
        run(){ const room=need(a.room_id,'room'); const s=Object.assign({}, room.getAttr('services')||{}); s[a.service]=!!a.on;
          if(a.service==='wallpaper'){
            if(a.on){ const ac=room.getAttr('accent'); room.setAttr('accent', ac ? Object.assign({}, ac, {wallpaper:true}) : {side:featureWallSide(room), col:accentColour(), wallpaper:true}); }
            else room.setAttr('accent', null);
          }
          room.setAttr('services', s); } };
    },
    set_room_style(a){
      const k=window.SCStyles && SCStyles.get(a.style_id); if(!k || SCStyles.roomOf(k)==='kitchen') fail(`${a.style_id} is not a wardrobe or TV unit style in the catalogue`);
      const all=!a.room_id || a.room_id==='all', room=all ? null : need(a.room_id,'room'), what=SCStyles.roomOf(k)==='wardrobe' ? 'Wardrobes' : 'TV wall';
      return { icon:'◐', text:`${what}${room ? ' in '+roomName(room) : ''}: ${k.name}`, note:'colours only: the units stay as they are',
        run(){ if(!SCStyles.apply(a.style_id, { quiet:true, all, room:all ? null : need(a.room_id,'room'), strict:!all })) fail(`the ${what.toLowerCase()} could not take the style`); } };
    },
    set_kitchen_style(a){
      const k=window.SCStyles && SCStyles.get(a.style_id); if(!k) fail(`${a.style_id} is not a kitchen style in the catalogue`);
      return { icon:'◐', text:`Kitchen: ${k.name}`, note:(k.counter && k.counter.stone==='marble') ? 'colours only; the marble counter changes the price' : 'colours only: the units stay as they are', run(){ if(!SCStyles.apply(a.style_id, { quiet:true })) fail('the kitchen could not take the style'); } };
    },
    set_paint(a){
      const room=need(a.room_id,'room'); const nm=(PAINTS_NOW().find(p=>p[0]===a.colour)||[])[1]; if(!nm) fail('unknown paint colour');
      return { icon:'▨', text:`${roomName(room)}: wall paint → ${nm}`, run(){ const r=need(a.room_id,'room');
        if(window.HL_PAINT_ROOM && HL_PAINT_ROOM(r, a.colour)) return;                                    // a catalogue colour, on every part of the room's space
        (window.SCSpace && SCSpace.paint ? SCSpace.paint(r) : [r]).forEach(p=>p.setAttr('paint', a.colour)); } };
    },
  };
  function describeUnits(units){
    const rooms=[...new Set(units.map(g=>roomName(roomOf(g))))];
    if(units.length===1) return `${rooms[0]}: ${modName(units[0])}`.replace(/^([^:]+): /,'$1, ');
    return (rooms.length<=2 ? rooms.join(' + ') : rooms.length+' rooms') + ` (${units.length} units)`;
  }

  /* ---------------- plan + dry run: what would these edits do to the quote? ---------------- */
  function planSteps(actions){
    return (actions||[]).map(a=>{
      try{ if(!OPS[a.op]) fail('that kind of change is not supported'); return Object.assign({ action:a }, OPS[a.op](a)); }
      catch(e){ return { action:a, icon:'!', text:labelFor(a), error:e.message }; }
    });
  }
  const labelFor = a => ({set_kitchen_style:'Kitchen style', set_room_style:'Wardrobe or TV unit style', swap_module:'Swap a unit', place_unit:'Place a unit', add_module:'Add a unit', remove:'Remove an item', set_finish:'Change finish', set_grade:'Change material',
    set_appliance_brand:'Change appliance', swap_loose:'Swap furniture', add_loose:'Add furniture', set_in_quote:'Quote / suggestion', set_service:'Service', set_paint:'Paint', set_front:'Wardrobe fronts', run_wardrobe:'Wardrobe run'})[a&&a.op] || 'Change';
  // units a turn took out, and what they left behind taken out with them once every step has run (js/wardrobe_extend.js
  // sweep: a loft with no wardrobe under it, a filler or side panel touching nothing; PD, 15 Dec 2026)
  let REMOVED=[];
  function sweepLeft(steps){
    const boxes=REMOVED; REMOVED=[]; if(!boxes.length || !window.SCWardrobeExtend || !SCWardrobeExtend.sweep) return;
    const gone=SCWardrobeExtend.sweep(boxes); if(!gone.length) return;
    const last=steps.filter(st=>!st.error && !st.off && st.action && st.action.op==='remove').pop();
    if(last) last.warn=`also took out what the units left behind: ${gone.join(', ')}`;
  }
  function runSteps(steps){
    REMOVED=[];
    steps.forEach(st=>{ if(st.error) return; try{ const note=st.run(); if(note) st.warn=note; }catch(e){ st.error=e.message; } });
    sweepLeft(steps); recheckOverlaps(steps); restackFloor();
  }
  // a step's overlap is measured when it runs; a later step may remove what it overlapped, so look again at the end
  function recheckOverlaps(steps){
    steps.forEach(st=>{ if(st.warn && st.placed) st.warn = st.placed.getParent() ? overlapNote(st.placed) : null; });
  }
  // a locked quotation can't change (js/lock.js): the chat answers so, and never lays a copy of the design to measure on
  // one (that emptied the canvas: the copy is laid with addModule, which a lock refuses; 21 Oct 2026)
  const lockedNow=()=>!!(window.SCLock && SCLock.locked && SCLock.locked());
  const lockedText=()=>{ const L=window.SCLock && SCLock.current ? SCLock.current() : null;
    return `Quotation v${L ? L.version : ''} is locked: the design can't change. Unlock it (the lock in the top bar) to change it; the next lock is the next version.`; };
  function dryRun(steps){
    if(lockedNow()) throw new Error(lockedText());
    const snap=snapDesign(), sig0=designSig(), before=quoteTotals(); REMOVED=[];
    steps.forEach(st=>{ if(st.error) return;
      const b=quoteTotals();
      try{ const note=st.run(); if(note) st.warn=note; }catch(e){ st.error=e.message; return; }
      const q=quoteTotals(); st.dList=q.listCore-b.listCore; st.dRec=q.recTotal-b.recTotal; });
    sweepLeft(steps);
    const after=quoteTotals();
    restoreDesign(snap);
    if(designSig()!==sig0) console.warn('[chat] dry run did not restore the design exactly');
    steps.forEach(st=>{ delete st.warn; });          // re-measured on the real apply
    return { before, after };
  }

  /* ---------------- choices: offer_options, and the one the designer picks is placed ---------------- */
  // a catalogue id as the finder knows it (js/finder.js): units and the hob, sink and chimney 'm:', pieces and props 's:'
  const keyOf = id => window.SCStyles && SCStyles.get(id) ? 'k:'+id : MODULES[id] && (MODULES[id].hl || APPLIANCE_D2[MODULES[id].d2]) ? 'm:'+id : (SKU_META[id] && !String(SKU_META[id].c||'').startsWith('_')) ? 's:'+id : null;
  function choiceStep(a, id){
    const key=keyOf(id), e=key && window.SCFinder && SCFinder.entry(key); if(!e) fail(`${id} is not in the catalogue`);
    if(e.status==='gone') fail(`${e.name} is discontinued`);
    if(e.kind==='style') return Object.assign(e.styleRoom && e.styleRoom!=='kitchen' ? OPS.set_room_style({ style_id:id, room_id:a.mode==='add' && a.target_id ? a.target_id : 'all' })
      : OPS.set_kitchen_style({ style_id:id }), { entry:e });   // measured on a copy put back, like a swap
    if(a.mode==='swap'){
      const n=need(a.target_id);
      // a swap stays in its kind: a unit of the same group (a wall unit for a wall unit), a piece of the same category, a prop for a prop
      if(n.hasName('modular')){ const was=(MODULES[n.getAttr('modType')]||{}).hl, now=(MODULES[id]||{}).hl;
        if(key[0]!=='m' || (was && now && (was.room+was.group)!==(now.room+now.group))) fail(`not the same kind as the ${modName(n)}`);
        return Object.assign(OPS.swap_module({ item_id:a.target_id, module_id:id }), { entry:e }); }
      const cat=k=>String((SKU_META[k]||{}).c||''), was=n.hasName('sku') ? n.getAttr('skuId') : null;
      if(!was || key[0]!=='s' || (cat(was)!==cat(id) && !(cat(was)==='_placement' && cat(id)==='Tables'))) fail(`not the same kind as the ${n.getAttr('skuName')||'piece'}`);
      return Object.assign(OPS.swap_loose({ item_id:a.target_id, sku:id }), { entry:e });
    }
    const t=need(a.target_id), room=t.hasName('room') ? t : roomOf(t); if(!room) fail('that is not inside a room');
    const on=!t.hasName('room') && e.kind==='prop' ? (t.hasName('modular') ? modName(t) : t.getAttr('skuName')) : null;
    return { entry:e, add:true, icon:'+', text:`${roomName(room)}: add ${e.name}${on ? ' on the '+on : ''}`,
      run(){ const t=need(a.target_id), room=t.hasName('room') ? t : roomOf(t), host=t.hasName('room') ? null : t;
        const r=SCFinder.add(key, { room, host, quiet:true, inQuote:true }); if(!r) fail('it could not be placed here');
        this.node=r.node; this.placed=r.node.hasName('modular') ? r.node : null; return r.note || null; } };
  }
  function planChoices(a){
    const o={ question:String(a.question||'').trim() || 'Pick one', mode:a.mode, target:a.target_id, list:[] };
    let tgt=null; try{ tgt=need(a.target_id); if(!window.SCFinder) fail('the catalogue finder is not loaded'); }catch(e){ o.error=e.message; return o; }
    const room=tgt.hasName('room') ? tgt : roomOf(tgt);
    o.list=[...new Set(a.choices||[])].slice(0,4).map(id=>{ try{ return Object.assign(choiceStep(a, id), { id }); }catch(e){ return { id, error:e.message }; } });
    o.list.forEach(c=>{ if(!c.error && room && a.mode==='add') c.fits=SCFinder.fits(c.entry.key, room); });
    return o;
  }
  // what each choice does to the quote: an add is placed and taken away again, a swap measured on a copy put back
  function dryChoices(o){
    o.list.forEach(c=>{ if(c.error) return; const b=quoteTotals(), snap=c.add ? null : snapDesign();
      try{ c.run(); const q=quoteTotals(); c.dPay=q.payable-b.payable; c.dList=q.listCore-b.listCore; c.dRec=q.recTotal-b.recTotal; }catch(e){ c.error=e.message; }
      if(c.add){ if(c.node && c.node.getLayer()) c.node.destroy(); c.node=null; c.placed=null; restackFloor(); selectNode(null); updateSummary(); layer.batchDraw(); }
      else restoreDesign(snap); });
  }
  function chooseOption(i, j){
    const t=S.turns[i]; if(!t || t.state!=='choose') return; const c=t.options.list[j]; if(!c || c.error) return;
    if(lockedNow()){ t.state='error'; t.error=lockedText(); render(); return; }
    const snap=snapDesign(), before=quoteTotals();
    try{ c.warn=c.run() || (c.placed ? overlapNote(c.placed) : null); }catch(e){ c.error=e.message; render(); return; }
    restackFloor(); updateSummary(); layer.batchDraw();
    const nn=c.node || c.placed; if(nn && nn.getLayer()) selectNode(nn); else selectNode(null);
    t.before=before; t.after=quoteTotals(); t.state='applied'; t.chosen=j;
    S.lastApplied={ turn:t, snap, sig:designSig() }; S.pendingTurn=null;
    if(typeof refresh3DIfActive==='function') refresh3DIfActive();
    render();
    // the rest of what was asked, held back for the choice, comes next by itself (21 Oct 2026: "a study table, and the
    // kitchen in green" placed the table and left the kitchen until asked again)
    if(t.dropped) setTimeout(()=>send('Now the rest of what I asked for.'), 350);
  }

  /* ---------------- the conversation ---------------- */
  // set_tv_wall needs the backend's fit (async); done here for every set_tv_wall asked, alone or in offer_options
  async function pretranslate(data){
    const all=[]; ((data||{}).actions||[]).forEach(x=>{ if(x.op==='set_tv_wall') all.push(x); if(x.op==='offer_options') (x.options||x.choices||[]).forEach(o=>(o.actions||[]).forEach(y=>{ if(y.op==='set_tv_wall') all.push(y); })); });
    if(!all.length || !window.SCTvWallHome) return;
    for(const x of all){ try{ const w=await SCTvWallHome.find(x.name); if(!w){ x._err=`no TV wall preset called ${x.name}`; continue; }
      const t=await SCTvWallHome.translate(w); x._t=Object.assign({ name:w.name, wall:w }, t); }catch(e){ x._err=String(e.message||e); } }
  }
  // the presets on offer, sent when the request is about the TV wall
  async function tvWallsText(text){
    const sel=(typeof selected!=='undefined' && selected) || null, onWall=sel && window.SCComposer && SCComposer.onTvWall && SCComposer.onTvWall(sel);
    if(!window.SCTvWallHome || !(onWall || /\btv\b|tv unit|tv wall|entertainment|media wall|console/i.test(text))) return '';
    try{ const L=await SCTvWallHome.walls(); return `TV walls on offer (set_tv_wall by name${onWall ? '; the selected unit is on the TV wall, so "this" means the TV wall' : ''}):\n`+L.map(w=>`- ${w.name}: ${w.by}${w.note ? ', '+w.note : ''}${w.spec && w.spec.wall ? `, ${w.spec.wall.w} x ${w.spec.wall.h} mm` : ''}`).join('\n')+'\n\n'; }catch(e){ return ''; }
  }
  async function send(text){
    text=(text||'').trim(); if(!text || S.busy) return;
    if(window.SCPlanAgent && SCPlanAgent.active()){                        // the plan is the stage: the plan agent answers (js/plan_agent.js)
      const turn={ user:text, state:'thinking' }; S.turns.push(turn); S.busy=true; render(); scrollDown();
      try{ await SCPlanAgent.send(text, turn); }catch(e){ turn.state='error'; turn.error=String(e.message||e); }
      S.busy=false; render(); scrollDown(); return;
    }
    if(!SCClaude.hasKey()){ render(); return; }
    if(lockedNow()){ S.turns.push({ user:text, state:'error', error:lockedText() }); render(); scrollDown(); return; }
    if(S.pendingTurn && (S.pendingTurn.state==='pending' || S.pendingTurn.state==='choose')){ S.pendingTurn.state='skipped'; }
    if(!S.system) S.system = systemPrompt() + (window.SCLearnings ? SCLearnings.prompt('chat') : '');   // what people taught it (js/agent_learnings.js)
    const turn = { user:text, state:'thinking' }; S.turns.push(turn); S.busy=true; render(); scrollDown();
    const prev = S.turns.length>1 ? S.turns[S.turns.length-2] : null, lastState = prev ? prev.state : null;
    const picked = prev && prev.options && prev.chosen!=null ? ((prev.options.list[prev.chosen]||{}).entry||{}).name : null;
    const preface = prev && prev.options ? (lastState==='applied' ? `The designer chose ${picked} from your choices. ` : lastState==='undone' ? `The designer chose ${picked}, then undid it. `
        : (lastState==='discarded'||lastState==='skipped') ? 'The designer did not pick any of your choices. ' : '')
      : lastState==='applied' ? 'The designer applied your previous edits. '
      : lastState==='undone' ? 'The designer applied, then undid, your previous edits. '
      : (lastState==='discarded'||lastState==='skipped') ? 'The designer did not apply your previous edits. ' : '';
    try{
      if(window.SKUS_READY) await window.SKUS_READY;
      const snap = designSnapshot();
      const cat = catalogueFor(text);
      S.history.push({ role:'user', content:[{ type:'text', text:`${preface}Current design (JSON):\n${JSON.stringify(snap)}\n\n`
        + (cat.text ? `Catalogue lines for this request (${cat.kinds.map(K=>K.k).join(', ')}${cat.rooms.length ? `; rooms: ${cat.rooms.join(', ')}` : ''}):\n${cat.text}\n\n` : 'No catalogue lines sent for this request: use find_items if it needs items.\n\n')
        + (await tvWallsText(text))
        + `Designer: ${text}` }] });
      let res = await SCClaude.json({ system:S.system, messages:S.history, schema:actionSchema(), effort:'medium' });
      S.history.push({ role:'assistant', content:res.content });            // verbatim: keeps the history append-only
      for(let round=0; round<2; round++){                                       // Claude asked the catalogue: search here, send the lines back
        const asks=((res.data||{}).actions||[]).filter(a=>a.op==='find_items'); if(!asks.length) break;
        turn.looking=asks.map(a=>a.query).join('; '); render();
        S.history.push({ role:'user', content:[{ type:'text', text:asks.map(look).join('\n\n')+'\n\nNow answer the designer\'s request with these.' }] });
        res = await SCClaude.json({ system:S.system, messages:S.history, schema:actionSchema(), effort:'medium' });
        S.history.push({ role:'assistant', content:res.content });
      }
      delete turn.looking;
      await pretranslate(res.data);
      ingest(turn, Object.assign({}, res.data, { actions:((res.data||{}).actions||[]).filter(a=>a.op!=='find_items') }));
    }catch(err){
      turn.state='error'; turn.error=SCClaude.explain(err);
      // keep the history valid: an unanswered user turn is dropped so the next request alternates roles
      const last=S.history[S.history.length-1]; if(last && last.role==='user') S.history.pop();
    }
    S.busy=false; render(); scrollDown();
  }
  // a model answer onto a turn: choices to pick from (offer_options), else edits to apply
  // ids are for actions, never for people (PD, 13 Dec 2026: "What is M? ... That's not how the conversation should be")
  function plainWords(t){
    const name=id=>{ const n=byId(id); if(!n) return null; return n.hasName('room') ? roomName(n) : n.hasName('modular') ? modName(n).toLowerCase() : String(n.getAttr('skuName')||'').toLowerCase(); };
    return String(t||'')
      .replace(/\s*\([^()]*\b[mrf]\d+\b[^()]*\)/g, '')                                           // "(the 1530 set m144 to m151 ...)" goes
      .replace(/\b([mrf]\d+)\b/g, (w, id)=>name(id) || w)
      .replace(/\bhl_[\w-]+/g, w=>(MODULES[w] && MODULES[w].n) || 'a unit').replace(/\s{2,}/g, ' ').trim();
  }
  function ingest(turn, data){
    turn.reply = plainWords(String(data.reply||'').trim()) || 'Done.';
    const ss=turn.reply.match(/[^.!?]+[.!?]+(\s|$)/g); if(ss && ss.length>2) turn.reply=ss.slice(0,2).join('').trim();   // the cards carry the detail
    const acts=data.actions||[], opt=acts.find(a=>a.op==='offer_options');
    if(opt){
      turn.options=planChoices(opt); turn.steps=[]; turn.dropped=acts.filter(a=>a!==opt).length;     // one set of choices a turn; other edits wait for the next
      if(turn.options.list.some(c=>!c.error)){ dryChoices(turn.options); turn.before=quoteTotals(); turn.state='choose'; S.pendingTurn=turn; }
      else turn.state='invalid';
      return turn;
    }
    turn.steps = planSteps(acts);
    if(turn.steps.some(s=>!s.error)){ let m=dryRun(turn.steps);
      // asked to save: a change that turns out to cost more is left out (unticked, saying why), never offered as a saving
      if(/cheap|save|saving|cost|reduce|budget|lower|less|afford/i.test(turn.user||'')){
        const up=turn.steps.filter(st=>!st.error && (st.dList||0)>500); up.forEach(st=>{ st.off=true; st.note='costs more, so left out; tick it to keep it anyway'; });
        if(up.length) m=dryRun(turn.steps.map(x=>x.off ? Object.assign({}, x, { error:'left out' }) : x)); }
      turn.before=m.before; turn.after=m.after; turn.state='pending'; S.pendingTurn=turn; }
    else turn.state = turn.steps.length ? 'invalid' : 'answer';
    return turn;
  }
  function applyTurn(i){
    const t=S.turns[i]; if(!t || t.state!=='pending') return;
    if(lockedNow()){ t.state='error'; t.error=lockedText(); render(); return; }
    const snap=snapDesign();
    t.steps.forEach(st=>{ delete st.dList; delete st.dRec; });
    const before=quoteTotals(); REMOVED=[];
    t.steps.forEach(st=>{ if(st.error || st.off) return; const b=quoteTotals();
      try{ const note=st.run(); if(note) st.warn=note; }catch(e){ st.error=e.message; return; }
      const q=quoteTotals(); st.dList=q.listCore-b.listCore; st.dRec=q.recTotal-b.recTotal; });
    sweepLeft(t.steps); recheckOverlaps(t.steps); restackFloor(); selectNode(null); updateSummary(); layer.batchDraw();
    t.before=before; t.after=quoteTotals(); t.state='applied';
    S.lastApplied={ turn:t, snap, sig:designSig() };
    if(typeof refresh3DIfActive==='function') refresh3DIfActive();
    render();
  }
  function discardTurn(i){ const t=S.turns[i]; if(t && (t.state==='pending' || t.state==='choose')){ t.state='discarded'; render(); } }
  function undoTurn(i){
    const t=S.turns[i], L=S.lastApplied; if(!L || L.turn!==t) return;
    if(designSig()!==L.sig && !confirm('The design has changed since these edits. Undo anyway? Later changes will be lost too.')) return;
    restoreDesign(L.snap); t.state='undone'; S.lastApplied=null;
    if(typeof refresh3DIfActive==='function') refresh3DIfActive();
    render();
  }
  function newChat(){ if(S.busy) return; S.history=[]; S.system=null; S.turns=[]; S.pendingTurn=null; S.lastApplied=null; S.scope=null; render(); }

  /* ---------------- UI ---------------- */
  const CSS = `
  #scChatFab{ position:absolute; right:18px; bottom:18px; z-index:31; display:flex; align-items:center; gap:8px; border:none; border-radius:100px; padding:11px 17px 11px 14px;
    background:linear-gradient(135deg,#31508f,#284180); color:#fff; font:800 12.5px Inter,Arial,sans-serif; box-shadow:0 10px 26px -8px rgba(40,65,128,.6); cursor:pointer; }
  #scChatFab:hover{ filter:brightness(1.07); } #scChatFab svg{ width:17px; height:17px; }
  #scChat .step .tk{ flex:none; margin:3px 2px 0 0; accent-color:#284180; cursor:pointer; } #scChat .step.off{ opacity:.45; } #scChat .step.off .st{ text-decoration:line-through; }
  #scChat .step .mk{ flex:none; width:17px; height:17px; border-radius:50%; background:#E71C24; color:#fff; font:800 10px/17px Inter,Arial; text-align:center; margin:2px 2px 0 0; }
  #scChat .step.off .mk{ background:#b9bec8; }
  #scChat{ position:absolute; right:18px; bottom:18px; z-index:32; width:392px; max-width:calc(100% - 36px); height:min(600px, calc(100% - 36px)); display:flex; flex-direction:column;
    background:#fff; border:1px solid #e5e8ef; border-radius:18px; box-shadow:0 24px 60px -18px rgba(20,30,60,.45); font-family:Inter,Arial,sans-serif; color:#1b2230; overflow:hidden; }
  #scChat .h{ display:flex; align-items:center; gap:10px; padding:13px 14px 12px; border-bottom:1px solid #eef0f4; background:linear-gradient(180deg,#f8faff,#fff); }
  #scChat .h .ic{ width:30px; height:30px; border-radius:9px; background:#EAF4FB; display:grid; place-items:center; color:#284180; }
  #scChat .h .ic svg{ width:17px; height:17px; }
  #scChat .h .t{ flex:1; min-width:0; } #scChat .h .t b{ display:block; font-size:14px; color:#284180; } #scChat .h .t span{ font-size:11px; color:#8a8f96; }
  #scChat .hb{ border:none; background:#f1f3f7; color:#4a4f59; border-radius:8px; height:28px; padding:0 9px; font:700 11px Inter,Arial; cursor:pointer; }
  #scChat .hb:hover{ background:#EAF4FB; color:#284180; }
  #scChat .body{ flex:1; overflow-y:auto; padding:14px; display:flex; flex-direction:column; gap:12px; background:#fbfcfe; }
  #scChat .u{ align-self:flex-end; max-width:84%; background:#284180; color:#fff; border-radius:14px 14px 4px 14px; padding:9px 12px; font-size:13px; line-height:1.45; white-space:pre-wrap; }
  #scChat .a{ align-self:flex-start; max-width:92%; font-size:13px; line-height:1.5; color:#1b2230; }
  #scChat .a .txt{ background:#fff; border:1px solid #e9ecf2; border-radius:14px 14px 14px 4px; padding:9px 12px; }
  #scChat .a.err .txt{ border-color:#f6d3d3; background:#fff7f7; color:#a3151b; }
  #scChat .dots span{ display:inline-block; width:6px; height:6px; margin-right:4px; border-radius:50%; background:#9aa7c2; animation:scb 1.1s infinite ease-in-out; }
  #scChat .dots span:nth-child(2){ animation-delay:.15s } #scChat .dots span:nth-child(3){ animation-delay:.3s }
  @keyframes scb{ 0%,80%,100%{ transform:scale(.6); opacity:.5 } 40%{ transform:scale(1); opacity:1 } }
  #scChat .card{ margin-top:8px; background:#fff; border:1px solid #e3e8f2; border-radius:13px; overflow:hidden; }
  #scChat .step{ display:flex; gap:9px; align-items:flex-start; padding:9px 12px; border-bottom:1px solid #f0f2f6; font-size:12.5px; }
  #scChat .step .si{ flex:0 0 20px; height:20px; border-radius:6px; background:#EAF4FB; color:#284180; display:grid; place-items:center; font-size:11px; font-weight:800; }
  #scChat .step.bad .si{ background:#fdecec; color:#c4171e; }
  #scChat .step .st{ flex:1; min-width:0; } #scChat .step .sn{ font-size:11px; color:#8a8f96; margin-top:1px; } #scChat .step .sw{ font-size:11px; color:#b45309; margin-top:1px; }
  #scChat .step.bad .st{ color:#8a8f96; text-decoration:line-through; } #scChat .step.bad .sn{ text-decoration:none; color:#c4171e; }
  #scChat .step .sd{ font-weight:800; font-variant-numeric:tabular-nums; white-space:nowrap; font-size:12px; }
  #scChat .sd.up{ color:#c4171e; } #scChat .sd.dn{ color:#1a7a4d; } #scChat .sd.zero{ color:#a0a4aa; font-weight:600; }
  #scChat .foot{ padding:10px 12px; background:#f8faff; }
  #scChat .tot{ display:flex; justify-content:space-between; align-items:baseline; font-size:12px; color:#4a4f59; margin-bottom:9px; }
  #scChat .tot b{ font-variant-numeric:tabular-nums; color:#284180; font-size:13px; }
  #scChat .acts{ display:flex; gap:8px; }
  #scChat .ap{ flex:1; border:none; background:#284180; color:#fff; border-radius:9px; padding:8px 10px; font:800 12px Inter,Arial; cursor:pointer; }
  #scChat .ap:hover{ background:#1F3466; }
  #scChat .ds{ border:1px solid #e3e8f2; background:#fff; color:#4a4f59; border-radius:9px; padding:8px 12px; font:700 12px Inter,Arial; cursor:pointer; }
  #scChat .stamp{ font-size:11.5px; font-weight:700; color:#1a7a4d; display:flex; justify-content:space-between; align-items:center; }
  #scChat .stamp.muted{ color:#8a8f96; }
  #scChat .stamp button{ border:1px solid #e3e8f2; background:#fff; color:#284180; border-radius:8px; padding:5px 10px; font:800 11px Inter,Arial; cursor:pointer; }
  #scChat .empty{ margin:auto 0; text-align:center; color:#6b7280; font-size:12.5px; line-height:1.55; padding:8px 6px; }
  #scChat .empty b{ display:block; color:#284180; font-size:15px; margin-bottom:4px; font-family:Fraunces,Georgia,serif; font-weight:600; }
  #scChat .sugs{ display:flex; flex-direction:column; gap:6px; margin-top:12px; }
  #scChat .sug{ border:1px solid #e3e8f2; background:#fff; color:#284180; border-radius:10px; padding:8px 11px; font:600 12px Inter,Arial; text-align:left; cursor:pointer; }
  #scChat .sug:hover{ background:#EAF4FB; border-color:#cfdcf1; }
  #scChat .ctx{ display:none; align-items:center; gap:6px; margin:0 12px 8px; font-size:11px; color:#4a4f59; background:#EAF4FB; border-radius:8px; padding:5px 9px; }
  #scChat .ctx.on{ display:flex; } #scChat .ctx b{ color:#284180; font-weight:700; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; }
  #scChat .in{ border-top:1px solid #eef0f4; padding:10px 12px 12px; background:#fff; }
  #scChat .box{ display:flex; gap:8px; align-items:flex-end; border:1px solid #dfe3eb; border-radius:13px; padding:6px 6px 6px 11px; }
  #scChat .box:focus-within{ border-color:#284180; box-shadow:0 0 0 3px rgba(40,65,128,.12); }
  #scChat textarea{ flex:1; border:none; resize:none; outline:none; font:500 13px Inter,Arial; line-height:1.4; max-height:110px; padding:5px 0; background:none; color:#1b2230; }
  #scChat .send{ border:none; background:#284180; color:#fff; width:32px; height:32px; border-radius:9px; cursor:pointer; display:grid; place-items:center; }
  #scChat .send:disabled{ background:#c5cbd8; cursor:default; } #scChat .send svg{ width:15px; height:15px; }
  #scChat .keyw{ padding:14px; }
  #scChat .chq{ padding:9px 12px 7px; font-size:12.5px; font-weight:800; color:#284180; display:flex; justify-content:space-between; gap:8px; align-items:baseline; }
  #scChat .chq span{ font-size:10.5px; font-weight:600; color:#8a8f96; }
  #scChat .opt{ display:flex; gap:10px; align-items:center; width:100%; text-align:left; border:none; border-top:1px solid #f0f2f6; background:#fff; padding:8px 12px; cursor:pointer; font-family:inherit; color:#1b2230; }
  #scChat .opt:hover:not(:disabled){ background:#f5f8fe; } #scChat .opt:disabled{ cursor:default; } #scChat .opt.on{ background:#EAF4FB; } #scChat .opt.dim{ opacity:.45; } #scChat .opt.bad{ cursor:default; color:#8a8f96; }
  #scChat .oi{ width:54px; height:44px; flex:none; border-radius:8px; background:#f4f2ee; display:grid; place-items:center; overflow:hidden; }
  #scChat .oi img{ max-width:100%; max-height:100%; object-fit:contain; } #scChat .oi svg{ width:52px; height:42px; }
  #scChat .ot{ flex:1; min-width:0; font-size:12px; line-height:1.3; } #scChat .ot b{ display:block; font-weight:700; } #scChat .ot small{ display:block; color:#8a8f96; font-size:10.5px; margin-top:1px; } #scChat .ot small.w{ color:#b45309; }
  ${SCClaude.KEY_CSS}`;
  const ICON_CHAT = '<svg viewBox="0 0 24 24" fill="none"><path d="M4 6.5A2.5 2.5 0 0 1 6.5 4h11A2.5 2.5 0 0 1 20 6.5v7a2.5 2.5 0 0 1-2.5 2.5H10l-4.5 4v-4h0A1.5 1.5 0 0 1 4 14.5z" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round"/><path d="M8.5 9.5h7M8.5 12.5h4.5" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"/></svg>';
  const ICON_SEND = '<svg viewBox="0 0 24 24" fill="none"><path d="M5 12h13M13 6l6 6-6 6" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg>';

  let root=null, keyMode=false;
  function mount(){
    const wrapEl=document.getElementById('stageWrap'); if(!wrapEl || document.getElementById('scChatFab')) return;
    const st=document.createElement('style'); st.textContent=CSS; document.head.appendChild(st);
    const fab=document.createElement('button'); fab.id='scChatFab'; fab.innerHTML=ICON_CHAT+'Design chat'; fab.onclick=()=>window.SCChat.open(); wrapEl.appendChild(fab);
  }
  function open(){
    if(root){ root.style.display='flex'; document.getElementById('scChatFab').style.display='none'; render(); focusInput(); return; }
    root=document.createElement('div'); root.id='scChat';
    root.innerHTML=`<div class="h"><div class="ic">${ICON_CHAT}</div><div class="t"><b>Design chat</b><span>Ask for changes in plain words</span></div>
        <button class="hb" data-a="new" title="Start a new conversation">New</button><button class="hb" data-a="key" title="Claude API key">Key</button><button class="hb" data-a="close" title="Close">✕</button></div>
      <div class="body"></div><div class="ctx"></div>
      <div class="in"><div class="box"><textarea rows="1" placeholder="e.g. Make the kitchen walnut"></textarea><button class="send" title="Send">${ICON_SEND}</button></div></div>`;
    document.getElementById('stageWrap').appendChild(root);
    document.getElementById('scChatFab').style.display='none';
    root.querySelector('[data-a=close]').onclick=close;
    root.querySelector('[data-a=new]').onclick=newChat;
    root.querySelector('[data-a=key]').onclick=()=>{ keyMode=!keyMode; render(); };
    const ta=root.querySelector('textarea'), sendBtn=root.querySelector('.send');
    const go=()=>{ const v=ta.value; if(!v.trim()||S.busy) return; if(!SCClaude.hasKey()){ render(); return; } ta.value=''; grow(); send(v); };
    const grow=()=>{ ta.style.height='auto'; ta.style.height=Math.min(110, ta.scrollHeight)+'px'; };
    ta.addEventListener('input', grow);
    ta.addEventListener('keydown', e=>{ e.stopPropagation(); if(e.key==='Enter' && !e.shiftKey){ e.preventDefault(); go(); } });
    sendBtn.onclick=go;
    root.addEventListener('mouseover', e=>{ const r=e.target.closest('.step[data-mk]'); focusMark(r && r.dataset.mk!=='' ? +r.dataset.mk : null); });
    root.addEventListener('mouseleave', ()=>focusMark(null));
    root.addEventListener('click', e=>{
      const b=e.target.closest('[data-do]'); if(!b) return;
      const i=+b.dataset.i, d=b.dataset.do;
      if(d==='apply') applyTurn(i); else if(d==='discard') discardTurn(i); else if(d==='undo') undoTurn(i); else if(d==='pick') chooseOption(i, +b.dataset.j);
      else if(d==='sug'){ send(b.textContent); }
      else if(d==='tick'){ const t=S.turns[i], st=t && t.steps[+b.dataset.j]; if(t && st && t.state==='pending'){ st.off=!b.checked;
          const m=dryRun(t.steps.map(x=>x.off ? Object.assign({}, x, { error:'left out' }) : x)); t.before=m.before; t.after=m.after; render(); } }
      else if(d==='pa'){ const t=S.turns[i], f=t && t.do && t.do[b.dataset.k]; if(f){ b.disabled=true; Promise.resolve(f(b)).catch(err=>console.warn('[plan agent]', err)).then(()=>{ render(); scrollDown(); }); } }
    });
    render(); focusInput();
  }
  function close(){ if(root) root.style.display='none'; layer.find('.chatMark').forEach(n=>n.destroy()); layer.batchDraw(); const f=document.getElementById('scChatFab'); if(f) f.style.display='flex'; }
  function focusInput(){ const ta=root&&root.querySelector('textarea'); if(ta) setTimeout(()=>ta.focus(),30); }
  function scrollDown(){ const b=root&&root.querySelector('.body'); if(b) b.scrollTop=b.scrollHeight; }

  function suggestions(){
    const has = layer.find('.modular').length>0;
    if(!has) return [];
    const s=[];
    const rooms=layer.find('.room');
    const K=rooms.find(r=>r.getAttr('rtype')==='kitchen'), LV=rooms.find(r=>r.getAttr('rtype')==='living');
    if(K) s.push(`Make the ${roomName(K).toLowerCase()} walnut`);
    if(layer.find('.modular').some(g=>/wardrobe/i.test(modName(g)))) s.push('Swap the master bedroom wardrobe for a sliding one');
    if(LV) s.push(`Add a sideboard to the ${roomName(LV).toLowerCase()} as a suggestion`);
    s.push('What is in the quote for the kitchen?');
    return s.slice(0,4);
  }
  function stepsHTML(t, i){
    const rows=t.steps.map(st=>{
      const d = st.error ? '' : (st.dList ? `<span class="sd ${st.dList>0?'up':'dn'}">${signed(st.dList)}</span>`
        : st.dRec ? `<span class="sd zero">${signed(st.dRec)} suggestion</span>` : `<span class="sd zero">no price change</span>`);
      const tick = t.state==='pending' && !st.error && t.steps.filter(x=>!x.error).length>1
        ? `<input type="checkbox" class="tk" data-do="tick" data-i="${i}" data-j="${t.steps.indexOf(st)}" ${st.off?'':'checked'} title="Untick to leave this out">` : '';
      const words=String(st.text||'').replace(/\s*\((?=[^()]*(\d|[A-Z]{2}-))[^()]*(\([^()]*\)[^()]*)*\)/g, '').replace(/Â/g, '').replace(/\s{2,}/g, ' ');
      const num = t.state==='pending' && !st.error && nodesOf(st.action).length ? `<span class="mk">${t.steps.indexOf(st)+1}</span>` : '';
      return `<div class="step${st.error?' bad':''}${st.off?' off':''}" data-mk="${t.state==='pending' ? t.steps.indexOf(st) : ''}">${tick}${num}<span class="si">${esc(st.icon||'•')}</span><div class="st">${esc(words)}
        ${st.error?`<div class="sn">Skipped: ${esc(st.error)}</div>`:''}${!st.error&&st.note?`<div class="sn">${esc(st.note)}</div>`:''}${!st.error&&st.warn?`<div class="sw">${esc(st.warn)}</div>`:''}</div>${d}</div>`; }).join('');
    let foot='';
    const ok=t.steps.some(s=>!s.error);
    if(ok && t.before && t.after){
      const dp=t.after.payable-t.before.payable;
      const tot=`<div class="tot"><span>Customer pays${t.state==='applied'?'':' (if applied)'}</span><b>${rs(t.before.payable)} → ${rs(t.after.payable)}${dp?` <span class="sd ${dp>0?'up':'dn'}" style="font-size:11.5px">${signed(dp)}</span>`:''}</b></div>`;
      if(t.state==='pending') foot=`${tot}<div class="acts"><button class="ap" data-do="apply" data-i="${i}">Apply changes</button><button class="ds" data-do="discard" data-i="${i}">Discard</button></div>`;
      else if(t.state==='applied') foot=`${tot}<div class="stamp">Applied${S.lastApplied&&S.lastApplied.turn===t?`<button data-do="undo" data-i="${i}">Undo</button>`:''}</div>`;
      else if(t.state==='undone') foot=`<div class="stamp muted">Undone</div>`;
      else foot=`<div class="stamp muted">Not applied</div>`;
    }
    return `<div class="card">${rows}${foot?`<div class="foot">${foot}</div>`:''}</div>`;
  }
  // the choices as cards: a picture, the size and how it is priced, whether it fits, what it does to the quote; one click places it
  const sizeLine = e => e.kind==='style' ? [e.two ? 'two-tone' : 'one colour', e.style.counter && e.style.counter.name].filter(Boolean).join(' · ') : [e.w ? `${e.w} x ${e.d} mm` : '', e.pk==='store' ? 'store price' : e.pk==='estimate' ? 'price estimate' : e.pk==='styling' ? 'styling, not quoted' : ''].filter(Boolean).join(' · ');
  function choicesHTML(t, i){
    const o=t.options; if(o.error) return `<div class="card"><div class="step bad"><span class="si">!</span><div class="st">Choices<div class="sn">Skipped: ${esc(o.error)}</div></div></div></div>`;
    const open=t.state==='choose';
    const rows=o.list.map((c,j)=>{
      if(c.error) return `<div class="opt bad"><span class="oi"></span><span class="ot"><b>${esc(c.entry ? c.entry.name : c.id)}</b><small>Not offered: ${esc(c.error)}</small></span></div>`;
      const e=c.entry, m=MODULES[e.id], img=e.kind==='style' ? SCStyles.swatch(e.style) : e.img ? `<img src="${e.img}" alt="">` : (m && typeof moduleSvgIcon==='function' ? moduleSvgIcon(m, m.finish||'white') : '');
      const d = t.chosen===j && t.after ? t.after.payable-t.before.payable : c.dPay;
      const ds = e.kind==='style' && !d ? `<span class="sd zero">colours only</span>` : d ? `<span class="sd ${d>0?'up':'dn'}">${signed(d)}</span>` : c.dRec ? `<span class="sd zero">${signed(c.dRec)} suggestion</span>` : `<span class="sd zero">${e.kind==='prop' ? 'not quoted' : 'no change'}</span>`;
      return `<button class="opt ${t.chosen===j?'on':''} ${!open && t.chosen!==j?'dim':''}" data-do="pick" data-i="${i}" data-j="${j}" ${open?'':'disabled'} title="${open?'Place this one':''}">
        <span class="oi">${img}</span><span class="ot"><b>${esc(e.name)}</b><small>${esc(sizeLine(e))}${c.fits===false?' · no free space for it there':''}</small>${t.chosen===j && c.warn?`<small class="w">${esc(c.warn)}</small>`:''}</span>${ds}</button>`; }).join('');
    let foot='';
    if(open) foot=`<div class="tot"><span>Customer pays now</span><b>${rs(t.before.payable)}</b></div><div class="acts"><button class="ds" data-do="discard" data-i="${i}" style="flex:1">None of these</button></div>`;
    else if(t.state==='applied') foot=`<div class="tot"><span>Customer pays</span><b>${rs(t.before.payable)} → ${rs(t.after.payable)}</b></div><div class="stamp">Placed${S.lastApplied&&S.lastApplied.turn===t?`<button data-do="undo" data-i="${i}">Undo</button>`:''}</div>`;
    else if(t.state==='undone') foot=`<div class="stamp muted">Undone</div>`;
    else foot=`<div class="stamp muted">None picked</div>`;
    return `<div class="card"><div class="chq">${esc(o.question)}${open?'<span>Click one to place it</span>':''}</div>${rows}${t.dropped?`<div class="step"><span class="si">…</span><div class="st"><div class="sn">${t.dropped} other change${t.dropped>1?'s':''} you asked for come${t.dropped>1?'':'s'} next, once you choose.</div></div></div>`:''}<div class="foot">${foot}</div></div>`;
  }
  function render(){
    if(!root) return;
    const body=root.querySelector('.body'), inBox=root.querySelector('.in');
    const planStage=!!(window.SCPlanAgent && SCPlanAgent.active());
    { const hb=root.querySelector('.h .t'), ta=root.querySelector('textarea');                // the header and hint say the stage
      if(hb) hb.innerHTML=planStage ? '<b>Plan</b><span>Get the plan right, then design it</span>' : '<b>Design chat</b><span>Ask for changes in plain words</span>';
      if(ta) ta.placeholder=planStage ? (PlanStage.status()==='draft' ? 'e.g. Make the utility 7 by 4' : 'e.g. Design this home') : 'e.g. Make the kitchen walnut'; }
    if(keyMode || (!SCClaude.hasKey() && !planStage)){
      body.innerHTML=`<div class="keyw">${SCClaude.keyFormHTML('scChatKey')}</div>`; inBox.style.display='none';
      SCClaude.wireKeyForm(document.getElementById('scChatKey'), ()=>{ keyMode=false; render(); focusInput(); });
      updateCtx(); return;
    }
    inBox.style.display='';
    if(!S.turns.length && planStage){
      body.innerHTML=`<div class="empty"><b>The plan first</b>Ask me to check it against the sheet, fix what is off, resize a room, add a door or window, lock it, then design it.
        <div class="sugs">${['Check the plan', 'Fix them', 'Lock the plan'].map(s=>`<button class="sug" data-do="sug" data-i="0">${esc(s)}</button>`).join('')}</div></div>`;
    } else if(!S.turns.length){
      const sg=suggestions();
      body.innerHTML=`<div class="empty"><b>What should change?</b>${sg.length?'Ask in plain words. You will see each change and its price before anything is applied.':'Run <span style="color:#E71C24;font-weight:700">Design reveal</span> first, then ask me to change units, finishes, furniture or services.'}
        ${sg.length?`<div class="sugs">${sg.map(s=>`<button class="sug" data-do="sug" data-i="0">${esc(s)}</button>`).join('')}</div>`:''}</div>`;
    } else {
      body.innerHTML=S.turns.map((t,i)=>{
        let a='';
        if(t.state==='thinking') a=t.looking ? `<div class="a"><div class="txt">Looking in the catalogue: ${esc(t.looking)}…</div></div>` : `<div class="a"><div class="txt dots"><span></span><span></span><span></span></div></div>`;
        else if(t.state==='error') a=`<div class="a err"><div class="txt">${esc(t.error)}</div></div>`;
        else if(t.state==='card') a=`<div class="a"><div class="txt">${esc(t.reply)}</div>${t.cardFn ? t.cardFn(i) : ''}</div>`;
        else a=`<div class="a"><div class="txt">${esc(t.reply)}</div>${t.options ? choicesHTML(t,i) : t.steps&&t.steps.length?stepsHTML(t,i):''}</div>`;
        return `${t.user ? `<div class="u">${esc(t.user)}</div>` : ''}${a}`; }).join('');
    }
    const sb=root.querySelector('.send'); if(sb) sb.disabled=S.busy;
    try{ markPlan(); }catch(e){ console.warn('[chat] marks', e); }
    updateCtx();
  }
  // what each waiting change is about, marked on the plan (PD, 13 Dec 2026: "a way to see what unit it is talking about on the
  // floor plan itself ... a red line or a highlighter around it"): a red outline and the change's number round every unit or
  // piece it touches; pointing at a change in the chat brings its marks forward
  function nodesOf(a){
    if(!a) return [];
    const ids=[].concat(a.item_id||[], a.item_ids||[]).filter(Boolean);
    const out=[];
    ids.forEach(id=>{ if(id==='all') return; const n=byId(id); if(!n) return;
      out.push(n); });                                                                  // a whole room's change: the room, marked once
    if(!out.length && a.room_id){ const r=byId(a.room_id); if(r) out.push(r); }
    return out;
  }
  let marked=null;
  function markPlan(){
    layer.find('.chatMark').forEach(n=>n.destroy());
    const t=S.turns.slice().reverse().find(x=>x.state==='pending'); marked=t||null;
    if(t) t.steps.forEach((st, k)=>{ if(st.error) return;
      nodesOf(st.action).forEach(n=>{ const r=n.getClientRect({ relativeTo:layer }), z=1/(stage.scaleX()||1), pad=4*z, off=!!st.off, room=n.hasName('room');
        const g=new Konva.Group({ name:'chatMark', listening:false }); g.setAttr('k', k);
        const col=off ? '#9aa1ad' : room ? '#284180' : '#E71C24';          // a unit red; a whole room's change royal blue and dashed, so units stay clear
        g.add(new Konva.Rect({ x:r.x-pad, y:r.y-pad, width:r.width+2*pad, height:r.height+2*pad, stroke:col, strokeWidth:room ? 2 : 3, strokeScaleEnabled:false,
          dash:off||room ? [7*z, 5*z] : null, cornerRadius:3*z, fill:off||room ? null : 'rgba(231,28,36,.16)', shadowColor:'#fff', shadowBlur:room ? 0 : 4, shadowOpacity:.9 }));
        const bx=room ? r.x+8*z : r.x-pad, by=room ? r.y+8*z : r.y-pad;
        g.add(new Konva.Circle({ x:bx, y:by, radius:10*z, fill:col, stroke:'#fff', strokeWidth:2, strokeScaleEnabled:false }));
        g.add(new Konva.Text({ x:bx-10*z, y:by-6.5*z, width:20*z, align:'center', text:String(k+1), fontSize:12*z, fontStyle:'bold', fill:'#fff' }));
        layer.add(g); g.moveToTop(); }); });
    layer.batchDraw();
    if(t && t!==shown){ shown=t; inView(); }
  }
  // the marks brought out from under the chat, once a set of changes arrives: the plan slides (never zooms) so they sit in the
  // canvas beside it
  let shown=null;
  function inView(){
    const M=layer.find('.chatMark'); if(!M.length || !root) return;
    const B=M.map(g=>g.getClientRect()), x0=Math.min(...B.map(b=>b.x)), y0=Math.min(...B.map(b=>b.y)), x1=Math.max(...B.map(b=>b.x+b.width)), y1=Math.max(...B.map(b=>b.y+b.height));
    const box=stage.container().getBoundingClientRect(), ch=root.getBoundingClientRect();
    const free={ l:0, t:0, r:Math.max(160, ch.left-box.left-16), b:box.height };                // the canvas left of the chat
    const fits=x0>=free.l+8 && x1<=free.r-8 && y0>=free.t+60 && y1<=free.b-60; if(fits) return;
    const dx=(free.l+free.r)/2-(x0+x1)/2, dy=(free.t+free.b)/2-(y0+y1)/2;
    stage.position({ x:stage.x()+dx, y:stage.y()+dy }); stage.batchDraw();
  }
  // the same marks for the one-wall view (PD, 15 Dec 2026: "see the set of changes ... through the one-wall structure ... along
  // with the 2D"): each waiting change's units, its number, whether it is ticked, and the change in focus (js/wall_view.js)
  let focusK=null;
  function marks(){ const t=marked; if(!t || t.state!=='pending') return [];
    const out=[]; t.steps.forEach((st, k)=>{ if(st.error) return; nodesOf(st.action).forEach(n=>out.push({ n, k, off:!!st.off, room:!!(n.hasName && n.hasName('room')), dim:focusK!=null && focusK!==k })); }); return out; }
  function focusMark(k){ focusK=k==null ? null : k; layer.find('.chatMark').forEach(g=>{ const on=k==null || g.getAttr('k')===k; g.opacity(on ? 1 : .2); if(on && k!=null) g.moveToTop(); }); layer.batchDraw(); }

  // "talking about": the selected unit/piece, so "make this walnut" is unambiguous
  function updateCtx(){
    if(!root) return; const c=root.querySelector('.ctx');
    const n=(typeof selected!=='undefined')?selected:null;
    if(!n || !(n.hasName && (n.hasName('modular')||n.hasName('sku')||n.hasName('room')))){ c.classList.remove('on'); return; }
    const nm = n.hasName('modular') ? modName(n) : n.hasName('sku') ? n.getAttr('skuName') : roomName(n);
    const rm = n.hasName('room') ? '' : ' · '+roomName(roomOf(n));
    c.innerHTML=`Selected: <b>${esc(nm+rm)}</b>`; c.classList.add('on');
  }
  const _select = window.selectNode;
  window.selectNode = function(n){ const r=_select.apply(this, arguments); try{ updateCtx(); }catch(e){} return r; };

  mount();
  // a message the agent posts on its own (js/plan_agent.js): the chat opens on it
  function post(t){ S.turns.push(t); if(!root || root.style.display==='none') open(); else render(); scrollDown(); return t; }
  const isOpen=()=>!!(root && root.style.display!=='none');
  window.SCChat = { open, close, send, newChat, post, isOpen, marks, designSnapshot, systemPrompt, actionSchema, catalogueFor, findItems, findUnits, look, planSteps, runSteps,
    // test hooks: run a model answer through the same plan / dry-run / apply path, without the API
    _ingest(text, data){ const t={ user:text }; S.turns.push(t); ingest(t, data); render(); return t; },
    _choose(j, i){ chooseOption(i==null?S.turns.length-1:i, j); },
    _apply(i){ applyTurn(i==null?S.turns.length-1:i); }, _undo(i){ undoTurn(i==null?S.turns.length-1:i); }, _state:S, _sig:designSig, _ensureIds:ensureIds };
})();
