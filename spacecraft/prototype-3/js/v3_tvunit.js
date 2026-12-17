/* ===================== js/v3_tvunit.js =====================
   The TV unit as a set of boxes, each bay changed on its own (PD, 13 Dec 2026: "I also want to be able to change what
   happens to each slot if there's a base unit hanging or sitting on the floor in the TV unit ... It should not feel like one
   cohesive unit, but like a set of boxes put together"; "one shell with dividers, 200 upwards"; "typically, our preference
   will be drawers. I think that's the most versatile one. Else ... horizontal doors with the hinges at the bottom or at the
   top, not the side ... or they're open").

   SKU Creator V3's loop W5, built by SpaceCraft's server from its bays (GET /api/layers/tvunit, engine/tvunit-layers.mjs):
   one shell with one divider between two bays, each bay drawers (1 to 3), a flap-down, a lift-up, open (0 to 3 shelves) or
   a side-hinged shutter, in that order. A choice V3 refuses comes back with its why and nothing changes.
   - Two units: the TV unit on its plinth (v3_tvunit) and hung (v3_tvunit_wall), each the catalogue's own TV console's
     place, size range and price basis (since 15 Dec 2026 priced by V3 material, js/v3_price.js).
   - A placed one keeps its bays and V3's drawing on the unit ('tvu', saved with the home); the 3D draws it from V3's parts.
     Resized, it is built again in even bays of drawers.
   - Any TV console on the canvas offers "Build it in bays": the V3 unit in its place, at its width.
   This Mac only (the deployed build has no layers API). Loaded after js/v3_units.js and js/front_picker.js. */
