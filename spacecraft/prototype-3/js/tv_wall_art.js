/* The TV wall builder's finer drawings (PD, 13 Dec 2026: "TVs with that look switched on, where the screen should feel like
   you're seeing the Google home screen or the Netflix home screen ... decent-quality props that represent a soundbar or some
   of the things that people typically have in the living room"). Front elevations in mm, y up, drawn into the builder's SVG
   (js/tv_wall.js). The two screens are generic: a smart TV's home screen and a streaming app's, in their layout and feel,
   with no maker's or service's name, logo or artwork. Placement is the rulebook's (js/tv_wall_rules.js, placeProps). */
(function(){
  const r1=n=>Math.round(n*10)/10;

  // ---------- shared gradients, one set per drawing (ids carry the drawing's id)
  function defs(id){
    const lin=(n, stops, v)=>`<linearGradient id="${id}${n}" x1="0" y1="0" x2="${v ? 0 : 1}" y2="${v ? 1 : 0}">${stops.map(([o, c, a])=>`<stop offset="${o}" stop-color="${c}"${a!=null ? ` stop-opacity="${a}"` : ''}/>`).join('')}</linearGradient>`;
    const rad=(n, stops, cx=0.5, cy=0.5, rr=0.5)=>`<radialGradient id="${id}${n}" cx="${cx}" cy="${cy}" r="${rr}">${stops.map(([o, c, a])=>`<stop offset="${o}" stop-color="${c}"${a!=null ? ` stop-opacity="${a}"` : ''}/>`).join('')}</radialGradient>`;
    return `<defs>
      ${lin('gph', [[0, '#5a5e66'], [0.12, '#3d4046'], [1, '#26282c']], true)}
      ${lin('wood', [[0, '#6e4428'], [0.35, '#9c6b44'], [0.65, '#8a5a36'], [1, '#5f3a22']])}
      ${lin('terra', [[0, '#8e4a2c'], [0.4, '#c97a52'], [0.7, '#b5653f'], [1, '#7c3f24']])}
      ${lin('sage', [[0, '#5f7257'], [0.4, '#9aae8f'], [0.7, '#83977a'], [1, '#55684e']])}
      ${lin('cream', [[0, '#b9a684'], [0.4, '#eadcc0'], [0.7, '#dbcaa8'], [1, '#a8946f']])}
      ${lin('brass', [[0, '#7d5c22'], [0.45, '#e2c272'], [0.6, '#c9a352'], [1, '#6e4f1c']])}
      ${lin('leaf', [[0, '#2f5a2c'], [0.5, '#5f8f4c'], [1, '#3d6b35']])}
      ${lin('leaf2', [[0, '#264a26'], [0.5, '#4c7a3e'], [1, '#2c5528']])}
      ${lin('shade', [[0, '#d8c39a'], [0.45, '#f6ead0'], [1, '#d3bc90']])}
      ${lin('candle', [[0, '#d9c8a6'], [0.45, '#f3e8d2'], [1, '#cdb994']])}
      ${rad('glow', [[0, '#ffd98a', 0.65], [1, '#ffd98a', 0]])}
      ${rad('flame', [[0, '#fff4c4'], [0.5, '#ffc34d'], [1, '#ff8a1e', 0]])}
      ${rad('cone', [[0, '#6a6d73'], [0.55, '#3b3d42'], [1, '#1d1e21']], 0.4, 0.35, 0.6)}
      ${rad('orb', [[0, '#f0d79a'], [0.6, '#b8893e'], [1, '#6e4f1c']], 0.35, 0.3, 0.7)}
      <pattern id="${id}mesh" width="9" height="9" patternUnits="userSpaceOnUse"><circle cx="4.5" cy="4.5" r="1.8" fill="#1a1b1e"/></pattern>
    </defs>`;
  }

  // ---------- screens: a 1600 x 900 picture laid into the TV, clipped to it
  // a landscape for a hero picture: sky, sun, three ranges of hills (palette per screen), no real artwork
  const scene=(x, y, w, h, p)=>`<g>
    <rect x="${x}" y="${y}" width="${w}" height="${h}" fill="url(#S${p.k}sky)"/>
    <circle cx="${x+w*0.68}" cy="${y+h*0.42}" r="${h*0.13}" fill="${p.sun}" opacity=".95"/>
    <path d="M${x} ${y+h*0.62}C${x+w*0.18} ${y+h*0.48} ${x+w*0.32} ${y+h*0.58} ${x+w*0.5} ${y+h*0.5}S${x+w*0.82} ${y+h*0.56} ${x+w} ${y+h*0.47}V${y+h}H${x}Z" fill="${p.hill[0]}"/>
    <path d="M${x} ${y+h*0.74}C${x+w*0.22} ${y+h*0.62} ${x+w*0.4} ${y+h*0.74} ${x+w*0.62} ${y+h*0.66}S${x+w*0.9} ${y+h*0.72} ${x+w} ${y+h*0.64}V${y+h}H${x}Z" fill="${p.hill[1]}"/>
    <path d="M${x} ${y+h*0.86}C${x+w*0.25} ${y+h*0.78} ${x+w*0.5} ${y+h*0.9} ${x+w*0.75} ${y+h*0.82}S${x+w*0.95} ${y+h*0.86} ${x+w} ${y+h*0.84}V${y+h}H${x}Z" fill="${p.hill[2]}"/></g>`;
  const CARD=[['#e0795a', '#7a2f3d'], ['#4fa3c7', '#1d3a6b'], ['#8fc07a', '#2f5d3a'], ['#f0c05a', '#a2552a'], ['#b38be0', '#3d2a6b'], ['#5ac7b0', '#1e5a5a'], ['#e05a8f', '#5a1e3d'], ['#c7a05a', '#4a3a1e']];
  // a card: a gradient picture with a simple shape on it, the way a poster or thumbnail reads from across a room
  const card=(x, y, w, h, i, rx)=>{ const [a, b]=CARD[i%CARD.length], g=`c${i}`;
    return `<linearGradient id="SC${g}" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${a}"/><stop offset="1" stop-color="${b}"/></linearGradient>
      <rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${rx}" fill="url(#SC${g})"/>
      ${i%3===0 ? `<circle cx="${x+w*0.7}" cy="${y+h*0.38}" r="${Math.min(w, h)*0.2}" fill="#fff" opacity=".28"/>` : i%3===1 ? `<path d="M${x} ${y+h*0.78}L${x+w*0.4} ${y+h*0.45}L${x+w*0.65} ${y+h*0.65}L${x+w} ${y+h*0.4}V${y+h-rx}Q${x+w} ${y+h} ${x+w-rx} ${y+h}H${x+rx}Q${x} ${y+h} ${x} ${y+h-rx}Z" fill="#000" opacity=".22"/>` : `<rect x="${x+w*0.12}" y="${y+h*0.62}" width="${w*0.5}" height="${h*0.08}" rx="${h*0.04}" fill="#fff" opacity=".55"/>`}`; };
  const bar=(x, y, w, h, op, c='#fff')=>`<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${h/2}" fill="${c}" opacity="${op}"/>`;
  const txt=(x, y, t, size, op=0.9, weight=600)=>`<text x="${x}" y="${y}" font-family="Lato, Arial, sans-serif" font-size="${size}" font-weight="${weight}" fill="#fff" opacity="${op}">${t}</text>`;

  // a smart TV's home screen: tabs and a profile along the top, a big featured picture, a row of apps, a row of picks
  function homeScreen(){
    const P={ k:'h', sun:'#ffe3a8', hill:['#5d6fa8', '#3e4d85', '#283462'] };
    const apps=[['#e8eaed', '#1f1f1f'], ['#c62f2f', '#fff'], ['#1e88e5', '#fff'], ['#2e7d32', '#fff'], ['#6a1b9a', '#fff'], ['#f9a825', '#1f1f1f'], ['#00838f', '#fff']];
    const glyph=(x, y, s, i, c)=>[`<path d="M${x-s*0.3} ${y-s*0.4}L${x+s*0.45} ${y}L${x-s*0.3} ${y+s*0.4}Z" fill="${c}"/>`, `<circle cx="${x}" cy="${y}" r="${s*0.38}" fill="none" stroke="${c}" stroke-width="${s*0.14}"/>`,
      `<rect x="${x-s*0.4}" y="${y-s*0.3}" width="${s*0.8}" height="${s*0.6}" rx="${s*0.12}" fill="${c}"/>`, `<path d="M${x-s*0.4} ${y+s*0.35}V${y-s*0.1}M${x} ${y+s*0.35}V${y-s*0.4}M${x+s*0.4} ${y+s*0.35}V${y}" stroke="${c}" stroke-width="${s*0.16}" stroke-linecap="round"/>`][i%4];
    return `<defs><linearGradient id="Shsky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#2a3b6e"/><stop offset=".55" stop-color="#c77b8e"/><stop offset="1" stop-color="#f2b27a"/></linearGradient>
      <linearGradient id="Shfade" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#101622" stop-opacity=".92"/><stop offset=".55" stop-color="#101622" stop-opacity=".15"/><stop offset="1" stop-color="#101622" stop-opacity="0"/></linearGradient>
      <linearGradient id="Shdown" x1="0" y1="0" x2="0" y2="1"><stop offset=".45" stop-color="#101622" stop-opacity="0"/><stop offset="1" stop-color="#101622"/></linearGradient></defs>
      <rect width="1600" height="900" fill="#101622"/>
      ${scene(0, 0, 1600, 570, P)}<rect width="1600" height="570" fill="url(#Shfade)"/><rect width="1600" height="590" fill="url(#Shdown)"/>
      ${bar(70, 42, 130, 34, 0.95)}${['For you', 'Movies', 'Shows', 'Apps', 'Library'].map((t, i)=>i===0 ? `<rect x="238" y="36" width="140" height="46" rx="23" fill="#fff" opacity=".92"/><text x="308" y="67" text-anchor="middle" font-family="Lato, Arial, sans-serif" font-size="24" font-weight="700" fill="#101622">${t}</text>` : txt(250+i*150, 67, t, 24, 0.82)).join('')}
      <circle cx="1490" cy="59" r="24" fill="#f0a35a"/>${txt(1340, 68, '7:42', 26, 0.85)}
      ${txt(70, 250, 'Featured', 26, 0.7, 400)}${bar(70, 275, 520, 56, 0.95)}${bar(70, 350, 380, 22, 0.55)}${bar(70, 386, 300, 22, 0.45)}
      <rect x="70" y="430" width="190" height="56" rx="28" fill="#fff" opacity=".95"/>${bar(105, 450, 120, 16, 0.75, '#101622')}<rect x="276" y="430" width="200" height="56" rx="28" fill="#fff" opacity=".2"/>
      ${txt(70, 598, 'Your apps', 24, 0.85)}
      ${apps.map(([bg, fg], i)=>{ const x=70+i*215; return `<rect x="${x}" y="615" width="195" height="110" rx="14" fill="${bg}"/>${glyph(x+97, 670, 52, i, fg)}${i===0 ? `<rect x="${x-6}" y="609" width="207" height="122" rx="18" fill="none" stroke="#fff" stroke-width="5"/>` : ''}`; }).join('')}
      ${txt(70, 768, 'Top picks for you', 24, 0.85)}
      ${[0, 1, 2, 3, 4].map(i=>card(70+i*305, 785, 285, 160, i+2, 12)).join('')}`;
  }
  // a streaming app's home: a dark page, a full-bleed hero with a big title and two buttons, a rail of icons, rows of posters
  function streamScreen(){
    const P={ k:'s', sun:'#ffcf8a', hill:['#3b3550', '#2a2540', '#191629'] };
    return `<defs><linearGradient id="Sssky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#1b2a44"/><stop offset=".6" stop-color="#b0504a"/><stop offset="1" stop-color="#e3925a"/></linearGradient>
      <linearGradient id="Ssfade" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#0c0c0f" stop-opacity=".95"/><stop offset=".5" stop-color="#0c0c0f" stop-opacity=".3"/><stop offset="1" stop-color="#0c0c0f" stop-opacity="0"/></linearGradient>
      <linearGradient id="Ssdown" x1="0" y1="0" x2="0" y2="1"><stop offset=".55" stop-color="#0c0c0f" stop-opacity="0"/><stop offset="1" stop-color="#0c0c0f"/></linearGradient></defs>
      <rect width="1600" height="900" fill="#0c0c0f"/>
      ${scene(0, 0, 1600, 640, P)}<rect width="1600" height="640" fill="url(#Ssfade)"/><rect width="1600" height="660" fill="url(#Ssdown)"/>
      <rect x="0" y="0" width="90" height="900" fill="#0c0c0f" opacity=".7"/>${[150, 230, 310, 390, 470].map((y, i)=>`<circle cx="45" cy="${y}" r="${i===1 ? 15 : 12}" fill="#fff" opacity="${i===1 ? 0.95 : 0.45}"/>`).join('')}
      ${bar(150, 150, 120, 14, 0.6)}${bar(150, 185, 600, 92, 0.96)}${bar(150, 292, 430, 92, 0.96)}
      ${txt(150, 430, '2024', 24, 0.7, 400)}<rect x="225" y="405" width="62" height="32" rx="4" fill="none" stroke="#fff" stroke-opacity=".6" stroke-width="2"/>${txt(233, 429, 'U/A', 20, 0.75)}${txt(310, 430, '2 seasons', 24, 0.7, 400)}
      ${bar(150, 455, 560, 18, 0.5)}${bar(150, 485, 470, 18, 0.4)}
      <rect x="150" y="525" width="200" height="60" rx="8" fill="#fff"/><path d="M190 540L214 555L190 570Z" fill="#0c0c0f"/>${bar(228, 548, 90, 16, 0.85, '#0c0c0f')}
      <rect x="368" y="525" width="230" height="60" rx="8" fill="#6d6d73" opacity=".8"/>${bar(400, 548, 160, 16, 0.85)}
      ${txt(150, 690, 'Continue watching', 26, 0.92, 700)}
      ${[0, 1, 2, 3, 4, 5].map(i=>{ const x=150+i*248; return card(x, 712, 232, 130, i, 6)+`<rect x="${x}" y="836" width="232" height="6" fill="#55555a"/><rect x="${x}" y="836" width="${232*[0.7, 0.3, 0.85, 0.15, 0.5, 0.6][i]}" height="6" fill="#e5e5e5"/>`; }).join('')}
      ${[0, 1, 2, 3, 4, 5].map(i=>card(150+i*248, 868, 232, 130, i+4, 6)).join('')}`;
  }
  // the screen inside a TV box (mm, y up): a thin bezel, the picture, a sheen
  function screen(kind, b, Y){
    const bz=10, x=b.x0+bz, y=Y(b.y1)+bz, w=b.x1-b.x0-2*bz, h=b.y1-b.y0-2*bz;
    const pic=kind==='stream' ? streamScreen() : homeScreen();
    return `<svg x="${r1(x)}" y="${r1(y)}" width="${r1(w)}" height="${r1(h)}" viewBox="0 0 1600 900" preserveAspectRatio="none">${pic}
      <path d="M0 0H1600L1600 120L0 520Z" fill="#fff" opacity=".045"/></svg>`;
  }
  // the light a switched-on screen throws on the wall behind it
  const screenGlow=(kind, b, Y, id)=>{ const cx=(b.x0+b.x1)/2, cy=Y((b.y0+b.y1)/2), w=b.x1-b.x0, h=b.y1-b.y0, c=kind==='stream' ? '#f0a070' : '#a8bdf0';
    return `<radialGradient id="${id}tvg"><stop offset=".55" stop-color="${c}" stop-opacity=".22"/><stop offset="1" stop-color="${c}" stop-opacity="0"/></radialGradient>
      <ellipse cx="${cx}" cy="${cy}" rx="${w*0.68}" ry="${h*0.78}" fill="url(#${id}tvg)"/>`; };

  // ---------- props, each in its box (mm, y up); Y turns a height into the SVG's y
  const PROPS={
    soundbar:(b, Y, id)=>{ const w=b.x1-b.x0, h=b.y1-b.y0, x=b.x0, y=Y(b.y1);
      return `${b.wall ? '' : `<rect x="${x+w*0.08}" y="${y+h-4}" width="30" height="6" fill="#1d1e21"/><rect x="${x+w*0.92-30}" y="${y+h-4}" width="30" height="6" fill="#1d1e21"/>`}
        <rect x="${x}" y="${y}" width="${w}" height="${h-2}" rx="${h*0.4}" fill="url(#${id}gph)"/><rect x="${x+14}" y="${y+12}" width="${w-28}" height="${h-30}" rx="${(h-30)/2}" fill="url(#${id}mesh)" opacity=".85"/>
        <rect x="${x+20}" y="${y+3}" width="${w-40}" height="3" rx="1.5" fill="#8a8e96" opacity=".7"/><circle cx="${x+w-40}" cy="${y+h/2}" r="4" fill="#7fd3ff"/>`; },
    settop:(b, Y, id)=>{ const w=b.x1-b.x0, h=b.y1-b.y0, x=b.x0, y=Y(b.y1);
      return `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="6" fill="url(#${id}gph)"/><rect x="${x+6}" y="${y+2}" width="${w-12}" height="3" fill="#7a7e86" opacity=".6"/><circle cx="${x+w-22}" cy="${y+h*0.55}" r="3.5" fill="#62e07a"/>`; },
    speakers:(b, Y, id)=>{ const w=b.x1-b.x0, h=b.y1-b.y0, x=b.x0, y=Y(b.y1), cx=x+w/2;
      const woof=(cy, r)=>`<circle cx="${cx}" cy="${cy}" r="${r}" fill="#141416"/><circle cx="${cx}" cy="${cy}" r="${r*0.86}" fill="url(#${id}cone)"/><circle cx="${cx}" cy="${cy}" r="${r*0.28}" fill="#2a2b2f"/><circle cx="${cx-r*0.07}" cy="${cy-r*0.07}" r="${r*0.12}" fill="#5c5f66" opacity=".7"/>`;
      return `<rect x="${x+12}" y="${y+h-20}" width="${w-24}" height="20" rx="4" fill="#2a1c12"/><rect x="${x}" y="${y}" width="${w}" height="${h-18}" rx="14" fill="url(#${id}wood)"/>
        <rect x="${x+16}" y="${y+16}" width="${w-32}" height="${h-50}" rx="12" fill="#232327"/>
        <circle cx="${cx}" cy="${y+90}" r="34" fill="url(#${id}brass)"/><circle cx="${cx}" cy="${y+90}" r="22" fill="url(#${id}cone)"/>
        ${woof(y+250, 92)}${woof(y+470, 92)}<rect x="${cx-40}" y="${y+h-150}" width="80" height="18" rx="9" fill="#111"/>`; },
    plant:(b, Y, id)=>{ const w=b.x1-b.x0, x=b.x0, y0=Y(b.y0), pt=150, cx=x+w/2, top=y0-pt;
      const leaves=[[-62, 150, 46], [-35, 190, 52], [-10, 215, 54], [12, 205, 52], [36, 185, 50], [60, 150, 44], [-80, 115, 38], [80, 118, 38], [-22, 160, 44], [24, 150, 42]];
      return leaves.map(([a, l, wd], i)=>`<g transform="translate(${cx} ${top+6}) rotate(${a})"><path d="M0 0C${wd*0.9} ${-l*0.3} ${wd*0.7} ${-l*0.8} 0 ${-l}C${-wd*0.7} ${-l*0.8} ${-wd*0.9} ${-l*0.3} 0 0Z" fill="url(#${id}${i%2 ? 'leaf' : 'leaf2'})"/><path d="M0 0L0 ${-l*0.92}" stroke="#a8c98f" stroke-width="2.5" opacity=".55"/></g>`).join('')
        + `<path d="M${cx-w*0.33} ${top}L${cx+w*0.33} ${top}L${cx+w*0.25} ${y0}L${cx-w*0.25} ${y0}Z" fill="url(#${id}sage)"/><rect x="${cx-w*0.36}" y="${top-8}" width="${w*0.72}" height="18" rx="6" fill="url(#${id}sage)"/><rect x="${cx-w*0.36}" y="${top-8}" width="${w*0.72}" height="5" rx="2.5" fill="#c9d6c0" opacity=".5"/>`; },
    floorplant:(b, Y, id)=>{ const w=b.x1-b.x0, h=b.y1-b.y0, x=b.x0, y0=Y(b.y0), cx=x+w/2, ph=430, top=y0-ph, trunkTop=Y(b.y1)+120;
      const L=[]; for(let i=0;i<16;i++){ const t=i/15, yy=top-80-t*(top-80-trunkTop), sd=i%2 ? 1 : -1, sz=170-t*45;
        L.push(`<g transform="translate(${cx+sd*(18+t*10)} ${yy}) rotate(${sd*(55-t*30)})"><path d="M0 0C${sz*0.55} ${-sz*0.15} ${sz*0.6} ${-sz*0.85} 0 ${-sz*1.15}C${-sz*0.6} ${-sz*0.85} ${-sz*0.55} ${-sz*0.15} 0 0Z" fill="url(#${id}${i%3 ? 'leaf' : 'leaf2'})"/><path d="M0 0L0 ${-sz}" stroke="#a8c98f" stroke-width="3" opacity=".5"/></g>`); }
      return `<path d="M${cx} ${top}C${cx-12} ${top-300} ${cx+14} ${top-600} ${cx} ${trunkTop}" stroke="#6b4a2c" stroke-width="16" fill="none"/>${L.join('')}
        <path d="M${cx-w*0.42} ${top}L${cx+w*0.42} ${top}L${cx+w*0.34} ${y0}L${cx-w*0.34} ${y0}Z" fill="url(#${id}terra)"/><rect x="${cx-w*0.45}" y="${top-10}" width="${w*0.9}" height="26" rx="8" fill="url(#${id}terra)"/><rect x="${cx-w*0.45}" y="${top-10}" width="${w*0.9}" height="6" rx="3" fill="#e9a57f" opacity=".5"/>`; },
    vases:(b, Y, id)=>{ const x=b.x0, y0=Y(b.y0), a=x+80, c=x+215;
      const stems=[[-40, 360], [-14, 400], [12, 380], [36, 340], [-28, 300]].map(([dx, l])=>`<path d="M${a} ${y0-260}Q${a+dx*0.4} ${y0-260-l*0.5} ${a+dx} ${y0-260-l*0.55}" stroke="#b49a6a" stroke-width="3" fill="none"/><ellipse cx="${a+dx}" cy="${y0-260-l*0.55-22}" rx="18" ry="40" transform="rotate(${dx*0.6} ${a+dx} ${y0-260-l*0.55-22})" fill="#ead9b4" opacity=".92"/>`).join('');
      return stems+`<path d="M${a-22} ${y0-260}C${a-22} ${y0-210} ${a-70} ${y0-170} ${a-70} ${y0-90}C${a-70} ${y0-30} ${a-50} ${y0} ${a} ${y0}C${a+50} ${y0} ${a+70} ${y0-30} ${a+70} ${y0-90}C${a+70} ${y0-170} ${a+22} ${y0-210} ${a+22} ${y0-260}Z" fill="url(#${id}cream)"/>
        <ellipse cx="${c}" cy="${y0-75}" rx="62" ry="75" fill="url(#${id}terra)"/><rect x="${c-26}" y="${y0-168}" width="52" height="30" rx="6" fill="url(#${id}terra)"/><ellipse cx="${c-20}" cy="${y0-105}" rx="14" ry="28" fill="#fff" opacity=".12"/>`; },
    books:(b, Y, id)=>{ const x=b.x0, y0=Y(b.y0), w=b.x1-b.x0;
      const bk=[[0, 52, '#5b6e8c', 0], [10, 46, '#b5874f', 8], [-6, 40, '#7a3e3a', 14]]; let y=y0, o='';
      bk.forEach(([dx, h, c, inset])=>{ y-=h; o+=`<rect x="${x+inset+dx}" y="${y}" width="${w-60-inset}" height="${h}" rx="4" fill="${c}"/><rect x="${x+inset+dx+w-60-inset-16}" y="${y+5}" width="12" height="${h-10}" fill="#efe6d2"/><rect x="${x+inset+dx+20}" y="${y+h*0.42}" width="${(w-60)*0.4}" height="5" fill="#fff" opacity=".35"/>`; });
      return o+`<circle cx="${x+w*0.45}" cy="${y-38}" r="38" fill="url(#${id}orb)"/>`; },
    frame:(b, Y, id)=>{ const x=b.x0, y=Y(b.y1), w=b.x1-b.x0, h=b.y1-b.y0;
      return `<path d="M${x+w*0.6} ${y+h}L${x+w*0.78} ${y+h*0.55}" stroke="#4a3220" stroke-width="10"/><rect x="${x}" y="${y}" width="${w}" height="${h}" rx="4" fill="url(#${id}wood)"/><rect x="${x+16}" y="${y+16}" width="${w-32}" height="${h-32}" fill="#efe6d2"/>
        <svg x="${x+38}" y="${y+40}" width="${w-76}" height="${h-80}" viewBox="0 0 100 120" preserveAspectRatio="none"><rect width="100" height="120" fill="#f2c79a"/><circle cx="66" cy="42" r="15" fill="#fbe7c2"/><path d="M0 80Q30 58 55 74T100 66V120H0Z" fill="#c27a56"/><path d="M0 98Q40 82 70 96T100 92V120H0Z" fill="#7d4a36"/></svg>`; },
    lamp:(b, Y, id)=>{ const x=b.x0, y0=Y(b.y0), w=b.x1-b.x0, cx=x+w/2, top=Y(b.y1);
      return `<ellipse cx="${cx}" cy="${top+150}" rx="${w*0.9}" ry="230" fill="url(#${id}glow)"/>
        <ellipse cx="${cx}" cy="${y0-110}" rx="${w*0.3}" ry="110" fill="url(#${id}sage)"/><rect x="${cx-w*0.22}" y="${y0-12}" width="${w*0.44}" height="12" rx="4" fill="url(#${id}sage)"/>
        <rect x="${cx-6}" y="${top+200}" width="12" height="${y0-220-top-200+10}" fill="url(#${id}brass)"/>
        <path d="M${cx-w*0.3} ${top}L${cx+w*0.3} ${top}L${cx+w*0.48} ${top+210}L${cx-w*0.48} ${top+210}Z" fill="url(#${id}shade)"/><path d="M${cx-w*0.48} ${top+206}L${cx+w*0.48} ${top+206}L${cx+w*0.44} ${top+214}L${cx-w*0.44} ${top+214}Z" fill="#ffe3a0" opacity=".8"/>`; },
    bowl:(b, Y, id)=>{ const x=b.x0, y0=Y(b.y0), w=b.x1-b.x0, cx=x+w/2;
      return [-70, 0, 66].map((dx, i)=>`<circle cx="${cx+dx}" cy="${y0-95+(i===1 ? -20 : 0)}" r="${[40, 46, 38][i]}" fill="url(#${id}orb)"/>`).join('')
        + `<path d="M${x} ${y0-90}H${x+w}C${x+w} ${y0-30} ${cx+60} ${y0-8} ${cx} ${y0-8}C${cx-60} ${y0-8} ${x} ${y0-30} ${x} ${y0-90}Z" fill="url(#${id}cream)"/><rect x="${cx-50}" y="${y0-10}" width="100" height="10" rx="4" fill="url(#${id}cream)"/><path d="M${x+6} ${y0-88}H${x+w-6}" stroke="#fff" stroke-width="3" opacity=".35"/>`; },
    candles:(b, Y, id)=>{ const x=b.x0, y0=Y(b.y0);
      return [[30, 200, 34], [110, 150, 36], [185, 110, 32]].map(([dx, h, r])=>{ const cx=x+dx+r;
        return `<circle cx="${cx}" cy="${y0-h-28}" r="60" fill="url(#${id}glow)"/><rect x="${cx-r}" y="${y0-h}" width="${r*2}" height="${h}" rx="6" fill="url(#${id}candle)"/><path d="M${cx} ${y0-h}V${y0-h-10}" stroke="#333" stroke-width="2"/><path d="M${cx} ${y0-h-46}C${cx+10} ${y0-h-30} ${cx+8} ${y0-h-12} ${cx} ${y0-h-10}C${cx-8} ${y0-h-12} ${cx-10} ${y0-h-30} ${cx} ${y0-h-46}Z" fill="url(#${id}flame)"/>`; }).join(''); },
  };
  // a piece on a shelf is drawn at its own size and shrunk to the shelf about its bottom-left corner
  const prop=(p, Y, id)=>{ if(!PROPS[p.k]) return ''; const sc=p.sc||1;
    if(sc===1) return `<g>${PROPS[p.k](p, Y, id)}</g>`;
    const nb={ ...p, x1:p.x0+(p.x1-p.x0)/sc, y1:p.y0+(p.y1-p.y0)/sc }, ox=p.x0, oy=Y(p.y0);
    return `<g transform="translate(${ox} ${oy}) scale(${sc}) translate(${-ox} ${-oy})">${PROPS[p.k](nb, Y, id)}</g>`; };

  window.TVW_ART={ defs, screen, screenGlow, prop };
})();
