/* ===================== SpaceCraft Canvas: the finish library =====================
   PD, 21 Oct 2026: "We should have a finishes section which allows one to apply different kinds of finishes, not just
   the styles, but also the general pickout list from all of our laminate, membrane, PU, and all of those options ... I
   would also want to have an option where I can apply one or more colour laminates to the entire kitchen or specific
   units in the kitchen. Stainless laminates also, PU acrylic, all of those."

   SKU Creator sends every front, pre-lam and glass shade it has (HL_CATALOGUE.finish_library: its finish, family,
   surface, vendor, HomeLane code, colour and HomeLane's image of it), and prices every unit in every front finish, each
   on the board that finish goes on (hl.finishes.cost). Each shade becomes a finish here (FINISHES 'fl:<code>'), drawn in
   its colour or image and priced by its finish (js/hl_catalogue.js HL_PRICE). The Finishes panel (the sidebar's
   Finishes button, or Change finish on a unit) lists them by finish, colour and name and paints them on: the selected
   unit, a kitchen's places (base, wall, tall, loft, open shelves), the whole kitchen, the bedrooms' wardrobes, or unit by
   unit with a click. Several colours in one kitchen are several paints, one place at a time. A shade with no swatch yet
   (no image or colour from HomeLane) says so and draws neutral; a stainless shade draws as brushed metal.
   Locked quotations refuse, as the styles do; Ctrl+Z undoes a paint (js/unit_tools.js). */
