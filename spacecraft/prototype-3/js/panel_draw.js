/* ===================== js/panel_draw.js: wall panels drawn by hand =====================
   PD, 11 Dec 2026: "TV units where there are beaded panels, like curved panels and curved beads ... We need to be able to
   create the ability to freehand create those kinds of things in spacecraft V3". The plan and PD's decisions are in
   docs/29_drawn_panels.md.
   - The designer opens a wall's elevation (a room's panel, Draw wall panels) and draws its panels: a rectangle (its
     corners rounded or square), an arch, a half round, a circle, or an outline point by point. Any side of an outline
     turns into an arc by dragging its middle. Everything snaps to the TV, the units, the doors and windows, the wall's
     ends, the floor, the skirting, the ceiling, the other panels and a 10 mm grid.
   - A panel's fill: a plain board, vertical or horizontal beads, flutes, or curved beads (ring inside ring, following its
     outline), each in a catalogue shade, the beads in their own; a cove light along its top, top and sides or all round;
     a frame in brass or black; how far it stands off the wall.
   - Kept on the room it is drawn in (its 'panels'), saved with the design (design.panels, js/homes.js) and drawn in the
     plan as a band on its wall, in the elevation whole, and in 3D for real (js/panel3d.js).
   - Priced as made to order, an estimate, never a catalogue price (PD, 11 Dec 2026): the board it is cut from (its
     bounding rectangle) times the list rate of the catalogue panel it is closest to, curved beads at 1.5 times the bead
     rate, a cove light by the metre (RATES below). It goes in the quote as woodwork, said to be an estimate, and keeps
     the price it was drawn at (the kept prices rule) until it is changed.
   Off in the deployed build (window.SC_DEPLOY): a trial on this Mac. The engine run headless (engine/canvas.cjs) loads it
   for the price, so a home with drawn panels prices there as here.
   SCPanels.open(room, side)  .list(room)  .dump()  .load(list, opt)  .units()  .quoteItems()  .total()  .geom  .rates() */
