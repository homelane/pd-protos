/* ===================== SpaceCraft Canvas — the front door: a conversation that gets you started =====================
   PD, 21 Oct 2026: "why is the structure not starting with the system guiding me, basically like a chat-based interface,
   to get started?" ... "the chat has to be intelligent. It has to point people to almost rule-based stuff and only apply
   AI where really necessary."
   - In place of the Open a home box (js/homes.js openHub('start')), and closeable like any panel. Since 11 Dec 2026 it
     no longer opens at load (PD: "Either you start with a plan ... or you start blank. That's it"): the canvas shows those
     two (js/homes.js paintEmpty), and this is behind its Open a saved home link and the customer button.
   - SpaceCraft greets the designer and offers the ways in: a customer's home, a new floor plan, a test plan, practice
     with a tour, the home they were on. Typed words go to the rules first: an ID opens that home (a new ID starts one),
     "practise", "new plan", a plan's name or a BHK, a new home's BHK, budget and society. Only words the rules can't
     place go to Claude (js/claude_client.js), for one of the same actions; without Claude it says what it can do.
   - A floor plan needs no project (PD, 11 Dec 2026: "It could either be that it has a project or it doesn't have a project.
     It's okay"): Open a floor plan comes first and opens the file picker at once, or draws on an empty canvas.
   - A new floor plan: a customer's ID if typed first, else none needed; then the plan reader (js/plantrace.js);
     a drawing dropped on the door is held and read once the home is open. With no customer ID (PD, 26 Oct 2026: "If I am
     adding a new floor plan, shouldn't it create a new customer ID, even a temporary one"), a new one is made here, NEW-
     and a code from the time, as a clean start makes one (js/homes.js): a plan dropped with no ID opens under it at once,
     and "no ID" or "a new customer" said at any point uses it. Typing their ID first still opens their home.
   - Beside it, the test plans the admins verified (js/test_plans.js), each with its drawing and the designs made ahead for
     it (data/ahead/index.json, js/ahead.js): one click opens it designed. Admins see the ones still to check too.
   - A test project (PD, 11 Dec 2026: "a clean testing canvas where even without a customer ID I should be able to start,
     test and save a project"): no customer, its own ID made here (TEST-, the date and time), on a test plan or a plan of
     its own, opened empty for Design reveal on whichever catalogue is picked (V3 to test V3); it saves as any home does
     and opens again by its ID, is never sent, and never teaches the plan library (js/homes.js isTest).
   Not in the headless engine. */
