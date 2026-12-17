/* ===================== SpaceCraft Canvas: the plan agent, in the design chat =====================
   PD, 13 Dec 2026: "Can we enable this via a bot or a chat agent kind of flow ... somebody is talking to an agent and, based on
   the interactions, actually moving forward or making changes". Then: start with the internal tier; "an alternate manual button
   somewhere in the flow ... consolidate the buttons and the UX based on the stage and the kind of usage. The default should be
   that the chat is enabled to help take that action automatically ... The chat shouldn't just be text; it should have images,
   actions, and more baked in." And: customer, designer and internal simplicity differ; internal users get the most power.

   While the plan is a draft (or final with nothing designed on it), the design chat is this agent:
     - on its own, when such a home opens, it reads the plan against the sheet and says what it found, with a picture of each
       place and a button to fix it (the plan check, js/planstage.js checks, is the source of truth; nothing here re-decides it);
     - asked in words ("make the utility 7 by 4", "a 4 ft window on the kitchen's left wall", "lock the plan"), common asks are
       done by code at once, anything else goes to Claude, which answers with plan operations; each is shown as a card with a
       picture before and after, done on one press, and undone with Undo (js/unit_tools.js keeps the step);
     - when the plan is locked it offers the first design, and once laid hands over to the design chat.
   The manual way stays: the plan check button, Finalize plan, and every tool on the left. While the plan is a draft the
   design-stage chips (design check, review, compose, TV wall, Design reveal) are hidden: there is nothing to design yet.
   Internal tier (v3, designers and internal users); the sales and customer tiers come later on the same steps. */
