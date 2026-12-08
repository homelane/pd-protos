/* ===================== SpaceCraft Canvas: light and colour in 3D =====================
   The 3D view and the walkthrough as a room would look, not washed out:
   - True colours. A colour given as a hex (a wall's paint, a shutter, a rug, the counter, the sink) is an sRGB colour;
     the renderer works in linear light and writes sRGB, so each such colour is converted once before it is drawn.
     Until now they went in unconverted and every surface came out lighter than its colour. Colours read from the 3D
     models (GLB files) are linear already and are left as they are.
   - Light, by default and switchable from the Light button beside Dollhouse | Walk through (top centre of the 3D view):
       Daylight  sun through the windows, a sky and a warm bounce from the floor (the default);
       Evening   dusk outside, warm ceiling lights on in every room (2700 K);
       Neutral   even white light, for judging colours and finishes.
     Brightness sets the exposure. The choice is kept in this browser.
   - Indoors (the walkthrough, and the room photos): the sun is turned down and the sky's bounce up, as a room is lit
     by its windows rather than the sun overhead; the ceiling lights take the preset's colour and strength. The ceilings
     do not cast the sun's shadow: a sun nearly overhead throws that shadow onto the walls at a grazing angle, and the
     shadow map's texels show there as stepped blocks (11 Oct 2026).
   The photoreal captures render through the same scene, so they take the same light.
   Loaded after js/view3d.js and js/walk3d.js. */
