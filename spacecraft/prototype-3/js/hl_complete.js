/* ===================== SpaceCraft Canvas: the rest of the catalogue =====================
   PD, 17 Oct 2026: "make sure that all of these items are actually going through, because this is what really makes
   the entire design complete". js/hl_catalogue.js makes SKU Creator's units (cabinets, site work, panelling); this file
   makes the rest of its export (data/hl_catalogue.js) usable on the canvas:
   - Curtains and blinds (HL_CATALOGUE.furnishings): units made to a window (d2 'hlcurtain', a run): as wide as the
     window and a stack each side, from the rod over it to the floor (a blind in the window, sill to head). Priced off
     SKU Creator's own price at that width, the next width it priced up (a curtain's panels come whole), and by the drop
     too for one priced by the sq ft. Quoted as furnishings (js/editor.js quoteTotals), not woodwork.
   - Wardrobe internals (internals): what each bay of a wardrobe holds (hanging, long hanging, shelves, drawers), kept
     on the wardrobe (attr internals). PD: the wardrobe's price takes them in, so they break its price down (the quote
     shows them inside the wardrobe, js/quote_summary.js) and add nothing on top; their make cost (SKU Creator's cut
     list at market rates) goes into what the wardrobe costs us, for the margin.
   - False ceilings (ceilings): HL_CEILING_PRICE(room) prices a room's false ceiling by the catalogue's own (its band,
     cove and downlights in a room that size), in place of the rate card's sq ft rate (engine/quote.js services). A room
     drawn in parts has one false ceiling over all of them (HL_FC_PARTS, HL_FC_SHARE), its band along the hard walls only.
   - HomeLane hobs and chimneys (appliances): appliance units (d2 'hob', 'chimney') with their own model and store
     price, so the kitchen rules stand them where the generic ones stood (js/rules_complete.js).
   - HL_CURTAIN_AT(room, opening): js/real3d.js draws no curtain of its own at a window a priced one hangs at.
   - HL_PLACED_EXTRA(): the SKUs a design uses that are not units or pieces (a room's paint, wallpaper, false ceiling,
     glass panelling, the internals in its wardrobes, its HomeLane appliances), for the coverage check
     (Protos tools/catalogue-coverage.mjs).
   Loaded right after js/hl_catalogue.js; everything that draws or reads the canvas runs inside a function, so it loads
   headless too (engine/canvas.cjs). */
