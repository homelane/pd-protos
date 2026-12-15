/* ===================== SpaceCraft Canvas: one wall, seen straight on, in 3D =====================
   PD, 14 Dec 2026: "a way to see a particular wall almost in 2D from the 3D ... right now, I have to somehow adjust and set
   myself to stand in front of the sofa and then see that TV wall. What if there was a dropdown option from which I chose
   that wall ... and I just see that in isolation, and not the rest of the home ... That all those changes become quite
   easy for me." Then: "start with the TV wall - then we want to extend it to every wall, every kind of unit".

   - One wall, beside Dollhouse and Walk through, opens a bar with a dropdown of the home's walls: those with units first
     (the living room's TV wall, then wardrobe walls, kitchen runs, the rest), then the bare ones; ‹ › step to the next.
   - The wall is seen square on with a flat (orthographic) camera, as an elevation: no perspective, true sizes. The camera's
     clipping keeps only the wall and what stands within reach of it (the deepest unit on it and a little more), so the
     rest of the home is gone without hiding anything by hand: the sofa, the ceiling, the other rooms.
   - Measured on it: the wall's length and height, each unit's width under it, (no gap or clearance figure: PD, 15 Dec 2026).
   - Everything the 3D edits does works here as in the walk (pick a unit, its card; a TV wall's handles and fronts).
   - Esc, ×, Dollhouse or Walk through goes back. An edit that rebuilds the scene keeps the same wall.
   SCWallView.list()  .show(id)  .leave()  .active() */
