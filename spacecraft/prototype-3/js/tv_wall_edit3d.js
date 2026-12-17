/* ===================== SpaceCraft Canvas: the TV wall edited on the 3D canvas itself =====================
   PD, 14 Dec 2026: "the TV unit feature is still this manual piece. I think we just discussed that this needs to be
   something that is editable on the 3D canvas itself."
   - A TV wall laid from the builder (currentParams.tvWallBuilder, js/tv_wall_home.js) is drawn in 3D as its parts
     (js/tv_wall_3d.js marks each: the panel, the panel on the panel, the flanks, the storage, the shelf over the TV, the
     console). A click on one in the 3D view or the walk picks it, and the 3D card carries that part's edits only: the
     builder's own fields for it (TVW.EDITS), never the whole form.
   - A change is checked at once by the builder's rulebook (TVW.edit, TVW.check). One that breaks a must is not laid: the
     card says which rule and why, and the last good wall stays. Otherwise the wall is laid again a moment later
     (translated by the backend, priced, the console in V3's bays), and the same part is picked again on the new wall.
   - "Every part" opens the full form (Edit this TV wall) for anything the part's card doesn't carry. Ctrl+Z undoes a lay.
   PD, 14 Dec 2026 (the second loop): "it's still like a form that I'm getting to execute ... I should be able to just take
   the and edit it directly here in the 3D ... Or the drawers". So the part is edited on itself:
   - the picked part is outlined in 3D with handles on the edges it takes (the builder's own, TVW_DRAG.parts) and one in
     its middle to move it; a drag redraws the wall live in 3D, snaps to 10 mm, stops at the last size every must holds
     (saying which rule stopped it), and on letting go the wall is laid again, priced
   - the console carries a chip on each front: click it and pick the front (drawers, flap-down, lift-up, open, cane,
     fluted, inset, plain) on the unit itself; the two ends change together, as the builder makes them
   - the card is only the part, its size, its finish as swatches and the rest folded under More settings
   SCTvEdit3D.covers(node)  .html(node)  .pick(obj)  (js/edit3d.js calls these)
   On this Mac only, as the builder is: never in the deployed build. */
