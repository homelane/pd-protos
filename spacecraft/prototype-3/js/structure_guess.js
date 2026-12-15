/* ===================== SpaceCraft Canvas: columns and beams estimated from the shell, and wall notes =====================
   PD, 15 Dec 2026: "As we make the shell, let's also estimate where columns and beams might be. Let's just add them as a
   pre-function so that we can show it to people as to what that is. Also, bring out some wall annotations."
   An estimate, never a measurement: each piece is marked from:'estimate' and drawn lighter with "est." until a person
   changes it (then it is theirs, from:'hand') or the site measurements replace it. It goes through SCStructure.set, so
   the units re-fit round it as round any column or beam (js/structure.js).
   The rules (assumed, as an Indian RCC frame flat is usually built; none from a drawing):
   - A column (450 mm along the wall, 150 mm proud of it) at each corner of the shell, where an inner wall meets the shell,
     where four walls cross inside, and along the shell wherever it runs more than 4,500 mm between columns, at even
     spacing; points under 900 mm apart are one column. It stands in the largest room at that point (one, not one per
     room). An inner corner or T is taken as a brick wall.
   - Beams are the frame, built before any wall (PD, 15 Dec 2026): a grid line through every column each way, lines under
     1,200 mm apart taken as one, each carrying a beam (230 wide, 300 down from the ceiling) straight across the home, shell
     to shell, through every room it crosses; a column where a line leaves the home on the far side. A stretch within
     300 mm of a wall runs inside it and is not drawn. Kept to the walls as far as it can be (PD, same day): a line within
     1,200 mm of a wall moves into it; one left across a room is drawn only in the living, dining, passage, foyer or
     kitchen, never a bedroom or bathroom.
   - A beam over every door and every edge open to the next room (700 mm or more), once; never over a window.
   - The beams over walls stay inside the walls and are not drawn.
   Wall notes: each room's walls lettered A, B, C, D clockwise from the top (as the drawings letter a one-part room),
   with the clear length in mm and what stands on the wall (doors, windows, columns, beams).
   SCStructureGuess.run({ replace })  .clear()  .notes(on)  */
