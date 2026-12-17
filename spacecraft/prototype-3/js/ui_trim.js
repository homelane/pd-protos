/* ===================== SpaceCraft v3: the canvas trimmed (PD, 14 Dec 2026) =====================
   PD: "let's just look at the UI of the entire spacecraft tool and see what's looking useless. For example, ideas for this
   home right now are looking completely useless. Never used it. We should make sure that everything that we've put here is
   actually used and clicked, right? A lot of things are just unnecessary." Then, on the audit: "go ahead with the
   recommendations ... It's okay to actually add back buttons that we actually missed, instead of just limiting what we kill."

   Each cut is one line below, with why. The code behind each stays (the chat, agents and other pages still use it); to bring
   a control back, take its line out. Loaded last, after every script that adds these controls. */
(function(){
  if(window.SC_HEADLESS) return;
  const CUT=[
    // 1. Ideas for this home: two catalogue TV walls and "Ask Claude for more ideas"; never used (PD), the TV wall's own buttons do it
    '#scIdeas',
    // 2. the 3D card's "◐ Finish": the first prototype's seven colours again (3)
    'button[data-e3="open"][data-v="fin"]',
    // 3. the seven colours in a unit's panel (White, Ivory, Warm, Walnut, Sage, Celestial, Graphite): the first prototype's
    //    palette, not catalogue shades; it showed Walnut on a Natural Oak unit and offered white. Change the shade stays.
    '#prop .prop-row:has(button[onclick^="setModuleFinish"])',
    // 4. the three TV wall chips in the top bar: they now sit in the TV wall's own panel (below)
    '#scComposeChip', '#scTvwChip', '#scTvwEdChip',
    // 5. Save: every change saves itself; Cmd/Ctrl+S still saves now
    '#scSaveBtn', 'button[title^="Save this home to Homes done"]',
    // 6. the Catalogue menu (V1 or V2): SpaceCraft goes to V3 only (PD, 14 Dec 2026); ?catalogue= still works for one page
    '#scCatBtn',
    // 7. Space plan · notes: a log of what the first design did; now at the foot of the Design check list
    '#spaceNotes',
    // 9. three budget buttons: Fit to budget stays (it keeps the design and re-grades it); Design to this budget (a fresh
    //    design, still in the chat) and Reset to premium (Ctrl+Z) go
    '#designToBudget', 'button[onclick="resetPremium()"]',
    // 11. the Plan tool in the left rail: the start screen brings a plan in; over a designed home it only clears it
    '#planTool',
    // 12. Grade beside the front types: the front picked decides (PD); kept for units with no front picker
    '#prop:has(.fp) .prop-row:has(select[onchange^="setModuleGrade"])',

    // ---- the 3D view (PD, 14 Dec 2026: "now do the same audit for the 3D view ... Go ahead with all of them") ----
    // 3D 1. the Styling menu keeps the looks; its photos go to the Photo chip, its kitchen look to the kitchen's panel (below)
    '#v3Style [data-s^="photo"]', '#v3Style .st-k',
    // 3D 2. the selected piece's card: Replace, Duplicate and Delete are in the right panel; the card stays only for what it
    //    alone offers (a curtain's fabric, other appliances, In quote, a room's paint)
    '#e3Card [data-e3="dup"]', '#e3Card [data-e3="del"]', '#e3Card [data-e3="open"][data-v="rep"]',
    '#e3Card:not(:has(.e3-a button:not([data-e3="dup"]):not([data-e3="del"]):not([data-v="rep"]):not([data-v="fin"]))):not(:has(.e3-sw)):not(:has(.e3-l))',
    // 3D 3. the Light menu's rendering settings (brightness, room detail, soft shadows, reflections), left as they are set
    '#v3Light label',
    // 3D 4. the orbit hint, once the view has been dragged (it comes back when the hint changes, as on a walk)
    '#view3d.sc-moved .v3-hint',
    // 3D 5. floors are added on the plan; the floor switch shows in 3D only in a home of two floors or more
    '.ed-app.v3-on #floorBar [data-act="add"]', '.ed-app.v3-on #floorBar:not(:has([data-act^="go:"] ~ [data-act^="go:"]))',

    // ---- the right panel (PD, 14 Dec 2026: "go to the right panel, and whatever you identify, just take the action") ----
    // P1. a room's "Plan is final. Edit plan": the top bar says it and has Edit plan
    '#prop .prop-row:has(a[onclick^="PlanStage.edit"])',
    // P2. the front picker: only the fronts a unit can take now (those V3 makes but this catalogue does not price yet are
    //    listed by the chat if asked), and no line about SKU Creator V3 over it
    '#prop .fp-o button[disabled]', '#prop .fp-more', '#prop .fp .fp-s',
    // P4. the Paint tool: the Services panel's Paint tab, with the ceilings, wallpaper, lighting and electrical (js/services_panel.js)
    '#rfPaint',
  ];
  const st=document.createElement('style'); st.id='scUiTrim'; st.textContent=CUT.join(',\n')+'{display:none!important}'
    // 3D A. the view's chips in one row: each placed itself beside another and they overlapped on opening the view
    + `#scBar3d{position:absolute;top:12px;left:50%;transform:translateX(-50%);z-index:5;display:flex;gap:8px;align-items:flex-start;white-space:nowrap}
    #scBar3d>*{position:relative!important;left:auto!important;top:auto!important;transform:none!important;margin:0!important}
    #scPhoto .ph-b{display:flex;align-items:center;gap:6px;background:rgba(236,239,244,.94);border:1px solid #e3e6ec;border-radius:11px;padding:3px;box-shadow:0 6px 18px -10px rgba(20,30,60,.45);cursor:pointer;font:700 12.5px Lato,Arial}
    #scPhoto .ph-b span{background:#fff;border-radius:8px;padding:6px 11px;color:#284180;box-shadow:0 1px 3px rgba(20,30,60,.18)} #scPhoto .ph-b i{font-style:normal;color:#8a8f96;padding-right:6px;font-size:10px}
    #scPhoto .ph-m{position:absolute;top:calc(100% + 6px);right:0;width:240px;background:#fff;border:1px solid #e3e6ec;border-radius:12px;padding:6px;box-shadow:0 14px 34px -12px rgba(20,30,60,.45);display:none}
    #scPhoto.open .ph-m{display:block} #scPhoto .ph-m button{display:block;width:100%;border:none;background:none;border-radius:8px;padding:7px 8px;cursor:pointer;text-align:left;font:700 12.5px Lato,Arial;color:#1b2230}
    #scPhoto .ph-m button:hover{background:#f5f8fe} #scPhoto .ph-m small{display:block;font-weight:500;color:#646363;font-size:11px;margin-top:1px}
    #prop .sc-kit .st-o{display:block;width:100%;border:1px solid #e3e6ec;background:#fff;border-radius:8px;padding:7px 8px;margin:4px 0;cursor:pointer;text-align:left;font:700 12px Lato,Arial;color:#1b2230}
    #prop .sc-kit .st-o.on{background:#EAF4FB;color:#284180} #prop .sc-kit small{display:block;font-weight:500;color:#646363;font-size:11px}
    #prop .sc-kit .st-kr{display:flex;flex-wrap:wrap;gap:4px;margin:4px 0} #prop .sc-kit .st-kr span{width:100%;color:#646363;font-size:11px}
    #prop .sc-kit .st-kr b,#prop .sc-kit .st-kx{font-size:11px;border:1px solid #e3e6ec;border-radius:7px;padding:3px 7px;cursor:pointer;background:#fff} #prop .sc-kit .st-kr b.on{background:#EAF4FB;border-color:#8CC0E5;color:#284180}`;
  document.head.appendChild(st);

  const box3=()=>document.getElementById('view3d');
  function bar3(){ const box=box3(); if(!box) return; let bar=document.getElementById('scBar3d');
    if(!bar){ bar=document.createElement('div'); bar.id='scBar3d'; box.appendChild(bar);
      // one menu open at a time: the chips stop their own pointerdown, so close the others on the way down
      bar.addEventListener('pointerdown', e=>{ [...bar.children].forEach(c=>{ if(!c.contains(e.target)) c.classList.remove('open'); }); }, true);
      ['pointerdown', 'wheel'].forEach(t=>bar.addEventListener(t, e=>e.stopPropagation()));
      document.addEventListener('pointerdown', e=>{ const p=document.getElementById('scPhoto'); if(p && !p.contains(e.target)) p.classList.remove('open'); }); }
    const want=[box.querySelector('.wk-seg'), ...['v3Kit', 'v3Light', 'v3Style', 'v3Open'].map(id=>document.getElementById(id))].filter(Boolean);
    want.forEach((el, i)=>{ if(el.parentElement!==bar || bar.children[i]!==el) bar.insertBefore(el, bar.children[i]||null); });
    photo(bar);
    // clear of the walk's map (top right): the row moves left as far as it must, never off the view
    // and inside the view however narrow it is (the docked chat narrows it, js/chat_dock.js): centred where it fits, else
    // from the left edge, wrapping to a second line only when even that is too narrow
    bar.style.marginLeft='0'; const m=box.querySelector('.wk-map'), mr=m && m.offsetWidth ? m.getBoundingClientRect() : null;
    { const bx=box.getBoundingClientRect(), right=(mr ? mr.left-bx.left : bx.width)-8, room=right-8;
      bar.style.flexWrap='nowrap'; bar.style.maxWidth='none'; bar.style.transform='none'; bar.style.left='0';   // measured from the left, so its width isn't squeezed
      let w=bar.scrollWidth; if(w>room){ bar.style.flexWrap='wrap'; bar.style.maxWidth=room+'px'; w=Math.min(bar.scrollWidth, room); }
      bar.style.left=Math.round(Math.max(8, Math.min(bx.width/2-w/2, right-w)))+'px'; }
    // the breadcrumb (js/select_trail.js) under the row where the row now covers it
    const tr=document.getElementById('scTrail'); if(tr && tr.offsetWidth){ const a=tr.getBoundingClientRect(), r=bar.getBoundingClientRect(), bx=box.getBoundingClientRect();
      if(a.left<r.right && a.right>r.left && a.top<r.bottom && a.bottom>r.top) tr.style.top=(r.bottom-bx.top+8)+'px'; } }
  // 3D 1. the Styling menu's photos as one Photo chip: each shot the look offers now (TV wall, seating, kitchen)
  function photo(bar){ const shots=[...document.querySelectorAll('#v3Style [data-s^="photo"]:not([data-s="photo-match"])')];
    let el=document.getElementById('scPhoto');
    if(!shots.length){ if(el) el.remove(); return; }
    if(!el){ el=document.createElement('div'); el.id='scPhoto'; el.title='A photo of the room at eye height, in the look\'s light';
      el.onclick=e=>{ const b=e.target.closest('[data-ph]'); if(b){ const o=document.querySelector(`#v3Style [data-s="${b.dataset.ph}"]`); el.classList.remove('open'); if(o) o.click(); return; }
        if(e.target.closest('.ph-b')) el.classList.toggle('open'); }; }
    if(el.parentElement!==bar) bar.appendChild(el);
    const sig=shots.map(b=>b.dataset.s+b.textContent).join('|'); if(el.dataset.sig===sig) return; el.dataset.sig=sig; const open=el.classList.contains('open');
    el.innerHTML='<div class="ph-b"><span>Photo</span><i>▾</i></div><div class="ph-m">'+shots.map(b=>{ const sm=b.querySelector('small'), t=b.firstChild ? b.firstChild.textContent : b.textContent;
      return `<button data-ph="${b.dataset.s}">${t.replace(/^Photo of the /, 'The ')}${sm ? `<small>${sm.textContent}</small>` : ''}</button>`; }).join('')+'</div>';
    el.classList.toggle('open', open); }
  // keep the row as the view's scripts add, move and redraw their chips
  { let q=0; const kick=()=>{ if(!q) q=setTimeout(()=>{ q=0; try{ bar3(); }catch(e){ console.warn('[ui trim] 3D bar', e); } }, 30); };   // a timer, not a frame: frames pause in a hidden window
    const watch=()=>{ const box=box3(); if(!box) return setTimeout(watch, 1000);
      new MutationObserver(kick).observe(box, { childList:true, subtree:true }); kick(); window.addEventListener('resize', kick);
      // 3D 4. the hint until the view is dragged; back when its words change (a walk)
      let down=null; box.addEventListener('pointerdown', e=>{ down=[e.clientX, e.clientY]; }, true);
      box.addEventListener('pointermove', e=>{ if(down && Math.hypot(e.clientX-down[0], e.clientY-down[1])>6) box.classList.add('sc-moved'); }, true);
      window.addEventListener('pointerup', ()=>{ down=null; });
      const h=box.querySelector('.v3-hint'); if(h) new MutationObserver(()=>box.classList.remove('sc-moved')).observe(h, { childList:true, characterData:true, subtree:true }); };
    watch(); }

  // 8. a unit's Materials (carcass, fronts, cams and dowels, price version) folded behind one line: a designer rarely needs it
  // 4. the TV wall's buttons in its own panel: a TV unit, console or panel of the living room, or the living room, selected
  const isTv=g=>{ const d=g && g.getAttr && typeof MODULES!=='undefined' ? MODULES[g.getAttr('modType')] : null, role=((d||{}).hl||{}).role||'';
    return !!(g && g.getAttr && (g.getAttr('composed') || /^tv/i.test(role))); };
  const isLiving=g=>!!(g && g.hasName && g.hasName('room') && /living/i.test(g.getAttr('roomLabel')||''));
  if(typeof renderProps==='function'){ const _rp=window.renderProps; window.renderProps=function(){ const r=_rp.apply(this, arguments);
    try{ const el=document.getElementById('prop'); if(!el) return r;
      const k=[...el.querySelectorAll('.prop-row .k')].find(x=>x.textContent.trim()==='Materials'), row=k && k.closest('.prop-row'), body=row && row.nextElementSibling;
      if(row && body && !row.dataset.trim){ row.dataset.trim='1'; const det=document.createElement('details'); det.style.cssText='margin:2px 0 6px';
        det.innerHTML='<summary style="cursor:pointer;font-size:12px;color:var(--grey)">Materials and fittings</summary>'; body.style.margin='4px 0 4px'; det.appendChild(body); row.replaceWith(det); }
      // 3D 6. a made-to-measure unit's price workings folded behind one line
      const up=el.querySelector('.us-p'); if(up && !up.closest('details')){ const det=document.createElement('details'); det.style.cssText='margin-top:4px';
        det.innerHTML='<summary style="cursor:pointer;color:#646363">How it\'s priced</summary>'; up.replaceWith(det); det.appendChild(up); }
      const g=typeof selected!=='undefined' ? selected : null;
      // P3. Delete room last in its panel, under what is in the room, not between its sections
      if(g && g.hasName && g.hasName('room')){ const del=[...el.querySelectorAll('.btn.danger')].pop(); if(del && del!==el.lastElementChild) el.appendChild(del); }
      // 3D 1. the kitchen's look (build the kitchen in the look, its two tones, match a photo) in a kitchen unit's panel,
      // from the 3D view's Styling menu, which offers it while a look is on; a press there is a press on the menu's own
      const kit=document.querySelector('#v3Style .st-k'), rm=g && g.getAttr && g.getAttr('modType') && typeof roomOf==='function' ? roomOf(g) : null;
      if(kit && rm && /kitchen/i.test(rm.getAttr('roomLabel')||rm.getAttr('rtype')||'') && !el.querySelector('.sc-kit')){
        const k=document.createElement('div'); k.className='sc-kit'; k.style.cssText='margin:8px 0';
        k.innerHTML='<div style="font-size:12px;color:#646363;margin-bottom:2px">The kitchen\'s look</div>'+kit.innerHTML; k.querySelectorAll('.st-kh').forEach(x=>x.remove());
        if([...el.querySelectorAll('button')].some(x=>/^Match a kitchen photo$/.test(x.textContent.trim()))) k.querySelectorAll('[data-s="photo-match"]').forEach(x=>x.remove());   // the panel has its own
        k.onclick=e=>{ const b=e.target.closest('[data-s],[data-k]'); if(!b) return; const a=b.dataset.s ? `[data-s="${b.dataset.s}"]` : `[data-k="${b.dataset.k}"]`, o=document.querySelector('#v3Style '+a);
          if(o){ o.click(); setTimeout(()=>{ if(typeof renderProps==='function') renderProps(); }, 600); } };
        const at=el.querySelector('#scTrimTv') || el.querySelector('.btn.danger'); at ? at.insertAdjacentElement('beforebegin', k) : el.appendChild(k); }
      if((isTv(g) || isLiving(g)) && !el.querySelector('#scTrimTv')){
        const chip=id=>{ const b=document.getElementById(id); return b && b.style.display!=='none' && !b.disabled ? b : null; };
        const list=[['scComposeChip', 'Compose with Claude'], ['scTvwChip', 'From the builder'], ['scTvwEdChip', 'Edit it']].filter(([id])=>chip(id) && !(id==='scTvwEdChip' && el.querySelector('#scTvwEdit')));
        if(list.length){ const row2=document.createElement('div'); row2.id='scTrimTv'; row2.style.cssText='display:flex;gap:6px;flex-wrap:wrap;margin:8px 0';
          row2.innerHTML='<span style="font-size:12px;color:#646363;width:100%">The TV wall</span>'+list.map(([id, t])=>`<button class="btn" data-chip="${id}" style="flex:1" title="${(document.getElementById(id).title||'').replace(/"/g, '&quot;')}">${t}</button>`).join('');
          row2.onclick=e=>{ const b=e.target.closest('[data-chip]'), c=b && chip(b.dataset.chip); if(c) c.click(); };
          const at=el.querySelector('.btn.danger'); at ? at.insertAdjacentElement('beforebegin', row2) : el.appendChild(row2); } }
    }catch(e){ console.warn('[ui trim]', e); }
    return r; }; }
})();
