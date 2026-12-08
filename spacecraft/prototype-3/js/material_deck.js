/* ===================== SpaceCraft Canvas: the material deck =====================
   PD, 7 Nov 2026: "a very interactive material deck that allows the designer to show every detail to the customer in a
   nice, easy way ... the rendered snapshot of each room, followed by the 2D drawing, along with actual images of the
   material swatches, the handle choice swatches ... room by room so that there is no ambiguity about what the customer
   gets." Then: "an interactive HTML screen which basically pops up different pages and shows different details", with
   real images of the handles, shades, hinges, channels and accessories from SKU Creator's catalogue: "imagine that we
   have a DB of those, and we are essentially putting out the material deck from there."
   Then (PD, 7 Nov): "still looking clunky. Make it feel very seamless ... the customer to understand what is going in
   their home with the least effort ... place the render and the 2D image pretty much in the same frame, and that can be
   interchangeable." One screen a room, made from the design on the canvas, so the deck, the quotation and the 2D drawings
   say the same (the locked version when there is one; else it says it is a draft):
     - the home first (its picture, its rooms, everything in it), then each room along the bottom: its frame, where the 3D
       view (js/view3d.js captureQuoteRenders), the plan and each wall with units (the PM's drawing set,
       js/drawings_export.js SCDrawings.extract) swap in place, beside a rail of everything the room is made of; in the
       customer's view a tick on each room and the agreement last;
     - every finish, handle, fitting, board and edge shown with its real picture from SKU Creator's image library
       (HL_CATALOGUE.media: HomeLane's own, else the maker's; a unit's fittings by make and model, item.fittings), else
       the catalogue's finish image, else its colour. Tap one: its units light up in the frame (turning to the drawing that
       has them) and its picture, maker and where it is open at the top of the rail. Tap a unit: what it is made of.
   Two views: the designer's (presenting, with codes, part numbers and whose picture it is) and the customer's (phone
   width, no codes, a tick on each room and "I agree" at the end, which the customer's app records). Download keeps it
   as one file, its pictures inside. Customer-facing: no prices, costs or prototype notes. Loaded after drawings_export.js. */
