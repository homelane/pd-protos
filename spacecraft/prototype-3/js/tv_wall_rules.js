/* The TV wall rulebook (PD, 12 Dec 2026: "the living room ... the entire constructed system, with the back panel, the panel
   behind that, the LED lighting, the base drawers, and whatever shelves ... craft it from scratch in a structured or
   systematic manner"; "the software should not be dependent on [what HomeLane makes today]. It should basically allow for
   any kind of image").
   A TV wall is eleven layers, each a choice with its sizes: the wall, the TV (off, or on with a home screen), the panel behind
   it, the panel's surface, the flanks, the console, the storage beside it, the light, the decor, the props on and around the
   console (a soundbar, plants, books and the like, placed by rule), and what stands in front (a teapoy, drawn as an outline). A person builds one step by step, or revises one
   Claude made (the 24 references of the 11 Dec study, docs/28_reference_study.md, are Claude's), in the same form.
   Every number says where it comes from: T24 (the one fabrication drawing in the study), the study's counts, geometry,
   or assumed. Nothing here is a HomeLane standard yet. Used by tvwall.html (js/tv_wall.js). */
(function(){
  const MATERIALS={
    walnut:{ n:'Walnut veneer', c:'#7a4e2d' }, oak:{ n:'Oak veneer', c:'#b88a5a' }, teak:{ n:'Teak veneer', c:'#9a6a3a' },
    cream:{ n:'Cream PU', c:'#efe6d6' }, ivory:{ n:'Ivory duco', c:'#f3ecdf' }, mint:{ n:'Mint', c:'#cfe3d4' }, sage:{ n:'Sage', c:'#aebd9f' },
    blush:{ n:'Blush', c:'#efd6d2' }, terra:{ n:'Terracotta', c:'#c9825e' }, plaster:{ n:'Warm plaster', c:'#ddd3c4' },
    lime:{ n:'Limewash', c:'#e6dccd' }, taupe:{ n:'Taupe', c:'#bfb2a2' }, beige:{ n:'Beige', c:'#e3d6c2' }, stone:{ n:'Stone paper', c:'#d6cfc3' },
    grass:{ n:'Grasscloth', c:'#cbb98f' }, mural:{ n:'Mural wallpaper', c:'#e7d9c8' }, leaf:{ n:'Leaf-line wallpaper', c:'#e9dcc8' }, marble:{ n:'Beige marble', c:'#ebe6de' },
    quartz:{ n:'Beige quartz', c:'#e2d9cb' }, cane:{ n:'Cane', c:'#d9bf8c' }, brass:{ n:'Brass', c:'#c9a24a' }, teal:{ n:'Teal', c:'#3f7f7a' },
    oxblood:{ n:'Oxblood', c:'#6e1f1f' }, olive:{ n:'Olive', c:'#6b7a3a' }, charcoal:{ n:'Charcoal', c:'#2b2b2b' }, offwhite:{ n:'Off white', c:'#f6f4f0' },
    glass:{ n:'Clear glass', c:'#a9cfd8' }, mirror:{ n:'Mirror', c:'#cfd6da' },
  };
  const colour=m=>(MATERIALS[m]||{}).c || (/^#[0-9a-f]{6}$/i.test(m||'') ? m : '#cccccc');
  const matName=m=>(MATERIALS[m]||{}).n || (m ? 'Colour '+m : 'none');

  // 16:9 screens: a diagonal in inches to the screen's width and height in mm (geometry; bezels left out)
  const TVSIZE=inch=>({ w:Math.round(inch*25.4*16/Math.sqrt(337)), h:Math.round(inch*25.4*9/Math.sqrt(337)) });

  // each layer's sizes when it is first switched on (sources in the notes)
  const DEFAULTS={
    wall:{ w:3600, h:2700, material:'plaster', texture:'none', soffit:'none', soffitH:250 },                                      // assumed: a 12 ft living wall, 2.7 m slab to slab
    tv:{ inch:55, centre:1050, dx:0, screen:'home' },                                                                  // assumed: seated eye level about 1 m; T24 has its TV's centre at 1085
    panel:{ shape:'none', w:2200, h:2100, radius:150, bottom:0, dx:0, raised:25, material:'cream', frame:'none', frameW:60, frameMat:'walnut',
      surface:{ kind:'plain', fw:20, gap:12, inlayW:600, inlayMat:'brass', inlayCross:'none', shelf:'none', shelfAt:2300, shelfMat:'walnut', above:'same', aboveMat:'walnut' } },                                                        // T24: capsule 2200 wide, flutes 20 with 12 gaps
    flanks:{ kind:'none', shape:'rect', side:'both', place:'panel', w:450, gap:0, material:'walnut', niches:0, band:'none', bandH:400 },   // band: a band of the flanks' finish over the panel, joining them (PD's tenth, 14 Dec 2026)
    console:{ mount:'none', len:2400, h:350, d:400, lift:200, plinth:50, front:'plain', ends:'square', material:'oak', top:'', dx:0, frontMat:'', endMat:'', innerMat:'', midMat:'', insetMat:'stone', tier:'none', tierLen:2000, tierH:250, tierMat:'walnut', sections:5, endFront:'flutes', innerFront:'inset', midFront:'open' }, // T24: 2800 x 450 x 400 on a 50 plinth; a floating one 350 high, 200 off the floor, assumed
    storage:{ kind:'none', side:'right', place:'next', gap:100, w:450, count:3, y0:900, y1:2100, material:'walnut', frameMat:'walnut' }, // assumed
    ledge:{ kind:'none', at:1950, len:2600, dx:0, material:'oak' },
    overlay:{ kind:'none', shape:'rect', w:1600, h:1000, bottom:650, dx:0, raised:20, material:'marble', surface:'plain', fw:20, gap:12 },   // a panel laid on the panel behind the TV (PD, 14 Dec 2026: "add a panel over a panel"), sizes assumed   // a floating shelf over the TV, on the wall (PD's second, 14 Dec 2026), 45 thick and 250 deep, assumed
    light:{ cove:false, ceiling:false, console:false, shelves:false, wall:false, pendant:false, spots:false, tv:false, spotsN:3, wallSide:'both' },
    decor:{ kind:'none', side:'both', place:'tv', count:1, material:'brass' },
    props:{ soundbar:false, settop:false, speakers:false, plant:false, floorplant:false, vases:false, books:false, frame:false, lamp:false, bowl:false, candles:false, shelves:false, soundbarAt:'console' },   // all off to start
    front:{ kind:'none', w:1100, h:420, material:'marble' },   // a teapoy in front: drawn as an outline, not part of the wall
  };

  const opt=(v, n)=>[v, n];
  const FRONT_KINDS=[opt('plain', 'Plain'), opt('drawers', 'Drawers'), opt('flapdown', 'Flap-down door'), opt('liftup', 'Lift-up door'), opt('cane', 'Cane'), opt('flutes', 'Fluted'), opt('inset', 'Inset panel'), opt('open', 'Open')];
  const STEPS=[
    { key:'wall', title:'Wall', fields:[
      { k:'w', t:'num', label:'Width', min:1800, max:6000, step:50 }, { k:'h', t:'num', label:'Height', min:2400, max:3600, step:50 },
      { k:'material', t:'mat', label:'Finish' },
      { k:'texture', t:'choice', label:'Texture', opts:[opt('none', 'Plain'), opt('wave', 'Soft waves'), opt('flute', 'Fluted all over')] },
      { k:'soffit', t:'choice', label:'Ceiling box', opts:[opt('none', 'None'), opt('panel', 'Over the panel'), opt('wall', 'Along the wall')] },
      { k:'soffitH', t:'num', label:'Box drop', min:100, max:600, step:10, when:s=>s.soffit!=='none' } ] },
    { key:'tv', title:'TV', fields:[
      { k:'inch', t:'choice', label:'Screen', opts:[43, 50, 55, 65, 75, 85].map(i=>opt(i, i+' in')) },
      { k:'screen', t:'choice', label:'Screen', opts:[opt('off', 'Off'), opt('home', 'On: the TV\'s home screen'), opt('stream', 'On: a streaming app')] },
      { k:'centre', t:'num', label:'Centre from the floor', min:700, max:1500, step:10 },
      { k:'dx', t:'num', label:'Off the wall\'s middle', min:-1500, max:1500, step:10 } ] },
    { key:'panel', short:'Panel', title:'Panel behind the TV', kind:'shape', fields:[
      { k:'shape', t:'choice', label:'Shape', opts:[opt('none', 'None'), opt('rect', 'Rectangle'), opt('rounded', 'Rounded corners'), opt('capsule', 'Capsule'),
        opt('arch', 'Arch'), opt('halfround', 'Half round'), opt('quarter', 'Quarter round'), opt('wave', 'Wave top'), opt('blob', 'Free form'), opt('jharokha', 'Jharokha')] },
      { k:'w', t:'num', label:'Width', min:600, max:5000, step:50 }, { k:'h', t:'num', label:'Height', min:400, max:3600, step:50 },
      { k:'radius', t:'num', label:'Corner radius', min:20, max:1500, step:10, when:s=>s.shape==='rounded' },
      { k:'bottom', t:'num', label:'Bottom from the floor', min:0, max:1500, step:10 }, { k:'dx', t:'num', label:'Off the TV\'s centre', min:-1500, max:1500, step:10 },
      { k:'raised', t:'num', label:'Off the wall (minus: a recess)', min:-80, max:100, step:5 },
      { k:'material', t:'mat', label:'Finish' },
      { k:'frame', t:'choice', label:'Edge frame', opts:[opt('none', 'None'), opt('plain', 'Plain band'), opt('sawtooth', 'Sawtooth')] },
      { k:'frameW', t:'num', label:'Frame width', min:20, max:250, step:5, when:s=>s.frame!=='none' },
      { k:'frameMat', t:'mat', label:'Frame finish', when:s=>s.frame!=='none' } ] },
    { key:'surface', short:'Surface', path:['panel', 'surface'], title:'Panel surface', needs:s=>s.panel.shape!=='none', fields:[
      { k:'kind', t:'choice', label:'Surface', opts:[opt('plain', 'Plain'), opt('flutes', 'Flutes'), opt('grooves', 'Fine grooves'), opt('slats', 'Slats'), opt('rods', 'Half-round rods'), opt('cane', 'Cane'), opt('inlay', 'Metal inlay lines in a grid')] },
      { k:'fw', t:'num', label:'Flute or slat width', min:6, max:80, step:1, when:s=>!/plain|cane|inlay/.test(s.kind) },
      { k:'gap', t:'num', label:'Gap', min:0, max:40, step:1, when:s=>!/plain|cane|inlay/.test(s.kind) },
      { k:'inlayW', t:'num', label:'Panel width between the lines', min:300, max:1200, step:10, when:s=>s.kind==='inlay' },
      { k:'inlayMat', t:'mat', label:'The lines\' finish', when:s=>s.kind==='inlay' },
      { k:'inlayCross', t:'choice', label:'Across', opts:[opt('none', 'Upright lines only'), opt('one', 'One line across, two thirds up')], when:s=>s.kind==='inlay' },
      { k:'shelf', t:'choice', label:'Shelf across the panel', opts:[opt('none', 'None'), opt('shelf', 'A floating shelf')] },
      { k:'shelfAt', t:'num', label:'Shelf height', min:1200, max:3200, step:10, when:s=>s.shelf==='shelf' },
      { k:'shelfMat', t:'mat', label:'Shelf finish', when:s=>s.shelf==='shelf' },
      { k:'above', t:'choice', label:'Above the shelf', opts:[opt('same', 'The same surface'), opt('slats', 'Slats'), opt('flutes', 'Flutes'), opt('grooves', 'Fine grooves')], when:s=>s.shelf==='shelf' },
      { k:'aboveMat', t:'mat', label:'Finish above the shelf', when:s=>s.shelf==='shelf' && s.above!=='same' } ] },
    { key:'flanks', title:'Flanks', kind:'kind', fields:[
      { k:'kind', t:'choice', label:'Flanks', opts:[opt('none', 'None'), opt('flutes', 'Fluted'), opt('slats', 'Slats'), opt('rods', 'Half-round rods'), opt('cane', 'Cane'), opt('plain', 'Plain'), opt('onyx', 'Backlit onyx')] },
      { k:'shape', t:'choice', label:'Shape', opts:[opt('rect', 'Straight'), opt('capsule', 'Capsule'), opt('scurve', 'S-curved inner edge')] },
      { k:'side', t:'choice', label:'Side', opts:[opt('both', 'Both'), opt('left', 'Left'), opt('right', 'Right')] },
      { k:'place', t:'choice', label:'Where', opts:[opt('panel', 'Beside the panel'), opt('ends', 'At the wall\'s ends')] },
      { k:'w', t:'num', label:'Width', min:150, max:1500, step:10 }, { k:'gap', t:'num', label:'Gap to the panel', min:0, max:600, step:10, when:s=>s.place==='panel' },
      { k:'material', t:'mat', label:'Finish' }, { k:'niches', t:'choice', label:'Lit niches in it', opts:[0, 1, 2, 3].map(i=>opt(i, String(i))) },
      { k:'band', t:'choice', label:'Over the panel', opts:[opt('none', 'Nothing'), opt('over', 'A band joining the flanks')], when:s=>s.side==='both' },
      { k:'bandH', t:'num', label:'Band height', min:150, max:900, step:10, when:s=>s.side==='both' && s.band==='over' } ] },
    { key:'console', title:'Console', kind:'mount', fields:[
      { k:'mount', t:'choice', label:'Console', opts:[opt('none', 'None'), opt('float', 'Floating'), opt('legs', 'On legs'), opt('plinth', 'On a plinth'), opt('floor', 'Low on the floor')] },
      { k:'len', t:'num', label:'Length', min:900, max:5000, step:50 }, { k:'h', t:'num', label:'Height', min:200, max:700, step:10 },
      { k:'d', t:'num', label:'Depth', min:250, max:600, step:10 },
      { k:'lift', t:'num', label:'Off the floor', min:0, max:600, step:10, when:s=>s.mount==='float'||s.mount==='legs' },
      { k:'front', t:'choice', label:'Fronts', opts:[opt('plain', 'Plain shutters'), opt('drawers', 'Drawers'), opt('flapdown', 'Flap-down doors (hinged at the bottom)'), opt('liftup', 'Lift-up doors (hinged at the top)'), opt('cane', 'Cane'), opt('flutes', 'Fluted'), opt('inset', 'Inset panels'), opt('open', 'Open middle'), opt('mixed', 'Mixed along its length')] },
      { k:'sections', t:'choice', label:'Sections', opts:[3, 5, 7].map(i=>opt(i, String(i))), when:s=>s.front==='mixed' },
      { k:'endFront', t:'choice', label:'The two ends', opts:FRONT_KINDS, when:s=>s.front==='mixed' },
      { k:'innerFront', t:'choice', label:'Between the ends and the middle', opts:FRONT_KINDS, when:s=>s.front==='mixed' && s.sections>3 },
      { k:'midFront', t:'choice', label:'The middle', opts:FRONT_KINDS, when:s=>s.front==='mixed' },
      { k:'frontMat', t:'mat', label:'Fronts\' finish', none:'Same as the body' },
      { k:'endMat', t:'mat', label:'The ends\' finish', none:'Same as the fronts', when:s=>s.front==='mixed' },
      { k:'innerMat', t:'mat', label:'Between\'s finish', none:'Same as the fronts', when:s=>s.front==='mixed' && s.sections>3 },
      { k:'midMat', t:'mat', label:'The middle\'s finish', none:'Same as the fronts', when:s=>s.front==='mixed' },
      { k:'insetMat', t:'mat', label:'Inset finish', when:s=>s.front==='inset' || (s.front==='mixed' && [s.endFront, s.sections>3 ? s.innerFront : '', s.midFront].includes('inset')) },
      { k:'ends', t:'choice', label:'Ends', opts:[opt('square', 'Square'), opt('rounded', 'Rounded')] },
      { k:'material', t:'mat', label:'Finish' }, { k:'top', t:'mat', label:'Top', none:'Same as the body' },
      { k:'tier', t:'choice', label:'A tier on top', opts:[opt('none', 'None'), opt('open', 'An open tier')] },
      { k:'tierLen', t:'num', label:'Tier length', min:600, max:5000, step:50, when:s=>s.tier!=='none' },
      { k:'tierH', t:'num', label:'Tier height', min:120, max:500, step:10, when:s=>s.tier!=='none' },
      { k:'tierMat', t:'mat', label:'Tier finish', when:s=>s.tier!=='none' },
      { k:'dx', t:'num', label:'Off the TV\'s centre', min:-1500, max:1500, step:10 } ] },
    { key:'storage', short:'Storage', title:'Storage beside the TV', kind:'kind', fields:[
      { k:'kind', t:'choice', label:'Storage', opts:[opt('none', 'None'), opt('shelves', 'Floating shelves'), opt('glass', 'Glass shelves'), opt('niche', 'Niche tower'),
        opt('archniche', 'Arch niche tower'), opt('rodshelves', 'Shelves on rods'), opt('beadpole', 'Bead pole with shelves'), opt('glasstower', 'Glass tower, framed and lit')] },
      { k:'side', t:'choice', label:'Side', opts:[opt('both', 'Both'), opt('left', 'Left'), opt('right', 'Right')] },
      { k:'place', t:'choice', label:'Where', opts:[opt('next', 'Next to the panel'), opt('ends', 'At the wall\'s ends')] },
      { k:'gap', t:'num', label:'Gap to the panel', min:0, max:600, step:10, when:s=>s.place==='next' },
      { k:'w', t:'num', label:'Width', min:250, max:1200, step:10 }, { k:'count', t:'choice', label:'Shelves', opts:[2, 3, 4, 5].map(i=>opt(i, String(i))) },
      { k:'y0', t:'num', label:'From', min:0, max:1800, step:10 }, { k:'y1', t:'num', label:'To', min:900, max:3000, step:10 },
      { k:'material', t:'mat', label:'Finish' },
      { k:'frameMat', t:'mat', label:'Frame finish', when:s=>s.kind==='glasstower' } ] },
    { key:'ledge', short:'Ledge', title:'A shelf over the TV', kind:'kind', fields:[
      { k:'kind', t:'choice', label:'Shelf over the TV', opts:[opt('none', 'None'), opt('shelf', 'A floating shelf')] },
      { k:'at', t:'num', label:'Its top from the floor', min:1500, max:2700, step:10 }, { k:'len', t:'num', label:'Length', min:600, max:5000, step:50 },
      { k:'dx', t:'num', label:'Off the TV\'s centre', min:-1500, max:1500, step:10 }, { k:'material', t:'mat', label:'Finish' } ] },
    { key:'overlay', short:'On the panel', title:'A panel on the panel', kind:'kind', needs:s=>s.panel.shape!=='none', fields:[
      { k:'kind', t:'choice', label:'A panel on the panel', opts:[opt('none', 'None'), opt('on', 'A second panel, laid on the first')] },
      { k:'shape', t:'choice', label:'Shape', opts:[opt('rect', 'Rectangle'), opt('rounded', 'Rounded corners'), opt('capsule', 'Capsule'), opt('arch', 'Arch')] },
      { k:'w', t:'num', label:'Width', min:400, max:4000, step:50 }, { k:'h', t:'num', label:'Height', min:300, max:3000, step:50 },
      { k:'bottom', t:'num', label:'Bottom from the floor', min:0, max:2000, step:10 }, { k:'dx', t:'num', label:'Off the panel\'s centre', min:-1500, max:1500, step:10 },
      { k:'raised', t:'num', label:'Off the panel', min:10, max:80, step:5 },
      { k:'surface', t:'choice', label:'Surface', opts:[opt('plain', 'Plain'), opt('flutes', 'Flutes'), opt('grooves', 'Fine grooves'), opt('slats', 'Slats')] },
      { k:'fw', t:'num', label:'Flute or slat width', min:6, max:80, step:1, when:s=>s.surface!=='plain' }, { k:'gap', t:'num', label:'Gap', min:0, max:40, step:1, when:s=>s.surface!=='plain' },
      { k:'material', t:'mat', label:'Finish' } ] },
    { key:'light', title:'Light', fields:[
      { k:'on', t:'flags', label:'Lights', opts:[opt('cove', 'LED cove on the panel'), opt('ceiling', 'Ceiling cove'), opt('console', 'Glow under the console'),
        opt('shelves', 'LED under shelves and niches'), opt('wall', 'Wall lights'), opt('pendant', 'Pendant'), opt('spots', 'Spots from the ceiling'), opt('tv', 'A glow behind the TV')] },
      { k:'wallSide', t:'choice', label:'Wall lights', opts:[opt('both', 'Both sides'), opt('left', 'Left'), opt('right', 'Right')], when:s=>s.wall },
      { k:'spotsN', t:'choice', label:'Spots', opts:[1, 2, 3, 4].map(i=>opt(i, String(i))), when:s=>s.spots } ] },
    { key:'decor', title:'Decor', kind:'kind', fields:[
      { k:'kind', t:'choice', label:'Decor', opts:[opt('none', 'None'), opt('strings', 'Bead strings'), opt('chains', 'Bell chains'), opt('columns', 'Bead columns'),
        opt('mobile', 'Bead mobile'), opt('rodbeads', 'Rods with turned beads'), opt('mirror', 'Pebble mirror'), opt('rings', 'Lit rings on a line')] },
      { k:'side', t:'choice', label:'Side', opts:[opt('both', 'Both'), opt('left', 'Left'), opt('right', 'Right')] },
      { k:'place', t:'choice', label:'Where', opts:[opt('tv', 'Beside the TV'), opt('gap', 'Between the panel and the flanks'), opt('ends', 'At the wall\'s ends')] },
      { k:'count', t:'choice', label:'How many a side', opts:[1, 2, 3].map(i=>opt(i, String(i))) },
      { k:'material', t:'mat', label:'Finish' } ] },
    { key:'props', short:'Props', title:'Props on and around the console', fields:[
      { k:'on', t:'flags', label:'Props', opts:[opt('soundbar', 'Soundbar'), opt('settop', 'Set-top box'), opt('speakers', 'Tower speakers'), opt('plant', 'A plant on the console'),
        opt('floorplant', 'A tall plant on the floor'), opt('vases', 'Vases with dried stems'), opt('books', 'Stacked books'), opt('frame', 'A photo frame'), opt('lamp', 'A table lamp'), opt('bowl', 'A decor bowl'), opt('candles', 'Candles'), opt('shelves', 'Decor on the shelves')] },
      { k:'soundbarAt', t:'choice', label:'The soundbar', opts:[opt('console', 'On the console'), opt('wall', 'On the wall under the TV')], when:s=>s.soundbar } ] },
    { key:'front', short:'In front', title:'In front of the wall', kind:'kind', fields:[
      { k:'kind', t:'choice', label:'Teapoy', opts:[opt('none', 'None'), opt('round', 'Round'), opt('oval', 'Oval'), opt('rect', 'Rectangular')] },
      { k:'w', t:'num', label:'Width', min:500, max:1800, step:50 }, { k:'h', t:'num', label:'Height', min:300, max:550, step:10 },
      { k:'material', t:'mat', label:'Top' } ] },
  ];

  const clone=o=>JSON.parse(JSON.stringify(o));
  function merge(a, b){ const o=clone(a); Object.keys(b||{}).forEach(k=>{ o[k]=(b[k]&&typeof b[k]==='object'&&!Array.isArray(b[k])&&o[k]&&typeof o[k]==='object') ? merge(o[k], b[k]) : b[k]; }); return o; }
  const blank=()=>clone(DEFAULTS);

  // ---- where everything sits, in mm from the wall's bottom left
  const sides=s=>s==='both' ? ['l', 'r'] : [s==='left' ? 'l' : 'r'];
  function geo(s){
    const W=s.wall.w, H=s.wall.h, cx=W/2+(+s.tv.dx||0), g={ W, H, cx, flanks:[], storage:[], decor:[], lamps:[] }, sw=s.wall;
    const c=s.console;
    if(c.mount!=='none'){ const y0=c.mount==='floor' ? 0 : c.mount==='plinth' ? c.plinth : c.lift, x=cx+(+c.dx||0); g.console={ x0:x-c.len/2, x1:x+c.len/2, y0, y1:y0+c.h };
      if(c.tier && c.tier!=='none'){ const L=Math.min(+c.tierLen, +c.len); g.tier={ x0:x-L/2, x1:x+L/2, y0:g.console.y1, y1:g.console.y1+(+c.tierH) }; } }   // an open tier sits on the console
    const ct=g.tier ? g.tier.y1 : g.console ? g.console.y1 : 0, sz=TVSIZE(+s.tv.inch);
    g.tv={ x0:cx-sz.w/2, x1:cx+sz.w/2, y0:s.tv.centre-sz.h/2, y1:s.tv.centre+sz.h/2, w:sz.w, h:sz.h }; g.consoleTop=ct;
    const p=s.panel;
    if(p.shape!=='none'){ const h=p.shape==='halfround' ? p.w/2 : p.h, x=cx+(+p.dx||0); g.panel={ x0:x-p.w/2, x1:x+p.w/2, y0:+p.bottom, y1:+p.bottom+h, radius:+p.radius||150 };
      if(p.surface.shelf==='shelf'){ const y=+p.surface.shelfAt; g.shelf={ x0:g.panel.x0, x1:g.panel.x1, y0:y-45, y1:y }; }
      const ov=s.overlay; if(ov && ov.kind!=='none'){ const ox=x+(+ov.dx||0); g.overlay={ x0:ox-ov.w/2, x1:ox+ov.w/2, y0:+ov.bottom, y1:+ov.bottom+(+ov.h), radius:120 }; } }   // a 45 mm floating shelf across the panel
    if(sw.soffit && sw.soffit!=='none'){ const over=sw.soffit==='panel' && g.panel; g.soffit={ x0:over ? g.panel.x0 : 0, x1:over ? g.panel.x1 : W, y0:H-(+sw.soffitH), y1:H }; }
    g.ceilingAt=x=>g.soffit && x>=g.soffit.x0 && x<=g.soffit.x1 ? g.soffit.y0 : H;
    const f=s.flanks;
    if(f.kind!=='none') sides(f.side).forEach(sd=>{
      let x0, x1; if(f.place==='ends'){ x0=sd==='l' ? 0 : W-f.w; x1=x0+f.w; }
      else { const edge=g.panel ? (sd==='l' ? g.panel.x0 : g.panel.x1) : (sd==='l' ? g.tv.x0-200 : g.tv.x1+200);
        if(sd==='l'){ x1=edge-f.gap; x0=x1-f.w; } else { x0=edge+f.gap; x1=x0+f.w; } }
      g.flanks.push({ sd, x0, x1, y0:0, y1:H }); });
    if(f.kind!=='none' && f.side==='both' && f.band==='over' && g.flanks.length===2){ const [l, r]=g.flanks; g.band={ x0:l.x0, x1:r.x1, y0:H-(+f.bandH), y1:H }; }   // the band joins the flanks over the panel
    const lg=s.ledge;
    if(lg && lg.kind!=='none'){ const x=cx+(+lg.dx||0), L=Math.min(+lg.len, W); g.ledge={ x0:Math.max(0, x-L/2), x1:Math.min(W, x+L/2), y0:+lg.at-45, y1:+lg.at }; }
    const st=s.storage;
    if(st.kind!=='none') sides(st.side).forEach(sd=>{
      let x0, x1;
      if(st.place==='ends'){ x0=sd==='l' ? 0 : W-st.w; x1=x0+st.w; }
      else { const xs=[g.tv[sd==='l' ? 'x0' : 'x1']+(sd==='l' ? -150 : 150)];
        if(g.panel) xs.push(g.panel[sd==='l' ? 'x0' : 'x1']); g.flanks.filter(q=>q.sd===sd).forEach(q=>xs.push(q[sd==='l' ? 'x0' : 'x1']));
        const gp=st.gap==null ? 100 : +st.gap, edge=sd==='l' ? Math.min(...xs)-gp : Math.max(...xs)+gp; if(sd==='l'){ x1=edge; x0=x1-st.w; } else { x0=edge; x1=x0+st.w; } }
      const full=st.kind==='rodshelves'||st.kind==='beadpole';
      g.storage.push({ sd, x0, x1, y0:full ? 0 : +st.y0, y1:full ? H : +st.y1 }); });
    const d=s.decor;
    if(d.kind!=='none') sides(d.side).forEach(sd=>{
      for(let i=0;i<d.count;i++){
        const step=d.kind==='columns' ? 180 : 220, off=i*step;
        const e=d.kind==='mirror' ? 450 : d.kind==='rings' ? 330 : 150, out=sd==='l' ? -1 : 1, fl=g.flanks.find(q=>q.sd===sd && s.flanks.place==='panel'), pe=g.panel ? g.panel[sd==='l' ? 'x0' : 'x1'] : null;
        const x=d.place==='ends' ? (sd==='l' ? e+off : W-e-off)
          : d.place==='gap' && pe!=null ? (fl ? (pe+fl[sd==='l' ? 'x1' : 'x0'])/2 : pe+out*100)+out*off   // in the gap between the panel's edge and the flank's inner edge, else just outside the panel
          : (sd==='l' ? g.tv.x0-e-60-off : g.tv.x1+e+60+off);
        const hw=d.kind==='mirror' ? 300 : d.kind==='rings' ? 260 : 60; g.decor.push({ sd, x, x0:x-hw, x1:x+hw }); } });
    if(s.light.wall) sides(s.light.wallSide||'both').forEach(sd=>{ const x=g.panel ? g.panel[sd==='l' ? 'x0' : 'x1']+(sd==='l' ? -180 : 180) : g.tv[sd==='l' ? 'x0' : 'x1']+(sd==='l' ? -250 : 250);
      g.lamps.push({ sd, x0:x-160, x1:x+160, y0:1590, y1:1910 }); });   // a wall light's glow, 160 mm round it at 1750
    const fr=s.front; if(fr && fr.kind!=='none') g.front={ x0:cx-fr.w/2, x1:cx+fr.w/2, y0:0, y1:+fr.h };
    placeProps(s, g);
    return g;
  }

  // ---- props, placed by rule (sizes assumed: typical retail pieces, front view in mm). The soundbar sits
  // under the TV's middle (the soundbar on the console's top or tier, or on the wall 40 under the TV); the table pieces stand
  // on the console's top from its ends inwards (lamp, books, frame, vases on the left; plant, candles, bowl, then the set-top box on the right);
  // tower speakers stand on the floor just outside the console, a tall plant beyond them. A piece that would run into the
  // TV, the storage, the flanks or another piece, or has nothing to stand on, is left out and named (rule tv.props.room).
  const PROP={ soundbar:{ h:75, n:'the soundbar' }, settop:{ w:210, h:45, n:'the set-top box' }, speakers:{ w:260, h:1000, n:'the tower speakers' },
    plant:{ w:260, h:430, n:'the plant' }, floorplant:{ w:520, h:1500, n:'the floor plant' }, vases:{ w:280, h:560, n:'the vases' }, books:{ w:280, h:220, n:'the books' },
    frame:{ w:210, h:270, n:'the photo frame' }, lamp:{ w:300, h:560, n:'the table lamp' }, bowl:{ w:320, h:170, n:'the bowl' }, candles:{ w:240, h:250, n:'the candles' } };
  function placeProps(s, g){
    const pr=s.props||{}; g.props=[]; g.propsSkipped=[];
    const hit=b=>[g.tv, ...g.storage, ...g.flanks.map(q=>({ ...q, y0:0 })), ...g.props].some(q=>q && b.x0<q.x1-1 && b.x1>q.x0+1 && b.y0<q.y1-1 && b.y1>q.y0+1) || b.x0<0 || b.x1>g.W || b.y1>g.H;
    const put=(k, b)=>{ if(hit(b)){ g.propsSkipped.push(PROP[k].n); return false; } g.props.push({ k, ...b }); return true; };
    const c=g.console, t=g.tier, cx=(g.tv.x0+g.tv.x1)/2;
    // what the table pieces stand on: the console's top, and the tier's top where there is one
    const tops=!c ? [] : t ? [{ x0:c.x0, x1:t.x0, y:c.y1 }, { x0:t.x0, x1:t.x1, y:t.y1 }, { x0:t.x1, x1:c.x1, y:c.y1 }] : [{ x0:c.x0, x1:c.x1, y:c.y1 }];
    const topAt=(x0, x1)=>tops.find(q=>x0>=q.x0+40 && x1<=q.x1-40);
    let mid=null;
    if(pr.soundbar){ const w=Math.max(600, Math.min(1100, Math.round(g.tv.w*0.75/10)*10)), h=PROP.soundbar.h;
      if(pr.soundbarAt==='wall'){ const b={ x0:cx-w/2, x1:cx+w/2, y1:g.tv.y0-40, y0:g.tv.y0-40-h }; g.props.push({ k:'soundbar', ...b, wall:true }); mid=b; }
      else { const q=topAt(cx-w/2, cx+w/2); if(!q) g.propsSkipped.push(c ? 'the soundbar (the console is too short)' : 'the soundbar (no console to stand on)');
        else { const b={ x0:cx-w/2, x1:cx+w/2, y0:q.y, y1:q.y+h }; g.props.push({ k:'soundbar', ...b }); mid=b; } } }   // a soundbar touching the TV is the must rule's to say
    // table pieces, from each end inwards; the middle (under the TV) is left clear
    const keepOff=mid && !mid.wall ? mid : { x0:cx-150, x1:cx+150 };
    [['l', ['lamp', 'books', 'frame', 'vases']], ['r', ['plant', 'candles', 'bowl', 'settop']]].forEach(([sd, ks])=>{
      let cur=c ? (sd==='l' ? c.x0+60 : c.x1-60) : 0;
      ks.filter(k=>pr[k]).forEach(k=>{ const P=PROP[k];
        if(!c){ g.propsSkipped.push(P.n+' (no console to stand on)'); return; }
        for(;;){ const x0=sd==='l' ? cur : cur-P.w, x1=x0+P.w;
          if(sd==='l' ? x1>keepOff.x0-60 : x0<keepOff.x1+60){ g.propsSkipped.push(P.n); return; }
          const q=topAt(x0, x1), b=q && { x0, x1, y0:q.y, y1:q.y+P.h };
          if(b && !hit(b)){ g.props.push({ k, ...b }); cur=sd==='l' ? x1+50 : x0-50; return; }
          cur+=sd==='l' ? 10 : -10; } }); });
    // floor pieces just outside the console (or the TV), the speakers first, the plant beyond
    const edge=sd=>c ? (sd==='l' ? c.x0 : c.x1) : (sd==='l' ? g.tv.x0-150 : g.tv.x1+150);
    const floor={ l:edge('l')-60, r:edge('r')+60 };
    if(pr.speakers){ const P=PROP.speakers, L={ x0:floor.l-P.w, x1:floor.l, y0:0, y1:P.h }, Rr={ x0:floor.r, x1:floor.r+P.w, y0:0, y1:P.h };
      if(hit(L) || hit(Rr)) g.propsSkipped.push(P.n); else { g.props.push({ k:'speakers', ...L }, { k:'speakers', ...Rr }); floor.l=L.x0-80; floor.r=Rr.x1+80; } }
    if(pr.floorplant){ const P=PROP.floorplant, L={ x0:floor.l-P.w, x1:floor.l, y0:0, y1:P.h }, Rr={ x0:floor.r, x1:floor.r+P.w, y0:0, y1:P.h };
      if(!hit(L)) g.props.push({ k:'floorplant', ...L }); else if(!hit(Rr)) g.props.push({ k:'floorplant', ...Rr }); else g.propsSkipped.push(P.n); }
    if(pr.shelves) dressShelves(s, g);
  }

  // ---- the shelves a wall has, each a surface (x0..x1 at height y) with the room above it (clear), worked out as the
  // builder draws them (js/tv_wall.js, storage): niches and arched niches, shelves on rods or a bead pole, open and glass
  // shelves, a glass tower's glass shelves, and the floating shelf across the panel. Change one with the other.
  function shelvesOf(s, g){
    const st=s.storage, n=+st.count, out=[];
    g.storage.forEach(q=>{ const span=q.y1-q.y0, w=q.x1-q.x0;
      if(st.kind==='niche' || st.kind==='archniche'){ const top=st.kind==='archniche' ? q.y1-w/2 : q.y1;
        for(let i=0;i<n;i++){ const h=(top-q.y0-60)/n, y0=q.y0+30+i*h; out.push({ x0:q.x0+50, x1:q.x1-50, y:y0+20, clear:h-40, sd:q.sd }); } }
      else if(st.kind==='rodshelves' || st.kind==='beadpole'){ const gap=1300/Math.max(1, n-1||1);
        for(let i=0;i<n;i++){ const y=900+i*gap, off=st.kind==='beadpole' ? (i%2 ? 120 : -120) : 0; out.push({ x0:q.x0+off, x1:q.x1+off, y:y+40, clear:i<n-1 ? gap-40 : 450, sd:q.sd }); } }
      else if(st.kind==='glasstower'){ const fw=40, y0=q.y0+fw, y1=q.y1-fw, h=(y1-y0)/n;
        for(let i=0;i<n;i++) out.push({ x0:q.x0+fw+14, x1:q.x1-fw-14, y:y0+i*h+(i ? 14 : 0), clear:h-(i ? 14 : 0), sd:q.sd }); }
      else if(st.kind!=='none'){ const t=st.kind==='glass' ? 18 : 40, gap=span/Math.max(1, n-1);
        for(let i=0;i<n;i++){ const y=q.y0+i*gap; out.push({ x0:q.x0, x1:q.x1, y:y+t, clear:i<n-1 ? gap-t : Math.min(450, g.H-y-t), sd:q.sd }); } } });
    if(g.shelf){ const y=g.shelf.y1, x=(g.shelf.x0+g.shelf.x1)/2; out.push({ x0:g.shelf.x0, x1:g.shelf.x1, y, clear:Math.min(450, g.ceilingAt(x)-y-30), panel:true }); }
    return out.filter(q=>q.clear>=120 && q.x1-q.x0>=180);
  }
  // decor on the shelves: the small pieces picked for the console (or, with none picked, all of them) in turn, one or two to a
  // shelf (left and right, as a stylist leaves air), each shrunk to its shelf's room (never under 45%, never over its size).
  // A piece the console had no room for is on a shelf now, so it is no longer named as left out.
  const SHELF_KINDS=['vases', 'books', 'plant', 'bowl', 'frame', 'candles'];
  function dressShelves(s, g){
    const pr=s.props, picked=SHELF_KINDS.filter(k=>pr[k]), turn=picked.length ? picked : SHELF_KINDS, placed=new Set();
    let at=0; g.shelfProps=0;
    shelvesOf(s, g).forEach((q, qi)=>{
      const w=q.x1-q.x0-60, two=w>=(q.panel ? 1200 : 520), slots=q.panel ? ['l', 'r'] : two ? (qi%2 ? ['r', 'l'] : ['l', 'r']) : ['c'];
      slots.forEach((sl, j)=>{ if(q.panel && !two && j) return;
        for(let tries=0;tries<turn.length;tries++){ const k=turn[(at+tries)%turn.length], P=PROP[k], room=sl==='c' ? w : w/2-30;
          const sc=Math.min(1, (q.clear*0.85)/P.h, room/P.w); if(sc<0.45) continue;
          const bw=P.w*sc, bh=P.h*sc, x0=sl==='l' ? q.x0+30 : sl==='r' ? q.x1-30-bw : (q.x0+q.x1-bw)/2;
          g.props.push({ k, x0, x1:x0+bw, y0:q.y, y1:q.y+bh, sc, shelf:true }); placed.add(k); g.shelfProps++; at+=tries+1; return; } }); });
    g.propsSkipped=g.propsSkipped.filter(n=>!SHELF_KINDS.some(k=>placed.has(k) && (n===PROP[k].n || n.startsWith(PROP[k].n+' ('))));
    if(!g.shelfProps) g.propsSkipped.push('decor on the shelves (no shelves with room)');
  }

  // ---- the rules: must (it can't be made or used so) or good (a good wall has it); each with its source
  const overlaps=(a, b)=>a.x0<b.x1-1 && b.x0<a.x1-1;
  const RULES=[
    { id:'tv.wall.fit', level:'must', src:'geometry', text:'Everything fits on the wall', test:(s, g)=>{
      const out=[]; const all=[['the TV', g.tv], ['the panel', g.panel], ['the console', g.console], ['the console\'s tier', g.tier]].concat(g.flanks.map(q=>['a flank', q]), g.storage.map(q=>['the storage', q]), g.decor.map(q=>['the decor', q]));
      all.forEach(([n, b])=>{ if(b && (b.x0< -1 || b.x1>g.W+1 || (b.y1||0)>g.H+1)) out.push(n); }); return out.length ? 'Off the wall: '+[...new Set(out)].join(', ') : null; } },
    { id:'tv.overlap', level:'must', src:'geometry', text:'The panel, flanks and storage don\'t run into each other', test:(s, g)=>{
      const L=[g.panel && ['the panel', g.panel]].filter(Boolean).concat(g.flanks.map(q=>['the '+(q.sd==='l' ? 'left' : 'right')+' flank', q]), g.storage.map(q=>['the '+(q.sd==='l' ? 'left' : 'right')+' storage', q]));
      for(let i=0;i<L.length;i++) for(let j=i+1;j<L.length;j++){ const a=L[i][1], b=L[j][1]; if(overlaps(a, b) && a.y0<b.y1 && b.y0<a.y1) return L[i][0]+' runs into '+L[j][0]; } return null; } },
    { id:'tv.above.console', level:'must', src:'assumed (T24 leaves 170)', text:'The TV clears the console by 100 mm at least', test:(s, g)=>{
      if(!g.console) return null; const gap=Math.round(g.tv.y0-g.consoleTop); return gap<100 ? `${gap} mm between the console's top and the TV` : null; } },
    { id:'tv.eye', level:'good', src:'assumed', text:'The TV\'s centre sits 950 to 1200 mm from the floor, for a sofa', test:s=>(s.tv.centre<950||s.tv.centre>1200) ? `Its centre is at ${s.tv.centre} mm` : null },
    { id:'tv.panel.margin', level:'good', src:'T24 leaves 375 a side', text:'The panel shows 150 mm round the TV at least', test:(s, g)=>{
      if(!g.panel) return null; const m=Math.min(g.tv.x0-g.panel.x0, g.panel.x1-g.tv.x1, g.panel.y1-g.tv.y1); return m<150 ? `${Math.round(m)} mm at the tightest` : null; } },
    { id:'tv.panel.ceiling', level:'must', src:'geometry', text:'The panel stops under the ceiling', test:(s, g)=>{ if(!g.panel) return null; const top=Math.min(g.ceilingAt(g.panel.x0), g.ceilingAt(g.panel.x1), g.ceilingAt((g.panel.x0+g.panel.x1)/2)), cove=s.light.ceiling && top===g.H; return g.panel.y1>top-(cove ? 150 : 0) ? `It reaches ${Math.round(g.panel.y1)} mm${top<g.H ? ', into the ceiling box' : cove ? ', into the ceiling cove' : ''}` : null; } },
    { id:'tv.cove.raised', level:'must', src:'T24 (a 20 mm cove)', text:'An LED cove needs the panel off the wall or set in, 20 mm at least', test:s=>s.light.cove && (s.panel.shape==='none' || Math.abs(s.panel.raised)<20) ? (s.panel.shape==='none' ? 'There is no panel to light' : `The panel is ${s.panel.raised} mm off the wall`) : null },
    { id:'tv.console.len', level:'good', src:'assumed', text:'The console is as long as the TV is wide, at least', test:(s, g)=>g.console && (g.console.x1-g.console.x0)<g.tv.w ? `${s.console.len} mm under a ${g.tv.w} mm TV` : null },
    { id:'tv.console.depth', level:'good', src:'T24 400; assumed band', text:'The console is 350 to 450 mm deep', test:s=>s.console.mount!=='none' && (s.console.d<350||s.console.d>450) ? `${s.console.d} mm deep` : null },
    { id:'tv.console.fronts', level:'good', src:'assumed', text:'No console front over 600 mm wide', test:s=>{ if(s.console.mount==='none') return null; const n=fronts(s.console); if([...Array(n).keys()].every(i=>frontAt(s.console, i, n)==='open')) return null; return s.console.len/n>600 ? `${n} fronts of ${Math.round(s.console.len/n)} mm` : null; } },
    { id:'tv.flutes', level:'good', src:'study: 10 to 40 mm in 16 walls', text:'Flutes and slats 10 to 40 mm wide', test:s=>{ const f=s.panel.surface; return s.panel.shape!=='none' && /flutes|slats|rods|grooves/.test(f.kind) && (f.fw<10||f.fw>40) ? `${f.fw} mm` : null; } },
    { id:'tv.shelf.inside', level:'must', src:'geometry', text:'A shelf across the panel sits on the panel', test:(s, g)=>g.shelf && (g.shelf.y1>g.panel.y1 || g.shelf.y0<g.panel.y0+100) ? `The shelf at ${Math.round(g.shelf.y1)} mm is off the panel (${Math.round(g.panel.y0)} to ${Math.round(g.panel.y1)})` : null },
    { id:'tv.shelf.clear', level:'good', src:'assumed', text:'A shelf across the panel clears the TV by 150 mm', test:(s, g)=>g.shelf && g.shelf.y0-g.tv.y1<150 ? `${Math.round(g.shelf.y0-g.tv.y1)} mm over the TV` : null },
    { id:'tv.ledge.clear', level:'must', src:'PD, 14 Dec 2026: "always has to be around the TV and not covering the TV"; 150 mm assumed', text:'A shelf over the TV clears it by 150 mm', test:(s, g)=>g.ledge && g.ledge.y0-g.tv.y1<150 ? `${Math.round(g.ledge.y0-g.tv.y1)} mm over the TV` : null },
    { id:'tv.ledge.storage', level:'good', src:'geometry', text:'A shelf over the TV stops at the storage', test:(s, g)=>{ const q=g.ledge && g.storage.find(t=>overlaps(g.ledge, t) && g.ledge.y0<t.y1 && g.ledge.y1>t.y0); return q ? `It runs into the ${q.sd==='l' ? 'left' : 'right'} storage` : null; } },
    { id:'tv.tier.len', level:'good', src:'assumed', text:'An open tier is as long as the TV is wide, at least', test:(s, g)=>g.tier && g.tier.x1-g.tier.x0<g.tv.w ? `${Math.round(g.tier.x1-g.tier.x0)} mm under a ${g.tv.w} mm TV` : null },
    { id:'tv.soundbar.clear', level:'must', src:'geometry', text:'The soundbar clears the TV and the console', test:(s, g)=>{ const b=g.props.find(q=>q.k==='soundbar'); if(!b) return null;
      if(b.y1>g.tv.y0-10) return `It reaches ${Math.round(b.y1)} mm, under a TV starting at ${Math.round(g.tv.y0)}: lift the TV or hang the soundbar on the wall`;
      return b.wall && g.console && b.y0<g.consoleTop+20 ? 'On the wall it comes down onto the console: lift the TV' : null; } },
    { id:'tv.props.room', level:'good', src:'assumed', text:'Every prop picked has room', test:(s, g)=>g.propsSkipped.length ? 'No room for '+[...new Set(g.propsSkipped)].join(', ') : null },
    { id:'tv.lights.clear', level:'good', src:'geometry', text:'A wall light keeps off the storage', test:(s, g)=>{ const q=g.lamps.find(l=>g.storage.some(t=>l.x0<t.x1 && l.x1>t.x0 && l.y0<t.y1 && l.y1>t.y0)); return q ? `The ${q.sd==='l' ? 'left' : 'right'} wall light lands on the storage` : null; } },
    { id:'tv.decor.clear', level:'good', src:'assumed', text:'Hanging decor clears the TV by 100 mm', test:(s, g)=>{ const d=g.decor.find(q=>q.x1>g.tv.x0-100 && q.x0<g.tv.x1+100); return d ? 'It hangs over the TV\'s edge' : null; } },
    { id:'tv.overlay.inside', level:'must', src:'geometry', text:'A panel on the panel stays on it', test:(s, g)=>{ if(s.overlay && s.overlay.kind!=='none' && !g.panel) return 'There is no panel behind the TV to lay it on'; const o=g.overlay; if(!o) return null; const p=g.panel; return !p || o.x0<p.x0-1 || o.x1>p.x1+1 || o.y0<p.y0-1 || o.y1>p.y1+1 ? 'It runs off the panel under it' : null; } },
    { id:'tv.reach', level:'good', src:'assumed', text:'Shelves and niches stop at 2100 mm, in reach', test:s=>s.storage.kind!=='none' && !/rodshelves|beadpole/.test(s.storage.kind) && s.storage.y1>2100 ? `The top is at ${s.storage.y1} mm` : null },
  ];
  const fronts=c=>{ if(c.front==='mixed') return +c.sections||5; const n=Math.max(2, Math.ceil(c.len/600)); return c.front==='open' && n%2===0 ? n+1 : n; };   // an open middle needs an odd count
  // which front a console section i of n carries: one kind all along, an open middle among plain ones, or mixed (the two ends, between, the middle)
  // the finish of console section i of n: a mixed console's part finish, else the fronts' finish ('' means the body's)
  const frontMatAt=(c, i, n)=>(c.front==='mixed' ? (i===0||i===n-1 ? c.endMat : i===Math.floor(n/2) ? c.midMat : c.innerMat) : '') || c.frontMat || '';
  const frontAt=(c, i, n)=>c.front==='mixed' ? (i===0||i===n-1 ? c.endFront : i===Math.floor(n/2) ? c.midFront : c.innerFront) : c.front==='open' ? (i===Math.floor(n/2) ? 'open' : 'plain') : c.front;
  const check=s=>{ const g=geo(s); return RULES.map(r=>{ let why=null; try{ why=r.test(s, g); }catch(e){ why='Could not check: '+e.message; } return { id:r.id, level:r.level, src:r.src, text:r.text, ok:!why, why }; }); };

  // ---- a layer's signature: what makes two walls look alike in that layer (shape, kind and finish, not every mm)
  function sig(s, key){
    const p=s.panel, f=s.flanks, c=s.console, st=s.storage, d=s.decor;
    return ({
      wall:()=>[s.wall.material, s.wall.texture, s.wall.soffit||'none'], tv:()=>[s.tv.inch],
      panel:()=>p.shape==='none' ? ['none'] : [p.shape, p.material, p.frame], surface:()=>p.shape==='none' ? ['none'] : [p.surface.kind, p.surface.shelf==='shelf' ? 'shelf-'+p.surface.above : ''].filter(Boolean),
      flanks:()=>f.kind==='none' ? ['none'] : [f.kind, f.shape, f.side, f.material, f.band==='over' && f.side==='both' ? 'band' : ''].filter(Boolean), console:()=>c.mount==='none' ? ['none'] : [c.mount, c.front==='mixed' ? ['mixed', c.endFront+(c.endMat ? ':'+c.endMat : ''), c.sections>3 ? c.innerFront+(c.innerMat ? ':'+c.innerMat : '') : '', c.midFront+(c.midMat ? ':'+c.midMat : '')].filter(Boolean).join('-') : c.front, c.ends, c.material, c.tier && c.tier!=='none' ? 'tier-'+c.tier : ''].filter(Boolean),
      storage:()=>st.kind==='none' ? ['none'] : [st.kind, st.side], light:()=>['cove', 'ceiling', 'console', 'shelves', 'wall', 'pendant', 'spots', 'tv'].filter(k=>s.light[k]).map(k=>k==='wall' && (s.light.wallSide||'both')!=='both' ? 'wall-'+s.light.wallSide : k),
      ledge:()=>!s.ledge || s.ledge.kind==='none' ? ['none'] : [s.ledge.kind, s.ledge.material],
      overlay:()=>!s.overlay || s.overlay.kind==='none' ? ['none'] : [s.overlay.shape, s.overlay.surface, s.overlay.material],
      decor:()=>d.kind==='none' ? ['none'] : [d.kind, d.side, d.material],
      props:()=>{ const on=[...Object.keys(PROP), 'shelves'].filter(k=>(s.props||{})[k]); return on.length ? on.map(k=>k==='soundbar' && s.props.soundbarAt==='wall' ? 'soundbar-wall' : k) : ['none']; },
      front:()=>!s.front || s.front.kind==='none' ? ['none'] : [s.front.kind, s.front.material],
    }[key])().join('|');
  }

  // ---- every field by its path ('panel.w', 'panel.surface.kind'), for cleaning a wall and saying what changed
  const FIELD={}; STEPS.forEach(st=>st.fields.forEach(f=>{ if(f.t==='flags') f.opts.forEach(([v, n])=>{ FIELD[st.key+'.'+v]={ t:'flag', label:n, layer:st }; }); else FIELD[(st.path ? st.path.join('.') : st.key)+'.'+f.k]={ ...f, layer:st }; }));
  const getP=(o, p)=>p.split('.').reduce((a, k)=>a==null ? a : a[k], o);
  const setP=(o, p, v)=>{ const k=p.split('.'), last=k.pop(); k.reduce((a, x)=>a[x], o)[last]=v; };
  const snap=(f, v)=>Math.max(f.min, Math.min(f.max, Math.round(v/f.step)*f.step));
  // a size a person sets on a laid wall is kept above its least, never cut to a top (PD, 15 Dec 2026: free editing)
  const snapFree=(f, v)=>Math.max(f.min, Math.round(v/f.step)*f.step);
  // a wall from anywhere (Claude's reading, an old save) made whole and inside the form: a choice it doesn't offer, a number
  // out of range or a finish it doesn't know goes back to the default or the nearest it allows
  function clean(spec){
    const s=merge(blank(), spec||{});
    Object.keys(FIELD).forEach(p=>{ const f=FIELD[p], v=getP(s, p), d=getP(DEFAULTS, p);
      if(f.t==='flag') setP(s, p, v===true);
      // a size is kept above its least only: a person's wider or taller part stays as set (PD, 15 Dec 2026: free editing)
      else if(f.t==='num') setP(s, p, Number.isFinite(+v) && v!=='' && v!==null ? Math.max(f.min, +v) : d);
      else if(f.t==='choice'){ const o=f.opts.find(([x])=>String(x)===String(v)); setP(s, p, o ? o[0] : d); }
      else if(f.t==='mat') setP(s, p, v==='' && f.none ? '' : (MATERIALS[v] || /^#[0-9a-f]{6}$/i.test(v||'')) ? v : d); });
    return s;
  }
  // what changed between two walls, in the form's own words
  function describe(a, b){
    const show=(f, v)=>f.t==='flag' ? (v ? 'on' : 'off') : f.t==='choice' ? ((f.opts.find(([x])=>String(x)===String(v))||[0, v])[1]) : f.t==='mat' ? (v ? matName(v) : f.none||'none') : v;
    const on=(p, o)=>{ const f=FIELD[p], st=f.layer, L=st.path ? getP(o, st.path.join('.')) : o[st.key], kind=st.kind;   // a field that shows in the form for this wall
      if(st.needs && !st.needs(o)) return false; if(kind && L[kind]==='none' && f.k!==kind) return false; return !f.when || !!f.when(L); };
    return Object.keys(FIELD).filter(p=>String(getP(a, p))!==String(getP(b, p)) && (on(p, b) || (FIELD[p].k===FIELD[p].layer.kind && on(p, a)))).map(p=>{ const f=FIELD[p]; return { path:p, text:`${f.layer.title} · ${f.label}: ${show(f, getP(a, p))} → ${show(f, getP(b, p))}` }; });
  }

  // ---- fit a wall to another wall's size (PD, 12 Dec 2026: "every design ... saved along with the dimensions. If somebody
  // wants to fit that in a different setup, they get to basically auto-adjust it into that other dimension"). By rule:
  // across, what spans the wall stretches or shrinks with it (the panel, console, tier, flanks, storage and their gaps), never
  // the TV, and never the panel under the TV plus 150 a side or the console under the TV's width when they had that;
  // up, what stands on the floor stays (the TV's centre, the console, the decor, the teapoy) and what reaches the ceiling
  // keeps its gap to it (a panel or storage within 400 of it, a shelf with its panel's top). Then, while a must is broken,
  // the storage, flanks and panel give way in that order, a side comes off, and last the TV steps down a size. Assumed rules.
  // a panel on the panel stays on it: no wider or taller than it, its bottom and its offset inside it
  function keepOn(s){ if(!s.overlay || s.overlay.kind==='none' || s.panel.shape==='none') return s; const o=s.overlay, pb=+s.panel.bottom, pt=pb+(s.panel.shape==='halfround' ? s.panel.w/2 : +s.panel.h);
    if(o.w>s.panel.w) o.w=Math.floor(s.panel.w/50)*50; if(o.h>pt-pb) o.h=Math.floor((pt-pb)/50)*50;
    o.bottom=Math.max(pb, Math.min(+o.bottom, pt-o.h)); const room=(s.panel.w-o.w)/2; o.dx=Math.max(-room, Math.min(room, +o.dx||0)); return s; }
  const BREAKS=['tv.wall.fit', 'tv.overlap', 'tv.panel.ceiling', 'tv.shelf.inside', 'tv.above.console'];
  function fit(spec, w, h, opts){
    const a=clean(spec), W0=a.wall.w, H0=a.wall.h, said={};
    let s=clone(a);
    s.wall.w=snap(FIELD['wall.w'], +w||W0); s.wall.h=snap(FIELD['wall.h'], +h||H0);
    const sx=s.wall.w/W0, dH=s.wall.h-H0, put=(p, v)=>setP(s, p, snap(FIELD[p], v)), tv=TVSIZE(+a.tv.inch).w;
    ['panel.w', 'panel.dx', 'tv.dx', 'console.len', 'console.dx', 'console.tierLen', 'flanks.w', 'flanks.gap', 'storage.w', 'storage.gap', 'ledge.len', 'ledge.dx', 'overlay.w', 'overlay.dx'].forEach(p=>put(p, getP(a, p)*sx));
    if(a.panel.w>=tv+300 && s.panel.w<tv+300) put('panel.w', tv+300+49);
    if(a.console.len>=tv && s.console.len<tv) put('console.len', tv+49);
    if(a.console.tier!=='none' && a.console.tierLen>=tv && s.console.tierLen<tv) put('console.tierLen', Math.min(tv+49, s.console.len));
    const g0=geo(a), top0=H0-(a.wall.soffit!=='none' ? +a.wall.soffitH : 0);
    if(g0.panel && a.panel.shape!=='halfround' && g0.panel.y1>=top0-400) put('panel.h', a.panel.h+dH);
    if(a.storage.kind!=='none' && a.storage.y1>=top0-400) put('storage.y1', a.storage.y1+dH);
    // a panel taller than the room, a shelf off its panel, storage past the ceiling, a console off the wall: brought inside first
    const inside=()=>{
      const ceil=s.wall.soffit!=='none' ? s.wall.h-s.wall.soffitH : s.wall.h-(s.light.ceiling ? 150 : 0);
      if(s.panel.shape!=='none' && s.panel.shape!=='halfround' && +s.panel.bottom+s.panel.h>ceil) put('panel.h', ceil-s.panel.bottom);
      if(s.panel.surface.shelf==='shelf'){ const t0=+a.panel.bottom+(a.panel.shape==='halfround' ? a.panel.w/2 : +a.panel.h), t1=+s.panel.bottom+(s.panel.shape==='halfround' ? s.panel.w/2 : +s.panel.h);   // the shelf keeps its gap to the panel's top
        put('panel.surface.shelfAt', Math.min(a.panel.surface.shelfAt+(t1-t0), t1-50)); }
      if(s.storage.y1>s.wall.h) put('storage.y1', s.wall.h);
      keepOn(s);
      if(s.console.len>s.wall.w-100) put('console.len', s.wall.w-100);
    };
    inside();
    // a TV the design sets inside its half round stays inside it (PD, 13 Dec 2026, T13 laid on a 2.65 m wall: "not at all
    // close to a T13"): the half round's height is half its width, so scaled with the wall it dropped under the TV. It is
    // kept round the TV, 25 mm clear at the TV's corners; if that is too wide for the wall, the TV comes down towards the
    // console, then the storage and flanks go and the TV steps down, as for any other must (geometry; the 25 mm assumed)
    const enclosed=g=>{ if(!g.panel || a.panel.shape!=='halfround') return false; const r=(g.panel.x1-g.panel.x0)/2, px=(g.panel.x0+g.panel.x1)/2;
      return Math.hypot(Math.max(Math.abs(g.tv.x0-px), Math.abs(g.tv.x1-px)), g.tv.y1-g.panel.y0)<=r; };
    const keepIn=enclosed(g0);
    const roundW=b=>{ const g=geo(b), px=(g.panel.x0+g.panel.x1)/2; return 2*(Math.hypot(Math.max(Math.abs(g.tv.x0-px), Math.abs(g.tv.x1-px)), g.tv.y1-g.panel.y0)+25); };
    const lowestTv=b=>{ const g=geo(b); return Math.ceil((g.consoleTop+100+TVSIZE(+b.tv.inch).h/2)/10)*10; };
    const settle=()=>{ if(keepIn && s.panel.shape==='halfround'){ const need=roundW(s); if(+s.panel.w<need) put('panel.w', Math.ceil(need/50)*50); } };
    settle();
    // then, while a must is broken: the sizes give way a step at a time; if that isn't enough, a piece comes off (or the TV
    // steps down) and the sizes start again from the scaled ones, so nothing stays shrunk for a piece that is gone
    const s1=clone(s);
    const broken=()=>{ settle(); return check(s).filter(r=>!r.ok && r.level==='must' && BREAKS.includes(r.id)).map(r=>r.id); };
    const less=(p, by, min)=>{ const v=getP(s, p); if(v-by<min) return false; put(p, v-by); return true; };
    const shrink=[
      ()=>s.storage.kind!=='none' && less('storage.w', 50, 300), ()=>s.storage.kind!=='none' && less('storage.gap', 50, 0),
      ()=>s.flanks.kind!=='none' && less('flanks.w', 50, 200), ()=>s.flanks.kind!=='none' && less('flanks.gap', 50, 0),
      ()=>keepIn && less('tv.centre', 25, lowestTv(s)),
      ()=>s.panel.shape!=='none' && less('panel.w', 50, Math.max(TVSIZE(+s.tv.inch).w+200, keepIn ? roundW(s) : 0)),
    ];
    const drop=[   // each changes the base it starts again from; its note says why
      b=>b.storage.kind!=='none' && b.storage.side==='both' && (b.storage.side='right', ['storage', 'No room for storage on both sides: kept on the right']),
      b=>b.storage.kind!=='none' && (b.storage.kind='none', ['storage', 'No room for the storage: taken off']),
      b=>b.flanks.kind!=='none' && b.flanks.side==='both' && (b.flanks.side='right', ['flanks', 'No room for flanks on both sides: kept on the right']),
      b=>b.flanks.kind!=='none' && (b.flanks.kind='none', ['flanks', 'No room for the flanks: taken off']),
      b=>{ const z=[43, 50, 55, 65, 75, 85], i=z.indexOf(+b.tv.inch); return i>0 && (b.tv.inch=z[i-1], ['tv', `The TV steps down to ${b.tv.inch} in to fit`]); },
    ];
    // a wall a person edited is laid as they set it: nothing shrinks or comes off to fit (PD, 15 Dec 2026: "I increased the
    // width of the base unit, and we just changed the side unit into something very different altogether")
    let d=0, guard=opts && opts.asSet ? 60 : 0;
    while(broken().length && guard++<60){
      let m=0, g2=0; while(broken().length && m<shrink.length && g2++<400){ if(!shrink[m]()) m++; }
      if(!broken().length) break;
      let note=false; while(d<drop.length && !(note=drop[d](s1))) d++;
      if(!note) break;
      said[note[0]]=note[1]; s=clone(s1);
    }
    const left=broken();
    return { spec:s, from:{ w:W0, h:H0 }, to:{ w:s.wall.w, h:s.wall.h }, changes:describe(a, s), notes:Object.values(said), broken:left };
  }

  // ---- PD's ten (14 Dec 2026: "the most amazing, wonderful, modern options ... Let's do 10 designs ... form everything within
  // those 10"), as Claude read them from his photos. What they share, and what every wall made from them keeps: a long console
  // floating with a glow under it, warm wood with a light neutral, a wood or stone element floor to ceiling at one side or both,
  // lit open shelves at the side, and the TV left clear (nothing in front of it or over it). Sizes are Claude's reading on a
  // 12 ft wall 2.7 m high, assumed; the photos are not kept here (PD sent them in the chat).
  const D=(id, note, o)=>({ id, pin:'', note, by:'Claude, from PD\'s photo (14 Dec 2026)', ten:true, spec:merge(blank(), o) });
  const FLOAT={ mount:'float', lift:250, h:380, d:400 };
  const TEN=[
    D('D01', 'An oak fluted flank, lit rings on a line beside the TV, a floating oak console with an open middle', { wall:{ material:'beige' }, tv:{ centre:1150 },
      flanks:{ kind:'flutes', side:'left', place:'ends', w:600, material:'oak' }, console:{ ...FLOAT, len:2800, material:'oak', front:'mixed', sections:5, endFront:'plain', innerFront:'plain', midFront:'open' },
      decor:{ kind:'rings', side:'right', place:'tv', count:1, material:'oak' }, light:{ ceiling:true, console:true, spots:true, spotsN:2 }, props:{ vases:true, settop:true } }),
    D('D02', 'A teak fluted flank, a lit shelf over the TV, an oak niche tower on a cream and oak console', { wall:{ material:'beige' }, tv:{ centre:1150 },
      flanks:{ kind:'flutes', side:'left', place:'ends', w:500, material:'teak' }, ledge:{ kind:'shelf', at:2050, len:2200, dx:-250, material:'oak' },
      storage:{ kind:'niche', side:'right', place:'next', gap:100, w:450, count:4, y0:630, y1:2300, material:'oak' },
      console:{ ...FLOAT, len:3300, material:'cream', top:'oak', front:'mixed', sections:7, endFront:'plain', innerFront:'plain', midFront:'open', midMat:'oak' },
      light:{ ceiling:true, console:true, shelves:true, spots:true, spotsN:3 }, props:{ soundbar:true, plant:true, candles:true, shelves:true } }),
    D('D03', 'A stone panel backlit, a walnut fluted flank, a walnut niche tower with five lit shelves, cream drawers', { wall:{ material:'plaster' }, tv:{ centre:1150 },
      panel:{ shape:'rect', w:2100, h:1500, bottom:780, raised:30, material:'stone' }, flanks:{ kind:'flutes', side:'left', place:'panel', w:550, material:'walnut' },
      storage:{ kind:'niche', side:'right', place:'next', gap:80, w:450, count:5, y0:630, y1:2550, material:'walnut' },
      console:{ ...FLOAT, len:3300, material:'walnut', frontMat:'cream', front:'plain' }, light:{ cove:true, console:true, shelves:true, spots:true }, props:{ soundbar:true, plant:true } }),
    D('D04', 'Beige panels with brass inlay lines, the TV backlit, a dark walnut fluted flank with pendants, a walnut niche tower', { wall:{ material:'beige' }, tv:{ centre:1150 },
      panel:{ shape:'rect', w:2300, h:2550, bottom:0, raised:20, material:'cream', surface:{ kind:'inlay', inlayW:600, inlayMat:'brass', inlayCross:'one' } },
      flanks:{ kind:'flutes', side:'left', place:'panel', w:650, material:'walnut' }, storage:{ kind:'niche', side:'right', place:'next', gap:0, w:450, count:4, y0:630, y1:2550, material:'walnut' },
      console:{ ...FLOAT, h:400, len:3500, material:'walnut', frontMat:'beige', front:'mixed', sections:7, endFront:'plain', innerFront:'plain', midFront:'open' },
      light:{ ceiling:true, console:true, shelves:true, tv:true, pendant:true, spots:true }, props:{ settop:true, books:true } }),
    D('D05', 'A leaf-paper arch framed in walnut and backlit, walnut slats both sides with bead strings, a console with fluted and leaf fronts', { wall:{ material:'taupe' }, tv:{ centre:1150 },
      panel:{ shape:'arch', w:1800, h:2000, bottom:630, raised:20, material:'leaf', frame:'plain', frameW:60, frameMat:'walnut' },
      flanks:{ kind:'slats', side:'both', place:'panel', gap:300, w:550, material:'walnut' }, decor:{ kind:'strings', side:'both', place:'gap', count:1, material:'walnut' },
      console:{ ...FLOAT, h:400, len:3200, material:'walnut', front:'mixed', sections:7, endFront:'flutes', endMat:'cream', innerFront:'inset', insetMat:'leaf', midFront:'open' },
      light:{ cove:true, console:true, spots:true }, props:{ soundbar:true, vases:true } }),
    D('D06', 'A fluted panel with rounded corners, backlit, between two cream capsules with round wall lights, a cream console', { wall:{ material:'cream' }, tv:{ centre:1150 },
      panel:{ shape:'rounded', radius:200, w:2000, h:2250, bottom:250, raised:25, material:'ivory', surface:{ kind:'flutes', fw:20, gap:8 } },
      flanks:{ kind:'plain', shape:'capsule', side:'both', place:'panel', gap:120, w:520, material:'cream' },
      console:{ ...FLOAT, len:2600, material:'ivory', front:'mixed', sections:5, endFront:'plain', midFront:'plain', midMat:'walnut' },
      light:{ cove:true, wall:true, ceiling:true, console:true }, props:{ vases:true, plant:true } }),
    D('D07', 'A walnut arch in a marble frame on a fluted wall, a lit walnut capsule niche, a framed glass tower, a long console', { wall:{ material:'ivory', texture:'flute' }, tv:{ centre:1150 },
      panel:{ shape:'arch', w:2000, h:1900, bottom:630, raised:30, material:'walnut', frame:'plain', frameW:220, frameMat:'marble' },
      flanks:{ kind:'flutes', shape:'capsule', side:'left', place:'panel', gap:250, w:500, material:'walnut', niches:1 },
      storage:{ kind:'glasstower', side:'right', place:'next', gap:150, w:550, count:5, y0:630, y1:2550, material:'walnut', frameMat:'walnut' },
      console:{ ...FLOAT, lift:200, h:350, len:3400, material:'walnut', frontMat:'cream', front:'mixed', sections:7, endFront:'flutes', innerFront:'plain', midFront:'open' },
      light:{ cove:true, console:true, shelves:true, ceiling:true, spots:true }, props:{ vases:true } }),
    D('D08', 'Panels with upright joints, a backlit onyx column, a walnut tower with lit niches, a walnut drawer console with a rounded end', { wall:{ material:'ivory' }, tv:{ centre:1150 },
      panel:{ shape:'rect', w:2400, h:2550, bottom:0, raised:10, material:'ivory', surface:{ kind:'inlay', inlayW:600, inlayMat:'taupe', inlayCross:'none' } },
      flanks:{ kind:'onyx', side:'left', place:'panel', w:350, material:'cream' }, storage:{ kind:'niche', side:'right', place:'next', gap:0, w:500, count:4, y0:630, y1:2550, material:'walnut' },
      console:{ ...FLOAT, h:400, len:3300, material:'walnut', front:'plain', ends:'rounded' }, light:{ ceiling:true, console:true, shelves:true }, props:{ books:true } }),
    D('D09', 'A calm wall, one tall oak niche tower on the console\'s end, cream fronts in an oak frame, an open middle', { wall:{ material:'cream' }, tv:{ centre:1180 },
      storage:{ kind:'niche', side:'right', place:'next', gap:300, w:450, count:5, y0:680, y1:2550, material:'oak' },
      console:{ ...FLOAT, lift:300, len:3000, dx:150, material:'oak', front:'mixed', sections:5, endFront:'plain', endMat:'ivory', midFront:'open' },
      light:{ ceiling:true, spots:true, spotsN:3, console:true, shelves:true }, props:{ soundbar:true, settop:true, vases:true, frame:true } }),
    D('D10', 'A marble panel backlit in a frame of walnut slats with lit niches, a band over the top, a walnut drawer console', { wall:{ material:'beige' }, tv:{ centre:1150 },
      panel:{ shape:'rect', w:1800, h:1600, bottom:700, raised:30, material:'marble' },
      flanks:{ kind:'slats', side:'both', place:'panel', gap:0, w:700, material:'walnut', niches:3, band:'over', bandH:350 },
      console:{ mount:'float', lift:200, h:450, d:400, len:3400, material:'walnut', top:'quartz', front:'mixed', sections:7, endFront:'drawers', innerFront:'drawers', midFront:'open' },
      light:{ cove:true, console:true, shelves:true, spots:true, spotsN:3 }, props:{ soundbar:true, settop:true, vases:true } }),
  ];

  // ---- the 24 references, as Claude read them from the study's descriptions (11 Dec 2026). Their pins are links only.
  const R=(id, pin, note, o)=>({ id, pin:'https://www.pinterest.com/pin/'+pin+'/', note, by:'Claude, from the study', spec:merge(blank(), o) });
  const STUDY=[
    R('T01', '23503229302108926', 'Soft vertical waves, a bead string, a lit marble niche', { wall:{ material:'offwhite', texture:'wave' }, storage:{ kind:'niche', side:'right', w:400, material:'marble' }, decor:{ kind:'strings', side:'right', place:'ends', material:'olive' }, light:{ shelves:true } }),
    R('T02', '606719381087580442', 'Grasscloth panel in a sawtooth wood border, rods with turned beads', { panel:{ shape:'rect', w:2000, h:1700, bottom:300, material:'grass', frame:'sawtooth', frameMat:'teak' }, decor:{ kind:'rodbeads', material:'oak' } }),
    R('T03', '506092076901835633', 'Rope rods carry three walnut shelves, LED under each', { storage:{ kind:'rodshelves', side:'right', w:600, material:'walnut' }, light:{ shelves:true } }),
    R('T04', '1106196727257576999', 'Brass bell chains either side, a floating teak console with cane doors', { wall:{ material:'beige' }, console:{ mount:'float', material:'teak', front:'cane' }, decor:{ kind:'chains', material:'brass' } }),
    R('T05', '1013239616184150656', 'Limestone plaster, three oxblood bead columns, a black console that glows', { wall:{ material:'lime' }, console:{ mount:'float', h:350, material:'charcoal' }, decor:{ kind:'columns', side:'left', place:'ends', count:3, material:'oxblood' }, light:{ console:true, pendant:true } }),
    R('T06', '809662839306451600', 'A grooved panel, a teal bead pole with shelves, a teal and cane console', { wall:{ material:'offwhite' }, panel:{ shape:'rect', w:1800, h:2500, material:'ivory', surface:{ kind:'grooves', fw:12, gap:4 } }, storage:{ kind:'beadpole', side:'right', w:500, material:'teal' }, console:{ mount:'float', material:'teal', front:'cane' } }),
    R('T07', '1101552390136061899', 'An arch recess in fine grooves with an LED cove, a floating 3-drawer console', { panel:{ shape:'arch', w:2200, h:2400, raised:-40, material:'cream', surface:{ kind:'grooves', fw:15, gap:4 } }, console:{ mount:'float', len:2000, material:'oak', front:'drawers' }, storage:{ kind:'niche', side:'right', material:'cream' }, light:{ cove:true, console:true, shelves:true } }),
    R('T08', '809662839306451573', 'Cream fluted panel, two rods with shelves, a fluted console with a rounded end', { wall:{ material:'cream' }, panel:{ shape:'rect', w:2000, h:2500, material:'cream', surface:{ kind:'flutes', fw:25, gap:10 } }, storage:{ kind:'rodshelves', side:'right', material:'walnut' }, console:{ mount:'floor', len:2600, material:'cream', front:'flutes', ends:'rounded' } }),
    R('T09', '1139058930797589697', 'Mint wave-top panel, a cane capsule in oak, a rounded mint console, a bead mobile', { wall:{ material:'offwhite' }, panel:{ shape:'wave', w:2600, h:2000, material:'mint' }, flanks:{ kind:'cane', shape:'capsule', side:'right', w:350, gap:100, material:'cane' }, console:{ mount:'float', material:'mint', front:'cane', ends:'rounded' }, decor:{ kind:'mobile', side:'left', material:'oak' } }),
    R('T10', '854487729351476137', 'A rounded recess in stone paper with a cove, walnut fluted flanks, bell chains, sconces', { wall:{ material:'beige' }, panel:{ shape:'rounded', w:1800, h:2300, raised:-40, material:'stone' }, flanks:{ kind:'flutes', w:500, material:'walnut' }, console:{ mount:'float', material:'walnut', front:'flutes' }, decor:{ kind:'chains', material:'brass' }, light:{ cove:true, wall:true } }),
    R('T11', '964051864010770004', 'A backlit jharokha in elephant wallpaper, fluted flanks with lit niches, a console on legs', { wall:{ material:'beige' }, panel:{ shape:'jharokha', w:1800, h:2400, raised:-40, material:'mural' }, flanks:{ kind:'flutes', w:600, material:'walnut', niches:2 }, console:{ mount:'legs', lift:150, material:'walnut', front:'flutes' }, light:{ cove:true } }),
    R('T12', '1091911872207016988', 'A blush free-form raised panel, backlit, shelves beside, a capsule console', { wall:{ material:'blush' }, panel:{ shape:'blob', w:2400, h:2200, raised:40, material:'blush' }, storage:{ kind:'shelves', side:'right', material:'blush' }, console:{ mount:'float', material:'cream', front:'flutes', ends:'rounded' }, light:{ cove:true } }),
    R('T13', '620370917466179905', 'A big half round of oak flutes (2.4 m in the pin, 3 m here so a 55 in TV sits inside), an oak console on legs with cane, a lit niche tower', { wall:{ w:4200 }, tv:{ centre:1000 }, panel:{ shape:'halfround', w:3000, material:'oak', surface:{ kind:'flutes', fw:25, gap:8 } }, console:{ mount:'legs', lift:150, len:2000, material:'oak', front:'cane' }, storage:{ kind:'niche', side:'right', material:'cream' }, light:{ shelves:true } }),
    R('T14', '392868767515697994', 'Half-round rods on the wall, a teak grooved panel, a long floating console, a globe pendant', { wall:{ material:'offwhite' }, panel:{ shape:'rect', w:1600, h:2700, material:'teak', surface:{ kind:'grooves', fw:12, gap:4 } }, flanks:{ kind:'rods', w:700, material:'offwhite' }, console:{ mount:'float', len:3000, material:'teak' }, light:{ pendant:true } }),
    R('T15', '1144688430323984225', 'A sage fluted column, a raised cream panel backlit, three brass wall lights', { wall:{ material:'offwhite' }, panel:{ shape:'rounded', w:1800, h:2000, raised:40, material:'cream' }, flanks:{ kind:'flutes', side:'left', w:300, gap:150, material:'sage' }, console:{ mount:'float', material:'oak', front:'flutes', ends:'rounded' }, light:{ cove:true, wall:true } }),
    R('T16', '1074178948642526156', 'A marble slab between walnut batten panels, a ceiling cove, glow under the console', { wall:{ material:'beige' }, panel:{ shape:'rect', w:1600, h:2550, material:'marble' }, flanks:{ kind:'slats', w:700, material:'walnut' }, console:{ mount:'float', material:'walnut' }, light:{ ceiling:true, console:true } }),
    R('T17', '1144688430327604675', 'A mint fluted wall behind a raised cream panel, backlit, lit shelves, a brass pendant', { wall:{ material:'mint', texture:'flute' }, panel:{ shape:'rounded', w:2000, h:1700, bottom:450, raised:40, material:'cream' }, storage:{ kind:'shelves', side:'right', material:'cream' }, console:{ mount:'float', material:'cream', front:'flutes' }, light:{ cove:true, shelves:true, pendant:true } }),
    R('T18', '1084593522798100619', 'A terracotta arch niche tower, a raised limewash panel backlit, oak slats', { wall:{ material:'beige' }, panel:{ shape:'rounded', w:1800, h:2100, raised:40, material:'lime' }, flanks:{ kind:'slats', side:'left', w:400, material:'oak' }, storage:{ kind:'archniche', side:'right', y0:700, material:'terra' }, console:{ mount:'float', material:'cream' }, light:{ cove:true, shelves:true } }),
    R('T19', '455778424810984349', 'Walnut wings with S-curved inner edges, a rounded beige centre, a floating console', { wall:{ material:'beige' }, flanks:{ kind:'plain', shape:'scurve', place:'ends', w:1000, material:'walnut' }, console:{ mount:'float', material:'walnut', ends:'rounded', top:'cream' } }),
    R('T20', '1114922451534173330', 'A cream wave-top panel backlit on taupe, a walnut fluted column, a console lit in the middle', { wall:{ material:'taupe' }, panel:{ shape:'wave', w:2000, h:2200, raised:40, material:'cream' }, flanks:{ kind:'flutes', side:'right', w:450, material:'walnut' }, console:{ mount:'float', material:'cream', front:'open' }, light:{ cove:true } }),
    R('T21', '1127236981801635634', 'A walnut fluted wall, a plaster panel cut in a rising quarter round with LED, a long low console', { wall:{ material:'walnut', texture:'flute' }, panel:{ shape:'quarter', w:2400, h:2300, raised:30, material:'cream' }, storage:{ kind:'niche', side:'right', material:'walnut' }, console:{ mount:'floor', len:3000, h:350, material:'walnut' }, light:{ cove:true, shelves:true } }),
    R('T22', '1006624954225154683', 'A free-form duco panel backlit on a 10 ft wall, a pebble mirror, a floating 3-drawer console', { wall:{ material:'offwhite', h:3050 }, panel:{ shape:'blob', w:2400, h:2300, raised:40, material:'ivory' }, console:{ mount:'float', material:'oak', front:'drawers' }, decor:{ kind:'mirror', side:'right', place:'ends', material:'mirror' }, light:{ cove:true } }),
    R('T23', '1002050985843997893', 'A giant walnut arch frame round a soft mural, a cream console on legs with cane', { wall:{ material:'offwhite' }, panel:{ shape:'arch', w:2600, h:2500, raised:10, material:'mural', frame:'plain', frameW:150, frameMat:'walnut' }, console:{ mount:'legs', lift:150, material:'cream', front:'cane' } }),
    R('T24', '1142718105489036087', 'The fabrication drawing: a capsule panel with an LED cove, walnut flutes, 3 spots (its glass shelves left out: the study does not say where they sit)', { wall:{ w:3000, h:2400 }, tv:{ inch:65, centre:1085 }, panel:{ shape:'capsule', w:2200, h:1800, bottom:450, raised:25, material:'ivory' }, flanks:{ kind:'flutes', w:280, gap:20, material:'walnut' }, console:{ mount:'plinth', len:2800, h:450, d:400, material:'cream', top:'quartz' }, light:{ cove:true, spots:true, spotsN:3 } }),
  ];

  const REFS=TEN.concat(STUDY);   // PD's ten first, then the study's 24

  // ---- the edits a laid wall takes (PD, 14 Dec 2026: "allow the composition edits, like the shelf placements can be moved
  // ... the drawer types can be changed, or the back panel itself can be evolved or changed to something else ... add a panel
  // over a panel"). One list for a person on the canvas and for the composer's Claude: each a builder field by its path, so
  // an edit is checked as the builder checks it (TVW.clean, then the rules)
  const EDITS={
    shelves:{ title:'Shelves', paths:['storage.kind', 'storage.side', 'storage.place', 'storage.gap', 'storage.w', 'storage.count', 'storage.y0', 'storage.y1', 'storage.material', 'ledge.kind', 'ledge.at', 'ledge.len', 'ledge.dx', 'ledge.material'] },
    console:{ title:'Console and its fronts', paths:['console.mount', 'console.front', 'console.sections', 'console.endFront', 'console.innerFront', 'console.midFront', 'console.len', 'console.lift', 'console.material', 'console.frontMat'] },
    panel:{ title:'The panel behind the TV', paths:['panel.shape', 'panel.w', 'panel.h', 'panel.bottom', 'panel.raised', 'panel.material', 'panel.frame', 'panel.surface.kind', 'panel.surface.fw', 'panel.surface.gap', 'panel.surface.inlayMat'] },
    overlay:{ title:'A panel on the panel', paths:['overlay.kind', 'overlay.shape', 'overlay.w', 'overlay.h', 'overlay.bottom', 'overlay.dx', 'overlay.raised', 'overlay.surface', 'overlay.material'] },
    flanks:{ title:'Flanks', paths:['flanks.kind', 'flanks.side', 'flanks.w', 'flanks.gap', 'flanks.material', 'flanks.niches'] },
  };
  const EDIT_PATHS=new Set(Object.values(EDITS).flatMap(e=>e.paths));
  // what each edit may be, in words a model reads: { path: { label, choices } or { label, min, max, step } or { label, finishes } }
  function editable(){ const o={}; EDIT_PATHS.forEach(p=>{ const f=FIELD[p]; if(!f) return;
    o[p]=f.t==='choice' ? { label:`${f.layer.title}: ${f.label}`, choices:f.opts.map(([v])=>v) } : f.t==='num' ? { label:`${f.layer.title}: ${f.label} (mm)`, min:f.min, max:f.max, step:f.step } : { label:`${f.layer.title}: ${f.label}`, finishes:Object.keys(MATERIALS) }; });
    return o; }
  // a wall with edits made: [{ path, value }]; one not on the list, or a value the form doesn't take, is refused with why
  function edit(spec, edits){ const s=clean(spec), refused=[], done=[];
    (edits||[]).forEach(e=>{ const p=e && e.path, f=FIELD[p];
      if(!f || !EDIT_PATHS.has(p)){ refused.push(`${p}: not an edit a laid wall takes`); return; }
      const v=f.t==='num' ? +e.value : f.t==='choice' ? (f.opts.find(([x])=>String(x)===String(e.value))||[])[0] : e.value;
      if(f.t==='num' && !Number.isFinite(v)){ refused.push(`${p}: ${e.value} is not a number`); return; }
      if(f.t==='choice' && v===undefined){ refused.push(`${p}: ${e.value} is not one of ${f.opts.map(([x])=>x).join(', ')}`); return; }
      if(f.t==='mat' && !MATERIALS[v] && !(v==='' && f.none)){ refused.push(`${p}: no finish ${e.value}`); return; }
      setP(s, p, f.t==='num' ? snapFree(f, v) : v); done.push(p); });
    // a panel on the panel switched on here, its sizes not given: two thirds of the panel's width, behind the TV with 150 mm
    // showing round it where the panel allows (assumed), then kept on the panel
    if(done.includes('overlay.kind') && s.overlay.kind!=='none' && s.panel.shape!=='none'){ const o=s.overlay, tv=TVSIZE(+s.tv.inch), given=p=>done.includes('overlay.'+p);
      if(!given('w')) o.w=Math.max(Math.min(Math.round(s.panel.w*2/3/50)*50, s.panel.w), Math.min(s.panel.w, Math.ceil((tv.w+300)/50)*50));
      if(!given('h')) o.h=Math.ceil((tv.h+300)/50)*50; if(!given('bottom')) o.bottom=Math.round((+s.tv.centre-o.h/2)/10)*10; if(!given('dx')) o.dx=-(+s.panel.dx||0); }
    keepOn(s);
    const out=clean(s), broken=check(out).filter(r=>!r.ok && r.level==='must');
    return { spec:out, done, refused, broken:broken.map(r=>`${r.text}: ${r.why}`) }; }

  // ---- custom backs priced by relative figures (PD, 14 Dec 2026: "for pricing, you just need to put relative figures here,
  // and the system will basically do all the compute and the calculation on its own"). 1 is the catalogue's plain backdrop
  // panel at the same size: the system prices that panel at its width and height (its list price), then multiplies by the
  // surface, the finish and the outline; a part that runs by the metre (an LED cove, inlay lines, an edge frame) is priced
  // per metre as that many square metres of the same panel. Every figure assumed (Claude's, 14 Dec 2026): PD's to set
  const BACK={
    surface:{ plain:1, grooves:1.2, flutes:1.35, cane:1.4, slats:1.5, rods:1.6, inlay:1.1, onyx:3 },
    finish:{ walnut:1.5, oak:1.5, teak:1.5, cream:1.3, ivory:1.3, marble:2.2, quartz:2, stone:0.8, grass:0.8, mural:0.8, leaf:0.8, glass:1.3, mirror:1.3, brass:3, cane:1.4, other:1 },
    shape:{ rect:1, rounded:1.1, capsule:1.2, quarter:1.2, arch:1.25, halfround:1.25, wave:1.3, blob:1.4, jharokha:1.6 },
    metre:{ cove:0.4, inlay:0.25, frame:1.5 },   // per running metre, as square metres of the panel it is on (a frame: its own width's area in its finish, times this for the edging)
  };
  const f=(t, k)=>BACK[t][k]!=null ? BACK[t][k] : (t==='finish' ? BACK.finish.other : 1);
  // a back's figure and its metres: { factor, why, metres:[{ what, m, per }] }
  function backOf(part, s){
    const out={ factor:1, why:[], metres:[] };
    const mul=(t, k, label)=>{ const v=f(t, k); if(v!==1){ out.factor*=v; out.why.push(`${label} x${v}`); } };
    if(part==='panel'){ const p=s.panel, sf=p.surface||{}; mul('surface', sf.kind, sf.kind); mul('finish', p.material, matName(p.material)); mul('shape', p.shape, p.shape);
      const g=geo(s).panel; if(g){ const per=2*((g.x1-g.x0)+(g.y1-g.y0))/1000;
        if(s.light && s.light.cove) out.metres.push({ what:'LED cove round the panel', m:+per.toFixed(2), per:BACK.metre.cove });
        if(sf.kind==='inlay'){ const n=Math.max(1, Math.floor((g.x1-g.x0)/(+sf.inlayW||600))), m=n*(g.y1-g.y0)/1000+(sf.inlayCross==='one' ? (g.x1-g.x0)/1000 : 0); out.metres.push({ what:'inlay lines', m:+m.toFixed(2), per:BACK.metre.inlay*f('finish', sf.inlayMat||'brass') }); }
        if(p.frame && p.frame!=='none') out.metres.push({ what:'edge frame', m:+per.toFixed(2), per:+(BACK.metre.frame*(+p.frameW||60)/1000*f('finish', p.frameMat)).toFixed(3) }); } }
    else if(part==='overlay'){ const o=s.overlay; mul('surface', o.surface, o.surface); mul('finish', o.material, matName(o.material)); mul('shape', o.shape, o.shape); }
    else if(part==='flank'){ const k=s.flanks; mul('surface', k.kind==='onyx' ? 'onyx' : k.kind, k.kind==='onyx' ? 'backlit onyx' : k.kind); if(k.kind!=='onyx') mul('finish', k.material, matName(k.material)); if(k.shape && k.shape!=='rect') mul('shape', k.shape==='scurve' ? 'wave' : k.shape, k.shape); }
    out.factor=+out.factor.toFixed(3); return out;
  }

  // a laid custom back's price over the catalogue panel it is laid as (the canvas's repriceModule adds it): base is that
  // panel's list price at its size; the back's figure multiplies it, its metres are priced as square metres of it
  window.HL_BACK_PRICE=(g, base)=>{ const b=g && g.getAttr && g.getAttr('customBack'); if(!b || !(base>0)) return 0;
    const m2=(+g.getAttr('wft')||0)*(+g.getAttr('hft')||0)*0.3048*0.3048, rate=m2>0 ? base/m2 : 0;
    return Math.round(base*((+b.factor||1)-1)+(b.metres||[]).reduce((t, x)=>t+(+x.m||0)*(+x.per||0)*rate, 0)); };

  window.TVW={ MATERIALS, colour, matName, TVSIZE, DEFAULTS, STEPS, RULES, REFS, TEN, FIELD, blank, merge, clone, clean, describe, fit, geo, check, sig, fronts, frontAt, frontMatAt, EDITS, editable, edit, BACK, backOf };
})();
