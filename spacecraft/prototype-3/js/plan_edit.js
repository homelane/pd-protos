/* ===================== SpaceCraft Canvas — a test plan's plan, on its own =====================
   PD, 23 Oct 2026: "if I am routing to trace the plans via the admin panel, the only thing I'm able to operate is the
   canvas, the plan with the image below it. That's all we do there, and once we come back from it, we're able to go back
   to the core flow. Don't route it via the same canvas as we use for design review".
   - Edit the plan (the Test plans list, js/test_plans.js; admins only) opens editor.html?planedit=<test plan id>: a fresh
     page with that plan and nothing designed, its drawing under it, and only the plan's tools (rooms, doors, windows, the
     Floor plan card, tracing it again). It is never a home: never saved as one, designed, learned from or sent (js/homes.js,
     js/ahead.js keep out of it).
   - The drawing under the plan: the trace kept with a traced plan, lined up as it was traced; else the test plan's own
     drawing, laid over the plan's outline once and lined up by hand (kept with the test plan), with how much shows.
   - Save the plan keeps it as the plan's next version in the plans library (an edited template as template-<id>:
     js/planlib.js), with its trace when it was traced again, and the test plan goes back to To check (its designs follow
     the new plan).
   - Back to test plans and Done leave by a fresh page, so nothing of it stays: the list, or the start (the core flow).
   Not in the headless engine. */