(function(){
  if(typeof THREE==='undefined') return;
  const esc=s=>String(s==null ? '' : s).replace(/[&<>"']/g, c=>({ '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;' }[c]));
  const HT=()=>(typeof WALL_T!=='undefined' ? WALL_T : 0.42)/2, WH=()=>typeof WALL_H!=='undefined' ? WALL_H : 9;
  const BOX=()=>typeof v3_container!=='undefined' ? v3_container : null, SC=()=>typeof v3_scene!=='undefined' ? v3_scene : null;
  const SIDE={ T:'top', B:'bottom', L:'left', R:'right' };
  let cur=null, saved=null, cam=null, bar=null, ov=null, btn=null, rebuilding=false, padL=0;
  const tell=()=>{ try{ window.dispatchEvent(new CustomEvent('sc:wallview', { detail:{ on:!!cur, W:cur && cur.W } })); }catch(e){} };

  // the room's rectangle (ft) and a unit's box (ft), both from the plan
  const rect=r=>({ x:r.x()/FT, y:r.y()/FT, w:r.width()/FT, h:r.height()/FT });
  const boxOf=n=>{ const b=n.getClientRect({ relativeTo:layer }); return { x:b.x/FT, y:b.y/FT, w:b.width/FT, h:b.height/FT }; };
  const nameOf=n=>{ const d=(typeof MODULES!=='undefined' && MODULES[n.getAttr('modType')])||{}; return d.n || n.getAttr('label') || n.getAttr('skuId') || ''; };
  // what stands on a wall: its back against the wall, inside the wall's span; along: where it runs (ft), depth: how far out
  function onWall(R, side){
    const q=rect(R), T=0.45, out=[];
    layer.find('.modular').concat(layer.find('.sku').filter(n=>!n.getAttr('prop'))).forEach(n=>{ if(!n.getLayer() || !n.isVisible()) return;
      const b=boxOf(n); let a0, a1, depth;
      const cx=b.x+b.w/2, cy=b.y+b.h/2; if(cx<q.x-0.05 || cx>q.x+q.w+0.05 || cy<q.y-0.05 || cy>q.y+q.h+0.05) return;   // in this room, not on the other side of the wall
      if(side==='T'){ if(Math.abs(b.y-q.y)>T) return; a0=b.x; a1=b.x+b.w; depth=b.y+b.h-q.y; }
      else if(side==='B'){ if(Math.abs(b.y+b.h-(q.y+q.h))>T) return; a0=b.x; a1=b.x+b.w; depth=q.y+q.h-b.y; }
      else if(side==='L'){ if(Math.abs(b.x-q.x)>T) return; a0=b.y; a1=b.y+b.h; depth=b.x+b.w-q.x; }
      else { if(Math.abs(b.x+b.w-(q.x+q.w))>T) return; a0=b.y; a1=b.y+b.h; depth=q.x+q.w-b.x; }
      const s0=side==='T' || side==='B' ? q.x : q.y, s1=s0+(side==='T' || side==='B' ? q.w : q.h);
      if(Math.min(a1, s1)-Math.max(a0, s0)<0.3 || depth>4.5) return;
      // a unit in a corner touches two walls: it is on the one its back is against (a unit's turn; a piece's longer side)
      if(n.getAttr('isModular')){ const sd=n.getAttr('wallSide') || (typeof modSide==='function' ? modSide(n) : side); if(sd!==side) return; }
      else if(depth>(a1-a0)+0.05) return;
      const d=(typeof MODULES!=='undefined' && MODULES[n.getAttr('modType')])||{};
      out.push({ n, a0:Math.max(a0, s0), a1:Math.min(a1, s1), depth, modular:!!n.getAttr('isModular'),
        y0:n.getAttr('mountFt')!=null ? +n.getAttr('mountFt') : (d.mountFt||d.baseFt||0), h:n.getAttr('hft')||d.heightFt||0, name:nameOf(n) }); });
    return out.sort((a, b)=>a.a0-b.a0); }
  // what kind of wall it is, by what is on it
  function kindOf(R, side, U){
    const lab=R.getAttr('roomLabel')||'', names=U.map(u=>u.name).join(' | ');
    // the TV itself, the TV unit, or a TV wall laid from the builder on it
    if(U.some(u=>{ const n=u.n, c=n.getAttr('composed'); return /^(tv|hlf_tv)/i.test(n.getAttr('skuId')||'') || n.getAttr('modType')==='v3_tvunit' || /entertainment|tv unit/i.test(u.name) || (c && ['builder', 'edit', '3d'].includes(c.by)); })) return { k:'tv', n:'TV wall', rank:0 };
    if(/wardrobe/i.test(names)) return { k:'wardrobe', n:'wardrobe wall', rank:1 };
    if(/kitchen/i.test(lab) && U.some(u=>u.modular)) return { k:'kitchen', n:'kitchen run', rank:2 };
    if(U.some(u=>u.modular)) return { k:'units', n:`${SIDE[side]} wall`, rank:3 };
    return { k:'wall', n:`${SIDE[side]} wall`, rank:U.length ? 4 : 5 }; }
  // every wall of the home: one per room side, the ones with units first
  function list(){
    const L=[]; layer.find('.room').forEach(R=>{ if(R.getAttr('leftover')) return; const lab=R.getAttr('roomLabel')||'Room', q=rect(R);
      ['T', 'R', 'B', 'L'].forEach(side=>{ const len=side==='T' || side==='B' ? q.w : q.h; if(len<2) return;
        const U=onWall(R, side), K=kindOf(R, side, U);
        L.push({ id:(R.getAttr('rid')||lab)+':'+side, room:R, label:lab, side, len, units:U, kind:K,
          text:`${lab}: ${K.n}${U.length ? ` · ${U.length} piece${U.length>1 ? 's' : ''}` : ''} · ${(len*0.3048).toFixed(1)} m` }); }); });
    // the same room name twice (two parts of a living space): keep both, they are different walls
    return L.sort((a, b)=>a.kind.rank-b.kind.rank || (a.kind.rank<5 ? 0 : 0) || a.label.localeCompare(b.label)); }

  /* ---------------- the camera on the wall ---------------- */
  function frame(W){
    const sc=SC(), c=sc && sc.userData.ctr; if(!c) return null;
    const q=rect(W.room), ht=HT(), H=WH(), side=W.side, deep=Math.max(2.6, ...W.units.map(u=>u.depth+1.2));
    const room=side==='T' || side==='B' ? q.h : q.w, D=Math.max(1.5, Math.min(deep, room-2*ht-0.3));
    // the face (scene ft) and the way into the room, the wall's run (start, end) as one faces it
    let face, into, a, b;
    if(side==='T'){ face={ x:q.x+q.w/2, z:q.y+ht }; into={ x:0, z:1 }; a={ x:q.x, z:q.y+ht }; b={ x:q.x+q.w, z:q.y+ht }; }
    else if(side==='B'){ face={ x:q.x+q.w/2, z:q.y+q.h-ht }; into={ x:0, z:-1 }; a={ x:q.x+q.w, z:q.y+q.h-ht }; b={ x:q.x, z:q.y+q.h-ht }; }
    else if(side==='L'){ face={ x:q.x+ht, z:q.y+q.h/2 }; into={ x:1, z:0 }; a={ x:q.x+ht, z:q.y+q.h }; b={ x:q.x+ht, z:q.y }; }
    else { face={ x:q.x+q.w-ht, z:q.y+q.h/2 }; into={ x:-1, z:0 }; a={ x:q.x+q.w-ht, z:q.y }; b={ x:q.x+q.w-ht, z:q.y+q.h }; }
    const S=p=>({ x:p.x-c.x, z:p.z-c.z });
    return { face:S(face), into, a:S(a), b:S(b), D, H, len:W.len }; }
  function place(){
    if(!cur || !cam) return; const F=cur.F, box=BOX(); if(!F || !box) return;
    const w=box.clientWidth||1, h=box.clientHeight||1, vw=F.len+2.4, vh=F.H+4.2;   // room under the floor for the measurements, above the canvas' bottom bar
    // the wall's schedule open on the left (js/wall_detail.js): the wall is framed in what is left of the view, beside it
    const pl=Math.min(padL, w*0.5), px=Math.min((w-pl)/vw, h/vh), hw=w/2/px, hh=h/2/px, off=pl/2/px;
    const cy=F.H/2-1.1;
    cam.left=-hw-off; cam.right=hw-off; cam.top=hh; cam.bottom=-hh; cam.near=0.02; cam.far=F.D+0.12; cam.updateProjectionMatrix();
    cam.position.set(F.face.x+F.into.x*F.D, cy, F.face.z+F.into.z*F.D); cam.lookAt(F.face.x, cy, F.face.z); cam.updateMatrixWorld(true);
    cam.userData.wh=[w, h, pl]; }

  function show(id){
    const L=list(); if(!L.length) return false; const W=L.find(x=>x.id===id) || L[0];
    if(window.Walk3D && Walk3D.active && Walk3D.active()) Walk3D.stop();
    if(!cur){ saved={ cam:v3_cam, controls:v3_controls }; if(v3_controls) v3_controls.enabled=false; }
    if(!cam){ cam=new THREE.OrthographicCamera(-1, 1, 1, -1, 0.02, 10); if(saved && saved.cam && saved.cam.layers) cam.layers.mask=saved.cam.layers.mask|1; }
    cur={ id:W.id, W, F:frame(W) }; if(!cur.F){ leave(); return false; }
    v3_controls=null; v3_cam=cam; place(); ui(); paintBar(L); if(!rebuilding) tell(); return true; }
  function leave(){
    if(!cur) return; cur=null;
    if(saved){ v3_cam=saved.cam; v3_controls=saved.controls; if(v3_controls) v3_controls.enabled=true; saved=null; }
    if(typeof resize3D==='function') resize3D(); if(bar) bar.style.display='none'; if(ov) ov.innerHTML=''; mark(); if(!rebuilding) tell(); }

  /* ---------------- the bar, the button, the measurements ---------------- */
  function mark(){ const seg=document.querySelector('#view3d .wk-seg'); if(!seg) return;
    if(btn) btn.classList.toggle('on', !!cur);
    if(cur) seg.querySelectorAll('button[data-m]').forEach(b=>b.classList.remove('on'));
    else { const walk=window.Walk3D && Walk3D.active && Walk3D.active(); seg.querySelectorAll('button[data-m]').forEach(b=>b.classList.toggle('on', (b.dataset.m==='walk')===!!walk)); } }
  function ui(){
    const box=BOX(); if(!box) return; const seg=box.querySelector('.wk-seg');
    if(seg && !seg.querySelector('[data-wv]')){ btn=document.createElement('button'); btn.dataset.wv='1'; btn.textContent='One wall'; btn.title='See one wall straight on, by itself, with its measurements (pick the wall from the list)';
      btn.onclick=e=>{ e.stopPropagation(); if(cur) return; show(); }; seg.appendChild(btn);
      // the walk marks every button in the bar by itself: this one is on only while a wall is shown
      new MutationObserver(()=>{ if(btn.classList.contains('on')!==!!cur) btn.classList.toggle('on', !!cur); if(cur) seg.querySelectorAll('button[data-m].on').forEach(b=>b.classList.remove('on')); }).observe(seg, { attributes:true, subtree:true, attributeFilter:['class'] });
      // Dollhouse or Walk through: leave the wall first, then they do as they always did
      seg.addEventListener('click', e=>{ if(cur && e.target.closest('button[data-m]')) leave(); }, true); }
    if(!bar || !box.contains(bar)){ bar=document.createElement('div'); bar.className='wv-bar';
      bar.style.cssText='position:absolute;top:54px;right:12px;z-index:4;display:none;align-items:center;gap:6px;background:rgba(255,255,255,.96);border:1px solid #dfe3eb;border-radius:11px;padding:5px 7px;box-shadow:0 6px 18px -8px rgba(20,30,60,.35);font:700 12.5px Lato,Arial';
      bar.innerHTML='<button data-wvs="-1" title="The wall before" style="border:none;background:#f1f3f7;border-radius:7px;width:28px;height:28px;cursor:pointer;font:700 15px Lato;color:#284180">‹</button><select data-wvsel style="font:700 12.5px Lato,Arial;color:#284180;border:1px solid #dfe3eb;border-radius:7px;padding:4px 6px;max-width:340px"></select><button data-wvs="1" title="The next wall" style="border:none;background:#f1f3f7;border-radius:7px;width:28px;height:28px;cursor:pointer;font:700 15px Lato;color:#284180">›</button><button data-wvx title="Back (Esc)" style="border:none;background:none;width:24px;height:28px;cursor:pointer;color:#646363;font:700 16px Lato">×</button>';
      ['click', 'pointerdown', 'mousedown', 'mouseup', 'dblclick'].forEach(ev=>bar.addEventListener(ev, e=>e.stopPropagation()));
      bar.addEventListener('click', e=>{ const s=e.target.closest('[data-wvs]'); if(s){ const L=list(), i=L.findIndex(x=>x.id===(cur && cur.id)); const n=L[(i+(+s.dataset.wvs)+L.length)%L.length]; if(n) show(n.id); return; }
        if(e.target.closest('[data-wvx]')) leave(); });
      bar.querySelector('select').onchange=e=>show(e.target.value);
      box.appendChild(bar); }
    if(!ov || !box.contains(ov)){ ov=document.createElementNS('http://www.w3.org/2000/svg', 'svg'); ov.setAttribute('class', 'wv-dims');
      ov.style.cssText='position:absolute;inset:0;width:100%;height:100%;pointer-events:none;z-index:2;overflow:visible'; box.appendChild(ov); }
    mark(); }
  function paintBar(L){ if(!bar) return; bar.style.display='flex'; const s=bar.querySelector('select');
    s.innerHTML=L.map(x=>`<option value="${esc(x.id)}" ${cur && x.id===cur.id ? 'selected' : ''}>${esc(x.text)}</option>`).join(''); }
  // the measurements, drawn over the wall each frame (they follow a resize)
  const mm=ft=>Math.round(ft*304.8);
  function dims(){
    if(!cur || !ov || !cam) return; const F=cur.F, box=BOX(); if(!box) return;
    const W=cur.W, U=onWall(W.room, W.side); cur.W.units=U;
    const along=t=>({ x:F.a.x+(F.b.x-F.a.x)*t/F.len, z:F.a.z+(F.b.z-F.a.z)*t/F.len });                 // t ft from the wall's start, as one faces it
    const P=(t, y)=>{ const p=along(t), v=new THREE.Vector3(p.x, y, p.z).project(cam); return { x:(v.x+1)/2*box.clientWidth, y:(1-v.y)/2*box.clientHeight }; };
    const q=rect(W.room), s0=W.side==='T' || W.side==='B' ? q.x : q.y, rev=W.side==='B' || W.side==='L';   // plan ft to "from the start as one faces it"
    const T=a=>rev ? F.len-(a-s0) : a-s0;
    let g='';
    // past the wall's ends: the next room, seen through, masked (one wall by itself)
    { const l0=P(-0.22, 0), r0=P(F.len+0.22, 0), W2=box.clientWidth, H2=box.clientHeight, f='fill="rgba(30,38,56,.97)"';
      g+=`<rect x="0" y="0" width="${Math.max(0, Math.min(l0.x, r0.x))}" height="${H2}" ${f}/><rect x="${Math.max(l0.x, r0.x)}" y="0" width="${Math.max(0, W2-Math.max(l0.x, r0.x))}" height="${H2}" ${f}/>`; }
    const line=(p, r, txt, col, up)=>{ col=col||'#284180'; const mx=(p.x+r.x)/2, my=(p.y+r.y)/2, vert=Math.abs(p.x-r.x)<Math.abs(p.y-r.y);
      g+=`<line x1="${p.x}" y1="${p.y}" x2="${r.x}" y2="${r.y}" stroke="${col}" stroke-width="1.3"/>`;
      const tick=(x, y)=>{ g+=vert ? `<line x1="${x-5}" y1="${y}" x2="${x+5}" y2="${y}" stroke="${col}" stroke-width="1.3"/>` : `<line x1="${x}" y1="${y-5}" x2="${x}" y2="${y+5}" stroke="${col}" stroke-width="1.3"/>`; };
      tick(p.x, p.y); tick(r.x, r.y);
      const w=txt.length*6.6+10; g+=vert ? `<g transform="translate(${mx-9},${my}) rotate(-90)"><rect x="${-w/2}" y="-9" width="${w}" height="16" rx="4" fill="#fff" opacity=".92"/><text x="0" y="3" text-anchor="middle" font-size="11.5" font-weight="700" fill="${col}" font-family="Lato,Arial">${txt}</text></g>`
        : `<rect x="${mx-w/2}" y="${my+(up ? -21 : 4)}" width="${w}" height="16" rx="4" fill="#fff" opacity=".92"/><text x="${mx}" y="${my+(up ? -9 : 16)}" text-anchor="middle" font-size="11.5" font-weight="700" fill="${col}" font-family="Lato,Arial">${txt}</text>`; };
    // the wall: its length under the floor, its height at its start
    line(P(0, -0.85), P(F.len, -0.85), `${mm(F.len)} mm`, '#284180');
    line(P(-0.45, 0), P(-0.45, F.H), `${mm(F.H)} mm`, '#284180');
    // each unit's width, under it. No gap or "clear" figure at the floor (PD, 15 Dec 2026: "700 mm clearance required. It's not
    // making any sense"): a gap read as a clearance the room needs, and it ran over doors and shallow shelves
    U.forEach(u=>{ const t0=Math.min(T(u.a0), T(u.a1)), t1=Math.max(T(u.a0), T(u.a1)), y=Math.max(0, u.y0);
      if((u.modular || /tv/i.test(u.name)) && !/^hlCounter|^hlPlinth|^hlSkirting/.test(u.n.getAttr('modType')||'')) line(P(t0, y), P(t1, y), `${mm(t1-t0)}`, '#3777B6', y>0.2); });
    // the schedule's tags on each unit and the row in hand lit (js/wall_detail.js)
    if(window.SCWallDetail) try{ g+=SCWallDetail.overlay(U, P, T, box); }catch(e){}
    // the chat's waiting changes on this wall, as on the plan: a red outline and the change's number on each unit it touches; a
    // change to the whole room a dashed royal frame round the wall (PD, 15 Dec 2026: "see the set of changes ... through the
    // one-wall structure ... along with the 2D")
    try{ const M=window.SCChat && SCChat.marks ? SCChat.marks() : [];
      M.forEach(m=>{ const col=m.off ? '#9aa1ad' : m.room ? '#284180' : '#E71C24', op=m.dim ? .25 : 1;
        let x0, y0, x1, y1;
        if(m.room){ if(m.n!==W.room) return; const a=P(0, F.H), b=P(F.len, 0); x0=Math.min(a.x, b.x)+6; x1=Math.max(a.x, b.x)-6; y0=Math.min(a.y, b.y)+6; y1=Math.max(a.y, b.y)-6; }
        else { const u=U.find(v=>v.n===m.n); if(!u) return; const t0=Math.min(T(u.a0), T(u.a1)), t1=Math.max(T(u.a0), T(u.a1)), lo=Math.max(0, u.y0), hi=lo+(u.h||0.5);
          const a=P(t0, hi), b=P(t1, lo); x0=Math.min(a.x, b.x)-3; x1=Math.max(a.x, b.x)+3; y0=Math.min(a.y, b.y)-3; y1=Math.max(a.y, b.y)+3; }
        g+=`<g opacity="${op}"><rect x="${x0}" y="${y0}" width="${x1-x0}" height="${y1-y0}" rx="3" fill="${m.off || m.room ? 'none' : 'rgba(231,28,36,.16)'}" stroke="${col}" stroke-width="${m.room ? 2 : 3}" ${m.off || m.room ? 'stroke-dasharray="7 5"' : ''}/>`
          +`<circle cx="${x0}" cy="${y0}" r="11" fill="${col}" stroke="#fff" stroke-width="2"/><text x="${x0}" y="${y0+4}" text-anchor="middle" font-size="12" font-weight="800" fill="#fff" font-family="Lato,Arial">${m.k+1}</text></g>`; }); }
    catch(e){ console.warn('[wall view] chat marks', e); }
    ov.innerHTML=g; }
  // each frame: the frame follows the canvas' size, the measurements follow the frame
  const _loop=window.loop3D;
  if(typeof _loop==='function') window.loop3D=function(){ if(cur && cam){ const box=BOX(); if(box && (!cam.userData.wh || cam.userData.wh[0]!==box.clientWidth || cam.userData.wh[1]!==box.clientHeight || cam.userData.wh[2]!==Math.min(padL, box.clientWidth*0.5))) place(); if(v3_cam!==cam && !rebuilding){ v3_cam=cam; v3_controls=null; } }
    const r=_loop.apply(this, arguments); if(cur) try{ dims(); }catch(e){} return r; };
  // the scene made again (an edit, a look): the same wall, on the new scene's camera and controls
  const _enter=window.enter3D;
  if(typeof _enter==='function') window.enter3D=function(){ const keep=cur && cur.id; if(keep){ rebuilding=true; leave(); }
    let r; try{ r=_enter.apply(this, arguments); } finally { rebuilding=false; }
    ui(); if(keep) show(keep); return r; };
  const _exit=window.exit3D;
  if(typeof _exit==='function') window.exit3D=function(){ if(cur) leave(); return _exit.apply(this, arguments); };
  window.addEventListener('keydown', e=>{ if(e.key!=='Escape' || !cur) return; const t=e.target; if(t && /INPUT|SELECT|TEXTAREA/.test(t.tagName)) return;
    if(typeof selected!=='undefined' && selected) return;   // Esc lets go of the picked unit first, then leaves the wall
    leave(); }, true);   // first, before the canvas' own Esc handlers, which stop it
  // pad(px): room kept on the left for the schedule; has(n): whether a unit stands on the wall in view
  window.SCWallView={ list, show, leave, active:()=>!!cur, current:()=>cur && cur.W, pad:px=>{ padL=Math.max(0, px||0); if(cur) place(); },
    has:n=>!!(cur && onWall(cur.W.room, cur.W.side).some(u=>u.n===n)), units:()=>cur ? onWall(cur.W.room, cur.W.side) : [], box:BOX };
})();
