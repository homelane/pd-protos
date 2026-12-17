/* The canvas without a standing right panel (PD, 15 Dec 2026: "the right-side unit that's next to Design Chat: do we
   really need it to be persistent, or can parts of it come as and when required? ... put quotation and all these buttons at
   the top, or have a set of CTAs like the Material Deck ... It only functions when editing a unit in a certain way. That
   too, maybe on top of the canvas and not as a section itself, reducing the canvas space").
   - The canvas takes the right panel's width.
   - What is selected (a unit, a room, a piece) opens as a card over the canvas's top right, only while something is
     selected, with a close that deselects; it floats over the 3D view too.
   - The quote and its buttons are at the top: the price (Customer pays) opens the rest of the old panel as a drawer
     (this home, budget and Fit to budget, renders, finishes, material deck, Send); Quotation, Material deck, Renders,
     Finishes and 2D drawings each a button that presses the panel's own, so every script keeps its own button.
   - The drawer opens by itself with only the plan card while the plan is being checked or a test plan edited.
   The old panel stays in the page (many scripts put their cards in it); only where it shows changes. ?side=1 brings it back. */
(function(){
  if(new URLSearchParams(location.search).get('side')==='1') return;
  const side=document.querySelector('.ed-side'), wrap=document.getElementById('stageWrap'), top=document.querySelector('.ed-top');
  const prop=document.getElementById('prop'), selSec=prop && prop.closest('.side-sec');
  if(!side || !wrap || !top || !selSec) return;
  document.body.classList.add('sc-lean');

  const css=document.createElement('style'); css.id='scLeanCss';
  css.textContent=`
  body.sc-lean:not(.sc-simple) .ed-app .ed-main{ grid-template-columns:66px 312px minmax(0,1fr) !important; }
  body.sc-lean:not(.sc-simple) .ed-app.lib-off .ed-main, body.sc-lean:not(.sc-simple) .ed-app.v3-on .ed-main{ grid-template-columns:66px minmax(0,1fr) !important; }
  body.sc-lean .ed-side{ position:fixed; top:var(--scTop,56px); right:var(--scRight,0px); width:380px; max-height:calc(100vh - var(--scTop,56px) - 12px);
    box-sizing:border-box; z-index:46; display:none; border:1px solid #e3e6ec; border-radius:0 0 0 12px; box-shadow:-12px 16px 36px rgba(20,30,60,.18); }
  body.sc-lean.sc-side-open .ed-side, html.sc-planedit body.sc-lean .ed-side, body.sc-lean .ed-side:has(#psPanel), body.sc-lean .ed-side:has(#scTPbar){ display:block; }
  body.sc-lean:not(.sc-side-open) .ed-side:has(#psPanel) > :not(#psPanel), body.sc-lean:not(.sc-side-open) .ed-side:has(#scTPbar) > :not(#scTPbar):not(#psPanel){ display:none !important; }
  body.sc-simple .ed-side{ display:none !important; }
  #scSelCard{ position:absolute; top:12px; right:12px; width:340px; max-height:calc(100% - 24px); overflow:auto; z-index:44; background:#fff;
    border:1px solid #e3e6ec; border-radius:12px; box-shadow:0 14px 40px rgba(20,30,60,.2); padding:10px 14px 14px; box-sizing:border-box; display:none; }
  #scSelCard.on{ display:block; } #scSelCard .side-sec{ margin:0; padding:0; border:none; }
  #scSelCard .side-h{ display:flex; align-items:center; } #scSelCard .side-h .x{ margin-left:auto; border:none; background:none; cursor:pointer; font-size:18px; color:#646363; line-height:1; }
  #scCtas{ display:flex; align-items:center; gap:6px; flex-wrap:nowrap; }
  #scCtas button{ border:1px solid #d8e0ec; background:#fff; color:#284180; border-radius:100px; padding:5px 11px; font:700 12px Lato,Arial; cursor:pointer; white-space:nowrap; }
  #scCtas button:hover{ background:#f5f8fe; } #scCtas button[hidden]{ display:none; }
  #scCtas{ position:relative; } #scCtaMenu{ position:absolute; top:calc(100% + 6px); right:0; z-index:60; background:#fff; border:1px solid #e3e6ec; border-radius:10px; box-shadow:0 12px 30px rgba(20,30,60,.18); padding:6px; display:none; min-width:180px; }
  #scCtaMenu.on{ display:block; } #scCtaMenu button{ display:block; width:100%; text-align:left; border:none; border-radius:7px; padding:8px 10px; margin:0; }
  #scCtas .q{ background:#E71C24; border-color:#E71C24; color:#fff; } #scCtas .q:hover{ background:#c9151c; }
  #scCtas .p{ background:#EAF4FB; border-color:#cfe0f2; } #scCtas .p b{ font-weight:900; }
  body.sc-side-open #scCtas .p{ background:#284180; color:#fff; border-color:#284180; }
  body.sc-lean .ed-top{ position:relative; z-index:50; }
  body.sc-simple #scCtas{ display:none; }
  #scChatDock #scSelCard{ position:static; width:auto; max-height:58%; flex:0 0 auto; border:none; border-bottom:2px solid #e3e6ec; border-radius:0; box-shadow:none; padding:10px 14px 12px; }
  #scChatDock #scSelCard .uc-3d{ display:none !important; }`;
  document.head.appendChild(css);

  // where the drawer sits: under the top bar, left of the design chat
  function place(){
    const m=document.querySelector('.ed-main'); if(!m) return;
    document.body.style.setProperty('--scTop', Math.round(m.getBoundingClientRect().top)+'px');
    document.body.style.setProperty('--scRight', (parseFloat(getComputedStyle(m).paddingRight)||0)+'px');
  }
  place(); addEventListener('resize', place);
  new MutationObserver(place).observe(document.body, { attributes:true, attributeFilter:['class'] });

  // what is selected: a card over the canvas, only while something is
  const card=document.createElement('div'); card.id='scSelCard'; wrap.appendChild(card); card.appendChild(selSec);
  const h=selSec.querySelector('.side-h');
  if(h && !h.querySelector('.x')){ const x=document.createElement('button'); x.className='x'; x.title='Close (deselect)'; x.innerHTML='&times;';
    x.onclick=()=>{ try{ selectNode(null); }catch(e){} card.classList.remove('on'); }; h.appendChild(x); }
  const show=()=>{ const empty=!prop.children.length || (prop.children.length===1 && prop.firstElementChild.classList.contains('empty')); card.classList.toggle('on', !empty); };
  // with the design chat open, what is selected is shown in the chat's column, at its top: one place beside the canvas for
  // what you click and what you ask (PD, 15 Dec 2026: "there are two very large models open here. Can we not merge them
  // into one ... Can this not be served from the design chat itself? It's basically an interface for seeing what you click")
  function dockCard(){ const dock=document.getElementById('scChatDock'), into=document.body.classList.contains('sc-chat-open') && dock ? dock : wrap;
    if(card.parentElement!==into){ if(into===dock) dock.prepend(card); else wrap.appendChild(card); if(window.SC3DEdit && SC3DEdit.show) setTimeout(()=>SC3DEdit.show(), 0); } }
  new MutationObserver(dockCard).observe(document.body, { attributes:true, attributeFilter:['class'] }); setTimeout(dockCard, 600);
  new MutationObserver(show).observe(prop, { childList:true }); show();

  // the quote and its buttons, at the top
  const bar=document.createElement('div'); bar.id='scCtas';
  const press=sel=>()=>{ const b=document.querySelector(sel); if(b) b.click(); };
  const B=[
    { k:'p', html:'<b id="scCtaPrice">₹0</b> ▾', title:'Customer pays (incl GST). Open the budget, Fit to budget and the rest of the home', on:()=>{ menu.classList.remove('on'); document.body.classList.toggle('sc-side-open'); } },
    { k:'q', html:'Quotation', title:'The customer quotation', on:()=>{ if(typeof openQuote==='function') openQuote(); } },
    { k:'m', html:'More ▾', title:'Material deck, renders, finishes, 2D drawings', on:e=>{ e.stopPropagation(); document.body.classList.remove('sc-side-open'); menu.classList.toggle('on'); } },
  ];
  B.forEach(o=>{ const b=document.createElement('button'); b.className=o.k; b.innerHTML=o.html; if(o.title) b.title=o.title; b.onclick=o.on; bar.appendChild(b); });
  // the rest in one menu, each pressing the panel's own button (each script adds its own when it can)
  const menu=document.createElement('div'); menu.id='scCtaMenu';
  [['Material deck', '#mdeckOpen'], ['Photoreal renders', '#photorealBtn'], ['Finishes', '#flOpen'], ['2D drawings', null, ()=>{ if(window.SCDrawings) SCDrawings.open(); }], ['Fit to budget', null, ()=>{ document.body.classList.add('sc-side-open'); const i=document.getElementById('budgetInput'); if(i) i.focus(); }]]
    .forEach(([t, sel, fn])=>{ const b=document.createElement('button'); b.textContent=t; if(sel) b.dataset.sel=sel; b.onclick=()=>{ menu.classList.remove('on'); if(fn) fn(); else press(sel)(); }; menu.appendChild(b); });
  bar.querySelector('.m').after(menu);
  document.addEventListener('click', e=>{ if(!menu.contains(e.target)) menu.classList.remove('on'); });
  const sp=top.querySelector('.sp'); top.insertBefore(bar, sp ? sp.nextSibling : null);
  // a button shows only when the panel's own is there (each script adds its own when it can)
  const sync=()=>{ menu.querySelectorAll('button[data-sel]').forEach(b=>{ b.hidden=!document.querySelector(b.dataset.sel); });
    const s=document.getElementById('sumBoq'), p=document.getElementById('scCtaPrice'); if(s && p && p.textContent!==s.textContent) p.textContent=s.textContent; };
  sync(); new MutationObserver(sync).observe(side, { childList:true, subtree:true, characterData:true });
  // the drawer closes on a click on the canvas or Escape
  wrap.addEventListener('pointerdown', e=>{ if(!card.contains(e.target)) document.body.classList.remove('sc-side-open'); }, true);
  addEventListener('keydown', e=>{ if(e.key==='Escape') document.body.classList.remove('sc-side-open'); });
  requestAnimationFrame(()=>dispatchEvent(new Event('resize')));   // the canvas takes the panel's width
  window.SCLean={ dock:dockCard, open:()=>document.body.classList.add('sc-side-open'), close:()=>document.body.classList.remove('sc-side-open'), place };
})();
