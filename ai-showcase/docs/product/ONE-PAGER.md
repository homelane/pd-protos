# AI Showcase: one-pager

> PD's working prototype, a private side project on this Mac. Not HomeLane's system or a HomeLane document. Status: active, four showcases; 9 features built, 1 partial, 0 planned, 3 dropped (from SPEC.html, 15 Nov 2026).

## The business case

- **The problem today.** People hear "AI" and picture a chatbot. The organisation needs to see AI doing real work in a home's own journey: answering a family, catching what a sales champ promised, checking a photo against the design, designing a society before sales walks in.
- **Why now.** Homebook keeps a home's record and SpaceCraft's engine designs and prices from a brief, so each showcase can hand its work to one of them.
- **Why this approach** (PD, 17 Oct 2026). Prototypes for vision: optimise for delight, on synthetic families and HomeLane's real catalogue. Nothing leaves the machine except Claude's API.
- **The value if it works.**
  - A family's photo becomes a snag with a visit date; a studio visit becomes a brief and a priced first design; a site photo becomes item requests; a society has 15 designs before the first sales visit.
  - These are demonstrations, not measured outcomes: no time saved, error rate or conversion figure has been measured. Any such number would be assumed until a live test.

## What it is

A local web app on 127.0.0.1:5250 with four pages, each a working AI step on synthetic data that writes or designs in another prototype. Claude Opus 5.5 does the AI steps; without a key, everything that does not need Claude still plays.

- **The family's concierge:** a WhatsApp-style phone for journey 10's home (`Ben-T-3020000010`). Claude answers through tools from the home's record as of a chosen day, prices an addition from the catalogue, reads a photo, and raises a snag in Homebook. Replies in the customer's language.
- **Studio copilot:** a synthetic studio visit played line by line. Every ten lines Claude updates the brief, the looks to show, promises and next questions; at the end it writes the follow-up and the designer's handover, and SpaceCraft's design engine designs the family's Type B3 home from the brief.
- **Photo checks:** at dispatch or on site, Claude checks a photo against the room's units (counts, damage, progress, what is left, a note for the family) and sends it to Homebook with an item request for each thing missing or damaged.
- **Society pre-design:** a made-up society's five unit types designed at three tiers by SpaceCraft's engine; Claude writes the pitch.
- **One door out:** an outbound guard, a browser lock on every page, system fonts, localhost only.

## Who uses it

- **PD:** shows the organisation where the business is headed.
- **The organisation (sales, design, project managers, leadership):** watches AI do the work in their own part of the journey.

## How it fits

- **Reads:** the catalogue and its looks through SpaceCraft v5's catalogue reader; SpaceCraft's design engine and `prototype-3/data/hl_catalogue.js`; journey 10's home and studio transcript and four renders, copied once into `seed/`.
- **Writes:** to the Homebook sandbox (:5280), journey 10 only: `snag.raised`, `photos.uploaded`, `items.requested` and the photos as files.
- **Hands to SpaceCraft:** the copilot's brief (`aicore.brief.v1`) for a first design.

## Where it stands

- **Built:** the four showcases, their hand-offs to Homebook and SpaceCraft, live Homebook status on the home page, the outbound guard.
- **Partial:** the AI steps running live on a valid key (waiting on PD's key when the SPEC was written).
- **Dropped (15 Nov 2026, PD):** Film your kitchen and its hand-off to SpaceCraft v5's widget, and society units opening in v5's public home flow, removed with v5's customer interface.
- **Proven:** 7 offline tests (the guard, the browser lock, the catalogue with no white look first, Homebook only on this machine, the copilot's brief designed by SpaceCraft); one agent eval (`showcase-concierge`, $1 cap); the release gate's `showcase` check.
- **Biggest open risk:** the AI steps have not been tuned on real phone photos and visits; a live demo depends on a working key and on the sandbox being saved and reset around it.

## Read more

- [PRD](PRD.md)
- [Data model](ER.md)
- [Tests](TESTS.md), [Agent evals](EVALS.md), [Changelog](CHANGELOG.md)
- [SPEC.html](../../SPEC.html), [README](../../README.md)
