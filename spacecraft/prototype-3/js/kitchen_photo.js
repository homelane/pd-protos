/* ===================== js/kitchen_photo.js: a kitchen in the colours of a photo =====================
   PD, 12 Dec 2026: "if somebody shares an image of a kitchen, our system should be able to pick the closest laminate,
   acrylic, membrane, or certain kinds of finishes and apply them to the finish and colour style of the kitchen (not change
   anything else based on it)".
   Claude looks, the code picks. Claude reads the photo (js/claude_client.js) and says what it sees of each part: the base
   units, the wall units, the tall units and the counter, each its colour as it would be in daylight, its material
   (laminate, acrylic, membrane, PU, veneer), its sheen and whether it shows a wood grain. It never names a catalogue code.
   The code then finds, for each part, the shutter finish the catalogue sells nearest to it (SKU Creator's finish library:
   the shades it gives a colour for, by how different the colours look (CIE Lab), then the material, sheen and grain), and
   the counter among the canvas's granite and quartz counters (never black: PD, 11 Dec 2026). A person sees the photo's
   colours beside the matches, may take a close second instead, and applies: the fronts and the counter change, priced as
   any finish is (js/kitchen_build.js shades); the units, glass, chimney, sink and backsplash stay as they are. Ctrl+Z undoes it.
   White is never matched (PD, 15 Oct 2026: no white on a design): a white front takes the nearest shade that isn't.
   Where: a kitchen or one of its units selected (the panel's Match a kitchen photo), the 3D view's Style menu, or
   SCKitchenPhoto.open(). Not in the deployed build (a trial) or headless.
   SCKitchenPhoto.open()            the photo panel
   SCKitchenPhoto.match(seen)       { base, wall, tall, counter } from what Claude saw: each { key, name, alts:[...] }
   SCKitchenPhoto.candidates()      the shutter finishes a photo can match, with their Lab colour */
