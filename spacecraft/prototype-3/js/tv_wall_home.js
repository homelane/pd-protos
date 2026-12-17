/* ===================== SpaceCraft Canvas: a TV wall from the builder, into the home =====================
   PD, 13 Dec 2026: "the translation from this to the home is not happening": a wall made in the TV wall builder
   (tvwall.html: yours, kept in this browser, and the study's 24) laid on the open home's living room TV wall.

   1. fit      the living room's TV wall is measured (SCComposer.read: its clear stretch and the ceiling) and the builder's
               wall is fitted to it by the builder's own rulebook (TVW.fit), centred on the home's TV where it can be
   2. translate each part of the fitted wall becomes the catalogue's part that makes it, at its width and place along the
               wall, in the finish library shade nearest its colour (of the shades offered): the console (floating or
               standing), the panel behind the TV (fluted panelling when it is fluted floor to ceiling, else a backdrop panel
               at its height), the flanks (fluted panelling, or panels), the storage (a tall glass display, a tall open
               unit, or open wall shelves), the floating shelf (open wall shelves). What the catalogue has no part for (the
               panel's outline when it is not straight, an open tier, a soffit, the light, the decor, the props, a teapoy)
               is said, not laid
   3. lay      the composer lays it (SCComposer.lay: the wall's own units out, these in, made to measure where the unit is,
               the TV on its column, nothing on a door's swing), priced and in the quote; Ctrl+Z undoes it

   Steps 1 and 2 run in SpaceCraft's backend (PD, 13 Dec 2026: "move the translation into the backend"): engine/tv-wall.mjs
   on the design engine, through /api/tvwall (tvwall_api.py). This page measures the room, sends it, and lays what comes back.

   await SCTvWallHome.walls()          the walls on offer (yours, then the 24 from the backend)
   await SCTvWallHome.translate(wall)  { comp, fitted, fittedSpec, laidAs, notes, drawn, shades } without laying
   await SCTvWallHome.use(wall)        translate and lay; returns the composer's { did, refused } with the notes
   SCTvWallHome.open(name)       the picker on the canvas
   On this Mac only: never in the deployed build. */
