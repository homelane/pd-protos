/* ===================== SpaceCraft Canvas — space planning rules =====================
   What goes where in the living and dining areas, decided by the size of the space, the home and
   the walking room, instead of one recipe for every plan. window.SPACE_RULES is the rulebook (plain
   data: edit it to tune the rules); docs/07_space_rules.md explains each rule in plain words.

   - A home under compactHomeSqft is compact: no TV unit, no crockery or display unit, dining up to
     4 seats, nothing stood beside the dining table.
   - The standard living layout (TV unit wall, sofa across, coffee table, lounge chair, dining in line
     on the far side) is kept only where it fits: a non-compact home whose living room is at least
     standardMinSideFt on its shorter side. Every other living room is planned here, by zones:
       sitting zone: the sofa against a wall with a TV across from it, or floating with its back to
         the dining and facing a TV wall; the sofa, table and TV sized to the zone (XS to L)
       TV: a TV unit only when the sofa sits at least tv.unitMinFt from its front (never in a compact
         home), else a wall-mounted TV from tv.minFt; the 43-inch when the sofa is closer than tv.bigFromFt
       dining zone: the largest set that fits with room to pull the chairs out, moved to keep walkways
       storage: crockery near the dining set (not beside its chairs), a display unit for premium
         briefs, the puja unit (when asked) away from the dining table and never on a toilet wall
   - Walking space, in every living room: from the main door to every room door, the balcony and the
     hob there must be a path clear.walkway wide; optional pieces that block it are taken out.
   - Small homes and small rooms (SPACE_RULES.small): a compact home or a small kitchen runs its units up to
     a side open to the living, and a fridge no run end takes stands on a free wall near the kitchen; every
     bedroom keeps its door swings and the wardrobe's front clear (the bed slides along its wall, hinged
     shutters become sliding, a bedside in the way comes out) and a small bedroom keeps one bedside; the
     foyer takes a shoe rack beside the main door, clear of its swing (a quarter circle, not a square).

   The numbers are SKU Creator's (its rule register, sent in the catalogue). Loaded after js/templates.js. HomeLane
   catalogue mode only. */
