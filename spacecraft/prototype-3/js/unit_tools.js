/* ===================== SpaceCraft Canvas: replace, copy and paste, undo =====================
   Three things a designer does all day, on the canvas:
   - Replace: a selected unit or piece of furniture lists the alternates the catalogue has for it, the best one
     marked Recommended, and swaps to one in a click, in place: back to the same wall, at the same grade, finish
     and brands. A catalogue unit is offered units of its own kind (same room and group, floor-standing or
     wall-mounted, a corner for a corner, a sink unit for a sink unit), so a wall unit with wood fronts can become
     the glass one of the same width; furniture is offered its own kind (sofas, beds, dining sets, TVs, tables,
     fridges). Each shows its size, the difference in price and whether it fits where it stands.
   - Copy and paste (Ctrl+C, Ctrl+V; Cmd on a Mac), or Duplicate in the panel: a copy goes right beside the unit,
     along its wall, the first free place either side; pasting again carries on along the run.
   - Undo (Ctrl+Z) and redo (Ctrl+Shift+Z or Ctrl+Y), also the arrows by the zoom: every change to the design
     (moves, deletes, replace, paste, finishes, grades, paint and services, Design reveal, Fit to budget, design
     chat) and, while the plan is a draft, to the plan. The steps start again when another home or another design
     option is opened, or the plan is finalized or reopened; a locked quotation can't be undone into.
   Loaded after js/homes.js, js/lock.js, js/options.js and the space rules. */