(function(){
  const cat = window.HL_CATALOGUE;
  if(!window.HL_MODE || !cat) return;
  const MM_FT = 1/304.8, mmOf = ft => Math.round((ft||0)*304.8);
  const defOf = g => (typeof MODULES!=='undefined' ? MODULES : {})[g.getAttr('modType')];
  // the value at the next size up a table was sampled at ([[size, value]] or two axes), past its end pro rata
  const nextUp = (xs, x) => { let i=xs.findIndex(v=>v>=x-0.5); return i<0 ? xs.length-1 : i; };
  const fromAt = (at, x) => { if(!at || !at.length) return null; const i=at.findIndex(([w])=>w>=x-0.5); return i>=0 ? at[i][1] : at[at.length-1][1]*x/at[at.length-1][0]; };
  const fromGrid = (xs, ys, grid, x, y) => { if(!grid || !grid.length) return null; const i=nextUp(xs, x), j=nextUp(ys, y);
    let v=grid[j][i]; if(x>xs[xs.length-1]) v*=x/xs[xs.length-1]; if(y>ys[ys.length-1]) v*=y/ys[ys.length-1]; return v; };

  /* ---------------- curtains and blinds ---------------- */
  window.HL_FURNISH = {};                       // role -> [ids]
  (cat.furnishings||[]).forEach(f=>{
    const blind = f.kind==='blind';
    MODULES[f.id] = { id:f.id, n:f.name, room:'Living', kind:'run', d2:'hlcurtain', wFt:f.w_mm*MM_FT, lenFt:f.w_mm*MM_FT, minLenFt:450*MM_FT,
      depthFt:(blind ? 70 : 160)*MM_FT, heightFt:f.drop_mm*MM_FT, mountFt:0, price:f.price, finish:'asis', furnishing:true, hl:f, closed:!!f.closed,
      mat:`${f.name} · made to the window${f.price_basis ? ' · price: '+f.price_basis : ''}` };
    if(!f.closed) (HL_FURNISH[f.role] = HL_FURNISH[f.role] || []).push(f.id);
  });
  // its price at a width and drop: SKU Creator's grid (its price rule at each: fabric by the metre grows with the drop, the
  // rod or track with the width), the next size up; else its widths at its own drop, scaled by the drop
  const upTo = (xs, x) => { const i=xs.findIndex(v=>v>=x-0.5); return i>=0 ? i : xs.length-1; };
  window.HL_CURTAIN_PRICE = (f, wmm, dmm) => {
    if(f.grid && f.widths && f.drops && f.widths.length && f.drops.length){ const row=f.grid[upTo(f.drops, dmm||f.drop_mm)], p=row && row[upTo(f.widths, wmm||f.w_mm)];
      if(p>0) return Math.round(p*(wmm>f.widths[f.widths.length-1] ? wmm/f.widths[f.widths.length-1] : 1)); }
    let p=fromAt(f.at, wmm); if(p==null) p=f.price||0; if(f.by_drop && f.drop_mm && dmm) p*=dmm/f.drop_mm; return Math.round(p); };
  // its fabric: a curtain SKU Creator lists store designs for (furnishings[].fabrics: colour, pattern, photo) is made
  // in one of them, kept as its finish 'fab:<id>' (saved, undone, copied and sent like any finish). Priced by the
  // panel, so a design's price is the SKU's times its price_k (PD, 17 Oct 2026: change the curtain colours and patterns)
  window.HL_FABRIC = (f, fk) => { const m=/^fab:(.+)$/.exec(fk||''), list=(f && f.fabrics) || []; return m ? list.find(x=>x.id===m[1]) || null : null; };
  // the store design nearest a colour the brief asked for, if one is near it (about 45 a channel at most): else none,
  // and the curtain keeps the tint
  window.HL_FABRIC_NEAR = (f, hex, max=6075) => { const list=(f && f.fabrics) || [], rgb=h=>{ const n=parseInt(String(h||'').replace('#',''), 16); return [n>>16&255, n>>8&255, n&255]; };
    if(!list.length || !/^#[0-9a-f]{6}$/i.test(hex||'')) return null; const a=rgb(hex);
    const best=list.map(x=>{ const b=rgb(x.colour); return { x, d:(a[0]-b[0])**2+(a[1]-b[1])**2+(a[2]-b[2])**2 }; }).sort((p, q)=>p.d-q.d)[0];
    return best && best.d<=max ? best.x : null; };
  const curtainColour = (f, fk) => { const fab=HL_FABRIC(f, fk); return fab ? fab.colour : /^#/.test(fk||'') ? fk : f.color; };

  /* ---------------- AC, ceiling fans and wall lights ---------------- */
  // PD, 17 Oct 2026: "add one air conditioner ... 1-2 ceiling fans; some fancy lights along with wiring; pick from the
  // HomeLane store", then "add the AC, fan and some of the lighting as props in the bedrooms and the living room".
  // SKU Creator's fixtures (HL_CATALOGUE.fixtures) are loose pieces (Valence > Electrical) at their store price, hung
  // where they are fixed: an AC or a wall light on the wall at its mount height, a fan from the ceiling, its top at the
  // ceiling. Each takes its wiring point (HL_CATALOGUE.wiring, by wiring_code), quoted with it as an electrical service
  // (js/room_finish.js). The rules place them (js/rules_complete.js fixtures).
  const FIX = (cat.fixtures||[]).filter(f=>f.live!==false && !f.closed), WIRE = (cat.wiring||[]).filter(w=>w.live!==false && !w.closed);
  window.HL_FIXTURES = {};                      // role -> [ids]
  if(typeof SKU_META!=='undefined') FIX.forEach(f=>{
    SKU_META[f.id] = { n:f.name, c:'Electrical', p:f.price||0, hl:f, rotY:f.rot_y||0, fixture:f };
    (HL_FIXTURES[f.role] = HL_FIXTURES[f.role] || []).push(f.id);
    if(window.LOOSE_MATERIAL) LOOSE_MATERIAL[f.id] = `${f.type||f.name}, ${f.brand||''} · priced as its HomeLane Store listing: ${f.price_basis||''}`;
  });
  if(FIX.length && typeof CAT_ORDER!=='undefined' && Array.isArray(CAT_ORDER) && !CAT_ORDER.includes('Electrical')) CAT_ORDER.push('Electrical');
  window.HL_FIXTURE = id => ((typeof SKU_META!=='undefined' ? SKU_META : {})[id]||{}).fixture || null;
  // where it hangs: a wall fixture by its underside off the floor, a fan its top at the ceiling (the 3D wall height)
  // an AC about 2 ft higher than SKU Creator's usual-practice 1800 mm underside, its top about 150 mm under the ceiling
  // (PD, 18 Oct 2026: "move it up towards the ceiling by about 2 ft"); in 3D it stays under a false ceiling over it
  const WALL_FT = () => (typeof WALL_H==='number' ? WALL_H : 9);
  window.HL_FIXTURE_MOUNT = f => !f ? 0 : f.mount==='ceiling' ? Math.max(7, WALL_FT()-(f.h_mm||f.mount_mm||400)*MM_FT)
    : f.role==='acSplit' ? Math.min((f.mount_mm||1800)*MM_FT+2, WALL_FT()-(f.h_mm||300)*MM_FT-0.5) : (f.mount_mm||0)*MM_FT;
  window.HL_WIRING_OF = f => (f && WIRE.find(w=>w.code===f.wiring_code)) || null;

  /* ---------------- wardrobe internals ---------------- */
  const INT = cat.internals || [];
  const intByRole = {}; INT.forEach(i=>{ if(!i.closed) intByRole[i.role] = intByRole[i.role] || i; });
  const isWardrobe = d => !!(d && d.hl && d.hl.group==='Wardrobe' && d.d2==='hl' && !/Filler$|Loft$|^wardrobeLoft$/.test(d.hl.role||''));
  window.HL_IS_WARDROBE = isWardrobe;
  // its bays: one a shutter pair, about 900 mm (a 450 mm single door is a bay of its own), inside its sides
  window.HL_BAYS = wmm => { const n=Math.max(1, Math.round(wmm/900)); const w=Math.max(300, Math.round((wmm-18*(n+1))/n)); return Array.from({ length:n }, ()=>w); };
  // what its bays hold, from what the brief says about how they live (customers say how they live, never what goes in):
  // folded clothes or an elderly parent take drawers they can reach; sarees and long dresses a long hanging bay; a child's
  // room shelves; otherwise hanging beside shelves
  window.HL_INTERNALS_PLAN = (n, room) => {
    const s=((typeof currentCustomer!=='undefined' && currentCustomer && currentCustomer.signals)||{}), words=[...(s.mustHaves||[]), ...(s.stylePrefs||[]), ...(s.internals||[])].join(' ').toLowerCase();
    const kid=/kid|child|toddler|aanya|study/.test(String(room||'').toLowerCase()), drawers=/drawer|folded|elderly|parent|reach/.test(words), longs=/saree|sari|long dress|lehenga|formal/.test(words);
    const said=(s.internals||[]).filter(r=>['drawers','hanging','longHang','shelves'].includes(r));
    const order=said.length && !kid ? said : kid ? ['shelves','hanging','drawers'] : [drawers ? 'drawers' : 'hanging', longs ? 'longHang' : drawers ? 'hanging' : 'shelves', 'shelves', 'hanging'];
    return Array.from({ length:n }, (_, i)=>order[i % order.length]).map(r=>intByRole[r] ? r : (intByRole.shelves ? 'shelves' : Object.keys(intByRole)[0])).filter(Boolean);
  };
  // a SKU Creator wardrobe's own bays (PD, 21 Oct 2026: internals are part of the wardrobe): as SKU Creator builds them,
  // their widths with the width it is made to; null for one without
  // (an empty list: its module fits its own interior, its drawers and fixed shelves, so it takes nothing more)
  const skuBays = (d, wmm) => { const b=d && d.hl && d.hl.bays; if(!b) return null; if(!b.length) return [];
    const f=(wmm-18*(b.length+1))/b.reduce((t, x)=>t+x.w, 0) || 1; return b.map(x=>Math.round(x.w*f)); };
  // the bays a wardrobe of that width is planned with, in a room of that name (the cut list plans a saved design's by it)
  window.HL_INTERNALS_FOR = (d, wmm, roomLabel) => {
    if(!isWardrobe(d) || !INT.length) return [];
    const bays=skuBays(d, wmm) || HL_BAYS(wmm), plan=HL_INTERNALS_PLAN(bays.length, roomLabel);
    return bays.map((w, i)=>({ role:plan[i], w }));
  };
  window.HL_INTERNALS_OF = g => {
    const d=defOf(g); if(!isWardrobe(d) || !INT.length) return [];
    const kept=g.getAttr('internals'); if(Array.isArray(kept) && kept.length) return kept;
    const room=typeof roomOf==='function' && roomOf(g);
    return HL_INTERNALS_FOR(d, mmOf(g.getAttr('wft')||d.wFt), room && room.getAttr('roomLabel'));
  };
  window.HL_INTERNAL_PRICE = (it, wmm, hmm) => Math.round(fromGrid(it.bay.w, it.bay.h, it.grid, wmm, hmm) ?? it.price ?? 0);
  // its make cost at that width (SKU Creator's cut list at market rates, at its default height), by the height too;
  // only the make: an internal goes in with the wardrobe, its delivery and fitting are the wardrobe's
  window.HL_INTERNAL_MAKE = (it, wmm, hmm) => { const at=(it.cost_at||[]).map(([w, c])=>[w, c]); const c=fromAt(at, wmm);
    return HL_ROUND_COST((c ?? (it.cost && it.cost.make) ?? 0) * (hmm && it.bay.h0 ? hmm/it.bay.h0 : 1)); };
  // the internals in a wardrobe, priced inside its price: [{ role, code, name, w, price, make }]
  window.HL_INTERNAL_LINES = g => {
    const d=defOf(g); if(!isWardrobe(d)) return [];
    const hmm=Math.max(900, mmOf(g.getAttr('hft')||d.heightFt)-150);
    return HL_INTERNALS_OF(g).map(b=>{ const it=intByRole[b.role] || INT.find(x=>x.role===b.role); if(!it) return null;
      return { role:b.role, code:it.code, sku_id:it.sku_id, name:it.name, w:b.w, price:HL_INTERNAL_PRICE(it, b.w, hmm), make:HL_INTERNAL_MAKE(it, b.w, hmm) }; }).filter(Boolean);
  };
  window.HL_INTERNALS = { list:INT, byRole:intByRole };
  // what its bays' fittings add to or take off its price: a SKU Creator wardrobe is priced with its bays as SKU Creator
  // fills them (hanging beside shelves), so a bay holding another fitting is the difference SKU Creator prices for that
  // swap, by the width it is made to; nothing for one without SKU Creator's bays (its internals priced inside its price)
  window.HL_SWAP_PRICE = g => {
    const d=defOf(g), b=d && d.hl && d.hl.bays; if(!isWardrobe(d) || !b || !b.length) return 0;
    const kept=g.getAttr('internals'); if(!Array.isArray(kept) || !kept.length) return 0;
    const ws=skuBays(d, mmOf(g.getAttr('wft')||d.wFt));
    return Math.round(kept.reduce((t, k, i)=>{ const x=b[i]; return !x || !x.swap || k.role===x.role ? t : t+(x.swap[k.role]||0)*(ws[i]/x.w); }, 0));
  };

  // the unit panel's bays (PD, 21 Oct 2026: "if you don't like this internal, swap either this or this"): each bay's
  // fitting, and what each other one adds or takes off (js/hl_grades.js puts the rows under the boards)
  const ROLE_NAME = { hanging:'Hanging', longHang:'Long hanging', shelves:'Shelves', drawers:'Drawers' };
  window.HL_BAY_ROWS = g => {
    const d=defOf(g); if(!isWardrobe(d)) return '';
    const list=HL_INTERNALS_OF(g); if(!list.length) return '';
    const b=d.hl && d.hl.bays, ws=skuBays(d, mmOf(g.getAttr('wft')||d.wFt));
    const money = n => Math.round(n) ? `${n>0 ? '+' : '−'}₹${Math.abs(Math.round(n)).toLocaleString('en-IN')}` : 'no change';
    const swapAt = (i, role) => { const x=b && b[i]; return x && x.swap ? (x.swap[role]||0)*(ws[i]/x.w) : 0; };
    return list.map((k, i)=>`<div class="prop-row"><span class="k">Bay ${i+1}${k.w ? ` · ${k.w} mm` : ''}</span><span class="v"><select class="pf" onchange="setWardrobeBay(${i},this.value)">`
      + Object.keys(intByRole).map(r=>`<option value="${r}" ${r===k.role ? 'selected' : ''}>${ROLE_NAME[r]||r}${r===k.role || !b ? '' : ` (${money(swapAt(i, r)-swapAt(i, k.role))})`}</option>`).join('')
      + `</select></span></div>`).join('')
      + `<div style="font-size:11px;color:#646363;line-height:1.4;margin:-4px 0 8px">${b ? "Its internals are in its price as SKU Creator fits its bays; a swap adds or takes off the difference." : 'Its internals are in its price.'}</div>`;
  };
  window.setWardrobeBay = function(i, role){
    if(typeof selected==='undefined' || !selected || !selected.getAttr('isModular') || !intByRole[role]) return;
    const list=HL_INTERNALS_OF(selected).map(x=>Object.assign({}, x)); if(!list[i]) return;
    list[i].role=role; selected.setAttr('internals', list);
    if(typeof repriceModule==='function') repriceModule(selected);
    if(typeof updateSummary==='function') updateSummary();
    if(typeof layer!=='undefined') layer.batchDraw();
    if(typeof renderProps==='function') renderProps();
  };

  /* ---------------- false ceilings ---------------- */
  const CEIL = (cat.ceilings||[]).filter(c=>!c.closed);
  // a room with no design chosen has the peripheral cove (FC-PER-COVE), as before the island, stepped and round ones
  // came (release 41 lists the island first, 17 Oct 2026)
  const CEIL0 = CEIL.find(c=>c.layout==='peripheral') || CEIL[0];
  window.HL_CEILINGS = CEIL;
  window.HL_CEILING_OF = id => (id && CEIL.find(x=>x.id===id)) || CEIL0 || null;
  window.HL_CEILING_PRICE = (wft, hft, id) => { const c=HL_CEILING_OF(id); if(!c) return null;
    const a=mmOf(Math.max(wft, hft)), b=mmOf(Math.min(wft, hft)); return Math.round(fromGrid(c.room_w, c.room_d, c.grid, a, b) || 0); };

  // a room drawn in parts has one false ceiling (PD, 26 Oct 2026: "when the rooms have the same category or name, they
  // should be treated as the same room ... the false ceiling should extend to the hard walls and not consider the lines in
  // between"). Its parts are the room's space (js/space_rules.js SCSpace: living or dining parts that open into each
  // other, or the parts of one name); they are switched on, off or to an option together (js/room_finish.js), drawn as one
  // ceiling over them all (HL_FALSE_CEILINGS) and priced as one
  const FTPX = () => (typeof FT!=='undefined' ? FT : 26);
  const fcState = r => { const s=r.getAttr('services')||{}, o=r.getAttr('optServices')||{}; return s.falseCeiling ? 'quote' : o.falseCeiling ? 'option' : null; };
  window.HL_FC_PARTS = r => (!r ? [] : window.SCSpace && SCSpace.of ? SCSpace.of(r) : [r]);
  // the parts that share a room's false ceiling: its space's, in the same state (in the quote, or an option), largest first
  const fcGroup = r => { const st=fcState(r); return (st ? HL_FC_PARTS(r).filter(p=>fcState(p)===st) : [r]).sort((a,b)=>b.width()*b.height()-a.width()*a.height()); };
  const rectFt = r => { const F=FTPX(); return { x:r.x()/F, y:r.y()/F, w:r.width()/F, h:r.height()/F }; };
  // one ceiling over the parts, for its price: a rectangle with their floor area and the length of their outline (the
  // lines between them are no wall). Its band, raft and cove come out as the real shape's for a peripheral or island
  // ceiling: an outline drawn in right angles has four more outside corners than inside ones, as a rectangle does
  function eqRect(rs){
    const A=rs.reduce((s,q)=>s+q.w*q.h, 0), e=0.05, ov=(u0, u1, v0, v1)=>Math.max(0, Math.min(u1, v1)-Math.max(u0, v0));
    let P=rs.reduce((s,q)=>s+2*(q.w+q.h), 0);
    rs.forEach((a,i)=>rs.slice(i+1).forEach(b=>{
      if(Math.abs(a.x+a.w-b.x)<e || Math.abs(b.x+b.w-a.x)<e) P-=2*ov(a.y, a.y+a.h, b.y, b.y+b.h);
      if(Math.abs(a.y+a.h-b.y)<e || Math.abs(b.y+b.h-a.y)<e) P-=2*ov(a.x, a.x+a.w, b.x, b.x+b.w); }));
    const m=P/4, d=Math.sqrt(Math.max(0, m*m-A)), k=v=>Math.round(v*1000)/1000; return { w:k(m+d), h:k(Math.max(1, m-d)), A };
  }
  // a part's share of the ceiling it shares: { w, h } the ceiling priced as one (ft), share the part's floor area over
  // theirs; null for a room in one part (priced by its own size)
  window.HL_FC_SHARE = r => { if(!r || !fcState(r)) return null; const parts=fcGroup(r); if(parts.length<2) return null;
    const q=eqRect(parts.map(rectFt)), me=rectFt(r); return { w:q.w, h:q.h, share:Math.round(me.w*me.h/q.A*1e6)/1e6 }; };
  // the whole ceiling's price, for a room's panel: over all the parts of its space
  window.HL_FC_PRICE_OF = (r, id) => { const parts=HL_FC_PARTS(r), q=parts.length>1 ? eqRect(parts.map(rectFt)) : rectFt(r); return HL_CEILING_PRICE(q.w, q.h, id); };

  // in 3D, for the walk's camera (the dollhouse has no ceiling): the shape SKU Creator makes (packages/core/src/
  // generators/ceiling.ts): peripheral, a band round the room, the cove on its inner edge; island, a raft hung from the
  // slab band_mm in from each wall, its cove on top; stepped, the band and an inner step step_drop_mm higher, the cove
  // at the step; round, a full ceiling with a circle open to the slab, the cove round it. Downlights in the gypsum. A side
  // with a loft or a unit up to the ceiling has the false ceiling stop at its front. (PD approved them 17 Oct 2026.)
  // how high joinery may go in a room: the slab, or a false ceiling's underside where the room has one in the quote. A false
  // ceiling is a service done before the joinery goes in, so the wardrobes, the kitchen and the TV unit stand under it and
  // it runs to the walls over them, round an AC only (PD, 14 Dec 2026: "false ceiling treatment needs to happen before the
  // wardrobes are there. It's a pre-installation service ... The false ceiling needs to be built correctly, and the
  // wardrobe needs to be below it. Same for the kitchen as well. As well as the TV unit"; before, from 8 Nov 2026, the
  // joinery ran to the slab and the ceiling was cut back round it, design case 14). In ft; a space's parts share it
  window.HL_JOINERY_CEIL = room => { const H=(typeof WALL_H==='number' ? WALL_H : 9); if(!room || !room.getAttr) return H;
    const on=HL_FC_PARTS(room).find(p=>fcState(p)==='quote'); if(!on) return H; const c=HL_CEILING_OF(on.getAttr('ceilingSku')); if(!c || c.layout==='island') return H;   // an island's raft stands clear of the walls
    return H-(c.drop_mm||300)*MM_FT; };
  window.HL_FC_ROOM = node => { const s=node && node.getAttr && node.getAttr('services'); return !!(s && s.falseCeiling && HL_CEILING_OF(node.getAttr('ceilingSku'))); };
  let _fcMats=null;
  const fcMats = () => _fcMats || (_fcMats=(()=>{
    const gyp=new THREE.MeshStandardMaterial({ color:0xf3f1ec, roughness:0.95, side:THREE.DoubleSide }); gyp.envMapIntensity=0.6;
    const led=new THREE.MeshBasicMaterial({ color:0xffd9a8, toneMapped:false });
    const down=new THREE.MeshBasicMaterial({ color:0xfff6e6, toneMapped:false, side:THREE.DoubleSide });
    const cv=document.createElement('canvas'); cv.width=8; cv.height=128; const x=cv.getContext('2d'), gr=x.createLinearGradient(0, 0, 0, 128);
    gr.addColorStop(0, 'rgba(255,214,168,0.7)'); gr.addColorStop(0.45, 'rgba(255,222,184,0.32)'); gr.addColorStop(1, 'rgba(255,228,196,0.06)');   // a warm white (3000 K), not orange (PD, 11 Dec 2026: the cove read harsh orange) x.fillStyle=gr; x.fillRect(0, 0, 8, 128);
    const tex=new THREE.CanvasTexture(cv); tex.encoding=THREE.sRGBEncoding;
    const glow=new THREE.MeshBasicMaterial({ map:tex, transparent:true, depthWrite:false, side:THREE.DoubleSide, toneMapped:false });   // a warm wash on the slab (added light was lost on a light ceiling)
    const rc=document.createElement('canvas'); rc.width=rc.height=256; const y=rc.getContext('2d'), rg=y.createRadialGradient(128, 128, 0, 128, 128, 128);
    rg.addColorStop(0, 'rgba(255,214,168,0)'); rg.addColorStop(0.55, 'rgba(255,218,176,0.06)'); rg.addColorStop(0.88, 'rgba(255,212,164,0.55)'); rg.addColorStop(1, 'rgba(255,212,164,0)'); y.fillStyle=rg; y.fillRect(0, 0, 256, 256);
    const rtex=new THREE.CanvasTexture(rc); rtex.encoding=THREE.sRGBEncoding;
    const halo=new THREE.MeshBasicMaterial({ map:rtex, transparent:true, depthWrite:false, side:THREE.DoubleSide, toneMapped:false });
    const face=new THREE.MeshStandardMaterial({ color:0xe2ddd3, roughness:0.95, side:THREE.DoubleSide }); face.envMapIntensity=0.5;   // a fascia reads as an edge
    return { gyp, led, down, glow, halo, face }; })());
  // the doors of a unit that rises above a false ceiling's underside: how far in front of its face the ceiling stays at
  // the slab (ft), the swing of its widest door, where the doors themselves reach above the underside; 0 where they stop
  // under it (a wardrobe's loft at 1825 mm, its shutters to 2385 under a 2443 underside) or it has none (a loft's side
  // panel, top filler or base, a filler). Since 14 Dec 2026 the false ceiling goes in first and the joinery stands under
  // it (HL_JOINERY_CEIL, PD: "The false ceiling needs to be built correctly, and the wardrobe needs to be below it"), so
  // this cut is left only for what still rises above its underside: a loft that can't be made down to it within its
  // range, or an island's raft, which stands clear of the walls. Before, full-height joinery ran to the slab and the
  // false ceiling was cut back clear of its doors (PD, 8 Nov 2026, on journey 02's kitchen, its loft shutters
  // to 2690 mm behind a band at 2443: "Why will the loft extend beyond the false ceiling? Because then the unit becomes
  // unusable", "whatever is more appropriate and true based on construction principles"; a loft fits 313 mm there, its
  // least is 400). A loft's top 100 mm is filler space over its frame (the Loft CID), so its doors stop 100 mm under it
  const LOFT_FILLER_MM = 100;
  const fcSwing = (g, D, under) => { const h=D.hl||{}, role=h.role||'';
    if(D.closureOf || D.d2==='hlfill' || /^loft(Side|Base|Top)|Filler$|Panel$/.test(role)) return 0;
    const top=(D.mountFt||0)+(g.getAttr('hft')||D.heightFt||0), loft=!!D.toWidth && /^loft|Loft$/.test(role);
    if(top-(loft ? LOFT_FILLER_MM*MM_FT : 0)<=under+3*MM_FT) return 0;
    const w=g.getAttr('wft')||D.wFt||0, m=String(D.n||h.name||'').match(/(\d)\s*(?:Aluminium\s+)?(?:Glass\s+)?Shutter/i) || String(h.code||'').match(/(\d)S\b/);
    const n=m ? Math.max(1, +m[1]) : (w*304.8>=750 ? 2 : 1);
    return w/n+20*MM_FT; };                                                  // the door's own thickness and its hinge's throw
  window.HL_FC_SWING = fcSwing;
  // a room's false ceiling as it is made there: its rectangle in ft (inside the walls, short of what rises to the
  // ceiling at a wall: lofts, tall units, where it stops at their front, or clear of their doors' swing), band, drop and
  // the layout's own sizes
  function fcPlan(r, H){
    if(!HL_FC_ROOM(r)) return null; const c=HL_CEILING_OF(r.getAttr('ceilingSku')); if(!c) return null;
    const F=(typeof FT!=='undefined' ? FT : 26); let X0=r.x()/F, X1=(r.x()+r.width())/F, Z0=r.y()/F, Z1=(r.y()+r.height())/F;
    const wallT=(typeof WALL_T==='number' ? WALL_T : 0.42)/2; X0+=wallT; X1-=wallT; Z0+=wallT; Z1-=wallT;
    const d=(c.drop_mm||300)*MM_FT, under=H-d, inset={ T:0, B:0, L:0, R:0 };
    layer.find('.modular').forEach(g=>{ const D=defOf(g); if(!D || (typeof roomOf==='function' && roomOf(g)!==r)) return;
      const top=(D.mountFt||0)+(g.getAttr('hft')||D.heightFt||0); if(top<=under+3*MM_FT) return;   // joinery under it (HL_JOINERY_CEIL): none cut
      const s={0:'T',180:'B',270:'L',90:'R'}[((Math.round(g.rotation())%360)+360)%360]; if(s) inset[s]=Math.max(inset[s], (g.getAttr('dft')||D.depthFt||0)+fcSwing(g, D, under)); });
    X0+=inset.L; X1-=inset.R; Z0+=inset.T; Z1-=inset.B; if(X1-X0<4 || Z1-Z0<4) return null;
    const W=X1-X0, Dp=Z1-Z0, b=Math.min((c.band_mm||600)*MM_FT, Math.min(W, Dp)/3), want=(c.round_d_mm||0)*MM_FT;
    return { c, layout:c.layout||'peripheral', X0, X1, Z0, Z1, W, Dp, cx:(X0+X1)/2, cz:(Z0+Z1)/2, b, d, under,
      s:Math.min((c.step_mm||300)*MM_FT, Math.min(W, Dp)/4), up:Math.min((c.step_drop_mm||150)*MM_FT, d*0.7),
      R0:Math.max(1.5, Math.min(want>0 ? want/2 : (Math.min(W, Dp)-2*b)/2, Math.min(W, Dp)/2-0.8)) };
  }
  // a region drawn in right angles (ft): rectangles, less cut-outs. holds(x, z, d): the square d either side of (x, z)
  // lies wholly in it, that is the point is at least d in from its outline (the lines between its rectangles are no wall)
  function region(rs, cuts){
    const at=v=>Math.round(v*1e4)/1e4, lines=k=>[...new Set(rs.concat(cuts).flatMap(q=>k==='x' ? [q.x, q.x+q.w] : [q.y, q.y+q.h]).map(at))].sort((a,b)=>a-b);
    const xs=lines('x'), zs=lines('z'), nx=xs.length-1, nz=zs.length-1, W=nx+1;
    const inside=(x, z)=>rs.some(q=>x>q.x && x<q.x+q.w && z>q.y && z<q.y+q.h) && !cuts.some(q=>x>q.x && x<q.x+q.w && z>q.y && z<q.y+q.h);
    const out=new Int32Array(W*(nz+1));                                                   // the cells outside it, summed from the corner
    for(let j=0;j<nz;j++) for(let i=0;i<nx;i++) out[(j+1)*W+i+1]=(inside((xs[i]+xs[i+1])/2, (zs[j]+zs[j+1])/2) ? 0 : 1)+out[j*W+i+1]+out[(j+1)*W+i]-out[j*W+i];
    const span=(cs, a, b)=>{ let i0=0, i1=cs.length-2; while(i0<cs.length-1 && cs[i0+1]<=a+1e-6) i0++; while(i1>=0 && cs[i1]>=b-1e-6) i1--; return [i0, i1]; };
    const holds=(x, z, d)=>{ d=Math.max(d, 1e-3); if(x-d<xs[0]-1e-6 || x+d>xs[nx]+1e-6 || z-d<zs[0]-1e-6 || z+d>zs[nz]+1e-6) return false;
      const [i0, i1]=span(xs, x-d, x+d), [j0, j1]=span(zs, z-d, z+d); if(i1<i0 || j1<j0) return true;
      return out[(j1+1)*W+i1+1]-out[j0*W+i1+1]-out[(j1+1)*W+i0]+out[j0*W+i0]===0; };
    return { xs, zs, holds };
  }
  // the false ceiling over a room drawn in parts: their region, less what rises to the ceiling (a loft or tall unit, where
  // it stops at its front), and the largest part's design and sizes. Depths are measured in from the outline: wt the half
  // wall, then the band, the step
  // a beam the plan has over a part (js/structure.js) that hangs below the false ceiling's underside: the false ceiling
  // stops at its sides and its band runs round it, the beam boxed in below it as on site (PD, 14 Dec 2026: "If it's a
  // beam ... Wherever we place it in a 2D plan, even if it's at the ceiling and not at the floor, we should build that").
  // A beam no deeper than the false ceiling's drop is hidden above it and cuts nothing.
  const beamCuts=(parts, H, under)=>{ if(!window.SCStructure) return []; const F=FTPX();
    return parts.flatMap(r=>SCStructure.list(r).filter(p=>p.kind==='beam' && H-p.drop*MM_FT<under-3*MM_FT).map(p=>{ const q=SCStructure.rect(r, p); return { x:q.x/F, y:q.y/F, w:q.w/F, h:q.h/F }; })); };
  const deepBeam=(r, H)=>{ const c=r && HL_FC_ROOM(r) && HL_CEILING_OF(r.getAttr('ceilingSku')); return !!c && beamCuts([r], H, H-(c.drop_mm||300)*MM_FT).length>0; };
  function fcSpace(parts, H){
    const c=HL_CEILING_OF(parts[0].getAttr('ceilingSku')); if(!c) return null;
    const F=FTPX(), wt=(typeof WALL_T==='number' ? WALL_T : 0.42)/2, d=(c.drop_mm||300)*MM_FT, under=H-d, cuts=[];
    layer.find('.modular').forEach(g=>{ const D=defOf(g); if(!D || !parts.includes(typeof roomOf==='function' ? roomOf(g) : null)) return;
      const top=(D.mountFt||0)+(g.getAttr('hft')||D.heightFt||0); if(top<=under+3*MM_FT) return;   // joinery under it (HL_JOINERY_CEIL): none cut
      const s={0:'T',180:'B',270:'L',90:'R'}[((Math.round(g.rotation())%360)+360)%360]; if(!s) return;
      const bb=g.getClientRect({ relativeTo:layer }), q={ x:bb.x/F, y:bb.y/F, w:bb.width/F, h:bb.height/F };
      // back past the wall behind it, the front less the half wall the outline keeps, so the ceiling stops at its face, or
      // clear of its doors' swing where they reach above the ceiling's underside (fcSwing, above)
      const sw=fcSwing(g, D, under);
      if(s==='T'){ q.y-=1; q.h+=1-wt+sw; } else if(s==='B'){ q.y+=wt-sw; q.h+=1-wt+sw; } else if(s==='L'){ q.x-=1; q.w+=1-wt+sw; } else { q.x+=wt-sw; q.w+=1-wt+sw; }
      cuts.push(q); });
    cuts.push(...beamCuts(parts, H, under));
    const hr=rectFt(parts[0]), W=hr.w-2*wt, Dp=hr.h-2*wt, U=region(parts.map(rectFt), cuts);
    const b=Math.min((c.band_mm||600)*MM_FT, Math.min(W, Dp)/3), want=(c.round_d_mm||0)*MM_FT, cx=hr.x+hr.w/2, cz=hr.y+hr.h/2;
    let room=0.5; while(room<30 && U.holds(cx, cz, room+0.25)) room+=0.25;              // how far the largest part's centre is from the outline
    return { c, layout:c.layout||'peripheral', U, wt, b, d, under, cx, cz, W, Dp,
      s:Math.min((c.step_mm||300)*MM_FT, Math.min(W, Dp)/4), up:Math.min((c.step_drop_mm||150)*MM_FT, d*0.7),
      R0:Math.max(1.5, Math.min(want>0 ? want/2 : room-wt-b, room-wt-0.8)) };
  }
  // a space's ceiling on a grid through every line its outline and its depths make: each cell in or out at each depth
  // (lv[k]: at least depths[k] in from the outline), exact where it changes
  function fcGrid(S, depths){
    const at=v=>Math.round(v*1e4)/1e4, lines=cs=>[...new Set(cs.flatMap(v=>[v].concat(depths.flatMap(d=>[v-d, v+d]))).map(at))].filter(v=>v>=cs[0]-1e-6 && v<=cs[cs.length-1]+1e-6).sort((a,b)=>a-b);
    const X=lines(S.U.xs), Z=lines(S.U.zs), nx=X.length-1, nz=Z.length-1;
    const lv=depths.map(d=>{ const m=new Uint8Array(nx*nz); for(let j=0;j<nz;j++) for(let i=0;i<nx;i++) m[j*nx+i]=S.U.holds((X[i]+X[i+1])/2, (Z[j]+Z[j+1])/2, d) ? 1 : 0; return m; });
    return { X, Z, nx, nz, lv, in:(m, i, j)=>i>=0 && j>=0 && i<nx && j<nz && !!m(i, j) };
  }
  // the cells where m(i, j) holds, as rectangles: a run along a row, taken down the rows below while they run the same
  function rectsOf(G, m){
    const out=[]; let open=new Map();
    for(let j=0;j<G.nz;j++){ const next=new Map();
      for(let i=0;i<G.nx;i++){ if(!m(i, j)) continue; let k=i; while(k+1<G.nx && m(k+1, j)) k++;
        const key=i+','+k, q=open.get(key); if(q){ q.z1=G.Z[j+1]; next.set(key, q); } else { const r={ x0:G.X[i], x1:G.X[k+1], z0:G.Z[j], z1:G.Z[j+1] }; out.push(r); next.set(key, r); } i=k; }
      open=next; }
    return out;
  }
  // the edges round the cells where m holds: { h (along x), at (the line), a, b (along it), n (+1/-1: the side out of
  // them), ka, kb (each end: 1 an outside corner, -1 an inside one, 0 neither) }
  function edgesOf(G, m){
    const ins=(i, j)=>G.in(m, i, j), out=[];
    const corner=(i, j)=>{ const k=[ins(i-1, j-1), ins(i, j-1), ins(i-1, j), ins(i, j)].filter(Boolean).length; return k===1 ? 1 : k===3 ? -1 : 0; };
    for(let j=0;j<=G.nz;j++){ let cur=null;
      for(let i=0;i<=G.nx;i++){ const n=i<G.nx ? (ins(i, j-1) && !ins(i, j) ? 1 : !ins(i, j-1) && ins(i, j) ? -1 : 0) : 0;
        if(cur && (n!==cur.n || corner(i, j))){ cur.b=G.X[i]; cur.kb=corner(i, j); out.push(cur); cur=null; }
        if(n && !cur) cur={ h:true, at:G.Z[j], a:G.X[i], ka:corner(i, j), n }; } }
    for(let i=0;i<=G.nx;i++){ let cur=null;
      for(let j=0;j<=G.nz;j++){ const n=j<G.nz ? (ins(i-1, j) && !ins(i, j) ? 1 : !ins(i-1, j) && ins(i, j) ? -1 : 0) : 0;
        if(cur && (n!==cur.n || corner(i, j))){ cur.b=G.Z[j]; cur.kb=corner(i, j); out.push(cur); cur=null; }
        if(n && !cur) cur={ h:false, at:G.X[i], a:G.Z[j], ka:corner(i, j), n }; } }
    return out;
  }
  // the outlines of the cells where m holds, as closed loops of points (x, z), each turning the same way round
  function loopsOf(G, m){
    const ins=(i, j)=>G.in(m, i, j), next=new Map(), key=(i, j)=>i+','+j, add=(a, b)=>next.set(key(a[0], a[1]), b);
    for(let j=0;j<G.nz;j++) for(let i=0;i<G.nx;i++){ if(!ins(i, j)) continue;
      if(!ins(i, j-1)) add([i+1, j], [i, j]); if(!ins(i-1, j)) add([i, j], [i, j+1]); if(!ins(i, j+1)) add([i, j+1], [i+1, j+1]); if(!ins(i+1, j)) add([i+1, j+1], [i+1, j]); }
    const loops=[];
    while(next.size){ const [k0]=next.keys(); let k=k0, pts=[], guard=0;
      do{ const b=next.get(k); next.delete(k); const [i, j]=k.split(',').map(Number); pts.push([G.X[i], G.Z[j]]); if(!b) break; k=key(b[0], b[1]); }while(k!==k0 && next.has(k) && ++guard<1e5);
      // straight runs kept as one line
      pts=pts.filter((p, i)=>{ const a=pts[(i+pts.length-1)%pts.length], c=pts[(i+1)%pts.length]; return !((a[0]===p[0] && p[0]===c[0]) || (a[1]===p[1] && p[1]===c[1])); });
      if(pts.length>=3) loops.push(pts); }
    return loops;
  }
  // the parts a room's drawn false ceiling covers with it (in the quote), largest first
  const fcDrawn = r => HL_FC_ROOM(r) ? fcGroup(r).filter(p=>HL_FC_ROOM(p)) : [r];
  // the ceiling's height over a point of the plan (ft): the false ceiling's underside where it is, else the slab (H); in
  // an AC's cut-out (HL_AC_POCKETS), the slab
  window.HL_CEILING_AT = function(x, y, H){
    H=H || (typeof WALL_H==='number' ? WALL_H : 9);
    return acPockets(H).some(p=>x>=p.x0 && x<=p.x1 && y>=p.z0 && y<=p.z1) ? H : ceilingAt(x, y, H);
  };
  // a split AC under a false ceiling's band (PD, 7 Nov 2026: "The AC is also getting stuck inside the space instead of
  // ideally having a cutout in the false ceiling and then building that"): the band is cut out round it, 75 mm either side
  // and 100 mm in front, up to the slab, so it hangs at its own height, its top 150 mm under the slab. Each { x0, x1, z0,
  // z1 } (canvas ft), for an AC whose top comes within 150 mm of the ceiling over it
  function acPockets(H){
    if(typeof layer==='undefined' || typeof SKUS==='undefined' || !window.HL_FIXTURE) return [];
    const F=(typeof FT!=='undefined' ? FT : 26), out=[];
    layer.find('.sku').forEach(n=>{ const id=n.getAttr('skuId'), f=HL_FIXTURE(id); if(!f || f.role!=='acSplit') return;
      const S=SKUS[id]||{}, w=S.w||2.9, d=S.d||0.71, top=(n.getAttr('mountFt')||0)+(S.h||0.98), r=n.rotation()*Math.PI/180;
      const ax=Math.cos(r), ay=Math.sin(r), bx=Math.sin(r), by=-Math.cos(r), cx=n.x()/F, cy=n.y()/F;   // along it; towards its wall
      const pts=[[-w/2, 0], [0, 0], [w/2, 0]].map(([u])=>[cx+ax*u, cy+ay*u]);
      if(Math.min(...pts.map(([x, y])=>ceilingAt(x, y, H)))>=top+0.49) return;                  // clear of it as it is
      const corners=[[-w/2-0.25, d/2+0.3], [w/2+0.25, d/2+0.3], [-w/2-0.25, -d/2-0.33], [w/2+0.25, -d/2-0.33]].map(([u, v])=>[cx+ax*u+bx*v, cy+ay*u+by*v]);
      out.push({ x0:Math.min(...corners.map(c=>c[0])), x1:Math.max(...corners.map(c=>c[0])), z0:Math.min(...corners.map(c=>c[1])), z1:Math.max(...corners.map(c=>c[1])) }); });
    return out;
  }
  window.HL_AC_POCKETS = H => acPockets(H || (typeof WALL_H==='number' ? WALL_H : 9));
  function ceilingAt(x, y, H){
    H=H || (typeof WALL_H==='number' ? WALL_H : 9); if(typeof layer==='undefined') return H;
    const F=(typeof FT!=='undefined' ? FT : 26), r=layer.find('.room').find(R=>x*F>=R.x() && x*F<=R.x()+R.width() && y*F>=R.y() && y*F<=R.y()+R.height());
    const parts=r ? fcDrawn(r) : [];
    if(parts.length>1 || (parts.length===1 && deepBeam(r, H))){ const S=fcSpace(parts, H); if(!S || !S.U.holds(x, y, S.wt)) return H; const k=S.wt+S.b;
      if(S.layout==='island') return S.U.holds(x, y, k) ? S.under : H;
      if(S.layout==='round') return Math.hypot(x-S.cx, y-S.cz)<S.R0 ? H : S.under;
      if(S.layout==='stepped') return !S.U.holds(x, y, k) ? S.under : !S.U.holds(x, y, k+S.s) ? S.under+S.up : H;
      return S.U.holds(x, y, k) ? H : S.under; }
    const p=r && fcPlan(r, H); if(!p) return H;
    if(x<p.X0 || x>p.X1 || y<p.Z0 || y>p.Z1) return H; const e=Math.min(x-p.X0, p.X1-x, y-p.Z0, p.Z1-y);
    if(p.layout==='island') return e>=p.b ? p.under : H;
    if(p.layout==='round') return Math.hypot(x-p.cx, y-p.cz)<p.R0 ? H : p.under;
    if(p.layout==='stepped') return e<p.b ? p.under : e<p.b+p.s ? p.under+p.up : H;
    return e<p.b ? p.under : H;
  };
  window.HL_FALSE_CEILINGS = function(grp, C, H){
    if(typeof layer==='undefined' || !window.THREE || !grp) return 0;
    const F=(typeof FT!=='undefined' ? FT : 26), M=fcMats(), t=0.04, fascia=125*MM_FT; let n=0;
    const box=(w, h, d, x, y, z, m)=>{ const o=new THREE.Mesh(new THREE.BoxGeometry(Math.max(0.01, w), Math.max(0.005, h), Math.max(0.01, d)), m||M.gyp); o.position.set(x, y, z); o.receiveShadow=true; grp.add(o); return o; };
    const spots=[];                                                                                       // every downlight, for its light (below)
    const disc=(x, y, z)=>{ const o=new THREE.Mesh(new THREE.CircleGeometry(0.16, 20), M.down); o.rotation.x=Math.PI/2; o.position.set(x, y-0.004, z); grp.add(o); spots.push({ x, y, z }); };
    // a glow on the slab, from an edge (x0, z0)-(x1, z1) inward by w (nx, nz: inward), fading
    const glowAt=(x0, z0, x1, z1, nx, nz, w, y)=>{ const L=Math.hypot(x1-x0, z1-z0); if(L<0.1) return; const g=new THREE.Mesh(new THREE.PlaneGeometry(L, w), M.glow);
      g.rotation.x=-Math.PI/2; g.rotation.z=Math.atan2(nx, nz)+Math.PI; g.position.set((x0+x1)/2+nx*w/2, y, (z0+z1)/2+nz*w/2); g.renderOrder=2; grp.add(g); };
    const ox=v=>v-C.ctrX, oz=v=>v-C.ctrZ;
    // a room drawn in parts: one ceiling over them all, its band, faces and cove along the outline (a hard wall, or what
    // rises to the ceiling), none along the lines between the parts
    function drawSpace(parts){
      const S=fcSpace(parts, H); if(!S) return false; const { c, U, wt, b, d, under }=S, layout=S.layout, L=0.28, s=0.035;
      // a box along an edge, off it by `off` (out of the cells it bounds), `wide` across, centred at y, hgt high; its ends
      // moved by k at a corner (out at an outside one, in at an inside one), so the pieces round a corner meet
      const along=(g, off, wide, y, hgt, k, m)=>{ const a=g.a-(g.ka||0)*k, e=g.b+(g.kb||0)*k, len=Math.max(0.01, e-a), mid=(a+e)/2, at=g.at+g.n*off;
        return g.h ? box(len, hgt, wide, ox(mid), y, oz(at), m) : box(wide, hgt, len, ox(at), y, oz(mid), m); };
      const face=(g, y0, h)=>along(g, 0, t, y0+h/2, h, 0, M.face);
      // the cove on an edge at y: the ledge out over the band, its back face up to the slab, the strip behind the face, the
      // glow on the slab in from the edge
      const gw=Math.min(2.2, Math.max(0.6, (Math.min(S.W, S.Dp)-2*b)/2));
      const cove=g=>y=>{ along(g, L/2, L, y, t, L, M.gyp); const hb=H-y; if(hb>0.05) along(g, L, t, y+hb/2, hb, L, M.gyp);
        along(g, 0.06, s, y+t, s, 0, M.led);
        if(g.h) glowAt(ox(g.a), oz(g.at), ox(g.b), oz(g.at), 0, -g.n, gw, H-0.012); else glowAt(ox(g.at), oz(g.a), ox(g.at), oz(g.b), -g.n, 0, gw, H-0.012); };
      const lights=(G, m, y, every)=>edgesOf(G, m).forEach(g=>{ const len=g.b-g.a, k=Math.max(1, Math.round(len/every));
        for(let i=0;i<k;i++){ const v=g.a+len*(i+0.5)/k; if(g.h) disc(ox(v), y, oz(g.at)); else disc(ox(g.at), y, oz(v)); } });
      const slab=(rs, y)=>rs.forEach(q=>box(q.x1-q.x0, t, q.z1-q.z0, ox((q.x0+q.x1)/2), y, oz((q.z0+q.z1)/2)));
      if(layout==='island'){
        const G=fcGrid(S, [wt, wt+b]), U1=(i, j)=>G.lv[0][j*G.nx+i], R=(i, j)=>G.lv[1][j*G.nx+i], top=under+fascia, raft=rectsOf(G, R);
        if(!raft.length) return false;
        slab(raft, under); slab(raft, top);                                                                   // the raft
        edgesOf(G, R).forEach(g=>{ face(g, under, fascia); along(g, -0.08, s, top+t, s, 0, M.led);
          if(g.h) glowAt(ox(g.a), oz(g.at), ox(g.b), oz(g.at), 0, g.n, b, H-0.012); else glowAt(ox(g.at), oz(g.a), ox(g.at), oz(g.b), g.n, 0, b, H-0.012); });
        // the walls above the raft, washed warm from the cove
        const wh=H-under+0.02, wy=under+wh/2-0.01, e=0.012;
        edgesOf(G, U1).forEach(g=>{ const len=g.b-g.a, w=new THREE.Mesh(new THREE.PlaneGeometry(len, wh), M.glow), mid=(g.a+g.b)/2;
          if(g.h){ w.rotation.y=g.n<0 ? 0 : Math.PI; w.position.set(ox(mid), wy, oz(g.at)-g.n*e); } else { w.rotation.y=g.n<0 ? Math.PI/2 : -Math.PI/2; w.position.set(ox(g.at)-g.n*e, wy, oz(mid)); }
          w.renderOrder=2; grp.add(w); });
        raft.forEach(q=>{ const nx=Math.max(1, Math.round((q.x1-q.x0)/4)), nz=Math.max(1, Math.round((q.z1-q.z0)/4));
          for(let i=0;i<nx;i++) for(let j=0;j<nz;j++) disc(ox(q.x0+(q.x1-q.x0)*(i+0.5)/nx), under-t/2, oz(q.z0+(q.z1-q.z0)*(j+0.5)/nz)); });
      } else if(layout==='round'){
        const G=fcGrid(S, [wt]), U1=(i, j)=>G.lv[0][j*G.nx+i], loops=loopsOf(G, U1).map(p=>({ p, a:p.reduce((s, q, i)=>{ const r=p[(i+1)%p.length]; return s+q[0]*r[1]-r[0]*q[1]; }, 0)/2 }));
        if(!loops.length) return false; loops.sort((a, e)=>Math.abs(e.a)-Math.abs(a.a));
        const shape=pts=>{ const sh=new THREE.Shape(); pts.forEach(([x, z], i)=>i ? sh.lineTo(ox(x), -oz(z)) : sh.moveTo(ox(x), -oz(z))); sh.closePath(); return sh; };
        const sh=shape(loops[0].p); loops.slice(1).forEach(l=>{ const h=new THREE.Path(); l.p.forEach(([x, z], i)=>i ? h.lineTo(ox(x), -oz(z)) : h.moveTo(ox(x), -oz(z))); h.closePath(); sh.holes.push(h); });
        const R0=S.R0, cx=S.cx, cz=S.cz, hole=new THREE.Path(); hole.absarc(ox(cx), -oz(cz), R0, 0, Math.PI*2, true); sh.holes.push(hole);
        const board=new THREE.Mesh(new THREE.ShapeGeometry(sh, 64), M.gyp); board.rotation.x=-Math.PI/2; board.position.y=under; board.receiveShadow=true; grp.add(board);
        const cyl=(r, h, y, m)=>{ const o=new THREE.Mesh(new THREE.CylinderGeometry(r, r, h, 72, 1, true), m||M.gyp); o.position.set(ox(cx), y+h/2, oz(cz)); grp.add(o); };
        cyl(R0, fascia, under, M.face);
        const ledge=new THREE.Mesh(new THREE.RingGeometry(R0, R0+L, 72), M.gyp); ledge.rotation.x=-Math.PI/2; ledge.position.set(ox(cx), under+fascia, oz(cz)); grp.add(ledge);
        cyl(R0+L, H-under-fascia, under+fascia);
        const strip=new THREE.Mesh(new THREE.TorusGeometry(R0+0.07, 0.018, 6, 96), M.led); strip.rotation.x=Math.PI/2; strip.position.set(ox(cx), under+fascia+0.03, oz(cz)); grp.add(strip);
        const halo=new THREE.Mesh(new THREE.PlaneGeometry((R0+L)*2.05, (R0+L)*2.05), M.halo); halo.rotation.x=-Math.PI/2; halo.position.set(ox(cx), H-0.012, oz(cz)); halo.renderOrder=2; grp.add(halo);
        const rr=R0+Math.max(0.9, b*0.55), k=Math.max(6, Math.round(2*Math.PI*rr/3.5));
        for(let i=0;i<k;i++){ const a=i/k*Math.PI*2, x=cx+Math.cos(a)*rr, z=cz+Math.sin(a)*rr; if(U.holds(x, z, wt+0.6)) disc(ox(x), under, oz(z)); }
      } else if(layout==='stepped'){
        const st=S.s, up=S.up, y2=under+up, fh=Math.min(fascia, (H-y2)*0.5), G=fcGrid(S, [wt, wt+b, wt+b+st, wt+b/2]);
        const lv=k=>(i, j)=>G.lv[k][j*G.nx+i], band=(i, j)=>lv(0)(i, j) && !lv(1)(i, j), step=(i, j)=>lv(1)(i, j) && !lv(2)(i, j);
        slab(rectsOf(G, band), under); edgesOf(G, lv(1)).forEach(g=>face(g, under, up));                     // the outer band, its face up to the step
        slab(rectsOf(G, step), y2);                                                                          // the step
        edgesOf(G, lv(2)).forEach(g=>{ face(g, y2, fh); cove(g)(y2+fh); });
        lights(G, lv(3), under, 4);
      } else {                                                                                               // peripheral
        const fh=Math.min(fascia, d*0.5), G=fcGrid(S, [wt, wt+b, wt+b/2]), lv=k=>(i, j)=>G.lv[k][j*G.nx+i];
        slab(rectsOf(G, (i, j)=>lv(0)(i, j) && !lv(1)(i, j)), under);
        edgesOf(G, lv(1)).forEach(g=>{ face(g, under, fh); if(c.cove!==false) cove(g)(under+fh); });
        if(c.downlights!==false) lights(G, lv(2), under, 4);
      }
      return true;
    }
    const done=new Set();
    layer.find('.room').forEach(r=>{
      if(done.has(r)) return; const parts=fcDrawn(r); parts.forEach(p=>done.add(p));
      if(parts.length>1 || (parts.length===1 && deepBeam(r, H))){ if(drawSpace(parts)) n++; return; }
      const pl=fcPlan(r, H); if(!pl) return; const { c, X0, X1, Z0, Z1, W, Dp, cx, cz, b, d, under }=pl;
      // a band round the room at y (its inner edge b from the walls), its inner face up h
      const band=(b, y, h, inX0, inX1, inZ0, inZ1)=>{
        box(W, t, b, ox(cx), y, oz(Z0+b/2)); box(W, t, b, ox(cx), y, oz(Z1-b/2));                                   // T and B, corner to corner
        box(b, t, Dp-2*b, ox(X0+b/2), y, oz(cz)); box(b, t, Dp-2*b, ox(X1-b/2), y, oz(cz));                          // L and R between them
        if(h>0){ box(inX1-inX0, h, t, ox((inX0+inX1)/2), y+h/2, oz(inZ0), M.face); box(inX1-inX0, h, t, ox((inX0+inX1)/2), y+h/2, oz(inZ1), M.face);
          box(t, h, inZ1-inZ0, ox(inX0), y+h/2, oz((inZ0+inZ1)/2), M.face); box(t, h, inZ1-inZ0, ox(inX1), y+h/2, oz((inZ0+inZ1)/2), M.face); } };
      // the cove on a rectangle's edge at y: a ledge out from the face, its LED strip, the back face up to the slab, the glow
      const cove=(x0, x1, z0, z1, y, out)=>{   // (x0..z1: the face's line; the ledge and its back face go out from it, over the band)
        const L=0.28; box(x1-x0+2*L, t, L, ox((x0+x1)/2), y, oz(z0-L/2*out)); box(x1-x0+2*L, t, L, ox((x0+x1)/2), y, oz(z1+L/2*out));
        box(L, t, z1-z0, ox(x0-L/2*out), y, oz((z0+z1)/2)); box(L, t, z1-z0, ox(x1+L/2*out), y, oz((z0+z1)/2));
        const hb=H-y; if(out>0 && hb>0.05){ box(x1-x0+2*L, hb, t, ox((x0+x1)/2), y+hb/2, oz(z0-L)); box(x1-x0+2*L, hb, t, ox((x0+x1)/2), y+hb/2, oz(z1+L));
          box(t, hb, z1-z0+2*L, ox(x0-L), y+hb/2, oz((z0+z1)/2)); box(t, hb, z1-z0+2*L, ox(x1+L), y+hb/2, oz((z0+z1)/2)); }
        const s=0.035, e=out>0 ? 0.06 : -0.06;                                                                        // the strip, just behind the face
        box(x1-x0, s, s, ox((x0+x1)/2), y+t, oz(z0-e), M.led); box(x1-x0, s, s, ox((x0+x1)/2), y+t, oz(z1+e), M.led);
        box(s, s, z1-z0, ox(x0-e), y+t, oz((z0+z1)/2), M.led); box(s, s, z1-z0, ox(x1+e), y+t, oz((z0+z1)/2), M.led);
        const gy=H-0.012, gw=Math.min(2.2, Math.min(x1-x0, z1-z0)/2), k=out>0 ? 1 : -1;                               // on the slab: inward of an open centre, outward of a raft
        glowAt(ox(x0), oz(z0), ox(x1), oz(z0), 0, k, gw, gy); glowAt(ox(x0), oz(z1), ox(x1), oz(z1), 0, -k, gw, gy);
        glowAt(ox(x0), oz(z0), ox(x0), oz(z1), k, 0, gw, gy); glowAt(ox(x1), oz(z0), ox(x1), oz(z1), -k, 0, gw, gy); };
      const along=(x0, x1, z0, z1, y, every)=>{ [[x0, x1, z0, z0], [x0, x1, z1, z1], [x0, x0, z0, z1], [x1, x1, z0, z1]].forEach(([a0, a1, b0, b1])=>{
        const L=Math.hypot(a1-a0, b1-b0), k=Math.max(1, Math.round(L/every)); for(let i=0;i<k;i++){ const f=(i+0.5)/k; disc(ox(a0+(a1-a0)*f), y, oz(b0+(b1-b0)*f)); } }); };
      const layout=c.layout||'peripheral';
      if(layout==='island'){
        const rx0=X0+b, rx1=X1-b, rz0=Z0+b, rz1=Z1-b, top=under+fascia;
        box(rx1-rx0, t, rz1-rz0, ox((rx0+rx1)/2), under, oz((rz0+rz1)/2));                                           // the raft
        box(rx1-rx0, t, rz1-rz0, ox((rx0+rx1)/2), top, oz((rz0+rz1)/2));
        [[rx0, rx1, rz0, rz0], [rx0, rx1, rz1, rz1]].forEach(([a, e, z])=>box(e-a, fascia, t, ox((a+e)/2), under+fascia/2, oz(z), M.face));
        [[rx0, rz0, rz1], [rx1, rz0, rz1]].forEach(([x, z0, z1])=>box(t, fascia, z1-z0, ox(x), under+fascia/2, oz((z0+z1)/2), M.face));
        const s=0.035; [[rx0, rx1, rz0+0.08, 'x'], [rx0, rx1, rz1-0.08, 'x']].forEach(([a, e, z])=>box(e-a-0.16, s, s, ox((a+e)/2), top+t, oz(z), M.led));
        [[rx0+0.08, rz0, rz1], [rx1-0.08, rz0, rz1]].forEach(([x, z0, z1])=>box(s, s, z1-z0-0.16, ox(x), top+t, oz((z0+z1)/2), M.led));
        const gy=H-0.012, gw=b;   // the whole gap to the wall
        glowAt(ox(rx0), oz(rz0), ox(rx1), oz(rz0), 0, -1, gw, gy); glowAt(ox(rx0), oz(rz1), ox(rx1), oz(rz1), 0, 1, gw, gy);
        glowAt(ox(rx0), oz(rz0), ox(rx0), oz(rz1), -1, 0, gw, gy); glowAt(ox(rx1), oz(rz0), ox(rx1), oz(rz1), 1, 0, gw, gy);
        // and the walls above the raft, washed warm from the cove (what you see of it from under the raft)
        const wh=H-under+0.02, wy=under+wh/2-0.01, e=0.012, wall=(w, x, z, ry)=>{ const g=new THREE.Mesh(new THREE.PlaneGeometry(w, wh), M.glow); g.rotation.y=ry; g.position.set(x, wy, z); g.renderOrder=2; grp.add(g); };
        wall(X1-X0, ox(cx), oz(Z0)+e, 0); wall(X1-X0, ox(cx), oz(Z1)-e, Math.PI); wall(Z1-Z0, ox(X0)+e, oz(cz), Math.PI/2); wall(Z1-Z0, ox(X1)-e, oz(cz), -Math.PI/2);
        const nx=Math.max(1, Math.round((rx1-rx0)/4)), nz=Math.max(1, Math.round((rz1-rz0)/4));
        for(let i=0;i<nx;i++) for(let j=0;j<nz;j++) disc(ox(rx0+(rx1-rx0)*(i+0.5)/nx), under-t/2, oz(rz0+(rz1-rz0)*(j+0.5)/nz));
      } else if(layout==='round'){
        const R0=pl.R0;
        const sh=new THREE.Shape(); sh.moveTo(ox(X0), -oz(Z0)); sh.lineTo(ox(X1), -oz(Z0)); sh.lineTo(ox(X1), -oz(Z1)); sh.lineTo(ox(X0), -oz(Z1)); sh.lineTo(ox(X0), -oz(Z0));
        const hole=new THREE.Path(); hole.absarc(ox(cx), -oz(cz), R0, 0, Math.PI*2, true); sh.holes.push(hole);
        const board=new THREE.Mesh(new THREE.ShapeGeometry(sh, 64), M.gyp); board.rotation.x=-Math.PI/2; board.position.y=under; board.receiveShadow=true; grp.add(board);
        const cyl=(r, h, y, m)=>{ const o=new THREE.Mesh(new THREE.CylinderGeometry(r, r, h, 72, 1, true), m||M.gyp); o.position.set(ox(cx), y+h/2, oz(cz)); grp.add(o); };
        cyl(R0, fascia, under, M.face);                                                                          // the circle's face
        const L=0.28, ledge=new THREE.Mesh(new THREE.RingGeometry(R0, R0+L, 72), M.gyp); ledge.rotation.x=-Math.PI/2; ledge.position.set(ox(cx), under+fascia, oz(cz)); grp.add(ledge);
        cyl(R0+L, H-under-fascia, under+fascia);                                                                // up to the slab
        const strip=new THREE.Mesh(new THREE.TorusGeometry(R0+0.07, 0.018, 6, 96), M.led); strip.rotation.x=Math.PI/2; strip.position.set(ox(cx), under+fascia+0.03, oz(cz)); grp.add(strip);
        const halo=new THREE.Mesh(new THREE.PlaneGeometry((R0+L)*2.05, (R0+L)*2.05), M.halo); halo.rotation.x=-Math.PI/2; halo.position.set(ox(cx), H-0.012, oz(cz)); halo.renderOrder=2; grp.add(halo);
        const rr=R0+Math.max(0.9, b*0.55), k=Math.max(6, Math.round(2*Math.PI*rr/3.5));
        for(let i=0;i<k;i++){ const a=i/k*Math.PI*2, x=cx+Math.cos(a)*rr, z=cz+Math.sin(a)*rr; if(x>X0+0.6 && x<X1-0.6 && z>Z0+0.6 && z<Z1-0.6) disc(ox(x), under, oz(z)); }
        [[X0+1.4, Z0+1.4], [X1-1.4, Z0+1.4], [X0+1.4, Z1-1.4], [X1-1.4, Z1-1.4]].forEach(([x, z])=>{ if(Math.hypot(x-cx, z-cz)>rr+0.8) disc(ox(x), under, oz(z)); });
      } else if(layout==='stepped'){
        const s=pl.s, up=pl.up, y2=under+up;
        band(b, under, up, X0+b, X1-b, Z0+b, Z1-b);                                                              // the outer band, its face up to the step
        const ix0=X0+b, ix1=X1-b, iz0=Z0+b, iz1=Z1-b;                                                            // the step, inside it
        box(ix1-ix0, t, s, ox((ix0+ix1)/2), y2, oz(iz0+s/2)); box(ix1-ix0, t, s, ox((ix0+ix1)/2), y2, oz(iz1-s/2));
        box(s, t, iz1-iz0-2*s, ox(ix0+s/2), y2, oz((iz0+iz1)/2)); box(s, t, iz1-iz0-2*s, ox(ix1-s/2), y2, oz((iz0+iz1)/2));
        const fx0=ix0+s, fx1=ix1-s, fz0=iz0+s, fz1=iz1-s, fh=Math.min(fascia, (H-y2)*0.5);
        box(fx1-fx0, fh, t, ox((fx0+fx1)/2), y2+fh/2, oz(fz0), M.face); box(fx1-fx0, fh, t, ox((fx0+fx1)/2), y2+fh/2, oz(fz1), M.face);
        box(t, fh, fz1-fz0, ox(fx0), y2+fh/2, oz((fz0+fz1)/2), M.face); box(t, fh, fz1-fz0, ox(fx1), y2+fh/2, oz((fz0+fz1)/2), M.face);
        cove(fx0, fx1, fz0, fz1, y2+fh, 1);
        along(X0+b/2, X1-b/2, Z0+b/2, Z1-b/2, under, 4);
      } else {                                                                                                   // peripheral
        const fh=Math.min(fascia, d*0.5); band(b, under, fh, X0+b, X1-b, Z0+b, Z1-b);
        if(c.cove!==false) cove(X0+b, X1-b, Z0+b, Z1-b, under+fh, 1);
        if(c.downlights!==false) along(X0+b/2, X1-b/2, Z0+b/2, Z1-b/2, under, 4);
      }
      n++;
    });
    if(n) punchPockets(grp, acPockets(H), C, H, M);
    if(spots.length) downlightGlow(grp, spots, C);
    return n;
  };
  // the downlights light the room (PD, 14 Dec 2026: "we also need to do inset lighting based on wherever the false ceiling
  // is"; his pick: make them really light): under each a warm pool on the floor (drawn, so every downlight has one at no
  // cost), and over each room's downlights one real spot light aimed down that lights the floor, the walls and what
  // stands there (a forward renderer pays for every light, so one a room, not one a downlight)
  let _pool=null;
  function downlightGlow(grp, spots, C){
    if(!_pool){ const cv=document.createElement('canvas'); cv.width=cv.height=128; const x=cv.getContext('2d'), g=x.createRadialGradient(64, 64, 0, 64, 64, 64);
      g.addColorStop(0, 'rgba(255,226,186,0.55)'); g.addColorStop(0.45, 'rgba(255,222,180,0.26)'); g.addColorStop(1, 'rgba(255,220,176,0)'); x.fillStyle=g; x.fillRect(0, 0, 128, 128);
      const tex=new THREE.CanvasTexture(cv); tex.encoding=THREE.sRGBEncoding;
      _pool=new THREE.MeshBasicMaterial({ map:tex, transparent:true, depthWrite:false, blending:THREE.AdditiveBlending, toneMapped:false, polygonOffset:true, polygonOffsetFactor:-2 }); }
    const R=2.4;                                                                                           // a 36 degree beam from about 8 ft: a pool some 5 ft across
    spots.forEach(s=>{ const p=new THREE.Mesh(new THREE.PlaneGeometry(R*2, R*2), _pool); p.rotation.x=-Math.PI/2; p.position.set(s.x, 0.015, s.z); p.renderOrder=3; p.userData.scDownPool=true; grp.add(p); });
    // the rooms: downlights chained within 6.5 ft of one another are one room's (its lights are laid about 4 ft apart)
    const left=spots.slice(), rooms=[];
    while(left.length){ const g=[left.pop()]; for(let i=0;i<g.length;i++) for(let k=left.length-1;k>=0;k--) if(Math.hypot(left[k].x-g[i].x, left[k].z-g[i].z)<6.5) g.push(left.splice(k, 1)[0]); rooms.push(g); }
    rooms.forEach(g=>{ const cx=g.reduce((a, s)=>a+s.x, 0)/g.length, cz=g.reduce((a, s)=>a+s.z, 0)/g.length, y=Math.min(...g.map(s=>s.y))-0.05;
      const reach=Math.max(...g.map(s=>Math.hypot(s.x-cx, s.z-cz)));
      const L=new THREE.SpotLight(0xffe0b8, Math.min(1.4, 0.55+g.length*0.08), y*2.6+reach, Math.min(1.25, Math.atan2(reach+R, y)), 0.7, 1.4);
      L.position.set(cx, y, cz); L.target.position.set(cx, 0, cz); L.castShadow=false; L.userData.scDownlight=true; grp.add(L); grp.add(L.target); });
  }
  // the ceiling's boards cut away over each AC's pocket (a box at the band's level split round it), and the pocket's three
  // sides up to the slab
  function punchPockets(grp, pockets, C, H, M){
    if(!pockets.length) return;
    const ox=v=>v-C.ctrX, oz=v=>v-C.ctrZ;
    pockets.forEach(p=>{
      const X0=ox(p.x0), X1=ox(p.x1), Z0=oz(p.z0), Z1=oz(p.z1); let low=H;
      grp.children.slice().forEach(o=>{ if(!o.isMesh || !o.geometry || o.geometry.type!=='BoxGeometry') return;
        const g=o.geometry.parameters, x0=o.position.x-g.width/2, x1=o.position.x+g.width/2, z0=o.position.z-g.depth/2, z1=o.position.z+g.depth/2;
        if(x1<=X0 || x0>=X1 || z1<=Z0 || z0>=Z1 || o.position.y+g.height/2>H-0.01) return;    // not over it, or the slab's own
        low=Math.min(low, o.position.y-g.height/2);
        const keep=[[x0, Math.min(x1, X0), z0, z1], [Math.max(x0, X1), x1, z0, z1], [Math.max(x0, X0), Math.min(x1, X1), z0, Math.min(z1, Z0)], [Math.max(x0, X0), Math.min(x1, X1), Math.max(z0, Z1), z1]];
        keep.forEach(([a, b, c, e])=>{ if(b-a<0.005 || e-c<0.005) return; const k=new THREE.Mesh(new THREE.BoxGeometry(b-a, g.height, e-c), o.material); k.position.set((a+b)/2, o.position.y, (c+e)/2); k.receiveShadow=true; grp.add(k); });
        grp.remove(o); o.geometry.dispose(); });
      if(low>=H-0.05) return;
      const h=H-low, y=low+h/2, t=0.04, sides=[[X0, X1, Z0, Z0], [X0, X1, Z1, Z1], [X0, X0, Z0, Z1], [X1, X1, Z0, Z1]];
      sides.forEach(([a, b, c, e])=>{ const k=new THREE.Mesh(new THREE.BoxGeometry(Math.max(t, b-a), h, Math.max(t, e-c)), M.gyp); k.position.set((a+b)/2, y, (c+e)/2); k.receiveShadow=true; grp.add(k); }); });
  }

  /* ---------------- HomeLane hobs and chimneys as appliance units ---------------- */
  window.HL_APPLIANCE_UNIT = {};                // role -> the unit a design takes
  window.HL_APPLIANCE_UNITS = {};               // role -> every unit of it: the choices Others lists (21 Oct 2026: one a role, 156 curved chimneys showed as one)
  // the store's sinks too (21 Oct 2026: the sink was a generic one with nothing to replace it by; 150 in the
  // catalogue), drawn as the canvas's own sink at their size
  const APPL_D2 = role => /^hob\d|^inductionHob$/.test(role) ? 'hob' : /^chimney/.test(role) ? 'chimney' : /^sink(Single|Double)$/.test(role) ? 'sink' : null;
  const applIds = [];
  (cat.appliances||[]).forEach(a=>{
    const d2=APPL_D2(a.role), base=d2 && MODULES[d2]; if(!base || !a.price || a.closed) return;
    const id='hlm_'+String(a.id).replace(/^hla_/, '');
    const nm=String(a.name||'').replace(/&quot;/g, '"').replace(/&#39;|&apos;/g, "'").replace(/&amp;/g, '&');   // store names arrive HTML-escaped (37&quot;x18&quot;)
    MODULES[id] = Object.assign({}, base, { id, n:nm, d2, price:a.price, hlAppliance:a, wFt:(a.w_mm||mmOf(base.wFt))*MM_FT,
      depthFt: d2==='sink' && a.d_mm ? a.d_mm*MM_FT : base.depthFt,
      mat:`${a.type||''} · ${a.brand||''}${a.price_basis ? ' · priced as '+a.price_basis : ''}` });
    (HL_APPLIANCE_UNITS[a.role]=HL_APPLIANCE_UNITS[a.role]||[]).push(id);
    if(d2!=='sink'){ HL_APPLIANCE_UNIT[a.role]=id; applIds.push(id); }
  });
  // SKU Creator V2's own hob and chimney by default (PD, 15 Nov 2026): of a role's V2 units with their 3D, the one nearest
  // in price to the one the catalogue had (a budget's tier holds)
  Object.keys(HL_APPLIANCE_UNIT).forEach(r=>{ const ref=+(MODULES[HL_APPLIANCE_UNIT[r]]||{}).price||0;
    const v2=(HL_APPLIANCE_UNITS[r]||[]).filter(id=>{ const a=MODULES[id].hlAppliance||{}; return a.source==='v2' && (a.glb || a.glb_url); });
    // (no black hood by default, PD 11 Dec 2026: "no black frames, hoods, handles ... unless picked": a black one only where none other is)
    const blk=id=>/^chimney/.test(r) && /\bblack\b|\bBK\b|\bBLK\b|\bBL\b|-MBL\b|\bEBK\b/i.test(MODULES[id].n||'') ? 1 : 0;
    if(v2.length) HL_APPLIANCE_UNIT[r]=v2.sort((x,y)=>blk(x)-blk(y) || Math.abs(MODULES[x].price-ref)-Math.abs(MODULES[y].price-ref) || x.localeCompare(y))[0]; });
  // the sink a design takes: a single bowl near 800 mm wide at the middle of the store's prices (a double bowl near 1100
  // when the brief asks for one), stainless steel first
  ['sinkSingle','sinkDouble'].forEach(role=>{ const L=(HL_APPLIANCE_UNITS[role]||[]).map(id=>MODULES[id]); if(!L.length) return;
    const ps=L.map(d=>d.price).sort((x,y)=>x-y), med=ps[Math.floor(ps.length/2)], want=role==='sinkDouble' ? 1100 : 800;
    const score=d=>Math.abs(mmOf(d.wFt)-want)/want + Math.abs(d.price-med)/med + (/stainless|\bss\b|304/i.test(d.n) ? 0 : 0.3) + ((d.hlAppliance||{}).source==='v2' ? 0 : 1);   // V2's first (15 Nov 2026)
    HL_APPLIANCE_UNIT[role]=L.slice().sort((x,y)=>score(x)-score(y))[0].id; });
  // the tambour unit (PD, 12 Dec 2026: "This tambour unit is also something that we need in the kitchens. It's used quite
  // frequently, especially in the black colour, in the HomeLane and DesignCafe kitchens"): SKU Creator V2's Wall Tambour
  // Units (Nucleus's WTMB-v1, WTMB, DW-WTMB-v1 and DW-WTMB: many homes last year), priced as V2 sends them (Nucleus's price
  // at each size), stand on the counter as they are fitted, not hung at 1400 mm with the wall units (V2 sends them as the
  // wall unit most like them): from the counter's top to the kitchen's top line (870 to 2110 mm, 1240 high, inside Nucleus's
  // 1200 to 1300), drawn as a tambour (js/props3d.js 'tambour': aluminium-PVC slats in aluminium tracks), its sides in the
  // unit's finish. Each comes with its shutter in black (the unit as V2 sends it) or silver (a twin: the same code and price,
  // as Nucleus prices Tyrox's black PVC and silver shutters the same); black by default, PD's exception to no black unless
  // picked (PD, 12 Dec 2026: "make the tambour black by default"). A designer's to add (V2 sends them offer-only): never in
  // a fresh design
  const TAMBOUR=/^(DW-)?WTMB(-V1)?$/i;
  (function tambours(){ const C=MODULES.hlCounter, top=C ? (C.baseFt||0)+(C.heightFt||0) : 870/304.8;
    const line=((((window.HL_CATALOGUE||{}).rules||{}).kitchen||{}).topLineMm||{}).handle || 2110;
    Object.keys(MODULES).forEach(id=>{ const d=MODULES[id]; if(!d || d.d2!=='hl' || !d.hl || !TAMBOUR.test(d.hl.code||'') || d.tambour) return;
      const hr=d.sizes && d.sizes.h, step=(hr && hr.step)||5, hMm=Math.round(Math.min(hr ? hr.max : 1300, Math.max(hr ? hr.min : 1200, line-top*304.8))/step)*step;
      Object.assign(d, { tambour:{ fin:'black' }, n:d.n+', black shutter', mountFt:top, heightFt:hMm/304.8, hl:Object.assign({}, d.hl, { glb:null, glb_url:null }),
        mat:d.mat+` · on the counter, ${hMm} mm high${Math.abs(hMm-(line-top*304.8))<step ? " to the kitchen's top line" : ''} · drawn as a tambour unit, black shutter (aluminium-PVC slats in aluminium tracks, as Tyrox makes them)` });
      const b=id+'_silver'; MODULES[b]=Object.assign({}, d, { id:b, tambour:{ fin:'silver' }, n:d.n.replace(/black shutter$/, 'silver shutter'), mat:d.mat.replace('black shutter', 'silver shutter') });
      if(window.SKU_IMG && SKU_IMG[id]) SKU_IMG[b]=SKU_IMG[id]; if(window.SKU_META && SKU_META[id]) SKU_META[b]=SKU_META[id];
      if(typeof MOD_ORDER!=='undefined'){ const i=MOD_ORDER.indexOf(id); if(i>=0 && MOD_ORDER.indexOf(b)<0) MOD_ORDER.splice(i+1, 0, b); } }); })();
  const APPL_PROTO = {};
  // a V2 appliance unit's model is a file beside the catalogue (glb_url), loaded when the unit is placed, as V2's units
  // are (js/hl_catalogue.js HL_UNITS), and an open 3D view drawn again with it
  const _applLoad = {};
  function needAppl(ids){
    if(window.SC_HEADLESS || !(window.THREE && THREE.GLTFLoader)) return Promise.resolve();
    const ld=new THREE.GLTFLoader();
    return Promise.all([...new Set(ids)].map(id=>{ const a=MODULES[id] && MODULES[id].hlAppliance, url=a && !a.glb && a.glb_url;
      if(!url || APPL_PROTO[id]) return null;
      return _applLoad[id] || (_applLoad[id]=fetch(url).then(r=>{ if(!r.ok) throw new Error(r.status); return r.arrayBuffer(); })
        .then(buf=>new Promise((res,rej)=>ld.parse(buf, '', res, rej))).then(g=>{ APPL_PROTO[id]=g.scene; if(typeof refresh3DIfActive==='function') setTimeout(refresh3DIfActive, 150); })
        .catch(e=>{ delete _applLoad[id]; console.warn('[hl] appliance model', id, e); })); }).filter(Boolean));
  }
  if(window.HL_UNITS){ const U=window.HL_UNITS, need0=U.need, pend0=U.pending;
    const placedAppl=()=>typeof layer==='undefined' ? [] : layer.find('.modular').map(g=>g.getAttr('modType')).filter(id=>MODULES[id] && MODULES[id].hlAppliance);
    U.need=ids=>Promise.all([need0(ids), needAppl(ids || placedAppl())]);
    U.pending=()=>[...pend0(), ...placedAppl().filter(id=>{ const a=MODULES[id].hlAppliance; return a && !a.glb && a.glb_url && !APPL_PROTO[id]; })]; }
  if(window.THREE && THREE.GLTFLoader && applIds.length){
    const b64buf = b64=>{ const s=atob(b64), u=new Uint8Array(s.length); for(let i=0;i<s.length;i++) u[i]=s.charCodeAt(i); return u.buffer; };
    const loader=new THREE.GLTFLoader();
    applIds.forEach(id=>{ const a=MODULES[id].hlAppliance; if(!a.glb) return; try{ loader.parse(b64buf(a.glb), '', g=>{ APPL_PROTO[id]=g.scene; }, ()=>{}); }catch(e){} });
  }

  /* ---------------- price, cost ---------------- */
  // the side panels a unit takes at its open ends, priced on it (PD, 7 Nov 2026: "price the filler side panel", then "price
  // those too": the cut list cut them and the 3D drew them, the quote didn't): a unit's visible side panel where nothing
  // stands beside it (the Hinged Wardrobe and Topline CIDs: "additional panel, height equal to carcass, depth aligned to
  // shutter"), on every unit the cut list gives one but a bedside and a vanity (PD, 7 Nov 2026: "leave the bedside and
  // vanity panels unpriced"), and a wardrobe filler's side panel at a run's open end, each the size the cut list cuts it
  // (js/cutlist.js SCBom.sidePanelOf). Each is priced as the filler of its zone is priced at its size: SKU Creator's line of that filler's
  // sizes (its cut-list cost a mm wider, market rates) over the panel's area, against the filler as catalogued (a hinged
  // wardrobe's HWF, a slider's INSWF, a kitchen's KBF, GBF under Gola, KWF on the wall, HWF for the rest), in the unit's
  // finish by that filler's cost in it (laminate where its fronts are glass or mirror, as the CIDs make a visible side);
  // its make cost the same share of the filler's, its transport by its volume. The lines stop at 300 mm, so a panel as deep
  // as a wardrobe carries them on: ASSUMED until SKU Creator prices a side panel itself (the Loft Side Panel's own line
  // comes within 1% of HWF's).
  // The panels a unit is priced with are its own (attr sides, saved with the home): set from where it stands by HL_SIDES
  // (below), never unit by unit while a design is laid again (a filler laid before the wardrobe beside it read as open)
  // (a kitchen's wall filler too, at a run's open end under its lofts: js/rules_complete.js kitchenLofts, case 13)
  const isWardFill = d => !!(d && d.hl && d.d2==='hlfill' && /^(wardrobe|sliding|kWall)Filler$/.test(d.hl.role||''));
  // the units whose side panels are priced: a wardrobe or kitchen wall filler, and every unit but a bedside and a vanity
  // (PD, 7 Nov 2026)
  window.HL_SIDE_PRICED = d => { const h=(d && d.hl)||{};
    return isWardFill(d) || (!!d && d.d2==='hl' && !/^(Bedside|Vanity)$/.test(h.group||'')); };
  const lineOf = d => { const at=d && d.hl && d.hl.sizes && d.hl.sizes.at; return at && at.length>1 ? d : null; };
  const firstOf = role => lineOf(((window.HL_ROLE||{})[role]||[]).map(x=>MODULES[x]).find(lineOf));
  // the filler whose line prices a unit's side panels: its own, for a wardrobe filler
  const zoneOf = d => { const h=d.hl||{}, r=h.role||'', gr=h.group||'';
    // its own line, else its role's, else a wardrobe filler's: a sliding filler sent with no sizes (INSWF) still prices the
    // panel it takes at a run's open end (case 12; 11 Dec 2026, Aston C1's Bedroom 2 sliding across its wall)
    if(isWardFill(d)) return lineOf(d) || firstOf(h.role) || firstOf('wardrobeFiller');
    return (gr==='Wardrobe' && /Sliding/.test(r) && firstOf('slidingFiller')) || (gr==='Wall' && /^(k|gola)/.test(r) && firstOf('kWallFiller'))
      || (/^gola/.test(r) && firstOf('golaFiller')) || (/^(Base|Tall)$/.test(gr) && /^k/.test(r) && firstOf('kFiller')) || firstOf('wardrobeFiller'); };
  // the panel it takes at one open end, as the cut list cuts it ({ part, L, W } mm), by its type and size
  const sizeMemo = new Map();
  // (a wardrobe filler's panel priced at SKU Creator's depth: one made as deep as its wardrobe, js/rules_complete.js
  // fillersToDepth, keeps its price, 16 Nov 2026)
  const pricedD = g => { const d=defOf(g); return d && d.d2==='hlfill' && /^(wardrobeFiller|slidingFiller)$/.test((d.hl||{}).role||'') ? d.depthFt : g.getAttr('dft'); };
  const panelOf = g => { const k=[g.getAttr('modType'), g.getAttr('wft'), g.getAttr('hft'), pricedD(g)].map(v=>typeof v==='number' ? Math.round(v*1000) : v).join('|');
    if(!sizeMemo.has(k)){ let p=null; try{ p=window.SCBom && SCBom.sidePanelOf ? SCBom.sidePanelOf({ t:g.getAttr('modType'), x:0, y:0, rot:0, wft:g.getAttr('wft'), dft:pricedD(g), hft:g.getAttr('hft'),
      finish:g.getAttr('finish'), grade:g.getAttr('grade'), brands:g.getAttr('brands')||{} }) : null; }catch(e){ p=null; } sizeMemo.set(k, p); }
    return sizeMemo.get(k); };
  // how many of its ends nothing stands beside (a wall closes one with a filler), as the 3D and the cut list find them;
  // 0 for a unit that takes no side panel, or one whose side panels are not priced
  window.HL_SIDE_ENDS = g => { const d=defOf(g); if(!d || !d.hl || !HL_SIDE_PRICED(d) || !window.HL_OPEN_ENDS || !panelOf(g)) return 0; const e=HL_OPEN_ENDS(g); return (e.lo ? 1 : 0)+(e.hi ? 1 : 0); };
  // each unit's side panels set from where it stands, and priced again where they changed (returns how many changed):
  //   'fresh'  as it stands: a design made then and there, once the rules have laid it (js/rules_complete.js), or a design
  //            that brought no prices of its own, every unit back (js/homes.js rebuildDesign)
  //   'open'   a saved design: as it was saved; only notes where each stands (kept prices)
  //   'edit'   after a change (a unit moved, taken out or put back; the budget fit, the designer): what changed since, so a
  //            unit gains or loses a panel only where its own ends opened or closed; a unit new since, as it stands
  window.HL_SIDES = (mode, room) => { let n=0;
    layer.find('.modular').forEach(g=>{ if(room && roomOf(g)!==room) return;
      const k=HL_SIDE_ENDS(g), seen=g.getAttr('seen'), was=+(g.getAttr('sides')||0);
      const now=mode==='fresh' ? k : mode==='edit' ? (seen==null ? k : Math.max(0, Math.min(2, was+k-seen))) : was;
      g.setAttr('seen', k);
      if(now!==was){ g.setAttr('sides', now||null); if(typeof repriceModule==='function') repriceModule(g); n++; } });
    return n; };
  // { n, part, L, W, each, price, make, deliver, line }: its side panels, priced; null with none
  window.HL_SIDE_PANELS = g => {
    const d=defOf(g), n=+(g.getAttr('sides')||0); if(!n || !d || !d.hl || !HL_SIDE_PRICED(d)) return null;
    const p=panelOf(g), z=p && zoneOf(d); if(!z || !z.price) return null;
    const S=z.hl.sizes, at=S.at, c0=fromAt(at, (S.w||{}).built), h0=(S.h||{}).built, [x0, y0]=at[0], [x1, y1]=at[at.length-1];
    if(!c0 || !h0 || x1<=x0) return null;
    // its finish's cost on that filler; laminate where the fronts are glass or mirror (the CIDs: visible sides in laminate)
    const fk=g.getAttr('finish'), fam=window.HL_FAMILY ? HL_FAMILY(fk) : null, fk2=/^(glass|mirror)$/.test(fam||'') ? null : fk;
    const k=(y1-y0)/(x1-x0)*p.L*p.W/h0/c0, each=Math.round(z.price*k*HL_PRICE(z, null, null, null, fk2).k);
    const c=window.HL_COST ? HL_COST(z, null, null, null, fk2) : null, R=window.HL_ROUND_COST || Math.round;
    const make=c ? R(c.make*k)*n : 0, deliver=R((z.hl.cost && z.hl.cost.per_m3 || 0)*p.L*p.W*18/1e9)*n;
    const what=p.part==='Filler side panel' ? 'its side closed at the open end' : 'a visible side panel at the open end';
    return { n, part:p.part, L:p.L, W:p.W, each, price:each*n, make, deliver,
      line:`${what}${n>1 ? 's' : ''} (${p.L} x ${p.W} mm${n>1 ? ', 2 panels' : ''}): ₹${each.toLocaleString('en-IN')}${n>1 ? ' each' : ''}, at the cost of the ${z.hl.code} filler a mm wider (SKU Creator, market rates) carried to the panel's size` };
  };
  const _unitPrice = window.unitPrice;
  window.unitPrice = function(def, L, H, D, grade, brands, fk){
    if(def && def.d2==='hlcurtain'){ const fab=HL_FABRIC(def.hl, fk); return Math.round(HL_CURTAIN_PRICE(def.hl, mmOf(L||def.wFt), mmOf(H||def.heightFt))*((fab && fab.price_k) || 1)); }
    if(def && def.hlAppliance) return Math.round(def.price||0);
    return _unitPrice(def, L, H, D, grade, brands, fk);
  };
  const _moduleCost = window.moduleCost;
  window.moduleCost = g => {
    const c=_moduleCost ? _moduleCost(g) : null, d=defOf(g);
    const s=c && HL_SIDE_PANELS(g);                                                    // its side panels at open ends, as priced on it
    if(s) return Object.assign({}, c, { make:c.make+s.make, deliver:c.deliver+s.deliver, full:c.full+s.make+s.deliver, side:s.make+s.deliver });
    if(!c || !isWardrobe(d)) return c;
    // what its internals cost us to make; a SKU Creator wardrobe's cost has its own bays' fittings in it already, so only
    // what a swap changes
    const b=d.hl && d.hl.bays, hmm=Math.max(900, mmOf(g.getAttr('hft')||d.heightFt)-150);
    const add=HL_INTERNAL_LINES(g).reduce((t, l, i)=>{ if(!b || !b.length) return t+(l.make||0);
      const x=b[i], it=x && intByRole[x.role]; return !x || l.role===x.role ? t : t+(l.make||0)-(it ? HL_INTERNAL_MAKE(it, l.w, hmm) : 0); }, 0);
    return add ? Object.assign({}, c, { make:c.make+add, full:c.full+add, internals:add }) : c;
  };

  /* ---------------- 2D ---------------- */
  const _draw2D = window.drawModule2D;
  window.drawModule2D = function(g, def, Lpx, Dpx, fk){
    if(def.d2!=='hlcurtain') return _draw2D(g, def, Lpx, Dpx, fk);
    g.destroyChildren(); const f=def.hl||{}, col=curtainColour(f, fk)||'#9aa3ad';
    if(f.kind==='blind'){ g.add(new Konva.Rect({ x:0, y:Dpx*0.25, width:Lpx, height:Dpx*0.5, fill:col, opacity:0.55, stroke:'#6b7380', strokeWidth:0.8 })); return; }
    g.add(new Konva.Line({ points:[0, Dpx*0.2, Lpx, Dpx*0.2], stroke:'#6b7380', strokeWidth:1 }));                        // the rod
    const pts=[], n=Math.max(6, Math.round(Lpx/7)); for(let i=0;i<=n;i++) pts.push(Lpx*i/n, Dpx*(i%2 ? 0.75 : 0.45));
    g.add(new Konva.Line({ points:pts, stroke:col, strokeWidth:2, lineJoin:'round', opacity:f.fabric==='sheer' ? 0.6 : 1 }));
  };

  /* ---------------- 3D ---------------- */
  const _build3D = window.buildModule3D;
  window.buildModule3D = function(def, L, D, H, fk, grade, rec){
    const G=buildModule3DOwn(def, L, D, H, fk, grade, rec);
    // the chimney left open, its duct uncovered (PD, 6 Dec 2026: "the chimney should be left completely open"); coverDuct kept for a later choice
    if(def && def.d2==='chimney' && G && window.SC_CHIMNEY_COVER) try{ coverDuct(G, def, L, rec, D); }catch(e){ console.warn('[hl] chimney cover', e); }
    else if(def && def.d2==='chimney' && G) try{ chimneyWhole(G, def, L, rec); }catch(e){ console.warn('[hl] chimney whole', e); }
    return G;
  };
  // the chimney as it is fitted, in every 3D view (PD, 11 Dec 2026: "The chimney is not complete as we had already designed
  // ... that coming through from the backend is very, very critical"; drawn first in the look, js/style3d.js, 10 to 11 Dec):
  //  - its underside on the wall units' bottom line beside it or above it, never below ("It starts above or at the same
  //    height as the wall cabinet ... Not below it. Unless it is one of those slanting ones"), and 100 mm over that line
  //    where the gap between the wall units takes the hood ("Shouldn't the height of the chimney be above the units"), but
  //    never more than 750 mm over the hob (the top of the 650 to 750 mm the makers ask for over a gas hob)
  //  - its stack whole to the ceiling (a false ceiling's underside where there is one), or to a loft over it, carried up
  //    from the stub its model has, in the stub's own finish (a hood with no stub gets the makers' 280 by 240 mm cover)
  // Drawn: the chimney's place in the plan, its price and the BOM keep their own.
  function chimneyWhole(G, def, L, rec){
    const MM=304.8, mm=v=>v/MM, node=rec && rec.node; G.updateMatrixWorld(true);
    const parts=[]; G.traverse(o=>{ if(o.isMesh && o.visible!==false) parts.push({ o, b:new THREE.Box3().setFromObject(o) }); }); if(!parts.length) return;
    const bb=new THREE.Box3(); parts.forEach(q=>bb.union(q.b)); const W=bb.max.x-bb.min.x, bottom=bb.min.y, slant=/inclin|angul|filterless|auto ?clean/i.test(String(def.n||''));
    let wl=null, lo=-Infinity, hi=Infinity, hob=null, cap=null;
    const WH=(typeof WALL_H!=='undefined' ? WALL_H : 9), F=(typeof FT!=='undefined' ? FT : 26);
    if(node && typeof layer!=='undefined' && typeof roomOf==='function'){
      const room=roomOf(node), r=node.rotation(), c=Math.cos(r*Math.PI/180), s=Math.sin(r*Math.PI/180), half=(L||def.wFt||W)/2;
      layer.find('.modular').forEach(g=>{ const d=defOf(g); if(!d || !d.hl || g===node || roomOf(g)!==room || Math.round(g.rotation())!==Math.round(r)) return;
        const along=((g.x()-node.x())*c+(g.y()-node.y())*s)/F, gw=(g.getAttr('wft')||d.wFt||0)/2;
        // over it: a loft (or its base board) the stack stops under
        if(Math.abs(along)<gw+half-0.05 && /^loft/.test(d.hl.role||'') && (!d.closureOf || /^loftBase/.test(d.hl.role||''))) cap=Math.min(cap==null ? WH : cap, d.mountFt||WH);
        if(d.hl.group==='Wall' && !/^loft/.test(d.hl.role||'') && !d.closureOf && Math.abs(along)<half+gw+1){
          wl=wl==null ? (d.mountFt||0) : Math.min(wl, d.mountFt||0);
          if(along<0) lo=Math.max(lo, along+gw); else hi=Math.min(hi, along-gw); }
        // the hob under it: the counter's top
        if(d.d2==='hlslab' && Math.abs(along)<gw){ const t=(window.HL_TOP_UNDER ? HL_TOP_UNDER({ modType:g.getAttr('modType'), cx:g.x()/F, cy:g.y()/F, rot:g.rotation(), wft:g.getAttr('wft'), node:g }) : null);
          hob=(t!=null ? t : (d.baseFt||0))+(d.heightFt||0); } });
    }
    // a slanting hood too: never under the wall units' line (PD, 11 Dec 2026, on an inclined hood drawn 24 mm under it: "the
    // chimney is still coming below the wall cabinet and not above"); 100 mm over it where the gap takes it, never over 750 mm above the hob
    let y0=bottom; if(wl!=null){ y0=Math.max(bottom, wl); if(hi-lo>=W-mm(10)) y0=Math.max(y0, Math.min(wl+mm(100), hob!=null ? hob+mm(750) : Infinity)); }
    const lift=y0-bottom; if(lift>0.001){ G.children.forEach(o=>{ o.position.y+=lift; }); parts.forEach(q=>q.b.translate(new THREE.Vector3(0, lift, 0))); }
    const ceil=node && window.HL_CEILING_AT ? HL_CEILING_AT(node.x()/F, node.y()/F, WH) : WH, yc=Math.min(ceil, cap==null ? WH : cap)-0.003;
    const tp=Math.max(...parts.map(q=>q.b.max.y)), stub=parts.filter(q=>q.b.max.y>tp-0.03), sb=new THREE.Box3(); stub.forEach(q=>sb.union(q.b));
    G.userData.chimney={ lift:Math.round(lift*MM), overLine:wl!=null ? Math.round((y0-wl)*MM) : null, overHob:hob!=null ? Math.round((y0-hob)*MM) : null, stack:0 };
    if(yc-tp<mm(60)) return;
    const narrow=sb.max.x-sb.min.x<0.7*W, m0=(narrow ? stub[0] : parts.slice().sort((p, q)=>(q.b.max.x-q.b.min.x)-(p.b.max.x-p.b.min.x))[0]).o.material, m=Array.isArray(m0) ? m0[0] : m0;
    const x0=narrow ? sb.min.x : (bb.min.x+bb.max.x)/2-mm(140), x1=narrow ? sb.max.x : (bb.min.x+bb.max.x)/2+mm(140), z0=narrow ? sb.min.z : bb.min.z, z1=narrow ? sb.max.z : bb.min.z+mm(240);
    const box=new THREE.Mesh(new THREE.BoxGeometry(x1-x0, yc-tp, z1-z0), m); box.position.set((x0+x1)/2, (tp+yc)/2, (z0+z1)/2);
    box.castShadow=box.receiveShadow=true; box.userData.stackWhole=true; G.add(box); G.userData.chimney.stack=Math.round((yc-tp)*MM);
  }
  // a chimney's duct boxed in from its hood up to the loft over it (else the ceiling), in the kitchen's wall-unit finish
  // (PD, 17 Oct 2026: the chimney's pipe stood out instead of being covered)
  function coverDuct(G, def, L, rec, D){
    const bb=new THREE.Box3().setFromObject(G); if(!isFinite(bb.min.y)) return;
    const W=bb.max.x-bb.min.x; let hoodTop=bb.min.y;
    G.traverse(o=>{ if(!o.isMesh) return; const b=new THREE.Box3().setFromObject(o); if(b.max.x-b.min.x>=W*0.7) hoodTop=Math.max(hoodTop, b.max.y); });
    hoodTop=Math.min(hoodTop, bb.min.y+1.2);
    const node=rec && rec.node, room=node && typeof roomOf==='function' ? roomOf(node) : null, WH=(typeof WALL_H!=='undefined' ? WALL_H : 9);
    // (21 Oct 2026, PD: "the chimney coverage looks strange": a box half the hood's width, off-white with no wall unit
    // near, stopping short of a loft it didn't see beside it) now as wide as the hood, as deep as the wall units beside
    // it, in their finish (else the kitchen's), up to the loft over it or beside it, else the ceiling
    let top=WH-0.02, fk=null, kfk=null, wallD=0;
    if(node && room && typeof layer!=='undefined'){
      const r=node.rotation(), F=(typeof FT!=='undefined' ? FT : 26), half=(L||def.wFt)*F/2;
      layer.find('.modular').forEach(g=>{ const d=defOf(g); if(!d || !d.hl || roomOf(g)!==room || Math.round(g.rotation())!==Math.round(r)) return;
        const near=Math.hypot(g.x()-node.x(), g.y()-node.y())<=half+(g.getAttr('wft')||d.wFt)*F/2+0.3*F;   // beside it counts
        if(near && /^loft/.test(d.hl.role||'') && !d.closureOf) top=Math.min(top, d.mountFt||top);
        if(near && /^loftBase/.test(d.hl.role||'') && d.closureOf) top=Math.min(top, d.mountFt||top);   // up to the loft's base board, not into it
        const f=g.getAttr('finish'); if(!f || f==='asis') return;
        if(d.hl.group==='Wall'){ if(!fk) fk=f; if(near && !wallD) wallD=d.depthFt||0; }
        else if(!kfk && d.hl.room==='Kitchen') kfk=String(f).replace(/:(base|tall|loft|accent)$/, ':wall'); });
    }
    if(top-hoodTop<0.2) return;
    fk=fk || (kfk && FINISHES[kfk] ? kfk : null) || (typeof currentParams!=='undefined' && currentParams && currentParams.finish) || null;
    const F2=fk && FINISHES[fk], m=(F2 && window.HL_shutterMat) ? HL_shutterMat(fk, F2) : new THREE.MeshStandardMaterial({ color:0xd8d2c8, roughness:0.6 });
    // its front on the wall units' fronts and as wide as the hood, from the wall (the back of the chimney's place, not its
    // model's, which reached 9 mm into the wall): 44 mm behind them and 6 mm narrower it read as a recess with its edges
    // lit (PD, 15 Nov 2026: "the panel above the chimney is not clean")
    const depth=wallD ? Math.min(1.4, Math.max(0.9, wallD)) : Math.min(1.2, Math.max(0.9, (bb.max.z-bb.min.z)*0.6)), wide=Math.max(1.0, W-1/304.8);
    const back=wallD && (D||def.depthFt) ? -(D||def.depthFt)/2 : bb.min.z;
    const box=new THREE.Mesh(new THREE.BoxGeometry(wide, top-hoodTop, depth), m); box.position.set((bb.min.x+bb.max.x)/2, (hoodTop+top)/2, back+depth/2);
    box.castShadow=box.receiveShadow=true; box.userData.ductCover=true; G.add(box);
  }
  function buildModule3DOwn(def, L, D, H, fk, grade, rec){
    if(def && def.d2==='hlcurtain') return buildCurtain(def, L||def.wFt, H||def.heightFt, rec, fk);
    // a tambour unit (above): drawn as one, at its size, on the counter as the counter is drawn (HL_TOP_UNDER), its sides in
    // the unit's finish
    if(def && def.tambour && window.SCProps3D){ const f=FINISHES[fk], hex=String((f && f.col) || (def.hl && def.hl.shutter_hex) || '#b9ab97').replace('#', '');
      const C=MODULES.hlCounter, u=window.HL_TOP_UNDER && rec ? HL_TOP_UNDER(rec) : null, y0=u!=null && C ? u+(C.heightFt||0) : (def.mountFt||0), mm=v=>Math.round(v*304.8);
      const obj=SCProps3D.make('tambour', { variant:def.tambour.fin, w:mm(L||def.wFt), h:mm(H||def.heightFt), d:mm(D||def.depthFt), shade:/^[0-9a-f]{6}$/i.test(hex) ? hex : 'b9ab97' });
      obj.position.y=y0; obj.userData.drawnAs='Tambour unit, '+def.tambour.fin+' shutter'; const G=new THREE.Group(); G.add(obj);
      G.traverse(o=>{ if(o.isMesh && !o.userData.contactShadow) o.castShadow=o.receiveShadow=true; }); return G; }
    // a chimney, oven, OTG, microwave or fridge drawn with SpaceCraft's own detailed model, in the look its store name says and
    // at its size (PD, 12 Dec 2026: "the most high-resolution, most detailed one is what should go in as default"; js/props3d.js
    // SCProps3D.forAppliance); its name, price and place in the quote stay the store item's. Anything else keeps its store model
    let own=null; try{ own=def && def.hlAppliance && window.SCProps3D && SCProps3D.forAppliance ? SCProps3D.forAppliance(def.hlAppliance) : null; }catch(e){ own=null; }
    if(own && own.kind==='chimney'){ const hm=+def.hlAppliance.h_mm||0; own.opts.h=hm>=480 && hm<=900 ? hm : 700; }
    if(own && def.mat && !/drawn as/.test(def.mat)) def.mat+=' · drawn as '+own.label.toLowerCase();
    if(def && def.hlAppliance && !own && !APPL_PROTO[def.id] && def.hlAppliance.glb_url) needAppl([def.id]);   // drawn when it comes
    if(def && def.hlAppliance && (own || APPL_PROTO[def.id])){
      const base=_build3D(def, L, D, H, fk, grade, rec), bb=new THREE.Box3().setFromObject(base);   // where the generic one stands
      // its points made plain numbers once (a compact model's clicks went through it in 3D: js/editor.js plainPoints)
      if(!own && !APPL_PROTO[def.id].__plain && typeof plainPoints==='function'){ plainPoints(APPL_PROTO[def.id]); APPL_PROTO[def.id].__plain=true; }
      let obj; if(own){ obj=SCProps3D.make(own.kind, Object.assign({ variant:own.variant }, own.opts)); obj.userData.drawnAs=own.label; } else { obj=APPL_PROTO[def.id].clone(true); obj.scale.setScalar(3.28084); }
      // its box without the soft shades it lays round itself (a built-in's frame reaches 50 mm under it)
      const b=new THREE.Box3(); obj.updateMatrixWorld(true); obj.traverse(o=>{ if(o.isMesh && !o.userData.contactShadow) b.union(new THREE.Box3().setFromObject(o)); }); const c=b.getCenter(new THREE.Vector3());
      let top=isFinite(bb.min.y) ? bb.min.y : (def.baseFt||def.mountFt||0);
      // a hob or sink on the counter as it is drawn: on the units under it (HL_TOP_UNDER), not the counter height the kitchen
      // was first planned at (870 mm), which a saved home opened again keeps: on V2's 800 mm units the counter stood at 820
      // and the sink and hob 50 mm over it (PD, 16 Nov 2026: "the sink ... looks elevated and off instead of being
      // completely set in the quartz or the granite")
      if((def.d2==='sink' || def.d2==='hob') && window.HL_TOP_UNDER && MODULES.hlCounter){ const u=HL_TOP_UNDER(rec); if(u!=null) top=u+(MODULES.hlCounter.heightFt||0); }
      obj.position.x-=c.x; obj.position.z-=c.z; obj.position.y+=top-b.min.y;
      if(own && own.kind==='chimney' && isFinite(bb.min.z)) obj.position.z+=bb.min.z-(b.min.z-c.z);   // a slim hood's back on the wall, where its place's back is
      // a built-in hob is set into the counter: its glass on the counter's top, its body below it (PD, 12 Nov 2026: "we need to
      // find ways to have the hob recessed or inserted into the countertop"; it stood on the counter, its glass 83 mm up). The
      // glass is the model's widest thin plate; with none found, the model drops to show 8 mm. A cooktop stands on the counter
      const hl=def.hl||{}, nm=String(hl.name||def.n||'');
      const builtIn=def.d2==='hob' && (/^(hob3|hob5|inductionHob)$/.test(hl.role||'') || /built-?in/i.test(nm)) && !/cooktop|gas stove|table ?top/i.test(nm);
      if(builtIn){ obj.updateMatrixWorld(true); const all=new THREE.Box3().setFromObject(obj), area=(all.max.x-all.min.x)*(all.max.z-all.min.z);
        let glass=null; obj.traverse(o=>{ if(!o.isMesh) return; const q=new THREE.Box3().setFromObject(o), h=q.max.y-q.min.y, a=(q.max.x-q.min.x)*(q.max.z-q.min.z);
          if(h<0.06 && a>=0.8*area && (!glass || q.min.y>glass.min.y)) glass=q; });                                    // thinner than 18 mm, nearly the whole top
        obj.position.y-=glass ? glass.min.y-all.min.y : Math.max(0, (all.max.y-all.min.y)-8/304.8); }
      // a sink set into the stone: its rim (its widest thin plate) flush with the counter's top, the bowl below in the sink
      // unit, as an undermounted sink is fitted; it stood on the counter, its bowl showing above it
      if(def.d2==='sink'){ obj.updateMatrixWorld(true); const all=new THREE.Box3().setFromObject(obj), area=(all.max.x-all.min.x)*(all.max.z-all.min.z);
        let rim=null; obj.traverse(o=>{ if(!o.isMesh) return; const q=new THREE.Box3().setFromObject(o), h=q.max.y-q.min.y, a=(q.max.x-q.min.x)*(q.max.z-q.min.z);
          if(h<0.06 && a>=0.7*area && (!rim || q.max.y>rim.max.y)) rim=q; });
        if(rim) obj.position.y-=rim.max.y-(top+1/304.8); }
      const G=new THREE.Group(); G.add(obj); obj.traverse(o=>{ if(o.isMesh){ o.castShadow=o.receiveShadow=true; } });
      // a sink whose store model comes without its tap gets one (PD, 11 Dec 2026: "The sink here doesn't have a tap or
      // anything"): on the deck behind the bowl, a pillar 300 mm, a gooseneck over the bowl and its lever, as the sink
      // drawn by the canvas has. A model with something standing 80 mm over the counter has its own
      if(def.d2==='sink'){ obj.updateMatrixWorld(true); const all=new THREE.Box3().setFromObject(obj), ft=v=>v/304.8;
        if(all.max.y<top+ft(80)){ let floor=null; obj.traverse(o=>{ if(!o.isMesh) return; const q=new THREE.Box3().setFromObject(o); if(q.max.x-q.min.x>ft(150) && (!floor || q.min.y<floor.min.y)) floor=q; });
          const chrome=new THREE.MeshStandardMaterial({color:0xe4e7eb, roughness:0.12, metalness:0.95}), y1=Math.max(top, all.max.y); let cx=floor ? (floor.min.x+floor.max.x)/2 : (all.min.x+all.max.x)/2;
          let hole=null; obj.traverse(o=>{ if(!o.isMesh) return; const q=new THREE.Box3().setFromObject(o); if(q.max.x-q.min.x<ft(70) && q.max.z-q.min.z<ft(70) && q.max.y-q.min.y<ft(6) && q.max.y>=all.max.y-ft(4)) hole=q; });   // the model's tap hole, where it marks one
          const back=floor ? Math.max(all.min.z+ft(30), floor.min.z-ft(45)) : all.min.z+ft(38), tz=hole ? (hole.min.z+hole.max.z)/2 : Math.min(back, all.min.z+ft(60)), ph=ft(300), r=ft(85);
          if(hole) cx=(hole.min.x+hole.max.x)/2;
          const cyl=(rad, h, x, y, z)=>{ const o=new THREE.Mesh(new THREE.CylinderGeometry(rad, rad, h, 28), chrome); o.position.set(x, y, z); o.castShadow=true; G.add(o); return o; };
          cyl(ft(27), ft(18), cx, y1+ft(9), tz); cyl(ft(15), ph, cx, y1+ft(18)+ph/2, tz);
          const neck=new THREE.Mesh(new THREE.TorusGeometry(r, ft(14), 16, 40, Math.PI), chrome); neck.rotation.y=Math.PI/2; neck.position.set(cx, y1+ft(18)+ph, tz+r); neck.castShadow=true; G.add(neck);
          cyl(ft(12), ft(40), cx, y1+ft(18)+ph-ft(20), tz+2*r);
          const lever=new THREE.Mesh(new THREE.BoxGeometry(ft(60), ft(12), ft(12)), chrome); lever.position.set(cx+ft(45), y1+ft(156), tz); G.add(lever);
          G.userData.tapAdded=true; } }
      return G;
    }
    return _build3D(def, L, D, H, fk, grade, rec);
  }
  function buildCurtain(def, L, H, rec, fk){
    const f=def.hl||{}, G=new THREE.Group(), sheer=f.fabric==='sheer', fab=HL_FABRIC(f, fk), colour=curtainColour(f, fk);   // its store design, else the colour the brief asked for (its finish), else the fabric's own
    const y0=(rec && rec.node && rec.node.getAttr('mountFt')!=null) ? rec.node.getAttr('mountFt') : (def.mountFt||0);
    const m=new THREE.MeshStandardMaterial({ color:new THREE.Color(colour||'#cfc6b8').convertSRGBToLinear(), roughness:0.95, metalness:0, transparent:sheer, opacity:sheer ? 0.55 : 1, side:THREE.DoubleSide });
    m.userData.look='own';
    const metal=new THREE.MeshStandardMaterial({ color:0x8a8f96, metalness:0.8, roughness:0.3 });
    // a printed design (a check, stripe, floral or trellis) shows its print: the store's photo of it, a tile about a
    // foot and a half square
    const tile=1.5, stack=f.kind==='blind' ? L : Math.min(L/2-0.2, Math.max(0.9, L*0.18));
    if(fab && fab.pattern && fab.pattern!=='solid' && fab.photo && THREE.TextureLoader){
      const t=new THREE.TextureLoader().load(fab.photo); t.encoding=THREE.sRGBEncoding; t.wrapS=t.wrapT=THREE.RepeatWrapping; t.repeat.set(Math.max(0.08, stack*1.4/tile), H/tile);
      m.map=t; m.color.set(0xffffff); }
    if(f.kind==='blind'){
      // a roller blind: a flat sheet under its cassette; a roman blind: soft folds stacked at its hem
      const b=new THREE.Mesh(new THREE.BoxGeometry(L, H, 0.02), m); b.position.set(0, y0+H/2, 0); b.castShadow=true; G.add(b);
      const head=new THREE.Mesh(new THREE.BoxGeometry(L+0.04, 0.2, 0.24), new THREE.MeshStandardMaterial({ color:0x3e3a36, roughness:0.6 })); head.position.set(0, y0+H+0.1, 0.02); G.add(head);
      if(f.style==='roman') for(let i=0;i<4;i++){ const fold=new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, L, 16), m); fold.rotation.z=Math.PI/2; fold.position.set(0, y0+0.12+i*0.17, 0.06+(i%2)*0.02); G.add(fold); }
      return G; }
    // a pair drawn back, each side gathered into soft folds: one sheet waved across its stack (about a 100 mm fold,
    // deeper the fuller it is), from the rod to just off the floor (SKU Creator's furnishing.curtain@1 draws the same)
    // (PD, 21 Nov 2026: "Fix the curtains ... increase the realism": a uniform shallow wave read as a flat strip) folds of
    // uneven width, deeper towards the hem than at the gathered heading, the hem swinging out a little
    const full=Math.max(1.2, Number(f.fullness)||2), folds=Math.max(5, Math.round(stack/0.3)), amp=0.07+0.05*full;
    [-1, 1].forEach(s=>{
      const g=new THREE.PlaneGeometry(stack, H, folds*10, 16), pos=g.attributes.position, jit=k=>0.75+0.5*Math.abs(Math.sin(k*12.9898+s*78.233)%1);
      for(let i=0;i<pos.count;i++){ const x=pos.getX(i)+stack/2, d=0.5-pos.getY(i)/H, t=x/stack, k=Math.floor(t*folds);
        pos.setZ(i, amp*jit(k)*(0.65+0.7*d)*Math.sin(t*folds*2*Math.PI)+0.03*d*d*Math.sin(t*3.1+s)); pos.setX(i, (x-stack/2)*(1+0.05*d)); }
      pos.needsUpdate=true; g.computeVertexNormals();
      // as plain geometry: a PlaneGeometry is saved by its size alone (v4 for visitors packs the scene with toJSON), so its
      // folds came back flat, the curtains reading as strips
      const geo=new THREE.BufferGeometry(); ['position', 'normal', 'uv'].forEach(k=>{ if(g.attributes[k]) geo.setAttribute(k, g.attributes[k]); }); if(g.index) geo.setIndex(g.index);
      const sheet=new THREE.Mesh(geo, m); sheet.position.set(s*(L/2-stack/2), y0+H/2, 0.12); sheet.castShadow=!sheer; sheet.receiveShadow=true; G.add(sheet);
      // eyelet curtains show their rings along the rod
      if(f.style==='eyelet') for(let k=0;k<folds;k+=1){ const ring=new THREE.Mesh(new THREE.TorusGeometry(0.07, 0.015, 8, 16), metal); ring.position.set(s*(L/2-stack)+s*(k+0.5)*stack/folds, y0+H+0.02, 0.12); G.add(ring); }
    });
    // what it hangs from: a rod with finials and brackets, or a track (hidden in a curtain box)
    if((f.header||'rod')==='rod'){
      const rod=new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, L+0.4, 12), metal); rod.rotation.z=Math.PI/2; rod.position.set(0, y0+H+0.06, 0.12); G.add(rod);
      [-1, 1].forEach(s=>{ const fin=new THREE.Mesh(new THREE.SphereGeometry(0.09, 16, 12), metal); fin.position.set(s*(L/2+0.25), y0+H+0.06, 0.12); G.add(fin);
        const br=new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.12, 0.2), metal); br.position.set(s*(L/2-0.3), y0+H+0.06, 0.04); G.add(br); });
    } else { const tr=new THREE.Mesh(new THREE.BoxGeometry(L+0.2, 0.06, 0.1), metal); tr.position.set(0, y0+H+0.05, 0.12); G.add(tr); }
    return G;
  }

  /* ---------------- the canvas's questions ---------------- */
  // a priced curtain hangs at this window (js/real3d.js then draws none of its own there)
  window.HL_CURTAIN_AT = (room, o) => {
    if(typeof layer==='undefined' || !room || !o) return false;
    const side=o.getAttr('side'), off=o.getAttr('off'), w=o.getAttr('wpx')||0, H=side==='T'||side==='B';
    return layer.find('.modular').some(g=>{ const d=defOf(g); if(!d || d.d2!=='hlcurtain' || (typeof roomOf==='function' && roomOf(g)!==room)) return false;
      const rot=((Math.round(g.rotation())%360)+360)%360, s={0:'T',180:'B',270:'L',90:'R'}[rot]; if(s!==side) return false;
      const along=H ? g.x()-room.x() : g.y()-room.y(), half=(g.getAttr('wft')||d.wFt)*(typeof FT!=='undefined' ? FT : 26)/2;
      return Math.abs(along-off) < half+w/2; });
  };
  // the SKUs a design uses beyond its units and pieces (the coverage check)
  window.HL_PLACED_EXTRA = () => {
    if(typeof layer==='undefined') return [];
    const out=new Set(), SURF=cat.surfaces||[];
    layer.find('.room').forEach(r=>{
      const svc=r.getAttr('services')||{}, acc=r.getAttr('accent');
      if(r.getAttr('hlPaint')){ const sh=r.getAttr('hlPaint'), P=SURF.find(x=>x.role==='paint' && (x.shades||[]).some(s=>s.code===sh)) || SURF.find(x=>x.role==='paint'); if(P) out.add(P.sku_id); }
      if(acc && acc.hl){ const W=SURF.find(x=>x.id===acc.hl); if(W) out.add(W.sku_id); }
      if(svc.falseCeiling && CEIL0) out.add(HL_CEILING_OF(r.getAttr('ceilingSku')).sku_id);
      if(r.getAttr('glassPanel')){ const G=SURF.find(x=>x.role==='glassPanel'); if(G) out.add(G.sku_id); }
    });
    layer.find('.modular').forEach(g=>{ const d=defOf(g); if(!d) return;
      if(d.hlAppliance) out.add(d.hlAppliance.sku_id);
      if(isWardrobe(d)) HL_INTERNAL_LINES(g).forEach(l=>l.sku_id && out.add(l.sku_id)); });
    layer.find('.sku').forEach(n=>{ const w=HL_WIRING_OF(HL_FIXTURE(n.getAttr('skuId'))); if(w) out.add(w.sku_id); });   // a fixture's wiring point
    return [...out];
  };
  /* ---------------- a washroom's WC and shower area, as placeholders ---------------- */
  // PD, 8 Nov 2026: "for every plan, keep a placeholder WC and a shower area so that we are able to plan the washroom
  // vanity accordingly. It should be as per the existing layout". A washroom's fixtures come from its builder's sheet
  // (room attr fixtures, ft from its corner: prototype-4/external server/firstcut.mjs fixturesPass, the plan lab), and
  // stand in the design as the builder placed them: on the plan as outlines, in 3D as a white WC (its cistern drawn where
  // it stands, a boxed-in ledge behind an inset one) and a shower tray with a glass screen on its open side. Not units: not
  // priced, not moved, never in the quote. The vanity keeps clear of them (js/hl_reveal.js washroomSpans)
  //
  // A washroom no sheet was read for (v3's test and library plans: only v4 for visitors' societies are read, PD 16 Nov 2026:
  // "The washrooms in V4 now contain a WC and a shower area, which is not in this case") gets them by rule, marked assumed,
  // before the design is laid (js/living_themes.js runs it with the theme): the tap lines on the wall facing the door (else
  // the longest wall without one), the shower area 900 mm square in that wall's corner farthest from the door, the WC beside
  // it 150 mm off; a powder room, or a washroom too small for both, has the WC alone. A person corrects them in the plan lab
  const WASH=/^(toilet|stoilet|bath|washroom)$/;
  window.HL_ASSUME_FIXTURES = function(){
    if(typeof layer==='undefined') return 0;
    const F=(typeof FT!=='undefined' ? FT : 26), mm=v=>v/304.8, OPP={ T:'B', B:'T', L:'R', R:'L' }; let n=0;
    layer.find('.room').forEach(r=>{
      const fx=r.getAttr('fixtures'); if(!WASH.test(String(r.getAttr('rtype')||'')) || (Array.isArray(fx) && fx.some(f=>f.kind==='wc' && !f.assumed))) return;
      const W=r.width()/F, H=r.height()/F; if(Math.min(W, H)<2.6) { r.setAttr('fixtures', null); return; }
      const len=s=>(s==='T'||s==='B') ? W : H, doors=(r.openings||[]).filter(o=>o.getAttr('openType')==='door'), door=doors[0] || null, ds=door ? door.getAttr('side') : null;
      const walls=['T','B','L','R'].filter(s=>!doors.some(o=>o.getAttr('side')===s));
      const wet=(ds && walls.includes(OPP[ds]) && len(OPP[ds])>=3) ? OPP[ds] : (walls.slice().sort((a,b)=>len(b)-len(a))[0] || OPP[ds||'T']);
      const L=len(wet), D=(wet==='T'||wet==='B') ? H : W;                               // along the wet wall, and into the room
      // the door's place along the wet wall's axis (ft from its start), to put the shower at the far end
      const dAt=door ? (()=>{ const off=(door.getAttr('off')||0)/F, s=door.getAttr('side'); const sameAxis=(s==='T'||s==='B')===(wet==='T'||wet==='B'); return sameAxis ? off : (s==='T'||s==='L' ? 0 : L); })() : 0;
      const far=dAt<L/2 ? 'end' : 'start', SH=mm(900), WCW=mm(400), WCD=mm(650), GAP=mm(150);
      const powder=/pow|powder/i.test(String(r.getAttr('roomLabel')||'')) || W*H<22;
      const shower=!powder && L>=SH+GAP+WCW+mm(100) && D>=SH+mm(600);
      // a box on the wet wall from a along it, w along, d into the room: in ft from the room's corner
      const onWall=(a, w, d)=>wet==='T' ? { x:a, y:0, w, h:d } : wet==='B' ? { x:a, y:H-d, w, h:d } : wet==='L' ? { x:0, y:a, w:d, h:w } : { x:W-d, y:a, w:d, h:w };
      const out=[{ kind:'wet', wall:wet, assumed:true }];
      let wcAt;
      if(shower){ const a=far==='end' ? L-SH : 0; out.push(Object.assign({ kind:'shower', wall:wet, assumed:true }, onWall(a, SH, SH)));
        wcAt=far==='end' ? a-GAP-WCW : a+SH+GAP; }
      else wcAt=far==='end' ? Math.max(0, L-WCW-GAP) : Math.min(L-WCW, GAP);
      if(wcAt<0 || wcAt+WCW>L || D<WCD+mm(450)) return;                                // no room in front of a WC: leave it to the plan lab
      out.push(Object.assign({ kind:'wc', wall:wet, assumed:true }, onWall(wcAt, WCW, WCD)));
      r.setAttr('fixtures', out); n++;
    });
    if(n && window.HL_DRAW_FIXTURES) try{ HL_DRAW_FIXTURES(); }catch(e){}
    return n;
  };
  window.HL_DRAW_FIXTURES = function(){
    if(typeof layer==='undefined' || typeof Konva==='undefined') return 0;
    layer.find('.fixture').forEach(n=>n.destroy());
    const F=(typeof FT!=='undefined' ? FT : 26); let n=0;
    layer.find('.room').forEach(r=>(r.getAttr('fixtures')||[]).forEach(f=>{ if(f.kind!=='wc' && f.kind!=='shower') return;
      const x=r.x()+f.x*F, y=r.y()+f.y*F, w=f.w*F, h=f.h*F, g=new Konva.Group({ name:'fixture', listening:false });
      if(f.kind==='shower'){ g.add(new Konva.Rect({ x, y, width:w, height:h, fill:'rgba(55,119,182,0.08)', stroke:'#3777B6', strokeWidth:1, dash:[4,3] }));
        g.add(new Konva.Text({ x, y:y+h/2-6, width:w, align:'center', text:'Shower', fontSize:Math.min(11, Math.max(8, w/6)), fill:'#3777B6' })); }
      else { const vert=f.wall==='L' || f.wall==='R';
        g.add(new Konva.Rect({ x, y, width:w, height:h, fill:'rgba(255,255,255,0.7)', stroke:'#8a8f96', strokeWidth:1, cornerRadius:3 }));
        g.add(new Konva.Ellipse({ x:x+w/2, y:y+h/2, radiusX:w*(vert ? 0.32 : 0.3), radiusY:h*(vert ? 0.3 : 0.32), stroke:'#8a8f96', strokeWidth:1 }));
        g.add(new Konva.Text({ x, y:y+h/2-5, width:w, align:'center', text:f.inset ? 'WC (in wall)' : 'WC', fontSize:Math.min(10, Math.max(7, Math.min(w, h)/4)), fill:'#646363' })); }
      layer.add(g); n++; }));
    layer.find('.fixture').forEach(g=>{ g.moveToBottom(); });
    layer.find('.room').forEach(r=>r.moveToBottom());
    layer.batchDraw(); return n;
  };
  window.HL_WASHROOM_3D = function(scene, ox, oz){
    if(typeof layer==='undefined' || !window.THREE || !scene) return 0;
    const F=(typeof FT!=='undefined' ? FT : 26), wt=(typeof WALL_T==='number' ? WALL_T : 0.42)/2, mm=v=>v/304.8; let n=0;
    const white=new THREE.MeshStandardMaterial({ color:0xf7f7f4, roughness:0.2, metalness:0 }), ledge=new THREE.MeshStandardMaterial({ color:0xe9e6df, roughness:0.6 });
    const tray=new THREE.MeshStandardMaterial({ color:0xdfe3e8, roughness:0.4 }), glass=new THREE.MeshStandardMaterial({ color:0x9fc4dd, transparent:true, opacity:0.22, roughness:0.05 });
    const box=(w, h, d, x, y, z, m)=>{ const o=new THREE.Mesh(new THREE.BoxGeometry(Math.max(0.01, w), Math.max(0.01, h), Math.max(0.01, d)), m); o.position.set(x, y, z); o.castShadow=o.receiveShadow=true; scene.add(o); return o; };
    layer.find('.room').forEach(r=>{ const rx=r.x()/F, ry=r.y()/F, RW=r.width()/F, RH=r.height()/F;
      (r.getAttr('fixtures')||[]).forEach(f=>{ if(f.kind!=='wc' && f.kind!=='shower') return;
        // inside the wall faces
        const x0=Math.max(wt, f.x), z0=Math.max(wt, f.y), x1=Math.min(RW-wt, f.x+f.w), z1=Math.min(RH-wt, f.y+f.h); if(x1-x0<0.3 || z1-z0<0.3) return;
        const cx=ox(rx+(x0+x1)/2), cz=oz(ry+(z0+z1)/2);
        if(f.kind==='shower'){ box(x1-x0, mm(40), z1-z0, cx, mm(20), cz, tray);
          // the glass screen on the side most open to the room (the one farthest from a wall)
          const gap={ T:z0-wt, B:RH-wt-z1, L:x0-wt, R:RW-wt-x1 }, s=Object.keys(gap).sort((a,b)=>gap[b]-gap[a])[0], H=mm(1900);
          if(s==='T'||s==='B') box(x1-x0, H, mm(8), cx, mm(40)+H/2, oz(ry+(s==='T' ? z0 : z1)), glass); else box(mm(8), H, z1-z0, ox(rx+(s==='L' ? x0 : x1)), mm(40)+H/2, cz, glass);
          n++; return; }
        // the WC: its back on the wall it stands against, the seat toward the room
        const s=f.wall || (()=>{ const d={ L:x0, R:RW-x1, T:z0, B:RH-z1 }; return Object.keys(d).sort((a,b)=>d[a]-d[b])[0]; })(), along=s==='T'||s==='B';
        const W=Math.min(mm(400), along ? x1-x0 : z1-z0), D=Math.min(mm(700), along ? z1-z0 : x1-x0), back=f.inset ? mm(200) : mm(180);
        const dir={ T:[0,1], B:[0,-1], L:[1,0], R:[-1,0] }[s], wx=s==='L' ? ox(rx+wt) : s==='R' ? ox(rx+RW-wt) : cx, wz=s==='T' ? oz(ry+wt) : s==='B' ? oz(ry+RH-wt) : cz;
        const at=k=>[wx+dir[0]*k, wz+dir[1]*k], sz=(a, b)=>along ? [a, b] : [b, a];
        if(f.inset){ const [lx, lz]=at(back/2), [lw, ld]=sz(Math.max(W+mm(200), along ? x1-x0 : z1-z0), back); box(lw, mm(1000), ld, lx, mm(500), lz, ledge); }   // the boxed-in cistern, a ledge
        else { const [tx, tz]=at(back/2), [tw, td]=sz(mm(420), back); box(tw, mm(380), td, tx, mm(400)+mm(190), tz, white); }                        // the cistern tank
        const [bx, bz]=at(back+(D-back)/2), [bw, bd]=sz(W*0.8, D-back); box(bw, mm(380), bd, bx, mm(190), bz, white);                                // the bowl
        const seat=new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.5, mm(30), 32), white); seat.scale.set(along ? W : D-back, 1, along ? D-back : W); seat.position.set(bx, mm(395), bz); seat.castShadow=true; scene.add(seat);
        n++; }); });
    return n;
  };
})();
