/* ===================== js/room_styles.js =====================
   Room styles (PD, 23 Nov 2026: "Instead of having free modules to place somewhere, we need to come up with the most
   beautiful, elegant 15 styles for each type of room and build in a feature for enabling that style in a particular
   bedroom in the given space that's available ... less is more"). A room style is a finished room, named, drawn from one
   of HomeLane's own room designs: its hero piece (the bed; the sofa and its set), its built-ins' shades (the wardrobe's
   shutters and loft; the TV wall), the paint and the feature wall, the rug and the curtains. A brief names a room's style
   by the room's label (signals.roomStyles: { 'M. Bedroom': 'bed-grey-quilted', 'Living': 'liv-neutral' }); the design is
   then built as any first design is, the room laid by the space rules in the space it has, and the style steers it:
     before the build   the room's paint, feature colour and curtains go into the brief by its label (js/rules_complete.js
                        story and curtains read them); a living style becomes the home's theme with the living keys
                        replaced (its TV wall, sofa set, tables, dining, feature and paper: js/living_themes.js), so the
                        kitchen and the wardrobes keep the home's theme; its sofa, centre table and easy chair are kept
                        as said (signals.ownLiked)
     the bed            the style's line, at the size the room takes (js/hl_reveal.js HL_BED_KIND), in the fabric nearest
                        the style's colour: the reveal lays it, fits it and dresses its bedsides as any bed
     after the build    the room's wardrobe shutters and loft in the style's shades, its rug in the style's colour;
                        before the budget fit (this file loads before js/budget_fit.js), so a styled home still lands on
                        its budget
   PD's plan, step 2 (23 Nov 2026: "first select the 20 styles and just then piece together almost a preset-like structure"):
   twenty drafts a room type over one small piece library (below), for PD to keep fifteen of each.
   SCRoomStyles.list(kind)   the styles ('living', 'bed', 'kitchen', or 'master', 'bedroom', 'kids'): [{ id, kind, for, name, from, words }]
   SCRoomStyles.style(id)    one style, as data
   SCRoomStyles.kindOf(room) the style kind a room takes, or null */
