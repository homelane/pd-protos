/* ===================== SpaceCraft Canvas — design reveal on the HomeLane catalogue =====================
   With HL_MODE on (js/hl_catalogue.js), the reveal lays out real HomeLane SKUs instead of the
   demo kit's stretchable runs, and reads each customer's brief to choose them:
     - kitchen: handleless (Gola) for the bigger budgets or "no sharp corners", else handle;
       corner units first where runs meet, then a continuous base run on every wall with room
       (keeping the aisle): hob under the chimney with drawers beside it, sink under a window,
       tall units (oven tower + pantry when storage is a must-have) and a fridge bay at an open
       end; wall units and lofts over the runs, clear of windows; an island when it's asked for
     - bedrooms: sliding wardrobes when asked ("slider", "statement wardrobe"), else hinged
       wardrobes with lofts above, made to the wall (equal shutters inside each SKU's width range);
       HL bedside tables; a study table where the plan has room
     - living: TV base pair (with a wall panel for the bigger budgets), crockery unit, glass
       display, a puja unit when it's a must-have, a shoe rack in the foyer
   then dresses the rooms with styling props (kettle, books, lamps, vases ...) on real surfaces.
   Loaded after editor.js. */
(function(){
  const bar = document.querySelector('.cust-ctl');
  if(bar && window.HL_CATALOGUE){
    const n = HL_CATALOGUE.items.length, el = document.createElement('a');
    el.className = 'brief-btn'; el.style.textDecoration = 'none';
    el.href = HL_MODE ? '?catalogue=demo' : location.pathname;
    el.title = HL_MODE ? `${HL_CATALOGUE.name}: ${n} live SKUs and ${(HL_CATALOGUE.props||[]).length} styling props from SKU Creator, exported ${HL_CATALOGUE.generated.slice(0,10)}. Click for the demo kit.` : 'Run on the HomeLane catalogue';
    el.textContent = HL_MODE ? `HomeLane catalogue · ${n} SKUs` : 'Demo kit · use HomeLane catalogue';
    bar.appendChild(el);
  }
  if(!window.HL_MODE) return;

  window.SKUS_READY = Promise.all([window.SKUS_READY, window.HL_READY]).then(()=>{ if(typeof buildPalette==='function') buildPalette(); });

  const MMPX = FT/304.8;
  const pick = role => (HL_ROLE[role]||[])[0];
  const pickFit = (role, len) => (HL_ROLE[role]||[]).find(id=>wpx(id)<=len+0.5);
  const wpx = id => MODULES[id].wFt*FT;
  const sum = list => list.reduce((s,id)=>s+wpx(id), 0);
  function choose(len, lead, fill){
    const out=[]; let left=len;
    (lead||[]).forEach(id=>{ if(id && wpx(id)<=left+0.5){ out.push(id); left-=wpx(id); } });
    for(let guard=0; guard<40; guard++){ const id=(fill||[]).find(x=>x && wpx(x)<=left+0.5); if(!id) break; out.push(id); left-=wpx(id); }
    return out;
  }
  function lay(room, side, list, from, dir){
    let p=from; const placed=[];
    list.forEach(id=>{ placed.push(placeModAt(id, room, side, p+dir*wpx(id)/2)); p+=dir*wpx(id); });
    return placed;
  }
  const centred = (room, side, list, mid)=> lay(room, side, list, mid-sum(list)/2, 1);
  const counter = (room, side, lo, hi)=>{ if(hi-lo>FT*0.5) placeModAt('hlCounter', room, side, (lo+hi)/2, (hi-lo)/FT); };
  // a loft on a unit, made to it (Loft CID): its width, its shutters, its depth and top unless `o` says otherwise; wider
  // than the loft SKU is made, equal one-shutter lofts in line with the doors below (HL_LOFTS)
  // a hinged wardrobe at the standard 2100 mm, the door head line (PD, 22 Nov 2026, Meridian Park F2: "The height of the main
  // wardrobe looks lower than standard"; SKU Creator sends HW-2S-S at 1825 and HW-1S-S at 1800, made 1800 to 2250): made to
  // it where its heights allow, the loft over it from 2100 to the ceiling. Returns the loft's { topFt, heightFt }, or null
  const WARDROBE_STD_MM = 2100;
  const stdHeight = g=>{ const d=MODULES[g.getAttr('modType')]||{}, sh=(d.sizes||{}).h; if(!sh || /Sliding/i.test((d.hl||{}).role||'')) return null;
    const cMm=window.HL_JOINERY_CEIL ? Math.round(HL_JOINERY_CEIL(roomOf(g))*304.8) : 9e9, st=sh.step||1;   // under a false ceiling, low enough for a 410 mm loft under it (PD, 14 Dec 2026)
    const mm=Math.min(sh.max, Math.max(sh.min, Math.min(WARDROBE_STD_MM, sh.min+Math.floor((cMm-410-sh.min)/st)*st))); if(Math.abs((g.getAttr('hft')||d.heightFt||0)*304.8-mm)<3) return null;
    const wallH=window.HL_JOINERY_CEIL ? HL_JOINERY_CEIL(roomOf(g)) : (typeof WALL_H==='number' ? WALL_H : 9), top=mm/304.8;   // under a false ceiling, its underside if(wallH-top<300/304.8) return null;   // a loft at least 300 mm
    g.setAttr('hft', top); redrawModule(g); repriceModule(g); return { topFt:top, heightFt:wallH-top }; };
  const loftOn = (room, side, belowId, a, b, o)=>{ if(b-a<toPx(250) || !window.HL_LOFT) return null;
    const pieces=window.HL_LOFTS ? HL_LOFTS(belowId, (b-a)/MMPX, o) : [{ id:HL_LOFT(belowId, o), mm:(b-a)/MMPX }];
    let p=a, g=null; pieces.forEach(({ id, mm })=>{ if(!id) return; const L=mm*MMPX; g=placeModAt(id, room, side, p+L/2);
      g.setAttr('wft', L/FT); g.offsetX(L/2); redrawModule(g); repriceModule(g); p+=L; });
    return g; };

  // ---- what this customer's brief asks for
  // whether this brief asks for sliding wardrobes, from the customer now open: the bedrooms are planned (js/editor.js
  // planBedroom, wardrobeSlides) before this design's plan is made, and once read the last design's (a design came out
  // differently after another, engine/test)
  const briefText = () => { const c = (typeof currentCustomer!=='undefined' && currentCustomer) || {}, s = c.signals || {}; return [...(s.mustHaves||[]), ...(s.stylePrefs||[])].join(' ').toLowerCase(); };
  window.HL_BRIEF_SLIDING = () => /slider|sliding|statement wardrobe/.test(briefText());
  function planFor(){
    const c = (typeof currentCustomer!=='undefined' && currentCustomer) || {}, s = c.signals || {};
    const text = briefText();
    const budget = s.budgetPeak || 0;
    // the handleless kit from a budget, or when the brief asks for it (SKU Creator's sc.kitchen.kit, sent in the catalogue)
    const G = (window.KITCHEN_RULES && KITCHEN_RULES.gola) || { fromBudget:1500000, brief:'no sharp corners|handleless|gloss' };
    const gola = budget >= G.fromBudget || new RegExp(G.brief).test(text);
    if(window.SCStyles && SCStyles.forBrief) SCStyles.forBrief();      // the kitchen, wardrobe and TV unit styles the brief picks (colours only: the units stay as the brief chose them)
    return {
      budget, brief: text,
      gola, premium: budget >= 1500000,
      sliding: HL_BRIEF_SLIDING(),
      hangingTv: /floating|hanging|wall[- ]?mounted|wall[- ]?hung|suspended|float/.test(text),
      pantry: /storage/.test(text), puja: /pooja|puja/.test(text),
      island: /island/.test(text), study: /study|desk|wfh/.test(text),
      wantsSectional: (s.wants||[]).includes('w_sectional'),
    };
  }
  const KIT = {
    handle: { lead:'kBaseDrawer', fill:['kBase'], once:'kPullout', filler:'kFiller', hob:'kHob', sink:'kSink', corner:'kCorner', wallCorner:'kWallCorner',
              blind:{ L:'kCornerBlindL', R:'kCornerBlindR' }, wallBlind:{ L:'kWallBlindL', R:'kWallBlindR' },
              wall:['kWall','kWallSmall','kAqua'], glass:'kWallGlass', tall:'kTallHandle', slim:'kTallPullout' },
    gola:   { lead:'golaDrawer3', fill:['golaBase2S'], once:'golaPullout', filler:'golaFiller', hob:'golaHob', sink:'golaSink', corner:'golaCorner', wallCorner:'golaWallCorner',
              blind:{ L:'golaCornerBlindL', R:'golaCornerBlindR' },
              wall:['golaWall','golaWallSmall','golaAqua'], glass:'golaWallGlass', tall:'golaTall', slim:'golaTallPullout' },
  };
  const runs = [];      // base runs laid this reveal, for the props pass: {room, side, units:[nodes in wall order], hob, sink}

  /* ---------------- the kitchen: corner units first, then a continuous run round them ----------------
     (rules in docs/07_space_rules.md, section 9) Every wall with a free stretch for two units takes a base
     run, as long as runs facing each other leave the aisle between them. Where two runs meet, the L-corner
     unit goes in first; then the sink (under a window), the hob (a wall behind it for the chimney, a unit or
     more from the sink), the tall units and a fridge bay (at the end of a run), and base units run end to end
     between them, the sink and hob sliding until they fit, so nothing is left between two units: only at a run's
     end (open floor, the fridge bay, a dead corner, or a filler panel against a wall). Wall units run over the
     base runs the same way, clear of windows and the chimney, and each loft is made to the unit under it.
     Lengths in mm unless named. golaWallCorner is used once SKU Creator exports it. */
  // SKU Creator's one register sends these (HL_CATALOGUE.rules.kitchen, core rules/spacecraft.ts): the run is laid with
  // what it is sent. The copy here stands in only for a catalogue from before release 48; change a rule in SKU Creator.
  const SENT_K = ((window.HL_CATALOGUE || {}).rules || {}).kitchen;
  // a compact kitchen (PD, 12 Dec 2026, his 9 x 9 ft kitchen: "This is a small kitchen and doesn't need a tall unit ...
  // Small homes don't have so much space to leave"): under underSqft no tall unit, the fridge alone at the run end nearest
  // the door on the way to the sink, and tighter landings and run-end gaps. SKU Creator's rules hold it (KITCHEN_RULES.compact);
  // this copy stands in until a release sends it
  const COMPACT_K = { underSqft:100, entryFt:2.5, endGapFt:2.25, runMinMm:450, hobFromEndMm:300 };
  // tall units only in a kitchen of this budget and these walls (PD, 12 Dec 2026: "have tall units in kitchens which are
  // individually over, let's say, 6 lakh in budget, but also sizing the kitchen is more than perimeter"); 40 ft is Claude's first pick
  const TALL_FROM = { kitchenRs:600000, perimeterFt:40 };
  const sentKitchen = r => { const x = JSON.parse(JSON.stringify(r));   // plain data: a brief pattern comes as its text
    (x.fridges || []).forEach(f => { if(typeof f.brief === 'string') f.brief = new RegExp(f.brief); }); return x; };
  window.KITCHEN_RULES = SENT_K ? Object.assign({ compact:COMPACT_K, tallFrom:TALL_FROM }, sentKitchen(SENT_K)) : {
    aisleFt: 3,            // clear floor between base runs that face each other
    entryFt: 3,            // clear floor in front of every door and opening into the kitchen (the landing) ...
    entrySideFt: 0,        // ... reaching this far either side of it
    endGapFt: 3,           // two run ends that face each other across a corner (not joined by a corner unit) keep this apart
    runMinMm: 1200,        // a run takes at least two units, unless it turns a corner with a corner unit
    hobFromEndMm: 450,     // the hob unit stays this far from where a run meets a door, or from a tall unit
    hobFromWallMm: 150,    // ... and this far from a side wall
    gola: { fromBudget:1500000, brief:'no sharp corners|handleless|gloss' },   // the handleless kit from this budget, or when the brief asks
    fridgeMm: 750,         // a bay for the refrigerator, at the end of a run, when no fridge SKU is live
    // the fridge in the bay (a ready-made appliance, quoted at its store price): the first that suits the project
    // price (the customer's budget) and the kitchen floor, then smaller ones if its bay doesn't fit. Defaults to tune.
    fridges: [
      { role:'fridge4DPremium', minBudget:2500000, minSqft:120 },
      { role:'fridge4D',        minBudget:1500000, minSqft:100 },
      { role:'fridgeSxS',       brief:/big family|large family|joint family|almirah|side.?by.?side/ },
      { role:'fridge2DLarge',   minBudget:1000000, minSqft:80 },
      { role:'fridge2D' },
      { role:'fridge1D' },
    ],
    fridgeSmallSqft: 60,   // a kitchen under this takes the single-door fridge
    compact: COMPACT_K,    // a compact kitchen: tighter landings and run-end gaps (above)
    tallFrom: TALL_FROM,   // tall units only from this kitchen budget and perimeter (above)
    fridgeBayExtraMm: 50,  // the bay: the fridge's width plus this (about 25 mm either side)
    fillerMinMm: 25,       // gaps under this are fitting tolerance
    fillerMaxMm: 150,      // a gap up to this is closed with a filler panel; a bigger one is left and noted
    // made to measure (SKU Creator's sizes): the units take what the catalogue's widths leave, down to a filler of the
    // Floor Standing Handle and Gola Kitchen CID's least: "Fillers minimum 50mm wide (100mm for tall/mid-tall units
    // with SS basket or Tandem drawers)". Between two units, nothing is left.
    fillerLeastMm: 50,
    fillerLeastTallMm: 100,
  };
  const Hs = s => s==='T'||s==='B';
  const toMm = p => p/MMPX, toPx = v => v*MMPX, mmw = id => Math.round(MODULES[id].wFt*304.8);
  // standard sizes for the dearer units (PD, 11 Dec 2026: "We have to make our kitchens most cost-effective for our
  // customers, which means that we go with standard sizes for the more expensive units ... the pullouts, the tandem drawers,
  // and some of those more expensive accessories"): a unit with drawers, a pull-out or baskets is made only at its standard
  // widths, and a shutter unit takes up what a run leaves (SKU Creator V2's KITCHEN_RULES.sizes: varies ['shutter']).
  // The widths: a V3 unit's own (data/v3_catalogue.js units[].std, from V3's rulebook kitchen-base.mjs widthsFor); the
  // numbers below stand in for them until that file carries them, and for a V2 unit (V3's: the drawer layouts' usual
  // sizes, 90% of their pieces sold; pull-outs and baskets V3 makes only at these)
  const STD_STANDIN={ drawer:[450, 500, 600, 700, 800, 900], pullout:[150, 200, 300], basket:[450, 600] };
  // { fixed, std:[mm] } for a module: fixed, it stays at one of std (inside its own range); else it varies
  window.SC_SIZE_RULE=function(id){
    const d=MODULES[id]; if(!d || !d.hl) return { fixed:false };
    const r=window.HL_SIZES && HL_SIZES(d, 'w'), inR=l=>r ? l.filter(w=>w>=r.min-0.5 && w<=r.max+0.5) : l;
    const out=l=>{ const x=inR(l); return { fixed:true, std:x.length ? x : [Math.round(mmw(id))] }; };
    const V=window.V3_CATALOGUE, U=d.v3 && V && V.units && V.units[d.v3.u];
    if(U){
      if(U.std) return U.std.pricey ? out(U.std.list) : { fixed:false };
      const L=String(U.layout||'');
      if(/^\[O\/D\]/.test(L)) return out(STD_STANDIN.basket);
      if(/P/.test(L.replace(/[^A-Z]/g, '')) && !/D/.test(L)) return out(STD_STANDIN.pullout);
      if(/D/.test(L.replace(/[^A-Z]/g, ''))) return out(STD_STANDIN.drawer);
      return { fixed:false };
    }
    const role=d.hl.role||'';
    if(/Pullout$/.test(role)) return out(STD_STANDIN.pullout);
    if(/Drawer|Hob|Trolley/.test(role)) return out(STD_STANDIN.drawer);
    return { fixed:false };
  };
  const stdOf=id=>{ const r=window.SC_SIZE_RULE(id); return r && r.fixed ? r.std : null; };
  // made to measure: widths (px) for units ids, changed by delta px between them (wider when delta > 0), each inside its
  // SKU's range and on its steps; the shutter units first, in equal shares; then, for what they can't take, a drawer unit to
  // the next of its standard widths and the shutter units again. A pull-out and the hob's unit keep their widths. { ws, left }
  // (left: what none could take)
  function stretch(ids, ws, delta){
    ws=ws.slice(); let left=delta;
    const std=ids.map(stdOf), keep=id=>/[pP]ullout$|^(kHob|golaHob)$/.test(((MODULES[id]||{}).hl||{}).role||'');
    // a drawer unit at an odd width (as laid) to its nearest standard one first, the difference into what is left
    ids.forEach((id, i)=>{ if(!std[i] || keep(id)) return; const now=Math.round(toMm(ws[i])); if(std[i].includes(now)) return;
      const w=std[i].slice().sort((a, b)=>Math.abs(a-now)-Math.abs(b-now))[0]; left+=toPx(now-w); ws[i]=toPx(w); });
    const shutters=()=>{ for(let round=0; round<6 && Math.abs(left)>=toPx(1); round++){
      // a pull-out keeps its width (PD, 22 Nov 2026, Avalon Park G1: the 200 mm oil pull-out was made 400 mm wide and read
      // as an empty slot under the counter): the units beside it take up the difference
      const can=ids.map((id, i)=>{ if(keep(id) || std[i]) return 0; const r=window.HL_SIZES && HL_SIZES(MODULES[id], 'w'); if(!r) return 0; const now=toMm(ws[i]); return left>0 ? Math.max(0, r.max-now) : Math.max(0, now-r.min); });
      const n=can.filter(c=>c>=1).length; if(!n) break;
      const share=Math.abs(toMm(left))/n; let moved=false;
      ids.forEach((id, i)=>{ if(can[i]<1 || Math.abs(left)<toPx(1)) return; const now=toMm(ws[i]), step=Math.min(share, can[i], Math.abs(toMm(left)));
        const w=HL_SNAP_W(MODULES[id], now+(left>0 ? step : -step), left>0 ? 'down' : 'up'); if(w==null) return;
        const d=toPx(w)-ws[i]; if(!d || Math.sign(d)!==Math.sign(left)) return; ws[i]=toPx(w); left-=d; moved=true; });
      if(!moved) break;
    } };
    shutters();
    // what the shutter units couldn't take: a drawer unit to another of its standard widths, the one that leaves least (it
    // may pass the mark by what the shutter units can give back), then the shutter units again
    for(let k=0; k<4 && Math.abs(left)>=toPx(1); k++){
      let best=null;
      ids.forEach((id, i)=>{ if(!std[i] || keep(id)) return; const now=Math.round(toMm(ws[i]));
        std[i].forEach(w=>{ if(w===now) return; const rest=Math.abs(toMm(left)-(w-now)); if(rest<Math.abs(toMm(left))-0.5 && (!best || rest<best.rest)) best={ i, w, rest }; }); });
      if(!best) break;
      left-=toPx(best.w)-ws[best.i]; ws[best.i]=toPx(best.w); shutters();
    }
    return { ws, left };
  }
  // one counter height: the catalogue units under a kitchen's counter are made to the height most of them have (a sink
  // unit built taller would lift the counter over its run), each inside its range; one that can't be is noted
  function levelCounter(room){
    const x=window.HL_LEVEL && HL_LEVEL(room); if(!x) return;
    const top=Math.round(x.target+((MODULES.hlCounter||{}).heightFt||0)*304.8);
    if(x.moved.length) kNote(`Kitchen: one counter height, its top at ${top} mm: ${x.moved.join(', ')}, made to the other base units' height.`);
    if(x.stuck.length) kNote(`Kitchen: ${x.stuck.join(', ')} can't be made ${x.target} mm high: the counter steps over ${x.stuck.length>1 ? 'them' : 'it'}.`);
  }
  // a base run made to measure: a gap between two units is closed by them; a run's end against a wall, a corner unit
  // or a tall unit keeps the CID's filler (KITCHEN_RULES.fillerLeastMm, ...TallMm) and the units next to it take the
  // rest, the anchors (hob, sink, corner and tall units) staying where they are. made: what changed, for the notes
  let MADE_FILL=[], MADE_PULL=null;   // the units a gap left in a run may be made to: the kit's shutter unit, then its drawer unit (kitchen sets it)
  function madeToRun(sp, made){
    const big=x=>toMm(x[1]-x[0])>KITCHEN_RULES.fillerMaxMm;                                       // wider than a filler panel
    const gaps=[...(sp.fillers||[]).map(x=>({ a:x[0], b:x[1], e:x[2], wide:big(x) })), ...(sp.wide||[]).map(x=>({ a:x[0], b:x[1], e:x[2], wide:true }))];
    if(!window.HL_SIZES){ sp.wide=gaps.filter(g=>g.wide).map(g=>[g.a, g.b, g.e]); sp.fillers=gaps.filter(g=>!g.wide).map(g=>[g.a, g.b, g.e]); return; }
    if(!gaps.length) return;
    const keepF=[], keepW=[], near=(x, y)=>Math.abs(x-y)<1;
    gaps.forEach(gp=>{
      const its=sp.items.slice().sort((p,q)=>p.a-q.a);
      // the base units that run up to the gap from each side, back to an anchor
      const chain=(dir)=>{ const out=[]; let at=dir<0 ? gp.a : gp.b;
        for(;;){ const it=its.find(i=>dir<0 ? near(i.b, at) : near(i.a, at)); if(!it || (it.kind!=='base' && it.kind!=='hob')) break; out.push(it); at=dir<0 ? it.a : it.b; }   // through the hob's unit (its width kept, it moves along: 22 Nov 2026, Avalon Park E3's 200 mm between the wall and the hob)
        return out; };
      const L=chain(-1), R=chain(1), least=gp.e==='between' ? 0 : toPx(sp.end[gp.e]==='tall' ? KITCHEN_RULES.fillerLeastTallMm : KITCHEN_RULES.fillerLeastMm);
      const delta=(gp.b-gp.a)-least, side=[...L, ...R];
      if((!side.length || Math.abs(delta)<toPx(1)) && !gp.wide){ keepF.push([gp.a, gp.b, gp.e]); return; }   // (a wide one goes on to what can close it, below)
      const st=side.length && Math.abs(delta)>=toPx(1) ? stretch(side.map(i=>i.id), side.map(i=>i.b-i.a), delta) : { ws:side.map(i=>i.b-i.a), left:0 };
      // lay them again from their anchors: the units before the gap from where they start, those after it back from where they end
      let p=L.length ? L[L.length-1].a : null;
      for(let k=L.length-1;k>=0;k--){ const it=L[k], w=st.ws[k]; it.a=p; it.b=p+w; p+=w; }
      let q=R.length ? R[R.length-1].b : null;
      for(let k=R.length-1;k>=0;k--){ const it=R[k], w=st.ws[L.length+k]; it.b=q; it.a=q-w; q-=w; }
      side.forEach((it, k)=>{ const w=Math.round(toMm(st.ws[k])); if(Math.abs(w-mmw(it.id))>=1) made.push({ code:MODULES[it.id].hl.code, from:mmw(it.id), to:w }); });
      let a=L.length ? L[0].b : gp.a, b=R.length ? R[0].a : gp.b, r=toMm(b-a);
      // what is still wider than a filler takes a unit of its own made to it (PD, 22 Nov 2026, Avalon Park G1: with the run
      // in shutters, 643 mm at its end was left bare under the counter): a shutter unit where it is made that wide, else a
      // drawer unit; the filler a run's end keeps stays
      if(r>KITCHEN_RULES.fillerMaxMm && MADE_FILL.length){ const keepMm=gp.e==='between' ? 0 : toMm(least), want=r-keepMm;
        const id=MADE_FILL.find(x=>{ const z=window.HL_SIZES && HL_SIZES(MODULES[x], 'w'); return z && want>=z.min && want<=z.max; });
        const sw=id && stdOf(id), w=!id ? null : sw ? (sw.filter(x=>x<=want+0.5).sort((a, b)=>b-a)[0] || null) : window.HL_SNAP_W ? HL_SNAP_W(MODULES[id], want, 'down') : null;   // a drawer unit at a standard width only
        const free=(x, y)=>!sp.items.some(o=>o.a<y-1 && o.b>x+1);   // never over a unit already there
        if(id && w){ const wp=toPx(w), it=L.length || !R.length ? { id, a, b:a+wp, kind:'base' } : { id, a:b-wp, b, kind:'base' };
          if(free(it.a, it.b)){ sp.items.push(it); made.push({ code:MODULES[id].hl.code, from:mmw(id), to:w }); if(L.length || !R.length) a=it.b; else b=it.a; r=toMm(b-a); } } }
      // still too wide, beside the hob: the hob moves into it (its chimney follows: kitchen() after this) and the units on its
      // other side are filled again over the length it gave up, the oil pull-out kept against it (22 Nov 2026, Eaton Park
      // A2-2: 169 mm between the hob and the corner unit, the run on its other side already full)
      if(r>KITCHEN_RULES.fillerMaxMm && MADE_FILL.length){ const all2=sp.items.slice().sort((p,q)=>p.a-q.a), H=all2.find(i=>i.kind==='hob' && (near(i.b, a) || near(i.a, b)));
        if(H){ const right=near(H.b, a), keepMm=gp.e==='between' ? 0 : toMm(least), d=(b-a)-toPx(keepMm), seg=[]; let at=right ? H.a : H.b;
          for(;;){ const it=all2.find(i=>right ? near(i.b, at) : near(i.a, at)); if(!it || it.kind!=='base') break; seg.push(it); at=right ? it.a : it.b; }
          if(seg.length && d>0){ const pull=seg.find(i=>/[pP]ullout$/.test((MODULES[i.id].hl||{}).role||''));
            if(right){ H.a+=d; H.b+=d; } else { H.a-=d; H.b-=d; }
            const len=right ? H.a-at : at-H.b, f=fillUnits(len, [MADE_FILL[0]], pull ? [pull.id] : null, null);
            sp.items=sp.items.filter(i=>!seg.includes(i)); let p=right ? H.a : H.b;
            f.ids.forEach((id, k)=>{ const w=toPx(f.ws[k]); if(right){ sp.items.push({ id, a:p-w, b:p, kind:'base' }); p-=w; } else { sp.items.push({ id, a:p, b:p+w, kind:'base' }); p+=w; } });
            const left=Math.abs(p-at); if(toMm(left)>=KITCHEN_RULES.fillerMinMm) keepF.push(right ? [at, p, 'between'] : [p, at, 'between']);
            if(right){ a=H.b; } else { b=H.a; } r=toMm(b-a); } } }
      // still too wide, and the oil pull-out's width with at most a filler: a pull-out in it (Eden Park A3, a small U kitchen:
      // 200 mm between a corner unit and the hob, with nothing beside it to move), never a bare slot under the counter; set
      // against the unit beside the gap, what is left at the run's end, where its end filler goes (23 Nov 2026: Lakeside's
      // pull-out stood at the wall end and left 150 mm bare beside its blind corner unit)
      if(r>KITCHEN_RULES.fillerMaxMm && MADE_PULL){ const pw=mmw(MADE_PULL), rest=r-pw;   // (the pull-out closing it to the wall needs no filler there)
        if(rest>=-1 && rest<=KITCHEN_RULES.fillerMaxMm){ const wp=toPx(pw), atLo=gp.e==='hi' ? true : gp.e==='lo' ? false : (L.length || !R.length), it=atLo ? { id:MADE_PULL, a, b:a+wp, kind:'base' } : { id:MADE_PULL, a:b-wp, b, kind:'base' };
          if(!sp.items.some(o=>o.a<it.b-1 && o.b>it.a+1)){ sp.items.push(it); if(atLo) a=it.b; else b=it.a; r=toMm(b-a); } } }
      // still too wide, beside a corner unit made to measure (a blind corner unit, 950 to 1200 mm): the corner unit takes it,
      // else it is made narrower so the kit's narrowest unit fits beside it; never bare under the counter (13 Dec 2026, the
      // release gate: Lakeside's 375 mm between a 1150 blind corner unit and the fridge, too narrow for a 400 unit)
      if(r>KITCHEN_RULES.fillerMaxMm && MADE_FILL.length && window.HL_SIZES){
        const C=sp.items.find(i=>i.kind==='corner' && (near(i.b, a) || near(i.a, b))), cz=C && HL_SIZES(MODULES[C.id], 'w');
        if(C && cz && cz.max>cz.min){ const lo=near(C.b, a), cNow=toMm(C.b-C.a), keepMm=gp.e==='between' ? 0 : toMm(least), code=(MODULES[C.id].hl||{}).code;
          const setC=w=>{ const d=toPx(w-cNow); if(lo){ C.b+=d; a+=d; } else { C.a-=d; b-=d; } made.push({ code, from:cNow, to:Math.round(w) }); r=toMm(b-a); };
          const free=(x, y)=>!sp.items.some(o=>o!==C && o.a<y-1 && o.b>x+1);
          if(cNow+(r-keepMm)<=cz.max+0.5) setC(cNow+(r-keepMm));
          else { const opts=MADE_FILL.map(x=>({ x, z:HL_SIZES(MODULES[x], 'w') })).filter(o=>o.z).sort((p, q)=>p.z.min-q.z.min), o=opts[0];
            const need=o ? o.z.min+keepMm-r : Infinity, w2=cNow-need;
            if(o && need>0 && w2>=cz.min-0.5){ setC(w2); const wp=toPx(o.z.min), it=lo ? { id:o.x, a, b:a+wp, kind:'base' } : { id:o.x, a:b-wp, b, kind:'base' };
              if(free(it.a, it.b)){ sp.items.push(it); made.push({ code:MODULES[o.x].hl.code, from:mmw(o.x), to:o.z.min }); if(lo) a=it.b; else b=it.a; r=toMm(b-a); } } } } }
      if(r>=KITCHEN_RULES.fillerMinMm){ if(r<=KITCHEN_RULES.fillerMaxMm) keepF.push([a, b, gp.e]); else keepW.push([a, b, gp.e]); }
    });
    sp.fillers=keepF; sp.wide=keepW;
  }
  const sideLen = (room, s) => Hs(s) ? room.width() : room.height();
  const WALL_NAME = { T:'top wall', B:'bottom wall', L:'left wall', R:'right wall' };
  const kNote = t => { if(window.SpaceRules && SpaceRules.note) SpaceRules.note(t); };
  // the clear pieces of lo..hi once the occupied [a,b]s are taken out, each at least `min` long
  function subtract(lo, hi, occ, min){
    const out=[]; let cur=lo;
    occ.slice().sort((p,q)=>p[0]-q[0]).forEach(([a,b])=>{ if(a>cur) out.push([cur, Math.min(a,hi)]); cur=Math.max(cur,b); });
    if(cur<hi) out.push([cur,hi]);
    return out.filter(([a,b])=>b-a>=min);
  }
  // the landing in front of a door or opening on another wall (3 ft deep, a foot wider than it either side),
  // where it crosses the band a run on `side` takes: no unit stands on it
  // a side open to the next room across most of its length (an open kitchen's living side): an open edge, not a doorway
  const isOpenEdge = (room, o)=> !!(o.getAttr('open') && o.getAttr('passage') && o.getAttr('wpx')>=0.8*sideLen(room, o.getAttr('side')));
  let openEdgeRuns = false;   // small kitchens (SPACE_RULES.small): the runs go up to an open edge, with no landing kept there
  const openEdgeAt = (room, s, at)=>{ const perp = Hs(s) ? (at===0 ? 'L' : 'R') : (at===0 ? 'T' : 'B');
    return openEdgeRuns && (room.openings||[]).some(o=>o.getAttr('side')===perp && isOpenEdge(room, o)); };
  function entrySpans(room, side, depthPx, entryFt){
    const R={ x:room.x(), y:room.y(), w:room.width(), h:room.height() }, E=(entryFt || KITCHEN_RULES.entryFt)*FT, X=KITCHEN_RULES.entrySideFt*FT, out=[];
    const band = side==='T' ? {x:R.x,y:R.y,w:R.w,h:depthPx} : side==='B' ? {x:R.x,y:R.y+R.h-depthPx,w:R.w,h:depthPx}
               : side==='L' ? {x:R.x,y:R.y,w:depthPx,h:R.h} : {x:R.x+R.w-depthPx,y:R.y,w:depthPx,h:R.h};
    (room.openings||[]).forEach(o=>{ const t=o.getAttr('side'); if(t===side || o.getAttr('openType')!=='door' || (o.getAttr('open') && !o.getAttr('passage'))) return;
      if(openEdgeRuns && isOpenEdge(room, o)) return;
      const c=o.getAttr('off'), w=o.getAttr('wpx')+2*X;
      const z = t==='T' ? {x:R.x+c-w/2,y:R.y,w,h:E} : t==='B' ? {x:R.x+c-w/2,y:R.y+R.h-E,w,h:E} : t==='L' ? {x:R.x,y:R.y+c-w/2,w:E,h:w} : {x:R.x+R.w-E,y:R.y+c-w/2,w:E,h:w};
      if(overlapsRect(band, z)) out.push(Hs(side) ? [z.x-R.x, z.x+z.w-R.x] : [z.y-R.y, z.y+z.h-R.y]); });
    return out;
  }
  // a washroom's fixtures as its builder's sheet draws them (room attr fixtures: ft from the room's corner; prototype-5
  // server/public/plan.mjs toCanvas): boxes in px from its corner. A shower drawn as a fitting alone (a mixer on the wall)
  // is the 900 mm square of floor in front of it on its wall, the least a shower needs
  function nearestWall(room, f){ const W=room.width(), H=room.height(), d={ L:f.x0, R:W-f.x1, T:f.y0, B:H-f.y1 }; return Object.keys(d).sort((a,b)=>d[a]-d[b])[0]; }
  function washroomFixtures(room){
    return (room.getAttr('fixtures')||[]).map(f=>{ const b={ kind:f.kind, x0:f.x*FT, y0:f.y*FT, x1:(f.x+f.w)*FT, y1:(f.y+f.h)*FT, wall:f.wall||null, inset:!!f.inset };
      if(b.kind==='shower'){ const m=toPx(900), W=room.width(), H=room.height(), s=b.wall||nearestWall(room, b), cx=(b.x0+b.x1)/2, cy=(b.y0+b.y1)/2;
        if(Hs(s)){ if(b.x1-b.x0<m){ b.x0=Math.max(0, Math.min(W-m, cx-m/2)); b.x1=b.x0+m; } if(b.y1-b.y0<m){ if(s==='T') b.y1=Math.min(H, b.y0+m); else b.y0=Math.max(0, b.y1-m); } }
        else { if(b.y1-b.y0<m){ b.y0=Math.max(0, Math.min(H-m, cy-m/2)); b.y1=b.y0+m; } if(b.x1-b.x0<m){ if(s==='L') b.x1=Math.min(W, b.x0+m); else b.x0=Math.max(0, b.x1-m); } } }
      return b; });
  }
  // the stretches of wall s a vanity `depthPx` deep can take: its free spans (doors, swings, the way in), less what the WC
  // and the shower area stand in within that depth of the wall, with 150 mm beside the WC (none when `tight`: a basin the
  // sheet draws beside it) (px along the wall)
  function washroomSpans(room, s, fx, depthPx, tight){
    const W=room.width(), H=room.height(), band=depthPx+toPx(75);
    const occ=fx.filter(f=>f.kind==='wc' || f.kind==='shower').flatMap(f=>{ const m=f.kind==='wc' && !tight ? toPx(150) : 0;
      const on=s==='T' ? f.y0<band : s==='B' ? f.y1>H-band : s==='L' ? f.x0<band : f.x1>W-band; if(!on) return [];
      return [Hs(s) ? [f.x0-m, f.x1+m] : [f.y0-m, f.y1+m]]; });
    // a basin the sheet draws stands where the builder planned it: clear of the door itself, not of our reckoning of its
    // swing (Meridian Park F2's Toilet 1: the basin drawn by the door, which swings clear of it on the sheet)
    const base=tight ? subtract(WALL_HALF, sideLen(room, s)-WALL_HALF, openingSpans(room, s, { ignoreWindows:true }).map(([a,b])=>[a-4, b+4]), 0) : freeSpans(room, s, depthPx, false, 0);
    return base.flatMap(([a,b])=>subtract(a, b, occ, 0));
  }
  // the wall a washroom's tap lines run on (PD, 9 Nov 2026: "the tap lines are typically on one wall of a washroom only"):
  // as Claude read it off the sheet (fixtures kind wet), else the WC's wall when the shower, if there is one, is on it too
  function wetWall(room, fx){ const w=fx.find(f=>f.kind==='wet'); if(w && w.wall) return w.wall;
    const wc=fx.find(f=>f.kind==='wc'), sh=fx.find(f=>f.kind==='shower'); if(!wc) return null; const s=wc.wall || nearestWall(room, wc);
    return !sh || nearWall(room, sh, s) ? s : null; }
  const nearWall=(room, f, s)=>(s==='T' ? f.y0 : s==='B' ? room.height()-f.y1 : s==='L' ? f.x0 : room.width()-f.x1)<toPx(300);
  // over a WC set in the wall (inset: its cistern concealed, the flush plate on the wall) a frame in the recess over it, from
  // above the flush plate (1200 mm) to the door head line (2100 mm). PD, 9 Nov 2026, with a photo of one: "a closed wardrobe
  // above the WC, but you can also have open shelves. It's a very similar construct. You basically have a frame, and then
  // you decide if you want to give shutters or partial shutters, or just keep it completely open". Shutters (the vanity
  // wall cabinet, VW2S), open below and shutters above, or open (the open wall shelf, VOW-1RS, two of them), by the brief:
  // open when its look is open shelves or display, partly open when it asks for storage too, else shutters. As wide as the
  // recess, up to 900 mm, 250 mm deep (clear of a head over the WC), clear of the shower, of doors and windows and of
  // anything hung on that wall; under 600 mm, open shelves only. A frame SKU of SKU Creator's, its fronts a setting, is
  // its proper home (made of these two until then). Returns the units placed
  const WC_LO=1200, WC_HI=2100, WC_D=250;
  function wcCupboard(room, fx, name){
    const wc=fx.find(f=>f.kind==='wc' && f.inset); if(!wc || !window.HL_OVER_WC) return null;
    const cl=pick('vanityWall'), op=pick('vanityShelf'); if(!cl && !op) return null;
    const s=wc.wall || nearestWall(room, wc), L=sideLen(room, s), W=room.width(), H=room.height(), mid=Hs(s) ? (wc.x0+wc.x1)/2 : (wc.y0+wc.y1)/2;
    const onWall=b=>{ const x0=b.x-room.x(), y0=b.y-room.y(), x1=x0+b.w, y1=y0+b.h, k=toPx(700);
      return x1>0 && x0<W && y1>0 && y0<H && (s==='T' ? y0<k : s==='B' ? y1>H-k : s==='L' ? x0<k : x1>W-k); };
    const occ=[...(room.openings||[]).filter(o=>o.getAttr('side')===s && !(o.getAttr('openType')==='window' && (o.getAttr('sill')||3)*304.8>=WC_HI))
        .map(o=>[o.getAttr('off')-(o.getAttr('wpx')||0)/2, o.getAttr('off')+(o.getAttr('wpx')||0)/2]),
      ...fx.filter(f=>f.kind==='shower' && nearWall(room, f, s)).map(f=>Hs(s) ? [f.x0, f.x1] : [f.y0, f.y1]),
      ...layer.find('.modular').filter(g=>{ const d=MODULES[g.getAttr('modType')]||{}, m=(d.mountFt||0)*304.8, h=(g.getAttr('hft')||d.heightFt||0)*304.8;
          return roomOf(g)===room && m<WC_HI && m+h>WC_LO && onWall(boxOf(g)); })
        .map(g=>{ const c=Hs(s) ? g.x()-room.x() : g.y()-room.y(), hw=(g.getAttr('wft')||(MODULES[g.getAttr('modType')]||{}).wFt||0)*FT/2; return [c-hw, c+hw]; })];   // its own width, not its outline
    const sp=subtract(WALL_HALF, L-WALL_HALF, occ.map(([a,b])=>[a-toPx(3), b+toPx(3)]), 0).find(([a,b])=>mid>=a && mid<=b);
    const win=(room.openings||[]).some(o=>o.getAttr('side')===s && o.getAttr('openType')==='window' && Math.abs(o.getAttr('off')-mid)<(o.getAttr('wpx')||0)/2);
    const len=sp ? Math.floor(Math.min(900, toMm(sp[1]-sp[0]))/5)*5 : 0, t=briefText();
    const openLook=/open shel|display|airy|boho|plant/.test(t), storage=/storage|toiletr|linen/.test(t);
    let kind=openLook ? (storage ? 'partial' : 'open') : 'closed'; if(len<600 || !cl) kind='open'; if(kind==='open' && !op) kind='closed';
    const rows=kind==='closed' ? [[cl, WC_LO, WC_HI-WC_LO]] : kind==='partial' ? [[op, WC_LO, 450], [cl, WC_LO+450, WC_HI-WC_LO-450]] : [[op, WC_LO, 450], [op, WC_LO+450, WC_HI-WC_LO-450]];
    const zOf=(id, k)=>((MODULES[id]||{}).sizes||{})[k]||null, w=Math.min(len, ...rows.map(([id])=>(zOf(id, 'w')||{}).max||toMm(wpx(id))));
    if(!sp || rows.some(([id])=>w<((zOf(id, 'w')||{}).min||toMm(wpx(id)))-0.5)){
      kNote(`${name}: the WC is set in the wall, but ${win ? 'the window over it' : 'the shower or a unit beside it'} leaves no room for a cabinet or shelves over it; one is a choice to add by hand.`); return null; }
    const wp=toPx(w), c=Math.max(sp[0]+wp/2, Math.min(sp[1]-wp/2, mid)), placed=[];
    rows.forEach(([src, m, h])=>{ const zd=zOf(src, 'd'), zh=zOf(src, 'h'), dMm=zd ? Math.max(zd.min, Math.min(zd.max, WC_D)) : Math.round(MODULES[src].depthFt*304.8);
      const hMm=zh ? Math.max(zh.min, Math.min(zh.max, h)) : null, id=HL_OVER_WC(src, m, dMm, hMm && Math.abs(hMm-MODULES[src].heightFt*304.8)>=3 ? hMm : null);
      const g=id && placeModAt(id, room, s, c); if(!g) return;
      if(Math.abs(w-toMm(wpx(id)))>0.5){ g.setAttr('wft', wp/FT); g.offsetX(wp/2); }
      g.setAttr('overWc', true);   // (kept through the budget fit: js/budget_fit.js unitsOut, case 17)
      if(window.HL_MARK) HL_MARK(g); redrawModule(g); repriceModule(g); placed.push(g); });
    if(placed.length) kNote(`${name}: the WC is set in the wall, so ${kind==='closed' ? 'a cabinet with shutters' : kind==='partial' ? 'a cabinet open below with shutters above' : 'open shelves'} over it in its recess, ${w} mm wide, from ${WC_LO} to ${WC_HI} mm; ${kind==='closed' ? 'open shelves, or open below, are' : kind==='partial' ? 'all shutters or all open is' : 'shutters are'} a choice.`);
    return placed;
  }
  // the stretches of a wall a run can take: clear of doors and openings (and of windows when `strict`), of door
  // swings and of the floor in front of a doorless way in. Base units go under windows; wall units don't.
  function freeSpans(room, side, depthPx, strict, min, entryFt){
    const L=sideLen(room, side), m=4;
    const occ=openingSpans(room, side, strict ? null : {ignoreWindows:true})
      .concat(strict ? [] : swingSpansOnSide(room, side, depthPx), strict ? [] : entrySpans(room, side, depthPx, entryFt)).map(([a,b])=>[a-m, b+m]);
    return subtract(WALL_HALF, L-WALL_HALF, occ, min||0);
  }
  // the units that fill a stretch best: the most of it covered, then the fewest units, then the lowest price.
  // `first` goes first when that costs no cover (the drawer stack beside the hob); `once` at most once (the bottle pull-out)
  const fillMemo=new Map();
  // a kitchen's base units made to measure in the fill itself (PD, 22 Nov 2026, Avalon Park E3 and G1: with the run in
  // shutters, the catalogue's 800 mm alone left 200 to 650 mm bare under the counter): the shutter unit at any width it is
  // made in, on the 25 mm grid, and the drawer unit only below the shutter's least (it costs more, so it comes in only where
  // nothing else closes the run)
  const fillOptions=ids=>{ const out=[];
    ids.forEach(id=>{ const d=MODULES[id]; if(!d) return; const built=Math.round(mmw(id)); out.push({ id, mm:built, p:d.price||0 });
      const z=MADE_FILL.includes(id) && window.HL_SIZES && HL_SIZES(d, 'w'); if(!z || (z.step||1)>25) return;
      const sw=stdOf(id);
      for(let mm=Math.ceil(z.min/25)*25; mm<=z.max; mm+=25) if(mm!==built && (!sw || sw.includes(mm))) out.push({ id, mm, p:(d.price||0)*mm/built }); });
    const shut=out.filter(o=>MADE_FILL.includes(o.id)), least=shut.length ? Math.min(...shut.map(o=>o.mm)) : Infinity, dr=shut.length ? MADE_FILL.find(x=>!ids.includes(x)) : null;   // (a base run's fill only: never in the wall row)
    const z=dr && MODULES[dr] && window.HL_SIZES && HL_SIZES(MODULES[dr], 'w');
    const dsw=dr && stdOf(dr);
    if(z && (z.step||1)<=25) for(let mm=Math.ceil(z.min/25)*25; mm<least && mm<=z.max; mm+=25) if(!dsw || dsw.includes(mm)) out.push({ id:dr, mm, p:(MODULES[dr].price||0)*mm/Math.round(mmw(dr))*1.5 });
    return out; };
  function fillUnits(lenPx, ids, first, once){
    const G=25, N=Math.max(0, Math.floor((toMm(lenPx)+0.5)/G)), pool=[...new Set(ids.filter(Boolean))], opts=fillOptions(pool);
    const key=N+'|'+pool.join(',')+'|'+[].concat(first||'').join('+')+'|'+(once||'')+'|'+MADE_FILL.join(','), hit=fillMemo.get(key);
    if(hit) return { ids:hit.ids.slice(), ws:hit.ws.slice(), mm:hit.mm, gapMm:Math.max(0, Math.round(toMm(lenPx))-hit.mm) };
    const solve=n=>{ if(n<0) return null; const best=new Array(n+1).fill(null); best[0]={ u:[], k:0, p:0 };
      for(let t=0;t<=n;t++){ const cur=best[t]; if(!cur) continue;
        opts.forEach(o=>{ const s=t+Math.round(o.mm/G); if(s>n) return; const c={ u:cur.u.concat(o), k:cur.k+1, p:cur.p+o.p };
          const b=best[s]; if(!b || c.k<b.k || (c.k===b.k && c.p<b.p)) best[s]=c; }); }
      for(let t=n;t>=0;t--) if(best[t]) return { u:best[t].u, mm:t*G };
      return { u:[], mm:0 }; };
    const fixed=id=>({ id, mm:Math.round(mmw(id)), p:MODULES[id].price||0 });
    const withPre=(pre)=>{ const w=pre.reduce((s,id)=>s+Math.round(mmw(id)/G),0), r=solve(N-w); return r ? { u:pre.map(fixed).concat(r.u), mm:r.mm+w*G } : null; };
    let best=solve(N);
    if(once){ const r=withPre([once]); if(r && r.mm>best.mm) best=r; }
    // (`first` a list: those units first, kept even at a little less cover, the oil pull-out and drawers beside the hob)
    if(Array.isArray(first) && first.length){ for(let k=first.length;k>0;k--){ const r=withPre(first.slice(0, k)); if(r && r.mm>=best.mm-600){ best=r; break; } } }   // as many of them as fit, the first kept longest
    else if(first){ const r=withPre([first]); if(r && r.mm>=best.mm) best=r; }
    const out={ ids:best.u.map(o=>o.id), ws:best.u.map(o=>o.mm), mm:best.mm };
    fillMemo.set(key, out);
    return { ids:out.ids.slice(), ws:out.ws.slice(), mm:out.mm, gapMm:Math.max(0, Math.round(toMm(lenPx))-out.mm) };
  }
  // the L-corner units have their return on the left (seen from the front): each corner goes on the wall whose
  // left end it is (looking at that wall from inside the room), and its return runs along the other wall
  const CORNERS=[ {k:'top-left', host:'T',hAt:0, other:'L',oAt:0}, {k:'top-right', host:'R',hAt:0, other:'T',oAt:1},
                  {k:'bottom-right', host:'B',hAt:1, other:'R',oAt:1}, {k:'bottom-left', host:'L',hAt:1, other:'B',oAt:0} ];
  // a blind corner unit has its blind part at one end (L: the left end, seen from the room); that end goes into the corner.
  // The corner is at the host wall's left end when it is the start of a top or right wall, or the end of a bottom or left one
  const blindHand = c => ((c.hAt===0) === (c.host==='T' || c.host==='R')) ? 'L' : 'R';

  // what a planned kitchen comes to in the quote at its leanest, roughly: what the budget fit can bring it to (js/budget_fit.js
  // kitchenShare: its tall units and lofts out, each unit at its lowest grade). Its base and corner units, wall units over
  // three quarters of its base run and the counter, at the default woodwork discount: woodwork only, as the room shares are
  // counted (the budget is the whole order since PD's 11 Dec 2026; its shares divide the woodwork's part: js/budget_fit.js woodBudget)
  function planCost(P, kit){
    const cp=(typeof currentParams!=='undefined' && currentParams) || {}, G=window.GRADE_ORDER||['standard'];
    const price=(id, mm)=>{ const d=MODULES[id]; if(!d || typeof unitPrice!=='function') return 0;
      const v=G.map(g=>unitPrice(d, mm/304.8, d.heightFt, d.depthFt, g, {}, cp.finish||null)||0).filter(v=>v>0); return v.length ? Math.min(...v) : 0; };
    let list=0, run=0;
    P.all().forEach(sp=>sp.items.forEach(i=>{ if(i.kind==='tall') return; const mm=toMm(i.b-i.a); list+=price(i.id, mm); run+=mm; }));
    const w=kit.wall.map(pick).filter(Boolean)[0], wmm=w ? ((MODULES[w].hl||{}).w_mm || mmw(w)) : 0;
    if(wmm) list+=price(w, wmm)/wmm*run*0.75;
    if(MODULES.hlCounter) list+=price('hlCounter', run);
    const POL=window.HL_POLICY||{}, d=((((POL.classes||{}).modular||{}).discount)||{}).min;
    return list*(1-(d!=null ? d : 0.25));
  }

  function kitchen(K, plan){
    const kit=KIT[plan.gola ? 'gola' : 'handle'], KR=KITCHEN_RULES;
    // what homes like this one have at this budget (PD, 6 Dec 2026: "make the planner lay what real homes have"; js/budget_fit.js
    // HL_SHARE.real, engine/room_budget.js R8): the shape nearest their base run, wall units to about their wall run, a tall
    // unit, glass and lofts only where most of them have one. None for a kitchen alone, a wet kitchen or without the model
    const RT=!plan.wet && window.HL_SHARE && HL_SHARE.real ? HL_SHARE.real() : null, RK=RT && RT.kitchen;
    // the base run (PD, 22 Nov 2026: "All kitchens, by default, should have the pull-out drawers under the hob and one oil
    // pull-out, the thin one, but the rest should balance and try for more shutters, especially in smaller homes, because they
    // are cheaper to do"): the hob's drawer unit, one 200 mm oil pull-out beside it, and shutter units for the rest, made to
    // measure; a larger home (1,500 sq ft or more) also keeps one drawer stack beside the hob
    const homeSq=(()=>{ const c=(typeof currentCustomer!=='undefined' && currentCustomer) || {}, s=c.signals||{}; if(s.homeSqft) return +s.homeSqft;
      return layer.find('.room').reduce((t,r)=>t+r.width()*r.height(), 0)/(FT*FT); })();
    const lead=homeSq>=1500 ? pick(kit.lead) : null, fillIds=kit.fill.map(pick).filter(Boolean), once=kit.once ? pick(kit.once) : null;
    // under the hob, tandem drawers, or a built-in oven where the customer wants one (PD, 12 Dec 2026: "tandem drawers under the
    // hob or an integrated oven under the hob, whichever the customer wants"): the brief's words or its appliances. The oven
    // hob unit only where the catalogue has one live (V3 hasn't built it yet: SKU Creator V3's catalogue map, BBOHM)
    const sig=((typeof currentCustomer!=='undefined' && currentCustomer && currentCustomer.signals)||{});
    const wantsOven=/\b(oven|otg|bak(e|es|ing)|baker)\b/.test(plan.brief||'') || (sig.appliances||[]).map(String).some(a=>/oven/i.test(a));
    const ovenHob=wantsOven ? pick(plan.gola ? 'golaHobOvenBase' : 'kHobOvenBase') : null;
    const hob=ovenHob || pick(kit.hob), sink=pick(kit.sink), corner=pick(kit.corner);
    if(wantsOven) kNote(ovenHob ? 'Kitchen: a built-in oven under the hob, as the brief asks.' : 'Kitchen: the brief asks for an oven, but this catalogue has no hob unit with a built-in oven yet, so the hob keeps its drawers.');
    // a gas cylinder unit in every kitchen (PD, 12 Dec 2026: "One thing that every kitchen should have by default is ... a
    // cylinder unit"): the one-shutter cylinder unit of the run's own line (B2S's G1S, GOLA-B2S's GOLA-G1S), at its built
    // width; beside the hob on the side the oil pull-out doesn't take, else in the shutter unit nearest the hob, never under
    // the sink. A catalogue with no cylinder unit (SKU Creator V2's) lays none and says so
    const cylOf=n=>{ const f=fillIds[0], code=f && ((MODULES[f].hl||{}).code||''), want=code.replace(/B2S.*$/, 'G'+n+'S'); if(!want || want===code) return null;
      const ok=id=>{ const d=MODULES[id], h=d && d.hl; return !!(h && h.code===want && h.room==='Kitchen' && !d.discontinued && !(window.SCV3_SUNSET && SCV3_SUNSET.old(id))); };
      return Object.keys(MODULES).filter(ok).sort((p, q)=>mmw(p)-mmw(q))[0] || null; };
    const cyl=cylOf(1), cyl2=cylOf(2);                                               // its two-shutter one only takes a shutter unit's place (below)
    MADE_FILL=[...fillIds, pick(kit.lead)].filter(Boolean); MADE_PULL=kit.once ? pick(kit.once) : null;
    // the counter sits on whichever base units this kitchen uses; the hob and sink sit on the counter
    const baseH = Math.max(...[lead, ...fillIds, hob].filter(Boolean).map(id=>MODULES[id].heightFt));
    MODULES.hlCounter.baseFt = baseH;
    MODULES.hob.baseFt = MODULES.sink.baseFt = baseH + MODULES.hlCounter.heightFt;
    layer.find('.bay').forEach(n=>n.destroy());
    if(!hob || !fillIds.length) return;
    const SR=window.SpaceRules, small=!!(SR && SR.small && SR.small.kitchen(K));
    openEdgeRuns = small && !!(window.SPACE_RULES && SPACE_RULES.small && SPACE_RULES.small.kitchenToOpenEdge);

    const S=['T','B','L','R'];
    const baseD=Math.max(...[hob, ...fillIds].map(id=>MODULES[id].depthFt))*FT, cD=MODULES.hlCounter.depthFt*FT, band=Math.max(baseD, cD);
    // the fridges this kitchen may take, best first: what the budget, the floor and the brief call for, then smaller
    const floorSqft=(window.PlanEdit && PlanEdit.insideFt ? PlanEdit.insideFt(K).reduce((a,b)=>a*b) : K.width()*K.height()/(FT*FT));
    const CK=KR.compact, compactK=!!(CK && floorSqft<CK.underSqft);
    // a fridge the brief names (signals.appliances: 'fridge4D') is the one; no white one unless it is named (PD, 15 Oct
    // 2026: no white; the 650 L French door is white)
    const askedA=(((typeof currentCustomer!=='undefined' && currentCustomer && currentCustomer.signals)||{}).appliances||[]).map(String);
    // of each kind, one of its models with 3D (js/hl_catalogue.js HL_FRIDGES), varied home to home by the kitchen's size and
    // the brief, the same home always the same (PD, 15 Nov 2026: "We should have more 3D of the refrigerators")
    const fSalt=`${Math.round(K.width())}x${Math.round(K.height())}|${plan.brief||''}`, fHash=t=>{ let h=2166136261; for(const c of t) h=Math.imul(h^c.charCodeAt(0), 16777619); return h>>>0; };
    const fridgeOf=r=>{ const list=[...new Set([...((window.HL_FRIDGES||{})[r]||[]), (window.HL_APPLIANCES||{})[r]])].filter(id=>id && SKUS[id] && (askedA.includes(r) || !/\bwhite\b/i.test(SKUS[id].name||''))).sort();
      return list.length ? list[fHash(fSalt+r)%list.length] : null; };
    const FR=KR.fridges||[], live=r=>!!fridgeOf(r);
    let first=FR.findIndex(f=> f.brief ? f.brief.test(plan.brief||'') : (plan.budget||0)>=(f.minBudget||0) && floorSqft>=(f.minSqft||0));
    if(floorSqft<KR.fridgeSmallSqft) first=FR.findIndex(f=>f.role==='fridge1D');
    const named=FR.findIndex(f=>askedA.includes(f.role) && live(f.role)); if(named>=0) first=named;
    if(first<0) first=FR.length-1;
    const fridgeOpts=FR.slice(first).filter(f=>!f.brief || f.brief.test(plan.brief||'')).filter(f=>live(f.role))
      .map(f=>{ const id=fridgeOf(f.role); return { role:f.role, id, wMm:Math.round(SKUS[id].w*304.8), name:SKUS[id].name }; });
    const wanted=FR[first] && FR[first].role, fallback = wanted && !live(wanted) && fridgeOpts[0] ? fridgeOpts[0] : null;
    if(!fridgeOpts.length) fridgeOpts.push({ role:null, id:null, wMm:KR.fridgeMm-KR.fridgeBayExtraMm, name:null });
    const bayPx=f=>toPx(f.wMm+KR.fridgeBayExtraMm);
    // the kitchen is planned with every corner unit, then with each in turn left out (a blind corner there),
    // then with none; the plan that seats the sink and the hob best, with the most base run, is laid
    // (maxWalls: a kitchen kept to an L for its share of the budget, below; forced: the walls of a layout chosen for it)
    const choice=window.SCLayouts ? SCLayouts.choice(K) : null, forced=choice && choice.walls ? String(choice.walls).split('') : null;
    // the tall pieces together: the fridge beside the tall units, one bank at one run end, the counter and the wall units
    // running unbroken past it (PD, 11 Dec 2026: "make tall pieces together the rule where possible, that is very, very
    // important. Where not possible, there should always be a second option to keep them separate"). The layout kept
    // apart is the kitchen's second choice (js/room_layouts.js, tall:'apart')
    const tallApart=!!(choice && choice.tall==='apart');
    const planK = ([off, fridgeFirst, dropShort, maxWalls]) => {
    const notes=[]; const kNote=t=>notes.push(t);
    const minUnit=Math.min(...fillIds.map(wpx)), runMin=toPx(compactK && CK.runMinMm ? CK.runMinMm : KR.runMinMm), cw=corner ? wpx(corner) : 0;
    const wins=s=>(K.openings||[]).filter(o=>o.getAttr('side')===s && o.getAttr('openType')==='window');
    const hasDoor=s=>(K.openings||[]).some(o=>o.getAttr('side')===s && o.getAttr('openType')==='door');
    const room=sp=>sp.hi-sp.lo;
    // an end of a run: against a side wall, at a door or opening, at a corner unit, at a tall unit
    // (a blind corner: the end of the run that goes through to the wall sits behind the other run's counter; only
    // a base unit goes there, never the hob or the sink)
    const EDGE={ wall:toPx(KR.hobFromWallMm), door:toPx(compactK && CK.hobFromEndMm ? CK.hobFromEndMm : KR.hobFromEndMm), corner:0, blind:band+toPx(KR.hobFromWallMm), tall:toPx(KR.hobFromEndMm) };
    const DEAD=sp=>[sp.end.lo==='blind' ? band : 0, sp.end.hi==='blind' ? band : 0];

    // 1. the stretches a run can take on each wall; a run needs two units, or a corner unit to turn with
    const cand={}; S.forEach(s=>{ const L=sideLen(K,s), e=WALL_HALF+8;
      cand[s]=freeSpans(K, s, band, false, 0, compactK ? CK.entryFt : null).map(([a,b])=>({ side:s, a, b, lo:a, hi:b, items:[], counter:{ lo:a, hi:b },
        end:{ lo: a<=e && !openEdgeAt(K, s, 0) ? 'wall' : 'door', hi: b>=L-e && !openEdgeAt(K, s, 1) ? 'wall' : 'door' } })); });   // at an open edge the run ends in open floor
    const atCorner=(s, at)=>{ const L=sideLen(K,s), e=WALL_HALF+8; return cand[s].find(sp=>at===0 ? sp.a<=e : sp.b>=L-e); };
    const turns=sp=>CORNERS.some(c=>{ const mine = c.host===sp.side ? c.hAt : c.other===sp.side ? c.oAt : -1; if(mine<0) return false;
      if(atCorner(sp.side, mine)!==sp) return false; const o=atCorner(c.host===sp.side ? c.other : c.host, c.host===sp.side ? c.oAt : c.hAt);
      return !!(corner && o && o.b-o.a>=cw && sp.b-sp.a>=cw && (o.b-o.a>=runMin || sp.b-sp.a>=runMin)); });
    // (a small kitchen is also planned without a short wall that is only there to turn a corner: that corner then
    // takes the fridge or a tall unit at the end of the long run)
    S.forEach(s=>{ cand[s]=cand[s].filter(sp=>sp.b-sp.a>=runMin || (!dropShort && turns(sp))); });
    const total=s=>cand[s].reduce((t,sp)=>t+sp.b-sp.a, 0);
    // runs facing each other keep the aisle: when they can't, the wall with less run gives way
    const across=s=>(Hs(s) ? K.height() : K.width())-2*WALL_HALF, aisleOK=s=>across(s)-2*band >= KR.aisleFt*FT;
    [['T','B'],['L','R']].forEach(([p,q])=>{ if(total(p) && total(q) && !aisleOK(p)){ const drop = total(p)>=total(q) ? q : p;
      kNote(`Kitchen: no run on the ${WALL_NAME[drop]}: it would leave less than ${KR.aisleFt} ft to walk between it and the run opposite.`); cand[drop]=[]; } });
    // run ends that face each other across a corner keep a walkway between them: the end that gives up less is trimmed
    const rectOf=sp=>{ const x0=K.x(), y0=K.y(), W=K.width(), Hh=K.height();
      return sp.side==='T' ? {x0:x0+sp.a, x1:x0+sp.b, y0, y1:y0+band} : sp.side==='B' ? {x0:x0+sp.a, x1:x0+sp.b, y0:y0+Hh-band, y1:y0+Hh}
           : sp.side==='L' ? {x0, x1:x0+band, y0:y0+sp.a, y1:y0+sp.b} : {x0:x0+W-band, x1:x0+W, y0:y0+sp.a, y1:y0+sp.b}; };
    const dist=(A,B)=>Math.hypot(Math.max(0, B.x0-A.x1, A.x0-B.x1), Math.max(0, B.y0-A.y1, A.y0-B.y1));
    const need=(compactK ? CK.endGapFt : KR.endGapFt)*FT, step=toPx(25);
    // in a compact kitchen two run ends with a door or passage in the corner between them keep no gap of their own: the
    // doorway's landing and swing already keep the way in clear (PD, 12 Dec 2026, his 9 x 9 kitchen: "it's so hard to place
    // units in the kitchen in the 2D form. In 3D form, we hardly need space"; the fridge stopped 35 cm short of the door
    // and the east wall stayed bare below the passage)
    // only a way into the kitchen: a door on through to a room reached by way of the kitchen (a utility, a balcony, a toilet,
    // a store) keeps its walkway, as sc:walk.min measures it (12 Dec 2026: the reddy brief on open-kitchen-3bhk, the sink
    // unit shut the way to the utility below 2.5 ft)
    const ONWARD=['utility','balcony','toilet','stoilet','store','service'];
    const onward=o=>{ const s=o.getAttr('side'), c=o.getAttr('off'), e=0.5*FT;
      const p = s==='T' ? { x:K.x()+c, y:K.y()-e } : s==='B' ? { x:K.x()+c, y:K.y()+K.height()+e } : s==='L' ? { x:K.x()-e, y:K.y()+c } : { x:K.x()+K.width()+e, y:K.y()+c };
      const r=layer.find('.room').find(r=>r!==K && p.x>r.x() && p.x<r.x()+r.width() && p.y>r.y() && p.y<r.y()+r.height());
      return !!(r && ONWARD.includes(r.getAttr('rtype'))); };
    // the doorways on the kitchen's walls as { side, c, w, on }: its own, and those a room reached through the kitchen keeps
    // on the wall it shares with the kitchen (the utility's door is often the utility's: 12 Dec 2026, open-kitchen-3bhk)
    const doorways=(()=>{ const out=[], tol=0.3*FT, isDoor=o=>o.getAttr('openType')==='door' && !(o.getAttr('open') && !o.getAttr('passage'));
      (K.openings||[]).forEach(o=>{ if(isDoor(o)) out.push({ side:o.getAttr('side'), c:o.getAttr('off'), w:o.getAttr('wpx'), on:onward(o) }); });
      layer.find('.room').filter(r=>r!==K && ONWARD.includes(r.getAttr('rtype'))).forEach(r=>(r.openings||[]).forEach(o=>{ if(!isDoor(o)) return;
        const s=o.getAttr('side'), c=o.getAttr('off'), w=o.getAttr('wpx');
        const m = s==='R' && Math.abs(r.x()+r.width()-K.x())<tol ? { side:'L', c:r.y()+c-K.y() }
          : s==='L' && Math.abs(r.x()-K.x()-K.width())<tol ? { side:'R', c:r.y()+c-K.y() }
          : s==='B' && Math.abs(r.y()+r.height()-K.y())<tol ? { side:'T', c:r.x()+c-K.x() }
          : s==='T' && Math.abs(r.y()-K.y()-K.height())<tol ? { side:'B', c:r.x()+c-K.x() } : null;
        if(m && m.c+w/2>0 && m.c-w/2<sideLen(K, m.side)) out.push({ side:m.side, c:m.c, w, on:true }); }));
      return out; })();
    const doorIn=(a, b, want)=>{ const L=sideLen(K, a.side), c0=(b.side==='L' || b.side==='T'), lo=c0 ? 0 : a.b, hi=c0 ? a.a : L;
      return doorways.some(o=>o.side===a.side && o.on===want && o.c+o.w/2>lo && o.c-o.w/2<hi); };
    const wayIn=(a, b)=>doorIn(a, b, false);
    const wayBetween=(p, q)=>compactK && (wayIn(p, q) || wayIn(q, p));
    // a corner with the way on to a room reached through the kitchen keeps the full run-end gap, not the compact one: the
    // way to the door runs between the two run ends (the reddy brief's utility door, its runs 1.5 ft apart at 2.25)
    const needFor=(p, q)=>compactK && (doorIn(p, q, true) || doorIn(q, p, true)) ? Math.max(need, KR.endGapFt*FT) : need;
    for(let guard=0; guard<400; guard++){
      let pinch=null;
      S.forEach(s=>cand[s].forEach(p=>S.forEach(t=>{ if(Hs(s)===Hs(t)) return; cand[t].forEach(q=>{ const d=dist(rectOf(p), rectOf(q)); if(d>0.5 && d<needFor(p, q) && !pinch && !wayBetween(p, q)) pinch=[p,q]; }); })));
      if(!pinch) break;
      // trim the end of each nearer the other; take the cut that costs less run
      const cut=sp=>{ const o=pinch[0]===sp ? pinch[1] : pinch[0], r=rectOf(o), mid = Hs(sp.side) ? (r.x0+r.x1)/2-K.x() : (r.y0+r.y1)/2-K.y();
        return Math.abs(mid-sp.a)<Math.abs(mid-sp.b) ? 'a' : 'b'; };
      const [p,q]=pinch, lp=p.b-p.a, lq=q.b-q.a, victim = lp<=lq ? p : q, e=cut(victim);
      if(e==='a'){ victim.a+=step; victim.lo=victim.a; victim.counter.lo=victim.a; victim.end.lo='door'; } else { victim.b-=step; victim.hi=victim.b; victim.counter.hi=victim.b; victim.end.hi='door'; }
      if(victim.b-victim.a<minUnit) cand[victim.side]=cand[victim.side].filter(x=>x!==victim);
    }
    const use=new Set(S.filter(s=>cand[s].length)), avail=[...use];
    // the walls a layout chosen for this kitchen runs on (js/room_layouts.js), while each still takes a run
    if(forced && forced.every(s=>use.has(s))) S.forEach(s=>{ if(!forced.includes(s)){ use.delete(s); cand[s]=[]; } });
    // an L: the two walls that meet with the most run on them (else the longest wall)
    // a U (three walls: the one with least run left out) or a parallel kitchen (the two facing walls with most run), tried
    // where the fullest plan leaves no end for the fridge or the tall units (PD, 23 Nov 2026, below)
    // a U without a named wall ('-T'): every three of the four is tried, not only the one dropping the least run (PD, 11 Dec
    // 2026, his 9 x 9 kitchen: the right wall dropped for 33 mm less run than the left, top, bottom and right never tried)
    else if(typeof maxWalls==='string' && maxWalls[0]==='-' && use.size>3){ const d=maxWalls[1]; if(use.has(d)){ use.delete(d); cand[d]=[]; } }
    else if(maxWalls===3 && use.size>3){ const ws=[...use].sort((a,b)=>total(a)-total(b)); use.delete(ws[0]); cand[ws[0]]=[]; }
    else if(maxWalls==='par' && use.size>2){ const pair=[['T','B'],['L','R']].filter(([p,q])=>use.has(p) && use.has(q)).sort((x,y)=>total(y[0])+total(y[1])-total(x[0])-total(x[1]))[0];
      if(pair) [...use].forEach(s=>{ if(!pair.includes(s)){ use.delete(s); cand[s]=[]; } }); }
    else if(maxWalls===1 && use.size>1){ const keep=[...use].sort((a,b)=>total(b)-total(a))[0]; [...use].forEach(s=>{ if(s!==keep){ use.delete(s); cand[s]=[]; } }); }
    else if(maxWalls===2 && use.size>maxWalls){ const ws=[...use];
      const pairs=ws.flatMap(a=>ws.filter(b=>b>a && Hs(a)!==Hs(b)).map(b=>[a, b])).sort((p,q)=>total(q[0])+total(q[1])-total(p[0])-total(p[1]));
      const keep=new Set(pairs[0] || [ws.sort((a,b)=>total(b)-total(a))[0]]);
      ws.forEach(s=>{ if(!keep.has(s)){ use.delete(s); cand[s]=[]; } }); }
    if(!use.size){ kNote('Kitchen: no wall has room for a base run.'); return { notes, score:-1 }; }
    const R=cand, all=()=>[...use].flatMap(s=>R[s]);

    // 2. the corner units first, where two runs meet; the runs continue from them
    // a corner unit is dead when its other run holds nothing but tall units; in a compact kitchen a run holding the fridge
    // beside the corner's leg is not: the corner is the small L counter by the fridge (PD, 12 Dec 2026, his 9 x 9 kitchen:
    // "a little bit more space for the corner counter to actually be a little bit of an L")
    const deadRun=o=>!o.items.some(i=>i.kind!=='tall' && i.kind!=='corner') && !(compactK && o.fridge);
    const cornersUsed=[], cornerOther=[];                                       // (each corner unit's other run, checked once the runs are filled)
    CORNERS.forEach(c=>{
      const h=atCorner(c.host, c.hAt), o=atCorner(c.other, c.oAt); if(!h || !o || !use.has(c.host) || !use.has(c.other)) return;
      const Lh=sideLen(K, c.host), Lo=sideLen(K, c.other);
      if(corner && !off.has(c.k) && h.b-h.a>=cw && o.b-o.a>=cw){
        const at = c.hAt===0 ? WALL_HALF : Lh-WALL_HALF-cw;
        h.items.push({ id:corner, a:at, b:at+cw, kind:'corner' });
        if(c.hAt===0){ h.lo=at+cw; h.end.lo='corner'; } else { h.hi=at; h.end.hi='corner'; }
        if(c.oAt===0){ o.lo=WALL_HALF+cw; o.end.lo='corner'; o.counter.lo=WALL_HALF+cD; } else { o.hi=Lo-WALL_HALF-cw; o.end.hi='corner'; o.counter.hi=Lo-WALL_HALF-cD; }
        cornersUsed.push(c.k); cornerOther.push(o);
      } else {                                                                      // no room for it: the other run stops short (a blind corner)
        // the run that goes through takes a blind corner unit, its blind part behind the other run; with none, that
        // stretch is dead (only a plain base unit, never the hob or the sink)
        const bid = kit.blind && pick(kit.blind[blindHand(c)]), bw = bid ? wpx(bid) : 0;
        if(bid && h.b-h.a>=bw){ const at = c.hAt===0 ? WALL_HALF : Lh-WALL_HALF-bw;
          h.items.push({ id:bid, a:at, b:at+bw, kind:'corner' });
          if(c.hAt===0){ h.lo=at+bw; h.end.lo='corner'; } else { h.hi=at; h.end.hi='corner'; }
          cornersUsed.push(c.k+', blind'); cornerOther.push(o); }
        else if(c.hAt===0) h.end.lo='blind'; else h.end.hi='blind';
        // the other run meets the blind corner unit's front, not the counter's 600 mm: stopped there, it left a 46 mm gap
        // by the unit (and 22 mm of it under its counter) that no filler closed (PD, 15 Nov 2026: "in the base cabinet on
        // the right side of the hob unit, there seems to be some kind of gap")
        const stop = bid && h.items.some(i=>i.id===bid) ? toPx(Math.round(MODULES[bid].depthFt*304.8)) : band;
        if(c.oAt===0){ o.lo=Math.max(o.lo, WALL_HALF+stop); o.end.lo='corner'; o.counter.lo=WALL_HALF+cD; }
        else { o.hi=Math.min(o.hi, Lo-WALL_HALF-stop); o.end.hi='corner'; o.counter.hi=Lo-WALL_HALF-cD; }
      }
    });
    // what is still free in a run, between the things placed on it
    const freeIn=sp=>subtract(sp.lo, sp.hi, sp.items.filter(i=>i.kind==='hob' || i.kind==='sink').map(i=>[i.a,i.b]), 0);

    // 3. the stacks at the run ends: tall units (oven tower, then a pantry or the slim pull-out) and the fridge,
    //    at an end that meets a side wall (first) or a door, never in front of a window, leaving the hob its clearance
    // the slim pull-out of the kit's own line: a Gola kitchen takes GOLA-T1SPOJC (release 59), the handle one only from
    // a catalogue without it (on the Gola plinth then: the cut list sets its legs)
    const slim=()=>pick(kit.slim) || pick('kTallPullout');
    // tall units only where the kitchen's own budget and its walls are big enough (KR.tallFrom; a pantry asked for in the
    // brief still comes), else where most homes like this one have one (RK.withTall)
    const TF=KR.tallFrom, kSplit=window.HL_SHARE && HL_SHARE.split && HL_SHARE.split(), kRoom=kSplit && kSplit.home && kSplit.home.rooms && kSplit.home.rooms.kitchen;
    const kRs=kRoom && kRoom.rs ? kRoom.rs : (plan.budget||0)*((kSplit && kSplit.kitchenTarget) || 0.4);
    const perimFt=(window.PlanEdit && PlanEdit.insideFt ? PlanEdit.insideFt(K) : [K.width()/FT, K.height()/FT]).reduce((a,b)=>a+b)*2;
    const tallFits=!TF || (kRs>TF.kitchenRs && perimFt>=TF.perimeterFt);
    if(TF && !tallFits && !plan.pantry) kNote(`Kitchen: no tall unit: ${perimFt<TF.perimeterFt ? `its walls come to ${Math.round(perimFt)} ft, under ${TF.perimeterFt} ft` : `its budget is ₹${(kRs/100000).toFixed(1)}L, not over ₹${TF.kitchenRs/100000}L`}.`);
    const tallIds = !tallFits && !plan.pantry ? [] : RK && RK.withTall<0.5 && !plan.pantry ? []
      : [pick(kit.tall), plan.pantry && !plan.gola ? pick('kPantry') : slim()].filter(Boolean);
    const endsNow=()=>all().flatMap(sp=>['lo','hi'].filter(e=>sp.end[e]==='wall' || sp.end[e]==='door').map(e=>({ sp, e })))
      .sort((p,q)=>(p.sp.end[p.e]==='wall' ? 0 : 1)-(q.sp.end[q.e]==='wall' ? 0 : 1));
    const roomAt=({sp, e})=>{ const fixed=sp.items.filter(i=>i.kind==='hob' || i.kind==='sink');
      const near = e==='hi' ? fixed.reduce((m,i)=>Math.max(m, i.b), sp.lo) : fixed.reduce((m,i)=>Math.min(m, i.a), sp.hi);
      const nearHob = fixed.some(i=>i.kind==='hob' && (e==='hi' ? i.b===near : i.a===near));
      return Math.abs((e==='hi' ? sp.hi : sp.lo)-near) - (nearHob ? toPx(KR.hobFromEndMm) : 0); };
    // the fridge's own depth stands past the units' band, so a bay by a door can stand in its swing though the run is clear
    // of it (15 Nov 2026: four kitchens of the tiers sweep, the fridge in the door's swing): the bay at a door end goes
    // inside the tall units where that clears the swing, and an end whose bay is clear comes first
    const swingFn=window.SpaceRules && (SpaceRules.inSwing || SpaceRules._inSwing);
    const bayHits=(side, a, b, f)=>{ if(!swingFn) return false; const dep=(((SKUS[f && f.id]||{}).d)||2.4)*FT, X=K.x(), Y=K.y(), W=K.width(), Hh=K.height();
      const box = side==='T' ? { x:X+a, y:Y, w:b-a, h:dep } : side==='B' ? { x:X+a, y:Y+Hh-dep, w:b-a, h:dep } : side==='L' ? { x:X, y:Y+a, w:dep, h:b-a } : { x:X+W-dep, y:Y+a, w:dep, h:b-a };
      return (K.openings||[]).some(o=>o.getAttr('openType')==='door' && swingFn(box, K, o)); };
    const bayAt=({sp, e}, ids, f, out)=>{ const p0 = e==='hi' ? sp.hi : sp.lo, d = e==='hi' ? -1 : 1, off = out ? 0 : sum(ids), w=bayPx(f), a0=p0+d*off; return d<0 ? [a0-w, a0] : [a0, a0+w]; };
    // (at a wall end too: a door on the next wall swings into the corner a run ends in)
    const bayIn=(x, ids, f)=>{ const out=x.sp.end[x.e]==='door';
      if(out && !bayHits(x.sp.side, ...bayAt(x, ids, f, true), f)) return 'out'; return (!out || ids.length) && !bayHits(x.sp.side, ...bayAt(x, ids, f, false), f) ? 'in' : null; };
    // in a compact kitchen the fridge alone goes at the run end nearest the way in, on a run that is or turns into the
    // window's wall (the sink's): door, fridge, then the sink (PD, 12 Dec 2026: "Keep the fridge next to the door, closest
    // to the door, and then next to the sink")
    const NEXT={ L:{ lo:'T', hi:'B' }, R:{ lo:'T', hi:'B' }, T:{ lo:'L', hi:'R' }, B:{ lo:'L', hi:'R' } };
    const winSides=S.filter(s=>wins(s).length), entries=(K.openings||[]).filter(o=>o.getAttr('openType')==='door'), ways=entries.filter(o=>!o.getAttr('passage')).length ? entries.filter(o=>!o.getAttr('passage')) : entries;
    const ptOf=(s, p)=>s==='T' ? [p, 0] : s==='B' ? [p, K.height()] : s==='L' ? [0, p] : [K.width(), p];
    const doorDist=({sp, e})=>{ const [x, y]=ptOf(sp.side, e==='hi' ? sp.hi : sp.lo); return Math.min(Infinity, ...ways.map(o=>{ const [ox, oy]=ptOf(o.getAttr('side'), o.getAttr('off')); return Math.hypot(x-ox, y-oy); })); };
    const toSink=({sp, e})=>{ if(!winSides.length || winSides.includes(sp.side)) return 0; const o=e==='hi' ? 'lo' : 'hi'; return sp.end[o]==='corner' && winSides.includes(NEXT[sp.side][o]) ? 0 : 1; };
    const endsFor=(ids, f)=>{ let e=endsNow(); if(compactK && !ids.length) e=e.slice().sort((p, q)=>toSink(p)-toSink(q) || doorDist(p)-doorDist(q)); return e.filter(x=>bayIn(x, ids, f)).concat(e.filter(x=>!bayIn(x, ids, f))); };
    const stack=({sp, e}, ids, fr)=>{                                          // fr: the fridge for the bay, or none
      const p0 = e==='hi' ? sp.hi : sp.lo; let p=p0; const d = e==='hi' ? -1 : 1, fridgeOut = sp.end[e]==='door' && !(fr && bayIn({ sp, e }, ids, fr)==='in');
      const put=w=>{ const a = d<0 ? p-w : p; p+=d*w; return [a, a+w]; };
      if(fr && fridgeOut){ sp.fridge=put(bayPx(fr)); sp.fridgeIs=fr; }
      ids.forEach(id=>{ const [a,b]=put(wpx(id)); sp.items.push({ id, a, b, kind:'tall' }); });
      if(fr && !fridgeOut){ sp.fridge=put(bayPx(fr)); sp.fridgeIs=fr; }
      if(fr && ids.length) together=true;                                       // the fridge in the tall units' stack
      (sp.stackOut=sp.stackOut||{})[e]=sp.end[e]; (sp.stackSpan=sp.stackSpan||{})[e] = e==='hi' ? [p, p0] : [p0, p];   // what is beyond it, and where it stands
      if(e==='hi'){ sp.hi=p; sp.end.hi='tall'; sp.counter.hi=p; } else { sp.lo=p; sp.end.lo='tall'; sp.counter.lo=p; }
      sp.stacked=true; };
    const clearOfWindow=({sp, e}, w)=>{ const a = e==='hi' ? sp.hi-w : sp.lo, b=a+w; return !wins(sp.side).some(o=>{ const c=o.getAttr('off'), ow=o.getAttr('wpx'); return c+ow/2>a && c-ow/2<b; }); };
    // a stack faces the kitchen: the floor in front of it (a counter's depth and a walkway) clear of every other run, so a
    // tall unit at the end of a short run is never boxed in by the run that turns beside it (PD, 23 Nov 2026, Avalon Park
    // G2: "the tall unit is facing the side instead of the front, which is illogical and should have been front-facing")
    const frontClear=({sp, e}, w)=>{ const a = e==='hi' ? sp.hi-w : sp.lo, b=a+w, deep=band+toPx(900), X=K.x(), Y=K.y(), W=K.width(), Hh=K.height();
      const z = sp.side==='T' ? {x0:X+a, x1:X+b, y0:Y+band, y1:Y+deep} : sp.side==='B' ? {x0:X+a, x1:X+b, y0:Y+Hh-deep, y1:Y+Hh-band}
              : sp.side==='L' ? {x0:X+band, x1:X+deep, y0:Y+a, y1:Y+b} : {x0:X+W-deep, x1:X+W-band, y0:Y+a, y1:Y+b};
      return !all().some(o=>{ if(o===sp || o.b-o.a<1) return false; const r=rectOf(o); return r.x0<z.x1-1 && r.x1>z.x0+1 && r.y0<z.y1-1 && r.y1>z.y0+1; }); };
    const fits=(x, w)=>clearOfWindow(x, w) && roomAt(x)>=w && frontClear(x, w);
    let tallDone=false, fridgeDone=null, together=false;
    // the tall units into the stack of a fridge laid on its own (a plan that keeps the fridge's bay first, below), inward of it
    // (PD, 11 Dec 2026, his kitchen: the fridge at the door end of one wall, the tall units alone at the end of the next, with
    // 1.3 m free beside the fridge)
    const joinFridge=()=>{ const sp=all().find(o=>o.fridge && o.stackSpan && !o.items.some(i=>i.kind==='tall')); if(!sp || !tallIds.length) return false;
      const e=sp.stackSpan.lo ? 'lo' : 'hi', x={ sp, e }; if(!fits(x, sum(tallIds))) return false;
      const d = e==='hi' ? -1 : 1; let p = e==='hi' ? sp.hi : sp.lo;
      tallIds.forEach(id=>{ const w=wpx(id), a = d<0 ? p-w : p; p+=d*w; sp.items.push({ id, a, b:a+w, kind:'tall' }); });
      const st=sp.stackSpan[e]; sp.stackSpan[e] = e==='hi' ? [p, st[1]] : [st[0], p];
      if(e==='hi'){ sp.hi=p; sp.counter.hi=p; } else { sp.lo=p; sp.counter.lo=p; }
      tallDone=true; together=true; return true; };
    function stacks(onlyFridge){
      // a fridge the brief names takes its bay before a smaller one would: beside the tall units where both fit, else on its own
      if(named>=0 && !fridgeDone){ const nf=fridgeOpts[0];
        if(!onlyFridge && !tallDone && tallIds.length) for(const x of endsFor(tallIds, nf)){ if(fits(x, sum(tallIds)+bayPx(nf))){ stack(x, tallIds, nf); tallDone=true; fridgeDone=nf; break; } }
        if(!fridgeDone) for(const x of endsFor([], nf)){ if(fits(x, bayPx(nf))){ stack(x, [], nf); fridgeDone=nf; break; } } }
      if(!onlyFridge && !tallDone && !fridgeDone)                              // the tall units with the best fridge that fits beside them
        outer: for(const f of fridgeOpts) for(const x of endsFor(tallIds, f)){ const w=sum(tallIds)+bayPx(f); if(tallIds.length && fits(x, w)){ stack(x, tallIds, f); tallDone=true; fridgeDone=f; break outer; } }
      if(!onlyFridge && !tallDone && fridgeDone && !tallApart) joinFridge();      // the fridge laid first: the tall units beside it where they fit
      if(!onlyFridge && !tallDone) for(const x of endsNow()){ if(x.sp.stacked) continue; const t=tallIds.slice(); while(t.length && !fits(x, sum(t))) t.pop(); if(t.length){ stack(x, t, null); tallDone=true; break; } }
      if(!fridgeDone) outer2: for(const f of fridgeOpts) for(const x of endsFor([], f)){ if(fits(x, bayPx(f))){ stack(x, [], f); fridgeDone=f; break outer2; } }
    }
    if(fridgeFirst && !plan.wet) stacks(true);                                               // this plan keeps a fridge bay before anything else

    // 4. the sink under a window (centred, or shifted a little where the units beside it fill better), and the hob:
    //    a wall behind it for the chimney (not a window), clear of the run's ends (450 mm from a door or a tall unit,
    //    150 mm from a side wall), a unit or more from the sink, where the units beside both fill best
    const sw=sink ? wpx(sink) : 0;
    let sinkIt=null;
    const putSink=(sp, c)=>{ sinkIt={ id:sink, a:c-sw/2, b:c+sw/2, kind:'sink', sp }; sp.items.push(sinkIt); };
    const sinkSpots=[];
    if(sink) all().forEach(sp=>wins(sp.side).forEach(o=>{ const wc=o.getAttr('off'), ww=o.getAttr('wpx'), [dl,dh]=DEAD(sp), lo=sp.lo+dl, hi=sp.hi-dh; if(wc<lo-1 || wc>hi+1 || hi-lo<sw) return;
      [0,-100,100,-200,200,-300,300].forEach(dm=>{ const c=Math.max(lo+sw/2, Math.min(hi-sw/2, wc+toPx(dm)));
        if(Math.abs(c-wc)<=Math.max(0, (ww-sw)/2)+toPx(5) || dm===0) sinkSpots.push({ sp, c }); }); }));
    // no window over a run: the sink and the hob are still placed together, the sink anywhere on a run (never in a
    // blind corner's dead end), so the hob can't take the middle of the only run and leave the sink no room
    if(sink && !sinkSpots.length) all().forEach(sp=>{ const [dl,dh]=DEAD(sp), lo=sp.lo+dl+sw/2, hi=sp.hi-dh-sw/2; if(hi<lo-0.5) return;
      const n=Math.max(1, Math.ceil((hi-lo)/toPx(150))); for(let k=0;k<=n;k++) sinkSpots.push({ sp, c:lo+(hi-lo)*k/n, free:true }); });
    const hh=wpx(hob)/2, gap=Math.max(hh, toPx(450)), apart=minUnit;
    const solidAt=(s, c)=>!wins(s).some(o=>{ const w=o.getAttr('wpx'), oc=o.getAttr('off'); return oc+w/2>c-gap && oc-w/2<c+gap; });
    const fillOf=(sp, cuts)=>subtract(sp.lo, sp.hi, cuts, 0).reduce((t,[a,b])=>t+fillUnits(b-a, fillIds, null, once).mm, 0);
    function hobSpot(withSink){
      let best=null;
      all().forEach(sp=>{
        const lo=sp.lo+hh+EDGE[sp.end.lo||'door'], hi=sp.hi-hh-EDGE[sp.end.hi||'door'], mid=(sp.lo+sp.hi)/2;
        for(let c=lo; c<=hi+0.01; c+=toPx(25)){
          if(withSink && withSink.sp===sp && c+hh>withSink.a-apart && c-hh<withSink.b+apart) continue;
          const filled=fillOf(sp, [[c-hh, c+hh]].concat(withSink && withSink.sp===sp ? [[withSink.a, withSink.b]] : []))
            + (withSink && withSink.sp!==sp ? fillOf(withSink.sp, [[withSink.a, withSink.b]]) : 0);
          const score=(solidAt(sp.side, c) ? 1000 : 0) + (withSink && withSink.sp.side===sp.side ? 0 : 100) + (hasDoor(sp.side) ? 0 : 50) + filled/10 - Math.abs(c-mid)/FT;
          if(!best || score>best.score) best={ sp, c, score, solid:solidAt(sp.side, c) }; } });
      return best;
    }
    let hobAt=null, bestPair=null;
    sinkSpots.forEach(spot=>{ const h=hobSpot({ sp:spot.sp, a:spot.c-sw/2, b:spot.c+sw/2 }); if(h && (!bestPair || h.score>bestPair.h.score)) bestPair={ spot, h }; });
    if(bestPair){ putSink(bestPair.spot.sp, bestPair.spot.c); hobAt=bestPair.h; }
    if(!hobAt) hobAt=hobSpot(null);
    if(hobAt){ hobAt.sp.items.push({ id:hob, a:hobAt.c-hh, b:hobAt.c+hh, kind:'hob' }); if(!hobAt.solid) kNote('Kitchen: the hob is under a window: no stretch of solid wall takes it and its chimney.'); }
    else kNote('Kitchen: no run has room for the hob unit.');
    // no window for the sink: on another run (its larger free piece, at a wall or door end), else beside the hob, a unit away
    if(sink && !sinkIt){
      const pieces=all().flatMap(sp=>{ const [dl,dh]=DEAD(sp); return freeIn(sp).map(([a,b])=>({ sp, a:Math.max(a, sp.lo+dl), b:Math.min(b, sp.hi-dh) })); }).filter(p=>p.b-p.a>=sw + (hobAt && p.sp===hobAt.sp ? apart : 0))
        .sort((p,q)=>((hobAt && p.sp.side===hobAt.sp.side) - (hobAt && q.sp.side===hobAt.sp.side)) || ((q.b-q.a)-(p.b-p.a)));
      const p=pieces[0];
      if(p){ const hobNear = hobAt && p.sp===hobAt.sp, hc=hobAt ? hobAt.c : 0;
        const atHi = hobNear ? Math.abs(p.a-(hc+hh))<2 : (p.sp.end.hi!=='corner' && p.sp.end.hi!=='blind');
        putSink(p.sp, atHi ? p.b-sw/2 : p.a+sw/2); }
      else kNote('Kitchen: no room for the sink unit on any run.');
    }
    // 5. the stacks still to place
    if(!plan.wet) stacks(false);                                                   // a wet kitchen: no fridge, no tall units

    // 6. base units run end to end: no gap between two units. The sink (within its window) and the hob (on solid
    //    wall, clear of the run's ends) slide along the run until the units between and beside them fit exactly, and
    //    what no unit fills goes to an end of the run: open floor where the run meets a door (or beyond a tall unit
    //    there, which moves up to the units), up to 200 mm more room in the fridge bay, the dead corner behind a blind
    //    corner, or else a filler panel against a side wall, a corner unit or a tall unit (25 to 150 mm). Drawers sit
    //    beside the hob. A gap between two units is the last resort, taken only when nothing else fits.
    const TOL=KR.fillerMinMm, G25=toPx(25), fillerLive=!!(kit.filler && pick(kit.filler));
    const fit=new Map(), fitOf=len=>{ const n=Math.max(0, Math.round(toMm(len))); let v=fit.get(n);
      if(!v){ const f = n<TOL ? { mm:0, ids:[] } : fillUnits(len, fillIds, null, once); v={ rest:Math.max(0, n-f.mm), units:f.ids.length }; fit.set(n, v); } return v; };
    const rest=len=>fitOf(len).rest;                                                     // mm the units leave
    const overWin=(s, a, b)=>wins(s).some(o=>{ const c=o.getAttr('off'), w=o.getAttr('wpx'); return c+w/2>a && c-w/2<b; });
    const endKind=(sp, e, mm)=>{ const k=sp.end[e];
      if(k==='tall'){ const f=sp.fridge, at = e==='hi' ? sp.hi : sp.lo, st=sp.stackSpan && sp.stackSpan[e];
        if(f && Math.abs((e==='hi' ? f[0] : f[1])-at)<1) return 'bay';               // the fridge bay is next to the units
        if(st && sp.stackOut[e]==='door'){ const d = (e==='hi' ? -1 : 1)*toPx(mm||0); if(!overWin(sp.side, st[0]+d, st[1]+d)) return 'shift'; }
        return 'filler'; }
      return k==='door' ? 'floor' : k==='blind' ? 'dead' : 'filler'; };               // wall, corner: a filler panel
    // a run end against a wall or a corner unit with a few mm left open is a gap the eye sees, not a fitting tolerance:
    // the run slid its last 24 mm there to save a filler, by a blind corner unit (PD, 15 Nov 2026: "in the base cabinet
    // on the right side of the hob unit, there seems to be some kind of gap"); what is left goes to one filler instead
    const plainCost=(kind, mm)=>{ if(mm<TOL) return kind==='filler' && mm>=3 ? 30+mm : 0;
      if(kind==='floor' || kind==='dead' || kind==='shift') return mm/400;
      if(kind==='bay' && mm<=200) return 1+mm/100+Math.max(0, mm-100)/20;            // past 100 mm the bay looks loose: a unit does better
      return mm<=KR.fillerMaxMm ? 25+mm/10+(fillerLive ? 0 : 25) : 400+mm; };
    // at the tall units or the fridge bay, the slim tall pull-out (150 mm) can take part of what is left, beside
    // the base units (never right beside the hob or sink: they keep a unit's counter beside them)
    const slimId=slim(), slimMm=slimId ? mmw(slimId) : 0;
    const endCost=(sp, e, mm, slimOK)=>{ const kind=endKind(sp, e, mm), c=plainCost(kind, mm);
      // only beside a tall unit of its own stack, never beside the fridge alone (PD, 7 Dec 2026: "this tall pull out also makes no
      // sense": a 150 mm janitor pull-out stood by itself between the fridge and the corner, its side bare, the counter into it)
      const st=(sp.stackSpan||{})[e], withTall=!!st && sp.items.some(i=>i.kind==='tall' && i.id!==slimId && i.a>=Math.min(...st)-1 && i.b<=Math.max(...st)+1);
      if(!slimId || !slimOK || sp.end[e]!=='tall' || !withTall || mm<slimMm) return { c, slim:false };
      const k2=endKind(sp, e, mm-slimMm), c2=2+plainCost(k2==='bay' || k2==='shift' ? k2 : 'filler', mm-slimMm);
      return c2<c ? { c:c2, slim:true } : { c, slim:false }; };
    const fillers=[], wide=[], between=[], bays=[]; let settleCost=0;
    const settleEnd=(sp, e, ga, gb, r, slim)=>{
      if(!slim) return settleRest(sp, e, ga, gb, r);
      const w=wpx(slimId), a = e==='hi' ? ga : gb-w;                                 // the pull-out against the base units
      sp.items.push({ id:slimId, a, b:a+w, kind:'tall' });
      if(r-slimMm>=TOL) settleRest(sp, e, e==='hi' ? ga+w : ga, e==='hi' ? gb : gb-w, r-slimMm);
      if(e==='hi') sp.counter.hi=a; else sp.counter.lo=a+w; };                       // the counter stops at it
    const settleRest=(sp, e, ga, gb, r)=>{
      const kind=endKind(sp, e, r), d = e==='hi' ? -(gb-ga) : (gb-ga);
      if(kind==='floor'){ if(e==='hi') sp.counter.hi=Math.min(sp.counter.hi, ga); else sp.counter.lo=Math.max(sp.counter.lo, gb); return; }
      if(kind==='dead') return;
      if(kind==='shift'){ const st=sp.stackSpan[e], inSt=(a,b)=>a>=st[0]-1 && b<=st[1]+1;          // the tall units (and fridge) move up to the units
        sp.items.filter(i=>i.kind==='tall' && inSt(i.a, i.b)).forEach(i=>{ i.a+=d; i.b+=d; });
        if(sp.fridge && inSt(sp.fridge[0], sp.fridge[1])) sp.fridge=[sp.fridge[0]+d, sp.fridge[1]+d];
        if(e==='hi'){ sp.hi+=d; sp.counter.hi=sp.hi; } else { sp.lo+=d; sp.counter.lo=sp.lo; } return; }
      if(kind==='bay' && r<=200){ sp.fridge = e==='hi' ? [sp.fridge[0]-(gb-ga), sp.fridge[1]] : [sp.fridge[0], sp.fridge[1]+(gb-ga)];
        if(e==='hi'){ sp.hi=ga; sp.counter.hi=ga; } else { sp.lo=gb; sp.counter.lo=gb; } bays.push(r); return; }
      if(r<=KR.fillerMaxMm){ fillers.push(r); (sp.fillers=sp.fillers||[]).push([ga, gb, e]); } else { wide.push(r); (sp.wide=sp.wide||[]).push([ga, gb, e]); } };
    let pulled=false;                                                                // the oil pull-out laid once in the kitchen
    let cylLaid=false;                                                               // the cylinder unit, once, beside the hob
    all().forEach(sp=>{
      const anc=sp.items.filter(i=>i.kind==='hob' || i.kind==='sink').sort((p,q)=>p.a-q.a), [dl,dh]=DEAD(sp);
      // where each may stand: its own spot first, then 25 mm steps out to 1.2 m either way
      const range=it=>{ const w=it.b-it.a; let lo, hi, ok=()=>true, o_=null;
        if(it.kind==='hob'){ lo=sp.lo+w/2+EDGE[sp.end.lo||'door']; hi=sp.hi-w/2-EDGE[sp.end.hi||'door']; if(hobAt && hobAt.solid) ok=c=>solidAt(sp.side, c); }
        else { lo=sp.lo+dl+w/2; hi=sp.hi-dh-w/2;
          const o=wins(sp.side).find(o=>{ const c=o.getAttr('off'), ow=o.getAttr('wpx'); return c+ow/2>it.a && c-ow/2<it.b; });
          if(o){ o_=o; const t=Math.max(0, (o.getAttr('wpx')-w)/2)+toPx(5); lo=Math.max(lo, o.getAttr('off')-t); hi=Math.min(hi, o.getAttr('off')+t); } }
        return { lo, hi, ok, o_ }; };
      const spots=it=>{ const w=it.b-it.a, c0=(it.a+it.b)/2, { lo, hi, ok, o_ }=range(it);
        const out=[{ it, c:c0, w, move:0 }], far = it.kind==='sink' && !o_ ? 48 : 96;      // 12.5 mm steps, 1.2 m either way (0.6 m for a sink not at a window)
        for(let k=1;k<=far;k++) [c0-k*G25/2, c0+k*G25/2].forEach(c=>{ if(c>=lo-0.5 && c<=hi+0.5 && ok(c)) out.push({ it, c, w, move:k*(it.kind==='sink' ? 0.15 : 0.1) }); });
        return out; };
      const choices = !anc.length ? [[]] : anc.length===1 ? spots(anc[0]).map(s=>[s]) : spots(anc[0]).flatMap(s=>spots(anc[1]).map(t=>[s,t]));
      let best=null;
      choices.forEach(ch=>{
        const edges=[sp.lo, ...ch.flatMap(s=>[s.c-s.w/2, s.c+s.w/2]), sp.hi], pieces=[];
        for(let i=0;i<edges.length;i+=2){ if(edges[i+1]<edges[i]-0.5) return; pieces.push(Math.max(0, edges[i+1]-edges[i])); }
        let cost=ch.reduce((t,s)=>t+s.move, 0), rLo=0, rHi=0, sLo=false, sHi=false;
        for(let i=0;i<pieces.length;i++){ const len=pieces[i], r=rest(len);
          cost += fitOf(len).units*0.2;
          if(i>0 && i<pieces.length-1){                                                 // between two of them
            if(ch[i-1].it.kind!==ch[i].it.kind && len<minUnit-0.5 && (ch[i-1].move || ch[i].move)) return;   // a unit or more between the hob and the sink
            if(r>=TOL) cost += r<=KR.fillerMaxMm ? 300+r : 1000+r; }
          else if(pieces.length>1){ if(i===0) rLo=r; else rHi=r; } }
        if(pieces.length===1){ const r=rest(pieces[0]), h=r/2;                              // no hob or sink: what is left goes to the better end, or half to each
          const o=[[r,0],[0,r],[h,r-h]].map(([x,y])=>{ const A=endCost(sp,'lo',x,true), B=endCost(sp,'hi',y,true); return { x, y, c:A.c+B.c, sl:A.slim, sh:B.slim }; }).sort((p,q)=>p.c-q.c)[0];
          rLo=o.x; rHi=o.y; sLo=o.sl; sHi=o.sh; cost+=o.c; }
        const uLo=fitOf(pieces[0]).units>0, uHi=fitOf(pieces[pieces.length-1]).units>0;     // base units in the end pieces (the slim pull-out goes beside them)
        if(pieces.length>1){ const A=endCost(sp,'lo',rLo,uLo), B=endCost(sp,'hi',rHi,uHi); sLo=A.slim; sHi=B.slim; cost+=A.c+B.c; }
        if(!best || cost<best.cost-1e-6) best={ ch, cost, rLo, rHi, sLo, sHi, uLo, uHi };
      });
      if(!best) return;
      // the units are chosen; the hob, the sink and every unit between them now slide together, to the millimetre,
      // to settle where what is left lands: all at one end, both ends within the fitting tolerance, or split
      if(anc.length && best.rLo+best.rHi>=1){ const a0=best.rLo, b0=best.rHi, T_=TOL-0.5;
        const ts=[0, -a0, b0, (b0-a0)/2, -a0+T_, b0-T_].filter(t=>t>=-a0-1e-6 && t<=b0+1e-6);
        const okAt=t=>best.ch.every(s=>{ const R_=range(s.it), c=s.c+toPx(t); return c>=R_.lo-0.5 && c<=R_.hi+0.5 && R_.ok(c); });
        let pick_=null;
        ts.forEach(t=>{ if(!okAt(t)) return; const A=endCost(sp,'lo',a0+t,best.uLo), B=endCost(sp,'hi',b0-t,best.uHi);
          const c=A.c+B.c+Math.abs(t)/1000; if(!pick_ || c<pick_.c-1e-9) pick_={ t, c, sl:A.slim, sh:B.slim }; });
        if(pick_ && pick_.t){ best.ch.forEach(s=>{ s.c+=toPx(pick_.t); }); best.rLo=a0+pick_.t; best.rHi=b0-pick_.t; best.sLo=pick_.sl; best.sHi=pick_.sh; } }
      // within the run to the millimetre: a spot is tried within half a pixel of its range (6 mm), and the sink stood 5 mm
      // into the blind corner unit at the run's end (15 Nov 2026)
      best.ch.forEach(s=>{ const R_=range(s.it); if(R_.lo<=R_.hi) s.c=Math.min(Math.max(s.c, R_.lo), R_.hi); });
      best.ch.forEach(s=>{ s.it.a=s.c-s.w/2; s.it.b=s.c+s.w/2; if(s.it.kind==='hob' && hobAt && hobAt.sp===sp) hobAt.c=s.c; });
      settleCost+=best.cost;
      // lay them: between the hob and the sink from the hob (drawers beside it); at the ends from the hob, sink or
      // corner out to the run's end, so what is left lands there
      const edges=[sp.lo+(anc.length ? 0 : toPx(best.rLo)), ...anc.flatMap(i=>[i.a, i.b]), sp.hi];
      for(let i=0;i<edges.length/2;i++){
        const a=edges[2*i], b=edges[2*i+1], L_=i>0 ? anc[i-1] : null, R_=i<anc.length ? anc[i] : null;
        if(b-a<toPx(TOL)) continue;                                                     // fitting tolerance
        const fromA = L_ && R_ ? (L_.kind==='hob' || R_.kind!=='hob') : !!L_ || !R_, from = fromA ? L_ : R_;
        // beside the hob: the oil pull-out against it, then the drawer stack (a larger home), once in the kitchen
        const atHob=!!(from && from.kind==='hob' && !pulled && once && toMm(b-a)>=mmw(once));
        const atHob2=!atHob && !!(from && from.kind==='hob' && cyl && !cylLaid && toMm(b-a)>=mmw(cyl));   // the hob's other side: the cylinder unit
        let f=atHob ? fillUnits(b-a, fillIds, [once, lead].filter(Boolean), null) : atHob2 ? fillUnits(b-a, fillIds, [cyl, lead].filter(Boolean), null) : fillUnits(b-a, fillIds, from && from.kind==='hob' ? lead : null, null);
        // never at the cost of a gap wider than a filler: then the stretch is filled without it, and it goes in a shutter unit
        // elsewhere in the kitchen (below; Avalon Park F3: 249 mm left bare between the corner unit and the pull-out)
        if(atHob && f.ids[0]===once && f.gapMm>KR.fillerMaxMm){ const g2=fillUnits(b-a, fillIds, lead, null); if(g2.gapMm<=KR.fillerMaxMm) f=g2; }
        if(atHob && f.ids[0]===once) pulled=true;
        if(atHob2 && f.ids[0]===cyl && f.gapMm>KR.fillerMaxMm){ const g2=fillUnits(b-a, fillIds, lead, null); if(g2.gapMm<=KR.fillerMaxMm) f=g2; }
        if(atHob2 && f.ids[0]===cyl) cylLaid=true;
        let p = fromA ? a : b; const dir = fromA ? 1 : -1;
        f.ids.forEach((id, k)=>{ const w=f.ws ? toPx(f.ws[k]) : wpx(id), x = dir>0 ? p : p-w; sp.items.push({ id, a:x, b:x+w, kind:'base' }); p+=dir*w; });   // each at the width the fill made it
        const ga = fromA ? p : a, gb = fromA ? b : p, r=Math.round(toMm(gb-ga));
        if(toMm(gb-ga)<TOL) continue;                                                   // fitting tolerance
        if(L_ && R_){ between.push(r); (sp.fillers=sp.fillers||[]).push([ga, gb, 'between']); }
        else settleEnd(sp, fromA ? 'hi' : 'lo', ga, gb, r, fromA ? best.sHi : best.sLo);
      }
      if(!anc.length && best.rLo>=TOL) settleEnd(sp, 'lo', sp.lo, sp.lo+toPx(best.rLo), Math.round(best.rLo), best.sLo);
    });

    // the oil pull-out not laid beside the hob: in the kitchen's widest shutter unit instead, the unit 200 mm narrower and the
    // pull-out beside it (where the unit is still made that narrow)
    if(once && !pulled){ const W=toPx(mmw(once)); let best=null;
      all().forEach(sp=>sp.items.forEach(it=>{ if(it.kind!=='base' || !fillIds.includes(it.id)) return; const z=window.HL_SIZES && HL_SIZES(MODULES[it.id], 'w'), w=it.b-it.a;
        if(z && toMm(w-W)>=z.min && (!best || w>best.it.b-best.it.a)) best={ sp, it }; }));
      if(best){ const { sp, it }=best; it.b-=W; sp.items.push({ id:once, a:it.b, b:it.b+W, kind:'base' }); pulled=true; } }
    // the cylinder unit not laid beside the hob: the shutter unit nearest the hob (on its run first) becomes one, at its own
    // width, where a cylinder unit (one or two shutters) is made that wide; else that unit gives the one-shutter cylinder
    // unit its width at the end towards the hob, where it is still made that narrow
    if(cyl && !cylLaid){ const W=toPx(mmw(cyl)), sz=id=>window.HL_SIZES && id && HL_SIZES(MODULES[id], 'w');
      const takes=mm=>[cyl, cyl2].find(id=>{ const z=sz(id); return z && mm>=z.min-0.5 && mm<=z.max+0.5; }) || null;
      let best=null;
      all().forEach(sp=>{ const h=sp.items.find(i=>i.kind==='hob');
        sp.items.forEach(it=>{ if(it.kind!=='base' || !fillIds.includes(it.id)) return; const z=sz(it.id), mm=toMm(it.b-it.a), as=takes(mm);
          const split=!as && z && mm-mmw(cyl)>=z.min; if(!as && !split) return;
          const d=(h ? Math.abs((it.a+it.b)/2-(h.a+h.b)/2) : 1e6)+(as ? 0 : 1e-3);       // (a swap before a split at the same distance)
          if(!best || d<best.d) best={ sp, it, d, as, toLo:!!h && (h.a+h.b)/2<(it.a+it.b)/2 }; }); });
      if(best){ const { sp, it, as, toLo }=best;
        if(as) it.id=as;
        else if(toLo){ sp.items.push({ id:cyl, a:it.a, b:it.a+W, kind:'base' }); it.a+=W; } else { it.b-=W; sp.items.push({ id:cyl, a:it.b, b:it.b+W, kind:'base' }); }
        cylLaid=true; } }
    const baseMm=all().reduce((t,sp)=>t+sp.items.filter(i=>i.kind!=='tall').reduce((u,i)=>u+(i.b-i.a),0),0)/MMPX;
    const underWin = sinkIt && wins(sinkIt.sp.side).some(o=>{ const c=o.getAttr('off'), w=o.getAttr('wpx'); return c+w/2>sinkIt.a && c-w/2<sinkIt.b; });
    // rules in order, never traded (PD, 11 Dec 2026, Meridian Park d2: "the kitchen is completely off because the sink should be
    // in front of the window generally. That is what we do, and the hob is to the other side"): a plan with the sink under the
    // window beats every plan without it, then the hob on solid wall beats one under a window; only then the fridge, the run
    // and the corners. (Before, 300 points each lost to the fridge's 900 and a metre of base run.)
    const score=(hobAt ? 1000 : 0) + (sinkIt ? 1000 : 0) + (hobAt && hobAt.solid ? 20000 : 0) + (underWin ? 40000 : 0)
      // the fridge and the tall units are the kitchen's key pieces, placed before the runs fill (PD, 23 Nov 2026, Avalon Park
      // G2: "The fridge is in the utility, which is outside the kitchen ... you should also place it along with the key
      // elements there, and then place everything else around it"): a plan that keeps the fridge in the kitchen beats one with more base run
      // then the tall pieces together, the fridge beside the tall units (apart, for the layout that keeps them so)
      + (tallDone && fridgeDone && together!==tallApart ? 5000 : 0)
      + (tallDone ? 60 : 0) + (fridgeDone ? 900 + fridgeDone.wMm/20 : 0) + baseMm/10 + cornersUsed.length*40 - settleCost
      // a corner unit with no base run on its other wall (the fridge took it all) turns into nothing: never laid so (PD, 7 Dec
      // 2026, the 10 x 10 kitchen: a blind corner's blind side faced 390 mm of open floor by the fridge)
      - 2000*cornerOther.filter(o=>deadRun(o)).length;
    const deadCorners=cornerOther.filter(o=>deadRun(o)).length;
    return { R, use, avail, all, cornersUsed, sinkIt, hobAt, tallDone, fridgeDone, together, fillers, wide, between, bays, notes, score, underWin, baseMm, deadCorners };
    };
    const variants=[new Set()].concat(CORNERS.map(c=>new Set([c.k])), [new Set(CORNERS.map(c=>c.k))]).flatMap(o=>[[o,false],[o,true]]).flatMap(v=>small ? [v.concat(false), v.concat(true)] : [v.concat(false)]);
    const best_=list=>list.reduce((b,p)=>!b || p.score>b.score+0.5 ? p : b, null);
    const t0=performance.now(); let P=best_(variants.map(planK));
    // the fullest plan left the fridge out: the same with fewer walls (a U, a parallel kitchen) too
    // (or left a corner unit facing no run: PD, 7 Dec 2026, the 10 x 10 kitchen)
    // (or left the hob or the sink out: the 9 x 9 kitchen, 11 Dec 2026)
    if(!forced && P && (!P.fridgeDone || P.deadCorners || !P.hobAt || !P.sinkIt)) P=best_([P, ...variants.flatMap(v=>[3, '-T', '-B', '-L', '-R', 'par'].map(m=>planK([v[0], v[1], v[2], m])))]);
    // a whole home's kitchen keeps to its share of the budget (PD, 24 Oct 2026: "it is okay to give up to 45% of the value
    // to the kitchen. Ideally, it should be at the 40% mark"; js/budget_fit.js HL_SHARE): a U or G kitchen that would come to
    // more than that even at its leanest is planned as the L that seats the sink and the hob best. The fit then brings what
    // is left to about 40% by the kitchen's tall units, lofts and grades
    const SH=window.HL_SHARE, B_=SH && SH.budget(), wallsOf=p=>p && p.use ? p.use.size : 0;
    if(SH && B_ && wallsOf(P)>2 && SH.whole() && !(forced && forced.length>2)){ const was=planCost(P, kit), cap=B_*SH.split().kitchenMax;
      if(was>cap){ const L_=best_(variants.map(v=>planK([v[0], v[1], v[2], 2])));
        if(L_ && L_.score>=0 && L_.hobAt && L_.sinkIt && (tallApart || !P.together || L_.together) && (L_.underWin || !P.underWin) && (L_.hobAt.solid || !P.hobAt || !P.hobAt.solid)){ const shape=wallsOf(P)===4 ? 'a G' : 'a U'; P=L_;
          kNote(`Kitchen: an L, not ${shape}, to keep it within ${Math.round(100*SH.split().kitchenMax)}% of the ₹${(Math.round(B_/10000)/10).toLocaleString('en-IN')}L budget (at its leanest that kitchen comes to about ₹${(Math.round(was/10000)/10).toLocaleString('en-IN')}L, this one about ₹${(Math.round(planCost(L_, kit)/10000)/10).toLocaleString('en-IN')}L).`); } } }
    // the shape whose base run is nearest what homes like this one have at this budget: the fullest plan unless a smaller one
    // (a U, a parallel kitchen, an L, one wall) comes 10% of that run nearer, still seating the hob and the sink (and the fridge
    // where the fullest did). A layout chosen for the kitchen stays
    // ... but only where the fullest can't be paid for even at its plainest (PD, 6 Dec 2026: "if there is space available in the
    // kitchen, why wouldn't we build it? Keep it more threadbare, keep it lower-costed"): the walls are built, the budget fit
    // then taking the grades down; a smaller layout only when the fullest at its leanest comes to more than the kitchen's money
    // (the whole budget for a kitchen alone, its share of a whole home's), and then the fullest of those that fits
    const kCap=B_ ? (SH.whole() ? B_*SH.split().kitchenMax : B_) : null;
    if(RK && RK.baseRunM && P && P.score>=0 && !forced && !(kCap && planCost(P, kit)<=kCap)){ const want=RK.baseRunM*1000, off=p=>Math.abs(p.baseMm-want)/want;
      const ok=p=>p && p.score>=0 && p.hobAt && p.sinkIt && (!P.fridgeDone || p.fridgeDone) && (tallApart || !P.together || p.together) && (p.underWin || !P.underWin) && (p.hobAt.solid || !P.hobAt || !P.hobAt.solid);
      const smaller=[3, 'par', 2, 1].map(m=>best_(variants.map(v=>planK([v[0], v[1], v[2], m])))).filter(ok), fits=kCap ? smaller.filter(p=>planCost(p, kit)<=kCap) : [];
      const near=fits.length ? fits.reduce((b,p)=>p.baseMm>b.baseMm ? p : b) : smaller.reduce((b,p)=>off(p)<off(b)-0.1 ? p : b, P);
      if(near!==P){ const was=Math.round(P.baseMm/100)/10; P=near;
        kNote(`Kitchen: a smaller layout than the walls take (${was} m of base units there): at its plainest that kitchen comes to more than the budget allows it${fits.length ? '' : `, and ${RT.who} at this budget (${RT.says}) have about ${RK.baseRunM} m`}.`); } }
    P.ms=Math.round(performance.now()-t0);
    P.notes.forEach(t=>kNote(t));
    if(P.score<0) return;
    const { R, use, all, cornersUsed, sinkIt, hobAt, tallDone, fridgeDone, fillers, wide, between, bays, underWin } = P;
    if(tallDone && fridgeDone && !P.together && !tallApart) kNote('Kitchen: the fridge stands apart from the tall units: no run end here takes them side by side, clear of the windows, the door and the hob.');
    if(!plan.wet) window.HL_KITCHEN_PLAN = P;                                                       // the plan laid, for checking
    K.setAttr('kitchenWalls', P.avail || [...P.use]);                                  // the walls that take a run: the kitchen's layouts (js/room_layouts.js)
    const fillerId=kit.filler ? pick(kit.filler) : null, wallFillers=[];
    const wins=s=>(K.openings||[]).filter(o=>o.getAttr('side')===s && o.getAttr('openType')==='window');
    const hh=wpx(hob)/2, gap=Math.max(hh, toPx(450));

    // made to measure: the base units close what the catalogue's widths leave (madeToRun)
    const made=[]; all().forEach(sp=>madeToRun(sp, made));
    // the hob where made to measure left it (it may move along its run to close a gap): its chimney and the wall row's gap for it follow
    if(hobAt){ const h=hobAt.sp.items.find(i=>i.kind==='hob'); if(h) hobAt.c=(h.a+h.b)/2; }
    const fillersNow=all().flatMap(sp=>(sp.fillers||[]).map(([a,b])=>Math.round(toMm(b-a)))), wideNow=all().flatMap(sp=>(sp.wide||[]).map(([a,b])=>Math.round(toMm(b-a))));
    fillers.splice(0, fillers.length, ...fillersNow); wide.splice(0, wide.length, ...wideNow); between.splice(0, between.length);
    // place the base runs, counters and appliances; remember the runs for the props
    const nodes=new Map();
    all().forEach(sp=>{
      sp.items.sort((p,q)=>p.a-q.a).forEach(it=>{ const g=placeModAt(it.id, K, sp.side, (it.a+it.b)/2); nodes.set(it, g);
        if(Math.abs((it.b-it.a)-wpx(it.id))>0.5){ g.setAttr('wft', (it.b-it.a)/FT); g.offsetX((it.b-it.a)/2); redrawModule(g); repriceModule(g); }   // made to measure
        if(it.kind==='hob'){ placeModAt('hob', K, sp.side, (it.a+it.b)/2); placeModAt('chimney', K, sp.side, (it.a+it.b)/2); }
        if(it.kind==='sink') placeModAt('sink', K, sp.side, (it.a+it.b)/2); });
      // the filler panels (a live filler SKU, stretched to its gap and quoted as one piece)
      if(fillerId) (sp.fillers||[]).forEach(([a,b])=>placeModAt(fillerId, K, sp.side, (a+b)/2, (b-a)/FT));
      const base=sp.items.filter(i=>i.kind!=='tall');
      if(base.length){
        // the counter: over the corner unit's return at a corner, up to a tall unit or the fridge bay, over a
        // filler, and no further than the last unit where a run ends in open floor
        counter(K, sp.side, Math.min(sp.counter.lo, Math.min(...base.map(i=>i.a))), Math.max(sp.counter.hi, Math.max(...base.map(i=>i.b))));
        const hi_=sp.items.find(i=>i.kind==='hob'), si_=sp.items.find(i=>i.kind==='sink');
        runs.push({ room:K, side:sp.side, units:base.map(i=>nodes.get(i)), hob:hi_ && nodes.get(hi_), sink:si_ && nodes.get(si_), window:wins(sp.side).length>0 });
      }
      if(sp.fridge){ if(sp.fridgeIs && sp.fridgeIs.id) placeFridge(K, sp.side, sp.fridge, sp.fridgeIs.id); else markBay(K, sp.side, sp.fridge, 'Fridge'); }
    });

    levelCounter(K);
    // 7. wall units over the base runs (clear of windows, doors and the chimney) from the corners out, a corner
    //    wall unit where two runs meet, the microwave unit beside the chimney, a glass unit at the far end. Like the
    //    base units they run end to end from the end they must meet (a corner unit, then a side wall); what they
    //    leave lands at the other end: beside a window, the chimney or open wall nothing closes it, against a side
    //    wall or a corner unit a wall filler does.
    //    Lofts sit on them, one on each wall unit and made to it (Loft CID: shutters in line with the units below), so
    //    every loft joint is over a wall-unit joint; one over the chimney, as wide as the hob unit; and deeper ones on
    //    the tall units, each made to its unit.
    //    The wall row hangs on the kitchen's top line, its tops level with the tall units' (SKU Creator's rule
    //    sc.kitchen.top-line: HL_ON_LINE makes each unit at the line), so the lofts over both run in one line.
    const wpick=role=>{ const id=pick(role); return id && window.HL_ON_LINE ? HL_ON_LINE(id, !!plan.gola) : id; };
    const wallIds=kit.wall.map(wpick).filter(Boolean), wD=Math.max(...wallIds.map(id=>MODULES[id].depthFt))*FT;
    const wallTop=Math.max(...wallIds.map(id=>(MODULES[id].mountFt||0)+MODULES[id].heightFt));
    // over the counters, reaching into a corner where another run meets (the wall units turn the corner too)
    const extent=s=>{ const list=(R[s]||[]).filter(sp=>sp.items.some(i=>i.kind!=='tall')); if(!list.length) return null;
      const cnr=e=>e==='corner' || e==='blind';
      return [Math.min(...list.map(sp=>cnr(sp.end.lo) ? WALL_HALF : sp.counter.lo)), Math.max(...list.map(sp=>cnr(sp.end.hi) ? sideLen(K,s)-WALL_HALF : sp.counter.hi))]; };
    // the chimney's gap in the wall row is the hob unit's own width, edge to edge (PD, 24 Nov 2026: "lay SpaceCraft's own
    // kitchens on this grid too"), so the wall units either side meet it on the base joints; the old 450 mm either side of the
    // hob's centre when the hob unit can't be found
    const hobUnit = hobAt && hobAt.sp.items.find(i=>i.kind==='hob' && i.a<=hobAt.c+1 && i.b>=hobAt.c-1);
    const chim = hobAt ? (hobUnit && hobUnit.b-hobUnit.a>=toPx(600)-1 ? { side:hobAt.sp.side, a:hobUnit.a, b:hobUnit.b } : { side:hobAt.sp.side, a:hobAt.c-gap, b:hobAt.c+gap }) : null;
    const wallCorner=kit.wallCorner && wpick(kit.wallCorner), wcw=wallCorner ? wpx(wallCorner) : 0;
    let rowWalls=null;                                                                // the walls that take wall units (all, unless cut to real homes' wall run below)
    const upper=(depth, useCorner, skipChimney)=>{
      const sp2={}; [...use].filter(s=>!rowWalls || rowWalls.has(s)).forEach(s=>{ const ex=extent(s); if(!ex) return;
        sp2[s]=freeSpans(K, s, depth, true, 0).map(([a,b])=>[Math.max(a, ex[0]), Math.min(b, ex[1])]).filter(([a,b])=>b-a>0)
          .flatMap(([a,b])=>skipChimney && chim && chim.side===s ? subtract(a, b, [[chim.a, chim.b]], 0) : [[a,b]])
          // never over a tall unit on the same wall (15 Nov 2026: Evergreen G1 and Avalon Park G2 had wall units 150 to 411 mm
          // into the oven tower and the pull-out, and the design check moved the tall units out of their run)
          .flatMap(([a,b])=>{ const talls=all().filter(sp=>sp.side===s).flatMap(sp=>sp.items.filter(i=>i.kind==='tall').map(i=>[i.a, i.b])); return talls.length ? subtract(a, b, talls, 0) : [[a,b]]; })
          .filter(([a,b])=>b-a>0)
          .map(([a,b])=>({ a, b, lo:a, hi:b, end:{ lo:null, hi:null }, items:[] })); });
      CORNERS.forEach(c=>{ const L=s=>sideLen(K,s), e=WALL_HALF+8;
        const h=(sp2[c.host]||[]).find(x=>c.hAt===0 ? x.a<=e : x.b>=L(c.host)-e), o=(sp2[c.other]||[]).find(x=>c.oAt===0 ? x.a<=e : x.b>=L(c.other)-e);
        if(!h || !o) return;
        const cu = useCorner && wcw && h.b-h.a>=wcw && o.b-o.a>=wcw, d = cu ? wcw : depth;
        if(cu){ const at=c.hAt===0 ? WALL_HALF : L(c.host)-WALL_HALF-wcw, Lo=L(c.other);   // its return: the face along the other wall
          h.items.push({ id:wallCorner, a:at, b:at+wcw, corner:true, ret:{ side:c.other, a:c.oAt===0 ? WALL_HALF+depth : Lo-WALL_HALF-wcw, b:c.oAt===0 ? WALL_HALF+wcw : Lo-WALL_HALF-depth } });
          if(c.hAt===0) h.lo=Math.max(h.lo, at+wcw); else h.hi=Math.min(h.hi, at); }
        else if(useCorner && kit.wallBlind){ const wb=wpick(kit.wallBlind[blindHand(c)]), bw=wb ? wpx(wb) : 0;   // the blind wall corner unit
          if(wb && h.b-h.a>=bw){ const at=c.hAt===0 ? WALL_HALF : L(c.host)-WALL_HALF-bw; h.items.push({ id:wb, a:at, b:at+bw, corner:true }); if(c.hAt===0) h.lo=Math.max(h.lo, at+bw); else h.hi=Math.min(h.hi, at); } }
        if(c.hAt===0) h.end.lo='corner'; else h.end.hi='corner';
        if(c.oAt===0){ o.lo=Math.max(o.lo, WALL_HALF+d); o.end.lo='corner'; } else { o.hi=Math.min(o.hi, L(c.other)-WALL_HALF-d); o.end.hi='corner'; } });
      return sp2;
    };
    // wall units to about what homes like this one have at this budget: the hob's wall first (the chimney's), then the walls
    // with the most wall run while the row stays within a fifth over theirs; a wall left out keeps its wall bare, the row on
    // the next wall running into the corner
    if(RK && RK.wallRunM){ const dry=upper(wD, true, true), len=s=>(dry[s]||[]).reduce((t,x)=>t+x.items.reduce((u,i)=>u+i.b-i.a, 0)+Math.max(0, x.hi-x.lo), 0)/MMPX;
      // the sink's wall keeps its wall units too, where it has room beside its window (PD, 11 Dec 2026: "Is there a specific
      // reason why we don't have some modules in this part of the kitchen, in the wall and the loft?"; the water purifier
      // goes in a wall unit beside the sink, js/rules_complete.js), over and above the homes' run: the other walls are
      // picked as before, the hob's first, then the longest, and the sink's is added to them, never put in place of one
      const sinkSide=sinkIt && sinkIt.sp && sinkIt.sp.side, sinkKeep=sinkSide && (!chim || chim.side!==sinkSide) && len(sinkSide)>=300 ? sinkSide : null;
      const want=RK.wallRunM*1000, order=Object.keys(dry).filter(s=>s!==sinkKeep).sort((a,b)=>(chim && b===chim.side) - (chim && a===chim.side) || len(b)-len(a)), keep=new Set(); let tot=0;
      order.forEach(s=>{ if(!keep.size || tot+len(s)<=want*1.2){ keep.add(s); tot+=len(s); } });
      if(sinkKeep){ keep.add(sinkKeep); tot+=len(sinkKeep); }
      if(keep.size<Object.keys(dry).length){ rowWalls=keep;
        kNote(`Kitchen: wall units on the ${[...keep].map(s=>WALL_NAME[s]).join(' and ')} only (about ${Math.round(tot/100)/10} m): ${RT.who} at this budget have about ${RK.wallRunM} m of them.`); } }
    const placedWall=[], wallGaps=[], wf=wpick('kWallFiller');
    // the kit's narrowest wall unit made to measure (a Gola one-shutter unit, 300 to 600 mm): what the catalogue's widths
    // leave on a stretch, from its least width, takes one made to it
    const mnOf=id=>((MODULES[id].sizes||{}).w||{}).min||mmw(id), narrowW=wallIds.filter(id=>MODULES[id].sizes && MODULES[id].sizes.w).sort((x,y)=>mnOf(x)-mnOf(y))[0];
    // beside a tall unit the wall row stops a filler short (Floor Standing Kitchen CID: 100 mm beside tall units), so the tall
    // unit's deeper loft keeps its whole width and the side panel that closes its side stands over that filler, outside it,
    // every loft joint over a joint below (PD, 6 Dec 2026: "Fix the loft alignment bug too"; the panel was laid inside the
    // tall unit's loft, which was made 118 mm short of it, its joint over the middle of the tall unit)
    const ftw=toPx(KR.fillerLeastTallMm || 100), wfw=wf ? ((MODULES[wf].sizes||{}).w||{}) : {}, wfOk=!!wf && (wfw.min||0)<=toMm(ftw)+0.5 && (wfw.max||KR.fillerMaxMm)>=toMm(ftw)-0.5;
    Object.entries(upper(wD, true, true)).forEach(([s, list])=>list.forEach(sp=>{
      sp.items.forEach(it=>{ const g=placeModAt(it.id, K, s, (it.a+it.b)/2); placedWall.push(Object.assign({ side:s, g }, it)); });
      if(wfOk){ const talls=all().filter(b=>b.side===s).flatMap(b=>b.items.filter(i=>i.kind==='tall'));
        ['lo','hi'].forEach(e=>{ const at = e==='lo' ? sp.lo : sp.hi; if(!talls.some(t=>Math.abs((e==='lo' ? t.b : t.a)-at)<toPx(5))) return;
          if(sp.hi-sp.lo<ftw+toPx(300)) return;                                          // too short to give it up: as before
          const a = e==='lo' ? sp.lo : sp.hi-ftw; placeModAt(wf, K, s, a+ftw/2, ftw/FT); wallFillers.push(Math.round(toMm(ftw))); wallGaps.push(Math.round(toMm(ftw)));
          if(e==='lo') sp.lo+=ftw; else sp.hi-=ftw; }); }
      // a stretch under 400 mm (between the chimney and the corner, say) takes one wall unit made down to it where the
      // kit's narrowest unit is made that narrow (a Gola one-shutter unit from 300 mm), so the row and the lofts over it
      // run on to the corner: it stood open, the wall and the ceiling showing between the chimney's loft and the next wall's
      // units (PD, 15 Nov 2026: "why is that corner running straight while there is a gap in the middle")
      if(sp.hi-sp.lo<toPx(400)){ const len=sp.hi-sp.lo, mm=Math.round(toMm(len));                      // (beside a corner unit too: its own span is apart)
        // only a gap between things of the row (the chimney, a corner unit, a wall unit laid): a lone short stretch stays
        // open, as before (one on test-1bhk-640 took a unit the plan later lost, its loft left over a base pull-out)
        const meets=x=>(chim && chim.side===s && (Math.abs(x-chim.a)<2 || Math.abs(x-chim.b)<2)) || placedWall.some(w=>w.side===s && (Math.abs(x-w.a)<2 || Math.abs(x-w.b)<2));
        if(!(sp.items.length || meets(sp.lo) || meets(sp.hi))) return;
        // too narrow for a unit: a wall filler closes it, as at a run's end (88 mm between the chimney and a corner unit)
        if(wf && mm>=KR.fillerMinMm && mm<=Math.min(KR.fillerMaxMm, (((MODULES[wf].sizes||{}).w||{}).max||KR.fillerMaxMm))){ placeModAt(wf, K, s, (sp.lo+sp.hi)/2, len/FT); wallFillers.push(mm); return; }
        if(!narrowW || len<toPx(mnOf(narrowW))-0.5) return;
        const g=placeModAt(narrowW, K, s, (sp.lo+sp.hi)/2); if(!g) return;
        if(Math.abs(len-wpx(narrowW))>0.5){ g.setAttr('wft', len/FT); g.offsetX(len/2); redrawModule(g); repriceModule(g); made.push({ code:MODULES[narrowW].hl.code, from:mmw(narrowW), to:Math.round(toMm(len)) }); }
        placedWall.push({ side:s, id:narrowW, a:sp.lo, b:sp.hi, g }); return; }
      const L=sideLen(K, s), endType=e=>{ const at = e==='lo' ? sp.lo : sp.hi;
        if(sp.end[e]==='corner') return 'corner';
        if(chim && chim.side===s && Math.abs(at-(e==='lo' ? chim.b : chim.a))<2) return 'chimney';
        if(e==='lo' ? at<=WALL_HALF+8 : at>=L-WALL_HALF-8) return 'wall';
        return 'open'; };                                                              // a window, a door, where the counter ends
      const rank={ corner:3, wall:2, chimney:1, open:0 }, tLo=endType('lo'), tHi=endType('hi'), fromLo=rank[tLo]>=rank[tHi];
      // no microwave unit in the wall row (PD, 22 Nov 2026, Meridian Park F2: "the depth of the cabinets - dummy and actual and
      // covering the chimney needs to be exactly the same"): SKU Creator makes OW-MICROWAVE 450 to 470 mm deep and the wall
      // units at most 346 (Gola) or 371, so it stood 100 mm proud of the row; the row is wall units of one depth, and the
      // microwave goes on the counter (js/rules_complete.js appliances: a countertop one on a free stretch)
      const micro = null;
      // on the grid (PD, 24 Nov 2026: "lay SpaceCraft's own kitchens on this grid too", the Showroom's clean modules): the
      // stretch split where the base units below are joined, each piece one wall unit made to it, so every joint of the wall
      // row and of the lofts over it runs straight down to a base joint. A piece too narrow for any wall unit joins the one
      // beside it, one too wide is split in equal parts; a side wall's end keeps its filler. Where a piece can't be made in
      // the kit's widths, the stretch is filled as before
      const aligned=(()=>{
        const range=id=>{ const z=window.HL_SIZES && HL_SIZES(MODULES[id], 'w'); return z ? [z.min, z.max] : [mmw(id), mmw(id)]; };
        const kinds=wallIds.filter(id=>!/aqua|WAQ/i.test(id+((MODULES[id].hl||{}).role||''))), lo0=Math.min(...kinds.map(id=>range(id)[0])), hi0=Math.max(...kinds.map(id=>range(id)[1]));
        if(!kinds.length || !isFinite(lo0)) return null;
        // (flush at the end that ranks higher, as the old fill was; the CID's filler only at the other end, against a side
        //  wall or a corner unit: never under a loft's side panel at the end it starts from)
        const fl=toPx(KR.fillerLeastMm), farLo=!fromLo && (tLo==='wall' || tLo==='corner'), farHi=fromLo && (tHi==='wall' || tHi==='corner');
        const A=sp.lo+(farLo ? fl : 0), B=sp.hi-(farHi ? fl : 0);
        const joints=[...new Set(all().filter(b=>b.side===s).flatMap(b=>b.items.filter(i=>i.kind!=='tall').flatMap(i=>[i.a, i.b])))]
          .filter(j=>j>A+toPx(lo0)-1 && j<B-toPx(lo0)+1).sort((x,y)=>x-y);
        let cuts=[A, ...joints, B], merged=true;
        while(merged){ merged=false;   // (the narrowest piece under the least joins its narrower neighbour)
          for(let i=0;i<cuts.length-1;i++){ if(cuts[i+1]-cuts[i]>=toPx(lo0)-1) continue;
            const L=i>0 ? cuts[i]-cuts[i-1] : Infinity, Rr=i<cuts.length-2 ? cuts[i+2]-cuts[i+1] : Infinity;
            if(L===Infinity && Rr===Infinity) return null;
            cuts.splice(L<=Rr ? i : i+1, 1); merged=true; break; } }
        const pieces=[]; for(let i=0;i<cuts.length-1;i++){ const w=cuts[i+1]-cuts[i], n=Math.ceil(toMm(w)/hi0-1e-6); for(let k=0;k<n;k++) pieces.push(w/n); }
        const ids=[], ws=[];
        for(const w of pieces){ const mm=toMm(w), id=kinds.find(x=>{ const [a,b]=range(x); return mm>=a-0.5 && mm<=b+0.5; }); if(!id) return null; ids.push(id); ws.push(w); }
        return { ids, ws, A, B, farLo, farHi };
      })();
      if(aligned){
        aligned.ids.forEach((id, i)=>{ const w=aligned.ws[i], a=aligned.A+aligned.ws.slice(0, i).reduce((t,x)=>t+x, 0), g=placeModAt(id, K, s, a+w/2); if(!g) return;
          if(Math.abs(w-wpx(id))>0.5){ g.setAttr('wft', w/FT); g.offsetX(w/2); redrawModule(g); repriceModule(g); made.push({ code:MODULES[id].hl.code, from:mmw(id), to:Math.round(toMm(w)) }); }
          placedWall.push({ side:s, id, a, b:a+w, g }); });
        [[sp.lo, aligned.A, aligned.farLo], [aligned.B, sp.hi, aligned.farHi]].forEach(([wa, wb, far])=>{ const mm=Math.round(toMm(wb-wa));
          if(far && mm>=KR.fillerMinMm){ wallGaps.push(mm); if(wf && mm<=KR.fillerMaxMm){ placeModAt(wf, K, s, (wa+wb)/2, (wb-wa)/FT); wallFillers.push(mm); } } });
        return;
      }
      const f=fillUnits(sp.hi-sp.lo, wallIds, micro, null), ids=f.ids.slice();
      if(micro && wpick(kit.glass)){ const i=ids.lastIndexOf(wpick(kit.wall[0])); if(i>0) ids[i]=wpick(kit.glass); }
      if(micro && !fromLo) ids.reverse();                                            // laid from the far end, the microwave unit still ends by the chimney
      // made to measure: against a wall or a corner unit the wall units take what is left down to the CID's filler
      const far=fromLo ? tHi : tLo, closed=far==='wall' || far==='corner';
      // what the catalogue's widths leave, if the narrowest unit is made that narrow, takes one made to it at the far end
      // (500 mm between a corner unit and the chimney stood open: PD, 15 Nov 2026)
      { const rest0=(sp.hi-sp.lo)-ids.reduce((t,id)=>t+wpx(id), 0); if(narrowW && rest0>=toPx(mnOf(narrowW)+(closed ? KR.fillerLeastMm : 0))) ids.push(narrowW); }
      const used=ids.reduce((t,id)=>t+wpx(id), 0), left0=(sp.hi-sp.lo)-used;
      const st = left0<0 ? stretch(ids, ids.map(wpx), left0-(closed ? toPx(KR.fillerLeastMm) : 0))
        : closed && left0>toPx(KR.fillerMinMm) ? stretch(ids, ids.map(wpx), left0-toPx(KR.fillerLeastMm)) : { ws:ids.map(wpx) };
      ids.forEach((id, i)=>{ if(Math.abs(st.ws[i]-wpx(id))>0.5) made.push({ code:MODULES[id].hl.code, from:mmw(id), to:Math.round(toMm(st.ws[i])) }); });
      let p = fromLo ? sp.lo : sp.hi;
      ids.forEach((id, i)=>{ const w=st.ws[i], a = fromLo ? p : p-w, g=placeModAt(id, K, s, a+w/2);
        if(Math.abs(w-wpx(id))>0.5){ g.setAttr('wft', w/FT); g.offsetX(w/2); redrawModule(g); repriceModule(g); }
        placedWall.push({ side:s, id, a, b:a+w, g }); p += (fromLo ? 1 : -1)*w; });
      const wa=fromLo ? p : sp.lo, wb=fromLo ? sp.hi : p, mm=Math.round(toMm(wb-wa));
      if(mm>=KR.fillerMinMm && (far==='wall' || far==='corner')){ wallGaps.push(mm);
        if(wf && mm<=KR.fillerMaxMm){ placeModAt(wf, K, s, (wa+wb)/2, (wb-wa)/FT); wallFillers.push(mm); } }
    }));
    // two of the wall units in glass, in aluminium frames (PD, 14 Nov 2026: "Just to break the monotony, we should definitely
    // have a couple of wall cabinets above, as with aluminium and glass shutters"), as a pair where the kitchen has one: either
    // side of the chimney, else the two ends of the longest run of wall units, else the corner units at both ends of the
    // hob's wall; else the widest. A plain wall unit at a width the two-shutter glass unit is made in, and a corner unit,
    // each in its glass twin, keeps its place and its width, and its loft is made to it (two shutters over two glass doors).
    // KR.glassWallUnits (how many) stands in until SKU Creator's kitchen rules send it
    if(!cyl) kNote('Kitchen: this catalogue has no cylinder unit in the run\'s line, so none is laid (every kitchen should have one: PD, 12 Dec 2026).');
    else if(!layer.find('.modular').some(g=>roomOf(g)===K && g.getAttr('modType')===cyl)) kNote('Kitchen: no shutter unit wide enough to take the cylinder unit; place one by hand.');
    // in every kitchen, whatever homes like it have (PD, 12 Dec 2026: "wall cabinets: some wall cabinets in aluminium plus glass
    // shutters, the rest in laminate"; a must-have since 15 Nov 2026)
    const glassId=wpick(kit.glass), cornerGlass0=kit.wallCorner ? wpick(kit.wallCorner+'Glass') : null, nGlass=KR.glassWallUnits ?? 2, plainIds=kit.wall.slice(0, 2).map(wpick).filter(Boolean);
    const cornerGlass=cornerGlass0 && cornerGlass0!==wallCorner ? cornerGlass0 : null;   // (V3 has no glass corner: its role points at the plain one)
    // a wall unit too narrow for the two-shutter glass unit (300 to 600 mm) in the line's one-shutter aluminium glass unit, where
    // the line has one (GOLA-W1AGS)
    const smallGlass=(()=>{ const w1=wpick(kit.wall[1]), code=w1 && ((MODULES[w1].hl||{}).code||''), want=code.replace(/W1S$/, 'W1AGS'); if(!want || want===code) return null;
      const id=Object.keys(MODULES).find(id=>{ const d=MODULES[id], h=d.hl; return h && h.code===want && h.group==='Wall' && !d.discontinued && !(window.SCV3_SUNSET && SCV3_SUNSET.old(id)); });   // (a wall unit of the row, never V2's display unit hung lower)
      return id ? (window.HL_ON_LINE ? HL_ON_LINE(id, !!plan.gola) : id) : null; })();
    const hadGlass=placedWall.filter(w=>w.id===glassId).length;                      // the one at the far end of a microwave run
    if(nGlass>hadGlass && (glassId || smallGlass || cornerGlass)){
      const fits=(id, w)=>{ const S=(MODULES[id].hl.sizes||{}).w||{}; return w.b-w.a>=toPx(S.min||mmw(id))-0.5 && w.b-w.a<=toPx(S.max||mmw(id))+0.5; };
      const gOf=w=>glassId && fits(glassId, w) ? glassId : smallGlass && fits(smallGlass, w) ? smallGlass : null;
      const plain=placedWall.filter(w=>plainIds.includes(w.id) && w.g && !w.corner && gOf(w));
      const corners=cornerGlass ? placedWall.filter(w=>w.corner && w.g && w.id===wallCorner && fits(cornerGlass, w)) : [];
      const want=nGlass-hadGlass, pairs=[];
      if(chim){ const l=plain.find(w=>w.side===chim.side && Math.abs(w.b-chim.a)<2), r=plain.find(w=>w.side===chim.side && Math.abs(w.a-chim.b)<2);
        if(l && r) pairs.push({ ws:[l, r], why:'either side of the chimney' }); }
      const by={}; plain.forEach(w=>(by[w.side]=by[w.side]||[]).push(w));
      const run=(Object.values(by).sort((x,y)=>y.length-x.length || y.reduce((t,w)=>t+w.b-w.a,0)-x.reduce((t,w)=>t+w.b-w.a,0))[0]||[]).slice().sort((x,y)=>x.a-y.a);
      if(run.length>=2) pairs.push({ ws:[run[0], run[run.length-1]], why:'at the two ends of a wall' });
      if(chim){ const c=corners.filter(w=>w.side===chim.side || (w.ret && w.ret.side===chim.side)); if(c.length===2) pairs.push({ ws:c, why:'in the corners at either end of the hob\'s wall' }); }
      const pair=want>=2 ? pairs[0] : null, pick=pair ? pair.ws.slice() : [];
      plain.slice().sort((x,y)=>(y.b-y.a)-(x.b-x.a)).concat(corners).forEach(w=>{ if(pick.length<want && !pick.includes(w)) pick.push(w); });
      pick.forEach(w=>{ const id=w.corner ? cornerGlass : gOf(w), L=w.b-w.a; w.g.destroy(); const g=placeModAt(id, K, w.side, (w.a+w.b)/2);
        if(Math.abs(L-wpx(id))>0.5){ g.setAttr('wft', L/FT); g.offsetX(L/2); redrawModule(g); repriceModule(g); }
        w.g=g; w.id=id; w.glass=true; });
      if(pick.length) kNote(`Kitchen: ${pick.length} wall unit${pick.length>1 ? 's' : ''} in glass with aluminium frames${pair ? `, ${pair.why}` : ''}, to break the run of plain doors.`);
    }
    // beside a tall unit, a different treatment (PD, 22 Nov 2026: "to cut through the monotony, for the units that are next to
    // the tall unit, we can do some other treatment, like glass or open shelves"): the plain wall unit against it open
    // shelves, made to its width where the open unit is made that wide, else in glass
    { const openId=wpick('openWallShelf') || wpick('shelfOpen'), talls=all().flatMap(sp=>sp.items.filter(i=>i.kind==='tall').map(i=>({ side:sp.side, a:i.a, b:i.b })));
      const sizeOk=(id, w)=>{ const S=((MODULES[id]||{}).hl||{}).sizes ? MODULES[id].hl.sizes.w||{} : (MODULES[id]||{}).sizes ? MODULES[id].sizes.w||{} : {}; return w.b-w.a>=toPx(S.min||mmw(id))-0.5 && w.b-w.a<=toPx(S.max||mmw(id))+0.5; };
      let n=0;
      const near=toPx(30)+(wfOk ? ftw : 0);                                          // (past the filler beside the tall unit)
      talls.forEach(t=>{ const w=placedWall.find(x=>x.side===t.side && x.g && !x.corner && !x.glass && (Math.abs(x.a-t.b)<near || Math.abs(x.b-t.a)<near)); if(!w) return;
        let id=openId && sizeOk(openId, w) ? openId : (glassId && nGlass && sizeOk(glassId, w) ? glassId : null); if(!id) return;
        // hung on the wall units' line (the open unit's own mount is higher)
        const m0=Math.round(((MODULES[w.id]||{}).mountFt||0)*304.8), m1=Math.round(((MODULES[id]||{}).mountFt||0)*304.8);
        if(m0 && Math.abs(m0-m1)>2 && typeof HL_LINE_MADE==='function'){ const made=HL_LINE_MADE(id, m0); if(made && MODULES[made]) id=made; }
        // its top on the row's line too (an open unit 590 mm high stood 10 mm under the wall units' 600, the lofts over the
        // row out of line): else the glass unit, else it stays as it is
        const topOf=x=>((MODULES[x]||{}).mountFt||0)+((MODULES[x]||{}).heightFt||0), w0=topOf(w.id);
        if(Math.abs(topOf(id)-w0)>3/304.8){ id = glassId && nGlass && sizeOk(glassId, w) && Math.abs(topOf(glassId)-w0)<=3/304.8 ? glassId : null; if(!id) return; }
        const L=w.b-w.a; w.g.destroy(); const g=placeModAt(id, K, w.side, (w.a+w.b)/2); if(!g) return;
        if(Math.abs(L-wpx(id))>0.5){ g.setAttr('wft', L/FT); g.offsetX(L/2); redrawModule(g); repriceModule(g); }
        w.g=g; w.id=id; if(id===glassId || /ags/.test(id)) w.glass=true; else w.open=true; n++; });
      if(n) kNote(`Kitchen: the wall unit beside the tall unit${n>1 ? 's' : ''} ${openId && placedWall.some(w=>w.open) ? 'in open shelves' : 'in glass'}, to break the run.`); }
    const loftLine={ depthFt:wD/FT, topFt:wallTop };                                 // one loft line over the wall units, microwave and corner units included
    const lofts=!(RK && RK.withLofts<0.5);                                            // (no lofts where most homes at this budget have none)
    if(!lofts) kNote(`Kitchen: no lofts: most ${RT.who} at this budget have none.`);
    if(lofts) placedWall.forEach(w=>{ loftOn(K, w.side, w.id, w.a, w.b, Object.assign(w.corner ? { shutters:1 } : {}, loftLine));
      if(w.ret) loftOn(K, w.ret.side, w.id, w.ret.a, w.ret.b, Object.assign({ shutters:1 }, loftLine)); });
    // nothing over the chimney (PD, 6 Dec 2026: "the chimney should be left completely open. That's what a lot of modern homes
    // do"): no loft, so no loft base or top filler there either; the lofts either side close with their side panels
    // a tall unit too narrow for a loft of its own (the 150 mm pull-out beside the oven tower) shares the loft of the tall unit
    // beside it, one loft over both (PD, 22 Nov 2026: the pull-out stood open to the ceiling; 6 Dec 2026, the fix loop: laid
    // unit by unit it had none, the tower's loft ended at an open edge and its side panel stood inside it)
    if(lofts) all().forEach(sp=>{ const talls=sp.items.filter(i=>i.kind==='tall').sort((p,q)=>p.a-q.a), groups=[];
      talls.forEach(i=>{ const g=groups[groups.length-1], narrow=x=>x.b-x.a<toPx(250);
        if(g && Math.abs(i.a-g.b)<toPx(5) && (narrow(i) || g.items.every(narrow))){ g.b=i.b; g.items.push(i); } else groups.push({ a:i.a, b:i.b, items:[i] }); });
      groups.forEach(g=>{ const main=g.items.slice().sort((p,q)=>(q.b-q.a)-(p.b-p.a))[0]; loftOn(K, sp.side, main.id, g.a, g.b); }); });

    // what was planned, for the Space plan box
    const walls=[...use].filter(s=>R[s].some(sp=>sp.items.some(i=>i.kind!=='tall'))), opp2=walls.length===2 && walls[0]===oppSide(walls[1]);
    const shape = walls.length<=1 ? 'one-wall' : walls.length===2 ? (opp2 ? 'parallel' : 'L-shaped') : walls.length===3 ? 'U-shaped' : 'G-shaped';
    const baseRun=Math.round(all().reduce((t,sp)=>t+sp.items.filter(i=>i.kind!=='tall').reduce((u,i)=>u+(i.b-i.a),0),0)/MMPX/100)/10;
    const baySp=all().find(sp=>sp.fridge), bayMm=baySp ? Math.round(toMm(baySp.fridge[1]-baySp.fridge[0])) : 0;
    kNote(`Kitchen: ${shape}, ${baseRun} m of base units${cornersUsed.length ? `, built out from the corner unit${cornersUsed.length>1?'s':''} (${cornersUsed.join('; ')})` : ''}${underWin ? ', the sink under the window' : ''}${tallDone ? ', tall units at the end of a run' : ''}${fridgeDone ? (fridgeDone.id ? `, the fridge (${fridgeDone.name.split(',')[0]}) in a ${bayMm} mm bay` : `, a ${bayMm} mm fridge bay`) : ''}.`);
    // the tile dado drawn behind the counters (js/view3d.js; PD, 15 Nov 2026: in 3D, matched to the theme, not priced)
    kNote('Kitchen: a tile dado behind the counters, from the counter up to the wall units, matched to the kitchen\'s colours; drawn to show the look, not priced (no dado tile is in the catalogue yet).');
    if(fallback) kNote(`Kitchen: the budget and the kitchen call for the ${wanted.replace('fridge','').replace('4DPremium','premium 4-door').replace('4D','4-door')} fridge, not live in the catalogue yet: the ${fallback.name.split(',')[0]} instead.`);
    if(fridgeDone && fridgeDone.id && fridgeOpts[0] && fridgeDone.id!==fridgeOpts[0].id) kNote(`Kitchen: no run end takes the ${fridgeOpts[0].name.split(',')[0]} (${fridgeOpts[0].wMm+KR.fridgeBayExtraMm} mm bay): a smaller fridge is in.`);
    const mmList=l=>l.map(x=>x+' mm').join(', '), them=l=>l.length>1 ? 'them' : 'it';
    if(made.length) kNote(`Kitchen: made to measure, ${made.length} unit${made.length>1?'s':''} close${made.length>1?'':'s'} what the catalogue's widths leave (${made.map(x=>`${x.code} ${x.from} → ${x.to} mm`).join(', ')}); a run's end against a wall or corner unit keeps a ${KR.fillerLeastMm} mm filler, ${KR.fillerLeastTallMm} mm beside a tall unit (Floor Standing Kitchen CID).`);
    const thin=fillers.filter(x=>x<KR.fillerLeastMm); if(thin.length) kNote(`Kitchen: ${thin.map(x=>x+' mm').join(', ')} of filler ${thin.length>1?'are':'is'} under the CID's ${KR.fillerLeastMm} mm least: the units beside ${thin.length>1?'them':'it'} can't be made narrower.`);
    if(!fillers.length && !between.length && !wide.length) kNote('Kitchen: the base units run end to end, with no gaps and no filler panels.');
    if(bays.length) kNote(`Kitchen: the fridge bay takes the last ${mmList(bays)} of its run, so the units meet it with no gap.`);
    if(fillers.length) kNote(fillerId ? `Kitchen: the base units run end to end; ${fillers.length} filler panel${fillers.length>1?'s':''} (${MODULES[fillerId].hl.code}, ${mmList(fillers)}) close the run ends against a wall, a corner unit or a tall unit.`
      : `Kitchen: the base units run end to end; ${fillers.length} run end${fillers.length>1?'s':''} against a wall, a corner unit or a tall unit take${fillers.length>1?'':'s'} a filler panel (${mmList(fillers)}). The filler panel SKUs are in SKU Creator waiting for approval: until then ${fillers.length>1 ? 'they show' : 'it shows'} open.`);
    if(between.length) kNote(`Kitchen: ${mmList(between)} left between units: no position of the sink and the hob closes ${them(between)} with the catalogue's base units.`);
    if(wide.length) kNote(`Kitchen: ${mmList(wide)} at the end of a run against a wall: wider than a filler panel; the 200 mm bottle pull-out (in SKU Creator for approval) or a 300/450 mm unit would close ${them(wide)}.`);
    if(wallGaps.length) kNote(wf ? `Kitchen: ${wallFillers.length} wall filler${wallFillers.length>1?'s':''} (${mmList(wallFillers)}) close the wall runs against a wall or a corner unit.`
      : `Kitchen: the wall units leave ${mmList(wallGaps)} against a wall or a corner unit for wall fillers, waiting for approval in SKU Creator.`);
    kNote('Kitchen: each loft is made to the wall or tall unit under it, so the loft joints and shutters line up with the units below.');
    if(!fridgeDone) kNote('Kitchen: no run end left for a fridge bay: plan the fridge in the dining or utility.');
  }
  // the fridge in its bay: back to the wall, facing into the room (a ready-made appliance, quoted at its store price)
  function placeFridge(room, side, [a,b], id){
    const s=SKUS[id]; if(!s) return null;
    const d=s.d*FT, x0=room.x(), y0=room.y(), i=WALL_HALF+2, along=(a+b)/2;
    const x = Hs(side) ? x0+along : side==='L' ? x0+i+d/2 : x0+room.width()-i-d/2;
    const y = Hs(side) ? (side==='T' ? y0+i+d/2 : y0+room.height()-i-d/2) : y0+along;
    // a suggestion, unless the brief names a fridge (signals.appliances: 'fridge' or its role): then it is in the quote
    const A=(((typeof currentCustomer!=='undefined' && currentCustomer && currentCustomer.signals)||{}).appliances||[]).map(String), role=((SKU_META[id]||{}).hl||{}).role;
    addSku(id, A.includes('fridge') || (role && A.includes(role))); const g=layer.find('.sku').slice(-1)[0];
    g.rotation({ T:0, B:180, L:270, R:90 }[side]); g.position({ x, y }); g.setAttr('fridgeBay', true);
    return g;
  }
  // a marked bay on the floor (the fridge): not a unit, not quoted
  function markBay(room, side, [a,b], label){
    const depth=toPx(700), x0=room.x(), y0=room.y(), W=room.width(), Hh=room.height(), i=WALL_HALF+2;
    const r = side==='T' ? {x:x0+a,y:y0+i,w:b-a,h:depth} : side==='B' ? {x:x0+a,y:y0+Hh-i-depth,w:b-a,h:depth} : side==='L' ? {x:x0+i,y:y0+a,w:depth,h:b-a} : {x:x0+W-i-depth,y:y0+a,w:depth,h:b-a};
    const g=new Konva.Group({ name:'bay', listening:false });
    g.add(new Konva.Rect({ x:r.x, y:r.y, width:r.w, height:r.h, stroke:'#3777B6', strokeWidth:1, dash:[5,4], fill:'rgba(55,119,182,0.06)' }));
    g.add(new Konva.Text({ x:r.x, y:r.y+r.h/2-6, width:r.w, align:'center', text:label, fontSize:10, fontFamily:'Lato', fill:'#3777B6' }));
    layer.add(g);
  }
  const _clearDesign=window.clearDesign;
  window.clearDesign=function(){ layer.find('.bay').forEach(n=>n.destroy()); return _clearDesign.apply(this, arguments); };

  // A wardrobe made to the wall (SKU Creator's sizes, js/hl_catalogue.js): the fewest equal shutters that fill the
  // span, none wider than the hinged units are made (the 2-shutter's widest over 2, the 1-shutter's widest), as
  // 2-shutter units and one 1-shutter unit for an odd count, each on its steps. [{ id, mm }], or null when the
  // catalogue's wardrobes are one size (the units are then laid at their catalogue widths, as before).
  function madeToWall(spanPx){
    const two=pick('wardrobe2Low'), one=pick('wardrobe1Low'), S2=two && window.HL_SIZES && HL_SIZES(MODULES[two]), S1=one && window.HL_SIZES && HL_SIZES(MODULES[one]);
    if(!S2 || !S1) return null;
    const mm=spanPx/MMPX, most=Math.min(S2.max/2, S1.max), least=Math.max(S2.min/2, S1.min);
    let n=Math.ceil(mm/most-1e-9); if(n<1) return null; if(mm/n<least) n=Math.floor(mm/least); if(n<1) return null;
    const door=mm/n, pairs=door*2>=S2.min ? Math.floor(n/2) : 0, singles=n-pairs*2;
    const out=[...Array(pairs).fill(two), ...Array(singles).fill(one)].map(id=>({ id, mm:HL_SNAP_W(MODULES[id], door*(id===two ? 2 : 1), 'down') }));
    return out.every(x=>x.mm) ? out : null;
  }
  // The Hinged Wardrobe CID: "filler is mandatory to avoid undulation and stop handles touching the wall; it aligns to
  // shutter level, minimum 50mm". A wardrobe run that meets a wall keeps a 50 mm filler there: the wardrobe filler SKU
  // (HWF; INSWF for a slider), made to the gap and as high as the wardrobe, once it is live; else the space, noted.
  // A wardrobe never ends in a wide filler (PD, 12 Oct 2026: "readjust the size of the wardrobe ... instead of putting
  // such a wide filler"). Its length cap (8 ft in a bedroom, 7 in a dress room) gives way when it would leave less
  // than WARDROBE_OPEN_LEAST_MM of wall beside it, and the wardrobe is made to the wall; past the cap the wall is open
  // floor, with no filler. A filler only closes a gap to a wall up to KITCHEN_RULES.fillerMaxMm; a wider one (the
  // catalogue's fixed widths) is left open and noted.
  // The TV wall (Entertainment Unit CID V4: TV centre at 1000 mm, wall units no higher than 1650 mm): one console made
  // to the wall (PD, 13 Oct 2026), wall-hung on Libra brackets when the brief asks for it, on the floor otherwise. The
  // bigger budgets get more of the wall: wall-hung, a composite TV unit when one fits (the console, its Salvis back panel
  // and top row, Composite TV unit CID); on the floor, tall side units either side when there is room, a Salvis TV panel
  // over the console where one clears it and a wall unit over the TV where it clears the TV (the CID keeps wall units
  // at 1650 mm, so a tall TV on a wall-hung console leaves it out). A wall-hung TV hangs 100 mm over a wall-hung console;
  // on a floor console it stands on the top. { units, seatFt, note } or null when no console is live (the reveal then
  // lays the older pair of base units).
  const TV_END_MM=100, TV_MAX_MM=2100, TV_GAP_MM=100, TV_CLEAR_MM=50;
  // the TV the styling sets on the TV unit (furnishLivingDining: the 65-inch), its height in mm
  const tvHeightMm=()=>((window.SKUS && SKUS.tv && SKUS.tv.h) || 3.14)*304.8;
  const tvIds=role=>(HL_ROLE[role]||[]).filter(id=>MODULES[id] && !MODULES[id].discontinued && !MODULES[id].closed);
  const tvRange=id=>{ const s=window.HL_SIZES && HL_SIZES(MODULES[id]); return s ? { min:s.min, max:s.max } : { min:MODULES[id].hl.w_mm, max:MODULES[id].hl.w_mm }; };
  // the one made nearest to `want` mm: one whose range takes it (the widest range first), else the widest that fits
  function tvBest(list, want){
    const take=list.filter(id=>{ const r=tvRange(id); return r.min<=want+0.5 && r.max>=want-0.5; }).sort((x,y)=>tvRange(y).max-tvRange(x).max);
    if(take.length) return { id:take[0], mm:window.HL_SNAP_W ? (HL_SNAP_W(MODULES[take[0]], want, 'down') || want) : want };
    const fit=list.filter(id=>tvRange(id).min<=want+0.5).sort((x,y)=>tvRange(y).max-tvRange(x).max)[0];
    return fit ? { id:fit, mm:Math.min(tvRange(fit).max, Math.floor(want)) } : null;
  }
  // the consoles for a brief: wall-hung ones (the floating drawer unit for a wall too short for them), or floor ones
  const tvConsoles=hanging=>hanging ? tvIds('tvHanging').concat(tvIds('tvFloat')) : tvIds('tvConsole');
  // the console for a TV wall `spanMm` long (the space rules' sitting zone uses it too): { id, mm, seatFt } or null
  // the narrowest console there is (mm): a TV wall stretch that won't take it gets a wall-hung unit instead
  window.HL_TV_CONSOLE_MIN=hanging=>{ const l=tvConsoles(hanging); return l.length ? Math.min(...l.map(id=>tvRange(id).min)) : 0; };
  window.HL_TV_CONSOLE=function(spanMm, hanging){
    const c=tvBest(tvConsoles(hanging), Math.min(spanMm, TV_MAX_MM)); if(!c) return null;
    const d=MODULES[c.id]; return Object.assign(c, { seatFt:(d.mountFt||0)+d.heightFt+(hanging ? TV_GAP_MM/304.8 : 0) });
  };
  // the TV panel behind a TV, on every TV wall (PD, 21 Oct 2026: "Must keep a TV unit and a wall panel behind the TV in
  // all cases"; it was premium briefs only): the widest Salvis TV panel as wide as the TV and no wider than maxMm (the TV
  // unit, else the stretch), else the least costly panel made to width up to maxMm, else the widest Salvis that fits.
  // { id, mm } or null (none live)
  window.HL_TV_PANEL_FOR=function(maxMm, tvMm){
    const live=r=>(HL_ROLE[r]||[]).filter(id=>MODULES[id] && !MODULES[id].closed && !MODULES[id].discontinued);
    const fixed=live('tvWallPanel').map(id=>({ id, mm:MODULES[id].hl.w_mm })), price=id=>MODULES[id].hl.price||MODULES[id].price||0;
    const best=fixed.filter(x=>x.mm<=maxMm+0.5 && x.mm>=(tvMm||0)-0.5).sort((x,y)=>y.mm-x.mm)[0]; if(best) return best;
    const sized=live('tvPanel').concat(live('tvBackPanel')).filter(id=>!/BEADED/.test(MODULES[id].hl.code||'')).map(id=>({ id, S:window.HL_SIZES && HL_SIZES(MODULES[id]) }))
      .filter(x=>x.S && x.S.min<=maxMm+0.5).sort((x,y)=>price(x.id)-price(y.id))[0];
    if(sized){ const want=Math.min(maxMm, sized.S.max), mm=window.HL_SNAP_W ? (HL_SNAP_W(MODULES[sized.id], want, 'down') || want) : want; return { id:sized.id, mm }; }
    return fixed.filter(x=>x.mm<=maxMm+0.5).sort((x,y)=>y.mm-x.mm)[0] || null;
  };
  // the panel laid centred on `at` (px along the wall), made to its width where it is made to width
  window.HL_TV_PANEL_LAY=function(room, side, at, maxMm, tvMm){
    const pn=HL_TV_PANEL_FOR(maxMm, tvMm); if(!pn) return null; const g=placeModAt(pn.id, room, side, at); if(!g) return null;
    if(Math.abs(pn.mm-MODULES[pn.id].wFt*304.8)>1){ const Lp=pn.mm*MMPX; g.setAttr('wft', Lp/FT); g.offsetX(Lp/2); redrawModule(g); repriceModule(g); }
    // a panel is thin, so where two rooms' outlines overlap at their wall it can read as the next room's (Lakeside's
    // Living cum dining and Bedroom 3): it comes out from the wall a step at a time, as a preset's parts do
    const r=g.rotation()*Math.PI/180, fx=-Math.sin(r), fy=Math.cos(r);
    for(let k=1;k<=8 && roomOf(g)!==room;k++) g.position({ x:g.x()+fx*2, y:g.y()+fy*2 });
    return g;
  };
  function tvWallOn(LV, side, a, b, plan){
    const ids=tvIds, best=tvBest;
    const consoles=tvConsoles(plan.hangingTv); if(!tvIds(plan.hangingTv ? 'tvHanging' : 'tvConsole').length) return null;
    const lay=(id, mm, at)=>{ const g=placeModAt(id, LV, side, at), Lp=mm*MMPX;
      if(Math.abs(Lp-wpx(id))>1){ g.setAttr('wft', Lp/FT); g.offsetX(Lp/2); redrawModule(g); repriceModule(g); } return g; };
    const span=(b-a)/MMPX-2*TV_END_MM, mid=(a+b)/2, mmFt=x=>x/304.8, out=[], names=[];
    let units=[], seatFt=0;
    // a composite whose panel takes the TV: its height less the 218 mm console and the top row (300 with a lift-up,
    // else the 150 mm to its top shelf), with the TV hung 100 mm over the console
    const tvH=tvHeightMm(), zone=id=>{ const d=MODULES[id]; return d.heightFt*304.8-218-(/lift ?up/i.test(d.hl.name) ? 300 : 150); };
    const composite=plan.premium && plan.hangingTv && best(ids('tvComposite').filter(id=>zone(id)>=tvH+TV_GAP_MM), Math.min(span, TV_MAX_MM));
    if(composite){
      const g=lay(composite.id, composite.mm, mid), d=MODULES[composite.id];
      units=[g]; seatFt=(d.mountFt||0)+mmFt(218+TV_GAP_MM);                                 // the TV hangs on the panel, just over the console
      names.push(`${d.hl.code} at ${composite.mm} mm, wall-hung with its Salvis back panel`);
    } else {
      // tall side units either side on the floor when the wall takes them and a console of 1500 or more
      const sideId=!plan.hangingTv && plan.premium ? (ids('livingSideOpen')[0] || ids('livingSideTall')[0]) : null, sw=sideId ? MODULES[sideId].hl.w_mm : 0;
      const sides=sideId && span-2*sw>=1500;
      const c=best(consoles, Math.min(span-(sides ? 2*sw : 0), TV_MAX_MM)); if(!c) return null;
      const g=lay(c.id, c.mm, mid), d=MODULES[c.id];
      units=[g]; seatFt=(d.mountFt||0)+d.heightFt+(counterOf(g)==='board' ? MODULES.hlTvTop.heightFt : 0)+(plan.hangingTv ? mmFt(TV_GAP_MM) : 0);
      if(counterOf(g)==='board') topOver(LV, side, [g], 'hlTvTop');
      names.push(`${d.hl.code} at ${c.mm} mm${plan.hangingTv ? `, wall-hung ${Math.round((d.mountFt||0)*304.8)} mm up` : ''}`);
      if(sides){ const off=(c.mm/2+sw/2)*MMPX; out.push(placeModAt(sideId, LV, side, mid-off), placeModAt(sideId, LV, side, mid+off)); names.push(`${MODULES[sideId].hl.code} either side`); }
      // a TV panel behind the TV, every budget (HL_TV_PANEL_FOR), its foot behind the console
      const pg=HL_TV_PANEL_LAY(LV, side, mid, c.mm, (((window.SKUS||{}).tv||{}).w||3.6)*304.8);
      if(pg){ out.push(pg); names.push(`${MODULES[pg.getAttr('modType')].hl.code} behind the TV`); }
      if(plan.premium){
        // a wall unit over the TV only where it clears the TV's top
        const wu=c.mm>=1500 && best(ids('tvWallUnit'), c.mm), tvTop=Math.round(seatFt*304.8+tvH);
        if(wu && (MODULES[wu.id].mountFt||0)*304.8>=tvTop+TV_CLEAR_MM){ out.push(lay(wu.id, wu.mm, mid)); names.push(`${MODULES[wu.id].hl.code} at ${wu.mm} mm over the TV`); }
        else if(wu) names.push(`no wall unit over the TV: the TV reaches ${tvTop} mm and wall units stay at ${Math.round((MODULES[wu.id].mountFt||0)*304.8)} mm (Entertainment Unit CID)`);
      }
    }
    kNote(`${LV.getAttr('roomLabel')||'Living'}: the TV wall made to the wall: ${names.join('; ')}${plan.hangingTv ? ' (the brief asks for a wall-hung TV unit)' : ''}.`);
    return { units, seatFt, extra:out };
  }

  // a wardrobe run's filler at a wall and the least leftover left open (SKU Creator's sc.wardrobe.run, sent in the catalogue)
  const SENT_W=(((window.HL_CATALOGUE||{}).rules||{}).space||{}).wardrobe||{};
  const WARDROBE_FILLER_MM=SENT_W.wallFillerMm ?? 50, WARDROBE_OPEN_LEAST_MM=SENT_W.openLeastMm ?? 600;
  // what homes like this one have at this budget (js/budget_fit.js HL_SHARE.real, PD 6 Dec 2026): a piece most of them
  // have (has: 'Crockery unit', 'Study unit', 'Foyer unit' ...), or yes without the model or for a room alone
  const realTier=()=>window.HL_SHARE && HL_SHARE.real ? HL_SHARE.real() : null;
  const realHas=name=>{ const t=realTier(); return !t || !t.has || t.has[name]==null || t.has[name]>=0.5; };
  // A wall either has wardrobes or it doesn't, and one that has them has them across it (PD, 11 Dec 2026, Meridian Park d2:
  // "on a given wall, we should either have a wardrobe or not ... place wardrobes, like the top wall units, across the wall
  // wherever space is available. If placing a loft, we should do that also across. There's no point leaving patches empty
  // unless there is a window"): every clear stretch of the wall (between its corners, doors, door swings and windows) at
  // least WARDROBE_OPEN_LEAST_MM long takes a wardrobe run made to it, a loft on each unit. No width cap: the 8 ft (7 ft in a
  // dressing room) and the "about as wide as homes like this one" caps left 3 ft of bare wall beside a wardrobe.
  function clearStretches(room, side){
    const L=sideLen(room, side), inset=WALL_PX+2, m=8, out=[];
    // an open join between two parts of one room has no door or frame: its edge is the L's corner, so a run reaches it
    // (PD, 14 Dec 2026: the M. Bedroom's wardrobe would not pull into the L corner; it stopped 143 mm short)
    const joins=joinSpans(room, side), isJoin=([a,b])=>joins.some(([p,q])=>Math.abs(p-a)<1 && Math.abs(q-b)<1);
    const occ=openingSpans(room, side).concat(swingSpansOnSide(room, side, 2.3*FT)).map(sp=>isJoin(sp) ? sp : [sp[0]-m, sp[1]+m]).sort((p,q)=>p[0]-q[0]);
    let cur=inset; occ.forEach(([a,b])=>{ if(a>cur) out.push([cur, Math.min(a, L-inset)]); cur=Math.max(cur, b); });
    if(cur<L-inset) out.push([cur, L-inset]);
    return out.filter(([a,b])=>b-a>=toPx(WARDROBE_OPEN_LEAST_MM));
  }
  const joinSpans=(room, side)=>(room.openings||[]).filter(o=>o.getAttr('side')===side && o.getAttr('open') && !o.getAttr('passage')).map(o=>[o.getAttr('off')-o.getAttr('wpx')/2, o.getAttr('off')+o.getAttr('wpx')/2]);
  function wardrobeOn(room, side, plan){ clearStretches(room, side).forEach(([a,b])=>wardrobeRun(room, side, a, b, plan)); }
  // the design chat lays a wardrobe run the same way (js/chat.js run_wardrobe; PD, 13 Dec 2026: "run wardrobes from the
  // space that's next to the door up to where it is right now"): a wall's clear stretches, and a run made to one (px along the wall)
  window.HL_WARDROBE_STRETCHES = (room, side) => clearStretches(room, side);
  window.HL_WARDROBE_RUN = (room, side, a, b, plan) => wardrobeRun(room, side, a, b, plan || {});
  // on Catalogue V3, the inset sliders V2 closed: V3's sliding wardrobe (loop W3, live 11 Dec 2026) makes the 2-door inset
  // from 1,500 mm and the 3-door from 2,250 (engine/v3/src/rules/sliding.mjs), so a run asked to slide may take them (PD,
  // 15 Dec 2026: the master's 1,504 mm wall had no slider; the overlay ones start at 1,600)
  window.HL_V3_SLIDERS = () => {
    if(!(window.SC_CATALOGUE_PICK==='v3' && window.SCV3 && SCV3.on)) return [];
    return Object.keys(MODULES).filter(id=>{ const d=MODULES[id], h=d.hl||{}; return d.closed && !d.discontinued && h.role==='wardrobeSliding' && /^INSW-(2|3)DR/i.test(h.code||''); });
  };
  function wardrobeRun(room, side, a, b, plan){
    // plan.fillerMm: a thinner filler at the walls, by a person's call only (PD, 15 Dec 2026: the master's 1,500 mm slider on a
    // 1,527 mm wall, about 13 mm each end, under the CID's 50)
    const L=sideLen(room, side), inset=WALL_PX+2, fl=toPx(plan.fillerMm ?? WARDROBE_FILLER_MM);
    const jEdge=e=>joinSpans(room, side).some(sp=>sp.some(x=>Math.abs(x-e)<=2)), atLo=a<=inset+1 && a>=-1, atHi=b>=L-inset-1 && b<=L+1;   // an end dragged past its part's end (an L into the part beyond) is not at that wall
    const wallLo=atLo || jEdge(a), wallHi=atHi || jEdge(b), edgeLo=atLo ? WALL_HALF : a, edgeHi=atHi ? L-WALL_HALF : b;   // a wall's end, or the L's corner at an open join
    
    // an end at a unit, not a door or a window, is laid flush to it (PD, 13 Dec 2026: "make it flush against the other
    // wardrobe"; js/wardrobe_extend.js sets flushLo and flushHi); else 0.15 ft short, clear of the opening's edge
    const lo=wallLo ? edgeLo+fl : a+(plan.flushLo ? 0 : 0.15*FT), hi=wallHi ? edgeHi-fl : b-(plan.flushHi ? 0 : 0.15*FT);
    const span=hi-lo, mid=(lo+hi)/2;
    const laid=[];                                                                              // [a, b, height ft] of what is laid
    // a slider whose range takes the whole span (the 2-door to 2200, the 3-door from 2250), else the widest that fits
    // asked for sliding (the brief, or the chat's run_wardrobe kind), the live overlay sliders too (PD, 15 Dec 2026: the inset
    // sliders are closed, so a run asked to slide found only the 4-door folding one and came back hinged)
    const sliders=(HL_ROLE.wardrobeSliding||[]).concat(plan.sliding ? (HL_ROLE.wardrobeOverlaySliding||[]).concat(window.HL_V3_SLIDERS()) : []), spanMm=span/MMPX;
    const covers=id=>{ const s=window.HL_SIZES && HL_SIZES(MODULES[id]); return s && s.min<=spanMm+0.5 && s.max>=spanMm-0.5; };
    // sliding where the brief asks, and in a small bedroom (js/editor.js wardrobeSlides; PD, 21 Oct 2026)
    const slide = !plan.hinged && (plan.sliding || (typeof wardrobeSlides==='function' && wardrobeSlides(room))) &&   // hinged when asked (js/chat.js run_wardrobe kind)
      (sliders.find(covers) || sliders.filter(id=>wpx(id)<=span+0.5).sort((x,y)=>wpx(y)-wpx(x))[0]);
    if(!slide && !plan.sliding && !plan.hinged && sliders.length && typeof wardrobeSlides==='function' && wardrobeSlides(room))
      kNote(`${room.getAttr('roomLabel')||'Bedroom'} (small): hinged wardrobes, as no wall the bed leaves free takes a sliding one (${Math.round(span/MMPX)} mm here; the narrowest slider is ${Math.min(...sliders.map(id=>{ const z=window.HL_SIZES && HL_SIZES(MODULES[id]); return z ? z.min : Math.round(wpx(id)/MMPX); }))} mm).`);
    if(slide){ const w=window.HL_SNAP_W && HL_SNAP_W(MODULES[slide], span/MMPX, 'down'), Lp=w ? w*MMPX : wpx(slide), g=placeModAt(slide, room, side, mid);   // a slider made to the span too
      if(Math.abs(Lp-wpx(slide))>1){ g.setAttr('wft', Lp/FT); g.offsetX(Lp/2); redrawModule(g); repriceModule(g); }
      laid.push([mid-Lp/2, mid+Lp/2, g.getAttr('hft')]);
      loftOn(room, side, slide, mid-Lp/2, mid+Lp/2); }                                         // a loft over a slider too (PD, 21 Oct 2026: every wardrobe its loft)
    else {
      const made=madeToWall(span);
      if(made){                                                                                 // equal shutters across the wall
        const total=made.reduce((t,x)=>t+x.mm*MMPX, 0); let p=mid-total/2;
        made.forEach(({ id, mm })=>{ const Lp=mm*MMPX, g=placeModAt(id, room, side, p+Lp/2);
          g.setAttr('wft', Lp/FT); g.offsetX(Lp/2); redrawModule(g); repriceModule(g); const lo=stdHeight(g);
          loftOn(room, side, id, p, p+Lp, lo||undefined); laid.push([p, p+Lp, g.getAttr('hft')]); p+=Lp; });   // a loft on each, made to it
        const doors=made.reduce((t,x)=>t+(x.id===pick('wardrobe2Low') ? 2 : 1), 0);
        kNote(`${room.getAttr('roomLabel')||'Bedroom'}: wardrobes made to the wall, ${made.map(x=>`${MODULES[x.id].hl.code} at ${x.mm} mm`).join(' + ')} (${doors} doors of about ${Math.round(made.reduce((t,x)=>t+x.mm,0)/doors)} mm), a loft on each.`);
      } else {
        const list=choose(span, [], [pick('wardrobe2Low'), pick('wardrobe1Low')]);
        if(!list.length) return;
        centred(room, side, list, mid);
        let p=mid-sum(list)/2; list.forEach(id=>{ loftOn(room, side, id, p, p+wpx(id)); laid.push([p, p+wpx(id), MODULES[id].heightFt]); p+=wpx(id); });   // a loft on each, made to it: shutters in line
      }
    }
    if(!laid.length) return;
    // the fillers at its walls
    const r0=Math.min(...laid.map(x=>x[0])), r1=Math.max(...laid.map(x=>x[1])), H=Math.max(...laid.map(x=>x[2]||0));
    const fid=pick(slide ? 'slidingFiller' : 'wardrobeFiller'), ends=[wallLo && [edgeLo, r0], wallHi && [r1, edgeHi]].filter(x=>x && x[1]-x[0]>=toPx(KITCHEN_RULES.fillerMinMm));
    const gaps=ends.filter(([x0,x1])=>x1-x0<=toPx(KITCHEN_RULES.fillerMaxMm));                      // a wall the wardrobe meets
    const slivers=ends.filter(([x0,x1])=>x1-x0>toPx(KITCHEN_RULES.fillerMaxMm) && x1-x0<toPx(WARDROBE_OPEN_LEAST_MM));
    gaps.forEach(([x0, x1])=>{ if(!fid) return; const g=placeModAt(fid, room, side, (x0+x1)/2, (x1-x0)/FT); if(H) g.setAttr('hft', H); redrawModule(g); repriceModule(g); });
    // a stretch to the wall too wide for a filler is used (PD, 21 Oct 2026: "operate the wardrobe based on space
    // available"): 350 to 650 mm takes a one-door wardrobe made to it with its loft, and the 50 mm filler at the wall the
    // CID asks for; up to 300 mm a filler made to it (FILLER_RULES.maxWardrobeMm); only what neither takes stays open
    const one=!slide && pick('wardrobe1Low'), oneR=one && window.HL_SIZES ? HL_SIZES(MODULES[one]) : null, used=[];
    slivers.forEach(([x0, x1])=>{ const mm=toMm(x1-x0), atWall0=x0<=WALL_HALF+1, f=toPx(WARDROBE_FILLER_MM);
      if(one && oneR && mm-WARDROBE_FILLER_MM>=oneR.min && mm-WARDROBE_FILLER_MM<=oneR.max){
        const u0=atWall0 ? x0+f : x0, u1=atWall0 ? x1 : x1-f, g=placeModAt(one, room, side, (u0+u1)/2);
        g.setAttr('wft', (u1-u0)/FT); g.offsetX((u1-u0)/2); redrawModule(g); repriceModule(g); const lo1=stdHeight(g); loftOn(room, side, one, u0, u1, lo1||undefined);
        if(fid){ const fz=atWall0 ? [x0, x0+f] : [x1-f, x1], fg=placeModAt(fid, room, side, (fz[0]+fz[1])/2, f/FT); if(H) fg.setAttr('hft', H); redrawModule(fg); repriceModule(fg); }
        used.push(`${MODULES[one].hl.code} at ${Math.round(toMm(u1-u0))} mm`); }
      else if(fid && mm<=300){ const g=placeModAt(fid, room, side, (x0+x1)/2, (x1-x0)/FT); if(H) g.setAttr('hft', H); redrawModule(g); repriceModule(g); used.push(`a ${Math.round(mm)} mm filler`); }
      else used.push(null); });
    if(used.some(Boolean)) kNote(`${room.getAttr('roomLabel')||'Bedroom'}: the wardrobe run taken to the wall: ${used.filter(Boolean).join(' and ')}.`);
    const open=slivers.filter((x, i)=>!used[i]);
    if(gaps.length) kNote(`${room.getAttr('roomLabel')||'Bedroom'}: ${gaps.map(([x0,x1])=>Math.round(toMm(x1-x0))+' mm').join(' and ')} of filler where the wardrobes meet the wall (Hinged Wardrobe CID: a filler is mandatory, at least 50 mm)${fid ? ` (${MODULES[fid].hl.code})` : `; the wardrobe filler (${slide ? 'INSWF' : 'HWF'}) is waiting for Category check in SKU Creator, so the space shows open`}.`);
    if(open.length) kNote(`${room.getAttr('roomLabel')||'Bedroom'}: ${open.map(([x0,x1])=>Math.round(toMm(x1-x0))+' mm').join(' and ')} left open beside the wardrobes: too wide for a filler, too narrow for a one-door wardrobe${slide ? ' beside a sliding one' : ''}.`);
  }
  function single(room, side, id){
    if(!id) return null; const [a,b]=longestClearOnSide(room, side);
    return (b-a)>=wpx(id) ? placeModAt(id, room, side, (a+b)/2) : null;
  }
  // a single unit on a wall clear of the floor units on the walls beside it, and of the floor a wardrobe there needs to
  // open (21 Oct 2026: the design check found a study table in the corner, standing in the wardrobe on the next wall)
  function singleClear(room, side, id){
    if(!id) return null; const [a,b]=longestClearOnSide(room, side), H=Hs(side), dp=(MODULES[id].depthFt+0.3)*FT, SM=(window.SPACE_RULES||{}).small||{};
    const R={ x:room.x(), y:room.y(), w:room.width(), h:room.height() }, start=H ? R.x : R.y;
    const band=side==='T' ? { x:R.x, y:R.y, w:R.w, h:dp } : side==='B' ? { x:R.x, y:R.y+R.h-dp, w:R.w, h:dp } : side==='L' ? { x:R.x, y:R.y, w:dp, h:R.h } : { x:R.x+R.w-dp, y:R.y, w:dp, h:R.h };
    const cuts=layer.find('.modular').filter(g=>roomOf(g)===room && modSide(g)!==side && ((MODULES[g.getAttr('modType')]||{}).mountFt||0)<1).map(g=>{
      const bb=g.getClientRect({ relativeTo:layer }), role=((MODULES[g.getAttr('modType')]||{}).hl||{}).role||'', sd=modSide(g);
      const f=/^wardrobe/.test(role) && !/Loft$|Filler$/.test(role) ? (/sliding/i.test(role) ? SM.slidingFrontFt||2 : SM.hingedFrontFt||2.5)*FT : 0;
      const z=sd==='T' ? { x:bb.x, y:bb.y, w:bb.width, h:bb.height+f } : sd==='B' ? { x:bb.x, y:bb.y-f, w:bb.width, h:bb.height+f } : sd==='L' ? { x:bb.x, y:bb.y, w:bb.width+f, h:bb.height } : { x:bb.x-f, y:bb.y, w:bb.width+f, h:bb.height };
      return overlapsRect(z, band) ? (H ? [z.x-start, z.x+z.w-start] : [z.y-start, z.y+z.h-start]) : null; }).filter(Boolean);
    const parts=cuts.reduce((ps, [u,v])=>ps.flatMap(([p,q])=>v<=p || u>=q ? [[p,q]] : [[p, Math.min(q,u)], [Math.max(p,v), q]].filter(([x,y])=>y>x)), [[a,b]]);
    const best=parts.sort((x,y)=>(y[1]-y[0])-(x[1]-x[0]))[0]; if(!best) return null;
    // a unit made to width (the study table, 21 Oct 2026) is made to a shorter stretch, down to its smallest size
    const S=window.HL_SIZES && HL_SIZES(MODULES[id]), len=best[1]-best[0];
    if(len>=wpx(id)) return placeModAt(id, room, side, (best[0]+best[1])/2);
    const mm=S && window.HL_SNAP_W ? HL_SNAP_W(MODULES[id], len/MMPX-20, 'down') : null; if(!mm || mm<S.min) return null;
    const g=placeModAt(id, room, side, (best[0]+best[1])/2), Lp=mm*MMPX; g.setAttr('wft', Lp/FT); g.offsetX(Lp/2); redrawModule(g); repriceModule(g); return g;
  }
  // the counter top over units built to stand under one (a vanity's granite top with its basin, a TV unit's
  // top): one piece over the units, laid on the tallest of them
  function topOver(room, side, nodes, topId){
    nodes=(nodes||[]).filter(Boolean); if(!nodes.length || !MODULES[topId]) return null;
    const along=g=>Hs(side) ? g.x()-room.x() : g.y()-room.y(), half=g=>MODULES[g.getAttr('modType')].wFt*FT/2;
    const a=Math.min(...nodes.map(g=>along(g)-half(g))), b=Math.max(...nodes.map(g=>along(g)+half(g)));
    const under=nodes.map(g=>MODULES[g.getAttr('modType')]);
    MODULES[topId].baseFt=Math.max(...under.map(d=>(d.mountFt||0)+d.heightFt));
    return placeModAt(topId, room, side, (a+b)/2, (b-a)/FT);
  }
  const counterOf = g=>{ const d=g && MODULES[g.getAttr('modType')]; return d && d.hl && d.hl.counter_top; };
  // a TV unit's or vanity's counter top laid over units that now close their own top (hl.own_top, since SKU Creator's
  // own-top versions), or over nothing at all (its units taken out): it goes. Run after the reveal lays the units and
  // whenever a saved design is put back (js/homes.js), so a design saved before the export doesn't keep a stale top
  window.HL_dropStrayTops = function(){
    let n=0;
    layer.find('.modular').filter(g=>/^(hlboard|hlvtop)$/.test((MODULES[g.getAttr('modType')]||{}).d2)).forEach(t=>{
      const tb=t.getClientRect({ relativeTo:layer });
      const under=layer.find('.modular').filter(g=>{ const d=MODULES[g.getAttr('modType')]; if(g===t || !d || !d.hl) return false;
        const b=g.getClientRect({ relativeTo:layer }), ox=Math.min(b.x+b.width, tb.x+tb.width)-Math.max(b.x, tb.x), oy=Math.min(b.y+b.height, tb.y+tb.height)-Math.max(b.y, tb.y);
        return ox>2 && oy>2; });
      if(!under.length || under.some(g=>MODULES[g.getAttr('modType')].hl.own_top)){ t.destroy(); n++; }
    });
    return n;
  };
  // a preset's parts that take a counter top (a TV unit's board, a vanity's granite) get one over each run of them;
  // returns the top of those parts with their counter (ft), where a TV or styling sits
  function presetTops(room, side, g){
    const def=MODULES[g.getAttr('modType')], parts=(def.hl && def.hl.parts)||[], MM=1/304.8;
    const dir=(side==='T'||side==='R') ? 1 : -1, at=Hs(side) ? g.x()-room.x() : g.y()-room.y();
    let seat=0;
    ['board','vanity'].forEach(kind=>{
      const id=kind==='board' ? 'hlTvTop' : 'hlVanityTop';
      const runs=[]; parts.filter(p=>p.counter_top===kind).sort((p,q)=>p.min[0]-q.min[0]).forEach(p=>{
        const last=runs[runs.length-1]; if(last && p.min[0]-last.max<=5 && Math.abs(p.max[1]-last.top)<=5) last.max=Math.max(last.max,p.max[0]); else runs.push({ min:p.min[0], max:p.max[0], top:p.max[1] }); });
      runs.forEach(rn=>{ if(!MODULES[id]) return; MODULES[id].baseFt=rn.top*MM;
        const a=at+dir*rn.min*MM*FT, b=at+dir*rn.max*MM*FT; placeModAt(id, room, side, (a+b)/2, Math.abs(b-a)/FT);
        seat=Math.max(seat, rn.top*MM+MODULES[id].heightFt); });
    });
    return seat || (parts.length ? Math.max(...parts.filter(p=>p.min[1]<150).map(p=>p.max[1]))*MM : def.heightFt);
  }

  // which furniture this brief and this plan get: the base piece under each design-rule id, or its alternate
  // our furniture faces +Z (front toward local +y), like the cabinets: on the left and right walls the
  // TV and sofa tables need the same 90/270 swap the cabinets got
  if(window.HL_FURNITURE_IDS){ TV_ROT.L=270; TV_ROT.R=90; SOFA_ROT.L=90; SOFA_ROT.R=270; }
  const BASE = {}, BASE_MAT = {};
  function chooseFurniture(plan, LV){
    ['w_bed','tv','w_sofa3','coffeeRound','w_dining'].forEach(k=>{ if(!(k in BASE) && SKUS[k]){ BASE[k]=SKUS[k]; BASE_MAT[k]=LOOSE_MATERIAL[k]; } });
    // the alternate's materials and price source travel with it (the quote reads them by the base id)
    const set=(k, alt, on)=>{ if(!BASE[k]) return; const use = on && SKUS[alt];
      SKUS[k] = use ? SKUS[alt] : BASE[k]; LOOSE_MATERIAL[k] = use ? (LOOSE_MATERIAL[alt] || BASE_MAT[k]) : BASE_MAT[k]; };
    const lvMin=LV ? Math.min(LV.width(), LV.height())/FT : 0, lvArea=LV ? LV.width()*LV.height()/(FT*FT) : 0;
    // the bed is chosen room by room (PD, 15 Oct 2026: "if the bedroom is smaller than a certain size, it gets a queen
    // bed"): a premium home's king goes only in a bedroom big enough for it, the rest get the queen
    set('w_bed', 'hlf_bed_king', false); window.HL_BED_KING=!!(plan.premium && SKUS.hlf_bed_king);
    set('tv', 'hlf_tv_65', plan.premium);
    // on Catalogue V3 the big sofa (V3's Capria) goes in any living room big enough for it (PD, 15 Dec 2026: js/v3_sofas.js)
    set('w_sofa3', 'w_sectional', (plan.premium || plan.wantsSectional || !!(window.SCV3Sofas && SCV3Sofas.on)) && lvMin >= 12);
    set('coffeeRound', 'hlf_coffee_round', plan.premium);
    // the dining set stays the 6-seater in every home (PD, 13 Dec 2026: "4 should not even be an option. Should always be
    // 6"): a living room under 300 sq ft took the 4-seater here, read from one room, so an L-shaped space's 100 sq ft leg
    // gave its whole 568 sq ft a 4-seater; the planner tries the 6-seater on the whole space's floor (space_rules.js)
  }

  // a king needs a bedroom at least KING_ROOM.sideFt on its shorter side and KING_ROOM.sqft in all (assumed, PD to
  // set: the king is 6.3 x 6.6 ft; TMP-LAKESIDE's Bedroom 2, 12 x 14.5 ft, could not keep a king clear of its
  // wardrobe's front, found by v4's rules check)
  // sent as SKU Creator's sc.space.beds; this copy stands in only for a catalogue from before it was sent
  const SENT_B=(((window.HL_CATALOGUE||{}).rules||{}).space||{}).beds;
  window.KING_ROOM = SENT_B ? { sideFt:SENT_B.kingRoomSideFt, sqft:SENT_B.kingRoomSqft } : { sideFt:12, sqft:180 };
  // the bed each bedroom starts with (PD, 21 Oct 2026: one queen in every room "looks bad"; "a separate default bed option
  // for separate rooms using some logic"). From HomeLane's own bed lines (HL-BED-*, modelled for the canvas), and a
  // child's single bed from the store's kids' beds:
  //   the master          a king where it fits (KING_ROOM), else a queen
  //   a child's room      a single: a room named for a child, or with a children's wardrobe; or, in a home of three or more
  //                       bedrooms whose brief speaks of a child, its smallest bedroom after the master
  //   any other bedroom   a queen
  // nearest the price the budget points to (BED_AT), and a different line in each room. A bed the family said yes to
  // takes its place later (js/rules_complete.js liked). With none of these in the catalogue, the old queen and king.
  const BED_AT = { value:{ king:45000, queen:42000, single:10000 }, mid:{ king:55000, queen:50000, single:22000 }, premium:{ king:78000, queen:66000, single:40000 } };
  let bedUsed = new Set(), bedRun = null, bedOf = new Map();
  // a V2 bed (SKU Creator V2's HomeLane bed in one of its fabrics: hl.params.design) is its line as V1's HL-BED-* is
  const bedLine = id => { const h=((SKU_META[id]||{}).hl||{}); return h.source==='v2' && h.params && h.params.design ? 'HL-BED-'+String(h.params.design).toUpperCase() : String(h.code||id).replace(/-(K|Q|S)(-\d+)?$/,''); };
  const isV2Bed = id => { const h=((SKU_META[id]||{}).hl||{}); return h.source==='v2' && /furniture\.beds/.test(h.category||'') && !!(h.params && h.params.design); };
  const bedSize = id => { const w=((SKU_META[id]||{}).hl||{}).w_mm||0; return w>=1850 ? 'king' : w>=1450 ? 'queen' : w>0 && w<=1150 ? 'single' : null; };
  const bedPool = () => Object.keys(SKU_META).filter(id=>{ const m=SKU_META[id]||{}, h=m.hl||{}, n=(SKUS[id]&&SKUS[id].name)||m.n||'';
    return SKUS[id] && !h.closed && h.live!==false && !(SKUS[id].discontinued) && (/^HL-BED-/.test(h.code||'') || isV2Bed(id) || (/furniture\.kids/.test(h.category||'') && /\bbed\b/i.test(n) && !/bunk|bedside|queen|twin|trundle/i.test(n))); })
    // V2's lines by default (PD, 15 Nov 2026: "Make the design place V2 [pieces] by default"): a V1 HL-BED-* only where V2
    // has no bed of that line and size
    .filter((id, _, all) => isV2Bed(id) || !/^HL-BED-/.test(((SKU_META[id]||{}).hl||{}).code||'') || !all.some(v=>isV2Bed(v) && bedLine(v)===bedLine(id) && bedSize(v)===bedSize(id)));
  window.HL_BED_KIND = room => {
    if(!room) return 'queen';
    const w=room.width()/FT, h=room.height()/FT, M=roomByLabel('M. Bedroom'), beds=layer.find('.room').filter(r=>r.getAttr('rtype')==='bed');
    const c=(typeof currentCustomer!=='undefined' && currentCustomer) || {}, sg=c.signals||{}, brief=[...(sg.mustHaves||[]), ...(sg.stylePrefs||[]), ...((c.brief||{}).Lifestyle||[])].join(' ').toLowerCase();
    const named=/kid|child|son\b|daughter|nursery|toddler/i.test(room.getAttr('roomLabel')||''), kidsWard=layer.find('.modular').some(g=>roomOf(g)===room && /kid|child/i.test(String(g.getAttr('finish')||'')));
    const others=beds.filter(r=>r!==M).sort((a,b)=>a.width()*a.height()-b.width()*b.height());
    const kid = room!==M && (named || kidsWard || (beds.length>=3 && /\b(kid|kids|child|children|son|daughter|baby|toddler)\b/.test(brief) && others[0]===room));
    if(kid) return 'single';
    return room===M && Math.min(w,h)>=KING_ROOM.sideFt && w*h>=KING_ROOM.sqft ? 'king' : 'queen';
  };
  // on some wall: the bed's width and 2 ft either side across the room, its length and 2 ft at its foot, and its wardrobe
  // on the foot wall or a side wall with the floor its shutters open into (a bedroom its dress serves has none there)
  const bedFits = (room, id) => { const s=SKUS[id]; if(!s || typeof longestClearOnSide!=='function' || typeof wardrobeClearFt!=='function') return true;
    const W=Math.min(s.w, s.d), L=Math.max(s.w, s.d), A=typeof BED_CLR_FT!=='undefined' ? BED_CLR_FT : 2, WD=typeof WARD_D_FT!=='undefined' ? WARD_D_FT : 2, clr=wardrobeClearFt(room);
    const rw=room.width()/FT-0.25, rh=room.height()/FT-0.25, dress=typeof neighborsAll==='function' && typeof dressBedroom==='function' && neighborsAll(room).some(n=>n.rtype==='dress' && dressBedroom(n.node)===room);
    const opp={ T:'B', B:'T', L:'R', R:'L' }, ops=s=>(room.openings||[]).filter(o=>o.getAttr('side')===s), door=s=>ops(s).some(o=>o.getAttr('openType')==='door' && !o.getAttr('slide')), balc=s=>ops(s).some(o=>o.getAttr('slide'));
    const clear=(s, iw)=>{ const sp=longestClearOnSide(room, s, iw ? { ignoreWindows:true } : undefined); return (sp[1]-sp[0])/FT; }, WMIN=typeof WARD_MIN_FT!=='undefined' ? WARD_MIN_FT : 4;
    const slideFt=typeof slidingMinFt==='function' ? slidingMinFt(room) : 0, hinged=(((window.SPACE_RULES||{}).small||{}).hingedFrontFt)||2.5;
    const n=window.SpaceRules && SpaceRules.small && SpaceRules.small.bedroom && SpaceRules.small.bedroom(room) ? 1 : 2;   // a small bedroom: one long side may stand at the wall (PD, 22 Oct 2026)
    return ['T','B','L','R'].some(S=>{ if(balc(S)) return false; const H=S==='T'||S==='B', deep=H ? rh : rw, across=H ? rw : rh;
      if(clear(S, true) < W+0.2 || deep < L+A || across < W+n*A) return false;
      if(dress) return true;
      // the wardrobe as js/editor.js pickWardrobeWall lays it: the foot wall only with no door on it, else a side wall; its
      // shutters slide only where that wall takes a slider (Type B3's Bedroom 3: 1494 mm, so hinged, 2.5 ft in front)
      const F=opp[S], front=x=>(slideFt && clear(x) >= slideFt) ? clr : hinged;
      const foot=!balc(F) && !door(F) && clear(F) >= WMIN && deep >= L+Math.max(A, front(F))+WD;
      const side=['T','B','L','R'].some(x=>x!==S && x!==F && !balc(x) && clear(x) >= WMIN && across >= W+n*A+WD+Math.max(0, front(x)-A));
      return foot || side; }); };
  // a home's style words to the bed lines that look it (HL-BED-<LINE>): carved sheesham only where the home is classic
  const BED_STYLES = [
    [/classic|traditional|heritage|carved|ethnic|indian classic|royal/, ['OAKLYN', 'ARDENWOOD', 'LYNORA']],
    [/luxe|luxury|glam|premium|opulent|velvet/, ['STELLA', 'GEMMA', 'MAXIMUS', 'BRUNO']],
    [/retro|mid-century|art deco|playful|vintage/, ['ALORA', 'AURORA', 'YANG', 'LIORA']],
    [/rustic|earthy|boho|terracotta|natural/, ['LYNORA', 'CHANNEL', 'AURORA', 'HALO']],
    [/minimal|modern|japandi|scandinavian|clean|contemporary|industrial|coastal/, ['APEX', 'ENGWOOD', 'CHANNEL', 'HALO', 'LIORA']],
  ];
  function bedLinesFor(c){
    const sg=(c && c.signals) || {}; if(Array.isArray(sg.bedLines) && sg.bedLines.length) return sg.bedLines.map(x=>String(x).toUpperCase());
    const words=[...(sg.stylePrefs||[]), ...((c.brief||{}).Lifestyle||[])].join(' ').toLowerCase(); if(!words) return [];
    const hit=BED_STYLES.find(([re])=>re.test(words)); return hit ? hit[1] : [];
  }
  window.bedIdFor = room => {
    if(!room) return 'w_bed';
    if(bedRun!==window.SC_BUILD_RUN){ bedRun=window.SC_BUILD_RUN; bedOf=new Map();                     // a new design: lines may repeat across designs, not rooms
      // a villa's floor after the first: the lines its floors below have (signals.usedBeds, bed SKU ids, sent by v4 as it
      // designs a villa floor by floor), so no two bedrooms of one home share a line (PD, 14 Nov 2026)
      const sg=((typeof currentCustomer!=='undefined' && currentCustomer) || {}).signals || {};
      bedUsed=new Set((Array.isArray(sg.usedBeds) ? sg.usedBeds : []).filter(id=>typeof SKUS!=='undefined' && SKUS[id] && SKU_META[id]).map(bedLine)); }
    if(bedOf.has(room)) return bedOf.get(room);                                                     // the bed is planned first (the wardrobes go round it), and laid as planned
    const kind=HL_BED_KIND(room), all=bedPool().filter(id=>bedSize(id)===kind);
    if(!all.length) return kind==='king' && SKUS.hlf_bed_king ? 'hlf_bed_king' : 'w_bed';
    const c=(typeof currentCustomer!=='undefined' && currentCustomer) || {}, b=(c.signals||{}).budgetPeak||0, tier=b>=1500000 ? 'premium' : b>=900000 ? 'mid' : 'value', at=BED_AT[tier][kind];
    // the bed's look follows the home's (PD, 12 Nov 2026: "this elephant base bed design might just suit a more classic home,
    // but may not for others. A modern look needs a different-looking bed"): the lines the brief's theme names
    // (signals.bedLines), else the lines its style words point to; none of them in this size, the whole range
    const lines=bedLinesFor(c), styled=lines.length ? all.filter(id=>lines.some(l=>bedLine(id).toUpperCase().includes(l))) : [], pool=styled.length ? styled : all;
    // a bed that keeps the floor round it in this room first (PD, 22 Oct 2026: walking room all round, 2 ft; Type B3's
    // Bedroom 3 took a 5.6 ft wide queen where a 5.2 ft one keeps it beside the hinged wardrobe)
    // (a line another room has, before a bed without its floor: the floor is a must-have, a line a room is not)
    // and a line no other bedroom of the home has: the theme's lines first, then any other line that fits, before a line
    // repeats (PD, 14 Nov 2026: "We're still sticking to the same bed ... everywhere": a theme names three lines, and a home
    // of four bedrooms, or one where a line didn't fit, laid one line in three rooms)
    const fresh0=pool.filter(id=>!bedUsed.has(bedLine(id))), fits=fresh0.filter(id=>bedFits(room, id)), anyFit=pool.filter(id=>bedFits(room, id));
    // (never the carved classic lines in a home that isn't classic: PD, 12 Nov 2026)
    const CLASSIC=BED_STYLES[0][1], classicHome=lines.some(l=>CLASSIC.includes(l));
    const freshAll=pool===all ? [] : all.filter(id=>!bedUsed.has(bedLine(id)) && bedFits(room, id) && (classicHome || !CLASSIC.some(l=>bedLine(id).toUpperCase().includes(l))));
    const list=fits.length ? fits : freshAll.length ? freshAll : anyFit.length ? anyFit : fresh0.length ? fresh0 : pool;
    const id=list.sort((x,y)=>Math.abs((+SKU_META[x].p||0)-at)-Math.abs((+SKU_META[y].p||0)-at) || String(x).localeCompare(String(y)))[0];
    bedUsed.add(bedLine(id)); const pick=isV2Bed(id) ? bedFabric(room, id, all) : id; bedOf.set(room, pick); return pick;
  };
  // the bed lines and the pool for the design check's narrower-bed swap (js/design_check.js smallerBed): one idea of a
  // line (a V2 bed its design, whatever its fabric) and V2's beds first, so a swap never repeats a line (16 Nov 2026)
  window.HL_BED_LINE = bedLine; window.HL_BED_POOL = () => bedPool();
  // a V1 HomeLane bed they said yes to (HL-BED-*) as V2 has it: the same line and size, in a fabric for the room; null
  // where V2 has none (js/rules_complete.js liked)
  window.HL_V2_BED = (id, room) => {
    if(isV2Bed(id)) return id;
    if(!/^HL-BED-/.test(((SKU_META[id]||{}).hl||{}).code||'')) return null;
    const pool=bedPool().filter(v=>isV2Bed(v) && bedLine(v)===bedLine(id) && bedSize(v)===bedSize(id)).sort();
    return pool.length ? (room ? bedFabric(room, pool[0], pool) : pool[0]) : null;
  };
  // a V2 line comes in many fabrics at one price: each bedroom its own, never a white or near-white one (PD, 15 Oct
  // 2026), the same home always the same (its rooms' sizes and the brief)
  function bedFabric(room, id, all){
    const lum=hx=>{ const v=parseInt(String(hx||'#808080').slice(1), 16); return (0.2126*(v>>16&255)+0.7152*(v>>8&255)+0.0722*(v&255))/255; };
    const size=bedSize(id), same=all.filter(v=>isV2Bed(v) && bedLine(v)===bedLine(id) && bedSize(v)===size && lum((((SKU_META[v]||{}).hl||{}).fabric||{}).hex)<0.82).sort();
    if(same.length<2) return id;
    const c=(typeof currentCustomer!=='undefined' && currentCustomer) || {}, salt=`${Math.round(room.width())}x${Math.round(room.height())}|${c.persona||c.id||''}|${room.getAttr('roomLabel')||''}`;
    let h=2166136261; for(const ch of salt) h=Math.imul(h^ch.charCodeAt(0), 16777619);
    return same[(h>>>0)%same.length];
  }
  // the space rules (js/space_rules.js) plan the living before this runs: they take this home's furniture first, not the
  // last home's
  window.HL_CHOOSE_FURNITURE = function(LV){ if(!window.HL_FURNITURE_IDS) return;
    const c=(typeof currentCustomer!=='undefined' && currentCustomer) || {}, s=c.signals || {};
    chooseFurniture({ premium:(s.budgetPeak||0)>=1500000, wantsSectional:(s.wants||[]).includes('w_sectional') }, LV); };
  window.plotModularCore = function(K, M, B2, B3, LV){
    runs.length = 0;
    const plan = window.HL_PLAN = planFor();
    if(window.HL_FURNITURE_IDS) chooseFurniture(plan, LV);
    if(K) kitchen(K, plan);
    // a home's second kitchen, a room of its own (not a part of the kitchen's space: "Kitchen (2)" is), fitted as a wet
    // kitchen: base units, hob, chimney and sink, wall units and lofts, by the same rules; no fridge and no tall units
    // (PD, 22 Nov 2026: "furnish the second kitchens like a wet kitchen"; Pine Forest B1's Kitchen 2 stood empty)
    if(K) layer.find('.room').filter(r=>r!==K && r.getAttr('rtype')==='kitchen' && !/\(\d+\)$/.test(r.getAttr('roomLabel')||'')
        && !(window.SCSpace && SCSpace.of(K).includes(r)) && Math.min(r.width(), r.height())>=5*FT && Math.max(r.width(), r.height())>=6*FT)
      .forEach(r=>{ try{ kitchen(r, Object.assign({}, plan, { wet:true })); }catch(e){ console.warn('[hl] wet kitchen', e); } });
    const beds=[M,B2,B3].concat(window.homeBedrooms ? homeBedrooms().slice(3) : []);          // every bedroom, a fourth and on too
    beds.forEach(bd=>{ if(!bd) return; const p=planBedroom(bd); if(p.wardrobeSide) wardrobeOn(bd, p.wardrobeSide, plan); });
    // every walk-in holds its wardrobe, not only the one named "Dress": a bedroom a walk-in serves has none of its own
    // (Pine Forest's 4-bed homes have three walk-ins and came out with one wardrobe, 6 Nov 2026); a walk-in's second piece
    // ("Dress 2 (2)") is the same room
    layer.find('.room').filter(r=>r.getAttr('rtype')==='dress' && !/\(\d+\)$/.test(r.getAttr('roomLabel')||'')).forEach(DR=>{ const w=bestClearWall(DR,3); if(w) wardrobeOn(DR, w.side, plan); });
    beds.forEach(bd=>{ if(!bd) return; const p=planBedroom(bd); if(!p.hasDress) return;
      const ov=ROOM_LAYOUT[bd.getAttr('roomLabel')]||{}; let ds=ov.dresserSide;
      if(!ds){ const w=bestClearWall(bd,3,['T','B','R','L'].filter(s=>s!==p.bedSide)); ds=w&&w.side; }
      if(ds) single(bd, ds, pick('dresser')); });
    if(LV){
      LV._hlTv=null; LV._hlTvUnits=[]; LV._hlTvPreset=null;
      const tw=bestClearWall(LV,5,['L','B','R']), used=[];
      // a console made to the wall (tvWallOn, above); with no console live, the bigger budgets get a live TV-wall preset
      // when one fits (TV units with their wall panel, put together in SKU Creator), else a pair of base units
      const [ta,tb]=tw ? longestClearOnSide(LV, tw.side) : [0,0], tvw0=tw ? tvWallOn(LV, tw.side, ta, tb, plan) : null;
      const wallSet=tw && !tvw0 && plan.premium && pickFit('tvWall', tb-ta);
      // a wall too short for a floor console: a wall-hung unit made to it, the TV over it (it took a pair of 900 mm kitchen
      // base units, which read as a bedside on a short wall: PD, 21 Oct 2026); the base units only with neither live
      const tvw=tvw0 || (tw && !wallSet ? tvWallOn(LV, tw.side, ta, tb, Object.assign({}, plan, { hangingTv:true })) : null);
      if(tvw){
        const g=tvw.units[0], rot=g.rotation(), r=rot*Math.PI/180, fx=-Math.sin(r), fy=Math.cos(r), back=(MODULES[g.getAttr('modType')].depthFt/2-0.3)*FT;
        LV._hlTvUnits=tvw.units;
        LV._hlTv={ x:()=>g.x()-fx*back, y:()=>g.y()-fy*back, rotation:()=>rot, getAttr:k=>k==='hft'?tvw.seatFt/0.9:undefined };
        used.push(tw.side);
      }
      else if(wallSet){
        const g=placeModAt(wallSet, LV, tw.side, (ta+tb)/2), seat=presetTops(LV, tw.side, g);
        LV._hlTvUnits=[]; LV._hlTvPreset=g; LV._hlTvSeat=seat;
        const rot=g.rotation(), r=rot*Math.PI/180, fx=-Math.sin(r), fy=Math.cos(r), back=(MODULES[wallSet].depthFt/2-0.3)*FT;
        LV._hlTv={ x:()=>g.x()-fx*back, y:()=>g.y()-fy*back, rotation:()=>rot, getAttr:k=>k==='hft'?seat/0.9:undefined };
        used.push(tw.side);
      }
      else if(tw){
        const [a,b]=longestClearOnSide(LV, tw.side), mid=(a+b)/2, tv=pick('tvBase');
        const list=(b-a)>=2*wpx(tv)+0.5*FT ? [tv,tv] : [tv];
        const placed=centred(LV, tw.side, list, mid); LV._hlTvUnits=placed;
        if(counterOf(placed[0])==='board') topOver(LV, tw.side, placed, 'hlTvTop');
        const panel=HL_TV_PANEL_LAY(LV, tw.side, mid, sum(list)/MMPX, 0);   // every budget, as wide as the units at most (21 Oct 2026)
        const shelf=pick('shelfOpen'), half=sum(list)/2;
        if(!panel && shelf && (b-a)>=sum(list)+2*wpx(shelf)){ placeModAt(shelf, LV, tw.side, mid-half-wpx(shelf)/2); placeModAt(shelf, LV, tw.side, mid+half+wpx(shelf)/2); }
        // the styling pass sets the TV on "the TV cabinet": at the back of the pair's top, soundbar on the unit
        const rot=placed[0].rotation(), r=rot*Math.PI/180, fx=-Math.sin(r), fy=Math.cos(r), back=(MODULES[tv].depthFt/2-0.3)*FT;
        const cx=placed.reduce((s,g)=>s+g.x(),0)/placed.length-fx*back, cy=placed.reduce((s,g)=>s+g.y(),0)/placed.length-fy*back;
        LV._hlTv={ x:()=>cx, y:()=>cy, rotation:()=>rot, getAttr:k=>k==='hft'?(MODULES[tv].heightFt+(counterOf(placed[0])==='board' ? MODULES.hlTvTop.heightFt : 0))/0.9:undefined };
        used.push(tw.side);
      }
      const cw=bestClearWall(LV,3,['T','B','L'].filter(s=>!used.includes(s)));
      // a crockery unit where most homes at this budget have one, or the brief asks
      if(cw && (realHas('Crockery unit') || /crockery/.test(plan.brief||''))){ single(LV, cw.side, pick('crockery')); used.push(cw.side); }
      // the east wall takes the glass display (bigger budgets) at the corner nearest the foyer, or else the puja unit
      const [r0,r1]=longestClearOnSide(LV,'R'), vest=neighborsAll(LV).filter(n=>n.rtype==='vestibule')[0], toFoyer=(vest&&vest.side)==='T';
      // one tall glass unit in a living room: the display only where it has no crockery unit (PD, 8 Nov 2026: "two of these
      // glass wardrobes unnecessarily kept, which just block space"; js/space_rules.js livingStorage)
      const d=pick('display'), pj=pick('puja'), GT=window.HL_GLASS_TALL || /^(crockery|crockeryTall1|display)$/;
      const glass=layer.find('.modular').some(g=>roomOf(g)===LV && GT.test(((MODULES[g.getAttr('modType')]||{}).hl||{}).role||''));
      if(plan.premium && d && !glass && r1-r0>=wpx(d)){ placeModAt(d, LV, 'R', toFoyer ? r0+wpx(d)/2 : r1-wpx(d)/2); used.push('R'); }
      if(plan.puja && pj){
        if(!used.includes('R') && r1-r0>=wpx(pj)) placeModAt(pj, LV, 'R', toFoyer ? r0+wpx(pj)/2 : r1-wpx(pj)/2);
        else { const pw=bestClearWall(LV,3,['T','B','L','R'].filter(s=>!used.includes(s))); if(pw) single(LV, pw.side, pj); }
      }
    }
    // the common basin vanities SKU Creator V2 holds, by code (offered by hand until now, so in no role list): each washroom
    // of a home takes the next style, the first by the brief (15 Nov 2026)
    const unitByCode=c=>Object.keys(MODULES).find(k=>{ const h=MODULES[k].hl; return h && h.code===c && !h.closed && h.basin; });
    const VANITY_STYLES=[['shutters', 'VSSB2S-V1', 'VSSB1S-V1'], ['drawers', 'VSSWB2WDR', 'VSSB1S-V1'], ['drawer and open shelf', 'VSSWB1WDR1TO', 'VSSB1S-V1']]
      .map(([name, b, sm])=>({ name, big:unitByCode(b), small:unitByCode(sm) })).filter(x=>x.big);
    let vanityN=0;
    const vanityStyle=r=>{ if(!VANITY_STYLES.length) return {};
      const c=(typeof currentCustomer!=='undefined' && currentCustomer) || {}, sg=c.signals||{}, words=[...(sg.mustHaves||[]), ...(sg.stylePrefs||[]), ...((c.brief||{}).Lifestyle||[])].join(' ').toLowerCase();
      const first=(plan.premium || /storage|drawer|organi[sz]e/.test(words)) ? 1 : 0, st=VANITY_STYLES[(first+vanityN++)%VANITY_STYLES.length];
      return st; };
    // a washroom's vanity by its door (PD, 21 Oct 2026): a door near one end of its wall (opening from the side) has the
    // basin and vanity in front of it, on the wall it faces, in line with the door; a door in the middle of its wall has
    // the vanity to one side, at the end of the wall it faces (in the corner). Else, or where that wall can't take it, the
    // longest clear wall, as before. The mirror over the vanity
    layer.find('.room').forEach(r=>{ const t=r.getAttr('rtype'); if(t!=='toilet'&&t!=='stoilet') return;
      const id=pick('vanity'); if(!id) return;
      const door=(r.openings||[]).find(o=>o.getAttr('openType')==='door' && !o.getAttr('slide'));
      let v=null, vs=null;
      // a vanity's counter stands under a window whose sill is above it (the plans' washroom windows: 3 ft); its mirror
      // only where it clears the window
      const top=(MODULES[id].mountFt||0)+(MODULES[id].heightFt||0)+0.1, wins=s=>(r.openings||[]).filter(o=>o.getAttr('side')===s && o.getAttr('openType')==='window');
      const under=s=>{ const ws=wins(s); return ws.length && ws.every(o=>(o.getAttr('sill')||0)>=top) ? { ignoreWindows:true } : undefined; };
      // its WC, basin and shower area as the builder's sheet draws them (PD, 8 Nov 2026: "keep a placeholder WC and a shower
      // area so that we are able to plan the washroom vanity accordingly. It should be as per the existing layout"):
      // the vanity where the sheet draws the basin; else by the door, as PD set out: a door at one end of its wall has the
      // basin in front of it, a door in the middle has the WC in front and the basin on a side wall, the one with the longer
      // counter; never over the WC or in the shower area. A washroom with none traced is laid by the door as before
      const fx=washroomFixtures(r), w=wpx(id), name=r.getAttr('roomLabel')||'Washroom';
      if(fx.length){
        // a vanity made to the stretch it stands in, up to wantMm: the two-door one from 600 mm, else the one-door one from
        // 300 (SKU Creator's VSSB2S and VSB1S, made to measure in 5 mm steps); at: px along wall s it is centred near
        const sizes=x=>((MODULES[x]||{}).sizes||{}).w||null, depth=toPx(MODULES[id].depthFt*304.8);
        // the washroom's own vanity of the common ones, each with its basin (PD, 15 Nov 2026: "see if you can get some more
        // common options for the washbasin washrooms"): two shutters, two drawers, or a drawer over an open shelf, made to
        // the counter; a home's washrooms each a different one (drawers first in a premium home or one asking for storage);
        // under 600 mm a one-shutter one with its basin (the base it took before has no basin)
        const st=vanityStyle(r), big=st.big || id, one=st.small || pick('vanityBase');
        const place=(s, at, wantMm, tight, leastMm)=>{
          const sp=washroomSpans(r, s, fx, depth, tight), dist=([a,b])=>at==null ? -(b-a) : (at>=a && at<=b ? 0 : Math.min(Math.abs(at-a), Math.abs(at-b)));
          for(const [a,b] of sp.slice().sort((p,q)=>dist(p)-dist(q))){
            const len=toMm(b-a), want=Math.min(wantMm||toMm(w), len), uid=want>=600-0.5 ? big : one, z=sizes(uid); if(leastMm && want<leastMm-0.5) continue;
            if(!uid || !MODULES[uid] || (z ? want<z.min-0.5 : want<toMm(wpx(uid))-0.5)) continue;
            const mm=z ? Math.max(z.min, Math.min(z.max, Math.floor(want/(z.step||5))*(z.step||5))) : toMm(wpx(uid)), wp=toPx(mm);
            const c=Math.max(a+wp/2, Math.min(b-wp/2, at==null ? (a+b)/2 : at)), g=placeModAt(uid, r, s, c); if(!g) continue;
            if(z && Math.abs(mm-toMm(wpx(uid)))>0.5){ g.setAttr('wft', wp/FT); g.offsetX(wp/2); if(window.HL_MARK) HL_MARK(g); redrawModule(g); repriceModule(g); }
            return g; }
          return null; };
        const basin=fx.find(f=>f.kind==='basin');
        if(basin){ const s=basin.wall || nearestWall(r, basin), along=Hs(s) ? [basin.x0, basin.x1] : [basin.y0, basin.y1];
          // where the builder draws it, as long as its counter: beside the WC as drawn (no gap kept where the sheet keeps none)
          v=place(s, (along[0]+along[1])/2, toMm(along[1]-along[0]), true); if(v){ vs=s; kNote(`${name}: the vanity where the builder's plan draws the basin, made to its counter, clear of the WC and the shower.`); } }
        // no basin drawn: the wall its tap lines run on, with the WC (and the shower), where it takes a vanity of 600 mm or
        // more, nearest the door (PD, 9 Nov 2026: "the tap lines are typically on one wall of a washroom only")
        const wet=!v && wetWall(r, fx);
        if(wet){ const ds=door && door.getAttr('side'), at=!door ? null : (wet===ds || wet===oppSide(ds)) ? door.getAttr('off') : (ds==='T'||ds==='L' ? 0 : sideLen(r, wet));
          v=place(wet, at, null, false, 600); if(v){ vs=wet; kNote(`${name}: the vanity on the wall the tap lines run on, with the WC${fx.some(f=>f.kind==='shower') ? ' and the shower' : ''}, nearest the door.`); } }
        if(!v && door){ const ds=door.getAttr('side'), L=sideLen(r, ds), off=door.getAttr('off'), fs=oppSide(ds), fromSide=off<L/3 || off>2*L/3;
          const sides=Hs(ds) ? ['L','R'] : ['T','B'], near=off<L/2 ? sides[0] : sides[1];   // the side wall at the door's end
          const byDoor=s=>ds==='T'||ds==='L' ? 0 : sideLen(r, s);                             // a side wall's end at the door's wall
          if(fromSide){ v=place(fs, off); if(v){ vs=fs; kNote(`${name}: the vanity in front of the door, on the wall it faces, clear of the WC and the shower.`); }
            else { v=place(near, byDoor(near)); if(v){ vs=near; kNote(`${name}: the vanity beside the door, on the side wall by it.`); } } }
          else { const longest=s=>Math.max(0, ...washroomSpans(r, s, fx, depth).map(([a,b])=>b-a)), s=sides.slice().sort((p,q)=>longest(q)-longest(p))[0];
            v=place(s, byDoor(s)); if(v){ vs=s; kNote(`${name}: the door in the middle of its wall, the WC in front of it: the vanity on the side wall with the longer counter, by the door.`); } } }
        if(!v){ const s=['T','B','L','R'].map(s=>({ s, len:Math.max(0, ...washroomSpans(r, s, fx, depth).map(([a,b])=>b-a)) })).sort((p,q)=>q.len-p.len)[0];
          v=s && place(s.s, null); if(v){ vs=s.s; kNote(`${name}: the vanity on the longest wall clear of the WC, the shower and the door.`); }
          else { kNote(`${name}: no wall clear of the WC, the shower and the door takes a vanity; one is a choice to add by hand.`); wcCupboard(r, fx, name); return; } } }
      const fb=v ? id : ((fx.length ? null : vanityStyle(r).big) || id);   // a washroom with no fixtures traced: its style too
      if(!v && door){ const ds=door.getAttr('side'), L=sideLen(r, ds), off=door.getAttr('off'), fs=oppSide(ds), [a,b]=longestClearOnSide(r, fs, under(fs));
        if(b-a>=w){ const fromSide=off<L/3 || off>2*L/3;
          const at=fromSide ? Math.max(a+w/2, Math.min(b-w/2, off)) : (off<L/2 ? b-w/2 : a+w/2);   // in line with the door, else the far end from it
          v=placeModAt(fb, r, fs, at); vs=fs;
          kNote(`${name}: the vanity ${fromSide ? 'in front of the door, on the wall it faces' : 'to one side, at the end of the wall the door faces'}.`); } }
      if(!v){ const bw=bestClearWall(r,2); if(!bw) return; v=single(r, bw.side, fb); vs=bw.side; }
      // the washroom's style made as wide as the standard one (800 mm), as the made-to-measure ones are (15 Nov 2026)
      if(v && fb!==id){ const z=((MODULES[fb]||{}).sizes||{}).w, mm=z ? Math.max(z.min, Math.min(z.max, Math.round(toMm(w)/(z.step||5))*(z.step||5))) : 0;
        if(mm && Math.abs(mm-toMm(wpx(fb)))>0.5){ v.setAttr('wft', toPx(mm)/FT); v.offsetX(toPx(mm)/2); if(window.HL_MARK) HL_MARK(v); redrawModule(v); repriceModule(v); } }
      if(v){ if(counterOf(v)==='vanity') topOver(r, vs, [v], 'hlVanityTop');
        const mid=pick('vanityMirror'), at=Hs(vs) ? v.x()-r.x() : v.y()-r.y();
        const m0=MODULES[mid]||{}, lo=m0.mountFt||0, hi=lo+(m0.heightFt||0), hw=wpx(mid)/2;
        const win=mid && wins(vs).find(o=>Math.abs(o.getAttr('off')-at)<o.getAttr('wpx')/2+hw && (o.getAttr('sill')||0)<hi && (o.getAttr('head')||7)>lo);
        // as wide as the vanity at the most (a one-door vanity in a corner had a 600 mm mirror over it, past the corner)
        if(mid && !win){ const g=placeModAt(mid, r, vs, at), z=(MODULES[mid].sizes||{}).w, vw=(v.getAttr('wft')||MODULES[v.getAttr('modType')].wFt)*FT;
          if(g && z && vw<wpx(mid)-0.5){ const mm=Math.max(z.min, Math.floor(toMm(vw)/(z.step||5))*(z.step||5)); g.setAttr('wft', toPx(mm)/FT); g.offsetX(toPx(mm)/2); if(window.HL_MARK) HL_MARK(g); redrawModule(g); repriceModule(g); } }
        else if(win) kNote(`${r.getAttr('roomLabel')||'Washroom'}: the vanity stands under the window, so no mirror over it; a mirror beside the window is a choice to add by hand.`); }
      if(fx.length) wcCupboard(r, fx, name); });
    // a study table where the plan has room: the second (or third) bedroom's free wall. When the brief asks for one (a
    // desk, a study, work from home) and that room has no wall for it, the other bedrooms are tried, the master last
    // (21 Oct 2026: a brief's "a proper work desk" got none)
    // each free wall, the longest first, clear of the units beside it (singleClear)
    // never in a small bedroom (PD, 21 Oct 2026: "A study table should only be in rooms above a certain size. Otherwise, no";
    // small is js/space_rules.js SMALL.bedroom: under 120 sq ft, or under 10.5 ft wide)
    const studyIn=r=>{ if(!r || (window.SpaceRules && SpaceRules.small && SpaceRules.small.bedroom(r))) return false; const p=planBedroom(r), free=['T','B','R','L'].filter(s=>s!==p.bedSide&&s!==p.wardrobeSide), id=pick('study');
      const len=s=>{ const [a,b]=longestClearOnSide(r, s); return b-a; };
      return free.filter(s=>len(s)>=4*FT).sort((x,y)=>len(y)-len(x)).some(s=>!!singleClear(r, s, id)); };
    // (where most homes at this budget have a study unit, or the brief asks)
    const SB=B3||B2; if((realHas('Study unit') || plan.study) && !studyIn(SB) && plan.study && ![B2, M].filter(r=>r && r!==SB).some(studyIn) && window.SpaceRules && SpaceRules.note)
      SpaceRules.note('The brief asks for a desk: no bedroom is big enough for a study table (120 sq ft and 10.5 ft wide), or has a free wall for one. Add one by hand (Furniture), or ask the design chat where it can go.');
    const VB=roomByLabel('Vestibule') || layer.find('.room').find(r=>r.getAttr('rtype')==='vestibule');   // the foyer, whatever the plan calls it
    if(VB && (realHas('Foyer unit') || /shoe|foyer/.test(plan.brief||''))){ const w=bestClearWall(VB,3); if(w) single(VB, w.side, pick('shoeRack')); }
    try{ loftClosures(); }catch(e){ console.warn('loft closures', e); }
  };

  /* ---- loft closures (Frame and Shutter Loft CID V3). A frame-and-shutter loft is a frame and shutters only, so
     once every loft is laid: each open end of a run of lofts (not at a wall, not met by another loft) takes a loft
     side panel up to the ceiling, and a loft with no unit under it (over the chimney) sits on a loft base with its
     visible panel under it; a base from 1800 to 2300 wide carries a vertical at the door joint, wider ones are split. */
  const loftClosureNotes=[];
  // onlyRoom: one room's lofts (a sliding wardrobe's, laid after the reveal's closures: js/space_rules.js toSliding)
  function loftClosures(onlyRoom){
    loftClosureNotes.length=0;
    if(!window.HL_CLOSURE || !(HL_ROLE.loftSideL||HL_ROLE.loftSideR||HL_ROLE.loftBaseK)) return;
    const MM=FT/304.8, tol=40*MM, SIDE={0:'T',180:'B',270:'L',90:'R'};
    const defOf=g=>MODULES[g.getAttr('modType')];
    const isLoft=g=>{ const d=defOf(g); return !!(d && d.toWidth && d.hl && /^loft|Loft$/.test(d.hl.role||'') && !d.closureOf); };
    const all=layer.find('.modular'), lofts=all.filter(g=>isLoft(g) && (!onlyRoom || roomOf(g)===onlyRoom));
    const info=lofts.map(g=>{ const d=defOf(g), room=roomOf(g), side=SIDE[((Math.round(g.rotation())%360)+360)%360], w=g.getAttr('wft')*FT;
      const at=Hs(side) ? g.x()-room.x() : g.y()-room.y(); return { g, d, room, side, a:at-w/2, b:at+w/2, y0:d.mountFt||0, y1:(d.mountFt||0)+d.heightFt, rect:g.getClientRect({ relativeTo:layer }) }; })
      .filter(x=>x.room && x.side);
    const vOverlap=(p,q)=>Math.min(p.y1,q.y1)-Math.max(p.y0,q.y0)>0.15;
    const touch=(r,q)=>r.x<=q.x+q.width+tol && q.x<=r.x+r.width+tol && r.y<=q.y+q.height+tol && q.y<=r.y+r.height+tol;
    // each closure in its loft's finish and grade, as a wardrobe's filler is in its shutters' (PD, 28 Oct 2026: "If we're able
    // to use the same filler colour in the wardrobe, why is the filler colour in the loft off?"): laid after the styles
    // painted (js/rules_complete.js HL_LOFT_ALIGN lays a wardrobe run's lofts again), a side panel came in the home's
    // plain finish and a top filler in its SKU's own look
    const like=(g, x)=>{ if(!g || !x) return g; g.setAttrs({ finish:x.g.getAttr('finish'), grade:x.g.getAttr('grade') }); redrawModule(g); repriceModule(g); return g; };
    const under=(items, c)=>items.find(x=>c>=x.a-tol && c<=x.b+tol) || items[0];      // the loft a closure's middle is over
    let sides=0, bases=0, tops=0;
    // runs: lofts on one wall of one room that meet end to end at about the same height
    const runs=[];
    info.slice().sort((p,q)=>p.a-q.a).forEach(x=>{ const r=runs.find(r=>r.room===x.room && r.side===x.side && Math.abs(x.a-r.b)<=tol && vOverlap(r.items[r.items.length-1], x));
      if(r){ r.items.push(x); r.b=x.b; } else runs.push({ room:x.room, side:x.side, a:x.a, b:x.b, items:[x] }); });
    const usedFills=[];
    // the deeper run first: a filler between a tall unit's loft and the wall units' takes the deeper loft's panel, which
    // closes the side that shows (PD, 6 Dec 2026: the loft alignment)
    const deepest=r=>Math.max(...r.items.map(x=>x.d.depthFt||0));
    runs.slice().sort((p,q)=>deepest(q)-deepest(p)).forEach(run=>{
      const L=sideLen(run.room, run.side), dir=(run.side==='T'||run.side==='R') ? 1 : -1, panels=[];      // where its side panels stand
      [['a', run.items[0]], ['b', run.items[run.items.length-1]]].forEach(([end, x])=>{
        const at=run[end];
        if(end==='a' ? at<=WALL_HALF+tol : at>=L-WALL_HALF-tol) return;                       // against a side wall
        // the end face, in plan, and whether another loft (another run, or round the corner) meets it
        const r=x.rect, face = Hs(run.side) ? { x:run.room.x()+at-1, y:r.y, width:2, height:r.height } : { x:r.x, y:run.room.y()+at-1, width:r.width, height:2 };
        if(info.some(o=>!run.items.includes(o) && vOverlap(o, x) && touch(face, o.rect))) return;
        const left = (end==='a') === (dir>0), id=HL_CLOSURE_AT(left ? 'loftSideL' : 'loftSideR', x.g);
        if(!id) return;
        // inside the run, flush with its end; a run that stops short of a wall over the filler below (the wardrobe's
        // or wall units' 50 mm) takes it flush with the wall, so the loft closes wall to wall as the units under it do
        const half=MODULES[id].wFt*FT/2, gap = end==='a' ? at-WALL_HALF : L-WALL_HALF-at, toWall = gap<=2*half-18*MM;
        // over a filler as wide as the panel beyond the loft's end (a wardrobe run's ends, rules_complete.js HL_LOFT_ALIGN):
        // the panel outside the loft, over the filler, end to end with the units under it (PD, 21 Oct 2026)
        // (a wardrobe's, on the floor; a kitchen's wall filler, its top at the loft's underside: js/rules_complete.js
        // kitchenLofts, case 13)
        const fills=all.filter(u=>{ const d=defOf(u); return d && d.hl && roomOf(u)===run.room && SIDE[((Math.round(u.rotation())%360)+360)%360]===run.side && /Filler$/.test(d.hl.role||'')
          && ((d.mountFt||0)<1 || Math.abs((d.mountFt||0)+(u.getAttr('hft')||d.heightFt)-x.y0)<=60/304.8); })
          .map(u=>{ const w=(u.getAttr('wft')||defOf(u).wFt)*FT, c0=Hs(run.side) ? u.x()-run.room.x() : u.y()-run.room.y(); return [c0-w/2, c0+w/2]; });
        // about the panel's width, or up to a step over it where the wardrobe beside it comes in 50 mm steps (28 Oct 2026):
        // the panel is then made to the filler, both cut to the site, so the loft keeps its own size and is not cut short
        // a filler against the wall narrower than the panel, down to the CID's 50 mm, where the wardrobe beside it couldn't
        // step down for it (a 4DSF slider is made at 1600 or 2400 only; rules_complete.js HL_LOFT_ALIGN tries first): the
        // panel made to the filler too, so it stays outside the loft and every loft joint is over a joint below (PD, 6 Dec
        // 2026: "Fix the Dress wardrobe loft joints too"; the panel stood inside the end loft, its joint over the slider)
        // and at an open end, over the 50 mm filler that closes a wardrobe's open side (js/wardrobe_extend.js closeFloor, PD 13
        // Dec 2026: "a loft filler over a wall filler to make it look more uniform"), the panel made to it (15 Dec 2026)
        const atWallF=([p,q])=>end==='a' ? p<=WALL_HALF+tol : q>=L-WALL_HALF-tol;
        const fill=fills.find(([p,q])=>(q-p>=2*half-25*MM || q-p>=50*MM-2*MM) && q-p<=2*half+60*MM && (end==='a' ? Math.abs(q-at)<=tol : Math.abs(p-at)<=tol));
        // a filler between two loft runs (a kitchen's, beside the chimney's) takes one panel, which closes both
        if(fill && usedFills.some(([p,q,r,s])=>r===run.room && s===run.side && Math.abs(p-fill[0])<1 && Math.abs(q-fill[1])<1)) return; if(fill) usedFills.push([fill[0], fill[1], run.room, run.side]);
        // a kitchen's open end with no filler under it (beside the open chimney, or a run ending in open wall): the panel past
        // the box's end where the wall is clear at the loft's height, so the loft keeps the box's width, its joints over the
        // box's (PD, 6 Dec 2026: "The loft is fixed size which should not be the case"; fillers 50 mm at most, so no
        // panel-wide filler is laid under it any more, and the chimney stands open: "the chimney should be left completely open")
        const kOut=!fill && !toWall && run.room.getAttr('rtype')==='kitchen' && (()=>{ const p0=end==='a' ? at-2*half : at, p1=end==='a' ? at : at+2*half;
          if(p0<WALL_HALF-1 || p1>L-WALL_HALF+1) return false;
          return !all.some(u=>{ const d=defOf(u); if(!d || u===x.g || roomOf(u)!==run.room || SIDE[((Math.round(u.rotation())%360)+360)%360]!==run.side) return false;
            const y0=d.mountFt||0, y1=y0+(u.getAttr('hft')||d.heightFt||0); if(Math.min(y1, x.y1)-Math.max(y0, x.y0)<=0.05) return false;
            const w=(u.getAttr('wft')||d.wFt)*FT, cu=Hs(run.side) ? u.x()-run.room.x() : u.y()-run.room.y(); return Math.min(cu+w/2, p1)-Math.max(cu-w/2, p0)>1*MM; }); })();
        // a loft over the tall units (as deep as they are) ends where they end, its own side closing it, as theirs does
        // below (PD, 12 Dec 2026: "It has to start and end where the tall unit ends ... why does it need this thick a filler")
        if(kOut && (x.d.depthFt||0)*304.8>=450) return;
        const c = fill ? (fill[0]+fill[1])/2 : toWall ? (end==='a' ? WALL_HALF+half : L-WALL_HALF-half) : kOut ? (end==='a' ? at-half : at+half) : end==='a' ? at+half : at-half;
        const pg=placeModAt(id, run.room, run.side, c), ph=fill ? (fill[1]-fill[0])/2 : half;
        if(pg && fill && Math.abs(ph-half)>0.5*MM){ pg.setAttr('wft', 2*ph/FT); pg.offsetX(ph); redrawModule(pg); repriceModule(pg); }
        like(pg, x); panels.push([c-ph, c+ph]); sides++;
      });
      // inside a run, where a deeper loft meets a shallower one (a tall unit's loft beside the wall units'), the deeper
      // one's side shows past the other: it takes a side panel at that joint too
      run.items.forEach((x, i)=>{ const y=run.items[i+1]; if(!y) return;
        const dx=x.d.depthFt, dy=y.d.depthFt; if(Math.abs(dx-dy)<50/304.8) return;
        const deep = dx>dy ? x : y, atEnd = deep===x ? 'b' : 'a', at = deep===x ? x.b : y.a;
        const left = (atEnd==='a') === (dir>0), id=HL_CLOSURE_AT(left ? 'loftSideL' : 'loftSideR', deep.g);
        if(!id) return; const half=MODULES[id].wFt*FT/2, c = atEnd==='a' ? at+half : at-half;
        like(placeModAt(id, run.room, run.side, c), deep); panels.push([c-half, c+half]); sides++; });
      // the filler space over the shutters, up to the ceiling: a loft top filler over each stretch of lofts with one
      // shutter line (the same frame top and depth), between its side panels, in pieces of up to 2300 (LTF's longest)
      const stretches=[];
      run.items.forEach(x=>{ const id=HL_CLOSURE_AT('loftTopFiller', x.g); if(!id) return;
        const s=stretches[stretches.length-1], d=MODULES[id], p=s && MODULES[s.id];
        if(p && Math.abs(x.a-s.b)<=tol && Math.abs(p.mountFt-d.mountFt)<3/304.8 && Math.abs(p.depthFt-d.depthFt)<3/304.8){ s.b=x.b; s.items.push(x); }
        else stretches.push({ id, a:x.a, b:x.b, items:[x] }); });
      stretches.forEach(s=>{
        panels.forEach(([lo, hi])=>{ if(lo<=s.a+tol && hi>s.a) s.a=Math.max(s.a, hi); if(hi>=s.b-tol && lo<s.b) s.b=Math.min(s.b, lo); });
        const wMm=(s.b-s.a)/MM; if(wMm<100) return;
        // its joints on the lofts' joints (HomeLane's design check: a loft top filler's width matches the lofts under it;
        // 5 Nov 2026: on the 1 BHK 640 five 450 to 525 mm lofts took two equal 1216 mm pieces, joined over a loft's middle):
        // each piece as far as the last loft joint within 2300, a single loft longer than that cut in equal pieces
        const max=2300*MM, joints=s.items.slice(0, -1).map(x=>x.b).filter(j=>j>s.a+tol && j<s.b-tol), cuts=[s.a];
        while(s.b-cuts[cuts.length-1]>max+tol){ const a=cuts[cuts.length-1], j=joints.filter(x=>x>a+tol && x<=a+max+tol).pop();
          cuts.push(j!=null ? j : a+(s.b-a)/Math.ceil((s.b-a)/max)); }
        cuts.push(s.b);
        cuts.slice(1).forEach((b, i)=>{ const a=cuts[i], c=(a+b)/2, g=placeModAt(s.id, run.room, run.side, c); g.setAttr('wft', (b-a)/FT); g.offsetX((b-a)/2); like(g, under(s.items, c)); tops++; }); });
      // a loft with nothing under it: the units of this room whose top meets its underside, under most of it
      const units=all.filter(g=>{ const d=defOf(g); return d && (d.hl || d.d2==='chimney') && !isLoft(g) && !d.closureOf && roomOf(g)===run.room; })   // (a chimney's hood holds the loft made down to it)
        .map(g=>({ g, d:defOf(g), rect:g.getClientRect({ relativeTo:layer }) }));
      // (its top as made: a wardrobe made 2100 under a loft at 2100 has a unit under it, 22 Nov 2026)
      const bare=run.items.filter(x=>!units.some(u=>{ const top=(u.d.mountFt||0)+(u.g.getAttr('hft')||u.d.heightFt);
        const ox=Math.min(u.rect.x+u.rect.width, x.rect.x+x.rect.width)-Math.max(u.rect.x, x.rect.x), oy=Math.min(u.rect.y+u.rect.height, x.rect.y+x.rect.height)-Math.max(u.rect.y, x.rect.y);
        return Math.abs(top-x.y0)<=60/304.8 && ox>0 && oy>0 && ox*oy>=0.5*x.rect.width*x.rect.height; }));
      // contiguous bare lofts share a base; up to 1800 a plain one, to 2300 one with a vertical, wider in pieces of up to 1800
      const groups=[]; bare.forEach(x=>{ const g=groups[groups.length-1]; if(g && Math.abs(x.a-g.b)<=tol) { g.b=x.b; g.items.push(x); } else groups.push({ a:x.a, b:x.b, items:[x] }); });
      groups.forEach(gr=>{ const wMm=(gr.b-gr.a)/MM, n = wMm<=1800 ? 1 : wMm<=2300 ? 1 : Math.ceil(wMm/1800), step=(gr.b-gr.a)/n;
        for(let i=0;i<n;i++){ const role = n===1 && wMm>1800 ? 'loftBaseKV' : 'loftBaseK', id=HL_CLOSURE_AT(role, gr.items[0].g) || HL_CLOSURE_AT('loftBaseK', gr.items[0].g);
          if(!id) continue;
          const c=gr.a+i*step+step/2, g=placeModAt(id, run.room, run.side, c); g.setAttr('wft', step/FT); g.offsetX(step/2); like(g, under(gr.items, c)); bases++; } });
    });
    HL_LOFT_TRIM(onlyRoom);                                                             // each loft made short of its side panel
    if(sides) loftClosureNotes.push(`Lofts: ${sides} loft side panel${sides>1?'s':''} close the open ends of the loft runs, up to the ceiling (Loft CID).`);
    if(bases) loftClosureNotes.push(`Lofts: ${bases} loft base${bases>1?'s':''} under the lofts with no unit below (Loft CID).`);
    if(tops) loftClosureNotes.push(`Lofts: ${tops} loft top filler${tops>1?'s':''} close the space from the shutters to the ceiling (Loft CID: filler space).`);
    loftClosureNotes.forEach(t=>{ if(window.SpaceRules && SpaceRules.note) SpaceRules.note(t); });
  }

  /* What no rule lays (PD, 15 Oct 2026: "Just make sure the rules are clean and we don't have these random modules in
     the room"): a loft outside the kitchen with nothing under it (a loft stands on a wardrobe or a tall unit; only the
     kitchen's loft line runs over a hob or a gap, on a loft base), and a loft's panel (side panel, base, top filler)
     with no loft of its own beside it. 02's plan had learned a loft over Bedroom-3's door and a top filler with no loft
     in Bedroom-2. HL_ORPHANS(room?) lists them; HL_TIDY(room?) takes them out and says so. */
  window.HL_LOFT_CLOSURES = room => { try{ loftClosures(room); }catch(e){ console.warn('loft closures', e); } };
  /* A design saved before a loft's closures took its finish (28 Oct 2026) has side panels in the home's plain finish and
     top fillers in their SKU's own look under lofts in a style's shade. Opening it (not a locked one: js/homes.js), each
     closure in 'asis', or in a plain finish under a loft in a style or library shade, takes the finish of its loft (the
     nearest along the wall of the loft it is made to). A closure a designer painted (a style or a library shade) stays.
     HL_LOFT_MATCH(room?) returns how many it changed. */
  window.HL_LOFT_MATCH = function(onlyRoom){
    if(typeof layer==='undefined') return 0;
    const SIDE={0:'T',180:'B',270:'L',90:'R'}, sideOf=g=>SIDE[((Math.round(g.rotation())%360)+360)%360], all=layer.find('.modular');
    const at=(g, room, side)=>Hs(side) ? g.x()-room.x() : g.y()-room.y(), painted=f=>/^(ks|fl):/.test(f||'');
    let n=0;
    all.forEach(c=>{ const d=MODULES[c.getAttr('modType')]; if(!d || !d.closureOf) return; const room=roomOf(c), side=sideOf(c); if(!room || !side || (onlyRoom && room!==onlyRoom)) return;
      const f=c.getAttr('finish'); if(painted(f)) return;
      const L=all.filter(g=>g.getAttr('modType')===d.closureOf && roomOf(g)===room && sideOf(g)===side).sort((p,q)=>Math.abs(at(p, room, side)-at(c, room, side))-Math.abs(at(q, room, side)-at(c, room, side)))[0];
      const lf=L && L.getAttr('finish'); if(!lf || lf===f || (f!=='asis' && !painted(lf))) return;
      c.setAttrs({ finish:lf, grade:L.getAttr('grade') }); redrawModule(c); repriceModule(c); n++; });
    return n;
  };
  window.HL_ORPHANS = function(onlyRoom){
    const MM=FT/304.8, defOf=g=>MODULES[g.getAttr('modType')], all=layer.find('.modular');
    const isLoft=g=>{ const d=defOf(g); return !!(d && d.toWidth && d.hl && /^loft|Loft$/.test(d.hl.role||'') && !d.closureOf); };
    const inKitchen=g=>{ const r=roomOf(g); return !!(r && r.getAttr('rtype')==='kitchen'); };
    const out=[];
    all.forEach(g=>{ const room=roomOf(g); if(!room || (onlyRoom && room!==onlyRoom)) return; const d=defOf(g); if(!d) return;
      const rect=g.getClientRect({ relativeTo:layer });
      if(isLoft(g) && !inKitchen(g)){ const y0=d.mountFt||0;
        const under=all.some(o=>{ if(o===g || roomOf(o)!==room) return false; const e=defOf(o); if(!e || !e.hl || e.closureOf || isLoft(o)) return false;
          const top=(e.mountFt||0)+(o.getAttr('hft')||e.heightFt), r=o.getClientRect({ relativeTo:layer });
          const ox=Math.min(r.x+r.width, rect.x+rect.width)-Math.max(r.x, rect.x), oy=Math.min(r.y+r.height, rect.y+rect.height)-Math.max(r.y, rect.y);
          return Math.abs(top-y0)<=60/304.8 && ox>0 && oy>0 && ox*oy>=0.5*rect.width*rect.height; });
        if(!under) out.push({ g, why:'a loft with nothing under it' }); return; }
      // a loft's panel: one made for its loft (closureOf), or a plain catalogue side panel, base or top filler, which any
      // loft beside it will do for
      // (one made for its loft may stand over the line in the next room: the end of a nook's run against the wardrobe in the
      // room beyond, PD 13 Dec 2026)
      const panel=d.closureOf || (d.hl && /^loftSide|^loftBase|^loftTopFiller/.test(d.hl.role||''));
      if(panel){ const near=150*MM, mine=all.some(o=>o!==g && (roomOf(o)===room || d.closureOf) && (d.closureOf ? o.getAttr('modType')===d.closureOf : isLoft(o)) && (()=>{ const r=o.getClientRect({ relativeTo:layer });
          return r.x<=rect.x+rect.width+near && rect.x<=r.x+r.width+near && r.y<=rect.y+rect.height+near && rect.y<=r.y+r.height+near; })());
        if(!mine) out.push({ g, why:'a loft panel with no loft beside it' }); }
    });
    // a panel goes with the stray loft it closed
    out.filter(o=>o.why==='a loft with nothing under it').forEach(o=>{ const id=o.g.getAttr('modType'), r=o.g.getClientRect({ relativeTo:layer }), near=150*MM;
      all.forEach(c=>{ const d=defOf(c); if(!d || d.closureOf!==id || out.some(x=>x.g===c)) return; const q=c.getClientRect({ relativeTo:layer });
        if(q.x<=r.x+r.width+near && r.x<=q.x+q.width+near && q.y<=r.y+r.height+near && r.y<=q.y+q.height+near) out.push({ g:c, why:'the stray loft\'s panel' }); }); });
    return out;
  };
  window.HL_TIDY = function(onlyRoom){
    const o=HL_ORPHANS(onlyRoom); if(!o.length) return 0;
    const by={}; o.forEach(x=>{ const r=roomOf(x.g), k=(r && r.getAttr('roomLabel'))||'A room'; (by[k]=by[k]||[]).push(x); x.g.destroy(); });
    Object.keys(by).forEach(k=>{ const n=by[k].filter(x=>x.why==='a loft with nothing under it').length, p=by[k].length-n;
      if(window.SpaceRules && SpaceRules.note) SpaceRules.note(`${k}: took out ${[n ? `${n} loft${n>1?'s':''} with nothing under ${n>1?'them':'it'}` : '', p ? `${p} loft panel${p>1?'s':''} with no loft` : ''].filter(Boolean).join(' and ')} (a loft stands on a wardrobe or a tall unit).`); });
    layer.batchDraw(); return o.length;
  };

  /* A loft stops short of its side panel (Frame and Shutter Loft CID V3: the side visible panel is fixed on the frame
     and runs to the ceiling, and the loft's shutters stop short of it). The panel (LSP, 118 mm: the 18 mm panel and its
     100 mm frame) is laid inside the run's last 118 mm, and the loft was left made to the full run, so the two filled the
     same place: in 3D the loft's side and the panel showed through each other (PD, 16 Oct 2026: "showing inside and
     outside both"), and the quote priced the loft over the panel's width too. Each loft a side panel stands in is made
     short of it, to the panel's inner face. HL_LOFT_TRIM(room?) returns how many it made shorter. */
  window.HL_LOFT_TRIM = function(onlyRoom){
    const MM=FT/304.8, SIDE={0:'T',180:'B',270:'L',90:'R'}, defOf=g=>MODULES[g.getAttr('modType')], all=layer.find('.modular');
    const sideOf=g=>SIDE[((Math.round(g.rotation())%360)+360)%360], roleOf=g=>((defOf(g)||{}).hl||{}).role||'';
    const isLoft=g=>{ const d=defOf(g); return !!(d && d.toWidth && /^loft|Loft$/.test(roleOf(g)) && !d.closureOf); };
    // where it stands, from its own sizes (its outline on the canvas takes in the stroke, a little wider each side)
    const spanOf=g=>{ const d=defOf(g), H=/^[TB]$/.test(sideOf(g)), w=(g.getAttr('wft')||d.wFt)*FT, dp=(g.getAttr('dft')||d.depthFt)*FT, y0=d.mountFt||0;
      const c=H ? g.x() : g.y(), k=H ? g.y() : g.x(); return { H, lo:c-w/2, hi:c+w/2, a0:k-dp/2, a1:k+dp/2, y0, y1:y0+(g.getAttr('hft')||d.heightFt) }; };
    let cut=0;
    all.filter(p=>/^loftSide/.test(roleOf(p))).forEach(p=>{ const room=roomOf(p), s=sideOf(p); if(!room || !s || (onlyRoom && room!==onlyRoom)) return;
      const P=spanOf(p);
      all.filter(g=>isLoft(g) && roomOf(g)===room && sideOf(g)===s).forEach(g=>{ const L=spanOf(g);
        if(Math.min(L.hi, P.hi)-Math.max(L.lo, P.lo)<=MM || Math.min(L.a1, P.a1)-Math.max(L.a0, P.a0)<=0 || Math.min(L.y1, P.y1)-Math.max(L.y0, P.y0)<=0) return;
        const atHi=(P.lo+P.hi)/2>(L.lo+L.hi)/2;
        // made to the whole mm (as the factory makes it; a saved record keeps a hundredth of a mm, so the price holds)
        const span=Math.round(((atHi ? Math.min(L.hi, P.lo) : L.hi)-(atHi ? L.lo : Math.max(L.lo, P.hi)))/MM)*MM;
        const a=atHi ? L.lo : L.hi-span, b=a+span;
        if(b-a<150*MM) return;                                                          // a loft that narrow is not made: left as it is
        // the span it had before, so a pass that lays its closures again makes it whole first (js/rules_complete.js kitchenLofts)
        if(!g.getAttr('untrimmed')) g.setAttr('untrimmed', [L.lo, L.hi]);
        g.setAttr('wft', (b-a)/FT); g.offsetX((b-a)/2);
        const sh=(a+b)/2-(L.lo+L.hi)/2; if(L.H) g.x(g.x()+sh); else g.y(g.y()+sh);
        redrawModule(g); repriceModule(g); cut++; }); });
    if(cut) layer.batchDraw(); return cut;
  };

  const _findMod = window.findMod;
  window.findMod = function(room, type){
    return _findMod(room, type) || (type==='tvCabinet' && room && room._hlTv) || undefined;
  };

  // ---- after the loose furniture: HL bedsides instead of generic nightstands, then the styling props
  const front = g=>{ const r=g.rotation()*Math.PI/180; return {fx:-Math.sin(r), fy:Math.cos(r), ax:Math.cos(r), ay:Math.sin(r)}; };
  const topFt = g=>{ const d=MODULES[g.getAttr('modType')], c=d.hl && d.hl.counter_top;
    return (d.mountFt||0) + d.heightFt + (c==='vanity' ? MODULES.hlVanityTop.heightFt : c==='board' ? MODULES.hlTvTop.heightFt : 0); };
  // a prop at a module's top: `along` ft along the wall from its centre, `back` ft from its front edge toward the wall
  function propOn(g, id, along, back, mountFt){
    if(!g || !SKUS[id]) return null;
    const {fx,fy,ax,ay}=front(g), half=g.getAttr('dft')/2;
    const x=g.x()+(ax*along + fx*(half-back))*FT, y=g.y()+(ay*along + fy*(half-back))*FT;
    addSku(id, false); const p=layer.find('.sku').slice(-1)[0];
    p.rotation(g.rotation()); p.position({x, y}); p.setAttr('mountFt', mountFt!=null ? mountFt : topFt(g)); p.setAttr('prop', true);
    return p;
  }
  function swapBedsides(){
    const id=pick('bedside'); if(!id) return;
    layer.find('.sku').filter(n=>n.getAttr('skuId')==='nightstand').forEach(n=>{
      addModule(id); const g=layer.find('.modular').slice(-1)[0];
      // face the way the bed faces, back against the headboard wall, at the nightstand's place beside the bed
      const bed=layer.find('.sku').find(b=>isBedSku(b.getAttr('skuId')) && roomOf(b)===roomOf(n));
      if(bed){
        const {fx,fy,ax,ay}=front(bed), side=(n.x()-bed.x())*ax+(n.y()-bed.y())*ay, back=((bed.getAttr('dft')||6.5)/2 - g.getAttr('dft')/2)*FT;
        g.rotation(bed.rotation()); g.position({x:bed.x()+ax*side-fx*back, y:bed.y()+ay*side-fy*back});
      } else { g.rotation(n.rotation()); g.position({x:n.x(), y:n.y()}); }
      redrawModule(g); repriceModule(g);
      n.destroy();
    });
  }
  function placeProps(){
    const modsIn = (room, role)=> layer.find('.modular').filter(g=>{ const d=MODULES[g.getAttr('modType')]; return d.hl && d.hl.role===role && roomOf(g)===room; });
    const ct = MODULES.hlCounter.baseFt + MODULES.hlCounter.heightFt;
    // kitchen counters: kettle beside the hob, utensils on its other side, canisters at the far end, a board between; fruit + herbs by the sink
    runs.forEach(r=>{
      const i = r.hob ? r.units.indexOf(r.hob) : -1, u = k=>r.units[k]!==r.sink ? r.units[k] : null;   // nothing stands on the sink
      if(i>=0){
        propOn(u(i-1), 'prop_kettle', 0, 0.75, ct);
        propOn(u(i+1), 'prop_utensil_holder', -0.4, 0.55, ct);
        propOn(u(0), 'prop_canisters', 0, 0.55, ct);
        propOn(u(i+2), 'prop_chopping_board', 0, 1.1, ct);
      }
      // by the sink, never on it (its bowl and drainer take its top): fruit on one neighbour, herbs at the back of the other
      if(r.sink){ const j=r.units.indexOf(r.sink), nb=r.units[j===0?1:j-1], nb2=r.units[j===0?2:j+1];
        propOn(nb, 'prop_fruit_bowl', 0, 0.9, ct); if(r.window && nb2 && nb2!==r.hob) propOn(nb2, 'prop_herb_pot', 0, 0.4, ct); }
    });
    // living: books + vase on the TV unit, a tray on the coffee table, a vase on the dining table
    const LV=roomByLabel('Living cum dining');
    if(LV && LV._hlTvPreset && LV._hlTvPreset.getLayer()){   // a preset placed this design (not one cleared since)
      const g=LV._hlTvPreset, w=MODULES[g.getAttr('modType')].wFt, s=LV._hlTvSeat;
      propOn(g, 'prop_vase_tall', -w*0.4, 0.6, s); propOn(g, 'prop_books', w*0.38, 0.6, s); propOn(g, 'prop_vase_round', w*0.45, 0.6, s);
    }
    else if(LV && LV._hlTvUnits && LV._hlTvUnits.length){
      const u=LV._hlTvUnits, l=u[0], rt=u[u.length-1], w=MODULES[l.getAttr('modType')].wFt;
      propOn(l, 'prop_vase_tall', -w*0.3, 0.6); propOn(rt, 'prop_books', w*0.25, 0.6); propOn(rt, 'prop_vase_round', w*0.05, 0.6);
    }
    const onSku = (skuId, prop, room)=> layer.find('.sku').filter(n=>n.getAttr('skuId')===skuId && (!room || roomOf(n)===room)).forEach(n=>{
      if(!SKUS[prop]) return; addSku(prop, false); const p=layer.find('.sku').slice(-1)[0];
      p.position({x:n.x(), y:n.y()}); p.rotation(n.rotation()); p.setAttr('mountFt', (n.getAttr('mountFt')||0) + (SKUS[skuId].h||0)); p.setAttr('prop', true); });
    onSku('coffeeRound', 'prop_tray_candles', LV); onSku('w_dining', 'prop_vase_tall', LV);
    // bedrooms: a lamp on each bedside (books on one), framed art over the bed
    layer.find('.room').forEach(room=>{
      modsIn(room, 'bedside').forEach((g,i)=>{ propOn(g, 'prop_table_lamp', 0, 0.55); if(i===0) propOn(g, 'prop_books', 0, 0.25, topFt(g)); });
      layer.find('.sku').filter(n=>isBedSku(n.getAttr('skuId')) && roomOf(n)===room).forEach(bed=>{
        if(!SKUS.prop_wall_art) return; const {fx,fy}=front(bed), half=(bed.getAttr('dft')||6.5)/2;
        addSku('prop_wall_art', false); const p=layer.find('.sku').slice(-1)[0];
        p.rotation(bed.rotation()); p.position({x:bed.x()-fx*(half-0.1)*FT, y:bed.y()-fy*(half-0.1)*FT});
        p.setAttr('mountFt', Math.max(4.3, ((SKUS[bed.getAttr('skuId')]||SKUS.w_bed).h||3)+0.4)); p.setAttr('prop', true);
      });
      modsIn(room, 'study').forEach(g=>{ const w=MODULES[g.getAttr('modType')].wFt; propOn(g, 'prop_table_lamp', w*0.33, 0.7); propOn(g, 'prop_books', -w*0.3, 0.6); });
      modsIn(room, 'vanity').forEach(g=>{ const w=MODULES[g.getAttr('modType')].wFt; propOn(g, 'prop_towel_rolls', w*0.3, 0.55); propOn(g, 'prop_soap_set', w*0.3, 1.45); });   // right of the basin
      modsIn(room, 'shoeRack').forEach(g=> propOn(g, 'prop_vase_round', 0, 0.5));
    });
  }
  const _plotStyling = window.plotStyling;
  window.plotStyling = function(){
    _plotStyling();
    const plan = window.HL_PLAN || {}, K = roomByLabel('Kitchen');
    // the brief asked for an island showpiece: only a live one (not a draft kept closed for the homes that have it), in a
    // kitchen big enough to walk round it (10 ft both ways and 120 sq ft; PD, 17 Oct 2026: a breakfast table in the middle
    // of a small kitchen makes no sense)
    const isl=(SKU_META.w_island||{}).hl||{}, kOk=K && Math.min(K.width(), K.height())/FT>=10 && K.width()*K.height()/(FT*FT)>=120;
    if(plan.island && K && !isl.closed && isl.live!==false && kOk) placeSkuSafe('w_island', K, 0.55, 0.55, 0, furnitureKeepouts(), false);
    else if(plan.island && K) SpaceRules && SpaceRules.note && SpaceRules.note(`Kitchen: no island (${!kOk ? 'the kitchen is too small to walk round one' : 'no live island in the catalogue'}).`);
    if(plan.wantsSectional && SKUS.w_sofa3===SKUS.w_sectional) layer.find('.sku').filter(n=>n.getAttr('skuId')==='w_sofa3').forEach(n=>n.setAttr('accepted', true));
    // the lounge chair turns to the coffee table (its front is +Z like the rest of this furniture)
    const table=layer.find('.sku').find(n=>n.getAttr('skuId')==='coffeeRound');
    if(table && window.HL_FURNITURE_IDS) layer.find('.sku').filter(n=>n.getAttr('skuId')==='accentChair').forEach(n=>{
      const r=Math.atan2(-(table.x()-n.x()), table.y()-n.y())*180/Math.PI; n.rotation(((Math.round(r/90)*90)%360+360)%360); });
    swapBedsides();
    layer.batchDraw();
  };
  // props go on last, once every other styling pass (e.g. the template homes' dining move and tidy-up,
  // which wrap plotStyling after this file) has settled where the furniture is
  window.addEventListener('load', ()=>{
    const settled = window.plotStyling;
    window.plotStyling = function(){ const r = settled.apply(this, arguments); try{ placeProps(); }catch(e){ console.warn('props', e); } layer.batchDraw(); return r; };
  });

  // ---- the catalogue panel: one catalogue, Nucleus (PD, 20 Oct 2026: no Valence line), the made-to-measure units by room
  //      then the ready-made pieces by type
  const st=document.createElement('style');
  st.textContent=`.hl-lines{display:flex;gap:6px;width:100%;margin-bottom:6px}
  .hl-line{flex:1;border:1.5px solid #e3e6ec;background:#fff;border-radius:10px;padding:7px 10px;text-align:left;cursor:pointer;font:inherit}
  .hl-line b{display:block;font:800 13px var(--font,Inter);color:#1b2230} .hl-line span{font-size:10.5px;color:#8a8f96}
  .hl-line.on{border-color:#284180;background:#EAF4FB} .hl-line.on b{color:#284180}`;
  document.head.appendChild(st);
  let sub=null;
  const NUC_SUBS=['Kitchen','Bedroom','Living','Bathroom','Walls','Surfaces'];
  const APPL=['hob','sink','chimney'].filter(id=>MODULES[id]);
  const valSubs=()=> [...CAT_ORDER.filter(c=>c!=='Modular' && c!=='Appliances' && Object.values(SKUS).some(x=>x.cat===c)),
    ...(APPL.length || Object.values(SKUS).some(x=>x.cat==='Appliances') ? ['Appliances'] : [])];
  const modBtn=id=>{ const m=MODULES[id]; const price=m.pricePerFt ? '₹'+m.pricePerFt.toLocaleString('en-IN')+'/ft' : '₹'+(m.price||unitPrice(m, m.wFt, m.heightFt, m.depthFt, 'premium', {})).toLocaleString('en-IN');
    return `<button class="sku-btn" onclick="addModule('${id}')"><div class="sku-sw">${moduleSvgIcon(m, m.finish||'white')}</div><div class="sku-n">${m.n}</div><div class="sku-d">${price}${m.hl?' · '+m.hl.group:''}</div></button>`; };
  // ready-made pieces: their HomeLane Store price where one is live, else the placeholder (or "styling" for props)
  const hlOf = x => (SKU_META[x.id] && SKU_META[x.id].hl) || null;
  const priceTag = x => { const h=hlOf(x); if(h && h.live && h.price) return '₹'+h.price.toLocaleString('en-IN');
    return x.cat==='Props' ? 'Styling' : (x.price ? '₹'+x.price.toLocaleString('en-IN')+' est.' : ''); };
  const skuBtn = x => `<button class="sku-btn" onclick="addSku('${x.id}', true)" title="${(hlOf(x)&&hlOf(x).price_basis||'').replace(/"/g,'&quot;')}">
      <div class="sku-sw"><img src="${x.perspURL}" alt="${x.name}" loading="lazy"></div><div class="sku-n">${x.name}</div><div class="sku-d">${priceTag(x)} · ${x.w}' × ${x.d}'</div></button>`;
  window.buildPalette=function(){
    const tabs=document.getElementById('skuTabs'), grid=document.getElementById('skuGrid'); if(!tabs||!grid) return;
    const subs = [...NUC_SUBS, ...valSubs().filter(c=>!NUC_SUBS.includes(c))];
    if(!subs.includes(sub)) sub=subs[0];
    tabs.innerHTML = `<div class="hl-lines"><div class="hl-line on"><b>Nucleus</b><span>HomeLane's catalogue: made to measure, ready-made and site work</span></div></div>`
      + subs.map(c=>`<button class="sku-tab ${c===sub?'on':''}" onclick="setSkuCat('${c}')">${c}</button>`).join('');
    if(sub==='Surfaces'){ grid.innerHTML = surfacesGrid(); return; }
    if(NUC_SUBS.includes(sub)){ grid.innerHTML = MOD_ORDER.filter(id=>MODULES[id].hl && MODULES[id].room===sub).map(modBtn).join(''); return; }
    if(sub==='Appliances'){ grid.innerHTML = APPL.map(modBtn).join('') + Object.values(SKUS).filter(x=>x.cat==='Appliances').map(skuBtn).join(''); return; }
    grid.innerHTML = Object.values(SKUS).filter(x=>x.cat===sub).map(skuBtn).join('');
  };
  window.setSkuCat=function(c){ sub=c; buildPalette(); };
  window.setHlLine=function(){ sub=null; buildPalette(); };   // one catalogue now: kept for older callers

  // ---- Nucleus surfaces: our paint shades and wallpaper designs, applied per room, priced at their own rates
  const SURF = (HL_CATALOGUE.surfaces||[]);
  // paint: one catalogue SKU per colour (17 Oct 2026), each priced at its own rate; an older SKU offering many colours
  // stays readable for the homes that have one of them, and shows only when no one-colour paint is in the catalogue
  const PAINTS = SURF.filter(x=>x.role==='paint');
  const PAINT_SHOWN = PAINTS.filter(x=>(x.shades||[]).length===1).length ? PAINTS.filter(x=>(x.shades||[]).length===1) : PAINTS;
  const shadesOf = list => { const seen=new Set(), out=[]; list.forEach(p=>(p.shades||[]).forEach(sh=>{ if(!seen.has(sh.code)){ seen.add(sh.code); out.push(Object.assign({ sku:p.code, rate:p.rate_per_sqft }, sh)); } })); return out; };
  const PAINT_SHADES = shadesOf(PAINT_SHOWN), ALL_PAINT_SHADES = shadesOf(PAINTS);
  const PAINT = PAINTS[0] || null;
  const WALLPAPERS = SURF.filter(x=>x.role==='wallpaper');
  const WP_BY_HEX = {}; WALLPAPERS.forEach(w=>{ if(w.hex) WP_BY_HEX[w.hex.toLowerCase()] = w; });
  const shadeOf = code => ALL_PAINT_SHADES.find(x=>x.code===code);
  const selRoom = ()=> (selected && selected.hasName && selected.hasName('room')) ? selected : null;
  function surfacesGrid(){
    const room=selRoom(), hint=`<div class="sku-loading" style="grid-column:1/-1;text-align:left">${room?`Applying to <b>${room.getAttr('roomLabel')}</b>.`:'Select a room on the plan, then pick a paint or a wallpaper.'}</div>`;
    const cur = room && room.getAttr('hlPaint');
    const paint = PAINT_SHADES.length ? `<div class="sku-loading" style="grid-column:1/-1;text-align:left;padding-bottom:2px"><b>Wall paint</b> · ${PAINT_SHADES.length} colours · premium emulsion, matt</div>`
      + PAINT_SHADES.map(sh=>`<button class="sku-btn${cur===sh.code?' on':''}" onclick="hlSetPaint('${sh.code}')" title="${sh.name} · ${sh.sku}"><div class="sku-sw" style="background:${sh.hex}"></div><div class="sku-n">${sh.name}</div><div class="sku-d">₹${sh.rate}/sq ft</div></button>`).join('') : '';
    const wps = WALLPAPERS.length ? `<div class="sku-loading" style="grid-column:1/-1;text-align:left;padding-bottom:2px"><b>Wallpapers</b> · feature wall</div>`
      + WALLPAPERS.map(w=>`<button class="sku-btn" onclick="hlSetWallpaper('${w.id}')"><div class="sku-sw" style="background:url(${wallpaperURL(w)}) center/120px"></div><div class="sku-n">${w.name.replace(/^Wallpaper, /,'')}</div><div class="sku-d">₹${w.rate_per_sqft}/sq ft</div></button>`).join('') : '';
    return hint + paint + wps;
  }
  const afterRoomChange = ()=>{ updateSummary(); renderProps(); refresh3DIfActive(); if(typeof line!=='undefined' && line==='nucleus' && sub==='Surfaces') buildPalette(); };   // (no palette headless)
  // a paint goes on every part of the room's space (js/space_rules.js SCSpace.paint, PD 28 Oct 2026); the room panel, the
  // Surfaces palette, the finder and the 3D view all paint through here
  // the room keeps whether its painting is quoted or a suggestion; a room on builder paint becomes a suggestion (PD, 12 Nov
  // 2026: paint shown, not quoted; the room's Designer paint toggle puts it in the quote)
  const paintOn = (rooms, sh, code)=>rooms.forEach(p=>{ p.setAttr('paint', sh.hex); p.setAttr('hlPaint', code);
    if(!(p.getAttr('services')||{}).painting) p.setAttr('optServices', Object.assign({}, p.getAttr('optServices')||{}, { painting:true })); });
  // the catalogue's paint colours, and painting a room's space by one (the design chat's set_paint, js/chat.js)
  window.HL_PAINT_SHADES = ()=>PAINT_SHADES.map(sh=>({ code:sh.code, name:sh.name, hex:sh.hex }));
  window.HL_PAINT_ROOM = (room, code)=>{ const sh=shadeOf(code); if(!room || !sh) return false; paintOn(window.SCSpace && SCSpace.paint ? SCSpace.paint(room) : [room], sh, code); afterRoomChange(); return true; };
  window.hlSetPaint = function(code){
    const r=selRoom(), sh=shadeOf(code); if(!r||!sh){ if(!r) showHint && showHint('Select a room first, then pick its paint.', 3000); return; }
    paintOn(window.SCSpace && SCSpace.paint ? SCSpace.paint(r) : [r], sh, code); afterRoomChange();
  };
  // a passage or foyer open to the room keeps its own paint until the designer paints it the same (PD: "we should have the
  // option of both being together or separate"): the room panel's Paint the same
  window.hlPaintAlongside = function(){
    const r=selRoom(), code=r && r.getAttr('hlPaint'), sh=code && shadeOf(code); if(!sh || !window.SCSpace || !SCSpace.openTo) return;
    paintOn(SCSpace.openTo(r), sh, code); afterRoomChange();
  };
  window.hlSetWallpaper = function(id){
    const r=selRoom(), w=WALLPAPERS.find(x=>x.id===id); if(!r||!w){ if(!r) showHint && showHint('Select a room first, then pick its wallpaper.', 3000); return; }
    const a=r.getAttr('accent'); r.setAttr('accent', {side:(a&&a.side)||featureWallSide(r), col:w.hex, wallpaper:true, hl:w.id});
    const s2=Object.assign({}, r.getAttr('services')||{}); s2.wallpaper=true; r.setAttr('services', s2); afterRoomChange();
  };
  // the brief chooses: a kids design in a toddler's room, else by style; designer paint in a shade that suits the finish
  function pickWallpaper(room){
    const c=(currentCustomer&&currentCustomer.signals)||{}, text=[...(c.mustHaves||[]), ...(c.stylePrefs||[])].join(' ').toLowerCase();
    const by=k=>WALLPAPERS.find(w=>w.code.includes(k));
    const beds=layer.find('.room').filter(x=>x.getAttr('rtype')==='bed').sort((a,b)=>a.width()*a.height()-b.width()*b.height());
    if(/toddler|kid|child/.test(text) && beds.length>1 && room===beds[0]) return by('TINYTOTS');
    const living=room.getAttr('rtype')==='living';
    if(/dramatic|dark|gloss/.test(text)) return living ? by('AMELIE') : by('PICTURESQUE');
    if(/timeless|wood/.test(text)) return living ? by('SAANJH') : by('VANYA');
    if(/practical/.test(text)) return by('CASABLANCA');
    return living ? by('ELDOREDO') : by('VINTAGE-OLIVE');
  }
  // a design's paint by its finish, never a white (PD, 15 Oct 2026: no white; oak and acrylic were ivory, white warm white)
  const PAINT_FOR_FINISH={ white:'paint-greige', graphite:'paint-greige', walnut:'paint-sand-beige', oak:'paint-sand-beige', sage:'paint-sage-green', blue:'paint-powder-blue', acrylic:'paint-warm-taupe' };
  // PD, 12 Nov 2026: paint in every design, every option and version: the living space (its parts) and every bedroom,
  // shown on the walls but not quoted (a suggestion beside the quote, as the props are) unless the brief asks for painting
  const PAINT_BY_DEFAULT=['living','dining','bed'];
  const _setRoomDecor=window.setRoomDecor;
  window.setRoomDecor=function(){
    layer.find('.room').forEach(r=>{ r.setAttr('hlPaint', null); r.setAttr('optServices', null); });     // a fresh decor pass starts from builder paint
    _setRoomDecor.apply(this, arguments);
    const shade=shadeOf(PAINT_FOR_FINISH[(currentParams&&currentParams.finish)||'oak']||'paint-sand-beige');
    layer.find('.room').filter(r=>PAINT_BY_DEFAULT.includes(r.getAttr('rtype'))).flatMap(r=>window.SCSpace && SCSpace.paint ? SCSpace.paint(r) : [r]).forEach(r=>{
      if((r.getAttr('services')||{}).painting) return;
      r.setAttr('optServices', Object.assign({}, r.getAttr('optServices')||{}, { painting:true })); });
    layer.find('.room').forEach(r=>{
      const svc=r.getAttr('services')||{}, opt=r.getAttr('optServices')||{};
      if((svc.painting || opt.painting) && shade){ r.setAttr('paint', shade.hex); r.setAttr('hlPaint', shade.code); }
      const a=r.getAttr('accent'); if(a && a.wallpaper){ const w=pickWallpaper(r); if(w) r.setAttr('accent', Object.assign({}, a, {col:w.hex, hl:w.id})); }
    });
  };
  const _toggle=window.toggleRoomService;
  window.toggleRoomService=function(key){
    _toggle.apply(this, arguments);
    const r=selRoom(); if(!r) return;
    const a=r.getAttr('accent'); if(key==='wallpaper' && a && a.wallpaper && !a.hl){ const w=pickWallpaper(r); if(w){ r.setAttr('accent', Object.assign({}, a, {col:w.hex, hl:w.id})); afterRoomChange(); } }
  };
  // per-room service rates: a room's paint and wallpaper SKUs price it; anything else keeps the rate card
  // the rate rule is the engine's (engine/quote.js rateFor), so the room panel and the quote price a room alike
  const rateFor=(room, key)=>SCEngine.rateFor({ accent:room.getAttr('accent'), hlPaint:room.getAttr('hlPaint') }, key, window);
  window.roomServiceCost=function(room, key){
    const HT=window.WALL_HT_FT||10, svc=room.getAttr('services')||{};
    const wft=room.width()/FT, hft=room.height()/FT, floor=wft*hft, wall=2*(wft+hft)*HT*0.88;
    const ac=room.getAttr('accent'), accentArea=ac?(((ac.side==='T'||ac.side==='B')?wft:hft)*Math.min(HT,7)):(Math.min(wft,hft)*Math.min(HT,7));
    if(key==='painting') return Math.round((wall-(svc.wallpaper?accentArea:0))*rateFor(room,'painting'));
    if(key==='wallpaper') return Math.round(accentArea*rateFor(room,'wallpaper'));
    return Math.round(floor*rateFor(room,key));
  };
  // the quote's services are priced by the engine at these same rates (editor.js computeServices → SCEngine.services)

  // the room panel: our paint shades in place of the generic swatches, and the wallpaper design when it's on
  const _roomProps=window.roomProps;
  window.roomProps=function(room){
    let h=_roomProps.apply(this, arguments);
    if(PAINT_SHADES.length){
      const cur=room.getAttr('hlPaint');
      const chips=PAINT_SHADES.map(sh=>`<span onclick="hlSetPaint('${sh.code}')" title="${sh.name}" style="display:inline-block;width:20px;height:20px;border-radius:5px;margin:0 3px 3px 0;background:${sh.hex};cursor:pointer;border:2px solid ${cur===sh.code?'#284180':'#e3e6ec'}"></span>`).join('');
      h=h.replace(/<div class="prop-row"><span class="k">Wall paint<\/span><span>[\s\S]*?<\/span><\/div>/,
        `<div class="prop-row" style="align-items:flex-start"><span class="k">Wall paint${cur?`<br><span style="font-weight:400;color:#8a8f96">${(shadeOf(cur)||{}).name||''}</span>`:''}</span><span style="max-width:170px;text-align:right">${chips}</span></div>`);
      // the passages and foyers open to it: their own paint, or this one at a click
      const near=cur && window.SCSpace && SCSpace.openTo ? SCSpace.openTo(room) : [];
      if(near.length){ const names=[...new Set(near.map(r=>String(r.getAttr('roomLabel')||'a room').replace(/[<>&"]/g, '')))].join(', '), same=near.every(r=>r.getAttr('hlPaint')===cur);
        h=h.replace(/(<span class="k">Wall paint[\s\S]*?<\/span><\/div>)/, `$1<div class="prop-row" style="align-items:flex-start"><span class="k">Open to it</span><span style="max-width:170px;text-align:right">${names}<br>${same ? '<span style="color:#8a8f96">Same paint</span>' : '<a href="#" onclick="hlPaintAlongside();return false">Paint the same</a>'}</span></div>`); }
    }
    const a=room.getAttr('accent');
    if(a && a.wallpaper && WALLPAPERS.length){
      const opts=WALLPAPERS.map(w=>`<option value="${w.id}" ${a.hl===w.id?'selected':''}>${w.name.replace(/^Wallpaper, /,'')} · ₹${w.rate_per_sqft}/sq ft</option>`).join('');
      h=h.replace(/(<div class="prop-row"[^>]*><span class="k">Wall paint)/, `<div class="prop-row"><span class="k">Wallpaper</span><select class="pf" style="max-width:170px" onchange="hlSetWallpaper(this.value)">${opts}</select></div>$1`);
    }
    return h;
  };
  // wallpaper designs in 3D: the design's own pattern on its ground colour (a sketch of the print)
  const _wpTex={};
  function wallpaperCanvas(w){
    const S=256, c=document.createElement('canvas'); c.width=c.height=S; const x=c.getContext('2d'), ac=w.accent||'#8a7a66';
    x.fillStyle=w.hex||'#e8e2d6'; x.fillRect(0,0,S,S); x.fillStyle=ac; x.strokeStyle=ac;
    const p=w.pattern;
    if(p==='stripe'){ for(let i=8;i<S;i+=32){ x.globalAlpha=0.55; x.fillRect(i,0,10,S); x.globalAlpha=0.25; x.fillRect(i+14,0,2,S); } }
    else if(p==='chevron'){ x.lineWidth=5; x.globalAlpha=0.55; for(let y=10;y<S+32;y+=32){ x.beginPath(); for(let k=0;k<=S;k+=32){ x.lineTo(k, y+((k/32)%2?-12:0)); } x.stroke(); } }
    else if(p==='motif'||p==='floral'){ x.globalAlpha=0.7; for(let y=24;y<S;y+=64) for(let k=24;k<S+32;k+=64){ const cx=k+((y/64)%2?32:0)-32, cy=y;
        x.beginPath(); x.arc(cx,cy,p==='floral'?7:5,0,7); x.fill(); for(let a=0;a<4;a++){ x.beginPath(); x.ellipse(cx+Math.cos(a*Math.PI/2)*10, cy+Math.sin(a*Math.PI/2)*10, p==='floral'?7:5, p==='floral'?4:3, a*Math.PI/2, 0, 7); x.fill(); } } }
    else if(p==='tropical'){ x.globalAlpha=0.75; for(let i=0;i<14;i++){ const cx=(i*71)%S, cy=(i*113)%S; for(let l=0;l<5;l++){ x.beginPath(); x.ellipse(cx+(l-2)*7, cy-Math.abs(l-2)*4, 5, 22-Math.abs(l-2)*4, (l-2)*0.3, 0, 7); x.fill(); } } }
    else if(p==='kids'){ for(let y=20;y<S;y+=48) for(let k=20;k<S;k+=48){ x.globalAlpha=0.85; x.fillStyle=((k+y)/48)%2?ac:'#f3d36b'; x.beginPath(); x.arc(k+((y/48)%2?18:0),y,8,0,7); x.fill(); } }
    else if(p==='abstract'){ x.globalAlpha=0.35; for(let i=0;i<10;i++){ x.beginPath(); x.ellipse((i*83)%S,(i*47)%S,26+(i%3)*10,14+(i%4)*6,i,0,7); x.fill(); } }
    else if(p==='texture'){ x.globalAlpha=0.18; for(let i=0;i<600;i++){ x.fillRect((i*97)%S,(i*61)%S,6,2); } }
    // SKU Creator V2's wallpapers and wall cladding (15 Nov 2026): their own patterns, read off the store's photos, in their
    // pattern colour and a second one (accent2); cladding (kind 'cladding') drawn as its face repeats on a wall
    else { const a2=w.accent2||ac; x.globalAlpha=0.7;
      const blob=(cx,cy,r,n,k,col)=>{ x.fillStyle=col; x.beginPath(); for(let i=0;i<=n;i++){ const t=i/n*Math.PI*2, rr=r*(1+k*Math.cos(4*t)); x.lineTo(cx+Math.cos(t)*rr*0.62, cy+Math.sin(t)*rr); } x.fill(); };
      if(p==='damask'){ for(let y=32;y<S+64;y+=96) for(let k=0;k<S+64;k+=96){ const cx=k+((y-32)/96%2?48:0); blob(cx,y,30,48,0.25,ac); x.fillStyle=w.hex||'#e8e2d6'; x.beginPath(); x.arc(cx,y,8,0,7); x.fill(); } }
      else if(p==='botanical'){ for(let i=0;i<12;i++){ x.save(); x.translate((i*71)%S,(i*113)%S); x.rotate(i*0.9); x.fillStyle=i%3?ac:a2; x.beginPath(); x.ellipse(0,0,12,34,0,0,7); x.fill(); x.restore(); } }
      else if(p==='geometric'||p==='grid'||p==='box_groove'){ x.lineWidth=3; for(let y=0;y<S;y+=32) for(let k=0;k<S;k+=32){ x.strokeStyle=ac; if(p==='geometric'){ x.beginPath(); x.moveTo(k+16,y+2); x.lineTo(k+30,y+16); x.lineTo(k+16,y+30); x.lineTo(k+2,y+16); x.closePath(); x.stroke(); } else { x.strokeRect(k+2,y+2,28,28); } } }
      else if(p==='hexagon'){ x.lineWidth=3; for(let y=0;y<S+32;y+=28) for(let k=0;k<S+32;k+=32){ const cx=k+((y/28)%2?16:0); x.beginPath(); for(let i=0;i<=6;i++) x.lineTo(cx+Math.cos(i*Math.PI/3)*14, y+Math.sin(i*Math.PI/3)*14); x.stroke(); } }
      else if(p==='brick'){ for(let y=0;y<S;y+=21) for(let k=-32;k<S;k+=64){ x.fillStyle=((y/21)+(k/64))%3?ac:a2; x.fillRect(k+((y/21)%2?32:0)+2,y+2,60,17); } }
      else if(p==='basketweave'||p==='weave'){ x.lineWidth=2; for(let y=0;y<S;y+=32) for(let k=0;k<S;k+=32){ const up=((y+k)/32)%2; for(let j=4;j<32;j+=6){ x.beginPath(); if(up){ x.moveTo(k+j,y+3); x.lineTo(k+j,y+29); } else { x.moveTo(k+3,y+j); x.lineTo(k+29,y+j); } x.stroke(); } } }
      else if(p==='dots'){ for(let i=0;i<40;i++){ x.fillStyle=i%2?ac:a2; x.beginPath(); x.arc((i*83)%S,(i*47)%S,6+(i%4)*3,0,7); x.fill(); } }
      else if(p==='marble'){ x.lineWidth=4; for(let k=0;k<S;k+=28){ x.strokeStyle=(k/28)%2?ac:a2; x.beginPath(); for(let y=0;y<=S;y+=16) x.lineTo(k+Math.sin(y/40+k)*10, y); x.stroke(); } }
      else if(p==='patchwork'||p==='chinoiserie'){ for(let y=0;y<S;y+=64) for(let k=0;k<S;k+=64){ const i=(y+k)/64; x.fillStyle=i%2?ac:a2; if(i%3===0){ x.beginPath(); x.arc(k+32,y+32,16,0,7); x.fill(); } else if(i%3===1){ x.fillRect(k+20,y+20,24,24); } else { x.beginPath(); x.moveTo(k+32,y+10); x.lineTo(k+50,y+32); x.lineTo(k+32,y+54); x.lineTo(k+14,y+32); x.fill(); } } }
      else if(p==='flutes'||p==='ribs'||p==='planks'||p==='inlay'||p==='slant'){ const step=p==='planks'?42:p==='inlay'?64:14; x.globalAlpha=p==='inlay'?0.9:0.45; x.fillStyle=ac;
        if(p==='slant'){ x.lineWidth=5; x.strokeStyle=ac; for(let k=-S;k<S*2;k+=step*2){ x.beginPath(); x.moveTo(k,0); x.lineTo(k+S,S); x.stroke(); } }
        else for(let k=0;k<S;k+=step) x.fillRect(k, 0, p==='inlay'?2:p==='planks'?3:step*0.4, S); }
      else if(p==='mirror'){ x.globalAlpha=0.5; x.strokeStyle=ac; x.lineWidth=3; for(let y=0;y<S;y+=64) for(let k=0;k<S;k+=64) x.strokeRect(k+1,y+1,62,62); }
      else if(p==='jali'||p==='mosaic'||p==='arches'){ for(let y=0;y<S+32;y+=32) for(let k=0;k<S+32;k+=32){ x.fillStyle=((y+k)/32)%3?ac:a2;
        if(p==='jali'){ x.beginPath(); x.arc(k+16,y+16,9,0,7); x.fill(); } else if(p==='mosaic'){ x.fillRect(k+2,y+2,28,28); } else { x.fillRect(k+6,y+12,20,20); x.beginPath(); x.arc(k+16,y+12,10,Math.PI,0); x.fill(); } } }
    }
    return c;
  }
  function wallpaperURL(w){ return _wpTex[w.id+':url'] || (_wpTex[w.id+':url']=wallpaperCanvas(w).toDataURL()); }
  window.HL_WALLPAPER_MAT=function(col){
    const w=WP_BY_HEX[String(col).toLowerCase()]; if(!w) return null;
    const t=new THREE.CanvasTexture(wallpaperCanvas(w)); t.wrapS=t.wrapT=THREE.RepeatWrapping; t.repeat.set(2.4,2.4);
    if('colorSpace' in t) t.colorSpace=THREE.SRGBColorSpace; else if('encoding' in t) t.encoding=THREE.sRGBEncoding;
    const m=new THREE.MeshStandardMaterial({map:t, roughness:0.9}); m.envMapIntensity=0.5; return m;
  };

  // the quotation names the catalogue too: Nucleus, the one catalogue
  const _bqh=window.buildQuoteHTML;
  window.buildQuoteHTML=function(){
    return _bqh.apply(this, arguments)
      .replace('<span>Modular cabinetry &amp; storage</span>', '<span>Nucleus · made-to-measure cabinetry &amp; storage</span>')
      .replace('<span>Appliances</span>', '<span>Nucleus · appliances</span>')
      .replace('<span>Furniture &amp; furnishings</span>', '<span>Nucleus · furniture &amp; furnishings</span>');
  };

  // props stage the rooms; they are not quoted
  const _buildQuoteData = window.buildQuoteData;
  window.buildQuoteData = function(){
    const byRoom = _buildQuoteData();
    Object.keys(byRoom).forEach(k=>{ byRoom[k] = byRoom[k].filter(it=>!HL_PROP_NAMES.has(it.name)); if(!byRoom[k].length) delete byRoom[k]; });
    return byRoom;
  };
})();
