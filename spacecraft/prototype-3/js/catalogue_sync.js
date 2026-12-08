/* ===================== SpaceCraft Canvas: the live catalogue and its releases =====================
   SKU Creator keeps the one live catalogue and pushes it here as numbered releases (npm run export:spacecraft,
   run by SKU Creator's server whenever the live catalogue changes). A release writes:
     data/hl_catalogue.js           the catalogue, with HL_CATALOGUE.release and HL_CATALOGUE.retired (SKUs that are
                                    discontinued or off the canvas now, at the version they last went out at)
     data/hl_catalogue_release.json the release manifest: what was added, changed and retired
     data/catalogue_impact.json     the saved homes that use a retired SKU, with their designer
   This file:
     - flags a discontinued unit on the canvas (a red dashed outline on the plan) and, while the open design uses
       one, shows the designer a banner naming them, with Select to go to each and replace it;
     - polls the manifest and, when a newer release is out, says so with Reload;
     - gives the rest of the canvas what it needs: SCCatalogue.release(), .blocking() (the discontinued units in
       the open design, e.g. to hold Lock quote), .impact(), and .alerts() (homes to act on, by designer). */
(function(){
  const cat = window.HL_CATALOGUE || {};
  const loaded = cat.release || null;                 // {id, at, count}
  const MANIFEST = 'data/hl_catalogue_release.json', IMPACT = 'data/catalogue_impact.json', POLL_MS = 5*60*1000;
  const esc = s => String(s==null?'':s).replace(/[&<>"]/g, c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));

  // the discontinued units in the open design, grouped by SKU: [{code, name, reason, count, nodes}]
  function blocking(){
    if(typeof layer==='undefined') return [];
    const by = new Map();
    layer.find('.modular').forEach(g=>{
      const d = MODULES[g.getAttr('modType')];
      if(!d || !d.discontinued) return;
      const code = (d.hl && d.hl.code) || g.getAttr('modType');
      const e = by.get(code) || { code, name:(d.hl && d.hl.name) || d.n, reason:(d.hl && d.hl.retired_reason) || 'discontinued', count:0, nodes:[] };
      e.count++; e.nodes.push(g); by.set(code, e);
    });
    return [...by.values()];
  }
  const impact = () => blocking().map(({ code, name, reason, count }) => ({ code, name, reason, count }));

  // homes to act on, by designer (from the last release's report)
  async function alerts(){
    try{
      const r = await fetch(IMPACT, { cache:'no-store' }); if(!r.ok) return { release:null, byDesigner:{}, homes:[] };
      const j = await r.json(), byDesigner = {};
      (j.homes||[]).forEach(h=>{ const k = h.designer || 'No designer'; (byDesigner[k] = byDesigner[k] || []).push(h); });
      return { release:j.release, at:j.at, homes:j.homes||[], byDesigner };
    }catch(e){ return { release:null, byDesigner:{}, homes:[] }; }
  }

  // ---- a discontinued unit on the plan: a red dashed outline
  const _draw = window.drawModule2D;
  if(typeof _draw==='function'){
    window.drawModule2D = function(g, def, Lpx, Dpx, fk){
      const r = _draw.apply(this, arguments);
      if(def && def.discontinued) g.add(new Konva.Rect({ x:0, y:0, width:Lpx, height:Dpx, stroke:'#E71C24', strokeWidth:2, dash:[6,4], listening:false, name:'discontinued-mark' }));
      return r;
    };
  }

  // ---- the banner over the canvas while the open design uses a discontinued unit
  const css = document.createElement('style');
  css.textContent = `
  #scCatBanner{ position:fixed; left:50%; transform:translateX(-50%); top:64px; z-index:99990; max-width:760px; background:#fff4f4; border:1px solid #f3b9bb; color:#7a1216;
    border-radius:12px; box-shadow:0 8px 28px rgba(0,0,0,.14); padding:10px 14px; font:600 12.5px Lato,Arial; display:flex; gap:10px; align-items:flex-start; }
  #scCatBanner b{ color:#a3141b; } #scCatBanner .cb-items{ display:flex; flex-wrap:wrap; gap:6px; margin-top:6px; }
  #scCatBanner button{ border:1px solid #e3a3a6; background:#fff; color:#a3141b; border-radius:8px; padding:4px 9px; font:700 11.5px Lato,Arial; cursor:pointer; }
  #scCatBanner .cb-x{ border:none; background:none; color:#a3141b; font-size:16px; padding:0 2px; margin-left:auto; }
  #scCatNotice{ position:fixed; right:18px; bottom:18px; z-index:99991; background:#284180; color:#fff; border-radius:12px; padding:10px 14px; font:600 12.5px Lato,Arial;
    box-shadow:0 8px 28px rgba(0,0,0,.2); display:flex; gap:10px; align-items:center; max-width:420px; }
  #scCatNotice button{ border:none; border-radius:8px; padding:5px 10px; font:800 11.5px Lato,Arial; cursor:pointer; background:#fff; color:#284180; }
  #scCatNotice .cn-later{ background:transparent; color:#cdd8f2; }`;
  document.head.appendChild(css);

  let hiddenFor = null, lastSig = '';
  function render(){
    const list = blocking(), sig = list.map(x=>x.code+':'+x.count).join('|');
    let el = document.getElementById('scCatBanner');
    if(!list.length || hiddenFor===sig){ if(el) el.remove(); lastSig = sig; return; }
    if(el && sig===lastSig) return;
    lastSig = sig;
    if(!el){ el = document.createElement('div'); el.id = 'scCatBanner'; el.setAttribute('role','alert'); document.body.appendChild(el); }
    const n = list.reduce((s,x)=>s+x.count, 0);
    el.innerHTML = `<div><b>${n} discontinued unit${n>1?'s':''} in this design.</b> ${n>1?'They are':'It is'} no longer in the live catalogue${loaded?` (release ${loaded.id})`:''}: replace ${n>1?'them':'it'} before you lock the quote.
      <div class="cb-items">${list.map((x,i)=>`<button data-i="${i}" title="Select it on the canvas, then Replace">${esc(x.name)} · ${esc(x.code)}${x.count>1?` ×${x.count}`:''}</button>`).join('')}</div></div>
      <button class="cb-x" title="Hide until it changes" aria-label="Hide">×</button>`;
    el.querySelectorAll('button[data-i]').forEach(b=> b.onclick = ()=>{
      const x = list[+b.dataset.i], g = x && x.nodes[0];
      if(g && typeof selectNode==='function'){ selectNode(g); if(typeof layer!=='undefined') layer.batchDraw(); }
    });
    el.querySelector('.cb-x').onclick = ()=>{ hiddenFor = sig; el.remove(); };
  }
  setInterval(render, 2000);

  // ---- a newer release: say so, with Reload (the open design is saved as usual first)
  let told = null;
  async function poll(){
    try{
      const r = await fetch(MANIFEST, { cache:'no-store' }); if(!r.ok) return;
      const m = await r.json();
      // the manifest is V1's release; on SKU Creator V2's catalogue (its release id 'v2-pv-…', the default since 15 Nov 2026)
      // V1's number is no newer release of it (it compared as a number with V2's id, so the banner offered release 62 always)
      if(!loaded || /^v2-/.test(String(loaded.id||'')) || !m.release || m.release <= loaded.id || told===m.release) return;
      told = m.release;
      const parts = [m.added && m.added.length && `${m.added.length} added`, m.changed && m.changed.length && `${m.changed.length} changed`,
        m.retired && m.retired.length && `${m.retired.length} discontinued`].filter(Boolean).join(', ');
      const el = document.getElementById('scCatNotice') || document.body.appendChild(Object.assign(document.createElement('div'), { id:'scCatNotice' }));
      el.innerHTML = `<span>The catalogue was updated: release ${m.release}${parts?` (${parts})`:''}. Reload to use it: a saved design keeps the prices it was quoted at; what you change or add, and a new design, is priced on it.</span><button class="cn-go">Reload</button><button class="cn-later">Later</button>`;
      el.querySelector('.cn-go').onclick = async ()=>{ try{ if(window.SCHomes && SCHomes.save) await SCHomes.save({ quiet:true }); }catch(e){} location.reload(); };
      el.querySelector('.cn-later').onclick = ()=> el.remove();
    }catch(e){ /* offline or no manifest yet */ }
  }
  // the homes to act on change as designers fix them (SKU Creator refreshes the report on every check): tell the
  // start screen's "Needs attention" (js/homes.js listens for sc:catalogue)
  let impactSig = null;
  async function pollImpact(){
    try{
      const r = await fetch(IMPACT, { cache:'no-store' }); if(!r.ok) return;
      const j = await r.json(), sig = JSON.stringify((j.homes||[]).map(h=>[h.id, h.items.map(i=>i.code+':'+i.count)]));
      if(impactSig!==null && sig!==impactSig) document.dispatchEvent(new CustomEvent('sc:catalogue', { detail:{ release:j.release, homes:(j.homes||[]).length } }));
      impactSig = sig;
    }catch(e){ /* no report yet */ }
  }
  setTimeout(poll, 20*1000); setInterval(poll, POLL_MS);
  pollImpact(); setInterval(pollImpact, 60*1000);

  window.SCCatalogue = { release:()=>loaded, blocking, impact, alerts, poll, pollImpact };
})();