(function(){
  // the 3D view's renderer, scene and container are view3d.js's top-level lets (not on window)
  const R=()=>typeof v3_renderer!=='undefined' ? v3_renderer : null, SC=()=>typeof v3_scene!=='undefined' ? v3_scene : null, BOX=()=>typeof v3_container!=='undefined' ? v3_container : null;
  const PRESETS={
    // env: how much of the studio reflection-and-fill light (the scene's environment map) each surface takes
    // indoor: how the sun and the sky's bounce scale inside a room (the walkthrough and the room photos)
    day:{ name:'Daylight', exposure:1.0, env:0.5, bg:0xdfe8f2, hemi:[0xdde9f6, 0xa8916f, 0.5], sun:[0xfff0dc, 2.3], fill:[0xd9e4f4, 0.22], lamps:null, walk:[0xfff3e4, 0.3], indoor:{ sun:0.42, hemi:1.35 } },
    eve:{ name:'Evening', exposure:1.0, env:0.16, bg:0x1c2433, hemi:[0x34436a, 0x2b1d12, 0.14], sun:[0xffa35a, 0.18], fill:[0x5d6d96, 0.05], lamps:[0xffc58a, 1.7], walk:[0xffc58a, 1.5], indoor:{ sun:0.6, hemi:1 } },
    neutral:{ name:'Neutral', exposure:0.9, env:0.85, bg:0xeef1f5, hemi:[0xffffff, 0xd9d9d9, 0.8], sun:[0xffffff, 1.15], fill:[0xffffff, 0.35], lamps:null, walk:[0xffffff, 0.5], indoor:{ sun:0.7, hemi:1.15 } },
  };
  const ORDER=['day','eve','neutral'];
  const pref=(k, v)=>{ try{ if(v===undefined) return localStorage.getItem('sc.light.'+k); localStorage.setItem('sc.light.'+k, v); }catch(e){ return null; } };
  const S={ preset:PRESETS[pref('preset')] ? pref('preset') : 'day', bright:Math.max(0.5, Math.min(1.6, parseFloat(pref('bright'))||1)), indoor:false };

  /* ---------------- true colours ---------------- */
  // the 3D models' own materials are linear already (glTF): marked so they are never converted
  function markModels(){
    const mark=o=>o && o.traverse && o.traverse(n=>{ if(!n.isMesh) return; (Array.isArray(n.material) ? n.material : [n.material]).forEach(m=>{ if(m){ m.userData.gltf=true; } }); });
    try{ Object.values(SKUS||{}).forEach(o=>mark(o.proto)); }catch(e){}
    Object.values(window.HL_PROTO||{}).forEach(mark);
  }
  function linearize(m){
    if(!m || m.userData.lin || m.userData.gltf) return; m.userData.lin=true;
    if(m.color && m.color.convertSRGBToLinear) m.color.convertSRGBToLinear();
    if(m.emissive && (m.emissive.r || m.emissive.g || m.emissive.b)) m.emissive.convertSRGBToLinear();
  }
  function prepare(scene){
    if(!scene) return; markModels(); const P=PRESETS[S.preset];
    scene.traverse(n=>{ if(n.isMesh || n.isLine || n.isPoints) (Array.isArray(n.material) ? n.material : [n.material]).forEach(m=>{ linearize(m);
      if(m && m.envMapIntensity!=null && m.userData.envBase==null){ m.userData.envBase=m.envMapIntensity; m.envMapIntensity*=P.env; } }); });   // what came in later takes the light too
    scene.userData.lightCount=scene.children.length;
  }

  /* ---------------- the light ---------------- */
  // the sun, the sky and the fill, outdoors (the dollhouse) or indoors (the walkthrough, the room photos)
  function lights(scene){
    if(!scene) return; const P=PRESETS[S.preset], real=S.indoor && window.SCReal && SCReal.indoor && SCReal.indoor(S.preset);
    const k=S.indoor ? real || P.indoor : { sun:1, hemi:1 };                                   // js/real3d.js: the ceilings stop the sun, so it keeps its strength through the windows
    const all=[]; scene.traverse(n=>{ if(n.isLight && !(n.parent && n.parent.userData && n.parent.userData.walk) && !n.userData.scLamp) all.push(n); });
    const hemi=all.find(l=>l.isHemisphereLight), dirs=all.filter(l=>l.isDirectionalLight), sun=dirs.find(l=>l.castShadow) || dirs[0], fill=dirs.find(l=>l!==sun);
    if(hemi){ hemi.color.setHex(P.hemi[0]); hemi.groundColor.setHex(P.hemi[1]); hemi.intensity=P.hemi[2]*k.hemi; }
    if(sun){ sun.color.setHex(P.sun[0]); sun.intensity=P.sun[1]*k.sun;
      if(sun.shadow){ sun.shadow.radius=S.preset==='neutral' ? 6 : 3; sun.shadow.normalBias=0.035; } }       // a little more normal bias: no acne on walls the sun grazes
    if(fill){ fill.color.setHex(P.fill[0]); fill.intensity=P.fill[1]; }
  }
  function indoor(on){ on=!!on; if(S.indoor===on) return; S.indoor=on; lights(SC()); const el=document.getElementById('v3Light'); if(el) place(el); }   // the walk's map comes and goes
  function apply(scene){
    if(!scene) return; const P=PRESETS[S.preset];
    lights(scene);
    scene.background=new THREE.Color(P.bg);
    scene.traverse(n=>{ if(!n.isMesh) return; (Array.isArray(n.material) ? n.material : [n.material]).forEach(m=>{ if(!m || m.envMapIntensity==null) return;
      if(m.userData.envBase==null) m.userData.envBase=m.envMapIntensity; m.envMapIntensity=m.userData.envBase*P.env; }); });
    // evening: a warm ceiling light in each room, the biggest rooms first (a forward renderer pays for every light)
    scene.children.filter(c=>c.userData.scLamp).forEach(c=>scene.remove(c));
    if(P.lamps && typeof layer!=='undefined'){
      const C=typeof _layoutCenter==='function' ? _layoutCenter() : { ctrX:0, ctrZ:0 };
      layer.find('.room').filter(r=>r.getAttr('rtype')!=='balcony').map(r=>({ x:r.x()/FT, y:r.y()/FT, w:r.width()/FT, h:r.height()/FT })).sort((a,b)=>b.w*b.h-a.w*a.h).slice(0, 10).forEach(r=>{
        const L=new THREE.PointLight(P.lamps[0], P.lamps[1], Math.max(r.w, r.h)*1.6+6, 1.6); L.position.set(r.x+r.w/2-C.ctrX, WALL_H-1.2, r.y+r.h/2-C.ctrZ); L.userData.scLamp=true; scene.add(L); });
    }
    walkLights(scene);
    if(R()) R().toneMappingExposure=P.exposure*S.bright;
  }
  // the walkthrough's ceilings and lights (js/walk3d.js adds them for its camera only)
  function walkLights(scene){
    const P=PRESETS[S.preset];
    scene.traverse(n=>{ if(!(n.parent && n.parent.userData && n.parent.userData.walk)) return;
      if(n.isPointLight){ n.color.setHex(P.walk[0]); n.intensity=P.walk[1]; }
      if(n.isMesh && n.geometry && n.geometry.parameters && n.geometry.parameters.height===0.08) n.castShadow=false;   // a ceiling slab: no sun shadow (see the head)
    });
  }

  /* ---------------- hooks: every scene built, every walk begun ---------------- */
  const _build=window.build3DScene;
  if(typeof _build==='function') window.build3DScene=function(){ const r=_build.apply(this, arguments); try{ prepare(SC()); apply(SC()); }catch(e){ console.warn('[light]', e); } return r; };
  const _loop=window.loop3D;
  if(typeof _loop==='function') window.loop3D=function(){
    try{ const sc=SC(); if(sc && sc.userData.lightCount!==sc.children.length){ prepare(sc); walkLights(sc); }   // the walk's ceilings and lights came in
      indoor(window.Walk3D && Walk3D.active && Walk3D.active()); }catch(e){}                                 // in the walkthrough the light is a room's
    return _loop.apply(this, arguments); };
  const _enter=window.enter3D;
  if(typeof _enter==='function') window.enter3D=function(){ const r=_enter.apply(this, arguments); try{ ui(); }catch(e){} return r; };

  /* ---------------- the switch ---------------- */
  const ICON={ day:'<circle cx="12" cy="12" r="4"/><path d="M12 3v2M12 19v2M3 12h2M19 12h2M5.6 5.6l1.4 1.4M17 17l1.4 1.4M5.6 18.4L7 17M17 7l1.4-1.4"/>',
    eve:'<path d="M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5z"/>', neutral:'<circle cx="12" cy="12" r="8"/><path d="M12 4v16" /><path d="M12 4a8 8 0 0 1 0 16z" fill="currentColor" stroke="none"/>' };
  // a compact switch beside the Dollhouse | Walk through bar (top centre), opening a small menu: the bottom left is the
  // walkthrough's row of rooms
  const NOTE={ day:'Sun through the windows', eve:'Dusk, warm ceiling lights', neutral:'Even light, to judge colours' };
  const svgI=k=>`<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round">${ICON[k]}</svg>`;
  function place(el){
    const box=BOX(), seg=box && box.querySelector('.wk-seg'); if(!box) return;
    if(seg && seg.offsetWidth){ const b=box.getBoundingClientRect(), r=seg.getBoundingClientRect(), w=(el.querySelector('.lt-b')||el).offsetWidth||120;
      const map=box.querySelector('.wk-map'), m=map && map.offsetWidth ? map.getBoundingClientRect() : null;
      const right=r.right-b.left+8, roomRight=!m || right+w<=m.left-b.left-8;                       // beside the bar, unless the walk's map is in the way:
      const ap=document.querySelector('.ed-app'), lib=document.getElementById('lib'), over=ap && lib && ap.classList.contains('v3-on') && !ap.classList.contains('lib-off');
      const floor=over ? lib.getBoundingClientRect().right-b.left+8 : 8;                                // never under the furniture panel floating over the view
      el.style.left=(roomRight ? right : Math.max(floor, r.left-b.left-8-w))+'px'; el.style.top=(r.top-b.top)+'px'; }   // then on its left
    else { el.style.left='12px'; el.style.top='12px'; }
  }
  function ui(){
    if(!BOX()) return; let el=document.getElementById('v3Light');
    if(!el){ el=document.createElement('div'); el.id='v3Light'; BOX().appendChild(el);
      const st=document.createElement('style'); st.textContent=`
      #v3Light{ position:absolute; z-index:4; font:700 12.5px Lato,Arial; color:#33363d; }
      #v3Light .lt-b{ display:flex; align-items:center; gap:6px; background:rgba(236,239,244,.94); border:1px solid #e3e6ec; border-radius:11px; padding:3px; box-shadow:0 6px 18px -10px rgba(20,30,60,.45); cursor:pointer; }
      #v3Light .lt-b span{ display:flex; align-items:center; gap:6px; background:#fff; border-radius:8px; padding:6px 11px; color:#284180; box-shadow:0 1px 3px rgba(20,30,60,.18); }
      #v3Light .lt-b i{ font-style:normal; color:#8a8f96; padding-right:6px; font-size:10px; }
      #v3Light svg{ width:14px; height:14px; flex:none; }
      #v3Light .lt-m{ position:absolute; top:calc(100% + 6px); left:0; width:236px; background:#fff; border:1px solid #e3e6ec; border-radius:12px; padding:6px; box-shadow:0 14px 34px -12px rgba(20,30,60,.45); display:none; }
      #v3Light.open .lt-m{ display:block; }
      #v3Light .lt-o{ display:flex; align-items:center; gap:9px; width:100%; border:none; background:none; border-radius:8px; padding:7px 8px; cursor:pointer; text-align:left; font:700 12.5px Lato,Arial; color:#1b2230; }
      #v3Light .lt-o:hover{ background:#f5f8fe; } #v3Light .lt-o.on{ background:#EAF4FB; color:#284180; }
      #v3Light .lt-o small{ display:block; font-weight:500; color:#646363; font-size:11px; margin-top:1px; }
      #v3Light label{ display:flex; align-items:center; gap:8px; padding:8px 8px 4px; border-top:1px solid #eef0f4; margin-top:4px; color:#4a4f59; font-weight:700; font-size:12px; }
      #v3Light input{ flex:1; accent-color:#284180; }
      #v3Light label.lt-c{ border-top:none; margin-top:0; padding-top:2px; } #v3Light label.lt-c input{ flex:none; }`;
      document.head.appendChild(st);
      el.addEventListener('click', e=>{ const o=e.target.closest('[data-l]'); if(o){ set(o.dataset.l); el.classList.remove('open'); return; } if(e.target.closest('.lt-b')) el.classList.toggle('open'); });
      el.addEventListener('change', e=>{ if(e.target.id==='v3Real'){ SCReal.set(e.target.checked); ui(); } if(e.target.id==='v3Ao'){ SCReal.ao(e.target.checked); } if(e.target.id==='v3Look' && window.SCLook){ SCLook.set(e.target.checked); } });
      el.addEventListener('input', e=>{ if(e.target.id==='v3Bright'){ S.bright=+e.target.value; pref('bright', S.bright); if(R()) R().toneMappingExposure=PRESETS[S.preset].exposure*S.bright; } });
      ['pointerdown','wheel','keydown'].forEach(t=>el.addEventListener(t, e=>e.stopPropagation()));
      document.addEventListener('pointerdown', e=>{ if(!el.contains(e.target)) el.classList.remove('open'); });
      window.addEventListener('resize', ()=>place(el));
      const ap=document.querySelector('.ed-app');                                                         // the panel opening or closing moves the bar (js/finder.js)
      if(ap && typeof MutationObserver!=='undefined') new MutationObserver(()=>{ requestAnimationFrame(()=>place(el)); setTimeout(()=>place(el), 320); }).observe(ap, { attributes:true, attributeFilter:['class'] });   // again once the bar has settled
    }
    const open=el.classList.contains('open');
    el.innerHTML=`<div class="lt-b" title="Light"><span>${svgI(S.preset)}${PRESETS[S.preset].name}</span><i>▾</i></div>
      <div class="lt-m">${ORDER.map(k=>`<button class="lt-o ${S.preset===k?'on':''}" data-l="${k}">${svgI(k)}<span>${PRESETS[k].name}<small>${NOTE[k]}</small></span></button>`).join('')}
      <label title="Exposure">Brightness <input id="v3Bright" type="range" min="0.5" max="1.6" step="0.05" value="${S.bright}"></label>
      ${window.SCReal ? `<label class="lt-c" title="Floors, skirting, doors, windows, the ceiling and the view outside (js/real3d.js)"><input type="checkbox" id="v3Real" ${SCReal.on() ? 'checked' : ''}> Room detail</label>
      <label class="lt-c" title="Soft shadow where things meet: under furniture, in corners, round the units"><input type="checkbox" id="v3Ao" ${SCReal.on() && SCReal.ao() ? 'checked' : ''} ${SCReal.on() ? '' : 'disabled'}> Soft shadows</label>
      ${window.SCLook ? `<label class="lt-c" title="Surfaces with texture, gloss and clear coats, a room's light in their reflections, polished floors that mirror the room, a soft glow round bright light (js/look3d.js)"><input type="checkbox" id="v3Look" ${SCReal.on() && SCLook.on() ? 'checked' : ''} ${SCReal.on() ? '' : 'disabled'}> Reflections and surfaces</label>` : ''}` : ''}</div>`;
    el.classList.toggle('open', open);
    place(el); requestAnimationFrame(()=>place(el));
  }
  function set(k){ if(!PRESETS[k]) return; S.preset=k; pref('preset', k); apply(SC()); ui(); }

  window.SCLight={ set, indoor, presets:()=>Object.fromEntries(ORDER.map(k=>[k, PRESETS[k].name])), current:()=>({ preset:S.preset, bright:S.bright }), brightness:v=>{ S.bright=v; pref('bright', v); if(R()) R().toneMappingExposure=PRESETS[S.preset].exposure*v; ui(); }, prepare, apply };
})();