(function(){
  if(window.SC_DEPLOY) return;
  const T=()=>window.TVW, H=()=>window.SCTvWallHome;
  const esc=s=>String(s==null ? '' : s).replace(/[&<>"']/g, c=>({ '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;' }[c]));
  const toast=(h, ms)=>{ if(window.SCHomes && SCHomes.toast) SCHomes.toast(h, ms); };
  const getP=(o, p)=>p.split('.').reduce((a, k)=>a==null ? a : a[k], o);
  // the part drawn in 3D (tv_wall_3d.js userData.tvPart) and the builder's edits that make it
  const GROUP=k=>k==='panel' || k==='shelf' ? 'panel' : k==='overlay' ? 'overlay' : /^flank/.test(k) ? 'flanks' : k==='console' ? 'console' : /^storage|^ledge/.test(k) ? 'shelves' : null;
  const kept=()=>{ try{ const k=typeof currentParams!=='undefined' && currentParams && currentParams.tvWallBuilder; return k && k.fittedSpec ? k : null; }catch(e){ return null; } };
  let at=null;          // { part, group, units }: the part picked in 3D
  let draft=null, base=null, broken=[], busy=false, timer=null, said='';

  // a click's object: is it a part of the laid TV wall? (called before the unit is chosen)
  function pick(obj){
    at=null; if(!kept() || !T()) return null;
    for(let o=obj; o; o=o.parent) if(o.userData && o.userData.tvPart){ const g=GROUP(o.userData.tvPart); if(!g) return null;
      at={ part:o.userData.tvPart, group:g, units:o.userData.tvUnits||[] }; break; }
    return at;
  }
  const covers=n=>!!(at && n && at.units.includes(n) && kept() && T() && T().EDITS[at.group]);
  // the builder's own rule for whether a field shows on this wall (as js/tv_wall_home.js shows it)
  const shows=(spec, p)=>{ const f=T().FIELD[p]; if(!f) return false; const st=f.layer, L=st.path ? getP(spec, st.path.join('.')) : spec[st.key];
    if(st.needs && !st.needs(spec)) return false; if(!L) return false; if(st.kind && L[st.kind]==='none' && f.k!==st.kind) return false; return !f.when || !!f.when(L); };
  function control(p){ const f=T().FIELD[p], v=getP(draft, p), M=T().MATERIALS;
    const st='font:12px Lato,Arial;max-width:150px';
    const input=f.t==='choice' ? `<select data-tvp="${p}" style="${st}">${f.opts.map(([x, n])=>`<option value="${esc(x)}" ${String(x)===String(v) ? 'selected' : ''}>${esc(n)}</option>`).join('')}</select>`
      : f.t==='num' ? `<span><input type="number" data-tvp="${p}" value="${esc(v)}" min="${f.min}" step="${f.step}" style="width:70px;${st}"> mm</span>`
      : `<select data-tvp="${p}" style="${st}">${f.none ? `<option value="" ${!v ? 'selected' : ''}>${esc(f.none)}</option>` : ''}${Object.keys(M).map(k=>`<option value="${k}" ${k===v ? 'selected' : ''}>${esc(M[k].n)}</option>`).join('')}</select>`;
    return `<label style="display:flex;justify-content:space-between;align-items:center;gap:8px;padding:3px 0;font-size:12px"><span>${esc(f.label)}</span>${input}</label>`; }
  const MATP={ panel:'panel.material', overlay:'overlay.material', flanks:'flanks.material', console:'console.material', shelves:'storage.material' };
  const SW=['walnut', 'oak', 'teak', 'cream', 'ivory', 'beige', 'taupe', 'sage', 'mint', 'terra', 'charcoal', 'marble'];
  let more=false;
  function html(n){
    const k=kept(); if(!covers(n)) return '';
    if(!draft || base!==k.at){ draft=T().clean(k.fittedSpec); base=k.at; broken=[]; }
    const E=T().EDITS[at.group], ps=E.paths.filter(p=>shows(draft, p)), mp=at.part==='ledge' ? 'ledge.material' : MATP[at.group], mv=mp && getP(draft, mp);
    const sw=mp && shows(draft, mp) ? `<div class="e3-sw">${SW.filter(m=>T().MATERIALS[m]).map(m=>`<button type="button" data-tvmat="${mp}" data-v="${m}" class="${m===mv ? 'on' : ''}" title="${esc(T().MATERIALS[m].n)}" style="background:${T().colour(m)}"></button>`).join('')}</div>` : '';
    return `<div class="e3-h"><span><b>TV wall: ${esc(E.title.toLowerCase())}</b><small>${at.part==='console' ? 'Drag its handles; click a front on the unit to change it' : 'Drag its handles on the wall to size or move it'}. Laid again, priced, when you let go</small></span><button class="e3-x" data-e3="close" title="Let go (Esc)">×</button></div>
      ${sw}
      ${broken.length ? `<div class="e3-note" style="color:#b5551b">Laid as you set it. For a look: ${broken.map(r=>esc(r.text)+(r.why ? ': '+esc(r.why) : '')).join('; ')}</div>` : ''}
      ${busy ? `<div class="e3-note">Laying the wall again…</div>` : said ? `<div class="e3-note">${said}</div>` : ''}
      ${more ? `<div data-tv3d style="padding:6px 11px 4px;max-height:220px;overflow:auto">${ps.map(control).join('')}</div>` : ''}
      <div class="e3-a"><button type="button" data-tvmore>${more ? 'Fewer settings' : 'More settings'}</button><button type="button" data-tv3dall>Every part…</button></div>`;
  }
  const reshow=()=>{ if(window.SC3DEdit) try{ SC3DEdit.show(); }catch(e){} };
  // after a lay the units are new: pick the same part on the new wall
  // (the 3D is rebuilt a moment after the lay: wait up to 6 s for the part drawn on units that are on the plan)
  function repick(tries){ tries=tries||0;
    const sc=typeof v3_scene!=='undefined' ? v3_scene : null;   /* a top-level let, not on window */ if(!sc || !at) return; let P=null; sc.traverse(o=>{ if(!P && o.userData && o.userData.tvPart===at.part && o.userData.node && o.userData.node.getLayer()) P=o; });
    if(!P && tries<20){ setTimeout(()=>repick(tries+1), 300); return; }
    if(!P){ at=null; reshow(); return; }
    at.units=P.userData.tvUnits||[P.userData.node]; if(typeof selectNode==='function') selectNode(P.userData.node); reshow();
  }
  async function lay(){
    const k=kept(); if(!k || !draft || busy) return; const from=T().clean(k.fittedSpec), ch=T().describe(from, draft).map(x=>x.text); if(!ch.length) return;
    busy=true; said=''; reshow();
    const wall={ name:`${k.base || k.name}, edited`, base:k.base || k.name, edits:(k.edits||[]).concat(ch), spec:draft, byHand:true };   // a person's edit: laid as set, nothing taken off to fit
    try{ const t=await H().translate(wall); if(t.error) throw new Error(t.error);
      const go=async()=>{ const r=H().layTranslated(wall, t, { by:'3d' }); if(!r.error) await r.bays; return r; };   // laid and its bays built: one undo step
      const r=window.SCUnitTools && SCUnitTools.hold ? await SCUnitTools.hold(go) : await go(); if(r.error) throw new Error(r.error);
      if(typeof autosave==='function') try{ autosave(); }catch(e){}
      said=`Laid: ${esc(ch.join('; '))}`+(r.notes && r.notes.length ? `<details style="margin-top:3px"><summary style="cursor:pointer">${r.notes.length} laid not quite as drawn</summary>${r.notes.map(x=>`<div>· ${esc(x)}</div>`).join('')}</details>` : '');   // folded, so the card stays small beside the part
      draft=null; busy=false; unpreview(); if(typeof refresh3DIfActive==='function') try{ refresh3DIfActive(); }catch(e){} setTimeout(repick, 300);
    }catch(e){ busy=false; said=''; toast(`TV wall not laid: ${esc(e.message||e)}`, 7000); draft=null; unpreview(); reshow(); }
  }
  document.addEventListener('change', e=>{ const el=e.target.closest && e.target.closest('[data-tvp]'); if(!el || !draft) return;
    const r=T().edit(draft, [{ path:el.dataset.tvp, value:el.value }]);
    if(r.refused.length){ toast(esc(r.refused.join('; ')), 5000); reshow(); return; }
    // a must that held on the wall as laid and breaks with this change: refused, said, the wall left as it was
    const was=new Set(T().check(draft).filter(x=>!x.ok && x.level==='must').map(x=>x.text));
    const now=T().check(r.spec).filter(x=>!x.ok && x.level==='must' && !was.has(x.text));
    // laid as the person set it (PD, 15 Dec 2026: "Just let me freely edit something, and do not apply additional validation
    // from your perspective. Only what I tell you as a validation"): the rulebook's checks are said, never a stop
    broken=now; draft=r.spec; clearTimeout(timer); timer=setTimeout(lay, 350); });
  // a change made on the part (a swatch, a front, a drag): the musts that held must still hold, then it is laid
  function apply(spec){
    const was=new Set(T().check(draft).filter(x=>!x.ok && x.level==='must').map(x=>x.text));
    const now=T().check(spec).filter(x=>!x.ok && x.level==='must' && !was.has(x.text));
    broken=now; draft=spec; preview(spec); clearTimeout(timer); timer=setTimeout(lay, 150); return true; }
  document.addEventListener('click', e=>{ if(!e.target.closest) return;
    if(e.target.closest('[data-tv3dall]')){ if(H() && H().edit) H().edit(); return; }
    if(e.target.closest('[data-tvmore]')){ more=!more; reshow(); return; }
    const m=e.target.closest('[data-tvmat]'); if(m && draft && !busy){ const r=T().edit(draft, [{ path:m.dataset.tvmat, value:m.dataset.v }]); if(!r.refused.length) apply(r.spec); } });

  /* ---------------- on the part itself, in 3D ---------------- */
  const SC=()=>typeof v3_scene!=='undefined' ? v3_scene : null, CAM=()=>typeof v3_cam!=='undefined' ? v3_cam : null, BOX=()=>typeof v3_container!=='undefined' ? v3_container : null;
  const wallG=()=>{ const sc=SC(); return sc ? sc.children.find(o=>o.isGroup && o.userData && o.userData.tvPreset) : null; };
  let prev=null, ov=null, dragS=null, note='', raf=0;
  // the wall drawn from a spec in place of the laid one, while it is dragged and until it is laid
  // PD, 14 Dec 2026: "the moment I place the cursor on, trying to pull the left-side unit ... it just automatically becomes a
  // mirror image for some reason and covers the entire width. The moment I leave it, it goes back to the shape." The laid wall
  // draws each part where the catalogue unit that makes it stands and at its size (js/tv_wall_3d.js pieces: the console's
  // 2,500 drawn on its 2,100 of units, the parts in the units' order along the wall). The preview and the handles take each
  // part's placing from the laid wall, so a drag moves the part as it is seen, never the builder's own drawing of the design.
  const PARTK=/^(panel|overlay|shelf|ledge|console|flank|storage)/;
  function laidMaps(){ const G=wallG(), m={}; if(G) G.children.forEach(P=>{ const k=P.userData && P.userData.tvPart; if(k) m[k]={ sx:P.scale.x, px:P.position.x, sy:P.scale.y, py:P.position.y }; }); return m; }
  const mapBox=(b, M)=>{ if(!M) return b; const xs=[M.px+b.x0*M.sx, M.px+b.x1*M.sx].sort((m, n)=>m-n), ys=[M.py+b.y0*M.sy, M.py+b.y1*M.sy].sort((m, n)=>m-n); return { x0:xs[0], x1:xs[1], y0:ys[0], y1:ys[1] }; };
  function preview(spec){ const G=wallG(), sc=SC(); if(!G || !sc || !window.SCTvWall3D) return;
    if(prev){ sc.remove(prev); prev.traverse(o=>{ if(o.geometry) o.geometry.dispose(); }); }
    const M=(dragS && dragS.maps) || laidMaps();
    prev=SCTvWall3D.draw(spec); prev.position.copy(G.position); prev.rotation.copy(G.rotation); prev.userData.tvPreview=true;
    // each part in its own group, placed as the laid wall places it; a part no unit makes now is not drawn (as laid)
    const groups={}, laid=Object.keys(M).length>0; prev.children.slice().forEach(o=>{ const k=o.userData && o.userData.part; if(!laid || !k || !PARTK.test(k)) return; prev.remove(o); if(!M[k]){ o.traverse(x=>{ if(x.geometry) x.geometry.dispose(); }); return; } (groups[k]=groups[k]||new THREE.Group()).add(o); });
    Object.keys(groups).forEach(k=>{ const P=groups[k], m=M[k]; P.scale.x=m.sx; P.position.x=m.px; P.scale.y=m.sy; P.position.y=m.py; prev.add(P); });
    sc.add(prev); G.visible=false; }
  function unpreview(){ const sc=SC(), G=wallG(); if(prev && sc) sc.remove(prev); prev=null; if(G) G.visible=true; }
  // the builder's part this 3D part is (TVW_DRAG.parts ids)
  function dragId(spec){ const g=T().geo(spec), k=at.part, i=+(k.match(/\d+$/)||[0])[0];
    if(k==='panel' || k==='shelf') return 'panel'; if(k==='overlay' || k==='ledge' || k==='console') return k;
    if(/^storage/.test(k) && g.storage[i]) return 'storage-'+g.storage[i].sd; if(/^flank/.test(k) && g.flanks[i]) return 'flank-'+g.flanks[i].sd; return null; }
  // the part's box in the wall's own frame (mm along the wall, mm up, its face out): as drawn now
  function boxNow(spec, id){ const G=wallG(); if(!G) return null; G.updateMatrixWorld(true);
    let P=null; if(!prev) G.traverse(o=>{ if(!P && o.userData && o.userData.tvPart===at.part) P=o; });
    const p=window.TVW_DRAG && TVW_DRAG.parts(spec).find(x=>x.id===id); if(!p) return null; const b=Object.assign({}, p.box);
    let zf=(id==='console' ? (+spec.console.d||400) : 60)+5;
    // the part as drawn now: the builder's box, moved and stretched as js/tv_wall_3d.js placed its group on its units (in mm)
    if(P && P!==G && P.parent===G){ const X=x=>P.position.x+x*P.scale.x, Y=y=>P.position.y+y*P.scale.y; [b.x0, b.x1]=[X(b.x0), X(b.x1)].sort((m, n)=>m-n); [b.y0, b.y1]=[Y(b.y0), Y(b.y1)].sort((m, n)=>m-n); }
    return { p, b, zf }; }
  const scr=(G, x, y, z)=>{ const cam=CAM(), box=BOX(); if(!cam || !box) return null; const v=G.localToWorld(new THREE.Vector3(x, y, z)).project(cam); if(v.z>1) return null;
    return { x:(v.x+1)/2*box.clientWidth, y:(1-v.y)/2*box.clientHeight }; };
  const CUR={ l:'ew-resize', r:'ew-resize', t:'ns-resize', b:'ns-resize', '':'move' };
  const SHORT={ plain:'Plain', drawers:'Drawers', flapdown:'Flap-down', liftup:'Lift-up', cane:'Cane', flutes:'Fluted', inset:'Inset', open:'Open' };
  let chipOpen=-1;
  function overlay(){
    const box=BOX(); if(!box) return null;
    if(!ov || !box.contains(ov)){ ov=document.createElement('div'); ov.id='tv3dOv'; ov.style.cssText='position:absolute;inset:0;pointer-events:none;z-index:5';
      ov.innerHTML='<svg style="position:absolute;inset:0;width:100%;height:100%;overflow:visible"><polygon fill="rgba(40,65,128,.07)" stroke="#284180" stroke-width="2" stroke-dasharray="7 4"/></svg><div class="lab" style="position:absolute;transform:translate(-50%,-100%);background:#284180;color:#fff;font:700 12px Lato,Arial;padding:4px 9px;border-radius:7px;white-space:nowrap"></div>';
      ['click', 'dblclick', 'mousedown', 'mouseup'].forEach(ev=>ov.addEventListener(ev, e=>e.stopPropagation()));   // a handle or chip is not a pick in the 3D under it
      box.appendChild(ov); }
    return ov; }
  function frame(){
    raf=requestAnimationFrame(frame);
    const G=wallG(), n=typeof selected!=='undefined' ? selected : null, on=!!(G && at && T() && window.TVW_DRAG && (covers(n) || dragS) && BOX() && BOX().offsetParent);
    const o=on ? overlay() : ov; if(!o) return; o.style.display=on ? '' : 'none'; if(!on) return;
    const spec=dragS ? dragS.now : (draft || T().clean(kept().fittedSpec)), id=dragId(spec); if(!id){ o.style.display='none'; return; }
    const B=dragS || prev ? (()=>{ const p=TVW_DRAG.parts(spec).find(x=>x.id===id); return p ? { p, b:mapBox(p.box, ((dragS && dragS.maps) || laidMaps())[at.part]), zf:(dragS && dragS.zf) || 65 } : null; })() : boxNow(spec, id); if(!B) return;
    const { p, b, zf }=B, Gd=prev || G; Gd.updateMatrixWorld(true);
    const c=[[b.x0, b.y0], [b.x1, b.y0], [b.x1, b.y1], [b.x0, b.y1]].map(([x, y])=>scr(Gd, x, y, zf)); if(c.some(q=>!q)){ o.style.display='none'; return; }
    o.querySelector('polygon').setAttribute('points', c.map(q=>q.x+','+q.y).join(' '));
    const mid=(a, d)=>({ x:(a.x+d.x)/2, y:(a.y+d.y)/2 }), at2={ l:mid(c[0], c[3]), r:mid(c[1], c[2]), t:mid(c[2], c[3]), b:mid(c[0], c[1]), '':mid(c[0], c[2]) };
    // in the one-wall view a drag sizes and moves the unit that makes the part (js/face3d.js), as it stands: no design handles there
    const want=window.SCWallView && SCWallView.active() ? [] : [...p.edges.split(''), ''];
    o.querySelectorAll('.h').forEach(h=>{ if(!want.includes(h.dataset.e)) h.remove(); });
    want.forEach(e=>{ let h=o.querySelector(`.h[data-e="${e}"]`);
      if(!h){ h=document.createElement('div'); h.className='h'; h.dataset.e=e; h.title=e ? 'Drag to size it' : 'Drag to move it';
        h.style.cssText=`position:absolute;pointer-events:auto;cursor:${CUR[e]};background:#fff;border:2.5px solid #284180;box-shadow:0 1px 4px rgba(0,0,0,.25);transform:translate(-50%,-50%);touch-action:none;`+(e==='' ? 'width:22px;height:22px;border-radius:50%' : /[lr]/.test(e) ? 'width:10px;height:34px;border-radius:4px' : 'width:34px;height:10px;border-radius:4px');
        if(!e) h.innerHTML='<svg viewBox="0 0 16 16" width="14" height="14" style="display:block;margin:1.5px auto"><path d="M8 1l2 2.5H8.8v3.7h3.7V6L15 8l-2.5 2V8.8H8.8v3.7H10L8 15l-2-2.5h1.2V8.8H3.5V10L1 8l2.5-2v1.2h3.7V3.5H6z" fill="#284180"/></svg>';
        h.addEventListener('pointerdown', down); o.appendChild(h); }
      h.style.left=at2[e].x+'px'; h.style.top=at2[e].y+'px'; h.style.display=busy && !dragS ? 'none' : ''; });
    const lab=o.querySelector('.lab'); const top=c[2].y<c[3].y ? c[2] : c[3];
    lab.style.left=(c[2].x+c[3].x)/2+'px'; lab.style.top=Math.max(18, Math.min(c[2].y, c[3].y)-10)+'px';
    lab.innerHTML=`${esc(p.name)}: ${esc(p.label(b))}${busy && !dragS ? ' · laying…' : ''}${note ? `<div style="color:#FFC766;font-weight:400">For a look: ${esc(note)}</div>` : ''}`;
    // the console's fronts: a chip on each, the front picked on the unit
    o.querySelectorAll('.fc,.fm').forEach(x=>{ if(id!=='console' || dragS || busy) x.remove(); });
    if(id==='console' && !dragS && !busy){ const C=spec.console, nf=T().fronts(C), w=(b.x1-b.x0)/nf, cy=b.y0+(b.y1-b.y0)*0.5;
      for(let i=0;i<nf;i++){ const q=scr(Gd, b.x0+w*(i+0.5), cy, zf); if(!q) continue; let f=o.querySelector(`.fc[data-i="${i}"]`), k=T().frontAt(C, i, nf)||'plain';
        if(!f){ f=document.createElement('button'); f.type='button'; f.className='fc'; f.dataset.i=i; f.style.cssText='position:absolute;pointer-events:auto;transform:translate(-50%,-50%);background:rgba(255,255,255,.93);border:1.5px solid #284180;border-radius:100px;padding:2px 8px;font:700 11px Lato,Arial;color:#284180;cursor:pointer;white-space:nowrap';
          f.title='Change this front'; f.addEventListener('pointerdown', e=>{ e.stopPropagation(); e.preventDefault(); chipOpen=chipOpen===i ? -1 : i; o.querySelectorAll('.fm').forEach(x=>x.remove()); }); o.appendChild(f); }
        f.textContent=SHORT[k]||k; f.style.left=q.x+'px'; f.style.top=q.y+'px';
        if(chipOpen===i){ let m=o.querySelector('.fm');
          if(!m){ m=document.createElement('div'); m.className='fm'; m.style.cssText='position:absolute;pointer-events:auto;transform:translate(-50%,-100%);background:#fff;border:1px solid #dfe3eb;border-radius:10px;box-shadow:0 10px 26px -10px rgba(0,0,0,.4);padding:5px;display:flex;flex-wrap:wrap;gap:4px;width:250px';
            const ends=C.front==='mixed' || nf>=3 ? (i===0 || i===nf-1) : false;
            m.innerHTML=`<div style="width:100%;font:700 11px Lato,Arial;color:#646363;padding:2px 4px">${ends ? 'Both ends' : i===Math.floor(nf/2) ? 'The middle front' : 'The fronts between'}</div>`+Object.keys(SHORT).map(x=>`<button type="button" data-front="${x}" style="border:1px solid ${x===k ? '#284180' : '#dfe3eb'};background:${x===k ? '#284180' : '#fff'};color:${x===k ? '#fff' : '#284180'};border-radius:7px;padding:4px 8px;font:700 11.5px Lato,Arial;cursor:pointer">${SHORT[x]}</button>`).join('');
            m.addEventListener('pointerdown', e=>{ e.stopPropagation(); const bt=e.target.closest('[data-front]'); if(!bt) return; e.preventDefault(); setFront(i, nf, bt.dataset.front); chipOpen=-1; m.remove(); });
            o.appendChild(m); }
          m.style.left=q.x+'px'; m.style.top=(q.y-16)+'px'; } } }
  }
  // one front changed: a console of one kind becomes mixed (its ends, the fronts between and its middle, 3, 5 or 7 of them)
  function setFront(i, nf, kind){ if(!draft || busy) return; const s=T().clone(draft), c=s.console;
    if(c.front!=='mixed'){ const n=[3, 5, 7].reduce((a, x)=>Math.abs(x-nf)<Math.abs(a-nf) ? x : a, 5), was=k=>T().frontAt(c, k, nf)||'plain';
      Object.assign(c, { endFront:was(0), innerFront:was(1), midFront:was(Math.floor(nf/2)), sections:n, front:'mixed' }); i=Math.round(i*(n-1)/Math.max(1, nf-1)); nf=n; }
    const f=i===0 || i===nf-1 ? 'endFront' : i===Math.floor(nf/2) ? 'midFront' : 'innerFront'; c[f]=kind; apply(s); }
  // a drag on a handle: the builder's own drag (TVW_DRAG), in wall mm from the screen
  function down(e){
    if(busy || !draft && !kept()) return; e.stopPropagation(); e.preventDefault();
    if(!draft) draft=T().clean(kept().fittedSpec);
    const id=dragId(draft), B=boxNow(draft, id), G=wallG(); if(!B || !G) return;
    const cx=(B.b.x0+B.b.x1)/2, cy=(B.b.y0+B.b.y1)/2, o0=scr(G, cx, cy, B.zf), ox=scr(G, cx+1000, cy, B.zf), oy=scr(G, cx, cy+1000, B.zf); if(!o0 || !ox || !oy) return;
    const ex={ x:ox.x-o0.x, y:ox.y-o0.y }, ey={ x:oy.x-o0.x, y:oy.y-o0.y }, det=ex.x*ey.y-ex.y*ey.x; if(Math.abs(det)<1e-6) return;
    const maps=laidMaps(), M=maps[at.part]||{ sx:1, sy:1 };
    dragS={ e:e.currentTarget.dataset.e, x:e.clientX, y:e.clientY, ex, ey, det, id, zf:B.zf, maps, ksx:Math.abs(M.sx)||1, ksy:Math.abs(M.sy)||1, start:T().clone(draft), now:draft, pre:new Set(T().check(draft).filter(r=>!r.ok && r.level==='must').map(r=>r.id)), moved:false };
    window.addEventListener('pointermove', move, true); window.addEventListener('pointerup', up, true); }
  function move(e){ if(!dragS) return; e.stopPropagation();
    const dx=e.clientX-dragS.x, dy=e.clientY-dragS.y; if(!dragS.moved && Math.hypot(dx, dy)<3) return;
    const a=(dx*dragS.ey.y-dy*dragS.ey.x)/dragS.det*1000/dragS.ksx, b=(dragS.ex.x*dy-dragS.ex.y*dx)/dragS.det*1000/dragS.ksy;   // the screen move in mm along the wall and up, in the design's mm (a part drawn on its units at another size moves with the cursor)
    const p0=TVW_DRAG.parts(dragS.start).find(x=>x.id===dragS.id); if(!p0) return;
    const make=f=>{ const s=T().clone(dragS.start); p0.drag(s, dragS.e, a*f, b*f); return s; };
    const ok=s=>[...new Set(T().check(s).filter(r=>!r.ok && r.level==='must').map(r=>r.id))].every(id=>dragS.pre.has(id));
    // the drag goes where the hand goes (PD, 15 Dec 2026: free editing); a rule it now breaks is only said
    const s=make(1); note='';
    if(!ok(s)){ const bad=T().check(s).find(r=>!r.ok && r.level==='must' && !dragS.pre.has(r.id)); note=bad ? bad.text : ''; }
    dragS.moved=true; dragS.now=s; preview(s); }
  function up(e){ window.removeEventListener('pointermove', move, true); window.removeEventListener('pointerup', up, true); if(!dragS) return;
    const d=dragS; dragS=null; if(e) e.stopPropagation();
    if(!d.moved || !T().describe(d.start, d.now).length){ unpreview(); return; }
    broken=d.now ? T().check(d.now).filter(x=>!x.ok && x.level==='must' && !d.pre.has(x.id)) : []; draft=d.now; clearTimeout(timer); lay(); if(note){ const n=note; setTimeout(()=>{ if(note===n) note=''; }, 3000); } }
  raf=requestAnimationFrame(frame);

  window.SCTvEdit3D={ pick, covers, html, part:()=>at };
})();