(function(){
  if(window.SC_DEPLOY) return;
  const HEADLESS=!!window.SC_HEADLESS;
  const MMF=304.8;                                    // mm a foot
  const SKIRT=100, GRID=10;                           // the skirting's height and the snap grid, mm
  const HTmm=()=>((typeof WALL_T==='number' ? WALL_T : 0.42)/2)*MMF;
  const WALLHmm=()=>(typeof WALL_H==='number' ? WALL_H : 9)*MMF;
  const SIDES={ T:'Top wall', R:'Right wall', B:'Bottom wall', L:'Left wall' };
  const FILLS={ plain:'Plain board', beads:'Vertical beads', hbeads:'Horizontal beads', flutes:'Flutes', curved:'Curved beads' };
  const SHAPES={ rect:'Panel', arch:'Arch', half:'Half round', circle:'Circle', outline:'Panel' };
  const COVES={ none:'None', top:'Along the top', topsides:'Top and sides', all:'All round' };
  const FRAMES={ none:'None', brass:'Brass', black:'Black metal' };
  const inr=n=>'₹'+Math.round(n||0).toLocaleString('en-IN');
  const esc=t=>String(t==null ? '' : t).replace(/[&<>"]/g, c=>({ '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;' })[c]);
  const clone=o=>JSON.parse(JSON.stringify(o));
  const uid=()=>'pn-'+Date.now().toString(36)+Math.random().toString(36).slice(2, 6);

  /* ---------------- the outline: points with bulges ----------------
     A panel's outline is its points [{ u, v, b }] in mm on the wall's face (u along it from the room's inside corner on
     the left as you face it, v up from the floor). b is the side from this point to the next as an arc: its rise over
     half its chord (0 straight, 1 a half circle), positive to the right of the way it runs. */
  function arcTo(p1, p2, b, out){
    const dx=p2[0]-p1[0], dy=p2[1]-p1[1], c=Math.hypot(dx, dy);
    if(Math.abs(b)<1e-4 || c<1e-6){ out.push([p2[0], p2[1]]); return; }
    const half=c/2, s=b*half, nx=dy/c, ny=-dx/c, mx=(p1[0]+p2[0])/2, my=(p1[1]+p2[1])/2;
    const R=(half*half+s*s)/(2*Math.abs(s)), ax=mx+nx*s, ay=my+ny*s, cx=ax-nx*Math.sign(s)*R, cy=ay-ny*Math.sign(s)*R;
    const a0=Math.atan2(p1[1]-cy, p1[0]-cx), sweep=4*Math.atan(Math.abs(b));
    const at=k=>{ const a=a0+k*sweep/2; return Math.hypot(cx+R*Math.cos(a)-ax, cy+R*Math.sin(a)-ay); }, dir=at(1)<at(-1) ? 1 : -1;
    const n=Math.min(180, Math.max(6, Math.ceil(sweep/(Math.PI/60)), Math.ceil(R*sweep/30)));
    for(let i=1;i<=n;i++){ const a=a0+dir*sweep*i/n; out.push(i===n ? [p2[0], p2[1]] : [cx+R*Math.cos(a), cy+R*Math.sin(a)]); }
  }
  // the outline as a polygon, anticlockwise (v up), each point with the side it came from
  function poly(pts){
    if(!pts || pts.length<2) return [];
    const out=[[pts[0].u, pts[0].v]];
    pts.forEach((p, i)=>{ const q=pts[(i+1)%pts.length]; arcTo([p.u, p.v], [q.u, q.v], p.b||0, out); });
    out.pop();
    const P=out.filter((p, i)=>{ const q=out[(i+1)%out.length]; return Math.hypot(p[0]-q[0], p[1]-q[1])>0.01; });
    return area(P)<0 ? P.reverse() : P;
  }
  function area(P){ let a=0; for(let i=0;i<P.length;i++){ const p=P[i], q=P[(i+1)%P.length]; a+=p[0]*q[1]-q[0]*p[1]; } return a/2; }
  function bbox(P){ let u0=Infinity, u1=-Infinity, v0=Infinity, v1=-Infinity; P.forEach(([u, v])=>{ if(u<u0) u0=u; if(u>u1) u1=u; if(v<v0) v0=v; if(v>v1) v1=v; }); return { u0, u1, v0, v1, w:u1-u0, h:v1-v0 }; }
  function inside(P, u, v){ let c=false; for(let i=0, j=P.length-1;i<P.length;j=i++){ const a=P[i], b=P[j]; if((a[1]>v)!==(b[1]>v) && u<(b[0]-a[0])*(v-a[1])/(b[1]-a[1])+a[0]) c=!c; } return c; }
  // where a line across the panel is inside it: k=0 a vertical line u=c (the v spans), k=1 a horizontal one v=c (the u spans)
  function spans(P, k, c){
    const o=1-k, xs=[];
    for(let i=0;i<P.length;i++){ const a=P[i], b=P[(i+1)%P.length], ua=a[k], ub=b[k];
      if((ua<=c && ub>c) || (ub<=c && ua>c)){ const t=(c-ua)/(ub-ua); xs.push(a[o]+t*(b[o]-a[o])); } }
    xs.sort((x, y)=>x-y); const out=[]; for(let i=0;i+1<xs.length;i+=2) if(xs[i+1]-xs[i]>1) out.push([xs[i], xs[i+1]]); return out;
  }
  // the lines of a fill: straight beads, flutes' ridges, or the curved beads' rings, each [[u, v], ...] (mm)
  function fillLines(p, P){
    P=P || poly(p.pts); if(P.length<3) return [];
    const f=p.fill||{}, kind=f.kind||'plain', bead=f.bead||20, gap=f.gap!=null ? f.gap : 5, pitch=Math.max(6, bead+gap), B=bbox(P), out=[];
    if(kind==='beads' || kind==='flutes'){ const n=Math.floor(B.w/pitch), s=B.u0+(B.w-n*pitch)/2+pitch/2;
      for(let i=0;i<n;i++){ const u=s+i*pitch; spans(P, 0, u).forEach(([a, b])=>out.push([[u, a], [u, b]])); } }
    else if(kind==='hbeads'){ const n=Math.floor(B.h/pitch), s=B.v0+(B.h-n*pitch)/2+pitch/2;
      for(let i=0;i<n;i++){ const v=s+i*pitch; spans(P, 1, v).forEach(([a, b])=>out.push([[a, v], [b, v]])); } }
    else if(kind==='curved') return rings(P, bead, pitch);
    return out;
  }
  // curved beads: the outline taken in ring by ring. A panel standing on a straight bottom (an arch, a half round, a
  // rectangle) keeps its rings open there, so they end on its base; a circle's are closed
  function rings(P, bead, pitch){
    const B=bbox(P), n=P.length, out=[];
    let bi=-1; for(let i=0;i<n;i++){ const a=P[i], b=P[(i+1)%n]; if(Math.abs(a[1]-B.v0)<1 && Math.abs(b[1]-B.v0)<1 && b[0]-a[0]>B.w*0.2){ bi=i; break; } }
    const open=bi>=0, line=open ? Array.from({ length:n }, (_, k)=>P[(bi+1+k)%n]) : P.slice();   // open: from the base's right end round to its left
    const m=line.length, nrm=[];
    for(let i=0;i<m;i++){ const prev=line[(i-1+m)%m], next=line[(i+1)%m], cur=line[i];
      const e1=open && i===0 ? null : [cur[0]-prev[0], cur[1]-prev[1]], e2=open && i===m-1 ? null : [next[0]-cur[0], next[1]-cur[1]];
      const nl=e=>{ const l=Math.hypot(e[0], e[1])||1; return [-e[1]/l, e[0]/l]; };   // the left of the way it runs: inward on an anticlockwise outline
      let a=e1 ? nl(e1) : null, b=e2 ? nl(e2) : null; if(!a) a=b; if(!b) b=a;
      let x=a[0]+b[0], y=a[1]+b[1]; const l=Math.hypot(x, y)||1; x/=l; y/=l; const cos=Math.max(0.35, x*a[0]+y*a[1]); nrm.push([x/cos, y/cos]); }
    const maxIn=open ? Math.min(B.w/2, B.h) : Math.min(B.w, B.h)/2;
    for(let d=bead/2+2; d<maxIn-bead/2; d+=pitch){
      let ring=line.map((q, i)=>[q[0]+nrm[i][0]*d, q[1]+nrm[i][1]*d]);
      if(open){ ring[0]=[line[0][0]-d, B.v0]; ring[m-1]=[line[m-1][0]+d, B.v0]; if(ring[m-1][0]>=ring[0][0]-bead) break;
        ring=ring.filter((q, i)=>i===0 || i===m-1 || (q[1]>B.v0+bead/2 && inside(P, q[0], q[1]))); }
      else { ring=ring.filter(q=>inside(P, q[0], q[1])); if(ring.length<6) break; ring.push(ring[0]); }
      if(ring.length>=3) out.push(ring); }
    return out;
  }
  // the outline's sides a cove light runs along, and their length (mm)
  function litEdges(p, P){
    P=P || poly(p.pts); const mode=p.cove||'none', out=[]; let len=0; if(mode==='none' || P.length<3) return { edges:out, len };
    for(let i=0;i<P.length;i++){ const a=P[i], b=P[(i+1)%P.length], l=Math.hypot(b[0]-a[0], b[1]-a[1]); if(l<0.5) continue;
      const ny=-(b[0]-a[0])/l, nx=(b[1]-a[1])/l;   // outward: the right of the way an anticlockwise outline runs
      const on=mode==='all' || (mode==='top' && ny>0.35) || (mode==='topsides' && ny>-0.35);
      if(on){ out.push([a, b, [nx, ny]]); len+=l; } }
    return { edges:out, len };
  }
  // how deep a panel stands: the board, the beads on it, and how far it stands off the wall (mm)
  function build(p){ const f=p.fill||{}, kind=f.kind||'plain', bead=f.bead||20;
    const board=kind==='plain' ? 18 : kind==='flutes' ? 18 : 12, relief=kind==='flutes' ? 4 : (kind==='plain' ? 0 : bead/2), off=p.off!=null ? p.off : (p.cove && p.cove!=='none' ? 40 : 0);
    return { board, relief, off, depth:off+board+relief }; }

  /* ---------------- the shapes, made from a box the designer drags ---------------- */
  function shape(kind, u0, v0, w, h, r){
    w=Math.max(20, w); h=Math.max(20, h);
    if(kind==='half') return [{ u:u0, v:v0, b:0 }, { u:u0+w, v:v0, b:Math.min(2.5, 2*h/w) }];
    if(kind==='circle'){ const d=Math.min(w, h), vc=v0+d/2; return [{ u:u0, v:vc, b:1 }, { u:u0+d, v:vc, b:1 }]; }
    if(kind==='arch'){ const rise=Math.min(w/2, h), sv=v0+h-rise; return [{ u:u0, v:v0, b:0 }, { u:u0+w, v:v0, b:0 }, { u:u0+w, v:sv, b:2*rise/w }, { u:u0, v:sv, b:0 }]; }
    r=Math.max(0, Math.min(r||0, w/2, h/2)); const t=Math.tan(Math.PI/8);
    if(!r) return [{ u:u0, v:v0, b:0 }, { u:u0+w, v:v0, b:0 }, { u:u0+w, v:v0+h, b:0 }, { u:u0, v:v0+h, b:0 }];
    return [{ u:u0+r, v:v0, b:0 }, { u:u0+w-r, v:v0, b:t }, { u:u0+w, v:v0+r, b:0 }, { u:u0+w, v:v0+h-r, b:t }, { u:u0+w-r, v:v0+h, b:0 }, { u:u0+r, v:v0+h, b:t }, { u:u0, v:v0+h-r, b:0 }, { u:u0, v:v0+r, b:t }];
  }

  /* ---------------- the price: made to order, an estimate ---------------- */
  // each fill's rate from the catalogue panel it is closest to, at that panel's built size, on the catalogue loaded (its
  // list prices); the numbers PD saw in the plan stand in where the catalogue lacks one, said to be assumed
  const BASIS={
    bead:{ code:'WP-BEADED-PANEL-COVE', name:'the beaded panel', how:'slope', fallback:13018 },
    pu:{ code:'WP-BEADED-DADO-DUCO', name:'the beaded dado in PU', how:'area', fallback:26644 },
    flute:{ code:'E3-FLUTED-PANELLING', name:'the fluted panelling', how:'area', fallback:7625 },
    plain:{ code:'WP-VP-SQ', name:'the plain wall panel', how:'area', fallback:6423 } };
  const CURVE=1.5, COVE_FALLBACK=1183;                 // curved beads: PD, 11 Dec 2026; the cove by the metre: the beaded panel's LED line
  let _rates=null, _ratesKey=null;
  function itemFor(code){ if(typeof MODULES==='undefined') return null; for(const k in MODULES){ const h=(MODULES[k]||{}).hl; if(h && h.code===code) return h; } return null; }
  function priceAt(h){ const s=h.sizes||{}, at=s.at||[], w=(s.w||{}).built||h.w_mm; const hit=at.find(a=>a[0]===w); return hit ? hit[1] : (h.price || h.est_mrp || null); }
  function rates(){
    const rel=(window.HL_CATALOGUE && HL_CATALOGUE.release) || {}, key=String(rel.id||'')+':'+String(rel.at||'')+':'+(typeof MODULES!=='undefined' ? Object.keys(MODULES).length : 0);
    if(_rates && _ratesKey===key) return _rates;
    const R={};
    Object.entries(BASIS).forEach(([k, B])=>{ const h=itemFor(B.code); let rate=null, ratio=null, size='';
      try{ if(h){ const s=h.sizes||{}, wb=(s.w||{}).built||h.w_mm, hb=(s.h||{}).built||h.h_mm, at=(s.at||[]).slice().sort((a, b)=>a[0]-b[0]), p=priceAt(h);
        if(B.how==='slope' && at.length>1 && hb){ const a=at[0], z=at[at.length-1]; rate=(z[1]-a[1])/(z[0]-a[0])*1e6/hb; }
        else if(p && wb && hb) rate=p/(wb*hb/1e6);
        if(p && h.cost && h.cost.full) ratio=h.cost.full/p;
        size=`${wb} x ${hb} mm, ${inr(p)}`; } }catch(e){ rate=null; }
      R[k]={ rate:Math.round(rate || B.fallback), code:B.code, name:B.name, size, assumed:!rate, ratio }; });
    // the cove: the beaded panel's own LED profile line, at its price (its cost over its metres, times its price over its cost)
    let cove=null; try{ const h=itemFor('WP-BEADED-PANEL-COVE'), line=h && (h.bom||[]).find(l=>/LED strip|profile/i.test(l[1]||'') && l[3]==='m'), p=h && priceAt(h);
      if(line && h.cost && h.cost.by && h.cost.by.profile && h.cost.full && p) cove=h.cost.by.profile/line[2]*p/h.cost.full; }catch(e){}
    R.cove={ rate:Math.round(cove || COVE_FALLBACK), assumed:!cove, name:'the beaded panel\'s LED profile' };
    _ratesKey=key; return (_rates=R);
  }
  const isPU=fk=>{ const f=(typeof FINISHES!=='undefined' && FINISHES[fk]) || {}; return /\bPU\b|duco|lacquer/i.test(String(f.n||'')+' '+String(fk||'')); };
  function estimate(p){
    const P=poly(p.pts); if(P.length<3) return { price:0, cost:null, basis:'', area:0 };
    const R=rates(), B=bbox(P), m2=B.w*B.h/1e6, kind=(p.fill||{}).kind||'plain';
    const key=kind==='flutes' ? 'flute' : kind==='plain' ? 'plain' : (isPU(p.fin) || isPU(p.bfin)) ? 'pu' : 'bead', r=R[key];
    const factor=kind==='curved' ? CURVE : 1, cove=litEdges(p, P).len/1000;
    const board=m2*r.rate*factor, light=cove*R.cove.rate, price=Math.round(board+light);
    const sqm=m2.toFixed(2);
    const basis=`${sqm} sq m (the ${Math.round(B.w)} x ${Math.round(B.h)} mm board it is cut from) at ${r.name}'s rate, ${inr(r.rate)} a sq m${factor!==1 ? `, curved beads at ${factor} times` : ''}${r.assumed ? ' (assumed: not in this catalogue)' : ''}${cove ? `; a cove light ${cove.toFixed(1)} m at ${inr(R.cove.rate)} a metre${R.cove.assumed ? ' (assumed)' : ''}` : ''}`;
    return { price, cost:r.ratio ? Math.round(price*r.ratio) : null, basis, area:+sqm, from:r.code, cove:+cove.toFixed(2) };
  }
  function nameOf(p){ const P=poly(p.pts), B=bbox(P), kind=(p.fill||{}).kind||'plain';
    const what=kind==='plain' ? 'panel' : kind==='flutes' ? 'fluted panel' : kind==='curved' ? 'panel with curved beads' : 'beaded panel';
    const sh=p.shape==='arch' ? 'Arched ' : p.shape==='half' ? 'Half round ' : p.shape==='circle' ? 'Round ' : '';
    return `${sh ? sh+what : what[0].toUpperCase()+what.slice(1)}${p.cove && p.cove!=='none' ? ' with a cove light' : ''}, ${(B.w/1000).toFixed(2)} x ${(B.h/1000).toFixed(2)} m`; }
  // a panel changed is priced on today's release; one not changed keeps its price (PD, 22 Oct 2026: kept prices)
  function reprice(p){ const e=estimate(p), rel=(window.HL_CATALOGUE && HL_CATALOGUE.release) || {};
    p.price=e.price; p.cost=e.cost; p.basis=e.basis; p.area=e.area; p.from=e.from; p.release=rel.id!=null ? rel.id : null; return p; }

  /* ---------------- the store: on the rooms ---------------- */
  const roomsAll=()=>typeof layer!=='undefined' ? layer.find('.room') : [];
  function list(room){ return (room && room.getAttr('panels')) || []; }
  function setList(room, L){ room.setAttr('panels', L && L.length ? L : null); }
  function all(){ const out=[]; roomsAll().forEach(r=>list(r).forEach(p=>out.push({ room:r, p }))); return out; }
  function dump(){ const out=[]; roomsAll().forEach(r=>list(r).forEach(p=>out.push(Object.assign(clone(p), { room:r.getAttr('roomLabel')||'', rid:r.getAttr('rid')||undefined })))); return out.length ? out : undefined; }
  function load(L, opt){
    roomsAll().forEach(r=>setList(r, null)); window.SC_PANELS_KEEP=null;
    (L||[]).forEach(x=>{ const r=roomsAll().find(q=>(x.rid && q.getAttr('rid')===x.rid)) || roomsAll().find(q=>q.getAttr('roomLabel')===x.room);
      if(!r) return; const p=clone(x); delete p.room; delete p.rid; if(opt && opt.fresh) reprice(p); else if(p.price==null) reprice(p);
      setList(r, list(r).concat([p])); });
    drawBands(); }
  function total(){ return all().reduce((t, x)=>t+(x.p.price||0), 0); }
  // the panels as woodwork in the quote's totals (js/editor.js quoteTotals)
  function units(){ return all().map(({ p })=>({ price:p.price||0, cost:p.cost||null, appliance:false, furnishing:false, service:false, estimate:true })); }
  // the customer's quotation, room by room (js/quote_summary.js itemsByRoom)
  function quoteItems(){ return all().map(({ room, p })=>{ const B=bbox(poly(p.pts));
    return { g:room, d:null, kind:'panel', asm:'panels', part:`${nameOf(p)}, made to order (estimated)`, price:p.price||0, estimate:true, basis:p.basis, size:`${Math.round(B.w)} × ${Math.round(build(p).depth)} × ${Math.round(B.h)}` }; }); }

  window.SCPanels={ list, dump, load, units, quoteItems, total, rates, estimate, nameOf, open:(room, side)=>open(room, side),
    geom:{ poly, bbox, area, inside, spans, fillLines, litEdges, build, shape, arcTo }, all };

  // the quote's lines and the room panel, as the other parts of the canvas extend them (js/hl_reveal.js)
  if(typeof window.buildQuoteData==='function'){ const _bq=window.buildQuoteData;
    window.buildQuoteData=function(){ const by=_bq.apply(this, arguments);
      all().forEach(({ room, p })=>{ const k=room.getAttr('roomLabel')||'Other';
        (by[k]=by[k]||[]).push({ name:nameOf(p)+', made to order', mat:'Estimated: '+(p.basis||''), price:p.price||0, kind:'mod', cat:'modular', parts:1, estimate:true }); });
      return by; }; }
  if(typeof window.clearDesign==='function'){ const _cd=window.clearDesign;
    window.clearDesign=function(){ const r=_cd.apply(this, arguments); roomsAll().forEach(q=>setList(q, null)); drawBands(); return r; }; }
  if(HEADLESS) return;

  /* ---------------- the plan: a band on each wall a panel stands on ---------------- */
  let PL=null, _bandsDue=false;
  function sideGeo(room, side){ const r={ x:room.x(), y:room.y(), w:room.width(), h:room.height() }, ht=HTmm()/MMF*FT, H=side==='T'||side==='B';
    const len=(H ? r.w : r.h)/FT*MMF-2*HTmm();
    // a point u (mm along the wall's inside face) and how far into the room (mm) to the plan's pixels
    const at=(u, into)=>{ const a=ht+u/MMF*FT, d=ht+into/MMF*FT;
      return side==='T' ? [r.x+a, r.y+d] : side==='B' ? [r.x+r.w-a, r.y+r.h-d] : side==='L' ? [r.x+d, r.y+r.h-a] : [r.x+r.w-d, r.y+a]; };
    const toU=px=>(side==='T' ? (px-r.x) : side==='B' ? (r.x+r.w-px) : side==='L' ? (r.y+r.h-px) : (px-r.y))/FT*MMF-HTmm();
    return { len, at, toU, r }; }
  function finCol(fk){ const f=(typeof FINISHES!=='undefined' && FINISHES[fk]) || {}; return f.col || '#8a6a4a'; }
  function drawBands(){
    if(HEADLESS) return;
    if(typeof Konva==='undefined' || typeof stage==='undefined' || typeof layer==='undefined') return;
    if(!PL){ PL=new Konva.Layer({ listening:false }); stage.add(PL); try{ PL.setZIndex(layer.getZIndex()+1); }catch(e){} }
    PL.destroyChildren();
    roomsAll().forEach(room=>list(room).forEach(p=>{ const P=poly(p.pts); if(P.length<3) return; const B=bbox(P), G=sideGeo(room, p.side), d=Math.max(60, build(p).depth);
      const a=G.at(B.u0, 0), b=G.at(B.u1, d), x=Math.min(a[0], b[0]), y=Math.min(a[1], b[1]);
      PL.add(new Konva.Rect({ x, y, width:Math.abs(b[0]-a[0]), height:Math.abs(b[1]-a[1]), fill:finCol(p.fin), opacity:0.85, stroke:'#284180', strokeWidth:1, dash:[4, 3] })); }));
    PL.batchDraw(); }
  function bandsSoon(){ if(_bandsDue) return; _bandsDue=true; requestAnimationFrame(()=>{ _bandsDue=false; drawBands(); }); }
  if(typeof layer!=='undefined' && layer.on) layer.on('draw', bandsSoon);

  /* ---------------- the room panel: what is drawn, and the way in ---------------- */
  if(typeof window.roomProps==='function'){ const _rp=window.roomProps;
    window.roomProps=function(room){ let h=_rp.apply(this, arguments); const L=list(room);
      const rows=L.map(p=>`<div class="prop-row"><span class="k" style="font-weight:400">${esc(nameOf(p))} <span style="color:#a3a7ad">· ${esc(SIDES[p.side]||'')}</span></span><span class="v">${inr(p.price)}</span></div>`).join('');
      const sec=`<div class="side-h" style="margin-top:15px">Wall panels, drawn${L.length ? ` <span style="color:var(--royal)">· ${inr(L.reduce((t, p)=>t+(p.price||0), 0))} estimated</span>` : ''}</div>${rows}
        ${L.length ? '<div style="font-size:11px;color:#8a8f96;margin:2px 0 6px">Made to order: estimates from the catalogue\'s panel rates, not catalogue prices.</div>' : ''}
        <button class="btn" style="margin-top:6px" onclick="SCPanels.open()">Draw wall panels</button>`;
      const i=h.indexOf('<button class="btn danger"'); return i>=0 ? h.slice(0, i)+sec+h.slice(i) : h+sec; }; }

  /* ---------------- the elevation: draw on the wall ---------------- */
  const S={ room:null, side:'T', tool:'select', sel:null, drag:null, draft:null, outline:null, undo:[], guides:[], el:null };
  // what stands on the wall, to snap to and to draw: its doors and windows, units, the TV and pieces against it
  function onWall(room, side){
    const G=sideGeo(room, side), out={ len:G.len, H:WALLHmm(), ops:[], units:[], pieces:[], tv:null };
    (room.openings||[]).forEach(o=>{ if(o.getAttr('side')!==side) return; const c=o.getAttr('off')/FT*MMF, w=o.getAttr('wpx')/FT*MMF;
      const H=side==='T'||side==='R'; let u0=(H ? c-w/2 : G.len+2*HTmm()-c-w/2)-HTmm();
      const door=o.getAttr('openType')!=='window', v0=door ? 0 : (o.getAttr('sill')||3)*MMF, v1=door ? (o.getAttr('dh')||7)*MMF : (o.getAttr('head')||7)*MMF;
      out.ops.push({ u0, u1:u0+w, v0, v1, door }); });
    const ext=(g, w, d)=>{ const rot=((Math.round(g.rotation())%360)+360)%360, along=(side==='T'||side==='B') ? (rot%180===0 ? w : d) : (rot%180===0 ? d : w), across=along===w ? d : w;
      const cx=g.x(), cy=g.y(), a=(side==='T'||side==='B') ? G.toU(cx) : G.toU(cy);
      const gap=side==='T' ? (cy-across*FT/2-G.r.y) : side==='B' ? (G.r.y+G.r.h-(cy+across*FT/2)) : side==='L' ? (cx-across*FT/2-G.r.x) : (G.r.x+G.r.w-(cx+across*FT/2));
      return { u0:a-along*MMF/2, u1:a+along*MMF/2, gap:gap/FT }; };
    if(typeof roomOf==='function'){
      layer.find('.modular').forEach(g=>{ if(roomOf(g)!==room) return; const def=(typeof MODULES!=='undefined' && MODULES[g.getAttr('modType')]) || {};
        const e=ext(g, g.getAttr('wft')||def.wFt||2, g.getAttr('dft')||def.depthFt||2); if(e.gap>1.2) return;
        const m=g.getAttr('mountFt')!=null ? g.getAttr('mountFt') : (def.mountFt||0), h=g.getAttr('hft')||def.heightFt||2;
        out.units.push({ u0:e.u0, u1:e.u1, v0:m*MMF, v1:(m+h)*MMF, n:String(def.n||'Unit').replace(/\s*\(.*$/, ''), tv:/^tv|tvBack|living/i.test(((def.hl||{}).role)||'') }); });
      layer.find('.sku').forEach(n=>{ if(roomOf(n)!==room) return; const K=(typeof SKUS!=='undefined' && SKUS[n.getAttr('skuId')]) || {}; if(!K.w) return;
        const e=ext(n, K.w, K.d||1); if(e.gap>1.2) return; const m=n.getAttr('mountFt')||0, h=K.h||2, nm=String(n.getAttr('skuName')||K.name||'');
        const tv=/\btv\b|television/i.test(nm+' '+n.getAttr('skuId')) && !/unit|console|cabinet|stand/i.test(nm);
        const q={ u0:e.u0, u1:e.u1, v0:m*MMF, v1:(m+h)*MMF, n:nm.split(/[,(]/)[0].slice(0, 40), tv };
        if(tv) out.tv=q; else out.pieces.push(q); }); }
    return out; }
  // the wall with the TV, else the longest wall with no door or window
  function bestSide(room){ let best='T', score=-1;
    ['T', 'R', 'B', 'L'].forEach(s=>{ const W=onWall(room, s), sc=(W.tv ? 1e6 : 0)+(W.units.some(u=>u.tv) ? 5e5 : 0)+W.len-(W.ops.length ? 3000 : 0); if(sc>score){ score=sc; best=s; } }); return best; }

  function open(room, side){
    room=room || (typeof selected!=='undefined' && selected && selected.hasName && selected.hasName('room') ? selected : null);
    if(!room){ const tvRoom=roomsAll().find(r=>/living/i.test((r.getAttr('rtype')||'')+' '+(r.getAttr('roomLabel')||''))); room=tvRoom || roomsAll()[0]; }
    if(!room) return;
    S.room=room; S.side=side || bestSide(room); S.zoom=1; S.cx=null; S.cy=null; S.sel=null; S.tool='select'; S.undo=[]; S.outline=null; S.draft=null;
    if(!S.el) mount();
    S.el.style.display='flex'; paint(); }
  function close(){ if(!S.el) return; S.el.style.display='none'; S.outline=null; S.draft=null;
    drawBands(); if(typeof updateSummary==='function') try{ updateSummary(); }catch(e){}
    if(typeof renderProps==='function') try{ renderProps(); }catch(e){}
    if(typeof refresh3DIfActive==='function') try{ refresh3DIfActive(); }catch(e){} }
  function mine(){ return list(S.room).filter(p=>p.side===S.side); }
  function snapshotUndo(){ S.undo.push(clone(list(S.room))); if(S.undo.length>60) S.undo.shift(); }
  function commit(L){ setList(S.room, L); drawBands(); }
  function undo(){ const L=S.undo.pop(); if(!L) return; setList(S.room, L); S.sel=null; paint(); }
  function shades(){ const FN=typeof FINISHES!=='undefined' ? FINISHES : {}, used=new Set();
    if(typeof roomOf==='function') layer.find('.modular').forEach(g=>{ if(roomOf(g)===S.room && g.getAttr('finish')) used.add(g.getAttr('finish')); });
    const light=c=>{ const n=parseInt(String(c||'#888').slice(1), 16); return (0.2126*(n>>16&255)+0.7152*(n>>8&255)+0.0722*(n&255))/255; };
    const ok=k=>{ const f=FN[k]||{}; return f.n && !/white|whitewash|frosty|snow/i.test(f.n+' '+k) && light(f.col)<0.9 && !/glass|mirror/i.test(f.n); };
    // a kitchen style's two-tone shades (ks:) are a style's, not a board's; one of each name
    const keys=Object.keys(FN).filter(k=>ok(k) && !/^ks:/.test(k)), first=[...used].filter(ok), seen=new Set();
    return first.concat(keys.filter(k=>!used.has(k)).sort((a, b)=>String(FN[a].n).localeCompare(String(FN[b].n)))).filter(k=>{ const n=FN[k].n; if(seen.has(n)) return false; seen.add(n); return true; }).map(k=>[k, FN[k].n]); }
  function defaultFin(){ const W=onWall(S.room, S.side); let fk=null;
    if(typeof roomOf==='function') layer.find('.modular').forEach(g=>{ if(!fk && roomOf(g)===S.room && g.getAttr('finish')) fk=g.getAttr('finish'); });
    const sh=shades(); if(fk && sh.some(s=>s[0]===fk)) return fk; const wood=sh.find(s=>/walnut|teak|oak/i.test(s[1])); return (wood||sh[0]||['walnut'])[0]; }

  function mount(){
    const el=document.createElement('div'); el.id='pnDraw'; S.el=el;
    el.innerHTML=`<style>
      #pnDraw{ position:fixed; inset:0; z-index:100004; background:rgba(20,24,32,.55); display:none; align-items:stretch; justify-content:center; font:13px Lato,Arial,sans-serif; color:#1c1e24; }
      #pnDraw .pn-box{ margin:22px; flex:1; background:#fff; border-radius:14px; display:flex; flex-direction:column; overflow:hidden; box-shadow:0 20px 60px rgba(0,0,0,.35); }
      #pnDraw .pn-top{ display:flex; align-items:center; gap:10px; padding:10px 14px; border-bottom:1px solid #eceef1; flex-wrap:wrap; }
      #pnDraw .pn-t{ font-weight:900; color:#284180; font-size:15px; margin-right:6px; }
      #pnDraw .pn-seg{ display:inline-flex; border:1px solid #d8dde5; border-radius:8px; overflow:hidden; }
      #pnDraw .pn-seg b{ padding:5px 10px; cursor:pointer; font-weight:700; font-size:12px; color:#4a4f57; border-right:1px solid #eceef1; user-select:none; }
      #pnDraw .pn-seg b:last-child{ border-right:0; } #pnDraw .pn-seg b.on{ background:#284180; color:#fff; }
      #pnDraw .pn-x{ margin-left:auto; display:flex; gap:8px; }
      #pnDraw button{ font:700 12px Lato,Arial,sans-serif; border-radius:8px; border:1px solid #d8dde5; background:#fff; padding:6px 12px; cursor:pointer; }
      #pnDraw button.pr{ background:#284180; color:#fff; border-color:#284180; }
      #pnDraw .pn-main{ flex:1; display:flex; min-height:0; }
      #pnDraw .pn-cv{ flex:1; position:relative; background:#f6f7f9; min-width:0; }
      #pnDraw svg{ width:100%; height:100%; display:block; touch-action:none; }
      #pnDraw .pn-side{ width:290px; border-left:1px solid #eceef1; padding:12px 14px; overflow:auto; }
      #pnDraw .pn-h{ font-weight:900; color:#284180; margin:12px 0 6px; font-size:12px; letter-spacing:.06em; text-transform:uppercase; }
      #pnDraw .pn-r{ display:flex; align-items:center; justify-content:space-between; gap:8px; margin:5px 0; }
      #pnDraw .pn-r input,#pnDraw .pn-r select{ width:110px; font:12px Lato,Arial,sans-serif; padding:4px 6px; border:1px solid #d8dde5; border-radius:6px; }
      #pnDraw .pn-r select{ width:150px; }
      #pnDraw .pn-g{ display:grid; grid-template-columns:1fr 1fr; gap:6px 10px; }
      #pnDraw .pn-g label{ font-size:11px; color:#646363; display:flex; flex-direction:column; gap:2px; } #pnDraw .pn-g input{ width:100%; font:12px Lato; padding:4px 6px; border:1px solid #d8dde5; border-radius:6px; box-sizing:border-box; }
      #pnDraw .pn-est{ background:#FAF9F5; border:1px dashed #d8d5cf; border-radius:10px; padding:10px; margin-top:10px; font-size:12px; line-height:1.5; }
      #pnDraw .pn-est b{ color:#284180; font-size:15px; }
      #pnDraw .pn-hint{ position:absolute; left:12px; bottom:10px; background:rgba(255,255,255,.92); border-radius:8px; padding:6px 10px; font-size:12px; color:#4a4f57; pointer-events:none; }
      #pnDraw .pn-list div{ display:flex; justify-content:space-between; gap:8px; padding:4px 0; border-bottom:1px solid #f0f1f3; cursor:pointer; font-size:12px; } #pnDraw .pn-list div.on{ color:#284180; font-weight:700; }
    </style>
    <div class="pn-box"><div class="pn-top"><span class="pn-t">Draw wall panels</span><span class="pn-room"></span>
      <span class="pn-seg pn-walls"></span><span class="pn-seg pn-tools"></span>
      <div class="pn-x"><button data-a="undo" title="Undo (Cmd or Ctrl+Z)">Undo</button><button class="pr" data-a="done">Done</button></div></div>
      <div class="pn-main"><div class="pn-cv"><svg></svg><div class="pn-hint"></div></div><div class="pn-side"></div></div></div>`;
    document.body.appendChild(el);
    el.addEventListener('click', e=>{ const a=e.target.closest('[data-a]'); if(!a) return; act(a.getAttribute('data-a'), a); });
    el.addEventListener('change', e=>{ const f=e.target.getAttribute('data-f'); if(f) setField(f, e.target.value); });
    const svg=el.querySelector('svg');
    svg.addEventListener('pointerdown', down); svg.addEventListener('pointermove', move); svg.addEventListener('pointerup', up); svg.addEventListener('dblclick', ()=>{ if(S.tool==='outline') finishOutline(); });
    svg.addEventListener('wheel', e=>{ e.preventDefault(); S.zoom=Math.max(0.5, Math.min(6, (S.zoom||1)*(e.deltaY<0 ? 1.12 : 1/1.12))); paint(); }, { passive:false });
    // while the drawer is open, no key reaches the canvas under it (Delete there would take the room out)
    document.addEventListener('keydown', e=>{ if(!S.el || S.el.style.display==='none') return; e.stopPropagation(); if(/INPUT|SELECT|TEXTAREA/.test((e.target||{}).tagName||'')) return;
      if(e.key==='Escape'){ if(S.outline||S.draft){ S.outline=null; S.draft=null; paint(); } else close(); e.preventDefault(); e.stopPropagation(); }
      else if((e.key==='Delete'||e.key==='Backspace') && S.sel){ act('delete'); e.preventDefault(); e.stopPropagation(); }
      else if(e.key==='Enter' && S.tool==='outline'){ finishOutline(); e.preventDefault(); }
      else if((e.metaKey||e.ctrlKey) && e.key==='z'){ undo(); e.preventDefault(); e.stopPropagation(); } }, true);
  }
  function act(a, node){
    if(a==='done') return close();
    if(a==='undo') return undo();
    if(a==='wall'){ S.side=node.getAttribute('data-v'); S.sel=null; S.outline=null; return paint(); }
    if(a==='tool'){ S.tool=node.getAttribute('data-v'); S.outline=null; S.draft=null; if(S.tool!=='select') S.sel=null; return paint(); }
    if(a==='pick'){ S.sel=node.getAttribute('data-v'); S.tool='select'; return paint(); }
    const L=list(S.room), i=L.findIndex(p=>p.id===S.sel); if(i<0) return;
    if(a==='delete'){ snapshotUndo(); L.splice(i, 1); commit(L.slice()); S.sel=null; return paint(); }
    if(a==='copy'){ snapshotUndo(); const p=clone(L[i]); p.id=uid(); const B=bbox(poly(p.pts)), W=onWall(S.room, S.side), dx=B.u1+100+B.w<=W.len ? B.w+100 : -(B.w+100); p.pts.forEach(q=>{ q.u+=dx; }); reprice(p); commit(L.concat([p])); S.sel=p.id; return paint(); }
    if(a==='mirror'){ const W=onWall(S.room, S.side), c=W.tv ? (W.tv.u0+W.tv.u1)/2 : W.len/2; snapshotUndo(); const p=clone(L[i]); p.id=uid();
      p.pts=p.pts.slice().reverse().map((q, k, A)=>({ u:2*c-q.u, v:q.v, b:A[(k+1)%A.length].b })); reprice(p); commit(L.concat([p])); S.sel=p.id; return paint(); }
  }
  function setField(f, val){
    const L=list(S.room), p=L.find(q=>q.id===S.sel); if(!p) return; snapshotUndo();
    const n=parseFloat(val), P=poly(p.pts), B=bbox(P);
    if(f==='kind') p.fill=Object.assign({}, p.fill, { kind:val });
    else if(f==='bead' && n>0) p.fill=Object.assign({}, p.fill, { bead:Math.max(6, Math.min(80, n)) });
    else if(f==='gap' && n>=0) p.fill=Object.assign({}, p.fill, { gap:Math.min(80, n) });
    else if(f==='fin') p.fin=val; else if(f==='bfin') p.bfin=val;
    else if(f==='cove') p.cove=val; else if(f==='frame') p.frame=val;
    else if(f==='off' && n>=0) p.off=Math.min(150, n);
    else if(/^[xywh]$/.test(f) && n>=0){ // move or size the panel by its board
      if(f==='x') p.pts.forEach(q=>{ q.u+=n-B.u0; }); else if(f==='y') p.pts.forEach(q=>{ q.v+=n-B.v0; });
      else if(f==='w' && n>=20){ const k=n/B.w; p.pts.forEach(q=>{ q.u=B.u0+(q.u-B.u0)*k; }); if(p.shape==='circle'){ p.pts.forEach(q=>{ q.v=B.v0+(q.v-B.v0)*k; }); } }
      else if(f==='h' && n>=20){ const k=n/B.h; p.pts.forEach(q=>{ q.v=B.v0+(q.v-B.v0)*k; }); if(p.shape==='half') p.pts[1].b=Math.min(2.5, 2*n/B.w); } }
    reprice(p); commit(L.slice()); paint(); }

  /* the drawing's frame: mm on the wall to the svg's own units (v up) */
  function view(){ const W=onWall(S.room, S.side), pad=300, z=S.zoom||1, cx=S.cx!=null ? S.cx : W.len/2, cy=S.cy!=null ? S.cy : W.H/2;
    const w=(W.len+2*pad)/z, h=(W.H+2*pad)/z; return { W, vb:[cx-w/2, -(cy+h/2), w, h] }; }
  function toMM(e){ const svg=S.el.querySelector('svg'), pt=svg.createSVGPoint(); pt.x=e.clientX; pt.y=e.clientY; const m=svg.getScreenCTM(); if(!m) return { u:0, v:0 };
    const q=pt.matrixTransform(m.inverse()); return { u:q.x, v:-q.y }; }
  function mmPerPx(){ const svg=S.el.querySelector('svg'), r=svg.getBoundingClientRect(), V=view(); return Math.max(V.vb[2]/Math.max(1, r.width), V.vb[3]/Math.max(1, r.height)); }
  // snapping: to the TV, the units, the openings, the wall, the floor, skirting and ceiling, the other panels, then the grid
  function snapLines(skipId){ const W=onWall(S.room, S.side), U=[0, W.len, W.len/2], V=[0, SKIRT, W.H];
    const add=(q, mid)=>{ U.push(q.u0, q.u1); V.push(q.v0, q.v1); if(mid){ U.push((q.u0+q.u1)/2); V.push((q.v0+q.v1)/2); } };
    if(W.tv) add(W.tv, true); W.units.forEach(q=>add(q, true)); W.ops.forEach(q=>add(q)); W.pieces.forEach(q=>add(q));
    mine().forEach(p=>{ if(p.id===skipId) return; const B=bbox(poly(p.pts)); add(B, true); });
    return { U, V }; }
  function snap(pt, skipId){ const L=snapLines(skipId), t=10*mmPerPx(); S.guides=[];
    const near=(x, arr)=>{ let best=null, d=t; arr.forEach(a=>{ const k=Math.abs(a-x); if(k<d){ d=k; best=a; } }); return best; };
    const su=near(pt.u, L.U), sv=near(pt.v, L.V);
    const u=su!=null ? su : Math.round(pt.u/GRID)*GRID, v=sv!=null ? sv : Math.round(pt.v/GRID)*GRID;
    if(su!=null) S.guides.push({ u:su }); if(sv!=null) S.guides.push({ v:sv }); return { u, v }; }
  // a box's edges snapped as a whole when it moves: whichever edge or centre lands on a line
  function snapMove(B, du, dv, skipId){ const L=snapLines(skipId), t=10*mmPerPx(); S.guides=[];
    const best=(cands, arr)=>{ let r=null, d=t; cands.forEach(([x, off])=>arr.forEach(a=>{ const k=Math.abs(a-x); if(k<d){ d=k; r={ a, off }; } })); return r; };
    const nu=best([[B.u0+du, 0], [B.u1+du, B.w], [(B.u0+B.u1)/2+du, B.w/2]], L.U), nv=best([[B.v0+dv, 0], [B.v1+dv, B.h], [(B.v0+B.v1)/2+dv, B.h/2]], L.V);
    const u0=nu ? nu.a-nu.off : Math.round((B.u0+du)/GRID)*GRID, v0=nv ? nv.a-nv.off : Math.round((B.v0+dv)/GRID)*GRID;
    if(nu) S.guides.push({ u:nu.a }); if(nv) S.guides.push({ v:nv.a }); return { du:u0-B.u0, dv:v0-B.v0 }; }

  function down(e){
    const svg=S.el.querySelector('svg'); svg.setPointerCapture(e.pointerId); const raw=toMM(e), hit=e.target.closest('[data-h]');
    if(e.button===1 || e.altKey){ S.drag={ kind:'pan', x:e.clientX, y:e.clientY, cx:view().vb[0]+view().vb[2]/2, cy:-(view().vb[1]+view().vb[3]/2) }; return; }
    if(S.tool==='outline'){ const p=snap(raw); if(!S.outline) S.outline=[];
      const f=S.outline[0]; if(f && S.outline.length>=3 && Math.hypot(p.u-f.u, p.v-f.v)<12*mmPerPx()) return finishOutline();
      S.outline.push({ u:p.u, v:p.v, b:0 }); return paint(); }
    if(S.tool!=='select'){ const p=snap(raw); S.draft={ kind:S.tool, a:p, b:p }; return paint(); }
    if(hit){ const [kind, id, k]=hit.getAttribute('data-h').split(':'), p=list(S.room).find(q=>q.id===id); if(!p) return;
      S.sel=id; snapshotUndo(); S.drag={ kind, id, k:+k, at:raw, pts:clone(p.pts) }; return paint(); }
    S.sel=null; paint(); }
  function move(e){
    const raw=toMM(e);
    if(S.drag && S.drag.kind==='pan'){ const k=mmPerPx(); S.cx=S.drag.cx-(e.clientX-S.drag.x)*k; S.cy=S.drag.cy+(e.clientY-S.drag.y)*k; return paint(); }
    if(S.draft){ S.draft.b=snap(raw); return paint(); }
    if(S.tool==='outline' && S.outline){ S.hover=snap(raw); return paint(); }
    if(!S.drag) return; const L=list(S.room), p=L.find(q=>q.id===S.drag.id); if(!p) return; const P0=S.drag.pts;
    if(S.drag.kind==='body'){ const B=bbox(poly(P0)), d=snapMove(B, raw.u-S.drag.at.u, raw.v-S.drag.at.v, p.id); p.pts=P0.map(q=>({ u:q.u+d.du, v:q.v+d.dv, b:q.b })); }
    else if(S.drag.kind==='pt'){ const s=snap(raw, p.id); p.pts=P0.map((q, i)=>i===S.drag.k ? { u:s.u, v:s.v, b:q.b } : Object.assign({}, q)); }
    else if(S.drag.kind==='arc'){ const i=S.drag.k, a=P0[i], b=P0[(i+1)%P0.length], dx=b.u-a.u, dy=b.v-a.v, c=Math.hypot(dx, dy)||1, nx=dy/c, ny=-dx/c;
      const s=(raw.u-(a.u+b.u)/2)*nx+(raw.v-(a.v+b.v)/2)*ny; let bb=s/(c/2); if(Math.abs(bb)<0.04) bb=0; if(Math.abs(Math.abs(bb)-1)<0.05) bb=Math.sign(bb);   // straight and a half circle are kept to
      p.pts=P0.map((q, k)=>k===i ? Object.assign({}, q, { b:Math.max(-2.5, Math.min(2.5, bb)) }) : Object.assign({}, q)); p.shape=p.shape==='rect' ? 'outline' : p.shape; }
    reprice(p); setList(S.room, L.slice()); paint(); }
  function up(){
    if(S.draft){ const d=S.draft; S.draft=null; const u0=Math.min(d.a.u, d.b.u), v0=Math.min(d.a.v, d.b.v), w=Math.abs(d.b.u-d.a.u), h=Math.abs(d.b.v-d.a.v);
      if(w>=60 && h>=60 || (d.kind==='half' && w>=60)){ add({ shape:d.kind, pts:shape(d.kind, u0, v0, w, d.kind==='half' && h<60 ? w/2 : h, d.kind==='rect' ? 0 : 0) }); }
      S.guides=[]; return paint(); }
    if(S.drag){ if(S.drag.kind!=='pan') drawBands(); S.drag=null; S.guides=[]; paint(); } }
  function add(p){ snapshotUndo(); const W=onWall(S.room, S.side);
    p=Object.assign({ id:uid(), side:S.side, fill:{ kind:p.shape==='half' || p.shape==='arch' ? 'curved' : 'beads', bead:20, gap:5 }, fin:defaultFin(), bfin:null, cove:'none', frame:'none', off:null, made:new Date().toISOString() }, p);
    reprice(p); commit(list(S.room).concat([p])); S.sel=p.id; S.tool='select'; }
  function finishOutline(){ const O=S.outline; S.outline=null; S.hover=null; if(!O || O.length<3){ paint(); return; }
    add({ shape:'outline', pts:O }); paint(); }

  function pathOf(P){ return P.length ? 'M'+P.map(q=>`${q[0].toFixed(1)},${(-q[1]).toFixed(1)}`).join('L')+'Z' : ''; }
  function paint(){
    if(!S.el || !S.room) return; const V=view(), W=V.W, svg=S.el.querySelector('svg'), FN=typeof FINISHES!=='undefined' ? FINISHES : {}, k=mmPerPx();
    S.el.querySelector('.pn-room').textContent=`${S.room.getAttr('roomLabel')||'Room'} · ${SIDES[S.side]}, ${(W.len/1000).toFixed(2)} m`;
    S.el.querySelector('.pn-walls').innerHTML=['T', 'R', 'B', 'L'].map(s=>{ const w=onWall(S.room, s); return `<b data-a="wall" data-v="${s}" class="${s===S.side ? 'on' : ''}" title="${SIDES[s]} as on the plan">${SIDES[s].split(' ')[0]}${w.tv ? ' · TV' : ''}${list(S.room).some(p=>p.side===s) ? ' •' : ''}</b>`; }).join('');
    S.el.querySelector('.pn-tools').innerHTML=[['select', 'Select'], ['rect', 'Rectangle'], ['arch', 'Arch'], ['half', 'Half round'], ['circle', 'Circle'], ['outline', 'Outline']].map(([t, n])=>`<b data-a="tool" data-v="${t}" class="${S.tool===t ? 'on' : ''}">${n}</b>`).join('');
    svg.setAttribute('viewBox', V.vb.map(x=>x.toFixed(1)).join(' '));
    const s=[]; const sw=1.2*k;
    s.push(`<defs><pattern id="pnHatch" width="${40}" height="${40}" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><line x1="0" y1="0" x2="0" y2="40" stroke="#c9ced6" stroke-width="${6}"/></pattern></defs>`);
    s.push(`<rect x="0" y="${-W.H}" width="${W.len}" height="${W.H}" fill="#fbfaf7" stroke="#8a8f96" stroke-width="${sw*1.5}"/>`);
    s.push(`<rect x="0" y="${-SKIRT}" width="${W.len}" height="${SKIRT}" fill="#ece6dc" stroke="none"/>`);
    W.ops.forEach(o=>s.push(`<rect x="${o.u0}" y="${-o.v1}" width="${o.u1-o.u0}" height="${o.v1-o.v0}" fill="url(#pnHatch)" stroke="#8a8f96" stroke-width="${sw}"/><text x="${(o.u0+o.u1)/2}" y="${-(o.v0+o.v1)/2}" font-size="${11*k}" text-anchor="middle" fill="#646363">${o.door ? 'Door' : 'Window'}</text>`));
    W.units.concat(W.pieces).forEach(q=>s.push(`<rect x="${q.u0}" y="${-q.v1}" width="${q.u1-q.u0}" height="${q.v1-q.v0}" fill="rgba(40,65,128,.06)" stroke="#9aa3b5" stroke-width="${sw}" stroke-dasharray="${6*k} ${4*k}"/><text x="${(q.u0+q.u1)/2}" y="${-(q.v0+q.v1)/2}" font-size="${10*k}" text-anchor="middle" fill="#7b8190">${esc(q.n)}</text>`));
    // the panels: the board in its shade, the beads or flutes drawn as they lie, the cove's glow
    mine().forEach(p=>{ const P=poly(p.pts); if(P.length<3) return; const col=(FN[p.fin]||{}).col||'#8a6a4a', bc=(FN[p.bfin||p.fin]||{}).col||col, kind=(p.fill||{}).kind||'plain', bead=(p.fill||{}).bead||20;
      const on=p.id===S.sel, d=pathOf(P), cid='pnc-'+p.id;
      litEdges(p, P).edges.forEach(([a, b, n])=>s.push(`<polygon points="${a[0]},${-a[1]} ${b[0]},${-b[1]} ${b[0]+n[0]*160},${-(b[1]+n[1]*160)} ${a[0]+n[0]*160},${-(a[1]+n[1]*160)}" fill="rgba(255,196,110,.35)"/>`));
      s.push(`<clipPath id="${cid}"><path d="${d}"/></clipPath><path d="${d}" fill="${col}" stroke="${on ? '#E71C24' : '#3b2b1d'}" stroke-width="${(on ? 2.2 : 1.2)*k}" data-h="body:${p.id}" style="cursor:move"/>`);
      // beads: each in its shade with a light along its round; flutes: the ridges in the shade on a darker ground
      const lines=fillLines(p, P); if(lines.length){ const fl=kind==='flutes', w=fl ? bead : bead*0.9;
        s.push(`<g clip-path="url(#${cid})" pointer-events="none">${fl ? `<path d="${d}" fill="rgba(0,0,0,.38)"/>` : ''}${lines.map(L=>{ const pts=L.map(q=>`${q[0].toFixed(1)},${(-q[1]).toFixed(1)}`).join(' ');
          return `<polyline points="${pts}" fill="none" stroke="${fl ? col : bc}" stroke-width="${w}" stroke-linecap="butt" stroke-linejoin="round"/><polyline points="${pts}" fill="none" stroke="rgba(0,0,0,.25)" stroke-width="${Math.max(1, w*0.12)}" transform="translate(${w*0.38} 0)"/><polyline points="${pts}" fill="none" stroke="rgba(255,255,255,.2)" stroke-width="${w*0.18}" transform="translate(${-w*0.2} 0)"/>`; }).join('')}</g>`); }
      if(p.frame && p.frame!=='none') s.push(`<path d="${d}" fill="none" stroke="${p.frame==='brass' ? '#b8913f' : '#1d1d1f'}" stroke-width="${12}" pointer-events="none"/>`);
      if(on){ const B=bbox(P);
        s.push(`<text x="${(B.u0+B.u1)/2}" y="${-B.v1-14*k}" font-size="${12*k}" text-anchor="middle" fill="#E71C24" font-weight="700">${Math.round(B.w)} x ${Math.round(B.h)} mm, ${Math.round(B.u0)} from the left, ${Math.round(B.v0)} up</text>`);
        p.pts.forEach((q, i)=>{ const n=p.pts[(i+1)%p.pts.length], A=[], seg=[[q.u, q.v]]; arcTo([q.u, q.v], [n.u, n.v], q.b||0, seg); const mid=seg[Math.floor(seg.length/2)] || [(q.u+n.u)/2, (q.v+n.v)/2];
          if(seg.length<=2){ mid[0]=(q.u+n.u)/2; mid[1]=(q.v+n.v)/2; }
          s.push(`<circle cx="${q.u}" cy="${-q.v}" r="${6*k}" fill="#fff" stroke="#E71C24" stroke-width="${1.6*k}" data-h="pt:${p.id}:${i}" style="cursor:crosshair"/>`);
          s.push(`<rect x="${mid[0]-5*k}" y="${-mid[1]-5*k}" width="${10*k}" height="${10*k}" transform="rotate(45 ${mid[0]} ${-mid[1]})" fill="#284180" data-h="arc:${p.id}:${i}" style="cursor:grab"><title>Drag to curve this side</title></rect>`); }); } });
    if(W.tv) s.push(`<rect x="${W.tv.u0}" y="${-W.tv.v1}" width="${W.tv.u1-W.tv.u0}" height="${W.tv.v1-W.tv.v0}" fill="#16181d" stroke="#000" stroke-width="${sw}" pointer-events="none"/><text x="${(W.tv.u0+W.tv.u1)/2}" y="${-(W.tv.v0+W.tv.v1)/2}" font-size="${12*k}" text-anchor="middle" fill="#cfd3da" pointer-events="none">TV</text><line x1="${(W.tv.u0+W.tv.u1)/2}" x2="${(W.tv.u0+W.tv.u1)/2}" y1="0" y2="${-W.H}" stroke="#E71C24" stroke-opacity=".25" stroke-width="${sw}" stroke-dasharray="${8*k} ${6*k}" pointer-events="none"/>`);
    // the draft and the outline being drawn
    if(S.draft){ const d=S.draft, u0=Math.min(d.a.u, d.b.u), v0=Math.min(d.a.v, d.b.v), w=Math.abs(d.b.u-d.a.u), h=Math.abs(d.b.v-d.a.v);
      if(w>5){ const P=poly(shape(d.kind, u0, v0, w, d.kind==='half' && h<60 ? w/2 : h, 0)); s.push(`<path d="${pathOf(P)}" fill="rgba(40,65,128,.12)" stroke="#284180" stroke-width="${1.5*k}" stroke-dasharray="${6*k} ${4*k}"/><text x="${u0+w/2}" y="${-(v0+Math.max(h, w/2))-12*k}" font-size="${12*k}" text-anchor="middle" fill="#284180" font-weight="700">${Math.round(w)} x ${Math.round(d.kind==='half' && h<60 ? w/2 : h)} mm</text>`); } }
    if(S.outline){ const O=S.outline.concat(S.hover ? [S.hover] : []); s.push(`<polyline points="${O.map(q=>`${q.u},${-q.v}`).join(' ')}" fill="none" stroke="#284180" stroke-width="${1.6*k}"/>`);
      S.outline.forEach((q, i)=>s.push(`<circle cx="${q.u}" cy="${-q.v}" r="${(i ? 4 : 7)*k}" fill="${i ? '#284180' : '#fff'}" stroke="#284180" stroke-width="${1.5*k}"/>`)); }
    S.guides.forEach(g=>s.push(g.u!=null ? `<line x1="${g.u}" x2="${g.u}" y1="${300}" y2="${-W.H-300}" stroke="#E71C24" stroke-width="${k}" stroke-dasharray="${5*k} ${4*k}" pointer-events="none"/>` : `<line x1="-300" x2="${W.len+300}" y1="${-g.v}" y2="${-g.v}" stroke="#E71C24" stroke-width="${k}" stroke-dasharray="${5*k} ${4*k}" pointer-events="none"/>`));
    // the wall's size
    s.push(`<text x="${W.len/2}" y="${80+14*k}" font-size="${12*k}" text-anchor="middle" fill="#646363">${Math.round(W.len)} mm</text><text x="${-40}" y="${-W.H/2}" font-size="${12*k}" text-anchor="end" fill="#646363">${Math.round(W.H)} mm</text>`);
    svg.innerHTML=s.join('');
    const hint={ select:'Click a panel to change it; drag it, its points, or the blue diamond on a side to curve that side. Scroll to zoom, Alt-drag to pan.',
      rect:'Drag a rectangle. It snaps to the TV, the units, the wall and the other panels.', arch:'Drag the arch\'s box: its top is a half circle.', half:'Drag across its base; drag up for a taller or flatter half round.',
      circle:'Drag a square: the circle fits it.', outline:'Click point by point; click the first point, double-click or press Enter to close. Curve a side after with its diamond.' }[S.tool];
    S.el.querySelector('.pn-hint').textContent=hint;
    sidePanel(); }
  function sidePanel(){
    const el=S.el.querySelector('.pn-side'), L=mine(), p=L.find(q=>q.id===S.sel), FN=typeof FINISHES!=='undefined' ? FINISHES : {}, sh=shades(), all=list(S.room);
    const opt=(o, v)=>Object.entries(o).map(([k, n])=>`<option value="${k}"${k===v ? ' selected' : ''}>${esc(n)}</option>`).join('');
    const fins=(v, none)=>(none ? `<option value=""${!v ? ' selected' : ''}>${none}</option>` : '')+sh.map(([k, n])=>`<option value="${esc(k)}"${k===v ? ' selected' : ''}>${esc(n)}</option>`).join('');
    let h=`<div class="pn-h" style="margin-top:0">On this wall</div><div class="pn-list">${L.length ? L.map(q=>`<div data-a="pick" data-v="${q.id}" class="${q.id===S.sel ? 'on' : ''}"><span>${esc(nameOf(q))}</span><span>${inr(q.price)}</span></div>`).join('') : '<span style="color:#8a8f96;font-size:12px">No panels yet. Pick a shape above and drag on the wall.</span>'}</div>`;
    if(p){ const B=bbox(poly(p.pts)), f=p.fill||{}, kind=f.kind||'plain';
      h+=`<div class="pn-h">${esc(SHAPES[p.shape]||'Panel')}</div>
        <div class="pn-g"><label>From the left, mm<input data-f="x" value="${Math.round(B.u0)}"></label><label>Up from the floor, mm<input data-f="y" value="${Math.round(B.v0)}"></label>
        <label>Width, mm<input data-f="w" value="${Math.round(B.w)}"></label><label>Height, mm<input data-f="h" value="${Math.round(B.h)}"></label></div>
        <div class="pn-h">The fill</div>
        <div class="pn-r"><span>Fill</span><select data-f="kind">${opt(FILLS, kind)}</select></div>
        ${kind!=='plain' ? `<div class="pn-r"><span>${kind==='flutes' ? 'Ridge' : 'Bead'} width, mm</span><input data-f="bead" value="${f.bead||20}"></div><div class="pn-r"><span>${kind==='flutes' ? 'Groove' : 'Gap'}, mm</span><input data-f="gap" value="${f.gap!=null ? f.gap : 5}"></div>` : ''}
        <div class="pn-r"><span>Board shade</span><select data-f="fin">${fins(p.fin)}</select></div>
        ${kind!=='plain' && kind!=='flutes' ? `<div class="pn-r"><span>Bead shade</span><select data-f="bfin">${fins(p.bfin, 'As the board')}</select></div>` : ''}
        <div class="pn-h">The edge</div>
        <div class="pn-r"><span>Cove light</span><select data-f="cove">${opt(COVES, p.cove||'none')}</select></div>
        <div class="pn-r"><span>Frame</span><select data-f="frame">${opt(FRAMES, p.frame||'none')}</select></div>
        <div class="pn-r"><span>Off the wall, mm</span><input data-f="off" value="${build(p).off}"></div>
        <div style="display:flex;gap:6px;margin-top:10px;flex-wrap:wrap"><button data-a="copy">Copy</button><button data-a="mirror" title="A copy mirrored about the TV's centre line (the wall's middle with no TV)">Mirror about the TV</button><button data-a="delete">Delete</button></div>
        <div class="pn-est">Estimate <b>${inr(p.price)}</b><br>Made to order: no catalogue item is made at this shape, so it is estimated, not a catalogue price.<br><span style="color:#646363">${esc(p.basis||'')}</span></div>`; }
    const tot=all.reduce((t, q)=>t+(q.price||0), 0);
    if(all.length) h+=`<div class="pn-est" style="background:#EAF4FB;border-style:solid;border-color:#d6e2f2">This room's drawn panels: <b>${inr(tot)}</b> estimated, before the offer. In the quote as woodwork, said to be made to order.</div>`;
    el.innerHTML=h; }
})();
