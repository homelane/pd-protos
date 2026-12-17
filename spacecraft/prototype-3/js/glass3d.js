/* ===================== js/glass3d.js: the glass library =====================
   PD, 11 Dec 2026: many more kinds of glass shutter, "tinted or fluted, in different shades, and plain". Glass wardrobes
   will show the clothes inside, so a wardrobe's door matters as much as a kitchen's wall unit. Every kind of shutter glass
   people buy here, each in a few shades, in the aluminium profiles that hold it:
     clear      plain float glass: clear (a little green at its edge) or extra clear (low iron)
     tinted     body tinted: grey, bronze, brown, smoke or black (what is behind it darker, in its colour)
     frosted    acid etched or satin: satin, warm frosted, grey satin or bronze satin (what is behind it a soft shape)
     fluted     rounded ribs, each a lens, 20 mm apart by default (8, 12, 20 or 25): clear, grey, bronze, smoke or frosted
     reeded     narrow half round reeds, 8 mm apart by default, in the same shades
     lacquered  back painted: opaque and glossy, in the catalogue's lacquered shades
   The frames are aluminium profiles, mitred at the corners: slim (a 20 mm face) or standard (45 mm), 20 mm deep, anodised
   black, champagne, silver, gold or bronze, brushed along their length. A tall door may have rails across it (rails: 1).
   Lit inside: a door's lit option makes satin and ribbed glass glow from the light behind it, brightest by the strip;
   interior() draws the strip and the lit back of the cabinet behind a door, so clear and tinted glass show lit shelves.

   How it is drawn (three.js r137, SpaceCraft's world units: feet, 304.8 mm to a unit):
   - Glass refracts (MeshPhysicalMaterial transmission): what is behind it is drawn into a picture once a frame and the
     glass shows that picture through its own colour, blurred by its roughness. So tinted glass darkens what is behind it,
     frosted glass blurs it (the rougher, the softer), and each rib of fluted glass bends it into its own strip, as the
     real glass does. Only solid things show through it: a transparent thing behind glass (another pane, a glass jar) is
     not drawn in that picture. SCGlass3D.set({ refract:false }) draws every pane see-through instead (cheaper: no second
     drawing of the scene), as SpaceCraft drew glass before.
   - Ribs are geometry near the camera (each rib a curved strip, its normals the rib's own, so they catch the light and
     bend what is behind them from any angle) and a normal map further away (beyond 1.2 ft for each mm of pitch), where
     geometry this fine would shimmer.
   - The catalogue: each shade says which of the catalogue's glass finishes it is (sold) or the nearest one it sells
     (near). The catalogue prices glass at one rate whatever its kind and the profile at one rate whatever its colour or
     face, so a glass unit's price is the unit's (js/style3d.js priceAt); nothing here is a price. The gaps are in
     docs/30_glass_library.md.

   SCGlass3D.kinds()                  [{ id, name, about, shades:[{ id, name, hex, sold, near }], pitch, rib }]
   SCGlass3D.frames() / .metals()     [{ id, name, ... }]
   SCGlass3D.material(kind, shade, o) the pane's material (o.lit, o.refract; o.w, ft, for a ribbed kind on a mesh whose
                                      UVs run 0 to 1 across, as a BoxGeometry's do; o.far for the normal mapped one)
   SCGlass3D.pane(w, h, o)            a pane w x h (ft) in its kind, centred, 5 mm thick, facing +z
   SCGlass3D.door(w, h, o)            a glass shutter w x h (ft): { kind, shade, pitch, rib, frame, metal, lit, rails, bars,
                                      handle:'none'|'bar', hinge:'left'|'right' }; a Group, its back face at z 0 and its
                                      front at z = 20 mm, centred on x and y; userData.glass says what it is
   SCGlass3D.place(par, box, ax, s, o) a door made to fill a front's box (THREE.Box3 in par's space) facing s along ax
                                      ('x' or 'z'), 1.5 mm in from each edge (o.gap, mm), as js/style3d.js's glassDoor does
   SCGlass3D.interior(w, h, d, o)     the lit inside of a cabinet behind a door: { led:'top'|'sides', temp:3000, back:hex,
                                      light:false|intensity }; centred on x and y, from z = -d (its back) to 0 (the door)
   SCGlass3D.metal(id)                the anodised aluminium material
   SCGlass3D.sold(kind, shade)        the catalogue's finish it is, { code, name, vendor, shade_no } or null
   SCGlass3D.fromFinish(code)         { kind, shade } for a catalogue glass finish code ('fl:' or not), or null
   SCGlass3D.describe(o)              'Bronze tinted glass in a slim champagne frame'
   SCGlass3D.set({ refract }) / .get() */
