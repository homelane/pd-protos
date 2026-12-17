/* ===================== SpaceCraft Canvas: a unit's front, as SKU Creator V3 makes it =====================
   PD, 11 Dec 2026: "once I select an item, the way I want it to work is that I should be able to change the facade to
   different types and styles. I should be able to change the finish, and I should be able to change the dimensions as
   required in the overall flow." And for anybody: nothing built is shown without its price.

   One Front box on the selected unit, in place of the Finish line and the glass chips (js/finish_library.js unitBox,
   js/fronts3d.js panel), once the unit is found in V3:
   - its V3 module: the unit's HomeLane code in V3's module map (GET /api/modules/links), then the module of that loop,
     layout and opening nearest its height (GET /api/modules?loop&layout&opening), then what it can change to
     (GET /api/modules/options/<id>). All served by SpaceCraft's own server (modules_api.py, from V3's release).
   - the front types V3 makes on it, in V3's order. A type V3 refuses is greyed with V3's why (a kitchen base unit takes
     nothing with glass; membrane made at most 600 wide, asked at this width through unit/<id>?W=&front=). A type V3
     makes but this catalogue does not price on the unit is greyed too, "not priced yet": never offered unpriced.
   - each type offered shows what the unit comes to in it, priced by the canvas as any finish is (repriceModule, tried and
     put back). A click puts it on: a board finish takes the shade of that finish nearest the unit's colour now
     (SCFinishes.paint), glass and mirror go on its doors (SCFronts.set: tinted glass is the bronze one), lacquered glass
     takes the nearest lacquered shade. Where the unit's own doors can't take glass, the catalogue's aluminium glass twin
     of it does (W2S and W2AGS, T2S-S and T2AGS-S: the same code with AGS for S), put in its place at its size, its
     finish kept, priced as the canvas prices it; a board type on a glass unit swaps back the same way.
     Then "Change the shade" opens the library at that finish.
   - its width against the widths V3 makes it at, and the other ways V3 builds it (another opening, height): shown, not
     offered, until the catalogue prices them.
   Names: by what you see first, the material after (PD, 11 Dec 2026: fronts named by what you see).
   A unit V3 has no module for keeps the two old boxes as they were. Off in the deployed build (no modules API there). */