(function(){
  // ---------------------------------------------------------------- the piece library (PD, 23 Nov 2026: "less is more")
  // Every style is a preset over these few pieces: seven bed lines and two kids' beds, eight sofa lines, four centre
  // tables, four easy chairs, four dining sets, eight TV walls. A piece's colour (a bed's or a sofa's fabric) is the
  // style's; the piece is the library's.
  // (Apex is not yet real in 3D: 3D Studio dresses it about 280 mm too wide, so no style uses it until that is fixed)
  const BEDS = { bruno:'BRUNO', gemma:'GEMMA', stella:'STELLA', halo:'HALO', apex:'APEX', oaklyn:'OAKLYN', lynora:'LYNORA',
    // kids' singles (HomeLane Store, Alex Daisy): an exact piece, no line
    boston:{ code:'HLS-FUR-0096-000035-000' }, texas:{ code:'HLS-FUR-0096-000118-000' } };
  const SOFAS = { zenith:'HL-SOFA-ZENITH-3S', chester:'HL-SOFA-ROYAL-CHESTER-3S', regal:'HL-SOFA-REGAL-3S', verdant:'HL-SOFA-VERDANT-3S',
    elara:'HL-SOFA-ELARA-3S', siena:'HL-SOFA-SIENA-3S', sereno:'HL-SOFA-SERENO-3S', novara:'HL-SOFA-NOVARA-3S' };
  const TABLES = { marble:'LF-CT-ROUND-MARBLE', walnut:'LF-CT-WALNUT', nest:'LF-CT-NEST-MARBLE', glass:'LF-CT-TRESTLE-GLASS', onyx:'LF-CT-NEST-ROUND-ONYX', honey:'HLS-FUR-0091-000000-000' };
  const CHAIRS = { barrel:'LF-CHAIR-BARREL', lounge:'LF-CHAIR-LOUNGE', swivel:'LF-CHAIR-SWIVEL', rust:'HLS-FUR-0111-000190-000' };
  const DINING = { wood:{ 2:'LF-DIN-2', 4:'LF-DIN-4-ROUND-WOOD', 6:'LF-DIN-6' }, marble:{ 2:'LF-DIN-2', 4:'LF-DIN-4-ROUND-MARBLE', 6:'LF-DIN-6' },
    bench:{ 2:'LF-DIN-2', 4:'LF-DIN-4-MARBLE-BENCH', 6:'LF-DIN-6' }, cross:{ 2:'LF-DIN-2', 4:'LF-DIN-4', 6:'LF-DIN-6-WOOD' } };
  // a TV wall: its preset (made ahead in width bands, the widest the wall takes; the narrower ones after it) and its look
  const SMALL = ['PRE-FES-SWPTV46-LF-2', 'PRE-FES-SWPTV46-LF'];
  const TVWALLS = { glass:['PRE-TVWALL-GLASS-2100', 'PRE-FES-LINEA-LF', ...SMALL], beaded:['PRE-TVWALL-BEADED-2600', 'PRE-C-FEB-FLORET-LF-2', ...SMALL],
    linea:['PRE-FES-LINEA-LF', ...SMALL], floret:['PRE-C-FEB-FLORET-LF-2', 'PRE-FEB-C-OVALIS-LF', ...SMALL], ovalis:['PRE-FEB-C-OVALIS-LF', 'PRE-FEB-SWPTV46-LF', ...SMALL],
    feb:['PRE-FEB-SWPTV46-LF', ...SMALL] };
  const FEATURE = { wood:(f)=>({ look:'wood', panel:'cfs-ls-hg-rt-pu-585', fluted:f||'laminate-natural-oak', metal:'#b08d57' }),
    frame:(f, paper)=>({ look:'frame', paper, panel:'cfs-ls-hg-rt-pu-585', fluted:f||'laminate-natural-oak', metal:'#b08d57' }),
    grid:(f)=>({ look:'grid', panel:'cfs-ls-hg-rt-pu-585', fluted:f||'laminate-dark-walnut', metal:'#c9a45c' }),
    marble:(f)=>({ look:'marble', panel:'cfs-ls-hg-rt-pu-585', fluted:f||'laminate-natural-oak', metal:'#9aa3a8' }) };

  // a living and dining style: its sofa line in one fabric, centre table, chair, dining, TV wall (its units' and panels'
  // shades and look), feature, paint (body, accent), a paper on the dining wall, rug, curtains
  const liv = (id, name, from, words, o) => ({ id, kind:'living', name, from, words, theme:{
    presets:TVWALLS[o.tv[0]], tvLook:o.tv[3] || 'ts_tv_flex', sofa:SOFAS[o.sofa[0]], sofaFabric:o.sofa[1], coffee:TABLES[o.table], chair:CHAIRS[o.chair], side:'HLS-FUR-0103-000439-000',
    living:{ fabrics:[o.sofa[1]], wood:o.wood || '#8a6a4a', tops:o.tops || ['wood', 'stone'] }, feature:o.feature, dining:DINING[o.dining], glass:o.glass || 'T1AGS-S', crockery:o.crockery || 'low',
    tv:o.tv[1], tvPanel:o.tv[2], walls:{ body:o.walls[0], accent:o.walls[1] }, wallpaper:o.paper ? { code:o.paper, wall:'dining' } : null, rug:o.rug, curtain:{ look:o.curtain[0], colour:o.curtain[1] } } });
  // a bedroom style: its bed (a line in the fabric nearest a colour, or an exact piece), wardrobe [shutters, loft], paint
  // (body, the wall behind the bed), rug, curtains; for: master, bedroom (a second or guest room) or kids
  const bed = (id, forRoom, name, from, words, o) => ({ id, kind:'bed', for:forRoom, name, from, words,
    bed:typeof BEDS[o.bed[0]]==='object' ? Object.assign({}, BEDS[o.bed[0]]) : { line:BEDS[o.bed[0]], hex:o.bed[1] || null },
    wardrobe:o.wardrobe, walls:{ body:o.walls[0], accent:o.walls[1] }, rug:o.rug, curtain:{ look:o.curtain[0], colour:o.curtain[1] } });
  // a kitchen style: the catalogue's HomeLane kitchen style (its worktop, splash and fronts), its fronts changed where a
  // design had white (never laid: PD, 15 Oct 2026)
  const kit = (id, name, from, words, ks, fronts) => ({ id, kind:'kitchen', name, from, words, ks, fronts:fronts || null });
  // a kitchen built as one of the five looks from PD's boards (js/kitchen_build.js, 11 Dec 2026): its fronts, counter and
  // backsplash, glass units, chimney, sink and upper tier made on the design as real lines
  const built = (id, name, from, words, look) => ({ id, kind:'kitchen', name, from, words, ks:null, fronts:null, look });

  const HL = c => `HomeLane design ${c}`;
  const STYLES = [
    // ------------------------------------------------ living and dining (20): HomeLane's living rooms, two of our themes
    liv('liv-teal', 'Teal and beige', HL('Teal Treasures, HLKT00000838'), ['teal', 'green', 'bold'], { sofa:['zenith', 'velvet_camel_beige'], table:'marble', chair:'barrel', dining:'marble', tv:['linea', 'laminate-meadow-green', 'cfs-pu-18-matt-t-260-30-20', 'ts_tv_calypso'], feature:FEATURE.marble(), walls:['paint-sand-beige', 'paint-deep-teal'], paper:'HLS-APP-0703-000143-000', rug:'#9a3b2e', curtain:['sheer', '#d8d0c2'], tops:['marble', 'stone'] }),
    liv('liv-wood-brick', 'Wood and brick', HL('Wood and Bricks, HLKT00000800'), ['industrial', 'brick', 'grey'], { sofa:['elara', 'jb_ash'], table:'walnut', chair:'lounge', dining:'cross', tv:['linea', 'laminate-dark-walnut', 'cfs-pu-18-matt-t-190-30-20'], feature:FEATURE.wood('laminate-dark-walnut'), walls:['paint-greige', 'paint-terracotta'], paper:'HLS-APP-0703-000234-000', rug:'#5c5a57', curtain:['pleat', '#6d6a66'], wood:'#5f4233' }),
    liv('liv-neutral', 'Neutral oak', HL('Neutral Wonder, HLKT00000797'), ['neutral', 'grey', 'oak'], { sofa:['zenith', 'velvet_grey'], table:'honey', chair:'barrel', dining:'wood', tv:['glass', 'laminate-natural-oak', 'cfs-pu-18-matt-t-1019'], feature:FEATURE.wood(), walls:['paint-greige', 'paint-sand-beige'], rug:'#cfc6b8', curtain:['sheer', '#e0d8cc'], wood:'#c49a6c', tops:['wood'] }),
    liv('liv-retro', 'Retro yellow', HL('Retro Revival, HLKT00000840'), ['retro', 'yellow', 'playful'], { sofa:['elara', 'napoli_daffodil'], table:'walnut', chair:'lounge', dining:'cross', tv:['feb', 'laminate-warm-teak', 'cfs-pu-18-matt-t-080-80-70', 'ts_tv_attis'], feature:FEATURE.frame('laminate-warm-teak', 'WP-LNC-VINTAGE-OLIVE'), walls:['paint-sage-green', 'paint-mustard-ochre'], rug:'#2f3d55', curtain:['pleat', '#b07a3c'], wood:'#85593a', tops:['wood'] }),
    liv('liv-jungle', 'Green jungle', HL('Bohemian Jungle, HLKT00000830'), ['green', 'bohemian', 'plants'], { sofa:['siena', 'jb_ash'], table:'glass', chair:'rust', dining:'wood', tv:['ovalis', 'laminate-natural-oak', 'cfs-pu-18-matt-t-150-80-20', 'ts_tv_tinge_of_earth'], feature:FEATURE.wood(), walls:['paint-sage-green', 'paint-olive'], paper:'WP-LNC-KANAN-DARK-GREEN', rug:'#9a3b2e', curtain:['pleat', '#c9b994'] }),
    liv('liv-sunshine', 'Urban sunshine', HL('Urban Sunshine, HLKT00000829'), ['scandi', 'yellow', 'graphic'], { sofa:['zenith', 'mustard'], table:'nest', chair:'swivel', dining:'wood', tv:['linea', 'laminate-natural-oak', 'cfs-pu-18-matt-t-1019'], feature:FEATURE.frame('laminate-natural-oak', 'WP-ART-ELDOREDO-EL21004'), walls:['paint-greige', 'paint-charcoal'], rug:'#4a4b4f', curtain:['sheer', '#d8d0c2'], wood:'#c49a6c' }),
    liv('liv-mediterranean', 'Blue and canary', HL('Mediterranean Escape, HLKT00000828'), ['blue', 'yellow', 'classic'], { sofa:['chester', 'mustard'], table:'glass', chair:'swivel', dining:'marble', tv:['beaded', 'laminate-imperial-blue', 'high-gloss-navy-blue', 'ts_tv_aphrodite'], feature:FEATURE.grid('laminate-dark-walnut'), walls:['paint-powder-blue', 'paint-midnight-blue'], rug:'#2f3d55', curtain:['pleat', '#c9d3db'], tops:['marble', 'glass'] }),
    liv('liv-opulence', 'Scarlet velvet', HL('Artsy Opulence, HLKT00000827'), ['luxe', 'red', 'velvet'], { sofa:['chester', 'velvet_berry_wine'], table:'glass', chair:'barrel', dining:'bench', tv:['floret', 'laminate-dark-walnut', 'cfs-pu-18-matt-t-3016', 'ts_tv_grand_millennial'], feature:FEATURE.grid(), walls:['paint-warm-taupe', 'paint-dusty-rose'], paper:'HLS-APP-0152-002191-000', rug:'#7a2e24', curtain:['pleat', '#8a7d6b'], wood:'#5f4233', tops:['marble', 'glass'] }),
    liv('liv-oasis', 'Mid-century sage', HL('Modern Oasis, HLKT00000826'), ['mid-century', 'sage', 'calm'], { sofa:['verdant', 'pastel_green'], table:'marble', chair:'lounge', dining:'wood', tv:['glass', 'laminate-natural-oak', 'cfs-pu-18-matt-t-150-80-20'], feature:FEATURE.wood(), walls:['paint-greige', 'paint-sage-green'], rug:'#a9b49c', curtain:['sheer', '#d8d0c2'] }),
    liv('liv-robin', 'Robin blue velvet', HL('Curvaceously Yours, HLKT00000801'), ['blue', 'soft', 'curved'], { sofa:['regal', 'azure_blue'], table:'onyx', chair:'barrel', dining:'marble', tv:['ovalis', 'laminate-warm-teak', 'cfs-pu-18-matt-t-260-30-20', 'ts_tv_calypso'], feature:FEATURE.marble('laminate-warm-teak'), walls:['paint-sand-beige', 'paint-powder-blue'], rug:'#c9c2b8', curtain:['sheer', '#d8d0c2'], tops:['marble', 'stone'] }),
    liv('liv-emerald', 'Emerald and grey', HL('Contemporary and Bright, HLKT00000795'), ['green', 'grey', 'fresh'], { sofa:['zenith', 'velvet_emerald_green'], table:'nest', chair:'barrel', dining:'wood', tv:['linea', 'laminate-natural-oak', 'cfs-pu-18-matt-t-1019'], feature:FEATURE.wood(), walls:['paint-soft-grey', 'paint-sage-green'], rug:'#8a8f99', curtain:['sheer', '#d8d0c2'] }),
    liv('liv-rustic', 'Rustic jute', HL('Perfect Flaws Rustic, HLKT00000794'), ['rustic', 'natural', 'jute'], { sofa:['siena', 'napoli_dovetail'], table:'walnut', chair:'lounge', dining:'cross', tv:['feb', 'laminate-warm-teak', 'cfs-pu-18-matt-t-3022', 'ts_tv_rhea'], feature:FEATURE.frame('laminate-warm-teak', 'HLS-APP-0152-002186-000'), walls:['paint-sand-beige', 'paint-terracotta'], rug:'#b9a27a', curtain:['pleat', '#c9a27a'], wood:'#85593a' }),
    liv('liv-grey-matters', 'Leather and marble', HL('Grey Matters, HLKT00000793'), ['luxe', 'leather', 'marble'], { sofa:['regal', 'tan_brown_pu'], table:'nest', chair:'swivel', dining:'marble', tv:['glass', 'laminate-dark-walnut', 'laminate-nero-marble', 'ts_tv_grey_matter'], feature:FEATURE.marble('laminate-dark-walnut'), walls:['paint-greige', 'paint-charcoal'], rug:'#5c5a57', curtain:['pleat', '#6d6a66'], wood:'#3a2823', tops:['marble', 'glass'] }),
    liv('liv-scandi', 'Scandi blush', HL('Scandinavian and Chic, HLKT00000791'), ['scandi', 'grey', 'blush'], { sofa:['elara', 'napoli_trout'], table:'honey', chair:'barrel', dining:'wood', tv:['linea', 'laminate-natural-oak', 'cfs-pu-18-matt-t-1019'], feature:FEATURE.wood(), walls:['paint-soft-grey', 'paint-dusty-rose'], rug:'#b9b4ae', curtain:['sheer', '#e0d8cc'], wood:'#c49a6c', tops:['wood'] }),
    liv('liv-red-grey', 'Red and grey', HL("It's All About Grey Matter, HLKT00000763"), ['grey', 'red', 'modern'], { sofa:['zenith', 'velvet_grey'], table:'glass', chair:'rust', dining:'marble', tv:['glass', 'laminate-dark-walnut', 'cfs-pu-18-matt-t-190-30-20', 'ts_tv_grey_matter'], feature:FEATURE.marble('laminate-dark-walnut'), walls:['paint-greige', 'paint-terracotta'], paper:'HLS-APP-0152-003021-001', rug:'#7a2e24', curtain:['pleat', '#6d6a66'], tops:['marble', 'glass'] }),
    liv('liv-millennial', 'Grand millennial', HL('The Grand Millennial Style, HLKT00000762'), ['classic', 'brown', 'green'], { sofa:['chester', 'chocolate'], table:'walnut', chair:'barrel', dining:'cross', tv:['floret', 'laminate-warm-teak', 'cfs-pu-18-matt-t-3016', 'ts_tv_grand_millennial'], feature:FEATURE.grid('laminate-warm-teak'), walls:['paint-sand-beige', 'paint-olive'], paper:'HLS-APP-0703-000184-000', rug:'#5f6b4a', curtain:['pleat', '#8e5a3c'], wood:'#5f4233', crockery:'tall' }),
    liv('liv-earth', 'A tinge of earth', HL('A Tinge of Earth, HLKT00000761'), ['earthy', 'beige', 'rattan'], { sofa:['elara', 'magic_mesa_biege'], table:'glass', chair:'barrel', dining:'wood', tv:['feb', 'laminate-warm-teak', 'cfs-pu-18-matt-t-3022', 'ts_tv_tinge_of_earth'], feature:FEATURE.frame('laminate-warm-teak', 'HLS-APP-0703-000003-000'), walls:['paint-sand-beige', 'paint-warm-taupe'], rug:'#b9a27a', curtain:['sheer', '#d8c8ae'], wood:'#85593a', crockery:'tall' }),
    liv('liv-contrast', 'Charcoal contrast', HL('Chic Contrast, HLKT00000841'), ['monochrome', 'charcoal', 'modern'], { sofa:['zenith', 'ash_grey'], table:'nest', chair:'lounge', dining:'marble', tv:['linea', 'laminate-matte-black', 'cfs-pu-18-matt-t-190-30-20', 'ts_tv_flex'], feature:FEATURE.wood('laminate-dark-walnut'), walls:['paint-soft-grey', 'paint-charcoal'], rug:'#4a4b4f', curtain:['pleat', '#6d6a66'], wood:'#3a2823', tops:['marble', 'stone'] }),
    liv('liv-heritage', 'South Indian heritage', 'Our South Indian heritage theme', ['indian', 'teak', 'traditional'], { sofa:['chester', 'velvet_mocha'], table:'walnut', chair:'barrel', dining:'cross', tv:['beaded', 'laminate-warm-teak', 'cfs-pu-18-matt-t-3016', 'ts_tv_aphrodite'], feature:FEATURE.grid('laminate-dark-walnut'), walls:['paint-warm-taupe', 'paint-terracotta'], paper:'HLS-APP-0152-002186-000', rug:'#7a2e24', curtain:['pleat', '#8e5a3c'], wood:'#5f4233', crockery:'tall' }),
    liv('liv-coastal', 'Coastal Goan', 'Our coastal Goan theme', ['coastal', 'blue', 'breezy'], { sofa:['zenith', 'azure_blue'], table:'marble', chair:'swivel', dining:'wood', tv:['linea', 'laminate-natural-oak', 'cfs-pu-18-matt-t-260-30-20', 'ts_tv_calypso'], feature:FEATURE.marble(), walls:['paint-powder-blue', 'paint-deep-teal'], paper:'WP-ART-ELDOREDO-EL21004', rug:'#7e9bb5', curtain:['sheer', '#c9d3db'], wood:'#c49a6c' }),

    // ------------------------------------------------ master bedrooms (20): HomeLane's bedrooms and wardrobe designs
    bed('mb-beige-brick', 'master', 'Beige and brick', HL('Boisterously Beige, HLKT00000779'), ['warm', 'wood', 'earthy'], { bed:['oaklyn'], wardrobe:['laminate-warm-teak', 'laminate-dark-walnut'], walls:['paint-sand-beige', 'paint-terracotta'], rug:'#c9b79c', curtain:['pleat', '#d8c8ae'] }),
    bed('mb-bohemian', 'master', 'Bright bohemian', HL('Bright and Bohemian, HLKT00000778'), ['bohemian', 'natural', 'jute'], { bed:['halo', '#a68274'], wardrobe:['laminate-natural-oak', 'laminate-wenge'], walls:['paint-sand-beige', 'paint-mustard-ochre'], rug:'#b9a27a', curtain:['pleat', '#c9a27a'] }),
    bed('mb-minimal', 'master', 'Minimal modern', HL('Minimally Modern, HLKT00000777'), ['minimal', 'grey', 'black'], { bed:['gemma', '#4e4e4e'], wardrobe:['laminate-ash-grey', 'laminate-dark-walnut'], walls:['paint-soft-grey', 'paint-charcoal'], rug:'#8a8f99', curtain:['sheer', '#cfcdc8'] }),
    bed('mb-wainscot', 'master', 'Wainscot beige', HL('Spectacularly Beige, HLKT00000776'), ['beige', 'wood', 'soft'], { bed:['stella', '#b7aa97'], wardrobe:['cfs-lf-su-rt-1177', 'laminate-rustic-beige-wood'], walls:['paint-sand-beige', 'paint-warm-taupe'], rug:'#cfc6b8', curtain:['sheer', '#e0d8cc'] }),
    bed('mb-browns', 'master', 'Browns and cream', HL('A Tryst With Browns, HLKT00000773'), ['brown', 'dark', 'luxe'], { bed:['gemma', '#443723'], wardrobe:['high-gloss-champagne', 'laminate-dark-walnut'], walls:['paint-sand-beige', 'paint-charcoal'], rug:'#6b5040', curtain:['blackout', '#8a7a68'] }),
    bed('mb-grey-quilted', 'master', 'Grey quilted', HL('Grey-t Expectations, HLKT00000770'), ['grey', 'calm', 'quilted'], { bed:['bruno', '#75716e'], wardrobe:['laminate-ash-grey', 'laminate-natural-oak'], walls:['paint-greige', 'paint-charcoal'], rug:'#8a8f99', curtain:['eyelet', '#9a9a94'] }),
    bed('mb-oak-wenge', 'master', 'Lights and shadows', HL('wardrobe Lights and Shadows, HLKT00000714'), ['oak', 'wenge', 'warm'], { bed:['lynora'], wardrobe:['laminate-natural-oak', 'laminate-wenge'], walls:['paint-warm-taupe', 'paint-sage-green'], rug:'#b9a27a', curtain:['pleat', '#c9b994'] }),
    bed('mb-black-beige', 'master', 'Black and beige', HL('wardrobe Black and Beige, HLKT00000725'), ['black', 'beige', 'bold'], { bed:['gemma', '#313131'], wardrobe:['laminate-matte-black', 'laminate-rustic-beige-wood'], walls:['paint-sand-beige', 'paint-charcoal'], rug:'#c9b79c', curtain:['blackout', '#6d6a66'] }),
    bed('mb-charcoal-wood', 'master', 'Charcoal and wood', HL('wardrobe Charcoal and Wood, HLKT00000720'), ['charcoal', 'wood', 'modern'], { bed:['bruno', '#4e4e4e'], wardrobe:['laminate-ash-grey', 'laminate-natural-oak'], walls:['paint-greige', 'paint-midnight-blue'], rug:'#5c5a57', curtain:['pleat', '#6d6a66'] }),
    bed('mb-chocolate', 'master', 'Chocolate and ivory', HL('wardrobe Chocolate Brown, HLKT00000718'), ['brown', 'ivory', 'classic'], { bed:['stella', '#433b36'], wardrobe:['cfs-pu-18-matt-t-8028', 'cfs-pu-18-matt-t-1015'], walls:['paint-sand-beige', 'paint-terracotta'], rug:'#6b5040', curtain:['pleat', '#8e5a3c'] }),
    bed('mb-olive', 'master', 'Olive grove', HL('wardrobe Olive, HLKT00000717'), ['olive', 'green', 'earthy'], { bed:['halo', '#928e84'], wardrobe:['cfs-lf-hg-rt-1166', 'laminate-olive'], walls:['paint-greige', 'paint-olive'], rug:'#a9b49c', curtain:['pleat', '#c9b994'] }),
    bed('mb-cyan', 'master', 'Cyan and grey', HL('wardrobe Cyan Blue and Grey, HLKT00000724'), ['cyan', 'grey', 'fresh'], { bed:['gemma', '#586767'], wardrobe:['laminate-petrol-teal', 'laminate-ash-grey'], walls:['paint-soft-grey', 'paint-deep-teal'], rug:'#7e9bb5', curtain:['sheer', '#c9d3db'] }),
    bed('mb-blue', 'master', 'Multi-tone blue', HL('wardrobe Multi-tone Blue, HLKT00000721'), ['blue', 'navy', 'calm'], { bed:['stella', '#1b2531'], wardrobe:['laminate-imperial-blue', 'cfs-pu-18-matt-t-5012'], walls:['paint-powder-blue', 'paint-midnight-blue'], rug:'#2f3d55', curtain:['blackout', '#8a96a3'] }),
    bed('mb-sunshine', 'master', 'Grey sunshine', HL('wardrobe Grey Sunshine, HLKT00000710'), ['grey', 'yellow', 'bright'], { bed:['apex', '#7e858b'], wardrobe:['cfs-lf-hg-rt-1104', 'high-gloss-chrome-yellow'], walls:['paint-soft-grey', 'paint-mustard-ochre'], rug:'#8a8f99', curtain:['eyelet', '#c9b994'] }),
    bed('mb-mauve', 'master', 'Mauve multi-tone', HL('wardrobe Mauve Multi-tone, HLKT00000722'), ['mauve', 'pink', 'soft'], { bed:['halo', '#a68274'], wardrobe:['cfs-pu-18-hgl-t-4004', 'laminate-blush-pink'], walls:['paint-greige', 'paint-dusty-rose'], rug:'#c9b0a8', curtain:['sheer', '#d6c4be'] }),
    bed('mb-rose', 'master', 'Dusty rose', HL('wardrobe Dusty Rose, HLKT00000716'), ['rose', 'blush', 'soft'], { bed:['bruno', '#a68274'], wardrobe:['laminate-blush-pink', 'laminate-blush-pink'], walls:['paint-sand-beige', 'paint-dusty-rose'], rug:'#c9b0a8', curtain:['pleat', '#d6c4be'] }),
    bed('mb-desert', 'master', 'Desert sun', HL('wardrobe Desert Sun, HLKT00000713'), ['olive', 'walnut', 'warm'], { bed:['oaklyn'], wardrobe:['laminate-olive', 'laminate-dark-walnut'], walls:['paint-sand-beige', 'paint-mustard-ochre'], rug:'#b5654a', curtain:['pleat', '#c9a27a'] }),
    bed('mb-teak-mustard', 'master', 'Teak and mustard', 'Our retro mid-century theme', ['retro', 'teak', 'mustard'], { bed:['apex', '#906b37'], wardrobe:['laminate-warm-teak', 'laminate-olive'], walls:['paint-sage-green', 'paint-mustard-ochre'], rug:'#c9a13b', curtain:['pleat', '#b07a3c'] }),
    bed('mb-heritage', 'master', 'Teak heritage', 'Our South Indian heritage theme', ['indian', 'teak', 'traditional'], { bed:['lynora'], wardrobe:['laminate-warm-teak', 'laminate-dark-walnut'], walls:['paint-warm-taupe', 'paint-terracotta'], rug:'#7a2e24', curtain:['pleat', '#8e5a3c'] }),
    bed('mb-japandi', 'master', 'Japandi calm', 'Our Japandi warm minimal theme', ['minimal', 'oak', 'calm'], { bed:['bruno', '#b7aa97'], wardrobe:['laminate-natural-oak', 'laminate-wenge'], walls:['paint-warm-taupe', 'paint-sage-green'], rug:'#cfc6b8', curtain:['sheer', '#d8d0c2'] }),

    // ------------------------------------------------ other bedrooms (20): guest and second rooms, and six kids' rooms
    bed('br-royal-welcome', 'bedroom', 'Royal welcome', HL('The Royal Welcome Guest Bedroom, HLKT00000772'), ['guest', 'blue', 'silk'], { bed:['halo', '#7e858b'], wardrobe:['laminate-imperial-blue', 'laminate-ash-grey'], walls:['paint-sand-beige', 'paint-powder-blue'], rug:'#b9a27a', curtain:['pleat', '#8a96a3'] }),
    bed('br-sage', 'bedroom', 'Sage and oak', 'Our modern Indian sage theme', ['sage', 'oak', 'calm'], { bed:['halo', '#928e84'], wardrobe:['laminate-natural-oak', 'laminate-wenge'], walls:['paint-sage-green', 'paint-olive'], rug:'#b9a27a', curtain:['pleat', '#c9b994'] }),
    bed('br-terracotta', 'bedroom', 'Earthy terracotta', 'Our earthy terracotta theme', ['earthy', 'terracotta', 'warm'], { bed:['gemma', '#906b37'], wardrobe:['cfs-pu-18-matt-t-8028', 'cfs-pu-18-matt-t-1015'], walls:['paint-dusty-rose', 'paint-terracotta'], rug:'#b5654a', curtain:['pleat', '#c9a27a'] }),
    bed('br-coastal', 'bedroom', 'Coastal blue', 'Our coastal Goan theme', ['coastal', 'blue', 'breezy'], { bed:['stella', '#3e85b0'], wardrobe:['laminate-natural-oak', 'laminate-wenge'], walls:['paint-powder-blue', 'paint-deep-teal'], rug:'#7e9bb5', curtain:['sheer', '#c9d3db'] }),
    bed('br-luxe-navy', 'bedroom', 'Navy luxe', 'Our contemporary luxe theme', ['luxe', 'navy', 'brass'], { bed:['stella', '#1b2531'], wardrobe:['laminate-imperial-blue', 'cfs-pu-18-matt-t-5012'], walls:['paint-warm-taupe', 'paint-midnight-blue'], rug:'#2f3d55', curtain:['blackout', '#8a7d6b'] }),
    bed('br-industrial', 'bedroom', 'Urban industrial', 'Our urban industrial theme', ['industrial', 'dark', 'concrete'], { bed:['bruno', '#313131'], wardrobe:['cfs-lf-su-rt-1177', 'laminate-rustic-beige-wood'], walls:['paint-greige', 'paint-charcoal'], rug:'#5c5a57', curtain:['pleat', '#6d6a66'] }),
    bed('br-olive-walnut', 'bedroom', 'Olive and walnut', 'Our retro theme, second bedroom', ['olive', 'walnut', 'retro'], { bed:['apex', '#906b37'], wardrobe:['laminate-olive', 'laminate-dark-walnut'], walls:['paint-sage-green', 'paint-olive'], rug:'#c9a13b', curtain:['pleat', '#b07a3c'] }),
    bed('br-textured', 'bedroom', 'Textured greige', 'Our Japandi theme, third bedroom', ['greige', 'texture', 'calm'], { bed:['stella', '#928e84'], wardrobe:['cfs-ls-su-s-1717sd', 'laminate-print-textured'], walls:['paint-greige', 'paint-dusty-rose'], rug:'#cfc6b8', curtain:['sheer', '#e0d8cc'] }),
    bed('br-yellow-grey', 'bedroom', 'Chrome and grey', 'Our contemporary luxe theme, second bedroom', ['grey', 'yellow', 'bright'], { bed:['gemma', '#75716e'], wardrobe:['cfs-lf-hg-rt-1104', 'high-gloss-chrome-yellow'], walls:['paint-soft-grey', 'paint-mustard-ochre'], rug:'#8a8f99', curtain:['eyelet', '#c9b994'] }),
    bed('br-ochre', 'bedroom', 'Ochre and teak', 'Our heritage theme, second bedroom', ['ochre', 'teak', 'warm'], { bed:['halo', '#906b37'], wardrobe:['laminate-warm-teak', 'laminate-dark-walnut'], walls:['paint-sand-beige', 'paint-mustard-ochre'], rug:'#b5654a', curtain:['pleat', '#c9a27a'] }),
    bed('br-teal', 'bedroom', 'Deep teal', 'Our coastal theme, second bedroom', ['teal', 'calm', 'deep'], { bed:['bruno', '#244247'], wardrobe:['laminate-petrol-teal', 'laminate-ash-grey'], walls:['paint-greige', 'paint-deep-teal'], rug:'#7e9bb5', curtain:['blackout', '#8a96a3'] }),
    bed('br-blush', 'bedroom', 'Blush and oak', 'Our coastal theme, first bedroom', ['blush', 'oak', 'soft'], { bed:['gemma', '#a68274'], wardrobe:['laminate-blush-pink', 'laminate-natural-oak'], walls:['paint-sand-beige', 'paint-dusty-rose'], rug:'#c9b0a8', curtain:['sheer', '#d6c4be'] }),
    bed('br-sheesham', 'bedroom', 'Sheesham classic', 'Our heritage theme, a sheesham bed', ['wood', 'classic', 'indian'], { bed:['lynora'], wardrobe:['laminate-natural-oak', 'laminate-wenge'], walls:['paint-warm-taupe', 'paint-olive'], rug:'#7a2e24', curtain:['pleat', '#8e5a3c'] }),
    bed('br-midnight', 'bedroom', 'Midnight calm', 'Our industrial theme, second bedroom', ['dark', 'blue', 'calm'], { bed:['stella', '#202c2c'], wardrobe:['laminate-ash-grey', 'laminate-dark-walnut'], walls:['paint-soft-grey', 'paint-midnight-blue'], rug:'#2f3d55', curtain:['blackout', '#6d6a66'] }),
    bed('kid-dino', 'kids', 'Dino explorer', HL("Dino Explorer Kids' Bedroom, HLKT00000859"), ['kids', 'green', 'adventure'], { bed:['texas'], wardrobe:['laminate-meadow-green', 'laminate-matte-black'], walls:['paint-sand-beige', 'paint-olive'], rug:'#a9b49c', curtain:['blackout', '#8a8a5c'] }),
    bed('kid-clouds', 'kids', 'Up in the clouds', HL("Up-in-the-Clouds Kids' Bedroom, HLKT00000858"), ['kids', 'blue', 'sky'], { bed:['boston'], wardrobe:['laminate-imperial-blue', 'laminate-natural-oak'], walls:['paint-powder-blue', 'paint-midnight-blue'], rug:'#b9cbd8', curtain:['blackout', '#8a96a3'] }),
    bed('kid-candy', 'kids', 'Candy cloud', HL("Candy Cloud Kids' Bedroom, HLKT00000857"), ['kids', 'pastel', 'rainbow'], { bed:['texas'], wardrobe:['laminate-blush-pink', 'laminate-natural-oak'], walls:['paint-sand-beige', 'paint-dusty-rose'], rug:'#d6aeaa', curtain:['blackout', '#d6c4be'] }),
    bed('kid-space', 'kids', 'Space explorer', HL("Space Explorer Kids' Bedroom, HLKT00000854"), ['kids', 'space', 'grey'], { bed:['boston'], wardrobe:['laminate-ash-grey', 'laminate-imperial-blue'], walls:['paint-greige', 'paint-midnight-blue'], rug:'#5c5a57', curtain:['blackout', '#6d6a66'] }),
    bed('kid-pastels', 'kids', 'Peppy pastels', HL("Peppy Pastels Kids' Bedroom, HLKT00000853"), ['kids', 'green', 'pink'], { bed:['texas'], wardrobe:['cfs-lf-hg-rt-1166', 'laminate-blush-pink'], walls:['paint-sage-green', 'paint-dusty-rose'], rug:'#c9b0a8', curtain:['blackout', '#c9b994'] }),
    bed('kid-cloud-nine', 'kids', 'Cloud nine', HL("Cloud Nine Kids' Bedroom, HLKT00000852"), ['kids', 'beige', 'books'], { bed:['boston'], wardrobe:['laminate-natural-oak', 'laminate-wenge'], walls:['paint-sand-beige', 'paint-sage-green'], rug:'#b9a27a', curtain:['blackout', '#c9b994'] }),

    // ------------------------------------------------ kitchens (21): HomeLane's kitchen designs (the catalogue's styles), then the five built from PD's boards
    kit('k-imperial', 'Imperial blue and oak', HL('Imperial Blue kitchen'), ['blue', 'oak'], 'ks_imperial_blue', { tall:'laminate-imperial-blue' }),
    kit('k-meadow', 'Meadow green and oak', HL('Green Meadow kitchen'), ['green', 'oak'], 'ks_green_meadow'),
    kit('k-phoenix', 'Black and wine', HL('Dark Phoenix kitchen'), ['black', 'wine'], 'ks_dark_phoenix'),
    kit('k-moody', 'Teak and matte black', HL('Moody Modish kitchen'), ['teak', 'black'], 'ks_moody_modish'),
    kit('k-industrial', 'Rust, pebble and nero', HL('Industrial Edge kitchen'), ['rust', 'grey'], 'ks_industrial_edge'),
    kit('k-eclectic', 'Chrome yellow and petrol teal', HL('Eclectic Beauty kitchen'), ['yellow', 'teal'], 'ks_eclectic_beauty'),
    kit('k-passion', 'Blackcurrant and champagne', HL('Passion Flower kitchen'), ['berry', 'champagne'], 'ks_passion_flower'),
    kit('k-sky', 'Sky blue', HL('Sky Blue kitchen'), ['blue', 'light'], 'ks_sky_blue'),
    kit('k-bumble', 'Steel grey and chrome yellow', HL('Bumble Bee kitchen'), ['grey', 'yellow'], 'ks_bumble_bee'),
    kit('k-citrus', 'Citrus lime and cobblestone', HL('Moody Citrus kitchen'), ['lime', 'grey'], 'ks_moody_citrus'),
    kit('k-envy', 'Jet black and envy lime', HL('Dark Envy kitchen'), ['black', 'lime'], 'ks_dark_envy'),
    kit('k-rustic', 'Rustic beige wood and blush', HL('Rustic Beige kitchen'), ['wood', 'blush'], 'ks_rustic_beige'),
    kit('k-greige', 'Soft greige and wood', HL('Pure Elegance kitchen, its uppers in oak'), ['greige', 'wood'], 'ks_pure_elegance', { wall:'laminate-natural-oak' }),   // (its greige, #e3dedb, read as white in a render)
    kit('k-classic-blue', 'Steel blue', HL('Classic Blue kitchen'), ['blue', 'steel'], 'ks_classic_blue'),
    kit('k-lavender', 'Lavender', HL('Purple Haze kitchen'), ['lavender', 'soft'], 'ks_purple_haze'),
    kit('k-umber', 'Burnt umber and oak', HL('Burnt Umber kitchen, its white uppers in oak'), ['brown', 'oak'], 'ks_burnt_umber', { wall:'laminate-natural-oak' }),
    kit('k-forest', 'Forest green and oak', HL('Nature Bliss kitchen, its white uppers in oak'), ['green', 'oak'], 'ks_nature_bliss', { wall:'laminate-natural-oak' }),
    kit('k-yellow', 'Chrome yellow and greige', HL('Soothing Summer kitchen, its white in greige'), ['yellow', 'greige'], 'ks_soothing_summer', { wall:'cfs-lf-su-rt-1177' }),
    kit('k-berry', 'Berry and walnut', HL('Purple Passion kitchen, its white shelves in walnut'), ['berry', 'walnut'], 'ks_purple_passion', { wall:'laminate-dark-walnut' }),
    kit('k-teal-sand', 'Petrol teal and sand', 'Our coastal theme kitchen', ['teal', 'sand'], 'ks_sky_blue', { base:'laminate-petrol-teal', wall:'laminate-rustic-beige-wood' }),
    // ------------------------------------------------ the five from PD's kitchen boards (Pinterest reference study, docs/28)
    built('k-japandi-in', 'Japandi Indian: oak and ivory', 'PD\'s kitchen boards (reference study K07)', ['oak', 'ivory', 'fluted glass'], 'japandi-in'),
  ];
  const byId = id => STYLES.find(s=>s.id===id) || null;
  const label = r => String(r.getAttr('roomLabel')||''), base = l => l.replace(/\s*\(\d+\)\s*$/, '');
  const rtype = r => r.getAttr('rtype');
  const kindOf = r => rtype(r)==='bed' ? 'bed' : rtype(r)==='kitchen' ? 'kitchen' : (window.SCSpace && SCSpace.isLiving ? SCSpace.isLiving(r) : /^(living|dining)$/.test(rtype(r))) ? 'living' : null;
  const signals = () => (typeof currentCustomer!=='undefined' && currentCustomer && currentCustomer.signals) || null;
  const named = s => (s && s.roomStyles && typeof s.roomStyles==='object') ? s.roomStyles : null;
  const rooms = () => typeof layer!=='undefined' ? layer.find('.room') : [];
  // the style on a room: by its label, or its whole room's where it is drawn in parts ("M. Bedroom (2)")
  // a living style covers the whole living and dining space (one space: PD, 22 Oct 2026), whichever of its rooms names it
  function styleOn(room, s){ const R=named(s || signals()); if(!R || !room) return null; const k=kindOf(room);
    const st=byId(R[label(room)] || R[base(label(room))]); if(st && st.kind===k) return st;
    return k==='living' ? Object.values(R).map(byId).find(x=>x && x.kind==='living') || null : null; }
  const SCSpace_parts = r => { try{ return window.SCSpace && SCSpace.of ? SCSpace.of(r) : [r]; }catch(e){ return [r]; } };
  const hexRgb = h => { const n=parseInt(String(h||'').replace('#',''), 16); return [n>>16&255, n>>8&255, n&255]; };
  const dist = (a, b) => { const x=hexRgb(a), y=hexRgb(b); return x.reduce((t, v, i)=>t+(v-y[i])**2, 0); };

  // the style's bed for a room: its line at the size the room takes (else the next size down), in the fabric nearest its colour
  function bedFor(room, want){
    if(typeof SKU_META==='undefined') return null;
    // an exact piece (a kids' single): by its code, where the catalogue has it laid
    if(want.code) return Object.keys(SKU_META).find(id=>((SKU_META[id]||{}).hl||{}).code===want.code && (typeof SKUS==='undefined' || SKUS[id])) || null;
    if(typeof window.HL_BED_POOL!=='function' || typeof window.HL_BED_LINE!=='function') return null;
    const line='HL-BED-'+String(want.line).toUpperCase(), pool=HL_BED_POOL().filter(id=>HL_BED_LINE(id)===line);
    const size = id => { const w=((SKU_META[id]||{}).hl||{}).w_mm||0; return w>=1850 ? 'king' : w>=1450 ? 'queen' : w>0 && w<=1150 ? 'single' : null; };
    const kind = typeof HL_BED_KIND==='function' ? HL_BED_KIND(room) : 'queen';
    for(const k of kind==='king' ? ['king', 'queen'] : kind==='queen' ? ['queen'] : ['single']){
      const list=pool.filter(id=>size(id)===k); if(!list.length) continue;
      const hexOf = id => { const h=(SKU_META[id]||{}).hl||{}; return (h.fabric && h.fabric.hex) || null; };
      return list.slice().sort((a, b)=>(want.hex && hexOf(a) && hexOf(b) ? dist(hexOf(a), want.hex)-dist(hexOf(b), want.hex) : 0) || String(a).localeCompare(String(b)))[0];
    }
    return null;
  }
  // the reveal asks for each bedroom's bed here (js/hl_reveal.js bedIdFor; js/editor.js bedDims and the bed planner)
  if(typeof window.bedIdFor==='function'){ const _bed=window.bedIdFor;
    window.bedIdFor = function(room){ try{ const st=styleOn(room); if(st && st.bed){ const id=bedFor(room, st.bed); if(id) return id; } }catch(e){ console.warn('[room styles] bed', e); }
      return _bed.apply(this, arguments); }; }

  // before the build: the styled rooms' paint, feature colour and curtains into the brief by label; a living style as the
  // home's theme with its living keys
  function before(s){
    const R=named(s); if(!R) return null;
    const undo={};
    s.decor=s.decor||{}; const D=s.decor;
    const put=(k, l, v)=>{ if(v==null) return; D[k]=Object.assign({}, D[k]||{}); D[k][l]=v; };
    rooms().forEach(r=>{ const st=styleOn(r, s); if(!st) return; const l=label(r), W=st.kind==='bed' ? st.walls : (st.theme||{}).walls || {}, C=st.kind==='bed' ? st.curtain : (st.theme||{}).curtain;
      put('paint', l, W.body); put('accentPaint', l, W.accent); if(C) put('curtainLook', l, C); });
    const liv=rooms().map(r=>styleOn(r, s)).find(st=>st && st.kind==='living');
    if(liv && window.SCLivingThemes && SCLivingThemes.derive){
      const home=s.homeTheme || s.theme, t=SCLivingThemes.derive(home, liv.theme, home+'~'+liv.id, liv.name);
      if(t){ undo.theme=s.theme; undo.homeTheme=s.homeTheme; s.homeTheme=home; s.theme=t.id;
        // its pieces as said: the sofa line in its one fabric (a smaller room takes the line's smaller sofa in the same fabric:
        // living.fabrics holds only that one), its centre table, easy chair and dining sets
        const sofa=window.SC_THEME_SOFA ? SC_THEME_SOFA(t) : t.sofa, mine=[sofa, t.coffee, t.chair, ...Object.values(t.dining||{})].filter(Boolean);
        const was=window.SC_THEME_SOFA && home && SCLivingThemes.theme(home) ? (t0=>[SC_THEME_SOFA(t0), t0.coffee, t0.chair, t0.side])(SCLivingThemes.theme(home)) : [];
        undo.liked=s.liked; undo.ownLiked=s.ownLiked;
        s.liked=[...(s.liked||[]).filter(c=>!was.includes(c)), ...mine];
        s.ownLiked=[...new Set([...(Array.isArray(s.ownLiked) ? s.ownLiked : []), ...mine])];
        if(liv.theme.rug){ undo.rug=D.rug; D.rug=Object.assign({}, D.rug||{}, { living:liv.theme.rug }); } } }
    return undo;
  }
  // after the build, before the budget fit: each styled bedroom's wardrobe shades and rug
  function after(s){
    const did=[];
    rooms().forEach(r=>{ const st=styleOn(r, s); if(!st || st.kind!=='bed') return;
      const units=layer.find('.modular').filter(g=>{ const rm=typeof roomOf==='function' ? roomOf(g) : null; return rm===r || (rm && rtype(rm)==='dress' && typeof dressBedroom==='function' && dressBedroom(rm)===r); });
      const roleIn=g=>window.SCStyles && SCStyles.roleIn ? SCStyles.roleIn('wardrobe', g) : null;
      const go=(code, target, list)=>!!(code && list.length && window.SCFinishes && SCFinishes.paint && (SCFinishes.paint(code, target, { quiet:true, units:list })||{}).count);
      if(Array.isArray(st.wardrobe)) [go(st.wardrobe[0], 'wardrobes', units.filter(g=>roleIn(g)==='shutter')), go(st.wardrobe[1] || st.wardrobe[0], 'wardrobeLofts', units.filter(g=>roleIn(g)==='loft'))];
      // the wall behind the bed in the style's own colour, one treatment (the whole-home rule papers every other bedroom:
      // a styled room's wall is its style's), a paper only where the style names one
      SCSpace_parts(r).forEach(p=>{ const a=p.getAttr('accent'); if(!a) return;
        const col=a.wallpaper ? (a.paintCol || a.col) : a.col, code=a.paint || null; if(!col) return;
        p.setAttr('accent', Object.assign({ side:a.side, col, paint:code, wallpaper:false }, a.along ? { along:true } : {}));
        const o=Object.assign({}, p.getAttr('optServices')||{}); delete o.wallpaper; p.setAttr('optServices', o); });
      if(st.rug) layer.find('.rug').filter(g=>typeof roomOf==='function' && roomOf(g)===r).forEach(g=>{ g.setAttr('rugCol', st.rug); if(typeof drawRug==='function') drawRug(g); });
      did.push(`${label(r)}: ${st.name}`); });
    const liv=rooms().map(r=>styleOn(r, s)).find(st=>st && st.kind==='living'); if(liv) did.push(`Living: ${liv.name}`);
    // the kitchen: the HomeLane kitchen style (its worktop, splash and fronts), then any front the style changes
    rooms().forEach(r=>{ const st=styleOn(r, s); if(!st || st.kind!=='kitchen') return;
      if(st.look){ try{ if(window.SCKitchenBuild) SCKitchenBuild.apply(st.look, { quiet:true }); }catch(e){ console.warn('[room styles] kitchen build', e); } did.push(`${label(r)}: ${st.name}`); return; }
      if(!window.SCStyles || !SCStyles.apply) return;
      try{ SCStyles.apply(st.ks, { quiet:true }); }catch(e){ console.warn('[room styles] kitchen', e); }
      const F=st.fronts||{}, units=layer.find('.modular').filter(g=>typeof roomOf==='function' && roomOf(g)===r), role=g=>SCStyles.roleOf ? SCStyles.roleOf(g) : null;
      [['base', F.base], ['wall', F.wall], ['tall', F.tall], ['loft', F.wall]].forEach(([p, code])=>{ const list=units.filter(g=>role(g)===p);
        if(code && list.length && window.SCFinishes && SCFinishes.paint) SCFinishes.paint(code, p, { quiet:true, units:list }); });
      did.push(`${label(r)}: ${st.name}`); });
    return did;
  }
  if(typeof window.buildDesign==='function'){ const _b=window.buildDesign;
    window.buildDesign=function(){
      const s=signals(); let undo=null;
      try{ undo=before(s); }catch(e){ console.warn('[room styles] before', e); }
      try{ const out=_b.apply(this, arguments);
        try{ const did=undo ? after(s) : []; if(did.length && typeof window.SC_NOTE==='function') SC_NOTE(`Room styles: ${did.join('; ')}.`); window.SC_ROOM_STYLES_DID=did; }catch(e){ console.warn('[room styles] after', e); }
        return out;
      } finally {
        // the home's theme back in the brief (the living style's own theme is made again from it at the next build)
        if(undo && 'theme' in undo){ s.theme=undo.theme; if(undo.homeTheme===undefined) delete s.homeTheme; else s.homeTheme=undo.homeTheme; s.liked=undo.liked; if(undo.ownLiked===undefined) delete s.ownLiked; else s.ownLiked=undo.ownLiked; }
      }
    }; }

  window.SCRoomStyles = {
    list: kind => STYLES.filter(s=>!kind || s.kind===kind || s.for===kind).map(({ id, kind:k, name, from, words, for:f, look })=>Object.assign({ id, kind:k, for:f || null, name, from, words }, look ? { look } : {})),
    style: id => { const s=byId(id); return s ? JSON.parse(JSON.stringify(s)) : null; },
    kindOf,
  };
})();