(function(){
  if(!window.HL_MODE) return;
  const esc=s=>String(s==null?'':s).replace(/[&<>"']/g, c=>({ '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;' })[c]);
  const FN=()=>typeof FINISHES!=='undefined' ? FINISHES : {};

  /* ---------------- colour ---------------- */
  const hexRgb=h=>{ const m=/^#?([0-9a-f]{6})$/i.exec(String(h||'').trim()); if(!m) return null; const n=parseInt(m[1], 16); return [n>>16, (n>>8)&255, n&255]; };
  function lab(hex){ const c=hexRgb(hex); if(!c) return null;
    const [r, g, b]=c.map(v=>{ v/=255; return v<=0.04045 ? v/12.92 : Math.pow((v+0.055)/1.055, 2.4); });
    const X=(r*0.4124+g*0.3576+b*0.1805)/0.95047, Y=r*0.2126+g*0.7152+b*0.0722, Z=(r*0.0193+g*0.1192+b*0.9505)/1.08883;
    const f=t=>t>0.008856 ? Math.cbrt(t) : 7.787*t+16/116, fx=f(X), fy=f(Y), fz=f(Z);
    return [116*fy-16, 500*(fx-fy), 200*(fy-fz)]; }
  // how different two colours look: CIEDE2000 (the plain Lab distance took a charcoal for a purple: 12 Dec 2026)
  function dE(l1, l2){ const [L1, a1, b1]=l1, [L2, a2, b2]=l2, rad=Math.PI/180, deg=180/Math.PI;
    const C1=Math.hypot(a1, b1), C2=Math.hypot(a2, b2), Cm=(C1+C2)/2, G=0.5*(1-Math.sqrt(Math.pow(Cm, 7)/(Math.pow(Cm, 7)+Math.pow(25, 7))));
    const a1p=a1*(1+G), a2p=a2*(1+G), C1p=Math.hypot(a1p, b1), C2p=Math.hypot(a2p, b2);
    const h=(b, a)=>{ if(!a && !b) return 0; const v=Math.atan2(b, a)*deg; return v<0 ? v+360 : v; }, h1p=h(b1, a1p), h2p=h(b2, a2p);
    const dLp=L2-L1, dCp=C2p-C1p; let dhp=0; if(C1p*C2p){ dhp=h2p-h1p; if(dhp>180) dhp-=360; else if(dhp<-180) dhp+=360; }
    const dHp=2*Math.sqrt(C1p*C2p)*Math.sin(dhp*rad/2), Lm=(L1+L2)/2, Cmp=(C1p+C2p)/2;
    let hm=h1p+h2p; if(C1p*C2p){ hm=Math.abs(h1p-h2p)>180 ? (h1p+h2p<360 ? (h1p+h2p+360)/2 : (h1p+h2p-360)/2) : (h1p+h2p)/2; }
    const T=1-0.17*Math.cos((hm-30)*rad)+0.24*Math.cos(2*hm*rad)+0.32*Math.cos((3*hm+6)*rad)-0.2*Math.cos((4*hm-63)*rad);
    const SL=1+0.015*Math.pow(Lm-50, 2)/Math.sqrt(20+Math.pow(Lm-50, 2)), SC=1+0.045*Cmp, SH=1+0.015*Cmp*T;
    const RT=-2*Math.sqrt(Math.pow(Cmp, 7)/(Math.pow(Cmp, 7)+Math.pow(25, 7)))*Math.sin(60*Math.exp(-Math.pow((hm-275)/25, 2))*rad);
    return Math.sqrt(Math.pow(dLp/SL, 2)+Math.pow(dCp/SC, 2)+Math.pow(dHp/SH, 2)+RT*(dCp/SC)*(dHp/SH)); }
  const chroma=L=>Math.hypot(L[1], L[2]);
  const whiteish=L=>L[0]>90 && chroma(L)<8;          // a white or a whitewash (kitchen_styles.js isWhite reads styles, not shades)
  const blackish=L=>L[0]<22;

  /* ---------------- what a photo can match ---------------- */
  // the materials a person names, and the library's finishes in each (a high gloss is a laminate or an acrylic; a thermo
  // laminate is a laminate pressed on)
  const FAMILY={ laminate:['laminate', 'thermo-laminate', 'high-gloss'], acrylic:['acrylic', 'high-gloss'], membrane:['membrane'], pu:['pu'], veneer:['veneer'] };
  const MAT_NAME={ laminate:'Laminate', 'thermo-laminate':'Thermo laminate', 'high-gloss':'High gloss laminate', acrylic:'Acrylic', membrane:'Membrane', pu:'PU', veneer:'Veneer' };
  let CAND=null, CAND_FOR=null;
  function candidates(){
    const lib=(window.HL_CATALOGUE && HL_CATALOGUE.finish_library) || [];
    if(CAND && CAND_FOR===lib) return CAND;
    const F=FN(), out=[], unknown=[]; let noColour=0;
    lib.forEach(e=>{ if(!(e.use||[]).includes('shutter') || !MAT_NAME[e.finish]) return; if(window.SCShadeColours && SCShadeColours.offered && !SCShadeColours.offered(e)) return; /* only the shades offered (the 50 most used, PD 13 Dec 2026) */ const k='fl:'+e.code, f=F[k]; if(!f || f.closed || f.glass || f.mirror || f.metal) return;
      if(!e.hex){ noColour++; unknown.push({ name:f.n || e.name, mat:e.finish }); return; }   // a shade whose colour the catalogue doesn't give (drawn a placeholder grey): never matched by colour
      const L=lab(e.hex); if(!L || whiteish(L) || /\bwhite\b|whitewash/i.test(f.n || e.name || '')) return;
      out.push({ key:k, name:f.n || e.name, hex:e.hex, L, mat:e.finish, gloss:!!f.gloss || /gloss/i.test(e.surface||''), wood:!!f.wood || /wood/i.test(e.family||''), tex:f.tex || null, surface:e.surface || null }); });
    CAND=out; CAND.noColour=noColour; CAND.unknown=unknown; CAND_FOR=lib; return CAND; }
  // the counters a photo can match: the canvas's granite and quartz (js/kitchen_styles.js) and the five looks' (js/kitchen_build.js), never black
  function counters(){ const F=FN(), keys=['stone:granite', 'stone:quartz'];
    if(window.SCKitchenBuild && SCKitchenBuild.counter) ['japandi-in', 'classic-in', 'modern-in', 'minimal-in', 'simple-in'].forEach(id=>{ const k=SCKitchenBuild.counter(id); if(k) keys.push(k); });
    const seen=new Set(); return keys.filter(k=>F[k] && !seen.has(k) && seen.add(k)).map(k=>({ key:k, name:F[k].n, hex:F[k].col, L:lab(F[k].col), stone:F[k].stone })).filter(c=>c.L && !blackish(c.L)); }

  /* ---------------- the nearest ---------------- */
  // how far a finish is from what was seen: the colour difference, then the material (another family +5), the sheen (gloss
  // against matt +4, satin either way +1.5) and the grain (a wood against a solid +20, so a solid is never matched to a wood)
  function score(c, s, L){ let d=dE(c.L, L);
    const fam=FAMILY[s.material]; if(fam && !fam.includes(c.mat)) d+=5;
    if(s.sheen==='gloss' && !c.gloss) d+=4; else if(s.sheen==='matt' && c.gloss) d+=4; else if(s.sheen==='satin') d+=c.gloss ? 1.5 : 0;
    if(!!s.wood_grain!==!!c.wood) d+=20;
    return d; }
  const FAR=12;                                                  // CIEDE2000: past this the nearest is another colour
  const HUES=['green', 'lime', 'olive', 'sage', 'mint', 'teal', 'turquoise', 'blue', 'navy', 'grey', 'gray', 'charcoal', 'black', 'red', 'maroon', 'wine', 'pink', 'rose', 'orange', 'rust', 'terracotta', 'yellow', 'mustard', 'beige', 'cream', 'ivory', 'brown', 'walnut', 'oak', 'teak', 'purple', 'lilac', 'mauve'];
  function nearest(s){ if(!s || !s.hex) return null; let L=lab(s.hex); if(!L) return null; const white=whiteish(L);
    const C=candidates().map(c=>({ c, d:score(c, s, L) })).sort((a, b)=>a.d-b.d);
    if(!C.length) return null; const pick=x=>({ key:x.c.key, name:x.c.name, hex:x.c.hex, mat:MAT_NAME[x.c.mat], gloss:x.c.gloss, wood:x.c.wood, tex:x.c.tex, off:Math.round(dE(x.c.L, L)) });
    const seen=new Set(), uniq=C.filter(x=>{ const n=String(x.c.name).toLowerCase(); if(seen.has(n)) return false; seen.add(n); return true; });   // one shade sold under two codes: once
    // far off: none of the shades with a known colour is close (a lime green gloss came out a beige, 12 Dec 2026); the shades
    // named like what was seen whose colour the catalogue doesn't give are said, never applied (they draw a placeholder grey)
    const r=Object.assign(pick(uniq[0]), { seen:s, white, alts:uniq.slice(1, 4).map(pick) }); r.far=r.off>FAR;
    if(r.far){ const words=String(s.words||'').toLowerCase().match(/[a-z]+/g)||[], hue=words.filter(w=>HUES.includes(w)), fam=FAMILY[s.material];
      const seenN=new Set(); r.named=(candidates().unknown||[]).filter(u=>hue.some(h=>new RegExp('\\b'+h+'\\b', 'i').test(u.name))).sort((a, b)=>(fam && fam.includes(b.mat) ? 1 : 0)-(fam && fam.includes(a.mat) ? 1 : 0))
        .filter(u=>!seenN.has(u.name) && seenN.add(u.name)).slice(0, 5).map(u=>/\)$/.test(u.name) ? u.name : `${u.name} (${MAT_NAME[u.mat]})`); }
    return r; }
  function nearestStone(s){ if(!s || !s.hex) return null; const L=lab(s.hex); if(!L) return null; const kind=s.kind==='granite' ? 'granite' : 'quartz';   // a marble or a solid surface: a quartz is the nearest sold as a counter
    const seen=new Set(), C=counters().map(c=>({ c, d:dE(c.L, L)+(c.stone===kind ? 0 : 8) })).sort((a, b)=>a.d-b.d).filter(x=>{ const n=String(x.c.name).toLowerCase(); if(seen.has(n)) return false; seen.add(n); return true; }); if(!C.length) return null;
    const pick=x=>({ key:x.c.key, name:x.c.name, hex:x.c.hex, stone:x.c.stone, off:Math.round(dE(x.c.L, L)) });
    return Object.assign(pick(C[0]), { seen:s, black:blackish(L), alts:C.slice(1, 4).map(pick) }); }
  const shown=p=>p && p.shown!==false ? p : null;
  function match(seen){ seen=seen||{}; return { base:nearest(shown(seen.base)), wall:nearest(shown(seen.wall)), tall:nearest(shown(seen.tall)), counter:nearestStone(shown(seen.counter)) }; }

  /* ---------------- Claude reads the photo ---------------- */
  const PART={ type:'object', additionalProperties:false, required:['shown', 'hex', 'material', 'sheen', 'wood_grain', 'words', 'sure'],
    properties:{ shown:{ type:'boolean', description:'false if the photo does not show this part (then the rest is ignored)' }, hex:{ type:'string', description:'the fronts\' main colour as #rrggbb, as it would look in neutral daylight' },
      material:{ type:'string', enum:['laminate', 'acrylic', 'membrane', 'pu', 'veneer', 'glass', 'unsure'] },
      sheen:{ type:'string', enum:['matt', 'satin', 'gloss'] }, wood_grain:{ type:'boolean' },
      words:{ type:'string', description:'a few plain words, e.g. "sage green, matt"' }, sure:{ type:'string', enum:['low', 'medium', 'high'] } } };
  const SCHEMA={ type:'object', additionalProperties:false, required:['kitchen', 'base', 'wall', 'tall', 'counter', 'note'],
    properties:{ kitchen:{ type:'boolean', description:'the photo shows a kitchen with fitted units' }, base:PART, wall:PART, tall:PART,
      counter:{ type:'object', additionalProperties:false, required:['shown', 'kind', 'hex', 'words'], properties:{ shown:{ type:'boolean' }, kind:{ type:'string', enum:['granite', 'quartz', 'marble', 'solid', 'wood', 'other'] }, hex:{ type:'string' }, words:{ type:'string' } } },
      note:{ type:'string', description:'one short line: anything that made the colours hard to read (warm light, shadow, a filter)' } } };
  const SYSTEM='You look at photos of kitchens for HomeLane, an Indian home-interiors company, and describe the finishes of the fitted units. You are careful and literal: you describe only what the photo shows.';
  const ASK='Describe the kitchen\'s finishes in this photo, part by part.\n'
    +'- base: the units under the counter; wall: the units hung above the counter, with any lofts; tall: floor-to-high units (a pantry, an oven tower). Set shown false for a part the photo does not show. Where one part has two colours, give the one most of its fronts have.\n'
    +'- hex: the fronts\' own colour as it would look in neutral daylight. Correct for warm or cool lighting, shadows and highlights; ignore handles, glass and things on the shelves.\n'
    +'- material: laminate (a flat sheet, usually matt or suede, crisp edges), acrylic (a deep, mirror-like high gloss), membrane (a PVC wrap moulded over the front, soft edges, often with routed patterns), pu (painted lacquer, very smooth, matt or gloss), veneer (real wood), glass, or unsure.\n'
    +'- sheen: matt, satin or gloss. wood_grain: whether the front shows a wood grain.\n'
    +'- counter: its kind (granite, quartz, marble, solid surface, wood, other) and its colour as hex; shown false if none shows.\n'
    +'- kitchen: false if this is not a photo of a kitchen with fitted units.';
  async function read(img){
    const c=document.createElement('canvas'), k=Math.min(1, 1280/Math.max(img.width, img.height)); c.width=Math.round(img.width*k); c.height=Math.round(img.height*k);
    c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
    const res=await SCClaude.json({ system:SYSTEM, schema:SCHEMA, effort:'low', maxTokens:3000,
      messages:[{ role:'user', content:[ { type:'image', source:{ type:'base64', media_type:'image/jpeg', data:c.toDataURL('image/jpeg', 0.88).split(',')[1] } }, { type:'text', text:ASK } ] }] });
    return res.data||{}; }

  /* ---------------- the panel ---------------- */
  const CSS=`.kph{ position:fixed; inset:0; z-index:9000; background:rgba(20,24,33,.38); display:flex; align-items:center; justify-content:center; font:13px Lato,Arial,sans-serif; color:#1f2430; }
  .kph-c{ width:min(760px,94vw); max-height:90vh; overflow:auto; background:#fff; border-radius:14px; box-shadow:0 20px 60px rgba(0,0,0,.25); padding:18px 20px; }
  .kph-h{ display:flex; align-items:center; justify-content:space-between; } .kph-h b{ font-size:16px; color:#284180; } .kph-x{ border:none; background:none; font-size:20px; cursor:pointer; color:#646363; }
  .kph-s{ color:#646363; font-size:12px; margin:4px 0 12px; line-height:1.45; }
  .kph-drop{ border:2px dashed #cfd6e4; border-radius:12px; padding:26px; text-align:center; color:#646363; cursor:pointer; } .kph-drop.on{ border-color:#284180; background:#f4f7fd; }
  .kph-g{ display:grid; grid-template-columns:200px 1fr; gap:16px; align-items:start; } .kph-g img{ width:200px; border-radius:10px; display:block; }
  .kph-r{ display:grid; grid-template-columns:74px 34px 1fr; gap:8px; align-items:center; padding:8px 0; border-bottom:1px solid #eef0f4; }
  .kph-r:last-child{ border-bottom:none; } .kph-r>span:first-child{ font-weight:700; color:#284180; }
  .kph-sw{ width:30px; height:30px; border-radius:7px; border:1px solid rgba(0,0,0,.12); background-size:cover; }
  .kph-m{ display:flex; flex-wrap:wrap; gap:6px; align-items:center; } .kph-m small{ color:#646363; width:100%; }
  .kph-o{ display:flex; align-items:center; gap:6px; border:1px solid #e3e6ec; border-radius:9px; padding:4px 8px 4px 4px; background:#fff; cursor:pointer; font:600 12px Lato,Arial; }
  .kph-o.on{ border-color:#284180; box-shadow:0 0 0 2px rgba(40,65,128,.15); } .kph-o i{ width:20px; height:20px; border-radius:5px; border:1px solid rgba(0,0,0,.12); background-size:cover; display:inline-block; }
  .kph-b{ display:flex; gap:8px; justify-content:flex-end; margin-top:14px; } .kph-b button{ border-radius:9px; padding:9px 16px; font:700 13px Lato,Arial; cursor:pointer; }
  .kph-go{ border:none; background:#284180; color:#fff; } .kph-go:disabled{ opacity:.5; cursor:default; } .kph-no{ border:1px solid #e3e6ec; background:#fff; color:#33363d; }
  .kph-w{ color:#8a5a00; font-size:12px; margin-top:8px; line-height:1.45; } .kph-e{ color:#b3261e; font-size:12.5px; margin-top:8px; }`;
  const swatch=o=>o.tex ? `background-image:url('${esc(o.tex)}')` : `background:${esc(o.hex)}`;
  let P=null;
  function close(){ if(P && P.el) P.el.remove(); P=null; document.removeEventListener('paste', onPaste, true); }
  function onPaste(e){ const it=[...((e.clipboardData||{}).items||[])].find(i=>/^image\//.test(i.type)); if(!it || !P) return; e.preventDefault(); e.stopPropagation(); load(it.getAsFile()); }
  function open(){
    if(window.SC_DEPLOY || window.SC_HEADLESS) return;
    const K=typeof layer!=='undefined' && layer.find('.room').some(r=>/kitchen/.test(r.getAttr('rtype')||''));
    if(!K){ if(window.SCHomes && SCHomes.toast) SCHomes.toast('This design has no kitchen to colour.', 3000); return; }
    if(window.SCLock && SCLock.locked()){ if(window.SCHomes && SCHomes.toast) SCHomes.toast('The quotation is locked: unlock it to change the kitchen\'s colours.', 4000); return; }
    close(); if(!document.getElementById('kph-css')){ const st=document.createElement('style'); st.id='kph-css'; st.textContent=CSS+(window.SCClaude ? SCClaude.KEY_CSS : ''); document.head.appendChild(st); }
    const el=document.createElement('div'); el.className='kph'; document.body.appendChild(el); P={ el, img:null, seen:null, m:null, pick:{} };
    el.addEventListener('pointerdown', e=>{ if(e.target===el) close(); }); ['keydown', 'wheel'].forEach(t=>el.addEventListener(t, e=>{ if(e.key==='Escape') close(); e.stopPropagation(); }));
    document.addEventListener('paste', onPaste, true); draw(); }
  function draw(msg, err){ if(!P) return; const el=P.el;
    const head=`<div class="kph-h"><b>The kitchen in a photo's colours</b><button class="kph-x" title="Close">×</button></div>
      <div class="kph-s">Share a photo of a kitchen. Its fronts and counter are matched to the nearest laminate, acrylic, membrane or PU shades and stones we sell, and only those change: the units, glass, chimney, sink and backsplash stay as designed.</div>`;
    if(window.SCClaude && !SCClaude.hasKey()){ el.innerHTML=`<div class="kph-c">${head}${SCClaude.keyFormHTML('kph-key')}</div>`; wire(); SCClaude.wireKeyForm(el.querySelector('#kph-key'), ok=>{ if(ok) draw(); }); return; }
    if(!P.img){ el.innerHTML=`<div class="kph-c">${head}<label class="kph-drop">Drop a photo here, paste one (Ctrl+V), or click to choose<input type="file" accept="image/*" hidden></label>${err ? `<div class="kph-e">${esc(err)}</div>` : ''}</div>`;
      wire(); const d=el.querySelector('.kph-drop'), inp=d.querySelector('input'); inp.onchange=()=>inp.files[0] && load(inp.files[0]);
      d.addEventListener('dragover', e=>{ e.preventDefault(); d.classList.add('on'); }); d.addEventListener('dragleave', ()=>d.classList.remove('on'));
      d.addEventListener('drop', e=>{ e.preventDefault(); d.classList.remove('on'); const f=[...e.dataTransfer.files].find(f=>/^image\//.test(f.type)); if(f) load(f); }); return; }
    const m=P.m, rows=m ? [['base', 'Base units'], ['wall', 'Wall units'], ['tall', 'Tall units'], ['counter', 'Counter']].map(([k, name])=>{ const r=m[k];
        if(!r) return `<div class="kph-r"><span>${name}</span><span></span><span class="kph-m"><small>${k==='tall' ? 'Not in the photo: the tall units take the base units\' shade' : k==='counter' ? 'Not in the photo: the counter stays as it is' : 'Not in the photo: these stay as they are'}</small></span></div>`;
        const s=r.seen, cur=P.pick[k]||(r.far ? 'keep' : r.key), opts=[r].concat(r.alts||[]);
        const note=k==='counter' ? `Seen: ${esc(s.words||s.kind)}${r.black ? ' (we don\'t make a counter black by default: the nearest that isn\'t)' : ''}` : `Seen: ${esc(s.words||'')}${s.material && s.material!=='unsure' ? `, ${esc(s.material)}` : ''}${s.sure==='low' ? ' (hard to read)' : ''}${r.white ? ' (white: matched to the nearest shade that isn\'t, as no design is white)' : ''}${r.far ? `. <b style="color:#b3261e">No close shade:</b> none of the shades with a known colour is near it${r.named && r.named.length ? `; the catalogue sells ${esc(r.named.join(', '))}, but has no colour for ${r.named.length>1 ? 'them' : 'it'} yet, so ${r.named.length>1 ? 'they' : 'it'} can't be matched or drawn` : ''}` : ''}`;
        return `<div class="kph-r"><span>${name}</span><span class="kph-sw" style="background:${esc(s.hex)}" title="The photo's colour, as Claude read it"></span><span class="kph-m">${opts.map((o, i)=>`<button class="kph-o${o.key===cur ? ' on' : ''}" data-k="${k}" data-v="${esc(o.key)}" title="${i ? 'A close second' : 'The nearest'}${o.mat ? ': '+esc(o.mat)+(o.gloss ? ', gloss' : '') : ''}"><i style="${swatch(o)}"></i>${esc(o.name)}</button>`).join('')}<button class="kph-o${cur==='keep' ? ' on' : ''}" data-k="${k}" data-v="keep" title="Leave these as they are">Keep as it is</button><small>${note}</small></span></div>`; }).join('') : '';
    const C=candidates();
    el.innerHTML=`<div class="kph-c">${head}<div class="kph-g"><div><img src="${P.url}" alt=""></div><div>${msg ? `<div class="kph-s">${esc(msg)}</div>` : ''}${err ? `<div class="kph-e">${esc(err)}</div>` : ''}${rows}
      ${m ? `<div class="kph-w">Matched among the ${C.length} shutter shades whose colour the catalogue gives${C.noColour ? ` (${C.noColour} more have no colour yet, so they can't be matched)` : ''}. A photo's light changes how a colour reads: check the match before applying.${P.seen && P.seen.note ? ' '+esc(P.seen.note) : ''}</div>` : ''}</div></div>
      <div class="kph-b"><button class="kph-no">${m ? 'Another photo' : 'Cancel'}</button>${m ? '<button class="kph-go">Apply to the kitchen</button>' : ''}</div></div>`;
    wire();
    el.querySelectorAll('.kph-o').forEach(b=>b.onclick=()=>{ P.pick[b.dataset.k]=b.dataset.v; draw(); });
    const no=el.querySelector('.kph-no'); if(no) no.onclick=()=>{ if(P.m){ P.img=null; P.m=null; P.seen=null; P.pick={}; draw(); } else close(); };
    const go=el.querySelector('.kph-go'); if(go) go.onclick=applyIt; }
  function wire(){ const x=P && P.el.querySelector('.kph-x'); if(x) x.onclick=close; }
  function load(file){ if(!P || !file) return; const url=URL.createObjectURL(file), img=new Image();
    img.onload=async()=>{ if(!P) return; P.img=img; P.url=url; P.m=null; P.pick={}; draw('Reading the photo…');
      try{ const seen=await read(img); if(!P) return; P.seen=seen;
        if(!seen.kitchen){ draw(null, 'This doesn\'t look like a kitchen with fitted units. Try another photo.'); return; }
        P.m=match(seen); if(!P.m.base && !P.m.wall && !P.m.tall && !P.m.counter){ draw(null, 'No fronts or counter could be read in this photo.'); return; } draw(); }
      catch(e){ console.warn('[kitchen photo]', e); if(P) draw(null, (window.SCClaude && SCClaude.explain ? SCClaude.explain(e) : String(e.message||e))); } };
    img.onerror=()=>{ draw(null, 'That file could not be opened as an image.'); }; img.src=url; }
  function applyIt(){ if(!P || !P.m || !window.SCKitchenBuild || !SCKitchenBuild.shades) return; const m=P.m, k=x=>{ const v=P.pick[x] || (m[x] && !m[x].far ? m[x].key : 'keep'); return v==='keep' ? null : v; };
    const r=SCKitchenBuild.shades({ name:'From a photo', base:k('base'), wall:k('wall'), tall:m.tall ? k('tall') : k('base'), counter:k('counter') }); close();
    if(!r || !window.SCHomes || !SCHomes.toast) return; const F=FN(), n=x=>x && F[x] ? F[x].n : null, ch=r.change||0;
    const parts=[['base', 'base'], ['wall', 'wall'], ['tall', 'tall']].map(([x, w])=>n(r.shades[x]) ? `${w} units ${esc(n(r.shades[x]))}` : null).filter(Boolean);
    SCHomes.toast(`The kitchen in the photo's colours: ${parts.join(', ')}${r.counter ? `, the counter ${esc(r.counter)}` : ''}. ${r.fronts} fronts changed${ch ? `, ${ch>0 ? '+' : '−'}₹${Math.abs(ch).toLocaleString('en-IN')} on the kitchen` : ', the price the same'}. Ctrl+Z undoes it.`, 7000); }

  /* ---------------- where it opens ---------------- */
  // the panel of a kitchen, or of a unit in one
  const _rp=window.renderProps;
  if(typeof _rp==='function' && !window.SC_DEPLOY && !window.SC_HEADLESS) window.renderProps=function(){ const r=_rp.apply(this, arguments);
    try{ const g=typeof selected!=='undefined' ? selected : null, el=document.getElementById('prop'); if(!g || !el || !g.getAttr) return r;
      const room=g.getAttr('rtype')==='kitchen' ? g : (g.getAttr('isModular') && typeof roomOf==='function' ? roomOf(g) : null); if(!room || !/kitchen/.test(room.getAttr('rtype')||'') || el.querySelector('.kph-open')) return r;
      const b=document.createElement('button'); b.className='btn kph-open'; b.type='button'; b.textContent='Match a kitchen photo'; b.title='The kitchen\'s fronts and counter in the nearest shades to a photo\'s'; b.style.cssText='width:100%;margin:8px 0 4px';
      b.onclick=()=>open(); const del=el.querySelector('.btn.danger'); if(del) el.insertBefore(b, del); else el.appendChild(b); }catch(e){ console.warn('[kitchen photo] panel', e); }
    return r; };
  window.SCKitchenPhoto={ open, match, candidates, counters, lab, dE, prompt:{ SYSTEM, ASK, SCHEMA } };
})();
