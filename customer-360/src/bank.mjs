// What the generator knows about people: the traits a household can show, in their own words, and the conversations a
// customer has on the way from enquiry to handover. Every trait says what the customer says, wants and fears, how the team
// should talk to them, and what to watch for. Slots in braces are filled from the customer: {age} {lease} {elder} {budget}.
// In a live platform Claude reads each real conversation and writes the episode; here the same fields are written from this
// bank so the demo has thousands of customers that differ in believable ways.

const T = (id, group, label, o) => ({ id, group, label, wants: [], worries: [], said: [], fact: null, tip: null, watch: null, avoid: [], ...o })

export const TRAITS = [
  // ---- the household
  T('young_family', 'household', 'Young family', {
    head: 'a young family with {aAge}', epi: 'a child at home, so safety first', fact: 'Two adults and a child of {age}',
    wants: ['Rounded edges and no sharp corners', 'Surfaces that wipe clean'], worries: ['Child safety around heights and handles'],
    said: ['We have {aAge}, so nothing with sharp corners please.', 'Whatever you pick has to survive crayons and spilled juice.', 'Can the lower drawers be child-locked? The little one opens everything.'],
    tip: 'Start with child-safe details, then looks', avoid: ['sharp corners'],
  }),
  T('joint_family', 'household', 'Joint family', {
    head: 'a three-generation household', epi: 'three generations under one roof', fact: 'Three generations live together: parents, the couple and children',
    wants: ['A pooja corner the elders can reach easily', 'Storage that everyone gets a fair share of'], worries: ['Everyone needing the same space at the same time'],
    said: ['My parents live with us, so the home has to work for everyone, not only for us.', 'Everyone wants a say, so please explain it once to the whole family.', 'The elders wake early; the kitchen cannot be noisy at five.'],
    tip: 'Explain to the whole family together, not one person', watch: 'Decisions can reopen when a relative joins late',
  }),
  T('wfh_couple', 'household', 'Work-from-home couple', {
    head: 'a couple who both work from home', epi: 'both work from home', fact: 'Both adults work from home most days',
    wants: ['A quiet desk with good light for calls', 'A tidy corner behind the camera'], worries: ['Noise and clutter during video calls'],
    said: ['We are both on calls all day, so two proper desks matter more than a fancy living room.', 'The call background has to look tidy, so closed storage behind us.', 'Can the desk be away from the kitchen? The chimney is loud.'],
    tip: 'Talk about their workday before talking finishes',
  }),
  T('newlyweds', 'household', 'Newly married', {
    head: 'a newly married couple', epi: 'a first home after marriage', fact: 'Newly married, moving into their first home together',
    wants: ['A bedroom that feels like theirs', 'A home that can grow with a baby later'], worries: ['Spending too much on the first home'],
    said: ['This is our first home together, so we want to get it right but not stretch too far.', 'Our parents will want to see everything before we say yes.', 'We may have a baby in two years, can we plan for that?'],
    tip: 'Reassure on long-term use; include the parents early',
  }),
  T('empty_nesters', 'household', 'Empty nesters', {
    head: 'a couple whose children have moved out', epi: 'children have left, downsizing', fact: 'Children live abroad or elsewhere; two adults at home, guests in the holidays',
    wants: ['A guest room that works for the grandchildren', 'Easy-reach storage with no climbing'], worries: ['Anything hard to maintain or reach'],
    said: ['The children come twice a year, so one guest room has to do a lot.', 'At our age nothing should need a stool to reach.', 'We want it simple, we do not want to manage a lot of things.'],
    tip: 'Keep options few and choices simple', avoid: ['high lofts that need a stool'],
  }),
  T('single_prof', 'household', 'Single professional', {
    head: 'a single professional', epi: 'lives alone, decides alone', fact: 'One adult in the home; friends visit on weekends',
    wants: ['Low-maintenance finishes', 'A living room that works for friends'], worries: ['Wasting time on follow-ups at work hours'],
    said: ['It is only me, so I do not need a lot, I need it to look good and not take effort.', 'I am in meetings all day, please keep updates short.', 'I host friends on weekends, so seating matters.'],
    tip: 'Short, scheduled updates; no long calls in work hours',
  }),
  T('pets', 'addon', 'Pets at home', {
    head: 'with a dog at home', epi: 'a dog in the house', fact: 'A dog lives in the house',
    wants: ['Scratch-resistant, easy-clean finishes at low height'], worries: ['Claw marks and smell in the lower storage'],
    said: ['We have a labrador, so anything at knee height needs to take scratches.', 'Please no open floor-level shelves, the dog gets into everything.'],
    tip: 'Mention scratch and clean ratings of lower finishes',
  }),
  T('elder_care', 'addon', 'Elder with limited mobility', {
    head: 'with {elder} who walks with a stick', epi: '{elder} has limited mobility', fact: '{elder} lives with them and walks with a stick',
    wants: ['No steps or thresholds on {elder}\'s route', 'A seat in the bathroom and a grab rail'], worries: ['A fall in the new home'],
    said: ['{Elder} walks with a stick, so no loose mats and no thresholds, please.', 'The room should be near the bathroom, and the floor should not be slippery.'],
    tip: 'Ask about the elder\'s daily route before the layout', watch: 'Safety comes before style in every decision', avoid: ['slippery floors', 'thresholds'],
  }),

  // ---- the look they like
  T('warm_earthy', 'style', 'Warm and earthy', {
    head: 'like warm, earthy finishes', epi: 'likes warm, earthy colours', fact: 'Prefers warm wood tones and earthy colours',
    wants: ['Warm wood, one deep accent colour', 'Matte finishes where hands reach'], said: ['We like warm and earthy, like a boutique hotel, not shiny.', 'One deep colour is fine, but the rest should be wood and soft light.', 'Anything high-gloss looks cheap to us.'],
    tip: 'Show wood and matte samples first', avoid: ['high gloss', 'all white'],
  }),
  T('modern_minimal', 'style', 'Modern and minimal', {
    head: 'want a clean, minimal look', epi: 'wants a clean, minimal look', fact: 'Prefers handle-free, clutter-free, minimal design',
    wants: ['Handle-free shutters and flat fronts', 'Closed storage so surfaces stay clear'], said: ['Minimal for us means nothing on the counters, so everything has a closed home.', 'No handles please, we like flat fronts.', 'Fewer colours, fewer lines, that is the whole brief.'],
    tip: 'Keep samples to two or three; show closed-storage plans', avoid: ['visible clutter', 'loud patterns'],
  }),
  T('bold_colour', 'style', 'Bold colour', {
    head: 'want bold colour', epi: 'wants bold colour', fact: 'Likes strong colour contrasts: deep blues, greens or black with an accent',
    wants: ['A bold kitchen colour', 'One feature wall with strong colour'], said: ['We want colour, not beige. A deep blue kitchen would make us happy.', 'Do something brave with the TV wall.', 'Neutral is boring for us.'],
    tip: 'Bring colour boards, not neutral ones', avoid: ['all beige', 'all white'],
  }),
  T('classic_traditional', 'style', 'Classic and traditional', {
    head: 'prefer a classic, traditional look', epi: 'prefers a classic look', fact: 'Prefers classic design: carved details, brass and rich wood',
    wants: ['Rich wood with brass details', 'Panelled shutters and a mandir wall'], said: ['We like classic, with some brass and carving, not too modern.', 'Our old home had a teak look and we miss it.', 'The mandir has to feel like part of the house, not stuck on.'],
    tip: 'Reference classic samples; avoid pushing minimal', avoid: ['stark modern lines'],
  }),
  T('soft_scandi', 'style', 'Soft and light', {
    head: 'like soft, light-toned interiors', epi: 'likes soft, light-toned interiors', fact: 'Prefers sand, oak and soft grey tones with plenty of light',
    wants: ['Oak and sand tones', 'Light that bounces around the rooms'], said: ['We like it airy, oak and sand, soft grey, nothing heavy.', 'Natural light is why we bought this flat, so keep it open.', 'Please no dark wood, it will make the rooms feel small.'],
    tip: 'Show light-wood samples in daylight', avoid: ['dark heavy wood'],
  }),
  T('luxe_contemporary', 'style', 'Luxe contemporary', {
    head: 'want a luxe, contemporary home', epi: 'wants a luxe, contemporary home', fact: 'Prefers rich textures: fluted panels, stone, backlit details',
    wants: ['Fluted panels and backlit details', 'A statement TV wall and a stone-look counter'], said: ['We want it to feel like a five-star lobby when guests come in.', 'Lighting is everything for us, cove lights and backlit panels.', 'We are happy to pay for the finish if it looks right.'],
    tip: 'Lead with finish and lighting; discuss price after', avoid: ['plain flat laminate everywhere'],
  }),
  T('industrial_edge', 'style', 'Industrial edge', {
    head: 'like an industrial, urban look', epi: 'likes an industrial, urban look', fact: 'Prefers dark metal, exposed textures and a charcoal palette',
    wants: ['Charcoal and black metal accents', 'A concrete-look wall'], said: ['Think loft apartment: charcoal, black metal, a bit raw.', 'Exposed texture is fine, we do not want everything polished.', 'We want the kitchen in black with warm lights.'],
    tip: 'Show texture and metal samples', avoid: ['frilly details'],
  }),

  // ---- how they think about money
  T('strict_budget', 'money', 'Firm budget', {
    head: 'hold a firm {budget} ceiling', epi: 'firm budget of {budget}', fact: 'Fixed budget of {budget}, all in',
    wants: ['Everything inside the {budget} ceiling'], worries: ['The quote creeping above {budget}'],
    said: ['We said {budget}, not a rupee more. This is exactly how people end up paying more.', 'Please tell us what each change costs before you make it.', 'I am not worried about today\'s number, I am worried about the direction.'],
    tip: 'Show the running total at every change', watch: 'Budget creep: every upsell re-opens the conversation',
  }),
  T('value_seeker', 'money', 'Compares and negotiates', {
    head: 'compare prices and negotiate', epi: 'compares quotes and asks for a better price', fact: 'Has quotes from other firms and is comparing',
    wants: ['A clear offer in writing', 'A discount that holds, not one that disappears'], worries: ['Paying more than a neighbour did'],
    said: ['Another firm gave us a lower number, can you match it?', 'My neighbour got twenty percent off, why not us?', 'I will book this week if the offer is in writing.'],
    tip: 'Put the offer and its validity in writing, early', watch: 'Will walk if the price is not clearly written down',
  }),
  T('quality_first', 'money', 'Pays for quality', {
    head: 'will pay for finish and brands', epi: 'asks about brands and finish quality', fact: 'Ready to pay more for good hardware and finish',
    wants: ['Named hardware brands', 'A finish that will look the same in ten years'], worries: ['Cheap hardware inside a good-looking shutter'],
    said: ['I do not mind paying more, but I want to know which hinges and channels you use.', 'Show me the cheap option and the good one and tell me honestly what is different.', 'I do not want to redo this in five years.'],
    tip: 'Name the brands; explain the difference honestly',
  }),
  T('emi_planner', 'money', 'Plans around EMI', {
    head: 'plan around a monthly EMI', epi: 'asks how the payment schedule works', fact: 'Funding through a loan; cares about the payment schedule',
    wants: ['A payment schedule that matches the loan release'], worries: ['A payment due before the loan is released'],
    said: ['The loan comes in tranches, so when exactly is each payment due?', 'Can the second payment move to after the bank releases the money?', 'What is the monthly figure if we go for twelve months?'],
    tip: 'Share the payment schedule early and in writing', watch: 'A missed milestone payment can stall production',
  }),
  T('resale_minded', 'money', 'Thinks about resale', {
    head: 'think about rent and resale value', epi: 'thinks about resale and rental value', fact: 'May rent the home or sell in five years',
    wants: ['Neutral choices that a tenant or buyer would like', 'Good warranty papers to hand to the next owner'], worries: ['Over-customising something nobody else will like'],
    said: ['We may rent this out in a few years, so nothing too personal.', 'Will the warranty move to the next owner if we sell?', 'Does this add value or is it only for us?'],
    tip: 'Talk neutral palettes, warranty and transferability',
  }),

  // ---- how they decide
  T('decisive', 'decision', 'Decides fast', {
    head: 'decide quickly', epi: 'decided in the meeting', fact: 'Decides in the meeting once the options are clear',
    said: ['Just tell me the best option, we will decide today.', 'We do not want ten choices. Give us two and we will pick.', 'If it is clear we are ready to move forward.'],
    tip: 'Give two clear options and a next step', watch: 'Leave the meeting with a next step booked, or momentum goes',
  }),
  T('consults_family', 'decision', 'Consults family', {
    head: 'decide only after the family has seen it', epi: 'wants the family to see it first', fact: 'Parents or in-laws weigh in on every big decision',
    worries: ['Deciding without the parents seeing it'],
    said: ['I need to show this to my father before we say yes.', 'Can we do one more visit with my in-laws? They will have opinions.', 'We will let you know after the family discusses it on Sunday.'],
    tip: 'Offer a family visit; send a shareable summary', watch: 'Long gaps after meetings are normal, not a no',
  }),
  T('researcher', 'decision', 'Researches everything', {
    head: 'research before deciding', epi: 'asks for references and reviews', fact: 'Reads reviews and visits other studios before deciding',
    wants: ['References from past customers', 'To see a finished home'], worries: ['Not knowing what others say about us'],
    said: ['Can we speak to a customer whose home was finished recently?', 'I read some reviews, two said delays, what is your answer to that?', 'We are visiting two other studios this weekend.'],
    tip: 'Offer a finished-home visit; answer review concerns head-on', watch: 'Compares you directly against two or three other studios',
  }),
  T('delegator', 'decision', 'Leaves it to the designer', {
    head: 'leave the detail to the designer', epi: 'trusts the designer to decide', fact: 'One partner decides on look and detail; the other signs off',
    said: ['You are the expert, you decide. We trust you.', 'My wife handles all this, just copy her on everything.', 'Do not send me ten messages, send me the one thing I need to approve.'],
    tip: 'Make decisions for them, then confirm briefly', watch: 'Silence can hide a mismatch; check in before big steps',
  }),
  T('detail_checker', 'decision', 'Checks every detail', {
    head: 'check every drawing and measurement', epi: 'asks for drawings and exact sizes', fact: 'Checks drawings, sizes and material lists line by line',
    wants: ['Every drawing before work starts', 'Exact dimensions in writing'], worries: ['A size that does not match the drawing'],
    said: ['Please send the drawing, I want to check every measurement myself.', 'Which exact board thickness is this? Write it down for me.', 'I noticed the wardrobe is two inches shorter than the first design.'],
    tip: 'Send drawings and specs in writing before asked', watch: 'Small mismatches become big complaints',
  }),

  // ---- what they worry about
  T('delay_anxiety', 'concern', 'Worried about delays', {
    head: 'worry most about handover dates', epi: 'must move in by {lease}', fact: 'Needs to move in by {lease}',
    worries: ['The home not being ready by {lease}', 'No warning if something slips'], wants: ['A handover date in writing', 'A heads-up the moment anything slips'],
    said: ['Our lease ends on {lease}. If it slips we pay two homes\' rent.', 'Please tell us early if anything is going to be late. Surprises are the worst.', 'What is the actual date, not the target date?'],
    tip: 'Give the date in writing and update before they ask', watch: 'Any slip needs a call from the project manager the same day',
  }),
  T('hidden_cost', 'concern', 'Worried about hidden costs', {
    head: 'are wary of hidden costs', epi: 'asks what is not in the quote', fact: 'Wants to know everything the quote does not include',
    worries: ['Extra charges after booking', 'Things "not in scope" showing up later'], wants: ['A list of what is not included'],
    said: ['What is not in this quote? Tell me now, not after we pay.', 'Last time we were charged extra for electricals, is that included here?', 'Is the GST in this number?'],
    tip: 'List what is not included before they ask', watch: 'Any extra charge after booking needs approval before the work',
  }),
  T('finish_quality', 'concern', 'Worried about finish quality', {
    head: 'worry about finish quality', epi: 'worried the finish will not match the sample', fact: 'Had a bad finish experience in a past home',
    worries: ['The finish not matching the sample', 'Edges peeling in a few years'], wants: ['To see the real finish, not a picture'],
    said: ['Our last carpenter\'s edges peeled in a year, how is yours different?', 'Will the colour at home look like the sample or like the screen?', 'Can I see an actual shutter, not a catalogue?'],
    tip: 'Let them touch real samples; explain edge-banding', watch: 'Any snag at inspection is a trust moment',
  }),
  T('dust_mess', 'concern', 'Worried about dust and mess', {
    head: 'worry about dust and mess during the work', epi: 'worried about dust during installation', fact: 'Lives in or next to the home during the work',
    worries: ['Dust during installation', 'Neighbours complaining about noise'], wants: ['Floor and furniture covered during work', 'Work hours that suit the society'],
    said: ['We are staying in the flat during this, how do you handle the dust?', 'The society only allows work between ten and five, is that fine?', 'My mother has asthma, so cutting inside the house worries me.'],
    tip: 'Explain site protection and cleaning in plain steps', watch: 'Society rules and neighbour complaints can stop work',
  }),
  T('warranty_service', 'concern', 'Worried about service after handover', {
    head: 'want to know who to call after handover', epi: 'asks who to call after handover', fact: 'Asked about warranty and service after handover',
    worries: ['No one picking up after the final payment'], wants: ['One number to call for service', 'Warranty papers in writing'],
    said: ['Who do I call if a hinge breaks in two years?', 'Once we pay the last instalment, do you still pick up?', 'Is the warranty on paper, and what does it cover?'],
    tip: 'Name the service route and the warranty in writing',
  }),
  T('design_regret', 'concern', 'Afraid of choosing wrong', {
    head: 'are afraid of choosing wrong', epi: 'afraid of regretting a choice', fact: 'Changes mind often; wants to see things before committing',
    worries: ['Regretting a colour or layout after it is built'], wants: ['To see the design in 3D before it is made'],
    said: ['What if we do not like the colour once it is built?', 'Can we see it in 3D from every side first?', 'We changed the kitchen layout three times, is that okay?'],
    tip: 'Show 3D walkthroughs; record each change and why', watch: 'Late changes after production starts are expensive',
  }),

  // ---- how they live
  T('heavy_cook', 'lifestyle', 'Cooks every day', {
    head: '', epi: 'cooks every day, needs a strong chimney', fact: 'Cooks full Indian meals twice a day; heavy tadka and frying',
    wants: ['A powerful chimney and a deep sink', 'Pull-outs for masala and oil'], worries: ['Oil on the walls and smell in the living room'],
    said: ['I cook twice a day, with a lot of tadka, so the chimney has to be strong.', 'A deep sink please. I wash big vessels every day.', 'Where do the masala boxes go? They are always on the counter.'],
    tip: 'Talk workflow: chimney, sink, masala storage',
  }),
  T('entertains', 'lifestyle', 'Hosts often', {
    head: '', epi: 'hosts family and friends often', fact: 'Hosts family and friends often, ten or more at a time',
    wants: ['Seating for ten and a bar or crockery unit', 'A kitchen that is hidden from guests'], worries: ['Not enough seating when family visits'],
    said: ['We have ten people over almost every month, so the dining table has to stretch.', 'A crockery unit with glass, so we can show the good sets.', 'The kitchen should not be the first thing guests see.'],
    tip: 'Plan around guest flow; show the dining layout',
  }),
  T('pooja_unit', 'lifestyle', 'Needs a pooja unit', {
    head: '', epi: 'needs a proper pooja unit', fact: 'Daily pooja; wants a dedicated unit',
    wants: ['A pooja unit with its own light', 'A spot that is not under a staircase or next to the bathroom'], worries: ['Putting the pooja in the wrong direction'],
    said: ['The pooja is the heart of the home, it needs its own space and light.', 'Which direction will it face? Our family follows vastu.', 'Can it have a door we can close when we are not using it?'],
    tip: 'Ask early about direction and placement; do not default it', watch: 'A wrongly placed pooja can reopen the whole layout',
  }),
  T('plants_light', 'lifestyle', 'Loves plants and light', {
    head: '', epi: 'loves plants and a bright balcony', fact: 'Keeps many plants; wants a bright balcony corner',
    wants: ['A balcony corner for plants', 'Windows left clear of tall units'], worries: ['Tall units blocking the window light'],
    said: ['We grow a lot of plants, so the balcony corner matters to us.', 'Please do not put a tall unit in front of the east window.', 'Can the planters be built in?'],
    tip: 'Protect windows and balcony in layouts',
  }),
  T('gaming_setup', 'lifestyle', 'Has a gaming or hobby setup', {
    head: '', epi: 'has a gaming and hobby setup', fact: 'Teenage son has a gaming setup; the household has hobbies that need space',
    wants: ['A desk with cable management and ventilation', 'A display shelf for collectibles'], worries: ['Cable mess and a hot, cramped corner'],
    said: ['He games for hours, so the desk needs real cable management.', 'Can the shelf have lights? He collects figures.', 'The PC gets hot, so please leave space behind.'],
    tip: 'Ask about the setup before drawing the desk',
  }),
  T('sarees_wardrobe', 'lifestyle', 'Long hanging, many sarees', {
    head: '', epi: 'needs long hanging for sarees', fact: 'Large saree and ethnic-wear collection',
    wants: ['Long hanging for sarees', 'A pull-out for accessories'], worries: ['Not enough hanging height for the long clothes'],
    said: ['I have forty sarees, so long hanging is not optional.', 'Drawers for jewellery that lock, please.', 'Can the shelf be deep enough for a stack of folded sarees?'],
    tip: 'Measure the clothes, not the wardrobe',
  }),
  T('library_books', 'lifestyle', 'Reads and collects books', {
    head: '', epi: 'has a large book collection', fact: 'Large book collection; reading corner needed',
    wants: ['A floor-to-ceiling bookshelf', 'A reading corner by the window'], worries: ['Shelves bending under the weight'],
    said: ['We have around a thousand books, so the shelves must be strong.', 'A reading corner with a lamp is the first thing we want.', 'Will the shelf bend under books over time?'],
    tip: 'Talk shelf spans and load; protect a reading corner',
  }),

  // ---- how they like to be reached
  T('whatsapp_first', 'comms', 'Prefers WhatsApp', {
    head: '', epi: 'prefers WhatsApp to calls', fact: 'Prefers WhatsApp over calls',
    said: ['Please message me on WhatsApp, I rarely pick up unknown numbers.', 'Send it as a message, I will reply when I can.'],
    tip: 'Message first; call only for something urgent', channel: 'WhatsApp',
  }),
  T('evening_calls', 'comms', 'Calls after seven', {
    head: '', epi: 'free only after seven in the evening', fact: 'Can only talk after 7 pm',
    said: ['I am in office till seven, please call after that.', 'Weekdays are hard, call me after seven or on Sunday.'],
    tip: 'Call after 7 pm, never in office hours', channel: 'Call, after 7 pm',
  }),
  T('formal_email', 'comms', 'Likes email and documents', {
    head: '', epi: 'wants everything in an email', fact: 'Wants decisions and dates in writing by email',
    said: ['Please send it as an email so I can file it.', 'Can you put the dates in an email, not only on a call?'],
    tip: 'Follow every call with an email summary', channel: 'Email',
  }),
  T('weekend_visits', 'comms', 'Meets only on weekends', {
    head: '', epi: 'can visit only on weekends', fact: 'Meetings and site visits only on weekends',
    said: ['We can only come on Saturdays, can the designer be there?', 'Site visits only on Sunday morning for us.'],
    tip: 'Book weekend slots two weeks ahead', channel: 'In person, weekends',
  }),
]
export const TRAIT = Object.fromEntries(TRAITS.map((t) => [t.id, t]))
export const byGroup = (g) => TRAITS.filter((t) => t.group === g)

