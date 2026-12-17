/* SpaceCraft: units in layers, one standing on another (PD, 14 Dec 2026).

   PD: "The way the construction needs to happen needs to be built layer on layer so that it is enabled ... It can't be treated
   as one fixed unit ... It's basically units: layers after layers, sitting one below, before, or behind the other. That's how
   it should be. Let's work towards enabling that structure for all the TV units, which are basically composites."

   The layers a wall has so far:
   - behind: cladding on the wall (wall panels, fluted panels), a panel laid on a panel standing proud of it (js/space_composer.js
     onPanel). A unit stands in front of cladding, so cladding never takes the floor from a unit (js/editor.js freeAlong).
   - on the floor: the units standing on it (a console, a tall unit).
   - on a unit: this file. A unit stands on the unit below it: made at its own height off the floor, the top of the unit under
     it (the catalogue unit hung there, <id>-m<mm>, as a kitchen's wall row is: js/hl_catalogue.js HL_LINE_MADE), and made
     shorter so its top stays where it was, inside the heights its SKU is made in (at its least height its top rises, said).
     Standing on a unit, it no longer takes the floor, so the unit under it can run on under it (freeAlong reads the heights).
   Its own: `standsOn` (the uid of the unit under it), kept with the home (js/homes.js). Back to the floor undoes it.
*/
(function(){
  const MMF=304.8, defOf=g=>MODULES[g.getAttr('modType')]||{}, mm=ft=>Math.round(ft*MMF);
  const say=(h, ms)=>{ if(window.SCHomes && SCHomes.toast) SCHomes.toast(h, ms); };
  const esc=s=>String(s==null?'':s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const locked=()=>!!(window.SCLock && SCLock.locked()) || !!(window.SCHomes && SCHomes.locked && SCHomes.locked());
  // its height band off the floor (ft) and its span along its wall (px)
  const band=g=>{ const d=defOf(g), m=d.mountFt||0; return [m, m+(g.getAttr('hft')||d.heightFt||0)]; };
  const H=s=>s==='T'||s==='B';
  function span(g){ const r=roomOf(g), s=modSide(g), c=H(s) ? g.x()-r.x() : g.y()-r.y(), w=g.getAttr('wft')*FT; return [c-w/2, c+w/2]; }
  const clad=g=>{ const h=defOf(g).hl||{}; return h.group==='Wall panelling' || /^(wallPanel|flutedPanel)$/.test(h.role||''); };
  const short=g=>{ let t=''; try{ const r=window.SCWallDetail && SCWallDetail.rows().find(x=>x.n===g); t=r && r.tag ? r.tag+' ' : ''; }catch(_){}
    return t+String(defOf(g).n||'the unit').replace(/\s*\(.*$/, '').split(/\s+/).slice(0, 5).join(' '); };
  const byUid=u=>layer.find('.modular').find(g=>g.getAttr('uid')===u) || null;
  const ceil=g=>window.HL_JOINERY_CEIL ? HL_JOINERY_CEIL(roomOf(g)) : (typeof WALL_H==='number' ? WALL_H : 9);

  // can `up` stand on `low`: both units on one wall, side by side or over each other, neither cladding; how it would be made
  function plan(up, low){
    if(!up || !low || up===low || !up.getLayer() || !low.getLayer()) return { why:'one of them is gone' };
    if(clad(up) || clad(low)) return { why:'a wall panel is cladding on the wall: units stand in front of it, not on it' };
    if(roomOf(up)!==roomOf(low) || modSide(up)!==modSide(low)) return { why:'they are not on one wall' };
    const lb=band(low), ub=band(up), top=lb[1]; if(ub[1]<=top+0.3) return { why:`${short(up)} is no taller than ${short(low)}` };
    const keep=ub[1], r=window.SCUnitSize && SCUnitSize.range(up, 'h'), want=mm(keep-top);
    let h=want, note='';
    if(r){ if(want<r.min){ h=r.min; note=`made at its least height, ${r.min} mm, so its top rises ${r.min-want} mm`; }
      else if(want>r.max){ h=r.max; note=`made at its most, ${r.max} mm`; } }
    else if(want!==mm(ub[1]-ub[0])){ h=mm(ub[1]-ub[0]); note=`made in one height, ${h} mm, so its top rises ${h-want} mm`; }
    if(top+h/MMF>ceil(up)+0.01) return { why:`standing on ${short(low)} it would be ${mm(top)+h} mm high, past the ceiling` };
    return { ok:true, top:mm(top), h, note };
  }

  // stand `up` on `low`: made again as the unit hung at low's top, at its new height, keeping its place, finish and tag
  function standOn(up, low, opts){
    opts=opts||{}; if(locked()){ say('The quotation is locked: unlock it to change the design.', 4500); return null; }
    const p=plan(up, low); if(!p.ok){ if(!opts.quiet) say(`${esc(short(up))} can't stand on ${esc(short(low))}: ${esc(p.why)}.`, 6000); return null; }
    const src=defOf(up).src || up.getAttr('modType'); if(!window.HL_LINE_MADE || !MODULES[src]) return null;
    const id=HL_LINE_MADE(src, p.top); MODULES[id].mat=`${MODULES[src].mat||''}, standing on the unit below at ${p.top} mm`;
    const was=up.getAttr('price')||0, keep={ uid:up.getAttr('uid'), composed:up.getAttr('composed'), finishBy:up.getAttr('finishBy'), internals:up.getAttr('internals') };
    const g=moveTo(up, id, p.h); if(!g) return null;
    Object.keys(keep).forEach(k=>{ if(keep[k]!=null) g.setAttr(k, keep[k]); }); g.setAttr('standsOn', low.getAttr('uid')||null);
    redrawModule(g); repriceModule(g); after(g);
    if(!opts.quiet) say(`${esc(short(g))} now stands on ${esc(short(low))}, from ${p.top} mm${p.note ? `: ${esc(p.note)}` : ', its top where it was'}. ${esc(short(low))} can run on under it. ${(d=>`${d<0 ? '−' : '+'}₹${Math.round(Math.abs(d)).toLocaleString('en-IN')}.`)((g.getAttr('price')||0)-was)} Ctrl+Z undoes it.`, 8000);
    return g;
  }
  // back on the floor at the height it stood at with its top (inside its range), its own catalogue unit again
  function toFloor(g, opts){
    opts=opts||{}; if(!g || !g.getAttr('standsOn')) return null; if(locked()){ say('The quotation is locked: unlock it to change the design.', 4500); return null; }
    const d=defOf(g), src=d.src || g.getAttr('modType'), S=MODULES[src]; if(!S) return null;
    const top=band(g)[1], r=window.SCUnitSize && SCUnitSize.range(g, 'h'); let h=mm(top-(S.mountFt||0));
    if(r) h=Math.max(r.min, Math.min(r.max, h)); else h=mm(S.heightFt||0);
    // the floor it needs: nothing else there now (the unit it stood on may run under it)
    const [a, b]=span(g), clash=layer.find('.modular').find(u=>u!==g && roomOf(u)===roomOf(g) && modSide(u)===modSide(g) && !clad(u) && band(u)[0]<(S.mountFt||0)+h/MMF-0.05 && band(u)[1]>(S.mountFt||0)+0.05 && (()=>{ const [p, q]=span(u); return p<b-1 && q>a+1; })());
    if(clash){ say(`${esc(short(g))} can't go back on the floor: ${esc(short(clash))} is under it. Move or narrow that first.`, 6000); return null; }
    const keep={ uid:g.getAttr('uid'), composed:g.getAttr('composed'), finishBy:g.getAttr('finishBy'), internals:g.getAttr('internals') };
    const n=moveTo(g, src, h); if(!n) return null; Object.keys(keep).forEach(k=>{ if(keep[k]!=null) n.setAttr(k, keep[k]); }); n.setAttr('standsOn', null);
    redrawModule(n); repriceModule(n); after(n); if(!opts.quiet) say(`${esc(short(n))} stands on the floor again, ${h} mm high. Ctrl+Z undoes it.`, 6000); return n;
  }
  function moveTo(g, id, hMm){
    if(!window.SCUnitSize || !SCUnitSize.remake) return null;
    const [n]=SCUnitSize.remake(g, id, 1); if(!n) return null; n.setAttr('hft', hMm/MMF); g.destroy(); return n; }
  function after(g){ if(typeof updateSummary==='function') updateSummary(); layer.batchDraw(); if(typeof selectNode==='function') try{ selectNode(g); }catch(e){}
    if(typeof refresh3DIfActive==='function') refresh3DIfActive(); if(window.SCHomes && SCHomes.changed) SCHomes.changed(); }

  // a drag held by a unit that could stand on the one dragged: the offer, as a button in the message
  function offerHtml(up, low){ const p=plan(up, low); if(!p.ok) return '';
    return ` <button class="sc-stack-go" onclick="SCStack.go('${esc(up.getAttr('uid'))}','${esc(low.getAttr('uid'))}')">Stand ${esc(short(up))} on it</button>${p.note ? ` (${esc(p.note)})` : ''}`; }
  function go(u, l){ const up=byUid(u), low=byUid(l); if(up && low) standOn(up, low); }
  // what stands on g (to follow it, a later loop), and what g stands on
  const on=g=>layer.find('.modular').filter(u=>u.getAttr('standsOn') && u.getAttr('standsOn')===g.getAttr('uid'));
  const under=g=>g.getAttr('standsOn') ? byUid(g.getAttr('standsOn')) : null;

  window.SCStack={ plan, standOn, toFloor, offerHtml, go, on, under, band };
})();
