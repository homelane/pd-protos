/* ===================== SpaceCraft Canvas: which catalogue this page prices on =====================
   PD, 8 Nov 2026: "in our SpaceCraft V3, we can serve either catalogue V1 or V2 by simply changing from a menu, so that
   we can test this catalogue out as well." The top bar's Catalogue menu, on this Mac only (never the deployed build,
   never headless):
     V1  SKU Creator's release (data/hl_catalogue.js), what every other app prices on.
     V2  (the default since 15 Nov 2026, PD: "bring all of V2") SKU Creator V2's whole catalogue, data/v2/hl_catalogue.js,
         written by its npm run spacecraft:export (where each part comes from: HL_CATALOGUE.sources). Before: V2 on :4192,
         its patch over that release (still ?catalogue=v2patch), loaded by editor.html before js/hl_catalogue.js (V2's
         units priced by its engine, a canvas unit V2 closed or doesn't hold in no fresh design), its feed, and each
         design's profit worked out in V2.
   The choice is this browser's (localStorage spacecraft.catalogue, read by editor.html); ?catalogue=v1|v2 picks one for
   one page. The catalogue is read once, as the page opens, so a switch saves the open home and opens it again on the
   other. A saved design keeps the prices it was quoted at either way (js/kept_prices.js), except a unit the other
   catalogue makes at another size (V2's are Nucleus's: a base unit 820 high, not 830), which takes that size and its
   price; what is changed or added, or designed afresh, is priced on the catalogue picked.
     V3  (PD, 11 Dec 2026: "pass V3 catalogue as a separate catalogue altogether", to test V3 on its own before the team
         gets it) SKU Creator V3's units where it makes them (data/v3_catalogue.js, npm run v3-catalogue: its live
         loops), placed in fresh designs by js/v3_units.js; V2's catalogue for everything V3 doesn't make. On V1 and V2
         nothing of V3 is offered. */