export const LANGUAGES = { Bengaluru: ['English', 'Kannada', 'Hindi'], Hyderabad: ['English', 'Telugu', 'Hindi'], Pune: ['English', 'Marathi', 'Hindi'], Chennai: ['English', 'Tamil'], Mumbai: ['English', 'Hindi', 'Marathi'], 'Delhi NCR': ['English', 'Hindi', 'Punjabi'] }
export const LOCALITIES = {
  Bengaluru: ['Whitefield', 'HSR Layout', 'Sarjapur Road', 'Yelahanka', 'Jayanagar', 'Electronic City'], Hyderabad: ['Gachibowli', 'Kondapur', 'Kukatpally', 'Miyapur'],
  Pune: ['Hinjewadi', 'Baner', 'Wakad', 'Kharadi'], Chennai: ['OMR', 'Velachery', 'Porur', 'Perumbakkam'], Mumbai: ['Thane', 'Powai', 'Navi Mumbai', 'Kandivali'], 'Delhi NCR': ['Noida', 'Gurugram', 'Dwarka', 'Ghaziabad'],
}
export const LEAD_SOURCES = [['Website estimate', 38], ['Referral', 18], ['Google ads', 14], ['Meta ads', 12], ['Walk-in', 10], ['Architect partner', 5], ['WhatsApp campaign', 3]]

