/* ===================== SpaceCraft Canvas: the cut, optimised for this home =====================
   An intelligence pack for the BOM (js/cutlist.js): how this home's panels come out of whole sheets, worked out where
   the panels are made, so the factory, Homebook and the quote all read one plan.
   - Stock: 8 x 4 ft sheets (2440 x 1220 mm), the world's standard panel size (PD, 19 Oct 2026, replacing the 8 x 6 ft
     of 12 Oct; SKU Creator's standards on record, HL_SPEC.sheet). STOCK below is the one place it is set. A 4 mm saw kerf and a 10 mm trim on every edge of a sheet.
   - A sheet is one board, one thickness and one shade: boards are faced before they are cut, so a sky blue shutter
     can't come out of a white sheet. Carcass panels go by their board and liner, backs by the back board.
   - A wood-grain front keeps its grain: along the sheet's length, never turned. Everything else may turn.
   - A piece longer than a sheet is cut in lengths and joined (20 mm added to each length for the joint).
   - For each board and shade, 13 nests are tried: MaxRects placing each piece at its best short side, best area or
     bottom-left, with the pieces in four orders (area, longest side, perimeter, shortest side), and a shelf nest. The
     plan with the fewest sheets, then the best yield, is kept.
   - It says what it saves against a plain shelf nest on the same sheets, and where a sheet is bought for a few
     pieces: when the same shade is cut on another board here, cutting them there saves the sheet; else an offcut from
     the factory's stock of that shade would.
   The method is Homebook's file maker's (OMS Alterego, src/data/optimise.js), built here so the plan is made at the source.
   SCCutOpt.plan(panels) -> { stock, kerf, trim, groups, sheets, genericSheets, saved, advice, where }. */