(function(){
  const cat=()=>window.HL_CATALOGUE||{};
  const KEY=c=>'fl:'+c;
  const toast=(h,ms)=>{ if(window.SCHomes && SCHomes.toast) SCHomes.toast(h,ms); };
  const esc=s=>String(s==null?'':s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/"/g,'&quot;');
  const locked=()=>window.SCLock && SCLock.locked();
  const inr=n=>'₹'+Math.round(n).toLocaleString('en-IN');
  const FAM_ORDER=['laminate','high-gloss','thermo-laminate','metallic','acrylic','pu','membrane','veneer','prelam','glass','mirror'];
  const FAM_LABEL={ laminate:'Laminate', 'high-gloss':'High gloss', 'thermo-laminate':'Thermo laminate', metallic:'Metallic and stainless', acrylic:'Acrylic', pu:'PU',
    membrane:'Membrane', veneer:'Veneer', prelam:'Pre-lam', glass:'Glass', mirror:'Mirror' };
  const NEUTRAL='#b9b4ab';
  const byCode={};
  const darker=(hex, k)=>{ const n=parseInt(hex.slice(1),16), c=[n>>16&255, n>>8&255, n&255].map(v=>Math.max(0, Math.min(255, Math.round(v*k)))); return '#'+c.map(v=>v.toString(16).padStart(2,'0')).join(''); };

  /* ---------------- each shade as a finish ---------------- */
  function register(){
    if(window.SCShadeColours) SCShadeColours.fill(cat());   // a colour Atom has for a shade SKU Creator sends without one (data/shade_colours.js, PD 12 Dec 2026)
    (cat().finish_library||[]).forEach(f=>{
      byCode[f.code]=f; const k=KEY(f.code); if(FINISHES[k]) return;
      // a stainless shade with no image yet draws as brushed metal (the material, not a colour taken from its name)
      const metal=f.finish==='metallic', hex=f.hex || (metal ? (/black/i.test(f.name) ? '#4b4d52' : '#aeb2b6') : NEUTRAL);
      FINISHES[k]={ n:`${f.name} (${f.finish_name||f.finish})`, col:hex, edge:darker(hex, 0.8), col3:parseInt(hex.slice(1),16),
        glassTint:FINISHES.white.glassTint, glass3:FINISHES.white.glass3,
        gloss:['high-gloss','acrylic','glass','mirror'].includes(f.finish) || /gloss|ultra|lustre|luster|mirror/i.test(f.surface||''),
        wood:/wood/i.test(f.family||'') || f.finish==='veneer', mirror:f.finish==='mirror', glass:f.finish==='glass', metal,
        fcode:f.finish, code:f.hl_code || null, lib:f.code, tex:f.tex || null, texMm:600, noSwatch:!f.swatch, vendor:f.vendor || null };
    });
    // brushed metal in 3D: the cached shutter material made metallic (js/hl_catalogue.js shutterMat keys it by finish)
    if(window.HL_shutterMat && window.THREE) Object.keys(byCode).forEach(c=>{ const k=KEY(c), F=FINISHES[k]; if(!F || !F.metal) return;
      try{ const m=HL_shutterMat(k, F); m.metalness=0.35; m.roughness=0.38; m.envMapIntensity=1.2; m.needsUpdate=true; }catch(e){} });   // (more metal than that reads near black without the room's reflections)
  }

  /* ---------------- where a paint goes ---------------- */
  const units=()=>layer.find('.modular').filter(g=>{ const d=MODULES[g.getAttr('modType')]; return d && d.hl && d.d2!=='hlslab' && !['hob','sink','chimney','hlcurtain'].includes(d.d2); });
  const S=()=>window.SCStyles||{};
  const kitchenRole=g=>S().roleOf ? S().roleOf(g) : null;
  const wardrobeRole=g=>S().roleIn ? S().roleIn('wardrobe', g) : null;
  const tvRole=g=>S().roleIn ? S().roleIn('tv', g) : null;
  const TARGETS=[
    ['selected', 'The selected unit', g=>typeof selected!=='undefined' && selected===g],
    ['kitchen', 'The whole kitchen', g=>{ const r=kitchenRole(g); return !!r && r!=='counter'; }],
    ['base', 'Kitchen: base units', g=>kitchenRole(g)==='base'],
    ['wall', 'Kitchen: wall units', g=>kitchenRole(g)==='wall'],
    ['tall', 'Kitchen: tall units', g=>kitchenRole(g)==='tall'],
    ['loft', 'Kitchen: lofts', g=>kitchenRole(g)==='loft'],
    ['accent', 'Kitchen: open shelves', g=>kitchenRole(g)==='accent'],
    ['wardrobes', "Bedrooms: wardrobes' shutters", g=>wardrobeRole(g)==='shutter'],
    ['wardrobeLofts', "Bedrooms: wardrobes' lofts", g=>wardrobeRole(g)==='loft'],
    ['tv', 'Living: the TV wall', g=>!!tvRole(g)],
  ];
  // a passing target: the units a screen names (the one-wall view's units, js/wall_detail.js), first in the list while it lasts
  let extra=null; const targets=()=>extra ? [extra].concat(TARGETS) : TARGETS;
  // what a finish does to a unit's price (the canvas's own repricing, its grade, size, brands and swaps in, tried and put
  // back), and whether SKU Creator offers that finish on it
  function priceIn(g, k){
    const d=MODULES[g.getAttr('modType')]; if(!d) return null;
    const keep={ finish:g.getAttr('finish'), price:g.getAttr('price'), grade:g.getAttr('grade'), made:g.getAttr('made') };
    let price=null;
    try{ g.setAttr('finish', k); repriceModule(g); price=g.getAttr('price'); } finally { g.setAttrs(keep); }
    const p=window.HL_PRICE ? HL_PRICE(d, g.getAttr('wft'), g.getAttr('hft'), g.getAttr('dft'), k) : null;
    return { price, unoffered:p ? p.unoffered : null };
  }
  const signed=n=>`${n>=0?'+':'−'}${inr(Math.abs(n))}`;

  /* ---------------- painting ---------------- */
  function paint(code, target, opts){
    opts=opts||{};
    const f=byCode[code], k=KEY(code); if(!f || !FINISHES[k]) return null;
    if(locked()){ toast('The quotation is locked: unlock it to change finishes.', 4500); return null; }
    const t=targets().find(x=>x[0]===target); if(!t) return null;
    const list=opts.units || units().filter(t[2]);
    if(!list.length){ toast(target==='selected' ? 'Select a unit first, or choose where the finish goes.' : `Nothing here is ${t[1].toLowerCase()} yet: Design reveal first, or add the units.`, 4500); return null; }
    let before=0, after=0, off=0;
    list.forEach(g=>{ before+=g.getAttr('price')||0; g.setAttr('finish', k); if(!opts.byLook) g.setAttr('finishBy', 'hand'); redrawModule(g); repriceModule(g); after+=g.getAttr('price')||0;
      const d=MODULES[g.getAttr('modType')], p=window.HL_PRICE && d ? HL_PRICE(d, g.getAttr('wft'), g.getAttr('hft'), g.getAttr('dft'), k) : null; if(p && p.unoffered) off++; });
    updateSummary(); layer.batchDraw();
    if(typeof refresh3DIfActive==='function') refresh3DIfActive();
    if(window.SCHomes && SCHomes.changed) SCHomes.changed();
    if(!opts.quiet) toast(`${esc(t[1])} in <b>${esc(f.name)}</b> (${esc(f.finish_name||f.finish)}${f.hl_code ? ', '+esc(f.hl_code) : ''}): ${list.length} unit${list.length>1?'s':''}, ${signed(after-before)}${off ? `; ${off} not offered in ${esc(FAM_LABEL[f.finish]||f.finish)} by SKU Creator, priced as their own finish` : ''}${f.swatch ? '' : '. No swatch for this shade yet: drawn neutral'}. Ctrl+Z undoes it.`, 6500);
    return { count:list.length, delta:after-before, unoffered:off };
  }

  /* ---------------- the panel ---------------- */
  let el=null, fam='laminate', q='', target='kitchen', pick=null, brush=false;
  // only the shades offered: for now the 50 most used shutter shades with a colour we know (data/shade_colours.js, PD 13 Dec 2026)
  const offered=f=>!window.SCShadeColours || !SCShadeColours.offered || SCShadeColours.offered(f);
  const rank=f=>window.SCShadeColours && SCShadeColours.rank ? SCShadeColours.rank(f.code) : 0;
  const offer=()=>(cat().finish_library||[]).filter(offered);
  function shown(){
    const L=offer().filter(f=>f.finish===fam || (fam==='all'));
    const w=q.trim().toLowerCase();
    return (w ? L.filter(f=>`${f.name} ${f.hl_code||''} ${f.shade_no||''} ${f.vendor||''} ${f.family||''} ${f.surface||''}`.toLowerCase().includes(w)) : L)
      .sort((a,b)=>(rank(a)-rank(b)) || (b.swatch-a.swatch) || String(a.family||'').localeCompare(String(b.family||'')) || a.name.localeCompare(b.name));
  }
  function swatchHtml(f){
    const F=FINISHES[KEY(f.code)]||{}, bg=f.tex ? `background:${esc(F.col)} url('${esc(f.tex)}') center/cover` : f.finish==='metallic' && !f.hex ? `background:linear-gradient(115deg, ${F.col}, #e4e6e8 45%, ${F.col} 60%, ${darker(F.col,0.85)})` : `background:${esc(F.col)}`;
    return `<button class="fl-sw${pick===f.code?' on':''}${f.swatch?'':' nosw'}" data-fl="${esc(f.code)}" title="${esc(f.name)}${f.hl_code?' · '+esc(f.hl_code):''}${f.vendor?' · '+esc(f.vendor):''}${f.surface?' · '+esc(f.surface):''}${f.swatch?'':' · no swatch yet'}"><span class="fl-chip" style="${bg}"></span><span class="fl-nm">${esc(f.name)}</span><span class="fl-cd">${esc(f.hl_code||f.shade_no||'')}</span></button>`;
  }
  function counts(){ const n={}; offer().forEach(f=>{ n[f.finish]=(n[f.finish]||0)+1; }); return n; }
  function render(){
    if(!el) return;
    const n=counts(), L=shown(), f=pick && byCode[pick];
    const preview=f ? (()=>{ const t=targets().find(x=>x[0]===target), list=units().filter(t[2]); let b=0, a=0, off=0;
      list.forEach(g=>{ b+=g.getAttr('price')||0; const p=priceIn(g, KEY(f.code)); if(p){ a+=p.price; if(p.unoffered) off++; } else a+=g.getAttr('price')||0; });
      return list.length ? `${list.length} unit${list.length>1?'s':''}: ${inr(b)} to ${inr(a)} (${signed(a-b)})${off ? `, ${off} not offered in it` : ''}` : `No ${t[1].toLowerCase()} here yet`; })() : 'Pick a shade';
    el.innerHTML=`<div class="fl-h"><b>Finishes</b><span class="fl-sub">${offer().filter(f=>!['glass','mirror','metallic'].includes(f.finish)).length} most used shades, beyond the styles</span><button class="fl-x" data-act="close" title="Close">&times;</button></div>
      <div class="fl-fams">${FAM_ORDER.filter(k=>n[k]).map(k=>`<button class="fl-fam${fam===k?' on':''}" data-fam="${k}">${esc(FAM_LABEL[k]||k)} <span>${n[k]}</span></button>`).join('')}</div>
      <input class="fl-q" placeholder="Search a name, HomeLane code, vendor or surface" value="${esc(q)}">
      <div class="fl-grid">${L.length ? L.slice(0, 240).map(swatchHtml).join('') : `<div class="fl-none">${!q.trim() && (cat().finish_library||[]).some(f=>f.finish===fam) ? `No ${esc(FAM_LABEL[fam]||fam)} shade is among the 50 most used yet.` : 'No shade matches.'}</div>`}${L.length>240 ? `<div class="fl-none">${L.length-240} more: search to narrow it</div>` : ''}</div>
      <div class="fl-foot">
        <div class="fl-pick">${f ? `<b>${esc(f.name)}</b> · ${esc(f.finish_name||f.finish)}${f.family ? ' · '+esc(f.family) : ''}${f.surface ? ' · '+esc(f.surface) : ''}${f.hl_code ? ' · '+esc(f.hl_code) : ''}${f.vendor ? ' · '+esc(f.vendor) : ''}${f.swatch ? '' : ' · <span class="fl-warn">no swatch yet</span>'}` : '<span class="fl-muted">Pick a shade, then where it goes</span>'}</div>
        <div class="fl-row"><select class="fl-t">${targets().map(([k, label])=>`<option value="${k}"${k===target?' selected':''}>${esc(label)}</option>`).join('')}</select>
          <button class="btn primary fl-go" data-act="apply"${f ? '' : ' disabled'}>Apply</button>
          <button class="btn ghost fl-brush${brush?' on':''}" data-act="brush"${f ? '' : ' disabled'} title="Click units on the plan to paint them one by one; Esc stops">${brush ? 'Painting: click units' : 'Paint unit by unit'}</button></div>
        <div class="fl-prev">${esc(preview)}</div>
      </div>`;
    el.querySelectorAll('[data-fam]').forEach(b=>b.onclick=()=>{ fam=b.dataset.fam; render(); });
    el.querySelectorAll('[data-fl]').forEach(b=>b.onclick=()=>{ pick=b.dataset.fl; render(); });
    const qi=el.querySelector('.fl-q'); qi.oninput=()=>{ q=qi.value; const pos=qi.selectionStart; render(); const q2=el.querySelector('.fl-q'); q2.focus(); q2.setSelectionRange(pos, pos); };
    el.querySelector('.fl-t').onchange=e=>{ target=e.target.value; render(); };
    el.querySelector('[data-act="close"]').onclick=close;
    const go=el.querySelector('[data-act="apply"]'); if(go) go.onclick=()=>{ if(pick){ paint(pick, target); render(); } };
    const br=el.querySelector('[data-act="brush"]'); if(br) br.onclick=()=>{ brush=!brush; render(); };
  }
  function open(opts){
    opts=opts||{};
    if(!el){ el=document.createElement('div'); el.className='fl-panel'; document.body.appendChild(el); }
    // opts.units with opts.label: those units, as the first target (a wall's units, or the ones in one finish on it)
    if(opts.units){ const U=opts.units.slice(); extra=['these', opts.label || `These ${U.length} units`, g=>U.indexOf(g)>=0]; target='these'; }
    else { extra=null; if(target==='these') target='kitchen'; }
    if(opts.target) target=opts.target;
    if(opts.finish){ const f=byCode[opts.finish]; if(f){ pick=f.code; fam=f.finish; } }
    if(opts.fam && !(opts.finish && byCode[opts.finish] && byCode[opts.finish].finish===opts.fam)) fam=opts.fam;   // a front type's finish (js/front_picker.js)
    el.style.display='flex'; render();
  }
  function close(){ brush=false; if(el) el.style.display='none'; }
  // painting unit by unit: a click on a unit while the brush is on paints it (and keeps it selected as usual)
  function onClick(e){
    if(!brush || !pick || !el || el.style.display==='none') return;
    let n=e.target; while(n && n.getParent && !(n.hasName && n.hasName('modular'))) n=n.getParent();
    if(!n || !n.hasName || !n.hasName('modular')) return;
    if(units().indexOf(n)<0) return toast('That one takes no shutter finish.', 2500);
    paint(pick, 'selected', { units:[n], quiet:false }); render();
  }
  if(!window.SC_HEADLESS) document.addEventListener('keydown', e=>{ if(e.key==='Escape' && brush){ brush=false; render(); } });
  function hookStage(){ if(typeof stage!=='undefined' && stage && !stage.__flHooked){ stage.on('click.finishlib tap.finishlib', onClick); stage.__flHooked=true; } }

  /* ---------------- on the unit's panel and the sidebar ---------------- */
  // (the page's own work stays out of the headless engine, which loads this file for the finishes a saved design uses)
  const page=!window.SC_HEADLESS;
  const _rp=window.renderProps;
  if(page && typeof _rp==='function') window.renderProps=function(){ const r=_rp.apply(this, arguments); try{ unitBox(); }catch(e){ console.warn('[finishes] panel', e); } return r; };
  function unitBox(){
    const g=(typeof selected!=='undefined') ? selected : null, P=document.getElementById('prop'); if(!g || !P || !g.getAttr || !g.getAttr('isModular') || units().indexOf(g)<0) return;
    const F=FINISHES[g.getAttr('finish')]||{}, box=document.createElement('div'); box.className='fl-unit';
    box.innerHTML=`<span>Finish: <b>${esc(F.n||g.getAttr('finish')||'its own')}</b>${F.code ? ' · '+esc(F.code) : ''}</span><button class="link-btn" data-fl-open>Change finish from the library</button>`;
    box.querySelector('[data-fl-open]').onclick=()=>open({ target:'selected', finish:F.lib });
    const del=P.querySelector('.btn.danger'); if(del) P.insertBefore(box, del); else P.appendChild(box);
  }
  function sidebarButton(){
    if(document.getElementById('flOpen')) return;
    const anchor=[...document.querySelectorAll('button')].find(b=>/SCDrawings\.open/.test(b.getAttribute('onclick')||''));
    if(!anchor) return;
    const b=document.createElement('button'); b.id='flOpen'; b.className='btn ghost'; b.style.marginTop='7px'; b.textContent='Finishes';
    b.title='Every laminate, high gloss, acrylic, PU, membrane, metallic, veneer, pre-lam and glass shade: on the whole kitchen, its places or unit by unit';
    b.onclick=()=>open(); anchor.parentNode.insertBefore(b, anchor);
  }
  const css=page ? document.createElement('style') : null;
  if(css){
  css.textContent=`.fl-panel{position:fixed;right:16px;top:70px;bottom:16px;width:420px;max-width:calc(100vw - 32px);z-index:60;background:#fff;border:1px solid #e3e1db;border-radius:12px;box-shadow:0 12px 40px rgba(0,0,0,.18);display:none;flex-direction:column;font-family:Lato,Arial,sans-serif;color:#1d1f23}
  .fl-h{display:flex;align-items:baseline;gap:8px;padding:12px 14px 6px}.fl-h b{font-size:15px;color:#284180}.fl-sub{font-size:11.5px;color:#646363;flex:1}.fl-x{border:0;background:none;font-size:20px;cursor:pointer;color:#646363}
  .fl-fams{display:flex;flex-wrap:wrap;gap:5px;padding:4px 14px}.fl-fam{border:1px solid #e3e1db;background:#FAF9F5;border-radius:14px;padding:3px 9px;font-size:11.5px;cursor:pointer}.fl-fam span{color:#646363}.fl-fam.on{background:#284180;color:#fff;border-color:#284180}.fl-fam.on span{color:#cfd8ee}
  .fl-q{margin:6px 14px;padding:7px 9px;border:1px solid #e3e1db;border-radius:8px;font-size:12.5px}
  .fl-grid{flex:1;overflow:auto;display:grid;grid-template-columns:repeat(auto-fill,minmax(88px,1fr));gap:6px;padding:4px 14px 10px;align-content:start}
  .fl-sw{border:1px solid #eceae4;background:#fff;border-radius:9px;padding:5px;cursor:pointer;text-align:left;display:flex;flex-direction:column;gap:3px}.fl-sw.on{outline:2px solid #E71C24;outline-offset:1px}
  .fl-chip{height:44px;border-radius:6px;border:1px solid rgba(0,0,0,.08)}.fl-sw.nosw .fl-chip{background-image:repeating-linear-gradient(45deg,transparent 0 6px,rgba(255,255,255,.55) 6px 9px)!important}
  .fl-nm{font-size:11px;line-height:1.2;color:#1d1f23;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.fl-cd{font-size:10px;color:#646363}
  .fl-none{grid-column:1/-1;font-size:12px;color:#646363;padding:8px 0}
  .fl-foot{border-top:1px solid #eceae4;padding:10px 14px;display:flex;flex-direction:column;gap:7px;background:#FAF9F5;border-radius:0 0 12px 12px}
  .fl-pick{font-size:12px;line-height:1.4}.fl-muted{color:#646363}.fl-warn{color:#8a5a00;font-weight:700}
  .fl-row{display:flex;gap:6px;align-items:center;flex-wrap:wrap}.fl-t{flex:1;min-width:150px;padding:6px;border:1px solid #e3e1db;border-radius:7px;font-size:12px}
  .fl-brush.on{background:#E71C24;color:#fff;border-color:#E71C24}.fl-prev{font-size:11.5px;color:#646363}
  .fl-unit{margin:8px 0;padding:8px 10px;border-radius:9px;background:#FAF9F5;border:1px solid #eceae4;font-size:11.5px;line-height:1.45;display:flex;flex-direction:column;gap:3px}
  @media (max-width:520px){.fl-panel{left:16px;width:auto;top:56px}}`;
  document.head.appendChild(css);
  }

  window.SCFinishes={ open, close, paint, register, library:()=>(cat().finish_library||[]), offered:()=>offer(), key:KEY, TARGETS:TARGETS.map(([k, l])=>({ key:k, label:l })) };
  register();
  if(window.HL_READY) Promise.resolve(window.HL_READY).then(register).catch(()=>{});
  document.addEventListener('sc:catalogue', register);
  if(page){ document.addEventListener('DOMContentLoaded', ()=>{ sidebarButton(); hookStage(); }); setTimeout(()=>{ sidebarButton(); hookStage(); }, 0); }
})();