(function(){
  const esc=s=>String(s==null?'':s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const inr=n=>'₹'+Math.round(Math.abs(n)).toLocaleString('en-IN');
  const toast=(h,ms)=>{ if(window.SCHomes && SCHomes.toast) SCHomes.toast(h,ms); };
  const locked=()=>window.SCLock && SCLock.locked();
  const refuse=()=>toast('The quotation is locked: unlock it to change the design.', 5000);
  const FTMM=v=>Math.round(v*304.8);
  const defOf=g=>MODULES[g.getAttr('modType')]||{};
  const isMod=g=>!!(g && g.getAttr && g.getAttr('isModular'));
  const isPiece=g=>!!(g && g.hasName && g.hasName('sku') && !g.getAttr('prop'));
  const isProp=g=>!!(g && g.hasName && g.hasName('sku') && g.getAttr('prop'));
  const H=s=>s==='T'||s==='B';
  const live=g=>!!(g && g.getLayer && g.getLayer());

  /* ---------------- geometry ---------------- */
  // a unit's frame: centre, along its wall, out from its front
  const frame=g=>{ const r=g.rotation()*Math.PI/180; return { ax:Math.cos(r), ay:Math.sin(r), fx:-Math.sin(r), fy:Math.cos(r), rot:((Math.round(g.rotation())%360)+360)%360 }; };
  // the floor box of a w x d footprint (px) centred at (cx,cy), turned by rot (a multiple of 90)
  const boxAt=(cx, cy, w, d, rot)=>{ const t=(rot%180)!==0, W=t?d:w, D=t?w:d; return { x:cx-W/2, y:cy-D/2, w:W, h:D }; };
  const overlap=(a,b,e)=>{ e=e||1; return a.x<b.x+b.w-e && a.x+a.w>b.x+e && a.y<b.y+b.h-e && a.y+a.h>b.y+e; };
  const inRoom=(b, room, tol)=>{ const t=(tol==null?0.25:tol)*FT; return b.x>=room.x()-t && b.y>=room.y()-t && b.x+b.w<=room.x()+room.width()+t && b.y+b.h<=room.y()+room.height()+t; };
  // what a unit stands on and how high it reaches (ft), to tell a wall unit from the base unit under it
  const span=def=>{ const m=def.mountFt||0; return [m, m+(def.heightFt||1)]; };
  const spanN=g=>{ const d=defOf(g), m=d.mountFt||0; return [m, m+((g.getAttr && g.getAttr('hft'))||d.heightFt||1)]; };   // as it is made (its height)
  const solidMod=g=>{ const d=defOf(g); return !['hob','sink','chimney','hlslab','hlvtop','hlboard','hlcurtain'].includes(d.d2); };   // a curtain or blind hangs at the window: it never stops a unit
  // what a footprint would hit: catalogue units that share its height (not the one being replaced), and on the
  // floor, furniture (not props, not rugs)
  function hits(box, vspan, skip, e){                                                        // e: px two may overlap (2, about 23 mm, unless said)
    const mods=layer.find('.modular').filter(g=>!skip.includes(g) && solidMod(g)).filter(g=>{ const [a,b]=spanN(g); return a<vspan[1]-0.05 && b>vspan[0]+0.05; });
    const floor=vspan[0]<1.5 ? layer.find('.sku').filter(n=>!skip.includes(n) && !n.getAttr('prop') && !((n.getAttr('mountFt')||0)>1.5)) : [];
    return mods.concat(floor).filter(n=>overlap(box, boxOf(n), e==null ? 2 : e));
  }

  // the room's openings it may not stand in: a doorway (and the floor in front of a sliding door or an opening),
  // a swing door's sweep, and for anything reaching above a sill, a window on the wall it stands against
  function blocked(box, room, vs){
    if(!room) return false;
    const R={ x:room.x(), y:room.y(), w:room.width(), h:room.height() };
    return (room.openings||[]).some(o=>{
      const sd=o.getAttr('side'), c=o.getAttr('off'), w=o.getAttr('wpx'), type=o.getAttr('openType'), open=!!o.getAttr('open'), slide=!!o.getAttr('slide');
      const band=depth=>H(sd) ? { x:R.x+c-w/2, y: sd==='T' ? R.y : R.y+R.h-depth, w, h:depth } : { x: sd==='L' ? R.x : R.x+R.w-depth, y:R.y+c-w/2, w:depth, h:w };
      if(type==='door'){
        if(overlap(box, band((slide || open) ? 3*FT : 0.6*FT), 2)) return true;
        if(!slide && !open && window.SpaceRules && SpaceRules.inSwing && SpaceRules.inSwing(box, room, o)) return true;
        return false; }
      return vs[1] > (o.getAttr('sill')||3)+0.1 && vs[0] < (o.getAttr('head')||7) && overlap(box, band(1.5*FT), 2);   // a window
    });
  }

  /* ---------------- replace: the alternates ---------------- */
  // which catalogue units may stand in for one another
  const kindOf=role=>/Sink$/.test(role) ? 'sink' : /Hob$/.test(role) ? 'hob' : /BlindL$/.test(role) ? 'blindL' : /BlindR$/.test(role) ? 'blindR' : /Corner/.test(role) ? 'corner'
    : /Panel$/.test(role) ? 'panel'                                                       // a back or wall panel swaps for another panel, never a cabinet
    : /^(dresser|study|bedside)$/.test(role) ? role : 'plain';
  // a unit for one purpose (the microwave unit, an aqua unit, a slim pull-out, an open shelf): offered, never recommended
  const PURPOSE=/^(kMicro|kAqua|golaAqua|kTallPullout|golaTallPullout|golaPullout|shelfOpen|openWallShelf|vanityShelf|wardrobeOpen|wardrobeOpenDrawers)$/;
  // where it stands: on the floor, low on the wall (a vanity, a floating TV unit), or high (wall units, mirrors)
  const heightOf=h=>!(h.mount_mm>0) ? 'floor' : h.mount_mm<900 ? 'low' : 'high';
  const groupOf=h=>(h.room==='Living' && /Crockery|Display|Puja/.test(h.group)) ? 'Living storage' : h.room+' / '+h.group;
  const fixed=role=>/Filler|^loft|Loft$|loftSide|loftBase|^loft/.test(role||'');          // made to fit or to close a run: never swapped
  const classOf=h=>h && !fixed(h.role) ? [groupOf(h), heightOf(h), kindOf(h.role||'')].join('|') : null;
  const lineOf=role=>/^gola/.test(role||'') ? 'gola' : 'handle';
  const TAGS=h=>[h.glass ? 'Glass' : null, /^gola/.test(h.role) ? 'Handleless' : null, /Lift/.test(h.role) ? 'Lift-up' : null, /Sliding/.test(h.role) ? 'Sliding' : null,
    /Drawer/.test(h.role) ? 'Drawers' : null, /Pullout/.test(h.role) ? 'Pull-out' : null, /Aqua/.test(h.role) ? 'Aqua' : null, /Micro/.test(h.role) ? 'Microwave' : null,
    /Open/.test(h.role) ? 'Open' : null, /Overlay/.test(h.role) ? 'Overlay doors' : null, /Hanging/.test(h.role) ? 'Wall-hung' : null].filter(Boolean);
  // furniture: its own kind
  const FAMILY=[['sofa',/sofa|sectional/], ['chair',/accentChair/], ['bed',/(^|_)bed($|_)|bed_/], ['tv',/^tv$|_tv_/], ['table',/coffee|side_table/],
    ['dining',/dining_\d|^w_dining$/], ['fridge',/_frg_/], ['plant',/plant/], ['island',/island/]];
  // a piece approved later in SKU Creator has no telling id (hlf_<code>): its name says what it is
  const BY_NAME=[['sofa',/sofa|sectional|couch|settee/], ['chair',/armchair|lounge chair|accent chair/], ['bed',/\bbed\b/], ['tv',/\btv\b|television/], ['table',/coffee table|side table|cent(re|er) table/],
    ['dining',/dining (set|table)/], ['fridge',/refrigerator|fridge/], ['plant',/plant/], ['island',/island/]];
  const familyOf=id=>{ const f=FAMILY.find(([,re])=>re.test(id||'')); if(f) return f[0];
    const n=String(((SKUS[id]||{}).name) || ((SKU_META[id]||{}).n) || '').toLowerCase(), g=BY_NAME.find(([,re])=>re.test(n)); return g ? g[0] : null; };
  // closed to new designs in the catalogue (SKU Creator's catalogue): kept where it stands, never offered as a swap
  const closedPiece=k=>!!((((typeof SKU_META!=='undefined' ? SKU_META : window.SKU_META)||{})[k]||{}).hl||{}).closed;   // (SKU_META is the page's own, not on window)
  const pieceId=n=>{ const k=n.getAttr('skuId'), o=SKUS[k]; return (o && o.id) || k; };
  const pieceKeys=()=>{ const seen=new Set(), out=[];                                      // one key per piece (the reveal may point one id at another)
    Object.keys(SKUS).forEach(k=>{ const o=SKUS[k]; if(!o || o.discontinued || closedPiece(k) || /^prop_/.test(k) || ['_placement','Props'].includes(o.cat)) return; const id=o.id||k;
      if(id!==k && SKUS[id]) return; if(seen.has(id)) return; seen.add(id); out.push(k); }); return out; };

  // where a replacement would stand: its back where the old one's back is, centred, else lined up with either end
  function modPlacements(g, id, wft, dft){
    const d=MODULES[id], f=frame(g), Wo=g.getAttr('wft')*FT, Do=g.getAttr('dft')*FT, W=(wft||d.wFt)*FT, D=(dft||d.depthFt)*FT;
    const bx=g.x()-f.fx*Do/2, by=g.y()-f.fy*Do/2;                                         // the middle of its back
    return [0, (W-Wo)/2, -(W-Wo)/2].filter((s,i,a)=>a.indexOf(s)===i).map(s=>{ const cx=bx+f.fx*D/2+f.ax*s, cy=by+f.fy*D/2+f.ay*s; return { cx, cy, box:boxAt(cx, cy, W, D, f.rot) }; });
  }
  function piecePlacement(n, key){
    const o=SKUS[key], f=frame(n), room=roomOf(n), ob=boxOf(n), t=(f.rot%180)!==0, W=(t?o.d:o.w)*FT, D=(t?o.w:o.d)*FT, near=0.6*FT;
    let x=ob.x+ob.w/2-W/2, y=ob.y+ob.h/2-D/2;                                              // centred, unless it stood against a wall
    if(room){ const R={ x:room.x(), y:room.y(), x2:room.x()+room.width(), y2:room.y()+room.height() };
      if(ob.x-R.x<near) x=ob.x; else if(R.x2-(ob.x+ob.w)<near) x=ob.x+ob.w-W;
      if(ob.y-R.y<near) y=ob.y; else if(R.y2-(ob.y+ob.h)<near) y=ob.y+ob.h-D; }
    return { box:{ x, y, w:W, h:D } };
  }
  function alternates(g, only){
    if(isMod(g)){
      const d=defOf(g), h=d.hl, cls=classOf(h); if(!cls) return { list:[], why:fixed(h&&h.role) ? 'Made to fit the units beside it: it follows them.' : null };
      const grade=g.getAttr('grade'), brands=g.getAttr('brands')||{}, room=roomOf(g), vs=span(d), now=g.getAttr('price')||0;
      const sameLine=lineOf(h.role), Wmm=Math.round(g.getAttr('wft')*304.8), Dmm=Math.round((g.getAttr('dft')||d.depthFt)*304.8), Hmm=Math.round((g.getAttr('hft')||d.heightFt)*304.8);                    // the width it stands at (made to measure or not)
      // a kitchen unit on the kit's box (data/kitchen_kit.js: PD, 6 Dec 2026, "the changes should always, in the new structures,
      // be on the facade, not the structure itself"): its alternates are the box's other facades, one unit each, in the
      // kitchen's opening, not every unit of its class (361 for a base unit)
      const kf=window.SC_KITCHEN_FACADES ? SC_KITCHEN_FACADES(h.id) : null;
      // a facade V3 makes is V3's unit (js/v3_units.js: in MODULES with its catalogue record, not in the catalogue's items);
      // looked up in the items alone, every V3 layout was refused as "not a facade of this box" (PD, 12 Dec 2026: "I'm not
      // able to select the two-drawer system for this particular unit ... We need this interchangeability to be there")
      const itemOf=id=>HL_CATALOGUE.items.find(x=>x.id===id) || (MODULES[id] && MODULES[id].v3 && MODULES[id].hl ? Object.assign({}, MODULES[id].hl, { id }) : null);
      const pool=only ? only.map(o=>Object.assign({}, itemOf(o.id), { facade:o.label })).filter(x=>x.id)      // the kitchen's opening: named units
        : kf ? kf.others.map(o=>Object.assign({}, itemOf(o.id), { facade:o.label })).filter(x=>x.id)
        : HL_CATALOGUE.items.filter(x=>x.id!==h.id && classOf(x)===cls);
      const list=pool.filter(x=>MODULES[x.id] && !MODULES[x.id].discontinued && !x.discontinued && !x.closed).map(x=>{
        // auto-fit (PD, 6 Dec 2026: "it just shrunk in width completely ... It should ideally auto-fit in width and length
        // itself also, so that it fits in that space"): one made to measure is made to the space the old one stood in, its
        // width and its depth, the largest its sizes allow inside it (a gap under 25 mm is fitting tolerance)
        const dd=MODULES[x.id], fitTo=(ax, want, own)=>{ if(!(window.HL_SIZES && HL_SIZES(dd, ax))) return null; const s=HL_SNAP(dd, ax, want, 'down'); return s && want-s<=25 && s!==own ? s : null; };
        const carry=fitTo('w', Wmm, x.w_mm), dCarry=fitTo('d', Dmm, x.d_mm);
        // and its height where it can be made at the height the old one stood at (a tall under its loft, a wall unit in its row)
        const hCarry=(()=>{ if(!(window.HL_SIZES && HL_SIZES(dd, 'h'))) return null; const s=HL_SNAP(dd, 'h', Hmm); return s && Math.abs(s-Hmm)<=25 && s!==x.h_mm ? s : null; })();
        const vsp=hCarry ? [dd.mountFt||0, (dd.mountFt||0)+hCarry/304.8] : span(dd);
        const wFt=carry ? carry/304.8 : dd.wFt, wMm=carry || x.w_mm, dFt=dCarry ? dCarry/304.8 : dd.depthFt, price=unitPrice(dd, wFt, hCarry ? hCarry/304.8 : dd.heightFt, dFt, grade, brands, g.getAttr('finish'));
        const spots=modPlacements(g, x.id, wFt, dFt), ok=spots.find(p=>(!room || inRoom(p.box, room)) && !hits(p.box, vsp, [g]).length && !blocked(p.box, room, vsp));
        const by=ok ? null : (()=>{ const p=spots[0]; if(room && !inRoom(p.box, room)) return 'outside the room'; const h=hits(p.box, vsp, [g])[0];   // what stops it, said
          if(h) return `hits ${(defOf(h).hl||{}).code || defOf(h).n || 'a piece'}`; return blocked(p.box, room, vsp) ? 'in front of a door or window' : null; })();
        const dw=carry && Math.abs(wMm-Wmm)<=25 ? 0 : wMm-Wmm, line=lineOf(x.role)===sameLine;
        // carcass first, facade on it (PD, 13 Dec 2026: "if I have laid out a certain carcase structure, all the changes I do
        // must be within that structure ... To change carcase is a separate flow"): Replace offers a facade on this carcass,
        // made at its width (within one 5 mm step); another width is another carcass, sized first with the width field
        const same=Math.abs(wMm-Wmm)<=5;
        if(!same) return { id:x.id, name:x.facade || x.name, code:x.code, w:wMm, d:x.d_mm, h:x.h_mm, price, delta:price-now, tags:TAGS(x), fits:false, at:null, icon:x.icon, canRec:false,
          fit:`Another carcass: made ${wMm} mm, this one is ${Wmm} mm. Change its width first, then the facade`, score:-200 - Math.abs(wMm-Wmm)/10 };
        const fit = ok ? (dw===0 ? (carry ? `Same width: made ${carry} wide` : 'Same width') : dw<0 ? `${-dw} mm narrower: leaves a gap` : 'Wider: fits the space') : (dw>0 ? `Wider by ${dw} mm: no room for it here` : `Does not fit here${by ? `: ${by}` : ''}`);
        return { id:x.id, name:x.facade ? `${x.facade}${carry ? `, ${carry} wide` : ''}` : carry && window.HL_NAME ? HL_NAME(dd, wFt) : x.name, code:x.code, w:wMm, d:dCarry || x.d_mm, h:x.h_mm, wft:carry ? wFt : null, dft:dCarry ? dFt : null, hft:hCarry ? hCarry/304.8 : null, price, delta:price-now, tags:TAGS(x).concat(line ? [] : [lineOf(x.role)==='gola' ? 'Other line: handleless' : 'Other line: with handles'], carry ? ['Made to measure'] : []),
          fits:!!ok, at:ok, fit, icon:x.icon, canRec:!!ok && line && dw>=0 && !PURPOSE.test(x.role),
          score:(ok?100:0) + (dw===0?40:dw>0?25:-10) + (line?20:0) - (PURPOSE.test(x.role)?15:0) - Math.abs(price-now)/2000 };
      });
      return { list:rank(list, g), now:{ name:kf ? `${kf.label} (${kf.box})` : h.name, w:h.w_mm, d:h.d_mm, icon:h.icon, price:now }, kit:kf };
    }
    if(isPiece(g)){
      const id=pieceId(g), fam=familyOf(id); if(!fam) return { list:[], why:null };
      const now=g.getAttr('price')||0, o0=SKUS[g.getAttr('skuId')]||{}, room=roomOf(g);
      const list=pieceKeys().filter(k=>(SKUS[k].id||k)!==id && familyOf(SKUS[k].id||k)===fam).map(k=>{
        const o=SKUS[k], p=piecePlacement(g, k), vs=[g.getAttr('mountFt')||0, (g.getAttr('mountFt')||0)+(o.h||2)], ok=(!room || inRoom(p.box, room)) && !hits(p.box, vs, [g]).filter(n=>!(n.hasName('sku') && /diningChair/.test(n.getAttr('skuId')||''))).length && !blocked(p.box, room, vs);
        const area=o.w*o.d-(o0.w||0)*(o0.d||0);
        return { key:k, name:o.name, w:FTMM(o.w), d:FTMM(o.d), price:o.price, delta:o.price-now, tags:[], fits:ok, at:ok ? p : null, img:o.perspURL, canRec:ok,
          fit: ok ? (Math.abs(area)<0.5 ? 'Same size' : area<0 ? 'Smaller: fits' : 'Larger: fits') : 'Too big for this spot',
          score:(ok?100:0) - Math.abs(area)*2 - Math.abs(o.price-now)/5000 };
      });
      return { list:rank(list, g), now:{ name:o0.name || g.getAttr('skuName'), w:FTMM(o0.w||0), d:FTMM(o0.d||0), img:o0.perspURL, price:now } };
    }
    if(isProp(g)){                                                                            // a styling prop: any other prop, those for the same place first
      const id=g.getAttr('skuId'), zone=((SKU_META[id]||{}).hl||{}).zone, o0=SKUS[id]||{};
      const list=Object.keys(SKUS).filter(k=>k!==id && SKU_META[k] && SKU_META[k].c==='Props' && !SKUS[k].discontinued && !closedPiece(k)).map(k=>{ const o=SKUS[k], z=(SKU_META[k].hl||{}).zone;
        return { key:k, name:o.name, w:FTMM(o.w), d:FTMM(o.d), price:0, delta:0, tags:[], fits:true, at:{ box:Object.assign({}, boxOf(g)) }, img:o.perspURL, canRec:z===zone,
          fit:z===zone ? 'Made for the same place' : `Usually in the ${z==='bath' ? 'bathroom' : z}`, score:(z===zone ? 50 : 0) - Math.abs(o.w*o.d-(o0.w||0)*(o0.d||0)) }; });
      list.sort((p,q)=>q.score-p.score);
      return { list, now:{ name:o0.name || g.getAttr('skuName'), w:FTMM(o0.w||0), d:FTMM(o0.d||0), img:o0.perspURL, price:0 } };
    }
    return { list:[] };
  }
  // the best that fits is recommended; over the budget, the cheaper ones come first
  function rank(list){
    let over=false; try{ const q=quoteTotals(); over=q.budget && q.payable>q.budget; }catch(e){}
    list.forEach(a=>{ if(over) a.score-=a.delta>0 ? 30 : -10; });
    list.sort((p,q)=>q.score-p.score);
    const best=list.find(a=>a.canRec);                                                        // a unit: same line, no narrower, not a one-purpose unit
    if(best){ best.rec=true; best.why = best.fit==='Same width' ? 'Same width: drops into the run' : over && best.delta<0 ? 'Fits, and brings the quote nearer the budget' : 'Fits where it stands'; }
    return list;
  }

  window.SC_UNIT_TOOLS={ alternates:(g, only)=>alternates(g, only), replace:(g, a)=>replace(g, a) };      // the kitchen panel (js/kitchen_kit.js) changes facades with them
  /* ---------------- replace: the swap ---------------- */
  function replace(g, a){
    if(locked()) return refuse();
    if(!live(g)) return;
    let n;
    // a unit that doesn't fit where the old one stood isn't laid over its neighbours: on 02's kitchen a 900 glass wall
    // unit swapped in for a 525 stood 188 mm inside the unit beside it (PD, 14 Oct 2026). Make room first
    if(isMod(g) && a.fits===false && /^Another carcass/.test(a.fit||'')){ toast(`${esc(a.name)} is ${esc(a.fit.charAt(0).toLowerCase()+a.fit.slice(1))}.`, 7000); return; }
    if(isMod(g) && a.fits===false){ toast(`${esc(a.name)} doesn't fit here: ${esc(String(a.fit||'').toLowerCase()||'no room for it')}. Make room first (narrow or take out the unit beside it), then replace.`, 7000); return; }
    if(isMod(g)){
      const at=a.at || modPlacements(g, a.id, a.wft, a.dft)[0], attrs={ finish:g.getAttr('finish'), grade:g.getAttr('grade'), brands:Object.assign({}, g.getAttr('brands')||{}) }, rot=g.rotation(), was=defOf(g).n;
      addModule(a.id); n=layer.find('.modular').slice(-1)[0];
      n.setAttrs(attrs); if(a.wft){ n.setAttr('wft', a.wft); n.offsetX(a.wft*FT/2); }               // made to the width the old one stood at
      if(a.dft){ n.setAttr('dft', a.dft); n.offsetY(a.dft*FT/2); }                                  // and its depth
      if(a.hft) n.setAttr('hft', a.hft);                                                             // and its height
      n.rotation(rot); n.position({ x:at.cx, y:at.cy }); redrawModule(n); repriceModule(n);
      g.destroy();
      toast(`${esc(was)} replaced with ${esc(a.name)} (${a.delta>=0?'+':'-'}${inr(a.delta)}).${a.fits ? '' : ' It does not fit where it stands: move it into place.'} Ctrl+Z undoes it.`, 6000);
    } else {
      const at=a.at || piecePlacement(g, a.key), ob=boxOf(g), was=g.getAttr('skuName');
      const keep={ accepted:!!g.getAttr('accepted'), mountFt:g.getAttr('mountFt')||0, fridgeBay:!!g.getAttr('fridgeBay'), prop:!!g.getAttr('prop') }, rot=g.rotation();
      // props standing on it go with it when they still stand on the new one
      const props=layer.find('.sku').filter(p=>p.getAttr('prop') && (p.getAttr('mountFt')||0)>0.5 && (()=>{ const b=boxOf(p), cx=b.x+b.w/2, cy=b.y+b.h/2; return cx>ob.x && cx<ob.x+ob.w && cy>ob.y && cy<ob.y+ob.h; })());
      addSku(a.key, keep.accepted); n=layer.find('.sku').slice(-1)[0];
      n.rotation(rot); if(keep.mountFt) n.setAttr('mountFt', keep.mountFt); if(keep.fridgeBay) n.setAttr('fridgeBay', true); if(keep.prop) n.setAttr('prop', true);
      const b=boxOf(n); n.position({ x:n.x()+(at.box.x+at.box.w/2)-(b.x+b.w/2), y:n.y()+(at.box.y+at.box.h/2)-(b.y+b.h/2) });
      const nb=boxOf(n); props.forEach(p=>{ const pb=boxOf(p), cx=pb.x+pb.w/2, cy=pb.y+pb.h/2; if(!(cx>nb.x && cx<nb.x+nb.w && cy>nb.y && cy<nb.y+nb.h)) p.destroy(); });
      g.destroy();
      toast(`${esc(was)} replaced with ${esc(a.name)}${keep.prop ? ' (styling, not in the quote)' : ` (${a.delta>=0?'+':'-'}${inr(a.delta)})`}.${a.fits ? '' : ' It is bigger than the space it stood in: move it into place.'} Ctrl+Z undoes it.`, 6000);
    }
    listOpen=n; selectNode(n);
    if(isMod(n) && window.HL_KITCHEN_LINES){ const rm=roomOf(n); if(rm && rm.getAttr('rtype')==='kitchen') try{ HL_KITCHEN_LINES(rm); selectNode(n); }catch(e){} }   // on the wall row's line, a tall at the base row's depth (js/kitchen_kit.js)
    updateSummary(); layer.batchDraw();
    if(typeof refresh3DIfActive==='function') refresh3DIfActive();
  }

  /* ---------------- the panel: Replace and Duplicate beside Delete ---------------- */
  const CSS=`
  #prop .ut{ margin:10px 0 8px; }
  #prop .ut-row{ display:flex; gap:6px; }
  #prop .ut-row .btn{ flex:1; margin:0; justify-content:center; }
  #prop .ut-list{ margin-top:8px; border:1px solid #e3e6ec; border-radius:10px; max-height:360px; overflow:auto; }
  #prop .ut-h{ padding:7px 10px; font-size:10.5px; font-weight:800; letter-spacing:.04em; text-transform:uppercase; color:#8a8f96; background:#FAF9F5; border-bottom:1px solid #eef0f4; }
  #prop .ut-a{ display:flex; gap:9px; align-items:center; padding:8px 10px; border-bottom:1px solid #f2f3f6; cursor:pointer; background:#fff; width:100%; text-align:left; border-left:none; border-right:none; border-top:none; font-family:inherit; }
  #prop .ut-a:hover{ background:#f7f9fd; } #prop .ut-a.now{ cursor:default; background:#EAF4FB; } #prop .ut-a.no{ opacity:.72; }
  #prop .ut-t{ width:46px; height:40px; flex:none; border-radius:6px; background:#f4f5f7; display:flex; align-items:center; justify-content:center; overflow:hidden; }
  #prop .ut-t svg{ width:44px; height:38px; } #prop .ut-t img{ max-width:46px; max-height:40px; object-fit:contain; }
  #prop .ut-n{ flex:1; min-width:0; font-size:11.5px; font-weight:700; color:#1c1e24; line-height:1.3; }
  #prop .ut-n small{ display:block; font-weight:500; color:#646363; font-size:10.5px; margin-top:1px; }
  #prop .ut-p{ font-size:11px; font-weight:800; white-space:nowrap; color:#284180; text-align:right; } #prop .ut-p.up{ color:#b3261e; } #prop .ut-p.dn{ color:#1d7a46; }
  #prop .ut-g{ display:inline-block; font-size:9.5px; font-weight:800; border-radius:5px; padding:1px 5px; margin:2px 3px 0 0; background:#eef0f4; color:#33363d; }
  #prop .ut-g.rec{ background:#E71C24; color:#fff; } #prop .ut-g.warn{ background:#fff1e6; color:#9a4a12; }
  #prop .ut-e{ padding:10px; font-size:11.5px; color:#646363; }
  #prop .ut-disc{ margin-bottom:8px; padding:8px 10px; border-radius:9px; background:#fff1ef; border:1px solid #f3c9c4; color:#b3261e; font-size:11.5px; font-weight:700; line-height:1.4; }
  .ed-zoombar .ut-z{ font-size:15px; } .ed-zoombar .ut-z:disabled{ opacity:.35; cursor:default; }`;
  const st=document.createElement('style'); st.textContent=CSS; document.head.appendChild(st);
  let listOpen=null, shutFor=null;                                                         // the unit whose Replace list is open; one whose list was shut by hand
  // discontinued in the catalogue (SKU Creator retired it; js/catalogue_sync.js): drawn, but not to be quoted
  const discontinued=g=>isMod(g) ? !!defOf(g).discontinued : (isPiece(g) || isProp(g)) ? !!(SKUS[g.getAttr('skuId')]||{}).discontinued : false;
  function tools(){
    if(window.SC_HEADLESS) return;                                                                   // no panel headless: its Replace list tests every piece of the kind for fit (15 Nov 2026: V2's 920 sofas made each first design 1.6 times as long)
    const g=selected, el=document.getElementById('prop'); if(!el || !g || !(isMod(g) || isPiece(g) || isProp(g))) return;
    if(isMod(g) && !defOf(g).hl) return;                                                   // the hob, sink and chimney: brands, above
    const del=el.querySelector('.btn.danger'); if(!del) return;
    const alt=alternates(g), n=alt.list.length, gone=discontinued(g);
    if(gone && n && listOpen!==g && shutFor!==g) listOpen=g;                                   // a discontinued unit opens on what can replace it
    const open=listOpen===g;
    const box=document.createElement('div'); box.className='ut';
    box.innerHTML=(gone ? `<div class="ut-disc">Discontinued in the catalogue: replace it${n ? ' with one of the alternates below' : ''} before the quotation is locked.</div>` : '') + `<div class="ut-row"><button class="btn" data-ut="rep" ${n?'':'disabled'} title="${n?'Swap this for one of the catalogue\'s alternates, in place':esc(alt.why||'No alternates in the catalogue yet')}">&#8644; Replace${n?` · ${n}`:''}</button>`
      + `<button class="btn" data-ut="dup" title="A copy beside it (Ctrl+C, Ctrl+V)">&#10697; Duplicate</button></div>`
      + (open && n ? listHtml(alt) : '');
    el.insertBefore(box, del);
    box.querySelector('[data-ut="rep"]').onclick=()=>{ listOpen = listOpen===g ? null : g; shutFor = listOpen ? null : g; renderProps(); };
    box.querySelector('[data-ut="dup"]').onclick=()=>{ copy(true); paste(); };
    box.querySelectorAll('[data-alt]').forEach(b=>b.onclick=()=>replace(g, alt.list[+b.dataset.alt]));
    if(open && n) SC_LIST_SEARCH(box.querySelector('.ut-list'), { rows:'button.ut-a', key:'rep:'+((defOf(g)||{}).hl||{}).group });
  }
  const thumb=a=>a.icon ? `<span class="ut-t">${a.icon}</span>` : a.img ? `<span class="ut-t"><img src="${a.img}" alt="" loading="lazy"></span>` : `<span class="ut-t"></span>`;
  /* ---------------- a search box over a long list (PD, 21 Oct 2026: "Beds have 170 options. I should have an option to
     search here in the replace tool") ----------------
     Over the Replace list here, the 3D card's lists (js/edit3d.js) and a store appliance's others (js/room_finish.js):
     every word must be in the row (its name, size, code, tags); a number of 3 or 4 digits matches a size within 10%
     ("king 1800", "storage", "walnut 600"). Rows hide in place, so a click still swaps the one it shows. The words stay
     while the list is drawn again. */
  const SEARCH_Q={};
  if(!document.getElementById('scLsCss')){ const st2=document.createElement('style'); st2.id='scLsCss';
    st2.textContent=`.sc-ls{ display:block; width:100%; box-sizing:border-box; margin:6px 0 4px; padding:8px 10px; border:1px solid #d8dade; border-radius:8px; font:600 12px Inter,Arial,sans-serif; color:#1c1e24; background:#fff; position:sticky; top:0; z-index:2; }
      .sc-ls:focus{ outline:none; border-color:#284180; box-shadow:0 0 0 3px rgba(40,65,128,.14); } .sc-ls-n{ font-size:11px; color:#646363; margin:0 0 4px; min-height:0; }`;
    document.head.appendChild(st2); }
  window.SC_LIST_SEARCH=function(list, o){
    if(!list || list.querySelector('.sc-ls')) return; o=o||{};
    const rows=[...list.querySelectorAll(o.rows||'button')]; if(rows.length<(o.min||8)) return;
    const box=document.createElement('input'); box.type='search'; box.className='sc-ls'; box.placeholder=`Search ${rows.length}: a word or a size, e.g. king 1800, storage`;
    box.value=SEARCH_Q[o.key]||''; const note=document.createElement('div'); note.className='sc-ls-n';
    const text=r=>(r.textContent+' '+(r.title||'')).toLowerCase().replace(/[₹−+-]\s?[\d,]+/g, ' ');     // prices are not sizes
    const run=()=>{ const words=box.value.trim().toLowerCase().split(/\s+/).filter(Boolean); SEARCH_Q[o.key]=box.value; let shown=0;
      // a size is a width first: the first of a row's "1606 × 2045" (a depth of 2045 isn't a 1900 bed)
      const sizes=t=>{ const wd=[...t.matchAll(/(\d{3,4})\s*[×x]\s*\d{3,4}/g)].map(m=>+m[1]); return wd.length ? wd : (t.match(/\d{3,4}/g)||[]).map(Number); };
      rows.forEach(r=>{ const t=text(r), ok=words.every(w=>/^\d{3,4}$/.test(w) ? sizes(t).some(x=>Math.abs(x-+w)<=+w*0.1) : t.includes(w));
        r.style.display=ok ? '' : 'none'; if(ok) shown++; });
      note.textContent=words.length ? (shown ? `${shown} of ${rows.length}` : 'Nothing matches: fewer words, or another size') : ''; };
    ['keydown','keyup','keypress'].forEach(t=>box.addEventListener(t, e=>e.stopPropagation()));      // the canvas's own keys (delete, tools) stay out
    box.addEventListener('input', run);
    const at=o.outside ? list : rows[0]; at.parentNode.insertBefore(box, at); at.parentNode.insertBefore(note, at);
    run(); if(box.value) setTimeout(()=>{ try{ box.focus(); box.setSelectionRange(box.value.length, box.value.length); }catch(e){} }, 0);
  };
  function listHtml(alt){
    const now=alt.now||{}, size=a=>a.w ? `${a.w} × ${a.d} mm` : '';
    return `<div class="ut-list"><div class="ut-h">In use</div>`
      + `<div class="ut-a now">${thumb(now)}<span class="ut-n">${esc(now.name)}<small>${size(now)}</small></span><span class="ut-p">${inr(now.price||0)}</span></div>`
      + `<div class="ut-h">Alternates · one click to swap</div>`
      + alt.list.map((a,i)=>`<button class="ut-a ${a.fits?'':'no'}" data-alt="${i}" title="${esc(a.rec ? a.why : a.fit)}">${thumb(a)}<span class="ut-n">${esc(a.name)}<small>${size(a)} · ${esc(a.fit)}</small>`
        + `${a.rec?'<span class="ut-g rec">Recommended</span>':''}${a.tags.map(t=>`<span class="ut-g">${esc(t)}</span>`).join('')}${a.fits?'':'<span class="ut-g warn">Check the space</span>'}</span>`
        + `<span class="ut-p ${a.delta>0?'up':a.delta<0?'dn':''}">${a.delta===0?'Same':(a.delta>0?'+':'-')+inr(a.delta)}</span></button>`).join('')
      + `</div>`;
  }
  // the Replace list a frame later, once however often the panel is drawn meanwhile (11 Dec 2026: a design laid piece by
  // piece worked out the alternatives of every piece placed, freezing the page for seconds when a home opened)
  const _rp=window.renderProps; let toolsT=0;
  const toolsLater=()=>{ if(toolsT || window.SC_HEADLESS) return; toolsT=(window.requestAnimationFrame||setTimeout)(()=>{ toolsT=0;
    try{ if(listOpen && listOpen!==selected) listOpen=null; const el=document.getElementById('prop'); if(el && !el.querySelector('.ut')) tools();
      document.querySelectorAll('#prop .rf-l').forEach(l=>SC_LIST_SEARCH(l, { rows:'button', key:'apl' })); }catch(e){ console.warn('[unit tools]', e); } }); };
  window.renderProps=function(){ const r=_rp.apply(this, arguments); toolsLater(); return r; };

  /* ---------------- made to measure: a unit's size, inside its SKU's ranges ---------------- */
  // A catalogue unit whose SKU allows a range of widths, heights or depths (js/hl_catalogue.js HL_SIZES) is made to the
  // space it stands in. The panel's Width, Height and Depth take a size in mm (or ft and in); Fill the space widens it
  // into the free wall either side, up to the next unit at its height, a doorway, a window it would cover or the inner
  // face of a wall. It snaps to the range's steps and never leaves the range.
  // - Width: what is made to it follows (a loft on it keeps its place across it, a top over the run its end, a side
  //   panel its end); a loft wider than its SKU is made is laid again as the lofts that width takes.
  // - Height and depth go for the run it stands in (its kind side by side on its wall at the same height or depth: a
  //   row of wardrobes is one height); a kitchen's base units take the counter's height all together, and are as deep
  //   as the counter. A loft over it keeps its top line, made lower or higher inside its own range, and is made to its
  //   new depth; the loft's closures are made again to it. A unit grows up from where it stands (a wall unit from its
  //   underside) and forward from the wall.
  // The price follows its cost (HL_PRICE); the panel says how, the quotation doesn't.
  const MMF=304.8, AXN={ w:'width', h:'height', d:'depth' }, WORD={ w:'wide', h:'high', d:'deep' };
  const rangeOf=(g, a)=>isMod(g) && window.HL_SIZES ? HL_SIZES(defOf(g), a) : null;
  const sizesOf=g=>rangeOf(g, 'w');
  const along=(g, f)=>g.x()*f.ax+g.y()*f.ay;                                                 // px along its wall
  const ceilFt=()=>typeof WALL_H==='number' ? WALL_H : 9;
  const counterUnit=g=>!!((defOf(g).hl||{}).counter_top);
  const lofty=d=>!d.closureOf && d.toWidth && /^loft|Loft$/.test((d.hl||{}).role||'');
  // how far (ft) it could widen each way, up to `upto` ft in all: inside the walls' inner faces, and short of anything
  // in the way (hits() and blocked() let 2 px of overlap pass, so the widening is tested 2 px further out)
  function reach(g, upto){
    const f=frame(g), room=roomOf(g), W=g.getAttr('wft')*FT, D=g.getAttr('dft')*FT, vs=spanN(g), step=5/MMF*FT, tol=2, wh=typeof WALL_HALF==='number' ? WALL_HALF : 3;
    const boxFor=(sd, ee)=>{ const off=sd*ee/2; return boxAt(g.x()+f.ax*off, g.y()+f.ay*off, W+ee, D, f.rot); };
    const inside=b=>!room || (b.x>=room.x()+wh-0.5 && b.y>=room.y()+wh-0.5 && b.x+b.w<=room.x()+room.width()-wh+0.5 && b.y+b.h<=room.y()+room.height()-wh+0.5);
    const free=sd=>{ let e=0; for(let ee=step; ee<=upto*FT+1e-6; ee+=step){ if(!inside(boxFor(sd, ee))) break;
      const b=boxFor(sd, ee+tol); if(hits(b, vs, [g]).length || blocked(b, room, vs)) break; e=ee; } return e/FT; };
    return { plus:free(1), minus:free(-1) };
  }
  // the free space beside it to the millimetre (reach() steps 5 mm and keeps 2 px clear, about 23 mm at this scale: a
  // 25 mm gap a neighbour freed read as 0 to 15 mm)
  function reachExact(g, upto){
    const f=frame(g), room=roomOf(g), W=g.getAttr('wft')*FT, D=g.getAttr('dft')*FT, vs=spanN(g), step=1/MMF*FT, wh=typeof WALL_HALF==='number' ? WALL_HALF : 3;
    const boxFor=(sd, ee)=>{ const off=sd*ee/2; return boxAt(g.x()+f.ax*off, g.y()+f.ay*off, W+ee, D, f.rot); };
    const inside=b=>!room || (b.x>=room.x()+wh-0.5 && b.y>=room.y()+wh-0.5 && b.x+b.w<=room.x()+room.width()-wh+0.5 && b.y+b.h<=room.y()+room.height()-wh+0.5);
    // a unit it already touches (a corner unit a hair over its end) blocks it only where widening goes further into it
    const near=layer.find('.modular').filter(n=>n!==g && solidMod(n)).filter(n=>{ const [p, q]=spanN(n); return p<vs[1]-0.05 && q>vs[0]+0.05; });
    // measured without the outline's stroke (about 8 mm a side at this scale: a 25 mm gap read as 16)
    const bare=n=>{ const r=n.getClientRect({ relativeTo:layer, skipStroke:true, skipShadow:true }); return { x:r.x, y:r.y, w:r.width, h:r.height }; };
    const area=(a, b)=>Math.max(0, Math.min(a.x+a.w, b.x+b.w)-Math.max(a.x, b.x))*Math.max(0, Math.min(a.y+a.h, b.y+b.h)-Math.max(a.y, b.y));
    const box0=boxFor(1, 0), base=new Map(near.map(n=>[n, area(box0, bare(n))]));
    const free=sd=>{ let e=0; for(let ee=step; ee<=upto*FT+1e-6; ee+=step){ const b=boxFor(sd, ee);
      if(!inside(b) || near.some(n=>area(b, bare(n))>base.get(n)+0.05) || blocked(b, room, vs)) break; e=ee; } return e/FT; };
    return { plus:free(1), minus:free(-1) };
  }
  // what is made to it, on its wall: a loft on it (and the loft's base, top filler and side panels), and a counter
  // or top over it, where they start or end with it (or sit within it). Wall units over a base unit are units of
  // their own: they stay.
  const TOPS=/^(hlslab|hlvtop|hlboard)$/;
  function riders(g, f, a0, b0){
    const top=spanN(g)[1], tol=0.03*FT, side=modSide(g), room=roomOf(g);
    const at=n=>{ const c=along(n, f), w=n.getAttr('wft')*FT/2, a=c-w, b=c+w, d=defOf(n);
      return (a>=a0-tol && b<=b0+tol) || Math.abs(a-a0)<tol || Math.abs(b-b0)<tol || (!TOPS.test(d.d2) && (Math.abs(b-a0)<tol || Math.abs(a-b0)<tol)); };
    const here=layer.find('.modular').filter(n=>n!==g && modSide(n)===side && roomOf(n)===room && Math.round(n.rotation())===Math.round(g.rotation()) && at(n));
    // a top over it; a loft (or its side panel) resting on it, not one on a wall unit higher up; and those lofts' closures
    // (a counter rides on base units only: a wall unit widened over a counter's end took the counter with it, 6 Dec 2026)
    const low=(defOf(g).mountFt||0)<2.5, on=here.filter(n=>{ const d=defOf(n); return (low && TOPS.test(d.d2)) || ((d.toWidth || d.closureOf) && Math.abs(spanN(n)[0]-top)<0.05); });
    const ids=new Set(on.filter(n=>lofty(defOf(n))).map(n=>n.getAttr('modType')));
    return on.concat(here.filter(n=>!on.includes(n) && defOf(n).closureOf && ids.has(defOf(n).closureOf)));
  }
  // put g on [a1, b1] (px along its wall) and bring what is made to it along: what sits over it keeps its place across
  // it (a loft's shutters stay in line with the doors below), a top over the run moves the end it shares, a side panel
  // moves with its end. A loft made wider than its SKU is made is laid again as the lofts that width takes (HL_LOFTS).
  function spanTo(g, a1, b1){
    const f=frame(g), c0=along(g, f), W0=g.getAttr('wft')*FT, a0=c0-W0/2, b0=c0+W0/2, tol=0.03*FT, k=(b1-a1)/(b0-a0);
    const ride=riders(g, f, a0, b0), map=x=>(x>=a0-tol && x<=b0+tol) ? a1+(x-a0)*k : x;
    let moved=0;
    const put=(n, a, b)=>{ const c=along(n, f), d=(a+b)/2-c; n.setAttr('wft', (b-a)/FT); n.offsetX((b-a)/2); n.position({ x:n.x()+f.ax*d, y:n.y()+f.ay*d }); redrawModule(n); repriceModule(n); if(n!==g) moved++; };
    put(g, a1, b1);
    ride.forEach(n=>{ const d=defOf(n), c=along(n, f), w=n.getAttr('wft')*FT/2, a=c-w, b=c+w;
      if(d.toWidth || TOPS.test(d.d2)){ if(b<=a0+tol || a>=b0-tol) return;                                                            // beside it: another unit's
        const na=map(a), nb=map(b); if(Math.abs(na-a)<0.01 && Math.abs(nb-b)<0.01) return; put(n, na, nb);
        if(window.HL_LOFTS && lofty(d)) relay(n, f, g, na, nb); }
      else if(Math.abs(b-b0)<tol || Math.abs(a-b0)<tol) put(n, a+(b1-b0), b+(b1-b0));                                                  // a side panel at an end
      else if(Math.abs(a-a0)<tol || Math.abs(b-a0)<tol) put(n, a+(a1-a0), b+(a1-a0)); });
    return moved;
  }
  // n laid again as another unit (its id), on [a, b] along its wall (else where it is), its back on the wall where
  // n's was, in n's finish, grade and brands
  function relaid(n, id, a, b){
    const f=frame(n), c=along(n, f), D0=n.getAttr('dft')*FT, W=n.getAttr('wft')*FT, D1=MODULES[id].depthFt*FT;
    if(a==null){ a=c-W/2; b=c+W/2; }
    const bx=n.x()-f.fx*D0/2, by=n.y()-f.fy*D0/2, ca=(a+b)/2-c;
    const keep={ finish:n.getAttr('finish'), grade:n.getAttr('grade'), brands:Object.assign({}, n.getAttr('brands')||{}) }, rot=n.rotation();
    addModule(id); const m=layer.find('.modular').slice(-1)[0];
    m.setAttrs(keep); m.rotation(rot); m.setAttr('wft', (b-a)/FT); m.offsetX((b-a)/2);
    m.position({ x:bx+f.ax*ca+f.fx*D1/2, y:by+f.ay*ca+f.fy*D1/2 }); redrawModule(m); repriceModule(m);
    n.destroy(); return m;
  }
  // a loft on [a, b] over g: the lofts its width takes, when that is not the one loft there (laid in its place, its
  // back on the wall, the same finish)
  function relay(n, f, g, a, b){
    const d=defOf(n), pieces=HL_LOFTS(g.getAttr('modType'), (b-a)/FT*MMF, { depthFt:d.depthFt, topFt:d.mountFt||0, heightFt:d.heightFt });
    if(!pieces.length || (pieces.length===1 && pieces[0].id===n.getAttr('modType'))) return;
    const D0=n.getAttr('dft')*FT, c=along(n, f), bx=n.x()-f.fx*D0/2, by=n.y()-f.fy*D0/2, rot=n.rotation();
    const keep={ finish:n.getAttr('finish'), grade:n.getAttr('grade'), brands:Object.assign({}, n.getAttr('brands')||{}) };
    let p=a; pieces.forEach(({ id, mm })=>{ const L=mm/MMF*FT, D=MODULES[id].depthFt*FT, ca=(p+L/2)-c;
      addModule(id); const m=layer.find('.modular').slice(-1)[0]; m.setAttrs(keep); m.rotation(rot); m.setAttr('wft', L/FT); m.offsetX(L/2);
      m.position({ x:bx+f.ax*ca+f.fx*D/2, y:by+f.ay*ca+f.fy*D/2 }); redrawModule(m); repriceModule(m); p+=L; });
    n.destroy();
  }
  // the units that change height or depth with g: a kitchen's base units all together (the counter's height); else
  // its kind side by side with it on its wall, at the same height (or depth), in a row
  function runOf(g, a){
    const h=defOf(g).hl||{}, r=roomOf(g);
    if(counterUnit(g)) return layer.find('.modular').filter(n=>counterUnit(n) && defOf(n).d2==='hl' && roomOf(n)===r);   // fillers are made to their gap
    const f=frame(g), key=n=>a==='h' ? spanN(n)[1] : n.getAttr('dft');
    const same=layer.find('.modular').filter(n=>{ const e=defOf(n).hl; return e && e.group===h.group && roomOf(n)===r && modSide(n)===modSide(g)
      && Math.round(n.rotation())===Math.round(g.rotation()) && Math.abs(key(n)-key(g))<0.01 && Math.abs(spanN(n)[0]-spanN(g)[0])<0.01; }).sort((p,q)=>along(p, f)-along(q, f));
    const i=same.indexOf(g), touch=(p,q)=>Math.abs((along(p, f)+p.getAttr('wft')*FT/2)-(along(q, f)-q.getAttr('wft')*FT/2))<0.15*FT;
    let lo=i, hi=i; while(lo>0 && touch(same[lo-1], same[lo])) lo--; while(hi<same.length-1 && touch(same[hi], same[hi+1])) hi++;
    return same.slice(lo, hi+1);
  }
  // the lofts over a group of units and their closures (on the group's wall, over its stretch)
  function above(group){
    const g=group[0], f=frame(g), top=Math.max(...group.map(n=>spanN(n)[1])), tol=0.03*FT;
    const ends=group.map(n=>{ const c=along(n, f), w=n.getAttr('wft')*FT/2; return [c-w, c+w]; }), a0=Math.min(...ends.map(e=>e[0])), b0=Math.max(...ends.map(e=>e[1]));
    const near=layer.find('.modular').filter(n=>{ const d=defOf(n); if(group.includes(n) || !(d.toWidth || d.closureOf) || spanN(n)[0]<top-0.1) return false;
      if(modSide(n)!==modSide(g) || roomOf(n)!==roomOf(g) || Math.round(n.rotation())!==Math.round(g.rotation())) return false;
      const c=along(n, f), w=n.getAttr('wft')*FT/2; return c+w>a0-0.5*FT && c-w<b0+0.5*FT; });
    // a loft on them: its underside on their top (a kitchen's lofts sit on its wall units, not on its base units)
    const lofts=near.filter(n=>lofty(defOf(n)) && Math.abs(spanN(n)[0]-top)<0.05 && (()=>{ const c=along(n, f), w=n.getAttr('wft')*FT/2; return c+w>a0+tol && c-w<b0-tol; })());
    const ids=new Set(lofts.map(n=>n.getAttr('modType')));
    return { lofts, closures:near.filter(n=>defOf(n).closureOf && !lofty(defOf(n)) && ids.has(defOf(n).closureOf)) };
  }
  // the closures of the lofts laid again, made again to their new lofts (a top filler with no filler space left goes)
  function reclose(closures, swap){
    let gone=0; closures.forEach(n=>{ const d=defOf(n), to=swap.get(d.closureOf); if(!to || to===d.closureOf) return;
      const id=window.HL_CLOSURE ? HL_CLOSURE(d.hl.role, to, null, window.HL_JOINERY_CEIL ? HL_JOINERY_CEIL(roomOf(n)) : null) : null; if(id) relaid(n, id); else { n.destroy(); gone++; } });
    return gone;
  }
  function changed(g){
    updateSummary(); layer.batchDraw(); if(typeof refresh3DIfActive==='function') refresh3DIfActive();
    if(window.SCHomes && SCHomes.changed) SCHomes.changed(); if(selected===g) renderProps();
  }
  const mmOf=v=>{ const t=String(v||'').trim(); if(/['"′″]|ft|in\b/.test(t) && typeof parseFt==='function'){ const ft=parseFt(t); return isNaN(ft) ? NaN : ft*MMF; } return parseFloat(t.replace(/[^\d.]/g,'')); };
  // the units it stands with on its wall, touching end to end from it on one side (sd +1 or -1), and the free wall
  // beyond the last of them: widening a unit in a run pushes them along (PD, 12 Dec 2026: "We need to test what the
  // manual journey of placing volumes and resizing them is": a unit between two others could not be widened at all)
  function chainOf(g, f, sd, need){
    const side=modSide(g), room=roomOf(g), vs=spanN(g), tol=0.1*FT, out=[]; let cur=g;
    for(let k=0; k<40; k++){ const c=along(cur, f), w=cur.getAttr('wft')*FT/2, edge=c+sd*w;
      const nx=layer.find('.modular').find(n=>!out.includes(n) && n!==g && modSide(n)===side && roomOf(n)===room && Math.round(n.rotation())===Math.round(g.rotation())
        && !defOf(n).closureOf && !defOf(n).toWidth && !TOPS.test(defOf(n).d2) && spanN(n)[0]<vs[1]-0.05 && spanN(n)[1]>vs[0]+0.05
        && Math.abs((along(n, f)-sd*n.getAttr('wft')*FT/2)-edge)<tol);
      if(!nx) break; out.push(nx); cur=nx; }
    const last=out[out.length-1]; return { units:out, free:last ? reach(last, need)[sd>0 ? 'plus' : 'minus'] : 0 };
  }
  function shove(units, f, d){
    const done=new Set(); units.forEach(n=>{ const c=along(n, f), w=n.getAttr('wft')*FT/2;
      [n, ...riders(n, f, c-w, c+w)].forEach(m=>{ if(done.has(m)) return; done.add(m); m.position({ x:m.x()+f.ax*d, y:m.y()+f.ay*d }); }); });
    return done.size;
  }
  // made to a width (mm): it widens into the free side (both, when both are free), shrinks away from a neighbour
  function setWidth(g, wish){
    if(locked()) return refuse(); const w=sizesOf(g), d=defOf(g); if(!w || !live(g)) return;
    const mm=mmOf(wish); if(!(mm>0)){ toast('Give the width in mm, for example 1150.', 3000); return; }
    const f=frame(g), c=along(g, f), W=g.getAttr('wft')*FT, a0=c-W/2, b0=c+W/2, now=Math.round(W/FT*MMF);
    let want=HL_SNAP_W(d, mm), note=want!==Math.round(mm) ? ` (its steps: ${w.step} mm${mm<w.min ? `; ${w.min} at the least` : mm>w.max ? `; ${w.max} at the most` : ''})` : '';
    if(want===now){ toast(`It is ${now} mm wide already${note}.`, 3000); return; }
    // one carcass at a time, nothing pushed along (PD, 13 Dec 2026: "If I want to change the sizes, I have to first change
    // the first one to 500, the next one to 500, and then reapply the validations again"): a widening takes only the free
    // space beside it; a shrink frees its space on the side of the narrower neighbour, the one likely to grow into it
    let a1=a0, b1=b0, pushed=0, freed='';
    if(want<now){ const r=reach(g, 0.02), cut=(now-want)/MMF*FT;
      const nb=sd=>{ const e=along(g, f)+sd*W/2; return layer.find('.modular').filter(n=>n!==g && isMod(n) && modSide(n)===modSide(g) && roomOf(n)===roomOf(g) && Math.round(n.rotation())===Math.round(g.rotation())
        && spanN(n)[0]<spanN(g)[1]-0.05 && spanN(n)[1]>spanN(g)[0]+0.05 && Math.abs((along(n, f)-sd*n.getAttr('wft')*FT/2)-e)<0.1*FT)[0]; };
      const P=r.plus<0.01, M=r.minus<0.01;                                                   // touching on that side
      let keep;                                                                                  // the edge that stays: -1 its start, 1 its end
      if(M && !P) keep=-1; else if(P && !M) keep=1;
      else if(P && M){ const np=nb(1), nm=nb(-1), gain=now-want;
        // the neighbour that can be made that much wider takes it (a pull-out made only at 150 or 300 can't); of two, the narrower
        const can=n=>{ if(!n) return false; const dn=defOf(n), w0=Math.round(n.getAttr('wft')*MMF); if(!(window.HL_SIZES && HL_SIZES(dn, 'w'))) return false; const s=HL_SNAP_W(dn, w0+gain, 'down'); return s && s>w0 && Math.abs(s-(w0+gain))<=5; };
        const cp=can(np), cm=can(nm), wp=np ? np.getAttr('wft') : Infinity, wm=nm ? nm.getAttr('wft') : Infinity;
        keep=cp && !cm ? -1 : cm && !cp ? 1 : wp<=wm ? -1 : 1;
        const by=keep<0 ? np : nm; if(by) freed=` The ${now-want} mm it frees is beside the ${esc(defOf(by).n||'unit')}: widen that one into it.`; }
      if(keep===-1) b1=b0-cut; else if(keep===1) a1=a0+cut; else { a1=a0+cut/2; b1=b0-cut/2; } }
    else { const r0=reachExact(g, (want-now)/MMF), slack=1.5/MMF;                          // a millimetre and a half is drawing, not a clash
      const r={ plus:r0.plus>0 || r0.minus===0 ? r0.plus+slack : 0, minus:r0.minus>0 || r0.plus===0 ? r0.minus+slack : 0 }; if(r0.plus===0 && r0.minus===0){ r.plus=0; r.minus=0; }
      // a kitchen unit may take the fillers at its row's walls too: the row is laid end to end after, the fillers made again
      // (PD, 13 Dec 2026: "the filler should readjust after it has done my work"; js/kitchen_kit.js HL_KITCHEN_REFILL)
      if(window.HL_KITCHEN_SLACK){ const fp=HL_KITCHEN_SLACK(g, 1)/FT, fm=HL_KITCHEN_SLACK(g, -1)/FT; r.plus+=fp; r.minus+=fm; r0.plus+=fp; r0.minus+=fm; }
      const room=(r.plus+r.minus)*MMF;
      if(room < want-now-0.5){ const fit=HL_SNAP_W(d, now+room, 'down');
        if(!fit || fit<=now){ toast(`No room to widen it: ${Math.round((r0.plus+r0.minus)*MMF)} mm free beside it${window.HL_KITCHEN_BEFORE && HL_KITCHEN_BEFORE(g) ? ' (the run\'s fillers are at their 50 mm)' : ''}. Make the unit beside it narrower first: one carcass at a time, nothing is pushed along.`, 6000); return; }
        note=` (${want} would not fit: ${Math.round((r0.plus+r0.minus)*MMF)} mm free beside it; make the unit beside it narrower first)`; want=fit; }
      const grow=(want-now)/MMF*FT, P=r.plus*FT, M=r.minus*FT;
      let gp=Math.min(P, grow/2), gm=Math.min(M, grow-gp); gp=Math.min(P, grow-gm);           // half each way when both are free
      a1=a0-gm; b1=b0+gp; }
    const snap=window.HL_KITCHEN_BEFORE ? HL_KITCHEN_BEFORE(g) : null;
    const was=g.getAttr('price')||0, sel=selected, n=spanTo(g, a1, b1); if(sel===g && selected!==g) selectNode(g);      // a loft laid again selects itself
    const refill=snap && window.HL_KITCHEN_REFILL ? HL_KITCHEN_REFILL(snap, g) : ''; if(refill){ freed=` In the run, ${refill}.`; }
    if(sel===g && selected!==g && g.getLayer()) selectNode(g);
    if(g.getLayer()){ const w2=Math.round(g.getAttr('wft')*MMF); if(Math.abs(w2-want)>1) want=w2; }   // the run's fillers may have had it take some back (never a filler over 100 mm)
    toast(`${esc(d.hl.code)} made ${want} mm wide${note}${n ? `; the ${n>1 ? n+' units' : 'unit'} made to it follow${n>1?'':'s'}` : ''}${pushed ? `; ${pushed>1 ? 'the units' : 'the unit'} beside it moved along` : ''}. ${inr(g.getAttr('price')-was)} ${g.getAttr('price')>=was?'more':'less'}.${freed} Ctrl+Z undoes it.`, 5000);
    changed(g);
  }
  // made to a height or depth (mm), with the run it stands in; the lofts over them follow
  function setSize(g, a, wish){
    if(a==='w') return setWidth(g, wish);
    if(locked()) return refuse(); const d=defOf(g), r=rangeOf(g, a); if(!r || !live(g)) return;
    if(a==='d' && counterUnit(g)) return toast('A kitchen base unit is as deep as the counter over it.', 4000);
    const mm=mmOf(wish); if(!(mm>0)) return toast(`Give the ${AXN[a]} in mm, for example ${a==='h' ? 2100 : 450}.`, 3000);
    const attr=a==='h' ? 'hft' : 'dft', want=HL_SNAP(d, a, mm), now=Math.round(g.getAttr(attr)*MMF), group=runOf(g, a);
    const note=want!==Math.round(mm) ? ` (its steps: ${r.step} mm${mm<r.min ? `; ${r.min} at the least` : mm>r.max ? `; ${r.max} at the most` : ''})` : '';
    if(want===now) return toast(`It is ${now} mm ${WORD[a]} already${note}.`, 3000);
    const bad=group.find(n=>{ const rn=rangeOf(n, a); return !rn || HL_SNAP(defOf(n), a, want)!==want; });
    if(bad){ const rb=rangeOf(bad, a); return toast(`${esc(defOf(bad).hl.code)}${bad===g ? '' : ', beside it,'} can't be made ${want} mm ${WORD[a]}${rb ? ` (${rb.min} to ${rb.max} mm, in ${rb.step} mm steps)` : ' (one size)'}.`, 5500); }
    const f=frame(g), delta=(want-now)/MMF, up=above(group), swap=new Map(), was=group.reduce((t,n)=>t+(n.getAttr('price')||0), 0);
    const lofts=up.lofts.map(n=>{ const dn=defOf(n), src=dn.src || n.getAttr('modType'), S=MODULES[src];
      const top=a==='h' ? spanN(n)[0]+delta : spanN(n)[0], keepTop=spanN(n)[1], hFt=a==='h' ? keepTop-top : (n.getAttr('hft')||dn.heightFt), dFt=a==='d' ? want/MMF : dn.depthFt;
      const hr=S && S.sizes && S.sizes.h, hMm=Math.round(hFt*MMF);
      return { n, src, top, hFt, dFt, ok:!hr || (hMm>=hr.min-1 && hMm<=hr.max+1), hMm, hr }; });
    const short=lofts.find(x=>!x.ok);
    if(short) return toast(`The loft over it would be ${short.hMm} mm high, outside its ${short.hr.min} to ${short.hr.max} mm: ${a==='h' ? 'make the units less tall' : 'keep the depth'}.`, 5500);
    // the room it needs: nothing else at its new height or in front of it
    const blockedBy=group.map(n=>{ const D=n.getAttr('dft')*FT, W=n.getAttr('wft')*FT, vs=spanN(n);
      if(a==='h'){ const vs2=[vs[0], vs[1]+delta]; if(vs2[1]>ceilFt()-0.01) return 'the ceiling'; const h=hits(boxOf(n), vs2, group.concat(up.lofts, up.closures)); return h.length ? h[0] : null; }
      const dd=delta*FT, box=boxAt(n.x()+f.fx*dd/2, n.y()+f.fy*dd/2, W, D+dd, f.rot), room=roomOf(n);
      if(room && !inRoom(box, room, 0.02)) return 'the room\'s wall'; const h=hits(box, vs, group.concat(up.lofts, up.closures)); return h.length ? h[0] : blocked(box, room, vs) ? 'a doorway or window' : null; }).find(Boolean);
    if(blockedBy) return toast(`No room to make it ${want} mm ${WORD[a]}: ${typeof blockedBy==='string' ? blockedBy : esc((defOf(blockedBy).hl||{}).name || defOf(blockedBy).n || blockedBy.getAttr('skuName') || 'something')} is in the way.`, 5000);
    const sel=selected;
    if(a==='h'){ const ends=group.map(n=>{ const c=along(n, f), w=n.getAttr('wft')*FT/2; return [c-w, c+w]; });                       // a filler beside the run: its height too
      layer.find('.modular').filter(n=>defOf(n).d2==='hlfill' && roomOf(n)===roomOf(g) && modSide(n)===modSide(g) && Math.abs(spanN(n)[0]-spanN(g)[0])<0.05).forEach(n=>{
        const c=along(n, f), w=n.getAttr('wft')*FT/2; if(ends.some(([p,q])=>Math.abs(c-w-q)<0.05*FT || Math.abs(c+w-p)<0.05*FT)){ n.setAttr('hft', want/MMF); redrawModule(n); } }); }
    group.forEach(n=>{ if(a==='h') n.setAttr('hft', want/MMF);
      else { const dd=(want/MMF-n.getAttr('dft'))*FT; n.setAttr('dft', want/MMF); n.offsetY(want/MMF*FT/2); n.position({ x:n.x()+f.fx*dd/2, y:n.y()+f.fy*dd/2 }); }
      redrawModule(n); repriceModule(n); });
    lofts.forEach(x=>{ const id=HL_LOFT_MADE(x.src, Math.round(x.dFt*MMF), Math.round(x.top*MMF), x.hMm); swap.set(x.n.getAttr('modType'), id); if(id!==x.n.getAttr('modType')) relaid(x.n, id); });
    const gone=reclose(up.closures, swap);
    if(sel===g && selected!==g) selectNode(g);
    const now$=group.reduce((t,n)=>t+(n.getAttr('price')||0), 0);
    toast(`${group.length>1 ? `${group.length} units` : esc(d.hl.code)} made ${want} mm ${WORD[a]}${note}${group.length>1 ? (counterUnit(g) ? ': all the kitchen\'s base units, under one counter' : `, with the ${group.length-1>1 ? group.length-1+' units' : 'one'} beside it`) : ''}${lofts.length ? `; the loft${lofts.length>1?'s':''} over ${group.length>1?'them':'it'} made to ${group.length>1?'them':'it'}${a==='h' ? `, keeping ${lofts.length>1?'their':'its'} top line` : ''}` : ''}${gone ? `; ${gone} top filler${gone>1?'s':''} no longer needed` : ''}. ${inr(now$-was)} ${now$>=was?'more':'less'}. Ctrl+Z undoes it.`, 6000);
    changed(g);
  }
  // as wide as the free wall either side allows, inside its range
  function fill(g){
    if(locked()) return refuse(); const w=sizesOf(g); if(!w) return;
    const now=Math.round(g.getAttr('wft')*MMF), r=reach(g, (w.max-now)/MMF), fit=HL_SNAP_W(defOf(g), now+(r.plus+r.minus)*MMF, 'down');
    if(!fit || fit<=now) return toast(now>=w.max ? `It is at its widest (${w.max} mm).` : 'There is no free wall beside it to fill.', 3500);
    setWidth(g, fit);
  }
  // the panel: Width, Height and Depth as fields for what the unit can be made at, its ranges, Fill the space, and how
  // its price is made up (its size and finish)
  function sizeRow(){
    if(window.SC_HEADLESS) return;                                                                   // no panel headless: its reach scan cost the engine ~85% of its time (18 Oct 2026)
    const g=selected, el=document.getElementById('prop'); if(!el || !isMod(g) || !defOf(g).hl) return;
    const R={ w:rangeOf(g,'w'), h:rangeOf(g,'h'), d:counterUnit(g) ? null : rangeOf(g,'d') }, d=defOf(g);
    const rows=[...el.querySelectorAll('.prop-row')], rowOf=k=>rows.find(r=>{ const x=r.querySelector('.k'); return x && x.textContent.trim()===k; });
    const field=(a, row)=>{ const v=row && row.querySelector('.v'), now=Math.round(g.getAttr(a==='h' ? 'hft' : a==='d' ? 'dft' : 'wft')*MMF);
      if(v) v.outerHTML=`<input class="pf" data-us="${a}" value="${now} mm" title="${R[a].min} to ${R[a].max} mm, in ${R[a].step} mm steps">`; };
    const wRow=rowOf('Width'), dRow=rowOf('Depth');
    let hRow=null;
    if(R.h || counterUnit(g)){ hRow=document.createElement('div'); hRow.className='prop-row'; hRow.innerHTML=`<span class="k">Height</span><span class="v">${Math.round((g.getAttr('hft')||d.heightFt)*MMF)} mm</span>`; if(wRow) wRow.after(hRow); }
    if(R.w) field('w', wRow); if(R.h) field('h', hRow); if(R.d) field('d', dRow);
    // a kitchen base unit's depth in mm, to its front (a V2 unit's own runs 25 mm on to its handles): one line for them all
    if(counterUnit(g) && dRow && dRow.querySelector('.v')){ const dm=Math.round((g.getAttr('dft')||d.depthFt)*MMF), gap=d.v3 || !window.SCV3_FRONT_GAP ? 0 : SCV3_FRONT_GAP(d);
      dRow.querySelector('.v').textContent=gap ? `${dm-gap} mm to its front` : `${dm} mm`; }
    const any=R.w || R.h || R.d, pr=window.HL_PRICE ? HL_PRICE(d, g.getAttr('wft'), g.getAttr('hft'), g.getAttr('dft'), g.getAttr('finish')) : { lines:[] };
    if(d.v3tv && window.SCV3Price){ const x=SCV3Price.tv(g); if(x) pr.lines=[SCV3Price.note(x)]; }   // a TV unit: V3 by material, from its bays (js/v3_price.js)
    const side=window.HL_SIDE_PANELS && HL_SIDE_PANELS(g); if(side) pr.lines=pr.lines.concat(side.line);   // its side panels at open ends, in its price
    if(!any && !pr.lines.length) return;
    const now=Math.round(g.getAttr('wft')*MMF), r=!R.w || locked() ? { plus:0, minus:0 } : reach(g, Math.max(0, (R.w.max-now)/MMF));
    const fit=R.w ? HL_SNAP_W(d, now+(r.plus+r.minus)*MMF, 'down') : null, gh=R.h ? runOf(g, 'h').length : 1;
    const span_=(a, x)=>{ if(!x) return null; const n=Math.floor((x.max-x.min)/x.step)+1;
      if(n<=3){ const l=[...new Set([...Array(n)].map((_, i)=>x.min+i*x.step).concat([x.max, x.built]))].sort((p,q)=>p-q); return `${AXN[a]} ${l.slice(0,-1).join(', ')} or ${l[l.length-1]}`; }
      return `${AXN[a]} ${x.min} to ${x.max}${x.step>1 ? ` in ${x.step}s` : ''}`; };
    const box=document.createElement('div'); box.className='us';
    box.innerHTML=(any ? `<div class="us-n">Made to measure, mm: <b>${[span_('w', R.w), span_('h', R.h), span_('d', R.d)].filter(Boolean).join(' · ')}</b>. Catalogue ${[R.w || {}, R.h || {}, R.d || {}].map((x,i)=>x.built ? `${['W','H','D'][i]} ${x.built}` : '').filter(Boolean).join(', ')}.`
        + (counterUnit(g) ? (d.v3 || (window.SCV3 && SCV3.on && layer.find('.modular').some(n=>defOf(n).v3 && roomOf(n)===roomOf(g)))
            ? ' Height and depth are the kitchen\'s: every base unit stands 852 mm to its top with its front 578 mm from the wall (V3\'s 560 mm box and its 18 mm front), so they are set for the kitchen, not unit by unit.'
            : ' Height is the kitchen counter\'s: it goes for all its base units; depth is the counter\'s.') : gh>1 ? ` Height and depth go for the ${gh} side by side with it.` : '') + `</div>` : '')
      + (fit && fit>now ? `<button class="btn" data-us="fill" title="Widen it into the free wall beside it">&#8596; Fill the space · ${fit} mm</button>` : '')
      + (pr.lines.length ? `<div class="us-p">Price ${inr(g.getAttr('price')||0)}: ${pr.lines.map(esc).join('; ')}.</div>` : '');
    (hRow || wRow || dRow || el.querySelector('.pn')).after(box);
    el.querySelectorAll('[data-us="w"],[data-us="h"],[data-us="d"]').forEach(inp=>{ inp.onkeydown=e=>{ if(e.key==='Enter') inp.blur(); }; inp.onchange=()=>setSize(g, inp.dataset.us, inp.value); });
    const b=box.querySelector('[data-us="fill"]'); if(b) b.onclick=()=>fill(g);
  }
  const st2=document.createElement('style');
  st2.textContent=`#prop .us{ margin:-2px 0 8px; font-size:11px; line-height:1.45; color:#646363; } #prop .us b{ color:#33363d; }
  #prop .us .btn{ margin:6px 0 2px; width:100%; justify-content:center; } #prop .us-p{ margin-top:4px; color:#8a5a00; }`;
  document.head.appendChild(st2);
  const _rp2=window.renderProps;
  window.renderProps=function(){ const r=_rp2.apply(this, arguments); try{ sizeRow(); }catch(e){ console.warn('[made to measure]', e); } return r; };
  // one counter height in a kitchen, after every change (a unit added, pasted or swapped in takes the kitchen's height);
  // not while a reveal or a comparison lays the design, or a locked quotation stands
  const _sum2=window.updateSummary;
  window.updateSummary=function(){ try{ if(window.HL_LEVEL_ALL && !locked() && !window.SC_COMPARING && !(typeof _rvBusy!=='undefined' && _rvBusy)) HL_LEVEL_ALL(); }catch(e){ console.warn('[made to measure] counter', e); }
    return _sum2.apply(this, arguments); };
  // two units side by side made one (PD, 6 Dec 2026: "merging the two single boxes into one two-shutter box wherever
  // possible"): id laid in p's place, made to the span both stood on, at p's height; q's lofts go, p's loft is laid again
  // over the whole width (relay); the run's side panels and top filler stand as they were. Returns the new unit
  function mergeUnits(p, q, id){
    if(!isMod(p) || !isMod(q) || !MODULES[id]) return null;
    const f=frame(p), e=n=>{ const c=along(n, f), w=n.getAttr('wft')*FT/2; return [c-w, c+w]; }, [pa, pb]=e(p), [qa, qb]=e(q), hft=p.getAttr('hft');
    riders(q, f, qa, qb).filter(n=>{ const c=along(n, f); return lofty(defOf(n)) && c>qa && c<qb; }).forEach(n=>n.destroy()); q.destroy();   // q's own lofts, not p's beside them
    const m=relaid(p, id); if(hft && Math.abs(hft-MODULES[id].heightFt)>0.003) m.setAttr('hft', hft);
    spanTo(m, Math.min(pa, qa), Math.max(pb, qb)); return m;
  }
  // the lofts g's span takes ([a, b] px along its wall, else g's own), laid from the loft tpl (its depth, top, height,
  // finish and back line; tpl stays): a kitchen's lofts each made to the box under it (PD, 6 Dec 2026: "The loft is
  // fixed size which should not be the case"). Returns the lofts laid
  function loftsOver(g, tpl, a, b){
    if(!isMod(g) || !isMod(tpl) || !window.HL_LOFTS) return [];
    const f=frame(g), c=along(g, f), W=g.getAttr('wft')*FT; if(a==null){ a=c-W/2; b=c+W/2; }
    const d=defOf(tpl), pieces=HL_LOFTS(g.getAttr('modType'), (b-a)/FT*MMF, { depthFt:d.depthFt, topFt:d.mountFt||0, heightFt:tpl.getAttr('hft')||d.heightFt });
    if(!pieces.length || pieces.some(p=>!p.id || !MODULES[p.id])) return [];
    const D0=tpl.getAttr('dft')*FT, ct=along(tpl, f), bx=tpl.x()-f.fx*D0/2, by=tpl.y()-f.fy*D0/2, rot=tpl.rotation(), made=[];
    const keep={ finish:tpl.getAttr('finish'), grade:tpl.getAttr('grade'), brands:Object.assign({}, tpl.getAttr('brands')||{}) };
    let p=a; pieces.forEach(({ id, mm })=>{ const L=mm/MMF*FT, D=MODULES[id].depthFt*FT, ca=(p+L/2)-ct;
      addModule(id); const m=layer.find('.modular').slice(-1)[0]; m.setAttrs(keep); m.rotation(rot); m.setAttr('wft', L/FT); m.offsetX(L/2);
      m.position({ x:bx+f.ax*ca+f.fx*D/2, y:by+f.ay*ca+f.fy*D/2 }); redrawModule(m); repriceModule(m); made.push(m); p+=L; });
    return made;
  }
  // g laid again as k equal units of id over [a, b] px along its wall (else g's own span), its back on the wall, at its
  // height, in its finish (a kitchen's wall unit at its widest made the next kind up so its filler stays 50 mm: a single
  // door as a two-door box, a two-door box as two single doors). What was made to g (its loft) stays to be laid again.
  // Returns the units laid
  function remake(g, id, k, a, b){
    if(!isMod(g) || !MODULES[id] || !(k>=1)) return [];
    const f=frame(g), c=along(g, f), W=g.getAttr('wft')*FT, D0=g.getAttr('dft')*FT, D1=MODULES[id].depthFt*FT, hft=g.getAttr('hft');
    if(a==null){ a=c-W/2; b=c+W/2; }
    const bx=g.x()-f.fx*D0/2, by=g.y()-f.fy*D0/2, rot=g.rotation(), L=(b-a)/k, made=[];
    const keep={ finish:g.getAttr('finish'), grade:g.getAttr('grade'), brands:Object.assign({}, g.getAttr('brands')||{}) };
    for(let i=0;i<k;i++){ const ca=a+L*(i+0.5)-c; addModule(id); const m=layer.find('.modular').slice(-1)[0];
      m.setAttrs(keep); if(hft && Math.abs(hft-MODULES[id].heightFt)>0.003) m.setAttr('hft', hft); m.rotation(rot); m.setAttr('wft', L/FT); m.offsetX(L/2);
      m.position({ x:bx+f.ax*ca+f.fx*D1/2, y:by+f.ay*ca+f.fy*D1/2 }); redrawModule(m); repriceModule(m); made.push(m); }
    g.destroy(); return made;
  }
  window.SCUnitSize={ remake, set:setWidth, size:setSize, fill, reach, reachExact, sizes:sizesOf, range:rangeOf, group:runOf, merge:mergeUnits, loftsOver, span:spanTo };   // span: put g on [a, b] px along its wall, what is made to it following (no reach test: the caller knows the space is free)

  /* ---------------- copy and paste ---------------- */
  let clip=null, lastPasted=null;
  function copy(quiet){
    const g=selected; if(!(isMod(g) || isPiece(g))) return false;
    clip = isMod(g) ? { kind:'mod', id:g.getAttr('modType'), attrs:{ wft:g.getAttr('wft'), dft:g.getAttr('dft'), hft:g.getAttr('hft'), finish:g.getAttr('finish'), grade:g.getAttr('grade'), brands:Object.assign({}, g.getAttr('brands')||{}) }, src:g, name:defOf(g).n }
                    : { kind:'sku', id:g.getAttr('skuId'), attrs:{ accepted:!!g.getAttr('accepted'), mountFt:g.getAttr('mountFt')||0 }, src:g, name:g.getAttr('skuName') };
    lastPasted=null;
    if(!quiet) toast(`Copied ${esc(clip.name)}: Ctrl+V puts a copy beside it.`, 2500);
    return true;
  }
  function paste(){
    if(!clip) return false;
    if(locked()){ refuse(); return true; }
    const anchor = live(lastPasted) ? lastPasted : live(clip.src) ? clip.src : null;
    let n;
    if(clip.kind==='mod'){ if(!MODULES[clip.id]) return true; addModule(clip.id); n=layer.find('.modular').slice(-1)[0];
      const A=clip.attrs; n.setAttrs({ wft:A.wft, dft:A.dft, hft:A.hft, finish:A.finish, grade:A.grade, brands:Object.assign({}, A.brands) }); n.offsetX(A.wft*FT/2); n.offsetY(A.dft*FT/2); }
    else { if(!SKUS[clip.id]) return true; addSku(clip.id, clip.attrs.accepted); n=layer.find('.sku').slice(-1)[0]; if(clip.attrs.mountFt) n.setAttr('mountFt', clip.attrs.mountFt); }
    let spot=null;
    if(anchor){                                                                              // a unit and a piece both stand at their centre
      const f=frame(anchor), room=roomOf(anchor), Wa=(isMod(anchor) ? anchor.getAttr('wft') : (SKUS[anchor.getAttr('skuId')]||{}).w||2)*FT;
      const W=(clip.kind==='mod' ? clip.attrs.wft : (SKUS[clip.id]||{}).w||2)*FT, D=(clip.kind==='mod' ? clip.attrs.dft : (SKUS[clip.id]||{}).d||2)*FT;
      const vs = clip.kind==='mod' ? span(MODULES[clip.id]) : [clip.attrs.mountFt||0, (clip.attrs.mountFt||0)+((SKUS[clip.id]||{}).h||2)];
      const gap = clip.kind==='mod' ? 0 : 0.15*FT;
      n.rotation(anchor.rotation());
      // beside it along the wall, the nearer free place first: one side, the other, then further along each way
      for(let k=1; k<=8 && !spot; k++) for(const sd of [1,-1]){
        const off=sd*((Wa+W)/2+gap+(k-1)*(W+gap)), cx=anchor.x()+f.ax*off, cy=anchor.y()+f.ay*off, box=boxAt(cx, cy, W, D, f.rot);
        if(room && !inRoom(box, room, 0.05)) continue;
        if(hits(box, vs, [n]).length || blocked(box, room, vs)) continue;
        spot={ cx, cy }; break;
      }
      n.position(spot ? { x:spot.cx, y:spot.cy } : { x:anchor.x()+f.fx*(D+0.5*FT), y:anchor.y()+f.fy*(D+0.5*FT) });   // no free place beside it: just in front, to drag
    }
    if(clip.kind==='mod'){ redrawModule(n); repriceModule(n); }
    lastPasted=n; selectNode(n); updateSummary(); layer.batchDraw();
    toast(spot ? `A copy of ${esc(clip.name)} beside it. Ctrl+V again carries on along the run.` : `A copy of ${esc(clip.name)}, just in front: no free place beside it, so drag it where it goes.`, 3500);
    return true;
  }

  /* ---------------- undo and redo ---------------- */
  const U={ back:[], fwd:[], last:null, quiet:0, t:null };
  const MAXSTEPS=60;
  // a state, written the same way whatever order the canvas keeps its nodes in (restacking the floor reverses the
  // rooms and rugs each time it runs): rooms by where they are, openings by their room, units and pieces sorted
  const roomKey=r=>[r.label, (+r.x).toFixed(2), (+r.y).toFixed(2), (+r.w).toFixed(2), (+r.h).toFixed(2)].join('|');
  const sorted=list=>(list||[]).map(x=>JSON.stringify(x)).sort();
  const planOf=plan=>{ const rooms=plan.rooms||[];
    return [sorted(rooms), sorted((plan.openings||[]).map(o=>Object.assign({}, o, { room:rooms[o.room] ? roomKey(rooms[o.room]) : o.room })))]; };
  const geomOf=plan=>{ const rooms=(plan.rooms||[]).map(r=>Object.assign({}, r, { services:null, paint:null, hlPaint:null, accent:null, structure:null }));
    return JSON.stringify(planOf({ rooms, openings:plan.openings })); };
  const sigOf=rec=>JSON.stringify([rec.plan.status, planOf(rec.plan), sorted(rec.design.modules), sorted(rec.design.skus), sorted(rec.design.rugs), rec.params]);
  function capture(){
    const P=window.SC_PROJECT||{}, key=P.key, rec=SCHomes.snapshot(); P.key=key;              // (the snapshot names a home that has no key yet: not ours to do)
    return { sig:sigOf(rec), plan:{ status:rec.plan.status, rooms:rec.plan.rooms, openings:rec.plan.openings }, design:rec.design, params:rec.params, notes:rec.notes };
  }
  const away=()=>!window.SCHomes || !layer.find('.room').length || !!document.getElementById('scHub') || !currentCustomer;
  const settling=()=>!!window.SC_COMPARING || (typeof _rvBusy!=='undefined' && _rvBusy);
  function check(){
    clearTimeout(U.t); U.t=null;
    if(U.quiet || away()) return;
    if(settling()){ U.t=setTimeout(check, 800); return; }                                 // a reveal or a comparison: once it settles
    const s=capture();
    if(!U.last){ U.last=s; return; }
    if(s.sig===U.last.sig) return;
    U.back.push(U.last); if(U.back.length>MAXSTEPS) U.back.shift();
    U.fwd.length=0; U.last=s; paint();
  }
  const soon=()=>{ if(U.quiet) return; clearTimeout(U.t); U.t=setTimeout(check, 300); };
  // the state before an action: kept the moment one starts, if there is none yet
  const before=()=>{ if(!U.last && !U.quiet && !away() && !settling()){ try{ U.last=capture(); }catch(e){} } };
  ['pointerdown','keydown'].forEach(ev=>document.addEventListener(ev, before, true));
  ['pointerup','keyup','change'].forEach(ev=>document.addEventListener(ev, soon, true));
  const _sum=window.updateSummary; window.updateSummary=function(){ const r=_sum.apply(this, arguments); soon(); return r; };
  function reset(){ U.back.length=0; U.fwd.length=0; U.last=null; clearTimeout(U.t); U.t=setTimeout(check, 1500); clip=null; lastPasted=null; listOpen=null; paint(); }
  document.addEventListener('sc:home', reset);
  document.addEventListener('sc:option', reset);
  document.addEventListener('sc:plan', reset);                                              // finalized or reopened: a new start
  document.addEventListener('sc:floor', reset);                                             // another floor on the canvas: its own start (js/floors.js)

  // the plan as a step left it (a draft plan: rooms, doors and windows), without what opening a home also does
  function restorePlan(s){
    layer.find('.room').forEach(r=>{ (r.openings||[]).forEach(o=>o.destroy()); if(r.wallsGroup) r.wallsGroup.destroy(); if(r.labelNode) r.labelNode.destroy(); r.destroy(); });
    const rooms=(s.plan.rooms||[]).map(x=>{ const r=makeRoom(x.x*FT, x.y*FT, x.w*FT, x.h*FT, x.label);
      r.setAttrs({ rid:x.rid||r.getAttr('rid'), rtype:x.rtype, role:x.role, group:x.group, traced:x.traced, printed:x.printed, template:x.template, leftover:x.leftover, splitFrom:x.splitFrom }); return r; });
    (s.plan.openings||[]).forEach(o=>{ const room=rooms[o.room]; if(!room) return; const og=createOpening(room, o.side, o.off*FT, o.type);
      og.setAttrs({ wpx:o.w*FT, off:o.off*FT, slide:o.slide, open:o.open, passage:o.passage, dh:o.dh, sill:o.sill, head:o.head, hinge:o.hinge, swing:o.swing, leaf:o.leaf });
      og.position(openingPos(room, o.side, o.off*FT)); buildOpeningVisual(og); });
    rooms.forEach(r=>{ if(typeof layoutOpenings==='function') layoutOpenings(r); renderWalls(r); positionRoomLabel(r); });
    if(window.Openings && Openings.relink) Openings.relink();
  }
  function restore(s){
    U.quiet++;
    try{
      selectNode(null); listOpen=null;
      const cur=capture();
      if(geomOf(cur.plan)!==geomOf(s.plan)) restorePlan(s);
      clearDesign();
      const F2=v=>(v/FT).toFixed(2), byKey=new Map((s.plan.rooms||[]).map(d=>[roomKey(d), d]));     // each room's paint, wallpaper and services, by where it is
      layer.find('.room').forEach(r=>{ const d=byKey.get([r.getAttr('roomLabel')||'', F2(r.x()), F2(r.y()), F2(r.width()), F2(r.height())].join('|'));
        if(d){ r.setAttrs({ services:d.services, paint:d.paint, hlPaint:d.hlPaint, accent:d.accent, structure:d.structure||null }); if(window.SCStructure) SCStructure.draw(r); } });   // (its columns and beams: js/structure.js)
      if(s.params) currentParams=Object.assign({}, s.params);
      SCHomes.rebuildDesign({ design:s.design, notes:s.notes });
      if(typeof restackFloor==='function') restackFloor();
      if(window.PlanStage && PlanStage.render) try{ PlanStage.render(); }catch(e){}
      if(typeof refresh3DIfActive==='function') refresh3DIfActive();
      layer.batchDraw();
    } finally { U.quiet--; }
    U.last=capture(); paint();
  }
  // what a step changed, in a few words
  function what(a, b){
    if(geomOf(a.plan)!==geomOf(b.plan)) return 'a change to the plan';
    const count=s=>(s.design.modules||[]).length+(s.design.skus||[]).filter(x=>!x.prop).length, d=count(b)-count(a);
    if(d>0) return d===1 ? 'one unit or piece added' : `${d} units and pieces added`;
    if(d<0) return d===-1 ? 'one unit or piece removed' : `${-d} units and pieces removed`;
    const D=s=>JSON.stringify([sorted(s.design.modules), sorted(s.design.skus), sorted(s.design.rugs)]);
    if(D(a)!==D(b)) return 'a change to the units or furniture';
    if(JSON.stringify((a.plan.rooms||[]).map(r=>r.structure||null))!==JSON.stringify((b.plan.rooms||[]).map(r=>r.structure||null))) return 'a change to the columns or beams';
    return 'a change to paint, wallpaper or services';
  }
  function undo(){
    if(locked()) return refuse();
    check();                                                                                 // the latest change, if it hasn't been kept yet
    if(!U.back.length) return toast('Nothing to undo yet.', 2000);
    const cur=U.last, prev=U.back.pop(); U.fwd.push(cur); restore(prev);
    toast(`Undone: ${what(prev, cur)}. ${U.back.length ? 'Ctrl+Z again for the step before; ' : ''}Ctrl+Shift+Z redoes it.`, 3500);
  }
  function redo(){
    if(locked()) return refuse();
    if(!U.fwd.length) return toast('Nothing to redo.', 2000);
    const cur=U.last, next=U.fwd.pop(); U.back.push(cur); restore(next);
    toast(`Redone: ${what(cur, next)}.`, 2500);
  }

  // the arrows by the zoom
  let bU=null, bR=null;
  function paint(){
    if(!bU){ const bar=document.querySelector('.ed-zoombar'); if(!bar) return;
      bU=document.createElement('button'); bU.className='zbtn ut-z'; bU.innerHTML='&#8630;'; bU.title='Undo (Ctrl+Z)'; bU.onclick=undo;
      bR=document.createElement('button'); bR.className='zbtn ut-z'; bR.innerHTML='&#8631;'; bR.title='Redo (Ctrl+Shift+Z)'; bR.onclick=redo;
      bar.prepend(bR); bar.prepend(bU); }
    bU.disabled=!U.back.length && !(U.t); bR.disabled=!U.fwd.length;
  }

  /* ---------------- the keys ---------------- */
  const typing=e=>{ const t=e.target; return t && (t.tagName==='INPUT' || t.tagName==='TEXTAREA' || t.tagName==='SELECT' || t.isContentEditable); };
  const overlayOpen=()=>!!document.querySelector('#scHub, #cmpModal, #scq, #bomModal, #briefModal, #quoteModal, #optMenu');
  window.addEventListener('keydown', e=>{
    if(!(e.ctrlKey || e.metaKey) || e.altKey || typing(e) || overlayOpen()) return;
    const k=(e.key||'').toLowerCase(), stop=()=>{ e.preventDefault(); e.stopImmediatePropagation(); };
    if(k==='z' && !e.shiftKey){ stop(); undo(); }
    else if((k==='z' && e.shiftKey) || k==='y'){ stop(); redo(); }
    else if(k==='c'){ if(window.getSelection && String(window.getSelection())) return; if(copy()) stop(); }
    else if(k==='v'){ if(clip){ stop(); paste(); } }
  }, true);

  // one action in stages (a TV wall laid, then its console built in V3's bays a moment later): one step, not one per stage
  async function hold(fn){ before(); clearTimeout(U.t); U.quiet++; try{ return await fn(); } finally { U.quiet--; check(); } }
  window.SCUnitTools={ alternates, replace:(g,i)=>replace(g, alternates(g).list[i]), copy, paste, undo, redo, steps:()=>({ back:U.back.length, fwd:U.fwd.length }), check, hold, discontinued };
  paint();
})();
