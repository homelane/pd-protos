/* ===================== SpaceCraft Canvas: a kitchen unit's card =====================
   PD, 11 Dec 2026: "when I select a module, here is the very, very limited option I'm getting in that card. All my
   other options are coming on the side, which is making the entire exercise pointless. Either I get all the controls at
   the side, or I would rather get all the controls here itself ... How do we still keep the modal simple but give all
   the options that are required?" And: material at the overarching level, not here; the way it opens; the laminate
   finishes; glass in the aluminium frame, not the wooden one; delete is rarely wanted (docs/33_control_layers.md, step 2).

   One card for a kitchen unit, the same in the 3D view (beside the unit, js/edit3d.js) and in the plan (at the top of
   the panel). Every control for the unit is on it, and none is left in the panel beside it. A row is there only when the
   unit has a choice in it, and each row offers only what can be made on this unit, as plain choices:
     Size    its width (a drawer, pull-out or basket unit at its standard widths only: js/hl_reveal.js SC_SIZE_RULE) and
             its height where it has one of its own (a base unit's height and depth are the kitchen's)
     Layout  how its front is divided (the box's facades: js/kitchen_kit.js); glass is the Front's choice, not a layout
     Opens   handle, G-profile or Gola (the same box and facade in that opening: js/kitchen_kit.js SC_KITCHEN_OPENING)
     Front   the front types SKU Creator V3 makes on it and the catalogue prices (js/front_picker.js); glass only ever
             in the aluminium frame, then which glass
     Finish  the shades of its front's finish, the ones in this kitchen first; every shade one click away
   "This unit" or "All wall units" (its kind in the kitchen) says where a change of opening, front or finish goes.
   Duplicate and Delete are in its ⋯ menu. The boards it is made of are the kitchen's (not on the card).
   No agent yet: the card's actions are what the agent will use (step 5). */
