/* ===================== The wardrobe rulebook: the run and its look =====================
   PD, 14 Dec 2026: "let's create this ability or change these patterns' structure for the rest of the canvas as well, because
   this is the best way to get it more and more closer to reality ... try some real imagery for bedrooms and other rooms and use
   that intelligence to drive those units as well"; "let's start with the other rooms, starting with wardrobes". Then his ten
   photos, the same day: "For wardrobes, it's less about being able to create manually, but being able to serve the different
   fronts and facades with different colour combinations is what we will need as a capability."

   The TV wall's way, for a wardrobe wall: a design of parts with figures, drawn as it will look, read from a picture, served in
   colour combinations, every rule checked as it changes. The run is SKU Creator V3's (engine/v3/src/wardrobe-model.mjs, the
   same numbers here, engine/test/wardrobe-look.test.mjs holds them together): hinged boxes side by side on a 100 mm plinth,
   every shutter the same width, two a box (one box of one where the count is odd), one shutter 300 to 600 mm, two 700 to
   1,200 (700 to 900 with external drawers); a sliding run of two doors 1,500 to 2,200 or three 2,250 to 3,000; box heights
   1,712 to 2,128 on the 32 mm grid (2,000 standard); a loft 400 to 912; fronts in V3's types.
   Over it, the look V3 does not hold yet, read from PD's ten: the fronts' pattern (plain, grooves, a shaker frame, flutes, cane
   in a rectangle or a capsule, a band in a second shade, a two-tone split straight or in a chevron, applied shapes, a diagonal
   mosaic with metal inlays), pinstripe inlays, glass in a coloured frame with the inside lit and seen, a surround frame, the
   loft's own shade and pattern, doors to the ceiling, handles (a profile, a G profile, a bar in metal or wood, one bar a pair,
   a knob, a recessed edge pull, push), a box in its own front, shade and handle, an open end of shelves or a lit mirror
   niche, a dresser beside, a crown moulding, light. A pattern V3 does not make is made to order: said, an estimate.
   Every number says where it comes from: V3, geometry, PD's photos or assumed. Nothing here is a HomeLane standard yet.
   window.WDW = { DEFAULTS, STEPS, FRONTS, PATTERNS, HANDLES, COMBOS, TEN, blank, merge, clone, geo, check, describe, recolour }.
   Loads in Node too (module.exports), for the engine's tests. */
