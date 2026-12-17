/* ===================== SpaceCraft Canvas: simple mode and the designer switch =====================
   PD, 11 Dec 2026 (docs/32_anybody.html): "Anybody basically means a salesperson or a FOCO partner dealer on V3. The
   customer always lives on V4. It is super light, and the interface is just conversation, nothing else." And: "Designers
   should teach the plans, and the admin should also be able to."
   Two modes of the same canvas, the same engine and the same quote:
   - simple    a sales person or a FOCO partner: the home and the conversation, nothing else (js/simple.js). Nothing they
               do teaches a plan (js/planlib.js learn asks SCMode.canTeach()).
   - designer  today's canvas, whole: every panel, tool and menu. Designers and admins teach the plans, as before.
   The mode is the browser's (localStorage 'spacecraft.mode'); ?mode=simple or ?mode=designer sets it for this browser.
   Until PD says otherwise the canvas opens as a designer's on this Mac, as it always has; simple mode is one click on
   the top bar (and the conversation's own switch back). Headless (engine/canvas.cjs) is always designer: the engine
   designs as it always has. Loaded early, before the scripts that ask it. */
(function(){
  if(typeof window==='undefined') return;
  const KEY='spacecraft.mode', MODES=['simple', 'designer'];
  const store=(v)=>{ try{ if(v===undefined) return localStorage.getItem(KEY); localStorage.setItem(KEY, v); }catch(e){ return null; } };
  try{ const q=new URLSearchParams(location.search).get('mode'); if(MODES.includes(q)) store(q); }catch(e){}
  const get=()=>{ if(window.SC_HEADLESS) return 'designer'; const m=store(); return MODES.includes(m) ? m : 'designer'; };
  function set(m){
    if(!MODES.includes(m) || m===get()) return get();
    store(m);
    document.dispatchEvent(new CustomEvent('sc:mode', { detail:{ mode:m } }));
    return m;
  }
  window.SCMode={
    get, set,
    simple:()=>get()==='simple',
    designer:()=>get()==='designer',
    // who teaches the plans (PD, 11 Dec 2026): designers and admins, in designer mode; never in simple mode
    canTeach:()=>get()==='designer',
  };
})();
