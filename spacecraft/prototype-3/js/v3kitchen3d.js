/* ===================== js/v3kitchen3d.js =====================
   The kitchen as SKU Creator V3 builds it, in the 3D view: a preview (PD, 11 Dec 2026: V3's modules "are far better
   placed to be utilised" in SpaceCraft's kitchens). Drawn only: the plan, the design, the quote and every price stay the
   design's own; nothing here is saved, sent or priced.

   V3 works a unit out at runtime from a standard box, its fronts and fittings and one rulebook. Its loop files run in
   Node only, so engine/v3-kitchen.mjs runs them, read-only, into data/v3_kitchen.js (window.V3_KITCHEN): for each
   SpaceCraft kitchen code V3 covers, the V3 unit it is, and that unit's parts, fronts and fittings at every width it is
   made at. This script, when the 3D view's V3 menu (beside Light and Style) is on, hides each covered unit's own model and
   draws V3's parts in its place: at the unit's width (or V3's nearest, where V3 doesn't make that width), at V3's own
   height and depth, standing on the design's floor (a wall unit at the design's unit's bottom) with its back on the
   design's unit's back line, its fronts in the unit's finish as the 3D view shows it. A unit V3 doesn't cover keeps its
   own model. A loop PD hasn't reviewed (data/live.json in V3) is drawn too, and marked not live in the menu; "Live loops
   only" draws K1 and K2 alone.

   Off by default (remembered by the browser), and never where the page is drawn for someone else: v4 for visitors' bake
   (window.SC4X_BAKE), the engine run headless (window.SC_HEADLESS) and the deployed build (window.SC_DEPLOY), as
   js/style3d.js keeps out of them. Loaded after js/style3d.js, so the look's two tones are on the units before it reads
   their finish. */
