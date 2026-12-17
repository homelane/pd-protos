/* ===================== js/window_dress.js: a window's blind or curtains =====================
   PD, 11 Dec 2026: "The window here should ideally have an option to have blinds." A selected window (or sliding door)
   says what dresses it and changes it in one press: nothing, a roller or roman blind in the window, or a curtain pair from
   the rod to the floor (sheer, eyelet, pleated, blackout). The rule that lays them for a brief is js/rules_complete.js
   curtains(); this calls its HL_WINDOW_DRESS, so a window picked by hand is made, priced and drawn as the rule's are.
   Loaded after js/rules_complete.js. */
(function(){
  if(window.SC_HEADLESS || typeof document==='undefined') return;
  const LOOKS=[
    ['none', 'None', 'Bare window'],
    ['roller', 'Roller blind', 'In the window, blackout'],
    ['roman', 'Roman blind', 'In the window, folds up'],
    ['sheer', 'Sheer', 'Curtains, rod to floor, light through'],
    ['eyelet', 'Curtains', 'Eyelet pair, rod to floor'],
    ['blackout', 'Blackout', 'Curtains that keep the light out'],
  ];
  const esc=t=>String(t==null ? '' : t).replace(/[&<>"]/g, c=>({ '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;' })[c]);
  const CSS=`#prop .wd{ margin:8px 0 10px; padding:9px 10px; border:1px solid #e5e5e5; border-radius:10px; background:#fafaf8; }
  #prop .wd-h{ font-size:11px; font-weight:700; color:#284180; text-transform:uppercase; letter-spacing:.04em; margin-bottom:6px; }
  #prop .wd-o{ display:flex; flex-wrap:wrap; gap:4px; }
  #prop .wd-o button{ font:inherit; font-size:11.5px; padding:4px 9px; border-radius:999px; border:1px solid #d2d2d2; background:#fff; cursor:pointer; }
  #prop .wd-o button.on{ background:#284180; border-color:#284180; color:#fff; }
  #prop .wd small{ display:block; margin-top:6px; color:#646363; font-size:11px; }`;
  const st=document.createElement('style'); st.textContent=CSS; document.head.appendChild(st);
  function panel(){
    const o=typeof selected!=='undefined' ? selected : null, el=document.getElementById('prop');
    if(!el || !o || !o.hasName || !o.hasName('opening') || !window.HL_WINDOW_DRESS) return;
    const win=o.getAttr('openType')==='window', slide=o.getAttr('openType')==='door' && o.getAttr('slide'); if(!win && !slide) return;
    if(el.querySelector('.wd')) return;
    const now=HL_WINDOW_DRESS(o), cur=(now && now.now) || 'none', looks=LOOKS.filter(([k])=>!(slide && (k==='roller' || k==='roman')));
    const box=document.createElement('div'); box.className='wd';
    box.innerHTML=`<div class="wd-h">${win ? 'Blind or curtains' : 'Curtains'}</div><div class="wd-o">${looks.map(([k, n, t])=>`<button data-wd="${k}" class="${k===cur || (k==='eyelet' && cur==='pleated') ? 'on' : ''}" title="${esc(t)}">${esc(n)}</button>`).join('')}</div>`
      + (now && now.name ? `<small>${esc(now.name)}</small>` : '');
    const anchor=el.querySelector('.btn.danger'); if(anchor) el.insertBefore(box, anchor); else el.appendChild(box);
    box.querySelectorAll('[data-wd]').forEach(b=>b.onclick=()=>{
      const r=HL_WINDOW_DRESS(o, b.dataset.wd);
      if(!r.ok && window.SCHomes && SCHomes.toast) SCHomes.toast(`No ${esc(b.textContent.toLowerCase())} here: ${esc(r.why)}.`, 5000);
      if(window.SCHomes && SCHomes.changed) try{ SCHomes.changed(); }catch(e){}
      if(typeof renderProps==='function') renderProps(); });
  }
  const _rp=window.renderProps;
  if(typeof _rp==='function') window.renderProps=function(){ const r=_rp.apply(this, arguments); try{ panel(); }catch(e){ console.warn('[window dress]', e); } return r; };
})();