(function(){
  if(window.SC_HEADLESS) return;
  const params=new URLSearchParams(location.search), id=params.get('planedit');
  const esc=s=>String(s==null?'':s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const toast=(h,ms)=>{ if(window.SCHomes && SCHomes.toast) SCHomes.toast(h,ms); };
  const imgUrl=f=>f ? 'test-plans/'+String(f).split('/').map(x=>encodeURIComponent(x).replace(/%2C/gi, ',')).join('/') : null;
  const leave=(hash)=>location.assign(location.pathname+(hash||''));
  window.SCPlanEdit={ go:r=>location.assign(location.pathname+'?planedit='+encodeURIComponent(r.id)), on:()=>!!id };
  if(!id) return;
  window.SC_PLANEDIT=id;
  document.documentElement.classList.add('sc-planedit');

  // only the plan: the design's controls are not shown here
  const st=document.createElement('style'); st.textContent=`
  html.sc-planedit .ed-top > :not(.ed-brand):not(.tag):not(#scWho):not(#pePill){ display:none !important; }
  html.sc-planedit #lib, html.sc-planedit #scChatFab, html.sc-planedit #scAheadOffer, html.sc-planedit #ptNext, html.sc-planedit #scEmpty,
  html.sc-planedit #scHub, html.sc-planedit #scPracticeBar{ display:none !important; }
  html.sc-planedit #tools > .tool:not([data-tool]):not(#planTool):not(.danger){ display:none !important; }
  html.sc-planedit .ed-side > :not(#scPE):not(#psPanel):not(.pe-keep){ display:none !important; }
  #pePill{ margin-left:12px; font:800 12px Lato,Arial,sans-serif; color:#E71C24; background:#fff3f2; border:1px solid #f5c9c6; border-radius:100px; padding:4px 12px; white-space:nowrap; }
  #scPE{ margin:0 0 10px; background:#FAF9F5; border:1px solid #e3e6ec; border-radius:14px; padding:14px; font:600 12.5px Lato,Arial,sans-serif; color:#646363; }
  #scPE .t{ font:900 15px Lato,Arial,sans-serif; color:#284180; margin-bottom:3px; }
  #scPE .m{ line-height:1.45; }
  #scPE .img{ margin:10px 0 6px; height:150px; border-radius:10px; border:1px solid #e3e6ec; background:#fff center/contain no-repeat; cursor:zoom-in; }
  #scPE .row{ display:flex; flex-wrap:wrap; gap:6px; align-items:center; margin-top:8px; }
  #scPE button{ font:800 12px Lato,Arial,sans-serif; border:1px solid #e3e6ec; background:#fff; color:#284180; border-radius:9px; padding:7px 11px; cursor:pointer; }
  #scPE button.pri{ background:#284180; border-color:#284180; color:#fff; }
  #scPE button.on{ background:#EAF4FB; border-color:#8CC0E5; }
  #scPE input[type=range]{ width:110px; accent-color:#284180; }
  #scPE .st{ margin-top:8px; font-size:12px; }
  #scPEbig{ position:fixed; inset:0; z-index:100030; background:rgba(20,22,26,.6); display:flex; align-items:center; justify-content:center; padding:24px; cursor:zoom-out; }
  #scPEbig img{ max-width:100%; max-height:100%; border-radius:12px; background:#fff; box-shadow:0 26px 80px rgba(0,0,0,.4); }`;
  document.head.appendChild(st);

  let r=null, base='', traced=false, leaving=false;
  const sig=()=>{ try{ const p=SCHomes.snapshot().plan; return JSON.stringify([p.rooms, p.openings]); }catch(e){ return ''; } };
  const changed=()=>sig()!==base;
  const draft=()=>window.PlanStage && PlanStage.status && PlanStage.status()==='draft';

  /* ---------------- the drawing under the plan (a plan with no trace kept) ---------------- */
  const UL={ layer:null, img:null, tr:null, aligning:false };
  // the drawing's dark lines in crimson, the paper clear (as js/plantrace.js shows a trace)
  const inkOf=im=>{ const MAX=2000, k=Math.min(1, MAX/Math.max(im.naturalWidth, im.naturalHeight)), c=document.createElement('canvas');
    c.width=Math.round(im.naturalWidth*k); c.height=Math.round(im.naturalHeight*k); const x=c.getContext('2d'); x.drawImage(im, 0, 0, c.width, c.height);
    const d=x.getImageData(0, 0, c.width, c.height);
    for(let p=0;p<d.data.length;p+=4){ const l=0.299*d.data[p]+0.587*d.data[p+1]+0.114*d.data[p+2]; d.data[p]=231; d.data[p+1]=28; d.data[p+2]=36; d.data[p+3]=Math.max(0, Math.min(255, (235-l)*1.6)); }
    x.putImageData(d, 0, 0); return c; };
  // the plan's outline on the canvas: where the drawing goes the first time
  const outline=()=>{ const rs=layer.find('.room'); if(!rs.length) return { x:60, y:60, w:600, h:400 };
    let x0=Infinity, y0=Infinity, x1=-Infinity, y1=-Infinity; rs.forEach(n=>{ x0=Math.min(x0, n.x()); y0=Math.min(y0, n.y()); x1=Math.max(x1, n.x()+n.width()); y1=Math.max(y1, n.y()+n.height()); });
    return { x:x0, y:y0, w:x1-x0, h:y1-y0 }; };
  async function underlay(){
    if(UL.layer || !r.image) return false;
    const im=new Image(); im.src=imgUrl(r.image);
    try{ await im.decode(); }catch(e){ toast('The drawing did not load.'); return false; }
    const c=inkOf(im), a=r.underlay, o=outline(), k=a ? a.scale : Math.min(o.w/c.width, o.h/c.height);
    UL.layer=new Konva.Layer({ listening:false }); stage.add(UL.layer); if(typeof uiLayer!=='undefined') uiLayer.moveToTop();
    UL.img=new Konva.Image({ image:c, x:a ? a.x : o.x+(o.w-c.width*k)/2, y:a ? a.y : o.y+(o.h-c.height*k)/2, scaleX:k, scaleY:k, opacity:a && a.opacity!=null ? a.opacity : 0.55, draggable:false });
    UL.layer.add(UL.img); UL.layer.batchDraw();
    return true;
  }
  // line it up: the drawing takes the clicks (drag it, pull a corner) until Done lining up; then the plan has them again
  function align(on){
    if(!UL.layer) return;
    UL.aligning=on; UL.layer.listening(on); UL.img.draggable(on);
    if(on){ UL.tr=new Konva.Transformer({ nodes:[UL.img], keepRatio:true, rotateEnabled:false, enabledAnchors:['top-left','top-right','bottom-left','bottom-right'], borderStroke:'#284180', anchorStroke:'#284180' });
      UL.layer.add(UL.tr); if(typeof setTool==='function') setTool('select'); }
    else if(UL.tr){ UL.tr.destroy(); UL.tr=null; keepAlignment(); }
    UL.layer.batchDraw(); paint();
  }
  async function keepAlignment(){
    if(!UL.img) return;
    r.underlay={ x:Math.round(UL.img.x()*10)/10, y:Math.round(UL.img.y()*10)/10, scale:+UL.img.scaleX().toFixed(5), opacity:+UL.img.opacity().toFixed(2) };
    if(window.SCTestPlans && SCTestPlans.save && await SCTestPlans.save(r)) toast('The drawing stays lined up there for this test plan.', 3500);
  }
  function opacity(v){
    if(UL.img){ UL.img.opacity(v); UL.layer.batchDraw(); }
    const ov=window.PlanTrace && PlanTrace._state && document.querySelector('#ptOverlayBar input');   // a kept trace: its own slider
    if(ov){ ov.value=Math.round(v*100); ov.dispatchEvent(new Event('input')); }
  }

  /* ---------------- trace it again from its drawing ---------------- */
  async function retrace(){
    if(!r.image) return toast('No drawing kept for this test plan.');
    if(changed() && !confirm('Trace it again? The changes on the canvas are replaced by the new trace.')) return;
    try{ const b=await (await fetch(imgUrl(r.image))).blob(); const name=String(r.image).split('/').pop();
      if(UL.layer){ UL.layer.destroy(); UL.layer=null; UL.img=null; }
      await PlanTrace.openWith(new File([b], name, { type:b.type || 'image/jpeg' })); traced=true; }
    catch(e){ toast('The drawing did not open in the plan reader.'); }
  }

  /* ---------------- save, leave ---------------- */
  async function save(){
    if(!draft() && !changed()) return toast('Nothing changed on the plan since it opened.');
    if(!draft()) PlanStage.edit();
    PlanStage.finalize();
    if(draft()) return toast('Not saved: the Floor plan card lists what to fix first.', 5000);
    await new Promise(res=>setTimeout(res, 400));                                    // js/planlib.js confirms the version
    r.checks=null; if(r.status==='verified'){ r.status='check'; r.verified=null; }
    const d=new Date(); r.planEdited={ at:new Date(d-d.getTimezoneOffset()*60000).toISOString().slice(0,19), by:(window.SC_DEPLOY && SC_DEPLOY.me) ? (SC_DEPLOY.me.name || SC_DEPLOY.me.email) : 'PD' };
    if(window.SCTestPlans && SCTestPlans.save) await SCTestPlans.save(r);
    base=sig(); paint();
    toast(`${esc(r.name)}: the plan is saved. Check it again from the Test plans list (its designs follow the new plan).`, 7000);
  }
  function go(hash){
    if(UL.aligning) align(false);
    if((draft() || traced) && changed() && !confirm('Leave without saving the plan? Its changes are lost.')) return;
    leaving=true; leave(hash);
  }

  /* ---------------- the card ---------------- */
  function paint(){
    const side=document.querySelector('.ed-side'); if(!side) return;
    let el=document.getElementById('scPE'); if(!el){ el=document.createElement('div'); el.id='scPE'; }
    if(side.firstChild!==el) side.insertBefore(el, side.firstChild);                          // above the Floor plan card
    if(!r){ el.innerHTML=`<div class="t">Editing a test plan</div><div class="m" id="peMsg">Opening it…</div><div class="row"><button data-a="done">Done</button></div>`;
      el.querySelector('[data-a="done"]').onclick=()=>leave(); return; }
    const kept=window.PlanTrace && PlanTrace._state && PlanTrace._state.applied, d=draft();
    el.innerHTML=`<div class="t">${esc(r.name)}: the plan</div>
      <div class="m">Rooms, doors and windows only: nothing is designed here. ${d ? 'Change it on the canvas, then save it.' : 'Edit the plan to change it.'}</div>
      ${r.image ? `<div class="img" data-a="big" title="Open the drawing large" style="background-image:url('${imgUrl(r.image)}')"></div>` : '<div class="st">No drawing kept for this test plan.</div>'}
      ${kept || UL.layer ? `<div class="row"><span>The drawing under the plan</span><input type="range" min="0" max="100" value="${Math.round((UL.img ? UL.img.opacity() : 0.55)*100)}" data-a="op"></div>` : ''}
      ${r.image && !kept ? `<div class="row">${UL.layer ? `<button data-a="align" class="${UL.aligning ? 'on' : ''}">${UL.aligning ? 'Done lining up' : 'Line it up'}</button>` : '<button data-a="under">Show it under the plan</button>'}<button data-a="trace">Trace it again</button></div>` : ''}
      ${r.image && kept ? '<div class="row"><button data-a="trace">Trace it again</button></div>' : ''}
      <div class="row"><button class="pri" data-a="save">${d ? 'Save the plan' : 'Edit the plan'}</button><button data-a="list">Back to test plans</button><button data-a="done">Done</button></div>
      ${r.planEdited ? `<div class="st">Last saved by ${esc(r.planEdited.by)}, ${esc(new Date(r.planEdited.at).toLocaleString('en-IN', { day:'numeric', month:'short', hour:'2-digit', minute:'2-digit' }))}.</div>` : ''}
      ${UL.aligning ? '<div class="st">Drag the drawing, or pull a corner, until its walls sit on the plan\'s. The plan takes clicks again when you are done.</div>' : ''}`;
    const q=s=>el.querySelector(s);
    if(q('[data-a="big"]')) q('[data-a="big"]').onclick=()=>{ const b=document.createElement('div'); b.id='scPEbig'; b.innerHTML=`<img src="${imgUrl(r.image)}" alt="">`; b.onclick=()=>b.remove(); document.body.appendChild(b); };
    if(q('[data-a="op"]')) q('[data-a="op"]').oninput=e=>opacity(e.target.value/100);
    if(q('[data-a="op"]') && UL.img) q('[data-a="op"]').onchange=()=>{ if(!UL.aligning) keepAlignment(); };
    if(q('[data-a="under"]')) q('[data-a="under"]').onclick=async()=>{ if(await underlay()) paint(); };
    if(q('[data-a="align"]')) q('[data-a="align"]').onclick=()=>align(!UL.aligning);
    if(q('[data-a="trace"]')) q('[data-a="trace"]').onclick=retrace;
    q('[data-a="save"]').onclick=()=>{ if(draft()) save(); else { PlanStage.edit(); paint(); } };
    q('[data-a="list"]').onclick=()=>go('#testplans');
    q('[data-a="done"]').onclick=()=>go();
  }
  function pill(){
    const top=document.querySelector('.ed-top'); if(!top || document.getElementById('pePill')) return;
    const p=document.createElement('span'); p.id='pePill'; p.textContent='Editing a test plan'; top.insertBefore(p, top.querySelector('.tag'));
  }

  /* ---------------- open it ---------------- */
  async function boot(){
    pill(); paint();
    // the selected room's sizes stay to hand: the Selected section, nothing else of the panel
    const sel=document.getElementById('prop'), sec=sel && sel.closest('.side-sec'); if(sec) sec.classList.add('pe-keep');
    try{ if(window.HL_READY) await HL_READY; }catch(e){}
    if(window.SC_DEPLOY && !SC_DEPLOY.me) await new Promise(res=>document.addEventListener('sc:me', res, { once:true }));
    const say=t=>{ const m=document.getElementById('peMsg'); if(m) m.textContent=t; };
    if(!window.SCTestPlans || !SCTestPlans.admin()) return say('Only SpaceCraft\'s admins edit the test plans.');
    r=((await SCTestPlans.load())||[]).find(x=>x.id===id);
    if(!r || !r.plan || !r.plan.id) return say('That test plan is not in the list.');
    Object.assign(SC_PROJECT, { source:'planedit', key:null, rosterId:null, tempId:null, libraryId:null, first:null });
    const ok=await SCTemplates.loadPlan(r.plan.id, { design:false, confirm:false });
    if(ok===false) return say('Its plan is not in the plans library any more: Use another plan, in the Test plans list.');
    // the plan in the library this saves to: the plan itself, or an edited template's version (template-<id>)
    const lid=r.plan.kind==='template' ? 'template-'+r.plan.id : r.plan.id;
    const p=await PlanLib.setCurrent(lid);
    if(p && p.trace) await PlanTrace.restoreTrace(p.trace);
    else if(r.image && r.underlay) await underlay();
    base=sig();
    PlanStage.edit();
    if(typeof zoomFit==='function') zoomFit();
    if(typeof showHint==='function') showHint(`${r.name}: change the rooms, doors and windows on the canvas, then Save the plan.`, 6000);
    paint();
  }
  // a retrace replaces the plan (js/plantrace.js): the card follows it
  document.addEventListener('sc:traced', ()=>setTimeout(paint, 300));
  document.addEventListener('sc:plan', ()=>setTimeout(paint, 0));
  window.addEventListener('beforeunload', e=>{ if(r && !leaving && (draft() || traced) && changed()){ e.preventDefault(); e.returnValue=''; } });
  if(document.readyState==='loading') document.addEventListener('DOMContentLoaded', ()=>setTimeout(boot, 0)); else setTimeout(boot, 0);
})();
