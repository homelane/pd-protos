/* ===================== SpaceCraft Canvas — photoreal renders =====================
   The quotation's pictures are real-time 3D. This turns them into photoreal images with any image
   model the designer already uses (ChatGPT, Gemini ...), the simple way:
     1. capture   each main room from its two corners at eye level (plus the dollhouse hero),
     2. prompt    a ready prompt per view that pins the layout and names the real finishes,
     3. pack      download the views + prompts as one zip (or copy them one by one),
     4. bring back drop the photoreal images in; they're kept for this home + customer and used by the
                  quotation, the presentation and the email in place of the 3D snapshots.
   Images are stored in this browser (IndexedDB). To share a showcase home's images with the team,
   save them as assets/photoreal/<home>--<customer>/<view>.jpg; they're picked up from there too.
   Loaded after view3d.js, js/templates.js. */
(function(){
  const VW=1536, VH=1024;                                     // capture size (3:2, what image models like)
  const ROOMS=[ ['living','Living cum dining','Living and dining room'], ['kitchen','Kitchen','Kitchen'],
                ['master','M. Bedroom','Master bedroom'], ['bed2','Bedroom 2','Bedroom'] ];
  const ROLE={ living:'living', kitchen:'kitchen', master:'bed1', bed2:'bed2' };
  const PAINT_NAMES={ '#f2efe6':'warm white', '#e7e1d6':'soft linen', '#e6ddcf':'sand beige', '#dfe3e0':'pale sage', '#d9dee6':'cloud grey' };
  const esc = s => String(s==null?'':s).replace(/[&<>"]/g, c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));

  /* ---------------- which home + customer, and a fingerprint of the design ---------------- */
  const homeKey = () => { const h=(window.SC_HOME&&window.SC_HOME.id)||'home', c=(typeof currentCustomer!=='undefined'&&currentCustomer&&currentCustomer.id)||'none';
    return (h+'--'+c).toLowerCase().replace(/[^a-z0-9-]+/g,'-'); };
  function designSig(){
    const r=v=>Math.round(v/FT*2)/2;
    const s=layer.find('.modular').map(g=>[g.getAttr('modType'),r(g.x()),r(g.y()),g.getAttr('finish')].join(':')).sort().join('|')
      + '#' + layer.find('.sku').map(g=>[g.getAttr('skuId'),r(g.x()),r(g.y())].join(':')).sort().join('|');
    let h=0; for(let i=0;i<s.length;i++){ h=((h<<5)-h+s.charCodeAt(i))|0; } return (h>>>0).toString(36);
  }
  function roomFor(key){
    const rooms=layer.find('.room'), label=(ROOMS.find(r=>r[0]===key)||[])[1];
    return rooms.find(r=>r.getAttr('roomLabel')===label) || rooms.find(r=>r.getAttr('role')===ROLE[key]) || null;
  }

  /* ---------------- views: two eye-level corner shots per main room ---------------- */
  function tallBoxes(room){
    const out=[];
    layer.find('.modular').forEach(g=>{ const d=MODULES[g.getAttr('modType')]||{}, top=(d.mountFt||d.baseFt||0)+(g.getAttr('hft')||d.heightFt||0);
      if(top>4.6 && roomOf(g)===room){ const b=g.getClientRect({relativeTo:layer}); out.push(b); } });
    layer.find('.sku').forEach(g=>{ const s=SKUS[g.getAttr('skuId')]; if(s && s.h>4.6 && roomOf(g)===room){ out.push(g.getClientRect({relativeTo:layer})); } });
    return out;
  }
  function planViews(){
    const views=[{ id:'hero', key:'hero', name:'The whole home', kind:'hero' }];
    ROOMS.forEach(([key,,name])=>{ const room=roomFor(key); if(room) views.push(...roomViews(room, key, name)); });
    return views;
  }
  // a room's two eye-level views, from the corners that see most of what is in it (any room: js/room_layouts.js pictures
  // a room's layouts with the first)
  function roomViews(room, key, name){
    const views=[];
    { const x=room.x()/FT, y=room.y()/FT, w=room.width()/FT, h=room.height()/FT, inset=1.1;
      const C=[[x+inset,y+inset],[x+w-inset,y+inset],[x+w-inset,y+h-inset],[x+inset,y+h-inset]];   // TL TR BR BL
      const blocks=tallBoxes(room), ctr=[x+w/2, y+h/2];
      const clear=([px,py])=> !blocks.some(b=> px*FT>b.x-6 && px*FT<b.x+b.width+6 && py*FT>b.y-6 && py*FT<b.y+b.height+6);
      // what's worth looking at: the cabinetry, the furniture and the feature wall, weighted by size
      const items=[];
      layer.find('.modular').filter(g=>roomOf(g)===room).forEach(g=>{ const b=g.getClientRect({relativeTo:layer}); items.push({x:(b.x+b.width/2)/FT, y:(b.y+b.height/2)/FT, w:1.5*b.width*b.height/(FT*FT)}); });
      layer.find('.sku').filter(g=>roomOf(g)===room && !g.getAttr('prop')).forEach(g=>{ const b=g.getClientRect({relativeTo:layer}); items.push({x:(b.x+b.width/2)/FT, y:(b.y+b.height/2)/FT, w:b.width*b.height/(FT*FT)}); });
      const ac=room.getAttr('accent'); if(ac){ const s=ac.side, p=s==='T'?[x+w/2,y]:s==='B'?[x+w/2,y+h]:s==='L'?[x,y+h/2]:[x+w,y+h/2]; items.push({x:p[0], y:p[1], w:30}); }
      const tot=items.reduce((t,i)=>t+i.w,0)||1, cen=items.length ? [items.reduce((t,i)=>t+i.x*i.w,0)/tot, items.reduce((t,i)=>t+i.y*i.w,0)/tot] : ctr;
      // each corner looks at the furnished part of the room; score what's in frame, punish anything in your face
      const cands=C.map((c,ci)=>{ let eye=c.slice();
        for(let t=0.08; !clear(eye) && t<=0.5; t+=0.06) eye=[c[0]+(ctr[0]-c[0])*t, c[1]+(ctr[1]-c[1])*t];   // step out of a wardrobe in the corner
        const opp=C[(ci+2)%4], aim=[cen[0]*0.6+opp[0]*0.2+ctr[0]*0.2, cen[1]*0.6+opp[1]*0.2+ctr[1]*0.2];
        const dir=Math.atan2(aim[1]-eye[1], aim[0]-eye[0]); let score=0;
        items.forEach(i=>{ const d=Math.hypot(i.x-eye[0], i.y-eye[1]); let a=Math.abs(Math.atan2(i.y-eye[1], i.x-eye[0])-dir); if(a>Math.PI) a=2*Math.PI-a; a*=180/Math.PI;
          if(d<2.6 && a<60) score-=2*i.w; else if(a<38 && d>=3) score+=i.w*(1-a/76); });
        return {ci, eye, tgt:aim, score: score + Math.hypot(aim[0]-eye[0], aim[1]-eye[1])*0.5}; }).sort((p,q)=>q.score-p.score);
      const first=cands[0], second=cands.find(c=>c.ci!==first.ci && c.ci===(first.ci+2)%4 && c.score>first.score*0.35) || cands.find(c=>c.ci!==first.ci);
      [first, second].forEach((c,k)=> views.push({ id:`${key}-${k?'b':'a'}`, key, name:`${name}, ${k?'second':'first'} view`, kind:'room', room, eye:c.eye, tgt:c.tgt, roomName:name }));
    }
    return views;
  }
  // render the views to JPEG data URLs from the live 3D scene (ceilings added for the eye-level shots)
  function captureViews(views){
    const out={};
    try{
      ensure3D(); const rebuilt=!v3_scene; if(rebuilt) build3DScene(); if(!v3_scene) return out;
      (v3_scene.userData.walls||[]).forEach(m=>m.visible=true);
      const prev=new THREE.Vector2(); v3_renderer.getSize(prev); v3_renderer.setSize(VW,VH,false);
      const {ctrX,ctrZ,span}=_layoutCenter(), cam=new THREE.PerspectiveCamera(62, VW/VH, 0.1, 6000);
      const shoot=v=>{ v3_renderer.render(v3_scene,cam); out[v.id]=v3_renderer.domElement.toDataURL('image/jpeg',0.9); };
      const hero=views.find(v=>v.kind==='hero');
      if(hero){ cam.fov=38; cam.position.set(span*0.5, span*1.45, span*0.95); cam.lookAt(0, span*0.02, 0); cam.updateProjectionMatrix(); shoot(hero); }
      const ceilMat=new THREE.MeshStandardMaterial({color:0xf4f2ee, roughness:0.95}); ceilMat.envMapIntensity=0.6;
      const ceilings=layer.find('.room').filter(r=>r.getAttr('rtype')!=='balcony').map(r=>{
        const x=r.x()/FT, y=r.y()/FT, w=r.width()/FT, h=r.height()/FT;
        const m=new THREE.Mesh(new THREE.BoxGeometry(w,0.08,h), ceilMat); m.position.set(x+w/2-ctrX, WALL_H+0.04, y+h/2-ctrZ);
        m.castShadow=false; m.receiveShadow=false; v3_scene.add(m); return m; });
      const inside=views.some(v=>v.kind==='room'); if(inside && window.SCLight && SCLight.indoor) SCLight.indoor(true);   // a room's light, not the sun overhead (js/light3d.js)
      // a door leaf or a curtain the camera stands right at is not drawn, as walking through (js/real3d.js cullWalls): a corner
      // just inside a door looks past its leaf, not at its back (kitchen 03's layouts, 26 Oct 2026)
      const leaves=v3_scene.userData.realLeaves||[], near=new THREE.Vector3();
      views.filter(v=>v.kind==='room').forEach(v=>{
        cam.fov=62; cam.position.set(v.eye[0]-ctrX, 4.8, v.eye[1]-ctrZ); cam.lookAt(v.tgt[0]-ctrX, 3.3, v.tgt[1]-ctrZ); cam.updateProjectionMatrix();
        const hid=leaves.filter(l=>{ if(!l.G.visible) return false; l.box.clampPoint(cam.position, near); return Math.hypot(near.x-cam.position.x, near.z-cam.position.z)<=1.6; });
        hid.forEach(l=>l.G.visible=false); shoot(v); hid.forEach(l=>l.G.visible=true); });
      if(inside && window.SCLight && SCLight.indoor) SCLight.indoor(!!(window.Walk3D && Walk3D.active && Walk3D.active()));
      ceilings.forEach(m=>{ v3_scene.remove(m); m.geometry.dispose(); }); ceilMat.dispose();
      v3_renderer.setSize(prev.x||300, prev.y||300, false);
      if(rebuilt) disposeScene();
    }catch(e){ console.warn('photoreal capture failed', e); }
    return out;
  }

  /* ---------------- prompts: pin the layout, name the real finishes ---------------- */
  function colourWord(hex){
    const c=parseInt(String(hex||'').replace('#',''),16); if(isNaN(c)) return 'neutral';
    const r=(c>>16)&255, g=(c>>8)&255, b=c&255, l=(Math.max(r,g,b)+Math.min(r,g,b))/510, warm=r-b;
    return l>0.85 ? (warm>12?'warm white':'white') : l>0.65 ? (warm>18?'beige':'light grey') : l>0.4 ? (warm>25?'warm brown':'mid grey') : (warm>20?'dark walnut':'charcoal');
  }
  function finishName(g){
    const k=g.getAttr('finish'), def=MODULES[g.getAttr('modType')]||{};
    if(k && FINISHES[k]) return FINISHES[k].n.toLowerCase();
    if(def.hl && def.hl.shutter_hex) return colourWord(def.hl.shutter_hex)+' laminate';
    return 'laminate';
  }
  function promptFor(v){
    const home=(window.SC_HOME&&window.SC_HOME.line)||'a modern Indian apartment';
    if(v.kind==='hero') return [
      'Turn this 3D render into a photorealistic architectural cutaway of the same apartment, seen from above at the same angle.',
      'Keep every wall, room, cabinet and piece of furniture exactly where it is and the same size. Do not add or remove anything.',
      `The home: ${home}.`,
      'Realistic materials and soft daylight, warm wooden floors, natural shadows, high-end real-estate visualisation. No text, no watermark.'].join('\n');
    const room=v.room, mods=layer.find('.modular').filter(g=>roomOf(g)===room), inRoom=layer.find('.sku').filter(g=>roomOf(g)===room);
    const skus=inRoom.filter(g=>!g.getAttr('prop')), props=inRoom.filter(g=>g.getAttr('prop'));
    const byFinish={}; mods.forEach(g=>{ const d=MODULES[g.getAttr('modType')]||{}; if(['hob','sink','chimney','hlslab'].includes(d.d2)) return;
      const f=finishName(g), nm=(d.hl&&d.hl.group)||d.n||'cabinet'; (byFinish[f]=byFinish[f]||new Set()).add(nm.toLowerCase()); });
    const cabinetry=Object.entries(byFinish).map(([f,s])=>`${f} shutters (${[...s].join(', ')})`).join('; ');
    const hasCounter=mods.some(g=>(MODULES[g.getAttr('modType')]||{}).d2==='hlslab' || /counter/i.test((MODULES[g.getAttr('modType')]||{}).n||''));
    const appl=mods.map(g=>MODULES[g.getAttr('modType')]||{}).filter(d=>['hob','sink','chimney'].includes(d.d2)).map(d=>d.n.toLowerCase());
    const furn=[...new Set(skus.map(g=>(g.getAttr('skuName')||'').toLowerCase()).filter(Boolean))];
    const paint=PAINT_NAMES[room.getAttr('paint')]||'warm white', ac=room.getAttr('accent');
    const lines=[
      'Make this a photorealistic interior photograph of the same room.',
      'Keep the exact camera angle, the room shape, the walls, windows and doors, and every cabinet and piece of furniture in the same place and the same size. Do not add, remove or move anything.',
      `Room: ${v.roomName.toLowerCase()} in ${home}.`,
      cabinetry ? `Cabinetry: ${cabinetry}, handle-less or slim handles, crisp edges.` : '',
      hasCounter ? 'Countertop: polished quartz.' : '',
      appl.length ? `Appliances: ${[...new Set(appl)].join(', ')}, stainless steel and black glass.` : '',
      furn.length ? `Furniture: ${furn.join(', ')}.` : '',
      `Walls: ${paint} matte paint${ac&&ac.wallpaper?`; the feature wall in a subtle ${colourWord(ac.col)} tone-on-tone patterned wallpaper`:''}. Floor: warm oak wooden planks.`,
      `Add realistic finishing: a flat white ceiling with recessed lights, skirting, switches, sheer curtains on the windows${props.length?', and keep the small styling accessories where they are':', a few tasteful accessories'}.`,
      'Lighting: soft natural daylight from the windows plus warm ceiling lights, gentle realistic shadows.',
      'Style: high-end Indian residential interior photography, eye level, 24 mm lens, 3:2. No people, no text, no watermark.'];
    return lines.filter(Boolean).join('\n');
  }

  /* ---------------- store: this browser (IndexedDB) + the shared folder ---------------- */
  let dbp=null;
  function db(){ if(dbp) return dbp; dbp=new Promise((res,rej)=>{ const r=indexedDB.open('spacecraft-photoreal',1);
    r.onupgradeneeded=()=>r.result.createObjectStore('renders'); r.onsuccess=()=>res(r.result); r.onerror=()=>rej(r.error); }); return dbp; }
  async function idb(mode, fn){ const d=await db(); return new Promise((res,rej)=>{ const tx=d.transaction('renders',mode), st=tx.objectStore('renders'); const q=fn(st); tx.oncomplete=()=>res(q&&q.result); tx.onerror=()=>rej(tx.error); }); }
  const putImg=(view, rec)=>idb('readwrite', st=>st.put(rec, homeKey()+'|'+view));
  const delImg=(view)=>idb('readwrite', st=>st.delete(homeKey()+'|'+view));
  async function loadAll(){
    const key=homeKey(), out={};
    try{ await idb('readonly', st=>{ const req=st.openCursor(); req.onsuccess=()=>{ const c=req.result; if(!c) return; if(String(c.key).startsWith(key+'|')) out[String(c.key).split('|')[1]]=Object.assign({from:'browser'}, c.value); c.continue(); }; return null; }); }catch(e){}
    // the shared folder: assets/photoreal/<home--customer>/<view>.jpg|png (only fills what this browser doesn't have)
    const ids=['hero'].concat(ROOMS.flatMap(([k])=>[k+'-a',k+'-b']));
    await Promise.all(ids.filter(id=>!out[id]).map(id=>new Promise(res=>{
      const tryExt=(exts)=>{ if(!exts.length) return res(); const src=`assets/photoreal/${key}/${id}.${exts[0]}`, im=new Image();
        im.onload=()=>{ out[id]={ data:src, from:'folder' }; res(); }; im.onerror=()=>tryExt(exts.slice(1)); im.src=src; };
      tryExt(['jpg','png','webp']); })));
    return out;
  }
  const CACHE={ key:null, imgs:{}, use:true };
  async function refresh(){ const k=homeKey(); CACHE.imgs=await loadAll(); CACHE.key=k; renderModal(); }

  // downscale anything that comes back to a sensible JPEG, so quotes and emails stay light
  function toJpeg(file){ return new Promise((res,rej)=>{ const url=URL.createObjectURL(file), im=new Image();
    im.onload=()=>{ const k=Math.min(1, 1800/Math.max(im.naturalWidth,im.naturalHeight)), c=document.createElement('canvas');
      c.width=Math.round(im.naturalWidth*k); c.height=Math.round(im.naturalHeight*k); c.getContext('2d').drawImage(im,0,0,c.width,c.height);
      URL.revokeObjectURL(url); res(c.toDataURL('image/jpeg',0.88)); };
    im.onerror=()=>{ URL.revokeObjectURL(url); rej(new Error('not an image')); }; im.src=url; }); }

  /* ---------------- the quote, deck and email use the photoreal images ---------------- */
  const _cap=window.captureQuoteRenders;
  window.captureQuoteRenders=function(){
    const R=_cap.apply(this, arguments)||{};
    if(!CACHE.use || CACHE.key!==homeKey()) return R;
    let n=0; const get=id=>CACHE.imgs[id]&&CACHE.imgs[id].data;
    ROOMS.forEach(([k,label])=>{ const img=get(k+'-a')||get(k+'-b'); if(img){ R[label]=img; n++; } });
    const hero=get('hero')||get('living-a'); if(hero){ R.hero=hero; n++; }
    if(n) R.__photoreal=true;
    return R;
  };
  const _bq=window.buildQuoteHTML;
  window.buildQuoteHTML=function(customer, renders){
    let h=_bq.apply(this, arguments);
    if(renders && renders.__photoreal) h=h.replace('Your home, in 3D</div>', 'Your home, as designed</div><div class="sec-note" style="margin:-4px 0 12px">Illustrative visualisations of your design. Materials and finishes are exactly as listed in this quote.</div>');
    return h;
  };

  /* ---------------- UI ---------------- */
  const CSS=`
  #prModal{ position:fixed; inset:0; z-index:100004; background:rgba(20,22,26,.55); display:flex; align-items:center; justify-content:center; padding:22px; font-family:Inter,Arial,sans-serif; color:#1b2230; }
  #prModal .pr-card{ background:#fff; width:min(1180px,100%); max-height:100%; display:flex; flex-direction:column; border-radius:18px; box-shadow:0 26px 80px rgba(0,0,0,.4); overflow:hidden; }
  #prModal .pr-hd{ display:flex; align-items:center; gap:12px; padding:16px 22px; border-bottom:1px solid #eceef1; background:linear-gradient(180deg,#f8faff,#fff); }
  #prModal .pr-hd .t{ flex:1; } #prModal .pr-hd b{ font-family:Fraunces,Georgia,serif; font-weight:600; font-size:21px; color:#284180; display:block; } #prModal .pr-hd span{ font-size:12.5px; color:#8a8f96; }
  #prModal .pr-x{ border:none; background:#eef0f3; color:#33363d; border-radius:9px; padding:8px 14px; font:800 12px Inter,Arial; cursor:pointer; }
  #prModal .pr-steps{ display:grid; grid-template-columns:repeat(3,1fr); gap:12px; padding:14px 22px; border-bottom:1px solid #f0f2f6; background:#fbfcfe; }
  #prModal .st{ font-size:12px; color:#4a4f59; line-height:1.45; } #prModal .st b{ display:block; color:#284180; font-size:12.5px; margin-bottom:3px; }
  #prModal .pr-btn{ border:1px solid #dfe3eb; background:#fff; color:#284180; border-radius:9px; padding:7px 11px; font:800 11.5px Inter,Arial; cursor:pointer; margin-top:6px; }
  #prModal .pr-btn.pri{ background:#284180; color:#fff; border-color:#284180; } #prModal .pr-btn:hover{ filter:brightness(1.04); }
  #prModal .pr-body{ overflow:auto; padding:16px 22px 22px; }
  #prModal .pr-drop{ border:2px dashed #c9d3e6; border-radius:13px; padding:12px; text-align:center; color:#6b7280; font-size:12.5px; margin-bottom:14px; }
  #prModal .pr-drop.over{ border-color:#284180; background:#EAF4FB; }
  #prModal .pr-grid{ display:grid; grid-template-columns:repeat(auto-fill,minmax(520px,1fr)); gap:14px; }
  #prModal .vw{ border:1px solid #e6e9f0; border-radius:13px; overflow:hidden; }
  #prModal .vw-h{ display:flex; justify-content:space-between; align-items:center; padding:9px 12px; font-size:12.5px; font-weight:800; color:#1b2230; background:#fafbfd; border-bottom:1px solid #eef0f4; }
  #prModal .vw-h small{ font-weight:600; color:#8a8f96; }
  #prModal .vw-imgs{ display:grid; grid-template-columns:1fr 1fr; gap:1px; background:#eef0f4; }
  #prModal .vw-imgs figure{ margin:0; background:#fff; position:relative; aspect-ratio:3/2; display:grid; place-items:center; }
  #prModal .vw-imgs img{ width:100%; height:100%; object-fit:cover; display:block; }
  #prModal .vw-imgs figcaption{ position:absolute; left:8px; top:8px; background:rgba(20,26,38,.75); color:#fff; font-size:10px; font-weight:800; letter-spacing:.04em; text-transform:uppercase; padding:3px 7px; border-radius:6px; }
  #prModal .ph{ color:#a0a4aa; font-size:11.5px; text-align:center; padding:10px; line-height:1.45; cursor:pointer; }
  #prModal .vw-f{ display:flex; gap:6px; flex-wrap:wrap; padding:9px 12px; align-items:center; }
  #prModal .vw-f .pr-btn{ margin:0; }
  #prModal .tag{ font-size:10.5px; font-weight:800; border-radius:100px; padding:3px 8px; }
  #prModal .tag.ok{ background:#e7f5ee; color:#1a7a4d; } #prModal .tag.old{ background:#fff4e5; color:#b45309; } #prModal .tag.none{ background:#f1f3f7; color:#8a8f96; }
  #prModal details{ padding:0 12px 10px; font-size:11.5px; color:#4a4f59; } #prModal summary{ cursor:pointer; color:#284180; font-weight:700; font-size:11.5px; }
  #prModal pre{ white-space:pre-wrap; font:11px/1.5 ui-monospace,Menlo,monospace; background:#f7f8fb; border-radius:8px; padding:9px; margin:6px 0 0; }
  #prModal .pr-foot{ display:flex; justify-content:space-between; align-items:center; gap:12px; padding:11px 22px; border-top:1px solid #eceef1; font-size:12px; color:#4a4f59; background:#fbfcfe; }
  #prModal .pr-foot code{ font-size:11px; background:#eef0f4; padding:2px 6px; border-radius:5px; }`;
  let modal=null, VIEWS=[], SHOTS={}, STATUS='';
  async function open(){
    if(!layer.find('.room').length) return;
    if(!document.getElementById('prCss')){ const st=document.createElement('style'); st.id='prCss'; st.textContent=CSS; document.head.appendChild(st); }
    close();
    modal=document.createElement('div'); modal.id='prModal'; document.body.appendChild(modal);
    modal.addEventListener('click', onClick);
    document.addEventListener('keydown', escKey);
    VIEWS=planViews(); SHOTS=captureViews(VIEWS); STATUS='';
    renderModal(); await refresh();
  }
  function close(){ if(modal) modal.remove(); modal=null; document.removeEventListener('keydown', escKey); }
  function escKey(e){ if(e.key==='Escape') close(); }
  function renderModal(){
    if(!modal) return;
    const c=(typeof currentCustomer!=='undefined'&&currentCustomer)||null, sig=designSig(), have=VIEWS.filter(v=>CACHE.imgs[v.id]).length;
    const card=v=>{ const im=CACHE.imgs[v.id], tag = !im ? '<span class="tag none">3D only</span>' : (im.sig && im.sig!==sig) ? '<span class="tag old" title="Made for an earlier version of this design">Photoreal · earlier design</span>' : '<span class="tag ok">Photoreal</span>';
      return `<div class="vw" data-view="${v.id}"><div class="vw-h"><span>${esc(v.name)} <small>${v.id}</small></span>${tag}</div>
        <div class="vw-imgs"><figure>${SHOTS[v.id]?`<img src="${SHOTS[v.id]}" alt="">`:''}<figcaption>3D view</figcaption></figure>
          <figure>${im?`<img src="${esc(im.data)}" alt=""><figcaption>Photoreal</figcaption>`:`<div class="ph" data-a="upload" data-v="${v.id}">Drop the photoreal version here<br>or click to choose a file</div>`}</figure></div>
        <div class="vw-f"><button class="pr-btn" data-a="copy" data-v="${v.id}">Copy prompt</button><button class="pr-btn" data-a="copyimg" data-v="${v.id}">Copy 3D view</button><button class="pr-btn" data-a="save" data-v="${v.id}">Download 3D view</button>
          <button class="pr-btn" data-a="upload" data-v="${v.id}">${im?'Replace':'Add'} photoreal</button>${im&&im.from==='browser'?`<button class="pr-btn" data-a="remove" data-v="${v.id}">Remove</button>`:''}</div>
        <details><summary>Prompt</summary><pre>${esc(promptFor(v))}</pre></details></div>`; };
    modal.innerHTML=`<div class="pr-card"><div class="pr-hd"><div class="t"><b>Photoreal renders</b><span>${esc((window.SC_HOME&&window.SC_HOME.name)||'This home')}${c?` · designed for ${esc(c.name)}`:''} · ${have} of ${VIEWS.length} views photoreal</span></div><button class="pr-x" data-a="close">Close</button></div>
      <div class="pr-steps">
        <div class="st"><b>1 · Download the render pack</b>Every view below as an image, with its prompt, in one zip.<br><button class="pr-btn pri" data-a="pack">Download render pack</button></div>
        <div class="st"><b>2 · Make each one photoreal</b>In ChatGPT or Gemini: attach a view, paste its prompt, and save the image it returns. The prompt keeps the layout and names the real finishes.</div>
        <div class="st"><b>3 · Bring them back</b>Drop the images on their view, or all at once below (file names that contain the view id, like <i>kitchen-a</i>, are matched automatically).</div></div>
      <div class="pr-body"><div class="pr-drop" data-a="bulk">Drop photoreal images here, or <u>choose files</u>${STATUS?` · <b style="color:#284180">${esc(STATUS)}</b>`:''}</div>
        <div class="pr-grid">${VIEWS.map(card).join('')}</div></div>
      <div class="pr-foot"><label style="display:flex;gap:7px;align-items:center;cursor:pointer"><input type="checkbox" data-a="use" ${CACHE.use?'checked':''}> Use photoreal images in the quotation, presentation and email</label>
        <span>Share with the team: save as <code>assets/photoreal/${homeKey()}/&lt;view id&gt;.jpg</code></span></div></div>
      <input type="file" accept="image/*" multiple style="display:none">`;
    const drop=modal.querySelector('.pr-drop');
    drop.ondragover=e=>{ e.preventDefault(); drop.classList.add('over'); }; drop.ondragleave=()=>drop.classList.remove('over');
    drop.ondrop=e=>{ e.preventDefault(); drop.classList.remove('over'); bulk([...e.dataTransfer.files]); };
    modal.querySelectorAll('.vw').forEach(el=>{ el.ondragover=e=>{ e.preventDefault(); el.style.outline='2px solid #284180'; }; el.ondragleave=()=>{ el.style.outline=''; };
      el.ondrop=e=>{ e.preventDefault(); el.style.outline=''; const f=e.dataTransfer.files[0]; if(f) setImage(el.dataset.view, f); }; });
    modal.querySelector('[data-a=use]').onchange=e=>{ CACHE.use=e.target.checked; };
  }
  let pendingView=null;
  async function onClick(e){
    if(e.target===modal) return close();
    const b=e.target.closest('[data-a]'); if(!b) return; const a=b.dataset.a, v=b.dataset.v, view=VIEWS.find(x=>x.id===v);
    const file=modal.querySelector('input[type=file]');
    if(a==='close') return close();
    if(a==='copy'){ try{ await navigator.clipboard.writeText(promptFor(view)); b.textContent='Copied'; }catch(err){ b.textContent='Copy failed'; } setTimeout(()=>{ if(b.isConnected) b.textContent='Copy prompt'; }, 1500); return; }
    if(a==='copyimg'){ try{ const blob=await (await fetch(SHOTS[v])).blob(); const png=await toPngBlob(blob); await navigator.clipboard.write([new ClipboardItem({'image/png':png})]); b.textContent='Copied'; }catch(err){ b.textContent='Copy failed'; } setTimeout(()=>{ if(b.isConnected) b.textContent='Copy 3D view'; }, 1500); return; }
    if(a==='save'){ download(SHOTS[v], `${v}.jpg`); return; }
    if(a==='pack') return pack();
    if(a==='upload'){ pendingView=v; file.multiple=false; file.onchange=()=>{ if(file.files[0]) setImage(pendingView, file.files[0]); file.value=''; }; file.click(); return; }
    if(a==='bulk'){ file.multiple=true; file.onchange=()=>{ bulk([...file.files]); file.value=''; }; file.click(); return; }
    if(a==='remove'){ await delImg(v); await refresh(); return; }
  }
  function toPngBlob(blob){ return new Promise(res=>{ const im=new Image(), u=URL.createObjectURL(blob); im.onload=()=>{ const c=document.createElement('canvas'); c.width=im.naturalWidth; c.height=im.naturalHeight; c.getContext('2d').drawImage(im,0,0); URL.revokeObjectURL(u); c.toBlob(res,'image/png'); }; im.src=u; }); }
  function download(href, name){ const a=document.createElement('a'); a.href=href; a.download=name; document.body.appendChild(a); a.click(); setTimeout(()=>a.remove(), 100); }
  async function setImage(view, f){
    try{ const data=await toJpeg(f); await putImg(view, { data, sig:designSig(), ts:Date.now(), name:f.name }); STATUS=`Added ${view}`; }
    catch(err){ STATUS=`${f.name}: ${err.message}`; }
    await refresh();
  }
  async function bulk(files){
    const ids=VIEWS.map(v=>v.id).sort((a,b)=>b.length-a.length), used=[], skipped=[];
    for(const f of files){ const n=f.name.toLowerCase(), id=ids.find(i=>n.includes(i)); if(!id){ skipped.push(f.name); continue; }
      try{ const data=await toJpeg(f); await putImg(id, { data, sig:designSig(), ts:Date.now(), name:f.name }); used.push(id); }catch(e){ skipped.push(f.name); } }
    STATUS = `${used.length} added${skipped.length?`; not matched to a view: ${skipped.join(', ')} (drop those on their view)`:''}`;
    await refresh();
  }
  async function pack(){
    STATUS='Building the render pack…'; renderModal();
    try{
      if(!window.JSZip) await new Promise((res,rej)=>{ const s=document.createElement('script'); s.src='https://cdnjs.cloudflare.com/ajax/libs/jszip/3.10.1/jszip.min.js'; s.onload=res; s.onerror=()=>rej(new Error('could not load the zip library (needs the internet)')); document.head.appendChild(s); });
      const zip=new JSZip(), key=homeKey(), home=(window.SC_HOME&&window.SC_HOME.name)||'Home';
      let txt=`SpaceCraft render pack: ${home}\nFolder key: ${key}\n\nFor each view: attach the image to ChatGPT or Gemini, paste its prompt, save the photoreal image it returns\nwith the same file name (for example kitchen-a.jpg), then drop them all into Photoreal renders in SpaceCraft.\n`;
      VIEWS.forEach((v,i)=>{ if(!SHOTS[v.id]) return; zip.file(`${v.id}.jpg`, SHOTS[v.id].split(',')[1], {base64:true});
        txt+=`\n==================== ${v.id}.jpg · ${v.name} ====================\n${promptFor(v)}\n`; });
      zip.file('PROMPTS.txt', txt);
      const blob=await zip.generateAsync({type:'blob'}), url=URL.createObjectURL(blob);
      download(url, `render-pack-${key}.zip`); setTimeout(()=>URL.revokeObjectURL(url), 5000);
      STATUS='Render pack downloaded';
    }catch(err){ STATUS='Render pack failed: '+err.message; }
    renderModal();
  }

  // keep the cache on the home + customer that's on the canvas. The deployed build has no render pack: it never looks
  // for one (each home asked for 20 images that aren't there, 21 Oct 2026)
  if(!window.SC_DEPLOY){
    document.addEventListener('sc:home', ()=>refresh());
    const _sel=window.selectCustomer;
    window.selectCustomer=function(){ const r=_sel.apply(this, arguments); refresh(); return r; };
    refresh(); }

  // entry point: under "View customer quotation" in the right panel
  (function(){
    const q=[...document.querySelectorAll('.ed-side button')].find(b=>/openQuote/.test(b.getAttribute('onclick')||'')); if(!q) return;
    const b=document.createElement('button'); b.className='btn ghost'; b.id='photorealBtn'; b.style.marginTop='7px'; b.innerHTML='&#10022; Photoreal renders'; b.onclick=open;
    q.parentNode.insertBefore(b, q.nextSibling);
  })();

  window.SCPhotoreal={ open, close, planViews, roomViews, captureViews, promptFor, refresh, _cache:CACHE, homeKey, designSig };
})();
