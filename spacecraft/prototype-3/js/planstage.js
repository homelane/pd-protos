/* ===================== SpaceCraft Canvas — plan first, then design =====================
   Two stages. 1) The floor plan: traced, drawn or picked, then checked and finalized here.
   2) The design: the reveal places units only on a final plan, so every unit respects the plan's
   rooms, doors and windows.

   - The top bar shows the plan's status (draft / final); click it for the plan check.
   - Plan check: every room named and typed; sizes against what the plan prints (a room much bigger
     than printed has usually taken in a balcony, utility or passage); rooms the plan prints but the
     trace missed; a main door and a way into every room; windows; rooms overlapping.
     Errors must be fixed before the plan can be finalized: a room not named or typed, no main door, a room with no
     way in, rooms overlapping (what the design can't be placed on). Differences from the printed plan (a room bigger
     or smaller than printed, a printed room not drawn) are warnings: the plan as drawn is what the design follows.
   - Fixes, in the room panel while the plan is a draft: name, type, split in two (at the printed
     size when the check suggests one, or anywhere). In the check: add the doors and windows
     (the rule-based guess; move any of them by hand after).
   - Final: rooms, doors and windows lock. Edit plan unlocks them and clears the design on it.
   - The reveal's overlays (designer card, narration, quotation hand-off) close with x or Esc.
   Template homes and the sample plan arrive final; a traced plan arrives as a draft.
   Loaded after js/space_rules.js. */
