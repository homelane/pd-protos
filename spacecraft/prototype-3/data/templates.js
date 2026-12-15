/* ===================== data/templates.js =====================
   Template homes: real floor plans, ready to be designed with the HomeLane catalogue. Pure data,
   loaded before the engine and registered with HLData like the other data files.

   The three plans below were traced from test-plans/ (js/plantrace.js), scaled from the room sizes
   printed on each plan, then hand-corrected against the drawing (ducts and outdoor recesses dropped,
   open kitchens split from dining, missed balconies and foyers added).

   rooms: [label, rtype, x, y, w, h, role, group] in FEET, along wall centre-lines.
     rtype drives doors, windows and services (bed, living, kitchen, toilet, dress, utility, passage,
     balcony, vestibule, service ...); role tells the design reveal which room is which (bed1 = master,
     bed2, bed3, living, kitchen, dress, foyer); rooms sharing a group are one open space (no wall).
   doors: corrections to the rule-based doors: remove [a, b] pairs, add [a, b, width ft, end]
     where end 'a' tucks the door to the left/top end of the shared wall and 'b' to the right/bottom. */
const HOME_TEMPLATES = [
  { id:'lakeside-3bhk', name:'Lakeside 3 BHK', bhk:'3 BHK', builtin:true,
    line:'3 BHK · 2037 sq.ft · Prestige Lakeside Habitat',
    source:'The sample plan: Prestige Lakeside Habitat, 1,883 sq ft (SBA). Same plan as test-plans/WhatsApp Image.' },

  { id:'type-b3', name:'Type B3', bhk:'3 BHK',
    line:'3 BHK · 1,498 sq.ft SBA · Type B3, Wing 4',
    source:'Builder brochure: Type B3, 3 BHK, SBA 1,498 sq ft, carpet 1,001 sq ft (test-plans/3-bhk-1498-sq-ft.jpg)',
    rooms:[
      ['M. Bedroom',        'bed',       0,     11.89, 11.55, 13.63, 'bed1'],
      ['Bedroom 2',         'bed',       11.55, 0,     11.38, 11.89, 'bed2'],
      ['Bedroom 3',         'bed',       22.93, 0,     10.99, 11.89, 'bed3'],
      ['Bathroom 1',        'toilet',    11.55, 16.38, 5.74,  9.14],
      ['Bathroom 2',        'toilet',    6.08,  2.78,  5.47,  9.12],
      ['Bathroom 3',        'toilet',    17.3,  16.38, 5.63,  9.14],
      ['Passage',           'passage',   11.55, 11.89, 13.56, 4.49,  null,     'LD'],
      ['Dining',            'living',    25.11, 11.89, 8.82,  11.16, null,     'LD'],   // brochure: dining 8'9" x 10'6"
      ['Living',            'living',    33.93, 5.29,  11.6,  17.76, 'living', 'LD'],   // brochure: living 11'0" x 17'1"
      ['Foyer',             'vestibule', 40.61, 23.05, 4.92,  4.55,  'foyer',  'LD'],
      ['Kitchen',           'kitchen',   27.45, 23.05, 9.62,  8.87,  'kitchen'],
      ['Utility',           'utility',   22.93, 26.0,  4.52,  5.92],
      ['Balcony',           'balcony',   33.93, 0,     11.6,  5.29],
    ],
    doors:{ remove:[['Bedroom 3','Passage'],['Bedroom 3','Balcony'],['Living','Kitchen']], add:[['Bedroom 3','Dining',2.9,'a']] } },

  { id:'open-kitchen-3bhk', name:'Open-kitchen 3 BHK', bhk:'3 BHK',
    line:'3 BHK · open kitchen and dining',
    source:'Architect-style plan with an open kitchen (test-plans/ChatGPT Image). AI-generated, so its printed sizes are approximate.',
    rooms:[
      ['M. Bedroom',        'bed',       0,     18.3,  11.1,  16.6,  'bed1'],
      ['Bedroom 2',         'bed',       11.1,  22.4,  12.07, 12.5,  'bed2'],
      ['Bedroom 3',         'bed',       23.17, 22.4,  11.45, 12.5,  'bed3'],
      ['Bathroom 1',        'toilet',    0,     12.55, 9.29,  5.75],
      ['Bathroom 2',        'toilet',    14.98, 12.55, 8.19,  5.75],
      ['Passage',           'passage',   11.1,  18.3,  12.07, 4.1,   null,     'KDL'],
      ['Kitchen',           'kitchen',   28.18, 0,     9.64,  10.3,  'kitchen','KDL'],
      ['Dining',            'living',    23.17, 10.3,  14.65, 12.1,  null,     'KDL'],
      ['Foyer',             'vestibule', 37.82, 9.03,  6.0,   4.7,   'foyer',  'KDL'],
      ['Living cum dining', 'living',    37.82, 13.73, 9.07,  16.6,  'living', 'KDL'],
      ['Living nook',       'living',    34.62, 22.4,  3.2,   7.93,  null,     'KDL'],
      ['Utility',           'utility',   23.17, 0,     5.01,  10.3],
      ['Balcony',           'balcony',   34.62, 30.33, 12.27, 4.57],
    ],
    doors:{ add:[['Bedroom 3','Dining',2.9,'b']] } },

  // design review (7 Oct 2026): the open space is planned as kitchen on the entrance side, dining in the
  // middle, and a small sitting area with a 2-seater in the strip the builder marks as kitchen; no TV unit
  { id:'compact-2bhk', name:'Compact 2 BHK', bhk:'2 BHK',
    line:'2 BHK · 530 sq.ft carpet (RERA)',
    source:'Builder plan: 2 BHK, RERA carpet 530 sq ft with a double-height balcony (test-plans/vrc1vkt...jpg). Open space re-planned in design review: L-kitchen on the entrance side, dining by the balcony, a 2-seater in the strip.',
    rooms:[
      ['M. Bedroom',        'bed',       31,    0,     11.56, 10.52, 'bed1'],
      ['Bedroom 2',         'bed',       4.91,  0,     10.53, 10.52, 'bed2'],
      ['Kitchen',           'kitchen',   15.44, 0,     7.5,   7.0,   'kitchen','LK'],
      ['Passage',           'passage',   15.44, 7.0,   7.5,   3.52,  null,     'LK'],
      ['Dining',            'living',    22.94, 0,     8.06,  10.52, null,     'LK'],
      ['Living',            'living',    15.44, 10.52, 15.56, 5.08,  'living', 'LK'],   // no foyer: the main door opens into the living room (PD, 13 Dec 2026)
      ['Toilet 1',          'toilet',    34.55, 10.52, 8.0,   5.08],
      ['Toilet 2',          'toilet',    0,     10.52, 8.04,  5.08],
      ['Utility',           'utility',   31,    10.52, 3.55,  5.08],
      ['Balcony',           'balcony',   22.8,  -3.6,  8.2,   3.6],
    ],
    doors:{ add:[['M. Bedroom','Dining',2.9,'b'],['Utility','Living',2.5]], main:['Living','L'] },   // the main door where the builder drew it
    windows:{ remove:[['Living','B'],['Living','L']] } },   // the south wall a plain wall for the TV unit (PD, 13 Dec 2026)

  // The Roster test journeys' homes (data/roster_ids.js maps each customer ID to its plan). Drawn for the journey's
  // size, not traced from a builder's plan: test data, like the journeys themselves.
  { id:'test-2bhk-1180', name:'2 BHK, 1,180 sq.ft', bhk:'2 BHK',
    line:'2 BHK · 1,180 sq.ft SBA · Roster test journey Ben-T-3020000001',
    source:'Drawn for the test journey Ben-T-3020000001 (2 BHK, 1,180 sq ft SBA, about 900 sq ft carpet). The kitchen opens from the passage, so both long walls stay free for a parallel kitchen. Not a builder plan.',
    rooms:[
      ['Living cum dining', 'living',    0,     0,     13,    20,    'living', 'LD'],
      ['Foyer',             'vestibule', 0,     20,    6,     5,     'foyer',  'LD'],
      ['Utility',           'utility',   13,    -4,    8.5,   4],
      ['Kitchen',           'kitchen',   13,    0,     8.5,   15,    'kitchen'],
      ['Passage',           'passage',   13,    15,    19,    4.5],
      ['M. Bedroom',        'bed',       21.5,  0,     12.5,  15,    'bed1'],
      ['Bathroom 1',        'toilet',    32,    15,    6,     8],
      ['Bedroom 2',         'bed',       13,    19.5,  11,    12,    'bed2'],
      ['Bathroom 2',        'toilet',    24,    19.5,  6,     8],
      ['Balcony',           'balcony',   -4,    3,     4,     12],
      ['Balcony',           'balcony',   34,    2,     4,     10],
    ],
    doors:{ remove:[['Kitchen','Living cum dining'],['Kitchen','M. Bedroom']] } },

  { id:'test-1bhk-640', name:'1 BHK, 640 sq.ft', bhk:'1 BHK',
    line:'1 BHK · 640 sq.ft carpet · Roster test journey Ben-T-3020000004',
    source:'Drawn for the test journey Ben-T-3020000004 (1 BHK, 640 sq ft carpet; the bedroom takes the work-from-home desk). The kitchen opens from the passage, so both long walls stay free. Not a builder plan.',
    rooms:[
      ['Living cum dining', 'living',    0,     0,     13,    18,    'living', 'LD'],
      ['Foyer',             'vestibule', 0,     18,    5,     5,     'foyer',  'LD'],
      ['Utility',           'utility',   13,    -4,    7.5,   4],
      ['Kitchen',           'kitchen',   13,    0,     7.5,   13.5,  'kitchen'],
      ['Passage',           'passage',   13,    13.5,  14.5,  4.5],
      ['Bedroom',           'bed',       20.5,  0,     13,    13.5,  'bed1'],
      ['Bathroom',          'toilet',    27.5,  13.5,  6,     8],
      ['Balcony',           'balcony',   -4,    3,     4,     10],
      ['Balcony',           'balcony',   33.5,  2,     4,     9],
    ],
    doors:{ remove:[['Kitchen','Living cum dining'],['Kitchen','Bedroom']] } },
];
if(window.HLData) HLData.register('templates', {HOME_TEMPLATES:HOME_TEMPLATES});
