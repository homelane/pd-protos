# Context packs

Built 14 Oct 2026 by `node packs.mjs` from the 14 Oct 2026 crawl of homelane.com (3,894 pages) and designcafe.com (3,471 pages). Rebuilt on every `npm run all`; don't edit by hand.

Each pack gathers what both brands already say about one topic or city: the questions people ask with each brand's answer, the numbers the sites state (with their contradictions), how pages on the topic are organised, the passages worth reusing and the source pages. Use one to write a new page: read it, or paste it into Claude with a brief.

Two rules carry over from the website: **numbers here are stated, not approved** (settle them in the facts layer first), and **customers never pick materials by name** (the materials pack is for explaining outcomes).

For anything a pack doesn't cover, search everything: `node query.mjs "words"` (sections), `--faq` (questions), `--sql` (any query on `data/content.db`).

## Start here

| Pack | For | Questions | Passages | Pages | Size |
|---|---|---|---|---|---|
| [Brand facts as stated](_brand-facts.md) | the facts layer |  |  |  | 21 KB |
| [Studios and experience centres](_studios.md) | studio pages |  |  |  | 39 KB |
| [Question bank](_question-bank.md) | planning | 20606 |  |  | 40 KB |

## Topics

| Pack | For | Questions | Passages | Pages | Size |
|---|---|---|---|---|---|
| [Home interiors: what it costs](cost-home-interiors.md) | Cost pages; the assistant's price answers | 40 | 20 | 633 | 56 KB |
| [1BHK homes](cost-1bhk.md) | 1BHK cost and planning page | 40 | 20 | 691 | 54 KB |
| [2BHK homes](cost-2bhk.md) | 2BHK cost page | 40 | 20 | 856 | 52 KB |
| [3BHK homes](cost-3bhk.md) | 3BHK cost page | 40 | 20 | 1232 | 52 KB |
| [4BHK homes, villas and large homes](cost-4bhk-villa.md) | Large-home page | 40 | 20 | 629 | 57 KB |
| [Modular kitchens](modular-kitchen.md) | Kitchen pages | 40 | 20 | 777 | 47 KB |
| [Kitchen layouts: L, U, parallel, straight, island](kitchen-layouts.md) | Kitchen layout pages and the layout helper | 40 | 20 | 888 | 51 KB |
| [Kitchen cost](kitchen-cost.md) | Kitchen cost page | 40 | 20 | 680 | 57 KB |
| [Wardrobes](wardrobe.md) | Wardrobe pages | 40 | 20 | 717 | 50 KB |
| [Bedrooms](bedroom.md) | Bedroom pages | 40 | 20 | 713 | 42 KB |
| [Kids' rooms](kids-room.md) | Kids' room pages | 40 | 20 | 730 | 49 KB |
| [Living rooms and TV units](living-room.md) | Living room and TV unit pages | 40 | 20 | 836 | 56 KB |
| [Dining and crockery units](dining-crockery.md) | Dining pages | 40 | 20 | 752 | 54 KB |
| [Bathrooms](bathroom.md) | Bathroom pages | 40 | 20 | 501 | 56 KB |
| [Pooja rooms and units](pooja-room.md) | Pooja unit pages | 40 | 20 | 724 | 53 KB |
| [Home office and study](home-office.md) | Study and home office pages | 40 | 20 | 723 | 50 KB |
| [False ceilings and lighting](false-ceiling-lighting.md) | Ceiling and lighting pages | 40 | 20 | 547 | 43 KB |
| [Balconies](balcony.md) | Balcony pages | 40 | 20 | 548 | 42 KB |
| [Small homes and space saving](small-homes.md) | Small-home and 1BHK pages | 40 | 20 | 969 | 52 KB |
| [How it works: first call to handover](how-it-works.md) | How it works page; the assistant's process answers | 40 | 20 | 576 | 57 KB |
| [Timelines and moving in](timeline-delivery.md) | Move-in planner and timing answers | 40 | 20 | 991 | 55 KB |
| [Warranty, quality and after-sales](warranty-quality.md) | Warranty and quality answers | 40 | 20 | 1019 | 55 KB |
| [Materials and finishes (designer context)](materials.md) | Explaining outcomes: moisture, wear, cleaning | 40 | 20 | 785 | 52 KB |
| [Payments and EMI](payments-emi.md) | Payments page and answers | 40 | 20 | 814 | 54 KB |
| [Renovation and older homes](renovation.md) | Renovation page | 40 | 20 | 945 | 54 KB |
| [Vastu](vastu.md) | Vastu answers | 40 | 20 | 421 | 42 KB |
| [Design styles](styles.md) | Looks and style answers | 40 | 20 | 992 | 54 KB |
| [Care, cleaning and moisture](care-moisture.md) | Care answers; monsoon and humid cities | 40 | 20 | 817 | 55 KB |
| [Homes to rent out](rental-homes.md) | Rent-ready page | 25 | 20 | 200 | 42 KB |

## Cities and regions

| Pack | For | Questions | Passages | Pages | Size |
|---|---|---|---|---|---|
| [Mumbai, Thane and Navi Mumbai](city-mumbai-region.md) | pages and answers for Mumbai, Thane and Navi Mumbai | 40 | 24 | 86 | 79 KB |
| [Delhi NCR](city-delhi-ncr.md) | pages and answers for Delhi NCR | 40 | 24 | 26 | 74 KB |
| [Bengaluru](city-bangalore.md) | pages and answers for Bengaluru | 40 | 24 | 71 | 77 KB |
| [Ahmedabad](city-ahmedabad.md) | pages and answers for Ahmedabad | 40 | 24 | 55 | 71 KB |
| [Chennai](city-chennai.md) | pages and answers for Chennai | 40 | 24 | 81 | 70 KB |
| [Coimbatore](city-coimbatore.md) | pages and answers for Coimbatore | 40 | 24 | 18 | 66 KB |
| [Hyderabad](city-hyderabad.md) | pages and answers for Hyderabad | 40 | 24 | 59 | 71 KB |
| [Kolkata](city-kolkata.md) | pages and answers for Kolkata | 40 | 24 | 41 | 69 KB |
| [Madurai](city-madurai.md) | pages and answers for Madurai | 40 | 24 | 9 | 63 KB |
| [Mysuru](city-mysore.md) | pages and answers for Mysuru | 40 | 24 | 16 | 61 KB |
| [Pune](city-pune.md) | pages and answers for Pune | 40 | 24 | 34 | 69 KB |
| [Salem](city-salem.md) | pages and answers for Salem | 40 | 19 | 10 | 56 KB |