(function(){
  if(window.SC_DEPLOY) return;
  const KEY='sc.tvwall.saved', USE='sc.tvwall.use';
  const T=()=>window.TVW, C=()=>window.SCComposer;
  const esc=s=>String(s==null ? '' : s).replace(/[&<>"']/g, c=>({ '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;' }[c]));
  const toast=(h, ms)=>{ if(window.SCHomes && SCHomes.toast) SCHomes.toast(h, ms); };
  const R0=Math.round;

  // the catalogue this page is on (the top bar's menu), so the backend translates on the same one
  const catKey=()=>{ try{ if(window.SCCatalogueMenu && SCCatalogueMenu.on) return SCCatalogueMenu.on(); }catch(e){} const id=((window.HL_CATALOGUE||{}).release||{}).id||''; return /^v2/.test(id) ? 'v2' : 'v1'; };
  const api=async(url, body)=>{ const r=await fetch(url, body ? { method:'POST', headers:{ 'Content-Type':'application/json' }, body:JSON.stringify(body) } : {}); const j=await r.json(); if(!j || !j.ok) throw new Error((j && j.error) || 'no answer'); return j; };

  // the walls on offer: yours (kept in this browser by the builder), then the study's 24 as SpaceCraft's backend serves them
  let refs=null;
  async function walls(){
    let mine=[]; try{ mine=JSON.parse(localStorage.getItem(KEY)||'[]'); }catch(e){}
    if(!refs) refs=(await api('/api/tvwall/walls?catalogue='+catKey())).refs;
    // everyone's, from the shared library (js/tv_wall_library.js): those not already kept in this browser
    let lib=[]; try{ lib=(window.SCTvLib && await SCTvLib.list()) || []; }catch(e){}
    const shared=lib.filter(r=>!mine.some(w=>w.name===r.name)).map(r=>({ name:r.name, by:`${r.owner||'someone'}${r.made==='claude' ? ', read by Claude from a picture' : ''}`, note:r.note, spec:r.spec, at:r.savedAt }));
    return mine.map(w=>({ name:w.name, by:w.by==='claude' ? 'Claude, from a picture' : 'built by hand', spec:w.spec, at:w.at })).concat(shared)
      .concat(refs.filter(r=>r.ten).map(r=>({ name:r.name, by:'PD\'s ten (from his photos, 14 Dec 2026)', note:r.note, spec:r.spec, ref:true, ten:true })))
      .concat(refs.filter(r=>!r.ten).map(r=>({ name:r.name, by:'the study\'s reference', note:r.note, spec:r.spec, ref:true })));
  }

  // the stretch of the TV wall a wall can stand on: its clear stretch (SCComposer.read) less what a door sweeps within
  // 600 mm of it (the composer takes out anything laid on a door's swing), the piece with the home's TV in it, else the longest
  function usable(R){
    const out={ from:0, len:R.wall.clear_mm, cut:[] };
    try{ const LVs=layer.find('.room').filter(r=>window.SCSpace && SCSpace.isLiving(r));
      const tv=layer.find('.sku').find(n=>!n.getAttr('prop') && /^(tv|hlf_tv)/.test(n.getAttr('skuId')||'') && LVs.includes(roomOf(n))); if(!tv) return out;
      const room=roomOf(tv), side=R.wall.side, F=typeof FT!=='undefined' ? FT : 26, mm=px=>px/F*304.8, hz=side==='T' || side==='B';
      const [a, b]=longestClearOnSide(room, side), D=600/304.8*F, rx=room.x(), ry=room.y(), rw=room.width(), rh=room.height();
      const band=side==='T' ? { x:rx, y:ry, w:rw, h:D } : side==='B' ? { x:rx, y:ry+rh-D, w:rw, h:D } : side==='L' ? { x:rx, y:ry, w:D, h:rh } : { x:rx+rw-D, y:ry, w:D, h:rh };
      let pieces=[[a, b]];
      layer.find('.room').forEach(rm=>(rm.openings||[]).forEach(o=>{ if(o.getAttr('openType')!=='door' || o.getAttr('slide') || o.getAttr('open')) return;   // an opening with no door (an open join) swings nothing
        const sd=o.getAttr('side'), c=o.getAttr('off'), w=o.getAttr('wpx'), d=w+8, X=rm.x(), Yy=rm.y(), W=rm.width(), H=rm.height();
        const k=sd==='T' ? { x:X+c-w/2, y:Yy, w, h:d } : sd==='B' ? { x:X+c-w/2, y:Yy+H-d, w, h:d } : sd==='L' ? { x:X, y:Yy+c-w/2, w:d, h:w } : { x:X+W-d, y:Yy+c-w/2, w:d, h:w };
        if(!(k.x<band.x+band.w && k.x+k.w>band.x && k.y<band.y+band.h && k.y+k.h>band.y)) return;
        const u=hz ? k.x-rx : k.y-ry, v=u+(hz ? k.w : k.h);
        const next=[]; pieces.forEach(([p, q])=>{ if(v<=p || u>=q){ next.push([p, q]); return; } if(u>p) next.push([p, u]); if(v<q) next.push([v, q]); });
        if(next.length!==pieces.length || next.some((x, i)=>x[0]!==pieces[i][0] || x[1]!==pieces[i][1])) out.cut.push(`${rm.getAttr('roomLabel')||rm.getAttr('rtype')||'a room'}'s door`);
        pieces=next; }));
      const tvAt=a+R.wall.tv_centre_mm/304.8*F, best=pieces.find(([p, q])=>tvAt>=p && tvAt<=q && mm(q-p)>=1800) || pieces.slice().sort((p, q)=>(q[1]-q[0])-(p[1]-p[0]))[0];
      if(!best) return Object.assign(out, { len:0 });
      out.from=Math.round(mm(best[0]-a)); out.len=Math.round(mm(best[1]-best[0]));
    }catch(e){ console.warn('[tv wall home] usable', e); }
    return out;
  }

  // the canvas measures; SpaceCraft's backend translates (engine/tv-wall.mjs through /api/tvwall/translate: the fit by the
  // builder's rulebook, each part as the catalogue's, the nearest shades offered, what is not as drawn)
  function measure(){
    if(!C()) return { error:'The composer is not loaded' };
    const R=C().read(); if(R.error) return { error:R.error };
    return { room:{ side:R.wall.side, clear_mm:R.wall.clear_mm, length_mm:R.wall.length_mm, ceiling_mm:R.wall.ceiling_mm, tv_centre_mm:R.wall.tv_centre_mm, usable:usable(R) } };
  }
  async function translate(wall){
    const m=measure(); if(m.error) return m;
    let r; try{ r=await api('/api/tvwall/translate', { wall:{ name:wall.name, spec:wall.spec, byHand:!!wall.byHand }, room:m.room, catalogue:catKey() }); }
    catch(e){ return { error:`SpaceCraft's backend did not translate it: ${e.message||e}` }; }
    r.usable=m.room.usable;
    const mine=((window.HL_CATALOGUE||{}).release||{}).id;
    if(r.release && mine && r.release.id!==mine) r.notes=r.notes.concat([`translated on catalogue ${r.release.id}; this page is on ${mine}`]);
    return r;
  }

  // the other floor units standing on the TV wall (a crockery unit beside the TV): a preset is the whole wall, with its own
  // storage, so they go with the TV wall's own units (PD, 13 Dec 2026: the TV unit "replaced with any of the other presets")
  function others(){ try{ const R=C().read(); if(R.error) return [];
      const tv=layer.find('.sku').find(n=>!n.getAttr('prop') && /^(tv|hlf_tv)/.test(n.getAttr('skuId')||'') && window.SCSpace && SCSpace.isLiving(roomOf(n))); if(!tv) return [];
      const room=roomOf(tv), side=R.wall.side;
      return layer.find('.modular').filter(g=>g.getLayer() && roomOf(g)===room && modSide(g)===side && !(C().onTvWall && C().onTvWall(g)) && ((MODULES[g.getAttr('modType')]||{}).mountFt||0)<4);
    }catch(e){ return []; } }
  async function use(wall){
    const t=await translate(wall); if(t.error){ toast(`Not laid: ${esc(t.error)}`, 8000); return t; }
    // the design check's must-haves before and after: what this wall adds is said with it (a rule of the house the drawing
    // breaks, such as one tall glass unit a living space, is PD's to weigh against the drawing, so it is laid and said)
    const musts=()=>{ try{ return window.SCCheck ? (SCCheck.run().issues||[]).filter(i=>i.kind==='must-have').map(i=>({ k:i.rule+'|'+i.where+'|'+i.title, t:`${i.title} (${i.where}): ${i.what||''} ${i.fix||''}`.trim() })) : []; }catch(e){ return []; } };
    const before=new Set(musts().map(x=>x.k));
    const r=layTranslated(wall, t); if(r.error){ toast(`Not laid: ${esc(r.error)}`, 8000); return r; }
    await r.bays;
    const checks=musts().filter(x=>!before.has(x.k)).map(x=>x.t);
    const out=Object.assign({ checks }, r);
    if(typeof autosave==='function') try{ autosave(); }catch(e){}
    last=out; return out;
  }

  /* ---------------- on the canvas: a chip beside Compose, the walls, and what was laid ---------------- */
  const CSS=`#scTvwChip{border:1px solid var(--line);background:#fff;border-radius:100px;padding:5px 12px;font:700 12px var(--font);color:var(--royal);cursor:pointer;white-space:nowrap;margin-left:6px}
  #scTvw{position:fixed;top:64px;left:50%;transform:translateX(-50%);width:min(860px,94vw);max-height:78vh;overflow:auto;background:#fff;border:1px solid var(--line);border-radius:12px;box-shadow:0 12px 40px rgba(0,0,0,.18);padding:16px 18px;z-index:61;font:13px/1.5 var(--font);color:#000}
  #scTvw h4{margin:0 0 4px;font:700 14px var(--font);color:var(--royal)} #scTvw .m{color:var(--grey);font-size:12px;margin-bottom:8px}
  #scTvw .k{font:700 11px var(--font);color:var(--grey);text-transform:uppercase;letter-spacing:.04em;margin:12px 0 4px}
  #scTvw .x{position:absolute;top:10px;right:12px;border:0;background:none;font-size:18px;cursor:pointer;color:var(--grey)}
  #scTvw .grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(190px,1fr));gap:10px}
  #scTvw .card{border:1px solid var(--line);border-radius:8px;padding:6px;cursor:pointer;font-size:11.5px;line-height:1.35} #scTvw .card:hover{border-color:var(--royal)} #scTvw .card.on{border-color:var(--royal);box-shadow:0 0 0 2px #8CC0E5}
  #scTvw .card svg{width:100%;height:110px;display:block;background:#faf9f5;border-radius:5px;margin-bottom:4px} #scTvw .card small{color:var(--grey)}
  #scTvw ul{margin:2px 0 0 18px;padding:0} #scTvw .b{border:1px solid var(--line);background:#fff;border-radius:6px;padding:5px 12px;font:700 12px var(--font);color:var(--royal);cursor:pointer}
  #scTvw .pre{display:grid;grid-template-columns:240px 1fr;gap:14px;align-items:start} #scTvw .pre svg{width:100%;background:#faf9f5;border-radius:6px}`;
  let last=null;
  const thumb=spec=>{ try{ return window.TVW_DRAW ? TVW_DRAW(T().clean(spec), { thumb:true }) : ''; }catch(e){ return ''; } };
  function panel(){ let p=document.getElementById('scTvw'); if(!p){ p=document.createElement('div'); p.id='scTvw'; document.body.appendChild(p);
    p.addEventListener('click', onClick); ['pointerdown', 'wheel', 'keydown'].forEach(t=>p.addEventListener(t, e=>e.stopPropagation())); } p.style.display=''; return p; }
  let list=[], pick=null;
  async function open(name){
    if(!T()){ toast('The TV wall builder\'s rulebook is not loaded on this page'); return; }
    try{ list=await walls(); }catch(e){ toast(`The TV walls didn't come from SpaceCraft's backend: ${esc(e.message||e)}`, 8000); return; } pick=name ? list.findIndex(w=>w.name===name) : -1; if(pick<0) pick=null;
    const R=C() && C().read(), p=panel(), mine=list.filter(w=>!w.ref), ten=list.filter(w=>w.ten), refs=list.filter(w=>w.ref && !w.ten);
    const card=w=>{ const i=list.indexOf(w); return `<div class="card${i===pick ? ' on' : ''}" data-i="${i}">${thumb(w.spec)}<b>${esc(w.name)}</b><br><small>${esc(w.by)} · ${w.spec.wall ? w.spec.wall.w+' × '+w.spec.wall.h+' mm' : ''}${w.note ? ' · '+esc(w.note) : ''}</small></div>`; };
    p.innerHTML=`<button class="x" title="Close">×</button><h4>A TV wall from the builder</h4>
      <div class="m">${R && !R.error ? `This living room's TV wall: ${R.wall.clear_mm} mm clear of ${R.wall.length_mm}, the ceiling at ${R.wall.ceiling_mm} mm. The wall you pick is fitted to it by the builder's rules, then laid with the catalogue's parts, priced and in the quote, in place of the TV wall there now. Ctrl+Z undoes it.` : esc((R && R.error) || 'No living room TV wall in this design')}
        <button class="b" data-photo="1" style="margin-left:6px">From a photo</button> <a href="tvwall.html" target="_blank" rel="noopener">Open the builder</a></div>
      <div id="scTvwPre"></div>
      <div class="k">PD's ten: the look every wall keeps to</div><div class="grid">${ten.map(card).join('')}</div>
      ${mine.length ? `<div class="k">Yours, from the builder</div><div class="grid">${mine.map(card).join('')}</div>` : '<div class="k">Yours, from the builder</div><div class="m">None saved in this browser yet: build one in the builder and press Save.</div>'}
      <div class="k">The study's 24 (older)</div><div class="grid">${refs.map(card).join('')}</div>`;
    if(pick!=null) preview(pick);
  }
  async function preview(i){
    pick=i; const w=list[i], el=document.getElementById('scTvwPre'); if(!el) return;
    document.querySelectorAll('#scTvw .card').forEach(c=>c.classList.toggle('on', +c.dataset.i===i));
    el.innerHTML=`<div class="k">${esc(w.name)}</div><div class="m">Fitting it to this wall…</div>`;
    const t=await translate(w); if(pick!==i) return;
    if(t.error){ el.innerHTML=`<div class="k">${esc(w.name)}</div><div>Can't be laid here: ${esc(t.error)}</div>`; return; }
    el.innerHTML=`<div class="k">${esc(w.name)}, fitted to this wall</div><div class="pre"><div>${thumb(t.fittedSpec)}</div><div>
      <div>${t.fitted[0]} × ${t.fitted[1]} mm${t.changes.length ? `, from ${t.wasSize[0]} × ${t.wasSize[1]}: ${t.changes.length} change${t.changes.length>1 ? 's' : ''} by the rules` : ''}${t.fitNotes.length ? ' ('+esc(t.fitNotes.join('; '))+')' : ''}</div>
      ${t.split ? `<div class="k">Modular: boxes and the back panel, V3 where it makes them</div><ul>${t.split.modular.map(x=>`<li>${esc(x)}</li>`).join('')}</ul>${t.split.nonModular.length ? `<div class="k">Non-modular: flutes, beads and the design pieces, apart</div><ul>${t.split.nonModular.map(x=>`<li>${esc(x)}</li>`).join('')}</ul>` : ''}` : `<div class="k">Laid with the catalogue's parts</div><ul>${t.laidAs.map(x=>`<li>${esc(x)}</li>`).join('')}</ul>`}
      ${Object.keys(t.shades).length ? `<div class="k">In the nearest shades offered</div><ul>${Object.entries(t.shades).map(([a, b])=>`<li>${esc(a)}: ${esc(b)}</li>`).join('')}</ul>` : ''}
      ${t.notes.length ? `<div class="k">Not as drawn</div><ul>${t.notes.map(x=>`<li>${esc(x)}</li>`).join('')}</ul>` : ''}
      ${t.drawn.length && !t.split ? `<div class="k">In the builder's drawing only, not laid or priced</div><div>${esc(t.drawn.join('; '))}</div>` : ''}
      <div class="k">&nbsp;</div><button class="b" data-lay="${i}">Lay it on this TV wall</button></div></div>`;
  }
  function done(r){
    const el=document.getElementById('scTvwPre'); if(!el) return;
    el.innerHTML=`<div class="k">${esc(r.name)}, laid</div><ul>${r.did.map(x=>`<li>${esc(x)}</li>`).join('')}</ul>
      ${r.refused.length ? `<div class="k">Not laid</div><ul>${r.refused.map(x=>`<li>${esc(x)}</li>`).join('')}</ul>` : ''}
      ${r.checks.length ? `<div class="k">The design check now asks (must)</div><ul>${r.checks.map(x=>`<li>${esc(x)}</li>`).join('')}</ul>` : ''}
      ${r.notes.length ? `<div class="k">Not as drawn</div><ul>${r.notes.map(x=>`<li>${esc(x)}</li>`).join('')}</ul>` : ''}
      ${r.drawn.length ? `<div class="k">In the builder's drawing only</div><div>${esc(r.drawn.join('; '))}</div>` : ''}
      <div class="m" style="margin-top:8px">Priced and in the quote. Ctrl+Z undoes it.</div>`;
    el.scrollIntoView({ block:'nearest' });
  }
  function onClick(e){
    const p=document.getElementById('scTvw');
    if(e.target.closest('.x')){ p.style.display='none'; return; }
    if(e.target.closest('[data-photo]')){ p.style.display='none'; if(window.SCTvPhoto) SCTvPhoto.open(); return; }
    const b=e.target.closest('[data-lay]'); if(b){ b.disabled=true; b.textContent='Laying…'; use(list[+b.dataset.lay]).then(r=>{ if(r && !r.error){ done(r); toast(`<b>${esc(r.name)}</b> laid on the TV wall: ${esc(r.did.join(', '))}. Ctrl+Z undoes it.`, 10000); } else { b.disabled=false; b.textContent='Lay it on this TV wall'; } }); return; }
    const c=e.target.closest('[data-i]'); if(c){ preview(+c.dataset.i); document.getElementById('scTvwPre').scrollIntoView({ block:'nearest' }); }
  }
  function chip(){
    const at=document.getElementById('scComposeChip') || document.getElementById('scReviewChip') || document.getElementById('scCheck'); if(!at) return;
    let b=document.getElementById('scTvwChip');
    if(!b){ if(!document.getElementById('scTvwCss')){ const st=document.createElement('style'); st.id='scTvwCss'; st.textContent=CSS; document.head.appendChild(st); }
      b=document.createElement('button'); b.id='scTvwChip'; b.type='button'; b.textContent='TV wall from the builder'; b.title='Lay a wall from the TV wall builder (yours, or the study\'s 24) on this living room\'s TV wall, fitted to it and priced';
      b.onclick=()=>open(); at.insertAdjacentElement('afterend', b); }
    let ok=false; try{ const r=C() && C().read(); ok=!!(r && !r.error); }catch(e){}
    b.style.display=ok ? '' : 'none';
    // the backend loads the design engine on the catalogue picked the first time it is asked (about 5 to 12 s): ask early
    if(ok && !refs && !warming){ warming=true; walls().catch(()=>{}).finally(()=>{ warming=false; }); }
  }
  let warming=false;
  // the builder's "Use in a home" (tvwall.html) opens the picker here on that wall
  window.addEventListener('storage', e=>{ if(e.key!==USE || !e.newValue) return; try{ const v=JSON.parse(e.newValue); open(v.name); }catch(err){} });
  if(typeof updateSummary==='function'){ const _u=window.updateSummary; window.updateSummary=function(){ const r=_u.apply(this, arguments); try{ chip(); }catch(e){} return r; }; }
  setTimeout(chip, 1800);

  // a selected unit of the TV wall: its panel offers the presets (PD, 13 Dec 2026: "the TV unit ... replaced with any of the
  // other presets, either using chat manually or any other system")
  if(typeof renderProps==='function'){ const _rp=window.renderProps; window.renderProps=function(){ const r=_rp.apply(this, arguments);
    try{ const g=typeof selected!=='undefined' ? selected : null, el=document.getElementById('prop');
      if(el && g && g.hasName && g.hasName('modular') && C() && C().onTvWall && C().onTvWall(g) && !el.querySelector('#scTvwSwap')){
        const d=document.createElement('div'); d.innerHTML=`<button id="scTvwSwap" class="btn" type="button" style="width:100%;margin:8px 0">Replace the TV wall with a preset</button>`;
        d.firstChild.onclick=()=>open(); el.insertBefore(d.firstChild, el.children[1]||null); } }catch(e){ console.warn('[tv wall home] panel', e); }
    return r; }; }
  // the chat's set_tv_wall: a wall by name (or the nearest name), translated ahead so the chat's step lays it at once
  async function find(name){ const L=await walls(), q=String(name||'').toLowerCase().trim();
    return L.find(w=>w.name.toLowerCase()===q) || L.find(w=>w.name.toLowerCase().includes(q) || (q && q.includes(w.name.toLowerCase()))) || null; }
  // lay a translated wall: the other floor units on the TV wall go, the composer lays it, the wall is kept with the design
  // (its fitted spec is what Edit changes), and each console laid is built in V3's bays from the wall's fronts, after
  // (r.bays, a promise: a bay V3 refuses keeps the catalogue console and is said)
  function layTranslated(wall, t, opts){ opts=opts||{}; const gone=others().map(g=>{ const n=(MODULES[g.getAttr('modType')]||{}).n; g.destroy(); return n; });
    const r=C().lay(t.comp, { by:opts.by || 'builder', id:wall.name, wallOnly:true }); if(r.error) return r; if(gone.length) r.did=[`taken off the wall: ${gone.join(', ')}`].concat(r.did||[]);
    const keep=()=>{ try{ if(typeof currentParams!=='undefined' && currentParams) currentParams.tvWallBuilder={ name:wall.name, base:wall.base || wall.name, edits:wall.edits || [], at:new Date().toISOString(), fitted:t.fitted, fittedSpec:t.fittedSpec, usable:t.usable||null, laid:r.did, refused:r.refused, notes:t.notes, drawn:t.drawn, shades:t.shades, by:opts.by || 'builder', pieces:(currentParams.tvWallBuilder && currentParams.tvWallBuilder.name===wall.name && currentParams.tvWallBuilder.pieces) || undefined }; }catch(e){} };
    keep(); try{ if(window.SCTvWall3D && SCTvWall3D.remember) SCTvWall3D.remember(currentParams.tvWallBuilder, r.made); }catch(e){}   // each piece's place as laid (js/tv_wall_3d.js)
    const want=(r.made||[]).filter(g=>g.getAttr('wantBays'));
    // then every console still the catalogue's becomes V3's TV unit in bays (PD, 15 Dec 2026: "all the presets we created now,
    // we should just put them in V3 by default"): a preset is laid as V3, never left on the V2 console (js/to_v3.js)
    const toV3=async()=>{ if(window.SCToV3) try{ const x=await SCToV3.home({ quiet:true }); (x.did||[]).forEach(d=>r.did.push(d)); (x.refused||[]).forEach(d=>r.refused.push(d)); }catch(e){ r.refused.push(`into V3: ${e.message||e}`); } };
    r.bays=(async()=>{ if(!want.length || !window.SCTvUnit || !SCTvUnit.intoBays){ await toV3(); return; }
      for(const g of want){ const kinds=g.getAttr('wantBays'); g.setAttr('wantBays', null);
        try{ const n=await SCTvUnit.intoBays(g, kinds); if(n && n.why) r.refused.push(`the console's fronts as V3's bays: ${n.why.join('; ')} (the catalogue console is kept)`);
          else r.did.push(`the console in V3's bays: ${kinds.join(', ')}`); }catch(e){ r.refused.push(`the console's bays: ${e.message||e}`); } }
      await toV3();
      keep(); if(typeof updateSummary==='function') try{ updateSummary(); }catch(e){} if(typeof refresh3DIfActive==='function') try{ refresh3DIfActive(); }catch(e){} layer.batchDraw(); })();
    return Object.assign({ name:wall.name }, t, r); }
  /* ---------------- Edit this TV wall (PD, 14 Dec 2026: "allow the composition edits, like the shelf placements can be moved
     ... the drawer types can be changed, or the back panel itself can be evolved or changed to something else ... add a panel
     over a panel") ----------------
     The wall laid on this design (kept as its fitted builder wall, currentParams.tvWallBuilder) changed part by part with the
     builder's own fields (TVW.EDITS: shelves, the console and its fronts, the panel, a panel on the panel, the flanks), drawn
     at once with the builder's rules, then laid again in one step (translated by the backend, priced, the console in V3's
     bays). The same edits the composer's Claude may make (TVW.edit) */
  const kept=()=>{ try{ const k=typeof currentParams!=='undefined' && currentParams && currentParams.tvWallBuilder; return k && k.fittedSpec ? k : null; }catch(e){ return null; } };
  const getP=(o, p)=>p.split('.').reduce((a, k)=>a==null ? a : a[k], o);
  let draft=null, draftEdits=[], draftBase=null, draftFrom=null;
  const shows=(spec, p)=>{ const f=T().FIELD[p]; if(!f) return false; const st=f.layer, L=st.path ? getP(spec, st.path.join('.')) : spec[st.key];
    if(st.needs && !st.needs(spec)) return false; if(st.kind && L[st.kind]==='none' && f.k!==st.kind) return false; return !f.when || !!f.when(L); };
  function control(p){ const f=T().FIELD[p], v=getP(draft, p), M=T().MATERIALS;
    const input=f.t==='choice' ? `<select data-p="${p}">${f.opts.map(([x, n])=>`<option value="${esc(x)}" ${String(x)===String(v) ? 'selected' : ''}>${esc(n)}</option>`).join('')}</select>`
      : f.t==='num' ? `<input type="number" data-p="${p}" value="${esc(v)}" min="${f.min}" max="${f.max}" step="${f.step}" style="width:90px">`
      : `<select data-p="${p}">${f.none ? `<option value="" ${!v ? 'selected' : ''}>${esc(f.none)}</option>` : ''}${Object.keys(M).map(k=>`<option value="${k}" ${k===v ? 'selected' : ''}>${esc(M[k].n)}</option>`).join('')}</select>`;
    return `<label style="display:flex;justify-content:space-between;gap:8px;align-items:center;margin:3px 0"><span>${esc(f.label)}</span>${input}</label>`; }
  function editOpen(){
    const k=kept(); if(!T()){ toast('The TV wall builder\'s rulebook is not loaded on this page'); return; }
    if(!k){ toast('This TV wall was not laid from a wall of the builder: pick one (TV wall from the builder, or Compose TV wall) and it can be edited part by part.', 7000); return; }
    if(!draft || draftBase!==k.at){ draft=T().clean(k.fittedSpec); draftFrom=T().clone(draft); draftEdits=[]; draftBase=k.at; }
    editDraw();
  }
  function editDraw(){
    const k=kept(), p=panel(), E=T().EDITS, broken=T().check(draft).filter(r=>!r.ok && r.level==='must');
    p.innerHTML=`<button class="x" title="Close">×</button><h4>Edit this TV wall</h4>
      <div class="m">${esc(k.base || k.name)}${(k.edits||[]).length ? `, with ${k.edits.length} edit${k.edits.length>1 ? 's' : ''}` : ''}, as laid on this wall (${k.fitted ? k.fitted.join(' × ')+' mm' : ''}). Change a part and it is drawn here by the builder's rules; Lay the changes lays the wall again, priced. Ctrl+Z undoes it.</div>
      <div class="pre" style="grid-template-columns:300px 1fr"><div>${thumb(draft)}
        ${broken.length ? `<div class="k">Must fix before it is laid</div><ul>${broken.map(r=>`<li>${esc(r.text)}: ${esc(r.why)}</li>`).join('')}</ul>` : `<div class="m" style="margin-top:6px">Every must holds.</div>`}
        ${draftEdits.length ? `<div class="k">Your changes</div><ul>${draftEdits.map(e=>`<li>${esc(e)}</li>`).join('')}</ul>` : ''}
        <div style="display:flex;gap:6px;margin-top:8px"><button class="b" data-edlay ${broken.length || !draftEdits.length ? 'disabled' : ''}>Lay the changes</button><button class="b" data-edreset ${draftEdits.length ? '' : 'disabled'}>Start again</button></div>
        <div id="scTvwEdOut"></div></div>
      <div>${Object.entries(E).map(([key, g])=>{ const ps=g.paths.filter(x=>shows(draft, x)); return ps.length ? `<div class="k">${esc(g.title)}</div>${ps.map(control).join('')}` : ''; }).join('')}</div></div>`;
    p.querySelectorAll('[data-p]').forEach(el=>el.onchange=()=>{ const path=el.dataset.p, r=T().edit(draft, [{ path, value:el.value }]);
      if(r.refused.length){ toast(esc(r.refused.join('; ')), 5000); editDraw(); return; }
      draft=r.spec; draftEdits=T().describe(draftFrom, draft).map(x=>x.text); editDraw(); });   // the changes from the wall as laid, net
  }
  async function editLay(btn){
    const k=kept(); if(!k || !draft) return; btn.disabled=true; btn.textContent='Laying…';
    const all=(k.edits||[]).concat(draftEdits), wall={ name:`${k.base || k.name}, edited`, base:k.base || k.name, edits:all, spec:draft };
    const t=await translate(wall); if(t.error){ toast(`Not laid: ${esc(t.error)}`, 8000); btn.disabled=false; btn.textContent='Lay the changes'; return; }
    const go=async()=>{ const r=layTranslated(wall, t, { by:'edit' }); if(!r.error) await r.bays; return r; };   // laid and its bays built: one undo step
    const r=window.SCUnitTools && SCUnitTools.hold ? await SCUnitTools.hold(go) : await go(); if(r.error){ toast(`Not laid: ${esc(r.error)}`, 8000); btn.disabled=false; btn.textContent='Lay the changes'; return; } if(typeof autosave==='function') try{ autosave(); }catch(e){}
    draft=null; editOpen();
    const el=document.getElementById('scTvwEdOut'); if(el) el.innerHTML=`<div class="k">Laid</div><ul>${r.did.map(x=>`<li>${esc(x)}</li>`).join('')}</ul>
      ${r.refused.length ? `<div class="k">Not laid</div><ul>${r.refused.map(x=>`<li>${esc(x)}</li>`).join('')}</ul>` : ''}
      ${r.notes.length ? `<div class="k">Not as drawn</div><ul>${r.notes.map(x=>`<li>${esc(x)}</li>`).join('')}</ul>` : ''}`;
    toast(`<b>TV wall laid again</b> with your changes. Ctrl+Z undoes it.`, 6000);
  }
  document.addEventListener('click', e=>{ const p=document.getElementById('scTvw'); if(!p || !p.contains(e.target)) return;
    if(e.target.closest('[data-edreset]')){ draft=null; editOpen(); }
    const b=e.target.closest('[data-edlay]'); if(b && !b.disabled) editLay(b); });
  function editChip(){
    const at=document.getElementById('scTvwChip'); if(!at) return; let b=document.getElementById('scTvwEdChip');
    if(!b){ b=document.createElement('button'); b.id='scTvwEdChip'; b.type='button'; b.textContent='Edit TV wall'; b.className=''; b.style.cssText=at.style.cssText;
      b.setAttribute('style', 'border:1px solid var(--line);background:#fff;border-radius:100px;padding:5px 12px;font:700 12px var(--font);color:var(--royal);cursor:pointer;white-space:nowrap;margin-left:6px');
      b.title='Move the shelves, change the console\'s fronts, change the panel, add a panel on the panel: drawn at once, laid again priced'; b.onclick=()=>editOpen(); at.insertAdjacentElement('afterend', b); }
    let on=false; try{ on=!!kept() && layer.find('.modular').some(g=>g.getAttr('composed')); }catch(e){}
    b.style.display=on ? '' : 'none';
  }
  if(typeof updateSummary==='function'){ const _u2=window.updateSummary; window.updateSummary=function(){ const r=_u2.apply(this, arguments); try{ editChip(); }catch(e){} return r; }; }
  setTimeout(editChip, 2000);
  if(typeof renderProps==='function'){ const _rp2=window.renderProps; window.renderProps=function(){ const r=_rp2.apply(this, arguments);
    try{ const g=typeof selected!=='undefined' ? selected : null, b=g && g.getAttr && g.getAttr('customBack'), el0=document.getElementById('prop');   // a custom back says how it is priced
      if(b && el0 && !el0.querySelector('#scBackNote')){ const base=(+g.getAttr('price')||0)-(window.HL_BACK_PRICE ? HL_BACK_PRICE(g, 0) : 0), d=document.createElement('div'); d.id='scBackNote'; d.style.cssText='font-size:12px;color:var(--grey);margin:6px 0';
        d.textContent=`A custom back, made to order (an estimate): the catalogue's plain panel at this size${b.factor!==1 ? `, x${b.factor} (${(b.why||[]).join(', ')})` : ''}${(b.metres||[]).length ? `, plus ${b.metres.map(x=>`${x.what} ${x.m} m`).join(', ')}` : ''}. The figures are relative: PD's to set in js/tv_wall_rules.js (BACK).`;
        el0.insertBefore(d, el0.children[1]||null); } }catch(e){}
    try{ const el=document.getElementById('prop'), sw=el && el.querySelector('#scTvwSwap');
      if(sw && kept() && !el.querySelector('#scTvwEdit')){ const b=document.createElement('button'); b.id='scTvwEdit'; b.className='btn'; b.type='button'; b.style.cssText='width:100%;margin:0 0 8px';
        b.textContent='Edit this TV wall: shelves, fronts, panel'; b.onclick=()=>editOpen(); sw.insertAdjacentElement('afterend', b); } }catch(e){ console.warn('[tv wall home] edit button', e); }
    return r; }; }

  window.SCTvWallHome={ walls, measure, translate, use, open, find, layTranslated, others, edit:editOpen, last:()=>last };
})();
