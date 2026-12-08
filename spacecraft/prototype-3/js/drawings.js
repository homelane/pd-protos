/* ===================== SpaceCraft: the 2D drawings, for the PM =====================
   drawings.html?home=<home id>[&as=designer]. The drawing set js/drawings_export.js made from the home
   (serve-spacecraft.py, /api/drawings/<id>): each room's plan and an elevation of every wall with units on it.
   - Drawings: click a unit, in the plan or an elevation, and it lights up in both, with its size, fitting height,
     front, finish and quotation line. Click a wall's letter or its elevation for the wall.
   - Site check, the PM's side (maker): the walls are drawn as measured and held to plan. Click any size in the
     drawing (a wall's length, its height, a door or window, a unit, a filler) and type what was measured or what it
     should be; the drawing redraws to it at once. The run holds: a unit made wider moves the ones after it, a gap
     where the run used to meet the wall gets a filler made to it, an overrun is taken by the fillers first.
   - The site assistant (checker) answers every reading and change:
       a likely slip (a digit off, measured from the wrong end, the opposite wall disagrees, far off the plan): it asks
         the PM to confirm, with the likely right number to use in one click;
       what the design's own rules absorb (space at a wall's end, fillers from 25 to 150 mm, a top filler to 300 mm,
         a unit inside its SKU's sizes and steps): accepted on its own, saying what changes;
       what they cannot: sent to the designer with a proposed fix.
     The PM can also tell it in words (the bar at the foot, Claude): sizes become readings, "make K1-F2 40" becomes a
     change, a pipe or a beam a note on the units it affects; all go through the same checks.
   - The designer's side (as=designer, or SpaceCraft's "Site check: N to review"): accept (the design will change)
     or send back (measure again; a change sent back is undone). Re-making the drawings closes what now fits.
   - Print: one A3 sheet a room, plan and elevations at a true scale (1:N), on paper colours, with a title block.
   Every reading, change, call and decision is kept in the record's site.log, in order, with who said what.
   Without ?home= it lists the homes that have drawings. */