(function(root){
  const TV=root.TVW || null;
  // the shades: the TV wall's palette (one across the builders) and the ones PD's ten add
  const BASE=TV ? TV.MATERIALS : { walnut:{ n:'Walnut veneer', c:'#7a4e2d' }, oak:{ n:'Oak veneer', c:'#b88a5a' }, teak:{ n:'Teak veneer', c:'#9a6a3a' }, cream:{ n:'Cream PU', c:'#efe6d6' }, ivory:{ n:'Ivory duco', c:'#f3ecdf' }, sage:{ n:'Sage', c:'#aebd9f' }, blush:{ n:'Blush', c:'#efd6d2' }, terra:{ n:'Terracotta', c:'#c9825e' }, taupe:{ n:'Taupe', c:'#bfb2a2' }, beige:{ n:'Beige', c:'#e3d6c2' }, plaster:{ n:'Warm plaster', c:'#ddd3c4' }, cane:{ n:'Cane', c:'#d9bf8c' }, brass:{ n:'Brass', c:'#c9a24a' }, teal:{ n:'Teal', c:'#3f7f7a' }, charcoal:{ n:'Charcoal', c:'#2b2b2b' }, offwhite:{ n:'Off white', c:'#f6f4f0' }, mirror:{ n:'Mirror', c:'#cfd6da' }, glass:{ n:'Clear glass', c:'#a9cfd8' } };
  const MATERIALS=Object.assign({}, BASE, {
    duckegg:{ n:'Duck egg blue', c:'#7fa3a8' }, lilac:{ n:'Lilac', c:'#b7a1ae' }, forest:{ n:'Forest green', c:'#3d5a47' }, mink:{ n:'Mink', c:'#a89a8c' },
    sand:{ n:'Sand', c:'#d8c6a8' }, greige:{ n:'Greige', c:'#cbc2b6' }, smoke:{ n:'Smoke grey', c:'#8f9396' }, butter:{ n:'Butter', c:'#eadcb0' },
  });
  const colour=m=>(MATERIALS[m]||{}).c || (/^#[0-9a-f]{6}$/i.test(m||'') ? m : '#cccccc');
  const clone=o=>JSON.parse(JSON.stringify(o));
  const merge=(a, b)=>{ const o=clone(a); Object.keys(b||{}).forEach(k=>{ const v=b[k]; o[k]=v && typeof v==='object' && !Array.isArray(v) && o[k] && typeof o[k]==='object' && !Array.isArray(o[k]) ? merge(o[k], v) : clone(v); }); return o; };

  // ---- V3's numbers (engine/v3/src/wardrobe-model.mjs, rules/wardrobe.mjs, rules/sliding.mjs, rules/loft.mjs, rules/finishes.mjs)
  const V3={ one:[300, 600], two:[700, 1200], twoDrawers:[700, 900], oneDrawers:[400, 600], open:[400, 900], openDrawers:[450, 900],
    slide:{ '2':[1500, 2200], '3':[2250, 3000] }, heights:[1712, 2128], hStep:32, hStd:2000, plinth:100, depth:{ hinged:560, sliding:600 },
    loft:[400, 912], loftStep:32, loftStd:400, src:'SKU Creator V3' };
  // the front types: V3's, each with what it takes. A profile on a board front is screwed to its edge (V3's 'drilled',
  // assumed); on glass and mirror it is the frame's own. A recessed edge pull is routed into a board's edge (assumed).
  const FRONTS={
    prelam:{ n:'Pre-laminated board', max:[1200, 2400], handles:['profile', 'bar', 'knob', 'gprofile', 'edge', 'push'], v3:'prelam' },
    laminate:{ n:'HPL laminate', max:[1200, 2400], handles:['profile', 'bar', 'knob', 'gprofile', 'edge', 'push'], v3:'laminate' },
    acrylic:{ n:'Acrylic, high gloss', max:[1200, 2400], handles:['profile', 'bar', 'knob', 'gprofile', 'push'], v3:'acrylic', gloss:true },
    membrane:{ n:'Membrane (routed)', max:[600, 2250], handles:['profile', 'bar', 'knob', 'push'], v3:'membrane', routed:true },
    pu:{ n:'PU, painted', max:[1200, 2400], handles:['profile', 'bar', 'knob', 'gprofile', 'edge', 'push'], v3:'pu', satin:true },
    mirror:{ n:'Mirror', max:[1200, 2400], handles:['profile', 'gprofile', 'push'], v3:'mirror' },
    glass:{ n:'Glass in an aluminium frame', max:[1200, 2400], min:[200, 200], handles:['profile', 'bar', 'push'], v3:'alu', glass:true },
  };
  const GLASSES={ clear:{ n:'Clear', c:'#bcd7de', see:0.6 }, frosted:{ n:'Frosted', c:'#e4e8e8', see:0.15 }, tinted:{ n:'Tinted (bronze)', c:'#8a6f55', see:0.45 },
    fluted:{ n:'Fluted', c:'#cfdcdc', see:0.3, ribs:true }, bronzefluted:{ n:'Fluted, bronze', c:'#7d6248', see:0.35, ribs:true }, lacquered:{ n:'Lacquered', c:'#d9cbb5', see:0 } };
  const V3GLASS={ clear:'clear', frosted:'frosted', tinted:'tinted', fluted:'fluted', bronzefluted:'fluted', lacquered:'lacquered' };
  // the patterns on a board front: which types V3 makes them on; the rest made to order on the types listed, an estimate
  // (assumed: two shades pressed on one shutter, a CNC-routed or applied pattern, metal strips set in)
  const PATTERNS={
    plain:{ n:'Plain', made:['prelam', 'laminate', 'acrylic', 'membrane', 'pu'] },
    grooves:{ n:'Grooves across', made:['membrane'], order:['pu', 'laminate'] },
    shaker:{ n:'Shaker frame', made:['membrane'], order:['pu'] },
    flutes:{ n:'Flutes', made:[], order:['pu', 'laminate', 'membrane'] },
    cane:{ n:'Cane panel', made:[], order:['pu', 'laminate', 'prelam'] },
    band:{ n:'A band in a second shade', made:[], order:['laminate', 'pu', 'acrylic', 'prelam'] },
    split:{ n:'Two-tone, split', made:[], order:['laminate', 'pu', 'acrylic', 'prelam'] },
    shapes:{ n:'Applied shapes', made:[], order:['laminate', 'pu', 'prelam'] },
    mosaic:{ n:'Diagonal mosaic with inlays', made:[], order:['laminate', 'pu'] },
  };
  const HANDLES={ profile:{ n:'Profile down the edge' }, gprofile:{ n:'G profile (handleless)' }, bar:{ n:'Bar handle' }, knob:{ n:'Knob' }, edge:{ n:'Recessed edge pull' }, push:{ n:'Push to open' } };
  // the handles' metal or wood; black only where it is picked (PD, 11 Dec 2026), as two of PD's ten pick it
  const METALS=['brass', 'champagne', 'steel', 'gunmetal', 'bronze', 'oak', 'walnut', 'black'];
  const METAL={ brass:'#c9a24a', champagne:'#d8c39a', steel:'#b9bcbf', gunmetal:'#5f6266', bronze:'#6e5440', oak:'#b88a5a', walnut:'#6d4528', black:'#26272a' };

  const DEFAULTS={
    wall:{ w:3000, h:2743, material:'plaster' },                                            // assumed: a 10 ft bedroom wall, 9 ft slab to slab
    run:{ kind:'hinged', w:2400, at:'left', x:0, H:2000, doors:4, oddAt:'R', slide:'2', D:560, full:false, plinth:'', crown:false },   // V3: 2,000 the standard box
    frame:{ on:false, mat:'walnut', w:40, rail:false },                                     // a surround: the end panels and top shown as a frame (assumed 40)
    loft:{ on:true, h:592, shade:'', pattern:'same' },                                     // 592: V3's grid from 400 in 32s; shade '' = the fronts'
    front:{ type:'laminate', shade:'oak', pattern:'plain', second:'taupe', grooveN:3, bandAt:1100, bandH:300, split:'straight', splitAt:1000, rise:300, tex:'plain', cane:'rect', inlay:'brass', glass:'tinted', frame:'gunmetal', inside:'walnut' },
    lines:{ on:false, n:8, mat:'walnut' },                                                  // pinstripe inlays on the first door
    boxes:[],                                                                               // per box: { type, shade, pattern, glass, drawers, open, handle }
    mirror:{ on:false, at:'R' },                                                            // a mirror on one door: the end door at L or R
    handle:{ kind:'profile', metal:'champagne', len:600, at:1050, one:false, loftLen:220 }, // a bar's middle 1,050 from the floor (assumed: reach)
    ends:{ open:'none', kind:'shelves', w:450, shelves:5, drawers:0, shade:'' },           // an open end (V3's O layout) or a mirror niche
    dresser:{ on:false, side:'R', w:1000, mirror:'oval', mat:'' },
    light:{ glass:true, open:true, loft:false, plinth:false },
  };
  const blank=()=>clone(DEFAULTS);

  const opt=(v, n)=>[v, n];
  const STEPS=[
    { key:'wall', title:'Wall', fields:[{ k:'w', t:'num', label:'Width', min:1200, max:6000, step:10 }, { k:'h', t:'num', label:'Height (floor to ceiling)', min:2400, max:3600, step:10 }, { k:'material', t:'mat', label:'Wall' }] },
    { key:'run', title:'The run', fields:[
      { k:'kind', t:'choice', label:'Doors', opts:[opt('hinged', 'Hinged shutters'), opt('sliding', 'Sliding doors')] },
      { k:'w', t:'num', label:'Width (the doors)', min:300, max:4800, step:10 }, { k:'at', t:'choice', label:'Where', opts:[opt('left', 'From the left'), opt('centre', 'Centred'), opt('right', 'From the right')] },
      { k:'H', t:'num', label:'Box height (on its 100 plinth)', min:1712, max:2128, step:32 },
      { k:'doors', t:'num', label:'Shutters', min:1, max:8, step:1, when:L=>L.kind==='hinged' }, { k:'oddAt', t:'choice', label:'The single shutter', opts:[opt('L', 'At the left'), opt('R', 'At the right')], when:L=>L.kind==='hinged' && L.doors%2 },
      { k:'slide', t:'choice', label:'Sliding doors', opts:[opt('2', 'Two'), opt('3', 'Three')], when:L=>L.kind==='sliding' },
      { k:'full', t:'choice', label:'To the ceiling', opts:[opt(false, 'A loft line'), opt(true, 'Doors to the ceiling (the loft lined up)')] },
      { k:'plinth', t:'mat', label:'Plinth (none: the fronts\' darker)', none:'The fronts\' shade, darker' },
      { k:'crown', t:'choice', label:'Crown moulding', opts:[opt(false, 'None'), opt(true, 'At the ceiling')] } ] },
    { key:'frame', title:'Frame', fields:[{ k:'on', t:'choice', label:'A frame round it', opts:[opt(false, 'None'), opt(true, 'The sides and top as a frame')] }, { k:'mat', t:'mat', label:'Frame', when:L=>L.on }, { k:'w', t:'num', label:'Frame width', min:18, max:120, step:2, when:L=>L.on }, { k:'rail', t:'choice', label:'A rail under the loft', opts:[opt(false, 'No'), opt(true, 'Yes')], when:L=>L.on }] },
    { key:'loft', title:'Loft', fields:[{ k:'on', t:'choice', label:'Loft', opts:[opt(true, 'Over the wardrobe'), opt(false, 'None')] }, { k:'h', t:'num', label:'Loft height', min:400, max:912, step:32, when:L=>L.on }, { k:'shade', t:'mat', label:'Loft shade (none: the fronts\')', none:'The fronts\' shade', when:L=>L.on }, { k:'pattern', t:'choice', label:'Loft pattern', opts:[opt('same', 'As the doors'), opt('plain', 'Plain'), opt('flutes', 'Flutes'), opt('inlay', 'A diagonal inlay')], when:L=>L.on }] },
    { key:'front', title:'Fronts', fields:[
      { k:'type', t:'choice', label:'Front', opts:Object.keys(FRONTS).map(k=>opt(k, FRONTS[k].n)) },
      { k:'shade', t:'mat', label:'Shade', when:L=>!['mirror', 'glass'].includes(L.type) },
      { k:'glass', t:'choice', label:'Glass', opts:Object.keys(GLASSES).map(k=>opt(k, GLASSES[k].n)), when:L=>L.type==='glass' },
      { k:'frame', t:'choice', label:'Glass frame', opts:['gunmetal', 'bronze', 'champagne', 'black'].map(m=>opt(m, m[0].toUpperCase()+m.slice(1))), when:L=>L.type==='glass' },
      { k:'inside', t:'mat', label:'Inside (seen through glass)', when:L=>L.type==='glass' },
      { k:'pattern', t:'choice', label:'Pattern', opts:Object.keys(PATTERNS).map(k=>opt(k, PATTERNS[k].n)), when:L=>!['mirror', 'glass'].includes(L.type) },
      { k:'second', t:'mat', label:'Second shade', when:L=>['band', 'split', 'shapes', 'mosaic'].includes(L.pattern) },
      { k:'bandAt', t:'num', label:'The band\'s middle, from the floor', min:300, max:1800, step:10, when:L=>L.pattern==='band' }, { k:'bandH', t:'num', label:'The band\'s height', min:80, max:800, step:10, when:L=>L.pattern==='band' },
      { k:'split', t:'choice', label:'The split', opts:[opt('straight', 'Straight across'), opt('chevron', 'A chevron')], when:L=>L.pattern==='split' }, { k:'splitAt', t:'num', label:'The split, from the floor', min:400, max:1900, step:10, when:L=>L.pattern==='split' },
      { k:'rise', t:'num', label:'The chevron\'s rise', min:0, max:800, step:10, when:L=>L.pattern==='split' && L.split==='chevron' }, { k:'tex', t:'choice', label:'The second shade\'s face', opts:[opt('plain', 'Plain'), opt('flutes', 'Fluted')], when:L=>L.pattern==='split' },
      { k:'cane', t:'choice', label:'Cane panel', opts:[opt('rect', 'A rectangle'), opt('capsule', 'A capsule')], when:L=>L.pattern==='cane' },
      { k:'inlay', t:'choice', label:'Inlays', opts:['brass', 'champagne', 'walnut', 'black'].map(m=>opt(m, m[0].toUpperCase()+m.slice(1))), when:L=>L.pattern==='mosaic' },
      { k:'grooveN', t:'num', label:'Grooves', min:1, max:9, step:1, when:L=>L.pattern==='grooves' } ] },
    { key:'lines', title:'Pinstripes', fields:[{ k:'on', t:'choice', label:'Pinstripe inlays on the first door', opts:[opt(false, 'None'), opt(true, 'Yes')] }, { k:'n', t:'num', label:'Lines', min:3, max:14, step:1, when:L=>L.on }, { k:'mat', t:'mat', label:'Inlay', when:L=>L.on }] },
    { key:'mirror', title:'Mirror door', fields:[{ k:'on', t:'choice', label:'A mirror on one door', opts:[opt(false, 'None'), opt(true, 'One door in mirror')] }, { k:'at', t:'choice', label:'Which', opts:[opt('L', 'The left end'), opt('R', 'The right end')], when:L=>L.on }] },
    { key:'handle', title:'Handles', fields:[{ k:'kind', t:'choice', label:'Handle', opts:Object.keys(HANDLES).map(k=>opt(k, HANDLES[k].n)) }, { k:'metal', t:'choice', label:'Finish', opts:METALS.map(m=>opt(m, m[0].toUpperCase()+m.slice(1))), when:L=>L.kind!=='push' },
      { k:'len', t:'num', label:'Bar length', min:120, max:1800, step:10, when:L=>L.kind==='bar' }, { k:'at', t:'num', label:'Its middle, from the floor', min:600, max:1600, step:10, when:L=>['bar', 'knob', 'edge'].includes(L.kind) },
      { k:'one', t:'choice', label:'Bars', opts:[opt(false, 'One a door'), opt(true, 'One a pair, at the meeting')], when:L=>L.kind==='bar' }, { k:'loftLen', t:'num', label:'Loft bar length', min:100, max:600, step:10, when:L=>L.kind==='bar' } ] },
    { key:'ends', title:'Open end', fields:[{ k:'open', t:'choice', label:'At an end', opts:[opt('none', 'None'), opt('L', 'At the left'), opt('R', 'At the right')] }, { k:'kind', t:'choice', label:'What', opts:[opt('shelves', 'Open shelves'), opt('mirror', 'A lit mirror niche')], when:L=>L.open!=='none' }, { k:'w', t:'num', label:'Width', min:400, max:900, step:10, when:L=>L.open!=='none' }, { k:'shelves', t:'num', label:'Shelves', min:2, max:7, step:1, when:L=>L.open!=='none' && L.kind==='shelves' }, { k:'drawers', t:'num', label:'Drawers under', min:0, max:4, step:1, when:L=>L.open!=='none' && L.kind==='shelves' }, { k:'shade', t:'mat', label:'Shade (none: the fronts\')', none:'The fronts\' shade', when:L=>L.open!=='none' }] },
    { key:'dresser', title:'Dresser', fields:[{ k:'on', t:'choice', label:'A dresser beside', opts:[opt(false, 'None'), opt(true, 'A ledge and a mirror on a panel')] }, { k:'side', t:'choice', label:'Side', opts:[opt('L', 'Left'), opt('R', 'Right')], when:L=>L.on }, { k:'w', t:'num', label:'Width', min:600, max:1500, step:10, when:L=>L.on }, { k:'mirror', t:'choice', label:'Mirror', opts:[opt('oval', 'Oval'), opt('rect', 'Rectangle'), opt('round', 'Round')], when:L=>L.on }, { k:'mat', t:'mat', label:'Panel (none: the frame\'s or fronts\')', none:'As the wardrobe', when:L=>L.on }] },
    { key:'light', title:'Light', fields:[{ k:'on', t:'flags', label:'Lit', opts:[opt('glass', 'Inside the glass boxes'), opt('open', 'The open end'), opt('loft', 'A line over the loft'), opt('plinth', 'Under the plinth')] }] },
  ];

  // ---- the run as V3 splits it, then everything placed on the wall (mm, x from the wall's left, y from the floor)
  function hingedBoxes(W, n, oddAt){
    if(!(n>=1)) return { why:'at least one shutter' };
    const pairs=Math.floor(n/2), odd=n%2, s=W/n, doors=Array(pairs).fill(2);
    if(odd) oddAt==='L' ? doors.unshift(1) : doors.push(1);
    let x=0; return doors.map(d=>{ const b={ x, w:s*d, doors:d }; x+=s*d; return b; });
  }
  function geo(s){
    const W=s.wall.w, H=s.wall.h, r=s.run, P=V3.plinth, g={ W, H, boxes:[], doors:[], lofts:[], ends:[], notes:[] };
    const fw=s.frame.on ? +s.frame.w : 0, endW=s.ends.open!=='none' ? +s.ends.w : 0, dw=s.dresser.on ? +s.dresser.w : 0;
    const total=+r.w+endW+2*fw;
    const all=total+dw, x0=r.at==='right' ? W-all : r.at==='centre' ? (W-all)/2 : 0;
    let sx=x0+(+r.x||0); if(s.dresser.on && s.dresser.side==='L'){ g.dresser={ x0:sx, x1:sx+dw }; sx+=dw; }
    const loftH=s.loft.on ? +s.loft.h : 0, railH=s.frame.on && s.frame.rail && s.loft.on && !r.full ? fw : 0;
    g.run={ x0:sx, x1:sx+total, y0:0, y1:P+(+r.H) };
    if(s.dresser.on && s.dresser.side!=='L') g.dresser={ x0:g.run.x1, x1:g.run.x1+dw };
    let cx=sx+fw;
    const col0=cx;
    if(s.ends.open==='L'){ g.ends.push({ x0:cx, x1:cx+endW, y0:P, y1:P+(+r.H), sd:'L' }); cx+=endW; }
    g.body={ x0:cx, x1:cx+(+r.w), y0:P, y1:P+(+r.H) };
    if(r.kind==='hinged'){
      const bs=hingedBoxes(+r.w, +r.doors, r.oddAt); if(bs.why) g.notes.push(bs.why);
      (bs.why ? [] : bs).forEach((b, i)=>{ const own=s.boxes[i]||{}, bx={ i, x0:cx+b.x, x1:cx+b.x+b.w, y0:P, y1:P+(+r.H), doors:b.doors, own };
        g.boxes.push(bx);
        const dr=Math.max(0, Math.min(4, +own.drawers||0)), dh=dr ? 200 : 0;   // assumed: an external drawer 200 high
        for(let k=0;k<dr;k++) g.doors.push({ box:i, kind:'drawer', x0:bx.x0, x1:bx.x1, y0:P+k*dh, y1:P+(k+1)*dh });
        if(own.open){ g.doors.push({ box:i, kind:'open', x0:bx.x0, x1:bx.x1, y0:P+dr*dh, y1:bx.y1 }); return; }
        for(let k=0;k<b.doors;k++){ const w=b.w/b.doors; g.doors.push({ box:i, kind:'shutter', k, of:b.doors, hinge:b.doors===2 ? (k ? 'R' : 'L') : (i===0 ? 'L' : 'R'), x0:bx.x0+k*w, x1:bx.x0+(k+1)*w, y0:P+dr*dh, y1:bx.y1 }); } });
    } else {
      const n=+r.slide||2, w=(+r.w)/n, lap=40;   // assumed: sliding doors overlap 40 mm
      for(let k=0;k<n;k++){ g.boxes.push({ i:k, x0:cx+k*w, x1:cx+(k+1)*w, y0:P, y1:P+(+r.H), doors:1, own:s.boxes[k]||{} });
        g.doors.push({ box:k, kind:'slide', k, of:n, lane:k%2, x0:cx+k*w-(k ? lap/2 : 0), x1:cx+(k+1)*w+(k<n-1 ? lap/2 : 0), y0:P, y1:P+(+r.H) }); }
    }
    cx+=+r.w;
    if(s.ends.open==='R') g.ends.push({ x0:cx, x1:cx+endW, y0:P, y1:P+(+r.H), sd:'R' });
    if(s.ends.open!=='none' && s.ends.kind==='mirror') g.ends.forEach(e=>{ e.y0=0; });   // a mirror niche runs to the floor
    // the mirror door: the end shutter (or the outer sliding door) on the side asked
    if(s.mirror.on){ const sh=g.doors.filter(d=>d.kind==='shutter' || d.kind==='slide'); const d=s.mirror.at==='L' ? sh[0] : sh[sh.length-1]; if(d) d.mirror=true; }
    // the front each door wears: its box's own, else the run's
    g.doors.forEach(d=>{ const own=(g.boxes[d.box]||{}).own||{}; d.front={ type:own.type||s.front.type, shade:own.shade||s.front.shade, pattern:own.pattern||(own.type && own.type!==s.front.type ? 'plain' : s.front.pattern), glass:own.glass||s.front.glass, handle:own.handle||s.handle.kind };
      if(d.mirror) d.front={ type:'mirror', shade:'', pattern:'plain', glass:'', handle:FRONTS.mirror.handles.includes(s.handle.kind) ? s.handle.kind : 'profile' }; });
    // the loft: over each door (lined up with it), the open end and the niche; to its own height, or lined up as one door
    if(s.loft.on){ const y0=g.run.y1+railH, y1=Math.min(H-(s.frame.on ? fw : 0), y0+loftH);
      const cols=[];
      g.ends.filter(e=>e.sd==='L').forEach(e=>cols.push({ x0:e.x0, x1:e.x1, split:e.x1-e.x0>600 ? 2 : 1 }));
      if(r.kind==='hinged') g.doors.filter(d=>d.kind==='shutter' || d.kind==='open').forEach(d=>{ if(!cols.some(c=>Math.abs(c.x0-d.x0)<1)) cols.push({ x0:d.x0, x1:d.x1, split:1, box:d.box, k:d.k }); });
      else g.boxes.forEach(b=>cols.push({ x0:b.x0, x1:b.x1, split:b.x1-b.x0>600 ? 2 : 1, box:b.i }));
      g.ends.filter(e=>e.sd==='R').forEach(e=>cols.push({ x0:e.x0, x1:e.x1, split:e.x1-e.x0>600 ? 2 : 1 }));
      // drawers under a box's shutters: the loft over that box still splits as its shutters do
      cols.forEach(c=>{ for(let k=0;k<c.split;k++){ const w=(c.x1-c.x0)/c.split; g.lofts.push({ x0:c.x0+k*w, x1:c.x0+(k+1)*w, y0, y1, box:c.box, k:c.split>1 ? k : c.k, of:c.split>1 ? 2 : null }); } });
      g.loft={ x0:col0, x1:col0+total-2*fw, y0, y1 }; g.rail=railH ? { x0:g.run.x0, x1:g.run.x1, y0:g.run.y1, y1:g.run.y1+railH } : null; }
    g.top=(g.loft ? g.loft.y1 : g.run.y1)+(s.frame.on ? fw : 0)+(r.crown ? 0 : 0);
    if(s.frame.on){ g.frame={ x0:g.run.x0, x1:g.run.x1, y0:0, y1:g.top, w:fw }; }
    if(r.crown) g.crown={ x0:g.run.x0-30, x1:g.run.x1+30, y0:H-120, y1:H };
    return g;
  }

  // ---- the rules, each with where it comes from; must: it cannot be made or does not fit; good: a better wardrobe
  const inR=(v, [a, b])=>v>=a-0.5 && v<=b+0.5, mm=v=>Math.round(v);
  const boardDoors=g=>g.doors.filter(d=>d.kind!=='open' && !['mirror', 'glass'].includes(d.front.type));
  const RULES=[
    { id:'wd.fit', level:'must', src:'geometry', text:'The wardrobe fits on the wall', test:(s, g)=>{ const a=Math.min(g.run.x0, g.dresser ? g.dresser.x0 : Infinity), b=Math.max(g.run.x1, g.dresser ? g.dresser.x1 : -Infinity); return a< -1 || b>g.W+1 ? `It runs ${mm(Math.max(-a, b-g.W))} mm off the wall` : null; } },
    { id:'wd.ceiling', level:'must', src:'geometry', text:'The wardrobe and its loft are under the ceiling', test:(s, g)=>{ const top=g.run.y1+(g.rail ? g.rail.y1-g.rail.y0 : 0)+(s.loft.on ? +s.loft.h : 0)+(s.frame.on ? +s.frame.w : 0); return top>g.H+1 ? `${mm(top)} mm against a ${g.H} mm ceiling: make the loft or the box lower` : null; } },
    { id:'wd.height', level:'must', src:V3.src, text:'The box is made at its height', test:s=>inR(+s.run.H, V3.heights) && (+s.run.H-V3.heights[0])%V3.hStep===0 ? null : `Boxes are made ${V3.heights[0]} to ${V3.heights[1]} mm high, in ${V3.hStep} mm steps` },
    { id:'wd.shutters', level:'must', src:V3.src, text:'Every shutter and box is made at its width', test:(s, g)=>{
      if(s.run.kind==='sliding'){ const R=V3.slide[s.run.slide]; return inR(+s.run.w, R) ? null : `${s.run.slide} sliding doors make a run ${R[0]} to ${R[1]} mm wide`; }
      if(g.notes.length) return g.notes[0];
      const bad=g.boxes.find(b=>{ const w=b.x1-b.x0, dr=+(b.own.drawers||0), R=b.own.open ? (dr ? V3.openDrawers : V3.open) : b.doors===2 ? (dr ? V3.twoDrawers : V3.two) : (dr ? V3.oneDrawers : V3.one); return !inR(w, R); });
      if(!bad) return null; const w=bad.x1-bad.x0; return `A box of ${mm(w)} mm with ${bad.own.open ? 'no shutters' : bad.doors+' shutter'+(bad.doors>1 ? 's' : '')}${bad.own.drawers ? ' and drawers' : ''} is not made: change the shutter count or the width`; } },
    { id:'wd.loft', level:'must', src:V3.src, text:'The loft is made at its height', test:s=>!s.loft.on || (inR(+s.loft.h, V3.loft) && (+s.loft.h-V3.loft[0])%V3.loftStep===0) ? null : `A loft is made ${V3.loft[0]} to ${V3.loft[1]} mm high, in ${V3.loftStep} mm steps` },
    { id:'wd.ends', level:'must', src:V3.src, text:'The open end is made at its width', test:s=>s.ends.open==='none' || inR(+s.ends.w, +s.ends.drawers ? V3.openDrawers : V3.open) ? null : `Open shelves are made ${(+s.ends.drawers ? V3.openDrawers : V3.open).join(' to ')} mm wide` },
    { id:'wd.front.size', level:'must', src:V3.src, text:'Each front is within what its type is made at', test:(s, g)=>{
      const bad=g.doors.filter(d=>d.kind!=='open').find(d=>{ const F=FRONTS[d.front.type]; if(!F) return true; const w=d.x1-d.x0, h=d.y1-d.y0; return w>F.max[0]+0.5 || h>F.max[1]+0.5 || (F.min && (w<F.min[0] || h<F.min[1])); });
      if(!bad) return null; const F=FRONTS[bad.front.type]||{ n:bad.front.type, max:[0, 0] }; return `A ${F.n.toLowerCase()} front of ${mm(bad.x1-bad.x0)} × ${mm(bad.y1-bad.y0)} mm: it is made up to ${F.max[0]} × ${F.max[1]}`; } },
    { id:'wd.handle', level:'must', src:V3.src+' and assumed', text:'The handles suit the fronts', test:(s, g)=>{
      const bad=[...new Set(g.doors.filter(d=>d.kind==='shutter' || d.kind==='slide').filter(d=>FRONTS[d.front.type] && !FRONTS[d.front.type].handles.includes(d.front.handle)).map(d=>`a ${HANDLES[d.front.handle].n.toLowerCase()} on ${FRONTS[d.front.type].n.toLowerCase()}`))];
      return bad.length ? `Not fixed: ${bad.join('; ')}. Take a profile, a G profile or push to open there` : null; } },
    { id:'wd.pattern.can', level:'must', src:'assumed', text:'Each pattern is on a front that takes it', test:(s, g)=>{ const bad=boardDoors(g).map(d=>d.front).find(f=>{ const P=PATTERNS[f.pattern]; return P && !(P.made||[]).concat(P.order||[]).includes(f.type); });
      return bad ? `${PATTERNS[bad.pattern].n} is not made on ${FRONTS[bad.type].n.toLowerCase()}` : null; } },
    { id:'wd.slide.mirror', level:'good', src:'assumed', text:'A sliding wardrobe\'s mirror is on the outer lane', test:(s, g)=>{ const d=g.doors.find(x=>x.mirror && x.kind==='slide'); return d && d.lane===1 ? 'The mirror door runs behind the other: put it on an outer door' : null; } },
    { id:'wd.glass.lit', level:'good', src:'assumed', text:'A glass box is lit inside', test:(s, g)=>g.doors.some(d=>d.front.type==='glass' && d.front.glass!=='lacquered') && !s.light.glass ? 'Glass with nothing lit behind it reads dark: light the glass boxes' : null },
    { id:'wd.full', level:'good', src:V3.src+' and assumed', text:'Doors to the ceiling are a door and a loft door lined up', test:s=>s.run.full && !s.loft.on ? 'Doors to the ceiling need the loft: V3 makes a door up to 2,400 mm, so the top is a loft door lined up with it' : null },
    { id:'wd.made', level:'good', src:'V3 and assumed', text:'Every pattern is one V3 makes', test:(s, g)=>{ const order=[...new Set(boardDoors(g).map(d=>d.front).filter(f=>f.pattern!=='plain' && !(PATTERNS[f.pattern].made||[]).includes(f.type)).map(f=>PATTERNS[f.pattern].n.toLowerCase()+' on '+FRONTS[f.type].n.toLowerCase()))];
      if(s.lines.on) order.push('pinstripe inlays'); if(s.frame.on) order.push('a surround frame'); if(s.loft.on && ['flutes', 'inlay'].includes(s.loft.pattern)) order.push(s.loft.pattern==='inlay' ? 'the loft\'s inlay' : 'the loft\'s flutes');
      return order.length ? `Made to order (an estimate): ${order.join(', ')}` : null; } },
    { id:'wd.colour', level:'good', src:'PD, 15 Oct and 11 Dec 2026', text:'Not white, not black, unless picked', test:s=>[s.front.shade, s.loft.shade].some(x=>['offwhite', 'charcoal'].includes(x)) || ['black'].includes(s.handle.metal) ? 'A white or black look is the person\'s pick (or the picture\'s), never the default' : null },
    { id:'wd.reach', level:'good', src:'assumed', text:'The handles are in reach', test:s=>['bar', 'knob', 'edge'].includes(s.handle.kind) && !inR(+s.handle.at, [900, 1250]) ? 'A handle\'s middle sits 900 to 1,250 mm from the floor' : null },
  ];
  function check(s){ const g=geo(s); return RULES.map(r=>{ let why=null; try{ why=r.test(s, g); }catch(e){ why='could not be checked: '+e.message; } return { id:r.id, level:r.level, src:r.src, text:r.text, ok:!why, why }; }); }

  // ---- in words, for the panel and for Claude
  const nm=m=>((MATERIALS[m]||{}).n||m||'').toLowerCase();
  function describe(s){
    const g=geo(s), f=s.front, F=FRONTS[f.type];
    const pat=f.pattern==='band' ? `a ${nm(f.second)} band` : f.pattern==='split' ? `${f.split==='chevron' ? 'a chevron' : 'a straight'} split over ${nm(f.second)}${f.tex==='flutes' ? ', fluted' : ''}` : f.pattern==='shapes' ? `${nm(f.second)} shapes` : f.pattern==='mosaic' ? `a mosaic with ${nm(f.second)} and ${f.inlay} inlays` : f.pattern==='cane' ? `cane ${f.cane==='capsule' ? 'capsules' : 'panels'}` : f.pattern!=='plain' ? PATTERNS[f.pattern].n.toLowerCase() : '';
    return [`${s.run.kind==='hinged' ? `${s.run.doors} hinged shutters` : `${s.run.slide} sliding doors`}, ${s.run.w} mm wide, ${V3.plinth+(+s.run.H)} mm high${s.loft.on ? (s.run.full ? ', to the ceiling' : `, a ${s.loft.h} mm loft${s.loft.shade ? ' in '+nm(s.loft.shade) : ''}`) : ''}`,
      F.glass ? `${(GLASSES[f.glass]||{}).n.toLowerCase()} glass in a ${f.frame} frame, ${nm(f.inside)} inside` : `${F.n.toLowerCase()} in ${nm(f.shade)}${pat ? ', '+pat : ''}`,
      g.boxes.some(b=>b.own.type || b.own.shade) ? 'some boxes in their own front or shade' : '',
      `${HANDLES[s.handle.kind].n.toLowerCase()}${s.handle.kind!=='push' ? ' in '+s.handle.metal : ''}${s.handle.one ? ', one a pair' : ''}`,
      s.frame.on ? `a ${nm(s.frame.mat)} frame round it` : '', s.lines.on ? `${s.lines.n} pinstripe inlays` : '',
      s.mirror.on ? `a mirror on the ${s.mirror.at==='L' ? 'left' : 'right'} end door` : '', s.ends.open!=='none' ? `${s.ends.kind==='mirror' ? 'a lit mirror niche' : 'open shelves'} at the ${s.ends.open==='L' ? 'left' : 'right'}` : '',
      s.dresser.on ? `a dresser with a${s.dresser.mirror==='oval' ? 'n oval' : ' '+s.dresser.mirror} mirror` : ''].filter(Boolean);
  }

  // ---- colour combinations (PD: "being able to serve the different fronts and facades with different colour combinations"):
  // the same wardrobe in another pair of shades and a handle finish; a part in the second shade stays in the second
  const COMBOS=[
    { id:'oak-cream', n:'Cream and oak', main:'cream', second:'oak', metal:'champagne' },
    { id:'beige-walnut', n:'Beige and walnut', main:'beige', second:'walnut', metal:'brass' },
    { id:'sage-cream', n:'Sage and cream', main:'sage', second:'cream', metal:'brass' },
    { id:'duck-cream', n:'Cream and duck egg', main:'cream', second:'duckegg', metal:'brass' },
    { id:'lilac-ivory', n:'Ivory and lilac', main:'ivory', second:'lilac', metal:'champagne' },
    { id:'forest-oak', n:'Forest and oak', main:'forest', second:'oak', metal:'brass' },
    { id:'taupe-walnut', n:'Taupe and walnut', main:'taupe', second:'walnut', metal:'gunmetal' },
    { id:'greige-teak', n:'Greige and teak', main:'greige', second:'teak', metal:'bronze' },
    { id:'blush-oak', n:'Blush and oak', main:'blush', second:'oak', metal:'champagne' },
    { id:'terra-sand', n:'Terracotta and sand', main:'terra', second:'sand', metal:'brass' },
    { id:'mink-butter', n:'Mink and butter', main:'mink', second:'butter', metal:'champagne' },
    { id:'smoke-oak', n:'Smoke and oak', main:'smoke', second:'oak', metal:'steel' },
  ];
  const WOODS=['walnut', 'oak', 'teak'], LIGHT=['cream', 'ivory', 'offwhite', 'beige', 'butter', 'sand', 'greige'];
  // a part in the fronts' shade (or a light neutral beside light fronts) takes the main colour; any other shade on a part
  // (walnut ends, an oak frame, a coloured plinth or loft) takes the second
  function recolour(s0, c){
    const s=clone(s0), main=s.front.shade;
    const map=v=>!v ? v : v===main || (LIGHT.includes(v) && LIGHT.includes(main)) ? c.main : c.second;
    if(!['mirror', 'glass'].includes(s.front.type)) s.front.shade=c.main; else s.front.inside=WOODS.includes(c.second) ? c.second : s.front.inside;
    s.front.second=c.second;
    s.loft.shade=s.loft.shade ? map(s.loft.shade) : '';
    s.run.plinth=s.run.plinth ? map(s.run.plinth) : '';
    s.ends.shade=s.ends.shade ? map(s.ends.shade) : '';
    s.boxes=s.boxes.map(b=>b && b.shade ? { ...b, shade:map(b.shade) } : b);
    if(s.frame.on) s.frame.mat=map(s.frame.mat);
    if(s.dresser.mat) s.dresser.mat=map(s.dresser.mat);
    if(s.lines.on) s.lines.mat=WOODS.includes(s.lines.mat) && !WOODS.includes(c.second) ? s.lines.mat : c.second;
    if(!WOODS.includes(s.handle.metal) && s.handle.metal!=='black') s.handle.metal=c.metal;
    return s;
  }

  // ---- PD's ten, read from his photos (14 Dec 2026) by Claude. Sizes are Claude's reading of each picture against a 9 ft
  // ceiling, fitted to V3's sizes; the shades are the nearest in the palette. Claude's reading, to be corrected by hand.
  const D=(id, name, note, o)=>({ id, name, note, by:'Claude, from PD\'s photo (14 Dec 2026)', ten:true, spec:merge(blank(), o) });
  const TEN=[
    D('W01', 'Glass, lit, walnut inside', 'Clear glass doors in dark frames to the ceiling, walnut inside lit along every shelf, drawers and hanging seen through it.',
      { wall:{ material:'taupe' }, run:{ w:2400, doors:4, H:2128, full:true }, loft:{ h:464 }, front:{ type:'glass', glass:'clear', frame:'black', inside:'walnut' }, frame:{ on:true, mat:'charcoal', w:30 }, handle:{ kind:'profile', metal:'black' }, light:{ glass:true } }),
    D('W02', 'Sliding beige gloss, walnut band', 'Two sliding doors in beige gloss with a walnut band across at handle height, pinstripes on one door, a walnut frame and rail, a gloss loft over.',
      { run:{ kind:'sliding', slide:'2', w:2100, D:600, H:2000 }, loft:{ h:528 }, front:{ type:'acrylic', shade:'beige', pattern:'band', second:'walnut', bandAt:1150, bandH:300 }, lines:{ on:true, n:8, mat:'walnut' }, frame:{ on:true, mat:'walnut', w:50, rail:true }, handle:{ kind:'bar', metal:'brass', len:260, at:1150 }, light:{ loft:false } }),
    D('W03', 'Cream with duck egg shapes, a mirror niche', 'Four cream shutters with applied arches, a capsule and quarter circles in duck egg, long brass bars, a gloss loft over with short bars, a lit mirror niche beside, a duck egg plinth.',
      { run:{ w:1800, doors:4, H:2128, plinth:'duckegg' }, loft:{ h:496, shade:'ivory', pattern:'plain' }, front:{ type:'laminate', shade:'cream', pattern:'shapes', second:'duckegg' }, handle:{ kind:'bar', metal:'brass', len:620, at:1100, loftLen:200 }, ends:{ open:'R', kind:'mirror', w:800 }, light:{ loft:true, open:true } }),
    D('W04', 'Chevron, ivory over fluted lilac', 'Four shutters split in a chevron, ivory above and fluted lilac below, a fluted lilac loft, one long bar a pair, to the ceiling.',
      { run:{ w:2000, doors:4, H:2128, full:true }, loft:{ h:496, shade:'lilac', pattern:'flutes' }, front:{ type:'laminate', shade:'ivory', pattern:'split', split:'chevron', splitAt:950, rise:260, second:'lilac', tex:'flutes' }, handle:{ kind:'bar', metal:'black', len:1150, at:1100, one:true } }),
    D('W05', 'Sage and cream mosaic, brass inlays', 'Two sliding doors in a diagonal mosaic of sage and cream with brass inlays, a loft with diagonal inlays, a lit niche over three sage drawers at the left, a line of light under the loft.',
      { run:{ kind:'sliding', slide:'2', w:1700, D:600, H:2000, plinth:'sage' }, loft:{ h:592, shade:'cream', pattern:'inlay' }, front:{ type:'laminate', shade:'sage', pattern:'mosaic', second:'cream', inlay:'brass' }, ends:{ open:'L', kind:'shelves', w:450, shelves:3, drawers:3, shade:'sage' }, handle:{ kind:'bar', metal:'brass', len:220, at:1100 }, light:{ loft:true, open:true } }),
    D('W06', 'Cream, oak frame, a glass centre', 'Six cream shutters in an oak frame with long oak bars, the middle pair in clear glass in black frames, lit, a cream loft over.',
      { run:{ w:2700, doors:6, H:2128 }, loft:{ h:432 }, front:{ type:'laminate', shade:'cream' }, boxes:[{}, { type:'glass', glass:'tinted' }], frame:{ on:true, mat:'oak', w:60 }, handle:{ kind:'bar', metal:'oak', len:1000, at:1050 }, light:{ glass:true } }),
    D('W07', 'Bronze fluted glass, lit', 'Four bronze fluted glass doors in dark frames, floor to ceiling, lit from inside: hanging, shelves and drawers seen softly.',
      { wall:{ material:'cream' }, run:{ w:2000, doors:4, H:2128, full:true }, loft:{ h:496 }, front:{ type:'glass', glass:'bronzefluted', frame:'bronze', inside:'walnut' }, handle:{ kind:'push', metal:'bronze' }, light:{ glass:true } }),
    D('W08', 'Walnut ends with drawers, a cream centre', 'Walnut boxes at both ends with three drawers under recessed edge pulls, the cream pair between with two long dark bars, to the ceiling, an oak surround.',
      { wall:{ material:'stone' }, run:{ w:2700, doors:6, H:2128, full:true, plinth:'walnut' }, loft:{ h:464 }, front:{ type:'laminate', shade:'cream' }, boxes:[{ shade:'walnut', drawers:3, handle:'edge' }, {}, { shade:'walnut', drawers:3, handle:'edge' }], frame:{ on:true, mat:'oak', w:40 }, handle:{ kind:'bar', metal:'bronze', len:1400, at:1150 } }),
    D('W09', 'Oak with cane capsules, a dresser', 'Three oak shutters with cane in capsule frames, brass bars, an oak frame, and a dresser beside: an oak panel with a floating ledge and an oval mirror.',
      { wall:{ material:'beige' }, run:{ w:1500, doors:3, H:2128 }, loft:{ on:false }, front:{ type:'laminate', shade:'oak', pattern:'cane', cane:'capsule' }, frame:{ on:true, mat:'oak', w:50 }, handle:{ kind:'bar', metal:'brass', len:420, at:1100 }, dresser:{ on:true, side:'R', w:1100, mirror:'oval', mat:'oak' } }),
    D('W10', 'Forest green shaker, brass bars', 'Three forest green shaker shutters in PU with long brass bars, a shaker loft with short bars, a crown moulding at the ceiling.',
      { wall:{ material:'lime' }, run:{ w:1500, doors:3, H:2128, crown:true }, loft:{ h:496 }, front:{ type:'pu', shade:'forest', pattern:'shaker' }, handle:{ kind:'bar', metal:'brass', len:1300, at:1100, loftLen:300 } }),
  ];

  const WDW={ V3, MATERIALS, colour, FRONTS, GLASSES, V3GLASS, PATTERNS, HANDLES, METALS, METAL, DEFAULTS, STEPS, RULES, TEN, STARTS:TEN, COMBOS, blank, merge, clone, geo, check, describe, recolour };
  root.WDW=WDW; if(typeof module!=='undefined' && module.exports) module.exports=WDW;
})(typeof window!=='undefined' ? window : globalThis);