// ---- conversations: what each kind is, who is in it, how it opens and what it usually ends with
export const KINDS = {
  enquiry: { title: 'Enquiry', channels: [['whatsapp', 4], ['app', 3], ['bot', 3]], by: ['assistant'], opener: ['Hi, thanks for your estimate request. What kind of home are you planning for?', 'Welcome. Can I ask the size of your home and when you plan to move in?'], close: ['Thanks, a HomeLane designer will call you soon.'], decided: ['A first call is booked'], promise: ['A sales champ calls them within a day'] },
  first_call: { title: 'First call', channels: [['call', 1]], by: ['sales_champ'], opener: ['Hello, this is {sales} from HomeLane. I got your enquiry. Is this a good time to talk for ten minutes?'], close: ['I will send the studio details and a time that suits you.'], decided: ['Studio visit to be booked'], promise: ['Send the studio address and slots'] },
  confirm: { title: 'Confirmation chat', channels: [['whatsapp', 1]], by: ['sales_champ'], opener: ['Hi, confirming your studio visit. Shall I keep the slot?'], close: ['Great, see you then.'], decided: ['Studio visit confirmed'], promise: ['Share the location pin and parking details'] },
  studio_visit: { title: 'Studio visit', channels: [['in_person', 1]], by: ['sales_champ', 'designer'], opener: ['Welcome to the studio. Shall we start with the kitchen or the wardrobes?'], close: ['We will prepare a first design based on this and set up a design session.'], decided: ['First design to be prepared'], promise: ['Share the first design and an estimate'] },
  design_session: { title: 'Design session', channels: [['video', 3], ['in_person', 2]], by: ['designer'], opener: ['I have the layout ready, let me walk you through it room by room.', 'Here is the revised design with the changes from last time.'], close: ['I will update the design with this and send it by evening.'], decided: ['Design updated with their changes'], promise: ['Send the updated design with the quote'] },
  quote_call: { title: 'Quote discussion', channels: [['call', 1]], by: ['sales_champ'], opener: ['I have the quote ready. Shall I walk you through what is in it?'], close: ['I will send the offer in writing today.'], decided: ['Offer to be sent in writing'], promise: ['Send the written offer with its validity date'] },
  booking: { title: 'Booking', channels: [['call', 2], ['in_person', 1]], by: ['sales_champ'], opener: ['Congratulations on deciding. Here are the next steps for the booking.'], close: ['Welcome to HomeLane. Your project manager will call you in two days.'], decided: ['Booked; payment link sent'], promise: ['Project manager introduces themselves within two days'] },
  handoff_call: { title: 'Project manager introduction', channels: [['call', 1]], by: ['project_manager'], opener: ['Hello, I am {pm}, your project manager from here to handover. I have read everything so far.'], close: ['I will send the plan with dates this week.'], decided: ['Plan with dates to be shared'], promise: ['Send the project plan and handover date'] },
  measurement: { title: 'Site measurement', channels: [['in_person', 1]], by: ['designer', 'project_manager'], opener: ['We are here to take the final measurements. Can we check the rooms one by one?'], close: ['We will update the drawings with the exact sizes.'], decided: ['Drawings to be updated with site sizes'], promise: ['Send the final drawings for sign-off'] },
  check_in: { title: 'Project check-in', channels: [['call', 3], ['whatsapp', 2]], by: ['project_manager'], opener: ['This is {pm}. A quick update on where your home is.', 'Checking in, your materials are moving through production. Anything you want to ask?'], close: ['I will update you again in a week or sooner if something changes.'], decided: ['Next update in a week'], promise: ['Call again within a week'] },
  delivery_call: { title: 'Delivery planning', channels: [['call', 1]], by: ['project_manager'], opener: ['Your materials are ready to ship. Which day suits you for delivery?'], close: ['We will deliver on the day we agreed.'], decided: ['Delivery date fixed'], promise: ['Confirm the delivery date in writing'] },
  inspection: { title: 'Pre-handover inspection', channels: [['in_person', 1]], by: ['project_manager', 'designer'], opener: ['Let us walk through each room and note anything you want fixed.'], close: ['I will log the snags and give you dates for each fix.'], decided: ['Snag list agreed'], promise: ['Fix all snags within a week'] },
  handover: { title: 'Handover', channels: [['in_person', 1]], by: ['project_manager'], opener: ['Congratulations, here are the keys and the warranty papers.'], close: ['For service, this is the number to call.'], decided: ['Handed over; warranty papers given'], promise: ['Service visit within two days of any call'] },
}
export const ACKS = ['Noted, I will flag that for the design.', 'That is helpful, I will keep that in mind.', 'Understood, I will note it on your file.', 'Thanks for telling me, that changes how we plan it.', 'Good to know, let me make sure the team sees that.']
export const GENERIC_CUSTOMER = ['Okay, that sounds fine.', 'Sure, please go ahead.', 'Let me think and come back to you.', 'Can you send this on WhatsApp?']
export const STAGE_ORDER = ['lead', 'first_call', 'visited', 'designing', 'booked', 'production', 'handed_over']
export const STAGE_LABEL = { lead: 'New lead', first_call: 'First call done', visited: 'Visited studio', designing: 'In design', booked: 'Booked', production: 'In production', handed_over: 'Handed over' }
// the conversations a customer has had by each stage, in order
export const STAGE_CONVOS = {
  lead: ['enquiry'],
  first_call: ['enquiry', 'first_call'],
  visited: ['enquiry', 'first_call', 'confirm', 'studio_visit'],
  designing: ['enquiry', 'first_call', 'confirm', 'studio_visit', 'design_session', 'design_session', 'quote_call'],
  booked: ['enquiry', 'first_call', 'confirm', 'studio_visit', 'design_session', 'design_session', 'quote_call', 'booking', 'handoff_call'],
  production: ['enquiry', 'first_call', 'confirm', 'studio_visit', 'design_session', 'design_session', 'quote_call', 'booking', 'handoff_call', 'measurement', 'check_in', 'check_in', 'delivery_call'],
  handed_over: ['enquiry', 'first_call', 'confirm', 'studio_visit', 'design_session', 'design_session', 'quote_call', 'booking', 'handoff_call', 'measurement', 'check_in', 'check_in', 'delivery_call', 'inspection', 'handover'],
}
// which conversation first shows each group of traits
export const REVEAL_AT = { household: ['first_call', 'enquiry'], addon: ['first_call', 'studio_visit'], comms: ['enquiry', 'first_call'], money: ['first_call', 'studio_visit'], style: ['studio_visit', 'design_session'], decision: ['studio_visit', 'design_session', 'quote_call'], concern: ['design_session', 'quote_call', 'booking', 'studio_visit'], lifestyle: ['studio_visit', 'design_session'] }
