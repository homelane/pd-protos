/* ===================== SpaceCraft Canvas: a TV wall from a photo, in three steps =====================
   PD, 15 Dec 2026: "The preset input tool is still so many steps - does it need to be so extensive?" A photo went through
   the builder's page: a mode, From a picture, Read it, twelve layers by Next, a name, Save, Use in a home, the picker, a fit.
   Here it is three, on the canvas:
     1. From a photo   (a TV wall unit's panel, or the TV wall picker)
     2. paste or drop  Claude reads it into the builder's layers (js/tv_wall_picture.js readPhoto, the same reading and
                       rulebook the builder uses), and the wall is fitted to this living room's TV wall and laid with the
                       catalogue's parts, priced (js/tv_wall_home.js use, SpaceCraft's backend translating)
     3. one card       the photo beside what was laid, what couldn't be drawn, then Keep, or Try again (undone, read again
                       with a note)
   The wall is kept by itself (this browser's saved walls, and the shared library when this browser has a name there), named
   by Claude from what it is, so it is in the picker and the builder with no Save. Changes after: the chat or Edit TV wall.
   SCTvPhoto.open() opens it; SCTvPhoto.take(file) reads a file as if dropped (tests). On this Mac only: never in the deployed build. */
(function(){
  if(window.SC_DEPLOY) return;
  const KEY='sc.tvwall.saved';
  const esc=s=>String(s==null ? '' : s).replace(/[&<>"']/g, c=>({ '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;' }[c]));
  const toast=(h, ms)=>{ if(window.SCHomes && SCHomes.toast) SCHomes.toast(h, ms); };
  const CSS=`#scTvp{position:fixed;top:64px;left:50%;transform:translateX(-50%);width:min(760px,94vw);max-height:80vh;overflow:auto;background:#fff;border:1px solid var(--line);border-radius:12px;box-shadow:0 12px 40px rgba(0,0,0,.18);padding:16px 18px;z-index:62;font:13px/1.5 var(--font);color:#000}
  #scTvp h4{margin:0 0 4px;font:700 14px var(--font);color:var(--royal)} #scTvp .m{color:var(--grey);font-size:12px}
  #scTvp .x{position:absolute;top:10px;right:12px;border:0;background:none;font-size:18px;cursor:pointer;color:var(--grey)}
  #scTvp .drop{border:2px dashed var(--line);border-radius:10px;padding:28px;text-align:center;color:var(--grey);cursor:pointer;margin:10px 0} #scTvp .drop.over{border-color:var(--royal);color:var(--royal)}
  #scTvp input[type=text]{width:100%;box-sizing:border-box;border:1px solid var(--line);border-radius:6px;padding:6px 8px;font:13px var(--font)}
  #scTvp .two{display:grid;grid-template-columns:1fr 1fr;gap:12px;margin:10px 0} #scTvp .two img,#scTvp .two svg{width:100%;max-height:260px;object-fit:contain;background:#faf9f5;border-radius:6px;display:block}
  #scTvp .k{font:700 11px var(--font);color:var(--grey);text-transform:uppercase;letter-spacing:.04em;margin:10px 0 4px}
  #scTvp ol,#scTvp ul{margin:4px 0 0 18px;padding:0;font-size:12px} #scTvp .err{color:#E71C24}
  #scTvp .row{display:flex;gap:8px;margin-top:12px} #scTvp .b{border:1px solid var(--line);background:#fff;border-radius:6px;padding:6px 14px;font:700 12px var(--font);color:var(--royal);cursor:pointer} #scTvp .b.pri{background:#E71C24;border-color:#E71C24;color:#fff}`;
  let pic=null, busy=false;
  function panel(){
    if(!document.getElementById('scTvpCss')){ const st=document.createElement('style'); st.id='scTvpCss'; st.textContent=CSS; document.head.appendChild(st); }
    let p=document.getElementById('scTvp'); if(!p){ p=document.createElement('div'); p.id='scTvp'; document.body.appendChild(p);
      ['pointerdown', 'wheel', 'keydown'].forEach(t=>p.addEventListener(t, e=>e.stopPropagation())); }
    p.style.display=''; return p;
  }
  const close=()=>{ const p=document.getElementById('scTvp'); if(p) p.style.display='none'; };
  const ready=()=>{
    if(!window.TVW_PIC || !TVW_PIC.readPhoto) return 'The photo reader is not loaded on this page';
    if(!window.SCTvWallHome) return 'The TV wall is not loaded on this page';
    const R=window.SCComposer && SCComposer.read(); if(!R || R.error) return (R && R.error) || 'This design has no living room TV wall';
    return '';
  };

  // step 1: the photo
  function open(){
    const why=ready(), p=panel();
    if(why){ p.innerHTML=`<button class="x" title="Close">×</button><h4>A TV wall from a photo</h4><div class="err">${esc(why)}</div>`; p.querySelector('.x').onclick=close; return; }
    if(!SCClaude.hasKey()){ p.innerHTML=`<button class="x" title="Close">×</button><h4>A TV wall from a photo</h4>${SCClaude.keyFormHTML('scTvpKey')}`; p.querySelector('.x').onclick=close; SCClaude.wireKeyForm(document.getElementById('scTvpKey'), ok=>{ if(ok) open(); }); return; }
    const R=SCComposer.read();
    p.innerHTML=`<button class="x" title="Close">×</button><h4>A TV wall from a photo</h4>
      <div class="m">Paste or drop a photo of a TV wall (on Pinterest: right-click the picture, Copy image). It is read, fitted to this living room's TV wall (${R.wall.clear_mm} mm clear, ceiling ${R.wall.ceiling_mm} mm), laid with the catalogue's parts and priced, in place of the TV wall there now.</div>
      <div class="drop" id="scTvpDrop">Paste a photo, drop one here, or <u>choose a file</u><input id="scTvpFile" type="file" accept="image/*" hidden></div>
      <input type="text" id="scTvpHint" placeholder="Anything to know (optional): e.g. ignore the sofa; the panel is walnut">`;
    wire(p);
  }
  function wire(p){
    p.querySelector('.x').onclick=close;
    const drop=document.getElementById('scTvpDrop'), file=document.getElementById('scTvpFile'); if(!drop) return;
    drop.onclick=()=>file.click(); file.onchange=()=>take(file.files[0]);
    drop.ondragover=e=>{ e.preventDefault(); drop.classList.add('over'); }; drop.ondragleave=()=>drop.classList.remove('over');
    drop.ondrop=e=>{ e.preventDefault(); drop.classList.remove('over'); const f=e.dataTransfer.files[0]; if(f) take(f); else { const u=e.dataTransfer.getData('text/uri-list')||e.dataTransfer.getData('text/plain'); if(u) takeUrl(u); } };
  }
  document.addEventListener('paste', e=>{
    const p=document.getElementById('scTvp'); if(!p || p.style.display==='none' || busy || !document.getElementById('scTvpDrop')) return;
    const im=[...((e.clipboardData||{}).items||[])].find(i=>/^image\//.test(i.type));
    if(im){ e.preventDefault(); take(im.getAsFile()); return; }
    const t=(e.clipboardData.getData('text')||'').trim(); if(/^https:\/\//.test(t) && document.activeElement!==document.getElementById('scTvpHint')){ e.preventDefault(); takeUrl(t); }
  });
  const fail=m=>{ const p=panel(); const d=p.querySelector('#scTvpLog'); if(d) d.insertAdjacentHTML('beforeend', `<li class="err">${esc(m)}</li>`); else toast(esc(m), 8000); };
  async function take(f){ try{ pic=await TVW_PIC.takeFile(f); go(); }catch(e){ fail(e.message||String(e)); } }
  async function takeUrl(u){ try{ pic=await TVW_PIC.takeUrl(u); go(); }catch(e){ fail(e.message||String(e)); } }

  // step 2: read, keep, fit and lay
  async function go(again){
    if(busy || !pic) return; busy=true;
    const hint=((document.getElementById('scTvpHint')||{}).value||'').trim(), p=panel();
    p.innerHTML=`<button class="x" title="Close">×</button><h4>A TV wall from a photo</h4>
      <div class="two"><div><img src="${esc(pic.thumb||pic.data||pic.url)}" alt="The photo"></div><div id="scTvpDraw"></div></div><ol id="scTvpLog"></ol>`;
    p.querySelector('.x').onclick=close;
    const log=(t, cls)=>{ const ol=document.getElementById('scTvpLog'); if(ol) ol.insertAdjacentHTML('beforeend', `<li${cls ? ` class="${cls}"` : ''}>${esc(t)}</li>`); };
    const show=spec=>{ const el=document.getElementById('scTvpDraw'); if(el && window.TVW_DRAW) el.innerHTML=TVW_DRAW(spec, { thumb:true }); };
    try{
      const got=await TVW_PIC.readPhoto(pic, hint, { log, show });
      const rec=keep({ name:got.name, from:'a picture', by:'claude', spec:got.spec, photo:pic.thumb||pic.url||'', note:got.note, unsure:got.unsure, scale:got.scale });
      log('Fitting it to this TV wall and laying it…');
      const wall={ name:rec.name, spec:rec.spec }, t=await SCTvWallHome.translate(wall);
      if(t.error){ log(`Not laid: ${t.error}`, 'err'); card(rec, null, null, got); return; }
      const r=await SCTvWallHome.use(wall);
      if(!r || r.error){ log(`Not laid: ${(r && r.error) || 'no answer'}`, 'err'); card(rec, t, null, got); return; }
      card(rec, t, r, got);
      toast(`<b>${esc(rec.name)}</b> laid on the TV wall from your photo. Ctrl+Z undoes it.`, 8000);
    }catch(e){ const m=window.SCClaude && SCClaude.explain ? SCClaude.explain(e) : (e.message||String(e));
      log(/media_download_failed|robots\.txt/.test(m) ? 'That site doesn\'t let Claude fetch its pictures by address. Copy the picture itself and paste it here.' : m, 'err'); }
    finally{ busy=false; }
  }
  // kept by itself: this browser's saved walls (the picker and the builder read them) and the shared library when this
  // browser already has a name there (never a prompt in the way)
  function keep(rec){
    let list=[]; try{ list=JSON.parse(localStorage.getItem(KEY)||'[]'); }catch(e){}
    if(list.some(w=>w.name===rec.name)) rec.name+=' '+new Date().toLocaleTimeString([], { hour:'2-digit', minute:'2-digit' });
    list=[{ ...rec, at:Date.now(), size:{ w:rec.spec.wall.w, h:rec.spec.wall.h } }].concat(list);
    for(let n=Math.min(list.length, 50);n>0;n--){ try{ localStorage.setItem(KEY, JSON.stringify(list.slice(0, n))); break; }catch(e){} }
    try{ if(window.SCTvLib && SCTvLib.who()) SCTvLib.put(rec, SCTvLib.who()).catch(()=>{}); }catch(e){}
    return rec;
  }

  // step 3: one card
  function card(rec, t, r, got){
    const p=panel(), notes=[].concat(got.unsure||[], (t && t.drawn) || [], (r && r.refused) || [], (t && t.notes) || []);
    p.innerHTML=`<button class="x" title="Close">×</button><h4>${esc(rec.name)}${r ? ', laid' : ''}</h4>
      <div class="m">${esc(got.note||'')}</div>
      <div class="two"><div><div class="k">Your photo</div><img src="${esc(pic.thumb||pic.data||pic.url)}" alt="The photo"></div>
        <div><div class="k">${t ? `Laid on this wall, ${t.fitted[0]} × ${t.fitted[1]} mm` : 'As read'}</div>${window.TVW_DRAW ? TVW_DRAW((t && t.fittedSpec) || rec.spec, { thumb:true }) : ''}</div></div>
      <div class="row"><button class="b pri" data-a="keep">Keep</button><button class="b" data-a="again">Try again</button><input type="text" id="scTvpHint" placeholder="Try again with a note (optional): e.g. the panel is taller; no side shelves" style="flex:1"></div>
      ${r && r.did.length ? `<div class="k">Laid, priced and in the quote</div><ul>${r.did.map(x=>`<li>${esc(x)}</li>`).join('')}</ul>` : ''}
      ${notes.length ? `<div class="k">Not as in the photo</div><ul>${notes.map(x=>`<li>${esc(x)}</li>`).join('')}</ul>` : ''}
      ${r && r.checks && r.checks.length ? `<div class="k">The design check now asks</div><ul>${r.checks.map(x=>`<li>${esc(x)}</li>`).join('')}</ul>` : ''}
      <div class="m" style="margin-top:8px">Kept as "${esc(rec.name)}" with your walls. Change it after in the chat ("make the console longer") or with Edit TV wall.</div>`;
    p.querySelector('.x').onclick=close;
    p.querySelector('[data-a=keep]').onclick=close;
    p.querySelector('[data-a=again]').onclick=()=>{ if(r && window.SCUnitTools && SCUnitTools.undo) try{ SCUnitTools.undo(); }catch(e){} go(true); };
  }

  // the doors in: a TV wall unit's panel, beside Replace the TV wall with a preset
  if(typeof renderProps==='function'){ const _rp=window.renderProps; window.renderProps=function(){ const r=_rp.apply(this, arguments);
    try{ const g=typeof selected!=='undefined' ? selected : null, el=document.getElementById('prop'), C=window.SCComposer;
      if(el && g && g.hasName && g.hasName('modular') && C && C.onTvWall && C.onTvWall(g) && !el.querySelector('#scTvpBtn')){
        const b=document.createElement('button'); b.id='scTvpBtn'; b.className='btn'; b.type='button'; b.style.cssText='width:100%;margin:0 0 8px'; b.textContent='TV wall from a photo';
        b.onclick=open; const swap=el.querySelector('#scTvwSwap'); if(swap) swap.insertAdjacentElement('afterend', b); else el.insertBefore(b, el.children[1]||null); } }catch(e){ console.warn('[tv wall photo] panel', e); }
    return r; }; }
  window.SCTvPhoto={ open, take, close };
})();