(function(){
  if(window.SC_HEADLESS || typeof document==='undefined' || !window.SC_CATALOGUE_PICK) return;   // off this Mac, in the deployed build, headless
  const KEY='spacecraft.catalogue', V2_HOME='http://127.0.0.1:4192';
  const cat=window.HL_CATALOGUE || {}, rel=cat.release || {}, v2=cat.v2 || null;
  const picked=window.SC_CATALOGUE_PICK, on=v2 ? (picked==='v3' && window.SCV3 && SCV3.on ? 'v3' : 'v2') : 'v1', down=(picked==='v2' || picked==='v3') && !v2;
  const V3=window.V3_CATALOGUE || null, v3Loops=V3 && V3.loops ? Object.keys(V3.loops).sort() : [], v3Units=window.SCV3 && SCV3.ids ? SCV3.ids().length : 0;   // V2 asked for, but its patch didn't load
  const base=window.SC_V2 || V2_HOME;
  const esc=s=>String(s==null?'':s).replace(/[&<>"]/g, c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
  const day=s=>{ const d=s ? new Date(s) : null; return d && !isNaN(d) ? d.toLocaleDateString('en-IN', { day:'numeric', month:'short', year:'numeric' }) : ''; };
  const n=x=>Number(x||0).toLocaleString('en-IN');

  const css=document.createElement('style');
  css.textContent=`
    .sc-cat{position:relative;display:flex;align-items:center}
    .sc-cat-btn{display:flex;align-items:center;gap:7px;border:1px solid #d8e6f5;background:var(--royaltint,#EAF4FB);color:var(--royal,#284180);font:700 12px var(--font,Lato,Arial,sans-serif);border-radius:9px;padding:7px 12px;cursor:pointer;white-space:nowrap}
    .sc-cat-btn small{font-weight:600;font-size:11px;opacity:.75}
    .sc-cat-btn:hover{border-color:var(--royal,#284180)}
    .sc-cat-btn.v2{background:var(--royal,#284180);border-color:var(--royal,#284180);color:#fff}
    .sc-cat-btn.down{background:#fff;border-color:var(--crimson,#E71C24);color:var(--crimson,#E71C24)}
    .sc-cat-pop{position:absolute;right:0;top:calc(100% + 8px);width:360px;max-width:calc(100vw - 24px);background:var(--panel,#fff);border:1px solid var(--line,#e3e8f0);border-radius:12px;box-shadow:0 14px 34px -12px rgba(20,30,60,.35);padding:8px;z-index:60;font:12px/1.45 var(--font,Lato,Arial,sans-serif);color:#1d2433}
    .sc-cat-pop .h{font-size:10.5px;font-weight:800;letter-spacing:.08em;text-transform:uppercase;color:var(--grey,#646363);padding:6px 8px 8px}
    .sc-cat-opt{display:grid;grid-template-columns:18px 1fr;gap:4px 8px;width:100%;text-align:left;border:1px solid transparent;background:none;border-radius:9px;padding:9px 8px;cursor:pointer;font:inherit;color:inherit}
    .sc-cat-opt:hover{background:#f4f7fb}
    .sc-cat-opt.on{border-color:#d8e6f5;background:var(--royaltint,#EAF4FB);cursor:default}
    .sc-cat-opt .dot{width:12px;height:12px;border-radius:50%;border:2px solid var(--royal,#284180);margin-top:2px}
    .sc-cat-opt.on .dot{background:var(--royal,#284180);box-shadow:inset 0 0 0 2px #fff}
    .sc-cat-opt b{font-size:13px;color:var(--royal,#284180)}
    .sc-cat-opt .d{grid-column:2;color:#4a5263}
    .sc-cat-opt .st{grid-column:2;font-size:11.5px;font-weight:700;color:var(--grey,#646363)}
    .sc-cat-opt .st.ok{color:#2f6b3a} .sc-cat-opt .st.bad{color:var(--crimson,#E71C24)}
    .sc-cat-nums{display:grid;grid-template-columns:repeat(3,1fr);gap:6px;margin:4px 8px 8px}
    .sc-cat-nums div{background:#f4f7fb;border-radius:8px;padding:6px 8px}
    .sc-cat-nums b{display:block;font-size:14px;color:var(--royal,#284180)}
    .sc-cat-nums span{font-size:10.5px;color:var(--grey,#646363)}
    .sc-cat-note{border-top:1px solid var(--line,#e3e8f0);margin-top:6px;padding:8px 8px 4px;color:var(--grey,#646363);font-size:11.5px}
    .sc-cat-note a{color:var(--royal,#284180);font-weight:700}
    .sc-cat-say{margin:6px 8px 2px;padding:8px 10px;border-radius:8px;background:#fdf0f0;color:#8f1d22;font-size:12px}
    .sc-cat-say.calm{background:#f4f7fb;color:#284180}
    .sc-cat-say button{margin:6px 6px 0 0;border:1px solid currentColor;background:#fff;color:inherit;font:700 11.5px var(--font,Lato,Arial,sans-serif);border-radius:7px;padding:4px 10px;cursor:pointer}
    @media (max-width:1300px){ .sc-cat-btn small{display:none} }`;
  document.head.appendChild(css);

  const v1Label=`release ${rel.id!=null ? rel.id : '?'}${rel.at ? ` (${day(rel.at)})` : ''}`;
  const wrap=document.createElement('div'); wrap.className='sc-cat';
  const btn=document.createElement('button'); btn.type='button'; btn.id='scCatBtn'; btn.setAttribute('aria-haspopup', 'true'); btn.setAttribute('aria-expanded', 'false');
  btn.className='sc-cat-btn'+(on!=='v1' ? ' v2' : '')+(down ? ' down' : '');
  btn.title=on==='v2' ? `Pricing on SKU Creator V2 (price version ${v2.version}) over ${v1Label}` : down ? `V2 was picked, but it is not answering on ${base}: this page is on V1` : `Pricing on SKU Creator ${v1Label}`;
  if(on==='v3') btn.title=`V3's units (${v3Loops.join(', ')}) in fresh designs, SKU Creator V2 (price version ${v2.version}) for the rest`;
  btn.innerHTML=on==='v3' ? `Catalogue V3 <small>${esc(v3Loops.join(' ')||'')} + V2</small> &#9662;` : on==='v2' ? `Catalogue V2 <small>${esc(v2.version)}</small> &#9662;` : down ? `Catalogue V1 <small>V2 not answering</small> &#9662;` : `Catalogue V1 <small>${esc(v1Label)}</small> &#9662;`;
  wrap.appendChild(btn);
  let pop=null, health=null;

  // V2's own answer to whether it is up (a few hundred bytes; nothing in it is a cost)
  function peek(){
    if(health) return health;
    const ctl=typeof AbortController==='function' ? new AbortController() : null, t=setTimeout(()=>ctl && ctl.abort(), 2500);
    health=fetch(base+'/health', { cache:'no-store', signal:ctl ? ctl.signal : undefined }).then(r=>r.ok ? r.json() : null).catch(()=>null).finally(()=>clearTimeout(t));
    health.then(h=>{ if(!h) setTimeout(()=>{ health=null; }, 3000); });   // asked again on the next open if it was down
    return health;
  }

  function render(){
    const V=window.SCV2 || {}, R=V.release || v2 || {};
    const notSent=(V.not_sent||[]).filter(x=>!/HomeLane Store items$/.test(x.code)), store=(V.not_sent||[]).find(x=>/HomeLane Store items$/.test(x.code));
    pop.innerHTML=`<div class="h">Catalogue this page prices on</div>
      <button type="button" class="sc-cat-opt${on==='v1' ? ' on' : ''}" data-pick="v1"><span class="dot"></span><b>V1: SKU Creator</b>
        <span class="d">${esc(v1Label)}. What Homebook, the website and the deployed SpaceCraft price on.</span></button>
      <button type="button" class="sc-cat-opt${on==='v2' ? ' on' : ''}" data-pick="v2"><span class="dot"></span><b>V2: SKU Creator V2</b>
        <span class="d">Its own store on this Mac: Nucleus's modules priced by its engine. A unit V2 closed or doesn't hold goes in no fresh design, and each design's profit is worked out in V2.</span>
        <span class="st" id="scCatV2">${on!=='v1' ? `On price version ${esc(R.version)}, over release ${esc(R.base)}` : 'Checking V2…'}</span></button>
      <button type="button" class="sc-cat-opt${on==='v3' ? ' on' : ''}" data-pick="v3"><span class="dot"></span><b>V3: SKU Creator V3</b>
        <span class="d">For testing V3 on its own. A fresh design (Design reveal, Redesign, the palette, the kitchen kit) places V3's own units where V3 makes them${v3Loops.length ? ` (live loops: ${esc(v3Loops.join(', '))})` : ''}, drawn, cut and listed from V3's parts. Everything V3 doesn't make yet comes from V2. V3 has no prices of its own: its units are priced as the V2 unit each stands for.</span>
        <span class="st ${V3 ? 'ok' : 'bad'}">${V3 ? `${n(v3Units || Object.keys(V3.units||{}).length)} V3 units for ${n(Object.keys(V3.codes||{}).length)} catalogue codes${V3.made ? `, made ${esc(day(V3.made))}` : ''}` : 'Not on this Mac: make it with npm run v3-catalogue at the Protos root.'}</span></button>
      ${on!=='v1' ? `<div class="sc-cat-nums"><div><b>${n(R.items)}</b><span>units from V2</span></div><div><b>${n((V.gone||[]).length)}</b><span>canvas units it closed or lacks</span></div><div><b>${n(notSent.length)}</b><span>V2 items not sent</span></div></div>` : ''}
      <div id="scCatSay"></div>
      <div class="sc-cat-note">Switching saves this home and opens it again on the other. A saved design keeps its prices, except a unit the other makes at another size, which takes its size and price. For the other's prices throughout, design it afresh (Design reveal or Redesign).${on==='v2' && store ? ` The HomeLane Store's ${n(parseInt(store.code, 10))} items are not in V2's patch yet.` : ''} <a href="${esc(V2_HOME)}/" target="_blank" rel="noopener">Open V2</a></div>`;
    pop.querySelectorAll('[data-pick]').forEach(b=>b.onclick=()=>pick(b.dataset.pick));
    if(on==='v1') peek().then(h=>{ const el=pop && pop.querySelector('#scCatV2'); if(!el) return;
      el.className='st '+(h ? 'ok' : 'bad');
      el.textContent=h ? `Running: price version ${h.latest}` : `Not running on ${base.replace(/^https?:\/\//, '')}. Start it with npm start in SKU Creator V2.`; });
  }
  function say(html, calm){ const el=pop && pop.querySelector('#scCatSay'); if(el) el.innerHTML=html ? `<div class="sc-cat-say${calm ? ' calm' : ''}">${html}</div>` : ''; return el; }
  function open(){ if(pop) return close(); pop=document.createElement('div'); pop.className='sc-cat-pop'; pop.setAttribute('role', 'menu'); wrap.appendChild(pop); btn.setAttribute('aria-expanded', 'true'); render(); }
  function close(){ if(pop){ pop.remove(); pop=null; } btn.setAttribute('aria-expanded', 'false'); }
  btn.onclick=e=>{ e.stopPropagation(); open(); };
  document.addEventListener('mousedown', e=>{ if(pop && !wrap.contains(e.target)) close(); });
  document.addEventListener('keydown', e=>{ if(pop && e.key==='Escape') close(); });

  // the switch: the home saved, the choice kept, the page opened again on it with the same home
  let switching=false;
  async function pick(c, anyway){
    if(switching) return;
    if(c===on && !down) return close();
    if(c==='v3' && !(await fetch('data/v3_catalogue.js', { method:'HEAD' }).then(r=>r.ok).catch(()=>false))){ say('V3\'s catalogue file is not here yet. Make it with <b>npm run v3-catalogue</b> at the Protos root, then pick V3 again.'); return; }
    if((c==='v2' || c==='v3') && !(await fetch('data/v2/hl_catalogue.js', { method:'HEAD' }).then(r=>r.ok).catch(()=>false))){ say('V2\'s catalogue file is not here yet. Make it with <b>npm run spacecraft:export</b> in SKU Creator V2, then pick V2 again.'); return; }
    switching=true; say('Saving this home…', true);
    let home=null, lost=false;
    try{
      if(window.SCHomes && SCHomes.save && typeof layer!=='undefined' && layer.find('.room').length){
        const r=await SCHomes.save({ quiet:true });
        if(r && r.ok && r.id && !r.check) home=r.id; else lost=true;   // a practice home too (this browser's); a test plan being checked is never saved
      }
    }catch(e){ lost=true; }
    if(lost && !anyway){
      switching=false;
      const el=say('This home could not be saved, so what is on the canvas would go with the switch. <br><button data-go>Switch anyway</button><button data-stay>Stay</button>');
      el.querySelector('[data-go]').onclick=()=>pick(c, true); el.querySelector('[data-stay]').onclick=close;
      return;
    }
    let kept=false; try{ localStorage.setItem(KEY, c); kept=localStorage.getItem(KEY)===c; }catch(e){}
    const u=new URL(location.href);
    if(kept) u.searchParams.delete('catalogue'); else u.searchParams.set('catalogue', c);   // a browser that keeps nothing: on the link instead
    if(home) u.searchParams.set('home', home); else u.searchParams.delete('home');
    location.assign(u.toString());
  }

  window.SCCatalogueMenu={ on:()=>on, picked:()=>picked, down:()=>down, pick, open, close };
  function mount(){
    const top=document.querySelector('.ed-top'); if(!top) return;
    top.appendChild(wrap);
    // V2 picked but not answering: said where the release notices are (js/catalogue_sync.js), so nobody prices on V1
    // thinking it is V2
    if(down){
      const el=document.getElementById('scCatNotice') || document.body.appendChild(Object.assign(document.createElement('div'), { id:'scCatNotice' }));
      el.innerHTML=`<span>V2's catalogue file did not load, so this page is on V1 (${esc(v1Label)}). Make it with npm run spacecraft:export in SKU Creator V2, then pick it from the Catalogue menu.</span><button class="cn-later">OK</button>`;
      el.querySelector('.cn-later').onclick=()=>el.remove();
    }
  }
  if(document.readyState==='loading') document.addEventListener('DOMContentLoaded', mount); else mount();
})();
