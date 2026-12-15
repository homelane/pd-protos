/* ===================== js/kitchen_build.js =====================
   The five kitchen looks from PD's Pinterest boards (10 and 11 Dec 2026: Japandi Indian, Indian Classic, Modern, Minimal,
   Simple) as real kitchen styles: what a design picks, the quote prices and the BOM carries (PD, 11 Dec 2026: "all the
   work we did yesterday, we should start plugging into the code ... that coming through from the backend is very, very
   critical"). They were drawn by js/style3d.js over the design in 3D only, so a design was quoted in one style and shown
   in another. Here each look's kitchen is made on the design itself, line by line, with what the catalogue sells:
     the fronts      base, wall and tall units in the look's shades (finishes the catalogue sells), or the catalogue's own
                     kitchen style of that name once SKU Creator has it approved (proposed 11 Dec 2026: ks_<code> below)
     the counter     the look's stone, granite or quartz, priced at the counter rate as every granite and quartz counter is;
                     its backsplash named on it (finger tiles, encaustic, a quartz slab up the wall, ivory squares with a
                     printed band), drawn by the core (js/kitchen_styles.js splashMat, js/view3d.js), with the band, the
                     panel behind the hob and the splash carried up over the hood drawn here (the 3D hook below)
     the glass       the wall units beside the hood, at the runs' ends or the whole row swapped for the catalogue's aluminium
                     glass unit of the same make at the same width (W2AGS, GOLA-W2AGS, GOLA-W1AGS, WLC2AGS ...), its glass the
                     catalogue's glass finish (clear, bronze tinted, fluted, frosted: the unit's glass attribute) and its
                     frame's metal (frame); drawn by the core (js/hl_catalogue.js glassLook, through js/glass3d.js)
     the chimney     the catalogue's wall chimney of the look's kind (inclined, box, curved; the one pyramid sold is black, so
                     a pyramid look takes a box: PD, 11 Dec 2026, no black unless picked), one named silver or steel first,
                     then one whose colour the catalogue does not name, nearest the design's in width and price
     the sink        the catalogue's sink of the look's kind, the largest its sink unit takes, never black: Futura's Dura
                     square satin steel bowl or Futura's grey natural quartz (Franke's Tectonite is sold in black only)
     the glass       wall units of the lower tier only; a new look turns the last look's glass units back first
     the upper tier  'wall': the kitchen's lofts, the upper tier of wall units (a wall unit mounted over another at its
                     place, its id's -m2130) and their closing panels taken out, wall units only; 'budget': as the
                     design and the budget fit leave them (js/budget_fit.js takes the lofts first when the kitchen is over)
   What the catalogue has no line for is kept on the design as a choice and said, never priced or drawn as if it were sold:
   the pulls' metal (a unit's handle is the one it is built with; handles or Gola are the customer's preference, PD, 11 Oct
   2026), the warm line under the wall units and along the plinth (no LED profile in the catalogue), a lit open niche (no
   open wall unit but the microwave's and the L corner's), open wall shelves (none for a kitchen).
   SCKitchenBuild.list()                the five, as data
   SCKitchenBuild.apply(id, opts)       make the design's kitchen this style: { quiet } ; returns what it did, kept on the
                                        params as kitchenBuild (the 3D look and the panel read the design from there)
   SCKitchenBuild.current()             the design's kitchen build, or null
   SCKitchenBuild.clear()               forget it (the units stay as they are)
   SCKitchenBuild.shades(sp, opts)      the kitchen in picked shades { base, wall, tall, counter, name } (finish keys): fronts and
                                        counter only (js/kitchen_photo.js), kept as kitchenBuild { look:'photo', shades }
   SCKitchenBuild.counter(id)           a look's counter as a finish key
   Loaded after js/room_styles.js and before js/budget_fit.js: a design rebuilt keeps its kitchen style, then fits its budget. */
