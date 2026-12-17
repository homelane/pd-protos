/* ===================== SpaceCraft: the shared TV wall library =====================
   PD, 13 Dec 2026: "Every unit that's made in the system is basically stored for anybody else to use."
   A TV wall made in the builder (by hand, or read by Claude from a picture) was kept in that browser only. Now each is a
   record in SpaceCraft's library (serve-spacecraft.py, /api/tvlibrary, one file a wall in spacecraft-tvwalls/): everyone
   sees every wall; only its maker changes or retires it (the server refuses anyone else's save under that name).
   Who you are: the signed-in person on the deployed build; on this Mac, the name you type once (kept in this browser).
   The builder keeps a copy in this browser too (sc.tvwall.saved), so it opens at once and works if the server is away;
   walls kept only in this browser go up to the library on the next visit, under your name.
   SCTvLib.who(), ask(), list(), get(name), put(rec), retire(name), sync(local). */
(function(){
  const API='/api/tvlibrary', WHO='sc.me.name';
  const slug=s=>String(s||'').toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 100) || 'wall';
  const idOf=name=>'tvw-'+slug(name);
  function who(){
    const d=window.SC_DEPLOY && SC_DEPLOY.me; if(d) return d.name || d.email || null;
    try{ return localStorage.getItem(WHO) || null; }catch(e){ return null; }
  }
  // the name is asked once, at the first save: a wall is kept with who made it
  function ask(){
    let n=who(); if(n) return n;
    n=(window.prompt('Your name, kept with the TV walls you save (everyone sees the walls; only you can change yours):')||'').trim();
    if(!n) return null; try{ localStorage.setItem(WHO, n); }catch(e){} return n;
  }
  const j=async(url, body)=>{ const r=await fetch(url, body ? { method:'POST', headers:{ 'Content-Type':'application/json' }, body:JSON.stringify(body) } : {}); let o=null; try{ o=await r.json(); }catch(e){} return o || { ok:false, reason:'no answer' }; };
  // every wall in the library, newest first (retired ones left out): { name, owner, made, note, from, spec, at, id, mine }
  async function list(){
    const o=await j(API); if(!o.ok) return null; const me=who();
    return (o.tvlibrary||[]).filter(r=>r.name && r.spec && !r.retired).map(r=>Object.assign({}, r, { mine:!!me && r.owner===me }));
  }
  async function get(name){ const o=await j(API+'/'+idOf(name)); return o && o.id ? o : null; }
  // rec: { name, spec, by ('claude' when read from a picture), from, note, unsure, photo, scale }
  async function put(rec, owner){
    owner=owner || ask(); if(!owner) return { ok:false, reason:'No name given: kept in this browser only' };
    const made=rec.by==='claude' ? 'claude' : 'hand';
    const summary={ name:rec.name, owner, made, note:rec.note||'', from:rec.from||'', spec:rec.spec, size:{ w:rec.spec.wall.w, h:rec.spec.wall.h }, retired:!!rec.retired };
    return j(API, { id:idOf(rec.name), summary, wall:Object.assign({}, rec, { owner }) });
  }
  async function retire(name){
    const rec=await get(name); if(!rec) return { ok:false, reason:'not in the library' };
    return j(API, Object.assign({}, rec, { summary:Object.assign({}, rec.summary, { retired:true }) }));   // the server checks it is yours
  }
  // walls kept only in this browser go up under your name (once each; a name someone else holds stays here, said)
  async function sync(local){
    const lib=await list(); if(!lib) return { ok:false };
    const have=new Set(lib.map(r=>r.name)), up=(local||[]).filter(w=>w && w.name && w.spec && !have.has(w.name) && !w.synced);
    if(!up.length) return { ok:true, up:0 };
    const owner=ask(); if(!owner) return { ok:true, up:0 };
    let n=0, held=[]; for(const w of up){ const r=await put(w, owner); if(r.ok){ w.synced=true; n++; } else if(r.conflict) held.push(w.name); }
    return { ok:true, up:n, held };
  }
  window.SCTvLib={ who, ask, list, get, put, retire, sync, idOf };
})();