(function(){
  if(!window.SCStructure) return;
  const S=SCStructure, MM=p=>p/FT*304.8, R0=Math.round, TOL=()=>FT*0.25;      // a quarter foot: edges that meet
  const SPAN=4500, COL={ len:450, depth:150 }, BEAM={ w:230, drop:300 }, WIDE=700;   // PD, 15 Dec 2026: "300 is generally how much it is"
  const rooms=()=>layer.find('.room').filter(r=>r.getLayer() && r.width()>FT && r.height()>FT);
  const near=(a, b)=>Math.abs(a-b)<=TOL();
  const id=()=>'st-'+Math.random().toString(36).slice(2, 8);
  const H=s=>s==='T' || s==='B';

  // every room edge as a segment
  function edges(){
    const out=[]; rooms().forEach(r=>{ const x=r.x(), y=r.y(), w=r.width(), h=r.height();
      out.push({ r, s:'T', h:true, c:y, a:x, b:x+w }, { r, s:'B', h:true, c:y+h, a:x, b:x+w }, { r, s:'L', h:false, c:x, a:y, b:y+h }, { r, s:'R', h:false, c:x+w, a:y, b:y+h }); });
    return out;
  }
  // which ways walls leave a point: E, W along a horizontal edge through it, N, S along a vertical one
  function ways(E, p){
    const w={}; const t=TOL();
    E.forEach(e=>{ if(e.h && near(e.c, p.y)){ if(p.x>=e.a-t && p.x<e.b-t) w.E=1; if(p.x<=e.b+t && p.x>e.a+t) w.W=1; }
      if(!e.h && near(e.c, p.x)){ if(p.y>=e.a-t && p.y<e.b-t) w.S=1; if(p.y<=e.b+t && p.y>e.a+t) w.N=1; } });
    return w;
  }
  // how many of the four quarters round a point are inside a room: 4 inside the home, fewer on its shell
  function quads(p){ const e=FT*0.3, R=rooms(); return [[-e, -e], [e, -e], [-e, e], [e, e]].filter(([dx, dy])=>R.some(r=>{ const x=p.x+dx, y=p.y+dy; return x>r.x() && x<r.x()+r.width() && y>r.y() && y<r.y()+r.height(); })).length; }
  function uniq(P){ const out=[]; P.forEach(p=>{ if(!out.some(q=>near(q.x, p.x) && near(q.y, p.y))) out.push(p); }); return out; }

  // the column points: corners and junctions, then the long runs broken at even spacing
  function points(E){
    const all=uniq(rooms().flatMap(r=>[{ x:r.x(), y:r.y() }, { x:r.x()+r.width(), y:r.y() }, { x:r.x(), y:r.y()+r.height() }, { x:r.x()+r.width(), y:r.y()+r.height() }]));
    // where a room's corner lands on another room's edge (a T), it is a point too
    // the shell carries the frame: its corners, where an inner wall meets it, and where four walls cross inside; an inner
    // corner or T is most often a brick wall, not a column
    const P=all.filter(p=>{ const w=ways(E, p), n=Object.keys(w).length, q=quads(p);
      if(q<4) return n>=3 || (n===2 && !((w.E && w.W) || (w.N && w.S)));
      return n===4; });
    // the wall lines, merged across rooms, broken where they run long without a column
    const lines=[];
    E.forEach(e=>{ let L=lines.find(l=>l.h===e.h && near(l.c, e.c) && e.a<=l.b+TOL() && e.b>=l.a-TOL());
      if(L){ L.a=Math.min(L.a, e.a); L.b=Math.max(L.b, e.b); } else lines.push({ h:e.h, c:e.c, a:e.a, b:e.b }); });
    const extra=[];
    lines.forEach(l=>{ const on=P.filter(p=>l.h ? near(p.y, l.c) && p.x>=l.a-TOL() && p.x<=l.b+TOL() : near(p.x, l.c) && p.y>=l.a-TOL() && p.y<=l.b+TOL())
        .map(p=>l.h ? p.x : p.y).concat([l.a, l.b]).sort((a, b)=>a-b);
      for(let i=1; i<on.length; i++){ const g=on[i]-on[i-1], n=Math.ceil(MM(g)/SPAN); if(n<2) continue;
        for(let k=1; k<n; k++){ const v=on[i-1]+g*k/n, pt=l.h ? { x:v, y:l.c, mid:true } : { x:l.c, y:v, mid:true }; if(quads(pt)<4) extra.push(pt); } } });   // along the shell
    // one column for points closer than 900 mm (a jog in the shell is one column, not two)
    const out=[]; P.concat(extra).forEach(p=>{ if(!out.some(q=>Math.hypot(MM(q.x-p.x), MM(q.y-p.y))<900)) out.push(p); });
    return out;
  }

  // the piece for a point: in the largest room the point is on, on the wall it lies along (a corner: the longer wall)
  function columnAt(p){
    const t=TOL(), host=rooms().filter(r=>p.x>=r.x()-t && p.x<=r.x()+r.width()+t && p.y>=r.y()-t && p.y<=r.y()+r.height()+t)
      .sort((a, b)=>b.width()*b.height()-a.width()*a.height())[0]; if(!host) return null;
    const x=host.x(), y=host.y(), w=host.width(), h=host.height();
    const onT=near(p.y, y), onB=near(p.y, y+h), onL=near(p.x, x), onR=near(p.x, x+w);
    const sides=[onT && 'T', onB && 'B', onL && 'L', onR && 'R'].filter(Boolean); if(!sides.length) return null;
    const side=sides.length>1 ? sides.sort((a, b)=>(H(b) ? w : h)-(H(a) ? w : h))[0] : sides[0];
    const Lmm=MM(H(side) ? w : h), at=MM(H(side) ? p.x-x : p.y-y);
    const off=Math.max(0, Math.min(R0(Lmm-COL.len), R0(at-COL.len/2)));
    return { room:host, piece:{ id:id(), kind:'column', side, off, len:COL.len, depth:COL.depth, from:'estimate' } };
  }

  function run(opts){ opts=opts||{};
    if(window.SCLock && SCLock.locked()){ if(typeof toast==='function') toast('The quotation is locked: unlock it to estimate columns and beams.', 4000); return null; }
    const R=rooms(); if(!R.length) return null;
    const E=edges(), add=new Map(), push=(r, p)=>{ if(!add.has(r)) add.set(r, []); add.get(r).push(p); };
    const PTS=points(E);
    // the frame (PD, 15 Dec 2026: "a beam ... is built before the walls inside a house are built ... Beams are free-flowing.
    // They can extend the entire section"): every column stands on a grid line each way, and each grid line carries a
    // beam straight across the home, shell to shell, through whatever rooms it crosses, walls or no walls. Where a line
    // leaves the home on the far side, a column stands there too. Lines under 600 mm apart are one line. In each room the
    // beam is its own piece (the plan keeps pieces by room); a stretch that runs inside a wall (within 300 mm of it) is
    // hidden in the wall and not drawn.
    const c6=FT*600/304.8, c3=FT*300/304.8, inside=(x, y)=>R.some(r=>x>r.x()+1 && x<r.x()+r.width()-1 && y>r.y()+1 && y<r.y()+r.height()-1);
    const c12=FT*1200/304.8;
    const lineSet=k=>{ const out=[]; PTS.map(p=>p[k]).sort((a, b)=>a-b).forEach(v=>{ const l=out[out.length-1]; if(l && v-l.v<c12) l.all.push(v); else out.push({ v, all:[v] }); });   // columns within 1,200 mm share a line
      return out.map(l=>l.all.reduce((a, b)=>a+b, 0)/l.all.length); };
    // kept to the walls as far as it can be (PD, 15 Dec 2026: "keep it as much as possible aligned with the walls of a room,
    // so that, other than the living room or some part of the passage, you really don't have very visible beams"): a grid
    // line within 1,200 mm of a wall moves into it, hidden there
    const SNAP=FT*1200/304.8, wallXs=[...new Set(R.flatMap(r=>[r.x(), r.x()+r.width()]))], wallYs=[...new Set(R.flatMap(r=>[r.y(), r.y()+r.height()]))];
    const snap=(L, W)=>L.map(c=>{ const n=W.slice().sort((a, b)=>Math.abs(a-c)-Math.abs(b-c))[0]; return n!=null && Math.abs(n-c)<=SNAP ? n : c; })
      .filter((c, i, A)=>A.findIndex(d=>Math.abs(d-c)<c12)===i);
    const XS=snap(lineSet('x'), wallXs), YS=snap(lineSet('y'), wallYs);
    // a beam left across a room shows only in the living, dining, passage, foyer or kitchen; a bedroom or bathroom has its
    // beams in its walls (only over its door)
    const OPEN=/living|dining|passage|foyer|hall|lobby|kitchen/i, openRoom=r=>OPEN.test(r.getAttr('roomLabel')||'');
    // the runs of a line inside the home: from where it enters to where it leaves (a gap of a wall's width is not leaving)
    const runs=(vert, c)=>{ const iv=R.filter(r=>vert ? c>r.x()+1 && c<r.x()+r.width()-1 : c>r.y()+1 && c<r.y()+r.height()-1)
        .map(r=>vert ? [r.y(), r.y()+r.height()] : [r.x(), r.x()+r.width()]).sort((a, b)=>a[0]-b[0]);
      const out=[]; iv.forEach(([a, b])=>{ const l=out[out.length-1]; if(l && a<=l[1]+TOL()) l[1]=Math.max(l[1], b); else out.push([a, b]); }); return out; };
    const cols=PTS.slice();
    [[true, XS], [false, YS]].forEach(([vert, L])=>L.forEach(c=>runs(vert, c).forEach(([a, b])=>[a, b].forEach(v=>{
      const p=vert ? { x:c, y:v } : { x:v, y:c }; if(!cols.some(q=>Math.hypot(MM(q.x-p.x), MM(q.y-p.y))<900)) cols.push(p); }))));
    cols.forEach(p=>{ const c=columnAt(p); if(c) push(c.room, c.piece); });
    R.filter(openRoom).forEach(r=>{ const x=r.x(), y=r.y(), w=r.width(), h=r.height();
      XS.forEach(c=>{ if(c<=x+c3 || c>=x+w-c3 || !runs(true, c).some(([a, b])=>a<y+h && b>y)) return;
        push(r, { id:id(), kind:'beam', side:'T', off:R0(MM(c-x)-BEAM.w/2), len:BEAM.w, depth:R0(MM(h)), drop:BEAM.drop, from:'estimate', grid:'x' }); });
      YS.forEach(c=>{ if(c<=y+c3 || c>=y+h-c3) return;
        push(r, { id:id(), kind:'beam', side:'L', off:R0(MM(c-y)-BEAM.w/2), len:BEAM.w, depth:R0(MM(w)), drop:BEAM.drop, from:'estimate', grid:'y' }); });
    });
    const overOpen=[];
    R.slice().sort((a, b)=>b.width()*b.height()-a.width()*a.height()).forEach(r=>{ const Wm=MM(r.width()), Dm=MM(r.height());
      // a beam over every door and every edge open to the next room (PD, 15 Dec 2026: "a bedroom ... may not have any
      // visible beams, essentially, only above the door"); never over a window (its lintel). The room on either side has
      // the opening, so the beam goes in once (an open edge is an opening marked open: js/plantrace.js)
      (r.openings||[]).forEach(o=>{ const t=o.getAttr('openType'), open=!!o.getAttr('open'); if(!open && t==='window') return; const wmm=MM(o.getAttr('wpx')||0); if(wmm<WIDE) return;
        const side=o.getAttr('side'), off=MM((o.getAttr('off')||0)-(o.getAttr('wpx')||0)/2);
        const lineAt=side==='T' ? r.y() : side==='B' ? r.y()+r.height() : side==='L' ? r.x() : r.x()+r.width(), mid=(H(side) ? r.x() : r.y())+(o.getAttr('off')||0);
        if(overOpen.some(q=>q.h===H(side) && near(q.c, lineAt) && Math.abs(q.m-mid)<FT)) return; overOpen.push({ h:H(side), c:lineAt, m:mid });
        push(r, { id:id(), kind:'beam', side, off:R0(off), len:R0(wmm), depth:BEAM.w, drop:BEAM.drop, from:'estimate' }); });
    });
    let n={ column:0, beam:0 };
    R.forEach(r=>{ const kept=S.list(r).filter(p=>opts.replace===false || p.from!=='estimate'), fresh=add.get(r)||[];
      fresh.forEach(p=>n[p.kind]++); S.set(r, kept.concat(fresh), true); });
    drawNotes();
    if(typeof autosave==='function') try{ autosave(); }catch(e){}
    if(!opts.quiet && typeof toast==='function') toast(`<b>Columns and beams, estimated</b><br>${n.column} column${n.column===1 ? '' : 's'} and ${n.beam} beam${n.beam===1 ? '' : 's'}, from the shell: at its corners and wall junctions, every 4.5 m along a long wall, and straight across the home on the column grid, through the rooms, walls or no walls. An estimate: change or remove any on its room's card, or measure on site.`, 9000);
    return n;
  }
  function clear(){ rooms().forEach(r=>{ const L=S.list(r); if(L.some(p=>p.from==='estimate')) S.set(r, L.filter(p=>p.from!=='estimate'), true); }); drawNotes(); if(typeof autosave==='function') try{ autosave(); }catch(e){} }

  /* ---------------- wall notes ---------------- */
  let notesOn=true, G=null;
  const FONT=()=>{ try{ return getComputedStyle(document.body).fontFamily || 'Lato, Arial, sans-serif'; }catch(e){ return 'Lato, Arial, sans-serif'; } };
  const LET={ T:'A', R:'B', B:'C', L:'D' };
  function noteOf(r, s){
    const ins=35, Lmm=R0(MM(H(s) ? r.width() : r.height())-2*ins);
    const ops=(r.openings||[]).filter(o=>o.getAttr('side')===s), opn=ops.filter(o=>o.getAttr('open')), d=ops.filter(o=>!o.getAttr('open') && o.getAttr('openType')==='door').length, w=ops.filter(o=>!o.getAttr('open') && o.getAttr('openType')==='window').length, op=ops.length-d-w;
    const P=S.list(r).filter(p=>p.side===s), c=P.filter(p=>p.kind==='column').length, b=P.filter(p=>p.kind==='beam' && p.depth<=600).length   /* along this wall; one across the room is the frame's, drawn, not the wall's */, j=P.filter(p=>p.kind==='jog').length;
    const est=P.some(p=>p.from==='estimate');
    const bits=[d && `${d} door${d>1 ? 's' : ''}`, w && `${w} window${w>1 ? 's' : ''}`, op && (opn.length===op ? `open ${R0(MM(opn.reduce((a, o)=>a+(o.getAttr('wpx')||0), 0))).toLocaleString('en-IN')}` : `${op} opening${op>1 ? 's' : ''}`), c && `${c} column${c>1 ? 's' : ''}${est ? ' est.' : ''}`, b && `beam`, j && 'steps out'].filter(Boolean);
    return { head:`${LET[s]}  ${Lmm.toLocaleString('en-IN')}`, sub:bits.join(' · ') };
  }
  function drawNotes(){
    if(G){ G.destroy(); G=null; }
    if(!notesOn || typeof layer==='undefined') return;
    G=new Konva.Group({ name:'wallNotes', listening:false }); layer.add(G);
    const k=1/(stage.scaleX()||1), fs=11*k, pad=7*k;   // a constant size on screen, at any zoom
    rooms().forEach(r=>{ const x=r.x(), y=r.y(), w=r.width(), h=r.height();
      ['T', 'R', 'B', 'L'].forEach(s=>{ const n=noteOf(r, s), txt=n.head+(n.sub ? '\n'+n.sub : '');
        const t=new Konva.Text({ text:txt, fontFamily:FONT(), fontStyle:'bold', fontSize:fs, lineHeight:1.15, fill:'#284180', align:'center', listening:false });
        const tw=t.width(), th=t.height(); if((H(s) ? w : h)<tw+pad*2) t.text(n.head);
        if(s==='T') t.position({ x:x+w/2-t.width()/2, y:y+pad });
        if(s==='B') t.position({ x:x+w/2-t.width()/2, y:y+h-pad-t.height() });
        if(s==='L'){ t.rotation(-90); t.position({ x:x+pad, y:y+h/2+t.width()/2 }); }
        if(s==='R'){ t.rotation(90); t.position({ x:x+w-pad, y:y+h/2-t.width()/2 }); }
        G.add(t); }); });
    G.moveToTop(); layer.batchDraw();
  }
  const later=(()=>{ let q=0; return ()=>{ if(q) return; q=requestAnimationFrame(()=>{ q=0; try{ drawNotes(); }catch(e){} }); }; })();
  if(typeof renderWalls==='function'){ const _rw=window.renderWalls; window.renderWalls=function(){ const r=_rw.apply(this, arguments); later(); return r; }; }
  if(typeof stage!=='undefined') stage.on('wheel.wallnotes', later);
  if(typeof updateSummary==='function'){ const _u=window.updateSummary; window.updateSummary=function(){ const r=_u.apply(this, arguments); later(); return r; }; }

  // as the shell is made: when the plan is finalized and the home has no columns or beams yet, they are estimated
  document.addEventListener('sc:plan-final', ()=>setTimeout(()=>{ if(!rooms().some(r=>S.list(r).length)) run({ quiet:false }); }, 300));

  // the room's card: estimate for the whole home, or take the estimates out
  if(typeof renderProps==='function'){ const _rp=window.renderProps; window.renderProps=function(){ const r=_rp.apply(this, arguments);
    try{ const el=document.getElementById('scStruct'); if(el && !el.querySelector('[data-sg]')) el.insertAdjacentHTML('beforeend', `<div style="display:flex;gap:6px;flex-wrap:wrap;margin-top:8px">
      <button type="button" data-sg="run" style="border:1px solid var(--line);background:#fff;border-radius:100px;padding:4px 10px;font:700 12px var(--font);color:var(--royal);cursor:pointer" title="Columns at the shell's corners and wall junctions and every 4.5 m along a long wall; beams across rooms too wide for one slab and over wide openings. An estimate until measured.">Estimate for the whole home</button>
      <button type="button" data-sg="clear" style="border:1px solid var(--line);background:#fff;border-radius:100px;padding:4px 10px;font:12px var(--font);color:var(--grey);cursor:pointer">Take out the estimates</button></div>`); }catch(e){}
    return r; }; }
  document.addEventListener('click', e=>{ const b=e.target.closest('[data-sg]'); if(!b) return; if(b.dataset.sg==='run') run({}); else clear(); if(typeof renderProps==='function') renderProps(); });

  window.SCStructureGuess={ run, clear, notes:on=>{ notesOn=on!==false; drawNotes(); }, draw:drawNotes };
  setTimeout(drawNotes, 0);
})();
