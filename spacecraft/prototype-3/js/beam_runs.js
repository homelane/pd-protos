/* ===================== SpaceCraft Canvas: a beam is one straight run over the home, not a room's =====================
   PD, 15 Dec 2026: "The ability to transcend rooms is still not coming through for the beams. I'm trying to go from the
   bedroom, through the passage ... covering the entire end-to-end of the passage ... That would typically be one beam."
   A beam is built before the walls, so it is a line over the plan: { id, v (runs up and down the plan), c (its centre line),
   a, b (its two ends), w (its width), drop }, in mm on the plan. It is kept as a piece in every room it passes over, each
   with a copy of the run (js/structure.js keeps pieces by room: the units there re-fit round it, 3D draws it, the plan
   saves it). Changing the run cuts it again into the rooms it now crosses.
   - Every beam is a run: one drawn by hand or estimated is made one when it is set; beams that meet end to end on the
     same line (across a wall, up to 300 mm apart) are one run.
   - Each end rests on a column: one is added where an end has none (marked with that end, moved with it, taken out with
     the beam).
   - Picked: its two ends drag along its line anywhere over the plan, through rooms and walls; the beam itself drags
     sideways; Delete or Remove takes the whole run out; its drop is on the card.
   SCBeamRun.join()  .remove(id)  .shift(id, mm)  .edit(id, key, v)  .runs() */