(function(){
  if(window.SC_HEADLESS) return;
  const esc=s=>String(s==null?'':s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const lakh=n=>n ? '₹'+(Math.round(n/1e4)/10).toString().replace(/\.0$/,'')+'L' : '';
  const H=()=>window.SCHomes;
  const me=()=>(window.SC_DEPLOY && SC_DEPLOY.me) || null;
  const first=()=>{ const n=(me()||{}).name || ''; return /this machine/i.test(n) ? '' : n.split(/\s+/)[0]; };
  const hello=()=>{ const h=new Date().getHours(); return h<12 ? 'Good morning' : h<17 ? 'Good afternoon' : 'Good evening'; };
  const admin=()=>!!(window.SCTestPlans && SCTestPlans.admin());

  const CSS=`
  #scHub.fd-on{position:fixed;inset:0;z-index:100004;background:rgba(20,22,26,.55);display:flex;align-items:center;justify-content:center;overflow:auto;padding:24px 16px}
  .fd{background:#fff;border-radius:20px;width:min(1080px,96vw);height:min(720px,calc(100vh - 48px));display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1.12fr);grid-template-rows:minmax(0,1fr);overflow:hidden;box-shadow:0 30px 80px -30px rgba(10,20,50,.6);font:13px var(--font)}
  .fd-l{display:flex;flex-direction:column;min-height:0;border-right:1px solid var(--line-soft);background:var(--warm)}
  .fd-top{display:flex;align-items:center;gap:8px;padding:14px 16px 4px}
  .fd-top b{font:900 15px var(--font);color:var(--royal);flex:1}
  .fd-x{border:1px solid var(--line);background:#fff;border-radius:100px;padding:5px 12px;font:700 12px var(--font);cursor:pointer;color:var(--grey)}
  .fd-log{flex:1;overflow:auto;padding:10px 16px 4px;display:flex;flex-direction:column;gap:10px}
  .fd-sc{align-self:flex-start;max-width:92%;font:400 15px/1.5 var(--disp);color:var(--ink)}
  .fd-sc small{display:block;font:600 12px var(--font);color:var(--grey);margin-top:3px}
  .fd-me{align-self:flex-end;max-width:85%;background:var(--royaltint);color:var(--royal);border-radius:14px 14px 4px 14px;padding:7px 12px;font:700 12.5px var(--font)}
  .fd-chips{display:flex;flex-wrap:wrap;gap:7px}
  .fd-chip{border:1px solid #cfd8e8;background:#fff;border-radius:100px;padding:7px 12px;font:700 12.5px var(--font);color:var(--ink);cursor:pointer}
  .fd-chip:hover{border-color:var(--royal);color:var(--royal)}
  .fd-chip.pri{background:var(--royal);border-color:var(--royal);color:#fff}
  .fd-in{display:flex;gap:8px;padding:12px 16px 16px;border-top:1px solid var(--line-soft)}
  .fd-in input{flex:1;font:14px var(--font);border:1px solid #cfd8e8;border-radius:12px;padding:10px 12px;outline:none;background:#fff}
  .fd-in input:focus{border-color:var(--royal)}
  .fd-in button{border:none;background:var(--royal);color:#fff;border-radius:12px;padding:0 16px;font:800 13px var(--font);cursor:pointer}
  .fd-in .att{background:#fff;color:var(--royal);border:1px solid #cfd8e8}
  .fd-drop{outline:2px dashed var(--royal);outline-offset:-10px}
  .fd-r{overflow:auto;min-height:0;padding:16px 18px 18px;display:flex;flex-direction:column;gap:14px}
  .fd-h{font:800 12px var(--font);color:var(--grey);letter-spacing:.02em;display:flex;justify-content:space-between;align-items:baseline;gap:8px}
  .fd-h span{font-weight:600}
  .fd-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(210px,1fr));gap:10px}
  .fd-card{border:1px solid var(--line);border-radius:14px;padding:8px;cursor:pointer;background:#fff;text-align:left;font:inherit;display:flex;flex-direction:column;gap:4px}
  .fd-card:hover{border-color:var(--royal);box-shadow:var(--sh-md)}
  .fd-img{height:96px;border-radius:9px;background:var(--bg) center/contain no-repeat;border:1px solid var(--line-soft);display:flex;align-items:center;justify-content:center;overflow:hidden}
  .fd-img svg{width:92%;height:88%}
  .fd-card b{font:800 13.5px var(--font);color:var(--ink);padding:2px 2px 0}
  .fd-card .m{font-size:11.5px;color:var(--grey);padding:0 2px}
  .fd-tag{align-self:flex-start;font:800 10.5px var(--font);border-radius:100px;padding:2px 8px;margin:0 2px 2px}
  .fd-tag.ok{background:#e8f5ec;color:#256c3a} .fd-tag.wa{background:#fff4e6;color:#9a5a12}
  .fd-row{display:flex;justify-content:space-between;gap:10px;align-items:center;border:1px solid var(--line);border-radius:12px;padding:9px 12px;cursor:pointer;background:#fff;font:inherit;text-align:left;width:100%}
  .fd-row:hover{border-color:var(--royal)} .fd-row b{font:800 13px var(--font);color:var(--ink)} .fd-row span{font-size:11.5px;color:var(--grey);text-align:right}
  .fd-foot{display:flex;justify-content:space-between;gap:10px;font-size:11.5px;color:var(--grey);margin-top:auto}
  .fd-foot button{border:none;background:none;padding:0;font:800 12px var(--font);color:var(--royal);cursor:pointer;text-decoration:underline}
  @media (max-width:820px){ .fd{grid-template-columns:1fr;grid-template-rows:auto minmax(0,1fr);height:calc(100vh - 32px)} .fd-l{max-height:55vh;border-right:none;border-bottom:1px solid var(--line-soft)} }`;

  /* ---------------- what is on offer ---------------- */
  let ahead=null;
  const aheadIndex=async()=>{ if(ahead) return ahead; try{ const r=await fetch('data/ahead/index.json', { cache:'no-cache' }); ahead=r.ok ? await r.json() : {}; }catch(e){ ahead={}; } return ahead; };
  // the test plans: verified first; admins see the ones still to check after them
  async function plans(){
    const T=window.SCTestPlans; if(T) await T.load();
    const rows=(T && T.list()) || [], ver=T ? T.offered() : (window.TEST_PLANS||[]).filter(p=>p.status==='checked');
    const out=ver.map(p=>Object.assign({ tag:p.status==='verified' ? 'Verified' : '' }, p));
    if(admin()) rows.filter(r=>r.status==='check' && !out.some(p=>p.id===r.plan.id)).forEach(r=>out.push({ id:r.plan.id, kind:r.plan.kind, name:r.name, image:r.image, briefs:r.briefs, tag:'To check', tp:r.id, checks:r.checks }));
    const row=p=>rows.find(r=>r.plan.id===p.id) || {};
    return out.map(p=>Object.assign(p, { checks:p.checks || row(p).checks || null }));
  }
  // a plan with no drawing kept: its rooms, as the template draws them ([label, type, x, y, w, h] in feet)
  const TINT={ kitchen:'#fde7d3', bed:'#e3ecf9', living:'#eef3e6', toilet:'#e8f1f6', stoilet:'#e8f1f6', balcony:'#f3f3f0' };
  function sketch(id){
    const t=(typeof HOME_TEMPLATES!=='undefined' ? HOME_TEMPLATES : []).find(x=>x.id===id), R=(t && Array.isArray(t.rooms)) ? t.rooms : [];
    if(!R.length) return '';
    const x0=Math.min(...R.map(r=>r[2])), y0=Math.min(...R.map(r=>r[3])), x1=Math.max(...R.map(r=>r[2]+r[4])), y1=Math.max(...R.map(r=>r[3]+r[5]));
    return `<svg viewBox="${x0-1} ${y0-1} ${x1-x0+2} ${y1-y0+2}" aria-hidden="true">${R.map(r=>`<rect x="${r[2]}" y="${r[3]}" width="${r[4]}" height="${r[5]}" fill="${TINT[r[1]]||'#fff'}" stroke="#284180" stroke-width="0.25"/>`).join('')}</svg>`;
  }
  const tmpOf=planId=>(window.TEMP_HOMES||[]).find(t=>t.plan && t.plan.id===planId) || null;
  const bhkOf=p=>{ const t=tmpOf(p.id), tpl=(typeof HOME_TEMPLATES!=='undefined' ? HOME_TEMPLATES : []).find(x=>x.id===p.id);
    return (t && t.bhk) || (tpl && tpl.bhk) || ((p.checks||{}).bedrooms ? p.checks.bedrooms+' BHK' : ''); };
  // a test plan, opened as its temporary home (its own ID, one each, shared): as left, or the first time on its plan
  async function openPlan(p, budget){
    const t=H().tempFor({ id:p.id, kind:p.kind, name:p.name, bhk:bhkOf(p) }), slug=t.id.toLowerCase();
    if(await H().get(slug)){ if((window.TEMP_HOMES||[]).includes(t)) await H().openById(t.id); else await H().openHome(slug); return { ok:true, saved:true }; }
    if((window.TEMP_HOMES||[]).includes(t) && !budget) return H().openById(t.id);
    await H().openTemp(budget ? Object.assign({}, t, { budget:budget/1e5 }) : t); return { ok:true };   // designed to the budget picked
  }
  /* ---------------- a plan, then a budget, and the home is built to it (PD, 24 Oct 2026) ----------------
     PD: "somebody chooses a layout, inputs a budget, and that builds the layout for the home". A test plan picked asks
     the budget for the whole home (a few around its usual one, or typed); the home is then designed to it: the kitchen at
     about 40%, a wardrobe in every bedroom and the TV unit first, then the rest as it allows (js/budget_fit.js). A home
     already designed on the plan is designed again to the budget picked, the design before kept as an option; one with a
     locked quotation (02's showcase) opens as it is. */
  function askBudget(p){
    const t=H().tempFor({ id:p.id, kind:p.kind, name:p.name, bhk:bhkOf(p) }), base=Math.round(((t && t.budget) || 9)*1e5);
    S.want='budget'; S.pending=p;
    const opts=[...new Set([0.75, 1, 1.35, 1.75, 2.25].map(f=>Math.round(base*f/1e5)*1e5))];
    say(`${esc(p.name)}. What is the budget for the whole home? It is designed to it: the kitchen at about 40%, a wardrobe in every bedroom and the TV unit first, then the rest as the budget allows.<small>Pick one or type it (12L, 1.2Cr).</small>`,
      opts.map(b=>['bg:'+b, lakh(b)+(b===base ? ', its usual' : '')]));
    focus();
  }
  async function openPlanAt(p, b){
    S.want=null; S.pending=null;
    say(`Opening ${esc(p.name)}, designed to ${lakh(b)}.`);
    return go(async()=>{ const r=await openPlan(p, b); if(!r || !r.saved) return;
      // designed before: designed again to this budget, unless it already was (the design before kept as an option)
      const was=(window.SCBudgetFit && SCBudgetFit.budget()) || 0;
      if(window.SCLock && SCLock.locked && SCLock.locked()) return H().toast(`${esc(p.name)} opens as it was designed: its quotation is locked.`, 7000);
      if(Math.abs(was-b)>=50000 && window.SCBudgetFit && SCBudgetFit.designTo) setTimeout(()=>SCBudgetFit.designTo(b), 300); });
  }

  /* ---------------- the conversation ---------------- */
  const S={ log:[], want:null, file:null, details:null, busy:false, newId:null };
  // a new customer's ID, made once for this conversation until a home opens under it
  const newId=()=>S.newId || (S.newId='NEW-'+Date.now().toString(36).toUpperCase());
  // "I don't have the customer ID", "it's a new customer", "no id", "without an ID"
  const noId=low=>/\bnew (customer|client|lead)\b/.test(low) || (/\b(no|not|none|don'?t|dont|doesn'?t|haven'?t|hasn'?t|without)\b/.test(low) && /\b(id|ids|customer ?id|number)\b/.test(low));
  const startNew=()=>[['new', `New customer: ${newId()}`]];
  // a test project's ID: TEST-, the date and the time to the second (one a second is enough by hand)
  const testId=()=>{ const d=new Date(), p=n=>String(n).padStart(2,'0'); return `TEST-${p(d.getDate())}${['JAN','FEB','MAR','APR','MAY','JUN','JUL','AUG','SEP','OCT','NOV','DEC'][d.getMonth()]}-${p(d.getHours())}${p(d.getMinutes())}${p(d.getSeconds())}`; };
  async function testProjects(){ try{ return (await H().list()).filter(h=>/^TEST-/i.test(String(h.tempId||''))).sort((a, b)=>String(b.savedAt||'').localeCompare(String(a.savedAt||''))); }catch(e){ return []; } }
  const say=(html, chips)=>{ S.log.push({ who:'sc', html, chips:chips||null }); paint(); };
  const mine=text=>{ S.log.push({ who:'me', html:esc(text) }); paint(); };
  function greet(){
    S.log=[]; S.want=null; S.file=null; S.details=null; S.newId=null;
    const last=recent()[0];
    say(`${hello()}${first() ? ', '+esc(first()) : ''}. What are we designing today?<small>Type a customer's ID, describe the home, or drop its floor plan here.</small>`,
      [['plan', 'Open a floor plan, no project needed'], ['home', 'A customer\'s home'], ['test', 'Start on a test plan'], ['testproj', 'Test project, no customer'], ['practice', 'Practise with a tour']].concat(last ? [['last', `Continue: ${last.name}`]] : []));
  }
  async function act(a, label){
    if(label) mine(label);
    if(a==='home'){ S.want='id'; say('Type their customer ID. A new ID starts a new home.'); focus(); return; }
    // a floor plan needs no project (PD, 11 Dec 2026: "It could either be that it has a project or it doesn't have a
    // project. It's okay"): it opens at once, its home made for it (an ID that says so, saved as you work); a customer's
    // ID can come later from Start
    if(a==='plan'){ S.want='plan';
      if(S.file) return openId(newId());                                                         // a plan and no ID: opens at once
      const pick=document.getElementById('fdPick'); if(pick){ pick.click(); }
      say(`Pick the plan file (a builder's brochure page, a PDF or a photo of the drawing), or drop it here. It opens at once, no project needed; Claude reads the rooms and you check them.`, [['draw', 'Draw it on an empty canvas'], ['home', 'It is a customer\'s home: type their ID']]); focus(); return; }
    if(a==='draw'){ S.want=null; const id=newId(); const r=await H().openById(id); if(r && r.ok){ S.newId=null; if(typeof setTool==='function') setTool('room'); setTimeout(()=>{ const e=document.getElementById('scEmpty'); if(e) e.remove(); }, 50); } return; }
    if(a==='new') return openId(newId());
    if(a==='testproj'){ const P=await plans(), mine=await testProjects();
      say(`A test project: no customer, its own ID, saved as you work. It opens empty on the catalogue picked in the top bar${window.SC_CATALOGUE_PICK==='v3' ? ' (V3 now)' : ''}; press Design reveal to design it. Pick its plan:`,
        P.map(p=>['tx:'+p.id, p.name]).concat([['txplan', 'A plan of its own']]));
      if(mine.length) say('Or open one of your test projects:', mine.slice(0, 6).map(h=>['id:'+h.tempId, `${h.tempId}${h.homeName && h.homeName!==h.tempId ? ', '+h.homeName : ''}`]));
      return; }
    if(a==='txplan'){ S.want='plan'; S.newId=testId(); if(S.file) return openId(S.newId);
      say(`Drop the plan here (a brochure page, a PDF or a photo of the drawing), or draw it. It opens as test project <b>${esc(S.newId)}</b>, no customer.`, [['id:'+S.newId, 'Draw it on an empty canvas']]); focus(); return; }
    if(a.startsWith('tx:')){ const p=(await plans()).find(x=>x.id===a.slice(3)); if(!p) return;
      const t=H().tempFor({ id:p.id, kind:p.kind, name:p.name, bhk:bhkOf(p) }), id=testId();
      say(`Opening test project ${esc(id)} on ${esc(p.name)}.`);
      return go(()=>H().openTemp(Object.assign({}, t, { id, name:`${p.name}, test ${id.slice(5)}`, blank:true, plan:Object.assign({}, t.plan, { name:p.name }) }))); }
    if(a==='test'){ const P=await plans(); say(P.length ? 'These plans are checked against their drawings, and each opens designed. Pick one on the right, or here:' : 'No test plans yet: an admin adds them (Homes, Test plans).', P.slice(0,5).map(p=>['tp:'+p.id, p.name])); return; }
    if(a==='practice'){ say('A fresh practice home: pick a plan and a family, watch the design, then try five things. Ones you saved are there too.'); return go(()=>H().openById('practice')); }
    if(a==='last'){ const l=recent()[0]; if(l){ say(`Opening ${esc(l.name)}.`); return go(()=>H().openHome(l.id)); } }
    if(a.startsWith('tp:')){ const p=(await plans()).find(x=>x.id===a.slice(3)); if(p) return askBudget(p); }
    if(a.startsWith('bg:') && S.pending) return openPlanAt(S.pending, +a.slice(3));
    if(a.startsWith('id:')) return openId(a.slice(3));
  }
  // open a home by its ID; a new floor plan then goes to the plan reader
  async function openId(id){
    const planNext=S.want==='plan' || !!S.file, file=S.file, d=S.details; S.want=null;
    say(`Opening ${esc(id)}…`);
    const r=await H().openById(id);
    if(r && r.ok && id===S.newId) S.newId=null;                                                  // used: the next new home gets its own
    if(!r || !r.ok){ say(`${(r && r.reason) || 'That ID did not open.'} Try another ID, or pick one of the ways in.`, [['home','A customer\'s home'],['test','Start on a test plan']]); S.want=planNext ? 'plan' : 'id'; S.file=file; return; }
    if(d && d.budget && H().setBudget) H().setBudget(d.budget);
    if(planNext){
      if(file && window.PlanTrace && PlanTrace.openWith) PlanTrace.openWith(file);
      else { const t=document.getElementById('planTool'); if(t) t.click(); }
    }
  }
  async function go(fn){ try{ await fn(); }catch(e){ console.warn('[front door]', e); say('That did not open. Try again, or pick another way in.'); } }

  // the rules first: an ID, the ways in by name, a test plan by its name or BHK, a new home's BHK, budget and society
  const looksId=t=>/^(tmp|ben|new)-/i.test(t) || (!/\s/.test(t) && t.length>=4 && /\d/.test(t));
  async function route(text){
    const t=String(text||'').trim(); if(!t) return;
    mine(t); const low=t.toLowerCase();
    if(S.want==='budget' && S.pending){ const n=parseBudget(low) || (/^\s*₹?\s*\d+(\.\d+)?\s*$/.test(low) ? (b=>b<1000 ? Math.round(b*1e5) : Math.round(b))(parseFloat(low.replace(/[^\d.]/g,''))) : null);
      if(n) return openPlanAt(S.pending, n); }
    if(looksId(t)) return openId(t);
    if((S.want==='id' || S.want==='plan' || S.details) && noId(low)) return openId(newId());      // no ID yet: the new one made here
    if(S.want==='id' || S.want==='plan'){ if(!/\s/.test(t)) return openId(t); }
    S.details=null; if(S.want==='id') S.want=null;                                             // something else asked: the half-made new home goes
    if(/\b(practi[cs]e|tour|learn|training|how (do|does) (i|this))\b/.test(low)) return act('practice');
    if(/\b(continue|resume|last|where i left)\b/.test(low) && recent()[0]) return act('last');
    if(/\b(upload|floor ?plan|new plan|trace|drawing|brochure)\b/.test(low)) return act('plan');
    const P=await plans();
    const words=low.replace(/[^a-z0-9 ]+/g,' ').split(/\s+/).filter(w=>w.length>2 && !/^(the|and|plan|home|bhk|open|start|test|with|for)$/.test(w));
    const byName=P.filter(p=>words.some(w=>String(p.name).toLowerCase().includes(w) || String(p.id).includes(w)));
    const bhk=(low.match(/(\d)\s*-?\s*bhk/)||[])[1], budget=parseBudget(low), society=(t.match(/\b(?:at|in)\s+([A-Z][\w&'.-]*(?:\s+(?:(?:of|the|on|de|la)\s+)*[A-Z][\w&'.-]*){0,5})/)||[])[1];
    if(byName.length===1 && !budget) return act('tp:'+byName[0].id);
    if(byName.length===1 && budget) return openPlanAt(byName[0], budget);                   // a test plan and its budget, said at once
    if(/\b(test|sample|demo|try|example)\b/.test(low) && !budget) return act('test');
    if(bhk && !budget && !society){ const m=P.filter(p=>String(bhkOf(p)).startsWith(bhk)); if(m.length) return say(`Test plans with ${bhk} BHK, each opens designed:`, m.map(p=>['tp:'+p.id, p.name]).concat([['home','A customer\'s home instead']])); }
    if(bhk || budget || society){
      S.details={ bhk, budget, society }; S.want='id';
      return say(`A new home${bhk ? ': '+bhk+' BHK' : ''}${budget ? ', '+lakh(budget) : ''}${society ? ', at '+esc(society) : ''}. Type the customer's ID, or start it as a new customer; its plan comes next.`, startNew());
    }
    if(byName.length>1) return say('Which one?', byName.map(p=>['tp:'+p.id, p.name]));
    return ask(t);
  }
  function parseBudget(low){
    const cr=low.match(/(\d+(?:\.\d+)?)\s*(cr|crore)s?\b/); if(cr) return Math.round(parseFloat(cr[1])*1e7);
    const l=low.match(/(?:₹|rs\.?\s*)?(\d+(?:\.\d+)?)\s*(l|lakh|lakhs|lac|lacs)\b/); return l ? Math.round(parseFloat(l[1])*1e5) : null;
  }
  // only what the rules can't place goes to Claude, for one of the same actions
  const SCHEMA={ type:'object', additionalProperties:false, required:['action','reply'], properties:{
    action:{ type:'string', enum:['open_id','new_home','new_plan','test_plan','practice','continue','unclear'] },
    id:{ type:'string' }, bhk:{ type:'integer' }, budget_lakh:{ type:'number' }, society:{ type:'string' }, plan:{ type:'string' },
    reply:{ type:'string', description:'One short plain sentence to the designer, no exclamation marks' } } };
  async function ask(t){
    const C=window.SCClaude;
    if(!C || !C.hasKey()){ return say('I didn\'t follow that. Type a customer\'s ID, a plan\'s name, or pick a way in:', [['home','A customer\'s home'],['plan','A new floor plan'],['test','Start on a test plan'],['practice','Practise with a tour']]); }
    S.busy=true; say('Reading that…');
    try{
      const P=await plans();
      const res=await C.json({ effort:'low', maxTokens:400, schema:SCHEMA,
        system:`You are SpaceCraft's front door: a designer at HomeLane (home interiors, India) is starting a session. Every session is a customer's home, opened by its customer ID. Map what they typed to one action. open_id: they gave an ID. new_home: a new customer's home (BHK, budget in lakh, society if said). new_plan: they want to upload or trace a floor plan. test_plan: one of these test plans (plan = its id): ${P.map(p=>`${p.id} (${p.name})`).join('; ')}. practice: they want to learn or practise. continue: the home they were on. unclear: anything else. Reply in one short plain sentence.`,
        messages:[{ role:'user', content:t }] });
      const r=(res && res.data) || res || {};                                                    // js/claude_client.js json(): { data, content, usage }
      S.log.pop();
      if(r.action==='open_id' && r.id) return say(esc(r.reply), [['id:'+r.id, `Open ${r.id}`]]);
      if(r.action==='new_home'){ S.details={ bhk:r.bhk||null, budget:r.budget_lakh ? Math.round(r.budget_lakh*1e5) : null, society:r.society||null }; S.want=S.want==='plan' ? 'plan' : 'id';
        return say(`${esc(r.reply)} Type the customer's ID, or start it as a new customer.`, startNew()); }
      if(r.action==='new_plan') return act('plan');
      if(r.action==='test_plan' && r.plan && P.some(p=>p.id===r.plan)) return say(esc(r.reply), [['tp:'+r.plan, 'Open it']]);
      if(r.action==='practice') return act('practice');
      if(r.action==='continue' && recent()[0]) return act('last');
      return say(`${esc(r.reply || 'I didn\'t follow that.')}`, [['home','A customer\'s home'],['plan','A new floor plan'],['test','Start on a test plan']]);
    }catch(e){ S.log.pop(); return say('Claude did not answer. Type a customer\'s ID, or pick a way in:', [['home','A customer\'s home'],['test','Start on a test plan']]); }
    finally{ S.busy=false; }
  }

  /* ---------------- the page ---------------- */
  let homes=[], root=null;
  const recent=()=>homes.filter(h=>h && h.id && !/^(practice|check)-/.test(h.id)).slice(0, 3);
  function focus(){ setTimeout(()=>{ const i=document.getElementById('fdIn'); if(i) i.focus(); }, 30); }
  function paint(){
    const L=document.getElementById('fdLog'); if(!L) return;
    L.innerHTML=S.log.map(m=>m.who==='me' ? `<div class="fd-me">${m.html}</div>` : `<div class="fd-sc">${m.html}</div>${m.chips ? `<div class="fd-chips">${m.chips.map(([a,l],i)=>`<button class="fd-chip${i===0 && /^(home|tp:)/.test(a) ? '' : ''}" data-a="${esc(a)}">${esc(l)}</button>`).join('')}</div>` : ''}`).join('');
    L.querySelectorAll('[data-a]').forEach(b=>b.onclick=()=>act(b.dataset.a, b.textContent));
    L.scrollTop=L.scrollHeight;
  }
  async function render(m, api){
    root=m; m.classList.add('fd-on');
    if(!document.getElementById('fdCss')){ const st=document.createElement('style'); st.id='fdCss'; st.textContent=CSS; document.head.appendChild(st); }
    m.innerHTML=`<div class="fd" role="dialog" aria-label="Start">
      <div class="fd-l" id="fdL"><div class="fd-top"><b>SpaceCraft</b><button class="fd-x" data-x>Close</button></div>
        <div class="fd-log" id="fdLog"></div>
        <div class="fd-in"><input id="fdIn" placeholder="A customer ID, a plan, or what you need" autocomplete="off" spellcheck="false"><button class="att" id="fdFile" title="A floor plan: a brochure page, a PDF or a photo">Plan</button><button id="fdGo">Go</button>
          <input type="file" id="fdPick" accept="image/*,application/pdf" style="display:none"></div></div>
      <div class="fd-r" id="fdR"><div class="fd-h">Test plans<span>Checked against their drawings; each opens designed</span></div><div class="fd-grid" id="fdPlans"><div class="m">Loading…</div></div>
        <div id="stAttn"></div><div id="fdRecent"></div><div id="fdMore"></div>
        <div class="fd-foot"><span>${api.hbOff ? 'Homes done here are shared: anyone signed in opens one by its customer ID.' : 'A Homebook customer\'s ID opens their home.'}</span><button data-homes>Browse homes done</button></div></div></div>`;
    m.querySelector('[data-x]').onclick=api.close;
    m.querySelector('[data-homes]').onclick=()=>api.open('search');
    const input=document.getElementById('fdIn');
    input.onkeydown=e=>{ e.stopPropagation(); if(e.key==='Enter' && !S.busy){ const v=input.value; input.value=''; route(v); } };
    document.getElementById('fdGo').onclick=()=>{ const v=input.value; input.value=''; route(v); };
    const pick=document.getElementById('fdPick'), take=f=>{ if(!f) return; S.file=f; mine(`A floor plan: ${f.name}`); act('plan'); };
    document.getElementById('fdFile').onclick=()=>pick.click();
    pick.onchange=()=>take(pick.files[0]);
    const L=document.getElementById('fdL');
    L.ondragover=e=>{ e.preventDefault(); L.classList.add('fd-drop'); }; L.ondragleave=()=>L.classList.remove('fd-drop');
    L.ondrop=e=>{ e.preventDefault(); L.classList.remove('fd-drop'); take((e.dataTransfer.files||[])[0]); };
    homes=(await H().list().catch(()=>[])) || [];
    greet(); focus();
    if(api.attention) api.attention(id=>{ mine(id); openId(id); });
    // the right: the test plans with their designs made ahead, the homes you were on, the test homes (Homebook on)
    const [P, A]=await Promise.all([plans(), aheadIndex()]);
    const box=document.getElementById('fdPlans'); if(!box) return;
    const img=f=>f ? `background-image:url('test-plans/${String(f).split('/').map(x=>encodeURIComponent(x).replace(/%2C/gi, ',')).join('/')}')` : '';
    box.innerHTML=P.length ? P.map(p=>{ const D=((A||{}).designs||{})[p.id]||[], pay=D.map(d=>d.payable).filter(Boolean), c=p.checks||{};
      return `<button class="fd-card" data-tp="${esc(p.id)}"><div class="fd-img" style="${img(p.image)}">${p.image ? '' : sketch(p.id)}</div>${p.tag ? `<span class="fd-tag ${p.tag==='Verified' ? 'ok' : 'wa'}">${esc(p.tag)}</span>` : ''}<b>${esc(p.name)}</b>
        <span class="m">${esc([bhkOf(p), c.sqft ? c.sqft.toLocaleString('en-IN')+' sq ft inside' : ''].filter(Boolean).join(' · '))}</span>
        <span class="m">${D.length ? `${D.length} design${D.length>1?'s':''} ready, ${lakh(Math.min(...pay))} to ${lakh(Math.max(...pay))}${((A||{}).made||{}).release!=null ? ` on release ${esc(String(A.made.release))}` : ''}` : 'Designed as it opens'}</span></button>`; }).join('')
      : '<div class="m">No test plans yet. An admin adds them from Homes, Test plans.</div>';
    box.querySelectorAll('[data-tp]').forEach(b=>b.onclick=()=>act('tp:'+b.dataset.tp, P.find(p=>p.id===b.dataset.tp).name));
    const R=recent(), rec=document.getElementById('fdRecent');
    if(rec && R.length){ rec.innerHTML=`<div class="fd-h">Pick up where you left off</div><div style="display:grid;gap:6px;margin-top:8px">${R.map(h=>`<button class="fd-row" data-home="${esc(h.id)}"><b>${esc(h.name||h.id)}</b><span>${esc([h.bhk, h.payable ? lakh(h.payable) : '', String(h.savedAt||'').slice(0,10)].filter(Boolean).join(' · '))}</span></button>`).join('')}</div>`;
      rec.querySelectorAll('[data-home]').forEach(b=>b.onclick=()=>{ mine(b.querySelector('b').textContent); say('Opening it.'); go(()=>H().openHome(b.dataset.home)); }); }
    const more=document.getElementById('fdMore'), T=api.rosterTests ? api.rosterTests() : [];
    if(more && !api.hbOff && T.length){ more.innerHTML=`<div class="fd-h">Homebook test homes</div><div style="display:grid;gap:6px;margin-top:8px">${T.map(t=>`<button class="fd-row" data-id="${esc(t.id)}"><b>${esc(t.id)}</b><span>${esc((t.c && t.c.name) || t.key)}</span></button>`).join('')}</div>`;
      more.querySelectorAll('[data-id]').forEach(b=>b.onclick=()=>{ mine(b.dataset.id); openId(b.dataset.id); }); }
  }
  window.SCFront={ render, route };
})();