(function(){
  const MM=1/304.8;
  // ---------------------------------------------------------------- the five (from js/style3d.js KIT, 10-11 Dec 2026)
  // shades: finish library codes (FINISHES 'fl:<code>'; minimal's pale ash is a wardrobe style's shade, its own key)
  const LOOKS={
    'japandi-in':{ name:'Japandi Indian', ks:'ks_japandi_indian', words:['wood', 'warm', 'minimal', 'oak'],
      base:'fl:cfs-mpw-mt-i-d15', wall:'fl:cfs-pu-18-matt-t-1015', tall:'fl:cfs-mpw-mt-i-d15',
      counter:{ name:'Warm Beige Quartz', stone:'quartz', hex:'#e2d9c8', code:'stone-warm-beige-quartz' }, splash:'Greige finger tiles',
      uppers:'budget', glass:{ at:'ends', kind:'fluted', metal:'champagne' }, chimney:{ kind:'box', fin:'steel' }, sink:'quartz',
      pulls:'tone', led:true, toe:false, niche:true, shelves:true },
    'classic-in':{ name:'Indian Classic', ks:'ks_indian_classic', words:['classic', 'wood', 'warm', 'rich'],
      base:'fl:cfs-mpq-mt-i-lfg', wall:'fl:cfs-pu-18-matt-t-1015', tall:'fl:cfs-mpq-mt-i-lfg',   // Urban Walnut: the board's Tectona Teak is not sold as a shutter
      counter:{ name:'Beige Granite', stone:'granite', hex:'#b9a88e', code:'stone-beige-granite' }, splash:'Blue and cream encaustic tile',
      uppers:'budget', glass:{ at:'hood', kind:'clear', metal:'champagne' }, chimney:{ kind:'curved', fin:'chrome' }, sink:'steel',
      pulls:'brass', led:true, toe:false, niche:true, shelves:true },
    'modern-in':{ name:'Modern Indian', ks:'ks_modern_indian', words:['modern', 'green', 'wood', 'bold'],
      base:'fl:cfs-pu-18-matt-t-190-30-20', wall:'fl:laminate-sand', tall:'fl:cfs-mpq-mt-i-lfg',
      counter:{ name:'Calacatta Quartz', stone:'quartz', hex:'#e6dfd2', code:'stone-calacatta-quartz' }, splash:'Veined quartz slab up the wall',
      uppers:'budget', glass:{ at:'hood', kind:'tinted', metal:'bronze' }, chimney:{ kind:'inclined', fin:'chrome' }, sink:'quartz',
      pulls:'brass', led:true, toe:true, niche:true, shelves:true },
    'minimal-in':{ name:'Minimal Indian', ks:'ks_minimal_indian', words:['minimal', 'soft', 'pastel', 'green', 'scandinavian'],
      base:'fl:cfs-pu-18-matt-t-150-80-20', wall:'ks:ws_w_grand_millennial_ash:shutter', tall:'ks:ws_w_grand_millennial_ash:shutter',
      counter:{ name:'Greige Quartz', stone:'quartz', hex:'#d8d2c6', code:'stone-greige-quartz' }, splash:'Greige quartz slab up the wall',
      uppers:'wall', glass:{ at:'none', kind:'frosted', metal:'champagne' }, chimney:{ kind:'box', fin:'chrome' }, sink:'steel',
      pulls:'tone', led:true, toe:false, niche:true, shelves:true },
    'simple-in':{ name:'Simple Indian', ks:'ks_simple_indian', words:['warm', 'wood', 'classic', 'compact'],
      base:'fl:laminate-sand', wall:'fl:cfs-mpq-mt-i-q48', tall:'fl:cfs-mpq-mt-i-q48',
      counter:{ name:'Grey Granite', stone:'granite', hex:'#a39d94', code:'stone-grey-granite' }, splash:'Ivory square tiles with a printed band',
      uppers:'budget', glass:{ at:'row', kind:'frosted', metal:'silver' }, chimney:{ kind:'pyramid', fin:'chrome' }, sink:'steel',
      pulls:'steel', led:false, toe:false, niche:false, shelves:true },
  };
  // on Catalogue V3 every kitchen starts in one house scheme, whichever look it takes (PD, 15 Dec 2026: "keep Ivory Frost for
  // the wall cabinets in the kitchen, Cappuccino or Peanut. The wall in the base cabinets: the dado has to be something that's
  // a little darker, like a brown, but with larger tiles, not small tiles. The countertop has to be quartz, no whitish colour.
  // Make these changes as default"; his picks: every new V3 kitchen, Cappuccino). Merino's Ivory Frost (49916 HGL) on the wall
  // units and lofts, Merino's Cappuccino (22137 HGL) on the base and tall units, a mid-brown quartz counter and a brown dado in
  // 600 x 1200 tiles (js/kitchen_styles.js SPLASH_LOOK). The look's glass, chimney, sink and the rest stay the look's.
  // ?kitchen=looks gives each look its own colours again
  const V3_HOUSE={ base:'fl:cfs-ls-hg-m-22137-hgl', wall:'fl:cfs-ls-hg-m-49916-hgl-sh-v', tall:'fl:cfs-ls-hg-m-22137-hgl',
    counter:{ name:'Mocha Quartz', stone:'quartz', hex:'#7d6a58', code:'stone-mocha-quartz' }, splash:'Brown large-format tiles, 600 x 1200' };
  const v3House=()=>window.SC_CATALOGUE_PICK==='v3' && !(typeof location!=='undefined' && /[?&]kitchen=looks\b/.test(location.search));
  // and its glass wall units in a black aluminium frame (PD, 15 Dec 2026: "ivory frost for the top, with some on the black
  // aluminium frame, and the bottom was cappuccino"): the look's glass, framed black, at the ends where the look has none
  const houseGlass=g=>Object.assign({}, g, { metal:'black', at:!g || g.at==='none' ? 'ends' : g.at });
  const lookOf=id=>LOOKS[id] && v3House() ? Object.assign({}, LOOKS[id], V3_HOUSE, { name:LOOKS[id].name, glass:houseGlass(LOOKS[id].glass) }) : LOOKS[id];
  // the looks a design can pick today (PD, 11 Dec 2026: Japandi Indian first; the other four wait for his look at it). All
  // five since 12 Dec 2026 (PD: "whenever we apply any of these tiles, nothing changes in the laminate colour or the combination
  // of colours ... we want the kitchens to adhere to that instead of just being this very standard turquoise plus wooden colour")
  const READY=new Set(['japandi-in', 'classic-in', 'modern-in', 'minimal-in', 'simple-in']);
  // the catalogue's glass finish for each kind (SKU Creator's finish library; one rate for every kind, so no kind changes a price)
  const GLASS_FIN={ clear:'cfs-glass-clear-glass', tinted:'cfs-glass-bronze-tinted-glass', fluted:'cfs-glass-normal-fluted-glass', frosted:'cfs-glass-frosted-glass' };
  const HOODRE={ inclined:/inclin|angul|filterless|auto ?clean/i, box:/straight|\bbox\b|t[- ]?shape|\bT-\d{2}\b/i, pyramid:/pyramid/i, curved:/curv/i };
  // the catalogue names a colour only in its words and codes: Black, BK, EBK, BL, BLK, MBL (Crompton's), -Black
  const BLACK=/\bblack\b|\bblk\b|\bBK|\bEBK\b|\bBL\b|BLDCB|\bMBL\b|-MBL\b/i, SILVER=/\bsilver\b|\bSS\b|stainless|\bsteel\b|\bchrome\b|\binox\b/i;
  const SINKRE={ steel:/Futura Sink Dura Single Bowl Square Series/i, quartz:/Natural Quartz Series .*NQ Grey/i };   // Futura's grey quartz (Franke's Tectonite is sold in black only)

  // ---------------------------------------------------------------- the canvas
  const params=()=>(typeof currentParams!=='undefined' && currentParams) || null;
  const locked=()=>!!(window.SCLock && SCLock.locked());
  const defOf=g=>(typeof MODULES!=='undefined' && MODULES[g.getAttr('modType')]) || {};
  const hlOf=g=>defOf(g).hl || {};
  const ftPx=()=>typeof FT!=='undefined' ? FT : (typeof FTpx==='function' ? FTpx() : 20);
  const roomOfG=g=>typeof roomOf==='function' ? roomOf(g) : null;
  const kitchens=()=>typeof layer==='undefined' ? [] : layer.find('.room').filter(r=>/kitchen/.test(r.getAttr('rtype')||''));
  const inK=(g, K)=>{ const r=roomOfG(g); return !!r && (K ? r===K : /kitchen/.test(r.getAttr('rtype')||'')); };
  const role=g=>window.SCStyles && SCStyles.roleOf ? SCStyles.roleOf(g) : null;
  const sideOf=g=>typeof modSide==='function' ? modSide(g) : null;
  // a wall unit's mount, mm (the catalogue's id says it: -m1530, -m2130); the upper tier is a wall unit over another at its place
  const mountOf=g=>{ const m=/-m(\d{3,4})$/.exec(g.getAttr('modType')||''); return m ? +m[1] : null; };
  // a unit's centre along its wall and its width, ft
  const alongOf=g=>{ const r=roomOfG(g), s=sideOf(g); if(!r) return 0; return ((s==='T' || s==='B') ? g.x()-r.x() : g.y()-r.y())/ftPx(); };
  const widthOf=g=>+g.getAttr('wft') || defOf(g).wFt || 0;
  const mmW=g=>Math.round(widthOf(g)/MM);
  const touch=g=>{ redrawModule(g); repriceModule(g); };
  const byCode=code=>{ if(typeof MODULES==='undefined') return []; return Object.keys(MODULES).filter(id=>{ const h=MODULES[id].hl; return h && !MODULES[id].closed && !MODULES[id].discontinued && (h.code===code || (h.aliases||[]).includes(code)); }); };
  // a unit of another code that takes this width: made to measure across it, or made at it (within 5 mm)
  function atWidth(code, w){ for(const id of byCode(code)){ const d=MODULES[id], r=window.HL_SIZES ? HL_SIZES(d, 'w') : null;
      if(r ? (w>=r.min-0.5 && w<=r.max+0.5) : Math.abs((d.wFt||0)/MM-w)<=5) return id; }
    return null; }

  // the catalogue's aluminium glass unit for a wall unit: the same make (Gola, handles, Doowup) and size, its shutters in
  // aluminium and glass (W2S to W2AGS, GOLA-W1S to GOLA-W1AGS, WLC2S to WLC2AGS); null where the catalogue has none
  function glassTwin(g){ const c=String(hlOf(g).code||''); if(!c || /AGS|GS\b|GS-/.test(c)) return null;
    const want=[c.replace(/(W(?:LC)?\d)S(?=$|-)/, '$1AGS')].filter(x=>x!==c);
    for(const w of want){ const id=atWidth(w, mmW(g)); if(id) return id; }
    return null; }

  // the wall units the look puts in glass: beside the hood, at the runs' ends (where a run stops in the open), or the row
  function upperTier(K){ const all=layer.find('.modular').filter(g=>inK(g, K) && hlOf(g).group==='Wall' && role(g)==='wall');
    return all.filter(g=>{ const m=mountOf(g); return m!=null && all.some(o=>o!==g && sideOf(o)===sideOf(g) && mountOf(o)!=null && mountOf(o)<m-100 && Math.abs(alongOf(o)-alongOf(g))<(widthOf(o)+widthOf(g))/2-0.1); }); }
  function glassPicks(K, at){
    if(at==='none') return [];
    const all=layer.find('.modular').filter(g=>inK(g, K)), H=hlOf, up=new Set(upperTier(K));
    const wall=all.filter(g=>H(g).group==='Wall' && role(g)==='wall' && !up.has(g) && !/filler|blind|corner|lift|micro|open/i.test(H(g).role||'') && !/AGS|GS\b|GS-/.test(H(g).code||''));
    if(at==='row') return wall;
    const bySide={}; wall.forEach(g=>(bySide[sideOf(g)]=bySide[sideOf(g)]||[]).push(g));
    const hung=all.filter(g=>(['Wall', 'Tall'].includes(H(g).group) && !up.has(g)) || defOf(g).d2==='chimney'), lo=g=>alongOf(g)-widthOf(g)/2, hi=g=>alongOf(g)+widthOf(g)/2;
    const out=new Set();
    if(at==='hood'){ all.filter(g=>defOf(g).d2==='chimney' && (defOf(g).hlAppliance||{}).role!=='chimneyIsland').forEach(c=>{ const row=bySide[sideOf(c)]||[];
        const L=row.filter(g=>hi(g)<=alongOf(c)+0.05).sort((a, b)=>hi(b)-hi(a))[0], R=row.filter(g=>lo(g)>=alongOf(c)-0.05).sort((a, b)=>lo(a)-lo(b))[0];
        if(L && lo(c)-hi(L)<1) out.add(L); if(R && lo(R)-hi(c)<1) out.add(R); }); return [...out]; }
    // ends: a run's first and last unit where nothing is hung just past it (another wall unit, a tall unit, the chimney)
    Object.keys(bySide).forEach(s=>{ const row=bySide[s].slice().sort((a, b)=>alongOf(a)-alongOf(b)); if(!row.length) return;
      const others=hung.filter(o=>sideOf(o)===s);
      [[row[0], -1], [row[row.length-1], 1]].forEach(([g, sd])=>{ const edge=sd<0 ? lo(g) : hi(g);
        const next=others.some(o=>o!==g && (sd<0 ? Math.abs(hi(o)-edge)<0.3 || (hi(o)>edge-0.3 && lo(o)<edge-0.05) : Math.abs(lo(o)-edge)<0.3 || (lo(o)<edge+0.3 && hi(o)>edge+0.05)));
        if(!next) out.add(g); }); });
    return [...out]; }

  // the catalogue's wall chimney of a kind at about a width, nearest a price, never black unless the look asks for it;
  // the kind and the width it falls back to when the catalogue has none
  function chimneyOf(kind, wmm, ref, black){ const re=HOODRE[kind]; if(!re) return null; let best=null;
    Object.keys(MODULES).forEach(id=>{ const d=MODULES[id], a=d.hlAppliance, n=String(d.n||''); if(d.d2!=='chimney' || !a || d.closed || !re.test(n) || /\bhob\b|island|ceiling/i.test(n)) return;
      if(!black && BLACK.test(n)) return; const p=+d.price||0; if(!p) return; const dw=Math.abs((a.w_mm||0)-wmm), silver=SILVER.test(n);
      const s=(silver ? 0 : 1e6)+dw*20+Math.abs(p-ref)*0.01; if(!best || s<best.s) best={ id, s, w:a.w_mm||0, price:Math.round(p), colour:silver ? 'silver' : 'not stated', name:n.replace(/\s*\(.*$/, '').replace(/Â/g, '') }; });
    return best; }
  function sinkOf(kind, unitW){ const re=SINKRE[kind]; if(!re) return null; let best=null;
    Object.keys(MODULES).forEach(id=>{ const d=MODULES[id]; if(d.d2!=='sink' || d.closed || !re.test(String(d.n||'')) || BLACK.test(String(d.n||''))) return; const w=Math.round((d.wFt||0)/MM); if(!w || w>unitW-40) return;
      const p=Math.round(+d.price||((d.hl||{}).price)||0); if(!best || w>best.w || (w===best.w && p<best.price)) best={ id, w, price:p, name:String(d.n).replace(/\s*\(.*$/, '') }; });
    return best; }
  // an appliance changed for another of its kind, where it stands (js/room_finish.js HL_SWAP_APPLIANCE)
  function swapAppliance(g, id){ const w=MODULES[id].wFt; g.setAttr('modType', id); g.setAttr('wft', w); g.offsetX(w*ftPx()/2); touch(g); }

  // the counter's stone, as a finish: the catalogue's own once its style is approved, else the look's (a granite or quartz,
  // priced at the counter rate as each is; its name and colour proposed to SKU Creator with the style, code pending)
  function counterKey(id, L){ const k=`kb:${id}:counter`; if(typeof FINISHES==='undefined') return null; if(FINISHES[k]) return k;
    const like=Object.keys(FINISHES).find(x=>/^ks:.*:counter$/.test(x) && FINISHES[x].stone===L.counter.stone && !FINISHES[x].ballpark) || null, base=like ? FINISHES[like] : (FINISHES.white || {});
    FINISHES[k]=Object.assign({}, base, { n:L.counter.name, col:L.counter.hex, edge:L.counter.hex, col3:parseInt(L.counter.hex.slice(1), 16), stone:L.counter.stone, splash:L.splash,
      style:'kb_'+id, styleName:L.name, styleRoom:'kitchen', role:'counter', code:L.counter.code, pending:true, ballpark:null, splashMarble:false, gloss:false, wood:false, tex:null });
    return k; }
  const finishOk=k=>typeof FINISHES!=='undefined' && !!FINISHES[k];

  /* ---------------- make the design's kitchen this style ---------------- */
  function apply(id, opts){
    opts=opts||{}; const L=lookOf(id), full=!!opts.full, house=v3House(); if(!L || typeof layer==='undefined' || (!READY.has(id) && !full)) return null;
    if(locked()){ if(!opts.quiet && window.SCHomes && SCHomes.toast) SCHomes.toast('The quotation is locked: unlock it to change the kitchen style.', 4500); return null; }
    const K=kitchens()[0]; if(!K) return null;
    const did={ look:id, name:L.name, catalogue:null, fronts:0, counter:null, splash:L.splash, uppers:L.uppers, removed:[], glass:{ at:L.glass.at, kind:L.glass.kind, metal:L.glass.metal, finish:GLASS_FIN[L.glass.kind], units:[], none:[] },
      chimney:null, sink:null, pulls:L.pulls, led:L.led, toe:L.toe, niche:L.niche, shelves:L.shelves, unpriced:[] };
    // the fronts and the counter: the catalogue's style when it has it, else the look's shades and stone
    const cat=!house && window.SCStyles && SCStyles.get ? SCStyles.get(L.ks) : null;
    if(cat && !cat.closed){ const r=SCStyles.apply(cat.id, { quiet:true }); did.catalogue=cat.id; did.fronts=r ? Object.values(r.count||{}).reduce((a, b)=>a+b, 0) : 0; did.counter=(cat.counter||{}).name || null; }
    else { const ck=counterKey(house ? 'v3house' : id, L);
      layer.find('.modular').filter(g=>inK(g, K)).forEach(g=>{ const r=role(g), k=r==='counter' ? ck : r==='base' ? L.base : r==='wall' || r==='loft' || r==='accent' ? L.wall : r==='tall' ? L.tall : null;
        if(!k || !finishOk(k) || g.getAttr('finish')===k) return; g.setAttr('finish', k); touch(g); if(r!=='counter') did.fronts++; });
      did.counter=L.counter.name;
      const P=params(); if(P) P.kitchenStyle=null; }   // the kitchen is the build's now: no catalogue style laid over it at the next build
    // on V3 the house scheme's glass goes on the kitchen's aluminium glass units in every build, not only a full one (PD, 15 Dec
    // 2026: "with some on the black aluminium frame"): the look's glass in a black frame
    if(house && L.glass.at!=='none') layer.find('.modular').filter(g=>inK(g, K) && /AGS/.test(hlOf(g).code||'')).forEach(g=>{
      if(g.getAttr('frame')===L.glass.metal && g.getAttr('glass')===GLASS_FIN[L.glass.kind]) return;
      g.setAttr('glass', GLASS_FIN[L.glass.kind]); g.setAttr('frame', L.glass.metal); touch(g); did.glass.units.push({ was:hlOf(g).code, as:hlOf(g).code, w:mmW(g), framed:L.glass.metal }); });
    // (11 Dec 2026, PD through the parent session: one slice first) a build lays the two tones, the counter and the backsplash;
    // the glass, chimney, sink and upper tier below run only with { full:true }, next steps until PD has seen the slice
    if(full){
    // the upper tier: wall units only, the lofts and what closes them taken out
    if(L.uppers==='wall'){ const lofts=layer.find('.modular').filter(g=>inK(g, K) && role(g)==='loft').concat(upperTier(K));
      lofts.forEach(g=>{ did.removed.push(hlOf(g).code || g.getAttr('modType')); g.destroy(); });
      if(window.HL_ORPHANS) try{ HL_ORPHANS(K).filter(o=>/loft panel/.test(o.why||'')).forEach(o=>{ did.removed.push(hlOf(o.g).code||''); o.g.destroy(); }); }catch(e){} }
    // the last build's glass units back to the solid units they were, so one look's glass never stays under another's
    const last=(params()||{}).kitchenBuild; ((last && last.glass && last.glass.units)||[]).forEach(u=>{ if(!u.uid || !u.from || !MODULES[u.from]) return;
      const g=layer.find('.modular').find(x=>x.getAttr('uid')===u.uid); if(!g || hlOf(g).code!==u.as) return;
      g.setAttr('modType', u.from); g.setAttr('glass', null); g.setAttr('frame', null); touch(g); });
    // the glass: the picked wall units swapped for their aluminium glass twins, the glass and the frame's metal on them
    glassPicks(K, L.glass.at).forEach(g=>{ const tw=glassTwin(g), was=hlOf(g).code||'', from=g.getAttr('modType');
      if(!tw){ did.glass.none.push(`${was} ${mmW(g)} mm: no aluminium glass unit of its make at its width`); return; }
      const before=+g.getAttr('price')||0; g.setAttr('modType', tw); g.setAttr('glass', GLASS_FIN[L.glass.kind]); g.setAttr('frame', L.glass.metal); touch(g);
      did.glass.units.push({ was, as:hlOf(g).code, w:mmW(g), price:+g.getAttr('price')||0, before, uid:g.getAttr('uid')||null, from }); });
    // units already in glass keep their place: the look's glass and metal on them too
    layer.find('.modular').filter(g=>inK(g, K) && /AGS/.test(hlOf(g).code||'') && L.glass.at!=='none').forEach(g=>{ if(g.getAttr('frame')===L.glass.metal && g.getAttr('glass')===GLASS_FIN[L.glass.kind]) return;
      g.setAttr('glass', GLASS_FIN[L.glass.kind]); g.setAttr('frame', L.glass.metal); touch(g); });
    // the chimney: the catalogue's of the look's kind (a pyramid look whose only pyramid is black takes a box)
    layer.find('.modular').filter(g=>inK(g, K) && defOf(g).d2==='chimney' && (defOf(g).hlAppliance||{}).role!=='chimneyIsland').forEach(g=>{
      const d=defOf(g), wasName=String(d.n||'').replace(/\s*\(.*$/, '').replace(/Â/g, ''), was=+g.getAttr('price')||0, wmm=((d.hlAppliance||{}).w_mm) || mmW(g), black=L.chimney.fin==='black';
      let kind=L.chimney.kind, c=HOODRE[kind] && HOODRE[kind].test(wasName) && (black || !BLACK.test(wasName)) ? { id:g.getAttr('modType'), name:wasName, price:Math.round(was), kept:true } : chimneyOf(kind, wmm, was, black), why=null;
      if(!c && kind==='pyramid'){ why='the catalogue\'s one pyramid chimney is black: a straight box instead'; kind='box'; c=chimneyOf('box', wmm, was, black); }
      if(!c){ did.chimney={ kind:L.chimney.kind, fin:L.chimney.fin, kept:wasName, why:`no ${L.chimney.kind} chimney in the catalogue${black ? '' : ' that is not black'}: the design's kept` }; return; }
      if(!c.kept) swapAppliance(g, c.id);
      did.chimney={ kind, fin:L.chimney.fin, code:c.id, name:c.name, colour:c.colour || (SILVER.test(c.name) ? 'silver' : 'not stated'), price:Math.round(+g.getAttr('price')||c.price), was:Math.round(was), wasName, kept:!!c.kept, why }; });
    // the sink: the catalogue's of the look's kind, the largest its sink unit takes
    layer.find('.modular').filter(g=>inK(g, K) && defOf(g).d2==='sink').forEach(g=>{
      const host=layer.find('.modular').filter(u=>inK(u, K) && hlOf(u).group==='Base' && /sink/i.test(hlOf(u).role||'') && sideOf(u)===sideOf(g)).sort((a, b)=>Math.abs(alongOf(a)-alongOf(g))-Math.abs(alongOf(b)-alongOf(g)))[0];
      const uw=host ? mmW(host) : 600, s=sinkOf(L.sink, uw), was=+g.getAttr('price')||0, wasName=String(defOf(g).n||'').replace(/\s*\(.*$/, '');
      if(!s){ did.sink={ kind:L.sink, kept:wasName, why:`no ${L.sink} sink in the catalogue that its ${uw} mm unit takes` }; return; }
      if(g.getAttr('modType')!==s.id) swapAppliance(g, s.id);
      did.sink={ kind:L.sink, code:s.id, name:s.name, w:s.w, price:Math.round(+g.getAttr('price')||s.price), was:Math.round(was), wasName, unit:uw }; });
    } else did.next=["glass shutters on the wall units", "the chimney of the look's kind", "the sink of its kind", "the upper tier", "pulls, LED, niche and shelves"];
    // kept as choices, not priced: the catalogue has no line for them yet
    if(L.pulls) did.unpriced.push(`pulls in ${L.pulls==='tone' ? "the base units' own tone" : L.pulls==='brass' ? 'brass' : 'brushed steel'}: a unit's handle is the one it is built with, no metal is chosen in the catalogue`);
    if(L.led) did.unpriced.push('a warm line under the wall units'+(L.toe ? ' and along the plinth' : '')+': no LED profile in the catalogue');
    if(L.niche) did.unpriced.push('a lit open niche at a run\'s end: no open wall unit in the catalogue but the microwave\'s and the L corner\'s');
    if(L.shelves) did.unpriced.push('open wall shelves where a wall has no wall unit: none for a kitchen in the catalogue');
    const P=params(); if(P) P.kitchenBuild=JSON.parse(JSON.stringify(did));
    if(typeof updateSummary==='function') updateSummary(); layer.batchDraw();
    if(typeof refresh3DIfActive==='function') refresh3DIfActive();
    if(window.SCHomes && SCHomes.changed) SCHomes.changed();
    if(!opts.quiet && window.SCHomes && SCHomes.toast) SCHomes.toast(`Kitchen in <b>${L.name}</b>: ${did.fronts} fronts, the counter in ${did.counter}${did.glass.units.length ? `, ${did.glass.units.length} glass unit${did.glass.units.length>1 ? 's' : ''}` : ''}${did.chimney && did.chimney.name ? ', '+did.chimney.name : ''}${did.sink && did.sink.name ? ', '+did.sink.name : ''}${did.removed.length ? `, ${did.removed.length} loft${did.removed.length>1 ? 's' : ''} taken out` : ''}. Ctrl+Z undoes it.`, 7000);
    return did;
  }

  // a kitchen in shades a person picked (js/kitchen_photo.js: the nearest the catalogue sells to a kitchen photo's, PD 12 Dec
  // 2026: "apply them to the finish and colour style of the kitchen (not change anything else based on it)"): the base, wall
  // and tall units' fronts and the counter's stone only; the units, glass, chimney, sink and backsplash stay the design's.
  // A shade null keeps what is there; the tall units left out go with the base (a photo with none)
  function shades(sp, opts){
    opts=opts||{}; sp=sp||{}; if(typeof layer==='undefined') return null;
    if(locked()){ if(!opts.quiet && window.SCHomes && SCHomes.toast) SCHomes.toast('The quotation is locked: unlock it to change the kitchen\'s colours.', 4500); return null; }
    const K=kitchens()[0]; if(!K) return null;
    const price=()=>layer.find('.modular').filter(g=>inK(g, K)).reduce((a, g)=>a+(+g.getAttr('price')||0), 0), was=price();
    const pick={ base:sp.base||null, wall:sp.wall||null, tall:sp.tall!==undefined ? sp.tall : (sp.base||null), counter:sp.counter||null };   // (tall given as null: kept)
    const did={ look:'photo', name:sp.name||'From a photo', shades:pick, fronts:0, counter:null };
    layer.find('.modular').filter(g=>inK(g, K)).forEach(g=>{ const r=role(g), k=r==='counter' ? pick.counter : r==='base' ? pick.base : r==='wall' || r==='loft' || r==='accent' ? pick.wall : r==='tall' ? pick.tall : null;
      if(!k || !finishOk(k) || g.getAttr('finish')===k) return;
      if(r==='counter') g.setAttr('stonePick', FINISHES[k].stone==='quartz' ? 'quartz' : 'granite');
      g.setAttr('finish', k); touch(g); if(r!=='counter') did.fronts++; });
    did.counter=pick.counter && FINISHES[pick.counter] ? FINISHES[pick.counter].n : null; did.change=Math.round(price()-was);
    const P=params(); if(P){ P.kitchenStyle=null; P.kitchenBuild=JSON.parse(JSON.stringify(did)); }
    if(typeof updateSummary==='function') updateSummary(); layer.batchDraw();
    if(typeof refresh3DIfActive==='function') refresh3DIfActive();
    if(window.SCHomes && SCHomes.changed) SCHomes.changed();
    return did;
  }

  // a design rebuilt (the reveal, a redesign) keeps its kitchen style: the build made again on the new units, before the budget fit
  const _build=window.buildDesign;
  if(typeof _build==='function') window.buildDesign=function(){ const r=_build.apply(this, arguments);
    try{ const P=params(), b=P && P.kitchenBuild; if(b && LOOKS[b.look] && !window.SC_KB_SKIP) apply(b.look, { quiet:true });
      else if(b && b.look==='photo' && b.shades && !window.SC_KB_SKIP) shades(Object.assign({ name:b.name }, b.shades), { quiet:true }); }catch(e){ console.warn('[kitchen build]', e); }
    return r; };

  /* ---------------- the 3D: what the core draws of it ---------------- */
  // drawn wherever the design is drawn (v3, v4, v4 for visitors' bake, the deployed build): the backsplash's printed band
  // 300 mm over the counter, a panel of patterned tile behind the hob, the backsplash carried up behind the hood to the
  // uppers' top line where the wall is solid (PD, 6 Dec 2026: nothing over the hood), and the pulls in the build's metal
  const TEXS=new Map();
  function canvasTex(key, W, H, draw){ if(TEXS.has(key)) return TEXS.get(key); const c=document.createElement('canvas'); c.width=W; c.height=H; draw(c.getContext('2d'), W, H);
    const t=new THREE.CanvasTexture(c); t.wrapS=t.wrapT=THREE.RepeatWrapping; t.anisotropy=8; if('colorSpace' in t) t.colorSpace=THREE.SRGBColorSpace; else if('encoding' in t) t.encoding=THREE.sRGBEncoding; TEXS.set(key, t); return t; }
  function bandTex(hex, on){ return canvasTex(`kband:${hex}:${on}`, 512, 64, (x, W, H)=>{ x.fillStyle=hex; x.fillRect(0, 0, W, H); x.fillStyle=on; x.fillRect(0, 0, W, 6); x.fillRect(0, H-6, W, 6);
    for(let i=0;i<4;i++){ const cx=i*W/4+W/8, cy=H/2; x.fillStyle=on; x.beginPath(); for(let k=0;k<8;k++){ const a=k*Math.PI/4, r=k%2 ? 8 : 20; x.lineTo(cx+Math.cos(a)*r, cy+Math.sin(a)*r*0.85); } x.closePath(); x.fill();
      x.fillStyle='#d9a43a'; x.beginPath(); x.arc(cx, cy, 5, 0, Math.PI*2); x.fill(); x.fillStyle=on; x.beginPath(); x.arc(i*W/4, cy, 5, 0, Math.PI*2); x.fill(); } }); }
  const PULL={ brass:{ color:'#b8955a', metalness:0.9, roughness:0.32 }, steel:{ color:'#c9ccd0', metalness:0.9, roughness:0.3 } };
  // a dado piece: its box, its long axis, the face toward the room (away from the wall behind it)
  function faceOf(o, walls){ const b=new THREE.Box3().setFromObject(o), c=b.getCenter(new THREE.Vector3()), sz=b.getSize(new THREE.Vector3()), ax=sz.x>=sz.z ? 'x' : 'z', th=ax==='x' ? 'z' : 'x';
    let n=0; const w=walls.map(m=>new THREE.Box3().setFromObject(m)).filter(B=>B.min[ax]<b.max[ax] && B.max[ax]>b.min[ax] && Math.abs(B.getCenter(new THREE.Vector3())[th]-c[th])<1.5)
      .sort((A, B)=>Math.abs(A.getCenter(new THREE.Vector3())[th]-c[th])-Math.abs(B.getCenter(new THREE.Vector3())[th]-c[th]))[0];
    n=w ? Math.sign(c[th]-w.getCenter(new THREE.Vector3())[th]) || 1 : 1;
    return { b, c, ax, th, n, front:n>0 ? b.max[th] : b.min[th] }; }
  function plane(scene, F, a0, a1, y0, y1, off, m){ const w=a1-a0, h=y1-y0; if(w<0.05 || h<0.05) return null;
    const p=new THREE.Mesh(new THREE.PlaneGeometry(w, h), m), am=(a0+a1)/2; p.position[F.ax]=am; p.position.y=(y0+y1)/2; p.position[F.th]=F.front+F.n*off;
    p.rotation.y=F.th==='z' ? (F.n>0 ? 0 : Math.PI) : (F.n>0 ? Math.PI/2 : -Math.PI/2); p.receiveShadow=true; p.userData.kitchenBuild=true; scene.add(p); return p; }
  function tiled(base, w, h){ const m=base.clone(); m.userData=Object.assign({}, base.userData, { kitchenBuild:true }); if(base.map){ m.map=base.map.clone(); m.map.needsUpdate=true; m.map.repeat.set(w/(base.userData.tileX||base.userData.tile||1), h/(base.userData.tileY||base.userData.tile||1)); } return m; }
  function draw3D(scene){
    const P=params(), B=P && P.kitchenBuild; if(!B || !LOOKS[B.look] || !window.THREE) return;
    scene.updateMatrixWorld(true);
    const walls=(scene.userData.walls||[]).filter(o=>o.isMesh), dados=[]; scene.traverse(o=>{ if(o.isMesh && o.material && !Array.isArray(o.material) && o.material.userData && o.material.userData.dado && !o.userData.kitchenBuild) dados.push(o); });
    const groups=scene.children.filter(g=>g.isGroup && g.userData.node && g.userData.node.hasName && g.userData.node.hasName('modular') && g.visible!==false && inK(g.userData.node));
    const box=g=>new THREE.Box3().setFromObject(g), dOf=g=>defOf(g.userData.node), hOf=g=>dOf(g).hl||{};
    const ray=new THREE.Raycaster();
    const behind=(c, F)=>Math.abs(c[F.th]-F.front)<3.2;
    const at=(F, g)=>{ const b=box(g); return b.max[F.ax]>F.b.min[F.ax]+0.05 && b.min[F.ax]<F.b.max[F.ax]-0.05 && behind(b.getCenter(new THREE.Vector3()), F); };
    const done={ band:0, panel:0, overHood:0, pulls:0 };
    dados.forEach(o=>{ const u=o.material.userData, F=faceOf(o, walls), len=F.b.max[F.ax]-F.b.min[F.ax], h=F.b.max.y-F.b.min.y;
      // the printed band, 75 mm high and 300 mm over the counter, where the splash is tall enough for it
      if(u.band && h>1.4){ const m=new THREE.MeshStandardMaterial({ map:(()=>{ const t=bandTex(u.ground||'#e4d6bb', u.band).clone(); t.needsUpdate=true; t.repeat.set(len/(600*MM), 1); return t; })(), roughness:0.2 });
        if(plane(scene, F, F.b.min[F.ax], F.b.max[F.ax], F.b.min.y+300*MM, F.b.min.y+375*MM, 0.004, m)) done.band++; }
      // a panel of patterned tile behind the hob, the splash's height
      if(u.panel && window.SCStyles && SCStyles.dadoMat) groups.filter(g=>dOf(g).d2==='hob' && at(F, g)).forEach(g=>{ const b=box(g), c=b.getCenter(new THREE.Vector3()), w=Math.min((b.max[F.ax]-b.min[F.ax])+0.7, 3.3);
        const a0=Math.max(F.b.min[F.ax], c[F.ax]-w/2), a1=Math.min(F.b.max[F.ax], c[F.ax]+w/2), base=SCStyles.dadoMat(null, u.panel); if(base && plane(scene, F, a0, a1, F.b.min.y, F.b.max.y, 0.008, tiled(base, a1-a0, h))) done.panel++; });
      // over the hood: the splash carried up to the uppers' top line between the wall units beside it, where the wall is solid
      if(u.overHood) groups.filter(g=>dOf(g).d2==='chimney' && at(F, g)).forEach(g=>{ const hb=box(g), hc=hb.getCenter(new THREE.Vector3());
        const hung=groups.filter(x=>x!==g && ['Wall', 'Loft', 'Tall'].includes(hOf(x).group) && behind(box(x).getCenter(new THREE.Vector3()), F)).map(box);
        const top=hung.length ? Math.max(...hung.map(b=>b.max.y)) : null, y0=F.b.max.y; if(top==null || top-y0<0.5) return;
        const lo=Math.max(hb.min[F.ax]-0.4, ...hung.filter(b=>b.max[F.ax]<=hc[F.ax]+0.05 && b.max.y>y0+0.2).map(b=>b.max[F.ax]));
        const hi=Math.min(hb.max[F.ax]+0.4, ...hung.filter(b=>b.min[F.ax]>=hc[F.ax]-0.05 && b.max.y>y0+0.2).map(b=>b.min[F.ax]));
        if(hi-lo<0.8) return;
        // the wall behind it solid all the way up (a window over the hob keeps its view)
        for(let y=y0+0.25; y<top-0.1; y+=0.5){ const P0=new THREE.Vector3(); P0[F.ax]=(lo+hi)/2; P0.y=y; P0[F.th]=F.front+F.n*2; const dir=new THREE.Vector3(); dir[F.th]=-F.n; ray.set(P0, dir); ray.far=4;
          const w=ray.intersectObjects(walls, false)[0]; if(!w || Math.abs(w.distance-2)>0.6) return; }
        if(plane(scene, F, lo, hi, y0, top, 0.006, tiled(o.material, hi-lo, top-y0))) done.overHood++; });
    });
    // the pulls in the build's metal (a handle's metal, drawn: no line chooses it); 'tone' in the base units' own colour
    if(B.pulls && (PULL[B.pulls] || B.pulls==='tone')){ const FN=typeof FINISHES!=='undefined' ? FINISHES : {}, cache={};
      groups.forEach(g=>{ const r=role(g.userData.node); if(!['base', 'wall', 'tall'].includes(r)) return; const gb=box(g);
        const spec=B.pulls==='tone' ? { color:(FN[g.userData.node.getAttr('finish')]||{}).col || '#9a9288', metalness:0.25, roughness:0.4 } : PULL[B.pulls], key=JSON.stringify(spec);
        const m=cache[key] || (cache[key]=new THREE.MeshStandardMaterial(spec));
        g.traverse(o=>{ const mm=o.isMesh && o.material; if(!mm || Array.isArray(mm) || o.userData.skirting || !/\|metal\|/.test(mm.name||'')) return; const b=new THREE.Box3().setFromObject(o);
          if(b.min.y-gb.min.y<0.1 && b.max.y-b.min.y<0.5) return;   // the plinth's skirting stays aluminium
          o.material=m; done.pulls++; }); }); }
    scene.userData.kitchenBuild3D=done;
  }
  const _b3=window.build3DScene;
  if(typeof _b3==='function') window.build3DScene=function(){ const r=_b3.apply(this, arguments);
    try{ const sc=typeof v3_scene!=='undefined' ? v3_scene : null; if(sc) draw3D(sc); }catch(e){ console.warn('[kitchen build] 3D', e); }
    return r; };

  window.SCKitchenBuild={
    ready:id=>READY.has(id), list:()=>Object.keys(LOOKS).filter(id=>READY.has(id)).map(id=>Object.assign({ id }, JSON.parse(JSON.stringify(LOOKS[id])))),
    look:id=>LOOKS[id] ? JSON.parse(JSON.stringify(LOOKS[id])) : null,
    apply, shades, counter:id=>LOOKS[id] ? counterKey(id, LOOKS[id]) : null, current:()=>{ const P=params(); return (P && P.kitchenBuild) || null; },
    clear:()=>{ const P=params(); if(P) delete P.kitchenBuild; },
    glassTwin, chimneyOf, sinkOf, GLASS_FIN, _picks:(at)=>{ const K=kitchens()[0]; return K ? glassPicks(K, at).map(g=>hlOf(g).code) : []; }, _upper:()=>{ const K=kitchens()[0]; return K ? upperTier(K).length : 0; },
  };
})();
