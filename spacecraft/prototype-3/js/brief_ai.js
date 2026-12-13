/* ===================== SpaceCraft Canvas: the brief from what the family said =====================
   PD, 21 Oct 2026: "use AI's help to put together the different cues in the room based on different kinds of input".
   At the top of the Brief window: paste the call notes or a WhatsApp chat, or write it in your own words, and add photos
   of homes they liked (screenshots, Pinterest, the site). Claude reads them into the brief the design follows, in the
   fields the design rules read (docs/07_space_rules.md section 12): the budget, who lives here and how, the feel they
   want and what to avoid, the must-haves, a kitchen, wardrobe and TV look from the catalogue's (never a white one),
   the decor services they asked for, the appliances and how the wardrobes are filled. Only what was said or shown:
   what nothing supports stays empty. Then one click designs the home from it (the design reveal).
   The notes are kept with the home (customer.briefNotes) to add to later; the photos only for this session.
   Loaded after js/homes.js (it wraps openBrief) and js/kitchen_styles.js; uses js/claude_client.js. */
(function(){
  if(typeof window.openBrief!=='function') return;
  const esc=s=>String(s==null?'':s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const clean=(s,n)=>String(s==null?'':s).replace(/[<>&"]/g,'').replace(/\s+/g,' ').trim().slice(0,n||160);   // what Claude wrote goes into pages as text
  const list=(a,n)=>(Array.isArray(a)?a:[]).map(x=>clean(x)).filter(Boolean).slice(0,n||12);
  const lakh=n=>'₹'+String(Math.round(n/1e4)/10).replace(/\.0$/,'')+'L';
  const toast=(h,ms)=>{ if(window.SCHomes && SCHomes.toast) SCHomes.toast(h,ms); };
  const locked=()=>!!(window.SCLock && SCLock.locked && SCLock.locked());
  const MAX_PHOTOS=6;
  const S={ photos:{}, busy:false, status:'', err:'', made:null };            // photos by home, for this session
  const homeKey=()=>(window.SC_PROJECT && SC_PROJECT.key) || (currentCustomer && currentCustomer.__key) || 'home';
  const photos=()=>S.photos[homeKey()] || (S.photos[homeKey()]=[]);

  /* ---------------- what Claude chooses from ---------------- */
  const looks=room=>(window.SCStyles && SCStyles.list ? SCStyles.list(room) : []).filter(s=>!(SCStyles.isWhite && SCStyles.isWhite(s)));
  const lookLines=room=>looks(room).map(s=>`${s.id}: ${s.name}${(s.moods||[]).length?` (${s.moods.join(', ')})`:''}`).join('\n') || '(none)';
  const planLines=()=>{ try{ return layer.find('.room').filter(r=>r.getAttr('rtype')!=='shaft').map(r=>`${r.getAttr('roomLabel')||'Room'} (${r.getAttr('rtype')||'room'}, about ${Math.round(r.width()*r.height()/(FT*FT))} sq ft)`).join('; ') || 'no plan yet'; }catch(e){ return 'no plan yet'; } };
  const SCOPE={ anyOf:[{ type:'null' }, { type:'array', items:{ type:'string' } }], description:"Where they asked for it: ['all'], ['bedrooms'], ['dry'], ['master'], or room names from the plan; null when they did not ask for it." };
  const LOOK=ids=>({ anyOf:[{ type:'null' }, { type:'string', enum:ids.length?ids:['none'] }] });
  function schema(){
    const str={ type:'string' }, arr=(items, description)=>({ type:'array', items, description });
    return { type:'object', additionalProperties:false,
      required:['household','budget_said','budget_inr','move_in','head','lead','lifestyle','style_words','avoid','must_haves','kitchen_look','wardrobe_look','tv_look','decor','curtain_looks','appliances','hob_burners','internals','persona_mix','ask_next'],
      properties:{
        household:{ type:'string', description:'Who lives here, in a few words (two adults, a six-year-old, a parent who visits); "" if not said.' },
        budget_said:{ type:'string', description:'The budget for the interiors in their words, or "not said".' },
        budget_inr:{ anyOf:[{ type:'integer' }, { type:'null' }], description:'That budget in rupees (the top of a range); null if not said.' },
        move_in:{ type:'string', description:'When they want to move in, as said; "" if not said.' },
        head:{ type:'string', description:'One line for the designer: who they are and what the home is for.' },
        lead:{ type:'string', description:'Two sentences more, in plain words.' },
        lifestyle:arr(str, 'How they live, a few words each: cooking, work from home, guests, children, pets, prayer, storage.'),
        style_words:arr(str, 'The feel they want, in their words or read from their photos, a few words each (warm wood, sage green, no clutter).'),
        avoid:arr(str, 'What they do not want.'),
        must_haves:arr(str, 'What the home must have, in plain words (a puja unit, a study table, a shoe rack, a crockery unit).'),
        kitchen_look:LOOK(looks('kitchen').map(s=>s.id)), wardrobe_look:LOOK(looks('wardrobe').map(s=>s.id)), tv_look:LOOK(looks('tv').map(s=>s.id)),
        decor:{ type:'object', additionalProperties:false, required:['falseCeiling','lighting','wallpaper','painting','curtains'],
          properties:{ falseCeiling:SCOPE, lighting:SCOPE, wallpaper:SCOPE, painting:SCOPE, curtains:SCOPE } },
        curtain_looks:arr({ type:'object', additionalProperties:false, required:['room','look'], properties:{ room:{ type:'string', description:"a room name from the plan, or 'master'" },
          look:{ type:'string', enum:['sheer','blackout','eyelet','pleat','roman','roller'] } } }, 'A curtain or blind look they asked for in a room (blackout for a child who naps); empty if not said.'),
        appliances:arr({ type:'string', enum:['hob','induction','chimney','oven','microwave','otg','fridge'] }, 'Appliances they want HomeLane to supply; empty if not said.'),
        hob_burners:{ anyOf:[{ type:'integer' }, { type:'null' }], description:'How many burners they asked for on the hob (2 to 5); null if not said.' },
        internals:arr({ type:'string', enum:['drawers','hanging','longHang','shelves'] }, 'How they want the wardrobes filled, most wanted first; empty if not said.'),
        persona_mix:{ type:'object', additionalProperties:false, required:['saver','analyst','visionary','sprinter'], description:'How the family decides and spends, as shares that add up to 1, read from how they talked.',
          properties:{ saver:{ type:'number', description:'watches every rupee, wants it to last' }, analyst:{ type:'number', description:'compares, asks why, wants the facts' },
            visionary:{ type:'number', description:'wants it to look special' }, sprinter:{ type:'number', description:'wants it done fast and simply' } } },
        ask_next:arr(str, 'Up to three questions the designer should still ask that would change the design or the price.'),
      } };
  }
  const SYSTEM=`You turn what a HomeLane designer learned about a family (call notes, a chat, their own words, photos of homes they like) into the brief SpaceCraft designs their home from.
Record only what was said or shown. Never invent a budget, a family member, a date or a must-have: leave a field empty or null when nothing supports it.
Customers never choose materials, finishes or hardware by name: read the feel from their words and photos, and pick a kitchen, wardrobe or TV look from the lists only when their words or photos point to it. The lists hold no white looks; never describe white as what they want unless they said so. Say nothing about brands.
Decor services (false ceiling, lighting, wallpaper, designer paint, curtains) only where they asked for them. Plain words, short, no em dashes.`;

  /* ---------------- photos ---------------- */
  function shrink(file){
    return new Promise((res,rej)=>{ const url=URL.createObjectURL(file), im=new Image();
      im.onload=()=>{ const k=Math.min(1, 1024/Math.max(im.naturalWidth, im.naturalHeight)), c=document.createElement('canvas'); c.width=Math.round(im.naturalWidth*k); c.height=Math.round(im.naturalHeight*k);
        const x=c.getContext('2d'); x.fillStyle='#fff'; x.fillRect(0,0,c.width,c.height); x.drawImage(im,0,0,c.width,c.height); URL.revokeObjectURL(url);
        res({ name:file.name||'photo', url:c.toDataURL('image/jpeg', 0.82) }); };
      im.onerror=()=>{ URL.revokeObjectURL(url); rej(new Error('not an image')); }; im.src=url; });
  }

  /* ---------------- ask Claude ---------------- */
  async function make(text){
    const c=currentCustomer; if(!c || S.busy) return;
    if(!window.SCClaude || !SCClaude.hasKey()){ S.err='Claude is not connected to this SpaceCraft.'; render(); return; }
    const P=photos();
    if(!text.trim() && !P.length){ S.err='Write or paste what the family told you, or add a photo.'; render(); return; }
    S.busy=true; S.err=''; S.status=P.length ? `Reading the notes and ${P.length} photo${P.length>1?'s':''}…` : 'Reading the notes…'; render();
    try{
      const content=[{ type:'text', text:`The home: ${planLines()}.\n\nKitchen looks (id: name, mood):\n${lookLines('kitchen')}\n\nWardrobe looks:\n${lookLines('wardrobe')}\n\nTV unit looks:\n${lookLines('tv')}` },
        { type:'text', text:`What the designer learned:\n${text.trim() || '(no notes: only the photos below)'}` }];
      P.forEach((p,i)=>{ content.push({ type:'text', text:`Photo ${i+1} the family shared (${p.name}):` }); content.push({ type:'image', source:{ type:'base64', media_type:'image/jpeg', data:p.url.split(',')[1] } }); });
      content.push({ type:'text', text:'Write the brief.' });
      const res=await SCClaude.json({ system:SYSTEM, messages:[{ role:'user', content }], schema:schema(), effort:'medium', maxTokens:6000 });
      const d=res.data||{};
      apply(c, d, text, P.length);
      S.made={ at:Date.now(), key:homeKey() }; S.status='';
      if(window.SCHomes && SCHomes.changed) SCHomes.changed();
      toast('The brief is made from your notes. <b>Design the home from it</b> in the Brief, or keep adding to it.', 7000);
    }catch(err){ S.err=window.SCClaude ? SCClaude.explain(err) : String(err.message||err); S.status=''; }
    S.busy=false;
    if(document.getElementById('briefModal')) window.openBrief(); else render();
  }

  /* ---------------- the brief onto the customer ---------------- */
  function apply(c, d, notes, nPhotos){
    const s=Object.assign({}, c.signals||{}), was=+s.budgetPeak||0, bi=document.getElementById('budgetInput');
    const typed=bi ? parseInt(String(bi.value||'').replace(/\D/g,''),10)||0 : 0;
    const said=Number.isInteger(d.budget_inr) && d.budget_inr>=100000 ? d.budget_inr : 0;
    const beds=(window.HL_BEDROOMS && HL_BEDROOMS()) || 0;
    if(said){ s.budgetPeak=said; s.budgetFrom='brief'; }
    else if(typed || was){ s.budgetPeak=typed || was; s.budgetFrom=s.budgetFrom==='designer' || (typed && typed!==was) ? 'designer' : (s.budgetFrom || 'assumed'); }
    else { s.budgetPeak=(window.HL_BASELINE_BUDGET||{})[Math.max(1,Math.min(5,beds||3))] || 1200000; s.budgetFrom='assumed'; }
    const words=list(d.style_words), avoid=list(d.avoid), must=list(d.must_haves), life=list(d.lifestyle);
    s.stylePrefs=words; s.mustHaves=must; if(avoid.length) s.avoid=avoid; else delete s.avoid;
    const ok=(room, id)=>id && looks(room).some(x=>x.id===id) ? id : null;            // a look from the list, never a white one
    const k=ok('kitchen', d.kitchen_look), w=ok('wardrobe', d.wardrobe_look), t=ok('tv', d.tv_look), styles={};
    if(k) styles.kitchen=k; if(w) styles.wardrobe={ '*':w }; if(t) styles.tv={ '*':t };
    if(Object.keys(styles).length) s.styles=styles; else delete s.styles;
    const scope=v=>{ const a=list(v, 8); if(!a.length) return null; const one=a.length===1 && ['all','bedrooms','dry','master'].includes(a[0].toLowerCase()) ? a[0].toLowerCase() : null; return one || a; };
    const decor={}; ['falseCeiling','lighting','wallpaper','painting','curtains'].forEach(f=>{ const v=scope((d.decor||{})[f]); if(v) decor[f]=v; });
    const CL={}; (Array.isArray(d.curtain_looks)?d.curtain_looks:[]).slice(0,6).forEach(x=>{ const r=clean(x&&x.room, 40), l=x&&x.look;
      if(r && ['sheer','blackout','eyelet','pleat','roman','roller'].includes(l)) CL[r.toLowerCase()==='master' ? 'master' : r]={ look:l }; });
    if(Object.keys(CL).length){ decor.curtainLook=CL; if(!decor.curtains) decor.curtains=Object.keys(CL); }
    s.decor=decor;
    const app=list(d.appliances, 7), inner=list(d.internals, 4);
    if(app.length) s.appliances=app; else delete s.appliances;
    if(Number.isInteger(d.hob_burners) && d.hob_burners>=1 && d.hob_burners<=6) s.hobBurners=d.hob_burners; else delete s.hobBurners;   // "a 3-burner hob" got the budget's 5-burner (21 Oct 2026)
    if(inner.length) s.internals=inner; else delete s.internals;
    s.wants=s.wants||[];
    s.derived='notes';                                                                 // not the baseline any more (js/brain.js)
    c.signals=s;
    const mix=d.persona_mix||{}, M=['visionary','saver','analyst','sprinter'], tot=M.reduce((a,x)=>a+Math.max(0,+mix[x]||0),0);
    c.persona=tot>0 ? Object.fromEntries(M.filter(x=>+mix[x]>0).map(x=>[x, Math.round(Math.max(0,+mix[x])/tot*100)/100])) : (window.HL_PERSONA_FOR_BUDGET ? HL_PERSONA_FOR_BUDGET(s.budgetPeak) : { analyst:0.5, saver:0.5 });
    const nm=(room, id)=>{ const x=id && SCStyles.get && SCStyles.get(id); return x ? x.name : null; };
    const named=[k && `kitchen: ${nm('kitchen',k)}`, w && `wardrobes: ${nm('wardrobe',w)}`, t && `TV unit: ${nm('tv',t)}`].filter(Boolean);
    const budgetLine = said ? `${clean(d.budget_said) || lakh(said)} (${lakh(said)}, from the notes)`
      : s.budgetFrom==='designer' ? `${lakh(s.budgetPeak)} (set by the designer; not said in the notes)` : `${lakh(s.budgetPeak)} (assumed: not said in the notes; change it in the panel)`;
    c.brief=Object.assign({}, c.brief||{}, {
      Budget:[budgetLine],
      Lifestyle:[clean(d.household), ...life, clean(d.move_in) ? `Moving in: ${clean(d.move_in)}` : null].filter(Boolean),
      NonNegotiables:must,
      Style:[words.length ? words.join(', ') : 'No look said yet', named.length ? 'Looks picked: '+named.join('; ') : null, avoid.length ? 'Avoid: '+avoid.join(', ') : null].filter(Boolean) });
    c.purpose={ head:clean(d.head, 240) || `${c.name}'s home`, lead:clean(d.lead, 480), points:[] };
    c.salesCall=Object.assign({}, c.salesCall||{}, { budget:said ? (clean(d.budget_said) || lakh(said)) : (c.salesCall||{}).budget || 'not said', occupants:clean(d.household), notes:life.join(', ') });
    c.transcript={ title:'What the designer was told', by:nPhotos ? `notes and ${nPhotos} photo${nPhotos>1?'s':''}` : 'notes', text:esc(notes||'(photos only)').replace(/\n/g,'<br>') };
    c.briefNotes={ text:String(notes||''), photos:nPhotos||0, at:new Date().toISOString().slice(0,19), askNext:list(d.ask_next, 3), looks:named };
    if(c.salesforce && c.salesforce.intent && /add the budget|New project/i.test(c.salesforce.intent)) c.salesforce.intent=clean(d.head) || c.salesforce.intent;
    if(window.SCHomes && SCHomes.setBudget) SCHomes.setBudget(s.budgetPeak);
    // a home with nothing designed yet takes the brief's grade and finish at once; a design on the canvas waits for
    // "Design the home from it", so nothing the designer did changes unasked
    const units=layer.find('.modular').length + layer.find('.sku').length;
    if(!units && !locked() && typeof selectCustomer==='function' && c.__key) selectCustomer(c.__key);
  }

  /* ---------------- design from it ---------------- */
  function designFromBrief(){
    const close=()=>{ const m=document.getElementById('briefModal'); if(m) m.remove(); };
    if(locked()){ const L=SCLock.current ? SCLock.current() : null; toast(`Quotation v${L ? L.version : ''} is locked. Unlock it first to design this home again.`, 6000); return; }
    if(!layer.find('.room').length){ close(); toast('Get the plan first: <b>Plan</b> to upload it, <b>Homes</b> for one done before, or <b>Room</b> to draw it. Then design it from the brief.', 8000); return; }
    if(window.PLAN_STATE && PLAN_STATE.status!=='final'){ close(); toast('Finalize the floor plan first (<b>Draft plan</b> in the top bar, then <b>Finalize plan</b>). Then design it from the brief.', 8000);
      if(window.PlanStage && PlanStage.open) PlanStage.open(); return; }
    if((layer.find('.modular').length || layer.find('.sku').length) && !confirm('Design the home again from this brief? The design on the canvas is replaced.')) return;
    close(); if(typeof designReveal==='function') designReveal();
  }

  /* ---------------- the section at the top of the Brief ---------------- */
  const CSS=`
#briefModal .bai{ background:linear-gradient(180deg,#f5f8fd,#fff); border:1px solid #dfe7f3; border-radius:14px; padding:16px 18px; margin-bottom:6px; }
#briefModal .bai-h{ font-weight:800; font-size:14px; color:#284180; }
#briefModal .bai-sub{ font-size:12.5px; color:#646363; margin-top:3px; line-height:1.45; }
#briefModal .bai textarea{ width:100%; box-sizing:border-box; margin-top:10px; border:1px solid #d8dade; border-radius:10px; padding:10px 12px; font:500 13px/1.5 Inter,Arial; color:#1c1e24; resize:vertical; min-height:96px; }
#briefModal .bai textarea:focus{ outline:none; border-color:#284180; box-shadow:0 0 0 3px rgba(40,65,128,.14); }
#briefModal .bai-ph{ display:flex; flex-wrap:wrap; gap:8px; margin-top:10px; align-items:center; }
#briefModal .bai-th{ position:relative; width:64px; height:64px; border-radius:9px; overflow:hidden; border:1px solid #e1e4ea; background:#f4f5f7; }
#briefModal .bai-th img{ width:100%; height:100%; object-fit:cover; display:block; }
#briefModal .bai-th button{ position:absolute; top:2px; right:2px; width:20px; height:20px; border:none; border-radius:50%; background:rgba(20,22,26,.65); color:#fff; font:800 11px Arial; cursor:pointer; line-height:20px; padding:0; }
#briefModal .bai-add{ display:inline-flex; align-items:center; gap:6px; height:38px; padding:0 12px; border:1px dashed #b9c6de; border-radius:9px; color:#284180; font:700 12px Inter,Arial; cursor:pointer; background:#fff; }
#briefModal .bai-row{ display:flex; align-items:center; gap:12px; margin-top:12px; flex-wrap:wrap; }
#briefModal .bai-go{ border:none; background:#284180; color:#fff; border-radius:9px; padding:10px 16px; font:800 13px Inter,Arial; cursor:pointer; }
#briefModal .bai-go:disabled{ opacity:.6; cursor:default; }
#briefModal .bai-design{ border:none; background:#E71C24; color:#fff; border-radius:9px; padding:10px 16px; font:800 13px Inter,Arial; cursor:pointer; }
#briefModal .bai-st{ font-size:12.5px; color:#646363; display:inline-flex; align-items:center; gap:8px; }
#briefModal .bai-err{ font-size:12.5px; color:#b3261e; }
#briefModal .bai-spin{ width:14px; height:14px; border-radius:50%; border:2px solid #cdd8ee; border-top-color:#284180; animation:baiSpin .8s linear infinite; }
@keyframes baiSpin{ to{ transform:rotate(360deg); } }
#briefModal .bai-done{ margin-top:12px; padding:12px 14px; border-radius:11px; background:#fff; border:1px solid #e6e9ef; }
#briefModal .bai-done b{ color:#284180; }
#briefModal .bai-q{ margin:8px 0 0; padding-left:18px; font-size:12.5px; color:#33363d; line-height:1.5; }
@media (max-width:640px){ #briefModal .bai{ padding:14px; } }`;
  function sectionHTML(c){
    const N=c.briefNotes||{}, P=photos(), made=!!(c.signals && c.signals.derived==='notes');
    const done = made ? `<div class="bai-done"><div style="font-size:12.5px;color:#33363d">The brief below is made from ${N.photos ? `the notes and ${N.photos} photo${N.photos>1?'s':''}` : 'the notes'}${N.at ? `, ${esc(N.at.replace('T',' ').slice(0,16))}` : ''}. Add more and make it again whenever the family says more.</div>
        ${(N.askNext||[]).length ? `<div style="margin-top:8px;font-size:12px;font-weight:700;color:#646363">Still worth asking</div><ul class="bai-q">${N.askNext.map(q=>`<li>${esc(q)}</li>`).join('')}</ul>` : ''}
        <div class="bai-row"><button class="bai-design" data-bai="design">✨ Design the home from this brief</button></div></div>` : '';
    return `<div class="bai"><style>${CSS}</style>
      <div class="bai-h">${made ? 'What the family told you' : '✨ Tell SpaceCraft about the family'}</div>
      <div class="bai-sub">Paste the call notes or a WhatsApp chat, or write it in your own words: who lives here, the budget, how they live, what they love and want to avoid, the must-haves. Add photos of homes they liked. Claude writes the brief the design follows.</div>
      <textarea id="baiText" placeholder="e.g. Couple in their 30s, a 5-year-old, his mother visits often. Budget around 14 lakh. Both work from home. They cook a lot, want a puja unit and lots of storage. They like warm wood and sage green, nothing glossy or dark.">${esc(N.text||'')}</textarea>
      <div class="bai-ph">${P.map((p,i)=>`<div class="bai-th" title="${esc(p.name)}"><img src="${p.url}" alt=""><button data-bai="rm" data-i="${i}" title="Remove">✕</button></div>`).join('')}
        ${P.length<MAX_PHOTOS ? `<label class="bai-add">+ Photos<input type="file" accept="image/png,image/jpeg,image/webp" multiple style="display:none" id="baiFiles"></label>` : ''}</div>
      <div class="bai-row"><button class="bai-go" data-bai="make" ${S.busy?'disabled':''}>${S.busy ? 'Making the brief…' : made ? '✨ Make the brief again' : '✨ Make the brief'}</button>
        ${S.busy ? `<span class="bai-st"><span class="bai-spin"></span>${esc(S.status)}</span>` : ''}${S.err ? `<span class="bai-err">${esc(S.err)}</span>` : ''}</div>
      ${done}</div>`;
  }
  function render(){
    const m=document.getElementById('briefModal'), body=m && m.querySelector('.b-body'); if(!body || !currentCustomer) return;
    const old=body.querySelector('.bai'), typing=old && old.querySelector('#baiText'), keep=typing ? typing.value : null;
    const box=document.createElement('div'); box.innerHTML=sectionHTML(currentCustomer); const el=box.firstElementChild;
    if(old) old.replaceWith(el); else body.insertBefore(el, body.firstChild);
    const ta=el.querySelector('#baiText'); if(keep!=null) ta.value=keep;
    ta.addEventListener('keydown', e=>e.stopPropagation());                            // the canvas's own keys (delete, tools) stay out of the notes
    const files=el.querySelector('#baiFiles');
    if(files) files.onchange=async()=>{ const P=photos(), keepText=ta.value;
      for(const f of [...files.files].slice(0, MAX_PHOTOS-P.length)){ try{ P.push(await shrink(f)); }catch(e){ S.err=`${f.name}: not an image`; } }
      render(); const t=document.querySelector('#briefModal #baiText'); if(t) t.value=keepText; };
    el.addEventListener('click', e=>{ const b=e.target.closest('[data-bai]'); if(!b) return; const a=b.dataset.bai;
      if(a==='make') make(ta.value);
      else if(a==='rm'){ const keepText=ta.value; photos().splice(+b.dataset.i, 1); render(); const t=document.querySelector('#briefModal #baiText'); if(t) t.value=keepText; }
      else if(a==='design') designFromBrief(); });
  }
  const _open=window.openBrief;
  window.openBrief=function(){ const r=_open.apply(this, arguments); try{ render(); }catch(e){ console.warn('[brief] notes', e); } return r; };
  window.SCBriefAI={ make, apply, design:designFromBrief, schema, render };
})();