(function(){
  if(!window.SCStructure) return;
  const S=SCStructure, R0=Math.round, MMp=p=>p/FT*304.8, PXm=m=>m/304.8*FT;
  const H=s=>s==='T' || s==='B';
  const rooms=()=>layer.find('.room').filter(r=>r.getLayer());
  const rid=()=>'bm-'+Math.random().toString(36).slice(2, 8);
  let busy=false;

  // a beam piece as a run, from where it lies on the plan (its long side is its line)
  function runOf(room, p){
    const r=S.rect(room, p), v=r.h>=r.w;
    return { id:rid(), v, c:R0(MMp(v ? r.x+r.w/2 : r.y+r.h/2)), a:R0(MMp(v ? r.y : r.x)), b:R0(MMp(v ? r.y+r.h : r.x+r.w)), w:R0(MMp(v ? r.w : r.h)), drop:p.drop||300, from:p.from||'hand' };
  }
  // the run cut into the rooms it passes over
  function split(run){
    const out=[], c=PXm(run.c), a=PXm(run.a), b=PXm(run.b), e=0.5;
    rooms().forEach(room=>{ const x=room.x(), y=room.y(), w=room.width(), h=room.height();
      const inC=run.v ? c>x+e && c<x+w-e : c>y+e && c<y+h-e; if(!inC) return;
      const o0=Math.max(a, run.v ? y : x), o1=Math.min(b, run.v ? y+h : x+w); if(o1-o0<PXm(50)) return;
      const along=run.v ? MMp(c-x) : MMp(c-y), Lw=MMp(run.v ? w : h);
      const off=Math.max(0, Math.min(R0(Lw-run.w), R0(along-run.w/2)));
      out.push({ room, piece:{ id:run.id+'-'+out.length, kind:'beam', side:run.v ? 'T' : 'L', off, len:R0(run.w), inset:R0(MMp(o0-(run.v ? y : x))), depth:R0(MMp(o1-o0)), drop:run.drop, from:run.from, run:Object.assign({}, run) } }); });
    return out;
  }
  // the frame is joined up (PD, 15 Dec 2026: "beams and columns are ... the structure around which the house is built ...
  // there should be a connectedness between beams and columns"): each end of a beam rests on a column. Where none stands
  // within 600 mm of an end, one is added there (300 x 300), on the wall if the end is within 300 mm of one, else free in
  // the room. A column added for an end is marked with it and moves when that end is dragged; any other column is left.
  function colsAt(){ const out=[]; rooms().forEach(r=>S.list(r).forEach(p=>{ if(p.kind!=='column') return; const q=S.rect(r, p); out.push({ r, p, x:MMp(q.x+q.w/2), y:MMp(q.y+q.h/2) }); })); return out; }
  function endColumns(run){
    const tag=e=>run.id+':'+e, pts=[['a', run.a], ['b', run.b]].map(([e, v])=>({ e, x:run.v ? run.c : v, y:run.v ? v : run.c }));
    // the old end columns of this run out first, unless still at its end
    rooms().forEach(r=>{ const L=S.list(r), keep=L.filter(p=>{ if(!p.endOf || !p.endOf.startsWith(run.id+':')) return true; const pt=pts.find(q=>tag(q.e)===p.endOf), q=S.rect(r, p);
        return pt && Math.hypot(MMp(q.x+q.w/2)-pt.x, MMp(q.y+q.h/2)-pt.y)<200; }); if(keep.length!==L.length) S.set(r, keep, true); });
    const have=colsAt();
    pts.forEach(pt=>{ if(have.some(c=>Math.hypot(c.x-pt.x, c.y-pt.y)<600)) return;
      const X=PXm(pt.x), Y=PXm(pt.y), e=PXm(1), room=rooms().filter(r=>X>=r.x()-e && X<=r.x()+r.width()+e && Y>=r.y()-e && Y<=r.y()+r.height()+e).sort((p, q)=>q.width()*q.height()-p.width()*p.height())[0]; if(!room) return;
      const dx=MMp(X-room.x()), dy=MMp(Y-room.y()), W=MMp(room.width()), Hh=MMp(room.height()), C=300;
      const d={ T:dy, B:Hh-dy, L:dx, R:W-dx }, side=Object.keys(d).sort((p, q)=>d[p]-d[q])[0], along=H(side) ? dx : dy, Lw=H(side) ? W : Hh;
      const col={ id:'st-'+Math.random().toString(36).slice(2, 8), kind:'column', side, off:Math.max(0, Math.min(R0(Lw-C), R0(along-C/2))), len:C, depth:C, from:run.from, endOf:tag(pt.e) };
      if(d[side]>300) col.inset=R0(d[side]-C/2);                                          // free in the room
      S.set(room, S.list(room).concat([col]), true); });
  }
  // lay a run (replacing what it was): each room it leaves or enters set again
  function lay(run, quiet){
    busy=true; const notes=[];
    try{ const parts=split(run), touch=new Set(parts.map(x=>x.room));
      rooms().forEach(r=>{ if(S.list(r).some(p=>p.run && p.run.id===run.id)) touch.add(r); });
      touch.forEach(r=>{ const L=S.list(r).filter(p=>!(p.run && p.run.id===run.id)).concat(parts.filter(x=>x.room===r).map(x=>x.piece));
        notes.push(...(S.set(r, L, true)||[])); });
      endColumns(run);
      if(parts.length) S.pick(parts[0].room, parts[0].piece.id);
    } finally { busy=false; }
    if(!quiet && notes.length && typeof toast==='function') toast(`<b>Re-fitted</b>: ${notes.join('; ')}.`, 7000);
    if(typeof autosave==='function') try{ autosave(); }catch(e){}
    return run;
  }
  const find=id=>{ for(const r of rooms()){ const p=S.list(r).find(q=>q.run && q.run.id===id); if(p) return p.run; } return null; };
  function runs(){ const seen=new Map(); rooms().forEach(r=>S.list(r).forEach(p=>{ if(p.run && !seen.has(p.run.id)) seen.set(p.run.id, p.run); })); return [...seen.values()]; }
  function remove(id){ busy=true; const mine=p=>(p.run && p.run.id===id) || (p.endOf && p.endOf.startsWith(id+':')); try{ rooms().forEach(r=>{ const L=S.list(r); if(L.some(mine)) S.set(r, L.filter(p=>!mine(p)), true); }); } finally { busy=false; } S.pick(null, null); if(typeof autosave==='function') try{ autosave(); }catch(e){} }
  function shift(id, dmm){ const r=find(id); if(!r) return; lay(Object.assign({}, r, { c:r.c+R0(dmm), from:'hand' })); }
  function edit(id, k, v){ const r=find(id); if(!r || !isFinite(v)) return;
    const o=Object.assign({}, r, { from:'hand' });
    if(k==='drop') o.drop=Math.max(50, Math.min(1200, R0(v))); else if(k==='w') o.w=Math.max(100, Math.min(900, R0(v)));
    else if(k==='len'){ o.b=o.a+Math.max(100, R0(v)); } else return; lay(o); }

  // every beam a run; beams on one line that meet end to end are one
  function join(){
    if(busy) return; const loose=[];
    rooms().forEach(r=>S.list(r).forEach(p=>{ if(p.kind==='beam') loose.push(p.run ? Object.assign({}, p.run, { _have:true }) : runOf(r, p)); }));
    // runs already whole stay as they are; pieces of one run are one entry
    const byId=new Map(); loose.forEach(x=>{ if(x._have){ if(!byId.has(x.id)) byId.set(x.id, x); } else byId.set(x.id, x); });
    const L=[...byId.values()].sort((p, q)=>(p.v-q.v) || (p.c-q.c) || (p.a-q.a)), out=[];
    L.forEach(x=>{ const m=out.find(y=>y.v===x.v && Math.abs(y.c-x.c)<=40 && Math.abs(y.w-x.w)<=40 && x.a<=y.b+300 && x.b>=y.a-300);
      if(m){ m.a=Math.min(m.a, x.a); m.b=Math.max(m.b, x.b); m.drop=Math.max(m.drop, x.drop); if(x.from==='hand') m.from='hand'; m._changed=true; }
      else out.push(Object.assign({}, x)); });
    const needs=out.filter(x=>x._changed || !x._have); if(!needs.length) return;
    busy=true;
    try{ // every beam piece out, every run laid again (each from scratch, so nothing doubles)
      rooms().forEach(r=>{ const Lr=S.list(r); if(Lr.some(p=>p.kind==='beam')) S.set(r, Lr.filter(p=>p.kind!=='beam'), true); });
      out.forEach(x=>{ delete x._have; delete x._changed; split(x).forEach(({ room, piece })=>S.set(room, S.list(room).concat([piece]), true)); });
      out.forEach(endColumns);
    } finally { busy=false; }
    S.pick(null, null);
  }

  // the picked run's two ends: dragged along its line anywhere over the plan
  function handles(room, p, g){
    const run=p.run, k=7/(stage.scaleX()||1), c=PXm(run.c), ends=[PXm(run.a), PXm(run.b)];
    const bb=rooms().reduce((m, r)=>({ x0:Math.min(m.x0, r.x()), y0:Math.min(m.y0, r.y()), x1:Math.max(m.x1, r.x()+r.width()), y1:Math.max(m.y1, r.y()+r.height()) }), { x0:1e9, y0:1e9, x1:-1e9, y1:-1e9 });
    const lo=run.v ? bb.y0 : bb.x0, hi=run.v ? bb.y1 : bb.x1, cl=v=>Math.max(lo, Math.min(hi, v));
    // a dashed line the length of the run, so the whole beam shows while one room's piece is picked
    g.add(new Konva.Line({ points:run.v ? [c, ends[0], c, ends[1]] : [ends[0], c, ends[1], c], stroke:'#E71C24', strokeWidth:1.2/(stage.scaleX()||1), dash:[6/(stage.scaleX()||1), 4/(stage.scaleX()||1)], listening:false }));
    ends.forEach((v, i)=>{ const h=new Konva.Rect({ x:(run.v ? c : v)-k, y:(run.v ? v : c)-k, width:k*2, height:k*2, fill:'#fff', stroke:'#E71C24', strokeWidth:1.8/(stage.scaleX()||1), draggable:true, cornerRadius:k*0.3 });
      h.on('mouseenter', ()=>{ stage.container().style.cursor=run.v ? 'ns-resize' : 'ew-resize'; }); h.on('mouseleave', ()=>{ stage.container().style.cursor='default'; });
      h.on('mousedown touchstart', e=>{ e.cancelBubble=true; });
      h.dragBoundFunc(pos=>{ const t=layer.getAbsoluteTransform(), q=t.copy().invert().point(pos), o=i ? PXm(run.a+100) : lo, O=i ? hi : PXm(run.b-100);
        const z=Math.max(o, Math.min(O, cl(run.v ? q.y+k : q.x+k)));
        return t.point(run.v ? { x:c-k, y:z-k } : { x:z-k, y:c-k }); });
      h.on('dragend', ()=>{ const z=(run.v ? h.y() : h.x())+k, mm=S.snapMm(MMp(z)), o=Object.assign({}, run, { from:'hand' }); if(i) o.b=Math.max(o.a+100, mm); else o.a=Math.min(o.b-100, mm);
        lay(o); S.rerender(); });
      g.add(h); });
  }

  // its line on the room's card, and on the 3D card
  const crosses=run=>split(run).map(x=>x.room.getAttr('roomLabel')).filter(Boolean);
  function row(room, p, i, on){ const run=p.run, n=crosses(run);
    return `<div style="border:${on ? '2px solid #E71C24' : '1px solid var(--line)'};border-radius:8px;padding:6px 8px;margin:6px 0"><b>Beam</b>${p.from==='estimate' ? ' <span style="color:var(--grey);font-weight:400">(estimated)</span>' : ''}, ${(run.b-run.a).toLocaleString('en-IN')} mm ${run.v ? 'up and down the plan' : 'across the plan'}${n.length>1 ? `, through ${n.join(', ')}` : ''}
      <button type="button" data-stdel="${i}" style="float:right;border:none;background:none;color:var(--grey);cursor:pointer">Remove</button><br>
      <label style="display:inline-flex;gap:4px;align-items:center;margin:2px 8px 2px 0">down from the ceiling <input type="number" step="10" data-st="${i}" data-k="drop" value="${run.drop}" style="width:64px;font:12px var(--font)"> mm</label>
      <label style="display:inline-flex;gap:4px;align-items:center;margin:2px 8px 2px 0">wide <input type="number" step="10" data-st="${i}" data-k="w" value="${run.w}" style="width:64px;font:12px var(--font)"> mm</label>
      <label style="display:inline-flex;gap:4px;align-items:center;margin:2px 8px 2px 0">long <input type="number" step="10" data-st="${i}" data-k="len" value="${run.b-run.a}" style="width:70px;font:12px var(--font)"> mm</label>
      <div style="font-size:11.5px;color:var(--grey)">Drag its ends on the plan through any room; drag the beam to move it.</div></div>`; }
  function card(room, p, i){ const run=p.run, n=crosses(run), num=(k, label, v)=>`<label style="display:flex;justify-content:space-between;align-items:center;gap:8px;padding:3px 0;font-size:12px">${label}<span><input type="number" step="10" data-st="${i}" data-k="${k}" value="${v}" style="width:70px;font:12px var(--font)"> mm</span></label>`;
    return `<div data-stroom data-room="${room._id}"><div style="padding:8px 11px;border-bottom:1px solid var(--line)">
      <div style="font-weight:800;font-size:12.5px;margin-bottom:4px">Beam${n.length>1 ? ` through ${n.join(', ')}` : ''}</div>
      ${num('drop', 'Down from the ceiling', run.drop)}${num('w', 'Wide', run.w)}${num('len', 'Long', run.b-run.a)}
      <div style="font-size:11.5px;color:var(--grey)">Drag its ends on the 2D plan through any room.</div></div><div class="e3-a"><button type="button" data-stdel="${i}" class="del">Remove</button></div></div>`; }

  // a beam set by any other way (the Beam tool, the room's card, the estimate) is made a run, and joined
  // (js/structure.js set() calls SCBeamRun.loose after every change)
  const loose=L=>{ if(!busy && (L||[]).some(p=>p.kind==='beam' && !p.run)) setTimeout(join, 0); };
  // every beam's ends on columns, once a home is open (and after a join)
  function connect(){ if(busy) return; busy=true; try{ runs().forEach(endColumns); } finally { busy=false; } if(typeof layer!=='undefined') layer.batchDraw(); }
  document.addEventListener('sc:home', ()=>setTimeout(()=>{ join(); connect(); }, 600));

  window.SCBeamRun={ loose, join, connect, remove, shift, edit, runs, handles, row, card, split };
})();
