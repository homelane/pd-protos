/* ===================== SpaceCraft: the wardrobe builder (wardrobe.html) =====================
   PD, 14 Dec 2026: "let's start with the other rooms, starting with wardrobes", then his ten photos: "For wardrobes, it's
   less about being able to create manually, but being able to serve the different fronts and facades with different colour
   combinations is what we will need as a capability."
   - Pick one of PD's ten along the top (Claude's reading of his photos, js/wardrobe_rules.js TEN).
   - Serve it: the row of facades under the drawing is the same wardrobe in each front (laminate, acrylic, PU shaker, membrane
     grooves, flutes, cane, a band, a chevron, shapes, a mosaic, glass, a glass centre, a mirror end), and the row of colours is
     it in each colour combination (WDW.COMBOS). One that breaks a must is shown greyed with the rule.
   - Or change it by hand: click a part on the drawing (the wardrobe, a box, the loft, the open end, the dresser, a handle) and
     its choices open on the right; drag the run's sides, the top of the boxes or the loft, the open end's side, a bar handle.
     A drag that would break a must stops at the last size that holds and names the rule.
   - One change, one Undo. Saved in this browser (sc.wardrobe.saved) until it has a shared library and lays into a home. */
(function(){
  const D=window.WDW; if(!D) return;
  const $=q=>document.querySelector(q), esc=s=>String(s==null ? '' : s).replace(/[&<>"]/g, c=>({ '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;' })[c]);
  const KEY='sc.wardrobe.saved', NS='http://www.w3.org/2000/svg';
  const S={ spec:D.clone(D.TEN[0].spec), from:D.TEN[0], undo:[], part:'run', name:'', note:'', combo:'', facade:'' };
  const shade=(hex, k)=>{ const n=parseInt(String(hex).slice(1), 16), f=v=>Math.max(0, Math.min(255, Math.round(v*k))); return '#'+[n>>16, (n>>8)&255, n&255].map(f).map(v=>v.toString(16).padStart(2, '0')).join(''); };
  const col=m=>D.colour(m), LED='#ffd27a', METAL=m=>D.METAL[m]||col(m)||D.METAL.champagne;
  const CLOTHES=['#8c6f5a', '#5e6f80', '#b79d7d', '#7a5a5a', '#d8cfc0', '#4b4f55'];

  // ---------- the drawing: the wall as one faces it, x from its left, y up from the floor (mm)
  function draw(s, opt={}){
    const g=D.geo(s), W=g.W, H=g.H, Y=y=>(H-y).toFixed(1), id='w'+Math.random().toString(36).slice(2, 8), o=[], defs=[];
    const R=(b, fill, extra='')=>`<rect x="${b.x0.toFixed(1)}" y="${Y(b.y1)}" width="${Math.max(0, b.x1-b.x0).toFixed(1)}" height="${Math.max(0, b.y1-b.y0).toFixed(1)}" fill="${fill}" ${extra}/>`;
    const fc=col(s.front.shade), sec=col(s.front.second), metal=METAL(s.handle.metal), r=g.run, fw=s.frame.on ? +s.frame.w : 0;
    let clipN=0; const clip=b=>{ const c=id+'c'+(clipN++); defs.push(`<clipPath id="${c}"><rect x="${b.x0}" y="${Y(b.y1)}" width="${b.x1-b.x0}" height="${b.y1-b.y0}"/></clipPath>`); return c; };
    defs.push(`<pattern id="${id}cane" width="22" height="22" patternUnits="userSpaceOnUse"><rect width="22" height="22" fill="${col('cane')}"/><circle cx="11" cy="11" r="5.5" fill="#7a5a32" opacity=".55"/><path d="M0 11h22M11 0v22" stroke="#b8945a" stroke-width="2"/></pattern>`);
    defs.push(`<linearGradient id="${id}mir" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#eef2f3"/><stop offset=".42" stop-color="#c6ced2"/><stop offset=".5" stop-color="#f2f5f6"/><stop offset="1" stop-color="#b3bdc2"/></linearGradient>`);
    // the room
    o.push(`<rect x="-400" y="0" width="${W+800}" height="${H}" fill="${shade(col(s.wall.material), 0.97)}"/><rect x="0" y="0" width="${W}" height="${H}" fill="${col(s.wall.material)}"/>`);
    o.push(`<rect x="-400" y="${H}" width="${W+800}" height="40" fill="#d6cdbf"/>`);
    if(g.crown) o.push(R(g.crown, shade(col(s.wall.material), 1.06))+R({ ...g.crown, y1:g.crown.y0+22 }, shade(col(s.wall.material), 0.86)));
    // the frame round it, its rail, and the carcass behind the fronts (shows in the gaps)
    if(g.frame){ const fm=col(s.frame.mat); o.push(R({ x0:r.x0, x1:r.x0+fw, y0:0, y1:g.top }, fm), R({ x0:r.x1-fw, x1:r.x1, y0:0, y1:g.top }, fm), R({ x0:r.x0, x1:r.x1, y0:g.top-fw, y1:g.top }, fm)); if(g.rail) o.push(R(g.rail, fm)); }
    o.push(R({ x0:r.x0+fw, x1:r.x1-fw, y0:100, y1:g.loft ? g.loft.y1 : r.y1 }, shade(fc, 0.45)));
    // the plinth, set back; its light
    const pl=s.run.plinth ? col(s.run.plinth) : shade(fc, 0.6); o.push(R({ x0:r.x0+fw+(s.run.plinth ? 0 : 15), x1:r.x1-fw-(s.run.plinth ? 0 : 15), y0:0, y1:100 }, pl));
    if(s.light.plinth) o.push(R({ x0:r.x0+fw+30, x1:r.x1-fw-30, y0:0, y1:50 }, LED, 'opacity=".4"'));
    // an open end: shelves (and drawers under), or a lit mirror niche
    g.ends.forEach(e=>{
      const ec=s.ends.shade ? col(s.ends.shade) : fc;
      if(s.ends.kind==='mirror'){ o.push(R(e, shade(col(s.wall.material), 0.92))); const m={ x0:e.x0+70, x1:e.x1-70, y0:e.y0+20, y1:e.y1-60 };
        if(s.light.open) o.push(R({ x0:m.x0-30, x1:m.x1+30, y0:m.y0, y1:m.y1+30 }, LED, 'opacity=".55"'));
        o.push(R({ x0:m.x0-14, x1:m.x1+14, y0:m.y0, y1:m.y1+14 }, '#2f3134'), R(m, `url(#${id}mir)`)); return; }
      o.push(R(e, shade(ec, 0.95))); const dn=+s.ends.drawers||0, dh=180, ins={ x0:e.x0+18, x1:e.x1-18, y0:e.y0+dn*dh+18, y1:e.y1-18 };
      for(let k=0;k<dn;k++){ const b={ x0:e.x0+3, x1:e.x1-3, y0:e.y0+k*dh+3, y1:e.y0+(k+1)*dh-3 }; o.push(R(b, ec), R({ x0:(b.x0+b.x1)/2-50, x1:(b.x0+b.x1)/2+50, y0:b.y1-40, y1:b.y1-30 }, metal)); }
      o.push(R(ins, shade(ec, 0.72))); const n=Math.max(2, +s.ends.shelves||4);
      for(let k=1;k<n;k++){ const y=ins.y0+(ins.y1-ins.y0)*k/n; o.push(R({ x0:ins.x0, x1:ins.x1, y0:y-9, y1:y+9 }, shade(ec, 1.02))); if(s.light.open) o.push(R({ x0:ins.x0+10, x1:ins.x1-10, y0:y-60, y1:y-9 }, LED, 'opacity=".35"')); }
      if(s.light.open) o.push(R({ x0:ins.x0+10, x1:ins.x1-10, y0:ins.y1-60, y1:ins.y1 }, LED, 'opacity=".35"'));
      const it=(ins.x0+ins.x1)/2, sh=(ins.y1-ins.y0)/n; o.push(`<ellipse cx="${it}" cy="${Y(ins.y0+sh*(n-1)+60)}" rx="55" ry="60" fill="#e9e4da"/><rect x="${it-22}" y="${Y(ins.y0+sh*(n-1)+150)}" width="44" height="40" fill="#6b8f5a"/>`);
    });
    // the inside seen through glass: shelves, a rail of clothes, drawers, lit
    const inside=(b, G, lit)=>{ const ic=col(s.front.inside), q=[]; q.push(R(b, lit ? shade(ic, 1.18) : shade(ic, 0.62)));
      const h=b.y1-b.y0, sh=[b.y1-h*0.14, b.y1-h*0.27], rail=b.y1-h*0.31, dr=b.y0+h*0.24;
      sh.forEach(y=>{ q.push(R({ ...b, y0:y-10, y1:y+10 }, shade(ic, 1.05))); if(lit) q.push(R({ x0:b.x0+12, x1:b.x1-12, y0:y-24, y1:y-10 }, LED)); q.push(R({ x0:b.x0+40, x1:b.x0+40+Math.min(260, (b.x1-b.x0)*0.5), y0:y+10, y1:y+120 }, shade(ic, 0.75))); });
      q.push(R({ ...b, y0:rail-6, y1:rail+6 }, '#9a9a9a')); const cl=Math.min(700, h*0.36);
      for(let x=b.x0+45, k=0;x<b.x1-40;x+=62, k++) q.push(`<path d="M${x} ${Y(rail)} l-28 55 l2 ${cl-60} l52 0 l2 -${cl-60} l-28 -55z" fill="${CLOTHES[(k+Math.round(b.x0/97))%CLOTHES.length]}"/>`);
      for(let k=0;k<3;k++){ const y0=b.y0+k*(dr-b.y0)/3; q.push(R({ x0:b.x0+6, x1:b.x1-6, y0:y0+4, y1:y0+(dr-b.y0)/3-4 }, shade(ic, 0.9))); }
      if(lit) q.push(R({ x0:b.x0+12, x1:b.x1-12, y0:dr, y1:dr+14 }, LED, 'opacity=".9"'));
      q.push(R(b, G.c, `opacity="${(1-G.see).toFixed(2)}"`));
      if(G.ribs) for(let x=b.x0+6;x<b.x1;x+=20) q.push(`<rect x="${x}" y="${Y(b.y1)}" width="5" height="${h}" fill="#fff" opacity=".22"/><rect x="${x+9}" y="${Y(b.y1)}" width="3" height="${h}" fill="#000" opacity=".12"/>`);
      return q.join(''); };
    // a board front's pattern, in its box's coordinates (so a motif runs across a pair of doors)
    const pattern=(d, b, F, box)=>{ const P=F.pattern, c=col(F.shade), w=b.x1-b.x0, h=b.y1-b.y0, q=[], B=box||b, bw=B.x1-B.x0, bh=B.y1-B.y0;
      if(P==='grooves'){ const n=Math.max(1, +s.front.grooveN||3); for(let k=1;k<=n;k++){ const y=b.y0+h*k/(n+1); q.push(R({ ...b, y0:y-4, y1:y+4 }, shade(c, 0.72))); } }
      if(P==='shaker'){ const m=Math.min(90, w*0.14); q.push(`<rect x="${b.x0+m}" y="${Y(b.y1-m)}" width="${w-2*m}" height="${h-2*m}" fill="none" stroke="${shade(c, 0.7)}" stroke-width="10"/><rect x="${b.x0+m+10}" y="${Y(b.y1-m-10)}" width="${w-2*m-20}" height="${h-2*m-20}" fill="none" stroke="${shade(c, 1.12)}" stroke-width="6"/>`); }
      if(P==='flutes') for(let x=b.x0+12;x<b.x1-8;x+=30) q.push(`<rect x="${x}" y="${Y(b.y1)}" width="7" height="${h}" fill="${shade(c, 0.8)}"/><rect x="${x+8}" y="${Y(b.y1)}" width="4" height="${h}" fill="${shade(c, 1.1)}"/>`);
      if(P==='cane'){ const m=Math.max(55, w*0.12), inn={ x0:b.x0+m, x1:b.x1-m, y0:b.y0+m*1.3, y1:b.y1-m*1.3 }, rx=s.front.cane==='capsule' ? (inn.x1-inn.x0)/2 : 0;
        q.push(`<rect x="${inn.x0-14}" y="${Y(inn.y1+14)}" width="${inn.x1-inn.x0+28}" height="${inn.y1-inn.y0+28}" rx="${rx ? rx+14 : 0}" fill="${shade(c, 0.78)}"/><rect x="${inn.x0}" y="${Y(inn.y1)}" width="${inn.x1-inn.x0}" height="${inn.y1-inn.y0}" rx="${rx}" fill="url(#${id}cane)"/>`); }
      if(P==='band'){ const a=(+s.front.bandAt||1100)-(+s.front.bandH||300)/2, z=a+(+s.front.bandH||300); q.push(R({ ...b, y0:Math.max(b.y0, a), y1:Math.min(b.y1, z) }, sec));
        if(['walnut', 'oak', 'teak'].includes(s.front.second)) for(let y=Math.max(b.y0, a)+20;y<Math.min(b.y1, z);y+=26) q.push(R({ ...b, y0:y, y1:y+3 }, shade(sec, 0.86))); }
      if(P==='split'){ const at=+s.front.splitAt||1000, rise=s.front.split==='chevron' ? +s.front.rise||0 : 0, xm=(B.x0+B.x1)/2, yAt=x=>at+rise*Math.abs(x-xm)/(bw/2);
        const pts=`${b.x0} ${Y(b.y0)} ${b.x0} ${Y(yAt(b.x0))} ${b.x0<xm && b.x1>xm ? `${xm} ${Y(at)} ` : ''}${b.x1} ${Y(yAt(b.x1))} ${b.x1} ${Y(b.y0)}`;
        q.push(`<polygon points="${pts}" fill="${sec}"/><polyline points="${b.x0} ${Y(yAt(b.x0))} ${b.x0<xm && b.x1>xm ? `${xm} ${Y(at)} ` : ''}${b.x1} ${Y(yAt(b.x1))}" fill="none" stroke="${shade(sec, 0.7)}" stroke-width="4"/>`);
        if(s.front.tex==='flutes'){ const cp=id+'s'+(clipN++); defs.push(`<clipPath id="${cp}"><polygon points="${pts}"/></clipPath>`); q.push(`<g clip-path="url(#${cp})">`); for(let x=b.x0+10;x<b.x1;x+=22) q.push(`<rect x="${x}" y="${Y(b.y1)}" width="5" height="${h}" fill="${shade(sec, 0.85)}"/>`); q.push('</g>'); } }
      if(P==='shapes'){ const sc=sec, k=(box ? box.i : 0)%3;
        if(k===0){ const xa=B.x0+bw*0.2, xb=B.x1-bw*0.2, rr=(xb-xa)/2, yt=B.y0+bh*0.52; q.push(`<path d="M${xa} ${Y(B.y0)} L${xa} ${Y(yt)} A${rr} ${rr} 0 0 1 ${xb} ${Y(yt)} L${xb} ${Y(B.y0)}Z" fill="${sc}"/><path d="M${B.x0} ${Y(B.y1)} L${B.x0+bw*0.2} ${Y(B.y1)} A${bw*0.2} ${bw*0.2} 0 0 1 ${B.x0} ${Y(B.y1-bw*0.2)}Z" fill="${sc}"/>`); }
        if(k===1){ const xa=B.x0+bw*0.24, xb=B.x1-bw*0.24, rr=(xb-xa)/2, yb=B.y1-bh*0.48; q.push(`<path d="M${xa} ${Y(B.y1)} L${xa} ${Y(yb)} A${rr} ${rr} 0 0 0 ${xb} ${Y(yb)} L${xb} ${Y(B.y1)}Z" fill="${sc}"/><path d="M${B.x0+bw*0.05} ${Y(B.y0)} A${bw*0.2} ${bw*0.2} 0 0 1 ${B.x0+bw*0.45} ${Y(B.y0)}Z" fill="${sc}"/>`); }
        if(k===2){ q.push(`<path d="M${B.x1-bw*0.5} ${Y(B.y0)} A${bw*0.25} ${bw*0.25} 0 0 1 ${B.x1} ${Y(B.y0)}Z" fill="${sc}"/><path d="M${B.x0} ${Y(B.y1-bh*0.25)} A${bw*0.22} ${bw*0.22} 0 0 1 ${B.x0} ${Y(B.y1-bh*0.25-bw*0.44)}Z" fill="${sc}"/>`); } }
      if(P==='mosaic'){ const im=METAL(s.front.inlay), A=[[B.x0+bw*0.38, B.y1], [B.x1, B.y1], [B.x1, B.y0+bh*0.42]], Bq=[[B.x0, B.y0], [B.x0+bw*0.62, B.y0], [B.x0, B.y0+bh*0.46]];
        const poly=p=>p.map(([x, y])=>`${x} ${Y(y)}`).join(' ');
        q.push(`<polygon points="${poly(A)}" fill="${sec}"/><polygon points="${poly(Bq)}" fill="${sec}"/>`);
        [[A[0], A[2]], [Bq[1], Bq[2]], [[B.x0, B.y0+bh*0.7], [B.x0+bw*0.7, B.y1]]].forEach(([p, q2])=>q.push(`<line x1="${p[0]}" y1="${Y(p[1])}" x2="${q2[0]}" y2="${Y(q2[1])}" stroke="${im}" stroke-width="12"/>`)); }
      return q.join(''); };
    // the handle on a door: its opening edge (a shutter opens away from its hinge; a sliding door is pulled at its edges)
    const handle=(d, b, k)=>{ const q=[], at=+s.handle.at||1050, L=+s.handle.len||600, m=METAL(s.handle.metal);
      if(k==='push') return '';
      if(d.kind==='drawer'){ if(k==='edge') return R({ x0:(b.x0+b.x1)/2-90, x1:(b.x0+b.x1)/2+90, y0:b.y1-34, y1:b.y1-20 }, '#26272a'); return R({ x0:(b.x0+b.x1)/2-110, x1:(b.x0+b.x1)/2+110, y0:b.y1-48, y1:b.y1-36 }, k==='profile' ? m : m, 'rx="5"'); }
      const pair=d.kind==='shutter' && d.of===2, one=s.handle.one && pair && k==='bar';
      if(one){ if(d.k===0){ const x=b.x1+1.5; q.push(`<rect x="${x-13}" y="${Y(Math.min(b.y1-40, at+L/2))}" width="26" height="${Math.min(L, b.y1-b.y0-80)}" rx="6" fill="${m}"/>`); } return q.join(''); }
      const xs=d.kind==='slide' ? [b.x0+45, b.x1-45] : [d.hinge==='L' ? b.x1-36 : b.x0+36];
      xs.forEach(x=>{ const out=x>(b.x0+b.x1)/2;
        if(k==='profile') q.push(R({ x0:out ? b.x1-16 : b.x0, x1:out ? b.x1 : b.x0+16, y0:b.y0, y1:b.y1 }, m));
        else if(k==='gprofile') q.push(R({ x0:out ? b.x1-22 : b.x0, x1:out ? b.x1 : b.x0+22, y0:b.y0, y1:b.y1 }, shade(d.front.type==='glass' || d.front.type==='mirror' ? '#9a9a9a' : col(d.front.shade), 0.55)));
        else if(k==='bar'){ const len=d.kind==='slide' ? Math.min(L, 320) : Math.min(L, b.y1-b.y0-80); q.push(`<rect x="${x-9}" y="${Y(Math.min(b.y1-40, at+len/2))}" width="18" height="${len}" rx="8" fill="${m}"/>`); if(d.kind==='slide' && L<=400) q.push(`<rect x="${x-26}" y="${Y(at+len/2+20)}" width="52" height="${len+40}" rx="6" fill="none" stroke="${m}" stroke-width="7"/>`); }
        else if(k==='knob') q.push(`<circle cx="${x}" cy="${Y(at)}" r="22" fill="${m}"/>`);
        else if(k==='edge') q.push(R({ x0:out ? b.x1-14 : b.x0, x1:out ? b.x1 : b.x0+14, y0:at-60, y1:at+60 }, '#26272a')); });
      return q.join(''); };
    // each door: its front (inside seen through glass, mirror, or a board with its pattern), pinstripes, its handle
    const gap=3, firstDoor=g.doors.find(d=>d.kind==='shutter' || d.kind==='slide');
    g.doors.forEach(d=>{
      const b={ x0:d.x0+gap/2, x1:d.x1-gap/2, y0:d.y0+gap/2, y1:d.y1-gap/2 }, F=d.front, box=g.boxes[d.box];
      if(d.kind==='open'){ const ic=col(F.shade); o.push(R(b, shade(ic, 0.7))); for(let k=1;k<5;k++){ const y=b.y0+(b.y1-b.y0)*k/5; o.push(R({ ...b, y0:y-9, y1:y+9 }, shade(ic, 0.98))); if(s.light.open) o.push(R({ x0:b.x0+10, x1:b.x1-10, y0:y-50, y1:y-9 }, LED, 'opacity=".4"')); } return; }
      if(F.type==='mirror'){ o.push(R(b, `url(#${id}mir)`)); }
      else if(F.type==='glass'){ const G=D.GLASSES[F.glass]||D.GLASSES.clear, fm=METAL(s.front.frame), fwd=28, inn={ x0:b.x0+fwd, x1:b.x1-fwd, y0:b.y0+fwd, y1:b.y1-fwd };
        o.push(R(b, fm)); o.push(inside(inn, G, s.light.glass && G.see>0)); }
      else { o.push(R(b, col(F.shade))); const cp=clip(b); o.push(`<g clip-path="url(#${cp})">${pattern(d, b, F, d.kind==='drawer' ? null : box)}${s.lines.on && d===firstDoor ? (()=>{ let t=''; const n=+s.lines.n||8; for(let k=0;k<n;k++){ const x=b.x0+(b.x1-b.x0)*0.15+k*26; t+=R({ x0:x, x1:x+6, y0:b.y0+60, y1:b.y1-40 }, col(s.lines.mat)); } if(F.pattern==='band'){ const a=(+s.front.bandAt)-(+s.front.bandH)/2; t+=R({ ...b, y0:a, y1:a+(+s.front.bandH) }, sec); } return t; })() : ''}</g>`);
        if(D.FRONTS[F.type] && D.FRONTS[F.type].gloss) o.push(`<path d="M${b.x0} ${Y(b.y0+(b.y1-b.y0)*0.3)} L${b.x0+(b.x1-b.x0)*0.6} ${Y(b.y1)} L${b.x0+(b.x1-b.x0)*0.82} ${Y(b.y1)} L${b.x0} ${Y(b.y0+(b.y1-b.y0)*0.55)}Z" fill="#fff" opacity=".16"/>`);
        if(D.FRONTS[F.type] && D.FRONTS[F.type].satin) o.push(R({ ...b, y0:b.y1-(b.y1-b.y0)*0.4 }, '#fff', 'opacity=".05"')); }
      o.push(handle(d, b, F.handle));
    });
    // the loft: lined up over each door; its own shade and pattern; glass carried up when the doors go to the ceiling
    g.lofts.forEach((q0, i)=>{ const b={ x0:q0.x0+1.5, x1:q0.x1-1.5, y0:q0.y0+3, y1:q0.y1-1.5 }, under=g.doors.find(d=>Math.abs(d.x0-q0.x0)<2 && d.kind!=='drawer') || {};
      const lf=s.run.full && under.front && ['glass', 'mirror'].includes(under.front.type) ? under.front : null;
      if(lf && lf.type==='glass'){ const G=D.GLASSES[lf.glass]||D.GLASSES.clear, inn={ x0:b.x0+28, x1:b.x1-28, y0:b.y0+28, y1:b.y1-28 }; o.push(R(b, METAL(s.front.frame)), R(inn, s.light.glass ? shade(col(s.front.inside), 1.1) : shade(col(s.front.inside), 0.6)));
        o.push(R({ x0:inn.x0+20, x1:inn.x1-20, y0:inn.y0+20, y1:inn.y0+(inn.y1-inn.y0)*0.55 }, shade(col(s.front.inside), 0.7)), R(inn, G.c, `opacity="${(1-G.see).toFixed(2)}"`)); if(s.light.glass) o.push(R({ ...inn, y0:inn.y1-14 }, LED)); return; }
      const lc=s.loft.shade ? col(s.loft.shade) : (under.front && under.front.type!=='glass' && under.front.type!=='mirror' ? col(under.front.shade) : fc); o.push(R(b, lc));
      const P=s.loft.pattern==='same' ? s.front.pattern : s.loft.pattern, cp=clip(b), q=[];
      if(P==='flutes') for(let x=b.x0+12;x<b.x1-8;x+=30) q.push(`<rect x="${x}" y="${Y(b.y1)}" width="7" height="${b.y1-b.y0}" fill="${shade(lc, 0.82)}"/>`);
      if(P==='grooves') q.push(R({ ...b, y0:(b.y0+b.y1)/2-4, y1:(b.y0+b.y1)/2+4 }, shade(lc, 0.72)));
      if(P==='shaker'){ const m=Math.min(70, (b.x1-b.x0)*0.12); q.push(`<rect x="${b.x0+m}" y="${Y(b.y1-m)}" width="${b.x1-b.x0-2*m}" height="${b.y1-b.y0-2*m}" fill="none" stroke="${shade(lc, 0.7)}" stroke-width="10"/>`); }
      if(P==='inlay') q.push(`<line x1="${b.x0+(b.x1-b.x0)*0.25}" y1="${Y(b.y0)}" x2="${b.x0+(b.x1-b.x0)*0.75}" y2="${Y(b.y1)}" stroke="${METAL(s.front.inlay)}" stroke-width="12"/>`);
      if(P==='cane'){ const m=50; q.push(`<rect x="${b.x0+m}" y="${Y(b.y1-m)}" width="${b.x1-b.x0-2*m}" height="${b.y1-b.y0-2*m}" fill="url(#${id}cane)"/>`); }
      o.push(`<g clip-path="url(#${cp})">${q.join('')}</g>`);
      if(D.FRONTS[s.front.type] && D.FRONTS[s.front.type].gloss || s.loft.shade==='ivory') o.push(`<ellipse cx="${(b.x0+b.x1)/2}" cy="${Y(b.y1-60)}" rx="${(b.x1-b.x0)*0.25}" ry="60" fill="#fff" opacity=".22"/>`);
      const hk=s.handle.kind, m=METAL(s.handle.metal), right=q0.of===2 ? q0.k===0 : (q0.k===0 && under.of===2) || under.hinge==='L';
      if(hk==='bar'){ const L=Math.min(+s.handle.loftLen||220, b.y1-b.y0-60), x=right ? b.x1-36 : b.x0+36; o.push(`<rect x="${x-8}" y="${Y(b.y0+30+L)}" width="16" height="${L}" rx="7" fill="${m}"/>`); }
      else if(hk==='profile' || hk==='gprofile') o.push(R({ x0:b.x0+10, x1:b.x1-10, y0:b.y0, y1:b.y0+14 }, hk==='profile' ? m : shade(lc, 0.55)));
      else if(hk==='knob') o.push(`<circle cx="${right ? b.x1-36 : b.x0+36}" cy="${Y(b.y0+60)}" r="20" fill="${m}"/>`);
      else if(hk==='edge') o.push(R({ x0:right ? b.x1-14 : b.x0, x1:right ? b.x1 : b.x0+14, y0:b.y0+20, y1:b.y0+130 }, '#26272a'));
    });
    if(s.light.loft && g.loft) o.push(`<rect x="${g.loft.x0}" y="${Y(g.top+(s.run.crown ? 0 : 0))}" width="${g.loft.x1-g.loft.x0}" height="16" fill="${LED}"/><rect x="${g.loft.x0}" y="${Y(Math.min(H, g.top+260))}" width="${g.loft.x1-g.loft.x0}" height="${Math.min(H, g.top+260)-g.top}" fill="${LED}" opacity=".18"/>`);
    // the dresser beside: a panel to the top, a floating ledge, a mirror
    if(g.dresser){ const dz=g.dresser, pc=col(s.dresser.mat || (s.frame.on ? s.frame.mat : s.front.shade)), top=g.top, cx=(dz.x0+dz.x1)/2, mw=Math.min(560, (dz.x1-dz.x0)*0.55);
      o.push(R({ ...dz, y0:0, y1:top }, shade(pc, 0.96)));
      for(let x=dz.x0+40;x<dz.x1;x+=120) o.push(R({ x0:x, x1:x+3, y0:0, y1:top }, shade(pc, 0.9)));
      o.push(R({ x0:dz.x0+40, x1:dz.x1-40, y0:720, y1:770 }, shade(pc, 1.05)), R({ x0:dz.x0+40, x1:dz.x1-40, y0:700, y1:720 }, shade(pc, 0.7)));
      const mh=Math.min(1000, top-1000), my=800+80+mh/2;
      if(s.dresser.mirror==='round') o.push(`<circle cx="${cx}" cy="${Y(1450)}" r="${mw/2+12}" fill="${METAL('brass')}"/><circle cx="${cx}" cy="${Y(1450)}" r="${mw/2}" fill="url(#${id}mir)"/>`);
      else if(s.dresser.mirror==='rect') o.push(`<rect x="${cx-mw/2-12}" y="${Y(my+mh/2+12)}" width="${mw+24}" height="${mh+24}" fill="${METAL('brass')}"/><rect x="${cx-mw/2}" y="${Y(my+mh/2)}" width="${mw}" height="${mh}" fill="url(#${id}mir)"/>`);
      else o.push(`<rect x="${cx-mw/2-12}" y="${Y(my+mh/2+12)}" width="${mw+24}" height="${mh+24}" rx="${mw/2+12}" fill="${METAL('brass')}"/><rect x="${cx-mw/2}" y="${Y(my+mh/2)}" width="${mw}" height="${mh}" rx="${mw/2}" fill="url(#${id}mir)"/>`);
      o.push(`<ellipse cx="${dz.x0+(dz.x1-dz.x0)*0.25}" cy="${Y(850)}" rx="55" ry="85" fill="#efe8dc"/><path d="M${dz.x0+(dz.x1-dz.x0)*0.25} ${Y(930)} l-60 -260 M${dz.x0+(dz.x1-dz.x0)*0.25} ${Y(930)} l40 -280 M${dz.x0+(dz.x1-dz.x0)*0.25} ${Y(930)} l0 -300" stroke="#c8ad86" stroke-width="16" stroke-linecap="round"/>`); }
    // the dimensions
    if(!opt.thumb){ const dim=(x0, y0, x1, y1, t, v)=>`<g class="dim"><line x1="${x0}" y1="${y0}" x2="${x1}" y2="${y1}" stroke="#646363" stroke-width="3"/><text x="${v ? x0-24 : (x0+x1)/2}" y="${v ? (+y0+ +y1)/2 : y0-16}" text-anchor="${v ? 'end' : 'middle'}" font-size="56" fill="#444" font-family="Lato, Arial, sans-serif">${t}</text></g>`;
      o.push(dim(r.x0, -60, r.x1, -60, `${Math.round(r.x1-r.x0)}`));
      o.push(dim(r.x0-60, Y(0), r.x0-60, Y(r.y1), `${Math.round(r.y1)}`, 1));
      if(g.loft) o.push(dim(r.x0-60, Y(g.loft.y0), r.x0-60, Y(g.loft.y1), `loft ${Math.round(g.loft.y1-g.loft.y0)}`, 1));
      o.push(dim(0, H+130, W, H+130, `${W} wall`)); }
    const pad=opt.thumb ? 80 : 320;
    const vb=opt.thumb ? `${Math.min(0, r.x0-80)} -20 ${Math.max(W, (g.dresser ? g.dresser.x1 : r.x1)+80)-Math.min(0, r.x0-80)} ${H+80}` : `${-pad} -200 ${W+2*pad} ${H+430}`;
    return `<svg viewBox="${vb}" xmlns="${NS}" preserveAspectRatio="xMidYMid meet"><defs>${defs.join('')}</defs>${o.join('')}</svg>`;
  }

  // ---------- the parts one can pick, each with its fields
  const PARTS=[['run', 'The run'], ['front', 'Fronts'], ['handle', 'Handles'], ['loft', 'Loft'], ['frame', 'Frame'], ['lines', 'Pinstripes'], ['mirror', 'Mirror door'], ['ends', 'Open end'], ['dresser', 'Dresser'], ['light', 'Light'], ['wall', 'Wall']];

  // ---------- serving it: the same wardrobe in another facade (its shades kept), or in another colour combination
  const board=s=>!['glass', 'mirror'].includes(s.front.type);
  const fixHandle=s=>{ const ok=k=>(D.FRONTS[s.front.type].handles||[]).includes(k); if(!ok(s.handle.kind)) s.handle.kind=ok('bar') ? 'bar' : 'profile'; s.boxes=(s.boxes||[]).map(b=>b && b.handle && !ok(b.handle) ? { ...b, handle:undefined } : b); return s; };
  const plainBoxes=s=>{ s.boxes=(s.boxes||[]).map(b=>b ? { drawers:b.drawers, open:b.open, shade:b.shade, handle:b.handle } : b); return s; };
  const toBoard=(s, type, pattern, more={})=>{ if(!board(s)) s.front.shade=s.front.shade && !['offwhite', 'charcoal'].includes(s.front.shade) ? s.front.shade : 'oak'; s.front.type=type; s.front.pattern=pattern; Object.assign(s.front, more); s.mirror.on=false; return fixHandle(plainBoxes(s)); };
  const FACADES=[
    { id:'laminate', n:'Laminate, plain', f:s=>toBoard(s, 'laminate', 'plain') },
    { id:'acrylic', n:'Acrylic gloss', f:s=>toBoard(s, 'acrylic', 'plain') },
    { id:'pu-shaker', n:'PU shaker', f:s=>toBoard(s, 'pu', 'shaker') },
    { id:'membrane', n:'Membrane grooves', f:s=>toBoard(s, 'membrane', 'grooves') },
    { id:'flutes', n:'Fluted PU', f:s=>toBoard(s, 'pu', 'flutes') },
    { id:'cane', n:'Cane capsules', f:s=>toBoard(s, 'laminate', 'cane', { cane:'capsule' }) },
    { id:'band', n:'A band across', f:s=>toBoard(s, 'laminate', 'band') },
    { id:'chevron', n:'Chevron two-tone', f:s=>toBoard(s, 'laminate', 'split', { split:'chevron', tex:'flutes' }) },
    { id:'shapes', n:'Applied shapes', f:s=>toBoard(s, 'laminate', 'shapes') },
    { id:'mosaic', n:'Mosaic, inlays', f:s=>toBoard(s, 'laminate', 'mosaic') },
    { id:'glass', n:'Clear glass, lit', f:s=>{ s.front.type='glass'; s.front.glass='clear'; s.mirror.on=false; s.light.glass=true; return fixHandle(plainBoxes(s)); } },
    { id:'fluted-glass', n:'Bronze fluted glass', f:s=>{ s.front.type='glass'; s.front.glass='bronzefluted'; s.front.frame='bronze'; s.mirror.on=false; s.light.glass=true; return fixHandle(plainBoxes(s)); } },
    { id:'glass-centre', n:'A glass centre', f:s=>{ if(!board(s)) toBoard(s, 'laminate', 'plain'); const g=D.geo(s); const n=g.boxes.length, mid=Math.floor((n-1)/2); s.boxes=Array.from({ length:n }, (_, i)=>({ ...(s.boxes[i]||{}), ...(i===mid ? { type:'glass', glass:'tinted' } : {}) })); s.light.glass=true; return fixHandle(s); } },
    { id:'mirror', n:'A mirror end door', f:s=>{ if(!board(s)) toBoard(s, 'laminate', 'plain'); s.mirror.on=true; s.mirror.at=s.run.kind==='sliding' ? 'L' : 'R'; return s; } },
  ];
  const broken=s=>D.check(s).filter(r=>!r.ok && r.level==='must');
  function serveHTML(){
    const base=S.base||S.spec, row=(lab, items)=>`<div class="rowv"><span class="lab">${lab}</span>${items.join('')}</div>`;
    const fac=FACADES.map(v=>{ const t=v.f(D.clone(base)), bad=broken(t)[0]; return `<button class="v ${S.facade===v.id ? 'on' : ''}" data-facade="${v.id}" ${bad ? 'disabled' : ''} title="${esc(bad ? bad.text+': '+bad.why : v.n)}">${draw(t, { thumb:true })}${esc(v.n)}${bad ? '<div class="why">not made here</div>' : ''}</button>`; });
    const com=D.COMBOS.map(c=>{ const t=D.recolour(S.spec, c), bad=broken(t)[0]; return `<button class="v ${S.combo===c.id ? 'on' : ''}" data-combo="${c.id}" ${bad ? 'disabled' : ''} title="${esc(bad ? bad.why : c.n)}">${draw(t, { thumb:true })}${esc(c.n)}</button>`; });
    return row('Facades', fac)+row('Colours', com);
  }
  const stepOf=k=>D.STEPS.find(st=>st.key===k);
  function field(k, fd, L){
    const v=L[fd.k], on=x=>String(x)===String(v);
    if(fd.t==='choice') return `<div class="chips">${fd.opts.map(([x, n])=>`<button data-p="${k}" data-k="${fd.k}" data-v="${esc(x)}" aria-pressed="${on(x)}">${esc(n)}</button>`).join('')}</div>`;
    if(fd.t==='flags') return `<div class="chips">${fd.opts.map(([x, n])=>`<button data-p="${k}" data-k="${x}" data-flag="1" aria-pressed="${!!L[x]}">${esc(n)}</button>`).join('')}</div>`;
    if(fd.t==='num') return `<div class="row"><input type="range" data-p="${k}" data-k="${fd.k}" min="${fd.min}" max="${fd.max}" step="${fd.step}" value="${v}"><input type="number" data-p="${k}" data-k="${fd.k}" min="${fd.min}" max="${fd.max}" step="${fd.step}" value="${v}"><span class="unit">${fd.k==='doors' || fd.k==='shelves' || fd.k==='grooveN' ? '' : 'mm'}</span></div>`;
    if(fd.t==='mat') return `<div class="sw">${fd.none ? `<button data-p="${k}" data-k="${fd.k}" data-v="" aria-pressed="${!v}" class="none" title="${esc(fd.none)}">–</button>` : ''}${Object.keys(D.MATERIALS).filter(m=>!['glass', 'mirror', 'mural', 'leaf'].includes(m)).map(m=>`<button data-p="${k}" data-k="${fd.k}" data-v="${m}" aria-pressed="${v===m}" title="${esc(D.MATERIALS[m].n)}" style="background:${D.colour(m)}"></button>`).join('')}</div>`;
    return '';
  }
  function fieldsOf(k){
    const st=stepOf(k), L=S.spec[k]; if(!st) return '';
    return st.fields.filter(fd=>!fd.when || fd.when(L)).map(fd=>`<div class="f"><label>${esc(fd.label)}</label>${field(k, fd, L)}</div>`).join('');
  }
  // a box's own choices: its front (or the run's), drawers, open
  function boxHTML(i){
    const g=D.geo(S.spec), b=g.boxes[i]; if(!b) return '';
    const own=S.spec.boxes[i]||{}, k='box:'+i, L={ type:own.type||'', shade:own.shade||'', glass:own.glass||S.spec.front.glass, pattern:own.pattern||'', drawers:own.drawers||0, open:!!own.open };
    const types=[['', 'As the run']].concat(Object.keys(D.FRONTS).map(t=>[t, D.FRONTS[t].n]));
    const ch=(kk, opts)=>`<div class="chips">${opts.map(([x, n])=>`<button data-p="${k}" data-k="${kk}" data-v="${esc(x)}" aria-pressed="${String(L[kk])===String(x)}">${esc(n)}</button>`).join('')}</div>`;
    return `<h2>Box ${i+1} of ${g.boxes.length}</h2><p class="meta">${Math.round(b.x1-b.x0)} mm wide, ${b.doors} ${S.spec.run.kind==='sliding' ? 'door' : 'shutter'+(b.doors>1 ? 's' : '')}. Its own front, or the run's.</p>
      <div class="f"><label>Front</label>${ch('type', types)}</div>
      ${L.type && !['mirror', 'glass'].includes(L.type) ? `<div class="f"><label>Shade</label><div class="sw"><button data-p="${k}" data-k="shade" data-v="" class="none" aria-pressed="${!L.shade}" title="The run's shade">–</button>${Object.keys(D.MATERIALS).filter(m=>!['glass', 'mirror', 'mural', 'leaf'].includes(m)).map(m=>`<button data-p="${k}" data-k="shade" data-v="${m}" aria-pressed="${L.shade===m}" title="${esc(D.MATERIALS[m].n)}" style="background:${D.colour(m)}"></button>`).join('')}</div></div>` : ''}
      ${L.type==='glass' ? `<div class="f"><label>Glass</label>${ch('glass', Object.keys(D.GLASSES).map(x=>[x, D.GLASSES[x].n]))}</div>` : ''}
      ${S.spec.run.kind==='hinged' ? `<div class="f"><label>External drawers under the shutters</label>${ch('drawers', [[0, 'None'], [1, '1'], [2, '2'], [3, '3'], [4, '4']])}</div><div class="f"><label>Open box</label>${ch('open', [[false, 'Shutters'], [true, 'Open, with shelves']])}</div>` : ''}`;
  }

  // ---------- the panel, the rules, the words
  function render(){
    $('#view').innerHTML=draw(S.spec);
    $('#mode').textContent=`${S.from ? S.from.name : 'Your wardrobe'} · ${S.spec.run.w} mm`;
    $('#undo').disabled=!S.undo.length;
    const chips=`<div class="parts">${PARTS.map(([k, n])=>`<button data-part="${k}" class="${S.part===k ? 'on' : ''}">${n}</button>`).join('')}</div>`;
    const body=S.part.startsWith('box:') ? boxHTML(+S.part.slice(4)) : `<h2>${esc((PARTS.find(p=>p[0]===S.part)||[])[1]||'')}</h2>${fieldsOf(S.part)}`;
    $('#part').innerHTML=chips+body;
    const r=D.check(S.spec), bad=r.filter(x=>!x.ok), must=bad.filter(x=>x.level==='must').length;
    $('#rules').innerHTML=`<h3>Rules · ${must ? `<span class="bad">${must} must broken</span>` : '<span class="ok">every must holds</span>'}${bad.length-must ? ` · ${bad.length-must} to look at` : ''}</h3>
      <ul class="rules">${r.map(x=>`<li class="${x.ok ? 'ok' : x.level}"><span class="dot"></span><div><b>${esc(x.text)}</b>${x.ok ? '' : `<div class="why">${esc(x.why)}</div>`}<div class="src">${x.level} · ${esc(x.src)}</div></div></li>`).join('')}</ul>`;
    $('#words').innerHTML=`<h3>This wardrobe</h3><ul class="words">${D.describe(S.spec).map(t=>`<li>${esc(t)}</li>`).join('')}</ul>`;
    $('#serve').innerHTML=serveHTML();
    $('#starts').innerHTML=`<span class="lab">PD's ten</span>`+D.TEN.concat(saved().map(w=>({ id:'mine:'+w.name, name:w.name, spec:w.spec, mine:true }))).map(st=>`<button class="st ${S.from && S.from.id===st.id ? 'on' : ''}" data-start="${esc(st.id)}" title="${esc(st.by||'Yours, saved in this browser')}">${draw(st.spec, { thumb:true })}${esc(st.name)}</button>`).join('');
    decorate();
  }
  const commit=()=>{ S.base=null; S.facade=''; S.combo=''; };   // a change by hand makes this the wardrobe the rows serve from
  function set(k, kk, v, flag){
    S.undo.push(D.clone(S.spec)); if(S.undo.length>80) S.undo.shift(); commit();
    if(k.startsWith('box:')){ const i=+k.slice(4); while(S.spec.boxes.length<=i) S.spec.boxes.push({}); const b=S.spec.boxes[i];
      if(kk==='drawers') b.drawers=+v; else if(kk==='open') b.open=v==='true'; else b[kk]=v; if(kk==='type' && !v){ delete b.shade; delete b.glass; } }
    else { const L=S.spec[k]; if(flag) L[kk]=!L[kk]; else L[kk]=typeof L[kk]==='number' ? +v : typeof L[kk]==='boolean' ? v==='true' : v;
      if(k==='run' && kk==='kind'){ S.spec.run.D=v==='sliding' ? 600 : 560; if(v==='sliding'){ S.spec.run.w=Math.min(Math.max(S.spec.run.w, 1500), 3000); S.spec.run.slide=S.spec.run.w>2200 ? '3' : '2'; } }
      if(k==='run' && kk==='w' && S.spec.run.kind==='hinged') S.spec.run.doors=bestDoors(S.spec.run.w, S.spec.run.doors); }
    render();
  }
  // the shutter count that keeps every shutter in V3's range, nearest the one there was
  function bestDoors(w, was){ const ok=n=>{ const s=w/n; return (n%2===0 || (s>=300 && s<=600)) && (n<2 || (2*s>=700 && 2*s<=1200)); };
    for(let d=0;d<8;d++) for(const n of [was+d, was-d]) if(n>=1 && n<=8 && ok(n)) return n; return was; }

  // ---------- drag on the drawing
  let drag=null, hoverC='';
  const svg=()=>$('#view svg');
  function at(e){ const v=svg(); if(!v) return null; const m=v.getScreenCTM(); if(!m) return null; const p=v.createSVGPoint(); p.x=e.clientX; p.y=e.clientY; const q=p.matrixTransform(m.inverse()); return { x:q.x, y:S.spec.wall.h-q.y, tol:9/m.a }; }
  const snap=(v, step, base=0)=>Math.round((v-base)/step)*step+base;
  // what is under the pointer: an edge to drag, or a part to pick
  function hit(p){
    const s=S.spec, g=D.geo(s), r=g.run, t=p.tol, inY=(y0, y1)=>p.y>=y0-t && p.y<=y1+t, inX=(x0, x1)=>p.x>=x0-t && p.x<=x1+t;
    if(g.loft && Math.abs(p.y-g.loft.y1)<=t && inX(g.loft.x0, g.loft.x1)) return { edge:'loftTop', cur:'ns-resize', part:'loft' };
    if(Math.abs(p.y-r.y1)<=t && inX(r.x0, r.x1)) return { edge:'top', cur:'ns-resize', part:'run' };
    const eL=g.ends.find(e=>e.sd==='L'), eR=g.ends.find(e=>e.sd==='R');
    if(Math.abs(p.x-r.x0)<=t && inY(0, g.top)) return { edge:eL ? 'endL' : 'left', cur:'ew-resize', part:eL ? 'ends' : 'run' };
    if(Math.abs(p.x-r.x1)<=t && inY(0, g.top)) return { edge:eR ? 'endR' : 'right', cur:'ew-resize', part:eR ? 'ends' : 'run' };
    if(s.handle.kind==='bar'){ const L=+s.handle.len, a=+s.handle.at; const d=g.doors.find(d=>d.kind!=='drawer' && d.kind!=='open' && inX(d.x0, d.x1) && p.y>=a-L/2 && p.y<=a+L/2);
      if(d){ const ex=d.kind==='slide' ? [d.x0+30, d.x1-30] : [d.hinge==='L' ? d.x1-30 : d.x0+30]; if(ex.some(x=>Math.abs(p.x-x)<=Math.max(t, 20))) return { edge:'bar', cur:'ns-resize', part:'handle' }; } }
    if(g.loft && inX(g.loft.x0, g.loft.x1) && p.y>=g.loft.y0 && p.y<=g.loft.y1) return { edge:'', cur:'pointer', part:'loft' };
    const e=g.ends.find(e=>inX(e.x0, e.x1) && p.y>=e.y0 && p.y<=e.y1); if(e) return { edge:'', cur:'pointer', part:'ends' };
    const b=g.boxes.find(b=>p.x>=b.x0 && p.x<=b.x1 && p.y>=b.y0 && p.y<=b.y1); if(b) return { edge:'move', cur:'move', part:'box:'+b.i };
    if(p.x>=r.x0 && p.x<=r.x1 && p.y>=0 && p.y<=r.y1) return { edge:'move', cur:'move', part:'run' };
    if(p.y>=0 && p.y<=g.H && p.x>=0 && p.x<=g.W) return { edge:'', cur:'', part:'wall' };
    return null;
  }
  // a drag of dx, dy (mm) on the spec it started from
  function apply(s0, edge, dx, dy){
    const s=D.clone(s0), r=s.run;
    const setW=w=>{ if(r.kind==='hinged'){ r.w=Math.max(300, Math.min(4800, snap(w, 10))); r.doors=bestDoors(r.w, r.doors); } else { r.w=Math.max(1500, Math.min(3000, snap(w, 10))); r.slide=r.w>2200 ? '3' : '2'; } };
    const anchor=()=>{ if(r.at!=='left'){ const g=D.geo(s0); r.at='left'; r.x=Math.round(g.run.x0); } };   // a dragged run keeps its place from the left
    if(edge==='right'){ anchor(); setW(+s0.run.w+dx); }
    else if(edge==='left'){ anchor(); const w0=+s0.run.w; setW(w0-dx); r.x=(+r.x||0)+(w0-r.w); }
    else if(edge==='top') r.H=Math.max(1712, Math.min(2128, snap(+s0.run.H+dy, 32, 1712)));
    else if(edge==='loftTop') s.loft.h=Math.max(400, Math.min(912, snap(+s0.loft.h+dy, 32, 400)));
    else if(edge==='endR') s.ends.w=Math.max(400, Math.min(900, snap(+s0.ends.w+dx, 10)));
    else if(edge==='endL'){ anchor(); const w0=+s0.ends.w; s.ends.w=Math.max(400, Math.min(900, snap(w0-dx, 10))); r.x=(+r.x||0)+(w0-s.ends.w); }
    else if(edge==='bar') s.handle.at=Math.max(600, Math.min(1600, snap(+s0.handle.at+dy, 10)));
    else if(edge==='move'){ anchor(); r.x=snap((+r.x||0)+dx, 10); }
    return s;
  }
  const musts=s=>new Set(D.check(s).filter(r=>!r.ok && r.level==='must').map(r=>r.id));
  function down(e){
    const p=at(e); if(!p) return; const h=hit(p); if(!h){ return; }
    S.part=h.part; S.note='';
    if(h.edge) drag={ edge:h.edge, x:p.x, y:p.y, start:D.clone(S.spec), pre:musts(S.spec), moved:false };
    e.preventDefault(); render();
  }
  function move(e){
    const p=at(e); if(!p) return;
    if(!drag){ const h=hit(p), c=h ? h.cur : ''; if(c!==hoverC){ $('#view').style.cursor=c; hoverC=c; } return; }
    const dx=p.x-drag.x, dy=p.y-drag.y; if(!drag.moved && Math.hypot(dx, dy)<p.tol) return;
    const ok=s=>[...musts(s)].every(id=>drag.pre.has(id));
    let s=apply(drag.start, drag.edge, dx, dy); S.note='';
    if(!ok(s)){ let lo=0, hi=1; for(let i=0;i<14;i++){ const m=(lo+hi)/2; if(ok(apply(drag.start, drag.edge, dx*m, dy*m))) lo=m; else hi=m; }
      const bad=D.check(s).find(r=>!r.ok && r.level==='must' && !drag.pre.has(r.id)); S.note=bad ? bad.text+': '+bad.why : 'a rule'; s=apply(drag.start, drag.edge, dx*lo, dy*lo); }
    if(!drag.moved){ S.undo.push(drag.start); if(S.undo.length>80) S.undo.shift(); drag.moved=true; }
    S.spec=s; commit(); render();
  }
  function up(){ if(!drag) return; drag=null; if(S.note){ const n=S.note; setTimeout(()=>{ if(S.note===n){ S.note=''; render(); } }, 2600); } }
  // the picked part outlined, its label, and why a drag stopped
  function decorate(){
    const v=svg(); if(!v) return; const g=D.geo(S.spec), H=g.H, m=v.getScreenCTM(), k=m ? 1/m.a : 4;
    let b=null, name='';
    if(S.part==='run' || S.part==='front' || S.part==='handle' || S.part==='light'){ b=g.run; name=`The run: ${Math.round(g.run.x1-g.run.x0)} wide, ${Math.round(g.run.y1)} high, ${S.spec.run.kind==='hinged' ? S.spec.run.doors+' shutters of '+Math.round(S.spec.run.w/S.spec.run.doors) : S.spec.run.slide+' sliding doors'}`; }
    else if(S.part==='loft' && g.loft){ b=g.loft; name=`Loft: ${Math.round(g.loft.y1-g.loft.y0)} high`; }
    else if(S.part==='ends' && g.ends[0]){ b=g.ends[0]; name=`Open end: ${Math.round(b.x1-b.x0)} wide`; }
    else if(S.part.startsWith('box:')){ b=g.boxes[+S.part.slice(4)]; if(b) name=`Box ${b.i+1}: ${Math.round(b.x1-b.x0)} wide`; }
    if(!b) return;
    const el=(t, a)=>{ const n=document.createElementNS(NS, t); Object.keys(a).forEach(x=>n.setAttribute(x, a[x])); return n; }, G=el('g', { 'pointer-events':'none' });
    G.appendChild(el('rect', { x:b.x0, y:H-b.y1, width:b.x1-b.x0, height:b.y1-b.y0, fill:'none', stroke:'#284180', 'stroke-width':3*k, 'stroke-dasharray':`${8*k} ${5*k}` }));
    const fs=15*k, warn=S.note ? 'Stopped: '+S.note : '', tw=Math.max(name.length, Math.min(warn.length, 90))*fs*0.55+16*k, th=(warn ? 2 : 1)*fs*1.35+8*k, mx=Math.min(Math.max((b.x0+b.x1)/2, tw/2-200), g.W-tw/2+200), ly=Math.max(-180, H-g.top-th-14*k);
    G.appendChild(el('rect', { x:mx-tw/2, y:ly, width:tw, height:th, rx:6*k, fill:'#284180', opacity:.94 }));
    const t1=el('text', { x:mx, y:ly+fs*1.15+2*k, 'text-anchor':'middle', fill:'#fff', 'font-size':fs, 'font-family':'Lato, Arial, sans-serif', 'font-weight':700 }); t1.textContent=name; G.appendChild(t1);
    if(warn){ const t2=el('text', { x:mx, y:ly+fs*2.5+2*k, 'text-anchor':'middle', fill:'#FFC766', 'font-size':fs*0.9, 'font-family':'Lato, Arial, sans-serif' }); t2.textContent=warn.slice(0, 120); G.appendChild(t2); }
    v.appendChild(G);
  }

  // ---------- saving, in this browser for now
  const saved=()=>{ try{ return JSON.parse(localStorage.getItem(KEY)||'[]'); }catch(e){ return []; } };
  function save(){
    const name=($('#name').value||'').trim() || S.name; if(!name){ toast('Give it a name to save it by'); $('#name').focus(); return; }
    const list=saved().filter(w=>w.name!==name); list.unshift({ name, spec:S.spec, from:S.from && !S.from.mine ? S.from.id : null, at:new Date().toISOString() });
    localStorage.setItem(KEY, JSON.stringify(list.slice(0, 60))); S.name=name; S.from={ id:'mine:'+name, name, mine:true }; toast(`Saved: ${name} (in this browser)`); render();
  }
  function toast(t){ const el=$('#toast'); el.textContent=t; el.hidden=false; clearTimeout(toast.t); toast.t=setTimeout(()=>el.hidden=true, 2600); }

  document.addEventListener('DOMContentLoaded', ()=>{
    const V=$('#view');
    V.addEventListener('pointerdown', down); window.addEventListener('pointermove', move); window.addEventListener('pointerup', up);
    $('#part').addEventListener('click', e=>{ const pb=e.target.closest('[data-part]'); if(pb){ S.part=pb.dataset.part; render(); return; }
      const b=e.target.closest('button[data-p]'); if(b) set(b.dataset.p, b.dataset.k, b.dataset.v, !!b.dataset.flag); });
    $('#part').addEventListener('input', e=>{ const el=e.target; if(el.dataset && el.dataset.p && el.type==='range') set(el.dataset.p, el.dataset.k, el.value); });
    $('#part').addEventListener('change', e=>{ const el=e.target; if(el.dataset && el.dataset.p && el.type==='number') set(el.dataset.p, el.dataset.k, el.value); });
    $('#starts').addEventListener('click', e=>{ const b=e.target.closest('[data-start]'); if(!b) return; const id=b.dataset.start;
      const st=D.TEN.find(x=>x.id===id) || (id.startsWith('mine:') ? (()=>{ const w=saved().find(x=>'mine:'+x.name===id); return w ? { id, name:w.name, spec:w.spec, mine:true } : null; })() : null);
      if(!st) return; S.undo.push(D.clone(S.spec)); S.spec=D.merge(D.blank(), st.spec); commit(); S.from=st; S.name=st.mine ? st.name : ''; $('#name').value=S.name; S.part='run'; render(); });
    $('#undo').onclick=()=>{ if(S.undo.length){ S.spec=S.undo.pop(); commit(); render(); } };
    // serve: a facade on the wardrobe as it was before any facade, then the colour combination over it
    $('#serve').addEventListener('click', e=>{ const b=e.target.closest('button.v'); if(!b || b.disabled) return;
      if(!S.base) S.base=D.clone(S.spec); const prev=D.clone(S.spec);
      if(b.dataset.facade) S.facade=S.facade===b.dataset.facade ? '' : b.dataset.facade;
      if(b.dataset.combo) S.combo=S.combo===b.dataset.combo ? '' : b.dataset.combo;
      const F=FACADES.find(v=>v.id===S.facade), C=D.COMBOS.find(c=>c.id===S.combo);
      let t=F ? F.f(D.clone(S.base)) : D.clone(S.base); if(C) t=D.recolour(t, C);
      S.undo.push(prev); S.spec=t; render(); });
    $('#save').onclick=save;
    $('#copy').onclick=()=>navigator.clipboard.writeText(JSON.stringify({ from:S.from && S.from.id, spec:S.spec }, null, 2)).then(()=>toast('Copied as JSON'));
    document.addEventListener('keydown', e=>{ if(e.key==='Escape'){ S.part='run'; S.note=''; render(); } });
    window.WDW_UI={ S, draw, render, apply, hit };
    render();
  });
})();
