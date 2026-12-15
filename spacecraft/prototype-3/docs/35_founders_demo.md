# Founders demo, 15 Dec 2026

PD's working prototype, on this Mac. The story: one home taken from before the order through to production, on SpaceCraft v3 with SKU Creator V3's catalogue, with the chat leading each stage.

**Open:** `http://localhost:5199/editor.html?catalogue=v3`, then the Start box: `demo-founders` (Meridian Park D2, 3 BHK, founders demo). It is a copy of `test-anybody`, priced fresh on V3 by material, its TV console already V3's TV unit, with false ceiling and paint in the living room and bedrooms.

**Before the demo:** restart the 5199 server once (Ctrl-C, then start it again from its terminal tab). It picks up V3's new rules (TV units up to 12 bays) and the pricing release. Then reload the page.

## The checklist

| # | Item | Status | Where |
|---|---|---|---|
| 1 | The chat knows the home's stage and speaks first: Pre-OB, OB to measurement, Measurement to masking, Masking to R2P | Built, tested on a copy (stage 1 to 2 and its message) | `js/coach.js` |
| 2 | TV unit from a photo, made as a fully configured V3 TV unit, edited bay by bay and dragged in 3D | Built; drag fixed and tested 15 Dec; the photo read not re-run today (it spends Claude) | `tvwall.html` (From a picture), `js/tv_wall_home.js`, `js/v3_tvunit.js` |
| 3 | Columns, beams and wall undulations, drawn in 2D and 3D; the units move, narrow or hang lower to fit | Built, tested on a copy: a column moved and took out units with a note, a wall step moved a unit, a beam hung three V3 wall units 271 mm lower | `js/structure.js` |
| 4 | False ceiling and painting, then the services finalised | Built; on the demo home in the living room and bedrooms; stage 3's "Services are final" | Services rail, `js/coach.js` |
| 5 | Walkthrough video file for the customer | Built, tested: 8 rooms recorded and downloaded as WebM (now each room once) | `js/walk_video.js` |
| 6 | V3 pricing: assumed input rates and a multiplier, into the customer quote | Built, tested: kitchen units and the TV unit priced by material and shown in the quotation | `js/v3_price.js`, SKU Creator V3 `src/rules/pricing.mjs` |

## The click path

1. **Stage 1, Pre-OB.** Open `demo-founders`. The chat greets and the Next step card says "Stage 1 of 4 · Pre-OB" with the next step.
2. **TV unit from a photo.** In the living room, select the TV wall, then "Replace the TV wall with a preset" and pick the wall read from PD's photo (marked "Claude, from a picture"). It lays as V3's TV unit in bays. Change a bay (drawers, shutter, open, flap) in the panel; switch to 3D and drag the unit along the wall: it goes where it is dragged. The price changes with each bay.
3. **The quote.** "Quotation" in the top bar: the kitchen and the TV unit carry V3's prices. On the canvas, a unit's "How it's priced" says V3 by material, assumed rates, an estimate (never on the customer's papers).
4. **Book.** On the card, "Mark as booked". The chat moves to stage 2, OB to measurement, and says what it needs.
5. **Walkthrough video.** The card's "Record the walkthrough" (or the chat): the 3D walk goes room by room, about five seconds each, with a red recording bar and Stop; the WebM downloads, and the step is done.
6. **2D drawings, then the measure.** "2D drawings" (on the card, or the top bar's More) opens the drawings; "Measurement is in" moves to stage 3, Measurement to masking.
7. **Columns, beams, wall steps.** The card's "Select a room", then in the kitchen's room panel place a column on the kitchen's base run, a beam over the wall units, a wall that steps out. The units re-fit at once and a note says what moved, narrowed or hung lower. Look at it in 3D.
8. **Services.** False ceiling and paint are in the living room and bedrooms (the price in the top bar opens the budget and this home); "Services are final" on the card.
9. **Stage 4, Masking to R2P.** Sign off ("Open the review"), "Lock quote", then send for production from the card.

## What to say about the numbers

- Every V3 rate is an assumption (Claude's round numbers for the Indian market): boards ₹… to ₹… a m², front finishes ₹… (laminate) to ₹… (PU) a m², hinges ₹… a drawer system ₹… to ₹… a Magic Corner ₹… labour ₹… a part and ₹… a front, 4% packing and transport, then x3.0. At the 25% woodwork discount that is a 55.6% gross margin.
- Example: a 600 mm two-shutter base unit lists at ₹… (₹… after the discount). The demo's 2,100 mm TV unit, 4 bays of 2 drawers, lists at ₹…: drawers are most of it.
- The offer, the design fee and GST are the one price version's, unchanged.

## Not in this demo

- Wardrobes, living storage and wall panels are still the catalogue's (V2) units; "Make it V3" lists what stays and why.
- Measurements come in by hand on the canvas; reading the PM's site measure into columns and beams is not built.
- The video is a file on this Mac; sending it to the customer is a person's step.