(function(){
  const PLAN = window.PLAN_STATE = { status:'final', source:'sample', missed:[], notes:'' };
  const esc = s => String(s==null?'':s).replace(/[&<>"]/g, c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
  const ftIn = ft => { let w=Math.floor(ft), i=Math.round((ft-w)*12); if(i===12){ w++; i=0; } return `${w}'${i}"`; };
  const rooms = () => layer.find('.room');
  const area = r => r.width()*r.height()/(FT*FT);
  const lab = r => r.getAttr('roomLabel') || 'Room';
  const H = s => s==='T'||s==='B';
  const isOpen = o => !!(o && o.getAttr && o.getAttr('open'));
  // openings placed in walls (no door), each counted once though both rooms hold a half
  const passages = () => layer.find('.opening').filter(o=>o.getAttr('open') && o.getAttr('passage') && !(o.twin && o.twin.getLayer && o.twin.getLayer() && o.twin._id<o._id)).length;
  const TYPES = [['bed','Bedroom'],['living','Living or dining'],['kitchen','Kitchen'],['toilet','Bathroom'],['dress','Dress'],['utility','Utility'],
    ['balcony','Balcony'],['passage','Passage'],['vestibule','Foyer'],['service','Service'],['stoilet','Service toilet'],['study','Study'],['pooja','Pooja'],['store','Store'],['room','Other']];
  const RTYPE = { bedroom:'bed', living:'living', dining:'living', kitchen:'kitchen', toilet:'toilet', dress:'dress', utility:'utility', passage:'passage', balcony:'balcony',
    foyer:'vestibule', service:'service', study:'study', pooja:'pooja', store:'store', other:'room' };
  // which printed-but-missed room a room of this type has most likely taken in
  const AFFINITY = { kitchen:['utility','store','balcony'], living:['balcony','dining','foyer','passage','pooja'], bed:['dress','balcony','study','toilet'],
    toilet:['dress','utility'], passage:['foyer','utility','store'], vestibule:['passage','store'], utility:['kitchen','balcony','store'] };
  // a traced region that is the printed room plus a missed one side by side: where to cut, and what the other part is
  function pairSplit(w, d, p){
    let best=null;
    PLAN.missed.filter(m=>!resolved(m) && m.w>0 && m.d>0).forEach(m=>{
      [[p.w,p.d],[p.d,p.w]].forEach(([pw,pd])=>[[m.w,m.d],[m.d,m.w]].forEach(([mw,md])=>{
        // a straight cut: the two lengths add up along the cut; across it the larger room spans the region and the
        // smaller at least 60% of it (a utility beside a kitchen may be shallower, with a duct behind it)
        // (the larger room spanning the region is the surer measure, so it counts double: drawings are often
        // not to scale along a run of small rooms). `keep` is the printed room's inside length.
        const fits=(a,b,full)=>Math.abs(full-Math.max(a,b))<=1.5 && Math.min(a,b)>=full*0.6;
        const ax=Math.abs(w-(pw+mw+0.4)), ay=Math.abs(d-(pd+md+0.4));
        if(ax<=1.5 && fits(pd,md,d)){ const err=ax+2*Math.abs(d-Math.max(pd,md)); if(!best || err<best.err) best={ err, vertical:true,  keep:pw, extra:mw, hint:m }; }
        if(ay<=1.5 && fits(pw,mw,w)){ const err=ay+2*Math.abs(w-Math.max(pw,mw)); if(!best || err<best.err) best={ err, vertical:false, keep:pd, extra:md, hint:m }; } })); });
    return best;
  }
  // half a wall's thickness, in feet: the plan's own walls when traced (js/planedit.js)
  const halfWallFt = (r, side) => (window.PlanEdit && PlanEdit.halfWall) ? PlanEdit.halfWall(r, side) : (side ? 0.375 : 0.2);
  const likelyMissed = room => { const open=PLAN.missed.filter(m=>!resolved(m)); if(!open.length) return null;
    const pref=AFFINITY[room.getAttr('rtype')]||[]; return pref.map(t=>open.find(m=>(m.type===t || RTYPE[m.type]===t))).find(Boolean) || null; };
  const list = rs => { const n=[...new Set(rs.map(lab))]; return n.length<=1 ? (n[0]||'') : n.slice(0,-1).join(', ')+' and '+n[n.length-1]; };

  /* ---------------- a room in parts ---------------- */
  // Rooms are rectangles, so an L-shaped living or bedroom is drawn as two (or more) parts. Parts with the same
  // name that touch are one room: they take one type and one group, no wall stands between them, and the checks
  // read them together (size against the printed size, a narrow arm is not a duct).
  const touchSpan = (A, B) => {                       // where two rooms share an edge (px), if they do for 1 ft or more
    const e=2, a={ x0:A.x(), x1:A.x()+A.width(), y0:A.y(), y1:A.y()+A.height() }, b={ x0:B.x(), x1:B.x()+B.width(), y0:B.y(), y1:B.y()+B.height() };
    const vy=[Math.max(a.y0,b.y0), Math.min(a.y1,b.y1)], hx=[Math.max(a.x0,b.x0), Math.min(a.x1,b.x1)];
    if(Math.abs(a.x1-b.x0)<e && vy[1]-vy[0]>=FT) return { sA:'R', sB:'L', lo:vy[0], hi:vy[1] };
    if(Math.abs(b.x1-a.x0)<e && vy[1]-vy[0]>=FT) return { sA:'L', sB:'R', lo:vy[0], hi:vy[1] };
    if(Math.abs(a.y1-b.y0)<e && hx[1]-hx[0]>=FT) return { sA:'B', sB:'T', lo:hx[0], hi:hx[1] };
    if(Math.abs(b.y1-a.y0)<e && hx[1]-hx[0]>=FT) return { sA:'T', sB:'B', lo:hx[0], hi:hx[1] };
    return null; };
  // the rooms by name, each name split into the sets of parts that touch
  function clusters(){
    const by={}; rooms().forEach(r=>{ const k=lab(r).toLowerCase().trim(); (by[k]=by[k]||[]).push(r); });
    const out=[];
    Object.values(by).forEach(list=>{ const left=new Set(list);
      while(left.size){ const first=[...left][0], c=[first]; left.delete(first);
        for(let i=0;i<c.length;i++) [...left].forEach(r=>{ if(touchSpan(c[i], r)){ c.push(r); left.delete(r); } });
        out.push(c); } });
    return out;
  }
  const untyped = r => !r.getAttr('rtype') || r.getAttr('rtype')==='room';
  // make the parts of each room one room: one type (the largest typed part's), one group, open between them
  function joinParts(){
    let changed=false;
    clusters().filter(c=>c.length>1).forEach(c=>{
      const typed=c.filter(r=>!untyped(r)).sort((a,b)=>area(b)-area(a))[0];
      if(typed) c.filter(untyped).forEach(r=>{ r.setAttr('rtype', typed.getAttr('rtype')); changed=true; });
      const groups=[...new Set(c.map(r=>r.getAttr('group')).filter(Boolean))];
      if(groups.length<=1){ const g=groups[0] || 'room:'+lab(c[0]).toLowerCase().trim(); c.forEach(r=>{ if(r.getAttr('group')!==g){ r.setAttr('group', g); changed=true; } }); }
      for(let i=0;i<c.length;i++) for(let j=i+1;j<c.length;j++){ const A=c[i], B=c[j], t=touchSpan(A, B); if(!t) continue;
        const along=(r, s)=>(s==='T'||s==='B') ? r.x() : r.y();
        const on=(r, s)=>(r.openings||[]).filter(o=>o.getAttr('side')===s && along(r,s)+o.getAttr('off')>t.lo-2 && along(r,s)+o.getAttr('off')<t.hi+2);
        // a door between two parts of one room goes; the shared stretch opens (no wall between them)
        [[A,t.sA],[B,t.sB]].forEach(([r,s])=>on(r,s).filter(o=>o.getAttr('openType')==='door' && !o.getAttr('open')).forEach(o=>{ if(o.twin && o.twin.destroy) o.twin.destroy(); o.destroy(); changed=true; }));
        [A, B].forEach(r=>{ r.openings=(r.openings||[]).filter(o=>o.getLayer && o.getLayer()); });
        if(!on(A,t.sA).some(isOpen) && window.PlanTrace && PlanTrace.openEdge){ PlanTrace.openEdge(A, t.sA, t.lo, t.hi); changed=true; }
        if(!on(B,t.sB).some(isOpen) && window.PlanTrace && PlanTrace.openEdge){ PlanTrace.openEdge(B, t.sB, t.lo, t.hi); changed=true; } }
    });
    if(changed){ layer.find('.room').forEach(r=>renderWalls(r)); refreshRoles(); updateSummary(); layer.batchDraw(); }
    return changed;
  }

  /* ---------------- the checks ---------------- */
  // which room is on the other side of an opening (null: the outside)
  function across(r, o){
    const s=o.getAttr('side'), at=(H(s)?r.x():r.y())+o.getAttr('off');
    const n=neighborsAll(r).find(x=>x.side===s && at>=x.a-2 && at<=x.b+2); return n ? n.node : null;
  }
  const exteriorFt = (r, s) => { const L=H(s)?r.width():r.height(); const cov=neighborsAll(r).filter(n=>n.side===s).reduce((t,n)=>t+(n.b-n.a),0); return Math.max(0,(L-cov)/FT); };
  const resolved = m => { const want=String(m.name||'').toLowerCase().trim(), t=RTYPE[m.type]||m.type;
    return rooms().some(r=>lab(r).toLowerCase().trim()===want) || (['balcony','utility','dress','pooja','store','study','service'].includes(t) && rooms().some(r=>r.getAttr('rtype')===t && r.getAttr('splitFrom'))); };
  function checks(){
    const R=rooms(), out=[];
    if(!R.length){ out.push({ lvl:'err', text:'No rooms yet. Trace a plan (Plan), pick a home (Homes) or draw rooms (Room).' }); return out; }
    // 1. named and typed (a part of a room in parts takes the room's type)
    const CL=clusters(), clusterOf=r=>CL.find(c=>c.includes(r)) || [r];
    const generic=R.filter(r=>/^(room|new room)( \d+)?$/i.test(lab(r)) || (untyped(r) && clusterOf(r).every(untyped)));
    out.push(generic.length ? { lvl:'err', text:`Name and type ${list(generic)}: select it, then set its name and type in the room panel.`, rooms:generic }
                            : { lvl:'ok', text:`${CL.length} rooms, each named and typed${CL.some(c=>c.length>1) ? ` (${CL.filter(c=>c.length>1).map(c=>lab(c[0])).join(', ')} in parts)` : ''}.` });
    // the same name on rooms that don't touch: two rooms, or a part that has come apart from its room
    const named={}; CL.forEach(c=>{ const k=lab(c[0]).toLowerCase().trim(); (named[k]=named[k]||[]).push(c); });
    Object.values(named).filter(cs=>cs.length>1 && !/^leftover/i.test(lab(cs[0][0]))).forEach(cs=>out.push({ lvl:'warn', rooms:cs.flat(),
      text:`${cs.length} rooms are named ${esc(lab(cs[0][0]))} and they don't touch. Parts of one room must touch (then they are read as one); else rename one.` }));
    // 2. against the sizes the plan prints; a room in parts is read as one: its parts together, and the space they span
    const sheet=[], aligned=[], at=out.length;
    CL.forEach(parts=>{
      const r=parts.slice().sort((a,b)=>area(b)-area(a))[0], p=parts.map(x=>x.getAttr('printed')).find(Boolean); if(!p || !(p.w>0) || !(p.d>0)) return;
      if(parts.length>1){
        const ins=parts.map(x=>(window.PlanEdit && PlanEdit.insideFt) ? PlanEdit.insideFt(x) : [x.width()/FT-0.4, x.height()/FT-0.4]);
        const sum=ins.reduce((t,[w,d])=>t+w*d, 0), x0=Math.min(...parts.map(x=>x.x())), x1=Math.max(...parts.map(x=>x.x()+x.width())), y0=Math.min(...parts.map(x=>x.y())), y1=Math.max(...parts.map(x=>x.y()+x.height()));
        const bw=(x1-x0)/FT-0.4, bd=(y1-y0)/FT-0.4, span=Math.min(Math.abs(bw-p.w)+Math.abs(bd-p.d), Math.abs(bw-p.d)+Math.abs(bd-p.w)), ratio=sum/(p.w*p.d);
        const what=`${esc(lab(r))} is one room in ${parts.length} parts`;
        if(span<=3 || (ratio>=0.75 && ratio<=1.25)) out.push({ lvl:'ok', rooms:parts, text:`${what}: about ${Math.round(sum)} sq ft, ${ftIn(bw)} x ${ftIn(bd)} overall; the plan prints ${esc(p.text||ftIn(p.w)+' x '+ftIn(p.d))}.` });
        else out.push({ lvl:'warn', rooms:parts, text:`${what}: about ${Math.round(sum)} sq ft, ${ftIn(bw)} x ${ftIn(bd)} overall, and the plan prints ${esc(p.text||ftIn(p.w)+' x '+ftIn(p.d))}. Check its walls against the plan.` });
        return; }
      const [w,d]=(window.PlanEdit && PlanEdit.insideFt) ? PlanEdit.insideFt(r) : [r.width()/FT-0.4, r.height()/FT-0.4];   // wall centre lines -> inside
      const [pw,pd]=(Math.abs(w-p.w)+Math.abs(d-p.d) <= Math.abs(w-p.d)+Math.abs(d-p.w)) ? [p.w,p.d] : [p.d,p.w];
      const ratio=(w*d)/(pw*pd);
      if(ratio>1.25 && w*d-pw*pd<25) out.push({ lvl:'warn', rooms:[r], text:`${lab(r)} is about ${Math.round(w*d)} sq ft; the plan prints ${esc(p.text||ftIn(pw)+' x '+ftIn(pd))} (${Math.round(pw*pd)} sq ft). Check its walls against the plan.` });
      else if(ratio>1.25){
        let split=pairSplit(w, d, p);                                                     // best: the printed room plus a missed one
        if(!split){
          if(w-pw>=2 && Math.abs(d-pd)<=2) split={ vertical:true,  keep:pw, extra:w-pw };
          else if(d-pd>=2 && Math.abs(w-pw)<=2) split={ vertical:false, keep:pd, extra:d-pd };
          const lm=likelyMissed(r); if(split && lm) split.hint=lm; }
        const m=split && split.hint || likelyMissed(r);
        out.push({ lvl:'warn', rooms:[r], split,                                         // a difference from the drawing, not a fault: the designer may mean it
          text:`${lab(r)} is about ${Math.round(w*d)} sq ft; the plan prints ${esc(p.text||ftIn(pw)+' x '+ftIn(pd))} (${Math.round(pw*pd)} sq ft). It may have taken in ${m&&String(m.name||'').trim()?'the '+esc(m.name):'another space'}${split?`: split ${ftIn(split.extra)} off if so`:''}. If you drew it this way on purpose, finalize as it is.` });
      } else if(ratio<0.75) out.push({ lvl:'warn', rooms:[r], text:`${lab(r)} is smaller than the plan prints (${esc(p.text)}). Check its walls against the plan.` });
      // to the inch (PD, 13 Dec 2026: "read the sizes and just make sure that the exact sizes are aligned ... in case it is not
      // aligning, flag it to see what the error is"): a room within a quarter either way, more than 1 inch off the sheet's size
      else { const dw=Math.round((w-pw)*12), dd=Math.round((d-pd)*12); sheet.push({ r, w, d, pw, pd });
        if(Math.abs(dw)>1 || Math.abs(dd)>1){ const off=(n, way)=>n===0 ? '' : `${Math.abs(n)}" ${n<0?'short':'over'} ${way}`;
          out.push({ lvl:'warn', rooms:[r], use:true, text:`${esc(lab(r))} is ${ftIn(w)} x ${ftIn(d)} inside; the sheet prints ${ftIn(pw)} x ${ftIn(pd)}: ${[off(dw,'across'), off(dd,'deep')].filter(Boolean).join(', ')}.` }); }
        else aligned.push(r); }
    });
    // the rooms together: off the same way in most of them is the scale the plan was read at, not each room's walls
    if(sheet.length>=4){ const q=sheet.flatMap(x=>[x.w/x.pw, x.d/x.pd]).sort((a,b)=>a-b), m=q[Math.floor(q.length/2)];
      if(Math.abs(m-1)>=0.012) out.splice(at, 0, { lvl:'warn', text:`Most rooms come out about ${Math.round(Math.abs(m-1)*1000)/10}% ${m<1?'smaller':'larger'} than the sheet prints, the same way across the plan: the scale the plan was read at is likely off, more than each room's walls. What is left after that is a wall of its own.` }); }
    if(aligned.length) out.splice(at, 0, { lvl:'ok', rooms:aligned, text:`${aligned.length} room${aligned.length>1?'s':''} within 1" of the size the sheet prints: ${aligned.map(x=>esc(lab(x))).join(', ')}.` });
    // 2b. walls that should be one wall (PD, 13 Dec 2026: "make sure that the walls are fully overlapped"; a wall lapped short
    //     draws thicker than it is): two rooms' edges less than 3 in apart, facing each other across a wall or running on
    //     from each other along one, are one wall drawn twice. Line them up moves the shorter edge onto the longer one
    { const EPS=FT/96, NEAR=FT/4, ed=[];
      R.forEach(r=>{ const x0=r.x(), y0=r.y(), x1=x0+r.width(), y1=y0+r.height();
        ed.push({ r, s:'T', v:y0, a:x0, b:x1, h:1 }, { r, s:'B', v:y1, a:x0, b:x1, h:1 }, { r, s:'L', v:x0, a:y0, b:y1, h:0 }, { r, s:'R', v:x1, a:y0, b:y1, h:0 }); });
      const inch=n=>{ const q=Math.round(n/FT*48)/4; return (q<0.25 ? 'under 1/4' : String(q).replace(/\.25$/,' 1/4').replace(/\.5$/,' 1/2').replace(/\.75$/,' 3/4').replace(/^0 /,''))+'"'; };
      for(let i=0;i<ed.length;i++) for(let j=i+1;j<ed.length;j++){ const e=ed[i], f=ed[j];
        if(e.h!==f.h || e.r===f.r) continue; const d=Math.abs(e.v-f.v), ov=Math.min(e.b,f.b)-Math.max(e.a,f.a);
        if(!(d>EPS && d<NEAR)) continue; const facing=ov>0.3*FT, along=!facing && ov>-FT/8; if(!facing && !along) continue;
        // which edge moves: never one that takes its room further from the size the sheet prints; then the one fewer other
        // walls share the line of (the odd one out); then the shorter
        const cost=(m, t)=>{ const pr=m.r.getAttr('printed'); let c=0;
          if(pr && pr.w>0 && window.PlanEdit && PlanEdit.insideFt){ const [iw, ih]=PlanEdit.insideFt(m.r), grow=(m.s==='R'||m.s==='B') ? t.v-m.v : m.v-t.v;
            const cur=m.h ? ih : iw, want=m.h ? pr.d : pr.w; if(Math.abs(cur+grow/FT-want) > Math.abs(cur-want)+1/96) c+=1000; }
          c+=10*ed.filter(g=>g!==m && g.h===m.h && Math.abs(g.v-m.v)<=EPS).length; return c+(m.b-m.a)/FT/100; };
        const [mv, to]=cost(e, f)<=cost(f, e) ? [e, f] : [f, e];
        const real=cost(mv, to)>=1000;                                                    // either way a room leaves the sheet's size: likely a real step
        if(real && !facing){ out.push({ lvl:'ok', rooms:[e.r, f.r], text:`The wall steps ${inch(d)} where ${esc(lab(e.r))} meets ${esc(lab(f.r))}. Both rooms are at the sheet's size, so the step is likely real; left as it is.` }); continue; }
        out.push({ lvl:'warn', rooms:[e.r, f.r], align:real ? null : { room:mv.r, side:mv.s, v:to.v },
          text: lab(e.r)===lab(f.r) ? `The two parts of ${esc(lab(e.r))} overlap by ${inch(d)}, so the line between them shows as a thick wall. They should meet on one line.`
               : facing ? `The wall between ${esc(lab(e.r))} and ${esc(lab(f.r))} is drawn twice, ${inch(d)} apart, so it shows thicker than it is. They should share one wall.`
                       : `The wall steps ${inch(d)} where ${esc(lab(e.r))} meets ${esc(lab(f.r))}. If it is one straight wall on the sheet, line them up.` }); } }
        // 3. printed on the plan but not traced: a note, not a blocker (the plan as drawn is what the design follows; a
    //    designer may merge or drop a printed space on purpose). Unnamed labels the trace read are left out of the list.
    const missing=[...new Set(PLAN.missed.filter(m=>!resolved(m)).map(m=>String(m.name||'').trim()).filter(Boolean))];
    if(missing.length) out.push({ lvl:'warn', text:`Printed on the plan but not drawn: ${missing.map(esc).join(', ')}. If one is inside a bigger room, split it off (room panel) and name it, or draw it with Room; if you left it out on purpose, finalize as it is.` });
    // 4. a main door, and a way into every room
    // a door, or an opening with no door, on an outside wall is a way in (PD, 12 Dec 2026); an open edge between rooms is not
    const entry=new Set(), link=new Map(R.map(r=>[r,new Set()]));
    R.forEach(r=>(r.openings||[]).forEach(o=>{ if(o.getAttr('openType')!=='door') return; const b=across(r,o);
      if(!b){ if((!isOpen(o) || o.getAttr('passage')) && !o.getAttr('slide')) entry.add(r); return; } link.get(r).add(b); if(link.get(b)) link.get(b).add(r); }));
    CL.forEach(c=>c.forEach(a=>c.forEach(b=>{ if(a!==b) link.get(a).add(b); })));   // the parts of one room are one room
    // a floor above the ground floor is come into by its stairs, not a main door: the rooms its stair opening is in (js/floors.js)
    const up=!!(window.SCFloors && SCFloors.level()>0);
    if(up){ entry.clear(); layer.find('.stairvoid').forEach(v=>{ const b=v.getClientRect({ relativeTo:layer });
      R.forEach(r=>{ if(Math.min(r.x()+r.width(), b.x+b.width)-Math.max(r.x(), b.x)>4 && Math.min(r.y()+r.height(), b.y+b.height)-Math.max(r.y(), b.y)>4) entry.add(r); }); }); }
    if(!entry.size) out.push({ lvl:'err', text:up ? 'No stairs up to this floor: place a staircase on the floor below (Add, Props, Staircase) under this floor\'s stair hall, or draw a room over its opening.'
      : 'No way in: add a door or an opening on an outside wall of the foyer or living (Door), or Add doors and windows.' });
    else {
      const seen=new Set(entry), q=[...entry]; while(q.length){ const r=q.pop(); link.get(r).forEach(n=>{ if(!seen.has(n)){ seen.add(n); q.push(n); } }); }
      const shut=R.filter(r=>!seen.has(r));
      out.push(shut.length ? { lvl:'err', rooms:shut, text:`No way into ${list(shut)} from ${up?'the stairs':'the main door'}: add a door (Door), or Add doors and windows.` }
                           : { lvl:'ok', text:up ? 'Stairs up to this floor, and a way into every room.' : 'A way in from outside, and a way into every room.' });
    }
    // 5. windows: bedrooms, living and kitchen with an outside wall
    const lit=r=>{ const g=r.getAttr('group'), grp=g?R.filter(x=>x.getAttr('group')===g):clusterOf(r);
      return grp.some(x=>(x.openings||[]).some(o=>o.getAttr('openType')==='window' || o.getAttr('slide'))); };
    const dark=R.filter(r=>['bed','living','kitchen'].includes(r.getAttr('rtype')) && ['T','B','L','R'].some(s=>exteriorFt(r,s)>=2.5) && !lit(r));
    if(dark.length) out.push({ lvl:'warn', rooms:dark, text:`No window in ${list(dark)}. Add one on its outside wall (Window), or Add doors and windows.` });
    // 6. overlaps
    const lap=[]; for(let i=0;i<R.length;i++) for(let j=i+1;j<R.length;j++){ const a=R[i], b=R[j];
      const ix=Math.min(a.x()+a.width(),b.x()+b.width())-Math.max(a.x(),b.x()), iy=Math.min(a.y()+a.height(),b.y()+b.height())-Math.max(a.y(),b.y());
      if(ix>6 && iy>6 && ix*iy/(FT*FT)>1) lap.push([a,b]); }
    if(lap.length) out.push({ lvl:'err', rooms:lap.flat(), text:`Rooms overlap: ${lap.map(([a,b])=>lab(a)+' and '+lab(b)).join('; ')}. Drag or resize them apart.` });
    // 7. slivers: usually a duct or shaft the trace took for a room
    const thin=R.filter(r=>Math.min(r.width(),r.height())/FT<3 && !['passage','balcony'].includes(r.getAttr('rtype')) && clusterOf(r).length<2);   // an arm of a room in parts is not a duct
    if(thin.length) out.push({ lvl:'warn', rooms:thin, text:`${list(thin)} ${thin.length>1?'are':'is'} under 3 ft wide. If it is a duct or shaft, select it and delete it.` });
    // 8. the rooms a design needs
    if(!up && !R.some(r=>r.getAttr('rtype')==='kitchen')) out.push({ lvl:'warn', text:'No kitchen on the plan.' });      // the ground floor's (a floor above may have neither)
    if(!up && !R.some(r=>r.getAttr('rtype')==='living')) out.push({ lvl:'warn', text:'No living room on the plan.' });
    const nd=layer.find('.opening').filter(o=>o.getAttr('openType')==='door' && !isOpen(o)).length, nw=layer.find('.opening').filter(o=>o.getAttr('openType')==='window').length, np=passages();
    if(nd || np) out.push({ lvl:'ok', text:`${nd} doors, ${nw} windows${np?` and ${np} opening${np>1?'s':''} (no door)`:''}. Drag any of them along its wall, or select one to change it.` });
    return out;
  }

  /* ---------------- fixes ---------------- */
  // the rule-based doors and windows, replacing the ones there (open edges between rooms stay)
  function addOpenings(){
    const R=rooms(), had=R.some(r=>(r.openings||[]).some(o=>!isOpen(o)));
    if(had && !confirm('Replace the doors and windows with the rule-based guess? You can move or change any of them afterwards.')) return;
    R.forEach(r=>{ (r.openings||[]).filter(o=>!isOpen(o)).forEach(o=>o.destroy()); r.openings=(r.openings||[]).filter(isOpen); renderWalls(r); });
    autoOpenings();
    selectNode(null); updateSummary(); layer.batchDraw(); render();
  }
  // the reveal finds rooms by role: keep the kitchen, living, foyer and bedroom roles on the right rooms
  function refreshRoles(){
    const R=rooms();
    [['kitchen','kitchen'],['living','living'],['foyer','vestibule']].forEach(([role,t])=>{
      const cur=R.find(r=>r.getAttr('role')===role); if(cur && cur.getAttr('rtype')===t) return; if(cur) cur.setAttr('role', null);
      const pick=R.filter(r=>r.getAttr('rtype')===t && !r.getAttr('role') && !/dining/i.test(lab(r))).sort((a,b)=>area(b)-area(a))[0]; if(pick) pick.setAttr('role', role); });
    const beds=R.filter(r=>r.getAttr('rtype')==='bed').sort((a,b)=>area(b)-area(a)), m=beds.findIndex(r=>/master|^m\.?\s*bed/i.test(lab(r))); if(m>0) beds.unshift(beds.splice(m,1)[0]);
    R.forEach(r=>{ if(/^bed\d$/.test(r.getAttr('role')||'')) r.setAttr('role', null); }); beds.slice(0,3).forEach((r,i)=>r.setAttr('role','bed'+(i+1)));
  }
  function setLabel(r, name){
    r.setAttr('roomLabel', name);
    if(!r.labelNode){ r.labelNode=new Konva.Text({ text:name, fontFamily:'Lato', fontSize:11.5, fontStyle:'700', fill:'#8a8f96', listening:false }); layer.add(r.labelNode); }
    r.labelNode.text(name); positionRoomLabel(r);
  }
  const uniqueLabel = base => { let l=base, k=2; const used=new Set(rooms().map(lab)); while(used.has(l)) l=base+' '+(k++); return l; };
  // split a room at world coord `at` (a vertical line when `vertical`); the far part becomes a new room
  // split a room at world coord `at` (a vertical line when `vertical`). The new room is the part at the start
  // (left/top) when newAtStart, else the far part; by default the smaller part (the space it had swallowed)
  function splitRoom(room, vertical, at, hint, newAtStart){
    const x=room.x(), y=room.y(), w=room.width(), h=room.height(), cut=vertical ? at-x : at-y, len=vertical?w:h;
    if(cut<1.5*FT || len-cut<1.5*FT){ showHint('Each part needs at least 1\'6".', 2200); return null; }
    if(newAtStart==null) newAtStart = cut < len-cut;
    const sug=hint || likelyMissed(room), t=sug ? (RTYPE[sug.type]||sug.type||'room') : 'room';
    const near = vertical ? { x, y, w:cut, h } : { x, y, w, h:cut }, far = vertical ? { x:at, y, w:w-cut, h } : { x, y:at, w, h:h-cut };
    const pr = newAtStart ? near : far, keep = newAtStart ? far : near;
    // each opening goes with the part it is in, its offset measured from that part's start
    const moves=(room.openings||[]).map(o=>{ const s=o.getAttr('side'), off=o.getAttr('off');
      const inNear = vertical ? (s==='L' || (H(s) && off<=cut)) : (s==='T' || (!H(s) && off<=cut));
      const along = vertical===H(s);                                                     // the offset runs across the cut
      return { o, toNew: inNear===newAtStart, off: along && !inNear ? off-cut : off }; });
    const part=makeRoom(pr.x, pr.y, pr.w, pr.h, uniqueLabel(sug ? sug.name : 'New room'));
    const openPlan=['living','passage','vestibule'].includes(t) && room.getAttr('group');
    part.setAttrs({ rtype:t, splitFrom:lab(room), group: openPlan ? room.getAttr('group') : null, traced:!!room.getAttr('traced') });
    if(sug && sug.w>0 && sug.d>0) part.setAttr('printed', { w:sug.w, d:sug.d, text:sug.text||'' });
    room.position({ x:keep.x, y:keep.y }); room.width(keep.w); room.height(keep.h);
    room.openings=[]; part.openings=[];
    moves.forEach(m=>{ const r=m.toNew ? part : room; m.o.room=r; m.o.setAttr('off', m.off); r.openings.push(m.o); });
    [room, part].forEach(r=>{ clampOpenings(r); layoutOpenings(r); r.openings.forEach(o=>buildOpeningVisual(o)); renderWalls(r); positionRoomLabel(r); });
    if(openPlan && window.PlanTrace && PlanTrace.openEdge){                             // still one open space: no wall on the cut
      const lo=vertical?y:x, hi=vertical?y+h:x+w, [A,B]=newAtStart?[part,room]:[room,part];
      PlanTrace.openEdge(A, vertical?'R':'B', lo, hi); PlanTrace.openEdge(B, vertical?'L':'T', lo, hi); }
    // a balcony split off a living room or bedroom (once the plan has its doors): sliding doors onto it, and
    // no window left on its outer edge, which is open
    const bal = t==='balcony' ? part : room.getAttr('rtype')==='balcony' ? room : null, inner = bal===part ? room : part;
    if(bal && ['living','bed','dining'].includes(inner.getAttr('rtype')) && layer.find('.opening').some(o=>!isOpen(o)) && typeof addBalconySliders==='function'){
      bal.openings.filter(o=>!isOpen(o) && o.getAttr('openType')==='window' && !(o.twin && o.twin.getLayer && o.twin.getLayer())).forEach(o=>o.destroy());
      bal.openings=bal.openings.filter(o=>o.getLayer()); renderWalls(bal);
      const nb=neighborsAll(inner).find(n=>n.node===bal); if(nb) addBalconySliders(inner, nb);
    }
    refreshRoles(); restackFloor(); updateSummary(); layer.batchDraw();
    return part;
  }
  // split mode: a dashed line across the selected room follows the pointer; click to cut, Esc to cancel
  let S=null;
  function startSplit(room, vertical, at, hint, fixed){
    cancelSplit(); if(!room) return;
    const lo=(vertical?room.x():room.y())+1.5*FT, hi=(vertical?room.x()+room.width():room.y()+room.height())-1.5*FT;
    S={ room, vertical, lo, hi, hint, fixed:!!fixed, newAtStart:arguments[5], at:Math.max(lo, Math.min(hi, at!=null ? at : (lo+hi)/2)), drag:rooms().map(r=>[r, r.draggable()]) };
    rooms().forEach(r=>r.draggable(false)); selectNode(null); window.__splitting=true;
    S.line=new Konva.Line({ stroke:'#E71C24', strokeWidth:2/stage.scaleX(), dash:[8/stage.scaleX(),5/stage.scaleX()], listening:false });
    S.t1=new Konva.Text({ fontFamily:'Inter', fontSize:12/stage.scaleX(), fontStyle:'800', fill:'#E71C24', listening:false }); S.t2=S.t1.clone();
    uiLayer.add(S.line, S.t1, S.t2); drawSplit();
    showHint(S.fixed ? `Click anywhere to split along the red line${hint?' ('+hint.name+' on the far side)':''}. F flips it to the other end. Esc cancels.` : 'Click to split here. Move to adjust. Esc cancels.');
    stage.on('mousemove.plansplit', ()=>{ if(S.fixed) return; const p=worldPointer(), r=S.room; if(p.x<r.x()-FT||p.x>r.x()+r.width()+FT||p.y<r.y()-FT||p.y>r.y()+r.height()+FT) return;
      const v=S.vertical?p.x:p.y; S.at=Math.max(S.lo, Math.min(S.hi, window.__planSnapAlong ? __planSnapAlong(S.room, S.vertical, v) : snap(v))); drawSplit(); });
    stage.on('mousedown.plansplit', e=>{ e.cancelBubble=true; const s=S; cancelSplit(); const part=splitRoom(s.room, s.vertical, s.at, s.hint, s.fixed ? s.newAtStart : null);
      if(part) setTimeout(()=>{ selectNode(part); render(); showHint(`Split: ${lab(s.room)} and ${lab(part)}. Name and type the new room in the room panel.`, 4000); }, 0); });
  }
  function drawSplit(){ const r=S.room, k=1/stage.scaleX();
    // name the parts: the new room (the swallowed space) and the room it came out of
    const a=S.vertical?r.x():r.y(), len=S.vertical?r.width():r.height(), cut=S.at-a, newStart=S.newAtStart!=null ? S.newAtStart : cut<len-cut;
    const nm=(S.hint&&S.hint.name)||'New room', tag=(isNew, ft)=>`${isNew?nm:lab(r)} ${ftIn(ft)}`;
    if(S.vertical){ S.line.points([S.at, r.y(), S.at, r.y()+r.height()]); S.t1.text(tag(newStart, (S.at-r.x())/FT)); S.t2.text(tag(!newStart, (r.x()+r.width()-S.at)/FT));
      S.t1.position({ x:(r.x()+S.at)/2-S.t1.width()/2, y:r.y()+r.height()/2 }); S.t2.position({ x:(S.at+r.x()+r.width())/2-S.t2.width()/2, y:r.y()+r.height()/2 }); }
    else { S.line.points([r.x(), S.at, r.x()+r.width(), S.at]); S.t1.text(tag(newStart, (S.at-r.y())/FT)); S.t2.text(tag(!newStart, (r.y()+r.height()-S.at)/FT));
      S.t1.position({ x:r.x()+r.width()/2-S.t1.width()/2, y:(r.y()+S.at)/2-6*k }); S.t2.position({ x:r.x()+r.width()/2-S.t2.width()/2, y:(S.at+r.y()+r.height())/2-6*k }); }
    uiLayer.batchDraw(); }
  function cancelSplit(){ window.__splitting=false; if(!S) return; stage.off('mousemove.plansplit'); stage.off('mousedown.plansplit');
    [S.line,S.t1,S.t2].forEach(n=>n&&n.destroy()); S.drag.forEach(([r,d])=>r.draggable(d)); S=null; hideHint(); uiLayer.batchDraw(); }
  // a check's suggested split: keep the printed length from the end with more room around it, cut the rest off the outside end
  // what a rectangle touches: length shared with each room type around it, and the length that is outside
  function touches(rect, self){
    const e=3, out={ outside:0 }, sides=[['T',rect.x,rect.x+rect.w,rect.y],['B',rect.x,rect.x+rect.w,rect.y+rect.h],['L',rect.y,rect.y+rect.h,rect.x],['R',rect.y,rect.y+rect.h,rect.x+rect.w]];
    sides.forEach(([s,a,b,at])=>{ let covered=0;
      rooms().forEach(o=>{ if(o===self) return; const ox=o.x(), oy=o.y(), ow=o.width(), oh=o.height(); let lo, hi, hit=false;
        if(s==='T') { hit=Math.abs(oy+oh-at)<e; lo=Math.max(a,ox); hi=Math.min(b,ox+ow); }
        else if(s==='B') { hit=Math.abs(oy-at)<e; lo=Math.max(a,ox); hi=Math.min(b,ox+ow); }
        else if(s==='L') { hit=Math.abs(ox+ow-at)<e; lo=Math.max(a,oy); hi=Math.min(b,oy+oh); }
        else { hit=Math.abs(ox-at)<e; lo=Math.max(a,oy); hi=Math.min(b,oy+oh); }
        if(!hit || hi-lo<=e) return; const t=o.getAttr('rtype')||'room'; out[t]=(out[t]||0)+(hi-lo)/FT; covered+=hi-lo; });
      out.outside+=Math.max(0,(b-a-covered)/FT); });
    return out;
  }
  // which end the swallowed space sits at, from what each end touches: a balcony on the outside, a kitchen or
  // dining along the living, a utility, store or dress away from it (F flips the suggestion)
  function suggestedSplit(c){
    const r=c.rooms[0], v=c.split.vertical, t=c.split.hint ? (RTYPE[c.split.hint.type]||c.split.hint.type) : 'balcony';
    // the printed room's inside length, plus half its end wall and half the new wall between the two
    const kAt = end => (c.split.keep + halfWallFt(r, end) + halfWallFt(r, null))*FT, k=kAt(v?'L':'T');
    const x=r.x(), y=r.y(), w=r.width(), h=r.height(), start=v?x:y, end=start+(v?w:h);
    const atStart = v ? { x, y, w:w-k, h } : { x, y, w, h:h-k }, atEnd = v ? { x:x+k, y, w:w-k, h } : { x, y:y+k, w, h:h-k };
    const score=rect=>{ const a=touches(rect, r), living=(a.living||0);
      if(t==='balcony') return a.outside + (a.bed||0)*0.2 + living*0.2;
      if(['kitchen','living','vestibule','passage'].includes(t)) return living*2 + (a.kitchen||0) - a.outside*0.2;
      return a.outside*0.5 + (a.utility||0) + (a.kitchen||0)*0.5 - living*2; };
    const leftoverAtEnd = score(atEnd) >= score(atStart);
    startSplit(r, v, leftoverAtEnd ? start+kAt(v?'L':'T') : end-kAt(v?'R':'B'), c.split.hint, true, !leftoverAtEnd);
  }

  /* ---------------- final ---------------- */
  function lock(on){
    rooms().forEach(r=>r.draggable(!on)); layer.find('.opening').forEach(o=>o.draggable(!on));
    if(on && selected && (selected.hasName('room')||selected.hasName('opening'))) selectNode(null);
  }
  function setStatus(st, source){
    PLAN.status=st; if(source) PLAN.source=source;
    lock(st==='final'); paintTag(); render();
    document.dispatchEvent(new CustomEvent('sc:plan', { detail:{ status:st } }));
  }
  function finalize(){
    const errs=checks().filter(c=>c.lvl==='err'); if(errs.length){ render(); return; }
    cancelSplit(); setStatus('final');
    showHint(window.SC_PLANEDIT ? 'Plan final: saved as its next version.' : 'Plan final and locked. Design this home (bottom of the screen) when you are ready.', 3500);   // a test plan's plan on its own designs nothing (js/plan_edit.js)
    document.dispatchEvent(new CustomEvent('sc:plan-final'));                        // the first design follows (js/ahead.js)
  }
  // one button for a novice (PD, 13 Dec 2026: "a button which says the plan is final ... the same button clickable if I want to go
  // back and edit"): what must be fixed is shown first; what could be better is fixed on one press or left; else final at once
  let ask=0;
  function fixable(){ return checks().filter(c=>c.align || c.use); }
  function fixAll(){ let n=0;
    for(let i=0;i<16;i++){ const x=fixable()[0]; if(!x) break;
      if(x.align){ if(window.PlanEdit && PlanEdit.setEdge) PlanEdit.setEdge(x.align.room, x.align.side, x.align.v); }
      else { selectNode(x.rooms[0]); if(window.PlanEdit && PlanEdit.usePrinted) PlanEdit.usePrinted(); }
      n++; }
    selectNode(null); updateSummary(); layer.batchDraw(); return n; }
  function finalizeFlow(){
    if(PLAN.status==='final'){ editPlan(); return; }
    cancelSplit(); const cs=checks(), errs=cs.filter(c=>c.lvl==='err').length, fx=cs.filter(c=>c.align || c.use).length;
    if(errs){ ask=0; open(`${errs} thing${errs>1?'s':''} to fix before the plan can be final, marked ! below.`); return; }
    if(fx){ ask=fx; open(); return; }
    ask=0; finalize(); close(); }
  function editPlan(){
    const hasDesign=layer.find('.modular').length || layer.find('.sku').length;
    if(hasDesign && !confirm('Edit the plan? The design on it is cleared; run the design again once the plan is final.')) return;
    if(hasDesign && typeof clearDesign==='function'){ if(typeof stopReveal==='function') try{ stopReveal(); }catch(e){} clearDesign(); updateSummary(); }
    setStatus('draft'); open();
  }

  /* ---------------- the panel ---------------- */
  const CSS=`
  #psPanel{ margin-bottom:14px; background:#fff; border:1px solid #f3d2a6; border-radius:15px; box-shadow:var(--sh-sm); font-family:Inter,Arial,sans-serif; color:#1b2230; overflow:hidden; }
  #psPanel.final{ border-color:var(--line-soft); }
  #psPanel .ps-match{ background:#EAF4FB; border-radius:10px; padding:9px 10px; margin-bottom:10px; font-size:12px; line-height:1.45; color:#284180; }
  #psPanel .ps-match b{ display:block; font-size:12.5px; margin-bottom:2px; }
  #psPanel .ps-new{ background:#fdf6ee; border-radius:10px; padding:9px 10px; margin-bottom:10px; font-size:12px; line-height:1.45; color:#7a4a14; }
  #psPanel .ps-h{ display:flex; align-items:center; gap:10px; padding:13px 14px 11px; border-bottom:1px solid #eef0f4; position:sticky; top:0; background:#fff; }
  #psPanel .ps-h b{ font-size:14px; flex:1; } #psPanel .ps-st{ font-size:10.5px; font-weight:800; letter-spacing:.04em; text-transform:uppercase; border-radius:100px; padding:3px 9px; }
  #psPanel .ps-st.draft{ background:#fdf0e6; color:#b5551b; } #psPanel .ps-st.final{ background:#EAF4FB; color:#284180; }
  #psPanel .ps-x{ border:none; background:#f0f2f5; color:#4a4f59; width:26px; height:26px; border-radius:8px; font-size:15px; cursor:pointer; line-height:1; }
  #psPanel .ps-b{ padding:11px 14px 14px; } #psPanel .ps-lead{ font-size:12px; color:#5b6270; line-height:1.5; margin-bottom:10px; }
  #psPanel .ps-msg{ font-size:12px; color:#b5551b; background:#fdf0e6; border-radius:9px; padding:8px 10px; margin-bottom:10px; line-height:1.45; }
  #psPanel .ps-c{ display:flex; gap:9px; padding:8px 0; border-top:1px solid #f1f2f5; font-size:12px; line-height:1.45; }
  #psPanel .ps-i{ flex:none; width:18px; height:18px; border-radius:50%; display:grid; place-items:center; font-size:11px; font-weight:900; margin-top:1px; }
  #psPanel .ps-i.ok{ background:#e7f3ec; color:#1a7a4d; } #psPanel .ps-i.err{ background:#fde8e8; color:#E71C24; } #psPanel .ps-i.warn{ background:#fdf0e6; color:#b5551b; }
  #psPanel .ps-a{ display:flex; gap:6px; flex-wrap:wrap; margin-top:5px; }
  #psPanel .ps-a button, #psPanel .ps-btns button{ border:1px solid #d8dde6; background:#fff; color:#284180; border-radius:8px; padding:5px 10px; font:700 11.5px Inter,Arial; cursor:pointer; }
  #psPanel .ps-btns{ display:flex; gap:8px; flex-wrap:wrap; margin-top:12px; }
  #psPanel .ps-btns .go{ background:#284180; color:#fff; border-color:#284180; padding:9px 14px; font-size:12.5px; }
  #psPanel .ps-btns .go:disabled{ background:#c5cbd8; border-color:#c5cbd8; cursor:default; }
  #psPanel .ps-btns .red{ background:#E71C24; border-color:#E71C24; color:#fff; padding:9px 14px; font-size:12.5px; }
  .ed-top .tag.ps-tag{ cursor:pointer; border:none; font:700 11px var(--font); }
  .ed-top .tag.ps-tag{ font-size:12.5px; padding:7px 14px; border-radius:9px; white-space:nowrap; flex:none; } .ed-top .ps-chk{ white-space:nowrap; flex:none; } .ed-top .tag.ps-tag .pl-v{ display:inline !important; margin-left:6px; font-size:10px !important; }
  .ed-top .tag.ps-tag.draft{ background:#E71C24; color:#fff; box-shadow:0 2px 8px rgba(231,28,36,.25); } .ed-top .tag.ps-tag.draft:hover{ background:#c9151c; }
  .ed-top .tag.ps-tag.final{ background:#EAF4FB; color:#284180; } .ed-top .tag.ps-tag.final u{ margin-left:6px; text-decoration:underline; font-weight:800; }
  .ed-top .ps-chk{ border:1px solid #d8e6f5; background:#fff; color:#284180; font:700 11.5px var(--font); border-radius:9px; padding:6px 10px; cursor:pointer; margin-left:-6px; }
  #psPanel .ps-ask{ background:#EAF4FB; border-radius:10px; padding:10px 11px; margin-bottom:10px; font-size:12px; line-height:1.45; color:#284180; } #psPanel .ps-ask .ps-btns{ margin-top:8px; flex-wrap:wrap; }
  #rvOverlay .rv-x{ pointer-events:auto; border:none; background:rgba(27,29,34,.82); color:#fff; border-radius:100px; padding:7px 13px; font:700 12px Lato,Arial; cursor:pointer; }
  #rvCard .rv-cx{ position:absolute; top:8px; right:8px; pointer-events:auto; border:none; background:#f0f2f5; color:#4a4f59; width:22px; height:22px; border-radius:7px; cursor:pointer; font-size:13px; line-height:1; }`;
  let panel=null, message='';
  // the card sits at the top of the right panel, never over the plan (PD, 21 Oct 2026: it "always covers a section of the
  // canvas ... some of the options get hidden behind this floor plan fix modal"); with no right panel, over the plan as before
  function open(msg){ message=msg||''; if(!panel){ panel=document.createElement('div'); panel.id='psPanel';
      const side=document.querySelector('.ed-side');
      if(side) side.insertBefore(panel, side.firstChild);
      else { panel.style.cssText='position:absolute;top:14px;left:14px;width:340px;max-height:calc(100% - 28px);overflow:auto;z-index:45;box-shadow:0 14px 40px rgba(20,30,60,.2)'; document.getElementById('stageWrap').appendChild(panel); }
      panel.addEventListener('click', onClick); }
    render(); if(panel.parentNode && panel.parentNode.scrollTo) panel.parentNode.scrollTo({ top:0, behavior:'smooth' }); }
  function close(){ cancelSplit(); if(panel) panel.remove(); panel=null; message=''; }
  function render(){
    if(!panel) return;
    if(PLAN.status!=='final') joinParts();                                            // the parts of each room joined (a plan from before this)
    const final=PLAN.status==='final', cs=final ? [] : checks(), errs=cs.filter(c=>c.lvl==='err').length;
    const c=(typeof currentCustomer!=='undefined'&&currentCustomer)||null, ready=!!(c&&c.signals&&c.persona);
    const nm=String((c&&c.name)||''), who=ready && nm ? (nm.split(' &')[0].split(' ')[0]+(nm.includes('&')?' & family':'')) : ready ? 'this home' : '';   // a home with no customer name (a test home) opened the check blank
    panel.classList.toggle('final', final);
    let h=`<div class="ps-h"><b>Floor plan</b><span class="ps-st ${final?'final':'draft'}">${final?'Final':'Draft'}</span><button class="ps-x" data-a="close" title="Close (Esc)">&times;</button></div><div class="ps-b">`;
    if(message) h+=`<div class="ps-msg">${esc(message)}</div>`;
    if(ask && !final) h+=`<div class="ps-ask"><b>Nearly there.</b> ${ask} small thing${ask>1?'s':''} could be better: walls a little out of line, or a room off the size the sheet prints (listed below).
      <div class="ps-btns"><button class="go" data-a="fixfin">Fix ${ask>1?'them':'it'} and finalize</button><button data-a="finanyway">Finalize as it is</button><button data-a="look">Let me look</button></div></div>`;
    if(final){
      const nr=new Set(rooms().map(lab)).size, nd=layer.find('.opening').filter(o=>o.getAttr('openType')==='door'&&!isOpen(o)).length, nw=layer.find('.opening').filter(o=>o.getAttr('openType')==='window').length;
      const np=passages();
      h+=`<div class="ps-lead">The plan is final: ${nr} rooms, ${nd} doors, ${nw} windows${np?`, ${np} opening${np>1?'s':''}`:''}. Rooms, doors and windows are locked${window.SC_PLANEDIT ? '' : ', and the design is placed on them'}.</div>
        <div class="ps-btns">${ready?`<button class="red" data-a="design">&#10024; Design it for ${esc(who)}</button>`:''}<button data-a="edit">Edit plan</button></div>`;
    } else {
      // a plan seen before: the same rooms at the same sizes as a confirmed plan or a test plan (js/planlib.js matchRooms)
      const M=window.PlanLib && PlanLib.lastMatch ? PlanLib.lastMatch() : null;
      if(M && M.plan) h+=`<div class="ps-match"><b>Seen before: ${esc(M.plan.name)}</b>${M.matched} of ${M.total} rooms the same size${M.plan.kind==='template' ? ', a test plan' : `, a confirmed plan (version ${M.plan.version||1}${M.plan.homes ? `, ${M.plan.homes} home${M.plan.homes>1?'s':''} on it` : ''})`}. Its rooms, doors and windows were checked before.
        <div class="ps-a"><button data-a="usematch">Use it</button><button data-a="nomatch">Keep my trace</button></div></div>`;
      else if(M && M.checked && PLAN.source==='traced') h+=`<div class="ps-new">A new plan: SpaceCraft has not seen it. Check each room against the drawing, fix what is off, then Finalize it: it is kept as a confirmed plan everyone can use.</div>`;
      h+=`<div class="ps-lead">${window.SC_PLANEDIT ? 'Get the plan right: rooms named and typed, a door into each, every opening on its wall. Saving it makes it final.' : 'Get the plan right first. Once it is final, its first design is laid on it, around its doors and windows.'}</div>`;
      cs.forEach((x,i)=>{ const icon=x.lvl==='ok'?'&#10003;':x.lvl==='err'?'!':'i';
        const acts=[]; if(x.rooms && x.rooms.length) acts.push(`<button data-a="show" data-i="${i}">Show</button>`);
        if(x.split) acts.push(`<button data-a="split" data-i="${i}">Split ${ftIn(x.split.extra)} off</button>`);
        if(x.use) acts.push(`<button data-a="use" data-i="${i}">Use the sheet's size</button>`);
        if(x.align) acts.push(`<button data-a="align" data-i="${i}">Line them up</button>`);
        if(/door|window/i.test(x.text) && x.lvl!=='ok') acts.push(`<button data-a="openings">Add doors and windows</button>`);
        h+=`<div class="ps-c"><span class="ps-i ${x.lvl}">${icon}</span><div>${x.text}${acts.length?`<div class="ps-a">${acts.join('')}</div>`:''}</div></div>`; });
      h+=`<div class="ps-btns"><button class="go" data-a="final" ${errs?'disabled':''} title="${errs?'Fix the items marked ! first':''}">Finalize plan</button><button data-a="openings">${layer.find('.opening').some(o=>!isOpen(o))?'Redo doors and windows':'Add doors and windows'}</button></div>
        <div class="ps-lead" style="margin:10px 0 0">${errs?`${errs} to fix before the plan can be final.`:'Ready to finalize.'} Select a room to rename, retype or split it.</div>`;
    }
    panel.innerHTML=h+'</div>'; panel._checks=cs;
  }
  function onClick(e){ const b=e.target.closest('[data-a]'); if(!b) return; const a=b.dataset.a, x=(panel._checks||[])[+b.dataset.i];
    if(a==='close') close();
    else if(a==='usematch'){ if(window.PlanLib && PlanLib.useMatch) PlanLib.useMatch(); }
    else if(a==='nomatch'){ if(window.PlanLib && PlanLib.dropMatch) PlanLib.dropMatch(); render(); }
    else if(a==='final') finalizeFlow();
    else if(a==='fixfin'){ ask=0; const n=fixAll(); if(checks().some(c=>c.lvl==='err')){ render(); return; } finalize(); close(); if(n) setTimeout(()=>showHint(`${n} fix${n>1?'es':''} made, then the plan finalized. Undo (Ctrl+Z) takes them back.`, 4000), 3600); }
    else if(a==='finanyway'){ ask=0; finalize(); close(); }
    else if(a==='look'){ ask=0; render(); }
    else if(a==='edit') editPlan();
    else if(a==='openings') addOpenings();
    else if(a==='show' && x && x.rooms){ selectNode(x.rooms[0]); }
    else if(a==='split' && x && x.split) suggestedSplit(x);
    else if(a==='align' && x && x.align){ if(window.PlanEdit && PlanEdit.setEdge) PlanEdit.setEdge(x.align.room, x.align.side, x.align.v); updateSummary(); layer.batchDraw(); render(); }
    else if(a==='use' && x && x.rooms){ selectNode(x.rooms[0]); if(window.PlanEdit && PlanEdit.usePrinted) PlanEdit.usePrinted(); render(); }
    else if(a==='design'){ close(); const key=Object.keys(CUSTOMERS).find(k=>CUSTOMERS[k]===currentCustomer); designReveal(key); } }

  // the status in the top bar (the old "Draft floor" tag)
  function paintTag(){ const t=document.querySelector('.ed-top .tag'); if(!t) return;
    t.classList.add('ps-tag'); t.classList.toggle('draft', PLAN.status!=='final'); t.classList.toggle('final', PLAN.status==='final');
    t.innerHTML = PLAN.status==='final' ? 'Plan final &#10003; <u>Edit plan</u>' : 'Finalize plan';
    t.title = PLAN.status==='final' ? 'The plan is locked. Click to change it again.' : 'Check the plan and make it final: its first design follows';
    t.onclick=finalizeFlow;
    t.style.display='';
    if(!t.nextElementSibling || !t.nextElementSibling.classList.contains('ps-chk')){ const c=document.createElement('button'); c.className='ps-chk'; c.textContent='Plan check'; c.title='What the plan check finds, room by room'; c.onclick=()=>panel ? close() : open(); t.after(c); }
    t.nextElementSibling.style.display = PLAN.status==='final' ? 'none' : ''; }

  /* ---------------- the room panel: name, type, split while the plan is a draft ---------------- */
  const _rp=window.roomProps;
  window.roomProps=function(room){
    const h=_rp.apply(this, arguments);
    const block = PLAN.status==='final'
      ? `<div class="prop-row" style="border-bottom:none"><span class="k" style="font-weight:400">Plan is final.</span><a style="font-weight:800;color:#284180;cursor:pointer;font-size:12px" onclick="PlanStage.edit()">Edit plan</a></div>`
      : `<div class="prop-row"><span class="k">Name</span><input class="pf" style="width:150px;text-align:left;font-family:var(--font)" value="${esc(lab(room))}" onkeydown="event.stopPropagation(); if(event.key==='Enter')this.blur()" onchange="PlanStage.rename(this.value)"></div>
         <div class="prop-row"><span class="k">Type</span><select class="pf" style="width:150px;text-align:left;font-family:var(--font)" onchange="PlanStage.retype(this.value)">${TYPES.map(([k,n])=>`<option value="${k}" ${room.getAttr('rtype')===k?'selected':''}>${n}</option>`).join('')}</select></div>
         <div class="prop-row"><span class="k">Split</span><span class="seg"><button class="sb" onclick="PlanStage.split(true)">Left | right</button><button class="sb" onclick="PlanStage.split(false)">Top / bottom</button></span></div>`;
    return h.replace(/(<div class="pn">[\s\S]*?<\/div>)/, '$1'+block);
  };
  // while the plan is final: no resizing or moving rooms, doors and windows; no new ones
  const _sel=window.selectNode;
  window.selectNode=function(n){ const r=_sel.apply(this, arguments); if(PLAN.status==='final' && n && n.hasName && (n.hasName('room')||n.hasName('opening'))){ tr.nodes([]); uiLayer.batchDraw(); } return r; };
  const lockedMsg=()=>showHint('The plan is final. Edit it from "Final plan" at the top.', 2600);
  const _tool=window.setTool;
  window.setTool=function(t){ if(PLAN.status==='final' && ['room','door','window'].includes(t)){ lockedMsg(); return _tool.call(this, 'select'); } return _tool.apply(this, arguments); };
  const _del=window.deleteSelected;
  window.deleteSelected=function(){ if(PLAN.status==='final' && selected && (selected.hasName('room')||selected.hasName('opening'))){ lockedMsg(); return; } return _del.apply(this, arguments); };
  ['applyRoomDim','applyOpeningDim','setOpeningOpt'].forEach(f=>{ const o=window[f]; if(typeof o!=='function') return;
    window[f]=function(){ if(PLAN.status==='final'){ lockedMsg(); renderProps(); return; } return o.apply(this, arguments); }; });
  // anything that changes the plan refreshes the open check
  let rt=null; const _us=window.updateSummary;
  window.updateSummary=function(){ const r=_us.apply(this, arguments); if(panel && PLAN.status!=='final'){ clearTimeout(rt); rt=setTimeout(render, 120); } return r; };

  /* ---------------- design only on a final plan ---------------- */
  const _dr=window.designReveal;
  window.designReveal=function(){
    if(PLAN.status!=='final'){ open('Finalize the floor plan first. The design is placed only on a final plan, so every unit respects its rooms, doors and windows.'); return; }
    close(); return _dr.apply(this, arguments);
  };
  document.addEventListener('sc:traced', e=>{ const d=(e&&e.detail)||{}; PLAN.missed=d.missed||[]; PLAN.notes=d.notes||''; setStatus('draft','traced'); open(); });

  /* ---------------- the reveal's overlays close (x or Esc) ---------------- */
  const _ov=window._rvOverlay;
  if(typeof _ov==='function') window._rvOverlay=function(){
    const o=_ov.apply(this, arguments);
    const skip=document.getElementById('rvSkip');
    if(skip && !document.getElementById('rvClose')){ const x=document.createElement('button'); x.id='rvClose'; x.className='rv-x'; x.innerHTML='Close &times;'; x.title='Close (Esc)';
      x.style.cssText='position:absolute;top:16px;right:108px'; x.onclick=closeReveal; skip.parentNode.appendChild(x); }
    return o;
  };
  const _card=window._rvCardFill;
  if(typeof _card==='function') window._rvCardFill=function(){ const r=_card.apply(this, arguments); const el=document.getElementById('rvCard');
    if(el && !el.querySelector('.rv-cx')){ const x=document.createElement('button'); x.className='rv-cx'; x.innerHTML='&times;'; x.title='Close'; x.onclick=()=>{ el.style.display='none'; }; el.appendChild(x); } return r; };
  // close it all: a reveal still playing finishes at once (the whole design shows), then the overlay goes
  function closeReveal(){ if(typeof stopReveal==='function') stopReveal(); else { const o=document.getElementById('rvOverlay'); if(o) o.remove(); } }

  window.addEventListener('keydown', e=>{ if(!S || (e.key!=='f' && e.key!=='F') || (e.target && /INPUT|TEXTAREA|SELECT/.test(e.target.tagName))) return;
    const r=S.room, a=S.vertical?r.x():r.y(), b=a+(S.vertical?r.width():r.height()); S.at=Math.max(S.lo, Math.min(S.hi, a+b-S.at)); if(S.newAtStart!=null) S.newAtStart=!S.newAtStart; drawSplit(); e.stopImmediatePropagation(); e.preventDefault(); }, true);
  // Esc: a split in progress, else the reveal overlay, else this panel
  window.addEventListener('keydown', e=>{
    if(e.key!=='Escape' || (e.target && /INPUT|TEXTAREA|SELECT/.test(e.target.tagName))) return;
    if(S){ cancelSplit(); e.stopImmediatePropagation(); return; }
    if(document.getElementById('rvOverlay')){ closeReveal(); e.stopImmediatePropagation(); return; }
    if(panel && !document.querySelector('#scq, #reconModal, #tplModal, #ptModal, #custPicker')){ close(); e.stopImmediatePropagation(); }
  }, true);

  const st=document.createElement('style'); st.textContent=CSS; document.head.appendChild(st);
  paintTag(); lock(true);                                                                 // the sample plan opens final

  window.PlanStage={ open, close, render, checks, finalize, edit:editPlan, fixable, fixAll, finalizeFlow, addOpenings, splitRoom, joinParts, clusters,
    setFinal:src=>{ PLAN.missed=[]; PLAN.notes=''; setStatus('final', src); },   // (a template or the sample: nothing left over from a trace)
    setDraft:src=>setStatus('draft', src), status:()=>PLAN.status,
    rename:v=>{ if(!selected||!selected.hasName('room')||!String(v).trim()) return; const name=String(v).trim();
      const m=PLAN.missed.find(x=>String(x.name).toLowerCase()===name.toLowerCase());                  // a room the plan prints: its printed size and type
      if(m){ selected.setAttr('printed', m.w>0&&m.d>0 ? { w:m.w, d:m.d, text:m.text||'' } : null); if(RTYPE[m.type]) selected.setAttr('rtype', RTYPE[m.type]); }
      else if(name!==lab(selected) && rooms().filter(r=>lab(r)===lab(selected)).length>1) selected.setAttr('printed', null);   // a part renamed away from its room: that size was the room's
      setLabel(selected, name); joinParts(); refreshRoles(); updateSummary(); render(); },                          // a part named like the room it touches joins it
    retype:v=>{ if(!selected||!selected.hasName('room')) return; const c=clusters().find(x=>x.includes(selected)) || [selected];
      c.forEach(r=>r.setAttr('rtype', v)); refreshRoles(); updateSummary(); render(); },                               // every part of the room
    split:vertical=>{ if(!selected||!selected.hasName('room')) return showHint('Select a room first.', 2000); startSplit(selected, vertical); } };
})();
