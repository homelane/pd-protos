/* ===================== js/wardrobe_props3d.js: what a glass wardrobe shows inside =====================
   PD, 11 Dec 2026: "if it's a glass wardrobe, then we'll be able to see clothes and everything else that's kept inside.
   We'll also need to generate and keep them in sufficient volume." So a wardrobe seen through its glass is kept as an
   Indian home keeps one: shirts, kurtas, sarees, dresses, jackets and trousers on their hangers; folded shirts, tees, jeans,
   towels, sarees and linen in stacks; shoes and sandals in pairs, handbags, a suitcase, storage boxes, baskets, a hat, ties
   and belts. Drawing only, as js/style3d.js's things: no node, no price, no change to the plan, the units or the quote.

   Everything is made here, on canvases and in code, nothing from outside: two texture sheets of 16 patterns each
   (fabric: plain, khadi slub, pinstripe, gingham, madras, butti, floral, block print, ikat, a saree's body and border,
   denim, knit, terry, bandhani, silk, zari brocade; goods: leather, pebbled, suede, patent, canvas, kraft, wicker, cane,
   wood, velvet, a ridged shell, quilting, rubber, straw, jute, plastic), and each thing a shape made of rings with its
   folds, its soft shading in the folds and on its underside, and many variants (colour by family, a second colour for its
   print or border, its pattern, its length and drape), so a full wardrobe never repeats one look.
   Drawn instanced: every thing of a kind in a wardrobe is one draw (one InstancedMesh per kind and variant, its own colour,
   second colour and pattern per copy), and every wardrobe shares the two materials and the shapes, so a home with
   several glass wardrobes stays fast.

   Units: SpaceCraft's world units, feet (304.8 mm), in the wardrobe group's own frame as js/view3d.js builds a module:
   x across it (left to right), y up from the floor, z from its back (-) to its front (+). (Inside, things are made in
   metres, under one group scaled back to feet.)

   A zone is one place things are kept, in that frame:
     { kind:'rail',   x0, x1, y, z, drop, zb, zf, floor }   a hanging rail: from x0 to x1 at height y (its centre) and depth z,
                                                          drop the clear height under it; zb and zf the inside's back and
                                                          front; floor the height of what is under the clothes (the bay's
                                                          floor), when they hang over it
     { kind:'shelf',  x0, x1, y, h, z0, z1, use }          a shelf's top at y with h clear over it, z0 to z1 deep; use, if
                                                          given: 'top', 'folded', 'bags', 'shoes', 'mixed', 'boxes'
     { kind:'drawer', x0, x1, y, h, z0, z1 }               an internal drawer's inside
     { kind:'shoe',   x0, x1, y, h, z0, z1 }               a shoe rack
   Any zone may carry draw:true (with board:'shelf'|'rail'|'divider'|'drawer') when the wardrobe's model has no such part
   (js/hl_catalogue.js drops a solid-fronted wardrobe's internals): the filler then draws the shelf, rail or drawer front too.

   SCWardrobeProps.fill(group, zones, { density, palette, seed, who, shadows, board })
       fills each zone the way people keep it and puts it all under one child of group (named 'wardrobeProps'), replacing
       what an earlier fill put there. density 0 (sparse: a few things, gaps, a spare hanger) to 1 (full), or 'sparse',
       'light', 'lived', 'full'; palette 'neutral' (the default: what the reference study's glass wardrobes keep), 'mixed', 'everyday', 'festive', 'earthy', 'pastel', 'mono' or a list of colours;
       seed any number or string (the same seed, the same wardrobe; default: the wardrobe's own node); who 'both' (his
       and hers, bay by bay), 'her', 'him' or 'kid'. Returns { group, instances, meshes, kinds }.
   SCWardrobeProps.zonesOf(group)  the zones of a placed wardrobe: its model's own shelves and rail where it has them
       (a wardrobe with glass fronts keeps them), else its bays as SpaceCraft plans them (js/hl_complete.js
       HL_INTERNALS_OF: hanging, long hanging, shelves, drawers, sized by the catalogue's internals) to be drawn.
       Returns { zones, bays, box, from }. SKU Creator V3 builds a wardrobe as a box and fronts, its internals a layer of
       their own laid into the finished box (its src/internals.mjs: zones top, hang short or long, shelves, drawers), so a
       V3 wardrobe's zones map one to one onto these.
   SCWardrobeProps.fillWardrobe(group, opts)  zonesOf, then fill. SCWardrobeProps.clear(group)
   SCWardrobeProps.isGlass(group)  whether its fronts are glass (see-through), so worth filling
   SCWardrobeProps.wardrobes(scene, { glass })  the wardrobe groups view3d placed in a scene (HL_IS_WARDROBE), glass only
       if asked
   SCWardrobeProps.paletteFor(lookId)  the palette for one of js/style3d.js's looks
   SCWardrobeProps.kinds()  every kind of thing [{ id, name, group }]; .make(kind, opts) one thing alone (the preview page)
   SCWardrobeProps.stats()  how much is made and cached
   The preview: wardrobe-props.html (?density=0.2&seed=7&view=front ...). */