(function(){
  const esc=s=>String(s==null?'':s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
  const C=()=>window.HL_CATALOGUE || {};
  const defOf=g=>MODULES[g.getAttr('modType')] || {};
  const hlOf=g=>defOf(g).hl || {};
  const uniq=a=>[...new Set(a.filter(Boolean))];
  const list=a=>a.length<=1 ? (a[0]||'') : a.slice(0, -1).join(', ')+' and '+a[a.length-1];
  const cap=s=>s ? String(s)[0].toUpperCase()+String(s).slice(1) : '';

  /* ---------------- real pictures: SKU Creator's image library ---------------- */
  // HL_CATALOGUE.media: a picture of each shade, handle, fitting (by make and part number), board and edge, with whose
  // it is (HomeLane's own documents, the maker's site, HomeLane Store) and how close it is to the thing itself; a
  // catalogue input says the rate key it is priced on, so a unit's BOM line finds its picture
  const MEDIA=()=>C().media || {};
  let rateIdx=null, rateFor=null;
  const byRate=rate=>{ const m=MEDIA(); if(rateFor!==m){ rateIdx=new Map(); Object.entries(m).forEach(([ref, x])=>{ if(x.rate && !rateIdx.has(x.rate)) rateIdx.set(x.rate, ref); }); rateFor=m; }
    return rate ? rateIdx.get(rate) : null; };
  const pic=ref=>{ const x=ref && MEDIA()[ref]; return x ? { ref, src:x.src, title:x.title, source:x.source, match:x.match, make:x.make } : null; };
  const picRate=rate=>pic(byRate(rate));
  // a shade's picture: the library's, else HomeLane's finish image the catalogue already sends (its texture)
  // (a style's colour mapped to a Core Finish Sheet shade carries that shade's HomeLane code: its picture is the sheet shade's)
  const sheetOf=hl=>hl ? (C().finish_library||[]).find(f=>f.hl_code===hl) || null : null;
  // a real picture always before a drawn swatch (SKU Creator draws one only where it has none): the style's own, the sheet
  // shade's, then its texture, and only then a drawn one
  const shadeImg=(code, tex, hl, fk)=>{ const L=sheetOf(hl), all=[code && pic('shade:'+code), L && pic('shade:'+L.code), !code && fk && pic('finish:palette-'+fk)].filter(Boolean);
    const real=all.find(p=>p.source!=='drawn'), drawn=all.find(p=>p.source==='drawn'); tex=tex || (L && L.tex);
    const p=real || (!tex && drawn);
    return p ? { img:p.src, credit:p } : tex ? { img:tex, credit:{ source:'homelane', match:'exact', title:'' } } : { img:null, credit:null }; };
  const boardPic=b=>pic(`board:${b}.18`) || pic(Object.keys(MEDIA()).find(r=>r.startsWith(`board:${b}.`)));

  /* ---------------- what each room is made of ---------------- */
  const PLACE={ base:'Base units', wall:'Wall units', loft:'Lofts', tall:'Tall units', accent:'Drawers and accents', counter:'Counter',
    shutter:'Shutters', second:'Second colour', insert:'Insert panels', profile:'Profiles' };
  const WORD={ laminate:'Laminate', 'high-gloss':'High gloss', acrylic:'Acrylic', pu:'PU paint', membrane:'Membrane', veneer:'Veneer',
    glass:'Glass', mirror:'Mirror', metallic:'Metallic laminate', prelam:'Pre-laminate', stone:'Stone' };
  // where a unit is, in words the customer uses: its kind of unit
  const placeOf=g=>{ const h=hlOf(g), r=h.role||'', grp=h.group||'';
    if(/^loft|Loft$/.test(r)) return 'Lofts'; if(/hlslab|counter/i.test(defOf(g).d2+' '+r)) return 'Counter';
    if(grp==='Wall') return 'Wall units'; if(grp==='Tall') return 'Tall units'; if(grp==='Base') return 'Base units'; if(/Filler/.test(r)) return 'Fillers';
    return grp || 'Units'; };
  const finishWord=F=>F.stone ? (F.stone[0].toUpperCase()+F.stone.slice(1)) : F.mirror ? 'Mirror' : F.glass ? 'Glass' : WORD[F.fcode] || (F.fcode ? F.fcode[0].toUpperCase()+F.fcode.slice(1) : '');
  const styleOf=F=>{ if(!F || !F.style) return null; const c=C(); return [].concat(c.kitchen_styles||[], c.wardrobe_styles||[], c.tv_styles||[]).find(s=>s.id===F.style) || null; };
  const libShade=code=>(C().finish_library||[]).find(f=>f.code===code) || null;

  function finishesOf(R, nodeOf){
    const by=new Map();
    R.units.forEach(u=>{ if(u.kind==='appliance' || !u.fk || u.fk==='asis' || /^fab:/.test(u.fk) || u.d2==='hlcurtain') return; const g=nodeOf(u), F=FINISHES[u.fk]; if(!F || !g) return;
      // one card for one look: the same shade on the base, wall and tall units of a kitchen is one finish, in all those places
      const k=[F.n, F.col, F.tex].join('|'), e=by.get(k) || Object.assign({ key:k, group:'finish', name:F.n, kind:finishWord(F), hex:F.col || null, gloss:!!F.gloss, wood:!!F.wood,
        mirror:!!F.mirror, glass:!!F.glass, stone:F.stone || null, code:F.hl || F.code || null, places:[], tags:[] }, shadeImg(F.lib || F.code, F.tex, F.hl, u.fk));
      e.places.push(F.role && PLACE[F.role] ? PLACE[F.role] : placeOf(g)); e.tags.push(u.tag); by.set(k, e); });
    const out=[...by.values()].map(e=>Object.assign(e, { places:uniq(e.places), tags:uniq(e.tags) }));
    // a wardrobe style's second colour, its insert panels and profile: on the same doors, shown as finishes of their own
    const seen=new Set();
    R.units.forEach(u=>{ const F=FINISHES[u.fk]; const s=styleOf(F); if(!s || F.role!=='shutter' || seen.has(s.id)) return; seen.add(s.id);
      const tags=R.units.filter(v=>v.fk===u.fk).map(v=>v.tag), PAT={ outer:'the doors at both ends', band:'a band across the doors', split:'the lower part of the doors', blocks:'every other door', frame:'the frame round the doors' };
      const add=(c, place, extra)=>{ if(!c || !c.hex) return; const L=libShade(c.code);
        out.push(Object.assign({ key:'ks2:'+s.id+':'+place, group:'finish', name:c.name, kind:c.mirror ? 'Mirror' : c.glass ? 'Glass' : WORD[c.finish] || c.finish || '', hex:c.hex,
          gloss:!!c.gloss, mirror:!!c.mirror, glass:!!c.glass, code:c.hl_code || null, places:[place], tags }, shadeImg(c.code, c.tex || (L && L.tex), c.hl_code), extra||{})); };
      if(s.second && s.pattern && s.pattern!=='plain') add(s.second, 'Second colour, on '+(PAT[s.pattern]||'the doors'));
      if(s.insert){ const ins=R.units.filter(v=>v.fk===u.fk).map(v=>({ v, x:nodeOf(v) && nodeOf(v).getAttr('inserts') })).filter(o=>o.x);
        const gp=s.insert.mirror ? pic('glass:mirror') : pic('glass:glass-lacquered');
        add(s.insert, ins.length ? `Insert panels, ${ins.reduce((t,o)=>t+o.x.n, 0)} in all` : 'Insert panels', Object.assign(ins.length ? { tags:ins.map(o=>o.v.tag) } : {}, !s.insert.tex && gp ? { img:gp.src, credit:gp } : {})); }
      if(s.profile){ const pp=pic('hardware:alu-profile-m') || pic('profile:alu-frame'); add(s.profile, 'Profiles and frames', pp ? { img:pp.src, credit:pp, fit:'contain' } : null); }
    });
    return out;
  }
  // inside the units: the inside shade, the boards the carcass and fronts are made of, and the edge band, as SKU Creator
  // sends them and the grade makes them
  function insideOf(R, nodeOf){
    const by=new Map(), add=(k, o, tag)=>{ const e=by.get(k) || Object.assign({ group:'inside', tags:[] }, o); e.tags.push(tag); by.set(k, e); };
    R.units.forEach(u=>{ if(u.kind!=='unit') return; const g=nodeOf(u); if(!g) return; const h=hlOf(g), sh=libShade((h.shade_codes||{}).carcass);
      const spec=window.hlSpecOf ? hlSpecOf(defOf(g), g.getAttr('grade'), g.getAttr('brands'), g.getAttr('finish')) : null;
      if(sh) add('sh:'+sh.code, Object.assign({ name:sh.name, kind:`${WORD[sh.finish]||sh.finish_name||'Finish'}, inside`, hex:sh.hex, code:sh.hl_code,
        note:'Inside every unit: the carcass, its shelves and the back of each door.' }, shadeImg(sh.code, sh.tex)), u.tag);
      const board=(b, label, where)=>{ if(!b) return; const p=boardPic(b);
        // a drawn board is a cut sample that fills its frame, held at the bottom so its edge shows; a maker's photo is shown whole
        add(`bd:${where}:${b}`, { name:label || b, kind:`Board, ${where}`, fit:p && p.source==='drawn' ? 'sample' : 'contain', img:p && p.src, credit:p,
          note:where==='the carcass' ? 'The board the units are built from: sides, top, base and shelves.' : 'The board under the finish of the doors and drawer fronts.' }, u.tag); };
      if(spec){ board(spec.board, spec.boardLabel || spec.boardName, 'the carcass'); if(spec.frontBoard && spec.frontBoard!==spec.board) board(spec.frontBoard, spec.frontBoardLabel, 'the fronts'); }
      const eb=(h.bom||[]).find(l=>l[0]==='Edge band' && /2 x/.test(l[1])) || (h.bom||[]).find(l=>l[0]==='Edge band');
      if(eb){ const p=picRate(eb[4]); add('eb', { name:'PVC edge band', kind:'Edges', fit:'contain', img:p && p.src, credit:p,
        note:'Every edge sealed with a PVC band in the colour of its face: 2 mm on the fronts, 0.8 mm inside.' }, u.tag); }
    });
    return [...by.values()].map(e=>Object.assign(e, { tags:uniq(e.tags) }));
  }
  // handles: a handleless (Gola) unit's profile, a push-to-open front, else the handle its catalogue unit is built with
  function handlesOf(R, nodeOf){
    const by=new Map(), add=(k, o, tag)=>{ const e=by.get(k) || Object.assign({ group:'handle', tags:[] }, o); e.tags.push(tag); by.set(k, e); };
    R.units.forEach(u=>{ if(u.kind!=='unit') return; const g=nodeOf(u); if(!g) return; const s=styleOf(FINISHES[u.fk]), metal=(s && s.profile && s.profile.hex) || '#b9bcc0';
      if(u.front.handleless){ const p=picRate('hardware.gola_m') || pic('profile:gola-m');
        return add('gola', { type:'gola', name:'Handleless', kind:'Gola profile', note:'An aluminium channel along the top of each front: you pull the door by its edge.', metal, img:p && p.src, credit:p, fit:'contain' }, u.tag); }
      if(u.front.push) return add('push', { type:'push', name:'Push to open', kind:'No handle', note:'A press on the front opens it.', metal }, u.tag);
      (hlOf(g).bom||[]).filter(l=>l[0]==='Hardware' && /handle|knob/i.test(l[1])).forEach(l=>{ const knob=/knob/i.test(l[1]), mm=(l[1].match(/(\d+)\s*mm/)||[])[1], p=picRate(l[4]);
        add(l[1], { type:knob ? 'knob' : 'bar', name:(knob ? 'Round knob' : 'Bar handle')+(mm ? `, ${/up to/i.test(l[1]) ? 'up to ' : ''}${mm} mm` : ''), kind:knob ? 'Knob' : 'Handle',
          maker:p && p.match==='exact' ? p.make : null, note:p && p.title && p.match==='exact' ? p.title : '', metal, img:p && p.src, credit:p, fit:'contain' }, u.tag); });
    });
    return [...by.values()].map(e=>Object.assign(e, { tags:uniq(e.tags) }));
  }
  // the fittings that open and close: each unit's hinges, drawer systems, runners and lift-ups by make and model where
  // SKU Creator names them (item.fittings), else as the unit is priced (its BOM); pull-outs, baskets and sliding gear
  const FIT_RATE=[[/hinge/i, 'hardware.hinge'], [/runner|drawer/i, 'hardware.drawer_runner'], [/lift/i, 'hardware.lift_up']];
  // a model as the module library writes it ("ONSYS 25MM SOFTCLOSE 0 CRANK HINGE-90+MOUNTING PLATE"), in plain words
  const tidy=s=>{ let t=String(s||'').trim(); if(t===t.toUpperCase()) t=t.toLowerCase().replace(/^\w/, c=>c.toUpperCase());
    return t.replace(/\s+-\s+/g, ', ').replace(/-(\d)/g, ' $1').replace(/\bkgs\b/gi, 'kg').replace(/(\d)\s*(mm|kg)\b/gi, (m, d, u)=>`${d} ${u.toLowerCase()}`)
      .replace(/\bsoft\s?close\b/gi, 'soft-close').replace(/\+/g, ' and ').replace(/\s+/g, ' ').trim(); };
  const lineKind=t=>/hinge/i.test(t) ? 'Hinge' : /runner|channel/i.test(t) ? 'Drawer runner' : /drawer|tandem/i.test(t) ? 'Drawer system' : /lift/i.test(t) ? 'Lift-up'
    : /sliding|track/i.test(t) ? 'Sliding fitting' : /basket|pull.?out/i.test(t) ? 'Pull-out' : 'Fitting';
  function hardwareOf(R, nodeOf){
    const by=new Map(), KEEP=/hinge|drawer|runner|channel|tandem|lift|pull.?out|basket|damper|sliding|track/i, SKIP=/handle|knob|minifix|dowel|screw|leg|skirting|fixing|pin|cam|gola|profile|connector/i;
    const add=(k, o, tag, qty)=>{ const e=by.get(k) || Object.assign({ group:'fitting', qty:0, tags:[] }, o); e.qty+=qty||0; e.tags.push(tag); by.set(k, e); };
    R.units.forEach(u=>{ const g=nodeOf(u); if(!g || u.kind!=='unit') return; const h=hlOf(g), bom=h.bom||[], done=new Set();
      (h.fittings||[]).forEach(f=>{ if(!f.model) return; const rate=(FIT_RATE.find(([re])=>re.test(f.component||''))||[])[1]; if(rate) done.add(rate);
        const p=pic(f.ref);
        add('m:'+f.make+'|'+f.model, { name:`${f.make} ${tidy(f.model).replace(new RegExp('^'+f.make+'\\s*', 'i'), '')}`, kind:cap(lineKind(f.component+' '+f.model)), maker:f.make, part:f.part_no || null,
          img:p && p.src, credit:p, fit:'contain', note:p && p.title && p.match==='exact' ? p.title : '' }, u.tag, 0); });
      bom.forEach(l=>{ if(l[0]!=='Hardware' || !KEEP.test(l[1]) || SKIP.test(l[1]) || done.has(l[4])) return; const p=picRate(l[4]);
        add('b:'+l[1], { name:l[1], kind:lineKind(l[1]), maker:p && p.match==='exact' ? p.make : null, img:p && p.src, credit:p, fit:'contain', unit:l[3], note:p && p.match==='exact' && p.title || '' }, u.tag, Number(l[2])||0); }); });
    return [...by.values()].map(e=>Object.assign(e, { tags:uniq(e.tags), qty:Math.round(e.qty) })).sort((a,b)=>b.tags.length-a.tags.length);
  }
  // the room itself: its walls' paint, a feature wall, the false ceiling; and its curtains, appliances and furniture
  function roomOf2(label){ return layer.find('.room').filter(r=>r.getAttr('roomLabel')===label); }
  function surfacesOf(label){
    const parts=roomOf2(label), out=[], cat=C(), surf=cat.surfaces||[];
    const shadeIn=(role, code)=>{ for(const s of surf.filter(x=>x.role===role)) { const sh=(s.shades||[]).find(x=>x.code===code); if(sh) return { s, sh }; } return null; };
    const p=parts.find(r=>r.getAttr('paint') || r.getAttr('hlPaint'));
    if(p && ((p.getAttr('services')||{}).painting || p.getAttr('hlPaint'))){ const f=shadeIn('paint', p.getAttr('hlPaint'));
      out.push({ group:'surface', name:f ? f.sh.name : 'Paint', kind:'Walls', note:f ? 'Emulsion paint, matt.' : '', hex:(f && f.sh.hex) || p.getAttr('paint') || '#e9e5dc', places:['Walls'] }); }
    const a=parts.map(r=>r.getAttr('accent')).find(Boolean);
    if(a) out.push({ group:'surface', name:a.wallpaper ? 'Wallpaper' : 'Accent colour', kind:'Feature wall', hex:a.col || '#d4cbbb', places:['Feature wall'] });
    const fc=parts.find(r=>(r.getAttr('services')||{}).falseCeiling || r.getAttr('ceilingSku'));
    if(fc){ const c=(cat.ceilings||[]).find(x=>x.id===fc.getAttr('ceilingSku')); out.push({ group:'surface', name:c ? c.name : 'False ceiling', kind:'Ceiling', note:'Gypsum, painted.', hex:'#f4f2ed', places:['Ceiling'] }); }
    return out;
  }
  function curtainsOf(R){
    return uniq(R.units.filter(u=>u.d2==='hlcurtain' || /^fab:/.test(u.fk||'')).map(u=>u.fk||'asis')).map(k=>{ const F=FINISHES[k] || {}, id=/^fab:/.test(k) ? k.slice(4) : null;
      const fab=(C().furnishings||[]).flatMap(f=>f.fabrics||[]).find(x=>x.id===id) || {};
      return { group:'surface', name:fab.name || (F.n ? F.n.replace(/\s*\(.*\)$/, '') : /^#/.test(k) ? 'In a colour to match' : 'Curtain fabric'), kind:'Curtains',
        note:fab.pattern ? cap(fab.pattern)+' fabric.' : '', hex:fab.colour || F.col || (/^#/.test(k) ? k : '#ccc'), img:fab.photo || F.tex || null,
        tags:R.units.filter(u=>(u.fk||'asis')===k && (u.d2==='hlcurtain' || /^fab:/.test(k))).map(u=>u.tag) }; });
  }
  // the appliances: each with its picture from the catalogue (an appliance SKU's own thumbnail)
  const deEnt=s=>String(s||'').replace(/&quot;/g, '"').replace(/&amp;/g, '&');
  function appliancesOf(R){
    const all=C().appliances||[];
    return uniq(R.units.filter(u=>u.kind==='appliance').map(u=>u.name)).map(n=>{ const a=all.find(x=>deEnt(x.name)===deEnt(n)) || null;
      return { group:'appliance', name:deEnt(n), kind:a && a.type ? cap(String(a.type).replace(/[-_]/g, ' ')) : 'Appliance', maker:a && a.brand || null, img:a && a.thumb_url || null, fit:'contain' }; });
  }
  function piecesOf(label){
    return layer.find('.sku').filter(n=>!n.getAttr('prop') && n.getAttr('accepted') && roomOf(n) && roomOf(n).getAttr('roomLabel')===label).map(n=>{
      const S=SKUS[n.getAttr('skuId')] || {}, h=S.hl || S; return { group:'piece', name:n.getAttr('skuName') || S.name || 'Piece', kind:'Furniture', img:h.thumb_url || S.thumb || S.img || null, fit:'contain' }; });
  }

  /* ---------------- the drawings: a plan of the room and an elevation of each wall with units ---------------- */
  const A=o=>Object.entries(o).map(([k,v])=>`${k}="${typeof v==='number' ? Math.round(v*10)/10 : esc(v)}"`).join(' ');
  const fillOf=u=>u.kind==='top' ? '#d9d4ca' : u.kind==='appliance' ? '#cfd5dc' : (u.finish && u.finish.col) || '#e7e2d8';
  const isCurtain=u=>u.d2==='hlcurtain' || /^fab:/.test(u.fk||'');
  // dimension chains (PD, 7 Nov 2026: "The plan and elevation should contain all the dimensions of the shapes"), drawn as
  // the PM's drawings draw them (js/drawings.js dimH, dimV): a tick at every edge and each stretch's length, a piece end to
  // end reading its own size; a number too wide for its stretch goes to the other side of the line from the one before it.
  // vs: edges along the chain (mm), at: where the chain stands across it; vert: up the drawing, Y mapping a height to it
  const mmTxt=n=>Math.round(n).toLocaleString('en-IN');
  function chain(vs, at, fs, items, vert, Y){
    vs=vs.map(Math.round).sort((a,b)=>a-b).filter((v,i,a)=>!i || v-a[i-1]>=3); if(vs.length<2) return '';
    Y=Y || (v=>v); const P=v=>vert ? [at, Y(v)] : [v, at], [ax,ay]=P(vs[0]), [bx,by]=P(vs[vs.length-1]);
    let s=`<line ${A({ x1:ax, y1:ay, x2:bx, y2:by })}/>`, k=0;
    vs.forEach(v=>{ const [x,y]=P(v); s+=`<line ${A({ x1:x-fs*0.3, y1:y+fs*0.3, x2:x+fs*0.3, y2:y-fs*0.3 })}/><line class="ext" ${A(vert ? { x1:x-fs*0.6, y1:y, x2:x+fs*0.6, y2:y } : { x1:x, y1:y-fs*0.6, x2:x, y2:y+fs*0.6 })}/>`; });
    for(let i=0;i<vs.length-1;i++){ const a=vs[i], b=vs[i+1], it=(items||[]).find(([p,q])=>Math.abs(p-a)<=3 && Math.abs(q-b)<=3), t=mmTxt(it ? it[2] : b-a);
      k=b-a<t.length*fs*0.6+fs*0.4 ? k+1 : 0; const off=k && k%2===0 ? fs*1.15 : -fs*0.35, [x,y]=P((a+b)/2);
      s+=vert ? `<text ${A({ 'font-size':fs, transform:`translate(${Math.round((x+off)*10)/10} ${Math.round(y*10)/10}) rotate(-90)` })}>${t}</text>` : `<text ${A({ x, y:y+off, 'font-size':fs })}>${t}</text>`; }
    return `<g class="dim">${s}</g>`;
  }
  // each part of a room by its walls' inner faces: SpaceCraft's room outline runs half its wall stroke in from them (the
  // export's wallHalf, 35 mm), and its units stand at the faces (as js/drawings.js measures a wall, face to face)
  const facesOf=(R, set)=>{ const ins=set.wallHalf!=null ? set.wallHalf : 35;
    return R.parts.map(p=>Object.assign({}, p, { x:p.x+ins, y:p.y+ins, w:p.w-2*ins, h:p.h-2*ins, openings:p.openings.map(o=>Object.assign({}, o, { at:o.at-ins })) })); };
  function planSvg(R, set){
    const T=set.wallT||120, ps=facesOf(R, set), x0=Math.min(...ps.map(p=>p.x)), y0=Math.min(...ps.map(p=>p.y)), x1=Math.max(...ps.map(p=>p.x+p.w)), y1=Math.max(...ps.map(p=>p.y+p.h));
    const W=x1-x0, H=y1-y0, fs=Math.max(W,H)/24, df=fs*0.6, pad=T+df*5.8;
    let s=`<svg class="plan" viewBox="${x0-pad} ${y0-pad} ${W+pad*2} ${H+pad*2}" xmlns="http://www.w3.org/2000/svg">`;
    ps.forEach(p=>{ s+=`<rect ${A({ x:p.x, y:p.y, width:p.w, height:p.h })} class="floor"/>`; });
    ps.forEach(p=>{ s+=`<rect ${A({ x:p.x-T/2, y:p.y-T/2, width:p.w+T, height:p.h+T })} class="wall" stroke-width="${T}"/>`; });
    // doors and windows: a gap through the wall; a door's swing from its face, a window's glazing
    ps.forEach(p=>p.openings.forEach(o=>{ const a=o.at-o.w/2, b=o.at+o.w/2, hz=o.side==='T' || o.side==='B', yv=o.side==='T' ? p.y : p.y+p.h, xv=o.side==='L' ? p.x : p.x+p.w;
      const P=t=>hz ? [p.x+t, yv] : [xv, p.y+t], [ax,ay]=P(a), [bx,by]=P(b), n=o.side==='T' ? [0,1] : o.side==='B' ? [0,-1] : o.side==='L' ? [1,0] : [-1,0], m=[-n[0]*T/2, -n[1]*T/2];
      s+=`<line ${A({ x1:ax+m[0], y1:ay+m[1], x2:bx+m[0], y2:by+m[1] })} class="gap" stroke-width="${T*1.05}"/>`;
      if(o.type==='window') s+=`<line ${A({ x1:ax+m[0], y1:ay+m[1], x2:bx+m[0], y2:by+m[1] })} class="glz" stroke-width="${T*0.18}"/>`;
      else if(!o.slide){ const r=o.w, hx=ax, hy=ay, ex=hx+n[0]*r, ey=hy+n[1]*r;
        s+=`<path d="M${hx} ${hy} L${ex} ${ey} A${r} ${r} 0 0 ${(o.side==='T'||o.side==='R') ? 0 : 1} ${bx} ${by}" class="swing"/>`; } }));
    // the loose pieces, each with its size inside it where that fits
    (R.furniture||[]).forEach(f=>{ const w=f.x1-f.x0, h=f.y1-f.y0, t=`${mmTxt(w)} × ${mmTxt(h)}`;
      s+=`<rect ${A({ x:f.x0, y:f.y0, width:w, height:h, rx:40 })} class="furn"/>`;
      if(w>t.length*df*0.58 && h>df*1.6) s+=`<text class="fsz" ${A({ x:f.x0+w/2, y:f.y0+h/2+df*0.35, 'font-size':df })}>${t}</text>`; });
    // the units, the ones on the wall above dashed; each with its tag
    R.units.slice().sort((a,b)=>a.mount-b.mount).forEach(u=>{ const up=u.mount>=1200 && u.kind!=='top';
      s+=`<g class="u${up ? ' up' : ''}" data-tag="${esc(u.tag)}"><rect ${A({ x:u.x0, y:u.y0, width:u.x1-u.x0, height:u.y1-u.y0 })} fill="${esc(fillOf(u))}"/>`;
      // tagged here when it stands on the floor; a wall unit is tagged on its wall's elevation, the counter and appliances not at all
      if(u.kind==='unit' && !up && Math.min(u.x1-u.x0, u.y1-u.y0)>fs*1.1) s+=`<text ${A({ x:(u.x0+u.x1)/2, y:(u.y0+u.y1)/2+fs*0.35, 'font-size':fs })}>${esc(u.tag.split('-').pop())}</text>`;
      s+='</g>'; });
    // its dimensions, outside each wall: the units standing on it and its doors and windows (the wall units and lofts are on
    // the elevations), then each part's clear size, face to face, on a side no other part of the room opens onto; and how
    // deep each wall's units come out, at the free end of their run
    const open=(p, S)=>ps.some(q=>q!==p && (S==='T' || S==='B'
      ? Math.abs(S==='T' ? q.y+q.h-p.y : q.y-(p.y+p.h))<=T && Math.min(p.x+p.w, q.x+q.w)-Math.max(p.x, q.x)>T
      : Math.abs(S==='L' ? q.x+q.w-p.x : q.x-(p.x+p.w))<=T && Math.min(p.y+p.h, q.y+q.h)-Math.max(p.y, q.y)>T));
    const out=(p, S, k)=>S==='T' ? p.y-T-k : S==='B' ? p.y+p.h+T+k : S==='L' ? p.x-T-k : p.x+p.w+T+k;
    ps.forEach((p, i)=>['T','R','B','L'].forEach(S=>{ const hz=S==='T' || S==='B', o0=hz ? p.x : p.y, o1=hz ? p.x+p.w : p.y+p.h;
      const us=R.units.filter(u=>u.part===i && u.side===S && u.mount<700 && u.kind!=='top' && !isCurtain(u) && (u.kind!=='appliance' || u.mount<100))
        .map(u=>({ u, a:hz ? u.x0 : u.y0, b:hz ? u.x1 : u.y1 })), ops=p.openings.filter(o=>o.side===S).map(o=>({ a:o0+o.at-o.w/2, b:o0+o.at+o.w/2, w:o.w }));
      if(us.length || ops.length) s+=chain([o0, o1, ...us.flatMap(x=>[x.a, x.b]), ...ops.flatMap(x=>[x.a, x.b])], out(p, S, df*1.5), df, us.map(x=>[x.a, x.b, x.u.w]).concat(ops.map(x=>[x.a, x.b, x.w])), !hz);
      if(us.length){ const a=Math.min(...us.map(x=>x.a)), b=Math.max(...us.map(x=>x.b)), face=S==='T' ? p.y : S==='B' ? p.y+p.h : S==='L' ? p.x : p.x+p.w;
        // the depth of the end unit it stands beside (a corner unit runs deeper along the next wall; a filler stops at the
        // shutters)
        const atA=a-o0>df*2.6 || o1-b<=df*2.6, at=atA ? (a-o0>df*2.6 ? a-df*1.4 : a+df*1.4) : b+df*1.4;
        const bod=us.filter(x=>x.u.kind==='unit').sort((x,y)=>atA ? x.a-y.a : y.b-x.b), d=((bod[0] || us[0]).u.d)||0;
        if(d>0) s+=chain([face, face+(S==='T' || S==='L' ? d : -d)], at, df, null, hz); } }));
    ps.forEach(p=>{ const sh=open(p, 'T') && !open(p, 'B') ? 'B' : 'T', sv=open(p, 'L') && !open(p, 'R') ? 'R' : 'L';
      if(!open(p, sh)) s+=chain([p.x, p.x+p.w], out(p, sh, df*4), df);
      if(!open(p, sv)) s+=chain([p.y, p.y+p.h], out(p, sv, df*4), df, null, true); });
    return s+'</svg>';
  }
  // a wall as you face it from the room: its units by their fitting height, doors and windows, the floor and the ceiling
  function wallsOf(R, set){
    const out=[];
    facesOf(R, set).forEach((p, i)=>['T','R','B','L'].forEach(S=>{ const us=R.units.filter(u=>u.part===i && u.side===S);
      if(!us.some(u=>u.kind==='unit')) return;
      const L=(S==='T'||S==='B') ? p.w : p.h, flip=S==='B' || S==='L', H=set.wallH||2743, fs=Math.max(L, H)/40, df=fs*0.68;
      const along=u=>{ const a=(S==='T'||S==='B') ? u.x0-p.x : u.y0-p.y, b=(S==='T'||S==='B') ? u.x1-p.x : u.y1-p.y; return flip ? [L-b, L-a] : [a, b]; };
      const Y=y=>H-y, ops=p.openings.filter(o=>o.side===S).map(o=>{ const c=flip ? L-o.at : o.at; return Object.assign({}, o, { a:Math.max(0, c-o.w/2), b:Math.min(L, c+o.w/2), head:o.head||2100, sill:o.sill||0 }); });
      // what has a front, by the level it is fitted at (as the PM's drawings: standing, wall units, lofts), each up to where
      // what is fitted over it starts, and never past the ceiling: a frame-and-shutter loft's stated height takes in the
      // filler space its top filler closes (js/hl_catalogue.js HL_CLOSURE)
      const tops=new Map(us.map(u=>{ const [a,b]=along(u), over=us.filter(o=>o!==u && o.kind!=='top' && o.mount>u.mount && o.mount<u.mount+u.h && Math.min(b, along(o)[1])-Math.max(a, along(o)[0])>1);
        return [u, Math.min(u.mount+u.h, H, ...over.map(o=>o.mount))]; }));
      // an edge within 2 mm of one already met is that edge (the export rounds each piece to the mm on its own)
      const seen=[], snap=v=>{ const e=seen.find(x=>Math.abs(x-v)<=2); if(e!=null) return e; seen.push(v); return v; };
      const body=us.filter(u=>u.kind==='unit' || u.kind==='filler').sort((p,q)=>p.mount-q.mount).map(u=>{ const [a,b]=along(u); return { u, a:snap(a), b:snap(b), top:tops.get(u) }; }).filter(x=>x.b-x.a>1 && x.top>x.u.mount);
      const lvOf=u=>u.mount>=1900 ? 2 : u.mount>=700 ? 1 : 0, lvs=[0, 1, 2].filter(l=>body.some(x=>lvOf(x.u)===l));
      const padL=df*(ops.length ? 3.2 : 1.4), padT=df*(ops.length ? 3.2 : 1.4), padR=df*6.4, padB=df*(2.3*(lvs.length+1)+1.4);
      let s=`<svg class="elev" viewBox="${-padL} ${-padT} ${L+padL+padR} ${H+padT+padB}" xmlns="http://www.w3.org/2000/svg"><rect ${A({ x:0, y:0, width:L, height:H })} class="wface"/>`;
      ops.forEach(o=>{ s+=`<rect ${A({ x:o.a, y:Y(o.head), width:o.b-o.a, height:o.head-o.sill })} class="${o.type==='window' ? 'win' : 'door'}"/>`; });
      us.slice().sort((a,b)=>a.mount-b.mount).forEach(u=>{ const [a,b]=along(u), w=b-a, top=tops.get(u), hh=top-u.mount; if(w<=1 || hh<=0) return;
        s+=`<g class="u" data-tag="${esc(u.tag)}"><rect ${A({ x:a, y:Y(top), width:w, height:hh })} fill="${esc(fillOf(u))}"/>`;
        // its fronts: drawers stacked from the top, the shutters side by side under them; glass light
        const f=u.front||{}; if(u.kind==='unit' && !f.open){ const dr=f.drawers||0, sh=f.shutters||0, dh=dr ? Math.min(hh*(sh ? 0.45 : 1), dr*220)/dr : 0;
          for(let k=1;k<=dr;k++) if(k<dr || sh) s+=`<line ${A({ x1:a, y1:Y(top-k*dh), x2:b, y2:Y(top-k*dh) })} class="fl"/>`;
          for(let k=1;k<sh;k++) s+=`<line ${A({ x1:a+w*k/sh, y1:Y(top-dr*dh), x2:a+w*k/sh, y2:Y(u.mount) })} class="fl"/>`;
          if(f.glass) s+=`<rect ${A({ x:a+w*0.12, y:Y(top-dr*dh)+hh*0.08, width:w*0.76, height:(hh-dr*dh)*0.8 })} class="gl"/>`; }
        if(u.kind!=='filler' && w>fs*1.6 && hh>fs*1.4) s+=`<text ${A({ x:a+w/2, y:Y(top)+Math.min(hh/2, fs*1.6)+fs*0.35, 'font-size':fs })}>${esc(u.tag.split('-').pop())}</text>`;
        s+='</g>'; });
      s+=`<line ${A({ x1:-padL*0.5, y1:H, x2:L+df*0.6, y2:H })} class="floorline"/>`;
      // its dimensions: the doors and windows over the wall and their heights at its left; under it, each level's pieces
      // side by side and the wall's length; at its right, every piece's height from the floor, then the wall's
      if(ops.length) s+=chain([0, L, ...ops.flatMap(o=>[o.a, o.b])], -df*1.6, df, ops.map(o=>[o.a, o.b, o.w]))
        +chain([0, H, ...ops.flatMap(o=>[o.sill, o.head])], -df*1.6, df, null, true, Y);
      lvs.forEach((l, k)=>{ const its=body.filter(x=>lvOf(x.u)===l), y=H+df*2.3*(k+1);
        s+=chain([0, L, ...its.flatMap(x=>[x.a, x.b])], y, df, its.map(x=>[x.a, x.b, x.u.w]))+`<text class="lvl" ${A({ x:L+df*0.8, y:y+df*0.3, 'font-size':df*0.85 })}>${['Units', 'Wall units', 'Lofts'][l]}</text>`; });
      const yW=H+df*2.3*(lvs.length+1);
      s+=chain([0, L], yW, df)+`<text class="lvl" ${A({ x:L+df*0.8, y:yW+df*0.3, 'font-size':df*0.85 })}>Wall</text>`;
      s+=chain([0, H, ...body.flatMap(x=>[x.u.mount, x.top])], L+df*1.6, df, body.map(x=>[x.u.mount, x.top, x.top-x.u.mount]), true, Y)+chain([0, H], L+df*3.6, df, null, true, Y)+'</svg>';
      out.push({ side:S, part:i, len:Math.round(L), svg:s, tags:us.map(u=>u.tag) });
    }));
    return out.map((w, k)=>Object.assign(w, { name:`Wall ${k+1}` }));
  }

  /* ---------------- the model ---------------- */
  function model(){
    if(!window.SCDrawings || !SCDrawings.extract) return null;
    const set=SCDrawings.extract(); if(!set || !set.rooms.length) return null;
    const renders=typeof captureQuoteRenders==='function' ? captureQuoteRenders() : {}, caps={};
    (renders.__rooms||[]).forEach(r=>{ caps[r.key]=r.cap; });
    const byUid=new Map(layer.find('.modular').filter(g=>g.getAttr('uid')).map(g=>[g.getAttr('uid'), g])), nodeOf=u=>u.uid ? byUid.get(u.uid) : null;
    const c=typeof currentCustomer!=='undefined' ? currentCustomer : null, B=typeof scBrand==='function' ? scBrand() : { name:'HomeLane' };
    return {
      brand:{ name:B.name, logo:B.hostedLogo || window.HL_LOGO_URI || B.logo || null },
      home:Object.assign({}, set.home, { line:typeof quoteHomeLine==='function' ? quoteHomeLine() : '' }),
      customer:(c && c.name) || set.home.customer || '', designer:(c && c.designer) || '',
      version:set.version, release:window.SCKeep && SCKeep.label ? SCKeep.label() : '', madeAt:set.madeAt, hero:renders.hero || null,
      pictures:Object.keys(MEDIA()).length,
      rooms:set.rooms.map(R=>({ label:R.label, code:R.code, cap:caps[R.label] || R.label, render:renders[R.label] || null,
        plan:planSvg(R, set), walls:wallsOf(R, set),
        finishes:finishesOf(R, nodeOf), inside:insideOf(R, nodeOf), handles:handlesOf(R, nodeOf), hardware:hardwareOf(R, nodeOf),
        surfaces:surfacesOf(R.label), curtains:curtainsOf(R), pieces:piecesOf(R.label),
        appliances:appliancesOf(R),
        units:R.units.filter(u=>u.kind==='unit' || u.kind==='top').map(u=>({ tag:u.tag, name:u.name, size:`${u.w} × ${u.d} × ${u.h} mm`, line:u.line })) }))
    };
  }

  /* ---------------- the deck ---------------- */
  // One screen a room (PD, 7 Nov 2026: "place the render and the 2D image pretty much in the same frame, and that can be
  // interchangeable ... with a lesser number of clicks, we can show almost all the data, and people can toggle"): the
  // room's frame, where its 3D view, plan and walls swap in place, beside a rail of everything it is made of. A tap on a
  // material lights its units in the frame (turning to the drawing that has them) and opens its picture and facts at the
  // top of the rail; a tap on a unit in a drawing shows what that unit is made of. The home first, then each room along
  // the bottom; in the customer's view, a tick on each room and the agreement last.
  const CSS=`*{box-sizing:border-box}html,body{height:100%;margin:0}body{font:14.5px/1.45 Lato,Arial,Helvetica,sans-serif;color:#1d1f22;background:#f4f2ed;overflow:hidden;-webkit-tap-highlight-color:transparent}
button{font:inherit;color:inherit}
#app{display:grid;grid-template-rows:auto minmax(0,1fr) auto;height:100%}
header.top{display:flex;align-items:center;gap:12px;padding:8px 16px;background:#fff;border-bottom:1px solid #e8e4da;min-width:0}
header.top img.logo{height:22px;width:auto}header.top .who{min-width:0;font-size:12.5px;color:#646363;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}header.top .who b{color:#1d1f22}
.ver{margin-left:auto;flex:none;font:800 11.5px Lato,Arial;border-radius:999px;padding:4px 10px;background:#eaf4fb;color:#284180}.ver.draft{background:#fde8e9;color:#c0161d}
main{display:grid;grid-template-columns:minmax(0,1fr) minmax(330px,31%);min-height:0}
#frame{position:relative;margin:14px 0 14px 14px;border-radius:18px;overflow:hidden;background:#e9e6df;min-height:0;box-shadow:0 1px 3px rgba(0,0,0,.06)}
.layer{position:absolute;inset:0;opacity:0;transition:opacity .4s ease;display:flex;align-items:center;justify-content:center;background:#fbfaf6;pointer-events:none}
.layer.on{opacity:1;pointer-events:auto}.layer>img{width:100%;height:100%;object-fit:cover}.layer svg{width:92%;height:84%}
.layer.home{background:#1d2333}.layer.home>img{opacity:.92}
.seg{position:absolute;top:12px;left:12px;z-index:5;display:flex;gap:2px;background:rgba(255,255,255,.94);border-radius:999px;padding:3px;box-shadow:0 2px 12px rgba(0,0,0,.14);max-width:calc(100% - 24px);overflow-x:auto;scrollbar-width:none}
.seg button{flex:none;border:none;background:none;border-radius:999px;padding:6px 13px;font:800 12.5px Lato,Arial;color:#3a3d42;cursor:pointer;white-space:nowrap}.seg button.on{background:#284180;color:#fff}
.cap{position:absolute;left:12px;bottom:12px;z-index:5;background:rgba(20,22,28,.74);color:#fff;border-radius:10px;padding:7px 12px;font-size:12.5px;max-width:calc(100% - 120px);transition:opacity .25s}
.cap b{font-weight:800}
.navb{position:absolute;top:50%;margin-top:-22px;z-index:5;width:44px;height:44px;border-radius:50%;border:none;background:rgba(255,255,255,.94);box-shadow:0 2px 10px rgba(0,0,0,.14);font-size:24px;line-height:42px;cursor:pointer;color:#284180}
.navb.prev{left:12px}.navb.next{right:12px}.navb:disabled{opacity:0;pointer-events:none}
svg .floor{fill:#fbfaf6}svg .wall{fill:none;stroke:#3b3e44}svg .gap{stroke:#fbfaf6}svg .glz{stroke:#8cc0e5}svg .swing{fill:none;stroke:#9aa0a8;stroke-width:8;stroke-dasharray:30 24}
svg .furn{fill:none;stroke:#c9c3b6;stroke-width:10;stroke-dasharray:24 18}svg .u{cursor:pointer}svg .u rect{stroke:#3b3e44;stroke-width:10;transition:opacity .25s,stroke .2s}svg .u.up rect{stroke-dasharray:40 26;fill-opacity:.55}
svg .u text{fill:#1d1f22;font-weight:800;text-anchor:middle;paint-order:stroke;stroke:rgba(255,255,255,.85);stroke-width:14;pointer-events:none}svg .dim line{stroke:#8f897c;stroke-width:1;vector-effect:non-scaling-stroke}svg .dim line.ext{stroke-width:.6}svg .dim text{fill:#4f4d49;text-anchor:middle;font-weight:700}svg .lvl{fill:#8f897c;font-weight:700}svg .fsz{fill:#8f897c;font-weight:700;text-anchor:middle}
svg .wface{fill:#fbfaf6;stroke:#c9c3b6;stroke-width:8}svg .win{fill:#e6f1fa;stroke:#8cc0e5;stroke-width:10}svg .door{fill:#efebe3;stroke:#b8b1a3;stroke-width:10}svg .floorline{stroke:#3b3e44;stroke-width:14}
svg .fl{stroke:#3b3e44;stroke-width:6}svg .gl{fill:#cfe3f1;fill-opacity:.7;stroke:#8cc0e5;stroke-width:6}
svg .u.hi rect{stroke:#E71C24;stroke-width:28}svg.lit .u:not(.hi){opacity:.28}
#rail{overflow:auto;padding:16px 16px 18px 16px;min-height:0;scroll-behavior:smooth}
.ey{font:800 11px Lato,Arial;letter-spacing:.09em;text-transform:uppercase;color:#E71C24}
h1{font:900 26px/1.15 Lato,Arial;margin:3px 0 4px}.line{color:#646363;font-size:13px;margin:0 0 10px}
.det{position:sticky;top:-16px;z-index:4;background:#fff;border-radius:16px;box-shadow:0 10px 30px rgba(0,0,0,.14);margin:0 -2px 12px;overflow:hidden;animation:pop .28s ease}
@keyframes pop{from{opacity:0;transform:translateY(8px)}to{opacity:1;transform:none}}
.det .pic{height:200px}.det .info{padding:12px 15px 14px}.det h2{font:900 19px/1.2 Lato,Arial;margin:3px 0 2px}.det .mk{font:700 13px Lato,Arial;color:#284180}
.det p{margin:6px 0 0;color:#3a3d42;font-size:13px}.det .facts{display:flex;flex-wrap:wrap;gap:6px;margin-top:9px}.det .facts span{font:700 11.5px Lato,Arial;background:#f1eee7;border-radius:6px;padding:3px 8px}
.det .credit{font-size:11px;color:#8a8e94;margin-top:9px}.det .dx{position:absolute;top:8px;right:8px;z-index:2;width:32px;height:32px;border-radius:50%;border:none;background:rgba(255,255,255,.94);box-shadow:0 1px 6px rgba(0,0,0,.18);font-size:18px;cursor:pointer}
.unit{display:flex;align-items:center;gap:10px;background:#284180;color:#fff;border-radius:12px;padding:9px 12px;margin:0 0 10px}.unit b{font-weight:800}.unit small{display:block;opacity:.8}.unit button{margin-left:auto;border:none;background:rgba(255,255,255,.18);color:#fff;border-radius:50%;width:28px;height:28px;cursor:pointer}
.grp h3{font:800 11px Lato,Arial;letter-spacing:.08em;text-transform:uppercase;color:#646363;margin:14px 0 7px}
.tiles{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:8px}
.tile{border:1px solid #e3ded3;border-radius:12px;background:#fff;padding:0;overflow:hidden;cursor:pointer;text-align:left;transition:transform .15s,box-shadow .15s,opacity .2s}.tile:hover{transform:translateY(-1px);box-shadow:0 6px 16px rgba(0,0,0,.09)}
.tile .pic{height:72px}.tile .n{display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden;padding:5px 8px 7px;font:700 11.5px/1.3 Lato,Arial;min-height:38px}
.tile.on{outline:2.5px solid #E71C24;outline-offset:-1px}.tile.off{opacity:.3}
.pic{position:relative;background:#eceae4 center/cover no-repeat}.pic.sample{background-position:center bottom}.pic.contain{background-color:#fff;background-size:contain;background-origin:content-box;padding:6px}.det .pic.contain{padding:16px}
.pic.gloss:after{content:"";position:absolute;inset:0;background:linear-gradient(130deg,rgba(255,255,255,.5) 0,rgba(255,255,255,0) 42%,rgba(255,255,255,.16) 70%,rgba(255,255,255,0) 100%)}
.pic.mirror{background:linear-gradient(135deg,#eef2f4,#c9d2d8 45%,#f6f8f9 55%,#b9c3ca)}.pic svg{width:100%;height:100%;display:block}.pic .ini{position:absolute;inset:0;display:flex;align-items:center;justify-content:center;font:900 20px Lato,Arial;color:#9a958a}
.rooms{display:flex;flex-direction:column;gap:6px;margin:4px 0 6px}.rr{display:flex;align-items:center;gap:10px;border:1px solid #e3ded3;border-radius:12px;background:#fff;padding:6px;cursor:pointer;text-align:left}
.rr .im{width:64px;height:42px;border-radius:8px;background:#e9e6df center/cover;flex:none}.rr b{display:block;font:800 13.5px Lato,Arial}.rr small{color:#646363;font-size:12px}.rr .ok{margin-left:auto;font:800 12px Lato,Arial;color:#c0161d}.rr.done .ok{color:#2c8a4b}
.okbar{position:sticky;bottom:-18px;margin:16px -16px -18px;padding:11px 16px;background:rgba(255,255,255,.97);border-top:1px solid #e8e4da;display:flex;align-items:center;gap:10px;z-index:3}
.okbar label{display:flex;gap:9px;align-items:center;font:800 13px Lato,Arial;cursor:pointer;flex:1}.okbar input{width:22px;height:22px;accent-color:#284180;flex:none}
.go{border:none;border-radius:6px;background:#E71C24;color:#fff;font:800 13.5px Lato,Arial;padding:9px 14px;cursor:pointer;white-space:nowrap}.go.ghost{background:#fff;color:#284180;border:1px solid #d8d3c7}
.cta{font:800 15px Lato,Arial;background:#E71C24;color:#fff;border:none;border-radius:6px;padding:13px 18px;cursor:pointer;width:100%}.cta:disabled{background:#cfcac0;cursor:not-allowed}
.thanks{display:none;font:800 15px Lato,Arial;color:#2c6b3b;margin-top:8px}.agreed .thanks{display:block}.agreed .cta{display:none}
.note{font-size:12px;color:#646363}
footer.strip{display:flex;gap:8px;overflow-x:auto;padding:8px 12px 9px;background:#fff;border-top:1px solid #e8e4da;scrollbar-width:none}footer.strip::-webkit-scrollbar{display:none}
.rm{flex:none;display:flex;flex-direction:column;align-items:center;gap:3px;border:none;background:none;cursor:pointer;padding:0;width:92px}
.rm .im{width:92px;height:52px;border-radius:9px;background:#e9e6df center/cover;border:2.5px solid transparent;transition:border-color .2s}.rm.home .im{background-color:#284180}
.rm.on .im{border-color:#284180}.rm span{font:700 11px Lato,Arial;color:#3a3d42;max-width:92px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.rm.on span{color:#284180}.rm.done span:after{content:" ✓";color:#2c8a4b}
.grid4{position:absolute;inset:0;display:grid;grid-template-columns:repeat(auto-fill,minmax(150px,1fr));gap:10px;padding:64px 16px 16px;overflow:auto;align-content:start;background:#fbfaf6}
.grid4 .rr{flex-direction:column;align-items:stretch}.grid4 .rr .im{width:100%;height:90px}
@media (max-width:760px){
  main{display:block;overflow:auto;min-height:0}#frame{position:sticky;top:0;z-index:6;margin:0;border-radius:0;height:42vh}
  #rail{overflow:visible;padding:12px 12px 16px}.det{top:0}.okbar{bottom:0;margin:14px -12px -16px}.navb{display:none}
  h1{font-size:22px}.tiles{grid-template-columns:repeat(3,minmax(0,1fr))}.cap{display:none}
}
@media print{body{overflow:visible}}`;

  // a handle with no picture, drawn: the bar, the knob, the Gola channel, a press
  function handleSvg(h){
    const m=esc(h.metal||'#b9bcc0');
    if(h.type==='bar') return `<svg viewBox="0 0 200 118"><rect x="20" y="12" width="160" height="94" rx="4" fill="#ece8df"/><rect x="40" y="52" width="120" height="13" rx="6.5" fill="${m}" stroke="#7d8187" stroke-width="2"/><rect x="48" y="58" width="104" height="2" fill="#fff" opacity=".6"/></svg>`;
    if(h.type==='knob') return `<svg viewBox="0 0 200 118"><rect x="20" y="12" width="160" height="94" rx="4" fill="#ece8df"/><circle cx="100" cy="59" r="16" fill="${m}" stroke="#7d8187" stroke-width="2"/><circle cx="95" cy="54" r="5" fill="#fff" opacity=".6"/></svg>`;
    if(h.type==='gola') return `<svg viewBox="0 0 200 118"><rect x="20" y="30" width="160" height="76" rx="3" fill="#ece8df"/><rect x="20" y="12" width="160" height="14" fill="${m}"/><path d="M20 26 h160 v6 h-160z" fill="#4a4d52"/></svg>`;
    return `<svg viewBox="0 0 200 118"><rect x="20" y="12" width="160" height="94" rx="4" fill="#ece8df"/><circle cx="100" cy="59" r="22" fill="none" stroke="#9aa0a8" stroke-width="3" stroke-dasharray="6 5"/><path d="M92 59 h16 M100 51 v16" stroke="#7d8187" stroke-width="3"/></svg>`;
  }
  // a board or an edge band with no picture, drawn: a sheet's layered edge, a band along a board's edge
  function boardSvg(m){
    if(/^Edges/.test(m.kind||'')) return `<svg viewBox="0 0 200 118"><rect x="30" y="34" width="140" height="50" fill="#e9e3d6"/><rect x="30" y="34" width="140" height="7" fill="#9aa0a8"/><path d="M30 41 h140" stroke="#7d8187" stroke-width="1"/></svg>`;
    const ply=/ply/i.test(m.name||''), mdf=/mdf|hdhmr|hdf|particle/i.test(m.name||''), c=mdf ? '#b9a27f' : '#d8b98a';
    let s=`<svg viewBox="0 0 200 118"><path d="M40 30 L150 22 L170 40 L60 48 Z" fill="${c}" stroke="#8d7a5c" stroke-width="1.2"/><path d="M60 48 L170 40 L170 86 L60 94 Z" fill="${c}" opacity=".85" stroke="#8d7a5c" stroke-width="1.2"/><path d="M40 30 L60 48 L60 94 L40 76 Z" fill="${c}" opacity=".7" stroke="#8d7a5c" stroke-width="1.2"/>`;
    if(ply) for(let k=1;k<6;k++) s+=`<path d="M40 ${30+k*7.7} L60 ${48+k*7.7}" stroke="#a9875a" stroke-width="1"/>`;
    return s+'</svg>';
  }
  const GROUPS=[['finish','Fronts and finishes'],['handle','Handles'],['fitting','Hinges, drawers and fittings'],['inside','Inside the units'],['surface','Walls, ceiling and curtains'],['appliance','Appliances'],['piece','Furniture']];
  const SOURCE={ homelane:"HomeLane's own picture", maker:"the maker's picture", vendor:"the maker's swatch", store:"HomeLane Store's picture", person:'a picture given for it', drawn:'a swatch drawn in its form and colour' };
  const MATCH={ 'same-range':'the same range', representative:'a typical one', 'name-only':'by its name', placeholder:'until a real picture is found' };

  function html(M, opt){
    opt=opt||{}; const customer=!!opt.customer, v=M.version||{};
    const verLine=v.locked ? `Locked version ${v.n}${v.option ? ` · ${v.option}` : ''}${v.at ? ` · ${new Date(v.at).toLocaleDateString('en-IN', { day:'numeric', month:'short', year:'numeric' })}` : ''}` : 'Draft, not locked yet';
    // every material once per room with where it is; each room its frame's views, its groups and its units
    const mats=[], rooms=M.rooms.map((R, i)=>{
      const ix={}; GROUPS.forEach(([g])=>{ ix[g]=[]; });
      const add=(m, g)=>{ const k=mats.length;
        mats.push({ name:m.name, kind:m.kind || '', group:m.group || g, img:m.img || null, fit:m.fit || null, hex:m.hex || null, gloss:!!m.gloss, glass:!!m.glass, mirror:!!m.mirror,
          svg:m.type ? handleSvg(m) : !m.img && !m.hex && /^Board|^Edges/.test(m.kind||'') ? boardSvg(m) : null, maker:m.maker || null,
          part:customer ? null : m.part || null, code:customer ? null : m.code || null, note:m.note || '', places:m.places || [], tags:m.tags || [], qty:m.qty || 0, unit:m.unit || '',
          ri:i, room:R.cap, credit:m.credit ? { source:m.credit.source, match:m.credit.match, title:m.credit.title || '' } : null });
        ix[m.group || g].push(k); };
      R.finishes.forEach(m=>add(m, 'finish')); R.handles.forEach(m=>add(m, 'handle')); R.hardware.forEach(m=>add(m, 'fitting'));
      R.inside.forEach(m=>add(m, 'inside')); R.surfaces.concat(R.curtains).forEach(m=>add(m, 'surface'));
      R.appliances.forEach(m=>add(m, 'appliance')); R.pieces.forEach(m=>add(m, 'piece'));
      return { cap:R.cap, render:R.render || null,
        views:[].concat(R.render ? [{ id:'3d', name:'3D' }] : [], [{ id:'p', name:'Plan', svg:R.plan }], R.walls.map((w, k)=>({ id:'w'+k, name:w.name, svg:w.svg }))),
        groups:GROUPS.filter(([g])=>ix[g].length).map(([g, name])=>({ id:g, name, items:ix[g] })),
        units:Object.fromEntries(R.units.map(u=>[u.tag, { name:u.name, size:u.size, line:u.line && u.line!==u.name ? u.line : '' }])),
        n:{ units:R.units.length, finishes:ix.finish.length, handles:ix.handle.length, fittings:ix.fitting.length } };
    });
    // the whole home: the same thing in several rooms is one tile, saying which rooms
    const seen=new Map();
    mats.forEach((m, k)=>{ if(m.group==='appliance' || m.group==='piece') return; const key=[m.group, m.name, m.img || m.hex || ''].join('|');
      const e=seen.get(key); if(e){ if(e.rooms.indexOf(m.room)<0) e.rooms.push(m.room); return; } seen.set(key, { k, rooms:[m.room] }); });
    const all=[...seen.values()], home={ groups:GROUPS.map(([g, name])=>({ id:g, name, items:all.filter(e=>mats[e.k].group===g).map(e=>e.k) })).filter(g=>g.items.length),
      rooms:Object.fromEntries(all.map(e=>[e.k, e.rooms])) };
    const data={ customer, preview:!!opt.preview, hero:M.hero || null, home, rooms, mats, SOURCE, MATCH,
      made:customer ? null : `Made ${new Date(M.madeAt).toLocaleString('en-IN')}${M.release ? ` · ${M.release}` : ''}${M.designer ? ` · ${M.designer}` : ''} · ${M.pictures} pictures in the catalogue's image library`,
      homeLine:M.home.line || M.home.name || '' };
    const logo=M.brand.logo ? `<img class="logo" src="${esc(M.brand.logo)}" alt="${esc(M.brand.name)}">` : `<b>${esc(M.brand.name)}</b>`;
    return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Material deck · ${esc(M.customer)}</title><style>${CSS}</style></head><body class="${customer ? 'customer' : 'designer'}">
<div id="app"><header class="top">${logo}<div class="who"><b>${esc(M.customer || 'Your home')}</b> · ${esc(M.home.line || M.home.name || '')}</div><span class="ver${v.locked ? '' : ' draft'}">${esc(verLine)}</span></header>
<main><div id="frame"><div id="layers"></div><div class="seg" id="seg"></div><div class="cap" id="cap"></div><button class="navb prev" aria-label="Back">‹</button><button class="navb next" aria-label="Next">›</button></div><div id="rail"></div></main>
<footer class="strip" id="strip"></footer></div>
<script type="application/json" id="deckData">${JSON.stringify(data).replace(/</g, '\\u003c')}</script>
<script>(${deckClient.toString()})();</script></body></html>`;
  }

  // the deck's own script, run inside the page (no access to SpaceCraft): the screens, the frame and its views, the
  // rail, what a tap on a material or a unit shows, the ticks and the agreement
  function deckClient(){
    var D=JSON.parse(document.getElementById('deckData').textContent), R=D.rooms, M=D.mats;
    var $=function(s, r){ return (r||document).querySelector(s); }, $$=function(s, r){ return [].slice.call((r||document).querySelectorAll(s)); };
    var esc=function(s){ return String(s==null?'':s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;'); };
    function post(o){ try{ parent.postMessage(o, '*'); }catch(e){} }
    // the screens: the home, each room, and the agreement in the customer's view
    var screens=[{ type:'home' }].concat(R.map(function(_, i){ return { type:'room', i:i }; }), D.customer ? [{ type:'agree' }] : []);
    var cur=-1, view=null, sel=null, unitSel=null, ticked={};
    function pic(m, cls){
      cls='pic '+(cls||'');
      if(m.img) return '<div class="'+cls+(m.fit==='contain' ? ' contain' : m.fit==='sample' ? ' sample' : '')+(m.gloss && m.fit!=='contain' ? ' gloss' : '')+'" style="background-image:url(\''+esc(m.img)+'\')"></div>';
      if(m.mirror) return '<div class="'+cls+' mirror"></div>';
      if(m.svg) return '<div class="'+cls+'" style="background:#fff">'+m.svg+'</div>';
      if(m.hex) return '<div class="'+cls+(m.gloss || m.glass ? ' gloss' : '')+'" style="background:'+esc(m.hex)+'"></div>';
      return '<div class="'+cls+'"><span class="ini">'+esc((m.name||'?')[0])+'</span></div>';
    }
    function tile(k){ var m=M[k]; return '<button class="tile" data-m="'+k+'">'+pic(m)+'<span class="n">'+esc(m.name)+'</span></button>'; }
    function plural(n, w){ return n+' '+w+(n===1 ? '' : 's'); }
    function roomLine(r){ return [plural(r.n.units, 'unit'), r.n.finishes && plural(r.n.finishes, 'finish').replace('finishs', 'finishes'), r.n.handles && plural(r.n.handles, 'handle'), r.n.fittings && plural(r.n.fittings, 'fitting')].filter(Boolean).join(' · '); }

    // ---- the frame: one room's views stacked, one showing; the home's picture; the rooms at the agreement
    function frame(){
      var s=screens[cur], L=$('#layers'), seg=$('#seg');
      if(s.type==='room'){
        var r=R[s.i];
        L.innerHTML=r.views.map(function(v){ return '<div class="layer" data-view="'+v.id+'">'+(v.id==='3d' ? '<img src="'+esc(r.render)+'" alt="">' : v.svg)+'</div>'; }).join('');
        seg.style.display=''; seg.innerHTML=r.views.map(function(v){ return '<button data-view="'+v.id+'">'+esc(v.name)+'</button>'; }).join('');
        setView(r.views[0].id);
      } else {
        seg.style.display='none';
        if(s.type==='home') L.innerHTML='<div class="layer home on">'+(D.hero ? '<img src="'+esc(D.hero)+'" alt="">' : '')+'</div>';
        else L.innerHTML='<div class="layer on"><div class="grid4">'+R.map(function(r, i){ return '<button class="rr'+(ticked[i] ? ' done' : '')+'" data-room="'+i+'"><div class="im"'+(r.render ? ' style="background-image:url(\''+esc(r.render)+'\')"' : '')+'></div><span><b>'+esc(r.cap)+'</b><small>'+(ticked[i] ? 'Seen ✓' : 'To see')+'</small></span></button>'; }).join('')+'</div></div>';
        caption();
      }
    }
    function setView(id){
      view=id; $$('#layers .layer').forEach(function(l){ l.classList.toggle('on', l.dataset.view===id); });
      $$('#seg button').forEach(function(b){ b.classList.toggle('on', b.dataset.view===id); });
      light(); caption();
    }
    function tagsNow(){ return sel!=null ? M[sel].tags : unitSel ? [unitSel] : []; }
    function light(tags){
      tags=tags || tagsNow();
      $$('#layers svg').forEach(function(svg){ svg.classList.toggle('lit', tags.length>0); $$('.u', svg).forEach(function(u){ u.classList.toggle('hi', tags.indexOf(u.dataset.tag)>=0); }); });
    }
    // the drawing that shows the most of these units: the plan, else the wall with the most
    function bestView(tags){
      var best=null, n=0;
      $$('#layers .layer').forEach(function(l){ if(l.dataset.view==='3d') return; var k=$$('.u', l).filter(function(u){ return tags.indexOf(u.dataset.tag)>=0; }).length; if(k>n){ n=k; best=l.dataset.view; } });
      return best;
    }
    function caption(){
      var s=screens[cur], c=$('#cap'), t='';
      if(s.type==='home') t='<b>'+esc(D.homeLine || 'Your home')+'</b> · '+plural(R.length, 'room');
      else if(s.type==='agree') t='Tap a room to see it again';
      else if(sel!=null) t='<b>'+esc(M[sel].name)+'</b>'+(M[sel].tags.length ? ': lit in red, '+plural(M[sel].tags.length, 'unit') : '');
      else if(unitSel) t='<b>Unit '+esc(unitSel.split('-').pop())+'</b>: '+esc((R[s.i].units[unitSel]||{}).name || '');
      else t=view==='3d' ? 'Tap Plan or a wall to see where everything goes' : 'Tap a unit, or a material on the right';
      c.innerHTML=t;
    }

    // ---- the rail
    function rail(){
      var s=screens[cur], h='';
      if(s.type==='home'){
        h='<div class="ey">Your home</div><h1>What we will make and install</h1><p class="line">'+plural(R.length, 'room')+'. Tap a room to walk through it, or any material for a closer look.</p>'
          +'<div class="rooms">'+R.map(function(r, i){ return '<button class="rr'+(ticked[i] ? ' done' : '')+'" data-room="'+i+'"><div class="im"'+(r.render ? ' style="background-image:url(\''+esc(r.render)+'\')"' : '')+'></div><span><b>'+esc(r.cap)+'</b><small>'+esc(roomLine(r))+'</small></span>'+(D.customer ? '<span class="ok">'+(ticked[i] ? 'Seen ✓' : 'To see')+'</span>' : '')+'</button>'; }).join('')+'</div>'
          +detail()+D.home.groups.map(function(g){ return '<div class="grp"><h3>'+esc(g.name)+'</h3><div class="tiles">'+g.items.map(tile).join('')+'</div></div>'; }).join('')
          +(D.made ? '<p class="note" style="margin-top:14px">'+esc(D.made)+'</p>' : '');
      } else if(s.type==='agree'){
        var left=R.filter(function(_, i){ return !ticked[i]; }).length;
        h='<div id="final"><div class="ey">Your agreement</div><h1>This is what will be installed in your home</h1><p class="line">Tick each room once you have seen it. When every room is ticked, agree that this is what will be made and installed.</p>'
          +'<div class="rooms">'+R.map(function(r, i){ return '<button class="rr'+(ticked[i] ? ' done' : '')+'" data-room="'+i+'"><div class="im"'+(r.render ? ' style="background-image:url(\''+esc(r.render)+'\')"' : '')+'></div><span><b>'+esc(r.cap)+'</b></span><span class="ok">'+(ticked[i] ? 'Seen ✓' : 'To see')+'</span></button>'; }).join('')+'</div>'
          +'<button class="cta" id="agreeBtn"'+(left ? ' disabled' : '')+'>I agree: this is what will be installed in my home</button><div class="thanks">'+(D.preview ? 'This is a preview: in the customer\'s app, this records their agreement.' : 'Thank you. Your agreement is recorded, and we will build your home as this deck shows.')+'</div>'
          +'<p class="note" style="margin-top:8px">'+(left ? plural(left, 'room')+' still to see' : 'Every room seen.')+'</p></div>';
      } else {
        var r=R[s.i], u=unitSel && r.units[unitSel];
        h='<div class="ey">Room '+(s.i+1)+' of '+R.length+'</div><h1>'+esc(r.cap)+'</h1><p class="line">'+esc(roomLine(r))+'</p>'+detail()
          +(u ? '<div class="unit"><span><b>Unit '+esc(unitSel.split('-').pop())+' · '+esc(u.name)+'</b><small>'+esc(u.size)+(u.line ? ' · '+esc(u.line) : '')+'</small></span><button data-clear-unit aria-label="Show every material">×</button></div>' : '')
          +r.groups.map(function(g){ return '<div class="grp"><h3>'+esc(g.name)+'</h3><div class="tiles">'+g.items.map(tile).join('')+'</div></div>'; }).join('')
          +(D.customer ? '<div class="okbar"><label><input type="checkbox" data-ok="'+s.i+'"'+(ticked[s.i] ? ' checked' : '')+'> This room is what I want</label><button class="go" data-next>'+(s.i<R.length-1 ? 'Next room →' : 'Agreement →')+'</button></div>' : '');
      }
      var keep=$('#rail').scrollTop; $('#rail').innerHTML=h; $('#rail').scrollTop=keep;
      // the selected material, and the materials of the selected unit
      $$('.tile').forEach(function(t){ var k=+t.dataset.m; t.classList.toggle('on', k===sel || (!!unitSel && M[k].tags.indexOf(unitSel)>=0)); t.classList.toggle('off', !!unitSel && M[k].tags.indexOf(unitSel)<0); });
    }
    function detail(){
      if(sel==null) return '';
      var m=M[sel], cr=m.credit, facts=[];
      if(m.maker) facts.push(m.maker);
      if(screens[cur].type==='home'){ var rs=D.home.rooms[sel]; if(rs) facts.push(rs.length>2 ? plural(rs.length, 'room') : rs.join(' and ')); }
      else if(m.tags.length) facts.push('On '+plural(m.tags.length, 'unit'));
      if(m.places.length) facts.push(m.places.join(', '));
      if(m.qty && m.unit) facts.push(m.qty+' '+m.unit+(m.qty>1 && !/s$/.test(m.unit) && !/^(no\.|m|sq ft)$/.test(m.unit) ? 's' : ''));
      if(m.code) facts.push(m.code); if(m.part) facts.push('Part '+m.part);
      var credit='';
      if(cr){ if(!D.customer) credit='Picture: '+(D.SOURCE[cr.source]||cr.source)+(cr.match && cr.match!=='exact' ? ', '+(D.MATCH[cr.match]||cr.match) : '')+(cr.title ? ' ('+esc(cr.title)+')' : '');
        else if(cr.match==='placeholder') credit='Illustration.';
        else if(cr.match && cr.match!=='exact') credit='The picture shows the kind fitted.'; }
      return '<div class="det"><button class="dx" data-close aria-label="Close">×</button>'+pic(m)+'<div class="info"><div class="ey">'+esc(m.kind || '')+'</div><h2>'+esc(m.name)+'</h2>'
        +(m.note ? '<p>'+esc(m.note)+'</p>' : '')+(facts.length ? '<div class="facts">'+facts.map(function(f){ return '<span>'+esc(f)+'</span>'; }).join('')+'</div>' : '')
        +(credit ? '<div class="credit">'+credit+'</div>' : '')+'</div></div>';
    }
    function strip(){
      $('#strip').innerHTML=screens.map(function(s, n){
        if(s.type==='home') return '<button class="rm home" data-go="'+n+'"><div class="im"'+(D.hero ? ' style="background-image:url(\''+esc(D.hero)+'\')"' : '')+'></div><span>Your home</span></button>';
        if(s.type==='agree') return '<button class="rm" data-go="'+n+'"><div class="im" style="background:#E71C24;display:flex;align-items:center;justify-content:center;color:#fff;font:900 20px Lato">✓</div><span>Agree</span></button>';
        var r=R[s.i]; return '<button class="rm'+(ticked[s.i] ? ' done' : '')+'" data-go="'+n+'"><div class="im"'+(r.render ? ' style="background-image:url(\''+esc(r.render)+'\')"' : '')+'></div><span>'+esc(r.cap)+'</span></button>';
      }).join('');
    }
    function marks(){ $$('#strip .rm').forEach(function(b, n){ b.classList.toggle('on', n===cur); if(n===cur) b.scrollIntoView({ block:'nearest', inline:'nearest' }); }); $('.navb.prev').disabled=cur===0; $('.navb.next').disabled=cur===screens.length-1; }
    function go(n){
      n=Math.max(0, Math.min(screens.length-1, n)); if(n===cur) return; cur=n; sel=null; unitSel=null;
      frame(); $('#rail').scrollTop=0; rail(); marks(); post({ type:'sc:deck-page', page:n });
    }
    function pick(k){
      sel=sel===k ? null : k; unitSel=null;
      if(sel!=null && screens[cur].type==='room' && M[sel].tags.length){ var v=bestView(M[sel].tags); if(v && (view==='3d' || !$$('#layers .layer[data-view="'+view+'"] .u').some(function(u){ return M[sel].tags.indexOf(u.dataset.tag)>=0; }))) setView(v); }
      light(); caption(); rail(); if(sel!=null) $('#rail').scrollTop=0;
    }
    function pickUnit(tag){ unitSel=unitSel===tag ? null : tag; sel=null; light(); caption(); rail(); }
    function tick(i, on){ ticked[i]=on; strip(); marks(); post({ type:'sc:deck-rooms', ticked:Object.keys(ticked).filter(function(k){ return ticked[k]; }).map(Number) }); }

    // ---- taps, hover, keys and swipes
    document.addEventListener('click', function(e){
      var t=e.target, b;
      if((b=t.closest('[data-go]'))){ go(+b.dataset.go); return; }
      if((b=t.closest('[data-room]'))){ go(1+(+b.dataset.room)); return; }
      if((b=t.closest('#seg button'))){ setView(b.dataset.view); return; }
      if(t.closest('[data-close]')){ pick(sel); return; }
      if(t.closest('[data-clear-unit]')){ pickUnit(unitSel); return; }
      if(t.closest('[data-next]')){ go(cur+1); return; }
      if((b=t.closest('[data-m]'))){ pick(+b.dataset.m); return; }
      if((b=t.closest('svg .u'))){ pickUnit(b.dataset.tag); return; }
      if(t.id==='agreeBtn' && !t.disabled){ $('#final').classList.add('agreed'); post({ type:'sc:deck-agree', at:new Date().toISOString(), rooms:R.length }); }
    });
    document.addEventListener('change', function(e){ var c=e.target.closest('[data-ok]'); if(c) tick(+c.dataset.ok, c.checked); });
    // a material under the pointer lights its units in the drawing showing, without choosing it
    document.addEventListener('mouseover', function(e){ var b=e.target.closest('.tile'); if(b && view && view!=='3d') light(M[+b.dataset.m].tags); });
    document.addEventListener('mouseout', function(e){ if(e.target.closest('.tile')) light(); });
    $('.navb.prev').onclick=function(){ go(cur-1); }; $('.navb.next').onclick=function(){ go(cur+1); };
    document.addEventListener('keydown', function(e){
      if(e.key==='Escape'){ if(sel!=null) pick(sel); else if(unitSel) pickUnit(unitSel); return; }
      if(e.key==='ArrowRight' || e.key==='PageDown') go(cur+1); if(e.key==='ArrowLeft' || e.key==='PageUp') go(cur-1);
    });
    var x0=null, y0=null; $('#frame').addEventListener('touchstart', function(e){ x0=e.touches[0].clientX; y0=e.touches[0].clientY; }, { passive:true });
    $('#frame').addEventListener('touchend', function(e){ if(x0==null) return; var dx=e.changedTouches[0].clientX-x0, dy=e.changedTouches[0].clientY-y0; x0=null;
      if(Math.abs(dx)>60 && Math.abs(dx)>Math.abs(dy)*1.4 && !e.target.closest('.seg')) go(cur+(dx<0 ? 1 : -1)); });
    strip(); go(0);
  }

  /* ---------------- presenting it, and keeping it as one file ---------------- */
  // every picture in the page made part of it (the room views are already; the swatches, pictures and furniture are files)
  async function inline(doc){
    const urls=[...new Set([...doc.matchAll(/(?:src="|url\(')((?!data:|https?:)[^"')]+)/g)].map(m=>m[1]))], map={};
    await Promise.all(urls.map(async u=>{ try{ const r=await fetch(u); if(!r.ok) return; const b=await r.blob();
      map[u]=await new Promise(res=>{ const f=new FileReader(); f.onload=()=>res(f.result); f.readAsDataURL(b); }); }catch(e){} }));
    // the pictures the pop-up card shows are in the deck's data too
    return doc.replace(/(src="|url\(')((?!data:|https?:)[^"')]+)/g, (m, p, u)=>map[u] ? p+map[u] : m)
      .replace(/"img":"((?!data:|https?:)[^"]+)"/g, (m, u)=>map[u] ? `"img":"${map[u]}"` : m);
  }
  let M=null;
  function open(){
    M=model(); if(!M){ alert('Nothing to show yet: add units to the plan first.'); return; }
    let m=document.getElementById('mdeckModal'); if(!m){ m=document.createElement('div'); m.id='mdeckModal'; document.body.appendChild(m); }
    m.style.cssText='position:fixed;inset:0;z-index:100001;background:#1b1d21;display:flex;flex-direction:column';
    const btn='border:none;border-radius:8px;padding:8px 14px;font:800 12px Inter,Arial;cursor:pointer';
    m.innerHTML=`<div style="display:flex;justify-content:space-between;align-items:center;gap:8px;background:#16181c;padding:8px 14px;flex-wrap:wrap">
        <div style="color:#cdd2da;font:700 12px Inter,Arial">Material deck · ${esc(M.customer || 'customer')} <span style="color:#7f8794;font-weight:400">· ${M.rooms.length} rooms · ${esc(M.version.locked ? 'locked version '+M.version.n : 'draft, not locked')} · ${M.pictures ? `${M.pictures} pictures in the image library` : 'no image library in this catalogue: colours and drawings'}</span></div>
        <div style="display:flex;gap:8px">
          <button data-md="designer" style="${btn};background:#fff;color:#1b1d21">Present</button>
          <button data-md="customer" style="${btn};background:#3a3f47;color:#fff" title="The phone view: a tick on each room and the agreement, as the customer's app will show it">As the customer sees it</button>
          <button data-md="download" style="${btn};background:#3a3f47;color:#fff">Download</button>
          <button data-md="close" style="${btn};background:#EB2629;color:#fff">Close</button>
        </div></div>
      <div id="mdeckStage" style="flex:1;display:flex;justify-content:center;overflow:hidden"><iframe id="mdeckFrame" style="flex:1;max-width:100%;border:0;background:#faf9f5"></iframe></div>`;
    const fr=m.querySelector('#mdeckFrame'), show=customer=>{ fr.style.maxWidth=customer ? '400px' : '100%'; fr.style.margin=customer ? '14px 0' : '0'; fr.style.borderRadius=customer ? '18px' : '0';
      fr.srcdoc=html(M, { customer, preview:true }); m.querySelectorAll('[data-md="designer"],[data-md="customer"]').forEach(b=>{ const on=(b.dataset.md==='customer')===customer; b.style.background=on ? '#fff' : '#3a3f47'; b.style.color=on ? '#1b1d21' : '#fff'; }); };
    m.querySelector('[data-md="designer"]').onclick=()=>show(false);
    m.querySelector('[data-md="customer"]').onclick=()=>show(true);
    m.querySelector('[data-md="close"]').onclick=()=>m.remove();
    m.querySelector('[data-md="download"]').onclick=async e=>{ const b=e.currentTarget; b.textContent='Packing…';
      const doc=await inline(html(M, { customer:false })), a=document.createElement('a');
      a.href=URL.createObjectURL(new Blob([doc], { type:'text/html' })); a.download=`Material-deck-${String(M.customer||'home').replace(/[^A-Za-z0-9]+/g, '-')}${M.version.locked ? '-v'+M.version.n : '-draft'}.html`;
      document.body.appendChild(a); a.click(); a.remove(); b.textContent='Download'; };
    show(false);
  }
  // beside the 2D drawings on the panel
  function sidebarButton(){
    if(document.getElementById('mdeckOpen')) return;
    const anchor=[...document.querySelectorAll('button')].find(b=>/SCDrawings\.open/.test(b.getAttribute('onclick')||'')); if(!anchor) return;
    const b=document.createElement('button'); b.id='mdeckOpen'; b.className='btn ghost'; b.style.marginTop='7px'; b.textContent='Material deck';
    b.title='Room by room, for the customer: each room in 3D, its plan and walls, and every finish, handle and fitting in it';
    b.onclick=()=>open(); anchor.parentNode.insertBefore(b, anchor.nextSibling);
  }
  if(typeof document!=='undefined' && document.readyState!=='loading') setTimeout(sidebarButton, 0);
  else if(typeof document!=='undefined') document.addEventListener('DOMContentLoaded', sidebarButton);

  window.SCMaterialDeck={ model, html, open, inline };
})();
