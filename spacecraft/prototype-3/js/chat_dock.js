/* ===================== SpaceCraft v3: the design chat docked at the right (PD, 14 Dec 2026) =====================
   PD: "We should also move the chat to the extreme right as sticky, right?" The chat (js/chat.js) floated over the canvas's
   bottom right, opened from a pill. Now it is a column of its own at the window's right edge, the full height under the
   top bar, beside the right panel: open from the start, the canvas narrower to make room, so a conversation stays in view
   while the plan and the panel are worked. Its ✕ folds it to a slim tab at the edge; the tab opens it again. Open or folded
   is remembered in this browser. Simple view (js/simple.js) has its own conversation and keeps no dock. While a quotation
   is locked the chat waits (js/lock.js) and the dock keeps the stage coach (js/coach.js) open above that note. */
(function(){
  if(window.SC_HEADLESS || typeof document==='undefined') return;
  const KEY='spacecraft.chatDock', W=380, TAB=34;
  let dock=null, tab=null;
  const want=()=>{ try{ return localStorage.getItem(KEY)!=='0'; }catch(e){ return true; } };
  const keep=v=>{ try{ localStorage.setItem(KEY, v ? '1' : '0'); }catch(e){} };
  const simple=()=>document.body.classList.contains('sc-simple');
  const CSS=`#scChatDock{ position:fixed; right:0; bottom:0; width:${W}px; z-index:40; background:#fff; border-left:1px solid #e3e6ec; display:none; flex-direction:column; }
  #scChatDock #scChat{ position:static !important; inset:auto !important; width:100% !important; max-width:none !important; height:auto !important; flex:1; min-height:0; border-radius:0 !important; box-shadow:none !important; border:none !important; }
  #scChatTab{ position:fixed; right:0; width:${TAB}px; z-index:40; display:none; border:none; border-left:1px solid #e3e6ec; background:#fff; color:#284180; cursor:pointer;
    writing-mode:vertical-rl; font:800 12.5px Lato,Arial; letter-spacing:.03em; padding:14px 0; align-items:center; justify-content:flex-start; gap:8px; }
  #scChatTab:hover{ background:#f5f8fe; } #scChatTab svg{ width:16px; height:16px; transform:rotate(90deg); }
  body.sc-chat-open .ed-main{ padding-right:${W}px; box-sizing:border-box; } body.sc-chat-tab .ed-main{ padding-right:${TAB}px; box-sizing:border-box; }
  body.sc-chat-open #scChatFab, body.sc-chat-tab #scChatFab{ display:none !important; }
  #scChatWait{ display:flex; align-items:center; gap:8px; padding:11px 14px; border-bottom:1px solid #eef0f4; font:12px Lato,Arial; color:#646363; }
  #scChatWait b{ color:#284180; font-size:14px; flex:1; } #scChatWait button{ border:none; background:none; cursor:pointer; color:#646363; font-size:14px; }
  body.sc-simple #scChatDock, body.sc-simple #scChatTab{ display:none !important; } body.sc-simple .ed-main{ padding-right:0 !important; }`;
  function top(){ const m=document.querySelector('.ed-main'); return m ? Math.max(0, Math.round(m.getBoundingClientRect().top)) : 56; }
  function place(){ const t=top()+'px'; if(dock) dock.style.top=t; if(tab){ tab.style.top=t; tab.style.bottom='0'; } }
  function nudge(){ setTimeout(()=>{ place(); window.dispatchEvent(new Event('resize')); }, 0); }   // the plan and the 3D view re-size to the room left them
  function show(open){
    if(simple()) return;
    const B=document.body.classList; if(B.contains('sc-chat-open')!==open) B.toggle('sc-chat-open', open); if(B.contains('sc-chat-tab')===open) B.toggle('sc-chat-tab', !open);
    dock.style.display=open ? 'flex' : 'none'; tab.style.display=open ? 'none' : 'flex';
    if(open){ const r=document.getElementById('scChat'); if(r && r.parentElement!==dock) dock.appendChild(r); }
    keep(open); nudge(); wait();
  }
  // while the chat waits (a locked quotation), the dock says so, under the coach
  function wait(){ if(!dock) return; const r=document.getElementById('scChat'), hidden=!r || r.parentElement!==dock || r.style.display==='none';
    let w=document.getElementById('scChatWait');
    if(hidden && !w){ w=document.createElement('div'); w.id='scChatWait'; w.innerHTML='<b>Design chat</b><span>Waits while the quotation is locked</span><button data-fold title="Fold">✕</button>'; dock.prepend(w); }
    else if(!hidden && w) w.remove(); }
  function mount(){
    if(document.getElementById('scChatDock') || !window.SCChat || !document.getElementById('stageWrap')) return;
    const st=document.createElement('style'); st.id='scChatDockCss'; st.textContent=CSS; document.head.appendChild(st);
    dock=document.createElement('div'); dock.id='scChatDock'; document.body.appendChild(dock);
    tab=document.createElement('button'); tab.id='scChatTab'; tab.type='button'; tab.title='Open the design chat';
    tab.innerHTML='<svg viewBox="0 0 24 24" fill="none"><path d="M4 5h16v11H9l-5 4z" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/></svg>Design chat';
    tab.onclick=()=>SCChat.open(); document.body.appendChild(tab);
    // the chat's own open drives the dock; only the person's ✕ folds it (a lock closes the chat, js/lock.js, and the dock
    // stays open with the stage coach, js/coach.js, while the chat waits)
    const _open=SCChat.open, isLocked=()=>!!(window.SCLock && SCLock.locked());
    SCChat.open=function(){ const r=isLocked() ? undefined : _open.apply(this, arguments); show(true); return r; };
    dock.addEventListener('click', e=>{ if(e.target.closest('#scChat [data-a=close], #scChatWait [data-fold]')) setTimeout(()=>show(false), 0); });
    new MutationObserver(wait).observe(dock, { attributes:true, subtree:true, attributeFilter:['style'] });
    window.addEventListener('resize', place);
    new MutationObserver(()=>{ const B=document.body.classList; if(simple()){ if(B.contains('sc-chat-open') || B.contains('sc-chat-tab')){ B.remove('sc-chat-open', 'sc-chat-tab'); nudge(); } } else if(!document.body.classList.contains('sc-chat-open') && !document.body.classList.contains('sc-chat-tab')) want() ? SCChat.open() : show(false); })
      .observe(document.body, { attributes:true, attributeFilter:['class'] });
    if(want()) SCChat.open(); else show(false);
  }
  const go=()=>setTimeout(mount, 300);
  if(document.readyState==='loading') document.addEventListener('DOMContentLoaded', go); else go();
})();
