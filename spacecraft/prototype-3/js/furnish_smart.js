/* ===================== SpaceCraft v3: furnishing that knows the room (PD, 14 Dec 2026) =====================
   PD: "we already have other furniture placement. It just needs to be a little bit more intelligent than the bland version
   we have right now." The Add panel (js/finder.js) lists the whole catalogue by folder. Above it now, for the room in hand:
   what the room already has, what it is missing (what a room of its kind is made of: the ones PD made a rule of marked
   must), and for each missing piece the few catalogue picks that fit this room's free floor or wall, one click to place
   (the finder's own add, where it puts things). With no room selected, the home: each room and what it still lacks, a
   click to go to it. Furnish, then For room, on the left rail (js/rail_tiers.js) opens it.
   What a room is made of is written here, with its source; a piece is "there" when something placed in the room says so
   by its name or role. */
(function(){
  if(window.SC_HEADLESS || typeof document==='undefined') return;
  const esc=s=>String(s==null ? '' : s).replace(/[&<>"]/g, c=>({ '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;' })[c]);
  const inr=n=>'₹'+Math.round(n||0).toLocaleString('en-IN');
  const PD_LIVING='PD, 21 Oct 2026: a TV unit and its panel in every living room', PD_BED='PD, 21 Oct 2026: the bed first', PD_WARD='the baseline rules: each bedroom its wardrobe',
    PD_KIT='PD, 12 Dec 2026: the kitchen essentials are a must';
  // what a room of each kind is made of: must (a rule of PD's) or usual (what most homes have)
  const NEEDS={
    living:[ { t:'TV unit', re:/\btv\b|television|entertainment/i, q:'tv unit', must:PD_LIVING, kind:'unit' },
             { t:'Sofa', re:/sofa|sectional|couch|seater/i, q:'sofa' }, { t:'Coffee table', re:/coffee|centre table|center table/i, q:'coffee table' },
             { t:'Side table', re:/side table|end table|corner table/i, q:'side table' } ],
    dining:[ { t:'Dining table', re:/dining/i, q:'dining table' }, { t:'Crockery unit', re:/crockery|sideboard|bar unit|buffet/i, q:'crockery unit' } ],
    bedroom:[ { t:'Bed', re:/\bbed\b(?!side)|bed ?frame|queen|king size/i, q:'bed', must:PD_BED }, { t:'Wardrobe', re:/wardrobe|almirah/i, q:'wardrobe', must:PD_WARD, kind:'unit' },
              { t:'Bedside table', re:/bedside|night ?stand/i, q:'bedside table' }, { t:'Dresser', re:/dresser|dressing/i, q:'dresser' } ],
    kitchen:[ { t:'Sink', re:/sink/i, q:'sink', must:PD_KIT }, { t:'Hob', re:/\bhob\b|cooktop/i, q:'hob', must:PD_KIT }, { t:'Chimney', re:/chimney|hood/i, q:'chimney', must:PD_KIT },
              { t:'Refrigerator', re:/fridge|refrigerator/i, q:'refrigerator', must:PD_KIT }, { t:'Bottle pull-out', re:/pull ?-?out|bottle/i, q:'pull out', must:PD_KIT, kind:'unit' },
              { t:'Wall units', re:/\bwall\b/i, q:'wall unit', must:PD_KIT, kind:'unit' } ],
  };
  const kindOf=r=>{ const t=String(r.getAttr('rtype')||''), n=String(r.getAttr('roomLabel')||'').toLowerCase();
    return /kitchen/.test(t+n) ? 'kitchen' : /dining/.test(t+n) ? 'dining' : /living|family|lounge/.test(t+n) ? 'living' : /bed|dress/.test(t+n) && !/bath/.test(n) ? 'bedroom' : null; };
  const FROOM={ living:'Living', dining:'Dining', bedroom:'Bedroom', kitchen:'Kitchen' };
  const label=r=>String(r.getAttr('roomLabel')||'').replace(/\s*\(\d+\)$/, '');
  // what a placed piece says it is
  function said(n){ const out=[];
    const s=typeof SKUS!=='undefined' ? SKUS[n.getAttr('skuId')] : null; if(s) out.push(s.name, s.n, s.cat);
    const m=typeof MODULES!=='undefined' ? MODULES[n.getAttr('modType')] : null; if(m){ out.push(m.n, m.d2, m.kind); if(m.hl) out.push(m.hl.name, m.hl.role, m.hl.group); }
    out.push(n.getAttr('skuId'), n.getAttr('modType'), n.getAttr('label'), n.getAttr('name')); return out.filter(Boolean).join(' ').replace(/_/g, ' '); }
  // the room's parts (a room drawn in parts is one room) and what is placed in them
  const parts=r=>typeof layer==='undefined' ? [] : layer.find('.room').filter(x=>label(x)===label(r));
  function placed(r){ const P=new Set(parts(r)); if(typeof roomOf!=='function') return [];
    return layer.find('.sku').concat(layer.find('.modular')).filter(n=>{ try{ return P.has(roomOf(n)); }catch(e){ return false; } }); }
  function check(r){ const k=kindOf(r); if(!k) return null;
    const hay=placed(r).map(said);
    const needs=NEEDS[k].map(nd=>Object.assign({}, nd, { has:hay.find(h=>nd.re.test(h)) || null }));
    return { r, k, name:label(r), needs, missing:needs.filter(n=>!n.has) }; }
  // the catalogue's picks for a missing piece: live, the right kind, fitting this room; the finder's own order
  function picks(nd, r, n){ if(!window.SCFinder) return [];
    let L=[]; try{ L=(SCFinder.search(nd.q, { room:FROOM[kindOf(r)] }).list || []); if(!L.length) L=SCFinder.search(nd.q, {}).list || []; }catch(e){ return []; }
    const out=[]; for(const e of L){ if(out.length>=(n||3)) break; const x=e.e || e;
      if(x.status!=='live' || !['furniture','unit','appliance'].includes(x.kind) || (nd.kind && x.kind!==nd.kind && !(nd.kind==='unit' && x.kind==='appliance'))) continue;
      let f=null; try{ f=SCFinder.fits(x.key, r); }catch(err){} if(f===false) continue; out.push(x); }
    return out; }
  const homeRooms=()=>{ const seen=new Set(); return (typeof layer==='undefined' ? [] : layer.find('.room')).filter(r=>{ const l=label(r); if(!kindOf(r) || seen.has(l)) return false; seen.add(l); return true; })
    .map(r=>parts(r).sort((a,b)=>b.width()*b.height()-a.width()*a.height())[0]); };
  function roomInHand(){ const s=typeof selected!=='undefined' ? selected : null; if(!s) return null;
    if(s.hasName && s.hasName('room')) return s; try{ return typeof roomOf==='function' ? roomOf(s) : null; }catch(e){ return null; } }

  const CSS=`#fsBox{ border-bottom:1px solid #eef0f4; padding:10px 12px 12px; font:12.5px Lato,Arial; }
  #fsBox .fs-h{ display:flex; align-items:baseline; gap:6px; } #fsBox .fs-h b{ font-size:13.5px; color:#284180; } #fsBox .fs-h span{ color:#646363; font-size:11.5px; }
  #fsBox .fs-has{ color:#646363; font-size:11.5px; margin-top:3px; } #fsBox .fs-has i{ font-style:normal; color:#284180; }
  #fsBox .fs-n{ margin-top:9px; } #fsBox .fs-n>div:first-child{ display:flex; align-items:center; gap:6px; font-weight:700; color:#000; }
  #fsBox .fs-m{ font:800 9.5px Lato,Arial; letter-spacing:.04em; text-transform:uppercase; color:#E71C24; border:1px solid #f3b4b6; border-radius:4px; padding:0 4px; }
  #fsBox .fs-p{ display:flex; flex-direction:column; gap:4px; margin-top:5px; }
  #fsBox .fs-p button{ display:flex; justify-content:space-between; gap:8px; text-align:left; border:1px solid #e3e6ec; background:#fff; border-radius:7px; padding:6px 8px; cursor:pointer; font:12px Lato,Arial; color:#000; }
  #fsBox .fs-p button:hover{ border-color:#8CC0E5; background:#f5f9fd; } #fsBox .fs-p small{ color:#646363; white-space:nowrap; }
  #fsBox .fs-more{ border:none; background:none; color:#3777B6; font:700 11.5px Lato,Arial; cursor:pointer; padding:3px 0 0; }
  #fsBox .fs-none{ color:#646363; font-size:11.5px; margin-top:4px; }
  #fsBox .fs-r{ display:flex; justify-content:space-between; gap:8px; width:100%; text-align:left; border:none; border-top:1px solid #f0f2f6; background:none; padding:7px 0; cursor:pointer; font:12.5px Lato,Arial; }
  #fsBox .fs-r b{ color:#284180; } #fsBox .fs-r span{ color:#646363; font-size:11.5px; text-align:right; } #fsBox .fs-r .ok{ color:#284180; }`;

  function render(){
    const lib=document.getElementById('lib'), grid=document.getElementById('skuGrid'); if(!lib || !grid || !grid.parentElement) return;
    let box=document.getElementById('fsBox');
    const q=(document.getElementById('fdQ')||{}).value, off=document.querySelector('.ed-app.lib-off');
    if(off || (q && q.trim()) || typeof layer==='undefined' || !layer.find('.room').length){ if(box) box.style.display='none'; return; }
    if(!box){ box=document.createElement('div'); box.id='fsBox'; }
    if(box.nextElementSibling!==grid) grid.parentElement.insertBefore(box, grid);
    box.style.display='';
    const r=roomInHand(), C=r && check(r);
    if(C){
      const has=C.needs.filter(n=>n.has).map(n=>n.t);
      box.innerHTML=`<div class="fs-h"><b>For ${esc(C.name)}</b><span>${C.missing.length ? `${C.missing.length} missing` : 'has what it needs'}</span></div>
        ${has.length ? `<div class="fs-has">Has <i>${has.map(esc).join(', ')}</i></div>` : ''}
        ${C.missing.map((nd, i)=>{ const P=picks(nd, r);
          return `<div class="fs-n"><div>${esc(nd.t)}${nd.must ? `<span class="fs-m" title="${esc(nd.must)}">must</span>` : ''}</div>
            ${P.length ? `<div class="fs-p">${P.map(e=>`<button data-add="${esc(e.key)}" title="Place it in ${esc(C.name)}"><span>${esc(e.name)}</span><small>${e.w ? `${e.w}×${e.d||'?'} · ` : ''}${inr(e.price)}${e.per ? '/'+e.per : ''}</small></button>`).join('')}</div>`
              : `<div class="fs-none">Nothing in the catalogue fits the room's free space.</div>`}
            <button class="fs-more" data-q="${esc(nd.q)}">More ${esc(nd.t.toLowerCase())}s in the catalogue</button></div>`; }).join('')}`;
    } else {
      const R=homeRooms().map(check).filter(Boolean);
      box.innerHTML=`<div class="fs-h"><b>The home</b><span>select a room to furnish it</span></div>
        ${R.map(c=>`<button class="fs-r" data-room="${esc(c.name)}"><b>${esc(c.name)}</b>${c.missing.length ? `<span>missing ${c.missing.map(n=>esc(n.t.toLowerCase())+(n.must ? ' (must)' : '')).join(', ')}</span>` : '<span class="ok">has what it needs</span>'}</button>`).join('')}`;
    }
    box.querySelectorAll('[data-add]').forEach(b=>b.onclick=()=>{ const room=roomInHand(); const res=SCFinder.add(b.dataset.add, { room }); if(res && room && typeof selectNode==='function') selectNode(room); later(); });
    box.querySelectorAll('[data-q]').forEach(b=>b.onclick=()=>SCFinder.open(b.dataset.q));
    box.querySelectorAll('[data-room]').forEach(b=>b.onclick=()=>{ const r=homeRooms().find(x=>label(x)===b.dataset.room); if(r && typeof selectNode==='function') selectNode(r); later(); });
  }
  let t=0; const later=()=>{ clearTimeout(t); t=setTimeout(()=>{ try{ render(); }catch(e){ console.warn('[furnish]', e); } }, 250); };
  function open(){ const app=document.querySelector('.ed-app'); if(app && app.classList.contains('lib-off') && typeof toggleLib==='function') toggleLib();
    const q=document.getElementById('fdQ'); if(q && q.value){ q.value=''; q.dispatchEvent(new Event('input', { bubbles:true })); }
    later(); setTimeout(()=>{ const b=document.getElementById('fsBox'); if(b) b.scrollIntoView({ block:'start' }); }, 400); }
  function hook(){
    const st=document.createElement('style'); st.textContent=CSS; document.head.appendChild(st);
    ['selectNode', 'updateSummary', 'toggleLib'].forEach(k=>{ const f=window[k]; if(typeof f==='function' && !f.__fs){ window[k]=function(){ const r=f.apply(this, arguments); later(); return r; }; window[k].__fs=true; } });
    document.addEventListener('input', e=>{ if(e.target && e.target.id==='fdQ') later(); }, true);
    document.addEventListener('sc:home', later); later(); }
  const go=()=>setTimeout(hook, 700);
  if(document.readyState==='loading') document.addEventListener('DOMContentLoaded', go); else go();
  window.SCFurnish={ open, render, check:r=>check(r), needs:NEEDS };
})();
