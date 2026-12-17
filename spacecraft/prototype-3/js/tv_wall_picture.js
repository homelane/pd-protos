/* A TV wall from a picture (PD, 12 Dec 2026: "If people share Pinterest images of TV units, the system should be able to build
   on its own and give them a referenceable system"). Drop, paste or link a picture; Claude reads it into the builder's own
   eleven layers (the same form a person uses, js/tv_wall_rules.js), then looks at its reading as the builder draws it beside the
   picture and corrects it, up to two rounds, with the rules it breaks in front of it. What comes back is cleaned to the form
   (a choice it doesn't offer or a number out of range goes to the nearest the form allows), a broken must is repaired by the
   rulebook's fit, and the wall is kept in this browser with its size and a small copy of the picture, as a reference anyone
   can open, revise or fit to another wall. Claude's reply schema and its field guide are made from the steps themselves, so
   a new control reaches Claude with no change here. Claude runs through js/claude_client.js (the page's key). */
(function(){
  const T=window.TVW, $=q=>document.querySelector(q), esc=s=>String(s).replace(/[&<>"]/g, c=>({ '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;' }[c]));
  const ROUNDS=2;
  const PIN_TIP='Pinterest doesn\'t let its pictures be fetched by their address. On the pin, right-click the picture and Copy image, then paste it here (or save it and drop the file).';   // looks at its own drawing at most twice after the first reading

  // ---------- what Claude fills: the wall in the form's own fields, made from the steps
  function layerSchema(st){
    const p={};
    st.fields.forEach(f=>{
      if(f.t==='flags'){ f.opts.forEach(([v])=>{ p[v]={ type:'boolean' }; }); return; }
      p[f.k]=f.t==='choice' ? { enum:f.opts.map(o=>o[0]) } : f.t==='num' ? { type:'number' } : { type:'string' };
    });
    return { type:'object', properties:p, required:Object.keys(p), additionalProperties:false };
  }
  function specSchema(){
    const props={};
    T.STEPS.filter(st=>!st.path).forEach(st=>{ props[st.key]=layerSchema(st); });
    T.STEPS.filter(st=>st.path).forEach(st=>{ const o=props[st.path[0]]; o.properties[st.path[1]]=layerSchema(st); o.required.push(st.path[1]); });
    return { type:'object', properties:props, required:Object.keys(props), additionalProperties:false };
  }
  const SCHEMA={ type:'object', additionalProperties:false, required:['name', 'note', 'scale', 'unsure', 'changes', 'done', 'spec'], properties:{
    name:{ type:'string', description:'A short name for this wall, at most six words, from what it is (e.g. "Walnut slats with glass towers")' },
    note:{ type:'string', description:'One line: what the wall is, layer by layer' },
    scale:{ type:'string', description:'How you judged the sizes (what you measured against)' },
    unsure:{ type:'array', items:{ type:'string' }, description:'What is in the picture that the builder cannot draw, and what you guessed' },
    changes:{ type:'array', items:{ type:'string' }, description:'On a correction round: each change you made and why. Empty on the first reading' },
    done:{ type:'boolean', description:'On a correction round: true if nothing the builder offers brings the drawing closer to the picture' },
    spec:specSchema() } };

  // ---------- Claude's guide to the form, made from the steps
  function guide(){
    const fl=f=>f.t==='choice' ? 'one of '+f.opts.map(([v, n])=>`${JSON.stringify(v)} (${n})`).join(', ')
      : f.t==='num' ? `mm, ${f.min} to ${f.max}` : f.t==='flags' ? '' : 'a finish key'+(f.none ? `, or "" for ${f.none}` : '');
    const lines=T.STEPS.map(st=>{
      const at=st.path ? st.path.join('.') : st.key;
      return `${at}: ${st.title}\n`+st.fields.map(f=>f.t==='flags' ? f.opts.map(([v, n])=>`  ${v}: true or false, ${n}`).join('\n')
        : `  ${f.k}: ${f.label}; ${fl(f)}${f.when ? `; only counts when ${String(f.when).replace(/\s+/g, ' ')} (s is this layer)` : ''}`).join('\n');
    });
    const mats=Object.keys(T.MATERIALS).map(k=>`${k} (${T.MATERIALS[k].n})`).join(', ');
    const tvs=[43, 50, 55, 65, 75, 85].map(i=>{ const z=T.TVSIZE(i); return `${i} in is ${z.w} x ${z.h}`; }).join('; ');
    return `THE FORM (every field; fill all of them, and keep the default below for any that does not apply)
${lines.join('\n')}

FINISH KEYS: ${mats}. Use the nearest key; if none is close, a colour as "#rrggbb".

DEFAULTS: ${JSON.stringify(T.DEFAULTS)}

HOW THE BUILDER PLACES THINGS
- Sizes are mm. Heights are from the floor. Across, the TV sits on the wall's middle (tv.dx moves it); the panel and the console are centred on the TV (their dx moves them).
- The panel is the board or recess behind the TV; its surface layer is its pattern, with an optional floating shelf across it. Flanks are full-height bands beside the panel or at the wall's ends. Storage is shelves, niches or towers beside the panel (gap is its distance from the panel, 0 when it butts against it), from y0 to y1.
- The console stands on the floor, a plinth, legs or floats; an open tier can sit on its top in the middle. The ceiling box (wall.soffit) drops from the ceiling over the panel or along the wall; spots hang from it.
- "front" is a teapoy (coffee table) standing in front of the wall: set it only if one is in the picture.
- "tv.screen": "home" or "stream" when the TV shows a picture (pick the closer look), "off" when it is dark.
- "props": switch on only the pieces you can see (a soundbar, a set-top box, tower speakers, plants, vases, books, a frame, a lamp, a bowl, candles); the builder places them itself.
- Screens (16:9): ${tvs}.`;
  }
  const SYSTEM=`You read photos of TV walls (the built wall behind a TV, mostly in Indian living rooms) into HomeLane's TV wall builder, which draws a wall as a front elevation from eleven layers. You are careful and literal: put in what the picture shows, not what usually goes with it, and leave a layer at none when the picture has none of it.

Judge sizes from the TV first (if there is none, from where the design leaves room for one), then a door (2100 high), a sofa's seat (about 450), the ceiling (2700 to 3000 in most Indian flats) and the wall's own proportions. The wall's width is the built wall you see, edge to edge. Read the picture straight on even if it was taken at an angle.

When something in the picture has no field (plants, art, a rug, a pattern the form does not have), pick the nearest the form offers and say so in unsure. Never invent a field or a value outside the ones listed.

${guide()}`;

  // ---------- pictures: a file, a pasted image or a link
  const P={ img:null, data:'', url:'', thumb:'', busy:false };
  function loadImage(src, cross){ return new Promise((ok, no)=>{ const i=new Image(); if(cross) i.crossOrigin='anonymous'; i.onload=()=>ok(i); i.onerror=()=>no(new Error('That picture would not load.')); i.src=src; }); }
  function shrink(img, max, q){ const k=Math.min(1, max/Math.max(img.naturalWidth, img.naturalHeight)), c=document.createElement('canvas');
    c.width=Math.round(img.naturalWidth*k); c.height=Math.round(img.naturalHeight*k); const x=c.getContext('2d'); x.fillStyle='#fff'; x.fillRect(0, 0, c.width, c.height); x.drawImage(img, 0, 0, c.width, c.height);
    return c.toDataURL('image/jpeg', q); }
  async function takeFile(file){
    if(!file || !/^image\//.test(file.type)) throw new Error('That is not a picture. Drop a JPG, PNG or WebP.');
    const url=await new Promise((ok, no)=>{ const r=new FileReader(); r.onload=()=>ok(r.result); r.onerror=()=>no(new Error('Could not read that file.')); r.readAsDataURL(file); });
    const img=await loadImage(url); P.img=img; P.url=''; P.data=shrink(img, 1568, 0.88); P.thumb=shrink(img, 420, 0.7);
  }
  async function takeUrl(u){
    u=String(u||'').trim(); if(!u) return;
    if(!/^https:\/\//i.test(u)) throw new Error('Paste a picture\'s own https address.');
    if(/pinterest\.[a-z.]+\/pin\//i.test(u) || /pin\.it\//i.test(u)) throw new Error(PIN_TIP);
    try{ const img=await loadImage(u, true); P.img=img; P.url=''; P.data=shrink(img, 1568, 0.88); P.thumb=shrink(img, 420, 0.7); }   // a site that allows it: a copy here
    catch(e){
      if(/pinimg\.com|pinterest\./i.test(u)) throw new Error(PIN_TIP);   // Pinterest lets neither this page copy its pictures nor Claude fetch them (robots.txt)
      const img=await loadImage(u, false); P.img=img; P.data=''; P.url=u; P.thumb=u; }   // otherwise Claude fetches it, and the wall keeps the link
  }
  const imageBlock=()=>P.data ? { type:'image', source:{ type:'base64', media_type:'image/jpeg', data:P.data.split(',')[1] } } : { type:'image', source:{ type:'url', url:P.url } };

  // the builder's drawing of a wall as a picture, for Claude to compare
  async function drawing(spec){
    const svg=(window.TVW_DRAW||TVW_UI.draw)(spec), src='data:image/svg+xml;charset=utf-8,'+encodeURIComponent(svg);
    const img=await loadImage(src), W=1400, k=W/img.naturalWidth || 1, c=document.createElement('canvas');
    c.width=W; c.height=Math.round((img.naturalHeight||875)*k); const x=c.getContext('2d'); x.fillStyle='#fff'; x.fillRect(0, 0, c.width, c.height); x.drawImage(img, 0, 0, c.width, c.height);
    return c.toDataURL('image/jpeg', 0.85).split(',')[1];
  }

  // ---------- the reading
  const log=(t, cls)=>{ const ol=$('#piclog'); if(ol) ol.insertAdjacentHTML('beforeend', `<li${cls ? ` class="${cls}"` : ''}>${esc(t)}</li>`); };
  const tok=u=>(u.input_tokens||0)+(u.output_tokens||0)+(u.cache_read_input_tokens||0)+(u.cache_creation_input_tokens||0);
  const musts=spec=>T.check(spec).filter(r=>!r.ok && r.level==='must');
  // the reading itself, with no page of its own (the builder's panel below, and the canvas's From a photo, js/tv_wall_photo.js):
  // pic is { data (a JPEG data URL) or url }; io.log(text, cls) and io.show(spec) report as it goes. Returns
  // { name, note, scale, unsure, spec, used } with the spec cleaned to the form and any broken must repaired by the rulebook's fit
  async function readPhoto(pic, hint, io){
    io=io||{}; const log=io.log||(()=>{}), show=io.show||(()=>{});
    const img=pic.data ? { type:'image', source:{ type:'base64', media_type:'image/jpeg', data:pic.data.split(',')[1] } } : { type:'image', source:{ type:'url', url:pic.url } };
    const messages=[{ role:'user', content:[img, { type:'text', text:'Read this picture into the builder.'+(hint ? ' The person who shared it adds: '+hint : '') }] }];
    let used=0, res, spec, out, unsure=[];
    log('Claude is reading the picture…');
      res=await SCClaude.json({ system:SYSTEM, messages, schema:SCHEMA, effort:'high', maxTokens:16000 });
      used+=tok(res.usage); out=res.data; spec=T.clean(out.spec); unsure=out.unsure||[];
      log(`Read: ${out.note}`); show(spec);
      for(let r=1;r<=ROUNDS;r++){
        const broken=musts(spec);
        log(`Round ${r}: comparing its drawing with the picture…`);
        messages.push({ role:'assistant', content:res.content });
        messages.push({ role:'user', content:[
          { type:'text', text:`This is your reading as the builder draws it: a front elevation to scale, dimension lines in mm, a dashed outline in front for a teapoy. ${broken.length ? 'Rules it breaks that must hold: '+broken.map(b=>b.text+' ('+b.why+')').join('; ')+'.' : 'It breaks no rule that must hold.'}` },
          { type:'image', source:{ type:'base64', media_type:'image/jpeg', data:await drawing(spec) } },
          { type:'text', text:'Compare it with the picture layer by layer: the wall\'s proportions, the panel\'s size against the TV, heights, shapes, patterns, what is lit, finishes and colours, and anything missing or extra. Return the whole corrected wall in spec, each correction in changes, and done true if nothing the builder offers brings it closer.' } ] });
        res=await SCClaude.json({ system:SYSTEM, messages, schema:SCHEMA, effort:'medium', maxTokens:16000 });
        used+=tok(res.usage); out={ ...out, ...res.data, name:out.name }; spec=T.clean(res.data.spec); unsure=res.data.unsure||unsure;
        (res.data.changes||[]).forEach(c=>log('  '+c)); if(!(res.data.changes||[]).length) log('  No changes.');
        show(spec);
        if(res.data.done && !musts(spec).length) break;
      }
      // a must still broken: the rulebook's fit repairs it at the wall's own size
      if(musts(spec).length){ const f=T.fit(spec, spec.wall.w, spec.wall.h); spec=f.spec; f.changes.forEach(c=>log('Repaired by rule: '+c.text)); f.notes.forEach(n=>log('Repaired by rule: '+n)); if(f.broken.length) log('Still broken: '+f.broken.join(', '), 'err'); }
      return { name:(out.name||'From a picture').trim(), note:out.note, scale:out.scale, unsure, spec, used };
  }
  async function read(){
    if(P.busy) return; if(!P.data && !P.url){ log('Add a picture first.', 'err'); return; }
    P.busy=true; $('#picgo').disabled=true; $('#piclog').innerHTML='';
    try{
      const got=await readPhoto(P, ($('#pichint').value||'').trim(), { log, show }), spec=got.spec, unsure=got.unsure, out=got;
      const names=TVW_UI.saved().map(w=>w.name); let name=got.name; if(names.includes(name)) name+=' '+new Date().toLocaleTimeString([], { hour:'2-digit', minute:'2-digit' });
      const rec={ name, from:'a picture', by:'claude', spec, photo:P.thumb, note:out.note, unsure, scale:out.scale };
      if(!TVW_UI.keep(rec)) log('This browser\'s store is full: the wall opens but is not kept. Delete some saved walls.', 'err');
      log(`Done. Claude used about ${Math.round(got.used/1000)}k tokens. Kept as "${name}", at ${spec.wall.w} × ${spec.wall.h} mm.`);
      setTimeout(()=>{ close(); TVW_UI.start('revise', { id:name, by:'Claude, from your picture', note:out.note, unsure, photo:P.thumb, spec }); TVW_UI.S.name=name; TVW_UI.render(); TVW_UI.toast('Read from the picture and kept. Revise it, or fit it to another wall.'); }, 900);
    }catch(e){ const m=SCClaude.explain(e); log(/media_download_failed|robots\.txt/.test(m) ? 'That site doesn\'t let Claude fetch its pictures by address. Copy the picture itself and paste it here, or save it and drop the file.' : m, 'err'); }
    finally{ P.busy=false; const b=$('#picgo'); if(b) b.disabled=false; }
  }
  function show(spec){ const el=$('#picdraw'); if(el) el.innerHTML=TVW_UI.draw(spec, { thumb:true }); }

  // ---------- the panel
  function open(){
    const b=$('#picbox');
    if(!window.SCClaude){ b.innerHTML='<p class="bad">Claude is not loaded on this page.</p>'; b.hidden=false; return; }
    if(!SCClaude.hasKey()){ b.innerHTML=`<div class="gh"><b>A TV wall from a picture</b><button data-a="close">Close</button></div>${SCClaude.keyFormHTML('pickey')}`; b.hidden=false;
      SCClaude.wireKeyForm($('#pickey'), ok=>{ if(ok) open(); }); b.querySelector('[data-a=close]').onclick=close; return; }
    b.innerHTML=`<div class="gh"><b>A TV wall from a picture</b><button data-a="close">Close</button></div>
      <p class="meta">Drop or paste a picture of a TV wall (from Pinterest: right-click the picture, Copy image, then paste here). Claude reads it into the same ten layers you build with, compares its drawing with the picture and corrects it, then keeps it in this browser with its size, to revise or fit to another wall. Each picture is a few Claude calls on the page's key.</p>
      <div class="drop" id="picdrop">Drop a picture here, paste it, or <u>choose a file</u><input id="picfile" type="file" accept="image/*" hidden></div>
      <div class="f"><label>Or its address</label><input id="picurl" type="url" placeholder="https://i.pinimg.com/…/picture.jpg"></div>
      <div class="f"><label>Anything Claude should know (optional)</label><input id="pichint" type="text" placeholder="e.g. the wall is about 12 ft wide; ignore the sofa"></div>
      <div class="nav"><span class="sp"></span><button id="picgo" class="pri" disabled>Read it</button></div>
      <div class="prev"><div id="picimg"></div><div id="picdraw"></div></div>
      <ol class="log" id="piclog"></ol>`;
    b.hidden=false;
    const ready=()=>{ $('#picimg').innerHTML=P.thumb ? `<img src="${esc(P.data || P.url)}" alt="The picture">` : ''; $('#picgo').disabled=!(P.data || P.url); $('#piclog').innerHTML=''; $('#picdraw').innerHTML=''; };
    const fail=e=>{ $('#piclog').innerHTML=''; log(e.message||String(e), 'err'); };
    const drop=$('#picdrop'), file=$('#picfile');
    drop.onclick=()=>file.click(); file.onchange=()=>takeFile(file.files[0]).then(ready, fail);
    drop.ondragover=e=>{ e.preventDefault(); drop.classList.add('over'); }; drop.ondragleave=()=>drop.classList.remove('over');
    drop.ondrop=e=>{ e.preventDefault(); drop.classList.remove('over'); const f=e.dataTransfer.files[0]; if(f) takeFile(f).then(ready, fail); else takeUrl(e.dataTransfer.getData('text/uri-list')||e.dataTransfer.getData('text')).then(ready, fail); };
    $('#picurl').onchange=e=>takeUrl(e.target.value).then(ready, fail);
    $('#picgo').onclick=read; b.querySelector('[data-a=close]').onclick=close;
    P.img=null; P.data=''; P.url=''; P.thumb='';
  }
  function close(){ $('#picbox').hidden=true; }
  document.addEventListener('paste', e=>{
    if(!$('#picbox') || $('#picbox').hidden || P.busy) return; const items=[...(e.clipboardData||{}).items||[]], im=items.find(i=>/^image\//.test(i.type));
    const ready=()=>{ $('#picimg').innerHTML=`<img src="${esc(P.data || P.url)}" alt="The picture">`; $('#picgo').disabled=false; $('#piclog').innerHTML=''; $('#picdraw').innerHTML=''; };
    if(im){ e.preventDefault(); takeFile(im.getAsFile()).then(ready, er=>log(er.message, 'err')); return; }
    const t=(e.clipboardData.getData('text')||'').trim(); if(/^https:\/\//.test(t) && document.activeElement!==$('#pichint')){ e.preventDefault(); $('#picurl').value=t; takeUrl(t).then(ready, er=>{ $('#piclog').innerHTML=''; log(er.message, 'err'); }); }
  });
  document.addEventListener('DOMContentLoaded', ()=>{ const b=$('#picture'); if(b) b.onclick=open; });
  // a file handed in from elsewhere (a test, or another page): loaded as if dropped
  async function useFile(file){ await takeFile(file); $('#picimg').innerHTML=`<img src="${esc(P.data)}" alt="The picture">`; $('#picgo').disabled=false; $('#piclog').innerHTML=''; $('#picdraw').innerHTML=''; }
  window.TVW_PIC={ SCHEMA, SYSTEM, read, open, useFile, readPhoto, takeFile:f=>takeFile(f).then(()=>({ data:P.data, url:P.url, thumb:P.thumb })), takeUrl:u=>takeUrl(u).then(()=>({ data:P.data, url:P.url, thumb:P.thumb })) };
})();