(function(){
  if(window.SC_HEADLESS || !window.SCChat || !window.PlanStage) return;
  const esc=s=>String(s==null?'':s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const ftIn=ft=>{ if(!(ft>0)) return '0\''; let w=Math.floor(ft+1e-6), i=Math.round((ft-w)*12); if(i===12){ w++; i=0; } return i ? `${w}'${i}"` : `${w}'`; };
  const rooms=()=>layer.find('.room').filter(r=>!r.getAttr('leftover'));
  const lab=r=>r.getAttr('roomLabel')||'Room';
  const draft=()=>PlanStage.status()==='draft';
  const designed=()=>layer.find('.modular').length+layer.find('.sku').length>0;
  const in3d=()=>{ const b=document.getElementById('v3d'); return !!(b && b.classList.contains('on')); };
  const SIDE={ top:'T', bottom:'B', left:'L', right:'R' }, SIDE_NAME={ T:'top', B:'bottom', L:'left', R:'right' };
  const active=()=>rooms().length>0 && (draft() || !designed());

  /* ---------------- pictures: a crop of the plan around the rooms a message is about ---------------- */
  function pic(rs, cls){
    try{
      if(in3d() || !rs || !rs.length) return '';
      const B=rs.filter(Boolean).map(r=>r.getClientRect()); if(!B.length) return '';
      const x0=Math.min(...B.map(b=>b.x)), y0=Math.min(...B.map(b=>b.y)), x1=Math.max(...B.map(b=>b.x+b.width)), y1=Math.max(...B.map(b=>b.y+b.height));
      const pad=24, w=x1-x0+2*pad, h=y1-y0+2*pad; if(!(w>4 && h>4)) return '';
      const was=selected; layer.batchDraw();
      const url=stage.toDataURL({ x:x0-pad, y:y0-pad, width:w, height:h, pixelRatio:Math.min(3, 300/Math.max(w, h*1.6)) });
      if(was!==selected) selectNode(was);
      return `<img class="pa-pic ${cls||''}" src="${url}" alt="">`;
    }catch(e){ return ''; }
  }
  const findRoom=name=>{ const n=String(name||'').trim().toLowerCase(); if(!n) return null;
    const R=rooms(); return R.find(r=>String(r.getAttr('rid'))===name) || R.find(r=>lab(r).toLowerCase()===n)
      || R.find(r=>lab(r).toLowerCase().replace(/\s+/g,'')===n.replace(/\s+/g,'')) || R.find(r=>lab(r).toLowerCase().includes(n)) || null; };
  const ftOf=v=>{ const s=String(v==null?'':v).trim(); if(!s) return NaN; if(/^\d+(\.\d+)?$/.test(s)) return +s; return typeof parseFt==='function' ? parseFt(s) : NaN; };

  /* ---------------- steps: each a plan change, done by the engine's own functions ---------------- */
  // every step: { text, rooms, run() -> note|undefined }; run throws with a plain reason when it can't
  function stepFor(a){
    const r=a.room ? findRoom(a.room) : null;
    const need=()=>{ if(!r) throw new Error(`there is no room called "${a.room}" on the plan`); return r; };
    switch(a.op){
      case 'fix_all': { const n=PlanStage.fixable ? PlanStage.fixable().length : 0;
        return { text:n ? `Fix the ${n} small thing${n>1?'s':''} the check found (walls lined up, sizes as the sheet)` : 'Nothing small to fix', rooms:[], skip:!n,
          run(){ return `${PlanStage.fixAll()} fixed`; } }; }
      case 'use_sheet_size': return { text:`${a.room}: the size printed on the sheet`, rooms:[need()],
        run(){ if(!r.getAttr('printed')) throw new Error(`${lab(r)} has no size printed on the sheet`); selectNode(r); PlanEdit.usePrinted(); selectNode(null); } };
      case 'set_size': { need(); const w=ftOf(a.width), d=ftOf(a.depth);
        if(isNaN(w) && isNaN(d)) throw new Error('give the size in feet and inches, like 7\'6" by 4\'');
        const [iw, id]=PlanEdit.insideFt ? PlanEdit.insideFt(r) : [r.width()/FT, r.height()/FT];
        return { text:`${lab(r)}: ${ftIn(iw)} x ${ftIn(id)} inside → ${ftIn(isNaN(w)?iw:w)} x ${ftIn(isNaN(d)?id:d)}`, rooms:[r],
          run(){ selectNode(r); if(!isNaN(w)) applyRoomDim('w', ftIn(w)); if(!isNaN(d)) applyRoomDim('h', ftIn(d)); selectNode(null); } }; }
      case 'add_opening': { need(); const side=SIDE[a.wall]; if(!side) throw new Error('say which wall: top, bottom, left or right, as on the plan');
        const kind=['door','window','opening'].includes(a.kind) ? a.kind : 'window';
        const L=(side==='T'||side==='B') ? r.width() : r.height(), w=ftOf(a.width), at=ftOf(a.from);
        const wpx=(w>0 ? w : kind==='window' ? 4 : 3)*FT; if(wpx>L-12) throw new Error(`the ${a.wall} wall of ${lab(r)} is only ${ftIn(L/FT)}`);
        const off=at>=0 ? Math.min(L-wpx/2-6, Math.max(wpx/2+6, at*FT+wpx/2)) : L/2;
        return { text:`${lab(r)}: a ${ftIn(wpx/FT)} ${kind} on the ${a.wall} wall${at>=0 ? `, ${ftIn(at)} from its start` : ', centred'}`, rooms:[r],
          run(){ const og=createOpening(r, side, off, kind); og.setAttrs({ wpx, off }); og.position(openingPos(r, side, off)); buildOpeningVisual(og);
            if(typeof layoutOpenings==='function') layoutOpenings(r); renderWalls(r); if(window.Openings && Openings.relink) Openings.relink(); } }; }
      case 'rename_room': need(); if(!String(a.name||'').trim()) throw new Error('no new name given');
        return { text:`${lab(r)} → ${a.name}`, rooms:[r], run(){ selectNode(r); PlanStage.rename(a.name); selectNode(null); } };
      default: return null;
    }
  }

  /* ---------------- messages: what the agent posts into the chat ---------------- */
  const post=t=>{ SCChat.post(Object.assign({ agent:true, state:'card' }, t)); };
  const say=(turn, reply, cardFn, acts)=>Object.assign(turn, { reply, cardFn, do:acts||{}, state:'card' });

  // the plan read against the sheet: counts, then each thing to fix with its picture and its fix; the manual way named
  function checkCard(turn, lead){
    const cs=PlanStage.checks(), errs=cs.filter(c=>c.lvl==='err'), warns=cs.filter(c=>c.lvl==='warn'), oks=cs.filter(c=>c.lvl==='ok');
    const items=errs.concat(warns).slice(0, 8), fx=cs.filter(c=>c.align||c.use).length;
    const acts={
      fixall:()=>doSteps(turn, [stepFor({ op:'fix_all' })], 'Fixed. Here is the plan check again:'),
      lock:()=>lockPlan(turn), look:()=>{ PlanStage.open(); },
      design:()=>designHome(turn) };
    items.forEach((c, j)=>{ acts['one'+j]=()=>{
      const st=c.align ? { text:c.text, rooms:c.rooms, run(){ PlanEdit.setEdge(c.align.room, c.align.side, c.align.v); } }
        : c.use ? { text:c.text, rooms:c.rooms, run(){ selectNode(c.rooms[0]); PlanEdit.usePrinted(); selectNode(null); } } : null;
      if(st) return doSteps(turn, [st], 'Done:'); };
      acts['show'+j]=()=>{ if(c.rooms && c.rooms[0]){ selectNode(c.rooms[0]); if(typeof zoomToNode==='function') zoomToNode(c.rooms[0]); } }; });
    const reply=lead || (errs.length ? `I read the plan against the sheet. ${errs.length} thing${errs.length>1?'s':''} must be fixed before it can be locked${warns.length?`, and ${warns.length} could be better`:''}.`
      : warns.length ? `I read the plan against the sheet. Nothing blocks it; ${warns.length} thing${warns.length>1?'s':''} could be better.`
      : `I read the plan against the sheet: it all holds (${oks.length} checks). Lock it?`);
    return say(turn, reply, i=>`<div class="card pa">
        ${items.map((c, j)=>`<div class="pa-it ${c.lvl}">${pic(c.rooms)}<div class="pa-t"><span class="pa-l ${c.lvl}">${c.lvl==='err'?'Must fix':'Could be better'}</span>${esc(c.text)}
          <div class="pa-a">${c.align||c.use ? `<button data-do="pa" data-i="${i}" data-k="one${j}">${c.align?'Line them up':'Use the sheet\'s size'}</button>` : ''}${c.rooms&&c.rooms[0] ? `<button class="ghost" data-do="pa" data-i="${i}" data-k="show${j}">Show me</button>` : ''}</div></div></div>`).join('')}
        ${cs.length>items.length+oks.length ? `<div class="pa-more">${cs.length-items.length-oks.length} more in the plan check.</div>` : ''}
        <div class="acts">${fx>1 ? `<button class="ap" data-do="pa" data-i="${i}" data-k="fixall">Fix all ${fx}</button>` : ''}
          ${!errs.length ? `<button class="${fx>1?'ds':'ap'}" data-do="pa" data-i="${i}" data-k="lock">${warns.length?'Lock it as it is':'Lock the plan'}</button>` : ''}
          <button class="ds" data-do="pa" data-i="${i}" data-k="look" title="The same list in the plan check panel, to fix by hand">Plan check</button></div></div>`, acts);
  }

  // steps shown before (picture, list), done on press, then shown after with Undo
  function stepsCard(turn, reply, steps){
    const ok=steps.filter(s=>s && !s.error && !s.skip), bad=steps.filter(s=>s && s.error);
    const acts={ go:()=>doSteps(turn, ok, 'Done.'), no:()=>{ turn.state='card'; turn.dropped=true; } };
    return say(turn, reply, i=>`<div class="card pa">${pic([...new Set(ok.flatMap(s=>s.rooms||[]))])}
        ${ok.map(s=>`<div class="step"><span class="si">›</span><div class="st">${esc(s.text)}</div></div>`).join('')}
        ${bad.map(s=>`<div class="step bad"><span class="si">!</span><div class="st">${esc(s.text||'')}<div class="sn">Can't: ${esc(s.error)}</div></div></div>`).join('')}
        ${turn.dropped ? `<div class="stamp muted">Not done</div>` : ok.length ? `<div class="acts"><button class="ap" data-do="pa" data-i="${i}" data-k="go">Do it</button><button class="ds" data-do="pa" data-i="${i}" data-k="no">Not now</button></div>` : ''}</div>`, acts);
  }
  function doSteps(turn, steps, lead){
    const T=window.SCUnitTools; if(T && T.check) T.check();
    const done=[], failed=[];
    steps.forEach(s=>{ try{ const n=s.run(); done.push(s.text+(n && typeof n==='string' ? ` (${n})` : '')); }catch(e){ failed.push(`${s.text}: ${e.message}`); } });
    if(typeof updateSummary==='function') updateSummary(); layer.batchDraw(); PlanStage.render && PlanStage.render();
    if(T && T.check) T.check();
    const after={ agent:true, reply:done.length ? lead : 'Nothing changed.', state:'card', do:{ undo:()=>{ if(T && T.undo){ T.undo(); after.undone=true; } } } };
    const rs=[...new Set(steps.flatMap(s=>s.rooms||[]))];
    const img=pic(rs.length ? rs : rooms());
    after.cardFn=i=>`<div class="card pa">${img}${done.map(t=>`<div class="step"><span class="si">✓</span><div class="st">${esc(t)}</div></div>`).join('')}
      ${failed.map(t=>`<div class="step bad"><span class="si">!</span><div class="st">${esc(t)}</div></div>`).join('')}
      <div class="stamp${after.undone?' muted':''}">${after.undone ? 'Undone' : `Done${T && T.undo ? `<button data-do="pa" data-i="${i}" data-k="undo">Undo</button>` : ''}`}</div></div>`;
    if(turn) turn.spent=true;
    post(after);
    if(draft() && done.length){ const t={ agent:true }; checkCard(t, nextLead()); post(t); }
  }
  const nextLead=()=>{ const cs=PlanStage.checks(), e=cs.filter(c=>c.lvl==='err').length, w=cs.filter(c=>c.lvl==='warn').length;
    return e ? `${e} still to fix before the plan can be locked.` : w ? `Nothing blocks the plan now; ${w} could still be better.` : 'The plan holds everywhere. Lock it?'; };

  function lockPlan(turn){
    const errs=PlanStage.checks().filter(c=>c.lvl==='err');
    if(errs.length){ const t={ agent:true }; checkCard(t, `Not yet: ${errs.length} must be fixed first.`); post(t); return; }
    PlanStage.finalize();
  }
  async function designHome(turn){
    if(designed()){ post({ agent:true, reply:'This home already has a design. Ask me for changes to it.', state:'card' }); return; }
    if(draft()){ post({ agent:true, reply:'Lock the plan first: the design is laid on a final plan.', state:'card' }); return; }
    const bar=document.getElementById('scNextStep'); if(bar) bar.remove();
    post({ agent:true, reply:'Laying its first design…', state:'card' });
    let r=null; try{ r=window.SCAhead && SCAhead.lay ? await SCAhead.lay({ say:'' }) : null; }catch(e){}
    if(!r && !designed() && typeof buildDesign==='function'){ if(typeof clearDesign==='function') clearDesign(); buildDesign(); if(window.SCHomes && SCHomes.changed) SCHomes.changed(); }
    const n=layer.find('.modular').length, pays=(()=>{ try{ return quoteTotals().payable; }catch(e){ return 0; } })();
    post({ agent:true, state:'card', reply:`First design laid: ${n} units, customer pays ₹${Math.round(pays).toLocaleString('en-IN')}. Ask me for any change to it (a room, a unit, a colour), or open the 3D view.`,
      cardFn:()=>`<div class="card pa">${pic(rooms())}</div>` });
  }
  // the plan locked: offer the first design (the bottom bar is the manual way, js/ahead.js)
  // once per locked plan: locking fires the plan-final event and the greeting both, which posted the offer twice (PD, 13 Dec 2026)
  let offered=null;
  function offerDesign(){
    if(designed() || draft()) return false;
    const key=((window.SC_HOME||{}).id||'')+'|'+((typeof PlanStage!=='undefined' && PlanStage.version && PlanStage.version())||'');
    if(offered===key && document.querySelector('#scChat [data-k=go]')) return false; offered=key;
    const t={ agent:true };
    say(t, 'The plan is locked. Next, its first design: I lay every room from the brief and fit it to the budget.', i=>`<div class="card pa">${pic(rooms())}
      ${t.spent ? '' : `<div class="acts"><button class="ap" data-do="pa" data-i="${i}" data-k="go">Design this home</button><button class="ds" data-do="pa" data-i="${i}" data-k="edit">Edit the plan</button></div>`}</div>`,
      { go:()=>{ t.spent=true; return designHome(t); }, edit:()=>{ t.spent=true; PlanStage.edit(); } });
    post(t); return true;
  }

  /* ---------------- words: common asks by code, the rest by Claude ---------------- */
  const LOCAL=[
    [/^(check|read|validate|review|look at|what('?s| is) wrong)( with)?( the)?( plan)?\??$|check (the )?plan|plan check/i, t=>checkCard(t)],
    [/^(fix|fix (them|all|it|everything|the walls)|line (them|the walls) up|do it)\.?$/i, t=>stepsCard(t, 'These, as the check found them:', [stepFor({ op:'fix_all' })])],
    [/^(lock|finali[sz]e)( it| the plan)?|plan is (final|done)|^done$/i, t=>{ lockPlan(t); return say(t, draft() ? 'Locking the plan.' : 'The plan is locked.', null); }],
    [/^(design (it|this home|the home)|lay (the )?(first )?design|first design)\b/i, t=>{ designHome(t); return say(t, 'On it.', null); }],
    [/^(edit|reopen|unlock|change) (the )?plan$/i, t=>{ PlanStage.edit(); return say(t, draft() ? 'The plan is open to edit.' : 'Not reopened.', null); }],
  ];
  const SYSTEM=`You are the plan agent inside SpaceCraft, HomeLane's home-interiors design tool, talking to an internal user (a designer or someone from the HomeLane team) who is getting a floor plan right before it is designed. Each message gives you the plan as JSON: its rooms (name, inside size in feet, the size printed on the builder's sheet if any, its walls with doors, windows and openings) and the plan check's findings.
Turn the request into plan operations, one entry per operation, every field present (use "" for a field an operation doesn't use):
- check: read the plan against the sheet and show what is wrong.
- fix_all: fix every small thing the check found (walls lined up, rooms at the sheet's size).
- use_sheet_size: room = the room's name; set it to the size printed on the sheet.
- set_size: room, width (left to right on the plan), depth (top to bottom), inside sizes like 7'6" or 7.5; "" keeps that side.
- add_opening: room, wall (top, bottom, left or right as on the plan), kind (door, window or opening), width like 4', from = distance of its near edge from the wall's start (the top or left end), or "" to centre it.
- rename_room: room, name.
- lock: make the plan final. design: lay the first design (only once the plan is final). edit_plan: reopen a final plan.
Rules: use only room names in the plan. If it is ambiguous, ask one short question and return no operations. If the request is a question, answer it from the plan and return no operations. If it can't be done with these operations (a column, a beam, a curved wall), say so plainly: those come next. reply: one or two short sentences in plain words. No em dashes.`;
  const STR={ type:'string' };
  const SCHEMA={ type:'object', additionalProperties:false, required:['reply','actions'], properties:{ reply:STR, actions:{ type:'array', items:{ type:'object', additionalProperties:false,
    required:['op','room','wall','kind','width','depth','from','name'], properties:{ op:{ type:'string', enum:['check','fix_all','use_sheet_size','set_size','add_opening','rename_room','lock','design','edit_plan'] },
      room:STR, wall:{ type:'string', enum:['top','bottom','left','right',''] }, kind:{ type:'string', enum:['door','window','opening',''] }, width:STR, depth:STR, from:STR, name:STR } } } } };
  function snapshot(){
    const R=rooms();
    return { status:PlanStage.status(), rooms:R.map(r=>{ const [w,d]=PlanEdit.insideFt ? PlanEdit.insideFt(r) : [r.width()/FT, r.height()/FT], p=r.getAttr('printed');
      return { name:lab(r), type:r.getAttr('rtype')||'', inside:`${ftIn(w)} x ${ftIn(d)}`, sheet:p ? `${ftIn(p.w)} x ${ftIn(p.d)}` : null,
        walls:{ top:ftIn(r.width()/FT), bottom:ftIn(r.width()/FT), left:ftIn(r.height()/FT), right:ftIn(r.height()/FT) },
        openings:(r.openings||[]).map(o=>({ wall:SIDE_NAME[o.getAttr('side')], kind:o.getAttr('openType'), width:ftIn(o.getAttr('wpx')/FT), from:ftIn(Math.max(0, o.getAttr('off')-o.getAttr('wpx')/2)/FT) })) }; }),
      check:PlanStage.checks().filter(c=>c.lvl!=='ok').map(c=>`${c.lvl==='err'?'must fix':'could be better'}: ${c.text}`) };
  }
  const H=[];
  async function send(text, turn){
    const hit=LOCAL.find(([re])=>re.test(text.trim()));
    if(hit){ hit[1](turn); if(!turn.reply) turn.reply='Done.'; turn.state='card'; return; }
    if(!(window.SCClaude && SCClaude.hasKey())){ say(turn, 'For that I need Claude: add its key (Key, at the top of this chat). Meanwhile I can check the plan, fix what it finds, lock it and design it, or you can use the tools on the left.', null); return; }
    H.push({ role:'user', content:`Plan (JSON):\n${JSON.stringify(snapshot())}\n\nUser: ${text}` });
    let res; try{ res=await SCClaude.json({ system:SYSTEM+(window.SCLearnings ? SCLearnings.prompt('plan') : ''), messages:H, schema:SCHEMA, effort:'low' }); }
    catch(e){ H.pop(); turn.state='error'; turn.error=SCClaude.explain ? SCClaude.explain(e) : String(e.message||e); return; }
    H.push({ role:'assistant', content:res.content });
    const d=res.data||{}, acts=d.actions||[], reply=String(d.reply||'').trim()||'Here is what I would do.';
    if(acts.some(a=>a.op==='check')) return checkCard(turn, reply);
    const plan=acts.filter(a=>!['lock','design','edit_plan'].includes(a.op)).map(a=>{ try{ return stepFor(a); }catch(e){ return { text:`${a.op.replace(/_/g,' ')} ${a.room||''}`.trim(), error:e.message }; } }).filter(Boolean);
    const after=acts.find(a=>['lock','design','edit_plan'].includes(a.op));
    if(plan.length){ stepsCard(turn, reply, plan); if(after){ const go=turn.do.go; turn.do.go=()=>{ go(); if(after.op==='lock') lockPlan(); else if(after.op==='design') designHome(); }; } return; }
    say(turn, reply, null);
    if(after){ if(after.op==='lock') lockPlan(turn); else if(after.op==='design') designHome(turn); else PlanStage.edit(); }
  }

  /* ---------------- when it speaks up on its own ---------------- */
  let said='';
  function greet(){
    if(!active()) return;
    const key=((window.SC_HOME||{}).id||'')+'|'+PlanStage.status(); if(said===key) return; said=key;
    if(!draft()){ offerDesign(); return; }                                     // final with nothing on it: the next step
    const t={ agent:true }; checkCard(t); post(t);
  }
  document.addEventListener('sc:home', ()=>setTimeout(greet, 1800));
  // the chat is the default way in (PD, 13 Dec 2026: "I don't see a chat at all here"): it opens on every home, unless the
  // person closed it (remembered for this browser until they open it again)
  const CLOSED='sc.chat.closed';
  document.addEventListener('sc:home', ()=>setTimeout(()=>{ if(rooms().length && localStorage.getItem(CLOSED)!=='1' && !SCChat.isOpen()) SCChat.open(); }, 2000));
  document.addEventListener('click', e=>{ if(e.target.closest('#scChat [data-a=close]')) localStorage.setItem(CLOSED, '1'); if(e.target.closest('#scChatFab')) localStorage.removeItem(CLOSED); }, true);
  document.addEventListener('sc:plan', ()=>{ stageClass(); if(draft()) setTimeout(greet, 400); else said=''; });
  document.addEventListener('sc:plan-final', ()=>setTimeout(()=>{ if(SCChat.isOpen && SCChat.isOpen()) offerDesign(); }, 250));

  // the screen by stage: while the plan is a draft, nothing to design yet, so the design chips step aside
  function stageClass(){ document.body.classList.toggle('sc-plan-draft', rooms().length>0 && draft()); }
  document.addEventListener('sc:home', ()=>setTimeout(stageClass, 300));

  const DOCK=['scOlderOffer', 'scAheadOffer', 'scNextStep'];
  const DOCK_CSS=`
  #scChat .pa-dock{ flex:none; padding:0 12px; display:flex; flex-direction:column; gap:6px; }
  #scChat .pa-dock:empty{ display:none; }
  #scChat .pa-dock > div{ position:static !important; transform:none !important; left:auto !important; bottom:auto !important; width:auto !important; max-width:none !important;
    margin:6px 0 0 !important; border-radius:12px !important; flex-wrap:wrap !important; white-space:normal !important; box-shadow:none !important; font-size:12px !important; line-height:1.4 !important; }
  body.sc-chat-open .ed-hint{ left:calc(50% - 205px); max-width:calc(100% - 470px); white-space:normal; text-align:center; }
  body.sc-chat-open #scToast{ left:calc(50% - 205px) !important; max-width:calc(100vw - 520px); }`;
  const CSS=`
  body.sc-plan-draft #scCheck, body.sc-plan-draft #scReviewChip, body.sc-plan-draft #scComposeChip, body.sc-plan-draft #scTvwChip, body.sc-plan-draft .cust-ctl .reveal-btn{ display:none !important; }
  #scChat .card.pa{ padding:8px; }
  #scChat .pa-pic{ display:block; max-width:100%; max-height:170px; margin:0 auto 8px; border-radius:8px; background:#f6f7f9; border:1px solid #eef0f4; }
  #scChat .pa-it{ display:flex; gap:9px; padding:8px 2px; border-top:1px solid #f1f2f5; font-size:12px; line-height:1.45; }
  #scChat .pa-it:first-child{ border-top:none; }
  #scChat .pa-it .pa-pic{ width:86px; height:70px; object-fit:contain; margin:0; flex:none; }
  #scChat .pa-t{ flex:1; min-width:0; }
  #scChat .pa-l{ display:block; font-size:10px; font-weight:800; letter-spacing:.04em; text-transform:uppercase; margin-bottom:2px; }
  #scChat .pa-l.err{ color:#E71C24; } #scChat .pa-l.warn{ color:#b5551b; }
  #scChat .pa-a{ display:flex; gap:6px; margin-top:5px; flex-wrap:wrap; }
  #scChat .pa-a button{ border:1px solid #d8dde6; background:#fff; color:#284180; border-radius:8px; padding:4px 9px; font:700 11px Inter,Arial; cursor:pointer; }
  #scChat .pa-a button.ghost{ border-color:transparent; color:#646363; }
  #scChat .pa-more{ font-size:11.5px; color:#646363; padding:6px 2px; }`;
  const st=document.createElement('style'); st.textContent=CSS+DOCK_CSS; document.head.appendChild(st);

  // nothing floats over the chat (PD, 13 Dec 2026: "the footer and the messages that come in the footer ... block the UX"):
  // while it is open, the bars that ask something (a design made on older rules, one made ahead, the next step) sit in the
  // chat above its input, buttons and all, and go back to the bottom of the screen when it closes; the passing hints and
  // toasts move left, over the canvas beside it
  function dock(){
    const c=document.getElementById('scChat'), open=!!(c && SCChat.isOpen());
    document.body.classList.toggle('sc-chat-open', open);
    DOCK.forEach(id=>{ const b=document.getElementById(id); if(!b) return;
      if(open){ let d=c.querySelector('.pa-dock'); if(!d){ d=document.createElement('div'); d.className='pa-dock'; c.insertBefore(d, c.querySelector('.in')); }
        if(b.parentNode!==d) d.appendChild(b); }
      else if(b.parentNode!==document.body) document.body.appendChild(b); });
  }
  new MutationObserver(dock).observe(document.body, { childList:true });
  ['open','close','post'].forEach(k=>{ const f=SCChat[k]; SCChat[k]=function(){ const r=f.apply(this, arguments); dock(); return r; }; });
  document.addEventListener('click', e=>{ if(e.target.closest('#scChat [data-a=close], #scChatFab')) setTimeout(dock, 0); }, true);

  window.SCPlanAgent={ active, send, greet, offerDesign, check:()=>{ const t={ agent:true }; checkCard(t); post(t); }, snapshot, _stepFor:stepFor };
})();
