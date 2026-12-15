/* ===================== js/living_themes.js =====================
   The living and dining themes (PD, 9 Nov 2026; docs/23_living_and_dining.md). "Before we actually start placing things,
   we should choose a theme for the living room and dining room completely ... Once you build that theme, then we decide
   what the TV units, different textures, and colours should look like. We match it with the right sofa fabric ... The
   dining table does the same thing." A theme is data: what the brief carries (the TV wall's look, the sofa, centre table,
   chair they say yes to, the paint, rug and curtains), and what is done once the rooms are laid:
     1. the TV wall: the theme's widest preset the wall's clear stretch takes (presets made ahead in width bands, so a
        design only looks one up: the lower-compute way), else the TV unit the rules laid, in the theme's look
     2. a single-door glass cabinet on either side of it, both or neither, where the wall takes them
     3. the dining set in the theme's make, the most seats that fit (6 by default)
     4. the crockery unit's kind (tall with glass doors, or a low sideboard) and a wallpaper accent where the theme has one
   SCLivingThemes.list()            the themes: [{ id, name }]
   SCLivingThemes.brief(id, base)   a customer (CUSTOMERS shape) whose brief carries theme id over base's signals
   SCLivingThemes.dress(id)         after a design: steps 1 to 4 on the living and dining space; returns what it did
   SCLivingThemes.home(c)           before a first design: the home's own theme by its size, filled into what c's brief leaves unsaid
   SCLivingThemes.dressHome(s)      once the units are laid: the theme's dining make, kitchen, each bedroom's wardrobe, TV wall
   Loaded by v3 and v4's pages (one canvas); v4 for visitors reads the themes from this file (server/themes.mjs). Since
   16 Nov 2026 every v3 and v4 first design has a whole-home theme, as v4 for visitors' homes do (home, dressHome below). */
