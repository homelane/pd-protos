/* ===================== SpaceCraft Canvas — the journey player's steps =====================
   Protos' journey player (`npm run journey`) plays a test journey step by step across the apps. SpaceCraft's steps run
   here, on screen, in the tab that is open: the player queues a step on this tab's server (serve-spacecraft.py,
   POST /api/journey/do), this tab takes it (GET /api/journey/next, every second), runs it as a designer would, and
   answers (POST /api/journey/done). A step that can't run says why (locked, no plan, Homebook not running).
     open {id}            a home by its ID (a Homebook home with a shared floor plan opens on its trace)
     trace                the shared plan's trace: the confirmed plan it matches, put in place
     confirmPlan          the plan made final (it already is when it came confirmed)
     reveal               Design reveal, in the brief's looks
     options {list}       options made from the design on the canvas: [{ name, kitchen, wardrobe, tv }]; a room the
                          brief styles on its own (a kids room) keeps its style
     pick {option}        an option on the canvas, by its letter or name
     lock                 the quotation locked: its BOM and cut list
     send {option}        to Homebook: a locked version with quote.used and its BOM, else the design and quote; with
                          the 2D plan as a drawing either way
   Loaded last (after js/lock.js, js/options.js, js/kitchen_styles.js). */
(function(){
  const API='/api/journey';
  const sleep=ms=>new Promise(r=>setTimeout(r, ms));
  const toast=(h,ms)=>{ if(window.SCHomes && SCHomes.toast) SCHomes.toast(h,ms); };
  const esc=s=>String(s==null?'':s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const until=async(ok, ms, every)=>{ const t0=Date.now(); while(!ok()){ if(Date.now()-t0>ms) return false; await sleep(every||250); } return true; };
  const rooms=()=>layer.find('.room').length, units=()=>layer.find('.modular').length;
  const payable=()=>{ try{ return quoteTotals().payable; }catch(e){ return null; } };
  const params=()=>(typeof currentParams!=='undefined' && currentParams) || {};
  const trace=()=>window.PlanTrace && PlanTrace._state;
  const fail=reason=>{ const e=new Error(reason); e.step=true; throw e; };
  const where=()=>({ home:(window.SC_PROJECT||{}).key || null, rosterId:(window.SC_PROJECT||{}).rosterId || null, plan:(window.SC_PLAN||{}).id || null,
    planStatus:(window.PLAN_STATE||{}).status || null, rooms:rooms(), units:units(), option:window.SCOptions && SCOptions.active() ? SCOptions.active().id : null,
    locked:!!(window.SCLock && SCLock.locked()), payable:units() ? payable() : null });

  const STEPS={
    async open({ id }){
      if(!id) fail('open: which ID?');
      const r=await SCHomes.openById(String(id)); if(r && r.ok===false) fail(String(r.reason||'nothing has that ID').replace(/<[^>]+>/g, ''));
      const T=trace(), tracing=!!document.getElementById('ptModal');
      return Object.assign(where(), { customer:(currentCustomer||{}).name || null, tracing, match:tracing && T && T.match ? T.match.id : null,
        needs:tracing || !rooms() ? 'trace' : !units() ? 'reveal' : null });
    },
    async trace(){
      const T=trace(), modal=document.getElementById('ptModal');
      if(!modal){ if(rooms()) return Object.assign(where(), { already:true }); fail('No plan is being traced: open the home by its ID first (it needs a floor plan on its Homebook home).'); }
      await until(()=>T.match || (T.det && T.det.ok && T.showN==null), 20000);
      if(!T.match) fail('The shared plan is not a confirmed plan: trace it by hand (scale, rooms, Replace the plan with this trace).');
      const btn=modal.querySelector('[data-a=usematch]'); if(!btn) fail('The confirmed plan is not on offer.');
      btn.click();
      if(!await until(()=>rooms() && window.SC_PLAN && SC_PLAN.id===T.match.id, 15000)) fail('The confirmed plan did not go on the canvas.');
      await sleep(600);
      return where();
    },
    async confirmPlan(){
      if(!rooms()) fail('No plan on the canvas.');
      if((window.PLAN_STATE||{}).status==='final') return Object.assign(where(), { already:true });
      PlanStage.finalize();
      if((window.PLAN_STATE||{}).status!=='final') fail('The plan has errors to fix first: '+PlanStage.checks().filter(c=>c.lvl==='err').map(c=>String(c.text).replace(/<[^>]+>/g, '')).join(' '));
      return where();
    },
    async reveal(){
      if(!rooms()) fail('No plan to design: open and trace the home first.');
      if(window.SCLock && SCLock.locked()) fail('The quotation is locked: unlock it to design again.');
      designReveal((currentCustomer||{}).__key);
      await until(()=>typeof _rvBusy==='undefined' || !_rvBusy, 90000, 400);
      if(typeof _rvBusy!=='undefined' && _rvBusy && typeof stopReveal==='function') stopReveal();
      await sleep(1200);
      const P=params(), k=window.SCStyles && SCStyles.current('kitchen');
      return Object.assign(where(), { kitchen:k ? k.id : null, styles:P.styles || null, notes:(window.SpaceRules && SpaceRules.notes()) || [] });
    },
    async options({ list }){
      if(!units()) fail('Design the home first: an option starts as a copy of a design.');
      if(!Array.isArray(list) || !list.length) fail('options: a list of { name, kitchen, wardrobe, tv }');
      if(!SCOptions.list().length) SCOptions.sync();                                       // a design not saved yet is Option A
      const base=SCOptions.active(), own=Object.assign({}, ((params().styles||{}).wardrobe)||{}); delete own['*'];   // rooms the brief styles on their own
      const out=[];
      for(const o of list){
        if(SCOptions.active() && SCOptions.active().id!==base.id){ SCOptions.switchTo(base.id); await sleep(500); }
        const before=SCOptions.list().length;
        SCOptions.create({ name:o.name, style:o.kitchen, wstyle:o.wardrobe, tstyle:o.tv });
        if(SCOptions.list().length===before) fail(`${o.name || 'An option'} wasn't made (up to ${SCOptions.list().length} options, or the design is locked).`);
        Object.keys(own).forEach(label=>{ const r=layer.find('.room').find(x=>(x.getAttr('roomLabel')||'')===label);
          if(r) SCStyles.apply(own[label], { quiet:true, room:r, strict:true }); });
        await sleep(500);
        const a=SCOptions.active(); out.push({ id:a.id, name:a.name, payable:payable() });
      }
      return Object.assign(where(), { options:out });
    },
    async pick({ option }){
      const want=String(option||'').trim().toLowerCase(), o=SCOptions.list().find(x=>x.id.toLowerCase()===want || String(x.name||'').toLowerCase()===want || String(x.name||'').toLowerCase().startsWith('option '+want));
      if(!o) fail(`No option ${option}: ${SCOptions.list().map(x=>x.id).join(', ')}.`);
      if(SCOptions.active().id!==o.id){ SCOptions.switchTo(o.id); await sleep(800); }
      if(SCOptions.active().id!==o.id) fail('The quotation is locked: unlock it to change options.');
      return Object.assign(where(), { name:o.name });
    },
    async lock(){
      if(SCLock.locked()) return Object.assign(where(), { version:SCLock.current().version, already:true });
      await SCLock.lock();
      if(!SCLock.locked()) fail('Not locked: the plan must be final and every unit one the factory makes (see the message on screen).');
      return Object.assign(where(), { version:SCLock.current().version });
    },
    async send({ option }={}){
      if(option) await STEPS.pick({ option });
      const r=SCLock.locked() ? await SCLock.send() : await SCLock.sendDesign();
      if(!r || !r.ok) fail((r && r.reason) || 'Homebook did not take it (see the BOM screen).');
      return Object.assign(where(), r);
    },
  };

  /* ---------------- taking steps from the queue ---------------- */
  let busy=false;
  async function poll(){
    if(busy) return;
    let cmd=null; try{ const r=await fetch(API+'/next', { cache:'no-store' }); if(r.ok) cmd=(await r.json()).cmd; }catch(e){ return; }
    if(!cmd) return;
    busy=true; let out;
    try{
      const run=STEPS[cmd.step]; if(!run) fail(`No step "${cmd.step}" in SpaceCraft: ${Object.keys(STEPS).join(', ')}.`);
      toast(`Journey: ${esc(cmd.step)}${cmd.args && cmd.args.id ? ' '+esc(cmd.args.id) : ''}…`, 2500);
      out={ id:cmd.id, ok:true, result:await run(cmd.args||{}) };
    }catch(e){ out={ id:cmd.id, ok:false, error:String(e && e.message || e) }; if(!e.step) console.warn('[journey]', cmd.step, e); toast(`Journey: ${esc(cmd.step)} didn't run: ${esc(out.error)}`, 7000); }
    finally{ busy=false; }
    try{ await fetch(API+'/done', { method:'POST', headers:{ 'Content-Type':'application/json' }, body:JSON.stringify(out) }); }catch(e){}
  }
  if(!window.SC_DEPLOY) setInterval(poll, 1000);   // the journey player runs on PD's Mac only, never in the deployed build
  window.SCJourney=Object.assign({ steps:STEPS, poll }, STEPS);
})();