(function(){
  if(typeof THREE==='undefined') return;
  const FT=0.3048, MM=0.001, TAU=Math.PI*2;
  const clamp=(x, a, b)=>x<a ? a : x>b ? b : x, lerp=(a, b, t)=>a+(b-a)*t;
  const smooth=(a, b, x)=>{ const t=clamp((x-a)/(b-a), 0, 1); return t*t*(3-2*t); };
  const spow=(x, e)=>Math.sign(x)*Math.pow(Math.abs(x), e);

  /* ---------------- seeded randomness: the same seed, the same wardrobe ---------------- */
  function hashStr(s){ s=String(s); let h=2166136261>>>0; for(let i=0;i<s.length;i++){ h^=s.charCodeAt(i); h=Math.imul(h, 16777619)>>>0; } return h>>>0; }
  function RNG(seed){
    let a=(typeof seed==='number' && isFinite(seed) ? Math.imul(Math.floor(seed)|0, 2654435761)>>>0 : hashStr(seed)) || 0x9e3779b9;
    const r=()=>{ a=(a+0x6D2B79F5)>>>0; let t=a; t=Math.imul(t^(t>>>15), t|1); t^=t+Math.imul(t^(t>>>7), t|61); return ((t^(t>>>14))>>>0)/4294967296; };
    r.range=(lo, hi)=>lo+(hi-lo)*r();
    r.int=(lo, hi)=>lo+Math.floor(r()*(hi-lo+1));
    r.pick=arr=>arr[Math.floor(r()*arr.length)];
    r.chance=p=>r()<p;
    r.jit=s=>(r()+r()+r()-1.5)*s/1.5;
    r.weighted=obj=>{ const ks=Object.keys(obj).filter(k=>obj[k]>0); if(!ks.length) return null; let t=ks.reduce((s, k)=>s+obj[k], 0)*r(); for(const k of ks){ t-=obj[k]; if(t<=0) return k; } return ks[ks.length-1]; };
    r.shuffle=arr=>{ for(let i=arr.length-1;i>0;i--){ const j=Math.floor(r()*(i+1)); const x=arr[i]; arr[i]=arr[j]; arr[j]=x; } return arr; };
    return r;
  }
  const sub=(seed, key)=>RNG(hashStr(String(seed)+'|'+key));

  /* ---------------- the two pattern sheets, made on canvases ----------------
     Each sheet is 4 x 4 patterns, each 240 px repeating, in a 256 px cell with an 8 px wrapped gutter (so mipmaps don't
     bleed). A pattern is drawn in channels, not colours: red the weave's light and shade, green where the second colour
     goes (a stripe, a print, a border), blue where gold zari thread is, alpha the roughness. The thing's own two colours
     come in per copy, so one pattern serves every colour. */
  const TILE=256, GUT=8, IN=TILE-2*GUT, NT=4, ATL=TILE*NT;
  function tnoise(r, P, Q){ Q=Q||P; const g=new Float32Array(P*Q); for(let i=0;i<g.length;i++) g[i]=r();
    return (u, v)=>{ const x=u*P, y=v*Q, xi=Math.floor(x), yi=Math.floor(y), fx=x-xi, fy=y-yi, sx=fx*fx*(3-2*fx), sy=fy*fy*(3-2*fy);
      const x0=((xi%P)+P)%P, x1=(x0+1)%P, y0=((yi%Q)+Q)%Q, y1=(y0+1)%Q, a=g[y0*P+x0], b=g[y0*P+x1], c=g[y1*P+x0], d=g[y1*P+x1];
      return a+(b-a)*sx+(c-a)*sy+(a-b-c+d)*sx*sy; }; }
  function fbm(r, periods){ const ns=periods.map(p=>tnoise(r, p[0], p[1])), w=periods.map((_, i)=>1/Math.pow(1.7, i)), ws=w.reduce((s, x)=>s+x, 0);
    return (u, v)=>{ let s=0; for(let i=0;i<ns.length;i++) s+=w[i]*ns[i](u, v); return s/ws; }; }
  const weave=(u, v, n)=>0.5+0.5*Math.sin(TAU*u*n)*Math.sin(TAU*v*n);
  const band=(x, a, b, s)=>smooth(a-s, a+s, x)*(1-smooth(b-s, b+s, x));
  const fr=x=>x-Math.floor(x);
  const cloth=(n, u, v, k)=>0.86+0.06*weave(u, v, k||40)+0.10*(n(u, v)-0.5);

  const FABRIC_T={ plain:0, slub:1, pinstripe:2, gingham:3, madras:4, butti:5, floral:6, block:7, ikat:8, saree:9, denim:10, knit:11, terry:12, bandhani:13, silk:14, brocade:15 };
  const FABRIC=[
    /* plain weave */ r=>{ const n=fbm(r, [[8,8],[32,32],[64,64]]); return (u, v)=>[cloth(n, u, v), 0, 0, 1]; },
    /* khadi slub */  r=>{ const s=tnoise(r, 7, 110), n=fbm(r, [[16,16],[64,64]]); return (u, v)=>[0.84+0.07*s(u, v)+0.07*(n(u, v)-0.5)+0.05*weave(u, v, 48), 0, 0, 1]; },
    /* pinstripe */   r=>{ const n=fbm(r, [[16,16],[64,64]]), k=10; return (u, v)=>{ const f=fr(u*k); return [cloth(n, u, v), band(f, 0.04, 0.12, 0.012), 0, 1]; }; },
    /* gingham */     r=>{ const n=fbm(r, [[16,16],[64,64]]), k=6; return (u, v)=>{ const a=smooth(0.47, 0.53, fr(u*k))*(1-smooth(0.97, 1.0, fr(u*k))), b=smooth(0.47, 0.53, fr(v*k))*(1-smooth(0.97, 1.0, fr(v*k))); return [cloth(n, u, v), (a+b)*0.5, 0, 1]; }; },
    /* madras check */ r=>{ const n=fbm(r, [[16,16],[64,64]]), bu=[[0.05,0.2,1],[0.3,0.34,0.7],[0.55,0.75,1],[0.85,0.88,0.6]], bv=[[0.1,0.3,0.8],[0.42,0.46,0.6],[0.62,0.8,0.9]];
      return (u, v)=>{ let g=0; bu.forEach(b=>{ g=Math.max(g, band(u, b[0], b[1], 0.006)*b[2]); }); let h=0; bv.forEach(b=>{ h=Math.max(h, band(v, b[0], b[1], 0.006)*b[2]); }); return [cloth(n, u, v), clamp(g*0.75+h*0.55, 0, 1), 0, 1]; }; },
    /* butti: small paisleys and dots, staggered */ r=>{ const n=fbm(r, [[16,16],[64,64]]), k=6;
      return (u, v)=>{ const gy=v*k, row=Math.floor(gy), gx=u*k+(row%2)*0.5, cx=fr(gx)-0.5, cy=gy-row-0.5;
        const d=Math.hypot(cx*1.1, cy+0.06), tail=Math.hypot(cx-0.09, cy-0.1), dot=Math.hypot(fr(gx+0.5)-0.5, fr(gy+0.5)-0.5);
        return [cloth(n, u, v), Math.max(1-smooth(0.11, 0.15, d), 1-smooth(0.035, 0.06, tail), 1-smooth(0.03, 0.05, dot)), 0, 1]; }; },
    /* floral */ r=>{ const n=fbm(r, [[16,16],[64,64]]), k=3, off=[]; for(let i=0;i<k*k;i++) off.push([r.range(-0.12, 0.12), r.range(-0.12, 0.12), r()*TAU, r.range(0.8, 1.15)]);
      return (u, v)=>{ const gx=u*k, gy=v*k; let g=0;
        for(let dy=-1;dy<=1;dy++) for(let dx=-1;dx<=1;dx++){ const ix=Math.floor(gx)+dx, iy=Math.floor(gy)+dy, o=off[((iy%k+k)%k)*k+((ix%k+k)%k)];
          const cx=gx-(ix+0.5+o[0]), cy=gy-(iy+0.5+o[1]), rr=Math.hypot(cx, cy), a=Math.atan2(cy, cx)+o[2], pet=0.24*o[3]*(0.55+0.45*Math.cos(5*a));
          if(rr<0.05*o[3]) g=Math.max(g, 0.25); else g=Math.max(g, 1-smooth(pet-0.02, pet+0.02, rr));
          const lx=cx*Math.cos(o[2]+1)+cy*Math.sin(o[2]+1)-0.3*o[3], ly=-cx*Math.sin(o[2]+1)+cy*Math.cos(o[2]+1); g=Math.max(g, 0.55*(1-smooth(0.9, 1.1, Math.hypot(lx/0.11, ly/0.045)))); }
        return [cloth(n, u, v), g, 0, 1]; }; },
    /* block print: a lattice of diamonds with a flower in each, the edges a little rough as hand blocks print */ r=>{ const n=fbm(r, [[16,16],[64,64]]), e=tnoise(r, 48, 48), k=5;
      return (u, v)=>{ const cx=fr(u*k)-0.5, cy=fr(v*k)-0.5, d=Math.abs(cx)+Math.abs(cy), a=Math.atan2(cy, cx), rr=Math.hypot(cx, cy), j=(e(u, v)-0.5)*0.04;
        const ring=band(d+j, 0.4, 0.46, 0.012), fl=1-smooth(0.15, 0.18, rr/(0.6+0.4*Math.abs(Math.cos(2*a)))+j), eye=1-smooth(0.03, 0.045, rr);
        return [cloth(n, u, v), clamp(Math.max(ring, fl)-eye, 0, 1), 0, 1]; }; },
    /* ikat: chevrons with feathered edges */ r=>{ const n=fbm(r, [[16,16],[64,64]]), e=tnoise(r, 6, 120);
      return (u, v)=>{ const d=Math.abs(fr(v*3)-0.5)*2, f=fr(u*4+d*0.9+(e(u, v)-0.5)*0.12); return [cloth(n, u, v), band(f, 0.18, 0.5, 0.035), 0, 1]; }; },
    /* saree: a body with small zari dots, and its border along the bottom (v under 0.22) with two gold lines and a temple row */ r=>{ const n=fbm(r, [[16,16],[64,64]]);
      return (u, v)=>{ let g=0, b=0; if(v<0.22){ g=1-smooth(0.205, 0.22, v);
          b=Math.max(band(v, 0.025, 0.042, 0.003), band(v, 0.168, 0.185, 0.003), (v>0.06 && v<0.14 && v<0.06+0.08*(1-Math.abs(fr(u*8)-0.5)*2)) ? 0.85 : 0); }
        else { const gx=u*10, gy=(v-0.22)*7, row=Math.floor(gy), dx=fr(gx+(row%2)*0.5)-0.5, dy=fr(gy)-0.5; b=1-smooth(0.07, 0.11, Math.hypot(dx, dy*1.3)); g=band(v, 0.235, 0.245, 0.003); }
        return [0.9+0.05*(n(u, v)-0.5)+0.04*weave(u, v, 60), g, b, 0.85]; }; },
    /* denim twill */ r=>{ const s=tnoise(r, 4, 90), n=fbm(r, [[16,16],[64,64]]); return (u, v)=>{ const t=fr(u*70+v*70); return [0.72+0.16*smooth(0.25, 0.75, t)+0.1*(s(u, v)-0.5)+0.05*(n(u, v)-0.5), 0, 0, 1]; }; },
    /* knit jersey */ r=>{ const n=fbm(r, [[16,16],[64,64]]); return (u, v)=>{ const fu=fr(u*36), fv=fr(v*48), vv=Math.abs(fv-Math.abs(fu-0.5)*1.2); return [0.8+0.14*(1-smooth(0.05, 0.3, vv))+0.06*(n(u, v)-0.5), 0, 0, 1]; }; },
    /* terry: loops, and a woven band */ r=>{ const lo=tnoise(r, 96, 96), n=fbm(r, [[16,16],[64,64]]);
      return (u, v)=>{ const bd=band(v, 0.62, 0.8, 0.01); return [lerp(0.68+0.3*lo(u, v), 0.86+0.06*weave(u, v, 50), bd)+0.04*(n(u, v)-0.5), bd*(0.75+0.25*weave(u, v, 24)), 0, 1]; }; },
    /* bandhani: tie-dye dots */ r=>{ const n=fbm(r, [[16,16],[64,64]]), j=[]; for(let i=0;i<64;i++) j.push([r.range(-0.1, 0.1), r.range(-0.1, 0.1)]);
      return (u, v)=>{ const k=8, gx=u*k, gy=v*k, ix=Math.floor(gx), iy=Math.floor(gy), o=j[(iy%k)*k+(ix%k)], d=Math.hypot(fr(gx)-0.5-o[0], fr(gy)-0.5-o[1]);
        return [cloth(n, u, v), (1-smooth(0.08, 0.13, d))*(d<0.035 ? 0.3 : 1), 0, 1]; }; },
    /* silk: smooth, glossier */ r=>{ const s=tnoise(r, 3, 40), n=fbm(r, [[16,16],[64,64]]); return (u, v)=>[0.93+0.05*(s(u, v)-0.5)+0.02*(n(u, v)-0.5), 0, 0, 0.5]; },
    /* zari brocade: a gold lattice, a flower in each */ r=>{ const n=fbm(r, [[16,16],[64,64]]);
      return (u, v)=>{ const k=4, cx=fr(u*k)-0.5, cy=fr(v*k)-0.5, d=Math.abs(cx)+Math.abs(cy), rr=Math.hypot(cx, cy), a=Math.atan2(cy, cx);
        const lat=band(d, 0.44, 0.49, 0.01), fl=1-smooth(0.13, 0.16, rr/(0.55+0.45*Math.abs(Math.cos(3*a))));
        return [0.88+0.05*weave(u, v, 60)+0.05*(n(u, v)-0.5), fl*0.85, Math.max(lat, (rr<0.05 ? 1 : 0)), 0.7]; }; },
  ];
  const GOODS_T={ leather:0, pebbled:1, suede:2, patent:3, canvas:4, kraft:5, wicker:6, cane:7, wood:8, velvet:9, ridged:10, quilted:11, rubber:12, straw:13, jute:14, plastic:15 };
  const GOODS=[
    /* leather */ r=>{ const a=tnoise(r, 64, 64), b=tnoise(r, 128, 128), n=fbm(r, [[8,8],[32,32]]); return (u, v)=>[0.84+0.1*Math.abs(a(u, v)-0.5)+0.05*(b(u, v)-0.5)+0.05*(n(u, v)-0.5), 0, 0, 0.62]; },
    /* pebbled */ r=>{ const a=tnoise(r, 40, 40), n=fbm(r, [[8,8],[32,32]]); return (u, v)=>{ const p=Math.abs(Math.sin(TAU*u*24+3*a(u, v))*Math.sin(TAU*v*24+3*a(v, u))); return [0.76+0.2*Math.sqrt(p)+0.05*(n(u, v)-0.5), 0, 0, 0.72]; }; },
    /* suede */ r=>{ const n=fbm(r, [[8,8],[32,32],[128,128]]); return (u, v)=>[0.86+0.12*(n(u, v)-0.5), 0, 0, 1]; },
    /* patent */ r=>{ const n=fbm(r, [[4,4],[8,8]]); return (u, v)=>[0.97+0.03*(n(u, v)-0.5), 0, 0, 0.18]; },
    /* canvas */ r=>{ const n=fbm(r, [[16,16],[64,64]]); return (u, v)=>[0.8+0.12*weave(u, v, 30)+0.08*(n(u, v)-0.5), 0, 0, 1]; },
    /* kraft board */ r=>{ const f=tnoise(r, 8, 120), n=fbm(r, [[8,8],[64,64]]); return (u, v)=>[0.86+0.08*(f(u, v)-0.5)+0.06*(n(u, v)-0.5), 0, 0, 0.95]; },
    /* wicker: over and under */ r=>{ const n=fbm(r, [[16,16],[64,64]]); return (u, v)=>{ const k=10, i=Math.floor(u*k), j=Math.floor(v*k), fu=fr(u*k), fv=fr(v*k), hz=(i+j)%2===0;
      const across=hz ? Math.sin(Math.PI*fv) : Math.sin(Math.PI*fu), along=hz ? Math.sin(Math.PI*fu) : Math.sin(Math.PI*fv);
      return [0.3+0.6*Math.pow(across, 0.6)*(0.8+0.2*along)+0.08*(n(u, v)-0.5), 0, 0, 0.9]; }; },
    /* cane: the octagon mesh, its holes dark */ r=>{ const n=fbm(r, [[16,16],[64,64]]); return (u, v)=>{ const k=8, cx=fr(u*k)-0.5, cy=fr(v*k)-0.5, o=Math.max(Math.abs(cx), Math.abs(cy), (Math.abs(cx)+Math.abs(cy))*0.72);
      return [lerp(0.22, 0.92, smooth(0.24, 0.3, o))+0.06*(n(u, v)-0.5), 0, 0, 0.8]; }; },
    /* wood */ r=>{ const n=tnoise(r, 4, 12), m=fbm(r, [[16,16],[64,64]]); return (u, v)=>[0.8+0.1*Math.sin(TAU*(v*14+3*n(u, v)))+0.05*(m(u, v)-0.5), 0, 0, 0.55]; },
    /* velvet flock */ r=>{ const n=fbm(r, [[16,16],[128,128]]); return (u, v)=>[0.88+0.1*(n(u, v)-0.5), 0, 0, 1]; },
    /* a ridged hard shell */ r=>{ const n=fbm(r, [[8,8],[32,32]]); return (u, v)=>{ const f=fr(u*6); return [0.86+0.1*Math.cos(TAU*f)*smooth(0.0, 0.2, Math.min(f, 1-f)*2)+0.03*(n(u, v)-0.5), 0, 0, 0.38]; }; },
    /* quilted */ r=>{ const n=fbm(r, [[16,16],[64,64]]); return (u, v)=>{ const a=Math.abs(fr(u*5+v*5)-0.5), b=Math.abs(fr(u*5-v*5)-0.5), s=Math.min(a, b);
      return [0.62+0.36*smooth(0.0, 0.25, s)+0.04*(n(u, v)-0.5), 0, 0, 0.6]; }; },
    /* rubber */ r=>{ const n=fbm(r, [[16,16],[64,64]]); return (u, v)=>[0.85+0.08*(n(u, v)-0.5)+0.05*(Math.hypot(fr(u*30)-0.5, fr(v*30)-0.5)<0.2 ? -1 : 0), 0, 0, 0.9]; },
    /* straw: plaited rows */ r=>{ const n=fbm(r, [[16,16],[64,64]]); return (u, v)=>[0.72+0.22*Math.abs(Math.sin(TAU*(u*18+0.25*Math.sin(TAU*v*12))))*(0.7+0.3*Math.abs(Math.sin(TAU*v*12)))+0.06*(n(u, v)-0.5), 0, 0, 1]; },
    /* jute */ r=>{ const n=fbm(r, [[16,16],[64,64]]), s=tnoise(r, 24, 6); return (u, v)=>[0.62+0.28*weave(u, v, 16)+0.12*(s(u, v)-0.5)+0.08*(n(u, v)-0.5), 0, 0, 1]; },
    /* plastic */ r=>{ const n=fbm(r, [[4,4],[16,16]]); return (u, v)=>[0.95+0.04*(n(u, v)-0.5), 0, 0, 0.42]; },
  ];
  function buildAtlas(painters, seed){
    const data=new Uint8Array(ATL*ATL*4);
    painters.forEach((paint, t)=>{ const tx=(t%NT)*TILE, ty=Math.floor(t/NT)*TILE, f=paint(sub(seed, t));
      for(let py=0;py<TILE;py++){ const v=fr((py-GUT+0.5)/IN); for(let px=0;px<TILE;px++){ const u=fr((px-GUT+0.5)/IN), c=f(u, v), o=((ty+py)*ATL+tx+px)*4;
        data[o]=clamp(c[0], 0, 1)*255; data[o+1]=clamp(c[1], 0, 1)*255; data[o+2]=clamp(c[2], 0, 1)*255; data[o+3]=clamp(c[3], 0, 1)*255; } } });
    const tex=new THREE.DataTexture(data, ATL, ATL, THREE.RGBAFormat);
    tex.wrapS=tex.wrapT=THREE.ClampToEdgeWrapping; tex.magFilter=THREE.LinearFilter; tex.minFilter=THREE.LinearMipmapLinearFilter;
    tex.generateMipmaps=true; tex.anisotropy=4; tex.needsUpdate=true; tex.name='wardrobe-props-'+seed;
    return tex;
  }

  /* ---------------- the two materials (every wardrobe shares them) ----------------
     A thing's parts: 0 its cloth or leather in its pattern (first colour, the second where the pattern says), 1 the second
     colour (a border, a dupatta, a sole, a lid), 2 chrome (hooks, buckles), 3 gold, 4 black rubber, 5 inside (an opening, a
     neck), 6 off-white (a label), 7 tan leather (a sole). Per vertex, a shade in its folds and under it (aAO). */
  const MATS={};
  const VERT_HEAD='attribute float aAO; attribute float aPart; attribute vec3 aCol2; attribute float aTile;\nvarying float vAO; varying float vPart; varying vec3 vCol2; varying float vTile; varying vec2 vPUv;\n';
  const FRAG_HEAD='uniform sampler2D uAtlas;\nvarying float vAO; varying float vPart; varying vec3 vCol2; varying float vTile; varying vec2 vPUv;\n';
  const FRAG_COLOR=`#include <color_fragment>
    float wpT=floor(vTile+0.5); vec2 wpCell=vec2(mod(wpT, 4.0), floor(wpT/4.0));
    vec2 wpA=(wpCell+(8.0+fract(vPUv)*240.0)/256.0)/4.0;
  #if __VERSION__ >= 300
    vec4 wpTx=textureGrad(uAtlas, wpA, dFdx(vPUv)*(240.0/1024.0), dFdy(vPUv)*(240.0/1024.0));
  #else
    vec4 wpTx=texture2D(uAtlas, wpA);
  #endif
    float wpPart=floor(vPart+0.5), wpZari=wpTx.b, wpMetal=0.0, wpRough=wpTx.a;
    vec3 wpCol=mix(diffuseColor.rgb, vCol2, wpTx.g)*wpTx.r;
    if(wpPart==1.0){ wpCol=vCol2*mix(1.0, wpTx.r, 0.7); }
    else if(wpPart==2.0){ wpCol=vec3(0.58, 0.59, 0.61); wpMetal=1.0; wpRough=0.22; wpZari=0.0; }
    else if(wpPart==3.0){ wpCol=vec3(0.80, 0.60, 0.27); wpMetal=1.0; wpRough=0.3; wpZari=0.0; }
    else if(wpPart==4.0){ wpCol=vec3(0.03)*(0.8+0.4*wpTx.r); wpRough=0.8; wpZari=0.0; }
    else if(wpPart==5.0){ wpCol=diffuseColor.rgb*0.18; wpRough=1.0; wpZari=0.0; }
    else if(wpPart==6.0){ wpCol=vec3(0.78, 0.76, 0.71)*mix(1.0, wpTx.r, 0.4); wpZari=0.0; }
    else if(wpPart==7.0){ wpCol=vec3(0.42, 0.25, 0.13)*mix(1.0, wpTx.r, 0.5); wpRough=0.7; wpZari=0.0; }
    wpCol=mix(wpCol, vec3(0.78, 0.58, 0.26), wpZari);
    diffuseColor.rgb=wpCol*vAO;`;
  function mat(kind){
    if(MATS[kind]) return MATS[kind];
    const tex=kind==='fabric' ? buildAtlas(FABRIC, 'fabric') : buildAtlas(GOODS, 'goods');
    const m=new THREE.MeshStandardMaterial({ color:0xffffff, roughness:kind==='fabric' ? 0.95 : 0.75, metalness:0, envMapIntensity:0.8 });
    m.name='wardrobe-props|'+kind; m.userData.look='own'; m.userData.lin=true; m.userData.wardrobeProps=true;
    m.onBeforeCompile=sh=>{
      sh.uniforms.uAtlas={ value:tex };
      sh.vertexShader=sh.vertexShader.replace('#include <common>', '#include <common>\n'+VERT_HEAD)
        .replace('#include <begin_vertex>', '#include <begin_vertex>\nvAO=aAO; vPart=aPart; vCol2=aCol2; vTile=aTile; vPUv=uv;');
      sh.fragmentShader=sh.fragmentShader.replace('#include <common>', '#include <common>\n'+FRAG_HEAD)
        .replace('#include <color_fragment>', FRAG_COLOR)
        .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n roughnessFactor*=wpRough; roughnessFactor=mix(roughnessFactor, 0.32, wpZari);')
        .replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\n metalnessFactor=max(metalnessFactor, max(wpMetal, wpZari*0.85));');
    };
    m.customProgramCacheKey=()=>'sc-wardrobe-props-1';
    MATS[kind]=m; MATS[kind+':tex']=tex;
    return m;
  }

  /* ---------------- shapes: rings of points, their normals, uv in metres, a shade in the folds ---------------- */
  function GB(){ this.p=[]; this.n=[]; this.uv=[]; this.ao=[]; this.pt=[]; this.ix=[]; }
  GB.prototype.vert=function(p, n, u, v, ao, part){ if(!(Math.abs(n[0])+Math.abs(n[1])+Math.abs(n[2])>0.5)) n=[0, 1, 0]; this.p.push(p[0], p[1], p[2]); this.n.push(n[0], n[1], n[2]); this.uv.push(u, v); this.ao.push(ao); this.pt.push(part); return this.p.length/3-1; };
  GB.prototype.geo=function(atlas){
    const g=new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2)); g.setAttribute('aAO', new THREE.Float32BufferAttribute(this.ao, 1));
    g.setAttribute('aPart', new THREE.Float32BufferAttribute(this.pt, 1)); g.setIndex(this.ix);
    g.computeBoundingBox(); g.computeBoundingSphere(); g.userData.atlas=atlas; return g;
  };
  const vsub=(a, b)=>[a[0]-b[0], a[1]-b[1], a[2]-b[2]], vadd=(a, b)=>[a[0]+b[0], a[1]+b[1], a[2]+b[2]], vmul=(a, s)=>[a[0]*s, a[1]*s, a[2]*s];
  const vdot=(a, b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2], vcross=(a, b)=>[a[1]*b[2]-a[2]*b[1], a[2]*b[0]-a[0]*b[2], a[0]*b[1]-a[1]*b[0]];
  const vlen=a=>Math.hypot(a[0], a[1], a[2]), vnorm=a=>{ const l=vlen(a); return l>1e-12 ? vmul(a, 1/l) : [0, 0, 0]; };

  // a grid surface: P(a, b) for a round its rings (0..1, closed or not) and b along them (0..1); its normals from its
  // neighbours, its uv the distance along its rows and columns (so a pattern keeps its true size), a shade where it folds in
  function surf(gb, o){
    const nu=o.nu, nv=o.nv, cu=!!o.closedU, P=[];
    for(let j=0;j<=nv;j++){ const row=[]; for(let i=0;i<=nu;i++) row.push(cu && i===nu ? row[0] : o.P(i/nu, j/nv, i, j)); P.push(row); }
    const at=(i, j)=>P[clamp(j, 0, nv)][cu ? ((i%nu)+nu)%nu : clamp(i, 0, nu)];
    const N=[]; let bad=false;
    for(let j=0;j<=nv;j++){ const row=[]; for(let i=0;i<=nu;i++){ const n=vcross(vsub(at(i+1, j), at(i-1, j)), vsub(at(i, j+1), at(i, j-1))); if(vlen(n)<1e-11){ row.push(null); bad=true; } else row.push(vnorm(n)); } N.push(row); }
    // a pole (a ring drawn to a point): its normal the mean of the next ring's
    if(bad) for(let j=0;j<=nv;j++) for(let i=0;i<=nu;i++) if(!N[j][i]){
      for(const jj of [j+1, j-1, j+2, j-2]){ if(jj<0 || jj>nv) continue; let s=[0, 0, 0]; N[jj].forEach(n=>{ if(n) s=vadd(s, n); }); if(vlen(s)>1e-9){ N[j][i]=vnorm(s); break; } }
      if(!N[j][i]) N[j][i]=[0, 1, 0]; }
    // which way is out: given (a point and the way out there), else most normals point away from the middle
    let sg=1;
    if(o.out){ const i=Math.round(o.out[0]*nu), j=Math.round(o.out[1]*nv); sg=vdot(N[j][i], o.out[2])>=0 ? 1 : -1; }
    else { let c=[0, 0, 0], k=0; P.forEach(r=>r.forEach(p=>{ c=vadd(c, p); k++; })); c=vmul(c, 1/k); let vote=0; P.forEach((r, j)=>r.forEach((p, i)=>{ vote+=Math.sign(vdot(N[j][i], vsub(p, c))); })); sg=vote<0 ? -1 : 1; }
    if(o.flip) sg=-sg;
    // distances along rows and columns
    const RA=P.map(r=>{ const a=[0]; for(let i=1;i<r.length;i++) a.push(a[i-1]+vlen(vsub(r[i], r[i-1]))); return a; });
    const CA=[]; for(let j=0;j<=nv;j++){ CA.push([]); for(let i=0;i<=nu;i++) CA[j].push(j ? CA[j-1][i]+vlen(vsub(P[j][i], P[j-1][i])) : 0); }
    const su=o.su||10, sv=o.sv||10, rot=o.uvRot||0, cr=Math.cos(rot), sr=Math.sin(rot), conc=o.conc==null ? 0.9 : o.conc;
    const idx=[];
    for(let j=0;j<=nv;j++){ const row=[]; for(let i=0;i<=nu;i++){
      const p=P[j][i], n=vmul(N[j][i], sg), a=i/nu, b=j/nv;
      let u, v; if(o.uv){ const q=o.uv(a, b, p, RA[j][i], CA[j][i], RA[j][nu]); u=q[0]; v=q[1]; } else { u=RA[j][i]*su; v=CA[j][i]*sv; }
      if(rot){ const t=u*cr-v*sr; v=u*sr+v*cr; u=t; }
      let ao=o.ao ? o.ao(a, b, p, n) : 1;
      if(conc && j>0 && j<nv && (cu || (i>0 && i<nu))){ const q=vmul(vadd(vadd(at(i-1, j), at(i+1, j)), vadd(at(i, j-1), at(i, j+1))), 0.25), e=(vlen(vsub(at(i+1, j), at(i-1, j)))+vlen(vsub(at(i, j+1), at(i, j-1))))/4 || 1e-6, c=vdot(vsub(q, p), n)/e;
        ao*=clamp(1-conc*Math.max(0, c)*2.2+0.12*Math.max(0, -c)*2.2, 0.45, 1.12); }
      row.push(gb.vert(p, n, u, v, clamp(ao, 0.3, 1.15), o.part ? o.part(a, b, p) : (o.partId||0))); } idx.push(row); }
    for(let j=0;j<nv;j++) for(let i=0;i<nu;i++){ const a=idx[j][i], b=idx[j][i+1], c=idx[j+1][i], d=idx[j+1][i+1];
      if(sg>0) gb.ix.push(a, b, c, b, d, c); else gb.ix.push(a, c, b, b, c, d); }
    // caps: a ring closed flat (a hem, a cuff, a neck)
    const cap=(j, co, jn)=>{ const ring=P[j].slice(0, cu ? nu : nu+1); let c=[0, 0, 0]; ring.forEach(p=>{ c=vadd(c, p); }); c=vmul(c, 1/ring.length);
      let cn=[0, 0, 0]; P[jn].slice(0, cu ? nu : nu+1).forEach(p=>{ cn=vadd(cn, p); }); cn=vmul(cn, 1/ring.length);
      let nrm=vnorm(vsub(c, cn)); if(vlen(nrm)<0.5) nrm=[0, 1, 0];
      const t1=vnorm(Math.abs(nrm[1])<0.9 ? vcross(nrm, [0, 1, 0]) : vcross(nrm, [1, 0, 0])), t2=vcross(nrm, t1);
      const ao=co.ao==null ? 0.7 : co.ao, pt=co.part==null ? 0 : co.part, ci=gb.vert(c, nrm, 0, 0, ao, pt);
      const ids=ring.map(p=>{ const d=vsub(p, c); return gb.vert(p, nrm, vdot(d, t1)*su, vdot(d, t2)*sv, ao, pt); });
      for(let i=0;i<ids.length-(cu ? 0 : 1);i++){ const i2=(i+1)%ids.length, a=ring[i], b=ring[i2], gn=vcross(vsub(a, c), vsub(b, c));
        if(vdot(gn, nrm)>=0) gb.ix.push(ci, ids[i], ids[i2]); else gb.ix.push(ci, ids[i2], ids[i]); } };
    if(o.cap0) cap(0, o.cap0, 1); if(o.cap1) cap(nv, o.cap1, nv-1);
    return gb;
  }
  // a tube along a path: its section an ellipse (or rounder or squarer, e), rad(t) its half sizes [across, up] where up is
  // the side nearest o.up
  function sweep(gb, path, o){
    const n=path.length, up=o.up||[0, 1, 0], e=o.e||1, rad=o.rad || (()=>[o.r||0.005, o.r||0.005]);
    const T=path.map((p, k)=>vnorm(vsub(path[Math.min(n-1, k+1)], path[Math.max(0, k-1)])));
    const F=T.map(t=>{ let b=vnorm(vcross(t, up)); if(vlen(b)<0.5) b=vnorm(vcross(t, [0.3, 0.9, 0.1])); return [b, vnorm(vcross(b, t))]; });
    return surf(gb, Object.assign({ nu:o.nu||12, nv:n-1, closedU:true, P:(a, b, i, j)=>{ const th=a*TAU, r=rad(b), c=Math.cos(th), s=Math.sin(th), f=F[j];
      return vadd(path[j], vadd(vmul(f[0], r[0]*spow(c, e)), vmul(f[1], r[1]*spow(s, e)))); } }, o));
  }
  // round an axis: prof [[radius, y], ...], an oval if sx, sz differ
  function revolve(gb, prof, o){
    return surf(gb, Object.assign({ nu:o.nu||24, nv:prof.length-1, closedU:true, P:(a, b, i, j)=>{ const th=a*TAU, q=prof[j]; return [q[0]*Math.cos(th)*(o.sx||1), q[1], q[0]*Math.sin(th)*(o.sz||1)]; } }, o));
  }
  // a soft box (folded cloth, a bag, a box, a suitcase): o.w along x, o.h up from 0, o.d along z; its ends round by e1,
  // its front (+z) by eF, its back by eB, its top and bottom by eY; a bulge on top, wrinkles, a taper to its bottom
  function pillow(gb, o){
    const w=o.w/2, h=o.h/2, d=o.d/2, e1=o.e1==null ? 0.3 : o.e1, eF=o.eF==null ? 0.4 : o.eF, eB=o.eB==null ? 0.3 : o.eB, eY=o.eY==null ? 0.3 : o.eY;
    return surf(gb, Object.assign({ nu:o.nu||28, nv:o.nv||14, closedU:true, P:(a, b)=>{
      const t=-Math.PI/2+b*Math.PI, xs=spow(Math.sin(t), e1), s=Math.pow(Math.abs(Math.cos(t)), e1), th=Math.PI+a*TAU, c=Math.cos(th), sn=Math.sin(th);
      const zn=spow(c, c>0 ? eF : eB), yn=spow(sn, eY);
      let x=w*xs, y=h+h*yn*s, z=d*zn*s;
      if(o.taper) x*=lerp(o.taper, 1, y/(2*h));
      if(o.bulge && sn>0) y+=o.bulge*sn*(1-xs*xs)*(1-zn*zn)*s;
      if(o.wrinkle && sn>0) y+=o.wrinkle*Math.sin(xs*Math.PI*(o.wn||3)+(o.wph||0))*sn*sn*(1-zn*zn);
      if(o.droop) y-=o.droop*Math.max(0, zn)*Math.max(0, zn);
      return [x+(o.x0||0), y+(o.y0||0), z+(o.z0||0)]; },
      ao:o.ao || ((a, b, p)=>{ const sn=Math.sin(Math.PI+a*TAU); return 0.76+0.24*smooth(-1, 0.5, sn); }), conc:o.conc==null ? 0.5 : o.conc }, o));
  }
  // cloth folded over a bar along z (a saree, trousers, a dupatta, a tie): its U round the bar in the x-y plane, its legs
  // hanging; folds deepen down the legs; uv:'hem' measures v from the nearer hem (a saree's border at both hems)
  function drape(gb, o){
    const R=o.R+o.thick/2, La=o.legs[0], Lb=o.legs[1], bx=o.bar[0], by=o.bar[1], bz=o.bar[2], r=o.r, legN=o.legN||14, arcN=8;
    const path=[];
    for(let k=0;k<=legN;k++){ const t=k/legN; path.push([-R, by-La*(1-t), 1-t]); }
    for(let k=1;k<arcN;k++){ const a=Math.PI-Math.PI*k/arcN; path.push([R*Math.cos(a), by+R*Math.sin(a), 0]); }
    for(let k=0;k<=legN;k++){ const t=k/legN; path.push([R, by-Lb*t, t]); }
    const S=[0]; for(let k=1;k<path.length;k++) S.push(S[k-1]+Math.hypot(path[k][0]-path[k-1][0], path[k][1]-path[k-1][1])); const Stot=S[S.length-1];
    const ph=[r()*TAU, r()*TAU, r()*TAU, r()*TAU], nf=o.folds||3, amp=o.amp||0.01, spread=o.spread||0.015, width=o.width, wAt=o.widthAt || (()=>1);
    return surf(gb, { nu:o.nu||20, nv:path.length-1, closedU:true, su:o.su, sv:o.sv, part:o.part==null ? undefined : (()=>o.part), conc:0.9,
      P:(a, b, i, j)=>{ const p=path[j], k0=Math.max(0, j-1), k1=Math.min(path.length-1, j+1), tx=path[k1][0]-path[k0][0], ty=path[k1][1]-path[k0][1], tl=Math.hypot(tx, ty)||1, nx=-ty/tl, ny=tx/tl;
        const leg=j<=legN ? 0 : j>=path.length-1-legN ? 1 : -1, dist=p[2], th=Math.PI+a*TAU, zn=spow(Math.cos(th), 0.4), xn=spow(Math.sin(th), 0.6), wz=width/2*wAt(S[j]/Stot);
        const fold=amp*Math.pow(dist, 1.3)*(Math.sin(TAU*nf*(zn*0.5+0.5)+ph[leg<1 ? 0 : 1]+1.4*dist)+0.35*Math.sin(TAU*nf*1.9*(zn*0.5+0.5)+ph[2]));
        const off=o.thick/2*xn+fold, splay=(leg===0 ? -1 : leg===1 ? 1 : 0)*spread*dist*dist;
        return [bx+p[0]+nx*off+splay, by+(p[1]-by)+ny*off, bz+wz*zn+(o.skew||0)*dist]; },
      uv:(a, b, p, ra, ca)=>{ const j=Math.round(b*(path.length-1)), s=S[j], zn=spow(Math.cos(Math.PI+a*TAU), 0.4); return [(zn*0.5+0.5)*width*(o.su||8), (o.uvMode==='hem' ? Math.min(s, Stot-s) : s)*(o.sv||8)]; },
      ao:(a, b, p)=>0.85+0.15*smooth(0.1, 0.6, Math.abs(Math.cos(Math.PI+a*TAU))),
      cap0:{ part:o.part||0, ao:0.8 }, cap1:{ part:o.part||0, ao:0.8 } });
  }
  function mirrorX(g){
    const m=g.clone(), P=m.attributes.position, N=m.attributes.normal;
    for(let i=0;i<P.count;i++){ P.setX(i, -P.getX(i)); N.setX(i, -N.getX(i)); }
    const I=m.index.array; for(let i=0;i<I.length;i+=3){ const t=I[i+1]; I[i+1]=I[i+2]; I[i+2]=t; }
    m.computeBoundingBox(); m.computeBoundingSphere(); m.userData=Object.assign({}, g.userData); return m;
  }

  /* ---------------- hangers ---------------- */
  // its hook over the rail (the rail's centre at the origin), its shoulders 55 to 110 mm below
  function hookOn(gb){
    const rh=0.016, cy=-0.004, path=[[0, -0.068, 0], [0, -0.056, 0], [0, -0.042, 0.004], [0, -0.03, 0.011], [0, -0.016, rh], [0, cy, rh]];
    for(let k=1;k<=12;k++){ const a=Math.PI*1.15*k/12; path.push([0, cy+rh*Math.sin(a), rh*Math.cos(a)]); }
    sweep(gb, path, { r:0.0023, nu:8, up:[1, 0, 0], partId:2, cap1:{ part:2, ao:1 }, conc:0 });
  }
  const shoulderY=z=>-0.07-0.042*Math.pow(Math.min(1, Math.abs(z)/0.21), 1.6);
  function hanger(kind){
    const gb=new GB(); hookOn(gb);
    const tx=kind==='velvet' ? 0.003 : kind==='plastic' ? 0.0045 : 0.0065, ty=kind==='velvet' ? 0.009 : kind==='plastic' ? 0.011 : 0.016;
    if(kind==='clip'){
      sweep(gb, [[0, -0.075, -0.19], [0, -0.075, 0], [0, -0.075, 0.19]], { rad:()=>[0.012, 0.005], up:[1, 0, 0], nu:10, partId:0, cap0:{ part:0 }, cap1:{ part:0 }, su:8, sv:8, conc:0 });
      for(const z of [-0.15, 0.15]) pillow(gb, { w:0.012, h:0.03, d:0.03, x0:0, y0:-0.11, z0:z, e1:0.2, eF:0.2, eB:0.2, eY:0.2, nu:12, nv:6, partId:2, conc:0 });
    } else {
      const path=[]; for(let k=0;k<=20;k++){ const z=-0.21+0.42*k/20; path.push([0, shoulderY(z), z]); }
      sweep(gb, path, { rad:t=>{ const m=1-0.3*Math.pow(Math.abs(2*t-1), 2); return [tx, ty*m]; }, up:[0, 1, 0], nu:12, e:0.7, partId:0, cap0:{ part:0 }, cap1:{ part:0 }, su:6, sv:6, conc:0 });
      if(kind==='bar' || kind==='wood'){
        // a wooden hanger's trouser bar (and, kept wide, what a saree or ties hang over)
        sweep(gb, [[0, -0.16, -0.195], [0, -0.16, 0], [0, -0.16, 0.195]], { r:0.0065, up:[1, 0, 0], nu:10, partId:0, cap0:{ part:0 }, cap1:{ part:0 }, su:6, sv:6, conc:0 });
        for(const s of [-1, 1]) sweep(gb, [[0, shoulderY(0.2)-0.004, s*0.2], [0, -0.135, s*0.2], [0, -0.16, s*0.195]], { r:0.0045, up:[1, 0, 0], nu:8, partId:2, conc:0 });
      }
    }
    return gb;
  }

  /* ---------------- clothes on hangers ----------------
     A garment hangs across the wardrobe's depth: z its width, x its thickness, y down from the rail. Its top on the
     hanger's shoulders, its length L below the collar; W its half width at the shoulders, T its half thickness, flare its
     hem's width over its body's, full its hem's thickness over its body's (a skirt's fullness), a waist, sleeves. */
  function garment(r, o){
    const gb=new GB(), L=o.L, W=o.W, T=o.T, neck=o.neck==null ? 0.065 : o.neck, straight=!!o.straight, top0=-0.057, sl=o.sleeve>0;
    const ph=[r()*TAU, r()*TAU, r()*TAU, r()*TAU, r()*TAU], nf=o.folds || r.range(2.4, 3.8), A0=o.a0==null ? 0.002 : o.a0, A1=o.a1==null ? 0.011 : o.a1, fa=o.flareAt==null ? 0.5 : o.flareAt;
    // where the cloth lies over the hanger's shoulder at z (the hanger's own curve), falling away past its end
    const shoulder=z=>{ if(straight) return top0; const az=Math.abs(z); let y=shoulderY(Math.min(az, 0.205))+0.014; if(az>0.205) y-=(az-0.205)*1.4; return Math.min(top0, y); };
    const yAt=(s, z)=>top0-s*L+(shoulder(z)-top0)*(1-smooth(0, Math.min(0.6, 0.24/L), s));
    // its half width down its length: the shoulders, in under the arms (a sleeveless one's shoulders narrower), a waist, out to the hem
    const shW=straight ? W : W*(sl ? 0.84 : 0.8), armW=straight ? W : W*(sl ? 0.95 : 0.97);
    const hw=s=>{ let w=lerp(shW, armW, smooth(0, Math.min(1, 0.14/L), s))*(straight ? 1 : 1-0.1*(1-smooth(0, Math.min(1, 0.03/L), s)));
      w*=lerp(1, o.flare||1.04, smooth(fa, 1, s));
      if(o.waist) w*=1-(1-o.waist[1])*Math.exp(-Math.pow((s-o.waist[0])/0.1, 2));
      return w*(1+0.025*Math.sin(7*s+ph[2])*s); };
    // its half thickness: front and back meet on the shoulders, open round the neck, filling out below; a skirt's fullness
    const ht=(s, z)=>{ const top=0.0088+(straight ? 0.005 : 0.008*Math.exp(-Math.pow(z/neck, 2)));
      let t=lerp(top, T, smooth(0, Math.min(1, (straight ? 0.03 : 0.09)/L), s)); t*=lerp(1, o.full||1.3, smooth(fa*0.9, 1, s));
      if(o.chest) t*=1+o.chest*Math.exp(-Math.pow((s-0.22)/0.14, 2)); return t; };
    // it doesn't hang plumb: a gentle sway down its length, the hem a little off to one side
    const sway=r.jit(0.005), swing=r.jit(0.01), xs=s=>sway*Math.sin(Math.PI*s)+swing*s*s;
    const amp=s=>(A0+A1*Math.pow(s, 1.5))*smooth(0, 0.22, s);
    const tile=o.tile||0.11;
    const body=(s, th)=>{ const zn=spow(Math.cos(th), 0.42), xn=spow(Math.sin(th), 0.5), w=hw(s), z=w*zn, t=ht(s, z);
      const k=zn*0.5+0.5, f=amp(s)*(Math.sin(TAU*nf*k+ph[0]+1.3*Math.sin(2.2*s+ph[1]))+0.4*Math.sin(TAU*nf*1.7*k+ph[3]));
      const ff=0.25*amp(s)*Math.sin(TAU*nf*2.3*k+ph[4])*xn;
      const hem=o.hemDip ? o.hemDip*smooth(0.88, 1, s)*Math.sin(Math.PI*k) : 0;
      return [t*xn+f*(1-0.5*Math.pow(Math.abs(zn), 6))+ff+xs(s), yAt(s, z)-hem, z]; };
    surf(gb, { nu:o.around||30, nv:o.rings||28, closedU:true, su:1/tile, sv:1/tile,
      P:(a, b)=>body(Math.pow(b, 1.2), Math.PI+a*TAU),
      part:(a, b)=>o.band && Math.pow(b, 1.2)>1-o.band ? (o.bandPart==null ? 1 : o.bandPart) : 0,
      // darker toward the hanger, and on its faces, which press against the clothes either side
      ao:(a, b)=>{ const s=Math.pow(b, 1.2), th=Math.PI+a*TAU, xn=Math.abs(Math.sin(th)), zn=Math.abs(spow(Math.cos(th), 0.42)), under=sl ? 0.14*smooth(0.72, 0.9, zn)*smooth(0.05, 0.12, s)*(1-smooth(0.8*o.sleeve/L, o.sleeve/L+0.05, s)) : 0;
        return (0.8+0.2*smooth(0, 0.14, s))*(1-0.12*smooth(0.5, 0.95, xn))*(1-under); },
      cap0:{ part:5, ao:0.6 }, cap1:{ part:o.band ? (o.bandPart==null ? 1 : o.bandPart) : 0, ao:0.75 } });
    // sleeves: round tubes from the shoulder's end, the top rounded into the shoulder, hanging down the side (a short one
    // standing out a little), settling toward one face of the body; an elbow, the cuff's folds gathered above it
    if(sl){ const fx=r.chance(0.5) ? 1 : -1;
      for(const side of [1, -1]){
        const Ls=o.sleeve, sr=o.sleeveR||0.05, st=Math.max(o.sleeveT||0.011, sr*0.42), p2=r()*TAU, fxs=r.chance(0.85) ? fx : -fx, long=Ls>0.38;
        const ang=long ? r.range(0.0, 0.05) : r.range(0.28, 0.45), zt=shW+sr*0.05, yt=shoulder(shW)-0.004, rc=sr*1.3, N=20, path=[];
        for(let k=0;k<=N;k++){ const t=Math.pow(k/N, 1.5), d=Ls*t, sAt=clamp((top0-yt+d)/L, 0, 1);
          const zc=side*(zt+Math.sin(ang)*d-(long ? 0.012*smooth(0.3, 1, t) : 0)+0.005*Math.sin(TAU*t*0.8+p2)*smooth(0.2, 0.6, t));
          const xc=fxs*(ht(sAt, zc)*0.5+st*0.35)*smooth(0, 0.35, t)+0.006*Math.sin(Math.PI*t+p2)*smooth(0.35, 1, t)+xs(sAt);
          path.push([xc, yt-Math.cos(ang)*d, zc]); }
        // the rounded top: a quarter ellipse over the first rc of its length
        const capR=t=>{ const u=Math.min(1, Ls*t/rc); return Math.sqrt(Math.max(0, 1-(1-u)*(1-u))); };
        sweep(gb, path, { up:[1, 0, 0], nu:16, su:1/tile, sv:1/tile, partId:0,
          rad:tt=>{ const t=Math.pow(tt, 1.5), c=Math.max(0.04, capR(t)), taper=lerp(1, long ? 0.66 : 0.9, smooth(0.18, 1, t));
            // a long sleeve's cloth gathers in soft rings above the cuff; a few loose ripples elsewhere
            const ring=long ? 1+0.09*Math.sin(t*Ls*95+p2)*smooth(0.66, 0.8, t)*(1-smooth(0.93, 0.97, t)) : 1, rip=1+0.05*Math.sin(t*17+p2)*smooth(0.2, 0.5, t);
            const cuff=long && t>0.93 ? 0.93 : 1;
            return [sr*c*taper*ring*rip*cuff, st*Math.max(0.35, c)*lerp(1, 0.62, smooth(0.2, 1, t))*ring*cuff]; },
          ao:(aa, bb, p, n)=>{ const t=Math.pow(bb, 1.5); return (0.7+0.3*smooth(-0.6, 0.5, n[0]*fxs))*(0.78+0.22*smooth(-0.7, 0.2, n[2]*side))*(0.85+0.15*smooth(0, 0.12, t))*(long ? 1-0.22*Math.exp(-Math.pow((t-0.93)/0.012, 2)) : 1); },
          cap0:{ part:0, ao:0.8 }, cap1:{ part:0, ao:0.45 } });
      }
    }
    // a collar round the hook: a shirt's, a kurta's band, a blazer's rolled collar
    if(o.collar){ const cz=Math.min(neck*0.85, 0.058), cx=ht(0, 0)+0.005, hgt=o.collar==='band' ? 0.008 : o.collar==='lapel' ? 0.016 : 0.012, path=[];
      for(let k=0;k<=24;k++){ const a=TAU*k/24; path.push([cx*Math.sin(a), top0-hgt*0.45+0.004*Math.abs(Math.cos(a)), cz*Math.cos(a)]); }
      sweep(gb, path, { rad:()=>[0.0028, hgt], up:[0, 1, 0], nu:8, partId:0, su:1/tile, sv:1/tile, conc:0,
        ao:(a, b, p, n)=>0.72+0.28*smooth(-0.3, 0.8, n[1]+0.6*Math.abs(n[2])) }); }
    // a button stand down the front, as long as o.placket (or the whole length)
    if(o.placket){ const Lp=o.placket===true ? 1 : Math.min(1, o.placket/L), fz=r.chance(0.5) ? 1 : -1, path=[];
      for(let k=0;k<=12;k++){ const s=0.015+(Lp-0.03)*k/12, q=body(s, Math.PI/2*fz); path.push([q[0]+fz*0.0016, q[1], q[2]]); }
      sweep(gb, path, { rad:()=>[0.011, 0.0016], up:[1, 0, 0], nu:6, partId:0, su:1/tile, sv:1/tile, conc:0, ao:()=>0.92, cap0:{ part:0 }, cap1:{ part:0 } }); }
    gb.sh=W;
    if(o.dupatta) drape(gb, { bar:[0, top0-0.025, W*0.5], R:T+0.006, width:0.2, legs:[o.dupatta, o.dupatta*0.94], thick:0.005, folds:3.4, amp:0.012, spread:0.004, part:1, su:1/tile, sv:1/tile, r, skew:0.02 });
    return gb;
  }
  const saree=r=>{ const gb=new GB(); drape(gb, { bar:[0, -0.16, 0], R:0.007, width:0.36, legs:[r.range(0.44, 0.5), r.range(0.52, 0.6)], thick:0.014, folds:r.range(2.4, 3.4), amp:0.012, spread:0.02, uvMode:'hem', su:1/0.14, sv:1/0.62, r }); return gb; };
  const overBar=r=>{ const gb=new GB(); drape(gb, { bar:[0, -0.16, 0], R:0.007, width:0.3, legs:[r.range(0.46, 0.5), r.range(0.48, 0.53)], thick:0.03, folds:2.2, amp:0.006, spread:0.008, su:9, sv:9, r }); return gb; };
  const tie=r=>{ const gb=new GB(); drape(gb, { bar:[0, -0.16, 0], R:0.007, width:0.082, legs:[0.4, 0.33], thick:0.006, folds:1.2, amp:0.003, spread:0.004, su:14, sv:14, r, nu:12,
    widthAt:s=>{ const e=Math.min(s, 1-s); return 0.42+0.58*smooth(0.35, 0.0, e)*(e<0.012 ? e/0.012 : 1); } }); return gb; };

  /* ---------------- folded, rolled ---------------- */
  // folded cloth lying on a shelf: a soft slab whose edges are folds (one round roll, or two plies with the upper set back)
  // or open plies (their edges a little ragged, a shade between them); its top uneven (soft lumps, a lean, pressed fold
  // lines), its front bowed and creased; its pattern runs on round each fold as the cloth does (uv unrolled from the top).
  // An edge: [plies, how far its roll stands out (x its share of the thickness), each upper ply's set back, how square
  // the roll is (1 round, under 1 squarer), how deep the shade between plies stays (0 to the core, 1 none)]
  function foldSlab(gb, r, o){
    const W=o.w/2, D=o.d/2, H=o.h, ks=8, kc=4, lump=o.lump==null ? 0.1 : o.lump;
    const edge=(spec, re)=>{ const L=spec[0]||1, sb=[0]; for(let k=1;k<L;k++) sb.push(-(spec[2]||0.003)*r.range(0.4, 1.6)*k);
      return { L, re:re*(spec[1]||1), sb, ee:spec[3]||0.8, g:spec[4]==null ? 0.45 : spec[4] }; };
    const EF=edge(o.front||[1], H*0.46), ES=edge(o.side||[1], H*0.4), EB=edge(o.back||[3, 1, 0.004, 0.9, 0.55], H*0.26);
    // a corner at least as round as the rolls meeting there (a tighter one would turn the core's corner inside out)
    const rc=Math.min(Math.max(o.rc||0.016, 1.15*Math.max(EF.re, ES.re, EB.re)), W*0.45, D*0.45);
    // how far an edge stands out at a height (yf 0 at the bottom, 1 at the top), and how lit it is there (the shade between plies)
    const bulge=(e, yf)=>{ const env=Math.pow(Math.max(0, Math.sin(Math.PI*yf)), e.ee);
      if(e.L===1) return [e.re*env, 1];
      const q=clamp(yf*e.L, 0, e.L-1e-6), k=Math.floor(q), lobe=Math.pow(Math.max(0, Math.sin(Math.PI*(q-k))), 0.6);
      return [env*(e.re*(e.g+(1-e.g)*lobe)+e.sb[k]), 1-0.38*(1-lobe)*smooth(0.2, 0.7, env)]; };
    // the outline, a rounded rectangle: front (+z) from +x to -x, a corner, the left side, a corner, the back, a corner, the right
    const W1=W-rc, D1=D-rc, per=[];
    const sides=[[[W1, D], [-W1, D], [0, 1], EF, 1], [[-W, D1], [-W, -D1], [-1, 0], ES, 0], [[-W1, -D], [W1, -D], [0, -1], EB, 0], [[W, -D1], [W, D1], [1, 0], ES, 0]];
    const corners=[[-W1, D1, Math.PI/2], [-W1, -D1, Math.PI], [W1, -D1, 1.5*Math.PI], [W1, D1, 0]];
    sides.forEach((sd, q)=>{ const nx=sd[2][0], nz=sd[2][1];
      for(let k=0;k<ks;k++){ const t=k/ks; per.push({ x:lerp(sd[0][0], sd[1][0], t), z:lerp(sd[0][1], sd[1][1], t), nx, nz, ea:sd[3], eb:sd[3], wb:0, wF:sd[4] }); }
      const c=corners[q], nxt=sides[(q+1)%4];
      for(let k=0;k<kc;k++){ const f=k/kc, a=c[2]+f*Math.PI/2, cx=Math.cos(a), cz=Math.sin(a);
        per.push({ x:c[0]+rc*cx, z:c[1]+rc*cz, nx:cx, nz:cz, ea:sd[3], eb:nxt[3], wb:smooth(0, 1, f), wF:lerp(sd[4], nxt[4], smooth(0, 1, f)) }); } });
    const nu=per.length;
    // the top: a little thicker at the front fold, puffed or sagging, a few soft lumps, a lean, two pressed fold lines
    const bumps=[]; for(let k=0;k<(o.nb||4);k++) bumps.push([r.range(-W*0.75, W*0.75), r.range(-D*0.75, D*0.75), r.range(0.03, 0.08), r.jit(H*lump)]);
    const xs=W*r.range(0.42, 0.62), crease=o.crease==null ? 0.035 : o.crease, tilt=r.jit(H*0.05), ft=o.ft==null ? 0.1 : o.ft, puff=o.puff==null ? r.range(-0.03, 0.07) : o.puff;
    const top=(x, z)=>{ const ex=1-Math.pow(Math.min(1, Math.abs(x)/W), 2.2), ez=1-Math.pow(Math.min(1, Math.abs(z)/D), 2.2);
      let y=H*(1+ft*smooth(-D*0.2, D, z)+puff*(1-x*x/(W*W))*(1-z*z/(D*D)))+tilt*x/W;
      for(const b of bumps) y+=b[3]*Math.exp(-((x-b[0])*(x-b[0])+(z-b[1])*(z-b[1]))/(2*b[2]*b[2]))*ex*ez;
      return y-crease*H*Math.exp(-Math.pow((Math.abs(x)-xs)/0.016, 2))*ez; };
    // the front bowed and wavy, the sides barely; vertical creases on the front roll where the fold is pressed
    const bow=o.bow==null ? r.range(0.002, 0.006) : o.bow, ph=[r()*TAU, r()*TAU, r()*TAU, r()*TAU], wn=r.range(2, 3.5), rip=o.rip==null ? 0.0016 : o.rip;
    const RB=[0, 1], NE=o.ne||12, RT=[1, 0.94, 0.8, 0.6, 0.36, 0], nv=RB.length+NE+RT.length-1;
    const PT=[], UV=[], AO=[]; for(let j=0;j<=nv;j++){ PT.push([]); UV.push([]); AO.push([]); }
    let zA=null;
    per.forEach((s, i)=>{
      const off=s.wF*(bow*(1-Math.pow(s.x/W, 2))+Math.min(0.0025, H*0.045)*Math.sin(s.x/W*Math.PI*wn+ph[0]))+(1-s.wF)*Math.min(0.0015, H*0.03)*Math.sin((s.x+s.z)*30+ph[1]);
      const re=lerp(s.ea.re, s.eb.re, s.wb), kx=s.x+s.nx*(off-re), kz=s.z+s.nz*(off-re), yt=top(kx, kz);
      // bottom: the centre, then the edge of the core
      PT[0][i]=[0, 0, 0]; PT[1][i]=[kx, 0, kz]; AO[0][i]=0.45; AO[1][i]=0.45;
      // the roll, bottom to top
      const E=[];
      for(let k=0;k<NE;k++){ const th=-Math.PI/2+Math.PI*(k+0.5)/NE, yf=0.5+0.5*Math.sin(th), A=bulge(s.ea, yf), B=bulge(s.eb, yf);
        let b=lerp(A[0], B[0], s.wb); b+=s.wF*rip*Math.cos(th)*Math.sin(kx*TAU/0.045+ph[2])*(0.6+0.4*Math.sin(kx*9+ph[3]));
        E.push([kx+s.nx*b, yt*yf, kz+s.nz*b]); AO[2+k][i]=(0.5+0.5*smooth(0.02, 0.5, yf))*lerp(A[1], B[1], s.wb); }
      E.forEach((p, k)=>{ PT[2+k][i]=p; });
      // the top, the edge of the core to the centre
      RT.forEach((q, k)=>{ PT[2+NE+k][i]=[kx*q, top(kx*q, kz*q), kz*q]; AO[2+NE+k][i]=1; });
      // the pattern unrolled: on the top where it lies, over the roll and under, as if the fold were opened out
      RT.forEach((q, k)=>{ UV[2+NE+k][i]=[kx*q, kz*q]; });
      let arc=0, prev=PT[2+NE][i];
      for(let k=NE-1;k>=0;k--){ const p=PT[2+k][i]; arc+=Math.hypot(p[0]-prev[0], p[1]-prev[1], p[2]-prev[2]); prev=p; UV[2+k][i]=[kx+s.nx*arc, kz+s.nz*arc];
        if(k===Math.floor(NE/2) && s.wF===1 && zA==null && Math.abs(s.x)<W*0.3) zA=kz+s.nz*arc; }
      const far=Math.hypot(kx, kz); arc+=Math.hypot(PT[1][i][0]-prev[0], PT[1][i][1]-prev[1], PT[1][i][2]-prev[2]);
      UV[1][i]=[kx+s.nx*arc, kz+s.nz*arc]; UV[0][i]=[kx+s.nx*(arc+far), kz+s.nz*(arc+far)];
    });
    if(zA==null) zA=D;
    const su=1/(o.tile||0.1), sv=su, I=a=>Math.round(a*nu)%nu, J=b=>Math.round(b*nv);
    surf(gb, { nu, nv, closedU:true, conc:0.55, P:(a, b, i, j)=>PT[j][i%nu],
      uv:(a, b)=>{ const q=UV[J(b)][I(a)]; return o.uvFn ? o.uvFn(q[0], q[1], zA) : [q[0]*su, q[1]*sv]; },
      ao:(a, b)=>AO[J(b)][I(a)] });
    // how high the next one sits: the top's height round the core's edge
    let th=0; per.forEach(s=>{ th+=top(s.x*0.9, s.z*0.9); }); gb.th=th/nu;
    return top;
  }
  function folded(r, o){
    const gb=new GB(), top=foldSlab(gb, r, o);
    if(o.collar) sweep(gb, Array.from({ length:13 }, (_, k)=>{ const a=Math.PI*(0.08+0.84*k/12), x=0.05*Math.cos(a), z=o.d/2-0.07+0.045*Math.sin(a); return [x, top(x, z)+0.002, z]; }),
      { rad:()=>[0.004, 0.012], up:[0, 1, 0], nu:10, partId:0, cap0:{ part:0 }, cap1:{ part:0 }, su:10, sv:10, conc:0 });
    return gb;
  }
  // a saree's border shows along its front fold: the tile's border (v under 0.22) laid either side of the fold's crest
  const sareeFold=(r, o)=>folded(r, Object.assign({}, o, { uvFn:(x, z, zA)=>[x/0.14, Math.abs(z-zA)/0.5] }));

  /* ---------------- shoes ---------------- */
  // along z, its heel at -L/2 and toe at +L/2; its outline from heel, waist, ball and toe widths; top(t) its height over
  // its sole's underside; heelH a heel's lift; open where its opening is; its sole a part of its own
  function shoe(gb, o){
    const L=o.L, asym=o.asym==null ? 0.008 : o.asym;
    const hw=t=>t<0.45 ? lerp(o.Wh, o.Wb*0.84, smooth(0.1, 0.45, t)) : t<0.72 ? lerp(o.Wb*0.84, o.Wb, smooth(0.45, 0.72, t)) : lerp(o.Wb, o.Wb*(o.toeW||0.72), smooth(0.72, 0.97, t));
    const lift=t=>o.heelH ? o.heelH*(1-smooth(0.22, 0.66, t)) : 0, cx=t=>asym*smooth(0.45, 1, t), end=t=>Math.pow(Math.max(0, 1-Math.pow(Math.abs(2*t-1), o.endE||6)), 0.5);
    surf(gb, { nu:o.nu||24, nv:o.nv||24, closedU:true, su:o.su||12, sv:o.sv||12, out:[0.5, 0.5, [0, 1, 0]],
      P:(a, b)=>{ const t=b, th=-Math.PI/2+a*TAU, c=Math.cos(th), sn=Math.sin(th), w=hw(t), h=o.top(t), y0=lift(t), so=o.sole;
        let y=sn>=0 ? y0+so+(h-so)*Math.pow(sn, o.topE||0.7) : y0+so*(1-Math.pow(-sn, 0.35)), x=cx(t)+w*spow(c, 0.55);
        const yc=y0+(so+h)/2, e=end(t); x=cx(t)+(x-cx(t))*e; y=yc+(y-yc)*e;
        if(o.curl) y+=o.curl*smooth(0.86, 1, t);
        return [x, y, -L/2+t*L]; },
      part:(a, b, p)=>{ const sn=Math.sin(-Math.PI/2+a*TAU); if(sn<0.06) return o.soleP==null ? 4 : o.soleP; if(o.open && b>o.open[0] && b<o.open[1] && sn>(o.openS||0.72)) return 5; return o.upperP||0; },
      ao:(a)=>{ const sn=Math.sin(-Math.PI/2+a*TAU); return 0.7+0.3*smooth(-0.3, 0.6, sn); }, conc:0.4 });
    if(o.heelH) sweep(gb, [[cx(0.08), 0, -L/2+0.035], [cx(0.08), lift(0.1)*0.5, -L/2+0.032], [cx(0.1), lift(0.1)+0.004, -L/2+0.03]], { rad:t=>[lerp(0.007, 0.018, t), lerp(0.007, 0.02, t)], nu:12, partId:o.heelP==null ? 4 : o.heelP, cap0:{ part:4 }, conc:0 });
    return gb;
  }
  const strap=(gb, pts, w, part)=>sweep(gb, pts, { rad:()=>[0.0028, w], up:[0, 0, 1], nu:8, partId:part, cap0:{ part }, cap1:{ part }, su:20, sv:20, conc:0 });
  const SHOES={
    oxford:r=>{ const gb=new GB(); shoe(gb, { L:0.29, Wb:0.05, Wh:0.035, sole:0.016, top:t=>lerp(lerp(0.075, 0.068, smooth(0, 0.3, t)), 0.038, smooth(0.5, 0.95, t)), open:[0.03, 0.36], openS:0.66 }); return gb; },
    loafer:r=>{ const gb=new GB(); shoe(gb, { L:0.285, Wb:0.048, Wh:0.034, sole:0.014, top:t=>lerp(0.06, 0.036, smooth(0.45, 0.95, t)), open:[0.03, 0.46], openS:0.6, soleP:7 }); return gb; },
    sneaker:r=>{ const gb=new GB(); shoe(gb, { L:0.29, Wb:0.053, Wh:0.04, sole:0.03, top:t=>lerp(lerp(0.085, 0.08, smooth(0, 0.3, t)), 0.05, smooth(0.5, 0.95, t)), open:[0.04, 0.32], openS:0.66, soleP:1, toeW:0.8, endE:5 }); return gb; },
    heels:r=>{ const gb=new GB(); shoe(gb, { L:0.24, Wb:0.041, Wh:0.028, sole:0.008, heelH:0.075, top:t=>t<0.16 ? 0.055 : t<0.56 ? 0.012 : lerp(0.012, 0.04, smooth(0.56, 0.7, t))*(1-0.3*smooth(0.85, 1, t)), open:[0.1, 0.6], openS:0.2, toeW:0.6 }); return gb; },
    sandal:r=>{ const gb=new GB(); shoe(gb, { L:0.27, Wb:0.05, Wh:0.038, sole:0.02, top:()=>0.022, soleP:7, upperP:0, endE:5 });
      for(const [t, hh] of [[0.62, 0.042], [0.4, 0.05]]){ const z=-0.135+0.27*t, w=0.05; strap(gb, Array.from({ length:11 }, (_, k)=>{ const a=Math.PI*k/10; return [-w*Math.cos(a), 0.02+hh*Math.sin(a), z]; }), 0.011, 1); }
      return gb; },
    kolhapuri:r=>{ const gb=new GB(); shoe(gb, { L:0.27, Wb:0.05, Wh:0.04, sole:0.016, top:()=>0.017, soleP:0, upperP:0, endE:4, su:16, sv:16 });
      for(const [t, hh, w] of [[0.56, 0.045, 0.05], [0.45, 0.05, 0.047]]){ const z=-0.135+0.27*t; strap(gb, Array.from({ length:11 }, (_, k)=>{ const a=Math.PI*k/10; return [-w*Math.cos(a), 0.016+hh*Math.sin(a), z+0.012*Math.sin(a)]; }), 0.014, 0); }
      sweep(gb, Array.from({ length:13 }, (_, k)=>{ const a=TAU*k/12; return [-0.018+0.011*Math.cos(a), 0.024+0.008*Math.sin(a), 0.085]; }), { r:0.0025, up:[0, 0, 1], nu:6, partId:0, conc:0 });
      return gb; },
    jutti:r=>{ const gb=new GB(); shoe(gb, { L:0.27, Wb:0.045, Wh:0.034, sole:0.01, top:t=>t<0.12 ? 0.035 : t<0.42 ? 0.012 : lerp(0.035, 0.022, smooth(0.6, 1, t)), open:[0.08, 0.44], openS:0.3, soleP:7, toeW:0.4, curl:0.025, endE:3, su:10, sv:10 }); return gb; },
    slipper:r=>{ const gb=new GB(); shoe(gb, { L:0.27, Wb:0.05, Wh:0.04, sole:0.018, top:()=>0.02, soleP:6, upperP:0, endE:5, su:14, sv:14 });
      for(const s of [-1, 1]) strap(gb, [[-0.012, 0.02, 0.075], [-0.008, 0.034, 0.06], [s*0.022, 0.03, 0.03], [s*0.044, 0.02, -0.005]], 0.008, 1);
      return gb; },
  };

  /* ---------------- bags, cases, boxes, baskets, hats, belts ---------------- */
  const BITS={
    tote:r=>{ const gb=new GB(), w=0.34, h=0.27, d=0.13; pillow(gb, { w, h, d, e1:0.2, eF:0.25, eB:0.25, eY:0.14, taper:0.86, su:9, sv:9, part:(a)=>Math.sin(Math.PI+a*TAU)>0.92 ? 5 : 0 });
      for(const z of [d/2*0.82, -d/2*0.82]) sweep(gb, Array.from({ length:13 }, (_, k)=>{ const a=Math.PI*k/12; return [-0.075*Math.cos(a), h-0.01+0.12*Math.sin(a), z]; }), { rad:()=>[0.012, 0.003], up:[0, 0, 1], nu:8, partId:0, su:9, sv:9, conc:0 });
      return gb; },
    sling:r=>{ const gb=new GB(), w=0.25, h=0.17, d=0.07; pillow(gb, { w, h, d, e1:0.32, eF:0.35, eB:0.35, eY:0.35, su:10, sv:10 });
      pillow(gb, { w:w*0.98, h:0.11, d:0.014, x0:0, y0:h-0.112, z0:d/2-0.002, e1:0.3, eF:0.5, eB:0.5, eY:0.25, nu:20, nv:10, su:10, sv:10 });
      pillow(gb, { w:0.018, h:0.014, d:0.008, y0:h-0.11, z0:d/2+0.006, e1:0.4, eF:0.4, eB:0.4, eY:0.4, nu:10, nv:6, partId:3, conc:0 });
      sweep(gb, Array.from({ length:15 }, (_, k)=>{ const a=Math.PI*k/14; return [-0.115*Math.cos(a), h+0.06*Math.sin(a), -0.012]; }), { r:0.004, up:[0, 0, 1], nu:6, partId:0, su:10, sv:10, conc:0 });
      return gb; },
    clutch:r=>{ const gb=new GB(); pillow(gb, { w:0.26, h:0.13, d:0.035, e1:0.3, eF:0.45, eB:0.45, eY:0.35, su:10, sv:10 }); pillow(gb, { w:0.03, h:0.016, d:0.008, y0:0.095, z0:0.02, e1:0.5, eF:0.5, eB:0.5, eY:0.5, nu:10, nv:6, partId:3, conc:0 }); return gb; },
    potli:r=>{ const gb=new GB(); revolve(gb, [[0, 0], [0.045, 0.003], [0.072, 0.03], [0.078, 0.062], [0.066, 0.1], [0.034, 0.132], [0.021, 0.146], [0.03, 0.156], [0.05, 0.172], [0.056, 0.18], [0.04, 0.178], [0.018, 0.16], [0, 0.152]], { nu:22, su:9, sv:9, out:[0, 0.3, [1, 0, 0]] });
      sweep(gb, Array.from({ length:17 }, (_, k)=>{ const a=TAU*k/16; return [0.024*Math.cos(a), 0.147, 0.024*Math.sin(a)]; }), { r:0.003, up:[0, 1, 0], nu:6, partId:3, conc:0 });
      return gb; },
    suitcase:(r, big)=>{ const gb=new GB(), w=big ? 0.66 : 0.55, h=big ? 0.27 : 0.23, d=big ? 0.44 : 0.38;
      pillow(gb, { w, h, d, e1:0.14, eF:0.16, eB:0.16, eY:0.2, nu:40, nv:20, su:6, sv:6, part:(a, b, p)=>Math.abs(p[1]-h/2)<0.006 ? 4 : 0, conc:0.2 });
      sweep(gb, [[-0.075, h/2+0.02, d/2-0.004], [-0.065, h/2+0.02, d/2+0.026], [0.065, h/2+0.02, d/2+0.026], [0.075, h/2+0.02, d/2-0.004]], { rad:()=>[0.006, 0.012], up:[0, 1, 0], nu:8, partId:4, conc:0 });
      for(const y of [0.04, h-0.04]) for(const z of [-d/2+0.04, d/2-0.04]) pillow(gb, { w:0.03, h:0.05, d:0.05, x0:-w/2-0.01, y0:y-0.025, z0:z, e1:0.6, eF:1, eB:1, eY:1, nu:12, nv:8, partId:4, conc:0 });
      return gb; },
    box:(r, o)=>{ const gb=new GB(), w=o.w, h=o.h, d=o.d; pillow(gb, { w, h:h-0.02, d, e1:0.08, eF:0.08, eB:0.08, eY:0.08, su:7, sv:7, conc:0.2 });
      pillow(gb, { w:w+0.01, h:0.035, d:d+0.01, y0:h-0.035, e1:0.08, eF:0.08, eB:0.08, eY:0.15, partId:o.lid==null ? 1 : o.lid, su:7, sv:7, conc:0.2 });
      if(o.label) pillow(gb, { w:0.09, h:0.05, d:0.003, x0:0, y0:(h-0.035)/2-0.025, z0:d/2, e1:0.1, eF:0.1, eB:0.1, eY:0.1, nu:8, nv:6, partId:6, conc:0 });
      return gb; },
    basket:(r, o)=>{ const gb=new GB(), w=o.w/2, d=o.d/2, h=o.h, e=0.4;
      const prof=[[0, 0.008], [0.8, 0], [0.95, 0.018], [1, 0.07], [1.03, h*0.55], [1.05, h], [1.07, h+0.008], [1.04, h+0.018], [0.99, h+0.01], [0.98, h-0.02], [0.95, 0.04], [0.9, 0.016], [0, 0.016]];
      surf(gb, { nu:30, nv:prof.length-1, closedU:true, su:7, sv:7, out:[0, 0.25, [1, 0, 0]], conc:0.3,
        P:(a, b, i, j)=>{ const th=a*TAU, k=prof[j][0]; return [w*k*spow(Math.cos(th), e), prof[j][1], d*k*spow(Math.sin(th), e)]; },
        ao:(a, b)=>b>0.62 ? 0.62 : 1 });
      return gb; },
    hat:(r, felt)=>{ const gb=new GB(), br=felt ? 0.16 : 0.21, prof=felt ? [[0, 0.118], [0.04, 0.118], [0.075, 0.11], [0.088, 0.08], [0.09, 0.035], [0.095, 0.02], [0.13, 0.016], [0.16, 0.022], [0.163, 0.018], [0.13, 0.01], [0.095, 0.012], [0.084, 0.03], [0.08, 0.1], [0, 0.104]]
        : [[0, 0.112], [0.035, 0.11], [0.072, 0.098], [0.09, 0.07], [0.095, 0.035], [0.1, 0.02], [0.15, 0.013], [0.2, 0.004], [br, 0.0], [0.2, -0.004], [0.15, 0.006], [0.1, 0.012], [0.086, 0.03], [0.08, 0.09], [0, 0.1]];
      revolve(gb, prof, { nu:28, su:10, sv:10, out:[0, 0.08, [0, 1, 0]], part:(a, b, p)=>(p[1]>0.019 && p[1]<0.036 && Math.hypot(p[0], p[2])>0.089) ? 1 : 0 });
      return gb; },
    belt:r=>{ const gb=new GB(), path=[], turns=2.6, n=60; for(let k=0;k<=n;k++){ const a=TAU*turns*k/n; const rr=0.028+0.0046*a/TAU; path.push([rr*Math.cos(a), 0.0175, rr*Math.sin(a)]); }
      sweep(gb, path, { rad:()=>[0.0022, 0.0172], up:[0, 1, 0], nu:8, e:0.4, partId:0, cap0:{ part:0 }, cap1:{ part:0 }, su:14, sv:14, conc:0.3 });
      const q=path[n]; pillow(gb, { w:0.012, h:0.042, d:0.045, x0:q[0]+0.004, y0:-0.0035, z0:q[2], e1:0.3, eF:0.3, eB:0.3, eY:0.3, nu:10, nv:6, partId:r()<0.5 ? 3 : 2, conc:0 });
      return gb; },
  };

  /* ---------------- colours by family ---------------- */
  const FAM={
    white:['#f3f0e8','#ebe6db','#f6f4ef','#e4dfd3','#efe9dc'], cream:['#e6dcc4','#dccfb2','#efe3c8','#d8cbb0'], beige:['#c8b79a','#b9a684','#d2c2a2','#a8977a'],
    grey:['#b9b5ae','#9c9890','#7d7a75','#cfcbc4','#5f5d5a'], blue:['#2d4a7a','#4a6fa5','#7fa3c9','#9fbbd6','#5c7fa8','#c3d4e6'], navy:['#1f2c45','#23304d','#1a2236','#2c3a5a'],
    denim:['#2b3a55','#3c5378','#5a7399','#1d2738','#6d84a8'], green:['#3f6a4a','#6f8f5c','#2c4f3f','#8aa37b','#a9b49c','#1f4d3a'], olive:['#6b6b3a','#7d7a46','#5e5a32','#8a8456'],
    teal:['#1f6f6f','#2f8a8a','#3d6b73','#5c9a96'], red:['#8c2a2a','#b23a3a','#a1262e','#c43d3d'], maroon:['#5e1a22','#6e1f2a','#7a2321','#4f161c'],
    pink:['#d97a96','#e6a4b4','#c2557a','#f0c2cc','#e88fa8'], rani:['#c2185b','#b0306a','#d0306f'], mustard:['#d9a43a','#c9902c','#e0b44a','#b97a1f'],
    yellow:['#e8c35a','#f0d27a','#e6b93c'], orange:['#c8602e','#d9783f','#e08a4a','#b5542f'], rust:['#9c4a2a','#a5562f','#8e3f22'],
    purple:['#5a3a6e','#7d5a91','#9b7bb0','#4a2c5a','#b49ac6'], brown:['#5f3b25','#7a5236','#6b4a2f','#8e5a3a','#4a2e1e'], tan:['#a87b52','#b98b5e','#c49a6c','#9a6b43'],
    black:['#1b1b1d','#232326','#2a2a2e','#141416'], charcoal:['#33363c','#3a3d44','#2c2f35','#45484f'], gold:['#c9a04a','#b8913e','#d4ad5a'], silver:['#b9bcc2','#a5a8ae'],
    nude:['#d9b8a0','#c9a48a','#e2c4ae'], pastel:['#cfe0d8','#e8d5e0','#d9e4f0','#f0e2cf','#e0d9f0','#f3dede'],
  };
  const COLS={
    shirt:{ white:4, blue:4, grey:1.2, navy:1, pink:0.6, cream:1, green:0.4, black:0.6, beige:0.6, pastel:0.8 },
    tee:{ white:2, black:2, grey:2, navy:1.5, green:1, red:0.8, mustard:0.6, blue:1.2, olive:1, pastel:1, maroon:0.6 },
    top:{ white:1.5, pink:1.5, pastel:1.5, yellow:1, blue:1, green:1, black:1, red:0.8, teal:0.7, mustard:0.6, cream:1 },
    kurta:{ white:1.5, cream:1.5, blue:1.2, mustard:1.2, green:1, maroon:1, pink:1, teal:1, rust:1, olive:0.6, yellow:0.6, black:0.5, purple:0.6, rani:0.6 },
    saree:{ red:1.5, maroon:1.5, rani:1.2, pink:1, mustard:1.2, green:1.2, teal:1, purple:1, orange:0.8, yellow:0.8, blue:0.7, cream:0.8, navy:0.4, black:0.4 },
    dress:{ black:1.5, red:1, pink:1.2, blue:1, green:1, pastel:1.5, yellow:0.8, white:0.8, navy:0.8, maroon:0.6, teal:0.6 },
    festive:{ maroon:2, red:1.2, rani:1.2, gold:0.8, green:1, teal:1, purple:1, mustard:1, navy:0.5, pink:0.8, cream:0.6 },
    jacket:{ black:2, charcoal:2, navy:2, beige:1, brown:1, grey:1, olive:0.6, maroon:0.4 },
    nehru:{ maroon:1.2, mustard:1, navy:1.2, beige:1, cream:0.8, black:0.8, green:0.6, rust:0.6 },
    trousers:{ black:1.5, charcoal:2, navy:1.5, beige:2, grey:1.5, brown:0.8, olive:0.6, cream:0.6 },
    denim:{ denim:5, black:1, grey:0.4 }, towel:{ white:2, cream:1.5, blue:1, grey:1, green:0.8, pink:0.8, mustard:0.6, teal:0.6, beige:1 },
    linen:{ white:2, cream:1.5, blue:1, pastel:1.5, beige:1, grey:0.8, pink:0.6, green:0.6 },
    sweater:{ grey:1.5, navy:1, maroon:1, beige:1.2, olive:0.8, mustard:0.6, black:0.8, cream:1, brown:0.6, green:0.6 },
    kid:{ yellow:1.5, red:1.2, blue:1.5, green:1.2, pink:1.5, orange:1, white:1, teal:0.8, pastel:1.2, navy:0.6 },
    shoe:{ black:2.5, brown:2.5, tan:1.5, charcoal:0.5 }, sneaker:{ white:3, grey:1, navy:1, black:1, blue:0.6, beige:0.6 },
    heel:{ black:2, nude:2, red:1, gold:0.8, maroon:0.6, silver:0.5, pink:0.5, tan:0.6 }, sandal:{ tan:2, brown:2, black:1.5, gold:0.6, beige:1 },
    slipper:{ navy:1, black:1, blue:1, red:0.8, white:0.6, grey:0.6, green:0.4 }, jutti:{ maroon:1.5, gold:1.5, red:1, green:0.8, navy:0.8, black:0.6, rani:0.8 },
    bag:{ black:2, tan:2, brown:1.5, beige:1.2, maroon:0.8, cream:0.8, nude:1, olive:0.5, navy:0.5, red:0.4, pink:0.4 },
    clutch:{ gold:1.5, silver:1, black:1, maroon:1, rani:0.6, cream:0.6, nude:0.6 },
    case:{ black:1.5, charcoal:1, navy:1.2, grey:1, maroon:0.6, teal:0.5, silver:0.8, olive:0.4, blue:0.6 },
    box:{ cream:1, beige:1.5, white:1, grey:1, tan:1, pastel:0.8 }, basket:{ tan:2, beige:2, brown:1, cream:1 },
    hat:{ beige:2, tan:1.5, cream:1, brown:0.8, black:0.6 }, belt:{ black:2, brown:2, tan:1.5 },
    hangerWood:{ tan:2, brown:2 }, hangerVelvet:{ black:2, cream:1, beige:1, charcoal:1, pink:0.4 }, hangerPlastic:{ white:2, black:1, blue:0.6, grey:0.6 },
  };
  // a palette leans the families; clothes only (shoes, cases, boxes keep their own)
  // neutral: what glass wardrobes in the reference study keep (docs/28: beige, white, grey, black, camel and a few muted
  // blues in 13 of the 15 whose colours read; bright festive wear in 2), the default
  const PALETTES={
    neutral:{ beige:2.4, white:2.2, cream:1.8, grey:2, black:1.8, charcoal:1.6, tan:1.8, brown:0.8, navy:0.9, blue:0.8, denim:0.9, olive:0.4, pastel:0.3, maroon:0.25, rust:0.25, mustard:0.2, gold:0.2, green:0.2, teal:0.15, red:0.15, pink:0.15, rani:0.12, purple:0.1, orange:0.1, yellow:0.1 },
    mixed:{}, everyday:{ white:1.4, blue:1.3, grey:1.3, navy:1.2, beige:1.2, denim:1.2, maroon:0.6, rani:0.5, gold:0.5 },
    festive:{ maroon:2.2, red:1.8, rani:2, gold:2, mustard:1.6, green:1.4, teal:1.4, purple:1.6, orange:1.4, white:0.5, grey:0.4, charcoal:0.6, pastel:0.6 },
    earthy:{ rust:2.5, olive:2.2, mustard:1.8, brown:1.8, tan:1.6, beige:1.6, cream:1.4, green:1.2, orange:1.4, blue:0.5, pink:0.4, rani:0.3, pastel:0.4, purple:0.4 },
    pastel:{ pastel:3, pink:1.6, cream:1.4, white:1.4, blue:1.2, green:1.0, black:0.4, charcoal:0.4, maroon:0.4, navy:0.5 },
    mono:{ white:2, black:2.4, charcoal:2, grey:2, cream:1.2, beige:1, navy:1, blue:0.3, red:0.2, pink:0.15, mustard:0.15, green:0.2, teal:0.15, purple:0.1, rani:0.1, orange:0.1, yellow:0.1, pastel:0.3 },
  };
  const LOOK_PALETTE={ 'japandi-in':'earthy', 'classic-in':'festive', 'modern-in':'neutral', 'minimal-in':'mono', 'simple-in':'everyday' };
  const JEWEL=['maroon','red','rani','green','teal','purple','mustard','navy','gold','orange'];
  const _c=new THREE.Color();
  function lumOf(hex){ _c.set(hex); return 0.3*_c.r+0.59*_c.g+0.11*_c.b; }
  function jitter(hex, r, k){ _c.set(hex); const hsl={}; _c.getHSL(hsl); _c.setHSL(fr(hsl.h+r.jit(0.012*k)), clamp(hsl.s+r.jit(0.06*k), 0, 1), clamp(hsl.l+r.jit(0.05*k), 0.02, 0.97)); return '#'+_c.getHexString(); }
  function pickCol(r, fam, pal, clothes){
    if(clothes && Array.isArray(pal) && pal.length) return { hex:jitter(r.pick(pal), r, 1), fam:'custom' };
    const w=Object.assign({}, COLS[fam]||COLS.shirt); if(clothes && pal && PALETTES[pal]) for(const k in w) w[k]*=(PALETTES[pal][k]==null ? 1 : PALETTES[pal][k]);
    const f=r.weighted(w)||'grey'; return { hex:jitter(r.pick(FAM[f]), r, 1), fam:f };
  }
  function secondCol(r, rule, c1, pal){
    const L=lumOf(c1.hex);
    switch(rule){
      case 'contrast': return jitter(L>0.55 ? r.pick(FAM[r.pick(['navy','blue','maroon','charcoal','green','red'])]) : r.pick(FAM[r.pick(['white','cream','white','gold','pastel'])]), r, 1);
      case 'print': return jitter(L>0.55 ? r.pick(FAM[r.pick(['navy','maroon','rust','green','blue','rani','teal'])]) : r.pick(FAM[r.pick(['cream','white','mustard','gold','pink'])]), r, 1);
      case 'border': {
        // a quiet wardrobe's sarees: the border in its own tone, a muted gold or a deep neutral (a folded saree shows mostly border)
        if(pal==='neutral' || pal==='mono'){ if(r.chance(0.45)) return secondCol(r, 'tone', c1, pal); if(r.chance(0.45)){ _c.set(r.pick(FAM.gold)); const hsl={}; _c.getHSL(hsl); _c.setHSL(hsl.h, hsl.s*0.45, hsl.l); return jitter('#'+_c.getHexString(), r, 0.4); } return jitter(r.pick(FAM[r.pick(['maroon','navy','charcoal','brown'])]), r, 0.6); }
        if(r.chance(0.35)) return jitter(r.pick(FAM.gold), r, 0.5); const fams=JEWEL.filter(f=>f!==c1.fam); return jitter(r.pick(FAM[r.pick(fams)]), r, 1); }
      case 'tone': { _c.set(c1.hex); const hsl={}; _c.getHSL(hsl); _c.setHSL(hsl.h, hsl.s, clamp(hsl.l+(hsl.l>0.5 ? -0.16 : 0.14), 0, 1)); return '#'+_c.getHexString(); }
      case 'white': return jitter(r.pick(FAM.white), r, 0.5);
      case 'gold': return jitter(r.pick(FAM.gold), r, 0.5);
      case 'band': return jitter(r.pick(FAM[r.pick(['black','brown','navy','maroon','cream'])]), r, 0.5);
      default: return c1.hex;
    }
  }

  /* ---------------- the kinds of thing ----------------
     group: where it is kept (hang, fold, roll, shoe, bag, store); v: its shape variants; cols its colour families; c2 the
     rule for its second colour; tiles its patterns; for a hanging thing, its hanger and how thick it hangs on the rail */
  const F=FABRIC_T, G=GOODS_T;
  const K={
    shirt:{ name:'Shirt, long sleeves', group:'hang', atlas:'fabric', v:3, cols:'shirt', c2:'contrast', tiles:{ plain:4, slub:2, pinstripe:2, gingham:1.5, madras:0.8 }, thick:0.03, build:r=>garment(r, { L:r.range(0.66, 0.72), W:0.212, T:0.013, sleeve:r.range(0.52, 0.58), collar:'shirt', placket:true, hemDip:0.035 }) },
    'shirt-half':{ name:'Shirt, half sleeves', group:'hang', atlas:'fabric', v:2, cols:'shirt', c2:'contrast', tiles:{ plain:3, slub:2, gingham:1.5, madras:1, butti:0.6 }, thick:0.028, build:r=>garment(r, { L:r.range(0.64, 0.7), W:0.212, T:0.013, sleeve:0.2, sleeveR:0.058, collar:'shirt', placket:true, hemDip:0.03 }) },
    top:{ name:'Top', group:'hang', atlas:'fabric', v:3, cols:'top', c2:'print', tiles:{ plain:2, floral:2, butti:1.5, pinstripe:0.8, silk:1, bandhani:0.5 }, thick:0.026, build:r=>garment(r, { L:r.range(0.52, 0.62), W:0.185, T:0.012, sleeve:r.pick([0, 0.14, 0.2]), flare:1.12, neck:0.06, hemDip:0.01 }) },
    kurti:{ name:'Kurti', group:'hang', atlas:'fabric', v:3, cols:'kurta', c2:'print', tiles:{ block:2, ikat:1.2, butti:1.5, floral:1.2, bandhani:0.8, plain:1, slub:0.8 }, thick:0.03, build:r=>garment(r, { L:r.range(0.74, 0.86), W:0.19, T:0.013, sleeve:r.pick([0.22, 0.4, 0.45]), flare:1.18, flareAt:0.45, sleeveR:0.046, collar:r.chance(0.5) ? 'band' : null, placket:r.chance(0.5) ? 0.16 : 0, hemDip:0.012 }) },
    kurta:{ name:'Kurta', group:'hang', atlas:'fabric', v:3, cols:'kurta', c2:'print', tiles:{ plain:1.5, slub:1.5, block:2, ikat:1.2, butti:1.5, floral:0.6, bandhani:0.6, silk:0.6 }, thick:0.032, build:r=>garment(r, { L:r.range(0.95, 1.06), W:0.205, T:0.014, sleeve:r.range(0.5, 0.56), flare:1.12, flareAt:0.55, sleeveR:0.048, collar:'band', placket:0.24, hemDip:0.015 }) },
    'kurta-dupatta':{ name:'Kurta with dupatta', group:'hang', atlas:'fabric', v:3, cols:'kurta', c2:'border', tiles:{ block:2, butti:2, silk:1.2, bandhani:1, ikat:0.8, brocade:0.4 }, thick:0.042, build:r=>garment(r, { L:r.range(0.98, 1.1), W:0.195, T:0.014, sleeve:0.46, flare:1.16, flareAt:0.5, sleeveR:0.046, dupatta:r.range(0.85, 1.0) }) },
    dress:{ name:'Dress', group:'hang', atlas:'fabric', v:3, cols:'dress', c2:'print', tiles:{ plain:2, floral:2, silk:1, butti:1, gingham:0.5, bandhani:0.5 }, thick:0.042, build:r=>garment(r, { L:r.range(0.86, 0.98), W:0.17, T:0.012, sleeve:r.pick([0, 0, 0.12]), flare:1.34, full:3.0, flareAt:0.36, waist:[0.33, 0.86], a1:0.02, folds:r.range(3.5, 5), neck:0.05, drop:0.045, hemDip:0.015 }) },
    'dress-long':{ name:'Long dress', group:'hang', atlas:'fabric', v:3, cols:'dress', c2:'print', tiles:{ floral:2, plain:1.5, silk:1.5, ikat:1, bandhani:0.8 }, thick:0.05, build:r=>garment(r, { L:r.range(1.22, 1.36), W:0.17, T:0.012, sleeve:r.pick([0, 0.14, 0.5]), flare:1.3, full:3.6, flareAt:0.3, waist:[0.26, 0.86], a1:0.024, folds:r.range(4, 5.5), neck:0.05, drop:0.045, hemDip:0.02 }) },
    anarkali:{ name:'Anarkali', group:'hang', atlas:'fabric', v:3, cols:'festive', c2:'border', tiles:{ brocade:1.5, silk:1.5, butti:1, block:0.8 }, thick:0.06, build:r=>garment(r, { L:r.range(1.18, 1.32), W:0.175, T:0.013, sleeve:0.5, sleeveR:0.042, flare:1.32, full:4.2, flareAt:0.28, waist:[0.24, 0.86], a1:0.026, folds:r.range(5, 6.5), band:0.07, drop:0.045, hemDip:0.02 }) },
    saree:{ name:'Saree', group:'hang', atlas:'fabric', v:3, cols:'saree', c2:'border', tiles:{ saree:1 }, thick:0.032, hanger:'bar', build:saree },
    jacket:{ name:'Blazer', group:'hang', atlas:'fabric', v:2, cols:'jacket', c2:'tone', tiles:{ plain:2, slub:1.5, madras:0.3 }, thick:0.075, build:r=>garment(r, { L:r.range(0.7, 0.76), W:0.225, T:0.03, chest:0.35, sleeve:0.6, sleeveR:0.056, sleeveT:0.018, drop:0.035, neck:0.08, a1:0.006, flare:1.02, collar:'lapel', placket:0.42, hemDip:0.008 }) },
    nehru:{ name:'Nehru jacket', group:'hang', atlas:'fabric', v:2, cols:'nehru', c2:'tone', tiles:{ brocade:1.5, silk:1.5, slub:1.5, plain:1 }, thick:0.05, build:r=>garment(r, { L:r.range(0.64, 0.7), W:0.2, T:0.022, chest:0.25, sleeve:0, drop:0.04, neck:0.06, a1:0.005, flare:1.0, collar:'band', placket:true }) },
    trousers:{ name:'Trousers over the bar', group:'hang', atlas:'fabric', v:2, cols:'trousers', c2:'tone', tiles:{ plain:3, slub:1, pinstripe:0.6 }, thick:0.05, hanger:'bar', build:overBar },
    'trousers-long':{ name:'Trousers, clipped', group:'hang', atlas:'fabric', v:2, cols:'trousers', c2:'tone', tiles:{ plain:3, slub:1, pinstripe:0.6 }, thick:0.042, hanger:'clip', build:r=>garment(r, { L:r.range(0.98, 1.04), W:0.17, T:0.016, straight:true, drop:0.01, neck:0.17, sleeve:0, flare:1.04, folds:2, a1:0.006 }) },
    tie:{ name:'Tie', group:'part', atlas:'fabric', v:2, cols:'shirt', c2:'contrast', tiles:{ silk:2, pinstripe:2, butti:1.5, madras:0.6 }, build:tie, uvRot:0.78 },
    'f-shirt':{ name:'Folded shirt', group:'fold', atlas:'fabric', v:3, cols:'shirt', c2:'contrast', tiles:{ plain:4, slub:2, pinstripe:2, gingham:1.5, madras:0.8 }, build:r=>folded(r, { w:0.25, h:0.044, d:0.31, collar:true, rc:0.01, front:[1, 1, 0, 0.7], side:[1, 0.85, 0, 0.75], back:[2, 1, 0.004, 0.9, 0.5], lump:0.05, crease:0.045, ft:0.14 }) },
    'f-tee':{ name:'Folded tee', group:'fold', atlas:'fabric', v:3, cols:'tee', c2:'contrast', tiles:{ knit:5, plain:1 }, build:r=>folded(r, { w:0.27, h:0.03, d:0.27, rc:0.018, front:r.chance(0.55) ? [2, 0.9, 0.006, 0.85, 0.4] : [1, 1, 0, 0.9], side:[1, 0.9, 0, 0.85], back:[3, 1, 0.005, 0.9, 0.5], lump:0.16, nb:5, crease:0.03 }) },
    'f-jeans':{ name:'Folded jeans', group:'fold', atlas:'fabric', v:3, cols:'denim', c2:'tone', tiles:{ denim:1 }, build:r=>folded(r, { w:0.32, h:0.05, d:0.27, tile:0.08, rc:0.014, front:[1, 1.05, 0, 0.8], side:[2, 0.75, 0.006, 0.85, 0.5], back:[2, 0.8, 0.008, 0.9, 0.5], lump:0.08, crease:0.02, ft:0.12, rip:0.0022 }) },
    'f-trousers':{ name:'Folded trousers', group:'fold', atlas:'fabric', v:3, cols:'trousers', c2:'tone', tiles:{ plain:3, slub:1 }, build:r=>folded(r, { w:0.32, h:0.038, d:0.27, rc:0.014, front:[1, 1, 0, 0.8], side:[2, 0.75, 0.005, 0.85, 0.5], back:[2, 0.8, 0.006, 0.9, 0.5], lump:0.08, crease:0.04 }) },
    'f-towel':{ name:'Folded towel', group:'fold', atlas:'fabric', v:3, cols:'towel', c2:'tone', tiles:{ terry:1 }, build:r=>folded(r, { w:0.3, h:0.066, d:0.26, tile:0.16, rc:0.026, front:r.chance(0.25) ? [2, 1, 0.007, 0.95, 0.6] : [1, 1.05, 0, 1], side:[2, 0.8, 0.005, 0.95, 0.6], back:[3, 0.8, 0.006, 0.95, 0.55], lump:0.12, puff:r.range(0.02, 0.08), crease:0.015, rip:0.001 }) },
    'f-saree':{ name:'Folded saree', group:'fold', atlas:'fabric', v:3, cols:'saree', c2:'border', tiles:{ saree:1 }, build:r=>sareeFold(r, { w:0.33, h:0.024, d:0.25, rc:0.012, front:[1, 1, 0, 0.75], side:[1, 0.9, 0, 0.8], back:[2, 1, 0.003, 0.9, 0.5], lump:0.14, crease:0.05 }) },
    'f-linen':{ name:'Folded linen', group:'fold', atlas:'fabric', v:3, cols:'linen', c2:'print', tiles:{ plain:2, floral:1.5, block:1.5, gingham:0.6 }, build:r=>folded(r, { w:0.38, h:0.058, d:0.3, tile:0.14, rc:0.018, front:[2, 0.95, 0.006, 0.85, 0.5], side:[2, 0.8, 0.005, 0.85, 0.5], back:[3, 0.8, 0.005, 0.9, 0.55], lump:0.1, crease:0.04 }) },
    'f-sweater':{ name:'Folded sweater', group:'fold', atlas:'fabric', v:3, cols:'sweater', c2:'tone', tiles:{ knit:1 }, build:r=>folded(r, { w:0.3, h:0.062, d:0.29, tile:0.06, rc:0.03, front:[1, 1.1, 0, 0.95], side:[1, 1, 0, 0.95], back:[2, 0.9, 0.006, 0.95, 0.55], lump:0.15, nb:5, puff:r.range(0.02, 0.09), crease:0.012, rip:0.002 }) },
    'roll-tee':{ name:'Rolled tee', group:'roll', atlas:'fabric', v:1, cols:'tee', c2:'contrast', tiles:{ knit:3, plain:1 }, build:r=>{ const gb=new GB(); pillow(gb, { w:0.2, h:0.06, d:0.06, e1:0.55, eF:1, eB:1, eY:1, wrinkle:0.003, su:10, sv:10 }); return gb; } },
    'roll-socks':{ name:'Rolled socks', group:'roll', atlas:'fabric', v:1, cols:'tee', c2:'contrast', tiles:{ knit:1 }, build:r=>{ const gb=new GB(); pillow(gb, { w:0.09, h:0.05, d:0.05, e1:0.7, eF:1, eB:1, eY:1, su:16, sv:16 }); return gb; } },
    oxford:{ name:'Formal shoes', group:'shoe', atlas:'goods', v:1, cols:'shoe', c2:'tone', tiles:{ leather:3, suede:0.6, patent:0.5 }, build:SHOES.oxford, pair:true },
    loafer:{ name:'Loafers', group:'shoe', atlas:'goods', v:1, cols:'shoe', c2:'tone', tiles:{ leather:2, suede:1.5 }, build:SHOES.loafer, pair:true },
    sneaker:{ name:'Sneakers', group:'shoe', atlas:'goods', v:1, cols:'sneaker', c2:'white', tiles:{ canvas:2, leather:2, suede:0.5 }, build:SHOES.sneaker, pair:true },
    heels:{ name:'Heels', group:'shoe', atlas:'goods', v:1, cols:'heel', c2:'tone', tiles:{ patent:1.5, suede:1.5, leather:1 }, build:SHOES.heels, pair:true },
    sandal:{ name:'Sandals', group:'shoe', atlas:'goods', v:1, cols:'sandal', c2:'tone', tiles:{ leather:3 }, build:SHOES.sandal, pair:true },
    kolhapuri:{ name:'Kolhapuris', group:'shoe', atlas:'goods', v:1, cols:'sandal', c2:'tone', tiles:{ leather:3 }, build:SHOES.kolhapuri, pair:true },
    jutti:{ name:'Juttis', group:'shoe', atlas:'fabric', v:1, cols:'jutti', c2:'gold', tiles:{ brocade:3, silk:1 }, build:SHOES.jutti, pair:true },
    slipper:{ name:'Slippers', group:'shoe', atlas:'goods', v:1, cols:'slipper', c2:'tone', tiles:{ rubber:3 }, build:SHOES.slipper, pair:true },
    tote:{ name:'Tote', group:'bag', atlas:'goods', v:1, cols:'bag', c2:'tone', tiles:{ leather:2, pebbled:1.5, canvas:1.5, quilted:0.5 }, build:BITS.tote },
    sling:{ name:'Sling bag', group:'bag', atlas:'goods', v:1, cols:'bag', c2:'tone', tiles:{ leather:2, quilted:1.5, pebbled:1 }, build:BITS.sling },
    clutch:{ name:'Clutch', group:'bag', atlas:'goods', v:1, cols:'clutch', c2:'tone', tiles:{ patent:1, quilted:1, suede:1 }, build:BITS.clutch },
    potli:{ name:'Potli', group:'bag', atlas:'fabric', v:1, cols:'festive', c2:'gold', tiles:{ brocade:2, silk:1.5 }, build:BITS.potli },
    suitcase:{ name:'Cabin suitcase', group:'store', atlas:'goods', v:1, cols:'case', c2:'tone', tiles:{ ridged:3, plastic:1 }, build:r=>BITS.suitcase(r, false) },
    'suitcase-m':{ name:'Suitcase', group:'store', atlas:'goods', v:1, cols:'case', c2:'tone', tiles:{ ridged:3, plastic:1 }, build:r=>BITS.suitcase(r, true) },
    box:{ name:'Storage box', group:'store', atlas:'goods', v:2, cols:'box', c2:'tone', tiles:{ kraft:2, canvas:1.5, plastic:1 }, build:r=>BITS.box(r, { w:r.range(0.34, 0.4), h:r.range(0.2, 0.26), d:r.range(0.28, 0.33), label:r.chance(0.6) }) },
    shoebox:{ name:'Shoe box', group:'store', atlas:'goods', v:1, cols:'box', c2:'tone', tiles:{ kraft:3 }, build:r=>BITS.box(r, { w:0.33, h:0.125, d:0.21, label:true }) },
    basket:{ name:'Basket', group:'store', atlas:'goods', v:2, cols:'basket', c2:'tone', tiles:{ wicker:2, cane:1, jute:1.5 }, build:r=>BITS.basket(r, { w:r.range(0.3, 0.38), d:r.range(0.24, 0.3), h:r.range(0.16, 0.22) }) },
    hat:{ name:'Sun hat', group:'store', atlas:'goods', v:1, cols:'hat', c2:'band', tiles:{ straw:3 }, build:r=>BITS.hat(r, false) },
    'hat-felt':{ name:'Felt hat', group:'store', atlas:'goods', v:1, cols:'hat', c2:'band', tiles:{ suede:3 }, build:r=>BITS.hat(r, true) },
    belt:{ name:'Rolled belt', group:'roll', atlas:'goods', v:1, cols:'belt', c2:'tone', tiles:{ leather:3, pebbled:1 }, build:BITS.belt },
    'hanger-wood':{ name:'Wooden hanger', group:'part', atlas:'goods', v:1, cols:'hangerWood', tiles:{ wood:1 }, build:()=>hanger('wood') },
    'hanger-velvet':{ name:'Velvet hanger', group:'part', atlas:'goods', v:1, cols:'hangerVelvet', tiles:{ velvet:1 }, build:()=>hanger('velvet') },
    'hanger-plastic':{ name:'Plastic hanger', group:'part', atlas:'goods', v:1, cols:'hangerPlastic', tiles:{ plastic:1 }, build:()=>hanger('plastic') },
    'hanger-bar':{ name:'Bar hanger', group:'part', atlas:'goods', v:1, cols:'hangerWood', tiles:{ wood:1 }, build:()=>hanger('bar') },
    'hanger-clip':{ name:'Clip hanger', group:'part', atlas:'goods', v:1, cols:'hangerPlastic', tiles:{ plastic:1 }, build:()=>hanger('clip') },
  };
  // shapes are made once and kept (a pair's right shoe is its left mirrored)
  const GEO={};
  function geom(kind, v, side){
    const key=kind+'#'+v+(side ? ':'+side : ''); if(GEO[key]) return GEO[key];
    if(side==='R'){ GEO[key]=mirrorX(geom(kind, v, 'L')); return GEO[key]; }
    const k=K[kind], gb=k.build(sub('wardrobe-props-shape', kind+'#'+v)), g=gb.geo(k.atlas);
    if(k.uvRot){ const U=g.attributes.uv, c=Math.cos(k.uvRot), s=Math.sin(k.uvRot); for(let i=0;i<U.count;i++){ const u=U.getX(i), w=U.getY(i); U.setXY(i, u*c-w*s, u*s+w*c); } }
    g.userData.kind=kind; if(gb.sh) g.userData.sh=gb.sh; if(gb.th) g.userData.th=gb.th; GEO[key]=g; return g;
  }

  /* ---------------- instancing: one draw per kind and shape in a wardrobe ---------------- */
  function Batch(){ this.by=new Map(); this.n=0; this.kinds={}; }
  const _m=new THREE.Matrix4(), _q=new THREE.Quaternion(), _e=new THREE.Euler(), _s=new THREE.Vector3(), _p=new THREE.Vector3();
  // put one thing: where (metres), its turn (x, y, z), its scale, its colours and pattern, how deep in the wardrobe (shade)
  Batch.prototype.add=function(kind, v, side, pos, rot, scl, c1, c2, tile, shade){
    const key=kind+'#'+v+(side ? ':'+side : ''); let L=this.by.get(key); if(!L){ L={ kind, v, side, m:[], c1:[], c2:[], t:[] }; this.by.set(key, L); }
    _e.set(rot[0], rot[1], rot[2], 'YXZ'); _q.setFromEuler(_e); _s.set(scl[0], scl[1], scl[2]); _p.set(pos[0], pos[1], pos[2]);
    L.m.push(new THREE.Matrix4().compose(_p, _q, _s));
    const k=shade==null ? 1 : shade, a=new THREE.Color(c1).convertSRGBToLinear().multiplyScalar(k), b=new THREE.Color(c2||c1).convertSRGBToLinear().multiplyScalar(k);
    L.c1.push(a); L.c2.push(b); L.t.push(tile||0); this.n++; this.kinds[kind]=(this.kinds[kind]||0)+1;
  };
  Batch.prototype.build=function(holder, shadows){
    const box=new THREE.Box3(), v=new THREE.Vector3();
    for(const L of this.by.values()){
      const base=geom(L.kind, L.v, L.side), n=L.m.length, g=new THREE.BufferGeometry();
      for(const a in base.attributes) g.setAttribute(a, base.attributes[a]); g.setIndex(base.index);
      const c2=new Float32Array(n*3), t=new Float32Array(n); for(let i=0;i<n;i++){ c2[3*i]=L.c2[i].r; c2[3*i+1]=L.c2[i].g; c2[3*i+2]=L.c2[i].b; t[i]=L.t[i]; }
      g.setAttribute('aCol2', new THREE.InstancedBufferAttribute(c2, 3)); g.setAttribute('aTile', new THREE.InstancedBufferAttribute(t, 1));
      const mesh=new THREE.InstancedMesh(g, mat(base.userData.atlas), n);
      box.makeEmpty(); const bs=base.boundingSphere;
      for(let i=0;i<n;i++){ mesh.setMatrixAt(i, L.m[i]); mesh.setColorAt(i, L.c1[i]); v.copy(bs.center).applyMatrix4(L.m[i]); const rr=bs.radius*L.m[i].getMaxScaleOnAxis(); box.expandByPoint(v.clone().addScalar(rr)); box.expandByPoint(v.clone().addScalar(-rr)); }
      mesh.instanceMatrix.needsUpdate=true; if(mesh.instanceColor) mesh.instanceColor.needsUpdate=true;
      g.boundingBox=box.clone(); g.boundingSphere=box.getBoundingSphere(new THREE.Sphere());
      mesh.castShadow=shadows!==false; mesh.receiveShadow=true; mesh.raycast=function(){}; mesh.name='wardrobeProps:'+L.kind; mesh.userData.wardrobeProps=true; mesh.userData.styling=true;
      holder.add(mesh);
    }
  };

  /* ---------------- the filler ---------------- */
  const DENSITY={ sparse:0.18, light:0.38, lived:0.65, full:0.92 };
  const tileOf=(k, r)=>{ const w=K[k].tiles, name=r.weighted(w); return (K[k].atlas==='fabric' ? F : G)[name]||0; };
  function colours(ctx, k, r, famOver){
    const kd=K[k], clothes=kd.atlas==='fabric' && kd.group!=='shoe', fam=ctx.kid && clothes && kd.cols!=='denim' ? 'kid' : (famOver||kd.cols);
    const c1=pickCol(r, fam, ctx.pal, clothes); return [c1.hex, secondCol(r, kd.c2, c1, ctx.pal)];
  }
  // what hangs where: a long drop holds long things; his and hers
  const HANG={
    short:{ him:{ shirt:5, 'shirt-half':1.6, trousers:1.8, jacket:0.9, nehru:0.5, kurta:0.5, ties:0.35 },
            her:{ top:3, kurti:2.5, shirt:1, dress:1.4, trousers:0.8, jacket:0.5, 'shirt-half':0.6 },
            kid:{ shirt:2, top:2, dress:1.5, 'shirt-half':1.5, trousers:1, kurti:0.8 } },
    long:{ him:{ kurta:2.5, 'trousers-long':2, jacket:1.2, shirt:1.5, nehru:0.6 },
           her:{ saree:3, kurta:1.2, 'kurta-dupatta':1.8, anarkali:1.3, 'dress-long':1.1, dress:0.6, 'trousers-long':0.5, kurti:0.8, top:0.4 },
           kid:{ dress:2, kurta:1, shirt:1, top:1 } },
  };
  const SHELF={
    him:{ 'f-shirt':3, 'f-tee':2.5, 'f-jeans':2, 'f-trousers':1, 'f-sweater':1, 'f-towel':1, mixed:1, bags:0.3, 'f-linen':0.5 },
    her:{ 'f-saree':3, 'f-tee':1.5, 'f-jeans':1.2, 'f-towel':1, bags:1.6, mixed:1.4, 'f-linen':0.8, 'f-sweater':0.6, 'f-shirt':0.5 },
    kid:{ 'f-tee':3, mixed:2, 'f-towel':1, boxes:1.5 },
  };
  const SHOE_MIX={ him:{ oxford:2, loafer:1.5, sneaker:2, kolhapuri:1, slipper:1, sandal:0.8 }, her:{ heels:2, sandal:1.5, jutti:1.2, kolhapuri:1, sneaker:1.2, slipper:0.8, loafer:0.4 }, kid:{ sneaker:3, sandal:1.5, slipper:1 } };
  const BAG_MIX={ tote:2, sling:2, clutch:1.2, potli:0.8 };

  // whose a bay is: 'both' alternates bay by bay (one side his, one hers, as couples share), a long drop hers
  function whoOf(ctx, z, long){ if(ctx.who!=='both') return ctx.who; if(long && ctx.r0<0.85) return 'her'; return ((z.bay||0)+ctx.flip)%2 ? 'her' : 'him'; }
  // shade: things at the back and close under a shelf get less light
  const shadeAt=(zf, zb, zz)=>0.84+0.16*smooth(zb, zf, zz);

  function fillRail(ctx, z, zi){
    const r=sub(ctx.seed, 'rail'+zi), D=ctx.D, x0=z.x0*FT, x1=z.x1*FT, yR=z.y*FT, zR=z.z*FT, drop=z.drop*FT, zb=(z.zb==null ? z.z-0.9 : z.zb)*FT, zf=(z.zf==null ? z.z+0.9 : z.zf)*FT;
    const len=x1-x0, long=drop>1.12, who=whoOf(ctx, z, long), kidS=ctx.kid ? 0.66 : 1, mix=Object.assign({}, HANG[long ? 'long' : 'short'][who]);
    const room=Math.max(0.12, Math.min(zR-zb, zf-zR)-0.012);
    const occ=clamp(0.18+0.78*D+r.jit(0.05), 0.12, 0.99), want=occ*(len-0.04);
    const items=[]; let used=0, ties=0, guard=0;
    while(used<want && guard++<200){
      const k=r.weighted(mix); if(!k) break;
      if(k==='ties'){ if(ties++>0 || D<0.3){ mix.ties=0; continue; } items.push({ kind:'ties', thick:0.03 }); used+=0.03; continue; }
      const kd=K[k], v=r.int(0, kd.v-1), g=geom(k, v), bb=g.boundingBox, L0=-bb.min.y, hw=Math.max(bb.max.z, -bb.min.z);
      let sy=kidS*r.range(0.96, 1.05); if(L0*sy>drop-0.03) sy=(drop-0.03)/L0;
      if(sy<0.72*kidS){ mix[k]*=0.3; continue; }
      const sz=Math.min(kidS, room/hw), th=kd.thick*kidS*r.range(0.85, 1.15)*(D>0.85 ? 0.85 : 1);
      items.push({ kind:k, v, sy, sz, thick:th }); used+=th;
    }
    if(!items.length) return;
    // people keep like with like, darker to lighter; a lived-in rail is a little out of order
    const order=Object.keys(HANG[long ? 'long' : 'short'][who]); items.forEach(it=>{ it.cols=it.kind==='ties' ? null : colours(ctx, it.kind, r); it.key=order.indexOf(it.kind)*10+(it.cols ? lumOf(it.cols[0]) : 0.5)*5; });
    items.sort((a, b)=>a.key-b.key); const swaps=Math.round(items.length*(0.08+0.25*(1-ctx.tidy))); for(let s=0;s<swaps;s++){ const i=r.int(0, items.length-1), j=clamp(i+r.int(-3, 3), 0, items.length-1); const t=items[i]; items[i]=items[j]; items[j]=t; }
    // spare hangers in a sparse rail
    if(D<0.45) for(let s=0, n=r.int(1, 2);s<n;s++) items.splice(r.int(0, items.length), 0, { kind:'empty', thick:0.012 });
    // spread: the space left as gaps, more at one end (hangers get pushed to a side)
    const total=items.reduce((s, it)=>s+it.thick, 0), free=Math.max(0, len-0.04-total), lean=r.range(-1, 1), gw=items.map((_, i)=>Math.max(0.05, r.range(0.4, 1.6)*(1+0.8*lean*(i/items.length-0.5))));
    const gs=gw.reduce((s, x)=>s+x, 0)+gw[0], squash=total>len-0.04 ? (len-0.04)/total : 1;
    let x=x0+0.02+free*(gw[0]/gs)*0.5, hangerKind=ctx.hanger, hc=ctx.hangerCol;
    let hemMin=yR;
    items.forEach((it, i)=>{
      const th=it.thick*squash; x+=th/2; const yaw=r.jit((1-D)*0.14+0.03), roll=r.jit(0.015), xx=Math.min(x1-0.015, x), sh=shadeAt(zf, zb, zR);
      const hk=it.kind==='empty' ? hangerKind : K[it.kind] && K[it.kind].hanger ? 'hanger-'+K[it.kind].hanger : it.kind==='ties' ? 'hanger-bar' : (r.chance(0.12) ? r.pick(['hanger-wood','hanger-velvet','hanger-plastic']) : hangerKind);
      const hcol=hk===hangerKind ? hc : colours(ctx, hk, r);
      const gsh=it.kind!=='empty' && it.kind!=='ties' && geom(it.kind, it.v).userData.sh, hz=Math.min(kidS, room/0.215, gsh ? Math.max(0.55, (gsh*it.sz-0.03)/0.21) : 9);
      ctx.batch.add(hk, 0, null, [xx, yR, zR], [0, yaw, roll], [kidS, kidS, hz], hcol[0], hcol[0], tileOf(hk, r), sh);
      if(it.kind==='ties'){ const n=r.int(3, 4); for(let t=0;t<n;t++){ const c=colours(ctx, 'tie', r); ctx.batch.add('tie', r.int(0, 1), null, [xx+(t%2 ? 0.005 : -0.003), yR, zR-0.13+0.26*(t+0.5)/n], [0, yaw+r.jit(0.04), roll], [1, 1, 1], c[0], c[1], tileOf('tie', r), sh); } hemMin=Math.min(hemMin, yR-0.6); }
      else if(it.kind!=='empty'){ const c=it.cols, gbb=geom(it.kind, it.v).boundingBox, hz=Math.max(gbb.max.z, -gbb.min.z)*it.sz, gl=Math.max(0.3, -gbb.min.y*it.sy);
        // a garment a little askew on its hanger where the bay has the depth for it, its hem leaning on its neighbour
        const askew=room-hz>0.01 ? r.jit(Math.min(0.03, (room-hz)/gl)) : 0;
        ctx.batch.add(it.kind, it.v, null, [xx, yR, zR], [askew, yaw, roll+r.jit(0.01)], [kidS*squash*r.range(0.9, 1.1), it.sy, it.sz], c[0], c[1], tileOf(it.kind, r), sh);
        hemMin=Math.min(hemMin, yR+geom(it.kind, it.v).boundingBox.min.y*it.sy); }
      x+=th/2+free*(gw[i+1]||gw[0])/gs;
    });
    // under long clothes, on the bay's floor: shoes in pairs at the front (and a box at the back when full)
    const zb0=z.zb==null ? z.z-0.9 : z.zb, zf0=z.zf==null ? z.z+0.9 : z.zf;
    if(z.floor!=null){ const fy=z.floor*FT, clear=hemMin-fy; if(clear>0.1) fillShoes(ctx, { x0:z.x0, x1:z.x1, y:z.floor, h:clear/FT, z0:zb0, z1:zf0 }, 'u'+zi, who, 0.85); }
    else if(z.under!=null){ const clear=hemMin-z.under*FT-0.03; if(clear>0.16) fillShelf(ctx, { x0:z.x0, x1:z.x1, y:z.under, h:clear/FT, z0:zb0, z1:zf0, bay:z.bay, use:'boxes' }, 'u'+zi); }
  }

  function fillShoes(ctx, z, key, who, k){
    const r=sub(ctx.seed, 'shoes'+key), D=ctx.D*(k||1), x0=z.x0*FT, x1=z.x1*FT, y=z.y*FT, H=z.h*FT, zb=z.z0*FT, zf=z.z1*FT, kidS=ctx.kid ? 0.68 : 1;
    who=who||whoOf(ctx, z, false); const mix=Object.assign({}, SHOE_MIX[who==='kid' ? 'kid' : who]);
    let x=x0+0.02+r.range(0, 0.04)*(1-D); const occ=clamp(0.25+0.75*D, 0.2, 1), stop=x0+(x1-x0)*occ;
    while(x<stop){
      const kd=r.weighted(mix); if(!kd) break; const g=geom(kd, 0, 'L'), bb=g.boundingBox, w=(bb.max.x-bb.min.x)*kidS, hgt=(bb.max.y-bb.min.y)*kidS, L=(bb.max.z-bb.min.z)*kidS;
      if(hgt>H-0.01){ mix[kd]=0; if(!Object.values(mix).some(v=>v>0)) break; continue; }
      const pw=2*w+0.012; if(x+pw>x1-0.01) break;
      const c=colours(ctx, kd, r), tl=tileOf(kd, r), heelOut=r.chance(0.18), base=heelOut ? Math.PI : 0, zc=zf-0.015-L/2-r.range(0, 0.03);
      const sh=shadeAt(zf, zb, zc);
      if(L>zf-zb-0.01) break;
      for(const side of ['L', 'R']){ const xx=x+(side==='L' ? w/2 : pw-w/2), yaw=base+r.jit(0.06)+(side==='L' ? 0.03 : -0.03);
        ctx.batch.add(kd, 0, heelOut ? (side==='L' ? 'R' : 'L') : side, [xx, y, zc], [0, yaw, 0], [kidS, kidS, kidS], c[0], c[1], tl, sh); }
      x+=pw+lerp(0.08, 0.012, D)*r.range(0.6, 1.5);
    }
  }

  // a stack of folded things: from a few to the shelf's height, as hands leave them: the lower ones pressed flatter, front
  // edges nearly in line (now and then one pushed back or turned round), each a little askew, a tall one leaning
  function stack(ctx, r, kind, x, y, H, zf, zb, fam, sameish){
    const v0=r.int(0, K[kind].v-1), g=geom(kind, v0), bb=g.boundingBox, h=g.userData.th || (bb.max.y-bb.min.y), d=bb.max.z-bb.min.z, kidS=ctx.kid && kind!=='f-towel' ? 0.75 : 1;
    const fill=clamp(0.3+0.6*ctx.D+r.jit(0.12), 0.15, 0.95), n=Math.max(1, Math.min(14, Math.floor((Math.min(H, 0.5)-0.015-(bb.max.y-bb.min.y-h))*fill/(h*0.93*kidS))));
    const base=colours(ctx, kind, r, fam), lean=r.jit(0.0018), sh=shadeAt(zf, zb, zf-d/2), tidy=1.2-0.7*(ctx.tidy==null ? 0.6 : ctx.tidy);
    let yy=y, dx=0;
    for(let i=0;i<n;i++){ const v=r.int(0, K[kind].v-1), c=sameish && r.chance(0.6) ? base : colours(ctx, kind, r, fam);
      const load=n>1 ? (n-1-i)/(n-1) : 0, sy=r.range(0.95, 1.05)*(1-0.13*load*Math.min(1, n/5)), sz=kidS*r.range(0.96, 1.03);
      const back=r.chance(0.13*tidy) ? r.range(0.012, 0.03) : r.range(0, 0.009*tidy), yaw=r.jit(0.045*tidy)+(r.chance(0.08*tidy) ? r.jit(0.12) : 0)+(r.chance(0.07) ? Math.PI : 0);
      dx+=lean+r.jit(0.005*tidy);
      ctx.batch.add(kind, v, null, [x+dx, yy, zf-0.006-d*sz/2-back], [r.jit(0.012*tidy), yaw, r.jit(0.014*tidy)], [kidS*r.range(0.95, 1.05), sy, sz], c[0], c[1], tileOf(kind, r), sh);
      yy+=h*sy*0.95; }
    return (bb.max.x-bb.min.x)*kidS;
  }
  const FOLD_OF={ 'f-shirt':['f-shirt','f-shirt','f-tee'], 'f-tee':['f-tee'], 'f-jeans':['f-jeans','f-jeans','f-trousers'], 'f-trousers':['f-trousers','f-jeans'], 'f-towel':['f-towel'], 'f-saree':['f-saree'], 'f-linen':['f-linen','f-towel'], 'f-sweater':['f-sweater','f-tee'] };

  function fillShelf(ctx, z, zi){
    const r=sub(ctx.seed, 'shelf'+zi), D=ctx.D, x0=z.x0*FT, x1=z.x1*FT, y=z.y*FT, H=z.h*FT, zb=z.z0*FT, zf=z.z1*FT, W=x1-x0, Dp=zf-zb;
    const who=whoOf(ctx, z, false);
    let use=z.use;
    if(!use){ if(y>1.62 || z.top) use='top'; else if(y<0.32) use=H<0.5 ? (r.chance(0.7) ? 'shoes' : 'boxes') : 'floor'; else if(y>1.15 && y<1.62 && H>0.24 && r.chance(who==='him' ? 0.08 : who==='kid' ? 0 : 0.3)) use='bags'; else use=ctx.theme(who, r); }
    if(use==='shoes'){ fillShoes(ctx, z, 's'+zi, who); return; }
    // a tall space on the floor (under short clothes, a bay's bottom): shoes in pairs at the front, a suitcase, boxes or a
    // basket behind them
    if(use==='floor'){ if(Dp>0.5) fillShelf(ctx, Object.assign({}, z, { use:'top', back:true }), zi+'b'); fillShoes(ctx, Object.assign({}, z, { z0:Math.max(z.z0, z.z1-0.3/FT), h:Math.min(z.h, 0.3/FT) }), 's'+zi, who, 0.9); return; }
    const back=!!z.back, room=back ? Dp-0.29 : Dp, zAt=d=>back ? zb+0.015+d/2+r.range(0, 0.02) : zf-0.015-d/2-r.range(0, 0.02);
    const occ=clamp(0.22+0.74*D+r.jit(0.06), 0.15, 0.98), stop=x0+W*occ;
    let x=x0+0.015+(r.chance(0.5) ? r.range(0, 0.05)*(1-D) : 0);
    const gap=()=>lerp(0.07, 0.012, D)*r.range(0.5, 1.6);
    const place=(kind, v, w, d, extraY, yaw, colsOver)=>{ const c=colsOver||colours(ctx, kind, r); const zz=zAt(d); ctx.batch.add(kind, v, null, [x+w/2, y+(extraY||0), zz], [0, yaw==null ? r.jit(0.06) : yaw, 0], [1, 1, 1], c[0], c[1], tileOf(kind, r), shadeAt(zf, zb, zz)); };
    const fits=(kind, v)=>{ const bb=geom(kind, v||0).boundingBox; return { w:bb.max.x-bb.min.x, h:bb.max.y-bb.min.y, d:bb.max.z-bb.min.z }; };
    // behind the shoes on a bay's floor: shoe boxes, stacked as many high as the wardrobe is full
    if(back){
      const s=fits('shoebox', 0); if(s.d>room-0.01) return;
      while(x<stop && x+s.w<=x1-0.01){ const n=clamp(Math.round(1+D*2.4+r.jit(0.7)), 1, Math.max(1, Math.floor((H-0.04)/(s.h+0.003)))), c=colours(ctx, 'shoebox', r);
        for(let j=0;j<n;j++){ const zz=zAt(s.d); ctx.batch.add('shoebox', 0, null, [x+s.w/2+r.jit(0.012), y+j*(s.h+0.002), zz], [0, r.jit(0.05), 0], [1, 1, 1], c[0], c[1], tileOf('shoebox', r), shadeAt(zf, zb, zz)*0.95); }
        x+=s.w+gap(); }
      return;
    }
    if(use==='top' || use==='boxes'){
      let first=true;
      while(x<stop){
        const deck={ suitcase:use==='top' ? 1.4 : 0, 'suitcase-m':use==='top' ? 0.8 : 0, box:2, shoebox:use==='boxes' ? 1.5 : 0.6, basket:1.2, 'f-linen':use==='top' ? 1.4 : 0.4, hat:first ? 0 : 0.35, 'hat-felt':first ? 0 : 0.15 };
        const k=r.weighted(deck), v=r.int(0, K[k].v-1), s=fits(k, v);
        if(s.h>H-0.01 || s.d>room-0.01){ if(k==='f-linen' && !back){ if(s.d>Dp-0.01) break; } else { x+=0.01; if(x>stop) break; continue; } }
        if(x+s.w>x1-0.01) break;
        if(k==='f-linen'){ stack(ctx, r, 'f-linen', x+s.w/2, y, H, zf, zb, null, true); }
        else { place(k, v, s.w, s.d, 0, k.startsWith('suitcase') ? r.jit(0.03) : null);
          // a second box on a box, when there is room
          if(k==='box' && H>s.h*2+0.02 && r.chance(0.3+0.4*D)){ const v2=r.int(0, K.box.v-1), s2=fits('box', v2); if(s2.w<=s.w+0.02 && s2.d<=room-0.01) { const c=colours(ctx, 'box', r); ctx.batch.add('box', v2, null, [x+s.w/2+r.jit(0.01), y+s.h, zAt(s2.d)], [0, r.jit(0.08), 0], [1, 1, 1], c[0], c[1], tileOf('box', r), 0.92); } }
          else if((k==='box' || k==='shoebox') && H>s.h+0.13 && r.chance(0.25)){ const hk=r.chance(0.7) ? 'hat' : 'hat-felt', c=colours(ctx, hk, r); ctx.batch.add(hk, 0, null, [x+s.w/2, y+s.h, back ? zb+0.21 : zf-0.02-0.19], [r.jit(0.05), r()*TAU, r.jit(0.05)], [0.9, 0.9, 0.9], c[0], c[1], tileOf(hk, r), 0.95); }
          if(k==='basket' && r.chance(0.6)) for(let t=0, n=r.int(2, 4);t<n;t++){ const kk=r.pick(['roll-tee','roll-socks','roll-tee']), c=colours(ctx, kk, r); ctx.batch.add(kk, 0, null, [x+s.w*(0.25+0.5*(t+0.5)/n), y+s.h-0.035, zAt(s.d)+r.jit(0.03)], [r.jit(0.4), Math.PI/2+r.jit(0.4), r.jit(0.3)], [1, 1, 1], c[0], c[1], tileOf(kk, r), 0.9); } }
        x+=s.w+gap(); first=false;
      }
      return;
    }
    if(use==='bags'){
      while(x<stop){ const k=r.weighted(BAG_MIX), s=fits(k, 0); if(s.h>H-0.01){ x+=0.02; continue; } if(x+s.w>x1-0.01) break; place(k, 0, s.w, s.d, 0, r.jit(0.12)); x+=s.w+gap()*1.3; }
      return;
    }
    // folded stacks (a 'mixed' shelf: stacks with a bag, a basket or a belt or two)
    const kinds=use==='mixed' ? null : (FOLD_OF[use]||['f-tee']);
    while(x<stop){
      if(use==='mixed' && r.chance(0.3)){ const k=r.weighted({ basket:1.2, tote:0.8, sling:0.6, box:0.6, belt:0.6, potli:who==='her' ? 0.5 : 0 }), v=r.int(0, K[k].v-1), s=fits(k, v);
        if(s.h<H-0.01 && s.d<Dp-0.01 && x+s.w<x1-0.01){ if(k==='belt'){ for(let b=0, n=r.int(1, 3);b<n;b++){ const c=colours(ctx, 'belt', r); ctx.batch.add('belt', 0, null, [x+0.05+b*0.1, y, zf-0.07], [0, r()*TAU, 0], [1, 1, 1], c[0], c[1], tileOf('belt', r), 0.95); } x+=0.1*Math.min(3, 2)+gap(); }
          else { place(k, v, s.w, s.d); x+=s.w+gap(); } continue; } }
      const kind=kinds ? r.pick(kinds) : r.pick(['f-tee','f-shirt','f-jeans','f-towel','f-sweater'].concat(who==='her' ? ['f-saree'] : [])), s=fits(kind, 0);
      if(s.d>Dp-0.005 || x+s.w>x1-0.005 || s.h>H-0.01) break;
      const w=stack(ctx, r, kind, x+s.w/2, y, H, zf, zb, null, kind==='f-towel' || kind==='f-jeans');
      x+=w+gap();
    }
  }

  function fillDrawer(ctx, z, zi){
    const r=sub(ctx.seed, 'drawer'+zi), x0=z.x0*FT, x1=z.x1*FT, y=z.y*FT, H=z.h*FT, zb=z.z0*FT, zf=z.z1*FT, W=x1-x0, Dp=zf-zb, D=ctx.D;
    const plan=r.weighted({ rolled:2, socks:1, flat:1, belts:0.6 });
    if(plan==='flat'){ let x=x0+0.02; while(x<x1-0.27){ const k=r.pick(['f-tee','f-tee','f-sweater']), s=geom(k, 0).boundingBox; if(s.max.z-s.min.z>Dp-0.01 || s.max.y-s.min.y>H) break; stack(ctx, r, k, x+(s.max.x-s.min.x)/2, y, H, zf, zb); x+=(s.max.x-s.min.x)+0.02; } return; }
    const k=plan==='socks' ? 'roll-socks' : 'roll-tee', bb=geom(k, 0).boundingBox, len=bb.max.x-bb.min.x, dia=bb.max.z-bb.min.z;
    const rows=Math.max(1, Math.floor((Dp-0.02)/len)), cols=Math.floor((W-0.02)/(dia*1.02)), occ=clamp(0.3+0.7*D, 0.2, 1);
    for(let i=0;i<cols;i++) for(let j=0;j<rows;j++){ if(r()>occ) continue; const c=colours(ctx, k, r);
      ctx.batch.add(k, 0, null, [x0+0.01+dia*1.02*(i+0.5), y, zf-0.01-len*(j+0.5)], [0, Math.PI/2+r.jit(0.05), 0], [1, 1, 1], c[0], c[1], tileOf(k, r), 0.9); }
    if(plan==='belts') for(let b=0, n=r.int(2, 4);b<n;b++){ const c=colours(ctx, 'belt', r); ctx.batch.add('belt', 0, null, [x0+0.05+b*0.1, y, zf-0.06], [0, r()*TAU, 0], [1, 1, 1], c[0], c[1], tileOf('belt', r), 0.9); }
  }

  /* ---------------- what the model lacks, drawn: shelves, rails, dividers, drawer fronts ---------------- */
  let _board=null, _chrome=null;
  function drawParts(holder, zones, opts){
    const bm=opts.board || _board || (_board=new THREE.MeshStandardMaterial({ color:new THREE.Color('#ece7dd').convertSRGBToLinear(), roughness:0.55, metalness:0 }));
    const cm=_chrome || (_chrome=new THREE.MeshStandardMaterial({ color:0xc9ccd1, roughness:0.22, metalness:1 }));
    if(!bm.userData.lin) bm.userData.lin=true; bm.userData.look=bm.userData.look||'own'; cm.userData.lin=true; cm.userData.look='own';
    const add=(geo, m, x, y, z)=>{ const o=new THREE.Mesh(geo, m); o.position.set(x, y, z); o.castShadow=o.receiveShadow=true; o.raycast=function(){}; o.userData.wardrobeProps=true; holder.add(o); return o; };
    zones.forEach(z=>{ if(!z.draw) return;
      const x0=z.x0*FT, x1=z.x1*FT, w=x1-x0;
      if(z.kind==='shelf' && z.board!=='none'){ const z0=z.z0*FT, z1=z.z1*FT; add(new THREE.BoxGeometry(w, 0.018, z1-z0), bm, (x0+x1)/2, z.y*FT-0.009, (z0+z1)/2); }
      else if(z.kind==='rail'){ const g=new THREE.CylinderGeometry(0.011, 0.011, w, 14); g.rotateZ(Math.PI/2); g.scale(1, 0.7, 1.3); add(g, cm, (x0+x1)/2, z.y*FT, z.z*FT);
        for(const x of [x0+0.004, x1-0.004]) add(new THREE.BoxGeometry(0.008, 0.04, 0.03), cm, x, z.y*FT, z.z*FT); }
      else if(z.kind==='drawer'){ const z0=z.z0*FT, z1=z.z1*FT, h=z.h*FT, fy=z.y*FT+h/2+0.006;
        // its front, a 6 mm gap to the next, and a short pull along its top
        add(new THREE.BoxGeometry(w+0.018, h+0.034, 0.018), bm, (x0+x1)/2, fy, z1+0.012);
        const pl=new THREE.CylinderGeometry(0.005, 0.005, Math.min(0.16, w*0.4), 10); pl.rotateZ(Math.PI/2); add(pl, cm, (x0+x1)/2, fy+h/2-0.012, z1+0.034);
        for(const e of [-1, 1]){ const st=new THREE.CylinderGeometry(0.003, 0.003, 0.016, 8); st.rotateX(Math.PI/2); add(st, cm, (x0+x1)/2+e*(Math.min(0.16, w*0.4)/2-0.01), fy+h/2-0.012, z1+0.026); }
        add(new THREE.BoxGeometry(w, 0.012, z1-z0), bm, (x0+x1)/2, z.y*FT-0.006, (z0+z1)/2); }
      else if(z.kind==='divider'){ const z0=z.z0*FT, z1=z.z1*FT; add(new THREE.BoxGeometry(0.018, (z.y1-z.y)*FT, z1-z0), bm, (x0+x1)/2, (z.y+z.y1)/2*FT, (z0+z1)/2); }
    });
  }

  function seedOf(group){
    const n=group && group.userData && group.userData.node; let s='';
    try{ if(n){ s=(n.id && n.id()) || n._id || ''; s+='|'+((n.getAttr && n.getAttr('modType'))||''); } }catch(e){}
    return s || (group && group.uuid) || 'wardrobe';
  }
  function clear(group){
    if(!group) return; const old=group.children.filter(c=>c.userData && c.userData.wardrobeProps && c.name==='wardrobeProps');
    old.forEach(h=>{ group.remove(h); h.traverse(o=>{ if(o.isInstancedMesh){ o.geometry.dispose(); if(o.dispose) o.dispose(); } else if(o.isMesh && o.geometry) o.geometry.dispose(); }); });
  }
  function fill(group, zones, opts){
    opts=opts||{}; if(!group || !Array.isArray(zones)) return null;
    const t0=(typeof performance!=='undefined' ? performance.now() : Date.now());
    clear(group);
    const D=typeof opts.density==='string' ? (DENSITY[opts.density]==null ? 0.6 : DENSITY[opts.density]) : clamp(opts.density==null ? 0.6 : +opts.density, 0, 1);
    const seed=opts.seed==null ? seedOf(group) : opts.seed, base=RNG(String(seed)+'|base'), who=opts.who||'both';
    const pal=opts.palette==null ? 'neutral' : opts.palette;
    const holder=new THREE.Group(); holder.name='wardrobeProps'; holder.userData.wardrobeProps=true; holder.userData.styling=true; holder.scale.setScalar(1/FT);
    const hanger=base.weighted({ 'hanger-wood':2, 'hanger-velvet':1.6, 'hanger-plastic':1 });
    const ctx={ D, seed, pal, who, kid:who==='kid', batch:new Batch(), r0:base(), flip:base()<0.5 ? 0 : 1, tidy:opts.tidy==null ? clamp(base.range(0.45, 0.95)-0.2*D, 0, 1) : opts.tidy, hanger };
    ctx.hangerCol=colours(ctx, hanger, base);
    // each shelf its theme, drawn from a deck so a wardrobe's shelves differ: shirts on one, sarees on another
    const decks={}; ctx.theme=(w, r)=>{ const key=w==='kid' ? 'kid' : w; let dk=decks[key]; if(!dk || !dk.length){ const W=SHELF[key]; dk=decks[key]=[]; Object.keys(W).forEach(k=>{ for(let i=0;i<Math.round(W[k]*2);i++) dk.push(k); }); RNG(seed+'|deck|'+key).shuffle(dk); } return dk.pop(); };
    zones.forEach((z, i)=>{ try{
      if(z.kind==='rail') fillRail(ctx, z, i);
      else if(z.kind==='shelf' && z.use!=='none') fillShelf(ctx, z, i);
      else if(z.kind==='shoe') fillShoes(ctx, z, 'r'+i);
      else if(z.kind==='drawer') fillDrawer(ctx, z, i);
    }catch(e){ console.warn('[wardrobe props] zone', i, e); } });
    if(zones.some(z=>z.draw)) drawParts(holder, zones, opts);
    ctx.batch.build(holder, opts.shadows);
    group.add(holder);
    const ms=(typeof performance!=='undefined' ? performance.now() : Date.now())-t0;
    return { group:holder, instances:ctx.batch.n, meshes:holder.children.length, kinds:ctx.batch.kinds, ms:Math.round(ms) };
  }

  /* ---------------- a placed wardrobe's zones ----------------
     Read from its model where it has its internals (a glass-fronted wardrobe keeps them: js/hl_catalogue.js): its sides,
     floor and top, the backs of its doors, its shelves and rail, bay by bay. Where it has none, its bays as SpaceCraft
     plans them (HL_INTERNALS_OF: hanging, long hanging, shelves, drawers), sized by the catalogue's internals (a hanging
     bay's top shelf 380 mm under its top and its lower shelf 900 mm up; drawers 180 mm; five shelves), drawn. */
  const IP={ topGap:380, lower:900, drawer:180, drawers:3, shelfGap:350, shelves:5 };
  function catParams(){ try{ (((window.HL_INTERNALS||{}).list)||[]).forEach(it=>{ const p=it.params||{}; if(it.role==='hanging'){ if(p.top_gap_mm) IP.topGap=p.top_gap_mm; if(p.lower_mm) IP.lower=p.lower_mm; }
      if(it.role==='drawers'){ if(p.front_h_mm) IP.drawer=p.front_h_mm; if(p.drawers) IP.drawers=p.drawers; if(p.shelf_gap_mm) IP.shelfGap=p.shelf_gap_mm; } if(it.role==='shelves' && p.shelves) IP.shelves=p.shelves; }); }catch(e){} }
  function zonesOf(group, opts){
    opts=opts||{}; if(!group) return { zones:[], bays:[], from:'none' };
    group.updateMatrixWorld(true);
    const mm=1/304.8, inv=new THREE.Matrix4().copy(group.matrixWorld).invert(), M=new THREE.Matrix4(), parts=[];
    group.traverse(o=>{ if(!o.isMesh || !o.geometry || !o.visible) return; for(let p=o;p && p!==group;p=p.parent) if(p.userData && p.userData.wardrobeProps) return;
      if(o.userData.skirting || o.userData.fillerSide || o.name==='reveals') return;
      if(!o.geometry.boundingBox) o.geometry.computeBoundingBox(); M.multiplyMatrices(inv, o.matrixWorld); const b=o.geometry.boundingBox.clone().applyMatrix4(M); if(!isFinite(b.min.x)) return;
      const m=Array.isArray(o.material) ? o.material[0] : o.material;
      parts.push({ b, s:b.getSize(new THREE.Vector3()), metal:!!m && ((m.metalness||0)>0.5 || /metal/i.test(m.name||'')), glass:!!m && (!!m.transparent || /glass|mirror/i.test(m.name||'')) }); });
    if(!parts.length) return { zones:[], bays:[], from:'none' };
    const B=new THREE.Box3(); parts.forEach(p=>B.union(p.b));
    const W=B.max.x-B.min.x, H=B.max.y-B.min.y, Dd=B.max.z-B.min.z, thin=40*mm, solid=parts.filter(p=>!p.metal && !p.glass);
    const sides=solid.filter(p=>p.s.x<=thin && p.s.y>=0.55*H && p.s.z>=0.45*Dd);
    const ends=sides.filter(p=>p.b.min.x<B.min.x+60*mm || p.b.max.x>B.max.x-60*mm);
    const x0=Math.max(B.min.x+16*mm, ...ends.filter(p=>p.b.min.x<B.min.x+W/2).map(p=>p.b.max.x)), x1=Math.min(B.max.x-16*mm, ...ends.filter(p=>p.b.min.x>=B.min.x+W/2).map(p=>p.b.min.x));
    const fronts=parts.filter(p=>p.s.z<=thin && p.s.x>=100*mm && p.s.y>=0.3*H && p.b.min.z>B.min.z+0.5*Dd);
    const backs=solid.filter(p=>p.s.z<=thin && p.b.max.z<B.min.z+0.25*Dd && p.s.y>=0.4*H);
    const zb=backs.length ? Math.max(...backs.map(p=>p.b.max.z))+2*mm : B.min.z+6*mm;
    const sliding=opts.sliding!=null ? opts.sliding : (()=>{ try{ const MOD=typeof MODULES!=='undefined' ? MODULES : window.MODULES, d=MOD && group.userData.node && MOD[group.userData.node.getAttr('modType')]; return /Sliding/i.test(((d||{}).hl||{}).role||''); }catch(e){ return false; } })();
    let zf=fronts.length ? Math.min(...fronts.map(p=>p.b.min.z)) : (ends.length ? Math.max(...ends.map(p=>p.b.max.z)) : B.max.z-20*mm);
    zf-=(sliding ? 30 : 22)*mm;
    const wide=solid.filter(p=>p.s.y<=thin && p.s.x>=0.7*(x1-x0) && p.s.z>=0.4*Dd);
    const lowB=wide.filter(p=>p.b.max.y<B.min.y+0.3*H), topB=wide.filter(p=>p.b.min.y>B.min.y+0.8*H);
    const yb=lowB.length ? Math.max(...lowB.map(p=>p.b.max.y)) : B.min.y+118*mm, yt=topB.length ? Math.min(...topB.map(p=>p.b.min.y)) : B.max.y-18*mm;
    const inside=p=>p.b.min.x>=x0-6*mm && p.b.max.x<=x1+6*mm && p.b.min.y>yb+4*mm && p.b.max.y<yt-4*mm;
    const shelves=solid.filter(p=>p.s.y<=thin && p.s.x>=150*mm && p.s.z>=0.3*Dd && inside(p) && !wide.includes(p) || (wide.includes(p) && !lowB.includes(p) && !topB.includes(p)));
    const rails=parts.filter(p=>p.metal && p.s.x>=120*mm && p.s.y<=45*mm && p.s.z<=45*mm && inside(p));
    const divs=sides.filter(p=>!ends.includes(p) && p.b.min.x>x0+20*mm && p.b.max.x<x1-20*mm);
    // the bays: split at dividers; else by the columns its shelves and rails make
    let cols=[];
    if(divs.length){ const xs=[x0, ...divs.sort((a, b)=>a.b.min.x-b.b.min.x).flatMap(p=>[p.b.min.x, p.b.max.x]), x1]; for(let i=0;i<xs.length;i+=2) if(xs[i+1]-xs[i]>150*mm) cols.push([xs[i], xs[i+1]]); }
    else { const iv=shelves.filter(p=>!wide.includes(p)).concat(rails).map(p=>[p.b.min.x, p.b.max.x]).sort((a, b)=>a[0]-b[0]);
      iv.forEach(v=>{ const c=cols.find(c=>Math.min(c[1], v[1])-Math.max(c[0], v[0])>=0.6*Math.min(c[1]-c[0], v[1]-v[0])); if(c){ c[0]=Math.min(c[0], v[0]); c[1]=Math.max(c[1], v[1]); } else cols.push(v.slice()); });
      cols.sort((a, b)=>a[0]-b[0]); }
    // what SpaceCraft plans for each bay (its roles and widths), for a bay the model leaves empty
    let plan=null; try{ const n=group.userData.node; if(n && window.HL_INTERNALS_OF) plan=HL_INTERNALS_OF(n); }catch(e){}
    if(opts.bays) plan=opts.bays;
    const zones=[], bays=[]; catParams();
    const zone=o=>{ zones.push(o); return o; };
    const fromModel=(c, bi)=>{ const [a, b]=c, sh=shelves.filter(p=>Math.min(p.b.max.x, b)-Math.max(p.b.min.x, a)>=0.6*Math.min(p.b.max.x-p.b.min.x, b-a)).sort((p, q)=>p.b.min.y-q.b.min.y);
      const rl=rails.filter(p=>Math.min(p.b.max.x, b)-Math.max(p.b.min.x, a)>=0.5*(p.b.max.x-p.b.min.x));
      const lv=[{ top:yb, bot:yb }].concat(sh.map(p=>({ top:p.b.max.y, bot:p.b.min.y }))).concat([{ top:yt, bot:yt }]);
      const ax=a+3*mm, bx=b-3*mm;
      for(let i=0;i<lv.length-1;i++){ const y0=lv[i].top, y1=lv[i+1].bot; if(y1-y0<60*mm) continue;
        const rail=rl.find(p=>p.b.min.y>=y0 && p.b.max.y<=y1);
        if(rail){ const ry=(rail.b.min.y+rail.b.max.y)/2, rz=(rail.b.min.z+rail.b.max.z)/2; zone({ kind:'rail', x0:ax, x1:bx, y:ry, z:rz, drop:ry-y0-(rail.b.max.y-rail.b.min.y)/2, zb, zf, floor:i===0 ? y0 : null, under:y0, bay:bi });
          // the shelf above a rail holds what a top shelf holds
          continue; }
        zone({ kind:'shelf', x0:ax, x1:bx, y:y0, h:y1-y0, z0:zb, z1:zf, bay:bi, top:y0>B.min.y+0.75*H }); }
      bays.push({ x0:a, x1:b, from:'model', role:rl.length ? 'hanging' : 'shelves' }); };
    const fromPlan=(a, b, role, bi)=>{
      const ax=a+3*mm, bx=b-3*mm, Hi=yt-yb, d=v=>v*mm, rz=(zb+zf)/2;
      const shelf=(y, h, extra)=>zone(Object.assign({ kind:'shelf', x0:ax, x1:bx, y, h, z0:zb, z1:zf, bay:bi, draw:true, board:'shelf' }, extra||{}));
      if(role==='hanging' || role==='longHang'){
        const ts=yt-d(IP.topGap), ry=ts-d(18)-d(55);
        shelf(ts, yt-ts, { top:true });
        if(role==='longHang'){ zone({ kind:'rail', x0:ax, x1:bx, y:ry, z:rz, drop:ry-yb-d(12), zb, zf, floor:yb, bay:bi, draw:true, board:'rail' }); }
        else { const lo=yb+d(Math.min(IP.lower, Hi/mm*0.45)); zone({ kind:'rail', x0:ax, x1:bx, y:ry, z:rz, drop:ry-lo-d(12), zb, zf, under:lo, bay:bi, draw:true, board:'rail' });
          const mid=yb+(lo-yb)/2; shelf(lo, ry-d(12)-lo-0.0, { board:'shelf', h:Math.max(0, ry-lo-d(40)) }); zones[zones.length-1].use='none';
          zone({ kind:'shelf', x0:ax, x1:bx, y:yb, h:mid-yb-d(18), z0:zb, z1:zf, bay:bi });
          shelf(mid, lo-mid-d(18)); }
      } else if(role==='drawers'){
        const n=IP.drawers, dh=d(IP.drawer); for(let i=0;i<n;i++) zone({ kind:'drawer', x0:ax+d(12), x1:bx-d(12), y:yb+i*dh+d(14), h:dh-d(40), z0:zb+d(10), z1:zf-d(6), bay:bi, draw:true, board:'drawer' });
        let y=yb+n*dh+d(20); const gap=d(IP.shelfGap); while(y+gap<yt-d(60)){ const ny=y+gap; shelf(y, ny-y-d(18), { top:y>B.min.y+0.75*H }); y=ny; } shelf(y, yt-y, { top:true });
      } else {
        const n=IP.shelves+1, step=Hi/n; for(let i=0;i<n;i++){ const y=yb+i*step; if(i===0) zone({ kind:'shelf', x0:ax, x1:bx, y, h:step-d(18), z0:zb, z1:zf, bay:bi, top:false }); else shelf(y, step-d(18), { top:i===n-1 }); }
      }
      bays.push({ x0:a, x1:b, from:'plan', role });
    };
    let from='model';
    // a column the model draws empty (internals left out behind solid fronts, js/hl_catalogue.js) is laid as SpaceCraft
    // plans that bay, its role from HL_INTERNALS_OF in order
    const roleAt=i=>(plan && plan.length ? plan[i%plan.length].role : (i%2 ? 'shelves' : 'hanging'));
    const own=c=>shelves.some(p=>Math.min(p.b.max.x, c[1])-Math.max(p.b.min.x, c[0])>=0.6*Math.min(p.b.max.x-p.b.min.x, c[1]-c[0])) || rails.some(p=>Math.min(p.b.max.x, c[1])-Math.max(p.b.min.x, c[0])>=0.5*(p.b.max.x-p.b.min.x));
    if(cols.length && !cols.some(own)) from='plan';
    if(cols.length){ cols.forEach((c, i)=>{ if(own(c)) fromModel(c, i); else { fromPlan(c[0], c[1], roleAt(i), i); if(from==='model') from='mixed'; } });
      // what the model leaves empty between its columns (a bay with no internals in the model)
      const gaps=[]; let at=x0; cols.forEach(c=>{ if(c[0]-at>250*mm) gaps.push([at, c[0]]); at=Math.max(at, c[1]); }); if(x1-at>250*mm) gaps.push([at, x1]);
      gaps.forEach((g, i)=>{ fromPlan(g[0], g[1], i%2 ? 'shelves' : 'hanging', cols.length+i); from='mixed'; });
    } else {
      from='plan'; const list=(plan && plan.length) ? plan : (()=>{ const n=Math.max(1, Math.round((x1-x0)/mm/900)); return Array.from({ length:n }, (_, i)=>({ role:i%2 ? 'shelves' : 'hanging', w:((x1-x0)/mm-18*(n-1))/n })); })();
      const tot=list.reduce((s, b)=>s+(b.w||1), 0), span=(x1-x0)-(list.length-1)*18*mm; let x=x0;
      list.forEach((b, i)=>{ const w=span*(b.w||1)/tot; fromPlan(x, x+w, b.role, i); if(i<list.length-1) zone({ kind:'divider', x0:x+w, x1:x+w+18*mm, y:yb, y1:yt, z0:zb, z1:zf+10*mm, draw:true, board:'divider' }); x+=w+18*mm; });
    }
    return { zones:zones.filter(z=>z.use!=='none' || z.draw), bays, box:{ x0, x1, y0:yb, y1:yt, z0:zb, z1:zf }, from };
  }
  function isGlass(group){
    if(!group) return false; let glass=0, fronts=0;
    try{ const n=group.userData.node; if(n && n.getAttr && n.getAttr('glass')) return true; }catch(e){}
    group.traverse(o=>{ if(!o.isMesh || !o.material) return; for(let p=o;p && p!==group;p=p.parent) if(p.userData && p.userData.wardrobeProps) return; const m=Array.isArray(o.material) ? o.material[0] : o.material;
      if((m.transparent && m.opacity<0.85) || /glass/i.test(m.name||'') || (m.userData && m.userData.glass)) glass++; });
    return glass>0;
  }
  function fillWardrobe(group, opts){ const z=zonesOf(group, opts); const r=fill(group, z.zones, opts); if(r) r.from=z.from; return r; }
  // the wardrobes in a scene: each module group view3d placed (its userData.node a plan module) that SpaceCraft calls a
  // wardrobe (HL_IS_WARDROBE: a Wardrobe unit, not a loft or filler); o.glass: only those with glass fronts
  function wardrobes(root, o){
    o=o||{}; const out=[], MOD=typeof MODULES!=='undefined' ? MODULES : (window.MODULES || {}); if(!root) return out;
    root.traverse(g=>{ const n=g.userData && g.userData.node; if(!n || typeof n.getAttr!=='function' || g.userData.wardrobeProps) return;
      let def=null; try{ def=MOD[n.getAttr('modType')]; }catch(e){} if(!def) return;
      const h=def.hl || {}, is=window.HL_IS_WARDROBE ? HL_IS_WARDROBE(def) : (h.group==='Wardrobe' && !/Filler$|Loft$/.test(h.role || ''));
      if(is && (!o.glass || isGlass(g))) out.push(g); });
    return out;
  }

  // one thing alone, at its own size in metres scaled to feet (the preview's library)
  function make(kind, opts){
    opts=opts||{}; if(!K[kind]) return null; const r=RNG(opts.seed==null ? kind : opts.seed), ctx={ pal:opts.palette||'neutral', kid:false };
    const holder=new THREE.Group(); holder.scale.setScalar(1/FT); holder.userData.wardrobeProps=true; const b=new Batch(), kd=K[kind];
    const c=opts.colors || colours(ctx, kind, r), t=opts.tile==null ? tileOf(kind, r) : opts.tile, v=opts.variant||0;
    if(kd.pair){ const g=geom(kind, 0, 'L'), w=g.boundingBox.max.x-g.boundingBox.min.x; b.add(kind, 0, 'L', [-w/2-0.006, 0, 0], [0, 0.04, 0], [1, 1, 1], c[0], c[1], t, 1); b.add(kind, 0, 'R', [w/2+0.006, 0, 0], [0, -0.04, 0], [1, 1, 1], c[0], c[1], t, 1); }
    else if(kd.group==='hang'){ const hk=kd.hanger ? 'hanger-'+kd.hanger : 'hanger-wood', hc=colours(ctx, hk, r); const gsh=geom(kind, v).userData.sh; b.add(hk, 0, null, [0, 0, 0], [0, 0, 0], [1, 1, gsh ? Math.min(1, (gsh-0.03)/0.21) : 1], hc[0], hc[0], tileOf(hk, r), 1); b.add(kind, v, null, [0, 0, 0], [0, 0, 0], [1, 1, 1], c[0], c[1], t, 1); }
    else b.add(kind, v, null, [0, 0, 0], [0, 0, 0], [1, 1, 1], c[0], c[1], t, 1);
    b.build(holder, true); return holder;
  }

  // a wardrobe opened in 3D (js/open3d.js, Open: click a front) is kept with these things, not open3d's own plain boxes
  // (PD, 13 Dec 2026: "we've done a bunch of work on making the clothes ... feel more real. I don't see those changes
  // coming through"): the zones are read with the open fronts hidden, so a door swung out is not taken for the inside
  const openFill=ctx=>{
    if(!ctx || ctx.kind!=='wardrobe' || !ctx.unit) return false;
    const hid=[]; ctx.unit.traverse(o=>{ if(!o.isMesh || !o.visible) return; for(let p=o;p && p!==ctx.unit;p=p.parent) if(p.userData && (p.userData.openPivot || p.userData.openInside || p.userData.front)){ o.visible=false; hid.push(o); return; } });
    let r=null; try{ let plan=null; try{ plan=ctx.node && window.HL_INTERNALS_OF ? HL_INTERNALS_OF(ctx.node) : null; }catch(e){}
      r=fillWardrobe(ctx.unit, { bays:plan, density:'lived' }); }
    finally{ hid.forEach(o=>{ o.visible=true; }); }
    return !!(r && r.instances);
  };
  (function hook(n){ if(window.SCOpen && SCOpen.fill) SCOpen.fill(openFill); else if(n<40) setTimeout(()=>hook(n+1), 250); })(0);

  window.SCWardrobeProps={
    fill, zonesOf, fillWardrobe, wardrobes, clear, isGlass, make,
    kinds:()=>Object.keys(K).filter(k=>K[k].group!=='part').map(k=>({ id:k, name:K[k].name, group:K[k].group })),
    palettes:()=>Object.keys(PALETTES), paletteFor:id=>LOOK_PALETTE[id]||'mixed',
    densities:()=>Object.assign({}, DENSITY),
    stats:()=>({ shapes:Object.keys(GEO).length, vertices:Object.values(GEO).reduce((s, g)=>s+g.attributes.position.count, 0), sheets:Object.keys(MATS).filter(k=>!/:tex$/.test(k)) }),
    _test:{ RNG, geom, K },
  };
})();