(function(){
  // PD, 12 Nov 2026: "We need to also get the laminate colours out of this standard ... We're just doing wooden shades ...
  // look at what the real themes ... are, more specifically for Indian homes ... do research, and build our model colours
  // based on those." Eight themes from Indian sources (brand trend pages, Indian design magazines' home tours; Pinterest's
  // own reports are global): scratchpad research of 12 Nov 2026, each theme's colours matched to the catalogue's finish
  // library, a Core Finish Sheet shade (a HomeLane code and swatch) wherever one has the colour, else an off-sheet colour.
  //   living:   the living room as one set (PD, 21 Nov 2026: "choose themes for the living room ... match it with the sofa
  //             fabric, which needs to feel uniform ... The table also needs to match with the rest of the room from a fabric and
  //             a finish material standpoint"): the sofa fabrics it takes (SKU Creator V2's), the wood its tables are near, the
  //             tops it takes (js/rules_complete.js livingSet lays the set: the sofa's design varied home to home, the easy chair
  //             its one-seater in the same fabric)
  //   cabinets: { base, wall (kitchen uppers), tall, wardrobe, wardrobeLoft, tv (the TV wall's units), tvPanel (its panels) }
  //   the kitchen's uppers (wall units and their lofts) in a shade that stands out from the painted wall, a wood or a deep
  //   tone of the theme's own, never the walls' beige or greige (PD, 21 Nov 2026, on Aston Park E7: "make the wall units a
  //   contrasting colour, not wall beige"; seven themes had them in Stone Dust, the colour of their sand-beige walls)
  //   walls:    the paint: body on the living space and bedrooms, accent on the TV wall and behind each bed
  // PD, 14 Nov 2026, on a visitor's home in v4: "the laminate colour is the same in the kitchen and the bedrooms ... we need to
  // enhance the baseline version significantly". Each theme also says, for a whole home (v4 for visitors lays these as its
  // looks: prototype-4/external/server/themes.mjs):
  //   counter:    the kitchen style whose worktop and backsplash the kitchen takes (its fronts are the theme's)
  //   bedrooms:   each bedroom's wardrobe, the biggest first, [shutters, loft] (the loft as the shutters when not said): never
  //               the kitchen's colour, every bedroom its own; medium tones from the finish library, textured where it has one
  //   bedAccents: each bedroom's feature wall behind the bed, the biggest first (its body colour is walls.bed)
  // PD, 22 Nov 2026: the kitchens and wardrobes taken from HomeLane's own designs ("pick up the styles from the HomeLane
  // website ... Pick maybe 8 to 10 styles and just plug from here"; "You can do the same thing for kitchens"). Each theme's
  // kitchen is one design on page 2 of homelane.com's modular kitchen gallery, its counter style (the catalogue's
  // ks_ style of that design: worktop and splash) and its base and uppers in that design's own shades, the tall units in
  // the base's (Coastal's Sky Blue has one colour on homelane.com, so it keeps its wood uppers; Japandi takes Imperial Blue's colours on
  // Dark Phoenix's granite, as Imperial Blue's own tall units are white and a style with white is never laid). Where the design's uppers
  // are a light beige (Imperial Blue's and Green Meadow's blonde wood, Passion Flower's champagne, Industrial Edge's chalk grey) PD's rule of 21 Nov
  // wins, uppers that stand out from the wall: a deeper wood or grey, or (Passion Flower) its two colours swapped. Its wardrobes are ten
  // designs on page 2 of the wardrobe gallery, each [shutters, loft] in the nearest finish-library shades to its two
  // colours (a design's two colours on one door, its pattern, is not drawn here; the white ones are left out):
  //   Lights and Shadows (HLKT00000714) natural oak and wenge; Black and Beige (725) black, beige wood; Charcoal and
  //   Wood (720) classic grey, light wood; Chocolate Brown (718) terra braun, light ivory; Olive (717) timberland, olive;
  //   Cyan Blue and Grey (724) absinthe turquoise, ash grey; Multi-tone Blue (721) imperial blue, light blue; Grey
  //   Sunshine (710) dark grey, chrome yellow; Mauve Multi-tone (722) violet, blush pink; Dusty Rose (716) blush pink;
  //   Desert Sun (713) olive, dark walnut. Their lacquered glass is taken as the solid shade nearest it: glass over a
  //   whole wardrobe priced the first design over its budget, and the budget fit then took the bathrooms' wall units
  //   (case 17 on Meridian Park E8)
  const THEMES = [
    { id:'japandi', name:'Japandi warm minimal', words:['minimal', 'calm', 'matte', 'wood', 'japandi'],
      counter:'ks_dark_phoenix', bedrooms:[['laminate-natural-oak', 'laminate-wenge'], ['cfs-lf-su-rt-1177', 'laminate-rustic-beige-wood'], ['cfs-ls-su-s-1717sd', 'laminate-print-textured'], ['cfs-pu-18-matt-t-8028', 'cfs-pu-18-matt-t-1015']], bedAccents:['paint-sage-green', 'paint-olive', 'paint-dusty-rose', 'paint-charcoal'],
      beds:['APEX', 'ENGWOOD', 'HALO'], tvLook:'ts_tv_flex', presets:['PRE-TVWALL-GLASS-2100', 'PRE-FES-LINEA-LF', 'PRE-FES-SWPTV46-LF-2', 'PRE-FES-SWPTV46-LF'],
      cabinets:{ base:'laminate-imperial-blue', wall:'cfs-lf-tx-rt-1745', tall:'laminate-imperial-blue', wardrobe:'laminate-natural-oak', wardrobeLoft:'laminate-wenge', tv:'laminate-natural-oak', tvPanel:'cfs-pu-18-matt-t-1019' },
      walls:{ body:'paint-warm-taupe', accent:'paint-sage-green', bed:'paint-warm-taupe', bedAccent:'paint-sage-green' }, rug:'#cfc6b8', curtain:{ look:'sheer', colour:'#d8d0c2' }, wallpaper:{ code:'WP-EXC-AMELIE-78204', wall:'dining' },
      sofa:'HL-SOFA-ZENITH-3S', sofaFabric:'velvet_camel_beige', coffee:'LF-CT-ROUND-MARBLE', chair:'LF-CHAIR-LOUNGE', side:'HLS-FUR-0103-000439-000',
      living:{ fabrics:['jb_oak', 'napoli_cedar', 'chocolate', 'sand_brown', 'jb_ash', 'velvet_camel_beige'], wood:'#8a6a4a', tops:['wood', 'stone'] },
      feature:{ look:'wood', panel:'cfs-ls-hg-rt-pu-585', fluted:'laminate-natural-oak', metal:'#b08d57' },
      dining:{ 6:'LF-DIN-6', 4:'LF-DIN-4-ROUND-WOOD', 2:'LF-DIN-2' }, glass:'T1AGS-S', crockery:'low' },
    { id:'sage-cane', name:'Modern Indian, sage and cane', words:['indian', 'contemporary', 'green', 'sage', 'cane', 'nature'],
      counter:'ks_green_meadow', bedrooms:[['cfs-lf-hg-rt-1166', 'laminate-olive'], ['laminate-natural-oak', 'laminate-wenge'], ['cfs-pu-18-matt-t-170-50-55', 'laminate-ash-grey'], ['cfs-pu-18-matt-t-8028', 'cfs-pu-18-matt-t-1015']], bedAccents:['paint-olive', 'paint-deep-teal', 'paint-dusty-rose', 'paint-terracotta'],
      beds:['LYNORA', 'CHANNEL', 'HALO'], tvLook:'ts_tv_tinge_of_earth', presets:['PRE-C-FEB-FLORET-LF-2', 'PRE-FEB-C-OVALIS-LF', 'PRE-FEB-SWPTV46-LF', 'PRE-FES-SWPTV46-LF'],
      cabinets:{ base:'laminate-meadow-green', wall:'laminate-warm-teak', tall:'laminate-meadow-green', wardrobe:'cfs-lf-hg-rt-1166', wardrobeLoft:'laminate-olive', tv:'laminate-natural-oak', tvPanel:'cfs-pu-18-matt-t-150-80-20' },
      walls:{ body:'paint-sage-green', accent:'paint-olive', bed:'paint-sage-green', bedAccent:'paint-olive' }, rug:'#b9a27a', curtain:{ look:'pleat', colour:'#c9b994' }, wallpaper:{ code:'WP-LNC-ATARANGI-STRIPE', wall:'dining' },
      sofa:'HL-SOFA-SIENA-3S', sofaFabric:'magic_healing_aloe', coffee:'LF-CT-NEST-MARBLE', chair:'LF-CHAIR-BARREL', side:'HLS-FUR-0115-000019-000',
      living:{ fabrics:['napoli_pine', 'pastel_green', 'pine_green', 'velvet_emerald_green', 'jb_oak', 'magic_healing_aloe'], wood:'#c49a6c', tops:['wood', 'stone', 'marble'] },
      feature:{ look:'frame', paper:'WP-LNC-ATARANGI-STRIPE', panel:'cfs-ls-hg-rt-pu-585', fluted:'laminate-natural-oak', metal:'#b08d57' },
      dining:{ 6:'LF-DIN-6', 4:'LF-DIN-4-MARBLE-BENCH', 2:'LF-DIN-2' }, glass:'T1WGS-S', crockery:'low' },
    { id:'luxe', name:'Contemporary luxe', words:['luxe', 'premium', 'marble', 'brass', 'bold', 'navy'],
      counter:'ks_moody_modish', bedrooms:[['laminate-imperial-blue', 'cfs-pu-18-matt-t-5012'], ['cfs-lf-hg-rt-1104', 'high-gloss-chrome-yellow'], ['cfs-pu-18-hgl-t-4004', 'laminate-blush-pink'], ['cfs-lf-su-rt-1177', 'laminate-rustic-beige-wood']], bedAccents:['paint-deep-teal', 'paint-midnight-blue', 'paint-dusty-rose', 'paint-olive'],
      beds:['STELLA', 'GEMMA', 'MAXIMUS'], tvLook:'ts_tv_aphrodite', presets:['PRE-TVWALL-BEADED-2600', 'PRE-C-FEB-FLORET-LF-2', 'PRE-FEB-C-OVALIS-LF', 'PRE-FEB-SWPTV46-LF'],
      cabinets:{ base:'laminate-warm-teak', wall:'laminate-matte-black', tall:'laminate-warm-teak', wardrobe:'laminate-imperial-blue', wardrobeLoft:'cfs-pu-18-matt-t-5012', tv:'laminate-dark-walnut', tvPanel:'high-gloss-navy-blue' },
      walls:{ body:'paint-warm-taupe', accent:'paint-midnight-blue', bed:'paint-warm-taupe', bedAccent:'paint-deep-teal' }, rug:'#2f3d55', curtain:{ look:'pleat', colour:'#8a7d6b' }, wallpaper:{ code:'HLS-APP-0152-003028-001', wall:'dining' },
      sofa:'HL-SOFA-ROYAL-CHESTER-3S', sofaFabric:'velvet_emerald_green', coffee:'LF-CT-TRESTLE-GLASS', chair:'LF-CHAIR-SWIVEL', side:'HLS-FUR-0103-000415-000',
      living:{ fabrics:['velvet_blue', 'napoli_persian', 'velvet_emerald_green', 'velvet_grey', 'velvet_berry_wine', 'napoli_trout'], wood:'#5f4233', tops:['marble', 'glass'] },
      feature:{ look:'grid', panel:'cfs-ls-hg-rt-pu-585', fluted:'laminate-dark-walnut', metal:'#c9a45c' },
      dining:{ 6:'LF-DIN-6', 4:'LF-DIN-4-MARBLE-BENCH', 2:'LF-DIN-2' }, glass:'T1AGS-S', crockery:'tall' },
    { id:'terracotta', name:'Earthy terracotta', words:['earthy', 'warm', 'terracotta', 'rustic', 'boho', 'natural'],
      counter:'ks_industrial_edge', bedrooms:[['cfs-pu-18-matt-t-8028', 'cfs-pu-18-matt-t-1015'], ['laminate-blush-pink', 'laminate-blush-pink'], ['laminate-olive', 'laminate-dark-walnut'], ['laminate-natural-oak', 'laminate-wenge']], bedAccents:['paint-mustard-ochre', 'paint-terracotta', 'paint-olive', 'paint-deep-teal'],
      beds:['LYNORA', 'AURORA', 'CHANNEL'], tvLook:'ts_tv_rhea', presets:['PRE-FEB-SWPTV46-LF', 'PRE-FES-SWPTV46-LF-2', 'PRE-FES-SWPTV46-LF'],
      cabinets:{ base:'laminate-rust', wall:'cfs-ls-su-s-1717sd', tall:'laminate-rust', wardrobe:'cfs-pu-18-matt-t-8028', wardrobeLoft:'cfs-pu-18-matt-t-1015', tv:'cfs-lf-tx-rt-1747', tvPanel:'cfs-pu-18-matt-t-3022' },
      walls:{ body:'paint-dusty-rose', accent:'paint-terracotta', bed:'paint-dusty-rose', bedAccent:'paint-mustard-ochre' }, rug:'#b5654a', curtain:{ look:'pleat', colour:'#c9a27a' }, wallpaper:{ code:'WP-ART-ELDOREDO-EL21004', wall:'dining' },
      sofa:'HLS-FUR-0101-000363-001', coffee:'LF-CT-WALNUT', chair:'LF-CHAIR-LOUNGE', side:'HLS-FUR-0103-000415-000',
      living:{ fabrics:['jb_rust', 'jb_tabasco', 'napoli_cedar', 'camel_pu', 'jb_oak', 'mustard', 'sand_brown'], wood:'#85593a', tops:['wood', 'stone'] },
      feature:{ look:'frame', paper:'HLS-APP-0152-002186-000', panel:'cfs-ls-hg-rt-pu-585', fluted:'laminate-warm-teak', metal:'#a0643c' },
      dining:{ 6:'LF-DIN-6-WOOD', 4:'LF-DIN-4-ROUND-WOOD', 2:'LF-DIN-2' }, glass:'T1WGS-S', crockery:'tall' },
    { id:'retro', name:'Retro mid-century', words:['retro', 'mid-century', 'mustard', 'teak', 'playful', 'bold'],
      counter:'ks_eclectic_beauty', bedrooms:[['laminate-olive', 'laminate-dark-walnut'], ['cfs-lf-hg-rt-1166', 'laminate-olive'], ['laminate-blush-pink', 'laminate-blush-pink'], ['cfs-ls-su-s-1717sd', 'laminate-print-textured']], bedAccents:['paint-olive', 'paint-mustard-ochre', 'paint-deep-teal', 'paint-terracotta'],
      beds:['ALORA', 'AURORA', 'YANG'], tvLook:'ts_tv_attis', presets:['PRE-FEB-SWPTV46-LF', 'PRE-FES-SWPTV46-LF-2', 'PRE-FES-SWPTV46-LF'],
      cabinets:{ base:'high-gloss-chrome-yellow', wall:'laminate-petrol-teal', tall:'high-gloss-chrome-yellow', wardrobe:'laminate-olive', wardrobeLoft:'laminate-dark-walnut', tv:'laminate-warm-teak', tvPanel:'cfs-pu-18-matt-t-080-80-70' },
      walls:{ body:'paint-sage-green', accent:'paint-mustard-ochre', bed:'paint-sage-green', bedAccent:'paint-olive' }, rug:'#c9a13b', curtain:{ look:'pleat', colour:'#b07a3c' }, wallpaper:{ code:'WP-LNC-ATARANGI-STRIPE', wall:'dining' },
      sofa:'HL-SOFA-ELARA-3S', sofaFabric:'napoli_daffodil', coffee:'LF-CT-WALNUT', chair:'LF-CHAIR-LOUNGE', side:'HLS-FUR-0103-000415-000',
      living:{ fabrics:['mustard', 'napoli_daffodil', 'napoli_pine', 'jb_rust', 'camel_pu', 'velvet_mocha'], wood:'#85593a', tops:['wood'] },
      feature:{ look:'wood', panel:'cfs-ls-hg-rt-pu-585', fluted:'laminate-warm-teak', metal:'#b08d57' },
      dining:{ 6:'LF-DIN-6-WOOD', 4:'LF-DIN-4-ROUND-WOOD', 2:'LF-DIN-2' }, glass:'T1WGS-S', crockery:'low' },
    { id:'heritage', name:'South Indian heritage', words:['indian', 'classic', 'traditional', 'heritage', 'teak', 'carved'],
      counter:'ks_passion_flower', bedrooms:[['cfs-pu-18-matt-t-8028', 'cfs-pu-18-matt-t-1015'], ['laminate-natural-oak', 'laminate-wenge'], ['laminate-olive', 'laminate-dark-walnut'], ['cfs-lf-hg-rt-1166', 'laminate-olive']], bedAccents:['paint-mustard-ochre', 'paint-terracotta', 'paint-olive', 'paint-deep-teal'],
      beds:['OAKLYN', 'ARDENWOOD', 'LYNORA'], tvLook:'ts_tv_aphrodite', presets:['PRE-TVWALL-BEADED-2600', 'PRE-C-FEB-FLORET-LF-2', 'PRE-FEB-C-OVALIS-LF', 'PRE-FEB-SWPTV46-LF'],
      cabinets:{ base:'high-gloss-champagne', wall:'high-gloss-blackcurrant', tall:'high-gloss-champagne', wardrobe:'cfs-pu-18-matt-t-8028', wardrobeLoft:'cfs-pu-18-matt-t-1015', tv:'laminate-warm-teak', tvPanel:'cfs-pu-18-matt-t-3016' },
      walls:{ body:'paint-warm-taupe', accent:'paint-terracotta', bed:'paint-warm-taupe', bedAccent:'paint-mustard-ochre' }, rug:'#7a2e24', curtain:{ look:'pleat', colour:'#8e5a3c' }, wallpaper:{ code:'HLS-APP-0152-002186-000', wall:'dining' },
      sofa:'HL-SOFA-ROYAL-CHESTER-3S', sofaFabric:'velvet_berry_wine', coffee:'LF-CT-TRESTLE-GLASS', chair:'LF-CHAIR-BARREL', side:'HLS-FUR-0103-000415-000',
      living:{ fabrics:['jb_maroon', 'napoli_wine', 'velvet_berry_wine', 'velvet_mocha', 'tan_brown_pu', 'mustard'], wood:'#5f4233', tops:['wood', 'marble'] },
      feature:{ look:'grid', panel:'cfs-ls-hg-rt-pu-585', fluted:'laminate-dark-walnut', metal:'#c9a45c' },
      dining:{ 6:'LF-DIN-6-WOOD', 4:'LF-DIN-4', 2:'LF-DIN-2' }, glass:'T1WGS-S', crockery:'tall' },
    { id:'coastal', name:'Coastal Goan', words:['coastal', 'blue', 'breezy', 'cane', 'relaxed'],
      counter:'ks_sky_blue', bedrooms:[['laminate-blush-pink', 'laminate-blush-pink'], ['laminate-natural-oak', 'laminate-wenge'], ['cfs-lf-hg-rt-1166', 'laminate-olive'], ['laminate-olive', 'laminate-dark-walnut']], bedAccents:['paint-deep-teal', 'paint-midnight-blue', 'paint-sage-green', 'paint-olive'],
      beds:['HALO', 'APEX', 'ENGWOOD'], tvLook:'ts_tv_calypso', presets:['PRE-FES-LINEA-LF', 'PRE-FES-SWPTV46-LF-2', 'PRE-FES-SWPTV46-LF'],
      cabinets:{ base:'cfs-pu-18-matt-t-6034', wall:'laminate-warm-teak', tall:'cfs-pu-18-matt-t-6034', wardrobe:'laminate-blush-pink', wardrobeLoft:'laminate-blush-pink', tv:'laminate-natural-oak', tvPanel:'cfs-pu-18-matt-t-260-30-20' },
      walls:{ body:'paint-powder-blue', accent:'paint-deep-teal', bed:'paint-powder-blue', bedAccent:'paint-deep-teal' }, rug:'#7e9bb5', curtain:{ look:'sheer', colour:'#c9d3db' }, wallpaper:{ code:'WP-ART-ELDOREDO-EL21004', wall:'dining' },
      sofa:'HL-SOFA-ZENITH-3S', sofaFabric:'azure_blue', coffee:'LF-CT-ROUND-MARBLE', chair:'LF-CHAIR-SWIVEL', side:'HLS-FUR-0103-000439-000',
      living:{ fabrics:['azure_blue', 'jb_blue', 'napoli_persian', 'pastel_green', 'sand_brown', 'jb_bone'], wood:'#c49a6c', tops:['wood', 'glass', 'stone'] },
      feature:{ look:'marble', panel:'cfs-ls-hg-rt-pu-585', fluted:'laminate-natural-oak', metal:'#9aa3a8' },
      dining:{ 6:'LF-DIN-6', 4:'LF-DIN-4-ROUND-WOOD', 2:'LF-DIN-2' }, glass:'T1WGS-S', crockery:'low' },
    { id:'industrial', name:'Urban industrial', words:['industrial', 'dark', 'concrete', 'modern', 'bold'],
      counter:'ks_bumble_bee', bedrooms:[['cfs-lf-su-rt-1177', 'laminate-rustic-beige-wood'], ['laminate-imperial-blue', 'cfs-pu-18-matt-t-5012'], ['cfs-pu-18-hgl-t-4004', 'laminate-blush-pink'], ['laminate-olive', 'laminate-dark-walnut']], bedAccents:['paint-charcoal', 'paint-terracotta', 'paint-olive', 'paint-deep-teal'],
      beds:['APEX', 'MAXIMUS', 'ENGWOOD'], tvLook:'ts_tv_flex', presets:['PRE-FES-LINEA-LF', 'PRE-FES-SWPTV46-LF-2', 'PRE-FES-SWPTV46-LF'],
      cabinets:{ base:'cfs-lf-hg-rt-1104', wall:'high-gloss-chrome-yellow', tall:'cfs-lf-hg-rt-1104', wardrobe:'cfs-lf-su-rt-1177', wardrobeLoft:'laminate-rustic-beige-wood', tv:'laminate-dark-walnut', tvPanel:'cfs-pu-18-matt-t-190-30-20' },
      walls:{ body:'paint-warm-taupe', accent:'paint-terracotta', bed:'paint-warm-taupe', bedAccent:'paint-charcoal' }, rug:'#5c5a57', curtain:{ look:'pleat', colour:'#6d6a66' }, wallpaper:{ code:'HLS-APP-0152-003021-001', wall:'dining' },
      sofa:'HL-SOFA-REGAL-3S', sofaFabric:'tan_brown_pu', coffee:'LF-CT-TRESTLE-GLASS', chair:'LF-CHAIR-SWIVEL', side:'HLS-FUR-0103-000439-000',
      living:{ fabrics:['ash_grey', 'napoli_trout', 'velvet_grey', 'tan_brown_pu', 'jb_ash', 'pine_green'], wood:'#3a2823', tops:['wood', 'glass', 'stone', 'marble'] },
      feature:{ look:'wood', panel:'laminate-nero-marble', fluted:'laminate-dark-walnut', metal:'#2b2b2b' },
      dining:{ 6:'LF-DIN-6', 4:'LF-DIN-4', 2:'LF-DIN-2' }, glass:'T1AGS-S', crockery:'low' },
  ];
  // a living room style (js/room_styles.js, PD 23 Nov 2026) is the home's theme with its living keys replaced: made by
  // derive and found by its id as any theme, never listed among the whole-home themes
  const DERIVED = new Map();
  const themeOf = id => THEMES.find(t=>t.id===id) || DERIVED.get(id) || null;
  function derive(homeId, living, id, name){
    const t0=themeOf(homeId) || THEMES[0]; if(!t0 || !living) return null;
    const t=JSON.parse(JSON.stringify(t0)), L=living;
    ['presets', 'tvLook', 'sofa', 'sofaFabric', 'coffee', 'chair', 'side', 'living', 'feature', 'dining', 'glass', 'crockery', 'rug', 'curtain'].forEach(k=>{ if(L[k]!==undefined) t[k]=JSON.parse(JSON.stringify(L[k])); });
    if('wallpaper' in L) t.wallpaper=L.wallpaper ? Object.assign({}, L.wallpaper) : null;
    // the living space's paint and TV wall shades; the bedrooms' paint and the kitchen's and wardrobes' shades stay the home's
    if(L.walls) t.walls=Object.assign({}, t.walls, { body:L.walls.body || t.walls.body, accent:L.walls.accent || t.walls.accent });
    t.cabinets=Object.assign({}, t.cabinets, L.tv ? { tv:L.tv } : {}, L.tvPanel ? { tvPanel:L.tvPanel } : {});
    t.id=id || (t0.id+'~living'); t.name=name || t0.name; t.derivedFrom=t0.id;
    DERIVED.set(t.id, t); return t;
  }
  const cat = () => (typeof HL_CATALOGUE!=='undefined' && HL_CATALOGUE) || {};
  const FTpx = () => (typeof FT!=='undefined' ? FT : 26);
  const MM = mm => mm/304.8*FTpx(), toMm = px => px/FTpx()*304.8;
  const H = s => s==='T' || s==='B';
  const defOf = g => (typeof MODULES!=='undefined' ? MODULES : {})[g.getAttr('modType')] || {};
  const roleOf = g => ((defOf(g).hl)||{}).role || '';
  const along = (room, side, g) => H(side) ? g.x()-room.x() : g.y()-room.y();
  const lenOf = (room, side) => H(side) ? room.width() : room.height();
  const SIDE = { 0:'T', 180:'B', 270:'L', 90:'R' }, sideOfUnit = g => SIDE[((Math.round(g.rotation())%360)+360)%360];
  const moduleByCode = code => Object.keys(MODULES).find(id=>{ const d=MODULES[id]; return d && d.hl && d.hl.code===code && !d.closed && !d.src && !d.hl.preset; }) || null;
  const pieceByCode = code => { const f=(cat().furniture||[]).find(x=>x.code===code); if(!f) return null; const R=window.HL_FURNITURE_IDS||{}; const id=(f.role && R[f.role]) || f.id; return typeof SKUS!=='undefined' && SKUS[id] ? id : null; };
  // the theme's sofa: on SKU Creator V2's catalogue (PD, 15 Nov 2026) its line in the theme's fabric (sofaFabric), V1's code
  // closed there; on V1's, the code as the theme names it. v4 for visitors does the same (server/brief.mjs sofaOf)
  const sofaOf = t => { const all=cat().furniture||[], f=all.find(x=>x.code===t.sofa); if(!f || !f.closed || !f.v2_line) return t.sofa;
    const same=all.filter(x=>x.source==='v2' && !x.closed && x.line && x.line.design===f.v2_line.design && x.line.config===f.v2_line.config);
    const p=same.find(x=>x.fabric && x.fabric.id===t.sofaFabric) || same[0]; return p ? p.code : t.sofa; };
  window.SC_THEME_SOFA = sofaOf;
  const unreached = () => window.SpaceRules && SpaceRules.unreached ? SpaceRules.unreached() : [];
  const worse = before => unreached().some(x=>!before.includes(x));

  /** a customer whose brief carries the theme: the TV wall's look, the pieces they say yes to (the sofa, centre table and
   *  chair), the paint, rug and curtains of the living and dining, and the theme's words */
  function brief(id, base){
    const t=themeOf(id); if(!t) return null;
    const b=JSON.parse(JSON.stringify(base || {})), s=b.signals=b.signals || {};
    s.stylePrefs=[...new Set([...(s.stylePrefs||[]), ...t.words])];
    s.styles=Object.assign({}, s.styles, { tv:t.tvLook });
    s.liked=[...new Set([...(s.liked||[]), sofaOf(t), t.coffee, t.chair].filter(Boolean))];
    if(t.beds) s.bedLines=t.beds.slice();                                          // the bedrooms' beds in the theme's lines (js/hl_reveal.js bedIdFor)   // the dining set: the rules pick its seats, dress() its make
    const d=s.decor=Object.assign({}, s.decor);
    // the walls (PD, 12 Nov 2026): the theme's body colour (a step deeper since 22 Nov 2026, PD: "the paints in the homes are
    // not done at all": greige and sand beige read as white in the 3D) on the living space and the bedrooms, a deeper accent on the TV
    // wall and behind each bed; painted as the default painting is, shown and not quoted unless the brief asks for painting
    const W=t.walls;
    d.paint=Object.assign({}, d.paint, { living:W.body, dining:W.body, bed:W.bed });
    d.accentPaint=Object.assign({}, d.accentPaint, { living:W.accent, dining:W.accent, bed:W.bedAccent });
    d.rug=Object.assign({}, d.rug, { living:t.rug });
    d.curtains=d.curtains || 'all';
    d.curtainLook=Object.assign({}, d.curtainLook, { living:{ look:t.curtain.look, colour:t.curtain.colour } });
    b.id=b.id || `theme-${t.id}`; b.name=b.name || `${t.name} living`; b.livingTheme=t.id;
    return b;
  }

  // the living and dining space, its TV and the wall the TV stands against
  function space(){
    const LVs=layer.find('.room').filter(r=>window.SCSpace && SCSpace.isLiving(r));
    if(!LVs.length) return null;
    const tv=layer.find('.sku').find(n=>!n.getAttr('prop') && /^(tv|hlf_tv)/.test(n.getAttr('skuId')||'') && LVs.includes(roomOf(n)));
    const room=tv ? roomOf(tv) : SCSpace.host(LVs[0]), parts=SCSpace.of(room);
    let side=null;
    if(tv){ const b=boxOf(tv), d={ T:b.y-room.y(), B:room.y()+room.height()-(b.y+b.h), L:b.x-room.x(), R:room.x()+room.width()-(b.x+b.w) }; side=Object.keys(d).sort((p,q)=>d[p]-d[q])[0]; }
    return { room, parts, tv, side };
  }
  const inSpace = (g, sp) => sp.parts.includes(roomOf(g));
  const TV_FAMILY = /^tv|^livingBase|^livingTop|Panel$|^wallPanel|^flutedPanel|^wallTrim|^dado|^shelfOpen|^openWallShelf/;

  // 1. the theme's widest TV wall preset the wall's clear stretch takes, 100 mm clear each end
  function tvWall(t, sp, did){
    if(!sp.tv || !sp.side || !window.HL_TV_WALL_PRESET) return;
    const [a, b]=longestClearOnSide(sp.room, sp.side), stretch=toMm(b-a);
    const items=cat().items||[], fits=t.presets.map(code=>items.find(x=>x.code===code && x.preset && !x.closed)).filter(Boolean)
      .sort((p, q)=>q.w_mm-p.w_mm).filter(p=>p.w_mm+200<=stretch);
    if(!fits.length){ did.push(`TV wall: no ${t.name} preset fits the ${Math.round(stretch)} mm stretch; the TV unit in its look`); return; }
    // the widest that fits first; one the catalogue can't lay (a part not offered, a door, a window) gives way to the next
    const skipped=[];
    for(const pick of fits){
      const n0=SpaceRules.notes().length, before=unreached(), r=HL_TV_WALL_PRESET(pick.code, sp.room, true);
      if(!r){ const why=(SpaceRules.notes().slice(n0).find(n=>/TV wall they said yes to/.test(n))||'').replace(/^.*?\)\s*/, '').replace(/: the TV unit stays.*$|: no TV wall is laid.*$/, '');
        skipped.push(`${pick.code} (${why || 'not laid'})`); continue; }
      if(worse(before)) did.push(`TV wall: ${pick.code} (${pick.w_mm} mm) narrows a way: check`);
      did.push(`TV wall: ${pick.code}, ${pick.w_mm} mm, on a ${Math.round(stretch)} mm stretch${skipped.length ? '; passed over '+skipped.join(', ') : ''}`);
      return;
    }
    did.push(`TV wall: none laid (${skipped.join(', ')}); the TV unit in its look`);
  }

  // 2. a single-door glass cabinet either side of the TV wall, both or neither, inside the wall's clear stretch, on nothing
  //    else and clear of every way; one tall glass unit elsewhere in the space (a crockery or display unit) is let be
  function flanks(t, sp, did){
    const id=moduleByCode(t.glass); if(!id || !sp.side) { did.push('Glass cabinets: none in the catalogue'); return; }
    const room=sp.room, side=sp.side, wall=layer.find('.modular').filter(g=>roomOf(g)===room && sideOfUnit(g)===side && TV_FAMILY.test(roleOf(g)));
    if(!wall.length){ did.push('Glass cabinets: no TV wall to stand beside'); return; }
    const ext=g=>{ const c=along(room, side, g), w=(g.getAttr('wft')||defOf(g).wFt||0)*FTpx(); return [c-w/2, c+w/2]; };
    const lo=Math.min(...wall.map(g=>ext(g)[0])), hi=Math.max(...wall.map(g=>ext(g)[1])), w=MODULES[id].wFt*FTpx(), gap=MM(20);
    const [ca, cb]=longestClearOnSide(room, side);
    if(lo-gap-w<ca+MM(50) || hi+gap+w>cb-MM(50)){ did.push(`Glass cabinets: the wall does not take two ${t.glass} beside a ${Math.round(toMm(hi-lo))} mm TV wall`); return; }
    const others=layer.find('.modular').filter(g=>roomOf(g)===room && sideOfUnit(g)===side && !wall.includes(g) && (defOf(g).mountFt||0)<6).map(ext);
    const at=[lo-gap-w/2, hi+gap+w/2];
    if(at.some(c=>others.some(([u,v])=>u<c+w/2 && v>c-w/2))){ did.push('Glass cabinets: a unit already stands where they would go'); return; }
    const before=unreached(), placed=at.map(c=>placeModAt(id, room, side, c)).filter(Boolean);
    const keep=furnitureKeepouts(), hit=placed.some(g=>keep.some(k=>overlapsRect(boxOf(g), k)));
    // and 2.5 ft clear of the dining chairs, as the crockery unit keeps (js/rules_complete.js HL_NEAR_DINING; 16 Nov 2026)
    const dine=!hit && placed.some(g=>window.HL_NEAR_DINING && HL_NEAR_DINING(boxOf(g), room, (MODULES[g.getAttr('modType')]||{}).mountFt));
    if(placed.length<2 || hit || dine || worse(before)){ placed.forEach(g=>g.destroy()); did.push(`Glass cabinets: left out (${hit ? "a door's swing" : dine ? 'under 2.5 ft from the dining chairs' : 'a way through'})`); return; }
    if(t.feature) placed.forEach(g=>g.setAttr('feature', { look:'glass' }));   // the feature wall's glass: kept in every budget with it (js/budget_fit.js)
    did.push(`Glass cabinets: two ${t.glass} either side of the TV wall`);
  }

  // 2b. the TV wall as a feature wall (PD, 22 Nov 2026, with four photos of TV walls: "the living room TV unit looks really,
  //    really bad in our current views"): what they share is one large panel behind the TV and a slim unit under it, a
  //    second texture beside it, light round the panel. Laid with the catalogue's own parts, each priced: the panel behind
  //    the TV gives way to a backdrop of the made-to-measure vertical panels (WP-VP-SQ) side by side across the TV unit, from
  //    just over it to near the ceiling, in the theme's marble (living_themes feature.panel); a fluted strip (E3-FLUTED-
  //    PANELLING) of the theme's wood from the floor beside it, where the wall is clear. The 3D draws the metal strips at the
  //    panels' joints and the glow round the backdrop (js/real3d.js featureWall), as the tile dado is drawn: not priced
  // Four looks (PD, 22 Nov 2026: "keep glass where there's room, and build the other looks"), the theme's feature.look:
  //   marble  the marble backdrop, a metal strip at each joint, the fluted strip beside it where the wall is clear
  //   grid    a gloss marble backdrop in a metal grid (joints, two rows across, a frame round it), glass either side
  //   wood    the marble behind the TV, fluted wood beside it where the wall is clear, lit open shelves (OW-UNIT) on it
  //   frame   a wallpaper over the whole TV wall, the panel behind the TV framed in metal on it
  // Glass where there's room: the glass pair goes up first (flanks), the strip only where the wall is still clear
  function feature(t, sp, did){
    const Fx=t.feature, room=sp.room, side=sp.side, F=FTpx(); if(!Fx || !side) return;
    const look=Fx.look || 'marble';
    const units=()=>layer.find('.modular').filter(g=>roomOf(g)===room && sideOfUnit(g)===side);
    let con=units().find(g=>/^tv(Console|Hanging|Base|Float|ConsoleDrawerOpen|ConsoleSliding|Composite)/.test(roleOf(g)));
    const vp=moduleByCode('WP-VP-SQ'), fl=moduleByCode('E3-FLUTED-PANELLING'), ow=moduleByCode('OW-UNIT');
    // a floor-standing TV unit as the floating one of its width (every photo's unit hangs off the floor): the catalogue's
    // suspended Fusion unit, its drawers and open shelf, in its place
    if(con && roleOf(con)==='tvConsole'){ const w=Math.round((con.getAttr('wft')||defOf(con).wFt)*304.8), c0=along(room, side, con);
      const hang=Object.keys(MODULES).filter(id=>{ const d=MODULES[id]; return d && d.hl && d.hl.role==='tvHanging' && !d.v3tv && !d.closed && !d.src && !d.hl.preset && Math.abs(Math.round(d.wFt*304.8)-w)<=5; })
        .sort((a, b)=>(/OSPO/.test(MODULES[b].hl.code) ? 1 : 0)-(/OSPO/.test(MODULES[a].hl.code) ? 1 : 0))[0];
      if(hang){ const fin=con.getAttr('finish'), g=placeModAt(hang, room, side, c0); if(g){ if(fin) g.setAttr('finish', fin); redrawModule(g); repriceModule(g); con.destroy(); con=g; did.push(`Feature wall: the TV unit floating (${MODULES[hang].hl.code})`); } } }
    if(!con || !vp || typeof HL_LINE_MADE!=='function'){ did.push('Feature wall: no TV unit or backdrop panel in the catalogue'); return; }
    const ext=g=>{ const c=along(room, side, g), w=(g.getAttr('wft')||defOf(g).wFt||0)*F; return [c-w/2, c+w/2]; };
    const [ca, cb]=ext(con), d=defOf(con), top=(d.mountFt||0)+(con.getAttr('hft')||d.heightFt||0), wallH=(typeof WALL_H==='number' ? WALL_H : 9);
    const mountFt=top+0.15, mMm=Math.round(mountFt*304.8), hMm=Math.min(2100, Math.round((wallH-0.55-mountFt)*304.8)); if(hMm<900){ did.push('Feature wall: too little wall over the TV unit'); return; }
    const paint=(g, code)=>{ if(code && window.SCFinishes && SCFinishes.paint) SCFinishes.paint(code, 'selected', { quiet:true, byLook:true, units:[g] }); };
    const out=(g, mm)=>{ const r0=g.rotation()*Math.PI/180; g.position({ x:g.x()-Math.sin(r0)*MM(mm), y:g.y()+Math.cos(r0)*MM(mm) }); };
    // a thin panel where two rooms' outlines overlap at the wall comes out a step at a time until it reads as this room's
    // (as js/hl_reveal.js HL_TV_PANEL_LAY lays the TV panel)
    const intoRoom=g=>{ const r0=g.rotation()*Math.PI/180, fx=-Math.sin(r0), fy=Math.cos(r0); for(let k=1;k<=8 && roomOf(g)!==room;k++) g.position({ x:g.x()+fx*2, y:g.y()+fy*2 }); };
    // one panel of the backdrop, made to its width and height, hung at mount mm, centred at c along the wall
    const hang=(src, c, wMm, hmm, mount, code)=>{ const g=placeModAt(HL_LINE_MADE(src, mount), room, side, c); if(!g) return null;
      g.setAttr('wft', wMm/304.8); g.offsetX(wMm/304.8*F/2); g.setAttr('hft', hmm/304.8); redrawModule(g); repriceModule(g); paint(g, code); intoRoom(g); return g; };
    // the panels behind the TV give way to it (a preset's own decorative panel over the TV unit too)
    // (found by where it stands against the TV unit, whichever room it reads as: a thin panel where two rooms' outlines
    // overlap at the wall can read as the next room's, Lakeside's Living cum dining and Bedroom 3, design case 16)
    const near=g=>sideOfUnit(g)===side && g!==con && Math.hypot(g.x()-con.x(), g.y()-con.y())<(cb-ca)/2+F*1.5;
    layer.find('.modular').filter(g=>near(g) && (/^tv(WallPanel|BackPanel|Panel)$/.test(roleOf(g)) || (roleOf(g)==='wallPanel' && (defOf(g).mountFt||0)>0.3 && (([u, v])=>Math.min(v, cb)-Math.max(u, ca)>0.3*(v-u))(ext(g))))).forEach(g=>g.destroy());
    const W=Math.round(toMm(cb-ca)), made=[];
    // the marble across [a, b] mm of the TV unit's width, as few panels as the panel's 1200 mm allows
    const marble=(a, b)=>{ const n=Math.max(1, Math.ceil((b-a)/1200)), w=Math.round((b-a)/n);
      for(let i=0;i<n;i++){ const g=hang(vp, ca+MM(a+(i+0.5)*w), w, hMm, mMm, Fx.panel); if(g) made.push(g); } };
    let extra='';
    const tag=()=>units().concat(made).forEach(g=>{ if(made.includes(g) || /^(OW-UNIT)/.test((defOf(g).hl||{}).code||'')) g.setAttr('feature', { look, metal:Fx.metal||null }); });
    if(look==='wood' && fl){
      // the marble across the TV unit, the fluted wood beside it on each side the wall is clear (glass first: it takes its
      // side), 250 to 500 mm in the panel's 125 mm steps; the lit open shelves on the wider one
      marble(0, W);
      const [wa, wb]=longestClearOnSide(room, side), others=units().filter(g=>!made.includes(g) && g!==con && (defOf(g).mountFt||0)<7).map(ext);
      const fh=Math.max(600, Math.floor(hMm/10)*10), flanks=[];
      // glass first (PD: "keep glass where there's room"): with no glass on the wall yet, the side with more wall clear is
      // kept for the glass cabinet beside the TV unit (js/rules_complete.js tvWallDone), the wood goes on the other
      const glassy=units().some(g=>/Glass|glass|AGS|WGS/.test(((defOf(g).hl||{}).code||'')+' '+roleOf(g)));
      const room_=[cb, ca].map((e, i)=>i ? e-wa : wb-e), keep=!glassy && Math.max(...room_)>=MM(520) ? (room_[0]>=room_[1] ? 1 : -1) : 0;
      for(const dir of [1, -1]){ if(dir===keep) continue; let f=500; for(;f>=250;f-=125){ const a=dir>0 ? cb : ca-MM(f), b=a+MM(f);
          if(a>=wa+MM(50) && b<=wb-MM(50) && !others.some(([u, v])=>u<b-1 && v>a+1)) break; }
        if(f<250) continue; const g=hang(fl, dir>0 ? cb+MM(f/2) : ca-MM(f/2), f, fh, mMm, Fx.fluted); if(g) flanks.push({ g, f, c:dir>0 ? cb+MM(f/2) : ca-MM(f/2) }); }
      made.push(...flanks.map(x=>x.g));
      // the lit open shelves (OW-UNIT, the catalogue's open wall shelf) on the wider wood: made to its width less a margin,
      // 300 high and 250 deep, two or three up it
      const on=flanks.slice().sort((p, q)=>q.f-p.f)[0];
      if(ow && on){ const sw=Math.max(200, Math.round((on.f-50)/5)*5), k=Math.max(2, Math.min(3, Math.floor(hMm/550))), pitch=hMm/k, shelves=[];
        for(let i=0;i<k;i++){ const m=Math.round(mMm+i*pitch+(pitch-300)/2), g=placeModAt(HL_LINE_MADE(ow, m), room, side, on.c); if(!g) continue;
          const D0=g.getAttr('dft')||defOf(g).depthFt, D1=250/304.8, r0=g.rotation()*Math.PI/180, sh=(D1-D0)*F/2;
          g.setAttr('wft', sw/304.8); g.offsetX(sw/304.8*F/2); g.setAttr('hft', 300/304.8); g.setAttr('dft', D1); g.offsetY(D1*F/2);
          g.position({ x:g.x()-Math.sin(r0)*sh, y:g.y()+Math.cos(r0)*sh }); out(g, 12); redrawModule(g); repriceModule(g); paint(g, Fx.fluted); shelves.push(g); }
        if(shelves.length) extra=`, ${shelves.length} lit open shelves on the wood`; }
      tag(); did.push(`Feature wall: a marble panel behind the TV, ${W} x ${hMm} mm, ${flanks.length ? `fluted wood beside it (${flanks.map(x=>x.f).join(' and ')} mm)` : 'no wall clear beside it for the wood'}${extra}`); return;
    }
    if(look==='frame'){
      // the paper over the whole TV wall (one treatment over the wall, the panel on it), the panel inset from the unit's ends
      const w=(cat().surfaces||[]).find(x=>x.code===Fx.paper && !x.closed);
      if(w){ room.setAttr('accent', { side, col:w.hex, hl:w.id, wallpaper:true, feature:true });
        room.setAttr('services', Object.assign({}, room.getAttr('services')||{}, { wallpaper:true })); extra=`, ${String(w.name||w.code).replace(/^Wallpaper,\s*/, '')} over the wall`; }
      const inset=0; marble(inset, W-inset);            // as wide as the TV unit: the design check wants the panel behind it its width
      tag(); did.push(`Feature wall: a framed panel behind the TV, ${W-2*inset} x ${hMm} mm${extra}`); return;
    }
    marble(0, W);
    // the fluted strip beside it, floor to near the ceiling, on the side the wall is clear (the marble look; a grid has glass)
    if(fl && look==='marble'){ const sw=MM(500), [wa, wb]=longestClearOnSide(room, side), others=units().filter(g=>!made.includes(g) && g!==con && (defOf(g).mountFt||0)<7).map(ext);
      const hS=Math.min(2440, Math.round((wallH-0.3)*304.8));
      for(const c of [cb+MM(20)+sw/2, ca-MM(20)-sw/2]){ if(c-sw/2<wa+MM(50) || c+sw/2>wb-MM(50) || others.some(([u, v])=>u<c+sw/2 && v>c-sw/2)) continue;
        const g=placeModAt(fl, room, side, c); if(!g) continue; g.setAttr('wft', 500/304.8); g.offsetX(500/304.8*F/2); g.setAttr('hft', hS/304.8); redrawModule(g); repriceModule(g); paint(g, Fx.fluted); extra=' and a fluted strip beside it'; break; } }
    tag(); did.push(`Feature wall: ${made.length} ${look==='grid' ? 'gloss marble panels in a metal grid' : 'marble-look panels'} behind the TV, ${W} x ${hMm} mm${extra}`);
  }

  // 3. the dining set in the theme's make: the one the rules laid, swapped for the theme's of the same seats, else as many
  //    as fit (a 6-seater they said yes to the rules refused stays the rules' set)
  function dining(t, sp, did){
    const seatsOf=id=>{ const n=String((SKUS[id]||{}).name||id); const m=n.match(/(\d)[- ]?seater/i) || String(id).match(/dining_(\d)/); return m ? +m[1] : 0; };
    const set=layer.find('.sku').find(n=>!n.getAttr('prop') && (window.HL_IS_DINING ? HL_IS_DINING(n) : /dining/i.test(n.getAttr('skuId')||'')) && inSpace(n, sp));
    if(!set){ did.push('Dining: none laid (no floor left after the sitting)'); return; }
    const now=set.getAttr('skuId'), seats=seatsOf(now), want=t.dining[seats] ? pieceByCode(t.dining[seats]) : null;
    if(!want || want===now){ did.push(`Dining: ${seats}-seater${want===now ? ", the theme's" : ''}`); return; }
    const before=unreached(); addSku(want, true); const n=layer.find('.sku').slice(-1)[0]; if(!n){ did.push(`Dining: ${seats}-seater kept`); return; }
    n.position(set.position()); n.rotation(set.rotation());
    const keep=furnitureKeepouts().filter(k=>!overlapsRect(boxOf(set), k));
    if(worse(before) || keep.some(k=>overlapsRect(boxOf(n), k))){ n.destroy(); did.push(`Dining: ${seats}-seater kept (the theme's would narrow a way)`); return; }
    // inside its room's space and clear of every door's swing, as the rules judge it (23 Nov 2026: the compact 2BHK's round
    // 4-seater, 5.9 ft with its chairs, stood in the dining room's door swing, and the design check moved it into the wall)
    { const b=boxOf(n), parts=window.SCSpace && roomOf(set) ? SCSpace.of(roomOf(set)) : [roomOf(set)].filter(Boolean), t=0.2*FT;
      const inside=(x, y)=>parts.some(r=>x>=r.x()-1 && x<=r.x()+r.width()+1 && y>=r.y()-1 && y<=r.y()+r.height()+1);
      const sw=window.SpaceRules && (SpaceRules.inSwing || SpaceRules._inSwing);
      const out=![[b.x+t,b.y+t],[b.x+b.w-t,b.y+t],[b.x+t,b.y+b.h-t],[b.x+b.w-t,b.y+b.h-t]].every(([x, y])=>inside(x, y));
      const swing=!!sw && parts.some(r=>(r.openings||[]).some(o=>o.getAttr && o.getAttr('openType')==='door' && sw(b, r, o)));
      if(out || swing){ n.destroy(); did.push(`Dining: ${seats}-seater kept (the theme's ${out ? 'runs past the walls' : "stands in a door's swing"})`); return; } }
    set.destroy(); did.push(`Dining: the theme's ${seats}-seater`);
  }

  // 4. the crockery unit's kind, and the theme's side table and wallpaper accent
  function crockery(t, sp, did){
    const tall=layer.find('.modular').filter(g=>inSpace(g, sp) && /^crockery/.test(roleOf(g)));
    if(t.crockery!=='low' || !tall.length){ did.push(`Crockery: ${tall.length ? 'tall, glass doors' : 'none laid'}`); return; }
    const low=['sideboard2S', 'sideboard3DR'].map(r=>(window.HL_ROLE||{})[r]||[]).flat().find(id=>MODULES[id]);
    if(!low){ did.push('Crockery: no low sideboard in the catalogue'); return; }
    tall.forEach(g=>{ const room=roomOf(g), side=sideOfUnit(g), c=along(room, side, g); g.destroy(); placeModAt(low, room, side, c); });
    did.push(`Crockery: a low sideboard (${(MODULES[low].hl||{}).code}), about 3 ft high`);
  }
  function sideTable(t, sp, did){
    const want=pieceByCode(t.side); if(!want) return;
    layer.find('.sku').filter(n=>!n.getAttr('prop') && /side_?table/i.test(n.getAttr('skuId')||'') && inSpace(n, sp)).forEach(n=>{
      addSku(want, true); const m=layer.find('.sku').slice(-1)[0]; if(!m) return; m.position(n.position()); m.rotation(n.rotation()); n.destroy(); });
  }
  function accent(t, sp, did){
    if(!t.wallpaper) return;
    const w=(cat().surfaces||[]).find(s=>s.code===t.wallpaper.code); if(!w) return;
    let room=sp.room, side=sp.side;
    if(t.wallpaper.wall==='dining'){
      const set=layer.find('.sku').find(n=>!n.getAttr('prop') && (window.HL_IS_DINING ? HL_IS_DINING(n) : /dining/i.test(n.getAttr('skuId')||'')) && inSpace(n, sp));
      if(!set){ did.push('Wallpaper: no dining wall'); return; }
      room=roomOf(set); const b=boxOf(set), d={ T:b.y-room.y(), B:room.y()+room.height()-(b.y+b.h), L:b.x-room.x(), R:room.x()+room.width()-(b.x+b.w) };
      // the wall behind the dining set (PD, 22 Nov 2026: "the longer wall, which doesn't have the dining or the TV unit, has
      // wallpaper, which doesn't make sense"): the end wall across from the TV first, where the set stands in that half of the
      // room; else a wall the set stands against (within 3 ft); never a side wall the set only happens to be nearest; and a
      // stretch clear enough to show a paper
      const clear=s=>{ const [a,b2]=longestClearOnSide(room, s); return b2-a>=MM(1500); }, opp={ T:'B', B:'T', L:'R', R:'L' }[sp.side];
      const mid={ x:b.x+b.w/2, y:b.y+b.h/2 }, half=opp==='T' ? mid.y<room.y()+room.height()/2 : opp==='B' ? mid.y>room.y()+room.height()/2 : opp==='L' ? mid.x<room.x()+room.width()/2 : mid.x>room.x()+room.width()/2;
      const endWall=room===sp.room && half && clear(opp) ? opp : null;
      side=endWall || Object.keys(d).filter(s=>!(room===sp.room && s===sp.side) && d[s]<=MM(915)).sort((p,q)=>d[p]-d[q]).find(clear) || null;
    }
    if(!side){ did.push('Wallpaper: no clear wall for it'); return; }
    // one feature wall a room: a TV wall in the theme's accent paint stays the feature (PD, 12 Nov 2026: the walls accented,
    // the TV wall the primary sell); the paper goes only on a part of the space with no accent of its own
    // (PD, 22 Nov 2026: "the paints in the homes are not done at all. We should basically do paints or textured wallpapers in
    // living rooms": every theme has its living paper, and where the TV wall keeps its accent colour the paper goes up as the
    // room's second feature, on its own wall, shown with the design and not quoted, as the paper behind a bed is)
    const had=room.getAttr('accent'); if(had && had.feature){ did.push('Wallpaper: left out, the TV wall\'s paper is this room\'s feature'); return; }
    if(had && had.side===side){ did.push('Wallpaper: left out, its wall carries the accent colour'); return; }
    if(had){ room.setAttr('accent2', { side, col:w.hex, hl:w.id, wallpaper:true }); did.push(`Wallpaper: ${String(w.name||w.code).replace(/^Wallpaper,\s*/, '')} on the ${t.wallpaper.wall} wall, a suggestion beside the TV wall's colour`); return; }
    room.setAttr('accent', { side, col:w.hex, hl:w.id, wallpaper:true });
    const sv=Object.assign({}, room.getAttr('services')||{}, { wallpaper:true, electrical:true }); room.setAttr('services', sv);
    did.push(`Wallpaper: ${String(w.name||w.code).replace(/^Wallpaper,\s*/, '')} on the ${t.wallpaper.wall} wall`);
  }

  // 5. the cabinets in the theme's colours: the kitchen's base, wall and tall units, the wardrobes and their lofts, and the TV
  //    wall (its units, and its panels in the second colour), each by the finish library (js/finish_library.js)
  function cabinets(t, did){
    const C=t.cabinets; if(!C || !window.SCFinishes || !SCFinishes.paint) return;
    const lib=(cat().finish_library||[]), nm=code=>((lib.find(x=>x.code===code)||{}).name)||code, said=[];
    const go=(code, target, units)=>{ if(!code) return; const r=SCFinishes.paint(code, target, Object.assign({ quiet:true, byLook:true }, units ? { units } : {})); if(r && r.count) said.push(`${target==='tv' ? (units ? 'TV panels' : 'TV wall') : target} ${nm(code)}`); };
    go(C.base, 'base'); go(C.wall, 'wall'); go(C.tall||C.base, 'tall'); go(C.wall, 'loft');   // tall units in the base units' colour (PD, 22 Nov 2026, later: "we should take the colour of the base cabinet and not the wall units")
    go(C.wardrobe, 'wardrobes'); go(C.wardrobeLoft || C.wardrobe, 'wardrobeLofts');
    go(C.tv, 'tv');
    const tvRole=g=>window.SCStyles && SCStyles.roleIn ? SCStyles.roleIn('tv', g) : null;
    const panels=layer.find('.modular').filter(g=>tvRole(g) && /Panel$|panel|fluted/i.test(roleOf(g)));
    if(C.tvPanel && panels.length) go(C.tvPanel, 'tv', panels);
    did.push(said.length ? `Cabinets: ${said.join(', ')}` : 'Cabinets: nothing to colour');
  }

  function dress(id){
    const t=themeOf(id); if(!t || typeof layer==='undefined') return { theme:id, did:['no such theme'] };
    const did=[], sp=space(); if(!sp) return { theme:id, did:['no living or dining room'] };
    tvWall(t, sp, did);
    const sp2=space() || sp;                                              // the preset may have moved the TV
    flanks(t, sp2, did); dining(t, sp2, did); crockery(t, sp2, did); sideTable(t, sp2, did); accent(t, sp2, did); cabinets(t, did);
    if(typeof window.HL_SIDES==='function') try{ HL_SIDES('edit'); }catch(e){}
    layer.find('.modular').forEach(g=>{ try{ redrawModule(g); }catch(e){} });
    if(typeof updateSummary==='function') try{ updateSummary(); }catch(e){}
    layer.batchDraw();
    return { theme:t.id, name:t.name, did };
  }

  // the theme's TV wall alone (its widest preset the wall takes, the glass cabinets beside it), for a first design that names
  // its theme (v4's brief, signals.theme): PD, 15 Nov 2026, "why are our TV units so basic? There is no wall panelling or
  // cladding ... We have the 3D for all of this available". laid: a preset went up
  function tvWallOnly(id){
    const t=themeOf(id); if(!t || typeof layer==='undefined') return null; const sp=space(); if(!sp) return null;
    const did=[]; tvWall(t, sp, did); const laid=did.some(d=>/^TV wall: (?!no |none)/.test(d)); if(laid) flanks(t, space()||sp, did); if(t.feature) feature(t, space()||sp, did);
    return { laid, did };
  }
  // the widths of a theme's TV walls the catalogue has (widest first): the sitting rules plan the sofa across one, so the TV
  // wall goes up across from the sofa (js/space_rules.js option; PD, 16 Nov 2026, Eaton Park A2a: "If we have placed the
  // TV unit on a wall, the sofa should be in front of it")
  function tvWallWidths(id){ const t=themeOf(id); if(!t || !Array.isArray(t.presets)) return []; const items=cat().items||[];
    return t.presets.map(code=>items.find(x=>x.code===code && x.preset && !x.closed)).filter(Boolean).map(p=>p.w_mm).filter((w, i, l)=>w>0 && l.indexOf(w)===i).sort((a, b)=>b-a); }
  // ---------------- a whole home's own look (PD, 16 Nov 2026: "There were changes that we made on V4 ... bring it to [v3]")
  // v4 for visitors gives every home a theme by its size (prototype-4/external/server/themes.mjs TIERS and homeTheme,
  // brief.mjs themeStory, server.mjs v3Looks); v3's first design does the same here, filling in only what the brief leaves
  // unsaid. A brief's own looks (signals.styles), colours (decor) and pieces (liked) always win; signals.theme===false: none.
  //   home(c), before the design (js/living_themes.js wraps buildDesign): the theme by the home's size, its beds' lines,
  //            every room's paint (a feature colour behind each bed, its own per bedroom), its rugs and curtain colours, its
  //            sofa (V2's line in the theme's fabric), centre table and easy chair as pieces they say yes to
  //   dressHome(s), once the units are laid (js/rules_complete.js complete): the dining set in the theme's make, the kitchen
  //            in its counter style and shades, each bedroom's wardrobe its own (biggest first, never the kitchen's colour),
  //            the TV wall's units and panels, and the kitchen's and dressing rooms' walls painted as a suggestion, as the
  //            living and bedrooms are (shown, not quoted)
  // Look only: the decor services v4 for visitors quotes by its level (curtains, ceilings, lighting, panelling) stay the
  // brief's (16 Nov 2026), so a first quote doesn't rise for them.
  // (a first design feels new, bright and fresh: PD, 16 Nov 2026, on carved wood and a wood-look wall, "this is such an old
  // design ... we should keep it more modern with the options we have available. The first place should always feel very
  // bright and refreshing". Heritage stays a theme to pick, never a home's own; v4 for visitors reads this list)
  const TIERS = [
    { tier:'functional', below:1000, themes:['japandi', 'coastal', 'sage-cane'] },
    { tier:'balanced', below:1500, themes:['sage-cane', 'terracotta', 'coastal', 'retro', 'japandi'] },
    { tier:'classy', below:Infinity, themes:['luxe', 'industrial', 'terracotta'] },
  ];
  const darker = (hex, k) => { const n=parseInt(String(hex).slice(1), 16); if(isNaN(n)) return hex; return '#'+[n>>16, (n>>8)&255, n&255].map(v=>Math.round(v*k).toString(16).padStart(2, '0')).join(''); };
  // the home's inside floor, every room but its balconies (a villa is classy whatever its size)
  function homeSqft(){ const F=FTpx();
    return layer.find('.room').filter(r=>r.getAttr('rtype')!=='balcony').reduce((t, r)=>{ const a=window.PlanEdit && PlanEdit.insideFt ? PlanEdit.insideFt(r) : [Math.max(0, r.width()/F-0.4), Math.max(0, r.height()/F-0.4)]; return t+a[0]*a[1]; }, 0); }
  function homeTheme(c){
    const villa=!!(window.SCFloors && SCFloors.many && SCFloors.many()), sq=homeSqft(), tier=villa ? TIERS[TIERS.length-1] : (TIERS.find(x=>sq<x.below) || TIERS[TIERS.length-1]);
    const list=tier.themes.map(themeOf).filter(Boolean); if(!list.length) return null;
    // picked by the home and the customer, so the homes of one plan are not all one look, and the same home the same
    const key=`${window.SC_PLAN_ID || (window.SC_PLAN||{}).id || ''}|${(c && (c.id || c.name)) || ''}`;
    let h=2166136261; for(const ch of key) h=Math.imul(h^ch.charCodeAt(0), 16777619);
    return list[(h>>>0)%list.length];
  }
  function home(c){
    if(!c || typeof layer==='undefined') return null; const s=c.signals=c.signals || {};
    if(s.theme===false) return null;
    if(s.theme && s.themeFrom!=='home') return themeOf(s.theme);                       // the brief's own theme (v4 sends its story whole)
    // a home's pick is made again with each design (another plan is another size): what it filled in last time comes out first
    const F=s.themeFill || {}, d=Object.assign({}, s.decor);
    if(s.themeFrom==='home'){ if(F.bedLines) delete s.bedLines; ['paint', 'accentPaint', 'rug'].forEach(k=>{ if(F[k]) delete d[k]; });
      if(F.curtains && d.curtainLook){ d.curtainLook=Object.assign({}, d.curtainLook); F.curtains.forEach(k=>delete d.curtainLook[k]); }
      if(F.liked) s.liked=(s.liked||[]).filter(x=>!F.liked.includes(x)); }
    const t=homeTheme(c); if(!t){ delete s.theme; delete s.themeFrom; delete s.themeFill; s.decor=d; return null; }
    const fill={}, W=t.walls;
    s.theme=t.id; s.themeFrom='home';
    if(!(Array.isArray(s.bedLines) && s.bedLines.length) && t.beds){ s.bedLines=t.beds.slice(); fill.bedLines=true; }
    if(!d.paint){ d.paint={ living:W.body, dining:W.body, kitchen:W.body, bedrooms:[W.bed], study:W.body, dress:W.bed, '*':W.body }; fill.paint=true; }
    if(!d.accentPaint){ d.accentPaint={ living:W.accent, dining:W.accent, bedrooms:(t.bedAccents && t.bedAccents.length) ? t.bedAccents.slice() : [W.bedAccent] }; fill.accentPaint=true; }
    if(!d.rug){ d.rug={ living:t.rug, bed:t.rug }; fill.rug=true; }
    const cl=d.curtainLook=Object.assign({}, d.curtainLook), cf=[];
    if(!cl.living){ cl.living={ look:t.curtain.look, colour:t.curtain.colour }; cf.push('living'); }
    if(!cl.bed){ cl.bed={ look:'blackout', colour:darker(t.curtain.colour, 0.72) }; cf.push('bed'); }
    if(cf.length) fill.curtains=cf;
    // the theme's sofa, centre table and easy chair for the kinds they have not said yes to
    const furn=cat().furniture||[], fOf=code=>furn.find(x=>x.code===code);
    const kindOf=code=>{ const k=(String((fOf(code)||{}).category||'')+' '+code).toLowerCase();
      return /sofa/.test(k) ? 'sofa' : /coffee|centre|lf-ct-/.test(k) ? 'coffee' : (/chair/.test(k) && !/office|dining|desk/.test(k)) ? 'chair' : null; };
    const have=new Set((s.liked||[]).map(kindOf).filter(Boolean)), add=[];
    [[sofaOf(t), 'sofa'], [t.coffee, 'coffee'], [t.chair, 'chair']].forEach(([code, k])=>{ const f=code && fOf(code); if(f && !f.closed && !have.has(k)) add.push(code); });
    if(add.length){ s.liked=[...(s.liked||[]), ...add]; fill.liked=add; }
    s.decor=d; s.themeFill=fill;
    return t;
  }
  function dressHome(s){
    const t=s && s.theme && themeOf(s.theme); if(!t || typeof layer==='undefined') return null;
    const did=[], st=s.styles||{}, named=k=>{ const v=st[k]; return typeof v==='string' ? !!v : !!(v && Object.keys(v).length); };
    const sp=space(); if(sp) try{ dining(t, sp, did); }catch(e){ console.warn('[themes] dining', e); }
    const S=window.SCStyles||{}, roleIn=(fam, g)=>S.roleIn ? S.roleIn(fam, g) : null, kRole=g=>S.roleOf ? S.roleOf(g) : null;
    const units=layer.find('.modular').filter(g=>{ const d=defOf(g); return d && d.hl && d.d2!=='hlslab' && !['hob', 'sink', 'chimney', 'hlcurtain'].includes(d.d2); });
    const go=(code, target, list)=>{ if(!code || !list.length || !window.SCFinishes || !SCFinishes.paint) return false; const r=SCFinishes.paint(code, target, { quiet:true, units:list }); return !!(r && r.count); };
    const C=t.cabinets||{};
    if(!named('kitchen') && units.some(g=>kRole(g))){
      if(t.counter && S.apply) try{ S.apply(t.counter, { quiet:true }); }catch(e){}
      if([['base', C.base], ['wall', C.wall], ['tall', C.tall || C.base], ['loft', C.wall]].map(([p, code])=>go(code, p, units.filter(g=>kRole(g)===p))).some(Boolean)) did.push(`Kitchen: ${t.name}`);
    }
    if(!named('wardrobe') && Array.isArray(t.bedrooms) && t.bedrooms.length){
      const W=t.bedrooms.map(([a, b])=>({ shutter:a, loft:b || a })), before=Math.max(0, Math.floor(+s.bedroomsBefore||0));
      const P=(typeof currentParams!=='undefined' && currentParams) || {}, own=((P.styles||{}).wardrobe)||{};     // a kids room's own style stays
      const beds=layer.find('.room').filter(r=>r.getAttr('rtype')==='bed').sort((a, b)=>b.width()*b.height()-a.width()*a.height());
      let n=0;
      beds.forEach((r, i)=>{ if(own[r.getAttr('roomLabel')||'']) return; const w=W[(i+before)%W.length];
        const mine=units.filter(g=>{ const rm=roomOf(g); return rm===r || (rm && rm.getAttr('rtype')==='dress' && typeof dressBedroom==='function' && dressBedroom(rm)===r); });
        if([go(w.shutter, 'wardrobes', mine.filter(g=>roleIn('wardrobe', g)==='shutter')), go(w.loft, 'wardrobeLofts', mine.filter(g=>roleIn('wardrobe', g)==='loft'))].some(Boolean)) n++; });
      if(n) did.push(`Wardrobes: ${n} bedroom${n>1 ? 's' : ''}, each its own`);
    }
    if(!named('tv')){
      const tv=units.filter(g=>roleIn('tv', g)), panels=tv.filter(g=>/Panel$|panel|fluted/i.test(roleOf(g)));
      if([go(C.tv, 'tv', tv.filter(g=>!panels.includes(g))), go(C.tvPanel, 'tv', panels)].some(Boolean)) did.push('TV wall: the theme\'s shades');
    }
    // the kitchen's and dressing rooms' walls, painted as a suggestion beside the quote (js/rules_complete.js story paints them)
    layer.find('.room').filter(r=>['kitchen', 'dress', 'study'].includes(r.getAttr('rtype')) && !(r.getAttr('services')||{}).painting)
      .forEach(r=>r.setAttr('optServices', Object.assign({}, r.getAttr('optServices')||{}, { painting:true })));
    return { theme:t.id, name:t.name, did };
  }
  // the first design takes the home's theme before anything is laid (this file loads after the rules, the budget fit and
  // the design check, so its theme is in the brief they all read)
  // a villa's floor (js/floors.js): the beds' lines, the wallpapers and the bedrooms its other floors have, so no two bedrooms
  // of one home share a line or a paper and the bedroom colours go on round the theme (as v4 for visitors sends them:
  // signals.usedBeds, usedPapers, bedroomsBefore; js/hl_reveal.js bedIdFor and js/rules_complete.js story read them)
  function otherFloors(s){
    const F=s.floorsFill || {}; Object.keys(F).forEach(k=>delete s[k]); delete s.floorsFill;
    if(!window.SCFloors || !SCFloors.many || !SCFloors.many() || !SCFloors.withAll) return;
    const mine=new Set([...layer.find('.room'), ...layer.find('.sku')]);
    const o=SCFloors.withAll(()=>({
      beds:layer.find('.sku').filter(n=>!mine.has(n) && typeof isBedSku==='function' && isBedSku(n.getAttr('skuId'))).map(n=>n.getAttr('skuId')),
      papers:layer.find('.room').filter(r=>!mine.has(r)).map(r=>r.getAttr('accent')).filter(a=>a && a.wallpaper && a.hl).map(a=>a.hl),
      bedrooms:layer.find('.room').filter(r=>!mine.has(r) && r.getAttr('rtype')==='bed').length }));
    const fill={};
    if(o.beds.length && !s.usedBeds){ s.usedBeds=o.beds; fill.usedBeds=1; }
    if(o.papers.length && !s.usedPapers){ s.usedPapers=o.papers; fill.usedPapers=1; }
    if(o.bedrooms && s.bedroomsBefore==null){ s.bedroomsBefore=o.bedrooms; fill.bedroomsBefore=1; }
    if(Object.keys(fill).length) s.floorsFill=fill;
  }
  if(typeof window.buildDesign==='function'){ const _b=window.buildDesign;
    window.buildDesign=function(){
      // (and every washroom's WC and shower area where no sheet was read for it, before the vanity is laid: js/hl_complete.js)
      try{ if(window.HL_ASSUME_FIXTURES) HL_ASSUME_FIXTURES(); }catch(e){ console.warn('[themes] washroom fixtures', e); }
      try{ if(typeof currentCustomer!=='undefined' && currentCustomer){ currentCustomer.signals=currentCustomer.signals||{}; otherFloors(currentCustomer.signals); home(currentCustomer); } }catch(e){ console.warn('[themes] home', e); }
      return _b.apply(this, arguments); }; }

  // the living room's paper, after its paints (js/rules_complete.js story): on the dining wall, the room's second feature where
  // the TV wall keeps its accent colour (PD, 22 Nov 2026)
  function livingPaper(id){ const t=themeOf(id); if(!t || typeof layer==='undefined') return null; const sp=space(); if(!sp) return null; const did=[]; accent(t, sp, did); return { did }; }
  window.SCLivingThemes = { derive, livingPaper, list:()=>THEMES.map(t=>({ id:t.id, name:t.name })), brief, dress, tvWall:tvWallOnly, tvWallWidths, theme:themeOf, tiers:TIERS, home, dressHome };
})();