(function(){
  if(window.SC_HEADLESS || window.SC_DEPLOY) return;
  const API='/api/modules';
  const esc=s=>String(s==null?'':s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/"/g,'&quot;');
  const inr=n=>'₹'+Math.round(n).toLocaleString('en-IN');
  const signed=n=>Math.abs(n)<1 ? 'same price' : `${n>0?'+':'−'}${inr(Math.abs(n))}`;
  const defOf=g=>(typeof MODULES!=='undefined' && MODULES[g.getAttr('modType')]) || {};
  const cat=()=>window.HL_CATALOGUE||{};
  // a unit's aluminium glass twin and its board twin, as the catalogue codes them (W2S and W2AGS)
  // (PD, 11 Dec 2026: "it is showing to me only in wooden frame and not aluminium frame, which is strange because I
  // actually sell the aluminium frame and not the wooden one": glass goes on in the aluminium frame, the lift-up's too,
  // W1TL and W1TLAG, and a unit in the wooden glass frame, W2GS or W1TLG, goes to its aluminium twin)
  const glassCode=c=>{ c=String(c||''); if(/\dAGS(?=-|$)|TLAG(?=-|$)/.test(c)) return c;
    if(/\dGS(?=-|$)/.test(c)) return c.replace(/(\d)GS(?=-|$)/, '$1AGS');
    if(/TLG?(?=-|$)/.test(c)) return c.replace(/TLG?(?=-|$)/, 'TLAG');
    return c.replace(/(\d)S(?=-|$)/, '$1AGS'); };
  const boardCode=c=>String(c||'').replace(/(\d)A?GS(?=-|$)/, '$1S').replace(/TLA?G(?=-|$)/, 'TL');
  const woodGlass=g=>/\dGS(?=-|$)|TLG(?=-|$)/.test((defOf(g).hl||{}).code||'') && !/\dAGS(?=-|$)|TLAG(?=-|$)/.test((defOf(g).hl||{}).code||'');
  // the live module of a code nearest a width (one made to measure covering it first)
  function defFor(code, wft){
    const ks=Object.keys(MODULES).filter(k=>{ const d=MODULES[k], h=d.hl; return h && h.code===code && d.d2==='hl' && !h.closed; });
    const mm=wft*304.8, fits=k=>{ const w=((MODULES[k].hl||{}).sizes||{}).w; return w && mm>=w.min-1 && mm<=w.max+1; };
    return ks.sort((a, b)=>(fits(b)-fits(a)) || Math.abs(MODULES[a].wFt-wft)-Math.abs(MODULES[b].wFt-wft))[0] || null;
  }
  const isGlassUnit=g=>!!((defOf(g).hl||{}).glass);
  // the module key a type wants on this unit: its own, or its twin (null: neither)
  function keyFor(g, type){
    const h=defOf(g).hl||{}, glassy=/^alu:/.test(type), own=g.getAttr('modType');
    if(glassy===isGlassUnit(g) && !(glassy && woodGlass(g))) return own;
    if(type==='alu:lacquered') return null;
    const k=defFor(glassy ? glassCode(h.code) : boardCode(h.code), g.getAttr('wft')); if(!k) return null;
    // hung where the unit it replaces hangs (the kitchen's top line: js/hl_catalogue.js HL_LINE_MADE)
    const m=Math.round((defOf(g).mountFt||0)*304.8), src=MODULES[k].src || k;
    return Math.abs(Math.round((MODULES[k].mountFt||0)*304.8)-m)<3 ? k : (window.HL_LINE_MADE && m ? HL_LINE_MADE(src, m) : k);
  }
  const getJ=u=>fetch(u).then(r=>r.json()).catch(()=>null);

  // what each V3 type looks like, then what it is; and the finish (js/finish_library.js families) or glass kind
  // (js/fronts3d.js KINDS) that puts it on here
  const LOOK={ prelam:['Plain matte', 'pre-laminated board'], laminate:['Matte or textured', 'laminate'], acrylic:['High gloss', 'acrylic'],
    membrane:['Soft satin, moulded', 'membrane'], pu:['Smooth painted', 'PU'], mirror:['Mirror', 'mirror on board'],
    'alu:clear':['Clear glass in a slim frame', 'aluminium'], 'alu:frosted':['Frosted glass in a slim frame', 'aluminium'],
    'alu:tinted':['Tinted glass in a slim frame', 'aluminium'], 'alu:fluted':['Fluted glass in a slim frame', 'aluminium'],
    'alu:lacquered':['Coloured glass in a slim frame', 'lacquered glass, aluminium'] };
  const HOW={ prelam:{ fam:'prelam' }, laminate:{ fam:'laminate' }, acrylic:{ fam:'acrylic' }, membrane:{ fam:'membrane' }, pu:{ fam:'pu' },
    mirror:{ kind:'mirror' }, 'alu:clear':{ kind:'clear' }, 'alu:frosted':{ kind:'frosted' }, 'alu:fluted':{ kind:'fluted' }, 'alu:tinted':{ kind:'bronze' },
    'alu:lacquered':{ fam:'glass', lacquered:true } };
  // the type a unit wears now
  function typeNow(g){
    const fk=g.getAttr('finish')||'', p=window.SCFronts && SCFronts.parse(fk);
    if(p) return { mirror:'mirror', clear:'alu:clear', frosted:'alu:frosted', fluted:'alu:fluted', bronze:'alu:tinted' }[p.kind] || null;
    if(isGlassUnit(g)) return 'alu:clear';
    const F=FINISHES[fk]||{}, fam=F.fcode || (window.HL_FAMILY ? HL_FAMILY(fk) : null);
    if(fam==='glass') return 'alu:lacquered';
    if(fam==='high-gloss' || fam==='thermo-laminate' || fam==='metallic') return 'laminate';
    return HOW[fam] ? fam : (fam ? null : 'laminate');
  }

  /* ---------------- the unit's V3 module ---------------- */
  let links=null; const memo=new Map();
  async function moduleOf(g){
    const h=defOf(g).hl||{}, code=boardCode(h.code); if(!code) return null;
    const hmm=Math.round((g.getAttr('hft')||defOf(g).heightFt||0)*304.8), key=code+'|'+hmm;
    if(memo.has(key)) return memo.get(key);
    const p=(async()=>{
      if(!links) links=getJ(API+'/links').then(L=>(L && L.modules) || []);                     // one fetch, however many units ask at once
      links=await links;
      const room=/kitchen/i.test((typeof roomOf==='function' && roomOf(g) && roomOf(g).getAttr('roomLabel'))||'');
      let all=links.filter(x=>x.brand==='HL' && x.code===code);
      // a Gola unit V3's map doesn't link (GOLA-W1S): its handle twin's module, whose fronts are the same (the opening
      // changes the box's rails, not what the fronts can be made of)
      if(!all.length && /^(NON-)?GOLA-/.test(code)) all=links.filter(x=>x.brand==='HL' && x.code===code.replace(/^(NON-)?GOLA-/, ''));
      const link=all.find(x=>x.module && (room ? /kitchen/i.test(x.room) : !/kitchen/i.test(x.room))) || all.find(x=>x.module) || all[0];
      if(!link) return null;
      if(!link.module) return { link, state:link.v3 };
      const m=link.module, q=new URLSearchParams({ loop:m.loop, layout:m.layout, opening:m.opening });
      const r=await getJ(API+'?'+q); const list=(r && r.modules) || [];
      if(!list.length) return { link, state:'not built yet' };
      const pick=list.filter(x=>!x.maker || x.maker==='hettich').concat(list).sort((a, b)=>Math.abs((a.H||hmm)-hmm)-Math.abs((b.H||hmm)-hmm))[0];
      const o=await getJ(API+'/options/'+encodeURIComponent(pick.id));
      return o && o.ok ? { link, mod:o.module, opt:o } : { link, state:'not built yet' };
    })();
    memo.set(key, p); return p;
  }
  // whether V3 makes a type "by size" at this width (asked once per module, type and width)
  const sizeMemo=new Map();
  function madeAt(id, type, W){
    const k=id+'|'+type+'|'+W; if(sizeMemo.has(k)) return sizeMemo.get(k);
    const p=fetch(`${API}/unit/${encodeURIComponent(id)}?W=${W}&front=${encodeURIComponent(type)}`).then(async r=>{ const j=await r.json().catch(()=>({}));
      return r.ok && j.ok!==false ? { ok:true } : { ok:false, why:j.reason || j.why || j.error || 'not made at this width' }; }).catch(()=>({ ok:true }));
    sizeMemo.set(k, p); return p;
  }

  /* ---------------- putting a type on, and its price ---------------- */
  const lib=()=>cat().finish_library||[];
  const rgb=h=>{ const n=parseInt(String(h||'#b9b4ab').slice(1), 16); return [n>>16&255, n>>8&255, n&255]; };
  // the shade of a finish nearest the unit's colour now (the colour stays; the type changes)
  function nearestShade(g, how, def){
    const now=FINISHES[window.SCFronts ? SCFronts.baseOf(g.getAttr('finish')) : g.getAttr('finish')]||{}, c=rgb(now.col);
    const d=def || defOf(g), all=lib().filter(f=>f.finish===how.fam && (!how.lacquered || /lacquer/i.test(`${f.family} ${f.name}`)) && f.swatch!==false);
    // the shades offered (the 50 most used, data/shade_colours.js, PD 13 Dec 2026); a type none of them is in keeps its own, so the type can still be had
    const top=all.filter(f=>!window.SCShadeColours || !SCShadeColours.offered || SCShadeColours.offered(f)), L=top.length ? top : all;
    const ok=L.filter(f=>{ const p=window.HL_PRICE ? HL_PRICE(d, g.getAttr('wft'), g.getAttr('hft'), g.getAttr('dft'), 'fl:'+f.code) : null; return !p || !p.unoffered; });
    return ok.map(f=>{ const x=rgb(f.hex); return { f, e:(x[0]-c[0])**2+(x[1]-c[1])**2+(x[2]-c[2])**2 }; }).sort((a, b)=>a.e-b.e).map(o=>o.f)[0] || null;
  }
  // the finish a type would put on this unit (null: the catalogue doesn't price it here)
  function finishFor(g, type){
    const how=HOW[type]; if(!how) return null;
    const k=keyFor(g, type); if(!k) return null;
    if(k!==g.getAttr('modType')){                                                         // on its twin: clear glass as made, or a board finish
      if(type==='alu:clear') return window.SCFronts ? SCFronts.baseOf(g.getAttr('finish')) : g.getAttr('finish');
      if(/^alu:/.test(type) || type==='mirror' || !how.fam) return null;
      const f=nearestShade(g, how, MODULES[k]); return f ? 'fl:'+f.code : null; }
    if(type==='alu:clear' && isGlassUnit(g)) return window.SCFronts ? SCFronts.baseOf(g.getAttr('finish')) : g.getAttr('finish');
    if(how.kind){ if(!window.SCFronts || !SCFronts.offered(g).includes(how.kind)) return null; return SCFronts.keyOf(how.kind, g.getAttr('finish')); }
    const f=nearestShade(g, how); return f ? 'fl:'+f.code : null;
  }
  // the unit's price in a finish, tried and put back
  function priceIn(g, fk, key){
    // (a twin tried in the unit's place, its side panels as the unit's, then put back)
    const keep={ modType:g.getAttr('modType'), finish:g.getAttr('finish'), price:g.getAttr('price'), grade:g.getAttr('grade'), made:g.getAttr('made') };
    let price=null;
    try{ if(window.SCFronts) SCFronts.ensure(fk); if(key) g.setAttr('modType', key); g.setAttr('finish', fk); repriceModule(g); price=g.getAttr('price'); } catch(e){ price=null; } finally { g.setAttrs(keep); }
    return price;
  }
  function putOn(g, type){
    if(window.SCLock && SCLock.locked()) return window.SCHomes && SCHomes.toast && SCHomes.toast('The quotation is locked: unlock it to change the front.', 4500);
    const how=HOW[type], fk=finishFor(g, type), key=keyFor(g, type); if(!fk || !key) return;
    if(key!==g.getAttr('modType')){ swapTo(g, key, fk); return; }
    if(how.kind) return SCFronts.set(g, how.kind);
    if(window.SCFronts && SCFronts.parse(g.getAttr('finish'))) SCFronts.set(g, null);   // glass off its doors first
    SCFinishes.paint(fk.slice(3), 'selected', { units:[g] });
    if(typeof renderProps==='function') renderProps();
  }

  // the twin in the unit's place: the same wall, middle and size, its finish (and the chat's swap does the same: js/chat.js)
  function swapTo(g, key, fk){
    const room=typeof roomOf==='function' ? roomOf(g) : null; if(!room) return;
    const side=modSide(g), at=(side==='T'||side==='B') ? g.x()-room.x() : g.y()-room.y(), before=g.getAttr('price')||0;
    const n=placeModAt(key, room, side, at, g.getAttr('wft'));
    n.setAttrs({ wft:g.getAttr('wft'), hft:g.getAttr('hft'), finish:fk, grade:g.getAttr('grade')||n.getAttr('grade'), scid:g.getAttr('scid') });
    g.destroy(); if(window.HL_SIDES) HL_SIDES('edit', room); redrawModule(n); repriceModule(n);
    if(typeof updateSummary==='function') updateSummary(); layer.batchDraw();
    if(typeof refresh3DIfActive==='function') refresh3DIfActive();
    if(window.SCHomes && SCHomes.changed) SCHomes.changed();
    if(window.SCHomes && SCHomes.toast) SCHomes.toast(`${esc(MODULES[key].n)} in its place: ${signed((n.getAttr('price')||0)-before)}`, 3500);
    selected=n; if(typeof renderProps==='function') renderProps();
  }

  /* ---------------- the box ---------------- */
  const CSS=`#prop .fp{ margin:8px 0 10px; padding:9px 10px; border:1px solid #e5e5e5; border-radius:10px; background:#fafaf8; font-size:11.5px; line-height:1.4 }
  #prop .fp-h{ font-size:11px; font-weight:700; color:#284180; text-transform:uppercase; letter-spacing:.04em; margin-bottom:2px }
  #prop .fp-s{ color:#646363; margin-bottom:6px }
  #prop .fp-o{ display:flex; flex-direction:column; gap:3px }
  #prop .fp-o button{ font:inherit; text-align:left; padding:5px 8px; border-radius:8px; border:1px solid #d2d2d2; background:#fff; cursor:pointer; display:flex; justify-content:space-between; gap:8px }
  #prop .fp-o button b{ font-weight:700 } #prop .fp-o button span{ color:#646363; white-space:nowrap }
  #prop .fp-o button.on{ background:#284180; border-color:#284180; color:#fff } #prop .fp-o button.on span{ color:#cfd8ee }
  #prop .fp-o button:disabled{ cursor:default; background:#f3f2ee; color:#9a9893; border-style:dashed } #prop .fp-o button:disabled span{ color:#9a9893; white-space:normal; text-align:right }
  #prop .fp-row{ margin-top:7px; display:flex; justify-content:space-between; gap:8px; align-items:baseline }
  #prop .fp-warn{ color:#8a5a00; font-weight:700 } #prop .fp-more{ margin-top:6px; color:#646363 }`;
  const st=document.createElement('style'); st.textContent=CSS; document.head.appendChild(st);

  // the front types V3 makes on a unit, each priced on it (or refused with why): { mod, opt, now, base, W, rows }, null when
  // V3 has no module for it (the unit card, js/unit_card.js, reads it too)
  async function offers(g){
    const found=await moduleOf(g); if(!found || !found.mod) return null;
    const { mod, opt }=found, W=Math.round(g.getAttr('wft')*304.8), now=typeNow(g), base=g.getAttr('price')||0;
    const rows=await Promise.all((opt.fronts||[]).map(async f=>{
      const [look, what]=LOOK[f.id] || [f.label, ''];
      if(f.offered==='never') return { f, look, what, off:f.why || 'not made on this unit' };
      if(f.offered==='by size'){ const s=await madeAt(mod.id, f.id, W); if(!s.ok) return { f, look, what, off:s.why }; }
      const fk=finishFor(g, f.id); if(!fk) return { f, look, what, off:'V3 makes it; not priced in this catalogue yet' };
      const p=f.id===now ? base : priceIn(g, fk, keyFor(g, f.id)); return p==null ? { f, look, what, off:'not priced yet' } : { f, look, what, p };
    }));
    return { mod, opt, now, base, W, rows };
  }
  let seq=0;
  async function box(){
    const g=typeof selected!=='undefined' ? selected : null, P=document.getElementById('prop');
    if(!g || !P || !g.getAttr || !g.getAttr('isModular') || !defOf(g).hl || defOf(g).d2!=='hl' || !window.SCFinishes) return;
    if(window.SCUnitCard && SCUnitCard.covers(g)) return;                                  // its front is on the unit's card
    const my=++seq, of=await offers(g);
    if(my!==seq || selected!==g || !of) return;                                           // another unit picked since, or none in V3
    const { mod, opt, now, base, W }=of, rows=of.rows.slice();
    if(my!==seq || selected!==g) return;
    // types refused for one reason are one row (a kitchen base unit's mirror and five glasses: one line, one why)
    const rowsIn=[]; rows.forEach(r=>{ const q=r.off && rowsIn.find(x=>x.off===r.off); if(q){ q.ids.push(r.f.id); return; } rowsIn.push(Object.assign({ ids:[r.f.id] }, r)); });
    rowsIn.forEach(r=>{ if(r.ids.length<2) return; const glass=r.ids.every(id=>id==='mirror' || /^alu:/.test(id));
      r.look=glass ? (r.ids.includes('mirror') ? 'Mirror or glass in a slim frame' : 'Glass in a slim frame') : r.ids.map(id=>(LOOK[id]||[id])[0]).join(', '); });
    rows.length=0; rows.push(...rowsIn);
    const [lo, hi]=opt.widths || mod.widths || [];
    const alt=opt.alternatives||{}, other=[].concat((alt.opening||[]).map(a=>a.value), (alt.H||[]).length ? [`${(alt.H||[]).length+1} heights`] : []);
    const el=document.createElement('div'); el.className='fp';
    el.innerHTML=`<div class="fp-h">Front</div>
      <div class="fp-s">${esc(mod.label)}${mod.opening ? ', '+esc(mod.opening.toLowerCase()) : ''}: what SKU Creator V3 makes on it, each at what this unit comes to</div>
      <div class="fp-o">${rows.map(r=>r.off
        ? `<button disabled title="${esc(r.f.label)}: ${esc(r.off)}"><b>${esc(r.look)}</b><span>${esc(r.off)}</span></button>`
        : `<button data-fp="${esc(r.f.id)}" class="${r.f.id===now?'on':''}" title="${esc(r.f.label)}"><b>${esc(r.look)}</b><span>${r.f.id===now ? 'on it, '+inr(r.p) : esc(r.what)+' · '+signed(r.p-base)}</span></button>`).join('')}</div>
      <div class="fp-row"><span>Shade: <b>${esc((FINISHES[g.getAttr('finish')]||{}).n || 'its own')}</b></span><button class="link-btn" data-fp-shade>Change the shade</button></div>
      <div class="fp-row"><span>Width: <b>${W} mm</b></span><span class="${lo && (W<lo || W>hi) ? 'fp-warn' : ''}">${lo ? (W<lo || W>hi ? `V3 makes it ${lo} to ${hi} mm` : `made ${lo} to ${hi} mm`) : ''}</span></div>
      ${other.length ? `<div class="fp-more">V3 also builds it ${esc(other.join(', '))}: not priced in this catalogue yet.</div>` : ''}`;
    el.querySelectorAll('[data-fp]').forEach(b=>b.onclick=()=>putOn(g, b.dataset.fp));
    el.querySelector('[data-fp-shade]').onclick=()=>{ const t=typeNow(g), how=HOW[t]||{}, F=FINISHES[g.getAttr('finish')]||{};
      SCFinishes.open({ target:'selected', finish:F.lib, fam:how.fam || (how.kind ? null : 'laminate') }); };
    // in place of the old Finish line and glass chips (their Look at it in 3D stays)
    P.querySelectorAll('.fp').forEach(n=>n.remove());
    const fl=P.querySelector('.fl-unit'); if(fl) fl.remove();
    const fr=P.querySelector('.fr'); if(fr){ fr.querySelectorAll('.fr-h, .fr-o').forEach(n=>n.remove()); }
    const anchor=P.querySelector('.fr') || P.querySelector('.ut') || P.querySelector('.btn.danger'); if(anchor) P.insertBefore(el, anchor); else P.appendChild(el);
  }
  const _rp=window.renderProps;
  if(typeof _rp==='function') window.renderProps=function(){ const r=_rp.apply(this, arguments); box().catch(e=>console.warn('[front picker]', e)); return r; };
  window.SCFrontPicker={ moduleOf, finishFor, typeNow, offers, putOn, LOOK, HOW };
})();
