# Booking to production: the connected loop

PD, 12 Oct 2026. The apps already pass a home along until the quote. This is the loop from a locked quote to the
factory, played on Ben-T-3020000002 (the open-kitchen 3 BHK), with AI doing the first pass at every step.

## The loop

| # | Who | Where | What happens | The AI does |
|---|---|---|---|---|
| 1 | Designer | SpaceCraft | Lock quote vN, Send to Roster: design, quote, "this quote is the one", BOM and cut list (works today) | Checks the design against the brief before the lock: styles followed, must-haves in, budget |
| 2 | Roster | Ledger rule | The used quote on a home not yet booked sets the payment schedule and sends the booking link | Writes the message: what is in the quote, the booking amount, what booking unlocks |
| 3 | Customer | Customer app | "Book your home": pays 10% in test mode. Roster books the order (OB), makes the receipt, names the team | Answers questions in the app from the record |
| 4 | Measurement executive | InsitePro | Measures the site against the plan, wall by wall; the measurement sheet is filed | Flags walls off by more than the tolerance |
| 5 | Project manager | InsitePro | Masking on the panel-level plan: 3 or 4 changes of a few mm (uneven wall, beam, pipe, switchboard), each with a photo; the masking report is filed | Proposes the changes from the photos and the measured sizes; the PM confirms |
| 6 | SpaceCraft | Reads the ledger | Applies changes up to 25 mm per unit on its own (fillers and made-to-measure units absorb them), re-prices, locks vN+1 "after masking", sends it with the new cut list. Larger changes, or a price change, go to the designer; a price change also needs the customer's yes | Explains the difference: units changed, panels re-cut, price |
| 7 | Customer | Customer app | Sees what changed at site, signs off; pays to 20% as the order goes to R2P | Explains why, and what is next |
| 8 | Customer, factory | Customer app, Roster | Pays 50% of modular and all of services at production start; production starts; the balance before dispatch | Reminds, answers, plans the factory slot |

Every meeting on the way (booking call, measurement visit, masking walk-through, sign-off) has its transcript on the
record; the AI takes the changes and decisions from it, and the customer app's "What we heard" follows.

## Payments (PD, 12 Oct 2026)

Cumulative, split by modular (woodwork) and services, as SpaceCraft's quotes already split them:

| Milestone | Modular | Services | When |
|---|---|---|---|
| Booking and measurement | 10% | 10% | To book |
| Design final, to R2P | 20% | 20% | When the design is final and the order goes for R2P |
| Production start | 50% | 100% | Before production starts in the factory |
| Balance | 100% | 100% | Before dispatch |

## The customer's assistant and its knowledge

One assistant in the customer app. It answers from the home's own record first (dates, money, designs, steps, files,
what we heard), then from the rules (payment schedule, delivery terms, warranty, the steps), the website's approved
facts and SKU Creator's catalogue, and says where each answer comes from. Claude through a local proxy, as Roster's Ask
does, with a scripted answer from the record when the key or network is missing (PD: live with a fallback). It never
invents a date or a price, never shows internal numbers, never asks the customer to pick a material by name. What it
cannot answer goes to the team as a message, and becomes a gap in the knowledge base, listed in Roster.

## Build order

1. Booking: the rule, the test-mode payment in the customer app, OB.
2. Site: the measurement sheet, the panel-level plan and change sheet in InsitePro, the masking report.
3. SpaceCraft follows the site (with Spacecraft Mini: its files).
4. Production-start payment, ready to produce, the factory files.
5. Transcripts at each stage; the AI takes changes and decisions from them.
6. The knowledge base and the customer's assistant.

Each phase is played on 02 from a save point and ends in something to show.

## 02, rebuilt as the demo journey (PD, 12 Oct 2026)

Ben-T-3020000002 is reset and played again from the website, step by step, by the journey player (each step live in
its app or played for you; Back and Reset across every app). What it holds today (quotes v1 to v7, transcripts, the
pinned open-kitchen home) is kept in a save point.

**The customer's looks.** A light, warm, matte home with one fun colour, toddler-safe (no gloss where hands reach):
- Kitchen: Meadow Green and Blonde Wood (`ks_green_meadow`): matte green base units, blonde wood wall units.
- Wardrobes: Greige Oak with a mirror in the master, Driftwood Grey in the toddler's room.
- TV wall: Blonde Wood (`ts_tv_attis`).
- Shown and refused: a dark gloss kitchen (Jet Black and Envy Lime); All White, "too plain, like a hospital"; Chrome
  Yellow, "fun, but shiny".

**The story, act by act.**
1. **Website (PD plays the customer).** Asks the assistant what a 3 BHK costs, says yes or no to looks, gets the
   estimate (test phone, code 1234), which makes the lead: Ben-T-3020000002. Shares the floor plan (WhatsApp Image
   2026-04-21 at 23.34.03, the Lakeside plan); it opens in 3D and now goes to Roster with the lead. Books a studio
   visit. With a key in the website's env file, the assistant answers in its own words from the approved facts.
2. **Recorder.** The first call; the design session (the customer says yes to the green kitchen); the brief from it.
3. **SpaceCraft.** Opens 02 by ID, picks up the shared plan and replays its trace (rooms, doors, windows appear), the
   designer confirms it, Design reveal in the brief's looks: v1.
4. **Options (v2).** One layout, three close options, each a kitchen with a wardrobe material:
   - A: Meadow Green and Blonde Wood kitchen, Greige Oak wardrobes (laminate). The pick.
   - B: Sky Blue kitchen, White lacquered glass wardrobes with a Walnut band (glass).
   - C: Imperial Blue and Blonde Wood kitchen, Natural Oak wardrobes with a mirror (wood grain).
   The customer chooses A at the alignment session; the designer locks v3.
5. **Booking.** Send to Roster; the customer app asks to book; 10% in test mode; booked, team named.
6. **Site and production.** Measurement, masking with 4 changes, SpaceCraft applies them (v4), sign-off and contract,
   20% at R2P, production start (50% of modular, all of services), the factory.

**Who builds what.** This session: the journey player, the website (the plan goes on with the lead; the assistant on
Claude, live with a fallback), the rewritten transcripts and brief, Roster and the customer app, measurement and
masking. Spacecraft Mini: tracing from the shared plan on a Roster home, the reveal and the three options, the list of
SKUs the design is missing, the journey strip, applying site changes. SKU Creator session: the missing SKUs.

## Done

- **Phase 1, booking (12 Oct 2026).**
  - The ledger's rules: a used quote on a home not yet booked sets the split schedule (`splitSchedule` in
    src/model/rules.js) and sends the booking link. The booking payment books the order at the quote in use. A test
    home gets its design team at booking: the designer who met them, P. Naidu and R. Prabhu.
  - The customer app pays a milestone in test mode (the `customer_pay` edit).
  - Checked end to end on a copy of the sandbox: 02 at quote v7, ₹… booked on ₹…. The ledger test
    covers it.
  - The live sandbox needs a restart to load the new rules. Save point: before-booking-loop.
