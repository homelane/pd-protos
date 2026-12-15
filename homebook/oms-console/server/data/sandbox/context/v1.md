# Roster context, version 1

Learnt 2026-10-11 from 3 homes in the test set: 2 booked, 3 with a SpaceCraft design, 0 handed over. Homes: Ben-T-3020000002, Ben-T-3020000003, Ben-T-3020000004.

Rates for sheets, hardware and labour are assumed until finance sets them. Lessons cite the homes that show them; confidence grows with the number of homes.

## Lessons

### Sales: sales.versions (new)
- Finding: Booked homes took 2.5 quote versions on average (2 to 3); the value moved 26.3% from the first quote.
- Action: Show two priced options at the first presentation, compared on Timeline against the move‑in date, so the customer chooses between finished quotes instead of asking for revisions.
- Evidence: Ben-T-3020000003 · confidence low

### Design: design.depth (new)
- Finding: Carcass parts deeper than 598 mm fit one strip across a 1220 mm sheet. At 595 mm, 1 of 3 designed homes would cut 4 fewer sheets each, about ₹….
- Action: Catalogue review: hold base and wardrobe carcass depth at 595 mm where the module allows; shutters and countertop overhang keep the finished depth.
- Evidence: Ben-T-3020000002 · confidence low

### Margin: margin.small_modules (new)
- Finding: Loft Frame and Shutter-2S earns below the floor. Flat labour, packing and install weigh hardest on small modules.
- Action: Price review: Loft Frame and Shutter-2S lists at about ₹… and needs about ₹… to earn the target. Until then, designers bundle them with the unit below.
- Evidence: Ben-T-3020000002, Ben-T-3020000003, Ben-T-3020000004 · confidence high
- Changes: priceReview = Loft Frame and Shutter-2S

### Margin: margin.headroom (new)
- Finding: Project gross margin ran within a range across 3 designed homes, at assumed rates. The thinnest, Ben-T-3020000004, had ₹… of headroom over the floor after the modular discount.
- Action: Show the headroom on the quote before a discount is offered. Below a median 25.9% of module value, a further discount needs a second person.
- Evidence: Ben-T-3020000002, Ben-T-3020000003, Ben-T-3020000004 · confidence high
- Changes: marginFloorPct = 38

### Plan: plan.production_start (new)
- Finding: Production start ran 1 day past Timeline's plan in 1 of 2 planned homes, the first step to slip; handover moved 1 day.
- Action: Timeline keeps 1 day of float before production start on new plans until this stops happening.
- Evidence: Ben-T-3020000003 · confidence low
- Changes: timelineFloat = {"production_start":1}

### Planning: planning.factory (new)
- Finding: Control Tower changed 1 of 2 factory proposals: Bommasandra Unit to Chakan Unit (“Bommasandra Unit full that week; moved to Chakan Unit”).
- Action: Read the reasons into the factory rule; until then the proposal says what was changed last time.
- Evidence: Ben-T-3020000004 · confidence low

### Planning: planning.slot.kept (new)
- Finding: Control Tower kept all 2 slot proposals, deciding in 23 hours on average.
- Action: The slot rule holds; candidates for confirming on their own once the count passes 20 with no change.
- Evidence: Ben-T-3020000003, Ben-T-3020000004 · confidence medium

### Planning: planning.vendor.kept (new)
- Finding: HDS kept all 6 vendor proposals, deciding in 22 hours on average.
- Action: The vendor rule holds; candidates for confirming on their own once the count passes 20 with no change.
- Evidence: Ben-T-3020000003, Ben-T-3020000004 · confidence medium

### Site: site.shortfall (new)
- Finding: Deliveries came short in 1 of 2 homes that reached site: 2 missing, 8 damaged. The project manager raised 2 items from site (1 defective, 1 missing).
- Action: Dispatch checks every panel against the cut list, with panel ids on the packing list; the project manager receives against the same list, so a gap is raised before the crew arrives.
- Evidence: Ben-T-3020000004 · confidence low
- Changes: dispatchCheck = true

### Site: site.onday (new)
- Finding: 5 of 5 site visits were geotagged at the home (100%); 1 on‑day checks of vendor work, none failed.
- Action: Keep geotags required on every on‑site duty.
- Evidence: Ben-T-3020000003, Ben-T-3020000004 · confidence medium

## Guidance the rules read

- sheetsByConfig: {"3 BHK":{"sheets":67,"panels":344,"modules":46,"homes":2},"1 BHK":{"sheets":14,"panels":67,"modules":9,"homes":1}}
- expectedYieldPct: 77
- marginFloorPct: 38
- headroomMedianPct: 25.9

## The homes

| Home | Config | Stage | Quote versions | Sheets | Yield | Margin | Headroom | First slip | Items from site | Ratings |
|---|---|---|---|---|---|---|---|---|---|---|
| Ben-T-3020000002 | 3 BHK | lead | 2 | 78 | 80% | … | ₹… |  |  |  |
| Ben-T-3020000003 | 3 BHK | booked | 3 | 55 | 77% | … | ₹… | production_start +1d |  |  |
| Ben-T-3020000004 | 1 BHK | booked | 2 | 14 | 75% | … | ₹… |  | 2 |  |

## Adopted

Version 1 adopted 2026-10-11 by Leadership (sandbox baseline): first context from the seeded journeys.
Rule changes applied: margin.small_modules, margin.headroom.
Offered, not applied: plan.production_start, site.shortfall.
