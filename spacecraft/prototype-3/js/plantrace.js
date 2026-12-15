/* ===================== SpaceCraft Canvas — floor-plan tracing =====================
   Upload a floor plan (PNG, JPG or the first page of a PDF) and get the home's outer boundary
   and the walls between rooms as real, editable SpaceCraft rooms. Doors and windows are not
   traced (optional rule-based guess at the end).

   How it works (all in the browser, no server):
     1. find the walls: threshold the image, keep the thick strokes (filled walls), or fill
        between double lines first (CAD-style walls), and keep only the connected wall network
        (text, dimensions and furniture drop out),
     2. read the network as horizontal and vertical wall bands, snap them onto shared wall
        centre-lines, and bridge the gaps doors and windows leave in a wall,
     3. lay a grid on those centre-lines; every cell edge is a wall or not, cells outside the home
        are found by casting rays, and connected inside cells become rooms (an L-shaped room is
        split into rectangles joined by an open edge, because SpaceCraft rooms are rectangles),
     4. scale: two clicks on a known length, or Claude reads the room sizes printed on the plan
        (it also reads the room names). Each traced room is then checked against its printed size.

   Loaded after editor.js; uses js/claude_client.js for the optional plan reading. */
(function(){
  /* =============================== detection engine =============================== */
  function toGray(img){
    const W=img.width, H=img.height, d=img.data, G=new Uint8Array(W*H);
    for(let i=0,p=0;i<W*H;i++,p+=4){ const a=d[p+3]/255, l=0.299*d[p]+0.587*d[p+1]+0.114*d[p+2]; G[i]=Math.round(l*a+255*(1-a)); }
    return G;
  }
  function otsu(G){
    const h=new Float64Array(256); for(let i=0;i<G.length;i++) h[G[i]]++;
    let sum=0; for(let i=0;i<256;i++) sum+=i*h[i];
    let sB=0,wB=0,best=-1,t=128; const N=G.length;
    for(let i=0;i<256;i++){ wB+=h[i]; if(!wB) continue; const wF=N-wB; if(!wF) break; sB+=i*h[i];
      const mB=sB/wB, mF=(sum-sB)/wF, v=wB*wF*(mB-mF)*(mB-mF); if(v>best){ best=v; t=i; } }
    return t;
  }
  function integral(M,W,H){
    const w=W+1, I=new Int32Array(w*(H+1));
    for(let y=0;y<H;y++){ let row=0; const o=(y+1)*w, po=y*w, mo=y*W; for(let x=0;x<W;x++){ row+=M[mo+x]; I[o+x+1]=I[po+x+1]+row; } }
    return I;
  }
  // square erosion / dilation with an odd kernel k, via an integral image (O(N) each)
  function erode(M,W,H,k){
    const I=integral(M,W,H), w=W+1, out=new Uint8Array(W*H), r=(k-1)>>1, kk=k*k;
    for(let y=r;y<H-r;y++){ const y0=(y-r)*w, y1=(y+r+1)*w; for(let x=r;x<W-r;x++){ if(!M[y*W+x]) continue; const x0=x-r, x1=x+r+1;
      if(I[y1+x1]-I[y0+x1]-I[y1+x0]+I[y0+x0]===kk) out[y*W+x]=1; } }
    return out;
  }
  function dilate(M,W,H,k){
    const I=integral(M,W,H), w=W+1, out=new Uint8Array(W*H), r=(k-1)>>1;
    for(let y=0;y<H;y++){ const y0=Math.max(0,y-r)*w, y1=Math.min(H,y+r+1)*w; for(let x=0;x<W;x++){ const x0=Math.max(0,x-r), x1=Math.min(W,x+r+1);
      if(I[y1+x1]-I[y0+x1]-I[y1+x0]+I[y0+x0]>0) out[y*W+x]=1; } }
    return out;
  }
  const odd = k => { k=Math.max(1,Math.round(k)); return k%2 ? k : k+1; };
  const open  = (M,W,H,k)=> dilate(erode(M,W,H,k),W,H,k);
  const close = (M,W,H,k)=> erode(dilate(M,W,H,k),W,H,k);
  function runs(M,W,H){
    const hR=new Uint16Array(W*H), vR=new Uint16Array(W*H);
    for(let y=0;y<H;y++){ const o=y*W; let x=0; while(x<W){ if(!M[o+x]){ x++; continue; } let e=x; while(e<W&&M[o+e]) e++; const L=Math.min(65535,e-x); for(let i=x;i<e;i++) hR[o+i]=L; x=e; } }
    for(let x=0;x<W;x++){ let y=0; while(y<H){ if(!M[y*W+x]){ y++; continue; } let e=y; while(e<H&&M[e*W+x]) e++; const L=Math.min(65535,e-y); for(let i=y;i<e;i++) vR[i*W+x]=L; y=e; } }
    return {hR,vR};
  }
  function components(M,W,H,conn8){
    const L=new Int32Array(W*H), q=new Int32Array(W*H), stats=[]; let n=0;
    for(let i=0;i<W*H;i++){
      if(!M[i]||L[i]) continue; n++; let qh=0,qt=0; q[qt++]=i; L[i]=n;
      let x0=W,y0=H,x1=0,y1=0,cnt=0,sx=0,sy=0;
      while(qh<qt){ const p=q[qh++], x=p%W, y=(p-x)/W; cnt++; sx+=x; sy+=y;
        if(x<x0)x0=x; if(x>x1)x1=x; if(y<y0)y0=y; if(y>y1)y1=y;
        for(let dy=-1;dy<=1;dy++) for(let dx=-1;dx<=1;dx++){ if(!dx&&!dy) continue; if(!conn8&&dx&&dy) continue;
          const nx=x+dx, ny=y+dy; if(nx<0||ny<0||nx>=W||ny>=H) continue; const np=ny*W+nx; if(M[np]&&!L[np]){ L[np]=n; q[qt++]=np; } } }
      stats.push({id:n,x0,y0,x1,y1,cnt,cx:sx/cnt,cy:sy/cnt});
    }
    return {L,stats};
  }
  // stroke width of every dark pixel = the shorter of its horizontal and vertical runs
  function strokeHist(M,hR,vR,maxS){
    const h=new Float64Array(maxS+2);
    for(let i=0;i<M.length;i++){ if(!M[i]) continue; const s=Math.min(hR[i],vR[i]); if(s<=maxS) h[s]++; }
    const sm=new Float64Array(h.length); for(let s=1;s<h.length-1;s++) sm[s]=(h[s-1]+2*h[s]+h[s+1])/4;
    return {h, sm};
  }
  // the wall thicknesses in a mask: the thinner (inner walls) and thicker (outer walls) peaks
  function wallThickness(M,W,H,minS){
    const {hR,vR}=runs(M,W,H), maxS=Math.round(Math.max(W,H)/25), {h,sm}=strokeHist(M,hR,vR,maxS);
    // compare thicknesses by wall LENGTH (pixels / thickness): a 9" outer wall has twice the ink of a
    // 4.5" inner wall per foot, and must not drown the inner-wall peak
    const len=new Float64Array(sm.length); for(let s=1;s<sm.length;s++) len[s]=sm[s]/s;
    let peak=0, ps=0, mass=0, all=0;
    for(let s=1;s<h.length;s++) all+=h[s];
    for(let s=minS;s<len.length-1;s++){ mass+=h[s]; if(len[s]>peak){ peak=len[s]; ps=s; } }
    if(!peak) return null;
    let thin=ps, thick=ps;
    for(let s=minS;s<=ps;s++) if(len[s]>=0.2*peak && len[s]>=len[s-1] && len[s]>=len[s+1]){ thin=s; break; }
    for(let s=len.length-2;s>=ps;s--) if(len[s]>=0.2*peak && len[s]>=len[s-1] && len[s]>=len[s+1]){ thick=s; break; }
    return {thin, thick, mass, all, frac:all?mass/all:0};
  }
  // gaps between two thin parallel lines that recur a lot (CAD-style hollow walls: usually one for
  // inner walls and a wider one for outer walls), smallest first; [] if none stands out
  function doubleLineGaps(D,W,H,maxGap){
    const hist=new Float64Array(maxGap+2);
    const scan=(len, at)=>{ let prevEnd=-1, prevLen=0, i=0;
      while(i<len){ if(!at(i)){ i++; continue; } let e=i; while(e<len&&at(e)) e++; const L=e-i;
        if(L<=3 && prevLen && prevLen<=3){ const g=i-prevEnd; if(g>=3&&g<=maxGap) hist[g]++; }
        prevEnd=e; prevLen=L; i=e; } };
    for(let y=0;y<H;y+=2) scan(W, x=>D[y*W+x]);
    for(let x=0;x<W;x+=2) scan(H, y=>D[y*W+x]);
    const sm=g=>hist[g-1]*0.5+hist[g]+hist[g+1]*0.5;
    let best=0; for(let g=3;g<=maxGap;g++) best=Math.max(best, sm(g));
    if(best<=Math.max(W,H)*0.6) return [];
    const peaks=[]; for(let g=3;g<=maxGap;g++){ const v=sm(g); if(v>=0.25*best && v>=sm(g-1) && v>=sm(g+1) && !peaks.some(p=>Math.abs(p-g)<=2)) peaks.push(g); }
    return peaks;
  }
  // the wall network: big connected pieces that are line-like (not filled areas). Everything
  // else that isn't a filled area stays a candidate: a wall stub standing alone between two
  // doors is kept later if it sits on one of the network's wall lines.
  // kind[id]: 1 = network, 2 = candidate, 0 = dropped
  function keepNetwork(M,W,H,thin){
    const {L,stats}=components(M,W,H,true), kind=new Uint8Array(stats.length+1);
    if(!stats.length) return {net:M, L, kind};
    const size=s=>Math.max(s.x1-s.x0+1, s.y1-s.y0+1);
    const big=stats.reduce((a,b)=> size(b)>size(a)?b:a);
    stats.forEach(s=>{ const bw=s.x1-s.x0+1, bh=s.y1-s.y0+1, fill=s.cnt/(bw*bh);
      if(fill>0.45 && Math.min(bw,bh)>6*thin) return;                 // a filled area (dark floor, legend box), not walls
      kind[s.id] = (size(s)>=0.2*size(big) && s.cnt>=0.004*big.cnt) ? 1 : 2; });
    const out=new Uint8Array(W*H); for(let i=0;i<W*H;i++) if(L[i]&&kind[L[i]]===1) out[i]=1;
    return {net:out, L, kind};
  }
  function mergeIv(iv, gap){
    iv=iv.slice().sort((p,q)=>p[0]-q[0]); const out=[];
    iv.forEach(([a,b])=>{ const l=out[out.length-1]; if(l && a-l[1]<=gap) l[1]=Math.max(l[1],b); else out.push([a,b]); });
    return out;
  }
  function cover(iv,a,b){ let c=0; for(const [x,y] of iv){ const lo=Math.max(a,x), hi=Math.min(b,y); if(hi>lo) c+=hi-lo; } return c; }
  // horizontal + vertical wall bands -> segments {pos (centre-line), a, b (extent), t (thickness)}
  function segments(M,W,H,thin,maxT){
    const {hR,vR}=runs(M,W,H), Hm=new Uint8Array(W*H), Vm=new Uint8Array(W*H), minRun=Math.max(6,2*thin);
    for(let i=0;i<W*H;i++){ if(!M[i]) continue; const h=hR[i], v=vR[i];
      if(v<=maxT && h>=minRun && h>v) Hm[i]=1; else if(h<=maxT && v>=minRun && v>h) Vm[i]=1; }
    // short stubs (a 1 ft wall beside a window) are kept, but only `long` pieces can start a wall line
    const minLen=Math.max(6, 1.6*thin), longLen=Math.max(8, 2.5*thin), segH=[], segV=[];
    components(Hm,W,H,false).stats.forEach(s=>{ const len=s.x1-s.x0+1; if(len>=minLen) segH.push({pos:s.cy+0.5, a:s.x0, b:s.x1+1, t:s.cnt/len, long:len>=longLen}); });
    components(Vm,W,H,false).stats.forEach(s=>{ const len=s.y1-s.y0+1; if(len>=minLen) segV.push({pos:s.cx+0.5, a:s.y0, b:s.y1+1, t:s.cnt/len, long:len>=longLen}); });
    return {segH, segV};
  }
  // snap collinear segments onto shared centre-lines; join pieces broken at wall junctions
  function clusterLines(segs, tol, junction){
    segs=segs.slice().sort((p,q)=>p.pos-q.pos); const lines=[];
    segs.forEach(s=>{ const L=lines[lines.length-1], w=s.b-s.a;
      if(L && Math.abs(s.pos-L.pos)<=tol){ const sw=L.sw+w; L.pos=(L.pos*L.sw+s.pos*w)/sw; L.sw=sw; L.tw+=s.t*w; L.iv.push([s.a,s.b]); L.long=L.long||s.long!==false; }
      else lines.push({pos:s.pos, sw:w, tw:s.t*w, iv:[[s.a,s.b]], long:s.long!==false}); });
    lines.forEach(L=>{ L.t=L.tw/L.sw; L.solid=mergeIv(L.iv, junction); });
    return lines.filter(L=>L.long);                               // a line made only of short bits is not a wall
  }

  /* detect(imageData, {pxPerFt}) -> { ok, rooms:[{parts:[{x0,y0,x1,y1,i0,i1,j0,j1}], open:[edges], area}], xs, ys, ... }
     All coordinates are image pixels; room rectangles run along wall centre-lines (SpaceCraft's convention). */
  // Which grey counts as "wall" varies: black CAD lines, dark-grey walls in a colour brochure (where
  // furniture, tiles and fills are lighter), light-grey walls. Trace at a few cut-offs and keep the one
  // that looks most like a wall plan (see quality()).
  function detect(img, opts){
    opts=opts||{};
    const W=img.width, H=img.height, G=toGray(img);
    const o=Math.max(60, Math.min(175, otsu(G)));
    const cuts=[o, 150, 120, 95, 75].filter((t,i,a)=> t<=o && a.indexOf(t)===i);
    let best=null;
    cuts.forEach(T=>{ const r=detectAt(G, W, H, T, opts); r.quality=r.ok ? quality(r) : -1;
      if(!best || r.quality>best.quality) best=r; });
    if(!best.ok && o<200){ const light=detectAt(G, W, H, 215, opts); if(light.ok){ light.quality=quality(light); best=light; } }
    return best;
  }
  // how wall-plan-like a trace is: real rooms (not slivers or furniture boxes), clean rectangles, and
  // one consistent family of wall thicknesses (a mask full of furniture and tile lines has a "thin
  // wall" far thinner than its thick walls)
  function quality(r){
    const A=r.rooms.reduce((t,x)=>t+x.area,0); if(!A) return -1;
    let q=0; r.rooms.forEach(x=>{ const f=x.area/A, rect=Math.max(...x.parts.map(p=>p.area))/x.area;
      q += f>=0.012 ? Math.sqrt(f)*rect : -0.06; });
    return q * Math.min(1, (r.thin/r.thick)/0.35);
  }
  function detectAt(G, W, H, T, opts){
    const D=new Uint8Array(W*H); for(let i=0;i<W*H;i++) D[i]=G[i]<T?1:0;
    // walls drawn solid -> trace the thick strokes; walls drawn as two thin lines (CAD) -> fill
    // between the lines first. Most of the dark ink being thick strokes means solid walls.
    const th0=wallThickness(D,W,H,4);
    // the clean-up kernel removes strokes thinner than it (text, furniture, dimension lines); capped so a
    // plan with thick outer walls doesn't also lose its thinner inner walls
    const filled = ()=> traceFrom(D, W, H, odd(Math.max(3, Math.min(5, (th0?th0.thin:5)*0.6))), opts, 'filled', G);
    const gaps=doubleLineGaps(D,W,H,Math.round(Math.max(W,H)/40));
    const hollow = ()=>{ let best=null;                              // inner-wall spacing, then outer-wall spacing
      [gaps[0], gaps[gaps.length-1]].filter((g,i,a)=>g && a.indexOf(g)===i).forEach(g=>{
        const r=traceFrom(close(D,W,H,odd(g+2)), W, H, odd(Math.max(3,(gaps[0]+2)*0.55)), opts, 'double-line', G);
        if(r.ok) r.quality=quality(r);
        if(r.ok && (!best || !best.ok || r.quality>best.quality)) best=r; else if(!best) best=r; });
      return best; };
    const solidFirst = th0 && th0.frac>=0.35;
    let r = solidFirst ? filled() : (gaps.length ? hollow() : filled());
    if(!r || !r.ok || r.rooms.length<3){ const alt = solidFirst ? (gaps.length ? hollow() : null) : filled();
      if(alt && alt.ok && (!r || !r.ok || alt.rooms.length>r.rooms.length)) r=alt; }
    r.threshold=T;
    return r;
  }
  function traceFrom(D0, W, H, k, opts, mode, G){
    const fail = why => ({ok:false, why, score:-1e9, rooms:[], mode});
    const Mo=open(D0,W,H,k);
    const th1=wallThickness(Mo,W,H,3); if(!th1) return fail('no walls found');
    const kn=keepNetwork(Mo,W,H,th1.thin);
    const th=wallThickness(kn.net,W,H,3); if(!th) return fail('no wall network found');
    const thin=th.thin, thick=Math.max(th.thick, thin), maxT=Math.round(1.6*thick+2);
    const tol=Math.max(2, 0.8*thin), junction=maxT+2, longLen=Math.max(8, 2.5*thin);
    // wall segments from everything that isn't a filled area; the network's own define the wall
    // lines, and a stand-alone stub (between two doors) counts when it sits on one of those lines
    const all=segments(Mo,W,H,thin,maxT);
    const compOf=(seg, horiz)=>{ const x=Math.round(horiz?(seg.a+seg.b)/2:seg.pos-0.5), y=Math.round(horiz?seg.pos-0.5:(seg.a+seg.b)/2);
      for(let d=0; d<=2; d++) for(const [dx,dy] of [[0,0],[0,d],[0,-d],[d,0],[-d,0]]){ const id=kn.L[(y+dy)*W+(x+dx)]; if(id) return id; } return 0; };
    all.segH.forEach(g=>{ g.c=compOf(g,true); g.k=kn.kind[g.c]||0; }); all.segV.forEach(g=>{ g.c=compOf(g,false); g.k=kn.kind[g.c]||0; });
    const netH=all.segH.filter(g=>g.k===1), netV=all.segV.filter(g=>g.k===1);
    const hp=clusterLines(netH,tol,junction).map(l=>l.pos), vp=clusterLines(netV,tol,junction).map(l=>l.pos);
    const wallish=g=> g.t>=0.6*thin && g.t<=1.6*thick;
    const onLine=(g,list)=>list.some(p=>Math.abs(p-g.pos)<=tol+1) && wallish(g);
    // a stand-alone piece is a wall if any of its segments sits on a network wall line; then all of it counts
    const ok=new Set(); all.segH.forEach(g=>{ if(g.k===2 && onLine(g,hp)) ok.add(g.c); }); all.segV.forEach(g=>{ if(g.k===2 && onLine(g,vp)) ok.add(g.c); });
    const segH=netH.concat(all.segH.filter(g=>g.k===2 && ok.has(g.c) && wallish(g)));
    const segV=netV.concat(all.segV.filter(g=>g.k===2 && ok.has(g.c) && wallish(g)));
    const Hl=clusterLines(segH, tol, junction), Vl=clusterLines(segV, tol, junction);
    if(Hl.length<2 || Vl.length<2) return fail('not enough straight walls');
    Hl.forEach(L=>{ L.horiz=true; }); Vl.forEach(L=>{ L.horiz=false; });
    const s=opts.pxPerFt||0;
    // gaps a door, window or slider leaves in a wall: 7 ft once the scale is known; before that, from
    // the wall thickness (two classes = 4.5" inner + 9" outer walls; one class = about 6" walls)
    const doorMax = s ? 7*s : (thick>=1.4*thin ? 16*thin : 12*thin);
    // a wall end is "anchored" when it stops at a wall running across it. When the walls at BOTH ends
    // of a gap carry on through to the other side, the gap is a corridor crossing (two parallel walls
    // with this line running into them): it stays open. Any other gap up to door size is a door or
    // window opening in this wall, and is closed.
    const anchored=(L, end, perp)=> perp.some(P=> Math.abs(P.pos-end)<=thick+2 && cover(P.solid, L.pos-thick, L.pos+thick)>0);
    const crossing=(L, end, perp)=> perp.some(P=>{ const iv=P.bridged||P.solid;   // once bridged, a window gap doesn't hide a wall
      return Math.abs(P.pos-end)<=thick+2 && cover(iv, L.pos-doorMax, L.pos-thick)>0 && cover(iv, L.pos+thick, L.pos+doorMax)>0; });
    // a gap wider than a door is still a wall when a window or slider is drawn in it: two or more thin
    // lines, or a glazing band, inside the wall's band along most of the gap (an open arch has nothing,
    // a floor-tile line is a single line, a coloured fill covers the whole band)
    const glazeMax = s ? 25*s : 3.5*doorMax;
    const glazed=(L, a, b)=>{ if(!G) return false;
      const t=Math.max(L.t, thin), lo=Math.round(L.pos-t/2-2), hi=Math.round(L.pos+t/2+2), horiz=L.horiz; let ev=0, n=0;
      // per column: two or more clearly dark thin lines (grey < 170, so lines on a grey balcony fill still
      // separate), or one glazing band (grey < 200, at least half the wall thick). Runs touching the band
      // edge belong to a fill outside the wall and don't count.
      const scan=(u, cut)=>{ let runs=0, longest=0, cur=0, start=-1;
        for(let v=lo; v<=hi+1; v++){ const x=horiz?u:v, y=horiz?v:u, dark = v<=hi && x>=0 && y>=0 && x<W && y<H && G[y*W+x]<cut;
          if(dark){ if(!cur) start=v; cur++; }
          else if(cur){ if(!((start===lo)||(v-1===hi))){ runs++; longest=Math.max(longest,cur); } cur=0; } }
        return {runs, longest}; };
      for(let u=Math.ceil(a); u<b; u++){ n++;
        if(scan(u,170).runs>=2 || scan(u,200).longest>=0.5*t) ev++; }
      return n>0 && ev/n>=0.7; };
    const bridge=(L, perp)=>{ const out=[];
      L.solid.forEach(iv=>{ const last=out[out.length-1], gap=last ? iv[0]-last[1] : 0;
        const corridor = last && crossing(L,last[1],perp) && crossing(L,iv[0],perp);
        if(last && !corridor && (gap<=doorMax || (gap<=glazeMax && glazed(L, last[1], iv[0])))) last[1]=Math.max(last[1],iv[1]);
        else out.push(iv.slice()); });
      L.bridged=out; };
    Hl.forEach(L=>bridge(L, Vl)); Vl.forEach(L=>bridge(L, Hl)); Hl.forEach(L=>bridge(L, Vl));   // H again, now seeing bridged V walls
    // a short piece touching no other wall at either end is a stray stroke (a letter, a symbol), not a wall
    const keepIv=(L, perp)=>{ L.bridged=L.bridged.filter(iv=> iv[1]-iv[0]>=1.5*doorMax || anchored(L,iv[0],perp) || anchored(L,iv[1],perp)); };
    Hl.forEach(L=>keepIv(L, Vl)); Vl.forEach(L=>keepIv(L, Hl));
    // a wall that stops short of the wall it runs into (a door right at the corner): carry its end
    // across, unless that would close a corridor crossing (same test as above). Only a door's width:
    // a wider opening at a corner is usually an open plan (living into dining) and stays open.
    const reachMax = s ? 5*s : 0.72*doorMax;
    const reach=(ends, other)=>{ ends.forEach(L=>{ L.bridged.forEach(iv=>{
      const hits=other.filter(P=>cover(P.bridged, L.pos-thick, L.pos+thick)>0).map(P=>P.pos);
      // step line by line, up to a door's width from where the wall really ends. A wall end that
      // overshoots a crossing wall by a stub's length (a drawing artefact at a junction) counts as
      // ending at that crossing wall.
      const over=longLen+thick;                                    // a stub, measured from the crossing wall's centre-line
      const overshoot=(end, dir)=> other.some(P=> (dir<0 ? P.pos>end && P.pos-end<=over : P.pos<end && end-P.pos<=over) && crossing(L, P.pos, other));
      const walk=(from, list, dir)=>{ let cur=from, first=true;
        for(const p of list){ const atCross = crossing(L, cur, other) || (first && overshoot(cur, dir)); if(atCross && crossing(L, p, other)) break; cur=p; first=false; }
        return cur; };
      iv[0]=walk(iv[0], hits.filter(p=>p<iv[0] && iv[0]-p<=reachMax).sort((a,b)=>b-a), -1);
      iv[1]=walk(iv[1], hits.filter(p=>p>iv[1] && p-iv[1]<=reachMax).sort((a,b)=>a-b), +1);
      // a window or slider running into the corner: carry the wall over it to the wall it meets, even
      // when that wall's own end is a window too (it gets carried on the next pass)
      const near=other.filter(P=>P.bridged.some(([a,b])=> Math.max(a-L.pos, L.pos-b, 0)<=glazeMax)).map(P=>P.pos);
      const far=(from, list, dir)=>{ let best=from; const fromCross=crossing(L, from, other);
        for(const p of list){
          if(fromCross && crossing(L, p, other)) break;                           // never close (or jump past) a corridor
          const lo=Math.min(from,p), hi=Math.max(from,p);
          if(L.bridged.some(([a,b])=> b>lo+2 && a<hi-2)) break;                   // ran into this wall's own next piece
          if(dir<0 ? glazed(L,p,from) : glazed(L,from,p)) best=p; }
        return best; };
      iv[0]=far(iv[0], near.filter(p=>p<iv[0]-1 && iv[0]-p<=glazeMax).sort((a,b)=>b-a), -1);
      iv[1]=far(iv[1], near.filter(p=>p>iv[1]+1 && p-iv[1]<=glazeMax).sort((a,b)=>a-b), +1); }); L.bridged=mergeIv(L.bridged, 0); }); };
    reach(Vl, Hl); reach(Hl, Vl); reach(Vl, Hl);                  // V twice: an H wall may only reach it in the 2nd pass
    const xs=Vl.map(l=>l.pos), ys=Hl.map(l=>l.pos), nx=xs.length-1, ny=ys.length-1;
    const m=0.6*thick;
    const edgeWall=(L, a, b)=>{ const lo=a+m, hi=b-m; if(hi-lo<2){ const c=(a+b)/2; return cover(L.bridged, c-1, c+1)>=1.5; } return cover(L.bridged, lo, hi)>=0.7*(hi-lo); };
    // vW[i][j]: wall on vertical line i between rows j..j+1 ; hW[j][i]: wall on horizontal line j between cols i..i+1
    const vW=Vl.map(L=> ys.slice(0,-1).map((y,j)=> edgeWall(L, ys[j], ys[j+1])));
    const hW=Hl.map(L=> xs.slice(0,-1).map((x,i)=> edgeWall(L, xs[i], xs[i+1])));
    // outside cells: rays that leave the plan without crossing a wall; flood from the border through open cells
    const esc=[]; for(let j=0;j<ny;j++){ esc[j]=[]; for(let i=0;i<nx;i++){
      let e=0; let b=false; for(let q=0;q<=i;q++) if(vW[q][j]){ b=true; break; } if(!b) e++;
      b=false; for(let q=i+1;q<=nx;q++) if(vW[q][j]){ b=true; break; } if(!b) e++;
      b=false; for(let q=0;q<=j;q++) if(hW[q][i]){ b=true; break; } if(!b) e++;
      b=false; for(let q=j+1;q<=ny;q++) if(hW[q][i]){ b=true; break; } if(!b) e++;
      esc[j][i]=e; } }
    const outside=[]; for(let j=0;j<ny;j++) outside[j]=new Array(nx).fill(false);
    const st=[]; for(let j=0;j<ny;j++) for(let i=0;i<nx;i++) if((i===0||j===0||i===nx-1||j===ny-1) && esc[j][i]>=2){ outside[j][i]=true; st.push([i,j]); }
    const nb=(i,j)=>{ const out=[]; if(i>0&&!vW[i][j]) out.push([i-1,j]); if(i<nx-1&&!vW[i+1][j]) out.push([i+1,j]);
      if(j>0&&!hW[j][i]) out.push([i,j-1]); if(j<ny-1&&!hW[j+1][i]) out.push([i,j+1]); return out; };
    while(st.length){ const [i,j]=st.pop(); nb(i,j).forEach(([a,b])=>{ if(!outside[b][a] && esc[b][a]>=2){ outside[b][a]=true; st.push([a,b]); } }); }
    // inside cells -> rooms (connected through non-wall edges)
    const lab=[]; for(let j=0;j<ny;j++) lab[j]=new Array(nx).fill(0);
    const comps=[]; let n=0;
    for(let j=0;j<ny;j++) for(let i=0;i<nx;i++){ if(outside[j][i]||lab[j][i]) continue; n++; const cells=[]; const q=[[i,j]]; lab[j][i]=n;
      while(q.length){ const [a,b]=q.pop(); cells.push([a,b]); nb(a,b).forEach(([c,d])=>{ if(!outside[d][c] && !lab[d][c]){ lab[d][c]=n; q.push([c,d]); } }); }
      comps.push({id:n, cells}); }
    const cw=i=>xs[i+1]-xs[i], ch=j=>ys[j+1]-ys[j];
    const minArea = s ? 9*s*s : Math.pow(6*thin,2), minSide = s ? 1.8*s : 4*thin;
    // how much of a room's outline has no wall and faces outside (a recess between two wings or
    // balconies, or an opening wider than a door): such spaces get flagged for the designer
    const openToOutside=c=>{ let open=0, total=0;
      c.cells.forEach(([i,j])=>{
        [[i-1,j,vW[i][j]],[i+1,j,vW[i+1][j]],[i,j-1,hW[j][i]],[i,j+1,hW[j+1][i]]].forEach(([a,b,wall],k)=>{
          const len = k<2 ? ch(j) : cw(i), inside = a>=0 && b>=0 && a<nx && b<ny && !outside[b][a];
          if(inside && lab[b][a]===c.id) return;                   // an edge inside the room
          total+=len; if(!wall && !inside) open+=len; }); });
      return total ? open/total : 0; };
    const rooms=[]; let dropped=0;
    comps.forEach(c=>{
      const area=c.cells.reduce((t,[i,j])=>t+cw(i)*ch(j),0);
      const parts=splitRects(c.cells, xs, ys, lab, c.id);
      const biggest=parts.reduce((a,b)=>(b.area>a.area?b:a));
      if(area<minArea || Math.min(biggest.x1-biggest.x0, biggest.y1-biggest.y0)<minSide){ dropped++; return; }
      rooms.push({ parts, area, open:sharedEdges(parts), outsideOpen:openToOutside(c) });
    });
    if(rooms.length<2) return fail('could not close the rooms');
    // area that traced as clean rectangles, minus what came out fragmented or too small to be a room
    const score=rooms.reduce((t,r)=>{ const big=Math.max(...r.parts.map(p=>p.area)); return t+big-0.5*(r.area-big); },0) - dropped*minArea;
    // per-line wall thickness (for clear sizes) and the walls actually found, for the overlay
    const xt=Vl.map(l=>l.t), yt=Hl.map(l=>l.t);
    const walls=[]; Vl.forEach(L=>L.bridged.forEach(([a,b])=>walls.push({x0:L.pos,y0:a,x1:L.pos,y1:b}))); Hl.forEach(L=>L.bridged.forEach(([a,b])=>walls.push({x0:a,y0:L.pos,x1:b,y1:L.pos})));
    rooms.sort((a,b)=> (a.parts[0].y0-b.parts[0].y0) || (a.parts[0].x0-b.parts[0].x0));
    return { ok:true, mode, score, rooms, xs, ys, xt, yt, thin, thick, walls, width:W, height:H, dropped, debug:{ Hl, Vl, vW, hW, esc, outside, doorMax } };
  }
  // split a room's cells into as few rectangles as possible (largest first)
  function splitRects(cells, xs, ys, lab, id){
    const left=new Set(cells.map(([i,j])=>i+','+j)), parts=[];
    const has=(i,j)=>left.has(i+','+j);
    while(left.size){
      let best=null; const list=[...left].map(s=>s.split(',').map(Number));
      const i0s=Math.min(...list.map(c=>c[0])), i1s=Math.max(...list.map(c=>c[0])), j0s=Math.min(...list.map(c=>c[1])), j1s=Math.max(...list.map(c=>c[1]));
      for(let i0=i0s;i0<=i1s;i0++) for(let j0=j0s;j0<=j1s;j0++){ if(!has(i0,j0)) continue;
        let maxI=i1s;
        for(let j1=j0;j1<=j1s;j1++){ if(!has(i0,j1)) break;
          let i1=i0; while(i1+1<=maxI && has(i1+1,j1)) i1++; maxI=Math.min(maxI,i1);
          const a=(xs[maxI+1]-xs[i0])*(ys[j1+1]-ys[j0]);
          if(!best || a>best.area) best={i0,i1:maxI,j0,j1,area:a}; } }
      for(let i=best.i0;i<=best.i1;i++) for(let j=best.j0;j<=best.j1;j++) left.delete(i+','+j);
      parts.push(Object.assign(best, {x0:xs[best.i0], x1:xs[best.i1+1], y0:ys[best.j0], y1:ys[best.j1+1]}));
    }
    return parts.sort((a,b)=>b.area-a.area);
  }
  // edges where two rectangles of the same room touch (no wall there)
  function sharedEdges(parts){
    const out=[];
    for(let a=0;a<parts.length;a++) for(let b=0;b<parts.length;b++){ if(a===b) continue; const A=parts[a], B=parts[b];
      if(A.i1+1===B.i0){ const j0=Math.max(A.j0,B.j0), j1=Math.min(A.j1,B.j1); if(j1>=j0) out.push({a, b, sideA:'R', sideB:'L', lo:j0, hi:j1, vertical:true}); }
      if(A.j1+1===B.j0){ const i0=Math.max(A.i0,B.i0), i1=Math.min(A.i1,B.i1); if(i1>=i0) out.push({a, b, sideA:'B', sideB:'T', lo:i0, hi:i1, vertical:false}); } }
    return out;
  }

  /* ============================ scale from printed sizes ============================ */
  // clear (inside-face) size of a room part in px, from the centre-line rectangle minus half the walls
  function clearPx(det, p){ return { w:(p.x1-p.x0)-(det.xt[p.i0]+det.xt[p.i1+1])/2, h:(p.y1-p.y0)-(det.yt[p.j0]+det.yt[p.j1+1])/2 }; }
  function scaleFromPrinted(det, rooms){
    const est=[];
    rooms.forEach(r=>{ if(!(r.pw>0 && r.pd>0) || r.det.parts.length!==1) return; const c=clearPx(det, r.det.parts[0]);
      const o1=[c.w/r.pw, c.h/r.pd], o2=[c.w/r.pd, c.h/r.pw];
      const sp=o=>Math.abs(o[0]-o[1])/((o[0]+o[1])/2);
      const o=sp(o1)<=sp(o2)?o1:o2; if(sp(o)>0.08) return;            // the two sides disagree: not a reliable room
      est.push({ r, s:(o[0]+o[1])/2, flip:o===o2 }); });
    if(!est.length) return null;
    const sorted=est.map(e=>e.s).sort((a,b)=>a-b), med=sorted[Math.floor(sorted.length/2)];
    const inl=est.filter(e=>Math.abs(e.s-med)/med<=0.05);
    const s=inl.reduce((t,e)=>t+e.s,0)/inl.length;
    return { pxPerFt:s, used:inl.length, of:est.length };
  }

  /* =================================== UI =================================== */
  const PAL=['#3777B6','#F18E48','#284180','#FFC766','#E71C24','#8CC0E5','#646363'];
  const TYPES=[['bedroom','Bedroom'],['living','Living'],['dining','Dining'],['kitchen','Kitchen'],['toilet','Toilet'],['dress','Dress'],['utility','Utility'],['passage','Passage'],
    ['balcony','Balcony'],['foyer','Foyer'],['service','Service'],['study','Study'],['pooja','Pooja'],['store','Store'],['other','Other'],['shaft','Skip (not a room)']];
  const RTYPE={ bedroom:'bed', living:'living', dining:'living', kitchen:'kitchen', toilet:'toilet', dress:'dress', utility:'utility', passage:'passage', balcony:'balcony',
    foyer:'vestibule', service:'service', study:'study', pooja:'pooja', store:'store', shaft:'shaft', other:'room' };
  const esc = s => String(s==null?'':s).replace(/[&<>"]/g, c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
  const ftIn = ft => { if(!(ft>0)) return '—'; let w=Math.floor(ft), i=Math.round((ft-w)*12); if(i===12){ w++; i=0; } return `${w}'${i}"`; };
  // "M BEDROOM" and "M.BEDROOM" both read M. Bedroom (the dot was doubled to M..Bedroom, and the master went unfound: 21 Oct 2026)
  const titleCase = s => String(s||'').toLowerCase().replace(/\b([a-z])/g, m=>m.toUpperCase()).replace(/\bM\b\.?\s*/g,'M. ').replace(/\s+/g,' ').trim();

  const T = { img:null, work:null, det:null, rooms:[], pxPerFt:0, scaleSrc:'', fileName:'', reading:false, status:'', scaleMode:0, pts:[], hi:-1, view:{s:1,ox:0,oy:0}, doors:true };
  let modal=null;

  const CSS=`
  #ptModal{ position:fixed; inset:0; z-index:100004; background:rgba(20,22,26,.55); display:flex; align-items:center; justify-content:center; padding:20px; font-family:Inter,Arial,sans-serif; color:#1b2230; }
  #ptModal .pt-card{ background:#fff; width:min(1240px,100%); height:min(800px,100%); border-radius:18px; box-shadow:0 26px 80px rgba(0,0,0,.4); display:grid; grid-template-rows:auto 1fr; overflow:hidden; }
  #ptModal .pt-hd{ display:flex; align-items:center; gap:12px; padding:15px 20px; border-bottom:1px solid #eceef1; background:linear-gradient(180deg,#f8faff,#fff); }
  #ptModal .pt-hd .t{ flex:1; } #ptModal .pt-hd b{ font-family:Fraunces,Georgia,serif; font-weight:600; font-size:20px; color:#284180; display:block; } #ptModal .pt-hd span{ font-size:12px; color:#8a8f96; }
  #ptModal .pt-x{ border:none; background:#eef0f3; color:#33363d; border-radius:9px; padding:8px 14px; font:800 12px Inter,Arial; cursor:pointer; }
  #ptModal .pt-main{ display:grid; grid-template-columns:1fr 380px; min-height:0; }
  #ptModal .pt-view{ position:relative; background:#eef1f6; min-width:0; overflow:hidden; }
  #ptModal .pt-view canvas{ position:absolute; inset:0; width:100%; height:100%; display:block; }
  #ptModal .pt-drop{ position:absolute; inset:24px; border:2px dashed #c9d3e6; border-radius:16px; display:flex; flex-direction:column; align-items:center; justify-content:center; gap:10px; color:#6b7280; font-size:13px; background:rgba(255,255,255,.6); }
  #ptModal .pt-drop.over{ border-color:#284180; background:#EAF4FB; }
  #ptModal .pt-drop b{ font-size:16px; color:#284180; }
  #ptModal .pt-vhint{ position:absolute; left:12px; bottom:12px; background:rgba(20,26,38,.82); color:#fff; font-size:11.5px; font-weight:600; padding:6px 11px; border-radius:100px; pointer-events:none; }
  #ptModal .pt-side{ border-left:1px solid #eceef1; overflow-y:auto; padding:16px; background:#fafbfd; display:flex; flex-direction:column; gap:12px; }
  #ptModal .pt-sec{ background:#fff; border:1px solid #edf0f4; border-radius:13px; padding:13px 14px; }
  #ptModal .pt-h{ font-size:10.5px; font-weight:800; text-transform:uppercase; letter-spacing:.08em; color:#8a8f96; margin-bottom:8px; display:flex; justify-content:space-between; }
  #ptModal .pt-big{ font-size:13px; font-weight:700; color:#1b2230; } #ptModal .pt-sub{ font-size:12px; color:#6b7280; line-height:1.5; margin-top:3px; }
  #ptModal .pt-ok{ color:#1a7a4d; } #ptModal .pt-warn{ color:#b45309; } #ptModal .pt-bad{ color:#c4171e; }
  #ptModal .pt-btns{ display:flex; gap:7px; flex-wrap:wrap; margin-top:10px; }
  #ptModal .pt-b{ border:1px solid #dfe3eb; background:#fff; color:#284180; border-radius:9px; padding:7px 11px; font:800 11.5px Inter,Arial; cursor:pointer; }
  #ptModal .pt-b:hover{ background:#EAF4FB; } #ptModal .pt-b.on{ background:#284180; color:#fff; border-color:#284180; } #ptModal .pt-b:disabled{ opacity:.5; cursor:default; }
  #ptModal .pt-len{ display:flex; gap:7px; margin-top:9px; } #ptModal .pt-len input{ flex:1; border:1px solid #d8dde6; border-radius:8px; padding:7px 9px; font:700 12.5px ui-monospace,Menlo,monospace; }
  #ptModal .pt-tbl{ width:100%; border-collapse:collapse; font-size:12px; }
  #ptModal .pt-tbl th{ text-align:left; font-size:10px; text-transform:uppercase; letter-spacing:.05em; color:#a0a4aa; font-weight:700; padding:4px 3px; border-bottom:1px solid #eceef1; }
  #ptModal .pt-tbl td{ padding:5px 3px; border-bottom:1px solid #f3f4f6; vertical-align:middle; }
  #ptModal .pt-tbl tr.hi td{ background:#EAF4FB; }
  #ptModal .pt-n{ display:inline-grid; place-items:center; width:20px; height:20px; border-radius:6px; color:#fff; font-weight:800; font-size:10.5px; }
  #ptModal .pt-tbl input, #ptModal .pt-tbl select{ width:100%; box-sizing:border-box; border:1px solid #e3e7ee; border-radius:6px; padding:4px 5px; font:600 11.5px Inter,Arial; color:#1b2230; background:#fff; }
  #ptModal .pt-tbl .num{ font-family:ui-monospace,Menlo,monospace; font-size:11px; white-space:nowrap; }
  #ptModal .pt-chk{ display:flex; gap:8px; align-items:flex-start; font-size:12px; color:#4a4f59; line-height:1.45; cursor:pointer; }
  #ptModal .pt-go{ width:100%; border:none; background:linear-gradient(135deg,#f34133,#E71C24); color:#fff; border-radius:11px; padding:12px; font:800 13px Inter,Arial; cursor:pointer; box-shadow:0 6px 16px rgba(231,28,36,.3); }
  #ptModal .pt-go:disabled{ background:#d5d9e1; box-shadow:none; cursor:default; }
  #ptModal .pt-busy{ display:inline-block; width:12px; height:12px; border:2px solid #c9d3e6; border-top-color:#284180; border-radius:50%; animation:ptspin .8s linear infinite; vertical-align:-2px; margin-right:6px; }
  @keyframes ptspin{ to{ transform:rotate(360deg) } }
  #ptNext{ position:absolute; top:14px; left:50%; transform:translateX(-50%); z-index:31; background:#fff; border:1px solid #dfe6f2; border-radius:14px; padding:12px 14px; box-shadow:0 14px 34px -12px rgba(20,30,60,.45); font-family:Inter,Arial,sans-serif; color:#1b2230; max-width:min(560px,calc(100% - 40px)); }
  #ptNext .pn-t{ font-size:13px; } #ptNext .pn-t b{ color:#284180; } #ptNext .pn-s{ font-size:12px; color:#6b7280; margin:3px 0 9px; }
  #ptNext .pn-b{ display:flex; gap:8px; align-items:center; }
  #ptNext .pn-go{ border:none; background:linear-gradient(135deg,#f34133,#E71C24); color:#fff; border-radius:9px; padding:8px 14px; font:800 12px Inter,Arial; cursor:pointer; box-shadow:0 4px 12px rgba(231,28,36,.3); }
  #ptNext .pn-c{ border:1px solid #dfe3eb; background:#fff; color:#284180; border-radius:9px; padding:7px 12px; font:800 12px Inter,Arial; cursor:pointer; }
  #ptNext .pn-x{ margin-left:auto; border:none; background:#f1f3f7; color:#6b7280; border-radius:8px; width:28px; height:28px; font-size:16px; cursor:pointer; }
  #ptOverlayBar{ position:absolute; top:14px; right:14px; z-index:30; display:flex; align-items:center; gap:9px; background:#fff; border:1px solid #e3e7ee; border-radius:12px; padding:7px 10px; box-shadow:0 8px 22px -10px rgba(20,30,60,.4); font:700 11.5px Inter,Arial; color:#284180; }
  #ptOverlayBar input{ width:90px; accent-color:#284180; } #ptOverlayBar button{ border:1px solid #e3e7ee; background:#fff; color:#4a4f59; border-radius:7px; padding:4px 9px; font:700 11px Inter,Arial; cursor:pointer; }
  ${window.SCClaude ? SCClaude.KEY_CSS : ''}`;

  function openWizard(){
    if(!document.getElementById('ptCss')){ const st=document.createElement('style'); st.id='ptCss'; st.textContent=CSS; document.head.appendChild(st); }
    modal=document.createElement('div'); modal.id='ptModal';
    modal.innerHTML=`<div class="pt-card"><div class="pt-hd"><div class="t"><b>Import floor plan</b><span>Trace the home's walls and rooms from a plan image or PDF</span></div><button class="pt-x" data-a="close">Close</button></div>
      <div class="pt-main"><div class="pt-view"><canvas></canvas>
        <div class="pt-drop"><b>Drop a floor plan here</b><span>PNG, JPG or PDF (first page). A clean builder or architect plan traces best.</span><button class="pt-b" data-a="pick">Choose a file</button></div>
        <div class="pt-vhint" style="display:none"></div></div>
        <div class="pt-side"></div></div></div><input type="file" accept="image/png,image/jpeg,image/webp,application/pdf" style="display:none">`;
    document.body.appendChild(modal);
    const file=modal.querySelector('input[type=file]'), drop=modal.querySelector('.pt-drop');
    modal.addEventListener('click', e=>{ const a=e.target.closest('[data-a]'); if(a) act(a.dataset.a, a); });
    file.onchange=()=>{ if(file.files[0]) load(file.files[0]); file.value=''; };
    const view=modal.querySelector('.pt-view');
    view.addEventListener('dragover', e=>{ e.preventDefault(); drop.classList.add('over'); });
    view.addEventListener('dragleave', ()=>drop.classList.remove('over'));
    view.addEventListener('drop', e=>{ e.preventDefault(); drop.classList.remove('over'); const f=e.dataTransfer.files[0]; if(f) load(f); });
    wireViewer(view);
    document.addEventListener('keydown', onKey);
    if(T.work){ drop.style.display='none'; fit(); }
    side();
  }
  function closeWizard(){ if(modal) modal.remove(); modal=null; document.removeEventListener('keydown', onKey); }
  function onKey(e){ if(e.key==='Escape'){ if(T.scaleMode){ T.scaleMode=0; T.pts=[]; side(); draw(); } else closeWizard(); } }

  function act(a, el){
    if(a==='close') return closeWizard();
    if(a==='pick') return modal.querySelector('input[type=file]').click();
    if(a==='scale2'){ T.scaleMode=1; T.pts=[]; side(); draw(); return; }
    if(a==='setlen'){ const v=parseFt(modal.querySelector('#ptLen').value); const [p,q]=T.pts;
      if(!(v>0) || !p || !q) return; T.pxPerFt=Math.hypot(q.x-p.x, q.y-p.y)/v; T.scaleSrc=`two points, ${ftIn(v)} apart`; T.scaleMode=0; retrace(); return; }
    if(a==='read') return readWithClaude();
    if(a==='key'){ T.keyForm=!T.keyForm; side(); return; }
    if(a==='apply') return applyToCanvas();
    if(a==='usematch'){ const m=T.match;                                                 // a home with a design: it goes with the plan, so ask (it was cleared unasked, 13 Oct 2026)
      if((layer.find('.modular').length || layer.find('.sku').length) && !confirm('Use the confirmed plan? It replaces the plan on the canvas: the design on it, its options and its quotation versions are cleared.')) return;
      closeWizard(); if(window.PlanTraceHooks && PlanTraceHooks.useMatch) PlanTraceHooks.useMatch(m); return; }
    if(a==='retrace'){ T.match=null; T.status='Finding walls…'; side(); setTimeout(()=>{ retrace(true); if(window.SCClaude && SCClaude.hasKey()) readWithClaude(); }, 30); return; }
    if(a==='doors'){ T.doors=!T.doors; side(); return; }
    if(a==='whole' || a==='crop') return useSheet(a==='whole');
  }

  // the trace played where you can see it (a plan shared on a Homebook home, js/homes.js): the walls, then the rooms
  // one by one, then the table
  function play(){
    return new Promise(res=>{ if(!T.det || !T.det.ok || !modal){ res(); return; }
      T.showN=0; T.showWalls=false; draw();
      setTimeout(()=>{ T.showWalls=true; draw(); let i=0; const n=T.rooms.length, step=Math.max(70, Math.min(240, 2600/Math.max(1, n)));
        const tick=()=>{ i++; T.showN=i; draw(); if(i<n) setTimeout(tick, step); else { T.showN=null; draw(); res(); } };
        setTimeout(tick, 450); }, 550); });
  }
  // open the import with a file already in hand, traced where you can see it
  function openWith(f, o){ if(!modal) openWizard(); return load(f, Object.assign({ live:true }, o||{})); }

  /* ---------------- load an image or the first page of a PDF ---------------- */
  async function load(f, o){
    o=o||{};
    T.fileName=f.name; T.det=null; T.rooms=[]; T.pxPerFt=0; T.scaleSrc=''; T.showN=null; T.showWalls=true; T.status='Loading…'; side();
    try{
      const src = /pdf$/i.test(f.type)||/\.pdf$/i.test(f.name) ? await pdfToCanvas(f) : await fileToCanvas(f);
      const MAX=2000, k=Math.min(1, MAX/Math.max(src.width, src.height));
      const w=document.createElement('canvas'); w.width=Math.round(src.width*k); w.height=Math.round(src.height*k);
      const x=w.getContext('2d'); x.fillStyle='#fff'; x.fillRect(0,0,w.width,w.height); x.drawImage(src,0,0,w.width,w.height);
      T.work=w; T.match=null; T.fp=null; modal.querySelector('.pt-drop').style.display='none'; fit();
      // a plan confirmed before (js/planlib.js): offer it instead of tracing a new draft
      if(window.PlanTraceHooks && PlanTraceHooks.onImage){ T.status='Checking the confirmed plans…'; side();
        try{ const m=await PlanTraceHooks.onImage(w, f); T.fp=m && m.fp || null;
          if(m && m.plan){                                                                  // played live, the trace shows before the confirmed plan is offered
            if(o.live){ T.status='Finding walls…'; side(); await new Promise(r=>setTimeout(r,30)); retrace(true); await play(); }
            T.match=m.plan; T.status=''; side(); return; } }catch(e){} }
      T.sheet=null; if(window.SCClaude && SCClaude.hasKey()) await findDrawing();
      T.status='Finding walls…'; side(); await new Promise(r=>setTimeout(r,30));
      retrace(true); if(o.live) await play();
      if(window.SCClaude && SCClaude.hasKey()) readWithClaude();
    }catch(err){ T.status='Could not open that file: '+(err.message||err); side(); }
  }
  function fileToCanvas(f){
    return new Promise((res,rej)=>{ const url=URL.createObjectURL(f), im=new Image();
      im.onload=()=>{ const c=document.createElement('canvas'); c.width=im.naturalWidth; c.height=im.naturalHeight; c.getContext('2d').drawImage(im,0,0); URL.revokeObjectURL(url); res(c); };
      im.onerror=()=>rej(new Error('not an image')); im.src=url; });
  }
  const PDFJS='https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/';
  function loadScript(src){ return new Promise((res,rej)=>{ const s=document.createElement('script'); s.src=src; s.onload=res; s.onerror=()=>rej(new Error('could not load the PDF reader (needs the internet)')); document.head.appendChild(s); }); }
  async function pdfToCanvas(f){
    if(!window.pdfjsLib){ await loadScript(PDFJS+'pdf.min.js'); await loadScript(PDFJS+'pdf.worker.min.js'); }   // worker runs in-page: works from file://
    pdfjsLib.GlobalWorkerOptions.workerSrc = PDFJS+'pdf.worker.min.js';
    const pdf=await pdfjsLib.getDocument({data:new Uint8Array(await f.arrayBuffer()), isEvalSupported:false}).promise;   // no eval of a PDF's fonts: CVE-2024-4367, a crafted PDF ran script in the page (22 Oct 2026)
    const page=await pdf.getPage(1), v1=page.getViewport({scale:1}), k=Math.min(4, 2600/Math.max(v1.width,v1.height));
    const vp=page.getViewport({scale:k}), c=document.createElement('canvas'); c.width=Math.round(vp.width); c.height=Math.round(vp.height);
    const ctx=c.getContext('2d'); ctx.fillStyle='#fff'; ctx.fillRect(0,0,c.width,c.height);
    await page.render({canvasContext:ctx, viewport:vp}).promise;
    return c;
  }

  /* ---------------- the plan on a brochure sheet ---------------- */
  // A builder's brochure page is the plan beside a title, a key plan, an area table and a frame, and the trace took the
  // frame for the home's outer wall (21 Oct 2026: a Prestige 2 BHK traced as 8 wrong rooms, and as 13 right ones once
  // cut to the drawing). Claude finds the drawing; the trace runs on it alone. "Use the whole sheet" takes it back.
  const DRAWING_SCHEMA = { type:'object', additionalProperties:false, required:['x0','y0','x1','y1','left_out'], properties:{
    x0:{ type:'number' }, y0:{ type:'number' }, x1:{ type:'number' }, y1:{ type:'number' },
    left_out:{ type:'array', items:{ type:'string' }, description:'what else is on the sheet and was left out, a few words each (a title, a key plan, an area table...)' } } };
  async function findDrawing(){
    const w=T.work, k=Math.min(1, 1024/Math.max(w.width, w.height)), c=document.createElement('canvas');
    c.width=Math.round(w.width*k); c.height=Math.round(w.height*k); c.getContext('2d').drawImage(w, 0, 0, c.width, c.height);
    T.status='Finding the plan on the sheet…'; side();
    try{
      const res=await SCClaude.json({ system:'You look at residential floor-plan images for HomeLane, an Indian home-interiors company. You are careful and literal.',
        messages:[{ role:'user', content:[ { type:'image', source:{ type:'base64', media_type:'image/jpeg', data:c.toDataURL('image/jpeg', 0.85).split(',')[1] } },
          { type:'text', text:'Where on this image is the floor plan of the home itself: its outer walls, every room inside them, and the balconies? Give the box that holds all of it with a small margin, '
            +'as fractions of the image width (x0, x1) and height (y0, y1), 0 at the top left. Leave out a title or banner, a key plan or site plan, an area table, a legend, a north arrow, logos, '
            +'notes and the sheet\'s border or frame. If the image is only the plan, give 0, 0, 1, 1 and nothing left out.' } ] }],
        schema:DRAWING_SCHEMA, effort:'low', maxTokens:2000 });
      const d=res.data||{}, cl=v=>Math.max(0, Math.min(1, +v||0)), m=0.015;
      let x0=cl(d.x0)-m, y0=cl(d.y0)-m, x1=cl(d.x1)+m, y1=cl(d.y1)+m; x0=Math.max(0,x0); y0=Math.max(0,y0); x1=Math.min(1,x1); y1=Math.min(1,y1);
      if(!(x1-x0>0.15 && y1-y0>0.15) || (x1-x0)*(y1-y0)>0.85) return;                      // the whole image is the plan, or no answer to trust
      const X=Math.round(x0*w.width), Y=Math.round(y0*w.height), W=Math.round((x1-x0)*w.width), H=Math.round((y1-y0)*w.height);
      const cut=document.createElement('canvas'); cut.width=W; cut.height=H; const cx=cut.getContext('2d'); cx.fillStyle='#fff'; cx.fillRect(0,0,W,H); cx.drawImage(w, X, Y, W, H, 0, 0, W, H);
      T.sheet={ work:w, box:{ X, Y, W, H }, leftOut:(d.left_out||[]).map(String).filter(Boolean).slice(0,5), cut };
      T.work=cut; T.inkGray=null; fit();
    }catch(err){ console.warn('[plan trace] finding the drawing:', err); }
    finally{ T.status=''; }
  }
  function useSheet(whole){
    if(!T.sheet) return; T.work=whole ? T.sheet.work : T.sheet.cut; T.sheet.whole=!!whole; T.inkGray=null;
    T.rooms=[]; T.pxPerFt=0; T.scaleSrc=''; T.missed=[]; T.missedList=[]; T.notes=''; fit();
    T.status='Finding walls…'; side(); setTimeout(()=>{ retrace(true); if(window.SCClaude && SCClaude.hasKey()) readWithClaude(); }, 30);
  }

  /* ---------------- trace (re-run when the scale changes: gap + size limits are in feet) ---------------- */
  function retrace(first){
    const w=T.work; if(!w) return;
    const img=w.getContext('2d').getImageData(0,0,w.width,w.height);
    const t0=performance.now();
    const det=detect(img, {pxPerFt:T.pxPerFt||0});
    T.ms=Math.round(performance.now()-t0);
    const prev=T.rooms;
    T.det=det;
    if(!det || !det.ok){ T.rooms=[]; T.status = 'Could not trace this plan' + (det&&det.why?': '+det.why:'') + '. Try a cleaner copy (a builder or architect plan, not a photo).'; side(); draw(); return; }
    // carry names/types across a re-trace by matching room centres
    const taken=new Set();
    T.rooms=det.rooms.map((r,i)=>{ const p=r.parts[0], cx=(p.x0+p.x1)/2, cy=(p.y0+p.y1)/2;
      const old=(prev||[]).find(o=>{ const q=o.det.parts[0]; return cx>q.x0&&cx<q.x1&&cy>q.y0&&cy<q.y1; });
      if(old && !taken.has(old)){ taken.add(old); return Object.assign({}, old, {det:r}); }
      return { det:r, name:'', type:'', pw:0, pd:0, printed:'' }; });
    if(first || T.rooms.some(r=>!r.type)) guessTypes();
    T.status='';
    side(); draw();
  }
  // without Claude: a rough guess from size and shape (the designer corrects it in the table)
  function guessTypes(){
    const s=T.pxPerFt||0, ft2=a=> s ? a/(s*s) : 0;
    const byArea=T.rooms.slice().sort((a,b)=>b.det.area-a.det.area), total=T.rooms.reduce((t,r)=>t+r.det.area,0);
    byArea.forEach((r,i)=>{ if(r.type) return; const p=r.det.parts[0], w=p.x1-p.x0, h=p.y1-p.y0, asp=Math.max(w,h)/Math.min(w,h);
      const a=ft2(r.det.area) || (r.det.area/byArea[0].det.area)*300;
      if(r.det.outsideOpen>=0.2 && r.det.area<0.06*total){ r.type='shaft'; return; }   // a small space open to the outside: a recess, not a room
      r.type = i===0 ? 'living' : asp>3.2 ? 'passage' : a<45 ? 'toilet' : a>=90 ? 'bedroom' : 'other'; });
  }

  /* ---------------- read names + printed sizes with Claude ---------------- */
  const READ_SCHEMA = { type:'object', additionalProperties:false, required:['rooms','missed','notes'], properties:{
    rooms:{ type:'array', items:{ type:'object', additionalProperties:false, required:['n','name','type','printed_size_text','width_ft','depth_ft'], properties:{
      n:{ type:'integer' }, name:{ type:'string' }, type:{ type:'string', enum:TYPES.map(t=>t[0]) },
      printed_size_text:{ type:'string' },
      width_ft:{ anyOf:[{type:'number'},{type:'null'}] }, depth_ft:{ anyOf:[{type:'number'},{type:'null'}] } } } },
    missed:{ type:'array', items:{ type:'object', additionalProperties:false, required:['name','type','printed_size_text','width_ft','depth_ft'], properties:{ name:{type:'string'}, type:{ type:'string', enum:TYPES.map(t=>t[0]) },
      printed_size_text:{ type:'string' }, width_ft:{ anyOf:[{type:'number'},{type:'null'}] }, depth_ft:{ anyOf:[{type:'number'},{type:'null'}] } } } },
    notes:{ type:'string' } } };
  function planImages(){
    const w=T.work, k=Math.min(1, 1568/Math.max(w.width,w.height));
    const mk=()=>{ const c=document.createElement('canvas'); c.width=Math.round(w.width*k); c.height=Math.round(w.height*k); const x=c.getContext('2d'); x.drawImage(w,0,0,c.width,c.height); return [c,x]; };
    const [c1]=mk(), [c2,x2]=mk();
    T.rooms.forEach((r,i)=>{ x2.fillStyle=PAL[i%PAL.length]+'26'; r.det.parts.forEach(p=>x2.fillRect(p.x0*k,p.y0*k,(p.x1-p.x0)*k,(p.y1-p.y0)*k)); });
    T.rooms.forEach((r,i)=>{ const p=r.det.parts[0], cx=(p.x0+(p.x1-p.x0)*0.28)*k, cy=(p.y0+(p.y1-p.y0)*0.28)*k, rad=Math.max(10, 11*Math.max(c2.width,c2.height)/1568);
      x2.beginPath(); x2.arc(cx,cy,rad,0,Math.PI*2); x2.fillStyle='#E71C24'; x2.fill(); x2.lineWidth=2; x2.strokeStyle='#fff'; x2.stroke();
      x2.fillStyle='#fff'; x2.font=`800 ${Math.round(rad*1.15)}px Arial`; x2.textAlign='center'; x2.textBaseline='middle'; x2.fillText(String(i+1), cx, cy+0.5); });
    const b64=c=>c.toDataURL('image/jpeg',0.88).split(',')[1];
    return [b64(c1), b64(c2)];
  }
  async function readWithClaude(){
    if(!T.det || !T.det.ok || T.reading) return;
    if(!SCClaude.hasKey()){ T.keyForm=true; side(); return; }
    T.reading=true; T.status=''; side();
    try{
      const [plain, marked]=planImages();
      const res=await SCClaude.json({
        system:'You read residential floor plans for HomeLane, an Indian home-interiors company. You are careful and literal: you only report text that is printed on the plan.',
        messages:[{ role:'user', content:[
          { type:'text', text:'Image 1: a floor plan as the customer shared it.' },
          { type:'image', source:{ type:'base64', media_type:'image/jpeg', data:plain } },
          { type:'text', text:`Image 2: the same plan with the ${T.rooms.length} rooms our tool traced, each tinted and numbered in a red circle.` },
          { type:'image', source:{ type:'base64', media_type:'image/jpeg', data:marked } },
          { type:'text', text:`For each numbered room (1 to ${T.rooms.length}), give the room's name as printed on the plan (empty string if none is printed), its type, and its size if the plan prints one. `
            +`printed_size_text is the size exactly as printed (empty if none). width_ft is the printed size that runs left to right in the image and depth_ft the one that runs top to bottom, both converted to decimal feet (12'6" is 12.5; metres x 3.2808); null when not printed or unclear. `
            +`If a numbered region is not a real room (a duct, shaft or the gap between two buildings), type it shaft. In missed, list rooms printed on the plan that have no number, with their printed size the same way. Keep notes to one sentence.` } ] }],
        schema:READ_SCHEMA, effort:'high' });
      const d=res.data||{};
      (d.rooms||[]).forEach(x=>{ const r=T.rooms[(x.n|0)-1]; if(!r) return;
        if(x.name) r.name=titleCase(x.name); if(x.type) r.type=x.type;
        r.printed=x.printed_size_text||''; r.pw=+x.width_ft||0; r.pd=+x.depth_ft||0; });
      T.missed=(d.missed||[]).map(m=>titleCase(m.name)+' ('+m.type+')');
      T.missedList=(d.missed||[]).map(m=>({ name:titleCase(m.name), type:m.type, w:+m.width_ft||0, d:+m.depth_ft||0, text:m.printed_size_text||'' }));
      T.notes=d.notes||'';
      if(!T.pxPerFt || T.scaleSrc.startsWith('printed')){
        const sc=scaleFromPrinted(T.det, T.rooms);
        if(sc){ T.pxPerFt=sc.pxPerFt; T.scaleSrc=`printed room sizes (${sc.used} of ${sc.of} rooms agree)`; T.reading=false;
          const n0=T.rooms.length; retrace();
          if(T.rooms.length!==n0 && !T.reread){ T.reread=true; return readWithClaude(); }                 // other rooms at the real scale: name them
          T.reread=false; return; }
        else if(!T.pxPerFt) T.status='No room sizes were readable on the plan. Set the scale with two points.';
      }
    }catch(err){ T.status=SCClaude.explain(err); }
    T.reading=false; side(); draw();
  }

  /* ---------------- side panel ---------------- */
  function side(){
    if(!modal) return; const el=modal.querySelector('.pt-side'), s=T.pxPerFt, det=T.det;
    const ok=det&&det.ok;
    let h='';
    if(T.match){ const m=T.match;
      el.innerHTML=`<div class="pt-sec"><div class="pt-h">1 · Plan</div><div class="pt-big">${esc(T.fileName)}</div>${det && det.ok ? `<div class="pt-sub">Traced just now: ${T.rooms.length} rooms and the walls between them${T.ms!=null ? `, in ${T.ms} ms` : ''}.</div>` : ''}</div>
        <div class="pt-sec"><div class="pt-h">This plan is confirmed</div><div class="pt-big pt-ok">${esc(m.name)}</div>
          <div class="pt-sub">Version ${m.version||1}${m.homes?`, used in ${m.homes} home${m.homes>1?'s':''}`:''}${m.learned&&m.learned.length?`. Learned from designs: ${esc(m.learned.join(', '))}`:''}. Its rooms, sizes, doors and windows were checked and finalized before, so it arrives final.</div>
          <button class="pt-go" data-a="usematch" style="margin-top:12px">Use the confirmed plan</button>
          <div class="pt-btns"><button class="pt-b" data-a="retrace">Trace it again instead</button></div></div>`;
      return; }
    h+=`<div class="pt-sec"><div class="pt-h">1 · Plan</div>${T.fileName?`<div class="pt-big">${esc(T.fileName)}</div><div class="pt-sub">${T.work?`${T.work.width} x ${T.work.height} px`:''}${ok&&T.ms!=null?` · traced in ${T.ms} ms (${det.mode} walls)`:''}</div>`:'<div class="pt-sub">No plan yet.</div>'}
      ${T.sheet ? (T.sheet.whole ? `<div class="pt-sub" style="margin-top:6px">The whole sheet is traced.</div><div class="pt-btns"><button class="pt-b" data-a="crop">Trace only the plan drawing</button></div>`
        : `<div class="pt-sub pt-ok" style="margin-top:6px">Traced only the plan drawing on the sheet${T.sheet.leftOut.length ? `; left out: ${esc(T.sheet.leftOut.join(', '))}` : ''}.</div><div class="pt-btns"><button class="pt-b" data-a="whole">Use the whole sheet</button></div>`) : ''}
      <div class="pt-btns"><button class="pt-b" data-a="pick">${T.fileName?'Choose another file':'Choose a file'}</button></div>${T.status?`<div class="pt-sub ${/Could not|reject|error|No room/i.test(T.status)?'pt-bad':''}" style="margin-top:8px">${esc(T.status)}</div>`:''}</div>`;
    if(ok){
      const scaleTxt = s ? `<div class="pt-big pt-ok">1 ft = ${s.toFixed(1)} px</div><div class="pt-sub">From ${esc(T.scaleSrc)}. Walls: ${ftIn(det.thick/s)} outer, ${ftIn(det.thin/s)} inner.</div>`
        : `<div class="pt-big pt-warn">Not set</div><div class="pt-sub">Needed for real sizes. Click two points a known distance apart, or let Claude read the room sizes printed on the plan.</div>`;
      const lenBox = T.scaleMode===1 ? `<div class="pt-sub pt-warn" style="margin-top:8px">Click the first point on the plan.</div>`
        : T.scaleMode===2 ? `<div class="pt-sub pt-warn" style="margin-top:8px">Click the second point.</div>`
        : T.scaleMode===3 ? `<div class="pt-len"><input id="ptLen" placeholder="Length, e.g. 12'6&quot;" onkeydown="event.stopPropagation(); if(event.key==='Enter') document.querySelector('[data-a=setlen]').click()"><button class="pt-b on" data-a="setlen">Set</button></div>` : '';
      h+=`<div class="pt-sec"><div class="pt-h">2 · Scale</div>${scaleTxt}${lenBox}
        <div class="pt-btns"><button class="pt-b${T.scaleMode?' on':''}" data-a="scale2">Two points</button><button class="pt-b" data-a="read" ${T.reading?'disabled':''}>${T.reading?'<span class="pt-busy"></span>Reading the plan…':'Read the plan with Claude'}</button>${window.SCClaude?`<button class="pt-b" data-a="key">Key</button>`:''}</div>
        ${T.keyForm?`<div style="margin-top:10px">${SCClaude.keyFormHTML('ptKey')}</div>`:''}</div>`;
      const rows=T.rooms.map((r,i)=>{ const p=r.det.parts[0]; let size='—', pr=r.printed?esc(r.printed):'', flag='';
        if(s){ const c=clearPx(det,p), wf=c.w/s, df=c.h/s; size=`${ftIn(wf)} x ${ftIn(df)}`;
          if(r.pw>0&&r.pd>0&&r.det.parts.length===1){ const o1=Math.abs(wf-r.pw)+Math.abs(df-r.pd), o2=Math.abs(wf-r.pd)+Math.abs(df-r.pw);
            const [pw,pd]=o1<=o2?[r.pw,r.pd]:[r.pd,r.pw], dmax=Math.max(Math.abs(wf-pw),Math.abs(df-pd))*12;
            flag = dmax<=3 ? `<span class="pt-ok" title="Within 3 inches of the printed size">✓ ${dmax.toFixed(1)}"</span>` : `<span class="${dmax<=8?'pt-warn':'pt-bad'}" title="Traced size differs from the printed size">Δ ${dmax.toFixed(0)}"</span>`; } }
        if(r.det.parts.length>1) size+=` <span class="pt-sub" title="Not a rectangle: split into ${r.det.parts.length} parts joined by open edges">(${r.det.parts.length} parts)</span>`;
        return `<tr class="${T.hi===i?'hi':''}" data-row="${i}"><td><span class="pt-n" style="background:${PAL[i%PAL.length]}">${i+1}</span></td>
          <td><input data-f="name" data-i="${i}" value="${esc(r.name)}" placeholder="Room ${i+1}"></td>
          <td><select data-f="type" data-i="${i}">${TYPES.map(([k,n])=>`<option value="${k}" ${r.type===k?'selected':''}>${n}</option>`).join('')}</select></td>
          <td class="num">${size}${pr?`<div class="pt-sub" style="margin:0">printed ${pr}</div>`:''}</td><td class="num">${flag}</td></tr>`; }).join('');
      const checked=T.rooms.filter(r=>r.pw>0&&r.pd>0).length;
      h+=`<div class="pt-sec"><div class="pt-h"><span>3 · Rooms found: ${T.rooms.length}</span>${checked&&s?`<span>${checked} checked</span>`:''}</div>
        <table class="pt-tbl"><thead><tr><th></th><th>Name</th><th>Type</th><th>Traced (inside)</th><th></th></tr></thead><tbody>${rows}</tbody></table>
        ${T.missed&&T.missed.length?`<div class="pt-sub pt-warn" style="margin-top:8px">On the plan but not traced: ${esc(T.missed.join(', '))}. Draw them with the Room tool after import.</div>`:''}
        ${T.notes?`<div class="pt-sub" style="margin-top:6px">${esc(T.notes)}</div>`:''}</div>`;
      h+=`<div class="pt-sec"><label class="pt-chk" data-a="doors"><input type="checkbox" ${T.doors?'checked':''} style="pointer-events:none"> Add doors and windows automatically. A rule-based guess, not read from the plan; edit them after.</label></div>
        <button class="pt-go" data-a="apply" ${s?'':'disabled'}>Replace the plan with this trace</button>
        <div class="pt-sub" style="text-align:center;margin-top:-4px">${s?'This replaces the current plan and clears the design on it.':'Set the scale first.'}</div>`;
    }
    el.innerHTML=h;
    el.querySelectorAll('[data-f]').forEach(inp=>{ const i=+inp.dataset.i, f=inp.dataset.f;
      inp.addEventListener('keydown', e=>e.stopPropagation());
      inp.addEventListener(f==='name'?'input':'change', ()=>{ T.rooms[i][f]=inp.value; });
      inp.addEventListener('focus', ()=>{ T.hi=i; draw(); el.querySelectorAll('tr[data-row]').forEach(tr=>tr.classList.toggle('hi', +tr.dataset.row===i)); }); });
    if(T.keyForm) SCClaude.wireKeyForm(document.getElementById('ptKey'), saved=>{ T.keyForm=false; side(); if(saved) readWithClaude(); });
    const vh=modal.querySelector('.pt-vhint');
    vh.style.display = T.work ? '' : 'none';
    vh.textContent = T.scaleMode ? 'Click two points a known distance apart. Esc to cancel.' : 'Scroll to zoom, drag to pan';
  }

  /* ---------------- viewer: the plan + what was traced ---------------- */
  function fit(){ const v=modal&&modal.querySelector('.pt-view'); if(!v||!T.work) return; const W=v.clientWidth, H=v.clientHeight;
    const s=Math.min(W/T.work.width, H/T.work.height)*0.94; T.view={ s, ox:(W-T.work.width*s)/2, oy:(H-T.work.height*s)/2 }; draw(); }
  function draw(){
    if(!modal) return; const v=modal.querySelector('.pt-view'), c=v.querySelector('canvas'), dpr=window.devicePixelRatio||1;
    c.width=Math.round(v.clientWidth*dpr); c.height=Math.round(v.clientHeight*dpr);
    const x=c.getContext('2d'); x.setTransform(1,0,0,1,0,0); x.clearRect(0,0,c.width,c.height);
    if(!T.work) return; const {s,ox,oy}=T.view;
    x.setTransform(dpr*s,0,0,dpr*s,dpr*ox,dpr*oy); x.imageSmoothingQuality='high'; x.drawImage(T.work,0,0);
    const det=T.det, px=1/s;
    if(det && det.ok){
      const shown=(r,i)=>T.showN==null || i<T.showN, rooms=T.rooms.filter(shown);                  // a trace being played: the rooms found so far
      T.rooms.forEach((r,i)=>{ if(!shown(r,i)) return; x.fillStyle=PAL[i%PAL.length]+(T.hi===i?'66':'33'); r.det.parts.forEach(p=>x.fillRect(p.x0,p.y0,p.x1-p.x0,p.y1-p.y0)); });
      if(T.showWalls!==false){ x.strokeStyle='#E71C24'; x.lineWidth=2*px; x.beginPath(); det.walls.forEach(w=>{ x.moveTo(w.x0,w.y0); x.lineTo(w.x1,w.y1); }); x.stroke(); }
      x.setLineDash([5*px,4*px]); x.strokeStyle='#284180'; x.lineWidth=1.5*px; x.beginPath();
      rooms.forEach(r=> r.det.open.forEach(e=>{ const A=r.det.parts[e.a]; if(e.vertical){ x.moveTo(A.x1, det.ys[e.lo]); x.lineTo(A.x1, det.ys[e.hi+1]); } else { x.moveTo(det.xs[e.lo], A.y1); x.lineTo(det.xs[e.hi+1], A.y1); } }));
      x.stroke(); x.setLineDash([]);
      T.rooms.forEach((r,i)=>{ if(!shown(r,i)) return; const p=r.det.parts[0], cx=(p.x0+p.x1)/2, cy=(p.y0+p.y1)/2, rad=11*px;
        x.beginPath(); x.arc(cx,cy,rad,0,Math.PI*2); x.fillStyle=PAL[i%PAL.length]; x.fill(); x.lineWidth=1.5*px; x.strokeStyle='#fff'; x.stroke();
        x.fillStyle='#fff'; x.font=`800 ${12*px}px Inter,Arial`; x.textAlign='center'; x.textBaseline='middle'; x.fillText(String(i+1), cx, cy+0.5*px);
        if(r.name){ x.font=`700 ${11*px}px Inter,Arial`; x.fillStyle='#1b2230'; x.fillText(r.name, cx, cy+20*px); } });
    }
    if(T.pts.length){ x.strokeStyle='#E71C24'; x.fillStyle='#E71C24'; x.lineWidth=2*px;
      T.pts.forEach(p=>{ x.beginPath(); x.arc(p.x,p.y,4*px,0,Math.PI*2); x.fill(); });
      if(T.pts.length===2){ x.beginPath(); x.moveTo(T.pts[0].x,T.pts[0].y); x.lineTo(T.pts[1].x,T.pts[1].y); x.stroke(); } }
  }
  let drag=null, winWired=false;
  function wireViewer(v){
    const c=v.querySelector('canvas');
    const pt=e=>{ const b=modal.querySelector('.pt-view canvas').getBoundingClientRect(); return { x:(e.clientX-b.left-T.view.ox)/T.view.s, y:(e.clientY-b.top-T.view.oy)/T.view.s }; };
    c.addEventListener('wheel', e=>{ if(!T.work) return; e.preventDefault(); const b=c.getBoundingClientRect(), mx=e.clientX-b.left, my=e.clientY-b.top;
      const f=e.deltaY<0?1.12:1/1.12, ns=Math.max(0.05, Math.min(12, T.view.s*f));
      T.view.ox=mx-(mx-T.view.ox)*(ns/T.view.s); T.view.oy=my-(my-T.view.oy)*(ns/T.view.s); T.view.s=ns; draw(); }, {passive:false});
    c.addEventListener('mousedown', e=>{ if(!T.work) return;
      if(T.scaleMode===1||T.scaleMode===2){ e.preventDefault(); let p=pt(e);   // no default focus change: the length box gets it
        if(T.scaleMode===2){ const a=T.pts[0], dx=Math.abs(p.x-a.x), dy=Math.abs(p.y-a.y);   // snap to straight when nearly level or plumb
          if(dy<dx*0.06) p.y=a.y; else if(dx<dy*0.06) p.x=a.x; T.pts[1]=p; T.scaleMode=3; side(); const i=modal.querySelector('#ptLen'); if(i) i.focus(); }
        else { T.pts=[p]; T.scaleMode=2; side(); }
        draw(); return; }
      drag={x:e.clientX, y:e.clientY, ox:T.view.ox, oy:T.view.oy, moved:false}; });
    if(winWired) return; winWired=true;                // window listeners once, whichever wizard is open
    window.addEventListener('mousemove', e=>{ if(!drag||!modal) return; T.view.ox=drag.ox+e.clientX-drag.x; T.view.oy=drag.oy+e.clientY-drag.y; if(Math.abs(e.clientX-drag.x)+Math.abs(e.clientY-drag.y)>3) drag.moved=true; draw(); });
    window.addEventListener('mouseup', e=>{ if(!drag) return; const was=drag; drag=null; if(!modal || was.moved || !T.det || !T.det.ok) return;
      const p=pt(e), i=T.rooms.findIndex(r=>r.det.parts.some(q=>p.x>q.x0&&p.x<q.x1&&p.y>q.y0&&p.y<q.y1)); T.hi=i; side(); draw();
      const inp=modal.querySelector(`[data-f=name][data-i="${i}"]`); if(inp) inp.focus(); });
    window.addEventListener('resize', ()=>{ if(modal) fit(); });
  }

  /* ---------------- apply: the trace becomes the SpaceCraft plan ---------------- */
  // which traced room plays which part in the design reveal (it looks rooms up by these names)
  const ROLE_LABEL = { bed1:'M. Bedroom', bed2:'Bedroom 2', bed3:'Bedroom 3', living:'Living cum dining', kitchen:'Kitchen', dress:'Dress', foyer:'Vestibule' };
  function assignRoles(list){
    const pick=(t)=>list.filter(r=>r.type===t).sort((a,b)=>b.det.area-a.det.area);
    const beds=pick('bedroom'); const mi=beds.findIndex(r=>/master|^m\.?\s*bed/i.test(r.name)); if(mi>0) beds.unshift(beds.splice(mi,1)[0]);
    beds.slice(0,3).forEach((r,i)=>r.role='bed'+(i+1));
    const lv=pick('living')[0]||pick('dining')[0]; if(lv) lv.role='living';
    [['kitchen','kitchen'],['dress','dress'],['foyer','foyer']].forEach(([t,role])=>{ const r=pick(t)[0]; if(r) r.role=role; });
  }
  function labelFor(r, i, used){
    let base = r.name || (r.role ? ROLE_LABEL[r.role] : (TYPES.find(t=>t[0]===r.type)||[,'Room'])[1]);
    let l=base, k=2; while(used.has(l)) l=base+' '+(k++); used.add(l); return l;
  }
  function applyToCanvas(){
    const s=T.pxPerFt, det=T.det; if(!s || !det || !det.ok) return;
    const hasDesign = layer.find('.modular').length || layer.find('.sku').length;
    if(hasDesign && !confirm('Replace the current plan? The design on it, its options and its quotation versions will be cleared.')) return;
    const keep=T.rooms.filter(r=>r.type!=='shaft');
    assignRoles(keep);
    // clear the current plan and design
    selectNode(null);
    ['.modular','.sku','.rug'].forEach(sel=>layer.find(sel).forEach(n=>n.destroy()));
    layer.find('.room').forEach(r=>{ (r.openings||[]).forEach(o=>o.destroy()); if(r.wallsGroup) r.wallsGroup.destroy(); if(r.labelNode) r.labelNode.destroy(); r.destroy(); });
    layer.find('.opening').forEach(o=>o.destroy());
    if(typeof ROOM_LAYOUT!=='undefined') Object.keys(ROOM_LAYOUT).forEach(k=>delete ROOM_LAYOUT[k]);   // those overrides were for the sample 3 BHK
    const P=60, minX=Math.min(...keep.flatMap(r=>r.det.parts.map(p=>p.x0))), minY=Math.min(...keep.flatMap(r=>r.det.parts.map(p=>p.y0)));
    const W=v=> v/s*FT, X=v=> P+(v-minX)/s*FT, Y=v=> P+(v-minY)/s*FT;
    const used=new Set();
    keep.forEach((r,i)=>{
      const label=labelFor(r, i, used), rtype=RTYPE[r.type]||'room';
      r.nodes=r.det.parts.map((p,pi)=>{ const n=makeRoom(X(p.x0), Y(p.y0), W(p.x1-p.x0), W(p.y1-p.y0), label);
        n.setAttrs({ rtype, traced:true, group: r.det.parts.length>1 ? 'trace'+i : null }); if(pi===0 && r.role) n.setAttr('role', r.role);
        if(r.pw>0 && r.pd>0) n.setAttr('printed', { w:r.pw, d:r.pd, text:r.printed||'' });          // the plan check compares against it
        return n; });
      r.det.open.forEach(e=>{                        // sharedEdges lists each touching pair once
        const A=r.nodes[e.a], B=r.nodes[e.b];
        const lo = e.vertical ? Y(det.ys[e.lo]) : X(det.xs[e.lo]), hi = e.vertical ? Y(det.ys[e.hi+1]) : X(det.xs[e.hi+1]);
        openEdge(A, e.sideA, lo, hi); openEdge(B, e.sideB, lo, hi); });
    });
    if(T.doors) autoOpenings();
    T.applied={ s, minX, minY }; T.inkGray=null;                                      // for snapping rooms to the drawing (js/planedit.js)
    setOverlay(s, minX, minY);
    restackFloor(); updateSummary(); layer.batchDraw(); zoomFit();
    const n=keep.length, beds=keep.filter(r=>r.type==='bedroom').length;
    const carpet=Math.round(layer.find('.room').filter(r=>r.getAttr('rtype')!=='balcony').reduce((t,r)=>t+Math.max(0,r.width()/FT-0.4)*Math.max(0,r.height()/FT-0.4),0)/10)*10;
    closeWizard();
    // the plan arrives as a draft: js/planstage.js opens its check (missed rooms, sizes, doors); the design waits for it to be final
    document.dispatchEvent(new CustomEvent('sc:traced', { detail:{ name:T.fileName.replace(/\.[^.]+$/,''), line:`${beds?beds+' BHK · ':''}about ${carpet.toLocaleString('en-IN')} sq.ft inside · from ${T.fileName}`,
      missed:(T.missedList||[]).slice(), notes:T.notes||'' } }));
    if(!window.PlanStage) showNext(n, carpet);
  }
  // no wall on this stretch of a room's side (two rectangles of one L-shaped room meet here)
  function openEdge(room, side, lo, hi){
    const horiz=(side==='T'||side==='B'), start=horiz?room.x():room.y(), w=Math.max(4, hi-lo);   // the whole stretch: no sliver of wall where two open edges meet
    const og=createOpening(room, side, (lo+hi)/2-start, 'door');
    og.setAttrs({ open:true, slide:false, wpx:w, off:(lo+hi)/2-start, dh:WALL_OPEN_DH });
    clampOpenings(room); layoutOpenings(room); buildOpeningVisual(og); renderWalls(room);
    return og;
  }
  const WALL_OPEN_DH = 12;   // taller than the 9 ft walls: the 3D view builds no lintel over it

  /* Replace the plan with a list of rooms in FEET (wall centre-lines): [{label, rtype, role, x, y, w, h,
     group}]. Rooms sharing a `group` are one open space: where they touch there is no wall. Used by the
     template homes (js/templates.js). Doors + windows follow the rule-based guess unless doors:false. */
  function clearPlan(){
    selectNode(null);
    ['.modular','.sku','.rug'].forEach(sel=>layer.find(sel).forEach(n=>n.destroy()));
    layer.find('.room').forEach(r=>{ (r.openings||[]).forEach(o=>o.destroy()); if(r.wallsGroup) r.wallsGroup.destroy(); if(r.labelNode) r.labelNode.destroy(); r.destroy(); });
    layer.find('.opening').forEach(o=>o.destroy());
    if(typeof ROOM_LAYOUT!=='undefined') Object.keys(ROOM_LAYOUT).forEach(k=>delete ROOM_LAYOUT[k]);
    removeOverlay(); T.applied=null;
  }
  function replacePlan(spec){
    clearPlan();
    const P=60, minX=Math.min(...spec.rooms.map(r=>r.x)), minY=Math.min(...spec.rooms.map(r=>r.y));
    const nodes=spec.rooms.map(r=>{ const n=makeRoom(P+(r.x-minX)*FT, P+(r.y-minY)*FT, r.w*FT, r.h*FT, r.label);
      n.setAttrs({ rtype:r.rtype||'room', template:spec.id||null, group:r.group||null }); if(r.role) n.setAttr('role', r.role); return n; });
    const eps=2, minOpen=3*FT;                // a shorter touch is a corner meeting a wall, not an opening
    for(let i=0;i<nodes.length;i++) for(let j=i+1;j<nodes.length;j++){ const A=nodes[i], B=nodes[j]; if(!A.getAttr('group') || A.getAttr('group')!==B.getAttr('group')) continue;
      const ax0=A.x(), ax1=A.x()+A.width(), ay0=A.y(), ay1=A.y()+A.height(), bx0=B.x(), bx1=B.x()+B.width(), by0=B.y(), by1=B.y()+B.height();
      const vy=[Math.max(ay0,by0), Math.min(ay1,by1)], hx=[Math.max(ax0,bx0), Math.min(ax1,bx1)];
      if(Math.abs(ax1-bx0)<eps && vy[1]-vy[0]>=minOpen){ openEdge(A,'R',vy[0],vy[1]); openEdge(B,'L',vy[0],vy[1]); }
      else if(Math.abs(bx1-ax0)<eps && vy[1]-vy[0]>=minOpen){ openEdge(B,'R',vy[0],vy[1]); openEdge(A,'L',vy[0],vy[1]); }
      else if(Math.abs(ay1-by0)<eps && hx[1]-hx[0]>=minOpen){ openEdge(A,'B',hx[0],hx[1]); openEdge(B,'T',hx[0],hx[1]); }
      else if(Math.abs(by1-ay0)<eps && hx[1]-hx[0]>=minOpen){ openEdge(B,'B',hx[0],hx[1]); openEdge(A,'T',hx[0],hx[1]); } }
    if(spec.doors!==false) autoOpenings();
    restackFloor(); updateSummary(); layer.batchDraw();
    return nodes;
  }

  /* ---------------- next step: design the traced home for a customer ---------------- */
  let nextTimer=null;
  function showNext(n, carpet){
    hideNext();
    const el=document.createElement('div'); el.id='ptNext'; document.getElementById('stageWrap').appendChild(el);
    let shown;
    const paint=()=>{ const c=(typeof currentCustomer!=='undefined'&&currentCustomer)||null, ready=!!(c&&c.signals&&c.persona);
      if(shown===(c&&c.id)) return; shown=c&&c.id;                  // redraw only when the customer changes (never under a click)
      el.innerHTML=`<div class="pn-t"><b>Plan ready</b> · ${n} rooms · about ${carpet.toLocaleString('en-IN')} sq.ft inside</div>
        <div class="pn-s">Next: design it from a customer's brief, with the HomeLane catalogue and live costs.</div>
        <div class="pn-b">${ready?`<button class="pn-go" data-a="go">&#10024; Design it for ${c.name.split(' &')[0].split(' ')[0]}${c.name.includes('&')?' & family':''}</button>`:''}
          <button class="pn-c" data-a="pick">${ready?'Another customer':'Choose a customer'}</button><button class="pn-x" data-a="x">&times;</button></div>`; };
    paint(); nextTimer=setInterval(paint, 1200);
    el.onclick=e=>{ const a=e.target.closest('[data-a]'); if(!a) return;
      if(a.dataset.a==='go'){ hideNext(); const key=Object.keys(CUSTOMERS).find(k=>CUSTOMERS[k]===currentCustomer); designReveal(key); }
      else if(a.dataset.a==='pick'){ if(typeof openCustomerPicker==='function') openCustomerPicker(); }
      else hideNext(); };
  }
  function hideNext(){ clearInterval(nextTimer); nextTimer=null; const el=document.getElementById('ptNext'); if(el) el.remove(); }
  document.addEventListener('sc:home', hideNext);

  /* ---------------- the plan as a see-through overlay on the canvas ---------------- */
  const OV={ layer:null, img:null };
  function setOverlay(s, minX, minY){
    removeOverlay();
    const w=T.work, c=document.createElement('canvas'); c.width=w.width; c.height=w.height;
    const src=w.getContext('2d').getImageData(0,0,w.width,w.height), out=c.getContext('2d').createImageData(w.width,w.height);
    for(let p=0;p<src.data.length;p+=4){ const l=0.299*src.data[p]+0.587*src.data[p+1]+0.114*src.data[p+2], a=Math.max(0,Math.min(255,(235-l)*1.6));
      out.data[p]=231; out.data[p+1]=28; out.data[p+2]=36; out.data[p+3]=a; }          // dark lines -> crimson, paper -> clear
    c.getContext('2d').putImageData(out,0,0);
    OV.layer=new Konva.Layer({listening:false}); stage.add(OV.layer); uiLayer.moveToTop();
    OV.img=new Konva.Image({ image:c, x:60-minX/s*FT, y:60-minY/s*FT, scaleX:FT/s, scaleY:FT/s, opacity:0.55 });
    OV.layer.add(OV.img); OV.layer.batchDraw();
    // its style, also when no plan was traced on this page (a home opened with its plan's drawing: the bar sat under the
    // canvas, its Hide and Remove unclickable, PD 13 Dec 2026); top right, clear of the floor buttons at the top left
    if(!document.getElementById('ptCss')){ const st=document.createElement('style'); st.id='ptCss'; st.textContent=CSS; document.head.appendChild(st); }
    let bar=document.getElementById('ptOverlayBar');
    if(!bar){ bar=document.createElement('div'); bar.id='ptOverlayBar'; document.getElementById('stageWrap').appendChild(bar); }
    bar.innerHTML=`Plan overlay <input type="range" min="0" max="100" value="55"><button data-o="hide">Hide</button><button data-o="remove">Remove</button>`;
    bar.querySelector('input').oninput=e=>{ OV.img.opacity(e.target.value/100); OV.layer.batchDraw(); };
    // Hide is remembered in this browser (PD, 15 Dec 2026: "clean the canvas behind it"): a home opened later starts with the
    // drawing hidden until Show
    const hid=()=>{ try{ return localStorage.getItem('sc.planOverlay')==='off'; }catch(e){ return false; } };
    if(hid()){ OV.layer.visible(false); bar.querySelector('[data-o=hide]').textContent='Show'; }
    bar.querySelector('[data-o=hide]').onclick=e=>{ const v=!OV.layer.visible(); OV.layer.visible(v); e.target.textContent=v?'Hide':'Show'; try{ localStorage.setItem('sc.planOverlay', v ? 'on' : 'off'); }catch(x){} };
    bar.querySelector('[data-o=remove]').onclick=removeOverlay;
  }
  // the drawing lies under the 2D plan only: in 3D its bar would sit over the 3D view's own controls at the top right (PD, 13 Dec 2026)
  if(typeof window.setView==='function' && !window.setView._pt){ const _sv=window.setView;
    window.setView=function(mode){ const r=_sv.apply(this, arguments); const b=document.getElementById('ptOverlayBar'); if(b) b.style.display = mode==='3d' ? 'none' : ''; return r; };
    window.setView._pt=true; }
  function removeOverlay(){ if(OV.layer){ OV.layer.destroy(); OV.layer=null; OV.img=null; } const b=document.getElementById('ptOverlayBar'); if(b) b.remove(); }

  /* ---------------- engine glue: open edges (no wall, no door) ---------------- */
  const isOpen = o => !!(o && o.getAttr && o.getAttr('open'));
  const withoutOpen = (rooms, fn) => { const saved=rooms.map(r=>[r, r.openings]); rooms.forEach(r=>{ r.openings=(r.openings||[]).filter(o=>!isOpen(o)); });
    try{ return fn(); } finally { saved.forEach(([r,o])=>{ r.openings=o; }); } };
  const _vis=window.buildOpeningVisual;
  window.buildOpeningVisual=function(og){
    if(!isOpen(og)) return _vis.apply(this, arguments);
    og.destroyChildren(); const side=og.getAttr('side'), w=og.getAttr('wpx'), horiz=(side==='T'||side==='B');
    og.add(horiz ? new Konva.Rect({x:-w/2,y:-8,width:w,height:16,fill:'#000',opacity:0.001}) : new Konva.Rect({x:-8,y:-w/2,width:16,height:w,fill:'#000',opacity:0.001}));
    og.add(new Konva.Line({ points: horiz?[-w/2,0,w/2,0]:[0,-w/2,0,w/2], stroke:'#c3cbe0', strokeWidth:1, dash:[4,4] }));
  };
  const _sw=window.swingSpansOnSide;
  window.swingSpansOnSide=function(room){ const a=arguments, t=this; return withoutOpen([room], ()=>_sw.apply(t, a)); };
  const _ko=window.furnitureKeepouts;
  window.furnitureKeepouts=function(){ const a=arguments, t=this; return withoutOpen(layer.find('.room'), ()=>_ko.apply(t, a)); };
  const _op=window.openingProps;
  window.openingProps=function(op){
    if(!isOpen(op)) return _op.apply(this, arguments);
    return `<div class="pn">Open edge</div><div class="empty" style="margin:6px 0 10px">No wall here: two parts of one room meet. Delete it to put a wall back.</div>`
      + `<button class="btn danger" onclick="deleteSelected()">Put a wall here</button>`;
  };
  const _sum=window.updateSummary;
  window.updateSummary=function(){ const r=_sum.apply(this, arguments);
    const el=document.getElementById('sumOpenings'); if(el){ let d=0,w=0; layer.find('.opening').forEach(o=>{ if(isOpen(o)) return; o.getAttr('openType')==='door'?d++:w++; }); el.textContent=d+' / '+w; }
    return r; };
  // the design reveal stages kitchen, bedrooms, then living, by the sample plan's room names; on a traced or
  // template plan, match those stages by room type too, so every room fades in at its turn
  const STAGE={ 'Kitchen':['kitchen','utility','service'], 'M. Bedroom':['bed','dress','toilet','stoilet'], 'Living cum dining':['living','vestibule','passage','study','pooja','store','room'] };
  const _rvn=window._rvNodes;
  if(_rvn) window._rvNodes=function(sel, labels){ const base=_rvn.apply(this, arguments), types=new Set(labels.flatMap(l=>STAGE[l]||[]));
    if(!types.size) return base;
    return base.concat(layer.find(sel).filter(n=>{ if(base.includes(n)) return false; const r=roomOf(n); return r && types.has(r.getAttr('rtype')) && !STAGE_LABELS.has(r.getAttr('roomLabel')); })); };
  const STAGE_LABELS=new Set(['Kitchen','M. Bedroom','Dress','Bedroom 2','Bedroom 3','Living cum dining']);
  // two parts of one open space never get a door between them (the rule-based doors don't know they're one room)
  const _adp=window.addDoorPair;
  window.addDoorPair=function(A, sideA, nb){ const g=A&&A.getAttr&&A.getAttr('group');
    if(g && nb && nb.node && nb.node.getAttr('group')===g) return; return _adp.apply(this, arguments); };
  // the design reveal finds rooms by name; a traced plan keeps its own names, so fall back to the role
  // no corner post where both walls meeting at a corner are open (it would stand alone in the open space)
  const _rw=window.renderWalls;
  window.renderWalls=function(room){
    const r=_rw.apply(this, arguments);
    const ops=(room.openings||[]).filter(isOpen), g=room.wallsGroup;
    if(!ops.length || !g) return r;
    const len={ T:room.width(), B:room.width(), L:room.height(), R:room.height() }, e=3;
    const openAt=(side, atStart)=>ops.some(o=>o.getAttr('side')===side && (atStart ? o.getAttr('off')-o.getAttr('wpx')/2<=e : o.getAttr('off')+o.getAttr('wpx')/2>=len[side]-e));
    const posts=g.getChildren().slice(0,4);                                   // drawn first: TL, TR, BL, BR
    [['T',true,'L',true],['T',false,'R',true],['B',true,'L',false],['B',false,'R',false]].forEach(([s1,a1,s2,a2],i)=>{ if(posts[i] && openAt(s1,a1) && openAt(s2,a2)) posts[i].destroy(); });
    layer.batchDraw();
    return r;
  };
  const _rbl=window.roomByLabel;
  window.roomByLabel=function(name){ const r=_rbl.apply(this, arguments); if(r) return r;
    const role=Object.keys(ROLE_LABEL).find(k=>ROLE_LABEL[k]===name); return role ? layer.find('.room').find(n=>n.getAttr('role')===role) : undefined; };

  /* ---------------- tool rail button ---------------- */
  (function(){
    const rail=document.getElementById('tools'); if(!rail) return;
    const b=document.createElement('button'); b.className='tool'; b.id='planTool'; b.title='Import a floor plan and trace its walls';
    b.innerHTML='<svg viewBox="0 0 24 24" fill="none"><path d="M6 3h8l4 4v14H6z" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"/><path d="M14 3v4h4M9 12h6M9 12v5M12 12v5M9 17h6" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/></svg>Plan';
    b.onclick=()=>window.PlanTrace.open();                                              // through PlanTrace, so a locked quotation can refuse it (js/lock.js)
    const sep=rail.querySelector('.tool-sep'); rail.insertBefore(b, sep||null);
  })();

  /* ---------------- snapping to the plan drawing (used by js/planedit.js) ---------------- */
  // canvas <-> plan image, for the plan last applied (while its overlay is on the canvas)
  const live = () => !!(T.applied && OV.layer && T.work);
  const toImg = (v, axis) => (v-60)*T.applied.s/FT + (axis==='x' ? T.applied.minX : T.applied.minY);
  const toCanvas = (v, axis) => 60 + (v-(axis==='x' ? T.applied.minX : T.applied.minY))/T.applied.s*FT;
  // the traced walls as lines on the canvas: vertical ones { v:x, lo, hi } and horizontal ones { v:y, lo, hi }
  function wallLines(){
    if(!live() || !T.det || !T.det.ok) return { xs:[], ys:[] };
    const xs=[], ys=[]; T.det.walls.forEach(w=>{ if(Math.abs(w.x0-w.x1)<1) xs.push({ v:toCanvas(w.x0,'x'), lo:toCanvas(Math.min(w.y0,w.y1),'y'), hi:toCanvas(Math.max(w.y0,w.y1),'y') });
      else ys.push({ v:toCanvas(w.y0,'y'), lo:toCanvas(Math.min(w.x0,w.x1),'x'), hi:toCanvas(Math.max(w.x0,w.x1),'x') }); });
    return { xs, ys };
  }
  // the darkest wall-like band of ink near `pos` along an edge from lo to hi (canvas units): a wall the
  // drawing shows even where the trace made no room edge (a light partition). Returns its centre, or null
  function snapInk(vertical, pos, lo, hi, tol){
    if(!live()) return null;
    const W=T.work.width, Hh=T.work.height;
    if(!T.inkGray){ const d=T.work.getContext('2d').getImageData(0,0,W,Hh).data, g=new Uint8Array(W*Hh); for(let i=0,j=0;i<d.length;i+=4,j++) g[j]=(d[i]*299+d[i+1]*587+d[i+2]*114)/1000; T.inkGray=g; }
    const g=T.inkGray, ax=vertical?'x':'y', bx=vertical?'y':'x';
    const c=toImg(pos, ax), r=Math.max(2, tol*T.applied.s/FT), a=toImg(Math.min(lo,hi), bx), b=toImg(Math.max(lo,hi), bx);
    const a0=Math.max(0, Math.round(a+(b-a)*0.1)), b0=Math.min(vertical?Hh-1:W-1, Math.round(b-(b-a)*0.1)); if(b0-a0<4) return null;
    const step=Math.max(1, Math.floor((b0-a0)/60)), dark=k=>{ let t=0, n=0; for(let q=a0;q<=b0;q+=step){ const px=vertical ? g[q*W+k] : g[k*W+q]; if(px!=null){ t+=px<128?1:0; n++; } } return n ? t/n : 0; };
    const k0=Math.max(0, Math.round(c-r)), k1=Math.min(vertical?W-1:Hh-1, Math.round(c+r)), prof=[];
    for(let k=k0;k<=k1;k++) prof.push(dark(k));
    const kmax=vertical?W-1:Hh-1, reach=Math.round(2*r);
    let best=null; for(let i=0;i<prof.length;i++){ if(prof[i]<0.5) continue; let j=i; while(j+1<prof.length && prof[j+1]>=0.5) j++;
      let s=k0+i, e=k0+j;                                                                // a band running past the window: find its true edges
      if(i===0) while(s>0 && k0+i-s<reach && dark(s-1)>=0.5) s--;
      if(j===prof.length-1) while(e<kmax && e-(k0+j)<reach && dark(e+1)>=0.5) e++;
      const mid=(s+e)/2, dd=Math.abs(mid-c); if(!best || dd<best.dd) best={ mid, dd }; i=j; }
    return best ? toCanvas(best.mid, ax) : null;
  }
  // the drawing behind the plan on the canvas, to keep with a confirmed plan (js/planlib.js): the image,
  // where it sits, its scale and the walls found in it (snapping and inside sizes use them)
  function exportTrace(){
    if(!T.applied || !T.work || !T.det || !T.det.ok) return null;
    const MAX=1600, k=Math.min(1, MAX/Math.max(T.work.width, T.work.height)), c=document.createElement('canvas');
    c.width=Math.round(T.work.width*k); c.height=Math.round(T.work.height*k); c.getContext('2d').drawImage(T.work, 0, 0, c.width, c.height);
    return { image:c.toDataURL('image/jpeg', 0.85), k, w:T.work.width, h:T.work.height, applied:Object.assign({}, T.applied), pxPerFt:T.pxPerFt,
      thick:T.det.thick, thin:T.det.thin, walls:(T.det.walls||[]).map(w=>({ x0:w.x0, y0:w.y0, x1:w.x1, y1:w.y1 })), fileName:T.fileName, fp:T.fp };
  }
  function restoreTrace(d){
    return new Promise(res=>{
      if(!d || !d.image){ res(false); return; }
      const im=new Image();
      im.onload=()=>{ const c=document.createElement('canvas'); c.width=d.w; c.height=d.h; c.getContext('2d').drawImage(im, 0, 0, d.w, d.h);   // back to the size it was traced at
        T.work=c; T.applied=Object.assign({}, d.applied); T.pxPerFt=d.pxPerFt; T.det={ ok:true, thick:d.thick, thin:d.thin, walls:d.walls||[] }; T.inkGray=null;
        T.fileName=d.fileName||''; T.fp=d.fp||null; T.rooms=[]; T.match=null;
        setOverlay(d.applied.s, d.applied.minX, d.applied.minY); res(true); };
      im.onerror=()=>res(false); im.src=d.image; });
  }
  // wall thickness on this plan, in feet: { outer, inner }
  function wallFt(){ if(!T.applied || !T.det || !T.det.ok) return null; return { outer:T.det.thick/T.pxPerFt, inner:T.det.thin/T.pxPerFt }; }

  window.PlanTrace={ open:openWizard, openWith, close:closeWizard, detect, scaleFromPrinted, clearPx, removeOverlay, replacePlan, clearPlan, openEdge, wallLines, snapInk, wallFt, exportTrace, restoreTrace, _state:T };
})();