(function(){
  if(!window.HL_MODE) return;

  // The rules come from SKU Creator's one register (core rules/spacecraft.ts), sent in the catalogue as
  // HL_CATALOGUE.rules.space: SpaceCraft plans with what it is sent. The copy here stands in only for a catalogue from
  // before release 48, so change a rule in SKU Creator, not here (its rule check runs the reference designs first).
  const SENT = ((window.HL_CATALOGUE || {}).rules || {}).space;
  // the tall glass-fronted units a living space takes one of (a crockery or a display unit; js/rules_complete.js too)
  const GLASS_TALL = window.HL_GLASS_TALL = /^(crockery|crockeryTall1|display|livingTallGlass|livingGlassMedium)$/;
  const sentRules = r => { const x = JSON.parse(JSON.stringify(r));   // plain data: no limit comes as null
    (x.sitting || []).forEach(row => { if(row.underSqft == null) row.underSqft = Infinity; }); return x; };
  const RULES = window.SPACE_RULES = SENT ? sentRules(SENT) : {
    compactHomeSqft: 750,                     // carpet area below which a home is compact
    standardMinSideFt: 14,                    // the standard living layout needs a living room at least this deep both ways
    clear: { walkway:3.0, minWalkway:1.5, tight:2.0, sofaToTable:1.5, aroundDining:2.0, inFrontOfStorage:3.0, inFrontOfTv:2.5 },   // walkway is the aim; a piece is taken out only below minWalkway
    // the sitting zone by its floor area: the first row it is under
    sitting: [
      { size:'XS', underSqft:80,       sofa:['hlf_sofa_2s'],            table:'side',  tv:false,  chair:false, rug:false, plant:false },
      { size:'S',  underSqft:140,      sofa:['w_sofa3','hlf_sofa_2s'],  table:'small', tv:true,   chair:false, rug:true,  plant:true },
      { size:'M',  underSqft:230,      sofa:['w_sofa3','hlf_sofa_2s'],  table:'coffee',tv:true,   chair:true,  rug:true,  plant:true },
      { size:'L',  underSqft:Infinity, sofa:['w_sofa3'],                table:'coffee',tv:true,   chair:true,  rug:true,  plant:true },
    ],
    sofaMinWallFt: { w_sofa3:8, hlf_sofa_2s:5.5 },   // clear wall a sofa needs against it
    tv: { unitMinFt:6, unitMinSmallFt:5, minFt:5, maxFt:11, bigFromFt:7.5, nearFt:7 },   // sofa front to the TV (unit front, or the wall for a wall-mounted TV)
    dining: { compactMaxSeats:6, sets:[['w_dining',6]] },   // a 6-seater in every home (PD, 13 Dec 2026)
    storage: { pujaFromDiningFt:3, crockeryFromDiningFt:[2.5, 8], displayFromDiningFt:3 },
    optionalOrder: ['plantTall','accentChair','hlf_side_table','hlf_coffee_small','coffeeRound','hlf_coffee_round','w_island'],   // taken out first when a path is blocked
    // small homes and small rooms (docs/07, section 1a): a compact home (under compactHomeSqft) takes the living rules
    // above and the small-kitchen rules; a room under these sizes takes its small-room rules in any home
    small: {
      kitchenSqft: 70, kitchenSideFt: 8,   // a kitchen under this floor area, or narrower than this, is small
      bedroomSqft: 120, bedroomSideFt: 10.5,   // a bedroom under this floor area, or narrower than this, is small
      kitchenToOpenEdge: true,             // a small kitchen runs its units up to a side open to the living: no 3 ft landing there
      bedsides: 1,                         // a small bedroom takes one bedside, on the side away from the door
      hingedFrontFt: 2.5,                  // hinged wardrobe shutters need this clear in front (750 mm: a 500 mm shutter's swing and room to stand aside) ...
      slidingFrontFt: 2.0,                 // ... sliding shutters this (600 mm to pass): below hinged, the wardrobe takes sliding shutters
      fitTolFt: 0.125,                     // 1.5 in of fitting tolerance on those clearances
      bedShiftFt: 3.0,                     // the bed slides up to this far along its wall to clear a door swing or a wardrobe's front
    },
  };

  const FACE = { B:0, L:90, T:180, R:270 };             // HomeLane furniture faces +Z: rotation that makes it face a side
  const NORMAL = { T:[0,1], B:[0,-1], L:[1,0], R:[-1,0] }; // into the room from a wall
  const H = s => s==='T'||s==='B';
  const ft = px => px/FT;
  const rectOf = r => ({ x:r.x(), y:r.y(), w:r.width(), h:r.height() });
  const sku = id => SKUS[id] || null;
  const isOpen = o => !!(o && o.getAttr && o.getAttr('open'));
  const isPassage = o => isOpen(o) && !!o.getAttr('passage');           // an opening placed in a wall between rooms (no door)
  const hlPick = role => (window.HL_ROLE && HL_ROLE[role] || [])[0];
  // a plan with no bedroom and no kitchen is a room drawn on its own, not a home: never a compact home for its size (13 Dec
  // 2026: a 527 sq ft living room drawn alone was taken for a compact home, its dining capped at 4 and no crockery unit)
  const homeCarpet = () => layer.find('.room').filter(r=>r.getAttr('rtype')!=='balcony')
    .reduce((s,r)=>s+Math.max(0,ft(r.width())-0.4)*Math.max(0,ft(r.height())-0.4), 0);
  // the floor between a sofa and its TV: the sofa's width, from its front to the TV wall (the sofa against side s of the
  // sitting S, facing across it); or, with the TV laid, to the TV's own box
  const inset = (b, e) => ({ x:b.x+e, y:b.y+e, w:Math.max(0, b.w-2*e), h:Math.max(0, b.h-2*e) });
  const viewBand = (b, s, S, tv) => {
    if(tv){ const yo=Math.min(b.y+b.h, tv.y+tv.h)-Math.max(b.y, tv.y), xo=Math.min(b.x+b.w, tv.x+tv.w)-Math.max(b.x, tv.x);
      if(xo>0 && yo<=0){ const top=b.y<tv.y; return { x:b.x, y:top ? b.y+b.h : tv.y+tv.h, w:b.w, h:top ? tv.y-(b.y+b.h) : b.y-(tv.y+tv.h) }; }
      if(yo>0 && xo<=0){ const lft=b.x<tv.x; return { x:lft ? b.x+b.w : tv.x+tv.w, y:b.y, w:lft ? tv.x-(b.x+b.w) : b.x-(tv.x+tv.w), h:b.h }; }
      return { x:0, y:0, w:0, h:0 }; }
    return s==='T' ? { x:b.x, y:b.y+b.h, w:b.w, h:Math.max(0, S.y+S.h-(b.y+b.h)) } : s==='B' ? { x:b.x, y:S.y, w:b.w, h:Math.max(0, b.y-S.y) }
      : s==='L' ? { x:b.x+b.w, y:b.y, w:Math.max(0, S.x+S.w-(b.x+b.w)), h:b.h } : { x:S.x, y:b.y, w:Math.max(0, b.x-S.x), h:b.h }; };
  // the floor between the sofa laid in these parts and its TV (unit or TV), or null
  const laidView = parts => { const inP=n=>parts.includes(roomOf(n));
    const so=layer.find('.sku').find(n=>inP(n) && !n.getAttr('prop') && /sofa|sectional/i.test((n.getAttr('skuId')||'')+' '+((SKUS[n.getAttr('skuId')]||{}).name||'')) && !/bed/i.test(n.getAttr('skuId')||''));
    const tv=layer.find('.modular').find(g=>inP(g) && /tvConsole|tvUnit/.test((((MODULES[g.getAttr('modType')]||{}).hl)||{}).role||''))
      || layer.find('.sku').find(n=>inP(n) && /(^|_)tv(_|$)|\btv\b/i.test(n.getAttr('skuId')||'') && !n.getAttr('prop'));
    if(!so || !tv) return null; const v=viewBand(boxOf(so), null, null, boxOf(tv)); return v.w*v.h>0 ? v : null; };
  const drawnAlone = () => !layer.find('.room').some(r=>['bed','kitchen'].includes(r.getAttr('rtype')));
  const compactAt = carpet => carpet<RULES.compactHomeSqft && !drawnAlone();
  const groupOf = LV => { const g=LV.getAttr('group'); return g ? layer.find('.room').filter(r=>r.getAttr('group')===g) : [LV]; };

  // ---------------- which rooms are one space (PD, 22 Oct 2026) ----------------
  // A living or dining room (its type, or its name) is one open space with every living or dining room it opens into: the
  // sofa, the TV unit and the dining set go anywhere in it, across the lines between its parts. Any other room is one room
  // only with the parts of exactly its name that touch it (a Bedroom 3 drawn in two parts); Bedroom 1, 2 and 3 stay three
  // rooms. The kitchen keeps to itself, open to the living or not.
  const nameOf = r => String(r.getAttr('roomLabel')||'').toLowerCase().trim();
  // a room's part as v4 numbers it ("M. Bedroom (2)", prototype-5/server/public/plan.mjs names) is of the room's space
  const baseName = r => nameOf(r).replace(/\s*\(\d+\)$/, '');
  const isLivingType = r => { const t=r.getAttr('rtype')||''; return t==='living' || t==='dining' || ((!t || t==='room') && /\b(living|dining|lounge|drawing)\b/.test(nameOf(r))); };
  const areaOf = r => r.width()*r.height();
  const sharedWith = (a, b) => neighborsAll(a).find(n=>n.node===b) || null;
  // a stretch of the line between a and b with no wall: an opening without a door, or an open edge
  const opensInto = (a, b) => { const n=sharedWith(a, b); if(!n) return false; const st=H(n.side)?a.x():a.y();
    return (a.openings||[]).some(o=>o.getAttr('side')===n.side && isOpen(o) && st+o.getAttr('off')+(o.getAttr('wpx')||0)/2>n.a+2 && st+o.getAttr('off')-(o.getAttr('wpx')||0)/2<n.b-2); };
  function spaceOf(room){
    if(!room) return [];
    const all=layer.find('.room'), out=[room], living=isLivingType(room), nm=nameOf(room);
    const joins=(a, b)=>living ? isLivingType(b) && (opensInto(a, b) || opensInto(b, a)) : baseName(b)===baseName(room) && !!sharedWith(a, b);
    for(let i=0;i<out.length;i++) all.forEach(b=>{ if(!out.includes(b) && joins(out[i], b)) out.push(b); });
    return out;
  }
  // a wall paint put on a room goes on every part of its space (PD, 28 Oct 2026: "at least that living cum dining nook, which
  // is part of living cum dining, should be painted the same way"). A passage or foyer open to it is a room of its own,
  // painted with it or apart ("we should have the option of both being together or separate"): openTo lists them, and the
  // room panel offers to paint them the same (js/hl_reveal.js hlPaintAlongside)
  const isWay = r => /^(passage|vestibule)$/.test(r.getAttr('rtype')||'') || /\b(passage|corridor|lobby|foyer)\b/.test(nameOf(r));
  function openTo(room){
    if(!room) return [];
    const sp=spaceOf(room), out=[];
    layer.find('.room').forEach(b=>{ if(!sp.includes(b) && !out.includes(b) && isWay(b) && sp.some(a=>opensInto(a, b) || opensInto(b, a))) spaceOf(b).forEach(x=>{ if(!out.includes(x)) out.push(x); }); });
    return out;
  }
  const hostOf = room => spaceOf(room).slice().sort((a,b)=>areaOf(b)-areaOf(a))[0] || room;
  // a room's openings, and those the room beside it has drawn on their shared line (an open edge is often drawn on one side
  // only: Type B3's passage opens into its dining on the passage's side, and the dining's wall there looked solid)
  const openingsOf = P => { const own=(P.openings||[]).slice(), R=rectOf(P);
    neighborsAll(P).forEach(n=>{ const Q=n.node, qs=oppSide(n.side), qStart=H(qs)?Q.x():Q.y(), pStart=H(n.side)?R.x:R.y;
      (Q.openings||[]).filter(o=>o.getAttr('side')===qs).forEach(o=>{ const c=qStart+o.getAttr('off'), w=o.getAttr('wpx')||0, u=Math.max(n.a, c-w/2), v=Math.min(n.b, c+w/2); if(v-u<=2) return;
        const off=(u+v)/2-pStart, wd=v-u; if(own.some(x=>x.getAttr('side')===n.side && Math.abs(x.getAttr('off')-off)<Math.max(6, Math.min(wd, x.getAttr('wpx')||0)/2))) return;
        own.push({ _mirror:o, getAttr:k=>k==='side' ? n.side : k==='off' ? off : k==='wpx' ? wd : k==='swing' ? 'out' : o.getAttr(k) }); }); });
    return own; };
  window.SCSpace = { of:spaceOf, paint:spaceOf, openTo, host:hostOf, isLiving:isLivingType, same:(a, b)=>!!a && !!b && spaceOf(a).includes(b), tvWalls:parts=>tvWalls(parts) };
  // the design finds rooms by name: a room drawn in parts is its largest part (a two-part Bedroom 3's bed goes in the bigger
  // part, not the one drawn first), and a plan with no "Living cum dining" (nor a living role) has its largest living room
  const _rbl = window.roomByLabel;
  window.roomByLabel = function(name){
    let r=_rbl.apply(this, arguments);
    if(!r && name==='Living cum dining') r=layer.find('.room').filter(isLivingType).sort((a,b)=>areaOf(b)-areaOf(a))[0];
    if(!r) return r;
    const parts=spaceOf(r).filter(x=>nameOf(x)===nameOf(r));
    return parts.length>1 ? parts.sort((a,b)=>areaOf(b)-areaOf(a))[0] : r;
  };
  const dist = (a,b)=>{ const dx=Math.max(0, a.x-(b.x+b.w), b.x-(a.x+a.w)), dy=Math.max(0, a.y-(b.y+b.h), b.y-(a.y+a.h)); return Math.hypot(dx,dy); };
  const inside = (b, Z, e) => b.x>=Z.x-e && b.y>=Z.y-e && b.x+b.w<=Z.x+Z.w+e && b.y+b.h<=Z.y+Z.h+e;
  const asCustomer = g => { if(g && typeof currentParams!=='undefined' && currentParams){ g.setAttrs({ grade:currentParams.startGrade, finish:currentParams.finish }); repriceModule(g); redrawModule(g); } return g; };
  const notes = [];
  const note = t => { if(!notes.includes(t)) notes.push(t); };
  // which rooms take the small-home rules
  const insideSqft = r => window.PlanEdit && PlanEdit.insideFt ? PlanEdit.insideFt(r).reduce((a,b)=>a*b, 1) : Math.max(0,ft(r.width())-0.4)*Math.max(0,ft(r.height())-0.4);
  const minSide = r => Math.min(ft(r.width()), ft(r.height()));
  const SMALL = {
    home: () => compactAt(homeCarpet()),
    kitchen: K => !!K && (SMALL.home() || insideSqft(K) < RULES.small.kitchenSqft || minSide(K) < RULES.small.kitchenSideFt),
    bedroom: B => !!B && (insideSqft(B) < RULES.small.bedroomSqft || minSide(B) < RULES.small.bedroomSideFt),
  };

  // ---------------- the plan for this home ----------------
  let SIX = null;                                        // the 6-seater (the reveal may alias w_dining to the 4-seater)
  if(window.SKUS_READY) window.SKUS_READY.then(()=>{ if(SKUS.w_dining && SKUS.w_dining.id==='w_dining') SIX=SKUS.w_dining; });

  function planSpace(LV){
    const carpet=homeCarpet(), compact=compactAt(carpet);
    // the living space: every living or dining room this one opens into; the walkways run through its whole open part
    // (the foyer, the passage, the kitchen's side of it)
    const parts=isLivingType(LV) ? spaceOf(LV) : [LV];
    const rooms=[...new Set(parts.flatMap(p=>groupOf(p)).concat(parts))];
    const base={ LV, parts, rooms, carpet, compact, has:n=>parts.includes(roomOf(n)) };
    Object.assign(base, doorPlan(base));
    // a living room planned by zones (not big enough both ways for the standard layout), or an open space of several parts:
    // the sitting and the dining each where they fit best (PD, 22 Oct 2026)
    const big=!compact && Math.min(ft(LV.width()), ft(LV.height()))>=RULES.standardMinSideFt;
    if(parts.length>1 || !big){ const o=planOpen(base); if(o) return o; }
    const DN=rooms.find(r=>r!==LV && /dining/i.test(r.getAttr('roomLabel')||''));
    let sit=rectOf(LV), din=DN?rectOf(DN):null, split=null;
    if(!DN){ split=splitLiving(LV); sit=split.sit; din=split.din; }
    const sqft=ft(sit.w)*ft(sit.h), row=RULES.sitting.find(c=>sqft<c.underSqft);
    const recipe=(!compact && Math.min(ft(LV.width()), ft(LV.height()))>=RULES.standardMinSideFt) ? 'standard' : 'zones';
    return Object.assign(base, { room:LV, DN, sit, din, split, sqft, row, recipe });
  }
  // the main door and the way in (PD, 22 Oct 2026): the floor in front of the main door that stays clear (its landing), and a
  // step past each opening from the foyer into the living space, which keeps the walkway's full width
  // a rectangle kept to a room's (the floor in front of a door is that room's floor, not the next room's)
  // the numbers, as SKU Creator sends them (sc.space.doors); this copy stands in only for a catalogue from before 28 Oct 2026
  const DOORS = RULES.doors || { mainLandingDeepFt:4, mainLandingSideFt:0.5, wayInStepFt:2.5, foyerReachMm:1000, foyerDepthMm:1200 };
  const clip = (A, R) => { const x=Math.max(A.x, R.x), y=Math.max(A.y, R.y); return { x, y, w:Math.max(0, Math.min(A.x+A.w, R.x+R.w)-x), h:Math.max(0, Math.min(A.y+A.h, R.y+R.h)-y) }; };
  function doorPlan(sp){
    const out={ landing:null, wayIn:[], wayZones:[], mouthZones:[] }, g=circulation(sp.rooms), m=g.start;
    if(m && m.o){ const R=rectOf(m.room), s=m.side, w=m.o.getAttr('wpx')||3*FT, c=m.o.getAttr('off'), deep=Math.min(DOORS.mainLandingDeepFt*FT, H(s)?R.h:R.w), wide=w+2*DOORS.mainLandingSideFt*FT;
      out.landing = clip(H(s) ? { x:R.x+c-wide/2, y: s==='T'?R.y:R.y+R.h-deep, w:wide, h:deep } : { x: s==='L'?R.x:R.x+R.w-deep, y:R.y+c-wide/2, w:deep, h:wide }, R); }
    sp.parts.forEach(P=>openingsOf(P).forEach(o=>{
      const sd=o.getAttr('side'), off=o.getAttr('off'), R=rectOf(P);
      if(o.getAttr('openType')!=='door') return;
      const bx=H(sd) ? R.x+off : sd==='L' ? R.x-6 : R.x+R.w+6, by=!H(sd) ? R.y+off : sd==='T' ? R.y-6 : R.y+R.h+6;
      const to=layer.find('.room').find(r=>r!==P && bx>=r.x() && bx<=r.x()+r.width() && by>=r.y() && by<=r.y()+r.height());
      // the way out of the space into a kitchen, a passage, a room: the walkway's width kept clear in front of it, across
      // the opening (22 Oct 2026: a sofa stood with its back across an open kitchen's front)
      // (an open way into a kitchen, a passage or a utility: a room's door keeps its own swing clear, js/space_rules.js inSwing)
      if(to && to.getAttr('rtype')!=='vestibule' && !isLivingType(to) && !sp.parts.includes(to)){ const w=Math.min(o.getAttr('wpx')||0, H(sd)?R.w:R.h), d=RULES.clear.minWalkway*FT;
        if(w>FT && isOpen(o) && /^(kitchen|passage|utility|service)$/.test(to.getAttr('rtype')||'')) out.mouthZones.push(clip(H(sd) ? { x:R.x+off-w/2, y:sd==='T' ? R.y : R.y+R.h-d, w, h:d } : { x:sd==='L' ? R.x : R.x+R.w-d, y:R.y+off-w/2, w:d, h:w }, R)); return; }
      if(!to || to.getAttr('rtype')!=='vestibule') return;
      // a step in across the opening's width, the best of them the way in (22 Oct 2026: its middle alone stood 0.7 ft from the
      // end of a wall-hung TV console, with 6.5 ft clear beside it)
      const [nX,nY]=NORMAL[sd], ow=o.getAttr('wpx')||0, span=Math.max(0, ow/2-1.5*FT);
      for(let t=-span; t<=span+1; t+=FT){ const px=H(sd) ? R.x+off+t : (sd==='L' ? R.x : R.x+R.w), py=H(sd) ? (sd==='T' ? R.y : R.y+R.h) : R.y+off+t;
        out.wayIn.push({ x:px+nX*DOORS.wayInStepFt*FT, y:py+nY*DOORS.wayInStepFt*FT, to:WAY_IN }); if(!span) break; }
      // and the floor in front of that opening, 1 m either side of it and 1.2 m in, as js/rules_complete.js keeps it clear
      const w=o.getAttr('wpx')||0, reach=DOORS.foyerReachMm/304.8*FT, depth=DOORS.foyerDepthMm/304.8*FT;
      out.wayZones.push(clip(H(sd) ? { x:R.x+off-w/2-reach, y:sd==='T' ? R.y : R.y+R.h-depth, w:w+2*reach, h:depth } : { x:sd==='L' ? R.x : R.x+R.w-depth, y:R.y+off-w/2-reach, w:depth, h:w+2*reach }, R));
    }));
    return out;
  }

  // ---------------- an open living space: where the sitting and the dining go (PD, 22 Oct 2026) ----------------
  /* The parts of the space are one floor: only its outer walls, and a wall drawn between two of its parts, are walls. Where
     people walk is worked out first: the shortest ways, 3 ft wide, from the main door to every room door, the balcony and
     the way in, before anything stands there. The dining goes where the largest set fits with its 2 ft round it, near the
     kitchen and off those ways; the sitting goes in what is left, where a wall takes the TV across from the sofa. A part's
     name only tips a close call: "Dining" for the dining, "Living" for the sitting. */
  const OPEN_CELL = 0.5;                                       // ft
  const integral = (a, nx, ny) => { const S=new Int32Array((nx+1)*(ny+1));
    for(let j=0;j<ny;j++){ let row=0; for(let i=0;i<nx;i++){ row+=a[j*nx+i]; S[(j+1)*(nx+1)+i+1]=S[j*(nx+1)+i+1]+row; } }
    return (i0,j0,i1,j1)=>(i1<=i0 || j1<=j0) ? 0 : S[j1*(nx+1)+i1]-S[j0*(nx+1)+i1]-S[j1*(nx+1)+i0]+S[j0*(nx+1)+i0]; };
  // the space's floor as cells: which part each is in, and a wall between two cells of different parts unless that stretch is open
  function openGrid(parts){
    const C=OPEN_CELL*FT, X0=Math.min(...parts.map(p=>p.x())), Y0=Math.min(...parts.map(p=>p.y()));
    const nx=Math.ceil((Math.max(...parts.map(p=>p.x()+p.width()))-X0)/C), ny=Math.ceil((Math.max(...parts.map(p=>p.y()+p.height()))-Y0)/C);
    const own=new Int16Array(nx*ny).fill(-1);
    for(let j=0;j<ny;j++) for(let i=0;i<nx;i++){ const x=X0+(i+0.5)*C, y=Y0+(j+0.5)*C; own[j*nx+i]=parts.findIndex(p=>x>p.x() && x<p.x()+p.width() && y>p.y() && y<p.y()+p.height()); }
    const openAt=(P, side, at)=>openingsOf(P).some(o=>o.getAttr('side')===side && isOpen(o) && Math.abs((H(side)?P.x():P.y())+o.getAttr('off')-at)<=(o.getAttr('wpx')||0)/2);
    const hb=new Uint8Array(nx*ny), vb=new Uint8Array(nx*ny);                       // a wall right of, below, the cell
    for(let j=0;j<ny;j++) for(let i=0;i<nx;i++){ const k=j*nx+i, a=own[k]; if(a<0) continue;
      if(i+1<nx){ const b=own[k+1], y=Y0+(j+0.5)*C; if(b>=0 && b!==a && !openAt(parts[a],'R',y) && !openAt(parts[b],'L',y)) hb[k]=1; }
      if(j+1<ny){ const b=own[k+nx], x=X0+(i+0.5)*C; if(b>=0 && b!==a && !openAt(parts[a],'B',x) && !openAt(parts[b],'T',x)) vb[k]=1; } }
    return { C, X0, Y0, nx, ny, own, hb, vb };
  }
  // the largest rectangles of open floor in the space (none across a wall or past its outline), less a rectangle kept
  // for something else; at least `minFt` a side
  function openRects(G, parts, keep, minFt){
    const { C, X0, Y0, nx, ny }=G, cx=v=>Math.round((v-X0)/C), cy=v=>Math.round((v-Y0)/C);
    const empty=new Uint8Array(nx*ny);
    for(let j=0;j<ny;j++) for(let i=0;i<nx;i++){ const k=j*nx+i, x=X0+(i+0.5)*C, y=Y0+(j+0.5)*C;
      empty[k]=(G.own[k]<0 || (keep && x>keep.x && x<keep.x+keep.w && y>keep.y && y<keep.y+keep.h)) ? 1 : 0; }
    const E=integral(empty, nx, ny), HB=integral(G.hb, nx, ny), VB=integral(G.vb, nx, ny);
    const xs=new Map(), ys=new Map();                                                     // cell edge -> the exact line on the plan
    parts.forEach(p=>{ [p.x(), p.x()+p.width()].forEach(v=>xs.set(cx(v), v)); [p.y(), p.y()+p.height()].forEach(v=>ys.set(cy(v), v)); });
    if(keep){ [keep.x, keep.x+keep.w].forEach(v=>{ if(!xs.has(cx(v))) xs.set(cx(v), v); }); [keep.y, keep.y+keep.h].forEach(v=>{ if(!ys.has(cy(v))) ys.set(cy(v), v); }); }
    const X=[...xs.keys()].filter(i=>i>=0 && i<=nx).sort((a,b)=>a-b), Y=[...ys.keys()].filter(j=>j>=0 && j<=ny).sort((a,b)=>a-b), min=Math.round((minFt||5)/OPEN_CELL), out=[];
    for(let a=0;a<X.length;a++) for(let b=a+1;b<X.length;b++){ const i0=X[a], i1=X[b]; if(i1-i0<min) continue;
      for(let c=0;c<Y.length;c++) for(let d=c+1;d<Y.length;d++){ const j0=Y[c], j1=Y[d]; if(j1-j0<min) continue;
        if(E(i0,j0,i1,j1) || HB(i0,j0,i1-1,j1) || VB(i0,j0,i1,j1-1)) continue;
        out.push([i0,j0,i1,j1]); } }
    return out.filter(r=>!out.some(q=>q!==r && q[0]<=r[0] && q[1]<=r[1] && q[2]>=r[2] && q[3]>=r[3]))
      .map(([i0,j0,i1,j1])=>{ const x=xs.get(i0), y=ys.get(j0); return { x, y, w:xs.get(i1)-x, h:ys.get(j1)-y }; });
  }
  // a rectangle of the space laid out as if it were a room: the walls of the parts along its sides, with their doors, windows
  // and openings; a stretch of a side with no wall under it is open, to the rest of the space. wallAt(side, at) is the real
  // room a stretch of wall belongs to (a TV panel must stand in a room)
  function virtualRoom(Z, parts, base){
    const ops=[], walls={ T:[], B:[], L:[], R:[] }, e=3;
    const real=(o, side, off, w)=>({ _real:o, getAttr:k=>k==='side' ? side : k==='off' ? off : k==='wpx' ? w : o.getAttr(k) });
    const edge=(side, off, w)=>({ getAttr:k=>({ side, off, wpx:w, openType:'door', open:true, passage:false })[k] });
    ['T','B','L','R'].forEach(side=>{
      const line=side==='T' ? Z.y : side==='B' ? Z.y+Z.h : side==='L' ? Z.x : Z.x+Z.w, lo=H(side) ? Z.x : Z.y, hi=H(side) ? Z.x+Z.w : Z.y+Z.h;
      parts.forEach(P=>{ const pl=side==='T' ? P.y() : side==='B' ? P.y()+P.height() : side==='L' ? P.x() : P.x()+P.width(); if(Math.abs(pl-line)>e) return;
        const pa=H(side) ? P.x() : P.y(), pb=pa+(H(side) ? P.width() : P.height()), a=Math.max(lo, pa), b=Math.min(hi, pb); if(b-a<=2) return;
        walls[side].push([a, b, P]);
        openingsOf(P).filter(o=>o.getAttr('side')===side).forEach(o=>{ const c=pa+o.getAttr('off'), w=o.getAttr('wpx')||0, u=Math.max(a, c-w/2), v=Math.min(b, c+w/2);
          if(v-u>2) ops.push(real(o, side, (u+v)/2-lo, v-u)); }); });
      let cur=lo; walls[side].sort((p,q)=>p[0]-q[0]).forEach(([a,b])=>{ if(a>cur+2) ops.push(edge(side, (cur+a)/2-lo, a-cur)); cur=Math.max(cur, b); });
      if(cur<hi-2) ops.push(edge(side, (cur+hi)/2-lo, hi-cur));
    });
    return { _virtual:true, parts, openings:ops, x:()=>Z.x, y:()=>Z.y, width:()=>Z.w, height:()=>Z.h,
      getAttr:k=>k==='rtype' ? 'living' : k==='roomLabel' ? (base.LV.getAttr('roomLabel')||'Living') : k==='group' ? base.LV.getAttr('group') : undefined, setAttr:()=>{},
      wallAt:(side, at)=>{ const w=walls[side].find(([a,b])=>at>=a-1 && at<=b+1); return w ? w[2] : null; } };
  }
  const overlapArea = (A, B) => Math.max(0, Math.min(A.x+A.w, B.x+B.w)-Math.max(A.x, B.x))*Math.max(0, Math.min(A.y+A.h, B.y+B.h)-Math.max(A.y, B.y));
  // the arrangements the last open space took, as js/room_layouts.js offers them: [{ sig, name }], the one laid first
  let openAlts=[];
  // an arrangement in a few plain words: the sofa, against a wall or standing free, and where the dining set is
  function altName(c, tier, K){
    const sofa=tier.sofa==='hlf_sofa_2s' ? 'Two-seater sofa' : 'Three-seater sofa', o=c.o, d=c.d;
    const stand=o.mode==='float' ? 'standing free' : 'against the wall';
    if(!d) return `${sofa} ${stand}, no dining set`;
    const dc={ x:d.D.x+d.D.w/2, y:d.D.y+d.D.h/2 }, S=c.S, s=o.side;
    const behind=o.mode==='float' && (s==='L' ? dc.x<S.x+FT : s==='R' ? dc.x>S.x+S.w-FT : s==='T' ? dc.y<S.y+FT : dc.y>S.y+S.h-FT);
    const where=behind ? 'behind the sofa' : K && dist(d.D, rectOf(K))<6*FT ? 'by the kitchen' : 'at the other end';
    return `${sofa} ${stand}, ${tier.n}-seater dining ${where}`;
  }
  // the walls of a space a TV unit can have, longest first: each part's sides less their doors, windows and openings and
  // less the lines between two of its parts (no wall), a wall running on through two parts joined as one; 5 ft at least.
  // { side (the parts' side it is), line, a, b (along it) }
  function tvWalls(parts){
    const e=3, out=[];
    parts.forEach(P=>{ const R=rectOf(P);
      ['T','B','L','R'].forEach(side=>{ const hz=H(side), line=side==='T' ? R.y : side==='B' ? R.y+R.h : side==='L' ? R.x : R.x+R.w, lo=hz ? R.x : R.y;
        let segs=[[lo, lo+(hz ? R.w : R.h)]];
        const cut=(a, b)=>{ segs=segs.flatMap(([p,q])=>b<=p || a>=q ? [[p,q]] : [[p, Math.max(p,a)], [Math.min(q,b), q]].filter(([u,v])=>v-u>2)); };
        openingsOf(P).filter(o=>o.getAttr('side')===side).forEach(o=>{ const c=lo+o.getAttr('off'), w=o.getAttr('wpx')||0; cut(c-w/2, c+w/2); });
        neighborsAll(P).filter(n=>n.side===side && parts.includes(n.node)).forEach(n=>cut(n.a, n.b));
        segs.forEach(([a,b])=>out.push({ side, line, a, b })); }); });
    const merged=[];
    out.sort((p,q)=>p.a-q.a).forEach(w=>{ const m=merged.find(x=>x.side===w.side && Math.abs(x.line-w.line)<=e && w.a<=x.b+e && w.b>=x.a-e);
      if(m){ m.a=Math.min(m.a, w.a); m.b=Math.max(m.b, w.b); } else merged.push(Object.assign({}, w)); });
    return merged.filter(w=>w.b-w.a>=5*FT).sort((p,q)=>(q.b-q.a)-(p.b-p.a));
  }
  // an arrangement's TV on that wall: the side of its sitting area across from the sofa, on the wall's line, the TV's middle on it
  const onWall=(c, w)=>{ const t=c.o.tv, O=oppSide(c.o.side), S=c.S; if(!t || O!==w.side) return false;
    const line=O==='T' ? S.y : O==='B' ? S.y+S.h : O==='L' ? S.x : S.x+S.w;
    return Math.abs(line-w.line)<=3 && t.center>=w.a-2 && t.center<=w.b+2; };
  function planOpen(base){
    openAlts=[];
    const parts=base.parts, G=openGrid(parts), all=openRects(G, parts, null, 5);
    if(!all.length) return null;
    // where people walk, before anything stands there: the shortest ways from the main door, the walkway's width
    const c=circulation(base.rooms, base.wayIn), ways=[];
    if(c.start) c.targets.forEach(t=>{ const r=c.route(c.start, t, RULES.clear.walkway) || c.route(c.start, t, RULES.clear.minWalkway); if(r) ways.push(...r); });
    const walked=Z=>ways.reduce((n,q)=>n+(q.x>=Z.x && q.x<=Z.x+Z.w && q.y>=Z.y && q.y<=Z.y+Z.h ? 1 : 0), 0)*c.cell/FT;   // ft of the ways through Z
    // a part's name tips a close call: how much of Z is in parts named for it
    const named=(Z, want)=>parts.reduce((s,p)=>{ const n=nameOf(p), lv=/living|lounge|drawing/.test(n), dn=/dining/.test(n);
      const w=want==='dining' ? (dn && !lv ? 4 : lv && !dn ? -2 : dn ? 1 : 0) : (lv && !dn ? 4 : dn && !lv ? -3 : lv ? 1 : 0);
      return s+w*overlapArea(rectOf(p), Z)/(Z.w*Z.h); }, 0);
    // what the builder called each part leans where things stand (PD, 7 Nov 2026: on most of the societies' plans the sofa
    // stood in the Dining and the dining set in the Living): the set toward the dining's part, the sofa out of it. Leans,
    // no longer binds (PD, later on 7 Nov: "Living and dining is basically the same room ... take the entire living and
    // dining space, merge these marks together into one shape, and then determine, based on that, where what can be
    // placed"): the space is planned as one shape, its parts' names a weight in the score (roleFit)
    const roleOf=p=>{ if(!p) return null; const n=nameOf(p), lv=/\b(living|lounge|drawing|family)\b/.test(n), dn=/\bdining\b/.test(n); return lv && dn ? 'both' : dn ? 'dine' : lv ? 'sit' : null; };
    const roles=new Set(parts.map(roleOf)), keepRoles=roles.has('dine') && (roles.has('sit') || roles.has('both'));
    // how much of a box stands in the parts of a role (a sofa across the line between the Living and the Dining stands in
    // both: Southern Star's D10, 7 Nov 2026)
    const fracIn=(Z, role)=>parts.reduce((t,p)=>t+(roleOf(p)===role ? overlapArea(rectOf(p), Z) : 0), 0)/Math.max(1, Z.w*Z.h);
    const tableOf=D=>{ const a=RULES.clear.aroundDining*FT; return { x:D.x+a, y:D.y+a, w:Math.max(1, D.w-2*a), h:Math.max(1, D.h-2*a) }; };
    // with no kitchen and no part named for dining, the set in a part of its own: an L's leg or an alcove off the main floor,
    // not the main floor the sitting needs (13 Dec 2026: a living room drawn alone, an L, had its set in the middle of the
    // main floor and the leg empty)
    const mainPart=parts.slice().sort((a,b)=>b.width()*b.height()-a.width()*a.height())[0];
    const ownPart=Z=>{ if(parts.length<2 || roles.has('dine') || roles.has('both') || base.rooms.some(r=>r.getAttr('rtype')==='kitchen')) return 0;
      const p=parts.filter(q=>q!==mainPart && ['living','dining'].includes(q.getAttr('rtype'))).find(q=>overlapArea(rectOf(q), Z)>=0.85*Z.w*Z.h); return p ? 10 : 0; };
    const roleFit=(Z, want)=>!keepRoles ? 0 : want==='dining' ? 12*(fracIn(tableOf(Z), 'dine')-fracIn(tableOf(Z), 'sit')) : -12*fracIn(Z, 'dine');
    // where the sofa of a candidate stands, near enough (against the wall of its stretch, or free with the walkway behind it)
    const sofaBox=c=>{ const s=sku(c.o.id), S=c.S, sw=s.w*FT, sd=s.d*FT, k=c.o.mode==='float' ? (0.3+(c.o.back||0))*FT : 0, m=c.o.center-sw/2;
      return c.o.side==='T' ? { x:m, y:S.y+k, w:sw, h:sd } : c.o.side==='B' ? { x:m, y:S.y+S.h-k-sd, w:sw, h:sd } : c.o.side==='L' ? { x:S.x+k, y:m, w:sd, h:sw } : { x:S.x+S.w-k-sd, y:m, w:sd, h:sw }; };
    const inRole=c=>(!c.d || fracIn(tableOf(c.d.D), 'dine')>=0.75) && fracIn(sofaBox(c), 'dine')<=0.15;
    const K=base.rooms.find(r=>r.getAttr('rtype')==='kitchen') || layer.find('.room').find(r=>r.getAttr('rtype')==='kitchen');
    // the standard practice for living and dining (PD, 9 Nov 2026, docs/23_living_and_dining.md), on window.SC_LIVING_STANDARD
    // until PD picks it from the test living rooms: the TV wall first, then the sofa across from it anywhere 5 to 11 ft away,
    // then the largest dining set the floor left takes, clear of the sitting; no lean to the kitchen
    const STD=!!window.SC_LIVING_STANDARD;
    // a small living space keeps the sofa 5 to 6 ft from the TV and the dining set behind it (PD, 11 Nov 2026: "Given that
    // this is a small room, you should try and operate with a 5-6 ft clearance from the TV and the sofa"). Measured from the
    // TV wall to the sofa's front, so a TV unit up to 1.5 ft deep in front of the wall. Assumed, PD to set: small is under
    // 300 sq ft, the whole space; the numbers go to SKU Creator's rules (sc.space) once PD confirms them
    const SMALL_LV={ underSqft:300, nearFt:[5.2, 5.5, 6, 6.5, 7, 7.5] };   // 5.2: the TV 5 ft from the sofa, the least (tvChoice reads 0.2 less)
    const small=STD && base.parts.reduce((a, r)=>a+r.width()*r.height(), 0)/(FT*FT) < SMALL_LV.underSqft;
    base.smallLv=base.parts.reduce((a, r)=>a+r.width()*r.height(), 0)/(FT*FT) < SMALL_LV.underSqft;   // the TV unit's nearest view (unitMin), with or without the standard
    // the dining: each set (the largest first) with 2 ft round it, slid a foot at a time through each open rectangle
    const cap=base.compact ? RULES.dining.compactMaxSeats : 6, around=RULES.clear.aroundDining*FT, dins=[];
    RULES.dining.sets.forEach(([id,n])=>{
      if(n>cap || !(id==='w_dining' ? (SIX||sku('w_dining')) : sku(id))) return;
      if(id==='w_dining' && SIX) SKUS.w_dining=SIX;
      [0,90].forEach(rot=>{ const w=footW(id,rot)+2*around, h=footD(id,rot)+2*around;
        all.forEach(Z=>{ if(w>Z.w+1 || h>Z.h+1) return;
          for(let x=Z.x; x<=Z.x+Z.w-w+FT; x+=FT) for(let y=Z.y; y<=Z.y+Z.h-h+FT; y+=FT){
            const D={ x:Math.min(x, Z.x+Z.w-w), y:Math.min(y, Z.y+Z.h-h), w, h };
            // the ways may pass through the 2 ft round the table (the chairs are pulled out only to sit), not through the table;
            // under the standard practice the way in from the main door too (a small living's set behind its sofa, PD 11 Nov
            // 2026), the walkways still checked with the set standing (stands)
            const core={ x:D.x+around, y:D.y+around, w:D.w-2*around, h:D.h-2*around };
            // (under the standard practice only the main door's landing is kept: the set behind the sofa, centred in the floor
            // left, PD 11 Nov 2026, "in the middle of that space, you can place a four-seater dining table quite comfortably";
            // whether the ways round it keep their width is the walkway check's, with the set standing)
            if((base.landing && overlapsRect(STD ? core : D, base.landing)) || (!STD && (base.wayZones||[]).some(z=>overlapsRect(D, z)))) continue;
            if((base.mouthZones||[]).some(z=>overlapsRect(core, z))) continue;
            // near the kitchen only as a tie-break, and kept off the openings into a passage or kitchen (PD, 24 Oct 2026: the
            // 6-seater stood by the Wide Passage's opening on 02's plan, the floor behind the sofa empty)
            const nearWay=(base.mouthZones||[]).concat(base.wayZones||[]).some(z=>dist(core, z)<3*FT);
            dins.push({ id, n, rot, D, Z, score:n*10 + ownPart(core) - (K && !STD ? ft(dist(D, rectOf(K))) : 0)*0.3 - walked(core)*0.6 + named(D, 'dining') + roleFit(D, 'dining') - (nearWay ? 6 : 0) }); } }); }); });
    // each place tried with its set standing there: one that narrows a walkway below the minimum, or the way in below the aim,
    // drops behind the rest (22 Oct 2026: a 6-seater's first place, by the passage, cost the bedrooms their walkway)
    const empty=walkLevels(base), tops={};
    const topFor=n=>{ if(tops[n]) return tops[n]; const top=[];
      dins.filter(d=>d.n===n).sort((p,q)=>q.score-p.score).forEach(d=>{ if(top.length<10 && !top.some(t=>overlapArea(t.D, d.D)>0.6*d.D.w*d.D.h)) top.push(d); });
      top.forEach(d=>{ const g=placeSkuAt(d.id==='w_dining' && SIX ? 'w_dining' : d.id, d.D.x+d.D.w/2, d.D.y+d.D.h/2, d.rot); if(!g) return;
        const bb=g.getClientRect({relativeTo:layer}); g.position({ x:g.x()+(d.D.x+d.D.w/2-(bb.x+bb.width/2)), y:g.y()+(d.D.y+d.D.h/2-(bb.y+bb.height/2)) });
        if(narrows(empty, base)) d.score-=40; g.destroy(); });
      return tops[n]=top.sort((p,q)=>q.score-p.score).slice(0, 6); };
    // the sitting first, then the dining (PD, 22 Oct 2026): a 3-seater sofa and a 4-seater dining set by default; a larger
    // space takes the 6-seater, a smaller one a 2-seater dining set first, then a 2-seater sofa, then no dining set
    const S3=sku('w_sofa3') ? 'w_sofa3' : null, S2=sku('hlf_sofa_2s') ? 'hlf_sofa_2s' : null;
    // A 2-seater sofa still takes the dining set the space has room for (PD, 7 Nov 2026: Aston Park's villa C1a, whose Living
    // takes only a 2-seater, had a 2-seater dining set in its 17 x 12 ft Dining), after the 3-seater's steps
    // only the sets the rules list (PD, 13 Dec 2026: a 6-seater in every home, the 4- and 2-seaters off the list)
    const listed=n=>!n || RULES.dining.sets.some(([, k])=>k===n);
    const ladder=[[S3,6],[S3,4],[S3,2],[S2,6],[S2,4],[S2,2],[S3,0],[S2,0]].filter(([so,n])=>so && n<=cap && listed(n));
    let best=null, tier=null;
    // the dining behind the sofa (PD, 24 Oct 2026: "The dining should ideally sit behind the sofa"): a sofa floating with its
    // back to the dining set, the set on that side of it and in line with it, scores up to 12, less 2 a foot it sits off
    // the sofa's middle
    const behindSofa=(o, d, S)=>{ if(!d || !o || o.mode!=='float') return 0; const c={ x:d.D.x+d.D.w/2, y:d.D.y+d.D.h/2 }, s=o.side;
      const back = s==='L' ? c.x<S.x+FT : s==='R' ? c.x>S.x+S.w-FT : s==='T' ? c.y<S.y+FT : c.y>S.y+S.h-FT; if(!back) return 0;
      return Math.max(0, 12-ft(Math.abs((H(s) ? c.x : c.y)-o.center))*2); };
    // a candidate stands: its dining set and its sofa laid where planned, every walkway and the way in kept (22 Oct 2026: a
    // 3-seater that fitted on paper narrowed the way when laid, and became a 2-seater beside a 6-seater dining set)
    // 2 when every walkway that had the aim keeps it, 1 when each keeps the minimum and the way in its aim, 0 when not
    const keepsAim=(before, sp)=>{ const after=walkLevels(sp)||{}; return Object.keys(before||{}).every(k=>!(before[k]>=3 && (after[k]||0)<3)); };
    const stands=c=>{ const laid=[]; if(c.d){ const g=placeSkuAt(c.d.id==='w_dining' && SIX ? 'w_dining' : c.d.id, c.d.D.x+c.d.D.w/2, c.d.D.y+c.d.D.h/2, c.d.rot);
        if(g){ const bb=g.getClientRect({relativeTo:layer}); g.position({ x:g.x()+(c.d.D.x+c.d.D.w/2-(bb.x+bb.width/2)), y:g.y()+(c.d.D.y+c.d.D.h/2-(bb.y+bb.height/2)) }); laid.push(g); } }
      const so=placeSofa(c.trial, Object.assign({}, c.o)); if(so) laid.push(so);
      // the dining set never between the sofa and the TV (13 Dec 2026: a 527 sq ft L-shaped living had its 4-seater in the
      // middle of the 10.9 ft between the sofa and the TV unit, the leg of the L left empty)
      const inView=so && c.o.tv && laid.length>1 && overlapsRect(inset(boxOf(laid[0]), FT/4), viewBand(boxOf(so), c.o.side, c.S));
      const ok=!so || inView || narrows(empty, c.trial) ? 0 : keepsAim(empty, c.trial) ? 2 : 1; laid.forEach(g=>g.destroy()); return ok; };
    // an arrangement, as the living space's layouts name it (js/room_layouts.js): the sofa and dining sizes, the sofa's wall
    // and how it stands, and where the dining set is, to 3 ft
    const sigOf=(c, sofa, n)=>[sofa, n, c.o.side, c.o.mode, c.d ? Math.round((c.d.D.x+c.d.D.w/2)/(3*FT))+','+Math.round((c.d.D.y+c.d.D.h/2)/(3*FT)) : '-'].join('|');
    // relaxed: a sofa may stand at the mouth of an opening into a passage, kitchen or utility, where every walkway still keeps
    // its width (the stands check), so the builder's Living keeps its sofa (Aston Park's villa C1a: the Living's one sofa
    // backs onto its opening to the passage, which the Dining opens to as well)
    let relax=false;
    const memo={}, candsFor=(sofa, n)=>{ const k=sofa+'|'+n+'|'+relax; if(memo[k]) return memo[k];
      const cands=[];
      (n ? topFor(n) : [null]).forEach(d=>{
        openRects(G, parts, d && d.D, 5).forEach(S=>{
          const V=virtualRoom(S, parts, base), sqft=ft(S.w)*ft(S.h), row=Object.assign({}, RULES.sitting.find(r=>sqft<r.underSqft), { sofa:[sofa] });
          const trial=Object.assign({}, base, { room:V, sit:S, row, sqft, din:d ? d.D : null });
          let opts=[]; try{ opts=sittingOptions(trial); }catch(e){ opts=[]; }
          // a sofa standing free keeps the floor in front of every door clear too, a balcony's sliding door's 2.5 ft among them
          // (26 Oct 2026: on the 2 BHK 1,180 one stood across a balcony door, the balcony still reached by its other door)
          const atAnyDoor=(g, y)=>y.mode==='float' && doorFronts(trial.room).some(z=>overlapsRect(boxOf(g), z));
          const clear=x=>along(x).find(y=>{ const g=placeSofa(trial, Object.assign({}, y)); if(!g) return false; const bad=atDoor(g, trial) || (!relax && atMouth(g, trial)) || atAnyDoor(g, y); g.destroy(); return !bad; });
          // a sofa across from a TV wall; failing that, against a wall with no TV across (a note says so)
          const first=list=>{ for(const x of list){ const v=clear(x); if(v) return v; } return null; };
          const o=first(opts.filter(x=>x.tv).slice(0, 6)) || first(opts.filter(x=>!x.tv && x.mode==='wall').slice(0, 4));
          if(!o) return;
          cands.push({ score:(d ? d.score : 0) + o.score + (o.tv ? 0 : -20) + Math.min(sqft, 250)/25 - walked(S)*0.15 + named(S, 'sitting') + roleFit(sofaBox({ o, S }), 'sitting') + behindSofa(o, d, S), d, S, V, row, sqft, o, trial });
        });
      });
      return memo[k]=cands; };
    // the sitting first (standard practice): each sofa place across from TV wall w, at each distance from it, and for each
    // the best places of an n-seater on the floor it leaves: clear of the sitting, from the TV wall to the sofa's back and a
    // foot past each of its ends
    // and a foot behind the sofa's back, so the dining chairs pulled out never meet it (PD, 11 Nov 2026: the 1 BHK's chair
    // stood against the sofa's back)
    const sitZone=c=>{ const b=sofaBox(c), S=c.S, e=FT;
      return c.o.side==='T' ? { x:b.x-e, y:b.y-e, w:b.w+2*e, h:S.y+S.h-b.y+e } : c.o.side==='B' ? { x:b.x-e, y:S.y, w:b.w+2*e, h:b.y+b.h-S.y+e }
        : c.o.side==='L' ? { x:b.x-e, y:b.y-e, w:S.x+S.w-b.x+e, h:b.h+2*e } : { x:S.x, y:b.y-e, w:b.x+b.w-S.x+e, h:b.h+2*e }; };
    const sitMemo={}, sitFirst=(sofa, n, w)=>{ const key=[sofa, n, relax, w.side, Math.round(w.line), Math.round(w.a)].join('|'); if(sitMemo[key]) return sitMemo[key];
      const out=[];
      openRects(G, parts, null, 5).forEach(S=>{
        const V=virtualRoom(S, parts, base), sqft=ft(S.w)*ft(S.h), row=Object.assign({}, RULES.sitting.find(r=>sqft<r.underSqft), { sofa:[sofa] });
        const trial=Object.assign({}, base, { room:V, sit:S, row, sqft, din:null, fronts:small ? SMALL_LV.nearFt : [11, 10, 9, 8, 7, 6, 5] });
        let opts=[]; try{ opts=sittingOptions(trial); }catch(e){ opts=[]; }
        opts.filter(o=>o.tv && onWall({ o, S }, w)).forEach(o=>{
          const g=placeSofa(trial, Object.assign({}, o)); if(!g) return;
          const bad=atDoor(g, trial) || (!relax && atMouth(g, trial)) || (o.mode==='float' && doorFronts(trial.room).some(z=>overlapsRect(boxOf(g), z))); g.destroy(); if(bad) return;
          const Zs=sitZone({ o, S }), seen=[];
          // the floor left behind the sofa, to its far side: the set centred in it scores highest
          const left=o.side==='T' ? { x:S.x, y:S.y, w:S.w, h:Zs.y-S.y } : o.side==='B' ? { x:S.x, y:Zs.y+Zs.h, w:S.w, h:S.y+S.h-Zs.y-Zs.h }
            : o.side==='L' ? { x:S.x, y:S.y, w:Zs.x-S.x, h:S.h } : { x:Zs.x+Zs.w, y:S.y, w:S.x+S.w-Zs.x-Zs.w, h:S.h };
          const off=d=>ft(Math.hypot(d.D.x+d.D.w/2-(left.x+left.w/2), d.D.y+d.D.h/2-(left.y+left.h/2)));
          (n ? dins.filter(d=>d.n===n && !overlapsRect(d.D, Zs)).map(d=>Object.assign({}, d, { score:d.score-off(d)*2 })).sort((p,q)=>q.score-p.score) : [null]).forEach(d=>{
            if(seen.length>=3 || (d && seen.some(t=>overlapArea(t.D, d.D)>0.6*d.D.w*d.D.h))) return; if(d) seen.push(d); else seen.push({ D:{ x:0, y:0, w:0, h:0 } });
            out.push({ score:(d ? d.score : 0) + o.score + Math.min(sqft, 250)/25 - walked(S)*0.15 + named(S, 'sitting') + behindSofa(o, d, S), d, S, V, row, sqft, o, trial:Object.assign({}, trial, { din:d ? d.D : null }) }); }); }); });
      return sitMemo[key]=out; };
    // the arrangement chosen for this space, while it still stands
    const host=hostOf(base.parts[0]), chosen=window.SCLayouts ? SCLayouts.choice(host) : null;
    if(chosen && chosen.sig) outer: for(const needTv of [true, false]) for(const [sofa, n] of ladder){
      const c=candsFor(sofa, n).find(c=>sigOf(c, sofa, n)===chosen.sig && (!needTv || c.o.tv)); if(c && stands(c)){ best=c; tier={ sofa, n }; break outer; } }
    // the TV first, on the longest wall it can have (PD, 26 Oct 2026: "We need to find the longest available wall. We should
    // figure out if that can be the wall unit, and then this sofa and everything else behind or around it"; the 2 BHK
    // 1,180's dining set took the living room's 13 ft wall and the TV a 7 ft stretch by the foyer). The space's walls with
    // no door, window or opening in them, one running on through two parts as one wall, longest first: on each, the ladder
    // is tried with the TV there before a shorter wall is, the dining set fitting round them or left out (a set left out is
    // laid after, where the floor left takes one: furnishRest, 7 Nov 2026)
    // The whole space as one shape (PD, 7 Nov 2026): every step is tried on it, the parts' names only leaning the score
    // (from the morning of 7 Nov to the evening each step was first tried keeping to them, a hard rule). A space with a part
    // named for dining tries every TV wall with a dining set before any without one (without that, Aston Park D1A took a
    // sitting with no set on its first wall)
    // a long room's TV on one of its short walls first (PD, 22 Nov 2026: "In the case of the rectangular living rooms, one of
    // the breadth sides should be the one where you put the TV as a first choice"; he chose, from every public home's living
    // space, the end away from the kitchen, the dining at the kitchen's end): a space that is one rectangle, or its living
    // part where it is an L, 1.6 times as long as it is wide or more, whose end wall has 2.3 m clear (the 2.1 m TV wall and
    // 100 mm each end); an end with less keeps the TV on the long wall, where the whole TV wall goes up (PD, same day)
    const breadthFirst=walls=>{
      const rs=parts.map(rectOf), bx={ x:Math.min(...rs.map(r=>r.x)), y:Math.min(...rs.map(r=>r.y)) }; bx.w=Math.max(...rs.map(r=>r.x+r.w))-bx.x; bx.h=Math.max(...rs.map(r=>r.y+r.h))-bx.y;
      const whole=rs.reduce((t,r)=>t+r.w*r.h, 0)>=0.93*bx.w*bx.h, lv=parts.filter(p=>['sit', 'both'].includes(roleOf(p))).map(rectOf);
      const longs=(whole ? [bx] : lv.length ? lv : rs.length===1 ? rs : []).filter(Q=>Math.max(Q.w, Q.h)>=1.6*Math.min(Q.w, Q.h));
      const need=2300/304.8*FT, k=K ? rectOf(K) : null, far=w=>{ if(!k) return 0; const m=(w.a+w.b)/2, p=H(w.side) ? { x:m, y:w.line } : { x:w.line, y:m}; return Math.hypot(p.x-(k.x+k.w/2), p.y-(k.y+k.h/2)); };
      const ends=walls.filter(w=>w.b-w.a>=need && longs.some(Q=>{ const tall=Q.h>Q.w; if(tall!==H(w.side)) return false;
        const edge=w.side==='T' ? Q.y : w.side==='B' ? Q.y+Q.h : w.side==='L' ? Q.x : Q.x+Q.w, lo=H(w.side) ? Q.x : Q.y, hi=lo+(H(w.side) ? Q.w : Q.h);
        return Math.abs(w.line-edge)<=3 && w.a>=lo-3 && w.b<=hi+3; })).sort((p, q)=>far(q)-far(p));
      return [...ends.map(w=>Object.assign({}, w, { end:true })), ...walls.filter(w=>!ends.includes(w))]; };
    const passes=roles.has('dine') ? [[false, false, true], [false, true, true], [false, false, null], [false, true, null]] : [[false, false, null], [false, true, null]];
    // every pass with a TV before any without one (the fix loop, 13 Dec 2026: the compact 2 BHK took a sofa with no TV in the
    // strict pass while the TV across, its sofa near an opening's mouth and every walkway kept, stood in the loose pass)
    for(const tvRound of [true, false]){ if(best) break;
    for(const [strict, loose, withSet] of passes){ if(best) break;
      relax=loose;
      const steps=withSet==null ? ladder : ladder.filter(([, n])=>withSet ? n>0 : n===0), ok=c=>!strict || inRole(c);
      // each TV wall's best step: the ladder tried with the TV there, the first step that stands
      const onWallBest=w=>{ for(const [k, [sofa, n]] of steps.entries()){ let fall=null, got=null;
        // under the standard the sitting-first places only, while there are any (the old candidates, the set scored by its
        // own place, stood it against the sofa's back: PD, 11 Nov 2026)
        const first=STD && n ? sitFirst(sofa, n, w) : [];
        let pool=first.length ? first : candsFor(sofa, n).filter(c=>onWall(c, w));
        // a small space: the sofa near the TV wherever it can be (a sofa further off only where none near stands)
        if(small){ const near=pool.filter(c=>c.o.front<=SMALL_LV.nearFt[SMALL_LV.nearFt.length-1]+0.01); if(near.length) pool=near; }
        // a small space: the sofa as near the TV as stands first (PD, 11 Nov 2026: "the sofa a little bit closer to the TV"),
        // the dining set then with the most floor behind it
        const order=small ? (p,q)=>(p.o.front-q.o.front) || (q.score-p.score) : (p,q)=>q.score-p.score;
        for(const c of pool.filter(ok).sort(order).slice(0, 8)){ const v=stands(c); if(v===2){ got=c; break; } if(v && !fall) fall=c; }
        got=got || fall; if(got) return { c:got, k, sofa, n }; } return null; };
      // a long room's short walls first (breadthFirst): the better of them, kept while it lays the sofa the long wall would
      // and a dining set at most one step smaller (a 4-seater for a 6-seater); else the longest wall that stands, as before
      if(tvRound){
      const ws=breadthFirst(tvWalls(parts)), ends=ws.filter(w=>w.end);
      let pick=null; for(const w of ends){ const r=onWallBest(w); if(r && (!pick || r.k<pick.k)) pick=r; }
      let other=null; for(const w of ws.filter(w=>!w.end).slice(0, 3)){ other=onWallBest(w); if(other) break; }
      const keepEnd=pick && (!other || (pick.sofa===other.sofa && pick.k<=other.k+1));
      const won=keepEnd ? pick : other || pick;
      if(won){ best=won.c; tier={ sofa:won.sofa, n:won.n }; }
      }
      // a sofa across from a TV wall in every step before any sofa without one (every living room keeps its TV unit, PD 21 Oct)
      if(!best) for(const needTv of [tvRound]){ if(best) break; for(const [sofa, n] of steps){
        const cands=candsFor(sofa, n);
        // the first that keeps every walkway at the aim, else the first that keeps the minimum
        let fall=null; best=null;
        for(const c of cands.filter(c=>ok(c) && (!needTv || c.o.tv)).sort((p,q)=>q.score-p.score).slice(0, 8)){ const v=stands(c); if(v===2){ best=c; break; } if(v && !fall) fall=c; }
        best=best || fall;
        if(best){ tier={ sofa, n }; break; }
      } }
    }
    }
    if(!best) return null;
    // the space's other arrangements that stand (js/room_layouts.js asks, laying each in turn): the step chosen and the
    // next, each sofa wall and dining place once
    openAlts=[{ sig:sigOf(best, tier.sofa, tier.n), name:altName(best, tier, K) }];
    if(window.SC_LAYOUT_SCAN){ const at=ladder.findIndex(([so,n])=>so===tier.sofa && n===tier.n), pool=[];
      ladder.slice(Math.max(0, at), at+2).forEach(([sofa, n])=>candsFor(sofa, n).filter(c=>c.o.tv).sort((p,q)=>q.score-p.score).slice(0, 12).forEach(c=>pool.push({ c, sofa, n })));
      // each sofa wall and way of standing first (the best of each), then other places for the dining set
      const way=x=>x.c.o.side+'|'+x.c.o.mode, place=x=>sigOf(x.c, x.sofa, x.n).split('|').slice(2).join('|');
      const ways=new Set([best.o.side+'|'+best.o.mode]), places=new Set([sigOf(best, tier.sofa, tier.n).split('|').slice(2).join('|')]);
      for(const pass of [0, 1]) for(const x of pool){ if(openAlts.length>=4) break;
        if(places.has(place(x)) || (pass===0 && ways.has(way(x)))) continue; if(!stands(x.c)) continue;
        ways.add(way(x)); places.add(place(x)); openAlts.push({ sig:sigOf(x.c, x.sofa, x.n), name:altName(x.c, { sofa:x.sofa, n:x.n }, K) }); } }
    const d=best.d, DN=d ? parts.slice().sort((a,b)=>overlapArea(rectOf(b), d.D)-overlapArea(rectOf(a), d.D))[0] : null;
    // the sofa the step chose, a 2-seater after it should it not stand clear when laid; the dining set no larger than the step's
    const row=Object.assign({}, best.row, { sofa:[tier.sofa, S2].filter((x,i,l)=>x && l.indexOf(x)===i) });
    return Object.assign(base, { room:best.V, DN, sit:best.S, din:d ? d.D : null, dinArea:d ? d.Z : null, dinMax:tier.n, sofaPlan:best.o, split:null, sqft:best.sqft, row, recipe:'zones', open:true, mouthOk:relax });
  }
  // no separate dining room: the end of the living nearer the kitchen (else the entrance) is the dining zone
  function splitLiving(LV){
    const R=rectOf(LV), horiz=R.w>=R.h, nb=neighborsAll(LV);
    const len=horiz?R.w:R.h, dLen=Math.min(Math.max(8.5*FT, len*0.42), len-7*FT);
    if(dLen<6*FT) return { sit:R, din:null };
    const n=nb.find(x=>x.rtype==='kitchen')||nb.find(x=>x.rtype==='vestibule');
    const mid=horiz?R.x+R.w/2:R.y+R.h/2;
    const dinAtEnd = n ? (horiz ? (n.side==='R' || (H(n.side) && (n.a+n.b)/2>mid)) : (n.side==='B' || (!H(n.side) && (n.a+n.b)/2>mid))) : false;
    const din = horiz ? { x:dinAtEnd?R.x+R.w-dLen:R.x, y:R.y, w:dLen, h:R.h } : { x:R.x, y:dinAtEnd?R.y+R.h-dLen:R.y, w:R.w, h:dLen };
    const sit = horiz ? { x:dinAtEnd?R.x:R.x+dLen, y:R.y, w:R.w-dLen, h:R.h } : { x:R.x, y:dinAtEnd?R.y:R.y+dLen, w:R.w, h:R.h-dLen };
    return { sit, din };
  }

  // keep-clear zones in front of doors: a swing door's sweep, and the walkway's minimum (2.5 ft) in front of a sliding
  // (balcony) door or an opening (PD, 21 Oct 2026: "In front of a sliding door, 2.5 ft kept there is okay. Because
  // walkways are also 2.5 ft"; it was 3 ft)
  function doorFronts(room){
    const R=rectOf(room), out=[];
    (room.openings||[]).forEach(o=>{ if(o.getAttr('openType')!=='door' || (isOpen(o) && !isPassage(o))) return;
      const s=o.getAttr('side'), c=o.getAttr('off'), w=o.getAttr('wpx'), d=o.getAttr('slide') || isPassage(o) ? (RULES.clear.minWalkway||2.5)*FT : w+8;
      out.push(Object.assign(H(s) ? { x:R.x+c-w/2, y: s==='T'?R.y:R.y+R.h-d, w, h:d } : { x: s==='L'?R.x:R.x+R.w-d, y:R.y+c-w/2, w:d, h:w }, { o, swing:!(o.getAttr('slide') || isPassage(o)) })); });
    return out;
  }
  // clear stretches (world coords along the wall) of a room side, inside the zone; windows allowed unless strict
  // the way in from the foyer, as js/rules_complete.js keeps it (1 m either side of the opening from the foyer, 1.2 m deep),
  // in world coordinates along `side`: the TV stretch stops short of it (21 Oct 2026: on Type B3 the TV unit took the
  // stretch up to the foyer's opening, the way-in rule moved it to the wall behind the sofa, and the TV stayed behind)
  function wayInSpans(room, side){
    const reach=1000/304.8*FT, depth=1200/304.8*FT, R=rectOf(room), bd=2*FT, out=[];
    const band=side==='T' ? { x:R.x, y:R.y, w:R.w, h:bd } : side==='B' ? { x:R.x, y:R.y+R.h-bd, w:R.w, h:bd } : side==='L' ? { x:R.x, y:R.y, w:bd, h:R.h } : { x:R.x+R.w-bd, y:R.y, w:bd, h:R.h };
    // the zone in front of an opening from the foyer on any wall: it reaches along the walls beside it too
    (room.openings||[]).forEach(o=>{ const sd=o.getAttr('side'), off=o.getAttr('off'), w=o.getAttr('wpx')||0, hz=H(sd);
      const bx=hz ? room.x()+off : sd==='L' ? room.x()-6 : room.x()+room.width()+6, by=!hz ? room.y()+off : sd==='T' ? room.y()-6 : room.y()+room.height()+6;
      const to=layer.find('.room').find(r=>r!==room && bx>=r.x() && bx<=r.x()+r.width() && by>=r.y() && by<=r.y()+r.height());
      if(!to || to.getAttr('rtype')!=='vestibule') return;
      const z=hz ? { x:room.x()+off-w/2-reach, y:sd==='T' ? room.y() : room.y()+room.height()-depth, w:w+2*reach, h:depth }
        : { x:sd==='L' ? room.x() : room.x()+room.width()-depth, y:room.y()+off-w/2-reach, w:depth, h:w+2*reach };
      if(overlapsRect(z, band)) out.push(H(side) ? [z.x, z.x+z.w] : [z.y, z.y+z.h]); });
    return out;
  }
  // spans less the stretches cut from them, the pieces over a foot long kept
  const lessSpans=(spans, cuts)=>spans.flatMap(sp=>cuts.reduce((parts, [a,b])=>parts.flatMap(([u,v])=>b<=u || a>=v ? [[u,v]] : [[u, Math.min(v,a)], [Math.max(u,b), v]].filter(([x,y])=>y-x>FT)), [sp]));
  // (exactSwing: a swing door on another wall cuts the stretch only where its quarter circle reaches the band, not the
  // square in front of it: the sofa's spans, 22 Oct 2026, where the compact 2 BHK's utility door's square left a 2-seater
  // 0.2 ft short beside the way in)
  function clearSpans(room, side, zone, strict, exactSwing){
    const start=H(side)?room.x():room.y(), L=H(side)?room.width():room.height(), inset=WALL_PX+2, m=6, R=rectOf(room), bd=3*FT;
    const band = side==='T' ? {x:R.x,y:R.y,w:R.w,h:bd} : side==='B' ? {x:R.x,y:R.y+R.h-bd,w:R.w,h:bd} : side==='L' ? {x:R.x,y:R.y,w:bd,h:R.h} : {x:R.x+R.w-bd,y:R.y,w:bd,h:R.h};
    const swept=f=>{ const X={ x:Math.max(f.x, band.x), y:Math.max(f.y, band.y) }; X.w=Math.min(f.x+f.w, band.x+band.w)-X.x; X.h=Math.min(f.y+f.h, band.y+band.h)-X.y;
      const out=[], st=0.25*FT, a0=H(side) ? X.x : X.y, a1=a0+(H(side) ? X.w : X.h);
      for(let a=a0; a<a1; a+=st){ const sl=H(side) ? { x:a, y:X.y, w:Math.min(st, a1-a), h:X.h } : { x:X.x, y:a, w:X.w, h:Math.min(st, a1-a) };
        if(inSwing(sl, room, f.o)){ const last=out[out.length-1]; if(last && Math.abs(last[1]-(a-start))<1) last[1]=a+sl[H(side) ? 'w' : 'h']-start; else out.push([a-start, a+sl[H(side) ? 'w' : 'h']-start]); } }
      return out; };
    const fronts=doorFronts(room).filter(f=>overlapsRect(f, band)).flatMap(f=>exactSwing && f.swing ? swept(f) : [H(side) ? [f.x-start, f.x+f.w-start] : [f.y-start, f.y+f.h-start]]);
    const occ=openingSpans(room, side, strict?null:{ignoreWindows:true}).concat(fronts)
      .map(([a,b])=>[start+a-m, start+b+m]).sort((p,q)=>p[0]-q[0]);
    let lo=start+inset, hi=start+L-inset;
    if(zone){ lo=Math.max(lo, H(side)?zone.x:zone.y); hi=Math.min(hi, H(side)?zone.x+zone.w:zone.y+zone.h); }
    const out=[]; let cur=lo;
    occ.forEach(([a,b])=>{ if(a>cur) out.push([cur, Math.min(a,hi)]); cur=Math.max(cur,b); });
    if(cur<hi) out.push([cur, hi]);
    return out.filter(([a,b])=>b-a>FT);
  }
  // is this side of the zone a side of the room (not the line where a split zone ends)?
  function zoneWall(room, zone, side){
    const R=rectOf(room), e=3;
    if(side==='T') return Math.abs(zone.y-R.y)<=e;
    if(side==='B') return Math.abs(zone.y+zone.h-(R.y+R.h))<=e;
    if(side==='L') return Math.abs(zone.x-R.x)<=e;
    return Math.abs(zone.x+zone.w-(R.x+R.w))<=e;
  }
  // a side open to the next space: an open edge, or an opening across most of the wall
  const openSide = (room, side) => (room.openings||[]).some(o=>isOpen(o) && o.getAttr('side')===side && (!isPassage(o) || o.getAttr('wpx')>=0.8*(H(side)?room.width():room.height())));
  // re-centre a placed piece along the wall axis using its true (rotated) footprint
  function alignAlong(g, side, along){ const b=g.getClientRect({relativeTo:layer}); if(H(side)) g.x(g.x()+(along-(b.x+b.width/2))); else g.y(g.y()+(along-(b.y+b.height/2))); }
  // a piece against a wall, flush, centred at world coord `along`, rotated `rot`
  function placeOnWall(id, room, side, along, rot, mountFt){
    const s=sku(id); if(!s) return null;
    const inset=WALL_HALF+2, R=rectOf(room), dpx=Math.max(s.d,0.3)*FT;
    const x = H(side) ? along : (side==='L' ? R.x+inset+dpx/2 : R.x+R.w-inset-dpx/2);
    const y = H(side) ? (side==='T' ? R.y+inset+dpx/2 : R.y+R.h-inset-dpx/2) : along;
    const g=placeSkuAt(id, x, y, rot, mountFt); if(!g) return null;
    const bb=g.getClientRect({relativeTo:layer});
    if(side==='T') g.y(g.y()+(R.y+inset-bb.y)); else if(side==='B') g.y(g.y()+(R.y+R.h-inset-(bb.y+bb.height)));
    else if(side==='L') g.x(g.x()+(R.x+inset-bb.x)); else g.x(g.x()+(R.x+R.w-inset-(bb.x+bb.width)));
    alignAlong(g, side, along);
    return g;
  }
  const footW = (id, rot) => { const s=sku(id); return ((rot%180)?s.d:s.w)*FT; };
  const footD = (id, rot) => { const s=sku(id); return ((rot%180)?s.w:s.d)*FT; };

  // ---------------- walkways while placing ----------------
  // how wide the best path from the main door to each place is: 3 (the aim), 2 (the minimum), 1 (tight), 0 (blocked)
  function walkLevels(sp){ const g=circulation(sp.rooms, sp.wayIn); if(!g.start) return null; const C=RULES.clear;
    const lv=[[C.walkway,3],[C.minWalkway,2],[C.tight,1]].map(([w,v])=>[g.reach(g.start, w), v]), by={};
    g.targets.forEach(x=>{ by[x.to]=Math.max(by[x.to]||0, (lv.find(([seen])=>g.at(seen,x))||[0,0])[1]); }); return by; }
  // a piece may not take any path that had the minimum below it, nor make one already under it narrower still, nor narrow
  // the way in from the main door below the aim (PD, 22 Oct 2026: "the main door is fully left open"; 22 Oct 2026: on Type
  // B3 a side table had left the way to the bedrooms tight, and a plant and a display then shut it)
  const WAY_IN = 'the way in';
  const narrows = (before, sp) => { if(!before) return false; const after=walkLevels(sp)||{};
    return Object.keys(before).some(k=>(before[k]>=2 && (after[k]||0)<2) || (before[k]<2 && (after[k]||0)<before[k]) || (k===WAY_IN && before[k]>=3 && (after[k]||0)<3)); };
  // in front of the main door: the door's width and half a foot either side, 4 ft into the room (PD, 22 Oct 2026: "a proper
  // amount of space around it without blocking anything"); the shoe rack beside it, clear of its swing, is the foyer's own
  const atDoor = (g, sp) => { if(!g || !sp) return false; const b=boxOf(g); return !!(sp.landing && overlapsRect(b, sp.landing)) || (sp.wayZones||[]).some(z=>overlapsRect(b, z)); };
  // keep a just-placed piece only if it leaves every path at least the minimum and the main door clear
  // the nearest a sofa's front comes to a TV unit's front: nearer in a small living space (PD, 13 Dec 2026)
  const unitMin = sp => (sp && sp.smallLv) ? (RULES.tv.unitMinSmallFt!=null ? RULES.tv.unitMinSmallFt : RULES.tv.minFt) : RULES.tv.unitMinFt;
  const atMouth = (g, sp) => { if(!g || !sp) return false; const b=boxOf(g); return (sp.mouthZones||[]).some(z=>overlapsRect(b, z)); };
  // (and off the floor in front of every door of the sitting area, a balcony's sliding doors among them: PD, 21 Oct 2026, "In
  // front of a sliding door, 2.5 ft kept there is okay"; 26 Oct 2026, a lounge chair stood in front of one on the 2 BHK 1,180)
  const keepIfClear = (g, before, sp, besideDoor) => { if(!g) return null;
    if((!besideDoor && (atDoor(g, sp) || atMouth(g, sp) || doorFronts(sp.room).some(z=>overlapsRect(boxOf(g), z)))) || narrows(before, sp)){ g.destroy(); return null; } return g; };

  // ---------------- the sitting zone ----------------
  // the TV a wall can take with the sofa front `distFt` from that wall: a TV unit (never in a compact home or an
  // XS zone) when the unit's front is at least tv.unitMinFt away, else a wall-mounted TV from tv.minFt
  function tvChoice(sp, distFt){
    // a TV unit in every living room, compact homes and XS zones too (PD, 21 Oct 2026: "Must keep a TV unit and a wall
    // panel behind the TV in all cases"): on the floor where the view allows, else wall-hung under a wall TV (furnishSitting)
    const unit = hlPick('tvBase');
    if(unit){ const view=distFt-MODULES[unit].depthFt; if(view>=unitMin(sp) && view<=RULES.tv.maxFt) return { unit, view, id: view>=RULES.tv.bigFromFt?'tv':'hlf_tv_43' }; }
    if(sp.row.tv && distFt>=RULES.tv.minFt && distFt<=RULES.tv.maxFt) return { unit:null, view:distFt, id: distFt>=RULES.tv.bigFromFt?'tv':'hlf_tv_43' };
    return null;
  }
  // every way the sofa can go: against a wall ('wall'), or floating with its back to an open side or the
  // dining zone ('float', only worth it when it then faces a TV wall); each scored
  // the widths of the TV walls the home's theme lays (its brief's signals.theme), widest first; none without a theme
  const themeTvWalls = () => { const c=(typeof currentCustomer!=='undefined' && currentCustomer) || {}, s=c.signals||{};
    if(!s.theme || !window.SCLivingThemes || !SCLivingThemes.tvWallWidths) return [];
    try{ return SCLivingThemes.tvWallWidths(s.theme).slice(0, 3); }catch(e){ return []; } };
  function sittingOptions(sp){
    const room=sp.room, Z=sp.sit, row=sp.row, out=[], inset=WALL_HALF+2;
    row.sofa.filter(sku).forEach((id,rank)=>{
      const s=sku(id), sw=s.w*FT, sd=s.d*FT, need=Math.max(RULES.sofaMinWallFt[id]||s.w+0.6, s.w+0.4)*FT;
      ['T','B','L','R'].forEach(side=>{
        const O=oppSide(side), depth=H(side)?Z.h:Z.w, facesOpen=!zoneWall(room,Z,O) || openSide(room,O);
        let onIt=false;
        if(zoneWall(room,Z,side)) clearSpans(room, side, Z, false, true).forEach(([a,b])=>{
          if(b-a<need) return;
          const front=ft(depth-sd-inset);
          if(front < (facesOpen?1.5:RULES.clear.walkway)) return;
          const op=option(sp, { id, rank, side, mode:'wall', range:[a+sw/2+0.2*FT, b-sw/2-0.2*FT], span:[a,b], front, facesOpen }); if(op) onIt=true;
          out.push(op);
        });
        // standing free with its back to an open side, at most 11 ft from the TV wall across: a deeper floor is left behind it
        // (it stood at the far edge, too far for the TV, so the TV went elsewhere). Where the wall behind can't take it (a
        // door or an opening in it) it stands free too, a walkway behind it, the room deep enough (PD, 26 Oct 2026: the TV on
        // the longest wall, "and then this sofa and everything else behind or around it"; the 2 BHK 1,180's living room
        // had its TV on 7 ft of wall by the foyer, its 13 ft wall taken by the dining set)
        const lo=(H(side)?Z.x:Z.y)+sw/2+0.5*FT, hi=(H(side)?Z.x+Z.w:Z.y+Z.h)-sw/2-0.5*FT, freeBack=!zoneWall(room,Z,side) || openSide(room,side);
        if(hi>=lo && (freeBack || !onIt)){
          const avail=ft(depth-sd)-0.3, top=Math.min(freeBack ? avail : avail-RULES.clear.walkway, 11);
          // the standard practice (PD, 9 Nov 2026): the sofa anywhere 5 to 11 ft from the TV wall, a place a foot apart, so the
          // floor it leaves behind can take the dining set (sp.fronts: planOpen's sitting first); else as far as it goes
          (sp.fronts ? sp.fronts.filter(f=>f<=top+0.01) : [top]).forEach(front=>{ const back=Math.max(0, avail-front);
            if(freeBack || front>=unitMin(sp)) out.push(option(sp, { id, rank, side, mode:'float', back, range:[lo,hi], front, facesOpen:false, needsTv:true })); });
        }
      });
    });
    return out.filter(Boolean).sort((p,q)=>q.score-p.score);
  }
  function option(sp, o){
    const room=sp.room, Z=sp.sit, O=oppSide(o.side), [cLo,cHi]=o.range;
    if(cHi<cLo) return null;
    o.center=(cLo+cHi)/2; o.tv=null;
    const t=tvChoice(sp, o.front-0.2);
    const spans=(zoneWall(room,Z,O)) ? clearSpans(room, O, Z, true) : [];
    if(t && spans.length){
      // the TV goes on the longest stretch of the wall across from the sofa that takes it, and the sofa centres on it
      // (PD, 21 Oct 2026: the TV sat on the short stretch nearest the sofa, on a 900 mm base unit, with a longer stretch
      // free). A TV unit wants a stretch that takes the narrowest console and 100 mm each end; where none does, the TV
      // goes on the wall (and the sitting zone lays a wall-hung unit under it)
      const P=window.HL_PLAN||{}, conMm=window.HL_TV_CONSOLE_MIN ? HL_TV_CONSOLE_MIN(!!P.hangingTv) : 0;
      const wallTv=o.front-0.2>=RULES.tv.minFt && o.front-0.2<=RULES.tv.maxFt ? { unit:null, floating:true, view:o.front-0.2, id:t.id } : null;   // a wall-hung unit under it
      // the home's theme lays a TV wall later (js/living_themes.js tvWall): planned for here, its widest first, so the sofa
      // stands across from the TV wall the home gets (PD, 16 Nov 2026, Eaton Park A2a: planned for the narrowest console, the
      // sofa stood at the end of the stretch and the theme's 1.8 m TV wall went beside the dining table instead)
      const themed=t.unit ? themeTvWalls().map(mm=>Object.assign({}, t, { wallMm:mm })) : [];
      for(const cand of [...themed, t, t.unit && wallTv].filter(Boolean)){
        const tw=cand.wallMm ? (cand.wallMm+200)/304.8*FT : cand.unit ? Math.max(MODULES[cand.unit].wFt*FT, conMm ? (conMm+200)/304.8*FT : 0) : sku(cand.id).w*FT, tol=Math.max(0, (sku(o.id).w*FT-tw)/2)+0.75*FT;   // the TV within the sofa's width (give or take 9 in)
        let best=null;
        spans.forEach(([p,q])=>{ const tvLo=p+tw/2, tvHi=q-tw/2; if(tvHi<tvLo) return;
          const lo=Math.max(cLo, tvLo-tol), hi=Math.min(cHi, tvHi+tol); if(hi<lo) return;
          // the sofa and its centre table on the TV's line, the TV as near the middle as its stretch lets it: a TV pushed
          // towards a corner takes the sitting with it, the walkway left on the other side (PD, 22 Nov 2026, Eaton Park A2a:
          // the TV wall by the balcony corner, the sofa and table left in the room's middle; no walkway is needed along the
          // balcony's sliding door)
          const tc0=Math.max(tvLo, Math.min(tvHi, o.center)), c=Math.max(lo, Math.min(hi, tc0)), tc=Math.max(tvLo, Math.min(tvHi, c)), d=Math.abs(tc-c)*2+Math.abs(c-o.center)*0.25-(q-p)*2;   // the longest stretch first
          if(!best || d<best.d) best={ c, tc, d, span:[p,q] }; });
        if(best){ o.tv=Object.assign({ span:best.span, center:best.tc }, cand); o.center=best.c; break; }
      }
    }
    if(o.needsTv && !o.tv) return null;
    const hasWin=(room.openings||[]).some(x=>x.getAttr('side')===o.side && x.getAttr('openType')==='window');
    // a longer TV stretch, and the TV on one of the room's long walls, score higher (PD, 21 Oct 2026: "why can't we place
    // the TV on the longer wall ... and then put the sofa against it?")
    const tvLen=o.tv ? (o.tv.span[1]-o.tv.span[0])/FT : 0, longWall=o.tv && (H(O) ? room.width() : room.height())>=Math.max(room.width(), room.height())-FT;
    o.score = (o.tv ? (o.tv.unit?8:5) : 0) + (o.tv && o.tv.wallMm ? 6 : 0) +   // a compact home keeps its TV too (21 Oct 2026); the theme's TV wall across (16 Nov 2026)
      (sp.row.sofa.length-o.rank)*6 + (o.facesOpen?2:0) + (o.mode==='wall'?2:0) + (hasWin?0:1) + Math.min(o.front,12)*0.1
      + Math.min(tvLen, 12)*0.6 + (longWall ? 4 : 0);   // the TV on the room's longest wall where it can (PD, 21 Oct 2026: "the longest wall available in the living room, preferably")
    return o;
  }
  function placeSofa(sp, o){
    const room=sp.room, Z=sp.sit, s=sku(o.id), side=o.side, rot=FACE[oppSide(side)], [nx,ny]=NORMAL[side];
    const st = sp.row.table==='side' && o.mode==='wall' && sku('hlf_side_table');
    if(st && !o.tv && !o.grouped){                                                       // XS: sofa and side table as one group, the table at the end nearer a solid corner
      const ends = H(side) ? ['L','R'] : ['T','B'], solid=e=>zoneWall(room,Z,e) && !openSide(room,e);
      o.tableAtLo = solid(ends[0]) && !solid(ends[1]);
      const gw=(s.w+0.15+st.w)*FT, mid=(o.span[0]+o.span[1])/2;
      o.center = o.tableAtLo ? mid+gw/2-s.w*FT/2 : mid-gw/2+s.w*FT/2; o.grouped=true;
    }
    if(o.mode==='wall') return placeOnWall(o.id, room, side, o.center, rot);
    const k=(0.3+(o.back||0))*FT;                                                          // a walkway behind it where it stands free of a wall
    const edge=side==='T'?Z.y:side==='B'?Z.y+Z.h:side==='L'?Z.x:Z.x+Z.w, off=s.d/2*FT+k;
    const g=placeSkuAt(o.id, H(side)?o.center:edge+nx*off, H(side)?edge+ny*off:o.center, rot); if(!g) return null;
    alignAlong(g, side, o.center); const b=g.getClientRect({relativeTo:layer});           // back exactly at the zone edge (or the walkway's)
    if(side==='T') g.y(g.y()+(edge+k-b.y)); else if(side==='B') g.y(g.y()+(edge-k-(b.y+b.height)));
    else if(side==='L') g.x(g.x()+(edge+k-b.x)); else g.x(g.x()+(edge-k-(b.x+b.width)));
    return g;
  }
  // in the sitting area: in its room, or, for a stretch of an open space, standing in that stretch
  const inSit = (n, sp) => { const R=sp.room; if(roomOf(n)===R) return true; if(!R._virtual) return false;
    const b=boxOf(n), cx=b.x+b.w/2, cy=b.y+b.h/2; return cx>=R.x() && cx<=R.x()+R.width() && cy>=R.y() && cy<=R.y()+R.height(); };
  // the TV's panel goes in the room whose wall it is on (in an open space, the part that wall belongs to)
  const panelLay = (room, side, at, maxMm, tvMm) => { if(!window.HL_TV_PANEL_LAY) return null; let R=room;
    if(room._virtual){ const P=room.wallAt(side, at); if(P) R=P; }
    return HL_TV_PANEL_LAY(R, side, at-(H(side)?R.x():R.y()), maxMm, tvMm); };
  // the ways one sofa option can stand: where it was scored, and (with no TV across to centre on) slid along its stretch;
  // a slid one stands where it is slid, its side table (XS) at its end only where that leaves the way clear (22 Oct 2026:
  // the XS pair was centred on the stretch again, so on the compact 2 BHK every slide landed in the way in)
  const along = o => { if(o.tv || !o.range) return [o]; const [a,b]=o.range; return [o.center, (a+b)/2, a+(b-a)*0.25, a+(b-a)*0.75, a, b].filter((c,i,l)=>l.indexOf(c)===i).map((c,i)=>Object.assign({}, o, { center:c }, i ? { grouped:true } : {})); };
  function furnishSitting(sp, KO){
    const room=sp.room, Z=sp.sit, row=sp.row, opts=(sp.sofaPlan ? [sp.sofaPlan] : []).concat(sittingOptions(sp)), base=walkLevels(sp);
    if(!opts.length){ note('Sitting area: no wall takes a sofa with walking room in front; add seating by hand.'); return null; }
    let o=null, sofa=null;
    for(const cand of opts.flatMap(along)){                                              // the best-scored way that keeps every walkway
      const g=placeSofa(sp, cand); if(!g) continue;
      if(!atDoor(g, sp) && (!atMouth(g, sp) || (sp.mouthOk && sp.sofaPlan && cand.id===sp.sofaPlan.id && cand.side===sp.sofaPlan.side && cand.mode===sp.sofaPlan.mode && cand.center===sp.sofaPlan.center)) && !narrows(base, sp)){ o=cand; sofa=g; break; }
      g.destroy();
    }
    // a room open on most sides (Eden Park's B2, its living and dining open to the foyer and the kitchen, 7 Nov 2026): the
    // sofa may stand at the mouth of an opening into a passage, kitchen or utility, where every walkway and the main door's
    // floor stay clear, before the room is left with no sofa
    if(!o) for(const cand of opts.flatMap(along)){ const g=placeSofa(sp, cand); if(!g) continue;
      if(!atDoor(g, sp) && !narrows(base, sp)){ o=cand; sofa=g; note('Sitting area: the sofa stands at an opening of the room, every walkway kept.'); break; }
      g.destroy(); }
    // never in the way (PD, 22 Oct 2026): no place keeps the walkways and the main door clear, so no sofa, and a note
    if(!o){ note('Sitting area: no place for a sofa keeps the walkways and the main door clear; add seating by hand.'); return null; }
    if(!sofa) return null;
    const s=sku(o.id), side=o.side, O=oppSide(side), [nx,ny]=NORMAL[side];
    const st = row.table==='side' && o.mode==='wall' && sku('hlf_side_table'), tableAtLo=!!o.tableAtLo;
    const sb=sofa.getClientRect({relativeTo:layer}), sc={ x:sb.x+sb.width/2, y:sb.y+sb.height/2 }, half=(H(side)?sb.height:sb.width)/2;
    const placed={ sofa };
    // the TV across from the sofa: units on the floor with the TV at the back of their top, or on the wall
    if(o.tv){
      const t=o.tv, startO=H(O)?room.x():room.y();
      // a console made to the TV wall (HL_TV_CONSOLE, js/hl_reveal.js: wall-hung when the brief asks for it), else the
      // base units, a pair when the wall takes two
      // with no floor console for this stretch, a wall-hung one made to it (PD, 21 Oct 2026: not a kitchen base unit)
      const P=window.HL_PLAN||{}, spanMm=ft(t.span[1]-t.span[0])*304.8-200, con0=window.HL_TV_CONSOLE && HL_TV_CONSOLE(spanMm, !!P.hangingTv);
      // a TV on the wall gets a wall-hung unit under it too (PD, 21 Oct 2026: a TV unit in all cases)
      const con=window.HL_TV_CONSOLE && (t.unit ? con0 || (!P.hangingTv && HL_TV_CONSOLE(spanMm, true)) : HL_TV_CONSOLE(spanMm, true)), hung=!!(P.hangingTv || (con && con!==con0));
      // a floor console keeps out of the way in from the foyer: along the stretch clear of it, still facing the sofa, else
      // a wall-hung unit, which keeps the floor clear (21 Oct 2026: on Type B3 the way-in rule moved the console to the wall
      // behind the sofa and the TV stayed on its wall alone)
      const conHalf=con ? con.mm/304.8*FT/2 : 0, cut=con ? wayInSpans(room, O) : [];
      const seatIn=(c, half)=>lessSpans([t.span], cut).filter(([a,b])=>b-a>=2*half).map(([a,b])=>Math.max(a+half, Math.min(b-half, t.center))).sort((p,q)=>Math.abs(p-t.center)-Math.abs(q-t.center))[0];
      let seat=con && seatIn(con, conHalf), inWay=!!(con && cut.length && (seat==null || Math.abs(seat-t.center)>1.5*FT)), use=con;
      if(inWay && window.HL_TV_CONSOLE){ const h=HL_TV_CONSOLE(spanMm, true); if(h){ use=h; seat=Math.max(t.span[0]+h.mm/304.8*FT/2, Math.min(t.span[1]-h.mm/304.8*FT/2, t.center)); } }
      let conG=use && asCustomer(placeModAt(use.id, room, O, seat-startO));
      // a floor unit that narrows a walkway or stands at the main door gives way to a wall-hung one (PD, 22 Oct 2026)
      if(conG && !inWay && window.HL_TV_CONSOLE && (atDoor(conG, sp) || atMouth(conG, sp) || narrows(base, sp))){ const h=HL_TV_CONSOLE(spanMm, true);
        if(h && h.id!==use.id){ conG.destroy(); use=h; seat=Math.max(t.span[0]+h.mm/304.8*FT/2, Math.min(t.span[1]-h.mm/304.8*FT/2, t.center)); conG=asCustomer(placeModAt(use.id, room, O, seat-startO)); inWay=true; } }
      // a console, wall-hung too, that still narrows the way in from the main door (or a walkway) is made shorter, or moved
      // along its stretch, till it keeps it (22 Oct 2026: on Type B3 a wall-hung console under the window ended a foot from
      // the opening from the foyer, 2.8 ft from the shoe rack)
      if(conG && window.HL_TV_CONSOLE && narrows(base, sp)){
        const min=(window.HL_TV_CONSOLE_MIN && HL_TV_CONSOLE_MIN(true)) || 0, lay=(h, at)=>{ const g=asCustomer(placeModAt(h.id, room, O, at-startO)); if(!g) return null;
          const w=h.mm/304.8*FT; if(Math.abs(w-MODULES[h.id].wFt*FT)>1){ g.setAttr('wft', w/FT); g.offsetX(w/2); redrawModule(g); repriceModule(g); } return g; };
        let fit=null;
        for(let mm=use.mm; !fit && mm>=min-0.5; mm-=150){ const h=HL_TV_CONSOLE(mm, true); if(!h) break; const half=h.mm/304.8*FT/2;
          const seats=[Math.max(t.span[0]+half, Math.min(t.span[1]-half, t.center)), t.span[0]+half, t.span[1]-half].filter((c,i,l)=>t.span[1]-t.span[0]>=2*half-1 && l.indexOf(c)===i);
          for(const at of seats){ const g=lay(h, at); if(!g) continue; conG.setAttr('_walkSkip', true); const bad=narrows(base, sp); conG.setAttr('_walkSkip', false); if(!bad){ fit={ g, h, at }; break; } g.destroy(); } }
        if(fit){ conG.destroy(); conG=fit.g; use=fit.h; seat=fit.at; inWay=true; note(`Sitting area: the TV unit made ${use.mm} mm and wall-hung, so the way in from the main door keeps its ${RULES.clear.walkway} ft.`); }
      }
      if(inWay && conG) note('Sitting area: the TV unit is wall-hung, so the floor of the way in from the foyer stays clear.');
      if(conG){
        const w=use.mm/304.8*FT, wallHung=hung || use!==con;
        if(Math.abs(w-MODULES[use.id].wFt*FT)>1){ conG.setAttr('wft', w/FT); conG.offsetX(w/2); redrawModule(conG); repriceModule(conG); }
        const r=conG.rotation()*Math.PI/180, fx=-Math.sin(r), fy=Math.cos(r), back=(MODULES[use.id].depthFt/2-0.3)*FT;
        placed.tv=placeSkuAt(t.id, conG.x()-fx*back, conG.y()-fy*back, FACE[side], use.seatFt);
        room._hlTvUnits=[conG];                                                         // the styling props go on it
        // and the TV panel behind the TV, every budget (js/hl_reveal.js HL_TV_PANEL_FOR), as wide as the unit at most
        const pg=panelLay(room, O, seat, use.mm, ((sku(t.id)||{}).w||3.6)*304.8); if(pg) asCustomer(pg);
        note(`Sitting area: the TV on ${MODULES[use.id].hl.code}, made ${use.mm} mm to the TV wall${wallHung ? ', wall-hung' : ''}${wallHung && !P.hangingTv && !inWay ? ' (the stretch is short for a floor console)' : ''}${pg ? `, ${MODULES[pg.getAttr('modType')].hl.code} behind the TV` : ''}.`);
      }
      else if(t.unit){
        const w=MODULES[t.unit].wFt*FT, pc=Math.max(t.span[0]+w, Math.min(t.span[1]-w, t.center)), pair = t.span[1]-t.span[0]>=2*w && Math.abs(pc-o.center)<=Math.max(0,(s.w*FT-2*w)/2)+1;
        const units=(pair ? [pc-w/2, pc+w/2] : [t.center]).map(c=>asCustomer(placeModAt(t.unit, room, O, c-startO))).filter(Boolean);
        const pg=panelLay(room, O, pair?pc:t.center, (pair ? 2*w : w)/FT*304.8, 0); if(pg) asCustomer(pg);   // every budget (21 Oct 2026)
        if(units.length){
          const r=units[0].rotation()*Math.PI/180, fx=-Math.sin(r), fy=Math.cos(r), back=(MODULES[t.unit].depthFt/2-0.3)*FT;
          const ux=units.reduce((a,g)=>a+g.x(),0)/units.length-fx*back, uy=units.reduce((a,g)=>a+g.y(),0)/units.length-fy*back;
          placed.tv=placeSkuAt(t.id, ux, uy, FACE[side], MODULES[t.unit].heightFt);
          room._hlTvUnits=units;                                                       // the styling props go on these
        }
      } else placed.tv=placeOnWall(t.id, room, O, t.center, FACE[side], 3.0);
    }
    // table: a side table at the sofa's end (XS), else a coffee table in front when it leaves walking room
    if(st && !o.tv){
      // at the end planned, else the other end: never past a wall (the fix loop, 13 Dec 2026: on the compact 2 BHK the
      // sofa and its table, 8 ft as a group, stood on a 6.7 ft stretch and the table went through the Living's wall)
      const inRooms=b=>{ const R=layer.find('.room').map(rectOf); return [[b.x+3,b.y+3],[b.x+b.w-3,b.y+3],[b.x+3,b.y+b.h-3],[b.x+b.w-3,b.y+b.h-3]].every(([x,y])=>R.some(r=>x>=r.x && x<=r.x+r.w && y>=r.y && y<=r.y+r.h)); };
      for(const lo of [tableAtLo, !tableAtLo]){
        const along = lo ? o.center-s.w*FT/2-(0.15+st.w/2)*FT : o.center+s.w*FT/2+(0.15+st.w/2)*FT;
        const g=placeSkuAt('hlf_side_table', H(side)?along:sc.x, H(side)?sc.y:along, 0); if(!g) break;
        const tb=g.getClientRect({relativeTo:layer});
        if(H(side)) g.y(g.y()+(sc.y-(tb.y+tb.height/2))-ny*(half-tb.height/2-0.1*FT)); else g.x(g.x()+(sc.x-(tb.x+tb.width/2))-nx*(half-tb.width/2-0.1*FT));
        if(!inRooms(boxOf(g))){ g.destroy(); continue; }
        placed.table=keepIfClear(g, base, sp); if(placed.table) break;                   // only where it keeps every walkway (22 Oct 2026)
      }
    } else if(row.table!=='side' || o.tv){
      const gap=RULES.clear.sofaToTable*FT, tvDepth = o.tv ? (o.tv.unit ? MODULES[o.tv.unit].depthFt*FT : 0.2*FT) : 0;
      const needAfter=(o.tv ? RULES.clear.inFrontOfTv : (o.facesOpen ? 1.5 : RULES.clear.walkway))*FT;
      for(const tableId of (o.id==='hlf_sofa_2s' ? ['hlf_coffee_small'] : ['coffeeRound','hlf_coffee_small'])){
        const t=sku(tableId); if(!t) continue; const td=Math.min(t.w,t.d)*FT;
        if(o.front*FT - gap - td - tvDepth >= needAfter){ const off=half+gap+td/2; placed.table=keepIfClear(placeSkuAt(tableId, sc.x+nx*off, sc.y+ny*off, (t.w>=t.d)===H(side) ? 0 : 90), base, sp); if(placed.table) break; }
      }
      if(!placed.table && sku('hlf_side_table')){                                     // no room in front: a side table at an end instead
        const tw=sku('hlf_side_table').w*FT;
        for(const k of [1,-1]){ const along=o.center+k*(s.w*FT/2+0.15*FT+tw/2), B=KO.concat(layer.find('.modular').filter(x=>inSit(x, sp)).map(boxOf));
          const g=placeSkuAt('hlf_side_table', H(side)?along:sc.x, H(side)?sc.y:along, 0); if(!g) break;
          if(inside(boxOf(g), Z, -3) && !B.some(r=>overlapsRect(boxOf(g),r)) && keepIfClear(g, base, sp)){ placed.table=g; placed.sideOnly=true; break; } if(g.getLayer()) g.destroy(); }
      }
      if(!placed.table) note('Sitting area: no room for a coffee or side table beside the sofa.');
    }
    // rug under the group; a lounge chair beside the table; a plant in a free corner
    if(row.rug && placed.table && !placed.sideOnly){
      const tb=placed.table.getClientRect({relativeTo:layer}), cx=(sc.x+tb.x+tb.width/2)/2, cy=(sc.y+tb.y+tb.height/2)/2;
      const along=Math.min(ft(H(side)?Z.w:Z.h)-1, s.w+1.2), across=Math.min(o.front+s.d*0.5, s.d*0.6+RULES.clear.sofaToTable+ft(Math.min(tb.width,tb.height))+1);
      addRugIn(room, (cx-room.x())/room.width(), (cy-room.y())/room.height(), H(side)?along:across, H(side)?across:along, '#b9c2cc');
    }
    const blockers=()=>KO.concat(layer.find('.sku').filter(x=>!x.getAttr('prop') && inSit(x, sp)).map(boxOf), layer.find('.modular').filter(x=>inSit(x, sp)).map(boxOf));
    if(row.chair && placed.table && !placed.sideOnly && sku('accentChair')){
      const tb=placed.table.getClientRect({relativeTo:layer}), ex=H(side)?[1,0]:[0,1], c={ x:tb.x+tb.width/2, y:tb.y+tb.height/2 };
      for(const k of [1,-1]){
        const B=blockers(), off=(s.w/2+0.9)*FT, g=placeSkuAt('accentChair', c.x+ex[0]*k*off, c.y+ex[1]*k*off, FACE[H(side) ? (k>0?'L':'R') : (k>0?'T':'B')]);
        if(!g) break; const b=boxOf(g);
        if(inside(b, Z, -3) && !B.some(r=>overlapsRect(b,r)) && keepIfClear(g, base, sp)){ placed.chair=g; break; }
        if(g.getLayer()) g.destroy();
      }
    }
    if(row.plant){ const B=blockers(); for(const [fx,fy] of [[0.92,0.1],[0.08,0.1],[0.92,0.9],[0.08,0.9]]){
      const g=placeSkuAt('plantTall', Z.x+Z.w*fx, Z.y+Z.h*fy, 0); if(!g) break; const b=boxOf(g);
      if(inside(b, Z, -3) && !B.some(r=>overlapsRect(b,r)) && keepIfClear(g, base, sp)) break; if(g.getLayer()) g.destroy(); } }
    // the decisions, in plain words
    const piece = o.id==='hlf_sofa_2s' ? '2-seater sofa' : '3-seater sofa';
    const inch = ((SKUS[o.tv && o.tv.id]||{}).name||'').match(/(\d+)-inch/), size = inch ? inch[1]+'-inch ' : '';
    const tvTxt = !placed.tv ? '' : (room._hlTvUnits||[]).length ? `, a TV unit across from it with a ${size}TV (${Math.round(o.tv.view*10)/10} ft away)` : `, a wall-mounted ${size}TV ${Math.round(o.tv.view*10)/10} ft away`;
    note(`Sitting area ${Math.round(sp.sqft)} sq ft (${row.size}): ${piece}${o.mode==='float'?' facing the TV wall, its back to the dining':''}${placed.table ? ((st&&!o.tv)||placed.sideOnly?' and a side table':' and a coffee table') : ''}${tvTxt}${placed.chair?', a lounge chair':''}.`);
    // no TV wall in the sitting zone: a wall of the open space across from the sofa, in another part of it, takes a wall-hung
    // unit and its TV and panel where it is 5 to 11 ft from the sofa and in front of it (a TV unit in every living room, PD
    // 21 Oct 2026; 15 Nov 2026: Evergreen's 1 BHK and B1A had none, their TV walls across the open edge of the sitting part)
    // a TV unit in every living room (PD, 15 Nov 2026): when the only wall across is a little past the farthest a TV may
    // be (tv.maxFt, up to 2 ft more: the compact 2BHK, a sofa on a 5 ft strip facing the dining part's far wall 12.7 ft
    // off), the sitting comes forward by that much where the floor ahead is clear and every walkway kept, then the TV goes there
    let fwd=0;
    if(!placed.tv && window.HL_TV_CONSOLE && window.SCSpace){
      const f0={ T:sb.y, B:sb.y+sb.height, L:sb.x, R:sb.x+sb.width }[O], parts=SCSpace.of(room);
      const near=parts.filter(isLivingType).map(P=>{ const R=rectOf(P), w={ T:R.y, B:R.y+R.h, L:R.x, R:R.x+R.w }[O]; return (O==='T' || O==='L') ? (w<f0 ? (f0-w)/FT-0.2 : null) : (w>f0 ? (w-f0)/FT-0.2 : null); })
        .filter(d=>d!=null && d>=RULES.tv.minFt).sort((x,y)=>x-y)[0];
      const by=near!=null && near>RULES.tv.maxFt && near<=RULES.tv.maxFt+2 ? (near-RULES.tv.maxFt+0.1)*FT : 0;
      if(by){ const [dx, dy]={ T:[0,-by], B:[0,by], L:[-by,0], R:[by,0] }[O], ns=Object.values(placed).filter(n=>n && n.getLayer && n.getLayer());
        ns.forEach(n=>n.position({ x:n.x()+dx, y:n.y()+dy }));
        const others=layer.find('.sku').filter(n=>!ns.includes(n) && !n.getAttr('prop') && roomOf(n) && parts.includes(roomOf(n)) && !/fan|_ac_|light|cur_|curtain/i.test(n.getAttr('skuId')||''));
        const outOf=ns.find(n=>!roomOf(n) || !parts.includes(roomOf(n))), meets=!outOf && ns.find(n=>others.some(m=>overlapsRect(boxOf(n), boxOf(m)))), narrow=!outOf && !meets && narrows(base, sp);
        const ok=!outOf && !meets && !narrow;
        if(ok){ fwd=(O==='T' || O==='L') ? -by : by; note(`Sitting area: the sofa brought ${(by/FT).toFixed(1)} ft forward, so the TV goes on the wall across.`); }
        else { ns.forEach(n=>n.position({ x:n.x()-dx, y:n.y()-dy }));   // and why, in plain words (the fix loop, 13 Dec 2026)
          const nm=n=>String(n.getAttr('skuName')||n.getAttr('skuId')||'a piece').split(',')[0];
          note(`Sitting area: the sofa not brought ${(by/FT).toFixed(1)} ft forward for the TV: ${outOf ? `the ${nm(outOf)} would stand outside the living space` : meets ? `the ${nm(meets)} would meet another piece` : 'a walkway would narrow'}.`); } }
    }
    if(!placed.tv && window.HL_TV_CONSOLE && window.SCSpace){
      const front={ T:sb.y, B:sb.y+sb.height, L:sb.x, R:sb.x+sb.width }[O]+fwd, c=H(O) ? sc.x : sc.y, sw=(H(O) ? sb.width : sb.height)/2, min=(window.HL_TV_CONSOLE_MIN && HL_TV_CONSOLE_MIN(true)) || 900;
      const cands=SCSpace.of(room).filter(isLivingType).map(P=>{ const R=rectOf(P), wall={ T:R.y, B:R.y+R.h, L:R.x, R:R.x+R.w }[O], dist=Math.abs(wall-front)/FT-0.2;
        if(dist<RULES.tv.minFt || dist>RULES.tv.maxFt || (O==='T' || O==='L' ? wall>front : wall<front)) return null;
        const half=(min+200)/304.8*FT/2, sp2=clearSpans(P, O, null, true).map(([a,b])=>({ a, b, seat:Math.max(a+half, Math.min(b-half, c)) })).filter(x=>x.b-x.a>=2*half && Math.abs(x.seat-c)<=sw+0.75*FT);
        return sp2.length ? { P, dist, span:sp2.sort((x,y)=>Math.abs(x.seat-c)-Math.abs(y.seat-c))[0] } : null; }).filter(Boolean).sort((x,y)=>x.dist-y.dist);
      for(const k of cands){ const P=k.P, startO=H(O) ? P.x() : P.y(), spanMm=ft(k.span.b-k.span.a)*304.8-200, h=HL_TV_CONSOLE(spanMm, true); if(!h) continue;
        const half=h.mm/304.8*FT/2, seat=Math.max(k.span.a+half, Math.min(k.span.b-half, c)), g=asCustomer(placeModAt(h.id, P, O, seat-startO)); if(!g) continue;
        const w=h.mm/304.8*FT; if(Math.abs(w-MODULES[h.id].wFt*FT)>1){ g.setAttr('wft', w/FT); g.offsetX(w/2); redrawModule(g); repriceModule(g); }
        const tvId=k.dist>=RULES.tv.bigFromFt ? 'tv' : 'hlf_tv_43', r=g.rotation()*Math.PI/180, back=(MODULES[h.id].depthFt/2-0.3)*FT;
        placed.tv=placeSkuAt(tvId, g.x()+Math.sin(r)*back, g.y()-Math.cos(r)*back, FACE[side], h.seatFt); P._hlTvUnits=[g];
        const pg=panelLay(P, O, seat, h.mm, ((sku(tvId)||{}).w||3.6)*304.8); if(pg) asCustomer(pg);
        note(`Sitting area: the TV on ${MODULES[h.id].hl.code}, wall-hung on the wall of ${P.getAttr('roomLabel')} across from the sofa, ${k.dist.toFixed(1)} ft away${pg ? ', its panel behind it' : ''}.`); break; } }
    if(!placed.tv) note('No TV: no wall across from the sofa at a workable viewing distance; add the TV unit and its panel by hand.');
    return placed;
  }

  // ---------------- the dining set ----------------
  // storage units standing in the open space, and the 2.5 ft in front of each that the dining set keeps clear
  const storageIn = sp => layer.find('.modular').filter(g=>{ const d=MODULES[g.getAttr('modType')]||{}; return d.hl && ['crockery','display','puja','tvBase','tvConsole','tvConsoleSliding','tvHanging','tvComposite'].includes(d.hl.role) && sp.rooms.includes(roomOf(g)); });
  function frontOf(g, ftIn){ const b=boxOf(g), e=ftIn*FT, s=modSide(g);
    return s==='T' ? {x:b.x,y:b.y,w:b.w,h:b.h+e} : s==='B' ? {x:b.x,y:b.y-e,w:b.w,h:b.h+e} : s==='L' ? {x:b.x,y:b.y,w:b.w+e,h:b.h} : {x:b.x-e,y:b.y,w:b.w+e,h:b.h}; }
  // the zone less a storage box standing against one of its walls (and half a foot in front of it)
  function lessBox(D0, b, s){ const D=Object.assign({}, D0), e=0.6*FT; if(!overlapsRect(b, D)) return D;
    if(s==='T'){ const y=b.y+b.h+e; D.h-=y-D.y; D.y=y; } else if(s==='B'){ D.h=b.y-e-D.y; }
    else if(s==='L'){ const x=b.x+b.w+e; D.w-=x-D.x; D.x=x; } else { D.w=b.x-e-D.x; } return D; }
  // the largest dining set that fits the zone with room to pull the chairs out and pass
  function pickSet(sp, D, longH){
    const cap=Math.min(sp.compact ? RULES.dining.compactMaxSeats : 6, sp.dinMax||6), around=RULES.clear.aroundDining*FT, zoneLongH=longH!=null ? longH : D.w>=D.h;
    for(const [id,n] of RULES.dining.sets){
      if(n>cap || !(id==='w_dining' ? (SIX||sku('w_dining')) : sku(id))) continue;
      if(id==='w_dining' && SIX) SKUS.w_dining=SIX;
      const rots=[0,90].sort((p,q)=>{ const al=r=>(footW(id,r)>=footD(id,r))===zoneLongH ? 0 : 1; return al(p)-al(q); });
      for(const rot of rots) if(footW(id,rot)+2*around<=D.w+1 && footD(id,rot)+2*around<=D.h+1) return { id, n, rot };
    }
    return null;
  }
  // the bay an open space's dining set stands in (PD, 11 Dec 2026, on Evergreen F2's 6-seater: "It just needs to be turned
  // by 90 degrees and placed in the middle of that square space it is in"): the builder's part it stands in, less the
  // sitting's side of any sofa standing in that part (a foot behind the sofa kept)
  function bayOf(sp){
    if(!sp.open || !sp.DN || !sp.din) return null;
    let B=rectOf(sp.DN); const c={ x:sp.din.x+sp.din.w/2, y:sp.din.y+sp.din.h/2 };
    layer.find('.sku').filter(o=>/sofa|sectional/i.test(o.getAttr('skuId')+' '+((SKUS[o.getAttr('skuId')]||{}).name||''))).forEach(o=>{
      const b=boxOf(o); if(!overlapsRect(b, B)) return;
      const cuts=[{ x:B.x, y:B.y, w:B.w, h:b.y-FT-B.y }, { x:B.x, y:b.y+b.h+FT, w:B.w, h:B.y+B.h-(b.y+b.h+FT) },
        { x:B.x, y:B.y, w:b.x-FT-B.x, h:B.h }, { x:b.x+b.w+FT, y:B.y, w:B.x+B.w-(b.x+b.w+FT), h:B.h }].filter(r=>r.w>0 && r.h>0);
      const area=r=>r.w*r.h, k=cuts.filter(r=>c.x>=r.x && c.x<=r.x+r.w && c.y>=r.y && c.y<=r.y+r.h).sort((p,q)=>area(q)-area(p))[0] || cuts.sort((p,q)=>area(q)-area(p))[0];
      B=k || { x:B.x, y:B.y, w:0, h:0 }; });
    return B.w>=4*FT && B.h>=4*FT ? B : null; }
  function placeDining(sp, KO){
    if(!sp.din) return null;
    // the zone, less any storage standing in it; in an open space the open rectangle round the dining's place, the set
    // starting there and free to move to where the walkways stay widest
    let D=Object.assign({}, sp.open ? (sp.dinArea||sp.din) : sp.din);
    storageIn(sp).forEach(g=>{ D=lessBox(D, boxOf(g), modSide(g)); });
    // the long side along the bay's longer side (a square bay, within 5%, leaves it to the open rectangle), centred in the bay
    const B=bayOf(sp), bayLongH=B && Math.abs(B.w-B.h)>=0.05*Math.max(B.w, B.h) ? B.w>=B.h : null;
    let pick=pickSet(sp, D, bayLongH), tight=false;
    const cap=Math.min(sp.compact?RULES.dining.compactMaxSeats:6, sp.dinMax||6), zoneLongH=bayLongH!=null ? bayLongH : D.w>=D.h, sets=RULES.dining.sets.filter(([id,n])=>n<=cap && sku(id)), last=sets.slice(-1)[0];
    if(!pick && last){ pick={ id:last[0], n:last[1], rot:(footW(last[0],0)>=footD(last[0],0))===zoneLongH?0:90 }; tight=true; }
    if(!pick) return null;
    // the set, then each smaller one: the first that stands clear of the walkways and the main door (PD, 22 Oct 2026: never
    // in the way; a smaller set before none)
    // before a smaller set, the same set as it stood before the bay rule: along the open rectangle, at its planned place
    const aroundD=RULES.clear.aroundDining*FT, fitsIn=(pk, R)=>R && footW(pk.id, pk.rot)+2*aroundD<=R.w+1 && footD(pk.id, pk.rot)+2*aroundD<=R.h+1;
    const oldRot=(footW(pick.id,0)>=footD(pick.id,0))===(D.w>=D.h)?0:90, asBefore={ id:pick.id, n:pick.n, rot:oldRot, asBefore:true };
    const picks=[pick].concat(B && fitsIn(asBefore, D) ? [asBefore] : [], sets.filter(([id,n])=>n<pick.n).map(([id,n])=>({ id, n, rot:(footW(id,0)>=footD(id,0))===zoneLongH?0:90, smaller:true })));
    const before=walkLevels(sp);
    for(const pk of picks){
      // centred in its zone, then moved within it to where it blocks no door swing and leaves the most
      // walkways clear, as near the middle as that allows
      const at=!pk.asBefore && fitsIn(pk, B) ? B : sp.open ? sp.din : D, cx=at.x+at.w/2, cy=at.y+at.h/2, g=placeSkuAt(pk.id, cx, cy, pk.rot); if(!g) continue;
      const bb=g.getClientRect({relativeTo:layer}); g.position({ x:g.x()+(cx-(bb.x+bb.width/2)), y:g.y()+(cy-(bb.y+bb.height/2)) });
      // under the standard practice the set keeps off the landing and a foot clear of the sofa's back, and the ways round it
      // are the walkway check's (it slid off the way-in zone against the 1 BHK's sofa: PD, 11 Nov 2026)
      const STDd=!!window.SC_LIVING_STANDARD, grow=(b, e)=>({ x:b.x-e, y:b.y-e, w:b.w+2*e, h:b.h+2*e });
      const others=KO.concat(layer.find('.sku').filter(o=>o!==g && !o.getAttr('prop')).map(o=>STDd && /sofa|sectional/i.test(o.getAttr('skuId')+' '+((SKUS[o.getAttr('skuId')]||{}).name||'')) ? grow(boxOf(o), FT) : boxOf(o)),
        storageIn(sp).map(u=>frontOf(u, RULES.storage.crockeryFromDiningFt[0])), sp.landing ? [sp.landing] : [], STDd ? [] : (sp.wayZones||[]), sp.mouthZones||[]);
      const clash=()=>{ const b=boxOf(g); return others.reduce((s,r)=>s+(overlapsRect(b,r)?1:0),0) + (inside(b, D, 2)?0:5); };
      const walk=()=>{ const c=circulation(sp.rooms, sp.wayIn); if(!c.start) return 0; const C=RULES.clear, lv=[[C.walkway,3],[C.minWalkway,2],[C.tight,1]].map(([w,v])=>[c.reach(c.start, w), v]), by={};
        c.targets.forEach(x=>{ by[x.to]=Math.max(by[x.to]||0, (lv.find(([seen])=>c.at(seen,x))||[0,0])[1]); }); return Object.values(by).reduce((a,b)=>a+b,0); };
      const x0=g.x(), y0=g.y(); let best={ c:clash(), w:walk(), r:0, p:[x0,y0] };
      const reach=sp.open ? 4 : 3;
      for(let dx=-reach; dx<=reach; dx+=0.5) for(let dy=-reach; dy<=reach; dy+=0.5){ if(!dx && !dy) continue;
        g.position({ x:x0+dx*FT, y:y0+dy*FT }); const c=clash(); if(c>best.c) continue;
        const w=walk(), r=Math.hypot(dx,dy);
        if(c<best.c || w>best.w || (w===best.w && r<best.r)) best={ c, w, r, p:[g.x(), g.y()] }; }
      g.position({ x:best.p[0], y:best.p[1] });
      if((STDd ? !!(sp.landing && overlapsRect(boxOf(g), sp.landing)) : atDoor(g, sp)) || atMouth(g, sp) || narrows(before, sp)){ g.destroy(); continue; }
      note(`Dining: ${pk.n}-seater${sp.compact&&pk.n<=4?' (compact home)':''}${tight && pk===pick?', tight: less than 2 ft to pull the chairs out':''}${pk.smaller?`, the ${pick.n}-seater would narrow a walkway`:''}.`);
      return g;
    }
    note('Dining: no dining set stands clear of the walkways and the main door; add one by hand.');
    return null;
  }

  // ---------------- living storage: only what the rules allow, where they allow it ----------------
  // the dining set's footprint once the furniture is down; until then the middle of its zone stands in for it
  const diningBox = sp => { const t=layer.find('.sku').find(s=>/dining/.test(s.getAttr('skuId')||'') && sp.rooms.includes(roomOf(s))); if(t) return boxOf(t);
    const D=sp.din; return D ? { x:D.x+D.w/2-2.5*FT, y:D.y+D.h/2-2.5*FT, w:5*FT, h:5*FT } : null; };
  // a free wall for one storage unit: solid (no window, door, opening or swing), not on a toilet wall, nothing
  // standing there, walking room in front, within the zone, and the given distance from the dining set
  function placeStorage(id, sp, o){
    if(!id) return null;
    const def=MODULES[id], w=def.wFt*FT, d=def.depthFt*FT, din=diningBox(sp), cands=[];
    o.rooms.forEach(room=>{
      ['T','B','L','R'].forEach(side=>{
        if(neighborsAll(room).some(n=>n.side===side && /toilet/.test(n.rtype||''))) return;
        const depth=H(side)?room.height():room.width(), facesOpen=openSide(room, oppSide(side));
        if(depth-d < (facesOpen?2:RULES.clear.inFrontOfStorage)*FT) return;
        clearSpans(room, side, null, true).forEach(([a,b])=>{
          if(b-a<w+4) return;
          [(a+b)/2, a+w/2+2, b-w/2-2].forEach(c=>{
            const R=rectOf(room), i=WALL_HALF;                                       // where placeModAt puts it: half a wall in from the room edge
            const box = H(side) ? { x:c-w/2, y: side==='T'?R.y+i:R.y+R.h-i-d, w, h:d } : { x: side==='L'?R.x+i:R.x+R.w-i-d, y:c-w/2, w:d, h:w };
            if(o.zone && !inside(box, o.zone, 2)) return;
            const dd = din ? ft(dist(box, din)) : 99;
            if(o.fromDining && (dd < o.fromDining[0] || dd > o.fromDining[1])) return;
            if(o.fit && !o.fit(box, side, room)) return;
            if(layer.find('.modular').some(m=>overlapsRect(boxOf(m), box)) || layer.find('.sku').some(s=>!s.getAttr('prop') && overlapsRect(boxOf(s), box))) return;
            if(furnitureKeepouts().some(k=>overlapsRect(k, box))) return;
            cands.push({ room, side, c, score:(o.rank ? o.rank(room, side, box) : 0) + (o.nearDining ? dd*0.3 : 0) });
          });
        });
      });
    });
    cands.sort((p,q)=>p.score-q.score);
    const before=walkLevels(sp);
    for(const c of cands){                                                               // the best wall that keeps every walkway
      const g=placeModAt(id, c.room, c.side, c.c-(H(c.side)?c.room.x():c.room.y()));
      if(keepIfClear(g, before, sp)) return asCustomer(g);
    }
    return null;
  }
  // the crockery unit goes in before the dining set, on the dining-zone wall that still leaves room for a
  // table and 2.5 ft to pull its chairs out; the dining set then keeps that distance from it
  function placeCrockery(sp){
    if(sp.compact){ note('No crockery or display unit: a compact home keeps the dining wall free.'); return null; }
    const D=sp.din; if(!D) return null;
    const S=RULES.storage, id=hlPick('crockery'); if(!id) return null;
    const four=sku('hlf_dining_4'), tableMin=four ? Math.min(four.w, four.d) : 4;
    // in an open space, a wall of any part round the dining (its open rectangle), never on the dining set's own floor
    const A=sp.open ? (sp.dinArea||D) : D;
    const left=(side, box)=> ft(H(side) ? A.h-box.h : A.w-box.w);                       // zone depth still free in front of it
    const want=pickSet(sp, A);                                                           // the set the zone takes without it
    const cr=placeStorage(id, sp, { rooms:sp.open ? sp.parts : [sp.DN||sp.room], zone:A, rank:(room, side, box)=>-left(side, box),
      fromDining:sp.open ? [0, S.crockeryFromDiningFt[1]] : null,
      fit:(box, side)=>{ if(sp.open && overlapsRect(box, D)) return false; const p=pickSet(sp, lessBox(A, box, side)); return left(side, box) >= S.crockeryFromDiningFt[0]+tableMin+1 && (!want || (p && p.n>=want.n)); } });
    note(cr ? 'Crockery unit on a dining wall, 2.5 ft clear of the chairs.' : 'No crockery unit: no dining wall leaves the table room to pull its chairs out.');
    return cr;
  }
  function livingStorage(sp){
    const plan=window.HL_PLAN||{}, S=RULES.storage;
    // one tall glass unit in a living space: a premium brief's display unit only where it has no crockery unit (PD, 8 Nov
    // 2026, on journey 02: "There are two of these glass wardrobes unnecessarily kept, which just block space")
    const glass=layer.find('.modular').some(g=>(sp.open ? sp.parts : [sp.room]).includes(roomOf(g)) && GLASS_TALL.test((((MODULES[g.getAttr('modType')]||{}).hl)||{}).role||''));
    if(!sp.compact && plan.premium && glass) note('No glass display unit: the space has its crockery unit, and one tall glass unit is enough.');
    if(!sp.compact && plan.premium && !glass && !window.SC_LIVING_STANDARD){ const dp=placeStorage(hlPick('display'), sp, { rooms:sp.open ? sp.parts : [sp.room], zone:sp.sit, fromDining:[S.displayFromDiningFt, 99] });
      if(dp) note('Glass display unit on a free wall of the sitting area.'); }
    if(plan.puja){
      const pref={ living:0, vestibule:1, passage:2 };
      const pj=placeStorage(hlPick('puja'), sp, { rooms:sp.rooms.filter(r=>r.getAttr('rtype') in pref), fromDining:[S.pujaFromDiningFt, 99],
        rank:r=>pref[r.getAttr('rtype')]*10 + (r===sp.DN?5:0) });
      note(pj ? `Puja unit on the ${roomOf(pj) ? roomOf(pj).getAttr('roomLabel') : 'living'} wall, away from the dining table.` : 'Puja unit left out: no free wall away from the dining table and the walkway. A wall-mounted mandir or a corner unit would fit.');
    }
  }

  // ---------------- walking space ----------------
  /* A grid over the open space (0.25 ft cells): floor inside its rooms, walls where there is no opening,
     furniture and cabinetry standing on the floor. A path is `w` ft wide where every cell on it is at
     least w/2 from anything solid. Checked from the main door to every door out of the space, the
     balcony and the hob. */
  function circulation(rooms, extra){
    const C=0.25*FT, X0=Math.min(...rooms.map(r=>r.x()))-C, Y0=Math.min(...rooms.map(r=>r.y()))-C;
    const nx=Math.ceil((Math.max(...rooms.map(r=>r.x()+r.width()))-X0)/C)+2, ny=Math.ceil((Math.max(...rooms.map(r=>r.y()+r.height()))-Y0)/C)+2;
    const solid=new Uint8Array(nx*ny).fill(1);
    const cellOf=(x,y)=>[Math.floor((x-X0)/C), Math.floor((y-Y0)/C)];
    const fill=(b,v)=>{ const [i0,j0]=cellOf(b.x,b.y), [i1,j1]=cellOf(b.x+b.w-0.01,b.y+b.h-0.01);
      for(let j=Math.max(0,j0);j<=Math.min(ny-1,j1);j++) for(let i=Math.max(0,i0);i<=Math.min(nx-1,i1);i++) solid[j*nx+i]=v; };
    const T=WALL_HALF;
    rooms.forEach(r=>fill({ x:r.x(), y:r.y(), w:r.width(), h:r.height() }, 0));
    // walls on every side, then cut where a door or an open edge is
    rooms.forEach(r=>{ const R=rectOf(r);
      fill({x:R.x-T,y:R.y-T,w:R.w+2*T,h:2*T},1); fill({x:R.x-T,y:R.y+R.h-T,w:R.w+2*T,h:2*T},1);
      fill({x:R.x-T,y:R.y-T,w:2*T,h:R.h+2*T},1); fill({x:R.x+R.w-T,y:R.y-T,w:2*T,h:R.h+2*T},1); });
    const doors=[];
    rooms.forEach(r=>{ const R=rectOf(r);
      (r.openings||[]).forEach(o=>{ if(o.getAttr('openType')!=='door') return;
        const s=o.getAttr('side'), c=o.getAttr('off'), w=o.getAttr('wpx');
        if(c<0 || c>(H(s)?R.w:R.h)) return;                                                  // an opening drawn off its wall is no way in or out (22 Oct 2026: one centred past its wall's end became the main door)
        const b = H(s) ? { x:R.x+c-w/2, y:(s==='T'?R.y:R.y+R.h)-T-1, w, h:2*T+2 } : { x:(s==='L'?R.x:R.x+R.w)-T-1, y:R.y+c-w/2, w:2*T+2, h:w };
        fill(b,0);
        if(isOpen(o) && !isPassage(o)) return;                                             // an opening is a way in, like a door
        const [nX,nY]=NORMAL[s], into=1.6*FT, px=H(s)?R.x+c:(s==='L'?R.x:R.x+R.w), py=H(s)?(s==='T'?R.y:R.y+R.h):R.y+c;
        const out=neighborsAll(r).find(n=>n.side===s && (H(s)?R.x+c:R.y+c)>=n.a-2 && (H(s)?R.x+c:R.y+c)<=n.b+2);
        if(out && rooms.includes(out.node)) return;                                        // a door inside the open space
        // a sliding door to the outside opens onto a balcony the plan doesn't draw as a room: a place to reach, not the way in
        const slide=!!o.getAttr('slide');
        doors.push({ room:r, o, side:s, x:px+nX*into, y:py+nY*into, to: out ? out.node.getAttr('roomLabel') : slide ? 'the balcony' : 'outside', main: !out && !slide, slide,
          entry: (!out && !slide) || (!!out && out.rtype==='vestibule') });
      }); });
    // anything standing on the floor
    const onFloor=g=>{ if(g.getAttr('prop') || g.getAttr('_walkSkip')) return false; const m=g.getAttr('mountFt'); if(m && m>1.5) return false;
      if(g.hasName('modular')){ const d=MODULES[g.getAttr('modType')]||{}; if((d.mountFt||0)>1.5 || d.d2==='hlslab' || ['hob','sink','chimney','hlcurtain'].includes(d.d2)) return false; }   // a curtain is drawn aside to pass (21 Oct 2026)
      return true; };
    const inGroup=g=>rooms.includes(roomOf(g));
    [...layer.find('.modular'), ...layer.find('.sku')].filter(g=>onFloor(g) && inGroup(g)).forEach(g=>fill(boxOf(g),1));
    // distance (cells) to the nearest solid cell: two-pass chamfer
    const D=new Float32Array(nx*ny); for(let k=0;k<nx*ny;k++) D[k]=solid[k]?0:1e9;
    const a=1, b=Math.SQRT2;
    for(let j=0;j<ny;j++) for(let i=0;i<nx;i++){ const k=j*nx+i; if(!D[k]) continue; let v=D[k];
      if(i>0) v=Math.min(v,D[k-1]+a); if(j>0){ v=Math.min(v,D[k-nx]+a); if(i>0) v=Math.min(v,D[k-nx-1]+b); if(i<nx-1) v=Math.min(v,D[k-nx+1]+b); } D[k]=v; }
    for(let j=ny-1;j>=0;j--) for(let i=nx-1;i>=0;i--){ const k=j*nx+i; if(!D[k]) continue; let v=D[k];
      if(i<nx-1) v=Math.min(v,D[k+1]+a); if(j<ny-1){ v=Math.min(v,D[k+nx]+a); if(i<nx-1) v=Math.min(v,D[k+nx+1]+b); if(i>0) v=Math.min(v,D[k+nx-1]+b); } D[k]=v; }
    const reach=(from, wFt)=>{ const r=wFt/2/0.25, seen=new Uint8Array(nx*ny), q=[]; const [si,sj]=cellOf(from.x,from.y);
      const ok=k=>D[k]>=r-0.5; const s0=sj*nx+si; if(si<0||sj<0||si>=nx||sj>=ny||!ok(s0)) return seen; seen[s0]=1; q.push(s0);
      while(q.length){ const k=q.pop(), i=k%nx, j=(k-i)/nx; [[1,0],[-1,0],[0,1],[0,-1]].forEach(([di,dj])=>{ const I=i+di, J=j+dj; if(I<0||J<0||I>=nx||J>=ny) return; const n=J*nx+I; if(!seen[n] && ok(n)){ seen[n]=1; q.push(n); } }); }
      return seen; };
    const at=(seen,p)=>{ const [i,j]=cellOf(p.x,p.y); for(let dj=-2;dj<=2;dj++) for(let di=-2;di<=2;di++){ const I=i+di,J=j+dj; if(I>=0&&J>=0&&I<nx&&J<ny&&seen[J*nx+I]) return true; } return false; };
    const hob=layer.find('.modular').find(g=>{ const d=MODULES[g.getAttr('modType')]||{}; return d.hl && /Hob/.test(d.hl.role||'') && inGroup(g); });
    const targets=doors.filter(d=>!d.entry).concat(extra||[]);
    if(hob){ const [nX,nY]=NORMAL[modSide(hob)], bb=boxOf(hob), off=(ft(Math.min(bb.w,bb.h))/2+1.6)*FT; targets.push({ x:bb.x+bb.w/2+nX*off, y:bb.y+bb.h/2+nY*off, to:'the hob' }); }
    // the main door: a door with a leaf, in the foyer where there is one, before an opening left without a door
    const leaf=d=>!isPassage(d.o);
    const start=doors.find(d=>d.main && leaf(d) && d.room.getAttr('rtype')==='vestibule') || doors.find(d=>d.main && leaf(d)) || doors.find(d=>d.main) || doors.find(d=>d.entry) || null;
    // the shortest way from `from` to `to` at least wFt wide (the cells' centres, world coords), or null: where people walk,
    // before anything stands in the way
    const route=(from, to, wFt)=>{ const r=wFt/2/0.25, ok=k=>D[k]>=r-0.5, [si,sj]=cellOf(from.x,from.y), s0=sj*nx+si;
      if(si<0||sj<0||si>=nx||sj>=ny||!ok(s0)) return null;
      const [ti,tj]=cellOf(to.x,to.y), near=k=>{ const i=k%nx, j=(k-i)/nx; return Math.abs(i-ti)<=2 && Math.abs(j-tj)<=2; };
      const prev=new Int32Array(nx*ny).fill(-1), q=[s0]; prev[s0]=s0; let end=-1;
      for(let h=0; h<q.length; h++){ const k=q[h]; if(near(k)){ end=k; break; } const i=k%nx, j=(k-i)/nx;
        [[1,0],[-1,0],[0,1],[0,-1]].forEach(([di,dj])=>{ const I=i+di, J=j+dj; if(I<0||J<0||I>=nx||J>=ny) return; const n=J*nx+I; if(prev[n]<0 && ok(n)){ prev[n]=k; q.push(n); } }); }
      if(end<0) return null;
      const out=[]; for(let k=end; ; k=prev[k]){ const i=k%nx, j=(k-i)/nx; out.push({ x:X0+(i+0.5)*C, y:Y0+(j+0.5)*C }); if(k===s0) break; }
      return out.reverse(); };
    return { start, targets, reach, at, route, cell:C };
  }
  function checkWalkways(sp){
    const rooms=sp.rooms;
    const C=RULES.clear;
    // how wide the best path to each place is: 3 (the aim), 2.5 (the minimum), 2 (tight) or 0; a door of several panels needs one clear panel
    const run=()=>{ const g=circulation(rooms, sp.wayIn); if(!g.start) return [];
      const lv=[[C.walkway,3],[C.minWalkway,2],[C.tight,1]].map(([w,v])=>[g.reach(g.start, w), v]), by={};
      g.targets.forEach(x=>{ const v=(lv.find(([seen])=>g.at(seen,x))||[0,0])[1]; by[x.to]=Math.max(by[x.to]||0, v); });
      return Object.keys(by).map(to=>({ to, level:by[to] })); };
    let result=run();
    const inGroup=n=>rooms.includes(roomOf(n)), short=r=>r.filter(x=>x.level<2).length, score=r=>r.reduce((a,x)=>a+x.level,0);
    for(const id of RULES.optionalOrder){                       // least needed first; only taken out when that widens a path below the minimum
      if(!short(result)) break;
      layer.find('.sku').filter(s=>s.getAttr('skuId')===id && inGroup(s)).forEach(n=>{
        if(!short(result)) return;
        n.setAttr('_walkSkip', true); const after=run();
        if(short(after)<short(result) || (short(after)===short(result) && score(after)>score(result) && after.some((x,i)=>x.level>=2 && result[i] && result[i].level<2))){ result=after; n.destroy(); note(`Took out the ${(SKUS[id]&&SKUS[id].name||id).toLowerCase()}: it narrowed a walkway below ${C.minWalkway} ft.`); }
        else n.setAttr('_walkSkip', false);
      });
    }
    const list=lv=>result.filter(r=>r.level===lv).map(r=>r.to).join(', ');
    if(list(2)) note(`Walkways of ${C.minWalkway} to ${C.walkway} ft to ${list(2)}.`);
    if(list(1)) note(`Tight walkways (${C.tight} to ${C.minWalkway} ft) to ${list(1)}.`);
    if(list(0)) note(`No clear walkway to ${list(0)}: move a piece by hand.`);
    if(result.length && result.every(r=>r.level===3)) note(`Walkways: ${C.walkway} ft clear from the main door to every room, the balcony and the hob.`);
    return result;
  }

  // ---------------- every unit respects the plan's openings ----------------
  // nothing stands in a doorway, a balcony door or an opening between rooms; no wall cabinet, loft or
  // tall unit runs across a window (base units and counters may sit under one)
  function respectOpenings(){
    let win=0, door=0;
    layer.find('.modular').forEach(g=>{
      const def=MODULES[g.getAttr('modType')]||{}; if(['hob','sink','chimney'].includes(def.d2)) return;   // these sit on the counter run
      const room=roomOf(g); if(!room) return;
      const side=modSide(g), b=boxOf(g), R=rectOf(room), e=WALL_HALF+8;
      const onWall = side==='T' ? b.y-R.y<e : side==='B' ? R.y+R.h-(b.y+b.h)<e : side==='L' ? b.x-R.x<e : R.x+R.w-(b.x+b.w)<e;
      if(!onWall) return;
      const start=H(side)?R.x:R.y, lo=(H(side)?b.x:b.y)-start, hi=lo+(H(side)?b.w:b.h);
      const high=(def.mountFt||0)>=2.5 || (def.heightFt||0)>=6;
      const hit=(room.openings||[]).find(o=>{ if(o.getAttr('side')!==side) return false; const c=o.getAttr('off'), w=o.getAttr('wpx');
        if(c+w/2<=lo+3 || c-w/2>=hi-3) return false;
        return o.getAttr('openType')==='window' ? high : true; });
      if(!hit) return;
      if(hit.getAttr('openType')==='window') win++; else door++;
      g.destroy();
    });
    if(win) note(`Took out ${win} wall ${win>1?'units':'unit'} or loft${win>1?'s':''} that ran across a window.`);
    if(door) note(`Took out ${door} ${door>1?'units':'unit'} that stood in a doorway or an opening.`);
  }

  // ---------------- bedrooms: the doors and the wardrobe's shutters keep their floor ----------------
  /* In every bedroom nothing stands in a door's swing or in front of a balcony door, and a wardrobe keeps clear floor
     in front of it: hingedFrontFt for hinged shutters, slidingFrontFt for sliding ones. The bed (with its bedsides and
     rug) first slides along its wall, up to bedShiftFt, to give them that room; where that is not enough, hinged
     shutters the bed crowds become a sliding wardrobe; a bedside still in the way comes out. A small bedroom keeps one
     bedside, on the side away from the door. */
  const roleOf = g => ((MODULES[g.getAttr('modType')]||{}).hl||{}).role || '';
  const onFloorMod = g => ((MODULES[g.getAttr('modType')]||{}).mountFt||0) < 3;
  // where a sliding wardrobe would go in place of the hinged run ws, or null where none fits (the hinged one stays)
  function slidingFor(room, ws){
    const side=modSide(ws[0]), start=H(side)?room.x():room.y(), along=g=>{ const b=boxOf(g); return H(side) ? [b.x, b.x+b.w] : [b.y, b.y+b.h]; };
    const a=Math.min(...ws.map(g=>along(g)[0])), b=Math.max(...ws.map(g=>along(g)[1])), [ca, cb]=longestClearOnSide(room, side);
    // the hinged run goes whole: its wardrobes and the fillers at its ends. What else stands on the wall stays, and bounds
    // the room the sliding wardrobe has (the clear stretch counts only doors and windows: a sliding wardrobe once landed
    // 170 mm over a hinged one left beside it, TMP-LAKESIDE Bedroom 3, found by v4's rules check, 15 Oct 2026)
    const floorOnSide=g=>roomOf(g)===room && onFloorMod(g) && modSide(g)===side && !/loft/i.test(roleOf(g));
    const run=ws.concat(layer.find('.modular').filter(g=>floorOnSide(g) && !ws.includes(g) && /Filler/.test(roleOf(g)) && along(g)[1]>=a-0.3*FT && along(g)[0]<=b+0.3*FT));
    const mid=(a+b)/2-start, rest=layer.find('.modular').filter(g=>floorOnSide(g) && !run.includes(g)).map(g=>along(g).map(v=>v-start));
    const lo=Math.max(ca, ...rest.filter(([,q])=>q<=mid).map(([,q])=>q)), hi=Math.min(cb, ...rest.filter(([p])=>p>=mid).map(([p])=>p));
    const span=Math.min(hi-lo, 8*FT)-0.3*FT, id=(HL_ROLE.wardrobeSliding||[]).filter(x=>MODULES[x].wFt*FT<=span).sort((p,q)=>MODULES[q].wFt-MODULES[p].wFt)[0];
    if(!id) return null;                                                             // no sliding wardrobe fits: the hinged one stays
    const w=MODULES[id].wFt*FT; return { id, side, run, c:Math.max(lo+w/2, Math.min(hi-w/2, mid)) };
  }
  function toSliding(room, ws){
    const p=slidingFor(room, ws); if(!p) return null; const { id, side, run, c }=p;
    const U=run.map(boxOf).reduce((p,q)=>({ x:Math.min(p.x,q.x), y:Math.min(p.y,q.y), w:Math.max(p.x+p.w,q.x+q.w)-Math.min(p.x,q.x), h:Math.max(p.y+p.h,q.y+q.h)-Math.min(p.y,q.y) }));
    const near={ x:U.x-0.5*FT, y:U.y-0.5*FT, w:U.w+FT, h:U.h+FT };                    // the hinged units go, with the lofts and loft panels over them
    layer.find('.modular').filter(g=>roomOf(g)===room && (run.includes(g) || (/loft/i.test(roleOf(g)) && overlapsRect(boxOf(g), near)))).forEach(g=>g.destroy());
    const sg=asCustomer(placeModAt(id, room, side, c));
    if(sg && window.HL_LOFTS_OVER && HL_LOFTS_OVER(room) && window.HL_LOFT_CLOSURES){ HL_LOFT_CLOSURES(room); if(window.HL_LOFT_TRIM) HL_LOFT_TRIM(room); }   // the lofts go back, over the sliding wardrobe, closed and trimmed to their panels (PD, 21 Oct 2026)
    return sg;
  }
  // ---------------- the floor round a bed (PD, 22 Oct 2026) ----------------
  /* "Beds need walking space all around, and nothing can block the way there." Along both long sides of a bed, past its
     bedsides, and across its foot: bedAroundFt of floor (2 ft, assumed, PD to set), the walls kept that far off and
     nothing standing on it, and the way to it from the bedroom door open. A wardrobe's front is floor too: the strip may
     be the floor its shutters open into. A study table or a dresser counts with the floor its chair or stool needs. */
  const bedAround = () => (((RULES.small||{}).bedAroundFt) ?? 2.0)*FT;
  // the wall a bed's head is against, from how it is turned (js/editor.js BED_ROT: 0 top, 180 bottom, 270 left, 90 right):
  // a saved home keeps no bedSide, and a bed turned by hand no longer has the one it was laid with (22 Oct 2026: on 02 both
  // beds lie sideways, and the check took their heads for the top and asked for floor at the head)
  const headOf = bed => ({ 0:'T', 90:'R', 180:'B', 270:'L' })[(((Math.round((bed.rotation()||0)/90)*90)%360)+360)%360] || bed.getAttr('bedSide') || 'T';
  const isBedsideN = n => (n.hasName('modular') && roleOf(n)==='bedside') || n.getAttr('skuId')==='nightstand';
  const flatMod = g => { const d=MODULES[g.getAttr('modType')]||{}; return (d.mountFt||0)>=1.5 || d.d2==='hlcurtain' || /^(wallPanel|flutedPanel|wallTrim|dado|tvPanel|tvWallPanel|mirrorPanel)$/.test((d.hl||{}).role||''); };
  // (a wardrobe with a dresser, HWD2ED, is the wardrobe run's: it stays, as a wardrobe does)
  const seated = g => g.hasName('modular') && (roleOf(g)==='study' || /^(studyDesk|dresser)$/.test(g.getAttr('modType')||''));
  // the floor a piece takes: a study table's or a dresser's with 2 ft in front of it for its chair or stool
  const useBox = n => { const b=boxOf(n); if(!seated(n)) return b; const s=modSide(n), d=2*FT;
    return s==='T' ? { x:b.x, y:b.y, w:b.w, h:b.h+d } : s==='B' ? { x:b.x, y:b.y-d, w:b.w, h:b.h+d } : s==='L' ? { x:b.x, y:b.y, w:b.w+d, h:b.h } : { x:b.x-d, y:b.y, w:b.w+d, h:b.h }; };
  // a wardrobe and what is built in with it stays; a loose piece, a study table, a dresser or a TV unit can move
  const movable = n => n.hasName('sku') || !/^wardrobe|Filler$|^loft|^dresser$/i.test(roleOf(n));
  // the floor along each long side (past the bedsides) and across the foot, as wide as the bed (the way round its corners
  // is bedReached's): [{ at:'side'|'foot', r }]
  function bedWays(bed){
    const p=boxOf(bed), hs=headOf(bed), a=bedAround(), Lb=H(hs) ? p.h : p.w, Wb=H(hs) ? p.w : p.h;
    // u from the head towards the foot, v across the bed
    const rect=(u0, u1, v0, v1)=>hs==='T' ? { x:p.x+v0, y:p.y+u0, w:v1-v0, h:u1-u0 } : hs==='B' ? { x:p.x+v0, y:p.y+p.h-u1, w:v1-v0, h:u1-u0 }
      : hs==='L' ? { x:p.x+u0, y:p.y+v0, w:u1-u0, h:v1-v0 } : { x:p.x+p.w-u1, y:p.y+v0, w:u1-u0, h:v1-v0 };
    const uOf=b=>hs==='T' ? b.y+b.h-p.y : hs==='B' ? p.y+p.h-b.y : hs==='L' ? b.x+b.w-p.x : p.x+p.w-b.x, vOf=b=>H(hs) ? [b.x-p.x, b.x+b.w-p.x] : [b.y-p.y, b.y+b.h-p.y];
    const around={ x:p.x-a, y:p.y-a, w:p.w+2*a, h:p.h+2*a };
    const sides=[...layer.find('.modular'), ...layer.find('.sku')].filter(n=>n!==bed && isBedsideN(n) && overlapsRect(boxOf(n), around)).map(boxOf);
    // the head end of each side is its bedside's (or 1.5 ft where there is none): the strip runs from past it to the foot
    const skip=far=>Math.min(Lb, Math.max(1.5*FT, ...sides.filter(b=>{ const [v0, v1]=vOf(b); return far ? v0>=Wb-2 : v1<=2; }).map(uOf)));
    return [{ at:'side', k:0, r:rect(skip(false), Lb, -a, 0) }, { at:'side', k:1, r:rect(skip(true), Lb, Wb, Wb+a) }, { at:'foot', k:2, r:rect(Lb, Lb+a, 0, Wb) }].filter(x=>x.r.w>1 && x.r.h>1);
  }
  // a room's parts less their walls (an edge two parts share is no wall)
  const floorOf = room => { const parts=window.SCSpace ? SCSpace.of(room) : [room], e=WALL_HALF;
    return parts.map(P=>{ const R=rectOf(P), nb=neighborsAll(P).filter(n=>parts.includes(n.node)).map(n=>n.side), cut=s=>nb.includes(s) ? 0 : e;
      return { x:R.x+cut('L'), y:R.y+cut('T'), w:R.w-cut('L')-cut('R'), h:R.h-cut('T')-cut('B') }; }); };
  // what stands on that floor: [{ way, by }], by a node or 'wall' (the strip runs past the room's walls)
  function bedBlocks(room, bed){
    const parts=window.SCSpace ? SCSpace.of(room) : [room], tol=((RULES.small||{}).fitTolFt||0.125)*FT, floor=floorOf(room);
    const less=z=>({ x:z.x+tol, y:z.y+tol, w:Math.max(0, z.w-2*tol), h:Math.max(0, z.h-2*tol) });
    const mine=n=>n!==bed && parts.includes(roomOf(n)) && !isBedsideN(n);
    const solid=[...layer.find('.modular').filter(g=>mine(g) && !flatMod(g)), ...layer.find('.sku').filter(n=>mine(n) && !n.getAttr('prop') && !((n.getAttr('mountFt')||0)>1.5))];
    const out=[];
    bedWays(bed).forEach(w=>{ const z=less(w.r), area=z.w*z.h; if(area<=0) return;
      if(floor.reduce((t, R)=>t+overlapArea(R, z), 0) < area-0.1*FT*FT) out.push({ way:w, by:'wall' });
      solid.forEach(n=>{ if(overlapsRect(useBox(n), z)) out.push({ way:w, by:n }); }); });
    return out;
  }
  // what counts against the floor round a bed: in a small bedroom one long side may stand at the wall, where the other side
  // and the foot keep their floor (PD, 22 Oct 2026: "One side to the wall"; the compact 2 BHK's 10.5 x 10.5 ft Bedroom 2
  // takes no queen with 2 ft either side and a wardrobe). The side at the wall, or -1
  function wallSide(room, bed, blocks){
    if(!SMALL.bedroom(room)) return -1; const B=blocks || bedBlocks(room, bed), on=k=>B.filter(x=>x.way.k===k);
    const s=[0, 1].filter(k=>on(k).length); if(s.length!==1 || on(2).length) return -1;
    return on(s[0]).every(x=>x.by==='wall') ? s[0] : -1;
  }
  // one way to the bed is enough (PD, 13 Dec 2026: "at the top of the bed, there's no walking space. Near the stools that are
  // kept next to the bed, there's no walking space. You only want walking space either at the bottom of the bed, or on one
  // of the sides, or on one side plus the bottom ... A lot of Indian homes are small ... people like to push the beds
  // against the wall"): the floor along one long side or across the foot, clear; the rest may stand at a wall or a piece.
  // Short only when no way is clear (then every blocked way is said, so the fix can pick one)
  const clearWays = (room, bed, B) => { B=B || bedBlocks(room, bed); return bedWays(bed).filter(w=>!B.some(x=>x.way.k===w.k)); };
  const bedShort = (room, bed) => { const B=bedBlocks(room, bed); return clearWays(room, bed, B).length ? [] : B; };
  // the beds in a room's parts
  const bedsIn = room => { const parts=window.SCSpace ? SCSpace.of(room) : [room]; return layer.find('.sku').filter(n=>isBedSku(n.getAttr('skuId')) && parts.includes(roomOf(n))); };
  // the floor a bedroom keeps clear: its swing doors' sweeps, 3 ft in front of a sliding door or an opening, each
  // wardrobe's front (what bedroomRules keeps), and the floor round each bed
  function keptFloor(room){
    const S=RULES.small, R=rectOf(room), parts=window.SCSpace ? SCSpace.of(room) : [room];
    const swings=parts.flatMap(P=>(P.openings||[]).filter(o=>o.getAttr('openType')==='door' && !o.getAttr('slide') && !isOpen(o)).map(o=>[P, o]));
    const fronts=parts.flatMap(P=>{ const Q=rectOf(P); return (P.openings||[]).filter(o=>o.getAttr('openType')==='door' && (o.getAttr('slide') || isPassage(o))).map(o=>{ const sd=o.getAttr('side'), c=o.getAttr('off'), w=o.getAttr('wpx'), d=3*FT;
      return H(sd) ? { x:Q.x+c-w/2, y: sd==='T'?Q.y:Q.y+Q.h-d, w, h:d } : { x: sd==='L'?Q.x:Q.x+Q.w-d, y:Q.y+c-w/2, w:d, h:w }; }); });
    const wards=layer.find('.modular').filter(g=>/^wardrobe/.test(roleOf(g)) && onFloorMod(g) && parts.includes(roomOf(g))).map(g=>frontOf(g, /Sliding/.test(roleOf(g)) ? S.slidingFrontFt : S.hingedFrontFt));
    const ways=bedsIn(room).flatMap(b=>bedWays(b).map(w=>w.r));
    return { swings, zones:fronts.concat(wards, ways), R };
  }
  // a loose piece moved to the nearest free floor of its room, the same way round: clear of the floor kept, of every
  // unit and piece, against a wall where it can be; false where there is none
  function spotClear(n, room, also){
    const b=boxOf(n), K=keptFloor(room), floor=floorOf(room), step=0.5*FT, tol=2;
    const others=[...layer.find('.modular').filter(g=>!flatMod(g)), ...layer.find('.sku').filter(x=>!x.getAttr('prop') && !((x.getAttr('mountFt')||0)>1.5))].filter(x=>x!==n).map(useBox);
    const ok=c=>floor.some(R=>c.x>=R.x-0.5 && c.y>=R.y-0.5 && c.x+c.w<=R.x+R.w+0.5 && c.y+c.h<=R.y+R.h+0.5) && !others.some(o=>c.x<o.x+o.w-tol && c.x+c.w>o.x+tol && c.y<o.y+o.h-tol && c.y+c.h>o.y+tol)
      && !K.zones.some(z=>overlapsRect(c, z)) && !K.swings.some(([P, o])=>inSwing(c, P, o));
    const wallBy=c=>floor.some(R=>Math.min(Math.abs(c.x-R.x), Math.abs(R.x+R.w-c.x-c.w), Math.abs(c.y-R.y), Math.abs(R.y+R.h-c.y-c.h))<0.5*FT);
    const spots=[];
    floor.forEach(R=>{ for(let x=R.x; x+b.w<=R.x+R.w+0.5; x+=step) for(let y=R.y; y+b.h<=R.y+R.h+0.5; y+=step){
      const c={ x, y, w:b.w, h:b.h }; if(!ok(c)) continue; spots.push({ d:Math.hypot(x-b.x, y-b.y)/FT+(wallBy(c) ? 0 : 3), dx:x-b.x, dy:y-b.y }); } });
    // the nearest, else (with a test to pass, `also`: the way to the bed) the nearest of the first few that passes it
    const at={ x:n.x(), y:n.y() };
    for(const p of spots.sort((p, q)=>p.d-q.d).slice(0, also ? 24 : 1)){ n.position({ x:at.x+p.dx, y:at.y+p.dy }); if(!also || also()) return true; }
    n.position(at); return false;
  }
  // a unit slid along its wall, up to 4 ft, till it and the floor in front of it it needs are clear of the floor round the
  // beds, the doors' swings and fronts and every other unit and piece; false where no place along it is (it stays)
  function slideClear(g, room, also){
    const side=modSide(g), at={ x:g.x(), y:g.y() }, floor=floorOf(room), tol=2;
    const others=()=>[...layer.find('.modular').filter(x=>!flatMod(x)), ...layer.find('.sku').filter(x=>!x.getAttr('prop') && !((x.getAttr('mountFt')||0)>1.5))].filter(x=>x!==g).map(boxOf);
    const doors=(room.openings||[]).filter(o=>o.getAttr('openType')==='door' && o.getAttr('side')===side).map(o=>{ const c=(H(side) ? room.x() : room.y())+o.getAttr('off'), w=o.getAttr('wpx')||0; return [c-w/2, c+w/2]; });
    const ok=()=>{ const b=boxOf(g), u=useBox(g), K=keptFloor(room), lo=H(side) ? b.x : b.y, hi=lo+(H(side) ? b.w : b.h);
      return floor.some(R=>b.x>=R.x-1 && b.y>=R.y-1 && b.x+b.w<=R.x+R.w+1 && b.y+b.h<=R.y+R.h+1) && !doors.some(([p, q])=>hi>p && lo<q)
        && !others().some(o=>b.x<o.x+o.w-tol && b.x+b.w>o.x+tol && b.y<o.y+o.h-tol && b.y+b.h>o.y+tol) && !K.zones.some(z=>overlapsRect(u, z)) && !K.swings.some(([P, o])=>inSwing(u, P, o)); };
    for(let k=1; k<=16; k++) for(const sg of [1, -1]){ const d=sg*k*0.25*FT; g.position(H(side) ? { x:at.x+d, y:at.y } : { x:at.x, y:at.y+d }); if(ok() && (!also || also())) return true; }
    g.position(at); return false;
  }
  // a work chair or stool at a study table or dresser: in front of it, within 3 ft
  // (a free-standing desk, a piece: the chairs within 3.5 ft of it; 22 Oct 2026: a standing desk came out of a compact
  // master bedroom and its office chair stayed at the foot of the bed)
  const chairsAt = g => { const chair=n=>n!==g && /chair|office|stool/i.test(n.getAttr('skuId')||'');
    if(g.hasName('modular')){ const b=useBox(g); return layer.find('.sku').filter(n=>chair(n) && overlapsRect(boxOf(n), b)); }
    if(!/desk|study/i.test(g.getAttr('skuId')||'')) return [];
    const c=b=>({ x:b.x+b.w/2, y:b.y+b.h/2 }), a=c(boxOf(g)); return layer.find('.sku').filter(n=>{ if(!chair(n)) return false; const p=c(boxOf(n)); return Math.hypot(p.x-a.x, p.y-a.y)<3.5*FT; }); };
  // a chair carried with its desk that the move left outside the room, in another piece or on a bed's floor: the nearest
  // free floor, else out (22 Oct 2026: a standing desk moved to a wall, and its office chair ended past it, outside)
  const settleChairs = (chairs, room) => chairs.forEach(c=>{ if(!c.getLayer()) return; const b=boxOf(c), floor=floorOf(room);
    const inRoom=floor.some(R=>b.x>=R.x-2 && b.y>=R.y-2 && b.x+b.w<=R.x+R.w+2 && b.y+b.h<=R.y+R.h+2);
    const others=[...layer.find('.modular').filter(g=>!flatMod(g)), ...layer.find('.sku').filter(x=>x!==c && !x.getAttr('prop') && !((x.getAttr('mountFt')||0)>1.5))].map(useBox);
    const clash=others.some(o=>b.x<o.x+o.w-2 && b.x+b.w>o.x+2 && b.y<o.y+o.h-2 && b.y+b.h>o.y+2);
    if(inRoom && !clash && !bedsIn(room).some(bd=>bedWays(bd).some(w=>overlapsRect(b, w.r)))) return;
    if(!spotClear(c, room)) c.destroy(); });
  const nameN = n => String(n.hasName('modular') ? ((MODULES[n.getAttr('modType')]||{}).n || 'unit') : ((SKUS[n.getAttr('skuId')]||{}).name || 'piece')).replace(/,.*$/, '').replace(/\s*\(.*$/, '').toLowerCase();
  const listOf = a => a.length>1 ? a.slice(0, -1).join(', ')+' and '+a[a.length-1] : a[0];
  // what stands on the floor round a room's beds moves off it, else comes out (its chair with a study table); notes say so
  function clearBedWays(room){
    const name=room.getAttr('roomLabel')||'Bedroom', moved=[], out=[], seen=new Set(), A=+(bedAround()/FT).toFixed(1);
    bedsIn(room).forEach(bed=>{ for(let k=0; k<16; k++){
      const hit=bedBlocks(room, bed).find(x=>x.by!=='wall' && !seen.has(x.by) && movable(x.by)); if(!hit) break; const n=hit.by; seen.add(n);
      const chairs=chairsAt(n), from=chairs.map(c=>({ c, x:c.x(), y:c.y() })), g0={ x:n.x(), y:n.y() };
      if(n.hasName('modular') ? slideClear(n, room) : spotClear(n, room)){ from.forEach(f=>f.c.position({ x:f.x+n.x()-g0.x, y:f.y+n.y()-g0.y })); settleChairs(chairs, room); moved.push(nameN(n)); }
      else { chairs.forEach(c=>c.destroy()); out.push(nameN(n)); n.destroy(); } } });
    // then the way to each bed from the door: a piece that shuts it off (a desk at the bed's corner, against the wall)
    // moves where the way stays open, else comes out
    const parts=window.SCSpace ? SCSpace.of(room) : [room], wayMoved=[], wayOut=[];
    bedsIn(room).forEach(bed=>{ for(let k=0; k<6 && !bedReached(room, bed); k++){
      const cand=[...layer.find('.sku').filter(n=>parts.includes(roomOf(n)) && n!==bed && !isBedSku(n.getAttr('skuId')) && !isBedsideN(n) && !n.getAttr('prop') && !((n.getAttr('mountFt')||0)>1.5)),
        ...layer.find('.modular').filter(g=>parts.includes(roomOf(g)) && seated(g))];
      const n=cand.find(x=>{ x.setAttr('_walkSkip', true); const open=bedReached(room, bed); x.setAttr('_walkSkip', false); return open; }); if(!n) break;
      const reach=()=>bedReached(room, bed), chairs=chairsAt(n), from=chairs.map(c=>({ c, x:c.x(), y:c.y() })), g0={ x:n.x(), y:n.y() };
      if(n.hasName('modular') ? slideClear(n, room, reach) : spotClear(n, room, reach)){ from.forEach(f=>f.c.position({ x:f.x+n.x()-g0.x, y:f.y+n.y()-g0.y })); settleChairs(chairs, room); wayMoved.push(nameN(n)); }
      else { chairs.forEach(c=>c.destroy()); wayOut.push(nameN(n)); n.destroy(); } } });
    if(moved.length) note(`${name}: the ${listOf(moved)} moved, so the bed keeps ${A} ft of floor along both sides and at its foot.`);
    if(out.length) note(`${name}: the ${listOf(out)} left out: no place in the room keeps ${A} ft of floor round the bed.`);
    if(wayMoved.length) note(`${name}: the ${listOf(wayMoved)} moved, so the way from the door reaches both sides of the bed.`);
    if(wayOut.length) note(`${name}: the ${listOf(wayOut)} left out: it shut the way from the door to a side of the bed.`);
    return { moved:moved.concat(wayMoved), out:out.concat(wayOut) };
  }
  // the way to a bed from its room's door, to each side and its foot: the strips' own width is bedBlocks', so here a way
  // through half a foot narrower (the walkway grid's quarter-foot cells take up to that much off a gap)
  function bedReached(room, bed){
    const parts=window.SCSpace ? SCSpace.of(room) : [room], g=circulation(parts), w=Math.max(1.5, bedAround()/FT-0.5);
    const door=parts.flatMap(P=>openingsOf(P).filter(o=>o.getAttr('openType')==='door').map(o=>[P, o])).sort(([P, o], [Q, q])=>{ const kind=(R, x)=>{ const s=x.getAttr('side'), c=x.getAttr('off'), bx=H(s) ? R.x()+c : s==='L' ? R.x()-6 : R.x()+R.width()+6, by=!H(s) ? R.y()+c : s==='T' ? R.y()-6 : R.y()+R.height()+6;
      const to=layer.find('.room').find(r=>!parts.includes(r) && bx>=r.x() && bx<=r.x()+r.width() && by>=r.y() && by<=r.y()+r.height()); return to && /toilet|bath|balcony|dress/.test(to.getAttr('rtype')||'') ? 1 : 0; }; return (isOpen(o) ? 2 : 0)-(isOpen(q) ? 2 : 0) || kind(P, o)-kind(Q, q); })[0]   // a real door before an open edge between parts of the room (15 Nov 2026: Evergreen D1's Bedroom 2, entered by its strip, measured from the open edge, where a bedside stood);
    if(!door) return true;
    const [P, o]=door, R=rectOf(P), s=o.getAttr('side'), c=o.getAttr('off'), [nX, nY]=NORMAL[s];
    const from={ x:(H(s) ? R.x+c : s==='L' ? R.x : R.x+R.w)+nX*1.5*FT, y:(H(s) ? (s==='T' ? R.y : R.y+R.h) : R.y+c)+nY*1.5*FT };
    // one clear way reached from the door is enough (PD, 13 Dec 2026, bedShort above); no clear way is bedShort's to say
    const seen=g.reach(from, w), ways=clearWays(room, bed); return !ways.length || ways.some(x=>g.at(seen, { x:x.r.x+x.r.w/2, y:x.r.y+x.r.h/2 }));
  }
  // after everything is laid (js/rules_complete.js): each bedroom's bed slid along its wall where a wall or a wardrobe
  // takes the floor round it, and what stands there moved or taken out
  function clearBeds(only){
    const done=[];
    layer.find('.room').filter(r=>r.getAttr('rtype')==='bed' && (!only || (window.SCSpace ? SCSpace.of(only) : [only]).includes(r))).forEach(room=>{
      const beds=bedsIn(room).filter(b=>roomOf(b)===room); if(!beds.length) return;
      // a slide only where it gives the bed more of its floor and puts it in no door's swing or wardrobe's front
      beds.forEach(bed=>{ const F=bedFit(room, bed), w0=F.fixedWays(), c0=F.cost()-(F.clashes([bed]).length ? 0 : 10*w0); if(!w0) return; F.bestShift();
        if(F.shifted() && (F.fixedWays()>=w0 || F.cost()-(F.clashes([bed]).length ? 0 : 10*F.fixedWays())>c0)) F.move(-F.shifted()*FT);
        else if(F.shifted()) note(`${room.getAttr('roomLabel')||'Bedroom'}: the bed sits ${Math.abs(F.shifted())} ft along its wall, to keep the floor round it.`);
        const G=bedFit(room, bed); if(G.fixedWays()) slidingForWays(room, bed, G); });
      const r=clearBedWays(room); if(r.moved.length || r.out.length) done.push(room.getAttr('roomLabel')); });
    return done;
  }

  // the floor round the bed against a wall, a hinged wardrobe's front the other side of it: sliding shutters, which need
  // less in front, where the bed can then slide to keep its floor (PD, 22 Oct 2026: walking space all round a bed); true
  // when the wardrobe became sliding
  function slidingForWays(room, bed, F){
    const S=RULES.small; if(!F.fixedWays() || !F.wards().some(g=>!F.sliding(g))) return false;
    // the bed clear of every swing and front and keeping its floor (a bedside in the way comes out, as ever)
    const T=bedFit(room, bed, { allSliding:true }); T.bestShift(); const ok=!T.fixedWays() && !T.clashes([bed]).length;
    const hit=ok ? F.wards().filter(g=>!F.sliding(g) && F.group().some(n=>overlapsRect(boxOf(n), frontOf(g, S.hingedFrontFt)))) : [];
    const crowded=F.wards().filter(g=>!F.sliding(g) && hit.some(c=>modSide(c)===modSide(g)));   // the whole hinged run on that wall
    const wasMm=Math.round(crowded.filter(g=>!/Filler$/.test(roleOf(g))).reduce((t, g)=>t+(g.getAttr('wft')||MODULES[g.getAttr('modType')].wFt), 0)*304.8);
    const sg=crowded.length ? toSliding(room, crowded) : null;
    if(sg){ note(`${room.getAttr('roomLabel')||'Bedroom'}: a sliding wardrobe (${Math.round((sg.getAttr('wft')||MODULES[sg.getAttr('modType')].wFt)*304.8)} mm, in place of ${wasMm} mm of hinged), so the bed keeps ${+(bedAround()/FT).toFixed(1)} ft of floor along both sides: hinged shutters need ${S.hingedFrontFt} ft in front.`); F.bestShift(); return true; }
    T.move(-T.shifted()*FT); return false;
  }
  // a bed's fit in its room: what it, its bedsides and the floor round it must keep clear, and the slide along its wall
  // that does that best (bedroomRules, and clearBeds after the rest of the design)
  function bedFit(room, bed, opt){
    const S=RULES.small, R=rectOf(room), axis=H(headOf(bed)) ? 'x' : 'y', allSliding=!!(opt && opt.allSliding);
    // the bed's bedsides: beside it (even one pushed through a wall by the old nightstand placing, which never checks fit)
    const near=(n,d)=>{ const p=boxOf(bed), q=boxOf(n); return q.x<p.x+p.w+d && q.x+q.w>p.x-d && q.y<p.y+p.h+d && q.y+q.h>p.y-d; };
    const bedsides=()=>layer.find('.modular').filter(g=>roleOf(g)==='bedside' && near(g, FT)).concat(layer.find('.sku').filter(n=>n.getAttr('skuId')==='nightstand' && near(n, FT)));
    const wards=()=>layer.find('.modular').filter(g=>/^wardrobe/.test(roleOf(g)) && onFloorMod(g) && roomOf(g)===room), sliding=g=>/Sliding/.test(roleOf(g));
    // what stays clear: a swing door's quarter circle, 3 ft in front of a sliding door or an opening, a wardrobe's front
    const swings=(room.openings||[]).filter(o=>o.getAttr('openType')==='door' && !o.getAttr('slide') && !isOpen(o));
    const fronts=()=>(room.openings||[]).filter(o=>o.getAttr('openType')==='door' && (o.getAttr('slide') || isPassage(o))).map(o=>{ const s=o.getAttr('side'), c=o.getAttr('off'), w=o.getAttr('wpx'), d=3*FT;
      return H(s) ? { x:R.x+c-w/2, y: s==='T'?R.y:R.y+R.h-d, w, h:d } : { x: s==='L'?R.x:R.x+R.w-d, y:R.y+c-w/2, w:d, h:w }; });
    // (allSliding: as if every wardrobe had sliding shutters, to see whether making them so would give the bed its floor)
    const zones=()=>fronts().concat(wards().map(g=>frontOf(g, sliding(g) || allSliding ? S.slidingFrontFt : S.hingedFrontFt)));
    const solid=()=>layer.find('.modular').filter(g=>roomOf(g)===room && roleOf(g)!=='bedside' && onFloorMod(g)).map(boxOf);
    const inRoom=b=>{ const t=0.2*FT; return b.x>=R.x-t && b.y>=R.y-t && b.x+b.w<=R.x+R.w+t && b.y+b.h<=R.y+R.h+t; };   // flush to a wall is in
    const tol=S.fitTolFt*FT, less=z=>({ x:z.x+tol, y:z.y+tol, w:z.w-2*tol, h:z.h-2*tol });
    const clashes=list=>{ const Z=zones().map(less), M=solid(); return list.filter(n=>{ const b=boxOf(n); return !inRoom(b) || swings.some(o=>inSwing(less(b), room, o)) || Z.some(z=>overlapsRect(b,z)) || M.some(m=>overlapsRect(b,m)); }); };
    const group=()=>[bed, ...bedsides()], rug=layer.find('.rug').find(u=>roomOf(u)===room && overlapsRect(boxOf(u), boxOf(bed)));
    let shifted=0; const move=d=>{ group().forEach(n=>n[axis](n[axis]()+d)); if(rug) rug[axis](rug[axis]()+d); };
    // the floor round the bed against a wall or a unit that stays (a loose piece there moves instead: clearBedWays)
    const fixedWays=()=>bedShort(room, bed).filter(x=>x.by==='wall' || !movable(x.by)).length;
    // (the floor round it counts only once the bed itself is clear: a bed that can't clear a swing or a front stays where
    // it fits best, not slid into another for more floor, 22 Oct 2026 on Lakeside's Bedroom 3 with a king)
    const cost=()=>{ const c=clashes(group()); return c.includes(bed) ? 100 + c.length : c.length + 10*fixedWays(); };
    const bestShift=()=>{ let best={ s:0, v:cost() };
      for(let k=1; best.v && k<=S.bedShiftFt/0.25; k++) for(const s of [k*0.25, -k*0.25]){ move(s*FT); const v=cost(); move(-s*FT); if(v<best.v){ best={ s, v }; if(!v) break; } }
      if(best.s){ move(best.s*FT); shifted+=best.s; } return best; };
    return { S, R, bedsides, wards, sliding, swings, clashes, group, cost, bestShift, fixedWays, inRoom, move, shifted:()=>shifted };
  }
  function bedroomRules(){
    const S=RULES.small;
    layer.find('.room').filter(r=>r.getAttr('rtype')==='bed').forEach(room=>{
      const bed=layer.find('.sku').find(n=>isBedSku(n.getAttr('skuId')) && roomOf(n)===room); if(!bed) return;
      const name=room.getAttr('roomLabel')||'Bedroom', F=bedFit(room, bed), { R, bedsides, wards, sliding, swings, clashes, group, bestShift, inRoom }=F;
      // a small bedroom keeps one bedside: in the room, on the side away from the door (the other side is the way to the bed)
      if(SMALL.bedroom(room)){ const bs=bedsides();
        if(bs.length>S.bedsides){ const D=swings.map(o=>{ const s=o.getAttr('side'), c=o.getAttr('off'); return H(s) ? { x:R.x+c, y: s==='T'?R.y:R.y+R.h } : { x: s==='L'?R.x:R.x+R.w, y:R.y+c }; });
          const far=n=>{ const b=boxOf(n); return D.length ? Math.min(...D.map(d=>Math.hypot(b.x+b.w/2-d.x, b.y+b.h/2-d.y))) : 0; }, inside=n=>inRoom(boxOf(n)) ? 1 : 0;
          bs.sort((p,q)=>(inside(q)-inside(p)) || (far(q)-far(p))).slice(S.bedsides).forEach(n=>n.destroy());
          note(`${name} (small): one bedside, on the side away from the door; the other side stays the way to the bed.`); } }
      let b=bestShift();
      if(b.v){                                                                          // hinged shutters the bed crowds: sliding ones
        const crowded=wards().filter(g=>!sliding(g) && group().some(n=>overlapsRect(boxOf(n), frontOf(g, S.hingedFrontFt))));
        if(crowded.length && toSliding(room, crowded)){ note(`${name}: a sliding wardrobe: hinged shutters need ${S.hingedFrontFt} ft in front, and the bed leaves less.`); b=bestShift(); }
      }
      // the floor round the bed against a wall, a hinged wardrobe's front the other side of it: sliding shutters, which need
      // less in front, where the bed can then slide to keep its floor (PD, 22 Oct 2026: walking space all round a bed)
      slidingForWays(room, bed, F);
      const out=clashes(bedsides()); out.forEach(n=>n.destroy());
      if(out.length){ note(`${name}: ${out.length>1 ? 'both bedsides' : 'one bedside'} left out: no place beside the bed clear of the door and the wardrobe.`); if(clashes([bed]).length) bestShift(); }
      if(F.shifted()) note(`${name}: the bed sits ${Math.abs(F.shifted())} ft off where it was laid, to keep the door${wards().length ? ' and the wardrobe' : ''} clear${F.fixedWays() ? '' : ' and the floor round the bed'}.`);
      if(clashes([bed]).length) note(`${name}: the bed is in a door's swing or a wardrobe's front: move it by hand.`);
      // the floor round the bed (PD, 22 Oct 2026): what stands there moves off it, else comes out
      clearBedWays(room);
      // a smaller bed where this one cannot keep its floor (23 Nov 2026: Lakeside's 12 ft Bedroom 2, wardrobes along one wall,
      // a 5.5 ft queen stood 1.9 ft off the wall to keep 2.5 ft before the wardrobes): the widest narrower bed that does, its
      // own design first
      // (and where the bed itself stands in a wardrobe's front or a door's swing: since one clear way is enough, 13 Dec 2026,
      // the floor round it no longer asks for this, and a queen was left before Lakeside's Bedroom 2 wardrobes)
      if(F.fixedWays() || clashes([bed]).length){ const was=bed.getAttr('skuId'), w0=(SKUS[was]||{}).w||0, word=String((SKUS[was]||{}).name||'').split(/[\s,-]+/)[0].toLowerCase();
        const cands=Object.keys(SKUS).filter(id=>id!==was && isBedSku(id) && !SKUS[id].closed && !SKUS[id].discontinued && (SKUS[id].w||0)<w0-0.15 && (SKUS[id].w||0)>=4.4
          && !/single|kid|child|bunk|junior|cot|crib/i.test(String(SKUS[id].name||'')+' '+String((((typeof SKU_META!=='undefined' && SKU_META[id])||{}).hl||{}).category||'')))   // (a double or a queen, never a child's)
          .sort((p,q)=>(SKUS[q].w-SKUS[p].w) || ((String(SKUS[q].name||'').toLowerCase().startsWith(word) ? 1 : 0)-(String(SKUS[p].name||'').toLowerCase().startsWith(word) ? 1 : 0)))
          .filter((id, i, all)=>!all.slice(0, i).some(x=>Math.abs(SKUS[x].w-SKUS[id].w)<0.05)).slice(0, 8);   // (one a width, widest first)
        const at0={ x:bed.x(), y:bed.y() }; let kept=null; for(const id of cands){ const g=placeSkuAt(id, at0.x, at0.y, bed.rotation()); if(!g) continue; bed.visible(false); bed.position({ x:-1e4, y:-1e4 });
          const G=bedFit(room, g); G.bestShift(); if(!G.fixedWays() && !G.clashes([g]).length){ kept=g; break; } g.destroy(); bed.position(at0); bed.visible(true); }
        if(kept){ bed.destroy(); note(`${name}: a ${String((SKUS[kept.getAttr('skuId')]||{}).name||'smaller bed').replace(/,.*$/, '')} in place of the ${String((SKUS[was]||{}).name||'bed').replace(/,.*$/, '')}, so the bed keeps its floor all round.`); }
        else note(`${name}: the bed keeps less than ${+(bedAround()/FT).toFixed(1)} ft of floor along a side or at its foot (a wall or the wardrobe): a smaller bed, or a hand check.`); }
    });
  }

  // ---------------- the foyer: a shoe rack by the main door ----------------
  // a swing door sweeps a quarter circle from its hinge, not the whole square in front of it: in a small foyer that
  // difference is the wall beside the door, where the shoe rack goes
  function inSwing(b, room, o){
    if(o.getAttr('openType')!=='door' || o.getAttr('slide') || isOpen(o) || o.getAttr('swing')==='out') return false;
    const R=rectOf(room), s=o.getAttr('side'), c=o.getAttr('off'), w=o.getAttr('wpx'), hs=o.getAttr('hinge')==='end' ? 1 : -1;
    const hx = H(s) ? R.x+c+hs*w/2 : (s==='L' ? R.x : R.x+R.w), hy = H(s) ? (s==='T' ? R.y : R.y+R.h) : R.y+c+hs*w/2;
    const sq = H(s) ? { x:R.x+c-w/2, y: s==='T' ? R.y : R.y+R.h-w, w, h:w } : { x: s==='L' ? R.x : R.x+R.w-w, y:R.y+c-w/2, w, h:w };
    const x0=Math.max(b.x, sq.x), y0=Math.max(b.y, sq.y), x1=Math.min(b.x+b.w, sq.x+sq.w), y1=Math.min(b.y+b.h, sq.y+sq.h);
    if(x1<=x0 || y1<=y0) return false;
    return Math.hypot(Math.max(x0, Math.min(hx, x1))-hx, Math.max(y0, Math.min(hy, y1))-hy) < w;
  }
  function foyerShoeRack(sp){
    const id=hlPick('shoeRack'); if(!id) return;
    layer.find('.room').filter(r=>r.getAttr('rtype')==='vestibule').forEach(VB=>{
      if(layer.find('.modular').some(g=>roomOf(g)===VB && roleOf(g)==='shoeRack')) return;
      const def=MODULES[id], w=def.wFt*FT, d=def.depthFt*FT, R=rectOf(VB), i=WALL_HALF, doors=(VB.openings||[]);
      const main=doors.find(o=>o.getAttr('openType')==='door' && !isOpen(o)), mc=main && (H(main.getAttr('side')) ? { x:R.x+main.getAttr('off'), y:main.getAttr('side')==='T'?R.y:R.y+R.h } : { x:main.getAttr('side')==='L'?R.x:R.x+R.w, y:R.y+main.getAttr('off') });
      const cands=[];
      ['T','B','L','R'].forEach(side=>{
        const depth=H(side)?R.h:R.w, facesOpen=openSide(VB, oppSide(side)); if(depth-d-2*i < (facesOpen ? 1.5 : RULES.clear.minWalkway)*FT) return;
        const start=H(side)?R.x:R.y, L=H(side)?R.w:R.h, occ=openingSpans(VB, side, null).map(([a,b])=>[a-4, b+4]);
        for(let c=i+w/2; c<=L-i-w/2+0.5; c+=0.25*FT){
          if(occ.some(([a,b])=>c+w/2>a && c-w/2<b)) continue;
          const box = H(side) ? { x:start+c-w/2, y: side==='T'?R.y+i:R.y+R.h-i-d, w, h:d } : { x: side==='L'?R.x+i:R.x+R.w-i-d, y:start+c-w/2, w:d, h:w };
          if(doors.some(o=>inSwing(box, VB, o))) continue;
          if(layer.find('.modular').some(m=>overlapsRect(boxOf(m), box))) continue;
          cands.push({ side, c, score: mc ? Math.hypot(box.x+box.w/2-mc.x, box.y+box.h/2-mc.y) : 0 });
        }
      });
      cands.sort((p,q)=>p.score-q.score);
      const check = sp && sp.rooms.includes(VB), before = check ? walkLevels(sp) : null;
      for(const c of cands){ const g=placeModAt(id, VB, c.side, c.c); if(!g) continue; if(!check || keepIfClear(g, before, sp, true)){ asCustomer(g); note(`${VB.getAttr('roomLabel')||'Foyer'}: a shoe rack beside the main door, clear of its swing.`); return; } }
    });
  }

  // ---------------- a small kitchen's fridge ----------------
  // no run end in a small kitchen takes the fridge: it stands on a free wall near the kitchen instead, in the kitchen,
  // then the utility next to it, then the dining area beside it: clear of windows, doors and their swings, with walking
  // room in front, and the smaller fridge before none
  // (force: any kitchen, for the design check's fix of a fridge left in a door's swing, js/design_check.js, 15 Nov 2026)
  function fridgeOutside(K, sp, force){
    if(!K || (!force && (!SMALL.kitchen(K) || layer.find('.sku').some(n=>n.getAttr('fridgeBay'))))) return;
    const A=window.HL_APPLIANCES||{}, ids=['fridge2D','fridge1D'].map(r=>A[r]).filter(id=>id && SKUS[id]); if(!ids.length) return;
    const nb=neighborsAll(K).map(n=>n.node), kc={ x:K.x()+K.width()/2, y:K.y()+K.height()/2 };
    const where=[{ room:K, rank:0 }].concat(nb.filter(r=>/utility|service/.test(r.getAttr('rtype')||'')).map(r=>({ room:r, rank:1 })),
      sp && sp.din ? nb.filter(r=>sp.rooms.includes(r)).map(r=>({ room:r, rank:2, zone:sp.din })) : []);
    for(const id of ids){
      const s=SKUS[id], w=s.w*FT, d=s.d*FT, cands=[];
      where.forEach(({ room, rank, zone })=>{ const R=rectOf(room), i=WALL_HALF+2, doors=(room.openings||[]);
        const fronts=doors.filter(o=>o.getAttr('openType')==='door' && (o.getAttr('slide') || isPassage(o))).map(o=>{ const sd=o.getAttr('side'), c=o.getAttr('off'), ow=o.getAttr('wpx'), f=3*FT;
          return H(sd) ? { x:R.x+c-ow/2, y: sd==='T'?R.y:R.y+R.h-f, w:ow, h:f } : { x: sd==='L'?R.x:R.x+R.w-f, y:R.y+c-ow/2, w:f, h:ow }; });
        ['T','B','L','R'].forEach(side=>{
          const depth=H(side)?R.h:R.w; if(depth-d-2*i < RULES.clear.minWalkway*FT) return;
          const start=H(side)?R.x:R.y, L=H(side)?R.w:R.h, occ=openingSpans(room, side, null).map(([a,b])=>[a-4, b+4]);
          for(let c=i+w/2; c<=L-i-w/2+0.5; c+=0.25*FT){
            if(occ.some(([a,b])=>c+w/2>a && c-w/2<b)) continue;
            const box = H(side) ? { x:start+c-w/2, y: side==='T'?R.y+i:R.y+R.h-i-d, w, h:d } : { x: side==='L'?R.x+i:R.x+R.w-i-d, y:start+c-w/2, w:d, h:w };
            if(zone && !inside(box, zone, 2)) continue;
            if(doors.some(o=>inSwing(box, room, o)) || fronts.some(f=>overlapsRect(box, f))) continue;
            if([...layer.find('.modular'), ...layer.find('.sku')].some(m=>!m.getAttr('prop') && overlapsRect(boxOf(m), box))) continue;
            cands.push({ room, side, box, score:rank*100 + ft(Math.hypot(box.x+box.w/2-kc.x, box.y+box.h/2-kc.y)) });
          }
        });
      });
      cands.sort((p,q)=>p.score-q.score);
      const before = sp ? walkLevels(sp) : null;
      for(const c of cands){
        addSku(id, false); const g=layer.find('.sku').slice(-1)[0];
        g.rotation({ T:0, B:180, L:270, R:90 }[c.side]); g.position({ x:c.box.x+c.box.w/2, y:c.box.y+c.box.h/2 }); g.setAttr('fridgeBay', true);
        if(sp && sp.rooms.includes(c.room) && !keepIfClear(g, before, sp)) continue;
        const k=notes.findIndex(t=>/no run end left for a fridge bay/.test(t)); if(k>=0) notes.splice(k, 1);
        const away=Math.round(ft(dist(c.box, rectOf(K)))*2)/2;
        note(`Kitchen (small): no run end takes the fridge, so the ${(s.name||'fridge').split(',')[0]} stands ${c.room===K ? 'on a free kitchen wall' : `on a ${(c.room.getAttr('roomLabel')||'next room').toLowerCase()} wall${away ? `, ${away} ft from the kitchen` : ', next to the kitchen'}`}, clear of the doors and windows.`);
        return g;
      }
    }
  }

  // ---------------- every living room furnished ----------------
  // PD, 7 Nov 2026: "There are spaces that we're leaving blank, like the sofa". The rules above plan one living space (the
  // largest) with one sitting and one dining set; a plan's other living rooms each get theirs too: a part of an open space
  // big enough for a sitting of its own (Prestige Pine Forest's Living, beside the Family area that took the TV), a living
  // room apart from the first, and a dining room whose space has no dining set. Each is laid as the first one is (its sofa
  // and a TV across where a wall takes one, every walkway kept), the largest first. The sizes are SKU Creator's to send
  // (sc.space.extraSitting); this copy stands in until a release does
  const EXTRA = RULES.extraSitting || { minSideFt:9, minSqft:120, diningMinSideFt:7, diningMinSqft:60 };
  const seatRe=/sofa|sectional/i, dineRe=/dining/i;
  const standing=(P, re)=>layer.find('.sku').some(n=>!n.getAttr('prop') && re.test(n.getAttr('skuId')||'') && roomOf(n)===P);
  // the parts of one room are named alike ("Living cum dining", "Living cum dining (2)"): one room, one sitting (7 Nov
  // 2026: the L of Lakeside's living cum dining took a second sitting, and its TV panel went over the first one's)
  const roomParts=P=>layer.find('.room').filter(r=>isLivingType(r) && baseName(r)===baseName(P));
  // a part the sitting's TV unit stands in is the sitting's too (7 Nov 2026: on the open-kitchen 3 BHK the sofa stands in the
  // Dining facing its TV in the Living cum dining, which took a second sitting, its TV panel over the first)
  const tvIn=R=>layer.find('.modular').some(g=>roomOf(g)===R && /^(tv|living(Base|Top))/.test((((MODULES[g.getAttr('modType')]||{}).hl)||{}).role||''));
  const usedPart=P=>roomParts(P).some(R=>standing(R, seatRe) || standing(R, dineRe) || tvIn(R)) || layer.find('.sku').some(n=>!n.getAttr('prop') && typeof isBedSku==='function' && isBedSku(n.getAttr('skuId')) && roomOf(n)===P);
  const roleOfRoom=P=>{ const n=nameOf(P), lv=/\b(living|lounge|drawing|family)\b/.test(n), dn=/\bdining\b/.test(n); return lv && dn ? 'both' : dn ? 'dine' : 'sit'; };
  // one part planned on its own, its walkways those of the space it stands in
  function planPart(P, main, role){
    const inMain=!!main && main.parts.includes(P), space=spaceOf(P), carpet=homeCarpet();
    const rooms=inMain ? main.rooms : [...new Set(space.flatMap(p=>groupOf(p)).concat(space))];
    const base={ LV:P, parts:[P], rooms, carpet, compact:compactAt(carpet), has:n=>roomOf(n)===P };
    Object.assign(base, inMain ? { landing:main.landing, wayIn:main.wayIn||[], wayZones:main.wayZones||[], mouthZones:main.mouthZones||[] } : doorPlan(base));
    let sit=rectOf(P), din=null, split=null;
    if(role==='dine'){ din=sit; sit=null; }
    else if(role==='both' && !space.some(p=>standing(p, dineRe))){ split=splitLiving(P); sit=split.sit; din=split.din; }
    const sqft=sit ? ft(sit.w)*ft(sit.h) : 0, row=sit ? Object.assign({}, RULES.sitting.find(c=>sqft<c.underSqft) || RULES.sitting[RULES.sitting.length-1]) : null;
    return Object.assign(base, { room:P, DN:din ? P : null, sit, din, split, sqft, row, recipe:'zones', open:false });
  }
  // a living space as the rules plan one, for laying a piece after the rest: the main one as planned, another with its own
  // walkways and way in
  function spaceBase(space, main){
    if(main && main.parts && space.includes(main.parts[0])) return main;
    const carpet=homeCarpet(), rooms=[...new Set(space.flatMap(p=>groupOf(p)).concat(space))];
    const base={ LV:space[0], parts:space, rooms, carpet, compact:compactAt(carpet), has:n=>space.includes(roomOf(n)) };
    return Object.assign(base, doorPlan(base));
  }
  // a dining set where the floor the sitting left takes one (PD, 26 Oct 2026: the TV first, on the longest wall, "and then
  // this sofa and everything else behind or around it"; 7 Nov 2026: a visitor's living and dining is never left without its
  // table where one fits): the largest set, 2 ft round it, standing on nothing, in front of no door (case 3: nor a balcony's
  // sliding door), clear of the main door's floor and the way in, keeping every walkway; in the part named for the dining
  // first, then near the kitchen
  function diningAfter(base){
    const before=walkLevels(base), got=diningSearch(base, before); if(got) return got;
    // a sofa standing free toward its TV, as far as the view and the floor in front of the TV allow, for the floor behind it
    // (7 Nov 2026: Southern Star's C2, a 20 x 12 ft living and dining: the sofa 11 ft from its TV left 6 ft behind it)
    let sl=slideSitting(base); if(!sl) return null;
    if(!narrows(before, base)){ const g2=diningSearch(base, before); if(g2){ note(`Sitting area: the sofa and its table brought ${Math.round(sl.by/FT*2)/2} ft nearer the TV, for the dining set behind it.`); return g2; } }
    // a small living space keeps its sofa near the TV all the same, the floor behind it free (PD, 13 Dec 2026: "This sofa
    // needn't be that far from the TV console. It can be in front"), as near as keeps every walkway and stays out of every
    // door's swing (the main bedroom's door swung over a 2-seater brought the whole way)
    if(base.smallLv){
      const sofaIn=()=>layer.find('.sku').find(n=>!n.getAttr('prop') && seatRe.test(n.getAttr('skuId')||'') && base.parts.includes(roomOf(n)));
      const swung=()=>{ const s=sofaIn(); if(!s) return false; const b=boxOf(s); return base.parts.some(r=>(r.openings||[]).some(o=>inSwing(b, r, o))); };
      // a door's swing at one end: the sofa along its wall up to a foot the other way, still facing its TV
      const sideStep=()=>{ const s=sofaIn(); if(!s || !swung()) return true; const along=[0,180].includes(((Math.round(s.rotation())%360)+360)%360), at={ x:s.x(), y:s.y() };
        for(const k of [0.5, -0.5, 1, -1]){ s.position({ x:at.x+(along ? k*FT : 0), y:at.y+(along ? 0 : k*FT) });
          if(!swung() && base.parts.includes(roomOf(s)) && !narrows(before, base)) return true; }
        s.position(at); return false; };
      let by=sl.by;
      while(narrows(before, base) || !sideStep()){ sl.undo(); by-=FT/2; sl=by>=FT ? slideSitting(base, by) : null; if(!sl) return null; }
      note(`Sitting area: the sofa and its table brought ${Math.round(sl.by/FT*2)/2} ft nearer the TV, the floor behind it free.`); return null; }
    sl.undo(); return null;
  }
  // the sitting group (the sofa, its tables and chair, the rug under them) slid toward its TV: no nearer than the view's
  // minimum (RULES.tv.unitMinFt) and the floor kept in front of the TV unit (RULES.clear.inFrontOfTv)
  function slideSitting(base, want){
    const parts=base.parts, sofa=layer.find('.sku').find(n=>!n.getAttr('prop') && seatRe.test(n.getAttr('skuId')||'') && parts.includes(roomOf(n))); if(!sofa) return null;
    const faces={ 0:'B', 90:'L', 180:'T', 270:'R' }[((Math.round(sofa.rotation())%360)+360)%360]; if(!faces) return null;
    const tv=layer.find('.modular').find(g=>parts.includes(roomOf(g)) && /^tv/.test((((MODULES[g.getAttr('modType')]||{}).hl)||{}).role||'')); if(!tv) return null;
    const [dx, dy]={ T:[0,-1], B:[0,1], L:[-1,0], R:[1,0] }[faces], sb=boxOf(sofa), tb=boxOf(tv);
    const gapTo=b=>faces==='R' ? tb.x-(b.x+b.w) : faces==='L' ? b.x-(tb.x+tb.w) : faces==='B' ? tb.y-(b.y+b.h) : b.y-(tb.y+tb.h);
    // the sofa's band toward the TV: what stands in it moves with it
    const band=H(faces) ? { x:sb.x-3*FT, y:Math.min(sb.y, tb.y), w:sb.w+6*FT, h:Math.abs((faces==='B' ? tb.y : sb.y+sb.h)-(faces==='B' ? sb.y : tb.y+tb.h))+sb.h }
      : { x:Math.min(sb.x, tb.x), y:sb.y-3*FT, w:Math.abs((faces==='R' ? tb.x : sb.x+sb.w)-(faces==='R' ? sb.x : tb.x+tb.w))+sb.w, h:sb.h+6*FT };
    const group=[sofa].concat(layer.find('.sku').filter(n=>n!==sofa && !n.getAttr('prop') && !dineRe.test(n.getAttr('skuId')||'') && /coffee|side_table|accent|chair|pouf/i.test(n.getAttr('skuId')||'') && overlapsRect(boxOf(n), band)));
    const rugs=layer.find('.rug').filter(g=>overlapsRect(boxOf(g), band));
    const room=Math.min(gapTo(sb)-unitMin(base)*FT, ...group.slice(1).map(n=>gapTo(boxOf(n))-RULES.clear.inFrontOfTv*FT));
    const step=want!=null ? FT/10 : FT/2, by=want!=null ? Math.min(Math.floor(room/step)*step, Math.ceil(want/step)*step) : Math.floor(room/step)*step; if(by<(want!=null ? step : FT)) return null;
    const all=group.concat(rugs), at=all.map(n=>({ x:n.x(), y:n.y() }));
    all.forEach(n=>n.position({ x:n.x()+dx*by, y:n.y()+dy*by }));
    return { by, undo:()=>all.forEach((n, i)=>n.position(at[i])) };
  }
  // the walkway goes behind the sofa, never in front of it (PD, 11 Dec 2026, on Evergreen F2: "move the three-seater sofa a
  // little ahead, closer to the TV, so that there is walking space to the passage between the sofa and the dining table
  // ... the walking space is always behind the sofa, not in front of the sofa. In front of the sofa, you use the walking
  // space to only sit"): a sofa standing free with the dining set behind it and less than the walkway's aim between them
  // slides toward its TV with its table, chair and rug, as far as the TV's distances allow and no further than the
  // walkway needs; undone if any walkway narrows for it
  function walkBehindSofa(sp){
    const parts=sp.parts || [sp.room], inSp=n=>parts.includes(roomOf(n));
    const sofa=layer.find('.sku').find(n=>!n.getAttr('prop') && /sofa3|sofa_3|3 ?seat|sectional/i.test((n.getAttr('skuId')||'')+' '+((SKUS[n.getAttr('skuId')]||{}).name||'')) && inSp(n))
      || layer.find('.sku').find(n=>!n.getAttr('prop') && seatRe.test(n.getAttr('skuId')||'') && inSp(n));
    const table=layer.find('.sku').find(n=>!n.getAttr('prop') && dineRe.test(n.getAttr('skuId')||'') && inSp(n)); if(!sofa || !table) return null;
    const faces={ 0:'B', 90:'L', 180:'T', 270:'R' }[((Math.round(sofa.rotation())%360)+360)%360]; if(!faces) return null;
    const sb=boxOf(sofa), db=boxOf(table), across=H(faces) ? Math.min(sb.x+sb.w, db.x+db.w)-Math.max(sb.x, db.x) : Math.min(sb.y+sb.h, db.y+db.h)-Math.max(sb.y, db.y);
    if(across<=0) return null;                                                                   // the set is not behind the sofa
    const gap=faces==='B' ? sb.y-(db.y+db.h) : faces==='T' ? db.y-(sb.y+sb.h) : faces==='R' ? sb.x-(db.x+db.w) : db.x-(sb.x+sb.w);
    // and as near its TV as the rules allow, to RULES.tv.nearFt from the sofa's front to the TV's face (PD, 11 Dec 2026: "Move
    // the sofa further closer to the TV ... It can even be like 7 ft"; nearFt comes in catalogues from 11 Dec 2026, 7 until then)
    const tvN=layer.find('.sku').find(n=>inSp(n) && /(^|_)tv(_|$)|television/i.test(n.getAttr('skuId')||'') && !/unit|console|panel/i.test(n.getAttr('skuId')||''));
    const tvU=layer.find('.modular').find(g=>inSp(g) && /^tv/.test((((MODULES[g.getAttr('modType')]||{}).hl)||{}).role||''));
    const face=tvN || tvU, fb=face && boxOf(face), toTv=fb ? (faces==='B' ? fb.y-(sb.y+sb.h) : faces==='T' ? sb.y-(fb.y+fb.h) : faces==='R' ? fb.x-(sb.x+sb.w) : sb.x-(fb.x+fb.w)) : null;
    const nearer=toTv!=null && toTv>0 ? toTv-((RULES.tv||{}).nearFt || 7)*FT : 0;
    const need=Math.max(RULES.clear.walkway*FT-gap, nearer); if(gap<0 || need<=0) return null;
    // the most that keeps every walkway as wide as it was (11 Dec 2026, Evergreen F2: 0.8 ft brought the coffee table within
    // 2.85 ft of the TV unit, on the one 3 ft way from the foyer to the bedrooms' passage), a tenth of a foot less each try
    const before=walkLevels(sp), asWide=()=>{ const after=walkLevels(sp)||{}; return !narrows(before, sp) && Object.keys(before||{}).every(k=>(after[k]||0)>=before[k]); };
    let sl=null;
    for(let w=need; w>=FT/10-0.01; w-=FT/10){ sl=slideSitting(Object.assign({}, sp, { parts }), w); if(!sl) break; if(asWide()) break; sl.undo(); sl=null; }
    const slid=sl ? sl.by : 0;
    // still short of the aim: the dining set steps away from the sofa, half a foot at a time, while it keeps its 2 ft round
    // the table inside the space, off the doors and every walkway as wide
    let moved=0; const [ax, ay]={ B:[0,-1], T:[0,1], R:[-1,0], L:[1,0] }[faces], around=RULES.clear.aroundDining*FT;
    const inSpace=b=>{ const far=faces==='B' ? { x:b.x, y:b.y-around, w:b.w, h:around } : faces==='T' ? { x:b.x, y:b.y+b.h, w:b.w, h:around } : faces==='R' ? { x:b.x-around, y:b.y, w:around, h:b.h } : { x:b.x+b.w, y:b.y, w:around, h:b.h };
      return parts.some(p=>inside(far, rectOf(p), 2)); };
    while(gap+slid+moved < RULES.clear.walkway*FT-1 && moved < 2*FT){
      const x0=table.x(), y0=table.y(); table.position({ x:x0+ax*FT/2, y:y0+ay*FT/2 });
      if(!inSpace(boxOf(table)) || atDoor(table, sp) || atMouth(table, sp) || narrows(before, sp)){ table.position({ x:x0, y:y0 }); break; }
      moved+=FT/2; }
    if(!slid && !moved) return null;
    const ft1=v=>Math.round(v/FT*10)/10;
    note(`Sitting area: the walkway runs behind the sofa, not in front of it: ${[slid ? `the sofa and its table brought ${ft1(slid)} ft nearer the TV${toTv!=null ? ` (${ft1(toTv-slid)} ft from the TV)` : ''}` : '', moved ? `the dining set ${ft1(moved)} ft further from the sofa` : ''].filter(Boolean).join(', ')} (${ft1(gap+slid+moved)} ft between them).`);
    return { slid, moved };
  }
  function diningSearch(base, before){
    const parts=base.parts, around=RULES.clear.aroundDining*FT, cap=base.compact ? RULES.dining.compactMaxSeats : 6;
    const opens=openRects(openGrid(parts), parts, null, 5); if(!opens.length) return null;
    const solid=layer.find('.sku').filter(n=>!n.getAttr('prop') && !((n.getAttr('mountFt')||0)>=3) && parts.includes(roomOf(n))).map(boxOf)
      .concat(layer.find('.modular').filter(g=>!(((MODULES[g.getAttr('modType')]||{}).mountFt||0)>=4) && parts.includes(roomOf(g))).map(boxOf));
    const fronts=parts.flatMap(p=>doorFronts(p)), keep=[base.landing, ...(base.wayZones||[]), ...(base.mouthZones||[])].filter(Boolean);
    const view=laidView(parts); if(view) fronts.push(view);                                   // never between the sofa and the TV
    const K=layer.find('.room').find(r=>r.getAttr('rtype')==='kitchen');
    const named=Z=>parts.reduce((t,p)=>t+(/\bdining\b/.test(nameOf(p)) ? overlapArea(rectOf(p), Z) : 0), 0)/Math.max(1, Z.w*Z.h);
    for(const [id, n] of RULES.dining.sets){
      if(n>cap || !(id==='w_dining' ? (SIX||sku('w_dining')) : sku(id))) continue;
      if(id==='w_dining' && SIX) SKUS.w_dining=SIX;
      const cands=[];
      [0,90].forEach(rot=>{ const w=footW(id,rot)+2*around, h=footD(id,rot)+2*around;
        opens.forEach(Z=>{ if(w>Z.w+1 || h>Z.h+1) return;
          for(let x=Z.x; x<=Z.x+Z.w-w+FT/2; x+=FT/2) for(let y=Z.y; y<=Z.y+Z.h-h+FT/2; y+=FT/2){
            const D={ x:Math.min(x, Z.x+Z.w-w), y:Math.min(y, Z.y+Z.h-h), w, h }, core={ x:D.x+around, y:D.y+around, w:D.w-2*around, h:D.h-2*around };
            if(solid.some(b=>overlapsRect(b, D)) || fronts.some(z=>overlapsRect(z, D)) || keep.some(z=>overlapsRect(z, core))) continue;
            cands.push({ id, rot, D, score:named(D)*20 - (K ? ft(dist(D, rectOf(K))) : 0)*0.3 }); } }); });
      cands.sort((p,q)=>q.score-p.score);
      for(const c of cands.slice(0, 12)){
        const g=placeSkuAt(c.id, c.D.x+c.D.w/2, c.D.y+c.D.h/2, c.rot); if(!g) continue;
        const bb=g.getClientRect({relativeTo:layer}); g.position({ x:g.x()+(c.D.x+c.D.w/2-(bb.x+bb.width/2)), y:g.y()+(c.D.y+c.D.h/2-(bb.y+bb.height/2)) });
        if(atDoor(g, base) || atMouth(g, base) || narrows(before, base)){ g.destroy(); continue; }
        return { g, n };
      }
    }
    return null;
  }
  function furnishRest(KO){
    const main=window.SPACE_PLAN, done=[];
    // first a dining set for a space the builder named for dining that has none yet
    const seen=new Set();
    layer.find('.room').filter(isLivingType).forEach(P=>{
      const space=spaceOf(P); if(space.some(p=>seen.has(p))) return; space.forEach(p=>seen.add(p));
      if(!space.some(p=>/\bdining\b/.test(nameOf(p))) || space.some(p=>standing(p, dineRe))) return;
      try{ const got=diningAfter(spaceBase(space, main)); if(got){ const k=notes.findIndex(t=>/^Dining: no (place for a|dining set stands)/.test(t)); if(k>=0) notes.splice(k, 1); } if(got) done.push(`${(roomOf(got.g)||P).getAttr('roomLabel')||'Dining'}, a ${got.n}-seater dining set where the floor left takes one`); }
      catch(e){ console.warn('[space rules] a dining set after', e); }
    });
    layer.find('.room').filter(isLivingType).sort((a,b)=>areaOf(b)-areaOf(a)).forEach(P=>{
      if(usedPart(P)) return;
      const role=roleOfRoom(P), w=ft(P.width()), h=ft(P.height()), label=P.getAttr('roomLabel')||'Living';
      // the living and the dining of one space are one room (PD, 7 Nov 2026): a part named for either takes no sitting of its
      // own while its space has a sofa (a family area or a lounge beside them still may)
      if(role!=='dine' && /\b(living|dining)\b/.test(nameOf(P)) && spaceOf(P).some(p=>p!==P && standing(p, seatRe))) return;
      if(role==='dine' ? (spaceOf(P).some(p=>standing(p, dineRe)) || Math.min(w, h)<EXTRA.diningMinSideFt || w*h<EXTRA.diningMinSqft)
        : (Math.min(w, h)<EXTRA.minSideFt || w*h<EXTRA.minSqft)) return;
      const sp=planPart(P, main, role);
      try{
        const sat=sp.sit ? furnishSitting(sp, KO) : null, ate=sp.din ? placeDining(sp, KO) : null;
        if(sat && sat.sofa) done.push(`${label}, a sitting of its own${sat.tv ? ' with its TV' : ''}`);
        if(ate) done.push(`${label}, a dining set`);
      }catch(e){ console.warn('[space rules] another living room', e); }
    });
    if(done.length) note(`Every living room furnished: ${done.join('; ')}.`);
  }

  // ---------------- hooks ----------------
  const _pmc=window.plotModularCore;
  window.plotModularCore=function(K, M, B2, B3, LV){
    notes.length=0; window.SPACE_PLAN=null;
    // this home's sofa and dining set before they are planned, as the reveal takes them for a living these rules plan (it
    // lays the core with no living room, below), not the last home's (22 Oct 2026: after Lakeside's sectional, the 2 BHK
    // test plan's 3-seater was planned 9 ft long)
    if(LV && window.HL_CHOOSE_FURNITURE) HL_CHOOSE_FURNITURE(null);
    const sp = LV ? planSpace(LV) : null; window.SPACE_PLAN=sp;
    let r;
    if(!sp || sp.recipe==='standard') r=_pmc.apply(this, arguments);
    else { r=_pmc.call(this, K, M, B2, B3, null);            // kitchen, bedrooms, bathrooms, study, shoe rack: as before
      LV._hlTv=null; LV._hlTvUnits=[]; }
    respectOpenings();
    if(window.HL_dropStrayTops) HL_dropStrayTops();                                           // a top over units taken out, or over units with their own
    try{ foyerShoeRack(sp); }catch(e){ console.warn('[space rules] foyer', e); }
    try{ fridgeOutside(K, sp); }catch(e){ console.warn('[space rules] fridge', e); }
    return r;
  };
  const _fld=window.furnishLivingDining;
  window.furnishLivingDining=function(LV, KO){
    const sp=window.SPACE_PLAN;
    if(!sp || sp.recipe==='standard' || sp.LV!==LV) return _fld.apply(this, arguments);
    if(sp.open && sp.parts.length>1) note(`Open living space: ${[...new Set(sp.parts.map(p=>p.getAttr('roomLabel')||'Living'))].join(', ')} as one space; ${sp.din ? 'the dining by the kitchen and off the walkways, ' : ''}the sitting where a wall takes the TV, the walkways from the main door kept first.`);
    furnishSitting(sp, KO);
    placeCrockery(sp);                                         // before the dining set, which then keeps clear of it
    placeDining(sp, KO);
    try{ walkBehindSofa(sp); }catch(e){ console.warn('[space rules] walkway behind the sofa', e); }
    if(sp.open && !sp.din) note('Dining: no place for a dining set leaves the sitting its room and the walkways clear (the sitting comes first); add one by hand.');
    livingStorage(sp);                                         // display and puja, after the dining set so they keep their distance
    // the TV unit, for the living's styling (js/hl_reveal.js) and a TV wall they said yes to: on every part of an open space
    if(sp.room._virtual) sp.parts.concat([LV]).forEach(p=>{ p._hlTvUnits=(sp.room._hlTvUnits||[]).slice(); });
  };
  const _ps=window.plotStyling;
  window.plotStyling=function(){
    const r=_ps.apply(this, arguments);
    const sp=window.SPACE_PLAN;
    try{ furnishRest(furnitureKeepouts()); }catch(e){ console.warn('[space rules] other living rooms', e); }
    try{ bedroomRules(); }catch(e){ console.warn('[space rules] bedrooms', e); }
    try{ if(sp) checkWalkways(sp); }catch(e){ console.warn('[space rules] walkways', e); }
    window.SPACE_NOTES=notes.slice(); renderNotes();
    return r;
  };

  // the decisions, under the plan summary
  function renderNotes(){
    let el=document.getElementById('spaceNotes');
    const sum=document.getElementById('sumRooms'), sec=sum && sum.closest('.side-sec');
    if(!el && sec){ el=document.createElement('div'); el.id='spaceNotes'; el.className='side-sec'; sec.parentNode.insertBefore(el, sec.nextSibling); }
    if(!el) return;
    const sp=window.SPACE_PLAN;
    if(!notes.length || !sp){ el.style.display='none'; return; }
    el.style.display='';
    const open=el.querySelector('details') && el.querySelector('details').open;          // folded, unless it was opened
    el.innerHTML=`<details class="fold"${open?' open':''}><summary class="side-h" style="margin:0">Space plan · ${notes.length} note${notes.length>1?'s':''}</summary><div style="font-size:12px;color:#4a4f59;line-height:1.5">`
      + `<div style="margin:6px 0;color:#8a8f96">${sp.compact?'Compact home':'Home'} · about ${Math.round(sp.carpet/10)*10} sq ft inside · ${sp.recipe==='standard'?'standard living layout':'living planned by zones'}</div>`
      + notes.map(t=>`<div style="padding:3px 0;border-top:1px solid #eef0f4">${t.replace(/</g,'&lt;')}</div>`).join('') + `</div></details>`;
  }
  document.addEventListener('sc:plan', e=>{ if(e.detail && e.detail.status==='draft'){ notes.length=0; window.SPACE_PLAN=null; renderNotes(); } });   // a plan back in draft has no design yet
  const _clear=window.clearDesign;
  window.clearDesign=function(){ const r=_clear.apply(this, arguments); notes.length=0; window.SPACE_PLAN=null; renderNotes(); return r; };

  // ---------------- how good a living space's layout is, as laid (PD, 13 Dec 2026) ----------------
  // PD: "build the system into showcasing multiple layouts ... The recommendation should be that this is most ideal
  // according to the system, and here are the lesser ideal options. That also gives a sense that the system thought
  // through and then recommended something." Each layout of the space is laid and judged here on what can be measured
  // on the floor: the sofa's distance from the TV against the TV's size, the floor between them kept clear, a dining set
  // in a place of its own, the walkways, and floor left with nothing in it. A score and its reasons, the good and the
  // bad, in plain words; js/room_layouts.js ranks the layouts by it. Read-only: nothing is moved or taken out.
  const VIEW={ nearX:1.2, farX:1.8 };                    // the sofa's front from the TV, in TV diagonals (4K: 1.2 to 1.8)
  function judgeSpace(room){
    const parts=room ? spaceOf(room) : null; if(!parts || !parts.length) return null;
    const inP=n=>parts.includes(roomOf(n)), F=x=>Math.round(x/FT*2)/2, good=[], bad=[];
    const plus=(w, t)=>good.push({ w, t }), minus=(w, t)=>bad.push({ w, t });
    const skus=layer.find('.sku').filter(n=>inP(n) && !n.getAttr('prop')), nm=n=>((SKUS[n.getAttr('skuId')]||{}).name||n.getAttr('skuId')||'');
    const sofa=skus.find(n=>/sofa|sectional/i.test(n.getAttr('skuId')+' '+nm(n)) && !/bed/i.test(n.getAttr('skuId')||''));
    const din=skus.find(n=>/dining/i.test(n.getAttr('skuId')+' '+nm(n)) && !/chair$/i.test(nm(n)));
    const tvSku=skus.find(n=>/\b\d{2}-inch\b|(^|_)tv(_|$)/i.test(nm(n)+' '+n.getAttr('skuId')) && !/console|unit/i.test(nm(n)));
    const tvUnit=layer.find('.modular').find(g=>inP(g) && /^tv/i.test((((MODULES[g.getAttr('modType')]||{}).hl)||{}).role||''));
    const tv=tvUnit || tvSku, inch=tvSku ? +((nm(tvSku).match(/(\d{2})-inch/)||[])[1]||0) : 0;
    // the sitting: the sofa across from the TV, at the right distance for the TV's size
    if(!sofa) minus(30, 'No sofa in the space.');
    else if(!tv) minus(25, 'No TV unit for the sofa to face.');
    else { const sb0=boxOf(sofa), tb0=boxOf(tv), v=viewBand(sb0, null, null, tb0), across=Math.min(sb0.y+sb0.h, tb0.y+tb0.h)>Math.max(sb0.y, tb0.y);
      // a sofa with a lounger or chaise (deeper than 3.6 ft) is measured from its seats' front, 3 ft off its back, not the chaise's end
      const deep=(across ? sb0.w : sb0.h)/FT>3.6, d=(across ? v.w : v.h)/FT+(deep ? (across ? sb0.w : sb0.h)/FT-3 : 0);
      if(!(v.w*v.h>0)) minus(20, 'The sofa does not face the TV.');
      else if(inch){ const lo=inch*VIEW.nearX/12, hi=inch*VIEW.farX/12;
        if(d<lo-0.25) minus(Math.round((lo-d)*6), `The sofa is ${F(d*FT)} ft from the ${inch}-inch TV: too near for its size (${F(lo*FT)} ft at least).`);
        else if(d>hi+0.25) minus(Math.round((d-hi)*5), `The sofa is ${F(d*FT)} ft from the ${inch}-inch TV: far for its size (${F(hi*FT)} ft at most).`);
        else plus(10, `The sofa is ${F(d*FT)} ft from the ${inch}-inch TV, right for its size.`); }
      else plus(6, `The sofa faces the TV unit, ${F(d*FT)} ft across.`);
      // the floor between them clear: nothing but a centre table and a rug
      if(v.w*v.h>0){ const inView=skus.concat(layer.find('.modular').filter(g=>inP(g) && !(((MODULES[g.getAttr('modType')]||{}).mountFt||0)>=3)))
          .filter(n=>n!==sofa && n!==tv && n!==tvSku && !((n.getAttr('mountFt')||0)>=3) && !/coffee|centre table|center table|nesting|rug/i.test(n.getAttr('skuId')+' '+nm(n)))
          .filter(n=>overlapsRect(inset(boxOf(n), FT/4), v));
        if(inView.length) minus(30, `The ${nm(inView[0]).replace(/\s*[-,(].*$/, '').toLowerCase()} stands between the sofa and the TV.`);
        else plus(6, 'Nothing stands between the sofa and the TV.'); } }
    // the dining set in a place of its own: not in the sitting, not on the main floor where an alcove or part is free for it
    if(!din) minus(8, 'No dining set in the space.');
    else if(sofa){ const db=boxOf(din), sb=boxOf(sofa), gap=Math.max(db.x-(sb.x+sb.w), sb.x-(db.x+db.w), db.y-(sb.y+sb.h), sb.y-(db.y+db.h))/FT;
      const own=parts.length>1 && parts.filter(p=>p!==roomOf(sofa)).some(p=>overlapArea(rectOf(p), db)>=0.8*db.w*db.h);
      if(own) plus(8, 'The dining set has a part of the space to itself.');
      else if(gap>=3) plus(4, `The dining set stands ${F(gap*FT)} ft from the sofa, a zone of its own.`);
      else minus(4, `The dining set is ${F(Math.max(0, gap)*FT)} ft from the sofa: the two zones run into each other.`); }
    // the walkways from the main door, as they stand
    const sp=window.SPACE_PLAN && window.SPACE_PLAN.parts && window.SPACE_PLAN.parts.some(p=>parts.includes(p)) ? window.SPACE_PLAN : null;
    const lv=sp ? (walkLevels(sp)||{}) : {}, tight=Object.keys(lv).filter(k=>lv[k]<3);
    if(Object.keys(lv).length && !tight.length) plus(6, 'Every walkway from the main door is 3 ft or more.');
    tight.forEach(k=>minus(lv[k]>=2 ? 4 : 12, `The way to ${k} is ${lv[k]>=2 ? 'under 3 ft' : 'tight'}.`));
    // floor left with nothing in it: the largest empty stretch, a foot and a half clear of every piece and a foot off the walls
    const C=FT/2, rs=parts.map(rectOf), X0=Math.min(...rs.map(r=>r.x)), Y0=Math.min(...rs.map(r=>r.y)), nx=Math.ceil((Math.max(...rs.map(r=>r.x+r.w))-X0)/C), ny=Math.ceil((Math.max(...rs.map(r=>r.y+r.h))-Y0)/C);
    const solid=skus.concat(layer.find('.modular').filter(inP)).filter(n=>!((n.getAttr('mountFt')||0)>=4) && !(((MODULES[n.getAttr('modType')]||{}).mountFt||0)>=4)).map(n=>{ const b=boxOf(n), e=1.5*FT; return { x:b.x-e, y:b.y-e, w:b.w+2*e, h:b.h+2*e }; });
    const hgt=new Array(nx).fill(0); let best=0;
    for(let j=0;j<ny;j++){ for(let i=0;i<nx;i++){ const x=X0+(i+0.5)*C, y=Y0+(j+0.5)*C;
        const free=rs.some(r=>x>r.x+FT && x<r.x+r.w-FT && y>r.y+FT && y<r.y+r.h-FT) && !solid.some(b=>x>b.x && x<b.x+b.w && y>b.y && y<b.y+b.h);
        hgt[i]=free ? hgt[i]+1 : 0; }
      const st=[]; for(let i=0;i<=nx;i++){ const h=i<nx ? hgt[i] : 0; let k=i;
        while(st.length && st[st.length-1][1]>=h){ const [k0,h0]=st.pop(); best=Math.max(best, h0*(i-k0)); k=k0; } st.push([k,h]); } }
    const empty=best*(C/FT)*(C/FT), total=rs.reduce((t,r)=>t+r.w*r.h, 0)/(FT*FT);
    if(empty>=60 && empty>=0.18*total) minus(Math.round((empty-50)/8), `About ${Math.round(empty/10)*10} sq ft of the floor is left with nothing in it, while the sitting and dining share the rest.`);
    const score=good.reduce((t,x)=>t+x.w, 0)-bad.reduce((t,x)=>t+x.w, 0);
    return { score, good:good.sort((a,b)=>b.w-a.w).map(x=>x.t), bad:bad.sort((a,b)=>b.w-a.w).map(x=>x.t) };
  }
  window.SpaceRules={ judge:judgeSpace, alts:()=>openAlts.slice(), plan:planSpace, check:()=>window.SPACE_PLAN && checkWalkways(window.SPACE_PLAN), notes:()=>notes.slice(), note, small:SMALL, inSwing,
    // the main door (PD, 22 Oct 2026): the floor kept clear in front of it, whether a piece stands there, the walkways as levels
    // now (the way in among them), and why a piece just laid is in the way ('' when it is not), given the levels before it
    landing:()=>(window.SPACE_PLAN||{}).landing || null, atDoor:n=>atDoor(n, window.SPACE_PLAN),
    // the stretches of a room's wall (px along it, from its start) that the floor kept clear in front of the main door or
    // the way in reaches, within `deepFt` of the wall: a unit along that wall keeps off them
    doorCuts:(room, side, deepFt, which)=>{ const sp=window.SPACE_PLAN; if(!sp || !room) return []; const R=rectOf(room), d=(deepFt||2)*FT, start=H(side)?R.x:R.y;
      const band=side==='T' ? { x:R.x, y:R.y, w:R.w, h:d } : side==='B' ? { x:R.x, y:R.y+R.h-d, w:R.w, h:d } : side==='L' ? { x:R.x, y:R.y, w:d, h:R.h } : { x:R.x+R.w-d, y:R.y, w:d, h:R.h };
      // which: 'ways out' (into a kitchen, passage or utility: never stood in), 'door' (the main door's floor and the way in:
      // a wall-hung unit may), else both
      const zs=which==='ways out' ? (sp.mouthZones||[]) : which==='door' ? [sp.landing, ...(sp.wayZones||[])] : [sp.landing, ...(sp.wayZones||[]), ...(sp.mouthZones||[])];
      return zs.filter(z=>z && overlapsRect(z, band)).map(z=>H(side) ? [z.x-start, z.x+z.w-start] : [z.y-start, z.y+z.h-start]); },
    levels:()=>window.SPACE_PLAN ? walkLevels(window.SPACE_PLAN) : null,
    // the floor round a bed (PD, 22 Oct 2026): its strips, what stands on them, whether the way from the door reaches them,
    // whether a piece stands on any bed's (a bed or a bedside never does), and the pass that clears them
    bedAround:()=>bedAround()/FT, bedWays:bed=>bedWays(bed), bedBlocks:(room, bed)=>bedBlocks(room, bed), bedShort:(room, bed)=>bedShort(room, bed), bedReached:(room, bed)=>bedReached(room, bed),
    inBedWay:n=>{ if(!n || isBedSku(n.getAttr('skuId')) || isBedsideN(n)) return false; const room=roomOf(n); if(!room) return false; const u=useBox(n);
      return bedsIn(room).some(b=>bedWays(b).some(w=>overlapsRect(u, w.r))); },
    blocksBed:n=>{ if(!n || isBedSku(n.getAttr('skuId')) || isBedsideN(n)) return false; const room=roomOf(n); if(!room) return false;
      return bedsIn(room).some(b=>{ if(bedReached(room, b)) return false; n.setAttr('_walkSkip', true); const open=bedReached(room, b); n.setAttr('_walkSkip', false); return open; }); },
    clearBeds:room=>clearBeds(room), _bedFit:(room, bed, opt)=>bedFit(room, bed, opt),
    // a bed (one they said yes to, js/rules_complete.js) keeps its floor in its room: where it stands, else slid along its
    // wall, clear of the door swings and wardrobe fronts; false (put back where it was) where no place along the wall does
    fitBed:(room, bed)=>{ if(!room || !bed) return true; const F=bedFit(room, bed), ok=()=>!F.fixedWays() && !F.clashes([bed]).length;
      if(ok()) return true; F.bestShift(); if(ok()) return true; F.move(-F.shifted()*FT); return false; },
    inTheWay:(n, before)=>{ const sp=window.SPACE_PLAN; if(!sp) return ''; if(n && atDoor(n, sp)) return 'it stands in front of the main door';
      if(n && atMouth(n, sp)) return 'it stands in front of the way out of the living, into a kitchen, passage or room';
      if(!before) return ''; const after=walkLevels(sp)||{};
      if(before[WAY_IN]>=3 && (after[WAY_IN]||0)<3) return 'it narrows the way in from the main door';
      const shut=Object.keys(before).filter(k=>k!==WAY_IN && ((before[k]>=2 && (after[k]||0)<2) || (before[k]<2 && (after[k]||0)<before[k]))); return shut.length ? `it narrows the way to ${shut.join(', ')}` : ''; },
    setNotes:list=>{ notes.length=0; (list||[]).forEach(t=>notes.push(t)); window.SPACE_NOTES=notes.slice(); renderNotes(); },   // a saved home's notes, back in the Space plan box
    _options:()=>window.SPACE_PLAN && sittingOptions(window.SPACE_PLAN), _spans:(room, side, zone, strict)=>clearSpans(room, side, zone, strict),
    _pickSet:D=>pickSet(window.SPACE_PLAN, D), _lessBox:lessBox, _bedrooms:bedroomRules, _toSliding:toSliding, _slidingFor:slidingFor, _inSwing:inSwing, _doorFronts:doorFronts, _fridgeElsewhere:K=>fridgeOutside(K, null, true),
    // the walkways as they are, measured without taking anything out (checkWalkways removes optional pieces), for v4's
    // rules review (js/rules.js): [{ to, level }] with level 3 (the aim), 2 (at least the minimum), 1 (tight) or 0 (blocked)
    walkLevels:()=>{ const sp=window.SPACE_PLAN; if(!sp) return null; const C=RULES.clear, g=circulation(sp.rooms, sp.wayIn); if(!g.start) return [];
      const lv=[[C.walkway,3],[C.minWalkway,2],[C.tight,1]].map(([w,v])=>[g.reach(g.start, w), v]), by={};
      g.targets.forEach(x=>{ const v=(lv.find(([seen])=>g.at(seen,x))||[0,0])[1]; by[x.to]=Math.max(by[x.to]||0, v); });
      return Object.keys(by).map(to=>({ to, level:by[to] })); },
    // what blocks a path below the minimum: each piece on the floor of the open space that, taken out on its own, opens
    // a path of at least the minimum (21 Oct 2026: the design check named six blocked rooms and no reason; one piece by
    // the main door can block them all). [{ node, to:[the places it opens the way to] }], the most first
    blockers:()=>{ const sp=window.SPACE_PLAN; if(!sp) return []; const C=RULES.clear;
      const open=()=>{ const g=circulation(sp.rooms, sp.wayIn), by={}; if(!g.start) return by; const seen=g.reach(g.start, C.minWalkway); g.targets.forEach(x=>{ by[x.to]=by[x.to] || g.at(seen, x); }); return by; };
      const base=open(), bad=Object.keys(base).filter(t=>!base[t]); if(!bad.length) return [];
      const cands=[...layer.find('.modular'), ...layer.find('.sku')].filter(n=>sp.rooms.includes(roomOf(n)) && !n.getAttr('prop') && !n.getAttr('_walkSkip') && !((n.getAttr('mountFt')||0)>1.5));
      const out=[]; cands.forEach(n=>{ n.setAttr('_walkSkip', true); const a=open(); n.setAttr('_walkSkip', false); const to=bad.filter(t=>a[t]); if(to.length) out.push({ node:n, nodes:[n], to }); });
      out.sort((x,y)=>y.to.length-x.to.length);
      // what no one piece shuts off, two or more may together (a chair in the passage and the sofa by its door): with all
      // of them out, each is put back, the units and the big pieces first, and kept out only where putting it back shuts
      // the way again, so what is left is the fewest pieces, the loose ones most likely
      const left=bad.filter(t=>!out.some(o=>o.to.includes(t)));
      if(left.length){ cands.forEach(n=>n.setAttr('_walkSkip', true)); const all=open(), opened=left.filter(t=>all[t]);
        const keep=n=>n.hasName('modular') ? 3 : /^(w_sofa|w_bed|w_dining)/.test(n.getAttr('skuId')||'') || /sofa|sectional|\bbed\b|dining/i.test(((SKUS[n.getAttr('skuId')]||{}).name)||'') ? 2 : 1;
        const need=[]; if(opened.length) cands.slice().sort((x,y)=>keep(y)-keep(x)).forEach(n=>{ n.setAttr('_walkSkip', false); const a=open(); if(opened.some(t=>!a[t])){ n.setAttr('_walkSkip', true); need.push(n); } });
        cands.forEach(n=>n.setAttr('_walkSkip', false));
        if(need.length) out.push({ node:need[0], nodes:need, to:opened }); }
      return out; },
    // the places a path of at least the minimum does not reach now ([] when every one is reached)
    unreached:()=>{ const sp=window.SPACE_PLAN; if(!sp) return []; const g=circulation(sp.rooms, sp.wayIn); if(!g.start) return []; const seen=g.reach(g.start, RULES.clear.minWalkway), by={};
      g.targets.forEach(x=>{ by[x.to]=by[x.to] || g.at(seen, x); }); return Object.keys(by).filter(t=>!by[t]); },
    _walk:()=>{ if(!window.SPACE_PLAN) return null; const g=circulation(window.SPACE_PLAN.rooms); return { from:g.start && g.start.to, main:!!(g.start && g.start.main), to:g.targets.map(t=>t.to) }; } };
})();