(function(){
  if(window.SC_HEADLESS || window.SC_DEPLOY || typeof MODULES==='undefined') return;
  const API='/api/layers/tvunit', MMF=304.8, ft=mm=>mm/MMF, mm=f=>Math.round(f*MMF);
  const esc=s=>String(s==null?'':s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/"/g,'&quot;');
  const toast=(t, ms)=>{ if(window.SCHomes && SCHomes.toast) SCHomes.toast(esc(t), ms||4500); };
  const LIMIT={ min:400, max:2400 }, PLINTH=100;      // V3's W5 (engine/v3/src/rules/tvunit.mjs)
  // the pieces the same shell makes: the TV unit on its plinth or hung, and the add-ons over and beside the TV (PD, 13 Dec
  // 2026: "We should also have closed or open shelving or cabinetry options as standalone features to add on top. Basically,
  // we're treating the TV unit as a composite with different elements going together"): a wall cabinet over the TV at 1.65 m
  // (horizontal doors, PD's second choice after drawers, as the composer's wall unit over the TV sits) and open shelving
  // beside it. Each in the place of the catalogue's own piece of that kind (its 2D, role and price basis)
  const PIECE={
    floor:{ id:'v3_tvunit', n:'TV unit in bays, on a plinth', mount:'floor', H:400, D:430, W:1800, base:d=>d.hl.role==='tvConsole' },
    wall:{ id:'v3_tvunit_wall', n:'TV unit in bays, hung', mount:'wall', H:400, D:430, W:1800, at:400, base:d=>d.hl.role==='tvHanging' },
    wallcab:{ id:'v3_wallcab', n:'Wall cabinet in bays', mount:'wall', H:400, D:330, W:1200, at:1650, fill:{ kind:'liftup' }, addon:true, base:d=>d.hl.role==='tvWallUnit' },
    shelves:{ id:'v3_shelves', n:'Open shelving in bays', mount:'wall', H:784, D:330, W:600, at:1100, fill:{ kind:'open', shelves:1 }, addon:true, base:d=>d.hl.code==='OW-UNIT' || d.hl.role==='tvWallUnit' },
  };
  const ID=Object.fromEntries(Object.entries(PIECE).map(([k, p])=>[k, p.id]));
  const HEIGHTS={ floor:[208, 400, 432], wall:[208, 400, 592, 784] }, DEPTHS=[330, 380, 430], HUNG_AT=[400, 900, 1100, 1200, 1400, 1500, 1650, 1800];

  /* ---------------- the two units ---------------- */
  // each in the place of the catalogue's own TV console: its 2D, role and price basis, at V3's sizes
  function base(ok){ return Object.keys(MODULES).map(k=>MODULES[k]).filter(d=>d && d.d2==='hl' && d.hl && ok(d) && !d.discontinued && !d.v3 && !d.v3tv)
    .sort((a, b)=>(/OSPO/.test(b.hl.code)?1:0)-(/OSPO/.test(a.hl.code)?1:0) || a.wFt-b.wFt)[0] || null; }
  Object.entries(PIECE).forEach(([piece, P])=>{
    const b=base(P.base); if(!b || MODULES[P.id]) return;
    const HT=P.mount==='floor' ? P.H+PLINTH : P.H, S=b.sizes||{};
    const fix=(ax, v)=>({ min:v, max:v, step:1, built:S[ax] ? S[ax].built : v });
    MODULES[P.id]=Object.assign({}, b, { id:P.id, n:P.n,
      v3tv:{ piece, mount:P.mount, of:b.id, code:b.hl.code, addon:!!P.addon }, wFt:ft(P.W), heightFt:ft(HT), depthFt:ft(P.D), mountFt:P.mount==='wall' ? ft(P.at) : (b.mountFt||0),
      sizes:Object.assign({}, S, { w:{ min:LIMIT.min, max:LIMIT.max, step:1, built:S.w ? S.w.built : mm(b.wFt) }, h:fix('h', HT), d:fix('d', P.D) }),
      hl:Object.assign({}, b.hl, { glb:null, glb_url:null, v3:{ loop:'W5' } }) });
  });
  if(!MODULES[ID.floor] && !MODULES[ID.wall]) return;
  const isTv=g=>{ const d=g && g.getAttr && MODULES[g.getAttr('modType')]; return !!(d && d.v3tv); };
  const isConsole=g=>{ const d=g && g.getAttr && MODULES[g.getAttr('modType')]; return !!(d && !d.v3tv && d.hl && (d.hl.role==='tvConsole' || d.hl.role==='tvHanging')); };

  /* ---------------- built by the server ---------------- */
  const saved=g=>{ try{ return JSON.parse(g.getAttr('tvu')||'null'); }catch(e){ return null; } };
  async function build(state){
    const r=await fetch(API+'?s='+encodeURIComponent(JSON.stringify(state))); if(!r.ok) return { ok:false, why:[`the server answered ${r.status}`] };
    return r.json();
  }
  const pending=new WeakSet();
  // the unit as V3 builds it at its width now: its own bays while they add up to it, else even bays of drawers
  async function rebuild(g, change){
    const d=MODULES[g.getAttr('modType')], W=mm(g.getAttr('wft')||d.wFt), S=saved(g), P=PIECE[d.v3tv.piece]||{};
    const first={ mount:P.mount||d.v3tv.mount, H:P.H, D:P.D, piece:d.v3tv.piece, ...(P.fill ? { fill:P.fill } : {}), ...(P.mount==='wall' ? { mountAt:P.at } : {}) };
    const st=Object.assign(first, S && S.state ? S.state : {}, change||{}, { W });
    if(!change && S && S.state && Math.abs((S.state.W||0)-W)>25) delete st.bays;
    const r=await build(st);
    // a build started for a width the unit no longer has (placed at its piece's width, then set to its own): dropped
    if(Math.abs(mm(g.getAttr('wft')||d.wFt)-W)>1) return { ok:true, stale:true };
    if(!r.ok) return r;
    g.setAttr('tvu', JSON.stringify({ state:r.state, drawn:r.drawn, bays:r.bays, warnings:r.warnings, label:r.label }));
    if(Math.abs(mm(g.getAttr('wft'))-r.W)>1){ g.setAttr('wft', ft(r.W)); if(typeof redrawModule==='function') redrawModule(g); }
    if(typeof repriceModule==='function') repriceModule(g);
    return r;
  }
  const after=()=>{ if(typeof updateSummary==='function') updateSummary(); if(typeof layer!=='undefined') layer.batchDraw();
    if(typeof refresh3DIfActive==='function') refresh3DIfActive(); if(window.SCHomes && SCHomes.changed) SCHomes.changed(); };

  /* ---------------- 3D: V3's parts ---------------- */
  const _b3=window.buildModule3D;
  window.buildModule3D=function(def, L, D, H, fk, grade, rec){
    if(!def || !def.v3tv || !window.SCV3 || !SCV3.draw) return _b3.apply(this, arguments);
    const g=rec && rec.node, S=g && saved(g), Wmm=mm(L||def.wFt);
    if(!S || !S.drawn || Math.abs(S.drawn.W-Wmm)>25){
      // not built at this width yet: built now, drawn when it comes (the console's own model meanwhile)
      if(g && !pending.has(g)){ pending.add(g); rebuild(g).then(r=>{ pending.delete(g); if(r && r.ok) after(); else toast(`TV unit: ${(r && r.why || []).join('; ')}`); }).catch(()=>pending.delete(g)); }
      return _b3.apply(this, [MODULES[def.v3tv.of] || def].concat([].slice.call(arguments, 1)));
    }
    const m=S.drawn, G=new THREE.Group(), v=new THREE.Group(), fin=SCV3.finishOf(def, fk), Dft=D || def.depthFt;
    v.scale.set(1/MMF, 1/MMF, 1/MMF);
    // hung at its own height (a wall cabinet or shelving moved up or down on its card), else its piece's
    const at=S.state && S.state.mountAt>0 ? S.state.mountAt/MMF : (def.mountFt||0);
    v.position.set(-m.W/2/MMF, at+(m.wall ? 0 : (m.lift||0)/MMF), -Dft/2);
    v.name='v3unit'; v.userData.v3='W5:'+(S.state && S.state.bays || []).map(b=>b.kind).join('|');
    SCV3.draw(v, m, fin, S.state && S.state.opening==='Push');
    // a TV unit is seen from above and stands on its own plinth: its top and its plinth boards in the finish, as its end
    // sides are (the kitchen's drawing leaves a top to the counter and clips an aluminium skirting behind its legs)
    const skin=new Set();
    v.children.forEach(o=>{ if(!o.isMesh || !o.geometry || !o.geometry.parameters) return;
      if(o.userData.skirting){ skin.add(o); return; }
      const p=o.geometry.parameters, y0=o.position.y-p.height/2, y1=o.position.y+p.height/2;
      const wide=p.width>m.W*0.5;   // a hung piece is seen from below too: its underside in the finish
      if(y1<=0.5 || (y1>=m.H-0.5 && wide) || (m.wall && y0<=0.5 && wide)) o.material=fin; });
    skin.forEach(o=>v.remove(o));
    G.add(v); G.userData.v3=v.userData.v3; return G;
  };

  /* ---------------- the box on the selected unit ---------------- */
  const KN={ drawers:'Drawers', flapdown:'Flap-down', liftup:'Lift-up', open:'Open', shutter:'Shutter' };
  const CSS=`#prop .tvb{ margin:8px 0 10px; padding:9px 10px; border:1px solid #e5e5e5; border-radius:10px; background:#fafaf8; font-size:11.5px; line-height:1.4 }
    #prop .tvb-h{ font-weight:700; font-size:12px } #prop .tvb-s{ color:#777; margin:2px 0 7px }
    #prop .tvb-strip{ display:flex; gap:2px; height:30px; margin:0 0 8px; border:1px solid #ddd; border-radius:4px; overflow:hidden; background:#ddd }
    #prop .tvb-strip>div{ background:#fff; display:flex; align-items:center; justify-content:center; font-size:10px; color:#555; cursor:pointer }
    #prop .tvb-strip>div.on{ background:#eef3fb; color:#284180; font-weight:700 }
    #prop .tvb-row{ display:grid; grid-template-columns:auto 1fr auto; gap:6px; align-items:center; margin:3px 0 }
    #prop .tvb-row b{ min-width:52px; display:inline-block } #prop .tvb select{ font:inherit; padding:2px 3px; border:1px solid #ccc; border-radius:5px; background:#fff; max-width:100% }
    #prop .tvb-w{ display:flex; gap:2px } #prop .tvb-w button, #prop .tvb-act button{ font:inherit; border:1px solid #ccc; background:#fff; border-radius:5px; padding:1px 6px; cursor:pointer }
    #prop .tvb-w button:disabled{ opacity:.35; cursor:default } #prop .tvb-act{ display:flex; gap:5px; flex-wrap:wrap; margin-top:7px }
    #prop .tvb-warn{ color:#9a5b00; margin-top:6px } #prop .tvb-busy{ opacity:.55; pointer-events:none }`;
  function css(){ if(document.getElementById('tvb-css')) return; const s=document.createElement('style'); s.id='tvb-css'; s.textContent=CSS; document.head.appendChild(s); }
  let busy=false;
  async function apply(g, change, el){
    if(busy) return; if(window.SCLock && SCLock.locked()) return toast('The quotation is locked: unlock it to change the TV unit.');
    busy=true; if(el) el.classList.add('tvb-busy');
    const before=saved(g);
    try{ const r=await rebuild(g, change); if(!r.ok){ toast(`V3 can't make that: ${(r.why||[]).join('; ')}`, 6000); return; }
      // an add-on moved or grown into the TV's zone is put back (the TV stays clear)
      const dv=MODULES[g.getAttr('modType')].v3tv;
      if(dv.addon && before && before.state){ const room=roomOf(g), side=modSide(g), base=layer.find('.modular').find(u=>{ const e=MODULES[u.getAttr('modType')]; return e && e.v3tv && !e.v3tv.addon && roomOf(u)===room && modSide(u)===side; }) || g;
        if(covers(g, room, side, tvZone(room, side, base))){ await rebuild(g, before.state); toast('That would cover the TV: put back as it was.', 5000); return; } }
      const d=MODULES[g.getAttr('modType')]; if(d.v3tv.addon && (change.H || change.mountAt)){ const fit=await settle(roomOf(g), modSide(g)); if(fit.length) toast(fit.join('; '), 5000); }
      after(); }
    catch(e){ toast(`The TV unit couldn't be built: ${e.message||e}`); }
    finally{ busy=false; if(typeof selected!=='undefined' && selected===g && typeof renderProps==='function') renderProps(); }
  }
  function bayRow(b, i, n, bays){
    const kinds=b.kinds.map(k=>`<option value="${k.kind}" ${k.kind===b.kind?'selected':''} ${k.ok?'':'disabled'}>${esc(k.label)}${k.ok?'':` (${esc(k.why)})`}</option>`).join('');
    const sub=b.kind==='drawers' ? `<select data-n="${i}">${[1, 2, 3].map(x=>`<option ${x===(b.n||1)?'selected':''} value="${x}">${x} drawer${x>1?'s':''}</option>`).join('')}</select>`
      : b.kind==='open' ? `<select data-sh="${i}">${[0, 1, 2, 3].map(x=>`<option ${x===(b.shelves||0)?'selected':''} value="${x}">${x ? x+' shel'+(x>1?'ves':'f') : 'no shelf'}</option>`).join('')}</select>` : '';
    const nb=i<n-1 ? i+1 : i-1;
    return `<div class="tvb-row"><span><b>Bay ${i+1}</b>${b.W} mm</span><span style="display:flex;gap:4px"><select data-k="${i}">${kinds}</select>${sub}</span>
      <span class="tvb-w" title="Wider or narrower by 50 mm, from or to bay ${nb+1}"><button data-w="${i}" data-d="-50" ${b.W-50<200?'disabled':''}>−</button><button data-w="${i}" data-d="50" ${bays[nb].W-50<200?'disabled':''}>+</button></span></div>`;
  }
  function box(){
    const g=typeof selected!=='undefined' ? selected : null, P=document.getElementById('prop');
    if(!g || !P || !g.getAttr || !g.getAttr('isModular')) return;
    P.querySelectorAll('.tvb').forEach(n=>n.remove());
    css();
    const el=document.createElement('div'); el.className='tvb';
    if(isConsole(g)){
      const d=MODULES[g.getAttr('modType')], mount=d.hl.role==='tvHanging' || (d.mountFt||0)>0.5 ? 'wall' : 'floor';
      if(!MODULES[ID[mount]]) return;
      el.innerHTML=`<div class="tvb-h">Build it in bays</div><div class="tvb-s">SKU Creator V3's TV unit in its place: one shell with dividers, each bay drawers, a flap-down, a lift-up, open or a shutter, changed one by one.</div>
        <div class="tvb-act"><button data-make>Build it in bays</button></div>`;
      el.querySelector('[data-make]').onclick=()=>makeBays(g, mount);
    } else if(isTv(g)){
      const S=saved(g);
      if(!S || !S.bays || !S.state || Math.abs((S.state.W||0)-mm(g.getAttr('wft')))>25){ el.innerHTML=`<div class="tvb-h">TV unit in bays</div><div class="tvb-s">Being built by SKU Creator V3…</div>`;
        if(!pending.has(g)){ pending.add(g); rebuild(g).then(r=>{ pending.delete(g); if(r.ok){ after(); if(selected===g) renderProps(); } else toast(`TV unit: ${(r.why||[]).join('; ')}`); }).catch(()=>pending.delete(g)); } }
      else {
        const st=S.state, bays=S.bays, n=bays.length, W=bays.reduce((a, b)=>a+b.W, 0), dv=MODULES[g.getAttr('modType')].v3tv, hung=st.mount==='wall';
        const Hs=HEIGHTS[hung ? 'wall' : 'floor'].concat(HEIGHTS[hung ? 'wall' : 'floor'].includes(st.H) ? [] : [st.H]).sort((a, b)=>a-b);
        const ats=HUNG_AT.concat(HUNG_AT.includes(st.mountAt) || !st.mountAt ? [] : [st.mountAt]).sort((a, b)=>a-b);
        el.innerHTML=`<div class="tvb-h">${esc(MODULES[g.getAttr('modType')].n)} · ${W} mm</div>
          <div class="tvb-s">${dv.addon ? 'One shell with dividers, hung, each bay on its own' : 'Each bay on its own, drawers first'} (SKU Creator V3's W5). A choice V3 can't make is greyed with why.</div>
          <div class="tvb-strip">${bays.map((b, i)=>`<div style="flex:${b.W}" title="Bay ${i+1}: ${esc(KN[b.kind])}, ${b.W} mm">${esc(KN[b.kind])}${b.kind==='drawers' ? ' '+(b.n||1) : ''}</div>`).join('')}</div>
          ${bays.map((b, i)=>bayRow(b, i, n, bays)).join('')}
          <div class="tvb-row"><span><b>Height</b></span><span><select data-h>${Hs.map(h=>`<option ${h===st.H?'selected':''} value="${h}">${h} mm box</option>`).join('')}</select>
            <select data-d>${DEPTHS.map(d=>`<option ${d===st.D?'selected':''} value="${d}">${d} deep</option>`).join('')}</select>
            <select data-o>${['Handle', 'Push', 'Gola'].map(o=>`<option ${o===st.opening?'selected':''} value="${o}">${o==='Push' ? 'push to open' : o==='Gola' ? 'G-profile' : 'handles'}</option>`).join('')}</select></span><span></span></div>
          ${hung ? `<div class="tvb-row"><span><b>Hung at</b></span><span><select data-at>${ats.map(a=>`<option ${a===st.mountAt?'selected':''} value="${a}">${a} mm off the floor, to its underside</option>`).join('')}</select></span><span></span></div>` : ''}
          <div class="tvb-act"><button data-add ${n>=6?'disabled':''}>Add a bay</button><button data-del ${n<=2?'disabled':''}>Take out the last bay</button><button data-even>Even widths</button></div>
          ${(S.warnings||[]).length ? `<div class="tvb-warn">${S.warnings.map(esc).join('<br>')}</div>` : ''}
          ${dv.addon ? '' : `<div class="tvb-h" style="margin-top:10px">Add over and beside it</div>
            <div class="tvb-s">Closed or open, each its own shell in bays, hung on this wall.</div>
            <div class="tvb-act">${MODULES[ID.wallcab] ? '<button data-on="wallcab:over">Wall cabinet over the TV</button>' : ''}${MODULES[ID.shelves] ? '<button data-on="shelves:left">Open shelves, left</button><button data-on="shelves:right">Open shelves, right</button>' : ''}</div>`}`;
        const cur=()=>bays.map(b=>({ W:b.W, kind:b.kind, n:b.n, shelves:b.shelves }));
        el.querySelectorAll('[data-k]').forEach(s=>s.onchange=()=>{ const bs=cur(), b=bs[+s.dataset.k]; b.kind=s.value; if(b.kind==='drawers') b.n=b.n||2; if(b.kind==='open') b.shelves=b.shelves||0; apply(g, { bays:bs }, el); });
        el.querySelectorAll('[data-n]').forEach(s=>s.onchange=()=>{ const bs=cur(); bs[+s.dataset.n].n=+s.value; apply(g, { bays:bs }, el); });
        el.querySelectorAll('[data-sh]').forEach(s=>s.onchange=()=>{ const bs=cur(); bs[+s.dataset.sh].shelves=+s.value; apply(g, { bays:bs }, el); });
        el.querySelectorAll('[data-w]').forEach(bt=>bt.onclick=()=>{ const bs=cur(), i=+bt.dataset.w, dlt=+bt.dataset.d, j=i<n-1 ? i+1 : i-1; bs[i].W+=dlt; bs[j].W-=dlt; apply(g, { bays:bs }, el); });
        el.querySelector('[data-h]').onchange=e=>apply(g, { H:+e.target.value, bays:cur() }, el);
        el.querySelector('[data-o]').onchange=e=>apply(g, { opening:e.target.value, bays:cur() }, el);
        el.querySelector('[data-d]').onchange=e=>apply(g, { D:+e.target.value, bays:cur() }, el);
        const at=el.querySelector('[data-at]'); if(at) at.onchange=e=>apply(g, { mountAt:+e.target.value, bays:cur() }, el);
        el.querySelectorAll('[data-on]').forEach(b=>b.onclick=()=>{ const [piece, where]=b.dataset.on.split(':'); addOn(g, piece, where); });
        el.querySelector('[data-even]').onclick=()=>apply(g, { bays:evenOf(cur()) }, el);
        el.querySelector('[data-add]').onclick=()=>{ const bs=cur(); bs.push({ W:0, kind:'drawers', n:2 }); apply(g, { bays:evenOf(bs) }, el); };
        el.querySelector('[data-del]').onclick=()=>{ const bs=cur(); bs.pop(); apply(g, { bays:evenOf(bs) }, el); };
      }
    } else return;
    const anchor=P.querySelector('.fp') || P.querySelector('.fr') || P.querySelector('.ut') || P.querySelector('.btn.danger');
    if(anchor) P.insertBefore(el, anchor); else P.appendChild(el);
  }
  // the same kinds over even widths in whole mm, the odd millimetres in the middle bay (1 mm steps, PD 14 Dec 2026; was 50)
  function evenOf(bs){ const W=bs.reduce((a, b)=>a+b.W, 0), k=bs.length, w=Math.floor(W/k);
    return bs.map((b, i)=>Object.assign({}, b, { W:w+(i===Math.floor(k/2) ? W-w*k : 0) })); }
  // a catalogue TV console to the V3 unit in its place, at its width (within what V3 makes)
  // an add-on on the TV unit's wall: a wall cabinet over the TV (the unit's width, centred on it), open shelving at one
  // end of it (its end lined up with the unit's), each built in bays by V3 and hung at its piece's height
  // The TV stays clear (PD, 13 Dec 2026: "the space for the TV, along with all the shelving, always has to be around the TV
  // and not covering the TV"). The TV's zone: the TV on this wall (its width, its underside, its height at 16:9 with its
  // bezel, 0.575 of its width), or a 55 inch TV centred on the unit 900 mm up where none is placed yet, with 100 mm clear
  // each side and 150 mm over it (assumed). A wall cabinet goes over the zone, shelving beside it; a piece that would reach
  // into it is not laid, and a change on its card that would is undone
  const TVC={ side:100, over:150, aspect:0.575, w55:1230, low55:900, src:'assumed' };
  const alongOf=(n, room, side)=>(side==='T'||side==='B') ? n.x()-room.x() : n.y()-room.y();
  function tvZone(room, side, g){
    const turn=n=>((Math.round(n.rotation()-g.rotation())%360)+360)%360;
    const tvs=layer.find('.sku').filter(n=>!n.getAttr('prop') && /^(tv|hlf_tv)/.test(n.getAttr('skuId')||'') && roomOf(n)===room && turn(n)<2);
    const at=alongOf(g, room, side), tv=tvs.sort((p, q)=>Math.abs(alongOf(p, room, side)-at)-Math.abs(alongOf(q, room, side)-at))[0];
    const w=tv ? mm(tv.getAttr('wft')||0) : TVC.w55, c=tv ? alongOf(tv, room, side) : at, low=tv ? mm(tv.getAttr('mountFt')||0) : TVC.low55, top=low+Math.round(w*TVC.aspect);
    const half=(w/2+TVC.side)/MMF*FT;
    return { a0:c-half, a1:c+half, y0:low, y1:top+TVC.over, w, low, top, real:!!tv };
  }
  // the add-on's stretch of wall (px along) and its height off the floor (mm)
  const reach=(n, room, side)=>{ const S=saved(n), st=S && S.state || {}, c=alongOf(n, room, side), h=(n.getAttr('wft')||0)*FT/2;
    return { a0:c-h, a1:c+h, y0:st.mountAt||0, y1:(st.mountAt||0)+(st.H||0) }; };
  const covers=(n, room, side, z)=>{ const r=reach(n, room, side); return Math.min(r.a1, z.a1)-Math.max(r.a0, z.a0)>2 && Math.min(r.y1, z.y1)-Math.max(r.y0, z.y0)>2; };
  async function addOn(g, piece, where){
    if(window.SCLock && SCLock.locked()) return toast('The quotation is locked: unlock it to add to it.');
    const P=PIECE[piece], room=typeof roomOf==='function' ? roomOf(g) : null; if(!P || !MODULES[P.id] || !room) return;
    const side=modSide(g), along=alongOf(g, room, side), Wc=mm(g.getAttr('wft')), z=tvZone(room, side, g);
    const wallL=(side==='T'||side==='B') ? room.width() : room.height(), ceil=Math.round((window.HL_JOINERY_CEIL ? HL_JOINERY_CEIL(room) : (typeof WALL_H==='number' ? WALL_H : 9))*MMF);   // under a false ceiling, its underside
    const tvWord=z.real ? `the ${Math.round(z.w/25.4/0.872)} inch TV` : 'a 55 inch TV (none placed yet)';
    let W=P.W, H=P.H, at=P.at, centre;
    if(where==='over'){
      // over the TV's zone: its underside at least 150 mm over the TV, as tall as the wall under the ceiling allows
      W=Math.min(LIMIT.max, Math.max(LIMIT.min, Math.round(Math.min(Wc, 1800))));
      at=Math.max(P.at, Math.ceil(z.y1/10)*10);
      H=GRID.filter(h=>h<=Math.min(P.H, ceil-at)).pop();
      if(!H) return toast(`No room for a wall cabinet over ${tvWord}: ${Math.max(0, ceil-at)} mm from ${at} mm to the ceiling, under V3's 208 mm box.`, 6000);
      centre=along;
    } else {
      // beside the TV's zone, on the viewer's left or right; lined up with the unit's end where the stretch from the zone to
      // it takes 400 to 600 mm, else 600 mm out from the zone
      const left={ T:-1, B:1, L:1, R:-1 }[side]||-1, dir=where==='left' ? left : -left, edge=dir<0 ? z.a0 : z.a1, uEnd=along+dir*Wc/2*FT/MMF;
      const gap=Math.round((uEnd-edge)*dir/FT*MMF);
      // as wide as the wall beside the zone allows, 400 (two 200 mm bays) to 600 mm
      const room_=Math.floor(Math.round((dir<0 ? edge : wallL-edge)/FT*MMF));
      W=Math.min(P.W, room_, gap>=400 ? Math.floor(gap) : P.W);
      if(W<400) return toast(`No room for shelving ${where} of ${tvWord}: ${Math.max(0, room_)} mm of wall beside it, under the 400 mm V3 makes (two 200 mm bays).`, 6000);
      centre=edge+dir*(W/MMF*FT)/2;
    }
    const r=await build({ mount:'wall', W, H, D:P.D, fill:P.fill, mountAt:at, piece }); if(!r.ok) return toast(`V3 can't make it: ${(r.why||[]).join('; ')}`);
    const n=placeModAt(P.id, room, side, centre, ft(r.W));
    n.setAttrs({ wft:ft(r.W), finish:g.getAttr('finish'), grade:g.getAttr('grade')||n.getAttr('grade'),
      tvu:JSON.stringify({ state:r.state, drawn:r.drawn, bays:r.bays, warnings:r.warnings, label:r.label }) });
    if(covers(n, room, side, z)){ n.destroy(); layer.batchDraw(); return toast(`${P.n} would cover ${tvWord}: not laid.`, 5000); }
    if(window.HL_SIDES) HL_SIDES('edit', room); redrawModule(n); repriceModule(n);
    const fit=await settle(room, side); after();
    toast(`${fit.length ? fit.join('; ')+'. ' : ''}${P.n}, ${r.W} mm, hung at ${at} mm, clear of ${tvWord}: ₹${Math.round(n.getAttr('price')||0).toLocaleString('en-IN')} (V3 by material, assumed rates: an estimate)`, 5000);
    selected=n; if(typeof renderProps==='function') renderProps();
  }
  // the add-ons on one wall never overlap (PD, 13 Dec 2026: the TV unit a composite "with different elements going together
  // to make it work"): where two hung pieces share a stretch of the wall, the lower stops under the upper, at the tallest box
  // V3 makes that fits (208 mm and up on the 32 mm grid, W4's); one that can't fit under it is said, not moved
  const GRID=[]; for(let h=208; h<=1104; h+=32) GRID.push(h);
  async function settle(room, side){
    const span=g=>{ const c=(side==='T'||side==='B') ? g.x() : g.y(), w=(g.getAttr('wft')||0)*FT; return [c-w/2, c+w/2]; };
    const hung=layer.find('.modular').filter(g=>{ const d=MODULES[g.getAttr('modType')]; return d && d.v3tv && d.v3tv.addon && roomOf(g)===room && modSide(g)===side && saved(g); });
    const said=[];
    for(const lo of hung){ const L=saved(lo).state, [a0, a1]=span(lo);
      const over=hung.filter(up=>up!==lo && (saved(up).state.mountAt||0)>(L.mountAt||0)).filter(up=>{ const [b0, b1]=span(up); return Math.min(a1, b1)-Math.max(a0, b0)>2; });
      if(!over.length) continue;
      const room_=Math.min(...over.map(up=>saved(up).state.mountAt))-(L.mountAt||0);
      if(L.H<=room_) continue;
      const H=GRID.filter(h=>h<=room_).pop();
      if(!H){ said.push(`${MODULES[lo.getAttr('modType')].n} can't fit under the piece over it: hang it lower`); continue; }
      const r=await rebuild(lo, { H, bays:saved(lo).bays.map(b=>({ W:b.W, kind:b.kind, n:b.n, shelves:b.shelves })) });
      if(r.ok) said.push(`${MODULES[lo.getAttr('modType')].n} made ${H} mm tall, to stop under the piece over it`);
    }
    return said;
  }
  async function makeBays(g, mount){
    if(window.SCLock && SCLock.locked()) return toast('The quotation is locked: unlock it to change the TV unit.');
    const room=typeof roomOf==='function' ? roomOf(g) : null; if(!room) return;
    const side=modSide(g), at=(side==='T'||side==='B') ? g.x()-room.x() : g.y()-room.y(), before=g.getAttr('price')||0;
    const W=Math.min(LIMIT.max, Math.max(LIMIT.min, Math.round(mm(g.getAttr('wft')||MODULES[g.getAttr('modType')].wFt))));
    const r=await build({ mount, W }); if(!r.ok) return toast(`V3 can't make it: ${(r.why||[]).join('; ')}`);
    const n=placeModAt(ID[mount], room, side, at, ft(r.W));
    n.setAttrs({ wft:ft(r.W), finish:g.getAttr('finish'), grade:g.getAttr('grade')||n.getAttr('grade'), scid:g.getAttr('scid'),
      tvu:JSON.stringify({ state:r.state, drawn:r.drawn, bays:r.bays, warnings:r.warnings, label:r.label }) });
    ['composed', 'tvGroup'].forEach(k=>{ if(g.getAttr(k)!=null) n.setAttr(k, g.getAttr(k)); });
    g.destroy(); if(window.HL_SIDES) HL_SIDES('edit', room); redrawModule(n); repriceModule(n); after();
    toast(`TV unit in ${r.bays.length} bays in its place: ${Math.round((n.getAttr('price')||0)-before)>=0 ? '+' : '−'}₹${Math.abs(Math.round((n.getAttr('price')||0)-before)).toLocaleString('en-IN')} (V3 by material, assumed rates: an estimate)`, 5000);
    selected=n; if(typeof renderProps==='function') renderProps();
  }
  // a laid console into V3's bays with the kinds given, left to right (a TV wall's console fronts, PD 14 Dec 2026: "the drawer
  // types can be changed"): the bays even over its width; quiet, for the composer and the TV wall's edits. Returns the new
  // unit, or { why } when V3 refuses (the catalogue console stays)
  async function intoBays(g, kinds){
    const room=typeof roomOf==='function' ? roomOf(g) : null, d=MODULES[g.getAttr('modType')]; if(!room || !d || !kinds || !kinds.length) return { why:['nothing to build'] };
    const mount=d.v3tv ? d.v3tv.mount : d.hl && (d.hl.role==='tvHanging' || d.hl.role==='tvFloat' || (d.mountFt||0)>0.5) ? 'wall' : 'floor', side=modSide(g), at=(side==='T'||side==='B') ? g.x()-room.x() : g.y()-room.y();
    const W=Math.min(LIMIT.max, Math.max(LIMIT.min, Math.round(mm(g.getAttr('wft')||d.wFt))));
    const bays=evenOf(kinds.map(k=>Object.assign({ W:0, kind:k }, k==='drawers' ? { n:2 } : k==='open' ? { shelves:0 } : {})).map((b, i, a)=>Object.assign(b, { W:i ? Math.floor(W/a.length) : W-Math.floor(W/a.length)*(a.length-1) })));
    const r=await build({ mount, W, bays }); if(!r.ok) return { why:r.why||['V3 refused it'] };
    const n=placeModAt(ID[mount], room, side, at, ft(r.W));
    n.setAttrs({ wft:ft(r.W), finish:g.getAttr('finish'), grade:g.getAttr('grade')||n.getAttr('grade'), scid:g.getAttr('scid'),
      tvu:JSON.stringify({ state:r.state, drawn:r.drawn, bays:r.bays, warnings:r.warnings, label:r.label }) });
    ['composed', 'tvGroup'].forEach(k=>{ if(g.getAttr(k)!=null) n.setAttr(k, g.getAttr(k)); });
    g.destroy(); if(window.HL_SIDES) HL_SIDES('edit', room); redrawModule(n); repriceModule(n);
    return n;
  }
  // a laid catalogue piece into V3's piece of its kind, in its place, at its width and height (PD, 16 Dec 2026: "use the
  // available variability in the existing modules to plug the modular units"): the wall cabinet over the TV (tvWallUnit) as
  // V3's wall cabinet in bays, the open wall shelves (OW-UNIT) as V3's open shelving; hung where the catalogue piece hung, as
  // tall as V3's 32 mm grid allows under its height. Returns the new unit, or { why } (the catalogue piece stays)
  async function intoPiece(g, piece){
    const P=PIECE[piece], room=typeof roomOf==='function' ? roomOf(g) : null, d=MODULES[g.getAttr('modType')];
    if(!P || !MODULES[P.id] || !room || !d) return { why:['nothing to build'] };
    const side=modSide(g), at=(side==='T'||side==='B') ? g.x()-room.x() : g.y()-room.y();
    const W=Math.min(LIMIT.max, Math.max(LIMIT.min, Math.round(mm(g.getAttr('wft')||d.wFt))));
    const want=mm(g.getAttr('hft')||d.heightFt||ft(P.H)), H=GRID.filter(h=>h<=Math.max(208, want)).pop();
    const mountAt=Math.max(0, mm(d.mountFt||ft(P.at)));
    const r=await build({ mount:'wall', W, H, D:P.D, fill:P.fill, mountAt, piece }); if(!r.ok) return { why:r.why||['V3 refused it'] };
    const n=placeModAt(P.id, room, side, at, ft(r.W));
    n.setAttrs({ wft:ft(r.W), finish:g.getAttr('finish'), grade:g.getAttr('grade')||n.getAttr('grade'), scid:g.getAttr('scid'),
      tvu:JSON.stringify({ state:r.state, drawn:r.drawn, bays:r.bays, warnings:r.warnings, label:r.label }) });
    ['composed', 'tvGroup'].forEach(k=>{ if(g.getAttr(k)!=null) n.setAttr(k, g.getAttr(k)); });
    g.destroy(); if(window.HL_SIDES) HL_SIDES('edit', room); redrawModule(n); repriceModule(n);
    return n;
  }
  const _rp=window.renderProps;
  if(typeof _rp==='function') window.renderProps=function(){ const r=_rp.apply(this, arguments); try{ box(); }catch(e){ console.warn('[tv unit bays]', e); } return r; };
  window.SCTvUnit={ build, rebuild, makeBays, intoBays, intoPiece, addOn, saved, isTv, ID, PIECE };
})();