(function(){
  'use strict';
  const $=(s,r)=>(r||document).querySelector(s), $$=(s,r)=>[...(r||document).querySelectorAll(s)];
  const esc=s=>String(s==null?'':s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const num=n=>Math.round(n||0).toLocaleString('en-IN'), r1=n=>Math.round(n*10)/10;
  const Q=new URLSearchParams(location.search), HOME=Q.get('home');
  const SIDES=['T','R','B','L'], LET='ABCDEFGHIJKLMNOPQRSTUVWXYZ', NEAR=200;     // a unit within 200 mm of a wall stands on it
  const STD=[10,15,20,25,30,40,50,60,75,100,125,150,200,250,300], PXMM=96/25.4;  // drawing scales; CSS px to a paper mm
  const LEVEL=['Base', 'Wall units', 'Lofts'];
  let REC=null, SET=null, SITE=null, MODE='draw', ROLE=Q.get('as')==='designer' ? 'designer' : 'pm', ROOM=0, SEL=null, saveT=null, thinking=false, NEWID=null;
  if(ROLE==='designer') MODE='site';
  const now=()=>new Date().toISOString().slice(0, 19);
  const uid=p=>p+Date.now().toString(36)+Math.random().toString(36).slice(2,5);

  /* ---------------- walls, and what stands on them ---------------- */
  const lenOf=(S,p)=>S==='T'||S==='B' ? p.w : p.h;
  const insOf=()=>SET.wallHalf!=null ? SET.wallHalf : 35;                       // half SpaceCraft's wall stroke (3 px), mm
  // a side is open to another part of the room only where that part covers nearly all of it; else it is a wall
  function shares(p,S,q){ const t=30, ox=Math.min(p.x+p.w,q.x+q.w)-Math.max(p.x,q.x), oy=Math.min(p.y+p.h,q.y+q.h)-Math.max(p.y,q.y), most=lenOf(S,p)*.9;
    return S==='T' ? Math.abs(q.y+q.h-p.y)<t && ox>=most : S==='B' ? Math.abs(q.y-(p.y+p.h))<t && ox>=most
      : S==='L' ? Math.abs(q.x+q.w-p.x)<t && oy>=most : Math.abs(q.x-(p.x+p.w))<t && oy>=most; }
  // a plan point seen from inside the room, facing the wall: X along it from its left end, D out from it
  function onWall(w,x,y){ const p=w.p;
    return w.side==='T' ? {X:x-p.x, D:y-p.y} : w.side==='B' ? {X:p.x+p.w-x, D:p.y+p.h-y} : w.side==='L' ? {X:p.y+p.h-y, D:x-p.x} : {X:y-p.y, D:p.x+p.w-x}; }
  // a unit's span on a wall; the plan is kept in screen pixels, so a span within 3 mm of the unit's own size is that size
  function spanOn(w,u){ const a=onWall(w,u.x0,u.y0), b=onWall(w,u.x1,u.y1), X0=Math.min(a.X,b.X), X1=Math.max(a.X,b.X), own=u.side===w.side ? u.w : u.d;
    return { X0, X1:Math.abs(X1-X0-own)<=3 ? X0+own : X1, D:Math.min(a.D,b.D) }; }
  const across=(a,b)=>(a==='T'||a==='B')!==(b==='T'||b==='B');
  const levelOf=u=>u.mount>=1900 ? 2 : u.mount>=700 ? 1 : 0;
  const isBody=u=>u.kind==='unit' || u.kind==='filler';
  function wallsOf(R){
    if(R._walls) return R._walls;
    const out=[]; let li=0;
    R.parts.forEach((p,pi)=>SIDES.forEach(S=>{
      if(R.parts.some((q,qi)=>qi!==pi && shares(p,S,q))) return;              // open to another part of the room
      // SpaceCraft draws a wall on the room's edge, half its stroke either side, so units stand at its inner face, half
      // a stroke in; the PM measures face to face: a wall here is its clear length, from the left inner face
      const ins=insOf(), w={ id:`${R.code}|${pi}|${S}`, part:pi, side:S, p, len:lenOf(S,p)-2*ins, letter:LET[li++]||'?', front:[], sideV:[] };
      R.units.forEach((u,i)=>{ const s=spanOn(w,u); s.X0-=ins; s.X1-=ins; s.D-=ins;
        if(s.D<-60-ins || s.D>NEAR || Math.min(s.X1,w.len)-Math.max(s.X0,0)<20) return;
        if(u.side===S) w.front.push({u,i,...s}); else if(across(u.side,S)) w.sideV.push({u,i,...s}); });
      w.ops=p.openings.filter(o=>o.side===S).map((o,k)=>{ const c=((S==='T'||S==='R') ? o.at : lenOf(S,p)-o.at)-ins;
        return {...o, k, X0:c-o.w/2, X1:c+o.w/2}; });
      w.drawn=w.front.some(f=>isBody(f.u));
      out.push(w); }));
    // the same opening numbered once per room: D1, D2 for doors, W1, W2 for windows
    const n={door:0, window:0}; out.forEach(w=>w.ops.forEach(o=>{ o.name=(o.type==='door' ? 'D' : 'W')+(++n[o.type==='door' ? 'door' : 'window']); }));
    return R._walls=out;
  }
  const wallOfUnit=(R,i)=>wallsOf(R).find(w=>w.front.some(f=>f.i===i));
  const freeOf=R=>R.units.map((u,i)=>({u,i})).filter(x=>x.u.kind!=='top' && !wallOfUnit(R,x.i));
  const uniq=(a,tol)=>{ const s=a.slice().sort((x,y)=>x-y), o=[]; s.forEach(v=>{ if(!o.length || v-o[o.length-1]>tol) o.push(v); }); return o; };
  const clampW=(v,L)=>Math.max(0,Math.min(L,v));
  const roomOfCode=code=>SET.rooms.find(R=>R.code===code);
  const wallById=id=>{ const R=roomOfCode(String(id).split('|')[0]); return R && wallsOf(R).find(w=>w.id===id); };
  const unitByTag=tag=>{ for(const R of SET.rooms){ const i=R.units.findIndex(u=>u.tag===tag); if(i>=0) return { R, i, u:R.units[i] }; } return null; };

  /* ---------------- the design's own checks: what a drawing shows up before anyone is on site ---------------- */
  function designChecks(R){
    if(R._dc) return R._dc;
    const out=[], us=R.units.map((u,i)=>({u,i})).filter(x=>x.u.kind==='unit');
    const twice=new Set();
    us.forEach((a,k)=>us.slice(k+1).forEach(b=>{ if(a.u.code===b.u.code && Math.abs(a.u.x0-b.u.x0)<20 && Math.abs(a.u.y0-b.u.y0)<20 && Math.abs(a.u.mount-b.u.mount)<20){
      twice.add(a.i+'|'+b.i); out.push({lv:'bad', i:a.i, t:`${a.u.tag} and ${b.u.tag} are the same unit twice, in the same place.`}); } }));
    // a loft outside the kitchen with nothing under it: a loft stands on a wardrobe or a tall unit (PD, 15 Oct 2026)
    if(R.type!=='kitchen') R.units.forEach((u,i)=>{ if(u.kind!=='unit' || !/^loft|Loft$/.test(u.role||'')) return;
      const under=R.units.some(o=>o!==u && o.kind==='unit' && !/^loft|Loft$/.test(o.role||'') && Math.abs(o.mount+o.h-u.mount)<=60
        && Math.min(o.x1,u.x1)-Math.max(o.x0,u.x0)>0 && Math.min(o.y1,u.y1)-Math.max(o.y0,u.y0)>0
        && (Math.min(o.x1,u.x1)-Math.max(o.x0,u.x0))*(Math.min(o.y1,u.y1)-Math.max(o.y0,u.y0))>=0.5*(u.x1-u.x0)*(u.y1-u.y0));
      if(!under) out.push({lv:'bad', i, t:`${u.tag} is a loft with nothing under it: a loft stands on a wardrobe or a tall unit.`}); });
    // two units on one wall at the same height, over each other by more than 25 mm along it (v4's rules check, 15 Oct 2026)
    wallsOf(R).forEach(w=>{ const f=w.front.filter(x=>x.u.kind==='unit');
      f.forEach((a,k)=>f.slice(k+1).forEach(b=>{ if(twice.has(a.i+'|'+b.i) || twice.has(b.i+'|'+a.i)) return;
        const al=Math.min(a.X1,b.X1)-Math.max(a.X0,b.X0), vt=Math.min(a.u.mount+a.u.h, b.u.mount+b.u.h)-Math.max(a.u.mount, b.u.mount);
        if(al>25 && vt>25) out.push({lv:'bad', i:a.i, t:`${a.u.tag} and ${b.u.tag} overlap by ${num(al)} mm on wall ${w.letter}.`}); })); });
    us.forEach(({u,i})=>{ const p=R.parts[u.part], k=insOf(), gap={T:u.y0-p.y-k, B:p.y+p.h-u.y1-k, L:u.x0-p.x-k, R:p.x+p.w-u.x1-k}, opp={T:'B', B:'T', L:'R', R:'L'}[u.side];   // from the inner faces
      if(gap[u.side]>NEAR && gap[opp]<150){ const w=wallsOf(R).find(x=>x.part===u.part && x.side===opp);
        out.push({lv:'bad', i, t:`${u.tag} faces the wall: its front is ${num(Math.max(0, gap[opp]))} mm from wall ${w ? w.letter : opp}, its back to the room.`}); } });
    return R._dc=out;
  }

  /* ---------------- holding the plan: a wall as measured, with the PM's changes, re-laid ---------------- */
  // The run on each level (base, wall units, lofts) is re-laid from the end it starts at: a unit or filler made wider or
  // narrower moves the ones after it (a counter over it stretches with it). The wall as measured then decides:
  // a gap where the run used to meet the wall gets a filler made to it (up to 150 mm); a run longer than the wall is
  // taken by the fillers on it, down to their least (50 mm); what is left is an overrun for the designer. Panels made
  // up to the ceiling (a top filler, a loft's side panels) are cut to the ceiling as measured.
  const lvOf=u=>u.kind==='top' || (u.kind==='appliance' && u.d2!=='chimney') ? 0 : levelOf(u);
  const fillerOnRun=u=>u.kind==='filler' && !/^loft/.test(u.role||'');
  function fitOf(w){
    const m=SITE.walls[w.id]||{}, E=SITE.edits||{}, key=JSON.stringify([m.len, m.height, m.ops, w.front.map(f=>E[f.u.tag]||0)]);
    if(w._fitKey===key) return w._fit;
    const RU=SET.rules, tol=RU.fillerMinMm, least=RU.fillerLeastMm||50, L=m.len||w.len, H=m.height||SET.wallH;
    const body=w.front.filter(f=>isBody(f.u)), a0=body.length ? Math.min(...body.map(f=>f.X0)) : 0, b0=body.length ? w.len-Math.max(...body.map(f=>f.X1)) : 0;
    const right=b0<=tol && a0>tol, shift=right ? L-w.len : 0;
    const items=w.front.map(f=>{ const e=E[f.u.tag]||{}, u=e.h ? {...f.u, h:e.h} : f.u; return { ...f, u, lv:lvOf(f.u), w0:f.X1-f.X0, chg:!!(e.w || e.h || e.dx), was:f.u }; });
    items.forEach(it=>{ const dx=(E[it.u.tag]||{}).dx||0; if(dx){ it.X0+=dx; it.X1+=dx; } });        // moved along the wall: a space beside it changed
    // the PM's widths: each moves what comes after it on its level; a loft made to the unit under it follows that unit
    const dl=[];
    items.forEach(it=>{ const e=E[it.u.tag]||{}; if(!e.w) return; const d=e.w-it.w0; dl.push({ lv:it.lv, X0:it.X0, X1:it.X1, d });
      if((it.u.sizes||{}).follows) return;
      const fol=items.filter(o=>o!==it && (o.u.sizes||{}).follows==='unit' && !(E[o.u.tag]||{}).w && o.X0>=it.X0-5 && o.X1<=it.X1+5);
      fol.forEach((o,k)=>{ const share=k<fol.length-1 ? Math.round(d/fol.length) : d-Math.round(d/fol.length)*(fol.length-1); dl.push({ lv:o.lv, X0:o.X0, X1:o.X1, d:share }); o.chg=true; }); });
    const before=(lv,x)=>dl.filter(d=>d.lv===lv && d.X1<=x+5).reduce((t,d)=>t+d.d, 0), after=(lv,x)=>dl.filter(d=>d.lv===lv && d.X0>=x-5).reduce((t,d)=>t+d.d, 0);
    // a start moves with every change that ends at or before it; an end with every change that ends at or before it
    // (its own included); from the right, the same the other way
    items.forEach(it=>{ if(right){ it.X1=it.X1-after(it.lv, it.X1)+shift; it.X0=it.X0-after(it.lv, it.X0)+shift; }
      else { it.X0=it.X0+before(it.lv, it.X0); it.X1=it.X1+before(it.lv, it.X1); } });
    const out={ L, H, shift, right, items, adds:[], shrunk:[], over:[], gaps:[] };
    // each level, against the wall as measured
    [0,1,2].forEach(lv=>{
      const its=items.filter(it=>it.lv===lv && isBody(it.u)); if(!its.length) return;
      const d0=w.front.filter(f=>isBody(f.u) && lvOf(f.u)===lv), s0=Math.min(...d0.map(f=>f.X0)), e0=w.len-Math.max(...d0.map(f=>f.X1));
      const s=Math.min(...its.map(i=>i.X0)), e=Math.max(...its.map(i=>i.X1));
      let over=Math.max(0, e-L)+Math.max(0, -s);
      if(over>tol){                                                         // the fillers on the run take it first
        its.filter(i=>fillerOnRun(i.u) && i.X1-i.X0>least).sort((x,y)=>(y.X1-y.X0)-(x.X1-x.X0)).forEach(f=>{ if(over<=0) return;
          const take=Math.min(over, f.X1-f.X0-least), from=f.X1-f.X0; if(take<=0) return;
          items.filter(i=>i.lv===lv && (right ? i.X1<=f.X0+5 : i.X0>=f.X1-5)).forEach(i=>{ i.X0+=right ? take : -take; i.X1+=right ? take : -take; });
          if(right) f.X0+=take; else f.X1-=take; f.chg=true; over-=take; out.shrunk.push({ lv, tag:f.u.tag, from, to:from-take }); });
        if(over>tol) out.over.push({ lv, mm:Math.round(over) });
      }
      const s2=Math.min(...its.map(i=>i.X0)), e2=Math.max(...its.map(i=>i.X1));
      const gap=(g, X0, X1, end)=>{ if(g<=tol) return; const near=its.filter(i=>end ? i.X1>=e2-5 : i.X0<=s2+5).sort((x,y)=>(y.u.h)-(x.u.h))[0]||its[0];
        if(g<=RU.fillerMaxMm) out.adds.push({ lv, X0, X1, w:Math.round(g), mount:near.u.mount, h:near.u.h, end });
        else out.gaps.push({ lv, mm:Math.round(g), end }); };
      if(e0<=tol) gap(L-e2, e2, L, true);
      if(s0<=tol) gap(s2, 0, s2, false);
    });
    // panels made up to the ceiling are cut to it as measured
    items.forEach(it=>{ if(it.u.kind==='filler' && it.was.mount+it.was.h>=SET.wallH-10 && H!==SET.wallH){ it.u={...it.u, h:Math.max(0, H-it.u.mount)}; } });
    w._fitKey=key; w._fit=out; return out;
  }
  const levelWord=lv=>['base run', 'wall units', 'lofts'][lv];

  /* ---------------- what was measured and changed, and what it means for the units ---------------- */
  const siteOf=w=>(SITE.walls[w.id]=SITE.walls[w.id]||{});
  const opOf=(w,k)=>w.ops.find(o=>o.k===+k);
  // a door or window against the units in front of it: [tags it runs into]
  function hits(w,X0,X1,s,h,its){ return (its||w.front).filter(f=>isBody(f.u) && Math.min(X1,f.X1)-Math.max(X0,f.X0)>10 && Math.min(h,f.u.mount+f.u.h)-Math.max(s,f.u.mount)>10).map(f=>f.u.tag); }
  const snapTo=(v,s)=>Math.min(s.max, Math.max(s.min, Math.round(s.min+Math.round((v-s.min)/s.step)*s.step)));
  // the rules the design was laid with, against the wall as measured and changed: each { f (what it is about), lv, t, fix }
  function checks(w){
    const m=SITE.walls[w.id]||{}, out=[], RU=SET.rules, tol=RU.fillerMinMm, body=w.front.filter(f=>isBody(f.u));
    if(!body.length) return out;
    const F=fitOf(w), changed=F.items.some(i=>i.chg);
    const widest=lv=>F.items.filter(i=>i.lv===lv && i.u.kind==='unit' && !(i.u.sizes||{}).follows).sort((a,b)=>(b.X1-b.X0)-(a.X1-a.X0))[0];
    if(m.len || changed){
      const d=(m.len||w.len)-w.len;
      F.shrunk.forEach(x=>out.push({ f:'len', lv:'warn', t:`${x.tag} made ${num(x.to)} (was ${num(x.from)}) to take it.` }));
      F.adds.forEach(x=>out.push({ f:'len', lv:'warn', t:`A ${num(x.w)} mm filler closes the gap at the ${x.end ? 'end' : 'start'} of the ${levelWord(x.lv)}.` }));
      F.over.forEach(x=>{ const u=widest(x.lv), s=u && (u.u.sizes||{}).w, to=u ? (s ? snapTo(u.X1-u.X0-x.mm, s) : u.X1-u.X0-x.mm) : 0;
        out.push({ f:'len', lv:'bad', t:`${levelWord(x.lv).replace(/^./, c=>c.toUpperCase())} ${num(x.mm)} mm too long for the wall${m.len ? ` (it measures ${num(m.len)})` : ''}, with the fillers at their least.`,
          fix:u ? `Make ${u.u.tag} ${num(to)} wide (was ${num(u.X1-u.X0)})${s ? `, a size it comes in (${num(s.min)} to ${num(s.max)}, steps of ${s.step})` : ''}.` : `Take ${num(x.mm)} mm off the run.` }); });
      F.gaps.forEach(x=>{ const u=widest(x.lv); out.push({ f:'len', lv:'bad', t:`A ${num(x.mm)} mm gap at the ${x.end ? 'end' : 'start'} of the ${levelWord(x.lv)}: more than a filler closes (${RU.fillerMaxMm} mm).`,
        fix:u ? `Make ${u.u.tag} ${num(x.mm-RU.fillerMaxMm)} mm wider and close the rest with a ${RU.fillerMaxMm} mm filler, or add a unit.` : 'Add a unit or a wider filler.' }); });
      if(!out.some(x=>x.f==='len')) out.push({ f:'len', lv:'ok', t:m.len ? (Math.abs(d)<=tol ? `Length ${num(m.len)}: as drawn (within ${tol} mm).` : `Wall ${num(Math.abs(d))} mm ${d<0 ? 'shorter' : 'longer'} than drawn; the space at its ends takes it.`) : 'The run still fits the wall.' });
    }
    if(m.height || F.items.some(i=>(SITE.edits[i.u.tag]||{}).h)){
      const H=F.H, units=F.items.filter(i=>i.u.kind==='unit'), top=Math.max(...units.map(i=>i.u.mount+i.u.h)), tf=F.items.filter(i=>/TopFiller/.test(i.u.role||''));
      const toCeil=F.items.filter(i=>i.u.kind==='filler' && i.was.mount+i.was.h>=SET.wallH-10);
      if(H<top-tol){ const hi=units.filter(i=>i.u.mount+i.u.h>H); out.push({ f:'height', lv:'bad', t:`Wall height ${num(H)}: ${num(top-H)} mm below the top of the units (${num(top)}).`, fix:`Make ${hi.map(i=>i.u.tag).join(', ')} ${num(top-H)} mm lower, or fit them lower.` }); }
      else if(tf.length){ const g=H-Math.min(...tf.map(i=>i.u.mount)), lofts=units.filter(i=>i.lv===2);
        out.push(g>RU.topFillerMaxMm ? { f:'height', lv:'bad', t:`Wall height ${num(H)}: the gap over the loft is ${num(g)} mm, more than a top filler closes (${RU.topFillerMaxMm} mm).`, fix:`Make ${lofts.map(i=>i.u.tag).join(', ') || 'the lofts'} ${num(g-RU.topFillerMaxMm)} mm taller, or close the gap with a second filler.` }
          : Math.abs(H-SET.wallH)<=tol ? { f:'height', lv:'ok', t:`Wall height ${num(H)}: as drawn.` } : { f:'height', lv:'warn', t:`Wall height ${num(H)}, drawn ${num(SET.wallH)}: the top filler is made ${num(g)} mm high.` }); }
      else if(toCeil.length && Math.abs(H-SET.wallH)>tol) out.push({ f:'height', lv:'warn', t:`Wall height ${num(H)}, drawn ${num(SET.wallH)}: ${toCeil.map(i=>i.u.tag).join(', ')} made to it.` });
      else out.push({ f:'height', lv:'ok', t:`Wall height ${num(H)}: the units clear it by ${num(H-top)} mm.` });
    }
    w.ops.forEach(o=>{ const mo=(m.ops||{})[o.k]; if(!mo || !Object.keys(mo).some(k=>mo[k]!=null)) return;
      const X0=mo.from!=null ? mo.from : o.X0, W=mo.w || o.w, s=mo.sill!=null ? mo.sill : o.sill, h=mo.head || o.head;
      const was=hits(w,o.X0,o.X1,o.sill,o.head), now=hits(w,X0,X0+W,s,h,F.items).filter(t=>!was.includes(t)), kind=o.type==='door' ? 'Door' : 'Window';
      if(now.length) out.push({ f:'op.'+o.k, lv:'bad', t:`${kind} ${o.name} as measured runs into ${now.join(', ')}.`, fix:`Move ${now.join(', ')} clear of ${o.name}, or ask whether the ${kind.toLowerCase()} can move.` });
      else if(Math.abs(X0-o.X0)>50 || Math.abs(W-o.w)>50 || Math.abs(s-o.sill)>50 || Math.abs(h-o.head)>50)
        out.push({ f:'op.'+o.k, lv:'warn', t:`${kind} ${o.name} is not where it is drawn (${num(X0)} from the left, ${num(W)} wide), but no unit is in its way.` });
      else out.push({ f:'op.'+o.k, lv:'ok', t:`${kind} ${o.name}: as drawn.` }); });
    return out;
  }
  function tally(){ let need=0, measured=0, bad=0, warn=0, masked=0;
    SET.rooms.forEach(R=>wallsOf(R).filter(w=>w.drawn).forEach(w=>{ need++; const m=SITE.walls[w.id]||{};
      if(m.len) measured++; if(m.masked) masked++; checks(w).forEach(c=>{ if(c.lv==='bad') bad++; if(c.lv==='warn') warn++; }); }));
    const open=st=>SITE.log.filter(e=>e.state===st).length;
    return { need, measured, bad, warn, masked, toConfirm:open('confirm'), toReview:open('review'), sentBack:open('sentback'), changes:Object.keys(SITE.edits||{}).length }; }

  /* ---------------- the site assistant: maker (the PM), checker (the assistant, then the designer) ---------------- */
  const groupOf=f=>f.startsWith('op.') ? f.split('.').slice(0,2).join('.') : f;
  function whatOf(w,f){ if(f==='len') return `Wall ${w.letter} length`; if(f==='height') return `Wall ${w.letter} height`;
    const [, k, key]=f.split('.'), o=opOf(w,k); return `${o ? o.name : 'Opening'} ${({ from:'from the left', w:'width', sill:'sill', head:o && o.type==='door' ? 'height' : 'head' })[key]}`; }
  function drawnOf(w,f){ if(f==='len') return w.len; if(f==='height') return SET.wallH;
    const [, k, key]=f.split('.'), o=opOf(w,k); return key==='from' ? Math.round(o.X0) : key==='w' ? o.w : key==='sill' ? o.sill : o.head; }
  function readingOf(w,f){ const m=SITE.walls[w.id]||{}; if(!f.startsWith('op.')) return m[f]; const [, k, key]=f.split('.'); return ((m.ops||{})[k]||{})[key]; }
  function put(w,f,v){ const m=siteOf(w);
    if(f.startsWith('op.')){ const [, k, key]=f.split('.'); m.ops=m.ops||{}; (m.ops[k]=m.ops[k]||{})[key]=v; } else m[f]=v;
    m.at=now(); m.v=SET.version.n; }
  // a typing slip that lands near the drawing: ten times out, two digits swapped
  function slipOf(v,d){ const c=[v*10, v/10], s=String(Math.round(v));
    for(let i=0;i<s.length-1;i++){ const t=s.split(''); [t[i], t[i+1]]=[t[i+1], t[i]]; c.push(+t.join('')); }
    const hit=c.find(x=>x>0 && Math.abs(x-d)<=Math.max(30, d*.02)); return hit ? Math.round(hit) : null; }
  // is this reading real? the doubts a careful checker would raise before anything changes
  function doubt(R,w,f,v){
    const d=drawnOf(w,f), off=Math.abs(v-d), opp={T:'B', B:'T', L:'R', R:'L'}[w.side];
    if(off>Math.max(150, d*.05)){ const s=slipOf(v,d);
      if(s) return { said:`${num(v)} is ${num(off)} mm off the drawing (${num(d)}). A slip of the keys? ${num(s)} would be close to it.`, options:[{ label:`Use ${num(s)}`, value:s }] }; }
    if(f.endsWith('.from')){ const [, k]=f.split('.'), o=opOf(w,k), m=SITE.walls[w.id]||{}, L=m.len||w.len, W=((m.ops||{})[k]||{}).w||o.w, flip=Math.round(L-v-W);
      if(off>150 && Math.abs(flip-o.X0)<60) return { said:`${o.name} ${num(v)} from the left is where the drawing has it from the right end. Measured from the right?`, options:[{ label:`Use ${num(flip)} from the left`, value:flip }] }; }
    if(f==='len'){ const ow=wallsOf(R).find(x=>x.part===w.part && x.side===opp), mo=ow && (SITE.walls[ow.id]||{}).len;
      if(mo && Math.abs(mo-v)>40) return { said:`Wall ${ow.letter}, opposite, reads ${num(mo)}: ${num(Math.abs(mo-v))} mm apart. A room is rarely that far out of square. Measure both again at the same height?`, options:[] }; }
    if(f==='height'){ const others=[]; SET.rooms.forEach(Rx=>wallsOf(Rx).forEach(x=>{ const h=(SITE.walls[x.id]||{}).height; if(h && x.id!==w.id) others.push(h); }));
      if(others.length){ const med=others.slice().sort((a,b)=>a-b)[Math.floor(others.length/2)];
        if(Math.abs(v-med)>40) return { said:`The other walls read about ${num(med)} high; this one ${num(v)}. A beam or a false ceiling here, or a slip?`, options:[{ label:`Use ${num(med)}`, value:med }] }; } }
    if(off>Math.max(250, d*.08)) return { said:`${num(v)} is ${num(off)} mm off the drawing (${num(d)}); plans are usually within 100 mm. Measured wall to wall, at floor level, past the skirting?`, options:[] };
    return null;
  }
  // the assistant's call on a reading: a slip to confirm, accepted on its own by the design's rules, or the designer's
  function triage(R,w,f,v,confirmed){
    if(!confirmed){ const dbt=doubt(R,w,f,v); if(dbt) return { state:'confirm', said:dbt.said, options:dbt.options }; }
    const c=checks(w).filter(x=>x.f===groupOf(f)), bad=c.find(x=>x.lv==='bad'), warn=c.filter(x=>x.lv==='warn');
    if(bad) return { state:'review', said:bad.t, fix:bad.fix };
    return { state:'accepted', said:warn.length ? warn.map(x=>x.t).join(' ') : (c[0] || { t:'Recorded.' }).t };
  }
  const say=(e,by,said)=>e.trail.push({ at:now(), by, said });
  const settleOpen=(match)=>SITE.log.forEach(e=>{ if(match(e) && ['confirm','review','sentback','remeasure','approved'].includes(e.state)){ e.state='superseded'; say(e, 'Assistant', 'A newer one took over.'); } });
  function record(R,w,f,v,how){
    how=how||{};
    put(w,f,v);
    settleOpen(e=>e.wall===w.id && e.field===f);
    const t=triage(R,w,f,v,how.confirmed);
    const e={ id:uid('s'), at:now(), kind:'reading', room:R.code, wall:w.id, letter:w.letter, field:f,
      what:whatOf(w,f), value:v, drawn:drawnOf(w,f), v:SET.version.n, via:how.via||'drawing', state:t.state, said:t.said, fix:t.fix||null, options:t.options||[], trail:[] };
    say(e, 'PM', `${e.what}: ${num(v)}${how.via==='words' ? ' (from his words)' : ''}`); say(e, 'Assistant', t.said + (t.fix ? ' Proposed: '+t.fix : ''));
    if(t.state==='review') say(e, 'Assistant', 'Sent to the designer to decide.');
    SITE.log.unshift(e); NEWID=e.id;
    return e;
  }
  // a change to a unit or filler: can it be made so, and does the run still hold?
  function sizeCheck(u, ax, v){
    const RU=SET.rules, word=ax==='w' ? 'wide' : 'high', was=ax==='w' ? u.w : u.h, sz=u.sizes||{};
    if(u.kind==='filler' && ax==='w' && !/^loft/.test(u.role||'')){
      if(v<RU.fillerMinMm) return { v, state:'confirm', said:`${num(v)} mm is under ${RU.fillerMinMm}: that is fitting tolerance, not a filler. Leave ${u.tag} out instead?` };
      if(v>RU.fillerMaxMm) return { v, state:'review', said:`A filler stops at ${RU.fillerMaxMm} mm; ${num(v)} needs a wider unit beside it.`, fix:`Make the unit next to ${u.tag} ${num(v-RU.fillerMaxMm)} mm wider and keep a ${RU.fillerMaxMm} mm filler.` };
      return { v, said:`${u.tag} made ${num(v)} (was ${num(was)}): a filler is made to its gap.` };
    }
    if(u.kind==='filler') return { v, said:`${u.tag} made ${num(v)} ${word} (was ${num(was)}): a panel is cut to size.` };
    if(sz.follows && ax==='w') return { v, state:'confirm', said:`${u.tag} is made to the ${sz.follows==='unit' ? 'unit below it' : 'loft it closes'}: change that one and this follows. Keep ${num(v)} anyway?` };
    const s=sz[ax];
    if(s){ if(v<s.min-1 || v>s.max+1) return { v, state:'review', said:`${u.tag} is made ${num(s.min)} to ${num(s.max)} ${word}; ${num(v)} is outside that.`, fix:`Use another unit ${num(v)} ${word}, or ${num(snapTo(v,s))} with a filler.` };
      const k=snapTo(v,s); return { v:k, price:true, said:k!==v ? `${u.tag} made ${num(k)} ${word}, the nearest size it comes in (steps of ${s.step} mm).` : `${u.tag} made ${num(k)} ${word} (was ${num(was)}), a size it comes in (${num(s.min)} to ${num(s.max)}).` }; }
    return { v, state:'review', said:`${u.tag} comes in one ${ax==='w' ? 'width' : 'height'}, ${num(was)}; ${num(v)} needs another unit.`, fix:`Swap ${u.tag} for a unit ${num(v)} ${word}.` };
  }
  function change(R, i, ax, v, how){
    how=how||{};
    const u=R.units[i], w=wallOfUnit(R, i), sc=sizeCheck(u, ax, v), f=`unit.${u.tag}.${ax}`;
    settleOpen(e=>e.field===f);
    const ed=SITE.edits[u.tag]=SITE.edits[u.tag]||{}; ed[ax]=sc.v; ed.at=now(); ed.v=SET.version.n;
    if(ed[ax]===(ax==='w' ? u.w : u.h)){ delete ed[ax]; if(!ed.w && !ed.h && !ed.dx) delete SITE.edits[u.tag]; }
    let state=sc.state, said=sc.said, fix=sc.fix||null;
    if(!state){ const c=w ? checks(w).filter(x=>x.f===(ax==='w' ? 'len' : 'height')) : [], bad=c.find(x=>x.lv==='bad'), warn=c.filter(x=>x.lv==='warn');   // a width on the run's fit, a height on the wall's
      state=bad ? 'review' : 'accepted'; said+=' '+(bad ? bad.t : warn.length ? warn.map(x=>x.t).join(' ') : 'The run still fits the wall.'); if(bad) fix=bad.fix;
      if(sc.price) said+=' The quote moves with it: the designer re-quotes on the next lock.'; }
    const e={ id:uid('u'), at:now(), kind:'change', room:R.code, wall:w ? w.id : null, letter:w ? w.letter : '', field:f, tag:u.tag,
      what:`${u.tag} ${ax==='w' ? 'width' : 'height'}`, value:sc.v, drawn:ax==='w' ? u.w : u.h, v:SET.version.n, via:how.via||'drawing', state, said, fix, options:[], trail:[] };
    say(e, 'PM', `${e.what}: ${num(v)}${how.via==='words' ? ' (from his words)' : ''}`); say(e, 'Assistant', said+(fix ? ' Proposed: '+fix : ''));
    if(state==='review') say(e, 'Assistant', 'Sent to the designer to decide.');
    SITE.log.unshift(e); NEWID=e.id;
    return e;
  }
  // a space changed (between the wall and the run, or between two units): the units beside it move along the wall,
  // from the end the space is at, and the run holds as before
  function moveGap(R, w, a, b, v, how){
    const F=fitOf(w), was=Math.round(b-a), d=Math.round(v)-was; if(!d) return null;
    const atEnd=b>=F.L-3 && a>3, dir=atEnd ? -1 : 1;                       // the space after the run: the run moves back into it
    const movers=F.items.filter(it=>atEnd ? it.X1<=a+3 : it.X0>=b-3), tags=movers.map(it=>it.u.tag), f=`gap.${w.id}.${Math.round(a)}`;
    settleOpen(e=>e.field===f);
    movers.forEach(it=>{ const e=SITE.edits[it.u.tag]=SITE.edits[it.u.tag]||{}; e.dx=(e.dx||0)+dir*d; e.at=now(); e.v=SET.version.n; if(!e.dx) delete e.dx; if(!e.dx && !e.w && !e.h) delete SITE.edits[it.u.tag]; });
    const c=checks(w).filter(x=>x.f==='len'), bad=c.find(x=>x.lv==='bad'), warn=c.filter(x=>x.lv==='warn');
    const names=[...new Set(movers.filter(it=>it.u.kind==='unit').map(it=>it.u.tag))];
    const said=`Space made ${num(v)} (was ${num(was)}): ${names.join(', ') || 'the units'} moved ${num(Math.abs(d))} mm to the ${dir*d>0 ? 'right' : 'left'}. ${bad ? bad.t : warn.length ? warn.map(x=>x.t).join(' ') : 'The run still fits the wall.'}`;
    const e={ id:uid('m'), at:now(), kind:'move', room:R.code, wall:w.id, letter:w.letter, field:f, what:`Wall ${w.letter} space`, value:Math.round(v), drawn:was, v:SET.version.n,
      via:(how||{}).via||'drawing', state:bad ? 'review' : 'accepted', said, fix:bad ? bad.fix : null, options:[], moved:{ tags, d:dir*d }, trail:[] };
    say(e, 'PM', `Space on wall ${w.letter}: ${num(v)} (was ${num(was)})`); say(e, 'Assistant', said+(bad ? ' Proposed: '+bad.fix : '')); if(bad) say(e, 'Assistant', 'Sent to the designer to decide.');
    SITE.log.unshift(e); NEWID=e.id; return e;
  }
  function act(id, action, value, note){
    const e=SITE.log.find(x=>x.id===id); if(!e) return;
    const R=roomOfCode(e.room), w=e.wall && wallById(e.wall);
    if(action==='use'){ e.state='superseded'; say(e, 'PM', `Used ${num(value)} instead.`); record(R, w, e.field, value, { via:'assistant' }); }
    else if(action==='confirm'){
      if(e.kind==='change'){ const ax=e.field.split('.')[2], c=w ? checks(w).filter(x=>x.lv==='bad' && x.f===(ax==='w' ? 'len' : 'height')) : []; e.state=c.length ? 'review' : 'accepted'; say(e, 'PM', 'Keep it, as I said.'); say(e, 'Assistant', c.length ? c[0].t+' Sent to the designer to decide.' : 'Kept. The run holds.'); if(c.length) e.fix=c[0].fix; }
      else { const t=triage(R, w, e.field, e.value, true);
        Object.assign(e, { state:t.state, said:t.said, fix:t.fix||null, options:[] }); say(e, 'PM', 'It is right, as measured.'); say(e, 'Assistant', t.said+(t.fix ? ' Proposed: '+t.fix : ''));
        if(t.state==='review') say(e, 'Assistant', 'Sent to the designer to decide.'); } }
    else if(action==='remeasure'){ e.state='remeasure'; say(e, 'PM', 'Will measure again.'); }
    else if(action==='approve'){ e.state='approved'; say(e, 'Designer', note || 'Accepted: I will change the design and re-make the drawings.'); }
    else if(action==='sendback'){ e.state='sentback'; say(e, 'Designer', note || 'Please measure this again.');
      if(e.kind==='change'){ const [, tag, ax]=e.field.split('.'), ed=SITE.edits[tag]; if(ed){ delete ed[ax]; if(!ed.w && !ed.h && !ed.dx) delete SITE.edits[tag]; } say(e, 'Assistant', 'Undone on the drawing: back to the design.'); }
      if(e.kind==='move' && e.moved){ e.moved.tags.forEach(t=>{ const ed=SITE.edits[t]; if(!ed) return; ed.dx=(ed.dx||0)-e.moved.d; if(!ed.dx) delete ed.dx; if(!ed.w && !ed.h && !ed.dx) delete SITE.edits[t]; }); say(e, 'Assistant', 'Undone on the drawing: back to the design.'); } }
    queueSave(); keepScroll(render);
  }
  // re-made drawings close what now fits: a change accepted by the designer, or waiting on him
  function settle(){
    SITE.log.forEach(e=>{ if(!['reading','change'].includes(e.kind) || !['approved','review'].includes(e.state) || e.v===SET.version.n) return;
      const w=e.wall && wallById(e.wall); if(!w) return;
      if(e.kind==='change'){ const t=unitByTag(e.tag), ax=e.field.split('.')[2]; if(t && (ax==='w' ? t.u.w : t.u.h)===e.value){ e.state='closed'; say(e, 'Assistant', `Made so in v${SET.version.n}.`); const ed=SITE.edits[e.tag]; if(ed){ delete ed[ax]; if(!ed.w && !ed.h && !ed.dx) delete SITE.edits[e.tag]; } } return; }
      if(!checks(w).some(c=>c.f===groupOf(e.field) && c.lv==='bad')){ e.state='closed'; say(e, 'Assistant', `Fits on the drawings of v${SET.version.n}.`); } });
  }

  /* ---------------- telling the assistant in words (Claude) ---------------- */
  const SYSTEM=`You help a HomeLane project manager (PM) check site measurements against the 2D drawings of a modular-furniture design, and change sizes so the design holds on site. The PM tells you, in plain words, what he measured, what he wants changed, or what he found.
All sizes are in mm. Walls are lettered as in the drawing. "From the left" is seen from inside the room, facing the wall. A door's "head" is its height. A wall's height is floor to ceiling.
readings: sizes he measured (a wall's length or height, a door or window). A gap he finds at the end of a run means the wall is that much longer than drawn there: give the wall's length.
changes: a unit or filler he wants made another size ("make the filler by K1-06 40", "K1-07 should be 850 wide", "drop the loft to 600 high"), by its tag and the new size. Use the tags in the room data; if he names a unit by what it is, find its tag.
Only report numbers the PM gave; never invent or round one. If his words do not say which wall, door or unit, ask in reply instead of guessing, and leave it out.
notes: what is on site but is not a size (a pipe, a switch, a beam, damp, skirting): the wall, what it is, the tags of the units it affects (from their spans and heights), and designer true when it changes a unit's place, size or fixing, false when it is only for the record.
reply: one or two short plain sentences to the PM, saying what you took down and anything you need him to check.`;
  const SCHEMA={ type:'object', additionalProperties:false, required:['readings','changes','notes','reply'], properties:{
    readings:{ type:'array', items:{ type:'object', additionalProperties:false, required:['wall','field','opening','value'], properties:{
      wall:{ type:'string' }, field:{ type:'string', enum:['length','height','from_left','width','sill','head'] }, opening:{ type:'string' }, value:{ type:'number' } } } },
    changes:{ type:'array', items:{ type:'object', additionalProperties:false, required:['tag','size','value'], properties:{
      tag:{ type:'string' }, size:{ type:'string', enum:['width','height'] }, value:{ type:'number' } } } },
    notes:{ type:'array', items:{ type:'object', additionalProperties:false, required:['wall','text','affects','designer'], properties:{
      wall:{ type:'string' }, text:{ type:'string' }, affects:{ type:'array', items:{ type:'string' } }, designer:{ type:'boolean' } } } },
    reply:{ type:'string' } } };
  function chat(by, said){ const e={ id:uid('c'), at:now(), kind:'chat', by, said, state:'noted', trail:[] }; SITE.log.unshift(e); NEWID=e.id; }
  async function tell(text){
    const R=SET.rooms[ROOM]; text=String(text||'').trim(); if(!text || thinking) return;
    MODE='site'; chat('PM', text);
    if(!(window.SCClaude && SCClaude.hasKey())){ chat('Assistant', 'I need the Claude key (spacecraft-claude-key.js beside prototype-3) to read words. Tap the sizes in the drawing instead.'); queueSave(); render(); return; }
    thinking=true; render();
    const ctx={ room:R.label, wall_height_drawn:SET.wallH, walls:wallsOf(R).map(w=>({ wall:w.letter, length_drawn:w.len,
      units:fitOf(w).items.filter(i=>isBody(i.u)).map(i=>({ tag:i.u.tag, what:i.u.name, from_left:Math.round(i.X0), to:Math.round(i.X1), width:Math.round(i.X1-i.X0), bottom:i.u.mount, top:i.u.mount+i.u.h })),
      openings:w.ops.map(o=>({ name:o.name, type:o.type, from_left:Math.round(o.X0), width:o.w, sill:o.sill, head:o.head })), measured:SITE.walls[w.id]||{} })) };
    try{
      const r=await SCClaude.json({ system:SYSTEM, messages:[{ role:'user', content:`The room as drawn, with what was measured and changed so far:\n${JSON.stringify(ctx)}\n\nThe PM says: ${text}` }], schema:SCHEMA, effort:'low', maxTokens:4000 });
      const d=r.data||{}, took=[];
      (d.readings||[]).forEach(x=>{ const w=wallsOf(R).find(y=>y.letter===String(x.wall||'').trim().toUpperCase()); if(!w || !(x.value>0)) return;
        let f=x.field==='length' ? 'len' : x.field==='height' ? 'height' : null;
        if(!f){ const o=w.ops.find(y=>y.name===String(x.opening||'').trim().toUpperCase()); if(!o) return; f=`op.${o.k}.${({ from_left:'from', width:'w', sill:'sill', head:'head' })[x.field]}`; }
        record(R, w, f, Math.round(x.value), { via:'words' }); took.push(whatOf(w,f)); });
      (d.changes||[]).forEach(x=>{ const t=unitByTag(String(x.tag||'').trim().toUpperCase()); if(!t || !(x.value>0)) return;
        change(t.R, t.i, x.size==='height' ? 'h' : 'w', Math.round(x.value), { via:'words' }); took.push(`${t.u.tag} ${x.size}`); });
      (d.notes||[]).forEach(nt=>{ const w=wallsOf(R).find(y=>y.letter===String(nt.wall||'').trim().toUpperCase()); if(!w) return;
        const m=siteOf(w); m.note=[m.note, nt.text].filter(Boolean).join(' · ');
        const e={ id:uid('n'), at:now(), kind:'note', room:R.code, wall:w.id, letter:w.letter, field:'note', what:`Wall ${w.letter}: on site`,
          value:null, v:SET.version.n, via:'words', state:nt.designer ? 'review' : 'noted', said:nt.text, fix:nt.affects && nt.affects.length ? `Check ${nt.affects.join(', ')} against it.` : null, options:[], trail:[] };
        say(e, 'PM', nt.text); say(e, 'Assistant', nt.designer ? `It affects ${(nt.affects||[]).join(', ') || 'the units'}: sent to the designer.` : 'Noted for the record.');
        SITE.log.unshift(e); });
      chat('Assistant', d.reply || (took.length ? 'Taken down: '+took.join(', ')+'.' : 'Nothing to take down from that.'));
    }catch(err){ chat('Assistant', 'I could not read that: '+(window.SCClaude ? SCClaude.explain(err) : String(err && err.message || err))); }
    thinking=false; queueSave(); render();
  }

  /* ---------------- drawing helpers (mm in, SVG out) ---------------- */
  const A=(o)=>Object.entries(o).map(([k,v])=>v==null ? '' : `${k}="${typeof v==='number' ? r1(v) : esc(v)}"`).join(' ');
  // a chain of lengths; a stretch that is one item end to end (within 3 mm) reads that item's own size, not the rounding
  function dimH(xs, y, fs, items, tap){
    if(xs.length<2) return '';
    const own=(a,b)=>{ const it=(items||[]).find(([x0,x1])=>Math.abs(x0-a)<=3 && Math.abs(x1-b)<=3); return it ? it[2] : b-a; };
    let s=`<line ${A({x1:xs[0], y1:y, x2:xs[xs.length-1], y2:y})}/>`;
    xs.forEach(x=>{ s+=`<line ${A({x1:x-fs*.3, y1:y+fs*.3, x2:x+fs*.3, y2:y-fs*.3})}/><line class="ext" ${A({x1:x, y1:y-fs*.55, x2:x, y2:y+fs*.55})}/>`; });
    for(let i=0;i<xs.length-1;i++){ const a=xs[i], b=xs[i+1], L=b-a; if(L<2) continue;
      const f=L<fs*2.4 ? fs*.7 : fs, t=num(own(a,b)), at=tap ? tap(a,b) : '';
      const txt=`<text ${A({x:(a+b)/2, y:y-fs*.32, 'font-size':f, 'text-anchor':'middle'})}>${t}</text>`;
      // a number the PM can tap: a box behind it to hit, and the number lit on hover
      s+=at ? `<g class="dn" ${at}><rect ${A({x:(a+b)/2-Math.max(f*.36*t.length, f)-f*.25, y:y-f*1.25, width:Math.max(f*.72*t.length, f*2)+f*.5, height:f*1.2, rx:f*.3})}/>${txt}</g>` : txt; }
    return `<g class="dim">${s}</g>`;
  }
  function dimV(ys, x, fs){         // plan: lengths along a side
    if(ys.length<2) return '';
    let s=`<line ${A({x1:x, y1:ys[0], x2:x, y2:ys[ys.length-1]})}/>`;
    ys.forEach(y=>{ s+=`<line ${A({x1:x-fs*.3, y1:y+fs*.3, x2:x+fs*.3, y2:y-fs*.3})}/><line class="ext" ${A({x1:x-fs*.55, y1:y, x2:x+fs*.55, y2:y})}/>`; });
    for(let i=0;i<ys.length-1;i++){ const a=ys[i], b=ys[i+1]; if(b-a<2) continue;
      s+=`<text ${A({'font-size':fs, 'text-anchor':'middle', transform:`translate(${r1(x-fs*.32)},${r1((a+b)/2)}) rotate(-90)`})}>${num(b-a)}</text>`; }
    return `<g class="dim">${s}</g>`;
  }
  const tint=(u,a)=>u.finish && u.finish.col ? `fill="${esc(u.finish.col)}" fill-opacity="${a}"` : `fill="#8a8f98" fill-opacity="${a*.6}"`;
  function frontWords(u){
    const f=u.front||{}, bits=[];
    if(u.kind==='filler') return /TopFiller/.test(u.role) ? 'Top filler, up to the ceiling' : /loftSide/.test(u.role) ? 'Side panel to the loft' : /loftBase/.test(u.role) ? 'Base panel under the loft' : 'Filler panel';
    if(u.kind==='top') return 'Counter top';
    if(u.kind==='appliance') return u.name;
    if(f.open) bits.push('open shelves');
    if(f.drawers) bits.push(`${f.drawers} drawer${f.drawers>1?'s':''}`);
    if(f.shutters) bits.push(`${f.shutters} ${f.sliding ? 'sliding door' : f.lift ? 'lift-up shutter' : 'shutter'}${f.shutters>1?'s':''}`);
    if(f.glass) bits.push('aluminium glass');
    bits.push(f.handleless ? 'Gola profile, no handles' : f.push ? 'push to open, no handles' : f.open ? '' : 'with handles');
    return bits.filter(Boolean).join(', ').replace(/^./, c=>c.toUpperCase());
  }
  const sizesWords=u=>{ const s=u.sizes||{}; if(u.kind==='filler' && !/^loft/.test(u.role||'')) return `fillers ${SET.rules.fillerMinMm} to ${SET.rules.fillerMaxMm} mm`;
    if(s.follows) return s.follows==='unit' ? 'made to the unit below' : 'made to its loft';
    return [s.w ? `${num(s.w.min)} to ${num(s.w.max)} wide, steps of ${s.w.step}` : 'one width', s.h ? `${num(s.h.min)} to ${num(s.h.max)} high` : ''].filter(Boolean).join(' · '); };

  /* ---------------- an elevation: as drawn, or as measured and held to plan ---------------- */
  function elevGeom(w, s, site){
    const fs=10.5/s, lv=uniq(w.front.filter(f=>isBody(f.u)).map(f=>levelOf(f.u)), 0), F=site ? fitOf(w) : null;
    const xs=site ? [0, F.L, ...F.items.flatMap(i=>[i.X0, i.X1]), w.len+F.shift, F.shift] : [0, w.len], x0=Math.min(...xs), x1=Math.max(...xs), top=Math.max(site ? F.H : SET.wallH, SET.wallH);
    const ML=fs*1.4, MR=fs*7.2, MT=(w.ops.length ? 3.4 : 1.4)*fs, MB=(lv.length+1)*2.3*fs+fs*.6;
    return { fs, lv, ML, MR, MT, MB, x0, x1, top, W:x1-x0+ML+MR, H:top+MT+MB };
  }
  function unitFront(f, fs, sel, edit){
    const u=f.u, x0=f.X0, x1=f.X1, b=u.mount, t=u.mount+u.h, W=x1-x0, H=t-b, fr=u.front||{}, chg=f.chg ? ' chg' : '', ed=edit && f.i>=0 ? ' ed-u' : '';
    const R=(x,y,w,h,extra)=>`<rect ${A({x, y:-(y+h), width:w, height:h})} ${extra||''}/>`;
    let s='';
    if(f.auto) return `<g class="u fill auto"><rect ${A({x:x0, y:-t, width:W, height:H})} fill="url(#hatchA)"/><text ${A({'font-size':fs*.72, 'text-anchor':'middle', transform:`translate(${r1((x0+x1)/2)},${r1(-(b+H/2))}) rotate(-90)`, dy:fs*.25})}>+${num(W)} new filler</text></g>`;
    if(u.kind==='top') return `<g class="u top${chg}" data-u="${f.i}">${R(x0,b,W,Math.max(H,18),'')}</g>`;
    if(u.kind==='appliance'){
      if(u.d2==='chimney'){ const n=W*.32, cx=(x0+x1)/2, hb=b+H*.38;
        return `<g class="u app" data-u="${f.i}"><path d="M${r1(x0)} ${r1(-b)} L${r1(x1)} ${r1(-b)} L${r1(cx+n/2)} ${r1(-hb)} L${r1(cx-n/2)} ${r1(-hb)} Z"/>${R(cx-n/2,hb,n,t-hb)}<text ${A({x:cx, y:-(b+H*.16), 'font-size':fs*.62, 'text-anchor':'middle'})}>Chimney</text></g>`; }
      return `<g class="u app" data-u="${f.i}">${R(x0,b,W,Math.max(H,24))}</g>`;
    }
    if(u.kind==='filler') return `<g class="u fill${chg}${ed}${sel ? ' sel' : ''}" data-u="${f.i}">${R(x0,b,W,H,'fill="url(#hatch)"')}${f.chg && W>fs*.6 ? `<text class="chgt" ${A({'font-size':fs*.66, 'text-anchor':'middle', transform:`translate(${r1((x0+x1)/2)},${r1(-(b+H/2))}) rotate(-90)`, dy:fs*.25})}>${num(W)}</text>` : ''}</g>`;
    s+=R(x0,b,W,H,tint(u,.34));
    const inset=Math.min(14, W*.04), hTall=H>1500, high=b>=1200;
    let shTop=t;                                                          // drawers at the top, shutters below them
    if(fr.drawers && fr.shutters){ const dh=Math.min(170, H*.22); for(let k=0;k<fr.drawers;k++){ const y=t-(k+1)*dh; s+=`<line ${A({x1:x0, y1:-y, x2:x1, y2:-y})}/>`; } shTop=t-fr.drawers*dh; }
    else if(fr.drawers){ for(let k=1;k<fr.drawers;k++){ const y=b+H*(k/fr.drawers); s+=`<line ${A({x1:x0, y1:-y, x2:x1, y2:-y})}/>`; } }
    if(fr.shutters>1){ for(let k=1;k<fr.shutters;k++){ const x=x0+W*(k/fr.shutters); s+=`<line ${A({x1:x, y1:-b, x2:x, y2:-shTop})}/>`; } }
    if(fr.glass){ const n=Math.max(1, fr.shutters||1); for(let k=0;k<n;k++){ const a=x0+W*k/n+inset*4, c=x0+W*(k+1)/n-inset*4;
      s+=R(a, b+inset*4, Math.max(0,c-a), Math.max(0,shTop-b-inset*8), 'class="glass"'); } }
    if(fr.open){ for(let k=1;k<3;k++){ const y=b+H*k/3; s+=`<line class="shelf" ${A({x1:x0+inset, y1:-y, x2:x1-inset, y2:-y})}/>`; } }
    // handles: a bar at each shutter's free edge (top of a base unit, foot of a wall unit, middle of a tall one), one on
    // each drawer; a Gola unit shows its groove instead
    if(fr.handleless){ if(!high) s+=`<line class="gola" ${A({x1:x0, y1:-(t-35), x2:x1, y2:-(t-35)})}/>`; }
    else if(!fr.open && !fr.push){
      const hy=hTall ? b+H*.5 : high ? b+90 : t-110, bar=Math.min(120, H*.3);
      if(fr.drawers){ const n=fr.drawers, dh=fr.shutters ? (t-shTop)/n : H/n;
        for(let k=0;k<n;k++){ const yc=t-dh*k-Math.min(60, dh*.3); s+=`<line class="hdl" ${A({x1:(x0+x1)/2-bar/2, y1:-yc, x2:(x0+x1)/2+bar/2, y2:-yc})}/>`; } }
      const n=fr.shutters||0;
      for(let k=0;k<n;k++){ const left=n===1 || k%2===1, x=left ? x0+W*k/n+28 : x0+W*(k+1)/n-28, y=Math.min(hy, shTop-60);
        s+=`<line class="hdl" ${A({x1:x, y1:-(y-bar/2), x2:x, y2:-(y+bar/2)})}/>`; }
    }
    const vert=W<fs*3.3, cx=(x0+x1)/2, cy=b+H*(hTall ? .3 : .5);                 // on a tall unit, below the handles
    s+=`<text class="tag" ${A({'font-size':fs*.82, 'text-anchor':'middle', transform:`translate(${r1(cx)},${r1(-cy)})${vert ? ' rotate(-90)' : ''}`, dy:fs*.3})}>${esc(u.tag)}</text>`;
    if(f.chg && !vert) s+=`<text class="chgt" ${A({x:cx, y:-cy+fs*1.15, 'font-size':fs*.66, 'text-anchor':'middle'})}>${num(W)}${f.was && f.was.w!==Math.round(W) ? ` · was ${num(f.was.w)}` : ''}</text>`;
    return `<g class="u body${chg}${ed}${sel ? ' sel' : ''}" data-u="${f.i}">${s}</g>`;
  }
  // an editable size in the drawing (site check, the PM): a pill that opens the box to type what was measured
  const pill=(x, y, fs, text, edit, wid, anchor, cls)=>{ const wpx=fs*.58*String(text).length+fs*1.2, ax=anchor==='start' ? x : anchor==='end' ? x-wpx : x-wpx/2;
    return `<g class="ed${cls ? ' '+cls : ''}" data-edit="${edit}" data-wid="${esc(wid)}"><rect ${A({x:ax, y:y-fs*.98, width:wpx, height:fs*1.36, rx:fs*.68})}/><text ${A({x:ax+wpx/2, y:y, 'font-size':fs*.78, 'text-anchor':'middle'})}>${esc(text)}</text></g>`; };
  function elevSvg(R, w, s, view){
    const site=view==='site', F=site ? fitOf(w) : null, g=elevGeom(w, s, site), fs=g.fs, L=site ? F.L : w.len, HH=site ? F.H : SET.wallH, m=SITE.walls[w.id]||{};
    const edit=site && ROLE==='pm', front=site ? F.items : w.front, sideV=site && F.shift ? w.sideV.map(f=>({...f, X0:f.X0+F.shift, X1:f.X1+F.shift})) : w.sideV, tapU=ROLE==='pm';
    const ops=site ? w.ops.map(o=>{ const mo=(m.ops||{})[o.k]||{}, W=mo.w||o.w, X0=mo.from!=null ? mo.from : o.X0; return {...o, X0, X1:X0+W, w:W, sill:mo.sill!=null ? mo.sill : o.sill, head:mo.head||o.head, was:o}; }) : w.ops;
    let b='';
    b+=`<rect class="wall${site && (m.len || m.height) ? ' asm' : ''}" ${A({x:0, y:-HH, width:L, height:HH})}/>`;
    b+=`<rect ${A({x:-fs*.6, y:0, width:L+fs*1.2, height:fs*.5})} fill="url(#hatch)" stroke="none"/><line class="floor" ${A({x1:-fs*.6, y1:0, x2:L+fs*.6, y2:0})}/>`;
    // as measured: where the drawing had the wall's end, its height and the doors and windows, as ghosts
    if(site){
      if(L!==w.len){ const gx=F.shift ? F.shift : w.len; b+=`<g class="ghost"><line ${A({x1:gx, y1:fs*.4, x2:gx, y2:-SET.wallH})}/><text ${A({x:gx, y:fs*1.2, 'font-size':fs*.62, 'text-anchor':'middle'})}>drawn end</text></g>`; }
      if(HH!==SET.wallH) b+=`<g class="ghost"><line ${A({x1:0, y1:-SET.wallH, x2:L, y2:-SET.wallH})}/></g>`;
      ops.forEach(o=>{ const p=o.was; if(p && (p.X0!==o.X0 || p.w!==o.w || p.sill!==o.sill || p.head!==o.head)) b+=`<rect class="ghost" ${A({x:p.X0, y:-p.head, width:p.w, height:p.head-p.sill})}/>`; });
    }
    ops.forEach(o=>{ const x0=clampW(o.X0,L), x1=clampW(o.X1,L), tag=edit ? ` data-edit="op.${o.k}" data-wid="${esc(w.id)}"` : '';
      if(o.type==='door') b+=`<g class="op door${edit ? ' edop' : ''}"${tag}><rect ${A({x:x0, y:-o.head, width:x1-x0, height:o.head})}/><path d="M${r1(x0)} 0 L${r1(x1)} ${r1(-o.head/2)} L${r1(x0)} ${r1(-o.head)}"/><text ${A({x:(x0+x1)/2, y:-o.head-fs*.3, 'font-size':fs*.8, 'text-anchor':'middle'})}>${o.name}</text></g>`;
      else b+=`<g class="op win${edit ? ' edop' : ''}"${tag}><rect ${A({x:x0, y:-o.head, width:x1-x0, height:o.head-o.sill})}/><line ${A({x1:x0, y1:-o.sill, x2:x1, y2:-o.head})}/><line ${A({x1:x0, y1:-o.head, x2:x1, y2:-o.sill})}/><text ${A({x:(x0+x1)/2, y:-o.head-fs*.3, 'font-size':fs*.8, 'text-anchor':'middle'})}>${o.name}</text></g>`; });
    sideV.forEach(f=>{ const x0=clampW(f.X0,L), x1=clampW(f.X1,L); if(x1-x0<5 || f.u.kind==='appliance') return;
      b+=`<rect class="side" data-u="${f.i}" ${A({x:x0, y:-(f.u.mount+Math.max(f.u.h,18)), width:x1-x0, height:Math.max(f.u.h,18)})}/>`; });
    const ord=f=>f.u.kind==='top' ? 0 : f.u.kind==='unit' ? 1 : f.u.kind==='filler' ? 2 : 3;
    front.slice().sort((a,c)=>ord(a)-ord(c)).forEach(f=>{ b+=unitFront(f, fs, SEL && SEL.kind==='unit' && SEL.i===f.i, tapU); });
    if(site) F.adds.forEach(a=>{ b+=unitFront({ u:{ kind:'filler', role:'autoFiller', mount:a.mount, h:a.h }, i:-1, X0:a.X0, X1:a.X1, auto:true }, fs, false, false); });
    // as measured: what no longer fits, in red (past the wall's end, over the ceiling)
    if(site) front.filter(f=>f.u.kind==='unit').forEach(f=>{ const t=f.u.mount+f.u.h;
      if(f.X1>L+5) b+=`<rect class="clash" ${A({x:Math.max(f.X0,L), y:-t, width:f.X1-Math.max(f.X0,L), height:f.u.h})}/>`;
      if(f.X0<-5) b+=`<rect class="clash" ${A({x:f.X0, y:-t, width:Math.min(f.X1,0)-f.X0, height:f.u.h})}/>`;
      if(t>HH+5) b+=`<rect class="clash" ${A({x:f.X0, y:-t, width:f.X1-f.X0, height:t-Math.max(HH,f.u.mount)})}/>`; });
    if(!site){                                                                   // as drawn: what the PM measured, over it
      if(m.len) b+=`<g class="meas"><line ${A({x1:m.len, y1:fs*.2, x2:m.len, y2:-HH-fs*.4})}/><text ${A({x:m.len, y:-HH-fs*.6, 'font-size':fs*.75, 'text-anchor':m.len>L-fs*3 ? 'end' : 'middle'})}>measured ${num(m.len)}</text></g>`;
      if(m.height) b+=`<g class="meas"><line ${A({x1:0, y1:-m.height, x2:L, y2:-m.height})}/></g>`;
      w.ops.forEach(o=>{ const mo=(m.ops||{})[o.k]; if(!mo) return; const X0=mo.from!=null ? mo.from : o.X0, W=mo.w||o.w, s0=mo.sill!=null ? mo.sill : o.sill, h=mo.head||o.head;
        if(X0!==o.X0 || W!==o.w || s0!==o.sill || h!==o.head) b+=`<rect class="meas" ${A({x:X0, y:-h, width:W, height:h-s0})}/>`; });
    }
    // dimensions: openings over the wall; each level of units, then the wall, under it; heights from the floor at the side
    let d='';
    const xr=Math.max(L, site ? Math.max(...front.map(f=>f.X1), L) : L);
    // every number in a chain can be tapped by the PM: a unit's width, a space (moves the units beside it), a door or
    // window, the wall itself
    const tapOK=ROLE==='pm', wid=esc(w.id), near=(x,y)=>Math.abs(x-y)<=3;
    const opTap=tapOK ? (a,b)=>{ const o=ops.find(o=>near(clampW(o.X0,L),a) && near(clampW(o.X1,L),b)); return o ? `data-edit="op.${o.k}" data-wid="${wid}"` : ''; } : null;
    if(ops.length) d+=dimH(uniq([0, L, ...ops.flatMap(o=>[clampW(o.X0,L), clampW(o.X1,L)])], 3), -Math.max(HH, SET.wallH)-fs*1.9, fs, ops.map(o=>[o.X0, o.X1, o.w]), opTap);
    g.lv.forEach((lv,k)=>{ const its=front.filter(f=>isBody(f.u) && levelOf(f.was||f.u)===lv), adds=site ? F.adds.filter(a=>a.lv===lv) : [], y=fs*2.3*(k+1);
      const tap=tapOK ? (a,b)=>{ const own=its.find(f=>f.i>=0 && near(clampW(f.X0,L),a) && near(clampW(f.X1,L),b)) || its.find(f=>f.i>=0 && f.X0<=a+3 && f.X1>=b-3);
        if(own) return `data-dim="unit" data-i="${own.i}"`; if(adds.some(x=>near(x.X0,a))) return '';
        return `data-dim="gap" data-wid="${wid}" data-a="${r1(a)}" data-b="${r1(b)}"`; } : null;
      d+=dimH(uniq([0, L, ...its.flatMap(f=>[clampW(f.X0,L), clampW(f.X1,L)]), ...adds.flatMap(a=>[a.X0, a.X1])], 3), y, fs, its.map(f=>[f.X0, f.X1, f.chg ? Math.round(f.X1-f.X0) : f.u.w]), tap)+`<text class="lvl" ${A({x:xr+fs*.7, y:y+fs*.3, 'font-size':fs*.75})}>${LEVEL[lv]}</text>`; });
    const yW=fs*2.3*(g.lv.length+1);
    d+=dimH([0, L], yW, fs, null, tapOK ? ()=>`data-edit="len" data-wid="${wid}"` : null)+`<text class="lvl" ${A({x:xr+fs*.7, y:yW+fs*.3, 'font-size':fs*.75})}>Wall</text>`;
    const hs=uniq([0, HH, ...front.filter(f=>f.u.kind!=='appliance').flatMap(f=>[f.u.mount, f.u.mount+f.u.h]), ...ops.flatMap(o=>[o.sill, o.head])].filter(v=>v>=0 && v<=Math.max(HH, SET.wallH)+5), 14), xv=xr+fs*1.5;
    const grp=[]; hs.forEach(h=>{ const g=grp[grp.length-1]; if(g && h-g[g.length-1]<fs*1.1) g.push(h); else grp.push([h]); });   // close heights share a label
    d+=`<g class="dim"><line ${A({x1:xv, y1:0, x2:xv, y2:-HH})}/>`+hs.map(h=>`<line ${A({x1:xv-fs*.3, y1:-h+fs*.3, x2:xv+fs*.3, y2:-h-fs*.3})}/>`).join('')
      +grp.map(g=>`<text ${A({x:xv+fs*.5, y:-g[0]+fs*.3, 'font-size':fs*.78})}>${g[0] ? '+'+g.map(num).join(' / ') : 'Floor'}</text>`).join('')+`</g>`;
    // the sizes the PM types in: the wall's length and its height (a door, window, unit or filler is clicked on itself)
    if(edit){
      d+=pill(L/2, yW+fs*1.8, fs, m.len ? `${num(m.len)} measured · drawn ${num(w.len)}` : `Measure length  ·  drawn ${num(w.len)}`, 'len', w.id, 'middle', m.len ? 'done' : '');
      d+=pill(fs*.4, -HH+fs*1.5, fs, m.height ? `Height ${num(m.height)} measured` : `Measure height  ·  ${num(SET.wallH)}`, 'height', w.id, 'start', m.height ? 'done' : '');
    }
    const px=v=>Math.round(v*s), top=Math.max(HH, SET.wallH), extra=edit ? fs*1.9 : 0;
    return { svg:`<svg class="elev" data-w="${esc(w.id)}" width="${px(g.W)}" height="${px(g.H+extra)}" viewBox="${r1(g.x0-g.ML)} ${r1(-top-g.MT)} ${r1(g.W)} ${r1(g.H+extra)}">${defs(fs)}${b}${d}</svg>`, g };
  }
  const defs=fs=>`<defs><pattern id="hatch" width="${r1(fs*.5)}" height="${r1(fs*.5)}" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><line class="hl" x1="0" y1="0" x2="0" y2="${r1(fs*.5)}" stroke-width="${r1(fs*.06)}"/></pattern>`
    +`<pattern id="hatchA" width="${r1(fs*.42)}" height="${r1(fs*.42)}" patternUnits="userSpaceOnUse" patternTransform="rotate(-45)"><line class="hla" x1="0" y1="0" x2="0" y2="${r1(fs*.42)}" stroke-width="${r1(fs*.09)}"/></pattern></defs>`;
  function freeSvg(R, items, s){         // units standing away from the walls (an island, a table), side by side
    const fs=10.5/s; let x=0, b='';
    items.forEach(({u,i})=>{ b+=unitFront({u, i, X0:x, X1:x+u.w}, fs, SEL && SEL.kind==='unit' && SEL.i===i); x+=u.w+fs*2; });
    const W=Math.max(x-fs*2, 1), Hm=Math.max(...items.map(({u})=>u.mount+u.h), 900);
    b+=`<line class="floor" ${A({x1:-fs, y1:0, x2:W+fs, y2:0})}/>`;
    return `<svg class="elev" width="${Math.round((W+fs*2)*s)}" height="${Math.round((Hm+fs*3)*s)}" viewBox="${r1(-fs)} ${r1(-Hm-fs*2)} ${r1(W+fs*2)} ${r1(Hm+fs*3)}">${defs(fs)}${b}</svg>`;
  }

  /* ---------------- a room's plan ---------------- */
  function bboxOf(parts){ return { x0:Math.min(...parts.map(p=>p.x)), y0:Math.min(...parts.map(p=>p.y)), x1:Math.max(...parts.map(p=>p.x+p.w)), y1:Math.max(...parts.map(p=>p.y+p.h)) }; }
  function planGeom(R, s){ const fs=10.5/s, T=SET.wallT, pad=T+fs*4.6, b=bboxOf(R.parts); return { fs, T, pad, b, W:b.x1-b.x0+pad*2, H:b.y1-b.y0+pad*2 }; }
  function planSvg(R, s){
    const g=planGeom(R, s), fs=g.fs, T=g.T; let fu='', un='', hi='', wl='', op='', tg='', lt='', dm='';
    const N={T:[0,1], B:[0,-1], L:[1,0], R:[-1,0]};
    const ins=insOf(), at=(p,S,a)=>S==='T' ? [p.x+a, p.y+ins] : S==='B' ? [p.x+a, p.y+p.h-ins] : S==='L' ? [p.x+ins, p.y+a] : [p.x+p.w-ins, p.y+a];
    R.furniture.forEach(f=>{ const fw=f.x1-f.x0, n=Math.floor(fw/(fs*.62*.52)), nm=String(f.name).split(',')[0], t=nm.length>n ? nm.slice(0, Math.max(0, n-1)).trim()+'…' : nm;
      fu+=`<g class="furn"><rect ${A({x:f.x0, y:f.y0, width:fw, height:f.y1-f.y0})}/>${n>=4 ? `<text ${A({x:(f.x0+f.x1)/2, y:(f.y0+f.y1)/2, 'font-size':fs*.62, 'text-anchor':'middle', dy:fs*.2})}>${esc(t)}</text>` : ''}</g>`; });
    R.units.forEach((u,i)=>{
      const sel=SEL && SEL.kind==='unit' && SEL.i===i, r=`<rect ${A({x:u.x0, y:u.y0, width:u.x1-u.x0, height:u.y1-u.y0})}/>`, high=u.mount>=1200 && u.kind!=='top';
      const fe=u.side==='T' ? [u.x0,u.y1,u.x1,u.y1] : u.side==='B' ? [u.x0,u.y0,u.x1,u.y0] : u.side==='L' ? [u.x1,u.y0,u.x1,u.y1] : [u.x0,u.y0,u.x0,u.y1];
      const cls=`u ${u.kind}${high ? ' high' : ''}${sel ? ' sel' : ''}${(SITE.edits||{})[u.tag] ? ' chg' : ''}`;
      if(u.kind==='appliance' && u.d2==='hob'){ const cx=(u.x0+u.x1)/2, cy=(u.y0+u.y1)/2, q=Math.min(u.x1-u.x0, u.y1-u.y0)/4;
        un+=`<g class="${cls}" data-u="${i}">${r}${[[-1,-1],[1,-1],[-1,1],[1,1]].map(([a,c])=>`<circle ${A({cx:cx+a*q, cy:cy+c*q, r:q*.62})}/>`).join('')}</g>`; return; }
      if(u.kind==='appliance' && u.d2==='sink'){ un+=`<g class="${cls}" data-u="${i}">${r}<rect ${A({x:u.x0+60, y:u.y0+60, width:Math.max(0,u.x1-u.x0-120), height:Math.max(0,u.y1-u.y0-120), rx:50})}/></g>`; return; }
      const body=`<g class="${cls}" data-u="${i}" ${u.kind==='unit' && !high ? tint(u,.3) : ''}>${r}${u.kind==='unit' ? `<line class="fe" ${A({x1:fe[0], y1:fe[1], x2:fe[2], y2:fe[3]})}/>` : ''}</g>`;
      if(high) hi+=body; else un+=body;
      if(u.kind==='unit'){ const n=N[u.side], dep=Math.abs(u.side==='T'||u.side==='B' ? u.y1-u.y0 : u.x1-u.x0), k=(high ? -1 : 1)*dep*.2;
        const cx=(u.x0+u.x1)/2+n[0]*k, cy=(u.y0+u.y1)/2+n[1]*k, vert=(u.side==='L'||u.side==='R') && (u.y1-u.y0)>(u.x1-u.x0)*1.2 && (u.x1-u.x0)<fs*3.2;
        tg+=`<text class="tag${high ? ' hi' : ''}${sel ? ' sel' : ''}" data-u="${i}" ${A({'font-size':fs*(high ? .68 : .78), 'text-anchor':'middle', dy:fs*.28, transform:`translate(${r1(cx)},${r1(cy)})${vert ? ' rotate(-90)' : ''}`})}>${esc(u.tag.replace(R.code+'-', ''))}</text>`; }
    });
    wallsOf(R);
    R.parts.forEach((p,pi)=>SIDES.forEach(S=>{
      const w=R._walls.find(x=>x.part===pi && x.side===S), L=lenOf(S,p);
      if(!w){ const [ax,ay]=at(p,S,0), [bx,by]=at(p,S,L); wl+=`<line class="open" ${A({x1:ax, y1:ay, x2:bx, y2:by})}/>`; return; }
      const cuts=p.openings.filter(o=>o.side===S).map(o=>[o.at-o.w/2, o.at+o.w/2]).sort((a,c)=>a[0]-c[0]); let cur=ins-T;
      const band=(a,c)=>{ if(c-a<1) return; const r=S==='T' ? {x:p.x+a, y:p.y+ins-T, width:c-a, height:T} : S==='B' ? {x:p.x+a, y:p.y+p.h-ins, width:c-a, height:T} : S==='L' ? {x:p.x+ins-T, y:p.y+a, width:T, height:c-a} : {x:p.x+p.w-ins, y:p.y+a, width:T, height:c-a};
        wl+=`<rect class="wallb" ${A(r)}/>`; };
      cuts.forEach(([a,c])=>{ band(cur, a); cur=Math.max(cur, c); }); band(cur, L+T-ins);
      // the wall's letter, outside it; click it for the wall; a measured wall's letter is ringed
      const n=N[S], [mx,my]=at(p,S,L/2), lx=mx-n[0]*(T+fs*1.7), ly=my-n[1]*(T+fs*1.7), on=SEL && SEL.kind==='wall' && SEL.id===w.id, done=!!(SITE.walls[w.id]||{}).len;
      lt+=`<g class="wl${w.drawn ? '' : ' bare'}${on ? ' sel' : ''}${done ? ' done' : ''}" data-w="${esc(w.id)}"><circle ${A({cx:lx, cy:ly, r:fs*1.05})}/><text ${A({x:lx, y:ly, dy:fs*.36, 'font-size':fs*1.05, 'text-anchor':'middle'})}>${w.letter}</text></g>`;
      // doors and windows in the gaps
      p.openings.filter(o=>o.side===S).forEach(o=>{
        const a0=o.at-o.w/2, a1=o.at+o.w/2, P0=at(p,S,a0), P1=at(p,S,a1), out=[-n[0]*T, -n[1]*T];
        if(o.type==='window'){ [1/3, 2/3].forEach(f=>{ op+=`<line class="glz" ${A({x1:P0[0]+out[0]*f, y1:P0[1]+out[1]*f, x2:P1[0]+out[0]*f, y2:P1[1]+out[1]*f})}/>`; });
          [P0,P1].forEach(Q=>{ op+=`<line class="jamb" ${A({x1:Q[0], y1:Q[1], x2:Q[0]+out[0], y2:Q[1]+out[1]})}/>`; }); return; }
        if(o.slide){ const lerp=(f)=>[P0[0]+(P1[0]-P0[0])*f, P0[1]+(P1[1]-P0[1])*f];          // two panels, overlapping, one behind the other
          [[0, .6, .35], [.4, 1, .65]].forEach(([a,c,f])=>{ const Q0=lerp(a), Q1=lerp(c); op+=`<line class="sld" ${A({x1:Q0[0]+out[0]*f, y1:Q0[1]+out[1]*f, x2:Q1[0]+out[0]*f, y2:Q1[1]+out[1]*f})}/>`; }); return; }
        const H=o.hinge==='end' ? P1 : P0, F=o.hinge==='end' ? P0 : P1, dir=o.swing==='out' ? [-n[0], -n[1]] : n, Pt=[H[0]+dir[0]*o.w, H[1]+dir[1]*o.w];
        const cr=(Pt[0]-H[0])*(F[1]-H[1])-(Pt[1]-H[1])*(F[0]-H[0]);
        op+=`<g class="door"><line ${A({x1:H[0], y1:H[1], x2:Pt[0], y2:Pt[1]})}/><path d="M${r1(Pt[0])} ${r1(Pt[1])} A${r1(o.w)} ${r1(o.w)} 0 0 ${cr>0 ? 1 : 0} ${r1(F[0])} ${r1(F[1])}"/></g>`;
      });
    }));
    R.parts.forEach(p=>{ dm+=dimH([p.x+ins, p.x+p.w-ins], p.y-T-fs*3.6, fs)+dimV([p.y+ins, p.y+p.h-ins], p.x-T-fs*3.6, fs); });   // clear sizes, face to face
    const s0=v=>Math.round(v*s);
    return `<svg class="plan" width="${s0(g.W)}" height="${s0(g.H)}" viewBox="${r1(g.b.x0-g.pad)} ${r1(g.b.y0-g.pad)} ${r1(g.W)} ${r1(g.H)}">${defs(fs)}<g class="floorp">${R.parts.map(p=>`<rect ${A({x:p.x, y:p.y, width:p.w, height:p.h})}/>`).join('')}</g>${fu}${un}${hi}${wl}${op}${tg}${lt}${dm}</svg>`;
  }
  function keySvg(R){
    const all=SET.rooms.flatMap(x=>x.parts), b=bboxOf(all), W=b.x1-b.x0, H=b.y1-b.y0;
    return `<svg class="key" viewBox="${b.x0-300} ${b.y0-300} ${W+600} ${H+600}" preserveAspectRatio="xMidYMid meet">${SET.rooms.map(x=>x.parts.map(p=>`<rect class="${x===R ? 'on' : ''}" ${A({x:p.x, y:p.y, width:p.w, height:p.h})}/>`).join('')).join('')}</svg>`;
  }

  /* ---------------- the page ---------------- */
  const lockChip=()=>SET.version.locked ? `<span class="chip ok">Locked v${SET.version.n}${SET.version.at ? ' · '+new Date(SET.version.at).toLocaleDateString('en-IN',{day:'numeric', month:'short'}) : ''}</span>` : `<span class="chip bad">Draft: not locked</span>`;
  function header(){
    const t=tally(), pct=t.need ? Math.round(t.measured/t.need*100) : 0;
    $('#hd-meta').innerHTML=`<b>${esc(SET.home.customer)}</b><span>${esc(SET.home.name)}${SET.version.option ? ' · '+esc(SET.version.option) : ''}</span>${lockChip()}`;
    const dc=SET.rooms.reduce((n,R)=>n+designChecks(R).length, 0);
    $('#hd-site').innerHTML=`<span class="ring" style="--p:${pct}"><i>${t.measured}/${t.need}</i></span><span class="hs">walls measured</span>`
      +[t.changes ? `<span class="pill-s amber">${t.changes} changed</span>` : '', t.toConfirm ? `<span class="pill-s amber">${t.toConfirm} to check</span>` : '', t.toReview ? `<span class="pill-s red">${t.toReview} with the designer</span>` : '', t.sentBack ? `<span class="pill-s amber">${t.sentBack} sent back</span>` : '', dc ? `<span class="pill-s red">${dc} in the design</span>` : ''].join('');
    $$('#modes button').forEach(b=>b.classList.toggle('on', b.dataset.mode===MODE));
    $$('#roles button').forEach(b=>b.classList.toggle('on', b.dataset.role===ROLE));
    document.body.classList.toggle('site', MODE==='site'); document.body.classList.toggle('pm', ROLE==='pm');
  }
  function roomsList(){
    $('#rooms').innerHTML=`<div class="rl-h">Rooms</div>`+SET.rooms.map((R,k)=>{ const ws=wallsOf(R).filter(w=>w.drawn), m=ws.filter(w=>(SITE.walls[w.id]||{}).len).length;
      const open=SITE.log.filter(e=>e.room===R.code && ['confirm','review','sentback'].includes(e.state)).length, bad=open+designChecks(R).length, pct=ws.length ? m/ws.length*100 : 0;
      return `<button class="rl${k===ROOM ? ' on' : ''}" data-room="${k}"><span class="rc">${esc(R.code)}</span><span class="rn">${esc(R.label)}<small>${R.units.filter(u=>u.kind==='unit').length} units · ${ws.length} wall${ws.length===1?'':'s'}</small><i class="bar"><b style="width:${pct}%"></b></i></span>${bad ? `<span class="badge">${bad}</span>` : ''}</button>`; }).join('');
  }
  function sheet(){
    const R=SET.rooms[ROOM], ws=wallsOf(R), drawn=ws.filter(w=>w.drawn), bare=ws.filter(w=>!w.drawn), free=freeOf(R), site=MODE==='site';
    $('#sheet').innerHTML=`
      <div class="sh-hd"><div><div class="ey">${esc(R.code)} · ${site ? 'as measured, held to plan' : 'as designed'}</div><h1>${esc(R.label)}</h1></div>
        <div class="legend"><span><i class="lg base"></i>Units</span><span><i class="lg fill"></i>Fillers and panels</span>${site ? '<span><i class="lg chg"></i>Changed to hold the plan</span><span><i class="lg ghost"></i>Where it was drawn</span><span><i class="lg clash"></i>No longer fits</span>' : '<span><i class="lg high"></i>Overhead (dashed on the plan)</span><span><i class="lg meas"></i>As measured</span>'}</div></div>
      ${ROLE==='pm' ? `<div class="howto"><span class="orb sm"></span><div><b>Tap any number in the drawing to change it:</b> a unit's or filler's width, a space (the units beside it move), a door or window, the wall. Or tap the unit itself. The drawing holds the plan, and the assistant checks every change.</div></div>` : ''}
      <div class="sh-body">
        <section class="card plan-card"><div class="card-h"><b>Plan</b><span>Walls lettered clockwise</span></div><div class="keyw">${keySvg(R)}</div><div class="plan-box" id="planBox"></div>
          ${bare.length ? `<div class="note">No units on wall${bare.length>1?'s':''} ${bare.map(w=>w.letter).join(', ')}.</div>` : ''}</section>
        <section class="elevs">${drawn.map(w=>{ const m=SITE.walls[w.id]||{}; return `<div class="card el-card${SEL && SEL.kind==='wall' && SEL.id===w.id ? ' on' : ''}" data-w="${esc(w.id)}"><div class="card-h"><b>Wall ${w.letter}</b><span>${num(w.len)} drawn${m.len ? ` · <em>${num(m.len)} measured</em>` : ''} · ${w.front.filter(f=>f.u.kind==='unit').length} units${w.ops.length ? ' · '+w.ops.map(o=>o.name).join(', ') : ''}</span>${flagDot(w)}</div><div class="el-box" data-wbox="${esc(w.id)}"></div></div>`; }).join('')}
          ${free.length ? `<div class="card el-card"><div class="card-h"><b>Away from the walls</b><span>${free.map(x=>x.u.tag).join(', ')}</span></div><div class="el-box" data-free="1"></div></div>` : ''}
          ${drawn.length ? '' : `<div class="card"><div class="note">No units stand against this room's walls.</div></div>`}
        </section>
      </div>`;
    draw();
  }
  const flagDot=w=>{ const c=checks(w); return c.some(x=>x.lv==='bad') ? '<i class="dot bad"></i>' : c.some(x=>x.lv==='warn') ? '<i class="dot warn"></i>' : c.length ? '<i class="dot ok"></i>' : ''; };
  // fill the SVGs at one scale for all the room's elevations, so walls compare at a glance
  function draw(){
    const R=SET.rooms[ROOM], drawn=wallsOf(R).filter(w=>w.drawn), pb=$('#planBox'), site=MODE==='site';
    const fit=(geo, W, H)=>{ let s=1; for(let k=0;k<3;k++){ const g=geo(s); s=Math.min(W/g.W, H/g.H); } return s; };     // margins grow with the text, so fit twice over
    if(pb){ const W=pb.clientWidth||400; pb.innerHTML=planSvg(R, fit(s=>planGeom(R, s), W, Math.max(420, innerHeight-300))); }
    const boxes=$$('.el-box[data-wbox]'); if(boxes.length){ const cw=boxes[0].clientWidth||500;
      const s=Math.min(0.35, ...drawn.map(w=>fit(x=>elevGeom(w, x, site), cw, 1e9)));
      boxes.forEach(b=>{ const w=drawn.find(x=>x.id===b.dataset.wbox); b.innerHTML=elevSvg(R, w, s, site ? 'site' : 'draw').svg; });
      const fb=$('.el-box[data-free]'); if(fb) fb.innerHTML=freeSvg(R, freeOf(R), s); }
  }
  function inspector(){
    const R=SET.rooms[ROOM]; let h='';
    if(SEL && SEL.kind==='unit'){ const u=R.units[SEL.i], w=wallOfUnit(R, SEL.i), F=w && fitOf(w), f=F && F.items.find(x=>x.i===SEL.i), ed=(SITE.edits||{})[u.tag];
      const row=(k,v)=>v ? `<div class="kv"><span>${k}</span><b>${v}</b></div>` : '';
      h=`<div class="sel-box"><div class="ins-tag">${esc(u.tag)}</div><h3>${esc(u.name)}</h3>${u.line ? `<div class="ins-line">In the quotation: ${esc(u.line)}</div>` : ''}
        ${row('Code', esc(u.code))}
        ${row('Size', `${num(ed && ed.w || u.w)} wide × ${num(u.d)} deep × ${num(ed && ed.h || u.h)} high${ed ? ' <i class="amber">changed</i>' : ''}`)}
        ${row('Can be made', esc(sizesWords(u)))}
        ${row('Fitting height', `${num(u.mount)} to ${num(u.mount+(ed && ed.h || u.h))} from the floor`)}
        ${w ? row('Where', `Wall ${w.letter}, ${num(clampW(f.X0,F.L))} to ${num(clampW(f.X1,F.L))} from its left end`) : row('Where', 'Away from the walls')}
        ${row('Front', esc(frontWords(u)))}
        ${u.finish ? `<div class="kv"><span>Finish</span><b><i class="sw" style="background:${esc(u.finish.col||'#eee')}"></i>${esc(u.finish.name)}</b></div>` : ''}
        ${ROLE==='pm' && w ? `<button class="b1 wide" data-editu="${SEL.i}">Change its size</button>` : ''}</div>`;
    } else if(SEL && SEL.kind==='wall'){ const w=wallsOf(R).find(x=>x.id===SEL.id); if(w) h=wallPanel(R, w); }
    else if(MODE!=='site') h=`<div class="ins-empty"><b>Click a unit</b> in the plan or an elevation for its size, fitting height, front and finish, or a <b>wall letter</b> for the wall. <b>Site check</b>, above, is where the PM measures and changes sizes.</div>`;
    $('#insp').innerHTML=h+(MODE==='site' ? (ROLE==='designer' ? reviewPanel() : assistantPanel()) : designerList());
  }
  function wallPanel(R, w){
    const m=SITE.walls[w.id]||{}, site=MODE==='site';
    let h=`<div class="sel-box"><div class="ins-tag">Wall ${w.letter}</div><h3>${esc(R.label)}</h3>
      <div class="kv"><span>Drawn</span><b>${num(w.len)} long · ${num(SET.wallH)} high</b></div>
      ${m.len || m.height ? `<div class="kv"><span>Measured</span><b>${m.len ? num(m.len)+' long' : ''}${m.len && m.height ? ' · ' : ''}${m.height ? num(m.height)+' high' : ''}</b></div>` : ''}
      <div class="kv"><span>Units</span><b>${w.front.filter(f=>f.u.kind==='unit').map(f=>f.u.tag.replace(R.code+'-', '')).join(', ') || 'None'}</b></div>`;
    if(site && ROLE==='pm') h+=`<div class="form" data-wall="${esc(w.id)}"><label class="chk"><input type="checkbox" data-f="masked" ${m.masked ? 'checked' : ''}> Masked on site</label>
        <label class="nt">Note for the designer<textarea data-f="note" rows="2" placeholder="Anything else on this wall">${esc(m.note||'')}</textarea></label></div>`;
    const c=checks(w);
    if(c.length) h+=`<div class="checks">${c.map(x=>`<div class="ck ${x.lv}">${esc(x.t)}</div>`).join('')}</div>`;
    return h+'</div>';
  }
  // what each state means, to whom
  const STATE={ confirm:['Check this', 'warn'], accepted:['Accepted by the assistant', 'ok'], review:['With the designer', 'bad'], approved:['Designer: design to change', 'info'],
    sentback:['Designer: measure again', 'warn'], remeasure:['Measuring again', 'muted'], superseded:['Replaced', 'muted'], closed:['Done', 'ok'], noted:['Noted', 'muted'] };
  const hhmm=t=>t ? new Date(t+'Z').toLocaleTimeString('en-IN', { hour:'2-digit', minute:'2-digit' }) : '';
  function entryHTML(e){
    const fresh=e.id===NEWID ? ' new' : '';
    if(e.kind==='chat') return `<div class="bub ${e.by==='PM' ? 'me' : 'bot'}${fresh}"><i>${e.by==='PM' ? 'You' : 'Assistant'} · ${hhmm(e.at)}</i>${esc(e.said)}</div>`;
    const [lab, cls]=STATE[e.state]||['', 'muted'], R=roomOfCode(e.room), k=SET.rooms.indexOf(R);
    let btn='';
    if(ROLE==='pm' && e.state==='confirm') btn=(e.options||[]).map(o=>`<button class="b1" data-act="use" data-id="${e.id}" data-v="${o.value}">${esc(o.label)}</button>`).join('')+`<button data-act="confirm" data-id="${e.id}">${e.kind==='change' ? 'Keep it' : 'It is right'}</button><button data-act="remeasure" data-id="${e.id}">I will measure again</button>`;
    if(ROLE==='designer' && e.state==='review') btn=`<input class="dnote" data-note="${e.id}" placeholder="A note for the PM (optional)"><button class="b1" data-act="approve" data-id="${e.id}">Accept: I will change the design</button><button data-act="sendback" data-id="${e.id}">Send back${e.kind==='change' ? ': undo it' : ': measure again'}</button>`;
    const last=e.trail.filter(t=>t.by==='Designer').slice(-1)[0];
    return `<div class="ae ${cls}${e.state==='superseded' ? ' old' : ''}${fresh}"><div class="ae-h"><button class="ae-w" data-room="${k}" ${e.wall ? `data-goto="${esc(e.wall)}"` : ''}>${esc(e.room)} · ${esc(e.what)}</button><span class="st ${cls}">${lab}</span></div>
      ${e.value!=null ? `<div class="ae-v"><b>${num(e.value)}</b> <small>${e.kind==='change' ? 'was' : 'drawn'} ${num(e.drawn)}${e.via==='words' ? ' · from your words' : ''}</small></div>` : ''}
      <div class="ae-s">${esc(e.said)}</div>${e.fix && ['review','approved','sentback','confirm'].includes(e.state) ? `<div class="ae-fix"><b>Proposed:</b> ${esc(e.fix)}</div>` : ''}
      ${last && ['approved','sentback'].includes(e.state) ? `<div class="ae-d"><b>Designer:</b> ${esc(last.said)}</div>` : ''}
      ${btn ? `<div class="ae-b">${btn}</div>` : ''}
      <details class="ae-t"><summary>Who said what (${e.trail.length})</summary>${e.trail.map(t=>`<div><i>${esc(t.by)} · ${hhmm(t.at)}</i> ${esc(t.said)}</div>`).join('')}</details></div>`;
  }
  function assistantPanel(){
    const live=SITE.log.filter(e=>e.state!=='superseded').slice(0, 40);
    return `<div class="asst"><div class="asst-h"><span class="orb"></span><div><b>Site assistant</b><small>${thinking ? 'reading what you said…' : 'checks every size and change'}</small></div></div>
      ${thinking ? '<div class="typing"><i></i><i></i><i></i></div>' : ''}
      ${live.length ? live.map(entryHTML).join('') : `<div class="empty-a">Nothing yet. Tap a size in the drawing, or tell me below what you measured or want changed.</div>`}
      ${designChecksHTML()}</div>`;
  }
  function reviewPanel(){
    const mine=SITE.log.filter(e=>e.state==='review'), rest=SITE.log.filter(e=>e.state!=='review' && e.state!=='superseded' && e.kind!=='chat').slice(0, 30);
    return `<div class="asst"><div class="asst-h"><span class="orb des"></span><div><b>For you to decide</b><small>${mine.length ? mine.length+' from site' : 'nothing waiting'}</small></div></div>
      <div class="hint" style="margin:-2px 0 10px">The assistant accepts what the design's rules absorb and asks the PM about likely slips. What reaches you breaks the design as it stands.</div>
      ${mine.map(entryHTML).join('')}
      ${designChecksHTML()}
      ${rest.length ? `<div class="dl-h" style="margin-top:14px">On site, decided</div>${rest.map(entryHTML).join('')}` : ''}</div>`;
  }
  function designChecksHTML(){
    const items=[]; SET.rooms.forEach((R,k)=>designChecks(R).forEach(c=>items.push({k, R, c})));
    return items.length ? `<div class="dl"><div class="dl-h">In the design <span>${items.length}</span></div>${items.map(x=>`<button class="dli bad" data-room="${x.k}" data-unit="${x.c.i}"><b>${esc(x.R.code)} · In the design</b>${esc(x.c.t)}</button>`).join('')}</div>` : '';
  }
  function designerList(){
    const items=[];
    SET.rooms.forEach((R,k)=>wallsOf(R).filter(w=>w.drawn).forEach(w=>{ const m=SITE.walls[w.id]||{};
      checks(w).filter(c=>c.lv!=='ok').forEach(c=>items.push({k, w, R, c})); if(m.note) items.push({k, w, R, c:{lv:'note', t:m.note}}); }));
    return (items.length ? `<div class="dl"><div class="dl-h">From site <span>${items.length}</span></div>${items.map(x=>`<button class="dli ${x.c.lv}" data-room="${x.k}" data-goto="${esc(x.w.id)}"><b>${esc(x.R.code)} · Wall ${x.w.letter}</b>${esc(x.c.t)}</button>`).join('')}</div>` : '')+designChecksHTML();
  }
  function render(){ header(); roomsList(); sheet(); inspector(); const c=$('#cmd'); if(c) c.classList.toggle('show', ROLE==='pm'); }
  function keepScroll(fn){ const a=$('#sheet') && $('#sheet').scrollTop, b=$('#insp') && $('#insp').scrollTop; fn(); if($('#sheet')) $('#sheet').scrollTop=a||0; if($('#insp')) $('#insp').scrollTop=b||0; }

  /* ---------------- typing a size in the drawing ---------------- */
  function openPop(target, edit, x, y, span){
    let R, w, fields, title, sub='';
    if(edit==='gap'){ w=wallById(target); R=roomOfCode(target.split('|')[0]); const was=Math.round(span.b-span.a);
      title=`Space on wall ${w.letter}`; sub='Changing it moves the units beside it'; fields=[['gap', 'Space', null, was]]; }
    else if(edit==='unit'){ R=SET.rooms[ROOM]; const i=+target, u=R.units[i]; w=wallOfUnit(R, i); const ed=(SITE.edits||{})[u.tag]||{};
      title=`${u.tag} · ${u.kind==='filler' ? frontWords(u) : u.name.split(',')[0]}`; sub=sizesWords(u);
      fields=[[`unit.${i}.w`, 'Width', ed.w, u.w], ...(u.kind==='unit' || /TopFiller|loftBase/.test(u.role||'') || (u.sizes||{}).h ? [[`unit.${i}.h`, 'Height', ed.h, u.h]] : [])]; }
    else { w=wallById(target); R=roomOfCode(target.split('|')[0]); if(!w) return;
      if(edit==='len'){ title=`Wall ${w.letter} length`; fields=[['len', 'Wall to wall', readingOf(w,'len'), w.len]]; }
      else if(edit==='height'){ title=`Wall ${w.letter} height`; fields=[['height', 'Floor to ceiling', readingOf(w,'height'), SET.wallH]]; }
      else { const k=edit.split('.')[1], o=opOf(w,k); title=`${o.name} on wall ${w.letter}`;
        fields=[[`op.${k}.from`, 'From the left end'], [`op.${k}.w`, 'Width'], ...(o.type==='door' ? [] : [[`op.${k}.sill`, 'Sill']]), [`op.${k}.head`, o.type==='door' ? 'Height' : 'Head']].map(([f,l])=>[f, l, readingOf(w,f), drawnOf(w,f)]); } }
    let p=$('#pop'); if(!p){ p=document.createElement('div'); p.id='pop'; document.body.appendChild(p); }
    p.innerHTML=`<form id="popForm" autocomplete="off"><div class="pop-h"><span class="orb sm"></span><div><b>${esc(R.code)} · ${esc(title)}</b>${sub ? `<small>${esc(sub)}</small>` : ''}</div></div>${fields.map(([f, lab, v, d])=>
      `<label>${lab}<span class="pin"><input type="number" inputmode="numeric" data-pf="${f}" value="${v==null ? '' : v}" placeholder="${d}"><em>mm</em></span>
        <span class="steps">${[-10,-5,5,10].map(n=>`<button type="button" data-step="${n}" data-for="${f}">${n>0 ? '+'+n : n}</button>`).join('')}<small>${edit==='unit' ? 'design' : 'drawn'} ${num(d)}</small></span></label>`).join('')}
      <div class="pop-b"><button type="submit" class="b1">Check it</button><button type="button" id="popNo">Cancel</button></div><div class="pop-n">Enter checks it · Esc cancels</div></form>`;
    p.dataset.target=target; p.dataset.edit=edit; if(span){ p.dataset.a=span.a; p.dataset.b=span.b; } p.style.display='block'; p.classList.remove('in'); void p.offsetWidth; p.classList.add('in');
    $('#popForm', p).onsubmit=ev=>{ ev.preventDefault(); savePop(); };
    const r=p.getBoundingClientRect(); p.style.left=Math.max(8, Math.min(innerWidth-r.width-8, x-r.width/2))+'px'; p.style.top=Math.max(8, Math.min(innerHeight-r.height-8, y+14))+'px';
    const first=p.querySelector('input'); first.focus(); first.select();
  }
  function closePop(){ const p=$('#pop'); if(p) p.style.display='none'; }
  function savePop(){
    const p=$('#pop'), edit=p.dataset.edit, target=p.dataset.target; let any=false, wid=null;
    $$('input[data-pf]', p).forEach(inp=>{ const f=inp.dataset.pf, v=inp.value==='' ? null : Math.round(+inp.value); if(v==null || !(v>0)) return;
      if(edit==='unit'){ const [, i, ax]=f.split('.'), R=SET.rooms[ROOM], u=R.units[+i], cur=((SITE.edits||{})[u.tag]||{})[ax] || (ax==='w' ? u.w : u.h); if(v===cur) return;
        const e=change(R, +i, ax, v, { via:'drawing' }); wid=e.wall; any=true; }
      else if(edit==='gap'){ const w=wallById(target), R=roomOfCode(target.split('|')[0]), e=moveGap(R, w, +p.dataset.a, +p.dataset.b, v, { via:'drawing' }); if(e){ wid=w.id; any=true; } }
      else { const w=wallById(target), R=roomOfCode(target.split('|')[0]); if(v===readingOf(w,f)) return; record(R, w, f, v, { via:'drawing' }); wid=w.id; any=true; } });
    closePop(); if(!any) return;
    if(edit!=='unit') SEL={ kind:'wall', id:wid };
    MODE='site';                                                                   // a change shows on the drawing as measured, held to plan
    queueSave(); keepScroll(render);
  }

  /* ---------------- saving ---------------- */
  function status(t, cls){ const s=$('#save'); if(s){ s.textContent=t; s.className=cls||''; } }
  function queueSave(){ clearTimeout(saveT); status('Saving…'); saveT=setTimeout(saveNow, 400); }
  async function saveNow(){
    try{
      const r=await fetch('/api/drawings/'+encodeURIComponent(HOME)); const latest=r.ok ? await r.json() : REC;
      const t=tally(), rec=Object.assign({}, latest, { site:SITE, summary:Object.assign({}, latest.summary, { measured:t.measured, walls:t.need, masked:t.masked, toFix:t.bad, toNote:t.warn, toConfirm:t.toConfirm, toReview:t.toReview, changes:t.changes }) });
      delete rec.savedAt; delete rec.history;
      const p=await fetch('/api/drawings', { method:'POST', headers:{ 'Content-Type':'application/json' }, body:JSON.stringify(rec) });
      if(!p.ok) throw new Error(p.status);
      const j=await p.json(); REC=Object.assign(rec, { savedAt:j.savedAt });
      if(latest.set && latest.set.madeAt!==SET.madeAt){ SET=latest.set; settle(); render(); status('Saved. The designer re-made the drawings: showing the new set.', 'warn'); return; }
      status('Saved '+new Date().toLocaleTimeString('en-IN', { hour:'2-digit', minute:'2-digit' }));
    }catch(e){ status('Not saved: the SpaceCraft server did not take it.', 'bad'); }
  }
  // the PM's own fields on a wall: masked, and a note
  function setField(wid, f, v){ const m=SITE.walls[wid]=SITE.walls[wid]||{}; if(f==='masked') m.masked=!!v; else if(f==='note') m.note=v; m.at=now(); queueSave(); }

  /* ---------------- printing: one A3 sheet a room, at a true scale ---------------- */
  const scaleFor=need=>STD.find(n=>n>=need) || STD[STD.length-1];
  function printSheets(){
    const PW=1512, PH=1047, planW=500, planH=860, elW=960, elH=900;      // A3 landscape inside 10 mm margins, at 96 px an inch
    const out=SET.rooms.map((R,k)=>{
      const ws=wallsOf(R).filter(w=>w.drawn), free=freeOf(R);
      let n=scaleFor(Math.max((planGeom(R,1).W)*PXMM/planW, planGeom(R,1).H*PXMM/planH)); n=scaleFor(Math.max(planGeom(R,PXMM/n).W*PXMM/planW, planGeom(R,PXMM/n).H*PXMM/planH));
      const cols=ws.length>1 ? 2 : 1, rows=Math.max(1, Math.ceil((ws.length+(free.length?1:0))/cols)), cw=elW/cols-16, ch=elH/rows-34;
      let e=ws.length ? scaleFor(Math.max(...ws.map(w=>Math.max(elevGeom(w,1).W*PXMM/cw, elevGeom(w,1).H*PXMM/ch)))) : 20;
      e=ws.length ? scaleFor(Math.max(...ws.map(w=>Math.max(elevGeom(w,PXMM/e).W*PXMM/cw, elevGeom(w,PXMM/e).H*PXMM/ch)))) : e;
      return `<div class="psheet" style="width:${PW}px;height:${PH}px">
        <div class="pp"><div class="pt">Plan <small>1:${n}</small></div>${planSvg(R, PXMM/n)}</div>
        <div class="pe" style="grid-template-columns:repeat(${cols},1fr)">${ws.map(w=>`<div><div class="pt">Wall ${w.letter} <small>${num(w.len)} mm · 1:${e}</small></div>${elevSvg(R, w, PXMM/e, 'draw').svg}</div>`).join('')}${free.length ? `<div><div class="pt">Away from the walls <small>1:${e}</small></div>${freeSvg(R, free, PXMM/e)}</div>` : ''}</div>
        <div class="tb"><img src="${window.HL_LOGO_URI || (window.SC_BRAND && SC_BRAND.logo) || 'assets/hl_logo.svg'}" alt="${(window.SC_BRAND && SC_BRAND.name) || 'HomeLane'}"><div><b>${esc(R.label)} (${esc(R.code)})</b><span>${esc(SET.home.customer)} · ${esc(SET.home.name)}</span></div>
          <div><b>${SET.version.locked ? 'Locked v'+SET.version.n : 'DRAFT, not locked'}</b><span>Drawn ${esc(SET.madeAt.slice(0,10))} by SpaceCraft from the design · all sizes in mm · heights from the finished floor · red dashed: as measured on site</span></div>
          <div><b>Sheet ${k+1} of ${SET.rooms.length}</b><span>Checked on site by ____________ &nbsp; Date ________</span></div></div>
        ${SET.version.locked ? '' : '<div class="wm">DRAFT</div>'}</div>`; }).join('');
    $('#print').innerHTML=out;
  }

  /* ---------------- events ---------------- */
  function bind(){
    document.addEventListener('click', e=>{
      const pop=$('#pop');
      if(pop && pop.style.display==='block'){ const st=e.target.closest('[data-step]');
        if(st){ const i=$(`input[data-pf="${st.dataset.for}"]`, pop); i.value=Math.max(1, (+i.value || +i.placeholder)+(+st.dataset.step)); i.focus(); return; }
        if(e.target.closest('#popNo') || !e.target.closest('#pop')) closePop(); if(e.target.closest('#pop')) return; }   // the form submits itself
      const dm=e.target.closest('[data-dim]');
      if(dm && $('#sheet').contains(dm)){ if(dm.dataset.dim==='unit') openPop(dm.dataset.i, 'unit', e.clientX, e.clientY); else openPop(dm.dataset.wid, 'gap', e.clientX, e.clientY, { a:+dm.dataset.a, b:+dm.dataset.b }); return; }
      const ed=e.target.closest('[data-edit]'), ac=e.target.closest('[data-act]'), eu=e.target.closest('[data-editu]');
      if(ed && $('#sheet').contains(ed)){ openPop(ed.dataset.wid, ed.dataset.edit, e.clientX, e.clientY); return; }
      if(eu){ const r=eu.getBoundingClientRect(); openPop(eu.dataset.editu, 'unit', r.left+r.width/2, r.bottom); return; }
      if(ac){ const n=$(`[data-note="${ac.dataset.id}"]`); act(ac.dataset.id, ac.dataset.act, +ac.dataset.v, n && n.value.trim()); return; }
      if(e.target.closest('#cmdGo')){ sendCmd(); return; }
      const rm=e.target.closest('[data-room]'), g=e.target.closest('[data-goto]'), u=e.target.closest('[data-u]'), w=e.target.closest('[data-w]'), md=e.target.closest('#modes button'), rl=e.target.closest('#roles button');
      if(md){ MODE=md.dataset.mode; render(); return; }
      if(rl){ ROLE=rl.dataset.role; if(ROLE==='designer') MODE='site'; const q=new URLSearchParams(location.search); if(ROLE==='designer') q.set('as','designer'); else q.delete('as'); history.replaceState(null, '', '?'+q+location.hash); render(); return; }
      if(e.target.closest('#print-btn')){ printSheets(); window.print(); return; }
      if(rm){ ROOM=+rm.dataset.room; SEL=g ? { kind:'wall', id:g.dataset.goto } : rm.dataset.unit!=null ? { kind:'unit', i:+rm.dataset.unit } : null; location.hash=SET.rooms[ROOM].code; render(); return; }
      if(u && $('#sheet').contains(u)){ SEL={ kind:'unit', i:+u.dataset.u }; const edu=ROLE==='pm' && u.closest('.el-box') && u.classList.contains('ed-u'); draw(); inspector();
        if(edu) openPop(u.dataset.u, 'unit', e.clientX, e.clientY); return; }
      if(w && $('#sheet').contains(w)){ SEL={ kind:'wall', id:w.dataset.w }; keepScroll(()=>{ sheet(); inspector(); }); return; }
    });
    document.addEventListener('keydown', e=>{ const pop=$('#pop');
      if(pop && pop.style.display==='block' && e.key==='Escape') closePop();
      if(pop && pop.style.display==='block' && e.key==='Enter' && !e.target.closest('#pop')){ e.preventDefault(); savePop(); }   // the box keeps Enter even when focus left it
      if((e.metaKey || e.ctrlKey) && e.key.toLowerCase()==='k' && ROLE==='pm'){ e.preventDefault(); const c=$('#cmdIn'); if(c) c.focus(); }
      if(e.key==='Enter' && e.target.id==='cmdIn' && !e.shiftKey){ e.preventDefault(); sendCmd(); } });
    document.addEventListener('change', e=>{ const f=e.target.dataset && e.target.dataset.f, form=e.target.closest('[data-wall]'); if(!f || !form) return;
      setField(form.dataset.wall, f, e.target.type==='checkbox' ? e.target.checked : e.target.value); header(); });
    let rt; window.addEventListener('resize', ()=>{ clearTimeout(rt); rt=setTimeout(draw, 120); });
    window.addEventListener('beforeprint', printSheets);
  }
  function sendCmd(){ const c=$('#cmdIn'); if(!c || !c.value.trim()) return; const t=c.value; c.value=''; tell(t); }

  /* ---------------- start ---------------- */
  async function index(){
    document.body.classList.add('idx');
    let rows=[]; try{ const r=await fetch('/api/drawings'); if(r.ok) rows=(await r.json()).drawings||[]; }catch(e){}
    $('#app').innerHTML=`<div class="idx-box"><h1>2D drawings</h1><p>Homes with a drawing set. A designer makes or re-makes the set from SpaceCraft (Budget and quote, <b>2D drawings</b>).</p>
      ${rows.length ? rows.map(r=>`<a class="idx-row" href="drawings.html?home=${encodeURIComponent(r.id)}"><b>${esc(r.customer||r.id)}</b><span>${esc(r.home||'')}</span><span>${r.locked ? 'Locked v'+r.version : 'Draft'}</span><span>${r.rooms||0} rooms · ${r.units||0} units</span><span>${r.walls ? `${r.measured||0} of ${r.walls} walls measured` : 'Not measured yet'}${r.toReview ? ` · <b class="bad">${r.toReview} with the designer</b>` : ''}</span></a>`).join('') : '<p class="hint">None yet.</p>'}</div>`;
  }
  async function start(){
    bind();
    if(!HOME) return index();
    try{ const r=await fetch('/api/drawings/'+encodeURIComponent(HOME)); if(!r.ok) throw new Error(r.status); REC=await r.json(); }
    catch(e){ $('#app').innerHTML=`<div class="idx-box"><h1>No drawings for this home yet</h1><p>Open the home in SpaceCraft and press <b>2D drawings</b> (Budget and quote). <a href="drawings.html">All homes with drawings</a></p></div>`; return; }
    SET=REC.set; SITE=REC.site||{ walls:{} }; SITE.walls=SITE.walls||{}; SITE.log=SITE.log||[]; SITE.edits=SITE.edits||{};
    const h=decodeURIComponent(location.hash.slice(1)), k=SET.rooms.findIndex(R=>R.code===h); if(k>=0) ROOM=k;
    document.title=`2D drawings · ${SET.home.customer}`;
    const before=JSON.stringify(SITE.log.map(e=>e.state)); settle(); if(JSON.stringify(SITE.log.map(e=>e.state))!==before) queueSave();
    render();
  }
  window.SCDraw={ get set(){ return SET; }, get site(){ return SITE; }, wallsOf, fitOf, checks, tally, triage, record, change, act, tell, settle, render, openPop };
  start();
})();