(function(){
  const STOCK=[2440, 1220], KERF=4, TRIM=10, JOINT=20;        // 8 x 4 ft (PD, 19 Oct 2026: the world's standard); kerf, trim and joint in mm
  const SORTS={
    area:(a,b)=>b.w*b.h-a.w*a.h,
    long:(a,b)=>Math.max(b.w,b.h)-Math.max(a.w,a.h) || b.w*b.h-a.w*a.h,
    perimeter:(a,b)=>b.w+b.h-(a.w+a.h),
    short:(a,b)=>Math.min(b.w,b.h)-Math.min(a.w,a.h) || b.w*b.h-a.w*a.h,
  };

  // ---- MaxRects: free rectangles split round each piece placed; three ways of choosing where a piece goes
  function maxrects(W, H, pieces, how){
    const bins=[], open=()=>{ const b={ free:[{ x:0, y:0, w:W, h:H }], placed:[], used:0 }; bins.push(b); return b; };
    const score=(f, w, h)=>how==='area' ? f.w*f.h-w*h : how==='bl' ? f.y*1e5+f.x : Math.min(f.w-w, f.h-h);
    for(const p of pieces){
      const ways=p.turn ? [[p.w, p.h, false], [p.h, p.w, true]] : [[p.w, p.h, false]];
      let best=null;
      for(const b of bins) for(const f of b.free) for(const [w, h, rot] of ways)
        if(w<=f.w && h<=f.h){ const s=score(f, w, h); if(!best || s<best.s) best={ b, f, w, h, rot, s }; }
      if(!best){
        const b=open(), f=b.free[0], fit=ways.find(([w, h])=>w<=f.w && h<=f.h);
        if(!fit){ b.placed.push(Object.assign({}, p, { x:0, y:0, pw:p.w-KERF, ph:p.h-KERF, rot:false, oversize:true })); b.free=[]; b.used+=(p.w-KERF)*(p.h-KERF); continue; }
        best={ b, f, w:fit[0], h:fit[1], rot:fit[2] };
      }
      const { b, w, h, rot }=best, r={ x:best.f.x, y:best.f.y, w, h };
      b.placed.push(Object.assign({}, p, { x:r.x, y:r.y, pw:w-KERF, ph:h-KERF, rot })); b.used+=(w-KERF)*(h-KERF);
      const next=[];
      for(const f of b.free){
        if(r.x>=f.x+f.w || r.x+r.w<=f.x || r.y>=f.y+f.h || r.y+r.h<=f.y){ next.push(f); continue; }
        if(r.x>f.x) next.push({ x:f.x, y:f.y, w:r.x-f.x, h:f.h });
        if(r.x+r.w<f.x+f.w) next.push({ x:r.x+r.w, y:f.y, w:f.x+f.w-r.x-r.w, h:f.h });
        if(r.y>f.y) next.push({ x:f.x, y:f.y, w:f.w, h:r.y-f.y });
        if(r.y+r.h<f.y+f.h) next.push({ x:f.x, y:r.y+r.h, w:f.w, h:f.y+f.h-r.y-r.h });
      }
      b.free=next.filter((a, i)=>!next.some((c, j)=>j!==i && a.x>=c.x && a.y>=c.y && a.x+a.w<=c.x+c.w && a.y+a.h<=c.y+c.h && (j<i || a.w*a.h<c.w*c.h)));
    }
    return bins;
  }
  // a shelf nest, keeping the grain: one more candidate, and the plain way the savings are measured against
  function shelf(W, H, pieces){
    const bins=[];
    for(const p of pieces.slice().sort((a,b)=>b.h-a.h || b.w-a.w)){
      const ways=p.turn ? [[p.w, p.h, false], [p.h, p.w, true]] : [[p.w, p.h, false]];
      let best=null;
      for(const b of bins) for(const sh of b.shelves) for(const [w, h, rot] of ways)
        if(h<=sh.h && sh.x+w<=W && (!best || sh.h-h<best.waste)) best={ b, sh, w, h, rot, waste:sh.h-h };
      if(!best){
        const [w, h, rot]=ways.find(([w, h])=>w<=W && h<=H) || [p.w, p.h, false];
        let b=bins.filter(x=>x.top+h<=H).sort((x, y)=>y.top-x.top)[0];
        if(!b){ b={ shelves:[], top:0, placed:[], used:0 }; bins.push(b); }
        const sh={ y:b.top, h, x:0 }; b.shelves.push(sh); b.top+=h; best={ b, sh, w, h, rot };
      }
      const { b, sh, w, h, rot }=best;
      b.placed.push(Object.assign({}, p, { x:sh.x, y:sh.y, pw:w-KERF, ph:h-KERF, rot })); b.used+=(w-KERF)*(h-KERF); sh.x+=w;
    }
    return bins;
  }
  // one board, thickness and shade: every order and method; the fewest sheets, then the best yield
  function planGroup(pieces){
    const iw=STOCK[0]-2*TRIM+KERF, ih=STOCK[1]-2*TRIM+KERF, area=STOCK[0]*STOCK[1];
    const runs=[...Object.entries(SORTS).flatMap(([k, sort])=>['short','area','bl'].map(how=>[k, sort, how])), ['height', SORTS.area, 'shelf']];
    let best=null;
    for(const [k, sort, how] of runs){
      const list=pieces.map(p=>Object.assign({}, p, { w:p.w+KERF, h:p.h+KERF })).sort(sort);
      const bins=how==='shelf' ? shelf(iw, ih, list) : maxrects(iw, ih, list, how);
      const used=bins.reduce((a,b)=>a+b.used, 0), plan={ bins, sheets:bins.length, yieldPct:bins.length ? Math.round(used/(bins.length*area)*100) : 0, method:`${how}/${k}` };
      if(!best || plan.sheets<best.sheets || (plan.sheets===best.sheets && plan.yieldPct>best.yieldPct)) best=plan;
    }
    return best;
  }
  const L0=STOCK[0]-2*TRIM, W0=STOCK[1]-2*TRIM;
  // a panel's pieces: one a quantity, grain kept, a piece longer than the sheet cut in lengths and joined
  function piecesOf(p){
    const out=[], grain=!!p.grain, n=Math.max(1, Math.round(p.qty||1));
    // the length along the sheet: a grained front's grain runs along the sheet's length
    const wide=grain && /width/i.test(p.grain), along=wide ? p.W : p.L, across=wide ? p.L : p.W;
    const fits=(along<=L0 && across<=W0) || (!grain && along<=W0 && across<=L0);
    const parts=!fits && across<=W0 ? Math.ceil((along+JOINT)/L0) : 1, len=parts>1 ? Math.ceil(along/parts)+JOINT : along;   // else one piece, flagged oversize
    for(let i=0;i<n;i++) for(let j=0;j<parts;j++)
      out.push({ w:len, h:across, turn:!grain, grain, label:p.label, part:parts>1 ? `${p.part} (${j+1} of ${parts}, joined)` : p.part, unit:p.unit, room:p.room, joined:parts>1, copy:i+1 });
    return out;
  }
  const keyOf=p=>`${p.material}|${p.T}|${p.front ? p.face : (p.mat==='back' ? 'plain' : 'Liner')}`;

  function plan(panels){
    const groups={};
    (panels||[]).filter(p=>!p.bought).forEach(p=>{ const k=keyOf(p); const [material, T, shade]=k.split('|');
      const g=groups[k]=groups[k]||{ key:k, material, t:+T, shade, front:!!p.front, mat:p.mat, pieces:[], panels:[] };
      g.pieces.push(...piecesOf(p)); g.panels.push(p); });
    const where={}, out=Object.values(groups).map((g, gi)=>{
      const best=planGroup(g.pieces), generic=shelf(L0+KERF, W0+KERF, g.pieces.map(p=>Object.assign({}, p, { w:p.w+KERF, h:p.h+KERF, turn:true }))).length;
      const layouts=best.bins.map((b, si)=>{ const placed=b.placed.map(q=>{ const id=`${q.label}`; (where[id]=where[id]||[]).push({ group:gi, sheet:si+1 });
        return { x:q.x+TRIM, y:q.y+TRIM, w:q.pw, h:q.ph, rot:q.rot, label:q.label, part:q.part, unit:q.unit, room:q.room, grain:q.grain, joined:q.joined, oversize:!!q.oversize }; });
        return { used:Math.round(b.used/(STOCK[0]*STOCK[1])*100), placed }; });
      return { key:g.key, board:g.material, t:g.t, shade:g.shade, front:g.front, grain:g.pieces.some(p=>p.grain), joined:g.pieces.filter(p=>p.joined).length,
        pieces:g.pieces.length, sheets:best.sheets, yieldPct:best.yieldPct, method:best.method, generic, layouts,
        areaSqft:Math.round(g.pieces.reduce((a,p)=>a+p.w*p.h, 0)/92903*10)/10, oversize:layouts.reduce((a,l)=>a+l.placed.filter(q=>q.oversize).length, 0) };
    }).sort((a,b)=>b.sheets-a.sheets || b.pieces-a.pieces);
    // what could be cut on fewer sheets. One shade cut on two boards (a unit's grade sets its board) first: all on the
    // better board, when that takes fewer sheets; then a sheet bought for a few pieces
    const advice=[], shadeName=g=>g.shade==='Liner' ? 'carcass panels' : g.shade==='plain' ? 'backs' : g.shade, cap=t=>t[0].toUpperCase()+t.slice(1);
    const RANK=b=>/BWP|marine/i.test(b) ? 5 : /BWR/i.test(b) ? 4 : /HDHMR/i.test(b) ? 3 : /MR plywood|\bMDF\b/i.test(b) ? 2 : /Pre-?laminated/i.test(b) ? 1 : 0;
    const byShade={}, merged=new Set(); out.filter(g=>g.shade!=='plain').forEach(g=>{ const k=g.shade+'|'+g.t; (byShade[k]=byShade[k]||[]).push(g); });
    Object.values(byShade).filter(l=>l.length>1).forEach(l=>{
      const top=l.slice().sort((a,b)=>RANK(b.board)-RANK(a.board))[0], now=l.reduce((a,g)=>a+g.sheets, 0);
      const together=planGroup(l.flatMap(g=>groups[g.key].pieces)).sheets; if(together>=now) return;
      l.forEach(g=>merged.add(g));
      const nm=shadeName(top), are=/s$/.test(nm) ? 'are' : 'is';
      advice.push(`${cap(nm)} ${are} cut on ${l.map(g=>`${g.board} (${g.pieces} piece${g.pieces>1?'s':''}, ${g.sheets} sheet${g.sheets>1?'s':''})`).join(' and ')}: all on ${top.board}, the better board, ${together} sheet${together>1?'s':''} would do, ${now-together} fewer. The factory weighs the board's price.`); });
    out.forEach(g=>{ const last=g.layouts[g.layouts.length-1]; if(!last || last.used>=25 || merged.has(g)) return;
      const n=last.placed.length, few=`${n} piece${n===1 ? '' : 's'}`;
      advice.push(g.sheets===1 ? `${cap(shadeName(g))} on ${g.board} ${g.t} mm: a whole sheet for ${few} (${last.used}% used). An offcut from the factory's stock of that shade would save it.`
        : `${cap(shadeName(g))} on ${g.board} ${g.t} mm: the last of ${g.sheets} sheets holds ${few} (${last.used}% used). An offcut, or a slightly smaller part, saves it.`); });
    const sheets=out.reduce((a,g)=>a+g.sheets, 0), genericSheets=out.reduce((a,g)=>a+g.generic, 0);
    return { stock:STOCK.slice(), kerf:KERF, trim:TRIM, joint:JOINT, groups:out, sheets, genericSheets, saved:genericSheets-sheets,
      pieces:out.reduce((a,g)=>a+g.pieces, 0), advice, where };
  }
  // a sheet drawn: its pieces at scale, labelled, grain hatched
  function sheetSvg(g, i, wPx){
    const L=g.layouts[i], s=(wPx||260)/STOCK[0], H=Math.round(STOCK[1]*s), esc=x=>String(x==null?'':x).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
    return `<svg viewBox="0 0 ${Math.round(STOCK[0]*s)} ${H}" width="${Math.round(STOCK[0]*s)}" height="${H}" style="background:#f4f1ea;border:1px solid #d9d4c8;border-radius:3px">
      ${L.placed.map(q=>`<g><title>${esc(`${q.label} · ${q.part} · ${q.rot ? q.h+' x '+q.w : q.w+' x '+q.h} mm${q.grain ? ' · grain along the sheet' : ''}${q.joined ? ' · joined' : ''}`)}</title>
        <rect x="${(q.x*s).toFixed(1)}" y="${(q.y*s).toFixed(1)}" width="${Math.max(1, q.w*s).toFixed(1)}" height="${Math.max(1, q.h*s).toFixed(1)}" fill="${q.oversize ? '#fde2df' : g.front ? '#dfe8f5' : '#ffffff'}" stroke="#284180" stroke-width="0.6"/>
        ${q.grain ? `<path d="${Array.from({ length:Math.max(1, Math.floor(q.h*s/5)) }, (_, k)=>`M${(q.x*s+2).toFixed(1)} ${(q.y*s+4+k*5).toFixed(1)}h${Math.max(0, q.w*s-4).toFixed(1)}`).join('')}" stroke="#b7a794" stroke-width="0.5"/>` : ''}
        ${q.w*s>34 && q.h*s>10 ? `<text x="${(q.x*s+3).toFixed(1)}" y="${(q.y*s+9).toFixed(1)}" font-size="7" font-family="Lato,Arial" fill="#1b2230">${esc(q.label)}</text>` : ''}</g>`).join('')}</svg>`;
  }
  window.SCCutOpt={ plan, sheetSvg, STOCK, KERF, TRIM, JOINT, stockLabel:'8 x 4 ft (2440 x 1220 mm)' };
})();
