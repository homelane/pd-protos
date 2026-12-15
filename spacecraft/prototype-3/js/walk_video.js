/* ===================== SpaceCraft v3: the walkthrough video for the customer =====================
   PD, 15 Dec 2026: "we are able to send a complete walkthrough video of the space to the customer, which has all the
   elements that they chose". The stage coach's step in stage 2 (OB to measurement): Record the walkthrough.

   The 3D view's own walk (js/walk3d.js) goes room by room: it stands in each room, turns slowly round it, and the frames
   are recorded with the room's name and the home's on them (a 2D canvas over the 3D one, captured by the browser's own
   MediaRecorder, as WebM). Nothing leaves this Mac: the video is saved by the browser as a file for the person to send.
   Drawn only, as the 3D is: the design and the quote stay as they are.

   SCWalkVideo.record({ secs })   records every room (secs a room, 5 by default); resolves { blob, name, rooms }
   SCWalkVideo.stop()             stops early and keeps what was recorded */
(function(){
  if(window.SC_HEADLESS || window.SC_DEPLOY || typeof document==='undefined') return;
  const toast=(h, ms)=>{ if(window.SCHomes && SCHomes.toast) SCHomes.toast(h, ms||6000); };
  const sleep=ms=>new Promise(r=>setTimeout(r, ms));
  const SKIP=/passage|duct|shaft|leftover|lobby|store|utility|wash|toilet|bath|balcony/i;
  let busy=null, stopAsk=false;

  function homeName(){ const c=(typeof currentCustomer!=='undefined' && currentCustomer) || {}, H=window.SC_HOME||{};
    return c.name || H.name || (H.plan && H.plan.name) || 'Your home'; }
  function bar(t){ let el=document.getElementById('scWalkRec');
    if(!t){ if(el) el.remove(); return; }
    if(!el){ el=document.createElement('div'); el.id='scWalkRec';
      el.style.cssText='position:fixed;top:64px;left:50%;transform:translateX(-50%);z-index:9999;background:#fff;border:1px solid #cfd6e2;border-radius:100px;padding:7px 8px 7px 14px;font:700 12.5px Lato,Arial;color:#284180;box-shadow:0 6px 18px rgba(0,0,0,.12);display:flex;gap:10px;align-items:center';
      document.body.appendChild(el); }
    el.innerHTML=`<span style="width:9px;height:9px;border-radius:50%;background:#E71C24;display:inline-block"></span><span>${t}</span><button type="button" style="border:none;background:#E71C24;color:#fff;border-radius:100px;padding:5px 11px;font:700 12px Lato,Arial;cursor:pointer">Stop</button>`;
    el.querySelector('button').onclick=()=>{ stopAsk=true; }; }

  async function record(opts){ opts=opts||{};
    if(busy) return busy;
    busy=(async()=>{
      if(typeof MediaRecorder==='undefined'){ toast('This browser cannot record video.'); return null; }
      if(typeof layer==='undefined' || !layer.find('.room').length){ toast('Open a home first: the walkthrough walks its rooms.'); return null; }
      // into the 3D view, walking
      const in3D=()=>typeof v3_container!=='undefined' && v3_container && v3_container.style.display==='block';
      if(!in3D() && typeof enter3D==='function'){ enter3D(); await sleep(3000); }
      if(!window.Walk3D){ toast('The 3D walk did not load.'); return null; }
      if(!Walk3D.active()){ Walk3D.start(); await sleep(1200); }
      const G=Walk3D._grid && Walk3D._grid(); if(!G){ toast('The 3D walk is not ready yet: try again in a moment.'); return null; }
      const seen=new Set(), rooms=G.rooms.filter(r=>{ const k=String(r.label||'').replace(/\s*\(\d+\)$/, ''); if(r.leftover || SKIP.test(k) || seen.has(k)) return false; seen.add(k); return true; })   // each room once (a room in two pieces is one)
       .sort((a, b)=>(/living|foyer/i.test(b.label)?1:0)-(/living|foyer/i.test(a.label)?1:0));
      if(!rooms.length){ toast('No rooms to walk.'); return null; }
      // the frames: the 3D canvas drawn into a 2D one with the captions, recorded at 30 a second
      const src=v3_renderer.domElement, W=Math.min(1600, src.width), H=Math.round(W*src.height/src.width);
      const cv=document.createElement('canvas'); cv.width=W; cv.height=H; const g=cv.getContext('2d');
      let cap='', stopDraw=false;
      const draw=()=>{ if(stopDraw) return; try{ g.drawImage(src, 0, 0, W, H); }catch(e){}
        const s=Math.max(14, Math.round(W/60));
        g.fillStyle='rgba(255,255,255,.92)'; g.fillRect(0, H-s*3, W, s*3);
        g.fillStyle='#E71C24'; g.fillRect(0, H-s*3, Math.round(W/160)+3, s*3);
        g.fillStyle='#284180'; g.font=`900 ${Math.round(s*1.15)}px Lato, Arial`; g.fillText(cap, s*1.2, H-s*1.25);
        g.fillStyle='#646363'; g.font=`400 ${Math.round(s*0.8)}px Lato, Arial`; const r=`${homeName()} · HomeLane`; g.fillText(r, W-g.measureText(r).width-s*1.2, H-s*1.25);
        requestAnimationFrame(draw); };
      const stream=cv.captureStream(30), type=['video/webm;codecs=vp9', 'video/webm;codecs=vp8', 'video/webm'].find(t=>MediaRecorder.isTypeSupported(t)) || '';
      const rec=new MediaRecorder(stream, type ? { mimeType:type, videoBitsPerSecond:6e6 } : {}), parts=[];
      rec.ondataavailable=e=>{ if(e.data && e.data.size) parts.push(e.data); };
      const ended=new Promise(r=>{ rec.onstop=r; });
      stopAsk=false; draw(); rec.start(500);
      const secs=opts.secs||5, done=[];
      for(let i=0;i<rooms.length && !stopAsk;i++){ const r=rooms[i];
        cap=r.label; bar(`Recording the walkthrough: ${r.label} (${i+1} of ${rooms.length})`);
        Walk3D.room(r.label); await sleep(500);
        const st=Walk3D.state(); if(!st){ continue; }
        // a slow turn round the room from where the walk stands in it: a little over half a turn, eased
        const steps=Math.round(secs*20), a0=st.yaw, sweep=Math.PI*1.15;
        for(let k=0;k<=steps && !stopAsk;k++){ const t=k/steps, e=t<.5 ? 2*t*t : 1-Math.pow(-2*t+2, 2)/2, a=a0-sweep/2+sweep*e;
          Walk3D.look({ x:st.x, y:st.y }, { x:st.x-Math.sin(a)*4, y:st.y-Math.cos(a)*4 }); await sleep(50); }
        done.push(r.label); }
      rec.stop(); await ended; stopDraw=true; bar(null);
      const blob=new Blob(parts, { type:'video/webm' }); if(!blob.size){ toast('Nothing was recorded.'); return null; }
      const name=`${homeName().replace(/[^\w-]+/g, '-')}-walkthrough-${new Date().toISOString().slice(0,10)}.webm`;
      const a=document.createElement('a'); a.href=URL.createObjectURL(blob); a.download=name; document.body.appendChild(a); a.click(); setTimeout(()=>{ URL.revokeObjectURL(a.href); a.remove(); }, 4000);
      // the coach's step: sent to the customer (kept on the home)
      try{ const Hm=window.SC_HOME || (window.SC_HOME={}), M=Hm.coach || (Hm.coach={}); M.videoAt=new Date().toISOString().slice(0,19); M.videoRooms=done; if(window.SCHomes && SCHomes.changed) SCHomes.changed(); if(window.SCCoach) SCCoach.refresh(); }catch(e){}
      toast(`<b>Walkthrough recorded</b><br>${done.length} rooms, ${Math.round(blob.size/1e6*10)/10} MB: saved as ${name}, ready to send to the customer.`, 9000);
      return { blob, name, rooms:done };
    })();
    try{ return await busy; } catch(e){ bar(null); toast('The recording stopped: '+(e.message||e)); return null; } finally{ busy=null; }
  }
  window.SCWalkVideo={ record, stop:()=>{ stopAsk=true; } };
})();
