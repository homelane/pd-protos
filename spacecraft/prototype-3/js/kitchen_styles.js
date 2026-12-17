/* ===================== SpaceCraft Canvas: kitchen, wardrobe and TV unit styles =====================
   Styles from SKU Creator: HL_CATALOGUE.kitchen_styles, wardrobe_styles and tv_styles, approved styles only, each with
   its shade for every place and the homelane.com design it is taken from (by its reference). A style is colour only:
   it never changes the units, so handles or Gola stay as the customer's preferences chose them (PD, 11 Oct 2026), and
   every unit keeps its price (a marble counter excepted, below). A style paints by place:
   - Kitchen: base units and the fillers between them take base; wall units take wall; lofts take loft; tall units (the
     oven tower, the pantry) take tall; open shelves take accent (else wall); the counter takes the style's stone.
   - Wardrobe (a bedroom's or dressing room's wardrobes): the wardrobes take the shutter shade; the lofts on them, with
     their closures, take loft. The style's pattern puts its second colour on the doors of each run of wardrobes, as the
     3D view draws them: outer (the doors at both ends of the run), blocks (every other door), band (a band across the
     doors), split (the lower part of the doors), frame (the carcass round the doors). Its insert (a mirror, lacquered
     glass or a panel) is set into a middle door of every three; drawers take accent. Its profile colour is noted for the
     designer, not drawn. It paints the selected bedroom, or every bedroom with wardrobes.
   - TV unit (the TV wall of a living room: the TV units and what stands on that wall with them): console, drawers and
     base units take base; tall and wall cabinets take tall; the back panel and wall panelling take wall; open shelves
     and the top over the units take accent; glass display fronts take the insert's tint.
   - Each shade becomes a finish (FINISHES 'ks:<style>:<place>'), so the 2D plan, the 3D view, the quotation, the BOM and
     the photoreal prompts read it as they read any finish. A glossy shade reads glossy in 3D, a wood one grained, a
     mirror as a mirror. A two-tone wardrobe's finish names both colours and its pattern.
   - The counter's stone (granite, quartz, marble) and colour come from a kitchen style. Granite and quartz keep the
     counter rate (Rs 700 a running ft). Marble has no rate card: it is priced at SKU Creator's ballpark from market
     sources (counter.ballpark, its typical rate a running ft), and a marble backsplash at its ballpark a sq ft over the
     wall it covers; the designer's panel and the BOM say "ballpark, market sources", the customer's quotation never does.
   - The brief picks the styles (their moods against what the customer said, the finish they lean to, a compact
     kitchen, a kids room) and the reveal paints the home in them: the kitchen, every bedroom's wardrobes (a kids room
     its own), the TV wall. Design options A/B/C can each take styles (+ New option), so the customer sees them as
     pictures and says yes or no, never a shade by name.
   - A kitchen style's backsplash is drawn in 3D on the wall behind each counter run, below any window.
   - Its source (homelane.com reference) and codes still pending are for the designer's panel only, never the quotation.
   With no styles in the catalogue (before the first release that has them) nothing here changes anything.
   Loaded after js/hl_catalogue.js, js/editor.js, js/view3d.js, js/planlib.js and js/options.js; js/finder.js and
   js/chat.js use it. */
