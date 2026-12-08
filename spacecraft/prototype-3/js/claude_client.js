/* ===================== SpaceCraft Canvas — Claude connection =====================
   One place for talking to Claude from the page, shared by the design chat (js/chat.js) and the
   floor-plan reader (js/plantrace.js).

   - The API key is pasted in by the designer and kept in THIS browser's localStorage only.
     Fine for a prototype; anything shared with a team should move the key to a small server.
   - Uses the official SDK (@anthropic-ai/sdk), loaded on first use from jsDelivr, so the page
     still opens from the filesystem and costs nothing until someone actually asks Claude.
   - json(): one request whose answer is a JSON object matching `schema` (structured outputs).
     Server-side refusal fallback is on. If the API rejects an optional feature (fallbacks or the
     JSON schema), the call is retried once without it and the JSON is read from the text. */
(function(){
  const SDK_URL   = 'https://cdn.jsdelivr.net/npm/@anthropic-ai/sdk@0.131.0/+esm';
  const MODEL     = 'claude-opus-5-5';
  const KEY_STORE = 'spacecraft.claudeKey';
  let _Anthropic = null, _client = null, _clientKey = null;

  // deployed (SpaceCraft Alterego/deploy): the server holds the key and forwards the page's requests at /claude, so no
  // key is ever in the page; the SDK still sends a placeholder, which the server replaces
  const PROXY = !!(window.SC_DEPLOY && window.SC_DEPLOY.claude === 'proxy');
  // the key file next to prototype-3 (../spacecraft-claude-key.js) wins; else the one saved in this browser
  const fileKey = () => PROXY ? 'via-server' : String(window.SPACECRAFT_CLAUDE_KEY || '').trim();
  function getKey(){ if(fileKey()) return fileKey(); try{ return localStorage.getItem(KEY_STORE) || ''; }catch(e){ return ''; } }
  function setKey(k){
    try{ k ? localStorage.setItem(KEY_STORE, String(k).trim()) : localStorage.removeItem(KEY_STORE); }catch(e){}
    _client = null;
  }
  async function sdk(){
    if(!_Anthropic) _Anthropic = (await import(SDK_URL)).default;
    return _Anthropic;
  }
  async function client(){
    const key = getKey();
    if(!key){ const e = new Error('Add your Claude API key first.'); e.code = 'no_key'; throw e; }
    const Anthropic = await sdk();
    if(!_client || _clientKey !== key){ _client = new Anthropic({ apiKey:key, dangerouslyAllowBrowser:true, ...(PROXY ? { baseURL:location.origin + '/claude' } : {}) }); _clientKey = key; }
    return _client;
  }

  // a plain-words message for anything that went wrong (typed SDK errors, most specific first)
  function explain(err){
    const A = _Anthropic;
    if(err && err.code === 'no_key') return err.message;
    if(A){
      if(PROXY && err instanceof A.AuthenticationError) return 'Your SpaceCraft sign-in has expired. Reload the page to sign in again.';
      if(PROXY && err instanceof A.RateLimitError)      return (err.error && err.error.error && err.error.error.message) || 'Claude is busy for this SpaceCraft. Try again in a moment.';
      if(err instanceof A.AuthenticationError)   return 'Claude rejected the API key. Check it in settings.';
      if(err instanceof A.PermissionDeniedError) return 'This API key is not allowed to use this model.';
      if(err instanceof A.RateLimitError)        return 'Claude is rate limiting this key. Try again in a moment.';
      if(err instanceof A.BadRequestError)       return 'Claude could not take that request: ' + (err.message || 'bad request');
      if(err instanceof A.APIConnectionError)    return 'Could not reach Claude. Check the internet connection.';
      if(PROXY && err instanceof A.APIError && err.error && err.error.error && err.error.error.message) return err.error.error.message;   // the SpaceCraft server's own words
      if(err instanceof A.APIError)              return 'Claude returned an error (' + (err.status || '?') + '): ' + (err.message || '');
    }
    if(err && /Failed to fetch|import/i.test(String(err.message))) return 'Could not load the Claude SDK. Check the internet connection.';
    return (err && err.message) || String(err);
  }

  // pull the JSON object out of a text block (plain JSON, or wrapped in a code fence / prose)
  function parseJSON(text){
    const t = String(text || '').trim();
    try{ return JSON.parse(t); }catch(e){}
    const fence = t.match(/```(?:json)?\s*([\s\S]*?)```/);
    if(fence){ try{ return JSON.parse(fence[1]); }catch(e){} }
    const a = t.indexOf('{'), b = t.lastIndexOf('}');
    if(a >= 0 && b > a){ try{ return JSON.parse(t.slice(a, b+1)); }catch(e){} }
    throw new Error('Claude replied, but not in the expected format.');
  }

  // optional features; once the API turns one down it stays off for this page session, so a
  // conversation's request shape never flips back and forth between turns
  const FEAT = { fallback:true, schema:true };
  const jsonAsk = schema => 'Reply with ONLY a JSON object that matches this JSON schema, no other text:\n' + JSON.stringify(schema);

  /* One structured request. `messages` is the full append-only history ending in the new user
     turn; the caller appends `result.content` (verbatim, thinking blocks included) as the next
     assistant turn. The system prompt is never changed between turns. Without the JSON-schema
     feature, the format instruction is added to the NEW user turn in place (so the caller's
     history stays exactly what was sent). */
  async function json({ system, messages, schema, effort, maxTokens }){
    const c = await client();
    const A = await sdk();
    for(let attempt = 0; attempt < 3; attempt++){
      if(!FEAT.schema){
        const last = messages[messages.length-1];
        if(last && last.role === 'user'){
          if(typeof last.content === 'string') last.content = [{ type:'text', text:last.content }];
          if(!last.content.some(b => b.type === 'text' && b.text.startsWith('Reply with ONLY a JSON object'))) last.content.push({ type:'text', text:jsonAsk(schema) });
        }
      }
      const body = {
        model: MODEL,
        max_tokens: maxTokens || 16000,
        cache_control: { type:'ephemeral' },                 // caches the stable prefix across turns
        output_config: { effort: effort || 'medium' },
        system,
        messages,
      };
      if(FEAT.schema) body.output_config.format = { type:'json_schema', schema };
      if(FEAT.fallback){ body.betas = ['server-side-fallback-2026-07-01']; body.fallbacks = 'default'; }
      let res;
      try{
        res = FEAT.fallback ? await c.beta.messages.create(body) : await c.messages.create(body);
      }catch(err){
        // an optional feature this key/model doesn't take: switch it off and retry
        if(err instanceof A.BadRequestError){
          const m = String(err.message || '');
          if(FEAT.fallback && /fallback/i.test(m)){ FEAT.fallback = false; console.warn('[claude] retrying without fallbacks:', m); continue; }
          if(FEAT.schema && /output_config|json_schema|format|schema/i.test(m)){ FEAT.schema = false; console.warn('[claude] retrying without a JSON schema:', m); continue; }
        }
        throw err;
      }
      if(res.stop_reason === 'refusal') throw new Error('Claude declined this request.');
      if(res.stop_reason === 'max_tokens') throw new Error('Claude ran out of room for the answer. Try a smaller request.');
      const text = (res.content || []).filter(b => b.type === 'text').map(b => b.text).join('');
      return { data: parseJSON(text), content: res.content, usage: res.usage, model: res.model };
    }
    throw new Error('Claude could not take that request.');
  }

  /* One agent step with tools (js/agent.js). `messages` is the append-only history; the caller appends
     `res.content` verbatim as the assistant turn (thinking blocks included) and then its tool results.
     Same optional-feature fallback as json(). Returns the whole response (stop_reason, content, usage). */
  async function turn({ system, messages, tools, effort, maxTokens, signal }){
    const c = await client();
    const A = await sdk();
    for(let attempt = 0; attempt < 3; attempt++){
      const body = {
        model: MODEL,
        max_tokens: maxTokens || 16000,
        cache_control: { type:'ephemeral' },                 // tools + system + the history so far are cached between steps
        output_config: { effort: effort || 'medium' },
        system, tools, messages,
      };
      if(FEAT.fallback){ body.betas = ['server-side-fallback-2026-07-01']; body.fallbacks = 'default'; }
      try{
        const opt = signal ? { signal } : undefined;                       // Stop in the chat cancels the request in flight
        return FEAT.fallback ? await c.beta.messages.create(body, opt) : await c.messages.create(body, opt);
      }catch(err){
        if(err instanceof A.BadRequestError && FEAT.fallback && /fallback/i.test(String(err.message || ''))){ FEAT.fallback = false; console.warn('[claude] retrying without fallbacks:', err.message); continue; }
        throw err;
      }
    }
    throw new Error('Claude could not take that request.');
  }

  // small key form, reused by the chat panel and the plan reader
  function keyFormHTML(id){
    if(fileKey()) return `<div class="sck-form" id="${id}"><div class="sck-t">Claude is connected</div>
      <div class="sck-d">${PROXY ? 'Through this SpaceCraft\'s server: nothing to set up.' : 'Using the key in <b>spacecraft-claude-key.js</b> (the folder above prototype-3). To change it, edit that file and reload.'}</div>
      <div class="sck-row"><button class="sck-save">OK</button></div></div>`;
    // why the key file was not picked up: over a plain local server it sits outside what the server shares
    const why = /^https?:$/.test(location.protocol)
      ? 'The key file was not found: this server only shares prototype-3. Start SpaceCraft with <b>serve-spacecraft.py</b> (next to the key file), or open editor.html from Finder.'
      : 'Or put it once in <b>spacecraft-claude-key.js</b> (the folder above prototype-3) and every page finds it.';
    return `<div class="sck-form" id="${id}">
      <div class="sck-t">Connect Claude</div>
      <div class="sck-d">${why}</div>
      <div class="sck-d">Or paste a Claude API key here. It stays in this browser only.</div>
      <input class="sck-in" type="password" placeholder="sk-ant-..." autocomplete="off" spellcheck="false">
      <div class="sck-row"><button class="sck-save">Save key</button>${getKey()?'<button class="sck-clear">Remove key</button>':''}</div>
    </div>`;
  }
  function wireKeyForm(el, onDone){
    if(!el) return;
    if(fileKey()){ el.querySelector('.sck-save').onclick = ()=>{ onDone && onDone(true); }; return; }
    const inp = el.querySelector('.sck-in'), save = el.querySelector('.sck-save'), clr = el.querySelector('.sck-clear');
    const go = ()=>{ const v = (inp.value || '').trim(); if(!v) { inp.focus(); return; } setKey(v); onDone && onDone(true); };
    save.onclick = go;
    inp.onkeydown = e=>{ e.stopPropagation(); if(e.key === 'Enter') go(); };
    if(clr) clr.onclick = ()=>{ setKey(''); onDone && onDone(false); };
    setTimeout(()=>inp.focus(), 30);
  }
  const KEY_CSS = `
  .sck-form{ background:#f7f9fd; border:1px solid #e3e8f2; border-radius:12px; padding:14px; }
  .sck-t{ font-weight:800; font-size:13px; color:#284180; }
  .sck-d{ font-size:12px; color:#6b7280; margin:3px 0 10px; line-height:1.45; }
  .sck-in{ width:100%; box-sizing:border-box; border:1px solid #d8dde6; border-radius:9px; padding:9px 11px; font:600 12.5px ui-monospace,Menlo,monospace; }
  .sck-in:focus{ outline:none; border-color:#284180; box-shadow:0 0 0 3px rgba(40,65,128,.14); }
  .sck-row{ display:flex; gap:8px; margin-top:10px; }
  .sck-save{ border:none; background:#284180; color:#fff; border-radius:9px; padding:8px 14px; font:800 12px Inter,Arial; cursor:pointer; }
  .sck-save:hover{ background:#1F3466; }
  .sck-clear{ border:1px solid #e3e8f2; background:#fff; color:#6b7280; border-radius:9px; padding:8px 12px; font:700 12px Inter,Arial; cursor:pointer; }`;

  window.SCClaude = { MODEL, getKey, setKey, hasKey:()=>!!getKey(), json, turn, explain, parseJSON, keyFormHTML, wireKeyForm, KEY_CSS };
})();
