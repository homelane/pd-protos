/* ===================== js/select_trail.js: one way to select, from the home down to one drawer =====================
   PD, 11 Dec 2026: "if I'm in the living room, I should be able to revise any piece or elements of the model as I want ...
   I need to have a draw-by-draw kind of option to select, edit, and change. That's my smallest unit ... but I should have
   the overarching options also." The plan: docs/33_control_layers.md, step 1.
   Four levels, the same in the dollhouse and the walk:
     Home   nothing selected
     Room   a room (a click on its floor in the dollhouse, or its name in the trail)
     Piece  a unit or a piece of furniture (a click on it)
     Part   one drawer, shutter, pull-out, flap or sliding door of the selected unit (a click on it again)
   The trail at the top of the 3D view says where you are; each step in it goes back up to that level. Esc goes up one.
   A part is the unit's front as js/open3d.js tags it (userData.front): kept as the plan's item and the front's number,
   so it holds while the scene is built again. Its card is js/edit3d.js's. Nothing here changes the design.
   SCSelect.part() .setPart(node, obj) .clear() .obj() .info() .level() .render()
   Off in the engine run headless, v4 for visitors' bake and the deployed build (open3d tags no fronts there). */
(function(){
  if(typeof THREE==='undefined' || window.SC_HEADLESS || window.SC4X_BAKE) return;
  const esc=s=>String(s==null?'':s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const SC=()=>typeof v3_scene!=='undefined' ? v3_scene : null, BOX=()=>typeof v3_container!=='undefined' ? v3_container : null;
  const sel=()=>(typeof selected!=='undefined' && selected && selected.getLayer && selected.getLayer()) ? selected : null;
  const isRoom=n=>!!(n && n.hasName && n.hasName('room'));
  const on3D=()=>{ const b=document.getElementById('v3d'); return !!(b && b.classList.contains('on') && SC() && BOX() && BOX().style.display!=='none'); };

  let P=null;                                                     // the part: { node, id } (the front's number in its unit)

  /* ---------------- a unit's fronts ---------------- */
  function ownerNode(o){
    const t=o.userData.front; let s=o;
    if(t && t.unit){ const g=SC() && SC().getObjectByProperty('uuid', t.unit); if(g) s=g; }
    for(let n=s; n; n=n.parent) if(n.userData.node) return n.userData.node;
    return null;
  }
  function frontsOf(node){ const sc=SC(), r=[]; if(!sc || !node) return r; sc.traverse(o=>{ if(o.userData.front && ownerNode(o)===node) r.push(o); }); return r; }
  const frameOf=o=>{ for(let n=o; n; n=n.parent) if(n.userData.openUnit) return n; for(let n=o; n; n=n.parent) if(n.userData.node) return n; return o.parent; };
  // a box in the unit's frame (the front looks along +z there), from each mesh's own bounding box
  const _m=new THREE.Matrix4(), _b=new THREE.Box3();
  function boxIn(o, frame){
    frame.updateWorldMatrix(true, true); const inv=new THREE.Matrix4().copy(frame.matrixWorld).invert(), b=new THREE.Box3();
    o.updateWorldMatrix(false, true);
    o.traverse(x=>{ const g=(x.isMesh || x.isLine) && x.geometry; if(!g || !g.attributes || !g.attributes.position) return;
      if(!g.boundingBox) g.computeBoundingBox(); if(g.boundingBox.isEmpty()) return; _m.multiplyMatrices(inv, x.matrixWorld); b.union(_b.copy(g.boundingBox).applyMatrix4(_m)); });
    return b;
  }

  /* ---------------- the part ---------------- */
  function obj(){
    if(!P) return null; const n=sel(); if(!n || n!==P.node){ P=null; return null; }
    return frontsOf(P.node).find(o=>o.userData.front.id===P.id) || null;
  }
  const KIND={ drawer:'Drawer', hinged:'Shutter', pullout:'Pull-out', slide:'Sliding door', lift:'Lift-up door', flap:'Flap door', leaf:'Folding leaf' };
  const PLURAL={ drawer:'drawers', hinged:'shutters', pullout:'pull-outs', slide:'sliding doors', lift:'lift-up doors', flap:'flap doors', leaf:'folding leaves' };
  const ORD=['first', 'second', 'third', 'fourth', 'fifth', 'sixth', 'seventh', 'eighth'];
  function info(){
    const o=obj(); if(!o) return null;
    const t=o.userData.front, frame=frameOf(o), ws=new THREE.Vector3(); frame.getWorldScale(ws);
    const mm=v=>Math.round(v*Math.abs(ws.x||1)*304.8), b=boxIn(o, frame), sz=b.getSize(new THREE.Vector3());
    const w=mm(Math.max(sz.x, sz.z)), h=mm(sz.y);
    // its place among its kind: drawers from the top, the rest from the left as you face the unit
    const same=frontsOf(P.node).filter(x=>x.userData.front.kind===t.kind), at=x=>boxIn(x, frame).getCenter(new THREE.Vector3());
    same.sort((a, c)=>t.kind==='drawer' || t.kind==='flap' ? at(c).y-at(a).y : at(a).x-at(c).x);
    const i=same.indexOf(o), n=same.length, kind=KIND[t.kind] || 'Front';
    const where=n<2 ? '' : t.kind==='drawer' || t.kind==='flap' ? (i===0 ? 'top' : i===n-1 ? 'bottom' : `${ORD[i]||i+1} from the top`) : (i===0 ? 'left' : i===n-1 ? 'right' : `${ORD[i]||i+1} from the left`);
    const name=n<2 ? kind : `${kind} ${i+1} of ${n}`;
    const hinge=t.kind==='hinged' && (t.hinge==='L' || t.hinge==='R') ? `hinged on the ${t.hinge==='L' ? 'left' : 'right'}` : '';
    return { kind:t.kind, name, short:n<2 ? kind : `${kind} ${i+1}`, where, w, h, hinge, of:n, plural:PLURAL[t.kind]||'fronts', open:!!(window.SCOpen && SCOpen.isOpen && SCOpen.isOpen(o)), obj:o };
  }
  function setPart(node, o){ const t=o && o.userData.front; if(!node || !t){ P=null; render(); return; } P={ node, id:t.id }; render(); }
  function clear(){ if(!P) return; P=null; render(); }
  function level(){ const n=sel(); if(!n) return 'home'; if(isRoom(n)) return 'room'; return obj() ? 'part' : 'piece'; }

  /* ---------------- the trail ---------------- */
  let bar=null;
  const CSS=`
  #scTrail{ position:absolute; z-index:7; top:12px; left:12px; display:none; align-items:center; gap:2px; max-width:calc(100% - 24px);
    background:rgba(255,255,255,.96); border:1px solid #e3e6ec; border-radius:999px; box-shadow:0 8px 24px -12px rgba(20,30,60,.45); padding:3px 5px; font:12.5px Lato,Arial; color:#1b2230; white-space:nowrap; }
  #scTrail button{ border:none; background:none; padding:5px 9px; border-radius:999px; font:700 12.5px Lato,Arial; color:#284180; cursor:pointer; overflow:hidden; text-overflow:ellipsis; max-width:220px; }
  #scTrail button:hover{ background:#eef2fa; } #scTrail button.now{ background:#284180; color:#fff; cursor:default; }
  #scTrail i{ font-style:normal; color:#9aa1ad; padding:0 1px; }
  #scTrail small{ color:#646363; font-size:11.5px; padding:0 9px 0 4px; overflow:hidden; text-overflow:ellipsis; }`;
  function mount(){
    const box=BOX(); if(!box) return null; if(bar && box.contains(bar)) return bar;
    if(!document.getElementById('scTrailCss')){ const st=document.createElement('style'); st.id='scTrailCss'; st.textContent=CSS; document.head.appendChild(st); }
    bar=document.createElement('div'); bar.id='scTrail'; box.appendChild(bar);
    ['pointerdown','pointerup','wheel','click'].forEach(t=>bar.addEventListener(t, e=>e.stopPropagation()));
    bar.addEventListener('click', e=>{ const b=e.target.closest('[data-tr]'); if(!b || b.classList.contains('now')) return; go(b.dataset.tr); });
    return bar;
  }
  function pieceName(n){
    if(window.SC3DEdit && SC3DEdit.nameOf) return SC3DEdit.nameOf(n);
    return n.getAttr('skuName') || 'Unit';
  }
  function crumbs(){
    const n=sel(), r=[{ k:'home', t:'Home' }]; if(!n) return r;
    const room=isRoom(n) ? n : (typeof roomOf==='function' ? roomOf(n) : null);
    if(room) r.push({ k:'room', t:room.getAttr('roomLabel') || 'Room' });
    if(!isRoom(n)) r.push({ k:'piece', t:pieceName(n) });
    const p=obj() && info(); if(p) r.push({ k:'part', t:p.short });
    return r;
  }
  function hint(){
    const n=sel(), lv=level();
    if(lv==='home') return 'Click a room, then a unit';
    if(lv==='room') return 'Click a unit in it';
    if(lv==='piece') return frontsOf(n).length ? 'Click it again for one drawer or shutter' : '';
    return '';
  }
  function render(){
    if(!on3D()){ if(bar) bar.style.display='none'; return; }
    if(!mount()) return;
    const cs=crumbs(), h=hint();
    bar.innerHTML=cs.map((c, i)=>`${i ? '<i>›</i>' : ''}<button data-tr="${c.k}" class="${i===cs.length-1 ? 'now' : ''}" title="${i===cs.length-1 ? '' : 'Back to this level'}">${esc(c.t)}</button>`).join('') + (h ? `<small>${esc(h)}</small>` : '');
    bar.style.display='flex'; clearOf();
  }
  // top left of the 3D view, below the view's own controls where they would cover it (the Dollhouse and Walk switch, Style)
  function clearOf(){
    const box=BOX(); if(!box || !bar) return; bar.style.top='12px';
    const B=box.getBoundingClientRect(); let b=bar.getBoundingClientRect(), low=0;
    [...box.querySelectorAll('button, .seg, [class*="menu"], [id]')].forEach(el=>{ if(el===bar || bar.contains(el) || el.closest('#e3Card') || el.tagName==='CANVAS') return;
      const r=el.getBoundingClientRect(); if(!r.width || !r.height || r.top-B.top>160) return;
      if(r.left<b.right && r.right>b.left && r.top<b.bottom && r.bottom>b.top) low=Math.max(low, r.bottom-B.top); });
    if(low) bar.style.top=(low+8)+'px';
  }
  function go(k){
    const n=sel();
    if(k==='home'){ P=null; selectNode(null); }
    else if(k==='room'){ const room=n && (isRoom(n) ? n : (typeof roomOf==='function' ? roomOf(n) : null)); P=null; selectNode(room || null); }
    else if(k==='piece'){ P=null; }
    if(window.SC3DEdit) SC3DEdit.show(); render();
  }
  // one level up (Esc): the part to its unit, the unit to its room, the room to the home
  function up(){ const lv=level(); go(lv==='part' ? 'piece' : lv==='piece' ? 'room' : 'home'); }

  window.SCSelect={ part:()=>P && obj() ? { node:P.node, id:P.id } : null, setPart, clear, obj, info, level, render, up, frontsOf };
})();