(function(){
  if(typeof THREE==='undefined') return;
  const KEY='spacecraft.v3kitchen', MODES=['off', 'live', 'all'];
  const S={ mode:'off', drawn:[], kept:[] };
  try{ const v=localStorage.getItem(KEY); if(MODES.includes(v)) S.mode=v; }catch(e){}
  // and only on the V3 catalogue (PD, 11 Dec 2026: V3 a catalogue of its own in the top bar's menu, so V1 and V2 show none of it)
  const away=()=>typeof window.SC4X_BAKE==='function' || window.SC_HEADLESS || window.SC_DEPLOY || window.SC_CATALOGUE_PICK!=='v3';
  const K=()=>window.V3_KITCHEN || null;
  const MM=1/304.8, norm=s=>String(s||'').toUpperCase().replace(/[\s_]+/g, '-').replace(/-{2,}/g, '-');

  /* ---------------- a V3 unit at a width ---------------- */
  // its straight run of widths holding that width; between two runs (where V3's make-up changes) the nearer run carried to
  // it; outside what V3 makes, its nearest made width (V3's run takes the rest)
  function at(U, W){
    const segs=U.segs, step=(K()||{}).step||10; let s=segs.find(q=>W>=q.w0-0.01 && W<=q.w1+0.01), w=W, near=false;
    if(!s){ let bd=Infinity; segs.forEach(q=>{ const d=W<q.w0 ? q.w0-W : W-q.w1; if(d<bd){ bd=d; s=q; } });
      if(!(W>U.range[0] && W<U.range[1] && s.b && bd<=step)){ w=W<s.w0 ? s.w0 : s.w1; near=true; } }
    const f=s.b && s.w1>s.w0 ? (w-s.w0)/(s.w1-s.w0) : 0, n=s.b ? s.a.map((v, i)=>v+(s.b[i]-v)*f) : s.a;
    let i=0; const fill=o=>typeof o==='number' ? n[i++] : Array.isArray(o) ? o.map(fill) : o && typeof o==='object' ? Object.fromEntries(Object.entries(o).map(([k, v])=>[k, fill(v)])) : o;
    return { m:fill(K().shapes[s.s]), w:Math.round(w), near };
  }

  /* ---------------- drawing: V3's millimetres in the unit's own frame ---------------- */
  const lin=hex=>new THREE.Color(hex).convertSRGBToLinear();
  const std=(hex, o)=>{ const m=new THREE.MeshStandardMaterial(Object.assign({ color:lin(hex), roughness:0.6, metalness:0 }, o||{})); m.userData.v3=true; return m; };
  let MAT=null;
  const mats=()=>MAT || (MAT={ carcass:std('#e9e4db'), edge:std('#d6cfc2'), back:std('#d9d2c6', { roughness:0.8 }), alu:std('#cfd3d8', { metalness:0.8, roughness:0.35 }), aluDark:std('#60656c', { metalness:0.6, roughness:0.4 }),
    steel:std('#9ba1a9', { metalness:0.8, roughness:0.3 }), leg:std('#34363a', { roughness:0.5, metalness:0.1 }), wicker:std('#b98d4f', { roughness:0.85 }),
    glass:std('#bcd6dc', { transparent:true, opacity:0.32, roughness:0.05 }), shadow:std('#2a2624', { roughness:1 }) });
  const GEO=new Map();
  const boxGeo=(a, b, c)=>{ const k=a.toFixed(1)+'|'+b.toFixed(1)+'|'+c.toFixed(1); let g=GEO.get(k); if(!g){ if(GEO.size>4000) GEO.clear(); g=new THREE.BoxGeometry(a, b, c); GEO.set(k, g); } return g; };
  function box(g, x0, y0, z0, x1, y1, z1, mat){
    if(x1<x0) [x0, x1]=[x1, x0]; if(y1<y0) [y0, y1]=[y1, y0]; if(z1<z0) [z0, z1]=[z1, z0];
    if(x1-x0<0.05 || y1-y0<0.05 || z1-z0<0.05) return null;
    const m=new THREE.Mesh(boxGeo(x1-x0, y1-y0, z1-z0), mat); m.position.set((x0+x1)/2, (y0+y1)/2, (z0+z1)/2); m.castShadow=m.receiveShadow=true; g.add(m); return m;
  }
  function bar(g, a, b, r, mat){ const va=new THREE.Vector3(...a), vb=new THREE.Vector3(...b), len=va.distanceTo(vb); if(len<0.1) return;
    const m=new THREE.Mesh(new THREE.CylinderGeometry(r, r, len, 12), mat); m.position.copy(va).add(vb).multiplyScalar(0.5);
    m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), vb.clone().sub(va).normalize()); m.castShadow=true; g.add(m); }
  // a handle as V3 draws it: two posts out of the front and a bar across them, 20 mm past each
  function handle(g, h, zf, alongX){ const M=mats(), o=26;
    if(h[0]==='h'){ const [, x0, x1, y]=h; bar(g, [x0, y, zf], [x0, y, zf+o], 4.5, M.steel); bar(g, [x1, y, zf], [x1, y, zf+o], 4.5, M.steel); bar(g, [x0-20, y, zf+o], [x1+20, y, zf+o], 6, M.steel); return; }
    if(h[0]==='v'){ const [, x, y0, y1]=h; bar(g, [x, y0, zf], [x, y0, zf+o], 4.5, M.steel); bar(g, [x, y1, zf], [x, y1, zf+o], 4.5, M.steel); bar(g, [x, y0-20, zf+o], [x, y1+20, zf+o], 6, M.steel); return; }
    if(h[0]==='x'){ const [, z, y0, y1]=h, xf=alongX; bar(g, [xf, y0, z], [xf+o, y0, z], 4.5, M.steel); bar(g, [xf, y1, z], [xf+o, y1, z], 4.5, M.steel); bar(g, [xf+o, y0-20, z], [xf+o, y1+20, z], 6, M.steel); } }
  // a front: its board in the finish, a hair of shadow behind its edges so each reads as its own; glass in an aluminium frame
  const edge=m=>{ if(m) m.userData.openInside=true; return m; };   // a box's front edge: open3d.js leaves it with the box, never on a door
  // a front is a group of its own, so js/open3d.js's Open units moves it whole (tag() marks how)
  function front(g, x0, y0, z0, x1, y1, z1, fin, glass){ const M=mats(), fg=new THREE.Group(); g.add(fg);
    if(glass){ const a=45, alongX=x1-x0>z1-z0+1;
      if(alongX){ box(fg, x0, y0, z0, x0+a, y1, z1, M.alu); box(fg, x1-a, y0, z0, x1, y1, z1, M.alu); box(fg, x0+a, y0, z0, x1-a, y0+a, z1, M.alu); box(fg, x0+a, y1-a, z0, x1-a, y1, z1, M.alu); box(fg, x0+a, y0+a, z0+6, x1-a, y1-a, z0+11, M.glass); }
      else{ box(fg, x0, y0, z0, x1, y1, z0+a, M.alu); box(fg, x0, y0, z1-a, x1, y1, z1, M.alu); box(fg, x0, y0, z0+a, x1, y0+a, z1-a, M.alu); box(fg, x0, y1-a, z0+a, x1, y1, z1-a, M.alu); box(fg, x0+6, y0+a, z0+a, x0+11, y1-a, z1-a, M.glass); }
      return fg; }
    box(fg, x0, y0, z0, x1, y1, z1, fin); return fg; }
  // open3d.js's contract (its head): a door swings on the side nearer the unit's edge, a drawer or pull-out runs out, a
  // lift-up lifts; ids from 1000 so they never meet the design's own fronts' (kept open by id when the scene is built again)
  const OPEN={ d:{ kind:'hinged', hinge:'auto' }, r:{ kind:'drawer' }, p:{ kind:'pullout' }, l:{ kind:'lift' } };
  function tag(fg, t, i){ if(fg && t) fg.userData.front=Object.assign({ id:1000+i }, t); return fg; }

  function drawUnit(g, m, fin){
    const M=mats(), { W, D, tf }=m;
    m.p.forEach(([r, x0, y0, z0, x1, y1, z1])=>{ box(g, x0, y0, z0, x1, y1, z1, r==='b' ? M.back : M.carcass); if(r!=='b' && z1>=D-0.5) edge(box(g, x0, y0, z1-0.6, x1, y1, z1+0.01, M.edge)); });
    m.f.forEach(([k, glass, x0, y0, w, h], i)=>{
      if(k==='R'){ box(g, x0-tf, y0, D+tf, x0, y0+h, D+tf+w, fin); return; }     // a return filler, square to the face out to the next run's fronts
      tag(front(g, x0, y0, D, x0+w, y0+h, D+tf, fin, glass), OPEN[k], i); });
    (m.hd||[]).forEach(h=>handle(g, h, D+tf));
    (m.gp||[]).forEach(([x0, y0, x1, y1])=>{ box(g, x0, y0, D, x1, y1, D+tf+2, M.alu); box(g, x0+0.5, y0+5, D-0.2, x1-0.5, y1-6, D+tf-7, M.aluDark); });
    (m.ch||[]).forEach(([full, y0, y1, d])=>{ const x0=full ? 0 : 16, x1=full ? W : W-16; box(g, x0, y0, D-d, x1, y1, D, M.alu); box(g, x0+0.5, y0+5, D-d+6, x1-0.5, y1-3, D+0.3, M.aluDark); });
    (m.lg||[]).forEach(([x, z, h])=>{ bar(g, [x, -h, z], [x, -h+20, z], 22, M.leg); bar(g, [x, -h+20, z], [x, 0, z], 14, M.leg); });
    (m.bk||[]).forEach(([x0, y0, z0, x1, y1, z1])=>{ box(g, x0, y0, z0, x1, y0+8, z1, M.wicker); box(g, x0, y0, z0, x0+8, y1, z1, M.wicker); box(g, x1-8, y0, z0, x1, y1, z1, M.wicker); box(g, x0, y0, z0, x1, y1, z0+8, M.wicker); box(g, x0, y0, z1-8, x1, y1, z1, M.wicker); });
  }
  function drawL(g, m, fin){
    const M=mats(), { D, tf }=m;
    m.p.forEach(p=>{
      if(p[0]==='L'){ const [, y0, y1, ...xy]=p, pts=[]; for(let i=0;i<xy.length;i+=2) pts.push(new THREE.Vector2(xy[i], -xy[i+1]));
        const mesh=new THREE.Mesh(new THREE.ExtrudeGeometry(new THREE.Shape(pts), { depth:y1-y0, bevelEnabled:false }), M.carcass); mesh.rotation.x=-Math.PI/2; mesh.position.y=y0; mesh.castShadow=mesh.receiveShadow=true; g.add(mesh); return; }
      const [r, x0, y0, z0, x1, y1, z1]=p; box(g, x0, y0, z0, x1, y1, z1, r==='b' ? M.back : M.carcass); });
    const A=m.f.find(f=>f[0]==='z'), B=m.f.find(f=>f[0]==='x');
    // V3's folding door (src/lunit.mjs): leaf A on the back arm, hung on its end panel (on the right as you face it), leaf B
    // on the side arm folding on A; open3d.js folds B flat on A, then swings the pair
    const ia=m.f.indexOf(A), ib=m.f.indexOf(B);
    m.f.forEach((f, i)=>{ if(f[0]==='z'){ const [, x0, y0, w, h]=f; tag(front(g, x0, y0, D, x0+w, y0+h, D+tf, fin), B ? { kind:'hinged', hinge:'R', leaf:1000+ib, fold:'flat', angle:95 } : OPEN.d, i); }
      else { const [, z0, y0, w, h]=f; tag(front(g, D, y0, z0, D+tf, y0+h, z0+w, fin), A ? { kind:'leaf', on:1000+ia, out:[1, 0, 0] } : null, i); } });
    (m.hd||[]).forEach(h=>handle(g, h, D+tf, D+tf));
    (m.gp||[]).forEach(([pl, y0, y1])=>{ const F=pl==='z' ? A : B; if(!F) return; if(pl==='z') box(g, F[1], y0, D, F[1]+F[3], y1, D+tf+2, M.alu); else box(g, D, y0, F[1], D+tf+2, y1, F[1]+F[3], M.alu); });
    (m.lg||[]).forEach(([x, z, h])=>{ bar(g, [x, -h, z], [x, -h+20, z], 22, M.leg); bar(g, [x, -h+20, z], [x, 0, z], 14, M.leg); });
  }

  /* ---------------- the design's unit: its frame, its finish, its open corner ---------------- */
  // what the 3D view shows on its fronts (the look's two tones where a look is on): the material over most of its face
  function finishOf(grp, def, fk){
    const inv=new THREE.Matrix4().copy(grp.matrixWorld).invert(), all=new THREE.Box3(), list=[];
    grp.traverse(o=>{ if(!o.isMesh || !o.visible || !o.material || Array.isArray(o.material)) return; const b=new THREE.Box3().setFromObject(o).applyMatrix4(inv); all.union(b); list.push({ o, b }); });
    const area=new Map();
    list.forEach(({ o, b })=>{ const mm=o.material, dz=b.max.z-b.min.z, dx=b.max.x-b.min.x, dy=b.max.y-b.min.y;
      if(mm.transparent || mm.metalness>0.5 || /metal|glass|mirror|chrome|steel|anodised/i.test(mm.name||'')) return;
      if(dz>0.12 || dz>Math.min(dx, dy) || b.max.z<all.max.z-0.2) return;
      area.set(mm, (area.get(mm)||0)+dx*dy); });
    let best=null, a=0; area.forEach((v, mm)=>{ if(v>a){ a=v; best=mm; } });
    if(best) return best;
    const F=typeof FINISHES!=='undefined' ? FINISHES[fk] : null;
    return (F && window.HL_shutterMat) ? HL_shutterMat(fk, F) : std('#9aa3ab', { roughness:0.5 });
  }
  // an L corner's open quarter: V3 builds it with its corner at the back left; a design's model turned the other way is drawn mirrored
  function openRight(grp){
    const inv=new THREE.Matrix4().copy(grp.matrixWorld).invert(), all=new THREE.Box3(), bs=[];
    grp.traverse(o=>{ if(o.isMesh && o.visible){ const b=new THREE.Box3().setFromObject(o).applyMatrix4(inv); all.union(b); bs.push(b); } });
    if(all.isEmpty()) return true;
    const cx=(all.min.x+all.max.x)/2, cz=(all.min.z+all.max.z)/2, y0=all.min.y+(all.max.y-all.min.y)*0.3, y1=all.min.y+(all.max.y-all.min.y)*0.7;
    const fill=(xa, xb)=>bs.reduce((s, b)=>s+Math.max(0, Math.min(b.max.x, xb)-Math.max(b.min.x, xa))*Math.max(0, Math.min(b.max.z, all.max.z)-Math.max(b.min.z, cz))*Math.max(0, Math.min(b.max.y, y1)-Math.max(b.min.y, y0)), 0);
    return fill(cx, all.max.x)<=fill(all.min.x, cx);
  }

  // a loft is the kitchen's when it stands in the kitchen (the same loft codes go over wardrobes, which V3's preview leaves)
  function inKitchen(n){ try{ const r=typeof roomOf==='function' ? roomOf(n) : null; return !!r && /kitchen/i.test(`${r.getAttr('rtype')||''} ${r.getAttr('roomLabel')||''}`); }catch(e){ return false; } }

  /* ---------------- the hook ---------------- */
  function apply(scene){
    S.drawn=[]; S.kept=[];
    const KK=K(); if(S.mode==='off' || !KK || typeof MODULES==='undefined') return;
    scene.updateMatrixWorld(true);
    scene.children.slice().forEach(grp=>{
      const n=grp.userData && grp.userData.node; if(!n || !grp.visible || grp.userData.v3) return;
      let mt=null; try{ mt=n.getAttr && n.getAttr('modType'); }catch(e){} const def=mt && MODULES[mt]; if(!def || !def.hl || def.closureOf || def.v3) return;   // a unit made as V3's already (js/v3_units.js) is drawn from V3 by the scene itself
      if(!/^(k|gola)/.test(def.hl.role||'') && !(/^loft/.test(def.hl.role||'') && inKitchen(n))) return;   // the kitchen's units only, its lofts with them
      const code=norm(def.hl.code), e=KK.codes[code], wft=+n.getAttr('wft')||def.wFt||0, dft=+n.getAttr('dft')||def.depthFt||0, hft=+n.getAttr('hft')||def.heightFt||0;
      const own={ code:def.hl.code, w:Math.round(wft*304.8), h:Math.round(hft*304.8), d:Math.round(dft*304.8), mount:Math.round((def.mountFt||0)*304.8), role:def.hl.role };
      if(!e){ S.kept.push(Object.assign(own, { why:KK.kept[code] || 'not a unit V3 covers' })); return; }
      const U=KK.units[e.u], L=KK.loops[U.loop]||{};
      if(S.mode==='live' && !L.live){ S.kept.push(Object.assign(own, { why:`${U.loop} is not live yet` })); return; }
      const { m, w, near }=at(U, own.w), fin=finishOf(grp, def, n.getAttr('finish'));
      // the design's own model hidden (the group stays: a click in 3D still finds the unit), V3's drawn in its frame;
      // the run's skirting and the look's props on the counter stay the design's
      grp.children.forEach(c=>{ const u=c.userData||{}; if(c.visible && !u.styling && !u.skirting && !u.v3){ c.visible=false; (grp.userData.v3hid=grp.userData.v3hid||[]).push(c); } });
      const v=new THREE.Group(); v.userData.v3=true; v.name='v3kitchen';
      const mirror=m.t==='L' && !openRight(grp);
      v.scale.set(mirror ? -MM : MM, MM, MM);
      // a wall unit or a loft from the design's unit's bottom; the rest on the floor, on V3's legs
      const wall=(m.t==='u' && !!m.wall) || (def.mountFt||0)>0.5, y=wall ? (def.mountFt||0)+(m.lift||0)*MM : (m.lift||0)*MM;
      if(m.t==='L') v.position.set(mirror ? wft/2 : -wft/2, y, -dft/2);              // its corner in the design's corner
      else v.position.set(-m.W/2*MM, y, -dft/2);                                       // centred on the unit, its back on the unit's back line
      (m.t==='L' ? drawL : drawUnit)(v, m, fin);
      grp.add(v);
      S.drawn.push(Object.assign(own, { loop:U.loop, live:!!L.live, layout:U.layout, label:U.label, opening:U.opening, st:e.st, diffs:e.d||[], as:e.as||null,
        v3:{ w, h:Math.round(wall ? m.H : m.H+(m.lift||0)), box:m.H, legs:Math.round(m.lift||0), d:Math.round(m.D+m.tf), wall }, near }));
    });
  }

  /* ---------------- the menu, beside Light and Style ---------------- */
  const BOX=()=>typeof v3_container!=='undefined' ? v3_container : null;
  function place(el){ const st=document.getElementById('v3Style'), lt=document.getElementById('v3Light'), ref=st && st.offsetWidth ? st : lt;
    if(ref && ref.offsetWidth){ const b=ref.querySelector('.st-b, .lt-b')||ref, x=ref.offsetLeft+b.offsetWidth+8, box=el.parentElement, bw=(el.querySelector('.vk-b')||el).offsetWidth||120;
      // beside Style when the canvas has room, else under it (a narrow canvas)
      if(box && x+bw>box.clientWidth-8){ el.style.left=Math.max(8, Math.min(ref.offsetLeft, box.clientWidth-bw-8))+'px'; el.style.top=(ref.offsetTop+b.offsetHeight+6)+'px'; }
      else { el.style.left=x+'px'; el.style.top=ref.offsetTop+'px'; } } else { el.style.left='12px'; el.style.top='96px'; }
    // the list opens leftwards when it would run past the canvas
    const m=el.querySelector('.vk-m'), box=el.parentElement; if(m && box){ const over=el.offsetLeft+330-(box.clientWidth-8); m.style.left=over>0 ? -Math.min(over, el.offsetLeft-8)+'px' : '0'; } }
  const esc=t=>String(t).replace(/[&<>"]/g, c=>({ '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;' })[c]);
  const LABEL={ off:'V3 kitchen', live:'V3: live loops', all:'V3: every loop' };
  function sizes(){ const b=S.drawn.filter(u=>!u.v3.wall), w=S.drawn.filter(u=>u.v3.wall), r=[];
    const rng=a=>{ const lo=Math.min(...a), hi=Math.max(...a); return lo===hi ? `${lo}` : `${lo} to ${hi}`; };
    if(b.length) r.push(`Base and tall: V3 ${rng(b.map(u=>u.v3.h))} high (box ${rng(b.map(u=>u.v3.box))} + ${rng(b.map(u=>u.v3.legs))} legs), ${rng(b.map(u=>u.v3.d))} deep with its fronts; the design's ${rng(b.map(u=>u.h))} high, ${rng(b.map(u=>u.d))} deep`);
    if(b.length){ const up=b.filter(u=>!/tall/i.test(u.role||'')).map(u=>u.v3.h-u.h); if(up.length && Math.max(...up)>0) r.push(`V3's base box stands ${rng(up)} mm above the design's units: the counter, at the design's height, sits inside V3's top here`); }
    if(w.length) r.push(`Wall: V3 ${rng(w.map(u=>u.v3.h))} high, ${rng(w.map(u=>u.v3.d))} deep; the design's ${rng(w.map(u=>u.h))} high, ${rng(w.map(u=>u.d))} deep`);
    const nr=S.drawn.filter(u=>u.near); if(nr.length) r.push(`${nr.length} at V3's nearest width (${nr.map(u=>`${u.code} ${u.w} as ${u.v3.w}`).join(', ')}): V3's run takes the rest`);
    return r; }
  function ui(){ const box=BOX(); if(!box) return; let el=document.getElementById('v3Kit');
    if(!el){ el=document.createElement('div'); el.id='v3Kit'; box.appendChild(el);
      const st=document.createElement('style'); st.textContent=`
      #v3Kit{ position:absolute; z-index:4; font:700 12.5px Lato,Arial; color:#33363d; }
      #v3Kit .vk-b{ display:flex; align-items:center; gap:6px; background:rgba(236,239,244,.94); border:1px solid #e3e6ec; border-radius:11px; padding:3px; box-shadow:0 6px 18px -10px rgba(20,30,60,.45); cursor:pointer; }
      #v3Kit .vk-b span{ background:#fff; border-radius:8px; padding:6px 11px; color:#284180; box-shadow:0 1px 3px rgba(20,30,60,.18); white-space:nowrap; }
      #v3Kit.on .vk-b span{ background:#EAF4FB; } #v3Kit .vk-b i{ font-style:normal; color:#8a8f96; padding-right:6px; font-size:10px; }
      #v3Kit .vk-m{ position:absolute; top:calc(100% + 6px); left:0; width:330px; max-height:calc(100vh - 150px); overflow:auto; background:#fff; border:1px solid #e3e6ec; border-radius:12px; padding:6px; box-shadow:0 14px 34px -12px rgba(20,30,60,.45); display:none; }
      #v3Kit.open .vk-m{ display:block; } #v3Kit.open{ z-index:30; }
      #v3Kit .vk-h{ padding:6px 8px 4px; color:#646363; font-weight:500; font-size:11px; border-bottom:1px solid #eef0f4; margin-bottom:4px; }
      #v3Kit .vk-o{ display:block; width:100%; border:none; background:none; border-radius:8px; padding:7px 8px; cursor:pointer; text-align:left; font:700 12.5px Lato,Arial; color:#1b2230; }
      #v3Kit .vk-o:hover{ background:#f5f8fe; } #v3Kit .vk-o.on{ background:#EAF4FB; color:#284180; }
      #v3Kit .vk-o small, #v3Kit .vk-s small{ display:block; font-weight:500; color:#646363; font-size:11px; margin-top:1px; }
      #v3Kit .vk-s{ border-top:1px solid #eef0f4; margin-top:4px; padding:6px 8px 2px; font-size:12px; }
      #v3Kit .vk-l{ display:flex; justify-content:space-between; gap:8px; padding:2px 0; font-weight:500; font-size:11.5px; color:#33363d; }
      #v3Kit .vk-l b{ font-weight:700; } #v3Kit .vk-l em{ font-style:normal; font-size:10.5px; border-radius:6px; padding:1px 6px; white-space:nowrap; align-self:flex-start; }
      #v3Kit .vk-live{ background:#e6f4ea; color:#256c3a; } #v3Kit .vk-not{ background:#fdf0e1; color:#8a5a12; }`;
      document.head.appendChild(st);
      el.addEventListener('click', e=>{ const o=e.target.closest('[data-m]'); if(o){ set(o.dataset.m); return; } if(e.target.closest('.vk-b')) el.classList.toggle('open'); });
      ['pointerdown', 'wheel', 'keydown'].forEach(t=>el.addEventListener(t, e=>e.stopPropagation()));
      document.addEventListener('pointerdown', e=>{ if(!el.contains(e.target)) el.classList.remove('open'); });
      window.addEventListener('resize', ()=>place(el));
      ['v3Style', 'v3Light'].forEach(id=>{ const r=document.getElementById(id); if(r && typeof MutationObserver!=='undefined') new MutationObserver(()=>place(el)).observe(r, { attributes:true, attributeFilter:['style'] }); }); }
    const KK=K(), open=el.classList.contains('open');
    if(!KK){ el.innerHTML=`<div class="vk-b" title="SKU Creator V3's units: run npm run v3-kitchen at the Protos root"><span>V3 kitchen</span><i>▾</i></div><div class="vk-m"><div class="vk-h">No V3 bake on this Mac: run <b>npm run v3-kitchen</b> at the Protos root.</div></div>`; el.classList.toggle('open', open); place(el); return; }
    const loops=Object.entries(KK.loops), here={}; S.drawn.forEach(u=>{ here[u.loop]=(here[u.loop]||0)+1; });
    const live=loops.filter(([, l])=>l.live).map(([id])=>id).join(' and ');
    const keptBy={}; S.kept.forEach(u=>{ (keptBy[u.why]=keptBy[u.why]||[]).push(u.code); });
    el.classList.toggle('on', S.mode!=='off');
    el.innerHTML=`<div class="vk-b" title="The kitchen as SKU Creator V3 builds it: drawn only, the quote stays the design's"><span>${LABEL[S.mode]}</span><i>▾</i></div>
      <div class="vk-m"><div class="vk-h">The kitchen as SKU Creator V3 builds it, a preview drawn only: the plan, the design, the quote and every price stay the design's own.</div>
      <button class="vk-o ${S.mode==='off' ? 'on' : ''}" data-m="off">Off<small>The design's own models</small></button>
      <button class="vk-o ${S.mode==='live' ? 'on' : ''}" data-m="live">Live loops only<small>${esc(live||'none')}: the units PD has made live</small></button>
      <button class="vk-o ${S.mode==='all' ? 'on' : ''}" data-m="all">Every loop V3 has built<small>The live loops and the ones waiting for PD's review</small></button>
      <div class="vk-s">V3's loops<small>${S.mode==='off' ? 'Units of this home each would draw, once on' : 'Units of this home drawn from each'}</small>
      ${loops.map(([id, l])=>`<div class="vk-l"><span><b>${id}</b> ${esc(l.title.replace(/^Kitchen /, ''))}${here[id] ? ` · ${here[id]}` : ''}</span><em class="${l.live ? 'vk-live' : 'vk-not'}">${l.live ? 'live' : 'not live'}</em></div>`).join('')}</div>
      ${S.mode!=='off' ? `<div class="vk-s">${S.drawn.length} unit${S.drawn.length===1 ? '' : 's'} drawn from V3, ${S.kept.length} ${S.kept.length===1 ? 'keeps its own model' : 'keep their own models'}
        ${Object.entries(keptBy).map(([why, c])=>`<small>${esc([...new Set(c)].join(', '))}: ${esc(why)}</small>`).join('')}</div>
        ${sizes().length ? `<div class="vk-s">Sizes, V3's own (PD decides whether SpaceCraft plans to them)${sizes().map(t=>`<small>${esc(t)}</small>`).join('')}</div>` : ''}` : ''}
      </div>`;
    el.classList.toggle('open', open); place(el); requestAnimationFrame(()=>place(el)); }
  function set(mode){ if(!MODES.includes(mode)) return; S.mode=mode; try{ localStorage.setItem(KEY, mode); }catch(e){}
    if(window.SC3DEdit && SC3DEdit.refresh) SC3DEdit.refresh(); else if(typeof window.refresh3DIfActive==='function') window.refresh3DIfActive(); ui(); }

  // the page's own build, not this script's wrapper round it, when it is loaded again in place (a test reload)
  const _build=(window.SCV3Kitchen && SCV3Kitchen._raw && SCV3Kitchen._raw.build) || window.build3DScene;
  if(typeof _build==='function') window.build3DScene=function(){
    const r=_build.apply(this, arguments);
    if(away()) return r;
    const scene=typeof v3_scene!=='undefined' ? v3_scene : null;
    if(scene) try{ apply(scene); }catch(e){ console.warn('[v3kitchen]', e); }
    try{ ui(); }catch(e){}
    return r;
  };
  window.SCV3Kitchen={ mode:()=>S.mode, set, drawn:()=>S.drawn.slice(), kept:()=>S.kept.slice(), at, _raw:{ build:_build } };
})();