(function(){
  if(window.SC_HEADLESS || window.SC4X_BAKE) return;
  const esc=s=>String(s==null?'':s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const inr=n=>'₹'+Math.round(Math.abs(n)).toLocaleString('en-IN');
  const signed=n=>Math.abs(n)<1 ? '' : `${n>0?'+':'−'}${inr(n)}`;
  const MMF=304.8, mm=ft=>Math.round((ft||0)*MMF);
  const defOf=g=>(g && g.getAttr && typeof MODULES!=='undefined' && MODULES[g.getAttr('modType')]) || {};
  const toast=(h, ms)=>{ if(window.SCHomes && SCHomes.toast) SCHomes.toast(h, ms||4000); };
  const locked=()=>!!(window.SCLock && SCLock.locked());
  const roomOfG=g=>typeof roomOf==='function' ? roomOf(g) : null;
  const roleOf=g=>(window.SCStyles && SCStyles.roleOf) ? SCStyles.roleOf(g) : null;
  const ROLE={ base:['base unit', 'base units'], wall:['wall unit', 'wall units'], tall:['tall unit', 'tall units'], loft:['loft', 'lofts'], accent:['open shelf', 'open shelves'] };

  /** whether the card is this unit's: a kitchen unit of the catalogue's (not a filler, side panel, appliance or counter) */
  function covers(g){
    if(!g || !g.getAttr || !g.getAttr('isModular')) return false;
    const d=defOf(g), h=d.hl; if(!h || d.d2!=='hl' || d.closureOf || d.hlAppliance) return false;
    if(h.room!=='Kitchen' || /counter/i.test(h.role||'')) return false;
    return !!(window.SC_KITCHEN_FACADES || window.SCFrontPicker);
  }

  /* ---------------- where a change goes ---------------- */
  let scope='one';
  function peers(g){                                                     // its kind in its kitchen, itself first
    const r=roleOf(g), room=roomOfG(g); if(!r || !room || typeof layer==='undefined') return [g];
    const lofty=n=>!!(window.HL_KITCHEN_LOFT_BOX && HL_KITCHEN_LOFT_BOX(n)), lg=lofty(g);   // a wall box hung as a loft is a loft
    const all=layer.find('.modular').filter(n=>n!==g && roomOfG(n)===room && covers(n) && roleOf(n)===r && lofty(n)===lg);
    return [g].concat(all);
  }
  const targetsOf=g=>scope==='all' ? peers(g) : [g];

  /* ---------------- after a change ---------------- */
  function settle(g){
    const room=roomOfG(g);
    if(room && window.SC_KITCHEN_SETTLE) SC_KITCHEN_SETTLE(room);
    if(typeof updateSummary==='function') updateSummary();
    if(typeof layer!=='undefined') layer.batchDraw();
    if(typeof refresh3DIfActive==='function') refresh3DIfActive();
    if(window.SCHomes && SCHomes.changed) SCHomes.changed();
    redraw();
  }
  function redraw(){
    if(typeof renderProps==='function') renderProps();
    if(window.SC3DEdit && SC3DEdit.show) setTimeout(()=>SC3DEdit.show(), 0);
  }

  /* ---------------- the rows ---------------- */
  const chip=(label, on, attrs, sub, title)=>`<button class="uc-c${on?' on':''}" ${attrs||''} ${title ? `title="${esc(title)}"` : ''}>${esc(label)}${sub ? `<small>${esc(sub)}</small>` : ''}</button>`;
  const row=(k, body, note)=>`<div class="uc-r"><span class="uc-k">${esc(k)}</span><div class="uc-v">${body}${note ? `<div class="uc-n">${note}</div>` : ''}</div></div>`;

  function sizeRow(g){
    const d=defOf(g), w=mm(g.getAttr('wft')), h=mm(g.getAttr('hft')||d.heightFt), counter=!!(d.hl||{}).counter_top;
    const S=window.SCUnitSize, ws=S && S.sizes ? S.sizes(g) : null, rule=window.SC_SIZE_RULE ? SC_SIZE_RULE(g.getAttr('modType')) : { fixed:false };
    let wHtml;
    if(rule.fixed && rule.std.length>1) wHtml=`<div class="uc-cs">${rule.std.map(x=>chip(String(x), x===w, `data-uc="w" data-v="${x}"`)).join('')}</div>`;
    else if(ws) wHtml=`<input class="uc-i" data-uc="w" value="${w}" inputmode="numeric" title="${ws.min} to ${ws.max} mm, in ${ws.step} mm steps"><span class="uc-u">mm wide</span>`;
    else wHtml=`<span class="uc-t">${w} mm wide</span>`;
    const hr=!counter && S && S.range ? S.range(g, 'h') : null;
    const hHtml=counter ? '' : hr ? `<span class="uc-x">×</span><input class="uc-i" data-uc="h" value="${h}" inputmode="numeric" title="${hr.min} to ${hr.max} mm, in ${hr.step} mm steps"><span class="uc-u">mm high</span>` : `<span class="uc-t"> × ${h} mm high</span>`;
    const note=rule.fixed ? (rule.std.includes(w) ? 'Made at its standard widths only (the shutter units take up the odd sizes).' : `Now ${w} mm, not one of its standard widths.`)
      : counter ? `${h} mm to its top and as deep as the counter: the kitchen's, not the unit's.` : ws ? `${ws.min} to ${ws.max} mm wide` : '';
    return row('Size', `<div class="uc-sz">${wHtml}${hHtml}</div>`, esc(note));
  }

  function layoutRow(g){
    const h=defOf(g).hl||{}, kf=window.SC_KITCHEN_FACADES && SC_KITCHEN_FACADES(h.id); if(!kf) return '';
    // the layouts in the front it has now: board ones on a board unit, aluminium glass ones on a glass unit (the front's
    // row changes between them), named by the layout alone
    const alu=isGlassUnit(g), same=l=>alu ? isAluLabel(l) : !/glass/i.test(l||''), nm=l=>{ const t=alu ? plainL(l) : String(l||''); return t.charAt(0).toUpperCase()+t.slice(1); };
    const opts=[{ id:h.id, label:nm(kf.label), on:true }].concat(kf.others.filter(o=>same(o.label)).map(o=>({ id:o.id, label:nm(o.label) })));
    if(opts.length<2) return '';
    // the ones homes chose most first (the kit's order); past six, the rest one click away
    const SHOW=6, shown=moreLay || opts.length<=SHOW+1 ? opts : opts.slice(0, SHOW), rest=opts.length-shown.length;
    // a layout that can't be made where it stands (2 shutters on a 450 mm unit) is greyed, with why on hover
    const T=window.SC_UNIT_TOOLS, why=new Map(); try{ (T ? (T.alternates(g, shown.filter(o=>!o.on).map(o=>({ id:o.id, label:o.label }))).list||[]) : []).forEach(a=>{ if(a.fits===false) why.set(a.id, a.fit); }); }catch(e){}
    return row('Layout', `<div class="uc-cs">${shown.map(o=>why.has(o.id) ? chip(o.label, false, `data-uc="lay" data-v="${esc(o.id)}" data-off="1"`, '', why.get(o.id)).replace('class="uc-c', 'class="uc-c uc-off') : chip(o.label, o.on, `data-uc="lay" data-v="${esc(o.id)}"`)).join('')}${rest ? `<button class="uc-c uc-lk2" data-uc="morelay">${rest} more</button>` : ''}</div>`);
  }

  // what goes inside: shelves, a corner fitting (Hettich's Magic Corner or CargoMan, the Cargo ¾ carousel) or wicker
  // baskets, as SKU Creator V3 builds them on this box (js/v3_units.js; PD, 12 Dec 2026: "I am not able to use any of the
  // accessories we built in SKU Creator V3"). One not made at this width is greyed, with why on hover
  function insideRow(g){
    const list=window.SCV3 && SCV3.inside ? SCV3.inside(g) : null; if(!list || list.length<2) return '';
    const fit=list.find(o=>o.on && !['shelves'].includes(o.v) && !/^b\d/.test(o.v));
    return row('Inside', `<div class="uc-cs">${list.map(o=>o.ok ? chip(o.label, o.on, `data-uc="in" data-v="${esc(o.v)}"`) : chip(o.label, false, `data-uc="in" data-v="${esc(o.v)}" data-off="1"`, '', o.why).replace('class="uc-c', 'class="uc-c uc-off')).join('')}</div>`,
      fit ? 'As SKU Creator V3 builds it. Priced as the unit for now: the fitting is not in the price yet.' : '');
  }

  let moreLay=false;
  // a loft on V3 opens as V3's loft does (W1: a handle low on each door, push to open with a latch behind each door's free
  // edge and no handle, or a G-profile; never Gola). PD, 11 Dec 2026: "The loft, anyway, will either be pushed to open or
  // handled"; 12 Dec 2026: "I can't change the accessory option from handle to push-to-open in this"
  const pushable=g=>!!(defOf(g).v3 && window.HL_KITCHEN_LOFT_BOX && HL_KITCHEN_LOFT_BOX(g));
  function opensRow(g){
    const h=defOf(g).hl||{}, kf=window.SC_KITCHEN_FACADES && SC_KITCHEN_FACADES(h.id), push=pushable(g);
    if((!kf || !window.SC_KITCHEN_OPENING) && !push) return '';
    let grips=kf && window.SC_KITCHEN_OPENING ? ((window.SC_KITCHEN_KIT||{}).grips||[]).filter(x=>x===kf.grip || SC_KITCHEN_OPENING(h.id, x)) : ['Handle'];
    if(push) grips=grips.filter(x=>x!=='Gola').concat('Push');
    if(grips.length<2) return '';
    const now=g.getAttr('push') ? 'Push' : kf ? kf.grip : 'Handle';
    const name={ Handle:'Handle', 'G-profile':'G-profile', Gola:'Gola', Push:'Push to open' };
    const tip=x=>x==='Handle' ? 'A handle on each front' : x==='Gola' ? 'Handleless: a channel in the box to hold the front by' : x==='Push' ? 'No handle: a push latch behind each door' : 'Handleless: a profile on the edge of the front';
    return row('Opens', `<div class="uc-cs">${grips.map(x=>chip(name[x]||x, x===now, `data-uc="grip" data-v="${esc(x)}"`, '', tip(x))).join('')}</div>`,
      now==='Push' ? 'A push latch behind each door, as SKU Creator V3 builds its loft. The latch is not in the price yet.' : '');
  }


  // the front: what it is made of. Board types are V3's that the catalogue prices (js/front_picker.js); glass is the
  // aluminium frame and its glass, the box's own aluminium glass facade (W2S and W2AGS, the lift-up W1TL and W1TLAG), then
  // which glass and which frame (PD, 11 Dec 2026: "we should allow choosing the aluminium plus glass profile with the
  // different tinted options of glass or the fluted"). A kitchen takes clear, tinted, frosted and fluted glass, never
  // lacquered (PD: "It's only for wardrobes"), and no mirror. The colour of a board front is changed in the finish
  // library, one click away (PD: "the laminate ... should basically happen in the secondary console")
  const SHORT={ prelam:'Pre-lam', laminate:'Laminate', acrylic:'Acrylic', membrane:'Membrane', pu:'PU' };
  const plainL=t=>String(t||'').toLowerCase().replace(/,? ?aluminium glass\b/g, '').replace(/\baluminium /g, '').replace(/,? ?glass\b/g, '').replace(/ +/g, ' ').trim();
  const isAluLabel=t=>/aluminium/i.test(t||'');
  // the same box and layout in the aluminium frame (toGlass) or in board: its id, and the opening it comes with when the
  // catalogue makes it only with another (a lift-up or a single shutter in the aluminium frame is made with Gola only)
  function twinOf(g, toGlass){
    const h=defOf(g).hl||{}, kf=window.SC_KITCHEN_FACADES && SC_KITCHEN_FACADES(h.id); if(!kf) return null;
    const want=plainL(kf.label), hit=k=>k && k.others.find(o=>(toGlass ? isAluLabel(o.label) : !/glass/i.test(o.label)) && plainL(o.label)===want);
    const own=hit(kf); if(own) return { id:own.id, grip:null };
    if(!toGlass || !window.SC_KITCHEN_OPENING) return null;
    for(const grip of ((window.SC_KITCHEN_KIT||{}).grips||[])){ if(grip===kf.grip) continue;
      const o=SC_KITCHEN_OPENING(h.id, grip); if(!o || !o.exact) continue;
      const k=SC_KITCHEN_FACADES(o.id), x=hit(k); if(x) return { id:x.id, grip }; }
    return null;
  }
  const isGlassUnit=g=>{ const h=defOf(g).hl||{}, kf=window.SC_KITCHEN_FACADES && SC_KITCHEN_FACADES(h.id); return !!(h.glass || /A?GS(?=-|$)|TLA?G(?=-|$)/.test(h.code||'') || (kf && /glass/i.test(kf.label))); };
  // the glasses a kitchen takes: the catalogue's glass finishes it sells, by the glass library's kind and shade
  const KIND_ORDER=['clear', 'tinted', 'frosted', 'fluted'];
  function glasses(){
    const G=window.SCGlass3D; if(!G || !G.fromFinish || !window.SCFinishes) return [];
    const kinds=Object.fromEntries((G.kinds()||[]).map(k=>[k.id, k]));
    return SCFinishes.library().filter(f=>/^cfs-glass-/.test(f.code) && !/lacquer/i.test(`${f.code} ${f.name} ${f.family||''}`)).map(f=>{ const k=G.fromFinish(f.code); if(!k || !KIND_ORDER.includes(k.kind)) return null;
      const K=kinds[k.kind]||{}, S=(K.shades||[]).find(x=>x.id===k.shade)||{}; return { code:f.code, kind:k.kind, kindName:K.name||k.kind, shade:k.shade, shadeName:S.name||k.shade, hex:S.hex||f.hex }; }).filter(Boolean)
      .sort((a, b)=>KIND_ORDER.indexOf(a.kind)-KIND_ORDER.indexOf(b.kind) || (a.shade==='clear' ? -1 : b.shade==='clear' ? 1 : 0));
  }
  const METAL_ORDER=['champagne', 'silver', 'bronze', 'gold', 'black'];
  // a glass unit's default glass and frame: what the kitchen's other glass units have, else tinted bronze in champagne
  function glassDefault(g){
    const room=roomOfG(g), other=room && typeof layer!=='undefined' ? layer.find('.modular').find(n=>n!==g && roomOfG(n)===room && n.getAttr('glass')) : null;
    return { glass:(other && other.getAttr('glass')) || 'cfs-glass-bronze-tinted-glass', frame:(other && other.getAttr('frame')) || 'champagne' };
  }
  function frontRow(g, of){
    // a loft is board only (PD, 11 Dec 2026: "The loft, anyway, will either be pushed to open or handled")
    const loft=!!(window.HL_KITCHEN_LOFT_BOX && HL_KITCHEN_LOFT_BOX(g)), glassNow=isGlassUnit(g), toAlu=glassNow || loft ? null : twinOf(g, true);
    const rows=of ? of.rows.filter(r=>!r.off && SHORT[r.f.id]) : [], now=of && !glassNow ? of.now : null;
    if(!rows.length && !toAlu && !glassNow) return '';
    let body=`<div class="uc-cs">${rows.map(r=>chip(SHORT[r.f.id], r.f.id===now, `data-uc="front" data-v="${esc(r.f.id)}"`, r.f.id===now || glassNow ? '' : signed(r.p-of.base), `${r.look}: ${r.what}`)).join('')}`
      + ((toAlu || glassNow) ? chip('Aluminium + glass', glassNow, `data-uc="alu"`, toAlu && toAlu.grip ? `with ${toAlu.grip}` : '', 'Glass in a slim aluminium frame') : '') + `</div>`;
    const later=of ? [...new Set(of.rows.filter(r=>r.off && SHORT[r.f.id] && /not priced/i.test(r.off)).map(r=>SHORT[r.f.id]))] : [];
    const notes=[toAlu && toAlu.grip ? `In aluminium + glass this unit is made with a ${toAlu.grip} opening only` : '', later.length ? `Made, not priced yet: ${later.join(', ')}` : ''].filter(Boolean);
    return row('Front', body, notes.length ? esc(notes.join('. ')) : '');
  }
  // a facade swap that keeps a glass unit's glass and frame (Replace makes a new unit), and drops them on a board one
  function swapKeep(g, id){
    const glass=g.getAttr('glass'), frame=g.getAttr('frame'), res=SC_KITCHEN_SWAP(g, id);
    const n=res.ok && typeof selected!=='undefined' ? selected : null;
    if(n && n!==g){ if(isGlassUnit(n)) n.setAttrs({ glass:glass || glassDefault(n).glass, frame:frame || glassDefault(n).frame }); else n.setAttrs({ glass:null, frame:null }); redrawModule(n); }
    return res;
  }
  // a glass unit back to board: the same layout in board, in the opening most of its kind in the kitchen have
  function toBoard(u){
    const tw=twinOf(u, false); if(!tw) return u;
    const others=peers(u).slice(1).filter(n=>!isGlassUnit(n)).map(n=>(SC_KITCHEN_FACADES((defOf(n).hl||{}).id)||{}).grip).filter(Boolean);
    const count={}; others.forEach(x=>count[x]=(count[x]||0)+1); const grip=Object.keys(count).sort((a, b)=>count[b]-count[a])[0];
    if(SC_KITCHEN_SWAP(u, tw.id).ok && typeof selected!=='undefined' && selected) u=selected; else return u;
    u.setAttrs({ glass:null, frame:null });
    const kf=SC_KITCHEN_FACADES((defOf(u).hl||{}).id);
    if(grip && kf && kf.grip!==grip){ const o=SC_KITCHEN_OPENING((defOf(u).hl||{}).id, grip); if(o && o.exact && SC_KITCHEN_SWAP(u, o.id).ok && selected) u=selected; }
    return u;
  }
  function glassRows(g){
    if(!isGlassUnit(g)) return '';
    const all=glasses(); if(!all.length) return '';
    const code=g.getAttr('glass') || glassDefault(g).glass, cur=all.find(x=>x.code===code) || all[0];
    const kinds=KIND_ORDER.filter(k=>all.some(x=>x.kind===k)), shades=all.filter(x=>x.kind===cur.kind);
    const sw=x=>`<i class="uc-dot" style="background:${esc(x.hex||'#ccc')}"></i>`;
    let body=`<div class="uc-cs">${kinds.map(k=>{ const f=all.find(x=>x.kind===k && (k!==cur.kind ? true : x.code===cur.code)); return chip(f.kindName, k===cur.kind, `data-uc="glass" data-v="${esc(k===cur.kind ? cur.code : (all.find(x=>x.kind===k && x.shade===cur.shade) || f).code)}"`); }).join('')}</div>`;
    if(shades.length>1) body+=`<div class="uc-cs uc-sub">${shades.map(x=>`<button class="uc-c${x.code===cur.code ? ' on' : ''}" data-uc="glass" data-v="${esc(x.code)}">${sw(x)}${esc(x.shadeName)}</button>`).join('')}</div>`;
    const metals=(window.SCGlass3D && SCGlass3D.metals ? SCGlass3D.metals() : []).sort((a, b)=>METAL_ORDER.indexOf(a.id)-METAL_ORDER.indexOf(b.id)), fr=g.getAttr('frame') || glassDefault(g).frame;
    const frame=metals.length ? row('Frame', `<div class="uc-cs">${metals.map(m=>`<button class="uc-c${m.id===fr ? ' on' : ''}" data-uc="frame" data-v="${esc(m.id)}"><i class="uc-dot" style="background:${esc(m.hex||'#999')}"></i>${esc(m.name)}</button>`).join('')}</div>`) : '';
    return row('Glass', body) + frame;
  }

  // the colour of a board front: what it is now, and the finish library to change it
  function finishRow(g, of){
    if(!window.SCFinishes || typeof FINISHES==='undefined' || isGlassUnit(g)) return '';
    const fk=window.SCFronts ? SCFronts.baseOf(g.getAttr('finish')) : g.getAttr('finish'), F=FINISHES[fk]||{};
    const lib=SCFinishes.library(), cur=lib.find(f=>f.code===F.lib), FP=window.SCFrontPicker;
    const now=of ? of.now : null, fam=(FP && FP.HOW && FP.HOW[now] && FP.HOW[now].fam) || (cur && cur.finish) || 'laminate';
    const n=lib.filter(f=>f.finish===fam && f.swatch!==false && (!window.SCShadeColours || !SCShadeColours.offered || SCShadeColours.offered(f))).length;   // the shades offered (data/shade_colours.js)
    const famName={ laminate:'laminate', acrylic:'acrylic', pu:'PU', membrane:'membrane', prelam:'pre-lam' }[fam] || fam;
    return row('Colour', `<div class="uc-col"><i class="uc-dot uc-big" style="background:${esc((cur && cur.hex) || F.col || '#ccc')}"></i><span><b>${esc((cur && cur.name) || F.n || 'Its own')}</b><small>${esc(famName)}</small></span>`
      + `<button class="uc-c" data-uc="shades" data-v="${esc(fam)}">Change colour${n ? `<small>${n} ${esc(famName)} shades</small>` : ''}</button></div>`);
  }

  function scopeRow(g){
    const r=window.HL_KITCHEN_LOFT_BOX && HL_KITCHEN_LOFT_BOX(g) ? 'loft' : roleOf(g), n=peers(g).length; if(!r || n<2 || !ROLE[r]) return '';
    return `<div class="uc-scope"><span>Change</span>${chip('This unit', scope==='one', 'data-uc="scope" data-v="one"')}${chip(`All ${n} ${ROLE[r][1]}`, scope==='all', 'data-uc="scope" data-v="all"')}</div>`;
  }

  /* ---------------- the card ---------------- */
  // the card's rows into el (the 3D card's body, or the panel's), the front and its finish when V3 has answered
  const frontMemo=new WeakMap();
  let lastG=null;
  let seq=0;
  function mount(el, g, opt){
    opt=opt||{}; if(!el || !covers(g)) return false;
    if(g!==lastG){ lastG=g; moreLay=false; }
    const my=++seq, lk=locked();
    const draw=of=>{
      el.innerHTML=`<div class="uc${lk ? ' uc-lk' : ''}">`
        + (opt.head ? `<div class="uc-h"><b>${esc((defOf(g).hl||{}).name || defOf(g).n)}</b><span>${mm(g.getAttr('wft'))} × ${mm(g.getAttr('hft')||defOf(g).heightFt)} mm · ${g.getAttr('price') ? inr(g.getAttr('price')) : ''}</span></div>` : '')
        + scopeRow(g) + sizeRow(g) + layoutRow(g) + insideRow(g) + opensRow(g)
        + (of===undefined ? row('Front', '<span class="uc-t">Asking SKU Creator V3 what it makes on this unit…</span>') : frontRow(g, of))
        + glassRows(g) + finishRow(g, of)
        + `<div class="uc-f"><button class="uc-c" data-uc="menu">⋯</button><div class="uc-m">${opt.look ? '<button data-uc="look">Look at it in 3D</button>' : ''}<button data-uc="dup">Duplicate</button><button data-uc="del" class="del">Delete</button></div></div>`
        + (lk ? `<div class="uc-n">The quotation is locked: unlock it to change the design.</div>` : '') + `</div>`;
      if(lk) el.querySelectorAll('[data-uc]').forEach(b=>{ if(!['menu','look'].includes(b.dataset.uc)) b.disabled=true; });
      wire(el, g, of, opt);
    };
    const have=frontMemo.get(g);
    if(have && have.key===keyOf(g)){ draw(have.of); return true; }
    draw(undefined);
    if(window.SCFrontPicker && SCFrontPicker.offers) SCFrontPicker.offers(g).then(of=>{ frontMemo.set(g, { key:keyOf(g), of }); if(my===seq && el.isConnected) draw(of); })
      .catch(e=>{ console.warn('[unit card]', e); if(my===seq && el.isConnected) draw(null); });
    else draw(null);
    return true;
  }
  const keyOf=g=>[g.getAttr('modType'), g.getAttr('finish'), g.getAttr('wft'), g.getAttr('hft'), g.getAttr('price')].join('|');

  function wire(el, g, of, opt){
    el.querySelectorAll('input[data-uc]').forEach(i=>{
      i.onkeydown=e=>{ e.stopPropagation(); if(e.key==='Enter') i.blur(); };
      i.onchange=()=>{ const a=i.dataset.uc; if(a==='w') SCUnitSize.set(g, i.value); else SCUnitSize.size(g, 'h', i.value); redraw(); };
    });
    el.querySelectorAll('button[data-uc]').forEach(b=>b.onclick=e=>{ e.stopPropagation(); if(b.disabled) return; act(b.dataset.uc, b.dataset.v, g, of, el, opt); });
  }

  function act(a, v, g, of, el, opt){
    if(a==='menu'){ el.querySelector('.uc-f').classList.toggle('open'); return; }
    if(a==='look'){ const L=document.querySelector('#prop [data-look]'); if(L) L.click(); else if(typeof setView==='function') setView('3d'); return; }
    if(a==='dup'){ if(window.SCUnitTools && SCUnitTools.copy(true)) SCUnitTools.paste(); redraw(); return; }
    if(a==='del'){ if(typeof deleteSelected==='function') deleteSelected(); redraw(); return; }
    if(a==='scope'){ scope=v; redraw(); return; }
    if(a==='morelay'){ moreLay=true; redraw(); return; }
    if(locked()) return toast('The quotation is locked: unlock it to change the design.', 4500);
    if(a==='w'){ SCUnitSize.set(g, v); redraw(); return; }
    if(a==='in'){
      const o=(SCV3.inside(g)||[]).find(x=>x.v===v); if(!o) return;
      if(!o.ok) return toast(`${esc(o.label)} is ${esc(o.why)}: change the unit's width first.`, 5000);
      if(o.on) return; SCV3.setInside(g, v); settle(g); return;
    }
    if(a==='lay'){
      const res=swapKeep(g, v); if(!res.ok) return toast(`That layout ${esc(res.why)}.`, 5000);
      settle(typeof selected!=='undefined' ? selected : g); return;
    }
    if(a==='grip'){
      const done=[], near=[], skip=[];
      // push to open: the same unit with no handle, on the lofts only (each redrawn); a handle again takes the push off
      if(v==='Push'){
        targetsOf(g).forEach(n=>{ const code=(defOf(n).hl||{}).code; if(!pushable(n)){ skip.push(code); return; } if(n.getAttr('push')) return; n.setAttr('push', true); redrawModule(n); done.push(code); });
        if(done.length>1 || skip.length) toast(`Push to open: ${done.length} changed${skip.length ? `; left as they were: ${esc(skip.join(', '))}` : ''}.`, 7000);
        settle(typeof selected!=='undefined' ? selected : g); return;
      }
      targetsOf(g).forEach(n=>{ if(n.getAttr('push')){ n.setAttr('push', null); redrawModule(n); } });
      targetsOf(g).forEach(n=>{ const h=defOf(n).hl||{}, kf=SC_KITCHEN_FACADES(h.id); if(!kf){ skip.push(h.code); return; } if(kf.grip===v){ done.push(h.code); return; }
        const to=SC_KITCHEN_OPENING(h.id, v); if(!to){ skip.push(`${h.code} (not made in ${v})`); return; }
        const res=swapKeep(n, to.id); if(!res.ok){ skip.push(`${h.code} (${res.why})`); return; }
        done.push(h.code); if(!to.exact) near.push(`${h.code} as ${to.label.toLowerCase()}`); });
      if(done.length>1 || near.length || skip.length) toast(`${v}: ${done.length} changed${near.length ? `; nearest layout: ${esc(near.join(', '))}` : ''}${skip.length ? `; left as they were: ${esc(skip.join(', '))}` : ''}.`, 7000);
      settle(typeof selected!=='undefined' ? selected : g); return;
    }
    if(a==='alu'){
      if(isGlassUnit(g)) return;
      const d0=glassDefault(g), done=[], skip=[];
      targetsOf(g).forEach(u=>{ if(isGlassUnit(u)) return; const tw=twinOf(u, true), code=(defOf(u).hl||{}).code; if(!tw){ skip.push(code); return; }
        const res=SC_KITCHEN_SWAP(u, tw.id); if(!res.ok){ skip.push(`${code} (${res.why})`); return; }
        const n=typeof selected!=='undefined' && selected ? selected : u; n.setAttrs({ glass:d0.glass, frame:d0.frame }); redrawModule(n); repriceModule(n); done.push(code); });
      if(done.length>1 || skip.length) toast(`Aluminium + glass: ${done.length} changed${skip.length ? `; not made in it: ${esc(skip.join(', '))}` : ''}.`, 6000);
      frontMemo.delete(g); settle(typeof selected!=='undefined' ? selected : g); return;
    }
    if(a==='glass' || a==='frame'){
      const list=targetsOf(g).filter(isGlassUnit);
      list.forEach(u=>{ u.setAttr(a, v); if(a==='glass' && !u.getAttr('frame')) u.setAttr('frame', glassDefault(u).frame); redrawModule(u); repriceModule(u); });
      settle(g); return;
    }
    if(a==='front'){
      // a glass unit to board: the same box and layout in board first, then the type
      // in the opening the kitchen's other units of its kind have (a lift-up made in glass with Gola goes back to its handle)
      const t0=targetsOf(g), list=t0.map(u=>{ if(!isGlassUnit(u)) return u; const was=u===g, nu=toBoard(u); if(was) g=nu; return nu; });
      const FP=window.SCFrontPicker; if(!FP) return;
      let n=0, skip=[];
      list.forEach(u=>{ if(u!==g && !FP.finishFor(u, v)){ skip.push((defOf(u).hl||{}).code); return; } FP.putOn(u, v); n++; });
      if(list.length>1) toast(`${n} changed${skip.length ? `; not made or priced on ${esc(skip.join(', '))}` : ''}.`, 6000);
      frontMemo.delete(g); settle(typeof selected!=='undefined' ? selected : g); return;
    }
    if(a==='shade'){
      const list=targetsOf(g).filter(u=>{ const d=defOf(u); const p=window.HL_PRICE ? HL_PRICE(d, u.getAttr('wft'), u.getAttr('hft'), u.getAttr('dft'), 'fl:'+v) : null; return !p || !p.unoffered; });
      if(!list.length) return toast('That shade is not offered on this unit.', 4000);
      SCFinishes.paint(v, 'selected', { units:list }); frontMemo.delete(g); redraw(); return;
    }
    if(a==='shades'){ const F=FINISHES[g.getAttr('finish')]||{}, r=roleOf(g);
      SCFinishes.open({ target:scope==='all' && r ? r : 'selected', finish:F.lib, fam:v }); return; }
  }

  /* ---------------- the look ---------------- */
  const CSS=`
  .uc{ font:12px Lato,Arial,sans-serif; color:#1b2230; }
  .uc-h{ padding:0 0 8px; } .uc-h b{ display:block; font-size:13px; } .uc-h span{ color:#4a4f59; font-size:11.5px; }
  .uc-scope{ display:flex; align-items:center; gap:5px; padding:0 0 8px; font-size:11px; color:#646363; border-bottom:1px solid #eef0f4; margin-bottom:6px; flex-wrap:wrap; }
  .uc-r{ display:grid; grid-template-columns:52px 1fr; gap:8px; padding:6px 0; border-bottom:1px solid #f2f3f6; align-items:start; }
  .uc-k{ font-size:10.5px; font-weight:800; letter-spacing:.03em; text-transform:uppercase; color:#284180; padding-top:6px; }
  .uc-v{ min-width:0; }
  .uc-cs{ display:flex; flex-wrap:wrap; gap:4px; } .uc-cs.uc-sub{ margin-top:5px; }
  .uc-c{ border:1px solid #dfe3eb; background:#fff; border-radius:8px; padding:5px 8px; font:700 11.5px Lato,Arial; color:#284180; cursor:pointer; line-height:1.15; text-align:left; }
  .uc-c small{ display:block; font-weight:600; font-size:10px; color:#646363; }
  .uc-c.on{ background:#284180; border-color:#284180; color:#fff; } .uc-c.uc-off{ color:#9aa3b5; border-style:dashed; } .uc-c.on small{ color:#cfd8ee; }
  .uc-c:disabled{ opacity:.45; cursor:default; }
  .uc-sz{ display:flex; align-items:center; gap:4px; flex-wrap:wrap; }
  .uc-i{ width:62px; font:700 12px Lato,Arial; padding:5px 6px; border:1px solid #d2d6de; border-radius:7px; color:#1b2230; }
  .uc-u, .uc-x, .uc-t{ font-size:11.5px; color:#4a4f59; }
  .uc-n{ font-size:10.5px; color:#646363; margin-top:4px; line-height:1.35; }
  .uc-sw{ display:flex; flex-wrap:wrap; gap:5px; }
  .uc-sw button{ width:24px; height:24px; border-radius:6px; border:2px solid #fff; box-shadow:0 0 0 1px #dfe3eb; cursor:pointer; padding:0; }
  .uc-sw button.on{ box-shadow:0 0 0 2px #284180; }
  .uc-sw .uc-more{ width:auto; min-width:34px; padding:0 6px; font:700 10.5px Lato,Arial; color:#284180; background:#f5f7fb; }
  .uc-dot{ display:inline-block; width:11px; height:11px; border-radius:3px; border:1px solid rgba(0,0,0,.15); margin-right:5px; vertical-align:-1px; }
  .uc-dot.uc-big{ width:26px; height:26px; border-radius:6px; margin:0; flex:none; }
  .uc-col{ display:flex; align-items:center; gap:8px; } .uc-col span{ flex:1; min-width:0; line-height:1.25; } .uc-col span small{ display:block; color:#646363; font-size:10.5px; }
  .uc-f{ display:flex; justify-content:flex-end; align-items:center; gap:4px; padding-top:7px; }
  .uc-f .uc-m{ display:none; order:-1; gap:2px; }
  .uc-f.open .uc-m{ display:flex; }
  .uc-m button{ border:none; background:none; text-align:left; padding:6px 10px; font:700 12px Lato,Arial; color:#284180; cursor:pointer; border-radius:6px; white-space:nowrap; }
  .uc-m button:hover{ background:#f5f8fe; } .uc-m button.del{ color:#b3261e; }
  #e3Card .uc{ padding:0 11px 10px; } #e3Card.uc-wide{ width:330px; }
  #prop .uc-box{ margin:6px 0 10px; padding:10px; border:1px solid #e3e6ec; border-radius:10px; background:#fff; }`;
  const st=document.createElement('style'); st.textContent=CSS; document.head.appendChild(st);

  /* ---------------- the panel beside it ---------------- */
  // in the plan, the card is the panel's top; in 3D, the card is beside the unit and the panel only says what it is.
  // Either way the old controls (size fields, the finish row, the front box, Replace, Duplicate, Delete) go
  const in3D=()=>{ const b=document.getElementById('v3d'); return !!(b && b.classList.contains('on')); };
  function panel(){
    const g=typeof selected!=='undefined' ? selected : null, P=document.getElementById('prop');
    if(!P || !covers(g)) return;
    const rows=[...P.querySelectorAll('.prop-row')], key=r=>{ const k=r.querySelector('.k'); return k ? k.textContent.trim() : ''; };
    rows.filter(r=>['Width', 'Height', 'Depth', 'Finish'].includes(key(r))).forEach(r=>r.remove());
    P.querySelectorAll('.us, .fp, .fl-unit, .ut, .btn.danger').forEach(n=>n.remove());
    const fr=P.querySelector('.fr'); if(fr) fr.querySelectorAll('.fr-h, .fr-o').forEach(n=>n.remove());
    P.querySelectorAll('.uc-box, .uc-3d').forEach(n=>n.remove());
    const head=P.querySelector('.pn');
    // in 3D the card is beside the unit (js/edit3d.js), except where the selection card holds the panel (js/lean_side.js):
    // there it is this card, whole (PD, 15 Dec 2026: "it doesn't even show the option. We are showing unnecessary data, but
    // not the things that enable actions")
    // in 3D the plan's own extras go too: Look at it in 3D (you are in it) and the unit's grade (the material is the
    // kitchen's, not a unit's: PD, 11 Dec 2026)
    if(in3D()){ const trim=()=>{ P.querySelectorAll('.fr').forEach(n=>n.remove()); [...P.querySelectorAll('.prop-row')].filter(r=>key(r)==='Grade').forEach(r=>r.remove()); };
      trim(); setTimeout(trim, 0); }   // (the grade row is laid after this runs)
    if(in3D() && !window.SCLean){
      const n=document.createElement('div'); n.className='uc-3d uc-n'; n.style.margin='4px 0 10px';
      n.textContent='Its size, layout, opening, front and finish are on its card, beside it in the view.';
      if(head) head.after(n); else P.prepend(n);
      return;
    }
    const box=document.createElement('div'); box.className='uc-box';
    if(head) head.after(box); else P.prepend(box);
    mount(box, g, { look:!!P.querySelector('[data-look]') });
  }
  const _rp=window.renderProps;
  if(typeof _rp==='function') window.renderProps=function(){ const r=_rp.apply(this, arguments); try{ panel(); }catch(e){ console.warn('[unit card]', e); } return r; };

  window.SCUnitCard={ covers, mount, peers, scope:()=>scope };
})();
