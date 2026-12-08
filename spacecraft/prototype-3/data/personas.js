/* ===================== data/personas.js =====================
   Customer content: intake, transcripts, briefs, purpose, signals. Pure
   data (the largest payload) — loaded before the brain and registered with
   HLData so it can be served/streamed from an API later. */
window.CUSTOMER_ORDER = ['mehta','kapoor','reddy','rao','sheikh','deepa','menon','rahul'];
window.CUSTOMERS = {

  mehta: {
    id:'HL-4821', name:'Ananya & Rohan Mehta', designer:'Karan', rm:'Rekha',
    salesforce:{ meeting:'Store visit, Sat 11:00', intent:'Their forever home, a 3 BHK done properly once, before the housewarming', config:'3 BHK', area:2037, project:'Prestige Lakeside Habitat' },
    salesCall:{ by:'Rekha (sales)', budget:'₹32L all-in; "do it once, do it properly"',   /* 32L built and expected (PD, 18 Oct 2026) */ occupants:'Couple + toddler; grandparents stay often; family over every month', visit:'This Saturday', notes:'Their forever home: want it warm and layered like a boutique hotel, not flashy. Cook three meals a day and bake on weekends; love hosting. Toddler-safe and storage still non-negotiable.' },
    // PD, 17 Oct 2026: the 02 showcase journey made really rich, every room finished, curtain colours included, for a
    // luxurious feeling. The pieces they said yes to are catalogue photos (signals.liked); the rules that place each kind
    // read signals.decor.{curtains, curtainLook, pelmet, panelling, partition}, signals.appliances and signals.internals
    transcript:{ by:'Designer: Karan (store visit)', text:
`Ananya: This is our forever home, so we'd rather do it properly, once, and safe for the little one: no sharp corners. We stayed at a small hotel in Udaipur last winter: warm wood, soft light everywhere. We still talk about it.
Rohan: Warm and layered in the rooms. Nothing that looks like a showroom.
Karan: Let me show you a few kitchens. [photos: green with blonde wood, jet black with envy lime, all white]
Ananya: The black and lime one. Let the kitchen be the bold, happy room. Not the white, it's too plain. We cook three meals a day, so storage wherever we reach.
Karan: Then handle-free gloss fronts, jet black below and envy lime above, with a black granite top and deep teal walls. The black shows a fingerprint, but one wipe takes it off, and with no handles there's nothing for small hands to pull. I measured for an island, but there isn't room to walk round one, so the kitchen wraps the walls, with a curved glass chimney over the hob.
Rohan: Fine, no island. A big hob, and something to bake in on weekends. And a big fridge, black, not white.
Karan: [photos: a black side-by-side fridge, a five-burner hob, a 60 litre oven toaster grill] These?
Rohan: Exactly those.
Karan: For the living, a beaded wall behind the TV with a warm cove light in it, fluted walnut either side, a floating walnut console under the TV that hangs like a painting. A storage partition between the foyer and the living, so the front door doesn't open straight into the room, and a cove ceiling with warm light. [photos]
Ananya: The beaded wall, yes! And the picture TV. Curtains that fall to the floor, soft and see-through, in a soft Nile blue.
Karan: [photos: sofas] The one with the lounger, the chesterfield, the pale boucle.
Rohan: The one with the lounger. And that blue bench, the round stone tables in gold, and the walnut sideboard.
Karan: Dining? [photos] The six-seater in wood with the cross-back chairs.
Ananya: The wooden one. For our room, the big walnut king, painted mouldings behind it, sand beige walls, the darkest blue curtains you have so the baby naps, and a desk by the window for the days I work from home.
Karan: Your wardrobes can live in the dressing room: lacquered glass, ocean blue above and aqua below, long hanging for the sarees, drawers for everything folded, and lofts over them.
Ananya: The blue glass, yes.
Karan: And your parents' room: a queen wall bed in walnut, so it folds away and the room is a study when they're not here, a sliding wardrobe in weathered ash, olive curtains, warm terracotta walls with a picture wallpaper.
Rohan: The little one gets the queen bed with a desk, soft wood wardrobes and a roman blind. And the pooja in the nook, in walnut with its sun jali and its own light.
Karan: Budget?
Rohan: Thirty-two, all in. We'd rather wait a month than compromise.` },
    signals:{ budgetPeak:3200000, wants:['w_bed','w_sectional'], grade:'luxe', stylePrefs:['warm','rich','layered','textured','soft light','boutique hotel','brass accents','a bold kitchen','handleless'], finish:'walnut', counter:'granite',
      mustHaves:['storage','pooja','toddler-safe','bake','host family'],
      // the styles the customer said yes to, as the design has them (PD, 18 Oct 2026: the brief follows the plan): the
      // Jet Black and Envy Lime kitchen (handle-free, as locked: quotation v2), weathered ash wardrobes, driftwood in the little one's room; the TV style
      // stays the design's (the beaded TV wall's floating walnut console takes the unit's place). The dressing room's ocean blue and aqua lacquered glass is the design's own pick: its style carries a
      // white glass band, so a brief does not name it (no white, PD 15 Oct 2026)
      styles:{ kitchen:'ks_dark_envy', wardrobe:{ '*':'ws_w_grand_millennial_ash', 'Bedroom-3':'ws_w_grand_millennial_kids' }, tv:'ts_tv_attis' },
      avoid:['all white','anything that looks like a showroom','sharp corners'],
      // the photos they said yes to: in the quote, each in its kind's place (sofa, beds, tables, dining, TV, the TV wall)
      liked:['HL-SOFA-REGAL-3S-LOUNGER-L','LF-OTT-BENCH','LF-CT-NEST-ROUND-ONYX','LF-CON-SIDEBOARD','LF-DIN-6-WOOD','LF-TV-65-FRAME','HL-BED-OAKLYN-K','LF-BED-WALL-QUEEN','HL-BED-ARDENWOOD-Q','PRE-TVWALL-BEADED-2600'],
      appliances:['hob5','chimneyCurved90','otg60','fridgeSxS'],   // the five-burner hob, the curved glass wall chimney, a 60 L OTG, the black side-by-side
      internals:['longHang','drawers','hanging','shelves'],                                     // sarees first, then folded clothes within reach
      decor:{
        wallpaper:['Bedroom-2','Bedroom-3'], falseCeiling:['living','bed','kitchen','vestibule'], lighting:['living','bed','dress'],
        curtains:['living','bed','kitchen'], pelmet:['living','master'],
        curtainLook:{
          living:{ look:'sheer', colour:'#acbdb5' },        // a soft Nile blue sheer, floor length
          master:{ look:'blackout', colour:'#27324a' },     // ink-blue, dark enough for the baby's naps
          'Bedroom-2':{ look:'pleat', colour:'#5f6b4e' },   // olive curtains in the parents' room
          'Bedroom-3':{ look:'roman', colour:'#a07a52' },   // a warm oak roman blind in the little one's room
          kitchen:{ look:'roller', colour:'#7a6a55' },      // a warm taupe roller over the sink
        },
        panelling:[
          { room:'living', wall:'tv', look:'fluted' },        // fluted walnut either side of the beaded TV wall
          { room:'master', wall:'bed', look:'mouldings' },    // painted mouldings behind the bed
          { room:'living', wall:'dining', look:'glass' },     // lacquered glass behind the dining
          { room:'vestibule', wall:'entry', look:'dado' },    // a beaded dado in the foyer
        ],
        partition:[{ between:'foyer-living', look:'storage' }], // the storage partition: the door no longer opens into the living
      } },
    persona:{ visionary:0.50, analyst:0.30, sprinter:0.10, saver:0.10 },
    purpose:{
      head:'A forever home, warm and layered, finished like a boutique hotel.',
      lead:'You’re making the home your family will grow up in, with a toddler underfoot, grandparents staying often and the whole family round every month. You asked for it to feel like the hotel in Udaipur you still talk about: warm wood and soft light in the rooms, a bold kitchen at its heart, and every room finished, done properly once.',
      points:[
        'A bold, handle-free kitchen in jet black and envy lime gloss with a black granite top, wrapping the walls (there is no room for an island), a five-burner hob under a curved glass chimney and an oven toaster grill for the weekend baking.',
        'A living room that welcomes you in: a storage partition at the door, a beaded TV wall with a warm cove glow framed in fluted walnut, a cove ceiling and floor-length Nile blue sheers.',
        'A master bedroom to rest in: the walnut king against painted mouldings, ink-blue curtains dark enough for naps, a desk by the window, and your wardrobes in the dressing room in ocean blue and aqua glass, with long hanging for the sarees.',
        'Rounded edges wherever the little one roams, a pooja in the nook with its own light, and a parents’ room whose wall bed folds away into a study.' ] },
    narrate:{
      kitchen:'You cook three meals a day and bake on weekends, so the kitchen leads: handle-free jet black and envy lime gloss, a black granite top, the five-burner hob under a curved glass chimney, the oven toaster grill and the black side-by-side fridge you picked.',
      bedrooms:'The master is for rest: the walnut king you chose against painted mouldings, ink-blue curtains and a desk by the window, with your wardrobes in the dressing room in ocean blue and aqua glass. Your parents get a walnut wall bed that folds away into a study, a sliding wardrobe in weathered ash and olive curtains; the little one’s room has the queen bed, a desk and soft wood wardrobes.',
      living:'The storage partition meets you at the door; behind it, the sofa with its lounger faces the beaded TV wall with its warm cove glow and the picture TV on its floating walnut console, under a cove of warm light, with the walnut sideboard and the wooden dining for six.',
      loose:'Every piece is one you said yes to: the sofa and the blue bench, the stone-and-gold tables, the sideboard, the dining set, the TV and all three beds.' },
  },

  kapoor: {
    id:'HL-5107', name:'Aisha & Vikram Kapoor', designer:'Meera', rm:'Rekha',
    salesforce:{ meeting:'Store visit, Sun 16:00', intent:'Statement interiors for a new 3 BHK; entertain often', config:'3 BHK', area:2037, project:'Prestige Lakeside Habitat' },
    salesCall:{ by:'Rekha (sales)', budget:'₹35–37L; "do it right once"', occupants:'Couple, no kids; host friends most weekends', visit:'Sunday evening', notes:'Wants unique, bold, a showpiece kitchen island and a home that gives guests a moment; the best fittings.' },
    // PD, 17 Oct 2026: every test home's brief richer (furniture, appliances, panelling, partitions, curtains), each its own
    // colours. The Kapoors stay bold and dark: jet black and wine red, smoked glass, charcoal and wine at the windows
    transcript:{ by:'Designer: Meera (store visit)', text:
`Aisha: I don't want a home that looks like everyone else's. When people walk in, I want a moment, something bold.
Vikram: We have friends over most weekends. Living and kitchen should flow, with an island where people gather.
Meera: [photos: kitchens] A jet black and wine red gloss kitchen, handle-free, with a stone island. Very statement.
Aisha: Yes! That one. And the crockery unit should be a showpiece, glass and lit.
Vikram: We'd rather do it right once. The best fittings, doors that close softly, nothing that rattles in five years.
Meera: [photos: wardrobes] For the master, smoked glass fronts with a light inside.
Aisha: Love it. And a really good sofa: the big L with the chaise you showed, in charcoal, and the camel chair next to it.
Meera: [photos: tables] The round marble coffee table on the fluted stone base, a marble side table, and a round marble dining table on a black pedestal.
Vikram: All three. And the big TV, the seventy-five inch.
Meera: Behind it, a panelled TV wall. A fluted wall behind your bed. In the kitchen, a glass backsplash in deep wine.
Aisha: Yes. And split the living from the dining with fluted glass, so it feels like two rooms but the light still comes through.
Meera: Curtains: wine-red pleats in the living, charcoal blackout in the master, warm grey in the guest room.
Vikram: Island chimney, a built-in oven, the biggest hob, and the black side-by-side fridge.
Aisha: Warm accent walls maybe, but keep it dramatic overall. Thirty-five to thirty-seven, all in.` },
    // no white (PD, 15 Oct 2026): "keep it dramatic overall" in a jet black and wine red gloss kitchen, a statement wardrobe
    // in smoked bronze glass, graphite on the units no style paints (was a greige kitchen with white marble and white glass
    // wardrobes)
    signals:{ budgetPeak:3700000, wants:['w_sectional'], grade:'luxe', stylePrefs:['warm','rich','handleless','glass','dramatic','soft-close'], finish:'graphite', counter:'quartz',
      styles:{ kitchen:'ks_dark_phoenix', wardrobe:{ '*':'ws_w_luminous_loft', 'Guest Bedroom':'ws_w_grand_millennial_sliding' }, tv:'ts_tv_calypso' }, mustHaves:['island showpiece','lit crockery','statement wardrobe'],
      avoid:['white anywhere','anything pastel','plain flat walls'],
      liked:['LF-SOFA-L-CHAISE','LF-CHAIR-BARREL','LF-CT-ROUND-MARBLE','LF-ST-MARBLE','LF-RT-ROUND-PEDESTAL','HL-BED-APEX-K','LF-OTT-ROUND-FLUTED','LF-TV-75-CRYSTAL','LF-CON-TIERED'],
      appliances:['hob5','chimneyIsland','ovenBuiltInPremium','microwaveBuiltIn','fridgeSxS'],
      internals:['hanging','drawers','shelves'],
      decor:{ wallpaper:'dry', falseCeiling:'all', lighting:'all', painting:['Living cum dining','M. Bedroom'],   // aesthetics-max: full decor
        curtains:['living','bed','kitchen'], pelmet:['living','master'],
        curtainLook:{ living:{ look:'pleat', colour:'#5a2630' }, master:{ look:'blackout', colour:'#2b2a30' }, bed:{ look:'eyelet', colour:'#6b625a' }, kitchen:{ look:'roller', colour:'#3a3438' } },
        panelling:[{ room:'living', wall:'tv', look:'tvpanel' }, { room:'master', wall:'bed', look:'fluted' }, { room:'kitchen', wall:'longest', look:'glass' }],
        partition:[{ between:'living-dining', look:'glass' }] } },
    persona:{ visionary:0.60, analyst:0.25, sprinter:0.10, saver:0.05 },
    purpose:{
      head:'A bold, host-ready home that makes a moment the second someone walks in.',
      lead:'You didn’t want a home that looks like everyone else’s. You host often, and you asked for presence: a space that flows for a crowd and gives people a moment when they arrive. Done properly, once.',
      points:[
        'An open living and kitchen that flow together for the way you entertain.',
        'A statement island and a lit display, so the room has a centre of gravity when guests gather.',
        'A master that feels like a retreat, with a wardrobe that’s part of the drama.',
        'Signature choices where they show, quiet restraint where they don’t.' ] },
    narrate:{
      kitchen:'You wanted a moment when people walk in: a jet black and wine red kitchen with a statement island under its own chimney, a wine glass backsplash, a lit glass crockery unit, and the oven, hob and black fridge you picked.',
      bedrooms:'The smoked-glass statement wardrobe for the master, a fluted wall behind the king bed, charcoal blackout curtains, soft-close doors throughout.',
      living:'A fluted glass screen sets the dining apart without closing it off; the charcoal L-sofa and camel chair face a panelled TV wall and the seventy-five inch screen, with wine-red curtains to the floor.',
      loose:'Every piece is one you said yes to: the L-sofa, the camel chair, the marble tables, the round dining, the king bed and the console.' },
  },

  reddy: {
    id:'HL-5233', name:'Karthik Reddy', designer:'Sanjay', rm:'Rekha',
    salesforce:{ meeting:'Store visit, Wed 18:30', intent:'Relocating for work; needs full 3 BHK done fast', config:'3 BHK', area:2037, project:'Prestige Lakeside Habitat' },
    salesCall:{ by:'Rekha (sales)', budget:'~₹5.5L modular; keep it tight', occupants:'Single, works from home', visit:'Wednesday', notes:'Time-critical (possession in 6 weeks); very particular about materials.' },
    transcript:{ by:'Designer: Sanjay (store visit)', text:
`Karthik: I'm moving cities for a new role — I need this done and dusted in about six weeks, possession's tight.
Sanjay: We can fast-track with our standard modular packages.
Karthik: Good — but I'm particular about materials. What board's in the wardrobes — BWP, or is that overkill?
Sanjay: For dry areas HDF is the right call; BWP is only needed at the kitchen base. MDF if you want to save.
Karthik: HDF's fine — I don't want particleboard. And the hinges — soft-close? Which brand?
Sanjay: Hettich soft-close standard; Blum on request.
Karthik: Hettich's fine. Laminate — matte, not gloss, shows less. And I'd want a study desk, I work from home.
Sanjay: Counter — quartz or granite?
Karthik: Granite's fine, practical. Budget around five-and-a-half for the modular, keep it tight and keep it moving.
Karthik: Standard layouts are okay as long as the quality's right — I don't need bespoke, I need reliable and fast.` },
    // his own colours (PD, 15 Oct 2026: no white, every brief different), from "matte, not gloss, shows less", all laminate:
    // a warm teak and matte black kitchen, olive wardrobes, a slate TV wall, walnut on the units no style paints
    signals:{ budgetPeak:1150000, wants:['w_desk'], stylePrefs:['matte','practical'], finish:'walnut', counter:'granite', mustHaves:['fast turnaround','WFH desk','no particleboard'],
      styles:{ kitchen:'ks_moody_modish', wardrobe:{ '*':'ws_w_green_meadow' }, tv:'ts_tv_flex' },
      decor:{ wallpaper:'bedrooms', falseCeiling:['living','kitchen'], lighting:['living','kitchen'],   // ACCEPTED: practical standard package
        // what the store visit adds (17 Oct 2026, the rest of the catalogue): he works late and sleeps in, a dark bedroom;
        // a calm grooved wall behind the TV he watches after work
        curtains:['bed','living'], curtainLook:{ bed:{ look:'blackout', colour:'#4a5a52' }, living:{ look:'eyelet', colour:'#7d6b58' } },
        panelling:[{ room:'living', wall:'tv', look:'grooved' }] },
      decorRecommend:{ wallpaper:['living'] },   // RECOMMENDED (optional): a feature wall in the living
      // cooks for one, on induction; a mesh chair for the long WFH days; the sofa photo he said yes to
      appliances:['induction','chimney','otg'], internals:['hanging','shelves','drawers'], liked:['LF-CHAIR-OFFICE-MESH','HL-SOFA-VERDANT-2S'] },
    persona:{ analyst:0.40, sprinter:0.40, saver:0.20 },
    purpose:{
      head:'A complete, move-in-ready home, done right and done fast.',
      lead:'You’re relocating for a new role with possession only weeks away, and you needed a whole home handled without the drama. You asked for reliable and quick over bespoke, and for materials you can stand behind.',
      points:[
        'A full 3 BHK fast-tracked to your six-week timeline, without cutting corners.',
        'A dedicated work-from-home desk, so you’re set up to work from the first morning.',
        'Durable, honest materials throughout, exactly the spec you asked for.',
        'Standard layouts done well, quality where it counts, nothing that slows the move.' ] },
    narrate:{
      kitchen:'Fast-tracked standard modular, done right: HDF carcasses, BWP only at the wet base, matte laminate, granite counter — practical and quick.',
      bedrooms:'Wardrobes in HDF with Hettich soft-close — reliable, no particleboard, exactly as you insisted.',
      living:'A clean TV wall and crockery unit — standard layouts, quality where it matters.',
      loose:'Your work-from-home desk, plus light styling — nothing that slows the six-week timeline.' },
  },

  // ===== A full synthetic store-visit example: transcript (~3k words) -> extracted bulleted brief -> signals =====
  rao: {
    id:'HL-5390', name:'Nikhil & Meera Rao', designer:'Arjun', rm:'Rekha',
    salesforce:{ meeting:'Experience-centre visit, Sat 10:30', intent:'Full 3 BHK interiors for a multi-generational home', config:'3 BHK', area:2037, project:'Prestige Lakeside Habitat' },
    salesCall:{ by:'Rekha (relationship manager)', budget:'₹16–18L all-in', occupants:'Couple + 8-yr-old daughter + Nikhil’s parents (live-in)', visit:'Saturday morning', notes:'Multi-gen home. Elderly parents — accessibility matters. Nikhil very detail/spec-driven; Meera drives aesthetics. Two cooks, hosts family often.' },
    transcript:{ by:'Design Expert: Arjun · RM: Rekha (experience centre)', text:
`Rekha: Welcome, welcome — Nikhil, Meera, so glad you could come in on a Saturday. Coffee? Let me get you both settled. This is Arjun, he'll be your design expert today. The way we usually do this: first we just walk you through the centre — full kitchens, wardrobes, a living setup, all built out so you can open drawers, feel the shutters, see the finishes in real light. Then we sit down with your floor plan and start shaping your home. No rush.
Meera: This is already more than I expected. We've been to two other places and it was all catalogues and renders.
Rekha: Before Arjun dives in, humour me with a few questions — it shapes everything he'll suggest. Who all lives in the home, day to day?
Nikhil: The two of us, our daughter Aanya — she's eight — and my parents. They moved in with us a couple of years ago.
Rekha: Lovely, a full house. And in a typical week, who's home during the day?
Meera: My in-laws, mostly. Aanya's at school, we're both at work. Weekends it's all of us and the kitchen turns into a warzone.
Rekha: Any mobility or health things I should note for the design?
Nikhil: Dad's on a walking stick since his knee replacement. Nothing dramatic, but we're conscious of it — we don't want him navigating obstacles.
Rekha: That's important, and it genuinely changes what Arjun recommends — clearances, the type of wardrobe, how we handle corners and handles. And when you entertain, what does that look like?
Meera: Festivals mainly — Diwali, the kids' birthdays. Both our families are in the city so twelve, fourteen people isn't unusual, and it all spills into the living and dining.
Nikhil: And I'll be honest about how I buy — I want to understand what I'm paying for. I don't respond well to "trust me, it's premium." Show me why.
Rekha: That's the best kind of customer to design for. Arjun will give you the why on everything. Over to you, Arjun.
Arjun: That's exactly why we build these. A render can't tell you how a matte membrane feels versus a gloss acrylic, or how heavy a soft-close drawer runs. Shall we start with the kitchen? I hear there's serious cooking happening at home.
Meera: (laughs) Two cooks, actually. I cook every day, and my mother-in-law — she lives with us — she takes over on weekends and festivals. So the kitchen takes a beating.
Arjun: Good, that changes everything. Let me show you this bay. This is an L-shaped layout, which suits your kitchen — you get the sink and hob on separate legs so two people aren't colliding. Now, feel this shutter. This is a matte membrane finish.
Nikhil: It's seamless. No visible edge banding.
Arjun: Right — membrane is a single foil pressed over the shutter, wrapped edges, no banding to peel. It's matte, so it hides fingerprints and little Aanya's handprints, and you wipe it clean. Compare it to this — acrylic. Gloss, very premium, mirror-like.
Meera: Oh that's gorgeous. But it's showing our fingerprints right now, isn't it.
Arjun: It does. Stunning in a low-use showpiece, high-maintenance in a two-cook kitchen. Then there's laminate — the workhorse, most affordable, very durable, huge range. And PU — that's a sprayed paint finish, gorgeous depth, but it can chip on a hard knock and it's the priciest.
Meera: What about wood — real wood?
Arjun: That's veneer — a thin slice of real timber over ply. Beautiful, warm, every panel unique, and it ages gracefully. We'd use it on a feature — a dining-side unit, or the master wardrobe front — not on a hard-working kitchen base, because it needs a little more care. Here, run your hand across the edge of this shutter. Feel how it's wrapped, no seam?
Nikhil: The other places had a visible edge strip.
Arjun: That's 0.8mm edge banding — it can catch and peel over years. Ours is laser-edged or wrapped, so there's no glue line to fail. And the shutter core here is 18mm, not the 16mm some vendors quietly use — it's stiffer, holds hinges better, doesn't sag on a wide door. These are the details that decide whether a kitchen looks tired in three years or ten.
Nikhil: This is the level of detail I wanted. So for a kitchen that's used hard, every day, by two people including my mother who isn't going to baby it — you'd put us on membrane?
Arjun: For the base and tall units, yes — matte membrane in a warm tone. It's the sweet spot for you: premium look, forgiving, wipe-clean. Save the drama for a feature elsewhere.
Meera: I like a warm tone. Not white — white kitchens look tired in two years.
Arjun: Agreed. Let's look at counters while we're here. This is quartz — engineered, completely uniform, non-porous, doesn't need sealing.
Meera: And this darker one?
Arjun: Granite. Natural stone, tougher against heat, cheaper — but every slab is different and it needs sealing now and then. For a heavy kitchen with turmeric and oil flying around, quartz is easier to live with; nothing stains it.
Nikhil: What's the price gap, roughly?
Arjun: Quartz runs a bit more than a standard granite, but you're buying twenty years of not worrying about it. For you I'd say quartz.
Nikhil: Done. Now the hardware — this is where I get particular. What are these hinges?
Arjun: This bay is on Blum — Austrian, soft-close, lifetime warranty on the mechanism. This other one is Hettich, also excellent, soft-close, slightly more accessible price.
Nikhil: What fails first, realistically, in five years?
Arjun: Honestly, with either, very little. The difference you'll feel daily is the damping — Blum's is a touch smoother, and the warranty is lifetime. For a kitchen this heavily used, and with your parents opening these a hundred times a day, I'd spend on Blum here. You can put Hettich in the guest areas.
Nikhil: That's the kind of answer I wanted. Blum in the kitchen.
Arjun: Now, handles. Feel this — a gola profile. Handleless, you just hook your fingers into the channel. Very clean, modern.
Meera: I love how clean that looks.
Nikhil: Amma, come try this — (to Arjun) my mother. Ma, open this drawer.
[Mother-in-law]: The channel one? My fingers don't grip that well. This one with the handle is easier.
Arjun: That's a really important point, and it's common. Here's what we do: gola on the upper cabinets where it's mostly visual, and proper handles on the base drawers and the units your mother uses most. Best of both — clean up top, easy grip where it matters.
[Mother-in-law]: Yes. That I can use.
Nikhil: And the board behind all this? I don't want particleboard anywhere.
Arjun: You won't have it. Standard spec for you: BWP — boiling-water-proof marine ply — at the sink and the wet base, because that's where water lives. BWR or HDHMR elsewhere, which is moisture-resistant and dead flat. No particleboard, full stop.
Nikhil: Good.
Arjun: Tall units — with two cooks and festival cooking, I'd give you a tall pantry pull-out and an oven-and-microwave tower so the built-ins are at eye level, not bending down. Appliances: for the chimney, Faber or Elica in the size we need; hob, a Faber four-burner; the built-in oven, Bosch — your mother bakes?
[Mother-in-law]: For the grandchildren, yes.
Arjun: Then Bosch oven. And a quartz composite sink — quieter, doesn't dent like steel.
Nikhil: What about the corner — an L always has a dead corner where things disappear.
Arjun: Good eye. We put a magic corner or a carousel there — the racks pull out and swing forward so nothing's lost in the dark. And a bigger point for a heavy kitchen: I'd make the whole base drawers, not shutters. Pots, pans, staples — everything's a pull-out. No bending, no reaching blindly into the back of a cabinet.
[Mother-in-law]: My knees would thank you for that.
Arjun: Then it's decided — drawers on the base, a tall pull-out pantry, a cutlery tray and a bottle pull-out by the hob.
Meera: And somewhere for the mixer and the pressure cooker that live on the counter?
Arjun: An appliance garage — a shutter that rolls up so those have a home but aren't cluttering the counter. With quartz, a clear counter looks stunning, so let's keep it clear.
Meera: This is starting to feel like our kitchen.
Arjun: That's the whole point of standing in it. Let me walk you past a few more vignettes on the way. This is a fully built bedroom — see how the bed clears the wardrobe door, where the reading light falls. This next one's a compact room done for a couple with a parent living in, much like yours — notice there's nothing to trip over, everything within reach. And this living set is close to your square footage; stand here — this is roughly the sightline you'll have from your sofa to the TV wall.
Meera: Oh — seeing it at full scale changes everything. On paper I genuinely couldn't picture how big any of it was.
Nikhil: And it's useful to see what we don't want. That high-gloss white kitchen back there is beautiful, but standing in front of it I know it's not us.
Arjun: That's half the value of today — ruling things out with your hands instead of a screenshot. One more stop before wardrobes: this wall is our material library. Every laminate, membrane and veneer shade, quartz and granite slabs, and the hinges and channels mounted so you can slam them and feel the soft-close catch. Take anything down, hold it to the light. Meera, when we pick your warm tone we'll do it here, against a piece of your actual flooring — never off a screen.
Meera: I'm going to be dangerous at this wall.
Rekha: Take your time — most people spend twenty minutes here and say it's the best-spent twenty minutes of the whole project.
Rekha: Shall we move to the wardrobes? This is where the multi-generation part really matters.
Arjun: Come see. Three types here. This is a hinged wardrobe — doors swing out, most storage per foot, most finish options. This is a slider — doors slide, no swing, so nothing juts into the room. And this one has a fluted-glass shutter on an aluminium frame — that's for a statement, a dressing area.
Meera: The fluted glass is beautiful.
Arjun: It is. But let's think room by room. Your parents' room — how much space, and how's their mobility?
Nikhil: It's the smaller bedroom. Dad uses a walking stick now. Space is tight-ish.
Arjun: Then slider, without question. No door swinging into a tight room, nothing to walk into, and they slide easily — no reaching around a swung door. Inside, I'd keep it simple: a long hang, a couple of drawers at a reachable height, not too high.
Meera: That's thoughtful. I hadn't thought about the door swing being a hazard.
Arjun: For your daughter — Aanya, eight? — a hinged wardrobe, and let's have fun with the laminate, something playful. Kids change their taste, so laminate keeps it affordable to refresh. And your master?
Meera: I'd like something warm. Not flashy.
Arjun: Warm oak, hinged, with a loft above for the suitcases and seasonal quilts, and soft-close throughout. Maybe a dresser unit with a mirror on the side wall.
Meera: Yes to the dresser. And what goes inside? I hate wardrobes that are just shelves — everything ends up in a heap.
Arjun: We plan the internals to how you actually dress. A full-height hanging section for your sarees and Nikhil's suits, a mid-hang for shirts, a bank of drawers for folded clothes, a pull-out tray for accessories and watches, and a mirror on the end panel. For Aanya, we drop the rails lower so she can reach her own clothes — it quietly teaches her to hang them up.
Meera: She would love a wardrobe that's "hers."
Arjun: And in your parents' slider, everything at a reachable height — nothing above the shoulder, and a pull-down rail if we want the loft usable without a stool.
Meera: Yes to the dresser, and yes to all of that.
Rekha: And there should be a wardrobe in every bedroom, non-negotiable, correct?
Meera: Every bedroom, yes.
Arjun: One more storage word while we're on it — the bathrooms. A vanity under each basin, built in marine ply so water never swells it, with a mirror cabinet above and soft-close hinges. Keeps the counter clear and the plumbing hidden.
Nikhil: Marine ply anywhere there's water — that's the rule, yes?
Arjun: Always. That's not the place to save a rupee.
Arjun: Let's do the living and dining — this is where you host. Tell me about that.
Nikhil: Festivals, my side and Meera's — we can be twelve, fourteen people. Everyone ends up in the living-dining.
Arjun: So we plan for gathering. A TV unit along one wall, low and warm. And here — this is a display unit with an aluminium-glass front and internal lighting. For a family that hosts, this is where your good dinnerware and the pieces you've collected go, lit up.
Meera: My wedding dinner set has been in a box for nine years. It would finally be out.
Arjun: That's exactly what this is for. Now — for the walls. This is where I want to talk about wallpaper versus paint, because most people default to paint and I think that's changing.
Meera: I always assumed wallpaper was old-fashioned.
Arjun: Not anymore — it's become the standard for a feature wall. Look at these. Textured, warm, this one has a subtle weave. Better depth than flat paint, it's wipe-clean, and when you're bored of it in a few years you peel and refresh one wall — cheaper and faster than repainting a room. I'd put a warm feature wall behind your TV, and a wallpaper in each bedroom — playful in Aanya's, calm in the master.
Nikhil: And the rest of the walls?
Arjun: The rest stay in the developer's base paint — that's already done, no need to spend there. We only add where it earns its place.
Nikhil: That I appreciate. I don't want to pay for painting walls that are already fine.
Arjun: Exactly. Now, false ceiling — for the living and the master, I'd do a gypsum false ceiling with cove lighting. In the evenings and during festivals, that warm cove light completely changes the room. In the kitchen, a simpler waterproof ceiling. The kids' and parents' rooms — your call, but lighting-wise at least a good layered plan.
Meera: The cove lighting in the living, yes. That's the festive feeling I want.
Arjun: And let's layer the lighting properly, not just one flat ceiling light. Three layers wherever it matters: ambient from the false ceiling, task light where you actually do things — under the wall cabinets in the kitchen, over Aanya's study, beside the beds for reading — and accent, like the strip inside the glass display and a couple of spots washing the feature wall. All warm white, 2700 Kelvin, so it feels like a home in the evening, not an office.
Meera: Under-cabinet lights — I have wanted those for years. I'm always chopping in my own shadow.
Arjun: Then they're in. It's a small line item and a daily difference.
Nikhil: Let me bring us to the money, because I like to know where it goes. What are we looking at, all-in?
Rekha: For a full 3 BHK at this spec — quartz, membrane, Blum, the display unit, false ceiling and wallpaper where we discussed — you're in the sixteen to eighteen range, all-in, including our design and project management.
Nikhil: And that's with the discount, or before?
Rekha: That's the payable, after discount and inclusive of GST. The modular carries the deepest discount; services and appliances less so. I'll give you a full itemised quote so you can see every line — room by room, unit by unit.
Nikhil: Good. I want to see it broken down. And can any of it be phased?
Arjun: Absolutely. The core — kitchen, wardrobes, the built-ins — we do now, because they're structural to how you live. Loose furniture, a few of the styling pieces, even a wallpaper wall or two — those can come in phase two. What I wouldn't phase is the parents' room and the kitchen; those need to be right from day one.
Meera: Agreed. The bed and the dining table we need immediately — the rest of the furniture we can add.
Arjun: Noted — bed and dining as requested pieces now, sofa and styling recommended for later.
Nikhil: Warranty and timeline?
Rekha: Ten-year warranty on the modular, one year on installation beyond the brand warranties, and roughly eight to ten weeks from design sign-off. We'll lock a schedule.
Nikhil: And the payments — how are they staged?
Rekha: Booking amount to start, a payment at design sign-off, then production and delivery milestones — you're never paying far ahead of what's actually built. It'll all be in writing with the quote, milestone by milestone.
Nikhil: And if we phase the loose furniture and a wallpaper or two, does the core number hold?
Rekha: The core holds. Phase two is quoted separately when you're ready, and we hold these rates for six months so you're not penalised for waiting.
Nikhil: That's fair. And who's my point of contact once it starts — I don't want to be chasing five people.
Rekha: One project manager, start to finish, plus me. You'll have both our numbers.
Nikhil: That works. Honestly, this was the first visit where I felt someone was solving for how we actually live, not just selling shutters.
Meera: The wallpaper, the display for my dinner set, the sliders for Amma and Baba — it already feels like ours.
Rekha: That's the idea. Arjun will pull the design together and I'll have the itemised quote to you this week.` },
    // ---- the sharp bulleted brief EXTRACTED from the transcript → the instruction input to auto-fit ----
    brief:{
      Lifestyle:[
        'Multi-generational: couple + 8-yr-old (Aanya) + Nikhil’s live-in parents',
        'Two cooks (Meera daily; mother-in-law weekends/festivals) → heavy, forgiving kitchen',
        'Hosts extended family for festivals (12–14) → living–dining planned for gathering + display',
        'Elderly parents, father uses a walking stick → accessibility is a design driver' ],
      Budget:['₹16–18L all-in (payable, incl GST)','Nikhil spec/value-driven — wants full itemised breakdown','Core now; loose + some decor phase-able'],
      Style:['Warm, timeless, matte — explicitly “not flashy”','Wood-led (oak) palette; no white kitchen'],
      Materials:[
        'Kitchen shutters: MATTE MEMBRANE (seamless, wipe-clean, kid-proof) over acrylic/PU/laminate',
        'Counter: QUARTZ (uniform, no-seal, stain-proof) over granite',
        'Board: BWP at sink/wet, BWR/HDHMR elsewhere — NO particleboard',
        'Hardware: BLUM soft-close in the kitchen (lifetime); Hettich acceptable in guest areas',
        'Handles: gola on uppers + real handles on base/parent-used units (grip for elderly)' ],
      Modular:[
        'Kitchen: L-shape, tall oven+microwave tower + tall pantry pull-out',
        'Parents’ room + Aanya: SLIDER wardrobe (no swing, elderly-safe, tight room)',
        'Master: hinged warm-oak wardrobe + loft + dresser with mirror',
        'Living: TV unit + LIT ALUMINIUM-GLASS DISPLAY (for dinnerware)',
        'Aanya: study desk; foyer shoe cabinet' ],
      Services:[
        'False ceiling + cove lighting: living + master (waterproof ceiling in kitchen)',
        'Wallpaper: living feature wall + every bedroom (playful in Aanya’s, calm in master)',
        'Rest stays developer base paint — no designer repaint (only add where it earns its place)' ],
      Loose:['Requested now: master bed, dining table','Recommended later: sofa, rugs, styling (phase two)'],
      Appliances:['Chimney Faber/Elica · Hob Faber 4-burner · Built-in oven Bosch · Quartz composite sink'],
      NonNegotiables:['Wardrobe in every bedroom','Elderly-safe: sliders + easy grip + no hazards','Aanya’s study','Low-maintenance surfaces','Kitchen & parents’ room not phased'] },
    // their own colours (PD, 15 Oct 2026: no white, every brief different), from "wood-led (oak), no white kitchen": a rustic
    // beige wood kitchen, natural oak wardrobes, a walnut TV wall with the lit glass display, oak on the rest
    signals:{ budgetPeak:1750000, wants:['w_bed','w_dining'], stylePrefs:['warm','matte','timeless','wood'], finish:'oak', counter:'quartz',
      styles:{ kitchen:'ks_rustic_beige', wardrobe:{ '*':'ws_w_tinge_of_earth' }, tv:'ts_tv_tinge_of_earth' },
      mustHaves:['slider wardrobes (elderly)','no sharp corners','Aanya study','durable matte kitchen','soft-close Blum'],
      decor:{ wallpaper:['living','bed'], falseCeiling:['living','kitchen','bed'], lighting:['living','kitchen','bed'],
        // what the visit adds (17 Oct 2026, the rest of the catalogue): Nikhil's parents want the entrance screened from
        // the living; warm pleated curtains, a dark room for the parents' afternoon rest; a printed panel behind the
        // master bed and a classic dado where the family eats
        curtains:['living','bed'], curtainLook:{ living:{ look:'pleat', colour:'#9a7b5a' }, bed:{ look:'blackout', colour:'#5b4a3a' } }, pelmet:['living'],
        partition:[{ between:'foyer-living', look:'jaali' }],
        panelling:[{ room:'master', wall:'bed', look:'printed' }, { room:'living', wall:'dining', look:'dado' }] },
      // two cooks and the parents: a microwave for reheating; drawers the parents can reach, long hanging for Meera's
      // sarees; the queen bed and sofa photos they chose
      appliances:['hob','chimney','microwave'], internals:['drawers','hanging','longHang'], liked:['HL-BED-AURORA-Q','HL-SOFA-ZENITH-3S'] },
    persona:{ analyst:0.45, visionary:0.30, saver:0.15, sprinter:0.10 },
    purpose:{
      head:'One home that works for three generations under one roof.',
      lead:'You came to us for a home that holds all of you: two cooks sharing one kitchen, parents who move through it with ease, a corner that’s Aanya’s own, and room for the whole family when the festivals arrive.',
      points:[
        'A kitchen two cooks share without ever getting in each other’s way.',
        'Sliders and easy-reach storage, so your parents move through their room without a second thought.',
        'A study and a wardrobe that are Aanya’s own.',
        'A living and dining that open up for the fourteen who arrive at Diwali.' ] },
    narrate:{
      kitchen:'Two cooks and a young child — a durable matte membrane kitchen, quartz counter, Blum soft-close, a tall pantry pull-out and oven tower.',
      bedrooms:'Slider wardrobes for your parents’ ease, a warm oak master with a dresser, and a playful study-and-wallpaper room for Aanya.',
      living:'A warm feature wall with a lit glass display for your dinner set, and a cove-lit false ceiling for the family evenings you host.',
      loose:'The bed and dining table now; sofa and styling phased into stage two, as we agreed.' },
  },

  // ===== Earlier-stage pipeline leads (no store visit yet — not ready to design) =====
  sheikh: {
    id:'HL-5988', name:'Farah & Imran Sheikh', stage:'sales', designer:'—', rm:'Rekha',
    salesforce:{ meeting:'Inbound web enquiry, Thu 18:40', intent:'Full 3 BHK interiors, timeline flexible', config:'3 BHK', area:1650, project:'Brigade Cornerstone' },
    isa:{ by:'Priya (Inside Sales)', text:
`Web enquiry, Farah responded. Couple with a 6-month-old; new 3 BHK. Want the full home done but "no rush, want to get it right".
Interested in a safe, low-maintenance home for the baby. Qualified as warm — handed to sales for a proper budget conversation.` },
    salesCall:{ by:'Rekha (sales)', budget:'₹9–11L, still exploring', occupants:'Couple + 6-month-old', visit:'Tentative next weekend', notes:'Warm, not yet committed to a date. Baby-safe finishes, easy-clean surfaces. Wants to see options before locking budget. Likely storage-led kitchen + wardrobes first, living later.' },
  },
  deepa: {
    id:'HL-6001', name:'Deepa Krishnan', stage:'sales', designer:'—', rm:'Rekha',
    salesforce:{ meeting:'Referral, Fri 11:10', intent:'Compact premium 2 BHK, works from home', config:'2 BHK', area:1100, project:'Prestige Lakeside Habitat' },
    isa:{ by:'Priya (Inside Sales)', text:
`Referred by an existing customer. Deepa works from home; wants a calm, put-together 2 BHK with a proper study corner. Quality-conscious.
Qualified and warm — passed to sales for budget + a store visit.` },
    salesCall:{ by:'Rekha (sales)', budget:'₹8–10L, quality over quantity', occupants:'Single professional, WFH', visit:'Being scheduled', notes:'Design-aware, wants a considered look — muted palette, good storage, a dedicated desk. Willing to spend on finish where it shows. Store visit to be booked.' },
  },
  menon: {
    id:'HL-6012', name:'Sneha & Aditya Menon', designer:'Nisha', rm:'Priya',
    salesforce:{ meeting:'Inbound web enquiry, Mon 19:20', intent:'New 2 BHK just possessed: the whole home, finished', config:'2 BHK', area:1180, project:'Sobha Dream Acres' },
    isa:{ by:'Priya (Inside Sales)', text:
`Inbound enquiry via the website. Sneha picked up — she and Aditya took possession of their 2 BHK last week and want to do up the whole home.
Timeline flexible ("next 2-3 months"). Budget not firm yet — "we want to understand options first". Both work; prefer a weekend store visit.
Warm lead, comfortable with a mid-range spend, keen on a modular kitchen and wardrobes to start. Booked a sales callback.` },
    salesCall:{ by:'Priya (sales)', budget:'₹17–19L all-in', occupants:'Couple, both working, one works from home; parents visit from Kochi', visit:'Saturday', notes:'Want the whole home finished, warm and a little playful, not a show flat; a quiet corner to work; friends over for dinner.' },
    // PD, 17 Oct 2026: every test home's brief richer (furniture, appliances, panelling, partitions, curtains), each its own
    // colours: the Menons' citrus lime and cobblestone kitchen, honey oak and greige, smoked walnut with a tangerine accent,
    // moss and slate at the windows. Never white
    transcript:{ by:'Designer: Nisha (store visit)', text:
`Sneha: We've just moved in and we don't want to live with half a home for a year. Everything at once, if we can.
Aditya: Warm, a bit playful, but grown up. Not a show flat. I work from home three days a week, so I need a corner that's mine.
Nisha: [photos: kitchens] A citrus lime with cobblestone grey, a warm teak with black, a steel blue.
Sneha: The lime one! It's cheerful but it's not loud. Nothing glossy, please, and no white anywhere.
Nisha: [photos: wardrobes] Honey oak frames with greige doors for your room, mustard and slate blocks for the second bedroom.
Aditya: Both. The second bedroom is my office and the guest room when my parents come from Kochi.
Nisha: [photos: sofas, tables, beds] The Siena three-seater, the walnut lounge chair in terracotta, the low hazel centre table, a four-seater dining in oak and sage, the Ardenwood bed.
Sneha: All of those. And that TV, the fifty-five inch.
Nisha: A grooved panel behind the TV, a fluted wall behind your bed, and a storage partition at the door so you have somewhere for shoes and keys and the living isn't on show from the door.
Aditya: Yes to the partition. A cove ceiling in the living, and soft light.
Nisha: Curtains: moss green pleats in the living, slate blackout in your room, ochre eyelets in the study.
Sneha: Perfect. A chimney that cleans itself, a built-in oven, a big double-door fridge.
Aditya: Seventeen to nineteen, all in.` },
    signals:{ budgetPeak:1850000, wants:[], grade:'premium', stylePrefs:['warm','playful','grown up','matte','one fun colour','soft light'], finish:'oak', counter:'quartz',
      mustHaves:['storage','work from home','guest bed for parents','shoes at the door'],
      styles:{ kitchen:'ks_moody_citrus', wardrobe:{ '*':'ws_w_floral_escape', 'Bedroom 2':'ws_w_mustard_grey' }, tv:'ts_tv_rhea' },
      avoid:['white anywhere','gloss','a show flat'],
      liked:['HL-SOFA-SIENA-3S','LF-CHAIR-LOUNGE','LF-CT-SQUARE-LOW','LF-DIN-4','HL-BED-ARDENWOOD-Q','LF-TV-55-NEOQLED'],
      appliances:['hob','chimneyFilterless','ovenBuiltIn','fridge2DLarge'],
      internals:['hanging','drawers','shelves'],
      decor:{ wallpaper:['Bedroom 2'], falseCeiling:['living','master'], lighting:['living'],
        curtains:['living','bed','kitchen'], pelmet:['living'],
        curtainLook:{ living:{ look:'pleat', colour:'#6e7a4a' }, master:{ look:'blackout', colour:'#2f3b44' }, bed:{ look:'eyelet', colour:'#8a6d4b' }, kitchen:{ look:'roller', colour:'#7b7f72' } },
        panelling:[{ room:'living', wall:'tv', look:'grooved' }, { room:'master', wall:'bed', look:'fluted' }],
        partition:[{ between:'foyer-living', look:'storage' }] } },
    persona:{ analyst:0.40, visionary:0.30, sprinter:0.20, saver:0.10 },
    purpose:{
      head:'A whole home, finished at once: warm, a little playful, and grown up.',
      lead:'You’ve just moved in and didn’t want to live with half a home for a year. You asked for everything at once: warm and a little playful but not a show flat, a corner to work from, a room your parents can stay in, and friends over for dinner.',
      points:[
        'A citrus lime and cobblestone kitchen with a self-cleaning chimney and a built-in oven.',
        'A storage partition at the door for shoes and keys, so the living isn’t on show.',
        'A living room with a grooved TV wall, a cove of soft light and moss-green curtains to the floor.',
        'A study that becomes your parents’ room, and a bedroom with a fluted wall and slate blackout.' ] },
    narrate:{
      kitchen:'The citrus lime and cobblestone kitchen you picked: cheerful but not loud, matte, with a self-cleaning chimney, a built-in oven and a big double-door fridge.',
      bedrooms:'Your room: the Ardenwood bed against a fluted wall, honey oak wardrobes, slate blackout curtains. The second bedroom: mustard and slate wardrobes, wallpaper and ochre curtains, a desk by day and a guest room for your parents.',
      living:'A storage partition meets you at the door; the Siena sofa and the terracotta lounge chair face the grooved TV wall, under a cove of soft light, with the oak dining for four.',
      loose:'Every piece is one you said yes to: the sofa, the lounge chair, the centre table, the dining set, the bed and the TV.' },
  },
  rahul: {
    id:'HL-6033', name:'Rahul Iyer', designer:'Lata', rm:'Priya',
    salesforce:{ meeting:'Store visit, Sat 15:00', intent:'Bachelor 1 BHK — kitchen, wardrobe, a WFH study', config:'1 BHK', area:640, project:'Godrej Woodsman' },
    isa:{ by:'Priya (Inside Sales)', text:
`Rang our number, we called back. Single, moving into a compact 1 BHK. Wants a functional kitchen, one wardrobe and a small work-from-home desk.
Price-sensitive — asked upfront "what's the ballpark for a 1 BHK". Not in a hurry. Shared the floor plan on WhatsApp; visit booked for Saturday.` },
    salesCall:{ by:'Priya (sales)', budget:'about ₹10L all-in', occupants:'Lives alone; works from home three days a week; friends over on weekends', visit:'Saturday', notes:'Careful with money but wants the home to feel designed, not furnished: the kitchen, the desk and a few good pieces.' },
    // PD, 17 Oct 2026: every test home's brief richer; Rahul's stays a compact, careful home, made to feel designed by a
    // few good pieces, a panel behind the bed and proper blinds, in his sky blue and denim
    transcript:{ by:'Designer: Lata (store visit)', text:
`Rahul: I'm on my own, and I work from home three days a week. The desk matters more to me than anything fancy.
Lata: Then the bedroom takes the desk, with a drawer for papers and a shelf above it, and the wardrobe on the opposite wall.
Rahul: The kitchen is small. I cook dinner most nights, nothing elaborate. I need the counter clear and the gas and sink sorted.
Lata: A straight kitchen: a base run with the sink, the hob over a drawer unit, wall cabinets above, and lofts for things you use once a year.
Rahul: Keep it simple and easy to wipe. One cheerful colour, nothing glossy. I don't want it to feel like a rented flat, though.
Lata: [photos] A soft sky blue kitchen and a driftwood grey wardrobe, all matte, granite on the counter.
Rahul: Yes. And a desk I can stand at on long days, with a proper chair.
Lata: [photos: a standing desk in oak, a sage office chair, a small two-seater sofa, a walnut side table, a fifty-inch screen]
Rahul: All of those. Friends come over on weekends, so the sofa matters. A bed with a nice headboard, and a panel behind it.
Lata: Blinds or curtains? Denim blue curtains in the living, dark navy blackout in the bedroom for afternoon calls, a blue roller in the kitchen.
Rahul: Perfect. A four-burner, a chimney that cleans itself, a microwave that bakes, and a regular double-door fridge. Around ten, all in.` },
    signals:{ budgetPeak:1050000, wants:[], grade:'economy', stylePrefs:['minimal','matte','low-maintenance','cheerful','designed, not furnished'], finish:'blue', counter:'granite', mustHaves:['study','storage'],
      // no white (PD, 15 Oct 2026): the wardrobe in Driftwood Grey (matte, as he asked), not Stately Greige; blue on the
      // units no style paints
      styles:{ kitchen:'ks_sky_blue', wardrobe:{ '*':'ws_w_grand_millennial_kids' }, tv:'ts_tv_aphrodite' },
      avoid:['white anywhere','gloss','clutter on the counter'],
      liked:['HL-SOFA-ZENITH-2S','LF-DESK-STAND-110','LF-CHAIR-OFFICE-GREEN','LF-CT-SMALL-WALNUT','HL-BED-LYNORA-Q','LF-TV-50-NEOQLED'],
      appliances:['hob4','chimneyFilterless','microwaveConvection','fridge2D'],
      internals:['hanging','shelves'],
      decor:{ curtains:['living','bed','kitchen'],
        curtainLook:{ living:{ look:'eyelet', colour:'#4f6b82' }, bed:{ look:'blackout', colour:'#2f3e4f' }, kitchen:{ look:'roller', colour:'#5d7f9a' } },
        panelling:[{ room:'bed', wall:'bed', look:'printed' }] } },
    persona:{ saver:0.6, analyst:0.3, visionary:0.05, sprinter:0.05 },
    purpose:{
      head:'A compact home that works as hard as you do.',
      lead:'You live on your own and work from home three days a week. You asked for a kitchen that cooks dinner without fuss, one good wardrobe, a desk you can actually work at, and a home that feels designed rather than rented, near ten lakh.',
      points:['A straight kitchen with the counter kept clear, a chimney that cleans itself and lofts for what you rarely use.','A standing desk and a proper chair, in the quiet of the bedroom.','A headboard against a panelled wall, and navy blackout curtains for afternoon calls.','A two-seater for weekend friends, denim-blue curtains, sky blue and matte, easy to wipe.'] },
    narrate:{
      kitchen:'A straight kitchen in sky blue: sink and hob on one base run, wall cabinets above, a self-cleaning chimney, a microwave that bakes, lofts for the once-a-year things.',
      bedrooms:'The wardrobe on one wall and the standing desk opposite, so the bedroom doubles as your office; the bed’s headboard against a panelled wall, navy blackout at the window.',
      living:'A two-seater and a walnut side table for weekend friends, the fifty-inch screen on the TV unit, denim-blue curtains to the floor.',
      loose:'Every piece is one you said yes to: the sofa, the desk and chair, the side table, the bed and the screen.' },
  },

};
if(window.HLData) HLData.register('personas', {CUSTOMERS:window.CUSTOMERS, CUSTOMER_ORDER:window.CUSTOMER_ORDER});
