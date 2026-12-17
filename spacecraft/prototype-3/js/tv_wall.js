/* The TV wall builder (tvwall.html): one TV wall built layer by layer from the rulebook (js/tv_wall_rules.js), drawn as a
   front elevation in mm. Three ways in, one form (PD, 12 Dec 2026: "a step-by-step using certain buttons that I can do
   manually, and see if I'm able to replicate ... If one is already created by AI, can I revise those?"):
   Start blank, Replicate a reference (blank, with the reference beside it and which layers match), and Revise a reference
   (Claude's reading of it loaded into the same steps, every change shown against it). Saved walls stay in this browser. */
(function(){
  const T=window.TVW, $=q=>document.querySelector(q), esc=s=>String(s).replace(/[&<>"]/g, c=>({ '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;' }[c]));
  const S={ spec:T.blank(), step:0, mode:'blank', base:null, target:null, undo:[], name:'', fit:null };
  const KEY='sc.tvwall.saved';

  // ---------- drawing
  const shade=(hex, k)=>{ const n=parseInt(hex.slice(1), 16), f=v=>Math.max(0, Math.min(255, Math.round(v*k))); return '#'+[n>>16, (n>>8)&255, n&255].map(f).map(v=>v.toString(16).padStart(2, '0')).join(''); };
  const arc=(cx, cy, r, a0, a1, n=24)=>{ const o=[]; for(let i=0;i<=n;i++){ const a=a0+(a1-a0)*i/n; o.push([cx+r*Math.cos(a), cy+r*Math.sin(a)]); } return o; };
  // a panel's outline as points in mm (y up)
  function outline(shape, b){
    const { x0, x1, y0, y1 }=b, w=x1-x0, h=y1-y0, PI=Math.PI;
    const rr=r=>[...arc(x1-r, y0+r, r, -PI/2, 0, 8), ...arc(x1-r, y1-r, r, 0, PI/2, 8), ...arc(x0+r, y1-r, r, PI/2, PI, 8), ...arc(x0+r, y0+r, r, PI, 1.5*PI, 8)];
    switch(shape){
      case 'rounded': return rr(Math.min(+b.radius||150, w/2-1, h/2-1));
      case 'capsule': return rr(Math.min(w, h)/2-1);
      case 'arch': { const r=w/2; return [[x0, y0], [x1, y0], [x1, Math.max(y0, y1-r)], ...arc((x0+x1)/2, Math.max(y0, y1-r), r, 0, PI, 32), [x0, Math.max(y0, y1-r)]]; }
      case 'halfround': return arc((x0+x1)/2, y0, w/2, 0, PI, 48);
      case 'quarter': { const r=Math.min(w, h)*0.6; return [[x0, y0], [x1, y0], [x1, y1], [x0+r, y1], ...arc(x0+r, y1-r, r, PI/2, PI, 24), [x0, y0]]; }
      case 'wave': { const o=[[x0, y0], [x1, y0]]; for(let i=0;i<=48;i++){ const x=x1-w*i/48; o.push([x, y1-80+80*Math.cos(i/48*PI*6)]); } return o; }
      case 'blob': { const cx=(x0+x1)/2, o=[]; for(let i=0;i<=72;i++){ const a=i/72*2*PI, k=1+0.09*Math.sin(3*a+0.6)+0.05*Math.cos(5*a); o.push([cx+w/2*Math.cos(a)*k*0.94, (y0+y1)/2+h/2*Math.sin(a)*k*0.94]); } return o; }
      case 'jharokha': {   // straight sides, then a cusped (scalloped) top rising to an onion point
        const cx=(x0+x1)/2, tH=Math.min(w*0.34, h*0.3), sh=y1-tH, N=72, side=[];
        for(let k=0;k<=N;k++){ const t=k/N; let y;
          if(t<=0.8){ const u=t/0.8; y=sh+tH*0.6*Math.pow(Math.sin(u*PI/2), 1.4)+tH*0.08*Math.abs(Math.sin(u*PI*3)); }
          else { const u=(t-0.8)/0.2; y=sh+tH*0.6+tH*0.4*Math.pow(u, 0.6); }
          side.push([x1-(w/2)*t, y]); }
        return [[x0, y0], [x1, y0], ...side, ...side.slice(0, -1).reverse().map(([x, y])=>[2*cx-x, y])]; }
      default: return [[x0, y0], [x1, y0], [x1, y1], [x0, y1]];
    }
  }
  function draw(s, opt={}){
    const g=T.geo(s), W=g.W, H=g.H, Y=y=>H-y, pad=opt.thumb ? 40 : 260, padX=opt.thumb ? 40 : 520, dims=!opt.thumb, id='w'+Math.random().toString(36).slice(2, 7);
    const P=pts=>'M'+pts.map(([x, y])=>x.toFixed(1)+' '+Y(y).toFixed(1)).join('L')+'Z';
    const R=(b, fill, extra='')=>`<rect x="${b.x0}" y="${Y(b.y1)}" width="${b.x1-b.x0}" height="${b.y1-b.y0}" fill="${fill}" ${extra}/>`;
    const lines=(x0, x1, y0, y1, fw, gap, col)=>{ let o=''; if(fw+gap<=0) return o; for(let x=x0;x<x1;x+=fw+gap) o+=`<rect x="${x+fw}" y="${Y(y1)}" width="${Math.max(gap, 2)}" height="${y1-y0}" fill="${col}"/>`; return o; };
    const LED='#ffcf6a', o=[];
    const wc=T.colour(s.wall.material);
    o.push(`<rect x="0" y="0" width="${W}" height="${H}" fill="${wc}"/>`);
    if(s.wall.texture==='flute') o.push(lines(0, W, 0, H, 20, 6, shade(wc, 0.86)));
    if(s.wall.texture==='wave') for(let x=60;x<W;x+=110) o.push(`<path d="M${x} 0 Q${x+50} ${H/4} ${x} ${H/2} T${x} ${H}" fill="none" stroke="${shade(wc, 0.85)}" stroke-width="5"/>`);
    if(s.light.ceiling) o.push(`<rect x="0" y="0" width="${W}" height="150" fill="${shade(wc, 1.04)}"/><rect x="0" y="150" width="${W}" height="14" fill="${LED}" opacity=".8"/>`);
    if(g.soffit) o.push(R(g.soffit, shade(wc, 1.05))+R({ ...g.soffit, y1:g.soffit.y0+12 }, shade(wc, 0.82)));
    // flanks
    const f=s.flanks, fc=T.colour(f.material);
    g.flanks.forEach(q=>{
      let path;
      if(f.shape==='capsule'){ const b={ x0:q.x0, x1:q.x1, y0:Math.max(g.consoleTop+100, 300), y1:H-200 }; path=P(outline('capsule', b)); }
      else if(f.shape==='scurve'){ const inner=q.sd==='l' ? q.x1 : q.x0, out=q.sd==='l' ? q.x0 : q.x1, d=(q.sd==='l' ? -1 : 1)*(q.x1-q.x0)*0.35;
        path=`M${out} ${Y(0)}L${out} ${Y(H)}L${inner} ${Y(H)}C${inner+d} ${Y(H*0.7)} ${inner-d*0.6} ${Y(H*0.4)} ${inner+d*0.4} ${Y(0)}Z`; }
      else path=P([[q.x0, 0], [q.x1, 0], [q.x1, H], [q.x0, H]]);
      if(f.kind==='onyx') o.push(`<path d="${path}" fill="none" stroke="${LED}" stroke-width="60" stroke-opacity=".35"/>`);   // backlit: it glows at its edges
      o.push(`<clipPath id="${id}f${q.sd}"><path d="${path}"/></clipPath><path d="${path}" fill="${f.kind==='slats' ? shade(wc, 0.9) : f.kind==='onyx' ? '#f6e3bd' : fc}"/>`);
      const inside=f.kind==='flutes' ? lines(q.x0, q.x1, 0, H, 22, 6, shade(fc, 0.78)) : f.kind==='slats' ? lines(q.x0, q.x1, 0, H, 0, 0, '')+(()=>{ let t=''; for(let x=q.x0+15;x<q.x1-20;x+=70) t+=`<rect x="${x}" y="0" width="40" height="${H}" fill="${fc}"/>`; return t; })()
        : f.kind==='rods' ? (()=>{ let t=''; for(let x=q.x0+20;x<q.x1-20;x+=60) t+=`<rect x="${x}" y="0" width="36" height="${H}" rx="18" fill="${shade(fc, 0.94)}" stroke="${shade(fc, 0.8)}" stroke-width="3"/>`; return t; })()
        : f.kind==='onyx' ? (()=>{ let t=''; for(let y=40, k=0;y<H;y+=70, k++) for(let x=q.x0+(k%2)*45;x<q.x1;x+=90) t+=`<ellipse cx="${x}" cy="${y}" rx="40" ry="30" fill="none" stroke="#e2c48f" stroke-width="6"/>`; return t; })()
        : f.kind==='cane' ? (()=>{ let t=''; for(let x=q.x0;x<q.x1;x+=30) t+=`<line x1="${x}" y1="0" x2="${x}" y2="${H}" stroke="${shade(fc, 0.75)}" stroke-width="3"/>`; for(let y=0;y<H;y+=30) t+=`<line x1="${q.x0}" y1="${y}" x2="${q.x1}" y2="${y}" stroke="${shade(fc, 0.75)}" stroke-width="3"/>`; return t; })() : '';
      o.push(`<g clip-path="url(#${id}f${q.sd})">${inside}</g>`);
      if(f.shape==='capsule' && f.kind==='plain') o.push(`<path d="${path}" fill="none" stroke="${shade(fc, 0.82)}" stroke-width="10"/>`);   // a capsule panel shows by its edge
      if(f.shape==='capsule' && s.light.cove) o.push(`<path d="${path}" fill="none" stroke="${LED}" stroke-width="50" stroke-opacity=".3"/><path d="${path}" fill="none" stroke="${LED}" stroke-width="12"/>`);   // and is outlined in LED with the panel's cove
      for(let i=0;i<(+f.niches||0);i++){ const y1=1900-i*450, y0=y1-320, b={ x0:q.x0+(q.x1-q.x0)*0.2, x1:q.x1-(q.x1-q.x0)*0.2, y0, y1 }; o.push(R(b, s.light.shelves ? '#e9cf9e' : '#3a2a1c')+R({ ...b, y0:y1-14 }, LED)); }   // lit niches glow warm
    });
    if(g.band){ const b=g.band; o.push(R(b, f.kind==='slats' ? shade(wc, 0.9) : fc)+(f.kind==='slats' ? (()=>{ let t=''; for(let x=b.x0+15;x<b.x1-20;x+=70) t+=R({ x0:x, x1:x+40, y0:b.y0, y1:b.y1 }, fc); return t; })() : f.kind==='flutes' ? lines(b.x0, b.x1, b.y0, b.y1, 22, 6, shade(fc, 0.78)) : '')); }   // the band joining the flanks over the panel
    // panel
    if(g.panel){
      const p=s.panel, pc=T.colour(p.material), d=P(outline(p.shape, g.panel));
      if(s.light.cove) o.push(`<path d="${d}" fill="none" stroke="${LED}" stroke-width="70" stroke-opacity=".35" stroke-linejoin="round"/>`);
      if(p.raised>0) o.push(`<path d="${d}" fill="${shade(wc, 0.8)}" transform="translate(18 18)"/>`);
      o.push(`<path d="${d}" fill="${p.raised<0 ? shade(pc, 0.96) : pc}"/>`);
      const sf=p.surface, sc=shade(pc, 0.8);
      let inside='';
      if(sf.kind==='flutes'||sf.kind==='grooves'||sf.kind==='slats') inside=lines(g.panel.x0, g.panel.x1, g.panel.y0, g.panel.y1, +sf.fw, +sf.gap || (sf.kind==='grooves' ? 3 : 6), sc);
      if(sf.kind==='inlay'){ const lc=T.colour(sf.inlayMat||'brass'), step=+sf.inlayW||600, cxp=(g.panel.x0+g.panel.x1)/2;   // metal lines: upright ones every step out from the middle, one across two thirds up
        for(let k=0;cxp+k*step/2<g.panel.x1;k+=2){ [cxp+k*step/2, cxp-k*step/2].forEach(x=>{ if(x>g.panel.x0+30 && x<g.panel.x1-30 && !(k===0 && x!==cxp)) inside+=R({ x0:x-5, x1:x+5, y0:g.panel.y0, y1:g.panel.y1 }, lc); }); }
        if(sf.inlayCross==='one'){ const y=g.panel.y0+(g.panel.y1-g.panel.y0)*2/3; inside+=R({ x0:g.panel.x0, x1:g.panel.x1, y0:y-5, y1:y+5 }, lc); } }
      if(sf.kind==='rods') for(let x=g.panel.x0;x<g.panel.x1;x+= +sf.fw+ +sf.gap) inside+=`<rect x="${x}" y="${Y(g.panel.y1)}" width="${sf.fw}" height="${g.panel.y1-g.panel.y0}" rx="${sf.fw/2}" fill="${shade(pc, 0.95)}" stroke="${sc}" stroke-width="2"/>`;
      if(sf.kind==='cane'){ for(let x=g.panel.x0;x<g.panel.x1;x+=30) inside+=`<line x1="${x}" y1="${Y(g.panel.y1)}" x2="${x}" y2="${Y(g.panel.y0)}" stroke="${sc}" stroke-width="3"/>`; for(let y=g.panel.y0;y<g.panel.y1;y+=30) inside+=`<line x1="${g.panel.x0}" y1="${Y(y)}" x2="${g.panel.x1}" y2="${Y(y)}" stroke="${sc}" stroke-width="3"/>`; }
      if(p.material==='leaf'){ const lc=shade(pc, 0.8); for(let y=g.panel.y0+60, k=0;y<g.panel.y1;y+=230, k++) for(let x=g.panel.x0+(k%2)*130;x<g.panel.x1;x+=260){ const a=(k*37+x)%2 ? 25 : -35; inside+=`<g transform="translate(${x} ${Y(y)}) rotate(${a})" fill="none" stroke="${lc}" stroke-width="4"><path d="M0 0 Q70 -110 0 -230 Q-70 -110 0 0Z"/><path d="M0 0 L0 -230 M0 -60 L35 -95 M0 -120 L-35 -155 M0 -170 L30 -200"/></g>`; } }   // line-drawn leaves, PD's fifth
      if(p.material==='mural') inside+=`<g opacity=".5"><circle cx="${g.panel.x0+w4(g.panel)}" cy="${Y(g.panel.y1-500)}" r="120" fill="#7fa38a"/><circle cx="${g.panel.x1-w4(g.panel)}" cy="${Y(g.panel.y1-600)}" r="150" fill="#7fa38a"/><path d="M${g.panel.x0+200} ${Y(g.panel.y0+900)} q300 -500 600 0 m200 0 q300 -500 600 0" stroke="#6b7a3a" stroke-width="40" fill="none"/></g>`;
      if(g.shelf && sf.above!=='same'){ const am=T.colour(sf.aboveMat||'walnut'), b={ x0:g.panel.x0, x1:g.panel.x1, y0:g.shelf.y1, y1:g.panel.y1 };   // a band above the shelf
        inside+=R(b, sf.above==='slats' ? shade(am, 0.7) : am)+(sf.above==='slats' ? (()=>{ let t=''; for(let x=b.x0+10;x<b.x1;x+=52) t+=R({ x0:x, x1:x+32, y0:b.y0, y1:b.y1 }, am); return t; })() : lines(b.x0, b.x1, b.y0, b.y1, sf.above==='grooves' ? 30 : 20, sf.above==='grooves' ? 3 : 6, shade(am, 0.8))); }
      if(g.shelf && s.light.shelves) inside+=R({ x0:g.panel.x0, x1:g.panel.x1, y0:g.shelf.y0-420, y1:g.shelf.y0 }, LED, 'opacity=".22"');   // the shelf's LED washes the panel below it
      if(inside) o.push(`<clipPath id="${id}p"><path d="${d}"/></clipPath><g clip-path="url(#${id}p)">${inside}</g>`);
      if(g.shelf){ o.push(R(g.shelf, T.colour(sf.shelfMat||'walnut'))); if(s.light.shelves) o.push(R({ ...g.shelf, y0:g.shelf.y0-12, y1:g.shelf.y0 }, LED)); }
      if(p.frame!=='none') o.push(`<path d="${d}" fill="none" stroke="${T.colour(p.frameMat)}" stroke-width="${p.frameW}" ${p.frame==='sawtooth' ? `stroke-dasharray="${p.frameW*0.9} ${p.frameW*0.5}"` : ''} stroke-linejoin="round"/>`);
      if(s.light.cove) o.push(`<path d="${d}" fill="none" stroke="${LED}" stroke-width="14"/>`);
      // a panel on the panel (PD, 14 Dec 2026): its own outline, finish and surface, its shadow on the panel under it
      if(g.overlay){ const ov=s.overlay, oc=T.colour(ov.material), od=P(outline(ov.shape, g.overlay));
        o.push(`<path d="${od}" fill="${shade(pc, 0.78)}" transform="translate(14 14)"/><path d="${od}" fill="${oc}"/>`);
        if(ov.surface!=='plain'){ const ins=ov.surface==='slats' ? (()=>{ let t=''; for(let x=g.overlay.x0+10;x<g.overlay.x1;x+= +ov.fw+ +ov.gap+10) t+=R({ x0:x, x1:x+ +ov.fw+10, y0:g.overlay.y0, y1:g.overlay.y1 }, shade(oc, 1.04))+R({ x0:x+ +ov.fw+10, x1:x+ +ov.fw+10+Math.max(+ov.gap, 4), y0:g.overlay.y0, y1:g.overlay.y1 }, shade(oc, 0.6)); return t; })()
            : lines(g.overlay.x0, g.overlay.x1, g.overlay.y0, g.overlay.y1, +ov.fw, +ov.gap || (ov.surface==='grooves' ? 3 : 6), shade(oc, 0.8));
          o.push(`<clipPath id="${id}o"><path d="${od}"/></clipPath><g clip-path="url(#${id}o)">${ins}</g>`); }
        if(ov.material==='marble') o.push(`<g clip-path="url(#${id}o2)" opacity=".35"><clipPath id="${id}o2"><path d="${od}"/></clipPath><path d="M${g.overlay.x0} ${Y(g.overlay.y0+200)} C${g.overlay.x0+400} ${Y(g.overlay.y1-100)} ${g.overlay.x1-500} ${Y(g.overlay.y0+300)} ${g.overlay.x1} ${Y(g.overlay.y1-150)}" stroke="#b9ad9c" stroke-width="6" fill="none"/></g>`);   // a vein
        o.push(`<path d="${od}" fill="none" stroke="${shade(oc, 0.75)}" stroke-width="6"/>`); }
    }
    // storage
    const st=s.storage, mc=T.colour(st.material), shelfLED=s.light.shelves;
    g.storage.forEach(q=>{
      const n=+st.count, span=(q.y1-q.y0);
      if(st.kind==='niche'||st.kind==='archniche'){
        const d=st.kind==='archniche' ? P(outline('arch', q)) : P([[q.x0, q.y0], [q.x1, q.y0], [q.x1, q.y1], [q.x0, q.y1]]); o.push(`<path d="${d}" fill="${mc}"/>`);
        const top=st.kind==='archniche' ? q.y1-(q.x1-q.x0)/2 : q.y1; for(let i=0;i<n;i++){ const h=(top-q.y0-60)/n, y0=q.y0+30+i*h; const b={ x0:q.x0+50, x1:q.x1-50, y0:y0+20, y1:y0+h-20 }; o.push(R(b, '#f7e9c8')); if(shelfLED) o.push(R({ ...b, y0:b.y1-14 }, LED)); }
      } else if(st.kind==='rodshelves'||st.kind==='beadpole'){
        const xs=st.kind==='beadpole' ? [(q.x0+q.x1)/2] : [q.x0+30, q.x1-30];
        xs.forEach(x=>{ o.push(`<rect x="${x-12}" y="0" width="24" height="${H}" fill="${st.kind==='beadpole' ? mc : '#8a6a4a'}"/>`); if(st.kind==='beadpole') for(let y=100;y<H;y+=90) o.push(`<circle cx="${x}" cy="${y}" r="30" fill="${mc}"/>`); });
        for(let i=0;i<n;i++){ const y=900+i*(1300/Math.max(1, n-1||1)), off=st.kind==='beadpole' ? (i%2 ? 120 : -120) : 0; const b={ x0:q.x0+off, x1:q.x1+off, y0:y, y1:y+40 }; o.push(R(b, st.kind==='beadpole' ? T.colour('walnut') : mc)); if(shelfLED) o.push(R({ ...b, y0:y-14, y1:y }, LED)); }
      } else if(st.kind==='glasstower'){   // a framed cabinet: lit back, glass shelves, LED strips up its sides
        const fm=T.colour(st.frameMat||'walnut'), fw=40, inn={ x0:q.x0+fw, x1:q.x1-fw, y0:q.y0+fw, y1:q.y1-fw };
        o.push(R(q, fm)+R(inn, shelfLED ? '#f3e2c2' : shade(wc, 0.9)));
        if(shelfLED) o.push(R({ ...inn, x1:inn.x0+14 }, LED)+R({ ...inn, x0:inn.x1-14 }, LED)+`<circle cx="${(q.x0+q.x1)/2}" cy="${Y(inn.y1-40)}" r="${(q.x1-q.x0)/3}" fill="${LED}" opacity=".35"/>`);
        for(let i=1;i<n;i++){ const y=inn.y0+i*(inn.y1-inn.y0)/n; o.push(R({ x0:inn.x0, x1:inn.x1, y0:y, y1:y+14 }, T.colour('glass'), 'opacity=".9"')); }
        o.push(R(inn, T.colour('glass'), 'opacity=".12"'));   // the glass door
      } else { const t=st.kind==='glass' ? 18 : 40; for(let i=0;i<n;i++){ const y=q.y0+i*span/Math.max(1, n-1); const b={ x0:q.x0, x1:q.x1, y0:y, y1:y+t }; o.push(R(b, st.kind==='glass' ? T.colour('glass') : mc, st.kind==='glass' ? 'opacity=".8"' : '')); if(shelfLED) o.push(R({ ...b, y0:y-14, y1:y }, LED)); } }
    });
    if(g.ledge){ const b=g.ledge, lc=T.colour(s.ledge.material); if(s.light.shelves) o.push(R({ ...b, y0:b.y0-380, y1:b.y0 }, LED, 'opacity=".2"')); o.push(R(b, lc)); if(s.light.shelves) o.push(R({ ...b, y0:b.y0-12, y1:b.y0 }, LED)); }   // the shelf over the TV, its LED washing the wall under it
    // wall lights, spots, pendant
    if(s.light.wall){ g.lamps.map(q=>(q.x0+q.x1)/2).forEach(x=>o.push(`<circle cx="${x}" cy="${Y(1750)}" r="160" fill="${LED}" opacity=".3"/><rect x="${x-25}" y="${Y(1800)}" width="50" height="110" rx="20" fill="${T.colour('brass')}"/>`)); }
    if(s.light.spots){ const n=+s.light.spotsN, x0=g.panel ? g.panel.x0 : g.tv.x0, x1=g.panel ? g.panel.x1 : g.tv.x1; for(let i=0;i<n;i++){ const x=x0+(x1-x0)*(i+1)/(n+1), top=Y(g.ceilingAt(x)); o.push(`<path d="M${x-25} ${top+40}L${x-260} ${Y(Math.max(g.consoleTop, 800))}L${x+260} ${Y(Math.max(g.consoleTop, 800))}L${x+25} ${top+40}Z" fill="${LED}" opacity=".13"/><rect x="${x-40}" y="${top}" width="80" height="40" fill="#8a8a8a"/>`); } }
    if(s.light.pendant){ const x=Math.max(250, (g.panel ? g.panel.x0 : g.tv.x0)-450); o.push(`<line x1="${x}" y1="0" x2="${x}" y2="${Y(1950)}" stroke="#777" stroke-width="6"/><circle cx="${x}" cy="${Y(1850)}" r="110" fill="#f3ecdf" stroke="${T.colour('brass')}" stroke-width="12"/>`); }
    // console
    if(g.console){
      const c=s.console, b=g.console, cc=T.colour(c.material), rx=c.ends==='rounded' ? Math.min(c.h/2, 180) : 6, n=T.fronts(c), wd=(b.x1-b.x0)/n;
      if(s.light.console) o.push(R({ x0:b.x0+60, x1:b.x1-60, y0:Math.max(0, b.y0-90), y1:b.y0 }, LED, 'opacity=".5"'));
      if(c.mount==='legs') [b.x0+120, b.x1-120].forEach(x=>o.push(`<line x1="${x}" y1="${Y(b.y0)}" x2="${x+(x<g.cx ? -30 : 30)}" y2="${Y(0)}" stroke="${T.colour('brass')}" stroke-width="22"/>`));
      if(c.mount==='plinth') o.push(R({ x0:b.x0+60, x1:b.x1-60, y0:0, y1:b.y0 }, '#00000040'));
      o.push(`<clipPath id="${id}c"><rect x="${b.x0}" y="${Y(b.y1)}" width="${b.x1-b.x0}" height="${b.y1-b.y0}" rx="${rx}"/></clipPath><rect x="${b.x0}" y="${Y(b.y1)}" width="${b.x1-b.x0}" height="${b.y1-b.y0}" rx="${rx}" fill="${cc}"/>`);
      let inside='';
      for(let i=0;i<n;i++){ const a=b.x0+i*wd, k=T.frontAt(c, i, n), m=T.frontMatAt(c, i, n), fc=T.colour(m || c.material), own=!!m, f={ x0:a+18, x1:a+wd-18, y0:b.y0+18, y1:b.y1-18 };
        if(i) inside+=`<line x1="${a}" y1="${Y(b.y1-12)}" x2="${a}" y2="${Y(b.y0+12)}" stroke="${shade(cc, 0.7)}" stroke-width="5"/>`;
        if(k==='open'){ inside+=R({ x0:a+20, x1:a+wd-20, y0:b.y0+20, y1:b.y1-20 }, '#3a2a1c'); inside+=R({ x0:a+20, x1:a+wd-20, y0:b.y1-34, y1:b.y1-20 }, LED); continue; }
        if(own && k!=='inset') inside+=R(f, fc);   // an inset panel sits in a frame of the body
        if(k==='flutes') inside+=lines(f.x0, f.x1, f.y0, f.y1, 22, 6, shade(own ? fc : cc, 0.82));
        if(k==='cane'){ inside+=R({ x0:a+40, x1:a+wd-40, y0:b.y0+50, y1:b.y1-50 }, T.colour('cane')); for(let x=a+40;x<a+wd-40;x+=24) inside+=`<line x1="${x}" y1="${Y(b.y1-50)}" x2="${x}" y2="${Y(b.y0+50)}" stroke="${shade(T.colour('cane'), 0.75)}" stroke-width="3"/>`; }
        if(k==='inset') inside+=R({ x0:f.x0+50, x1:f.x1-50, y0:f.y0+50, y1:f.y1-50 }, T.colour(c.insetMat||'stone'));
        if(k==='drawers') inside+=R({ x0:a+wd/2-70, x1:a+wd/2+70, y0:b.y1-70, y1:b.y1-56 }, T.colour('brass'));
        if(k==='flapdown') inside+=R({ x0:f.x0+30, x1:f.x1-30, y0:b.y1-46, y1:b.y1-36 }, shade(own ? fc : cc, 0.55))+R({ x0:f.x0, x1:f.x1, y0:b.y0+16, y1:b.y0+20 }, shade(own ? fc : cc, 0.7));   // hinged at the bottom: a finger pull along its top
        if(k==='liftup') inside+=R({ x0:f.x0+30, x1:f.x1-30, y0:b.y0+36, y1:b.y0+46 }, shade(own ? fc : cc, 0.55))+R({ x0:f.x0, x1:f.x1, y0:b.y1-20, y1:b.y1-16 }, shade(own ? fc : cc, 0.7)); }   // hinged at the top: the pull along its bottom
      if(c.top) inside+=R({ x0:b.x0, x1:b.x1, y0:b.y1-25, y1:b.y1 }, T.colour(c.top));
      o.push(`<g clip-path="url(#${id}c)">${inside}</g>`);
      if(g.tier){ const t=g.tier, tm=T.colour(c.tierMat||'walnut'), k=3, tw=(t.x1-t.x0)/k;   // an open tier: a frame in its finish, three dark openings
        o.push(R(t, tm)); for(let i=0;i<k;i++) o.push(R({ x0:t.x0+i*tw+(i ? 12 : 25), x1:t.x0+(i+1)*tw-(i<k-1 ? 12 : 25), y0:t.y0+25, y1:t.y1-25 }, '#2b2119'));
        if(s.light.shelves) o.push(R({ x0:t.x0+25, x1:t.x1-25, y0:t.y1-39, y1:t.y1-25 }, LED)); }
    }
    // TV
    const A=window.TVW_ART, scr=s.tv.screen||'off';
    if(A) o.push(A.defs(id));
    if(s.light.tv) o.push(R({ x0:g.tv.x0-70, x1:g.tv.x1+70, y0:g.tv.y0-70, y1:g.tv.y1+70 }, LED, 'opacity=".4" rx="60"'));   // an LED strip behind the TV
    if(A && scr!=='off') o.push(A.screenGlow(scr, g.tv, Y, id));
    o.push(R(g.tv, '#16181d', 'rx="8"'));
    if(A && scr!=='off') o.push(A.screen(scr, g.tv, Y));
    else o.push(`<path d="M${g.tv.x0+10} ${Y(g.tv.y1)+10}H${g.tv.x1-10}L${g.tv.x1-10} ${Y(g.tv.y1)+(g.tv.y1-g.tv.y0)*0.25}L${g.tv.x0+10} ${Y(g.tv.y1)+(g.tv.y1-g.tv.y0)*0.7}Z" fill="#fff" opacity=".05"/>`);   // an off screen, with a faint sheen
    // decor
    const dc=s.decor, dcol=T.colour(dc.material);
    g.decor.forEach(q=>{ const x=q.x, end=Math.max(g.consoleTop+150, 350);
      if(dc.kind==='strings'){ o.push(`<line x1="${x}" y1="0" x2="${x}" y2="${Y(end)}" stroke="#555" stroke-width="4"/>`); for(let y=H-150;y>end;y-=80) o.push(`<circle cx="${x}" cy="${Y(y)}" r="32" fill="${dcol}"/>`); }
      if(dc.kind==='chains'){ o.push(`<line x1="${x}" y1="0" x2="${x}" y2="${Y(end)}" stroke="${dcol}" stroke-width="6"/>`); for(let y=H-150;y>end;y-=120) o.push(`<path d="M${x-22} ${Y(y-40)}Q${x} ${Y(y+30)} ${x+22} ${Y(y-40)}Z" fill="${dcol}"/>`); }
      if(dc.kind==='columns') for(let y=40;y<H;y+=100) o.push(`<ellipse cx="${x}" cy="${Y(y)}" rx="60" ry="50" fill="${dcol}"/>`);
      if(dc.kind==='rodbeads'){ o.push(`<line x1="${x}" y1="0" x2="${x}" y2="${H}" stroke="#8a6a3a" stroke-width="10"/>`); [[1300, 70], [1430, 45], [1530, 75], [1650, 50]].forEach(([y, r])=>o.push(`<circle cx="${x}" cy="${Y(y)}" r="${r}" fill="${dcol}"/>`)); }
      if(dc.kind==='mobile'){ o.push(`<line x1="${x}" y1="0" x2="${x}" y2="${Y(H-350)}" stroke="#666" stroke-width="4"/>`); [[-110, 450], [90, 520], [-40, 610], [130, 680], [-120, 760], [40, 840]].forEach(([dx, dy])=>o.push(`<line x1="${x}" y1="${Y(H-350)}" x2="${x+dx}" y2="${Y(H-dy)}" stroke="#666" stroke-width="2"/><circle cx="${x+dx}" cy="${Y(H-dy)}" r="34" fill="${dcol}"/>`)); }
      if(dc.kind==='rings'){ const y0=Math.max(g.consoleTop+150, 700), y1=H-250; o.push(`<line x1="${x}" y1="${Y(y1)}" x2="${x}" y2="${Y(y0)}" stroke="${LED}" stroke-width="14"/>`);   // a lit line with rings on it, off centre
        [[0.86, 150, -40], [0.66, 110, -90], [0.46, 240, 0], [0.24, 110, -60], [0.08, 140, 30]].forEach(([f2, r, dx])=>{ const cy2=y0+(y1-y0)*f2, cx2=x+dx; o.push(`<circle cx="${cx2}" cy="${Y(cy2)}" r="${r+30}" fill="${LED}" opacity=".25"/><circle cx="${cx2}" cy="${Y(cy2)}" r="${r}" fill="${wc}" stroke="${dcol}" stroke-width="26"/>`); }); }
      if(dc.kind==='mirror') o.push(`<ellipse cx="${x}" cy="${Y(1500)}" rx="280" ry="420" fill="${T.colour('mirror')}" stroke="#999" stroke-width="6"/>`);
    });
    // props on and around the console (placed by the rulebook, drawn by js/tv_wall_art.js)
    if(A) (g.props||[]).forEach(q=>o.push(A.prop(q, Y, id)));
    // in front: a teapoy, drawn as a faint dashed outline (it stands in the room, not on the wall)
    if(g.front){ const t=g.front, fr=s.front, fc2=T.colour(fr.material), st2='stroke="#3d3d3d" stroke-width="12" stroke-dasharray="40 20"', cxx=(t.x0+t.x1)/2;
      o.push(`<g>${R({ ...t, y0:t.y1-45 }, fc2, `fill-opacity=".9" ${st2}`)}`);
      if(fr.kind==='rect') [t.x0+60, t.x1-100].forEach(x=>o.push(R({ x0:x, x1:x+40, y0:0, y1:t.y1-45 }, 'none', st2)));
      else o.push(`<path d="M${cxx-(t.x1-t.x0)*0.3} ${Y(0)}L${cxx-60} ${Y(t.y1-45)}M${cxx+(t.x1-t.x0)*0.3} ${Y(0)}L${cxx+60} ${Y(t.y1-45)}" fill="none" ${st2}/>`);
      o.push(`<rect x="${cxx-290}" y="${Y(t.y1)-150}" width="580" height="100" rx="50" fill="#fff" opacity=".9"/><text x="${cxx}" y="${Y(t.y1)-78}" text-anchor="middle" font-size="64" fill="#3d3d3d">Teapoy, in front</text></g>`); }
    // floor and dimensions
    o.push(`<rect x="${-padX}" y="${H}" width="${W+2*padX}" height="${opt.thumb ? 40 : 60}" fill="#cbbfae"/>`);
    if(dims){
      const dim=(x0, y0, x1, y1, t, side)=>{ const v=x0===x1, tx=v ? x0+(side||-1)*36 : (x0+x1)/2, ty=v ? (y0+y1)/2 : y0-28;
        return `<g class="dim"><line x1="${x0}" y1="${y0}" x2="${x1}" y2="${y1}"/><line x1="${x0-(v ? 20 : 0)}" y1="${y0-(v ? 0 : 20)}" x2="${x0+(v ? 20 : 0)}" y2="${y0+(v ? 0 : 20)}"/><line x1="${x1-(v ? 20 : 0)}" y1="${y1-(v ? 0 : 20)}" x2="${x1+(v ? 20 : 0)}" y2="${y1+(v ? 0 : 20)}"/><text x="${tx}" y="${ty}" ${v ? `text-anchor="${(side||-1)<0 ? 'end' : 'start'}" dominant-baseline="middle"` : 'text-anchor="middle"'}>${t}</text></g>`; };
      o.push(dim(0, H+270, W, H+270, W+' wall'));
      o.push(dim(-80, Y(0), -80, Y(H), H+'', -1));
      o.push(dim(W+80, Y(0), W+80, Y(s.tv.centre), 'TV centre '+s.tv.centre, 1));
      o.push(dim(g.tv.x0, Y(g.tv.y1)-60, g.tv.x1, Y(g.tv.y1)-60, `TV ${s.tv.inch} in, ${g.tv.w}`));
      if(g.panel) o.push(dim(g.panel.x0, -70, g.panel.x1, -70, 'Panel '+Math.round(g.panel.x1-g.panel.x0)));
      if(g.console){ o.push(dim(g.console.x0, H+150, g.console.x1, H+150, `Console ${s.console.len} x ${s.console.h} x ${s.console.d}`)); if(g.tv.y0-g.consoleTop>0) o.push(dim(g.tv.x1+120, Y(g.consoleTop), g.tv.x1+120, Y(g.tv.y0), Math.round(g.tv.y0-g.consoleTop)+'', 1)); }
    }
    const bh=opt.thumb ? H+80 : H+pad+320;
    return `<svg viewBox="${-padX} ${opt.thumb ? -40 : -pad} ${W+2*padX} ${bh}" xmlns="http://www.w3.org/2000/svg" preserveAspectRatio="xMidYMid meet">${o.join('')}</svg>`;
  }
  const w4=b=>(b.x1-b.x0)/4;

  // ---------- the form
  const layer=(st, spec=S.spec)=>st.path ? st.path.reduce((o, k)=>o[k], spec) : spec[st.key];
  function set(st, k, v){
    S.undo.push(T.clone(S.spec)); if(S.undo.length>80) S.undo.shift();
    const L=layer(st);
    if(k==='on' && st.fields.some(f=>f.t==='flags')){ L[v]=!L[v]; }
    else L[k]=typeof L[k]==='number' ? +v : v;
    render();
  }
  function field(st, fd, L){
    const v=L[fd.k], on=x=>String(x)===String(v);
    if(fd.t==='choice') return `<div class="chips">${fd.opts.map(([x, n])=>`<button data-k="${fd.k}" data-v="${esc(x)}" aria-pressed="${on(x)}">${esc(n)}</button>`).join('')}</div>`;
    if(fd.t==='flags') return `<div class="chips">${fd.opts.map(([x, n])=>`<button data-k="on" data-v="${x}" aria-pressed="${!!L[x]}">${esc(n)}</button>`).join('')}</div>`;
    if(fd.t==='num') return `<div class="row"><input type="range" data-k="${fd.k}" min="${fd.min}" max="${fd.max}" step="${fd.step}" value="${v}"><input type="number" data-k="${fd.k}" min="${fd.min}" max="${fd.max}" step="${fd.step}" value="${v}"><span class="unit">mm</span></div>`;
    if(fd.t==='mat') return `<div class="sw">${fd.none ? `<button data-k="${fd.k}" data-v="" aria-pressed="${!v}" class="none" title="${fd.none}">–</button>` : ''}${Object.keys(T.MATERIALS).map(m=>`<button data-k="${fd.k}" data-v="${m}" aria-pressed="${v===m}" title="${T.MATERIALS[m].n}" style="background:${T.MATERIALS[m].c}"></button>`).join('')}<label class="custom" title="Any colour"><input type="color" data-k="${fd.k}" value="${T.colour(v||'#cccccc')}"></label></div><div class="matname">${esc(v ? T.matName(v) : fd.none)}</div>`;
    return '';
  }
  function stepHTML(){
    const st=T.STEPS[S.step], L=layer(st), blocked=st.needs && !st.needs(S.spec);
    const kindK=st.kind, off=kindK && L[kindK]==='none';
    const fields=st.fields.filter(fd=>!blocked && (!off || fd.k===kindK) && (!fd.when || fd.when(L)));
    return `<h2>${S.step+1}. ${st.title}</h2>${blocked ? '<p class="meta">Choose a panel shape first (step 3).</p>' : ''}
      ${fields.map(fd=>`<div class="f" data-step="${S.step}"><label>${fd.label}</label>${field(st, fd, L)}</div>`).join('')}`;
  }
  function stepsBar(){
    return T.STEPS.map((st, i)=>{ const m=S.target ? (T.sig(S.spec, st.key)===T.sig(S.target.spec, st.key) ? ' match' : ' miss') : '', ch=S.base && T.sig(S.spec, st.key)!==T.sig(S.base.spec, st.key) ? ' changed' : '';
      return `<button data-step="${i}" class="${i===S.step ? 'on' : ''}${m}${ch}" title="${st.title}">${i+1} ${st.short||st.title}</button>`; }).join('');
  }
  function rulesHTML(){
    const r=T.check(S.spec), bad=r.filter(x=>!x.ok), must=bad.filter(x=>x.level==='must').length;
    return `<h3>Rules · ${must ? `<span class="bad">${must} must broken</span>` : '<span class="ok">every must holds</span>'}${bad.length-must ? ` · ${bad.length-must} good to have missed` : ''}</h3>
      <ul class="rules">${r.map(x=>`<li class="${x.ok ? 'ok' : x.level}"><span class="dot"></span><div><b>${esc(x.text)}</b>${x.ok ? '' : `<div class="why">${esc(x.why)}</div>`}<div class="src">${x.level} · ${esc(x.src)}</div></div></li>`).join('')}</ul>`;
  }
  function flat(o, pre='', out={}){ Object.keys(o).forEach(k=>{ const v=o[k], p=pre ? pre+'.'+k : k; if(v && typeof v==='object') flat(v, p, out); else out[p]=v; }); return out; }
  function changesHTML(){
    if(!S.base) return '';
    const a=flat(S.base.spec), b=flat(S.spec), diff=Object.keys(b).filter(k=>String(a[k])!==String(b[k]));
    const show=(v, k)=>v===true ? 'on' : v===false ? 'off' : v==='' ? 'none' : (/material|top|Mat$/.test(k) && T.MATERIALS[v] ? T.MATERIALS[v].n : v);
    return `<h3>Changed from ${S.base.id} (made by ${esc(S.base.by)})</h3>${diff.length ? `<ul class="diff">${diff.slice(0, 40).map(k=>`<li><span>${esc(k.replace('.', ' · '))}</span> ${esc(show(a[k], k))} → <b>${esc(show(b[k], k))}</b></li>`).join('')}</ul>` : '<p class="meta">Nothing yet. Every change you make shows here.</p>'}`;
  }
  // what the last Fit to a wall did, in the form's words
  function fittedHTML(){
    const f=S.fit; if(!f) return '';
    return `<h3>Fitted from ${f.from.w} × ${f.from.h} to ${f.to.w} × ${f.to.h}</h3>
      ${f.notes.map(n=>`<p class="note">${esc(n)}</p>`).join('')}${f.broken.length ? `<p class="bad">Still broken: ${esc(f.broken.join(', '))}. Fix it by hand.</p>` : ''}
      <ul class="diff">${f.changes.filter(c=>!/^wall\.(w|h)$/.test(c.path)).map(c=>`<li>${esc(c.text)}</li>`).join('')}</ul>`;
  }
  function render(){
    $('#view').innerHTML=draw(S.spec);
    $('#steps').innerHTML=stepsBar();
    $('#step').innerHTML=stepHTML();
    $('#rules').innerHTML=rulesHTML();
    $('#changes').innerHTML=changesHTML();
    $('#fitted').innerHTML=fittedHTML();
    const m=S.mode==='replicate' ? `Replicating ${S.target.id}` : S.mode==='revise' ? (S.base.by==='you' ? `Revising your wall: ${S.base.id}` : `Revising ${S.base.id}, Claude's reading of it`) : S.name ? `Your wall: ${S.name}` : 'A blank wall';
    $('#mode').textContent=m+` · ${S.spec.wall.w} × ${S.spec.wall.h} mm`;
    if(document.activeElement!==$('#name')) $('#name').value=S.name;
    const tg=$('#target');
    if(S.target){ const n=T.STEPS.filter(st=>T.sig(S.spec, st.key)===T.sig(S.target.spec, st.key)).length;
      tg.hidden=false; tg.innerHTML=`<div class="tt"><b>${S.target.id}</b> · ${n} of ${T.STEPS.length} layers match <a href="${S.target.pin}" target="_blank" rel="noopener">Open pin</a></div>${draw(S.target.spec, { thumb:true })}<div class="meta">${esc(S.target.note)}</div>`; }
    else if(S.base && S.base.photo){ tg.hidden=false; tg.innerHTML=`<div class="tt"><b>The picture</b> · Claude's reading of it is the wall</div><img src="${esc(S.base.photo)}" alt="The picture this wall was read from"><div class="meta">${esc(S.base.note||'')}</div>${(S.base.unsure||[]).length ? `<div class="meta"><b>Couldn't draw:</b> ${esc(S.base.unsure.join('; '))}</div>` : ''}`; }
    else tg.hidden=true;
    $('#back').disabled=S.step===0; $('#next').textContent=S.step===T.STEPS.length-1 ? 'Done' : 'Next';
    $('#undo').disabled=!S.undo.length;
    if(window.TVW_AFTER) try{ TVW_AFTER(); }catch(e){ console.warn('[tvwall] drag', e); }   // the handles over the drawing (js/tv_wall_drag.js)
  }

  // ---------- starts, gallery, saving
  function start(mode, ref){
    S.mode=mode; S.step=0; S.undo=[]; S.name=''; S.fit=null;
    S.base=mode==='revise' ? ref : null; S.target=mode==='replicate' ? ref : null;
    S.spec=mode==='revise' ? T.merge(T.blank(), ref.spec) : T.blank();   // a wall saved before a field existed takes its default
    $('#gallery').hidden=true; render();
  }
  const saved=()=>{ try{ return JSON.parse(localStorage.getItem(KEY)||'[]'); }catch(e){ return []; } };
  // the shared library (js/tv_wall_library.js): every wall anyone saved; walls kept only in this browser go up under your name
  let LIB=[];
  const loadLib=()=>window.SCTvLib ? SCTvLib.list().then(l=>{ if(!l) return; LIB=l;
    const local=saved(); SCTvLib.sync(local).then(r=>{ if(r && r.up){ localStorage.setItem(KEY, JSON.stringify(local)); toast(`${r.up} of your saved walls shared in the library`); SCTvLib.list().then(l2=>{ if(l2) LIB=l2; }); }
      if(r && r.held && r.held.length) toast(`Kept in this browser only: ${r.held.join(', ')} (someone else's wall has that name)`); }); }).catch(()=>{}) : null;
  loadLib();
  function gallery(mode){
    const g=$('#gallery'), mine=saved(), others=LIB.filter(r=>!mine.some(w=>w.name===r.name));
    g.innerHTML=`<div class="gh"><b>${mode==='replicate' ? 'Pick a reference to rebuild by hand' : 'Pick a wall to revise'}</b><button data-a="close">Close</button></div>
      <p class="meta">${mode==='replicate' ? 'You start blank; the reference sits beside your wall with the layers that match.' : 'Claude read these 24 from the study\'s descriptions; each loads into the same steps, and every change shows against it.'} The drawings are Claude's; Open pin shows the real picture.</p>
      ${mode==='revise' ? `<div class="fitrow">Fit what you open to a wall of <input id="gw" type="number" min="1800" max="6000" step="50" placeholder="width"> × <input id="gh" type="number" min="2400" max="3600" step="50" placeholder="height"> mm <span class="meta">(leave empty to open it at its own size)</span></div>` : ''}
      ${mode==='revise' && mine.length ? `<h3>Yours</h3><div class="grid">${mine.map((w, i)=>`<div class="card" data-mine="${i}">${w.photo ? `<div class="pair">${draw(w.spec, { thumb:true })}<img src="${esc(w.photo)}" alt=""></div>` : draw(w.spec, { thumb:true })}<div><b>${esc(w.name)}</b> · ${size(w.spec)} ${w.from ? '· from '+esc(w.from) : ''} · ${new Date(w.at).toLocaleString()} <button class="rm" data-use="${esc(w.name)}" title="Open the home on v3's canvas: the TV wall from the builder picker opens on this wall">Use in a home</button> <button class="rm" data-rm="${i}" title="Remove it: from this browser, and from the shared library if you made it">Remove</button></div></div>`).join('')}</div>` : ''}
      ${mode==='revise' && others.length ? `<h3>Everyone's</h3><div class="grid">${others.map((r, i)=>`<div class="card" data-lib="${i}">${draw(r.spec, { thumb:true })}<div><b>${esc(r.name)}</b> · ${size(r.spec)} · by ${esc(r.owner||'someone')}${r.made==='claude' ? ', read by Claude from a picture' : ''} <button class="rm" data-use="${esc(r.name)}" title="Open the home on v3's canvas: the TV wall from the builder picker opens on this wall">Use in a home</button></div></div>`).join('')}</div>` : ''}
      <h3>PD's ten: the look every wall keeps to (14 Dec 2026)</h3>
      <div class="grid">${T.REFS.filter(r=>r.ten).map(r=>`<div class="card" data-ref="${r.id}">${draw(r.spec, { thumb:true })}<div><b>${r.id}</b> · ${size(r.spec)} · ${esc(r.note)} <button class="rm" data-use="${r.id}" title="Open the home on v3's canvas: the TV wall from the builder picker opens on this wall">Use in a home</button></div></div>`).join('')}</div>
      <h3>The study's 24 (older)</h3>
      <div class="grid">${T.REFS.filter(r=>!r.ten).map(r=>`<div class="card" data-ref="${r.id}">${draw(r.spec, { thumb:true })}<div><b>${r.id}</b> · ${size(r.spec)} · ${esc(r.note)} <button class="rm" data-use="${r.id}" title="Open the home on v3's canvas: the TV wall from the builder picker opens on this wall">Use in a home</button></div></div>`).join('')}</div>`;
    g.hidden=false;
    g.onclick=e=>{ const u=e.target.closest('[data-use]');
      // into a home: v3's canvas, open in another tab on the home, opens its TV wall from the builder picker on this wall (js/tv_wall_home.js)
      if(u){ localStorage.setItem('sc.tvwall.use', JSON.stringify({ name:u.dataset.use, at:Date.now() })); toast(`${u.dataset.use}: on v3's canvas, with the home open in another tab, the TV wall from the builder picker opens on it. Or press TV wall from the builder there.`); return; }
      const rm=e.target.closest('[data-rm]');
      if(rm){ const list=saved(), w=list[+rm.dataset.rm]; if(rm.dataset.sure){ list.splice(+rm.dataset.rm, 1); localStorage.setItem(KEY, JSON.stringify(list)); if(window.SCTvLib && LIB.some(r=>r.name===w.name && r.mine)) SCTvLib.retire(w.name).then(()=>{ LIB=LIB.filter(r=>r.name!==w.name); }); gallery(mode); toast(`Removed ${w.name}`); } else { rm.dataset.sure='1'; rm.textContent='Remove for good?'; } return; }
      const c=e.target.closest('[data-ref],[data-mine],[data-lib],[data-a]'); if(!c) return; if(c.dataset.a==='close'){ g.hidden=true; return; }
      const fw=+($('#gw')||{}).value, fh=+($('#gh')||{}).value;
      if(c.dataset.ref) start(mode, T.REFS.find(r=>r.id===c.dataset.ref));
      else if(c.dataset.lib){ const r=others[+c.dataset.lib]; start('revise', { id:r.name, by:r.owner||'someone', note:r.note||'', unsure:[], photo:'', spec:r.spec }); S.name=`${r.name}, revised`; }
      else { const w=saved()[+c.dataset.mine]; start('revise', { id:w.name, by:w.by==='claude' ? 'Claude, from your picture' : 'you', note:w.note||'', unsure:w.unsure||[], photo:w.photo||'', spec:w.spec }); S.name=w.name; }
      if(fw || fh) fitTo(fw || S.spec.wall.w, fh || S.spec.wall.h); else render(); };
    const gw=$('#gw'); if(gw) [gw, $('#gh')].forEach(el=>el.onclick=e=>e.stopPropagation());
  }
  const size=sp=>`${sp.wall.w} × ${sp.wall.h} mm`;
  // a wall is kept with its size (the wall's width and height are in it) and, for one read from a picture, the picture
  function keep(rec){
    const list=saved().filter(w=>w.name!==rec.name); list.unshift({ ...rec, at:Date.now(), size:{ w:rec.spec.wall.w, h:rec.spec.wall.h } });
    if(window.SCTvLib) SCTvLib.put(rec).then(r=>{ if(r.ok){ loadLib(); toast(`${rec.name}: shared in the library`); } else toast(r.conflict ? `${rec.name} is ${r.owner}'s wall: kept in this browser; save yours under another name` : `Not shared: ${r.reason||'the library did not answer'}; kept in this browser`, 7000); });
    for(let n=Math.min(list.length, 50);n>0;n--){ try{ localStorage.setItem(KEY, JSON.stringify(list.slice(0, n))); return true; }catch(e){ /* full: drop the oldest */ } }
    return false;
  }
  function save(){
    const name=($('#name').value||'').trim() || S.name || (S.base ? S.base.id+' revised' : S.target ? S.target.id+' rebuilt' : 'My TV wall');
    const old=saved().find(w=>w.name===name)||{}, b=S.base||{};
    keep({ name, from:(S.base||S.target||{}).id||'', spec:S.spec, by:old.by||'', photo:old.photo||(b.photo||''), note:old.note||(b.note||''), unsure:old.unsure||(b.unsure||[]) });
    S.name=name; render(); toast(`Saved at ${size(S.spec)}`);
  }
  // fit the wall on screen to another wall's size, by the rulebook's fit (undo takes it back)
  function fitTo(w, h){
    const r=T.fit(S.spec, w, h); S.undo.push(T.clone(S.spec)); S.spec=r.spec; S.fit=r; render();
    toast(r.broken.length ? 'Fitted, but a must is still broken' : `Fitted to ${r.to.w} × ${r.to.h}: ${r.changes.length-2+r.notes.length} changes`);
  }
  function fitBox(){
    const b=$('#fitbox'); if(!b.hidden){ b.hidden=true; return; }
    b.innerHTML=`<b>Fit this wall to another wall</b><p class="meta">The panel, console, flanks and storage stretch or shrink with the wall; the TV, its height and the console's height stay. Pieces give way only if a must breaks. Undo takes it back.</p>
      <div class="row"><label>Width <input id="fw" type="number" min="1800" max="6000" step="50" value="${S.spec.wall.w}"></label><label>Height <input id="fh" type="number" min="2400" max="3600" step="50" value="${S.spec.wall.h}"></label><span class="unit">mm</span></div>
      <div class="nav"><button id="fitno">Cancel</button><span class="sp"></span><button id="fitgo" class="pri">Fit</button></div>`;
    b.hidden=false; $('#fw').focus(); $('#fw').select();
    $('#fitno').onclick=()=>b.hidden=true; $('#fitgo').onclick=()=>{ b.hidden=true; fitTo(+$('#fw').value, +$('#fh').value); };
    b.onkeydown=e=>{ if(e.key==='Enter') $('#fitgo').click(); if(e.key==='Escape') b.hidden=true; };
  }
  function toast(t, ms){ const el=$('#toast'); el.textContent=t; el.hidden=false; clearTimeout(toast.t); toast.t=setTimeout(()=>el.hidden=true, ms||2400); }

  // ---------- events
  // the drawing alone, for another page (v3's canvas lists the saved walls with it: js/tv_wall_home.js)
  window.TVW_DRAW=draw; window.TVW_OUTLINE=outline;
  document.addEventListener('DOMContentLoaded', ()=>{
    if(!$('#view')) return;   // not the builder's page
    $('#steps').onclick=e=>{ const b=e.target.closest('button[data-step]'); if(b){ S.step=+b.dataset.step; render(); } };
    const pick=e=>{ const el=e.target.closest('[data-k]'); if(!el) return; const st=T.STEPS[S.step];
      if(el.tagName==='BUTTON') set(st, el.dataset.k, el.dataset.v);
      else if(e.type==='change' || el.type==='range' || el.type==='color'){ if(el.type==='number' && e.type!=='change') return; set(st, el.dataset.k, el.value); } };
    $('#step').addEventListener('click', pick); $('#step').addEventListener('input', pick); $('#step').addEventListener('change', e=>{ if(e.target.type==='number') pick(e); });
    $('#back').onclick=()=>{ if(S.step>0){ S.step--; render(); } };
    $('#next').onclick=()=>{ if(S.step<T.STEPS.length-1){ S.step++; render(); } else toast('All eleven layers done. Save it, or keep revising.'); };
    $('#undo').onclick=()=>{ if(S.undo.length){ S.spec=S.undo.pop(); S.fit=null; render(); } };
    $('#fit').onclick=fitBox;
    $('#blank').onclick=()=>start('blank');
    $('#replicate').onclick=()=>gallery('replicate');
    $('#revise').onclick=()=>gallery('revise');
    $('#save').onclick=save;
    $('#copy').onclick=()=>{ navigator.clipboard.writeText(JSON.stringify({ from:(S.base||S.target||{}).id||null, spec:S.spec }, null, 2)).then(()=>toast('Copied the wall as JSON')); };
    window.TVW_UI={ S, draw, start, render, keep, saved, toast, fitTo };
    const q=new URLSearchParams(location.search), r=T.REFS.find(x=>x.id===(q.get('revise')||q.get('replicate')));
    if(r) start(q.get('revise') ? 'revise' : 'replicate', r); else render();
  });
})();