(function(){
  const esc=s=>String(s==null?'':s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const toast=(h,ms)=>{ if(window.SCHomes && SCHomes.toast) SCHomes.toast(h,ms); };
  const locked=()=>window.SCLock && SCLock.locked();
  const params=()=>(typeof currentParams!=='undefined' && currentParams) || null;
  const SETS={ kitchen:'kitchen_styles', wardrobe:'wardrobe_styles', tv:'tv_styles' };
  const ROOM_NAME={ kitchen:'Kitchen', wardrobe:'Wardrobe', tv:'TV unit' };
  // list() is the kitchen's (as before); list('wardrobe'), list('tv'), list('all')
  const list=room=>{ const C=window.HL_CATALOGUE||{}; return room==='all' ? [].concat(C.kitchen_styles||[], C.wardrobe_styles||[], C.tv_styles||[]) : (C[SETS[room||'kitchen']]||[]); };
  const byId=id=>list('all').find(s=>s.id===id) || null;
  // the styles a new design may take: not one with a shade or a finish SKU Creator's catalogue has switched off
  // (closed, closed_because); a saved design keeps the one it has
  const offered=room=>list(room).filter(s=>!s.closed);
  const roomOfS=s=>(s && s.room) || (/^ws_/.test(s && s.id) ? 'wardrobe' : /^ts_/.test(s && s.id) ? 'tv' : 'kitchen');
  const ROLES={ kitchen:['base','wall','loft','tall','accent','counter'], wardrobe:['shutter','second','insert','loft','accent'], tv:['base','wall','tall','accent','insert'] };
  const ROLE_LABEL={ kitchen:{ base:'Base units', wall:'Wall units', loft:'Lofts', tall:'Tall units', accent:'Open shelves', counter:'Counter' },
    wardrobe:{ shutter:'Shutters', second:'Second colour', insert:'Insert panels', loft:'Lofts', accent:'Drawers' },
    tv:{ base:'Console and drawers', wall:'Back panel', tall:'Tall and wall cabinets', accent:'Open shelves and top', insert:'Glass fronts' } };
  const PATTERN={ outer:'the doors at both ends', band:'a band across the doors', split:'the lower part of the doors', blocks:'every other door', frame:'the frame round the doors' };
  const key=(s, role)=>`ks:${s.id}:${role}`;
  // no white (PD, 15 Oct 2026: customers don't want it, and every brief should carry its own colours): a style with a
  // shade named white or whitewash, or near pure white, on any place (the counter's stone too; a mirror or clear glass
  // is not white) is never picked for a brief, even one that names it, and the brief's own words choose instead
  const WHITE_NAME=/\bwhite(wash)?\b(?!-veined)/i;
  const nearWhite=hex=>{ const n=parseInt(String(hex||'').slice(1),16); if(isNaN(n)) return false; return (0.2126*(n>>16)+0.7152*((n>>8)&255)+0.0722*(n&255))/2.55>=93; };
  const isWhite=s=>{ s=typeof s==='string' ? byId(s) : s; if(!s) return false;
    if(WHITE_NAME.test(s.name||'')) return true;                                       // "Linen White with a Wenge cube"
    return (ROLES[roomOfS(s)]||[]).some(role=>{ const c=s[role]; return !!(c && c.hex) && (WHITE_NAME.test(c.name||'') || nearWhite(c.hex)); }); };

  /* ---------------- a style's shades as finishes ---------------- */
  const shade=(hex, k)=>{ const c=new THREE.Color(hex); c.multiplyScalar(k); return '#'+c.getHexString(); };
  // which shade a place takes when the style names none: a kitchen's loft its wall units', tall its base units', open
  // shelves its wall units'; a wardrobe's loft and drawers its shutters'; a TV wall's cabinets, shelves and panel its console's
  const FALL={ kitchen:{ loft:'wall', tall:'base', accent:'wall' }, wardrobe:{ loft:'shutter', accent:'shutter' }, tv:{ tall:'base', accent:'base', wall:'base' } };
  // a kitchen's tall units in its wall units' shade, as the lofts over them are (PD, 22 Nov 2026, Meridian Park F2: "The tall
  // unit in the kitchen is a different colour from the rest of the top cabinetry, whereas the loft has the wall cabinet
  // thing ... These rules also need to be fixed and unified"): the top cabinetry one colour, whatever the style names for tall
  const shadeFor=(s, role)=>{ if(role==='tall' && roomOfS(s)==='kitchen' && s.base) return 'base'; if(s[role]) return role;   // a kitchen's tall units in its base units' colour (PD, 22 Nov 2026: "we should take the colour of the base cabinet and not the wall units")
  const f=(FALL[roomOfS(s)]||{})[role]; return f && s[f] ? f : null; };
  const WORD={ laminate:'laminate', 'high-gloss':'high-gloss', acrylic:'acrylic', pu:'PU', glass:'glass', mirror:'mirror', veneer:'veneer', stone:'stone' };
  function register(s){
    const room=roomOfS(s);
    (ROLES[room]||[]).forEach(role=>{ const c=s[role]; if(!c || !c.hex) return; const k=key(s, role); if(FINISHES[k]) return;
      const gloss=!!c.gloss || /gloss/.test(c.finish||''), stone=role==='counter' ? (c.stone || 'quartz') : null, w=WORD[c.finish] || c.finish || 'laminate';
      const own=stone ? `${c.name}${new RegExp(stone,'i').test(c.name) ? '' : ' '+stone}` : `${c.name}${new RegExp(w,'i').test(c.name) ? '' : ' '+w}`;
      const two=room==='wardrobe' && role==='shutter' && s.second && s.second.hex && s.pattern && s.pattern!=='plain' && PATTERN[s.pattern];
      FINISHES[k]={ n:two ? `${own}, with ${s.second.name} on ${PATTERN[s.pattern]}` : own,
        col:c.hex, edge:shade(c.hex, 0.8), col3:parseInt(c.hex.slice(1),16), glassTint:FINISHES.white.glassTint, glass3:FINISHES.white.glass3,
        gloss, wood:/wood|oak|walnut|teak|ash|veneer|timber/i.test(`${c.name} ${c.finish}`), mirror:!!c.mirror, glass:!!c.glass, stone, fcode:c.finish || null,   // its finish prices the unit (js/hl_catalogue.js HL_PRICE) splash:role==='counter' ? (s.backsplash || null) : null,
        ballpark:role==='counter' && c.ballpark ? c.ballpark : null, splashMarble:role==='counter' && !!c.ballpark && /marble/i.test(s.backsplash||''),
        style:s.id, styleName:s.name, styleRoom:room, role, code:c.code || null, pending:!!c.code_pending,
        hl:c.hl_code || null, tex:c.tex || null, texMm:c.tex_mm || 600 };   // a Core Finish Sheet shade: its code, and HomeLane's image of it (js/hl_catalogue.js shutterMat)
    });
  }
  // the counter: granite in every kitchen, never a black one, and a person may change it to quartz (PD, 12 Dec 2026: "the
  // baseline countertop as granite, which can be replaced with quartz"; 11 Dec 2026: no black stone unless it is asked for).
  // The style's own stone where it is that stone and neither black nor white, else the catalogue's grey granite or a greige
  // quartz (V3's looks, js/kitchen_build.js). Granite and quartz are priced alike, at the counter rate, so the change moves no price
  const STONE={ granite:{ n:'Speckled Grey Granite', hex:'#8f8d8b' }, quartz:{ n:'Greige Quartz', hex:'#d8d2c6' } };
  const darkHex=hex=>{ const n=parseInt(String(hex||'').slice(1),16); if(isNaN(n)) return false; return (0.2126*(n>>16)+0.7152*((n>>8)&255)+0.0722*(n&255))/2.55<30; };
  const deeper=(hex, k)=>'#'+[16, 8, 0].map(b=>Math.round(((parseInt(hex.slice(1),16)>>b)&255)*k).toString(16).padStart(2, '0')).join('');
  function stoneKey(kind, s){
    const c=s && s.counter; if(c && c.stone===kind && c.hex && !c.ballpark && !darkHex(c.hex) && !nearWhite(c.hex)){ register(s); return key(s, 'counter'); }
    const k='stone:'+kind; if(!FINISHES[k] && STONE[kind]){ const t=STONE[kind];
      FINISHES[k]={ n:t.n, col:t.hex, edge:deeper(t.hex, 0.8), col3:parseInt(t.hex.slice(1),16), glassTint:(FINISHES.white||{}).glassTint, glass3:(FINISHES.white||{}).glass3,
        gloss:false, wood:false, mirror:false, glass:false, stone:kind, fcode:null, ballpark:null, style:null, role:'counter' }; }
    return k; }
  if(typeof FINISHES!=='undefined') ['granite','quartz'].forEach(k=>stoneKey(k, null));     // a saved counter's stone draws before any style loads
  // which stone a counter keeps: quartz where a person chose it (the first design never lays quartz), else granite
  const stoneOf=g=>{ const f=FINISHES[g.getAttr('finish')]||{}; return g.getAttr('stonePick')==='quartz' && f.stone==='quartz' ? 'quartz' : 'granite'; };
  function setStone(kind){
    if(typeof selected==='undefined' || !selected || kitchenRole(selected)!=='counter' || !STONE[kind]) return;
    if(locked()){ toast('The quotation is locked: unlock it to change the counter.', 4500); return; }
    const K=roomOf(selected), s=current('kitchen');
    layer.find('.modular').filter(g=>kitchenRole(g)==='counter' && roomOf(g)===K).forEach(g=>{ g.setAttr('stonePick', kind==='quartz' ? 'quartz' : null); g.setAttr('finish', stoneKey(kind, s)); redrawModule(g); repriceModule(g); });
    updateSummary(); layer.batchDraw(); if(typeof renderProps==='function') renderProps();
    if(typeof refresh3DIfActive==='function') refresh3DIfActive(); if(window.SCHomes && SCHomes.changed) SCHomes.changed();
    toast(`The counter in ${FINISHES[stoneKey(kind, s)].n}, at the same price. Ctrl+Z undoes it.`, 4500);
  }
  // the selected counter's panel: Granite or Quartz, in place of the shade buttons
  if(typeof window.modularProps==='function'){ const _mp=window.modularProps;
    window.modularProps=function(g){ const h=_mp.apply(this, arguments); if(!window.HL_MODE || kitchenRole(g)!=='counter') return h;
      const cur=(FINISHES[g.getAttr('finish')]||{}).stone||'granite';
      const row=`<div class="prop-row"><span class="k">Stone</span><span class="seg">${['granite','quartz'].map(k=>`<button class="sb ${k===cur?'on':''}" onclick="SCStyles.setStone('${k}')">${k==='granite' ? 'Granite' : 'Quartz'}</button>`).join('')}</span></div>`;
      return h.replace(/<div class="prop-row"><span class="k">Finish<\/span>[\s\S]*?<\/span><\/div>/, row); }; }
  // a saved design may carry a style the catalogue no longer has: it draws in a neutral shade, named for what it is
  function ensure(k){
    if(!k || FINISHES[k] || !/^ks:/.test(k)) return;
    const [, id, role]=k.split(':'), s=byId(id); if(s){ register(s); if(FINISHES[k]) return; }
    FINISHES[k]=Object.assign({}, FINISHES.white, { n:'Style no longer in the catalogue', col:'#d9d6cf', edge:'#b8b4ab', col3:0xd9d6cf, style:id, role, gone:true, stone:role==='counter' ? 'quartz' : null });
  }
  function registerAll(){ list('all').forEach(register); }

  /* ---------------- which place a unit is ---------------- */
  const defOf=g=>MODULES[g.getAttr('modType')]||{};
  const rtypeOf=g=>{ const r=roomOf(g); return r ? (r.getAttr('rtype')||'') : ''; };
  const inKitchen=g=>/kitchen|utility/.test(rtypeOf(g));
  function kitchenRole(g){
    const d=defOf(g);
    if(d.d2==='hlslab') return inKitchen(g) ? 'counter' : null;
    const h=d.hl; if(!h || ['hob','sink','chimney'].includes(d.d2)) return null;
    const r=h.role||'', lofty=/Loft/.test(h.group||'') || /^loft/.test(r);
    if(lofty && !inKitchen(g)) return null;                                                            // lofts and their closures are shared parts: a kitchen loft
    if(!lofty && h.room!=='Kitchen') return null;                                                      // over a wardrobe is the wardrobe's (wardrobeRole)
    // an open shelf in the kitchen is in the wall row's finish, a loft over the tall units (as deep as they are) in theirs
    // (PD, 12 Dec 2026: the units around the tall unit "following their own design and pattern without adherence to the
    // rest of the space"; js/kitchen_kit.js tallSide keeps them so as the kitchen is changed)
    if(/shelfOpen|openWallShelf|Open/.test(r)) return ((d.mountFt||0)>2.5 || (h.mount_mm||0)>800) ? 'wall' : 'base';
    if((h.group==='Loft' || /^loft|Loft/.test(r)) && ((g.getAttr('dft')||d.depthFt||0)*304.8)>=450) return 'tall';
    if(h.group==='Loft' || /^loft|Loft/.test(r)) return 'loft';
    if(h.group==='Tall') return 'tall';
    if(h.group==='Wall') return 'wall';
    if(h.group==='Base') return 'base';
    return ((d.mountFt||0)>2.5 || (h.mount_mm||0)>800) ? 'wall' : 'base';                          // fillers and closures: by their height
  }
  const isWardrobe=g=>{ const h=defOf(g).hl; return !!(h && h.room==='Bedroom' && h.group==='Wardrobe'); };
  const wardrobesIn=r=>layer.find('.modular').filter(g=>isWardrobe(g) && roomOf(g)===r);
  function wardrobeRole(g){
    const d=defOf(g), h=d.hl; if(!h || inKitchen(g)) return null;
    if(isWardrobe(g)) return h.role==='wardrobeLoft' ? 'loft' : 'shutter';
    const lofty=/Loft/.test(h.group||'') || /^loft|Loft$/.test(h.role||'') || !!d.closureOf;
    return lofty && wardrobesIn(roomOf(g)).length ? 'loft' : null;                                 // a loft (and its closures) over a bedroom's wardrobes
  }
  const isTvUnit=g=>{ const h=defOf(g).hl; return !!(h && h.room==='Living' && h.group==='TV unit'); };
  // the walls a living room's TV units stand on
  const tvSides=r=>new Set(layer.find('.modular').filter(g=>isTvUnit(g) && roomOf(g)===r).map(g=>modSide(g)));
  function tvRole(g, sides){
    const d=defOf(g), h=d.hl||{}, r=roomOf(g); if(!r || inKitchen(g)) return null;
    const S=sides || tvSides(r); if(!S.size || !S.has(modSide(g))) return null;                          // on the TV wall
    if(d.d2==='hlboard') return 'accent';                                                                 // the top over the TV units
    if(d.d2!=='hl' || !d.hl || !['Living','Walls'].includes(h.room) || /Puja|Foyer|Crockery|Partition/.test(h.group||'')) return null;
    if(/^(wallPanel|flutedPanel)$/.test(h.role||'') && /^fl:/.test(g.getAttr('finish')||'')) return null;   // a feature wall's own panels keep their finish (js/living_themes.js feature)
    if(/panel/i.test(h.role||'') || h.group==='Wall panelling') return 'wall';
    if(/shelfOpen|openWallShelf|Open/.test(h.role||'')) return 'accent';
    return ((h.mount_mm||0)>800 || (h.h_mm||0)>1200) ? 'tall' : 'base';
  }
  function roleIn(room, g, sides){ return room==='wardrobe' ? wardrobeRole(g) : room==='tv' ? tvRole(g, sides) : kitchenRole(g); }
  const styleOfUnit=g=>{ const m=/^ks:([^:]+):/.exec(g.getAttr('finish')||''); return m ? m[1] : null; };
  // the style on the canvas for a room kind: the one most of its units carry
  function current(room){
    room=room||'kitchen'; const n={};
    layer.find('.modular').forEach(g=>{ const id=styleOfUnit(g); if(!id) return; const s=byId(id); if(roomOfS(s || { id })!==room) return; n[id]=(n[id]||0)+1; });
    const top=Object.keys(n).sort((a,b)=>n[b]-n[a])[0]; return top ? (byId(top) || { id:top, room, name:'A style no longer in the catalogue', gone:true }) : null;
  }

  /* ---------------- paint a kitchen, a bedroom's wardrobes or a TV wall in a style ---------------- */
  // the rooms a wardrobe or TV unit style paints: the one asked for or selected when it has them, else all that have them
  function targets(room, opts){
    if(room==='kitchen') return null;
    const has=room==='wardrobe' ? r=>wardrobesIn(r).length>0 : r=>tvSides(r).size>0;
    if(opts.all) return layer.find('.room').filter(has);
    const sel=typeof selected!=='undefined' && selected && selected.getLayer && selected.getLayer() ? (selected.hasName('room') ? selected : roomOf(selected)) : null;
    const want=opts.room || sel;
    if(want && has(want)) return [want];
    if(opts.room && opts.strict) return [];
    return layer.find('.room').filter(has);
  }
  // kept on the params, so the reveal, options and reopening keep it: the kitchen's; per kind, every room's ('*') or one room's
  function remember(s, room, rooms, opts){
    const P=params(); if(!P || opts.keep) return;
    if(room==='kitchen'){ P.kitchenStyle=s.id; return; }
    const all=layer.find('.room').filter(r=>room==='wardrobe' ? wardrobesIn(r).length : tvSides(r).size);
    P.styles=Object.assign({}, P.styles||{});
    if(rooms.length===all.length) P.styles[room]={ '*':s.id };
    else { const m=Object.assign({}, P.styles[room]||{}); rooms.forEach(r=>{ m[r.getAttr('roomLabel')||'']=s.id; }); P.styles[room]=m; }
  }
  function apply(id, opts){
    opts=opts||{}; const s=byId(id); if(!s) return null; const room=roomOfS(s);
    if(locked()){ if(!opts.quiet) toast(`The quotation is locked: unlock it to change the ${ROOM_NAME[room].toLowerCase()} style.`, 4500); return null; }
    const rooms=targets(room, opts);
    if(rooms && !rooms.length){ if(!opts.quiet) toast(room==='wardrobe' ? 'There are no wardrobes here to paint yet: Design reveal first.' : 'There is no TV unit here to paint yet: Design reveal first.', 5000); return null; }
    register(s); const n={}, sides=new Map((rooms||[]).map(r=>[r, room==='tv' ? tvSides(r) : null]));
    layer.find('.modular').forEach(g=>{
      let role;
      if(room==='kitchen') role=kitchenRole(g);
      else { const r=roomOf(g); if(!sides.has(r)) return; role=roleIn(room, g, sides.get(r)); }
      if(!role) return;
      if(role==='counter'){ g.setAttr('finish', stoneKey(stoneOf(g), s)); redrawModule(g); repriceModule(g); n.counter=(n.counter||0)+1; return; }
      const r=shadeFor(s, role); if(!r) return;
      g.setAttr('finish', key(s, r)); redrawModule(g); repriceModule(g); n[role]=(n[role]||0)+1; });                      // a finish prices a unit (glass, gloss, marble)
    remember(s, room, rooms||[], opts);
    updateSummary(); layer.batchDraw();
    if(typeof refresh3DIfActive==='function') refresh3DIfActive();
    if(window.SCHomes && SCHomes.changed) SCHomes.changed();
    const total=Object.values(n).reduce((a,b)=>a+b,0), where=rooms && rooms.length ? rooms.map(r=>r.getAttr('roomLabel')||'a room').join(', ') : '';
    if(!opts.quiet){
      if(room==='kitchen') toast(total ? `Kitchen in <b>${esc(s.name)}</b>: ${total} unit${total>1?'s':''} repainted${n.counter ? ', the counter in '+esc((FINISHES[(layer.find('.modular').find(g=>kitchenRole(g)==='counter')||{ getAttr:()=>'' }).getAttr('finish')]||{}).n || s.counter.name) : ''}. Ctrl+Z undoes it.`
        : 'There is no kitchen cabinetry here to paint yet: Design reveal first.', 5500);
      else toast(total ? `${room==='wardrobe' ? 'Wardrobes' : 'TV wall'} in <b>${esc(s.name)}</b> (${esc(where)}): ${total} unit${total>1?'s':''} repainted${room==='wardrobe' && rooms.length>1 ? '. Select a bedroom to style just that one' : ''}. Ctrl+Z undoes it.`
        : `Nothing here takes a ${ROOM_NAME[room].toLowerCase()} style yet: Design reveal first.`, 6000);
    }
    return { style:s, count:n, rooms:(rooms||[]).map(r=>r.getAttr('roomLabel')) };
  }

  /* ---------------- the brief picks the styles ---------------- */
  const MOOD_WORDS={ white:['white','clean','airy'], minimal:['minimal','clutter','simple','sleek','clean lines'], warm:['warm','cosy','cozy','earthy','homely'],
    wood:['wood','wooden','timber','walnut','oak','natural'], dark:['dark','moody','black','charcoal'], bold:['bold','statement','dramatic','vibrant','colourful','colorful'],
    rich:['rich','luxe','luxury','premium','opulent','royal'], bright:['bright','cheerful','sunny','vibrant','happy'], pastel:['pastel','muted','powder'], soft:['soft','calm','gentle','soothing'],
    blue:['blue','navy','coastal','sea'], green:['green','sage','olive','emerald'], nature:['nature','plants','organic','earthy','garden'], industrial:['industrial','concrete','metal','exposed'],
    classic:['classic','traditional','timeless','heritage'], scandinavian:['scandi','scandinavian','nordic','light wood'], eclectic:['eclectic','quirky','mix and match'],
    modern:['modern','contemporary','sleek'], compact:['compact','small'], kids:['kid','kids','child','children','toddler','playful'], mirror:['mirror','dressing'], glass:['glass','display'] };
  const FINISH_MOODS={ white:['white','minimal'], acrylic:['white','modern','bright'], oak:['wood','warm','scandinavian'], walnut:['wood','warm','classic','rich'],
    sage:['green','nature','soft'], blue:['blue','modern'], graphite:['dark','modern','industrial'] };
  const SECTIONS={ kitchen:['Kitchen'], wardrobe:['Bedroom','Bedrooms','Master bedroom','Wardrobe','Wardrobes'], tv:['Living','Living room','TV unit','Entertainment'] };
  function briefText(room){
    const c=(typeof currentCustomer!=='undefined' && currentCustomer) || {}, s=c.signals||{}, b=c.brief||{};
    return [...(s.stylePrefs||[]), ...(s.mustHaves||[]), ...(s.wants||[]), ...(b.Style||[]), ...SECTIONS[room||'kitchen'].flatMap(k=>b[k]||[])].join(' ').toLowerCase()
      .replace(/\\b(no|not|nothing|never|avoid|without)\\s+(too\\s+|so\\s+)?[a-z-]+/g, ' ');   // words said against a look don't ask for it: "nothing dark", "no gloss"
  }
  // a kids room, for a wardrobe style: a room named for one, or, when the brief speaks of children, the smallest bedroom
  function kidsRooms(){
    const beds=layer.find('.room').filter(r=>wardrobesIn(r).length || r.getAttr('rtype')==='bed');
    const named=beds.filter(r=>/kid|child|nursery|toddler/i.test(r.getAttr('roomLabel')||''));
    if(named.length || beds.length<2 || !/\b(kids?|child|children|toddler|son|daughter)\b/.test(briefText('wardrobe'))) return named;
    return [beds.slice().sort((a,b)=>a.width()*a.height()-b.width()*b.height())[0]];
  }
  // styles the brief names (Homebook's persona from a meeting's transcript, or a persona's own: signals.styles,
  // { kitchen:'ks_…', wardrobe:'ws_…' or { '*':'ws_…', '<room label>':'ws_…' }, tv:'ts_…' or the same map }): PD, 11 Oct
  // 2026, "as long as it is in the brief, SpaceCraft should follow it". Ids not in the catalogue, or of another kind, are left out
  const normLabel=l=>String(l||'').toLowerCase().replace(/[^a-z0-9]+/g,'');
  function picks(room){
    const c=(typeof currentCustomer!=='undefined' && currentCustomer) || {}, p=((c.signals||{}).styles||{})[room];
    const m=typeof p==='string' ? { '*':p } : (p && typeof p==='object' ? p : {}), out={};
    Object.keys(m).forEach(k=>{ const s=byId(m[k]); if(s && roomOfS(s)===room && !isWhite(s)) out[k]=s.id; });   // a white style named is not followed
    return out;
  }
  // a brief that says nothing yet about looks (a website lead before its design session) starts colourful, not white:
  // PD, 13 Oct 2026, "it becomes very dull". A blue kitchen, green wardrobes, a gold TV wall (Steel Blue, not Imperial
  // Blue: its tall units are white)
  const LIVELY={ kitchen:'ks_classic_blue', wardrobe:'ws_w_green_meadow', tv:'ts_tv_artemis' };
  function rank(room, opts){
    room=room||'kitchen'; opts=opts||{};
    const text=briefText(room), fin=(params() || {}).finish || null, named=picks(room)[opts.label || '*'] || (opts.label ? picks(room)['*'] : null);
    const K=room==='kitchen' && layer.find('.room').find(r=>r.getAttr('rtype')==='kitchen'), small=!!(K && window.SpaceRules && SpaceRules.small && SpaceRules.small.kitchen && SpaceRules.small.kitchen(K));
    const pool=offered(room).length ? offered(room) : list(room);                                         // never a closed style while another is there
    const said=pool.some(s=>(s.moods||[]).filter(m=>m!=='kids').some(m=>(MOOD_WORDS[m]||[m]).some(x=>text.includes(x))));   // any word of the brief a style answers to
    const lively=!named && !said && !opts.kids ? LIVELY[room] : null;
    return pool.map((s,i)=>{ let score=0; const why=[], moods=s.moods||[];
      moods.filter(m=>m!=='kids').forEach(m=>{ const w=(MOOD_WORDS[m]||[m]).find(x=>text.includes(x)); if(w){ score+=2; why.push(`"${w}" in the brief`); } });
      (FINISH_MOODS[fin]||[]).forEach(m=>{ if(moods.includes(m)){ score+=1; if(!why.includes('the finish they lean to')) why.push('the finish they lean to'); } });
      if(small && moods.includes('compact')){ score+=1.5; why.push('a compact kitchen'); }
      if(room==='wardrobe' && moods.includes('kids')){ if(opts.kids){ score+=3; why.push('a kids room'); } else score-=3; }     // a kids design for a kids room only
      if(s.id===lively){ score+=50; why.unshift('a colourful start: the brief says nothing about looks yet'); }
      if(s.id===named){ score+=100; why.unshift('named in the brief'); }                                    // the brief's own pick wins over the moods
      if(isWhite(s)) score-=1000;                                                                           // never white (PD, 15 Oct 2026)
      return { s, score, why, i }; }).sort((a,b)=>(b.score-a.score) || (a.i-b.i));
  }
  // the styles the reveal designs with, kept on the params: the kitchen's (returned, as before), every bedroom's
  // wardrobes (a kids room its own), the TV wall's
  // what the brief names comes first (rank puts it on top); the moods choose the rest
  function forBrief(){
    const P=params(); if(!P) return null;
    const k=list('kitchen').length ? rank('kitchen')[0] : null; if(k) P.kitchenStyle=k.s.id;
    const styles={};
    ['wardrobe','tv'].forEach(room=>{ if(!list(room).length) return; const pk=picks(room);
      styles[room]={ '*':rank(room)[0].s.id };
      if(room==='wardrobe' && !pk['*']){ const kid=rank('wardrobe', { kids:true })[0];                       // a kids room: its own, unless the brief chose for every room
        if(kid) kidsRooms().forEach(r=>{ styles.wardrobe[r.getAttr('roomLabel')||'']=kid.s.id; }); }
      Object.keys(pk).filter(l=>l!=='*').forEach(l=>{ const r=layer.find('.room').find(x=>normLabel(x.getAttr('roomLabel'))===normLabel(l)); styles[room][r ? (r.getAttr('roomLabel')||'') : l]=pk[l]; });
    });
    P.styles=styles; P.briefStyles=briefSig();
    return k ? k.s : null;
  }
  // a kitchen style on a unit that isn't the kitchen's (a kitchen loft SKU over a wardrobe, painted before the kitchen
  // style kept to the kitchen): the room's wardrobe style takes it back. Returns how many
  function mend(){
    const P=params(); if(!window.HL_MODE || locked()) return 0; let n=0;
    layer.find('.modular').forEach(g=>{ const s=byId(styleOfUnit(g)); if(!s || roomOfS(s)!=='kitchen' || kitchenRole(g)) return;
      const role=wardrobeRole(g), r=roomOf(g); if(!role || !r) return;
      const m=((P||{}).styles||{}).wardrobe||{}, w=byId(m[r.getAttr('roomLabel')||''] || m['*']) || current('wardrobe'), sh=w && shadeFor(w, role); if(!sh) return;
      register(w); g.setAttr('finish', key(w, sh)); redrawModule(g); repriceModule(g); n++; });
    if(n){ updateSummary(); layer.batchDraw(); if(typeof refresh3DIfActive==='function') refresh3DIfActive(); if(window.SCHomes && SCHomes.changed) SCHomes.changed(); }
    return n;
  }
  // Option A back on the canvas (switched to from another option) follows the brief too, as it does when the home opens
  // (js/homes.js); the other options are alternatives and keep their own; comparing lays each in turn and changes nothing
  document.addEventListener('sc:option', e=>{
    const L=window.SCOptions ? SCOptions.list() : []; if(window.SC_COMPARING || !L.length || (e.detail||{}).active!==L[0].id) return;
    setTimeout(()=>{ if(window.SC_COMPARING) return; const done=follow(), n=mend();
      if(done.length || n) toast(`${esc(L[0].name || 'Option A')} follows the brief: ${done.length ? done.join(', ') : 'the lofts over the wardrobes in the wardrobe style'}.`, 7000); }, 0);
  });
  // what the brief names, as one string: a design that has followed it keeps a designer's later change until the brief names something new
  const briefSig=()=>{ const k=picks('kitchen'), w=picks('wardrobe'), t=picks('tv'); return [k, w, t].some(m=>Object.keys(m).length) ? JSON.stringify({ k, w, t }) : null; };
  // a design already made (a saved home opened after the brief named its styles): the styles the brief names go on it
  // where it has others, and what the brief leaves open stays as it is. Returns what changed
  function follow(){
    const P=params(), sig=briefSig(); if(!window.HL_MODE || !P || !sig || locked() || P.briefStyles===sig) return [];
    const done=[], nm=id=>esc((byId(id)||{}).name || id), styles=Object.assign({}, P.styles||{});
    const k=picks('kitchen')['*'];
    if(k && list('kitchen').length && P.kitchenStyle!==k){ P.kitchenStyle=k; apply(k, { quiet:true, keep:true }); done.push(`kitchen ${nm(k)}`); }
    ['wardrobe','tv'].forEach(room=>{ const pk=picks(room); if(!Object.keys(pk).length) return;
      const m=pk['*'] ? {} : Object.assign({}, styles[room]||{});                  // the brief chose for every room: no room keeps a pick of its own the brief didn't name
      Object.keys(pk).forEach(l=>{ if(l==='*'){ m['*']=pk[l]; return; }
        const r=layer.find('.room').find(x=>normLabel(x.getAttr('roomLabel'))===normLabel(l)); if(r) m[r.getAttr('roomLabel')||'']=pk[l]; });
      if(JSON.stringify(m)===JSON.stringify(styles[room]||{})) return;
      styles[room]=m;
      if(m['*'] && byId(m['*'])) apply(m['*'], { quiet:true, all:true, keep:true });
      Object.keys(m).filter(l=>l!=='*').forEach(label=>{ const r=layer.find('.room').find(x=>(x.getAttr('roomLabel')||'')===label);
        if(r && byId(m[label])) apply(m[label], { quiet:true, room:r, strict:true, keep:true }); });
      const w=room==='tv' ? 'TV unit' : 'wardrobes';
      Object.keys(m).forEach(l=>done.push(`${w}${l==='*' ? '' : ' in '+esc(l)} ${nm(m[l])}`)); });
    P.styles=styles; P.briefStyles=sig;
    return done;
  }
  // the reveal (and the plan library's learned layouts) lay the units; then the home takes its styles
  function reapply(){
    const P=params(); if(!window.HL_MODE || !P) return;
    if(P.kitchenStyle && byId(P.kitchenStyle)) apply(P.kitchenStyle, { quiet:true });
    ['wardrobe','tv'].forEach(room=>{ const m=(P.styles||{})[room]||{};
      if(m['*'] && byId(m['*'])) apply(m['*'], { quiet:true, all:true, keep:true });
      Object.keys(m).filter(l=>l!=='*').forEach(label=>{ const r=layer.find('.room').find(x=>normLabel(x.getAttr('roomLabel'))===normLabel(label));
        if(r && byId(m[label])) apply(m[label], { quiet:true, room:r, strict:true, keep:true }); }); });
  }
  // a cabinet the design left in the catalogue's own look ('asis', as the HLJ bedsides are laid) is drawn white in 2D: it
  // takes the brief's finish, as every unit no style paints does (PD, 15 Oct 2026: no white). Counter tops keep their stone
  function noAsIs(){
    const P=params(), f=(P && P.finish) || 'oak'; let n=0;
    layer.find('.modular').forEach(g=>{ const d=MODULES[g.getAttr('modType')]||{}; if(g.getAttr('finish')!=='asis' || d.d2!=='hl') return;
      g.setAttr('finish', f); redrawModule(g); repriceModule(g); n++; });
    if(n) updateSummary();
    return n;
  }
  const _build=window.buildDesign;
  if(typeof _build==='function') window.buildDesign=function(){
    const r=_build.apply(this, arguments);
    try{ reapply(); noAsIs(); }catch(e){ console.warn('[styles]', e); }
    return r;
  };
  // a marble counter (and a marble backsplash behind it) at SKU Creator's ballpark from market sources; any other
  // counter at the counter rate, as unitPrice has it
  const SPLASH_FT=580/304.8;
  function splashArea(g){
    const d=MODULES[g.getAttr('modType')]||{}, room=roomOf(g); if(!room) return 0;
    const side=modSide(g), L=g.getAttr('wft')||0, c=((side==='T'||side==='B') ? g.x()-room.x() : g.y()-room.y())/FT, a=c-L/2, b=c+L/2, top=(d.baseFt||0)+(d.heightFt||0);
    let area=L*SPLASH_FT;
    (room.openings||[]).filter(o=>o.getAttr('side')===side && o.getAttr('openType')==='window').forEach(o=>{
      const oc=o.getAttr('off')/FT, ow=o.getAttr('wpx')/FT, ov=Math.max(0, Math.min(b, oc+ow/2)-Math.max(a, oc-ow/2));
      area-=ov*(SPLASH_FT-Math.min(SPLASH_FT, Math.max(0, (o.getAttr('sill')||3)-top))); });
    return Math.max(0, area);
  }
  function marblePrice(g){
    const d=MODULES[g.getAttr('modType')]||{}; if(d.d2!=='hlslab') return; const f=FINISHES[g.getAttr('finish')], bp=f && f.ballpark;
    if(!bp || !bp.counter_per_rft){ g.setAttr('ballpark', null); return; }
    const L=g.getAttr('wft')||0, area=f.splashMarble && bp.wall_per_sqft ? splashArea(g) : 0;
    g.setAttr('price', Math.round(L*bp.counter_per_rft.typical + area*(area ? bp.wall_per_sqft.typical : 0)));
    g.setAttr('ballpark', { rft:bp.counter_per_rft, sqft:area ? bp.wall_per_sqft : null, area:Math.round(area*10)/10, basis:bp.basis, sources:bp.sources||[] });
  }
  const _reprice=window.repriceModule;
  if(typeof _reprice==='function') window.repriceModule=function(g){ const r=_reprice.apply(this, arguments); try{ marblePrice(g); insertPrice(g); }catch(e){ console.warn('[kitchen styles] price', e); } return r; };
  // what a unit costs us takes its inserts' glass and frame too (the quote's margin floor and Homebook's margins)
  const _cost=window.moduleCost;
  if(typeof _cost==='function') window.moduleCost=function(g){ const c=_cost.apply(this, arguments), x=g && g.getAttr && g.getAttr('inserts');
    return c && x && x.cost ? Object.assign({}, c, { make:c.make+x.cost, full:c.full+x.cost }) : c; };
  // a unit drawn in a style the catalogue no longer has still draws (a neutral shade)
  const _redraw=window.redrawModule;
  if(typeof _redraw==='function') window.redrawModule=function(g){ try{ ensure(g && g.getAttr && g.getAttr('finish')); }catch(e){} return _redraw.apply(this, arguments); };

  /* ---------------- a wardrobe's doors by its pattern, a TV unit's glass by its insert (3D) ---------------- */
  let _mirror=null; const _prof={};
  const mirrorMat=()=>_mirror || (_mirror=new THREE.MeshStandardMaterial({ color:0xdfe5e8, roughness:0.04, metalness:1 }));
  // the style's profile: its aluminium frames (a metal part 600 mm long or more; a handle is shorter and keeps its own
  // finish, as the customer's preferences chose it) and the frame round an insert
  const profileMat=s=>{ const p=s.profile; if(!p || !p.hex) return null; return _prof[p.hex] || (_prof[p.hex]=new THREE.MeshStandardMaterial({ color:p.hex, roughness:0.3, metalness:0.85 })); };
  function tintFrames(G, s){ const pm=profileMat(s); if(!pm) return; G.updateMatrixWorld(true);
    G.traverse(o=>{ if(!o.isMesh || !o.material || !(o.material.metalness>0.5) || o.material.transparent) return; const sz=new THREE.Box3().setFromObject(o).getSize(new THREE.Vector3());
      if(Math.max(sz.x, sz.y, sz.z)>=600/304.8) o.material=pm; }); }
  function matFor(s, role){
    const r=shadeFor(s, role); if(!r || !s[r]) return null; register(s);
    if(s[r].mirror) return mirrorMat();
    const k=key(s, r); return FINISHES[k] && window.HL_shutterMat ? HL_shutterMat(k, FINISHES[k]) : null;
  }
  const DRAWER_FT=450/304.8;                                                                         // a front shorter than this is a drawer
  const at=(n, ax, ay)=>n.x()*ax+n.y()*ay;
  // the wardrobes of g's run: side by side on its wall in the same style, in order along the wall
  function runOf(g, sid){
    const r=roomOf(g), side=modSide(g), t=g.rotation()*Math.PI/180, ax=Math.cos(t), ay=Math.sin(t);
    const same=layer.find('.modular').filter(n=>roomOf(n)===r && modSide(n)===side && isWardrobe(n) && defOf(n).d2==='hl' && wardrobeRole(n)==='shutter' && styleOfUnit(n)===sid).sort((a,b)=>at(a,ax,ay)-at(b,ax,ay));   // a filler has no doors
    const i=same.indexOf(g); if(i<0) return [g];
    const touch=(a,b)=>Math.abs((at(a,ax,ay)+a.getAttr('wft')*FT/2)-(at(b,ax,ay)-b.getAttr('wft')*FT/2))<0.15*FT;
    let lo=i, hi=i; while(lo>0 && touch(same[lo-1], same[lo])) lo--; while(hi<same.length-1 && touch(same[hi], same[hi+1])) hi++;
    return same.slice(lo, hi+1);
  }
  // how many doors a wardrobe has: its code says (HW-2S, FHW-3S, INSW-2DR), else its width
  let SKIRT_FT=102/304.8;                                // a wardrobe's doors stand on its skirting: as its model has them (fronts, below)
  const doorsOf=g=>{ const d=defOf(g), h=d.hl||{}, m=String(h.code||'').match(/(\d)S\b/) || String(h.code||'').match(/-(\d)DR\b/);
    return m ? +m[1] : ((g.getAttr('wft')||d.wFt)*304.8>=750 ? 2 : 1); };
  // a wardrobe's glass or mirror inserts, priced on top of it (PD, 6 Nov 2026: "mirrors and glass should be priced
  // absolutely"): the style's insert carries SKU Creator's rate since release 59 (insert.rate: a sq ft of its glass, a
  // metre of its 15 mm frame, at the price rule). The doors that take one are the ones the 3D draws it on (fronts, below):
  // the middle door of every three in a run, 72% of the door each way, in its frame when the style has a profile; in a
  // split or band style, the band between its two colours across every door. Null when the style's insert has no rate
  // (a laminate panel, or a catalogue from before release 59)
  function insertsOf(g){
    const f=FINISHES[g.getAttr('finish')]; if(!f || !f.style || f.role!=='shutter' || f.gone) return null;
    const s=byId(f.style), r=s && s.insert && s.insert.rate, d=defOf(g); if(!r || roomOfS(s)!=='wardrobe' || d.d2!=='hl' || !isWardrobe(g)) return null;
    const run=runOf(g, s.id), i=Math.max(0, run.indexOf(g)), n=doorsOf(g), before=run.slice(0, i).reduce((t,x)=>t+doorsOf(x), 0), N=run.reduce((t,x)=>t+doorsOf(x), 0);
    const w=(g.getAttr('wft')||d.wFt)/n, h=(g.getAttr('hft')||d.heightFt)-SKIRT_FT, band=!!(s.second && s.second.hex && PATTERN[s.pattern]) && (s.pattern==='split' || s.pattern==='band');
    const k=Math.max(1, Math.round(N/3)), spots=new Set([...Array(k)].map((_, q)=>Math.floor((q+0.5)*N/k)));
    const panes=band ? Array.from({ length:n }, ()=>[w, h*0.05]) : Array.from({ length:n }, (_, j)=>j).filter(j=>spots.has(before+j)).map(()=>[w*0.72, h*0.72]);
    if(!panes.length) return null;
    const framed=!band && !!(s.profile && s.profile.hex), sqft=panes.reduce((t,[a,b])=>t+a*b, 0), m=framed ? panes.reduce((t,[a,b])=>t+2*(a+b), 0)*0.3048 : 0;
    return { name:s.insert.name, code:s.insert.code, mirror:!!s.insert.mirror, n:panes.length, panes:panes.map(([a,b])=>[Math.round(a*304.8), Math.round(b*304.8)]),
      sqft:Math.round(sqft*100)/100, m:Math.round(m*100)/100, framed, per_sqft:r.per_sqft, frame_per_m:r.frame_per_m,
      cost:(window.HL_ROUND_COST || Math.round)(sqft*r.cost_per_sqft+m*r.frame_cost_per_m), price:Math.round(sqft*r.per_sqft+m*r.frame_per_m) };
  }
  function insertPrice(g){
    const x=insertsOf(g); g.setAttr('inserts', x);
    if(x) g.setAttr('price', (g.getAttr('price')||0)+x.price);
  }
  window.SC_INSERTS_OF = insertsOf;
  function fronts(G, def, fk, rec){
    const f=FINISHES[fk]; if(!f || !f.style || f.gone || !rec || !rec.node || !window.HL_shutterMat) return;
    const s=byId(f.style); if(!s) return; const room=roomOfS(s);
    if(room==='tv'){                                                                                 // glass display fronts take the insert's tint, their frames the profile
      if(s.insert && s.insert.hex) G.traverse(o=>{ if(o.isMesh && o.material && o.material.transparent){ const m=o.material.clone(); m.color.set(s.insert.hex).convertSRGBToLinear(); o.material=m; } });
      tintFrames(G, s);
      return;
    }
    if(room!=='wardrobe') return;
    tintFrames(G, s);
    if(f.role!=='shutter') return;                                                                   // a loft keeps its one shade
    // a filler beside the end doors of an 'outer' style takes their shade, and a filler is a board, never a mirror or glass:
    // where the doors are, it takes the second shade (else the loft's) as a solid board (PD, 16 Nov 2026, Eaton Park A2a:
    // with Mirror and Smoked Glass the fillers were drawn in the mirror's flat #d9d9d9, a white strip beside the grey doors)
    if(def.d2==='hlfill'){ const sh=s.shutter||{}, se=s.second||{}, opaque2=!!se.hex && !se.mirror, notBoard=x=>!!(x && (x.mirror || x.glass || /mirror|glass/.test(x.finish||'')));
      const r=s.pattern==='outer' && opaque2 ? 'second' : notBoard(sh) ? (opaque2 ? 'second' : (s.loft ? 'loft' : null)) : null;
      register(s); const k=r && key(s, r), m0=k && FINISHES[k] && window.HL_shutterMat ? HL_shutterMat(k, FINISHES[k]) : null;
      if(m0){ const m=m0.clone(); m.transparent=false; m.opacity=1; if('transmission' in m) m.transmission=0; m.depthWrite=true;
        G.traverse(o=>{ if(o.isMesh && o.material && !o.userData.skirting && !(o.material.metalness>0.5 && !o.material.map)) o.material=m; });
        if(s.pattern==='outer' || s.pattern==='blocks') return; } }
    const shut=HL_shutterMat(fk, f), parts=[]; G.updateMatrixWorld(true);
    G.traverse(o=>{ if(o.isMesh && o.material===shut && !o.userData.fillerSide) parts.push({ o, b:new THREE.Box3().setFromObject(o) }); });   // (a filler's closed side is not a front: js/hl_catalogue.js)
    if(!parts.length) return;
    // a filler is a plain front, not a door: no mirror, no insert, no end colour, only the split or band that runs along the
    // whole run (PD, 4 Nov 2026: a wall's filler took the style's insert, one in every three doors, and read as a panel)
    const fill=def.d2==='hlfill';
    const doors=parts.filter(p=>p.b.max.y-p.b.min.y>=DRAWER_FT).sort((a,b)=>a.b.min.x-b.b.min.x), drawers=parts.filter(p=>p.b.max.y-p.b.min.y<DRAWER_FT && !p.o.userData.skirting);
    if(f.mirror && !fill) doors.forEach(p=>{ p.o.material=mirrorMat(); });                           // mirror shutters
    if(s.accent && s.accent.hex!==(s.shutter||{}).hex){ const am=matFor(s, 'accent'); if(am) drawers.forEach(p=>{ p.o.material=am; }); }
    const g=rec.node, run=runOf(g, s.id), i=Math.max(0, run.indexOf(g));
    const before=run.slice(0, i).reduce((t,n)=>t+doorsOf(n), 0), N=run.reduce((t,n)=>t+(n===g ? doors.length : doorsOf(n)), 0);
    // a panel on a door's face: from y0 to y1 and x0 to x1 of it (fractions), just proud of it; a panel laid over another
    // (an insert on the second colour) a layer further out, never in the same plane (two in one plane flickered in
    // blocks, PD 18 Oct 2026)
    const over=(p, y0, y1, x0, x1, m, layer=0)=>{ const b=p.b, h=b.max.y-b.min.y, w=b.max.x-b.min.x, t=0.006;
      const o=new THREE.Mesh(new THREE.BoxGeometry(w*(x1-x0), h*(y1-y0), t), m);
      o.position.set(b.min.x+w*(x0+x1)/2, b.min.y+h*(y0+y1)/2, b.max.z+t/2+0.002+layer*0.008); o.castShadow=o.receiveShadow=true; G.add(o); };
    // a split or a band is at one height from the floor along the whole run, the doors and the fillers between them alike:
    // as fractions of the doors' height above their skirting (PD, 4 Nov 2026: a filler runs to the floor, so its band stood
    // 59 mm below the doors' and the line stepped at every filler)
    const all=new THREE.Box3().setFromObject(G), sk=doors.map(p=>p.b.min.y-all.min.y).filter(y=>y>0.05);
    if(sk.length) SKIRT_FT=Math.min(...sk);
    const base=all.min.y+SKIRT_FT, top=all.max.y, yAt=f=>base+(top-base)*f;
    const band=(p, f0, f1, m, layer)=>{ const h=p.b.max.y-p.b.min.y, y0=f0==null ? 0 : (yAt(f0)-p.b.min.y)/h, y1=(yAt(f1)-p.b.min.y)/h;
      if(Math.min(1, y1)-Math.max(0, y0)>0.002) over(p, Math.max(0, y0), Math.min(1, y1), 0, 1, m, layer); };
    const sec=s.second && s.second.hex && PATTERN[s.pattern] ? matFor(s, 'second') : null;
    if(sec){
      doors.forEach((p, j)=>{ const gi=before+j;
        if(s.pattern==='outer'){ if(N>=3 && (gi===0 || gi===N-1)) p.o.material=sec; }
        else if(s.pattern==='blocks'){ if(gi%2===1) p.o.material=sec; }
        else if(s.pattern==='band') band(p, 0.46, 0.6, sec);
        else if(s.pattern==='split') band(p, null, 0.42, sec); });
      if(s.pattern==='frame'){ const faces=new Set(parts.map(p=>p.o));
        G.traverse(o=>{ if(o.isMesh && !faces.has(o) && o.material && !o.material.transparent && !(o.material.metalness>0.5)) o.material=sec; }); }
    }
    if(s.insert && s.insert.hex){ const im=matFor(s, 'insert'), pm=profileMat(s); if(im){
      // a split or band style's insert is the band between its two colours, on every door ("ocean blue at the top, aqua
      // at the bottom, a white band between"); it read as a tall white mirror in one door of three (PD, 18 Oct 2026)
      if(sec && (s.pattern==='split' || s.pattern==='band')){ const at=s.pattern==='split' ? [0.42, 0.47] : [0.6, 0.65];
        doors.forEach(p=>band(p, at[0], at[1], im, 1)); }
      else if(!fill){                                                                                    // one insert in every three doors, in the middle ones
      const k=Math.max(1, Math.round(N/3)), spots=new Set([...Array(k)].map((_, q)=>Math.floor((q+0.5)*N/k)));
      doors.forEach((p, j)=>{ if(!spots.has(before+j)) return; over(p, 0.14, 0.86, 0.14, 0.86, im, 1);
        if(pm){ const h=p.b.max.y-p.b.min.y, w=p.b.max.x-p.b.min.x, ty=15/304.8/h, tx=15/304.8/w;          // its profile frame, 15 mm
          over(p, 0.14-ty, 0.14, 0.14-tx, 0.86+tx, pm, 2); over(p, 0.86, 0.86+ty, 0.14-tx, 0.86+tx, pm, 2); over(p, 0.14, 0.86, 0.14-tx, 0.14, pm, 2); over(p, 0.14, 0.86, 0.86, 0.86+tx, pm, 2); } }); } } }
  }
  const _b3=window.buildModule3D;
  if(typeof _b3==='function') window.buildModule3D=function(def, L, D, H, fk, grade, rec){
    const G=_b3.apply(this, arguments);
    try{ if(G && /^ks:/.test(fk||'')) fronts(G, def, fk, rec); }catch(e){ console.warn('[styles] 3D', e); }
    return G;
  };

  /* ---------------- pictures and the backsplash ---------------- */
  // a swatch: a kitchen's wall, counter and base as bands; a wardrobe's loft over three doors (its pattern, its insert);
  // a TV wall's panel, shelves and console (the panel, design chat, the options menu)
  function swatch(s, h){
    const c=r=>(s[shadeFor(s, r)]||{}).hex || '#e8e6e1', room=roomOfS(s);
    const wrap=(css, inner)=>`<span class="ks-sw" style="display:grid;${css};height:${h||'100%'};width:100%;border-radius:7px;overflow:hidden;box-shadow:inset 0 0 0 1px rgba(0,0,0,.08)">${inner}</span>`;
    if(room==='wardrobe'){ const two=s.second && s.second.hex && PATTERN[s.pattern] ? s.second.hex : c('shutter'), ends=['outer','blocks','frame'].includes(s.pattern) ? two : c('shutter');
      return wrap('grid-template-rows:0.7fr 3fr;grid-template-columns:1fr 1fr 1fr', `<span style="grid-column:1/-1;background:${c('loft')}"></span>`
        + `<span style="background:${ends}"></span><span style="background:${(s.insert||{}).hex || (s.pattern==='band'||s.pattern==='split' ? two : c('shutter'))}"></span><span style="background:${ends}"></span>`); }
    if(room==='tv') return wrap('grid-template-rows:2fr 0.5fr 1.6fr', `<span style="background:${c('wall')}"></span><span style="background:${c('accent')}"></span><span style="background:${c('base')}"></span>`);
    return wrap('grid-template-rows:2fr 0.5fr 3fr', `<span style="background:${c('wall')}"></span><span style="background:${(s.counter||{}).hex||'#d3cfc6'}"></span><span style="background:${c('base')}"></span>`);
  }
  // a backsplash, read from its words: tile, subway, hexagon, brick, patterned, glass, marble; the colour named in it
  const _splash={};
  // the five kitchen styles' backsplashes (js/kitchen_build.js, 11 Dec 2026), by the words SKU Creator's style names them in:
  // each drawn as the tile dado of that kind, to its true size; band, panel and overHood the parts js/kitchen_build.js draws
  // on it (the printed band, the patterned panel behind the hob, the splash carried up over the hood)
  const SPLASH_LOOK=[
    [/brown large[- ]format/, { kind:'slab', col:'#86654c', veins:1 }],   // V3's house kitchen (PD, 15 Dec 2026: a darker brown, larger tiles)
    [/finger til/, { kind:'kitkat', col:'#cbbfae', overHood:true }],
    [/encaustic/, { kind:'encaustic', col:'#2f4f6b', ground:'#efe6d2', overHood:true }],
    [/veined quartz slab/, { kind:'slab', col:'#e6dfd2', overHood:true }],
    [/quartz slab/, { kind:'slab', col:'#d8d2c6', veins:2, overHood:true }],
    [/square tiles?.*band/, { kind:'square', col:'#e4d6bb', band:'#8a2a24', panel:'ks_burnt_umber', overHood:true }],
  ];
  function splashMat(text){
    text=String(text||'').toLowerCase(); if(_splash[text]) return _splash[text];
    const look=SPLASH_LOOK.find(([re])=>re.test(text)); if(look) return (_splash[text]=dadoMat(null, null, look[1]));
    const col=/black/.test(text) ? '#232120' : /grey|gray/.test(text) ? '#8d9399' : /blue/.test(text) ? '#3d5f8f' : /beige/.test(text) ? '#d8c8aa' : /cream/.test(text) ? '#efe6d2' : /pastel/.test(text) ? '#e8d2cc' : '#f3f2ee';
    const glass=/glass/.test(text), marble=/marble/.test(text), pattern=/pattern/.test(text);
    const t=_canvasTex('splash:'+text, (x,S)=>{
      x.fillStyle=col; x.fillRect(0,0,S,S);
      if(marble){ for(let i=0;i<14;i++){ x.strokeStyle=`rgba(255,255,255,${0.08+Math.random()*0.12})`; x.lineWidth=0.6+Math.random()*1.4; x.beginPath(); let y=Math.random()*S; x.moveTo(0,y); for(let xx=0;xx<=S;xx+=16){ y+=(Math.random()-0.5)*14; x.lineTo(xx,y); } x.stroke(); } return; }
      if(glass) return;
      const line=col==='#f3f2ee'||col==='#efe6d2' ? 'rgba(150,145,135,0.55)' : 'rgba(255,255,255,0.45)';
      x.strokeStyle=line; x.lineWidth=2;
      if(/subway|brick/.test(text)){ const h=S/8, w=S/4; for(let r=0;r<8;r++){ x.beginPath(); x.moveTo(0,r*h); x.lineTo(S,r*h); x.stroke(); for(let k=0;k<5;k++){ const xx=k*w+(r%2 ? w/2 : 0); x.beginPath(); x.moveTo(xx,r*h); x.lineTo(xx,(r+1)*h); x.stroke(); } } return; }
      if(/hexagon/.test(text)){ const r=S/8; for(let j=-1;j<10;j++) for(let i=-1;i<6;i++){ const cx=i*r*3+(j%2 ? r*1.5 : 0), cy=j*r*0.87; x.beginPath(); for(let k=0;k<7;k++){ const a=Math.PI/3*k; x.lineTo(cx+r*Math.cos(a), cy+r*Math.sin(a)); } x.stroke(); } return; }
      const n=pattern ? 4 : 6, w=S/n; for(let i=0;i<=n;i++){ x.beginPath(); x.moveTo(i*w,0); x.lineTo(i*w,S); x.stroke(); x.beginPath(); x.moveTo(0,i*w); x.lineTo(S,i*w); x.stroke(); }
      if(pattern){ x.fillStyle=col==='#3d5f8f' ? 'rgba(255,255,255,0.75)' : 'rgba(60,80,120,0.55)'; for(let i=0;i<n;i++) for(let j=0;j<n;j++){ const cx=i*w+w/2, cy=j*w+w/2;
        x.beginPath(); for(let k=0;k<8;k++){ const a=Math.PI/4*k, rr=k%2 ? w*0.16 : w*0.38; x.lineTo(cx+rr*Math.cos(a), cy+rr*Math.sin(a)); } x.closePath(); x.fill(); } }
    });
    const m=new THREE.MeshStandardMaterial({ map:t, roughness:glass ? 0.08 : marble ? 0.2 : 0.35, metalness:0 }); m.envMapIntensity=glass ? 1 : 0.6;
    m.userData.tile=glass||marble ? 0 : /subway|brick/.test(text) ? 1.2 : 1.6;               // ft a texture repeat covers
    return (_splash[text]=m);
  }

  // a kitchen's tile dado where its style names no backsplash (PD, 15 Nov 2026: "add a tile dado specifically between where
  // the kitchen base unit ends and where the wall cabinet at the bottom starts"; his pick: matched to the home's theme, not
  // priced): a glazed subway tile in a pale shade of the kitchen's wall-unit colour, its grout a touch darker
  const _dado={};
  // the kitchen's tile dado (PD, 22 Nov 2026: "can we get some better, more relevant tile dado colours, sizes, and patterns?"):
  // a design to each kitchen style, as Indian kitchens are tiled now, each drawn to its true tile size and seamless (tileX,
  // tileY: the feet one drawing covers); else a long subway in a deeper tint of the wall units, never near white. Drawn, not
  // priced: no dado tile is in the catalogue yet
  const DADO_BY_STYLE={
    ks_dark_phoenix:{ kind:'kitkat', col:'#cbbfae' },              // Japandi: greige finger tiles, matt
    ks_green_meadow:{ kind:'zellige', col:'#8fa58a' },             // sage and cane: sage zellige
    ks_moody_modish:{ kind:'slab', col:'#ece6dc' },                // luxe: a light marble slab, 600 x 1200
    ks_rustic_beige:{ kind:'hex', col:'#b9694a' },                 // terracotta: terracotta hexagons, matt
    ks_bumble_bee:{ kind:'zellige', col:'#d4a23c' },               // retro: mustard zellige
    ks_burnt_umber:{ kind:'encaustic', col:'#2f4f6b', ground:'#efe6d2' },   // heritage: blue and cream encaustic
    ks_classic_blue:{ kind:'stack', col:'#9fb8c9' },               // coastal: soft blue long subway, stacked
    ks_moody_citrus:{ kind:'subway', col:'#3d3f42', grout:'#bfbab0' },      // industrial: charcoal subway, light grout
    // the five kitchen styles (js/kitchen_build.js), as SKU Creator will send them once approved
    ks_japandi_indian:{ kind:'kitkat', col:'#cbbfae', overHood:true }, ks_indian_classic:{ kind:'encaustic', col:'#2f4f6b', ground:'#efe6d2', overHood:true },
    ks_modern_indian:{ kind:'slab', col:'#e6dfd2', overHood:true }, ks_minimal_indian:{ kind:'slab', col:'#d8d2c6', veins:2, overHood:true },
    ks_simple_indian:{ kind:'square', col:'#e4d6bb', band:'#8a2a24', panel:'ks_burnt_umber', overHood:true },
  };
  const _rgb=h=>{ const n=parseInt(h.slice(1), 16); return [n>>16&255, n>>8&255, n&255]; }, _hex=a=>'#'+a.map(c=>Math.max(0, Math.min(255, Math.round(c))).toString(16).padStart(2, '0')).join('');
  const _tone=(h, k)=>_hex(_rgb(h).map(c=>k>=0 ? c+(255-c)*k : c*(1+k)));
  function dadoCanvas(W, H, draw){ const c=document.createElement('canvas'); c.width=W; c.height=H; const x=c.getContext('2d'); let seed=11; const rnd=()=>{ seed=(seed*16807)%2147483647; return seed/2147483647; }; draw(x, W, H, rnd);
    const t=new THREE.CanvasTexture(c); t.wrapS=t.wrapT=THREE.RepeatWrapping; t.anisotropy=8; if('colorSpace' in t) t.colorSpace=THREE.SRGBColorSpace; else if('encoding' in t) t.encoding=THREE.sRGBEncoding; return t; }
  const MMF=1/304.8;
  function dadoMat(hex, styleId, own){
    const base=/^#[0-9a-f]{6}$/i.test(hex||'') ? hex.toLowerCase() : '#c8bfb1';
    const d=own || DADO_BY_STYLE[styleId] || { kind:'stack', col:_tone(base, 0.35) }, k=`${d.kind}|${d.col}|${d.ground||''}|${d.grout||''}|${d.veins!=null ? d.veins : ''}|${d.band||''}|${d.panel||''}|${d.overHood ? 1 : ''}`; if(_dado[k]) return _dado[k];
    const col=d.col, grout=d.grout || _tone(col, -0.28), PX=2;   // 2 px to a mm
    let tex, tx, ty, rough=0.35, env=0.6;
    const tileRect=(x, X, Y, w, h, c, rnd, gl)=>{ x.fillStyle=_tone(c, (rnd()-0.5)*0.12); x.fillRect(X, Y, w, h);
      if(gl){ const g=x.createLinearGradient(X, Y, X+w, Y+h); g.addColorStop(0, 'rgba(255,255,255,0.16)'); g.addColorStop(0.5, 'rgba(255,255,255,0)'); g.addColorStop(1, 'rgba(0,0,0,0.06)'); x.fillStyle=g; x.fillRect(X, Y, w, h); } };
    if(d.kind==='kitkat'){ const fw=20*PX, fh=100*PX, n=10, W=fw*n, H=fh*2; tx=W/PX*MMF; ty=H/PX*MMF; rough=0.6;
      tex=dadoCanvas(W, H, (x, W, H, rnd)=>{ x.fillStyle=grout; x.fillRect(0, 0, W, H); for(let r=0;r<2;r++) for(let i=0;i<n;i++) tileRect(x, i*fw+1.5, r*fh+1.5, fw-3, fh-3, col, rnd, false); }); }
    else if(d.kind==='zellige'){ const s0=100*PX, n=4, W=s0*n; tx=ty=W/PX*MMF; rough=0.18; env=0.9;
      tex=dadoCanvas(W, W, (x, W, H, rnd)=>{ x.fillStyle=grout; x.fillRect(0, 0, W, W);
        for(let r=0;r<n;r++) for(let i=0;i<n;i++){ const X=i*s0+2, Y=r*s0+2, w=s0-4, c=_tone(col, (rnd()-0.5)*0.22); x.fillStyle=c; x.fillRect(X, Y, w, w);
          for(let k=0;k<5;k++){ const g=x.createRadialGradient(X+rnd()*w, Y+rnd()*w, 0, X+w/2, Y+w/2, w*0.8); g.addColorStop(0, `rgba(255,255,255,${(0.08+rnd()*0.12).toFixed(2)})`); g.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle=g; x.fillRect(X, Y, w, w); }
          x.strokeStyle='rgba(0,0,0,0.08)'; x.lineWidth=2; x.strokeRect(X+1, Y+1, w-2, w-2); } }); }
    else if(d.kind==='slab'){ const W=600*PX/2, H=1200*PX/2; tx=600*MMF; ty=1200*MMF; rough=0.15; env=0.8;   // (1 px to a mm here: a slab is large)
      tex=dadoCanvas(W, H, (x, W, H, rnd)=>{ x.fillStyle=col; x.fillRect(0, 0, W, H); const vein=_tone(col, -0.45);
        for(let v=0;v<(d.veins!=null ? d.veins : 6);v++){ let px=rnd()*W, py=-10, ang=Math.PI/2+(rnd()-0.5)*0.8; const w0=0.6+rnd()*1.6, a0=0.18+rnd()*0.3; x.lineCap='round';
          for(let s2=0;s2<120 && py<H+10;s2++){ const nx=px+Math.cos(ang)*12, ny=py+Math.sin(ang)*12; ang+=(rnd()-0.5)*0.3; x.strokeStyle=`rgba(${_rgb(vein).join(',')},${a0.toFixed(2)})`; x.lineWidth=w0;
            for(const ox of [-W, 0, W]){ x.beginPath(); x.moveTo(px+ox, py); x.lineTo(nx+ox, ny); x.stroke(); } px=nx; py=ny; } }
        x.strokeStyle='rgba(0,0,0,0.12)'; x.lineWidth=1; x.strokeRect(0.5, 0.5, W-1, H-1); }); }
    else if(d.kind==='hex'){ const r=58*PX, hw=Math.sqrt(3)*r, W=Math.round(hw*2), H=Math.round(r*3); tx=W/PX*MMF; ty=H/PX*MMF; rough=0.7;
      tex=dadoCanvas(W, H, (x, W, H, rnd)=>{ x.fillStyle=grout; x.fillRect(0, 0, W, H);
        const hex=(cx, cy)=>{ x.beginPath(); for(let k=0;k<6;k++){ const a=Math.PI/6+k*Math.PI/3, rr=r-2.5; x.lineTo(cx+rr*Math.cos(a), cy+rr*Math.sin(a)); } x.closePath(); x.fillStyle=_tone(col, (rnd()-0.5)*0.14); x.fill(); };
        for(let row=-1;row<=3;row++) for(let i=-1;i<=3;i++){ const cx=i*hw+(row%2 ? hw/2 : 0), cy=row*1.5*r; hex(cx, cy); } }); }
    else if(d.kind==='encaustic'){ const s0=200*PX, W=s0*2; tx=ty=W/PX*MMF; rough=0.65;
      tex=dadoCanvas(W, W, (x, W, H, rnd)=>{ for(let r=0;r<2;r++) for(let i=0;i<2;i++){ const X=i*s0, Y=r*s0, c=s0/2; x.fillStyle=d.ground; x.fillRect(X, Y, s0, s0);
          x.fillStyle=col; [[c, 0], [s0, c], [c, s0], [0, c]].forEach(([u, v])=>{ x.beginPath(); x.arc(X+u, Y+v, s0*0.28, 0, Math.PI*2); x.fill(); });
          x.fillStyle=d.ground; x.beginPath(); x.arc(X+c, Y+c, s0*0.22, 0, Math.PI*2); x.fill(); x.fillStyle=col; x.beginPath(); x.arc(X+c, Y+c, s0*0.09, 0, Math.PI*2); x.fill();
          x.strokeStyle=_tone(d.ground, -0.2); x.lineWidth=2; x.strokeRect(X+1, Y+1, s0-2, s0-2); } }); }
    else if(d.kind==='subway'){ const w=150*PX, h=75*PX, W=w*2, H=h*4; tx=W/PX*MMF; ty=H/PX*MMF; rough=0.22; env=0.8;
      tex=dadoCanvas(W, H, (x, W, H, rnd)=>{ x.fillStyle=grout; x.fillRect(0, 0, W, H); for(let r=0;r<4;r++) for(let i=-1;i<2;i++) tileRect(x, i*w+(r%2 ? w/2 : 0)+2, r*h+2, w-4, h-4, col, rnd, true); }); }
    else if(d.kind==='square'){ const s0=300, W=s0*2; tx=ty=W*MMF; rough=0.16; env=0.7;   // glazed 300 mm squares, two by two (1 px to a mm)
      tex=dadoCanvas(W, W, (x, W, H, rnd)=>{ x.fillStyle=grout; x.fillRect(0, 0, W, W); for(let r=0;r<2;r++) for(let i=0;i<2;i++) tileRect(x, i*s0+1.5, r*s0+1.5, s0-3, s0-3, col, rnd, true); }); }
    else { const w=75*PX, h=300*PX, n=6, W=w*n, H=h; tx=W/PX*MMF; ty=H/PX*MMF; rough=0.25; env=0.75;   // stack: long tiles upright in straight columns
      tex=dadoCanvas(W, H, (x, W, H, rnd)=>{ x.fillStyle=grout; x.fillRect(0, 0, W, H); for(let i=0;i<n;i++) tileRect(x, i*w+2, 2, w-4, h-4, col, rnd, true); }); }
    const m=new THREE.MeshStandardMaterial({ map:tex, roughness:rough, metalness:0 }); m.envMapIntensity=env; m.userData.tile=tx; m.userData.tileX=tx; m.userData.tileY=ty; m.userData.dado=true;
    if(d.band){ m.userData.band=d.band; m.userData.ground=d.col; } if(d.panel) m.userData.panel=d.panel; if(d.overHood) m.userData.overHood=true;   // drawn by js/kitchen_build.js
    return (_dado[k]=m);
  }

  /* ---------------- the designer's panel (internal): the style, its source, codes to confirm, a ballpark price ---------------- */
  const inr=n=>'₹'+Math.round(n).toLocaleString('en-IN');
  const _rp=window.renderProps;
  if(typeof _rp==='function') window.renderProps=function(){ const r=_rp.apply(this, arguments); try{ panel(); }catch(e){ console.warn('[styles] panel', e); } return r; };
  function panel(){
    const g=(typeof selected!=='undefined') ? selected : null, el=document.getElementById('prop'); if(!g || !el || !g.getAttr || !g.getAttr('isModular')) return;
    const f=FINISHES[g.getAttr('finish')]; if(!f || !f.style) return;
    const s=byId(f.style), room=s ? roomOfS(s) : (f.styleRoom || 'kitchen'), bp=g.getAttr('ballpark');
    const label=(ROLE_LABEL[room]||{})[f.role] || (f.role ? f.role[0].toUpperCase()+f.role.slice(1) : '');
    const box=document.createElement('div'); box.className='ks-int';
    box.style.cssText='margin:8px 0;padding:8px 10px;border-radius:9px;background:#FAF9F5;border:1px solid #eceae4;font-size:11.5px;line-height:1.45;color:#33363d';
    box.innerHTML=`<b style="color:#284180">${ROOM_NAME[room]} style: ${esc(s ? s.name : 'no longer in the catalogue')}</b>${s && s.source && s.source.ref ? ` · homelane.com ${esc(s.source.ref)}` : ''}<br>`
      + `${esc(label)}: ${esc(f.n)}${f.code ? ` (${esc(f.code)})` : ''}${f.pending ? ' · <span style="color:#8a5a00;font-weight:700">code to confirm in SKU Creator</span>' : ''}`
      + (s && room==='wardrobe' && f.role==='shutter' && s.insert ? `<br>Insert: ${esc(s.insert.name)}, in a middle door of every three` : '')
      + (s && room!=='kitchen' && s.profile ? `<br>Profile and frame: ${esc(s.profile.name)} (the aluminium frames and the insert's frame; handles keep their own finish)` : '')
      + (s && room==='tv' && s.insert && /glass|Glass/.test(g.getAttr('label')||'') ? `<br>Glass: ${esc(s.insert.name)}` : '')
      + (bp ? `<br><span style="color:#8a5a00;font-weight:700">Ballpark, market sources:</span> ${inr(bp.rft.typical)} a running ft (${inr(bp.rft.low)} to ${inr(bp.rft.high)})${bp.sqft ? `; backsplash ${bp.area} sq ft at ${inr(bp.sqft.typical)}/sq ft` : ''}. Not a rate card price.` : '')
      + (f.role==='counter' && f.stone!=='marble' ? '<br>Priced at the counter rate.' : '');
    const del=el.querySelector('.btn.danger'); if(del) el.insertBefore(box, del); else el.appendChild(box);
  }
  // the places a style names, for lists (the finder, design chat)
  const places=s=>(ROLES[roomOfS(s)]||[]).filter(r=>s[r]).map(r=>({ role:r, label:ROLE_LABEL[roomOfS(s)][r], shade:s[r] }));

  window.SCStyles={ setStone, stoneKey, picks, list, offered, all:()=>list('all'), get:byId, isWhite, apply, current, rank, forBrief, follow, mend, reapply, roleOf:kitchenRole, roleIn, roomOf:roomOfS, places,
    ROOM_NAME, PATTERN, swatch, splashMat, dadoMat, register, registerAll, ensure, key, shadeFor, splashArea };
  registerAll();
  if(window.HL_READY) Promise.resolve(window.HL_READY).then(registerAll).catch(()=>{});
  document.addEventListener('sc:catalogue', registerAll);
})();