(function(){
  if(typeof THREE==='undefined') return;
  const MM=1/304.8, GLASS_T=5;                              // a millimetre in world units; the catalogue's glass is 5 mm
  const S={ refract:true };
  const lin=hex=>new THREE.Color(hex).convertSRGBToLinear();
  const lum=c=>0.2126*c.r+0.7152*c.g+0.0722*c.b;           // of a linear colour
  const MATS=new Map(), TEX=new Map();
  const mark=(m, name)=>{ m.name=name; m.userData.lin=true; m.userData.style=true; return m; };   // its colours are linear (js/light3d.js); a look's own, never repainted (js/style3d.js)

  /* ---------------- the catalogue's glass (SKU Creator V2's export of 23 Nov 2026; the loaded catalogue first) ---------------- */
  const SOLD={
    'cfs-glass-clear-glass':{ name:'Clear Glass', vendor:'Aristo', shade_no:'Clear Glass' },
    'cfs-glass-grey-tinted-glass':{ name:'Grey Tinted Glass', vendor:'Aristo', shade_no:'AR0005' },
    'cfs-glass-bronze-tinted-glass':{ name:'Bronze Tinted Glass', vendor:'Saint Gobain', shade_no:'10144' },
    'cfs-glass-brown-tinted-glass':{ name:'Brown Tinted Glass', vendor:'Aristo', shade_no:'AR0025' },
    'cfs-glass-frosted-glass':{ name:'Frosted Glass', vendor:null, shade_no:'10074' },
    'cfs-glass-normal-fluted-glass':{ name:'Normal Fluted Glass', vendor:'Saint Gobain', shade_no:'10141' },
    'cfs-glass-bronze-tinted-fluted-glass':{ name:'Bronze Tinted Fluted Glass', vendor:'Saint Gobain', shade_no:'10142' },
  };
  // a few of the catalogue's lacquered shades, for when it isn't loaded (its colours as it gives them)
  const LACQ={ 'cfs-lg-ral-1019':['Grey Beige', '#a18f79'], 'cfs-lg-ral-6003':['Olive Green', '#4e533b'], 'cfs-lg-ral-7031':['Grey', '#5d686c'],
    'cfs-lg-earthenware':['Earthenware', '#7d5b4e'], 'cfs-lg-austin-blue-2':['Austin Blue-2', '#1b2535'], 'cfs-lg-ral-9005':['Jet Black', '#0e0e10'] };
  const library=()=>{ try{ return (window.HL_CATALOGUE && HL_CATALOGUE.finish_library) || null; }catch(e){ return null; } };

  /* ---------------- the kinds and their shades ----------------
     filter: the colour light takes through 5 mm of it (sRGB; its brightness the share let through: clear about 88%,
     grey and bronze tints about half, smoke a quarter, black under a tenth, as the makers list them)
     rough: how much it blurs what is behind it; milk: the share it scatters back into the room (satin glass's sheen) */
  const RIB_PITCH=[8, 12, 20, 25];
  const KINDS={
    clear:{ name:'Clear', about:'Plain float glass: what is behind it seen as it is', def:'clear', shades:{
      clear:{ name:'Clear', filter:'#f1f6f3', sold:'cfs-glass-clear-glass' },
      'extra-clear':{ name:'Extra clear', note:'low iron, no green', filter:'#fbfcfc', near:'clear/clear' } } },
    tinted:{ name:'Tinted', about:'Body tinted: what is behind it darker, in the glass\'s colour; clearer when lit inside', def:'bronze', shades:{
      grey:{ name:'Grey', filter:'#aaaeae', sold:'cfs-glass-grey-tinted-glass' },
      bronze:{ name:'Bronze', filter:'#b39b84', sold:'cfs-glass-bronze-tinted-glass' },
      brown:{ name:'Brown', filter:'#9d8270', sold:'cfs-glass-brown-tinted-glass' },
      smoke:{ name:'Smoke', filter:'#7f8385', near:'tinted/grey' },
      black:{ name:'Black', filter:'#4b4d4f', near:'tinted/grey' } } },
    frosted:{ name:'Frosted', about:'Acid etched or satin: what is behind it a soft shape; the glass glows when lit inside', def:'warm', rough:0.36, milk:0.06, shades:{
      satin:{ name:'Satin', filter:'#e6eae7', sold:'cfs-glass-frosted-glass' },
      warm:{ name:'Warm frosted', filter:'#f1e3c9', near:'frosted/satin' },
      grey:{ name:'Grey satin', filter:'#b5b8b7', near:'frosted/satin' },
      bronze:{ name:'Bronze satin', filter:'#c2aa92', near:'frosted/satin' } } },
    fluted:{ name:'Fluted', about:'Rounded ribs, each a lens: what is behind it broken into upright strips', def:'clear', rib:'fluted', pitch:20, shades:{
      clear:{ name:'Clear', filter:'#f0f5f2', sold:'cfs-glass-normal-fluted-glass' },
      grey:{ name:'Grey', filter:'#aeb2b2', near:'fluted/clear' },
      bronze:{ name:'Bronze', filter:'#b59d86', sold:'cfs-glass-bronze-tinted-fluted-glass' },
      smoke:{ name:'Smoke', filter:'#868a8b', near:'fluted/clear' },
      frosted:{ name:'Frosted', filter:'#ebe9e2', rough:0.3, milk:0.08, near:'fluted/clear' } } },
    reeded:{ name:'Reeded', about:'Narrow half round reeds, finer than fluted: what is behind it a fine shimmer', def:'clear', rib:'reeded', pitch:8, shades:{
      clear:{ name:'Clear', filter:'#f0f5f2', near:'fluted/clear' },
      grey:{ name:'Grey', filter:'#aeb2b2', near:'fluted/clear' },
      bronze:{ name:'Bronze', filter:'#b59d86', near:'fluted/bronze' },
      smoke:{ name:'Smoke', filter:'#868a8b', near:'fluted/clear' },
      frosted:{ name:'Frosted', filter:'#ebe9e2', rough:0.3, milk:0.08, near:'fluted/clear' } } },
    lacquered:{ name:'Lacquered', about:'Back painted: opaque and glossy, in the catalogue\'s lacquered shades', def:'cfs-lg-ral-1019', opaque:true, shades:null },
  };
  // the old names (js/style3d.js's GL table): tinted was bronze, fluted reeded at 22 mm, frosted a warm translucent
  const kindOf=k=>KINDS[k] ? Object.assign({ id:k }, KINDS[k]) : Object.assign({ id:'clear' }, KINDS.clear);
  function shadesOf(K){
    if(!K.opaque) return K.shades;
    const out={}, lib=library();
    if(lib) lib.forEach(f=>{ if(f.finish==='glass' && f.family==='Lacquered' && f.hex) out[f.code]={ name:f.name.replace(/\s*lacquered glass$/i, ''), hex:f.hex, sold:f.code }; });
    if(!Object.keys(out).length) Object.keys(LACQ).forEach(c=>{ out[c]={ name:LACQ[c][0], hex:LACQ[c][1], sold:c }; });
    return out; }
  function shadeOf(K, id){ const all=shadesOf(K); if(id && all[id]) return Object.assign({ id }, all[id]);
    if(K.opaque && id && /^#[0-9a-f]{6}$/i.test(id)) return { id, name:id, hex:id };   // a lacquered colour of one's own
    const d=all[K.def] ? K.def : Object.keys(all)[0]; return Object.assign({ id:d }, all[d]); }
  // what a shade is made of: its filter, roughness and milk, ribs, thickness for the refraction
  function lookOf(K, sh, pitch){
    if(K.opaque) return { opaque:true, hex:sh.hex };
    const rough=sh.rough!=null ? sh.rough : K.rough!=null ? K.rough : 0.03, milk=sh.milk!=null ? sh.milk : K.milk || 0;
    // a rib bends a ray by up to about a fifth of the glass's thickness, so a ribbed pane is made thick enough for each rib
    // to show a strip of what is behind it several ribs wide, as a lens does (the thickness only places the refraction)
    return { filter:sh.filter, rough, milk, rib:K.rib || null, thick:K.rib ? pitch*6*MM : GLASS_T*MM }; }
  const pitchOf=(K, p)=>K.rib ? Math.max(4, Math.min(40, +p || K.pitch)) : null;

  /* ---------------- ribs ----------------
     A rib's face is an arc: fluted, wide and shallow (its rise 12% of the pitch, 3 mm at most); reeded, near a half round
     (30%, 2.5 mm at most). Convex as sold; o.rib 'concave' cuts them in (flutes in the classic sense). */
  const RIBS={ fluted:{ sag:0.12, max:3 }, reeded:{ sag:0.3, max:2.5 } };
  function ribShape(prof, pitch){ const P=RIBS[prof] || RIBS.fluted, h=Math.min(P.sag*pitch, P.max); return { h, R:(pitch*pitch/4+h*h)/(2*h) }; }
  // at f (0 to 1 across one rib): its rise (mm above its valleys) and normal
  function ribAt(sh, pitch, f, concave){ const xm=(f-0.5)*pitch, r=Math.sqrt(Math.max(sh.R*sh.R-xm*xm, 1e-9)); let z=r-(sh.R-sh.h), d=-xm/r;
    if(concave){ z=sh.h-z; d=-d; } const L=Math.hypot(d, 1); return { z, nx:-d/L, nz:1/L }; }
  // the ribbed face, its valleys 5 mm in front of its flat back, with that back: w x h (ft), centred, facing +z
  function ribGeometry(w, h, pitch, prof, concave){
    const sh=ribShape(prof, pitch), p=pitch*MM, n=Math.max(1, Math.ceil(w/p-1e-6)), seg=prof==='reeded' ? 6 : 8, x0=-w/2, zb=-GLASS_T*MM/2, zv=zb+GLASS_T*MM-sh.h*MM;
    const pos=[], nor=[], uv=[], idx=[];
    for(let i=0;i<n;i++) for(let k=0;k<=seg;k++){ const x=Math.min(w/2, x0+(i+k/seg)*p), r=ribAt(sh, pitch, k/seg, concave), z=zv+r.z*MM;
      [-h/2, h/2].forEach(y=>{ pos.push(x, y, z); nor.push(r.nx, 0, r.nz); uv.push((x-x0)/w, y/h+0.5); }); }
    for(let i=0;i<n;i++) for(let k=0;k<seg;k++){ const a=(i*(seg+1)+k)*2, b=a+2; idx.push(a, b, a+1, a+1, b, b+1); }
    const o=pos.length/3; [[-w/2, -h/2], [w/2, -h/2], [-w/2, h/2], [w/2, h/2]].forEach(([x, y])=>{ pos.push(x, y, zb); nor.push(0, 0, -1); uv.push(x/w+0.5, y/h+0.5); });
    idx.push(o, o+2, o+1, o+1, o+2, o+3);
    const g=new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeBoundingSphere(); return g; }
  // the far pane: a plane whose UVs count ribs across (so one normal map serves every width)
  function farGeometry(w, h, pitch, prof){ const g=new THREE.PlaneGeometry(w, h), uv=g.attributes.uv, k=w/(pitch*MM);
    for(let i=0;i<uv.count;i++) uv.setX(i, uv.getX(i)*k); g.translate(0, 0, GLASS_T*MM/2-ribShape(prof, pitch).h*MM/2); return g; }
  // a rib's normals as a picture, one rib across it (linear, not sRGB)
  function ribTex(prof, pitch, concave, rep){
    const k=`rib:${prof}:${pitch}:${concave ? 1 : 0}`; let t=TEX.get(k);
    if(!t){ const W=128, cv=document.createElement('canvas'); cv.width=W; cv.height=2; const x=cv.getContext('2d'), img=x.createImageData(W, 2), sh=ribShape(prof, pitch);
      for(let i=0;i<W;i++){ const r=ribAt(sh, pitch, (i+0.5)/W, concave); for(let j=0;j<2;j++){ const q=(j*W+i)*4; img.data[q]=Math.round((r.nx*0.5+0.5)*255); img.data[q+1]=128; img.data[q+2]=Math.round((r.nz*0.5+0.5)*255); img.data[q+3]=255; } }
      x.putImageData(img, 0, 0); t=new THREE.CanvasTexture(cv); t.wrapS=t.wrapT=THREE.RepeatWrapping; t.anisotropy=8; TEX.set(k, t); }
    if(rep && Math.abs(rep-1)>1e-3){ const k2=k+':'+rep; if(!TEX.has(k2)){ const c=t.clone(); c.repeat.set(rep, 1); c.needsUpdate=true; TEX.set(k2, c); } return TEX.get(k2); }
    return t; }

  /* ---------------- light ---------------- */
  const TEMP={ 2700:'#ffc78c', 3000:'#ffd3a2', 4000:'#ffeacf', 6000:'#f3f5ff' };
  const tempHex=t=>TEMP[t] || TEMP[3000];
  // brightest at the top, by the strip, a quarter as bright at the bottom (an sRGB picture: emissive maps are colours)
  function gradTex(){ let t=TEX.get('grad'); if(t) return t; const cv=document.createElement('canvas'); cv.width=4; cv.height=128; const x=cv.getContext('2d'), g=x.createLinearGradient(0, 0, 0, 128);
    g.addColorStop(0, '#ffffff'); g.addColorStop(0.35, '#b4b4b4'); g.addColorStop(1, '#5a5a5a'); x.fillStyle=g; x.fillRect(0, 0, 4, 128);
    t=new THREE.CanvasTexture(cv); t.encoding=THREE.sRGBEncoding; TEX.set('grad', t); return t; }

  /* ---------------- the glass ---------------- */
  function material(kind, shade, o){ o=o||{};
    const K=kindOf(kind), sh=shadeOf(K, shade), pitch=pitchOf(K, o.pitch), L=lookOf(K, sh, pitch||20), refract=o.refract!=null ? !!o.refract : S.refract;
    const glow=!!o.lit && !L.opaque && (L.rough>0.2 || !!L.rib), far=!!(o.far || (L.rib && o.w)), concave=o.rib==='concave', rep=L.rib && o.w ? Math.round(o.w/(pitch*MM)*2)/2 : 0;
    const key=['g', K.id, sh.id, refract ? 1 : 0, glow ? (o.temp||3000) : 0, L.rib && far ? `${pitch}:${concave ? 1 : 0}:${rep}` : ''].join('|');
    if(MATS.has(key)) return MATS.get(key);
    let m;
    if(L.opaque) m=new THREE.MeshPhysicalMaterial({ color:lin(L.hex), roughness:0.07, metalness:0, clearcoat:1, clearcoatRoughness:0.03 });
    else { const f=lin(L.filter), rough=Math.min(0.9, L.rough+(L.rib && far ? 0.1 : 0));
      if(refract) m=new THREE.MeshPhysicalMaterial({ color:f, metalness:0, roughness:rough, transmission:1-L.milk, thickness:L.thick, ior:1.52, specularIntensity:1 });
      else { const T=lum(f), a=Math.min(0.92, 0.1+(1-T)*0.85+L.rough*0.6+(L.rib ? 0.18 : 0));   // see-through: as much of it as it holds back
        m=new THREE.MeshPhysicalMaterial({ color:L.rough>0.2 ? f : f.clone().multiplyScalar(0.35+0.4*T), metalness:0.05, roughness:rough, transparent:true, opacity:a, depthWrite:false }); }
      if(L.rib && far){ m.normalMap=ribTex(L.rib, pitch, concave, rep||1); m.normalScale=new THREE.Vector2(1, 1); }
      if(glow){ m.emissive=lin(tempHex(o.temp)).multiply(f); m.emissiveIntensity=L.rough>0.2 ? 0.14 : 0.06; m.emissiveMap=gradTex(); } }
    m.side=THREE.FrontSide; mark(m, `scglass|glass|${K.id}|${sh.id}`); m.userData.glass={ kind:K.id, shade:sh.id };
    MATS.set(key, m); return m; }
  function pane(w, h, o){ o=o||{};
    const K=kindOf(o.kind), sh=shadeOf(K, o.shade), pitch=pitchOf(K, o.pitch), L=lookOf(K, sh, pitch||20), opt=Object.assign({}, o, { kind:K.id, shade:sh.id, pitch });
    let p;
    if(!L.rib) p=new THREE.Mesh(new THREE.BoxGeometry(w, h, GLASS_T*MM), material(K.id, sh.id, opt));
    else { const concave=o.rib==='concave', near=new THREE.Mesh(ribGeometry(w, h, pitch, L.rib, concave), material(K.id, sh.id, Object.assign({}, opt, { far:false, w:0 })));
      const far=new THREE.Mesh(farGeometry(w, h, pitch, L.rib), material(K.id, sh.id, Object.assign({}, opt, { far:true, w:0 })));
      p=new THREE.LOD(); p.addLevel(near, 0); p.addLevel(far, pitch*1.2); [near, far].forEach(q=>{ q.castShadow=false; q.receiveShadow=false; q.renderOrder=3; q.name='scglass-pane'; }); }
    p.castShadow=false; p.receiveShadow=false; p.renderOrder=3; p.name='scglass-pane'; return p; }

  /* ---------------- the frames ---------------- */
  const METALS={
    black:{ name:'Black', hex:'#1d1d1e', metal:0.5, rough:0.45 },
    champagne:{ name:'Champagne', hex:'#c6ae86', metal:0.9, rough:0.3 },
    silver:{ name:'Silver', hex:'#c4c8cb', metal:0.92, rough:0.28 },
    gold:{ name:'Gold', hex:'#d1a85c', metal:0.95, rough:0.24 },
    bronze:{ name:'Bronze', hex:'#6c4d37', metal:0.8, rough:0.36 },
  };
  // brushed along the length: a roughness picture of fine lines (its rows across a member)
  function brushTex(){ let t=TEX.get('brush'); if(t) return t; const cv=document.createElement('canvas'); cv.width=4; cv.height=256; const x=cv.getContext('2d');
    let s=7; const rnd=()=>{ s=(s*16807)%2147483647; return s/2147483647; };
    for(let i=0;i<256;i++){ const v=Math.round(200+rnd()*55); x.fillStyle=`rgb(${v},${v},${v})`; x.fillRect(0, i, 4, 1); }
    t=new THREE.CanvasTexture(cv); t.wrapS=t.wrapT=THREE.RepeatWrapping; TEX.set('brush', t); return t; }
  function metal(id){ const k=METALS[id] ? id : 'black', key='alu|'+k; if(MATS.has(key)) return MATS.get(key); const v=METALS[k];
    const m=new THREE.MeshStandardMaterial({ color:lin(v.hex), metalness:v.metal, roughness:v.rough, roughnessMap:brushTex() });
    mark(m, `scglass|anodised metal|${k}`); MATS.set(key, m); return m; }
  // a profile's section: across its face from the door's outer edge (u) and through it from the back (t), in mm, going
  // round it; the glass sits in a groove at half its depth, rebate mm under the face
  const FRAMES={
    slim:{ name:'Slim', face:20, depth:20, rebate:7, bar:20,
      prof:[[0, 0], [0, 19], [1, 20], [18.8, 20], [20, 18.8], [20, 0]] },
    standard:{ name:'Standard', face:45, depth:20, rebate:9, bar:30,
      prof:[[0, 0], [0, 18.5], [1.5, 20], [9, 20], [9.6, 19], [11, 19], [11.6, 20], [43.5, 20], [45, 18.5], [45, 0]] },   // a shadow line along it, 10 mm in
  };
  const barProf=b=>[[0, 0], [0, 19], [1, 20], [b-1, 20], [b, 19], [b, 0]];
  // one member swept along its length: P its section, O a point on its outer edge halfway along, a along it, n into the
  // door, L its length along the outer edge (ft); m0, m1: mitred at its start or end (45 degrees, so its inner edge shorter)
  function sweep(out, P, O, a, n, L, m0, m1){
    const Z=new THREE.Vector3(0, 0, 1); let area=0; P.forEach((p, i)=>{ const q=P[(i+1)%P.length]; area+=p[0]*q[1]-q[0]*p[1]; });
    const at=(p, e)=>{ const u=p[0]*MM, m=(e ? m1 : m0) ? u : 0, s=e ? 1 : -1; return { v:O.clone().addScaledVector(n, u).addScaledVector(a, s*(L/2-m)).addScaledVector(Z, p[1]*MM), al:s*(L/2-m) }; };
    for(let j=0;j<P.length;j++){ const p=P[j], q=P[(j+1)%P.length], du=q[0]-p[0], dt=q[1]-p[1];
      let nu=area<0 ? -dt : dt, nt=area<0 ? du : -du; const l=Math.hypot(nu, nt)||1; nu/=l; nt/=l;
      const N=n.clone().multiplyScalar(nu).addScaledVector(Z, nt), A=at(p, 0), B=at(p, 1), C=at(q, 1), D=at(q, 0);
      const up=new THREE.Vector3().subVectors(B.v, A.v).cross(new THREE.Vector3().subVectors(C.v, A.v)).dot(N)>=0, tri=up ? [[A, p], [B, p], [C, q], [A, p], [C, q], [D, q]] : [[A, p], [C, q], [B, p], [A, p], [D, q], [C, q]];
      tri.forEach(([c, s])=>{ out.pos.push(c.v.x, c.v.y, c.v.z); out.nor.push(N.x, N.y, N.z); out.uv.push(c.al/(300*MM), (s[0]+s[1])/30); }); } }
  function frameGeometry(w, h, F, rails, bars){
    const out={ pos:[], nor:[], uv:[] }, X=new THREE.Vector3(1, 0, 0), Y=new THREE.Vector3(0, 1, 0), V=(x, y)=>new THREE.Vector3(x, y, 0);
    sweep(out, F.prof, V(-w/2, 0), Y, X, h, true, true); sweep(out, F.prof, V(w/2, 0), Y, X.clone().negate(), h, true, true);
    sweep(out, F.prof, V(0, -h/2), X, Y, w, true, true); sweep(out, F.prof, V(0, h/2), X, Y.clone().negate(), w, true, true);
    const fw=F.face*MM, bw=F.bar*MM, ow=w-2*fw, oh=h-2*fw, cut=F.rebate*MM;
    rails.forEach(y=>sweep(out, barProf(F.bar), V(0, y-bw/2), X, Y, ow+2*cut, false, false));
    bars.forEach(x=>sweep(out, barProf(F.bar), V(x-bw/2, 0), Y, X, oh+2*cut, false, false));
    const g=new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(out.pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(out.nor, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(out.uv, 2)); g.computeBoundingSphere(); return g; }
  // where rails and bars go: so many, evenly; or at the given mm (rails from the bottom, bars from the left)
  const spots=(v, n, len)=>Array.isArray(v) ? v.map(mm=>mm*MM-len/2) : Array.from({ length:Math.max(0, +v||0) }, (_, i)=>(i+1)*len/((+v||0)+1)-len/2);

  /* ---------------- a glass shutter ---------------- */
  function door(w, h, o){ o=o||{};
    const K=kindOf(o.kind), sh=shadeOf(K, o.shade), pitch=pitchOf(K, o.pitch), F=FRAMES[o.frame] || FRAMES.slim, mk=METALS[o.metal] ? o.metal : 'black';
    const fw=F.face*MM, D=F.depth*MM, cut=F.rebate*MM, bw=F.bar*MM, g=new THREE.Group(); g.name='scglass-door';
    const rails=spots(o.rails, 0, h).filter(y=>Math.abs(y)<h/2-fw-bw).sort((p, q)=>p-q), bars=spots(o.bars, 0, w).filter(x=>Math.abs(x)<w/2-fw-bw).sort((p, q)=>p-q);
    const fr=new THREE.Mesh(frameGeometry(w, h, F, rails, bars), metal(mk)); fr.castShadow=fr.receiveShadow=true; fr.name='scglass-frame'; g.add(fr);
    // a pane in each opening between the members, under them by the rebate, at half the profile's depth
    const xs=[-w/2+fw].concat(...bars.map(x=>[x-bw/2, x+bw/2]), [w/2-fw]), ys=[-h/2+fw].concat(...rails.map(y=>[y-bw/2, y+bw/2]), [h/2-fw]);
    for(let i=0;i<xs.length;i+=2) for(let j=0;j<ys.length;j+=2){ const pw=xs[i+1]-xs[i]+2*cut, ph=ys[j+1]-ys[j]+2*cut;
      const p=pane(pw, ph, Object.assign({}, o, { kind:K.id, shade:sh.id, pitch })); p.position.set((xs[i]+xs[i+1])/2, (ys[j]+ys[j+1])/2, D/2); g.add(p); }
    // a bar pull on the side it opens from: 160 mm on a short door, low; 600 mm on a tall one, at hand height
    if(o.handle==='bar'){ const tall=h>4, len=(tall ? 600 : 160)*MM, sd=o.hinge==='right' ? -1 : 1, x=sd*(w/2-fw/2), y=tall ? Math.min(h/2-len/2-fw, -h/2+1000*MM) : -h/2+fw+len/2+40*MM, m=metal(mk);
      const rod=new THREE.Mesh(new THREE.CylinderGeometry(6*MM, 6*MM, len, 16), m); rod.position.set(x, y, D+30*MM); rod.castShadow=true; g.add(rod);
      [-1, 1].forEach(e=>{ const st=new THREE.Mesh(new THREE.CylinderGeometry(4*MM, 4*MM, 30*MM, 10), m); st.rotation.x=Math.PI/2; st.position.set(x, y+e*(len/2-15*MM), D+15*MM); g.add(st); }); }
    const sold=soldCode(sh.sold);
    g.userData.glass={ kind:K.id, shade:sh.id, pitch, rib:K.rib ? (o.rib==='concave' ? 'concave' : 'convex') : null, frame:FRAMES[o.frame] ? o.frame : 'slim', metal:mk, lit:!!o.lit,
      w, h, depth:D, rails:rails.length, bars:bars.length, name:describe(Object.assign({}, o, { kind:K.id, shade:sh.id, pitch })), sold, near:sold ? null : nearOf(sh), frameSold:null };
    return g; }
  function place(par, b, ax, s, o){ o=o||{}; const u=ax==='x' ? 'z' : 'x', gap=(o.gap!=null ? o.gap : 1.5)*MM, sg=s<0 ? -1 : 1;
    const d=door(Math.max(0.1, b.max[u]-b.min[u]-2*gap), Math.max(0.1, b.max.y-b.min.y-2*gap), o), D=d.userData.glass.depth;
    d.rotation.y=ax==='z' ? (sg>0 ? 0 : Math.PI) : (sg>0 ? Math.PI/2 : -Math.PI/2);
    d.position[u]=(b.min[u]+b.max[u])/2; d.position.y=(b.min.y+b.max.y)/2; d.position[ax]=(b.min[ax]+b.max[ax])/2-sg*D/2;
    if(par) par.add(d); return d; }

  /* ---------------- the lit inside of a cabinet ---------------- */
  function interior(w, h, d, o){ o=o||{}; const g=new THREE.Group(); g.name='scglass-interior'; const col=tempHex(o.temp);
    const ledKey='led|'+col; let led=MATS.get(ledKey); if(!led){ led=mark(new THREE.MeshStandardMaterial({ color:lin(col), emissive:lin(col), emissiveIntensity:2.2, roughness:0.6 }), 'scglass|led'); MATS.set(ledKey, led); }
    const add=(geo, x, y, z, m)=>{ const q=new THREE.Mesh(geo, m); q.position.set(x, y, z); q.castShadow=false; g.add(q); return q; };
    if(o.led==='sides') [-1, 1].forEach(s=>add(new THREE.BoxGeometry(8*MM, h-50*MM, 10*MM), s*(w/2-14*MM), 0, -45*MM, led));
    else add(new THREE.BoxGeometry(w-50*MM, 8*MM, 10*MM), 0, h/2-12*MM, -45*MM, led);
    // its back, lit: brightest by the strip
    const back=o.back || '#b58a5e', bk='glow|'+col+'|'+back+'|'+(o.led||'top'); let gm=MATS.get(bk);
    if(!gm){ gm=mark(new THREE.MeshStandardMaterial({ color:lin(back), roughness:0.8, emissive:lin(col).multiply(lin(back)).multiplyScalar(1.6), emissiveIntensity:1, emissiveMap:o.led==='sides' ? null : gradTex() }), 'scglass|glow'); MATS.set(bk, gm); }
    add(new THREE.PlaneGeometry(w-4*MM, h-4*MM), 0, 0, -d+3*MM, gm).receiveShadow=true;
    if(o.light){ const L=new THREE.PointLight(lin(col), o.light===true ? 0.7 : +o.light, Math.max(w, h)*1.8, 2); L.position.set(0, h/2-80*MM, -d*0.45); L.userData.scLamp=true; g.add(L); }
    g.userData.lit={ temp:o.temp || 3000, led:o.led || 'top' }; return g; }

  /* ---------------- the catalogue ---------------- */
  function soldCode(code){ if(!code) return null; const lib=library();
    if(lib){ const f=lib.find(x=>x.code===code); return f ? { code, name:f.name, vendor:f.vendor || null, shade_no:f.shade_no || null } : null; }
    return SOLD[code] ? Object.assign({ code }, SOLD[code]) : (/^cfs-lg-/.test(code) ? { code, name:(LACQ[code]||[code])[0]+' lacquered glass', vendor:null, shade_no:null } : null); }
  function nearOf(sh){ if(!sh || !sh.near) return null; const [k, s]=sh.near.split('/'), K=kindOf(k), t=shadeOf(K, s); const c=soldCode(t.sold); return c ? Object.assign({ kind:K.id, shade:t.id }, c) : null; }
  function sold(kind, shade){ const K=kindOf(kind); return soldCode(shadeOf(K, shade).sold); }
  function fromFinish(code){ const c=String(code||'').replace(/^fl:/, ''); if(!c) return null;
    for(const k of Object.keys(KINDS)){ if(KINDS[k].opaque) continue; for(const s of Object.keys(KINDS[k].shades)) if(KINDS[k].shades[s].sold===c) return { kind:k, shade:s }; }
    if(/^cfs-lg-|lacquered/i.test(c)) return { kind:'lacquered', shade:c };
    return null; }
  function describe(o){ o=o||{}; const K=kindOf(o.kind), sh=shadeOf(K, o.shade), F=FRAMES[o.frame] || FRAMES.slim, M=METALS[o.metal] || METALS.black, p=pitchOf(K, o.pitch);
    const glass=K.opaque ? `${sh.name} lacquered glass` : K.id==='clear' ? `${sh.name.toLowerCase()} glass` : K.rib ? `${sh.name.toLowerCase()} ${K.name.toLowerCase()} glass, ribs ${p} mm apart`
      : K.id==='frosted' ? (sh.id==='satin' ? 'satin frosted glass' : `${sh.name.toLowerCase()} glass`) : `${sh.name.toLowerCase()} tinted glass`;
    const s=`${glass.charAt(0).toUpperCase()}${glass.slice(1)} in a ${F.name.toLowerCase()} ${M.name.toLowerCase()} frame`; return o.lit ? s+', lit inside' : s; }
  function kinds(){ return Object.keys(KINDS).map(k=>{ const K=kindOf(k), all=shadesOf(K);
    return { id:k, name:K.name, about:K.about, rib:K.rib || null, pitch:K.rib ? { def:K.pitch, options:RIB_PITCH } : null, def:all[K.def] ? K.def : Object.keys(all)[0],
      shades:Object.keys(all).map(s=>{ const t=Object.assign({ id:s }, all[s]); return { id:s, name:t.name, note:t.note || null, hex:t.hex || t.filter, sold:soldCode(t.sold), near:soldCode(t.sold) ? null : nearOf(t) }; }) }; }); }

  window.SCGlass3D={ kinds, frames:()=>Object.keys(FRAMES).map(k=>({ id:k, name:FRAMES[k].name, face:FRAMES[k].face, depth:FRAMES[k].depth })),
    metals:()=>Object.keys(METALS).map(k=>({ id:k, name:METALS[k].name, hex:METALS[k].hex })), material, pane, door, place, interior, metal, sold, fromFinish, describe,
    set(o){ if(o && 'refract' in o) S.refract=!!o.refract; return this.get(); }, get:()=>({ refract:S.refract }), MM };
})();
